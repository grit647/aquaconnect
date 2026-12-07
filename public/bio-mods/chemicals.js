// โมดูล สารเคมีฆ่าเชื้อ/คุมแพลงก์ตอน + ความจำปูนช็อก + โครเมียม ของแบบจำลองน้ำ (แยกจาก bio.js ต่อ 89 ขั้น 2 กลุ่ม 1) — พฤติกรรมเหมือนเดิมทุกประการ ตรวจด้วย server/bioGolden.js
// สัญญา: step(s, e, U) อ่านสถานะน้ำ s + สภาพแวดล้อมรอบนี้ e + ตัวช่วย U แล้วคืน "การไหล" ให้ตัวกลางใน bio.js บวกเข้าถังกลาง (โมดูลแก้ได้เฉพาะถังของตัวเอง)
(function (root) {
  'use strict';
  // ---------- สารเคมีฆ่าเชื้อ/คุมแพลงก์ตอน (กฎสารเคมี: ฆ่าเชื้อ + จัดการปริมาณแพลงก์ตอน) ----------
  // ความเข้มข้นเป็น มก./ล. ของ "สารออกฤทธิ์" (cl = คลอรีนอิสระ Cl₂, mn = KMnO₄, io = ไอโอดีนอิสระ, bk = BKC, hp = H₂O₂)
  // ค่าทั้งหมดเป็นค่าประมาณจากเอกสารการใช้ในบ่อกุ้ง/ฟาร์มเพาะเลี้ยง ไม่ใช่ตารางผลิตภัณฑ์จริง — act = สัดส่วนสารออกฤทธิ์ในผลิตภัณฑ์ทั่วไป
  // lc = ความเข้มข้นที่กุ้งเริ่มตายราวครึ่งใน ~4 วัน (LC50-96h) • dem = มก.สารเคมีที่ใช้ต่อ มก.สารที่ถูกออกซิไดซ์ • kb = สลายตัวเองต่อชม. (แสง/อุณหภูมิ) • ks = อัตราทำปฏิกิริยากับสารในน้ำ (ต่อชม. ต่อ มก./ล.)
  // k = อัตราฆ่า (ต่อชม. ต่อ มก./ล.) ของแต่ละกลุ่ม: bw แบคทีเรียฟล็อก • nit ไนตริไฟเออร์ • vib วิบริโอ/เชื้อก่อโรค • dia/grn/cya/din แพลงก์ตอนพืช • cop/rot แพลงก์ตอนสัตว์ • larv ตัวอ่อนสัตว์หน้าดิน
  const CHEMX = {
    cl: { name: 'คลอรีน (แคลเซียมไฮโปคลอไรต์ 65%)', act: 0.65, lc: 0.15, o2: 0, dem: { tan: 7.6, no2: 5.0, det: 2.5 }, kb: 0.06, ks: { tan: 0.45, no2: 0.45, det: 0.12 },
      k: { bw: 1.5, nit: 2.0, vib: 2.0, dia: 0.5, grn: 0.5, cya: 0.5, din: 0.6, cop: 1.0, rot: 1.0, larv: 0.8 } },
    mn: { name: 'ด่างทับทิม (โพแทสเซียมเปอร์แมงกาเนต)', act: 1.0, lc: 2.5, o2: 0, dem: { tan: 0, no2: 3.4, det: 2.0 }, kb: 0.04, ks: { no2: 0.15, det: 0.04 },
      k: { bw: 0.05, nit: 0.08, vib: 0.1, dia: 0.1, grn: 0.1, cya: 0.12, din: 0.14, cop: 0.15, rot: 0.15, larv: 0.1 } },
    io: { name: 'ไอโอดีน (โพวิโดนไอโอดีน PVP-I 10% = ไอโอดีนอิสระ ~1%)', act: 0.01, lc: 8, o2: 0, dem: { tan: 0, no2: 0, det: 1.0 }, kb: 0.05, ks: { det: 0.05 },
      k: { bw: 1.0, nit: 0.6, vib: 1.5, dia: 0.012, grn: 0.012, cya: 0.015, din: 0.02, cop: 0.04, rot: 0.04, larv: 0.04 } },
    bk: { name: 'BKC (เบนซาลโคเนียมคลอไรด์ 50%)', act: 0.5, lc: 2.0, o2: 0, dem: { tan: 0, no2: 0, det: 0 }, kb: 0.006, ks: { det: 0.002 },
      k: { bw: 2.0, nit: 2.5, vib: 3.0, dia: 0.8, grn: 0.5, cya: 1.2, din: 1.5, cop: 1.5, rot: 1.5, larv: 1.0 } },
    hp: { name: 'ไฮโดรเจนเปอร์ออกไซด์ (H₂O₂ 35%)', act: 0.35, lc: 30, o2: 0.47, dem: { tan: 0, no2: 2.4, det: 5.3 }, kb: 0.10, ks: { no2: 0.05, det: 0.05 },
      k: { bw: 0.02, nit: 0.02, vib: 0.06, dia: 0.008, grn: 0.006, cya: 0.12, din: 0.05, cop: 0.01, rot: 0.01, larv: 0.01 } }
  };
  function chemStep(s, c, dtSec, U) {   // U = { clamp, q10, DOsat }
    const clamp = U.clamp, q10 = U.q10, DOsat = U.DOsat;   // ฆ่าเชื้อ/แพลงก์ตอน + ออกซิไดซ์สารในน้ำ + สลายตัว (เรียกก่อนรอบคำนวณหลักของ step)
    if (!s.chem) s.chem = { cl: 0, mn: 0, io: 0, bk: 0, hp: 0 }; const ch = s.chem; let any = false;
    for (const id in CHEMX) { if (!(ch[id] > 1e-9)) ch[id] = 0; else any = true; } if (!any || !(dtSec > 0)) return;
    const n = clamp(Math.ceil(dtSec / 600), 1, 36), h = dtSec / 3600 / n, T = c.T == null ? 28 : c.T, fT = q10(T, 25, 2), sal = c.sal || 0;
    for (let it = 0; it < n; it++) {
      const kill = { bw: 0, nit: 0, vib: 0, dia: 0, grn: 0, cya: 0, din: 0, cop: 0, rot: 0, larv: 0 };
      for (const id in CHEMX) { const cc = ch[id]; if (!(cc > 0)) continue; const X = CHEMX[id], eff = id === 'bk' ? 1 / (1 + 0.015 * s.turb + 0.05 * s.det) : 1; for (const g in kill) kill[g] += cc * eff * X.k[g]; }
      let dead = 0, b0;   // ชีวมวลที่ตาย กลายเป็นซากอินทรีย์ (ย่อยแล้วใช้ออกซิเจน/ปล่อยแอมโมเนียตามปกติของแบบจำลอง)
      for (const g of ['dia', 'grn', 'cya', 'din']) { b0 = s.phy[g]; s.phy[g] = Math.max(1e-6, b0 * Math.exp(-kill[g] * h)); dead += b0 - s.phy[g]; }
      for (const g of ['cop', 'rot']) { b0 = s.zoo[g]; s.zoo[g] = Math.max(1e-6, b0 * Math.exp(-kill[g] * h)); dead += b0 - s.zoo[g]; }
      b0 = s.bw; s.bw = Math.max(1e-4, b0 * Math.exp(-kill.bw * h)); dead += b0 - s.bw;
      s.aob = Math.max(1e-5, s.aob * Math.exp(-kill.nit * h)); s.nob = Math.max(1e-5, s.nob * Math.exp(-kill.nit * h));
      s.vib *= Math.exp(-kill.vib * h); s.ems *= Math.exp(-kill.vib * h);
      if (s.larv) { s.larv.poly *= Math.exp(-kill.larv * h); s.larv.mol *= Math.exp(-kill.larv * h); }
      s.det += dead;
      for (const id in CHEMX) {   // สลายตัว + ทำปฏิกิริยากับแอมโมเนีย/ไนไตรท์/อินทรีย์ในน้ำ (ออกซิไดซ์สารเหล่านั้นออกไป)
        const c0 = ch[id]; if (!(c0 > 0)) continue; const X = CHEMX[id], S = { tan: s.tan, no2: s.no2, det: s.det }, w = {}; let lam = X.kb * fT;
        for (const sub in X.ks) { w[sub] = X.ks[sub] * S[sub]; lam += w[sub]; }
        const c1 = c0 * Math.exp(-lam * h), used = c0 - c1; ch[id] = c1 < 1e-9 ? 0 : c1;
        for (const sub in w) { const dm = X.dem[sub]; if (!(dm > 0)) continue; const rem = Math.min(S[sub], used * (w[sub] / lam) / dm); if (sub === 'tan') s.tan -= rem; else if (sub === 'no2') { s.no2 -= rem; s.no3 += rem; } else s.det -= rem; }
        if (X.o2 > 0) s.do = Math.min(s.do + used * X.o2, DOsat(T, sal) * 1.5);   // H₂O₂ สลายให้ออกซิเจน
      }
    }
  }
  // ดัชนีความเป็นพิษต่อกุ้ง = Σ ความเข้มข้น ÷ LC50-96h (1.0 = กุ้งเริ่มตายราวครึ่งใน ~4 วัน)
  const CR_LC = 20;   // มก./ล. โครเมียม(VI) ที่กุ้งเริ่มตายราวครึ่งใน ~4 วัน — ค่าประมาณของ Claude (ยังไม่มีข้อมูลจริงของกุ้งขาวที่ใช้ยืนยัน) ใช้กับโลหะหนักจากปูนซีเมนต์
  function chemTox(s) { let t = (s.cr || 0) / CR_LC; if (s.chem) for (const id in CHEMX) t += (s.chem[id] || 0) / CHEMX[id].lc; return t; }
  // ความจำปูนช็อก 3 วัน (chemMem) + Cr(VI) สลายช้า — เรียกในรอบคำนวณหลักของ step ทุกก้าวย่อย • e = { h, pH, chemShock }
  function slow(s, e) {
    const h = e.h;
    s.chemMem = Math.min(1, Math.max(0, s.chemMem - h / 72) + ((e.chemShock || e.pH > 10) ? 1 : 0) * Math.min(1, h));
    if (s.cr > 0) s.cr *= Math.exp(-h * 0.693 / (10 * 24));   // Cr(VI) ถูกรีดิวซ์โดยสารอินทรีย์/เหล็ก + ดูดซับตะกอน ครึ่งชีวิต ~10 วัน (ค่าประมาณ)
  }
  const M = { id: 'chemicals', CHEMX, CR_LC, step: chemStep, tox: chemTox, slow };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else (root.BioMod = root.BioMod || {})['chemicals'] = M;
})(typeof window !== 'undefined' ? window : globalThis);
