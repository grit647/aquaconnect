// ทดสอบ "กินอาหารธรรมชาติ" (2026-12-07): ค่าตั้งต่อสายพันธุ์ (nat %) + กุ้งกินแล้วหักออกจากแพลงก์ตอน/สัตว์หน้าดินในบ่อ
// รัน: node server/natFoodTest.js
const fs = require('fs'), path = require('path');
const S = require('../public/shrimp.js');
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('❌', m); } else console.log('✅', m); };
function mkGrid() { const nx = 40, nz = 30, cs = 2, N = nx * nz, mask = new Uint8Array(N); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const dx = (i - nx / 2) / (nx / 2 - 1), dz = (j - nz / 2) / (nz / 2 - 1); if (dx * dx + dz * dz < 1) mask[j * nx + i] = 1; } return { nx, nz, cs, N, mask, x0: -nx, z0: -nz }; }
const mkEnv = (g, nat) => ({ grid: g, doL: new Float32Array(g.N).fill(6), feed: new Float32Array(g.N), T: 29, sal: 15, pH: 8.1, nh3: 0.01, no2: 0.05, ca: 200, mg: 600, alk: 120, protein: 0.38, nat, risk: 0, depth: 1.2, hour: 12 });
const keys = Object.keys(S.STRAINS);
ok(keys.every((k) => S.CFG_DEFAULT[k].nat === 100 && S.STRAINS[k].nat === 100), 'ค่าเริ่มต้น "กินอาหารธรรมชาติ" = 100% ทุกสายพันธุ์ (' + keys.length + ' สายพันธุ์)');
{ const k = keys[0]; S.setCfg({ [k]: { nat: 60 } }); ok(S.STRAINS[k].nat === 60, 'ตั้งค่าได้ (60%)'); S.setCfg({ [k]: { nat: -5 } }); ok(S.STRAINS[k].nat === 60, 'ค่าติดลบถูกปฏิเสธ (ยังเป็น 60)'); S.setCfg({ [k]: { nat: 999 } }); ok(S.STRAINS[k].nat === 60, 'ค่าเกินช่วง (999) ถูกปฏิเสธ'); S.setCfg({ [k]: { nat: 0 } }); ok(S.STRAINS[k].nat === 0, 'ตั้ง 0% ได้ (ไม่กินเลย)'); S.setCfg({ [k]: { nat: 100 } }); }
// กุ้งเล็กกินอาหารธรรมชาติ: natG มากกว่า 0 และเป็นสัดส่วนตามค่าสายพันธุ์
const run = (natPct) => { const k = keys[0]; S.setCfg({ [k]: { nat: natPct } }); const g = mkGrid(), env = mkEnv(g, 0.8), pop = S.create({ n: 3000, strain: k, w0: 0.5, seed: 9, grid: g }); let natG = 0, tan = 0, det = 0, o2 = 0; for (let t = 0; t < 12; t++) { const r = S.stepSlice(pop, env, 1800, 0, 1); natG += r.natG; tan += r.tan; det += r.det; o2 += r.o2; } S.setCfg({ [k]: { nat: 100 } }); return { natG, tan, det, o2, w: Array.from(pop.w).reduce((a, b) => a + b, 0) / pop.n }; };
const a100 = run(100), a50 = run(50), a0 = run(0);
ok(a100.natG > 0, 'กุ้งเล็กกินอาหารธรรมชาติจริง (natG ' + a100.natG.toFixed(2) + ' ก.)'); ok(a0.natG === 0, 'ตั้ง 0% → ไม่กินอาหารธรรมชาติเลย'); ok(a50.natG > 0.3 * a100.natG && a50.natG < 0.7 * a100.natG, 'ตั้ง 50% → กินราวครึ่งหนึ่งของ 100% (' + (a50.natG / a100.natG * 100).toFixed(0) + '%)');
ok(a100.tan > a0.tan && a100.det > a0.det && a100.o2 > a0.o2, 'กินอาหารธรรมชาติแล้วมีของเสีย/ใช้ O₂ ตามมา (แอมโมเนีย ขี้ ออกซิเจน) เหมือนอาหารเม็ด'); ok(a0.w < a100.w, 'ไม่กินอาหารธรรมชาติ → โตช้ากว่า (เมื่อไม่ได้ให้อาหารเม็ด) ' + a0.w.toFixed(3) + ' < ' + a100.w.toFixed(3) + ' ก.');
// การหักออกจากแพลงก์ตอน/สัตว์หน้าดิน (ดึงฟังก์ชันจริงออกมาจาก sim.js)
{ const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'sim.js'), 'utf8'), a = src.indexOf('  const PREY_C ='), b = src.indexOf('  function shrimpTick(dt)'); if (a < 0 || b < 0) { ok(false, 'หา shrimpPredation ใน sim.js ไม่เจอ'); } else {
    const { shrimpPredation, PREY_C } = new Function(src.slice(a, b) + '\nreturn { shrimpPredation, PREY_C };')(); const VL = 1.5 * 1600 * 1.2 * 1000, area = 1.5 * 1600;
    const mk = () => ({ phy: { dia: 0.4, grn: 0.4, cya: 0.1, din: 0.1 }, zoo: { cop: 0.01, rot: 0.1 }, ben: { poly: 100, mol: 50, chi: 200 } });
    const tot = (b) => ({ phy: Object.values(b.phy).reduce((x, y) => x + y, 0) * VL, zoo: Object.values(b.zoo).reduce((x, y) => x + y, 0) * VL, ben: b.ben.poly * 5 * area + b.ben.mol * 8 * area + b.ben.chi * 1.2 * area });
    ok(Math.abs(PREY_C - 0.45) < 1e-9, 'PREY_C = 0.45 ก.C/ก.');
    { const b = mk(), t0 = tot(b), want = 3e5; shrimpPredation(b, want, VL, area); const t1 = tot(b); ok(Math.abs((t0.phy - t1.phy) - 0.5 * want) < 1 && Math.abs((t0.zoo - t1.zoo) - 0.3 * want) < 1 && Math.abs((t0.ben - t1.ben) - 0.2 * want) < 1, 'หักตามสัดส่วน 50/30/20 (แพลงก์ตอนพืช/สัตว์/สัตว์หน้าดิน)'); }
    { const b = mk(), t0 = tot(b); shrimpPredation(b, 1e12, VL, area); const t1 = tot(b); ok(t1.zoo >= 0.1 * t0.zoo - 1 && t1.phy >= 0.1 * t0.phy - 1 && t1.ben >= 0.1 * t0.ben - 1, 'ล่าหนักแค่ไหนก็หักได้ไม่เกิน 90% ของที่มีต่อก้าว'); ok(Object.values(b.zoo).every((v) => v > 0) && Object.values(b.phy).every((v) => v > 0), 'ไม่มีถังติดลบ/ศูนย์พอดี'); }
    { const b = mk(), c = JSON.stringify(b); shrimpPredation(b, 0, VL, area); shrimpPredation(b, -5, VL, area); shrimpPredation(null, 100, VL, area); ok(JSON.stringify(b) === c, 'ไม่กิน/ค่าผิดปกติ → ไม่เปลี่ยนอะไร'); }
    { const b = mk(), r0 = b.zoo.rot; for (let i = 0; i < 20; i++) shrimpPredation(b, 2e5, VL, area); ok(b.zoo.rot < r0 && b.zoo.rot > 0, 'ล่าต่อเนื่อง → โรติเฟอร์ลดลงจริง (' + r0.toFixed(3) + ' → ' + b.zoo.rot.toFixed(4) + ' มก.C/ล.)'); }
    { const b = mk(); for (let i = 0; i < 200; i++) shrimpPredation(b, 5e6, VL, area); const z = Object.values(b.zoo).reduce((x, y) => x + y, 0), p = Object.values(b.phy).reduce((x, y) => x + y, 0), bn = b.ben.poly * 5 + b.ben.mol * 8 + b.ben.chi * 1.2; ok(z >= 0.0019 && p >= 0.0049 && bn >= 0.49, 'ล่าหนักต่อเนื่อง 200 รอบ → เหลือที่หลบภัยขั้นต่ำ (สัตว์ ' + z.toFixed(4) + ' • พืช ' + p.toFixed(4) + ' มก.C/ล. • หน้าดิน ' + bn.toFixed(2) + ' มก.C/ตร.ม.) ไม่ถึง 1e-6'); }
  } }
console.log(fail ? '\n❌ ไม่ผ่าน ' + fail + ' ข้อ' : '\n✅ ผ่านทั้งหมด'); process.exit(fail ? 1 : 0);
