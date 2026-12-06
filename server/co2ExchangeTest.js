// ทดสอบการแลก CO₂ กับอากาศของบ่อ (sim.js: co2Exchange) — รัน: node server/co2ExchangeTest.js
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'sim.js'), 'utf8');
const a = src.indexOf('let WQ_T = 29;'), b = src.indexOf('const OMEGA_CRIT'), b2 = src.indexOf('function wqPH'), e2 = src.indexOf('// มาตรฐานค่าน้ำเริ่มต้นตามความเค็ม'), c1 = src.indexOf('function co2Exchange'), c2 = src.indexOf('async function wxEnsure');
const { wqPH, co2Exchange, windKLd } = new Function(src.slice(a, b).replace('let WQ_T', 'var WQ_T') + '\n' + src.slice(b2, e2) + '\n' + src.slice(c1, c2) + '\nreturn { wqPH, co2Exchange, windKLd };')();
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('❌', m); } else console.log('✅', m); };
const run = (A, Ct, days, dt) => { const w = { alk: A, ct: Ct, sal: 5 }; for (let s = 0; s < days * 86400 / dt; s++) co2Exchange(w, dt, 1.2, windKLd(2)); return w; };
{ const w0 = { alk: 0.0019, ct: 0.0116, sal: 5 }, p0 = wqPH(w0.alk, w0.ct, w0.sal), w = run(0.0019, 0.0116, 7, 600), p1 = wqPH(w.alk, w.ct, w.sal); ok(p0 < 5.7 && p1 > 6.9 && p1 < 8.6, 'บ่อกรดจัด (CO₂ สะสมสูง pH ' + p0.toFixed(2) + ') คายก๊าซลงอากาศ → pH ' + p1.toFixed(2) + ' ใน 7 วัน'); }
{ const w0 = { alk: 0.00196, ct: 0.00015, sal: 5 }, p0 = wqPH(w0.alk, w0.ct, w0.sal), w = run(0.00196, 0.00015, 7, 600), p1 = wqPH(w.alk, w.ct, w.sal); ok(p0 > 10.9 && p1 < p0 - 0.2, 'บ่อด่างจัด (pH ' + p0.toFixed(2) + ') ดูด CO₂ จากอากาศ pH ลดลงเป็น ' + p1.toFixed(2)); }
{ const w = run(0.0024, 0.00246, 10, 600), p = wqPH(w.alk, w.ct, w.sal); ok(p > 8.2 && p < 8.6, 'สมดุลกับอากาศ (ด่าง 120 มก./ล.) pH ~8.4: ' + p.toFixed(2)); }
{ const w = run(0.0019, 0.0116, 3, 3600), w2 = run(0.0019, 0.0116, 3, 150); ok(Number.isFinite(w.ct) && w.ct > 0 && Math.abs(wqPH(w.alk, w.ct, 5) - wqPH(w2.alk, w2.ct, 5)) < 0.35, 'ขั้นเวลาใหญ่ (1 ชม.) ไม่ระเบิด/ไม่ติดลบ และใกล้เคียงขั้นเล็ก'); }
console.log(fail ? '\n❌ ไม่ผ่าน ' + fail + ' ข้อ' : '\n✅ ผ่านทั้งหมด'); process.exit(fail ? 1 : 0);
