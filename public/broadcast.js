/* หลังบ้าน: ส่งข้อความ LINE ถึงผู้เล่นเกม (เจ้าของสั่ง 2026-12-23) */
(function () {
  'use strict';
  const box = () => document.getElementById('bcBody');
  const el = (tag, text, css, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (css) n.style.cssText = css; if (cls) n.className = cls; return n; };
  const URL_ = '/api/admin/game-broadcast';
  const call = async (path, body) => {
    const r = await fetch(URL_ + path, body ? { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { credentials: 'same-origin', cache: 'no-store' });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'ทำรายการไม่สำเร็จ'); return d;
  };
  const PRESETS = [['ทุกคน', '', ''], ['เข้าครั้งเดียว (ชวนกลับมา)', '', '1'], ['2–9 ครั้ง', '2', '9'], ['10 ครั้งขึ้นไป', '10', ''], ['50 ครั้งขึ้นไป', '50', '']];
  let built = false, counted = null, ui = null, players = [], base = '';
  const picked = new Set();
  function build() {
    const root = box(); root.textContent = ''; const u = {};
    const input = (type, ph, css) => { const i = el('input', null, 'padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:transparent;color:inherit;font:inherit;' + (css || '')); i.type = type; i.placeholder = ph || ''; return i; };
    root.appendChild(el('div', 'ส่งถึง — กรองตามจำนวนครั้งที่เข้าเล่นรวม', 'font-weight:700;margin-bottom:6px'));
    const chips = el('div', null, null, 'chips'); PRESETS.forEach(([lb, a, b]) => { const c = el('button', lb, null, 'chip'); c.type = 'button'; c.addEventListener('click', () => { u.stu = false; u.min.value = a; u.max.value = b; Array.from(chips.children).forEach((x) => x.classList.toggle('on', x === c)); count(); }); chips.appendChild(c); });
    { const c = el('button', '🎓 นักเรียน/นักศึกษา', null, 'chip'); c.type = 'button'; c.addEventListener('click', () => { u.stu = true; u.min.value = ''; u.max.value = ''; Array.from(chips.children).forEach((x) => x.classList.toggle('on', x === c)); count(); }); chips.appendChild(c); }
    root.appendChild(chips);
    const rg = el('div', null, 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0'); u.min = input('number', 'ไม่จำกัด', 'width:110px'); u.max = input('number', 'ไม่จำกัด', 'width:110px');
    [u.min, u.max].forEach((i) => i.addEventListener('change', () => { u.stu = false; Array.from(chips.children).forEach((x) => x.classList.remove('on')); count(); }));
    rg.append(el('span', 'ตั้งแต่'), u.min, el('span', 'ถึง'), u.max, el('span', 'ครั้ง')); root.appendChild(rg);
    const hb = el('button', '🕒 ดูประวัติการส่ง', 'margin:4px 0', 'act'); hb.type = 'button'; hb.addEventListener('click', () => u.hist.scrollIntoView({ behavior: 'smooth' })); root.appendChild(hb);
    u.info = el('div', '', 'margin:6px 0 14px;font-weight:700;color:var(--neon)'); root.appendChild(u.info);
    const bar = el('div', null, 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px'); u.q = input('text', '🔍 ค้นหาชื่อ', 'flex:1;min-width:160px');
    const allB = el('button', '☑ เลือกทั้งหมด', null, 'act'), noneB = el('button', '☐ ไม่เลือกเลย', null, 'act'); allB.type = noneB.type = 'button'; const quietB = el('button', '🔇 ส่งแล้วเงียบ', null, 'chip'); quietB.type = 'button'; quietB.addEventListener('click', () => { u.quiet = !u.quiet; quietB.classList.toggle('on', u.quiet); draw(); }); bar.append(u.q, quietB, allB, noneB); root.appendChild(bar);
    u.list = el('div', null, 'max-height:320px;overflow:auto;border:1px solid var(--line);border-radius:10px;margin-bottom:12px'); root.appendChild(u.list);
    u.q.addEventListener('input', draw);
    allB.addEventListener('click', () => { shown().forEach((p) => picked.add(p.id)); draw(); info(); });   /* ค้นหาอยู่ = เลือก/ล้างเฉพาะชื่อที่เห็น */
    noneB.addEventListener('click', () => { shown().forEach((p) => picked.delete(p.id)); draw(); info(); });
    u.msg = el('textarea', null, 'width:100%;box-sizing:border-box;min-height:130px;padding:10px;border-radius:10px;border:1px solid var(--line);background:transparent;color:inherit;font:inherit'); u.msg.maxLength = 900; u.msg.placeholder = 'พิมพ์ข้อความ เช่น ข่าวความเคลื่อนไหว หรือชวนกลับมาเล่น'; root.appendChild(u.msg);
    const lk = el('label', null, 'display:flex;gap:8px;align-items:center;margin:8px 0'); u.link = el('input'); u.link.type = 'checkbox'; u.link.checked = true; lk.append(u.link, el('span', 'แนบลิงก์เข้าเล่นเกม (เปิดใน LINE)')); root.appendChild(lk);
    const ck = el('label', null, 'display:flex;gap:8px;align-items:center;margin:8px 0'); u.card = el('input'); u.card.type = 'checkbox'; ck.append(u.card, el('span', 'แนบการ์ดรูป + ปุ่ม "▶ เข้าเล่นเกม"')); root.appendChild(ck);
    const cimg = el('img', null, 'display:none;width:100%;max-width:360px;border-radius:10px;margin:0 0 8px'); cimg.src = '/brand/launch-card.jpg?v=3'; cimg.alt = 'ตัวอย่างการ์ด'; root.appendChild(cimg);
    u.card.addEventListener('change', () => { cimg.style.display = u.card.checked ? 'block' : 'none'; u.link.checked = !u.card.checked && !u.install.checked; });   /* การ์ดมีปุ่มเข้าเกมแล้ว ไม่แนบลิงก์ซ้อน */
    const ik = el('label', null, 'display:flex;gap:8px;align-items:center;margin:8px 0'); u.install = el('input'); u.install.type = 'checkbox'; ik.append(u.install, el('span', 'แนบลิงก์ + วิธีติดตั้งลงหน้าจอมือถือ (สำหรับคนที่หลุด/เด้งบ่อย)')); root.appendChild(ik);
    const pv = el('details', null, 'margin:0 0 10px'); pv.appendChild(el('summary', 'ดูข้อความติดตั้งที่จะแนบ', 'cursor:pointer;color:var(--neon)')); u.pv = el('div', '', 'white-space:pre-wrap;margin-top:6px', 'box'); pv.appendChild(u.pv); root.appendChild(pv);
    u.install.addEventListener('change', () => { u.link.checked = !u.install.checked; });   /* เลือกติดตั้ง = ไม่แนบลิงก์ใน LINE ซ้อน (ติ๊กกลับเองได้) */
    const tr = el('div', null, 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px'); u.name = input('text', 'ชื่อ LINE คนรับทดสอบ', 'flex:1;min-width:180px');
    try { u.name.value = localStorage.getItem('bcTestName') || ''; } catch (e) { /* ข้าม */ }
    const tb = el('button', '🧪 ส่งทดสอบคนเดียว', null, 'act'); tb.type = 'button'; tr.append(u.name, tb); root.appendChild(tr);
    u.send = el('button', '📨 ส่งข้อความ', 'padding:10px 22px;font-weight:700', 'act'); u.send.type = 'button'; root.appendChild(u.send);
    u.out = el('div', '', 'margin-top:10px;white-space:pre-wrap'); root.appendChild(u.out);
    u.hist = el('div', null, 'margin-top:18px'); root.appendChild(u.hist);
    tb.addEventListener('click', async () => {
      tb.disabled = true; u.out.textContent = 'กำลังส่งทดสอบ…';
      try { try { localStorage.setItem('bcTestName', u.name.value.trim()); } catch (e) { /* ข้าม */ } await call('/test', { message: u.msg.value, link: u.link.checked, install: u.install.checked, name: u.name.value, card: u.card.checked }); u.out.textContent = '✅ ส่งทดสอบแล้ว ดูใน LINE ของคนรับ'; count(); } catch (e) { u.out.textContent = '⚠️ ' + e.message; }
      tb.disabled = false;
    });
    u.send.addEventListener('click', async () => {
      if (!u.msg.value.trim() && !u.install.checked && !u.card.checked) { u.out.textContent = '⚠️ พิมพ์ข้อความก่อน'; return; }
      counted = picked.size; if (!counted) { u.out.textContent = '⚠️ ติ๊กเลือกผู้รับก่อน'; return; }
      if (!window.confirm('ส่งข้อความนี้ถึง ' + counted + ' คน?\nส่งแล้วเรียกคืนไม่ได้ และนับโควตาข้อความ LINE ' + counted + ' ข้อความ\n\n' + (u.msg.value.trim().slice(0, 300) || '') + (u.install.checked ? '\n\n+ ลิงก์และวิธีติดตั้งลงหน้าจอ' : '') + (u.card.checked ? '\n\n+ การ์ดรูป + ปุ่มเข้าเล่นเกม' : ''))) return;
      u.send.disabled = true; u.out.textContent = 'กำลังส่ง…';
      try { const d = await call('/send', { message: u.msg.value, link: u.link.checked, install: u.install.checked, card: u.card.checked, min: u.min.value, max: u.max.value, ids: Array.from(picked), expect: counted }); u.out.textContent = '✅ ส่งแล้ว ' + d.sent + ' คน'; u.msg.value = ''; } catch (e) { u.out.textContent = '⚠️ ' + e.message; }
      u.send.disabled = false; count();
    });
    ui = u; chips.firstChild.classList.add('on');
  }
  /* กดรูปโปรไฟล์ = ดูรูปขยายกลางจอ (เจ้าของสั่ง 2026-12-29) ; กดที่ไหนก็ปิด */
  function zoom(p) {
    const bg = el('div', null, 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;cursor:pointer');
    const card = el('div', null, 'background:#141c33;border:1px solid var(--line);border-radius:14px;padding:12px;text-align:center');
    const im = el('img', null, 'display:block;width:260px;height:260px;max-width:70vw;max-height:70vw;object-fit:cover;border-radius:10px'); im.alt = ''; im.referrerPolicy = 'no-referrer'; im.src = p.picture;
    card.append(im, el('div', (p.student ? '🎓 ' : '') + p.name, 'margin-top:8px;font-weight:700;color:#fff')); bg.appendChild(card);
    bg.addEventListener('click', () => bg.remove()); document.body.appendChild(bg);
  }
  const shown = () => { const q = ui.q.value.trim().toLowerCase(); const l = players.filter((p) => (!ui.stu || p.student) && (!q || p.name.toLowerCase().indexOf(q) >= 0) && (!ui.quiet || (p.sends && p.sends.silent > 0))); return ui.quiet ? l.sort((a, b) => b.sends.silent - a.sends.silent) : l; };
  function info() { const s = players.filter((p) => p.status); ui.info.textContent = '✅ เลือกแล้ว ' + picked.size + ' จาก ' + players.length + ' คน' + (ui.stu ? ' • 🎓 นักเรียน/นักศึกษา ' + players.filter((p) => p.student).length + ' คน' : '') + base + (s.length ? ' • ส่งแล้ว ' + s.length + ' กลับมาเล่น ' + s.filter((p) => p.status.returned).length : '') + ' • ส่งแล้วเงียบ ' + players.filter((p) => p.sends && p.sends.silent > 0).length + ' คน'; }
  function draw() {
    const u = ui; u.list.textContent = '';
    shown().forEach((p) => {
      const r = el('label', null, 'display:flex;gap:10px;align-items:center;padding:7px 12px;border-bottom:1px solid var(--line);cursor:pointer');
      const c = el('input'); c.type = 'checkbox'; c.checked = picked.has(p.id); c.addEventListener('change', () => { if (c.checked) picked.add(p.id); else picked.delete(p.id); info(); }); r.appendChild(c);
      if (p.picture) { const im = el('img', null, 'width:24px;height:24px;border-radius:50%'); im.src = p.picture; im.alt = ''; im.loading = 'lazy'; im.referrerPolicy = 'no-referrer'; im.style.cursor = 'zoom-in'; im.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); zoom(p); }); r.appendChild(im); }   /* กดรูปไม่ติ๊กเลือก */
      r.appendChild(el('span', (p.student ? '🎓 ' : '') + p.name, 'flex:1'));
      if (p.status) {
        r.appendChild(el('span', (p.status.returned ? '✅ กลับมาเล่นแล้ว' : '📨 ส่งแล้ว') + ' ' + new Date(p.status.sentAt).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' }), 'font-size:.85em;color:' + (p.status.returned ? '#4ade80' : '#fbbf24')));
        const x = el('button', 'เคลียร์', 'padding:2px 10px', 'act'); x.type = 'button';
        x.addEventListener('click', (e) => { e.preventDefault(); x.disabled = true; call('/clear', { id: p.id }).then(() => { p.status = null; draw(); info(); }).catch((er) => { x.disabled = false; x.textContent = '⚠️ ลองใหม่'; x.title = er.message; }); });
        r.appendChild(x);
      }
      if (p.sends) r.appendChild(el('span', (p.sends.silent > 0 ? '🔇 เงียบ ' + p.sends.silent + ' รอบ' : '↩️ เข้าเกมหลังส่งแล้ว') + ' (ส่งรวม ' + p.sends.sent + ' • ล่าสุด ' + new Date(p.sends.lastAt).toLocaleDateString('th-TH', { dateStyle: 'short' }) + ')', 'font-size:.85em;color:' + (p.sends.silent > 0 ? '#f87171' : '#4ade80')));
      r.appendChild(el('span', p.visits + ' ครั้ง', null, 'muted')); u.list.appendChild(r);
    });
  }
  async function count() {
    const u = ui; counted = null; u.info.textContent = 'กำลังนับ…';
    try {
      const d = await call('?min=' + encodeURIComponent(u.min.value) + '&max=' + encodeURIComponent(u.max.value));
      u.pv.textContent = d.installText || '';
      players = (d.players || []).slice().sort((a, b) => (b.status ? 1 : 0) - (a.status ? 1 : 0));   /* คนที่ส่งแล้วอยู่บนสุด */
      picked.clear();   /* ไม่ติ๊กไว้ก่อน กันส่งพลาด (เจ้าของสั่ง 2026-12-23) */
      const q = d.quota; base = (q ? (q.limit != null ? ' • โควตาเดือนนี้เหลือ ' + Math.max(0, q.limit - q.used) + ' จาก ' + q.limit : ' • โควตาไม่จำกัด') : ' • อ่านโควตาไม่ได้') + (d.ready ? '' : ' • ⚠️ ยังไม่ได้ตั้งค่าโทเคน LINE เกม'); draw(); info();
      u.hist.textContent = ''; u.hist.appendChild(el('div', '🕒 ประวัติการส่ง (50 รายการล่าสุด)', 'font-weight:700;margin-bottom:6px')); if (!d.history.length) u.hist.appendChild(el('div', 'ยังไม่มีประวัติ', null, 'muted'));
      d.history.forEach((h) => { const r = el('div', null, 'margin-bottom:8px', 'box'); r.appendChild(el('div', new Date(h.created_at).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' }) + ' • ' + h.sent + '/' + h.total + ' คน' + (h.is_test ? ' • 🧪 ส่งทดสอบ' : ''), null, 'muted')); r.appendChild(el('div', h.message, 'white-space:pre-wrap;word-break:break-word'));
        if (h.recipients && h.recipients.length) { const det = el('details', null, 'margin-top:6px'); det.appendChild(el('summary', '👥 ส่งถึงใครบ้าง (' + h.recipients.length + ' คน)', 'cursor:pointer;color:var(--neon)')); det.appendChild(el('div', h.recipients.join(', '), 'margin-top:4px;line-height:1.7;word-break:break-word')); r.appendChild(det); }
        else r.appendChild(el('div', 'ไม่ได้บันทึกรายชื่อ (ส่งก่อนมีระบบนี้)', null, 'muted'));
        [['✅ กลับมาเล่นหลังได้รับ', h.back, '#4ade80', true], ['🔇 ยังไม่กลับมา', h.quiet, '#f87171', false]].forEach(([label, list, color, open]) => {
          if (!list || !h.recipients) return; const det = el('details', null, 'margin-top:6px'); det.open = open && list.length > 0; det.appendChild(el('summary', label + ' (' + list.length + ' คน)', 'cursor:pointer;font-weight:700;color:' + color)); det.appendChild(el('div', list.join(', ') || '-', 'margin-top:4px;line-height:1.7;word-break:break-word')); r.appendChild(det); });
        u.hist.appendChild(r); });
    } catch (e) { u.info.textContent = '⚠️ ' + e.message; }
  }
  window.__loadBroadcast = () => { if (!built) { build(); built = true; } count(); };
})();
