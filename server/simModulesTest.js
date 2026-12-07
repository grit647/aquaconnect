// ทดสอบเส้นทางเปิด/ปิดโมดูลน้ำของหลังบ้าน (ไม่ต้องใช้ฐานข้อมูลจริง — จำลอง db/auth ในหน่วยความจำ)
// รัน: node server/simModulesTest.js
const path = require('path'), express = require('express');
const stub = (rel, exp) => { const f = require.resolve(path.join(__dirname, rel)); require.cache[f] = { id: f, filename: f, loaded: true, exports: exp }; };
const store = {};   // จำลองตาราง app_settings
stub('db.js', { query: async (sql, params) => {
  if (/^\s*SELECT value FROM app_settings/i.test(sql)) { const k = (/key = '([a-z_]+)'/.exec(sql) || [])[1]; return { rows: store[k] ? [{ value: store[k] }] : [] }; }
  if (/INSERT INTO app_settings/i.test(sql)) { const k = (/VALUES \('([a-z_]+)'/.exec(sql) || [])[1]; store[k] = JSON.parse(params[0]); return { rows: [] }; }
  return { rows: [] };
}, getPool: () => null });
stub('auth.js', { requireAdmin: (req, res, next) => next() });
stub('credits.js', {});
const adminRouter = require('./routes/admin.js'), Bio = require('../public/bio.js');
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('❌', m); } else console.log('✅', m); };
const app = express(); app.use(express.json()); app.use('/api/admin', adminRouter);
app.get('/api/sim/modules', async (req, res) => { try { res.json({ modules: await adminRouter.readSimModules() }); } catch (e) { res.json({ modules: null }); } });
const server = app.listen(0), BASE = 'http://localhost:' + server.address().port;
const call = async (method, p, body) => { const r = await fetch(BASE + p, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch (e) { /* ไม่มี body */ } return { s: r.status, j }; };
(async () => {
  let r = await call('GET', '/api/admin/sim-modules');
  ok(r.s === 200 && r.j.modules.length === Bio.MODULES.length, 'GET รายการโมดูล ' + r.j.modules.length + ' ตัว (ตรงทะเบียนในเกม)');
  ok(r.j.modules.every((m) => m.enabled === true), 'ค่าเริ่มต้น: เปิดทุกตัว (ไม่เคยตั้ง)');
  ok(r.j.modules.find((m) => m.id === 'core').optional === false && r.j.modules.filter((m) => m.optional).length === 10, 'core ปิดไม่ได้ + ปิดได้ 10 ตัว');
  r = await call('PUT', '/api/admin/sim-modules', { modules: { nitrify: false } });
  ok(r.s === 200 && r.j.modules.nitrify === false && r.j.modules.phyto === true, 'PUT ปิด nitrify ตัวเดียว (ที่เหลือยังเปิด)');
  r = await call('GET', '/api/sim/modules'); ok(r.j.modules && r.j.modules.nitrify === false && r.j.modules.zoo === true, 'เกมอ่านได้ (GET /api/sim/modules) nitrify=ปิด');
  r = await call('PUT', '/api/admin/sim-modules', { modules: { core: false } }); ok(r.s === 400 && /core/.test(r.j.error), 'ปิด core ถูกปฏิเสธ (400)');
  r = await call('PUT', '/api/admin/sim-modules', { modules: { nope: false } }); ok(r.s === 400, 'โมดูลที่ไม่มีถูกปฏิเสธ (400)');
  r = await call('PUT', '/api/admin/sim-modules', { modules: { zoo: 'no' } }); ok(r.s === 400, 'ค่าที่ไม่ใช่ true/false ถูกปฏิเสธ (400)');
  r = await call('GET', '/api/sim/modules'); ok(r.j.modules.nitrify === false && r.j.modules.zoo === true, 'คำขอที่ผิดไม่ทำให้ค่าที่บันทึกไว้เปลี่ยน');
  r = await call('PUT', '/api/admin/sim-modules', { modules: { nitrify: true, optics: false } }); ok(r.j.modules.nitrify === true && r.j.modules.optics === false, 'เปิด nitrify กลับ + ปิด optics');
  Bio.setEnabled(r.j.modules); ok(Bio.isEnabled('optics') === false && Bio.isEnabled('nitrify') === true && Bio.enabledMap().core === true, 'ส่งค่าจากเซิร์ฟเวอร์เข้า Bio.setEnabled ได้ตรง');
  Bio.setEnabled(null);
  // ค่าตั้งสายพันธุ์: "กินอาหารธรรมชาติ (%)" (2026-12-07)
  r = await call('GET', '/api/admin/sim-strains'); const nf = r.j.fields && r.j.fields.find((f) => f.key === 'nat');
  ok(r.s === 200 && nf && nf.min === 0 && nf.max === 150 && /ธรรมชาติ/.test(nf.label), 'หลังบ้านมีค่า "กินอาหารธรรมชาติ (%)" ช่วง 0–150'); ok(r.j.strains.every((x) => x.cfg.nat === 100 && x.def.nat === 100), 'ค่าเริ่มต้นทุกสายพันธุ์ = 100%');
  const sk = r.j.strains[0].key; r = await call('PUT', '/api/admin/sim-strains', { strain: sk, values: { nat: 40 } }); ok(r.s === 200, 'PUT ตั้ง 40% ผ่าน'); r = await call('GET', '/api/admin/sim-strains'); ok(r.j.strains.find((x) => x.key === sk).cfg.nat === 40 && r.j.strains.filter((x) => x.key !== sk).every((x) => x.cfg.nat === 100), 'บันทึกเฉพาะสายพันธุ์นั้น (ที่เหลือยัง 100%)');
  r = await call('PUT', '/api/admin/sim-strains', { strain: sk, values: { nat: 999 } }); ok(r.s === 400, 'ค่าเกินช่วงถูกปฏิเสธ (400)');
  console.log(fail ? '\n❌ ไม่ผ่าน ' + fail + ' ข้อ' : '\n✅ ผ่านทั้งหมด'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.stack || e.message); process.exit(1); });
