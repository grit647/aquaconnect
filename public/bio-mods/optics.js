// โมดูล ความขุ่นและสีน้ำเทียม ของแบบจำลองน้ำ (แยกจาก bio.js ต่อ 89 ขั้น 2 กลุ่ม 1) — พฤติกรรมเหมือนเดิมทุกประการ ตรวจด้วย server/bioGolden.js
// สัญญา: step(s, e, U) อ่านสถานะน้ำ s + สภาพแวดล้อมรอบนี้ e + ตัวช่วย U แล้วคืน "การไหล" ให้ตัวกลางใน bio.js บวกเข้าถังกลาง (โมดูลแก้ได้เฉพาะถังของตัวเอง)
(function (root) {
  'use strict';
  // ความขุ่น (turb): ตกตะกอนเอง (ครึ่งชีวิต ~50 ชม.) + ฟุ้งจากคลื่น • สีน้ำเทียม (dye): จางตามที่เจ้าของกำหนด (อยู่ได้ราว 1 สัปดาห์ จางเร็วขึ้นเมื่อมีปูน/สารเคมี/ตะกอนมาก)
  // ลำดับต้องเหมือนเดิม: ตกตะกอน → สีจาง (ใช้ turb ที่ตกแล้ว + chemMem ที่ปรับแล้ว) → คลื่นฟุ้งเพิ่ม • ถังของโมดูลนี้: s.turb s.dye • e = { h, z, wind, mud }
  const M = { id: 'optics', step(s, e, U) {
    const h = e.h, z = e.z, Uw = e.wind || 0, c = { mud: e.mud };
    s.turb *= Math.exp(-h / 72);
    if (s.dye > 0) { let chemSum = 0; if (s.chem) for (const id in s.chem) chemSum += (s.chem[id] || 0) > 1e-4 ? 1 : 0; const fast = 1 + 1.5 * s.chemMem + 0.5 * Math.min(2, chemSum) + 2 * s.turb / (s.turb + 40); s.dye *= Math.exp(-h * 0.693 / (3.5 * 24) * fast); }   // สีน้ำเทียมอยู่ได้ราว 1 สัปดาห์แล้วค่อยๆ จาง (ครึ่งชีวิต ~3.5 วัน — เจ้าของยืนยัน 2026-12-06)
    // ตะกอนฟุ้งจากคลื่น: ความสูงคลื่น Hs ≈ 0.012·U, คลื่นสั้น T ≈ 1.5 วิ → ความเร็ววงโคจรที่พื้น ub = π·Hs/(T·sinh(k·z)); เลนละเอียดเริ่มฟุ้งเมื่อ ub > ~0.03 ม./วิ → ความขุ่นเพิ่ม ∝ (ub/0.03 − 1); บ่อตื้นฟุ้งง่ายกว่า
    if (Uw > 0) { const Hs = 0.012 * Uw, ub = Math.PI * Hs / (1.5 * Math.sinh(Math.min(8, 1.8 * z))), ex = ub / 0.03 - 1; if (ex > 0) s.turb = Math.min(250, s.turb + 3 * ex * h * (c.mud == null ? 0.6 : Math.min(1, 0.2 + c.mud / 40))); }
  } };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else (root.BioMod = root.BioMod || {})['optics'] = M;
})(typeof window !== 'undefined' ? window : globalThis);
