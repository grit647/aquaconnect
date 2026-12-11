// ทดสอบโหลดระบบออนไลน์/เยี่ยมฟาร์ม (ไม่แตะฐานข้อมูล — ผู้เล่นปลอมในหน่วยความจำ) : node server/loadSocialTest.js [ผู้เล่น] [ผู้ชมต่อฟาร์ม] [ฟาร์ม] [วินาที] [เร่งความถี่ ×]
// เร่งความถี่ ×10 = ยิงถี่กว่าเกมจริง 10 เท่า (ping จริง 15 วิ/ครั้ง, ผู้ชมดึง 8 วิ/ครั้ง, เจ้าของส่งสแนปชอต 10 วิ/ครั้ง)
const zlib = require('zlib'); const jwt = require('jsonwebtoken');
const app = require('./index'); const social = require('./routes/gameSocial');
const N = +process.argv[2] || 300, VPH = +process.argv[3] || 10, H = +process.argv[4] || 5, SEC = +process.argv[5] || 20, X = +process.argv[6] || 10;
const KEY = (process.env.JWT_SECRET || 'dev-secret-change-me') + ':game'; const pidOf = (i) => '00000000-0000-4000-8000-' + String(i).padStart(12, '0');
const ck = (pid) => 'aq_game=' + jwt.sign({ pid, kind: 'game' }, KEY);
(async () => {
  const srv = app.listen(0), base = 'http://127.0.0.1:' + srv.address().port + '/api/game/social'; const lat = { ping: [], snapGet: [], snapPost: [] }, err = { ping: 0, snapGet: 0, snapPost: 0 }; let lagMax = 0;
  const pids = []; for (let i = 0; i < N + H; i++) { const p = pidOf(i); pids.push(p); social._test.players.set(p, { pid: p, name: 'P' + i, pic: '', farm: null, seen: Date.now(), profAt: Date.now() }); }
  const cookies = pids.map(ck);
  const filler = Array.from({ length: 20000 }, (_, i) => (i * 2654435761 >>> 0).toString(36)).join('');   // ~100KB สุ่ม (บีบอัดยากพอสมควร)
  const snapBody = (n) => zlib.gzipSync(JSON.stringify({ full: true, data: { savedAt: Date.now(), form: {}, game: { water: 1.2, simSec: n, cfg: { name: 'F', equip: [] }, floor: filler + filler + filler, pop: filler + filler } } }));
  const timed = async (kind, url, opt) => { const t = performance.now(); try { const r = await fetch(url, opt); await r.arrayBuffer(); lat[kind].push(performance.now() - t); if (!r.ok) err[kind]++; } catch (e) { err[kind]++; } };
  let stop = false; const tasks = [];
  const loop = (fn, ms) => tasks.push((async () => { await new Promise((r) => setTimeout(r, Math.random() * ms)); while (!stop) { await fn(); await new Promise((r) => setTimeout(r, ms)); } })());
  // ผู้เล่นทั่วไป: ping
  for (let i = H; i < N + H; i++) loop(() => timed('ping', base + '/ping', { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: cookies[i] }, body: JSON.stringify({ farm: { name: 'F' + i, day: 3, stocked: true } }) }), 15000 / X);
  // เจ้าของฟาร์ม H คน: ส่งสแนปชอตเต็ม + มีผู้ชม VPH คน/ฟาร์ม ดึงสแนปชอต
  let v = H; for (let h = 0; h < H; h++) {
    loop(() => timed('snapPost', base + '/snapshot', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', cookie: cookies[h] }, body: snapBody(h) }), 10000 / X);
    for (let k = 0; k < VPH && v < N + H; k++, v++) { const viewer = v; const rq = { id: 'v' + h + '-' + k, from: pids[viewer], to: pids[h], status: 'accepted', t0: Date.now(), tAcc: Date.now() }; social._test.requests.set(rq.id, rq); loop(() => { rq.tAcc = Date.now(); return timed('snapGet', base + '/snapshot/' + pids[h], { headers: { cookie: cookies[viewer] } }); }, 8000 / X); }
  }
  let last = performance.now(); const lt = setInterval(() => { const n = performance.now(); lagMax = Math.max(lagMax, n - last - 50); last = n; }, 50);
  const mem0 = process.memoryUsage().rss / 1048576; await new Promise((r) => setTimeout(r, SEC * 1000)); stop = true; clearInterval(lt); await Promise.all(tasks); const mem1 = process.memoryUsage().rss / 1048576;
  const q = (a, p) => a.length ? a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(0) : '-';
  console.log('ผู้เล่น', N, '• ฟาร์มที่มีผู้ชม', H, '× ผู้ชม', VPH, '• เร่งความถี่ ×' + X, '• ' + SEC + ' วิ');
  Object.keys(lat).forEach((k) => console.log(k.padEnd(9), 'จำนวน', String(lat[k].length).padStart(6), 'error', String(err[k]).padStart(4), ' p50', q(lat[k], .5), 'ms  p95', q(lat[k], .95), 'ms  max', q(lat[k], .999), 'ms'));
  console.log('event-loop หน่วงสูงสุด', lagMax.toFixed(0), 'ms • หน่วยความจำ', mem0.toFixed(0), '→', mem1.toFixed(0), 'MB');
  srv.close(); setTimeout(() => process.exit(0), 100);
})().catch((e) => { console.error('ล้มเหลว', e); process.exit(1); });
