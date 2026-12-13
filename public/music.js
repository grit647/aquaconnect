// เพลงประกอบหน้าโมเดลจำลอง — เล่นไฟล์ MIDI (.mid / .kar) ด้วยเสียงสังเคราะห์ของเบราว์เซอร์ (ไม่ต้องโหลดไลบรารี)
// เพลงอยู่ที่ public/music/ + รายการ playlist.json — เอาไฟล์ใหม่ใส่แล้วเพิ่มบรรทัดในรายการได้เลย
(function () {
  'use strict';

  // ---------- อ่านไฟล์ MIDI → รายการโน้ต {t วินาที, d ความยาว, n โน้ต, v แรง, ch ช่อง, p โปรแกรม} ----------
  function parseMidi(buf) {
    const u = new Uint8Array(buf); let pos = 0;
    const r32 = () => { const v = (u[pos] * 16777216) + (u[pos + 1] << 16) + (u[pos + 2] << 8) + u[pos + 3]; pos += 4; return v; };
    const r16 = () => { const v = (u[pos] << 8) | u[pos + 1]; pos += 2; return v; };
    const tag = () => String.fromCharCode(u[pos], u[pos + 1], u[pos + 2], u[pos + 3]);
    if (tag() !== 'MThd') throw new Error('ไม่ใช่ไฟล์ MIDI'); pos += 4;
    const hlen = r32(); r16(); const ntrk = r16(); const div = r16(); pos += hlen - 6;
    if (div & 0x8000) throw new Error('ไม่รองรับ SMPTE');
    const events = []; const tempos = []; const lyr = [];   // lyr = เนื้อเพลงดิบ (ไฟล์ .kar ใช้ meta text 0x01, MIDI ทั่วไปใช้ lyric 0x05)
    for (let k = 0; k < ntrk && pos < u.length; k++) {
      if (tag() !== 'MTrk') break; pos += 4; const len = r32(); const end = pos + len; let tick = 0, run = 0;
      const vl = () => { let v = 0, b; do { b = u[pos++]; v = (v << 7) | (b & 0x7f); } while (b & 0x80); return v; };
      while (pos < end) {
        tick += vl(); let st = u[pos];
        if (st < 0x80) st = run; else { pos++; if (st < 0xf0) run = st; }
        if (st === 0xff) { const type = u[pos++]; const l = vl(); if (type === 0x51 && l === 3) tempos.push({ tick, us: (u[pos] << 16) | (u[pos + 1] << 8) | u[pos + 2] }); else if (type === 0x01 || type === 0x05) lyr.push({ tick, type, b: u.slice(pos, pos + l) }); pos += l; }
        else if (st === 0xf0 || st === 0xf7) { pos += vl(); }
        else {
          const type = st & 0xf0, ch = st & 15;
          if (type === 0xc0 || type === 0xd0) { const a = u[pos++]; if (type === 0xc0) events.push({ tick, k: 'p', ch, a }); }
          else { const a = u[pos++], b = u[pos++]; if (type === 0x90 && b > 0) events.push({ tick, k: 'on', ch, a, b }); else if (type === 0x80 || type === 0x90) events.push({ tick, k: 'off', ch, a }); }
        }
      }
      pos = end;
    }
    tempos.sort((a, b) => a.tick - b.tick); if (!tempos.length || tempos[0].tick > 0) tempos.unshift({ tick: 0, us: 500000 });
    const toSec = (tick) => { let s = 0, lastT = 0, us = tempos[0].us; for (let i = 1; i < tempos.length && tempos[i].tick < tick; i++) { s += (tempos[i].tick - lastT) * us / div / 1e6; lastT = tempos[i].tick; us = tempos[i].us; } return s + (tick - lastT) * us / div / 1e6; };
    events.sort((a, b) => a.tick - b.tick);
    const prog = new Array(16).fill(0), open = {}, notes = [];
    events.forEach((e) => {
      if (e.k === 'p') prog[e.ch] = e.a;
      else if (e.k === 'on') { const key = e.ch + ':' + e.a; (open[key] = open[key] || []).push({ tick: e.tick, v: e.b, p: prog[e.ch] }); }
      else { const q = open[e.ch + ':' + e.a]; if (q && q.length) { const o = q.shift(); notes.push({ t: toSec(o.tick), d: Math.max(0.05, toSec(e.tick) - toSec(o.tick)), n: e.a, v: o.v, ch: e.ch, p: o.p }); } }
    });
    notes.sort((a, b) => a.t - b.t);
    const length = notes.length ? Math.max(...notes.map((x) => x.t + x.d)) : 0;
    return { notes, length, lyr: lyr.map((e) => ({ t: toSec(e.tick), type: e.type, b: e.b })) };
  }
  // ตัวจัดคิวโน้ตล่วงหน้า (ฟังก์ชันล้วน ทดสอบได้): ส่งโน้ตที่ถึงเวลาภายใน lookahead วินาทีข้างหน้า และวนเพลงซ้ำเมื่อจบ
  // (บั๊กเดิม 2026-11-27: คำนวณ horizon นอกลูป พอเพลงจบแล้ววนซ้ำไม่รู้จบ → หน้าเว็บค้างทั้งหน้า — ตอนนี้คำนวณใหม่ทุกรอบ + มีตัวกันวนเกิน)
  function schedule(me, song, period, now, lookahead, emit) {
    for (let guard = 0; guard < 3000; guard++) {
      const horizon = now + lookahead - me.t0 - me.loop * period;
      if (me.idx >= song.notes.length) { if (horizon >= period) { me.loop++; me.idx = 0; continue; } return; }
      const n = song.notes[me.idx]; if (n.t > horizon) return;
      emit(n, me.t0 + me.loop * period + n.t); me.idx++;
    }
  }
  // เนื้อเพลงคาราโอเกะ: .kar ใช้ meta text (ขึ้นต้น '@' = ข้อมูลหัวไฟล์ ข้ามไป ; '/' = ขึ้นบรรทัดใหม่ ; '\\' = ขึ้นย่อหน้าใหม่) ส่วน MIDI ทั่วไปที่มี lyric (0x05) ใช้ตัวนั้นก่อน
  // ภาษาไทยในไฟล์ .kar ส่วนมากเป็น TIS-620 (windows-874) ไม่ใช่ UTF-8 → ลองถอด UTF-8 แบบเข้มงวดก่อน ไม่ผ่านค่อยใช้ windows-874
  // คืน { lines: [{ t, syl: [{ t, s }] }] } (t = วินาทีนับจากต้นเพลง)
  function buildLyrics(raw) {
    const has5 = raw.some((e) => e.type === 5 && e.b.length), use = raw.filter((e) => e.type === (has5 ? 5 : 1)).sort((a, b) => a.t - b.t);
    let all = []; use.forEach((e) => { for (let i = 0; i < e.b.length; i++) all.push(e.b[i]); });
    let dec = (b) => String.fromCharCode.apply(null, Array.from(b));
    if (typeof TextDecoder !== 'undefined') { try { const d = new TextDecoder('utf-8', { fatal: true }); d.decode(new Uint8Array(all)); dec = (b) => new TextDecoder('utf-8').decode(b); } catch (e) { try { const d2 = new TextDecoder('windows-874'); dec = (b) => d2.decode(b); } catch (e2) { /* ใช้ตัวอักษรดิบ */ } } }
    const lines = []; let cur = null; const push = () => { if (cur && cur.syl.length) lines.push(cur); cur = null; };
    use.forEach((e) => {
      let s = dec(e.b); if (!has5 && s.charAt(0) === '@') return; if (!s) return;
      const nlBefore = /^[\/\\\r\n]/.test(s), nlAfter = /[\r\n]$/.test(s); s = s.replace(/^[\/\\]+/, '').replace(/[\r\n]+/g, '');
      if (nlBefore) push(); if (s === '') { if (nlAfter) push(); return; }
      if (!cur) cur = { t: e.t, syl: [] }; cur.syl.push({ t: e.t, s });
      if (cur.syl.length >= 1 && cur.syl.map((x) => x.s).join('').length > 46) push();   // บรรทัดยาวเกินจอ ตัดต่อ
      if (nlAfter) push();
    });
    push(); return { lines };
  }
  if (typeof window !== 'undefined') window.SimMidi = { parseMidi, schedule, buildLyrics };
  if (typeof document === 'undefined' || !document.getElementById('musicBtn')) return;

  // ---------- เครื่องเล่น (เสียงสังเคราะห์ด้วย WebAudio) ----------
  const $ = (id) => document.getElementById(id);
  const KEY = 'simMusic';
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { /* ไม่มี localStorage ก็ไม่เป็นไร */ }
  const st = { vol: saved.vol == null ? 0.5 : saved.vol, muted: !!saved.muted, track: saved.track || 0, list: [], ctx: null, master: null, cur: null, timer: null, started: false };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ vol: st.vol, muted: st.muted, track: st.track })); } catch (e) { /* ข้าม */ } };

  function timbre(p, ch) { // เลือกลักษณะเสียงตามชนิดเครื่องดนตรีใน MIDI
    if (ch === 9) return null;                                            // กลอง — ข้าม (เสียงสังเคราะห์ยังไม่รองรับ)
    if (p >= 40 && p <= 55 || p >= 88 && p <= 95) return { w: 'sine', a: 0.35, r: 0.6, g: 0.5 };   // เครื่องสาย/แพด
    if (p >= 56 && p <= 79) return { w: 'sine', a: 0.04, r: 0.25, g: 0.7 };                         // เป่า/ทองเหลือง
    if (p >= 24 && p <= 39) return { w: 'triangle', a: 0.01, r: 0.15, g: 0.8, pluck: 1 };           // กีตาร์/เบส
    if (p >= 8 && p <= 15) return { w: 'sine', a: 0.005, r: 1.2, g: 0.6, pluck: 1 };                // ระฆัง
    return { w: 'triangle', a: 0.01, r: 0.3, g: 0.7, pluck: 1 };                                    // เปียโน/อื่นๆ
  }
  function playNote(n, when) {
    const tb = timbre(n.p, n.ch); if (!tb) return;
    const ctx = st.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = tb.w; o.frequency.value = 440 * Math.pow(2, (n.n - 69) / 12);
    const peak = (n.v / 127) * 0.22 * tb.g, end = when + n.d;
    g.gain.setValueAtTime(0.0001, when); g.gain.linearRampToValueAtTime(peak, when + tb.a);
    if (tb.pluck) g.gain.exponentialRampToValueAtTime(peak * 0.35, when + Math.min(n.d, 1.2));
    if (!tb.pluck) g.gain.setValueAtTime(peak, Math.max(end, when + tb.a)); // เสียงยืด: คงระดับจนจบโน้ตแล้วค่อยจาง
    g.gain.exponentialRampToValueAtTime(0.0001, end + tb.r);
    o.connect(g); g.connect(st.master); o.start(when); o.stop(end + tb.r + 0.05);
  }
  function ensureCtx() {
    if (st.ctx) return st.ctx;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    st.ctx = new AC(); const comp = st.ctx.createDynamicsCompressor(); st.master = st.ctx.createGain();
    st.master.gain.value = st.muted ? 0 : st.vol; st.master.connect(comp); comp.connect(st.ctx.destination); return st.ctx;
  }
  function stop() { clearInterval(st.timer); st.timer = null; if (st.cur) st.cur.stopped = true; st.cur = null; }
  async function play(i) {
    const ctx = ensureCtx(); if (!ctx || !st.list.length) return;
    stop(); st.track = ((i % st.list.length) + st.list.length) % st.list.length; save(); render();
    const item = st.list[st.track];
    let song; try { const res = await fetch('/music/' + encodeURIComponent(item.file)); song = parseMidi(await res.arrayBuffer()); } catch (e) { toast('เปิดเพลงไม่ได้: ' + item.title); return; }
    if (ctx.state === 'suspended') await ctx.resume();
    const me = { stopped: false, t0: ctx.currentTime + 0.15, idx: 0, loop: 0, song }; st.cur = me; render();   // อัปเดตไอคอนปุ่มหลังเริ่มเล่นจริง (เดิม render ก่อนตั้ง st.cur → ไอคอนค้างเป็น 🔇 ทั้งที่เพลงเล่นอยู่)
    const period = song.length + 1.5;
    const tick = () => { if (!me.stopped) schedule(me, song, period, ctx.currentTime, 1.2, playNote); };
    st.timer = setInterval(tick, 250); tick();
  }
  function toast(m) { const t = $('toast'); if (!t) return; t.textContent = m; t.hidden = false; setTimeout(() => { t.hidden = true; }, 2200); }

  function render() {
    const box = $('musicList'); if (!box) return; box.textContent = '';
    st.list.forEach((it, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'pick-opt' + (i === st.track && st.cur ? ' on' : '');
      b.textContent = (i === st.track && st.cur ? '▶ ' : '') + it.title; b.addEventListener('click', () => { st.muted = false; applyVol(); play(i); }); box.appendChild(b);
    });
    $('musicMute').textContent = st.muted ? '🔇 เปิดเสียง' : '🔊 ปิดเสียง';
    $('musicBtn').textContent = st.muted || !(st.cur || kar) ? '🔇' : (kar ? '🎤' : '🎵'); $('musicVol').value = String(Math.round(st.vol * 100));
  }
  function applyVol() { if (st.master) st.master.gain.setTargetAtTime(st.muted ? 0 : st.vol, st.ctx.currentTime, 0.05); save(); render(); }

  async function loadList() { try { st.list = await (await fetch('/music/playlist.json')).json(); } catch (e) { st.list = []; } render(); }
  function startIfNeeded() { if (st.started || st.muted || !st.list.length) return; st.started = true; play(st.track); }

  $('musicBtn').addEventListener('click', () => { $('musicBox').hidden = false; render(); });
  $('musicClose').addEventListener('click', () => { $('musicBox').hidden = true; });
  $('musicBox').addEventListener('click', (e) => { if (e.target === $('musicBox')) $('musicBox').hidden = true; });
  $('musicMute').addEventListener('click', () => { st.muted = !st.muted; if (!st.muted && !st.cur && !kar) { st.started = true; play(st.track); } applyVol(); });
  $('musicVol').addEventListener('input', () => { st.vol = Number($('musicVol').value) / 100; if (st.muted && st.vol > 0) st.muted = false; applyVol(); });
  $('startBtn').addEventListener('click', startIfNeeded);              // เริ่มเล่นพร้อมกดเริ่มเกม (ต้องมีการแตะก่อน เบราว์เซอร์ถึงยอมให้มีเสียง)
  // ปิดหน้า/ปิดโปรแกรม/สลับไปหน้าอื่น = ปิดระบบเสียงทิ้งทั้งหมด (กันเสียงค้างหลังออกจากเกม)
  const killAudio = () => { stopKaraoke(false); stop(); if (st.ctx) { try { st.ctx.close(); } catch (e) { /* ข้าม */ } st.ctx = null; st.master = null; } render(); };
  window.addEventListener('pagehide', killAudio); window.addEventListener('beforeunload', killAudio);
  window.addEventListener('pageshow', (e) => { if (e.persisted && st.started && !st.muted && st.list.length) play(st.track); });   // กลับมาจากแคชหน้า (ปุ่มย้อนกลับ) → เล่นใหม่
  document.addEventListener('visibilitychange', () => { if (!st.ctx) return; if (document.hidden) { st.ctx.suspend(); } else if (!st.muted) st.ctx.resume(); });
  // ===== คาราโอเกะ (เจ้าของสั่ง 2026-12-13): เลือกเพลงจากคลังที่แอดมินอัปโหลด (.mid/.midi/.kar) → เล่นด้วยเครื่องสังเคราะห์เดิม + โชว์เนื้อเพลงไล่สีทีละคำ ; เล่นจบ/กดจบเพลง = กลับไปเพลงประกอบเดิม =====
  let kar = null, kSongs = [], kQuery = '', kRaf = 0;
  const kEl = (id) => $(id);
  function lyricsUi(me) {
    const L = me.lyrics.lines; let li = -1, drawn = -1, spans = [];
    const draw = (i) => { const a = kEl('kLine1'), b = kEl('kLine2'); a.textContent = ''; b.textContent = ''; spans = [];
      const put = (box, ln, track) => { if (!ln) return; ln.syl.forEach((sy) => { const sp = document.createElement('span'); sp.textContent = sy.s; box.appendChild(sp); if (track) spans.push({ el: sp, t: sy.t }); }); };
      put(a, L[i], true); put(b, L[i + 1], false); drawn = i; };
    const frame = () => {
      if (!kar || kar !== me) return; const now = st.ctx.currentTime - me.t0;
      if (L.length) { let i = 0; while (i + 1 < L.length && L[i + 1].t - 0.05 <= now) i++; if (i !== drawn) draw(i); spans.forEach((x) => { x.el.classList.toggle('on', x.t <= now); }); }
    };
    if (L.length) draw(0); else { kEl('kLine1').textContent = '🎵 ไฟล์นี้ไม่มีเนื้อเพลง (เล่นแต่ดนตรี)'; kEl('kLine2').textContent = ''; }
    clearInterval(kRaf); kRaf = setInterval(frame, 60);   // ใช้ตัวจับเวลา (ไม่ใช้ requestAnimationFrame เพราะหยุดทำงานเมื่อหน้าไม่ได้อยู่หน้าสุด)
  }
  function stopKaraoke(resumeBg) {
    if (!kar) return; const me = kar; me.stopped = true; kar = null; clearInterval(me.timer); clearInterval(kRaf);
    if (st.ctx && st.ctx.state === 'suspended' && !document.hidden) { try { st.ctx.resume(); } catch (e) { /* ข้าม */ } }
    kEl('karaoke').hidden = true; document.body.classList.remove('karaoke-on'); render();
    if (resumeBg && !st.muted && st.started && st.ctx) play(st.track);
  }
  async function playKaraoke(item) {
    const ctx = ensureCtx(); if (!ctx) { toast('เบราว์เซอร์นี้เล่นเสียงไม่ได้'); return; }
    stop(); stopKaraoke(false); st.started = true; toast('กำลังโหลดเพลง…');
    let song, lyrics; try { const res = await fetch('/api/sim/karaoke/' + encodeURIComponent(item.id) + '/file'); if (!res.ok) throw new Error('x'); song = parseMidi(await res.arrayBuffer()); lyrics = buildLyrics(song.lyr || []); } catch (e) { toast('เปิดเพลงไม่ได้: ' + item.title); if (!st.muted) play(st.track); return; }
    if (ctx.state === 'suspended') await ctx.resume();
    const me = { stopped: false, t0: ctx.currentTime + 0.4, idx: 0, loop: 0, song, lyrics, item }; kar = me;
    const period = song.length + 30;   // ไม่วนซ้ำ: เล่นรอบเดียวแล้วหยุดเอง
    kEl('kTitle').textContent = '🎤 ' + item.title + (item.artist ? ' — ' + item.artist : ''); kEl('kPause').textContent = '⏸'; kEl('karaoke').hidden = false; document.body.classList.add('karaoke-on');
    const tick = () => { if (me.stopped) return; schedule(me, song, period, ctx.currentTime, 1.2, playNote); if (ctx.currentTime - me.t0 > song.length + 1.5) stopKaraoke(true); };
    me.timer = setInterval(tick, 250); tick(); lyricsUi(me); render();
  }
  function renderKara() {
    const box = $('karaList'); if (!box) return; box.textContent = ''; const q = kQuery.trim().toLowerCase();
    const rows = kSongs.filter((s) => !q || s.title.toLowerCase().indexOf(q) >= 0 || (s.artist || '').toLowerCase().indexOf(q) >= 0);
    if (!kSongs.length) { const d = document.createElement('div'); d.className = 'muted'; d.textContent = 'ยังไม่มีเพลงคาราโอเกะ — ทีมงานกำลังเพิ่มเพลงให้เร็ว ๆ นี้'; box.appendChild(d); return; }
    if (!rows.length) { const d = document.createElement('div'); d.className = 'muted'; d.textContent = 'ไม่พบเพลงที่ค้นหา'; box.appendChild(d); return; }
    rows.forEach((s) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pick-opt' + (kar && kar.item.id === s.id ? ' on' : ''); b.textContent = (kar && kar.item.id === s.id ? '🎤 ' : '▶ ') + s.title + (s.artist ? ' — ' + s.artist : ''); b.addEventListener('click', () => { st.muted = false; applyVol(); $('musicBox').hidden = true; playKaraoke(s); }); box.appendChild(b); });
  }
  async function openKaraTab() {
    $('musicList').hidden = true; $('karaPane').hidden = false; $('mTabBg').classList.remove('on'); $('mTabKa').classList.add('on');
    try { kSongs = (await (await fetch('/api/sim/karaoke', { cache: 'no-store' })).json()).songs || []; } catch (e) { kSongs = []; } renderKara();
  }
  function openBgTab() { $('musicList').hidden = false; $('karaPane').hidden = true; $('mTabBg').classList.add('on'); $('mTabKa').classList.remove('on'); }
  $('mTabBg').addEventListener('click', openBgTab); $('mTabKa').addEventListener('click', openKaraTab);
  $('karaSearch').addEventListener('input', () => { kQuery = $('karaSearch').value; renderKara(); });
  $('kStop').addEventListener('click', () => stopKaraoke(true));
  $('kPause').addEventListener('click', () => { if (!kar || !st.ctx) return; if (st.ctx.state === 'running') { st.ctx.suspend(); $('kPause').textContent = '▶'; } else { st.ctx.resume(); $('kPause').textContent = '⏸'; } });
  loadList();
})();
