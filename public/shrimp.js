// กุ้งรายตัว (AquaConnect /sim) — ประชากรกุ้งหลักแสนตัว เก็บเป็น TypedArray แยกคอลัมน์ (ไม่กินแรม) ประมวลผลเป็นชุดๆ (time-slicing)
// ลำดับสมองกุ้ง: หนีตาย (ออกซิเจนต่ำ/น้ำเสีย) ➔ ลอกคราบ ➔ หาอาหาร ➔ พักผ่อน • การกินตามสายพันธุ์จากตารางมาตรฐาน (ชีต excel1.4pro DATA) • การโตตามเส้นอ้างอิงกรมประมง
// ตารางมาตรฐานเป็นข้อมูลใช้คำนวณหลังบ้านเท่านั้น — เกมไม่แสดงให้ผู้เล่นเห็น (ผู้เลี้ยงต้องรู้เอง) • เทสต์: node server/shrimpTest.js
(function (root) {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  // ---------- ข้อมูลมาตรฐาน (จากชีตของเจ้าของ) ----------
  // ตารางอาหารมาตรฐานกลาง (std) ตาม Feed App กรมประมง (ชีต DATA): ปริมาณอาหาร กก./แสนตัว/วัน ของวันที่ 1–120 หลังปล่อย (คู่กับน้ำหนัก REF ด้านล่าง)
  // สายพันธุ์ = std × pct/100 ("เทียบ feed" ในชีต; ซายอควา = 100) — ปรับ pct ได้จากหลังบ้านแอดมิน (/admin → จำลองเลี้ยงกุ้ง) เก็บบนเซิร์ฟเวอร์
  const FEED_STD = [0.33, 0.72, 1.14, 1.59, 2.05, 2.52, 3.00, 3.49, 3.99, 4.50, 5.01, 5.53, 6.06, 6.59, 7.13, 7.67, 8.21, 8.76, 9.32, 9.88, 10.44, 11.01, 11.58, 12.15, 12.72, 13.30, 13.89, 14.47, 15.06, 15.65, 16.24, 16.84, 17.44, 18.04, 18.64, 19.25, 19.86, 20.47, 21.08, 21.69, 22.31, 22.93, 23.55, 24.17, 24.80, 25.42, 26.05, 26.68, 27.31, 27.95, 28.58, 29.22, 29.86, 30.50, 31.14, 31.79, 32.43, 33.08, 33.72, 34.37, 35.03, 35.68, 36.33, 36.99, 37.64, 38.30, 38.96, 39.62, 40.28, 40.95, 41.60, 42.28, 42.94, 43.61, 44.28, 44.95, 45.62, 46.30, 46.97, 47.65, 48.32, 49.00, 49.68, 50.36, 51.04, 51.72, 52.41, 53.09, 53.78, 54.46, 55.15, 55.84, 56.53, 57.22, 57.91, 58.60, 59.30, 59.99, 60.69, 61.38, 62.08, 62.78, 63.48, 64.18, 64.88, 65.58, 66.28, 66.99, 67.69, 68.40, 69.10, 69.81, 70.52, 71.23, 71.94, 72.65, 73.36, 74.07, 74.78, 75.50];
  const STRAINS = {
    cpf: { name: 'CPF', pct: 150 }, tpp: { name: 'ไทยแปซิฟิก', pct: 110 }, sis: { name: 'SIS', pct: 110 }, cb: { name: 'CB line', pct: 105 }, sai: { name: 'ซายอควา', pct: 100 },
    bur: { name: 'บูรพา', pct: 90 }, api: { name: 'API', pct: 70 }, bdsb: { name: 'BDS บาลานซ์', pct: 90 }, bdsp: { name: 'BDS พรีเมียม', pct: 110 }, other: { name: 'อื่นๆ', pct: 90 }
  };
  const NAT_N = 0.45 / 5.7;   // ก.N ต่อ ก.อาหารธรรมชาติ (แห้ง): คาร์บอน ~45% ของน้ำหนักแห้ง (ค่าประมาณทั่วไป ไม่ได้ยืนยันกับเอกสารเฉพาะ) ÷ C:N 5.7 ที่แบบจำลองใช้กับแพลงก์ตอน
  const FCE = 1.0;   // กรัมน้ำหนักตัวที่เพิ่ม ต่อกรัมอาหารที่กิน (รวมอาหารธรรมชาติ) — ตาราง Feed App กรมประมงให้อาหาร/ADG ≈ 1.0–1.1 ที่กุ้งโต จึงตั้ง 1.0 (เดิม 0.8 ทำให้ตาราง std โตไม่ถึงเส้นอ้างอิง)
  const GROWTH_CAL = 1.08;   // ชดเชยเวลาตัวนิ่ม/ลอกคราบที่ไม่โต (~6%) และความเหลื่อมของเส้นอ้างอิง ให้กุ้ง 100% ที่น้ำดีอาหารพอโตตามเส้น REF (เจ้าของ 2026-11-30: ในเกมโตช้าเกินไป)
  const PCT_DEFAULT = {}; Object.keys(STRAINS).forEach((k) => { PCT_DEFAULT[k] = STRAINS[k].pct; });
  // ค่าตั้งต่อสายพันธุ์ (หลังบ้านแอดมิน → จำลองเลี้ยงกุ้ง → เลือกสายพันธุ์): feed = ความต้องการกิน % เทียบตาราง std • growth = ศักยภาพการโต % • sens = ความไวต่อสภาพแวดล้อม (พลังชีวิตลดเร็วแค่ไหน) % • molt = ความถี่ลอกคราบ % — 100 = เท่ามาตรฐาน
  // ค่าเริ่มต้นของ 3 ตัวหลังคำนวณจาก feed เดิม (growth = feed, sens = feed^0.7, molt = feed^0.3) แล้วแอดมินแยกปรับได้อิสระ
  const CFG_DEFAULT = {}; Object.keys(STRAINS).forEach((k) => { const f = STRAINS[k].pct, S0 = STRAINS[k]; S0.gro = f; S0.sen = Math.round(1000 * Math.pow(f / 100, 0.7)) / 10; S0.mol = Math.round(1000 * Math.pow(f / 100, 0.3)) / 10; S0.hab = 100; S0.dig = 50; S0.eat = k === 'cpf' ? 30 : 40; S0.nat = 100; S0.spd = 100; CFG_DEFAULT[k] = { feed: f, growth: S0.gro, sens: S0.sen, molt: S0.mol, hab: 100, dig: 50, eat: S0.eat, nat: 100, spd: 100 }; });   // eat = ความหิวขั้นต่ำ (%) ที่กุ้งสายพันธุ์นี้เริ่มกิน (หิว = 100 − อาหารในลำไส้ %): ค่าเดิมของทุกสายพันธุ์ 40 (กินเมื่อลำไส้ < 60%) • CP ตั้ง 30 (กินง่าย แม้หิวแค่ 30% — ลำไส้ < 70%)   // hab = พื้นที่อาศัยในน้ำ: ความสูงสูงสุดที่กุ้งสายพันธุ์นี้ขึ้นไปอยู่ได้ (% ของความลึก จากพื้นขึ้นมา; 100 = ทั้งคอลัมน์น้ำ เช่น CP)
  function setCfg(o) { if (!o) return; const ck = (v, lo, hi, cur) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : cur; }; Object.keys(STRAINS).forEach((k) => { const c = o[k]; if (!c) return; const S0 = STRAINS[k]; S0.pct = ck(c.feed, 10, 300, S0.pct); S0.gro = ck(c.growth, 10, 300, S0.gro); S0.sen = ck(c.sens, 20, 300, S0.sen); S0.mol = ck(c.molt, 30, 300, S0.mol); S0.hab = ck(c.hab, 10, 100, S0.hab); S0.dig = ck(c.dig, 0, 100, S0.dig); S0.eat = ck(c.eat, 5, 90, S0.eat); S0.nat = ck(c.nat, 0, 150, S0.nat); S0.spd = ck(c.spd, 100, 300, S0.spd); }); }
  function setPct(o) { if (!o) return; Object.keys(STRAINS).forEach((k) => { const n = Number(o[k]); if (Number.isFinite(n) && n >= 10 && n <= 300) STRAINS[k].pct = n; }); }
  // เส้นการโตอ้างอิง (วันที่ 1–120 หลังปล่อย PL → น้ำหนักเฉลี่ย กรัม) — ตาราง Feed App กรมประมง ในชีต
  const REF = [0.01, 0.04, 0.07, 0.12, 0.17, 0.24, 0.31, 0.39, 0.47, 0.57, 0.67, 0.77, 0.89, 1.01, 1.13, 1.27, 1.4, 1.55, 1.7, 1.86, 2.02, 2.18, 2.36, 2.54, 2.72, 2.91, 3.1, 3.3, 3.51, 3.71, 3.93, 4.15, 4.37, 4.6, 4.84, 5.08, 5.32, 5.57, 5.82, 6.08, 6.34, 6.61, 6.88, 7.16, 7.44, 7.72, 8.01, 8.31, 8.6, 8.91, 9.21, 9.53, 9.84, 10.16, 10.49, 10.82, 11.15, 11.48, 11.83, 12.17, 12.52, 12.87, 13.23, 13.59, 13.96, 14.33, 14.7, 15.08, 15.46, 15.85, 16.24, 16.63, 17.03, 17.43, 17.83, 18.24, 18.66, 19.07, 19.49, 19.92, 20.35, 20.78, 21.21, 21.65, 22.1, 22.54, 22.99, 23.45, 23.94, 24.37, 24.83, 25.3, 25.78, 26.25, 26.73, 27.22, 27.7, 28.19, 28.69, 29.19, 29.69, 30.19, 30.7, 31.21, 31.73, 32.25, 32.77, 33.3, 33.83, 34.36, 34.9, 35.44, 35.98, 36.53, 37.08, 37.63, 38.19, 38.75, 39.31, 39.88];
  // ADG อ้างอิง (กรัม/วัน) ที่น้ำหนัก w: ความชันของเส้นอ้างอิงรอบน้ำหนักนั้น
  function adgRef(w) {
    if (w >= REF[REF.length - 1]) return 0.55 * Math.pow(REF[REF.length - 1] / w, 0.8);   // เกิน 40 กรัม: โตช้าลงเรื่อยๆ (ค่าประมาณ)
    let lo = 0, hi = REF.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (REF[m] <= w) lo = m; else hi = m; } return Math.max(0.004, REF[Math.min(REF.length - 1, lo + 1)] - REF[lo]);
  }
  // ความอยากอาหาร (กรัม/ตัว/วัน) ตามสายพันธุ์และน้ำหนัก: ≥1 กรัมใช้ตารางของสายพันธุ์ (กก./แสน/วัน × 0.01) • <1 กรัมใช้ % น้ำหนักตัวของกรมประมง ปรับสัดส่วนตามสายพันธุ์
  function appetite(strain, w) {   // กรัม/ตัว/วัน = std ที่น้ำหนัก w (ไล่ตามตาราง REF↔FEED_STD) × pct สายพันธุ์/100
    const m = (STRAINS[strain] || STRAINS.other).pct / 100, n = REF.length;
    if (w >= REF[n - 1]) return FEED_STD[n - 1] * 0.01 * (w / REF[n - 1]) * m;   // เกิน 40 กรัม: คง %Feed ท้ายตาราง (~1.9% ของน้ำหนักตัว)
    if (w <= REF[0]) return FEED_STD[0] * 0.01 * (w / REF[0]) * m;
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const k = (lo + hi) >> 1; if (REF[k] <= w) lo = k; else hi = k; }
    const f = (w - REF[lo]) / (REF[lo + 1] - REF[lo]); return (FEED_STD[lo] + (FEED_STD[lo + 1] - FEED_STD[lo]) * f) * 0.01 * m;
  }
  // ตัวคูณความเร็วกินตามขนาดเม็ดเทียบขนาดตัว (เจ้าของแก้แนวคิด 2026-12-14): เม็ดใหญ่เกิน → กุ้งอุ้มไปแทะได้ แต่ใช้เวลากินนานต่อเม็ด → กินช้าลง (ไม่ใช่กินไม่ได้) ; เม็ดเล็กเกิน → จับไม่ถนัด กินได้ลดลง ; พอดี = 1
  // เม็ดโตสบาย dOpt ≈ (w/0.03)^(1/3) มม. (เดิมใช้เป็นขอบ "ใหญ่เกินปาก" แล้วลดเหลือ 10%) → ใหม่ลดตามอัตราส่วน dOpt/d ต่ำสุด 0.3 ; เม็ดเล็ก: ต่ำกว่า 0.5·w^(1/3) มม. ลดตามอัตราส่วน ต่ำสุด 0.3
  function pelletFactor(w, dmm) { if (!(dmm > 0)) return 1; const ww = Math.max(w, 0.005), dOpt = Math.cbrt(ww / 0.03), dSmall = 0.5 * Math.cbrt(ww); let f = 1; if (dmm > dOpt) f *= clamp(dOpt / dmm, 0.3, 1); if (dmm < dSmall) f *= clamp(dmm / dSmall, 0.3, 1); return f; }
  const molt_days = (w) => 2.5 * Math.pow(Math.max(w, 0.005), 0.45);   // รอบลอกคราบ (วัน): 0.01 g ≈ 0.3 วัน • 1 g ≈ 2.5 • 10 g ≈ 7 • 30 g ≈ 11.5

  // ---------- ประชากร ----------
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function alloc(n) {
    return { n, alive: 0, x: new Float32Array(n), z: new Float32Array(n), w: new Float32Array(n), gut: new Float32Array(n), hp: new Float32Array(n), moltT: new Float32Array(n), pend: new Float32Array(n), gene: new Float32Array(n), st: new Uint8Array(n), ok: new Uint8Array(n), hd: new Float32Array(n), ing: new Float32Array(n), res: new Float32Array(n), y: new Float32Array(n), cond: new Float32Array(n), gill: new Float32Array(n), ant: new Float32Array(n), str: new Float32Array(n), fam: new Int32Array(n).fill(-1), famS: new Float32Array(n), rest: new Float32Array(n), emT: new Float32Array(n) };   // emT = ชั่วโมงที่ไส้ว่างต่อเนื่อง (ใช้ตัดสินว่าเป็นนักล่ากินกันเองไหม) • fam = ช่องที่หากินคุ้นเคยของตัวเอง (-1 = ยังไม่มี) • famS = ความเคยชิน 0–1 • rest = ความกระวนกระวายหาอาหาร 0–1
  }
  // st: 0 = ระหว่างลอกคราบ (กินปกติ) • 1 = ก่อนลอกคราบ (กินน้อยลง) • 2 = ตัวนิ่ม (ลอกคราบแล้ว เปราะบาง)
  function create(o) {
    const n = o.n | 0, rng = mulberry32(o.seed || 1), p = alloc(n); p.strain = o.strain || 'other'; p.rs = (o.seed || 1) >>> 0; p.slices = 1; p.lastT = new Float64Array(256); p.cursor = 0; p.t0 = o.t0 || 0;
    p.stats = { fed: 0, dead: 0, deadStarve: 0, deadDO: 0, deadWater: 0, deadMolt: 0, deadEaten: 0, deadDisease: 0, gain: 0, molts: 0, stocked: n };
    const spots = Array.isArray(o.spots) && o.spots.length ? o.spots : null; let spK = 0, spEnd = 0; if (spots) { const tot = spots.reduce((a, q) => a + (q.n || 0), 0) || 1; let acc = 0; spots.forEach((q) => { acc += (q.n || 0) / tot * n; q.end = acc; }); spots[spots.length - 1].end = n; }   // เจ้าของสั่ง 2026-12-09: กุ้งเริ่มกระจุกตัวรอบจุดที่รถปล่อย
    for (let i = 0; i < n; i++) {
      const g = o.grid, c = pickCellEdge(g, rng, (o.w0 || 0.01) < 0.5); p.x[i] = g.x0 + (c % g.nx) * g.cs + (rng() - 0.5) * g.cs; p.z[i] = g.z0 + Math.floor(c / g.nx) * g.cs + (rng() - 0.5) * g.cs;
      if (spots) { while (spK < spots.length - 1 && i >= spots[spK].end) spK++; const sp = spots[spK]; for (let t = 0; t < 8; t++) { const a1 = Math.max(1e-9, rng()), a2 = rng(), r0 = Math.sqrt(-2 * Math.log(a1)) * 2.6, gx = sp.x + r0 * Math.cos(2 * Math.PI * a2), gz = sp.z + r0 * Math.sin(2 * Math.PI * a2), cx = Math.round((gx - g.x0) / g.cs), cz = Math.round((gz - g.z0) / g.cs); if (cx >= 0 && cx < g.nx && cz >= 0 && cz < g.nz && g.mask[cz * g.nx + cx]) { p.x[i] = gx; p.z[i] = gz; break; } } }
      const u1 = Math.max(1e-9, rng()), u2 = rng(), nz = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      p.gene[i] = clamp(Math.exp(0.12 * nz), 0.6, 1.6);   // ความต่างทางพันธุกรรมแต่ละตัว (ซีวี ~12%)
      p.w[i] = (o.w0 || 0.01) * (0.85 + 0.3 * rng()); p.gut[i] = 0.5; p.hp[i] = 1; p.moltT[i] = molt_days(p.w[i]) * 24 * rng(); p.ok[i] = 1; p.hd[i] = rng() * 6.28; p.cond[i] = 0.8; p.gill[i] = 0.03; p.ant[i] = 1; p.str[i] = 0.05;
    }
    p.alive = n; return p;
  }
  // ระยะจากขอบบ่อ (หน่วยเซลล์) — กุ้งเล็กอาศัยริมขอบ โตขึ้นกระจายทั่วบ่อ
  function edgeMap(g) {
    if (g.edgeD) return g.edgeD; const N = g.N, nx = g.nx, nz = g.nz, d = new Float32Array(N).fill(1e9), q = [];
    for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; const cx = c % nx, cz = (c / nx) | 0; if (cx === 0 || cz === 0 || cx === nx - 1 || cz === nz - 1 || !g.mask[c - 1] || !g.mask[c + 1] || !g.mask[c - nx] || !g.mask[c + nx]) { d[c] = 0; q.push(c); } }
    for (let h = 0; h < q.length; h++) { const c = q[h], cx = c % nx, cz = (c / nx) | 0; for (const nc of [cx > 0 ? c - 1 : -1, cx < nx - 1 ? c + 1 : -1, cz > 0 ? c - nx : -1, cz < nz - 1 ? c + nx : -1]) if (nc >= 0 && g.mask[nc] && d[nc] > d[c] + 1) { d[nc] = d[c] + 1; q.push(nc); } }
    g.edgeD = d; return d;
  }
  function pickCellEdge(g, rng, edge) { const c0 = pickCell(g, rng); if (!edge) return c0; const d = edgeMap(g); let c = c0; for (let t = 0; t < 8; t++) { if (rng() < Math.exp(-d[c] / 3) + 0.08) return c; c = pickCell(g, rng); } return c; }   // ลูกกุ้งปล่อยแล้วอยู่ริมขอบเป็นหลัก
  function pickCell(g, rng) { for (let t = 0; t < 200; t++) { const c = (rng() * g.N) | 0; if (g.mask[c]) return c; } return 0; }
  const rnd = (p) => { p.rs = (Math.imul(p.rs, 1664525) + 1013904223) >>> 0; return p.rs / 4294967296; };

  // ---------- 1 ชุด (slice) ของประชากร ----------
  // env = { grid:{nx,nz,x0,z0,cs,N,mask}, doL (ออกซิเจนรายเซลล์), feed (กรัม/เซลล์ — แก้ไขตรงนี้เมื่อกุ้งกิน), T, sal, pH, nh3, no2, ca, mg, alk, protein (0.38), nat (อาหารธรรมชาติ), risk (โรค ต่อวัน) }
  // dt = วินาทีเกมนับจากรอบก่อนของชุดนี้ • คืนมวลที่ใช้/ปล่อย (o2, tan มก. • det, fed กรัม) — o2/tan/det ขยายเป็นทั้งประชากรแล้ว
  // กฎผลของแอมโมเนีย/ไนไตรท์ (เจ้าของสั่ง 2026-12-15) — ใช้ร่วมกันทั้ง 2 เครื่องยนต์
  // แอมโมเนียรวม (TAN มก./ล. ตามค่าในแผงน้ำ): ≥1.5 → ลอกคราบแข็งช้าลง 30% + กินลด 10% • ≥2 → กุ้งที่กำลังลอกคราบ(ตัวนิ่ม)ตาย + กินลด 20% • ≥3 → + กินลด 30% + พลังชีวิตลด 10%/วัน • ≥4 → กินลด 50%
  // ไนไตรท์: ทนได้ = ความเค็ม÷2 (ความเค็ม 5 → 2.5 ; ความเค็ม 0 → 2) เกินนี้เริ่มส่งผลแบบเดียวกับแอมโมเนีย — ผมสมมติให้ระดับเทียบเท่า = 1.5×(ไนไตรท์÷ทนได้) แล้วใช้ตารางเดียวกัน (เริ่มระดับ 1 ที่ทนได้พอดี) ; ใช้ค่าสูงกว่าระหว่างแอมโมเนียกับไนไตรท์
  /* ด่างเกิน 250 มก./ล. กุ้งเครียด กินลด/โตช้า หนักขึ้นเมื่อความเค็มต่ำกว่า 5 หรือ pH เกิน 8.5 (เจ้าของสั่ง 2026-12-27: คำนวณเบื้องหลัง ไม่แสดง) — ตัวเลขเป็นค่าประมาณของเกม */
  function alkStress(alk, sal, pH) { if (!(alk > 250)) return 1; const k = 1 + (sal < 5 ? 0.5 : 0) + (pH > 8.5 ? 0.5 : 0); return Math.max(0.5, 1 - 0.2 * Math.min(1, (alk - 250) / 250) * k); }
  /* การตายจากแอมโมเนีย (เจ้าของสั่ง 2026-12-25 : ตายช้า ๆ ไม่ฉับพลัน ; TAN 5 จึงตายฉับพลัน ; อิงแอมโมเนียพิษ NH₃ ซึ่งขึ้นกับ pH) — อัตราต่อชั่วโมง เป็นค่าประมาณของผู้พัฒนา ปรับได้
     ตัวลอกคราบ: NH₃ 0.1→1.0 มก./ล. หรือไนไตรท์เทียบเท่า 2→5 = 2%→10% • TAN ≥5 = 50% และกุ้งทุกตัว (massRate) 25% */
  function ammTier(tan, no2, sal, nh3) {
    tan = Number(tan) || 0; no2 = Number(no2) || 0; sal = Number(sal) || 0; const tol = Math.max(2, sal / 2), eq = Math.max(tan, 1.5 * no2 / tol), t = eq >= 4 ? 4 : eq >= 3 ? 3 : eq >= 2 ? 2 : eq >= 1.5 ? 1 : 0;
    const crash = tan >= 5, a = clamp((((Number(nh3) || 0) - 0.1) / 0.9), 0, 1), n = clamp((1.5 * no2 / tol - 2) / 3, 0, 1), slow = (Number(nh3) || 0) >= 0.1 || 1.5 * no2 / tol >= 2;
    return { tier: t, eat: [1, 0.9, 0.8, 0.7, 0.5][t], soft: t >= 1 ? 1.3 : 1, moltRate: crash ? 0.5 : slow ? 0.02 + 0.08 * Math.max(a, n) : 0, massRate: crash ? 0.25 : 0, hpDay: t >= 3 ? 0.1 : 0, eq, tol };
  }
  // ประสิทธิภาพแปลงอาหารเป็นน้ำหนัก (กรัมโต ต่อ กรัมอาหารที่กิน) — เจ้าของสั่ง 2026-12-15: อุดมคติ 1:1 และที่ต่ำกว่า 1 ต้อง "เกิดเอง" จากสภาพจริงของกุ้งตัวนั้น ไม่ใช่เลขที่เรากำหนด
  // ปัจจัย: โปรตีนอาหารเทียบที่ไซส์นั้นต้องการ • ความเครียด • พลังชีวิต • ความแออัด (กก./ตร.ม.) • อุณหภูมินอกช่วงเหมาะ • เม็ดเก่า/ตะกอนเกาะ ; ค่าสัมประสิทธิ์เป็นค่าประมาณเริ่มต้น (ปรับได้)
  function convEff(w, env, str, hp, bioM2) {
    const req = w < 1 ? 0.40 : w < 5 ? 0.38 : w < 15 ? 0.35 : 0.32, pr = Number(env.protein) || 0.38, qP = pr >= req ? 1 : clamp(1 - 1.2 * (req - pr) / req, 0.5, 1);
    const qS = 1 - 0.3 * clamp(str || 0, 0, 1), qH = 0.7 + 0.3 * clamp(hp == null ? 1 : hp, 0, 1), qD = 1 - 0.1 * clamp(((bioM2 || 0) - 0.8) / 1.2, 0, 1), qT = 0.9 + 0.1 * fTemp(env.T), qF = 1 - 0.1 * clamp(env.fouling || 0, 0, 1);
    return clamp(qP * qS * qH * qD * qT * qF, 0.4, 1);
  }
  function stepSlice(p, env, dt, slice, nSlices) {
    const g = env.grid, nx = g.nx, N = g.N, dth = dt / 3600, dtd = dt / 86400, T = env.T, fT = fTemp(T), q10 = Math.pow(2, (T - 28) / 10), area = g.cs * g.cs;
    const S00 = STRAINS[p.strain] || STRAINS.other, gTh = clamp(1 - S00.eat / 100, 0.1, 0.95), natK = (S00.nat == null ? 100 : S00.nat) / 100, spdX = (S00.spd || 100) / 100 - 1;   /* spdX = ความเร็วกิน/ย่อยส่วนที่เกินจากเดิม (เจ้าของสั่ง 2026-12-30) : เริ่มมีผลที่ 3 ก. เต็มที่ 5 ก. */   // natK = ความสามารถกินอาหารธรรมชาติของสายพันธุ์ (% ตั้งที่หลังบ้าน; 100 = เดิม; สายพันธุ์ที่ฝึกให้กินอาหารสำเร็จกินน้อยลง)   // gTh = ลำไส้ต้องต่ำกว่านี้ถึงจะเริ่มกิน (พฤติกรรมการกินของสายพันธุ์)
    { const fd = env.feed; let bad = 0; for (let c = 0; c < fd.length; c++) { if (!(fd[c] >= 0) || fd[c] === Infinity) { fd[c] = 0; bad++; } } if (bad) { p.nanFeed = (p.nanFeed || 0) + bad; root.__shrimpNaN = (root.__shrimpNaN || 0) + bad; } if (!Number.isFinite(p.stats.fed)) p.stats.fed = 0; if (!Number.isFinite(p.stats.gain)) p.stats.gain = 0; }   // ป้องกัน NaN ในช่องอาหารบนพื้น (ช่องเดียวที่เป็น NaN ทำให้ความหิว/อาหารที่กินสะสมเป็น NaN ทั้งประชากร — เจ้าของแจ้ง 2026-12-14) : ล้างเป็น 0 + นับไว้
    const dg = p.diag || (p.diag = { n: 0, ate: 0, full: 0, soft: 0, nofood: 0, flt: 0, big: 0, nobud: 0 });   // ตัววินิจฉัย "ทำไมกุ้งไม่กิน" (เจ้าของท้วง 2026-12-14): นับทุกก้าวของทุกตัวว่าจบแบบไหน — ไม่เซฟลงไฟล์
    p.lastNat = env.nat;   // อาหารธรรมชาติล่าสุด (แสดงในแผงกุ้งให้ตรวจสอบ)
    const kT28 = Math.exp(0.05 * (T - 28)), kY = 1 - Math.exp(-dth / 0.25);   // ค่าคงที่ต่อรอบ (ไม่คำนวณซ้ำรายตัว)
    const D = env.depth > 0.05 ? env.depth : 1.2, night = env.hour != null && (env.hour >= 18 || env.hour < 6);   // ความลึกน้ำ (ม.) • กลางคืนกุ้งขึ้นมาอยู่กลางน้ำมากขึ้น
    const out = { o2: 0, tan: 0, det: 0, fed: 0, dead: 0, molts: 0, alive: 0, deadOrg: null, dig: 0, roam: 0, natG: 0 };   // natG = อาหารธรรมชาติที่ "ชิ้นนี้" กินจริง (กรัม ไม่ขยายเป็นทั้งประชากร — ตัวเรียกหักออกจากแพลงก์ตอน/สัตว์หน้าดินในน้ำ)
    p.lastEnv = { fMin: clamp(Math.min(env.ca / (30 + 4 * env.sal), env.mg / (25 + 30 * env.sal)), 0, 1), fWater: 0, T: env.T, pH: env.pH, nh3: env.nh3, no2: env.no2 };
    // ความเค็มไม่มีผลต่อการกิน/การโตโดยตรง (เจ้าของสั่ง 2026-12-02): ความเค็มต่ำ → กุ้งลอกคราบต้องการแร่ธาตุ Ca/Mg/ด่างที่เหมาะสม ผู้เลี้ยงจัดการเอง ผลอยู่ที่เปลือก/การลอกคราบ (fMin ด้านล่าง) ไม่ใช่ตัวคูณการกิน
    const fSal = 1;
    const AT = ammTier(env.tan, env.no2, env.sal, env.nh3), fNH3 = AT.eat, no2Tol = env.sal < 5 ? 0.4 : 2.0, fNO2 = 1; p.lastAmm = AT;   // ผลแอมโมเนีย/ไนไตรท์ ตามกฎเจ้าของ (แทนสูตรเดิม) — AT.eat คูณการกิน/โต
    const fpH = env.pH >= 7.3 && env.pH <= 8.9 ? 1 : env.pH < 7.3 ? Math.max(0.1, 1 - (7.3 - env.pH) * 0.5) : Math.max(0.1, 1 - (env.pH - 8.9) * 0.6);
    const tox = env.tox || 0, fTox = Math.exp(-1.5 * tox);   // สารเคมีตกค้าง (ดัชนีพิษ 1.0 = LC50-96ชม.): กินน้อยลง/โตช้าลง และเครียดสะสมจนตาย
    const fWater = fNH3 * fNO2 * fpH * fSal * fTox * alkStress(env.alk, env.sal, env.pH), caNeed = 30 + 4 * env.sal, mgNeed = 25 + 30 * env.sal, fMin = clamp(Math.min(env.ca / caNeed, env.mg / mgNeed), 0, 1);
    const cellN = env.cellN || (env.cellN = new Float32Array(N)), cellD = env.cellD || (env.cellD = new Float32Array(N)); cellN.fill(0); cellD.fill(0);
    const cellL = env.cellL || (env.cellL = new Float32Array(N * 3)); cellL.fill(0);   // จำนวนกุ้งต่อเซลล์ต่อชั้นน้ำ (0 พื้น • 1 กลาง • 2 ผิว) → ความหนาแน่นเป็น ตัว/ลบ.ม. ในชั้นที่กุ้งอยู่ (ปริมาตรชั้น = พื้นที่เซลล์ × ความลึก ÷ 3)
    const cellW = env.cellW || (env.cellW = new Float32Array(N)), cellHx = env.cellHx || (env.cellHx = new Float32Array(N)), cellHz = env.cellHz || (env.cellHz = new Float32Array(N)), cellHn = env.cellHn || (env.cellHn = new Float32Array(N)); cellW.fill(0); cellHx.fill(0); cellHz.fill(0); cellHn.fill(0);   // น้ำหนักรวม/ทิศเฉลี่ย/จำนวนตัวหิว ต่อเซลล์ (ใช้แย่งอาหาร + ไปเป็นฝูง)
    const cells = p.cellOf || (p.cellOf = new Int32Array(p.n)), cap = (w) => 0.025 * w;   // ความจุกระเพาะ ~2.5% น้ำหนักตัว
    const dk = env.dmm > 0 ? 0.03 * Math.pow(env.dmm, 3) : 0;   // น้ำหนักกุ้งขั้นต่ำที่กินเม็ดขนาดนี้ได้สะดวก (เม็ดใหญ่เกินปาก กินได้น้อยมาก)
    // กินเป็นมื้อ: เจออาหารก็กินจนกระเพาะเต็ม (ความจุ ~2.5% น้ำหนักตัว) แต่ไม่เกินงบรายวัน (ความอยากอาหารต่อวัน × 1.3 หักส่วนที่กินไปแล้วใน ~1 วันล่าสุด p.ing)
    const want0 = (i, w, st, fDO) => Math.min(cap(w) * (1 - p.gut[i]), Math.max(0, appetite(p.strain, w) * p.gene[i] * fT * fWater * fDO * (st === 1 ? 0.6 : 1) * 1.3 - p.ing[i])) * pelletFactor(w, env.dmm);
    const scarL = env.scarL || (env.scarL = new Float32Array(N)), cellP = env.cellP || (env.cellP = new Float32Array(N * 3)); cellP.fill(0);   // scarL = ความขาดแคลนอาหาร "รอบตัวกุ้ง" (ช่อง 3×3) — กุ้งไม่รู้ภาพรวมทั้งบ่อ (เจ้าของสั่ง 2026-12-14) • cellP = จำนวนนักล่า (กุ้งหิวเกิน 3–4 ชม.) ต่อช่องต่อชั้นน้ำ
    const FM = 0.02, natEff = (env.nat || 0) * natK, noFood4 = (c) => { const cx = c % nx, cz = (c / nx) | 0; return !(env.feed[c] > FM) && !(cx > 0 && env.feed[c - 1] > FM) && !(cx < nx - 1 && env.feed[c + 1] > FM) && !(cz > 0 && env.feed[c - nx] > FM) && !(cz < g.nz - 1 && env.feed[c + nx] > FM); };   // นักล่า = ไส้ว่างเกิน 3–4 ชม. + รอบตัวไม่มีอาหารเม็ด/เศษ + อาหารธรรมชาติที่สายพันธุ์นี้กินได้ < 10%
    // ความขาดแคลนอาหารรวม 0–1 (อาหารที่มีอยู่ เทียบกับความต้องการของกุ้งที่หิวทั้งหมด) — ยิ่งขาด ยิ่งออกหากินไกล/คุ้ยพื้น/รวมฝูง/แย่งกัน
    // ----- รอบที่ 1: นับตัวต่อเซลล์ + ความต้องการอาหารรวมของแต่ละเซลล์ (เพื่อแบ่งอาหารอย่างยุติธรรม) -----
    for (let i = slice; i < p.n; i += nSlices) {
      if (!p.ok[i]) continue; const cx = Math.round((p.x[i] - g.x0) / g.cs), cz = Math.round((p.z[i] - g.z0) / g.cs), c = clamp(cz, 0, g.nz - 1) * nx + clamp(cx, 0, nx - 1); cells[i] = c; cellN[c] += nSlices; cellW[c] += p.w[i] * nSlices; cellL[c * 3 + (p.y[i] >= 2 * D / 3 ? 2 : p.y[i] >= D / 3 ? 1 : 0)] += nSlices;
      if (p.st[i] !== 2 && p.emT[i] > 3 && natEff < 0.10 && noFood4(c)) cellP[c * 3 + (p.y[i] >= 2 * D / 3 ? 2 : p.y[i] >= D / 3 ? 1 : 0)] += nSlices * clamp(p.emT[i] - 3, 0, 1);
      if (p.st[i] !== 2 && p.gut[i] < gTh) { cellHx[c] += Math.cos(p.hd[i]); cellHz[c] += Math.sin(p.hd[i]); cellHn[c] += nSlices; const doL = env.doL[c], fDO = doL >= 5 ? 1 : doL <= 1.5 ? 0.05 : 0.05 + 0.95 * (doL - 1.5) / 3.5; if (!env.floatFeed || p.y[i] >= 0.6 * D) cellD[c] += want0(i, p.w[i], p.st[i], fDO) * nSlices; }
    }
    for (let c = 0; c < N; c++) { if (!g.mask[c]) { scarL[c] = 0; continue; } const cx = c % nx, cz = (c / nx) | 0; let Fl = 0, Dl = 0; for (let dz = -1; dz <= 1; dz++) { const z2 = cz + dz; if (z2 < 0 || z2 >= g.nz) continue; for (let dx = -1; dx <= 1; dx++) { const x2 = cx + dx; if (x2 < 0 || x2 >= nx) continue; const nc = z2 * nx + x2; Fl += env.feed[nc]; Dl += cellD[nc]; } } scarL[c] = Dl > 0 ? clamp(1 - Fl / Dl, 0, 1) : 0; }
    // ความหนาแน่นของผลผลิต (เจ้าของสั่ง 2026-12-02): ผลผลิตต่อไร่ ≥ 300 กก. กุ้งยิ่งมารวมกันกินที่เครื่องหว่านมาก — crowd = (กก./ไร่) ÷ 300 (0.2–1.6) • กุ้งต้องโต ≥ ~2.5 ก. ถึงจะเรียนรู้พฤติกรรมเข้ากินเครื่องหว่าน (learnF) และยิ่งโตยิ่งแย่งกัน จนลอยผิวน้ำรอกิน
    let bioG = 0, nMask = 0; for (let c = 0; c < N; c++) { bioG += cellW[c]; if (g.mask[c]) nMask++; }
    const bioM2 = (bioG * (nSlices || 1) / 1000) / Math.max(100, nMask * area); let epsSum = 0, epsN = 0;   // กก. กุ้ง/ตร.ม. (ทั้งบ่อ) ใช้ลดประสิทธิภาพเมื่อแออัด
    const crowd = env.crowd != null ? env.crowd : clamp(bioG / 1000 / Math.max(0.05, nMask * area / 1600) / 300, 0.2, 1.6);
    const foundSlow = 1 - 0.8 * Math.sqrt(Math.min(1, crowd)), crowdCmp = Math.min(1.6, crowd), rivalK = 0.7 * (0.6 + 0.4 * crowdCmp);
    let digN = 0, roamN = 0, digW = 0;   // digW = Σ √น้ำหนักกุ้งที่กำลังคุ้ยพื้น (ขยายเป็นทั้งประชากร) — กุ้งยิ่งแน่น/ยิ่งตัวใหญ่ ยิ่งคุ้ยแรง
    // พฤติกรรมหาอาหาร (เจ้าของสั่ง 2026-12-02): (1) ความเคยชินรายตัว p.fam/p.famS — กินที่ไหนซ้ำๆ จำที่นั่น ไปหาตอนหิว มารอกิน ลืมช้าๆ (τ ~6 วัน) และเร็วขึ้นเมื่อไปแล้วไม่มีอาหาร (2) กลิ่นอาหารลอยไกลขึ้น: scent = อาหารบนพื้นที่กระจายออก (blur 12 รอบ ≈ รัศมี 8–10 ม.) กุ้งหิวไล่กลิ่น (3) ความกระวนกระวาย p.rest — หิวนานและไม่เจออาหาร ยิ่งว่ายเร็ว/ไกล/ล่องหา ได้กินแล้วลดลง
    // อาหาร "พอให้รู้ว่ามี" ต่อช่อง (กรัม) — เศษอาหารที่ย่อยสลายเหลือน้อยกว่านี้ไม่นับว่าเจออาหาร (เดิมนับทุกค่า > 0 ทั้งที่อาหารสลายแบบเอ็กซ์โพเนนเชียลไม่เคยถึงศูนย์ → กุ้งรอที่เศษอาหารเรื่อยๆ)
    const KCAN = +(env.kcan || 0.001), FOOD_MIN = 0.02, famDec = Math.exp(-dtd / 6), restDec = Math.exp(-dth * 1.5);
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], edgeD = edgeMap(g);
    if (p.scent && p.scent.length !== N) p.scent = p.scentT = p.scDir = p.scV = p.scentS = null;   /* ขนาดตารางบ่อเปลี่ยน → ทิ้งข้อมูลกลิ่นขนาดเก่า (กัน RangeError) */
    const scent = p.scent || (p.scent = new Float32Array(N)), scT = p.scentT || (p.scentT = new Float32Array(N)), scDir = p.scDir || (p.scDir = new Float32Array(N)), scV = p.scV || (p.scV = new Float32Array(N));
    const scentS = p.scentS || (p.scentS = new Float32Array(N));
    if (slice === 0) {   // กลิ่นอาหารที่กระจายในน้ำ: เกลี่ยจากอาหารบนพื้น (รัศมีรับกลิ่น σ≈12 ม. ไกลสุด ~25 ม.) แล้วค่อย ๆ ไล่ตามภายใน ~15 นาทีเกม (ไม่ทันทีทั้งบ่อ) — กุ้งไล่ตามความเข้มกลิ่นเท่านั้น ไม่มีแผนที่ตำแหน่งอาหาร
      scent.set(env.feed); const PN = clamp(Math.round(144 / (0.72 * g.cs * g.cs)), 10, 400);
      for (let ps = 0; ps < PN; ps++) {
        for (let c = 0; c < N; c++) { if (!g.mask[c]) { scT[c] = 0; continue; } const cx = c % nx, cz = (c / nx) | 0, s0 = scent[c], l = cx > 0 && g.mask[c - 1] ? scent[c - 1] : s0, r = cx < nx - 1 && g.mask[c + 1] ? scent[c + 1] : s0, u = cz > 0 && g.mask[c - nx] ? scent[c - nx] : s0, d = cz < g.nz - 1 && g.mask[c + nx] ? scent[c + nx] : s0; scT[c] = 0.28 * s0 + 0.18 * (l + r + u + d); }
        scent.set(scT);
      }
      { const kS = 1 - Math.exp(-dt / 900); for (let c = 0; c < N; c++) { scentS[c] += (scent[c] - scentS[c]) * kS; scent[c] = scentS[c]; } }
      for (let c = 0; c < N; c++) { scDir[c] = 99; scV[c] = 0; if (!g.mask[c]) continue; const cx = c % nx, cz = (c / nx) | 0; let sv = scent[c] * 1.005 + 0.0002; for (const dr of DIRS) { const x2 = cx + dr[0], z2 = cz + dr[1]; if (x2 < 0 || x2 >= nx || z2 < 0 || z2 >= g.nz) continue; const nc = z2 * nx + x2; if (g.mask[nc] && scent[nc] > sv) { sv = scent[nc]; scDir[c] = Math.atan2(dr[1], dr[0]); scV[c] = sv; } } }   // ทิศไล่กลิ่นของแต่ละช่อง คำนวณครั้งเดียวต่อรอบ (ไม่คำนวณรายตัว)
    }
    const edgePull = (c, hd0) => { if (edgeD[c] <= 1) return hd0; const cx = c % nx, cz = (c / nx) | 0; let best = c, bd = edgeD[c]; for (const nc of [cx > 0 ? c - 1 : -1, cx < nx - 1 ? c + 1 : -1, cz > 0 ? c - nx : -1, cz < g.nz - 1 ? c + nx : -1]) if (nc >= 0 && g.mask[nc] && edgeD[nc] < bd) { bd = edgeD[nc]; best = nc; } return best === c ? hd0 : Math.atan2(((best / nx) | 0) - cz, (best % nx) - cx); };   // หันเข้าหาขอบบ่อ (กุ้งเล็ก)
    // ----- รอบที่ 2: พฤติกรรมรายตัว (หนีตาย ➔ ลอกคราบ ➔ หาอาหาร ➔ พักผ่อน) แล้วคิดอัตรารอด -----
    const S0 = STRAINS[p.strain] || STRAINS.other, spG = S0.gro / 100, spSens = S0.sen / 100, spMolt = 100 / S0.mol, Dm = Math.max(0.05, D * S0.hab / 100);   // Dm = เพดานความสูงที่สายพันธุ์นี้อาศัยได้ (ม.) — สายพันธุ์ที่อยู่พื้นขึ้นกินเม็ดลอย/ขึ้นผิวน้ำไม่ได้ และอัดแน่นต่อ ลบ.ม. ในชั้นล่าง   // สายพันธุ์โตเร็ว (%สูง): ลอกคราบถี่ขึ้น • ไวต่อสภาพแวดล้อม/ต้องการความสมบูรณ์มากกว่า (พลังชีวิตลดเร็วกว่าเมื่อน้ำ/อาหารไม่ดี)
    for (let i = slice; i < p.n; i += nSlices) {
      if (!p.ok[i]) continue; if (!(p.gut[i] >= 0)) p.gut[i] = 0.5; if (!(p.ing[i] >= 0)) p.ing[i] = 0; const c = cells[i], scarC = scarL[c]; let w = p.w[i], gut = p.gut[i], hp = p.hp[i], st = p.st[i], x = p.x[i], z = p.z[i], hd = p.hd[i]; const doL = env.doL[c];
      const fDO = doL >= 5 ? 1 : doL <= 1.5 ? 0.05 : 0.05 + 0.95 * (doL - 1.5) / 3.5;
      let stress = 0, stressB = 0;
      let fam = p.fam[i], famS = p.famS[i], rest = p.rest[i]; famS *= famDec; if (famS < 0.02) { fam = -1; famS = 0; }
      const learnF = clamp((w - 2.2) / 0.3, 0, 1);   // เรียนรู้พฤติกรรมเข้ากินเครื่องหว่านได้เมื่อกุ้งโต ≥ ~2.5 ก.
      const ccx = c % nx, ccz = (c / nx) | 0, cdF = fam >= 0 ? Math.max(Math.abs(ccx - fam % nx), Math.abs(ccz - ((fam / nx) | 0))) : 99, famNear = cdF <= 1;
      // ออกซิเจนต่ำ (เจ้าของสั่งทบทวน 2026-12-01): พลังชีวิตลดต่อชั่วโมง rDO = 0.4·exp(−DO/0.45) (ค่าประมาณจากเวลาตายของกุ้งขาวที่ DO ต่ำ ไม่ใช่ตารางจริง): DO 2 ≈ 0.005/ชม. (อยู่ได้ ~8 วัน) • 1.5 ≈ 0.014 (3 วัน) • 1.0 ≈ 0.043 (~1 วัน) • 0.5 ≈ 0.13 (~8 ชม.) • 0 ≈ 0.4 (~2.5 ชม.) • ≥ 3.5 ไม่มีผล
      // อุณหภูมิสูงใช้ออกซิเจนมากขึ้น ทนต่ำได้น้อยลง (×e^(0.05·(T−28))) • ตัวที่อ่อนแอ (gene ต่ำ) ตายก่อน → ตายทยอยไม่พร้อมกัน • DO ที่ไม่ต่ำ (>3) เซลล์นี้กุ้งหนีไปเซลล์ที่ DO สูงกว่าได้ (ดูข้อ 1)
      const rDO = doL < 3.5 ? 0.4 * Math.exp(-doL / 0.45) * kT28 : 0, lossDO = rDO > 0 ? rDO * dth * spSens / Math.pow(Math.max(0.6, p.gene[i]), 1.5) : 0;
      if (env.pH < 7 || env.pH > 9.3) stressB += 0.5; if (T > 35) stress += Math.min(2, (T - 27.5) / 8 - 0.7); else if (T < 14) stress += Math.min(2, (14 - T) / 10);   // เครียดเรื้อรัง (น้ำเสีย) ตายเป็นวัน
      if (tox > 0.02) stress += 0.04 * Math.pow(tox, 1.5) / Math.max(0.6, p.gene[i]);   // ตัวที่อ่อนแอ (gene ต่ำ) ตายก่อน → ได้การตายแบบ LC50 ที่ค่อยเป็นค่อยไป
      // === 1) หนีตาย: ออกซิเจนต่ำ → ว่ายไปเซลล์ที่ออกซิเจนสูงกว่า; ไม่งั้นหาอาหาร/พัก ===
      let move = Math.min(5 * (1 + rest), 0.05 * dt * (0.4 + 0.6 * fDO) * (1 + rest)), dig = false, roam = false; if (st === 2) move *= 0.1;
      if (doL < 3) { let best = c, bv = doL; for (let k = 0; k < 4; k++) { const nc = k === 0 ? c - 1 : k === 1 ? c + 1 : k === 2 ? c - nx : c + nx; if (nc >= 0 && nc < N && g.mask[nc] && env.doL[nc] > bv) { bv = env.doL[nc]; best = nc; } } if (best !== c) { hd = Math.atan2(g.z0 + ((best / nx) | 0) * g.cs - z, g.x0 + (best % nx) * g.cs - x); } else hd += (rnd(p) - 0.5) * 1.5; }
      else if (st === 1 && env.refuge) {   // ก่อนลอกคราบ: ไปรอที่ "ที่หลบ" (กลางบ่อ แนวเลน จุดน้ำเคลื่อนตัวช้า — เจ้าของกำหนด 2026-12-14)
        let best = c, bv = env.refuge[c] + 0.05; for (let k = 0; k < 4; k++) { const nc = k === 0 ? c - 1 : k === 1 ? c + 1 : k === 2 ? c - nx : c + nx; if (nc >= 0 && nc < N && g.mask[nc] && env.refuge[nc] > bv) { bv = env.refuge[nc]; best = nc; } }
        if (best !== c) { hd = Math.atan2(g.z0 + ((best / nx) | 0) * g.cs - z, g.x0 + (best % nx) * g.cs - x); move = Math.min(move, g.cs * 1.5); } else { hd += (rnd(p) - 0.5) * 0.8; move *= 0.1; }
      }
      else if (st === 1 && cellN[c] > 2) {   // ก่อนลอกคราบ: หาที่ปลอดภัย — ไหลลงตามความหนาแน่น (ไปเซลล์ที่กุ้งน้อยกว่า) แต่ไม่ให้แห่ไปเซลล์เดียวกันหมด: โอกาสขยับ ∝ ผลต่างความหนาแน่น เลือกเซลล์ปลายทางสุ่มถ่วงน้ำหนักตามผลต่าง
        const dd = [0, 0, 0, 0], ncs = [c - 1, c + 1, c - nx, c + nx]; let tot = 0; for (let k = 0; k < 4; k++) { const nc = ncs[k]; if (nc >= 0 && nc < N && g.mask[nc] && cellN[nc] < cellN[c]) { dd[k] = cellN[c] - cellN[nc]; tot += dd[k]; } }
        if (tot > 0 && rnd(p) < Math.min(0.6, tot / (cellN[c] + 1))) { let r = rnd(p) * tot, k = 0; while (k < 3 && r > dd[k]) { r -= dd[k]; k++; } const nc = ncs[k]; hd = Math.atan2(g.z0 + ((nc / nx) | 0) * g.cs - z, g.x0 + (nc % nx) * g.cs - x); move = Math.min(move, g.cs * 0.9); }
        else { hd += (rnd(p) - 0.5) * 0.8; move *= 0.1; }   // ไม่มีที่โล่งกว่าแถวนี้ → หลบนิ่งๆ รอลอกคราบ
      }
      else if (st !== 2 && gut < gTh && env.feed[c] > FOOD_MIN) { hd += (rnd(p) - 0.5) * 0.4; move *= foundSlow; }   // เจออาหาร ขยับวนเล็กน้อยแล้วกิน
      else if (st !== 2 && gut < gTh) {   // หิวแต่ไม่มีอาหารที่เซลล์นี้
        let best = -1, bv = FOOD_MIN; for (let k = 0; k < 4; k++) { const nc = k === 0 ? c - 1 : k === 1 ? c + 1 : k === 2 ? c - nx : c + nx; if (nc >= 0 && nc < N && g.mask[nc] && env.feed[nc] > bv) { bv = env.feed[nc]; best = nc; } }
        if (best >= 0) { hd = Math.atan2(g.z0 + ((best / nx) | 0) * g.cs - z, g.x0 + (best % nx) * g.cs - x) + (rnd(p) - 0.5) * 0.6; }   // ตามกลิ่นอาหาร
        else {   // ไม่เจอเลย: อาหารไม่พอ → คุ้ยพื้นบ่อหาของกิน หรือล่องว่ายรอบบ่อ + รวมฝูงออกหากิน (ยิ่งขาดแคลน ยิ่งทำ)
          // (2) กลิ่นอาหารลอยไกล: ไล่ความเข้มกลิ่นใน 8 ทิศ (3) ที่หากินคุ้นเคยของตัวเอง (4) ไม่งั้นค้นหา
          if (fam >= 0 && cdF <= 1) famS = Math.max(0, famS - 0.5 * dtd);   // ไปที่หากินเดิมแล้วไม่เจออาหาร → ความเคยชินลดลง (ลดครึ่งใน ~1.4 วันถ้าไปซ้ำๆ)
          let pulled = false, sb = scDir[c] < 50 ? scDir[c] : null, sv = scV[c];
          if (sb !== null && rnd(p) < 0.7 * (sv / (sv + 0.02))) { const mvM = Math.min(60, Math.max(g.cs * (1.5 + rest), 0.2 * dt)); let cur = c; for (let s2 = 0, st2 = Math.max(1, Math.floor(mvM / g.cs)); s2 < st2; s2++) { if (env.feed[cur] > FOOD_MIN) break; const a2 = scDir[cur]; if (a2 >= 50) break; const cx2 = cur % nx + Math.round(Math.cos(a2)), cz2 = ((cur / nx) | 0) + Math.round(Math.sin(a2)); if (cx2 < 0 || cx2 >= nx || cz2 < 0 || cz2 >= g.nz || !g.mask[cz2 * nx + cx2]) break; cur = cz2 * nx + cx2; } if (cur !== c) { x = g.x0 + (cur % nx) * g.cs + (rnd(p) - 0.5) * g.cs * 0.8; z = g.z0 + ((cur / nx) | 0) * g.cs + (rnd(p) - 0.5) * g.cs * 0.8; } move = 0; pulled = true; }   // ไล่ตามความชันของกลิ่นทีละช่อง (ว่าย ~0.2 ม./วินาที สูงสุด 60 ม./ก้าว) จนเจออาหารหรือกลิ่นไม่เพิ่มแล้ว
          else if (fam >= 0 && famS > 0.12 && cdF > 1 && rnd(p) < Math.min(1, 0.35 + famS + 0.4 * rest)) { hd = Math.atan2(g.z0 + ((fam / nx) | 0) * g.cs - z, g.x0 + (fam % nx) * g.cs - x) + (rnd(p) - 0.5) * 0.3; move = Math.min(move, g.cs * (2 + rest)); pulled = true; }
          if (pulled) { /* ถูกดึงไปหาอาหาร/ที่หากินเดิม */ }
          else if (rnd(p) < Math.min(0.95, (0.15 + 0.5 * scarC) * (1 - 0.5 * rest) * (S0.dig == null ? 1 : S0.dig / 50))) { dig = true; move *= 0.15; hd += (rnd(p) - 0.5) * 1.0; }   // คุ้ยพื้น: ขยับน้อย ได้อาหารธรรมชาติจากโคลน/ซากอินทรีย์ แต่ขุ่น+เสียพลังงาน
          else { roam = true; move *= 1.3; hd += (rnd(p) - 0.5) * 0.5; if (w < 3 && rnd(p) < 0.5 * (1 - w / 3)) hd = edgePull(c, hd); }   // ล่องว่าย: เดินเป็นแนวตรงขึ้น ไกลขึ้น
          if (scarC > 0.15 && cellHn[c] > 2) { const ah = Math.atan2(cellHz[c], cellHx[c]); let da = ah - hd; da = Math.atan2(Math.sin(da), Math.cos(da)); hd += da * Math.min(0.8, scarC * 0.9) * (pulled ? 0.5 : 1); }   // ไปเป็นฝูง: เลี้ยวตามทิศเฉลี่ยของเพื่อนที่หิวในเซลล์เดียวกัน
        }
      }
      else {   // อิ่ม/ลอกคราบเสร็จ: เดินเล่น ไม่อยู่นิ่ง (ตัวนิ่มหลบนิ่งๆ — move ลดลงข้างบนแล้ว)
        hd += (rnd(p) - 0.5) * 1.5;
        if (st !== 2 && famNear && famS > 0.3) move *= 0.3;   // อยู่แถวจุดให้อาหาร: ไม่ไปไหนไกล มารอกิน/รอรอบต่อไป (กุ้งมารอที่จุดอาหาร แม้ยังไม่หิวมาก)
        else if (st !== 2 && fam >= 0 && famS > 0.3 && cdF > 1 && rnd(p) < 0.3 * famS) { hd = Math.atan2(g.z0 + ((fam / nx) | 0) * g.cs - z, g.x0 + (fam % nx) * g.cs - x) + (rnd(p) - 0.5) * 0.5; move = Math.min(move, g.cs * 1.5); }   // แวะเข้าหาที่หากินคุ้นเคย
        else if (st !== 2 && w < 4 && rnd(p) < 0.5 * (1 - w / 4)) hd = edgePull(c, hd);   // กุ้งเล็กอยู่ริมขอบ โตขึ้นค่อยกระจายทั่วบ่อ
      }
      const nxp = x + Math.cos(hd) * move, nzp = z + Math.sin(hd) * move, ci = Math.round((nxp - g.x0) / g.cs), cj = Math.round((nzp - g.z0) / g.cs), nc2 = clamp(cj, 0, g.nz - 1) * nx + clamp(ci, 0, nx - 1);
      if (g.mask[nc2]) { x = nxp; z = nzp; } else hd += Math.PI * (0.6 + 0.8 * rnd(p));
      // ความลึกรายตัว y (ม. จากพื้น): กุ้งขาวอยู่พื้นเป็นหลัก ขึ้นมากลางน้ำตอนกลางคืน/รอกินที่จุดอาหาร ขึ้นผิวน้ำเมื่อ DO ต่ำ (ลอยหัว) หรืออาหารลอย; ก่อนลอกคราบ/ตัวนิ่มหลบที่พื้น
      { let ty = night ? 0.4 * D : 0.12;
        if (st === 1 || st === 2) ty = 0.05;
        else if (doL < 3 || rDO > 0.002) ty = D;
        else if (env.floatFeed && gut < gTh && env.feed[c] > FOOD_MIN) ty = D;
        else if (env.floatFeed && gut < gTh && famNear && famS > 0.1) ty = 0.8 * D;
        else if (famNear && famS > 0.3 && gut < 0.85) ty = D * (0.5 + 0.5 * clamp(((w - 2.5) / 8) * crowd, 0, 1));   // รอกินที่เครื่องหว่าน: กลางน้ำ → ยิ่งโตและแออัด ยิ่งลอยขึ้นผิวน้ำรอกิน
        ty = Math.min(ty, Dm); const yy = p.y[i]; p.y[i] = clamp(yy + (ty - yy) * kY + (rnd(p) - 0.5) * 0.08 * D, 0, Dm); }
      // === 2) ลอกคราบ: นับถอยหลังตามอุณหภูมิ → ก่อนลอก (กินน้อยลง) → ลอก (ต้องมี Ca/Mg พอ) → ตัวนิ่ม ~6% ของรอบลอกคราบ (0.5–12 ชม.) (เปราะบาง กินไม่ได้) ===
      // อาหารสมบูรณ์ (กินได้เท่าความต้องการกิน) → รอบลอกคราบสั้นลงได้ถึง ×0.6 (กุ้งเล็กลอกได้ ~วันละครั้ง) • อดอาหาร/ไม่สมบูรณ์ → ยืดออกถึง ×1.3 • สายพันธุ์โตเร็วลอกถี่กว่า
      const apN = appetite(p.strain, w) * p.gene[i], satN = apN > 0 ? clamp(p.ing[i] / apN, 0, 1) : 1;   // กินได้พอแค่ไหนใน ~1 วันล่าสุด
      const cycleH = molt_days(w) * 24 * (1.3 - 0.7 * satN) * spMolt;
      if (env.harvest && st !== 2) st = 0;   // โหมดจับ (เจ้าของสั่ง 2026-12-20): หยุดลอกคราบ — ตัวที่นิ่มอยู่แล้วแข็งตามปกติ
      else if (st === 2) { p.pend[i] -= dth / AT.soft; if (p.pend[i] <= 0) { st = 0; p.pend[i] = 0; p.moltT[i] = cycleH * (0.85 + 0.3 * rnd(p)); } }
      else { p.moltT[i] -= dth * q10 * (0.5 + 0.5 * fWater * fDO); if (p.moltT[i] <= 0) { out.molts++; st = 2; p.pend[i] = clamp(0.06 * cycleH * (0.7 + 0.6 * rnd(p)), 0.5, 12); const fail = (1 - fMin) * 0.25 + (fDO < 0.5 ? 0.1 : 0) + (env.alk < 40 ? 0.05 : 0); if (rnd(p) < fail) hp -= 0.35; p.ant[i] = Math.min(1, p.ant[i] + 0.7); p.gill[i] *= 0.15; } else if (p.moltT[i] <= 0.12 * cycleH) st = 1; else st = 0; }   // ลอกคราบ = เปลี่ยนเปลือก: หนวดงอกใหม่ เหงือกสะอาดขึ้น
      // === 3) หาอาหาร + การโต ===
      let ate = 0, gain = 0, nat = 0, starving = false; dg.n++; if (st === 2) dg.soft++;
      if (env.harvest) gut = Math.max(0, gut - 0.35 * q10 * dth);   // โหมดจับ: ไม่กิน/ไม่โต ไส้ย่อยจนว่าง
      else if (st !== 2) {
        const gutB = gut; gut = Math.max(0, gut - 0.35 * q10 * dth * (1 + spdX * clamp((w - 3) / 2, 0, 1))); const digst = cap(w) * (gutB - gut);   // ย่อยอาหาร (ว่างใน ~3 ชม.) — digst = อาหารที่ย่อยดูดซึมในก้าวนี้ (กรัม) ใช้เป็นพลังงานการโต (เดิมใช้อาหารที่เพิ่งกิน ทำให้โตเฉพาะก้าวที่กำลังกินและเพดานต่อก้าวทิ้งส่วนเกิน → โตแค่ ~30% ของที่กินจริง)
        p.ing[i] *= Math.exp(-dtd);
        if (gut < gTh) {
          const canEat = !env.floatFeed || p.y[i] >= 0.6 * D, want = want0(i, w, st, fDO), scale = cellD[c] > 0 ? Math.min(1, env.feed[c] / cellD[c]) : 0;   // เม็ดลอย: ต้องขึ้นมาอยู่ผิวน้ำ (≥ 60% ของความลึก) ถึงจะกินได้
          const rel = scale < 1 && cellN[c] > 0 ? clamp(Math.pow(w / Math.max(1e-6, cellW[c] / cellN[c]), rivalK), 0.5, 1.8) : 1;   // อาหารไม่พอ → แย่งกิน: ตัวใหญ่ได้ส่วนแบ่งมากกว่า ตัวเล็กได้น้อย
          let got = canEat ? Math.min(want * scale * rel, env.feed[c]) : 0; if (scale < 0.6 && env.feed[c] > 0) p.ant[i] = Math.max(0, p.ant[i] - dth * 0.02 * (1 - scale));   // แย่งกัน → หนวดขาด
          if (got > 0) env.feed[c] = Math.max(0, env.feed[c] - got); ate = got; if (got > 0 && learnF > 0) { if (fam < 0) { fam = c; famS = 0.3 * clamp(got / (0.5 * cap(w)), 0.3, 1) * learnF; } else if (cdF <= 2) { fam = c; famS = Math.min(1, famS + 0.15 * clamp(got / (0.5 * cap(w)), 0.2, 1) * learnF); } else { famS *= 0.6; if (famS < 0.25) { fam = c; famS = 0.3; } } } gut = Math.min(1, gut + ate / cap(w)); p.ing[i] += got; p.stats.fed += got;
          if (got > 0) dg.ate++; else if (!canEat) dg.flt++; else if (!(env.feed[c] > FOOD_MIN)) dg.nofood++; else if (pelletFactor(w, env.dmm) < 0.95) dg.big++; else dg.nobud++;
          out.fed += got; out.tan += got * 1000 * env.protein * 0.16 * 0.45; out.det += got * 0.15; out.o2 += got * 0.25 * 1000;   // ขับถ่ายแอมโมเนีย ~45% ของไนโตรเจนในอาหาร • ขี้กุ้ง 15% • ใช้ O₂ 0.25 ก./ก.อาหาร
        } else dg.full++;
        const eps = convEff(w, env, p.str[i], hp, bioM2); epsSum += eps; epsN++;   // ประสิทธิภาพแปลงอาหารของกุ้งตัวนี้ ณ ตอนนี้
        // โตสูงสุดตามเส้นอ้างอิง × พันธุกรรม × สภาพน้ำ แต่ไม่เกินพลังงานจากอาหารที่กินจริง (ประสิทธิภาพ 0.8 กรัมต่อกรัมอาหาร)
        const pot = adgRef(w) * GROWTH_CAL * spG * p.gene[i] * fT * fWater * fDO * dtd;   // ศักยภาพการโตของสายพันธุ์ = เส้นอ้างอิง × % เทียบ feed (สายพันธุ์โตเร็วกินมากกว่า) — แต่ยังไม่เกินที่กินจริง ถ้าให้อาหารไม่พอ กุ้งโตเร็วจะโตไม่ถึง
        // อาหารธรรมชาติ (แพลงก์ตอน/สัตว์หน้าดิน/ซากอินทรีย์) เติมส่วนที่อาหารเม็ดไม่พอ — สำคัญมากกับกุ้งเล็ก (ลูกกุ้งโตเร็วกว่าอาหารเม็ดที่ให้หลายเท่า) ลดความสำคัญเมื่อกุ้งใหญ่; ขึ้นกับความอุดมสมบูรณ์ของบ่อ env.nat (0..1)
        const nfSize = w < 1 ? 1 : w < 10 ? 1 - 0.7 * (w - 1) / 9 : 0.3 * Math.sqrt(10 / w); nat = env.nat > 0 ? Math.max(0, pot / eps - digst - p.res[i] / eps) * Math.min(1, env.nat * (dig ? 1.3 : 1)) * nfSize * natK : 0;
        if (nat > 0) { out.natG += nat; out.tan += nat * 1000 * NAT_N * 0.45; out.det += nat * 0.15; out.o2 += nat * 0.25 * 1000; }   // ของเสียจากอาหารธรรมชาติ แบบเดียวกับอาหารเม็ด (แอมโมเนียขับ 45% ของ N • ขี้ 15% • O₂ 0.25 ก./ก.) — N ของเหยื่อ = C ÷ C:N 5.7
        // คุ้ยพื้น/ล่องว่ายเสียพลังงานเล็กน้อย (โตลดลง 3%/6%)
        const avail = p.res[i] + (digst + nat) * eps, use = Math.min(pot, avail); p.res[i] = Math.min(avail - use, 3 * adgRef(w) * GROWTH_CAL * spG);   // อาหารที่ย่อยแล้วเกินศักยภาพต่อก้าวเก็บไว้โตต่อ (เพดาน ~3 วันของศักยภาพ) — โตสม่ำเสมอตามที่กินจริง ไม่เป็นช่วงๆ ตามมื้อ
        gain = use * (dig ? 0.97 : roam ? 0.94 : 1); if (dig) { digN += nSlices; const dwt = nSlices * Math.sqrt(Math.max(0.05, w)); digW += dwt; if (env.digCell) env.digCell[c] += dwt; } if (roam) roamN += nSlices; if (gain > 0) { w += gain; p.stats.gain += gain; p.stats.nat = (p.stats.nat || 0) + nat; }
        if (ate === 0 && gut < 0.05 && avail < 0.05 * pot && !(env.nat >= 0.02)) starving = true;   // อดอาหารจริง = ไม่มีอาหารเม็ด + ไม่มีพลังงานสำรอง (res) + ไม่มีอาหารธรรมชาติในบ่อ (เดิมเช็คแค่ nat===0 → กุ้งที่มีพลังงานสำรองจากมื้อก่อนถูกนับว่าอดอาหารและตายใน ~3 วัน)
      }
      if (ate > 0) rest = Math.max(0, rest - 0.4); else if (st !== 2 && gut < gTh) rest = Math.min(1, rest + dth * 0.17 * (0.5 + 0.5 * scarC)); else rest *= restDec;
      p.fam[i] = fam; p.famS[i] = famS; p.rest[i] = rest;
      if (ate > 0 || gut >= 0.15) p.emT[i] = 0; else if (gut < 0.05) p.emT[i] += dth;   // นับชั่วโมงที่ไส้ว่างต่อเนื่อง (กินอะไรก็ตาม = เริ่มใหม่)
      p.w[i] = w; p.gut[i] = gut; p.st[i] = st; p.hd[i] = hd; p.x[i] = x; p.z[i] = z;
      // สภาพร่างกาย (ใช้ตอนสุ่มตรวจ): ความสมบูรณ์ (ตับ/สะสมไขมัน) ตามอาหารที่ได้ & คุณภาพน้ำ • ความเครียดสะสม • หนวดขาดจากการแย่งกัน/หิว • เหงือกสกปรกจากน้ำมีของเสีย/ซากอินทรีย์
      { const fed = ate > 0 ? 1 : clamp(gut * 1.2, 0, 0.8); p.cond[i] += (fed * (0.4 + 0.6 * fWater) - p.cond[i]) * (1 - Math.exp(-dtd / 2.5)); p.str[i] += (Math.min(1, stress * 0.6 + stressB + Math.min(1, rDO * 6)) - p.str[i]) * (1 - Math.exp(-dth / 3));
        p.ant[i] = Math.max(0, p.ant[i] - dth * 0.004 * (cellN[c] / (area * D) / 25) * (gut < 0.3 ? 1.8 : 1)); p.gill[i] = Math.min(1, p.gill[i] + dth * 0.006 * (env.fouling || 0) * (1 + 1.5 * p.str[i])); }
      out.o2 += 0.25 * Math.pow(w, 0.8) * q10 * dth * (st === 2 ? 1.8 : st === 1 ? 1.3 : 1);   // หายใจ มก.O₂ (∝ น้ำหนัก^0.8) • (2026-12-07) ก่อนลอก/ตอนลอกคราบใช้ O₂ เพิ่ม (งานวิจัย: หายใจสูงสุดช่วงลอก; ฟาร์มว่า ~2 เท่า) — ตัวคูณ ×1.3/×1.8 เป็นค่าประมาณ (เดิมตัวนิ่ม ×0.7 ซึ่งขัดกับงานวิจัย)
      // === 4) อัตรารอด: พลังชีวิตลดตามความเครียด; ตัวนิ่มถูกกิน; อดตาย; ลอกคราบแร่ธาตุไม่พอ; โรค; ตายธรรมชาติ ===
      if (starving) stressB += 1.0; const lossOth = (stress * 0.25 + stressB * 0.01) * spSens * dth; hp -= lossOth + lossDO + AT.hpDay * dtd; if (stress <= 0.05 && stressB <= 0.05 && rDO < 0.002 && AT.hpDay === 0 && hp < 1) hp = Math.min(1, hp + 0.03 * dtd);
      let die = hp <= 0, cause = starving && hp <= 0 ? 'starve' : lossDO > lossOth ? 'do' : 'water';   // สาเหตุ = ตัวที่ลดพลังชีวิตมากกว่าในชั่วโมงนั้น
      // กินกันเอง: ลูกกุ้งเล็ก (<~0.05–1.5 ก.) แทบไม่กินกันเอง (ตัวเท่ากัน + อาหารธรรมชาติพอ) โตขึ้น/ไซส์แตก/ขาดอาหารยิ่งกิน
      if (!die && st === 2) { const pd = cellP[c * 3 + (p.y[i] >= 2 * D / 3 ? 2 : p.y[i] >= D / 3 ? 1 : 0)] / (area * D / 3), lam = KCAN * (pd / 75) * clamp((w - 0.05) / 1.5, 0, 1) * (1 - 0.5 * (env.refuge ? env.refuge[c] : 0));   // เสี่ยงตามจำนวน "นักล่า" (หิวจัด+หาอาหารอื่นไม่ได้) ในช่อง ไม่ใช่ความแออัดเฉย ๆ ; ที่หลบลดความเสี่ยง 50%
          if (rnd(p) < 1 - Math.exp(-lam * dth)) { die = true; cause = 'eaten'; } }
            if (!die && st === 2 && fMin < 0.6 && rnd(p) < (0.6 - fMin) * 0.12 * (dth / 8)) { die = true; cause = 'molt'; }
      if (!die && st === 2 && AT.moltRate && rnd(p) < 1 - Math.exp(-AT.moltRate * dth)) { die = true; cause = 'water'; }   /* แอมโมเนียพิษ/ไนไตรท์: ตัวที่กำลังลอกคราบทยอยตาย */
      if (!die && AT.massRate && rnd(p) < 1 - Math.exp(-AT.massRate * dth)) { die = true; cause = 'water'; }   /* TAN ≥5: ตายฉับพลันทั้งบ่อ */
      if (!die && env.risk > 0 && rnd(p) < 1 - Math.exp(-env.risk * dtd)) { die = true; cause = 'disease'; }
      if (!die && rnd(p) < 1 - Math.exp(-0.0006 * dtd)) { die = true; cause = 'nat'; }   // ตายตามธรรมชาติพื้นฐาน ~0.06%/วัน
      if (die) { p.ok[i] = 0; p.alive--; out.dead++; const s = p.stats; s.dead++; if (cause === 'eaten') s.deadEaten++; else if (cause === 'starve') s.deadStarve++; else if (cause === 'molt') s.deadMolt++; else if (cause === 'disease') s.deadDisease++; else if (cause === 'nat') s.deadNat = (s.deadNat || 0) + 1; else if (cause === 'do') s.deadDO++; else s.deadWater++;
        (out.deadOrg || (out.deadOrg = [])).push(c, w * 0.22); }   // ซากกุ้งเป็นอินทรีย์วัตถุ (น้ำหนักแห้ง ~22%) ตกที่เซลล์นั้น
      else p.hp[i] = hp;
    }
    if (nSlices > 1) { out.o2 *= nSlices; out.tan *= nSlices; out.det *= nSlices; out.molts *= nSlices; }   // ขยายเป็นทั้งประชากร (fed/dead นับจริงแล้ว)
    p.lastEps = epsN ? epsSum / epsN : (p.lastEps || 1);
    out.alive = p.alive; out.dig = digN; out.digW = digW; out.roam = roamN; return out;
  }

  // ---------- สุ่มตรวจตามจุด: กุ้งในวงกลมรัศมี r รอบ (x,z) → สถิติความสมบูรณ์ทางกายภาพ ----------
  function inspect(p, x, z, r, Dd) {
    const r2 = r * r, idx = []; for (let i = 0; i < p.n; i++) { if (!p.ok[i]) continue; const dx = p.x[i] - x, dz = p.z[i] - z; if (dx * dx + dz * dz <= r2) idx.push(i); }
    const n = idx.length; if (!n) return { n: 0, layers: { surf: 0, mid: 0, bot: 0 } }; const D2 = Dd > 0.05 ? Dd : 1.2, layers = { surf: 0, mid: 0, bot: 0 }; idx.forEach((i) => { const yy = p.y[i]; if (yy >= 2 * D2 / 3) layers.surf++; else if (yy >= D2 / 3) layers.mid++; else layers.bot++; }); let sw = 0, sw2 = 0, mn = 1e9, mx = 0, gut = 0, gEmpty = 0, gFull = 0, ant = 0, liverOk = 0, liverPale = 0, liverBad = 0, gillDirty = 0, gillM = 0, str = 0, strHi = 0, soft = 0, pre = 0, hp = 0, condM = 0, hpLow = 0;
    idx.forEach((i) => { const w = p.w[i]; sw += w; sw2 += w * w; mn = Math.min(mn, w); mx = Math.max(mx, w); gut += p.gut[i]; if (p.gut[i] < 0.25) gEmpty++; else if (p.gut[i] >= 0.6) gFull++; if (p.ant[i] < 0.6) ant++;
      const c = p.cond[i]; condM += c; if (c >= 0.6 && p.hp[i] >= 0.8) liverOk++; else if (c >= 0.35 && p.hp[i] >= 0.5) liverPale++; else liverBad++; if (p.gill[i] >= 0.5) gillDirty++; gillM += p.gill[i]; str += p.str[i]; if (p.str[i] >= 0.5) strHi++; if (p.st[i] === 2) soft++; else if (p.st[i] === 1) pre++; hp += p.hp[i]; if (p.hp[i] < 0.6) hpLow++; });
    const m = sw / n, e = p.lastEnv || { fMin: 1 };
    return { n, layers, idx: idx.slice(0, 50), meanW: m, minW: mn, maxW: mx, cv: m > 0 ? Math.sqrt(Math.max(0, sw2 / n - m * m)) / m : 0, gutMean: gut / n, gutEmpty: gEmpty / n, gutFull: gFull / n, antBroken: ant / n, liverOk: liverOk / n, liverPale: liverPale / n, liverBad: liverBad / n, gillDirty: gillDirty / n, gillMean: gillM / n, stressMean: str / n, stressHigh: strHi / n, soft: soft / n, pre: pre / n, hpMean: hp / n, hpLow: hpLow / n, cond: condM / n, cramp: clamp((1 - e.fMin) * 1.2, 0, 1) };
  }

  // ---------- สรุป/สุ่มชั่ง ----------
  function summary(p) {
    let n = 0, s = 0, s2 = 0, gut = 0, soft = 0, pre = 0, hp = 0, sat = 0, want = 0; for (let i = 0; i < p.n; i++) { if (!p.ok[i]) continue; n++; const w = p.w[i]; s += w; const ap = appetite(p.strain, w) * p.gene[i]; want += ap; sat += ap > 0 ? Math.min(1, p.ing[i] / ap) : 1;   // ความหิว = อาหารที่กินใน ~1 วันล่าสุด เทียบกับความต้องการกินของกุ้งตัวนั้น (ตามไซส์+สายพันธุ์)
 s2 += w * w; gut += p.gut[i]; hp += p.hp[i]; if (p.st[i] === 2) soft++; else if (p.st[i] === 1) pre++; }
    const m = n ? s / n : 0, sd = n ? Math.sqrt(Math.max(0, s2 / n - m * m)) : 0;
    return { alive: n, mean: m, sd, cv: m > 0 ? sd / m : 0, biomassKg: s / 1000, hungry: n ? 1 - sat / n : 0, gutEmpty: n ? 1 - gut / n : 0, wantKg: want / 1000, wantPct: s > 0 ? want / s : 0, soft: n ? soft / n : 0, pre: n ? pre / n : 0, hp: n ? hp / n : 0, survival: p.stats.stocked ? n / p.stats.stocked : 0 };
  }
  function sampleWeigh(p, k, seed) { const rng = mulberry32(seed || 7), out = []; if (!p.alive) return out; for (let t = 0; t < k * 20 && out.length < k; t++) { const i = (rng() * p.n) | 0; if (p.ok[i]) out.push(p.w[i]); } return out; }
  function renderSample(p, k) { const idx = new Int32Array(Math.min(k, p.alive)); if (!idx.length) return idx; const stride = p.alive / idx.length; let c = 0, acc = 0; for (let i = 0; i < p.n && c < idx.length; i++) { if (!p.ok[i]) continue; if (acc >= c * stride) idx[c++] = i; acc++; } return idx; }
  // ---------- เซฟ/โหลด: เก็บตัวอย่าง ≤ 3000 ตัว + ตัวนับ แล้วสร้างประชากรกลับจากสถิติ (localStorage จำกัดขนาด) ----------
  function save(p) {
    const k = Math.min(3000, p.alive), idx = renderSample(p, k), q = (a, f) => Array.from(idx, (i) => Math.round(a[i] * f)); const s = p.stats;
    return { strain: p.strain, n: p.n, alive: p.alive, t0: p.t0, rs: p.rs, stats: { fed: +s.fed.toFixed(1), dead: s.dead, deadStarve: s.deadStarve, deadDO: s.deadDO, deadWater: s.deadWater, deadMolt: s.deadMolt, deadEaten: s.deadEaten, deadDisease: s.deadDisease, deadNat: s.deadNat || 0, gain: +s.gain.toFixed(1), molts: s.molts, stocked: s.stocked }, w: q(p.w, 1000), gut: q(p.gut, 100), hp: q(p.hp, 100), gene: q(p.gene, 100), st: Array.from(idx, (i) => p.st[i]), moltT: q(p.moltT, 10), cond: q(p.cond, 100), gill: q(p.gill, 100), ant: q(p.ant, 100), str: q(p.str, 100), fam: Array.from(idx, (i) => p.fam[i]), famS: q(p.famS, 100), rest: q(p.rest, 100) };
  }
  function load(o, grid, seed) {
    const rng = mulberry32(seed || 3), A = o.alive, p = alloc(A); p.strain = o.strain; p.rs = (o.rs || 1) >>> 0; p.lastT = new Float64Array(256); p.cursor = 0; p.t0 = o.t0 || 0; p.stats = Object.assign({}, o.stats); const m = o.w.length;
    for (let i = 0; i < A; i++) { const j = (rng() * m) | 0, cc = pickCell(grid, rng); p.x[i] = grid.x0 + (cc % grid.nx) * grid.cs + (rng() - 0.5) * grid.cs; p.z[i] = grid.z0 + Math.floor(cc / grid.nx) * grid.cs + (rng() - 0.5) * grid.cs; p.w[i] = o.w[j] / 1000 * (0.97 + 0.06 * rng()); p.gut[i] = o.gut[j] / 100; p.hp[i] = o.hp[j] / 100; p.gene[i] = o.gene[j] / 100; p.st[i] = o.st[j]; p.moltT[i] = o.moltT[j] / 10; p.ok[i] = 1; p.hd[i] = rng() * 6.28; p.cond[i] = o.cond ? o.cond[j] / 100 : 0.7; p.gill[i] = o.gill ? o.gill[j] / 100 : 0.1; p.ant[i] = o.ant ? o.ant[j] / 100 : 1; p.str[i] = o.str ? o.str[j] / 100 : 0.1; p.fam[i] = o.fam ? o.fam[j] : -1; p.famS[i] = o.famS ? o.famS[j] / 100 : 0; p.rest[i] = o.rest ? o.rest[j] / 100 : 0; }
    p.alive = A; p.n = A; return p;
  }
  // การกิน/การโตเทียบปกติ ตามอุณหภูมิน้ำ (ตารางขั้นบันไดที่เจ้าของกำหนด 2026-12-02 แทนเส้นโค้งเดิม — ค่าเดียวกับ fT ในโมเดล ใช้กับความอยากอาหารและศักยภาพการโต)
  // 28–31 °C = 100% • 32–33 = 90% • ≥34 = 80% • 25–27 = 80% • 21–24 = 70% • 18–20 = 50% • ต่ำกว่า 18 = ไม่กิน (0%)
  function fTemp(T) { return T >= 34 ? 0.8 : T >= 32 ? 0.9 : T >= 28 ? 1 : T >= 25 ? 0.8 : T >= 21 ? 0.7 : T >= 18 ? 0.5 : 0; }
    const Shrimp = { convEff, ammTier, alkStress, pelletFactor, fTemp, FCE, GROWTH_CAL, STRAINS, PCT_DEFAULT, CFG_DEFAULT, setCfg, setPct, FEED_STD, REF, adgRef, appetite, molt_days, create, stepSlice, summary, inspect, sampleWeigh, renderSample, save, load, mulberry32 };
  // เครื่องยนต์ "ค่าคาดหมาย" (shrimp_pop.js) — ใช้เมื่อสร้างประชากรด้วย o.popEngine=true ; ประชากรแบบนั้นมี p.isPop และทุกฟังก์ชันด้านล่างส่งต่อไปให้เอง
  const PE = () => root.ShrimpPop || (typeof require === 'function' && typeof module !== 'undefined' ? require('./shrimp_pop.js') : null);
  const _create = create, _step = stepSlice, _sum = summary, _insp = inspect, _sw = sampleWeigh, _rs = renderSample, _save = save, _load = load;
  Shrimp.popAvailable = () => !!(root.ShrimpPop);
  Shrimp.create = (o) => (o && o.popEngine && PE() ? PE().popCreate(o) : _create(o));
  Shrimp.stepSlice = (p, env, dt, k, n) => (p.isPop ? PE().popStepSlice(p, env, dt) : _step(p, env, dt, k, n));
  Shrimp.summary = (p) => (p.isPop ? PE().popSummary(p) : _sum(p));
  Shrimp.inspect = (p, x, z, r, Dd) => (p.isPop ? PE().popInspect(p, x, z, r, Dd) : _insp(p, x, z, r, Dd));
  Shrimp.sampleWeigh = (p, k, seed) => (p.isPop ? PE().popSampleWeigh(p, k, seed) : _sw(p, k, seed));
  Shrimp.renderSample = (p, k) => { if (!p.isPop) return _rs(p, k); const m = Math.min(k, p.ra || 0), a = new Int32Array(m); for (let i = 0; i < m; i++) a[i] = i; return a; };
  Shrimp.save = (p) => (p.isPop ? PE().popSave(p) : _save(p));
  Shrimp.load = (o, grid, seed) => (o && o.eng === 'pop' && PE() ? PE().popLoad(o, grid, seed) : _load(o, grid, seed));
  if (typeof module !== 'undefined' && module.exports) module.exports = Shrimp; else root.Shrimp = Shrimp;
})(typeof window !== 'undefined' ? window : globalThis);
