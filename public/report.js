/* รายงานผลการเลี้ยงเป็นรูป (เจ้าของสั่ง 2026-12-30) : ตารางเทียบรุ่น + พาเชียน + ต้นทุน/กำไร บอกที่มาว่าออกจากเกม AquaConnect */
(function () {
  'use strict';
  const PLAY = 'liff.line.me/2013068430-WLM3bPqD';
  const GAME = 'Aqua Farm Simulator TH2704', TAG = 'โมเดลเลี้ยงกุ้งเสมือนจริง ไทยแลนด์';
  const logoReady = new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = '/brand/aqua-farm-simulator-logo.jpg'; });
  const CN = { pl: 'ลูกกุ้ง', feed: 'อาหาร', power: 'ค่าไฟ', fuel: 'น้ำมัน', brine: 'น้ำเค็ม', mat: 'วัสดุ/สารเคมี/จุลินทรีย์', team: 'ค่าทีมจับ', other: 'ค่าอื่น ๆ' };
  const num = (v, d) => (v == null || !Number.isFinite(+v) ? '—' : (+v).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }));
  const sizeOf = (q) => (q.mean > 0 ? 1000 / q.mean : q.n > 0 && q.kg > 0 ? q.n / q.kg : null);   /* ตัว/กก. */
  function rowsOf(crops) {
    const parts = crops.map((r) => (r.partials || []).filter((q) => !q.last));
    const fin = crops.map((r) => (r.partials && r.partials.find((q) => q.last)) || { age: r.age, mean: r.mean, kg: r.kg, price: r.price, income: r.income });
    const rai = crops.map((r) => (r.kg > 0 && r.kgRai > 0 ? r.kg / r.kgRai : null));
    const R = [], head = (t) => R.push({ head: t }), row = (label, f, bold) => R.push({ label, v: crops.map((r, i) => f(r, i)), bold });
    const lot = (get) => { const c = (f) => (r, i) => { const q = get(i); return q ? f(q) : ''; };
      row('อายุกุ้ง (วัน)', c((q) => (q.age > 0 ? num(q.age) : '—'))); row('ไซส์ (ตัว/กก.)', c((q) => num(sizeOf(q)))); row('น้ำหนัก (กก.)', c((q) => num(q.kg))); row('ราคา (บาท/กก.)', c((q) => num(q.price))); row('รายรับ (บาท)', c((q) => num(q.income))); };
    head('ข้อมูลการเลี้ยง');
    row('พื้นที่บ่อ (ไร่)', (r, i) => (rai[i] ? num(rai[i], Math.abs(rai[i] - Math.round(rai[i])) < 0.05 ? 0 : 1) : '—'));
    row('ลูกกุ้งที่ปล่อย (ตัว)', (r) => num(r.stocked)); row('ความหนาแน่น (ตัว/ไร่)', (r, i) => (rai[i] ? num(r.stocked / Math.round(rai[i] * 10) * 10) : '—'));
    row('อายุตอนจับหมดบ่อ (วัน)', (r) => (r.age > 0 ? num(r.age) + (r.est ? ' (ประมาณ)' : '') : '—')); row('อัตรารอด', (r) => (r.surv == null ? '—' : num(r.surv, 1) + '%'));
    const n = Math.max(0, ...parts.map((p) => p.length));
    for (let k = 0; k < n; k++) { head('พาเชียนครั้งที่ ' + (k + 1)); lot((i) => parts[i][k]); }
    head('จับหมดบ่อ'); lot((i) => fin[i]);
    head('รวมผลผลิต');
    row('ผลผลิตรวม (กก.)', (r) => num(r.kg)); row('ผลผลิตต่อไร่ (กก.)', (r) => num(r.kgRai)); row('อาหารที่ให้ (กก.)', (r) => num(r.feed)); row('อัตราแลกเนื้อ (FCR)', (r) => num(r.fcr == null ? null : r.fcr, 2)); row('ราคาขายเฉลี่ย (บาท/กก.)', (r) => (r.kg > 0 && r.income != null ? num(r.income / r.kg, 1) : '—'));
    if (crops.some((r) => r.cost)) {
      head('ต้นทุน (บาท)'); Object.keys(CN).filter((k) => crops.some((r) => r.cost && r.cost[k] > 0)).forEach((k) => row(CN[k], (r) => (r.cost ? num(r.cost[k] || 0) : '—')));
      head('สรุปกำไร'); row('รายรับรวม (บาท)', (r) => num(r.income)); row('ต้นทุนรวม (บาท)', (r) => num(r.total)); row('ต้นทุนต่อ กก. (บาท)', (r) => (r.kg > 0 ? num(r.total / r.kg, 1) : '—')); row('กำไร / ขาดทุน (บาท)', (r) => num(r.profit), true);
    }
    return R;
  }
  function draw(crops, o, logo) {
    const first = Math.max(0, crops.length - 4), list = crops.slice(first), R = rowsOf(list), LW = 330, CW = 190, W = Math.max(860, 48 + LW + CW * list.length), rh = 34, top = 206, H = top + R.length * rh + 122;
    const c = document.createElement('canvas'), k = 1.6; c.width = Math.round(W * k); c.height = Math.round(H * k); const g = c.getContext('2d'); g.scale(k, k);
    const t = (s, x, y, size, color, bold, align) => { g.font = (bold ? '700 ' : '400 ') + size + 'px "Leelawadee UI", "Sukhumvit Set", Tahoma, system-ui, sans-serif'; g.fillStyle = color; g.textAlign = align || 'left'; g.fillText(s, x, y); };
    const box = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
    box(0, 0, W, H, '#ffffff');
    if (logo) g.drawImage(logo, 222, 225, 580, 610, 24, 10, 76, 80);   /* ตัดเฉพาะก้อนโลโก้ */
    const hx = logo ? 114 : 24; t(GAME, hx, 46, 30, '#0f172a', true); t(TAG, hx, 78, 19, '#c2410c', true); box(24, 98, W - 48, 4, '#f97316');
    t('รายงานผลการเลี้ยงกุ้ง ' + list.length + ' รุ่น', 24, 136, 26, '#0f172a', true);
    t('ข้อมูลออกจากเกม Simulator TH2704 (ข้อมูลจำลอง ไม่ใช่ฟาร์มจริง)' + (o.farm ? ' • ฟาร์ม ' + String(o.farm).slice(0, 30) : ''), 24, 162, 16, '#475569');
    const colX = (i) => W - 24 - CW * (list.length - 1 - i) - 16;
    list.forEach((r, i) => t('รุ่นที่ ' + (first + i + 1), colX(i), 194, 19, '#0f766e', true, 'right'));
    let y = top;
    R.forEach((r, n) => {
      if (r.head) { box(24, y, W - 48, rh, '#0f766e'); t(r.head, 38, y + 23, 18, '#ffffff', true); }
      else { box(24, y, W - 48, rh, r.bold ? '#fef9c3' : n % 2 ? '#f1f5f9' : '#ffffff'); t(r.label, 38, y + 23, 17, '#0f172a', r.bold); r.v.forEach((v, i) => t(v, colX(i), y + 23, 17, '#0f172a', r.bold, 'right')); }
      y += rh;
    });
    const d = new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
    t('ช่องว่าง = รุ่นนั้นไม่มีการพาเชียนครั้งนั้น • ไม่รวมเงินลงทุนอุปกรณ์' + (first ? ' • แสดง 4 รุ่นล่าสุด' : ''), 24, y + 30, 15, '#475569');
    box(24, y + 46, W - 48, 58, '#e0f2fe'); t('ออกรายงานจากเกม ' + GAME + ' เมื่อ ' + d, 38, y + 70, 17, '#0b2a4a', true); t('เล่นได้ที่ ' + PLAY, 38, y + 93, 15, '#0369a1');
    return c.toDataURL('image/png');
  }
  window.__shrimpReport = async (crops, opts) => {
    if (!crops || !crops.length) return; const src = draw(crops, opts || {}, await logoReady);
    const el = (tag, css, txt) => { const x = document.createElement(tag); if (css) x.style.cssText = css; if (txt != null) x.textContent = txt; return x; };
    const old = document.getElementById('repBox'); if (old) old.remove();
    const o = el('div', 'position:fixed;inset:0;z-index:100001;background:rgba(5,10,25,.94);display:flex;flex-direction:column;align-items:center;gap:10px;padding:12px;overflow:auto'); o.id = 'repBox';
    const bar = el('div', 'display:flex;gap:8px;flex-wrap:wrap;justify-content:center;position:sticky;top:0;z-index:1');
    const B = 'padding:11px 18px;border-radius:11px;border:0;font:700 15px system-ui,sans-serif;text-decoration:none;cursor:pointer;';
    const close = el('button', B + 'background:#27345c;color:#e8ecff', '✕ ปิด'); close.type = 'button'; close.addEventListener('click', () => o.remove());
    const img = el('img', 'max-width:min(100%,720px);border-radius:8px;background:#fff'); img.src = src; img.alt = 'รายงานผลการเลี้ยง';
    if (/\sLine\//i.test(navigator.userAgent)) {
      const a = el('a', B + 'background:#38d6e8;color:#06202a', '⏳ กำลังเตรียม…'); a.target = '_blank'; a.rel = 'noopener'; bar.appendChild(a);
      fetch('/api/game-report/image', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: src }) })
        .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
        .then((j) => { a.href = location.origin + j.url + '?openExternalBrowser=1'; a.textContent = '⬇️ บันทึก / แชร์รูป'; }).catch(() => { a.textContent = 'เตรียมรูปไม่สำเร็จ — กดค้างที่รูปเพื่อบันทึก'; });
    } else {
      const d = el('a', B + 'background:#38d6e8;color:#06202a', '⬇️ บันทึกรูป'); d.href = src; d.download = 'aquaconnect-report.png'; bar.appendChild(d);
      fetch(src).then((r) => r.blob()).then((b) => { const f = new File([b], 'aquaconnect-report.png', { type: 'image/png' }); if (!(navigator.canShare && navigator.canShare({ files: [f] }))) return;
        const s = el('button', B + 'background:#ffd166;color:#2a1c00', '📤 แชร์'); s.type = 'button'; s.addEventListener('click', () => navigator.share({ files: [f] }).catch(() => {})); bar.insertBefore(s, close); }).catch(() => {});
    }
    bar.appendChild(close); o.append(bar, img); document.body.appendChild(o);
  };
})();
