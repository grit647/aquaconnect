/* เสียงกลางคืน (เจ้าของสั่ง 2026-12-23): เสียงอัดจริง CC0 จาก bigsoundbank.com — sim-assets/night-field.mp3 (ทุ่งกลางคืน) + night-frogs.mp3 (กบ)
   วนซ้ำแบบซ้อนหัวท้าย ; สุ่มความดัง/ความเร็วใหม่ทุกคืน ; หลังฝนกบดังขึ้น ; ความดังตั้งที่หลังบ้านเท่านั้น (volCricket / volFrog 0–200) ; สวิตช์ nightSound */
(function () {
  'use strict';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const flags = () => window.__simFlags || {};
  const vol = (k) => { const v = Number(flags()[k]); return flags()[k] == null || !isFinite(v) ? 1 : Math.max(0, Math.min(200, v)) / 100; };
  const FADE = 2.5;
  const LAYERS = { field: { url: '/sim-assets/night-field.mp3?v=1', base: 0.6 }, frog: { url: '/sim-assets/night-frogs.mp3?v=1', base: 0.45 } };
  /* หมาเห่าไกลๆ : ไม่วนซ้ำ — สุ่มเวลา จำนวนครั้ง ท่อนเสียง ระดับ ซ้าย/ขวา ; บางคืนเงียบ */
  const DOG = { url: '/sim-assets/night-dog.mp3?v=1' };
  let dogNext = 0, dogRate = 1, dogTest = false;
  function barks(buf) {   /* หาช่วงที่มีเสียงเห่าจริงในคลิป (ตัดช่วงเงียบออก) */
    const d = buf.getChannelData(0), n = Math.round(buf.sampleRate * 0.02), e = [];
    for (let i = 0; i + n <= d.length; i += n) { let s = 0; for (let j = i; j < i + n; j++) s += d[j] * d[j]; e.push(Math.sqrt(s / n)); }
    const th = Math.max(...e) * 0.15, out = []; let a = -1, quiet = 0;
    e.forEach((v, i) => { if (v > th) { if (a < 0) a = i; quiet = 0; } else if (a >= 0 && ++quiet > 6) { out.push([a * 0.02, (i - quiet + 1) * 0.02]); a = -1; } });
    if (a >= 0) out.push([a * 0.02, e.length * 0.02]);
    return out.filter((x) => x[1] - x[0] >= 0.08).map((x) => [Math.max(0, x[0] - 0.03), Math.min(buf.duration, x[1] + 0.12)]);
  }
  function bout() {   /* เห่า 1 ชุด 1–4 ครั้ง จากหมาตัวเดียว ที่ระยะไกลสุ่ม */
    if (!DOG.buf) return false;
    if (!DOG.bus) { DOG.bus = ctx.createGain(); DOG.bus.connect(ctx.destination); DOG.srcs = []; }
    DOG.bus.gain.value = vol('volDog');
    const seg = DOG.seg || (DOG.seg = barks(DOG.buf)); if (!seg.length) return false;
    const far = Math.random(), rate = rnd(0.82, 1.12), pan = rnd(-0.9, 0.9), lp = ctx.createBiquadFilter(), g = ctx.createGain(), echo = ctx.createDelay(1), wet = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 2600 - far * 1700; g.gain.value = 0.7 - far * 0.45; echo.delayTime.value = rnd(0.18, 0.4); wet.gain.value = 0.15 + far * 0.2;
    lp.connect(g); lp.connect(echo); echo.connect(wet); wet.connect(g);
    let tail = g; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); tail = p; }
    tail.connect(DOG.bus);
    let t = ctx.currentTime + 0.05;
    for (let i = 0, count = 1 + Math.floor(Math.random() * 4); i < count; i++) {
      const x = seg[Math.floor(Math.random() * seg.length)], len = Math.min(x[1] - x[0], 1.6), s = ctx.createBufferSource(), env = ctx.createGain();
      s.buffer = DOG.buf; s.playbackRate.value = rate;
      env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(1, t + 0.02); env.gain.setValueAtTime(1, t + len / rate - 0.06); env.gain.linearRampToValueAtTime(0.0001, t + len / rate);
      s.connect(env); env.connect(lp); s.start(t, x[0], len); DOG.srcs.push(s); if (DOG.srcs.length > 8) DOG.srcs.shift();
      t += len / rate + rnd(0.1, 0.7);
    }
    return true;
  }
  /* หมาเฝ้าฟาร์มหิว : เห่าใกล้ๆ 2–3 ครั้ง (ใช้คลิปเดียวกัน ไม่กรองเสียงไกล) ดังได้ทั้งกลางวันกลางคืน */
  function guardBark() {
    if (!tapped || document.hidden || window.__sfxOff) return;
    if (!ctx) ctx = window.__clickSound && window.__clickSound.context(); if (!ctx) return;
    load(DOG); if (!DOG.buf) { setTimeout(guardBark, 1500); return; }
    const seg = DOG.seg || (DOG.seg = barks(DOG.buf)); if (!seg.length) return;
    const g = ctx.createGain(); g.gain.value = 0.9 * vol('volDog'); g.connect(ctx.destination);
    const x = seg[Math.floor(Math.random() * seg.length)], len = Math.min(x[1] - x[0], 0.9);
    let t = ctx.currentTime + 0.05;
    for (let i = 0, count = 2 + Math.floor(Math.random() * 2); i < count; i++) { const s = ctx.createBufferSource(); s.buffer = DOG.buf; s.connect(g); s.start(t, x[0], len); t += len + 0.12; }
  }
  /* โจร (เจ้าของสั่ง 2026-12-27) : เสียงคนย่องเข้าฟาร์ม และไซเรนตอนโทรแจ้ง (ไซเรนสังเคราะห์ในเครื่อง) */
  function thiefCtx() { if (document.hidden || window.__sfxOff) return null; if (!ctx) ctx = window.__clickSound && window.__clickSound.context(); if (ctx && ctx.state === 'suspended') ctx.resume(); return ctx; }
  /* เสียงเตือนเหตุผิดปกติตอนโจรมา : "สะดุ้ง" แบบที่ 2 ที่เจ้าของเลือก (2026-12-27) แต่งเอง */
  const ALERT = { url: '/sim-assets/thief-alert.wav?v=1' };
  let alertSrc = null;
  let missed = null;   /* โจรมาตอนหน้าต่างถูกซ่อน : เก็บไว้ดังตอนกลับมา ถ้าโจรยังอยู่ (2026-12-28) */
  document.addEventListener('visibilitychange', () => { if (!document.hidden && missed) { const k = missed; missed = null; sneak(k); } });
  function sneakStop() { missed = null; if (alertSrc) { try { alertSrc.stop(); } catch (e) { /* จบไปแล้ว */ } alertSrc = null; } }
  const HEART = { url: '/sim-assets/thief-heart.wav?v=1' };   /* หัวใจเต้นเร่ง (แบบที่ 1) : ดังตอนโจรหว่านแห */
  function sneak(kind, tries) {
    const A = kind === 'heart' ? HEART : ALERT;
    if (document.hidden) { missed = kind || 'alert'; return; }
    if (!thiefCtx()) return; load(A); if (!A.buf) { if ((tries || 0) < 8) setTimeout(() => sneak(kind, (tries || 0) + 1), 500); return; }
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = A.buf; g.gain.value = 0.9 * vol('volThief'); s.connect(g); g.connect(ctx.destination); sneakStop(); alertSrc = s; s.start();
  }
  function siren() {
    if (!thiefCtx()) return; const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; o.type = 'sawtooth'; o.frequency.setValueAtTime(600, t);
    for (let i = 0; i < 5; i++) { o.frequency.linearRampToValueAtTime(1250, t + i + 0.5); o.frequency.linearRampToValueAtTime(600, t + i + 1); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Math.max(0.0001, 0.16 * vol('volSiren')), t + 0.05); g.gain.setValueAtTime(Math.max(0.0001, 0.16 * vol('volSiren')), t + 4.5); g.gain.linearRampToValueAtTime(0.0001, t + 5); o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 5);
  }
  /* ฝน + ฟ้าร้อง (ดังทั้งกลางวันกลางคืน) : ก่อนฝน 1 ชม.เกม มีฟ้าร้องไกลๆ ; ตอนฝนตกฟ้าร้องสุ่ม ใกล้บ้างไกลบ้าง */
  const RAIN = { url: '/sim-assets/rain.mp3?v=1', base: 3 };   /* ไฟล์ต้นฉบับเสียงเบา จึงขยาย */
  const THUNDER = [1, 2, 3].map((i) => ({ url: '/sim-assets/thunder-' + i + '.mp3?v=1' }));
  let thunderBus = null, thunderSrcs = [], thunderNext = 0, phase = '', testRain = 0, testThunder = null;
  /* ฟ้าแลบ : แสงวาบ 2 จังหวะ ใกล้ = สว่าง ไกล = จาง ; ปิดได้ที่หลังบ้าน (lightning) ; เคารพการตั้งค่าลดการเคลื่อนไหวของเครื่อง */
  let sky = null, flashes = 0;
  function flash(dist) {
    if (flags().lightning === false || document.hidden || !document.body || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    if (!sky) { sky = document.createElement('div'); sky.setAttribute('aria-hidden', 'true'); sky.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:80;opacity:0'; document.body.appendChild(sky); }
    sky.style.background = 'radial-gradient(ellipse at ' + Math.round(rnd(10, 90)) + '% 0%, rgba(240,246,255,1), rgba(195,212,255,.6) 55%, rgba(170,192,250,.3))';
    const a = 0.1 + (1 - dist) * 0.45; flashes++;
    if (sky.animate) sky.animate([{ opacity: 0 }, { opacity: a, offset: 0.08 }, { opacity: a * 0.12, offset: 0.22 }, { opacity: a * 0.75, offset: 0.34 }, { opacity: 0 }], { duration: rnd(450, 700) });
  }
  function thunder(dist) {   /* dist 0 = ใกล้ , 1 = ไกลมาก */
    const ready = THUNDER.filter((T) => T.buf); if (!ready.length) return false;
    if (!thunderBus) { thunderBus = ctx.createGain(); thunderBus.connect(ctx.destination); }
    thunderBus.gain.value = vol('volThunder');
    const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = ready[Math.floor(Math.random() * ready.length)].buf; s.playbackRate.value = rnd(0.8, 1.05) - dist * 0.1;
    lp.type = 'lowpass'; lp.frequency.value = 250 + Math.pow(1 - dist, 2) * 5000; g.gain.value = 0.95 - dist * 0.55;
    s.connect(lp); lp.connect(g);
    let tail = g; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = rnd(-0.7, 0.7); g.connect(p); tail = p; }
    tail.connect(thunderBus); flash(dist); s.start(ctx.currentTime + 0.3 + dist * 3 + rnd(0, 0.4));   /* เห็นแสงก่อนได้ยินเสียง ยิ่งไกลยิ่งช้า */
    thunderSrcs.push(s); if (thunderSrcs.length > 3) thunderSrcs.shift();
    return true;
  }
  function weather(s, live) {
    if (testThunder != null && ctx) { THUNDER.forEach(load); if (thunder(testThunder)) testThunder = null; }
    const test = Date.now() < testRain, raining = test || !!(live && s.rainK > 0), coming = !test && !!(live && !raining && s.toRain != null && s.toRain <= 1);
    if (!raining && !coming) { phase = ''; halt(RAIN); if (s && !live && testThunder == null) {   /* เฉพาะหน้าเกม (ซ่อนแท็บ/โหมดเยี่ยม) — หลังบ้านกดลองฟังต้องเล่นจนจบ */ thunderSrcs.forEach((x) => { try { x.stop(); } catch (e) { /* จบไปแล้ว */ } }); thunderSrcs = []; } return; }
    if (!ctx) { ctx = window.__clickSound && window.__clickSound.context(); if (!ctx) return; }
    THUNDER.forEach(load);
    const k = test ? 1 : s.rainK || 0, now = ctx.currentTime, p = raining ? 'rain' : 'coming';
    if (phase !== p) { phase = p; thunderNext = now + (p === 'coming' ? rnd(1, 4) : rnd(4, 15)); }
    if (raining) { load(RAIN); loop(RAIN); if (RAIN.bus) RAIN.bus.gain.setTargetAtTime(RAIN.base * vol('volRain') * (0.3 + 0.7 * k), now, 0.8); }
    if (!test && now >= thunderNext && thunder(p === 'coming' ? rnd(0.8, 1) : rnd(0, 0.75))) thunderNext = now + (p === 'coming' ? rnd(10, 28) : rnd(15, 55) / (0.4 + k));
  }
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
  /* เสียงกลางคืนค่อยๆ ดัง/เบา : ตามเวลาเกม (ค่ำ 18–19 น. ดังขึ้น • ใกล้เช้า 04:30–06:00 เบาลง) และเกลี่ยด้วยเวลาจริงอย่างน้อย 6 วิ (ตอนเร่งเกม 600 เท่าจะไม่ตัดฉับ) */
  let env = 0;
  function nightness(sec) { const h = ((6 + sec / 3600) % 24 + 24) % 24; return h >= 19 || h < 4.5 ? 1 : h >= 18 ? h - 18 : h < 6 ? (6 - h) / 1.5 : 0; }
  function tick() {
    const s = window.__nightAudio ? window.__nightAudio() : null, preview = Date.now() < previewUntil;
    if (s && s.rain) wetUntil = s.sec + 6 * 3600;   /* หลังฝนตก 6 ชม.เกม พื้นยังแฉะ กบร้องดัง */
    const live = !!(tapped && !document.hidden && !window.__spectate && s);
    weather(s, live);
    const target = preview ? Math.min(1, (previewUntil - Date.now()) / 4000) : live && flags().nightSound !== false ? nightness(s.sec) : 0;
    if (!preview && !live) env = 0; else env += Math.max(-0.2 / 6, Math.min(0.2 / 6, target - env));   /* tick ทุก 0.2 วิ */
    if (preview) env = Math.max(env, target);
    const on = env > 0.001;
    if (dogTest && ctx) { load(DOG); if (bout()) dogTest = false; }
    if (!on) { night = null; Object.values(LAYERS).forEach(halt); if (!dogTest && dogNext) { halt(DOG); dogNext = 0; } return; }
    if (!ctx) { ctx = window.__clickSound && window.__clickSound.context(); if (!ctx) return; }
    const wet = !preview && !!(s && s.sec < wetUntil), key = preview ? 'preview' : s.night != null ? s.night : night;
    if (night !== key) {   /* คืนใหม่ = สุ่มใหม่ : บางคืนกบแทบไม่ร้อง */
      night = key; LAYERS.field.mix = preview ? 1 : rnd(0.65, 1); LAYERS.frog.mix = preview ? 1 : rnd(0.2, 1);
      Object.values(LAYERS).forEach((L) => { L.rate = preview ? 1 : rnd(0.95, 1.05); });
      dogRate = preview ? 1 : (Math.random() < 0.2 ? 0 : rnd(0.5, 1.6));   /* 0 = คืนนี้หมาไม่เห่า */
      dogNext = preview ? ctx.currentTime + 2 : ctx.currentTime + rnd(5, 45);
    }
    load(DOG); if (DOG.bus) DOG.bus.gain.setTargetAtTime(vol('volDog') * env, ctx.currentTime, 0.3);
    if (dogRate && target > 0.6 && ctx.currentTime >= dogNext && bout()) dogNext = ctx.currentTime + (preview ? rnd(3, 5) : rnd(20, 80) / dogRate);
    Object.entries(LAYERS).forEach(([k, L]) => {
      load(L); loop(L); if (!L.bus) return;
      const level = k === 'frog' ? vol('volFrog') * (wet ? 1.4 : L.mix) : vol('volCricket') * L.mix;
      L.bus.gain.setTargetAtTime(L.base * level * env, ctx.currentTime, 0.3);
    });
  }
  document.addEventListener('pointerdown', () => { tapped = true; if (ctx && ctx.state === 'suspended') ctx.resume(); }, true);
  setInterval(() => { try { tick(); } catch (e) { /* เสียงพลาดไม่กระทบเกม */ } }, 200);
  window.__nightSound = { preview: (sec) => { previewUntil = Date.now() + (sec || 12) * 1000; night = null; }, stop: () => { previewUntil = 0; dogTest = false; halt(DOG); testRain = 0; testThunder = null; thunderSrcs.forEach((x) => { try { x.stop(); } catch (e) { /* จบไปแล้ว */ } }); thunderSrcs = []; },
    rain: () => { if (!ctx) ctx = window.__clickSound && window.__clickSound.context(); if (!ctx) return; ctx.resume && ctx.resume(); testRain = Date.now() + 15000; },
    thunder: (dist) => { if (!ctx) ctx = window.__clickSound && window.__clickSound.context(); if (!ctx) return; ctx.resume && ctx.resume(); THUNDER.forEach(load); testThunder = dist; },
    guardBark, sneak, sneakStop, siren,
    bark: () => { if (!ctx) ctx = window.__clickSound && window.__clickSound.context(); if (!ctx) return; ctx.resume && ctx.resume(); load(DOG); dogTest = true; },
    state: () => Object.assign(Object.fromEntries(Object.entries(LAYERS).map(([k, L]) => [k, { loaded: !!L.buf, sec: L.buf ? +L.buf.duration.toFixed(1) : 0, playing: !!L.bus }])), { dog: { loaded: !!DOG.buf, barks: DOG.seg ? DOG.seg.map((x) => +(x[1] - x[0]).toFixed(2)) : null }, rain: { loaded: !!RAIN.buf, playing: !!RAIN.bus }, thunder: { loaded: THUNDER.filter((T) => T.buf).length, played: thunderSrcs.length, flashes, phase } }) };
})();
