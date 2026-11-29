// ทดลองใส่ปุ๋ยให้แพลงก์ตอน (public/bio.js): แพลงก์ตอนบานจริงไหม ความใส สีน้ำ DO pH เป็นอย่างไร — รัน: node server/bloomTest.js
const Bio = require('../public/bio.js');
const wqK = (sal, T) => { const Tk = T + 273.15, lk = -171.9065 - 0.077993 * Tk + 2839.319 / Tk + 71.595 * Math.log10(Tk); return { K1: Math.pow(10, -(6.35 - 0.0143 * sal)), K2: Math.pow(10, -(10.33 - 0.0389 * sal)), Kw: 1.4e-14 }; };
const wqPH = (A, Ct, sal, T) => { const c = wqK(sal, T); let lo = 3, hi = 13.8; for (let i = 0; i < 50; i++) { const pH = (lo + hi) / 2, H = Math.pow(10, -pH), d = H * H + c.K1 * H + c.K1 * c.K2, a1 = c.K1 * H / d, a2 = c.K1 * c.K2 / d, f = Ct * (a1 + 2 * a2) + c.Kw / H - H - A; if (f > 0) hi = pH; else lo = pH; } return (lo + hi) / 2; };
function pond(seed, alk, sal) { const s = Bio.newWater(seed, { sal, T: 27 }), A = alk / 50000, k = wqK(sal, 27), H = 1e-8, d = H * H + k.K1 * H + k.K1 * k.K2, ct = A / (k.K1 * H / d + 2 * k.K1 * k.K2 / d); return { s, alk: A, ct, sal }; }
const AREA = 2400, DEPTH = 1.15, VL = AREA * DEPTH * 1000;
// ใส่ปุ๋ย: kgNPK (16-16-16) kgUrea → มก./ล.
function fert(p, npk, urea) { const f = 1000 / VL * 1000; p.s.tan += npk * 0.08 * f; p.s.urea += (npk * 0.08 + urea * 0.46) * f; p.s.po4 += npk * 0.0698 * f; }
function run(p, days, doses, o) {
  o = o || {}; const dt = 900, rec = []; let dayMin = 99, dayMax = 0, phMax = 0;
  for (let i = 0; i < days * 96; i++) {
    const t = 6 + i * dt / 3600, hr = t % 24, day = Math.floor(t / 24), wx = Bio.wxAt(null, t), T = Bio.waterTemp(wx.T), par = Bio.parFromSw(wx.sw);
    if (i % 96 === 0 && doses[day]) fert(p, doses[day][0], doses[day][1]);
    const pH = wqPH(p.alk, p.ct, p.sal, T), r = Bio.step(p.s, { T, par, sal: p.sal, pH, depth: DEPTH, area: AREA, aerKw: o.aer || 0, hour: hr, mud: 15 }, dt); p.alk += r.dAlk; p.ct += r.dCt;
    const k = wqK(p.sal, T), H = Math.pow(10, -pH), Cteq = 0.030 * 420e-6 * (1 + k.K1 / H + k.K1 * k.K2 / (H * H)); p.ct += (Cteq - p.ct) * (1 - Math.exp(-dt / (2 * 86400)));
    dayMin = Math.min(dayMin, p.s.do); dayMax = Math.max(dayMax, p.s.do); phMax = Math.max(phMax, pH);
    if (i % 96 === 95) { const v = Bio.view(p.s, { T, pH, sal: p.sal, depth: DEPTH }), col = Bio.waterColor ? Bio.waterColor(v, p.s) : null; rec.push({ d: day + 1, Pt: v.Pt, cells: Object.keys(v.phy).map((k2) => Math.round(v.phy[k2])), dia: v.phy.dia, grn: v.phy.grn, cya: v.phy.cya, din: v.phy.din, secchi: v.secchi, bottom: v.secchiBottom, color: col && col.name, tan: v.tan, no3: v.no3, po4: v.po4, urea: v.urea, DOmin: dayMin, DOmax: dayMax, pH: phMax, zoo: v.zoo.cop + v.zoo.rot }); dayMin = 99; dayMax = 0; phMax = 0; }
  }
  return rec;
}
const show = (name, rec) => { console.log('\n== ' + name + ' =='); console.log('วัน  แพลงก์ตอน(มก.C/ล.)  เซลล์/มล.(ไดอะตอม/เขียว/ไซยาโน/ไดโน)      ความใส(ซม.)  สีน้ำ                    DO(ต่ำ-สูง)  pHสูงสุด  TAN   NO3   PO4   ยูเรีย'); rec.forEach((r) => { if (r.d % 2 === 1 || r.d === rec.length) console.log(String(r.d).padStart(2) + '   ' + r.Pt.toFixed(2).padStart(6) + '        ' + r.cells.slice(0, 4).map((x) => (x >= 1e4 ? (x / 1e4).toFixed(1) + 'หมื่น' : String(x))).join('/').padEnd(34) + String(Math.round(r.secchi) + (r.bottom ? '*' : '')).padStart(6) + '      ' + String(r.color || '-').padEnd(22) + r.DOmin.toFixed(1) + '-' + r.DOmax.toFixed(1) + '     ' + r.pH.toFixed(2) + '   ' + r.tan.toFixed(2) + '  ' + r.no3.toFixed(2) + '  ' + r.po4.toFixed(3) + '  ' + r.urea.toFixed(2)); }); };
const mk = () => pond(21, 90, 5);
const A = mk(), B = mk(), C = mk(); const a = run(A, 14, {}), b = run(B, 14, { 0: [20, 10] }), c = run(C, 14, { 0: [10, 5], 3: [10, 5], 6: [10, 5], 9: [10, 5] });
show('A: ไม่ใส่ปุ๋ย', a); show('B: ใส่ครั้งเดียววันที่ 1 (16-16-16 20 กก. + ยูเรีย 10 กก.)', b); show('C: ใส่ทุก 3 วัน (16-16-16 10 กก. + ยูเรีย 5 กก. ×4 ครั้ง)', c);
console.log('\n* = เห็นถึงก้นบ่อ (วัดได้เท่าความลึก 115 ซม.)');
