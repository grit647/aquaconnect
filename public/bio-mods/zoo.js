// โมดูล แพลงก์ตอนสัตว์ (โคพีพอด โรติเฟอร์) ของแบบจำลองน้ำ (แยกจาก bio.js ต่อ 96 กลุ่ม 3) — พฤติกรรมเหมือนเดิมทุกประการ ตรวจด้วย server/bioGolden.js
// สัญญา: step(s, e, U) อ่านสถานะน้ำ s + สภาพแวดล้อมรอบนี้ e + ตัวช่วย U แล้วคืน "การไหล" ให้ตัวกลางใน bio.js บวกเข้าถังกลาง (โมดูลนี้ไม่แก้ s.zoo เอง — ตัวกลางอัปเดตพร้อมถังอื่นตอนท้ายก้าว)
(function (root) {
  'use strict';
  // ชอบน้ำกร่อย-เค็ม (โคพีพอด) / น้ำจืด-กร่อยอ่อน (โรติเฟอร์) • Imax = อัตรากินสูงสุด • K = ความเข้มข้นอาหารที่กินครึ่งหนึ่งของสูงสุด
  const REF_P = 0.6;   /* มก.C/ล. — ความเข้มข้นแพลงก์ตอนพืชที่การถูกกินเหลือครึ่งหนึ่ง (ค่าประมาณ) */
  const ZOO = {
    cop: { name: 'โคพีพอด', Imax: 0.022, K: 0.35, salLo: 3, salHi: 45, salOpt: [8, 30] },   // ชอบน้ำกร่อย-เค็ม
    rot: { name: 'โรติเฟอร์', Imax: 0.060, K: 0.25, salLo: 0, salHi: 25, salOpt: [0, 8] }     // ชอบน้ำจืด-กร่อยอ่อน
  };
  // ถังของโมดูลนี้: s.zoo • e = { h, sal, fT2(ตัวคูณอุณหภูมิ Q10), Pt(แพลงก์ตอนพืชรวม), F(บันทึกการไหลของ C/N) }
  // คืน { zo(อัตรากินต่อหน่วยอาหารของแต่ละชนิด — ส่งต่อให้โมดูลแพลงก์ตอนพืชใช้ตอนถูกกิน), grazeBw, grazeDet(มก.C/ล./ชม. ที่กินแบคทีเรีย/ซาก), dZoo, dDet, dTan, respL(มก.O₂/ล./ชม.) }
  const M = { id: 'zoo', ZOO, step(s, e, U) {
    const h = e.h, sal = e.sal, fT2 = e.fT2, Pt = e.Pt, F = e.F, salWin = U.salWin, O2C = U.O2C;
    let grazeBw = 0, grazeDet = 0, dDet = 0, dTan = 0, respL = 0; const zo = {}, dZoo = {};
    // ----- อัตรากินต่อหน่วยอาหาร (แพลงก์ตอนพืช + แบคทีเรียฟล็อก + ซากอินทรีย์) -----
    for (const k in ZOO) { const zp = ZOO[k], sf = salWin(sal, zp.salLo, zp.salHi, zp.salOpt), detPref = k === 'rot' ? 0.3 : 0.1, food = Pt + 0.5 * s.bw + detPref * s.det, per = zp.Imax * fT2 * sf / (zp.K + food), Z = s.zoo[k];
      const ref = Pt * Pt / (Pt * Pt + REF_P * REF_P), eaten = food - (1 - ref) * Pt;   /* แพลงก์ตอนพืชเหลือน้อย = เจอตัวยาก ถูกกินน้อยลง → ต้นอ่อนรอดแล้วฟื้นได้ (เจ้าของสั่ง 2026-12-23) */
      zo[k] = { sf, perAll: per, per: per * ref, food, ing: per * eaten, ingA: per * (eaten - (k === 'cop' ? 0.8 * s.phy.cya * ref : 0)), detPref }; grazeBw += Z * per * 0.5 * s.bw; grazeDet += Z * per * detPref * s.det; }
    // ----- โต/ตาย -----
    for (const k in ZOO) { const Zc = s.zoo[k], z0 = zo[k], mort = 0.004 + (s.do < 1.5 ? 0.1 * (1.5 - s.do) / 1.5 : 0) + 0.02 * (1 - z0.sf);
      dZoo[k] = Zc * (0.3 * z0.ingA - 0.005 * fT2 - mort); dDet += Zc * (0.35 * z0.ingA + mort); respL += Zc * (0.005 * fT2 + 0.35 * z0.ingA) * O2C;
      // ไนโตรเจน: ที่กินเข้า (แพลงก์ตอนพืช/5.7 + แบคทีเรีย/5 + ซาก/8) − ที่เข้าเนื้อโต − ที่ออกเป็นขี้ (ซาก/8) = ขับเป็นแอมโมเนีย (ปิดบัญชีพอดี)
      F('graze', Zc * z0.ingA); F('zooResp', Zc * (0.005 * fT2 + 0.35 * z0.ingA)); F('zooDet', Zc * (0.35 * z0.ingA + mort)); { let ingN = 0; for (const pk in s.phy) ingN += s.phy[pk] * (k === 'cop' && pk === 'cya' ? 0.2 : 1) / 5.7; const ref = Pt * Pt / (Pt * Pt + REF_P * REF_P), perAll = z0.perAll; ingN = Zc * (z0.per * ingN + perAll * (0.5 * s.bw / 5 + z0.detPref * s.det / 8)); dTan += ingN - dZoo[k] / 5.7 - Zc * (0.35 * z0.ingA + mort) / 8; } }   // กิน 100% = โต 30% + ขี้ 35% + หายใจ 35% (คาร์บอนครบ)
    dDet -= grazeDet;
    return { zo, grazeBw, grazeDet, dZoo, dDet, dTan, respL };
  } };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else (root.BioMod = root.BioMod || {})['zoo'] = M;
})(typeof window !== 'undefined' ? window : globalThis);
