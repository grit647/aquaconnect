// "ผลมาตรฐาน" (golden master) ของแบบจำลองน้ำ Bio — ใช้กันพฤติกรรมเพี้ยนตอนแยกเป็นโมดูล
// รัน: node server/bioGolden.js          (เทียบกับ server/bioGolden.json ต้องตรงทุกตัวเลข)
//      node server/bioGolden.js --record  (บันทึกผลมาตรฐานใหม่ — ทำเฉพาะเมื่อตั้งใจเปลี่ยนพฤติกรรมของโมเดลและเจ้าของรับทราบแล้ว)
const fs = require('fs'), path = require('path'), Bio = require('../public/bio.js');
const FILE = path.join(__dirname, 'bioGolden.json');
const sun = (h) => Math.max(0, 1500 * Math.sin(Math.PI * (h - 6) / 12));
// ฉากทดสอบ: ครอบคลุมทุกโมดูลย่อยของ bio.js (แพลงก์ตอน แบคทีเรีย ไนตริฟาย ดีไนตริฟาย หน้าดิน วัสดุจากถังผสม สารเคมี สีน้ำ งบออกซิเจน)
const SCEN = {
  baseline: { days: 12, sal: 5, init: () => {}, ctx: (h, d) => ({ pH: 8, T: 29, par: sun(h) }) },
  salty_aerated: { days: 10, sal: 30, init: () => {}, ctx: (h) => ({ pH: 8.5, T: 32, par: sun(h), aerKw: 3, wind: 4 }) },
  stress_lowdo: { days: 6, sal: 5, init: (s) => { s.det = 25; s.do = 1; s.bw = 3; s.bot.org = 40; s.no3 = 10; }, ctx: (h) => ({ pH: 7.8, T: 29, par: 0 }) },
  additives: { days: 8, sal: 10, init: (s) => { s.urea = 5; s.sug = 10; s.cit = 0.001; }, ctx: (h) => ({ pH: 8, T: 30, par: sun(h), bacillus: 1e6 }) },
  chemicals: { days: 8, sal: 15, init: (s) => { s.chem.cl = 1; s.chem.hp = 5; s.chem.mn = 1; s.chem.bk = 0.5; s.chem.io = 1; s.dye = 1.5; s.cr = 5; s.chemMem = 1; }, ctx: (h) => ({ pH: 8, T: 29, par: sun(h), chemShock: true }) },
  shrimp_load_phsweep: { days: 20, sal: 15, init: () => {}, ctx: (h, d) => ({ pH: 6.5 + 4 * (d / 20), T: 30, par: sun(h), aerKw: 2, shrimpO2: 0.3 * Math.min(1, d / 10), shrimpTan: 0.02 * Math.min(1, d / 10), shrimpDet: 0.03 * Math.min(1, d / 10), shrimpPo4: 0.004 * Math.min(1, d / 10) }) },
  rich_bottom_wind: { days: 10, sal: 3, init: (s) => { s.bot.org = 20; s.ben.chi = 500; s.ben.poly = 300; }, ctx: (h) => ({ pH: 8.2, T: 28, par: sun(h), wind: 6, mud: 30, floorOrgGm2: 5, decompG: 2000 }) },
  shrimp_oxygen_crash: { days: 4, sal: 15, init: (s) => { s.det = 5; s.do = 4; }, ctx: (h, d) => ({ pH: 8, T: 29, par: 0, shrimpO2: d < 2 ? 1.5 : 0.2 }) }
};
const R = (v) => (typeof v === 'number' ? (Number.isFinite(v) ? +v.toPrecision(10) : String(v)) : v);
const rnd = (o) => { if (Array.isArray(o)) return o.map(rnd); if (o && typeof o === 'object') { const r = {}; Object.keys(o).sort().forEach((k) => { r[k] = rnd(o[k]); }); return r; } return R(o); };
function run(name) {
  const sc = SCEN[name], s = Bio.newWater(21, { sal: sc.sal, T: 29 }); sc.init(s); const tot = { dCt: 0, dAlk: 0, nFix: 0, nOut: 0, cExt: 0, o2Def: [0, 0, 0, 0], fx: {} };
  for (let i = 0; i < sc.days * 24; i++) {
    const hr = i % 24, d = i / 24, c = Object.assign({ T: 29, pH: 8, sal: sc.sal, depth: 1.2, area: 1600, aerKw: 0, decompG: 0, floorOrgGm2: 0, mud: 15, hour: hr }, sc.ctx(hr, d)), r = Bio.step(s, c, 3600);
    tot.dCt += r.dCt; tot.dAlk += r.dAlk; tot.nFix += r.nFix || 0; tot.nOut += r.nOut || 0; tot.cExt += r.cExt || 0; r.o2Def.forEach((v, k) => { tot.o2Def[k] += v; }); for (const k in r.fx) tot.fx[k] = (tot.fx[k] || 0) + r.fx[k];
  }
  return rnd({ state: s, total: tot, view: Bio.view(s, { depth: 1.2, T: 29, pH: 8, sal: sc.sal }) });
}
// เทียบสองค่า: ตัวเลขยอมต่าง 1e-8 (สัมพัทธ์) นอกนั้นต้องเหมือนเป๊ะ
function diff(a, b, p, out) {
  if (typeof a === 'number' && typeof b === 'number') { if (Math.abs(a - b) > 1e-8 * Math.max(1, Math.abs(a), Math.abs(b))) out.push(p + ': ' + a + ' ≠ ' + b); return; }
  if (a && b && typeof a === 'object' && typeof b === 'object') { new Set(Object.keys(a).concat(Object.keys(b))).forEach((k) => diff(a[k], b[k], p + '.' + k, out)); return; }
  if (a !== b) out.push(p + ': ' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b));
}
if (require.main === module) {
  const cur = {}; Object.keys(SCEN).forEach((n) => { cur[n] = run(n); });
  if (process.argv.includes('--record')) { fs.writeFileSync(FILE, JSON.stringify(cur, null, 1)); console.log('✅ บันทึกผลมาตรฐาน', Object.keys(cur).length, 'ฉาก →', FILE); process.exit(0); }
  const gold = JSON.parse(fs.readFileSync(FILE, 'utf8')); let fail = 0;
  Object.keys(SCEN).forEach((n) => { const out = []; diff(cur[n], gold[n], n, out); if (out.length) { fail++; console.log('❌', n, '— ต่างจากผลมาตรฐาน', out.length, 'จุด เช่น:\n   ' + out.slice(0, 4).join('\n   ')); } else console.log('✅', n); });
  console.log(fail ? '\n❌ ไม่ผ่าน ' + fail + ' ฉาก (ถ้าตั้งใจเปลี่ยนพฤติกรรม ให้ --record ใหม่หลังเจ้าของรับทราบ)' : '\n✅ ผ่านทั้งหมด ' + Object.keys(SCEN).length + ' ฉาก (ผลเหมือนผลมาตรฐานทุกตัวเลข)'); process.exit(fail ? 1 : 0);
}
module.exports = { SCEN, run };
