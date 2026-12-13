// คาราโอเกะในเกม (เจ้าของสั่ง 2026-12-13): ไฟล์ MIDI (.mid / .midi / .kar) เก็บในฐานข้อมูล (ดิสก์ Render หายทุกครั้งที่ deploy จึงเก็บเป็นไฟล์ไม่ได้)
// ผู้เล่นเห็นรายการ + โหลดไฟล์ไปเล่นด้วยเครื่องสังเคราะห์เสียงในเบราว์เซอร์ (public/music.js) ; แอดมินอัปโหลด/เปิด-ปิด/ลบที่หลังบ้านหัวข้อ "7. คาราโอเกะ"
const { query } = require('./db');
const MAX_BYTES = 400 * 1024, MAX_SONGS = 300;
let ensured = null;
function ensureTable() {
  if (!ensured) ensured = query(`CREATE TABLE IF NOT EXISTS game_karaoke (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL DEFAULT '', artist text NOT NULL DEFAULT '', filename text NOT NULL DEFAULT '', data bytea NOT NULL, size int NOT NULL DEFAULT 0,
    enabled boolean NOT NULL DEFAULT true, sort_order int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now())`)
    .then(() => query('ALTER TABLE game_karaoke ENABLE ROW LEVEL SECURITY'))
    .catch((e) => { ensured = null; throw e; });
  return ensured;
}
const isMidi = (buf) => buf && buf.length > 14 && buf.slice(0, 4).toString('latin1') === 'MThd';
const cache = { list: null, t: 0 };
const clearCache = () => { cache.list = null; };
// รายการที่เปิดอยู่ (ให้ผู้เล่น) — แคช 60 วินาที
async function publicList() {
  if (cache.list && Date.now() - cache.t < 60000) return cache.list;
  await ensureTable(); const r = await query('SELECT id, title, artist, size FROM game_karaoke WHERE enabled ORDER BY sort_order, created_at');
  cache.list = r.rows.map((x) => ({ id: x.id, title: x.title, artist: x.artist, size: x.size })); cache.t = Date.now(); return cache.list;
}
async function fileOf(id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null; await ensureTable(); const r = await query('SELECT data FROM game_karaoke WHERE id = $1 AND enabled', [id]); return r.rows[0] ? r.rows[0].data : null;
}
module.exports = { ensureTable, isMidi, publicList, fileOf, clearCache, MAX_BYTES, MAX_SONGS };
