// ตะกอนแมกนีเซียมไฮดรอกไซด์ (brucite) ของแบบจำลองน้ำ (แยกจาก bio.js ต่อ 97) — เคมีล้วน ไม่พึ่งตัวแปรอื่นของ bio.js • พฤติกรรมเหมือนเดิมทุกประการ
(function (root) {
  'use strict';
  // ---------- ตะกอนแมกนีเซียมไฮดรอกไซด์ (brucite): Mg(OH)₂ ตกตะกอนเมื่อ pH สูงมาก (เช่นใส่ปูนไฮเดรตเกิน) ----------
  // Ksp ที่ใช้ = ค่าเทอร์โมไดนามิก 5.6×10⁻¹² × ตัวคูณผลของประจุไอออนในน้ำเค็ม (ปรับให้น้ำทะเล 35 ppt เริ่มตกตะกอนที่ pH ~10 ซึ่งตรงกับที่ใช้ปูน/ด่างตกตะกอน Mg จากน้ำทะเล pH 9.5–10.5) — ค่าประมาณ ไม่ใช่ค่าที่วัดจริง
  function bruciteKsp(sal) { return 5.6e-12 * Math.exp(4.55 * Math.min(sal, 45) / 35); }
  function brucite(mg, A, Ct, sal, phFn, kw) {   // คืน x (โมล/ล.) ของ Mg ที่ต้องตกตะกอนเพื่อให้สมดุล (ตกตะกอนกิน OH⁻ 2 ตัว → ด่างลด 2x)
    const Kw = kw || 1.4e-14, Ksp = bruciteKsp(sal), f = (x) => { const pH = phFn(A - 2 * x, Ct, sal), OH = Kw / Math.pow(10, -pH); return (mg - x) * OH * OH - Ksp; };
    if (!(mg > 0) || f(0) <= 0) return 0; let lo = 0, hi = mg * 0.999; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; } return lo;
  }
  const P = { brucite, bruciteKsp };
  if (typeof module !== 'undefined' && module.exports) module.exports = P; else (root.BioPart = root.BioPart || {})['brucite'] = P;
})(typeof window !== 'undefined' ? window : globalThis);
