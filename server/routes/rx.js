/* วิเคราะห์การจัดการบ่อเลี้ยงจริง (เจ้าของสั่ง 2026-12-29)
 * สวิตช์หลังบ้าน rxPublic ปิด = เฉพาะแอดมิน (ฟรี) ; เปิด = ผู้เล่นเกมใช้ได้ หักเครดิตต่อการคำนวณ 1 ครั้ง (กติกา rx_use) */
const express = require('express');
const crypto = require('crypto');
const { query } = require('../db');
const { getUserFromReq } = require('../auth');
const game = require('./game');
const credits = require('../gameCredits');
const { parseInput, calc } = require('../rxCalc');

const router = express.Router();
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

let ready = null;
const ensure = () => ready || (ready = query('CREATE TABLE IF NOT EXISTS rx_records (id bigserial PRIMARY KEY, user_id uuid NOT NULL, pond text NOT NULL, rec_date date NOT NULL, input jsonb NOT NULL, result jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE (user_id, pond, rec_date))')
  .then(() => query('ALTER TABLE rx_records ENABLE ROW LEVEL SECURITY'))
  /* บันทึกการใช้งานทุกครั้ง (สถิติหลังบ้าน) แยกจากประวัติของผู้ใช้ ลบประวัติแล้วสถิติยังอยู่ ; ครั้งแรกดึงประวัติเดิมมาตั้งต้น */
  .then(() => query('CREATE TABLE IF NOT EXISTS rx_usage (id bigserial PRIMARY KEY, user_id uuid NOT NULL, input jsonb NOT NULL, result jsonb NOT NULL, charged int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now())'))
  .then(() => query('ALTER TABLE rx_usage ENABLE ROW LEVEL SECURITY'))
  .then(() => query('INSERT INTO rx_usage (user_id, input, result, created_at) SELECT user_id, input, result, updated_at FROM rx_records WHERE NOT EXISTS (SELECT 1 FROM rx_usage)'))
  .catch((e) => { ready = null; throw e; }));
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch((e) => { console.error('rx error:', e.message); res.status(500).json({ error: 'ทำรายการไม่สำเร็จ' }); });

async function isPublic() { const r = await query("SELECT value FROM app_settings WHERE key = 'sim_flags'"), v = r.rows[0] && r.rows[0].value; return !!(v && v.rxPublic === true); }
async function adminId(req) {
  const u = getUserFromReq(req); if (!u) return null;
  const r = await query("SELECT is_admin FROM users WHERE id = $1 AND status = 'active'", [u.id]);
  return r.rows[0] && r.rows[0].is_admin ? u.id : null;
}
async function playerId(req) {
  const t = game.readPlayer(req); if (!t) return null;
  const r = await query('SELECT status FROM game_players WHERE id = $1', [t.pid]);
  return r.rows[0] && r.rows[0].status === 'active' ? t.pid : null;
}
/* สถิติหลังบ้าน (เฉพาะแอดมิน) : ต้องอยู่ก่อนตัวแยกผู้เล่น/แอดมินด้านล่าง */
const DAY = "(created_at AT TIME ZONE 'Asia/Bangkok')::date", TODAY = "(now() AT TIME ZONE 'Asia/Bangkok')::date";
router.use('/admin', wrap(async (req, res, next) => { if (!await adminId(req)) return res.status(403).json({ error: 'เฉพาะแอดมิน — เข้าสู่ระบบแอดมินก่อน' }); await ensure(); next(); }));
router.get('/admin/stats', wrap(async (req, res) => {
  const total = (await query('SELECT count(*)::int AS uses, count(DISTINCT user_id)::int AS users, COALESCE(sum(charged), 0)::int AS credits, (count(*) FILTER (WHERE ' + DAY + ' = ' + TODAY + '))::int AS today, (count(*) FILTER (WHERE ' + DAY + ' > ' + TODAY + ' - 7))::int AS week FROM rx_usage')).rows[0];
  const users = (await query('SELECT u.user_id AS id, p.name, count(*)::int AS uses, COALESCE(sum(u.charged), 0)::int AS credits, max(u.created_at) AS last FROM rx_usage u LEFT JOIN game_players p ON p.id = u.user_id GROUP BY u.user_id, p.name ORDER BY max(u.created_at) DESC LIMIT 500')).rows;
  res.json({ total, users: users.map((x) => ({ id: x.id, name: x.name || 'แอดมิน', uses: x.uses, credits: x.credits, last: x.last })) });
}));
router.get('/admin/users/:id', wrap(async (req, res) => {
  if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) return res.status(400).json({ error: 'รหัสไม่ถูกต้อง' });
  const r = await query('SELECT input, result, charged, created_at FROM rx_usage WHERE user_id = $1 ORDER BY id DESC LIMIT 200', [req.params.id]);
  res.json({ list: r.rows });
}));

/* ใครกำลังใช้: เปิดให้ผู้เล่นแล้ว = ใช้ตัวตนผู้เล่นก่อน (เหมือนตัวเกม) ; ปิดอยู่ = เฉพาะแอดมิน */
router.use(wrap(async (req, res, next) => {
  const pub = await isPublic();
  let pid = pub ? await playerId(req) : null;
  if (pid) { req.who = { id: pid, admin: false }; return next(); }
  pid = await adminId(req);
  if (pid) { req.who = { id: pid, admin: true }; return next(); }
  if (!pub) return res.status(403).json({ error: 'ยังไม่เปิดให้ใช้งาน' });
  res.status(401).json({ error: 'ต้องล็อกอินเข้าเกมด้วย LINE ก่อน' });
}));

async function wallet(who) {
  if (who.admin) return { admin: true, price: 0, balance: null };
  return { admin: false, price: await credits.price('rx_use'), balance: (await credits.balance(who.id)).balance };
}
router.get('/me', wrap(async (req, res) => { res.json(await wallet(req.who)); }));

/* คำนวณ + บันทึก : บ่อเดียวกันวันเดียวกัน = เขียนทับ ; รหัสคำขอ+ค่าที่กรอกเดิม (ส่งซ้ำเพราะเน็ตหลุด) ไม่หักซ้ำ */
router.post('/records', wrap(async (req, res) => {
  const p = parseInput(req.body);
  if (p.error) return res.status(400).json({ error: p.error });
  const result = calc(p.input);
  await ensure();
  let charged = 0;
  if (!req.who.admin) {
    const reqId = String((req.body && req.body.reqId) || '').replace(/[^\w-]/g, '').slice(0, 40);
    if (reqId.length < 8) return res.status(400).json({ error: 'คำขอไม่ถูกต้อง โปรดรีเฟรชหน้า' });
    const key = reqId + '|' + crypto.createHash('sha1').update(JSON.stringify(p.input)).digest('hex').slice(0, 16);
    const paid = await credits.pay(req.who.id, 'rx_use', key);
    if (!paid.ok) {
      const why = paid.why === 'low' ? 'เครดิตไม่พอ — ใช้ครั้งละ ' + paid.cost + ' เครดิต และต้องเหลืออย่างน้อย ' + paid.floor : paid.why === 'off' ? 'ระบบเครดิตยังไม่เปิดสำหรับบัญชีนี้' : 'หักเครดิตไม่สำเร็จ ลองใหม่อีกครั้ง';
      return res.status(402).json({ error: why });
    }
    charged = paid.cost;
  }
  await query('INSERT INTO rx_records (user_id, pond, rec_date, input, result) VALUES ($1, $2, $3, $4::jsonb, $5::jsonb) ON CONFLICT (user_id, pond, rec_date) DO UPDATE SET input = EXCLUDED.input, result = EXCLUDED.result, updated_at = now()',
    [req.who.id, p.input.pond, p.input.date, JSON.stringify(p.input), JSON.stringify(result)]);
  await query('INSERT INTO rx_usage (user_id, input, result, charged) VALUES ($1, $2::jsonb, $3::jsonb, $4)', [req.who.id, JSON.stringify(p.input), JSON.stringify(result), charged]);
  res.json({ input: p.input, result, charged, wallet: await wallet(req.who) });
}));

/* เบราว์เซอร์ใน LINE ดาวน์โหลดรูปไม่ได้ : ฝากรูปไว้ชั่วคราวในหน่วยความจำ แล้วเปิดใน Chrome/Safari (ที่นั่นไม่มีคุกกี้ → ใช้รหัสลับในลิงก์) */
const temp = new Map(), TEMP_MS = 15 * 60 * 1000, TEMP_MAX = 40;
router.post('/image', (req, res) => {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String((req.body && req.body.image) || ''));
  if (!m || m[1].length > 3000000) return res.status(400).json({ error: 'รูปไม่ถูกต้อง' });
  const buf = Buffer.from(m[1], 'base64'), now = Date.now();
  if (buf.length < 8 || buf.readUInt32BE(0) !== 0x89504e47) return res.status(400).json({ error: 'รูปไม่ถูกต้อง' });
  for (const [k, v] of temp) if (v.exp < now || v.owner === req.who.id) temp.delete(k);
  while (temp.size >= TEMP_MAX) temp.delete(temp.keys().next().value);
  const token = crypto.randomBytes(18).toString('hex'); temp.set(token, { buf, exp: now + TEMP_MS, owner: req.who.id });
  res.json({ url: '/rx-img/' + token });
});
const view = express.Router();
view.use((req, res, next) => { res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' }); next(); });
const find = (t) => { const v = temp.get(t); return v && v.exp > Date.now() ? v : null; };
const GONE = 'ลิงก์รูปหมดอายุแล้ว กลับไปที่เกมแล้วเปิดใบสั่งจากประวัติอีกครั้ง';
view.get('/:token.png', (req, res) => {
  const v = find(req.params.token); if (!v) return res.status(404).type('text/plain; charset=utf-8').send(GONE);
  if (req.query.dl) res.set('Content-Disposition', 'attachment; filename="aquaconnect-pond.png"');
  res.type('image/png').send(v.buf);
});
view.get('/:token', (req, res) => {
  const t = req.params.token; if (!find(t)) return res.status(404).type('text/plain; charset=utf-8').send(GONE);
  res.type('html').send('<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>บันทึกรูป</title></head><body style="margin:0;background:#0b0f1e;color:#e8ecff;font-family:sans-serif;text-align:center;padding:12px">'
    + '<a href="/rx-img/' + t + '.png?dl=1" style="display:block;background:#22d3ee;color:#06121c;font-weight:700;text-decoration:none;padding:14px;border-radius:11px;margin-bottom:8px">⬇️ ดาวน์โหลดรูป</a>'
    + '<p style="font-size:13px;color:#8d98c4;margin:0 0 10px">หรือกดค้างที่รูปแล้วเลือกบันทึก • ลิงก์ใช้ได้ 15 นาที</p>'
    + '<img src="/rx-img/' + t + '.png" alt="ใบสั่ง" style="max-width:100%;border-radius:10px"></body></html>');
});
router.view = view;

router.get('/records', wrap(async (req, res) => {
  await ensure();
  const r = await query('SELECT id, input, result FROM rx_records WHERE user_id = $1 ORDER BY rec_date DESC, updated_at DESC LIMIT 200', [req.who.id]);
  res.json({ records: r.rows.map((x) => ({ id: String(x.id), input: x.input, result: x.result })) });
}));

router.delete('/records/:id', wrap(async (req, res) => {
  if (!/^\d{1,18}$/.test(req.params.id)) return res.status(400).json({ error: 'รหัสไม่ถูกต้อง' });
  await ensure();
  await query('DELETE FROM rx_records WHERE id = $1 AND user_id = $2', [req.params.id, req.who.id]);
  res.json({ ok: true });
}));

module.exports = router;
