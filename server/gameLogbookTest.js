// ทดสอบสมุดบันทึกชั่วโมงบิน: POST /api/game/playtime (นับเวลาเล่น กันรัว) + GET /api/game/logbook (จำลอง db)
// รัน: node server/gameLogbookTest.js
process.env.GAME_LINE_CHANNEL_SECRET = 's'; process.env.GAME_LINE_CHANNEL_ACCESS_TOKEN = 't'; process.env.JWT_SECRET = 'test-jwt';
const path = require('path'), crypto = require('crypto'), express = require('express'), cookieParser = require('cookie-parser'), jwt = require('jsonwebtoken');
const stub = (rel, exp) => { const f = require.resolve(path.join(__dirname, rel)); require.cache[f] = { id: f, filename: f, loaded: true, exports: exp }; };
const pid = crypto.randomUUID(); let secSum = 0, inserts = 0, statusParams = null, snapCalls = 0;
stub('db.js', { query: async (sql, p) => {
  if (/CREATE TABLE IF NOT EXISTS|ENABLE ROW LEVEL SECURITY|ALTER TABLE|CREATE INDEX/i.test(sql)) return { rows: [] };
  if (/INSERT INTO game_play_time/i.test(sql)) { inserts++; secSum += p[1]; return { rows: [] }; }
  if (/WITH vis AS/i.test(sql)) { snapCalls++; return { rows: [{ id: pid, visits: 7, sec: 3660, age: 0, kg: 12.5 }, { id: 'a', visits: 9, sec: 100, age: 5, kg: 99 }, { id: 'b', visits: 9, sec: 5000, age: 5, kg: 50 }, { id: 'c', visits: 8, sec: 3660, age: 3, kg: 12.5 }, { id: 'd', visits: 1, sec: 0, age: 0, kg: 0 }] }; }
  if (/UPDATE game_players SET last_status/i.test(sql)) { statusParams = p; return { rows: [] }; }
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
  r = await fetch(BASE + '/api/game/ranking'); ok(r.status === 401, 'ดูอันดับโดยไม่ล็อกอิน → 401');
  r = await fetch(BASE + '/api/game/ranking', { headers: { Cookie: ck } }); j = await r.json();
  ok(r.status === 200 && j.total === 5 && j.everyHours === 1 && j.inSnapshot === true && j.topics.length === 4 && j.topics.map((x) => x.key).join() === 'visits,playSec,bestAge,biomassKg', 'อันดับ: 4 หัวข้อ เรียงตามที่เจ้าของสั่ง + ระบุรอบอัปเดตทุก 1 ชม.');
  ok(j.topics[0].rank === 3 && j.topics[1].rank === 2 && j.topics[3].rank === 3 && j.topics[3].value === 12.5, 'อันดับแบบ dense (คะแนนเท่ากัน=อันดับเดียวกัน ถัดไปไม่ข้าม): เข้าเกม 7→#3, เวลา 3660 เท่ากับอีกคน→#2, น้ำหนักปัจจุบัน 12.5→#3');
  const before = snapCalls; await fetch(BASE + '/api/game/ranking', { headers: { Cookie: ck } }); ok(snapCalls === before && before === 1, 'เรียกซ้ำใช้ชุดข้อมูลเดิม (ไม่ดึงฐานข้อมูลใหม่ภายใน 1 ชม.)');
  ok(j.topics[2].rank === null, 'ไม่มีสถิติ (ค่า 0) → ไม่จัดอันดับ (rank เป็น null)');
  r = await fetch(BASE + '/api/game/status', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: ck }, body: JSON.stringify({ farm: 'ฟาร์ม', species: 'vannamei', age: 41.7, biomassKg: 1234.5678, stocked: true }) });
  ok(r.status === 200 && statusParams && statusParams[2] === 42 && JSON.parse(statusParams[1]).biomassKg === 1234.57, 'สถานะ: เก็บอายุสูงสุด + น้ำหนักกุ้งปัจจุบันใน last_status');
  server.close(); console.log(fail ? '\n❌ ไม่ผ่าน ' + fail : '\n✅ ผ่านทั้งหมด'); process.exit(fail ? 1 : 0);
})();
