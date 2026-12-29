/* ปุ่ม "เล่นต่อในเบราว์เซอร์" (เจ้าของสั่ง 2026-12-29) — แสดงเฉพาะในแอป LINE และเมื่อหลังบ้านเปิดให้
 * ลำดับ: บันทึกฟาร์ม → ส่งขึ้นบัญชีให้สำเร็จ → ขอลิงก์ใช้ครั้งเดียว → เปิดนอก LINE → หยุดบันทึกในหน้านี้ กันสองหน้าทับกัน */
(function () {
  'use strict';
  if (!/\sLine\//i.test(navigator.userAgent) || window.__mission) return;
  const BTN = '🌐 เล่นต่อในเบราว์เซอร์ (หลุดน้อยกว่า)';
  const call = async (url, method) => { const r = await fetch(url, { method: method || 'GET', credentials: 'same-origin', cache: 'no-store' }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'ทำรายการไม่สำเร็จ'); return j; };
  const make = (tag, css, text) => { const e = document.createElement(tag); e.style.cssText = css; if (text) e.textContent = text; return e; };
  const BIG = 'display:block;width:100%;box-sizing:border-box;margin-top:12px;padding:14px;border-radius:12px;border:0;font:700 16px system-ui,sans-serif;text-align:center;text-decoration:none;cursor:pointer;';

  async function open() {
    if (document.getElementById('openOutBox') || window.__spectate) return;
    const o = make('div', 'position:fixed;inset:0;z-index:100000;background:rgba(5,10,25,.9);display:flex;align-items:center;justify-content:center;padding:18px');
    o.id = 'openOutBox';
    const box = make('div', 'background:#131a30;color:#e8ecff;border:1px solid #27345c;border-radius:16px;padding:20px;max-width:340px;width:100%;text-align:center;font-family:system-ui,sans-serif');
    const msg = make('div', 'font-size:15px', '⏳ กำลังบันทึกฟาร์มขึ้นบัญชี…');
    const stop = make('button', BIG + 'background:#27345c;color:#e8ecff', 'ยกเลิก');
    stop.type = 'button'; stop.addEventListener('click', () => o.remove());
    box.append(msg, stop); o.appendChild(box); document.body.appendChild(o);
    try {
      if (window.__saveNow) window.__saveNow();
      if (!window.__cloudFlush || !await window.__cloudFlush()) throw new Error('ส่งฟาร์มขึ้นบัญชีไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่ (ฟาร์มในเครื่องยังอยู่)');
      const j = await call('/api/openout/link', 'POST');
      if (!o.isConnected) return;
      const href = location.origin + j.url + '?openExternalBrowser=1';
      const a = make('a', BIG + 'background:#22d3ee;color:#06121c', '▶ เปิดในเบราว์เซอร์');
      a.href = href; a.target = '_blank'; a.rel = 'noopener';
      msg.textContent = '✅ บันทึกแล้ว กดปุ่มด้านล่างภายใน 2 นาที';
      box.insertBefore(a, stop);
      a.addEventListener('click', (ev) => {
        window.__noSave = true;   /* จากนี้หน้าใน LINE ห้ามบันทึกทับ */
        try { if (window.liff && window.liff.isInClient && window.liff.isInClient()) { ev.preventDefault(); window.liff.openWindow({ url: href, external: true }); } } catch (e) { /* ใช้ลิงก์ปกติ */ }
        setTimeout(() => {
          msg.textContent = 'ย้ายไปเล่นในเบราว์เซอร์แล้ว ปิดหน้านี้ได้เลย';
          a.remove(); stop.textContent = 'กลับมาเล่นต่อใน LINE';
          stop.onclick = () => location.reload();
          const x = make('button', BIG + 'background:#22d3ee;color:#06121c', '✕ ปิดหน้านี้'); x.type = 'button';
          x.addEventListener('click', () => { try { window.liff.closeWindow(); } catch (e) { /* ปิดเองจากปุ่มของ LINE */ } });
          box.insertBefore(x, stop);
        }, 300);
      });
    } catch (e) { msg.textContent = '⚠️ ' + e.message; stop.textContent = 'ปิด'; }
  }

  function add(parent, id) {
    if (!parent || document.getElementById(id)) return;
    const b = make('button', BIG + 'background:#1b2442;color:#22d3ee;border:1px solid #22d3ee', BTN);
    b.type = 'button'; b.id = id; b.addEventListener('click', open); parent.appendChild(b);
  }
  let done = false;
  function check() {
    if (done) return;
    call('/api/openout/me').then((j) => {
      if (!j.ok) return; done = true;
      add(document.querySelector('#resumeBox .card'), 'openOutResume');   /* หน้าแรกก่อนโหลดฉาก 3 มิติ */
      add(document.getElementById('gfxAcct'), 'openOutAcct');
    }).catch(() => {});
  }
  check();
  window.addEventListener('sim-player', check);
})();
