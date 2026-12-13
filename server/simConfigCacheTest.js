// ทดสอบแคชค่าตั้งเกม: node server/simConfigCacheTest.js (ไม่แตะฐานข้อมูล)
const sc = require('./simConfigCache');
let failures = 0; const check = (label, ok, extra) => { if (!ok) failures++; console.log((ok ? '✅ ' : '❌ ') + label + (extra ? '  → ' + extra : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  let n = 0; const slow = async () => { n++; await sleep(30); return { v: n }; };
  const a = await sc.cached('k1', 60000, slow), b = await sc.cached('k1', 60000, slow);
  check('เรียกซ้ำภายในอายุ → อ่านครั้งเดียว ได้ค่าเดิม', n === 1 && a.v === 1 && b === a, 'อ่าน ' + n + ' ครั้ง');

  n = 0; const [x, y, z] = await Promise.all([sc.cached('k2', 60000, slow), sc.cached('k2', 60000, slow), sc.cached('k2', 60000, slow)]);
  check('ผู้ขอพร้อมกัน 3 คน → อ่านครั้งเดียว (ไม่ยิงฐานข้อมูลซ้ำ)', n === 1 && x === y && y === z, 'อ่าน ' + n + ' ครั้ง');

  n = 0; await sc.cached('k3', 20, slow); await sleep(40); const e2 = await sc.cached('k3', 20, slow);
  check('หมดอายุ (TTL) → อ่านใหม่', n === 2 && e2.v === 2, 'อ่าน ' + n + ' ครั้ง');

  n = 0; await sc.cached('k4', 60000, slow); sc.clear(); const c2 = await sc.cached('k4', 60000, slow);
  check('clear() → อ่านค่าใหม่ทันที (แอดมินแก้แล้วผู้เล่นเห็นของใหม่)', n === 2 && c2.v === 2);

  let calls = 0; const failing = async () => { calls++; throw new Error('db down'); };
  let threw = 0; for (let i = 0; i < 2; i++) { try { await sc.cached('k5', 60000, failing); } catch (e) { threw++; } }
  check('ผลที่ล้มเหลวไม่ถูกแคช (ลองอ่านใหม่ทุกครั้ง)', threw === 2 && calls === 2);
  let ok5 = await sc.cached('k5', 60000, async () => 'ok'); check('หลังล้มเหลว อ่านสำเร็จแล้วแคชได้ตามปกติ', ok5 === 'ok' && (await sc.cached('k5', 60000, async () => 'other')) === 'ok');

  const syncFail = () => { throw new Error('sync'); }; let sThrew = false; try { await sc.cached('k6', 1000, syncFail); } catch (e) { sThrew = e.message === 'sync'; } check('ฟังก์ชันที่โยน error ทันที (ไม่ async) ไม่ทำให้แคชพัง', sThrew);

  n = 0; const pending = sc.cached('k7', 60000, slow); sc.clear(); await pending; const after = await sc.cached('k7', 60000, slow);
  check('ผลที่เริ่มอ่านก่อน clear() ไม่ถูกเก็บค้าง (กันค่าเก่าย้อนกลับมา)', after.v === 2 && n === 2, 'อ่าน ' + n + ' ครั้ง');

  // ทดสอบความเร็วเมื่อแคชอุ่นแล้ว
  const t0 = process.hrtime.bigint(); for (let i = 0; i < 1000; i++) await sc.cached('k1', 60000, slow); const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  check('อ่านจากแคช 1,000 ครั้งใช้เวลารวม < 50 ms', ms < 50, ms.toFixed(1) + ' ms');
  console.log(failures ? '\n❌ ไม่ผ่าน ' + failures + ' ข้อ' : '\n✅ ผ่านทั้งหมด'); process.exit(failures ? 1 : 0);
})();
