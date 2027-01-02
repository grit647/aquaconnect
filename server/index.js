// โหลด .env จากโฟลเดอร์โปรเจกต์เสมอ (ไม่ขึ้นกับว่ารันคำสั่งจากโฟลเดอร์ไหน)
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const { router: authRouter } = require('./auth');
const chatRouter = require('./routes/chat');
const lineRouter = require('./routes/line');
const adminRouter = require('./routes/admin');
const creditsRouter = require('./routes/credits');
const connectRouter = require('./routes/connect');
const calendarRouter = require('./routes/calendar');
const { runDueReminders } = require('./reminders');
const { query } = require('./db');
// หมายเหตุ: ตลาดลูกกุ้ง (server/listings.js, ฐานข้อมูล Google Sheets) เลิกใช้แล้วตอนเปลี่ยนเป็นแอป AI เลขา
// ไฟล์ยังอยู่ใน git เผื่อย้อนกลับ แต่ไม่ถูกเรียกใช้อีก

const app = express();
app.set('trust proxy', 1); // อยู่หลังพร็อกซีของ Render — ให้ req.ip / req.secure ถูกต้อง (ใช้กันเดา PIN และตั้งคุกกี้ secure)
// บีบอัดไฟล์ตอนส่ง (gzip) — โค้ด/HTML/CSS/JSON เล็กลง ~70% ; รูป PNG/JPG ไม่บีบซ้ำ (compression ข้ามชนิดที่บีบไม่ได้เอง) (2026-12-09)
app.use(require('compression')());
app.use(require('./perfStats').middleware);   // จับเวลาตอบของ /api/game และ /api/sim (หลังบ้านหัวข้อ 8 ประสิทธิภาพ)
// ไฟล์เสียงที่ส่งมาถอดเป็นข้อความมีขนาดใหญ่กว่า JSON ทั่วไป — ขยายเพดานเฉพาะเส้นทางนี้ (ต้องประกาศก่อนตัวอ่าน JSON ทั่วไปด้านล่าง
// ไม่งั้นตัวทั่วไปจะตัดทิ้งที่ 1MB ก่อน) ส่วนเพดานที่แท้จริง (5MB + จำนวนครั้ง) ตรวจซ้ำอีกชั้นใน routes/chat.js
app.use('/api/chat/transcribe', express.json({ limit: '7mb' }));
// รูปสลิป/รูป QR เป็น base64 ขนาดเกิน 1MB — ขยายเฉพาะสองเส้นทางนี้ (เพดานจริงตรวจซ้ำในโค้ดแต่ละเส้นทาง)
app.use('/api/credits/topups', express.json({ limit: '3mb' }));
// ส่งข้อความพร้อมไฟล์แนบ (รูป/PDF เป็น base64) — เพดานจริง (4 ไฟล์ รวม ~8MB) ตรวจซ้ำใน attachments.js
app.use(/^\/api\/chat\/conversations\/[^/]+\/messages$/, express.json({ limit: '9mb' }));
// อัลบั้มรูป: รูปที่หน้าเว็บย่อแล้ว (base64) ใหญ่กว่า 1MB ได้ — ขยายเฉพาะเส้นทางอัปโหลด (ต้องประกาศก่อน express.json ตัวทั่วไปด้านล่าง)
app.post('/api/album', express.json({ limit: '4mb' }));
app.use('/api/admin/payment-qr', express.json({ limit: '3mb' }));
app.use('/api/rx/image', express.json({ limit: '4mb' }));
app.use('/api/game-report/image', express.json({ limit: '4mb' }));
app.use('/api/admin/game-sponsors', express.json({ limit: '1.5mb' }));   // โลโก้สปอนเซอร์ (หน้าเว็บย่อแล้ว ≤ ~900 KB)
// เก็บ body ดิบไว้ด้วย (req.rawBody) เพราะการตรวจลายเซ็น webhook ของ LINE ต้องใช้ข้อความดิบก่อนถูกแปลงเป็น JSON
app.use(express.json({ limit: '1mb', verify: (req, res, buf) => { req.rawBody = buf; } }));
app.use(cookieParser());

app.use('/api/auth', authRouter);
app.use('/api/chat', chatRouter);
app.use('/api/line', lineRouter);
app.use('/api/game/social/dm', require('./routes/gameDm'));   // แชทส่วนตัวระหว่างผู้เล่น (ข้อความ + รูป เก็บคู่ละ 100 ข้อความ)
app.use('/api/game/social', require('./routes/gameSocial'));   // ผู้เล่นออนไลน์ + ขอเข้าเยี่ยมฟาร์ม (ในหน่วยความจำ ไม่แตะ DB)
app.use('/api/game/missions', require('./routes/gameMissions'));   // มิสชั่นแข่งเลี้ยง
app.use('/api/game/save', require('./routes/gameSave'));   // เซฟฟาร์มตามบัญชี (เล่นต่อได้ทุกเครื่อง)
app.use('/api/game', require('./routes/game'));   // ผู้เล่นเกมผ่าน OA เกม (แยกจากเลขา: ตาราง/คุกกี้/กุญแจแยก)
app.use('/api/credits', creditsRouter);
app.use('/api/connect', connectRouter);
app.use('/api/calendar', calendarRouter);
app.use('/api/me', require('./routes/me'));
app.use('/api/groups', require('./routes/groups'));
app.use('/api/album', require('./routes/album'));
app.use('/api/imagegen', require('./routes/imagegen'));
app.use('/api/admin', adminRouter);
app.use('/api/openout', require('./routes/openout').api);
app.use('/api/game-report', require('./routes/gameReport').api);
app.use('/report-img', require('./routes/gameReport').view);   // รูปรายงานผลการเลี้ยงชั่วคราว (เปิดนอก LINE เพื่อบันทึก)
app.use('/go', require('./routes/openout').go);   // เล่นต่อในเบราว์เซอร์ (ลิงก์ใช้ครั้งเดียว)
app.use('/api/rx', require('./routes/rx'));   // วิเคราะห์บ่อเลี้ยงจริง (แอดมิน / ผู้เล่นเมื่อเปิดสวิตช์)
app.use('/rx-img', require('./routes/rx').view);   // รูปใบสั่งชั่วคราว (เปิดนอก LINE เพื่อบันทึก)
app.use('/api/meetings', require('./routes/meetings'));

// เช็คสุขภาพระบบ (ใช้กับ UptimeRobot ได้) — แตะฐานข้อมูลเบาๆ ด้วย ช่วยกันโปรเจกต์ Supabase แผนฟรีโดนพักจากไม่มีการใช้งาน
app.get('/api/health', async (req, res) => {
  try {
    await query('SELECT 1');
    // คนยิง /api/health (UptimeRobot ทุก 5 นาที) = ปลุกเซิร์ฟเวอร์ + ตรวจนัดที่ถึงเวลาเตือนแล้วส่งไลน์ (ไม่รอผล ไม่ให้ health ช้า)
    runDueReminders().catch((e) => console.error('[reminders]', e.message));
    require('./groupAi').endDueSessions().catch((e) => console.error('[group-ai]', e.message));   // ปิดช่วงเลขาคุยกันเองที่ครบเวลา (และจดความรู้จักกัน)
    res.json({ ok: true, jaas: require('./jaas').status() });
  } catch (err) {
    console.error('health check failed:', err.message);
    res.status(503).json({ ok: false });
  }
});

// หน้าหลักของเว็บคือหน้า AI เลขา (ai.html) — หน้าเว็บเก่าย้ายไปเก็บที่ legacy-site/ ไม่ถูกเสิร์ฟอีก
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
// แคชไฟล์ในเบราว์เซอร์ผู้เล่น (2026-12-09): ไลบรารี 30 วัน ; ภาพ/โค้ดเกม 1 วัน (โค้ดมี ?v= ท้ายชื่ออยู่แล้ว) ; หน้า HTML ไม่แคชยาว — แก้ไฟล์ภาพทับชื่อเดิมอาจเห็นของเก่าได้ถึง 1 วัน (ให้เปลี่ยนชื่อไฟล์แทน)
// หน้าเกม /sim: ฝังรหัส commit ของเซิร์ฟเวอร์ตัวนี้ลงในหน้า (meta build-commit) ให้ปุ่มอัปเดตรอจนได้หน้าจากเซิร์ฟเวอร์เวอร์ชันใหม่จริง (Render สลับเครื่องเก่า→ใหม่ทีละช่วง กดครั้งแรกอาจได้หน้าเก่า — เจ้าของแจ้ง 2026-12-18)
let _simHtml = null;
app.get(['/sim', '/sim.html'], (req, res, next) => { try { if (_simHtml === null) _simHtml = require('fs').readFileSync(path.join(__dirname, '..', 'public', 'sim.html'), 'utf8'); const c = String(process.env.RENDER_GIT_COMMIT || '').replace(/[^a-f0-9]/gi, ''); res.set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.send(c ? _simHtml.replace(/<head>/i, '<head><meta name="build-commit" content="' + c + '">') : _simHtml); } catch (e) { next(); } });
app.use(express.static(PUBLIC_DIR, { index: 'ai.html', setHeaders: (res, fp) => {
  const f = fp.split(path.sep).join('/');
  if (f.includes('/vendor/')) res.setHeader('Cache-Control', 'public, max-age=2592000');
  else if (/\.html$/.test(f) || /\.(js|css)$/.test(f) || /\/sim-assets\/harvest-pump/.test(f)) res.setHeader('Cache-Control', 'no-cache');   // เช็คกับเซิร์ฟเวอร์ทุกครั้ง (ไม่เปลี่ยน = 304 เร็วมาก) → รีเฟรชธรรมดา/ปุ่มอัปเดทได้ของใหม่ทันที ไม่ต้อง Ctrl+F5 (เจ้าของสั่ง 2026-12-17)
  else if (f.includes('/sim-assets/')) res.setHeader('Cache-Control', 'public, max-age=86400');
} }));
app.get('/admin', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'admin.html')));
app.get('/rx', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'rx.html')));
// หน้าโมเดลจำลองการเลี้ยงกุ้ง (แนวนอน แยกจากหน้าเลขา) — ต้นแบบหน้าจอ
// ค่า % เทียบ feed ของสายพันธุ์กุ้ง (ตั้งจากหลังบ้านแอดมิน) — อ่านได้ทุกคน ไม่มีข้อมูลส่วนตัว
// ค่าที่ตั้งจากหลังบ้านต้องตรงกันทุกเครื่อง (มือถือ/คอม) — ห้ามให้เบราว์เซอร์/พร็อกซีจำค่าเก่า (เจ้าของสั่ง 2026-12-06)
app.use('/api/sim', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.get('/api/sim/strain-pct', async (req, res) => { try { res.json(await sc.cached('strain-pct', 60000, async () => ({ pct: await adminRouter.readStrainPct(), cfg: await adminRouter.readStrainCfg() }))); } catch (e) { res.json({ pct: null }); } });
app.get('/api/sim/feed-sink', async (req, res) => { try { res.json(await sc.cached('feed-sink', 60000, async () => ({ sink: await adminRouter.readFeedSink() }))); } catch (e) { res.json({ sink: null }); } });
app.get('/api/sim/modules', async (req, res) => { try { res.json(await sc.cached('modules', 60000, async () => ({ modules: await adminRouter.readSimModules() }))); } catch (e) { res.json({ modules: null }); } });   // เปิด/ปิดโมดูลน้ำ (หลังบ้านแอดมิน) — ล้มเหลว = null = เกมใช้ค่าเริ่มต้น เปิดทุกตัว
const deployTrack = require('./deployTrack'), sc = require('./simConfigCache');   // sc = แคชค่าตั้งเกมในหน่วยความจำ (ล้างเองเมื่อแอดมินบันทึกอะไรก็ตาม)
app.get('/api/sim/build', async (req, res) => { try { res.json({ seq: await deployTrack.get(), commit: process.env.RENDER_GIT_COMMIT || '', calc: require('./calcVersion') }); } catch (e) { res.json({ seq: 0 }); } });   // จำนวนครั้งที่ deploy (ให้ปุ่มอัปเดตในเกมนับ)
const PL_KEYS = { pl8: 'plW8', pl12: 'plW12', pl18: 'plW18', big: 'plWBig', super: 'plWSuper' };   // น้ำหนักเริ่มเกมของลูกกุ้ง = ค่าหลังบ้าน ไม่ให้อยู่ใน /api/sim/flags สาธารณะ (เจ้าของสั่ง) — ส่งทีละขนาดเมื่อผู้เล่นเรียกรถขนส่งเท่านั้น
app.get('/api/sim/pl-weight', async (req, res) => { try { const k = PL_KEYS[String(req.query.id || '')]; if (!k) return res.status(400).json({ error: 'bad id' }); const f = await sc.cached('flags', 60000, () => adminRouter.readSimFlags()); res.set('Cache-Control', 'no-store').json({ w: f[k] }); } catch (e) { res.status(500).json({ error: 'fail' }); } });
app.get('/api/sim/flags', async (req, res) => { try { const f = Object.assign({}, await sc.cached('flags', 60000, () => adminRouter.readSimFlags())); Object.keys(PL_KEYS).forEach((id) => { delete f[PL_KEYS[id]]; }); res.json(f); } catch (e) { res.json({ skipSplash: false, guideBlink: true, showZoom: false, showAutoBtn: false, showCycleBtn: false, swallowCount: 8, gullCount: 4, cormorantCount: 4, cormorantUntil: 15, cormorantEat: true, gullTempMin: 24, gullTempMax: 34 }); } });
app.get('/api/sim/prices', async (req, res) => { try { res.json(await sc.cached('prices', 60000, async () => ({ prices: await adminRouter.readSimPrices() }))); } catch (e) { res.json({ prices: null }); } });
app.get('/api/sim/shrimp-price', async (req, res) => { try { res.json(await sc.cached('shrimpprice', 60000, async () => ({ prices: await adminRouter.readShrimpPrice(), up: await adminRouter.readShrimpUp() }))); } catch (e) { res.json({ prices: null }); } });
app.get('/api/sim/items', async (req, res) => { try { res.json(await sc.cached('items', 60000, async () => ({ prices: await adminRouter.readSimItems() }))); } catch (e) { res.json({ prices: null }); } });
app.get('/api/sim/supplies', async (req, res) => { try { res.json(await sc.cached('supplies', 60000, async () => ({ prices: await adminRouter.readSimSupplies() }))); } catch (e) { res.json({ prices: null }); } });
app.get('/sim', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'sim.html')));
app.get('/sim/me', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'game-me.html')));   // หน้าโปรไฟล์/ติชมของผู้เล่นเกม (เปิดผ่าน LIFF /me จากริชเมนู — อยู่ใต้ Endpoint /sim ของ LIFF)
// หน้าห้องสัมมนา/ประชุม (ลิงก์ที่ส่งให้คนอื่น — เปิดได้โดยไม่ต้องสมัคร)
app.get('/meet/:code', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'meet.html')));

// เส้นทางที่ไม่ใช่ /api/* และไม่ตรงไฟล์ static ให้ส่งหน้า AI เลขา
app.get('*', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'ai.html'));
});

// รันตรงๆ (npm start) = เปิดเซิร์ฟเวอร์ / ถูก require จากสคริปต์ทดสอบ = ส่ง app ให้ใช้โดยไม่เปิดพอร์ตเอง
if (require.main === module) {
  const PORT = process.env.PORT || 8787;
  app.listen(PORT, () => console.log(`AquaConnect server running on port ${PORT}`));
  // ริชเมนูของ OA เกมให้ตรงกับโค้ดเสมอหลัง Deploy (เช็คลายนิ้วมือ ถ้าตรงอยู่แล้วไม่ทำอะไร ; เฉพาะบน Render) — หน่วงไว้หลังเซิร์ฟเวอร์เปิดแล้ว ไม่ขวางการเริ่มทำงาน
  setTimeout(() => require('./gameRichMenu').autoSyncOnBoot(), 8000);
  // ตัวจับเวลาแจ้งเตือนนัดหมายทุก 1 นาที (เฉพาะตอนรันจริง ไม่ทำงานตอนชุดทดสอบ require ไฟล์นี้)
  setInterval(() => runDueReminders().catch((e) => console.error('[reminders]', e.message)), 60000);
  setInterval(() => require('./groupAi').endDueSessions().catch((e) => console.error('[group-ai]', e.message)), 60000);
}

module.exports = app;
