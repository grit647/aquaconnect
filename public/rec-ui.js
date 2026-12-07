// ปุ่ม/หน้าต่างอัดคลิป (ใช้ตัวอัดใน rec.js)
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const btn = $('recBtn'), box = $('recBox');
  if (!btn || !box || !window.Rec) return;
  const R = window.Rec;
  const isMobile = !R.canDisplay();
  const msg = t => { $('recMsg').textContent = t || ''; };

  function pond3dOpen() { const p = $('pond3d'); return !!(p && !p.hidden); }
  function setBtn(sec, warn) {
    if (sec == null) { btn.classList.remove('rec'); $('recIco').textContent = '🎥'; btn.title = 'สตีม VDO — อัดคลิปวิดีโอเกม (ไม่เกิน 5 นาที)'; return; }
    btn.classList.add('rec'); $('recIco').textContent = R.fmt(sec); btn.title = 'กำลังอัด ' + R.fmt(sec) + (warn ? ' (ใกล้ครบ 5 นาที)' : '') + ' — กดเพื่อหยุด';
  }
  function toastMsg(t) { const x = $('toast'); if (!x) return; x.textContent = t; x.hidden = false; clearTimeout(toastMsg.t); toastMsg.t = setTimeout(() => { x.hidden = true; }, 4200); }

  function refresh() {
    $('recA').disabled = !R.canRecord() || !pond3dOpen();
    $('recB').disabled = !R.canRecord() || !R.canDisplay();
    const tip = $('recTip');
    const lines = [];
    if (!R.canRecord()) lines.push('เบราว์เซอร์นี้ไม่รองรับการอัดวิดีโอ — ลองใช้ Chrome รุ่นใหม่');
    if (!pond3dOpen()) lines.push('แบบ "ภาพบ่อ 3 มิติ" ใช้ได้ตอนเปิดมุมมอง 3 มิติของบ่ออยู่');
    if (isMobile) {
      lines.push('มือถือไม่อนุญาตให้เว็บอัดทั้งหน้าจอเอง — ใช้ปุ่มอัดหน้าจอของเครื่อง: iPhone ปัดลงจากมุมขวาบนแล้วกดปุ่มอัด (⏺) · Android ปัดลงจากขอบบนแล้วกด "บันทึกหน้าจอ" (Screen recorder)');
    } else {
      lines.push('แบบทั้งหน้าจอ: เบราว์เซอร์จะถามให้เลือกสิ่งที่จะแชร์ — ถ้าเปิดเกมในแท็บเบราว์เซอร์ ให้เลือกแท็บ "Tab" (ภาพสะอาด และอัดเสียงเกมได้)');
      let app = false;
      try { app = (window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: window-controls-overlay)').matches) || navigator.standalone === true; } catch (e) { /* ข้าม */ }
      if (app) lines.push('ตอนนี้คุณเปิดเกมแบบแอป (ไม่มีแท็บเบราว์เซอร์) → ในหน้าต่างที่เด้งขึ้น ให้กดแท็บ "Window" (หน้าต่าง) แล้วเลือกหน้าต่าง "AquaConnect" แล้วกดแชร์ · แบบนี้จะไม่มีเสียงเกมในคลิป');
    }
    tip.hidden = !lines.length; tip.innerHTML = lines.map(s => '• ' + s).join('<br>');
  }

  function onEnd(r) {
    setBtn(null); window.removeEventListener('beforeunload', warnUnload);
    if (!r.ok) { toastMsg('อัดไม่สำเร็จ (ไม่มีข้อมูลภาพ)'); return; }
    let t = 'บันทึกคลิป ' + R.fmt(r.secs) + ' (' + r.mb.toFixed(1) + ' MB) แล้ว — ดูในโฟลเดอร์ดาวน์โหลด';
    if (r.why === 'limit') t = 'ครบ 5 นาทีแล้ว หยุดอัดอัตโนมัติ · ' + t;
    if (r.ext === 'webm') t += ' · ไฟล์เป็น WebM: ถ้า CapCut เปิดไม่ได้ ให้แปลงเป็น MP4 ก่อน (เว็บแปลงไฟล์ฟรี เช่น cloudconvert.com)';
    toastMsg(t);
  }
  function warnUnload(e) { e.preventDefault(); e.returnValue = ''; }
  R.onEnd = onEnd;
  R.onTick = (s, warn) => { setBtn(s, warn); if (s === 270) toastMsg('เหลืออีก 30 วินาที จะหยุดอัดอัตโนมัติ (ครบ 5 นาที)'); if (R.active && R.active.mode === 'A' && !pond3dOpen()) R.stop('closed'); };

  function started() { box.hidden = true; window.addEventListener('beforeunload', warnUnload); setBtn(0); }
  btn.addEventListener('click', () => { if (R.active) { R.stop('user'); return; } refresh(); msg(''); box.hidden = false; });
  $('recClose').addEventListener('click', () => { box.hidden = true; });
  $('recA').addEventListener('click', () => {
    try { started(); R.startPond($('pond3dCanvas')); } catch (e) { box.hidden = false; setBtn(null); window.removeEventListener('beforeunload', warnUnload); msg(e.message || String(e)); }
  });
  $('recB').addEventListener('click', async () => {
    try { await R.startScreen(); started(); } catch (e) { msg(e && e.name === 'NotAllowedError' ? 'ยกเลิกการแชร์จอ' : (e.message || String(e))); }
  });
})();
