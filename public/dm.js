/* แชทส่วนตัวระหว่างผู้เล่น (เจ้าของสั่ง 2026-12-29) : ข้อความ + รูป • ใช้กล่องแชทและแป้นพิมพ์ในเกมชุดเดียวกับแชทเยี่ยมฟาร์ม (ต่อผ่าน window.__dmHost จาก sim.js) */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const URL_ = '/api/game/social/dm';
  const el = (tag, text, css, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (css) n.style.cssText = css; if (cls) n.className = cls; return n; };
  const on = () => !!(window.__simFlags && window.__simFlags.playerDM === true) && !window.__spectate;
  const toast = (m) => { const h = window.__dmHost; if (h) h.toast(m); };
  const when = (iso) => { try { return new Date(iso).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
  const get = async (p) => { const r = await fetch(URL_ + p, { credentials: 'same-origin', cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return r.json(); };
  let peer = null, seq = 0, busy = false, sending = false, first = true, total = 0;

  function zoom(src) {
    const bg = el('div', null, 'position:absolute;inset:0;z-index:90;background:rgba(0,0,0,.85);display:flex;align-items:center;justify-content:center;cursor:pointer');
    bg.style.flexDirection = 'column';
    const im = el('img', null, 'max-width:94%;max-height:76%;border-radius:10px'); im.alt = ''; im.src = src; bg.appendChild(im);
    bg.appendChild(saveBar(src));
    bg.addEventListener('click', () => bg.remove()); $('stage').appendChild(bg);
  }
  /* ปุ่มบันทึก / แชร์รูป (เจ้าของสั่ง 2026-12-29) */
  function saveBar(src) {
    const bar = el('div', null, 'display:flex;gap:10px;margin-top:12px;flex-wrap:wrap;justify-content:center;cursor:default');
    const css = 'border:0;border-radius:10px;padding:11px 18px;font:inherit;font-weight:800;text-decoration:none;cursor:pointer;';
    bar.addEventListener('click', (e) => e.stopPropagation());   /* กดปุ่มแล้วไม่ปิดรูป */
    if (/ Line\//i.test(navigator.userAgent)) {
      const a = el('a', '⏳ กำลังเตรียม…', css + 'background:#38d6e8;color:#06202a'); a.target = '_blank'; a.rel = 'noopener'; bar.appendChild(a);
      fetch(src + '/link', { method: 'POST', credentials: 'same-origin' }).then((r) => { if (!r.ok) throw new Error(); return r.json(); })
        .then((j) => { a.href = location.origin + j.url + '?openExternalBrowser=1'; a.textContent = '⬇️ บันทึก / แชร์รูป'; }).catch(() => { a.textContent = 'เตรียมรูปไม่สำเร็จ'; });
      return bar;
    }
    const d = el('a', '⬇️ บันทึกรูป', css + 'background:#38d6e8;color:#06202a'); d.href = src; d.download = 'aquaconnect-photo.jpg'; bar.appendChild(d);
    fetch(src, { credentials: 'same-origin' }).then((r) => r.blob()).then((b) => {
      const f = new File([b], 'aquaconnect-photo.jpg', { type: 'image/jpeg' }); if (!(navigator.canShare && navigator.canShare({ files: [f] }))) return;
      const s = el('button', '📤 แชร์', css + 'background:#ffd166;color:#2a1c00'); s.type = 'button'; s.addEventListener('click', () => navigator.share({ files: [f] }).catch(() => {})); bar.appendChild(s);
    }).catch(() => {});
    return bar;
  }
  function paint(msgs) {
    const list = $('chatList');
    msgs.forEach((m) => {
      const d = el('div', null, null, 'chat-m' + (m.me ? ' me' : ''));
      if (m.img) { const im = el('img', null, null, 'dm-img'); im.alt = 'รูปภาพ'; im.src = URL_ + '/img/' + m.n; im.addEventListener('click', () => zoom(im.src)); im.addEventListener('load', () => { list.scrollTop = list.scrollHeight; }); d.appendChild(im); }
      if (m.text) d.appendChild(el('span', m.text));
      d.appendChild(el('small', when(m.t), null, 'dm-t'));
      list.appendChild(d);
    });
    while (list.children.length > 100) list.removeChild(list.firstChild);
    list.scrollTop = list.scrollHeight;
  }
  async function poll() {
    if (!peer || busy || $('chatBox').hidden) return; busy = true; const p = peer;
    try {
      const j = await get('/with/' + encodeURIComponent(p.id) + '?after=' + seq); if (p !== peer) return;
      const fresh = (j.msgs || []).filter((m) => m.n > seq); if (fresh.length) { seq = fresh[fresh.length - 1].n; paint(fresh); if (!first && fresh.some((m) => !m.me)) { if (window.__readMsg) fresh.filter((m) => !m.me).slice(-3).forEach((m) => window.__readMsg('dm' + m.n, p.name, m.text, p.id)); } }
      first = false;
    } catch (e) { /* เครือข่ายสะดุด รอรอบหน้า */ } finally { busy = false; }
  }
  function open(p, before) {
    const h = window.__dmHost; if (!h || !on()) return;
    h.reset(); peer = p; seq = 0; first = true; busy = false;
    const box = $('chatBox'); box.classList.add('dm'); box.querySelector('.chat-h b').textContent = '💬 ' + p.name; box.querySelector('.chat-note').textContent = 'แชทส่วนตัว — เก็บ 100 ข้อความล่าสุด';
    $('chatImg').hidden = false; h.show();
    if (before && before.length) {   /* ข้อความที่อีกฝ่ายส่งไว้ตอนเยี่ยมฟาร์ม แสดงไว้ด้านบนให้ต่อเนื่อง */
      const list = $('chatList'); list.appendChild(el('div', 'จากแชทเยี่ยมฟาร์ม', 'align-self:center;font-size:.75em;opacity:.6'));
      before.slice(-10).forEach((m) => { const d = el('div', null, null, 'chat-m'); d.append(el('span', m.text), el('small', when(m.t), null, 'dm-t')); list.appendChild(d); });
    }
    poll();
  }
  /* sim.js เรียกตอนรีเซ็ตกล่องแชท (ปิด/สลับไปแชทเยี่ยมฟาร์ม) */
  function reset() {
    const box = $('chatBox'); if (!peer && !box.classList.contains('dm')) return; peer = null;
    box.classList.remove('dm'); box.querySelector('.chat-h b').textContent = '💬 แชทเยี่ยมฟาร์ม'; box.querySelector('.chat-note').textContent = 'เก็บประวัติ 30 วัน — ดูย้อนหลังได้เฉพาะคนที่เคยคุยกัน (ปุ่ม 🕘 ประวัติ)';
    $('chatImg').hidden = true;
  }
  async function post(body) {
    const r = await fetch(URL_ + '/send', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'ส่งไม่สำเร็จ'); return j;
  }
  async function send() {
    const inp = $('chatInput'), text = inp.value.trim(), p = peer; if (!p || !text || sending) return; sending = true; inp.value = '';
    try { await post({ to: p.id, text }); poll(); } catch (e) { toast(e.message); if (!inp.value) inp.value = text; } finally { sending = false; }
  }
  /* ย่อรูปในเครื่องก่อนส่ง (ด้านยาวไม่เกิน 900px) : ประหยัดเน็ตและที่เก็บ และตัดข้อมูลพิกัดในไฟล์ออกไปด้วย */
  function shrink(file) {
    return new Promise((ok, no) => {
      const u = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const k = Math.min(1, 900 / Math.max(im.width, im.height)), c = el('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        let q = 0.8, d = c.toDataURL('image/jpeg', q); while (d.length > 600000 && q > 0.35) { q -= 0.15; d = c.toDataURL('image/jpeg', q); } ok(d);
      };
      im.onerror = () => { URL.revokeObjectURL(u); no(new Error('เปิดรูปนี้ไม่ได้')); }; im.src = u;
    });
  }
  async function sendFile() {
    const f = $('chatFile').files[0], p = peer; $('chatFile').value = ''; if (!f || !p || sending) return; sending = true; $('chatImg').disabled = true;
    try { await post({ to: p.id, img: await shrink(f) }); poll(); } catch (e) { toast(e.message); } finally { sending = false; $('chatImg').disabled = false; }
  }
  /* รายชื่อคนที่เคยคุย : ใช้ทั้งในหน้าเยี่ยมฟาร์ม และหน้า ✉️ ข้อความที่ยังไม่ได้อ่าน */
  async function threads(box, onlyUnread, close) {
    if (!box || !on()) return 0;
    try {
      const list = ((await get('/threads')).threads || []).filter((t) => t.unread || (!onlyUnread && t.online));   /* คนออฟไลน์ซ่อนไว้จนกว่าจะออนไลน์ (เจ้าของสั่ง 2026-12-29) ; ที่ยังไม่ได้อ่านแสดงเสมอ */
      const sig = JSON.stringify(list.map((t) => [t.id, t.name, t.text, t.t, t.unread, t.me]));
      if (box._sig === sig && box.childElementCount) return list.length;   /* ข้อมูลเดิม ไม่วาดใหม่ */
      box._sig = sig; box.textContent = ''; if (!list.length) return 0;
      box.appendChild(el('div', onlyUnread ? '💬 แชทส่วนตัวที่ยังไม่ได้อ่าน' : '💬 แชทล่าสุด', 'font-weight:800;margin:6px 0'));
      list.forEach((t) => {
        const r = el('div', null, 'cursor:pointer', 'vrow'), av = el('span', t.pic ? null : '👤', null, 'vav'), mid = el('span', null, null, 'vt');
        if (t.pic) { const im = el('img'); im.alt = ''; im.referrerPolicy = 'no-referrer'; im.src = t.pic; av.appendChild(im); }
        mid.append(el('b', t.name), el('br'), el('small', (t.me ? 'คุณ: ' : '') + t.text.slice(0, 40) + ' • ' + when(t.t), null, 'muted'));
        r.append(av, mid); if (t.unread) r.appendChild(el('b', String(t.unread), 'background:#e5484d;color:#fff;border-radius:999px;padding:1px 8px'));
        r.addEventListener('click', () => { if (close) close(); open(t); }); box.appendChild(r);
      });
      return list.length;
    } catch (e) { return 0; }
  }
  async function unread() {
    if (!on()) { total = 0; return 0; }
    try { const j = await get('/unread'), n = j.total || 0; if (j.last && n > total && window.__readMsg) window.__readMsg('dm' + j.last.n, j.last.name, j.last.text, j.last.peer); total = n; } catch (e) { /* ข้าม */ }
    return total;
  }
  /* มีข้อความเข้า = พูดเลย ไม่ต้องเปิดอ่าน (เจ้าของสั่ง 2026-12-29) : เช็คทุก 5 วินาที */
  setInterval(async () => {
    if (window.__noChatVoice || !(window.__simFlags && window.__simFlags.playerDM === true)) return;   /* ย่อหน้าจอ/สลับแท็บอยู่ก็ยังแจ้งเสียง */
    try { const j = await get('/unread'); if (j.last && window.__readMsg) window.__readMsg('dm' + j.last.n, j.last.name, j.last.text, j.last.peer); } catch (e) { /* ข้าม */ }
  }, 5000);
  /* ปุ่ม 👋 ทักทายเพื่อนใหม่ (เจ้าของสั่ง 2026-12-29) : ข้อความสำเร็จรูป ชวนเปิดเสียง ; ทักคนเดิมได้วันละครั้ง */
  const HELLO = '👋 สวัสดี! เรามีฟีเจอร์ใหม่ คุยกันด้วยเสียงได้แล้ว เปิดเสียงฟังดูนะ';
  const greetKey = (id) => 'aq_greet_' + id, today = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const greeted = (id) => { try { return localStorage.getItem(greetKey(id)) === today(); } catch (e) { return false; } };
  async function greet(id) {
    if (!on() || greeted(id) || sending) return false; sending = true;
    try { await post({ to: id, text: HELLO }); try { localStorage.setItem(greetKey(id), today()); } catch (e) { /* ข้าม */ } toast('ส่งคำทักทายแล้ว 👋'); return true; }
    catch (e) { toast(e.message); return false; } finally { sending = false; }
  }
  window.__dm = { on, open, reset, send, threads, unread, greet, greeted, active: () => !!peer };
  const img = $('chatImg'), file = $('chatFile');
  if (img && file) { img.addEventListener('click', () => file.click()); file.addEventListener('change', sendFile); }
  setInterval(() => { if (!document.hidden) poll(); }, 2000);
})();
