/* เสียงกดปุ่ม 7 แบบ สุ่มทุกครั้ง (เจ้าของสั่ง 2026-12-23) — สังเคราะห์ด้วย WebAudio ไม่มีไฟล์เสียง
   สวิตช์หลังบ้าน btnSound (ค่าเริ่มต้นเปิด) ; ความดังและเปิดปิดตั้งที่หลังบ้านเท่านั้น (volClick / volAlarm) */
(function () {
  'use strict';
  /* โน้ต = [ชนิดคลื่น, ความถี่เริ่ม, ความถี่จบ, เริ่มที่ (วินาที), ยาว (วินาที), ความดัง] */
  const SOUNDS = [
    ['ป๊อก', [['sine', 420, 180, 0, 0.09, 1]]],
    ['ติ๊ก', [['square', 1900, 1500, 0, 0.035, 0.35]]],
    ['หยดน้ำ', [['sine', 520, 1300, 0, 0.11, 0.9]]],
    ['ติ๊ง', [['sine', 1320, 1320, 0, 0.18, 0.6], ['sine', 1980, 1980, 0, 0.12, 0.25]]],
    ['ฟองอากาศ', [['sine', 300, 640, 0, 0.06, 0.9], ['sine', 480, 980, 0.055, 0.06, 0.7]]],
    ['ไม้เคาะ', [['triangle', 780, 640, 0, 0.06, 1], ['triangle', 1170, 990, 0, 0.035, 0.45]]],
    ['ปิ๊บคู่', [['triangle', 660, 660, 0, 0.05, 0.7], ['triangle', 990, 990, 0.055, 0.07, 0.7]]],
  ];
  let ctx = null, last = -1;
  const mix = (k) => { const f = window.__simFlags || {}, v = Number(f[k]); return f[k] == null || !isFinite(v) ? 1 : Math.max(0, Math.min(200, v)) / 100; };   /* ความดังตั้งที่หลังบ้าน */
  const context = () => { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; if (!ctx) ctx = new AC(); if (ctx.state === 'suspended') ctx.resume(); return ctx; };
  /* เสียงแจ้งเตือนค่าผิดปกติ (เจ้าของสั่ง 2026-12-23 "ดังด้วย") : เหลือง = ติ๊งต่อง 2 รอบ ; แดง = ไซเรนถี่ */
  const two = (at, a, b, len) => [['square', a, a, at, len, 1], ['square', b, b, at + len, len, 1], ['sine', a * 2, a * 2, at, len, 0.8], ['sine', b * 2, b * 2, at + len, len, 0.8]];
  const ALARMS = [[...two(0, 880, 660, 0.2), ...two(0.55, 880, 660, 0.2)], [0, 1, 2, 3].reduce((a, i) => a.concat(two(i * 0.28, 1250, 930, 0.13)), [])];
  function play(i) { tone(SOUNDS[i][1], 0.16 * mix('volClick')); }
  function tone(notes, gain) {
    try {
      if (!context()) return;
      const now = ctx.currentTime + 0.005;
      notes.forEach(([type, f0, f1, at, len, vol]) => {
        const o = ctx.createOscillator(), g = ctx.createGain(), t = now + at;
        o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Math.max(0.0002, gain * vol), t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
      });
    } catch (e) { /* เสียงเล่นไม่ได้ ไม่กระทบเกม */ }
  }
  function random() { let i = Math.floor(Math.random() * (SOUNDS.length - 1)); if (i >= last && last >= 0) i += 1; else if (last < 0) i = Math.floor(Math.random() * SOUNDS.length); last = i; play(i); }   /* ไม่ซ้ำแบบเดิมติดกัน */
  /* กริ่ง "กริ๊งๆ" ตอนมีคนส่งสติกเกอร์ให้ (เจ้าของสั่ง 2026-12-24) : สองช่วง ช่วงละ 7 เคาะถี่ */
  const BELL = [0, 0.42].reduce((a, s) => a.concat(...[0, 1, 2, 3, 4, 5, 6].map((i) => [['sine', 2093, 2093, s + i * 0.042, i === 6 ? 0.28 : 0.05, 1], ['triangle', 3136, 3136, s + i * 0.042, i === 6 ? 0.2 : 0.04, 0.5]])), []);
  const bell = () => tone(BELL, 0.2 * mix('volBell'));
  /* เสียงหยอดกระปุก ตอนได้เครดิต (เจ้าของสั่ง 2026-12-27) : เหรียญกระทบช่อง 2 ที → ตกก้นกระปุก "กุ๊ง" → กลิ้งเบา ๆ */
  const clink = (at, k, v, len) => [['sine', 2630 * k, 2630 * k, at, len, v], ['sine', 4170 * k, 4170 * k, at, len * 0.7, v * 0.6], ['triangle', 5590 * k, 5590 * k, at, len * 0.45, v * 0.35]];
  const COIN = [].concat(clink(0, 1, 1, 0.09), clink(0.075, 1.07, 0.7, 0.07), [['sine', 760, 620, 0.21, 0.22, 1], ['triangle', 1540, 1360, 0.21, 0.12, 0.45]], clink(0.215, 0.82, 0.8, 0.16), clink(0.33, 0.9, 0.4, 0.09), clink(0.4, 0.95, 0.22, 0.12));
  const coin = () => tone(COIN, 0.2 * mix('volBell'));
  let tapped = false, seen = {}; const lastAt = {};
  const alarm = (lv) => tone(ALARMS[lv >= 2 ? 1 : 0], 0.3 * mix('volAlarm'));
  /* เกมส่งรายการเตือนปัจจุบันมาเรื่อย ๆ {ค่า: ระดับ} → ดังเมื่อมีค่าใหม่หรือหนักขึ้น ; ค่าเดิมแกว่งเข้าออกไม่ดังซ้ำใน 60 วิ */
  function watch(keys) {
    if (!tapped || window.__spectate || document.hidden || (window.__simFlags && window.__simFlags.alertSound === false)) return;   /* ยังไม่ดัง = ยังไม่นับว่าเห็น */
    let top = 0; const now = Date.now();
    Object.keys(keys).forEach((k) => { const lv = keys[k]; if (lv > (seen[k] || 0) && now - (lastAt[k + lv] || 0) > 60000) { lastAt[k + lv] = now; if (lv > top) top = lv; } });
    seen = Object.assign({}, keys); if (top) alarm(top);
  }
  window.__clickSound = { play, random, alarm, bell, coin, watch, context, names: SOUNDS.map((s) => s[0]) };
  if (!document.getElementById('musicBtn')) return;   /* หลังบ้าน: ใช้แค่ปุ่มลองฟัง */
  document.addEventListener('pointerdown', () => { tapped = true; if (ctx && ctx.state === 'suspended') ctx.resume(); }, true);
  document.addEventListener('click', (e) => {
    if (!e.isTrusted || (window.__simFlags && window.__simFlags.btnSound === false) ) return;
    const b = e.target && e.target.closest && e.target.closest('button, [role="button"], summary, input[type="checkbox"], input[type="radio"]');
    if (b && !b.disabled) random();
  }, true);
})();
