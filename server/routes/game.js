// ผู้เล่นเกม Aqua Farm Simulator ที่เข้าผ่าน LINE OA "เกม" (แยกจากเลขา AI โดยสิ้นเชิง) — เจ้าของสั่ง 2026-12-08
//  • ล็อกอินด้วย LINE (LIFF) ของช่อง LINE Login ของเกม ที่อยู่คนละ Provider กับเลขา → ไอดี LINE ต่างชุด = คนละบัญชีโดยธรรมชาติ
//  • ตารางแยก `game_players` (ไม่แตะตาราง users) + คุกกี้แยก `aq_game` + กุญแจเซ็นแยก → ผู้เล่นเกมเข้า API ของเลขา/เครดิต/หลังบ้านไม่ได้เลย
//  • webhook ของ OA เกม: ตอบต้อนรับ + ตอบเมื่อผู้เล่นกดเมนู/พิมพ์ (ตอบแบบ reply ไม่กินโควตา push)
// ตั้งค่า (Render → Environment): GAME_LINE_CHANNEL_SECRET, GAME_LINE_CHANNEL_ACCESS_TOKEN (ความลับ 2 ตัวของช่อง Messaging API ของ OA เกม)
//   GAME_LINE_LOGIN_CHANNEL_ID, GAME_LIFF_ID (ไม่ใช่ความลับ — มีค่าสำรองเป็นของจริงด้านล่างถ้าไม่ได้ตั้ง)
const express = require('express');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { query } = require('../db');
const line = require('../line');

const router = express.Router();

const DEFAULT_LOGIN_CHANNEL_ID = '2013068430';           // ช่อง LINE Login ของเกม (ตัวเลขนี้ไม่ใช่ความลับ)
const DEFAULT_LIFF_ID = '2013068430-WLM3bPqD';            // LIFF ของเกม (อยู่ในลิงก์สาธารณะอยู่แล้ว)
const COOKIE = 'aq_game';
const JWT_KEY = () => (process.env.JWT_SECRET || 'dev-secret-change-me') + ':game';   // กุญแจแยกจากของเลขา — โทเคนเกมใช้เป็นโทเคนเลขาไม่ได้ (และกลับกัน)
const cfg = () => ({
  secret: process.env.GAME_LINE_CHANNEL_SECRET || '', token: process.env.GAME_LINE_CHANNEL_ACCESS_TOKEN || '',
  loginId: process.env.GAME_LINE_LOGIN_CHANNEL_ID || DEFAULT_LOGIN_CHANNEL_ID, liffId: process.env.GAME_LIFF_ID || DEFAULT_LIFF_ID,
});

// ---- ตาราง (สร้างเองอัตโนมัติถ้ายังไม่มี — เครื่องนี้ไม่มี DATABASE_URL จึงรัน migration เองไม่ได้; ไฟล์ migrations/034 เก็บไว้เป็นบันทึก) ----
let ensured = null;
function ensureTable() {
  if (!ensured) ensured = query(`CREATE TABLE IF NOT EXISTS game_players (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), line_user_id text NOT NULL UNIQUE, name text NOT NULL DEFAULT '', picture_url text,
    status text NOT NULL DEFAULT 'active', created_at timestamptz NOT NULL DEFAULT now(), last_login_at timestamptz NOT NULL DEFAULT now())`)
    .then(() => query('ALTER TABLE game_players ENABLE ROW LEVEL SECURITY'))
    // บันทึก "วันที่ผู้เล่นแต่ละคนเข้าเกม" (1 แถวต่อคนต่อวัน เวลาไทย) ไว้ทำแดชบอร์ดหลังบ้าน: จำนวนผู้เล่นที่เข้าเกมต่อวัน/7 วัน/30 วัน
    .then(() => query(`CREATE TABLE IF NOT EXISTS game_login_days (player_id uuid NOT NULL REFERENCES game_players(id) ON DELETE CASCADE, day date NOT NULL, PRIMARY KEY (player_id, day))`))
    .then(() => query('ALTER TABLE game_login_days ENABLE ROW LEVEL SECURITY'))
    // โปรไฟล์ผู้เล่น (กรอกเองจากปุ่ม "อัปโหลดโปรไฟล์" ในริชเมนู) — ชื่อ/รูปมาจากไลน์อยู่แล้ว เก็บเพิ่มแค่ สถานะ/จังหวัด/ประสบการณ์
    .then(() => query("ALTER TABLE game_players ADD COLUMN IF NOT EXISTS display_name text, ADD COLUMN IF NOT EXISTS profile_status text, ADD COLUMN IF NOT EXISTS profile_province text, ADD COLUMN IF NOT EXISTS profile_exp text, ADD COLUMN IF NOT EXISTS profile_updated_at timestamptz"))
    // ติชม/เสนอแนะจากผู้เล่น (ปุ่มในริชเมนู) — ดูได้ที่หลังบ้านการ์ด "ติชม/เสนอแนะ"
    .then(() => query(`CREATE TABLE IF NOT EXISTS game_feedback (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), player_id uuid REFERENCES game_players(id) ON DELETE SET NULL, kind text NOT NULL DEFAULT 'other',
      message text NOT NULL, status text NOT NULL DEFAULT 'new', created_at timestamptz NOT NULL DEFAULT now())`))
    .then(() => query('ALTER TABLE game_feedback ENABLE ROW LEVEL SECURITY'))
    // Code ID ประจำตัวผู้เล่น (เจ้าของสั่ง 2026-12-20): ใช้เข้าบัญชีเดิมเมื่อเปิดเกมผ่านลิงก์/URL นอกแอป LINE
    .then(() => query('ALTER TABLE game_players ADD COLUMN IF NOT EXISTS link_code text'))
    .then(() => query('CREATE UNIQUE INDEX IF NOT EXISTS game_players_link_code_key ON game_players (link_code)'))
    .then(() => query('ALTER TABLE game_players ADD COLUMN IF NOT EXISTS device text'))
    .catch((e) => { ensured = null; throw e; });
  return ensured;
}

// ---- โปรไฟล์ผู้เล่น + ติชม/เสนอแนะ (ต้องล็อกอินด้วยไลน์แล้ว = มีคุกกี้ aq_game) ----
const PROFILE_STATUS = { farmer: 'เกษตรกรเลี้ยงกุ้ง/สัตว์น้ำ', student: 'นักเรียน/นักศึกษา', business: 'ผู้ประกอบการ/ผู้ขายสินค้าและบริการด้านประมง', academic: 'นักวิชาการ/เจ้าหน้าที่/ครู', general: 'ผู้สนใจทั่วไป' };
const PROFILE_EXP = { none: 'ยังไม่เคยเลี้ยง', lt1: 'น้อยกว่า 1 ปี', y1_3: '1–3 ปี', y3_5: '3–5 ปี', y5_10: '5–10 ปี', gt10: 'มากกว่า 10 ปี' };
const FEEDBACK_KIND = { bug: 'แจ้งปัญหา/บั๊ก', idea: 'ข้อเสนอแนะ', praise: 'คำชม', other: 'อื่นๆ' };
const gameCredits = require('../gameCredits');
function requirePlayer(req, res) { const t = readPlayer(req); if (!t) { res.status(401).json({ error: 'ยังไม่ได้ล็อกอิน' }); return null; } return t; }
router.get('/profile', async (req, res) => {
  try {
    const t = requirePlayer(req, res); if (!t) return;
    await ensureTable();
    const r = await query('SELECT name, picture_url, display_name, profile_status, profile_province, profile_exp, status FROM game_players WHERE id = $1', [t.pid]);
    const p = r.rows[0]; if (!p || p.status !== 'active') { res.clearCookie(COOKIE); return res.status(401).json({ error: 'ยังไม่ได้ล็อกอิน' }); }
    res.json({ player: publicPlayer(p), profile: { displayName: p.display_name || '', status: p.profile_status || '', province: p.profile_province || '', exp: p.profile_exp || '' }, options: { status: PROFILE_STATUS, exp: PROFILE_EXP, kinds: FEEDBACK_KIND } });
  } catch (err) { console.error('GET /api/game/profile error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
// ---- ตัวจำกัดจำนวนครั้งต่อ IP ของโปรไฟล์/ติชม (กันกดรัวหรือบอทดันฐานข้อมูล 5 สาย) (2026-12-09) ----
const rlHits = new Map();
function rl(name, max) { return (req, res, next) => { const now = Date.now(), k = name + ':' + req.ip, l = (rlHits.get(k) || []).filter((t) => now - t < 10 * 60 * 1000); l.push(now); rlHits.set(k, l); if (l.length > max) return res.status(429).json({ error: 'ลองบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่' }); next(); }; }
setInterval(() => { const now = Date.now(); for (const [k, l] of rlHits) if (!l.some((t) => now - t < 10 * 60 * 1000)) rlHits.delete(k); }, 10 * 60 * 1000).unref();
router.put('/profile', rl('profile', 30), async (req, res) => {
  try {
    const t = requirePlayer(req, res); if (!t) return;
    const b = req.body || {}, name = String(b.displayName || '').trim().slice(0, 40), province = String(b.province || '').trim().slice(0, 40);
    if (!Object.prototype.hasOwnProperty.call(PROFILE_STATUS, b.status)) return res.status(400).json({ error: 'กรุณาเลือกสถานะ' });
    if (!Object.prototype.hasOwnProperty.call(PROFILE_EXP, b.exp)) return res.status(400).json({ error: 'กรุณาเลือกประสบการณ์เลี้ยงกุ้ง' });
    if (!province) return res.status(400).json({ error: 'กรุณาเลือกจังหวัด' });
    await ensureTable();
    const r = await query('UPDATE game_players SET display_name = $2, profile_status = $3, profile_province = $4, profile_exp = $5, profile_updated_at = now() WHERE id = $1 AND status = \'active\' RETURNING id', [t.pid, name, b.status, province, b.exp]);
    if (!r.rows[0]) return res.status(401).json({ error: 'ยังไม่ได้ล็อกอิน' });
    res.json({ ok: true });
  } catch (err) { console.error('PUT /api/game/profile error:', err); res.status(500).json({ error: 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง' }); }
});
// ---- แบบสอบถามผู้เล่น (เจ้าของสั่ง 2026-12-23): 1 คน 1 คำตอบ ; คำถามมาจาก public/survey.js ----
const SURVEY_QS = require('../../public/survey.js');
let surveyEnsured = null;
function ensureSurvey() {
  if (!surveyEnsured) surveyEnsured = ensureTable()
    .then(() => query('CREATE TABLE IF NOT EXISTS game_surveys (player_id uuid PRIMARY KEY REFERENCES game_players(id) ON DELETE CASCADE, answers jsonb NOT NULL, skipped boolean NOT NULL DEFAULT false, lang text, created_at timestamptz NOT NULL DEFAULT now())'))
    .then(() => query('ALTER TABLE game_surveys ENABLE ROW LEVEL SECURITY'))
    .then(() => query('ALTER TABLE game_surveys ADD COLUMN IF NOT EXISTS asks int NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS last_ask date'))
    .catch((e) => { surveyEnsured = null; throw e; });
  return surveyEnsured;
}
function cleanSurvey(raw) {   // รับเฉพาะข้อ/ตัวเลือกที่มีจริง
  const out = {}; SURVEY_QS.forEach((d) => { let a = raw && raw[d.k]; if (!Array.isArray(a)) return; a = [...new Set(a.map(String))].filter((k) => Object.prototype.hasOwnProperty.call(d.o, k)); if (d.single) a = a.slice(0, 1); if (a.length) out[d.k] = a; });
  return out;
}
async function surveyOn() {   // สวิตช์หลังบ้าน (เจ้าของสั่ง 2026-12-23) — ค่าเริ่มต้น = ปิด
  const r = await query("SELECT value FROM app_settings WHERE key = 'game_survey'"); return !!(r.rows[0] && r.rows[0].value && r.rows[0].value.on);
}
router.surveyOn = surveyOn;
router.setSurveyOn = (on) => query("INSERT INTO app_settings (key, value) VALUES ('game_survey', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [JSON.stringify({ on: !!on })]);
const SURVEY_MAX_ASKS = 3, TODAY_TH = "(now() AT TIME ZONE 'Asia/Bangkok')::date";   // ไม่ตอบ = ถามใหม่วันถัดไปที่เข้าเล่น รวม 3 วันแล้วเลิก
router.get('/survey', async (req, res) => {
  try {
    const t = requirePlayer(req, res); if (!t) return; if (!(await surveyOn())) return res.json({ on: false }); await ensureSurvey();
    const x = (await query(`SELECT skipped, asks, COALESCE(last_ask = ${TODAY_TH}, false) AS today FROM game_surveys WHERE player_id = $1`, [t.pid])).rows[0];
    const done = !!x && (!x.skipped || x.asks >= SURVEY_MAX_ASKS);
    res.json({ on: true, done, show: !done && !(x && x.today) });
  } catch (err) { console.error('GET /api/game/survey error:', err.message); res.status(500).json({ error: 'อ่านไม่สำเร็จ' }); }
});
router.post('/survey/shown', rl('survey', 20), async (req, res) => {
  try {
    const t = requirePlayer(req, res); if (!t) return; await ensureSurvey();
    await query(`INSERT INTO game_surveys (player_id, answers, skipped, asks, last_ask) VALUES ($1, '{}', true, 1, ${TODAY_TH}) ON CONFLICT (player_id) DO UPDATE SET asks = game_surveys.asks + 1, last_ask = ${TODAY_TH} WHERE game_surveys.skipped AND game_surveys.last_ask IS DISTINCT FROM ${TODAY_TH}`, [t.pid]);
    res.json({ ok: true });
  } catch (err) { console.error('POST /api/game/survey/shown error:', err.message); res.status(500).json({ error: 'บันทึกไม่สำเร็จ' }); }
});
router.post('/survey', rl('survey', 20), async (req, res) => {
  try {
    const t = requirePlayer(req, res); if (!t) return; const b = req.body || {}, answers = cleanSurvey(b.answers), skipped = !Object.keys(answers).length;
    await ensureSurvey();
    await query('INSERT INTO game_surveys (player_id, answers, skipped, lang) VALUES ($1, $2, $3, $4) ON CONFLICT (player_id) DO UPDATE SET answers = EXCLUDED.answers, skipped = EXCLUDED.skipped, lang = EXCLUDED.lang, created_at = now() WHERE game_surveys.skipped', [t.pid, JSON.stringify(answers), skipped, b.lang === 'en' ? 'en' : 'th']);
    res.json({ ok: true }); if (!skipped) gameCredits.award(t.pid, 'survey');
  } catch (err) { console.error('POST /api/game/survey error:', err.message); res.status(500).json({ error: 'ส่งไม่สำเร็จ' }); }
});
async function surveySummary() {
  await ensureSurvey(); const r = await query('SELECT answers, skipped FROM game_surveys'), counts = {}; let answered = 0, skipped = 0;
  r.rows.forEach((x) => { if (x.skipped) { skipped++; return; } answered++; Object.keys(x.answers || {}).forEach((q) => { const c = counts[q] || (counts[q] = {}); (x.answers[q] || []).forEach((k) => { c[k] = (c[k] || 0) + 1; }); }); });
  return { answered, skipped, counts };
}
router.surveySummary = surveySummary;
router.surveyAnswered = async () => { await ensureSurvey(); return new Set((await query('SELECT player_id FROM game_surveys WHERE NOT skipped')).rows.map((x) => x.player_id)); };

router.post('/feedback', rl('feedback', 20), async (req, res) => {
  try {
    const t = requirePlayer(req, res); if (!t) return;
    const b = req.body || {}, msg = String(b.message || '').trim();
    const kind = Object.prototype.hasOwnProperty.call(FEEDBACK_KIND, b.kind) ? b.kind : 'other';
    if (msg.length < 3) return res.status(400).json({ error: 'กรุณาพิมพ์ข้อความอย่างน้อย 3 ตัวอักษร' });
    if (msg.length > 1000) return res.status(400).json({ error: 'ข้อความยาวเกิน 1,000 ตัวอักษร' });
    await ensureTable();
    const c = await query("SELECT count(*)::int AS c FROM game_feedback WHERE player_id = $1 AND created_at > now() - interval '1 day'", [t.pid]);
    if ((c.rows[0] || {}).c >= 10) return res.status(429).json({ error: 'ส่งได้วันละไม่เกิน 10 ครั้ง พรุ่งนี้ส่งใหม่ได้ครับ' });
    await query('INSERT INTO game_feedback (player_id, kind, message) VALUES ($1, $2, $3)', [t.pid, kind, msg]);
    res.json({ ok: true }); gameCredits.award(t.pid, 'feedback');
  } catch (err) { console.error('POST /api/game/feedback error:', err); res.status(500).json({ error: 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง' }); }
});

// ---- สปอนเซอร์หน้าเปิดเกม (โลโก้อย่างเดียว) — เก็บรูปในฐานข้อมูลเอง (ไฟล์เล็ก ไม่หายตอน deploy) ----
// ตารางสร้างเองอัตโนมัติ เหมือนตารางผู้เล่น; จัดการ (อัปโหลด/เปิด-ปิด/ลบ) ผ่านหลังบ้าน /api/admin/game-sponsors
const SPLASH_SEC = 40;   // ความยาวหน้าเปิดเกม (วินาที) — ต้องตรงกับ SPLASH_SEC ใน public/splash.js ; หลังบ้านใช้คำนวณ "เวลาที่เหลือ" ของสปอนเซอร์
const SPONSOR_MAX = 6;   // โชว์พร้อมกันได้สูงสุดกี่เจ้า (ตรงกับ AD_MAX ใน public/splash.js)
let sponsorEnsured = null;
function ensureSponsorTable() {
  if (!sponsorEnsured) sponsorEnsured = query(`CREATE TABLE IF NOT EXISTS game_sponsors (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL DEFAULT '', link_url text NOT NULL DEFAULT '', mime text NOT NULL, data bytea NOT NULL,
    enabled boolean NOT NULL DEFAULT false, sort_order int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`)
    .then(() => query('ALTER TABLE game_sponsors ENABLE ROW LEVEL SECURITY'))
    .then(() => query('ALTER TABLE game_sponsors ADD COLUMN IF NOT EXISTS duration_sec int NOT NULL DEFAULT 6'))   /* เจ้านี้โชว์กี่วินาที (เจ้าของกำหนดเอง) */
    .catch((e) => { sponsorEnsured = null; throw e; });
  return sponsorEnsured;
}
// รายชื่อที่เปิดอยู่ (ไม่มีข้อมูลรูป — รูปดึงผ่าน /sponsors/:id/img) ไม่ต้องล็อกอิน เพราะโชว์ก่อนเข้าเกม
let sponsorCache = null;   // { t, body } — หลังบ้านแก้สปอนเซอร์แล้วผู้เล่นเห็นภายใน ~20 วินาที
/* กติกาการได้เครดิตในเกม (หน้าต่างเครดิตของผู้เล่น) — ส่งเฉพาะข้อที่เปิด */
router.get('/credit-rules', async (req, res) => {
  try { const r = await query("SELECT value FROM app_settings WHERE key = 'game_credits'"), m = gameCredits.merge(r.rows[0] && r.rows[0].value);
    const pid = await creditPid(req), on = m.on && (!m.testOnly || (!!pid && await gameCredits.allowed(pid)));
    const why = !on && pid === gameCredits.ADMIN ? (!m.on ? 'สวิตช์ "เปิดใช้ระบบเครดิตในเกม" ยังปิดอยู่ (หลังบ้านเมนู 12 ติ๊กแล้วกดบันทึก)' : 'เปิดให้ทุกคนแล้ว บัญชีแอดมินไม่สะสมเครดิต ใช้บัญชี LINE เล่น') : undefined;   /* บอกสาเหตุเฉพาะแอดมิน */
    res.json({ admin: pid === gameCredits.ADMIN, on, why, sim: on && m.testOnly, pool: on ? await gameCredits.pool(m.testOnly) : null, ...(await (async () => { const mine = on && pid ? await gameCredits.breakdown(pid) : {}, v = Object.values(mine);   /* ยอดที่คนนี้ได้/ถูกหัก แยกตามหัวข้อ */
      return { earned: v.reduce((a, n) => a + (n > 0 ? n : 0), 0), lost: v.reduce((a, n) => a + (n < 0 ? -n : 0), 0), rules: m.rules.filter((x) => (x.on && x.amt > 0) || mine[x.id]).map((x) => ({ label: x.label, amt: x.amt, limit: x.limit, per: x.per, step: x.step, mine: mine[x.id] || 0 })) }; })()) }); }
  catch (err) { console.error('game credit-rules error:', err.message); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
/* แอดมินเช็คเครดิตทุกคนจากในเกม (อ่านอย่างเดียว) */
router.get('/credit-admin', async (req, res) => {
  try { if (await creditPid(req) !== gameCredits.ADMIN) return res.status(403).json({ error: 'เฉพาะแอดมิน' }); res.json(await gameCredits.overview()); }
  catch (e) { console.error('GET /api/game/credit-admin error:', e.message); res.status(500).json({ error: 'โหลดไม่สำเร็จ' }); }
});
router.get('/sponsors', async (req, res) => {
  try {
    if (sponsorCache && Date.now() - sponsorCache.t < 20000) { res.set('Cache-Control', 'no-store'); return res.json(sponsorCache.body); }
    await ensureSponsorTable();
    const r = await query('SELECT id, name, link_url, duration_sec, extract(epoch FROM updated_at)::bigint AS v FROM game_sponsors WHERE enabled ORDER BY sort_order, created_at LIMIT $1', [SPONSOR_MAX]);
    res.set('Cache-Control', 'no-store');
    const body = { sponsors: r.rows.map((x) => ({ img: '/api/game/sponsors/' + x.id + '/img?v=' + x.v, link: x.link_url || '', label: x.name || '', sec: x.duration_sec })) };
    sponsorCache = { t: Date.now(), body }; res.json(body);
  } catch (err) { console.error('GET /api/game/sponsors error:', err.message); res.json({ sponsors: [] }); }   // ล้มเหลว = ไม่มีสปอนเซอร์ ไม่กระทบการเข้าเกม
});
// แคชไบต์ภาพสปอนเซอร์ (เจ้าของสั่ง ข้อ ค 2026-12-10): เก็บ ≤ 12 ภาพ นาน 10 นาที + รวมคำขอซ้อนที่มาพร้อมกันเป็นคำขอเดียว ; หลังบ้านแก้สปอนเซอร์ → ล้างแคชทันที (clearSponsorCache)
const imgCache = new Map(), imgInflight = new Map(), IMG_TTL = 10 * 60 * 1000, IMG_MAX = 12;
async function sponsorImg(id) {
  const hit = imgCache.get(id); if (hit && Date.now() - hit.t < IMG_TTL) return hit.v;
  if (imgInflight.has(id)) return imgInflight.get(id);
  const p = (async () => { await ensureSponsorTable(); const r = await query('SELECT mime, data FROM game_sponsors WHERE id = $1 AND enabled', [id]); const v = r.rows[0] ? { mime: r.rows[0].mime, data: r.rows[0].data } : null;
    if (v) { imgCache.set(id, { t: Date.now(), v }); while (imgCache.size > IMG_MAX) imgCache.delete(imgCache.keys().next().value); } else imgCache.delete(id); return v; })();
  imgInflight.set(id, p); try { return await p; } finally { imgInflight.delete(id); }
}
router.get('/sponsors/:id/img', async (req, res) => {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) return res.status(404).end();
    const v = await sponsorImg(req.params.id);
    if (!v) return res.status(404).end();
    res.set({ 'Content-Type': v.mime, 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' }); res.end(v.data);
  } catch (err) { console.error('GET sponsor img error:', err.message); res.status(500).end(); }
});

// ---- ตัวจำกัดจำนวนครั้งต่อ IP (ทุกครั้งที่ล็อกอินต้องยิงตรวจกับ LINE) ----
const hits = new Map(); const WINDOW = 10 * 60 * 1000, MAX = 40;
function limited(ip) { const now = Date.now(), l = (hits.get(ip) || []).filter((t) => now - t < WINDOW); l.push(now); hits.set(ip, l); return l.length > MAX; }

// จดว่าผู้เล่นคนนี้เข้าเกมวันนี้ (เวลาไทย) — เขียนฐานข้อมูลวันละครั้งต่อคนต่อเซิร์ฟเวอร์เท่านั้น (จำไว้ในหน่วยความจำ) ล้มเหลวไม่กระทบการเล่น
const dayNoted = new Map();
async function noteDay(pid) {
  try {
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10); if (dayNoted.get(pid) === today) return; dayNoted.set(pid, today); if (dayNoted.size > 5000) dayNoted.clear();
    await query("INSERT INTO game_login_days (player_id, day) VALUES ($1, (now() AT TIME ZONE 'Asia/Bangkok')::date) ON CONFLICT DO NOTHING", [pid]);
  } catch (e) { dayNoted.delete(pid); console.error('[game] noteDay error:', e.message); }
}
const publicPlayer = (p) => ({ name: p.name || 'ผู้เล่น', picture: p.picture_url || null });
function readPlayer(req) {
  const t = req.cookies && req.cookies[COOKIE]; if (!t) return null;
  try { const p = jwt.verify(t, JWT_KEY()); return p && p.kind === 'game' && /^[0-9a-f-]{36}$/i.test(String(p.pid)) ? p : null; } catch (e) { return null; }
}
function setCookie(req, res, pid) {
  res.cookie(COOKIE, jwt.sign({ pid, kind: 'game' }, JWT_KEY(), { expiresIn: '90d' }), { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 90 * 24 * 60 * 60 * 1000 });
}

// ค่าสาธารณะให้หน้าเกม (LIFF ID ไม่ใช่ความลับ)
router.get('/config', (req, res) => { res.json({ liffId: cfg().liffId, loginReady: !!cfg().loginId }); });

// ช่วงทดสอบจำกัดจำนวนผู้เล่น (เจ้าของสั่ง 2026-12-11 เปิดจริง 28 ธ.ค.): ตั้งที่หลังบ้าน app_settings.game_player_cap = { cap: จำนวน|null, msg } — ครบแล้วผู้เล่นใหม่เข้าไม่ได้ (ผู้เล่นเดิมเข้าได้ปกติ) ; ว่าง/ไม่ตั้ง = ไม่จำกัด
const CAP_MSG = 'ตอนนี้เปิดให้ทดสอบครบจำนวนแล้ว ขอบคุณที่สนใจนะครับ — ติดตามประกาศเปิดให้เล่นจริงได้ที่ OA';
async function readCap() {
  const r = await query("SELECT value FROM app_settings WHERE key = 'game_player_cap'"), v = (r.rows[0] && r.rows[0].value) || {}, n = Math.floor(Number(v.cap));
  return { cap: Number.isFinite(n) && n > 0 ? n : null, since: v.since || null, msg: String(v.msg || '').trim().slice(0, 300) || CAP_MSG };   // since = เวลาที่เริ่มนับ "ผู้เล่นใหม่" (ไม่นับผู้เล่นที่มีอยู่ก่อนหน้านั้น — เจ้าของสั่ง 2026-12-11)
}
async function countNew(since) {
  const c = since ? await query('SELECT count(*)::int AS n FROM game_players WHERE created_at >= $1', [since]) : await query('SELECT count(*)::int AS n FROM game_players');
  return (c.rows[0] && c.rows[0].n) || 0;
}
router.post('/login', async (req, res) => {
  try {
    const { idToken, accessToken } = req.body || {};
    const useId = typeof idToken === 'string' && idToken, useAccess = !useId && typeof accessToken === 'string' && accessToken;   // ปกติใช้ ID token ; ไม่มีก็ใช้ Access token แทน
    if (!useId && !useAccess) return res.status(400).json({ error: 'ไม่พบข้อมูลยืนยันตัวตนจาก LINE' });
    if (limited(req.ip)) return res.status(429).json({ error: 'ลองบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่' });
    let info; try { info = useId ? await line.verifyIdToken(idToken, cfg().loginId) : await line.verifyAccessToken(accessToken, cfg().loginId); } catch (e) { return res.status(401).json({ error: 'ยืนยันตัวตนกับ LINE ไม่สำเร็จ ลองเปิดจากเมนูไลน์อีกครั้ง' }); }
    await ensureTable();
    { const { cap, since, msg } = await readCap(); if (cap) { const ex = await query('SELECT 1 FROM game_players WHERE line_user_id = $1', [info.lineUserId]); if (!ex.rows.length && (await countNew(since)) >= cap) return res.status(403).json({ error: msg, full: true }); } }   // ผู้เล่นใหม่เกินจำนวนที่กำหนด → ปฏิเสธ (ผู้เล่นเดิมผ่าน)
    const name = String(info.name || '').slice(0, 60), pic = line.safePictureUrl(info.picture);
    const r = await query(`INSERT INTO game_players (line_user_id, name, picture_url) VALUES ($1, $2, $3)
      ON CONFLICT (line_user_id) DO UPDATE SET name = EXCLUDED.name, picture_url = COALESCE(EXCLUDED.picture_url, game_players.picture_url), last_login_at = now()
      RETURNING id, name, picture_url, status`, [info.lineUserId, name, pic]);
    const p = r.rows[0];
    if (!p || p.status !== 'active') return res.status(403).json({ error: 'บัญชีนี้ถูกระงับการใช้งาน' });
    setCookie(req, res, p.id); await noteDay(p.id);
    res.json({ ok: true, player: publicPlayer(p) });
  } catch (err) { console.error('POST /api/game/login error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์ ลองใหม่อีกครั้ง' }); }
});

// ---- Code ID (เจ้าของสั่ง 2026-12-20): 6 หลัก ตัวเลขปนอักษร สุ่ม ไม่ซ้ำ ออกให้อัตโนมัติ แก้ไม่ได้ ; ดูได้เฉพาะเจ้าของบัญชีที่ล็อกอินอยู่ ----
// ตัดตัวที่อ่านสับสน (0 O 1 I L) ออก • ใครรู้รหัสเข้าบัญชีนั้นได้ จึงจำกัดจำนวนครั้งที่ลองทั้งต่อ IP และรวมทั้งระบบ
const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', CODE_LEN = 6;
const newCode = () => Array.from({ length: CODE_LEN }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join('');
router.get('/link-code', rl('linkcode', 30), async (req, res) => {
  try {
    const t = requirePlayer(req, res); if (!t) return;
    await ensureTable();
    for (let i = 0; i < 5; i++) {
      const r = await query("SELECT link_code FROM game_players WHERE id = $1 AND status = 'active'", [t.pid]);
      if (!r.rows[0]) return res.status(401).json({ error: 'ยังไม่ได้ล็อกอิน' });
      if (r.rows[0].link_code) return res.json({ code: r.rows[0].link_code });
      try { await query('UPDATE game_players SET link_code = $2 WHERE id = $1 AND link_code IS NULL', [t.pid, newCode()]); } catch (e) { if (e.code !== '23505') throw e; }   // ชนกับของคนอื่น → สุ่มใหม่
    }
    res.status(500).json({ error: 'ออกรหัสไม่สำเร็จ ลองใหม่อีกครั้ง' });
  } catch (err) { console.error('GET /api/game/link-code error:', err.message); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์' }); }
});
let codeTries = [];   // นับครั้งลองรหัสรวมทุก IP ในรอบ 10 นาที (กันบอทหลายเครื่องช่วยกันเดา)
router.post('/code-login', rl('codelogin', 10), async (req, res) => {
  try {
    const now = Date.now(); codeTries = codeTries.filter((x) => now - x < 10 * 60 * 1000); codeTries.push(now);
    if (codeTries.length > 300) return res.status(429).json({ error: 'ระบบมีการลองรหัสถี่ผิดปกติ กรุณารอสักครู่' });
    const code = String((req.body || {}).code || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (code.length !== CODE_LEN) return res.status(400).json({ error: 'Code ID ต้องมี 6 หลัก' });
    await ensureTable();
    const r = await query('SELECT id, name, picture_url, status FROM game_players WHERE link_code = $1', [code]);
    const p = r.rows[0];
    if (!p || p.status !== 'active') return res.status(401).json({ error: 'Code ID ไม่ถูกต้อง' });
    setCookie(req, res, p.id); await noteDay(p.id);
    res.json({ ok: true, player: publicPlayer(p) });
  } catch (err) { console.error('POST /api/game/code-login error:', err.message); res.status(500).json({ error: 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์ ลองใหม่อีกครั้ง' }); }
});

// ต้องเชื่อมบัญชีก่อนเล่นทุกคน (เจ้าของสั่ง 2026-12-20): ยังไม่ล็อกอินและไม่ใช่ผู้ใช้เลขา/แอดมิน = หน้าต่างปิดเกม (ปุ่ม LINE / ช่อง Code ID)
const LOGIN_MSG = 'ต้องเชื่อมบัญชี LINE ก่อนเล่น — ล็อกอินด้วย LINE หรือใส่ Code ID ของคุณ (เปิดดูได้จากเมนู "อัปโหลดโปรไฟล์" ใน LINE)';
function gate(req) { let sec = null; try { sec = require('../auth').getUserFromReq(req); } catch (e) { sec = null; } return sec ? { player: null, closed: false, msg: '' } : { player: null, closed: true, msg: LOGIN_MSG }; }
router.get('/me', async (req, res) => {
  try {
    const t = readPlayer(req); if (!t) return res.json(gate(req));
    await ensureTable();
    const r = await query('SELECT id, name, picture_url, status FROM game_players WHERE id = $1', [t.pid]);
    const p = r.rows[0]; if (!p || p.status !== 'active') { res.clearCookie(COOKIE); return res.json(gate(req)); }
    noteDay(p.id); res.json({ player: publicPlayer(p) });   /* ผู้เล่นที่ล็อกอินค้างไว้แล้วเปิดเกมอีกวัน ก็นับว่าเข้าเกมวันนั้น */
  } catch (err) { console.error('GET /api/game/me error:', err); res.json({ player: null }); }
});

/* เพลงต้อนรับ : เปิดให้ทุกคน (สวิตช์หลังบ้าน) หรือผู้เล่นคนนี้อยู่ในรายชื่อทดลอง */
router.get('/welcome', async (req, res) => {
  try {
    const f = await query("SELECT value FROM app_settings WHERE key = 'sim_flags'"); if (f.rows[0] && f.rows[0].value && f.rows[0].value.welcomeSound === true) return res.json({ on: true });
    const t = readPlayer(req); if (!t) return res.json({ on: false });
    const r = await query("SELECT value FROM app_settings WHERE key = 'welcome_testers'"), list = ((r.rows[0] && r.rows[0].value) || []).map((x) => String(x).toLowerCase()); if (!list.length) return res.json({ on: false });
    const p = (await query('SELECT id, name FROM game_players WHERE id = $1', [t.pid])).rows[0]; res.json({ on: !!p && (list.includes(String(p.id).toLowerCase()) || list.includes(String(p.name).trim().toLowerCase())) });
  } catch (err) { console.error('GET /api/game/welcome error:', err.message); res.json({ on: false }); }
});

router.post('/logout', (req, res) => { res.clearCookie(COOKIE); res.json({ ok: true }); });

// ---- webhook ของ OA เกม ----
const seen = new Map();
function alreadySeen(id) { if (!id) return false; const now = Date.now(); for (const [k, t] of seen) if (now - t > 30 * 60 * 1000) seen.delete(k); if (seen.has(id)) return true; seen.set(id, now); return false; }
const WELCOME = 'ขอบคุณที่มาร่วมเป็นส่วนหนึ่งกับเราในการทดสอบระบบเกม Aqua Farm Simulator 🌊🦐\n\nกดเมนูด้านล่าง "เข้าเล่นเกม" ได้เลยครับ\n\nเล่นแล้วรบกวนช่วยแชร์ประสบการณ์การเล่นให้เราด้วยนะครับ — บอกได้ที่เมนู "ติชม/เสนอแนะ" ทุกความเห็นช่วยให้เกมดีขึ้น 🙏\nและอย่าลืมกด "อัปโหลดโปรไฟล์" บอกเราว่าคุณคือใคร จะได้ปรับเกมให้เหมาะกับคุณครับ';   // ข้อความต้อนรับช่วงทดสอบ (เจ้าของสั่ง 2026-12-11): ขอบคุณที่ร่วมทดสอบ + ขอให้แชร์ประสบการณ์ ; ส่งแบบ reply (ไม่นับโควต้า)
const ADS_ENABLED = false;   // เมนู "ลงโฆษณาในเกม" ปิดไว้ก่อน (เจ้าของสั่ง 2026-12-11) — กด/พิมพ์แล้วไม่ตอบ ; ตั้ง true + แก้ปุ่มใน gameRichMenu.js กลับเป็น message เมื่อพร้อมเปิด
const AD_INFO = 'สนใจลงโฆษณาในเกม Aqua Farm Simulator 📣\nโฆษณาจะแสดงให้ผู้เล่นเห็นตามช่วงอายุกุ้งและเวลาในเกม (ตรงกลุ่ม เช่น อาหารกุ้ง โปรไบโอติก แร่ธาตุ)\n\nส่งชื่อธุรกิจ สินค้า และช่วงอายุกุ้งที่ต้องการให้แสดง ทิ้งไว้ในแชทนี้ ทีมงานจะติดต่อกลับครับ';
const FALLBACK = 'กดเมนูด้านล่างเพื่อ "เข้าเล่นเกม" "อัปโหลดโปรไฟล์" "ติชม/เสนอแนะ" หรือ "ลงโฆษณาในเกม" ได้เลยครับ';
// พิมพ์ "1" = ขอลิงก์เข้าเกม (เจ้าของสั่ง 2026-12-20): สำหรับ iPad/คอมพิวเตอร์ที่ไม่เห็นริชเมนู
const GAME_URL = () => String(process.env.RENDER_EXTERNAL_URL || 'https://aquaconnect-sg.onrender.com').replace(/\/+$/, '') + '/sim';
const LINK_MSG = () => 'ลิงก์เข้าเกม Aqua Farm Simulator 🦐\n' + GAME_URL() + '\n\nถ้าเปิดในเบราว์เซอร์ (iPad/คอมพิวเตอร์) ระบบจะให้กรอก Code ID 6 หลัก — ดูได้จากเมนู "อัปโหลดโปรไฟล์" ใน LINE บนมือถือ แล้วกด "ดู Code ID ของฉัน"';
async function handleEvent(ev) {
  if (alreadySeen(ev.webhookEventId)) return;
  const token = cfg().token; if (!token || !ev.replyToken) return;
  if (ev.type === 'follow') return line.replyText(ev.replyToken, WELCOME, token);
  if (ev.type === 'message' && ev.message && ev.message.type === 'text') {
    const text = String(ev.message.text || '').trim();
    if (/โฆษณา|ads?\b|advert/i.test(text)) return ADS_ENABLED ? line.replyText(ev.replyToken, AD_INFO, token) : undefined;   // ปิดฟีเจอร์ลงโฆษณาชั่วคราว: ไม่ตอบอะไร
    if (text === '1' || text === '๑') return line.replyText(ev.replyToken, LINK_MSG(), token);
    return line.replyText(ev.replyToken, FALLBACK, token);
  }
}
router.post('/webhook', (req, res) => {
  const c = cfg();
  if (!c.secret || !line.verifySignature(req.rawBody, req.get('x-line-signature'), c.secret)) return res.status(401).end();   // ไม่ตั้ง secret หรือลายเซ็นไม่ตรง = ทิ้งทันที
  res.status(200).end();
  for (const ev of (req.body && req.body.events) || []) handleEvent(ev).catch((err) => console.error('[game-line] handleEvent error:', err.message));
});

// ---- สถิติการเล่น (เจ้าของสั่ง 2026-12-13 ใช้ประกอบการขอสปอนเซอร์): ประวัติเลือกสายพันธุ์/ชนิดกุ้ง + ออนไลน์พร้อมกันสูงสุดต่อวัน + สถานะเกมล่าสุดของผู้เล่นแต่ละคน ----
const SPECIES = { vannamei: 'กุ้งขาว', blacktiger: 'กุ้งกุลาดำ', mix: 'กุ้งขาวผสมก้ามกราม' };
let statsEnsured = null;
function ensureStats() {
  if (!statsEnsured) statsEnsured = ensureTable()
    .then(() => query('CREATE TABLE IF NOT EXISTS game_play_log (id bigserial PRIMARY KEY, player_id uuid REFERENCES game_players(id) ON DELETE SET NULL, kind text NOT NULL, species text, strain text, rai numeric, stock bigint, created_at timestamptz NOT NULL DEFAULT now())'))
    .then(() => query('CREATE INDEX IF NOT EXISTS game_play_log_kind_idx ON game_play_log (kind, created_at DESC)'))
    .then(() => query('CREATE TABLE IF NOT EXISTS game_visit_counts (player_id uuid NOT NULL REFERENCES game_players(id) ON DELETE CASCADE, day date NOT NULL, n int NOT NULL DEFAULT 0, PRIMARY KEY (player_id, day))'))   // จำนวนครั้งที่เข้าเกมต่อคนต่อวัน (เวลาไทย) — เริ่มนับ 2026-12-14 ; วันก่อนหน้ามีแค่ game_login_days (มาหรือไม่มา) นับเป็น 1 ครั้ง
    .then(() => query('ALTER TABLE game_visit_counts ENABLE ROW LEVEL SECURITY'))
    .then(() => query('CREATE TABLE IF NOT EXISTS game_play_time (player_id uuid NOT NULL REFERENCES game_players(id) ON DELETE CASCADE, day date NOT NULL, sec int NOT NULL DEFAULT 0, PRIMARY KEY (player_id, day))'))   /* เวลาที่เล่นจริง (วินาที) ต่อคนต่อวัน — สมุดบันทึกชั่วโมงบิน (เจ้าของสั่ง 2026-12-22) */
    .then(() => query('ALTER TABLE game_play_time ENABLE ROW LEVEL SECURITY'))
    .then(() => query('CREATE TABLE IF NOT EXISTS game_online_peak (day date PRIMARY KEY, peak int NOT NULL, at timestamptz NOT NULL DEFAULT now())'))
    .then(() => query('ALTER TABLE game_players ADD COLUMN IF NOT EXISTS last_status jsonb, ADD COLUMN IF NOT EXISTS last_status_at timestamptz'))
    .then(() => query('ALTER TABLE game_players ADD COLUMN IF NOT EXISTS bird_hit int'))
    .then(() => query('ALTER TABLE game_players ADD COLUMN IF NOT EXISTS bird_kill int'))   /* Ranking ยิงนก: นับโดน/ตาย สะสมสูงสุด (GREATEST) */
    .then(() => query('ALTER TABLE game_players ADD COLUMN IF NOT EXISTS best_age int'))   /* สถิติอายุกุ้งสูงสุดตลอดกาลของผู้เล่น (Ranking) ; น้ำหนักกุ้งในบ่ออ่านจาก last_status.biomassKg (น้ำหนักปัจจุบัน) */
    .then(() => query('CREATE TABLE IF NOT EXISTS game_funnel (player_id uuid NOT NULL REFERENCES game_players(id) ON DELETE CASCADE, step text NOT NULL, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (player_id, step))')).then(() => query('ALTER TABLE game_funnel ENABLE ROW LEVEL SECURITY'))
    .then(() => query('ALTER TABLE game_play_log ENABLE ROW LEVEL SECURITY')).then(() => query('ALTER TABLE game_online_peak ENABLE ROW LEVEL SECURITY'))
    .catch((e) => { statsEnsured = null; throw e; });
  return statsEnsured;
}
// เกมส่งมาตอน "เริ่มเกม" (kind=start: ชนิดกุ้ง) และตอน "เรียกรถปล่อยลูกกุ้ง" (kind=stock: สายพันธุ์) — เฉพาะผู้เล่นที่ล็อกอิน (แอดมินทดสอบ/ผู้เล่นทดลองไม่นับ)
// นับ "การเข้าเล่นเกม 1 ครั้ง" = เปิดหน้าเกมแล้วรู้ตัวผู้เล่น 1 ครั้ง (ผู้ชมฟาร์ม/แอดมินไม่นับ — ฝั่งเกมไม่เรียก) ; กันรีเฟรชรัว: คนเดิมภายใน 60 วินาทีนับครั้งเดียว
const visitLast = new Map();
router.post('/visit', rl('visit', 60), async (req, res) => {
  try {
    const t = requirePlayer(req, res); if (!t) return; const now = Date.now(), last = visitLast.get(t.pid) || 0; if (now - last < 60000) return res.json({ ok: true, counted: false });
    visitLast.set(t.pid, now); if (visitLast.size > 5000) visitLast.clear();
    await ensureStats(); await query("INSERT INTO game_visit_counts (player_id, day, n) VALUES ($1, (now() AT TIME ZONE 'Asia/Bangkok')::date, 1) ON CONFLICT (player_id, day) DO UPDATE SET n = game_visit_counts.n + 1", [t.pid]);
    await query('UPDATE game_players SET last_login_at = now() WHERE id = $1', [t.pid]);   /* เข้าเกมด้วย session เดิมก็นับว่าเห็นล่าสุด (2026-12-28) */
    query('UPDATE game_broadcast_sends SET returned_at = now() WHERE player_id = $1 AND returned_at IS NULL', [t.pid]).catch(() => {});   // เข้าเกมหลังได้รับข้อความจากหลังบ้าน
    res.json({ ok: true, counted: true }); gameCredits.onLogin(t.pid);
  } catch (e) { console.error('POST /api/game/visit error:', e.message); res.json({ ok: false }); }
});
// เวลาเล่นสะสม (สมุดบันทึกชั่วโมงบิน): เกมส่งทุก ~60 วินาทีขณะเปิดหน้าเกมและไม่ได้ซ่อนแท็บ ; กันโกง/กันรัว = ห่างกันอย่างน้อย 45 วินาที และบวกไม่เกิน 60 วินาทีต่อครั้ง
const ptLast = new Map();
router.post('/playtime', rl('playtime', 60), async (req, res) => {
  try {
    const t = requirePlayer(req, res); if (!t) return; const now = Date.now(), last = ptLast.get(t.pid) || 0; if (now - last < 45000) return res.json({ ok: true, counted: false });
    ptLast.set(t.pid, now); if (ptLast.size > 5000) ptLast.clear(); const sec = Math.max(1, Math.min(60, Math.round(Number((req.body || {}).sec) || 60)));
    await ensureStats(); await query("INSERT INTO game_play_time (player_id, day, sec) VALUES ($1, (now() AT TIME ZONE 'Asia/Bangkok')::date, $2) ON CONFLICT (player_id, day) DO UPDATE SET sec = game_play_time.sec + $2", [t.pid, sec]);
    res.json({ ok: true, counted: true }); creditPlay(t.pid);
  } catch (e) { console.error('POST /api/game/playtime error:', e.message); res.json({ ok: false }); }
});
// ประวัติการเล่นของผู้เล่นเอง: จำนวนครั้งที่เข้าเกม • เวลารวม • จำนวนวันที่เล่น • วันแรก/ล่าสุด ; missions = อนาคต (แต่ละมิชชันจะบอกอันดับของผู้เล่น)
router.get('/logbook', async (req, res) => {
  try {
    const t = requirePlayer(req, res); if (!t) return; await ensureStats();
    const r = await query("SELECT (SELECT COALESCE(sum(n), 0)::int FROM game_visit_counts WHERE player_id = $1) AS visits, (SELECT COALESCE(sum(sec), 0)::int FROM game_play_time WHERE player_id = $1) AS sec, (SELECT count(*)::int FROM game_login_days WHERE player_id = $1) AS days, (SELECT to_char(min(day), 'YYYY-MM-DD') FROM game_login_days WHERE player_id = $1) AS first_day, (SELECT to_char(max(day), 'YYYY-MM-DD') FROM game_login_days WHERE player_id = $1) AS last_day", [t.pid]);
    const x = r.rows[0] || {}; res.json({ visits: x.visits || 0, playSec: x.sec || 0, days: x.days || 0, firstDay: x.first_day || null, lastDay: x.last_day || null, missions: [] });
  } catch (e) { console.error('GET /api/game/logbook error:', e.message); res.status(500).json({ error: 'โหลดประวัติการเล่นไม่สำเร็จ' }); }
});
// อัปเดตอันดับทุก 2 ชั่วโมง (ไม่เรียลไทม์ — เจ้าของสั่ง 2026-12-22): ดึงข้อมูลผู้เล่นทั้งหมดครั้งเดียวแล้วจำไว้ ผู้เล่นทุกคนอ่านจากชุดเดียวกัน (ลดภาระฐานข้อมูลที่จำกัดสาย) ; น้ำหนักกุ้งในบ่อ = น้ำหนักปัจจุบันของทุกคน (last_status.biomassKg) ไม่ใช่สถิติสูงสุดตลอดกาล
const RANK_TTL = 1 * 60 * 60 * 1000;   /* เจ้าของสั่งเปลี่ยนจาก 2 ชม. เป็น 1 ชม. (2026-12-22) ให้ผู้เล่นอยากกลับมาดูสถิติตัวเอง */ let rankSnap = null, rankBusy = null;
async function rankSnapshot() {
  if (rankSnap && Date.now() - rankSnap.at < RANK_TTL) return rankSnap; if (rankBusy) return rankBusy;
  rankBusy = (async () => {
    await ensureStats();
    const r = await query("WITH vis AS (SELECT player_id, sum(n)::bigint v FROM game_visit_counts GROUP BY 1), pt AS (SELECT player_id, sum(sec)::bigint s FROM game_play_time GROUP BY 1) SELECT p.id, COALESCE(vis.v, 0) AS visits, COALESCE(pt.s, 0) AS sec, CASE WHEN jsonb_typeof(p.last_status->'age') = 'number' AND (jsonb_typeof(p.last_status->'biomassKg') IS DISTINCT FROM 'number' OR (p.last_status->>'biomassKg')::numeric > 0) THEN (p.last_status->>'age')::numeric ELSE 0 END AS age, COALESCE(p.bird_hit, 0) AS bhit, CASE WHEN jsonb_typeof(p.last_status->'crops') = 'number' THEN (p.last_status->>'crops')::numeric ELSE 0 END AS crops, COALESCE(p.bird_kill, 0) AS bkill, CASE WHEN jsonb_typeof(p.last_status->'biomassKg') = 'number' THEN (p.last_status->>'biomassKg')::numeric ELSE 0 END AS kg FROM game_players p LEFT JOIN vis ON vis.player_id = p.id LEFT JOIN pt ON pt.player_id = p.id WHERE p.status = 'active' LIMIT 50000");
    const rows = new Map(); r.rows.forEach((x) => rows.set(String(x.id), { visits: Number(x.visits), playSec: Number(x.sec), bestAge: Number(x.age), biomassKg: Number(x.kg), birdHit: Number(x.bhit), birdKill: Number(x.bkill), crops: Number(x.crops) }));
    /* เครดิตในเกมสะสม (2026-12-27) ; อ่านแยกต่างหาก พลาดแล้วอันดับหัวข้ออื่นยังทำงาน */
    rows.forEach((v) => { v.credits = 0; });
    try {
      await gameCredits.ensure();
      (await query('SELECT player_id, sum(amount)::bigint AS c FROM game_credit_ledger WHERE rule_id NOT LIKE \'test:%\' GROUP BY 1')).rows.forEach((x) => { const v = rows.get(String(x.player_id)); if (v) v.credits = Number(x.c); });
    } catch (e) { console.error('rank credits error:', e.message); }
    rankSnap = { at: Date.now(), rows }; return rankSnap;
  })().finally(() => { rankBusy = null; });
  return rankBusy;
}
const RANK_TOPICS = [['visits', 'จำนวนครั้งที่เข้าเกม', 'ครั้ง'], ['playSec', 'เวลาในเกม', 'วินาที'], ['bestAge', 'อายุกุ้งปัจจุบันสูงสุด', 'วัน'], ['biomassKg', 'น้ำหนักกุ้งในบ่อสูงสุด', 'กก.'], ['birdHit', '🎯 ยิงนกแม่นที่สุด', 'ครั้ง'], ['crops', '🦐 จำนวนครอปที่จับแล้ว', 'ครอป'], ['credits', '💰 เครดิตในเกมสะสม', 'เครดิต']];   // เพิ่มหัวข้อ: เพิ่มคอลัมน์ในคิวรีด้านบน + บรรทัดนี้
function denseRank(snap, key, mine) { const s = new Set(); snap.rows.forEach((v) => { if (v[key] > mine) s.add(v[key]); }); return 1 + s.size; }   /* คะแนนเท่ากันอันดับเดียวกัน อันดับถัดไปไม่ข้าม */
// MISSION FAILED รายคน (เจ้าของสั่ง 2026-12-23) : 1 รุ่นเลี้ยง (key = เวลาเริ่มรุ่น) นับครั้งเดียว ; ใช้หลังบ้านเท่านั้น
let mfReady = null;
function ensureFails() {
  if (!mfReady) mfReady = ensureStats()
    .then(() => query("CREATE TABLE IF NOT EXISTS game_mission_fails (player_id uuid NOT NULL REFERENCES game_players(id) ON DELETE CASCADE, cycle text NOT NULL, survival numeric, cause text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (player_id, cycle))"))
    .then(() => query('ALTER TABLE game_mission_fails ENABLE ROW LEVEL SECURITY'))
    .catch((e) => { mfReady = null; throw e; });
  return mfReady;
}
router.post('/mission-failed', rl('mission-failed', 20), async (req, res) => {
  try {
    const t = requirePlayer(req, res); if (!t) return; const b = req.body || {}, cycle = String(b.key == null ? '' : b.key).slice(0, 40), sv = Number(b.survival);
    if (!cycle) return res.status(400).json({ error: 'ข้อมูลไม่ครบ' });
    await ensureFails(); await query('INSERT INTO game_mission_fails (player_id, cycle, survival, cause) VALUES ($1, $2, $3, $4) ON CONFLICT (player_id, cycle) DO NOTHING', [t.pid, cycle, Number.isFinite(sv) && sv >= 0 && sv <= 100 ? sv : null, String(b.cause || '').slice(0, 60)]);
    res.json({ ok: true });
  } catch (e) { console.error('POST /api/game/mission-failed error:', e.message); res.status(500).json({ error: 'บันทึกไม่สำเร็จ' }); }
});
router.failTop = async (n) => {
  await ensureFails();
  const r = await query('SELECT player_id AS id, count(*)::int AS times, max(created_at) AS last_at, (array_agg(survival ORDER BY created_at DESC))[1] AS survival, (array_agg(cause ORDER BY created_at DESC))[1] AS cause, sum(count(*)) OVER ()::int AS all_times, count(*) OVER ()::int AS players FROM game_mission_fails GROUP BY player_id ORDER BY times DESC, last_at DESC LIMIT $1', [n]);
  return { times: r.rows[0] ? r.rows[0].all_times : 0, players: r.rows[0] ? r.rows[0].players : 0, top: r.rows.map((x) => ({ id: x.id, times: x.times, lastAt: x.last_at, survival: x.survival == null ? null : Number(x.survival), cause: x.cause || '' })) };
};
router.rankTop = async (n) => {   // หลังบ้าน: 10 อันดับแรกของแต่ละหัวข้อ (ชุดข้อมูลเดียวกับที่ผู้เล่นเห็น)
  const snap = await rankSnapshot(), all = Array.from(snap.rows.entries());
  return { updatedAt: new Date(snap.at).toISOString(), total: snap.rows.size, everyHours: RANK_TTL / 3600000, topics: RANK_TOPICS.map(([key, title, unit]) => ({ key, title, unit, top: all.filter(([, v]) => v[key] > 0).sort((a, b) => b[1][key] - a[1][key]).slice(0, n).map(([id, v]) => ({ id, value: v[key], rank: denseRank(snap, key, v[key]) })) })) };
};
router.get('/ranking', async (req, res) => {
  try {
    const t = requirePlayer(req, res); if (!t) return; const snap = await rankSnapshot(), me = snap.rows.get(String(t.pid));
    res.json({ total: snap.rows.size, updatedAt: new Date(snap.at).toISOString(), everyHours: RANK_TTL / 3600000, inSnapshot: !!me, topics: RANK_TOPICS.map(([key, title, unit]) => { const v = me ? me[key] : 0; let top = 0; snap.rows.forEach((x) => { if (x[key] > top) top = x[key]; }); return { key, title, unit, value: v, top, rank: me && v > 0 ? denseRank(snap, key, v) : null }; }) });
  } catch (e) { console.error('GET /api/game/ranking error:', e.message); res.status(500).json({ error: 'โหลดอันดับไม่สำเร็จ' }); }
});
/* ผู้เล่น หรือแอดมิน (ไม่มีบัญชีผู้เล่น) สำหรับทดลองเครดิต */
async function creditPid(req) {
  const t = readPlayer(req); if (t) return t.pid;
  const au = require('../auth').getUserFromReq(req); if (!au) return null;
  const r = await query("SELECT is_admin FROM users WHERE id = $1 AND status = 'active'", [au.id]); return r.rows[0] && r.rows[0].is_admin ? gameCredits.ADMIN : null;
}
/* เครดิตในเกม: ครบชั่วโมง + อันดับ (เรียกจาก /playtime) • ยอดคงเหลือ • เหตุการณ์จากตัวเกม */
async function creditPlay(pid) {
  try {
    const r = await query("SELECT sec FROM game_play_time WHERE player_id = $1 AND day = (now() AT TIME ZONE 'Asia/Bangkok')::date", [pid]), snap = await rankSnapshot(), me = snap.rows.get(String(pid)), ranks = {};
    if (me) RANK_TOPICS.forEach(([k]) => { if (k !== 'credits' && k !== 'crops' && me[k] > 0) ranks[k] = denseRank(snap, k, me[k]); });
    await gameCredits.onPlay(pid, Number(r.rows[0] && r.rows[0].sec) || 0, ranks);
  } catch (e) { console.error('game credit play:', e.message); }
}
/* หักเครดิตคนที่ไม่เข้าเกม : ตรวจทุกชั่วโมง (คิดตามวัน จึงไม่หักซ้ำ และตามเก็บวันที่เซิร์ฟเวอร์หลับ) */
const idleRun = () => gameCredits.idleSweep().catch((e) => console.error('game credit idle:', e.message));
setTimeout(idleRun, 120000).unref(); setInterval(idleRun, 3600000).unref();
router.get('/credits', async (req, res) => {
  try { const pid = await creditPid(req); if (!pid) return res.status(401).json({ error: 'ยังไม่ได้ล็อกอิน' }); const out = await gameCredits.balance(pid), idleLost = out.on ? await gameCredits.idleNotice(pid) : 0; res.json(idleLost ? { ...out, idleLost } : out); }
  catch (e) { console.error('GET /api/game/credits error:', e.message); res.status(500).json({ error: 'โหลดเครดิตไม่สำเร็จ' }); }
});
/* สิทธิ์เพิ่มบ่อเลี้ยง : แอดมินได้เสมอ • ผู้เล่นต้องถูกติ๊กที่หลังบ้าน (app_settings 'multi_pond') */
router.get('/farm-perm', async (req, res) => {
  const none = { morePonds: false, farmManager: false };
  try { const pid = await creditPid(req); if (!pid) return res.json(none); if (pid === gameCredits.ADMIN) return res.json({ morePonds: true, farmManager: true });
    const r = await query("SELECT key, value FROM app_settings WHERE key IN ('multi_pond', 'farm_manager')"), has = (k) => r.rows.some((x) => x.key === k && ((x.value && x.value.ids) || []).includes(String(pid)));
    res.json({ morePonds: has('multi_pond'), farmManager: has('farm_manager') }); }
  catch (e) { console.error('GET /api/game/farm-perm error:', e.message); res.json(none); }
});
router.get('/dog-gift', async (req, res) => {
  try { const pid = await creditPid(req); if (!pid) return res.status(401).json({ error: 'ยังไม่ได้ล็อกอิน' }); res.json({ ready: (await gameCredits.dogGift(pid, false)).ready }); }
  catch (e) { console.error('GET /api/game/dog-gift error:', e.message); res.json({ ready: false }); }
});
router.post('/dog-gift', rl('credit', 900), async (req, res) => {
  try { const pid = await creditPid(req); if (!pid) return res.status(401).json({ error: 'ยังไม่ได้ล็อกอิน' }); const got = (await gameCredits.dogGift(pid, true)).got; res.json({ got, balance: got ? (await gameCredits.balance(pid)).balance : undefined }); }
  catch (e) { console.error('POST /api/game/dog-gift error:', e.message); res.json({ got: 0 }); }
});
router.post('/credit-event', rl('credit', 900), async (req, res) => {
  try { const pid = await creditPid(req); if (!pid) return res.status(401).json({ error: 'ยังไม่ได้ล็อกอิน' }); const got = await gameCredits.fromGame(pid, req.body); res.json({ got, balance: got ? (await gameCredits.balance(pid)).balance : undefined }); }
  catch (e) { console.error('POST /api/game/credit-event error:', e.message); res.json({ got: 0 }); }
});
/* ขั้นตอนของผู้เล่นใหม่ (เจ้าของสั่ง 2026-12-28) : บันทึกครั้งแรกที่ถึงแต่ละขั้น */
const FUNNEL = [['load', 'เปิดหน้าเกมได้'], ['enter', 'ผ่านหน้าโหลด'], ['save', 'กดบันทึกชื่อฟาร์ม'], ['start', 'กดเริ่มเกม'], ['water', 'เอาน้ำเข้าบ่อ'], ['stock', 'ปล่อยลูกกุ้ง']];
const FUNNEL_SQL = `WITH t AS (SELECT min(at) AS since FROM game_funnel), n AS (SELECT p.id FROM game_players p, t WHERE p.created_at >= t.since),
  m AS (SELECT n.id, max(array_position($1::text[], f.step)) AS top FROM n LEFT JOIN game_funnel f ON f.player_id = n.id GROUP BY n.id)
  SELECT (SELECT since FROM t) AS since, count(*)::int AS total, coalesce(array_agg(top) FILTER (WHERE top IS NOT NULL), '{}') AS tops FROM m`;
async function funnelSummary() {
  await ensureStats(); const r = (await query(FUNNEL_SQL, [FUNNEL.map((x) => x[0])])).rows[0];
  return { since: r.since, total: r.total, steps: FUNNEL.map((x, i) => ({ label: x[1], n: r.tops.filter((v) => v > i).length })) };
}
router.funnelSummary = funnelSummary;
router.post('/funnel', rl('funnel', 200), async (req, res) => {
  try {
    const t = requirePlayer(req, res); if (!t) return; const step = String((req.body || {}).step || ''); if (!FUNNEL.some((x) => x[0] === step)) return res.status(400).json({ ok: false });
    await ensureStats(); await query('INSERT INTO game_funnel (player_id, step) VALUES ($1, $2) ON CONFLICT DO NOTHING', [t.pid, step]); res.json({ ok: true });
  } catch (e) { console.error('POST /api/game/funnel error:', e.message); res.status(500).json({ ok: false }); }
});
router.post('/event', rl('event', 80), async (req, res) => {
  try {
    const t = requirePlayer(req, res); if (!t) return; const b = req.body || {}, kind = b.kind === 'stock' ? 'stock' : b.kind === 'start' ? 'start' : null;
    if (!kind || !Object.prototype.hasOwnProperty.call(SPECIES, b.species)) return res.status(400).json({ error: 'ข้อมูลไม่ถูกต้อง' });
    await ensureStats(); const rai = Number(b.rai), stock = Number(b.stock);
    await query("INSERT INTO game_play_log (player_id, kind, species, strain, rai, stock) SELECT id, $2, $3, $4, $5, $6 FROM game_players WHERE id = $1 AND status = 'active'", [t.pid, kind, b.species, kind === 'stock' ? String(b.strain || '').slice(0, 20) : null, Number.isFinite(rai) && rai > 0 && rai < 1000 ? rai : null, Number.isFinite(stock) && stock > 0 && stock < 1e9 ? Math.round(stock) : null]);
    res.json({ ok: true });
  } catch (err) { console.error('POST /api/game/event error:', err.message); res.status(500).json({ error: 'บันทึกไม่สำเร็จ' }); }
});
// สรุปสถานะเกมล่าสุดของผู้เล่น (เกมเซฟไว้ในเครื่องผู้เล่นเอง เซิร์ฟเวอร์ไม่มีเซฟ → เกมส่งสรุปสั้น ๆ มาทุก ~3 นาทีตอนเล่น) ให้แอดมินกดชื่อดูในหน้าผู้เล่นเกม
router.post('/status', rl('status', 80), async (req, res) => {
  try {
    const t = requirePlayer(req, res); if (!t) return; const b = req.body || {}, clip = (v, n) => String(v == null ? '' : v).slice(0, n), num = (v, max) => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? Math.min(max, Math.round(x * 100) / 100) : null; };
    const crops = Math.round(num(b.crops, 9999) || 0);   /* จำนวนครอปที่จับแล้ว (เก็บค่าสูงสุด ไม่ถอยหลังเมื่อเริ่มเกมใหม่) */
    const st = { farm: clip(b.farm, 40), species: Object.prototype.hasOwnProperty.call(SPECIES, b.species) ? b.species : null, strain: clip(b.strain, 20), rai: num(b.rai, 1000), stock: num(b.stock, 1e9), age: num(b.age, 9999), alive: num(b.alive, 1e9), water: num(b.water, 20), spent: num(b.spent, 1e10), stocked: !!b.stocked, gameDays: num(b.gameDays, 99999), biomassKg: num(b.biomassKg, 1e7) || 0 }, bHit = Math.round(num(b.birdHit, 1e7) || 0), bKill = Math.round(num(b.birdKill, 1e7) || 0);
    await ensureStats(); await query("UPDATE game_players SET last_status = $2::jsonb || jsonb_build_object('crops', GREATEST(CASE WHEN jsonb_typeof(last_status->'crops') = 'number' THEN (last_status->>'crops')::numeric ELSE 0 END, $6::int)), last_status_at = now(), best_age = GREATEST(COALESCE(best_age, 0), $3::int), bird_hit = GREATEST(COALESCE(bird_hit, 0), $4::int), bird_kill = GREATEST(COALESCE(bird_kill, 0), $5::int) WHERE id = $1 AND status = 'active'", [t.pid, JSON.stringify(st), Math.round(st.age || 0), bHit, bKill, crops]);
    res.json({ ok: true });
  } catch (err) { console.error('POST /api/game/status error:', err.message); res.status(500).json({ error: 'บันทึกไม่สำเร็จ' }); }
});
// รายงานประสิทธิภาพจากเครื่องผู้เล่น (FPS/เวลาโหลด/อุปกรณ์แบบหยาบ/เวลาตอบ API) — เฉพาะผู้เล่นที่ล็อกอิน ไม่นับแอดมิน
router.post('/perf', rl('perf', 40), async (req, res) => {
  try { let t = readPlayer(req), pid = t && t.pid; if (!t) {   // แอดมิน/เจ้าของ (เล่นผ่านบัญชีแอดมิน ไม่มีโปรไฟล์ผู้เล่น) ก็ส่งรายงานประสิทธิภาพของเครื่องตัวเองได้ (2026-12-15 ไล่ปัญหาสะดุด) — บันทึกเป็น player_id ว่าง
      const au = require('../auth').getUserFromReq(req); const ar = au ? await query("SELECT is_admin FROM users WHERE id = $1 AND status = 'active'", [au.id]) : null; if (!ar || !ar.rows[0] || !ar.rows[0].is_admin) { res.status(401).json({ error: 'ยังไม่ได้ล็อกอิน' }); return; } pid = null; }
    await require('../perfStats').recordClient(pid, req.body); res.json({ ok: true }); }
  catch (err) { console.error('POST /api/game/perf error:', err.message); res.status(500).json({ error: 'บันทึกไม่สำเร็จ' }); }
});
// ปัญหาจากเครื่องผู้เล่น (เปิด 3 มิติไม่ได้/หลุด/โหลดไม่เสร็จ) — รับได้แม้ยังไม่ล็อกอิน เพราะบางเคสคือเข้าเกมไม่ได้ ; จำกัดความถี่ต่อเครื่อง
router.post('/client-error', rl('client-error', 30), async (req, res) => {
  try { const t = readPlayer(req); await require('../clientErrors').record(t && t.pid, req.body); res.json({ ok: true }); }
  catch (err) { console.error('POST /api/game/client-error:', err.message); res.json({ ok: false }); }
});
router.clearSponsorCache = () => { sponsorCache = null; imgCache.clear(); };
router.PROFILE_STATUS = PROFILE_STATUS; router.PROFILE_EXP = PROFILE_EXP; router.FEEDBACK_KIND = FEEDBACK_KIND; router.readPlayer = readPlayer; router.ensureTable = ensureTable; router.ensureSponsorTable = ensureSponsorTable; router.SPONSOR_MAX = SPONSOR_MAX; router.SPLASH_SEC = SPLASH_SEC;
router.lineCfg = cfg; router.readCap = readCap; router.setCookie = setCookie; router.countNew = countNew; router.ensureStats = ensureStats; router.SPECIES = SPECIES;
module.exports = router;
