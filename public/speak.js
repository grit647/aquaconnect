/* อ่านข้อความแชทที่เข้ามาเป็นเสียง (เจ้าของสั่ง 2026-12-29) : ใช้เสียงในเครื่องผู้เล่น ไม่มีค่าใช้จ่าย ; ปุ่ม 🔊 บนกล่องแชทเปิด/ปิด (จำค่าในเครื่อง)
   หมายเหตุ: เบราว์เซอร์ในไลน์บางเครื่องไม่มีเสียงอ่าน (speechSynthesis) */
(function () {
  'use strict';
  if (window.__noChatVoice) return;   /* ปิดอยู่จากสวิตช์ทดสอบความลื่น */
  const ok = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  let on = true; try { on = localStorage.getItem('aq_game_tts') !== '0'; } catch (e) { /* ข้าม */ }
  const done = new Set();
  const vol = () => { const v = Number((window.__simFlags || {}).volTts); return Number.isFinite(v) ? Math.max(0, Math.min(1, v / 100)) : 1; };   /* ความดังปรับที่หลังบ้าน > ซาวด์เอฟเฟกต์ */
  let talking = 0, safe = 0;
  const hush = (on) => { if (window.__duck) window.__duck(on); };
  /* เสียงผู้หญิง (เจ้าของสั่ง 2026-12-29) : เลือกเสียงไทยผู้หญิงในเครื่อง ; เครื่องที่มีแต่เสียงชาย (เช่น Pattara ของ Windows) ใช้เสียง Gemini แทน */
  const niceMale = () => { const v = male(); return !!v && /natural|niwat|online/i.test(v.name); };   /* เสียงชายของ Windows (Pattara) แข็ง (เจ้าของแจ้ง 2026-12-29) ใช้ Gemini แทน */
  const thVoices = () => { try { return window.speechSynthesis.getVoices().filter((v) => /^th/i.test(v.lang)); } catch (e) { return []; } };
  const female = () => thVoices().find((v) => /premwadee|achara|kanya|narisa|google|female|หญิง/i.test(v.name)) || null;
  const maleOnly = () => thVoices().length > 0 && !female();
  const male = () => thVoices().find((v) => !/female|หญิง/i.test(v.name) && /pattara|niwat|\bmale\b|ชาย/i.test(v.name)) || null;
  if (ok) thVoices();   /* บางเบราว์เซอร์โหลดรายชื่อเสียงหลังถูกเรียกครั้งแรก */
  const say = (text, man) => {
    const fv = man ? male() : female();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'th-TH'; if (fv) u.voice = fv; u.volume = vol(); let ended = false;
    const end = () => { if (ended) return; ended = true; talking = Math.max(0, talking - 1); if (!talking) { clearTimeout(safe); hush(false); } };
    u.onend = end; u.onerror = end; talking++; hush(true);   /* หรี่เสียงเกมระหว่างพูด */
    clearTimeout(safe); safe = setTimeout(() => { talking = 0; hush(false); }, 15000);   /* บางเครื่องไม่แจ้งตอนพูดจบ */
    window.speechSynthesis.speak(u);
  };
  /* เบราว์เซอร์ในไลน์/เครื่องที่ไม่มีเสียงอ่าน = ใช้เสียง Gemini จากเซิร์ฟเวอร์ (มีเพดานงบที่หลังบ้าน) */
  const cloud = !ok || / Line\//i.test(navigator.userAgent);
  let ac = null, queue = Promise.resolve();
  const audio = () => { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; if (!ac) ac = new AC(); if (ac.state === 'suspended') ac.resume(); return ac; };
  const sayCloud = (key, fallback) => {
    queue = queue.then(async () => {
      const c = audio(); if (!c) return;
      const r = await fetch('/api/game/social/tts', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) }); if (!r.ok) { if (fallback) fallback(); return; }   /* งบเต็ม = ใช้เสียงในเครื่อง */
      const data = await r.arrayBuffer(), buf = await new Promise((yes, no) => c.decodeAudioData(data, yes, no));
      await new Promise((done2) => {
        const src = c.createBufferSource(), g = c.createGain(); src.buffer = buf; g.gain.value = vol(); g.__noDuck = true; src.connect(g); g.connect(c.destination);
        const end = () => { clearTimeout(t); hush(false); done2(); }; const t = setTimeout(end, buf.duration * 1000 + 1500); src.onended = end; hush(true); src.start();
      });
    }).catch(() => { hush(false); if (fallback) try { fallback(); } catch (e) { /* ข้าม */ } });
  };
  /* key กันอ่านข้อความเดิมซ้ำ (แจ้งได้ทั้งจากกล่องแชทและตัวนับข้อความที่ยังไม่อ่าน) */
  window.__readMsg = (key, name, text, peerId) => {
    if (done.has(key)) return; done.add(key); if (done.size > 300) done.delete(done.values().next().value);
    try { window.__sfx.ding(); } catch (e) { /* ข้าม */ }   /* เสียงเตือนก่อน แล้วตามด้วยเสียงพูดข้อความ (ไม่อ่านชื่อ — เจ้าของสั่ง 2026-12-29) */
    if (String(text || '').startsWith('👋')) greetCard(key, name, text, peerId);
    if (on) speak(key, text);
  };
  const speak = (key, text) => {
    if (cloud) { setTimeout(() => sayCloud(key), 500); return; }
    const t = String(text || '').replace(/https?:\/\/\S+/g, 'ลิงก์').replace(/\p{Extended_Pictographic}/gu, '').trim().slice(0, 120);
    const who = api('POST', '/voice', { key }).then((j) => j.g === 'm').catch(() => false);   /* เสียงชาย/หญิงตามที่ระบบจำของคนส่ง */
    setTimeout(() => { who.then((man) => { try { const local = () => { if (window.speechSynthesis.pending) window.speechSynthesis.cancel(); say(t || 'ส่งรูปภาพมา', man); }; if (man ? !niceMale() : maleOnly()) { sayCloud(key, local); return; } local(); } catch (e) { /* ข้าม */ } }); }, 800);
  };
  /* การ์ดคำทักทาย : คนที่ปิดเสียงอยู่กด "เปิดเสียงฟัง" ได้ (การแตะปุ่มช่วยให้มือถือ/ไลน์ยอมเล่นเสียงด้วย) */
  const greetCard = (key, name, text, peerId) => {
    try { if (localStorage.getItem('aq_greet_seen') === key) return; localStorage.setItem('aq_greet_seen', key); } catch (e) { /* ข้าม */ }
    const old = document.getElementById('greetCard'); if (old) old.remove();
    const el = (tag, t, css) => { const n = document.createElement(tag); if (t) n.textContent = t; n.style.cssText = css; return n; };
    const stage = document.getElementById('stage'), card = el('div', '', 'position:' + (stage ? 'absolute' : 'fixed') + ';left:50%;top:18%;transform:translateX(-50%);z-index:95;box-sizing:border-box;width:320px;max-width:90%;background:#132033;color:#fff;border:2px solid #38d6e8;border-radius:16px;padding:14px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.5)'); card.id = 'greetCard';
    const css = 'border:0;border-radius:10px;padding:10px 14px;margin:8px 4px 0;font:inherit;font-weight:800;cursor:pointer;';
    const hear = el('button', on ? '🔊 ฟังเสียง' : '🔊 เปิดเสียงฟัง', css + 'background:#38d6e8;color:#06202a'), back = el('button', '👋 ทักกลับ', css + 'background:#ffd166;color:#2a1c00'), x = el('button', 'ปิด', css + 'background:transparent;color:#9fb0c8');
    hear.type = back.type = x.type = 'button';
    hear.addEventListener('click', () => { on = true; try { localStorage.setItem('aq_game_tts', '1'); } catch (e) { /* ข้าม */ } paint(); try { audio(); } catch (e) { /* ข้าม */ } speak(key, text); });
    back.addEventListener('click', () => { if (window.__dm && peerId) window.__dm.greet(peerId).then(() => card.remove()); else card.remove(); });
    x.addEventListener('click', () => card.remove());
    card.append(el('div', '👋 ' + name + ' ทักทายคุณ', 'font-weight:800;font-size:17px'), el('div', 'ฟีเจอร์ใหม่: คุยกันด้วยเสียงได้แล้ว', 'margin-top:4px;font-size:14px;color:#cfe0f5'), hear);
    if (peerId) card.append(back);
    card.append(x); (stage || document.body).appendChild(card);   /* ต้องอยู่ใน #stage เพื่อหมุนตามจอเกมตอนถือมือถือแนวตั้ง */
  };
  /* ปุ่มเลือกว่าเสียงของเราเป็นชายหรือหญิง (เพื่อนจะได้ยินตามนี้) */
  const api = (method, path, body) => fetch('/api/game/social' + path, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined }).then((r) => { if (!r.ok) throw new Error('voice'); return r.json(); });
  const sex = document.getElementById('chatSex');
  let mine = null, fixed = false;
  const paintSex = () => { if (sex) sex.textContent = mine === 'm' ? '👨' : mine === 'f' ? '👩' : '👤'; };
  const loadSex = () => api('GET', '/voice/me').then((j) => { mine = j.g; fixed = !!j.fixed; paintSex(); }).catch(() => {});
  if (sex) {
    sex.addEventListener('click', () => { if (fixed) return; const g = mine === 'm' ? 'f' : 'm'; api('PUT', '/voice/me', { g }).then((j) => { mine = j.g; paintSex(); if (window.__dmHost) window.__dmHost.toast(mine === 'm' ? 'เสียงของคุณ: ผู้ชาย 👨 (แตะอีกครั้งเพื่อเปลี่ยน)' : 'เสียงของคุณ: ผู้หญิง 👩 (แตะอีกครั้งเพื่อเปลี่ยน)'); }).catch(() => {}); });
    const box = document.getElementById('chatBox'); if (box && window.MutationObserver) new MutationObserver(() => { if (!box.hidden) loadSex(); }).observe(box, { attributes: true, attributeFilter: ['hidden'] });
    paintSex();
  }
  const btn = document.getElementById('chatTts');
  const paint = () => { if (btn) btn.textContent = on ? '🔊' : '🔇'; };
  if (btn) btn.addEventListener('click', () => {
    on = !on; try { localStorage.setItem('aq_game_tts', on ? '1' : '0'); } catch (e) { /* ข้าม */ } paint();
    try { if (cloud || maleOnly()) audio(); else { window.speechSynthesis.cancel(); if (on) say('เปิดอ่านข้อความแล้ว'); } } catch (e) { /* ข้าม */ }
  });
  paint();
  document.addEventListener('pointerdown', () => { try { audio(); } catch (e) { /* ข้าม */ } }, { capture: true });   /* มือถือต้องแตะจอก่อนถึงจะเล่นเสียงได้ */
  /* มือถือบางเครื่องต้องแตะจอก่อนครั้งหนึ่งถึงจะออกเสียงได้ */
  if (ok) document.addEventListener('pointerdown', () => { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; window.speechSynthesis.speak(u); } catch (e) { /* ข้าม */ } }, { once: true, capture: true });
})();
