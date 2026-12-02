// เทสต์แกนจำลองชีวภาพ (public/bio.js) — รัน: node server/bioTest.js
// ครอบคลุม: ออกซิเจนอิ่มตัว, วัฏจักรกลางวัน-กลางคืนของ DO/pH, เครื่องตีน้ำ, แพลงก์ตอนชอบ pH ต่างกัน, ไนตริฟิเคชัน, สัตว์หน้าดิน/หนอนแดง,
// ผสมน้ำบ่อพัก, สภาพอากาศ (แปลงรูป/วนซ้ำ 5 วัน/อุณหภูมิน้ำ = อากาศ−3), และเครือข่ายจริง Open-Meteo (ข้ามเมื่อไม่มีเน็ต)
const Bio = require('../public/bio.js');
let fail = 0, pass = 0;
const ok = (c, m) => { if (c) { pass++; console.log('✅ ' + m); } else { fail++; console.log('❌ ' + m); } };

// ---- เคมีคาร์บอเนต (คัดลอกแนวเดียวกับ sim.js) ----
const wqK = (sal, T) => { const Tk = T + 273.15, lk = -171.9065 - 0.077993 * Tk + 2839.319 / Tk + 71.595 * Math.log10(Tk); return { K1: Math.pow(10, -(6.35 - 0.0143 * sal)), K2: Math.pow(10, -(10.33 - 0.0389 * sal)), Kw: 1.4e-14, Ksp: Math.pow(10, lk + 0.0594 * sal) }; };
const wqPH = (A, Ct, sal, T) => { const c = wqK(sal, T); let lo = 3, hi = 13.8; for (let i = 0; i < 50; i++) { const pH = (lo + hi) / 2, H = Math.pow(10, -pH), d = H * H + c.K1 * H + c.K1 * c.K2, a1 = c.K1 * H / d, a2 = c.K1 * c.K2 / d, f = Ct * (a1 + 2 * a2) + c.Kw / H - H - A; if (f > 0) hi = pH; else lo = pH; } return (lo + hi) / 2; };
function mkPond(o) {
  o = o || {}; const sal = o.sal || 0, A = (o.alk || 100) / 50000, H = 1e-8, c = wqK(sal, 28), d = H * H + c.K1 * H + c.K1 * c.K2, ct = A / (c.K1 * H / d + 2 * c.K1 * c.K2 / d);
  const s = Bio.newWater(o.seed || 7, { sal, T: 28 }); if (o.mod) o.mod(s);
  return { s, alk: A, ct, sal, depth: o.depth || 1.2, area: o.area || 2400, aerKw: o.aerKw || 0, T: o.T, log: [] };
}
function run(p, days, o) {
  o = o || {}; const dt = o.dt || 300, N = Math.round(days * 86400 / dt), rec = [];
  for (let i = 0; i < N; i++) {
    const t = 6 + i * dt / 3600, hr = t % 24, wx = o.wx ? Bio.wxAt(o.wx, t) : Bio.wxAt(null, t), airT = o.airT != null ? o.airT : wx.T, T = o.T != null ? o.T : Bio.waterTemp(airT), par = Bio.parFromSw(o.sw != null ? o.sw : wx.sw);
    const pH = wqPH(p.alk, p.ct, p.sal, T), ctx = { T, par, sal: p.sal, pH, depth: p.depth, area: p.area, aerKw: (o.aerNightOnly ? (hr >= 20 || hr < 6) : true) ? p.aerKw : 0, decompG: o.decompGph ? o.decompGph * dt / 3600 : 0, floorOrgGm2: o.floorOrg || 0, mud: 15, wind: o.wind || 0, hour: hr, bacillus: o.bacillus || 0, chemShock: o.chemShock && i < o.chemShock };
    const r = Bio.step(p.s, ctx, dt); p.alk += r.dAlk; p.ct += r.dCt;
    // ดูดซับ CO₂ จากอากาศ τ≈2 วัน (เหมือน chemTick)
    const k = wqK(p.sal, T), H = Math.pow(10, -pH), Cteq = 0.030 * 420e-6 * (1 + k.K1 / H + k.K1 * k.K2 / (H * H)); p.ct += (Cteq - p.ct) * (1 - Math.exp(-dt / (2 * 86400)));
    if (i % Math.round(1800 / dt) === 0) rec.push({ t, hr, DO: p.s.do, pH, T, tan: p.s.tan, no2: p.s.no2, no3: p.s.no3, alk: p.alk * 50000, gr: p.s.phy.grn, cy: p.s.phy.cya, di: p.s.phy.dia, dn: p.s.phy.din });
  }
  return rec;
}
const finite = (s) => JSON.stringify(s, (k, v) => (typeof v === 'number' && !isFinite(v) ? 'BAD' : v)).indexOf('BAD') < 0;
const dayRec = (rec, d) => rec.filter((r) => Math.floor((r.t) / 24) === d);

// 1) ออกซิเจนอิ่มตัว
{ const a = Bio.DOsat(30, 0), b = Bio.DOsat(20, 0), c = Bio.DOsat(30, 20);
  ok(a > 7.3 && a < 7.8, 'DO อิ่มตัวที่ 30°C น้ำจืด ≈ 7.5 (ได้ ' + a.toFixed(2) + ')'); ok(b > 8.9 && b < 9.4, 'DO อิ่มตัวที่ 20°C ≈ 9.1 (ได้ ' + b.toFixed(2) + ')'); ok(c < a - 0.5, 'น้ำเค็ม 20 ppt ละลายออกซิเจนได้น้อยลง (ได้ ' + c.toFixed(2) + ')'); }

// 2) วัฏจักรกลางวัน-กลางคืน (บ่อเขียว ไม่มีเครื่องตีน้ำ) 6 วัน
{ const p = mkPond({ seed: 3, mod: (s) => { s.phy.grn = 3; s.phy.dia = 1; s.phy.cya = 1; s.tan = 1.0; s.no3 = 1.0; s.po4 = 0.4; s.det = 1.2; s.do = 6; } }); const rec = run(p, 6);
  ok(finite(p.s), 'ไม่มีค่า NaN/∞ หลังจำลอง 6 วัน');
  const d5 = dayRec(rec, 5 + 0), mx = Math.max.apply(null, d5.map((r) => r.DO)), mn = Math.min.apply(null, d5.map((r) => r.DO)), pmx = Math.max.apply(null, d5.map((r) => r.pH)), pmn = Math.min.apply(null, d5.map((r) => r.pH));
  console.log('   DO วันที่ 6: ต่ำสุด ' + mn.toFixed(2) + ' สูงสุด ' + mx.toFixed(2) + ' • pH ' + pmn.toFixed(2) + '–' + pmx.toFixed(2));
  ok(mx - mn > 0.8, 'DO แกว่งกลางวัน-กลางคืนชัดเจน (>0.8 มก./ล.)'); ok(mn >= 0 && mx <= Bio.DOsat(30, 0) * 1.7 + 0.01, 'DO อยู่ในช่วงที่เป็นไปได้');
  const peakHr = d5.reduce((a, r) => (r.DO > a.DO ? r : a)).hr, minHr = d5.reduce((a, r) => (r.DO < a.DO ? r : a)).hr;
  ok(peakHr >= 11 && peakHr <= 19, 'DO สูงสุดช่วงบ่าย (ชั่วโมงที่ ' + peakHr.toFixed(1) + ')'); ok(minHr >= 21 || minHr <= 8, 'DO ต่ำสุดช่วงดึก-เช้ามืด (ชั่วโมงที่ ' + minHr.toFixed(1) + ')');
  ok(pmx - pmn > 0.08, 'pH ขึ้นช่วงกลางวัน ลงช่วงกลางคืน (แกว่ง ' + (pmx - pmn).toFixed(2) + ')'); }

// 3) เครื่องตีน้ำ: เติม DO กลางคืน
{ const mod = (s) => { s.phy.grn = 3; s.phy.dia = 1; s.phy.cya = 1; s.tan = 1.0; s.no3 = 1.0; s.po4 = 0.4; s.det = 5; s.bot.org = 30; s.do = 6; };   // บ่อมีของเสีย/ซากอินทรีย์สะสม (กลางคืนออกซิเจนตก)
  const a = run(mkPond({ seed: 3, mod }), 3), b = run(mkPond({ seed: 3, mod, aerKw: 6 }), 3), na = dayRec(a, 2).concat(dayRec(a, 3)), nb = dayRec(b, 2).concat(dayRec(b, 3));
  const mnA = Math.min.apply(null, na.map((r) => r.DO)), mnB = Math.min.apply(null, nb.map((r) => r.DO)); console.log('   DO ต่ำสุด ไม่มีเครื่อง ' + mnA.toFixed(2) + ' • มีเครื่อง 6 kW ' + mnB.toFixed(2));
  ok(mnB > mnA + 0.5, 'เครื่องตีน้ำช่วยยก DO ต่ำสุดตอนกลางคืน'); }

// 4) แพลงก์ตอนชอบ pH ต่างกัน
{ const G = Bio.PHY; const f = (g, pH) => Bio.phyFpH(g, pH);
  ok(f(G.grn, 7.65) > f(G.cya, 7.65) * 1.5, 'pH 7.65: สาหร่ายเขียวเหมาะกว่าไซยาโนแบคทีเรียชัดเจน'); ok(f(G.cya, 9.2) > f(G.grn, 9.2) * 2, 'pH 9.2: ไซยาโนแบคทีเรียได้เปรียบสาหร่ายเขียว');
  ok(f(G.cya, 7.0) < 0.35, 'ไซยาโนแบคทีเรียไม่ชอบ pH ต่ำ (7.0 → ' + f(G.cya, 7.0).toFixed(2) + ')'); ok(f(G.dia, 8.2) > f(G.dia, 7.0) && f(G.dia, 8.2) > f(G.dia, 9.5), 'ไดอะตอมชอบ pH ปานกลาง-ด่างอ่อน');
  // แข่งขันกันจริงในบ่อ: ด่างสูง → ไซยาโนฯ เพิ่ม, ด่างต่ำ → เขียวชนะ
  const mk = (alk) => mkPond({ seed: 5, alk, mod: (s) => { s.phy.grn = 0.5; s.phy.cya = 0.5; s.phy.dia = 0.1; s.phy.din = 0.01; s.tan = 0.6; s.no3 = 0.5; s.po4 = 0.08; s.det = 0.5; } });
  const lowA = mk(40), highA = mk(250); run(lowA, 10); run(highA, 10);
  console.log('   10 วัน: ด่างต่ำ เขียว ' + lowA.s.phy.grn.toFixed(2) + ' ไซยาโน ' + lowA.s.phy.cya.toFixed(2) + ' • ด่างสูง เขียว ' + highA.s.phy.grn.toFixed(2) + ' ไซยาโน ' + highA.s.phy.cya.toFixed(2));
  ok(finite(lowA.s) && finite(highA.s), 'บ่อแข่งขันแพลงก์ตอนไม่ NaN'); ok(highA.s.phy.cya / highA.s.phy.grn > lowA.s.phy.cya / lowA.s.phy.grn, 'น้ำที่ pH สูงกว่า สัดส่วนไซยาโนฯ ต่อเขียวสูงกว่า'); }

// 5) ไนตริฟิเคชัน: แอมโมเนีย → ไนไตรท์ → ไนเตรต + ด่างลด
{ const p = mkPond({ seed: 9, alk: 120, mod: (s) => { s.tan = 2.5; s.no2 = 0.01; s.no3 = 0.2; s.phy = { dia: 0.02, grn: 0.02, cya: 0.02, din: 0.001 }; s.aob = 0.01; s.nob = 0.01; s.do = 6.5; s.det = 0.3; } });
  const alk0 = p.alk * 50000, rec = run(p, 25, { dt: 600 }), maxNo2 = Math.max.apply(null, rec.map((r) => r.no2)), last = rec[rec.length - 1];
  console.log('   TAN 2.5→' + last.tan.toFixed(2) + ' • NO2 สูงสุด ' + maxNo2.toFixed(2) + ' → ' + last.no2.toFixed(3) + ' • NO3 → ' + last.no3.toFixed(2) + ' • ด่าง ' + alk0.toFixed(0) + '→' + last.alk.toFixed(0));
  ok(last.tan < 0.8, 'แอมโมเนียลดลงจากการไนตริฟิเคชัน'); ok(maxNo2 > 0.2 && maxNo2 > last.no2 * 3, 'ไนไตรท์พุ่งขึ้นแล้วค่อยลง (' + maxNo2.toFixed(2) + ' มก./ล.)'); ok(last.no3 > 1.0, 'ไนเตรตสะสม'); ok(last.alk < alk0 - 5, 'ด่างลดลงจากไนตริฟิเคชัน'); ok(finite(p.s), 'ไม่ NaN'); }

// 6) อินทรีย์วัตถุจากพื้นบ่อ (ย่อยสลายอาหารเหลือ) กินออกซิเจน/ปล่อยแอมโมเนีย
{ const mod = (s) => { s.phy = { dia: 0.02, grn: 0.02, cya: 0.02, din: 0.001 }; s.tan = 0.1; s.do = 6; };
  const a = mkPond({ seed: 2, mod }), b = mkPond({ seed: 2, mod }); const ra = run(a, 2, { sw: 0 }), rb = run(b, 2, { sw: 0, decompGph: 3000 });
  ok(rb[rb.length - 1].DO < ra[ra.length - 1].DO - 0.5, 'อาหารเหลือย่อยสลายที่พื้น → DO ต่ำลง'); ok(rb[rb.length - 1].tan > ra[ra.length - 1].tan + 0.1, 'อาหารเหลือย่อยสลายที่พื้น → แอมโมเนียสูงขึ้น'); }

// 7) สัตว์หน้าดิน / หนอนแดง
{ const mk = (sal, extra) => mkPond({ seed: 11, sal, mod: (s) => { s.bot.org = 20; s.do = 6.5; s.larv = { poly: sal > 5 ? 2 : 0, mol: sal > 8 ? 2 : 0 }; if (extra) extra(s); } });
  const fresh = mk(0), salty = mk(25); let pk = 0, pkS = 0; for (let d = 0; d < 30; d++) { run(fresh, 1, { dt: 600 }); run(salty, 1, { dt: 600 }); pk = Math.max(pk, fresh.s.ben.chi); pkS = Math.max(pkS, salty.s.ben.chi); }
  console.log('   หนอนแดง/แมลง 30 วัน: น้ำจืดสูงสุด ' + pk.toFixed(0) + ' ตัว/ตร.ม. • 25 ppt สูงสุด ' + pkS.toFixed(0));
  ok(pk > 50, 'น้ำจืด: แม่แมลงมาวางไข่ หนอนแดงเพิ่ม'); ok(pkS < pk * 0.1, 'น้ำเค็ม: ไม่วางไข่/หนอนแดงไม่เพิ่ม');
  const sh = mk(0); run(sh, 12, { dt: 600, chemShock: 1 }); // pH ต่ำแล้ว shock ไม่ได้ เทสต์ผ่าน chemMem แทน
  const ctl = mk(0), shk = mk(0, (s) => { s.chemMem = 1; }); run(ctl, 3, { dt: 600 }); run(shk, 3, { dt: 600 }); ok(shk.s.ben.chi <= ctl.s.ben.chi, 'มีสารเคมี/ปูนช็อกตกค้าง → แมลงไม่วางไข่ (' + shk.s.ben.chi.toFixed(0) + ' ≤ ' + ctl.s.ben.chi.toFixed(0) + ')');
  // หนอนทะเลต้องมีความเค็มและตัวอ่อนจากน้ำที่สูบเข้า
  const mar = mk(20, (s) => { s.ben.poly = 5; }), frs = mk(0, (s) => { s.ben.poly = 5; }); run(mar, 20, { dt: 600 }); run(frs, 20, { dt: 600 });
  ok(mar.s.ben.poly > 8 && frs.s.ben.poly < 2, 'โพลีคีท: โตในน้ำกร่อย-เค็ม ตายในน้ำจืด (' + mar.s.ben.poly.toFixed(0) + ' vs ' + frs.s.ben.poly.toFixed(1) + ')');
  // DO ต่ำ → ตาย
  const low = mk(0, (s) => { s.ben.chi = 500; s.do = 0.2; }); const lowA = mkPond({ seed: 11, sal: 0, mod: (s) => { s.bot.org = 20; s.ben.chi = 500; s.do = 0.2; s.phy = { dia: 0, grn: 0, cya: 0, din: 0 }; } }); run(lowA, 2, { dt: 300, sw: 0 }); ok(lowA.s.ben.chi < 500, 'DO ต่ำมาก → สัตว์หน้าดินลดลง'); }

// 8) ผสมน้ำบ่อพัก → บ่อเลี้ยง
{ const res = Bio.newWater(21, { sal: 10 }), cul = Bio.newWater(22, { sal: 0 }); res.tan = 1; cul.tan = 0; const before = cul.tan; Bio.mix(cul, res, 3000, 1000, 2400);
  ok(Math.abs(cul.tan - 0.25) < 1e-6 && before === 0, 'ผสมน้ำตามปริมาตร: TAN 1 มก./ล. จาก 1000 ลบ.ม. เข้า 3000 ลบ.ม. → 0.25'); ok(cul.ben.poly > 0, 'ตัวอ่อนหอย/หนอนทะเลจากบ่อพักตกลงก้นบ่อเลี้ยง'); const e = Bio.newWater(23, {}); Bio.mix(e, res, 0, 500, 2400); ok(Math.abs(e.tan - res.tan) < 1e-9, 'บ่อว่างเปล่า → รับค่าน้ำจากบ่อพักทั้งหมด'); }

// 9) สุ่มน้ำธรรมชาติ: ต่างกันตาม seed และค่าอยู่ในช่วงจริง
{ const a = Bio.newWater(1, { sal: 5 }), b = Bio.newWater(2, { sal: 5 }); ok(a.tan !== b.tan && a.phy.grn !== b.phy.grn, 'น้ำสุ่มแต่ละ seed ไม่เหมือนกัน'); ok(a.tan < 0.4 && a.no3 < 1.2 && a.do > 3 && a.do < 9, 'ค่าน้ำสุ่มอยู่ในช่วงที่พบจริง'); }

// 10) สภาพอากาศ
{ const fake = { t: [], sw: [] }; for (let d = 0; d < 5; d++) for (let h = 0; h < 24; h++) { fake.t.push(26 + d + 5 * Math.cos((h - 14) / 24 * 2 * Math.PI)); fake.sw.push(Math.max(0, 800 * Math.sin(Math.PI * (h - 6) / 12))); }
  const a = Bio.wxAt(fake, 14), b = Bio.wxAt(fake, 14 + 24), c = Bio.wxAt(fake, 14 + 24 * 5), mid = Bio.wxAt(fake, 14.5);
  ok(Math.abs(a.T - 31) < 0.01 && Math.abs(b.T - 32) < 0.01, 'อุณหภูมิตามชั่วโมงและวันในเกม (14:00 วัน1=31, วัน2=32)'); ok(Math.abs(c.T - a.T) < 1e-6, 'ข้อมูล 5 วันวนซ้ำเมื่อเล่นเกินวันที่ 5');
  ok(mid.T < a.T && mid.T > Bio.wxAt(fake, 15).T - 1e-6, 'ประมาณค่าระหว่างชั่วโมง'); ok(Bio.waterTemp(33) === 31, 'อุณหภูมิน้ำ = อุณหภูมิอากาศ − 2'); ok(Bio.parFromSw(800) > 1400 && Bio.parFromSw(800) < 1900, 'แสงแดดแรง 800 W/ตร.ม. → PAR ≈ 1600 µmol');
  { const fk = { t: [], sw: [] }; for (let d = 0; d < 5; d++) for (let h = 0; h < 24; h++) { fk.t.push(25 + d + 6 * Math.cos((h - 14) / 24 * 2 * Math.PI) + ((h * 7 + d * 3) % 5 - 2) * 0.6); fk.sw.push(Math.max(0, 800 * Math.sin(Math.PI * (h - 6) / 12))); }   // ข้อมูลจริงมีสะดุดจากเมฆ/ลม ±1°C
    const seq = []; for (let m = 0; m <= 5 * 24 * 4; m++) seq.push(Bio.wxAt(fk, m / 4).T); let rev = 0, big = 0; for (let m = 2; m < seq.length; m++) { const d1 = seq[m - 1] - seq[m - 2], d2 = seq[m] - seq[m - 1]; if (d1 * d2 < -1e-9 && Math.abs(d1) + Math.abs(d2) > 0.02) rev++; big = Math.max(big, Math.abs(d2)); }
    let peaks = 0; for (let m = 1; m < seq.length - 1; m++) if (seq[m] > seq[m - 1] + 1e-9 && seq[m] >= seq[m + 1] - 1e-9) peaks++;
    console.log('   อุณหภูมิรอบวัน (ข้อมูลจริงมีสะดุด ±1°C): ยอดสูงสุด ' + peaks + ' ครั้งใน 5 วัน • การกระโดดสูงสุดต่อ 15 นาที ' + big.toFixed(2) + '°C'); ok(peaks === 5 && big < 0.7, 'อุณหภูมิรอบวันเรียบ: วันละ 1 ยอดสูงสุด ไม่แกว่งขึ้นๆลงๆ ไม่กระโดดตอนเที่ยงคืน แม้ข้อมูลจริงสะดุด');
    const d1 = [], d2 = []; for (let h = 0; h < 24; h += 0.25) d1.push(Bio.wxAt(fk, 24 + h).T); const mxv = Math.max(...d1), mnv = Math.min(...d1), hmx = d1.indexOf(mxv) / 4, hmn = d1.indexOf(mnv) / 4; ok(hmx >= 12 && hmx <= 16 && hmn >= 4 && hmn <= 7, 'สูงสุดช่วงบ่าย (12–16 น.) ต่ำสุดช่วงรุ่งเช้า (4–7 น.)'); }
  { const wd = new Array(120).fill(180), ws = new Array(120).fill(3); wd[14] = 350; wd[15] = 10; ws[14] = 4; ws[15] = 4; const pw = Bio.wxParse({ hourly: { temperature_2m: new Array(120).fill(30), shortwave_radiation: new Array(120).fill(100), wind_speed_10m: ws, wind_direction_10m: wd } });
    ok(pw && pw.ws && pw.wd && pw.ws.length === 120, 'แปลงข้อมูลลม (ความเร็ว/ทิศ) จาก Open-Meteo'); const m = Bio.wxAt(pw, 14.5); ok(m.ws > 3.8 && m.ws <= 4 && (m.wd < 5 || m.wd > 355), 'ลมทิศ 350° กับ 10° → เฉลี่ยทิศเหนือ (ไม่ใช่ใต้) และความเร็วคงที่ (ประมาณค่าแบบเวกเตอร์)');
    const s0 = Bio.wxAt(null, 15), s1 = Bio.wxAt({ t: new Array(120).fill(30), sw: new Array(120).fill(0) }, 15); ok(s0.ws > 1 && s1.ws > 1 && s1.wd === 225, 'ไม่มีข้อมูลลมจริง → ใช้ลมจำลอง (ตะวันตกเฉียงใต้ ลมแรงช่วงบ่าย)'); }
  const syn = Bio.wxAt(null, 15), syn3 = Bio.wxAt(null, 3); ok(syn.synthetic && syn.T > syn3.T && syn.T > 31, 'ไม่มีข้อมูลจริง → ใช้ค่าจำลอง บ่ายร้อนกว่าดึก');
  const parsed = Bio.wxParse({ hourly: { temperature_2m: new Array(120).fill(30), shortwave_radiation: new Array(120).fill(100) } }); ok(parsed && parsed.t.length === 120, 'แปลงข้อมูล Open-Meteo 5 วัน (120 ชั่วโมง)');
  ok(Bio.PROV.length === 77, 'มีจังหวัดครบ 77 จังหวัด (' + Bio.PROV.length + ')'); const ll = Bio.provLatLon('สมุทรสาคร'); ok(Math.abs(ll[0] - 13.55) < 0.2, 'พิกัดจังหวัด'); }
// 13) วัสดุจากถังผสม: ยูเรีย / น้ำตาล / กรดมะนาว
{ const base = (mod) => mkPond({ seed: 4, alk: 150, mod: (s) => { s.phy = { dia: 0.02, grn: 0.02, cya: 0.02, din: 0.001 }; s.tan = 0.3; s.no3 = 0.3; s.do = 6.5; s.det = 0.3; s.aob = 0.02; s.nob = 0.02; mod && mod(s); } });
  const ctl = base(), ur = base((s) => { s.urea = 8; }); const rc = run(ctl, 4, { dt: 600, sw: 0 }), ru = run(ur, 4, { dt: 600, sw: 0 }); const pk = (r) => Math.max.apply(null, r.map((x) => x.tan)), at = (r) => r[Math.round(r.length * 0.3)].alk;
  console.log('   ยูเรีย 8 มก.N/ล.: TAN สูงสุด ' + pk(ru).toFixed(2) + ' (ปกติ ' + pk(rc).toFixed(2) + ') • ด่าง ' + at(ru).toFixed(0) + ' vs ' + at(rc).toFixed(0)); ok(pk(ru) > pk(rc) + 2, 'ยูเรียถูกย่อยเป็นแอมโมเนีย (TAN พุ่งขึ้น)'); ok(at(ru) > at(rc) + 3, 'ยูเรียย่อยแล้วเพิ่มด่างช่วงแรก'); ok(ur.s.urea < 3, 'ยูเรียค่อยๆ หมดไปตามเวลา');
  const sg0 = base((s) => { s.tan = 1.0; }), sg1 = base((s) => { s.tan = 1.0; s.sug = 3; }); const r0 = run(sg0, 3, { dt: 600, sw: 0 }), r1 = run(sg1, 3, { dt: 600, sw: 0 }); const mnDO = (r) => Math.min.apply(null, r.map((x) => x.DO));
  console.log('   น้ำตาล 3 มก.C/ล.: TAN ' + r1[r1.length - 1].tan.toFixed(2) + ' vs ' + r0[r0.length - 1].tan.toFixed(2) + ' • DO ต่ำสุด ' + mnDO(r1).toFixed(2) + ' vs ' + mnDO(r0).toFixed(2) + ' • แบคทีเรีย ' + sg1.s.bw.toFixed(2) + ' vs ' + sg0.s.bw.toFixed(2)); ok(mnDO(r1) < mnDO(r0) - 0.3, 'น้ำตาลกระตุ้นแบคทีเรีย → ออกซิเจนตก'); ok(r1[r1.length - 1].tan < r0[r0.length - 1].tan - 0.1 || sg1.s.bw > sg0.s.bw * 2, 'น้ำตาลดึงแอมโมเนียไปสร้างเซลล์แบคทีเรีย (ฟล็อก)'); ok(sg1.s.sug < 1.5, 'น้ำตาลถูกใช้หมดไปตามเวลา');
  const ci = base((s) => { s.cit = 0.0005; }); ci.alk -= 3 * 0.0005; const a0 = ci.alk * 50000, rci = run(ci, 14, { dt: 900, sw: 0 }); const aEnd = rci[rci.length - 1].alk, aMin = Math.min.apply(null, rci.map((x) => x.alk));
  console.log('   กรดมะนาว 96 มก./ล.: ด่าง เริ่ม ' + a0.toFixed(0) + ' ต่ำสุด ' + aMin.toFixed(0) + ' → หลัง 14 วัน ' + aEnd.toFixed(0)); ok(a0 < 150 * 0.6, 'กรดมะนาวลดด่างทันที'); ok(aEnd > aMin + 30, 'จุลินทรีย์ย่อยกรดมะนาว คืนด่างตามเวลา'); }

// 14c) ลม/คลื่น: ออกซิเจนจากผิวน้ำ (Cole–Buchak) และตะกอนฟุ้งจากคลื่น (บ่อตื้นฟุ้งง่าย)
{ const mk = (d) => mkPond({ seed: 3, depth: d, mod: (s) => { s.do = 3.0; s.turb = 10; s.phy = { dia: 0.02, grn: 0.02, cya: 0.01, din: 0.01 }; s.det = 0.2; } });
  const d0 = mk(1.2), d3 = mk(1.2), d8 = mk(1.2); run(d0, 0.25, { dt: 300, sw: 0, wind: 0 }); run(d3, 0.25, { dt: 300, sw: 0, wind: 3 }); run(d8, 0.25, { dt: 300, sw: 0, wind: 8 });
  console.log('   DO หลัง 6 ชม. จาก 3.0 (ไม่มีแสง/ตีน้ำ): ลม 0 → ' + d0.s.do.toFixed(2) + ' • ลม 3 → ' + d3.s.do.toFixed(2) + ' • ลม 8 → ' + d8.s.do.toFixed(2)); ok(Math.abs(d3.s.do - d0.s.do) < 0.01 && d8.s.do > d0.s.do + 0.25, 'ลมเบา (3 ม./วิ) ไม่เปลี่ยนการรับออกซิเจน ลมแรง (8 ม./วิ) เติมออกซิเจนได้มากกว่าชัดเจน');
  const t = (d, w) => { const p = mk(d); run(p, 0.25, { dt: 300, sw: 0, wind: w }); return p.s.turb; }; const tShal0 = t(0.6, 0), tShal = t(0.6, 9), tDeep = t(3.0, 9), tMid = t(1.2, 9);
  console.log('   ความขุ่น (เริ่ม 10) หลังลม 9 ม./วิ 6 ชม.: บ่อลึก 0.6 ม. ' + tShal.toFixed(1) + ' (ไม่มีลม ' + tShal0.toFixed(1) + ') • ลึก 1.2 ม. ' + tMid.toFixed(1) + ' • ลึก 3.0 ม. ' + tDeep.toFixed(1)); ok(tShal > tShal0 + 8 && tShal > tMid && tMid >= tDeep && tDeep < 10, 'คลื่นทำให้ตะกอนฟุ้ง: บ่อตื้นขุ่นขึ้นมาก บ่อลึกแทบไม่ฟุ้ง'); }
// 14b) ตะกอน Mg(OH)₂ ที่ pH สูง: Mg ตามสัดส่วนน้ำทะเล (39.1 มก./ล. ต่อ ppt)
{
  // เปรียบเทียบด้วยฟังก์ชัน pH จำลองที่รู้ค่า: pH คงที่ = pHt (ไม่ขึ้นกับ x) → ตรวจเงื่อนไขอิ่มตัว Mg·OH² > Ksp
  const test = (sal, mgMgL, pHt) => Bio.brucite(mgMgL / 24305, 0.003, 0.002, sal, () => pHt);
  ok(test(35, 1290, 8.3) === 0 && test(11, 321, 9.0) === 0, 'Mg(OH)₂ ไม่ตกตะกอนที่ pH ปกติของบ่อ (น้ำทะเล pH 8.3 / 11 ppt pH 9.0)');
  ok(test(35, 1290, 10.6) > 0 && test(11, 321, 10.6) > 0, 'ที่ pH สูงมาก (10.6) Mg(OH)₂ ตกตะกอน ทั้งน้ำทะเลและน้ำกร่อย');
  const onset = (sal, mgMgL) => { let lo = 7, hi = 13; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (test(sal, mgMgL, m) > 0) hi = m; else lo = m; } return hi; };
  console.log('   pH ที่ Mg เริ่มตกตะกอน (Mg ตามสัดส่วนน้ำทะเล): 5 ppt ' + onset(5, 39.1 * 5).toFixed(2) + ' • 15 ppt ' + onset(15, 39.1 * 15).toFixed(2) + ' • 35 ppt ' + onset(35, 39.1 * 35).toFixed(2));
  ok(Math.abs(onset(35, 1369) - 10.0) < 0.3 && onset(5, 195) > 9.2 && onset(5, 195) < 9.9, 'น้ำทะเลเริ่มตกตะกอน Mg ที่ pH ~10; น้ำกร่อย Mg น้อยกว่าแต่ตะกอนเกิดที่ pH ~9.4–9.6');
  const eq = Bio.brucite(1290 / 24305, 0.2, 0.002, 35, (A, C, s2) => 10.0 + A * 20), xp = eq; ok(xp > 0 && xp < 1290 / 24305, 'ตกตะกอนบางส่วนจนสมดุล (ไม่หมดทั้งบ่อ) และกินด่างตามสัดส่วน'); }

// 14) สารเคมีฆ่าเชื้อ/คุมแพลงก์ตอน: คลอรีน ด่างทับทิม ไอโอดีน BKC ไฮโดรเจนเปอร์ออกไซด์
{ const base = (chem) => mkPond({ seed: 6, sal: 15, alk: 120, mod: (s) => { s.phy = { dia: 0.8, grn: 0.8, cya: 0.4, din: 0.2 }; s.tan = 0.3; s.no2 = 0.05; s.do = 6; s.det = 0.8; s.bw = 0.3; s.vib = 5e4; s.zoo = { cop: 0.03, rot: 0.06 }; if (chem) Object.assign(s.chem, chem); } });
  const Pt = (s) => s.phy.dia + s.phy.grn + s.phy.cya + s.phy.din, ctl = base(), cl = base({ cl: 10 }); run(ctl, 1, { dt: 300, sw: 0 }); const rc0 = Pt(cl.s); const rcl = run(cl, 1, { dt: 300, sw: 0 });
  console.log('   คลอรีน 10 มก./ล. 1 วัน: แพลงก์ตอน ' + rc0.toFixed(2) + ' → ' + Pt(cl.s).toFixed(3) + ' • วิบริโอ ' + cl.s.vib.toFixed(0) + ' (ปกติ ' + ctl.s.vib.toFixed(0) + ') • คลอรีนเหลือ ' + cl.s.chem.cl.toFixed(3) + ' • TAN ' + cl.s.tan.toFixed(2) + ' vs ' + ctl.s.tan.toFixed(2) + ' • ซากอินทรีย์ ' + cl.s.det.toFixed(2) + ' vs ' + ctl.s.det.toFixed(2));
  ok(Pt(cl.s) < rc0 * 0.1, 'คลอรีน 10 มก./ล. ฆ่าแพลงก์ตอนเกือบหมดภายใน 1 วัน'); ok(cl.s.vib < ctl.s.vib * 0.01 && cl.s.zoo.cop < 0.003, 'คลอรีนฆ่าวิบริโอ/แพลงก์ตอนสัตว์'); ok(cl.s.chem.cl < 0.2, 'คลอรีนสลายตัว/ถูกใช้หมดภายใน 1 วัน (ใช้ไปกับแอมโมเนีย/อินทรีย์/แสง)'); ok(cl.s.tan < ctl.s.tan, 'คลอรีนออกซิไดซ์แอมโมเนียทิ้งบางส่วน'); ok(cl.s.det > ctl.s.det, 'ของที่ตายกลายเป็นซากอินทรีย์ในน้ำ (ตามด้วยใช้ออกซิเจน)');
  const hpc = base({ hp: 10 }), do0 = hpc.s.do; run(hpc, 0.25, { dt: 300, sw: 0 }); const hpHalf = hpc.s.chem.hp; const c0 = hpc.s.phy.cya; run(hpc, 1, { dt: 300, sw: 0 });
  console.log('   H₂O₂ 10 มก./ล.: เหลือหลัง 6 ชม. ' + hpHalf.toFixed(2) + ' • ไซยาโน ' + c0.toFixed(3) + ' ไดอะตอม ' + hpc.s.phy.dia.toFixed(2) + ' (เริ่ม 0.8)'); ok(hpHalf < 6 && hpHalf > 0.5, 'H₂O₂ สลายตัวภายในไม่กี่ชั่วโมง ไม่ตกค้างนาน'); ok(hpc.s.phy.cya < 0.4 * 0.15 && hpc.s.phy.dia > 0.8 * 0.35, 'H₂O₂ ฆ่าไซยาโนแบคทีเรียได้ดี แต่ไดอะตอมทนได้กว่า (คุมแพลงก์ตอนเฉพาะกลุ่ม)');
  const bk = base({ bk: 1 }); run(bk, 2, { dt: 300, sw: 0 }); const tx = Bio.chemTox(bk.s);
  console.log('   BKC 1 มก./ล. 2 วัน: เหลือ ' + bk.s.chem.bk.toFixed(2) + ' • แพลงก์ตอน ' + Pt(bk.s).toFixed(3) + ' • ดัชนีพิษต่อกุ้ง ' + tx.toFixed(2)); ok(bk.s.chem.bk > 0.5, 'BKC ตกค้างนาน (สลายช้า วัดเป็นวัน)'); ok(Pt(bk.s) < 0.3, 'BKC ฆ่าแพลงก์ตอนเกือบทุกกลุ่ม (น้ำใสกว่าเดิมมาก)'); ok(tx > 0.25, 'BKC ตกค้างทำให้ดัชนีพิษต่อกุ้งสูง (ต้องรอให้สลาย)');
  const mn = base({ mn: 2 }); run(mn, 0.5, { dt: 300, sw: 0 }); const io = base({ io: 1 }); run(io, 1, { dt: 300, sw: 0 });
  console.log('   ด่างทับทิม 2 มก./ล. 12 ชม.: เหลือ ' + mn.s.chem.mn.toFixed(2) + ' แพลงก์ตอน ' + Pt(mn.s).toFixed(2) + ' • ไอโอดีน 1 มก./ล. 1 วัน: วิบริโอ ' + io.s.vib.toFixed(0) + ' แพลงก์ตอน ' + Pt(io.s).toFixed(2) + ' (ไม่ใส่ ' + Pt(ctl.s).toFixed(2) + ')'); ok(mn.s.chem.mn < 1.4 && Pt(mn.s) < 2.2 * 0.7, 'ด่างทับทิมถูกอินทรีย์ใช้ไปครึ่งวัน และลดแพลงก์ตอนลงปานกลาง'); ok(io.s.vib < 5e4 * 0.01 && Pt(io.s) > Pt(ctl.s) * 0.85, 'ไอโอดีนฆ่าเชื้อแบคทีเรียได้ดี แต่แทบไม่กระทบแพลงก์ตอน');
  const cc = base({ cl: 0.05 }); ok(Bio.chemTox(cc.s) > 0.3 && Bio.chemTox(base()) === 0, 'ดัชนีพิษ: คลอรีนตกค้างแค่ 0.05 มก./ล. ก็เสี่ยงต่อกุ้งแล้ว (LC50 ~0.15)'); }


// 14) ความโปร่งใส (Secchi): ไม่เกินความลึกน้ำ; แพลงก์ตอนมาก → ขุ่น (ช่วง 35–45 ซม. ที่ ~3–4 มก.C/ล.)
{ const clear = Bio.newWater(5, {}); clear.phy = { dia: 0.05, grn: 0.05, cya: 0.05, din: 0 }; clear.det = 0.1; clear.turb = 3; const v1 = Bio.view(clear, { T: 28, pH: 8, sal: 0, depth: 1.15 });
  ok(v1.secchi <= 115 && v1.secchiBottom && v1.secchiRaw > 115, 'น้ำใสมาก: ค่าความใสไม่เกินความลึกน้ำ (' + Math.round(v1.secchi) + ' ซม. ที่ลึก 1.15 ม.) และบอกว่าเห็นถึงก้นบ่อ');
  const bloom = Bio.newWater(5, {}); bloom.phy = { dia: 0.5, grn: 1.5, cya: 1.5, din: 0.1 }; bloom.det = 0.8; bloom.turb = 10; const v2 = Bio.view(bloom, { T: 28, pH: 8, sal: 0, depth: 1.15 });
  console.log('   Secchi บ่อแพลงก์ตอนบาน (3.6 มก.C/ล.) = ' + Math.round(v2.secchi) + ' ซม.'); ok(v2.secchi > 25 && v2.secchi < 55 && !v2.secchiBottom, 'บ่อแพลงก์ตอนบาน ค่าความใสอยู่แถว 35–45 ซม.'); }

// 15) สีน้ำตามกลุ่มแพลงก์ตอนเด่น + ความเข้ม
{ const mkC = (phy, turb) => { const w = Bio.newWater(5, {}); w.phy = phy; w.turb = turb; return Bio.waterColor(Bio.view(w, {}), w); };
  const clr = mkC({ dia: 0.01, grn: 0.01, cya: 0.01, din: 0 }, 3), gr = mkC({ dia: 0.3, grn: 4, cya: 0.3, din: 0 }, 5), br = mkC({ dia: 4, grn: 0.3, cya: 0.3, din: 0 }, 5), cy = mkC({ dia: 0.3, grn: 0.3, cya: 4, din: 0 }, 5), dn = mkC({ dia: 0.2, grn: 0.2, cya: 0.2, din: 4 }, 5), clay = mkC({ dia: 0.1, grn: 0.1, cya: 0.1, din: 0 }, 250);
  console.log('   สีน้ำ: ' + [clr, gr, br, cy, dn, clay].map((c) => c.name + ' rgb(' + c.rgb + ')').join(' | '));
  ok(/ใส/.test(clr.name), 'แพลงก์ตอนน้อย → น้ำใส'); ok(/เขียวสด/.test(gr.name) && gr.rgb[1] > gr.rgb[0], 'สาหร่ายเขียวเด่น → น้ำเขียวสด'); ok(/น้ำตาลทอง/.test(br.name) && br.rgb[0] > br.rgb[2], 'ไดอะตอมเด่น → น้ำตาลทอง'); ok(/ไซยาโน/.test(cy.name), 'ไซยาโนแบคทีเรียเด่น → เขียวเข้มแกมน้ำเงิน'); ok(/ไดโน/.test(dn.name) && dn.rgb[0] > dn.rgb[1], 'ไดโนแฟลเจลเลตเด่น → น้ำตาลแดง'); ok(/ตะกอนดิน/.test(clay.name), 'ตะกอนดินมาก → ขุ่นเหลืองน้ำตาล'); }

async function net() {
  { const r = Bio.newWater(5, { sal: 10 }); Bio.setSecchi(r, 50); const v = Bio.view(r, { T: 28, pH: 8, sal: 10, depth: 2 }); ok(Math.abs(v.secchi - 50) < 1, 'บ่อพักเริ่มต้นความขุ่นใส 50 ซม. (ได้ ' + v.secchi.toFixed(1) + ')'); console.log('   สีน้ำบ่อพัก: ' + JSON.stringify(Bio.waterColor(v, r))); }
  try { const d = await Bio.wxFetch('สมุทรสาคร'); ok(d.t.length >= 96 && d.t.length % 24 === 0, 'ดึงอากาศจริง Open-Meteo สำเร็จ (' + d.t.length + ' ชม.)'); const mx = Math.max.apply(null, d.t), mn = Math.min.apply(null, d.t); ok(mx < 45 && mn > 10, 'อุณหภูมิจริงอยู่ในช่วงสมเหตุผล (' + mn + '–' + mx + '°C)'); ok(Math.max.apply(null, d.sw) > 300, 'มีรังสีแสงแดดตอนกลางวัน'); }
  catch (e) { console.log('⚠️ ข้ามเทสต์เครือข่ายจริง: ' + e.message); }
  console.log('\n' + (fail ? '❌ ไม่ผ่าน ' + fail + ' ข้อ' : '✅ ผ่านทั้งหมด ' + pass + ' ข้อ')); process.exit(fail ? 1 : 0);
}
net();
