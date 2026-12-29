/* หรี่เสียงเกมตอนพูดข้อความแชท (เจ้าของสั่ง 2026-12-29) : เสียงทุกตัวที่ออกลำโพง (ctx.destination) ผ่านตัวหรี่ตัวเดียวกันก่อน ; window.__duck(true) = เหลือ 30% แล้ว __duck(false) ค่อยๆ ดังกลับ
   ต้องโหลดก่อนไฟล์เสียงอื่นทั้งหมด */
(function () {
  'use strict';
  if (!window.AudioNode || !window.AudioDestinationNode) return;
  const LOW = 0.3, orig = AudioNode.prototype.connect, buses = []; let level = 1;
  AudioNode.prototype.connect = function (dest) {
    if (!(dest instanceof AudioDestinationNode) || this.__noDuck) return orig.apply(this, arguments);
    let b = buses.find((x) => x.dest === dest);
    if (!b) { const g = dest.context.createGain(); g.gain.value = level; orig.call(g, dest); b = { dest, g }; buses.push(b); }
    orig.call(this, b.g); return dest;
  };
  window.__duck = (on) => {
    level = on ? LOW : 1;
    buses.forEach((b) => { try { const t = b.dest.context.currentTime, p = b.g.gain; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(level, t + (on ? 0.25 : 0.8)); } catch (e) { /* ข้าม */ } });
  };
})();
