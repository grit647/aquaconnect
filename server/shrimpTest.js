// เทสต์กุ้งรายตัว (public/shrimp.js) — รัน: node server/shrimpTest.js
const S = require('../public/shrimp.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('✅ ' + m); } else { fail++; console.log('❌ ' + m); } };
function mkGrid() { const nx = 40, nz = 30, cs = 2, N = nx * nz, mask = new Uint8Array(N); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const dx = (i - nx / 2) / (nx / 2 - 1), dz = (j - nz / 2) / (nz / 2 - 1); if (dx * dx + dz * dz < 1) mask[j * nx + i] = 1; } return { nx, nz, cs, N, mask, x0: -nx, z0: -nz }; }
function mkEnv(g, o) { o = o || {}; const doL = new Float32Array(g.N).fill(o.DO == null ? 6 : o.DO); return Object.assign({ grid: g, doL, feed: new Float32Array(g.N), T: 29, sal: 15, pH: 8.1, nh3: 0.01, no2: 0.05, ca: 200, mg: 600, alk: 120, protein: 0.38, nat: 0, risk: 0 }, o.env || {}); }
function cellsOf(g) { let n = 0; for (let i = 0; i < g.N; i++) if (g.mask[i]) n++; return n; }
// จำลองกุ้ง n ตัว เป็นเวลา days วัน ป้อนอาหารเป็นสัดส่วน feedMul ของความอยากอาหารรวม (กระจายทั่วบ่อ ทุก 6 ชม.)
function sim(o) {
  const g = mkGrid(), env = mkEnv(g, o), pop = S.create({ n: o.n, strain: o.strain || 'cpf', w0: o.w0 || 0.01, seed: o.seed || 5, grid: g }), ns = o.slices || 1, dt = o.dt || 1800, steps = Math.round(o.days * 86400 / dt), nc = cellsOf(g); let tot = { o2: 0, tan: 0, molts: 0, dig: 0, roam: 0 }, lastFeed = -1e9;
  for (let s = 0; s < steps; s++) {
    const t = s * dt; if (o.feedMul > 0 && t - lastFeed >= 6 * 3600) { lastFeed = t; let need = 0; for (let i = 0; i < pop.n; i++) if (pop.ok[i]) need += S.appetite(pop.strain, pop.w[i]) * pop.gene[i]; const gr = need * o.feedMul / 4; for (let c = 0; c < g.N; c++) if (g.mask[c]) env.feed[c] += gr / nc; }
    for (let c = 0; c < g.N; c++) env.feed[c] *= Math.exp(-dt / (6 * 3600));   // อาหารเหลือสลายตัว
    if (o.hook) o.hook(env, s, t, pop);
    for (let k = 0; k < ns; k++) { const r = S.stepSlice(pop, env, dt, k, ns); tot.o2 += r.o2; tot.tan += r.tan; tot.molts += r.molts || 0; tot.dig += r.dig || 0; tot.roam += r.roam || 0; }
  }
  return { pop, env, sum: S.summary(pop), tot };
}

// 1) ตารางมาตรฐาน/ความอยากอาหาร
{ ok(Math.abs(S.appetite('sai', 19.92) - 0.4765) < 1e-6 && Math.abs(S.appetite('cpf', 19.92) - 0.4765 * 1.5) < 1e-6 && Math.abs(S.appetite('api', 19.92) - 0.4765 * 0.7) < 1e-6, 'ความอยากอาหาร = ตาราง std (วัน 80 = 47.65 กก./แสน) × % สายพันธุ์ (ซายอควา 100, CPF 150, API 70)');
  ok(S.appetite('api', 10) < S.appetite('cpf', 10) && S.appetite('bur', 25) < S.appetite('cpf', 25), 'API/บูรพา กินน้อยกว่า CPF ที่น้ำหนักเท่ากัน (ตามตาราง)');
  const a = S.appetite('cpf', 0.01) / 0.01, b = S.appetite('cpf', 0.5) / 0.5; ok(a > b && a < 0.6, 'กุ้งเล็กกินเป็น % น้ำหนักตัวมากกว่ากุ้งโต (' + (a * 100).toFixed(0) + '% vs ' + (b * 100).toFixed(0) + '%)');
  ok(S.adgRef(10) > 0.25 && S.adgRef(10) < 0.45 && S.adgRef(1) < S.adgRef(10), 'ADG อ้างอิงที่ 10 กรัม ≈ 0.3 ก./วัน'); ok(S.molt_days(1) > 2 && S.molt_days(1) < 3 && S.molt_days(30) > 10 && S.molt_days(30) < 13, 'รอบลอกคราบยาวขึ้นตามขนาด (1 ก. ≈ 2.5 วัน, 30 ก. ≈ 11.5 วัน)'); }

// 2) เลี้ยงปกติ: ได้อาหารตามมาตรฐาน → โตใกล้เส้นอ้างอิง ไซส์เริ่มกระจาย
{ const r = sim({ n: 2500, days: 60, feedMul: 3, dt: 1800, strain: 'sai', env: { nat: 0.6 } }); const ref = S.REF[59];   // ซายอควา = 100% = std
  { const c = sim({ n: 1500, days: 60, feedMul: 3, dt: 1800, strain: 'cpf', env: { nat: 0.6 } }), a = sim({ n: 1500, days: 60, feedMul: 3, dt: 1800, strain: 'api', env: { nat: 0.6 } }); console.log('   60 วัน อาหารพอ: CPF ' + c.sum.mean.toFixed(1) + ' ก. • ซายอควา ' + r.sum.mean.toFixed(1) + ' • API ' + a.sum.mean.toFixed(1)); ok(c.sum.mean > r.sum.mean * 1.1 && a.sum.mean < r.sum.mean * 0.9, 'สายพันธุ์ % สูงโตเร็วกว่า % ต่ำเมื่อได้อาหารพอ (CPF > ซายอควา > API)'); ok(c.tot.o2 > a.tot.o2, 'สายพันธุ์โตเร็วใช้ออกซิเจนมากกว่า'); }
  console.log('   60 วัน: น้ำหนักเฉลี่ย ' + r.sum.mean.toFixed(2) + ' ก. (อ้างอิง ' + ref + ') • รอด ' + (r.sum.survival * 100).toFixed(1) + '% • ซีวี ' + (r.sum.cv * 100).toFixed(0) + '%');
  { const fed = sim({ n: 800, days: 8, w0: 1, feedMul: 3, dt: 1800, strain: 'sai', env: { nat: 0.6 } }), hun = sim({ n: 800, days: 8, w0: 1, feedMul: 0.15, dt: 1800, strain: 'sai' });
    console.log('   ลอกคราบ 8 วัน (กุ้ง 1 ก.): กินพอ ' + (fed.tot.molts / 800).toFixed(2) + ' ครั้ง/ตัว • กินน้อย ' + (hun.tot.molts / 800).toFixed(2)); ok(fed.tot.molts > hun.tot.molts * 1.15, 'อาหารสมบูรณ์ → ลอกคราบถี่กว่ากุ้งที่ได้อาหารน้อย');
    const bad = { env: { nh3: 0.35, nat: 0.6 } }, hc = sim({ n: 800, days: 12, w0: 5, feedMul: 3, dt: 1800, strain: 'cpf', env: bad.env }), ha = sim({ n: 800, days: 12, w0: 5, feedMul: 3, dt: 1800, strain: 'api', env: bad.env });
    console.log('   น้ำไม่ดี 12 วัน: พลังชีวิต CPF ' + (hc.sum.hp * 100).toFixed(0) + '% vs API ' + (ha.sum.hp * 100).toFixed(0) + '%'); ok(hc.sum.hp < ha.sum.hp, 'สายพันธุ์โตเร็ว (CPF) พลังชีวิตลดเร็วกว่า API เมื่อสภาพน้ำไม่ดี');
    const h1 = S.summary(fed.pop); ok(h1.wantKg > 0 && h1.hungry >= 0 && h1.hungry <= 1, 'ความหิวเทียบความต้องการกิน (0–100%) และมีค่าต้องการกินรวม'); }
  { const r21 = sim({ n: 1500, days: 21, feedMul: 3, dt: 1800, strain: 'sai', env: { nat: 1 } }); console.log('   21 วัน (ซายอควา อาหารพอ+อาหารธรรมชาติเต็ม): ' + r21.sum.mean.toFixed(2) + ' ก. (อ้างอิง ' + S.REF[20] + ')'); ok(Math.abs(r21.sum.mean / S.REF[20] - 1) < 0.12, '21 วันแรก โตตามมาตรฐาน 2.02 ก. (±12%)'); }
  // ----- พฤติกรรมหากิน: คุ้ยพื้น/ล่องว่าย/ไปเป็นฝูง/แย่งกิน/หลบลอกคราบ -----
  { const sc = sim({ n: 3000, days: 3, w0: 3, feedMul: 0.12, dt: 1800, strain: 'sai' }), pl = sim({ n: 3000, days: 3, w0: 3, feedMul: 3, dt: 1800, strain: 'sai', env: { nat: 0.6 } });
    console.log('   คุ้ยพื้น/ล่องว่าย (ครั้ง·ตัว): อาหารขาด ' + Math.round(sc.tot.dig) + '/' + Math.round(sc.tot.roam) + ' • อาหารพอ ' + Math.round(pl.tot.dig) + '/' + Math.round(pl.tot.roam));
    ok(sc.tot.dig > pl.tot.dig * 2 && sc.tot.roam > pl.tot.roam * 1.5, 'อาหารไม่พอ → กุ้งคุ้ยพื้น/ล่องว่ายหากินมากกว่าตอนอาหารพอ');
    const al = (pop) => { const sx = new Float32Array(1200), sz = new Float32Array(1200), nn = new Float32Array(1200); for (let i = 0; i < pop.n; i++) if (pop.ok[i] && pop.gut[i] < 0.6) { const c = pop.cellOf[i]; sx[c] += Math.cos(pop.hd[i]); sz[c] += Math.sin(pop.hd[i]); nn[c]++; } let a = 0, w = 0; for (let c = 0; c < 1200; c++) if (nn[c] >= 3) { a += Math.hypot(sx[c], sz[c]); w += nn[c]; } return w ? a / w : 0; };   // ทิศว่ายสอดคล้องกันภายในเซลล์เดียวกัน (0–1)
    console.log('   ทิศว่ายสอดคล้องกันในเซลล์ ของกุ้งหิว: อาหารขาด ' + al(sc.pop).toFixed(3) + ' • อาหารพอ ' + al(pl.pop).toFixed(3)); ok(al(sc.pop) > al(pl.pop), 'อาหารไม่พอ → กุ้งหิวไปเป็นฝูง (ว่ายทิศทางเดียวกันกับเพื่อนในเซลล์มากขึ้น)');
    const big = [], sml = []; { const ws = Array.from(sc.pop.w).filter((v, i) => sc.pop.ok[i]).sort((a, b) => a - b), q1 = ws[Math.floor(ws.length * 0.25)], q3 = ws[Math.floor(ws.length * 0.75)]; for (let i = 0; i < sc.pop.n; i++) if (sc.pop.ok[i]) { const r = sc.pop.ing[i] / (S.appetite(sc.pop.strain, sc.pop.w[i]) * sc.pop.gene[i]); if (sc.pop.w[i] >= q3) big.push(r); else if (sc.pop.w[i] <= q1) sml.push(r); } }
    const mean = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1); console.log('   แย่งอาหาร (กินได้เทียบความต้องการ): ตัวใหญ่ ' + mean(big).toFixed(3) + ' • ตัวเล็ก ' + mean(sml).toFixed(3)); ok(mean(big) > mean(sml), 'อาหารไม่พอ → ตัวใหญ่แย่งได้มากกว่าตัวเล็ก');
    const trial = (pre) => { const g = mkGrid(), env = mkEnv(g, { env: { nat: 0.6 } }), pop = S.create({ n: 2000, strain: 'sai', w0: 3, seed: 11, grid: g }); for (let i = 0; i < pop.n; i++) { pop.moltT[i] = pre ? 12 : 1e6; pop.gut[i] = 0.9; } const x0 = Float32Array.from(pop.x), z0 = Float32Array.from(pop.z); for (let k = 0; k < 6; k++) { S.stepSlice(pop, env, 1800, 0, 1); for (let i = 0; i < pop.n; i++) pop.gut[i] = 0.9; } let d = 0, np = 0; for (let i = 0; i < pop.n; i++) { d += Math.hypot(pop.x[i] - x0[i], pop.z[i] - z0[i]); if (pop.st[i] === 1) np++; } return { d: d / pop.n, pre: np / pop.n }; };
    const tp = trial(true), tn = trial(false); console.log('   ระยะที่กุ้งเคลื่อนที่ใน 3 ชม.: ก่อนลอกคราบ ' + tp.d.toFixed(1) + ' ม. • ปกติ ' + tn.d.toFixed(1) + ' ม.'); ok(tp.pre > 0.9 && tp.d < tn.d * 0.6, 'กุ้งก่อนลอกคราบเคลื่อนที่น้อยลง หลบนิ่งๆ ไม่เดินพล่านเหมือนกุ้งปกติ'); }
  { const t0 = sim({ n: 600, days: 5, w0: 5, feedMul: 3, dt: 1800, strain: 'sai', env: { nat: 0.6 } }), t1 = sim({ n: 600, days: 5, w0: 5, feedMul: 3, dt: 1800, strain: 'sai', env: { nat: 0.6, tox: 1 } }), t5 = sim({ n: 600, days: 1, w0: 5, feedMul: 3, dt: 1800, strain: 'sai', env: { nat: 0.6, tox: 5 } });
    console.log('   สารเคมีตกค้าง 5 วัน: รอด ปกติ ' + (t0.sum.survival * 100).toFixed(0) + '% • ดัชนีพิษ 1 → ' + (t1.sum.survival * 100).toFixed(0) + '% • ดัชนีพิษ 5 (1 วัน) → ' + (t5.sum.survival * 100).toFixed(0) + '%'); ok(t1.sum.survival < t0.sum.survival - 0.2 && t1.sum.survival > 0.1, 'สารเคมีที่ระดับ LC50 (ดัชนี 1) กุ้งตายส่วนหนึ่งใน ~4–5 วัน ไม่ตายพร้อมกันหมด'); ok(t5.sum.survival < 0.2, 'สารเคมีเข้มข้น (ดัชนี 5) กุ้งตายเกือบหมดภายใน 1 วัน'); }
  // ----- ตายจากออกซิเจนต่ำ (rDO = 0.4·exp(−DO/0.45) พลังชีวิต/ชม.) -----
  { const d = (DO, days) => sim({ n: 800, days, w0: 5, feedMul: 3, dt: 900, strain: 'sai', DO, env: { nat: 0.6 } }), a = d(2.5, 4), b2 = d(1.5, 2), c1 = d(1.0, 1), e5 = d(0.4, 0.5);
    console.log('   ตายจาก DO ต่ำ — รอด: DO 2.5 ใน 4 วัน ' + (a.sum.survival * 100).toFixed(0) + '% • DO 1.5 ใน 2 วัน ' + (b2.sum.survival * 100).toFixed(0) + '% • DO 1.0 ใน 1 วัน ' + (c1.sum.survival * 100).toFixed(0) + '% • DO 0.4 ใน 12 ชม. ' + (e5.sum.survival * 100).toFixed(0) + '%');
    ok(a.sum.survival > 0.95, 'DO 2.5 มก./ล. ทั้ง 4 วัน กุ้งยังรอดเกือบหมด (เครียดแต่ไม่ตาย)'); ok(b2.sum.survival > 0.6 && b2.sum.hp < 0.5, 'DO 1.5 มก./ล. 2 วัน กุ้งส่วนใหญ่รอดแต่อ่อนแอมาก (พลังชีวิตเหลือน้อย)'); ok(c1.sum.survival > 0.15 && c1.sum.survival < 0.85, 'DO 1.0 มก./ล. 1 วัน กุ้งตายไปราวครึ่ง ทยอยตายไม่พร้อมกัน'); ok(e5.sum.survival < 0.1, 'DO 0.4 มก./ล. 12 ชม. กุ้งตายเกือบหมด'); ok(c1.pop.stats.deadDO > 0.9 * c1.pop.stats.dead && c1.pop.stats.deadWater === 0, 'การตายจาก DO ต่ำถูกนับเป็น "ออกซิเจนต่ำ" ไม่ปนกับน้ำเสีย');
    const g0 = sim({ n: 800, days: 20, w0: 5, feedMul: 3, dt: 1800, strain: 'sai', env: { nat: 0.6 } }); ok(g0.pop.stats.deadNat > 0 && g0.pop.stats.deadWater === 0 && g0.pop.stats.deadDO === 0, 'น้ำดี: ตายธรรมชาติแยกออกมา ไม่ไปนับเป็น "น้ำเสีย/ออกซิเจนต่ำ"'); }
  // ----- กุ้งเล็กริมขอบ / เรียนรู้จุดอาหารแล้วมารอ / ลูกกุ้งไม่กินกันเอง -----
  { const g = mkGrid(), ed = (() => { const n = g.N, d = new Float32Array(n).fill(1e9), q = []; for (let c = 0; c < n; c++) { if (!g.mask[c]) continue; const cx = c % g.nx, cz = (c / g.nx) | 0; if (cx === 0 || cz === 0 || cx === g.nx - 1 || cz === g.nz - 1 || !g.mask[c - 1] || !g.mask[c + 1] || !g.mask[c - g.nx] || !g.mask[c + g.nx]) { d[c] = 0; q.push(c); } } for (let h = 0; h < q.length; h++) { const c = q[h]; for (const nc of [c - 1, c + 1, c - g.nx, c + g.nx]) if (nc >= 0 && nc < n && g.mask[nc] && d[nc] > d[c] + 1) { d[nc] = d[c] + 1; q.push(nc); } } return d; })();
    const edgeOf = (w0, days) => { const gg = mkGrid(), env = mkEnv(gg, { env: { nat: 0.6 } }), pop = S.create({ n: 3000, strain: 'sai', w0, seed: 21, grid: gg }); for (let k = 0; k < days * 48; k++) { S.stepSlice(pop, env, 1800, 0, 1); for (let i = 0; i < pop.n; i++) pop.gut[i] = 0.9; } let sum = 0, n = 0; for (let i = 0; i < pop.n; i++) if (pop.ok[i]) { sum += ed[pop.cellOf[i]]; n++; } return sum / n; };
    const eS = edgeOf(0.05, 2), eB = edgeOf(12, 2); console.log('   ระยะจากขอบบ่อเฉลี่ย (เซลล์): กุ้งเล็ก ' + eS.toFixed(1) + ' • กุ้งโต ' + eB.toFixed(1)); ok(eS < eB - 1.5, 'กุ้งเล็กอาศัยริมขอบบ่อ กุ้งโตกระจายทั่วบ่อมากกว่า');
    const gg = mkGrid(), env = mkEnv(gg, { env: { nat: 0.6 } }), pop = S.create({ n: 4000, strain: 'sai', w0: 8, seed: 5, grid: gg }), spotC = (14 + 10 * gg.nx), cs0 = spotC % gg.nx, cz0 = (spotC / gg.nx) | 0; let near0 = 0; for (let k = 0; k < 6 * 24 * 2; k++) { if (k % 12 === 0) env.feed[spotC] += 400; env.feed.forEach((v, i) => { env.feed[i] = v * Math.exp(-1800 / 21600); }); S.stepSlice(pop, env, 1800, 0, 1); }
    let nearN = 0, tot = 0, nearCells = 0; for (let c = 0; c < gg.N; c++) if (gg.mask[c] && Math.hypot((c % gg.nx) - cs0, ((c / gg.nx) | 0) - cz0) <= 3) nearCells++; for (let i = 0; i < pop.n; i++) if (pop.ok[i]) { tot++; const c = pop.cellOf[i]; if (Math.hypot((c % gg.nx) - cs0, ((c / gg.nx) | 0) - cz0) <= 3) nearN++; }
    const ratio = (nearN / tot) / (nearCells / cellsOf(gg)); console.log('   จุดให้อาหารซ้ำ (เครื่องหว่านออโต้) 2 วัน: สัดส่วนกุ้งใกล้จุด ' + (nearN / tot * 100).toFixed(1) + '% (พื้นที่ ' + (nearCells / cellsOf(gg) * 100).toFixed(1) + '%) → หนาแน่นกว่าเฉลี่ย ' + ratio.toFixed(1) + ' เท่า'); ok(ratio > 2.5, 'กุ้งเรียนรู้จุดให้อาหารแล้วมารวมฝูงรอกินที่จุดนั้น');
    const pl = sim({ n: 4000, days: 10, w0: 0.05, feedMul: 3, dt: 1800, strain: 'sai', env: { nat: 0.8 } }); console.log('   ลูกกุ้ง 0.05 ก. ที่ ' + (4000 / (cellsOf(gg) * 4)).toFixed(1) + ' ตัว/ตร.ม. 10 วัน: ถูกกินกันเอง ' + pl.pop.stats.deadEaten + ' ตัว'); ok(pl.pop.stats.deadEaten <= 4000 * 0.003, 'ลูกกุ้งเล็กแทบไม่กินกันเอง (< 0.3% ใน 10 วันแรก)'); }
  // ----- ค่าตั้งต่อสายพันธุ์ 4 ค่า (หลังบ้านแอดมิน): feed/growth/sens/molt แยกอิสระ -----
  { ok(S.CFG_DEFAULT.cpf.feed === 150 && Math.abs(S.CFG_DEFAULT.cpf.sens - 132.8) < 0.1 && Math.abs(S.CFG_DEFAULT.api.molt - 89.9) < 0.1, 'ค่าเริ่มต้นต่อสายพันธุ์ตรงกับสูตรเดิม (CPF ไวต่อสภาพแวดล้อม 132.8, API ลอกคราบ 89.9)');
    const a0 = S.appetite('sai', 10); S.setCfg({ sai: { feed: 200, growth: 100 } }); ok(Math.abs(S.appetite('sai', 10) - 2 * a0) < 1e-9, 'ตั้ง "ความต้องการกิน" 200% → กินเป็น 2 เท่า'); S.setCfg({ sai: { feed: 100 } });
    const run = (gro) => { S.setCfg({ sai: { feed: 100, growth: gro } }); return sim({ n: 300, days: 8, w0: 1, feedMul: 3, dt: 1800, strain: 'sai', env: { nat: 1 } }).sum.mean; }, g1 = run(100), g2 = run(200); S.setCfg({ sai: S.CFG_DEFAULT.sai });
    console.log('   ศักยภาพการโตแยกจากความต้องการกิน: 8 วัน (1 ก.) growth 100% → ' + g1.toFixed(2) + ' ก. • growth 200% → ' + g2.toFixed(2) + ' ก.'); ok(g2 > g1 * 1.2, 'ตั้ง "ศักยภาพการโต" 200% โดยไม่แตะความต้องการกิน → โตเร็วขึ้น (แยกอิสระ)');
    S.setCfg({ sai: { sens: 99999, feed: -5 } }); ok(S.STRAINS.sai.sen === S.CFG_DEFAULT.sai.sens && S.STRAINS.sai.pct === 100, 'ค่านอกช่วงถูกเพิกเฉย (ไม่พัง)'); }
  // ----- ความลึกรายตัว: ผิวน้ำ/กลางน้ำ/พื้นบ่อ + เม็ดจม/ลอย -----
  { const trial = (envx, doV, steps, gutV) => { const gg = mkGrid(), env = mkEnv(gg, { DO: doV == null ? 6 : doV, env: Object.assign({ nat: 0.6, depth: 1.2 }, envx) }), pop = S.create({ n: 1500, strain: 'sai', w0: 10, seed: 31, grid: gg }); if (envx && envx.feedAll) for (let c = 0; c < gg.N; c++) env.feed[c] = 3;
      let fed1 = 0; for (let k = 0; k < steps; k++) { for (let i = 0; i < pop.n; i++) pop.gut[i] = gutV == null ? 0.9 : gutV; const r = S.stepSlice(pop, env, 1800, 0, 1); if (k === 0) fed1 = r.fed; if (envx && envx.feedAll) for (let c = 0; c < gg.N; c++) env.feed[c] = Math.max(env.feed[c], 3); }
      let sy = 0, n = 0; for (let i = 0; i < pop.n; i++) if (pop.ok[i]) { sy += pop.y[i] / 1.2; n++; } return { my: sy / n, fed1, pop, gg }; };
    const day = trial({ hour: 12 }, 6, 8), night = trial({ hour: 22 }, 6, 8), low = trial({ hour: 12 }, 2.5, 8), flt = trial({ hour: 12, floatFeed: true, feedAll: true }, 6, 10, 0.1), snk = trial({ hour: 12, feedAll: true }, 6, 10, 0.1);
    console.log('   ตำแหน่งความลึกเฉลี่ย (0=พื้น 1=ผิว): กลางวัน ' + day.my.toFixed(2) + ' • กลางคืน ' + night.my.toFixed(2) + ' • DO 2.5 ' + low.my.toFixed(2) + ' • เม็ดลอย ' + flt.my.toFixed(2) + ' • เม็ดจม ' + snk.my.toFixed(2));
    ok(day.my < 0.25 && night.my > day.my + 0.15, 'กุ้งอยู่พื้นเป็นหลักตอนกลางวัน และขึ้นมากลางน้ำมากขึ้นตอนกลางคืน'); ok(low.my > 0.7, 'ออกซิเจนต่ำ (DO 2.5) → กุ้งขึ้นผิวน้ำ (ลอยหัว)');
    ok(flt.my > 0.6 && flt.my > snk.my + 0.25, 'เม็ดลอย: กุ้งหิวขึ้นมาอยู่ผิวน้ำ มากกว่าเม็ดจม (เม็ดจมกุ้งรอกลางน้ำแถวจุดอาหารแล้วลงกินที่พื้น ไม่ต้องขึ้นผิว)'); ok(flt.fed1 < snk.fed1 * 0.2, 'เม็ดลอยตอนกุ้งยังอยู่พื้น กินได้น้อยมากในก้าวแรก ต้องขึ้นมาก่อน (เม็ดจมกินได้ทันที)');
    const ins = S.inspect(night.pop, 0, 0, 12, 1.2); ok(ins.n > 0 && ins.layers.surf + ins.layers.mid + ins.layers.bot === ins.n && ins.layers.mid + ins.layers.surf > 0, 'สุ่มตรวจนับแยกชั้นน้ำ (ผิว/กลาง/พื้น) รวมกันเท่าจำนวนที่พบ'); }
  // ----- ความหนาแน่นเป็น ตัว/ลบ.ม. (ปริมาตรชั้นน้ำ): บ่อลึกขึ้น จำนวนตัว/ตร.ม. เท่าเดิม → หนาแน่นต่อลบ.ม. ต่ำลง → กินกันเองน้อยลง -----
  { const eaten = (depth) => sim({ n: 9000, days: 5, w0: 3, feedMul: 1.0, dt: 1800, strain: 'sai', env: { nat: 0.6, depth } }).pop.stats.deadEaten, sh = eaten(0.6), dp = eaten(3.0);
    console.log('   ถูกกินกันเอง 5 วัน (กุ้งจำนวนเท่ากัน): บ่อลึก 0.6 ม. ' + sh + ' ตัว • บ่อลึก 3.0 ม. ' + dp + ' ตัว'); ok(sh > dp && sh >= 3, 'ความหนาแน่นคิดเป็น ตัว/ลบ.ม. — บ่อตื้น (หนาแน่นต่อปริมาตรสูงกว่า) กินกันเองมากกว่าบ่อลึก'); }
  // ----- พื้นที่อาศัยในน้ำ (hab = % ของความลึกจากพื้นขึ้นมา): 100 = ทั้งคอลัมน์ (CP) • ต่ำกว่า = ติดพื้นกว่า -----
  { const run = (hab, envx, doV) => { S.setCfg({ sai: { hab } }); const gg = mkGrid(), env = mkEnv(gg, { DO: doV == null ? 6 : doV, env: Object.assign({ nat: 0.6, depth: 1.2, hour: 12 }, envx) }), pop = S.create({ n: 1200, strain: 'sai', w0: 10, seed: 41, grid: gg }); let fed = 0;
      for (let k = 0; k < 12; k++) { for (let i = 0; i < pop.n; i++) pop.gut[i] = 0.1; if (envx && envx.feedAll) for (let c = 0; c < gg.N; c++) env.feed[c] = 3; const r = S.stepSlice(pop, env, 1800, 0, 1); fed += r.fed; }
      let my = 0, mx = 0, n = 0; for (let i = 0; i < pop.n; i++) if (pop.ok[i]) { my += pop.y[i] / 1.2; mx = Math.max(mx, pop.y[i] / 1.2); n++; } S.setCfg({ sai: { hab: 100 } }); return { my: my / n, mx, fed }; };
    ok(S.CFG_DEFAULT.cpf.hab === 100 && S.STRAINS.sai.hab === 100, 'ค่าเริ่มต้นพื้นที่อาศัย = 100% (CP ทั้งคอลัมน์น้ำ)');
    const h100 = run(100, {}, 2.5), h25 = run(25, {}, 2.5), f100 = run(100, { floatFeed: true, feedAll: true }), f25 = run(25, { floatFeed: true, feedAll: true });
    console.log('   พื้นที่อาศัย: DO ต่ำ (กุ้งพยายามขึ้นผิวน้ำ) ตำแหน่งสูงสุดที่เจอ ' + h100.mx.toFixed(2) + ' (hab 100%) vs ' + h25.mx.toFixed(2) + ' (hab 25%) • เม็ดลอย กินได้ ' + f100.fed.toFixed(0) + ' vs ' + f25.fed.toFixed(0) + ' ก.');
    ok(h100.mx > 0.7 && h25.mx <= 0.26, 'พื้นที่อาศัย 25% → กุ้งอยู่ไม่เกิน 25% ของความลึกจากพื้น (ขึ้นผิวน้ำหนีออกซิเจนต่ำไม่ได้) ส่วน 100% ขึ้นผิวน้ำได้'); ok(f100.fed > 20 && f25.fed < f100.fed * 0.05, 'สายพันธุ์ที่อาศัยเฉพาะชั้นล่าง กินเม็ดลอยแทบไม่ได้'); S.setCfg({ sai: { hab: 5000 } }); ok(S.STRAINS.sai.hab === 100, 'ค่าพื้นที่อาศัยนอกช่วง (10–100) ถูกเพิกเฉย'); }
  // ----- พฤติกรรมการกิน (eat = ความหิวขั้นต่ำที่เริ่มกิน %): CP 30 → กินตอนลำไส้ < 70% • ค่าอื่น 40 → < 60% -----
  { const run = (strain, eat) => { S.setCfg({ [strain]: { eat } }); const gg = mkGrid(), env = mkEnv(gg, { env: { nat: 0.6, depth: 1.2, hour: 12 } }), pop = S.create({ n: 800, strain, w0: 10, seed: 51, grid: gg }); for (let i = 0; i < pop.n; i++) pop.gut[i] = 0.65; for (let c = 0; c < gg.N; c++) env.feed[c] = 3; const r = S.stepSlice(pop, env, 60, 0, 1); S.setCfg({ [strain]: S.CFG_DEFAULT[strain] }); return r.fed; };
    ok(S.CFG_DEFAULT.cpf.eat === 30 && S.CFG_DEFAULT.sai.eat === 40, 'ค่าเริ่มต้นพฤติกรรมการกิน: CP 30 สายพันธุ์อื่น 40 (เท่าพฤติกรรมเดิม)');
    const fc = run('cpf', 30), fs2 = run('sai', 40), fs3 = run('sai', 20); console.log('   ลำไส้ 65% (หิว 35%) มีอาหาร: CP (eat 30) กิน ' + fc.toFixed(1) + ' ก. • ซายอควา (eat 40) กิน ' + fs2.toFixed(1) + ' ก. • ซายอควาตั้ง eat 20 กิน ' + fs3.toFixed(1) + ' ก.');
    ok(fc > 5 && fs2 < 0.5 && fs3 > 5, 'CP หิวแค่ 35% ก็เริ่มกิน (เกณฑ์ 30%) ส่วนสายพันธุ์ที่เกณฑ์ 40% ยังไม่กิน และปรับเกณฑ์ได้อิสระต่อสายพันธุ์'); }
  ok(r.sum.mean > ref * 0.7 && r.sum.mean < ref * 1.25, 'เลี้ยง 60 วันด้วยอาหารพอ: น้ำหนักใกล้เส้นอ้างอิงกรมประมง'); ok(r.sum.survival > 0.85, 'อัตรารอดดีเมื่อน้ำดี (>85%)'); ok(r.sum.cv > 0.1 && r.sum.cv < 0.45, 'ไซส์แตกพอสมควร (ซีวี 10–45%)'); ok(r.pop.stats.fed > 0, 'กุ้งกินอาหารจากเซลล์จริง'); const fcr = r.pop.stats.fed / Math.max(1e-9, r.pop.stats.gain); console.log('   FCR ที่เกิดขึ้นจริง = ' + fcr.toFixed(2)); ok(fcr > 0.7 && fcr < 2.0, 'FCR อาหารเม็ด/น้ำหนักที่เพิ่ม สมเหตุสมผล (0.7–2.0; ต่ำกว่า 1 ได้เพราะมีอาหารธรรมชาติช่วย ตามตารางกรมประมงที่ให้กิน≈โต)'); }

// 3) ให้อาหารไม่พอ → โตช้าลง, ไซส์แตกมากขึ้น
{ const full = sim({ n: 2500, days: 40, feedMul: 3, env: { nat: 0.6 } }), half = sim({ n: 2500, days: 40, feedMul: 0.4, env: { nat: 0.6 } }); console.log('   40 วัน: เต็ม ' + full.sum.mean.toFixed(2) + ' ก. • อาหาร 40% ' + half.sum.mean.toFixed(2) + ' ก. (ซีวี ' + (full.sum.cv * 100).toFixed(0) + '% → ' + (half.sum.cv * 100).toFixed(0) + '%)');
  ok(half.sum.mean < full.sum.mean * 0.85, 'อาหารไม่พอ → โตช้ากว่า'); ok(half.sum.alive > 0 && half.sum.cv > 0.08, 'อาหารจำกัด → กุ้งส่วนใหญ่ยังรอด แต่ไซส์ยังคงแตก'); }

// 4) ไม่มีอาหารเลย → ไม่โต → อดตาย
{ const r = sim({ n: 2000, days: 12, feedMul: 0, w0: 1.0 }); console.log('   ไม่ให้อาหาร 12 วัน: รอด ' + (r.sum.survival * 100).toFixed(0) + '% อดตาย ' + r.pop.stats.deadStarve);
  ok(r.pop.stats.deadStarve > 0 && r.sum.survival < 0.9, 'ไม่มีอาหาร → กุ้งอดตาย'); ok(r.sum.mean < 1.2, 'ไม่มีอาหาร → น้ำหนักไม่โต'); }

// 5) ออกซิเจนต่ำ → หนี → ตาย
{ const hi = sim({ n: 2000, days: 1, feedMul: 1, w0: 5, env: {}, DO: 6 }), lo = sim({ n: 2000, days: 1, feedMul: 1, w0: 5, DO: 1.0 }), mid = sim({ n: 2000, days: 1, feedMul: 1, w0: 5, DO: 2.5 });
  console.log('   รอดใน 1 วัน: DO 6 → ' + (hi.sum.survival * 100).toFixed(0) + '% • DO 2.5 → ' + (mid.sum.survival * 100).toFixed(0) + '% • DO 1.0 → ' + (lo.sum.survival * 100).toFixed(0) + '%');
  ok(hi.sum.survival > 0.98, 'DO 6: แทบไม่มีตาย'); ok(lo.sum.survival < 0.4 && lo.pop.stats.deadDO > 100, 'DO 1.0 มก./ล.: ตายหมู่ภายใน 1 วัน'); ok(mid.sum.hp < hi.sum.hp - 0.05 && mid.sum.survival > lo.sum.survival, 'DO 2.5: พลังชีวิตตกชัดเจน แต่ยังไม่ตายหมด (อยู่ระหว่างสองกรณี)');
  // หนีไปที่ออกซิเจนสูง: ครึ่งบ่อ DO 6 อีกครึ่ง DO 1 → กุ้งอพยพไปครึ่งดี
  const g = mkGrid(), env = mkEnv(g, { DO: 1 }); for (let c = 0; c < g.N; c++) env.doL[c] = (c % g.nx) < g.nx / 2 ? 6 : 1; const pop = S.create({ n: 3000, strain: 'cpf', w0: 5, seed: 3, grid: g });
  const frac = () => { let a = 0; for (let i = 0; i < pop.n; i++) if (pop.ok[i] && Math.round((pop.x[i] - g.x0) / g.cs) < g.nx / 2) a++; return a / Math.max(1, pop.alive); }; const f0 = frac(); for (let s = 0; s < 24; s++) S.stepSlice(pop, env, 600, 0, 1); const f1 = frac(); console.log('   สัดส่วนกุ้งอยู่ฝั่งออกซิเจนดี: ' + f0.toFixed(2) + ' → ' + f1.toFixed(2));
  ok(f1 > f0 + 0.1, 'กุ้งหนีไปฝั่งที่มีออกซิเจนสูง'); }

// 6) แอมโมเนียสูง/เรื้อรัง → ตายช้ากว่า DO ต่ำ แต่โตช้า
{ const ok1 = sim({ n: 2000, days: 6, feedMul: 3, w0: 3, env: { nat: 0.5 } }), bad = sim({ n: 2000, days: 6, feedMul: 3, w0: 3, env: { nh3: 0.6, nat: 0.5 } });
  console.log('   NH₃ 0.6: รอด ' + (bad.sum.survival * 100).toFixed(0) + '% โต ' + bad.sum.mean.toFixed(2) + ' vs ปกติ ' + ok1.sum.survival.toFixed(2) + ' / ' + ok1.sum.mean.toFixed(2)); ok(bad.sum.mean < ok1.sum.mean * 0.85 && bad.sum.survival <= ok1.sum.survival + 0.01, 'แอมโมเนียสูง → โตช้าลงชัดเจน (เรื้อรัง) และรอดไม่ดีกว่า'); const acute = sim({ n: 2000, days: 6, feedMul: 3, w0: 3, env: { nh3: 2.0, nat: 0.5 } }); ok(acute.sum.survival < ok1.sum.survival - 0.1, 'แอมโมเนียสูงมาก (2.0) → ตายเป็นจำนวนมาก (รอด ' + (acute.sum.survival * 100).toFixed(0) + '%)'); }

// 7) แร่ธาตุ (Ca/Mg) ต่ำ → ลอกคราบพลาด/ตายช่วงลอกคราบมากขึ้น
{ const a = sim({ n: 2500, days: 8, feedMul: 3, w0: 3, env: { ca: 300, mg: 900 } }), b = sim({ n: 2500, days: 8, feedMul: 3, w0: 3, env: { ca: 8, mg: 8 } });
  console.log('   ลอกคราบ 8 วัน: แร่ธาตุพอ รอด ' + (a.sum.survival * 100).toFixed(1) + '% • Ca/Mg ต่ำ ' + (b.sum.survival * 100).toFixed(1) + '% (ตายตอนลอกคราบ ' + b.pop.stats.deadMolt + ')'); ok(b.sum.survival < a.sum.survival - 0.02 && b.pop.stats.deadMolt > 0, 'Ca/Mg ต่ำ → ลอกคราบไม่สำเร็จ ตายเพิ่ม'); }

// 8) ความหนาแน่นสูง → ตัวนิ่มถูกกินมากขึ้น
{ const lo = sim({ n: 500, days: 8, feedMul: 3, w0: 3, env: { nat: 0.6 } }), hi = sim({ n: 6000, days: 8, feedMul: 3, w0: 3, env: { nat: 0.6 } }); const rl = lo.pop.stats.deadEaten / 500, rh = hi.pop.stats.deadEaten / 6000; console.log('   ถูกกินกันเอง: หนาแน่นต่ำ ' + (rl * 100).toFixed(2) + '% • สูง ' + (rh * 100).toFixed(2) + '%'); ok(rh > rl, 'ความหนาแน่นสูง → ตัวนิ่มถูกกินกันเองมากกว่า'); }

// 9) ผลต่อน้ำ: ออกซิเจนที่ใช้ แอมโมเนียที่ขับ
{ const r = sim({ n: 3000, days: 1, feedMul: 1, w0: 10 }); const scale = 100000 / 3000, VL = 2400 * 1.2 * 1000, o2 = r.tot.o2 * scale / 24 / VL, tan = r.tot.tan * scale / VL;
  console.log('   กุ้ง 1 แสนตัว 10 ก. ใน 2,880 ลบ.ม.: ใช้ O₂ ' + o2.toFixed(3) + ' มก./ล./ชม. • ปล่อย TAN ' + tan.toFixed(2) + ' มก./ล./วัน'); ok(o2 > 0.02 && o2 < 0.25, 'อัตราใช้ออกซิเจนของกุ้งสมเหตุสมผล'); ok(tan > 0.2 && tan < 3, 'แอมโมเนียที่กุ้งขับต่อวันสมเหตุสมผล'); }

// 10) เซฟ/โหลด
{ const r = sim({ n: 4000, days: 20, feedMul: 1.15, w0: 0.5 }), sv = S.save(r.pop), g = mkGrid(), p2 = S.load(JSON.parse(JSON.stringify(sv)), g, 9), s2 = S.summary(p2);
  ok(Math.abs(s2.mean - r.sum.mean) / r.sum.mean < 0.05 && p2.alive === r.pop.alive, 'เซฟ/โหลดคืนประชากร (น้ำหนักเฉลี่ยและจำนวนรอดตรงกัน)'); ok(JSON.stringify(sv).length < 400000, 'ขนาดเซฟจำกัด (' + Math.round(JSON.stringify(sv).length / 1000) + ' KB)'); }

// 11) ประสิทธิภาพ: กุ้ง 3 แสนตัว แบ่งเป็น 4 ชุด
{ const g = mkGrid(), env = mkEnv(g), pop = S.create({ n: 300000, strain: 'cpf', w0: 5, seed: 2, grid: g }); for (let c = 0; c < g.N; c++) if (g.mask[c]) env.feed[c] = 50; S.stepSlice(pop, env, 120, 1, 8); let ms = 1e9; for (let k = 0; k < 3; k++) { const t0 = process.hrtime.bigint(); S.stepSlice(pop, env, 120, 0, 8); ms = Math.min(ms, Number(process.hrtime.bigint() - t0) / 1e6); } console.log('   กุ้ง 300,000 ตัว 1 ชุด (⅛) ใช้ ' + ms.toFixed(0) + ' ms'); ok(ms < 200, 'ประมวลผลกุ้ง 3 แสนตัวแบบแบ่ง 8 ชุด ไม่ค้าง (<200 ms ต่อชุด)'); const mem = (300000 * (4 * 7 + 3)) / 1e6; ok(mem < 15, 'หน่วยความจำประชากร 3 แสนตัว ~' + mem.toFixed(0) + ' MB'); }

// 12) สุ่มตรวจตามจุด: สภาพร่างกายสะท้อนสภาพบ่อ
{ const good = sim({ n: 3000, days: 6, feedMul: 3, w0: 3, env: { nat: 0.5 } }), starve = sim({ n: 3000, days: 3, feedMul: 0, w0: 3, env: { nat: 0 } }), dirty = sim({ n: 3000, days: 8, feedMul: 3, w0: 3, env: { nat: 0.5, fouling: 1, nh3: 0.3 } });
  const all = (r) => S.inspect(r.pop, 0, 0, 100); const a = all(good), b = all(starve), c = all(dirty);
  console.log('   สุ่มตรวจ: บ่อดี ลำไส้ว่าง ' + (a.gutEmpty * 100).toFixed(0) + '% ตับปกติ ' + (a.liverOk * 100).toFixed(0) + '% เหงือกสกปรก ' + (a.gillDirty * 100).toFixed(0) + '% | อดอาหาร ลำไส้ว่าง ' + (b.gutEmpty * 100).toFixed(0) + '% ตับปกติ ' + (b.liverOk * 100).toFixed(0) + '% | น้ำสกปรก เหงือกสกปรก ' + (c.gillDirty * 100).toFixed(0) + '% เครียด ' + (c.stressMean * 100).toFixed(0) + '%');
  ok(a.n > 2000 && a.meanW > 0, 'สุ่มตรวจนับกุ้งในวงได้'); ok(b.gutMean < a.gutMean - 0.03 && b.gutEmpty >= a.gutEmpty, 'อดอาหาร → ลำไส้ว่างกว่าบ่อที่ให้อาหาร (ลำไส้เฉลี่ย ' + (b.gutMean * 100).toFixed(0) + '% vs ' + (a.gutMean * 100).toFixed(0) + '%)'); ok(b.liverOk < a.liverOk - 0.2, 'อดอาหาร → ตับ/ความสมบูรณ์ลดลง'); ok(c.gillDirty > a.gillDirty + 0.2, 'น้ำสกปรก → เหงือกสกปรกมากกว่า'); ok(c.stressMean > a.stressMean, 'น้ำเสีย → ความเครียดสูงกว่า');
  const dens = sim({ n: 8000, days: 8, feedMul: 3, w0: 3, env: { nat: 0.5 } }), sp = sim({ n: 500, days: 8, feedMul: 3, w0: 3, env: { nat: 0.5 } }); ok(S.inspect(dens.pop, 0, 0, 100).antBroken >= S.inspect(sp.pop, 0, 0, 100).antBroken, 'หนาแน่นสูง → หนวดขาดไม่น้อยกว่า');
  const circle = S.inspect(good.pop, 0, 0, 0.75); ok(circle.n >= 0 && circle.n < a.n, 'สุ่มตรวจในวงเล็กได้จำนวนน้อยกว่าทั้งบ่อ (' + circle.n + ' ตัว)'); }

console.log('\n' + (fail ? '❌ ไม่ผ่าน ' + fail + ' ข้อ' : '✅ ผ่านทั้งหมด ' + pass + ' ข้อ')); process.exit(fail ? 1 : 0);
