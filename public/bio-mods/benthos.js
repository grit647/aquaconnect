// โมดูล สัตว์หน้าดิน ของแบบจำลองน้ำ (แยกจาก bio.js ต่อ 89 ขั้น 2) — พฤติกรรมเหมือนเดิมทุกประการ ตรวจด้วย server/bioGolden.js
// สัญญา: step(s, e, U) อ่านสถานะน้ำ s + สภาพแวดล้อมรอบนี้ e + ตัวช่วย U แล้วคืน "การไหล" ให้ตัวกลางใน bio.js บวกเข้าถังกลาง (โมดูลแก้ได้เฉพาะถังของตัวเอง)
(function (root) {
  'use strict';
  // สัตว์หน้าดิน (ต่อ ตร.ม.): หนอนทะเล หอย หนอนแดง/แมลง • ถังของโมดูลนี้: s.ben s.rs(เมล็ดสุ่มวางไข่)
  // e = { h, z, sal, pH, hour, aerKw, floorOrgGm2 } • คืน { benResp(ก.O₂/ตร.ม./ชม.), benFeed, benGC(ก.C/ตร.ม./ชม. โต/ตาย), cExt(มก.C/ล. แมลงวางไข่ = ทางเข้านอกระบบ) }
  const M = { id: 'benthos', step(s, e, U) {
    const h = e.h, z = e.z, sal = e.sal, pH = e.pH, clamp = U.clamp, salWin = U.salWin, O2C = U.O2C, c = { hour: e.hour, aerKw: e.aerKw, floorOrgGm2: e.floorOrgGm2 };
    /* หนอนแดง/แมลงน้ำ (เจ้าของสั่ง 2026-12-15): วางไข่ 18:00–21:00 เท่านั้น ; เครื่องตีน้ำ/กระแสน้ำแรง = ไม่ค่อยวางไข่ (เครื่องตีน้ำ ~0.75 กิโลวัตต์/ไร่ เหลือ ~30% ยิ่งแรงยิ่งน้อย) ; กุ้งเกิน 150 กก./ไร่ เริ่มเกิดน้อยลง (300 → 50%, 600 → 25%) */
    const kwRai = (e.area > 0 ? (c.aerKw || 0) * 1600 / e.area : (c.aerKw > 0 ? 0.75 : 0)), aerSup = 1 / (1 + 3 * kwRai), yieldSup = 1 / (1 + Math.max(0, (e.kgRai || 0) - 150) / 150), recSup = aerSup * yieldSup; let benResp = 0, benFeed = 0, benGC = 0, cExt = 0;
    { const food = s.bot.org + 0.45 * (c.floorOrgGm2 || 0), lowDO = s.do < 2 ? clamp((2 - s.do) / 2, 0, 1) : 0, hr = c.hour == null ? 12 : c.hour, night = hr >= 18 && hr < 21 ? 1 : 0;
        const spec = {
          poly: { mgC: 5, r: 0.0050, K: 3000, d: 0.0015, fs: salWin(sal, 5, 45, [12, 32]), fpH: 1 / (1 + Math.exp((pH - 9.3) * 3)) },
          mol: { mgC: 8, r: 0.0020, K: 1500, d: 0.0015, fs: salWin(sal, 8, 45, [15, 32]), fpH: 1 / (1 + Math.exp((pH - 9.2) * 3)) },
          chi: { mgC: 1.2, r: 0.0060, K: 8000, d: 0.0015, fs: sal < 8 ? 1 : clamp(1 - (sal - 8) / 8, 0.02, 1), fpH: 1 / (1 + Math.exp((pH - 9.3) * 3)) }
        };
        for (const k in spec) { const sp = spec[k], N = s.ben[k], Kf = sp.K * food / (food + 10), fenv = sp.fs * sp.fpH * (1 - lowDO);
          const dN = N * (sp.r * fenv * (k === 'chi' ? recSup : 1) * Math.max(0, 1 - N / Math.max(1, Kf)) - sp.d - 0.05 * lowDO - 0.02 * (1 - sp.fs) - 0.05 * (1 - sp.fpH)); s.ben[k] = Math.max(0, N + dN * h); benGC += (s.ben[k] - N) / h * sp.mgC / 1000;
          benResp += s.ben[k] * sp.mgC * 0.002 * O2C / 1000; const ing = s.ben[k] * sp.mgC * 0.01 / 1000; benFeed += ing; }
        // หนอนแดง/แมลง: แม่แมลงมาวางไข่เอง (สุ่ม) — เฉพาะน้ำจืด-กร่อยอ่อน, pH ไม่สูงเกิน, ไม่มีปูนช็อก/สารเคมีตกค้าง, ออกซิเจนพอ, ช่วงเย็น-กลางคืน, เครื่องตีน้ำรบกวน
        const lay = (sal < 8 ? 1 : clamp(1 - (sal - 8) / 8, 0, 1)) * (1 / (1 + Math.exp((pH - 9.3) * 3))) * (1 - clamp(s.chemMem, 0, 1)) * (s.do > 3 ? 1 : 0.2) * night * recSup * clamp(food / (food + 5), 0, 1);
        s.rs = (Math.imul(s.rs, 1664525) + 1013904223) >>> 0; const u = s.rs / 4294967296;
        if (u < lay * 1.4 * h) { s.rs = (Math.imul(s.rs, 1664525) + 1013904223) >>> 0; const add = 5 + 40 * (s.rs / 4294967296); s.ben.chi += add; cExt += add * 1.2 / 1000 / z; } }   // แมลงวางไข่ = คาร์บอนเข้าจากภายนอก (บันทึกเป็นทางเข้า)
    return { benResp, benFeed, benGC, cExt };
  } };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else (root.BioMod = root.BioMod || {})['benthos'] = M;
})(typeof window !== 'undefined' ? window : globalThis);
