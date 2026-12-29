// แชทส่วนตัวระหว่างผู้เล่น (เจ้าของสั่ง 2026-12-29) — คุยได้โดยไม่ต้องเข้าชมฟาร์ม ส่งรูปได้ เก็บคู่ละ 100 ข้อความล่าสุด
// ติดตั้งใต้ /api/game/social/dm ; เปิด/ปิดที่หลังบ้าน (sim_flags.playerDM ค่าเริ่มต้น = ปิด) ; อ่านได้เฉพาะ 2 คนในคู่นั้น
const express = require('express');
const { query } = require('../db');
const social = require('./gameSocial');

const router = express.Router();
const KEEP = 100, MAX_LEN = 200, MAX_IMG = 500 * 1024, GAP_MS = 700, PER_MIN = 20;
const rate = new Map();

let flag = { on: false, t: 0 };
async function enabled() {
  if (Date.now() - flag.t < 15000) return flag.on;
  const r = await query("SELECT value FROM app_settings WHERE key = 'sim_flags'");
  flag = { on: !!(r.rows[0] && r.rows[0].value && r.rows[0].value.playerDM === true), t: Date.now() };
  return flag.on;
}
let ready = null;
function ensure() {
  if (!ready) ready = (async () => {
    await query('CREATE TABLE IF NOT EXISTS game_dm (id bigserial PRIMARY KEY, a text NOT NULL, b text NOT NULL, from_id text NOT NULL, body text NOT NULL DEFAULT \'\', img bytea, created_at timestamptz NOT NULL DEFAULT now())');
    await query('ALTER TABLE game_dm ENABLE ROW LEVEL SECURITY');
    await query('CREATE INDEX IF NOT EXISTS game_dm_pair_idx ON game_dm (a, b, id)');
    await query('CREATE TABLE IF NOT EXISTS game_dm_read (pid text NOT NULL, peer text NOT NULL, last_id bigint NOT NULL DEFAULT 0, PRIMARY KEY (pid, peer))');
    await query('ALTER TABLE game_dm_read ENABLE ROW LEVEL SECURITY');
  })().catch((e) => { ready = null; throw e; });
  return ready;
}
const pair = (x, y) => (x < y ? [x, y] : [y, x]);
const isId = (s) => s === 'admin' || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
/* ทุกเส้นทาง: ต้องล็อกอิน + ฟีเจอร์เปิดอยู่ */
const wrap = (fn) => async (req, res) => {
  try {
    const pid = await social.auth(req, res); if (!pid) return;
    if (!(await enabled())) return res.status(403).json({ error: 'แชทส่วนตัวยังไม่เปิดใช้งาน' });
    await ensure(); await fn(req, res, pid);
  } catch (e) { console.error('game dm:', e.message); if (!res.headersSent) res.status(500).json({ error: 'เกิดข้อผิดพลาด' }); }
};
const markRead = (pid, peer, id) => query('INSERT INTO game_dm_read (pid, peer, last_id) VALUES ($1, $2, $3) ON CONFLICT (pid, peer) DO UPDATE SET last_id = GREATEST(game_dm_read.last_id, EXCLUDED.last_id)', [pid, peer, id]);
const UNREAD = 'SELECT CASE WHEN m.a = $1 THEN m.b ELSE m.a END AS peer, count(*)::int AS n FROM game_dm m LEFT JOIN game_dm_read r ON r.pid = $1 AND r.peer = CASE WHEN m.a = $1 THEN m.b ELSE m.a END WHERE (m.a = $1 OR m.b = $1) AND m.from_id <> $1 AND m.id > COALESCE(r.last_id, 0) GROUP BY 1';

router.get('/unread', wrap(async (req, res, pid) => {
  const r = await query(UNREAD, [pid]);
  const total = r.rows.reduce((s, x) => s + x.n, 0); let last = null;   /* ข้อความล่าสุดที่ยังไม่อ่าน ไว้ให้เกมอ่านออกเสียง */
  if (total) {
    const m = (await query('SELECT m.id, m.from_id, m.body FROM game_dm m LEFT JOIN game_dm_read r ON r.pid = $1 AND r.peer = m.from_id WHERE (m.a = $1 OR m.b = $1) AND m.from_id <> $1 AND m.id > COALESCE(r.last_id, 0) ORDER BY m.id DESC LIMIT 1', [pid])).rows[0];
    if (m) { const p = await social.profileOf(m.from_id); last = { n: Number(m.id), peer: m.from_id, name: (p && p.name) || 'ผู้เล่น', text: m.body }; }
  }
  res.json({ total, last });
}));

router.get('/threads', wrap(async (req, res, pid) => {
  const last = (await query('SELECT DISTINCT ON (a, b) a, b, from_id, body, (img IS NOT NULL) AS pic, created_at, id FROM game_dm WHERE a = $1 OR b = $1 ORDER BY a, b, id DESC', [pid])).rows;
  const un = new Map((await query(UNREAD, [pid])).rows.map((x) => [x.peer, x.n]));
  const out = [];
  for (const m of last.sort((x, y) => Number(y.id) - Number(x.id)).slice(0, 30)) {
    const peer = m.a === pid ? m.b : m.a, p = await social.profileOf(peer);
    out.push({ id: peer, name: (p && p.name) || 'ผู้เล่น', pic: (p && p.pic) || '', text: m.body || (m.pic ? '📷 รูปภาพ' : ''), me: m.from_id === pid, t: m.created_at, unread: un.get(peer) || 0, online: social.isOnlineId(peer) });
  }
  res.json({ threads: out });
}));

router.get('/with/:peer', wrap(async (req, res, pid) => {
  const peer = String(req.params.peer); if (!isId(peer) || peer === pid) return res.status(400).json({ error: 'ไม่พบผู้เล่น' });
  const [a, b] = pair(pid, peer), after = Math.max(0, Math.floor(Number(req.query.after)) || 0);
  const rows = (await query('SELECT id, from_id, body, (img IS NOT NULL) AS pic, created_at FROM game_dm WHERE a = $1 AND b = $2 AND id > $3 ORDER BY id DESC LIMIT ' + KEEP, [a, b, after])).rows.reverse();
  if (rows.length) await markRead(pid, peer, rows[rows.length - 1].id);
  res.json({ msgs: rows.map((m) => ({ n: Number(m.id), me: m.from_id === pid, text: m.body, img: !!m.pic, t: m.created_at })) });
}));

router.post('/send', wrap(async (req, res, pid) => {
  const b = req.body || {}, to = String(b.to || ''); if (!isId(to) || to === pid) return res.status(400).json({ error: 'ไม่พบผู้เล่น' });
  const text = String(b.text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_LEN);
  let img = null;
  if (b.img) {   /* หน้าเว็บย่อรูปเป็น JPEG มาแล้ว ; ตรวจหัวไฟล์กับขนาดซ้ำที่นี่ */
    img = Buffer.from(String(b.img).replace(/^data:image\/jpeg;base64,/, ''), 'base64');
    if (img.length < 100 || img.length > MAX_IMG || img[0] !== 0xff || img[1] !== 0xd8 || img[2] !== 0xff) return res.status(400).json({ error: 'รูปไม่ถูกต้องหรือใหญ่เกินไป' });
  }
  if (!text && !img) return res.status(400).json({ error: 'พิมพ์ข้อความก่อนครับ' });
  const now = Date.now(), arr = (rate.get(pid) || []).filter((x) => now - x < 60000);
  if (arr.length && now - arr[arr.length - 1] < GAP_MS) return res.status(429).json({ error: 'ส่งเร็วเกินไป รอสักครู่ครับ' });
  if (arr.length >= PER_MIN) return res.status(429).json({ error: 'ส่งข้อความถี่เกินไป รอสักครู่ครับ' });
  arr.push(now); rate.set(pid, arr);
  if (!(await social.profileOf(to))) return res.status(404).json({ error: 'ไม่พบผู้เล่น' });
  const [x, y] = pair(pid, to);
  const r = await query('INSERT INTO game_dm (a, b, from_id, body, img) VALUES ($1, $2, $3, $4, $5) RETURNING id', [x, y, pid, text, img]);
  await query('DELETE FROM game_dm WHERE a = $1 AND b = $2 AND id NOT IN (SELECT id FROM game_dm WHERE a = $1 AND b = $2 ORDER BY id DESC LIMIT ' + KEEP + ')', [x, y]);
  res.json({ ok: true, n: Number(r.rows[0].id) });
}));

router.get('/img/:id', wrap(async (req, res, pid) => {
  const id = Math.floor(Number(req.params.id)) || 0;
  const r = await query('SELECT img FROM game_dm WHERE id = $1 AND (a = $2 OR b = $2) AND img IS NOT NULL', [id, pid]);
  if (!r.rows[0]) return res.status(404).json({ error: 'ไม่พบรูป' });
  res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' }).send(Buffer.from(r.rows[0].img));
}));

/* บันทึก/แชร์รูปจากในไลน์ : เบราว์เซอร์ในไลน์โหลดไฟล์ไม่ได้ จึงให้เปิดนอกไลน์ด้วยลิงก์ชั่วคราว 15 นาที (เดาไม่ได้ ; ขอได้เฉพาะคนในห้องแชทนั้น) */
const temp = new Map(), TEMP_MS = 15 * 60 * 1000, TEMP_MAX = 40;
router.post('/img/:id/link', wrap(async (req, res, pid) => {
  const id = Math.floor(Number(req.params.id)) || 0;
  const r = await query('SELECT img FROM game_dm WHERE id = $1 AND (a = $2 OR b = $2) AND img IS NOT NULL', [id, pid]);
  if (!r.rows[0]) return res.status(404).json({ error: 'ไม่พบรูป' });
  const now = Date.now(); for (const [k, v] of temp) if (v.exp < now) temp.delete(k);
  while (temp.size >= TEMP_MAX) temp.delete(temp.keys().next().value);
  const token = require('crypto').randomBytes(18).toString('hex'); temp.set(token, { buf: Buffer.from(r.rows[0].img), exp: now + TEMP_MS });
  res.json({ url: '/api/game/social/dm/open/' + token });
}));
const found = (req, res) => {
  res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' });
  const v = temp.get(req.params.token); if (v && v.exp > Date.now()) return v;
  res.status(404).type('text/plain; charset=utf-8').send('ลิงก์รูปหมดอายุแล้ว กลับไปที่เกมแล้วกดรูปอีกครั้ง'); return null;
};
router.get('/open/:token.jpg', (req, res) => {
  const v = found(req, res); if (!v) return;
  if (req.query.dl) res.set('Content-Disposition', 'attachment; filename="aquaconnect-photo.jpg"');
  res.type('image/jpeg').send(v.buf);
});
router.get('/open/:token', (req, res) => {
  if (!found(req, res)) return; const src = '/api/game/social/dm/open/' + req.params.token + '.jpg';
  const btn = 'display:block;width:100%;box-sizing:border-box;border:0;font:700 16px sans-serif;text-decoration:none;padding:14px;border-radius:11px;margin-bottom:8px;';
  res.type('html').send('<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>บันทึกรูป</title></head><body style="margin:0;background:#0b0f1e;color:#e8ecff;font-family:sans-serif;text-align:center;padding:12px">'
    + '<a href="' + src + '?dl=1" style="' + btn + 'background:#22d3ee;color:#06121c">⬇️ บันทึกรูป</a><button id="s" hidden type="button" style="' + btn + 'background:#ffd166;color:#2a1c00">📤 แชร์</button>'
    + '<p style="font-size:13px;color:#8d98c4;margin:0 0 10px">หรือกดค้างที่รูปแล้วเลือกบันทึก • ลิงก์ใช้ได้ 15 นาที</p><img src="' + src + '" alt="รูป" style="max-width:100%;border-radius:10px">'
    + '<script>fetch("' + src + '").then(r=>r.blob()).then(b=>{const f=new File([b],"aquaconnect-photo.jpg",{type:"image/jpeg"}),s=document.getElementById("s");if(navigator.canShare&&navigator.canShare({files:[f]})){s.hidden=false;s.onclick=()=>navigator.share({files:[f]}).catch(()=>{})}}).catch(()=>{})</script></body></html>');
});

module.exports = router;
