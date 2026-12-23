/* เสียงกลางคืน: จิ้งหรีด กบ เขียด อึ่งอ่าง (เจ้าของสั่ง 2026-12-23) — สังเคราะห์ด้วย WebAudio ไม่มีไฟล์เสียง ; สุ่มใหม่ทุกคืน ; หลังฝนกบร้องดังขึ้น
   ความดังตั้งที่หลังบ้านเท่านั้น (volCricket / volFrog, 0–200) ; สวิตช์ nightSound */
(function () {
  'use strict';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const flags = () => window.__simFlags || {};
  const vol = (k) => { const v = Number(flags()[k]); return flags()[k] == null || !isFinite(v) ? 1 : Math.max(0, Math.min(200, v)) / 100; };
  let ctx = null, buses = null, voices = [], night = null, wetUntil = 0, tapped = false, previewUntil = 0, level = 0;
  function out() {
    if (!buses) { const mk = () => { const g = ctx.createGain(); g.gain.value = 0; g.connect(ctx.destination); return g; }; buses = { cricket: mk(), frog: mk() }; }
    return buses;
  }
  /* โน้ตสั้น 1 พยางค์ ; am = สั่นความดัง (Hz) ทำเสียงแหบของกบ ; band = กรองย่านเสียง */
  function syl(bus, t, o) {
    const osc = ctx.createOscillator(), g = ctx.createGain(); let tail = g;
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(o.f, t); osc.frequency.exponentialRampToValueAtTime(o.f2 || o.f, t + o.len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.g, t + Math.min(0.02, o.len / 4)); g.gain.setValueAtTime(o.g, t + o.len * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + o.len);
    osc.connect(g);
    if (o.band) { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = o.band; bp.Q.value = 2.5; tail.connect(bp); tail = bp; }
    if (o.am) { const amp = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain(); amp.gain.value = 0.55; lfo.type = 'square'; lfo.frequency.value = o.am; depth.gain.value = 0.45; lfo.connect(depth); depth.connect(amp.gain); tail.connect(amp); tail = amp; lfo.start(t); lfo.stop(t + o.len + 0.05); }
    let pan = null; if (ctx.createStereoPanner) { pan = ctx.createStereoPanner(); pan.pan.value = o.pan || 0; tail.connect(pan); tail = pan; }
    tail.connect(bus); osc.start(t); osc.stop(t + o.len + 0.05);
  }
  const CALL = {
    cricket: (v, t, bus) => { for (let i = 0; i < v.pulses; i++) syl(bus, t + i * 0.042, { f: v.f, len: 0.028, g: 0.05 * v.near, pan: v.pan }); },
    trill: (v, t, bus) => syl(bus, t, { f: v.f, len: rnd(0.8, 2.2), g: 0.025 * v.near, am: 38, pan: v.pan }),
    frog: (v, t, bus) => { for (let i = 0; i < v.pulses; i++) syl(bus, t + i * 0.34, { type: 'sawtooth', f: v.f, f2: v.f * 0.85, len: 0.24, g: 0.22 * v.near, am: 42, band: v.f * 3.4, pan: v.pan }); },
    khiat: (v, t, bus) => { for (let i = 0; i < v.pulses; i++) syl(bus, t + i * 0.19, { type: 'square', f: v.f, f2: v.f * 1.18, len: 0.11, g: 0.07 * v.near, am: 70, band: v.f * 2.6, pan: v.pan }); },
    ueng: (v, t, bus) => { syl(bus, t, { type: 'sawtooth', f: v.f, f2: v.f * 1.04, len: 0.55, g: 0.24 * v.near, am: 24, band: v.f * 2.4, pan: v.pan }); syl(bus, t + 0.75, { type: 'sawtooth', f: v.f * 0.74, f2: v.f * 0.7, len: 0.65, g: 0.24 * v.near, am: 20, band: v.f * 2, pan: v.pan }); },
  };
  /* ชนิด, กลุ่มเสียง, จำนวนตัว [ต่ำสุด,สูงสุด], ความถี่, พักระหว่างร้อง (วินาที), จำนวนพยางค์ */
  const KINDS = [
    ['cricket', 'cricket', [3, 7], [3900, 5200], [0.35, 1.1], [3, 5]],
    ['trill', 'cricket', [0, 2], [2600, 3300], [1.5, 6], [1, 1]],
    ['frog', 'frog', [0, 3], [150, 230], [1.8, 7], [1, 4]],
    ['khiat', 'frog', [0, 4], [380, 560], [1.2, 6], [2, 6]],
    ['ueng', 'frog', [0, 2], [170, 240], [3, 10], [1, 1]],
  ];
  function planNight(wet) {
    voices = [];
    KINDS.forEach(([k, bus, n, f, gap, pulses]) => {
      let count = Math.round(rnd(n[0], n[1])); if (wet && bus === 'frog') count += 1 + Math.round(rnd(0, 2));
      for (let i = 0; i < count; i++) voices.push({ k, bus, f: rnd(f[0], f[1]), gap, pulses: Math.round(rnd(pulses[0], pulses[1])), near: rnd(0.35, 1), pan: rnd(-0.8, 0.8), next: 0 });
    });
  }
  function tick() {
    const s = window.__nightAudio ? window.__nightAudio() : null, preview = Date.now() < previewUntil;
    if (s && s.rain) wetUntil = s.sec + 6 * 3600;   /* หลังฝนตก 6 ชม.เกม พื้นยังแฉะ กบร้องดัง */
    const on = !!(preview || (tapped && !document.hidden && !window.__spectate && s && s.night != null && flags().nightSound !== false));
    if (!ctx) { if (!on) return; const c = window.__clickSound && window.__clickSound.context(); if (!c) return; ctx = c; }
    level = on ? Math.min(1, level + 0.05) : 0;   /* ค่อยๆ ดังขึ้นตอนค่ำ */
    const wet = !!(s && s.sec < wetUntil), B = out();
    B.cricket.gain.setTargetAtTime(level * vol('volCricket'), ctx.currentTime, 0.2); B.frog.gain.setTargetAtTime(level * vol('volFrog') * (wet ? 1.4 : 1), ctx.currentTime, 0.2);
    if (!on) { night = null; return; }
    const key = preview ? 'preview' : s.night + (wet ? 'w' : '');
    if (night !== key) { night = key; planNight(wet || preview); }
    const now = ctx.currentTime;
    voices.forEach((v) => {
      if (!v.next) v.next = now + rnd(0, v.gap[1]);
      if (v.next < now) v.next = now + rnd(0, 0.5);
      while (v.next < now + 0.5) { CALL[v.k](v, v.next, B[v.bus]); v.next += rnd(v.gap[0], v.gap[1]) + v.pulses * 0.1; }
    });
  }
  document.addEventListener('pointerdown', () => { tapped = true; if (ctx && ctx.state === 'suspended') ctx.resume(); }, true);
  setInterval(() => { try { tick(); } catch (e) { /* เสียงพลาดไม่กระทบเกม */ } }, 200);
  window.__nightSound = { preview: (sec) => { previewUntil = Date.now() + (sec || 12) * 1000; night = null; level = 1; }, stop: () => { previewUntil = 0; }, state: () => ({ voices: voices.length, level }) };
})();
