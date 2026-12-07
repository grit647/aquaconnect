// โมดูล แบคทีเรียฟล็อกในน้ำ ของแบบจำลองน้ำ (แยกจาก bio.js ต่อ 96 กลุ่ม 3) — พฤติกรรมเหมือนเดิมทุกประการ ตรวจด้วย server/bioGolden.js
// สัญญา: step(s, e, U) อ่านสถานะน้ำ s + สภาพแวดล้อมรอบนี้ e + ตัวช่วย U แล้วคืน "การไหล" ให้ตัวกลางใน bio.js บวกเข้าถังกลาง (โมดูลนี้ไม่แก้ s.bw เอง — ตัวกลางอัปเดตพร้อมถังอื่นตอนท้ายก้าว)
(function (root) {
  'use strict';
  // ตัวคูณสภาพแวดล้อมของแบคทีเรีย (อุณหภูมิ ออกซิเจน pH ความเค็ม) — โมดูลอื่น (ก้นบ่อ วัสดุถังผสม) ใช้ร่วมผ่านค่า envW ที่โมดูลนี้คืนให้
  const bacEnv = (T, DO, pH, sal) => Math.pow(2, (T - 28) / 10) * (DO / (0.5 + DO)) * (1 / (1 + Math.exp(-(pH - 6.0) * 2))) * (1 / (1 + Math.exp((pH - 9.8) * 2))) * (sal > 45 ? 0.3 : 1);
  // 3 ส่วน: ที่อยู่อาศัย = พื้นผิวฟล็อก/ซากอินทรีย์/แพลงก์ตอน • อาหาร = ซากอินทรีย์ • สภาพแวดล้อม = อุณหภูมิ pH ออกซิเจน ความเค็ม
  // ถังของโมดูลนี้: s.bw • e = { h, T, pH, sal, Pt, bacillus(CFU/มล.), grazeBw(ที่แพลงก์ตอนสัตว์กิน จากโมดูล zoo), F }
  // คืน { dBw, boost(ตัวเสริมจากบาซิลลัส), envW(ตัวคูณสภาพแวดล้อม — ส่งต่อให้โมดูลอื่น), resp(มก.O₂/ล./ชม.), dDet, dTan, dPo4 }
  const M = { id: 'floc', bacEnv, step(s, e, U) {
    const h = e.h, T = e.T, pH = e.pH, sal = e.sal, Pt = e.Pt, grazeBw = e.grazeBw, F = e.F, O2C = U.O2C, c = { bacillus: e.bacillus };
    const boost = 1 + 1.5 * (c.bacillus || 0) / ((c.bacillus || 0) + 2e5), envW = bacEnv(T, s.do, pH, sal), hab = 0.5 + 3 * s.det + 1.5 * Pt + 0.03 * s.turb;
    let dBw = 0, dDet = 0, dTan = 0, dPo4 = 0, resp = 0;
    if (e.off) return { dBw: 0, boost, envW, resp: 0, dDet: 0, dTan: 0, dPo4: 0 };   // โมดูลถูกปิด: ไม่โต/ไม่กินซาก แต่ยังคืน boost/envW ให้โมดูลอื่น (ก้นบ่อ วัสดุถังผสม) ใช้ต่อ
    { const S = s.det, mu0 = 0.30 * S / (2 + S) * envW * Math.max(0, 1 - s.bw / hab); let q = mu0 * s.bw / 0.35 * boost, mu = mu0 * s.bw; const sc = q * h > 0 ? Math.min(1, 0.5 * (s.det + 1e-9) / (q * h)) : 1; q *= sc; mu *= sc;
      dBw = mu - 0.01 * s.bw - grazeBw; F('bacEat', q); F('bacResp', q - mu + 0.006 * s.bw); dDet += -q + 0.004 * s.bw; resp += (q - mu + 0.006 * s.bw) * O2C; dTan += q / 8 - mu / 5 + s.bw * (0.01 / 5 - 0.004 / 8); dPo4 += q / 100 - mu / 40; }
    return { dBw, boost, envW, resp, dDet, dTan, dPo4 };
  } };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else (root.BioMod = root.BioMod || {})['floc'] = M;
})(typeof window !== 'undefined' ? window : globalThis);
