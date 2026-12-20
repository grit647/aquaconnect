// ทดสอบเซฟฟาร์มตามบัญชี (จำลองฐานข้อมูลในหน่วยความจำ — ไม่แตะระบบจริง) รัน: node server/gameSaveTest.js
process.env.JWT_SECRET = 'test-jwt';
const path = require('path'), zlib = require('zlib'), express = require('express'), cookieParser = require('cookie-parser');
const saves = new Map(); const PID = '11111111-1111-1111-1111-111111111111';
const f = require.resolve(path.join(__dirname, 'db.js'));
require.cache[f] = { id: f, filename: f, loaded: true, exports: { getPool: () => null, query: async (sql, p) => {
  if (/FROM game_players WHERE id/.test(sql)) return { rows: p[0] === PID ? [{ id: PID, status: 'active' }] : [] };
  if (/SELECT rev, saved_at/.test(sql)) { const r = saves.get(p[0]); return { rows: r ? [{ rev: r.rev, saved_at: r.savedAt, has: !!r.data }] : [] }; }
  if (/SELECT rev, data/.test(sql)) { const r = saves.get(p[0]); return { rows: r ? [r] : [] }; }
  if (/INSERT INTO game_saves/.test(sql)) { if (!saves.has(p[0])) saves.set(p[0], { rev: 0, data: null }); return { rows: [] }; }
  if (/UPDATE game_saves SET prev_data = data, data = \$3/.test(sql)) { const r = saves.get(p[0]); if (r.rev !== p[1]) return { rows: [] }; Object.assign(r, { prev: r.data, data: p[2], rev: r.rev + 1, savedAt: p[3] }); return { rows: [{ rev: r.rev }] }; }
  if (/data = NULL/.test(sql)) { const r = saves.get(p[0]); if (r) Object.assign(r, { prev: r.data, data: null, rev: r.rev + 1, savedAt: null }); return { rows: [] }; }
  return { rows: [] };
} } };
const game = require('./routes/game');
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('❌', m); } else console.log('✅', m); };
const app = express(); app.use(cookieParser()); app.use('/api/game/save', require('./routes/gameSave'));
const server = app.listen(0), BASE = 'http://localhost:' + server.address().port + '/api/game/save';
(async () => {
  let captured = ''; game.setCookie({ headers: {}, secure: false }, { cookie: (n, v) => { captured = n + '=' + v; } }, PID); const cookie = captured;
  const call = (m, p, body, ck) => fetch(BASE + p, { method: m, headers: Object.assign({ 'Content-Type': 'application/octet-stream' }, ck === null ? {} : { Cookie: cookie }), body });
  const farm = (n) => zlib.gzipSync(JSON.stringify({ v: 1, savedAt: n, game: { cfg: { name: 'ฟาร์ม' + n } } }));
  let r = await call('GET', '/meta', undefined, null); ok(r.status === 401, 'ไม่ล็อกอิน → 401');
  r = await (await call('GET', '/meta')).json(); ok(r.rev === 0 && r.has === false && r.pid === PID, 'บัญชีใหม่ยังไม่มีฟาร์ม');
  r = await call('PUT', '?base=0', farm(1)); ok(r.status === 200 && (await r.json()).rev === 1, 'ส่งฟาร์มครั้งแรก → รุ่น 1');
  r = await call('PUT', '?base=0', farm(2)); ok(r.status === 409, 'เครื่องข้อมูลเก่าเขียนทับไม่ได้ (409)');
  r = await call('GET', '/data'); const d = await r.json(); ok(d.game.cfg.name === 'ฟาร์ม1' && r.headers.get('x-save-rev') === '1', 'ดึงฟาร์มกลับได้ ตรงกับที่ส่ง');
  r = await call('PUT', '?base=1', Buffer.from('not gzip')); ok(r.status === 400, 'ข้อมูลเสีย → 400');
  r = await call('DELETE', ''); r = await (await call('GET', '/meta')).json(); ok(r.has === false && r.rev === 2, 'ลบแล้วไม่มีฟาร์ม รุ่นเดินต่อ');
  ok(saves.get(PID).prev, 'ยังเก็บรุ่นก่อนหน้าไว้กู้คืน');
  server.close(); console.log(fail ? '❌ ไม่ผ่าน ' + fail + ' ข้อ' : '✅ ผ่านทั้งหมด'); process.exitCode = fail ? 1 : 0;
})();
