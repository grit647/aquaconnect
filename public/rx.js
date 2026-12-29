/* หน้าใบสั่งจัดการน้ำ: กรอก → เซิร์ฟเวอร์คำนวณ+บันทึก → วาดใบสั่งเป็นรูป (สูตรอยู่ที่เซิร์ฟเวอร์ ไม่อยู่ในไฟล์นี้) */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id), form = $('form');
  const today = () => { const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 10); };
  const thDate = (s) => new Date(s + 'T00:00:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
  const logo = new Image(); logo.src = '/brand/aqua-farm-simulator-logo.jpg';
  const logoReady = new Promise((ok) => { logo.onload = ok; logo.onerror = ok; });
  let records = [], blob = null, fileName = 'ใบสั่ง.png';
  /* เบราว์เซอร์ใน LINE ดาวน์โหลดไฟล์ไม่ได้ */
  const inLine = /\sLine\//i.test(navigator.userAgent) || /[?&]line=1/.test(location.search);

  async function api(method, url, body) {
    const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || 'ทำรายการไม่สำเร็จ'); e.status = r.status; throw e; }
    return j;
  }

  /* ---------- วาดใบสั่ง ---------- */
  const W = 1080, M = 56, F = (px, bold) => (bold ? '700 ' : '400 ') + px + "px 'Noto Sans Thai','Segoe UI',system-ui,sans-serif";
  function wrapLines(g, str, width) {
    const parts = window.Intl && Intl.Segmenter ? Array.from(new Intl.Segmenter('th', { granularity: 'word' }).segment(str), (s) => s.segment) : Array.from(str);
    const out = []; let line = '';
    parts.forEach((p) => {
      if (p === '\n') { out.push(line); line = ''; return; }
      if (line && g.measureText(line + p).width > width) { out.push(line); line = p.trimStart(); } else line += p;
    });
    if (line) out.push(line);
    return out;
  }
  function paint(g, inp, res) {
    let y = 0;
    const t = (s, x, yy, px, color, bold, align) => { g.font = F(px, bold); g.fillStyle = color; g.textAlign = align || 'left'; g.fillText(s, x, yy); };
    const para = (s, px, color, bold) => { g.font = F(px, bold); wrapLines(g, s, W - M * 2).forEach((l) => { y += px * 1.55; t(l, M, y, px, color, bold); }); };
    const rule = (color, h) => { g.fillStyle = color; g.fillRect(M, y, W - M * 2, h || 2); };
    const head = (s) => { y += 58; t(s, M, y, 32, '#0e7490', true); y += 14; rule('#0e7490', 3); };
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#0b2a3a'; g.fillRect(0, 0, W, 190);
    let tx = M;
    if (logo.naturalWidth) { const h = 138, w = Math.min(300, h * logo.naturalWidth / logo.naturalHeight), hh = w * logo.naturalHeight / logo.naturalWidth; g.drawImage(logo, M, 26 + (h - hh) / 2, w, hh); tx = M + w + 28; }
    t('วิเคราะห์ผลและแนวทางจัดการ', tx, 90, 42, '#ffffff', true); t('AquaConnect', tx, 142, 30, '#67e8f9', true);
    y = 190;
    y += 62; t((inp.farm ? inp.farm + ' · ' : '') + 'บ่อ ' + inp.pond, M, y, 40, '#0f172a', true);
    y += 48; t('วันที่ ' + thDate(inp.date) + (inp.age ? '   อายุ ' + inp.age + ' วัน' : '   เตรียมน้ำ') + '   ขนาด ' + inp.area + ' ไร่', M, y, 30, '#334155');

    head('ค่าน้ำที่วัด');
    const cells = [['pH เช้า', inp.phAm], ['pH บ่าย', inp.phPm], ['อัลคาไลน์', inp.alk, res.std.alk], ['ความเค็ม', inp.sal], ['แคลเซียม', inp.ca, res.std.ca], ['แมกนีเซียม', inp.mg, res.std.mg], ['อุณหภูมิ', inp.temp + '°C']];
    const cw = (W - M * 2) / 4;
    cells.forEach((c, i) => {
      const x = M + (i % 4) * cw, yy = y + 18 + Math.floor(i / 4) * 124;
      g.fillStyle = '#f1f5f9'; g.fillRect(x + 4, yy, cw - 8, 112);
      t(c[0], x + cw / 2, yy + 32, 24, '#64748b', false, 'center'); t(String(c[1]), x + cw / 2, yy + 74, 36, '#0f172a', true, 'center');
      if (c[2] != null) t('เป้า ' + c[2], x + cw / 2, yy + 102, 22, '#64748b', false, 'center');
    });
    y += 18 + 2 * 124;

    head('รายการลงบ่อ (ทั้งบ่อ ' + inp.area + ' ไร่)');
    if (!res.use.length) para('วันนี้ไม่ต้องลงปูนหรือสารใด', 32, '#15803d', true);
    else {
      y += 44; t('เวลา', M + 8, y, 24, '#64748b', true); t('รายการ', M + 200, y, 24, '#64748b', true); t('ต่อไร่', 760, y, 24, '#64748b', true, 'right'); t('รวมทั้งบ่อ', W - M - 8, y, 24, '#64748b', true, 'right'); y += 14; rule('#cbd5e1');
      res.use.forEach((i) => {
        y += 58;
        t(i.time ? i.time + ' น.' : 'ไม่ระบุ', M + 8, y, i.time ? 34 : 28, '#0f172a', true); t(i.name, M + 200, y, 34, '#0f172a');
        t(i.perRai + ' ' + i.unit, 760, y, 30, '#475569', false, 'right'); t(i.total.toLocaleString('th-TH') + ' ' + i.unit, W - M - 8, y, 36, '#0e7490', true, 'right');
        y += 18; rule('#e2e8f0');
      });
    }

    if (res.adjust.length) { head('สูตรปรับค่าอัลคาร์ไลค์'); res.adjust.forEach((a) => para('• ' + a, 30, '#0f172a')); }

    head('ความเสี่ยงจากค่าน้ำ');
    const bad = res.risk.filter((r) => r.bad).map((r) => r.name);
    if (!inp.age) para('เตรียมน้ำ (ยังไม่ปล่อยกุ้ง) ไม่ประเมินความเสี่ยงโรค', 30, '#475569'); else if (bad.length) para('⚠ บ่อมีความเสี่ยง: ' + bad.join(', '), 32, '#b91c1c', true); else para('✓ ปกติ', 32, '#15803d', true);

    y += 120; t('ผู้สั่ง ..............................', M, y, 28, '#334155'); t('ผู้ปฏิบัติ ..............................', W - M, y, 28, '#334155', false, 'right');
    y += 64; t('คำนวณจากค่าน้ำที่กรอก • ควรตรวจสอบก่อนใช้จริง', W / 2, y, 22, '#94a3b8', false, 'center');
    return y + 36;
  }
  async function show(inp, res) {
    await logoReady;
    if (document.fonts) await document.fonts.ready;
    const probe = document.createElement('canvas'); probe.width = W; probe.height = 100;
    const h = Math.ceil(paint(probe.getContext('2d'), inp, res));
    const c = document.createElement('canvas'); c.width = W; c.height = h;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, h); paint(g, inp, res);
    blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
    fileName = 'ใบสั่ง_' + inp.pond.replace(/[\\/:*?"<>|\s]+/g, '-') + '_' + inp.date + '.png';
    $('card').src = c.toDataURL('image/png');   /* data URL: กดค้างบันทึกรูปได้แม้ในเบราว์เซอร์ของ LINE */
    showAdjust(res);
    if (inLine) prepareLineSave($('card').src);
    $('out').hidden = false;
    $('share').hidden = !(navigator.canShare && navigator.canShare({ files: [new File([blob], fileName, { type: 'image/png' })] }));
    $('out').scrollIntoView({ behavior: 'smooth' });
  }

  function showAdjust(res) {
    const box = $('adjust'), on = !!(res && res.adjust.length);
    box.classList.toggle('on', on);
    box.textContent = on ? res.adjust.map((a) => '• ' + a).join('\n') : res ? 'ค่าน้ำยังไม่เข้าเกณฑ์ฉุกเฉิน ไม่ต้องปรับ' : 'จะแสดงเมื่อค่าน้ำเข้าเกณฑ์ฉุกเฉิน';
  }
  /* เครดิตคงเหลือ + ราคาต่อครั้ง */
  let price = 0, reqId = '';
  const newReq = () => { reqId = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10); };
  function showWallet(w) {
    price = w.price || 0;
    $('wallet').textContent = w.admin ? 'แอดมิน ใช้ฟรี' : '💰 ' + Number(w.balance).toLocaleString('th-TH') + ' เครดิต';
    $('go').textContent = 'คำนวณและบันทึก' + (price ? ' (' + price + ' เครดิต)' : '');
    $('backAdmin').hidden = !w.admin || window.top !== window.self;
  }

  /* ฝากรูปไว้ก่อน แล้วให้ปุ่มเป็นลิงก์จริง (กดแล้วเปิดได้ทันที ไม่โดนบล็อก) */
  async function prepareLineSave(image) {
    const a = $('lineSave'); a.hidden = false; a.removeAttribute('href'); a.textContent = '⏳ กำลังเตรียมรูป…'; $('dl').hidden = true;
    try { const j = await api('POST', '/api/rx/image', { image }); a.href = location.origin + j.url + '?openExternalBrowser=1'; a.textContent = '⬇️ เปิดเพื่อบันทึกรูป'; }
    catch (e) { a.textContent = 'เตรียมรูปไม่สำเร็จ'; $('msg').textContent = e.message; }
  }
  $('lineSave').addEventListener('click', (ev) => {
    const lf = (window.parent && window.parent.liff) || window.liff, href = $('lineSave').getAttribute('href');
    try { if (href && lf && lf.isInClient && lf.isInClient()) { ev.preventDefault(); lf.openWindow({ url: href, external: true }); } } catch (e) { /* ใช้ลิงก์ปกติ */ }
  });

  /* ---------- ฟอร์ม / ประวัติ ---------- */
  function fill(inp) { Object.keys(inp).forEach((k) => { if (form.elements[k]) form.elements[k].value = inp[k]; }); }
  function renderHistory() {
    const box = $('hist'); box.textContent = '';
    if (!records.length) box.textContent = 'ยังไม่มีข้อมูล';
    records.forEach((r) => {
      const row = document.createElement('div'); row.className = 'rec';
      const d = document.createElement('div'), s = document.createElement('small'), bad = r.result.risk.filter((x) => x.bad).map((x) => x.name);
      d.textContent = 'บ่อ ' + r.input.pond + ' · ' + thDate(r.input.date); s.textContent = 'ลง ' + r.result.use.length + ' รายการ' + (!r.input.age ? ' · เตรียมน้ำ' : bad.length ? ' · เสี่ยง ' + bad.join(', ') : ' · ปกติ'); d.appendChild(s);
      const open = document.createElement('button'); open.type = 'button'; open.textContent = 'เปิด'; open.className = 'ghost';
      open.addEventListener('click', () => { fill(r.input); show(r.input, r.result); });
      const del = document.createElement('button'); del.type = 'button'; del.textContent = 'ลบ'; del.className = 'ghost';
      del.addEventListener('click', async () => { if (!confirm('ลบข้อมูลบ่อ ' + r.input.pond + ' วันที่ ' + thDate(r.input.date) + ' ?')) return; try { await api('DELETE', '/api/rx/records/' + r.id); await load(); } catch (e) { $('msg').textContent = e.message; } });
      row.append(d, open, del); box.appendChild(row);
    });
    const list = $('ponds'); list.textContent = '';
    Array.from(new Set(records.map((r) => r.input.pond))).forEach((p) => { const o = document.createElement('option'); o.value = p; list.appendChild(o); });
  }
  async function load() { records = (await api('GET', '/api/rx/records')).records; renderHistory(); }

  /* เลือกบ่อเดิม → เติมชื่อฟาร์ม ขนาด และอายุ (นับต่อจากวันที่บันทึกล่าสุด) ; ค่าน้ำให้กรอกใหม่ */
  form.elements.pond.addEventListener('change', () => {
    const r = records.find((x) => x.input.pond === form.elements.pond.value.trim()); if (!r) return;
    const days = Math.round((Date.parse(form.elements.date.value) - Date.parse(r.input.date)) / 86400000) || 0;
    fill({ farm: r.input.farm, area: r.input.area, age: r.input.age ? Math.max(1, r.input.age + days) : '', sal: r.input.sal });
  });
  form.addEventListener('input', () => { newReq(); showAdjust(null); });
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault(); $('msg').textContent = '';
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      const j = await api('POST', '/api/rx/records', Object.assign(Object.fromEntries(new FormData(form)), { reqId }));
      newReq(); showWallet(j.wallet); await show(j.input, j.result); await load();
    } catch (e) { $('msg').textContent = e.message; } finally { btn.disabled = false; }
  });
  $('dl').addEventListener('click', () => { if (!blob) return; const a = document.createElement('a'); a.href = $('card').src; a.download = fileName; document.body.appendChild(a); a.click(); a.remove(); });
  $('share').addEventListener('click', () => { if (blob) navigator.share({ files: [new File([blob], fileName, { type: 'image/png' })] }).catch(() => {}); });

  newReq();
  form.elements.date.value = today();
  api('GET', '/api/rx/me').then(showWallet).then(load).then(() => { $('app').hidden = false; }).catch((e) => {
    $('deniedText').textContent = e.message;
    $('denied').hidden = false;
  });
})();
