// ทดสอบล็อกอินผู้เล่นเกม + webhook ของ OA เกม (จำลอง db และการตรวจ LINE ในหน่วยความจำ — ไม่แตะระบบจริง)
// รัน: node server/gameLoginTest.js
process.env.GAME_LINE_CHANNEL_SECRET = 'test-game-secret'; process.env.GAME_LINE_CHANNEL_ACCESS_TOKEN = 'test-game-token'; process.env.JWT_SECRET = 'test-jwt';
process.env.LINE_CHANNEL_SECRET = 'test-secretary-secret';
const path = require('path'), crypto = require('crypto'), express = require('express'), cookieParser = require('cookie-parser');
const stub = (rel, exp) => { const f = require.resolve(path.join(__dirname, rel)); require.cache[f] = { id: f, filename: f, loaded: true, exports: exp }; };
const players = new Map();   // จำลองตาราง game_players
let capVal = null, capSince = null;   /* จำลอง app_settings.game_player_cap = { cap, since } */
let bootSql = 0; const dayRows = [];   /* จำลองตาราง game_login_days */
stub('db.js', { query: async (sql, params) => {
  if (/CREATE TABLE IF NOT EXISTS game_players|CREATE TABLE IF NOT EXISTS game_login_days|ENABLE ROW LEVEL SECURITY/i.test(sql)) { bootSql++; return { rows: [] }; }
  if (/INSERT INTO game_login_days/i.test(sql)) { dayRows.push(params[0]); return { rows: [] }; }
  if (/FROM app_settings WHERE key = 'game_player_cap'/i.test(sql)) return { rows: capVal ? [{ value: { cap: capVal, since: capSince } }] : [] };
  if (/SELECT 1 FROM game_players WHERE line_user_id/i.test(sql)) return { rows: players.has(params[0]) ? [{ '?column?': 1 }] : [] };
  if (/SELECT count\(\*\)::int AS n FROM game_players WHERE created_at/i.test(sql)) return { rows: [{ n: [...players.values()].filter((p) => new Date(p.created_at) >= new Date(params[0])).length }] };
  if (/SELECT count\(\*\)::int AS n FROM game_players/i.test(sql)) return { rows: [{ n: players.size }] };
  if (/INSERT INTO game_players/i.test(sql)) { const [lid, name, pic] = params; let p = players.get(lid); if (!p) { p = { id: crypto.randomUUID(), line_user_id: lid, name, picture_url: pic, status: 'active', created_at: new Date().toISOString() }; players.set(lid, p); } else { p.name = name; if (pic) p.picture_url = pic; } return { rows: [p] }; }
  if (/FROM game_players WHERE link_code/i.test(sql)) { const p = [...players.values()].find((x) => x.link_code === params[0]); return { rows: p ? [p] : [] }; }
  if (/SELECT id, name, picture_url, status FROM game_players/i.test(sql)) { const p = [...players.values()].find((x) => x.id === params[0]); return { rows: p ? [p] : [] }; }
  if (/SELECT link_code FROM game_players/i.test(sql)) { const p = [...players.values()].find((x) => x.id === params[0]); return { rows: p ? [{ link_code: p.link_code || null }] : [] }; }
  if (/UPDATE game_players SET link_code/i.test(sql)) { const p = [...players.values()].find((x) => x.id === params[0]); if (p && !p.link_code) p.link_code = params[1]; return { rows: [] }; }
  return { rows: [] };
}, getPool: () => null });
const line = require('./line'), auth = require('./auth');
const sent = []; line.setSenderForTests(async (p, body, token) => { sent.push({ p, body, token }); });
const verifyCalls = []; line.setVerifyIdTokenForTests(async (idToken, clientId) => { verifyCalls.push({ idToken, clientId }); if (idToken === 'bad') throw new Error('x'); return { lineUserId: idToken === 'tokB' ? 'U_game_B' : idToken === 'tokNEW' ? 'U_game_NEW' : 'U_game_A', name: idToken === 'tokB' ? 'ผู้เล่น B' : idToken === 'tokNEW' ? 'ผู้เล่น ใหม่' : 'ผู้เล่น A', picture: 'https://profile.line-scdn.net/abc123' }; });
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('❌', m); } else console.log('✅', m); };
const app = express(); app.use(express.json({ verify: (req, res, buf) => { req.rawBody = buf; } })); app.use(cookieParser()); app.set('trust proxy', 1);
app.use('/api/game', require('./routes/game'));
app.get('/secretary-only', auth.requireAuth, (req, res) => res.json({ ok: true, user: req.user.id }));   // ตัวแทน API ของเลขา
const server = app.listen(0), BASE = 'http://localhost:' + server.address().port;
const call = async (method, p, body, cookie, headers) => { const r = await fetch(BASE + p, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(headers || {}) }, body: body ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined }); let j = {}; try { j = await r.json(); } catch (e) { /* ไม่มี body */ } return { s: r.status, j, cookie: (r.headers.get('set-cookie') || '').split(';')[0] }; };
const sign = (raw, secret) => crypto.createHmac('sha256', secret).update(raw).digest('base64');
(async () => {
  let r = await call('GET', '/api/game/config'); ok(r.s === 200 && r.j.liffId === '2013068430-WLM3bPqD', 'ค่าสาธารณะ: LIFF ID ของเกม (ค่าสำรองถูกต้อง)');
  r = await call('GET', '/api/game/me'); ok(r.j.player === null, 'ยังไม่ล็อกอิน → player = null');
  r = await call('POST', '/api/game/login', { idToken: 'bad' }); ok(r.s === 401, 'โทเคน LINE ไม่ผ่าน → 401');
  r = await call('POST', '/api/game/login', {}); ok(r.s === 400, 'ไม่ส่งโทเคน → 400');
  r = await call('POST', '/api/game/login', { idToken: 'tokA' }); const ck = r.cookie;
  ok(r.s === 200 && r.j.ok && r.j.player.name === 'ผู้เล่น A' && /^aq_game=/.test(ck), 'ล็อกอินสำเร็จ → ได้คุกกี้ aq_game + ชื่อผู้เล่น');
  ok(verifyCalls.every((c) => c.clientId === '2013068430'), 'ตรวจโทเคนกับ Channel ID ของ "ช่องเกม" (2013068430) ไม่ใช่ของเลขา');
  ok(players.size === 1 && bootSql >= 1, 'สร้างตาราง + บันทึกผู้เล่นใหม่ 1 คน (ไม่มีเบอร์/PIN)');
  ok(dayRows.length === 1, 'ล็อกอินแล้วจดวันที่เข้าเกม (game_login_days) 1 แถว'); r = await call('POST', '/api/game/login', { idToken: 'tokA' }); ok(players.size === 1, 'ล็อกอินซ้ำคนเดิม → ไม่สร้างบัญชีซ้ำ'); ok(dayRows.length === 1, 'ล็อกอินซ้ำในวันเดียวกัน → ไม่จดซ้ำ (เขียนฐานข้อมูลวันละครั้งต่อคน)');
  r = await call('POST', '/api/game/login', { idToken: 'tokB' }); ok(players.size === 2, 'อีกคน → บัญชีใหม่');
  r = await call('GET', '/api/game/me', null, ck); ok(r.j.player && r.j.player.name === 'ผู้เล่น A' && r.j.player.picture === 'https://profile.line-scdn.net/abc123', 'คุกกี้ → ดึงข้อมูลผู้เล่นได้ (ชื่อ+รูป)');
  // Code ID + บังคับเชื่อมบัญชีก่อนเล่น
  r = await call('GET', '/api/game/me'); ok(r.j.closed === true, 'ยังไม่ล็อกอิน → หน้าต่างปิดเกม (closed)');
  r = await call('GET', '/api/game/link-code'); ok(r.s === 401, 'ไม่ล็อกอิน ขอดู Code ID ไม่ได้');
  r = await call('GET', '/api/game/link-code', null, ck); const code = r.j.code; ok(/^[2-9A-HJKMNP-Z]{6}$/.test(code), 'ได้ Code ID 6 หลัก');
  r = await call('GET', '/api/game/link-code', null, ck); ok(r.j.code === code, 'Code ID ของคนเดิมไม่เปลี่ยน');
  r = await call('POST', '/api/game/code-login', { code: code.toLowerCase() }); ok(r.s === 200 && /^aq_game=/.test(r.cookie) && r.j.player.name === 'ผู้เล่น A', 'ใส่ Code ID → เข้าบัญชีเดิม');
  r = await call('POST', '/api/game/code-login', { code: '000000' }); ok(r.s === 401, 'รหัสผิด → 401');
  // ความแยกจากเลขา
  r = await call('GET', '/secretary-only', null, ck); ok(r.s === 401, 'คุกกี้ผู้เล่นเกม ใช้เข้า API ของเลขาไม่ได้ (401)');
  { const jwt = require('jsonwebtoken'); const tok = ck.split('=')[1]; let sameKey = true; try { jwt.verify(tok, 'test-jwt'); } catch (e) { sameKey = false; } ok(!sameKey, 'โทเคนเกมเซ็นด้วยกุญแจคนละดอกกับของเลขา (ตรวจด้วยกุญแจเลขาไม่ผ่าน)');
    const secTok = jwt.sign({ id: crypto.randomUUID(), phone: '0999', name: 'x', isAdmin: false }, 'test-jwt'); /* โทเคนเลขาจริงเซ็นด้วย JWT_SECRET */ const rr = await call('GET', '/api/game/me', null, 'aq_game=' + secTok); ok(rr.j.player === null, 'โทเคนของเลขา ใช้เป็นผู้เล่นเกมไม่ได้'); }
  r = await call('GET', '/api/game/me', null, 'aq_game=garbage'); ok(r.j.player === null, 'คุกกี้เสีย → ถือว่าไม่ได้ล็อกอิน');
  // ช่วงทดสอบจำกัดจำนวนผู้เล่น
  { const n0 = players.size; const wait = () => new Promise((x) => setTimeout(x, 5));   /* จำนวนที่ตั้ง = ผู้เล่น "ใหม่" ที่รับได้ ไม่นับคนที่มีอยู่แล้ว (เจ้าของสั่ง 2026-12-11) */
    await wait(); capVal = 1; capSince = new Date().toISOString(); await wait();   /* รับผู้เล่นใหม่ 1 คน เริ่มนับตั้งแต่ตอนนี้ */
    r = await call('POST', '/api/game/login', { idToken: 'tokB' }); ok(r.s === 200 && r.j.ok, 'ตั้งจำกัด: ผู้เล่นเดิม (ที่มีอยู่ก่อน) ล็อกอินได้ ไม่ถูกนับเป็นผู้เล่นใหม่');
    r = await call('POST', '/api/game/login', { idToken: 'tokNEW' }); ok(r.s === 200 && players.size === n0 + 1, 'ผู้เล่นใหม่คนที่ 1 เข้าได้ (ผู้เล่นเดิมไม่กินโควต้า)');
    players.set('U_game_NEW2', { id: crypto.randomUUID(), line_user_id: 'U_game_NEW2', name: 'x', status: 'active', created_at: new Date().toISOString() });   /* จำลองคนใหม่คนที่ 2 ที่ถึงก่อน */
    r = await call('POST', '/api/game/login', { idToken: 'tokB' }); ok(r.s === 200, 'เต็มแล้ว: ผู้เล่นเดิมยังเข้าได้');
    players.delete('U_game_NEW2'); players.delete('U_game_NEW'); capSince = new Date(Date.now() - 60000).toISOString(); capVal = 1;   /* ย้อนเวลาเริ่มนับ: ผู้เล่นทุกคนนับเป็น "ใหม่" → เต็ม */
    r = await call('POST', '/api/game/login', { idToken: 'tokNEW' }); ok(r.s === 403 && r.j.full === true && /ทดสอบ/.test(r.j.error) && !players.has('U_game_NEW'), 'ครบจำนวนผู้เล่นใหม่ → ผู้เล่นใหม่ถูกปฏิเสธ (403 full) ไม่สร้างบัญชี');
    r = await call('GET', '/api/game/me'); ok(r.j.player === null && r.j.closed === true && !!r.j.msg, 'ตั้งจำกัด: ผู้ที่ยังไม่ล็อกอิน → closed = true พร้อมข้อความ');
    capVal = null; capSince = null;
    r = await call('GET', '/api/game/me'); ok(r.j.closed === true, 'ไม่ตั้งจำกัด → ยังต้องเชื่อมบัญชีก่อนเล่น (closed = true)'); }
  // ระงับบัญชี
  players.get('U_game_A').status = 'banned'; r = await call('POST', '/api/game/login', { idToken: 'tokA' }); ok(r.s === 403, 'บัญชีถูกระงับ → ล็อกอินไม่ได้ (403)'); r = await call('GET', '/api/game/me', null, ck); ok(r.j.player === null, 'บัญชีถูกระงับ → /me เป็น null'); players.get('U_game_A').status = 'active';
  r = await call('POST', '/api/game/logout', {}, ck); ok(r.j.ok, 'ออกจากระบบ (ล้างคุกกี้)');
  // webhook
  const evFollow = JSON.stringify({ events: [{ type: 'follow', replyToken: 'rt1', webhookEventId: 'e1', source: { userId: 'U1' } }] });
  r = await call('POST', '/api/game/webhook', evFollow, null, { 'x-line-signature': sign(evFollow, 'wrong') }); ok(r.s === 401 && sent.length === 0, 'ลายเซ็นผิด → ทิ้ง (401) ไม่ส่งอะไร');
  r = await call('POST', '/api/game/webhook', evFollow, null, { 'x-line-signature': sign(evFollow, 'test-secretary-secret') }); ok(r.s === 401, 'ลายเซ็นของ OA เลขา ใช้กับ webhook เกมไม่ได้');
  r = await call('POST', '/api/game/webhook', evFollow, null, { 'x-line-signature': sign(evFollow, 'test-game-secret') }); await new Promise((x) => setTimeout(x, 100));
  ok(r.s === 200 && sent.length === 1 && /ขอบคุณที่มาร่วมเป็นส่วนหนึ่ง/.test(sent[0].body.messages[0].text) && sent[0].token === 'test-game-token', 'เพิ่มเพื่อน → ตอบต้อนรับ ด้วยโทเคนของ OA เกม');
  r = await call('POST', '/api/game/webhook', evFollow, null, { 'x-line-signature': sign(evFollow, 'test-game-secret') }); await new Promise((x) => setTimeout(x, 100)); ok(sent.length === 1, 'เหตุการณ์ซ้ำ (webhookEventId เดิม) → ไม่ตอบซ้ำ');
  const evAd = JSON.stringify({ events: [{ type: 'message', replyToken: 'rt2', webhookEventId: 'e2', message: { type: 'text', text: 'ลงโฆษณา' }, source: { userId: 'U1' } }] });
  await call('POST', '/api/game/webhook', evAd, null, { 'x-line-signature': sign(evAd, 'test-game-secret') }); await new Promise((x) => setTimeout(x, 100)); ok(sent.length === 1, 'พิมพ์ "ลงโฆษณา" → ปิดใช้งานชั่วคราว ไม่ตอบอะไร');
  const evOther = JSON.stringify({ events: [{ type: 'message', replyToken: 'rt3', webhookEventId: 'e3', message: { type: 'text', text: 'สวัสดี' }, source: { userId: 'U1' } }] });
  await call('POST', '/api/game/webhook', evOther, null, { 'x-line-signature': sign(evOther, 'test-game-secret') }); await new Promise((x) => setTimeout(x, 100)); ok(sent.length === 2 && /เข้าเล่นเกม/.test(sent[1].body.messages[0].text), 'ข้อความอื่น → ชี้ไปที่เมนู');
  const evOne = JSON.stringify({ events: [{ type: 'message', replyToken: 'rt4', webhookEventId: 'e4', message: { type: 'text', text: '1' }, source: { userId: 'U1' } }] });
  await call('POST', '/api/game/webhook', evOne, null, { 'x-line-signature': sign(evOne, 'test-game-secret') }); await new Promise((x) => setTimeout(x, 100)); ok(sent.length === 3 && /\/sim\n/.test(sent[2].body.messages[0].text), 'พิมพ์ "1" → ส่งลิงก์เข้าเกม');
  { const acc = []; line.setVerifyAccessTokenForTests(async (t, clientId) => { acc.push({ t, clientId }); if (t === 'badacc') throw new Error('x'); return { lineUserId: 'U_game_ACC', name: 'ผู้เล่นทางสำรอง', picture: null }; });
    let rr = await call('POST', '/api/game/login', { accessToken: 'badacc' }); ok(rr.s === 401, 'Access token ไม่ผ่าน → 401');
    rr = await call('POST', '/api/game/login', { accessToken: 'goodacc' }); ok(rr.s === 200 && rr.j.player.name === 'ผู้เล่นทางสำรอง' && /^aq_game=/.test(rr.cookie) && acc[acc.length - 1].clientId === '2013068430', 'ไม่มี ID token → ล็อกอินด้วย Access token สำรองได้ (ตรวจกับ Channel ID ของช่องเกม)');
    rr = await call('POST', '/api/game/login', { idToken: 'tokA', accessToken: 'goodacc' }); ok(rr.s === 200 && rr.j.player.name === 'ผู้เล่น A', 'มีทั้งคู่ → ใช้ ID token ก่อน');
    line.setVerifyAccessTokenForTests(null); }
  line.setSenderForTests(null); line.setVerifyIdTokenForTests(null);
  console.log(fail ? '\n❌ ไม่ผ่าน ' + fail + ' ข้อ' : '\n✅ ผ่านทั้งหมด'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.stack || e.message); process.exit(1); });
