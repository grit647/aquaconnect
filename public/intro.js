/* วิดีโอแบรนด์ก่อนหน้าโหลดเกม (เจ้าของสั่ง 2026-12-24) ; เกมโหลดต่ออยู่ข้างหลัง ไม่เสียเวลาเพิ่ม
   เปลี่ยนวิดีโอ = ทับไฟล์ /brand/intro.mp4 แล้วเพิ่ม ?v= ด้านล่าง ; โหมดเยี่ยมฟาร์ม/กดอัปเดตกลางเกม ไม่เล่น */
(function () {
  'use strict';
  try { if (sessionStorage.getItem('simQuick') === '1' || sessionStorage.getItem('simResume') === '1' || /[?&]spectate=1/.test(location.search)) return; } catch (e) { /* ข้าม */ }
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:100000;background:#e6e6e8;display:flex;align-items:center;justify-content:center;transition:opacity .5s';
  const v = document.createElement('video');
  v.src = '/brand/intro.mp4?v=1'; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.preload = 'auto';
  v.style.cssText = 'width:100%;height:100%;object-fit:contain';
  const snd = document.createElement('button'); snd.type = 'button'; snd.textContent = '🔊 แตะเพื่อเปิดเสียง'; snd.hidden = true;
  snd.style.cssText = 'position:absolute;bottom:5%;left:50%;transform:translateX(-50%);padding:9px 18px;border-radius:999px;border:1px solid #fff8;background:#000a;color:#fff;font:700 14px sans-serif;white-space:nowrap;cursor:pointer';
  box.append(v, snd); document.body.appendChild(box);
  let done = false, guard = 0;
  const end = () => { if (done) return; done = true; clearTimeout(guard); box.style.opacity = '0'; box.style.pointerEvents = 'none'; setTimeout(() => { v.pause(); box.remove(); }, 550); };
  v.addEventListener('ended', end); v.addEventListener('error', end);
  guard = setTimeout(end, 12000);   /* เน็ตช้า/เล่นไม่ได้ ต้องไม่ค้าง */
  let muted = false; try { muted = !!(JSON.parse(localStorage.getItem('simMusic') || 'null') || {}).muted; } catch (e) { /* ข้าม */ }
  const quiet = () => { v.muted = true; const p = v.play(); if (p && p.catch) p.catch(end); };
  if (muted) quiet();   /* ผู้เล่นปิดเสียงเกมไว้ = เล่นแบบเงียบ */
  else { const p = v.play(); if (p && p.catch) p.catch(() => { snd.hidden = false; quiet(); }); }   /* เบราว์เซอร์ห้ามเสียงอัตโนมัติ = เล่นเงียบ มีปุ่มเปิดเสียง */
  box.addEventListener('click', () => { if (!snd.hidden) { snd.hidden = true; v.muted = false; v.currentTime = 0; v.play().catch(end); clearTimeout(guard); guard = setTimeout(end, 12000); } });
})();
