// ทดสอบสมุดบันทึกชั่วโมงบิน: POST /api/game/playtime (นับเวลาเล่น กันรัว) + GET /api/game/logbook (จำลอง db)
// รัน: node server/gameLogbookTest.js
process.env.GAME_LINE_CHANNEL_SECRET = 's'; process.env.GAME_LINE_CHANNEL_ACCESS_TOKEN = 't'; process.env.JWT_SECRET = 'test-jwt';
const path = require('path'), crypto = require('crypto'), express = require('express'), cookieParser = require('cookie-parser'), jwt = require('jsonwebtoken');
const stub = (rel, exp) => { const f = require.resolve(path.join(__dirname, rel)); require.cache[f] = { id: f, filename: f, loaded: true, exports: exp }; };
const pid = crypto.randomUUID(); let secSum = 0, inserts = 0;
stub('db.js', { query: async (sql, p) => {
  if (/CREATE TABLE IF NOT EXISTS|ENABLE ROW LEVEL SECURITY|ALTER TABLE|CREATE INDEX/i.test(sql)) return { rows: [] };
  if (/INSERT INTO game_play_time/i.test(sql)) { inserts++; secSum += p[1]; return { rows: [] }; }
  if (/AS visits/i.test(sql)) return { rows: [{ visits: 7, sec: secSum + 3600, days: 4, first_day: '2026-12-01', last_day: '2026-12-22' }] };
  return { rows: [] };
}, getPool: () => null });
const game = require('./routes/game.js');
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('❌', m); } else console.log('✅', m); };
const app = express(); app.use(express.json()); app.use(cookieParser()); app.use('/api/game', game);
const server = app.listen(0), BASE = 'http://localhost:' + server.address().port;
const ck = 'aq_game=' + jwt.sign({ pid, kind: 'game' }, 'test-jwt:game');
(async () => {
  let r = await fetch(BASE + '/api/game/playtime', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"sec":60}' }); ok(r.status === 401, 'ไม่ล็อกอิน → 401');
  r = await fetch(BASE + '/api/game/logbook'); ok(r.status === 401, 'ดูสมุดบันทึกโดยไม่ล็อกอิน → 401');
  r = await fetch(BASE + '/api/game/playtime', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: ck }, body: '{"sec":9999}' }); let j = await r.json();
  ok(j.counted === true && secSum === 60, 'ส่งเวลามามากเกินจริง → ถูกตัดเหลือสูงสุด 60 วินาที');
  r = await fetch(BASE + '/api/game/playtime', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: ck }, body: '{"sec":60}' }); j = await r.json();
  ok(j.counted === false && inserts === 1, 'ส่งซ้ำเร็วเกินไป (<45 วินาที) → ไม่นับ');
  r = await fetch(BASE + '/api/game/logbook', { headers: { Cookie: ck } }); j = await r.json();
  ok(r.status === 200 && j.visits === 7 && j.playSec === 3660 && j.days === 4 && j.firstDay === '2026-12-01' && Array.isArray(j.missions), 'สมุดบันทึกคืนจำนวนครั้ง/เวลารวม/วัน/วันแรก ถูกต้อง');
  server.close(); console.log(fail ? '\n❌ ไม่ผ่าน ' + fail : '\n✅ ผ่านทั้งหมด'); process.exit(fail ? 1 : 0);
})();
