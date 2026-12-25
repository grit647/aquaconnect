/* เพลงต้อนรับ (เจ้าของสั่ง 2026-12-25) : เริ่มที่หน้าภาพรวมฟาร์ม แล้วเล่นวนต่อตอนเล่นเกมช่วงกลางวัน (แทนเพลงประกอบเดิม)
   ความดังแยก 3 ค่าที่หลังบ้าน : หน้าต้อนรับ volWelcome / ตอนเล่นในบ่อ volDay / กลางคืน volSongNight ; ตกค่ำค่อย ๆ เบาลง ให้เสียงกลางคืน (nightsound.js) เด่นแทน
   หน้าภาพรวมเล่นได้ทุกเวลา ส่วนความเบาตอนกลางคืนใช้เฉพาะตอนอยู่ในบ่อ ; ปิดเสียงเกม/ดูฟาร์มเพื่อน/พักจอ = หยุดพัก
   ใครได้ยิน : แอดมินเสมอ ; ผู้เล่นตามที่เซิร์ฟเวอร์บอก (/api/game/welcome = เปิดให้ทุกคน หรืออยู่ในรายชื่อทดลองหลังบ้าน) */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  let ctxA = null, allowed = false, askedFor = null, askedAt = 0, audio = null, gain = null, broken = false, blocked = false;
  const muted = () => { try { return !!JSON.parse(localStorage.getItem('simMusic') || '{}').muted; } catch (e) { return false; } };
  const vol = (k, d) => { const x = (window.__simFlags || {})[k], v = x == null ? d : Number(x); return Math.max(0, Math.min(200, isFinite(v) ? v : d)) / 100; };
  const night = () => { const s = window.__nightAudio ? window.__nightAudio() : null; if (!s) return 0; const h = ((6 + s.sec / 3600) % 24 + 24) % 24; return h >= 19 || h < 4.5 ? 1 : h >= 18 ? h - 18 : h < 6 ? (6 - h) / 1.5 : 0; };   /* สูตรเดียวกับ nightsound.js */
  const level = () => { if (!document.body.classList.contains('in-3d')) return vol('volWelcome', 100);   /* หน้าภาพรวม = เพลงต้อนรับดังตามปกติ ไม่ว่าเวลาในเกมกี่โมง */
    const n = night(); return vol('volDay', 60) * (1 - n) + vol('volSongNight', 15) * n; };
  const onPage = () => { const p3 = $('pond3d'), set = $('setup'); return !$('splash') && !window.__spectate && !!p3 && p3.hidden && !!set && set.hidden && !document.hidden; };
  function ask() {
    const who = window.__simPlayer; if (!who || allowed || (who === askedFor && Date.now() - askedAt < 60000)) return; askedFor = who; askedAt = Date.now();   /* ยังไม่ได้รับอนุญาต = ถามซ้ำทุกนาที เผื่อเพิ่งเปิดสวิตช์ที่หลังบ้าน */
    if (window.__simAdmin) { allowed = true; return; }
    fetch('/api/game/welcome', { credentials: 'same-origin', cache: 'no-store' }).then((r) => r.json()).then((j) => { allowed = !!(j && j.on); }).catch(() => {});
  }
  const duck = (on) => { window.__welcomeOn = on; if (window.__musicApply) window.__musicApply(); };
  const apply = () => { if (gain) gain.gain.setTargetAtTime(level(), gain.context.currentTime, 0.6); else audio.volume = Math.min(1, level()); };
  const fail = () => { broken = true; duck(false); };
  function start() {
    if (!audio) {
      audio = new Audio('/music/welcome.mp3'); audio.loop = true; audio.addEventListener('error', fail);
      /* ปรับความดังผ่าน WebAudio เพราะ iPhone ไม่ยอมให้ตั้ง audio.volume */
      const ctx = window.__clickSound && window.__clickSound.context();
      if (ctx) { ctxA = ctx; gain = ctx.createGain(); gain.gain.value = level(); ctx.createMediaElementSource(audio).connect(gain); gain.connect(ctx.destination); }
    }
    apply(); blocked = false; audio.play().then(() => duck(true)).catch(() => { blocked = true; });
  }
  const want = () => allowed && !broken && !muted() && !document.hidden && !window.__spectate;
  const mayStart = () => (audio ? true : !$('splash') && (onPage() || night() < 1));   /* เล่นต่อจากที่บันทึกอาจเข้าบ่อเลย ก็เริ่มได้ถ้าเป็นกลางวัน */
  /* iPhone ยอมให้เริ่มเสียงเฉพาะตอนนิ้วยกจากจอ (touchend/click) และตัวเสียงอาจค้าง "พัก" ทั้งที่เพลงเดินอยู่ = เงียบ จึงต้องปลุกตอนแตะด้วย */
  const unlock = () => { if (ctxA && ctxA.state !== 'running') ctxA.resume(); if (want() && mayStart() && (!audio || audio.paused)) start(); };
  ['pointerdown', 'touchend', 'click'].forEach((t) => document.addEventListener(t, unlock, true));
  setInterval(() => {
    ask();
    if (!want()) { if (audio && !audio.paused) audio.pause(); if (window.__welcomeOn && !document.hidden) duck(false); return; }
    if (audio && !audio.paused) { apply(); return; }
    if (!blocked && mayStart()) start();
  }, 700);
})();
