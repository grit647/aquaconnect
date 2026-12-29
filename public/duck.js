/* หรี่เสียงเกมตอนพูดข้อความแชท (เจ้าของสั่ง 2026-12-29) : เสียงทุกตัวที่ออกลำโพง (ctx.destination) ผ่านตัวหรี่ตัวเดียวกันก่อน ; window.__duck(true) = เหลือ 30% แล้ว __duck(false) ค่อยๆ ดังกลับ
   ต้องโหลดก่อนไฟล์เสียงอื่นทั้งหมด */
(function () {
  'use strict';
  /* มือถือ/จอสัมผัส : ไม่แตะเส้นทางเสียงของเกมเลย (เจ้าของแจ้ง 2026-12-29 เสียงเบาแล้วหายบนมือถือ) หรี่เสียงเฉพาะคอม */
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return;
  if (!window.AudioNode || !window.AudioDestinationNode) return;
  const LOW = 0.3, orig = AudioNode.prototype.connect, buses = []; let level = 1;
  AudioNode.prototype.connect = function (dest) {
    if (!(dest instanceof AudioDestinationNode) || this.__noDuck) return orig.apply(this, arguments);
    let b = buses.find((x) => x.dest === dest);
    if (!b) { const g = dest.context.createGain(); g.gain.value = level; orig.call(g, dest); b = { dest, g }; buses.push(b); }
    orig.call(this, b.g); return dest;
  };
  /* คืนเสียงแบบบังคับ (เจ้าของแจ้ง 2026-12-29 มือถือเสียงเบาค้าง) : ไม่พึ่งการไล่ระดับอย่างเดียว ตั้งค่าตรงซ้ำอีกที และหรี่ค้างได้ไม่เกิน 20 วินาที */
  let back = 0, limit = 0;
  const each = (fn) => buses.forEach((b) => { try { fn(b.g.gain, b.dest.context.currentTime); } catch (e) { /* ข้าม */ } });
  const restore = () => { level = 1; each((p) => { p.cancelScheduledValues(0); p.value = 1; }); };
  window.__duck = (on) => {
    clearTimeout(back); clearTimeout(limit);
    level = on ? LOW : 1;
    each((p, t) => { p.cancelScheduledValues(0); p.setTargetAtTime(level, t, on ? 0.08 : 0.25); });
    if (on) limit = setTimeout(restore, 20000); else back = setTimeout(restore, 1500);
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && level === 1) restore(); });
})();
