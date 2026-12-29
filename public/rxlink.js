/* ปุ่ม "วิเคราะห์การจัดการบ่อเลี้ยงจริง" ในการ์ดบ่อเลี้ยง (เจ้าของสั่ง 2026-12-29) — แอดมิน หรือผู้เล่นเมื่อหลังบ้านเปิดสวิตช์
 * เปิด /rx ซ้อนบนเกม (iframe) เกมที่เล่นค้างอยู่ไม่หาย ; ซ้อนนอก #stage จึงตั้งตรงบนมือถือแนวตั้ง */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  let allowed = false;
  function open() {
    if (document.getElementById('rxOver')) return;
    const o = document.createElement('div'); o.id = 'rxOver';
    o.style.cssText = 'position:fixed;inset:0;z-index:100000;background:#0b0f1e;display:flex;flex-direction:column';
    const x = document.createElement('button'); x.type = 'button'; x.textContent = '✕ กลับเข้าเกม';
    x.style.cssText = 'flex:none;padding:12px;border:0;border-bottom:1px solid #27345c;background:#131a30;color:#22d3ee;font:700 16px system-ui,sans-serif;cursor:pointer';
    x.addEventListener('click', () => o.remove());
    const f = document.createElement('iframe'); f.src = '/rx' + (/\sLine\//i.test(navigator.userAgent) ? '?line=1' : ''); f.allow = 'web-share'; f.title = 'วิเคราะห์การจัดการบ่อเลี้ยงจริง';
    f.style.cssText = 'flex:1;width:100%;border:0';
    o.append(x, f); document.body.appendChild(o);
  }
  function build() {
    const ng = document.getElementById('newGameBtn');
    if (!allowed || !ng || document.getElementById('rxBtn')) return;
    const card = ng.parentNode;
    const set = (el, a) => Object.keys(a).forEach((k) => el.setAttribute(k, a[k]));
    /* ยุบสองปุ่มเดิมให้เตี้ยลง เพื่อให้มีที่สำหรับปุ่มที่สาม */
    card.querySelectorAll('rect.nb').forEach((r) => set(r, { y: 164, height: 34 }));
    card.querySelectorAll('text.nbt').forEach((t, i) => set(t, { y: i % 2 ? 193 : 178 }));
    const g = document.createElementNS(NS, 'g'); g.id = 'rxBtn';
    const r = document.createElementNS(NS, 'rect'); set(r, { class: 'nb', x: 449, y: 201, width: 132, height: 28, rx: 9 }); g.appendChild(r);
    [['📋 วิเคราะห์การจัดการ', 213], ['บ่อเลี้ยงจริง', 225]].forEach(([s, y]) => {
      const t = document.createElementNS(NS, 'text'); set(t, { class: 'nbt', x: 515, y, 'text-anchor': 'middle', style: 'font-size:10.5px' }); t.textContent = s; g.appendChild(t);
    });
    g.addEventListener('click', (ev) => { ev.stopPropagation(); open(); });   /* ไม่ให้การ์ดเปิดฟาร์ม 3 มิติ */
    card.appendChild(g);
  }
  /* ถามเซิร์ฟเวอร์ว่าใช้ได้ไหม: ตอนเปิดเกม และอีกครั้งเมื่อรู้ตัวผู้เล่น */
  function check() { fetch('/api/rx/me', { credentials: 'same-origin', cache: 'no-store' }).then((r) => { if (r.ok) { allowed = true; build(); } }).catch(() => {}); }
  check();
  window.addEventListener('sim-player', () => { if (!allowed) check(); });
})();
