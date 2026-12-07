// โมดูล ดีไนตริฟิเคชัน ของแบบจำลองน้ำ (แยกจาก bio.js ต่อ 89 ขั้น 2) — พฤติกรรมเหมือนเดิมทุกประการ ตรวจด้วย server/bioGolden.js
// สัญญา: step(s, e, U) อ่านสถานะน้ำ s + สภาพแวดล้อมรอบนี้ e + ตัวช่วย U แล้วคืน "การไหล" ให้ตัวกลางใน bio.js บวกเข้าถังกลาง (โมดูลแก้ได้เฉพาะถังของตัวเอง)
(function (root) {
  'use strict';
  // ดีไนตริฟิเคชัน (ก้นบ่อขาดออกซิเจน): แบคทีเรียใช้ไนเตรต/ไนไตรท์แทนออกซิเจนย่อยตะกอนอินทรีย์ → N₂ ออกสู่อากาศ (ทางออกของไนโตรเจน) • ใช้คาร์บอนตะกอน 1.07 มก.C ต่อ มก.N • คืนด่าง 1 eq/N
  // ค่าคงที่ (0.004/ชม. ที่ 28°C, ต้องมีตะกอนอินทรีย์ ≥ ~3 ก.C/ตร.ม., DO <3) เป็นค่าประมาณของ Claude — ไม่มีข้อมูลอ้างอิงจริง
  // e = { h, z, fT2 } • คืน { dNo3, dNo2, dBot(ก.C/ตร.ม./ชม.), dTan, dAlk, extraCt, denN(มก.N/ล./ชม.) }
  const M = { id: 'denitrify', step(s, e, U) {
    const h = e.h, z = e.z, fT2 = e.fT2, clamp = U.clamp; const anox = clamp(1 - s.do / 3, 0, 1), cAvail = s.bot.org / (s.bot.org + 3), nOx = s.no3 + s.no2;
    const denN = Math.min(nOx / Math.max(h, 1e-6) * 0.5, 0.004 * fT2 * anox * cAvail * nOx, s.bot.org / z / 1.07 / Math.max(h, 1e-6) * 0.3);
    const dn3 = denN * (s.no3 / Math.max(1e-12, nOx)), cUse = denN * 1.07;
    return { dNo3: -dn3, dNo2: -(denN - dn3), dBot: -cUse * z, dTan: cUse / 8, dAlk: denN / 14, extraCt: cUse / 12000, denN };
  } };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else (root.BioMod = root.BioMod || {})['denitrify'] = M;
})(typeof window !== 'undefined' ? window : globalThis);
