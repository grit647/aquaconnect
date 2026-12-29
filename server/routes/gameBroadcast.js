// ส่งข้อความ LINE ถึงผู้เล่นเกม (เจ้าของสั่ง 2026-12-23) — กรองตามจำนวนครั้งที่เข้าเล่นรวม (ตัวเลขเดียวกับตารางผู้เล่นหลังบ้าน)
// ติดตั้งใต้ /api/admin/game-broadcast (ผ่าน requireAdmin ของ admin.js แล้ว) ; ใช้ OA เกม (GAME_LINE_CHANNEL_ACCESS_TOKEN)
const express = require('express');
const { query } = require('../db');
const game = require('./game');

const router = express.Router();
const API = 'https://api.line.me/v2/bot/message';
const token = () => process.env.GAME_LINE_CHANNEL_ACCESS_TOKEN || '';
const MAX_LEN = 1000;

let ensured = null;
function ensure() {
  if (!ensured) ensured = game.ensureStats()
    .then(() => query('CREATE TABLE IF NOT EXISTS game_broadcasts (id bigserial PRIMARY KEY, message text NOT NULL, min_visits int, max_visits int, sent int NOT NULL, total int NOT NULL, created_at timestamptz NOT NULL DEFAULT now())'))
    .then(() => query('ALTER TABLE game_broadcasts ENABLE ROW LEVEL SECURITY'))
    .then(() => query('ALTER TABLE game_broadcasts ADD COLUMN IF NOT EXISTS recipients jsonb, ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS recipient_ids jsonb'))
    .then(() => query('CREATE TABLE IF NOT EXISTS game_broadcast_sends (player_id uuid PRIMARY KEY REFERENCES game_players(id) ON DELETE CASCADE, sent_at timestamptz NOT NULL DEFAULT now(), returned_at timestamptz)'))
    .then(() => query('ALTER TABLE game_broadcast_sends ENABLE ROW LEVEL SECURITY'))
    .catch((e) => { ensured = null; throw e; });
  return ensured;
}
// สถานะต่อคน = ครั้งส่งล่าสุด ; "กลับมาเล่นแล้ว" = เข้าเกมหลังส่ง (LINE ไม่บอกว่าอ่านแล้ว)
const markSent = (ids) => query('INSERT INTO game_broadcast_sends (player_id) SELECT unnest($1::uuid[]) ON CONFLICT (player_id) DO UPDATE SET sent_at = now(), returned_at = NULL', [ids]).catch((e) => console.error('admin game-broadcast mark:', e.message));
/* เคลียร์สถานะ "ส่งแล้ว" อัตโนมัติเมื่อครบ 3 วันแล้วยังไม่กลับเข้าเกม (เจ้าของสั่ง 2026-12-28) ; ประวัติการส่งยังอยู่ • คนที่กลับมาเล่นคงสถานะไว้ */
/* เห็นล่าสุด = ล็อกอิน LINE หรือวันที่เข้าเกมล่าสุด (คนที่เล่นต่อด้วย session เดิมไม่ได้ล็อกอินใหม่) */
const SEEN = "GREATEST(p.last_login_at, (SELECT max(v.day)::timestamp AT TIME ZONE 'Asia/Bangkok' FROM game_visit_counts v WHERE v.player_id = p.id))";
const STALE_SQL = "DELETE FROM game_broadcast_sends s USING game_players p WHERE p.id = s.player_id AND s.sent_at < now() - interval '3 days' AND s.returned_at IS NULL AND (" + SEEN + " IS NULL OR " + SEEN + " <= s.sent_at)";
async function statuses() {
  await query(STALE_SQL).catch((e) => console.error('admin game-broadcast stale:', e.message));
  const r = await query('SELECT s.player_id, s.sent_at, (s.returned_at IS NOT NULL OR ' + SEEN + ' > s.sent_at) AS returned FROM game_broadcast_sends s JOIN game_players p ON p.id = s.player_id');
  return new Map(r.rows.map((x) => [x.player_id, { sentAt: x.sent_at, returned: !!x.returned }]));
}
/* ส่งไปกี่รอบแล้ว และกี่รอบที่ยังไม่มีการเข้าเกมหลังส่ง (เจ้าของสั่ง 2026-12-28) นับจากประวัติการส่ง ไม่หายตอนเคลียร์สถานะ ; ประวัติเก่าเก็บแค่ชื่อ จับคู่เฉพาะชื่อที่ไม่ซ้ำ ; ไม่นับส่งทดสอบ */
function countSends(sends, players) {
  const byName = new Map(), seen = new Map(), out = new Map();
  players.forEach((p) => { const n = p.name || 'ผู้เล่น'; byName.set(n, byName.has(n) ? null : p.id); seen.set(p.id, p.seen ? new Date(p.seen).getTime() : 0); });
  sends.forEach((b) => { const at = new Date(b.created_at).getTime(), ids = b.recipient_ids || (b.recipients || []).map((n) => byName.get(n));
    ids.forEach((id) => { if (!id || !seen.has(id)) return; const x = out.get(id) || { sent: 0, silent: 0, lastAt: null }; x.sent++; if (seen.get(id) <= at) x.silent++; if (!x.lastAt || at > new Date(x.lastAt).getTime()) x.lastAt = b.created_at; out.set(id, x); }); });
  return out;
}
/* ประวัติแต่ละชุด : ใครกลับเข้าเกมหลังได้รับ / ใครยังเงียบ (เจ้าของสั่ง 2026-12-29) */
function replies(history, players) {
  const byId = new Map(), byName = new Map();
  players.forEach((p) => { const n = p.name || 'ผู้เล่น'; byId.set(p.id, { name: n, seen: p.seen ? new Date(p.seen).getTime() : 0 }); byName.set(n, byName.has(n) ? null : p.id); });
  return history.map((h) => {
    const at = new Date(h.created_at).getTime(), back = [], quiet = [], names = h.recipients || [];
    (h.recipient_ids || names.map((n) => byName.get(n))).forEach((id, i) => { const p = byId.get(id), name = names[i] || (p && p.name); if (!name) return; if (p && p.seen > at) back.push(name); else if (p) quiet.push(name); });
    const { recipient_ids: _ids, ...rest } = h; return { ...rest, back, quiet };
  });
}
async function sendCounts() {
  const s = (await query('SELECT created_at, recipients, recipient_ids FROM game_broadcasts WHERE NOT is_test')).rows;
  const p = (await query('SELECT p.id, p.name, ' + SEEN + ' AS seen FROM game_players p')).rows;
  return countSends(s, p);
}
// ประวัติการส่ง เก็บชื่อผู้รับ ณ ตอนส่ง (กดเคลียร์สถานะแล้วประวัติยังอยู่) ; บันทึกพลาดไม่ทำให้การส่งล้ม
const logSend = (text, min, max, sent, total, names, test, ids) => query('INSERT INTO game_broadcasts (message, min_visits, max_visits, sent, total, recipients, is_test, recipient_ids) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8::jsonb)', [text, min, max, sent, total, JSON.stringify(names), test, JSON.stringify(ids)]).catch((e) => console.error('admin game-broadcast log:', e.message));
const num = (v) => { const n = Math.floor(Number(v)); return v === '' || v == null || !Number.isFinite(n) || n < 0 ? null : n; };
async function recipients(min, max) {
  await ensure();
  const r = await query(`SELECT p.id, p.line_user_id AS uid, p.name, p.picture_url, COALESCE(t.visits, 0)::int AS visits FROM game_players p LEFT JOIN (
      SELECT COALESCE(d.player_id, v.player_id) AS pid, sum(COALESCE(v.n, 1))::int AS visits FROM game_login_days d FULL JOIN game_visit_counts v ON v.player_id = d.player_id AND v.day = d.day GROUP BY 1
    ) t ON t.pid = p.id
    WHERE p.status = 'active' AND ($1::int IS NULL OR COALESCE(t.visits, 0) >= $1) AND ($2::int IS NULL OR COALESCE(t.visits, 0) <= $2)
    ORDER BY COALESCE(t.visits, 0) DESC, p.name`, [min, max]);
  return r.rows.filter((x) => /^U[0-9a-f]{32}$/.test(x.uid));
}
async function lineGet(path) {
  const r = await fetch(API + path, { headers: { Authorization: 'Bearer ' + token() } });
  if (!r.ok) throw new Error('LINE ' + r.status);
  return r.json();
}
async function quota() {   // โควตาข้อความต่อเดือนของ OA เกม ; อ่านไม่ได้ = null
  try { const [q, c] = await Promise.all([lineGet('/quota'), lineGet('/quota/consumption')]); return { limit: q.type === 'limited' ? q.value : null, used: c.totalUsage }; } catch (e) { return null; }
}
async function push(path, body) {
  const r = await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify(body) });
  if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error('LINE ตอบ ' + r.status + (d.message ? ' — ' + d.message : '')); }
}
// วิธีติดตั้งเกมลงหน้าจอ (แนบท้ายข้อความเมื่อติ๊ก) — ส่งให้คนที่หลุด/เด้งบ่อย
const INSTALL_TEXT = [
  'ถ้าเกมหลุดหรือเด้งบ่อย ลองติดตั้งเกมลงหน้าจอมือถือครับ', '',
  'ขั้นแรก ดู Code ID ส่วนตัวของคุณก่อน (จดหรือคัดลอกไว้)', '1. เปิด LINE เข้าแชตของเกม', '2. กดเมนู "อัปโหลดโปรไฟล์"', '3. กด "🔑 ดู Code ID ของฉัน" จะได้รหัส 6 หลัก', '(รหัสนี้ใช้เข้าบัญชีของคุณ อย่าส่งให้คนอื่น)', '',
  'จากนั้นเปิดลิงก์นี้: https://aquaconnect-sg.onrender.com/sim?openExternalBrowser=1', '',
  'iPhone (ใช้ Safari)', '1. กดปุ่มแชร์ (สี่เหลี่ยมมีลูกศรขึ้น)', '2. เลือก "เพิ่มไปยังหน้าจอโฮม"', '3. กด "เพิ่ม"', '',
  'Android (ใช้ Chrome)', '1. กด ⋮ มุมขวาบน', '2. เลือก "ติดตั้งแอป" หรือ "เพิ่มลงในหน้าจอหลัก"', '3. กด "ติดตั้ง"', '',
  'เปิดเกมจากไอคอน Aqua Farm', 'ถ้าระบบให้เข้าสู่ระบบ ให้ใส่ Code ID 6 หลักที่จดไว้',
].join('\n');
/* การ์ดรูปเปิดตัว + ปุ่มเข้าเล่น (เจ้าของสั่ง 2026-12-28) ; เปลี่ยนรูป = ทับ public/brand/launch-card.jpg แล้วเพิ่ม ?v= (สัดส่วน 20:13) */
const CARD_IMG = 'https://aquaconnect-sg.onrender.com/brand/launch-card.jpg?v=3';
const CARD_TAG = '[การ์ดรูป + ปุ่มเข้าเล่นเกม]';
function cardMessage() {
  const action = { type: 'uri', label: '▶ เข้าเล่นเกม', uri: 'https://liff.line.me/' + game.lineCfg().liffId };
  return { type: 'flex', altText: 'Aqua Farm Simulator เปิดตัวแล้ว เข้าเล่นเกมได้เลย', contents: { type: 'bubble', size: 'giga',
    hero: { type: 'image', url: CARD_IMG, size: 'full', aspectRatio: '20:13', aspectMode: 'cover', action },
    footer: { type: 'box', layout: 'vertical', contents: [{ type: 'button', style: 'primary', color: '#2e7d32', action }] } } };
}
/* ข้อความ + การ์ดในครั้งเดียว LINE นับโควตา 1 ต่อคน */
const messagesOf = (t) => [].concat(t.text ? [{ type: 'text', text: t.text }] : [], t.card ? [cardMessage()] : []);
function textOf(b) {
  let t = String((b && b.message) || '').trim();
  const install = !!(b && b.install);
  const card = !!(b && b.card);
  if (!t && !install && !card) return { error: 'พิมพ์ข้อความก่อน' };
  if (t.length > MAX_LEN) return { error: 'ข้อความยาวเกิน ' + MAX_LEN + ' ตัวอักษร' };
  if (install) t += (t ? '\n\n' : '') + INSTALL_TEXT;
  if (b.link) t += '\n\n▶ เข้าเล่นเกม: https://liff.line.me/' + game.lineCfg().liffId;
  return { text: t, card, log: [t, card ? CARD_TAG : ''].filter(Boolean).join('\n') };
}
const fail = (res, what) => (err) => { console.error('admin game-broadcast ' + what + ':', err.message); if (!res.headersSent) res.status(500).json({ error: err.message.startsWith('LINE') ? err.message : 'ทำรายการไม่สำเร็จ' }); };

router.get('/', (req, res) => (async () => {
  const min = num(req.query.min), max = num(req.query.max), list = await recipients(min, max);
  const st = await statuses(), cnt = await sendCounts();
  const history = (await query('SELECT message, min_visits, max_visits, sent, total, created_at, recipients, recipient_ids, is_test FROM game_broadcasts ORDER BY id DESC LIMIT 50')).rows;
  const who = (await query('SELECT p.id, p.name, ' + SEEN + ' AS seen FROM game_players p')).rows;
  const safe = require('../line').safePictureUrl, students = await require('../students').ids();
  res.json({ installText: INSTALL_TEXT, ready: !!token(), count: list.length, players: list.map((x) => ({ student: students.has(String(x.id)), id: x.id, name: x.name || 'ผู้เล่น', picture: safe(x.picture_url), visits: x.visits, status: st.get(x.id) || null, sends: cnt.get(x.id) || null })), quota: token() ? await quota() : null, history: replies(history, who) });
})().catch(fail(res, 'count')));

router.post('/test', (req, res) => (async () => {   // ส่งหาคนเดียว (ค้นจากชื่อ) ไว้ดูหน้าตาข้อความก่อนส่งจริง
  if (!token()) return res.status(400).json({ error: 'ยังไม่ได้ตั้งค่าโทเคน LINE ของเกม' });
  const t = textOf(req.body); if (t.error) return res.status(400).json({ error: t.error });
  const name = String((req.body || {}).name || '').trim(); if (!name) return res.status(400).json({ error: 'ใส่ชื่อ LINE ของคนรับทดสอบ' });
  await ensure(); const r = await query('SELECT id, name, line_user_id AS uid FROM game_players WHERE name = $1 LIMIT 2', [name]);
  if (r.rows.length !== 1) return res.status(400).json({ error: r.rows.length ? 'มีผู้เล่นชื่อนี้มากกว่า 1 คน' : 'ไม่พบผู้เล่นชื่อนี้' });
  await push('/push', { to: r.rows[0].uid, messages: messagesOf(t) });
  await markSent([r.rows[0].id]);
  await logSend(t.log, null, null, 1, 1, [r.rows[0].name || 'ผู้เล่น'], true, [r.rows[0].id]);
  res.json({ ok: true });
})().catch(fail(res, 'test')));

router.post('/clear', (req, res) => (async () => {
  const id = String((req.body || {}).id || ''); if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'รหัสผู้เล่นไม่ถูกต้อง' });
  await ensure(); await query('DELETE FROM game_broadcast_sends WHERE player_id = $1', [id]);
  res.json({ ok: true });
})().catch(fail(res, 'clear')));

let sending = false;
router.post('/send', (req, res) => (async () => {
  if (!token()) return res.status(400).json({ error: 'ยังไม่ได้ตั้งค่าโทเคน LINE ของเกม' });
  const b = req.body || {}, t = textOf(b); if (t.error) return res.status(400).json({ error: t.error });
  if (sending) return res.status(409).json({ error: 'กำลังส่งรอบก่อนอยู่' });
  sending = true;
  try {
    const min = num(b.min), max = num(b.max), picked = new Set(Array.isArray(b.ids) ? b.ids.map(String) : []);   // ส่งเฉพาะคนที่ติ๊ก (เจ้าของสั่ง 2026-12-23)
    const chosen = (await recipients(min, max)).filter((x) => picked.has(x.id)), list = chosen.map((x) => x.uid);
    if (!list.length) return res.status(400).json({ error: 'ยังไม่ได้ติ๊กเลือกผู้รับ' });
    if (list.length !== Number(b.expect)) return res.status(409).json({ error: 'รายชื่อผู้รับเปลี่ยน เหลือ ' + list.length + ' คน กดเลือกช่วงใหม่แล้วติ๊กอีกครั้ง' });
    const dup = await query("SELECT 1 FROM game_broadcasts WHERE message = $1 AND created_at > now() - interval '10 minutes' AND NOT is_test", [t.log]);
    if (dup.rows.length) return res.status(409).json({ error: 'เพิ่งส่งข้อความนี้ไปไม่เกิน 10 นาที (กันกดซ้ำ)' });
    const q = await quota();
    if (q && q.limit != null && list.length > q.limit - q.used) return res.status(400).json({ error: 'โควตาเดือนนี้เหลือ ' + Math.max(0, q.limit - q.used) + ' ข้อความ ไม่พอสำหรับ ' + list.length + ' คน' });
    let sent = 0, error = null;
    for (let i = 0; i < list.length; i += 500) {
      const part = list.slice(i, i + 500);
      try { await push('/multicast', { to: part, messages: messagesOf(t) }); sent += part.length; await markSent(chosen.slice(i, i + 500).map((x) => x.id)); } catch (e) { error = e.message; break; }
    }
    if (sent) await logSend(t.log, min, max, sent, list.length, chosen.slice(0, sent).map((x) => x.name || 'ผู้เล่น'), false, chosen.slice(0, sent).map((x) => x.id));
    if (error) return res.status(502).json({ error: 'ส่งได้ ' + sent + ' จาก ' + list.length + ' คน — ' + error });
    res.json({ ok: true, sent });
  } finally { sending = false; }
})().catch(fail(res, 'send')));

module.exports = router;
