/* เสียงกลางคืน (เจ้าของสั่ง 2026-12-23): เสียงอัดจริง CC0 จาก bigsoundbank.com — sim-assets/night-field.mp3 (ทุ่งกลางคืน) + night-frogs.mp3 (กบ)
   วนซ้ำแบบซ้อนหัวท้าย ; สุ่มความดัง/ความเร็วใหม่ทุกคืน ; หลังฝนกบดังขึ้น ; ความดังตั้งที่หลังบ้านเท่านั้น (volCricket / volFrog 0–200) ; สวิตช์ nightSound */
(function () {
  'use strict';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const flags = () => window.__simFlags || {};
  const vol = (k) => { const v = Number(flags()[k]); return flags()[k] == null || !isFinite(v) ? 1 : Math.max(0, Math.min(200, v)) / 100; };
  const FADE = 2.5;
  const LAYERS = { field: { url: '/sim-assets/night-field.mp3?v=1', base: 0.6 }, frog: { url: '/sim-assets/night-frogs.mp3?v=1', base: 0.45 } };
  let ctx = null, night = null, wetUntil = 0, tapped = false, previewUntil = 0;
  /* โหลดตอนได้ใช้จริง ; ถอดรหัสที่ 22 kHz แล้วรวมเป็นช่องเดียว (กินหน่วยความจำราว 1/4) */
  function load(L) {
    if (L.buf || L.busy) return; L.busy = true;
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    fetch(L.url).then((r) => { if (!r.ok) throw new Error('x'); return r.arrayBuffer(); })
      .then((ab) => new Promise((ok, no) => { new Off(1, 1, 22050).decodeAudioData(ab, ok, no); }))
      .then((b) => {
        const m = ctx.createBuffer(1, b.length, b.sampleRate), d = m.getChannelData(0);
        for (let c = 0; c < b.numberOfChannels; c++) { const s = b.getChannelData(c); for (let i = 0; i < b.length; i++) d[i] += s[i] / b.numberOfChannels; }
        L.buf = m;
      }).catch(() => { setTimeout(() => { L.busy = false; }, 30000); });
  }
  function loop(L) {
    if (!L.buf) return;
    if (!L.bus) { L.bus = ctx.createGain(); L.bus.gain.value = 0; L.bus.connect(ctx.destination); L.srcs = []; L.next = 0; }
    const now = ctx.currentTime; if (L.next < now) L.next = now + 0.05;
    if (L.next > now + 0.6) return;
    const s = ctx.createBufferSource(), g = ctx.createGain(), rate = L.rate || 1, len = L.buf.duration / rate, t = L.next;
    s.buffer = L.buf; s.playbackRate.value = rate;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + FADE); g.gain.setValueAtTime(1, t + len - FADE); g.gain.linearRampToValueAtTime(0.0001, t + len);
    s.connect(g); g.connect(L.bus); s.start(t); s.stop(t + len);
    L.srcs.push(s); if (L.srcs.length > 3) L.srcs.shift();
    L.next = t + len - FADE;
  }
  function halt(L) { if (!L.bus) return; L.srcs.forEach((s) => { try { s.stop(); } catch (e) { /* จบไปแล้ว */ } }); L.bus.disconnect(); L.bus = null; L.srcs = []; }
  function tick() {
    const s = window.__nightAudio ? window.__nightAudio() : null, preview = Date.now() < previewUntil;
    if (s && s.rain) wetUntil = s.sec + 6 * 3600;   /* หลังฝนตก 6 ชม.เกม พื้นยังแฉะ กบร้องดัง */
    const on = !!(preview || (tapped && !document.hidden && !window.__spectate && s && s.night != null && flags().nightSound !== false));
    if (!on) { night = null; Object.values(LAYERS).forEach(halt); return; }
    if (!ctx) { ctx = window.__clickSound && window.__clickSound.context(); if (!ctx) return; }
    const wet = !preview && !!(s && s.sec < wetUntil), key = preview ? 'preview' : s.night;
    if (night !== key) {   /* คืนใหม่ = สุ่มใหม่ : บางคืนกบแทบไม่ร้อง */
      night = key; LAYERS.field.mix = preview ? 1 : rnd(0.65, 1); LAYERS.frog.mix = preview ? 1 : rnd(0.2, 1);
      Object.values(LAYERS).forEach((L) => { L.rate = preview ? 1 : rnd(0.95, 1.05); });
    }
    Object.entries(LAYERS).forEach(([k, L]) => {
      load(L); loop(L); if (!L.bus) return;
      const level = k === 'frog' ? vol('volFrog') * (wet ? 1.4 : L.mix) : vol('volCricket') * L.mix;
      L.bus.gain.setTargetAtTime(L.base * level, ctx.currentTime, 0.3);
    });
  }
  document.addEventListener('pointerdown', () => { tapped = true; if (ctx && ctx.state === 'suspended') ctx.resume(); }, true);
  setInterval(() => { try { tick(); } catch (e) { /* เสียงพลาดไม่กระทบเกม */ } }, 200);
  window.__nightSound = { preview: (sec) => { previewUntil = Date.now() + (sec || 12) * 1000; night = null; }, stop: () => { previewUntil = 0; },
    state: () => Object.fromEntries(Object.entries(LAYERS).map(([k, L]) => [k, { loaded: !!L.buf, sec: L.buf ? +L.buf.duration.toFixed(1) : 0, playing: !!L.bus }])) };
})();
