/* เพลงต้อนรับ (เจ้าของสั่ง 2026-12-25) : เริ่มที่หน้าภาพรวมฟาร์ม แล้วเล่นวนต่อตอนเล่นเกมช่วงกลางวัน (แทนเพลงประกอบเดิม)
   ความดังแยก 3 ค่าที่หลังบ้าน : หน้าต้อนรับ volWelcome / ตอนเล่นในบ่อ volDay / กลางคืน volSongNight ; ตกค่ำค่อย ๆ เบาลง ให้เสียงกลางคืน (nightsound.js) เด่นแทน
   หน้าภาพรวมเล่นได้ทุกเวลา ส่วนความเบาตอนกลางคืนใช้เฉพาะตอนอยู่ในบ่อ ; ดูฟาร์มเพื่อน/พักจอ = หยุดพัก ; ไม่ผูกกับปุ่มลำโพง (เจ้าของสั่ง : เป็นเสียงที่ตั้งจากหลังบ้านเหมือนเสียงกลางคืน)
   ใครได้ยิน : แอดมินเสมอ ; ผู้เล่นตามที่เซิร์ฟเวอร์บอก (/api/game/welcome = เปิดให้ทุกคน หรืออยู่ในรายชื่อทดลองหลังบ้าน) */
/* เพลงบ่าย (เจ้าของสั่ง 2026-12-25) : ในบ่อ 15:00-17:00 ค่อย ๆ เบาลงช่วง 16:00-17:00 (เจ้าของสั่ง 2026-12-26) ; ความดัง volEvening */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  let ctx = null, allowed = false, askedFor = null, askedAt = 0;
  const track = (url, name) => ({ url, name, gain: null, broken: false, buf: null, loading: false, src: null, off: 0, t0: 0 });
  const DAY = track('/music/welcome.mp3', 'เพลงต้อนรับ'), PM = track('/music/afternoon.mp3', 'เพลงบ่าย');
  const vol = (k, d) => { const x = (window.__simFlags || {})[k], v = x == null ? d : Number(x); return Math.max(0, Math.min(200, isFinite(v) ? v : d)) / 100; };
  const night = () => { const s = window.__nightAudio ? window.__nightAudio() : null; if (!s) return 0; const h = ((6 + s.sec / 3600) % 24 + 24) % 24; return h >= 19 || h < 4.5 ? 1 : h >= 18 ? h - 18 : h < 6 ? (6 - h) / 1.5 : 0; };   /* สูตรเดียวกับ nightsound.js */
  /* เพลงเช้าถึง 08:00 เวลาในเกม : ดังเต็มถึง 07:00 แล้วค่อย ๆ เบาจนเงียบตอน 08:00 (เจ้าของสั่ง 2026-12-26) */
  const hour = () => { const s = window.__nightAudio ? window.__nightAudio() : null; return s ? ((6 + s.sec / 3600) % 24 + 24) % 24 : null; };
  const in3d = () => document.body.classList.contains('in-3d');
  const morning = () => { const h = hour(); return h == null ? 1 : Math.max(0, Math.min(1, 8 - h)); };
  const level = (t) => {
    const h = hour(), n = night();
    if (t === PM) return in3d() && h != null && h >= 15 && h < 17 ? vol('volEvening', 60) * Math.min(1, 17 - h) : 0;
    if (!in3d()) return vol('volWelcome', 100);   /* หน้าภาพรวม = เพลงต้อนรับดังตามปกติ ไม่ว่าเวลาในเกมกี่โมง */
    return vol('volDay', 60) * morning() * (1 - n) + vol('volSongNight', 15) * n;
  };
  const onPage = () => { const p3 = $('pond3d'), set = $('setup'); return !$('splash') && !window.__spectate && !!p3 && p3.hidden && !!set && set.hidden && !document.hidden; };
  function ask() {
    const who = window.__simPlayer; if (!who || allowed || (who === askedFor && Date.now() - askedAt < 60000)) return; askedFor = who; askedAt = Date.now();   /* ยังไม่ได้รับอนุญาต = ถามซ้ำทุกนาที เผื่อเพิ่งเปิดสวิตช์ที่หลังบ้าน */
    if (window.__simAdmin) { allowed = true; return; }
    fetch('/api/game/welcome', { credentials: 'same-origin', cache: 'no-store' }).then((r) => r.json()).then((j) => { allowed = !!(j && j.on); }).catch(() => {});
  }
  const duck = (on) => { window.__welcomeOn = on; if (window.__musicApply) window.__musicApply(); };
  /* เล่นแบบเดียวกับเสียงกลางคืน (ถอดรหัสแล้วเล่นผ่าน WebAudio) : ตัวเล่น <audio> บนมือถือ/ในแอป LINE ไม่ยอมดัง ; ถอดที่ 22 kHz รวมเป็นช่องเดียวให้กินหน่วยความจำน้อย (~19 MB ต่อเพลงยาว 3.5 นาที) */
  const apply = (t) => { if (t.gain) t.gain.gain.setTargetAtTime(level(t), ctx.currentTime, 0.6); };
  const decode = (ac, data) => new Promise((ok, no) => { ac.decodeAudioData(data, ok, no); });
  function load(t) {
    if (t.loading || t.buf || t.broken) return; t.loading = true;
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    fetch(t.url).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((data) => { let ac = ctx; try { if (OC) ac = new OC(1, 1, 22050); } catch (e) { /* ใช้ตัวหลัก */ } return decode(ac, data); })
      .then((x) => { const m = ctx.createBuffer(1, x.length, x.sampleRate), out = m.getChannelData(0); for (let c = 0; c < x.numberOfChannels; c++) { const d = x.getChannelData(c); for (let i = 0; i < d.length; i++) out[i] += d[i] / x.numberOfChannels; } t.buf = m; t.loading = false; })
      .catch((e) => { t.broken = true; t.loading = false; console.warn('game song:', t.url, e); });
  }
  function start(t) {
    if (!ctx) { ctx = window.__clickSound && window.__clickSound.context(); if (!ctx) return; }
    if (!t.buf) { load(t); return; }
    if (t.src) return;
    if (!t.gain) { t.gain = ctx.createGain(); t.gain.gain.value = 0; t.gain.connect(ctx.destination); }
    t.src = ctx.createBufferSource(); t.src.buffer = t.buf; t.src.loop = true; t.src.connect(t.gain); t.t0 = ctx.currentTime; t.src.start(0, t.off % t.buf.duration); duck(true); apply(t);
  }
  function pause(t) { if (!t.src) return; t.off += ctx.currentTime - t.t0; try { t.src.stop(); } catch (e) { /* ข้าม */ } t.src.disconnect(); t.src = null; }
  /* เพลงที่ถึงเวลา = เล่น/ปรับความดัง ; ไม่ถึงเวลา = พักไว้ (จำตำแหน่งเดิม) */
  function run() {
    [DAY, PM].forEach((t) => {
      if (level(t) <= 0) { pause(t); return; }
      if (t.src) apply(t); else if (mayStart(t)) start(t);
    });
  }
  const want = () => allowed && !document.hidden && !window.__spectate;
  const mayStart = (t) => (t.broken ? false : t.buf || t.loading ? true : !$('splash') && (onPage() || night() < 1));   /* เล่นต่อจากที่บันทึกอาจเข้าบ่อเลย ก็เริ่มได้ถ้าเป็นกลางวัน */
  /* iPhone ยอมให้เริ่มเสียงเฉพาะตอนนิ้วยกจากจอ (touchend/click) และตัวเสียงอาจค้าง "พัก" ทั้งที่เพลงเดินอยู่ = เงียบ จึงต้องปลุกตอนแตะด้วย */
  const unlock = () => { if (ctx && ctx.state !== 'running') ctx.resume(); if (want()) run(); };
  ['pointerdown', 'touchend', 'click'].forEach((t) => document.addEventListener(t, unlock, true));
  /* บรรทัดสถานะในกล่องเสียง (ปุ่มลำโพง) ไว้ดูว่าทำไมเงียบ */
  window.__welcomeStatus = () => {
    if (!allowed) return '';
    const t = level(PM) > 0 ? PM : DAY;
    const why = t.broken ? 'โหลดเพลงไม่สำเร็จ' : t.loading ? 'กำลังโหลดเพลง' : level(t) <= 0 ? 'นอกเวลาเล่น' : !t.src ? 'ยังไม่เริ่มเล่น' : ctx.state !== 'running' ? 'เครื่องยังไม่ยอมให้มีเสียง — แตะจอหนึ่งครั้ง' : 'กำลังเล่น ดัง ' + Math.round(level(t) * 100) + '%';
    return '🎶 ' + t.name + ': ' + why;
  };
  setInterval(() => {
    ask();
    if (!want()) { pause(DAY); pause(PM); if (window.__welcomeOn && !document.hidden) duck(false); return; }
    run();
  }, 700);
})();
