// ===== เครื่องยนต์กุ้งแบบ "ค่าคาดหมาย" (ไม่สุ่ม) v5 — ขั้น 1+2: กินตามความหิว + ระยะลอกคราบจริง + กินกันเอง + ที่หลบ + ตายธรรมชาติ =====
// สถานะต่อ (ช่อง c, กลุ่มพันธุกรรม k, ระยะลอกคราบ s: 0 ระหว่างลอก 1 ก่อนลอก 2 ตัวนิ่ม, ระดับ b = สัดส่วนงบวันที่กินแล้ว j) :
//   cnt = จำนวนกุ้ง ; mG = จำนวน×อาหารที่ยังไม่ย่อย(ก.) ; mR = จำนวน×พลังงานสำรอง(ก.) ; mE = จำนวน×ชั่วโมงที่ไม่ได้กิน ; น้ำหนัก w = ค่าเฉลี่ยต่อ (ช่อง,กลุ่ม)
// กฎ: ความเร็วกิน = ความหิว×R (งบวัน 100%) ; ตัวนิ่มไม่กิน/ไม่ย่อย/ไม่โต ; ก่อนลอกกิน 60% ; นักล่า = ไม่ได้กิน >3–4 ชม. + หิวเกินครึ่ง + ช่อง/ข้างเคียงไม่มีอาหาร + ธรรมชาติ(×%สายพันธุ์) <10% ; เหยื่อ = ตัวนิ่ม ; ที่หลบลดเสี่ยง 50%
const S = require('../../public/shrimp.js');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function zq(p) { const t = Math.sqrt(-2 * Math.log(p < 0.5 ? p : 1 - p)), z = t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t * t * t); return p < 0.5 ? -z : z; }
const NS = 3, STAGE0 = [0.82, 0.12, 0.06];
// รอบการกิน (ชม.) ตามขนาดกุ้ง (เจ้าของกำหนด 2026-12-14): <1 ก.=4 • 1–3=3 • 3–5=2.5 • 5–10=2 • ≥10=1.5 ; อัตรากิน R = 1/รอบ × ตัวคูณความหนาแน่น
function tauOf(w) { return w < 1 ? 4 : w < 3 ? 3 : w < 5 ? 2.5 : w < 10 ? 2 : 1.5; }
// ตัวคูณความหนาแน่น: ยิ่งมี Biomass ต่อไร่สูง ยิ่งกินเร็ว (แย่งกัน) — ค่าเริ่มต้น: crowd = (กก./ไร่)/300 ; ตัวคูณ = clamp(0.5+0.5·crowd, 0.6, 1.8) → 300 กก./ไร่ = 1.0 (รอเจ้าของยืนยันตัวเลข)
function densF(crowd) { return Math.max(0.6, Math.min(1.8, 0.5 + 0.5 * crowd)); }
function create(o) {
  const g = o.grid, N = g.N, K = o.K || 3, G = o.G || 6, L = N * K * NS * G, cen = new Float64Array(G).map((_, j) => j / (G - 1));
  const P = { grid: g, N, K, G, NS, cen, strain: o.strain || 'cpf', R: o.R || 0, cnt: new Float64Array(L), mG: new Float64Array(L), mR: new Float64Array(L), mE: new Float64Array(L), w: new Float64Array(N * K).fill(o.w0), gene: [], stats: { fed: 0, gain: 0, stocked: o.n, dead: 0, deadEaten: 0, deadNat: 0 }, scentS: new Float64Array(N), scDir: new Float32Array(N), scV: new Float32Array(N), t: 0 };
  for (let k = 0; k < K; k++) P.gene.push(clamp(Math.exp(0.12 * zq((k + 0.5) / K)), 0.6, 1.6));
  let nm = 0; for (let c = 0; c < N; c++) if (g.mask[c]) nm++;
  for (let c = 0; c < N; c++) if (g.mask[c]) for (let k = 0; k < K; k++) for (let s = 0; s < NS; s++) { const m = o.n / nm / K * STAGE0[s], b = idx(P, c, k, s, 0); P.cnt[b] += m; P.mG[b] += m * 0.5 * 0.025 * o.w0; }
  return P;
}
const idx = (P, c, k, s, j) => (((c * P.K + k) * P.NS + s) * P.G + j);
function put(A, G, bv, m, gc, res, em) { const x = bv * (G - 1); let j, f; if (x <= 0) { j = 0; f = 0; } else if (x >= G - 1) { j = G - 1; f = 0; } else { j = Math.floor(x); f = x - j; } const a = m * (1 - f); A.c[j] += a; A.g[j] += a * gc; A.r[j] += a * res; A.e[j] += a * em; if (f > 0) { const b = m * f; A.c[j + 1] += b; A.g[j + 1] += b * gc; A.r[j + 1] += b * res; A.e[j + 1] += b * em; } }
function step(P, env, dt) {
  const g = P.grid, N = P.N, K = P.K, G = P.G, NS_ = P.NS, nx = g.nx, cen = P.cen, strain = P.strain, S0 = S.STRAINS[strain] || S.STRAINS.other, area = g.cs * g.cs;
  const dth = dt / 3600, dtd = dt / 86400, T = env.T, fT = S.fTemp(T), q10 = Math.pow(2, (T - 28) / 10), spG = S0.gro / 100, spMolt = 100 / S0.mol, natK = (S0.nat == null ? 100 : S0.nat) / 100;
  const hungryCut = clamp(S0.eat / 100, 0.05, 0.9), FM = 0.02, kd = 0.7 * q10, eDig = 1 - Math.exp(-kd * dth), eDec = Math.exp(-dtd), KCAN = +(env.kcan || 0.001), D = env.depth > 0.05 ? env.depth : 1.2;
  const fNH3 = env.nh3 <= 0.05 ? 1 : Math.exp(-(env.nh3 - 0.05) / 0.2), no2Tol = env.sal < 5 ? 0.4 : 2.0, fNO2 = env.no2 <= no2Tol ? 1 : Math.exp(-(env.no2 - no2Tol) / 5), fpH = env.pH >= 7.3 && env.pH <= 8.9 ? 1 : env.pH < 7.3 ? Math.max(0.1, 1 - (7.3 - env.pH) * 0.5) : Math.max(0.1, 1 - (env.pH - 8.9) * 0.6), fWater = fNH3 * fNO2 * fpH * Math.exp(-1.5 * (env.tox || 0));
  let bio0 = 0, nm0 = 0; for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; nm0++; for (let k = 0; k < K; k++) { let tt = 0; for (let s = 0; s < NS_; s++) for (let j = 0; j < G; j++) tt += P.cnt[idx(P, c, k, s, j)]; bio0 += tt * P.w[c * K + k]; } }
  const crowdNow = env.crowd != null ? env.crowd : (bio0 / 1000) / Math.max(0.05, nm0 * area / 1600) / 300, dF = densF(crowdNow), rateOf = (w) => 1 - Math.exp(-(P.R > 0 ? P.R : 1 / tauOf(w)) * dF * dth);   // P.R เป็นค่าบังคับ (ทดสอบ) ; ค่าปกติ = 1/รอบการกินตามขนาดกุ้ง × ตัวคูณความหนาแน่น
  const feed = env.feed, A = { c: new Float64Array(G), g: new Float64Array(G), r: new Float64Array(G), e: new Float64Array(G) }; let fedStep = 0, gainStep = 0;
  const fDOof = (c) => { const doL = env.doL ? env.doL[c] : 6.5; return doL >= 5 ? 1 : doL <= 1.5 ? 0.05 : 0.05 + 0.95 * (doL - 1.5) / 3.5; };
  const natEff = (env.nat || 0) * natK, hasFood4 = (c) => { const cx = c % nx, cz = (c / nx) | 0; return feed[c] > FM || (cx > 0 && feed[c - 1] > FM) || (cx < nx - 1 && feed[c + 1] > FM) || (cz > 0 && feed[c - nx] > FM) || (cz < g.nz - 1 && feed[c + nx] > FM); };
  // a) งบวันคืนตัว + เวลาไม่ได้กิน + ย่อย + โต (ตัวนิ่มไม่ย่อย/ไม่โต) -----------------------------
  for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; const fDO = fDOof(c); for (let k = 0; k < K; k++) { const ik = c * K + k, w = P.w[ik], pot = S.adgRef(w) * S.GROWTH_CAL * spG * P.gene[k] * fT * fWater * fDO * dtd, nfSize = w < 1 ? 1 : w < 10 ? 1 - 0.7 * (w - 1) / 9 : 0.3 * Math.sqrt(10 / w), capR = 3 * S.adgRef(w) * S.GROWTH_CAL * spG; let totG = 0, gain = 0;
    for (let s = 0; s < NS_; s++) { const b = idx(P, c, k, s, 0); A.c.fill(0); A.g.fill(0); A.r.fill(0); A.e.fill(0);
      for (let j = 0; j < G; j++) { const m = P.cnt[b + j]; if (!(m > 0)) continue; const gc = P.mG[b + j] / m, res = P.mR[b + j] / m, em = P.mE[b + j] / m; if (s === 2) { put(A, G, cen[j] * eDec, m, gc, res, em + dth); continue; }
        totG += m; const dig = gc * eDig, nat = env.nat > 0 ? Math.max(0, pot / S.FCE - dig - res / S.FCE) * Math.min(1, env.nat) * nfSize * natK : 0, avail = res + (dig + nat) * S.FCE, use = Math.min(pot, avail); gain += m * use; put(A, G, cen[j] * eDec, m, gc - dig, Math.min(avail - use, capR), em + dth); }
      for (let j = 0; j < G; j++) { P.cnt[b + j] = A.c[j]; P.mG[b + j] = A.g[j]; P.mR[b + j] = A.r[j]; P.mE[b + j] = A.e[j]; } }
    if (totG > 0) { P.w[ik] = w + gain / totG; gainStep += gain; } } }
  P.stats.gain += gainStep;
  // b) เปลี่ยนระยะลอกคราบ (อัตราจากรอบลอกคราบ: ระหว่างลอก 82% ก่อนลอก 12% ตัวนิ่ม 6% ของรอบ) -------------------------
  for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; const fDO = fDOof(c), qm = q10 * (0.5 + 0.5 * fWater * fDO); for (let k = 0; k < K; k++) { const base = S.molt_days(P.w[c * K + k]) * 24 * spMolt; for (let j = 0; j < G; j++) { const stv = 1 + 11 * Math.pow(Math.max(0, 1 - cen[j] / 0.3), 2), cyc = base * (1.3 - 0.7 * cen[j]) * stv, p01 = 1 - Math.exp(-qm / (0.82 * cyc) * dth), p12 = 1 - Math.exp(-qm / (0.12 * cyc) * dth), p20 = 1 - Math.exp(-dth / clamp(0.06 * cyc, 0.5, 12)); const i0 = idx(P, c, k, 0, j), i1 = i0 + G, i2 = i0 + 2 * G; for (const arr of [P.cnt, P.mG, P.mR, P.mE]) { const a0 = arr[i0], a1 = arr[i1], a2 = arr[i2], f01 = a0 * p01, f12 = a1 * p12, f20 = a2 * p20; arr[i0] = a0 - f01 + f20; arr[i1] = a1 + f01 - f12; arr[i2] = a2 + f12 - f20; } } } }
  // c) กลิ่น + ไล่กลิ่น (เฉพาะกุ้งหิวที่ไม่ใช่ตัวนิ่ม) ---------------------------------------------
  { const sc = new Float64Array(N), scT = new Float64Array(N); sc.set(feed); const PN = clamp(Math.round(144 / (0.72 * g.cs * g.cs)), 10, 400);
    for (let ps = 0; ps < PN; ps++) { for (let c = 0; c < N; c++) { if (!g.mask[c]) { scT[c] = 0; continue; } const cx = c % nx, cz = (c / nx) | 0, s0 = sc[c], l = cx > 0 && g.mask[c - 1] ? sc[c - 1] : s0, r = cx < nx - 1 && g.mask[c + 1] ? sc[c + 1] : s0, u = cz > 0 && g.mask[c - nx] ? sc[c - nx] : s0, d = cz < g.nz - 1 && g.mask[c + nx] ? sc[c + nx] : s0; scT[c] = 0.28 * s0 + 0.18 * (l + r + u + d); } sc.set(scT); }
    const kS = 1 - Math.exp(-dt / 900); for (let c = 0; c < N; c++) { P.scentS[c] += (sc[c] - P.scentS[c]) * kS; sc[c] = P.scentS[c]; }
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (let c = 0; c < N; c++) { P.scDir[c] = 99; P.scV[c] = 0; if (!g.mask[c]) continue; const cx = c % nx, cz = (c / nx) | 0; let sv = sc[c] * 1.005 + 0.0002; for (const dr of DIRS) { const x2 = cx + dr[0], z2 = cz + dr[1]; if (x2 < 0 || x2 >= nx || z2 < 0 || z2 >= g.nz) continue; const nc = z2 * nx + x2; if (g.mask[nc] && sc[nc] > sv) { sv = sc[nc]; P.scDir[c] = Math.atan2(dr[1], dr[0]); P.scV[c] = sv; } } } }
  const hopsMax = Math.min(60, Math.max(g.cs * 1.5, 0.2 * dt)), moves = [];
  for (let c = 0; c < N; c++) { if (!g.mask[c] || !(P.scDir[c] < 50) || hasFood4(c)) continue; const sv = P.scV[c], phi = 0.9 * (sv / (sv + 0.02)); let cur = c; for (let s2 = 0, st2 = Math.max(1, Math.floor(hopsMax / g.cs)); s2 < st2; s2++) { if (feed[cur] > FM) break; const a2 = P.scDir[cur]; if (a2 >= 50) break; const cx2 = cur % nx + Math.round(Math.cos(a2)), cz2 = ((cur / nx) | 0) + Math.round(Math.sin(a2)); if (cx2 < 0 || cx2 >= nx || cz2 < 0 || cz2 >= g.nz || !g.mask[cz2 * nx + cx2]) break; cur = cz2 * nx + cx2; } if (cur !== c) moves.push([c, cur, phi]); }
  for (const [c, d, phi] of moves) { for (let k = 0; k < K; k++) { let nd = 0, ms = 0; for (let s = 0; s < NS_; s++) for (let j = 0; j < G; j++) nd += P.cnt[idx(P, d, k, s, j)]; for (let s = 0; s < 2; s++) for (let j = 0; j < G; j++) { if (cen[j] >= hungryCut) continue; const is = idx(P, c, k, s, j), id = idx(P, d, k, s, j), f = P.cnt[is] * phi; if (!(f > 0)) continue; const fg = P.mG[is] * phi, fr = P.mR[is] * phi, fe = P.mE[is] * phi; P.cnt[is] -= f; P.mG[is] -= fg; P.mR[is] -= fr; P.mE[is] -= fe; P.cnt[id] += f; P.mG[id] += fg; P.mR[id] += fr; P.mE[id] += fe; ms += f; } if (ms > 0) { const i1 = c * K + k, i2 = d * K + k; P.w[i2] = (P.w[i2] * nd + P.w[i1] * ms) / (nd + ms); } } }
  // d) กิน: ความต้องการ = งบวันที่เหลือ×(1−e^(−R·dt)) ; ก่อนลอก ×0.6 ; ตัวนิ่มไม่กิน -------------------
  for (let c = 0; c < N; c++) { if (!g.mask[c] || !(feed[c] > 0)) continue; const fDO = fDOof(c); let Dm = 0;
    for (let k = 0; k < K; k++) { const w = P.w[c * K + k], Aeff = S.appetite(strain, w) * P.gene[k] * fT * fWater * fDO, rate = rateOf(w) * S.pelletFactor(w, env.dmm); for (let s = 0; s < 2; s++) { const sf = s === 1 ? 0.6 : 1, b = idx(P, c, k, s, 0); for (let j = 0; j < G; j++) { const m = P.cnt[b + j]; if (m > 0) Dm += m * Aeff * (1 - cen[j]) * rate * sf; } } }
    if (!(Dm > 0)) continue; const scale = Math.min(1, feed[c] / Dm); let eatTot = 0;
    for (let k = 0; k < K; k++) { const w = P.w[c * K + k], Aeff = S.appetite(strain, w) * P.gene[k] * fT * fWater * fDO, rate = rateOf(w) * S.pelletFactor(w, env.dmm);
      for (let s = 0; s < 2; s++) { const sf = s === 1 ? 0.6 : 1, b = idx(P, c, k, s, 0); A.c.fill(0); A.g.fill(0); A.r.fill(0); A.e.fill(0);
        for (let j = 0; j < G; j++) { const m = P.cnt[b + j]; if (!(m > 0)) continue; const gc = P.mG[b + j] / m, res = P.mR[b + j] / m, em = P.mE[b + j] / m, want = Aeff * (1 - cen[j]) * rate * sf, got = want * scale; eatTot += m * got; put(A, G, Math.min(1, cen[j] + (Aeff > 0 ? got / Aeff : 0)), m, gc + got, res, got > 1e-9 ? 0 : em); }
        for (let j = 0; j < G; j++) { P.cnt[b + j] = A.c[j]; P.mG[b + j] = A.g[j]; P.mR[b + j] = A.r[j]; P.mE[b + j] = A.e[j]; } } }
    feed[c] = Math.max(0, feed[c] - eatTot); fedStep += eatTot; }
  P.stats.fed += fedStep;
  // e) กินกันเอง: นักล่า (ไม่ได้กิน >3–4 ชม. + หิวเกินครึ่ง) กินตัวนิ่ม ถ้ารอบตัวไม่มีอาหารและธรรมชาติ(×%สายพันธุ์) <10% ; ที่หลบลดเสี่ยง 50% -------------
  if (natEff < 0.10) for (let c = 0; c < N; c++) { if (!g.mask[c] || hasFood4(c)) continue; let pred = 0; for (let k = 0; k < K; k++) for (let s = 0; s < 2; s++) { const b = idx(P, c, k, s, 0); for (let j = 0; j < G; j++) { if (cen[j] >= 0.5) continue; const m = P.cnt[b + j]; if (m > 0) pred += m * clamp(P.mE[b + j] / m - 3, 0, 1); } }
    if (!(pred > 0)) continue; const pd = 3 * pred / (area * D), ref = env.refuge ? env.refuge[c] : 0;
    for (let k = 0; k < K; k++) { const w = P.w[c * K + k], lam = KCAN * (pd / 75) * clamp((w - 0.05) / 1.5, 0, 1) * (1 - 0.5 * ref), loss = 1 - Math.exp(-lam * dth); if (!(loss > 0)) continue; const b = idx(P, c, k, 2, 0); for (let j = 0; j < G; j++) { const m = P.cnt[b + j]; if (!(m > 0)) continue; const d = m * loss; P.stats.dead += d; P.stats.deadEaten += d; P.cnt[b + j] -= d; P.mG[b + j] *= 1 - loss; P.mR[b + j] *= 1 - loss; P.mE[b + j] *= 1 - loss; } } }
  // f) ตายธรรมชาติ 0.06%/วัน + ก่อนลอกไปรอที่หลบ ------------------------------------------------
  { const f = 1 - Math.exp(-0.0006 * dtd); for (let i = 0; i < P.cnt.length; i++) { const d = P.cnt[i] * f; if (d > 0) { P.stats.dead += d; P.stats.deadNat += d; P.cnt[i] -= d; P.mG[i] *= 1 - f; P.mR[i] *= 1 - f; P.mE[i] *= 1 - f; } } }
  if (env.refuge) { const fr = 0.3 * (1 - Math.exp(-dth)); for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; const cx = c % nx, cz = (c / nx) | 0; let best = c, bv = env.refuge[c] + 0.05; for (const nc of [cx > 0 ? c - 1 : -1, cx < nx - 1 ? c + 1 : -1, cz > 0 ? c - nx : -1, cz < g.nz - 1 ? c + nx : -1]) if (nc >= 0 && g.mask[nc] && env.refuge[nc] > bv) { bv = env.refuge[nc]; best = nc; } if (best === c) continue; for (let k = 0; k < K; k++) for (let j = 0; j < G; j++) { const is = idx(P, c, k, 1, j), id = idx(P, best, k, 1, j), f = P.cnt[is] * fr; if (!(f > 0)) continue; const fg = P.mG[is] * fr, fr2 = P.mR[is] * fr, fe = P.mE[is] * fr; P.cnt[is] -= f; P.mG[is] -= fg; P.mR[is] -= fr2; P.mE[is] -= fe; P.cnt[id] += f; P.mG[id] += fg; P.mR[id] += fr2; P.mE[id] += fe; } } }
  // g) เดินเล่น = แพร่แบบ Gaussian (ค่าคาดหมายของการเดินสุ่ม ก้าวละ ≤5 ม.) — ตัวนิ่มขยับ ×0.1 ; กุ้งหิวในช่องมีอาหารขยับ ×foundSlow --------
  { const mv = Math.min(5, 0.05 * dt * 0.8), sigC = mv / (Math.SQRT2 * g.cs); if (sigC > 0.15) { let nm = 0, bw = 0; for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; nm++; for (let k = 0; k < K; k++) { let tt = 0; for (let s = 0; s < NS_; s++) for (let j = 0; j < G; j++) tt += P.cnt[idx(P, c, k, s, j)]; bw += tt * P.w[c * K + k]; } } const crowd = env.crowd != null ? env.crowd : clamp(bw / 1000 / Math.max(0.05, nm * area / 1600) / 300, 0.2, 1.6), foundSlow = 1 - 0.8 * Math.sqrt(Math.min(1, crowd)); diffuse(P, hasFood4, hungryCut, sigC, foundSlow); } }
  P.t += dt;
}
let _kern = null; function kernel(sig) { const key = sig.toFixed(3); if (_kern && _kern.key === key) return _kern; const R = Math.max(1, Math.ceil(3 * sig)), w = new Float64Array(2 * R + 1); let sum = 0; for (let i = -R; i <= R; i++) { w[i + R] = Math.exp(-i * i / (2 * sig * sig)); sum += w[i + R]; } for (let i = 0; i < w.length; i++) w[i] /= sum; return (_kern = { key, R, w }); }
function blur(src, dst, nx, nz, ker, tmp) { const R = ker.R, w = ker.w; for (let z = 0; z < nz; z++) { const row = z * nx; for (let x = 0; x < nx; x++) { let a = 0; const lo = Math.max(0, x - R), hi = Math.min(nx - 1, x + R); for (let xx = lo; xx <= hi; xx++) a += w[xx - x + R] * src[row + xx]; tmp[row + x] = a; } } for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { let a = 0; const lo = Math.max(0, z - R), hi = Math.min(nz - 1, z + R); for (let zz = lo; zz <= hi; zz++) a += w[zz - z + R] * tmp[zz * nx + x]; dst[z * nx + x] = a; } }
function diffuse(P, hasFood4, hungryCut, sigC, foundSlow) {
  const g = P.grid, N = P.N, K = P.K, G = P.G, NS_ = P.NS, nx = g.nx, nz = g.nz, ker = kernel(sigC), tmp = new Float64Array(N), mobSrc = new Float64Array(N), out = new Float64Array(N), Zinv = new Float64Array(N), food = new Uint8Array(N);
  { const mk = new Float64Array(N); for (let c = 0; c < N; c++) mk[c] = g.mask[c] ? 1 : 0; blur(mk, out, nx, nz, ker, tmp); for (let c = 0; c < N; c++) Zinv[c] = g.mask[c] && out[c] > 0 ? 1 / out[c] : 0; for (let c = 0; c < N; c++) food[c] = g.mask[c] && hasFood4(c) ? 1 : 0; }
  const nW = new Float64Array(N * K), tW = new Float64Array(N * K);   // มวลที่ขยับได้ต่อ (ช่อง,กลุ่ม) และโมเมนตัมน้ำหนัก
  const arrs = [P.cnt, P.mG, P.mR, P.mE];
  for (let k = 0; k < K; k++) for (let s = 0; s < NS_; s++) for (let j = 0; j < G; j++) {
    const sl = s === 2 ? 0.1 : 1, hung = s !== 2 && P.cen[j] < hungryCut;
    for (let q = 0; q < 4; q++) { const arr = arrs[q]; for (let c = 0; c < N; c++) { if (!g.mask[c]) { mobSrc[c] = 0; continue; } const mf = (hung && food[c] ? foundSlow : 1) * sl, i = idx(P, c, k, s, j), v = arr[i]; mobSrc[c] = v * mf * Zinv[c]; if (q === 0) { nW[c * K + k] += v * mf; tW[c * K + k] += v * mf * P.w[c * K + k]; } }
      blur(mobSrc, out, nx, nz, ker, tmp);
      for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; const mf = (hung && food[c] ? foundSlow : 1) * sl, i = idx(P, c, k, s, j); arr[i] = arr[i] * (1 - mf) + out[c]; } }
  }
  // น้ำหนักเฉลี่ยต่อ (ช่อง,กลุ่ม) หลังผสม — คิดจากโมเมนตัมที่ขยับได้แบบเดียวกัน
  for (let k = 0; k < K; k++) { for (let c = 0; c < N; c++) { mobSrc[c] = g.mask[c] ? nW[c * K + k] * Zinv[c] : 0; } blur(mobSrc, out, nx, nz, ker, tmp); const inN = Float64Array.from(out); for (let c = 0; c < N; c++) mobSrc[c] = g.mask[c] ? tW[c * K + k] * Zinv[c] : 0; blur(mobSrc, out, nx, nz, ker, tmp); for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; let tot = 0; for (let s = 0; s < NS_; s++) for (let j = 0; j < G; j++) tot += P.cnt[idx(P, c, k, s, j)]; const stayN = tot - inN[c]; /* มวลทั้งหมดหลังผสม = ที่อยู่เดิม + ที่มาใหม่ */ const oldStay = (() => 0)(); const prevTot = tot - inN[c] + nW[c * K + k]; /* ก่อนผสมโดยประมาณ */ const wStay = P.w[c * K + k] * Math.max(0, prevTot - nW[c * K + k]); const nNew = Math.max(0, prevTot - nW[c * K + k]) + inN[c]; if (nNew > 1e-12) P.w[c * K + k] = (wStay + out[c]) / nNew; } }
}
function summary(P) {
  const N = P.N, K = P.K, G = P.G; let n = 0, sw = 0, hs = 0, soft = 0, pre = 0;
  for (let c = 0; c < N; c++) { if (!P.grid.mask[c]) continue; for (let k = 0; k < K; k++) for (let s = 0; s < P.NS; s++) { const b = idx(P, c, k, s, 0); for (let j = 0; j < G; j++) { const t = P.cnt[b + j]; if (!(t > 0)) continue; n += t; sw += t * P.w[c * K + k]; hs += t * (1 - P.cen[j]); if (s === 2) soft += t; if (s === 1) pre += t; } } }
  return { alive: n, mean: sw / n, hungry: hs / n, soft: soft / n, pre: pre / n };
}
module.exports = { create, step, summary };
