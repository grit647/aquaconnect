/* สลับภาษา ไทย/EN ทั้งเกม (เจ้าของสั่ง 2026-12-23, ทั้งเกม 2026-12-24) — แปลเฉพาะ "ข้อความบนจอ" ตัวเกมยังทำงานด้วยข้อความไทยเหมือนเดิม
   คำแปลอยู่ใน /i18n-en.js ; คำที่ไม่มีในบัญชีแสดงเป็นไทย และเก็บไว้ใน window.__enMissing (เปิดดูตอนทดสอบ)
   โค้ดที่ต้องอ่านข้อความบนจอ ให้ใช้ window.__thText(el) จะได้ไทยเสมอ */
(function () {
  'use strict';
  const D = window.__EN || {}, TH = /[\u0E01-\u0E3A\u0E40-\u0E5B]/;
  let lang = 'th'; try { lang = localStorage.getItem('simLang') === 'en' ? 'en' : 'th'; } catch (e) { /* ข้าม */ }
  const allowed = () => !!((window.__simFlags || {}).english || (window.__xpOk && window.__xpOk()));   /* หลังบ้านเปิดให้ทุกคน หรือเฉพาะแอดมิน + บัญชีเจ้าของ */
  let active = false;
  const missing = window.__enMissing = new Set();

  /* ---- ตัวแปล ---- */
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pats = [];
  Object.keys(D).forEach((k) => {
    if (k.indexOf('{}') < 0) return;
    const parts = k.split('{}');
    const key = parts.reduce((a, b) => (b.length > a.length ? b : a), ''); if (!TH.test(k) || !key.trim()) return;
    pats.push({ re: new RegExp('^' + parts.map(esc).join('([\\s\\S]*?)') + '$'), key, len: parts.join('').length, en: D[k] });
  });
  pats.sort((a, b) => b.len - a.len);
  const words = Object.keys(D).filter((k) => k.indexOf('{}') < 0 && k.length > 1 && TH.test(k)).sort((a, b) => b.length - a.length);
  const cache = new Map();
  function fill(en, caps, depth) { let i = 0; return en.replace(/\{(\d*)\}/g, (m, n) => { const v = caps[n === '' ? i++ : Number(n)] || ''; if (!TH.test(v)) return v; const t = tr(v.trim(), depth + 1); return t == null ? v : v.replace(v.trim(), () => t); }); }
  function tr(t, depth) {
    if (cache.has(t)) return cache.get(t);
    const out = find(t, depth || 0);
    if (cache.size > 6000) cache.clear(); cache.set(t, out); return out;
  }
  function find(t, depth) {
    if (D[t] != null) return D[t];
    if (depth > 5 || t.length > 1200) return null;
    for (const p of pats) { if (p.len > t.length || t.indexOf(p.key) < 0) continue; const m = p.re.exec(t); if (m) return fill(p.en, m.slice(1), depth); }
    /* ตัดสัญลักษณ์/ตัวเลขหัวท้ายออกแล้วลองใหม่ */
    const e = /^([^\u0E01-\u0E5BA-Za-z]*)([\s\S]*?)([\s:…!?.•·—\-–,()0-9×✓▸▾]*)$/.exec(t);
    if (e && (e[1] || e[3]) && e[2] && e[2] !== t) { const x = tr(e[2], depth + 1); if (x != null) return e[1] + x + e[3]; }
    /* หลายท่อนคั่นกัน */
    for (const sep of [' • ', ' — ', ' | ', ' · ', ': ']) {
      if (t.indexOf(sep) < 0) continue;
      const bits = t.split(sep), done = bits.map((b) => (TH.test(b) ? tr(b.trim(), depth + 1) : b));
      if (done.every((x) => x != null)) return done.join(sep);
    }
    /* ข้อความที่โค้ดต่อคำกันเอง: แทนทีละคำ ใช้ได้เมื่อครบทุกคำเท่านั้น (กันภาษาปนกัน) */
    let s = t;
    for (const w of words) { if (s.indexOf(w) >= 0) { s = s.split(w).join(' ' + D[w] + ' '); if (!TH.test(s)) return norm(s); } }
    return null;
  }
  function toEn(raw) {
    if (!raw || !TH.test(raw)) return null;
    const lead = /^\s*/.exec(raw)[0], tail = /\s*$/.exec(raw)[0], t = norm(raw);
    const out = tr(t, 0);
    if (out == null) { if (missing.size < 500) missing.add(t); return null; }
    return lead + out + tail;
  }
  window.__toEn = toEn;

  /* ---- ข้อความบนจอ ---- */
  const seen = new WeakMap(), attrSeen = new WeakMap(), ATTRS = ['title', 'placeholder', 'aria-label'];
  const SKIP = '#chatList, #chatHistBody, #chatKb, [data-noi18n], script, style, textarea';   /* ข้อความที่คนพิมพ์คุยกัน ไม่แปล */
  function textNode(n) {
    const r = seen.get(n), v = n.nodeValue;
    if (r && v === r.en) { if (!active) n.nodeValue = r.th; return; }
    if (!active) return;
    const p = n.parentElement; if (!p || p.closest(SKIP)) return;
    const en = toEn(v); if (en == null || en === v) return;
    if (p.tagName === 'OPTION' && !p.hasAttribute('value')) p.setAttribute('value', p.value);   /* กันค่าที่เลือกเปลี่ยนตามภาษา */
    seen.set(n, { th: v, en }); n.nodeValue = en;
  }
  function attrs(el) {
    if (el.closest(SKIP)) return;
    for (const a of ATTRS) {
      const v = el.getAttribute(a); if (v == null) continue;
      let m = attrSeen.get(el); const r = m && m[a];
      if (r && v === r.en) { if (!active) el.setAttribute(a, r.th); continue; }
      if (!active) continue;
      const en = toEn(v); if (en == null || en === v) continue;
      if (!m) attrSeen.set(el, (m = {})); m[a] = { th: v, en }; el.setAttribute(a, en);
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return textNode(root);
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    if (root.nodeType === 1) attrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) textNode(n); else attrs(n); }
  }
  window.__thText = (el) => {
    if (!el) return '';
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n, s = '';
    while ((n = w.nextNode())) { const r = seen.get(n); s += r && n.nodeValue === r.en ? r.th : n.nodeValue; }
    return s;
  };

  /* ---- ตัวหนังสือที่วาดบน canvas (กราฟ/ป้ายในฉาก 3 มิติ) + กล่องถามของเบราว์เซอร์ ---- */
  const P = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
  if (P) ['fillText', 'strokeText', 'measureText'].forEach((f) => { const orig = P[f]; P[f] = function (text) { const a = Array.prototype.slice.call(arguments); if (active && typeof text === 'string') { const en = toEn(text); if (en != null) a[0] = en; } return orig.apply(this, a); }; });
  ['alert', 'confirm', 'prompt'].forEach((f) => { const orig = window[f]; window[f] = function (msg) { const a = Array.prototype.slice.call(arguments); if (active && typeof msg === 'string') a[0] = msg.split('\n').map((l) => toEn(l) || l).join('\n'); return orig.apply(window, a); }; });

  const mo = new MutationObserver((list) => {
    if (!active) return;
    for (const m of list) {
      if (m.type === 'characterData') textNode(m.target);
      else if (m.type === 'attributes') attrs(m.target);
      else m.addedNodes.forEach(walk);
    }
  });
  function sync(force) {
    const on = lang === 'en' && allowed(); if (on === active && !force) return;
    active = on; document.documentElement.lang = on ? 'en' : 'th';
    walk(document.body); document.title = on ? (toEn(document.title) || document.title) : document.title;
  }

  const btn = document.createElement('button'); btn.type = 'button'; btn.id = 'langBtn'; btn.hidden = true; btn.setAttribute('data-noi18n', '');
  btn.style.cssText = 'position:absolute;top:10px;right:10px;z-index:6;padding:6px 14px;border-radius:999px;border:1px solid #22d3ee;background:rgba(15,23,42,.85);color:#e2e8f0;font:700 14px system-ui,sans-serif;cursor:pointer';
  function paintBtn() {
    btn.textContent = ''; [['th', 'ไทย'], ['en', 'EN']].forEach(([k, lb], i) => { if (i) btn.appendChild(document.createTextNode(' | ')); const s = document.createElement('span'); s.textContent = lb; s.style.color = lang === k ? '#22d3ee' : '#64748b'; btn.appendChild(s); });
  }
  btn.addEventListener('click', (ev) => { ev.stopPropagation(); lang = lang === 'en' ? 'th' : 'en'; try { localStorage.setItem('simLang', lang); } catch (e) { /* ข้าม */ } paintBtn(); sync(true); });
  const scene = document.getElementById('scene'); if (scene) scene.appendChild(btn);
  paintBtn();
  mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  function tick() { const p3 = document.getElementById('pond3d'); btn.hidden = !(allowed() && (!p3 || p3.hidden)); sync(false); }
  setInterval(tick, 1000); tick();
})();
