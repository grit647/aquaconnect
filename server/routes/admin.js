// หลังบ้านสำหรับแอดมิน: ภาพรวม / ผู้ใช้ (ระงับ-เปิด) / ค่าตั้งระบบ — ทุกเส้นทางต้องเป็นแอดมินที่ยังใช้งานอยู่ (เช็คกับฐานข้อมูลสดทุกครั้ง)
const express = require('express');
const { query } = require('../db');
const { requireAdmin } = require('../auth');
const credits = require('../credits');
const gameRouter = require('./game');   // ตารางผู้เล่นเกม (สร้างเองอัตโนมัติ) ใช้ทำแดชบอร์ด
const Bio = require('../../public/bio.js');   // ทะเบียนโมดูลน้ำ (ชื่อ + ปิดได้/ไม่ได้) — ใช้ไฟล์เดียวกับเกม ไม่ซ้ำซ้อน
const Shrimp = require('../../public/shrimp.js');   // ตารางสายพันธุ์กุ้ง (ชื่อ + ค่าเริ่มต้น % เทียบ feed) ใช้ร่วมกับหน้า /sim

const router = express.Router();
router.use(requireAdmin);
router.use('/game-broadcast', require('./gameBroadcast'));
// แอดมินบันทึก/แก้/ลบอะไรก็ตาม → ล้างแคชค่าตั้งเกมทันที (ผู้เล่นเห็นค่าใหม่ในคำขอถัดไป) — ดู server/simConfigCache.js
router.use((req, res, next) => { if (req.method !== 'GET') res.on('finish', () => { try { require('../simConfigCache').clear(); } catch (e) { /* ข้าม */ } }); next(); });

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ค่าตั้งที่แก้ได้ + ช่วงที่ยอมรับ (กันตั้งค่าเพี้ยนจนระบบพัง)
const SETTINGS = {
  commission_rate:  { label: 'ส่วนแบ่งแพลตฟอร์ม (%)', min: 10, max: 30 },
  idle_timeout_min: { label: 'เงียบเกินกี่นาทีถือว่าจบรอบคุยที่คิดเงิน', min: 1, max: 60 },
  chat_daily_limit: { label: 'โควตาข้อความต่อคนต่อวัน', min: 10, max: 2000 },
  credit_per_baht:  { label: 'เครดิต 1 = กี่บาท', min: 0.01, max: 100 },
  free_access_minutes: { label: 'หมวดฟรี: ใช้ข้อมูลได้กี่นาทีต่อการอนุญาต 1 ครั้ง', min: 1, max: 240 },
  user_data_quota_mb: { label: 'โควตาข้อมูลส่วนตัวต่อคน (MB) — แสดงแถบในเมนูโปรไฟล์', min: 1, max: 1000 },
  google_search_limit: { label: 'ค้นหาด้วย Google ได้สูงสุดกี่ครั้งต่อคนต่อเดือน (รีเซ็ตทุกวันที่ 1)', min: 1, max: 100000 },
  group_ai_per_hour:  { label: 'เลขา AI พูดในกลุ่มได้กี่ข้อความต่อชั่วโมง (ต่อเลขา ต่อกลุ่ม)', min: 0, max: 200 },
  group_ai_per_day:   { label: 'เลขา AI พูดในกลุ่มได้กี่ข้อความต่อวัน (ต่อเลขา ทุกกลุ่มรวม)', min: 0, max: 1000 },
  group_ai_chain_max: { label: 'เลขา AI ตอบเลขา AI ต่อกันได้กี่ชั้น (กันวนลูป)', min: 1, max: 10 },
  group_ai_session_minutes: { label: 'ช่วงให้เลขาคุยกันเอง ยาวกี่นาที', min: 1, max: 15 },
  group_ai_sessions_per_day: { label: 'กลุ่มเริ่มช่วงให้เลขาคุยกันเองได้กี่ครั้งต่อ 24 ชม.', min: 1, max: 50 },
  group_ai_session_max_messages: { label: 'ช่วงเลขาคุยกันเอง พูดได้รวมกี่ข้อความ (เพดานค่า AI)', min: 2, max: 200 },
  group_ai_session_pace_sec: { label: 'ช่วงเลขาคุยกันเอง: เลขาพูดห่างกันกี่วินาที (มาก = ช้า)', min: 3, max: 120 },
  group_ai_msgs_per_issue: { label: 'ช่วงเลขาคุยกันเอง: คุยประเด็นละกี่ข้อความก่อนขยับประเด็น', min: 1, max: 20 },
  tts_free_seconds_per_month: { label: 'เสียงพรีเมียม: โควตาฟรีต่อคนต่อเดือน (วินาที) เกินแล้วหักเครดิต', min: 0, max: 36000 },
  tts_credits_per_minute: { label: 'เสียงพรีเมียม: เกินโควตาฟรีแล้วหักกี่เครดิตต่อนาทีเสียง', min: 0, max: 100 },
  tts_cost_thb_per_minute: { label: 'เสียงพรีเมียม: ต้นทุนจริงของเราต่อนาทีเสียง (บาท) ใช้คิดงบรวม — ตอนนี้ 0.7 (ตามบิลจริง 24 พ.ย. 2569) ปรับเป็นราว 1.4 ตั้งแต่ 1 ม.ค. 2570', min: 0, max: 100 },
  tts_monthly_budget_thb: { label: 'เสียงพรีเมียม: งบรวมของแพลตฟอร์มต่อเดือน (บาท) ครบแล้วปิดทั้งระบบ (0 = ปิดเสียงพรีเมียมทั้งหมด)', min: 0, max: 100000 },
  imagegen_free_per_month: { label: 'เจนภาพ: โควตาฟรีต่อคนต่อเดือน (จำนวนภาพ) เกินแล้วหักเครดิต', min: 0, max: 1000 },
  imagegen_credits_per_image: { label: 'เจนภาพ: เกินโควตาฟรีแล้วหักกี่เครดิตต่อภาพ', min: 0, max: 1000 },
  imagegen_cost_thb_per_image: { label: 'เจนภาพ: ต้นทุนจริงของเราต่อภาพ (บาท) ใช้คิดงบรวม — ประมาณการ ตรวจจากบิล Google Cloud แล้วปรับ', min: 0, max: 1000 },
  imagegen_monthly_budget_thb: { label: 'เจนภาพ: งบรวมของแพลตฟอร์มต่อเดือน (บาท) ครบแล้วปิดทั้งระบบ (0 = ปิดเจนภาพทั้งหมด)', min: 0, max: 100000 },
  save_ask_min_total: { label: 'เลขาถามเรื่องบันทึกข้อมูลได้เมื่อผู้ใช้พิมพ์ในบทสนทนานั้นอย่างน้อยกี่ข้อความ (มีรายละเอียดมากพอ)', min: 1, max: 100 },
  save_ask_min_gap: { label: 'หลังเลขาถามเรื่องบันทึกข้อมูลแล้ว ต้องห่างกันอย่างน้อยกี่ข้อความของผู้ใช้ ถึงถามซ้ำได้', min: 1, max: 200 },
  tts_voice_index: { label: 'เสียงพรีเมียม: เลือกเสียง (0 Kore, 1 Aoede, 2 Zephyr, 3 Leda, 4 Puck, 5 Charon)', min: 0, max: 5 },
  album_max_photos: { label: 'อัลบั้มรูป: เก็บรูปได้สูงสุดกี่รูปต่อคน', min: 1, max: 1000 },
  album_max_mb: { label: 'อัลบั้มรูป: ขนาดรวมของรูปต่อคน (MB)', min: 1, max: 1000 },
  topup_min:        { label: 'เติมเครดิตขั้นต่ำต่อครั้ง (บาท)', min: 1, max: 10000 },
  topup_max:        { label: 'เติมเครดิตสูงสุดต่อครั้ง (บาท)', min: 100, max: 100000 },
};

router.get('/overview', async (req, res) => {
  try {
    const [users, today, totals, cats, reqs, days, pend] = await Promise.all([
      query("SELECT count(*)::int AS total, count(*) FILTER (WHERE status = 'active')::int AS active, count(*) FILTER (WHERE line_user_id IS NOT NULL)::int AS line FROM users"),
      query("SELECT count(*)::int AS messages, count(DISTINCT user_id)::int AS users FROM messages WHERE role = 'user' AND created_at > now() - interval '24 hours'"),
      query('SELECT (SELECT count(*) FROM conversations)::int AS conversations, (SELECT count(*) FROM memories)::int AS memories, (SELECT count(*) FROM memory_categories)::int AS categories'),
      query('SELECT visibility, count(*)::int AS n FROM memory_categories GROUP BY visibility'),
      query('SELECT status, count(*)::int AS n FROM access_requests GROUP BY status'),
      query("SELECT to_char(d::date, 'YYYY-MM-DD') AS day, count(m.id)::int AS messages FROM generate_series(current_date - 6, current_date, '1 day') d LEFT JOIN messages m ON m.role = 'user' AND m.created_at::date = d::date GROUP BY d ORDER BY d"),
      query("SELECT count(*)::int AS n FROM topups WHERE status = 'pending'"),
    ]);
    res.json({
      users: users.rows[0], last24h: today.rows[0], totals: totals.rows[0],
      categories: cats.rows, accessRequests: reqs.rows, messagesPerDay: days.rows, pendingTopups: pend.rows[0].n,
    });
  } catch (err) {
    console.error('admin overview error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' });
  }
});

router.get('/users', async (req, res) => {
  try {
    const r = await query(
      `SELECT u.id, u.name, u.phone, u.is_admin, u.status, (u.line_user_id IS NOT NULL) AS line_linked, u.google_search_enabled, (CASE WHEN u.google_search_month = $1 THEN u.google_search_count ELSE 0 END) AS google_search_count, u.imagegen_enabled, (SELECT count(*)::int FROM imagegen_usage g WHERE g.user_id = u.id AND g.month = $2) AS imagegen_month, (SELECT count(*)::int FROM imagegen_usage g WHERE g.user_id = u.id) AS imagegen_total, u.tts_enabled, (CASE WHEN u.tts_seconds_month = $2 THEN u.tts_seconds_used ELSE 0 END) AS tts_seconds,
              (SELECT COALESCE(sum(t.seconds), 0) FROM tts_usage t WHERE t.user_id = u.id) AS tts_seconds_total,
              (SELECT COALESCE(sum(t.credits_charged), 0) FROM tts_usage t WHERE t.user_id = u.id) AS tts_credits_total, u.line_picture_url AS picture, u.created_at,
              (SELECT count(*)::int FROM messages m WHERE m.user_id = u.id AND m.role = 'user') AS messages,
              (SELECT count(*)::int FROM memories x WHERE x.owner_id = u.id) AS memories,
              COALESCE(b.balance, 0) AS balance,
              (SELECT count(*)::int FROM topups t WHERE t.user_id = u.id) AS topup_count,
              (SELECT count(*)::int FROM credit_ledger l WHERE l.user_id = u.id) AS ledger_count
         FROM users u LEFT JOIN credit_balances b ON b.user_id = u.id ORDER BY u.created_at DESC LIMIT 500`,
      [require('../webSearch').currentMonth(), require('../tts').monthNow()]
    );
    res.json({ users: r.rows.map((x) => ({ ...x, balance: Number(x.balance), tts_seconds: Number(x.tts_seconds), tts_seconds_total: Number(x.tts_seconds_total), tts_credits_total: Number(x.tts_credits_total) })) });
  } catch (err) {
    console.error('admin users error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' });
  }
});

// แอดมินกำหนดว่าใครค้นหาข้อมูลภายนอกด้วย Google ได้ (ผู้ใช้เปิดเองไม่ได้)
router.patch('/users/:id/google', async (req, res) => {
  try {
    if (!UUID_RE.test(req.params.id)) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
    const enabled = !!(req.body && req.body.enabled === true);
    const r = await query('UPDATE users SET google_search_enabled = $2 WHERE id = $1 RETURNING id, google_search_enabled', [req.params.id, enabled]);
    if (!r.rows[0]) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
    res.json({ ok: true, user: r.rows[0] });
  } catch (err) {
    console.error('admin google flag error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' });
  }
});

// แอดมินกำหนดว่าใครใช้เสียงพรีเมียมได้ (ผู้ใช้เปิดเองไม่ได้) + สรุปการใช้เดือนนี้เทียบงบ
router.get('/game-tts-usage', async (req, res) => { try { res.json(await require('../gameTts').usage()); } catch (e) { console.error('game tts usage:', e.message); res.status(500).json({ error: 'อ่านไม่สำเร็จ' }); } });
router.patch('/users/:id/tts', async (req, res) => {
  try {
    if (!UUID_RE.test(req.params.id)) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
    const enabled = !!(req.body && req.body.enabled === true);
    const r = await query('UPDATE users SET tts_enabled = $2 WHERE id = $1 RETURNING id, tts_enabled', [req.params.id, enabled]);
    if (!r.rows[0]) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
    res.json({ ok: true, user: r.rows[0] });
  } catch (err) {
    console.error('admin tts flag error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' });
  }
});
router.patch('/users/:id/imagegen', async (req, res) => {
  try {
    if (!UUID_RE.test(req.params.id)) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
    const enabled = !!(req.body && req.body.enabled === true);
    const r = await query('UPDATE users SET imagegen_enabled = $2 WHERE id = $1 RETURNING id, imagegen_enabled', [req.params.id, enabled]);
    if (!r.rows[0]) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
    res.json({ ok: true, user: r.rows[0] });
  } catch (err) {
    console.error('admin imagegen flag error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' });
  }
});
router.get('/imagegen-usage', async (req, res) => {
  try {
    const ig = require('../imagegen');
    const [spent, budget, enabledUsers, credits, all] = await Promise.all([
      ig.monthSpentThb(),
      query("SELECT value FROM app_settings WHERE key = 'imagegen_monthly_budget_thb'"),
      query('SELECT count(*)::int AS n FROM users WHERE imagegen_enabled'),
      query('SELECT COALESCE(sum(credits_charged), 0) AS c FROM imagegen_usage WHERE month = $1', [ig.monthNow()]),
      query('SELECT count(*)::int AS n, COALESCE(sum(cost_thb), 0) AS thb, COALESCE(sum(credits_charged), 0) AS c FROM imagegen_usage'),
    ]);
    res.json({ month: ig.monthNow(), images: spent.images, spentThb: Math.round(spent.thb * 100) / 100, budgetThb: Number(budget.rows[0] && budget.rows[0].value) || 0, creditsCharged: Number(credits.rows[0].c), enabledUsers: enabledUsers.rows[0].n, allTime: { images: all.rows[0].n, thb: Math.round(Number(all.rows[0].thb) * 100) / 100, credits: Number(all.rows[0].c) } });
  } catch (err) {
    console.error('admin imagegen usage error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' });
  }
});
router.get('/tts-usage', async (req, res) => {
  try {
    const tts = require('../tts');
    const [spent, budget, enabledUsers] = await Promise.all([
      tts.monthSpentThb(),
      query("SELECT value FROM app_settings WHERE key = 'tts_monthly_budget_thb'"),
      query('SELECT count(*)::int AS n FROM users WHERE tts_enabled'),
    ]);
    const credits = await query('SELECT COALESCE(sum(credits_charged), 0) AS c FROM tts_usage WHERE month = $1', [tts.monthNow()]);
    const all = await query('SELECT COALESCE(sum(seconds), 0) AS sec, COALESCE(sum(cost_thb), 0) AS thb, COALESCE(sum(credits_charged), 0) AS c FROM tts_usage');
    res.json({ allTime: { seconds: Math.round(Number(all.rows[0].sec)), thb: Math.round(Number(all.rows[0].thb) * 100) / 100, credits: Number(all.rows[0].c) }, month: tts.monthNow(), spentThb: Math.round(spent.thb * 100) / 100, seconds: Math.round(spent.seconds), budgetThb: Number(budget.rows[0] && budget.rows[0].value) || 0, creditsCharged: Number(credits.rows[0].c), enabledUsers: enabledUsers.rows[0].n });
  } catch (err) {
    console.error('admin tts usage error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' });
  }
});

router.patch('/users/:id/status', async (req, res) => {
  try {
    const { status } = req.body || {};
    if (!UUID_RE.test(req.params.id)) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
    if (!['active', 'suspended'].includes(status)) return res.status(400).json({ error: 'สถานะไม่ถูกต้อง' });
    if (req.params.id === req.user.id) return res.status(400).json({ error: 'ระงับบัญชีตัวเองไม่ได้' });
    const r = await query('UPDATE users SET status = $2 WHERE id = $1 AND is_admin = false RETURNING id, status', [req.params.id, status]);
    if (!r.rows[0]) return res.status(404).json({ error: 'ไม่พบผู้ใช้ หรือเป็นแอดมิน (ระงับแอดมินไม่ได้)' });
    res.json({ ok: true, user: r.rows[0] });
  } catch (err) {
    console.error('admin status error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' });
  }
});

// เครดิตของผู้ใช้รายคน: ยอดคงเหลือ + ยอดเติม/ใช้/รายได้สะสม + สมุดบัญชี + รายการเติมเงินทั้งหมดของคนนี้
router.get('/users/:id/credits', async (req, res) => {
  try {
    if (!UUID_RE.test(req.params.id)) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
    const u = await query('SELECT id, name, phone, line_picture_url AS picture FROM users WHERE id = $1', [req.params.id]);
    if (!u.rows[0]) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
    const [bal, sums, ledger, topups] = await Promise.all([
      query('SELECT balance FROM credit_balances WHERE user_id = $1', [req.params.id]),
      query(`SELECT COALESCE(sum(amount) FILTER (WHERE type = 'topup'), 0) AS topup,
                    COALESCE(-sum(amount) FILTER (WHERE type = 'spend'), 0) AS spent,
                    COALESCE(sum(amount) FILTER (WHERE type = 'earn'), 0) AS earned
               FROM credit_ledger WHERE user_id = $1`, [req.params.id]),
      query('SELECT amount, type, note, balance_after, created_at FROM credit_ledger WHERE user_id = $1 ORDER BY id DESC LIMIT 50', [req.params.id]),
      query(`SELECT id, status, amount_claimed, slip_amount_read, approved_amount, created_at, reviewed_at, note
               FROM topups WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`, [req.params.id]),
    ]);
    const num = (v) => (v === null || v === undefined ? null : Number(v));
    res.json({
      user: u.rows[0],
      balance: num(bal.rows[0] && bal.rows[0].balance) || 0,
      totals: { topup: num(sums.rows[0].topup), spent: num(sums.rows[0].spent), earned: num(sums.rows[0].earned) },
      ledger: ledger.rows.map((x) => ({ ...x, amount: num(x.amount), balance_after: num(x.balance_after) })),
      topups: topups.rows.map((x) => ({ ...x, amount_claimed: num(x.amount_claimed), slip_amount_read: num(x.slip_amount_read), approved_amount: num(x.approved_amount) })),
    });
  } catch (err) {
    console.error('admin user credits error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' });
  }
});

router.get('/settings', async (req, res) => {
  try {
    const r = await query('SELECT key, value FROM app_settings WHERE key = ANY($1)', [Object.keys(SETTINGS)]);
    const vals = Object.fromEntries(r.rows.map((x) => [x.key, x.value]));
    res.json({ settings: Object.entries(SETTINGS).map(([key, s]) => ({ key, label: s.label, min: s.min, max: s.max, value: vals[key] ?? null })) });
  } catch (err) {
    console.error('admin settings error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' });
  }
});

router.patch('/settings/:key', async (req, res) => {
  try {
    const s = SETTINGS[req.params.key];
    if (!s) return res.status(404).json({ error: 'ไม่มีค่าตั้งนี้' });
    const n = Number(req.body && req.body.value);
    if (!Number.isFinite(n) || n < s.min || n > s.max) return res.status(400).json({ error: `ค่าต้องอยู่ระหว่าง ${s.min} ถึง ${s.max}` });
    await query(
      `INSERT INTO app_settings (key, value) VALUES ($1, $2::jsonb)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [req.params.key, JSON.stringify(n)]
    );
    res.json({ ok: true, key: req.params.key, value: n });
  } catch (err) {
    console.error('admin setting save error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' });
  }
});

// ---------- จำลองเลี้ยงกุ้ง: % เทียบ feed ของแต่ละสายพันธุ์ (std × %) — หน้า /sim อ่านค่านี้ตอนเปิด ----------
// ค่าตั้งต่อสายพันธุ์ (4 ค่า: feed/growth/sens/molt — ดูความหมายใน public/shrimp.js CFG_DEFAULT) เก็บ key 'sim_strain_cfg'; เซฟเก่า 'sim_strain_pct' (เฉพาะ feed) ยังอ่านต่อได้
const STRAIN_FIELDS = {
  feed:   { label: 'ความต้องการกิน (% เทียบตารางกลาง)', min: 10, max: 300, help: '100 = กินเท่าตารางกลาง (std) ยิ่งสูงกินมากขึ้น → ถ้าได้อาหารพอก็โตเร็วขึ้น แต่ใช้ออกซิเจนและปล่อยแอมโมเนียมากขึ้น (คือ "ความหิว" ในแผงกุ้ง)' },
  eat:    { label: 'พฤติกรรมการกิน: ความหิวขั้นต่ำที่เริ่มกิน (%)', min: 5, max: 90, help: 'กุ้งเริ่มกินเมื่อหิวถึงระดับนี้ (หิว = 100 − อาหารในลำไส้ %) ยิ่งต่ำยิ่งกินง่ายแม้ยังไม่หิวมาก (กินถี่ ได้อาหารก่อน/มากกว่าเวลาแย่งกิน โตต่างจากสายพันธุ์อื่น) ยิ่งสูงยิ่งรอหิวจัดค่อยกิน • ค่าเริ่มต้น 40 (เหมือนเดิม) ส่วน CP ตั้ง 30' },
  growth: { label: 'ศักยภาพการโต (% เทียบมาตรฐาน)', min: 10, max: 300, help: '100 = โตตามเส้นอ้างอิงกรมประมงเมื่อน้ำดีอาหารพอ ยิ่งสูงเพดานการโตต่อวันยิ่งสูง (แต่ยังไม่เกินที่กินจริง)' },
  sens:   { label: 'ความไวต่อสภาพแวดล้อม (%)', min: 20, max: 300, help: '100 = ปกติ ยิ่งสูงพลังชีวิตลดเร็วเมื่อออกซิเจนต่ำ/น้ำเสีย/สารเคมี (สายพันธุ์โตเร็วมักบอบบางกว่า)' },
  hab:    { label: 'พื้นที่อาศัยในน้ำ (% ของความลึก นับจากพื้นขึ้นมา)', min: 10, max: 100, help: '100 = อาศัยได้ทั้งคอลัมน์น้ำ จากพื้นถึงผิวน้ำ (เช่น CP) • 75 / 50 / 25 / 10 = อาศัยได้สูงสุดแค่ระดับนั้นจากพื้น ยิ่งต่ำยิ่งติดพื้น: ขึ้นกินเม็ดลอย/ขึ้นผิวน้ำหนีออกซิเจนต่ำไม่ได้ และอยู่รวมกันแน่นต่อ ลบ.ม. ในชั้นล่าง (กินกันเอง/หนวดขาดมากขึ้น)' },
  dig:    { label: 'พฤติกรรมคุ้ยพื้น (%)', min: 0, max: 100, help: 'ตอนหิวแต่หาอาหารไม่เจอ (อาหารไม่พอ/หิวมาก) กุ้งจะ "คุ้ยพื้น" หรือ "ล่องว่ายไปตามข้าง/ขอบบ่อ" เพื่อหากิน • ค่านี้ = ความชอบคุ้ยพื้น: 100 = คุ้ยพื้นมากสุด • 50 = ปกติ (ค่าเริ่มต้น เท่าเดิม) • 0 = ไม่คุ้ยพื้นเลย เอาแต่ล่องว่าย • ข้อดี: คุ้ยแล้วเลน/สิ่งสกปรกที่พื้นถูกเขี่ยลอยไปตามกระแสน้ำ ช่วยทำความสะอาดพื้นบ่อ และได้อาหารธรรมชาติจากโคลน • ข้อเสีย: กุ้งยิ่งแน่นและยิ่งตัวใหญ่ ยิ่งคุ้ยแรง ตะกอนฟุ้งขึ้นน้ำขุ่นได้ และเสียพลังงาน' },
  nat:    { label: 'กินอาหารธรรมชาติ (%)', min: 0, max: 150, help: 'ความสามารถของสายพันธุ์ในการกินอาหารธรรมชาติ (แพลงก์ตอน โรติเฟอร์ โคพีพอด สัตว์หน้าดิน) • 100 = เต็มที่ (ค่าเริ่มต้น) • สายพันธุ์ที่ถูกปรับให้กินอาหารสำเร็จรูปจะกินอาหารธรรมชาติน้อยลง → ตั้งต่ำลง • 0 = ไม่กินเลย (ต้องพึ่งอาหารเม็ดล้วน) • ที่กุ้งกินไป จะถูกหักออกจากแพลงก์ตอน/สัตว์หน้าดินในบ่อจริง' },
  spd:    { label: 'ความเร็วในการกินอาหาร (% เทียบเดิม)', min: 100, max: 300, help: '100 = เท่าเดิม • 200 = กินและย่อยเร็วขึ้น 2 เท่า อาหารในลำไส้หมดไวจึงกลับมากินได้เร็ว อาหารในบ่อหมดเร็วขึ้น (ความต้องการกินต่อวันเท่าเดิม) • มีผลเมื่อกุ้งหนัก 3 กรัมขึ้นไป เต็มที่ที่ 5 กรัม' },
  molt:   { label: 'ความถี่ลอกคราบ (% เทียบมาตรฐาน)', min: 30, max: 300, help: '100 = ปกติ ยิ่งสูงลอกคราบถี่ขึ้น (ต้องใช้แคลเซียม/แมกนีเซียมต่อรอบมากขึ้น และช่วงตัวนิ่มเสี่ยงบ่อยขึ้น)' },
};
async function readStrainCfg() {
  const a = await query("SELECT value FROM app_settings WHERE key = 'sim_strain_cfg'"), b = await query("SELECT value FROM app_settings WHERE key = 'sim_strain_pct'");
  const saved = (a.rows[0] && a.rows[0].value) || {}, oldPct = (b.rows[0] && b.rows[0].value) || {}, out = {};
  const ck = (v, f, cur) => { const n = Number(v); return v != null && Number.isFinite(n) && n >= f.min && n <= f.max ? n : cur; };
  Object.keys(Shrimp.STRAINS).forEach((k) => { const d = Shrimp.CFG_DEFAULT[k], sc = saved[k] || {}; out[k] = { feed: ck(sc.feed != null ? sc.feed : oldPct[k], STRAIN_FIELDS.feed, d.feed), growth: ck(sc.growth, STRAIN_FIELDS.growth, d.growth), sens: ck(sc.sens, STRAIN_FIELDS.sens, d.sens), molt: ck(sc.molt, STRAIN_FIELDS.molt, d.molt), hab: ck(sc.hab, STRAIN_FIELDS.hab, d.hab), dig: ck(sc.dig, STRAIN_FIELDS.dig, d.dig), eat: ck(sc.eat, STRAIN_FIELDS.eat, d.eat), nat: ck(sc.nat, STRAIN_FIELDS.nat, d.nat), spd: ck(sc.spd, STRAIN_FIELDS.spd, d.spd) }; });
  return out;
}
async function readStrainPct() { const c = await readStrainCfg(), out = {}; Object.keys(c).forEach((k) => { out[k] = c[k].feed; }); return out; }
router.get('/sim-strains', async (req, res) => {
  try {
    const cfg = await readStrainCfg();
    res.json({ fields: Object.keys(STRAIN_FIELDS).map((k) => ({ key: k, ...STRAIN_FIELDS[k] })), strains: Object.keys(Shrimp.STRAINS).map((k) => ({ key: k, name: Shrimp.STRAINS[k].name, cfg: cfg[k], def: Shrimp.CFG_DEFAULT[k] })) });
  } catch (err) { console.error('admin sim-strains error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
router.put('/sim-strains', async (req, res) => {
  try {
    const body = req.body || {}, cur = await readStrainCfg(), next = JSON.parse(JSON.stringify(cur));
    const apply = (k, vals) => {
      if (!Shrimp.STRAINS[k]) return 'ไม่มีสายพันธุ์ ' + k;
      for (const f of Object.keys(vals || {})) { const F = STRAIN_FIELDS[f]; if (!F) return 'ไม่มีค่าตั้ง ' + f; const n = Number(vals[f]); if (!Number.isFinite(n) || n < F.min || n > F.max) return Shrimp.STRAINS[k].name + ' — ' + F.label + ': ค่าต้องอยู่ระหว่าง ' + F.min + ' ถึง ' + F.max; next[k][f] = Math.round(n * 10) / 10; }
      return null;
    };
    if (body.strain) { const e = apply(body.strain, body.values); if (e) return res.status(400).json({ error: e }); }
    if (body.pct) for (const k of Object.keys(body.pct)) { const e = apply(k, { feed: body.pct[k] }); if (e) return res.status(400).json({ error: e }); }   // รูปแบบเก่า (เฉพาะ feed)
    await query(`INSERT INTO app_settings (key, value) VALUES ('sim_strain_cfg', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [JSON.stringify(next)]);
    res.json({ ok: true, cfg: next });
  } catch (err) { console.error('admin sim-strains save error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
router.readStrainPct = readStrainPct; router.readStrainCfg = readStrainCfg;

// อัตราการจมน้ำของเม็ดอาหารแต่ละเบอร์ (หน้า /admin → จำลองเลี้ยงกุ้ง → อาหารเม็ด): เก็บเฉพาะค่าที่แอดมินตั้งทับ { เบอร์: { vt: ซม./วินาที หรือ null = ใช้สูตรแรงต้านน้ำของฟิสิกส์, float: true = เม็ดลอยน้ำ } } key 'sim_feed_sink'
// รายการเบอร์/ขนาด(มม.)/ชนิด ซ้ำกับ FEED_T ใน public/sim.js — แก้ที่หนึ่งต้องแก้ทั้งคู่
const FEED_SIZES = [['01', 0.6, 0], ['02', 0.9, 0], ['02s', 1.1, 0], ['03', 1.3, 0], ['03s', 1.5, 0], ['03p', 1.7, 1], ['04s', 1.9, 1], ['04', 2.1, 1], ['05', 2.4, 1]];
async function readFeedSink() {
  const r = await query("SELECT value FROM app_settings WHERE key = 'sim_feed_sink'"), saved = (r.rows[0] && r.rows[0].value) || {}, out = {};
  FEED_SIZES.forEach(([k]) => { const o = saved[k] || {}, v = Number(o.vt); out[k] = { vt: o.vt != null && Number.isFinite(v) && v >= 0.5 && v <= 40 ? v : null, float: !!o.float }; });
  return out;
}
router.get('/sim-feed-sink', async (req, res) => {
  try { const cfg = await readFeedSink(); res.json({ sizes: FEED_SIZES.map(([k, d, p]) => ({ key: k, d, pellet: !!p, cfg: cfg[k] })) }); }
  catch (err) { console.error('admin sim-feed-sink error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
router.put('/sim-feed-sink', async (req, res) => {
  try {
    const b = req.body || {}, cur = await readFeedSink(), k = b.size; if (!FEED_SIZES.some((x) => x[0] === k)) return res.status(400).json({ error: 'ไม่มีเบอร์ ' + k });
    const v = b.vt === null || b.vt === '' || b.vt === undefined ? null : Number(b.vt); if (v !== null && (!Number.isFinite(v) || v < 0.5 || v > 40)) return res.status(400).json({ error: 'ความเร็วจมต้องอยู่ระหว่าง 0.5 ถึง 40 ซม./วินาที (หรือเว้นว่างเพื่อใช้ค่าตามสูตร)' });
    cur[k] = { vt: v === null ? null : Math.round(v * 10) / 10, float: !!b.float };
    await query(`INSERT INTO app_settings (key, value) VALUES ('sim_feed_sink', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [JSON.stringify(cur)]);
    res.json({ ok: true, cfg: cur });
  } catch (err) { console.error('admin sim-feed-sink save error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
router.readFeedSink = readFeedSink;

// ราคาในเกมจำลอง: อาหารเม็ดตามโปรตีน (฿/กก.), ค่าไฟ (฿/หน่วย), ดีเซล (฿/ลิตร) — แอดมินปรับได้ หน้า /sim อ่านตอนเปิด (ค่าเริ่มต้นเดียวกับใน sim.js)
const SIM_PRICES = {
  feed45: { label: 'อาหารโปรตีน 45% (฿/กก.)', def: 52, min: 1, max: 500 }, feed42: { label: 'อาหารโปรตีน 42% (฿/กก.)', def: 48, min: 1, max: 500 },
  feed38: { label: 'อาหารโปรตีน 38% (฿/กก.)', def: 44, min: 1, max: 500 }, feed35: { label: 'อาหารโปรตีน 35% (฿/กก.)', def: 34, min: 1, max: 500 },
  feed32: { label: 'อาหารโปรตีน 32% (฿/กก.)', def: 30, min: 1, max: 500 },
  kwh: { label: 'ค่าไฟ (฿/หน่วย)', def: 4, min: 0.1, max: 50 }, diesel: { label: 'ค่าน้ำมันดีเซล (฿/ลิตร)', def: 40, min: 1, max: 200 },
};
async function readSimPrices() {
  const r = await query("SELECT value FROM app_settings WHERE key = 'sim_prices'");
  const saved = (r.rows[0] && r.rows[0].value) || {}, out = {};
  Object.keys(SIM_PRICES).forEach((k) => { const n = Number(saved[k]), d = SIM_PRICES[k]; out[k] = Number.isFinite(n) && n >= d.min && n <= d.max ? n : d.def; });
  return out;
}
router.get('/sim-prices', async (req, res) => {
  try { const v = await readSimPrices(); res.json({ prices: Object.keys(SIM_PRICES).map((k) => ({ key: k, label: SIM_PRICES[k].label, def: SIM_PRICES[k].def, min: SIM_PRICES[k].min, max: SIM_PRICES[k].max, value: v[k] })) }); }
  catch (err) { console.error('admin sim-prices error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
router.put('/sim-prices', async (req, res) => {
  try {
    const b = (req.body && req.body.prices) || {}, next = await readSimPrices();
    for (const k of Object.keys(b)) {
      const d = SIM_PRICES[k]; if (!d) return res.status(400).json({ error: 'ไม่มีรายการ ' + k });
      const n = Number(b[k]); if (!Number.isFinite(n) || n < d.min || n > d.max) return res.status(400).json({ error: d.label + ': ค่าต้องอยู่ระหว่าง ' + d.min + ' ถึง ' + d.max });
      next[k] = Math.round(n * 100) / 100;
    }
    await query(`INSERT INTO app_settings (key, value) VALUES ('sim_prices', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [JSON.stringify(next)]);
    res.json({ ok: true, prices: next });
  } catch (err) { console.error('admin sim-prices save error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
router.readSimPrices = readSimPrices;

// เปิด/ปิดโมดูลของแบบจำลองน้ำ (2026-12-07): ค่าเริ่มต้น "เปิดทุกตัว" • ปิดได้เฉพาะโมดูลที่ optional (core ปิดไม่ได้) • เกมอ่านตอนเปิดหน้า/เริ่มเกม (/api/sim/modules)
const optionalModules = () => Bio.MODULES.filter((m) => m.optional);
async function readSimModules() {
  const r = await query("SELECT value FROM app_settings WHERE key = 'sim_modules'"), saved = (r.rows[0] && r.rows[0].value) || {}, out = {};
  optionalModules().forEach((m) => { out[m.id] = saved[m.id] !== false; });
  return out;
}
// ---- ติชม/เสนอแนะจากผู้เล่นเกม (การ์ดที่ 5 ในหลังบ้าน) ----
router.get('/game-feedback', async (req, res) => {
  try {
    await gameRouter.ensureTable();
    const only = req.query.status === 'new' ? "WHERE f.status = 'new'" : '';
    const r = await query(`SELECT f.id, f.kind, f.message, f.status, f.created_at, p.name, p.picture_url, p.display_name, p.profile_status, p.profile_province, p.profile_exp
      FROM game_feedback f LEFT JOIN game_players p ON p.id = f.player_id ${only} ORDER BY f.created_at DESC LIMIT 200`);
    const cnt = (await query("SELECT count(*) FILTER (WHERE status = 'new')::int AS n, count(*)::int AS total FROM game_feedback")).rows[0] || {};
    res.json({ newCount: cnt.n || 0, total: cnt.total || 0, items: r.rows.map((x) => ({ id: x.id, kind: gameRouter.FEEDBACK_KIND[x.kind] || x.kind, kindKey: x.kind, message: x.message, status: x.status, createdAt: x.created_at,
      player: { name: x.display_name || x.name || 'ผู้เล่น', picture: require('../line').safePictureUrl(x.picture_url), status: gameRouter.PROFILE_STATUS[x.profile_status] || '', province: x.profile_province || '', exp: gameRouter.PROFILE_EXP[x.profile_exp] || '' } })) });
  } catch (err) { console.error('admin game-feedback error:', err); res.status(500).json({ error: 'อ่านข้อมูลติชม/เสนอแนะไม่สำเร็จ' }); }
});
router.patch('/game-feedback/:id', async (req, res) => {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) return res.status(404).json({ error: 'ไม่พบรายการ' });
    const st = req.body && req.body.status; if (st !== 'new' && st !== 'read') return res.status(400).json({ error: 'สถานะไม่ถูกต้อง' });
    await gameRouter.ensureTable(); const r = await query('UPDATE game_feedback SET status = $2 WHERE id = $1 RETURNING id', [req.params.id, st]);
    if (!r.rows[0]) return res.status(404).json({ error: 'ไม่พบรายการ' }); res.json({ ok: true });
  } catch (err) { console.error('admin game-feedback patch error:', err); res.status(500).json({ error: 'แก้ไขไม่สำเร็จ' }); }
});
router.delete('/game-feedback/:id', async (req, res) => {
  try { if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) return res.status(404).json({ error: 'ไม่พบรายการ' }); await gameRouter.ensureTable(); await query('DELETE FROM game_feedback WHERE id = $1', [req.params.id]); res.json({ ok: true }); }
  catch (err) { console.error('admin game-feedback delete error:', err); res.status(500).json({ error: 'ลบไม่สำเร็จ' }); }
});

// ---- สปอนเซอร์หน้าเปิดเกม (โลโก้): อัปโหลด / เปิด-ปิด / เรียงลำดับ / ลบ ----
const SPONSOR_IMG_MAX = 900 * 1024;   // ขนาดไฟล์ภาพสูงสุด (หน้าเว็บย่อเหลือ ≤750×300 อยู่แล้ว)
const sponsorRow = (x) => ({ id: x.id, name: x.name, link: x.link_url, enabled: x.enabled, order: x.sort_order, sec: x.duration_sec, img: '/api/admin/game-sponsors/' + x.id + '/img?v=' + x.v });
const cleanSec = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 30 ? n : null; };   // วินาทีที่โชว์ต่อเจ้า 1–30
const cleanLink = (v) => { const t = String(v || '').trim().slice(0, 300); return t === '' || /^https:\/\/[^\s]+$/.test(t) ? t : null; };
// แก้สปอนเซอร์ที่หลังบ้านแล้ว ล้างแคช 20 วินาทีของรายชื่อฝั่งเกมทันที (2026-12-09)
router.use('/game-sponsors', (req, res, next) => { if (req.method !== 'GET') res.on('finish', () => { try { require('./game').clearSponsorCache(); } catch (e) { /* ข้าม */ } }); next(); });
router.get('/game-sponsors', async (req, res) => {
  try {
    await gameRouter.ensureSponsorTable();
    const r = await query('SELECT id, name, link_url, enabled, sort_order, duration_sec, extract(epoch FROM updated_at)::bigint AS v FROM game_sponsors ORDER BY sort_order, created_at');
    res.json({ max: gameRouter.SPONSOR_MAX, splashSec: gameRouter.SPLASH_SEC, sponsors: r.rows.map(sponsorRow) });
  } catch (err) { console.error('admin game-sponsors error:', err); res.status(500).json({ error: 'อ่านรายการสปอนเซอร์ไม่สำเร็จ' }); }
});
router.get('/game-sponsors/:id/img', async (req, res) => {   // ดูรูปในหลังบ้านแม้ยังปิดอยู่
  try {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) return res.status(404).end();
    const r = await query('SELECT mime, data FROM game_sponsors WHERE id = $1', [req.params.id]);
    if (!r.rows[0]) return res.status(404).end();
    res.set({ 'Content-Type': r.rows[0].mime, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' }); res.end(r.rows[0].data);
  } catch (err) { res.status(500).end(); }
});
router.post('/game-sponsors', async (req, res) => {
  try {
    const { name, link, mimeType, data } = req.body || {}; const sec = req.body && req.body.sec === undefined ? 6 : cleanSec(req.body.sec); if (sec === null) return res.status(400).json({ error: 'เวลาแสดงต้องเป็นเลข 1–30 วินาที' });
    if (!/^image\/(png|jpeg|webp)$/.test(String(mimeType))) return res.status(400).json({ error: 'ต้องเป็นรูป PNG, JPG หรือ WEBP' });
    if (typeof data !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(data)) return res.status(400).json({ error: 'ไฟล์รูปไม่ถูกต้อง' });
    const buf = Buffer.from(data, 'base64'); if (!buf.length || buf.length > SPONSOR_IMG_MAX) return res.status(400).json({ error: 'ไฟล์ใหญ่เกินไป (ไม่เกิน ~900 KB)' });
    const okMagic = (mimeType === 'image/png' && buf[0] === 0x89 && buf[1] === 0x50) || (mimeType === 'image/jpeg' && buf[0] === 0xff && buf[1] === 0xd8) || (mimeType === 'image/webp' && buf.slice(0, 4).toString() === 'RIFF');
    if (!okMagic) return res.status(400).json({ error: 'ไฟล์ไม่ตรงกับชนิดรูปที่ระบุ' });
    const lk = cleanLink(link); if (lk === null) return res.status(400).json({ error: 'ลิงก์ต้องขึ้นต้นด้วย https://' });
    await gameRouter.ensureSponsorTable();
    const n = await query('SELECT count(*)::int AS c, coalesce(max(sort_order), 0) AS m FROM game_sponsors'); if (n.rows[0].c >= 30) return res.status(400).json({ error: 'มีสปอนเซอร์ในคลังเกิน 30 รายการ ลบอันที่ไม่ใช้ก่อน' });
    const r = await query("INSERT INTO game_sponsors (name, link_url, mime, data, enabled, sort_order, duration_sec) VALUES ($1, $2, $3, $4, false, $5, $6) RETURNING id", [String(name || '').trim().slice(0, 80), lk, mimeType, buf, n.rows[0].m + 1, sec]);
    res.json({ ok: true, id: r.rows[0].id });   // อัปโหลดแล้วยัง "ปิด" อยู่ — ต้องกดเปิดเอง
  } catch (err) { console.error('admin game-sponsors add error:', err); res.status(500).json({ error: 'บันทึกสปอนเซอร์ไม่สำเร็จ' }); }
});
router.patch('/game-sponsors/:id', async (req, res) => {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) return res.status(404).json({ error: 'ไม่พบรายการ' });
    await gameRouter.ensureSponsorTable();
    const b = req.body || {}, sets = [], vals = [];
    if (typeof b.name === 'string') { vals.push(b.name.trim().slice(0, 80)); sets.push('name = $' + vals.length); }
    if (typeof b.link === 'string') { const lk = cleanLink(b.link); if (lk === null) return res.status(400).json({ error: 'ลิงก์ต้องขึ้นต้นด้วย https://' }); vals.push(lk); sets.push('link_url = $' + vals.length); }
    if (typeof b.enabled === 'boolean') {
      if (b.enabled) { const c = await query('SELECT count(*)::int AS c FROM game_sponsors WHERE enabled AND id <> $1', [req.params.id]); if (c.rows[0].c >= gameRouter.SPONSOR_MAX) return res.status(400).json({ error: 'เปิดได้พร้อมกันสูงสุด ' + gameRouter.SPONSOR_MAX + ' เจ้า — ปิดเจ้าอื่นก่อน' }); }
      vals.push(b.enabled); sets.push('enabled = $' + vals.length);
    }
    if (b.sec !== undefined) { const sc = cleanSec(b.sec); if (sc === null) return res.status(400).json({ error: 'เวลาแสดงต้องเป็นเลข 1–30 วินาที' }); vals.push(sc); sets.push('duration_sec = $' + vals.length); }
    if (Number.isInteger(b.order)) { vals.push(b.order); sets.push('sort_order = $' + vals.length); }
    if (!sets.length) return res.status(400).json({ error: 'ไม่มีข้อมูลให้แก้' });
    vals.push(req.params.id); const r = await query('UPDATE game_sponsors SET ' + sets.join(', ') + ', updated_at = now() WHERE id = $' + vals.length + ' RETURNING id', vals);
    if (!r.rows[0]) return res.status(404).json({ error: 'ไม่พบรายการ' }); res.json({ ok: true });
  } catch (err) { console.error('admin game-sponsors patch error:', err); res.status(500).json({ error: 'แก้ไขไม่สำเร็จ' }); }
});
router.delete('/game-sponsors/:id', async (req, res) => {
  try { if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) return res.status(404).json({ error: 'ไม่พบรายการ' }); await gameRouter.ensureSponsorTable(); await query('DELETE FROM game_sponsors WHERE id = $1', [req.params.id]); res.json({ ok: true }); }
  catch (err) { console.error('admin game-sponsors delete error:', err); res.status(500).json({ error: 'ลบไม่สำเร็จ' }); }
});

router.get('/sim-modules', async (req, res) => {
  try { const v = await readSimModules(); res.json({ modules: Bio.MODULES.map((m) => ({ id: m.id, name: m.name, optional: !!m.optional, enabled: !m.optional || v[m.id] })) }); }
  catch (err) { console.error('admin sim-modules error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
router.put('/sim-modules', async (req, res) => {
  try {
    const b = (req.body && req.body.modules) || {}, next = await readSimModules(), ok = new Set(optionalModules().map((m) => m.id));
    for (const k of Object.keys(b)) { if (!ok.has(k)) return res.status(400).json({ error: k === 'core' ? 'โมดูล core ปิดไม่ได้ (เป็นตัวเชื่อมทุกโมดูล)' : 'ไม่มีโมดูล ' + k }); if (typeof b[k] !== 'boolean') return res.status(400).json({ error: 'ค่าของ ' + k + ' ต้องเป็น เปิด/ปิด' }); next[k] = b[k]; }
    await query("INSERT INTO app_settings (key, value) VALUES ('sim_modules', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [JSON.stringify(next)]);
    res.json({ ok: true, modules: next });
  } catch (err) { console.error('admin sim-modules save error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
// สวิตช์ข้ามหน้าโหลด (หน้าเปิดเกม) — เจ้าของสั่ง 2026-12-10: เปิด = หน้าโหลดไม่รอตัวจับเวลา ไปหน้าปุ่ม "เริ่มเกม/เล่นต่อ" ทันทีที่หน้าเว็บโหลดเสร็จ
const plw = (x, d) => (x == null || !Number.isFinite(Number(x)) ? d : Math.max(0.005, Math.min(5, Number(x))));   // น้ำหนักเริ่มต้นลูกกุ้ง PL แต่ละขนาด (กรัม) — ตั้งที่หลังบ้าน
async function readSimFlags() { const r = await query("SELECT value FROM app_settings WHERE key = 'sim_flags'"), v = (r.rows[0] && r.rows[0].value) || {}; return { skipSplash: v.skipSplash === true, truckZoomFree: v.truckZoomFree === true, guideBlink: v.guideBlink !== false, btnSound: v.btnSound !== false, alertSound: v.alertSound !== false, nightSound: v.nightSound !== false, lightning: v.lightning !== false, actFeed: v.actFeed !== false, actSticker: v.actSticker !== false, coach: v.coach === true, english: v.english === true, welcomeSound: v.welcomeSound === true, rxPublic: v.rxPublic === true, studentBadge: v.studentBadge === true, ttsVoice: ['Leda', 'Aoede', 'Zephyr', 'Kore'].includes(v.ttsVoice) ? v.ttsVoice : 'Leda', ttsBudget: v.ttsBudget != null && Number.isFinite(Number(v.ttsBudget)) ? Math.max(0, Number(v.ttsBudget)) : 50, playerDM: v.playerDM === true, ...Object.fromEntries(['volMusic', 'volClick', 'volAlarm', 'volBell', 'volCricket', 'volFrog', 'volDog', 'volRain', 'volThunder', 'volWelcome', 'volDay', 'volSongNight', 'volEvening', 'volThief', 'volSiren', 'volTts'].map((k) => [k, v[k] != null && Number.isFinite(Number(v[k])) ? Math.max(0, Math.min(200, Math.round(Number(v[k])))) : 100])), showZoom: v.showZoom === true, showAutoBtn: v.showAutoBtn === true, showCycleBtn: v.showCycleBtn === true, showPumpAngle: v.showPumpAngle === true, phyAge: v.phyAge !== false, forceUpdate: v.forceUpdate === true, harvestMode: v.harvestMode === true, thiefMode: v.thiefMode === true, driveMode: v.driveMode === true, plankScum: v.plankScum === true, rainMode: v.rainMode === true, rainStart: Number.isFinite(Number(v.rainStart)) && v.rainStart !== null ? Math.max(0, Math.min(24, Number(v.rainStart))) : 14, rainEnd: Number.isFinite(Number(v.rainEnd)) && v.rainEnd !== null ? Math.max(0, Math.min(24, Number(v.rainEnd))) : 16, alkNitPct: Number.isFinite(Number(v.alkNitPct)) && v.alkNitPct !== null && v.alkNitPct !== undefined ? Math.max(0, Math.min(200, Number(v.alkNitPct))) : 100, alkPhyPct: Number.isFinite(Number(v.alkPhyPct)) && v.alkPhyPct !== null && v.alkPhyPct !== undefined ? Math.max(0, Math.min(200, Number(v.alkPhyPct))) : 100, alkShrPct: Number.isFinite(Number(v.alkShrPct)) && v.alkShrPct !== null && v.alkShrPct !== undefined ? Math.max(0, Math.min(200, Number(v.alkShrPct))) : 100, rainLevel: [1, 2, 3, 4].includes(Number(v.rainLevel)) ? Number(v.rainLevel) : 2, rainMm: Number.isFinite(Number(v.rainMm)) && v.rainMm !== null ? Math.max(0, Math.min(500, Number(v.rainMm))) : 30, cormorantCount: v.cormorantCount == null || !Number.isFinite(Number(v.cormorantCount)) ? 4 : Math.max(0, Math.min(8, Math.round(Number(v.cormorantCount)))), cormorantUntil: v.cormorantUntil == null || !Number.isFinite(Number(v.cormorantUntil)) ? 15 : Math.max(6, Math.min(19, Number(v.cormorantUntil))), cormorantEat: v.cormorantEat !== false, gullCount: v.gullCount == null || !Number.isFinite(Number(v.gullCount)) ? 4 : Math.max(0, Math.min(20, Math.round(Number(v.gullCount)))), phyDropPct: v.phyDropPct != null && Number.isFinite(Number(v.phyDropPct)) ? Number(v.phyDropPct) : 100, phyReactPct: v.phyReactPct != null && Number.isFinite(Number(v.phyReactPct)) ? Number(v.phyReactPct) : 100, gullTempMin: Number.isFinite(Number(v.gullTempMin)) && v.gullTempMin !== null ? Number(v.gullTempMin) : 24, gullTempMax: Number.isFinite(Number(v.gullTempMax)) && v.gullTempMax !== null ? Number(v.gullTempMax) : 34, swallowCount: v.swallowCount == null || !Number.isFinite(Number(v.swallowCount)) ? 8 : Math.max(0, Math.min(30, Math.round(Number(v.swallowCount)))), plW8: plw(v.plW8, 0.05), plW12: plw(v.plW12, 0.15), plW18: plw(v.plW18, 0.3), plWBig: plw(v.plWBig, 0.5), plWSuper: plw(v.plWSuper, 1.2) }; }   // showZoom = แถบซูมในฉาก 3 มิติ (ปิดไว้ก่อน) • showAutoBtn = ปุ่ม 🕒 แมนนวล/ออโต้ เครื่องหว่านอาหาร (ปิดไว้ก่อน; เปิดแล้วยังต้องมีเครื่องหว่านอาหารในบ่อถึงจะโชว์)   // guideBlink = โหมดแนะนำการเล่น (กรอบปุ่มกระพริบ) เริ่มต้น เปิด
// จำกัดจำนวนผู้เล่นเกมช่วงทดสอบ (ต่อ 214): cap = จำนวนสูงสุดของบัญชีผู้เล่น (ว่าง = ไม่จำกัด) , msg = ข้อความที่ผู้เล่นใหม่เห็นเมื่อเต็ม
router.get('/game-cap', async (req, res) => {
  try {
    const c = await gameRouter.readCap(), n = await query('SELECT count(*)::int AS n FROM game_players');
    const used = c.cap ? await gameRouter.countNew(c.since) : 0;
    res.json({ cap: c.cap, msg: c.msg, total: (n.rows[0] && n.rows[0].n) || 0, used, remaining: c.cap ? Math.max(0, c.cap - used) : null, since: c.since });
  } catch (err) {
    console.error('admin game-cap error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' });
  }
});
router.put('/game-cap', async (req, res) => {
  try {
    const b = req.body || {};
    let cap = null;
    if (b.cap !== null && b.cap !== undefined && b.cap !== '') {
      cap = Math.floor(Number(b.cap));
      if (!Number.isFinite(cap) || cap < 1 || cap > 100000) return res.status(400).json({ error: 'จำนวนต้องเป็นเลข 1 ขึ้นไป (เว้นว่าง = ไม่จำกัด)' });
    }
    const msg = String(b.msg || '').trim().slice(0, 300), prev = await gameRouter.readCap();
    // จำนวนที่ตั้ง = "ผู้เล่นใหม่" ที่รับได้ (ไม่นับผู้เล่นที่มีอยู่แล้ว): เริ่มนับจากเวลาที่เปิดจำกัดครั้งแรก ; แก้ตัวเลข/ข้อความระหว่างทางไม่รีเซ็ตการนับ ; ลบตัวเลข (ไม่จำกัด) แล้วตั้งใหม่ = เริ่มนับใหม่
    let sinceIn = null;
    if (b.since) {
      sinceIn = new Date(b.since);
      if (Number.isNaN(sinceIn.getTime()) || sinceIn.getTime() > Date.now() + 60000) return res.status(400).json({ error: 'เวลาเริ่มนับต้องเป็นเวลาที่ผ่านมาแล้ว (ไม่ใช่อนาคต)' });
    }
    const since = cap ? (sinceIn ? sinceIn.toISOString() : (prev.cap && prev.since ? prev.since : new Date().toISOString())) : null;
    await query("INSERT INTO app_settings (key, value) VALUES ('game_player_cap', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [JSON.stringify({ cap, since, msg })]);
    res.json({ ok: true });
  } catch (err) {
    console.error('admin game-cap save error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' });
  }
});
router.get('/sim-flags', async (req, res) => { try { res.json(await readSimFlags()); } catch (err) { console.error('admin sim-flags error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); } });
/* เครดิตในเกม: ตั้งค่ากติกา + สวิตช์รวม (ปิดเป็นค่าเริ่มต้น) */
router.get('/game-credits', async (req, res) => { try { const r = await query("SELECT value FROM app_settings WHERE key = 'game_credits'"); res.json(require('../gameCredits').merge(r.rows[0] && r.rows[0].value)); } catch (err) { console.error('admin game-credits error:', err.message); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); } });
router.put('/game-credits', async (req, res) => {
  try { const gc = require('../gameCredits'), old = await query("SELECT value FROM app_settings WHERE key = 'game_credits'"), v = gc.toStore(req.body, old.rows[0] && old.rows[0].value);
    await query("INSERT INTO app_settings (key, value) VALUES ('game_credits', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [JSON.stringify(v)]); gc.forget(); res.json(gc.merge(v)); }
  catch (err) { console.error('admin game-credits save error:', err.message); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
router.get('/game-credit-players', async (req, res) => { try { res.json((await query("SELECT id, name FROM game_players WHERE status = 'active' ORDER BY lower(name) LIMIT 1000")).rows); } catch (err) { console.error('admin credit-players error:', err.message); res.json([]); } });   /* รายชื่อให้เลือกผู้ทดลองเครดิต */
router.get('/game-credit-pool', async (req, res) => { try { res.json(await require('../gameCredits').poolAdmin()); } catch (err) { console.error('admin credit-pool error:', err.message); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); } });
router.post('/game-credit-pool', async (req, res) => {
  try { const gc = require('../gameCredits'), b = req.body || {}; if (!await gc.topUp(b.amount, b.note)) return res.status(400).json({ error: 'จำนวนเครดิตไม่ถูกต้อง' }); res.json(await gc.poolAdmin()); }
  catch (err) { console.error('admin credit-pool save error:', err.message); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
/* ข้อความในแถบกิจกรรมของเกม (แสดงตอนแถบว่าง) : สูงสุด 10 ข้อความ ข้อความละ 100 ตัวอักษร */
router.get('/ticker-notes', async (req, res) => { try { const r = await query("SELECT value FROM app_settings WHERE key = 'ticker_notes'"), v = r.rows[0] && r.rows[0].value; res.json({ notes: Array.isArray(v) ? v : [] }); } catch (err) { console.error('admin ticker-notes error:', err.message); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); } });
router.put('/ticker-notes', async (req, res) => {
  try { const list = req.body && req.body.notes; if (!Array.isArray(list)) return res.status(400).json({ error: 'ค่าไม่ถูกต้อง' });
    const notes = list.map((x) => String(x).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 100)).filter(Boolean).slice(0, 10);
    await query("INSERT INTO app_settings (key, value) VALUES ('ticker_notes', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [JSON.stringify(notes)]); res.json({ ok: true, notes }); }
  catch (err) { console.error('admin ticker-notes save error:', err.message); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
/* รายชื่อผู้เล่นที่ได้ยินเพลงต้อนรับก่อนเปิดให้ทุกคน (ชื่อในเกมหรือรหัสผู้เล่น) */
router.get('/welcome-testers', async (req, res) => { try { const r = await query("SELECT value FROM app_settings WHERE key = 'welcome_testers'"), v = r.rows[0] && r.rows[0].value; res.json({ names: Array.isArray(v) ? v : [] }); } catch (err) { console.error('admin welcome-testers error:', err.message); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); } });
router.put('/welcome-testers', async (req, res) => {
  try { const list = req.body && req.body.names; if (!Array.isArray(list)) return res.status(400).json({ error: 'ค่าไม่ถูกต้อง' });
    const names = list.map((x) => String(x).trim().slice(0, 100)).filter(Boolean).slice(0, 30);
    await query("INSERT INTO app_settings (key, value) VALUES ('welcome_testers', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [JSON.stringify(names)]); res.json({ ok: true, names }); }
  catch (err) { console.error('admin welcome-testers save error:', err.message); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
router.put('/sim-flags', async (req, res) => {
  try { const b = req.body || {}, upd = {}; ['skipSplash', 'truckZoomFree', 'btnSound', 'alertSound', 'nightSound', 'lightning', 'actFeed', 'actSticker', 'coach', 'english', 'welcomeSound', 'rxPublic', 'studentBadge', 'playerDM', 'guideBlink', 'showZoom', 'showAutoBtn', 'showCycleBtn', 'showPumpAngle', 'forceUpdate', 'harvestMode', 'thiefMode', 'driveMode', 'cormorantEat', 'plankScum', 'rainMode', 'phyAge'].forEach((k) => { if (k in b) { if (typeof b[k] !== 'boolean') upd.bad = true; else upd[k] = b[k]; } }); for (const k of ['alkNitPct', 'alkPhyPct', 'alkShrPct']) if (k in b) { const n = Number(b[k]); if (b[k] === null || b[k] === '' || !Number.isFinite(n) || n < 0 || n > 200) upd.bad = true; else upd[k] = n; } for (const k of ['gullTempMin', 'gullTempMax']) if (k in b) { const n = Number(b[k]); if (b[k] === null || b[k] === '' || !Number.isFinite(n) || n < 0 || n > 50) upd.bad = true; else upd[k] = n; } if ('cormorantCount' in b) { const n = Number(b.cormorantCount); if (!Number.isFinite(n) || n < 0 || n > 8) upd.bad = true; else upd.cormorantCount = Math.round(n); } if ('cormorantUntil' in b) { const n = Number(b.cormorantUntil); if (b.cormorantUntil === null || b.cormorantUntil === '' || !Number.isFinite(n) || n < 6 || n > 19) upd.bad = true; else upd.cormorantUntil = n; } if ('gullCount' in b) { const n = Number(b.gullCount); if (!Number.isFinite(n) || n < 0 || n > 20) upd.bad = true; else upd.gullCount = Math.round(n); } for (const k of ['plW8', 'plW12', 'plW18', 'plWBig', 'plWSuper']) if (k in b) { const n = Number(b[k]); if (b[k] === null || b[k] === '' || !Number.isFinite(n) || n < 0.005 || n > 5) upd.bad = true; else upd[k] = n; } for (const k of ['rainStart', 'rainEnd']) if (k in b) { const n = Number(b[k]); if (b[k] === null || b[k] === '' || !Number.isFinite(n) || n < 0 || n > 24) upd.bad = true; else upd[k] = n; } if ('rainLevel' in b) { const n = Number(b.rainLevel); if (![1, 2, 3, 4].includes(n)) upd.bad = true; else upd.rainLevel = n; } if ('rainMm' in b) { const n = Number(b.rainMm); if (b.rainMm === null || b.rainMm === '' || !Number.isFinite(n) || n < 0 || n > 500) upd.bad = true; else upd.rainMm = n; } if ('swallowCount' in b) { const n = Number(b.swallowCount); if (!Number.isFinite(n) || n < 0 || n > 30) upd.bad = true; else upd.swallowCount = Math.round(n); } for (const k of ['volMusic', 'volClick', 'volAlarm', 'volBell', 'volCricket', 'volFrog', 'volDog', 'volRain', 'volThunder', 'volWelcome', 'volDay', 'volSongNight', 'volEvening', 'volThief', 'volSiren', 'volTts']) if (k in b) { const n = Number(b[k]); if (b[k] === null || b[k] === '' || !Number.isFinite(n) || n < 0 || n > 200) upd.bad = true; else upd[k] = Math.round(n); } if ('ttsVoice' in b) { if (['Leda', 'Aoede', 'Zephyr', 'Kore'].includes(b.ttsVoice)) upd.ttsVoice = b.ttsVoice; else upd.bad = true; } if ('ttsBudget' in b) { const n = Number(b.ttsBudget); if (b.ttsBudget === null || b.ttsBudget === '' || !Number.isFinite(n) || n < 0 || n > 5000) upd.bad = true; else upd.ttsBudget = Math.round(n); } if ('phyReactPct' in b) { const n = Number(b.phyReactPct); if (b.phyReactPct === null || b.phyReactPct === '' || !Number.isFinite(n) || n < 0 || n > 500) upd.bad = true; else upd.phyReactPct = Math.round(n); } if ('phyDropPct' in b) { const n = Number(b.phyDropPct); if (b.phyDropPct === null || b.phyDropPct === '' || !Number.isFinite(n) || n < 0 || n > 500) upd.bad = true; else upd.phyDropPct = Math.round(n); } if (upd.bad || !Object.keys(upd).length) return res.status(400).json({ error: 'ค่าไม่ถูกต้อง' }); const next = Object.assign(await readSimFlags(), upd);
    await query("INSERT INTO app_settings (key, value) VALUES ('sim_flags', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [JSON.stringify(next)]); res.json({ ok: true, flags: next }); }
  catch (err) { console.error('admin sim-flags save error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
router.readSimFlags = readSimFlags;
// ไอเท็มสิ้นเปลืองในเกม (กระสุน/ระเบิดไล่นก) — ราคาต่อชิ้นตั้งที่หลังบ้านเมนู 9 ; ค่าเริ่มต้น 0 = ใช้ฟรี (เจ้าของสั่ง 2026-12-13: ตอนนี้ฟรี ภายหลังต้องซื้อ) — เก็บใน app_settings 'sim_items'
const SIM_ITEMS = [
  { key: 'bird_ammo', name: 'กระสุนไล่นก', unit: 'นัด', icon: '🔫', note: 'หักทุกครั้งที่ยิงปืนไล่นก (โหมดกล้องเล็ง)' },
  { key: 'bird_bomb', name: 'ระเบิดไล่นก', unit: 'ลูก', icon: '💥', note: 'หักทุกครั้งที่วางระเบิดไล่นก' },
];
async function readSimItems() {
  const r = await query("SELECT value FROM app_settings WHERE key = 'sim_items'"), saved = (r.rows[0] && r.rows[0].value) || {}, out = {};
  SIM_ITEMS.forEach((s) => { const n = Number(saved[s.key]); out[s.key] = Number.isFinite(n) && n >= 0 && n <= SUPPLY_MAX ? n : 0; });
  return out;
}
router.get('/sim-items', async (req, res) => {
  try { const v = await readSimItems(); res.json({ items: SIM_ITEMS.map((s) => Object.assign({}, s, { price: v[s.key] })) }); }
  catch (err) { console.error('admin sim-items error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
router.put('/sim-items', async (req, res) => {
  try {
    const b = (req.body && req.body.prices) || {}, next = await readSimItems();
    for (const s of SIM_ITEMS) if (s.key in b) { const n = Number(b[s.key]); if (b[s.key] === null || b[s.key] === '' || !Number.isFinite(n) || n < 0 || n > SUPPLY_MAX) return res.status(400).json({ error: s.name + ': ราคาต้องอยู่ระหว่าง 0 ถึง ' + SUPPLY_MAX + ' บาท' }); next[s.key] = n; }
    await query("INSERT INTO app_settings (key, value) VALUES ('sim_items', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [JSON.stringify(next)]);
    res.json({ ok: true, prices: next });
  } catch (err) { console.error('admin sim-items save error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
router.readSimItems = readSimItems;

// ราคากลางกุ้งตามไซส์ (ตัว/กก. → บาท/กก.) เจ้าของสั่ง 2027-01-02 ; แถวที่เว้นว่าง = ไม่ใช้ ; ว่างทั้งตาราง = ผู้เล่นกรอกเองแบบเดิม
const SHRIMP_SIZES = [20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 120, 150, 200];
async function readShrimpPrice() {
  const r = await query("SELECT value FROM app_settings WHERE key = 'shrimp_price'"), saved = (r.rows[0] && r.rows[0].value) || {}, out = {};
  SHRIMP_SIZES.forEach((c) => { const n = Number(saved[c]); if (Number.isFinite(n) && n > 0 && n <= 10000) out[c] = n; });
  return out;
}
/* ไซส์ใหญ่กว่าแถวแรกที่กรอก : บวกเพิ่มกี่ % ต่อทุก 1 ตัว/กก. ที่น้อยลง (เจ้าของสั่ง 2027-01-02) */
async function readShrimpUp() { const r = await query("SELECT value FROM app_settings WHERE key = 'shrimp_price'"), n = Number(r.rows[0] && r.rows[0].value && r.rows[0].value.up); return Number.isFinite(n) && n > 0 && n <= 20 ? n : 0; }
router.readShrimpUp = readShrimpUp;
router.get('/shrimp-price', async (req, res) => {
  try { res.json({ sizes: SHRIMP_SIZES, prices: await readShrimpPrice(), up: await readShrimpUp() }); }
  catch (err) { console.error('admin shrimp-price error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
router.put('/shrimp-price', async (req, res) => {
  try {
    const b = (req.body && req.body.prices) || {}, next = {};
    for (const c of SHRIMP_SIZES) { const v = b[c]; if (v === undefined || v === null || v === '') continue; const n = Number(v); if (!Number.isFinite(n) || n <= 0 || n > 10000) return res.status(400).json({ error: 'ไซส์ ' + c + ': ราคาต้องมากกว่า 0 และไม่เกิน 10,000' }); next[c] = Math.round(n * 100) / 100; }
    const up = Number((req.body && req.body.up) || 0); if (!Number.isFinite(up) || up < 0 || up > 20) return res.status(400).json({ error: '% ที่บวกเพิ่มต้องอยู่ระหว่าง 0 ถึง 20' });
    await query("INSERT INTO app_settings (key, value) VALUES ('shrimp_price', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [JSON.stringify(Object.assign({}, next, { up }))]);
    res.json({ ok: true, prices: next, up });
  } catch (err) { console.error('admin shrimp-price save error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
router.readShrimpPrice = readShrimpPrice;
router.readSimModules = readSimModules;

// แดชบอร์ดผู้เล่นเกม (OA เกม): นับเฉพาะคนที่ "ล็อกอินด้วย LINE" ผ่านเกม — ผู้เล่นทดลองที่ไม่ล็อกอิน/ผู้ใช้เลขาที่เข้าเล่นเกมไม่นับ (เวลาไทย)
// ประสิทธิภาพเกม: เวลาตอบเซิร์ฟเวอร์/CPU/หน่วยความจำ + รายงานจากเครื่องผู้เล่น (หน้า "8. ประสิทธิภาพเกม")
router.get('/client-errors', async (req, res) => { try { res.json({ errors: await require('../clientErrors').list() }); } catch (err) { console.error('admin client-errors:', err.message); res.status(500).json({ error: 'อ่านรายการปัญหาไม่สำเร็จ' }); } });
router.get('/perf', async (req, res) => { try { res.json(await require('../perfStats').adminSummary(req.query.full === '1')); } catch (err) { console.error('admin perf error:', err); res.status(500).json({ error: 'อ่านข้อมูลประสิทธิภาพไม่สำเร็จ' }); } });
// สถิติการเลือกชนิดกุ้ง/สายพันธุ์ + ออนไลน์พร้อมกันสูงสุดต่อวัน (หน้า "6. สถิติการเล่น")
/* ตั้งค่ามิสชั่น (อ่าน/บันทึกทั้งชุด) */
router.get('/game-missions', async (req, res) => { try { const m = require('../missions'), r = await query("SELECT value FROM app_settings WHERE key = 'game_missions'"); res.json({ cfg: m.clean(r.rows[0] && r.rows[0].value), options: m.options() }); } catch (err) { console.error('admin missions:', err.message); res.status(500).json({ error: 'อ่านมิสชั่นไม่สำเร็จ' }); } });
router.put('/game-missions', async (req, res) => { try { if (!req.body || !Array.isArray(req.body.list)) return res.status(400).json({ error: 'ข้อมูลไม่ถูกต้อง' }); const cfg = require('../missions').clean(req.body); await query("INSERT INTO app_settings (key, value) VALUES ('game_missions', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [JSON.stringify(cfg)]); res.json({ cfg }); } catch (err) { console.error('admin missions save:', err.message); res.status(500).json({ error: 'บันทึกมิสชั่นไม่สำเร็จ' }); } });
router.get('/game-ranking', async (req, res) => { try { res.json({ ...(await gameRouter.rankTop(10)), fails: await gameRouter.failTop(10).catch((e) => { console.error('admin mission fails:', e.message); return null; }) }); } catch (err) { console.error('admin game-ranking error:', err.message); res.status(500).json({ error: 'อ่านอันดับไม่สำเร็จ' }); } });
router.get('/game-survey', async (req, res) => { try { res.json({ ...(await gameRouter.surveySummary()), on: await gameRouter.surveyOn() }); } catch (err) { console.error('admin game-survey error:', err.message); res.status(500).json({ error: 'อ่านแบบสอบถามไม่สำเร็จ' }); } });
router.put('/game-survey', async (req, res) => { try { await gameRouter.setSurveyOn(!!(req.body && req.body.on)); res.json({ ok: true }); } catch (err) { console.error('admin game-survey save error:', err.message); res.status(500).json({ error: 'บันทึกไม่สำเร็จ' }); } });
router.get('/game-stats', async (req, res) => {
  try {
    await gameRouter.ensureStats(); const TD = "(now() AT TIME ZONE 'Asia/Bangkok')::date";
    const sp = (await query(`SELECT species, count(*)::int AS plays, count(DISTINCT player_id)::int AS players,
      count(*) FILTER (WHERE created_at >= now() - interval '7 days')::int AS p7, count(*) FILTER (WHERE created_at >= now() - interval '30 days')::int AS p30
      FROM game_play_log WHERE kind = 'start' GROUP BY species`)).rows;
    const st = (await query(`SELECT strain, count(*)::int AS n, count(DISTINCT player_id)::int AS players, count(*) FILTER (WHERE created_at >= now() - interval '30 days')::int AS n30
      FROM game_play_log WHERE kind = 'stock' AND strain <> '' GROUP BY strain ORDER BY n DESC`)).rows;
    const stSp = (await query("SELECT species, count(*)::int AS n FROM game_play_log WHERE kind = 'stock' GROUP BY species")).rows;
    const first = ((await query("SELECT min(created_at) AS t FROM game_play_log")).rows[0] || {}).t || null;
    const peak = (await query(`SELECT to_char(d::date, 'YYYY-MM-DD') AS day, coalesce(p.peak, 0)::int AS peak FROM generate_series(${TD} - 29, ${TD}, interval '1 day') AS d LEFT JOIN game_online_peak p ON p.day = d::date ORDER BY d`)).rows;
    const best = (await query("SELECT to_char(day, 'YYYY-MM-DD') AS day, peak FROM game_online_peak ORDER BY peak DESC, day DESC LIMIT 1")).rows[0] || null;
    const SP = gameRouter.SPECIES, order = Object.keys(SP);
    const funnel = await gameRouter.funnelSummary().catch((e) => { console.error('admin funnel:', e.message); return null; });
    res.json({ funnel, since: first, species: order.map((k) => { const r = sp.find((x) => x.species === k) || {}; return { key: k, label: SP[k], plays: r.plays || 0, players: r.players || 0, p7: r.p7 || 0, p30: r.p30 || 0, stocked: (stSp.find((x) => x.species === k) || {}).n || 0 }; }),
      strains: st.map((r) => ({ key: r.strain, label: (Shrimp.STRAINS[r.strain] && Shrimp.STRAINS[r.strain].name) || r.strain, count: r.n, players: r.players, n30: r.n30 })), peak, best });
  } catch (err) { console.error('admin game-stats error:', err); res.status(500).json({ error: 'อ่านสถิติไม่สำเร็จ' }); }
});
// รายชื่อผู้เล่นทั้งหมด + โปรไฟล์ที่กรอก + สถานะเกมล่าสุดที่เกมส่งมา (กดชื่อดูใน popup)
/* ติ๊กว่าผู้เล่นคนไหนเพิ่มบ่อเลี้ยงได้ (เจ้าของสั่ง 2027-01-02) */
async function morePondIds() { const r = await query("SELECT value FROM app_settings WHERE key = 'multi_pond'"); return ((r.rows[0] && r.rows[0].value && r.rows[0].value.ids) || []).map(String); }
router.put('/game-players/:id/more-ponds', async (req, res) => {
  try {
    const id = String(req.params.id); if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'รหัสผู้เล่นไม่ถูกต้อง' });
    const ids = new Set(await morePondIds()); if (req.body && req.body.on === true) ids.add(id); else ids.delete(id);
    await query("INSERT INTO app_settings (key, value) VALUES ('multi_pond', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [JSON.stringify({ ids: [...ids].slice(0, 3000) })]);
    res.json({ ok: true, on: ids.has(id) });
  } catch (err) { console.error('admin more-ponds error:', err); res.status(500).json({ error: 'บันทึกไม่สำเร็จ' }); }
});

/* ติ๊กว่าใครเป็นผู้จัดการฟาร์ม (มีคนงานประจำบ่อ) */
async function managerIds() { const r = await query("SELECT value FROM app_settings WHERE key = 'farm_manager'"); return ((r.rows[0] && r.rows[0].value && r.rows[0].value.ids) || []).map(String); }
router.put('/game-players/:id/farm-manager', async (req, res) => {
  try {
    const id = String(req.params.id); if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'รหัสผู้เล่นไม่ถูกต้อง' });
    const ids = new Set(await managerIds()); if (req.body && req.body.on === true) ids.add(id); else ids.delete(id);
    await query("INSERT INTO app_settings (key, value) VALUES ('farm_manager', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [JSON.stringify({ ids: [...ids].slice(0, 3000) })]);
    res.json({ ok: true, on: ids.has(id) });
  } catch (err) { console.error('admin farm-manager error:', err); res.status(500).json({ error: 'บันทึกไม่สำเร็จ' }); }
});

router.get('/game-players/all', async (req, res) => {
  try {
    await gameRouter.ensureStats(); const capCfg = await gameRouter.readCap(), safe = require('../line').safePictureUrl;
    const rows = (await query('SELECT id, name, picture_url, created_at, last_login_at, status, display_name, profile_status, profile_province, profile_exp, profile_updated_at, last_status, last_status_at, device FROM game_players ORDER BY last_login_at DESC LIMIT 3000')).rows;
    const vt = {}; (await query('SELECT COALESCE(d.player_id, v.player_id) AS pid, count(*)::int AS days, sum(COALESCE(v.n, 1))::int AS visits FROM game_login_days d FULL JOIN game_visit_counts v ON v.player_id = d.player_id AND v.day = d.day GROUP BY 1')).rows.forEach((r) => { vt[r.pid] = r; });   // รวมครั้งที่เข้าเกมต่อคน (วันเก่าที่ยังไม่มีจำนวนครั้ง นับ 1 ครั้งต่อวัน)
    const answered = await gameRouter.surveyAnswered().catch((e) => { console.error('admin survey flags:', e.message); return new Set(); });
    const credit = await require('../gameCredits').balances().catch((e) => { console.error('admin credit balances:', e.message); return {}; });
    const students = await require('../students').ids(), ponds = new Set(await morePondIds()), managers = new Set(await managerIds());
    res.json({ players: rows.map((r) => ({ morePonds: ponds.has(String(r.id)), farmManager: managers.has(String(r.id)), student: students.has(String(r.id)), credit: credit[r.id] || 0, surveyed: answered.has(r.id), visits: (vt[r.id] || {}).visits || 0, visitDays: (vt[r.id] || {}).days || 0, id: r.id, name: r.name || 'ผู้เล่น', picture: safe(r.picture_url), createdAt: r.created_at, lastLoginAt: r.last_login_at, device: r.device || '', suspended: r.status !== 'active', test: !!(capCfg.cap && capCfg.since && r.created_at && new Date(r.created_at) >= new Date(capCfg.since)),
      profile: r.profile_status ? { displayName: r.display_name || '', status: gameRouter.PROFILE_STATUS[r.profile_status] || r.profile_status, province: r.profile_province || '', exp: gameRouter.PROFILE_EXP[r.profile_exp] || r.profile_exp || '', updatedAt: r.profile_updated_at } : null,
      game: r.last_status ? Object.assign({}, r.last_status, { speciesLabel: gameRouter.SPECIES[r.last_status.species] || '', strainLabel: (Shrimp.STRAINS[r.last_status.strain] && Shrimp.STRAINS[r.last_status.strain].name) || r.last_status.strain || '', at: r.last_status_at }) : null })) });
  } catch (err) { console.error('admin game-players/all error:', err); res.status(500).json({ error: 'อ่านรายชื่อผู้เล่นไม่สำเร็จ' }); }
});
// การเข้าเล่นรายวันของผู้เล่น 1 คน ในเดือนที่เลือก (?month=YYYY-MM เวลาไทย ค่าเริ่มต้น = เดือนนี้) : วันละกี่ครั้ง ; วันเก่าที่ยังไม่มีจำนวนครั้ง (ก่อน 2026-12-14) คืน n=1, legacy=true
router.get('/game-players/:id/visits', async (req, res) => {
  try {
    await gameRouter.ensureStats(); const id = String(req.params.id || ''); if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'รหัสผู้เล่นไม่ถูกต้อง' });
    const nowTh = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7), mm = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(req.query.month || '')) ? String(req.query.month) : nowTh;
    const r = await query("SELECT to_char(d.day, 'YYYY-MM-DD') AS day, v.n FROM game_login_days d FULL JOIN game_visit_counts v ON v.player_id = d.player_id AND v.day = d.day WHERE COALESCE(d.player_id, v.player_id) = $1 AND to_char(COALESCE(d.day, v.day), 'YYYY-MM') = $2 ORDER BY 1", [id, mm]);
    const days = r.rows.map((x) => ({ day: x.day, n: x.n == null ? 1 : x.n, legacy: x.n == null })), total = days.reduce((a, x) => a + x.n, 0);
    res.json({ month: mm, days, total, activeDays: days.length });
  } catch (err) { console.error('admin game-players visits error:', err); res.status(500).json({ error: 'อ่านสถิติการเข้าเล่นไม่สำเร็จ' }); }
});
router.get('/harvest-report', async (req, res) => {
  try {
    await gameRouter.ensureTable(); await require('../gameCredits').ensure();
    const r = await query('SELECT p.id, p.name, s.data, s.updated_at FROM game_players p JOIN game_saves s ON s.player_id = p.id WHERE s.data IS NOT NULL ORDER BY s.updated_at DESC'), credit = {};
    (await query("SELECT player_id, sum(amount)::int AS c FROM game_credit_ledger WHERE rule_id = 'profit' GROUP BY player_id")).rows.forEach((x) => { credit[x.player_id] = x.c; });
    res.json({ players: require('../harvestReport').build(r.rows, credit) });
  } catch (err) { console.error('admin harvest-report error:', err); res.status(500).json({ error: 'อ่านผลการจับไม่สำเร็จ' }); }
});

router.get('/game-players', async (req, res) => {
  try {
    await gameRouter.ensureTable();
    const TD = "(now() AT TIME ZONE 'Asia/Bangkok')::date";
    const t = (await query(`SELECT count(*)::int AS total,
      count(*) FILTER (WHERE (created_at AT TIME ZONE 'Asia/Bangkok')::date = ${TD})::int AS new_today,
      count(*) FILTER (WHERE created_at >= now() - interval '7 days')::int AS new_7d,
      count(*) FILTER (WHERE created_at >= now() - interval '30 days')::int AS new_30d,
      count(*) FILTER (WHERE status <> 'active')::int AS suspended FROM game_players`)).rows[0] || {};
    const a = (await query(`SELECT count(DISTINCT player_id) FILTER (WHERE day = ${TD})::int AS a1,
      count(DISTINCT player_id) FILTER (WHERE day >= ${TD} - 6)::int AS a7,
      count(DISTINCT player_id) FILTER (WHERE day >= ${TD} - 29)::int AS a30 FROM game_login_days`)).rows[0] || {};
    const daily = (await query(`SELECT to_char(d::date, 'YYYY-MM-DD') AS day,
      (SELECT count(*) FROM game_login_days l WHERE l.day = d::date)::int AS active,
      (SELECT count(*) FROM game_players p WHERE (p.created_at AT TIME ZONE 'Asia/Bangkok')::date = d::date)::int AS new
      FROM generate_series(${TD} - 13, ${TD}, interval '1 day') AS d ORDER BY d`)).rows;
    const recent = (await query('SELECT name, picture_url, created_at, last_login_at, status FROM game_players ORDER BY last_login_at DESC LIMIT 20')).rows;
    const capCfg = await gameRouter.readCap();   // ผู้เล่นที่สมัครหลังเริ่มจำกัด (since) = อยู่ในโควต้าทดสอบ → ติดป้าย test ให้หน้าแอดมินแสดงไอคอน
    // สถานะ/ประสบการณ์/จังหวัดจากโปรไฟล์ที่ผู้เล่นกรอกเอง (ปุ่ม "อัปโหลดโปรไฟล์" ในริชเมนู)
    const grp = async (col, limit) => (await query('SELECT ' + col + ' AS k, count(*)::int AS n FROM game_players WHERE ' + col + ' IS NOT NULL GROUP BY ' + col + ' ORDER BY n DESC LIMIT ' + limit)).rows.map((r) => ({ key: r.k, count: r.n }));
    const profiled = ((await query('SELECT count(*)::int AS n FROM game_players WHERE profile_status IS NOT NULL')).rows[0] || {}).n || 0;
    const byStatus = await grp('profile_status', 10), byExp = await grp('profile_exp', 10), byProvince = await grp('profile_province', 8);
    res.json({
      total: t.total || 0, newToday: t.new_today || 0, new7d: t.new_7d || 0, new30d: t.new_30d || 0, suspended: t.suspended || 0,
      activeToday: a.a1 || 0, active7d: a.a7 || 0, active30d: a.a30 || 0, daily,
      profiled, byStatus: byStatus.map((x) => ({ label: gameRouter.PROFILE_STATUS[x.key] || x.key, count: x.count })), byExp: byExp.map((x) => ({ label: gameRouter.PROFILE_EXP[x.key] || x.key, count: x.count })), byProvince: byProvince.map((x) => ({ label: x.key, count: x.count })),
      recent: recent.map((r) => ({ name: r.name || 'ผู้เล่น', picture: require('../line').safePictureUrl(r.picture_url), createdAt: r.created_at, lastLoginAt: r.last_login_at, suspended: r.status !== 'active', test: !!(capCfg.cap && capCfg.since && r.created_at && new Date(r.created_at) >= new Date(capCfg.since)) })),
    });
  } catch (err) { console.error('admin game-players error:', err); res.status(500).json({ error: 'อ่านข้อมูลผู้เล่นเกมไม่สำเร็จ' }); }
});

// ตารางราคา ปูน/แร่ธาตุ/ปุ๋ย/อินทรีย์/สารเคมี/อื่นๆ (฿/กก.) — เจ้าของจะกรอกราคาทีหลัง; ว่าง (null) = ยังไม่ตั้งราคา (ไม่เดาราคาแทน)
// รายการตรงกับวัสดุถังผสมใน sim.js (id เดียวกัน) + สารเคมีใน bio.js CHEMX (chem_*) + สีน้ำเทียม/ซูเปอร์ฟอสเฟต (ที่แผนปรับความขุ่นใสใช้)
const SIM_SUPPLIES = [
  { key: 'cao', group: 'ปูน', name: 'ปูนร้อน (ปูนเผา CaO)' }, { key: 'caoh2', group: 'ปูน', name: 'ปูนขาว (ปูนไฮเดรต Ca(OH)₂)' }, { key: 'cement', group: 'ปูน', name: 'ปูนก่อฉาบ (ซีเมนต์ผสม)' }, { key: 'caco3', group: 'ปูน', name: 'ปูนมาร์ล/แคลเซียมคาร์บอเนต' }, { key: 'dolo', group: 'ปูน', name: 'โดโลไมท์ CaMg(CO₃)₂' },
  { key: 'nahco3', group: 'ด่างอ่อน / บัฟเฟอร์', name: 'โซเดียมไบคาร์บอเนต (เบกกิ้งโซดา)' }, { key: 'na2co3', group: 'ด่างอ่อน / บัฟเฟอร์', name: 'โซดาแอช Na₂CO₃' },
  { key: 'gyp', group: 'เกลือแร่ / แร่ธาตุ', name: 'ยิปซัม CaSO₄·2H₂O' }, { key: 'cacl2', group: 'เกลือแร่ / แร่ธาตุ', name: 'แคลเซียมคลอไรด์ CaCl₂' }, { key: 'epsom', group: 'เกลือแร่ / แร่ธาตุ', name: 'เกลือเอปซัม MgSO₄·7H₂O' }, { key: 'mgcl2', group: 'เกลือแร่ / แร่ธาตุ', name: 'แมกนีเซียมคลอไรด์ MgCl₂·6H₂O' }, { key: 'kcl', group: 'เกลือแร่ / แร่ธาตุ', name: 'โพแทสเซียมคลอไรด์ KCl' }, { key: 'nacl', group: 'เกลือแร่ / แร่ธาตุ', name: 'เกลือแกง NaCl' },
  { key: 'urea', group: 'ปุ๋ย / อินทรีย์ / กรด', name: 'ปุ๋ยยูเรีย 46-0-0' }, { key: 'npk', group: 'ปุ๋ย / อินทรีย์ / กรด', name: 'ปุ๋ยเคมี 16-16-16 (NPK)' },
  { key: 'tsp', group: 'ปุ๋ย / อินทรีย์ / กรด', name: 'ซูเปอร์ฟอสเฟตสามเท่า (TSP 0-46-0)' }, { key: 'bran', group: 'ปุ๋ย / อินทรีย์ / กรด', name: 'รำละเอียด' },
  { key: 'molasses', group: 'ปุ๋ย / อินทรีย์ / กรด', name: 'กากน้ำตาล' }, { key: 'sugar', group: 'ปุ๋ย / อินทรีย์ / กรด', name: 'น้ำตาลทราย (ซูโครส)' },
  { key: 'citric', group: 'ปุ๋ย / อินทรีย์ / กรด', name: 'กรดมะนาว (กรดซิตริก)' },
  { key: 'chem_cl', group: 'สารเคมี (ฆ่าเชื้อ / คุมแพลงก์ตอน)', name: 'คลอรีน (แคลเซียมไฮโปคลอไรต์ 65%)' }, { key: 'chem_mn', group: 'สารเคมี (ฆ่าเชื้อ / คุมแพลงก์ตอน)', name: 'ด่างทับทิม (โพแทสเซียมเปอร์แมงกาเนต)' },
  { key: 'chem_io', group: 'สารเคมี (ฆ่าเชื้อ / คุมแพลงก์ตอน)', name: 'ไอโอดีน (โพวิโดนไอโอดีน PVP-I 10%)' }, { key: 'chem_bk', group: 'สารเคมี (ฆ่าเชื้อ / คุมแพลงก์ตอน)', name: 'BKC (เบนซาลโคเนียมคลอไรด์ 50%)' },
  { key: 'chem_hp', group: 'สารเคมี (ฆ่าเชื้อ / คุมแพลงก์ตอน)', name: 'ไฮโดรเจนเปอร์ออกไซด์ (H₂O₂ 35%)' },
  { key: 'dye', group: 'อื่นๆ', name: 'สีน้ำเทียม (ปรับความขุ่นใส)' },
];
const SUPPLY_MAX = 100000;
async function readSimSupplies() {
  const r = await query("SELECT value FROM app_settings WHERE key = 'sim_supplies'");
  const saved = (r.rows[0] && r.rows[0].value) || {}, out = {};
  SIM_SUPPLIES.forEach((s) => { const n = saved[s.key] == null || saved[s.key] === '' ? NaN : Number(saved[s.key]); out[s.key] = Number.isFinite(n) && n >= 0 && n <= SUPPLY_MAX ? n : null; });
  return out;
}
router.get('/sim-supplies', async (req, res) => {
  try { const v = await readSimSupplies(); res.json({ items: SIM_SUPPLIES.map((s) => ({ key: s.key, group: s.group, name: s.name, value: v[s.key] })) }); }
  catch (err) { console.error('admin sim-supplies error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
router.put('/sim-supplies', async (req, res) => {
  try {
    const b = (req.body && req.body.prices) || {}, next = await readSimSupplies(), names = {}; SIM_SUPPLIES.forEach((s) => { names[s.key] = s.name; });
    for (const k of Object.keys(b)) {
      if (!names[k]) return res.status(400).json({ error: 'ไม่มีรายการ ' + k });
      if (b[k] === null || b[k] === '') { next[k] = null; continue; }
      const n = Number(b[k]); if (!Number.isFinite(n) || n < 0 || n > SUPPLY_MAX) return res.status(400).json({ error: names[k] + ': ราคาต้องอยู่ระหว่าง 0 ถึง ' + SUPPLY_MAX });
      next[k] = Math.round(n * 100) / 100;
    }
    await query(`INSERT INTO app_settings (key, value) VALUES ('sim_supplies', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [JSON.stringify(next)]);
    res.json({ ok: true });
  } catch (err) { console.error('admin sim-supplies save error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
router.readSimSupplies = readSimSupplies;

// ---------- เติมเครดิต: คิวรอตรวจสลิป ----------
router.get('/topups', async (req, res) => {
  try {
    const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
    const r = await query(
      `SELECT t.id, t.status, t.amount_claimed, t.slip_amount_read, t.approved_amount, t.created_at, t.note, u.name AS user_name, u.phone, u.line_picture_url AS picture
         FROM topups t JOIN users u ON u.id = t.user_id WHERE t.status = $1 ORDER BY t.created_at DESC LIMIT 100`,
      [status]
    );
    res.json({ topups: r.rows.map((x) => ({ ...x, amount_claimed: Number(x.amount_claimed), slip_amount_read: x.slip_amount_read === null ? null : Number(x.slip_amount_read), approved_amount: x.approved_amount === null ? null : Number(x.approved_amount) })) });
  } catch (err) {
    console.error('admin topups error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' });
  }
});

router.get('/topups/:id/slip', async (req, res) => {
  try {
    if (!UUID_RE.test(req.params.id)) return res.status(404).end();
    const r = await query('SELECT slip_data, slip_mime FROM topups WHERE id = $1', [req.params.id]);
    if (!r.rows[0] || !r.rows[0].slip_data) return res.status(404).end();
    res.set('Content-Type', r.rows[0].slip_mime || 'image/jpeg');
    res.set('Cache-Control', 'private, max-age=300');
    res.send(Buffer.from(r.rows[0].slip_data, 'base64'));
  } catch (err) {
    console.error('admin slip error:', err);
    res.status(500).end();
  }
});

router.post('/topups/:id/approve', async (req, res) => {
  try {
    if (!UUID_RE.test(req.params.id)) return res.status(404).json({ error: 'ไม่พบรายการ' });
    res.json({ ok: true, ...(await credits.approveTopup(req.user.id, req.params.id, req.body && req.body.amount)) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/topups/:id/reject', async (req, res) => {
  try {
    if (!UUID_RE.test(req.params.id)) return res.status(404).json({ error: 'ไม่พบรายการ' });
    res.json(await credits.rejectTopup(req.user.id, req.params.id, req.body && req.body.note));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// อัปโหลดรูป QR รับเงิน (เก็บใน app_settings ไม่ขึ้น GitHub)
router.put('/payment-qr', async (req, res) => {
  try {
    const { mimeType, data } = req.body || {};
    if (!/^image\/(jpeg|png|webp)$/.test(String(mimeType))) return res.status(400).json({ error: 'ต้องเป็นรูป JPG, PNG หรือ WEBP' });
    if (typeof data !== 'string' || !data || data.length > 2 * 1024 * 1024) return res.status(400).json({ error: 'ไฟล์ไม่ถูกต้องหรือใหญ่เกินไป' });
    await query(
      `INSERT INTO app_settings (key, value, note) VALUES ('payment_qr', $1::jsonb, 'รูป QR PromptPay รับเงินเติมเครดิต')
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [JSON.stringify({ mime: mimeType, data })]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('admin qr error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' });
  }
});

module.exports = router;
