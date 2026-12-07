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
  const MOD = (typeof module !== 'undefined' && module.exports) ? { sediment: require('./bio-mods/sediment.js'), chemicals: require('./bio-mods/chemicals.js'), optics: require('./bio-mods/optics.js'), nitrify: require('./bio-mods/nitrify.js'), additives: require('./bio-mods/additives.js'), denitrify: require('./bio-mods/denitrify.js'), vibrio: require('./bio-mods/vibrio.js'), benthos: require('./bio-mods/benthos.js'), phyto: require('./bio-mods/phyto.js'), zoo: require('./bio-mods/zoo.js'), floc: require('./bio-mods/floc.js') } : root.BioMod;
  const PART = (typeof module !== 'undefined' && module.exports) ? { weather: require('./bio-parts/weather.js'), brucite: require('./bio-parts/brucite.js') } : root.BioPart;   // ส่วนที่ไม่ใช่โมดูลชีวภาพ (อากาศ, brucite)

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
      urea: 0, sug: 0, cit: 0, bw: 0.05 + 0.2 * r(), aob: 0.002 + 0.01 * r(), nob: 0.002 + 0.01 * r(), vib: sal > 3 ? 100 + 900 * r() : 5 * r(), ems: 0,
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
  const U = { clamp, q10, salWin, O2C, DOsat };   // ตัวช่วยที่ส่งให้ทุกโมดูล
  // ---------- 1 ก้าวเวลา ----------
  // ctx = { T, par, sal, pH, depth, area, aerKw, decompG, floorOrgGm2, mud, bacillus(CFU/มล.), hour, chemShock }
  // คืน { dCt (โมล/ล.), dAlk (eq/ล.) } ให้ฝั่งเกมนำไปปรับเคมีคาร์บอเนต (หายใจ/ย่อยสลายปล่อย CO₂ • สังเคราะห์แสงดูด CO₂ • ไนตริฟิเคชันกินด่าง)
  function step(s, c, dtSec) {
    chemStep(s, c, dtSec);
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
      const zy = MOD.zoo.step(s, { h, sal, fT2, Pt, F }, U), zo = zy.zo, grazeBw = zy.grazeBw, dZoo = zy.dZoo; dDet += zy.dDet; dTan += zy.dTan; respL += zy.respL; rZoo += zy.respL;
      // ----- แพลงก์ตอนพืช (โมดูล phyto) -----
      const py = MOD.phyto.step(s, { h, z, T, pH, Iavg, fNraw, fP, fT2, Pt, din, zo, lim, F, ZOO }, U), dPhy = py.dPhy, botIn = py.botIn; photoL += py.photoL; respL += py.respL; rPhy += py.rPhy; nFixT += py.nFix; dTan += py.dTan; dNo2 += py.dNo2; dNo3 += py.dNo3; dPo4 += py.dPo4; dDet += py.dDet; dAlk += py.dAlk;
      // ----- แบคทีเรียแบบฟล็อกในน้ำ (โมดูล floc) -----
      const fl = MOD.floc.step(s, { h, T, pH, sal, Pt, bacillus: c.bacillus, grazeBw, F }, U), boost = fl.boost, envW = fl.envW, dBw0 = fl.dBw; let dBw, dAob, dNob; dBw = dBw0; dDet += fl.dDet; respL += fl.resp; rBw += fl.resp; dTan += fl.dTan; dPo4 += fl.dPo4;
      // ----- วัสดุที่ใส่ลงบ่อจากถังผสม: ยูเรีย (ย่อยเป็นแอมโมเนียด้วยแบคทีเรีย ได้ด่าง+CO₂) • น้ำตาล/กากน้ำตาล (แบคทีเรียกินเร็ว ใช้ O₂ ดูดแอมโมเนียไปสร้างเซลล์ = ฟล็อก) • กรดมะนาว (ลดด่างทันที แล้วจุลินทรีย์ย่อยคืนด่างเป็นวัน) -----
      const ad = MOD.additives.step(s, { h, envW, boost }, U); dTan += ad.dTan; dAlk += ad.dAlk; dBw += ad.dBw; dNo3 += ad.dNo3; respL += ad.resp; rBw += ad.resp;
      let extraO2 = ad.extraO2, extraCt = ad.extraCt;   // วัสดุจากถังผสม (โมดูล additives)
      // ----- แบคทีเรียก้นบ่อ (ไบโอฟิล์มบนพื้น) ย่อยตะกอนอินทรีย์ที่สะสม — หน่วย ก.C/ตร.ม. -----
      let dBot = 0; const sd = MOD.sediment.step(s, { h, z, envW, boost, fT2, mud: c.mud }, U), dBb = sd.dBb, botResp = sd.botResp, botTan = sd.botTan; dBot += sd.dBot; F('botEat', sd.fEat); F('botResp', sd.fResp);   // แบคทีเรียก้นบ่อ (โมดูล sediment)
      // ----- ไนตริฟิเคชัน (แอมโมเนีย→ไนไตรท์→ไนเตรต) ต้องออกซิเจน กินด่าง เริ่มจากเชื้อน้อยแล้วค่อยๆ เพิ่ม (ใช้เวลาเป็นวัน) -----
      const nt = MOD.nitrify.step(s, { h, T, pH, sal, z, Pt }, U), oxA = nt.oxA, oxN = nt.oxN, nitO2 = nt.nitO2; dAob = nt.dAob; dNob = nt.dNob; dTan += nt.dTan; dNo2 += nt.dNo2; dNo3 += nt.dNo3; dAlk += nt.dAlk; extraCt += nt.extraCt; dDet += nt.dDet; F('nit1', oxA); F('nit2', oxN);   // ไนตริฟิเคชัน (โมดูล nitrify)
      const dn = MOD.denitrify.step(s, { h, z, fT2 }, U); dNo3 += dn.dNo3; dNo2 += dn.dNo2; dBot += dn.dBot; dTan += dn.dTan; dAlk += dn.dAlk; extraCt += dn.extraCt; F('denit', dn.denN); nOutT += dn.denN * h;   // ดีไนตริฟิเคชัน (โมดูล denitrify)
      MOD.vibrio.step(s, { h, sal, T, bacillus: c.bacillus }, U);   // วิบริโอ (โมดูล vibrio)
      let benTan = 0; const bn = MOD.benthos.step(s, { h, z, sal, pH, hour: c.hour, aerKw: c.aerKw, floorOrgGm2: c.floorOrgGm2 }, U), benResp = bn.benResp, benFeed = bn.benFeed, benGC = bn.benGC; cExtT += bn.cExt;   // สัตว์หน้าดิน (โมดูล benthos)
      // ----- ซากอินทรีย์ตกตะกอนลงก้นบ่อ + สารเคมี/ปูนช็อกจำ 3 วัน + ตะกอนดินขุ่นตกตะกอน -----
      benTan = benResp / O2C / 8 + benGC * (1 / 8 - 1 / 5);
      F('benResp', benResp / O2C / z); const st = MOD.sediment.settle(s, { z, botIn, benResp, benGC }, U); F('settle', st.settle); dDet -= st.settle; dBot += st.dBot;   // สัตว์หน้าดินกินตะกอน = หายใจ + โตเป็นชีวมวล (ตายคืนตะกอน)
      MOD.chemicals.slow(s, { h, pH, chemShock: c.chemShock });   // ความจำปูนช็อก + Cr(VI) (โมดูล chemicals)
      MOD.optics.step(s, { h, z, wind: c.wind, mud: c.mud }, U);   // ความขุ่น (ตกตะกอน/คลื่นฟุ้ง) + สีน้ำเทียมจาง (โมดูล optics)
      MOD.sediment.apply(s, dBot, dBb, h);
      // ----- ออกซิเจน: สังเคราะห์แสง − หายใจ − ย่อยสลาย + แลกเปลี่ยนกับอากาศ + เครื่องตีน้ำ -----
      // การรับออกซิเจนผิวน้ำเพิ่มตามลม (Cole & Buchak: kL = 0.728·√U − 0.317·U + 0.0372·U² ม./วัน, U = ม./วิ) ไม่ต่ำกว่าฐาน 0.72 ม./วัน (0.03 ม./ชม.) เดิม — ลมแรง (>5 ม./วิ) เติมออกซิเจนได้มากขึ้นชัดเจน
      const Uw = c.wind || 0, kLh = Math.max(0.03, (0.728 * Math.sqrt(Uw) - 0.317 * Uw + 0.0372 * Uw * Uw) / 24);
      const reaer = kLh / z * (sat - s.do), aer = c.aerKw > 0 ? c.aerKw * 1.0 * 1e6 / VL * (1 - Math.min(1, s.do / sat)) : 0;   // เครื่องตีน้ำ ~1.0 กก.O₂/kWh (ภาคสนาม) ลดลงเมื่อ DO ใกล้อิ่มตัว
      const shO2 = c.shrimpO2 || 0, o2use = respL + benResp / z + botResp / z + dcO2 + nitO2 + shO2 + extraO2;   // + กุ้ง (หายใจ+ย่อยอาหาร) มก./ล./ชม.
      dTan += botTan / z + benTan / z + dcTan; dPo4 += dcPo4; dAlk += dcTan / 14; dTan += c.shrimpTan || 0; dDet += c.shrimpDet || 0; dPo4 += c.shrimpPo4 || 0;   // แอมโมเนีย/ขี้กุ้ง/ฟอสเฟตที่กุ้งขับ
      F('minTan', dTan + 0 - (c.shrimpTan || 0) + 0); const vol = 0.03 * nh3Frac(pH, T) / z * s.tan; F('vol', vol); dTan -= vol; dAlk -= vol / 14;   // แอมโมเนียระเหยเป็น NH₃ (มากเมื่อ pH สูง)
      for (const k in PHY) s.phy[k] = Math.max(1e-6, s.phy[k] + dPhy[k] * h); for (const k in ZOO) s.zoo[k] = Math.max(1e-6, s.zoo[k] + dZoo[k] * h);
      s.bw = Math.max(1e-4, s.bw + dBw * h); s.aob = Math.max(1e-5, s.aob + dAob * h); s.nob = Math.max(1e-5, s.nob + dNob * h);
      s.det = Math.max(0, s.det + dDet * h); s.tan = Math.max(0, s.tan + dTan * h); s.no2 = Math.max(0, s.no2 + dNo2 * h); s.no3 = Math.max(0, s.no3 + dNo3 * h);
      s.po4 = Math.max(0, (s.po4 + dPo4 * h) * (1 - 0.003 * h));   // ฟอสเฟตจับกับตะกอนดิน
      // งบออกซิเจนรวม: ทุกตัวแบ่งออกซิเจนที่มีจริง (DO ในน้ำ + ที่เกิดใหม่ในก้าวนี้) ตามลำดับขนาด — ใหญ่ได้ก่อน: ① กุ้ง/ย่อยพื้นบ่อ/สารเคมี ② แพลงก์ตอนสัตว์+สัตว์หน้าดิน ③ แพลงก์ตอนพืช ④ แบคทีเรีย/ไนตริไฟเออร์ (เล็กสุด ได้ทีหลังสุด)
      // ตัวที่ไม่ได้ออกซิเจนครบ: หายใจได้น้อยลง (คาร์บอนที่ไม่ได้หายใจคงเป็นซากอินทรีย์) และตายเพิ่มตามสัดส่วนที่ขาด → ซากกลับเข้าวัฏจักรคาร์บอน/ไนโตรเจน
      const dem = [shO2 + dcO2 + extraO2, rZoo + benResp / z, rPhy, rBw + botResp / z + nitO2]; let A = Math.max(0, s.do / h + photoL + reaer + aer); const giv = [], dfc = [];
      for (let g = 0; g < 4; g++) { giv[g] = Math.min(dem[g], A); A -= giv[g]; dfc[g] = dem[g] > 1e-12 ? 1 - giv[g] / dem[g] : 0; }
      s.do = clamp(s.do + (photoL - (giv[0] + giv[1] + giv[2] + giv[3]) + reaer + aer) * h, 0, sat * 1.6);
      if (dfc[1] + dfc[2] + dfc[3] > 1e-9) {
        const toDet = (c2, n2) => { s.det += c2; s.tan += n2; };   // ซาก (มก.C/ล.) และแอมโมเนียส่วนต่าง C:N → น้ำ
        const kill = (frac, cn) => (v) => { const d = v * Math.min(0.5, frac * h); toDet(d, d * (1 / cn - 1 / 8)); return v - d; };
        const k4 = 0.3 * dfc[3], k3 = 0.15 * dfc[2], k2 = 0.3 * dfc[1];
        s.bw = Math.max(1e-4, kill(k4, 5)(s.bw)); s.aob = Math.max(1e-5, kill(k4, 5)(s.aob)); s.nob = Math.max(1e-5, kill(k4, 5)(s.nob));
        for (const k in s.phy) s.phy[k] = Math.max(1e-6, kill(k3, 5.7)(s.phy[k])); for (const k in s.zoo) s.zoo[k] = Math.max(1e-6, kill(k2, 5.7)(s.zoo[k]));
        { const d = s.bot.bb * Math.min(0.5, k4 * h); s.bot.bb = Math.max(0.01, s.bot.bb - d); s.bot.org += d; s.tan += d * (1 / 5 - 1 / 8) / z; }
        for (const k in s.ben) { const sp = { poly: 5, mol: 8, chi: 1.2 }[k], d = s.ben[k] * Math.min(0.5, 0.2 * dfc[1] * h); s.ben[k] -= d; s.bot.org += d * sp / 1000; s.tan += d * sp / 1000 * (1 / 5 - 1 / 8) / z; }
        for (const g of [1, 2, 3]) s.det += (dem[g] - giv[g]) * h / O2C;   // คาร์บอนที่ไม่ได้ถูกหายใจ → ซากอินทรีย์
      }
      defAcc[0] += dfc[0] * h; defAcc[1] += dfc[1] * h; defAcc[2] += dfc[2] * h; defAcc[3] += dfc[3] * h; hAcc += h;
      // คาร์บอนอนินทรีย์: ใช้ O₂ 1 โมล ↔ ปล่อย CO₂ 1 โมล; สังเคราะห์แสง 1 โมล O₂ ↔ ดูด CO₂ 1 โมล (มก.O₂/32000 = โมล/ล.)
      sumDCt += (respL + benResp / z + botResp / z + dcO2 + shO2 - photoL - (dem[1] - giv[1] + dem[2] - giv[2] + dem[3] - giv[3] - nitO2 * dfc[3] + (dem[0] - giv[0]) * (shO2 + dcO2) / Math.max(1e-12, dem[0]))) / 32000 * h + extraCt * h; sumDAlk += dAlk / 1000 * h; aerO2 += aer * h; photoO2 += photoL * h; respO2 += (giv[0] + giv[1] + giv[2] + giv[3]) * h;
    }
    // lim = ตัวคูณจำกัดการโตถ่วงน้ำหนักตามมวลแพลงก์ตอน (1 = ไม่จำกัด) • net/graz/mort = อัตราต่อวัน : null
    return { dCt: sumDCt, dAlk: sumDAlk, aerO2, photoO2, respO2, nFix: nFixT, nOut: nOutT, cExt: cExtT, lim: lim.w > 0 ? { L: lim.L / lim.w, N: lim.N / lim.w, P: lim.P / lim.w, pH: lim.pH / lim.w, T: lim.T / lim.w, net: lim.net / lim.w * 24, graz: lim.graz / lim.w * 24, mort: lim.mort / lim.w * 24 } : null, fx: Object.assign(fx, { photo: photoO2 / O2C, minTan: (fx.minTan || 0) + (fx.upTan || 0) + (fx.nit1 || 0) }), o2Def: defAcc.map((v) => (hAcc > 0 ? v / hAcc : 0)) };   // o2Def = สัดส่วนที่ขาดออกซิเจนเฉลี่ย [กุ้ง/พื้นบ่อ, สัตว์น้ำเล็ก, แพลงก์ตอนพืช, แบคทีเรีย]
  }

  // ---------- ค่าสำหรับแสดงผล ----------
  function view(s, c) {
    const out = { chem: s.chem ? { cl: s.chem.cl || 0, mn: s.chem.mn || 0, io: s.chem.io || 0, bk: s.chem.bk || 0, hp: s.chem.hp || 0 } : { cl: 0, mn: 0, io: 0, bk: 0, hp: 0 }, tox: chemTox(s), do: s.do, tan: s.tan, no2: s.no2, no3: s.no3, po4: s.po4, det: s.det, phy: {}, zoo: {}, ben: s.ben, urea: s.urea, sug: s.sug, cit: s.cit, bw: s.bw, vib: s.vib, ems: s.ems, aob: s.aob, nob: s.nob, botOrg: s.bot.org };
    let Pt = 0; for (const k in PHY) { out.phy[k] = s.phy[k] * 1e6 / PHY[k].pgC; Pt += s.phy[k]; }   // เซลล์/มล.
    for (const k in ZOO) out.zoo[k] = s.zoo[k] / 0.002 / 1000 * 1000 / 1;   // ตัว/ล. (โคพีพอด/โรติเฟอร์ ≈ 2 µg C ต่อตัว → มก.C/ล. ÷ 0.002)
    out.dye = s.dye || 0; out.cr = s.cr || 0; out.kd = 0.8 + 0.7 * Pt + 0.3 * s.det + 0.04 * s.turb + out.dye;
    out.secchiRaw = 1.7 / out.kd * 100;   // ซม. (พื้นฐานน้ำบ่อดิน 0.8/ม. = ตะกอนดินแขวนลอย/สีน้ำ + แพลงก์ตอน + ซากอินทรีย์)
    const dep = c && c.depth > 0 ? c.depth * 100 : 1e9; out.secchi = Math.min(out.secchiRaw, dep); out.secchiBottom = out.secchiRaw >= dep;   // เห็นแผ่นวัดได้ไม่เกินความลึกน้ำ: ถ้าใสกว่านั้น = มองเห็นถึงก้นบ่อ
    const T = c && c.T != null ? c.T : 28, pH = c && c.pH != null ? c.pH : 8; out.nh3 = s.tan * nh3Frac(pH, T); out.sat = DOsat(T, c && c.sal || 0); out.Pt = Pt;
    return out;
  }

  // ---------- สีน้ำ: ผสมสีของแพลงก์ตอนแต่ละกลุ่มตามสัดส่วนมวล + ความเข้มตามปริมาณ + ตะกอนดินขุ่น ----------
  const WCOL = { dia: [150, 115, 45], grn: [70, 170, 60], cya: [28, 125, 105], din: [150, 70, 40], clear: [90, 165, 175], clay: [175, 145, 105] };
  function waterColor(v, s) {
    const P = s.phy, Pt = P.dia + P.grn + P.cya + P.din, a = 1 - Math.exp(-Pt / 2.2), ac = s.turb / (s.turb + 70) * 0.8; let rgb = [0, 0, 0], top = 'grn', tp = -1;
    for (const k in P) { const sh = Pt > 0 ? P[k] / Pt : 0; for (let i = 0; i < 3; i++) rgb[i] += WCOL[k][i] * sh; if (sh > tp) { tp = sh; top = k; } }
    const mix = (x, y, t) => [0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t), m1 = mix(WCOL.clear, rgb, a), fin = mix(m1, WCOL.clay, ac).map(Math.round);
    const inten = a < 0.15 ? 'ใส' : a < 0.4 ? 'อ่อน' : a < 0.7 ? 'ปานกลาง' : 'เข้มจัด', nm = { dia: 'น้ำตาลทอง (ไดอะตอม)', grn: 'เขียวสด (สาหร่ายเขียว)', cya: 'เขียวเข้ม/แกมน้ำเงิน (ไซยาโนแบคทีเรีย)', din: 'น้ำตาลแดง/สีชา (ไดโนแฟลเจลเลต)' };
    let name; if (ac > 0.45 && ac > a * 0.8) name = 'ขุ่นเหลืองน้ำตาล (ตะกอนดิน)'; else if (a < 0.15) name = 'ใส (ฟ้าอมเขียวอ่อน)'; else if (tp < 0.5) name = 'เขียวอมน้ำตาล (แพลงก์ตอนผสม) • ' + inten; else name = nm[top] + ' • ' + inten;
    return { rgb: fin, name, intensity: a, clay: ac, top, share: tp };
  }

  // ---------- สภาพอากาศจริง (Open-Meteo) ----------
  const { PROV, provLatLon, wxUrl, wxParse, wxFetch, wxAt, parFromSw, waterTemp } = PART.weather;   // โค้ดอยู่ใน bio-parts/weather.js

  // ---------- ทะเบียนโมดูลของแบบจำลองน้ำ (โครงเปล่า — ยังไม่เปลี่ยนพฤติกรรมใดๆ) ----------
  // ใช้วางแผนแยก step() เป็นโมดูล "ใครโมดูลมัน ทำงานร่วมกัน": แต่ละโมดูลเป็นเจ้าของถัง (state) ของตัวเอง ส่วน "ถังกลาง" ของน้ำ (core) ใช้ร่วมกัน
  // where = ตอนนี้ค่า/สูตรของโมดูลอยู่ตรงไหน • settings = จะเปิดให้ตั้งค่าจากหลังบ้านในอนาคต (ว่าง = ยังฝังในโค้ด)
  // เทสต์ server/bioModulesTest.js เช็คว่าทุกช่องของ newWater() มีเจ้าของ 1 โมดูลพอดี — เพิ่มช่อง state ใหม่ต้องลงทะเบียนที่นี่ด้วย
  const MODULES = [
    { id: 'core', name: 'ถังกลางของน้ำ (ออกซิเจน แอมโมเนีย ไนไตรท์ ไนเตรต ฟอสเฟต ซากอินทรีย์) + ตัวแปรระบบ', pools: ['do', 'tan', 'no2', 'no3', 'po4', 'det', 'rs', 'lastPH', 'tAcc'], where: 'bio.js step()', settings: [] },
    { id: 'phyto', name: 'แพลงก์ตอนพืช 4 กลุ่ม (ไดอะตอม เขียว ไซยาโน ไดโนฯ)', pools: ['phy'], where: 'bio-mods/phyto.js', settings: [] },
    { id: 'zoo', name: 'แพลงก์ตอนสัตว์ (โคพีพอด โรติเฟอร์)', pools: ['zoo'], where: 'bio-mods/zoo.js', settings: [] },
    { id: 'floc', name: 'แบคทีเรียฟล็อกในน้ำ', pools: ['bw'], where: 'bio-mods/floc.js', settings: [] },
    { id: 'nitrify', name: 'ไนตริไฟเออร์ (AOB, NOB)', pools: ['aob', 'nob'], where: 'bio-mods/nitrify.js', settings: [] },
    { id: 'vibrio', name: 'วิบริโอ/เชื้อก่อโรคและเชื้อแย่งที่', pools: ['vib', 'ems'], where: 'bio-mods/vibrio.js', settings: [] },
    { id: 'benthos', name: 'สัตว์หน้าดิน (หนอนทะเล หอย หนอนแดง) และตัวอ่อน', pools: ['ben', 'larv'], where: 'bio-mods/benthos.js', settings: [] },
    { id: 'sediment', name: 'ตะกอนก้นบ่อ + แบคทีเรียก้นบ่อ + ดีไนตริฟิเคชัน', pools: ['bot'], where: 'bio-mods/sediment.js (ตะกอน+แบคทีเรียก้นบ่อ) + bio-mods/denitrify.js (ดีไนตริฟิเคชัน)', settings: [] },
    { id: 'additives', name: 'วัสดุจากถังผสม (ยูเรีย น้ำตาล กรดมะนาว)', pools: ['urea', 'sug', 'cit'], where: 'bio-mods/additives.js', settings: [] },
    { id: 'chemicals', name: 'สารเคมีฆ่าเชื้อ/คุมแพลงก์ตอน + โครเมียม + ความจำปูนช็อก', pools: ['chem', 'chemMem', 'cr'], where: 'bio-mods/chemicals.js', settings: [] },
    { id: 'optics', name: 'ความขุ่นและสีน้ำเทียม (แสงใต้น้ำ)', pools: ['turb', 'dye'], where: 'bio-mods/optics.js', settings: [] }
  ];
  const Bio = { MODULES, brucite, bruciteKsp, CHEMX, chemTox, chemStep, waterColor, DOsat, nh3Frac, PHY, ZOO, newWater, setSecchi, clone, mix, step, view, PROV, provLatLon, wxUrl, wxParse, wxFetch, wxAt, parFromSw, waterTemp, mulberry32, bacEnv, phyFpH, phyFT, salWin };
  if (typeof module !== 'undefined' && module.exports) module.exports = Bio; else root.Bio = Bio;
})(typeof window !== 'undefined' ? window : globalThis);
