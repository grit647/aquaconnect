// ทดสอบระบบวัดประสิทธิภาพ: node server/perfTest.js (เขียนข้อมูลทดสอบลงฐานข้อมูลแล้วลบทิ้งทั้งหมด)
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const jwt = require('jsonwebtoken');
const app = require('./index'), perf = require('./perfStats'), { query, getPool } = require('./db');
let failures = 0; const check = (label, ok, extra) => { if (!ok) failures++; console.log((ok ? '✅ ' : '❌ ') + label + (extra ? '  → ' + extra : '')); };
const KEY = (process.env.JWT_SECRET || 'dev-secret-change-me') + ':game';
const PID = '00000000-0000-4000-8000-0000000fe001', SID = 'perftest-' + Date.now().toString(36);

(async () => {
  const t0 = new Date(Date.now() - 1000);
  const { pct, stat, normalize, median } = perf._t;
  check('percentile / stat ถูกต้อง', pct([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 50) === 6 && stat([10, 20, 30]).max === 30 && stat([]).n === 0 && stat([]).p50 === null);
  check('normalize เส้นทาง: uuid/chat/snapshot รวมเป็นตัวแทน', normalize('GET', '/api/game/social/chat/123e4567-e89b-12d3-a456-426614174000') === 'GET /api/game/social/chat/:host' && normalize('GET', '/api/game/social/snapshot/abc') === 'GET /api/game/social/snapshot/:id' && normalize('GET', '/api/sim/karaoke/123e4567-e89b-12d3-a456-426614174000/file') === 'GET /api/sim/karaoke/:id/file', normalize('GET', '/api/sim/karaoke/123e4567-e89b-12d3-a456-426614174000/file'));
  check('median กรองค่าผิดปกติ (ติดลบ/เกิน 240/ไม่ใช่เลข)', median([30, 60, -5, 999, 'x', 45]).med === 45 && median([30, 60, -5, 999, 'x', 45]).n === 3);

  const srv = app.listen(0), base = 'http://127.0.0.1:' + srv.address().port;
  try {
    for (let i = 0; i < 5; i++) await fetch(base + '/api/sim/flags');
    const w = perf._t.win.get('GET /api/sim/flags'); check('middleware จับเวลา /api/sim/flags ได้ 5 ครั้ง', !!w && w.length >= 5 && w.every((x) => x >= 0), w && w.length + ' ตัวอย่าง');
    await fetch(base + '/health').catch(() => {}); check('ไม่จับเวลาเส้นทางนอก /api/game /api/sim', ![...perf._t.win.keys()].some((k) => /health/.test(k)));
    const s = perf.sample(); check('sample() ได้ CPU/หน่วยความจำ/loop ที่เป็นตัวเลข', Number.isFinite(s.cpu) && s.rss > 20 && Number.isFinite(s.loopP95), JSON.stringify(s));

    const ck = 'aq_game=' + jwt.sign({ pid: PID, kind: 'game' }, KEY), post = (body, cookie) => fetch(base + '/api/game/perf', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, cookie ? { cookie } : {}), body: JSON.stringify(body) });
    check('POST /api/game/perf ไม่ล็อกอิน → 401', (await post({ sid: SID })).status === 401);
    const good = { sid: SID, dev: { mob: true, cores: 8, mem: 4, dpr: 2.75, sw: 393, sh: 851, conn: '4g', rtt: 100, q: 'auto' }, load: { dcl: 800, load: 2500 }, fps: { all: [55, 58, 60], p3d: [22, 24, 30, 28] }, api: { 'game/social/ping': { n: 10, p50: 120, p95: 300, max: 500 } }, visit: [{ k: 'reqSeen', ms: 4200 }, { k: 'snapReady', ms: 9000 }, { k: 'bad', ms: 'x' }], sess: 3.4, heap: 120, scene: { calls: 210, tris: 480000, geoms: 340, texs: 55, objs: 1800, pr: 1.5, open: true } };
    check('POST /api/game/perf ล็อกอิน → 200', (await post(good, ck)).status === 200);
    // แนวโน้มระหว่างเล่น: รายงานชุดเดียวกัน 3 ชุด FPS ตกลง ทรัพยากรเพิ่ม
    for (const [fps, geoms, sess] of [[40, 300, 1], [28, 520, 8], [16, 900, 15]]) await post(Object.assign({}, good, { sid: SID + 't', fps: { all: [60], p3d: [fps, fps, fps] }, sess, heap: 100 + sess * 5, scene: Object.assign({}, good.scene, { geoms }) }), ck);
    const junk = await post({ sid: 'x'.repeat(500), dev: { cores: 'abc', mem: -5, dpr: 99999, sw: 'z' }, fps: { all: 'no', p3d: [1e9] }, api: 'zzz', visit: 'q' }, ck); check('ข้อมูลขยะไม่ทำให้พัง (บันทึกเป็นค่าว่าง)', junk.status === 200);
    const row = (await query('SELECT * FROM game_perf_client WHERE sid = $1', [SID])).rows[0];
    check('บันทึกถูกต้อง: อุปกรณ์/FPS/โหลด', row && row.mob === true && row.cores === 8 && Number(row.fps_med) === 58 && Number(row.fps3d_med) === 28 && row.load_ms === 2500, row && JSON.stringify({ fps: row.fps_med, f3: row.fps3d_med }));
    check('บันทึกสถิติฉาก 3 มิติ/หน่วยความจำ/นาทีที่เล่น', row && Number(row.sess_min) === 3.4 && row.heap_mb === 120 && row.scene && row.scene.geoms === 340 && row.scene.open === true, row && JSON.stringify(row.scene));
    check('บันทึกเวลาเยี่ยมฟาร์ม (ข้ามรายการเสีย)', row && Array.isArray(row.visit) && row.visit.length === 2 && row.visit[0].k === 'reqSeen');
    const junkRow = (await query("SELECT * FROM game_perf_client WHERE player_id = $1 AND sid = $2", [PID, 'x'.repeat(24)])).rows[0]; check('ข้อมูลขยะ: ค่าตัวเลขผิดช่วงถูกตัดเป็นค่าว่าง', junkRow && junkRow.cores === null && junkRow.mem === null && junkRow.dpr === null && junkRow.sw === null);

    await perf.flush(); const sv = (await query('SELECT * FROM game_perf_server WHERE at >= $1 ORDER BY at DESC LIMIT 1', [t0])).rows[0];
    check('flush() บันทึกสรุปเซิร์ฟเวอร์ลงฐานข้อมูล (CPU/หน่วยความจำ/เส้นทาง)', sv && sv.rss_mb > 20 && sv.routes && sv.routes['GET /api/sim/flags'] && sv.routes['GET /api/sim/flags'].n >= 5, sv && Object.keys(sv.routes).join(','));
    const sum = await perf.adminSummary();
    check('adminSummary โครงข้อมูลครบ', sum.now && Array.isArray(sum.hist) && Array.isArray(sum.routes) && sum.clients && typeof sum.clients.players === 'number' && Array.isArray(sum.devices) && Array.isArray(sum.visit) && Array.isArray(sum.clientApi));
    const sumAll = await perf.adminSummary(false, { trendLimit: 5000 });   // ข้อมูลจริงในฐานข้อมูลมีผู้เล่นเยอะ — ขยายรายการเพื่อหาแถวทดสอบ
    const sumT = sumAll.trends.find((x) => x.reports >= 3 && x.fps_first === 40 && x.fps_last === 16);
    check('แนวโน้มระหว่างเล่น: FPS 40→16, geometries 300→900, หน่วยความจำ 105→175', !!sumT && sumT.geoms_first === 300 && sumT.geoms_last === 900 && sumT.heap_first === 105 && sumT.heap_last === 175, JSON.stringify(sumT));
    const full = await perf.adminSummary(true); check('ไฟล์ดาวน์โหลดเต็ม: มี routesByWindow + รายงานดิบมี scene/heap/sess_min', Array.isArray(full.routesByWindow) && full.routesByWindow.length >= 1 && full.reports.some((r) => r.scene && r.heap_mb != null && r.sess_min != null));
    check('adminSummary เห็นรายงานทดสอบ (มือถือ 8 แกน, reqSeen)', sum.devices.some((d) => d.mob && d.cores === 8) && sum.visit.some((v) => v.key === 'reqSeen'));
  } finally {
    await query('DELETE FROM game_perf_client WHERE player_id = $1', [PID]); await query('DELETE FROM game_perf_server WHERE at >= $1', [t0]); srv.close();
  }
  check('ลบข้อมูลทดสอบแล้ว', (await query('SELECT count(*)::int AS n FROM game_perf_client WHERE player_id = $1', [PID])).rows[0].n === 0);
  await getPool().end(); console.log(failures ? '\n❌ ไม่ผ่าน ' + failures + ' ข้อ' : '\n✅ ผ่านทั้งหมด'); process.exit(failures ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
