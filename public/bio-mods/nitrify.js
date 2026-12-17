// โมดูล ไนตริไฟเออร์ (AOB, NOB) ของแบบจำลองน้ำ (แยกจาก bio.js ต่อ 89 ขั้น 2 กลุ่ม 1) — พฤติกรรมเหมือนเดิมทุกประการ ตรวจด้วย server/bioGolden.js
// สัญญา: step(s, e, U) อ่านสถานะน้ำ s + สภาพแวดล้อมรอบนี้ e + ตัวช่วย U แล้วคืน "การไหล" ให้ตัวกลางใน bio.js บวกเข้าถังกลาง (โมดูลแก้ได้เฉพาะถังของตัวเอง)
(function (root) {
  'use strict';
  // ไนตริฟิเคชัน (แอมโมเนีย→ไนไตรท์→ไนเตรต) ต้องออกซิเจน กินด่าง เริ่มจากเชื้อน้อยแล้วค่อยๆ เพิ่ม (ใช้เวลาเป็นวัน) • เชื้อสร้างเซลล์: ดูด CO₂ + แอมโมเนีย; ตายแล้วเป็นซากอินทรีย์
  // ถังของโมดูลนี้: s.aob s.nob (โมดูลคืน dAob/dNob ให้ตัวกลางอัปเดตพร้อมถังอื่นตอนท้ายก้าว) • e = { h, T, pH, sal, z, Pt(แพลงก์ตอนรวม) }
  // คืน { oxA, oxN (มก.N/ล./ชม.), dTan, dNo2, dNo3, dAlk, dAob, dNob, nitO2, extraCt(โมล/ล./ชม.), dDet }
  const M = { id: 'nitrify', step(s, e, U) {
    const T = e.T, pH = e.pH, sal = e.sal, z = e.z, Pt = e.Pt, q10 = U.q10; let dTan = 0, dNo2 = 0, dNo3 = 0, dAlk = 0, extraCt = 0, dDet = 0;
    const envN = q10(T, 28, 2.2) * (s.do / (1.0 + s.do)) * (1 / (1 + Math.exp(-(pH - 6.8) * 2.5))) * (1 / (1 + Math.exp((pH - 9.4) * 2))) * (sal > 35 ? 0.5 : 1), habN = 0.05 + 0.15 * s.det + 0.1 * Pt + 0.1 / z + 0.4 * s.bw;   // + พื้นผิวของแบคทีเรียฟล็อก (ไนตริไฟเออร์เกาะฟล็อก) — ปรับตามข้อมูลบ่อจริง 2026-12-17
    const crowd = Math.max(0, 1 - (s.aob + s.nob) / (2 * habN)), muA = 0.035 * 1.3 * envN * s.tan / (0.5 + s.tan) * crowd, muN = 0.035 * envN * s.no2 / (0.2 + s.no2) * crowd;   // AOB โตเร็วขึ้น ×1.3 • NOB กินไนไตรท์ที่ความเข้มข้นต่ำได้น้อยลง (Km 0.15→0.2) → ไนไตรท์ค้างได้ตามบ่อจริง
    const oxA = muA * s.aob / 0.10, oxN = muN * s.nob / 0.05;   // มก.N/ล./ชม. (ผลผลิตเชื้อ AOB 0.10, NOB 0.05 มก.C/มก.N)
    dTan -= oxA; dNo2 += oxA - oxN; dNo3 += oxN; dAlk -= 2 * oxA / 14; const dAob = muA * s.aob - 0.003 * s.aob, dNob = muN * s.nob - 0.003 * s.nob;
    const nitO2 = 3.43 * oxA + 1.14 * oxN, nitG = muA * s.aob + muN * s.nob; dTan -= nitG / 5; extraCt -= nitG / 12000; dDet += 0.003 * (s.aob + s.nob); dTan += 0.003 * (s.aob + s.nob) * (1 / 5 - 1 / 8);   // เชื้อสร้างเซลล์: ดูด CO₂ (คาร์บอน) + แอมโมเนีย (N) ; ตายแล้วเป็นซากอินทรีย์
    return { oxA, oxN, dTan, dNo2, dNo3, dAlk, dAob, dNob, nitO2, extraCt, dDet };
  } };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else (root.BioMod = root.BioMod || {})['nitrify'] = M;
})(typeof window !== 'undefined' ? window : globalThis);
