// โมดูล แพลงก์ตอนพืช 4 กลุ่ม ของแบบจำลองน้ำ (แยกจาก bio.js ต่อ 96 กลุ่ม 3) — พฤติกรรมเหมือนเดิมทุกประการ ตรวจด้วย server/bioGolden.js
// สัญญา: step(s, e, U) อ่านสถานะน้ำ s + สภาพแวดล้อมรอบนี้ e + ตัวช่วย U แล้วคืน "การไหล" ให้ตัวกลางใน bio.js บวกเข้าถังกลาง (โมดูลนี้ไม่แก้ s.phy เอง — ตัวกลางอัปเดตพร้อมถังอื่นตอนท้ายก้าว)
(function (root) {
  'use strict';
  // mu = อัตราโตสูงสุด /ชม. ที่อุณหภูมิเหมาะสม • Ik = แสงที่โตครึ่งหนึ่ง (µmol/ตร.ม./วินาที) • Topt/Tw = อุณหภูมิเหมาะสม/ความกว้างช่วง • pHo,sl,sh = pH เหมาะสม + ความไวด้านต่ำ/สูง
  // pgC = มวลคาร์บอนต่อเซลล์ (พิโคกรัม) แปลงเป็นเซลล์/มล. • v = ความเร็วจม ม./ชม. • fix = สัดส่วนที่ตรึงไนโตรเจนเองได้ (ไซยาโนแบคทีเรีย)
  const PHY = {
    dia: { name: 'ไดอะตอม', mu: 0.110, Ik: 100, Topt: 28, Tw: 9, pHo: 8.2, sl: 0.9, sh: 0.9, pgC: 100, v: 0.008, fix: 0 },
    grn: { name: 'สาหร่ายเขียว', mu: 0.105, Ik: 160, Topt: 30, Tw: 9, pHo: 7.65, sl: 0.7, sh: 0.9, pgC: 40, v: 0.003, fix: 0 },   // ชอบ pH 7.5–7.8
    cya: { name: 'ไซยาโนแบคทีเรีย', mu: 0.085, Ik: 100, Topt: 32, Tw: 8, pHo: 9.0, sl: 0.7, sh: 1.5, pgC: 10, v: 0, fix: 0.35 },   // ไม่ชอบ pH ต่ำ
    din: { name: 'ไดโนแฟลเจลเลต', mu: 0.050, Ik: 80, Topt: 28, Tw: 7, pHo: 8.0, sl: 0.7, sh: 0.7, pgC: 1000, v: 0, fix: 0 }
  };
  const phyFpH = (g, pH) => Math.exp(-0.5 * Math.pow((pH - g.pHo) / (pH < g.pHo ? g.sl : g.sh), 2));
  const phyFT = (g, T) => Math.exp(-Math.pow((T - g.Topt) / g.Tw, 2));
  // ถังของโมดูลนี้: s.phy • e = { h, z, T, pH, Iavg(แสงเฉลี่ยในน้ำ), fNraw, fP, fT2, Pt, din, zo(อัตรากินของแพลงก์ตอนสัตว์ จากโมดูล zoo), lim(ตัวสะสมตัวคูณจำกัดการโต), F(บันทึกการไหล) }
  // คืน { dPhy, botIn(มก.C/ล./ชม.→จมก้นบ่อ), photoL, respL, rPhy (มก.O₂/ล./ชม.), dTan, dNo2, dNo3, dPo4, dDet, dAlk, nFix }
  /* ===== วัยของแพลงก์ตอน รอบ 21 วัน (เจ้าของสั่ง 2026-12-28) : s.age[กลุ่ม] = สัดส่วนมวลตามอายุ 0–20 วัน รวม 100%
     เกิดใหม่ 1–3 • เริ่มต้น 4–7 • วัยรุ่น 8–12 • สมบูรณ์ 13–18 • พร้อมตาย 19–21 (ครบ 21 วันตาย) → รุ่นที่บลูมพร้อมกันแก่พร้อมกัน = น้ำล้ม
     เปิดเฉพาะในตัวเกม (มี window) และสวิตช์ phyAge ไม่ได้ปิด ; สคริปต์ตรวจแบบจำลองเดิมจึงได้ผลเท่าเดิม ===== */
  const AGE_N = 21, STAGE_END = [3, 7, 12, 18, 21], STAGE_NAME = ['เกิดใหม่', 'เริ่มต้น', 'วัยรุ่น', 'สมบูรณ์', 'พร้อมตาย'];
  const STAGE_GROW = [1.1, 1.8, 1.9, 1.25, 0], STAGE_DIE = [0, 0, 0, 0.0008, 0.035];   // ตัวคูณการเพิ่มจำนวน • อัตราตายเพิ่มจากความแก่ /ชม.
  const newShare = (Pt) => 0.01 + 0.5 * Math.max(0, 1 - Pt / 0.7);   // น้ำบางลง (หลังล้ม) = มีที่ว่าง รุ่นใหม่เกิดมาก   // ส่วนของการเพิ่มจำนวนที่นับเป็นรุ่นเกิดใหม่ (ที่เหลือเป็นการแบ่งตัวของรุ่นเดิม อายุเท่าเดิม)
  const stageOf = (i) => (i < 3 ? 0 : i < 7 ? 1 : i < 12 ? 2 : i < 18 ? 3 : 4);
  const ageOn = () => typeof window !== 'undefined' && !(window.__simFlags && window.__simFlags.phyAge === false);
  const dropRate = () => { const v = typeof window !== 'undefined' && window.__simFlags ? Number(window.__simFlags.phyDropPct) : NaN; return Number.isFinite(v) && v >= 0 ? Math.min(500, v) / 100 : 1; };   // ความแรงการดร๊อป (หลังบ้าน) 100% = ค่าปกติ
  const SPREAD = 0.06;
  /* ปฏิกิริยาซากจากน้ำล้ม (เจ้าของเลือก 2026-12-28): ซากที่ตายจากความแก่ลงถัง s.necro (มก.C/ล.) ย่อย ~40%/วัน ; ต่อ 1 มก.C ใช้ O₂ 2.67 มก. ปล่อย TAN 0.176 มก.N (ไนตริฟายใช้ O₂ เพิ่มในโมดูลเดิม) */
  const reactRate = () => { const v = typeof window !== 'undefined' && window.__simFlags ? Number(window.__simFlags.phyReactPct) : NaN; return Number.isFinite(v) && v >= 0 ? Math.min(500, v) / 100 : 1; };
  const ageSeed = () => { const a = new Array(AGE_N).fill(0); let t = 0; for (let i = 0; i < 5; i++) { a[i] = Math.pow(0.85, i); t += a[i]; } return a.map((v) => v / t); };
  const M = { id: 'phyto', STAGE_NAME, STAGE_END, stageOf, PHY, phyFpH, phyFT, step(s, e, U) {
    const h = e.h, z = e.z, T = e.T, pH = e.pH, Iavg = e.Iavg, fNraw = e.fNraw, fP = e.fP, fT2 = e.fT2, Pt = e.Pt, din = e.din, zo = e.zo, lim = e.lim, F = e.F, O2C = U.O2C, ZOO = e.ZOO;
    let photoL = 0, respL = 0, rPhy = 0, dTan = 0, dNo2 = 0, dNo3 = 0, dPo4 = 0, dDet = 0, dAlk = 0, nFix = 0; const dPhy = {}, sinkBy = {}; let botIn = 0;
    const aging = ageOn(), drop = dropRate(), react = reactRate(); let oldG = 0, oldB = 0, necroIn = 0;
    if (!aging && s.age && typeof window !== 'undefined') { delete s.age; delete s.ageT; delete s.foam; delete s.necro; }
    if (aging) { if (!s.age) { s.age = {}; s.ageT = 0; } for (const k in PHY) if (!Array.isArray(s.age[k]) || s.age[k].length !== AGE_N) s.age[k] = ageSeed(); }
    for (const k in PHY) {
      const g = PHY[k], P = s.phy[k], fpH = phyFpH(g, pH), fN = g.fix ? Math.max(fNraw, g.fix) : fNraw, fL = Iavg / (g.Ik + Iavg);
      let gross = g.mu * phyFT(g, T) * fL * Math.min(fN, fP) * fpH, old = 0; const f = aging ? s.age[k] : null; if (f) { let gm = 0; for (let i = 0; i < AGE_N; i++) { const st = stageOf(i); gm += f[i] * STAGE_GROW[st]; old += f[i] * STAGE_DIE[st] * drop; } { let o = 0; for (let i = 18; i < AGE_N; i++) o += f[i]; old += SPREAD * drop * Math.max(0, o - 0.05); }   /* วัยแก่มาก = การตายลามไปทุกวัย (น้ำล้มทั้งบ่อ) */ gross *= gm; }
      const resp = 0.004 * fT2, mort = 0.0025 + 0.0012 * Pt + 0.03 * Math.pow(1 - fpH, 2) * (fpH < 0.4 ? 1 : 0.2) + old, sink = g.v / z;   // + ตายเพิ่มตามความหนาแน่น (แย่งแสง/ไวรัส/ถูกกิน) กันบานเกินจริง
      let graz = 0; for (const zk in ZOO) graz += s.zoo[zk] * zo[zk].per * (zk === 'cop' && k === 'cya' ? 0.2 : 1);
      if (f) {   // ปรับสัดส่วนตามวัย: ทุกวัยโต/ตายตามตัวคูณของตัวเอง แล้วรวมกลับเป็น 100%
        const base = g.mu * phyFT(g, T) * fL * Math.min(fN, fP) * fpH, loss = resp + (mort - old) + sink + graz, nu = newShare(Pt); let born = 0, tot = 0;
        for (let i = 0; i < AGE_N; i++) { const st = stageOf(i), grow = base * STAGE_GROW[st] * f[i]; born += grow * nu; f[i] = Math.max(0, f[i] + h * (grow * (1 - nu) - (loss + STAGE_DIE[st] * drop) * f[i])); }
        f[0] += h * born; for (let i = 0; i < AGE_N; i++) tot += f[i]; if (tot > 0) for (let i = 0; i < AGE_N; i++) f[i] /= tot; else s.age[k] = ageSeed();
        if (k === 'grn' || k === 'cya') oldG += old * P * h; else oldB += old * P * h;
      }
      dPhy[k] = P * (gross - resp - mort - sink - graz); lim.w += P; lim.L += P * fL; lim.N += P * fN; lim.P += P * fP; lim.pH += P * fpH; lim.T += P * phyFT(g, T); lim.net += dPhy[k]; lim.graz += P * graz; lim.mort += P * (mort + sink); photoL += gross * P * O2C; respL += resp * P * O2C; rPhy += resp * P * O2C; botIn += sink * P * z; sinkBy[k] = sink * P * z; F('phyDet', mort * P); F('phyResp', resp * P); F('phySink', sink * P);
      const upN = gross * P / 5.7 * (1 - g.fix * (1 - fN)), frT = s.tan / Math.max(1e-9, din), no3Share = s.no3 / Math.max(1e-9, s.no3 + s.no2);
      F('upTan', upN * frT); F('upNo3', upN * (1 - frT)); F('nFix', gross * P / 5.7 - upN); nFix += (gross * P / 5.7 - upN) * h; dTan += -upN * frT + resp * P / 5.7 + (mort - old + sink) * P * (1 / 5.7 - 1 / 8); necroIn += old * P * h * react; dNo3 += -upN * (1 - frT) * no3Share; dNo2 += -upN * (1 - frT) * (1 - no3Share); dPo4 += (resp * P - gross * P) / 41;
      dDet += (mort - old) * P; dAlk += (upN * (1 - frT) - upN * frT * ((typeof window !== 'undefined' && window.__simFlags && window.__simFlags.alkPhyPct != null) ? window.__simFlags.alkPhyPct / 100 : 1)) / 14;   // ดูดไนเตรตเพิ่มด่าง • ดูดแอมโมเนียลดด่าง
    }
    if (aging) {
      s.ageT = (s.ageT || 0) + h;
      while (s.ageT >= 24) { s.ageT -= 24; for (const k in s.age) { const a = s.age[k]; a[AGE_N - 1] += a[AGE_N - 2]; for (let i = AGE_N - 2; i > 0; i--) a[i] = a[i - 1]; a[0] = 0; } }
      /* ฟอง 3 สี: ขาว = โปรตีน/สารอินทรีย์สะสมในน้ำ • เขียว = สาหร่ายเขียว/เขียวแกมน้ำเงินแก่ตาย • น้ำตาล = ไดอะตอม/ไดโนฯ แก่ตาย ; ฟองยุบเองราว 1 วัน */
      const fm = s.foam || (s.foam = { w: 0, g: 0, b: 0 }), keep = Math.exp(-h / 24);
      fm.g = fm.g * keep + oldG; fm.b = fm.b * keep + oldB; fm.w += (Math.max(0, (s.det || 0) - 2) / 4 - fm.w) * Math.min(1, h / 12);
    }
    let necroO2 = 0;
    if (aging) { s.necro = (s.necro || 0) + necroIn; const dec = s.necro * (1 - Math.exp(-h * 0.4 / 24)); s.necro -= dec; if (h > 0) { necroO2 = dec * 2.67 / h; respL += dec / h; dTan += dec * 0.176 / h; } }
    return { necroO2, dPhy, botIn, sinkBy, photoL, respL, rPhy, dTan, dNo2, dNo3, dPo4, dDet, dAlk, nFix };
  } };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else (root.BioMod = root.BioMod || {})['phyto'] = M;
})(typeof window !== 'undefined' ? window : globalThis);
