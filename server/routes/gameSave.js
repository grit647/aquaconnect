// เซฟฟาร์มบนบัญชี (เจ้าของสั่ง 2026-12-20): 1 บัญชี = ฟาร์มชุดเดียว เล่นต่อได้ทุกเครื่อง
// เก็บข้อมูลเซฟแบบบีบอัด gzip + เลขรุ่น (rev) กันเครื่องที่ข้อมูลเก่าเขียนทับของใหม่ ; เก็บรุ่นก่อนหน้าไว้ 1 ชุด (prev_data) เผื่อกู้คืน
const express = require('express');
const zlib = require('zlib');
const { query } = require('../db');
const game = require('./game');
const router = express.Router();
const MAX_GZ = 3 * 1024 * 1024, MAX_RAW = 24 * 1024 * 1024;

let ensured = null;
function ensureTable() {
  if (!ensured) ensured = query('CREATE TABLE IF NOT EXISTS game_saves (player_id uuid PRIMARY KEY, data bytea, prev_data bytea, rev integer NOT NULL DEFAULT 0, saved_at bigint, updated_at timestamptz NOT NULL DEFAULT now())')
    .then(() => query('ALTER TABLE game_saves ENABLE ROW LEVEL SECURITY'))
    .catch((e) => { ensured = null; throw e; });
  return ensured;
}
const wrap = (fn) => async (req, res) => {
  try {
    const t = game.readPlayer(req); if (!t) return res.status(401).json({ error: 'ต้องล็อกอินก่อน' });
    await game.ensureTable(); await ensureTable();
    const p = (await query('SELECT id, name, picture_url, status FROM game_players WHERE id = $1', [t.pid])).rows[0];
    if (!p || p.status !== 'active') return res.status(401).json({ error: 'ต้องล็อกอินก่อน' });
    await fn(req, res, t.pid);
  } catch (err) { console.error('game save error:', err.message); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
};
const rowOf = async (pid) => (await query('SELECT rev, saved_at, data IS NOT NULL AS has FROM game_saves WHERE player_id = $1', [pid])).rows[0];

router.get('/meta', wrap(async (req, res, pid) => {
  const r = await rowOf(pid);
  res.set('Cache-Control', 'no-store').json({ pid, rev: r ? r.rev : 0, savedAt: r ? Number(r.saved_at) || 0 : 0, has: !!(r && r.has) });
}));
router.get('/data', wrap(async (req, res, pid) => {
  const r = (await query('SELECT rev, data FROM game_saves WHERE player_id = $1', [pid])).rows[0];
  if (!r || !r.data) return res.status(404).json({ error: 'ยังไม่มีข้อมูลฟาร์ม' });
  res.set({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Encoding': 'gzip', 'Cache-Control': 'no-store', 'X-Save-Rev': String(r.rev) }).end(r.data);
}));
// ส่งเซฟขึ้น: ?base=<เลขรุ่นที่เครื่องนี้ถืออยู่> — ไม่ตรงกับเซิร์ฟเวอร์ = มีเครื่องอื่นบันทึกไปแล้ว (409)
router.put('/', express.raw({ type: 'application/octet-stream', limit: MAX_GZ }), wrap(async (req, res, pid) => {
  let d = null, buf = req.body;
  try { if (Buffer.isBuffer(buf) && buf.length) d = JSON.parse(zlib.gunzipSync(buf, { maxOutputLength: MAX_RAW }).toString('utf8')); } catch (e) { d = null; }
  if (!d || d.v !== 1 || !d.game || !d.game.cfg) return res.status(400).json({ error: 'ข้อมูลไม่ถูกต้อง' });
  const base = Math.max(0, parseInt(req.query.base, 10) || 0), savedAt = Math.floor(Number(d.savedAt) || Date.now());
  await query('INSERT INTO game_saves (player_id) VALUES ($1) ON CONFLICT (player_id) DO NOTHING', [pid]);
  const r = (await query('UPDATE game_saves SET prev_data = data, data = $3, rev = rev + 1, saved_at = $4, updated_at = now() WHERE player_id = $1 AND rev = $2 RETURNING rev', [pid, base, buf, savedAt])).rows[0];
  if (!r) return res.status(409).json({ error: 'conflict' });
  res.json({ ok: true, rev: r.rev });
}));
router.delete('/', wrap(async (req, res, pid) => {
  await query('UPDATE game_saves SET prev_data = data, data = NULL, rev = rev + 1, saved_at = NULL, updated_at = now() WHERE player_id = $1', [pid]);
  const r = await rowOf(pid); res.json({ ok: true, rev: r ? r.rev : 0 });
}));
module.exports = router;
