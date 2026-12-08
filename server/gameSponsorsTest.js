// ทดสอบระบบโลโก้สปอนเซอร์หน้าเปิดเกม (หลังบ้านอัปโหลด/เปิด-ปิด/ลบ + เส้นทางสาธารณะของเกม) — จำลองฐานข้อมูลในหน่วยความจำ
// รัน: node server/gameSponsorsTest.js
process.env.JWT_SECRET = 'test-jwt';
const path = require('path'), crypto = require('crypto'), express = require('express');
const stub = (rel, exp) => { const f = require.resolve(path.join(__dirname, rel)); require.cache[f] = { id: f, filename: f, loaded: true, exports: exp }; };
const rows = [];
stub('db.js', { query: async (sql, p) => {
  if (/CREATE TABLE IF NOT EXISTS game_sponsors|ENABLE ROW LEVEL SECURITY/i.test(sql)) return { rows: [] };
  if (/SELECT count\(\*\)::int AS c, coalesce\(max/i.test(sql)) return { rows: [{ c: rows.length, m: rows.reduce((a, r) => Math.max(a, r.sort_order), 0) }] };
  if (/INSERT INTO game_sponsors/i.test(sql)) { const r = { id: crypto.randomUUID(), name: p[0], link_url: p[1], mime: p[2], data: p[3], enabled: false, sort_order: p[4], duration_sec: p[5], v: 1 }; rows.push(r); return { rows: [{ id: r.id }] }; }
  if (/SELECT count\(\*\)::int AS c FROM game_sponsors WHERE enabled/i.test(sql)) return { rows: [{ c: rows.filter((r) => r.enabled && r.id !== p[0]).length }] };
  if (/^UPDATE game_sponsors SET/i.test(sql)) { const r = rows.find((x) => x.id === p[p.length - 1]); if (!r) return { rows: [] }; const m = sql.match(/SET (.*), updated_at/)[1].split(', '); m.forEach((a, i) => { const col = a.split(' = ')[0]; r[col === 'link_url' ? 'link_url' : col] = p[i]; }); return { rows: [{ id: r.id }] }; }
  if (/^DELETE FROM game_sponsors/i.test(sql)) { const i = rows.findIndex((x) => x.id === p[0]); if (i >= 0) rows.splice(i, 1); return { rows: [] }; }
  if (/SELECT id, name, link_url, enabled, sort_order/i.test(sql)) return { rows: [...rows].sort((a, b) => a.sort_order - b.sort_order) };
  if (/SELECT id, name, link_url, duration_sec, extract.*WHERE enabled/is.test(sql)) return { rows: rows.filter((r) => r.enabled).sort((a, b) => a.sort_order - b.sort_order).slice(0, p[0]) };
  if (/SELECT mime, data FROM game_sponsors WHERE id = \$1 AND enabled/i.test(sql)) { const r = rows.find((x) => x.id === p[0] && x.enabled); return { rows: r ? [r] : [] }; }
  if (/SELECT mime, data FROM game_sponsors WHERE id = \$1/i.test(sql)) { const r = rows.find((x) => x.id === p[0]); return { rows: r ? [r] : [] }; }
  return { rows: [] };
}, getPool: () => null });
const auth = require('./auth'); let isAdmin = true; auth.requireAdmin = (req, res, next) => (isAdmin ? next() : res.status(403).json({ error: 'no' }));
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('❌', m); } else console.log('✅', m); };
const app = express(); app.use(express.json({ limit: '2mb' })); app.use('/api/game', require('./routes/game')); app.use('/api/admin', require('./routes/admin'));
const server = app.listen(0), BASE = 'http://localhost:' + server.address().port;
const call = async (m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); const ct = r.headers.get('content-type') || ''; let j = {}; if (/json/.test(ct)) { try { j = await r.json(); } catch (e) { /* ว่าง */ } } else await r.arrayBuffer(); return { s: r.status, j, ct }; };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64').toString('base64');
(async () => {
  let r = await call('GET', '/api/game/sponsors'); ok(r.s === 200 && r.j.sponsors.length === 0, 'ยังไม่มีสปอนเซอร์ → รายการว่าง (เกมไม่โชว์ช่อง)');
  r = await call('POST', '/api/admin/game-sponsors', { name: 'บริษัท ก', link: 'javascript:alert(1)', mimeType: 'image/png', data: PNG }); ok(r.s === 400, 'ลิงก์ที่ไม่ใช่ https → ปฏิเสธ');
  r = await call('POST', '/api/admin/game-sponsors', { name: 'x', mimeType: 'image/svg+xml', data: PNG }); ok(r.s === 400, 'ชนิดไฟล์ไม่ใช่ PNG/JPG/WEBP (เช่น SVG) → ปฏิเสธ');
  r = await call('POST', '/api/admin/game-sponsors', { name: 'x', mimeType: 'image/jpeg', data: PNG }); ok(r.s === 400, 'ไฟล์ไม่ตรงกับชนิดที่ระบุ (magic bytes) → ปฏิเสธ');
  r = await call('POST', '/api/admin/game-sponsors', { name: 'x', mimeType: 'image/png', data: '<script>' }); ok(r.s === 400, 'ข้อมูลรูปไม่ใช่ base64 → ปฏิเสธ');
  const ids = [];
  for (let i = 0; i < 7; i++) { r = await call('POST', '/api/admin/game-sponsors', { name: 'บริษัท ' + i, link: i === 0 ? 'https://example.com' : '', mimeType: 'image/png', data: PNG }); ids.push(r.j.id); }
  ok(ids.every(Boolean) && rows.length === 7 && rows.every((x) => !x.enabled), 'อัปโหลดได้ 7 รายการ และทุกอันเริ่มที่ "ปิด"');
  r = await call('GET', '/api/game/sponsors'); ok(r.j.sponsors.length === 0, 'ยังปิดอยู่ทั้งหมด → เกมไม่เห็นสักเจ้า');
  r = await call('GET', '/api/game/sponsors/' + ids[0] + '/img'); ok(r.s === 404, 'รูปที่ปิดอยู่ → เกมดึงรูปตรงๆ ไม่ได้ (404)');
  for (let i = 0; i < 6; i++) { r = await call('PATCH', '/api/admin/game-sponsors/' + ids[i], { enabled: true }); ok(r.s === 200, 'เปิดเจ้าที่ ' + (i + 1)); }
  r = await call('PATCH', '/api/admin/game-sponsors/' + ids[6], { enabled: true }); ok(r.s === 400 && /6/.test(r.j.error), 'เปิดเจ้าที่ 7 → ปฏิเสธ (สูงสุด 6)');
  r = await call('GET', '/api/game/sponsors'); ok(r.j.sponsors.every((x) => x.sec === 6) && r.j.sponsors.length === 6 && /^\/api\/game\/sponsors\/[0-9a-f-]{36}\/img\?v=\d+$/.test(r.j.sponsors[0].img) && r.j.sponsors[0].link === 'https://example.com', 'เกมเห็น 6 เจ้า เรียงตามลำดับ พร้อมลิงก์รูป/ลิงก์เว็บ');
  r = await call('GET', r.j.sponsors[0].img.replace(/\?.*/, '')); ok(r.s === 200 && /image\/png/.test(r.ct), 'ดึงรูปที่เปิดอยู่ได้ (image/png)');
  r = await call('PATCH', '/api/admin/game-sponsors/' + ids[0], { enabled: false }); r = await call('GET', '/api/game/sponsors'); ok(r.j.sponsors.length === 5, 'ปิดเจ้าหนึ่ง → หายจากเกมทันที');
  r = await call('PATCH', '/api/admin/game-sponsors/' + ids[1], { sec: 12 }); ok(r.s === 200, 'ตั้งเวลาแสดงเจ้าที่ 2 เป็น 12 วินาที'); r = await call('GET', '/api/game/sponsors'); ok(r.j.sponsors.some((x) => x.sec === 12), 'เกมได้ค่าวินาทีของแต่ละเจ้า (sec=12)');
  r = await call('PATCH', '/api/admin/game-sponsors/' + ids[1], { sec: 0 }); ok(r.s === 400, 'เวลาแสดง 0 วินาที → ปฏิเสธ'); r = await call('PATCH', '/api/admin/game-sponsors/' + ids[1], { sec: 99 }); ok(r.s === 400, 'เวลาแสดง 99 วินาที → ปฏิเสธ (สูงสุด 30)');
  r = await call('POST', '/api/admin/game-sponsors', { name: 'y', sec: 'abc', mimeType: 'image/png', data: PNG }); ok(r.s === 400, 'อัปโหลดพร้อมเวลาที่ไม่ใช่ตัวเลข → ปฏิเสธ');
  r = await call('PATCH', '/api/admin/game-sponsors/' + ids[1], { link: 'http://insecure.com' }); ok(r.s === 400, 'แก้ลิงก์เป็น http ธรรมดา → ปฏิเสธ');
  r = await call('DELETE', '/api/admin/game-sponsors/' + ids[6]); r = await call('GET', '/api/admin/game-sponsors'); ok(r.j.sponsors.length === 6 && r.j.max === 6, 'ลบแล้วเหลือ 6 รายการในหลังบ้าน');
  r = await call('GET', '/api/admin/game-sponsors/' + ids[0] + '/img'); ok(r.s === 200, 'หลังบ้านดูรูปที่ปิดอยู่ได้');
  isAdmin = false; r = await call('POST', '/api/admin/game-sponsors', { mimeType: 'image/png', data: PNG }); ok(r.s === 403, 'ไม่ใช่แอดมิน → อัปโหลดไม่ได้');
  r = await call('GET', '/api/game/sponsors'); ok(r.s === 200, 'เส้นทางของเกม (อ่านอย่างเดียว) เปิดสาธารณะได้');
  console.log(fail ? '\n❌ ไม่ผ่าน ' + fail + ' ข้อ' : '\n✅ ผ่านทั้งหมด'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.stack || e.message); process.exit(1); });
