/* เพลงต้อนรับ (เจ้าของสั่ง 2026-12-25) : เริ่มที่หน้าภาพรวมฟาร์ม แล้วเล่นวนต่อตอนเล่นเกมช่วงกลางวัน (แทนเพลงประกอบเดิม)
   ความดังแยก 3 ค่าที่หลังบ้าน : หน้าต้อนรับ volWelcome / ตอนเล่นในบ่อ volDay / กลางคืน volSongNight ; ตกค่ำค่อย ๆ เบาลง ให้เสียงกลางคืน (nightsound.js) เด่นแทน
   หน้าภาพรวมเล่นได้ทุกเวลา ส่วนความเบาตอนกลางคืนใช้เฉพาะตอนอยู่ในบ่อ ; ดูฟาร์มเพื่อน/พักจอ = หยุดพัก ; ไม่ผูกกับปุ่มลำโพง (เจ้าของสั่ง : เป็นเสียงที่ตั้งจากหลังบ้านเหมือนเสียงกลางคืน)
   ใครได้ยิน : แอดมินเสมอ ; ผู้เล่นตามที่เซิร์ฟเวอร์บอก (/api/game/welcome = เปิดให้ทุกคน หรืออยู่ในรายชื่อทดลองหลังบ้าน) */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  let ctx = null, allowed = false, askedFor = null, askedAt = 0, gain = null, broken = false, buf = null, loading = false, src = null, off = 0, t0 = 0;
  const vol = (k, d) => { const x = (window.__simFlags || {})[k], v = x == null ? d : Number(x); return Math.max(0, Math.min(200, isFinite(v) ? v : d)) / 100; };
  const night = () => { const s = window.__nightAudio ? window.__nightAudio() : null; if (!s) return 0; const h = ((6 + s.sec / 3600) % 24 + 24) % 24; return h >= 19 || h < 4.5 ? 1 : h >= 18 ? h - 18 : h < 6 ? (6 - h) / 1.5 : 0; };   /* สูตรเดียวกับ nightsound.js */
  /* เพลงกลางวันถึง 11:00 เวลาในเกม : ดังเต็มถึง 10:00 แล้วค่อย ๆ เบาจนเงียบตอน 11:00 (เจ้าของสั่ง 2026-12-25) */
  const morning = () => { const s = window.__nightAudio ? window.__nightAudio() : null; if (!s) return 1; const h = ((6 + s.sec / 3600) % 24 + 24) % 24; return Math.max(0, Math.min(1, 11 - h)); };
  const level = () => { if (!document.body.classList.contains('in-3d')) return vol('volWelcome', 100);   /* หน้าภาพรวม = เพลงต้อนรับดังตามปกติ ไม่ว่าเวลาในเกมกี่โมง */
    const n = night(); return vol('volDay', 60) * morning() * (1 - n) + vol('volSongNight', 15) * n; };
  const onPage = () => { const p3 = $('pond3d'), set = $('setup'); return !$('splash') && !window.__spectate && !!p3 && p3.hidden && !!set && set.hidden && !document.hidden; };
  function ask() {
    const who = window.__simPlayer; if (!who || allowed || (who === askedFor && Date.now() - askedAt < 60000)) return; askedFor = who; askedAt = Date.now();   /* ยังไม่ได้รับอนุญาต = ถามซ้ำทุกนาที เผื่อเพิ่งเปิดสวิตช์ที่หลังบ้าน */
    if (window.__simAdmin) { allowed = true; return; }
    fetch('/api/game/welcome', { credentials: 'same-origin', cache: 'no-store' }).then((r) => r.json()).then((j) => { allowed = !!(j && j.on); }).catch(() => {});
  }
  const duck = (on) => { window.__welcomeOn = on; if (window.__musicApply) window.__musicApply(); };
  /* เล่นแบบเดียวกับเสียงกลางคืน (ถอดรหัสแล้วเล่นผ่าน WebAudio) : ตัวเล่น <audio> บนมือถือ/ในแอป LINE ไม่ยอมดัง ; ถอดที่ 22 kHz รวมเป็นช่องเดียวให้กินหน่วยความจำน้อย (~19 MB) */
  const apply = () => { if (gain) gain.gain.setTargetAtTime(level(), ctx.currentTime, 0.6); };
  const decode = (ac, data) => new Promise((ok, no) => { ac.decodeAudioData(data, ok, no); });
  function load() {
    if (loading || buf || broken) return; loading = true;
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    fetch('/music/welcome.mp3').then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((data) => { let ac = ctx; try { if (OC) ac = new OC(1, 1, 22050); } catch (e) { /* ใช้ตัวหลัก */ } return decode(ac, data); })
      .then((x) => { const m = ctx.createBuffer(1, x.length, x.sampleRate), out = m.getChannelData(0); for (let c = 0; c < x.numberOfChannels; c++) { const d = x.getChannelData(c); for (let i = 0; i < d.length; i++) out[i] += d[i] / x.numberOfChannels; } buf = m; loading = false; })
      .catch((e) => { broken = true; loading = false; console.warn('welcome song:', e); });
  }
  function start() {
    if (!ctx) { ctx = window.__clickSound && window.__clickSound.context(); if (!ctx) return; }
    if (!buf) { load(); return; }
    if (src) return;
    if (!gain) { gain = ctx.createGain(); gain.gain.value = level(); gain.connect(ctx.destination); }
    src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(gain); t0 = ctx.currentTime; src.start(0, off % buf.duration); duck(true); apply();
  }
  function pause() { if (!src) return; off += ctx.currentTime - t0; try { src.stop(); } catch (e) { /* ข้าม */ } src.disconnect(); src = null; }
  const want = () => allowed && !broken && !document.hidden && !window.__spectate;
  const mayStart = () => (buf || loading ? true : !$('splash') && (onPage() || night() < 1));   /* เล่นต่อจากที่บันทึกอาจเข้าบ่อเลย ก็เริ่มได้ถ้าเป็นกลางวัน */
  /* iPhone ยอมให้เริ่มเสียงเฉพาะตอนนิ้วยกจากจอ (touchend/click) และตัวเสียงอาจค้าง "พัก" ทั้งที่เพลงเดินอยู่ = เงียบ จึงต้องปลุกตอนแตะด้วย */
  const unlock = () => { if (ctx && ctx.state !== 'running') ctx.resume(); if (want() && mayStart()) start(); };
  ['pointerdown', 'touchend', 'click'].forEach((t) => document.addEventListener(t, unlock, true));
  /* บรรทัดสถานะในกล่องเสียง (ปุ่มลำโพง) ไว้ดูว่าทำไมเงียบ */
  window.__welcomeStatus = () => {
    if (!allowed) return '';
    const why = broken ? 'โหลดเพลงไม่สำเร็จ' : loading ? 'กำลังโหลดเพลง' : !src ? 'ยังไม่เริ่มเล่น' : ctx.state !== 'running' ? 'เครื่องยังไม่ยอมให้มีเสียง — แตะจอหนึ่งครั้ง' : 'กำลังเล่น ดัง ' + Math.round(level() * 100) + '%';
    return '🎶 เพลงต้อนรับ: ' + why;
  };
  setInterval(() => {
    ask();
    if (!want()) { pause(); if (window.__welcomeOn && !document.hidden) duck(false); return; }
    if (src) { apply(); return; }
    if (mayStart()) start();
  }, 700);
})();
