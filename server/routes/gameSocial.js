// ผู้เล่นออนไลน์ + ขอเข้าเยี่ยมฟาร์ม (เจ้าของสั่ง 2026-12-10) — ล็อกอิน LINE เท่านั้น (คุกกี้ aq_game)
//  • นับ "ออนไลน์" จากสัญญาณ ping ทุก ~15 วิ (ถือว่าออนไลน์ถ้าสัญญาณล่าสุดไม่เกิน 45 วิ) — เก็บในหน่วยความจำเซิร์ฟเวอร์ ไม่แตะฐานข้อมูล
//    (ฐานข้อมูลมีสายต่อจำกัด 15 สาย — ping ถี่ไม่ควรไปแตะ) ; รีสตาร์ต/Deploy = รีเซ็ต (ไม่เป็นไร ผู้เล่นส่ง ping ใหม่เอง)
//  • ขอเข้าชม: ผู้ขอกด → เจ้าของฟาร์มเห็นป๊อปอัพให้ "อนุญาต/ปฏิเสธ" → หมดเวลา 5 นาทีถ้าไม่ตอบ
//  • ภาพสแนปชอตฟาร์ม (ให้ผู้เยี่ยมวาดฉาก 3 มิติแบบดูอย่างเดียว) : เจ้าของส่งขึ้นเฉพาะตอนมีผู้ชมอยู่
const express = require('express');
const { query } = require('../db');
const game = require('./game');
const gameCredits = require('../gameCredits');
const secAuth = require('../auth');   // ผู้ใช้ฝั่งเลขา (แอดมิน) เข้าเกมจากคอม = นับเป็น "ผู้เล่นแอดมิน" ได้ (เจ้าของสั่ง 2026-12-10)
const ADMIN_PID = 'admin', ADMIN_PIC = '/brand/aqua-farm-simulator-logo.jpg', adminCache = new Map();
async function isAdminReq(req) {
  const u = secAuth.getUserFromReq(req); if (!u) return false; const c = adminCache.get(u.id); if (c && Date.now() - c.t < 5 * 60 * 1000) return c.ok;
  let ok = false; try { const r = await query("SELECT is_admin FROM users WHERE id = $1 AND status = 'active'", [u.id]); ok = !!(r.rows[0] && r.rows[0].is_admin); } catch (e) { ok = false; }
  adminCache.set(u.id, { ok, t: Date.now() }); return ok;
}

const router = express.Router();
// จำนวนผู้เล่นที่ลงทะเบียนทั้งหมด (ตาราง game_players) ใช้แสดงไอคอน 👥 ข้างปุ่มออนไลน์ — แคช 60 วิ (ping มาก ๆ ไม่ให้ยิงฐานข้อมูลทุกครั้ง) ; อ่านไม่ได้ = null (เกมซ่อนไอคอน)
let totalCache = { n: null, t: 0 };
async function totalPlayers() {
  if (Date.now() - totalCache.t < 60 * 1000) return totalCache.n;
  totalCache.t = Date.now();
  try { await game.ensureTable(); const r = await query('SELECT count(*)::int AS n FROM game_players'); totalCache.n = (r.rows[0] && r.rows[0].n) || 0; } catch (e) { totalCache.n = null; }
  return totalCache.n;
}
const ONLINE_MS = 45 * 1000, REQ_TTL_MS = 5 * 60 * 1000, VISIT_MS = 30 * 60 * 1000, SNAP_MAX = 3 * 1024 * 1024, PROFILE_TTL_MS = 30 * 60 * 1000, MAX_WATCHERS = 10;   // ผู้ชมพร้อมกันต่อฟาร์มสูงสุด 10 คน (เจ้าของสั่ง 2026-12-10 ข้อ B: กันเซิร์ฟเวอร์อืดเพราะผู้ชมแต่ละคนดึงสแนปชอตทุก 8 วิ) ปรับได้   // เข้าชมได้ครั้งละ 10 นาที (ค่าออกแบบ ปรับได้)
const zlib = require('zlib');
const presence = require('../presence');
const deviceLabel = require('../deviceLabel');
const players = new Map();   // pid → { pid, name, pic, farm, seen, profAt }
const requests = new Map();  // id → { id, from, to, status: pending|accepted|declined|expired|ended, t0 }
const snaps = new Map();
const chats = new Map();     // hostPid → { seq, msgs: [{ n, from, name, t, text }] } — แชทระหว่างเยี่ยมฟาร์ม เก็บในหน่วยความจำเท่านั้น บันทึกประวัติลงฐานข้อมูล 30 วัน (เจ้าของสั่ง 2026-12-11) ; ห้องสดนี้ยังล้างเมื่อไม่มีผู้ชม : ไม่มีผู้ชมที่ได้รับอนุญาตเหลือ = ล้างห้อง ข้อความเริ่มใหม่
const chatRate = new Map(); // pid → [เวลาที่ส่งล่าสุด]
const CHAT_MAX_LEN = 200, CHAT_KEEP = 60, CHAT_PER_MIN = 20, CHAT_GAP_MS = 700;     // hostPid → { t, json }
let reqSeq = 0;
// ---- ประวัติแชท (เก็บลงฐานข้อมูล 30 วัน ดูได้เฉพาะผู้ร่วมคุยในห้องนั้น) : ล้มเหลวต้องไม่ทำให้แชทสดพัง ----
const CHAT_HIST_DAYS = 30;
let histReady = null;
function ensureHist() {
  if (!histReady) histReady = (async () => {
    await query('CREATE TABLE IF NOT EXISTS game_chat_members (sid text NOT NULL, pid text NOT NULL, name text NOT NULL DEFAULT \'\', host_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (sid, pid))');
    await query('CREATE INDEX IF NOT EXISTS game_chat_members_pid_idx ON game_chat_members (pid, created_at DESC)');
    await query('CREATE TABLE IF NOT EXISTS game_chat_msgs (id bigserial PRIMARY KEY, sid text NOT NULL, from_id text NOT NULL, name text NOT NULL DEFAULT \'\', body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now())');
    await query('CREATE INDEX IF NOT EXISTS game_chat_msgs_sid_idx ON game_chat_msgs (sid, id)');
    await query('CREATE TABLE IF NOT EXISTS game_chat_reads (sid text NOT NULL, pid text NOT NULL, last_id bigint NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (sid, pid))');   // ข้อความที่อ่านแล้วถึงไหน (ต่อห้อง ต่อคน) — เจ้าของสั่ง 2026-12-18
  })().catch((e) => { histReady = null; throw e; });
  return histReady;
}
async function histMember(sid, pid, name, hostId) { try { await ensureHist(); await query('INSERT INTO game_chat_members (sid, pid, name, host_id) VALUES ($1,$2,$3,$4) ON CONFLICT (sid, pid) DO UPDATE SET name = EXCLUDED.name', [sid, pid, String(name || '').slice(0, 40), hostId]); } catch (e) { console.error('chat history member error:', e.message); } }
async function histMsg(sid, pid, name, body) { try { await ensureHist(); await query('INSERT INTO game_chat_msgs (sid, from_id, name, body) VALUES ($1,$2,$3,$4)', [sid, pid, String(name || '').slice(0, 40), body]); } catch (e) { console.error('chat history msg error:', e.message); } }
async function histPrune() { try { await ensureHist(); await query("DELETE FROM game_chat_msgs WHERE created_at < now() - interval '" + CHAT_HIST_DAYS + " days'"); await query("DELETE FROM game_chat_members WHERE created_at < now() - interval '" + CHAT_HIST_DAYS + " days'"); } catch (e) { console.error('chat history prune error:', e.message); } }
setInterval(histPrune, 6 * 60 * 60 * 1000).unref(); setTimeout(histPrune, 60 * 1000).unref();

async function auth(req, res) { const t = game.readPlayer(req); if (t) return t.pid; if (await isAdminReq(req)) return ADMIN_PID; res.status(401).json({ error: 'ต้องล็อกอินด้วย LINE ก่อน' }); return null; }
async function profileOf(pid) {
  let p = players.get(pid); if (p && p.name && Date.now() - p.profAt < PROFILE_TTL_MS) return p;
  if (pid === ADMIN_PID) { p = Object.assign(p || { pid, farm: null, seen: 0 }, { name: 'แอดมิน', pic: ADMIN_PIC, profAt: Date.now() }); players.set(pid, p); return p; }
  try { await game.ensureTable(); const r = await query('SELECT name, picture_url, display_name, status FROM game_players WHERE id = $1', [pid]), row = r.rows[0];
    if (!row || row.status !== 'active') return null;
    p = Object.assign(p || { pid, farm: null, seen: 0 }, { name: String(row.display_name || row.name || 'ผู้เล่น').slice(0, 40) + await require('../students').badge(pid), pic: row.picture_url || '', profAt: Date.now() }); players.set(pid, p); return p;
  } catch (e) { return p || null; }
}
const watcherCount = (hostPid) => { expireVisits(); let n = 0; for (const r of requests.values()) if (r.to === hostPid && r.status === 'accepted') n++; return n; };
const hasWatchers = (hostPid) => { for (const r of requests.values()) if (r.to === hostPid && r.status === 'accepted') return true; return false; };
const isParticipant = (pid, hostPid) => { expireVisits(); if (pid === hostPid) return hasWatchers(hostPid); for (const r of requests.values()) if (r.from === pid && r.to === hostPid && r.status === 'accepted') return true; return false; };
const isOnline = (p) => p && Date.now() - p.seen < ONLINE_MS;
const visitLeft = (r) => Math.max(0, Math.round((VISIT_MS - (Date.now() - (r.tAcc || r.t0))) / 1000));
// คำขอค้าง: ผู้ขอออกจากเกม (ไม่มีสัญญาณเกิน GONE_MS) → ยกเลิกคำขอ ; เจ้าของฟาร์มออกจากเกม/ไม่ตอบ 5 นาที → หมดเวลา ; การเข้าชมที่ฝ่ายใดฝ่ายหนึ่งออกจากเกม → จบ (เจ้าของสั่ง 2026-12-11)
const GONE_MS = 2 * 60 * 1000, HOST_AWAY_MS = 3 * 60 * 1000;   // HOST_AWAY_MS: เจ้าของฟาร์มที่กำลังมีผู้ชม ไม่มีสัญญาณนานกว่านี้ถึงจะตัดการเข้าชม (สลับแอป/ล็อกหน้าจอชั่วคราวไม่หลุด) ; เกิน 45 วิ = ผู้ชมเห็นข้อความ เจ้าของพักหน้าจอ (เจ้าของสั่ง 2026-12-11)
function cancelStale() {
  const now = Date.now();
  for (const r of requests.values()) {
    if (r.status !== 'pending' && r.status !== 'accepted') continue;
    const from = players.get(r.from), to = players.get(r.to), fromGone = !from || now - from.seen > GONE_MS, toGone = !to || now - to.seen > GONE_MS;
    if (r.status === 'pending') { if (!fromGone && isVisiting(r.to)) r.status = 'busy'; else if (fromGone) r.status = 'cancelled'; else if (toGone || now - r.t0 > REQ_TTL_MS) r.status = 'expired'; }
    else if (fromGone || !to || now - to.seen > HOST_AWAY_MS) r.status = 'ended';
  }
}
function expireVisits() { for (const r of requests.values()) if (r.status === 'accepted' && visitLeft(r) <= 0) r.status = 'ended'; }
const isVisiting = (pid) => { for (const r of requests.values()) if (r.from === pid && r.status === 'accepted') return true; return false; };   // ผู้เล่นคนนี้กำลังเข้าชมฟาร์มคนอื่นอยู่ → รับแขกไม่ได้ (เจ้าของสั่ง 2026-12-11)
// ออนไลน์พร้อมกันสูงสุดต่อวัน (เวลาไทย): นับผู้เล่นที่ล็อกอินและเปิดเกมอยู่ (ไม่นับแอดมินทดสอบ) เก็บลงตาราง game_online_peak เมื่อสถิติของวันนั้นเพิ่มขึ้น
const bkkDay = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10); let peakMem = { day: '', n: 0 }; require('../perfStats').setOnline(() => onlineList().filter((p) => p.pid !== ADMIN_PID).length);
function trackPeak() {
  const n = onlineList().filter((p) => p.pid !== ADMIN_PID).length, day = bkkDay(); if (peakMem.day !== day) peakMem = { day, n: 0 }; if (n <= peakMem.n) return; peakMem.n = n;
  game.ensureStats().then(() => query('INSERT INTO game_online_peak (day, peak, at) VALUES ($1, $2, now()) ON CONFLICT (day) DO UPDATE SET at = CASE WHEN EXCLUDED.peak > game_online_peak.peak THEN now() ELSE game_online_peak.at END, peak = GREATEST(game_online_peak.peak, EXCLUDED.peak)', [day, n])).catch((e) => console.error('online peak error:', e.message));
}
const onlineList = () => [...players.values()].filter(isOnline);
function sweep() {
  const now = Date.now();
  for (const [id, r] of requests) { if (r.status === 'pending' && now - r.t0 > REQ_TTL_MS) r.status = 'expired'; if (now - r.t0 > 2 * 60 * 60 * 1000) requests.delete(id); }
  presence.tick(players.values(), now);
  for (const [pid, p] of players) if (now - p.seen > 10 * 60 * 1000) { presence.drop(p, now); players.delete(pid); snaps.delete(pid); chatRate.delete(pid); }
  cancelStale(); expireVisits(); for (const hostPid of [...chats.keys()]) if (!hasWatchers(hostPid)) chats.delete(hostPid);   // ไม่มีผู้ชมแล้ว → ล้างข้อความ
}
setInterval(sweep, 60 * 1000).unref();
const pub = (p) => ({ id: p.pid, name: p.name, pic: p.pic, farm: p.farm || null });
const num = (v, max, dec) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.round(Math.min(max, n) * Math.pow(10, dec || 0)) / Math.pow(10, dec || 0) : null; };
/* กิจกรรมที่ผู้เล่นคนอื่นเห็น: บรรทัดเดียว สั้น ไม่มีลิงก์ ไม่มีเรื่องเงิน (ข้อความมาจากเครื่องผู้เล่น จึงกรองซ้ำที่นี่) */
const cleanAct = (v) => { const t = String(v).replace(/[\u0000-\u001f\u200b-\u200f\u2028-\u202e]+/g, ' ').trim().slice(0, 80); return /https?:|www\.|\.(com|net|io|co)\b|บาท|💰/i.test(t) ? '' : t; };
/* ข้อความจากหลังบ้าน แสดงตอนแถบกิจกรรมว่าง (แคช 60 วิ กันอ่านฐานข้อมูลทุก ping) */
let notesCache = { t: 0, v: [] };
async function tickerNotes() {
  if (Date.now() - notesCache.t < 60000) return notesCache.v;
  notesCache.t = Date.now();
  try { const r = await query("SELECT value FROM app_settings WHERE key = 'ticker_notes'"), v = r.rows[0] && r.rows[0].value; notesCache.v = Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 10) : []; } catch (e) { /* ใช้ค่าเดิม */ }
  return notesCache.v;
}
const cleanFarm = (f) => (f && typeof f === 'object') ? {
  name: String(f.name || '').slice(0, 40), day: Math.max(0, Math.min(999, Number(f.day) || 0)), stocked: !!f.stocked,
  // ข้อมูลให้ผู้เล่นอื่นดูตอนเลือกขอเข้าเยี่ยม (ดูความเข้มข้นการเลี้ยง): บ่อกี่ไร่ / ลงกุ้งกี่ตัว / สายพันธุ์ / ความเค็ม ppt / ความหนาแน่น ตัว/ลบ.ม. (เจ้าของสั่ง 2026-12-11)
  rai: num(f.rai, 1000, 1), stock: num(f.stock, 100000000), strain: String(f.strain || '').slice(0, 30), sal: num(f.sal, 60, 1), dens: num(f.dens, 100000, 1)
} : null;

// สัญญาณชีพ: ตอบจำนวนออนไลน์ + คำขอเข้าชมที่รออยู่ + สถานะคำขอของเราเอง + ผู้ชมที่กำลังดูฟาร์มเรา
router.post('/ping', async (req, res) => {
  try {
    const pid = await auth(req, res); if (!pid) return; const me = await profileOf(pid); if (!me) return res.status(401).json({ error: 'บัญชีใช้งานไม่ได้' });
    presence.tick(players.values()); presence.beat(me); me.seen = Date.now(); me.farm = cleanFarm(req.body && req.body.farm) || me.farm; if (req.body && typeof req.body.act === 'string') { const act = cleanAct(req.body.act), id = String(Number(req.body.actId) || act); if (!act) me.act = ''; else if (id !== me.actId) { me.act = act; me.actId = id; me.actN = Date.now(); presence.addAct(me, me.actN, act); } }   /* actN ใหม่ = กิจกรรมใหม่ (คนดูแสดงครั้งเดียว) */ sweep(); cancelStale(); expireVisits();
    if (pid !== ADMIN_PID && req.body && req.body.dev) { const d = deviceLabel(req.get('user-agent'), req.body.dev); if (d !== me.device) { me.device = d; query('UPDATE game_players SET device = $1 WHERE id = $2', [d, pid]).catch((e) => console.error('game device:', e.message)); } }
    const incoming = [], watchers = []; let outgoing = null;
    for (const r of requests.values()) {
      if (r.from === pid && r.status === 'accepted' && !r.stayed && Date.now() - r.tAcc >= 5 * 60 * 1000) { r.stayed = true; gameCredits.visit(pid, r.to, 'visited_long').catch((e) => console.error('visit credit error:', e.message)); }   /* ผู้เยี่ยมยังส่งสัญญาณอยู่ครบ 5 นาที */
      if (r.to === pid && r.status === 'pending') { const f = players.get(r.from); incoming.push({ id: r.id, from: f ? { id: f.pid, name: f.name, pic: f.pic } : { id: r.from, name: 'ผู้เล่น', pic: '' }, left: Math.max(0, Math.round((REQ_TTL_MS - (Date.now() - r.t0)) / 1000)) }); }
      if (r.to === pid && r.status === 'accepted') { const f = players.get(r.from); watchers.push({ id: r.id, name: f ? f.name : 'ผู้เล่น', pic: f ? f.pic : '' }); }
      if (r.from === pid && (!outgoing || r.t0 > outgoing.t0)) outgoing = r;
    }
    let out = null; if (outgoing) { const h = players.get(outgoing.to); out = { id: outgoing.id, status: outgoing.status, left: outgoing.status === 'accepted' ? visitLeft(outgoing) : 0, to: h ? { id: h.pid, name: h.name, pic: h.pic } : { id: outgoing.to, name: 'เจ้าของฟาร์ม' } }; if (outgoing.status === 'accepted') { if (!h || Date.now() - h.seen > HOST_AWAY_MS) { outgoing.status = 'ended'; out.status = 'ended'; } else if (!isOnline(h)) out.away = true; } }
    trackPeak();
    res.json({ online: onlineList().length, total: await totalPlayers(), me: { id: pid }, feed: onlineList().filter((p) => (!p.state || p.state === 'on') && p.act).slice(0, 30).map((p) => ({ pid: p.pid, name: p.name, act: p.act, n: p.actN })), notes: await tickerNotes(), events: presence.recent(pid), inbox: req.body && 'actId' in req.body ? presence.take(me) : [], incoming, watchers, outgoing: out });
  } catch (err) { console.error('POST /api/game/social/ping error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาด' }); }
});

// เกมแจ้งตอนพักหน้าจอ (away) / ปิดหน้าเกม (left)
router.post('/state', async (req, res) => {
  try { const pid = await auth(req, res); if (!pid) return; presence.signal(players.get(pid), req.body && req.body.s); res.json({ ok: true }); }
  catch (err) { console.error('POST /api/game/social/state error:', err.message); res.status(500).json({ error: 'เกิดข้อผิดพลาด' }); }
});

// ส่งสติกเกอร์ให้กิจกรรมของเพื่อน
router.post('/react', async (req, res) => {
  try { const pid = await auth(req, res); if (!pid) return; const me = await profileOf(pid); if (!me) return res.status(401).json({ error: 'บัญชีใช้งานไม่ได้' });
    const b = req.body || {}, r = presence.react(me, players.get(String(b.to)), Number(b.n), Number(b.s));
    if (r !== 'ok') return res.status(r === 'fast' ? 429 : 400).json({ error: r === 'fast' ? 'ส่งถี่ไป รอสักครู่' : r === 'gone' ? 'เพื่อนไม่อยู่ในเกมแล้ว' : 'ส่งไม่ได้' });
    let c = null; if (String(b.to) !== String(pid)) c = await gameCredits.gift(String(pid), String(b.to)).catch((e) => { console.error('sticker credit error:', e.message); return null; });
    res.json({ ok: true, broke: !!(c && c.broke), credit: c && c.paid ? { got: c.paid, balance: (await gameCredits.balance(pid)).balance } : undefined }); }   /* เครดิต: ได้รับสติกเกอร์ (คนส่งละครั้ง/วัน) */
  catch (err) { console.error('POST /api/game/social/react error:', err.message); res.status(500).json({ error: 'เกิดข้อผิดพลาด' }); }
});

// ตัวกลางรูปโปรไฟล์ LINE (เฉพาะโฮสต์ profile.line-scdn.net) ให้เกมวาดลงเท็กซ์เจอร์ 3D ได้โดยไม่ติด CORS
const avatarCache = new Map();
router.get('/avatar', async (req, res) => {
  try {
    const pid = await auth(req, res); if (!pid) return; const u = String(req.query.u || '');
    if (!/^https:\/\/profile\.line-scdn\.net\/[A-Za-z0-9_\-\/.]{1,200}$/.test(u)) return res.status(400).end();
    let c = avatarCache.get(u);
    if (!c) { const r = await fetch(u, { signal: AbortSignal.timeout(8000) }); if (!r.ok) return res.status(404).end(); const buf = Buffer.from(await r.arrayBuffer()); if (buf.length > 500 * 1024) return res.status(413).end(); c = { buf, type: /^image\//.test(r.headers.get('content-type') || '') ? r.headers.get('content-type') : 'image/jpeg' }; if (avatarCache.size > 200) avatarCache.clear(); avatarCache.set(u, c); }
    res.set({ 'Content-Type': c.type, 'Cache-Control': 'private, max-age=3600' }).send(c.buf);
  } catch (err) { res.status(502).end(); }
});

// รายชื่อผู้เล่นที่ออนไลน์ (ไม่รวมตัวเอง) ให้เลือกขอเข้าเยี่ยม
router.get('/online', async (req, res) => {
  const pid = await auth(req, res); if (!pid) return;
  res.json({ players: onlineList().filter((p) => p.pid !== pid).slice(0, 100).map(pub), total: onlineList().length });
});

router.post('/visit', async (req, res) => {
  const pid = await auth(req, res); if (!pid) return; const to = String((req.body && req.body.toId) || '');
  const host = players.get(to); if (!host || !isOnline(host) || to === pid) return res.status(400).json({ error: 'ผู้เล่นคนนี้ไม่ได้ออนไลน์แล้ว' });
  cancelStale(); expireVisits();
  if (isVisiting(to)) return res.status(400).json({ error: 'เจ้าของฟาร์มกำลังเข้าชมฟาร์มคนอื่นอยู่ ลองขอใหม่ภายหลัง' });
  if (watcherCount(to) >= MAX_WATCHERS) return res.status(400).json({ error: 'ฟาร์มนี้มีผู้เข้าชมเต็มแล้ว (สูงสุด ' + MAX_WATCHERS + ' คนพร้อมกัน) ลองใหม่ภายหลัง' });
  for (const r of requests.values()) if (r.from === pid && (r.status === 'pending' || r.status === 'accepted')) return res.status(400).json({ error: 'คุณมีคำขอ/การเข้าชมค้างอยู่แล้ว (ยกเลิกหรือออกก่อน)' });
  const id = 'v' + (++reqSeq) + Date.now().toString(36); requests.set(id, { id, from: pid, to, status: 'pending', t0: Date.now() }); res.json({ ok: true, id });
});
router.post('/visit/respond', async (req, res) => {
  const pid = await auth(req, res); if (!pid) return; const r = requests.get(String((req.body && req.body.id) || ''));
  if (!r || r.to !== pid || r.status !== 'pending') return res.status(400).json({ error: 'คำขอนี้หมดเวลาหรือถูกจัดการแล้ว' });
  if (req.body && req.body.accept && isVisiting(pid)) return res.status(400).json({ error: 'คุณกำลังเข้าชมฟาร์มคนอื่นอยู่ ยังรับผู้เข้าชมไม่ได้' });
  if (req.body && req.body.accept && watcherCount(pid) >= MAX_WATCHERS) return res.status(400).json({ error: 'มีผู้เข้าชมเต็มแล้ว (สูงสุด ' + MAX_WATCHERS + ' คน)' });
  if (req.body && req.body.accept && !hasWatchers(pid)) chats.delete(pid);   // ผู้ชมคนแรกของรอบนี้ → แชทเริ่มใหม่เสมอ
  if (req.body && req.body.accept) {   // เปิดห้อง (รหัสห้อง sid) + จดรายชื่อผู้ร่วมห้อง เพื่อให้ดูประวัติย้อนหลังได้เฉพาะคนในห้อง
    let room = chats.get(pid); if (!room) { room = { seq: 0, msgs: [], sid: pid + '-' + Date.now().toString(36) }; chats.set(pid, room); }
    const hostP = players.get(pid), guestP = players.get(r.from); histMember(room.sid, pid, hostP && hostP.name, pid); histMember(room.sid, r.from, guestP && guestP.name, pid);
  }
  r.status = (req.body && req.body.accept) ? 'accepted' : 'declined'; r.t0 = Date.now(); r.tAcc = Date.now(); res.json({ ok: true, status: r.status });
  if (r.status === 'accepted') { gameCredits.visit(r.from, pid, 'visited').catch((e) => console.error('visit credit error:', e.message)); }   /* เครดิต: ผู้เยี่ยม (บ้านละครั้ง/วัน) และเจ้าของฟาร์ม (คนละครั้ง/วัน) */
});
// ผู้ขอยกเลิก/ออกจากโหมดชม หรือเจ้าของฟาร์มเชิญออก
router.post('/visit/end', async (req, res) => {
  const pid = await auth(req, res); if (!pid) return; const r = requests.get(String((req.body && req.body.id) || ''));
  if (!r || (r.from !== pid && r.to !== pid)) return res.status(400).json({ error: 'ไม่พบรายการ' });
  if (r.status === 'pending' || r.status === 'accepted') r.status = 'ended'; res.json({ ok: true });
});

// สแนปชอตฟาร์ม: เจ้าของส่ง (เฉพาะตอนมีผู้ชม) / ผู้ชมที่ได้รับอนุญาตเท่านั้นที่ดึงได้
router.post('/snapshot', express.raw({ type: 'application/octet-stream', limit: '1mb' }), async (req, res) => {
  const pid = await auth(req, res); if (!pid) return; let obj;
  try {
    const raw = (Buffer.isBuffer(req.body) && req.body.length) ? zlib.gunzipSync(req.body, { maxOutputLength: SNAP_MAX }).toString('utf8') : null;   // เบราว์เซอร์บีบอัด gzip มาให้ (CompressionStream)
    obj = raw ? JSON.parse(raw) : req.body;
  } catch (e) { return res.status(400).json({ error: 'ข้อมูลไม่ถูกต้อง' }); }
  if (!obj || typeof obj !== 'object' || !obj.data || typeof obj.data !== 'object') return res.status(400).json({ error: 'ข้อมูลไม่ถูกต้อง' });
  const prev = snaps.get(pid);
  // ส่งแบบ "เต็ม" (full: มีพื้นบ่อ+ประชากรกุ้ง) นาทีละครั้ง นอกนั้นส่งแบบ "เบา" แล้วให้เซิร์ฟเวอร์เอาส่วนหนักจากรอบเต็มล่าสุดมาประกอบ — ลดภาระเครื่องเจ้าของฟาร์ม
  if (obj.full) snaps.set(pid, { t: Date.now(), fullData: obj.data, light: null });
  else { if (!prev || !prev.fullData) return res.status(409).json({ error: 'need-full' }); prev.t = Date.now(); prev.light = obj.data; }
  res.json({ ok: true });
});
router.get('/snapshot/:hostId', async (req, res) => {
  const pid = await auth(req, res); if (!pid) return; const host = String(req.params.hostId || ''); expireVisits();
  let ok = false; for (const r of requests.values()) if (r.from === pid && r.to === host && r.status === 'accepted') ok = true;
  if (!ok) return res.status(403).json({ error: 'ยังไม่ได้รับอนุญาตให้เข้าชม' });
  const s = snaps.get(host); if (!s || !s.fullData) return res.json({ data: null });
  if (s.gz && s.gzT === s.t) return sendSnap(req, res, s);   // มีแคชรอบนี้แล้ว
  let data = s.fullData; if (s.light) { data = Object.assign({}, s.fullData, { savedAt: s.light.savedAt, form: s.light.form || s.fullData.form, log: s.light.log || s.fullData.log }); if (s.light.game) data.game = Object.assign({}, s.fullData.game, s.light.game, { floor: s.fullData.game && s.fullData.game.floor, pop: s.fullData.game && s.fullData.game.pop }); }
  s.gz = zlib.gzipSync(Buffer.from(JSON.stringify({ t: s.t, data }))); s.gzT = s.t; sendSnap(req, res, s);   // บีบอัดครั้งเดียวต่อรอบสแนปชอต แจกให้ผู้ชมทุกคน (เจ้าของสั่งแก้ช้า 2026-12-13)
});
function sendSnap(req, res, s) { if (/\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) return res.set({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' }).send(s.gz); res.type('json').send(zlib.gunzipSync(s.gz)); }

// ---- แชทระหว่างเยี่ยมฟาร์ม: เจ้าของฟาร์ม + ผู้ชมที่ได้รับอนุญาต พิมพ์คุยกันได้ (ข้อความล้วน ไม่มีภาพ/ลิงก์พิเศษ) ----
router.post('/chat/send', async (req, res) => {
  try {
    const pid = await auth(req, res); if (!pid) return; const b = req.body || {}, hostId = String(b.hostId || ''), text = String(b.text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX_LEN);
    if (!text) return res.status(400).json({ error: 'พิมพ์ข้อความก่อนครับ' });
    if (!isParticipant(pid, hostId)) return res.status(403).json({ error: 'แชทใช้ได้เฉพาะช่วงเข้าเยี่ยมฟาร์ม' });
    const now = Date.now(), arr = (chatRate.get(pid) || []).filter((x) => now - x < 60000);
    if (arr.length && now - arr[arr.length - 1] < CHAT_GAP_MS) return res.status(429).json({ error: 'ส่งเร็วเกินไป รอสักครู่ครับ' });
    if (arr.length >= CHAT_PER_MIN) return res.status(429).json({ error: 'ส่งข้อความถี่เกินไป รอสักครู่ครับ' });
    arr.push(now); chatRate.set(pid, arr);
    const me = await profileOf(pid); let room = chats.get(hostId); if (!room) { room = { seq: 0, msgs: [], sid: hostId + '-' + Date.now().toString(36) }; chats.set(hostId, room); }
    const m ={ n: ++room.seq, from: pid, name: (me && me.name) || 'ผู้เล่น', t: now, text }; room.msgs.push(m); if (room.msgs.length > CHAT_KEEP) room.msgs.splice(0, room.msgs.length - CHAT_KEEP);
    if (!room.sid) room.sid = hostId + '-' + Date.now().toString(36);
    histMember(room.sid, pid, m.name, hostId); histMsg(room.sid, pid, m.name, text);   // บันทึกประวัติ (ไม่รอผล)
    res.json({ ok: true, n: m.n });
  } catch (err) { console.error('POST /api/game/social/chat/send error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาด' }); }
});
router.get('/chat/:hostId', async (req, res) => {
  try {
    const pid = await auth(req, res); if (!pid) return; const hostId = String(req.params.hostId || '');
    if (!isParticipant(pid, hostId)) return res.status(403).json({ error: 'แชทใช้ได้เฉพาะช่วงเข้าเยี่ยมฟาร์ม' });
    const after = Math.max(0, Number(req.query.after) || 0), room = chats.get(hostId);
    res.json({ msgs: room ? room.msgs.filter((m) => m.n > after) : [], last: room ? room.seq : 0, sid: room ? room.sid || '' : '' });
  } catch (err) { console.error('GET /api/game/social/chat error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาด' }); }
});

// ประวัติแชท: รายการห้องที่ตัวเองเคยร่วมคุย (30 วัน) + ข้อความในห้อง — เฉพาะสมาชิกห้องเท่านั้น
router.get('/chat-history', async (req, res) => {
  try {
    const pid = await auth(req, res); if (!pid) return; await ensureHist();
    const r = await query(`SELECT m.sid, m.host_id, m.created_at,
        (SELECT count(*)::int FROM game_chat_msgs g WHERE g.sid = m.sid) AS n,
        (SELECT max(g.created_at) FROM game_chat_msgs g WHERE g.sid = m.sid) AS last_at,
        (SELECT string_agg(o.name, ', ' ORDER BY o.created_at) FROM game_chat_members o WHERE o.sid = m.sid AND o.pid <> $1) AS others,
        (SELECT o.name FROM game_chat_members o WHERE o.sid = m.sid AND o.pid = m.host_id) AS host_name
      FROM game_chat_members m WHERE m.pid = $1 AND m.created_at > now() - interval '${CHAT_HIST_DAYS} days'
        AND EXISTS (SELECT 1 FROM game_chat_msgs g WHERE g.sid = m.sid) ORDER BY last_at DESC LIMIT 50`, [pid]);
    res.json({ days: CHAT_HIST_DAYS, rooms: r.rows.map((x) => ({ sid: x.sid, host: x.host_id === pid ? 'ฟาร์มของฉัน' : ('ฟาร์มของ ' + (x.host_name || 'ผู้เล่น')), others: x.others || '', n: x.n, last: x.last_at })) });
  } catch (err) { console.error('GET /api/game/social/chat-history error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาด' }); }
});
router.get('/chat-history/:sid', async (req, res) => {
  try {
    const pid = await auth(req, res); if (!pid) return; await ensureHist(); const sid = String(req.params.sid || '').slice(0, 120);
    const mem = await query('SELECT 1 FROM game_chat_members WHERE sid = $1 AND pid = $2', [sid, pid]);
    if (!mem.rows.length) return res.status(403).json({ error: 'ไม่มีสิทธิ์ดูห้องแชทนี้' });
    const r = await query('SELECT from_id, name, body, created_at FROM game_chat_msgs WHERE sid = $1 ORDER BY id LIMIT 500', [sid]);
    res.json({ msgs: r.rows.map((x) => ({ me: x.from_id === pid, name: x.name, text: x.body, t: x.created_at })) });
  } catch (err) { console.error('GET /api/game/social/chat-history/:sid error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาด' }); }
});

// ---- ข้อความที่ยังไม่ได้อ่าน (เจ้าของสั่ง 2026-12-18): หลังออกจากการเยี่ยมฟาร์ม ถ้ามีข้อความจากคนอื่นที่ยังไม่ได้อ่าน → ปุ่มกระพริบจนกว่าจะเข้าอ่าน (อ่านอย่างเดียว) ----
const UNREAD_SINCE = '2026-12-18T00:00:00Z';   // ข้อความก่อนวันเปิดฟีเจอร์นี้ถือว่าอ่านแล้ว (ไม่ให้ประวัติเก่าท่วมเป็นยังไม่อ่าน)
router.get('/chat-unread', async (req, res) => {
  try {
    const pid = await auth(req, res); if (!pid) return; await ensureHist();
    const r = await query(`SELECT g.sid, count(*)::int AS n, max(g.created_at) AS last_at, string_agg(DISTINCT g.name, ', ') AS senders,
        (SELECT o.name FROM game_chat_members o WHERE o.sid = g.sid AND o.pid = (SELECT host_id FROM game_chat_members WHERE sid = g.sid LIMIT 1)) AS host_name,
        (SELECT host_id FROM game_chat_members WHERE sid = g.sid LIMIT 1) AS host_id
      FROM game_chat_msgs g JOIN game_chat_members m ON m.sid = g.sid AND m.pid = $1 LEFT JOIN game_chat_reads rd ON rd.sid = g.sid AND rd.pid = $1
      WHERE g.from_id <> $1 AND g.id > COALESCE(rd.last_id, 0) AND g.created_at > $2 AND g.created_at > now() - interval '${CHAT_HIST_DAYS} days'
      GROUP BY g.sid ORDER BY last_at DESC LIMIT 50`, [pid, UNREAD_SINCE]);
    const rooms = r.rows.map((x) => ({ sid: x.sid, host: x.host_id === pid ? 'ฟาร์มของฉัน' : ('ฟาร์มของ ' + (x.host_name || 'ผู้เล่น')), from: x.senders || '', n: x.n, last: x.last_at }));
    res.json({ total: rooms.reduce((a, x) => a + x.n, 0), rooms });
  } catch (err) { console.error('GET /api/game/social/chat-unread error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาด' }); }
});
router.get('/chat-unread/:sid', async (req, res) => {   // ข้อความที่ยังไม่ได้อ่านในห้องนั้น (อ่านอย่างเดียว) — เฉพาะสมาชิกห้อง
  try {
    const pid = await auth(req, res); if (!pid) return; await ensureHist(); const sid = String(req.params.sid || '').slice(0, 120);
    const mem = await query('SELECT 1 FROM game_chat_members WHERE sid = $1 AND pid = $2', [sid, pid]);
    if (!mem.rows.length) return res.status(403).json({ error: 'ไม่มีสิทธิ์ดูห้องแชทนี้' });
    const r = await query('SELECT g.id, g.from_id, g.name, g.body, g.created_at FROM game_chat_msgs g LEFT JOIN game_chat_reads rd ON rd.sid = g.sid AND rd.pid = $2 WHERE g.sid = $1 AND g.from_id <> $2 AND g.id > COALESCE(rd.last_id, 0) AND g.created_at > $3 ORDER BY g.id LIMIT 200', [sid, pid, UNREAD_SINCE]);
    const peers = []; for (const id of new Set(r.rows.map((x) => x.from_id))) { const p = await profileOf(id); peers.push({ id, name: (p && p.name) || (r.rows.find((x) => x.from_id === id).name), pic: (p && p.pic) || '' }); }   /* ใช้เปิดแชทส่วนตัวตอบกลับ */
    res.json({ peers, msgs: r.rows.map((x) => ({ id: Number(x.id), from: x.from_id, name: x.name, text: x.body, t: x.created_at })) });
  } catch (err) { console.error('GET /api/game/social/chat-unread/:sid error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาด' }); }
});
router.post('/chat-read', async (req, res) => {   // ทำเครื่องหมายว่าอ่านห้องนี้แล้ว (ถึงข้อความล่าสุดตอนนี้)
  try {
    const pid = await auth(req, res); if (!pid) return; await ensureHist(); const sid = String((req.body && req.body.sid) || '').slice(0, 120);
    const mem = await query('SELECT 1 FROM game_chat_members WHERE sid = $1 AND pid = $2', [sid, pid]);
    if (!mem.rows.length) return res.status(403).json({ error: 'ไม่มีสิทธิ์' });
    await query('INSERT INTO game_chat_reads (sid, pid, last_id) VALUES ($1, $2, COALESCE((SELECT max(id) FROM game_chat_msgs WHERE sid = $1), 0)) ON CONFLICT (sid, pid) DO UPDATE SET last_id = EXCLUDED.last_id, updated_at = now()', [sid, pid]);
    res.json({ ok: true });
  } catch (err) { console.error('POST /api/game/social/chat-read error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาด' }); }
});

router.post('/chat/reply', async (req, res) => {   // ตอบข้อความย้อนหลังแม้การเยี่ยมจบแล้ว (เจ้าของสั่ง 2026-12-29) — เฉพาะสมาชิกห้องเดิม ; อีกฝ่ายเห็นเป็นข้อความยังไม่อ่านตอนเข้าเกม
  try {
    const pid = await auth(req, res); if (!pid) return; await ensureHist(); const b = req.body || {}, sid = String(b.sid || '').slice(0, 120), text = String(b.text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX_LEN);
    if (!text) return res.status(400).json({ error: 'พิมพ์ข้อความก่อนครับ' });
    const mem = await query('SELECT host_id FROM game_chat_members WHERE sid = $1 AND pid = $2', [sid, pid]);
    if (!mem.rows.length) return res.status(403).json({ error: 'ตอบได้เฉพาะห้องที่เคยคุยกัน' });
    const now = Date.now(), arr = (chatRate.get(pid) || []).filter((x) => now - x < 60000);
    if (arr.length && now - arr[arr.length - 1] < CHAT_GAP_MS) return res.status(429).json({ error: 'ส่งเร็วเกินไป รอสักครู่ครับ' });
    if (arr.length >= CHAT_PER_MIN) return res.status(429).json({ error: 'ส่งข้อความถี่เกินไป รอสักครู่ครับ' });
    arr.push(now); chatRate.set(pid, arr);
    const me = await profileOf(pid), name = String((me && me.name) || 'ผู้เล่น').slice(0, 40);
    await query('INSERT INTO game_chat_msgs (sid, from_id, name, body) VALUES ($1,$2,$3,$4)', [sid, pid, name, text]);
    await query('UPDATE game_chat_members SET created_at = now() WHERE sid = $1', [sid]);   // ห้องที่ยังคุยกันอยู่ ไม่ให้ถูกลบตามอายุ 30 วัน
    const room = chats.get(mem.rows[0].host_id); if (room && room.sid === sid) { room.msgs.push({ n: ++room.seq, from: pid, name, t: now, text }); if (room.msgs.length > CHAT_KEEP) room.msgs.splice(0, room.msgs.length - CHAT_KEEP); }
    res.json({ ok: true });
  } catch (err) { console.error('POST /api/game/social/chat/reply error:', err); res.status(500).json({ error: 'เกิดข้อผิดพลาด' }); }
});

/* เสียงชาย/หญิงของคนส่ง (เจ้าของสั่ง 2026-12-29) : ใช้ค่าที่จำไว้ ; ยังไม่มี = ดูคำลงท้ายส่วนใหญ่ในข้อความที่ผ่านมาแล้วจำไว้ ; แอดมินเป็นผู้หญิงเสมอ */
const genderOf = (s) => (/ครับ|ครัฟ|(?<!บัง)(คับ|ฮับ)(?![ก-๙])/.test(s) ? 'm' : /(ค่ะ|คะ|จ้ะ|จ๊ะ)(?![ก-๙])/.test(s) ? 'f' : null);
async function voiceOf(from, said) {
  if (from === ADMIN_PID) return 'f';
  const gt = require('../gameTts'), known = await gt.getGender(from); if (known) return known;
  const all = said.map(genderOf).filter(Boolean); if (!all.length) return 'f';
  const g = all.filter((x) => x === 'm').length * 2 >= all.length ? 'm' : 'f'; await gt.setGender(from, g, false); return g;
}
/* ข้อความแชทที่ส่งถึงเรา อ้างด้วยรหัส ('dm12' หรือ 'farm<เจ้าของฟาร์ม>:<ลำดับ>') ; ไม่ใช่ของเรา = null */
async function findMsg(pid, key) {
  const d = /^dm(\d{1,15})$/.exec(key), f = /^farm(.{1,60}):(\d{1,15})$/.exec(key);
  if (d) {
    const r = await query('SELECT body, a, b, from_id FROM game_dm WHERE id = $1 AND (a = $2 OR b = $2) AND from_id <> $2', [Number(d[1]), pid]), m = r.rows[0]; if (!m) return null;
    const said = await query('SELECT body FROM game_dm WHERE a = $1 AND b = $2 AND from_id = $3 ORDER BY id DESC LIMIT 20', [m.a, m.b, m.from_id]);
    return { text: m.body, from: m.from_id, said: said.rows.map((x) => x.body) };
  }
  if (f && isParticipant(pid, f[1])) {
    const room = chats.get(f[1]), m = room && room.msgs.find((x) => x.n === Number(f[2]) && x.from !== pid); if (!m) return null;
    return { text: m.text, from: m.from, said: room.msgs.filter((x) => x.from === m.from).map((x) => x.text) };
  }
  return null;
}
router.get('/voice/me', async (req, res) => {
  try { const pid = await auth(req, res); if (!pid) return; res.json(pid === ADMIN_PID ? { g: 'f', fixed: true } : { g: await require('../gameTts').getGender(pid) }); } catch (e) { console.error('voice:', e.message); res.status(500).json({ error: 'อ่านไม่สำเร็จ' }); }
});
router.put('/voice/me', async (req, res) => {
  try { const pid = await auth(req, res); if (!pid) return; const g = (req.body || {}).g; if (g !== 'm' && g !== 'f') return res.status(400).json({ error: 'ค่าไม่ถูกต้อง' });
    if (pid === ADMIN_PID) return res.json({ g: 'f', fixed: true }); await require('../gameTts').setGender(pid, g, true); res.json({ g }); } catch (e) { console.error('voice:', e.message); res.status(500).json({ error: 'บันทึกไม่สำเร็จ' }); }
});
router.post('/voice', async (req, res) => {   /* เสียงของคนส่งข้อความนี้ (ใช้กับเสียงอ่านในเครื่อง) */
  try { const pid = await auth(req, res); if (!pid) return; const m = await findMsg(pid, String((req.body || {}).key || '')); if (!m) return res.status(404).json({ error: 'ไม่พบข้อความ' });
    res.json({ g: await voiceOf(m.from, m.said) }); } catch (e) { console.error('voice:', e.message); res.status(500).json({ error: 'อ่านไม่สำเร็จ' }); }
});
/* เสียง Gemini ของข้อความนั้น (ไม่รับข้อความจากหน้าเว็บ) */
router.post('/tts', async (req, res) => {
  try {
    const pid = await auth(req, res); if (!pid) return; const m = await findMsg(pid, String((req.body || {}).key || ''));
    if (!m) return res.status(404).json({ error: 'ไม่พบข้อความ' });
    const text = String(m.text || '').replace(/https?:\/\/\S+/g, 'ลิงก์').replace(/\p{Extended_Pictographic}/gu, '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'ส่งรูปภาพมา';
    const wav = await require('../gameTts').speak(pid, text, await voiceOf(m.from, m.said)); if (!wav) return res.status(402).json({ error: 'เสียงพูดเดือนนี้เต็มงบแล้ว หรือถี่เกินไป' });
    res.set({ 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' }).send(wav);
  } catch (e) { console.error('game tts:', e.message); if (!res.headersSent) res.status(502).json({ error: 'สร้างเสียงไม่สำเร็จ' }); }
});

router.isOnlineId = (pid) => !!isOnline(players.get(pid)); router.auth = auth; router.profileOf = profileOf;   // ใช้ร่วมกับแชทส่วนตัว (gameDm.js)
router._test = { chats, chatRate, CHAT_MAX_LEN, CHAT_PER_MIN, MAX_WATCHERS, players, requests, snaps, adminCache };
module.exports = router;
