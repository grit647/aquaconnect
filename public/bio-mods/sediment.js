// โมดูล ตะกอนก้นบ่อ + แบคทีเรียก้นบ่อ ของแบบจำลองน้ำ (แยกจาก bio.js ต่อ 89 ขั้น 2 กลุ่ม 2) — พฤติกรรมเหมือนเดิมทุกประการ ตรวจด้วย server/bioGolden.js
// สัญญา: step/settle(s, e, U) อ่านสถานะน้ำ s + สภาพแวดล้อมรอบนี้ e + ตัวช่วย U แล้วคืน "การไหล" ให้ตัวกลางใน bio.js บวกเข้าถังกลาง (โมดูลแก้ได้เฉพาะถังของตัวเองผ่าน apply)
(function (root) {
  'use strict';
  // ตะกอนอินทรีย์ก้นบ่อ (s.bot.org ก.C/ตร.ม.) + แบคทีเรียก้นบ่อ/ไบโอฟิล์ม (s.bot.bb ก.C/ตร.ม.)
  // step: แบคทีเรียก้นบ่อย่อยตะกอน • e = { h, z, envW, boost, fT2, mud } • คืน { dBot, dBb, botResp(ก.O₂/ตร.ม./ชม.), botTan, fEat(มก.C/ล./ชม.), fResp }
  // settle: ซากอินทรีย์ในน้ำตกลงก้นบ่อ (ks 0.012/ชม.) + แพลงก์ตอนจม − สัตว์หน้าดินกิน • e = { z, botIn, benResp, benGC } • คืน { settle(มก.C/ล./ชม.), dBot }
  // apply: ปรับถังท้ายก้าว (ตัวกลางบวกการไหลจากทุกโมดูลเข้า dBot ก่อน)
  const M = { id: 'sediment',
    step(s, e, U) {
      const h = e.h, z = e.z, envW = e.envW, boost = e.boost, fT2 = e.fT2, O2C = U.O2C, c = { mud: e.mud };
      const S = s.bot.org, habB = 1 + 0.06 * (c.mud == null ? 15 : c.mud), mu = 0.012 * S / (8 + S) * envW * Math.max(0, 1 - s.bot.bb / habB); const qRaw = (mu * s.bot.bb) / 0.35 * boost + 0.0006 * S * envW * fT2, q = Math.min(qRaw, S / Math.max(h, 1e-6) * 0.5), gB = mu * s.bot.bb * (qRaw > 0 ? q / qRaw : 1);   // ถ้าอาหารไม่พอ (q ถูกจำกัด) เชื้อโตลดตามส่วน — คาร์บอนไม่เกิดขึ้นเอง
      return { dBb: gB - 0.008 * s.bot.bb, dBot: -q + 0.008 * s.bot.bb, fEat: q / z, fResp: (q - gB) / z, botResp: (q - gB) * O2C, botTan: q / 8 - gB / 5 + 0.008 * s.bot.bb * (1 / 5 - 1 / 8) };
    },
    settle(s, e, U) { const ks = 0.012, O2C = U.O2C; return { settle: s.det * ks, dBot: s.det * ks * e.z + e.botIn - e.benResp / O2C - e.benGC }; },
    apply(s, dBot, dBb, h) { s.bot.org = Math.max(0, s.bot.org + dBot * h); s.bot.bb = Math.max(0.01, s.bot.bb + dBb * h); }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else (root.BioMod = root.BioMod || {})['sediment'] = M;
})(typeof window !== 'undefined' ? window : globalThis);
