// เทียบความเร็วตอบของบริการ 2 ที่อยู่ (เช่น Oregon เดิม vs สิงคโปร์ใหม่) จากเครื่องนี้ — ใช้ก่อนสลับ LINE
// ใช้: node server/compareLatency.js https://aquaconnect-web.onrender.com https://ที่อยู่ใหม่.onrender.com [จำนวนรอบ=15]
// วัดเวลา "จนได้ไบต์แรก" (TTFB) และ "ครบทั้งไฟล์" ของเส้นทางที่เบา (ไม่เขียนข้อมูล ไม่ล็อกอิน) — แต่ละเส้นทางวัดแบบยิงทีละคำขอ รอบแรกทิ้ง (อุ่นสายเชื่อมต่อ)
const https = require('https'), { URL } = require('url');
const [A, B, N0] = process.argv.slice(2); const N = Math.max(5, Number(N0) || 15);
if (!A || !B) { console.log('ใช้: node server/compareLatency.js <ที่อยู่เดิม> <ที่อยู่ใหม่> [จำนวนรอบ]'); process.exit(1); }
const PATHS = [['/api/sim/build', 'เบามาก ไม่แตะฐานข้อมูล (วัดเวลาเดินทางของเน็ตล้วน ๆ)'], ['/api/sim/flags', 'ค่าตั้งเกม (แคชในหน่วยความจำ)'], ['/sim', 'หน้าเกม HTML'], ['/sim.js?v=105', 'ไฟล์เกมหลัก (ใหญ่)']];
const agent = new https.Agent({ keepAlive: true, maxSockets: 1 });
function one(base, path) {
  return new Promise((resolve) => {
    const u = new URL(path, base), t0 = process.hrtime.bigint(); let ttfb = null, bytes = 0;
    const req = https.get({ hostname: u.hostname, path: u.pathname + u.search, agent, headers: { 'Accept-Encoding': 'gzip', 'Cache-Control': 'no-cache' } }, (res) => {
      ttfb = Number(process.hrtime.bigint() - t0) / 1e6; res.on('data', (c) => { bytes += c.length; }); res.on('end', () => resolve({ ttfb, total: Number(process.hrtime.bigint() - t0) / 1e6, status: res.statusCode, bytes }));
    });
    req.setTimeout(20000, () => { req.destroy(); resolve({ ttfb: null, total: null, status: 0, bytes: 0 }); }); req.on('error', () => resolve({ ttfb: null, total: null, status: 0, bytes: 0 }));
  });
}
const med = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const f = (v) => (v == null ? '   –  ' : v.toFixed(0).padStart(6) + ' ms');
(async () => {
  console.log('เทียบ  A = ' + A + '\n       B = ' + B + '   (ยิงเส้นทางละ ' + N + ' รอบ ทีละคำขอ ใช้ค่ากลาง)\n');
  // วัดเวลาเชื่อมต่อใหม่ (DNS + TCP + TLS) ด้วย: ยิงด้วยสายใหม่ทุกครั้ง 5 รอบ
  for (const [label, base] of [['A', A], ['B', B]]) { const ts = []; for (let i = 0; i < 5; i++) { const a = new https.Agent({ keepAlive: false }); const u = new URL('/api/sim/build', base), t0 = process.hrtime.bigint(); await new Promise((r) => { https.get({ hostname: u.hostname, path: u.pathname, agent: a }, (res) => { res.resume(); res.on('end', () => { ts.push(Number(process.hrtime.bigint() - t0) / 1e6); r(); }); }).on('error', () => r()); }); } console.log(label + ' สายใหม่ครบรอบ (DNS+TCP+TLS+คำขอ) กลาง ' + f(med(ts))); }
  console.log('');
  console.log('เส้นทาง'.padEnd(20) + '   A ไบต์แรก   A ครบ     B ไบต์แรก   B ครบ    B เร็วกว่า (ไบต์แรก)');
  for (const [p, note] of PATHS) {
    const ra = [], rb = []; for (let i = 0; i < N + 1; i++) { const a = await one(A, p), b = await one(B, p); if (i > 0) { ra.push(a); rb.push(b); } }   // รอบแรกทิ้ง
    const ta = med(ra.map((x) => x.ttfb)), tb = med(rb.map((x) => x.ttfb));
    console.log(p.padEnd(20) + f(ta) + f(med(ra.map((x) => x.total))) + '   ' + f(tb) + f(med(rb.map((x) => x.total))) + '    ' + (ta && tb ? (ta / tb).toFixed(1) + '×  (−' + (ta - tb).toFixed(0) + ' ms)' : '–') + '   // ' + note + (ra.some((x) => x.status !== 200) || rb.some((x) => x.status !== 200) ? ' ⚠️ มีสถานะไม่ใช่ 200: A=' + [...new Set(ra.map((x) => x.status))] + ' B=' + [...new Set(rb.map((x) => x.status))] : ''));
  }
  console.log('\nอ่านผล: "A ไบต์แรก" ของเส้นทางเบา (/api/sim/build) ≈ เวลาเดินทางของเน็ตไปกลับของที่อยู่นั้น — ถ้า B ต่ำกว่า A มาก = ย้ายแล้วเร็วขึ้นจริง');
})();
