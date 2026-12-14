// ===== เครื่องยนต์กุ้งแบบ "ค่าคาดหมาย" (ไม่สุ่ม) — ต้นแบบขั้น 1 v4 (ตามกฎที่ตกลงกับเจ้าของ 2026-12-14) =====
// กฎการกิน: ความเร็วกินมาจาก "ความหิว" อย่างเดียว = งบวันที่เหลือ ÷ งบทั้งวัน ; งบวัน = 100% ของตาราง % อาหารต่อวัน (×พันธุกรรม×อุณหภูมิ×น้ำ×DO) ;
//   อัตรากิน = ความหิว × อัตรา R (ค่าเริ่มต้น 1/ชม.) ; อาหารไม่พอ → แบ่งกันตามความต้องการ (แย่งกัน) ; ไม่มีเพดาน "ไส้จุ 2.5% ต่อมื้อ"
// สถานะต่อ (ช่อง c, กลุ่มพันธุกรรม k, ระดับ b = สัดส่วนงบวันที่กินไปแล้ว 0..1): cnt = จำนวนกุ้ง, mG = จำนวน×อาหารที่ยังย่อยไม่หมด (ก.), mR = จำนวน×พลังงานสำรอง (ก.) ; น้ำหนัก w เก็บเป็นค่าเฉลี่ยต่อ (ช่อง,กลุ่ม)
const S = require('../../public/shrimp.js');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function zq(p) { const t = Math.sqrt(-2 * Math.log(p < 0.5 ? p : 1 - p)), z = t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t * t * t); return p < 0.5 ? -z : z; }
function create(o) {
  const g = o.grid, N = g.N, K = o.K || 5, G = o.G || 8, cen = new Float64Array(G).map((_, j) => j / (G - 1));   // cen[j] = b (สัดส่วนงบวันที่กินแล้ว) ของระดับ j
  const P = { grid: g, N, K, G, cen, strain: o.strain || 'cpf', R: o.R || 1, cnt: new Float64Array(N * K * G), mG: new Float64Array(N * K * G), mR: new Float64Array(N * K * G), w: new Float64Array(N * K).fill(o.w0), gene: [], stats: { fed: 0, gain: 0, stocked: o.n }, scentS: new Float64Array(N), scDir: new Float32Array(N), scV: new Float32Array(N), t: 0 };
  for (let k = 0; k < K; k++) P.gene.push(clamp(Math.exp(0.12 * zq((k + 0.5) / K)), 0.6, 1.6));
  let nm = 0; for (let c = 0; c < N; c++) if (g.mask[c]) nm++;
  for (let c = 0; c < N; c++) if (g.mask[c]) for (let k = 0; k < K; k++) { const m = o.n / nm / K, b = (c * K + k) * G; P.cnt[b] += m; P.mG[b] += m * 0.5 * 0.025 * o.w0; }   // เริ่ม: ยังไม่กินวันนี้ (b=0) ไส้มีอาหารครึ่งหนึ่ง
  return P;
}
function put(tc, tg, tr, G, bv, m, gc, res) { const x = bv * (G - 1); let j, f; if (x <= 0) { j = 0; f = 0; } else if (x >= G - 1) { j = G - 1; f = 0; } else { j = Math.floor(x); f = x - j; } const a = m * (1 - f); tc[j] += a; tg[j] += a * gc; tr[j] += a * res; if (f > 0) { const b = m * f; tc[j + 1] += b; tg[j + 1] += b * gc; tr[j + 1] += b * res; } }
function step(P, env, dt) {
  const g = P.grid, N = P.N, K = P.K, G = P.G, nx = g.nx, cen = P.cen, strain = P.strain, S0 = S.STRAINS[strain] || S.STRAINS.other;
  const dth = dt / 3600, dtd = dt / 86400, T = env.T, fT = S.fTemp(T), q10 = Math.pow(2, (T - 28) / 10), spG = S0.gro / 100, natK = (S0.nat == null ? 100 : S0.nat) / 100;
  const hungryB = clamp(S0.eat / 100, 0.05, 0.9), MULT = 0.892, FM = 0.02, kd = 0.7 * q10, eDig = 1 - Math.exp(-kd * dth), eDec = Math.exp(-dtd), eRate = 1 - Math.exp(-P.R * dth);   // hungryB: กุ้งออกหาอาหารเมื่อกินไปแล้วน้อยกว่า (1−eat%) ของงบวัน (สายพันธุ์ CPF eat=30 → b<0.7 = หิวเกิน 30%)
  const fNH3 = env.nh3 <= 0.05 ? 1 : Math.exp(-(env.nh3 - 0.05) / 0.2), no2Tol = env.sal < 5 ? 0.4 : 2.0, fNO2 = env.no2 <= no2Tol ? 1 : Math.exp(-(env.no2 - no2Tol) / 5), fpH = env.pH >= 7.3 && env.pH <= 8.9 ? 1 : env.pH < 7.3 ? Math.max(0.1, 1 - (7.3 - env.pH) * 0.5) : Math.max(0.1, 1 - (env.pH - 8.9) * 0.6), fWater = fNH3 * fNO2 * fpH * Math.exp(-1.5 * (env.tox || 0));
  const feed = env.feed, tc = new Float64Array(G), tg = new Float64Array(G), tr = new Float64Array(G); let fedStep = 0, gainStep = 0;
  const fDOof = (c) => { const doL = env.doL ? env.doL[c] : 6.5; return doL >= 5 ? 1 : doL <= 1.5 ? 0.05 : 0.05 + 0.95 * (doL - 1.5) / 3.5; };
  const hungryCut = hungryB; // b < hungryCut = หิว
  // a) งบวันคืนตัว (b ลดตามเวลา) + ย่อยอาหารในไส้ + โต -------------------------------------
  for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; const fDO = fDOof(c); for (let k = 0; k < K; k++) { const b = (c * K + k) * G, ik = c * K + k, w = P.w[ik], pot = S.adgRef(w) * S.GROWTH_CAL * spG * P.gene[k] * fT * fWater * fDO * dtd, nfSize = w < 1 ? 1 : w < 10 ? 1 - 0.7 * (w - 1) / 9 : 0.3 * Math.sqrt(10 / w), capR = 3 * S.adgRef(w) * S.GROWTH_CAL * spG; let tot = 0, gain = 0; tc.fill(0); tg.fill(0); tr.fill(0);
    for (let j = 0; j < G; j++) { const m = P.cnt[b + j]; if (!(m > 0)) continue; tot += m; const gc = P.mG[b + j] / m, res = P.mR[b + j] / m, dig = gc * eDig, nat = env.nat > 0 ? Math.max(0, pot / S.FCE - dig - res / S.FCE) * Math.min(1, env.nat) * nfSize * natK : 0, avail = res + (dig + nat) * S.FCE, use = Math.min(pot, avail); gain += m * use; put(tc, tg, tr, G, cen[j] * eDec, m, gc - dig, Math.min(avail - use, capR)); }
    for (let j = 0; j < G; j++) { P.cnt[b + j] = tc[j]; P.mG[b + j] = tg[j]; P.mR[b + j] = tr[j]; } if (tot > 0) { P.w[ik] = w + gain / tot; gainStep += gain; } } }
  P.stats.gain += gainStep;
  // c) กลิ่น + ไล่กลิ่น -------------------------------------------------------------------
  { const sc = new Float64Array(N), scT = new Float64Array(N); sc.set(feed); const PN = clamp(Math.round(144 / (0.72 * g.cs * g.cs)), 10, 400);
    for (let ps = 0; ps < PN; ps++) { for (let c = 0; c < N; c++) { if (!g.mask[c]) { scT[c] = 0; continue; } const cx = c % nx, cz = (c / nx) | 0, s0 = sc[c], l = cx > 0 && g.mask[c - 1] ? sc[c - 1] : s0, r = cx < nx - 1 && g.mask[c + 1] ? sc[c + 1] : s0, u = cz > 0 && g.mask[c - nx] ? sc[c - nx] : s0, d = cz < g.nz - 1 && g.mask[c + nx] ? sc[c + nx] : s0; scT[c] = 0.28 * s0 + 0.18 * (l + r + u + d); } sc.set(scT); }
    const kS = 1 - Math.exp(-dt / 900); for (let c = 0; c < N; c++) { P.scentS[c] += (sc[c] - P.scentS[c]) * kS; sc[c] = P.scentS[c]; }
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (let c = 0; c < N; c++) { P.scDir[c] = 99; P.scV[c] = 0; if (!g.mask[c]) continue; const cx = c % nx, cz = (c / nx) | 0; let sv = sc[c] * 1.005 + 0.0002; for (const dr of DIRS) { const x2 = cx + dr[0], z2 = cz + dr[1]; if (x2 < 0 || x2 >= nx || z2 < 0 || z2 >= g.nz) continue; const nc = z2 * nx + x2; if (g.mask[nc] && sc[nc] > sv) { sv = sc[nc]; P.scDir[c] = Math.atan2(dr[1], dr[0]); P.scV[c] = sv; } } } }
  const hopsMax = Math.min(60, Math.max(g.cs * 1.5, 0.2 * dt)), moves = [];
  for (let c = 0; c < N; c++) { if (!g.mask[c] || !(P.scDir[c] < 50)) continue; const cx = c % nx, cz = (c / nx) | 0; if (feed[c] > FM || (cx > 0 && feed[c - 1] > FM) || (cx < nx - 1 && feed[c + 1] > FM) || (cz > 0 && feed[c - nx] > FM) || (cz < g.nz - 1 && feed[c + nx] > FM)) continue; const sv = P.scV[c], phi = 0.9 * (sv / (sv + 0.02)); let cur = c; for (let s2 = 0, st2 = Math.max(1, Math.floor(hopsMax / g.cs)); s2 < st2; s2++) { if (feed[cur] > FM) break; const a2 = P.scDir[cur]; if (a2 >= 50) break; const cx2 = cur % nx + Math.round(Math.cos(a2)), cz2 = ((cur / nx) | 0) + Math.round(Math.sin(a2)); if (cx2 < 0 || cx2 >= nx || cz2 < 0 || cz2 >= g.nz || !g.mask[cz2 * nx + cx2]) break; cur = cz2 * nx + cx2; } if (cur !== c) moves.push([c, cur, phi]); }
  for (const [c, d, phi] of moves) { for (let k = 0; k < K; k++) { const bs = (c * K + k) * G, bd = (d * K + k) * G; let nd = 0, ms = 0; for (let j = 0; j < G; j++) nd += P.cnt[bd + j]; for (let j = 0; j < G; j++) { if (cen[j] >= hungryCut) continue; const f = P.cnt[bs + j] * phi; if (!(f > 0)) continue; const fg = P.mG[bs + j] * phi, fr = P.mR[bs + j] * phi; P.cnt[bs + j] -= f; P.mG[bs + j] -= fg; P.mR[bs + j] -= fr; P.cnt[bd + j] += f; P.mG[bd + j] += fg; P.mR[bd + j] += fr; ms += f; } if (ms > 0) { const is = c * K + k, id = d * K + k; P.w[id] = (P.w[id] * nd + P.w[is] * ms) / (nd + ms); } } }
  // b) กิน: ต้องการ = งบวันที่เหลือ × (1−e^(−R·dt)) ; แบ่งกันตามความต้องการเมื่ออาหารไม่พอ ------------------
  for (let c = 0; c < N; c++) { if (!g.mask[c] || !(feed[c] > 0)) continue; const fDO = fDOof(c); let D = 0;
    for (let k = 0; k < K; k++) { const b = (c * K + k) * G, w = P.w[c * K + k], Aeff = S.appetite(strain, w) * P.gene[k] * fT * fWater * fDO, rate = eRate * S.pelletFactor(w, env.dmm); for (let j = 0; j < G; j++) { const m = P.cnt[b + j]; if (!(m > 0)) continue; D += m * MULT * Aeff * (1 - cen[j]) * rate; } }
    if (!(D > 0)) continue; const scale = Math.min(1, feed[c] / D); let eatTot = 0;
    for (let k = 0; k < K; k++) { const b = (c * K + k) * G, w = P.w[c * K + k], Aeff = S.appetite(strain, w) * P.gene[k] * fT * fWater * fDO, rate = eRate * S.pelletFactor(w, env.dmm); tc.fill(0); tg.fill(0); tr.fill(0);
      for (let j = 0; j < G; j++) { const m = P.cnt[b + j]; if (!(m > 0)) continue; const gc = P.mG[b + j] / m, res = P.mR[b + j] / m, want = Aeff * (1 - cen[j]) * rate, got = want * scale, me = m * MULT; eatTot += me * got; put(tc, tg, tr, G, Math.min(1, cen[j] + (Aeff > 0 ? got / Aeff : 0)), me, gc + got, res); tc[j] += m - me; tg[j] += (m - me) * gc; tr[j] += (m - me) * res; }
      for (let j = 0; j < G; j++) { P.cnt[b + j] = tc[j]; P.mG[b + j] = tg[j]; P.mR[b + j] = tr[j]; } }
    feed[c] = Math.max(0, feed[c] - eatTot); fedStep += eatTot; }
  P.stats.fed += fedStep;
  { const mv = Math.min(5, 0.05 * dt * 0.8), passes = Math.max(0, Math.round(mv * mv / (0.72 * g.cs * g.cs))); if (passes > 0) { let nm = 0, bw = 0; for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; nm++; for (let k = 0; k < K; k++) { const b = (c * K + k) * G; let tt = 0; for (let j = 0; j < G; j++) tt += P.cnt[b + j]; bw += tt * P.w[c * K + k]; } } const crowd = env.crowd != null ? env.crowd : clamp(bw / 1000 / Math.max(0.05, nm * g.cs * g.cs / 1600) / 300, 0.2, 1.6), foundSlow = 1 - 0.8 * Math.sqrt(Math.min(1, crowd)); diffuse(P, feed, hungryCut, FM, passes, foundSlow); } }
  P.t += dt;
}
function diffuse(P, feed, hungryCut, FM, passes, foundSlow) {
  const g = P.grid, N = P.N, K = P.K, G = P.G, nx = g.nx, cen = P.cen, r = 0.18, mob = new Float32Array(N * G);
  const nbsOf = new Array(N); for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; const cx = c % nx, cz = (c / nx) | 0, a = []; if (cx > 0 && g.mask[c - 1]) a.push(c - 1); if (cx < nx - 1 && g.mask[c + 1]) a.push(c + 1); if (cz > 0 && g.mask[c - nx]) a.push(c - nx); if (cz < g.nz - 1 && g.mask[c + nx]) a.push(c + nx); nbsOf[c] = a; const food = feed[c] > FM || (cx > 0 && feed[c - 1] > FM) || (cx < nx - 1 && feed[c + 1] > FM) || (cz > 0 && feed[c - nx] > FM) || (cz < g.nz - 1 && feed[c + nx] > FM); for (let j = 0; j < G; j++) mob[c * G + j] = food && cen[j] < hungryCut ? foundSlow : 1; }
  const L = N * K * G, nc_ = new Float64Array(L), ng_ = new Float64Array(L), nr_ = new Float64Array(L), tw = new Float64Array(N * K), tn = new Float64Array(N * K), dw = new Float64Array(N * K), dn = new Float64Array(N * K);
  for (let ps = 0; ps < passes; ps++) {
    nc_.set(P.cnt); ng_.set(P.mG); nr_.set(P.mR); dw.fill(0); dn.fill(0);
    for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; for (let k = 0; k < K; k++) { const ik = c * K + k, b = ik * G; let t = 0; for (let j = 0; j < G; j++) t += P.cnt[b + j]; tn[ik] = t; tw[ik] = t * P.w[ik]; } }
    for (let c = 0; c < N; c++) { if (!g.mask[c]) continue; const nbs = nbsOf[c]; for (let k = 0; k < K; k++) { const ik = c * K + k, b = ik * G; let mobM = 0; for (let j = 0; j < G; j++) { const mf = mob[c * G + j]; if (!(mf > 0)) continue; const m = P.cnt[b + j]; if (!(m > 0)) continue; mobM += m * mf; const mg = P.mG[b + j], mr = P.mR[b + j], rr = r * mf; for (const nb of nbs) { const bn = (nb * K + k) * G + j; nc_[b + j] -= m * rr; nc_[bn] += m * rr; ng_[b + j] -= mg * rr; ng_[bn] += mg * rr; nr_[b + j] -= mr * rr; nr_[bn] += mr * rr; } }
        if (mobM > 0 && tn[ik] > 0) { const wm = tw[ik] / tn[ik] * mobM * r; for (const nb of nbs) { dw[ik] -= wm; dw[nb * K + k] += wm; dn[ik] -= mobM * r; dn[nb * K + k] += mobM * r; } } } }
    P.cnt.set(nc_); P.mG.set(ng_); P.mR.set(nr_);
    for (let i = 0; i < N * K; i++) { const n2 = tn[i] + dn[i]; if (n2 > 1e-12) P.w[i] = (tw[i] + dw[i]) / n2; }
  }
}
function summary(P) {
  const N = P.N, K = P.K, G = P.G; let n = 0, sw = 0, hs = 0;
  for (let c = 0; c < N; c++) { if (!P.grid.mask[c]) continue; for (let k = 0; k < K; k++) { const b = (c * K + k) * G; for (let j = 0; j < G; j++) { const t = P.cnt[b + j]; if (!(t > 0)) continue; n += t; sw += t * P.w[c * K + k]; hs += t * (1 - P.cen[j]); } } }
  return { alive: n, mean: sw / n, hungry: hs / n };
}
module.exports = { create, step, summary };
