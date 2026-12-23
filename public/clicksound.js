/* เสียงกดปุ่ม 7 แบบ สุ่มทุกครั้ง (เจ้าของสั่ง 2026-12-23) — สังเคราะห์ด้วย WebAudio ไม่มีไฟล์เสียง
   สวิตช์หลังบ้าน btnSound (ค่าเริ่มต้นเปิด) ; แยกจากเสียงเพลง: ปิดเพลงแล้วเสียงปุ่มยังดัง ; ปิดเสียงปุ่มได้จากปุ่มของตัวเองในหน้าต่างเพลง (ค่าเริ่มต้นเปิด) */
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
  let off = false; try { off = localStorage.getItem('simClickOff') === '1'; } catch (e) { /* ข้าม */ }
  function play(i) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      if (!ctx) ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime + 0.005;
      SOUNDS[i][1].forEach(([type, f0, f1, at, len, vol]) => {
        const o = ctx.createOscillator(), g = ctx.createGain(), t = now + at;
        o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16 * vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
      });
    } catch (e) { /* เสียงเล่นไม่ได้ ไม่กระทบเกม */ }
  }
  function random() { let i = Math.floor(Math.random() * (SOUNDS.length - 1)); if (i >= last && last >= 0) i += 1; else if (last < 0) i = Math.floor(Math.random() * SOUNDS.length); last = i; play(i); }   /* ไม่ซ้ำแบบเดิมติดกัน */
  window.__clickSound = { play, random, names: SOUNDS.map((s) => s[0]) };
  if (!document.getElementById('musicBtn')) return;   /* หลังบ้าน: ใช้แค่ปุ่มลองฟัง */
  const sw = document.getElementById('clickSndBtn');
  if (sw) {
    const paint = () => { sw.textContent = off ? '🔕 เสียงปุ่มกด: ปิด' : '🔔 เสียงปุ่มกด: เปิด'; };
    sw.addEventListener('click', () => { off = !off; try { localStorage.setItem('simClickOff', off ? '1' : '0'); } catch (e) { /* ข้าม */ } paint(); if (!off) random(); });
    paint();
  }
  document.addEventListener('click', (e) => {
    if (!e.isTrusted || (window.__simFlags && window.__simFlags.btnSound === false) ) return;
    if (off && !(e.target && e.target.id === 'clickSndBtn')) return;
    const b = e.target && e.target.closest && e.target.closest('button, [role="button"], summary, input[type="checkbox"], input[type="radio"]');
    if (b && !b.disabled) random();
  }, true);
})();
