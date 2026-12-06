// ตรวจสมดุลมวลคาร์บอน/ไนโตรเจนของ Bio.step (ไม่มีกุ้ง ไม่มีใส่อะไรเพิ่ม) — รัน: node server/cnBudgetAudit.js [วัน]
const Bio = require('../public/bio.js');
const z = 1.2, area = 1000, days = +process.argv[2] || 30;
const s = Bio.newWater(7, { sal: 5, T: 29 }); if (process.env.STRESS) { s.det = 25; s.do = 1; s.bw = 3; s.bot.org = 40; s.no3 = 10; }
const O2C = 2.67;
function pools(s) {
  let phy = 0, zoo = 0; for (const k in s.phy) phy += s.phy[k]; for (const k in s.zoo) zoo += s.zoo[k];
  const ben = Object.keys(s.ben).reduce((a, k) => a + s.ben[k] * ({ poly: 5, mol: 8, chi: 1.2 }[k]) / 1000, 0);   // g C/m2
  const C = { phy, zoo, bw: s.bw, det: s.det, sug: s.sug || 0, bot: (s.bot.org + s.bot.bb) / z, ben: ben / z, nit: s.aob + s.nob };
  const N = { dinTAN: s.tan, no2: s.no2, no3: s.no3, phy: phy / 5.7, zoo: zoo / 5.7, bw: s.bw / 5, det: s.det / 8, bot: s.bot.org / 8 / z + s.bot.bb / 5 / z, ben: ben / 5 / z, nit: (s.aob + s.nob) / 5, urea: s.urea || 0 };
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  return { C, N, Ct: sum(C), Nt: sum(N) };
}
let nout = 0, cext = 0, dic = 0, vol = 0, fix = 0, p0 = pools(s), dt = +process.argv[3] || 600, steps = days * 86400 / dt, ctx;
for (let i = 0; i < steps; i++) {
  const hr = (i * dt / 3600) % 24, par = process.env.STRESS ? 0 : Math.max(0, 1500 * Math.sin(Math.PI * (hr - 6) / 12));
  ctx = { T: 29, par, sal: 5, pH: 8.0, depth: z, area, aerKw: 0, decompG: 0, floorOrgGm2: 0, mud: 15, hour: hr };
  const tan0 = s.tan, r = Bio.step(s, ctx, dt); dic += r.dCt * 12000; fix += r.nFix; nout += r.nOut; cext += r.cExt;   // mg C/L
  vol += 0.03 * Bio.nh3Frac(8.0, 29) / z * tan0 * dt / 3600;   // ประมาณ N ที่ระเหย
}
const p1 = pools(s);
console.log('ผ่านไป', days, 'วัน');
console.log('คาร์บอน(มก.C/ล.) ก่อน', p0.Ct.toFixed(3), 'หลัง', p1.Ct.toFixed(3), 'Δอินทรีย์', (p1.Ct - p0.Ct).toFixed(3), ' DIC เปลี่ยน(จาก CO2 ที่หายใจ−สังเคราะห์)', dic.toFixed(3), ' ผลรวม Δ(อินทรีย์)+Δ(DIC←ปล่อย=−dic)', ((p1.Ct - p0.Ct) + dic - cext).toFixed(3), '(หักคาร์บอนจากแมลงวางไข่ ' + cext.toFixed(3) + ')', '(ควร≈0)');
console.log('ไนโตรเจน(มก.N/ล.) ก่อน', p0.Nt.toFixed(3), 'หลัง', p1.Nt.toFixed(3), 'Δ', (p1.Nt - p0.Nt).toFixed(3), 'ระเหยออก', vol.toFixed(3), 'ตรึงจากอากาศ', fix.toFixed(3), 'ดีไนตริฟาย', nout.toFixed(3), 'Δ+ระเหย−ตรึง−แมลงวางไข่', (p1.Nt - p0.Nt + vol + nout - fix - cext / 5).toFixed(3), '(ควร≈0)');
console.log('C pools', JSON.stringify(Object.fromEntries(Object.entries(p1.C).map(([k, v]) => [k, +v.toFixed(3)]))));
console.log('N pools', JSON.stringify(Object.fromEntries(Object.entries(p1.N).map(([k, v]) => [k, +v.toFixed(3)]))));
