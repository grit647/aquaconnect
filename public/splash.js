// หน้าเปิดเกม (splash / loading) ของ Aqua Farm Simulator — เจ้าของสั่ง 2026-12-08
// โลโก้ + แถบโหลดแบบเกมใหญ่ (ขั้นตอน: โหลดเกม → เตรียมบ่อ → อุปกรณ์ → กราฟิก → พร้อม) + ทิปสั้นๆ + ที่เว้นไว้สำหรับโฆษณา (สปอนเซอร์)
// แถบโหลดเป็น "ภาพลักษณ์" ตามเวลา (เกมไม่ได้โหลดนานขนาดนั้นจริง) แต่ไม่ปิดก่อนที่หน้าเว็บโหลดไฟล์จริงเสร็จ
// ปรับค่าได้ที่ตัวแปรด้านล่าง (ไม่ต้องแก้ส่วนอื่น):
(function () {
  'use strict';
  const SPLASH_SEC = 40;        // โชว์กี่วินาที (เจ้าของสั่งให้ช้าลง เพื่อโชว์โลโก้สปอนเซอร์ 3-4 เจ้า เจ้าละ ~10 วินาที)
  const SKIP_AFTER = 0;         // ปุ่ม "ข้าม" โผล่หลังกี่วินาที (0 = ไม่มีปุ่มข้าม — ปิดไว้เพื่อให้สปอนเซอร์ถูกเห็นเต็มเวลา)
  const REPEAT_WITHIN_MIN = 0;  // ถ้าเพิ่งผ่านหน้านี้ไม่ถึงกี่นาที (เช่นรีเฟรชหน้า) → ใช้แบบสั้น
  const SHORT_SEC = 3;          //   ...แบบสั้นกี่วินาที
  const AD_MAX = 6;             // สปอนเซอร์สูงสุดกี่เจ้า — เวลาแบ่งเท่ากันทุกเจ้า = SPLASH_SEC ÷ จำนวนเจ้า (6 เจ้า ≈ 6.7 วินาที/เจ้า)
  const STAGES = [              // ขั้นตอน (น้ำหนักรวม = 1) — ข้อความที่ผู้เล่นเห็น
    { t: 'กำลังโหลดเกม…', w: 0.14 }, { t: 'เตรียมบ่อเลี้ยงและแหล่งน้ำ…', w: 0.22 }, { t: 'โหลดอุปกรณ์ในฟาร์ม…', w: 0.2 },
    { t: 'โหลดกราฟิก 3 มิติ…', w: 0.28 }, { t: 'ตรวจสอบระบบจำลอง…', w: 0.12 }, { t: 'พร้อมเข้าสู่ฟาร์ม', w: 0.04 }
  ];
  const TIPS = [   // ทิปในเกม — ทุกข้อตรงกับสิ่งที่แบบจำลองทำจริง
    'ออกซิเจน (DO) และ pH ต่ำสุดช่วงใกล้เช้า — ตรวจค่าตอนเช้ามืดเสมอ',
    'กุ้งลอกคราบต้องใช้แคลเซียมและแมกนีเซียม — เช็ค Ca/Mg ก่อนกุ้งลอกคราบพร้อมกัน',
    'เครื่องตีน้ำเติมออกซิเจนและไล่ CO₂ ออกจากน้ำ ทำให้ pH ขึ้นเล็กน้อย',
    'แพลงก์ตอนพืชช่วยดูดแอมโมเนีย — ถ้าโรติเฟอร์ขึ้นมากเกินไป แพลงก์ตอนพืชอาจหมด'
  ];
  const el = document.getElementById('splash'); if (!el) return;
  const $ = (id) => document.getElementById(id);
  let last = 0; try { last = Number(localStorage.getItem('simSplashAt')) || 0; } catch (e) { /* ข้าม */ }
  const short = last && Date.now() - last < REPEAT_WITHIN_MIN * 60000;
  const total = (short ? SHORT_SEC : SPLASH_SEC) * 1000;
  try { localStorage.setItem('simSplashAt', String(Date.now())); } catch (e) { /* ข้าม */ }
  const t0 = performance.now(); let done = false, tipI = 0;
  const bar = $('spBar'), pct = $('spPct'), st = $('spStage'), tip = $('spTip'), skip = $('spSkip'), tipBox = $('spTipBox');
  if (short) { tipBox.hidden = true; }
  const ease = (x) => x * x * (3 - 2 * x);   // ช้าเข้า-ออกเล็กน้อย ดูเป็นธรรมชาติ
  function progress(f) {   // f = 0..1 ของเวลา → (เปอร์เซ็นต์, ข้อความขั้นตอน)
    let acc = 0, p = 0, text = STAGES[STAGES.length - 1].t;
    for (let i = 0; i < STAGES.length; i++) { const s = STAGES[i]; if (f < acc + s.w) { const u = (f - acc) / s.w; p = acc + s.w * ease(u); text = s.t; break; } acc += s.w; p = 1; }
    return { p: Math.min(1, p), text };
  }
  function finish() {
    if (done) return; done = true; el.classList.add('out'); document.documentElement.classList.remove('splash-on');
    setTimeout(() => { el.remove(); }, 650); window.dispatchEvent(new Event('splash-done'));
  }
  let loaded = document.readyState === 'complete'; if (!loaded) window.addEventListener('load', () => { loaded = true; });
  function frame(now) {
    if (done) return; const f = Math.min(1, (now - t0) / total), r = progress(f);
    bar.style.width = (r.p * 100).toFixed(1) + '%'; pct.textContent = Math.floor(r.p * 100) + '%'; st.textContent = r.text;
    if (f >= 1 && loaded) { bar.style.width = '100%'; pct.textContent = '100%'; return setTimeout(finish, 350); }
    if (f >= 1) st.textContent = 'กำลังโหลดไฟล์ให้ครบ…';   /* หน้าเว็บยังโหลดไฟล์จริงไม่เสร็จ รอก่อน (ไม่ปิดหน้าเปิดเกมเร็วเกินจริง) */
    requestAnimationFrame(frame);
  }
  document.documentElement.classList.add('splash-on'); requestAnimationFrame(frame);
  // ทิปหมุนทุก 6 วินาที
  if (!short) { tip.textContent = TIPS[0]; setInterval(() => { if (done) return; tipI = (tipI + 1) % TIPS.length; tip.classList.add('fade'); setTimeout(() => { tip.textContent = TIPS[tipI]; tip.classList.remove('fade'); }, 300); }, 6000); }
  // ปุ่มข้าม
  if (SKIP_AFTER > 0 && !short) setTimeout(() => { if (!done) skip.hidden = false; }, SKIP_AFTER * 1000); skip.addEventListener('click', finish);
  // สปอนเซอร์: โชว์ "โลโก้อย่างเดียว" (บริษัทกุ้ง/อาหาร/เวชภัณฑ์) สลับทีละเจ้าตามเวลา — ไม่มีสปอนเซอร์ = ซ่อนทั้งช่อง
  // ใช้: window.SimSplash.setSponsors([{ img: 'https://…/logo.png', link: 'https://…', label: 'ชื่อบริษัท' }, …]) — เรียกก่อนหน้าเปิดเกมจบ (ภาพต้อง https หรือพาธในเว็บเอง เช่น /brand/x.png)
  const okSrc = (u) => String(u || '').startsWith('https://') || /^\/[^/]/.test(String(u || ''));
  let adTimer = 0; const SHORT_ADS_TOTAL = () => (total / 1000);
  function setSponsors(list) {
    const box = $('spAd'); if (!box) return; clearInterval(adTimer); box.textContent = '';
    const ads = (Array.isArray(list) ? list : []).filter((a) => a && okSrc(a.img)).slice(0, AD_MAX); if (!ads.length) { box.hidden = true; return; }
    const lab = document.createElement('div'); lab.className = 'sp-ad-l'; lab.textContent = 'สปอนเซอร์'; box.appendChild(lab);
    const stage = document.createElement('div'); stage.className = 'sp-ad-stage'; box.appendChild(stage);
    const slides = ads.map((a) => {
      const img = document.createElement('img'); img.src = a.img; img.alt = a.label || 'สปอนเซอร์'; img.referrerPolicy = 'no-referrer';
      let node = document.createElement('div'); node.appendChild(img); if (String(a.link || '').startsWith('https://')) { node = document.createElement('a'); node.href = a.link; node.target = '_blank'; node.rel = 'noopener sponsored'; node.appendChild(img); }
      node.className = 'sp-slide'; stage.appendChild(node); return node;
    });
    // เลื่อนจากซ้ายไปขวา: เจ้าเก่าเลื่อนออกทางขวา เจ้าใหม่เลื่อนเข้ามาจากทางซ้าย
    let k = 0; slides[0].classList.add('on'); box.hidden = false;
    if (slides.length > 1) adTimer = setInterval(() => {
      if (done) return clearInterval(adTimer);
      const old = slides[k]; k = (k + 1) % slides.length; old.classList.remove('on'); old.classList.add('gone'); slides[k].classList.add('on');
      setTimeout(() => { old.classList.add('reset'); old.classList.remove('gone'); void old.offsetWidth; old.classList.remove('reset'); }, 900);   /* กลับไปรออยู่ทางซ้ายแบบไม่มีแอนิเมชัน */
    }, Math.max(3000, (SHORT_ADS_TOTAL() / slides.length) * 1000));
  }
  // ดึงรายชื่อสปอนเซอร์ที่ "เปิด" จากหลังบ้าน (ล้มเหลว/ไม่มี = ไม่โชว์ช่อง ไม่กระทบการเข้าเกม)
  fetch('/api/game/sponsors', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && Array.isArray(d.sponsors) && d.sponsors.length) setSponsors(d.sponsors); }).catch(() => { /* ข้าม */ });
  window.SimSplash = { setSponsors, setAd(ad) { setSponsors(ad ? [ad] : []); } };
})();
