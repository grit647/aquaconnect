/* รูปรายงานผลการเลี้ยง (เจ้าของสั่ง 2026-12-30) : เบราว์เซอร์ใน LINE ดาวน์โหลดรูปไม่ได้ จึงฝากรูปไว้ชั่วคราวในหน่วยความจำ แล้วเปิดนอก LINE (ใช้รหัสลับในลิงก์) */
const express = require('express');
const crypto = require('crypto');
const { getUserFromReq } = require('../auth');
const game = require('./game');

const api = express.Router(), view = express.Router();
const temp = new Map(), TEMP_MS = 15 * 60 * 1000, TEMP_MAX = 40;

api.post('/image', (req, res) => {
  const p = game.readPlayer(req), u = p ? null : getUserFromReq(req), who = p ? p.pid : u && u.id;
  if (!who) return res.status(401).json({ error: 'ยังไม่ได้ล็อกอิน' });
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String((req.body && req.body.image) || ''));
  if (!m || m[1].length > 3000000) return res.status(400).json({ error: 'รูปไม่ถูกต้อง' });
  const buf = Buffer.from(m[1], 'base64'), now = Date.now();
  if (buf.length < 8 || buf.readUInt32BE(0) !== 0x89504e47) return res.status(400).json({ error: 'รูปไม่ถูกต้อง' });
  for (const [k, v] of temp) if (v.exp < now || v.owner === who) temp.delete(k);
  while (temp.size >= TEMP_MAX) temp.delete(temp.keys().next().value);
  const token = crypto.randomBytes(18).toString('hex'); temp.set(token, { buf, exp: now + TEMP_MS, owner: who });
  res.json({ url: '/report-img/' + token });
});

view.use((req, res, next) => { res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' }); next(); });
const find = (t) => { const v = temp.get(t); return v && v.exp > Date.now() ? v : null; };
const GONE = 'ลิงก์รูปหมดอายุแล้ว กลับไปที่เกมแล้วกดโหลดรายงานอีกครั้ง';
view.get('/:token.png', (req, res) => {
  const v = find(req.params.token); if (!v) return res.status(404).type('text/plain; charset=utf-8').send(GONE);
  if (req.query.dl) res.set('Content-Disposition', 'attachment; filename="aquaconnect-report.png"');
  res.type('image/png').send(v.buf);
});
view.get('/:token', (req, res) => {
  const t = req.params.token; if (!find(t)) return res.status(404).type('text/plain; charset=utf-8').send(GONE);
  res.type('html').send('<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>บันทึกรายงาน</title></head><body style="margin:0;background:#0b0f1e;color:#e8ecff;font-family:sans-serif;text-align:center;padding:12px">'
    + '<a href="/report-img/' + t + '.png?dl=1" style="display:block;background:#22d3ee;color:#06121c;font-weight:700;text-decoration:none;padding:14px;border-radius:11px;margin-bottom:8px">⬇️ ดาวน์โหลดรูป</a>'
    + '<p style="font-size:13px;color:#8d98c4;margin:0 0 10px">หรือกดค้างที่รูปแล้วเลือกบันทึก • ลิงก์ใช้ได้ 15 นาที</p>'
    + '<img src="/report-img/' + t + '.png" alt="รายงานผลการเลี้ยง" style="max-width:100%;border-radius:10px"></body></html>');
});

module.exports = { api, view };
