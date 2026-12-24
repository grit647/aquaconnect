'use strict';
/* แจ้งเข้า/ออก/พักหน้าจอ/หลุด ในแถบกิจกรรมเพื่อน (เจ้าของสั่ง 2026-12-23) — เก็บในหน่วยความจำ ไม่แตะฐานข้อมูล
   state: on = กำลังเล่น • away = พักหน้าจอ/สลับแอป • left = ปิดหน้าเกม • lost = สัญญาณหายเอง (เด้ง/เน็ตหลุด) */
const GRACE_MS = 8000;          // พัก/ออกไม่ถึงเท่านี้ (รีเฟรช อัปเดตเกม สลับแอปแป๊บเดียว) ไม่แจ้ง
const LOST_MS = 45 * 1000;      // กำลังเล่นแล้วเงียบนานกว่านี้ = หลุด
const KEEP_MS = 2 * 60 * 1000;  // เก็บเหตุการณ์ไว้ให้คนอื่นรับ
let events = [], lastN = 0;
function emit(p, text, now) { lastN = Math.max(now, lastN + 1); events.push({ n: lastN, pid: p.pid, name: p.name, text }); if (events.length > 40) events = events.slice(-40); }
function beat(p, now = Date.now()) {
  if (!p.state) emit(p, '👋 เข้าเกมแล้ว', now);
  else if (p.state !== 'on' && p.told) emit(p, p.state === 'left' ? '👋 เข้าเกมแล้ว' : '▶️ กลับเข้าเกมแล้ว', now);
  p.state = 'on'; p.told = false;
}
function signal(p, s, now = Date.now()) {
  if (!p || !p.state || (s !== 'away' && s !== 'left') || (s === 'away' && p.state === 'left')) return;
  p.state = s; p.since = now; p.told = false;
}
function tick(list, now = Date.now()) {
  for (const p of list) {
    if (p.state === 'on' && now - p.seen > LOST_MS) { p.state = 'lost'; p.told = true; emit(p, '⚠️ หลุดจากเกม', now); }
    else if ((p.state === 'away' || p.state === 'left') && !p.told && now - p.since >= GRACE_MS) { p.told = true; emit(p, p.state === 'away' ? '😴 พักหน้าจอ' : '🚪 ออกจากเกมแล้ว', now); }
  }
  events = events.filter((e) => now - e.n < KEEP_MS);
}
function drop(p, now = Date.now()) { if (p.state === 'away') emit(p, '🚪 ออกจากเกมแล้ว', now); }   // พักหน้าจอนานจนถูกตัดออกจากรายชื่อ
const recent = (exceptPid) => events.filter((e) => e.pid !== exceptPid).map((e) => ({ n: e.n, name: e.name, text: e.text }));
/* สติกเกอร์ให้กิจกรรม : จำกิจกรรมล่าสุดของแต่ละคน (ข้อความมาจากเซิร์ฟเวอร์เอง ผู้ส่งแก้ไม่ได้) ส่งได้คนละครั้งต่อ 3 วิ */
const STICKERS = 8, GAP_MS = 3000;
function addAct(p, n, text) { p.acts = (p.acts || []).concat({ n, text }).slice(-8); }
function react(from, to, n, s, now = Date.now()) {
  if (!from || !to || from === to || to.pid === from.pid || !Number.isInteger(s) || s < 0 || s >= STICKERS) return 'bad';
  if (now - (from.reactAt || 0) < GAP_MS) return 'fast';
  const act = (to.acts || []).find((a) => a.n === n); if (!act || (to.state && to.state !== 'on')) return 'gone';
  from.reactAt = now; to.inbox = (to.inbox || []).concat({ name: from.name, pic: from.pic || '', s, text: act.text }).slice(-10); return 'ok';
}
const take = (p) => { const m = p.inbox || []; p.inbox = []; return m; };
module.exports = { beat, signal, tick, drop, recent, addAct, react, take };
