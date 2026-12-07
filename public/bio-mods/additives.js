// โมดูล วัสดุจากถังผสม ของแบบจำลองน้ำ (แยกจาก bio.js ต่อ 89 ขั้น 2) — พฤติกรรมเหมือนเดิมทุกประการ ตรวจด้วย server/bioGolden.js
// สัญญา: step(s, e, U) อ่านสถานะน้ำ s + สภาพแวดล้อมรอบนี้ e + ตัวช่วย U แล้วคืน "การไหล" ให้ตัวกลางใน bio.js บวกเข้าถังกลาง (โมดูลแก้ได้เฉพาะถังของตัวเอง)
(function (root) {
  'use strict';
  // วัสดุที่ใส่ลงบ่อจากถังผสม: ยูเรีย (ย่อยเป็นแอมโมเนียด้วยแบคทีเรีย ได้ด่าง+CO₂) • น้ำตาล/กากน้ำตาล (แบคทีเรียกินเร็ว ใช้ O₂ ดูดแอมโมเนียไปสร้างเซลล์ = ฟล็อก) • กรดมะนาว (ลดด่างทันที แล้วจุลินทรีย์ย่อยคืนด่างเป็นวัน)
  // e = { h, envW, boost } • ถังของโมดูลนี้: s.urea s.sug s.cit • คืน { dTan, dAlk, dBw, dNo3, resp(มก.O₂/ล./ชม. ของแบคทีเรียฟล็อก), extraCt, extraO2 }
  const M = { id: 'additives', step(s, e, U) {
    const h = e.h, envW = e.envW, boost = e.boost, O2C = U.O2C; let dTan = 0, dAlk = 0, dBw = 0, dNo3 = 0, resp = 0, extraO2 = 0, extraCt = 0;
    if (s.urea > 1e-7) { const rr = Math.min(s.urea / h * 0.5, s.urea * (0.05 * envW * (s.bw / (s.bw + 0.2)) + 0.004)); s.urea -= rr * h; dTan += rr; dAlk += rr / 14; extraCt += rr / 28000; }   // 1 โมลยูเรีย → 2 NH₄⁺ + CO₃²⁻ (ด่าง +1 eq ต่อ N, Ct +0.5 โมลต่อ N)
    if (s.sug > 1e-7) { let qs = 0.25 * s.sug / (1 + s.sug) * envW * (s.bw + 0.05) * boost; const availN = s.tan + s.no3, qMax = availN / 0.08 / Math.max(h, 1e-6) * 0.5; qs = Math.min(qs, qMax, s.sug / Math.max(h, 1e-6) * 0.5);
      s.sug -= qs * h; const gainS = 0.4 * qs * Math.max(0, 1 - s.bw / 20); dBw += gainS; resp += (qs - gainS) * O2C; const up = gainS / 5, fromTan = Math.min(up, s.tan / Math.max(h, 1e-6) * 0.5); dTan -= fromTan; dNo3 -= Math.min(up - fromTan, s.no3 / Math.max(h, 1e-6) * 0.5); }   // ผลผลิตเชื้อ 0.4, C:N เซลล์ 5 → ดึงไนโตรเจน 0.08 ต่อคาร์บอนที่กิน
    if (s.cit > 1e-10) { const rc = Math.min(s.cit / Math.max(h, 1e-6) * 0.5, s.cit * 0.015 * envW * (s.bw / (s.bw + 0.3))); s.cit -= rc * h; dAlk += 3000 * rc; extraCt += 6 * rc; extraO2 += rc * 144000; }   // C₆H₈O₇ + 4.5 O₂ → 6 CO₂: คืนด่าง 3 eq/โมล
    return { dTan, dAlk, dBw, dNo3, resp, extraCt, extraO2 };
  } };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else (root.BioMod = root.BioMod || {})['additives'] = M;
})(typeof window !== 'undefined' ? window : globalThis);
