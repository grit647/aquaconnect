// ค่าสำหรับแสดงผล (view) และสีน้ำ (waterColor) ของแบบจำลองน้ำ (แยกจาก bio.js ต่อ 98) — ไม่กระทบการคำนวณ พฤติกรรมเหมือนเดิมทุกประการ ตรวจด้วย server/bioGolden.js + bioTest.js
// ใช้แบบ make(deps): bio.js ส่งตัวช่วยที่ต้องใช้ให้ (PHY, ZOO, chemTox, nh3Frac, DOsat) แล้วได้ { view, waterColor, WCOL } กลับไป
(function (root) {
  'use strict';
  function make(D) {
    const PHY = D.PHY, ZOO = D.ZOO, chemTox = D.chemTox, nh3Frac = D.nh3Frac, DOsat = D.DOsat;
    function view(s, c) {
      const out = { chem: s.chem ? { cl: s.chem.cl || 0, mn: s.chem.mn || 0, io: s.chem.io || 0, bk: s.chem.bk || 0, hp: s.chem.hp || 0 } : { cl: 0, mn: 0, io: 0, bk: 0, hp: 0 }, tox: chemTox(s), do: s.do, tan: s.tan, no2: s.no2, no3: s.no3, po4: s.po4, det: s.det, phy: {}, zoo: {}, ben: s.ben, urea: s.urea, sug: s.sug, cit: s.cit, bw: s.bw, vib: s.vib, ems: s.ems, aob: s.aob, nob: s.nob, botOrg: s.bot.org };
      let Pt = 0; for (const k in PHY) { out.phy[k] = s.phy[k] * 1e6 / PHY[k].pgC; Pt += s.phy[k]; }   // เซลล์/มล.
      for (const k in ZOO) out.zoo[k] = s.zoo[k] / 0.002 / 1000 * 1000 / 1;   // ตัว/ล. (โคพีพอด/โรติเฟอร์ ≈ 2 µg C ต่อตัว → มก.C/ล. ÷ 0.002)
      out.dye = s.dye || 0; out.cr = s.cr || 0; out.kd = 0.8 + 0.7 * Pt + 0.3 * s.det + 0.04 * s.turb + out.dye;
      out.secchiRaw = 1.7 / out.kd * 100;   // ซม. (พื้นฐานน้ำบ่อดิน 0.8/ม. = ตะกอนดินแขวนลอย/สีน้ำ + แพลงก์ตอน + ซากอินทรีย์)
      const dep = c && c.depth > 0 ? c.depth * 100 : 1e9; out.secchi = Math.min(out.secchiRaw, dep); out.secchiBottom = out.secchiRaw >= dep;   // เห็นแผ่นวัดได้ไม่เกินความลึกน้ำ: ถ้าใสกว่านั้น = มองเห็นถึงก้นบ่อ
      const T = c && c.T != null ? c.T : 28, pH = c && c.pH != null ? c.pH : 8; out.nh3 = s.tan * nh3Frac(pH, T); out.sat = DOsat(T, c && c.sal || 0); out.Pt = Pt;
      if (s.age && Pt > 0) { const e = [3, 7, 12, 18, 21], st = [0, 0, 0, 0, 0]; for (const k in s.age) { const a = s.age[k], w = (s.phy[k] || 0) / Pt; let j = 0; for (let i = 0; i < a.length; i++) { if (i >= e[j]) j++; st[j] += a[i] * w * 100; } } out.ageStages = st; out.foam = Object.assign({ w: 0, g: 0, b: 0 }, s.foam); }
      return out;
    }

    // ---------- สีน้ำ: ผสมสีของแพลงก์ตอนแต่ละกลุ่มตามสัดส่วนมวล + ความเข้มตามปริมาณ + ตะกอนดินขุ่น ----------
    const WCOL = { dia: [150, 115, 45], grn: [70, 170, 60], cya: [28, 125, 105], din: [150, 70, 40], clear: [90, 165, 175], clay: [175, 145, 105] };
    function waterColor(v, s) {
      const P = s.phy, Pt = P.dia + P.grn + P.cya + P.din, a = 1 - Math.exp(-Pt / 2.2), ac = s.turb / (s.turb + 70) * 0.8; let rgb = [0, 0, 0], top = 'grn', tp = -1;
      for (const k in P) { const sh = Pt > 0 ? P[k] / Pt : 0; for (let i = 0; i < 3; i++) rgb[i] += WCOL[k][i] * sh; if (sh > tp) { tp = sh; top = k; } }
      const mix = (x, y, t) => [0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t), m1 = mix(WCOL.clear, rgb, a), fin = mix(m1, WCOL.clay, ac).map(Math.round);
      const inten = a < 0.15 ? 'ใส' : a < 0.4 ? 'อ่อน' : a < 0.7 ? 'ปานกลาง' : 'เข้มจัด', nm = { dia: 'น้ำตาลทอง (ไดอะตอม)', grn: 'เขียวสด (สาหร่ายเขียว)', cya: 'เขียวเข้ม/แกมน้ำเงิน (ไซยาโนแบคทีเรีย)', din: 'น้ำตาลแดง/สีชา (ไดโนแฟลเจลเลต)' };
      let name; if (ac > 0.45 && ac > a * 0.8) name = 'ขุ่นเหลืองน้ำตาล (ตะกอนดิน)'; else if (a < 0.15) name = 'ใส (ฟ้าอมเขียวอ่อน)'; else if (tp < 0.5) name = 'เขียวอมน้ำตาล (แพลงก์ตอนผสม) • ' + inten; else name = nm[top] + ' • ' + inten;
      return { rgb: fin, name, intensity: a, clay: ac, top, share: tp };
    }

    return { view, waterColor, WCOL };
  }
  const P = { make };
  if (typeof module !== 'undefined' && module.exports) module.exports = P; else (root.BioPart = root.BioPart || {})['display'] = P;
})(typeof window !== 'undefined' ? window : globalThis);
