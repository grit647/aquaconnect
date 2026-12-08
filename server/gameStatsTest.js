// ทดสอบเส้นทางแดชบอร์ดผู้เล่นเกมของหลังบ้าน GET /api/admin/game-players (จำลอง db — ตรวจรูปแบบผลลัพธ์/การแปลงค่า ไม่ได้ตรวจ SQL กับ Postgres จริง)
// รัน: node server/gameStatsTest.js
const path = require('path'), express = require('express');
const stub = (rel, exp) => { const f = require.resolve(path.join(__dirname, rel)); require.cache[f] = { id: f, filename: f, loaded: true, exports: exp }; };
const calls = [];
stub('db.js', { query: async (sql) => {
  calls.push(sql.replace(/\s+/g, ' ').slice(0, 60));
  if (/CREATE TABLE|ENABLE ROW LEVEL/i.test(sql)) return { rows: [] };
  if (/FROM game_players\s*$/i.test(sql.trim()) && /new_today/.test(sql)) return { rows: [{ total: 12, new_today: 2, new_7d: 5, new_30d: 11, suspended: 1 }] };
  if (/FROM game_login_days\s*$/i.test(sql.trim())) return { rows: [{ a1: 3, a7: 7, a30: 10 }] };
  if (/generate_series/i.test(sql)) return { rows: Array.from({ length: 14 }, (_, i) => ({ day: '2026-12-' + String(i + 1).padStart(2, '0'), active: i % 4, new: i % 3 })) };
  if (/ORDER BY last_login_at DESC/i.test(sql)) return { rows: [
    { name: 'สมชาย', picture_url: 'https://profile.line-scdn.net/abc', created_at: '2026-12-01T01:00:00Z', last_login_at: '2026-12-08T03:00:00Z', status: 'active' },
    { name: 'แปลกหน้า', picture_url: 'https://evil.example/x.png', created_at: '2026-12-02T01:00:00Z', last_login_at: '2026-12-07T03:00:00Z', status: 'banned' },
    { name: '', picture_url: null, created_at: '2026-12-03T01:00:00Z', last_login_at: '2026-12-06T03:00:00Z', status: 'active' }] };
  return { rows: [] };
}, getPool: () => null });
stub('auth.js', { requireAdmin: (req, res, next) => next() });
stub('credits.js', {});
const adminRouter = require('./routes/admin.js');
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('❌', m); } else console.log('✅', m); };
const app = express(); app.use(express.json()); app.use('/api/admin', adminRouter);
const server = app.listen(0), BASE = 'http://localhost:' + server.address().port;
(async () => {
  const r = await fetch(BASE + '/api/admin/game-players'), j = await r.json();
  ok(r.status === 200, 'GET ตอบ 200');
  ok(j.total === 12 && j.newToday === 2 && j.new7d === 5 && j.new30d === 11 && j.suspended === 1, 'ตัวเลขผู้เล่นทั้งหมด/ใหม่/ถูกระงับ ถูกต้อง');
  ok(j.activeToday === 3 && j.active7d === 7 && j.active30d === 10, 'ตัวเลขผู้เล่นที่เข้าเกม วันนี้/7 วัน/30 วัน ถูกต้อง');
  ok(Array.isArray(j.daily) && j.daily.length === 14 && j.daily.every((d) => /^\d{4}-\d\d-\d\d$/.test(d.day) && Number.isInteger(d.active) && Number.isInteger(d.new)), 'รายวัน 14 วัน (วันที่ + เข้าเกม + ใหม่)');
  ok(j.recent.length === 3 && j.recent[0].picture === 'https://profile.line-scdn.net/abc', 'ผู้เล่นล่าสุด: รูปจากโดเมนของ LINE ผ่าน');
  ok(j.recent[1].picture === null && j.recent[1].suspended === true, 'รูปจากโดเมนอื่นถูกตัดทิ้ง (null) + ติดป้ายระงับ');
  ok(j.recent[2].name === 'ผู้เล่น' && j.recent[2].picture === null, 'ชื่อว่าง → "ผู้เล่น"');
  ok(!JSON.stringify(j).includes('line_user_id') && !JSON.stringify(j).includes('U_'), 'ไม่ส่งไอดี LINE ของผู้เล่นออกไปหน้าเว็บ');
  ok(calls.some((c) => /CREATE TABLE IF NOT EXISTS game_players/i.test(c)) || calls.some((c) => /CREATE TABLE/i.test(c)), 'สร้างตารางอัตโนมัติถ้ายังไม่มี (กรณียังไม่มีผู้เล่นเลย แดชบอร์ดไม่พัง)');
  server.close(); console.log(fail ? '\n❌ ไม่ผ่าน ' + fail + ' ข้อ' : '\n✅ ผ่านทั้งหมด'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.stack || e.message); process.exit(1); });
