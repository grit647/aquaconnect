// ทดสอบโปรไฟล์ผู้เล่น + ติชม/เสนอแนะ (ปุ่มในริชเมน OA เกม) และหน้าหลังบ้านรับข้อความ — จำลองฐานข้อมูลในหน่วยความจำ
// รัน: node server/gameProfileTest.js
process.env.GAME_LINE_CHANNEL_SECRET = 's'; process.env.GAME_LINE_CHANNEL_ACCESS_TOKEN = 't'; process.env.JWT_SECRET = 'test-jwt';
const path = require('path'), crypto = require('crypto'), express = require('express'), cookieParser = require('cookie-parser');
const stub = (rel, exp) => { const f = require.resolve(path.join(__dirname, rel)); require.cache[f] = { id: f, filename: f, loaded: true, exports: exp }; };
const players = new Map(), fb = [];
stub('db.js', { query: async (sql, p) => {
  if (/CREATE TABLE IF NOT EXISTS|ENABLE ROW LEVEL SECURITY|ALTER TABLE game_players ADD COLUMN/i.test(sql)) return { rows: [] };
  if (/INSERT INTO game_login_days/i.test(sql)) return { rows: [] };
  if (/INSERT INTO game_players/i.test(sql)) { const [lid, name, pic] = p; let x = players.get(lid); if (!x) { x = { id: crypto.randomUUID(), line_user_id: lid, name, picture_url: pic, status: 'active' }; players.set(lid, x); } return { rows: [x] }; }
  if (/SELECT name, picture_url, display_name, profile_status/i.test(sql)) { const x = [...players.values()].find((y) => y.id === p[0]); return { rows: x ? [x] : [] }; }
  if (/^UPDATE game_players SET display_name/i.test(sql)) { const x = [...players.values()].find((y) => y.id === p[0] && y.status === 'active'); if (!x) return { rows: [] }; Object.assign(x, { display_name: p[1], profile_status: p[2], profile_province: p[3], profile_exp: p[4] }); return { rows: [{ id: x.id }] }; }
  if (/SELECT count\(\*\)::int AS c FROM game_feedback WHERE player_id/i.test(sql)) return { rows: [{ c: fb.filter((f) => f.player_id === p[0]).length }] };
  if (/INSERT INTO game_feedback/i.test(sql)) { fb.push({ id: crypto.randomUUID(), player_id: p[0], kind: p[1], message: p[2], status: 'new', created_at: new Date() }); return { rows: [] }; }
  if (/FROM game_feedback f LEFT JOIN game_players/i.test(sql)) { const only = /WHERE f.status = 'new'/.test(sql); return { rows: fb.filter((f) => !only || f.status === 'new').map((f) => { const x = [...players.values()].find((y) => y.id === f.player_id) || {}; return { ...f, name: x.name, picture_url: x.picture_url, display_name: x.display_name, profile_status: x.profile_status, profile_province: x.profile_province, profile_exp: x.profile_exp }; }) }; }
  if (/count\(\*\) FILTER \(WHERE status = 'new'\)::int AS n, count\(\*\)::int AS total FROM game_feedback/i.test(sql)) return { rows: [{ n: fb.filter((f) => f.status === 'new').length, total: fb.length }] };
  if (/^UPDATE game_feedback SET status/i.test(sql)) { const f = fb.find((x) => x.id === p[0]); if (!f) return { rows: [] }; f.status = p[1]; return { rows: [{ id: f.id }] }; }
  if (/^DELETE FROM game_feedback/i.test(sql)) { const i = fb.findIndex((x) => x.id === p[0]); if (i >= 0) fb.splice(i, 1); return { rows: [] }; }
  return { rows: [] };
}, getPool: () => null });
const line = require('./line'), auth = require('./auth'); auth.requireAdmin = (req, res, next) => (req.get('x-admin') ? next() : res.status(403).json({ error: 'no' }));
line.setVerifyIdTokenForTests(async (t) => ({ lineUserId: 'U_' + t, name: 'ผู้เล่น ' + t, picture: 'https://profile.line-scdn.net/x' }));
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('❌', m); } else console.log('✅', m); };
const app = express(); app.use(express.json()); app.use(cookieParser()); app.use('/api/game', require('./routes/game')); app.use('/api/admin', require('./routes/admin'));
const server = app.listen(0), BASE = 'http://localhost:' + server.address().port;
const call = async (m, p, b, ck, admin) => { const r = await fetch(BASE + p, { method: m, headers: { 'Content-Type': 'application/json', ...(ck ? { Cookie: ck } : {}), ...(admin ? { 'x-admin': '1' } : {}) }, body: b ? JSON.stringify(b) : undefined }); let j = {}; try { j = await r.json(); } catch (e) { /* ว่าง */ } return { s: r.status, j, ck: (r.headers.get('set-cookie') || '').split(';')[0] }; };
(async () => {
  let r = await call('GET', '/api/game/profile'); ok(r.s === 401, 'ยังไม่ล็อกอิน → ดูโปรไฟล์ไม่ได้ (401)');
  r = await call('POST', '/api/game/feedback', { message: 'สวัสดีครับ' }); ok(r.s === 401, 'ยังไม่ล็อกอิน → ส่งติชมไม่ได้ (401)');
  r = await call('POST', '/api/game/login', { idToken: 'A' }); const ck = r.ck; ok(r.s === 200 && /^aq_game=/.test(ck), 'ล็อกอินผู้เล่น A');
  r = await call('GET', '/api/game/profile', null, ck); ok(r.s === 200 && r.j.player.name === 'ผู้เล่น A' && r.j.profile.status === '' && r.j.options.status.farmer && r.j.options.exp.lt1 && r.j.options.kinds.bug, 'โปรไฟล์ยังว่าง + ได้รายการตัวเลือก (สถานะ/ประสบการณ์/ประเภทติชม)');
  r = await call('PUT', '/api/game/profile', { status: 'hacker', province: 'สมุทรสาคร', exp: 'lt1' }, ck); ok(r.s === 400, 'สถานะนอกรายการ → ปฏิเสธ');
  r = await call('PUT', '/api/game/profile', { status: 'farmer', province: 'สมุทรสาคร', exp: 'x' }, ck); ok(r.s === 400, 'ประสบการณ์นอกรายการ → ปฏิเสธ');
  r = await call('PUT', '/api/game/profile', { status: 'farmer', province: '', exp: 'lt1' }, ck); ok(r.s === 400, 'ไม่เลือกจังหวัด → ปฏิเสธ');
  r = await call('PUT', '/api/game/profile', { displayName: '  พี่ต้น  ', status: 'farmer', province: 'สมุทรสาคร', exp: 'y3_5' }, ck); ok(r.s === 200, 'บันทึกโปรไฟล์สำเร็จ');
  r = await call('GET', '/api/game/profile', null, ck); ok(r.j.profile.status === 'farmer' && r.j.profile.province === 'สมุทรสาคร' && r.j.profile.exp === 'y3_5' && r.j.profile.displayName === 'พี่ต้น', 'อ่านกลับมาตรงกัน (ตัดช่องว่างชื่อ)');
  r = await call('POST', '/api/game/feedback', { kind: 'bug', message: 'ab' }, ck); ok(r.s === 400, 'ข้อความสั้นเกิน → ปฏิเสธ');
  r = await call('POST', '/api/game/feedback', { kind: 'bug', message: 'x'.repeat(1001) }, ck); ok(r.s === 400, 'ข้อความยาวเกิน 1,000 → ปฏิเสธ');
  r = await call('POST', '/api/game/feedback', { kind: 'bug', message: 'ปุ่มบันทึกกดแล้วไม่ตอบสนอง' }, ck); ok(r.s === 200 && fb.length === 1 && fb[0].kind === 'bug', 'ส่งติชมสำเร็จ (ประเภทแจ้งปัญหา)');
  r = await call('POST', '/api/game/feedback', { kind: 'weird', message: 'ประเภทแปลก' }, ck); ok(r.s === 200 && fb[1].kind === 'other', 'ประเภทไม่รู้จัก → ถือเป็น "อื่นๆ"');
  for (let i = 0; i < 8; i++) await call('POST', '/api/game/feedback', { message: 'ข้อความที่ ' + i }, ck);
  r = await call('POST', '/api/game/feedback', { message: 'เกินโควต้ารายวัน' }, ck); ok(r.s === 429, 'ส่งเกินวันละ 10 ครั้ง → 429');
  r = await call('GET', '/api/admin/game-feedback'); ok(r.s === 403, 'ไม่ใช่แอดมิน → ดูติชมไม่ได้');
  r = await call('GET', '/api/admin/game-feedback', null, null, true); ok(r.s === 200 && r.j.total === 10 && r.j.newCount === 10 && r.j.items.length === 10, 'หลังบ้านเห็นติชมทั้ง 10 ข้อความ (ใหม่ 10)');
  const it = r.j.items.find((x) => x.kindKey === 'bug'); ok(it && it.player.name === 'พี่ต้น' && /เกษตรกร/.test(it.player.status) && it.player.province === 'สมุทรสาคร' && /3–5/.test(it.player.exp) && it.kind === 'แจ้งปัญหา/บั๊ก', 'หลังบ้านเห็นชื่อ+สถานะ+จังหวัด+ประสบการณ์ของผู้ส่ง');
  r = await call('PATCH', '/api/admin/game-feedback/' + it.id, { status: 'read' }, null, true); ok(r.s === 200, 'ทำเครื่องหมายอ่านแล้ว');
  r = await call('GET', '/api/admin/game-feedback?status=new', null, null, true); ok(r.j.newCount === 9 && r.j.items.length === 9, 'กรอง "ยังไม่อ่าน" เหลือ 9');
  r = await call('PATCH', '/api/admin/game-feedback/' + it.id, { status: 'bogus' }, null, true); ok(r.s === 400, 'สถานะแปลก → ปฏิเสธ');
  r = await call('DELETE', '/api/admin/game-feedback/' + it.id, null, null, true); r = await call('GET', '/api/admin/game-feedback', null, null, true); ok(r.j.total === 9, 'ลบข้อความได้');
  line.setVerifyIdTokenForTests(null);
  console.log(fail ? '\n❌ ไม่ผ่าน ' + fail + ' ข้อ' : '\n✅ ผ่านทั้งหมด'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.stack || e.message); process.exit(1); });
