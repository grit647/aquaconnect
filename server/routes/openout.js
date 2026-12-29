/* เล่นต่อในเบราว์เซอร์ (เจ้าของสั่ง 2026-12-29) : คนที่เล่นใน LINE แล้วหลุดบ่อย ย้ายไป Chrome/Safari โดยไม่ต้องล็อกอินใหม่
 * ลิงก์เข้าบัญชีใช้ได้ครั้งเดียว อายุ 2 นาที เก็บในหน่วยความจำ ; สวิตช์หลังบ้านปิดเป็นค่าเริ่มต้น (รายชื่อผู้ทดสอบใช้ได้ก่อน) */
const express = require('express');
const crypto = require('crypto');
const { query } = require('../db');
const { getUserFromReq } = require('../auth');
const game = require('./game');

const api = express.Router(), go = express.Router();
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => { console.error('openout error:', e.message); res.status(500).json({ error: 'ทำรายการไม่สำเร็จ' }); });
api.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

async function settings() {
  const r = await query("SELECT value FROM app_settings WHERE key = 'open_browser'"), v = (r.rows[0] && r.rows[0].value) || {};
  return { on: v.on === true, testers: Array.isArray(v.testers) ? v.testers.map(String) : [] };
}
async function activePlayer(pid) { const r = await query('SELECT name, status FROM game_players WHERE id = $1', [pid]); return r.rows[0] && r.rows[0].status === 'active' ? r.rows[0] : null; }
async function allowed(req) {
  const t = game.readPlayer(req); if (!t) return null;
  const p = await activePlayer(t.pid); if (!p) return null;
  const s = await settings(), list = s.testers.map((x) => x.trim().toLowerCase());
  return s.on || list.includes(String(t.pid).toLowerCase()) || list.includes(String(p.name || '').trim().toLowerCase()) ? t.pid : null;
}
async function isAdmin(req) {
  const u = getUserFromReq(req); if (!u) return false;
  const r = await query("SELECT is_admin FROM users WHERE id = $1 AND status = 'active'", [u.id]); return !!(r.rows[0] && r.rows[0].is_admin);
}

api.get('/settings', wrap(async (req, res) => { if (!await isAdmin(req)) return res.status(403).json({ error: 'เฉพาะแอดมิน' }); res.json(await settings()); }));
api.put('/settings', wrap(async (req, res) => {
  if (!await isAdmin(req)) return res.status(403).json({ error: 'เฉพาะแอดมิน' });
  const b = req.body || {};
  if (typeof b.on !== 'boolean' || !Array.isArray(b.testers)) return res.status(400).json({ error: 'ค่าไม่ถูกต้อง' });
  const v = { on: b.on, testers: b.testers.map((x) => String(x).trim().slice(0, 100)).filter(Boolean).slice(0, 30) };
  await query("INSERT INTO app_settings (key, value) VALUES ('open_browser', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [JSON.stringify(v)]);
  res.json(v);
}));
api.get('/me', wrap(async (req, res) => { res.json({ ok: !!await allowed(req) }); }));

const links = new Map(), LINK_MS = 2 * 60 * 1000;
api.post('/link', wrap(async (req, res) => {
  const pid = await allowed(req);
  if (!pid) return res.status(403).json({ error: 'ยังไม่เปิดให้ใช้งาน' });
  const now = Date.now(); for (const [k, v] of links) if (v.exp < now || v.pid === pid) links.delete(k);
  const token = crypto.randomBytes(24).toString('hex'); links.set(token, { pid, exp: now + LINK_MS });
  res.json({ url: '/go/' + token });
}));

/* หน้าเปิดจากลิงก์ : ต้องกดปุ่มจึงใช้ลิงก์ (ตัวดึงตัวอย่างลิงก์จะไม่ทำให้ลิงก์เสียก่อน และผู้เล่นเห็นชื่อบัญชีก่อนเข้า) */
go.use((req, res, next) => { res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' }); next(); });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const page = (body) => '<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>เล่นต่อ — AquaConnect</title></head><body style="margin:0;background:#0b0f1e;color:#e8ecff;font-family:sans-serif;text-align:center;padding:40px 18px">' + body + '</body></html>';
const GONE = page('<p>ลิงก์หมดอายุหรือถูกใช้แล้ว</p><p style="color:#8d98c4">กลับไปที่เกมใน LINE แล้วกด "เล่นต่อในเบราว์เซอร์" อีกครั้ง</p><p><a href="/sim" style="color:#22d3ee">ไปหน้าเกม</a></p>');
const find = (t) => { const v = links.get(t); return v && v.exp > Date.now() ? v : null; };
go.get('/:token', wrap(async (req, res) => {
  const v = find(req.params.token), p = v && await activePlayer(v.pid);
  if (!p) return res.status(404).type('html').send(GONE);
  res.type('html').send(page('<p style="font-size:18px">บัญชี <b>' + esc(p.name || 'ผู้เล่น') + '</b></p><form method="post" action="/go/' + req.params.token + '"><button style="font:700 18px sans-serif;background:#22d3ee;color:#06121c;border:0;border-radius:12px;padding:16px 28px">▶ เข้าเล่นต่อ</button></form>'));
}));
go.post('/:token', wrap(async (req, res) => {
  if (req.get('sec-fetch-site') === 'cross-site') return res.status(403).type('html').send(GONE);
  const v = find(req.params.token); links.delete(req.params.token);
  if (!v || !await activePlayer(v.pid)) return res.status(404).type('html').send(GONE);
  game.setCookie(req, res, v.pid);
  res.redirect(303, '/sim');
}));

module.exports = { api, go };
