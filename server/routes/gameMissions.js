// มิสชั่นฝั่งผู้เล่น (เจ้าของสั่ง 2026-12-28): รายการ • สมัคร (หักค่าสมัคร) • เซฟฟาร์มมิสชั่นแยกจากฟาร์มปกติ (1 คน 1 รอบต่อมิสชั่น)
// สวิตช์ระบบมิสชั่นปิด = ผู้เล่นไม่เห็นอะไร ; บัญชีแอดมินเห็น/ลองได้เสมอ (preview) โดยไม่สนเวลาและไม่หักเครดิตของแอดมินที่ไม่มีบัญชีผู้เล่น
const express = require('express');
const zlib = require('zlib');
const { query } = require('../db');
const missions = require('../missions');
const gameCredits = require('../gameCredits');
const game = require('./game');
const router = express.Router();
const MAX_GZ = 3 * 1024 * 1024, MAX_RAW = 24 * 1024 * 1024;

let ensured = null;
function ensureTable() {
  if (!ensured) ensured = query('CREATE TABLE IF NOT EXISTS game_mission_entries (mission_id text NOT NULL, player_id uuid NOT NULL, joined_at timestamptz NOT NULL DEFAULT now(), paid int NOT NULL DEFAULT 0, data bytea, saved_at bigint, PRIMARY KEY (mission_id, player_id))')
    .then(() => query('ALTER TABLE game_mission_entries ENABLE ROW LEVEL SECURITY'))
    .catch((e) => { ensured = null; throw e; });
  return ensured;
}
async function isAdminWeb(req) {
  const au = require('../auth').getUserFromReq(req); if (!au) return false;
  const r = await query("SELECT is_admin FROM users WHERE id = $1 AND status = 'active'", [au.id]); return !!(r.rows[0] && r.rows[0].is_admin);
}
const wrap = (fn) => async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const t = game.readPlayer(req), admin = await isAdminWeb(req);
    let pid = null;
    if (t) { await game.ensureTable(); const p = (await query('SELECT status FROM game_players WHERE id = $1', [t.pid])).rows[0]; if (p && p.status === 'active') pid = t.pid; }
    if (!pid && admin) pid = gameCredits.ADMIN;
    if (!pid) return res.status(401).json({ error: 'ต้องล็อกอินก่อน' });
    const preview = admin || pid === gameCredits.ADMIN;
    const row = (await query("SELECT value FROM app_settings WHERE key = 'game_missions'")).rows[0], cfg = missions.clean(row && row.value);
    const list = preview ? cfg.list : cfg.on ? cfg.list.filter((m) => m.open && m.endAt) : [];
    let m = null;
    if (req.params.id) { m = list.find((x) => x.id === req.params.id); if (!m) return res.status(404).json({ error: 'ไม่พบมิสชั่นนี้' }); }
    await ensureTable();
    await fn(req, res, { pid, preview, list, m, now: Date.now() });
  } catch (err) { console.error('game mission error:', err.message); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
};
const entryOf = async (id, pid) => (await query('SELECT paid, saved_at, data IS NOT NULL AS has FROM game_mission_entries WHERE mission_id = $1 AND player_id = $2', [id, pid])).rows[0];
const players = async (id) => Number((await query('SELECT count(*) AS c FROM game_mission_entries WHERE mission_id = $1 AND player_id <> $2', [id, gameCredits.ADMIN])).rows[0].c);
const strainName = (k) => missions.options().strains[k] || k;

router.get('/', wrap(async (req, res, { pid, preview, list, now }) => {
  const out = [];
  for (const m of list) {
    const e = await entryOf(m.id, pid), st = missions.stateOf(m, now);
    if (!preview && !e && !st.canJoin) continue;   // หมดเวลาสมัครแล้วและไม่ได้สมัคร = ไม่ต้องโชว์
    out.push({ ...m, strainName: strainName(m.strain), joined: !!e, players: await players(m.id), canJoin: preview || st.canJoin, canPlay: preview || st.canPlay, ended: st.ended });
  }
  res.json({ preview, list: out });
}));
router.post('/:id/join', wrap(async (req, res, { pid, preview, m, now }) => {
  if (await entryOf(m.id, pid)) return res.json({ ok: true });
  if (!preview && !missions.stateOf(m, now).canJoin) return res.status(400).json({ error: 'ปิดรับสมัครแล้ว' });
  if (m.maxPlayers && pid !== gameCredits.ADMIN && await players(m.id) >= m.maxPlayers) return res.status(400).json({ error: 'ผู้สมัครเต็มแล้ว' });
  let paid = 0;
  if (pid !== gameCredits.ADMIN) {
    if (m.minCredit > 0 && (await gameCredits.balance(pid)).balance < m.minCredit) return res.status(400).json({ error: 'ต้องมีเครดิตอย่างน้อย ' + m.minCredit });
    if (m.entryCost > 0) { if (!await gameCredits.payEntry(pid, m.entryCost, m.id)) return res.status(400).json({ error: 'เครดิตไม่พอ หรือระบบเครดิตยังไม่เปิดสำหรับบัญชีนี้' }); paid = m.entryCost; }
  }
  await query('INSERT INTO game_mission_entries (mission_id, player_id, paid) VALUES ($1, $2, $3) ON CONFLICT (mission_id, player_id) DO NOTHING', [m.id, pid, paid]);
  res.json({ ok: true });
}));
/* ข้อมูลเข้าเล่น: เงื่อนไขของมิสชั่น + เซฟล่าสุดบนเซิร์ฟเวอร์ */
router.get('/:id/play', wrap(async (req, res, { pid, preview, m, now }) => {
  const e = await entryOf(m.id, pid); if (!e) return res.status(403).json({ error: 'ยังไม่ได้สมัครมิสชั่นนี้' });
  if (!preview && !missions.stateOf(m, now).canPlay) return res.status(400).json({ error: missions.stateOf(m, now).ended ? 'มิสชั่นหมดเวลาแล้ว' : 'ยังไม่ถึงเวลาเริ่ม' });
  let data = null;
  if (e.has) { const r = (await query('SELECT data FROM game_mission_entries WHERE mission_id = $1 AND player_id = $2', [m.id, pid])).rows[0]; data = JSON.parse(zlib.gunzipSync(r.data, { maxOutputLength: MAX_RAW }).toString('utf8')); }
  res.json({ pid, mission: { ...m, strainName: strainName(m.strain) }, savedAt: Number(e.saved_at) || 0, data });
}));
router.put('/:id/save', express.raw({ type: 'application/octet-stream', limit: MAX_GZ }), wrap(async (req, res, { pid, preview, m, now }) => {
  if (!preview && !missions.stateOf(m, now).canPlay) return res.status(400).json({ error: 'มิสชั่นหมดเวลาแล้ว' });
  let d = null; const buf = req.body;
  try { if (Buffer.isBuffer(buf) && buf.length) d = JSON.parse(zlib.gunzipSync(buf, { maxOutputLength: MAX_RAW }).toString('utf8')); } catch (e) { d = null; }
  if (!d || d.v !== 1 || !d.game || !d.game.cfg || !d.game.cfg.mission || d.game.cfg.mission.id !== m.id) return res.status(400).json({ error: 'ข้อมูลไม่ถูกต้อง' });
  const savedAt = Math.floor(Number(d.savedAt) || now);
  const r = await query('UPDATE game_mission_entries SET data = $3, saved_at = $4 WHERE mission_id = $1 AND player_id = $2 AND COALESCE(saved_at, 0) <= $4 RETURNING 1', [m.id, pid, buf, savedAt]);
  if (!r.rows.length) return res.status(409).json({ error: 'conflict' });
  res.json({ ok: true });
}));
module.exports = router;
