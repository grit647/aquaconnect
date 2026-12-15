// วัดประสิทธิภาพเกม (เจ้าของสั่ง 2026-12-13: "เริ่มข้อ 1 วัดก่อน") — ตอบให้ได้ว่า "ช้าเพราะเซิร์ฟเวอร์ เน็ต หรือเครื่องผู้เล่น"
//  • ฝั่งเซิร์ฟเวอร์: เวลาตอบของ /api/game และ /api/sim (p50/p95/สูงสุด ต่อเส้นทาง) + CPU + หน่วยความจำ + ความหน่วงของ event loop → เก็บสรุปทุก 10 นาทีลงตาราง game_perf_server (เก็บ 14 วัน)
//  • ฝั่งผู้เล่น: เกมส่งรายงานสั้น ๆ มา (POST /api/game/perf) = FPS, เวลาโหลด, ขนาดจอ/จำนวนแกน CPU/แรม/การเชื่อมต่อแบบหยาบ ๆ, เวลาตอบ API ที่เครื่องผู้เล่นเห็น, เวลาในขั้นตอนเยี่ยมฟาร์ม → ตาราง game_perf_client (เก็บ 30 วัน)
//  ไม่เก็บ User-Agent เต็ม/IP/ข้อมูลส่วนตัว — เก็บเฉพาะตัวเลขเทคนิคผูกกับรหัสผู้เล่นเดิมของระบบ
const { monitorEventLoopDelay } = require('perf_hooks');
const { query } = require('./db');

const loop = monitorEventLoopDelay({ resolution: 20 }); loop.enable();
const WIN_MAX = 2000, RING_MAX = 1500, FLUSH_MS = 10 * 60 * 1000, SAMPLE_MS = 60 * 1000;
const win = new Map();            // route → [ms] ในช่วงที่ยังไม่บันทึกลงฐานข้อมูล
const ring = [];                  // ตัวอย่างทุก 1 นาที (CPU/หน่วยความจำ/loop) เก็บในหน่วยความจำ 24 ชม.
let inflight = 0, inflightMax = 0, onlineFn = () => null, lastCpu = process.cpuUsage(), lastAt = Date.now(), lastFlush = Date.now();

const pct = (arr, p) => { if (!arr.length) return null; const a = arr.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p / 100 * a.length))]; };
const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
const stat = (arr) => ({ n: arr.length, p50: r1(pct(arr, 50)), p95: r1(pct(arr, 95)), max: r1(arr.length ? Math.max.apply(null, arr) : null) });
const normalize = (method, path) => method + ' ' + String(path).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ':id').replace(/\/chat\/[^/?]+/, '/chat/:host').replace(/\/\d+(?=\/|$)/g, '/:n').replace(/\/(snapshot|chat-history)\/[^/?]+/, '/$1/:id').slice(0, 80);

function middleware(req, res, next) {
  if (!/^\/api\/(game|sim)\//.test(req.path)) return next();
  const key = normalize(req.method, req.originalUrl.split('?')[0]), t0 = process.hrtime.bigint(); inflight++; if (inflight > inflightMax) inflightMax = inflight;
  res.on('finish', () => { inflight = Math.max(0, inflight - 1); const ms = Number(process.hrtime.bigint() - t0) / 1e6; let a = win.get(key); if (!a) { a = []; win.set(key, a); } if (a.length < WIN_MAX) a.push(ms); });
  res.on('close', () => { if (!res.writableFinished) inflight = Math.max(0, inflight - 1); });
  next();
}
const routeStats = () => { const o = {}; for (const [k, a] of win) o[k] = stat(a); return o; };

function sample() {
  const now = Date.now(), cu = process.cpuUsage(), wall = (now - lastAt) * 1000, used = (cu.user - lastCpu.user) + (cu.system - lastCpu.system);
  const s = { at: now, cpu: r1(wall > 0 ? used / wall * 100 : 0), rss: Math.round(process.memoryUsage().rss / 1048576), loopP95: r1(loop.percentile(95) / 1e6), loopMax: r1(loop.max / 1e6), inflight: inflightMax, online: onlineFn() };
  lastCpu = cu; lastAt = now; loop.reset(); inflightMax = inflight; ring.push(s); if (ring.length > RING_MAX) ring.shift(); return s;
}
let ensured = null;
function ensure() {
  if (!ensured) ensured = query('CREATE TABLE IF NOT EXISTS game_perf_server (at timestamptz NOT NULL DEFAULT now(), cpu_pct numeric, cpu_max numeric, rss_mb int, loop_p95 numeric, loop_max numeric, inflight_max int, online int, routes jsonb)')
    .then(() => query('CREATE INDEX IF NOT EXISTS game_perf_server_at_idx ON game_perf_server (at DESC)'))
    .then(() => query('CREATE TABLE IF NOT EXISTS game_perf_client (id bigserial PRIMARY KEY, player_id uuid, sid text, at timestamptz NOT NULL DEFAULT now(), mob boolean, cores int, mem numeric, dpr numeric, sw int, sh int, conn text, rtt int, q text, load_ms int, dcl_ms int, fps_med numeric, fps_n int, fps3d_med numeric, fps3d_n int, api jsonb, visit jsonb)'))
    .then(() => query('CREATE INDEX IF NOT EXISTS game_perf_client_at_idx ON game_perf_client (at DESC)'))
    .then(() => query('ALTER TABLE game_perf_client ADD COLUMN IF NOT EXISTS sess_min numeric, ADD COLUMN IF NOT EXISTS heap_mb int, ADD COLUMN IF NOT EXISTS scene jsonb'))
    .then(() => query('ALTER TABLE game_perf_server ENABLE ROW LEVEL SECURITY')).then(() => query('ALTER TABLE game_perf_client ENABLE ROW LEVEL SECURITY'))
    .catch((e) => { ensured = null; throw e; });
  return ensured;
}
// บันทึกสรุปช่วง 10 นาทีลงฐานข้อมูล (เรียกจากตัวจับเวลา)
async function flush() {
  try {
    await ensure(); const since = ring.filter((s) => s.at >= lastFlush); if (!since.length) { lastFlush = Date.now(); return; }
    const cpus = since.map((s) => s.cpu || 0), last = since[since.length - 1], rs = routeStats();
    await query('INSERT INTO game_perf_server (cpu_pct, cpu_max, rss_mb, loop_p95, loop_max, inflight_max, online, routes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)',
      [r1(cpus.reduce((a, b) => a + b, 0) / cpus.length), r1(Math.max.apply(null, cpus)), last.rss, r1(pct(since.map((s) => s.loopP95 || 0), 95)), r1(Math.max.apply(null, since.map((s) => s.loopMax || 0))), Math.max.apply(null, since.map((s) => s.inflight || 0)), Math.max.apply(null, since.map((s) => s.online || 0)), JSON.stringify(rs)]);
    win.clear(); lastFlush = Date.now();
    await query("DELETE FROM game_perf_server WHERE at < now() - interval '14 days'"); await query("DELETE FROM game_perf_client WHERE at < now() - interval '30 days'");
  } catch (e) { console.error('perf flush error:', e.message); }
}
setInterval(sample, SAMPLE_MS).unref(); setInterval(flush, FLUSH_MS).unref();

// ---- รายงานจากเครื่องผู้เล่น ----
const num = (v, lo, hi) => { const x = Number(v); return Number.isFinite(x) && x >= lo && x <= hi ? x : null; };
const clipStat = (o) => { if (!o || typeof o !== 'object') return null; const out = {}; Object.keys(o).slice(0, 12).forEach((k) => { const v = o[k]; if (v && typeof v === 'object') out[String(k).slice(0, 30)] = { n: num(v.n, 0, 1e6), p50: num(v.p50, 0, 1e6), p95: num(v.p95, 0, 1e6), max: num(v.max, 0, 1e6) }; }); return out; };
// ตัววัดแยกส่วน (__perfTop ฝั่งเกม): เก็บเฉพาะตัวเลขกับชื่อสั้นๆ จำกัดจำนวนแถว/ขนาด
const clipRows = (a) => (Array.isArray(a) ? a.slice(0, 24).map((r) => ({ k: String((r && r['ส่วน']) || '').slice(0, 20), n: num(r && r['ครั้ง'], 0, 1e9), avg: num(r && r['เฉลี่ยms'], 0, 1e6), max: num(r && r['สูงสุดms'], 0, 1e6), o30: num(r && r['เกิน30ms'], 0, 1e9), sum: num(r && r['รวมms'], 0, 1e12) })) : []);
const clipProf = (p) => (p && typeof p === 'object') ? { loop: clipRows(p['ลูปเกม']), p3: clipRows(p['เฟรม3มิติ']), fr: { n: num(p['เฟรมที่ช้า'] && p['เฟรมที่ช้า']['เฟรมทั้งหมด'], 0, 1e9), g33: num(p['เฟรมที่ช้า'] && p['เฟรมที่ช้า']['เกิน33ms'], 0, 1e9), g50: num(p['เฟรมที่ช้า'] && p['เฟรมที่ช้า']['เกิน50ms'], 0, 1e9), g100: num(p['เฟรมที่ช้า'] && p['เฟรมที่ช้า']['เกิน100ms'], 0, 1e9), max: num(p['เฟรมที่ช้า'] && p['เฟรมที่ช้า']['ช้าสุดms'], 0, 1e9) }, lt: { n: num(p.longtask && p.longtask['ครั้ง'], 0, 1e9), max: num(p.longtask && p.longtask['ช้าสุดms'], 0, 1e9), sum: num(p.longtask && p.longtask['รวมms'], 0, 1e12) }, speed: num(p['ความเร็วเกม'], 0, 1e5) } : null;
const clipScene = (s) => (s && typeof s === 'object') ? { calls: num(s.calls, 0, 1e7), tris: num(s.tris, 0, 1e9), geoms: num(s.geoms, 0, 1e7), texs: num(s.texs, 0, 1e7), objs: num(s.objs, 0, 1e8), vis: num(s.vis, 0, 1e8), mesh: num(s.mesh, 0, 1e8), inst: num(s.inst, 0, 1e8), instN: num(s.instN, 0, 1e9), spr: num(s.spr, 0, 1e8), pts: num(s.pts, 0, 1e8), lines: num(s.lines, 0, 1e8), mode: String(s.mode || '').slice(0, 12), pr: num(s.pr, 0, 16), open: !!s.open, spec: !!s.spec, adm: !!s.adm, prof: clipProf(s.prof), tick: (s.tick && typeof s.tick === 'object') ? Object.fromEntries(Object.keys(s.tick).slice(0, 6).map((k) => [String(k).slice(0, 8), { n: num(s.tick[k].n, 0, 1e5), p50: num(s.tick[k].p50, 0, 1e6), p95: num(s.tick[k].p95, 0, 1e6), max: num(s.tick[k].max, 0, 1e6), over50: num(s.tick[k].over50, 0, 1e5) }])) : null, topK: Array.isArray(s.topK) ? s.topK.slice(0, 6).map((x) => String(x).slice(0, 90)) : [], topG: Array.isArray(s.topG) ? s.topG.slice(0, 6).map((x) => String(x).slice(0, 90)) : [] } : null;
const median = (a) => { const x = (Array.isArray(a) ? a : []).map(Number).filter((v) => Number.isFinite(v) && v >= 0 && v <= 240); return { med: x.length ? r1(pct(x, 50)) : null, n: x.length }; };
async function recordClient(pid, b) {
  b = b || {}; const d = b.dev || {}, f = b.fps || {}, l = b.load || {}, fa = median(f.all), f3 = median(f.p3d); await ensure();
  const visit = Array.isArray(b.visit) ? b.visit.slice(0, 20).map((e) => ({ k: String((e && e.k) || '').slice(0, 20), ms: num(e && e.ms, 0, 3600000) })).filter((e) => e.k && e.ms != null) : null;
  await query('INSERT INTO game_perf_client (player_id, sid, mob, cores, mem, dpr, sw, sh, conn, rtt, q, load_ms, dcl_ms, fps_med, fps_n, fps3d_med, fps3d_n, api, visit, sess_min, heap_mb, scene) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18::jsonb,$19::jsonb,$20,$21,$22::jsonb)',
    [pid, String(b.sid || '').slice(0, 24), !!d.mob, num(d.cores, 1, 128), num(d.mem, 0, 128), num(d.dpr, 0.5, 8), num(d.sw, 100, 10000), num(d.sh, 100, 10000), String(d.conn || '').slice(0, 10), num(d.rtt, 0, 100000), String(d.q || '').slice(0, 10), num(l.load, 0, 600000), num(l.dcl, 0, 600000), fa.med, fa.n, f3.med, f3.n, JSON.stringify(clipStat(b.api)), JSON.stringify(visit), num(b.sess, 0, 100000), num(b.heap, 0, 100000), JSON.stringify(clipScene(b.scene))]);
}
// ---- สรุปให้หลังบ้านแอดมิน ----
async function adminSummary(full, opts) {
  await ensure(); const live = ring.slice(-30), cur = live[live.length - 1] || sample();
  const hist = (await query("SELECT at, cpu_pct, cpu_max, rss_mb, loop_p95, loop_max, inflight_max, online FROM game_perf_server WHERE at > now() - interval '24 hours' ORDER BY at")).rows;
  const sr = (await query("SELECT routes FROM game_perf_server WHERE at > now() - interval '24 hours'")).rows;
  const agg = {}; sr.forEach((r) => Object.entries(r.routes || {}).forEach(([k, v]) => { const a = agg[k] || (agg[k] = { n: 0, p50: 0, p95: 0, max: 0 }); a.n += v.n || 0; a.p50 = Math.max(a.p50, v.p50 || 0); a.p95 = Math.max(a.p95, v.p95 || 0); a.max = Math.max(a.max, v.max || 0); }));
  Object.entries(routeStats()).forEach(([k, v]) => { const a = agg[k] || (agg[k] = { n: 0, p50: 0, p95: 0, max: 0 }); a.n += v.n; a.p50 = Math.max(a.p50, v.p50 || 0); a.p95 = Math.max(a.p95, v.p95 || 0); a.max = Math.max(a.max, v.max || 0); });
  const c = (await query(`SELECT count(*)::int AS reports, count(DISTINCT player_id)::int AS players,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY fps_med) FILTER (WHERE fps_med IS NOT NULL) AS fps_p50, percentile_cont(0.1) WITHIN GROUP (ORDER BY fps_med) FILTER (WHERE fps_med IS NOT NULL) AS fps_p10,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY fps3d_med) FILTER (WHERE fps3d_med IS NOT NULL) AS fps3d_p50, percentile_cont(0.1) WITHIN GROUP (ORDER BY fps3d_med) FILTER (WHERE fps3d_med IS NOT NULL) AS fps3d_p10,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY load_ms) FILTER (WHERE load_ms IS NOT NULL) AS load_p50, percentile_cont(0.9) WITHIN GROUP (ORDER BY load_ms) FILTER (WHERE load_ms IS NOT NULL) AS load_p90,
      count(*) FILTER (WHERE fps3d_med IS NOT NULL AND fps3d_med < 20)::int AS slow3d, count(*) FILTER (WHERE fps3d_med IS NOT NULL AND fps3d_med >= 20 AND fps3d_med < 40)::int AS mid3d, count(*) FILTER (WHERE fps3d_med >= 40)::int AS good3d, count(*) FILTER (WHERE fps3d_med IS NOT NULL)::int AS n3d
      FROM game_perf_client WHERE at > now() - interval '7 days'`)).rows[0] || {};
  const dev = (await query(`SELECT mob, coalesce(cores, 0) AS cores, count(*)::int AS n, percentile_cont(0.5) WITHIN GROUP (ORDER BY fps3d_med) FILTER (WHERE fps3d_med IS NOT NULL) AS fps3d, percentile_cont(0.5) WITHIN GROUP (ORDER BY load_ms) FILTER (WHERE load_ms IS NOT NULL) AS load
      FROM game_perf_client WHERE at > now() - interval '7 days' GROUP BY mob, coalesce(cores, 0) ORDER BY n DESC LIMIT 12`)).rows;
  const conn = (await query("SELECT coalesce(nullif(conn, ''), '?') AS conn, count(*)::int AS n, percentile_cont(0.5) WITHIN GROUP (ORDER BY load_ms) FILTER (WHERE load_ms IS NOT NULL) AS load FROM game_perf_client WHERE at > now() - interval '7 days' GROUP BY 1 ORDER BY n DESC")).rows;
  const apiRows = (await query("SELECT api FROM game_perf_client WHERE at > now() - interval '7 days' AND api IS NOT NULL")).rows, apiAgg = {};
  apiRows.forEach((r) => Object.entries(r.api || {}).forEach(([k, v]) => { if (!v || v.p50 == null) return; (apiAgg[k] || (apiAgg[k] = { p50: [], p95: [], n: 0 })); apiAgg[k].p50.push(v.p50); if (v.p95 != null) apiAgg[k].p95.push(v.p95); apiAgg[k].n += v.n || 0; }));
  const clientApi = Object.entries(apiAgg).map(([k, v]) => ({ name: k, n: v.n, p50: r1(pct(v.p50, 50)), p95: r1(pct(v.p95, 90)) })).sort((a, b) => b.n - a.n);
  const vRows = (await query("SELECT visit FROM game_perf_client WHERE at > now() - interval '7 days' AND visit IS NOT NULL")).rows, vAgg = {};
  vRows.forEach((r) => (r.visit || []).forEach((e) => { (vAgg[e.k] || (vAgg[e.k] = [])).push(e.ms); }));
  const visit = Object.entries(vAgg).map(([k, a]) => ({ key: k, n: a.length, p50: Math.round(pct(a, 50)), p95: Math.round(pct(a, 90)), max: Math.max.apply(null, a) }));
  // แนวโน้มระหว่างเล่น (รายงานชุดเดียวกัน sid เดียวกัน ≥ 3 ชุด): FPS 3 มิติ/หน่วยความจำ/ทรัพยากรฉาก แรก → ล่าสุด — ดูว่าเล่นนานแล้วตกหรือรั่ว
  const tr = (await query("SELECT sid, at, sess_min, fps3d_med, heap_mb, scene, mob, cores, q FROM game_perf_client WHERE at > now() - interval '24 hours' AND fps3d_med IS NOT NULL ORDER BY sid, at")).rows, bySid = {};
  tr.forEach((r) => { (bySid[r.sid] || (bySid[r.sid] = [])).push(r); });
  const trends = Object.values(bySid).filter((a) => a.length >= 3).map((a) => { const f = a[0], l = a[a.length - 1], sc = (r) => r.scene || {}; return { sid: String(f.sid).slice(0, 6), mob: f.mob, cores: f.cores, q: f.q, reports: a.length, minutes: Math.round((new Date(l.at) - new Date(f.at)) / 60000), fps_first: Number(f.fps3d_med), fps_last: Number(l.fps3d_med), heap_first: f.heap_mb, heap_last: l.heap_mb, geoms_first: sc(f).geoms == null ? null : sc(f).geoms, geoms_last: sc(l).geoms == null ? null : sc(l).geoms, texs_first: sc(f).texs == null ? null : sc(f).texs, texs_last: sc(l).texs == null ? null : sc(l).texs, objs_first: sc(f).objs == null ? null : sc(f).objs, mode_last: sc(l).mode || null, mesh_last: sc(l).mesh == null ? null : sc(l).mesh, inst_last: sc(l).inst == null ? null : sc(l).inst, instN_last: sc(l).instN == null ? null : sc(l).instN, spr_last: sc(l).spr == null ? null : sc(l).spr, objs_last: sc(l).objs == null ? null : sc(l).objs, calls_last: sc(l).calls == null ? null : sc(l).calls, tris_last: sc(l).tris == null ? null : sc(l).tris, pr_last: sc(l).pr == null ? null : sc(l).pr }; }).sort((x, y) => y.minutes - x.minutes).slice(0, (opts && opts.trendLimit) || 20);
  const out = { now: cur, live, hist, trends, routes: Object.entries(agg).map(([k, v]) => ({ route: k, ...v })).sort((a, b) => b.p95 - a.p95).slice(0, full ? 300 : 25), clients: c, devices: dev, conn, clientApi, visit };
  if (full) {   // ไฟล์ดาวน์โหลดให้ผู้ช่วย AI อ่าน: เพิ่มรายงานดิบจากเครื่องผู้เล่น 300 รายการล่าสุด (ไม่มีรหัสผู้เล่น/IP) + ข้อมูลรุ่นของระบบ
    out.reports = (await query("SELECT at, sid, mob, cores, mem, dpr, sw, sh, conn, rtt, q, load_ms, dcl_ms, fps_med, fps_n, fps3d_med, fps3d_n, api, visit, sess_min, heap_mb, scene FROM game_perf_client WHERE at > now() - interval '7 days' ORDER BY at DESC LIMIT 300")).rows;
    out.routesByWindow = (await query("SELECT at, routes FROM game_perf_server WHERE at > now() - interval '24 hours' ORDER BY at")).rows;   // เวลาตอบแยกตามช่วง 10 นาที (เทียบก่อน/หลัง deploy ได้)
    out.meta = { commit: process.env.RENDER_GIT_COMMIT || null, uptimeMin: Math.round(process.uptime() / 60), node: process.version, region: process.env.RENDER_REGION || null, rendered: process.env.RENDER === 'true' };
  }
  return out;
}
module.exports = { middleware, sample, flush, ensure, recordClient, adminSummary, setOnline: (fn) => { onlineFn = fn; }, _t: { pct, stat, normalize, median, win, ring } };
