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
  const M = { id: 'phyto', PHY, phyFpH, phyFT, step(s, e, U) {
    const h = e.h, z = e.z, T = e.T, pH = e.pH, Iavg = e.Iavg, fNraw = e.fNraw, fP = e.fP, fT2 = e.fT2, Pt = e.Pt, din = e.din, zo = e.zo, lim = e.lim, F = e.F, O2C = U.O2C, ZOO = e.ZOO;
    let photoL = 0, respL = 0, rPhy = 0, dTan = 0, dNo2 = 0, dNo3 = 0, dPo4 = 0, dDet = 0, dAlk = 0, nFix = 0; const dPhy = {}, sinkBy = {}; let botIn = 0;
    for (const k in PHY) {
      const g = PHY[k], P = s.phy[k], fpH = phyFpH(g, pH), fN = g.fix ? Math.max(fNraw, g.fix) : fNraw, fL = Iavg / (g.Ik + Iavg);
      const gross = g.mu * phyFT(g, T) * fL * Math.min(fN, fP) * fpH, resp = 0.004 * fT2, mort = 0.0025 + 0.0012 * Pt + 0.03 * Math.pow(1 - fpH, 2) * (fpH < 0.4 ? 1 : 0.2), sink = g.v / z;   // + ตายเพิ่มตามความหนาแน่น (แย่งแสง/ไวรัส/ถูกกิน) กันบานเกินจริง
      let graz = 0; for (const zk in ZOO) graz += s.zoo[zk] * zo[zk].per * (zk === 'cop' && k === 'cya' ? 0.2 : 1);
      dPhy[k] = P * (gross - resp - mort - sink - graz); lim.w += P; lim.L += P * fL; lim.N += P * fN; lim.P += P * fP; lim.pH += P * fpH; lim.T += P * phyFT(g, T); lim.net += dPhy[k]; lim.graz += P * graz; lim.mort += P * (mort + sink); photoL += gross * P * O2C; respL += resp * P * O2C; rPhy += resp * P * O2C; botIn += sink * P * z; sinkBy[k] = sink * P * z; F('phyDet', mort * P); F('phyResp', resp * P); F('phySink', sink * P);
      const upN = gross * P / 5.7 * (1 - g.fix * (1 - fN)), frT = s.tan / Math.max(1e-9, din), no3Share = s.no3 / Math.max(1e-9, s.no3 + s.no2);
      F('upTan', upN * frT); F('upNo3', upN * (1 - frT)); F('nFix', gross * P / 5.7 - upN); nFix += (gross * P / 5.7 - upN) * h; dTan += -upN * frT + resp * P / 5.7 + (mort + sink) * P * (1 / 5.7 - 1 / 8); dNo3 += -upN * (1 - frT) * no3Share; dNo2 += -upN * (1 - frT) * (1 - no3Share); dPo4 += (resp * P - gross * P) / 41;
      dDet += mort * P; dAlk += (upN * (1 - frT) - upN * frT * ((typeof window !== 'undefined' && window.__simFlags && window.__simFlags.alkPhyPct != null) ? window.__simFlags.alkPhyPct / 100 : 1)) / 14;   // ดูดไนเตรตเพิ่มด่าง • ดูดแอมโมเนียลดด่าง
    }
    return { dPhy, botIn, sinkBy, photoL, respL, rPhy, dTan, dNo2, dNo3, dPo4, dDet, dAlk, nFix };
  } };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else (root.BioMod = root.BioMod || {})['phyto'] = M;
})(typeof window !== 'undefined' ? window : globalThis);
