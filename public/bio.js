// แกนจำลองชีวภาพของบ่อกุ้ง (AquaConnect /sim) — อากาศจริง, ออกซิเจน (DO), แพลงก์ตอน, แบคทีเรีย, สัตว์หน้าดิน, ไนโตรเจน
// เขียนเป็นฟังก์ชันล้วน (ไม่แตะหน้าเว็บ) เพื่อเทสต์ด้วย node ได้: node server/bioTest.js
// ค่าคงที่ส่วนใหญ่เป็น "ค่าประมาณจากเอกสารทั่วไป" — ปรับด้วยข้อมูลจริงทีหลังได้ (ดู CLAUDE.md หัวข้อระบบชีวภาพ)
// หน่วยภายใน: ความเข้มข้นในน้ำ มก./ล. (มก.C/ล. สำหรับสิ่งมีชีวิต) • ก้นบ่อ ก.C/ตร.ม. • สัตว์หน้าดิน ตัว/ตร.ม. • เวลา: ชั่วโมงในฟังก์ชัน step
(function (root) {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const q10 = (T, T0, q) => Math.pow(q || 2, (T - T0) / 10);
  const O2C = 2.67;   // มก.O₂ ต่อ มก.C ที่ถูกออกซิไดซ์/สร้างขึ้น (32/12)
  // ---------- โมดูลย่อย (ไฟล์แยกใน public/bio-mods/ — เบราว์เซอร์โหลดผ่าน <script> ก่อน bio.js, Node ผ่าน require) ----------
  const MOD = (typeof module !== 'undefined' && module.exports) ? { sediment: require('./bio-mods/sediment.js'), chemicals: require('./bio-mods/chemicals.js'), optics: require('./bio-mods/optics.js'), nitrify: require('./bio-mods/nitrify.js'), additives: require('./bio-mods/additives.js'), denitrify: require('./bio-mods/denitrify.js'), vibrio: require('./bio-mods/vibrio.js'), benthos: require('./bio-mods/benthos.js'), core: require('./bio-mods/core.js'), phyto: require('./bio-mods/phyto.js'), zoo: require('./bio-mods/zoo.js'), floc: require('./bio-mods/floc.js'), recycle: require('./bio-mods/recycle.js') } : root.BioMod;
  const PART = (typeof module !== 'undefined' && module.exports) ? { weather: require('./bio-parts/weather.js'), brucite: require('./bio-parts/brucite.js'), display: require('./bio-parts/display.js') } : root.BioPart;   // ส่วนที่ไม่ใช่โมดูลชีวภาพ (อากาศ, brucite)

  // ---------- ตัวช่วยฟิสิกส์/เคมี ----------
  function DOsat(T, S) {   // ออกซิเจนอิ่มตัว มก./ล. (APHA 1992 / Weiss 1970) T °C, S ppt (คลอรินิตี้ ≈ S/1.80655)
    const Tk = T + 273.15, Cl = S / 1.80655;
    let ln = -139.34411 + 1.575701e5 / Tk - 6.642308e7 / (Tk * Tk) + 1.2438e10 / (Tk * Tk * Tk) - 8.621949e11 / (Tk * Tk * Tk * Tk);
    ln -= Cl * (3.1929e-2 - 19.428 / Tk + 3.8673e3 / (Tk * Tk));
    return Math.exp(ln);
  }
  const nh3Frac = (pH, T) => 1 / (1 + Math.pow(10, 0.09018 + 2729.92 / (T + 273.15) - pH));   // สัดส่วน NH₃ (ไม่แตกตัว) ใน TAN

  // ---------- กลุ่มแพลงก์ตอนพืช/สัตว์ + แบคทีเรียฟล็อก: ค่าคงที่และสูตรอยู่ใน bio-mods/phyto.js, zoo.js, floc.js ----------
  const PHY = MOD.phyto.PHY, ZOO = MOD.zoo.ZOO, phyFpH = MOD.phyto.phyFpH, phyFT = MOD.phyto.phyFT;
  const salWin = (S, lo, hi, opt) => S < lo || S > hi ? 0.02 : S < opt[0] ? clamp(0.3 + 0.7 * (S - lo) / Math.max(0.1, opt[0] - lo), 0.1, 1) : S > opt[1] ? clamp(1 - 0.9 * (S - opt[1]) / Math.max(0.1, hi - opt[1]), 0.05, 1) : 1;

  // ---------- สร้างสถานะ ----------
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // น้ำธรรมชาติแบบสุ่ม (คลอง/บ่อพัก): ค่าอยู่ในช่วงที่พบจริงของน้ำผิวดินกร่อย-จืดในไทย
  function newWater(seed, o) {
    o = o || {}; const rng = mulberry32(seed | 0), r = () => rng(), sal = o.sal || 0, T = o.T || 28, sat = DOsat(T, sal);
    return {
      rs: (seed * 2654435761 >>> 0) || 1,
      do: sat * (0.6 + 0.35 * r()), tan: 0.05 + 0.25 * r(), no2: 0.004 + 0.03 * r(), no3: 0.2 + 0.8 * r(), po4: 0.01 + 0.06 * r(), det: 0.3 + 1.2 * r(), turb: 5 + 40 * r(),
      phy: { dia: 0.1 + 0.5 * r(), grn: 0.2 + 0.8 * r(), cya: 0.05 + 0.6 * r(), din: 0.005 + 0.05 * r() },
      zoo: { cop: sal > 3 ? 0.01 + 0.04 * r() : 0.002, rot: 0.02 + 0.1 * r() },
      rc: MOD.recycle.fresh(),   // ธนาคารเมล็ดพันธุ์แพลงก์ตอนพืช + ไข่พักซูแพลงก์ตอน (โมดูล recycle)
      urea: 0, sug: 0, cit: 0, bw: 0.05 + 0.2 * r(), aob: (0.002 + 0.01 * r()) * 4, nob: (0.002 + 0.01 * r()) * 0.8, vib: sal > 3 ? 100 + 900 * r() : 5 * r(), ems: 0,
      larv: { poly: sal > 5 ? 0.5 + 3 * r() : 0, mol: sal > 8 ? 0.5 + 4 * r() : 0 },
      chem: { cl: 0, mn: 0, io: 0, bk: 0, hp: 0 }, ben: { poly: 0, mol: 0, chi: 0 }, bot: { org: o.botOrg == null ? 3 : o.botOrg, bb: 0.3 }, chemMem: 0, lastPH: 8, tAcc: 0
    };
  }
  // ตั้งน้ำให้มีความขุ่นใสเริ่มต้น = cm ซม. (ใช้สูตรเดียวกับ view: secchi = 170/(0.8+0.7·Pt+0.3·det+0.04·turb)) โดยเลือกปริมาณแพลงก์ตอนรวม Pt ให้พอดี
  // สัดส่วนชนิด (สีน้ำ): ไดอะตอมเด่น + สาหร่ายเขียว → น้ำสีเขียวอมน้ำตาลอ่อน (เหมาะบ่อพัก) ไซยาโนเล็กน้อย
  function setSecchi(s, cm, mixr) {
    mixr = mixr || { dia: 0.5, grn: 0.38, cya: 0.08, din: 0.04 }; s.det = 0.8; s.turb = 15; s.dye = 0;
    const Pt = Math.max(0.05, (170 / cm - 0.8 - 0.3 * s.det - 0.04 * s.turb) / 0.7); s.phy = { dia: Pt * mixr.dia, grn: Pt * mixr.grn, cya: Pt * mixr.cya, din: Pt * mixr.din }; return s;
  }
  // ---------- ตะกอน brucite: โค้ดอยู่ใน bio-parts/brucite.js ----------
  const { brucite, bruciteKsp } = PART.brucite;
  // สารเคมี (CHEMX) + chemStep + chemTox อยู่ใน bio-mods/chemicals.js
  const CHEMX = MOD.chemicals.CHEMX, chemTox = MOD.chemicals.tox;
  function chemStep(s, c, dtSec) { MOD.chemicals.step(s, c, dtSec, U); }
  function clone(s) { return JSON.parse(JSON.stringify(s)); }
  // ผสมน้ำ: เติม dv ลบ.ม. จากแหล่ง src เข้าบ่อปลายทางที่มีปริมาตรเดิม Vd ลบ.ม. (ความเข้มข้นเฉลี่ยตามปริมาตร) + ตัวอ่อนหอย/หนอนทะเลตกลงก้นบ่อ
  function mix(dst, src, Vd, dv, area) {
    if (!(dv > 0)) return; if (!dst.chem) dst.chem = { cl: 0, mn: 0, io: 0, bk: 0, hp: 0 }; ['urea', 'sug', 'cit', 'dye', 'cr'].forEach((k) => { if (!(dst[k] >= 0)) dst[k] = 0; if (!(src[k] >= 0)) src[k] = 0; }); const w = Vd <= 1e-6 ? 1 : dv / (Vd + dv), L = (a, b) => a + (b - a) * w;
    ['do', 'tan', 'no2', 'no3', 'po4', 'det', 'turb', 'bw', 'aob', 'nob', 'vib', 'ems', 'urea', 'sug', 'cit', 'dye', 'cr'].forEach((k) => { dst[k] = L(dst[k], src[k]); });
    for (const id in CHEMX) dst.chem[id] = L(dst.chem[id] || 0, (src.chem && src.chem[id]) || 0);
    Object.keys(dst.phy).forEach((k) => { dst.phy[k] = L(dst.phy[k], src.phy[k]); }); Object.keys(dst.zoo).forEach((k) => { dst.zoo[k] = L(dst.zoo[k], src.zoo[k]); });
    if (area > 0) { const dl = dv * 1000; ['poly', 'mol'].forEach((k) => { dst.ben[k] += src.larv[k] * dl * 0.3 / area; }); }
  }

  // ---------- ตัวคูณสภาพแวดล้อมของแบคทีเรีย ----------
  const bacEnv = MOD.floc.bacEnv;

  // ---------- โมดูลย่อย (ไฟล์แยกใน public/bio-mods/) ----------
  // ---------- เปิด/ปิดโมดูล (เจ้าของสั่ง 2026-12-07: ตั้งเป็น "เปิด" ทุกตัว ปิดได้จากหลังบ้านแอดมิน) ----------
  // ปิดโมดูล = ไม่คำนวณส่วนนั้น (ถังของโมดูลนั้นนิ่ง ไม่ไหลเข้า/ออกถังกลาง) • core ปิดไม่ได้ • ค่าเริ่มต้นเปิดหมด (ไม่เคยตั้ง = เปิด)
  const ENABLED = {};
  const isOn = (id) => ENABLED[id] !== false;
  function setEnabled(map) { Object.keys(ENABLED).forEach((k) => { delete ENABLED[k]; }); if (map && typeof map === 'object') Object.keys(map).forEach((k) => { const m = MODULES.find((x) => x.id === k); if (m && m.optional && map[k] === false) ENABLED[k] = false; }); }
  const enabledMap = () => { const o = {}; MODULES.forEach((m) => { o[m.id] = !m.optional || isOn(m.id); }); return o; };
  // ผลลัพธ์ "ไม่ทำอะไร" ของโมดูลที่ถูกปิด (ฟิลด์ครบเท่าที่ตัวกลางอ่าน)
  const OFF = {
    zoo: (s) => { const zo = {}, dZoo = {}; for (const k in s.zoo) { zo[k] = { sf: 1, per: 0, food: 0, ing: 0, ingA: 0, detPref: 0 }; dZoo[k] = 0; } return { zo, grazeBw: 0, grazeDet: 0, dZoo, dDet: 0, dTan: 0, respL: 0 }; },
    phyto: (s) => { const dPhy = {}; for (const k in s.phy) dPhy[k] = 0; return { dPhy, botIn: 0, photoL: 0, respL: 0, rPhy: 0, dTan: 0, dNo2: 0, dNo3: 0, dPo4: 0, dDet: 0, dAlk: 0, nFix: 0 }; },
    additives: () => ({ dTan: 0, dAlk: 0, dBw: 0, dNo3: 0, resp: 0, extraCt: 0, extraO2: 0 }),
    sediment: () => ({ dBb: 0, dBot: 0, fEat: 0, fResp: 0, botResp: 0, botTan: 0 }),
    denitrify: () => ({ dNo3: 0, dNo2: 0, dBot: 0, dTan: 0, dAlk: 0, extraCt: 0, denN: 0 }),
    nitrify: () => ({ oxA: 0, oxN: 0, dTan: 0, dNo2: 0, dNo3: 0, dAlk: 0, dAob: 0, dNob: 0, nitO2: 0, extraCt: 0, dDet: 0 }),
    benthos: () => ({ benResp: 0, benFeed: 0, benGC: 0, cExt: 0 })
  };
  const U = { clamp, q10, salWin, O2C, DOsat, nh3Frac };   // ตัวช่วยที่ส่งให้ทุกโมดูล
  // ---------- 1 ก้าวเวลา ----------
  // ctx = { T, par, sal, pH, depth, area, aerKw, decompG, floorOrgGm2, mud, bacillus(CFU/มล.), hour, chemShock }
  // คืน { dCt (โมล/ล.), dAlk (eq/ล.) } ให้ฝั่งเกมนำไปปรับเคมีคาร์บอเนต (หายใจ/ย่อยสลายปล่อย CO₂ • สังเคราะห์แสงดูด CO₂ • ไนตริฟิเคชันกินด่าง)
  function step(s, c, dtSec) {
    if (isOn('chemicals')) chemStep(s, c, dtSec);
    if (!(s.urea >= 0)) s.urea = 0; if (!(s.sug >= 0)) s.sug = 0; if (!(s.cit >= 0)) s.cit = 0;   // เซฟเก่าที่ยังไม่มีช่องวัสดุจากถังผสม
    const n = clamp(Math.ceil(dtSec / 900), 1, 24), h = dtSec / 3600 / n, z = Math.max(0.1, c.depth), VL = c.area * z * 1000, sal = c.sal || 0;
    const gph = dtSec > 0 ? (c.decompG || 0) / (dtSec / 3600) : 0;   // กรัมอินทรีย์วัตถุจากพื้นบ่อที่ย่อยสลาย ต่อชั่วโมง
    const dcO2 = gph * 1.2 * 1000 / VL, dcTan = gph * 0.06 * 1000 / VL, dcPo4 = gph * 0.012 * 1000 / VL;   // มก./ล./ชม. (1 ก. อินทรีย์ใช้ O₂ ~1.2 ก., ให้ N 6%, P 1.2%)
    let sumDCt = 0, sumDAlk = 0, aerO2 = 0, photoO2 = 0, respO2 = 0, nFixT = 0, cExtT = 0, hAcc = 0, nOutT = 0; const defAcc = [0, 0, 0, 0], fx = {}, F = (k, v) => { fx[k] = (fx[k] || 0) + v * h; }, lim = { w: 0, L: 0, N: 0, P: 0, pH: 0, T: 0, net: 0, graz: 0, mort: 0 };   // fx = ปริมาณการไหลของคาร์บอน/ไนโตรเจนระหว่างถัง (มก./ล. ต่อก้าวรวม) ไว้แสดงแผงวัฏจักร
    for (let it = 0; it < n; it++) {
      const T = c.T, pH = c.pH, sat = DOsat(T, sal), fT2 = q10(T, 28, 2);
      let Pt = 0; for (const k in s.phy) Pt += s.phy[k];
      // แสงเฉลี่ยในคอลัมน์น้ำ (กฎเบียร์–แลมเบิร์ต): kd = พื้นฐาน + แพลงก์ตอน + ซากอินทรีย์ + ตะกอนดินขุ่น
      const kd = 0.8 + 0.7 * Pt + 0.3 * s.det + 0.04 * s.turb + (s.dye || 0), Iavg = c.par * (1 - Math.exp(-kd * z)) / (kd * z);
      const din = s.tan + s.no2 + s.no3, fNraw = din / (0.06 + din), fP = s.po4 / (0.01 + s.po4);
      let rPhy = 0, rZoo = 0, rBw = 0, respL = 0, photoL = 0, dTan = 0, dNo2 = 0, dNo3 = 0, dPo4 = 0, dDet = 0, dAlk = 0;   // dAlk = มิลลิอีควิวาเลนต์/ล./ชม.
      // ----- แพลงก์ตอนสัตว์ (โมดูล zoo): อัตรากิน + โต/ตาย (ต้องมาก่อน เพราะแพลงก์ตอนพืชถูกกิน และแบคทีเรียฟล็อกถูกกิน) -----
      const zy = isOn('zoo') ? MOD.zoo.step(s, { h, sal, fT2, Pt, F }, U) : OFF.zoo(s), zo = zy.zo, grazeBw = zy.grazeBw, dZoo = zy.dZoo; dDet += zy.dDet; dTan += zy.dTan; respL += zy.respL; rZoo += zy.respL;
      // ----- แพลงก์ตอนพืช (โมดูล phyto) -----
      const py = isOn('phyto') ? MOD.phyto.step(s, { h, z, T, pH, Iavg, fNraw, fP, fT2, Pt, din, zo, lim, F, ZOO }, U) : OFF.phyto(s), dPhy = py.dPhy; let botIn = py.botIn;
      // ----- วงจรชีวิตแพลงก์ตอน (โมดูล recycle): เมล็ดพันธุ์งอกคืน/ไข่พักฟัก + ส่วนที่จมเป็นระยะพักไม่ลงตะกอนอินทรีย์ + คืนฟอสฟอรัสคู่ไนโตรเจน -----
      const rcOn = isOn('recycle'); if (rcOn) { const zq = {}; for (const k in zo) zq[k] = { prod: 0.3 * s.zoo[k] * zo[k].ingA, sf: zo[k].sf }; const rq = MOD.recycle.step(s, { h, z, fT2, wind: c.wind, aerKw: c.aerKw, act: Math.min(1, (c.shrimpO2 || 0) / 0.05), sinkBy: py.sinkBy || {}, zoo: zq }, U); for (const k in rq.dPhy) dPhy[k] += rq.dPhy[k]; for (const k in rq.dZoo) dZoo[k] += rq.dZoo[k]; botIn -= rq.seedForm; dPo4 += (zy.dTan + 0) / MOD.recycle.NP; } photoL += py.photoL; respL += py.respL; rPhy += py.rPhy; nFixT += py.nFix; dTan += py.dTan; dNo2 += py.dNo2; dNo3 += py.dNo3; dPo4 += py.dPo4; dDet += py.dDet; dAlk += py.dAlk; F('alkPhy', py.dAlk);
      // ----- แบคทีเรียแบบฟล็อกในน้ำ (โมดูล floc) -----
      const fl = MOD.floc.step(s, { h, T, pH, sal, Pt, bacillus: c.bacillus, grazeBw, F, off: !isOn('floc') }, U), boost = fl.boost, envW = fl.envW, dBw0 = fl.dBw; let dBw, dAob, dNob; dBw = dBw0; if (rcOn) dPo4 += fl.dTan / MOD.recycle.NP; dDet += fl.dDet; respL += fl.resp; rBw += fl.resp; dTan += fl.dTan; dPo4 += fl.dPo4;
      // ----- วัสดุที่ใส่ลงบ่อจากถังผสม: ยูเรีย (ย่อยเป็นแอมโมเนียด้วยแบคทีเรีย ได้ด่าง+CO₂) • น้ำตาล/กากน้ำตาล (แบคทีเรียกินเร็ว ใช้ O₂ ดูดแอมโมเนียไปสร้างเซลล์ = ฟล็อก) • กรดมะนาว (ลดด่างทันที แล้วจุลินทรีย์ย่อยคืนด่างเป็นวัน) -----
      const ad = isOn('additives') ? MOD.additives.step(s, { h, envW, boost }, U) : OFF.additives(); dTan += ad.dTan; dAlk += ad.dAlk; dBw += ad.dBw; dNo3 += ad.dNo3; respL += ad.resp; rBw += ad.resp;
      let extraO2 = ad.extraO2, extraCt = ad.extraCt;   // วัสดุจากถังผสม (โมดูล additives)
      // ----- แบคทีเรียก้นบ่อ (ไบโอฟิล์มบนพื้น) ย่อยตะกอนอินทรีย์ที่สะสม — หน่วย ก.C/ตร.ม. -----
      let dBot = 0; const sd = isOn('sediment') ? MOD.sediment.step(s, { h, z, envW, boost, fT2, mud: c.mud }, U) : OFF.sediment(), dBb = sd.dBb, botResp = sd.botResp, botTan = sd.botTan; dBot += sd.dBot; F('botEat', sd.fEat); F('botResp', sd.fResp);   // แบคทีเรียก้นบ่อ (โมดูล sediment)
      // ----- ไนตริฟิเคชัน (แอมโมเนีย→ไนไตรท์→ไนเตรต) ต้องออกซิเจน กินด่าง เริ่มจากเชื้อน้อยแล้วค่อยๆ เพิ่ม (ใช้เวลาเป็นวัน) -----
      const nt = isOn('nitrify') ? MOD.nitrify.step(s, { h, T, pH, sal, z, Pt }, U) : OFF.nitrify(), oxA = nt.oxA, oxN = nt.oxN, nitO2 = nt.nitO2; dAob = nt.dAob; dNob = nt.dNob; dTan += nt.dTan; dNo2 += nt.dNo2; dNo3 += nt.dNo3; { const fl = (typeof window !== 'undefined' && window.__simFlags) || {}, nk = fl.alkNitPct != null ? fl.alkNitPct / 100 : 1; dAlk += nt.dAlk * nk; F('alkNit', nt.dAlk * nk); } extraCt += nt.extraCt; dDet += nt.dDet; F('nit1', oxA); F('nit2', oxN);   // ไนตริฟิเคชัน (โมดูล nitrify)
      const dn = isOn('sediment') ? MOD.denitrify.step(s, { h, z, fT2 }, U) : OFF.denitrify(); dNo3 += dn.dNo3; dNo2 += dn.dNo2; dBot += dn.dBot; dTan += dn.dTan; dAlk += dn.dAlk; extraCt += dn.extraCt; F('denit', dn.denN); nOutT += dn.denN * h;   // ดีไนตริฟิเคชัน (โมดูล denitrify)
      if (isOn('vibrio')) MOD.vibrio.step(s, { h, sal, T, bacillus: c.bacillus }, U);   // วิบริโอ (โมดูล vibrio)
      let benTan = 0; const bn = isOn('benthos') ? MOD.benthos.step(s, { h, z, sal, pH, hour: c.hour, aerKw: c.aerKw, floorOrgGm2: c.floorOrgGm2, area: c.area, kgRai: c.shrimpKgRai }, U) : OFF.benthos(), benResp = bn.benResp, benFeed = bn.benFeed, benGC = bn.benGC; cExtT += bn.cExt;   // สัตว์หน้าดิน (โมดูล benthos)
      // ----- ซากอินทรีย์ตกตะกอนลงก้นบ่อ + สารเคมี/ปูนช็อกจำ 3 วัน + ตะกอนดินขุ่นตกตะกอน -----
      benTan = benResp / O2C / 8 + benGC * (1 / 8 - 1 / 5);
      F('benResp', benResp / O2C / z); const st = MOD.sediment.settle(s, { z, botIn, benResp, benGC }, U); F('settle', st.settle); dDet -= st.settle; dBot += st.dBot;   // สัตว์หน้าดินกินตะกอน = หายใจ + โตเป็นชีวมวล (ตายคืนตะกอน)
      if (isOn('chemicals')) MOD.chemicals.slow(s, { h, pH, chemShock: c.chemShock });   // ความจำปูนช็อก + Cr(VI) (โมดูล chemicals)
      if (isOn('optics')) MOD.optics.step(s, { h, z, wind: c.wind, mud: c.mud }, U);   // ความขุ่น (ตกตะกอน/คลื่นฟุ้ง) + สีน้ำเทียมจาง (โมดูล optics)
      MOD.sediment.apply(s, dBot, dBb, h);
      // ----- ถังกลาง + งบออกซิเจน (โมดูล core): รับการไหลสะสมจากทุกโมดูล → เติมจากกุ้ง/พื้นบ่อ/ย่อยสลาย → แบ่งออกซิเจน → อัปเดตถังทุกใบ → ฆ่าตามส่วนที่ขาดออกซิเจน -----
      F('t_zoo', zy.dTan); F('t_phy', py.dTan); F('t_floc', fl.dTan); F('t_add', ad.dTan); F('t_nit', nt.dTan); F('t_den', dn.dTan); F('t_bot', botTan / z); F('t_ben', benTan / z); F('t_dc', dcTan); F('t_shr', c.shrimpTan || 0);   // บัญชีแอมโมเนีย (TAN) แยกแหล่ง มก./ล. — ใช้กับบอร์ดแอดมิน ไม่กระทบการคำนวณ
      const cr = MOD.core.step(s, { h, z, sat, VL, pH, T, c, F, d: { dTan, dNo2, dNo3, dPo4, dDet }, dcO2, dcTan, dcPo4, pRegen: rcOn ? 1 / MOD.recycle.NP : 0, botTan, benTan, botResp, benResp, nitO2, extraO2: extraO2 + (py.necroO2 || 0), rZoo, rPhy, rBw, photoL, dPhy, dZoo, dBw, dAob, dNob }, U), aer = cr.aer, shO2 = cr.shO2, dem = cr.dem, giv = cr.giv, dfc = cr.dfc; dAlk += cr.dAlkAdd;
      defAcc[0] += dfc[0] * h; defAcc[1] += dfc[1] * h; defAcc[2] += dfc[2] * h; defAcc[3] += dfc[3] * h; hAcc += h;
      // คาร์บอนอนินทรีย์: ใช้ O₂ 1 โมล ↔ ปล่อย CO₂ 1 โมล; สังเคราะห์แสง 1 โมล O₂ ↔ ดูด CO₂ 1 โมล (มก.O₂/32000 = โมล/ล.)
      sumDCt += (respL + benResp / z + botResp / z + dcO2 + shO2 - photoL - (dem[1] - giv[1] + dem[2] - giv[2] + dem[3] - giv[3] - nitO2 * dfc[3] + (dem[0] - giv[0]) * (shO2 + dcO2) / Math.max(1e-12, dem[0]))) / 32000 * h + extraCt * h; sumDAlk += dAlk / 1000 * h; aerO2 += aer * h; photoO2 += photoL * h; respO2 += (giv[0] + giv[1] + giv[2] + giv[3]) * h;
    }
    // lim = ตัวคูณจำกัดการโตถ่วงน้ำหนักตามมวลแพลงก์ตอน (1 = ไม่จำกัด) • net/graz/mort = อัตราต่อวัน : null
    return { dCt: sumDCt, dAlk: sumDAlk, aerO2, photoO2, respO2, nFix: nFixT, nOut: nOutT, cExt: cExtT, lim: lim.w > 0 ? { L: lim.L / lim.w, N: lim.N / lim.w, P: lim.P / lim.w, pH: lim.pH / lim.w, T: lim.T / lim.w, net: lim.net / lim.w * 24, graz: lim.graz / lim.w * 24, mort: lim.mort / lim.w * 24 } : null, fx: Object.assign(fx, { photo: photoO2 / O2C, minTan: (fx.minTan || 0) + (fx.upTan || 0) + (fx.nit1 || 0) }), o2Def: defAcc.map((v) => (hAcc > 0 ? v / hAcc : 0)) };   // o2Def = สัดส่วนที่ขาดออกซิเจนเฉลี่ย [กุ้ง/พื้นบ่อ, สัตว์น้ำเล็ก, แพลงก์ตอนพืช, แบคทีเรีย]
  }

  // ---------- ค่าสำหรับแสดงผล ----------
  // view (ค่าสำหรับแสดงผล) + waterColor (สีน้ำ): โค้ดอยู่ใน bio-parts/display.js
  const { view, waterColor, WCOL } = PART.display.make({ PHY, ZOO, chemTox, nh3Frac, DOsat });

  // ---------- สภาพอากาศจริง (Open-Meteo) ----------
  const { PROV, provLatLon, wxUrl, wxParse, wxFetch, wxAt, parFromSw, waterTemp } = PART.weather;   // โค้ดอยู่ใน bio-parts/weather.js

  // ---------- ทะเบียนโมดูลของแบบจำลองน้ำ (โครงเปล่า — ยังไม่เปลี่ยนพฤติกรรมใดๆ) ----------
  // ใช้วางแผนแยก step() เป็นโมดูล "ใครโมดูลมัน ทำงานร่วมกัน": แต่ละโมดูลเป็นเจ้าของถัง (state) ของตัวเอง ส่วน "ถังกลาง" ของน้ำ (core) ใช้ร่วมกัน
  // where = ตอนนี้ค่า/สูตรของโมดูลอยู่ตรงไหน • settings = จะเปิดให้ตั้งค่าจากหลังบ้านในอนาคต (ว่าง = ยังฝังในโค้ด)
  // เทสต์ server/bioModulesTest.js เช็คว่าทุกช่องของ newWater() มีเจ้าของ 1 โมดูลพอดี — เพิ่มช่อง state ใหม่ต้องลงทะเบียนที่นี่ด้วย
  const MODULES = [
    { id: 'core', name: 'ถังกลางของน้ำ (ออกซิเจน แอมโมเนีย ไนไตรท์ ไนเตรต ฟอสเฟต ซากอินทรีย์) + ตัวแปรระบบ', pools: ['do', 'tan', 'no2', 'no3', 'po4', 'det', 'rs', 'lastPH', 'tAcc'], where: 'bio-mods/core.js (ถังกลาง + งบออกซิเจน) • ตัวกลาง step() ใน bio.js', settings: [] },
    { optional: true, id: 'phyto', name: 'แพลงก์ตอนพืช 4 กลุ่ม (ไดอะตอม เขียว ไซยาโน ไดโนฯ)', pools: ['phy'], where: 'bio-mods/phyto.js', settings: [] },
    { optional: true, id: 'zoo', name: 'แพลงก์ตอนสัตว์ (โคพีพอด โรติเฟอร์)', pools: ['zoo'], where: 'bio-mods/zoo.js', settings: [] },
    { optional: true, id: 'recycle', name: 'วงจรชีวิตแพลงก์ตอน (เมล็ดพันธุ์/ไข่พักในตะกอน) + คืนฟอสฟอรัสคู่ไนโตรเจน', pools: ['rc'], where: 'bio-mods/recycle.js', settings: [] },
    { optional: true, id: 'floc', name: 'แบคทีเรียฟล็อกในน้ำ', pools: ['bw'], where: 'bio-mods/floc.js', settings: [] },
    { optional: true, id: 'nitrify', name: 'ไนตริไฟเออร์ (AOB, NOB)', pools: ['aob', 'nob'], where: 'bio-mods/nitrify.js', settings: [] },
    { optional: true, id: 'vibrio', name: 'วิบริโอ/เชื้อก่อโรคและเชื้อแย่งที่', pools: ['vib', 'ems'], where: 'bio-mods/vibrio.js', settings: [] },
    { optional: true, id: 'benthos', name: 'สัตว์หน้าดิน (หนอนทะเล หอย หนอนแดง) และตัวอ่อน', pools: ['ben', 'larv'], where: 'bio-mods/benthos.js', settings: [] },
    { optional: true, id: 'sediment', name: 'ตะกอนก้นบ่อ + แบคทีเรียก้นบ่อ + ดีไนตริฟิเคชัน', pools: ['bot'], where: 'bio-mods/sediment.js (ตะกอน+แบคทีเรียก้นบ่อ) + bio-mods/denitrify.js (ดีไนตริฟิเคชัน)', settings: [] },
    { optional: true, id: 'additives', name: 'วัสดุจากถังผสม (ยูเรีย น้ำตาล กรดมะนาว)', pools: ['urea', 'sug', 'cit'], where: 'bio-mods/additives.js', settings: [] },
    { optional: true, id: 'chemicals', name: 'สารเคมีฆ่าเชื้อ/คุมแพลงก์ตอน + โครเมียม + ความจำปูนช็อก', pools: ['chem', 'chemMem', 'cr'], where: 'bio-mods/chemicals.js', settings: [] },
    { optional: true, id: 'optics', name: 'ความขุ่นและสีน้ำเทียม (แสงใต้น้ำ)', pools: ['turb', 'dye'], where: 'bio-mods/optics.js', settings: [] }
  ];
  const Bio = { setEnabled, enabledMap, isEnabled: isOn, MODULES, brucite, bruciteKsp, CHEMX, chemTox, chemStep, waterColor, DOsat, nh3Frac, PHY, ZOO, newWater, setSecchi, clone, mix, step, view, PROV, provLatLon, wxUrl, wxParse, wxFetch, wxAt, parFromSw, waterTemp, mulberry32, bacEnv, phyFpH, phyFT, salWin };
  if (typeof module !== 'undefined' && module.exports) module.exports = Bio; else root.Bio = Bio;
})(typeof window !== 'undefined' ? window : globalThis);
