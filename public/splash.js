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
  const AD_MAX = 6;             // สปอนเซอร์สูงสุดกี่เจ้า — เวลาของแต่ละเจ้าเจ้าของตั้งเองในหลังบ้าน (วินาที) รวมกันควรไม่เกิน SPLASH_SEC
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
  let QUICK = false; try { QUICK = sessionStorage.getItem('simQuick') === '1'; if (QUICK) sessionStorage.removeItem('simQuick'); } catch (e) { /* ข้าม */ }   // ออกจากโหมดชมแล้วต้องโหลดหน้าใหม่ (เจ้าของยังไม่เคยเริ่มเกม): ข้ามหน้าโหลด
  let RESUME = false; try { RESUME = sessionStorage.getItem('simResume') === '1'; if (RESUME) sessionStorage.removeItem('simResume'); } catch (e) { /* ข้าม */ }   // กดปุ่มอัปเดตในเกม → รีโหลดแล้วเล่นต่อจากที่บันทึกทันที ไม่หยุดที่หน้าโหลด/หน้าเลือกเล่นต่อ
  RESUME = false;   // เจ้าของสั่ง 2026-12-14: กดอัปเดต/โหลดแล้วต้องผ่านหน้าโหลด + ปุ่ม "เล่นต่อ" เหมือนเดิม (การกดของผู้เล่นทำให้เต็มจอแนวนอนอัตโนมัติ) — ห้ามข้ามหน้านี้ ไม่งั้นต้องกดขยายเอง
  const SPEC = QUICK || /[?&]spectate=1/.test(location.search);   // โหมดเข้าชมฟาร์ม: ข้ามหน้าโหลด/หน้าปุ่มทั้งหมด
  const MOBILE = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);   // มือถือ/แท็บเล็ต: ต้องกดปุ่มหนึ่งครั้งถึงจะสั่งเต็มจอ/ล็อกแนวนอนได้ (กฎเบราว์เซอร์) จึงไม่ข้ามหน้าปุ่ม
  let skipOn = SPEC || RESUME, flagKnown = SPEC || RESUME, total = (short ? SHORT_SEC : SPLASH_SEC) * 1000;
  // สวิตช์ข้ามหน้าโหลด (หลังบ้านแอดมิน): เปิด = ไม่รอตัวจับเวลา ไปหน้าปุ่มเริ่มเกมทันทีที่หน้าเว็บโหลดเสร็จ ; จำค่าไว้ในเครื่อง ครั้งถัดไปมีผลทันทีไม่ต้องรอถามเซิร์ฟเวอร์
  if (SPEC || RESUME) total = 1;
  // ค่าสวิตช์ที่จำไว้ในเครื่องอาจเก่า (เจ้าของเพิ่งปิดสวิตช์ แต่เครื่องยังจำว่า "เปิด") → เคยทำให้หน้าปุ่ม "เล่นต่อ" โผล่มาพร้อมหน้าโหลด (มือถือ) ; จึงรอคำตอบจากเซิร์ฟเวอร์ก่อนเสมอ (flagKnown) ใช้ค่าที่จำไว้เฉพาะตอนถามเซิร์ฟเวอร์ไม่ได้ (2026-12-10)
  let staleSkip = false; try { staleSkip = localStorage.getItem('simSkipSplash') === '1'; } catch (e) { /* ข้าม */ }
  const giveUp = setTimeout(() => { if (!flagKnown) { flagKnown = true; if (staleSkip) { total = 1; skipOn = true; } } }, 3000);
  try { fetch('/api/sim/flags', { cache: 'no-store' }).then((r) => r.json()).then((j) => { const on = !!(j && j.skipSplash); try { localStorage.setItem('simSkipSplash', on ? '1' : '0'); } catch (e) { /* ข้าม */ } clearTimeout(giveUp); skipOn = on || SPEC || RESUME; flagKnown = true; total = (on || SPEC || RESUME) ? 1 : (short ? SHORT_SEC : SPLASH_SEC) * 1000;   /* โหมดชมฟาร์มไม่รอตัวจับเวลา แม้สวิตช์ข้ามหน้าโหลดปิดอยู่ */ }).catch(() => {}); } catch (e) { /* ข้าม */ }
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
  // โหลดเสร็จ: ไม่ปิดหน้าเปิดเกมเอง แต่ให้ผู้เล่น "กด" ก่อน — มือถือยังเป็นแนวตั้ง ป๊อปอัปของเกมจึงต้องมาแสดงทับหน้านี้
  //  • มีเกมที่บันทึกไว้ → เล่นต่อ / เริ่มใหม่ (ส่งต่อให้ปุ่มเดิมของเกม #resumeYes/#resumeNew ทำงาน — เกมจึงมีทางเดียว)
  //  • ยังไม่มีเกมที่บันทึก → ปุ่ม "เริ่มเกม"
  // เฉพาะ "เล่นต่อ" ที่สั่งเต็มจอ + ล็อกแนวนอน (ต้องมาจากการกดของผู้เล่น); "เริ่มเกม/เริ่มใหม่" ไปหน้าตั้งค่าฟาร์มแนวตั้งก่อน แล้วปุ่ม "เริ่มเกม" ของหน้านั้น (startBtn) ค่อยสั่งเต็มจอ
  function showGate() {
    if (done) return;
    try {
      const rb = $('resumeBox'), saved = !!(rb && !rb.hidden), g = $('spGate');
      if (!g) return finish();
      if (SPEC && !MOBILE) return finish();   /* คอม: ข้ามเลย ; มือถือ: แสดงปุ่ม "เข้าชมฟาร์ม" หนึ่งปุ่มให้กด เพื่อสั่งเต็มจอ/แนวนอนได้ (ต้องมีการกดของผู้ใช้) */
      let forceNew = false; try { forceNew = sessionStorage.getItem('simForceNew') === '1'; if (forceNew) sessionStorage.removeItem('simForceNew'); } catch (e) { /* ข้าม */ }
      if (forceNew) { const nb = saved && $('resumeNew'); if (nb) nb.click(); return finish(); }   /* กด "เริ่มเกมใหม่" ในเกม → ข้ามหน้าเล่นต่อ ไปหน้าตั้งค่าบ่อเริ่มต้นเลย */
      if (RESUME && saved) { const yes = $('resumeYes'); if (yes) yes.click(); return finish(); }   /* อัปเดตแล้วเล่นต่อทันที (ทั้งคอมและมือถือ) */
      if (skipOn && !MOBILE) { const yes = saved && $('resumeYes'); if (yes) yes.click(); return finish(); }   /* สวิตช์หลังบ้าน "ข้ามหน้าโหลด" เปิด = ข้ามทั้งหน้า ไม่แสดงปุ่ม : มีเกมที่บันทึก = เล่นต่อเลย (ไม่สั่งเต็มจอ เพราะไม่มีการกดของผู้เล่น) ; ไม่มี = ไปหน้าตั้งค่าฟาร์ม */
      st.textContent = 'พร้อมเข้าสู่ฟาร์ม'; tipBox.hidden = true;
      $('spGateT').textContent = saved ? '💾 มีเกมที่บันทึกไว้' : 'พร้อมแล้ว';
      $('spGateInfo').textContent = saved ? (($('resumeInfo') || {}).textContent || '') : '';
      const go = (btnId, fs) => () => {
        if (fs) { try { window.__autoFs && window.__autoFs(); } catch (e) { /* ข้าม */ } }   /* เล่นต่อ = เต็มจอแนวนอนทันที ; เริ่มเกมใหม่ = ไปหน้าตั้งค่าฟาร์ม (แนวตั้ง) ก่อน แล้วปุ่ม "เริ่มเกม" ของหน้านั้นค่อยสั่งเต็มจอ */
        const b = btnId && $(btnId); if (b) b.click();
        finish();
      };
      const r = $('spGoResume'), n = $('spGoNew'), s0 = $('spGoStart');
      r.hidden = n.hidden = !saved; s0.hidden = saved;
      r.onclick = go('resumeYes', true); n.onclick = go('resumeNew', false); s0.onclick = go(null, false);
      $('spGateN').hidden = !saved;
      if (SPEC) { r.hidden = n.hidden = true; s0.hidden = false; s0.textContent = '👀 เข้าชมฟาร์ม'; s0.onclick = () => { try { window.__autoFs && window.__autoFs(); } catch (e) { /* ข้าม */ } finish(); }; $('spGateT').textContent = 'พร้อมเข้าชมฟาร์ม'; $('spGateInfo').textContent = ''; }
      g.hidden = false; (saved ? r : s0).focus();
    } catch (e) { finish(); }   /* พังตรงไหน ต้องไม่ค้างหน้าเปิดเกม */
  }
  let loaded = document.readyState === 'complete'; if (!loaded) window.addEventListener('load', () => { loaded = true; });
  // รายการโมดูลของแบบจำลอง (ชื่อ/จำนวนตรงกับ Bio.MODULES ที่เกมใช้จริง) — ทยอยขึ้นเครื่องหมายถูกตามความคืบหน้า ให้ผู้เล่นเห็นว่าเกมจำลองละเอียดแค่ไหน
  // (ขั้นตอนนี้เป็นการแสดงผลตามเวลาของหน้าเปิดเกม ไม่ใช่การทดสอบจริงทีละโมดูล)
  const MOD_LABEL = { core: 'แกนกลางคุณภาพน้ำ (DO · แอมโมเนีย · ไนไตรท์)', phyto: 'แพลงก์ตอนพืช 4 กลุ่ม', zoo: 'แพลงก์ตอนสัตว์', floc: 'แบคทีเรียฟล็อก', nitrify: 'ไนตริไฟเออร์ AOB/NOB', vibrio: 'วิบริโอ/เชื้อก่อโรค', benthos: 'สัตว์หน้าดิน', sediment: 'ตะกอนก้นบ่อ + ดีไนตริฟิเคชัน', additives: 'วัสดุจากถังผสม', chemicals: 'สารเคมีฆ่าเชื้อ/คุมแพลงก์ตอน', optics: 'ความขุ่น สีน้ำ แสงใต้น้ำ' };
  let modIds = Object.keys(MOD_LABEL); try { if (window.Bio && Bio.MODULES) { const k = (Array.isArray(Bio.MODULES) ? Bio.MODULES.map((m) => m.id || m.key) : Object.keys(Bio.MODULES)).filter((x) => MOD_LABEL[x]); if (k.length) modIds = k; } } catch (e) { /* ใช้รายการสำรอง */ }
  const modBox = $('spMods'), modEls = [];
  if (modBox) modIds.forEach((id) => { const d = document.createElement('div'); d.className = 'sp-mod'; const c = document.createElement('i'); c.textContent = '○'; const t = document.createElement('span'); t.textContent = MOD_LABEL[id]; d.appendChild(c); d.appendChild(t); modBox.appendChild(d); modEls.push(d); });
  let modDone = 0;
  function updateMods(p) {   /* p = ความคืบหน้า 0..1 ; โมดูลที่ i เสร็จเมื่อ p ผ่านจุดของมัน (เริ่มที่ 6% ถึง 92%) */
    const n = modEls.length; for (let i = modDone; i < n; i++) { if (p >= 0.06 + 0.86 * ((i + 1) / n)) { modEls[i].classList.add('ok'); modEls[i].firstChild.textContent = '✓'; modDone = i + 1; } else { modEls[i].classList.add('now'); break; } }
  }
  // แสดงรายการตรวจโมดูลทีละข้อบนบรรทัดแถบ % (แทนรายการยาวทั้งหมด — จอมือถือเล็กเนื้อหาล้น ชื่อใต้โลโก้สปอนเซอร์ถูกตัด) — เจ้าของสั่ง 2026-12-10
  function modLine() { const n = modEls.length; if (!n || !st) return; const i = Math.min(modDone, n - 1), fin = modDone >= n; st.textContent = (fin ? n : modDone + 1) + '/' + n + '  ' + (fin ? '✓ ' : '') + MOD_LABEL[modIds[i]]; }
  function frame(now) {
    if (done) return; const f = Math.min(1, (now - t0) / total), r = progress(f);
    bar.style.width = (r.p * 100).toFixed(1) + '%'; pct.textContent = Math.floor(r.p * 100) + '%'; st.textContent = r.text; updateMods(r.p); modLine();
    if (f >= 1 && loaded && flagKnown) { updateMods(1); bar.style.width = '100%'; pct.textContent = '100%'; return setTimeout(showGate, 350); }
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
  // เล่นทีละเจ้า "ตามเวลาที่เจ้าของกำหนดของแต่ละเจ้า" (sec วินาที) เลื่อนซ้าย→ขวา เล่นครบแล้วช่องหายไป (ไม่วนซ้ำ) — มีเจ้าเดียวก็โชว์ตามเวลาแล้วหายไป
  // ไม่โชว์ข้อความ "สปอนเซอร์" (เจ้าของสั่งซ่อน) — โชว์โลโก้อย่างเดียว
  let adTimer = 0;
  function setSponsors(list) {
    const box = $('spAd'); if (!box) return; clearTimeout(adTimer); box.textContent = '';
    const ads = (Array.isArray(list) ? list : []).filter((a) => a && okSrc(a.img)).slice(0, AD_MAX); if (!ads.length) { box.hidden = true; return; }
    const stage = document.createElement('div'); stage.className = 'sp-ad-stage'; box.appendChild(stage);
    const slides = ads.map((a) => {
      const img = document.createElement('img'); img.src = a.img; img.alt = a.label || 'โลโก้'; img.referrerPolicy = 'no-referrer';
      const node = document.createElement('div'); node.appendChild(img);
      // ใต้โลโก้: ชื่อบริษัท + (ถ้ามีลิงก์) ไอคอนลิงก์เล็กๆ กดแล้วเปิดเว็บของเจ้านั้นในแท็บใหม่
      const cap = document.createElement('div'); cap.className = 'sp-cap';
      if (a.label) { const nm = document.createElement('span'); nm.textContent = a.label; cap.appendChild(nm); }
      if (String(a.link || '').startsWith('https://')) { const lk = document.createElement('a'); lk.href = a.link; lk.target = '_blank'; lk.rel = 'noopener sponsored'; lk.textContent = '🔗'; lk.title = 'เปิดเว็บไซต์'; lk.setAttribute('aria-label', 'เปิดเว็บไซต์ ' + (a.label || '')); cap.appendChild(lk); }
      if (cap.childNodes.length) node.appendChild(cap);
      node.className = 'sp-slide'; stage.appendChild(node); return node;
    });
    const secOf = (a) => { const n = Number(a.sec); return Number.isFinite(n) && n >= 1 && n <= 30 ? n : 6; };
    box.hidden = false; box.classList.remove('end');
    const play = (i) => {
      if (done) return; slides[i].classList.add('on');
      adTimer = setTimeout(() => {
        if (done) return; slides[i].classList.remove('on'); slides[i].classList.add('gone');
        if (i + 1 < slides.length) play(i + 1); else adTimer = setTimeout(() => { box.hidden = true; }, 900);
      }, secOf(ads[i]) * 1000);
    };
    setTimeout(() => play(0), 60);   /* เว้นเฟรมแรกไว้ให้เห็นโลโก้เลื่อนเข้า */
  }
  // ดึงรายชื่อสปอนเซอร์ที่ "เปิด" จากหลังบ้าน (ล้มเหลว/ไม่มี = ไม่โชว์ช่อง ไม่กระทบการเข้าเกม)
  fetch('/api/game/sponsors', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && Array.isArray(d.sponsors) && d.sponsors.length) setSponsors(d.sponsors); }).catch(() => { /* ข้าม */ });
  window.SimSplash = { setSponsors, setAd(ad) { setSponsors(ad ? [ad] : []); } };
})();
