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
  .then(() => query('ALTER TABLE rx_records ENABLE ROW LEVEL SECURITY')).catch((e) => { ready = null; throw e; }));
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
  res.json({ input: p.input, result, charged, wallet: await wallet(req.who) });
}));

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
