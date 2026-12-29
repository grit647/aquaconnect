/* กลุ่มนักเรียน/นักศึกษา (เจ้าของสั่ง 2026-12-29) : ดูจากสถานะในโปรไฟล์ หรือคำตอบแบบสอบถาม ; แคช 1 นาที */
const { query } = require('./db');
let cache = null, at = 0;
async function ids() {
  if (cache && Date.now() - at < 60000) return cache;
  const out = new Set();
  try { (await query("SELECT id FROM game_players WHERE profile_status = 'student'")).rows.forEach((r) => out.add(String(r.id))); } catch (e) { console.error('students profile:', e.message); }
  try { (await query("SELECT player_id AS id FROM game_surveys WHERE jsonb_typeof(answers->'who') = 'array' AND answers->'who' ? 'student'")).rows.forEach((r) => out.add(String(r.id))); } catch (e) { console.error('students survey:', e.message); }
  cache = out; at = Date.now(); return out;
}
/* ให้ผู้เล่นคนอื่นเห็นไอคอนหรือไม่ (สวิตช์หลังบ้าน ปิดเป็นค่าเริ่มต้น) */
async function badge(pid) {
  try {
    const r = await query("SELECT value FROM app_settings WHERE key = 'sim_flags'"), v = r.rows[0] && r.rows[0].value;
    return v && v.studentBadge === true && (await ids()).has(String(pid)) ? ' 🎓' : '';
  } catch (e) { return ''; }
}
module.exports = { ids, badge };
