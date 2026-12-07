// โมดูล วิบริโอ ของแบบจำลองน้ำ (แยกจาก bio.js ต่อ 89 ขั้น 2) — พฤติกรรมเหมือนเดิมทุกประการ ตรวจด้วย server/bioGolden.js
// สัญญา: step(s, e, U) อ่านสถานะน้ำ s + สภาพแวดล้อมรอบนี้ e + ตัวช่วย U แล้วคืน "การไหล" ให้ตัวกลางใน bio.js บวกเข้าถังกลาง (โมดูลแก้ได้เฉพาะถังของตัวเอง)
(function (root) {
  'use strict';
  // วิบริโอ (ต้องมีความเค็ม ชอบอุ่น กินซากอินทรีย์ ถูกบาซิลลัสแย่งที่) • ถังของโมดูลนี้: s.vib s.ems • e = { h, sal, T, bacillus } • ไม่คืนการไหล (ไม่เกี่ยวกับวัฏจักร C/N ของโมเดล)
  const M = { id: 'vibrio', step(s, e, U) {
    const h = e.h, sal = e.sal, T = e.T, clamp = U.clamp, c = { bacillus: e.bacillus };
    const fS = clamp((sal - 2) / 10, 0, 1), fTv = Math.exp(-Math.pow((T - 33) / 6, 2)), K = 2e5 / (1 + (c.bacillus || 0) / 5e5), mu = 0.35 * fTv * fS * s.det / (0.5 + s.det) * (s.do > 1 ? 1 : 1.3);
    s.vib = Math.max(0, s.vib + s.vib * (mu * Math.max(0, 1 - s.vib / K) - 0.12 * (1 - 0.7 * fS)) * h); s.ems = Math.max(0, s.ems + s.ems * (0.2 * fS * fTv * Math.max(0, 1 - s.vib / K) - 0.18) * h);
  } };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else (root.BioMod = root.BioMod || {})['vibrio'] = M;
})(typeof window !== 'undefined' ? window : globalThis);
