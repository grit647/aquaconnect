// นับจำนวนครั้งที่ deploy (ใช้บอกผู้เล่นว่ามีเวอร์ชันใหม่กี่ครั้งตั้งแต่เปิดหน้าเกมค้างไว้) — เจ้าของสั่ง 2026-12-13
// ตอนเซิร์ฟเวอร์เริ่มทำงาน: ถ้ารหัส commit ของ Render (RENDER_GIT_COMMIT) ต่างจากที่เก็บไว้ → seq + 1 เก็บใน app_settings 'deploy_seq'
// รันในเครื่อง (ไม่มี RENDER_GIT_COMMIT) จะไม่เพิ่มเลข
const { query } = require('./db');
let seq = 0;
const ready = (async () => {
  try {
    const commit = process.env.RENDER_GIT_COMMIT || '';
    const r = await query("SELECT value FROM app_settings WHERE key = 'deploy_seq'"), v = (r.rows[0] && r.rows[0].value) || {};
    seq = Number(v.seq) || 0;
    if (commit && v.commit !== commit) {
      seq += 1;
      await query("INSERT INTO app_settings (key, value) VALUES ('deploy_seq', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [JSON.stringify({ commit, seq })]);
    }
  } catch (e) { console.error('deployTrack error:', e.message); }
})();
module.exports = { get: async () => { await ready; return seq; } };
