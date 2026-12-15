// ===== เครื่องยนต์กุ้งแบบ "ค่าคาดหมาย" (ไม่สุ่ม) v5 — ขั้น 1+2: กินตามความหิว + ระยะลอกคราบจริง + กินกันเอง + ที่หลบ + ตายธรรมชาติ =====
// สถานะต่อ (ช่อง c, กลุ่มพันธุกรรม k, ระยะลอกคราบ s: 0 ระหว่างลอก 1 ก่อนลอก 2 ตัวนิ่ม, ระดับ b = สัดส่วนงบวันที่กินแล้ว j) :
//   cnt = จำนวนกุ้ง ; mG = จำนวน×อาหารที่ยังไม่ย่อย(ก.) ; mR = จำนวน×พลังงานสำรอง(ก.) ; mE = จำนวน×ชั่วโมงที่ไม่ได้กิน ; น้ำหนัก w = ค่าเฉลี่ยต่อ (ช่อง,กลุ่ม)
// กฎ: ความเร็วกิน = ความหิว×R (งบวัน 100%) ; ตัวนิ่มไม่กิน/ไม่ย่อย/ไม่โต ; ก่อนลอกกิน 60% ; นักล่า = ไม่ได้กิน >3–4 ชม. + หิวเกินครึ่ง + ช่อง/ข้างเคียงไม่มีอาหาร + ธรรมชาติ(×%สายพันธุ์) <10% ; เหยื่อ = ตัวนิ่ม ; ที่หลบลดเสี่ยง 50%
(function (root) {
const S = (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require('./shrimp.js') : root.Shrimp;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function zq(p) { const t = Math.sqrt(-2 * Math.log(p < 0.5 ? p : 1 - p)), z = t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t * t * t); return p < 0.5 ? -z : z; }
const NS = 3, STAGE0 = [0.82, 0.12, 0.06];
// รอบการกิน (ชม.) ตามขนาดกุ้ง (เจ้าของกำหนด 2026-12-14): <1 ก.=4 • 1–3=3 • 3–5=2.5 • 5–10=2 • ≥10=1.5 ; อัตรากิน R = 1/รอบ × ตัวคูณความหนาแน่น
function tauOf(w) { return w < 1 ? 4 : w < 3 ? 3 : w < 5 ? 2.5 : w < 10 ? 2 : 1.5; }
// ตัวคูณความหนาแน่น: ยิ่งมี Biomass ต่อไร่สูง ยิ่งกินเร็ว (แย่งกัน) — ค่าเริ่มต้น: crowd = (กก./ไร่)/300 ; ตัวคูณ = clamp(0.5+0.5·crowd, 0.6, 1.8) → 300 กก./ไร่ = 1.0 (รอเจ้าของยืนยันตัวเลข)
function densF(crowd) { return Math.max(0.6, Math.min(1.8, 0.5 + 0.5 * crowd)); }
function create(o) {
  const g = o.grid, N = g.N, K = o.K || 3, G = o.G || 6, L = N * K * NS * G, cen = new Float64Array(G).map((_, j) => j / (G - 1));
  const P = { grid: g, N, K, G, NS, cen, strain: o.strain || 'cpf', R: o.R || 0, cnt: new Float64Array(L), mG: new Float64Array(L), mR: new Float64Array(L), mE: new Float64Array(L), w: new Float64Array(N * K).fill(o.w0), gene: [], stats: { deadEnv: 0, fed: 0, gain: 0, stocked: o.n, dead: 0, deadEaten: 0, deadNat: 0 }, hp: new Float64Array(N * K).fill(1), need: new Float64Array(N * K), tol: [], scentS: new Float64Array(N), scDir: new Float32Array(N), scV: new Float32Array(N), t: 0 };
  for (let k = 0; k < K; k++) P.gene.push(clamp(Math.exp(0.12 * zq((k + 0.5) / K)), 0.6, 1.6));
  for (let k = 0; k < K; k++) P.tol.push(clamp(Math.exp(0.25 * zq((k + 0.5) / K)), 0.6, 1.7));   // ความทนทานของแต่ละกลุ่มพันธุกรรม (ต่ำ→ทนน้อย)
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
  const AT = S.ammTier(env.tan, env.no2, env.sal), fNH3 = AT.eat, no2Tol = env.sal < 5 ? 0.4 : 2.0, fNO2 = 1, fpH = env.pH >= 7.3 && env.pH <= 8.9 ? 1 : env.pH < 7.3 ? Math.max(0.1, 1 - (7.3 - env.pH) * 0.5) : Math.max(0.1, 1 - (env.pH - 8.9) * 0.6), fWater = fNH3 * fNO2 * fpH * Math.exp(-1.5 * (env.tox || 0));
  let bio0 = 0, nm0 = 0; for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; nm0++; for (let k = 0; k < K; k++) { let tt = 0; for (let s = 0; s < NS_; s++) for (let j = 0; j < G; j++) tt += P.cnt[idx(P, c, k, s, j)]; bio0 += tt * P.w[c * K + k]; } }
  const bioM2 = (bio0 / 1000) / Math.max(100, nm0 * area); let epsS = 0, epsW = 0, natAcc = 0; P.lastEps = P.lastEps || 1; const crowdNow = env.crowd != null ? env.crowd : (bio0 / 1000) / Math.max(0.05, nm0 * area / 1600) / 300, dF = densF(crowdNow), rateOf = (w) => (P.R > 0 ? 1 - Math.exp(-P.R * dF * dth) : 1);   // P.R เป็นค่าบังคับ (ทดสอบ) ; ค่าปกติ = 1/รอบการกินตามขนาดกุ้ง × ตัวคูณความหนาแน่น
  const MA = [P.cnt, P.mG, P.mR, P.mE], feed = env.feed, feedOld = env.feedOld || (P.zeroOld || (P.zeroOld = new Float32Array(N))), fAny = P.fAny || (P.fAny = new Float32Array(N)), qOld = 0.5, A = { c: new Float64Array(G), g: new Float64Array(G), r: new Float64Array(G), e: new Float64Array(G) }; let fedStep = 0, fedOldStep = 0, gainStep = 0;
  for (let c = 0; c < N; c++) fAny[c] = feed[c] + feedOld[c];   // อาหารที่กุ้งรับรู้/เก็บกินได้ = สด + ที่เปลี่ยนสภาพแล้ว (feedOld) ; ของเก่าให้พลังงานน้อยกว่า (qOld = สัดส่วนสารอาหารที่เหลือ ค่าประมาณ)
  const fDOof = (c) => { const doL = env.doL ? env.doL[c] : 6.5; return doL >= 5 ? 1 : doL <= 1.5 ? 0.05 : 0.05 + 0.95 * (doL - 1.5) / 3.5; };
  const natEff = (env.nat || 0) * natK, hasFood4 = (c) => { const cx = c % nx, cz = (c / nx) | 0; return fAny[c] > FM || (cx > 0 && fAny[c - 1] > FM) || (cx < nx - 1 && fAny[c + 1] > FM) || (cz > 0 && fAny[c - nx] > FM) || (cz < g.nz - 1 && fAny[c + nx] > FM); };
  // a) งบวันคืนตัว + เวลาไม่ได้กิน + ย่อย + โต (ตัวนิ่มไม่ย่อย/ไม่โต) -----------------------------
  for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; const fDO = fDOof(c); for (let k = 0; k < K; k++) { const ik = c * K + k, w = P.w[ik], eps = S.convEff(w, env, clamp(AT.tier * 0.15 + Math.max(0, (4 - (env.doL ? env.doL[c] : 6.5)) / 3) * 0.5, 0, 1), P.hp[ik], bioM2); P.need[ik] = S.adgRef(w) * S.GROWTH_CAL * spG * P.gene[k] * fT * fWater * fDO / eps; const pot = S.adgRef(w) * S.GROWTH_CAL * spG * P.gene[k] * fT * fWater * fDO * dtd, nfSize = w < 1 ? 1 : w < 10 ? 1 - 0.7 * (w - 1) / 9 : 0.3 * Math.sqrt(10 / w), capR = 3 * S.adgRef(w) * S.GROWTH_CAL * spG; let totG = 0, gain = 0;
    for (let s = 0; s < NS_; s++) { const b = idx(P, c, k, s, 0); for (let jj = 0; jj < G; jj++) { A.c[jj] = 0; A.g[jj] = 0; A.r[jj] = 0; A.e[jj] = 0; }
      for (let j = 0; j < G; j++) { const m = P.cnt[b + j]; if (!(m > 0)) continue; const gc = P.mG[b + j] / m, res = P.mR[b + j] / m, em = P.mE[b + j] / m; if (s === 2) { put(A, G, cen[j] * eDec, m, gc, res, em + dth); continue; }
        totG += m; const dig = gc * eDig, nat = env.nat > 0 ? Math.max(0, pot / eps - dig - res / eps) * Math.min(1, env.nat) * nfSize * natK * (1 - cen[j]) : 0; natAcc += m * nat; const _n2 = nat, avail = res + (dig + nat) * eps, use = Math.min(pot, avail); gain += m * use; put(A, G, Math.min(1, cen[j] * eDec + (P.need[ik] > 0 ? nat / P.need[ik] : 0)), m, gc - dig, Math.min(avail - use, capR), em + dth); }   /* อาหารธรรมชาติที่กินก็นับเข้างบอิ่ม (เจ้าของสั่ง: รวมทุกแหล่งต้องไม่เกินความต้องการต่อวัน) ; กุ้งอิ่มแล้วไม่หาอาหารธรรมชาติ */
      for (let j = 0; j < G; j++) { P.cnt[b + j] = A.c[j]; P.mG[b + j] = A.g[j]; P.mR[b + j] = A.r[j]; P.mE[b + j] = A.e[j]; } }
    if (totG > 0) { P.w[ik] = w + gain / totG; gainStep += gain; epsS += eps * totG; epsW += totG; } } }
  P.stats.gain += gainStep; P.stats.natEaten = (P.stats.natEaten || 0) + natAcc; if (epsW > 0) P.lastEps = epsS / epsW;
  // b) เปลี่ยนระยะลอกคราบ (อัตราจากรอบลอกคราบ: ระหว่างลอก 82% ก่อนลอก 12% ตัวนิ่ม 6% ของรอบ) -------------------------
  for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; const fDO = fDOof(c), qm = q10 * (0.5 + 0.5 * fWater * fDO); for (let k = 0; k < K; k++) { const base = S.molt_days(P.w[c * K + k]) * 24 * spMolt; for (let j = 0; j < G; j++) { const stv = 1 + 11 * Math.pow(Math.max(0, 1 - cen[j] / 0.3), 2), cyc = base * (1.3 - 0.7 * cen[j]) * stv, p01 = 1 - Math.exp(-qm / (0.82 * cyc) * dth), p12 = 1 - Math.exp(-qm / (0.12 * cyc) * dth), p20 = 1 - Math.exp(-dth / AT.soft / clamp(0.06 * cyc, 0.5, 12)); const i0 = idx(P, c, k, 0, j), i1 = i0 + G, i2 = i0 + 2 * G; for (let qa = 0; qa < 4; qa++) { const arr = MA[qa]; const a0 = arr[i0], a1 = arr[i1], a2 = arr[i2], f01 = a0 * p01, f12 = a1 * p12, f20 = a2 * p20; arr[i0] = a0 - f01 + f20; arr[i1] = a1 + f01 - f12; arr[i2] = a2 + f12 - f20; } } } }
  // c) กลิ่น + ไล่กลิ่น (เฉพาะกุ้งหิวที่ไม่ใช่ตัวนิ่ม) ---------------------------------------------
  { const sc = new Float64Array(N), scT = new Float64Array(N); sc.set(fAny); const PN = clamp(Math.round(144 / (0.72 * g.cs * g.cs)), 10, 400);
    for (let ps = 0; ps < PN; ps++) { for (let c = 0; c < N; c++) { if (!g.mask[c]) { scT[c] = 0; continue; } const cx = c % nx, cz = (c / nx) | 0, s0 = sc[c], l = cx > 0 && g.mask[c - 1] ? sc[c - 1] : s0, r = cx < nx - 1 && g.mask[c + 1] ? sc[c + 1] : s0, u = cz > 0 && g.mask[c - nx] ? sc[c - nx] : s0, d = cz < g.nz - 1 && g.mask[c + nx] ? sc[c + nx] : s0; scT[c] = 0.28 * s0 + 0.18 * (l + r + u + d); } sc.set(scT); }
    const kS = 1 - Math.exp(-dt / 900); for (let c = 0; c < N; c++) { P.scentS[c] += (sc[c] - P.scentS[c]) * kS; sc[c] = P.scentS[c]; }
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (let c = 0; c < N; c++) { P.scDir[c] = 99; P.scV[c] = 0; if (!g.mask[c]) continue; const cx = c % nx, cz = (c / nx) | 0; let sv = sc[c] * 1.005 + 0.0002; for (const dr of DIRS) { const x2 = cx + dr[0], z2 = cz + dr[1]; if (x2 < 0 || x2 >= nx || z2 < 0 || z2 >= g.nz) continue; const nc = z2 * nx + x2; if (g.mask[nc] && sc[nc] > sv) { sv = sc[nc]; P.scDir[c] = Math.atan2(dr[1], dr[0]); P.scV[c] = sv; } } } }
  const hopsMax = Math.min(60, Math.max(g.cs * 1.5, 0.2 * dt)), moves = [];
  for (let c = 0; c < N; c++) { if (!g.mask[c] || !(P.scDir[c] < 50) || hasFood4(c)) continue; const sv = P.scV[c], phi = 0.9 * (sv / (sv + 0.02)); let cur = c; for (let s2 = 0, st2 = Math.max(1, Math.floor(hopsMax / g.cs)); s2 < st2; s2++) { if (fAny[cur] > FM) break; const a2 = P.scDir[cur]; if (a2 >= 50) break; const cx2 = cur % nx + Math.round(Math.cos(a2)), cz2 = ((cur / nx) | 0) + Math.round(Math.sin(a2)); if (cx2 < 0 || cx2 >= nx || cz2 < 0 || cz2 >= g.nz || !g.mask[cz2 * nx + cx2]) break; cur = cz2 * nx + cx2; } if (cur !== c) moves.push([c, cur, phi]); }
  for (const [c, d, phi] of moves) { for (let k = 0; k < K; k++) { let nd = 0, ms = 0; for (let s = 0; s < NS_; s++) for (let j = 0; j < G; j++) nd += P.cnt[idx(P, d, k, s, j)]; for (let s = 0; s < 2; s++) for (let j = 0; j < G; j++) { if (cen[j] >= hungryCut) continue; const is = idx(P, c, k, s, j), id = idx(P, d, k, s, j), f = P.cnt[is] * phi; if (!(f > 0)) continue; const fg = P.mG[is] * phi, fr = P.mR[is] * phi, fe = P.mE[is] * phi; P.cnt[is] -= f; P.mG[is] -= fg; P.mR[is] -= fr; P.mE[is] -= fe; P.cnt[id] += f; P.mG[id] += fg; P.mR[id] += fr; P.mE[id] += fe; ms += f; } if (ms > 0) { const i1 = c * K + k, i2 = d * K + k; P.w[i2] = (P.w[i2] * nd + P.w[i1] * ms) / (nd + ms); } } }
  // d) กิน: ความต้องการ = งบวันที่เหลือ×(1−e^(−R·dt)) ; ก่อนลอก ×0.6 ; ตัวนิ่มไม่กิน -------------------
  for (let c = 0; c < N; c++) { if (!g.mask[c] || !(fAny[c] > 0)) continue; const fDO = fDOof(c); let Dm = 0;
    for (let k = 0; k < K; k++) { const w = P.w[c * K + k], Aeff = P.need[c * K + k], rate = rateOf(w) * S.pelletFactor(w, env.dmm); for (let s = 0; s < 2; s++) { const sf = s === 1 ? 0.6 : 1, b = idx(P, c, k, s, 0); for (let j = 0; j < G; j++) { const m = P.cnt[b + j]; if (m > 0) Dm += m * Aeff * (1 - cen[j]) * rate * sf; } } }
    if (!(Dm > 0)) continue; const scaleF = Math.min(1, feed[c] / Dm), remD = Dm * (1 - scaleF), scaleO = remD > 0 ? Math.min(1, feedOld[c] / remD) : 0, scale = scaleF + (1 - scaleF) * scaleO; let eatTot = 0;   // กินของสดก่อน ที่ยังหิวอยู่ไปเก็บกินของที่เปลี่ยนสภาพ (feedOld)
    for (let k = 0; k < K; k++) { const w = P.w[c * K + k], Aeff = P.need[c * K + k], rate = rateOf(w) * S.pelletFactor(w, env.dmm);
      for (let s = 0; s < 2; s++) { const sf = s === 1 ? 0.6 : 1, b = idx(P, c, k, s, 0); for (let jj = 0; jj < G; jj++) { A.c[jj] = 0; A.g[jj] = 0; A.r[jj] = 0; A.e[jj] = 0; }
        for (let j = 0; j < G; j++) { const m = P.cnt[b + j]; if (!(m > 0)) continue; const gc = P.mG[b + j] / m, res = P.mR[b + j] / m, em = P.mE[b + j] / m, want = Aeff * (1 - cen[j]) * rate * sf, got = want * scale, gotF = want * scaleF, gotO = got - gotF; eatTot += m * got; put(A, G, Math.min(1, cen[j] + (Aeff > 0 ? got / Aeff : 0)), m, gc + gotF + qOld * gotO, res, got > 1e-9 ? 0 : em); }
        for (let j = 0; j < G; j++) { P.cnt[b + j] = A.c[j]; P.mG[b + j] = A.g[j]; P.mR[b + j] = A.r[j]; P.mE[b + j] = A.e[j]; } } }
    { const eF = Dm * scaleF, eO = eatTot - eF; feed[c] = Math.max(0, feed[c] - eF); feedOld[c] = Math.max(0, feedOld[c] - eO); fedStep += eF; fedOldStep += eO; } }
  P.stats.fed += fedStep; P.stats.fedOld = (P.stats.fedOld || 0) + fedOldStep;
  // e) กินกันเอง: นักล่า (ไม่ได้กิน >3–4 ชม. + หิวเกินครึ่ง) กินตัวนิ่ม ถ้ารอบตัวไม่มีอาหารและธรรมชาติ(×%สายพันธุ์) <10% ; ที่หลบลดเสี่ยง 50% -------------
  if (natEff < 0.10) for (let c = 0; c < N; c++) { if (!g.mask[c] || hasFood4(c)) continue; let pred = 0; for (let k = 0; k < K; k++) for (let s = 0; s < 2; s++) { const b = idx(P, c, k, s, 0); for (let j = 0; j < G; j++) { if (cen[j] >= 0.5) continue; const m = P.cnt[b + j]; if (m > 0) pred += m * clamp(P.mE[b + j] / m - 3, 0, 1); } }
    if (!(pred > 0)) continue; const pd = 3 * pred / (area * D), ref = env.refuge ? env.refuge[c] : 0;
    for (let k = 0; k < K; k++) { const w = P.w[c * K + k], lam = KCAN * (pd / 75) * clamp((w - 0.05) / 1.5, 0, 1) * (1 - 0.5 * ref), loss = 1 - Math.exp(-lam * dth); if (!(loss > 0)) continue; const b = idx(P, c, k, 2, 0); for (let j = 0; j < G; j++) { const m = P.cnt[b + j]; if (!(m > 0)) continue; const d = m * loss; P.stats.dead += d; P.stats.deadEaten += d; (P.deadOrgCell || (P.deadOrgCell = new Float64Array(N)))[c] += d * P.w[c * K + k] * 0.22; P.cnt[b + j] -= d; P.mG[b + j] *= 1 - loss; P.mR[b + j] *= 1 - loss; P.mE[b + j] *= 1 - loss; } } }
  // e2) สุขภาพ (hp ไหลเข้าหาเป้า: เครียดน้อย→ไม่ตาย เครียดหนัก→ตาย ลดเร็ว 12 ชม. ฟื้นช้า 48 ชม.): ความเครียด S(ช่อง) จากค่าน้ำ/DO/อุณหภูมิ/สารพิษ/โรค → hp (โมเมนตัม ลดเร็ว ฟื้นช้า) → ตายแบบค่าคาดหมายตาม hp ของแต่ละกลุ่มพันธุกรรม (ไม่มีลูกเต๋า)
  for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; const doL = env.doL ? env.doL[c] : 6.5, sDO = doL >= 4 ? 0 : clamp((4 - doL) / 3, 0, 1.2) * (doL < 1.5 ? 1.6 : 1), sT = clamp((T - 33) / 4, 0, 1.5) + clamp((24 - T) / 6, 0, 1.5), sN = 0, sP = clamp((6.8 - env.pH) / 1, 0, 1) + clamp((env.pH - 9.2) / 1, 0, 1), S0h = sDO + sT + sN + sP + 1.5 * (env.tox || 0) + (env.disease || 0);
    for (let k = 0; k < K; k++) { const ik = c * K + k, Se = S0h / P.tol[k]; let hp = P.hp[ik]; const hp0 = hp, tgt = clamp(1.15 - 0.9 * Se, 0, 1), tc = tgt < hp ? 12 : 48; hp += (tgt - hp) * (1 - Math.exp(-dth / tc)); if (AT.hpDay > 0) hp = Math.min(hp, hp0) - AT.hpDay * dtd; hp = Math.max(0, hp); P.hp[ik] = hp; /* แอมโมเนีย/ไนไตรท์ระดับ ≥3: พลังชีวิตลด 10%/วัน ไม่ฟื้น */ if (hp >= 0.5) continue; const rate = 0.08 * Math.pow((0.5 - hp) / 0.5, 2), loss = 1 - Math.exp(-rate * dth); const shDO = sDO / (S0h || 1), shDis = (env.disease || 0) / (S0h || 1), dOC = P.deadOrgCell || (P.deadOrgCell = new Float64Array(N)); for (let s = 0; s < NS_; s++) { const b = idx(P, c, k, s, 0); for (let j = 0; j < G; j++) { const d = P.cnt[b + j] * loss; if (!(d > 0)) continue; P.stats.dead += d; P.stats.deadEnv += d; P.stats.deadDO = (P.stats.deadDO || 0) + d * shDO; P.stats.deadDisease = (P.stats.deadDisease || 0) + d * shDis; P.stats.deadWater = (P.stats.deadWater || 0) + d * (1 - shDO - shDis); dOC[c] += d * P.w[ik] * 0.22; P.cnt[b + j] -= d; P.mG[b + j] *= 1 - loss; P.mR[b + j] *= 1 - loss; P.mE[b + j] *= 1 - loss; } } } }
  // e3) แอมโมเนีย/ไนไตรท์สูง (ระดับ ≥2): ตัวที่กำลังลอกคราบ (นิ่ม) ตาย อัตรา 0.5/ชม.
  if (AT.moltDeath) { const loss = 1 - Math.exp(-0.5 * dth), dOC2 = P.deadOrgCell || (P.deadOrgCell = new Float64Array(N)); for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; for (let k = 0; k < K; k++) { const b = idx(P, c, k, 2, 0); for (let j = 0; j < G; j++) { const d = P.cnt[b + j] * loss; if (!(d > 0)) continue; P.stats.dead += d; P.stats.deadWater = (P.stats.deadWater || 0) + d; dOC2[c] += d * P.w[c * K + k] * 0.22; P.cnt[b + j] -= d; P.mG[b + j] *= 1 - loss; P.mR[b + j] *= 1 - loss; P.mE[b + j] *= 1 - loss; } } } }
  // f) ตายธรรมชาติ 0.06%/วัน + ก่อนลอกไปรอที่หลบ ------------------------------------------------
  { const f = 1 - Math.exp(-0.0006 * dtd); for (let i = 0; i < P.cnt.length; i++) { const d = P.cnt[i] * f; if (d > 0) { P.stats.dead += d; P.stats.deadNat += d; (P.deadOrgCell || (P.deadOrgCell = new Float64Array(N)))[(i / (K * NS_ * G)) | 0] += d * P.w[((i / (K * NS_ * G)) | 0) * K + (((i / (NS_ * G)) | 0) % K)] * 0.22; P.cnt[i] -= d; P.mG[i] *= 1 - f; P.mR[i] *= 1 - f; P.mE[i] *= 1 - f; } } }
  if (env.refuge) { const fr = 0.3 * (1 - Math.exp(-dth)); for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; const cx = c % nx, cz = (c / nx) | 0; let best = c, bv = env.refuge[c] + 0.05; for (const nc of [cx > 0 ? c - 1 : -1, cx < nx - 1 ? c + 1 : -1, cz > 0 ? c - nx : -1, cz < g.nz - 1 ? c + nx : -1]) if (nc >= 0 && g.mask[nc] && env.refuge[nc] > bv) { bv = env.refuge[nc]; best = nc; } if (best === c) continue; for (let k = 0; k < K; k++) for (let j = 0; j < G; j++) { const is = idx(P, c, k, 1, j), id = idx(P, best, k, 1, j), f = P.cnt[is] * fr; if (!(f > 0)) continue; const fg = P.mG[is] * fr, fr2 = P.mR[is] * fr, fe = P.mE[is] * fr; P.cnt[is] -= f; P.mG[is] -= fg; P.mR[is] -= fr2; P.mE[is] -= fe; P.cnt[id] += f; P.mG[id] += fg; P.mR[id] += fr2; P.mE[id] += fe; } } }
  // g) เดินเล่น = แพร่แบบ Gaussian (ค่าคาดหมายของการเดินสุ่ม ก้าวละ ≤5 ม.) — ตัวนิ่มขยับ ×0.1 ; กุ้งหิวในช่องมีอาหารขยับ ×foundSlow --------
  { const mv0 = Math.min(5, 0.05 * dt * 0.8), dv = P.dfVarK || (P.dfVarK = new Float64Array(K)); for (let kk = 0; kk < K; kk++) dv[kk] += mv0 * mv0; const kRun = (P.dfRot = ((P.dfRot || 0) + 1) % K), mv = Math.sqrt(dv[kRun]), sigC = mv / (Math.SQRT2 * g.cs), run = true; dv[kRun] = 0; if (run && sigC > 0.15) { let nm = 0, bw = 0; for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; nm++; for (let k = 0; k < K; k++) { let tt = 0; for (let s = 0; s < NS_; s++) for (let j = 0; j < G; j++) tt += P.cnt[idx(P, c, k, s, j)]; bw += tt * P.w[c * K + k]; } } const crowd = env.crowd != null ? env.crowd : clamp(bw / 1000 / Math.max(0.05, nm * area / 1600) / 300, 0.2, 1.6), foundSlow = 1 - 0.8 * Math.sqrt(Math.min(1, crowd)); diffuse(P, hasFood4, hungryCut, sigC, foundSlow, kRun, kRun + 1); } }
  P.t += dt;
}
// แพร่แบบ Gaussian ประมาณด้วย box blur 3 รอบ (ใช้ running sum O(1) ต่อช่อง ไม่ขึ้นกับ σ) — เร็วกว่า kernel จริง ~10 เท่า ; ค่านอกบ่อ = 0 (ตัวทำให้เป็นมาตรฐานด้วย mask ใน diffuse ชดเชยอยู่แล้ว)
let _kern = null; function kernel(sig) { const key = sig.toFixed(3); if (_kern && _kern.key === key) return _kern; let b = Math.round(Math.sqrt(4 * sig * sig + 1)); if (b % 2 === 0) b += 1; return (_kern = { key, b, h: (b - 1) / 2 }); }
function box1(src, dst, n, stride, cnt, so, h) { const inv = 1 / (2 * h + 1); for (let l = 0; l < cnt; l++) { const base = l * so; let acc = 0; for (let i = 0; i <= h && i < n; i++) acc += src[base + i * stride]; for (let i = 0; i < n; i++) { dst[base + i * stride] = acc * inv; const add = i + h + 1, sub = i - h; if (add < n) acc += src[base + add * stride]; if (sub >= 0) acc -= src[base + sub * stride]; } } }
function blur(src, dst, nx, nz, ker, tmp) { const h = ker.h; if (h < 1) { dst.set(src); return; } box1(src, tmp, nx, 1, nz, nx, h); box1(tmp, dst, nx, 1, nz, nx, h); box1(dst, tmp, nx, 1, nz, nx, h); box1(tmp, dst, nz, nx, nx, 1, h); box1(dst, tmp, nz, nx, nx, 1, h); box1(tmp, dst, nz, nx, nx, 1, h); }
function diffuse(P, hasFood4, hungryCut, sigC, foundSlow, kLo, kHi) {
  const g = P.grid, N = P.N, K = P.K, G = P.G, NS_ = P.NS, nx = g.nx, nz = g.nz, ker = kernel(sigC), tmp = new Float64Array(N), mobSrc = new Float64Array(N), out = new Float64Array(N), Zinv = new Float64Array(N), food = new Uint8Array(N);
  { const mk = new Float64Array(N); for (let c = 0; c < N; c++) mk[c] = g.mask[c] ? 1 : 0; blur(mk, out, nx, nz, ker, tmp); for (let c = 0; c < N; c++) Zinv[c] = g.mask[c] && out[c] > 0 ? 1 / out[c] : 0; for (let c = 0; c < N; c++) food[c] = g.mask[c] && hasFood4(c) ? 1 : 0; }
  const nW = new Float64Array(N * K), tW = new Float64Array(N * K);   // มวลที่ขยับได้ต่อ (ช่อง,กลุ่ม) และโมเมนตัมน้ำหนัก
  const arrs = [P.cnt, P.mG, P.mR, P.mE];
  for (let k = kLo; k < kHi; k++) for (let s = 0; s < NS_; s++) for (let j = 0; j < G; j++) {
    const sl = s === 2 ? 0.1 : 1, hung = s !== 2 && P.cen[j] < hungryCut; { let any = false; for (let c = 0; c < N; c++) if (P.cnt[idx(P, c, k, s, j)] > 1e-9) { any = true; break; } if (!any) continue; }
    for (let q = 0; q < 4; q++) { const arr = arrs[q]; for (let c = 0; c < N; c++) { if (!g.mask[c]) { mobSrc[c] = 0; continue; } const mf = (hung && food[c] ? foundSlow : 1) * sl, i = idx(P, c, k, s, j), v = arr[i]; mobSrc[c] = v * mf * Zinv[c]; if (q === 0) { nW[c * K + k] += v * mf; tW[c * K + k] += v * mf * P.w[c * K + k]; } }
      blur(mobSrc, out, nx, nz, ker, tmp);
      for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; const mf = (hung && food[c] ? foundSlow : 1) * sl, i = idx(P, c, k, s, j); arr[i] = arr[i] * (1 - mf) + out[c]; } }
  }
  // น้ำหนักเฉลี่ยต่อ (ช่อง,กลุ่ม) หลังผสม — คิดจากโมเมนตัมที่ขยับได้แบบเดียวกัน
  for (let k = kLo; k < kHi; k++) { for (let c = 0; c < N; c++) { mobSrc[c] = g.mask[c] ? nW[c * K + k] * Zinv[c] : 0; } blur(mobSrc, out, nx, nz, ker, tmp); const inN = Float64Array.from(out); for (let c = 0; c < N; c++) mobSrc[c] = g.mask[c] ? tW[c * K + k] * Zinv[c] : 0; blur(mobSrc, out, nx, nz, ker, tmp); for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; let tot = 0; for (let s = 0; s < NS_; s++) for (let j = 0; j < G; j++) tot += P.cnt[idx(P, c, k, s, j)]; const stayN = tot - inN[c]; /* มวลทั้งหมดหลังผสม = ที่อยู่เดิม + ที่มาใหม่ */ const oldStay = (() => 0)(); const prevTot = tot - inN[c] + nW[c * K + k]; /* ก่อนผสมโดยประมาณ */ const wStay = P.w[c * K + k] * Math.max(0, prevTot - nW[c * K + k]); const nNew = Math.max(0, prevTot - nW[c * K + k]) + inN[c]; if (nNew > 1e-12) P.w[c * K + k] = (wStay + out[c]) / nNew; } }
}
function summary(P) {
  const N = P.N, K = P.K, G = P.G; let n = 0, sw = 0, hs = 0, soft = 0, pre = 0;
  for (let c = 0; c < N; c++) { if (!P.grid.mask[c]) continue; for (let k = 0; k < K; k++) for (let s = 0; s < P.NS; s++) { const b = idx(P, c, k, s, 0); for (let j = 0; j < G; j++) { const t = P.cnt[b + j]; if (!(t > 0)) continue; n += t; sw += t * P.w[c * K + k]; hs += t * (1 - P.cen[j]); if (s === 2) soft += t; if (s === 1) pre += t; } } }
  return { alive: n, mean: sw / n, hungry: hs / n, soft: soft / n, pre: pre / n };
}


// ============ ตัวแปลงเข้าเกม (ใช้แทนประชากรรายตัวของ shrimp.js เมื่อเปิด flag) ============
// pop = { eng:P(ค่าคาดหมาย), grid, n(=ความยาวอาร์เรย์วาด 3D), alive(จริง), stats, ... } ; ฟังก์ชัน summary/sampleWeigh/inspect/save/load/stepSlice ให้ผลรูปเดียวกับ shrimp.js
const KC = 3, GC = 6, NSC = 3, WCV = 0.12, RMAX = 6000;   // WCV = ความแปรปรวนน้ำหนักในกลุ่มเดียวกัน (สมมติ 12% = ค่าตั้งต้นตอนปล่อย)
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gauss(r) { return Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r()); }
function tally(P) {   // จำนวนต่อ (ช่อง,กลุ่ม) + สัดส่วนระยะลอกคราบ/ระดับกิน
  const N = P.N, K = P.K, G = P.G, cn = new Float64Array(N * K); let alive = 0, soft = 0, pre = 0, hung = 0;
  for (let c = 0; c < N; c++) { if (!P.grid.mask[c]) continue; for (let k = 0; k < K; k++) { let tt = 0; for (let s = 0; s < NSC; s++) { const b = idx(P, c, k, s, 0); let ss = 0; for (let j = 0; j < G; j++) { const m = P.cnt[b + j]; ss += m; hung += m * (1 - P.cen[j]); } tt += ss; if (s === 2) soft += ss; else if (s === 1) pre += ss; } cn[c * K + k] = tt; alive += tt; } }
  return { cn, alive, soft: alive ? soft / alive : 0, pre: alive ? pre / alive : 0, hungry: alive ? hung / alive : 0 };
}
function popCreate(o) {
  const g = o.grid, P = create({ grid: g, n: o.n, w0: o.w0 || 0.01, strain: o.strain || 'other', K: KC, G: GC, R: 0 }), N = g.N;
  { const wc = new Float64Array(N); let sum = 0, nm = 0; for (let c = 0; c < N; c++) if (g.mask[c]) { nm++; let v = 1; if (Array.isArray(o.spots) && o.spots.length) { v = 0; const x = g.x0 + (c % g.nx) * g.cs, z = g.z0 + ((c / g.nx) | 0) * g.cs; for (const q of o.spots) { const d2 = (x - q.x) * (x - q.x) + (z - q.z) * (z - q.z); v += (q.n || 1) * Math.exp(-d2 / (2 * 2.6 * 2.6)); } v += 1e-6; } wc[c] = v; sum += v; }
    for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; const f = wc[c] / sum * nm; for (let k = 0; k < KC; k++) for (let s = 0; s < NSC; s++) { const b = idx(P, c, k, s, 0); for (let j = 0; j < GC; j++) { P.cnt[b + j] *= f; P.mG[b + j] *= f; P.mR[b + j] *= f; P.mE[b + j] *= f; } } } }
  return wrapPop(P, o.n, o);
}
function wrapPop(P, stocked, o) {
  const pop = { isPop: true, eng: P, grid: P.grid, strain: P.strain, rs: ((o && o.seed) || 1) >>> 0, lastT: new Float64Array(256), cursor: 0, t0: (o && o.t0) || 0, n: 0, alive: stocked, ra: 0, stats: { fed: 0, dead: 0, deadStarve: 0, deadDO: 0, deadWater: 0, deadMolt: 0, deadEaten: 0, deadDisease: 0, deadNat: 0, gain: 0, molts: 0, stocked }, diag: { n: 0, ate: 0, full: 0, soft: 0, nofood: 0, flt: 0, big: 0, nobud: 0 } };
  Object.defineProperty(pop, 'slices', { get() { return 1; }, set() { }, enumerable: true });
  syncPop(pop); return pop;
}
function syncPop(pop) {   // อัปเดตจำนวนรอด + สถิติ + กุ้งตัวอย่างสำหรับวาด 3D (ตัวแทนจากการกระจาย ไม่ย้อนกลับเข้าโมเดล)
  const P = pop.eng, T = tally(P), K = P.K, g = P.grid, st = pop.stats, es = P.stats; pop._t = T; pop.alive = Math.round(T.alive);
  st.fed = es.fed; st.fedOld = es.fedOld || 0; st.natEaten = es.natEaten || 0; st.gain = es.gain; st.dead = es.dead; st.deadEaten = es.deadEaten || 0; st.deadNat = es.deadNat || 0; st.deadDO = es.deadDO || 0; st.deadWater = es.deadWater || 0; st.deadDisease = es.deadDisease || 0;
  const R = Math.min(RMAX, Math.max(0, Math.round(T.alive))); if (R !== pop.ra || !pop.x) { pop.ra = R; pop.n = R; pop.x = new Float32Array(R); pop.z = new Float32Array(R); pop.w = new Float32Array(R); pop.gut = new Float32Array(R); pop.hd = new Float32Array(R); pop.y = new Float32Array(R); pop.st = new Uint8Array(R); pop.ok = new Uint8Array(R).fill(1); pop.slotOf = null; pop.stamp = null; }
  if (!R) return; const rng = mulberry((pop.rs + (pop.cursor | 0)) >>> 0), stride = T.alive / R; let acc = 0, ci = 0, next = stride * 0.5, cs = g.cs;
  for (let c = 0; c < P.N && ci < R; c++) { if (!g.mask[c]) continue; for (let k = 0; k < K && ci < R; k++) { const n = T.cn[c * K + k]; if (!(n > 0)) continue; acc += n; const w = P.w[c * K + k]; while (ci < R && next <= acc) { pop.x[ci] = g.x0 + (c % g.nx) * cs + (rng() - 0.5) * cs; pop.z[ci] = g.z0 + ((c / g.nx) | 0) * cs + (rng() - 0.5) * cs; pop.w[ci] = Math.max(0.001, w * (1 + WCV * gauss(rng))); const u = rng(); pop.st[ci] = u < T.soft ? 2 : u < T.soft + T.pre ? 1 : 0; pop.gut[ci] = rng() < T.hungry ? 0.2 : 0.8; pop.hd[ci] = rng() * 6.28; pop.y[ci] = 0.05 + 0.5 * rng(); ci++; next += stride; } } }
  for (; ci < R; ci++) pop.ok[ci] = 0;
}
function popStepSlice(pop, env, dts) {
  // เกมเรียกถี่ (ทุก ≥120 วิเกม) แต่เครื่องยนต์คำนวณจริงทุก ≥1800 วิเกมสะสม (ผลเท่ากับ 1800/3600 วิ) — รอบที่ข้ามคืนอัตรา o2/tan/det ล่าสุด ×dts ให้ระบบน้ำไม่สะดุด
  pop._acc = (pop._acc || 0) + dts; if (pop._acc < 1800 && pop._rate) { const r = pop._rate; return { o2: r.o2 * dts, tan: r.tan * dts, det: r.det * dts, fed: 0, dead: 0, molts: 0, alive: pop.alive, deadOrg: null, dig: 0, digW: 0, roam: 0, natG: 0 }; } dts = pop._acc; pop._acc = 0;
  const P = pop.eng, out = { o2: 0, tan: 0, det: 0, fed: 0, dead: 0, molts: 0, alive: 0, deadOrg: null, dig: 0, digW: 0, roam: 0, natG: 0 }, T0 = pop._t || tally(P), K = P.K;
  let resp = 0; { const q10 = Math.pow(2, (env.T - 28) / 10); for (let c = 0; c < P.N; c++) for (let k = 0; k < K; k++) { const n = T0.cn[c * K + k]; if (n > 0) resp += n * 0.25 * Math.pow(P.w[c * K + k], 0.8); } resp *= q10 * (dts / 3600) * 1.1; }
  const nSub = Math.max(1, Math.ceil(dts / 3600)), h = dts / nSub, protein = env.protein || 0.38, e2 = { T: env.T, sal: env.sal, pH: env.pH, nh3: env.nh3, no2: env.no2, tox: env.tox || 0, disease: Math.min(1.5, (env.risk || 0) * 2), tan: env.tan, feedOld: env.feedOld, protein: env.protein, fouling: env.fouling, nat: env.nat, dmm: env.dmm, doL: env.doL, feed: env.feed, refuge: env.refuge, depth: env.depth };
  const fed0 = P.stats.fed + (P.stats.fedOld || 0), g0 = P.stats.gain, d0 = P.stats.dead, nat0 = P.stats.natEaten || 0; for (let s = 0; s < nSub; s++) step(P, e2, h);
  const fed = P.stats.fed + (P.stats.fedOld || 0) - fed0, gain = P.stats.gain - g0, natG = Math.max(0, (P.stats.natEaten || 0) - nat0);
  out.fed = fed; out.dead = P.stats.dead - d0; out.natG = natG; out.tan = (fed + natG) * 1000 * protein * 0.16 * 0.45; out.det = (fed + natG) * 0.15; out.o2 = resp + (fed + natG) * 0.25 * 1000;
  if (P.deadOrgCell) { for (let c = 0; c < P.N; c++) { if (P.deadOrgCell[c] > 0) { (out.deadOrg || (out.deadOrg = [])).push(c, P.deadOrgCell[c]); P.deadOrgCell[c] = 0; } } }
  pop._rate = { o2: out.o2 / dts, tan: out.tan / dts, det: out.det / dts }; pop.cursor++; syncPop(pop); pop.lastAmm = S.ammTier(env.tan, env.no2, env.sal); pop.lastEps = P.lastEps; out.alive = pop.alive; pop.lastNat = env.nat; return out;
}
function popSummary(pop) {
  const P = pop.eng, T = pop._t || tally(P), K = P.K; let n = 0, s = 0, s2 = 0, want = 0, hp = 0; const strain = P.strain;
  for (let c = 0; c < P.N; c++) for (let k = 0; k < K; k++) { const m = T.cn[c * K + k]; if (!(m > 0)) continue; const w = P.w[c * K + k]; n += m; s += m * w; s2 += m * w * w; want += m * (P.need[c * K + k] > 0 ? P.need[c * K + k] : S.appetite(strain, w) * P.gene[k]); hp += m * P.hp[c * K + k]; }
  const mean = n ? s / n : 0, sd = n ? Math.sqrt(Math.max(0, s2 / n - mean * mean) + (WCV * mean) * (WCV * mean)) : 0;
  return { alive: Math.round(n), mean, sd, cv: mean > 0 ? sd / mean : 0, biomassKg: s / 1000, hungry: T.hungry, gutEmpty: T.hungry, wantKg: want / 1000, wantPct: s > 0 ? want / s : 0, soft: T.soft, pre: T.pre, hp: n ? hp / n : 0, survival: pop.stats.stocked ? n / pop.stats.stocked : 0 };
}
function popSampleWeigh(pop, k, seed) {
  const P = pop.eng, T = pop._t || tally(P), K = P.K, out = [], rng = mulberry(seed || 7); if (!(T.alive > 0)) return out; const tot = T.alive;
  for (let t = 0; t < k; t++) { let u = rng() * tot, c = 0, kk = 0, done = false; for (c = 0; c < P.N && !done; c++) for (kk = 0; kk < K; kk++) { const m = T.cn[c * K + kk]; if (u < m) { done = true; break; } u -= m; } c = Math.min(P.N - 1, c - 1 < 0 ? 0 : c - 1); out.push(Math.max(0.001, P.w[c * K + kk % K] * (1 + WCV * gauss(rng)))); }
  return out;
}
function popInspect(pop, x, z, r, Dd) {
  const P = pop.eng, g = P.grid, T = pop._t || tally(P), K = P.K, c = Math.max(0, Math.min(g.nz - 1, Math.round((z - g.z0) / g.cs))) * g.nx + Math.max(0, Math.min(g.nx - 1, Math.round((x - g.x0) / g.cs))), frac = Math.min(1, Math.PI * r * r / (g.cs * g.cs));
  let m = 0, sw = 0; for (let k = 0; k < K; k++) { const q = T.cn[c * K + k]; m += q; sw += q * P.w[c * K + k]; } const n = Math.round(m * frac), meanW = m ? sw / m : 0, hp = (P.hp[c * K] + P.hp[c * K + 1] + P.hp[c * K + 2]) / 3;
  return { n, layers: { surf: Math.round(n * 0.2), mid: Math.round(n * 0.3), bot: n - Math.round(n * 0.2) - Math.round(n * 0.3) }, idx: [], meanW, minW: meanW * 0.8, maxW: meanW * 1.2, cv: WCV, gutMean: 1 - T.hungry, gutEmpty: T.hungry, gutFull: 0, antBroken: 0, liverOk: hp > 0.8 ? 1 : 0, liverPale: hp > 0.5 && hp <= 0.8 ? 1 : 0, liverBad: hp <= 0.5 ? 1 : 0, gillDirty: 0, gillMean: 0.05, stressMean: 1 - hp, stressHigh: hp < 0.5 ? 1 : 0, soft: T.soft, pre: T.pre, hpMean: hp, hpLow: hp < 0.5 ? 1 : 0, cond: 0.8, cramp: 0 };
}
function popSave(pop) {   // เก็บจำนวน+น้ำหนัก+hp ต่อ (ช่อง,กลุ่ม) และสัดส่วนระยะ/ระดับกินรวม — โหลดแล้วกระจายใหม่
  const P = pop.eng, T = pop._t || tally(P), K = P.K, G = P.G, N = P.N, cn = [], w = [], hp = [], sg = new Float64Array(NSC * G), mg = new Float64Array(NSC * G), mr = new Float64Array(NSC * G), me = new Float64Array(NSC * G);
  for (let i = 0; i < N * K; i++) { cn.push(Math.round(T.cn[i] * 10) / 10); w.push(Math.round(P.w[i] * 1000)); hp.push(Math.round(P.hp[i] * 100)); }
  for (let c = 0; c < N; c++) for (let k = 0; k < K; k++) for (let s = 0; s < NSC; s++) { const b = idx(P, c, k, s, 0); for (let j = 0; j < G; j++) { const q = s * G + j; sg[q] += P.cnt[b + j]; mg[q] += P.mG[b + j]; mr[q] += P.mR[b + j]; me[q] += P.mE[b + j]; } }
  const tt = T.alive || 1, f = (a) => Array.from(a, (v, q) => Math.round((sg[q] > 0 ? v / sg[q] : 0) * 1e5) / 1e5);
  return { eng: 'pop', strain: P.strain, N, K, G, alive: Math.round(T.alive), t0: pop.t0, rs: pop.rs, stats: Object.assign({}, pop.stats), cn, w, hp, frac: Array.from(sg, (v) => Math.round(v / tt * 1e6) / 1e6), gAvg: f(mg), rAvg: f(mr), eAvg: f(me) };
}
function popLoad(o, grid, seed) {
  const P = create({ grid, n: 1, w0: 0.01, strain: o.strain, K: o.K, G: o.G, R: 0 }), K = P.K, G = P.G, N = P.N; P.cnt.fill(0); P.mG.fill(0); P.mR.fill(0); P.mE.fill(0);
  const same = o.N === N; let uni = 0; if (!same) { let nm = 0; for (let c = 0; c < N; c++) if (grid.mask[c]) nm++; uni = o.alive / nm / K; let ws = 0, tn = 0; for (let i = 0; i < o.w.length; i++) { ws += o.w[i] * o.cn[i]; tn += o.cn[i]; } for (let c = 0; c < N; c++) for (let k = 0; k < K; k++) { P.w[c * K + k] = tn ? ws / tn / 1000 : 0.01; P.hp[c * K + k] = 1; } }
  for (let c = 0; c < N; c++) { if (!grid.mask[c]) continue; for (let k = 0; k < K; k++) { const ik = c * K + k, n = same ? o.cn[ik] : uni; if (same) { P.w[ik] = o.w[ik] / 1000 || 0.01; P.hp[ik] = o.hp[ik] / 100; } for (let s = 0; s < NSC; s++) { const b = idx(P, c, k, s, 0); for (let j = 0; j < G; j++) { const q = s * G + j, m = n * o.frac[q]; P.cnt[b + j] = m; P.mG[b + j] = m * o.gAvg[q]; P.mR[b + j] = m * o.rAvg[q]; P.mE[b + j] = m * o.eAvg[q]; } } } }
  Object.assign(P.stats, { fed: o.stats.fed || 0, fedOld: o.stats.fedOld || 0, natEaten: o.stats.natEaten || 0, gain: o.stats.gain || 0, dead: o.stats.dead || 0, deadEaten: o.stats.deadEaten || 0, deadNat: o.stats.deadNat || 0, deadDO: o.stats.deadDO || 0, deadWater: o.stats.deadWater || 0, deadDisease: o.stats.deadDisease || 0, stocked: o.stats.stocked });
  const pop = wrapPop(P, o.stats.stocked, { seed: o.rs, t0: o.t0 }); Object.assign(pop.stats, o.stats); return pop;
}
const api = { create, step, summary, popCreate, popStepSlice, popSummary, popSampleWeigh, popInspect, popSave, popLoad, popSync: syncPop };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ShrimpPop = api;
})(typeof window !== 'undefined' ? window : globalThis);
