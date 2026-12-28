// โมดูล core (ถังกลางของน้ำ + งบออกซิเจน) ของแบบจำลองน้ำ (แยกจาก bio.js ต่อ 98 — ตัวสุดท้ายของแผนโมดูล) — พฤติกรรมเหมือนเดิมทุกประการ ตรวจด้วย server/bioGolden.js
// สัญญา: step(s, e, U) รับ "การไหลสะสมทั้งก้าว" จากทุกโมดูล (e.d) แล้ว (1) เติมจากกุ้ง/พื้นบ่อ/ย่อยสลาย (2) คำนวณงบออกซิเจน — สังเคราะห์แสง − หายใจ + รับจากอากาศ/ลม + เครื่องตีน้ำ แล้วแบ่งให้ทุกกลุ่มตามลำดับ
// (3) อัปเดตถังทุกใบ (แพลงก์ตอน/แบคทีเรีย/แอมโมเนีย/ไนไตรท์/ไนเตรต/ซาก/ฟอสเฟต/DO) และ (4) ฆ่าสิ่งมีชีวิตตามสัดส่วนที่ขาดออกซิเจน → ซากกลับเข้าวัฏจักร
// โมดูลนี้ "ปิดไม่ได้" (เป็นตัวเชื่อมทุกโมดูล) • ถังของโมดูลนี้: s.do s.tan s.no2 s.no3 s.po4 s.det (+ ตัวแปรระบบ rs lastPH tAcc) • คืน { reaer, aer, shO2, dem, giv, dfc, dAlkAdd }
(function (root) {
  'use strict';
  const M = { id: 'core', required: true, step(s, e, U) {
    const h = e.h, z = e.z, sat = e.sat, VL = e.VL, pH = e.pH, T = e.T, c = e.c, F = e.F, d = e.d, O2C = U.O2C, clamp = U.clamp, nh3Frac = U.nh3Frac;
    let dTan = d.dTan, dNo2 = d.dNo2, dNo3 = d.dNo3, dPo4 = d.dPo4, dDet = d.dDet, dAlkAdd = 0;
    // ----- ออกซิเจน: สังเคราะห์แสง − หายใจ − ย่อยสลาย + แลกเปลี่ยนกับอากาศ + เครื่องตีน้ำ -----
    // การรับออกซิเจนผิวน้ำเพิ่มตามลม (Cole & Buchak: kL = 0.728·√U − 0.317·U + 0.0372·U² ม./วัน, U = ม./วิ) ไม่ต่ำกว่าฐาน 0.72 ม./วัน (0.03 ม./ชม.) เดิม — ลมแรง (>5 ม./วิ) เติมออกซิเจนได้มากขึ้นชัดเจน
    const Uw = c.wind || 0, kLh = Math.max(0.03, (0.728 * Math.sqrt(Uw) - 0.317 * Uw + 0.0372 * Uw * Uw) / 24);
    const reaer = kLh / z * (sat - s.do), aer = c.aerKw > 0 ? c.aerKw * 1.0 * 1e6 / VL * (1 - Math.min(1, s.do / sat)) : 0;   // เครื่องตีน้ำ ~1.0 กก.O₂/kWh (ภาคสนาม) ลดลงเมื่อ DO ใกล้อิ่มตัว
    // แอมโมเนียระเหยเป็นก๊าซ NH₃: อัตรา = ค่าส่งผ่านก๊าซผิวน้ำ (ตามลมเหมือนออกซิเจน) × ตัวคูณก๊าซ NH₃ × ตัวคูณอุณหภูมิ (เทียบ 26 °C: อุ่นกว่าระเหยดีขึ้น เย็นกว่าลดลง) × สัดส่วน NH₃ (ขึ้นกับ pH/อุณหภูมิ) × TAN ÷ ความลึก
    // NH3_GM = 4 และ NH3_Q = 2.2 ต่อ 10 °C เป็นค่าประมาณจากการจำลอง (เจ้าของสั่ง 2026-12-16 เพิ่มปัจจัยอุณหภูมิ) — ปรับได้เมื่อมีข้อมูลฟาร์มจริง
    const NH3_GM = 4, NH3_Q = 2.2, NH3_TREF = 26;   // เจ้าของสั่ง: เริ่มระเหยได้ที่ ~26 °C และดีขึ้นตามอุณหภูมิน้ำ (ทั้งกลางวัน/กลางคืน — ใช้อุณหภูมิน้ำตอนนั้น); เดิมอ้างอิง 28
    const shO2 = c.shrimpO2 || 0;   // กุ้ง (หายใจ+ย่อยอาหาร) มก./ล./ชม.
    dTan += e.botTan / z + e.benTan / z + e.dcTan; dPo4 += e.dcPo4 + (e.pRegen || 0) * (e.botTan + e.benTan) / z; dAlkAdd += e.dcTan / 14; dTan += c.shrimpTan || 0; dDet += c.shrimpDet || 0; dPo4 += c.shrimpPo4 || 0;   // แอมโมเนีย/ขี้กุ้ง/ฟอสเฟตที่กุ้งขับ
    F('minTan', dTan + 0 - (c.shrimpTan || 0) + 0); const vol = Math.max(0.03, kLh) * NH3_GM * Math.pow(NH3_Q, (T - NH3_TREF) / 10) * nh3Frac(pH, T) / z * s.tan; F('vol', vol); dTan -= vol; dAlkAdd -= vol / 14;   // แอมโมเนียระเหยเป็น NH₃ (มากเมื่อ pH สูง)
    for (const k in s.phy) s.phy[k] = Math.max(1e-6, s.phy[k] + e.dPhy[k] * h); for (const k in s.zoo) s.zoo[k] = Math.max(1e-6, s.zoo[k] + e.dZoo[k] * h);
    s.bw = Math.max(1e-4, s.bw + e.dBw * h); s.aob = Math.max(1e-5, s.aob + e.dAob * h); s.nob = Math.max(1e-5, s.nob + e.dNob * h);
    s.det = Math.max(0, s.det + dDet * h); s.tan = Math.max(0, s.tan + dTan * h); s.no2 = Math.max(0, s.no2 + dNo2 * h); s.no3 = Math.max(0, s.no3 + dNo3 * h);
    s.po4 = Math.max(0, (s.po4 + dPo4 * h) * (1 - 0.003 * h));   // ฟอสเฟตจับกับตะกอนดิน
    // งบออกซิเจนรวม: ทุกตัวแบ่งออกซิเจนที่มีจริง (DO ในน้ำ + ที่เกิดใหม่ในก้าวนี้) ตามลำดับขนาด — ใหญ่ได้ก่อน: ① กุ้ง/ย่อยพื้นบ่อ/สารเคมี ② แพลงก์ตอนสัตว์+สัตว์หน้าดิน ③ แพลงก์ตอนพืช ④ แบคทีเรีย/ไนตริไฟเออร์ (เล็กสุด ได้ทีหลังสุด)
    // ตัวที่ไม่ได้ออกซิเจนครบ: หายใจได้น้อยลง (คาร์บอนที่ไม่ได้หายใจคงเป็นซากอินทรีย์) และตายเพิ่มตามสัดส่วนที่ขาด → ซากกลับเข้าวัฏจักรคาร์บอน/ไนโตรเจน
    const PQ = 1.3, photoO = e.photoL * PQ;   /* ออกซิเจนจากสังเคราะห์แสง : ได้ O₂ ราว 1.3 เท่าของคาร์บอนที่ตรึง (สัดส่วนการสังเคราะห์แสงของแพลงก์ตอนจริง 1.2–1.4) — ขึ้นกับแสง/อุณหภูมิ/ปริมาณแพลงก์ตอนเหมือนเดิม (เจ้าของสั่ง 2026-12-28) */
    const dem = [shO2 + e.dcO2 + e.extraO2, e.rZoo + e.benResp / z, e.rPhy, e.rBw + e.botResp / z + e.nitO2]; let A = Math.max(0, s.do / h + photoO + reaer + aer); const giv = [], dfc = [];
    for (let g = 0; g < 4; g++) { giv[g] = Math.min(dem[g], A); A -= giv[g]; dfc[g] = dem[g] > 1e-12 ? 1 - giv[g] / dem[g] : 0; }
    s.do = clamp(s.do + (photoO - (giv[0] + giv[1] + giv[2] + giv[3]) + reaer + aer) * h, 0, sat * 1.6);
    if (dfc[1] + dfc[2] + dfc[3] > 1e-9) {
      const toDet = (c2, n2) => { s.det += c2; s.tan += n2; };   // ซาก (มก.C/ล.) และแอมโมเนียส่วนต่าง C:N → น้ำ
      const kill = (frac, cn) => (v) => { const dd = v * Math.min(0.5, frac * h); toDet(dd, dd * (1 / cn - 1 / 8)); return v - dd; };
      const k4 = 0.3 * dfc[3], k3 = 0.15 * dfc[2], k2 = 0.3 * dfc[1];
      s.bw = Math.max(1e-4, kill(k4, 5)(s.bw)); s.aob = Math.max(1e-5, kill(k4, 5)(s.aob)); s.nob = Math.max(1e-5, kill(k4, 5)(s.nob));
      for (const k in s.phy) s.phy[k] = Math.max(1e-6, kill(k3, 5.7)(s.phy[k])); for (const k in s.zoo) s.zoo[k] = Math.max(1e-6, kill(k2, 5.7)(s.zoo[k]));
      { const dd = s.bot.bb * Math.min(0.5, k4 * h); s.bot.bb = Math.max(0.01, s.bot.bb - dd); s.bot.org += dd; s.tan += dd * (1 / 5 - 1 / 8) / z; }
      for (const k in s.ben) { const sp = { poly: 5, mol: 8, chi: 1.2 }[k], dd = s.ben[k] * Math.min(0.5, 0.2 * dfc[1] * h); s.ben[k] -= dd; s.bot.org += dd * sp / 1000; s.tan += dd * sp / 1000 * (1 / 5 - 1 / 8) / z; }
      for (const g of [1, 2, 3]) s.det += (dem[g] - giv[g]) * h / O2C;   // คาร์บอนที่ไม่ได้ถูกหายใจ → ซากอินทรีย์
    }
    return { reaer, aer, shO2, dem, giv, dfc, dAlkAdd };
  } };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else (root.BioMod = root.BioMod || {})['core'] = M;
})(typeof window !== 'undefined' ? window : globalThis);
