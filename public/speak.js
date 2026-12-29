/* อ่านข้อความแชทที่เข้ามาเป็นเสียง (เจ้าของสั่ง 2026-12-29) : ใช้เสียงในเครื่องผู้เล่น ไม่มีค่าใช้จ่าย ; ปุ่ม 🔊 บนกล่องแชทเปิด/ปิด (จำค่าในเครื่อง)
   หมายเหตุ: เบราว์เซอร์ในไลน์บางเครื่องไม่มีเสียงอ่าน (speechSynthesis) */
(function () {
  'use strict';
  const ok = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  let on = true; try { on = localStorage.getItem('aq_game_tts') !== '0'; } catch (e) { /* ข้าม */ }
  const done = new Set();
  const vol = () => { const v = Number((window.__simFlags || {}).volTts); return Number.isFinite(v) ? Math.max(0, Math.min(1, v / 100)) : 1; };   /* ความดังปรับที่หลังบ้าน > ซาวด์เอฟเฟกต์ */
  let talking = 0, safe = 0;
  const hush = (on) => { if (window.__duck) window.__duck(on); };
  const say = (text) => {
    const u = new SpeechSynthesisUtterance(text); u.lang = 'th-TH'; u.volume = vol(); let ended = false;
    const end = () => { if (ended) return; ended = true; talking = Math.max(0, talking - 1); if (!talking) { clearTimeout(safe); hush(false); } };
    u.onend = end; u.onerror = end; talking++; hush(true);   /* หรี่เสียงเกมระหว่างพูด */
    clearTimeout(safe); safe = setTimeout(() => { talking = 0; hush(false); }, 15000);   /* บางเครื่องไม่แจ้งตอนพูดจบ */
    window.speechSynthesis.speak(u);
  };
  /* key กันอ่านข้อความเดิมซ้ำ (แจ้งได้ทั้งจากกล่องแชทและตัวนับข้อความที่ยังไม่อ่าน) */
  window.__readMsg = (key, name, text) => {
    if (done.has(key)) return; done.add(key); if (done.size > 300) done.delete(done.values().next().value);
    if (document.hidden) return;
    try { window.__sfx.ding(); } catch (e) { /* ข้าม */ }   /* เสียงเตือนก่อน แล้วตามด้วยเสียงพูดข้อความ (ไม่อ่านชื่อ — เจ้าของสั่ง 2026-12-29) */
    if (!ok || !on) return;
    const t = String(text || '').replace(/https?:\/\/\S+/g, 'ลิงก์').replace(/\p{Extended_Pictographic}/gu, '').trim().slice(0, 120);
    setTimeout(() => { try { if (window.speechSynthesis.pending) window.speechSynthesis.cancel(); say(t || 'ส่งรูปภาพมา'); } catch (e) { /* ข้าม */ } }, 800);
  };
  const btn = document.getElementById('chatTts');
  const paint = () => { if (btn) btn.textContent = ok && on ? '🔊' : '🔇'; };
  if (btn) btn.addEventListener('click', () => {
    if (!ok) { if (window.__dmHost) window.__dmHost.toast('เบราว์เซอร์นี้อ่านเสียงไม่ได้ (พบบ่อยในไลน์) ลองเปิดเกมใน Chrome หรือ Safari'); return; }
    on = !on; try { localStorage.setItem('aq_game_tts', on ? '1' : '0'); } catch (e) { /* ข้าม */ } paint();
    try { window.speechSynthesis.cancel(); if (on) say('เปิดอ่านข้อความแล้ว'); } catch (e) { /* ข้าม */ }
  });
  paint();
  /* มือถือบางเครื่องต้องแตะจอก่อนครั้งหนึ่งถึงจะออกเสียงได้ */
  if (ok) document.addEventListener('pointerdown', () => { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; window.speechSynthesis.speak(u); } catch (e) { /* ข้าม */ } }, { once: true, capture: true });
})();
