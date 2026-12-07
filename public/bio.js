// แกนจำลองชีวภาพของบ่อกุ้ง (AquaConnect /sim) — อากาศจริง, ออกซิเจน (DO), แพลงก์ตอน, แบคทีเรีย, สัตว์หน้าดิน, ไนโตรเจน
// เขียนเป็นฟังก์ชันล้วน (ไม่แตะหน้าเว็บ) เพื่อเทสต์ด้วย node ได้: node server/bioTest.js
// ค่าคงที่ส่วนใหญ่เป็น "ค่าประมาณจากเอกสารทั่วไป" — ปรับด้วยข้อมูลจริงทีหลังได้ (ดู CLAUDE.md หัวข้อระบบชีวภาพ)
// หน่วยภายใน: ความเข้มข้นในน้ำ มก./ล. (มก.C/ล. สำหรับสิ่งมีชีวิต) • ก้นบ่อ ก.C/ตร.ม. • สัตว์หน้าดิน ตัว/ตร.ม. • เวลา: ชั่วโมงในฟังก์ชัน step
(function (root) {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const q10 = (T, T0, q) => Math.pow(q || 2, (T - T0) / 10);
  const O2C = 2.67;   // มก.O₂ ต่อ มก.C ที่ถูกออกซิไดซ์/สร้างขึ้น (32/12)

  // ---------- ตัวช่วยฟิสิกส์/เคมี ----------
  function DOsat(T, S) {   // ออกซิเจนอิ่มตัว มก./ล. (APHA 1992 / Weiss 1970) T °C, S ppt (คลอรินิตี้ ≈ S/1.80655)
    const Tk = T + 273.15, Cl = S / 1.80655;
    let ln = -139.34411 + 1.575701e5 / Tk - 6.642308e7 / (Tk * Tk) + 1.2438e10 / (Tk * Tk * Tk) - 8.621949e11 / (Tk * Tk * Tk * Tk);
    ln -= Cl * (3.1929e-2 - 19.428 / Tk + 3.8673e3 / (Tk * Tk));
    return Math.exp(ln);
  }
  const nh3Frac = (pH, T) => 1 / (1 + Math.pow(10, 0.09018 + 2729.92 / (T + 273.15) - pH));   // สัดส่วน NH₃ (ไม่แตกตัว) ใน TAN

  // ---------- กลุ่มแพลงก์ตอนพืช ----------
  // mu = อัตราโตสูงสุด /ชม. ที่อุณหภูมิเหมาะสม • Ik = แสงที่โตครึ่งหนึ่ง (µmol/ตร.ม./วินาที) • pHo = pH เหมาะสม, sl/sh = ความกว้างด้านต่ำ/สูง
  // pgC = มวลคาร์บอนต่อเซลล์ (พิโคกรัม) แปลงเป็นเซลล์/มล. • v = ความเร็วจม ม./ชม. • fix = สัดส่วนที่ตรึงไนโตรเจนเองได้ (ไซยาโนแบคทีเรีย)
  const PHY = {
    dia: { name: 'ไดอะตอม', mu: 0.110, Ik: 100, Topt: 28, Tw: 9, pHo: 8.2, sl: 0.9, sh: 0.9, pgC: 100, v: 0.008, fix: 0 },
    grn: { name: 'สาหร่ายเขียว', mu: 0.105, Ik: 160, Topt: 30, Tw: 9, pHo: 7.65, sl: 0.7, sh: 0.9, pgC: 40, v: 0.003, fix: 0 },   // ชอบ pH 7.5–7.8
    cya: { name: 'ไซยาโนแบคทีเรีย', mu: 0.085, Ik: 100, Topt: 32, Tw: 8, pHo: 9.0, sl: 0.7, sh: 1.5, pgC: 10, v: 0, fix: 0.35 },   // ไม่ชอบ pH ต่ำ
    din: { name: 'ไดโนแฟลเจลเลต', mu: 0.050, Ik: 80, Topt: 28, Tw: 7, pHo: 8.0, sl: 0.7, sh: 0.7, pgC: 1000, v: 0, fix: 0 }
  };
  const ZOO = {
    cop: { name: 'โคพีพอด', Imax: 0.022, K: 0.35, salLo: 3, salHi: 45, salOpt: [8, 30] },   // ชอบน้ำกร่อย-เค็ม
    rot: { name: 'โรติเฟอร์', Imax: 0.060, K: 0.25, salLo: 0, salHi: 25, salOpt: [0, 8] }     // ชอบน้ำจืด-กร่อยอ่อน
  };
  const phyFpH = (g, pH) => Math.exp(-0.5 * Math.pow((pH - g.pHo) / (pH < g.pHo ? g.sl : g.sh), 2));
  const phyFT = (g, T) => Math.exp(-Math.pow((T - g.Topt) / g.Tw, 2));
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
  // ---------- ตะกอนแมกนีเซียมไฮดรอกไซด์ (brucite): Mg(OH)₂ ตกตะกอนเมื่อ pH สูงมาก (เช่นใส่ปูนไฮเดรตเกิน) ----------
  // Ksp ที่ใช้ = ค่าเทอร์โมไดนามิก 5.6×10⁻¹² × ตัวคูณผลของประจุไอออนในน้ำเค็ม (ปรับให้น้ำทะเล 35 ppt เริ่มตกตะกอนที่ pH ~10 ซึ่งตรงกับที่ใช้ปูน/ด่างตกตะกอน Mg จากน้ำทะเล pH 9.5–10.5) — ค่าประมาณ ไม่ใช่ค่าที่วัดจริง
  function bruciteKsp(sal) { return 5.6e-12 * Math.exp(4.55 * Math.min(sal, 45) / 35); }
  function brucite(mg, A, Ct, sal, phFn) {   // คืน x (โมล/ล.) ของ Mg ที่ต้องตกตะกอนเพื่อให้สมดุล (ตกตะกอนกิน OH⁻ 2 ตัว → ด่างลด 2x)
    const Kw = 1.4e-14, Ksp = bruciteKsp(sal), f = (x) => { const pH = phFn(A - 2 * x, Ct, sal), OH = Kw / Math.pow(10, -pH); return (mg - x) * OH * OH - Ksp; };
    if (!(mg > 0) || f(0) <= 0) return 0; let lo = 0, hi = mg * 0.999; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; } return lo;
  }
  // ---------- สารเคมีฆ่าเชื้อ/คุมแพลงก์ตอน (กฎสารเคมี: ฆ่าเชื้อ + จัดการปริมาณแพลงก์ตอน) ----------
  // ความเข้มข้นเป็น มก./ล. ของ "สารออกฤทธิ์" (cl = คลอรีนอิสระ Cl₂, mn = KMnO₄, io = ไอโอดีนอิสระ, bk = BKC, hp = H₂O₂)
  // ค่าทั้งหมดเป็นค่าประมาณจากเอกสารการใช้ในบ่อกุ้ง/ฟาร์มเพาะเลี้ยง ไม่ใช่ตารางผลิตภัณฑ์จริง — act = สัดส่วนสารออกฤทธิ์ในผลิตภัณฑ์ทั่วไป
  // lc = ความเข้มข้นที่กุ้งเริ่มตายราวครึ่งใน ~4 วัน (LC50-96h) • dem = มก.สารเคมีที่ใช้ต่อ มก.สารที่ถูกออกซิไดซ์ • kb = สลายตัวเองต่อชม. (แสง/อุณหภูมิ) • ks = อัตราทำปฏิกิริยากับสารในน้ำ (ต่อชม. ต่อ มก./ล.)
  // k = อัตราฆ่า (ต่อชม. ต่อ มก./ล.) ของแต่ละกลุ่ม: bw แบคทีเรียฟล็อก • nit ไนตริไฟเออร์ • vib วิบริโอ/เชื้อก่อโรค • dia/grn/cya/din แพลงก์ตอนพืช • cop/rot แพลงก์ตอนสัตว์ • larv ตัวอ่อนสัตว์หน้าดิน
  const CHEMX = {
    cl: { name: 'คลอรีน (แคลเซียมไฮโปคลอไรต์ 65%)', act: 0.65, lc: 0.15, o2: 0, dem: { tan: 7.6, no2: 5.0, det: 2.5 }, kb: 0.06, ks: { tan: 0.45, no2: 0.45, det: 0.12 },
      k: { bw: 1.5, nit: 2.0, vib: 2.0, dia: 0.5, grn: 0.5, cya: 0.5, din: 0.6, cop: 1.0, rot: 1.0, larv: 0.8 } },
    mn: { name: 'ด่างทับทิม (โพแทสเซียมเปอร์แมงกาเนต)', act: 1.0, lc: 2.5, o2: 0, dem: { tan: 0, no2: 3.4, det: 2.0 }, kb: 0.04, ks: { no2: 0.15, det: 0.04 },
      k: { bw: 0.05, nit: 0.08, vib: 0.1, dia: 0.1, grn: 0.1, cya: 0.12, din: 0.14, cop: 0.15, rot: 0.15, larv: 0.1 } },
    io: { name: 'ไอโอดีน (โพวิโดนไอโอดีน PVP-I 10% = ไอโอดีนอิสระ ~1%)', act: 0.01, lc: 8, o2: 0, dem: { tan: 0, no2: 0, det: 1.0 }, kb: 0.05, ks: { det: 0.05 },
      k: { bw: 1.0, nit: 0.6, vib: 1.5, dia: 0.012, grn: 0.012, cya: 0.015, din: 0.02, cop: 0.04, rot: 0.04, larv: 0.04 } },
    bk: { name: 'BKC (เบนซาลโคเนียมคลอไรด์ 50%)', act: 0.5, lc: 2.0, o2: 0, dem: { tan: 0, no2: 0, det: 0 }, kb: 0.006, ks: { det: 0.002 },
      k: { bw: 2.0, nit: 2.5, vib: 3.0, dia: 0.8, grn: 0.5, cya: 1.2, din: 1.5, cop: 1.5, rot: 1.5, larv: 1.0 } },
    hp: { name: 'ไฮโดรเจนเปอร์ออกไซด์ (H₂O₂ 35%)', act: 0.35, lc: 30, o2: 0.47, dem: { tan: 0, no2: 2.4, det: 5.3 }, kb: 0.10, ks: { no2: 0.05, det: 0.05 },
      k: { bw: 0.02, nit: 0.02, vib: 0.06, dia: 0.008, grn: 0.006, cya: 0.12, din: 0.05, cop: 0.01, rot: 0.01, larv: 0.01 } }
  };
  function chemStep(s, c, dtSec) {   // ฆ่าเชื้อ/แพลงก์ตอน + ออกซิไดซ์สารในน้ำ + สลายตัว (เรียกก่อนรอบคำนวณหลักของ step)
    if (!s.chem) s.chem = { cl: 0, mn: 0, io: 0, bk: 0, hp: 0 }; const ch = s.chem; let any = false;
    for (const id in CHEMX) { if (!(ch[id] > 1e-9)) ch[id] = 0; else any = true; } if (!any || !(dtSec > 0)) return;
    const n = clamp(Math.ceil(dtSec / 600), 1, 36), h = dtSec / 3600 / n, T = c.T == null ? 28 : c.T, fT = q10(T, 25, 2), sal = c.sal || 0;
    for (let it = 0; it < n; it++) {
      const kill = { bw: 0, nit: 0, vib: 0, dia: 0, grn: 0, cya: 0, din: 0, cop: 0, rot: 0, larv: 0 };
      for (const id in CHEMX) { const cc = ch[id]; if (!(cc > 0)) continue; const X = CHEMX[id], eff = id === 'bk' ? 1 / (1 + 0.015 * s.turb + 0.05 * s.det) : 1; for (const g in kill) kill[g] += cc * eff * X.k[g]; }
      let dead = 0, b0;   // ชีวมวลที่ตาย กลายเป็นซากอินทรีย์ (ย่อยแล้วใช้ออกซิเจน/ปล่อยแอมโมเนียตามปกติของแบบจำลอง)
      for (const g of ['dia', 'grn', 'cya', 'din']) { b0 = s.phy[g]; s.phy[g] = Math.max(1e-6, b0 * Math.exp(-kill[g] * h)); dead += b0 - s.phy[g]; }
      for (const g of ['cop', 'rot']) { b0 = s.zoo[g]; s.zoo[g] = Math.max(1e-6, b0 * Math.exp(-kill[g] * h)); dead += b0 - s.zoo[g]; }
      b0 = s.bw; s.bw = Math.max(1e-4, b0 * Math.exp(-kill.bw * h)); dead += b0 - s.bw;
      s.aob = Math.max(1e-5, s.aob * Math.exp(-kill.nit * h)); s.nob = Math.max(1e-5, s.nob * Math.exp(-kill.nit * h));
      s.vib *= Math.exp(-kill.vib * h); s.ems *= Math.exp(-kill.vib * h);
      if (s.larv) { s.larv.poly *= Math.exp(-kill.larv * h); s.larv.mol *= Math.exp(-kill.larv * h); }
      s.det += dead;
      for (const id in CHEMX) {   // สลายตัว + ทำปฏิกิริยากับแอมโมเนีย/ไนไตรท์/อินทรีย์ในน้ำ (ออกซิไดซ์สารเหล่านั้นออกไป)
        const c0 = ch[id]; if (!(c0 > 0)) continue; const X = CHEMX[id], S = { tan: s.tan, no2: s.no2, det: s.det }, w = {}; let lam = X.kb * fT;
        for (const sub in X.ks) { w[sub] = X.ks[sub] * S[sub]; lam += w[sub]; }
        const c1 = c0 * Math.exp(-lam * h), used = c0 - c1; ch[id] = c1 < 1e-9 ? 0 : c1;
        for (const sub in w) { const dm = X.dem[sub]; if (!(dm > 0)) continue; const rem = Math.min(S[sub], used * (w[sub] / lam) / dm); if (sub === 'tan') s.tan -= rem; else if (sub === 'no2') { s.no2 -= rem; s.no3 += rem; } else s.det -= rem; }
        if (X.o2 > 0) s.do = Math.min(s.do + used * X.o2, DOsat(T, sal) * 1.5);   // H₂O₂ สลายให้ออกซิเจน
      }
    }
  }
  // ดัชนีความเป็นพิษต่อกุ้ง = Σ ความเข้มข้น ÷ LC50-96h (1.0 = กุ้งเริ่มตายราวครึ่งใน ~4 วัน)
  const CR_LC = 20;   // มก./ล. โครเมียม(VI) ที่กุ้งเริ่มตายราวครึ่งใน ~4 วัน — ค่าประมาณของ Claude (ยังไม่มีข้อมูลจริงของกุ้งขาวที่ใช้ยืนยัน) ใช้กับโลหะหนักจากปูนซีเมนต์
  function chemTox(s) { let t = (s.cr || 0) / CR_LC; if (s.chem) for (const id in CHEMX) t += (s.chem[id] || 0) / CHEMX[id].lc; return t; }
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
  const bacEnv = (T, DO, pH, sal) => q10(T, 28, 2) * (DO / (0.5 + DO)) * (1 / (1 + Math.exp(-(pH - 6.0) * 2))) * (1 / (1 + Math.exp((pH - 9.8) * 2))) * (sal > 45 ? 0.3 : 1);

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
      // ----- แพลงก์ตอนสัตว์: อัตรากินต่อหน่วยอาหาร (แพลงก์ตอนพืช + แบคทีเรียฟล็อก + ซากอินทรีย์) -----
      const zo = {}; let grazeBw = 0, grazeDet = 0;
      for (const k in ZOO) { const zp = ZOO[k], sf = salWin(sal, zp.salLo, zp.salHi, zp.salOpt), detPref = k === 'rot' ? 0.3 : 0.1, food = Pt + 0.5 * s.bw + detPref * s.det, per = zp.Imax * fT2 * sf / (zp.K + food), Z = s.zoo[k];
        zo[k] = { sf, per, food, ing: per * food, ingA: per * (food - (k === 'cop' ? 0.8 * s.phy.cya : 0)), detPref }; grazeBw += Z * per * 0.5 * s.bw; grazeDet += Z * per * detPref * s.det; }
      // ----- แพลงก์ตอนพืช -----
      const dPhy = {}; let botIn = 0;
      for (const k in PHY) {
        const g = PHY[k], P = s.phy[k], fpH = phyFpH(g, pH), fN = g.fix ? Math.max(fNraw, g.fix) : fNraw, fL = Iavg / (g.Ik + Iavg);
        const gross = g.mu * phyFT(g, T) * fL * Math.min(fN, fP) * fpH, resp = 0.004 * fT2, mort = 0.0025 + 0.0012 * Pt + 0.03 * Math.pow(1 - fpH, 2) * (fpH < 0.4 ? 1 : 0.2), sink = g.v / z;   // + ตายเพิ่มตามความหนาแน่น (แย่งแสง/ไวรัส/ถูกกิน) กันบานเกินจริง
        let graz = 0; for (const zk in ZOO) graz += s.zoo[zk] * zo[zk].per * (zk === 'cop' && k === 'cya' ? 0.2 : 1);
        dPhy[k] = P * (gross - resp - mort - sink - graz); lim.w += P; lim.L += P * fL; lim.N += P * fN; lim.P += P * fP; lim.pH += P * fpH; lim.T += P * phyFT(g, T); lim.net += dPhy[k]; lim.graz += P * graz; lim.mort += P * (mort + sink); photoL += gross * P * O2C; respL += resp * P * O2C; rPhy += resp * P * O2C; botIn += sink * P * z; F('phyDet', mort * P); F('phyResp', resp * P); F('phySink', sink * P);
        const upN = gross * P / 5.7 * (1 - g.fix * (1 - fN)), frT = s.tan / Math.max(1e-9, din), no3Share = s.no3 / Math.max(1e-9, s.no3 + s.no2);
        F('upTan', upN * frT); F('upNo3', upN * (1 - frT)); F('nFix', gross * P / 5.7 - upN); nFixT += (gross * P / 5.7 - upN) * h; dTan += -upN * frT + resp * P / 5.7 + (mort + sink) * P * (1 / 5.7 - 1 / 8); dNo3 += -upN * (1 - frT) * no3Share; dNo2 += -upN * (1 - frT) * (1 - no3Share); dPo4 += (resp * P - gross * P) / 41;
        dDet += mort * P; dAlk += (upN * (1 - frT) - upN * frT) / 14;   // ดูดไนเตรตเพิ่มด่าง • ดูดแอมโมเนียลดด่าง
      }
      // ----- แพลงก์ตอนสัตว์: โต/ตาย -----
      const dZoo = {};
      for (const k in ZOO) { const Zc = s.zoo[k], z0 = zo[k], mort = 0.004 + (s.do < 1.5 ? 0.1 * (1.5 - s.do) / 1.5 : 0) + 0.02 * (1 - z0.sf);
        dZoo[k] = Zc * (0.3 * z0.ingA - 0.005 * fT2 - mort); dDet += Zc * (0.35 * z0.ingA + mort); respL += Zc * (0.005 * fT2 + 0.35 * z0.ingA) * O2C; rZoo += Zc * (0.005 * fT2 + 0.35 * z0.ingA) * O2C;
        // ไนโตรเจน: ที่กินเข้า (แพลงก์ตอนพืช/5.7 + แบคทีเรีย/5 + ซาก/8) − ที่เข้าเนื้อโต − ที่ออกเป็นขี้ (ซาก/8) = ขับเป็นแอมโมเนีย (ปิดบัญชีพอดี)
        F('graze', Zc * z0.ingA); F('zooResp', Zc * (0.005 * fT2 + 0.35 * z0.ingA)); F('zooDet', Zc * (0.35 * z0.ingA + mort)); { let ingN = 0; for (const pk in PHY) ingN += s.phy[pk] * (k === 'cop' && pk === 'cya' ? 0.2 : 1) / 5.7; ingN = Zc * z0.per * (ingN + 0.5 * s.bw / 5 + z0.detPref * s.det / 8); dTan += ingN - dZoo[k] / 5.7 - Zc * (0.35 * z0.ingA + mort) / 8; } }   // กิน 100% = โต 30% + ขี้ 35% + หายใจ 35% (คาร์บอนครบ)
      dDet -= grazeDet;
      // ----- แบคทีเรียแบบฟล็อกในน้ำ (3 ส่วน: ที่อยู่อาศัย = พื้นผิวฟล็อก/ซากอินทรีย์/แพลงก์ตอน • อาหาร = ซากอินทรีย์ • สภาพแวดล้อม = อุณหภูมิ pH ออกซิเจน ความเค็ม) -----
      const boost = 1 + 1.5 * (c.bacillus || 0) / ((c.bacillus || 0) + 2e5), envW = bacEnv(T, s.do, pH, sal), hab = 0.5 + 3 * s.det + 1.5 * Pt + 0.03 * s.turb;
      let dBw, dAob, dNob;
      { const S = s.det, mu0 = 0.30 * S / (2 + S) * envW * Math.max(0, 1 - s.bw / hab); let q = mu0 * s.bw / 0.35 * boost, mu = mu0 * s.bw; const sc = q * h > 0 ? Math.min(1, 0.5 * (s.det + 1e-9) / (q * h)) : 1; q *= sc; mu *= sc;
        dBw = mu - 0.01 * s.bw - grazeBw; F('bacEat', q); F('bacResp', q - mu + 0.006 * s.bw); dDet += -q + 0.004 * s.bw; respL += (q - mu + 0.006 * s.bw) * O2C; rBw += (q - mu + 0.006 * s.bw) * O2C; dTan += q / 8 - mu / 5 + s.bw * (0.01 / 5 - 0.004 / 8); dPo4 += q / 100 - mu / 40; }
      // ----- วัสดุที่ใส่ลงบ่อจากถังผสม: ยูเรีย (ย่อยเป็นแอมโมเนียด้วยแบคทีเรีย ได้ด่าง+CO₂) • น้ำตาล/กากน้ำตาล (แบคทีเรียกินเร็ว ใช้ O₂ ดูดแอมโมเนียไปสร้างเซลล์ = ฟล็อก) • กรดมะนาว (ลดด่างทันที แล้วจุลินทรีย์ย่อยคืนด่างเป็นวัน) -----
      let extraO2 = 0, extraCt = 0;
      if (s.urea > 1e-7) { const rr = Math.min(s.urea / h * 0.5, s.urea * (0.05 * envW * (s.bw / (s.bw + 0.2)) + 0.004)); s.urea -= rr * h; dTan += rr; dAlk += rr / 14; extraCt += rr / 28000; }   // 1 โมลยูเรีย → 2 NH₄⁺ + CO₃²⁻ (ด่าง +1 eq ต่อ N, Ct +0.5 โมลต่อ N)
      if (s.sug > 1e-7) { let qs = 0.25 * s.sug / (1 + s.sug) * envW * (s.bw + 0.05) * boost; const availN = s.tan + s.no3, qMax = availN / 0.08 / Math.max(h, 1e-6) * 0.5; qs = Math.min(qs, qMax, s.sug / Math.max(h, 1e-6) * 0.5);
        s.sug -= qs * h; const gainS = 0.4 * qs * Math.max(0, 1 - s.bw / 20); dBw += gainS; respL += (qs - gainS) * O2C; rBw += (qs - gainS) * O2C; const up = gainS / 5, fromTan = Math.min(up, s.tan / Math.max(h, 1e-6) * 0.5); dTan -= fromTan; dNo3 -= Math.min(up - fromTan, s.no3 / Math.max(h, 1e-6) * 0.5); }   // ผลผลิตเชื้อ 0.4, C:N เซลล์ 5 → ดึงไนโตรเจน 0.08 ต่อคาร์บอนที่กิน
      if (s.cit > 1e-10) { const rc = Math.min(s.cit / Math.max(h, 1e-6) * 0.5, s.cit * 0.015 * envW * (s.bw / (s.bw + 0.3))); s.cit -= rc * h; dAlk += 3000 * rc; extraCt += 6 * rc; extraO2 += rc * 144000; }   // C₆H₈O₇ + 4.5 O₂ → 6 CO₂: คืนด่าง 3 eq/โมล
      // ----- แบคทีเรียก้นบ่อ (ไบโอฟิล์มบนพื้น) ย่อยตะกอนอินทรีย์ที่สะสม — หน่วย ก.C/ตร.ม. -----
      let dBot = 0, dBb = 0, botResp = 0, botTan = 0;
      { const S = s.bot.org, habB = 1 + 0.06 * (c.mud == null ? 15 : c.mud), mu = 0.012 * S / (8 + S) * envW * Math.max(0, 1 - s.bot.bb / habB); const qRaw = (mu * s.bot.bb) / 0.35 * boost + 0.0006 * S * envW * fT2, q = Math.min(qRaw, S / Math.max(h, 1e-6) * 0.5), gB = mu * s.bot.bb * (qRaw > 0 ? q / qRaw : 1);   // ถ้าอาหารไม่พอ (q ถูกจำกัด) เชื้อโตลดตามส่วน — คาร์บอนไม่เกิดขึ้นเอง
        dBb = gB - 0.008 * s.bot.bb; dBot += -q + 0.008 * s.bot.bb; F('botEat', q / z); F('botResp', (q - gB) / z); botResp = (q - gB) * O2C; botTan = q / 8 - gB / 5 + 0.008 * s.bot.bb * (1 / 5 - 1 / 8); }
      // ----- ไนตริฟิเคชัน (แอมโมเนีย→ไนไตรท์→ไนเตรต) ต้องออกซิเจน กินด่าง เริ่มจากเชื้อน้อยแล้วค่อยๆ เพิ่ม (ใช้เวลาเป็นวัน) -----
      const envN = q10(T, 28, 2.2) * (s.do / (1.0 + s.do)) * (1 / (1 + Math.exp(-(pH - 6.8) * 2.5))) * (1 / (1 + Math.exp((pH - 9.4) * 2))) * (sal > 35 ? 0.5 : 1), habN = 0.05 + 0.15 * s.det + 0.1 * Pt + 0.1 / z;
      const crowd = Math.max(0, 1 - (s.aob + s.nob) / (2 * habN)), muA = 0.035 * envN * s.tan / (0.5 + s.tan) * crowd, muN = 0.035 * envN * s.no2 / (0.15 + s.no2) * crowd;
      const oxA = muA * s.aob / 0.10, oxN = muN * s.nob / 0.05;   // มก.N/ล./ชม. (ผลผลิตเชื้อ AOB 0.10, NOB 0.05 มก.C/มก.N)
      dTan -= oxA; dNo2 += oxA - oxN; dNo3 += oxN; dAlk -= 2 * oxA / 14; dAob = muA * s.aob - 0.003 * s.aob; dNob = muN * s.nob - 0.003 * s.nob;
      F('nit1', oxA); F('nit2', oxN); const nitO2 = 3.43 * oxA + 1.14 * oxN, nitG = muA * s.aob + muN * s.nob; dTan -= nitG / 5; extraCt -= nitG / 12000; dDet += 0.003 * (s.aob + s.nob); dTan += 0.003 * (s.aob + s.nob) * (1 / 5 - 1 / 8);   // เชื้อไนตริไฟเออร์สร้างเซลล์: ดูด CO₂ (คาร์บอน) + แอมโมเนีย (N) ; ตายแล้วเป็นซากอินทรีย์
      // ----- ดีไนตริฟิเคชัน (ก้นบ่อขาดออกซิเจน): แบคทีเรียใช้ไนเตรต/ไนไตรท์แทนออกซิเจนย่อยตะกอนอินทรีย์ → N₂ ออกสู่อากาศ (ทางออกของไนโตรเจน) • ใช้คาร์บอนตะกอน 1.07 มก.C ต่อ มก.N • คืนด่าง 1 eq/N
      // ค่าคงที่ (0.004/ชม. ที่ 28°C, ต้องมีตะกอนอินทรีย์ ≥ ~3 ก.C/ตร.ม., DO <3) เป็นค่าประมาณของ Claude — ไม่มีข้อมูลอ้างอิงจริง
      let denN = 0;
      { const anox = clamp(1 - s.do / 3, 0, 1), cAvail = s.bot.org / (s.bot.org + 3), nOx = s.no3 + s.no2; denN = Math.min(nOx / Math.max(h, 1e-6) * 0.5, 0.004 * fT2 * anox * cAvail * nOx, s.bot.org / z / 1.07 / Math.max(h, 1e-6) * 0.3);
        const dn3 = denN * (s.no3 / Math.max(1e-12, nOx)); dNo3 -= dn3; dNo2 -= denN - dn3; const cUse = denN * 1.07; dBot -= cUse * z; dTan += cUse / 8; dAlk += denN / 14; extraCt += cUse / 12000; F('denit', denN); nOutT += denN * h; }
      // ----- วิบริโอ (ต้องมีความเค็ม ชอบอุ่น กินซากอินทรีย์ ถูกบาซิลลัสแย่งที่) -----
      { const fS = clamp((sal - 2) / 10, 0, 1), fTv = Math.exp(-Math.pow((T - 33) / 6, 2)), K = 2e5 / (1 + (c.bacillus || 0) / 5e5), mu = 0.35 * fTv * fS * s.det / (0.5 + s.det) * (s.do > 1 ? 1 : 1.3);
        s.vib = Math.max(0, s.vib + s.vib * (mu * Math.max(0, 1 - s.vib / K) - 0.12 * (1 - 0.7 * fS)) * h); s.ems = Math.max(0, s.ems + s.ems * (0.2 * fS * fTv * Math.max(0, 1 - s.vib / K) - 0.18) * h); }
      // ----- สัตว์หน้าดิน (ต่อ ตร.ม.) -----
      let benResp = 0, benTan = 0, benFeed = 0, benGC = 0;
      { const food = s.bot.org + 0.45 * (c.floorOrgGm2 || 0), lowDO = s.do < 2 ? clamp((2 - s.do) / 2, 0, 1) : 0, hr = c.hour == null ? 12 : c.hour, night = hr >= 18 || hr < 6 ? 1 : 0.2;
        const spec = {
          poly: { mgC: 5, r: 0.0050, K: 3000, d: 0.0015, fs: salWin(sal, 5, 45, [12, 32]), fpH: 1 / (1 + Math.exp((pH - 9.3) * 3)) },
          mol: { mgC: 8, r: 0.0020, K: 1500, d: 0.0015, fs: salWin(sal, 8, 45, [15, 32]), fpH: 1 / (1 + Math.exp((pH - 9.2) * 3)) },
          chi: { mgC: 1.2, r: 0.0060, K: 8000, d: 0.0015, fs: sal < 8 ? 1 : clamp(1 - (sal - 8) / 8, 0.02, 1), fpH: 1 / (1 + Math.exp((pH - 9.3) * 3)) }
        };
        for (const k in spec) { const sp = spec[k], N = s.ben[k], Kf = sp.K * food / (food + 10), fenv = sp.fs * sp.fpH * (1 - lowDO);
          const dN = N * (sp.r * fenv * Math.max(0, 1 - N / Math.max(1, Kf)) - sp.d - 0.05 * lowDO - 0.02 * (1 - sp.fs) - 0.05 * (1 - sp.fpH)); s.ben[k] = Math.max(0, N + dN * h); benGC += (s.ben[k] - N) / h * sp.mgC / 1000;
          benResp += s.ben[k] * sp.mgC * 0.002 * O2C / 1000; const ing = s.ben[k] * sp.mgC * 0.01 / 1000; benFeed += ing; }
        // หนอนแดง/แมลง: แม่แมลงมาวางไข่เอง (สุ่ม) — เฉพาะน้ำจืด-กร่อยอ่อน, pH ไม่สูงเกิน, ไม่มีปูนช็อก/สารเคมีตกค้าง, ออกซิเจนพอ, ช่วงเย็น-กลางคืน, เครื่องตีน้ำรบกวน
        const lay = (sal < 8 ? 1 : clamp(1 - (sal - 8) / 8, 0, 1)) * (1 / (1 + Math.exp((pH - 9.3) * 3))) * (1 - clamp(s.chemMem, 0, 1)) * (s.do > 3 ? 1 : 0.2) * night * (c.aerKw > 0 ? 0.4 : 1) * clamp(food / (food + 5), 0, 1);
        s.rs = (Math.imul(s.rs, 1664525) + 1013904223) >>> 0; const u = s.rs / 4294967296;
        if (u < lay * 0.35 * h) { s.rs = (Math.imul(s.rs, 1664525) + 1013904223) >>> 0; const add = 5 + 40 * (s.rs / 4294967296); s.ben.chi += add; cExtT += add * 1.2 / 1000 / z; } }   // แมลงวางไข่ = คาร์บอนเข้าจากภายนอก (บันทึกเป็นทางเข้า)
      // ----- ซากอินทรีย์ตกตะกอนลงก้นบ่อ + สารเคมี/ปูนช็อกจำ 3 วัน + ตะกอนดินขุ่นตกตะกอน -----
      benTan = benResp / O2C / 8 + benGC * (1 / 8 - 1 / 5);
      F('benResp', benResp / O2C / z); const ks = 0.012; F('settle', s.det * ks); dDet -= s.det * ks; dBot += s.det * ks * z + botIn - benResp / O2C - benGC;   // สัตว์หน้าดินกินตะกอน = หายใจ + โตเป็นชีวมวล (ตายคืนตะกอน)
      s.chemMem = Math.min(1, Math.max(0, s.chemMem - h / 72) + ((c.chemShock || pH > 10) ? 1 : 0) * Math.min(1, h)); s.turb *= Math.exp(-h / 72);
      if (s.cr > 0) s.cr *= Math.exp(-h * 0.693 / (10 * 24));   // Cr(VI) ถูกรีดิวซ์โดยสารอินทรีย์/เหล็ก + ดูดซับตะกอน ครึ่งชีวิต ~10 วัน (ค่าประมาณ)
      if (s.dye > 0) { let chemSum = 0; if (s.chem) for (const id in s.chem) chemSum += (s.chem[id] || 0) > 1e-4 ? 1 : 0; const fast = 1 + 1.5 * s.chemMem + 0.5 * Math.min(2, chemSum) + 2 * s.turb / (s.turb + 40); s.dye *= Math.exp(-h * 0.693 / (3.5 * 24) * fast); }   // สีน้ำเทียมอยู่ได้ราว 1 สัปดาห์แล้วค่อยๆ จาง (ครึ่งชีวิต ~3.5 วัน — เจ้าของยืนยัน 2026-12-06); จางเร็วขึ้นเมื่อมีปูน/สารเคมี (chemMem, chem) หรือตะกอนขุ่นมาก; ถ่ายน้ำเจือจางผ่าน mix()
      s.bot.org = Math.max(0, s.bot.org + dBot * h); s.bot.bb = Math.max(0.01, s.bot.bb + dBb * h);
      // ----- ออกซิเจน: สังเคราะห์แสง − หายใจ − ย่อยสลาย + แลกเปลี่ยนกับอากาศ + เครื่องตีน้ำ -----
      // การรับออกซิเจนผิวน้ำเพิ่มตามลม (Cole & Buchak: kL = 0.728·√U − 0.317·U + 0.0372·U² ม./วัน, U = ม./วิ) ไม่ต่ำกว่าฐาน 0.72 ม./วัน (0.03 ม./ชม.) เดิม — ลมแรง (>5 ม./วิ) เติมออกซิเจนได้มากขึ้นชัดเจน
      const Uw = c.wind || 0, kLh = Math.max(0.03, (0.728 * Math.sqrt(Uw) - 0.317 * Uw + 0.0372 * Uw * Uw) / 24);
      // ตะกอนฟุ้งจากคลื่น: ความสูงคลื่น Hs ≈ 0.012·U, คลื่นสั้น T ≈ 1.5 วิ (ความยาวคลื่น ~3.5 ม.) → ความเร็ววงโคจรที่พื้น ub = π·Hs/(T·sinh(k·z)) ; เลนละเอียดเริ่มฟุ้งเมื่อ ub > ~0.03 ม./วิ (ค่าเดียวกับ ORG_UC) → ความขุ่น turb เพิ่ม ∝ (ub/0.03 − 1) ; บ่อตื้นฟุ้งง่ายกว่า
      if (Uw > 0) { const Hs = 0.012 * Uw, ub = Math.PI * Hs / (1.5 * Math.sinh(Math.min(8, 1.8 * z))), ex = ub / 0.03 - 1; if (ex > 0) s.turb = Math.min(250, s.turb + 3 * ex * h * (c.mud == null ? 0.6 : Math.min(1, 0.2 + c.mud / 40))); }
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
  const PROV = [['กรุงเทพมหานคร', 13.75, 100.50], ['กระบี่', 8.09, 98.91], ['กาญจนบุรี', 14.02, 99.53], ['กาฬสินธุ์', 16.43, 103.51], ['กำแพงเพชร', 16.48, 99.52], ['ขอนแก่น', 16.44, 102.84], ['จันทบุรี', 12.61, 102.10], ['ฉะเชิงเทรา', 13.69, 101.07], ['ชลบุรี', 13.36, 100.98], ['ชัยนาท', 15.19, 100.13], ['ชัยภูมิ', 15.81, 102.03], ['ชุมพร', 10.49, 99.18], ['เชียงราย', 19.91, 99.83], ['เชียงใหม่', 18.79, 98.98], ['ตรัง', 7.56, 99.61], ['ตราด', 12.24, 102.52], ['ตาก', 16.88, 99.13], ['นครนายก', 14.20, 101.21], ['นครปฐม', 13.82, 100.06], ['นครพนม', 17.41, 104.78], ['นครราชสีมา', 14.97, 102.10], ['นครศรีธรรมราช', 8.43, 99.96], ['นครสวรรค์', 15.70, 100.14], ['นนทบุรี', 13.86, 100.52], ['นราธิวาส', 6.43, 101.82], ['น่าน', 18.78, 100.77], ['บึงกาฬ', 18.36, 103.65], ['บุรีรัมย์', 14.99, 103.10], ['ปทุมธานี', 14.02, 100.53], ['ประจวบคีรีขันธ์', 11.81, 99.80], ['ปราจีนบุรี', 14.05, 101.37], ['ปัตตานี', 6.87, 101.25], ['พระนครศรีอยุธยา', 14.35, 100.57], ['พะเยา', 19.17, 99.90], ['พังงา', 8.45, 98.53], ['พัทลุง', 7.62, 100.08], ['พิจิตร', 16.44, 100.35], ['พิษณุโลก', 16.82, 100.26], ['เพชรบุรี', 13.11, 99.94], ['เพชรบูรณ์', 16.42, 101.16], ['แพร่', 18.14, 100.14], ['ภูเก็ต', 7.88, 98.39], ['มหาสารคาม', 16.18, 103.30], ['มุกดาหาร', 16.54, 104.72], ['แม่ฮ่องสอน', 19.30, 97.97], ['ยโสธร', 15.79, 104.15], ['ยะลา', 6.54, 101.28], ['ร้อยเอ็ด', 16.05, 103.65], ['ระนอง', 9.96, 98.64], ['ระยอง', 12.68, 101.28], ['ราชบุรี', 13.53, 99.82], ['ลพบุรี', 14.80, 100.65], ['ลำปาง', 18.29, 99.49], ['ลำพูน', 18.57, 99.01], ['เลย', 17.49, 101.72], ['ศรีสะเกษ', 15.12, 104.32], ['สกลนคร', 17.16, 104.15], ['สงขลา', 7.19, 100.60], ['สตูล', 6.62, 100.07], ['สมุทรปราการ', 13.60, 100.60], ['สมุทรสงคราม', 13.41, 100.00], ['สมุทรสาคร', 13.55, 100.27], ['สระแก้ว', 13.82, 102.07], ['สระบุรี', 14.53, 100.91], ['สิงห์บุรี', 14.89, 100.40], ['สุโขทัย', 17.01, 99.82], ['สุพรรณบุรี', 14.47, 100.12], ['สุราษฎร์ธานี', 9.14, 99.33], ['สุรินทร์', 14.88, 103.49], ['หนองคาย', 17.88, 102.74], ['หนองบัวลำภู', 17.20, 102.44], ['อ่างทอง', 14.59, 100.45], ['อำนาจเจริญ', 15.86, 104.63], ['อุดรธานี', 17.41, 102.79], ['อุตรดิตถ์', 17.62, 100.10], ['อุทัยธานี', 15.38, 100.02], ['อุบลราชธานี', 15.24, 104.85]];
  const provLatLon = (name) => { const p = PROV.find((x) => x[0] === name) || PROV.find((x) => x[0] === 'สมุทรสาคร'); return [p[1], p[2]]; };
  function wxUrl(lat, lon) { return 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&hourly=temperature_2m,shortwave_radiation,wind_speed_10m,wind_direction_10m&wind_speed_unit=ms&past_days=2&forecast_days=3&timezone=Asia%2FBangkok'; }
  function wxParse(j) {   // ข้อมูลรายชั่วโมง 5 วัน (ย้อนหลัง 2 + พยากรณ์ 3) → { t:[120], sw:[120], at }
    const h = j && j.hourly; if (!h || !h.temperature_2m || !h.temperature_2m.length) return null;
    const t = h.temperature_2m.map((v) => (v == null ? null : +v)), sw = (h.shortwave_radiation || []).map((v) => (v == null ? 0 : +v)), L = Math.floor(t.length / 24) * 24; if (L < 24) return null;
    const fix = t.slice(0, L); let last = fix.find((v) => v != null); if (last == null) return null; for (let i = 0; i < L; i++) { if (fix[i] == null) fix[i] = last; else last = fix[i]; }
    const fillA = (a, dflt) => { const o = (a || []).slice(0, L).map((v) => (v == null ? null : +v)); let l = o.find((v) => v != null); if (l == null) l = dflt; for (let i = 0; i < L; i++) { if (o[i] == null) o[i] = l; else l = o[i]; } return o; };
    const ws = h.wind_speed_10m ? fillA(h.wind_speed_10m, 2).map((v) => +v.toFixed(1)) : null, wd = h.wind_direction_10m ? fillA(h.wind_direction_10m, 225).map((v) => Math.round(v)) : null;   // ลม: ความเร็ว ม./วิ • ทิศที่ลมพัดมาจาก (องศา จากทิศเหนือตามเข็ม)
    const out = { t: fix.map((v) => +v.toFixed(1)), sw: sw.slice(0, L).map((v) => Math.round(v)), at: Date.now() }; if (ws && wd) { out.ws = ws; out.wd = wd; } return out;
  }
  async function wxFetch(prov) { const [la, lo] = provLatLon(prov), r = await fetch(wxUrl(la, lo)); if (!r.ok) throw new Error('wx ' + r.status); const d = wxParse(await r.json()); if (!d) throw new Error('wx parse'); d.prov = prov; return d; }
  // อากาศ ณ เวลาในเกม: วันที่ d ในเกมวนซ้ำข้อมูล 5 วัน (d mod 5) ชั่วโมงไล่ตามนาฬิกาเกม ประมาณค่าระหว่างชั่วโมง; ไม่มีข้อมูล → ค่าจำลองรายวัน
  function wxAt(wx, hoursSinceStart) {
    const day = Math.floor(hoursSinceStart / 24), hr = hoursSinceStart - day * 24;
    if (!wx || !wx.t || wx.t.length < 24) { const T = 28.5 + 4.5 * Math.cos((hr - 15) / 24 * 2 * Math.PI), sw = Math.max(0, 900 * Math.sin(Math.PI * (hr - 6) / 12)); return { T, sw, ws: 1.8 + 1.4 * Math.max(0, Math.sin(Math.PI * (hr - 8) / 12)), wd: 225, synthetic: true }; }   // ลมจำลอง: ตะวันตกเฉียงใต้ ลมแรงช่วงบ่าย
    const nd = wx.t.length / 24, d = ((day % nd) + nd) % nd, i0 = Math.floor(hr), f = hr - i0, a = d * 24 + i0, b = (a + 1) % wx.t.length, dm = wxDaily(wx), P = dm[(d - 1 + nd) % nd], C = dm[d], N = dm[(d + 1) % nd];
    // อุณหภูมิรอบวัน (เจ้าของสั่ง 2026-12-01): ค่อยๆ เพิ่มจากต่ำสุดตอนรุ่งเช้า ไปสูงสุดตอนบ่าย แล้วค่อยๆ ลดลงถึงต่ำสุดของเช้าวันถัดไป — ไม่แกว่งขึ้นลง/ไม่กระโดดตอนเที่ยงคืน
    // ใช้ค่าต่ำสุด/สูงสุด และเวลาของแต่ละวันจากข้อมูลจริง (Open-Meteo) ต่อกันด้วยเส้นโค้งโคไซน์ครึ่งคลื่น (เรียบ ไม่มีแกว่ง); แสงแดดยังใช้ค่าจริงรายชั่วโมง
    const pts = [[P.tx - 24, P.mx], [C.tn, C.mn], [C.tx, C.mx], [24 + N.tn, N.mn]]; let T = C.mn;
    for (let k = 0; k < 3; k++) if (hr >= pts[k][0] && hr < pts[k + 1][0]) { const u = (hr - pts[k][0]) / (pts[k + 1][0] - pts[k][0]); T = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * 0.5 * (1 - Math.cos(Math.PI * u)); break; }
    let ws = 1.8 + 1.4 * Math.max(0, Math.sin(Math.PI * (hr - 8) / 12)), wd = 225; if (wx.ws && wx.wd) { const ra = wx.wd[a] * Math.PI / 180, rb = wx.wd[b] * Math.PI / 180, ux = (wx.ws[a] * Math.sin(ra)) * (1 - f) + (wx.ws[b] * Math.sin(rb)) * f, uz = (wx.ws[a] * Math.cos(ra)) * (1 - f) + (wx.ws[b] * Math.cos(rb)) * f; ws = Math.hypot(ux, uz); wd = (Math.atan2(ux, uz) * 180 / Math.PI + 360) % 360; }
    return { T, sw: (wx.sw[a] || 0) + ((wx.sw[b] || 0) - (wx.sw[a] || 0)) * f, ws, wd, synthetic: false };
  }
  function wxDaily(wx) {   // ต่ำสุดช่วงเช้า (00–11 น.) และสูงสุดช่วงกลางวัน (10–18 น.) ของแต่ละวันในข้อมูล + เวลาที่เกิด (จำกัดช่วงสมเหตุผล)
    if (wx._dm && wx._dm.length === wx.t.length / 24) return wx._dm; const nd = wx.t.length / 24, out = [];
    for (let d = 0; d < nd; d++) { let mn = 1e9, tn = 6, mx = -1e9, tx = 14.5; for (let h = 0; h < 12; h++) { const v = wx.t[d * 24 + h]; if (v < mn) { mn = v; tn = h; } } for (let h = 10; h <= 18; h++) { const v = wx.t[d * 24 + h]; if (v > mx) { mx = v; tx = h; } } out.push({ mn, mx: Math.max(mx, mn + 0.5), tn: clamp(tn, 4, 7), tx: clamp(tx, 12, 16) }); }
    Object.defineProperty(wx, '_dm', { value: out, enumerable: false, configurable: true }); return out;
  }
  const parFromSw = (sw) => sw * 2.0;   // W/ตร.ม. คลื่นสั้น → PAR ประมาณ µmol/ตร.ม./วินาที (≈45% เป็น PAR × 4.57 µmol/J)
  const waterTemp = (airT) => airT - 2;   // กฎของเจ้าของ: อุณหภูมิน้ำ = อุณหภูมิอากาศ − 2 °C (แก้จาก −3 เมื่อ 2026-12-01)

  // ---------- ทะเบียนโมดูลของแบบจำลองน้ำ (โครงเปล่า — ยังไม่เปลี่ยนพฤติกรรมใดๆ) ----------
  // ใช้วางแผนแยก step() เป็นโมดูล "ใครโมดูลมัน ทำงานร่วมกัน": แต่ละโมดูลเป็นเจ้าของถัง (state) ของตัวเอง ส่วน "ถังกลาง" ของน้ำ (core) ใช้ร่วมกัน
  // where = ตอนนี้ค่า/สูตรของโมดูลอยู่ตรงไหน • settings = จะเปิดให้ตั้งค่าจากหลังบ้านในอนาคต (ว่าง = ยังฝังในโค้ด)
  // เทสต์ server/bioModulesTest.js เช็คว่าทุกช่องของ newWater() มีเจ้าของ 1 โมดูลพอดี — เพิ่มช่อง state ใหม่ต้องลงทะเบียนที่นี่ด้วย
  const MODULES = [
    { id: 'core', name: 'ถังกลางของน้ำ (ออกซิเจน แอมโมเนีย ไนไตรท์ ไนเตรต ฟอสเฟต ซากอินทรีย์) + ตัวแปรระบบ', pools: ['do', 'tan', 'no2', 'no3', 'po4', 'det', 'rs', 'lastPH', 'tAcc'], where: 'bio.js step()', settings: [] },
    { id: 'phyto', name: 'แพลงก์ตอนพืช 4 กลุ่ม (ไดอะตอม เขียว ไซยาโน ไดโนฯ)', pools: ['phy'], where: 'bio.js PHY + step()', settings: [] },
    { id: 'zoo', name: 'แพลงก์ตอนสัตว์ (โคพีพอด โรติเฟอร์)', pools: ['zoo'], where: 'bio.js ZOO + step()', settings: [] },
    { id: 'floc', name: 'แบคทีเรียฟล็อกในน้ำ', pools: ['bw'], where: 'bio.js step()', settings: [] },
    { id: 'nitrify', name: 'ไนตริไฟเออร์ (AOB, NOB)', pools: ['aob', 'nob'], where: 'bio.js step()', settings: [] },
    { id: 'vibrio', name: 'วิบริโอ/เชื้อก่อโรคและเชื้อแย่งที่', pools: ['vib', 'ems'], where: 'bio.js step()', settings: [] },
    { id: 'benthos', name: 'สัตว์หน้าดิน (หนอนทะเล หอย หนอนแดง) และตัวอ่อน', pools: ['ben', 'larv'], where: 'bio.js step()', settings: [] },
    { id: 'sediment', name: 'ตะกอนก้นบ่อ + แบคทีเรียก้นบ่อ + ดีไนตริฟิเคชัน', pools: ['bot'], where: 'bio.js step()', settings: [] },
    { id: 'additives', name: 'วัสดุจากถังผสม (ยูเรีย น้ำตาล กรดมะนาว)', pools: ['urea', 'sug', 'cit'], where: 'bio.js step()', settings: [] },
    { id: 'chemicals', name: 'สารเคมีฆ่าเชื้อ/คุมแพลงก์ตอน + โครเมียม + ความจำปูนช็อก', pools: ['chem', 'chemMem', 'cr'], where: 'bio.js CHEMX + chemStep()', settings: [] },
    { id: 'optics', name: 'ความขุ่นและสีน้ำเทียม (แสงใต้น้ำ)', pools: ['turb', 'dye'], where: 'bio.js step()', settings: [] }
  ];
  const Bio = { MODULES, brucite, bruciteKsp, CHEMX, chemTox, chemStep, waterColor, DOsat, nh3Frac, PHY, ZOO, newWater, setSecchi, clone, mix, step, view, PROV, provLatLon, wxUrl, wxParse, wxFetch, wxAt, parFromSw, waterTemp, mulberry32, bacEnv, phyFpH, phyFT, salWin };
  if (typeof module !== 'undefined' && module.exports) module.exports = Bio; else root.Bio = Bio;
})(typeof window !== 'undefined' ? window : globalThis);
