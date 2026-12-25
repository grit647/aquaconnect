/* เพลงต้อนรับหน้าภาพรวมฟาร์ม (เจ้าของสั่ง 2026-12-25) : เล่นครั้งเดียวต่อการเปิดเกม ; ออกจากหน้านี้ = ค่อย ๆ หยุด ; ปิดเสียงเกม = ไม่เล่น
   ใครได้ยิน : แอดมินเสมอ ; ผู้เล่นตามที่เซิร์ฟเวอร์บอก (/api/game/welcome = เปิดให้ทุกคน หรืออยู่ในรายชื่อทดลองหลังบ้าน) */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  let allowed = false, askedFor = null, audio = null, gain = null, done = false, stopping = false, blocked = false;
  const muted = () => { try { return !!JSON.parse(localStorage.getItem('simMusic') || '{}').muted; } catch (e) { return false; } };
  const level = () => { const v = Number((window.__simFlags || {}).volWelcome == null ? 100 : window.__simFlags.volWelcome); return Math.max(0, Math.min(200, isFinite(v) ? v : 100)) / 100; };
  const onPage = () => { const p3 = $('pond3d'), set = $('setup'); return !$('splash') && !window.__spectate && !!p3 && p3.hidden && !!set && set.hidden && !document.hidden; };
  function ask() {
    const who = window.__simPlayer; if (!who || who === askedFor) return; askedFor = who;
    if (window.__simAdmin) { allowed = true; return; }
    fetch('/api/game/welcome', { credentials: 'same-origin', cache: 'no-store' }).then((r) => r.json()).then((j) => { allowed = !!(j && j.on); }).catch(() => {});
  }
  const duck = (on) => { window.__welcomeOn = on; if (window.__musicApply) window.__musicApply(); };
  function finish() { done = true; if (audio) { audio.pause(); audio.removeAttribute('src'); audio = null; } duck(false); }
  function start() {
    if (!audio) {
      audio = new Audio('/music/welcome.mp3'); audio.addEventListener('ended', finish); audio.addEventListener('error', finish);
      /* ปรับความดังผ่าน WebAudio เพราะ iPhone ไม่ยอมให้ตั้ง audio.volume */
      const ctx = window.__clickSound && window.__clickSound.context();
      if (ctx) { gain = ctx.createGain(); ctx.createMediaElementSource(audio).connect(gain); gain.connect(ctx.destination); }
    }
    if (gain) gain.gain.value = level(); else audio.volume = Math.min(1, level());
    blocked = false; audio.play().then(() => duck(true)).catch(() => { blocked = true; });
  }
  document.addEventListener('pointerdown', () => { if (blocked && !done && allowed && onPage() && !muted()) start(); });
  setInterval(() => {
    if (done) return; ask(); if (!allowed) return;
    const playing = audio && !audio.paused;
    if (document.hidden) { if (playing) audio.pause(); return; }
    if (playing) {
      if (muted() || !onPage()) { if (!stopping) { stopping = true; if (gain) gain.gain.setTargetAtTime(0, gain.context.currentTime, 0.25); setTimeout(finish, 900); } return; }
      if (gain) gain.gain.value = level(); else audio.volume = Math.min(1, level());
    } else if (onPage() && !muted() && !blocked && !stopping) start();
  }, 700);
})();
