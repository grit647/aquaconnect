// ทดสอบทะเบียนโมดูลของ Bio: ทุกช่อง state ต้องมีเจ้าของ 1 โมดูลพอดี — รัน: node server/bioModulesTest.js
const Bio = require('../public/bio.js');
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('❌', m); } else console.log('✅', m); };
const s = Bio.newWater(1, { sal: 5 }); s.dye = 0; s.cr = 0;
const owner = {}; let dup = [];
Bio.MODULES.forEach((m) => m.pools.forEach((k) => { if (owner[k]) dup.push(k + ' (' + owner[k] + ' และ ' + m.id + ')'); owner[k] = m.id; }));
ok(Bio.MODULES.length >= 10 && Bio.MODULES.every((m) => m.id && m.name && Array.isArray(m.pools) && m.where && Array.isArray(m.settings)), 'ทะเบียนโมดูลครบรูปแบบ (' + Bio.MODULES.length + ' โมดูล)');
ok(!dup.length, 'ไม่มีช่อง state ที่มีเจ้าของซ้ำ ' + dup.join(', '));
const orphan = Object.keys(s).filter((k) => !owner[k]); ok(!orphan.length, 'ทุกช่อง state มีเจ้าของ' + (orphan.length ? ' — ไม่มีเจ้าของ: ' + orphan.join(', ') : ''));
const ghost = Object.keys(owner).filter((k) => !(k in s)); ok(!ghost.length, 'ไม่มีช่องที่ลงทะเบียนแต่ไม่มีจริง' + (ghost.length ? ': ' + ghost.join(', ') : ''));
// ไฟล์โมดูลย่อยใน public/bio-mods/ ต้องมีสัญญา step() + id, อยู่ใน sim.html ก่อน bio.js, และ bio.js เรียกใช้จริง
{ const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '..', 'public', 'bio-mods'), html = fs.readFileSync(path.join(__dirname, '..', 'public', 'sim.html'), 'utf8'), bio = fs.readFileSync(path.join(__dirname, '..', 'public', 'bio.js'), 'utf8');
  fs.readdirSync(dir).filter((f) => f.endsWith('.js')).forEach((f) => { const M = require(path.join(dir, f)); const id = f.replace('.js', '');
    ok(M && M.id === id && typeof M.step === 'function', 'โมดูล ' + id + ' มี id + step()'); const tag = html.indexOf('/bio-mods/' + f), bi = html.indexOf('/bio.js"'); ok(tag >= 0 && tag < bi, 'sim.html โหลด ' + f + ' ก่อน bio.js'); ok(bio.includes('MOD.' + id + '.step('), 'bio.js เรียกใช้ MOD.' + id); }); }
// เปิด/ปิดโมดูล (2026-12-07): ปิดทีละตัว/ปิดทั้งหมด ต้องรันได้ค่าไม่เป็น NaN/ติดลบ • core ปิดไม่ได้ • ค่าเริ่มต้นเปิดหมด • เปิดหมดต้องได้ผลเหมือนไม่เคยตั้ง
{ const opt = Bio.MODULES.filter((m) => m.optional).map((m) => m.id), allOn = Bio.enabledMap();
  ok(opt.length === 10 && Bio.MODULES.find((m) => m.id === 'core').optional !== true, 'มีโมดูลปิดได้ 10 ตัว และ core ปิดไม่ได้'); ok(Object.keys(allOn).every((k) => allOn[k] === true), 'ค่าเริ่มต้น: ทุกโมดูลเปิด');
  Bio.setEnabled({ core: false }); ok(Bio.enabledMap().core === true, 'สั่งปิด core ไม่ได้ผล (ยังเปิดอยู่)'); Bio.setEnabled({ nitrify: false, nope: false }); ok(Bio.isEnabled('nitrify') === false && Bio.enabledMap().nope === undefined, 'ปิดได้เฉพาะโมดูลที่มีอยู่จริง'); Bio.setEnabled(null);
  const run = (off) => { Bio.setEnabled(off); const s = Bio.newWater(7, { sal: 15 }); Bio.setSecchi(s, 35); const out = [];
    for (let i = 0; i < 720; i++) { const hr = (6 + i * 0.25) % 24, par = Math.max(0, 1500 * Math.sin(Math.PI * (hr - 6) / 12)); const r = Bio.step(s, { T: 29, par, sal: 15, pH: 8, depth: 1.2, area: 2400, wind: 1.5, aerKw: i % 200 < 100 ? 2.2 : 0, decompG: 0, floorOrgGm2: 0, mud: 0, hour: hr, shrimpO2: 0.4, shrimpTan: 0.01, shrimpDet: 0.002, shrimpPo4: 0.0005, bacillus: 1e5, chemShock: 0 }, 900); if (!Number.isFinite(r.dCt) || !Number.isFinite(r.dAlk)) out.push('dCt/dAlk'); }
    const bad = []; (function walk(o, path) { for (const k in o) { const v = o[k], pth = path + '.' + k; if (typeof v === 'number') { if (!Number.isFinite(v) || (v < -1e-9 && !/^.(dye|cr)$/.test(pth))) bad.push(pth + '=' + v); } else if (v && typeof v === 'object') walk(v, pth); } })(s, ''); return out.concat(bad); };
  opt.forEach((id) => { const b = run({ [id]: false }); ok(!b.length, 'ปิดโมดูล ' + id + ' แล้วรัน 180 ชม. ค่าปกติ (ไม่ NaN/ติดลบ)' + (b.length ? ' — ' + b.slice(0, 3).join(', ') : '')); });
  { const b = run(Object.fromEntries(opt.map((id) => [id, false]))); ok(!b.length, 'ปิดทุกโมดูล (เหลือแค่ core) แล้วรันได้ค่าปกติ' + (b.length ? ' — ' + b.slice(0, 3).join(', ') : '')); }
  { const a = run({}), b2 = run(null); ok(!a.length && !b2.length, 'เปิดทุกโมดูล (ตั้ง {} หรือ null) รันปกติ'); }
  Bio.setEnabled(null);
}
console.log(fail ? '\n❌ ไม่ผ่าน ' + fail + ' ข้อ' : '\n✅ ผ่านทั้งหมด'); process.exit(fail ? 1 : 0);
