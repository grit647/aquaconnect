/* ปุ่มแนะนำการเล่น 🧭 (เจ้าของสั่ง 2026-12-24) สำหรับคนไม่เคยเล่นเกม/ไม่เคยเลี้ยงกุ้ง
   บอกขั้นตอนหลัก + สถานะย่อย + สิ่งที่ควรทำต่อ ; "พาไปกด" = กระพริบทีละปุ่ม ; ค่าน้ำอันตรายแทรกก่อน
   เห็นเฉพาะแอดมิน + werty647 จนกว่าเปิดสวิตช์ coach ในหลังบ้าน ; สถานะอ่านจาก window.__coachCtx() (sim.js) */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const STAGES = ['เอาน้ำเข้าบ่อ', 'เตรียมน้ำ', 'ปล่อยลูกกุ้ง', 'เลี้ยงกุ้ง', 'จับขาย', 'เตรียมรอบใหม่'];
  /* ห่วงโซ่ปุ่ม: เรียงจากปุ่มลึกสุดไปตื้นสุด กระพริบตัวแรกที่เห็นอยู่บนจอ */
  const byText = (t) => () => Array.from(document.querySelectorAll('button')).find((b) => (window.__thText ? window.__thText(b) : b.textContent).indexOf(t) >= 0 && !b.closest('#coachCard'));
  const cat = (name) => () => { const c = Array.from(document.querySelectorAll('#catGrid .cat-item')).find((x) => ((window.__thText ? window.__thText(x.querySelector('b')) : (x.querySelector('b') || {}).textContent) || '').indexOf(name) === 0); return c && (Array.from(c.querySelectorAll('button')).find((x) => (window.__thText ? window.__thText(x) : x.textContent).indexOf('วาง') >= 0) || c); };
  const POND = '.flow .node[data-pond="culture"]';
  const CARE = '.ltab[data-lt="care"]:not(.on)', WATER = '.ltab[data-lt="water"]:not(.on)';   /* เมนูจัดการแยก 2 แถบ: ชี้แถบที่ถูกก่อน */
  const menu = (act) => ['[data-act="' + act + '"]', CARE, '#edgeL', POND];
  const equip = (name) => [cat(name), '#catBtn', POND];
  const pump = (k) => ['#pumpGo', '.flow .gear-btn[data-pump="' + k + '"]', '.pump-btn[data-pump="' + k + '"]', WATER, '#edgeL'];
  const run = ['.speed .sp[data-sp="60"]'];
  /* คำแนะนำเมื่อค่าผิดปกติ (คีย์เดียวกับที่เกมใช้เตือน) */
  /* เมนู "จัดการ" ไม่มีปุ่มปูน/จุลินทรีย์/เครื่องตีน้ำแล้ว → ชี้ที่ถังและเครื่องในบ่อ */
  const aerFix = ['#eqToggle'].concat(equip('เครื่องตีน้ำ'));
  const tankFix = ['#tkValve', '#tkAdd', POND];
  const FIX = {
    do: ['ออกซิเจนต่ำ', 'เปิดหรือเพิ่มเครื่องตีน้ำ และงดอาหารชั่วคราว', aerFix],
    tan: ['แอมโมเนียสูง', 'ลดอาหาร 1–2 มื้อ และถ่ายน้ำบางส่วน', pump('culture')],
    no2: ['ไนไตรท์สูง', 'ถ่ายน้ำบางส่วน ตีน้ำเพิ่ม ลดอาหาร', pump('culture')],
    ph: ['pH ผิดช่วง', 'ตีน้ำเพิ่ม แล้วปรับด้วยปูนในถังผสม (วงเหลือง)', tankFix, 'tank'],
    alk: ['อัลคาไลน์ต่ำ', 'ใส่เบกกิ้งโซดา ปูนมาร์ล หรือโดโลไมท์ ในถังผสม (วงเหลือง)', tankFix, 'tank'],
    secchi: ['น้ำใสเกินไป', 'ทำสีน้ำ: ใส่ปุ๋ยเร่งแพลงก์ตอน หรือเติมสีน้ำเทียม', menu('testwater')],
    temp: ['อุณหภูมิน้ำผิดปกติ', 'เปิดเครื่องตีน้ำ และลดอาหาร', aerFix],
    tox: ['สารเคมีตกค้าง', 'หยุดใส่สารเคมี ตีน้ำ หรือถ่ายน้ำ', aerFix],
    mass: ['กุ้งตายหมู่', 'ตรวจน้ำหาสาเหตุ แล้วดูดซาก/ถ่ายน้ำ', menu('testwater')],
    feed: ['เม็ดอาหารใหญ่เกินปากกุ้ง', 'เปลี่ยนเบอร์อาหารให้เล็กลง', ['#feedSetBtn', '[data-act="feed"]', CARE, '#edgeL', POND]],
  };

  /* ---------- หาสถานะปัจจุบัน ---------- */
  function step(x) {
    const c = x.cfg, k = c.coach || (c.coach = {}), day = Math.floor(x.simSec / 86400);
    const S = (n, sub, of, now, next, chain, extra) => Object.assign({ n, sub, of, now, next, chain, key: n + ':' + sub }, extra || {});
    const wait = (n, sub, of, now) => S(n, sub, of, now, x.speed >= 60 ? 'รอสักครู่ (เวลาเดินเร็วอยู่)' : 'กดปุ่ม ▶▶ หรือ ▶▶▶ เพื่อเร่งเวลา', x.speed >= 60 ? null : run);
    if (!x.stocked) {
      const h = x.harvested && !k.preppedAfter;
      if (h) {
        if (c.flush) return wait(6, 1, 2, 'กำลังฉีดเลนล้างบ่อ');
        if (!(c.prep && c.prep.lime)) return S(6, 1, 2, 'จับกุ้งแล้ว พื้นบ่อมีของเสียสะสม', 'ดูดน้ำ ฉีดเลน แล้วหว่านปูนพื้นบ่อ', [byText('หว่านปูน'), byText('ฉีดเลน'), POND], { skip: 'preppedAfter' });
      }
      const trucks = (c.trucks || []).filter((t) => t.st !== 'gone');
      if (trucks.length) {
        if (trucks.some((t) => t.st === 'parked')) return S(3, 2, 3, 'รถลูกกุ้งมาถึงแล้ว', 'แตะที่รถ → ปรับอุณหภูมิ → ปล่อยลูกกุ้ง', ['#truckRelease', '#truckAcc'], { note: 'ปรับอุณหภูมิถุงให้ใกล้น้ำบ่อก่อนปล่อย ลูกกุ้งจะรอดมากขึ้น' });
        return wait(3, 1, 3, 'รถลูกกุ้งกำลังเดินทาง');
      }
      const full = Number(c.level) || 1.2, enough = x.water >= Math.min(full, 0.8) - 0.02 && !x.pumpCul;
      if (!enough) {
        if (x.pumpCul) return wait(1, 2, 2, 'กำลังสูบน้ำเข้าบ่อเลี้ยง ' + x.water.toFixed(2) + ' / ' + full + ' ม.');
        if (c.reservoir && c.reservoir.level <= x.srcMin + 0.05) {
          if (x.pumpRes) return wait(1, 1, 2, 'กำลังสูบน้ำจากคลองเข้าบ่อพัก');
          return S(1, 1, 2, 'น้ำในบ่อพักไม่พอ', 'สูบน้ำจากคลองเข้าบ่อพัก', pump('reservoir'));
        }
        return S(1, 2, 2, 'บ่อเลี้ยงมีน้ำ ' + x.water.toFixed(2) + ' / ' + full + ' ม.', 'สูบน้ำจากบ่อพักเข้าบ่อเลี้ยง', pump('culture'), { note: 'บ่อพักใช้พักน้ำให้ตกตะกอนก่อนเข้าบ่อเลี้ยง' });
      }
      const aer = (c.equip || []).filter((e) => e.type === 'aerator' && e.pond !== 'reservoir');
      if (!aer.length) return S(2, 1, 5, 'บ่อมีน้ำแล้ว ยังไม่มีเครื่องตีน้ำ', 'เลือกเครื่องตีน้ำจากคลัง แล้ววางในบ่อ', equip('เครื่องตีน้ำ'), { note: 'เครื่องตีน้ำเติมออกซิเจนให้กุ้งหายใจ' });
      if (!aer.some((e) => e.on) && !k.aer) return S(2, 2, 5, 'มีเครื่องตีน้ำแล้ว ยังไม่เปิด', 'แตะที่เครื่องตีน้ำในบ่อ แล้วกดเปิด', ['#eqToggle'], { skip: 'aer' });
      if (!k.test) return S(2, 3, 5, 'ยังไม่ได้ดูค่าน้ำ', 'แตะ 📊 ค่า/ต้นทุน มุมขวาบน เพื่อดูค่าน้ำ', ['#edgeR', POND], { skip: 'test', done: 'test', note: 'ดู pH (7.5–8.5) อัลคาไลน์ (100 ขึ้นไป) ความขุ่นใส (35–45 ซม.) และออกซิเจน DO (4 ขึ้นไป)' });
      if (!k.lime) {   /* ถังผสมปูน: ใส่ลงถัง → เปิดปั๊ม → เปิดวาล์ว */
        const at = !k.tkA ? 1 : !k.tkP ? 2 : 3, how = ['ใส่ปูน/แร่ธาตุลงถังผสม', 'เปิดปั๊มดูดน้ำมาละลายในถัง', 'เปิดวาล์วปล่อยลงบ่อ'][at - 1];
        return S(2, 4, 5, 'ปรับค่าน้ำด้วยถังผสมปูน 🛢 (ถังใหญ่ข้างบ่อ)', at + '/3 ' + how, [['#tkAdd', '#tkPump', '#tkValve'][at - 1], byText('➕ ใส่ถัง'), POND], { skip: 'lime', ring: 'tank', sig: at, note: 'ถ้า pH 7.5–8.5 และอัลคาไลน์ 100 ขึ้นไปแล้ว กดข้ามได้ • แตะถังที่มีวงเหลืองเพื่อเปิด' });
      }
      if (!k.micro) {   /* ถังหมักจุลินทรีย์: ใส่หัวเชื้อ → เปิดปั๊ม → เปิดวาล์ว */
        const at = !k.pkA ? 1 : !k.pkP ? 2 : 3, how = ['แตะถังใบเล็ก (วงเหลือง) แล้วใส่หัวเชื้อจุลินทรีย์', 'เปิดปั๊มในถังหมัก', 'เปิดวาล์วปล่อยจุลินทรีย์ลงบ่อ'][at - 1];
        return S(2, 5, 5, 'เติมจุลินทรีย์ด้วยถังหมัก 🧫 (ถังใบเล็กข้างบ่อ)', at + '/3 ' + how, [['#pkAdd', '#pkPump', '#pkValve'][at - 1], POND], { skip: 'micro', ring: 'tankP', sig: at, note: 'ให้น้ำมีสีเขียวอ่อน (ความขุ่นใส 35–45 ซม.) ก่อนปล่อยกุ้ง' });
      }
      if (c.stockPlan) return wait(3, 1, 3, 'สั่งลูกกุ้งแล้ว');
      return S(3, 1, 3, 'น้ำพร้อมแล้ว', 'เรียกรถขนส่งลูกกุ้ง (เมนูสิ่งมีชีวิตในน้ำ → กุ้ง)', [byText('เรียกรถขนส่งลูกกุ้ง'), '[data-bio="shrimp"]', '#bioBtn', POND]);
    }
    const hv = c.harvest;
    if ((hv && hv.appt) || x.hvOk) {
      const G = (sub, now, next, chain) => S(5, sub, 6, now, next, chain);
      const call = menu('harvest');
      if (!x.hvMode) return G(1, 'กุ้งถึงเกณฑ์จับ', 'โหมดจับกุ้งยังไม่เปิดให้ใช้', null);
      if (!hv || !hv.appt) return G(1, 'กุ้งถึงเกณฑ์จับแล้ว', 'โทรนัดแพ (ผู้รับซื้อ) กรอกราคาบาท/กก.', [byText('โทรแพ')].concat(call));
      if (!hv.tow) return G(2, 'นัดแพแล้ว', 'แจ้งทีมลากกุ้ง และกรอกค่าทีมจับ', [byText('แจ้งทีมลาก')].concat(call));
      if (!hv.started) return G(3, 'รอเริ่มจับ', 'แตะเครื่องสูบจับกุ้งมุมบ่อ แล้วติดเครื่องลดน้ำ', [byText('ติดเครื่อง'), POND]);
      if (hv.phase === 'done') return G(6, 'จับเสร็จแล้ว', 'รอทีมคัดเก็บของ แล้วดูสรุปกำไร', x.speed > 0 ? null : run);
      if (hv.haul) return wait(5, 4, 6, 'ทีมลากกำลังลากอวน');
      if ((hv.onBank || 0) > 0.5 || (hv.carry || 0) > 0.5) return G(5, 'มีกุ้งรอขน', 'แตะการ์ดมุมขวาบนเพื่อขนไปโรงคัด', ['#stageBadge']);
      return G(4, 'กำลังลดน้ำ ' + x.water.toFixed(2) + ' ม.', 'แตะรถทีมลาก แล้วกด "ลากกุ้ง" (ถ้าทีมยังไม่มา ให้เดินเวลา)', [byText('ลากกุ้ง')]);
    }
    const age = x.age, eq = c.equip || [], has = (t) => eq.some((e) => e.type === t);
    const G = (sub, now, next, chain, extra) => S(4, sub, 6, now, next, chain, extra);
    if (!x.fed) return G(1, 'ปล่อยกุ้งแล้ว ยังไม่ได้ให้อาหาร', 'เลือกอาหาร แล้วหว่านอาหาร', ['#boatGo', '#boatSides button', '#boatMode button', '#feedSetBtn', '[data-act="feed"]', CARE, '#edgeL', POND]);
    if (!has('tray') && !k.tray) return G(2, 'ยังไม่มีถาดเช็คอาหาร (ยอ)', 'วางยอในบ่อ ไว้ดูว่ากุ้งกินหมดไหม', equip('ถาดเช็คอาหาร'), { skip: 'tray' });
    if (age >= 1 && has('tray') && k.trayDay !== day) return G(3, 'อายุกุ้ง ' + age + ' วัน', 'ยกยอดูว่าอาหารเหลือไหม: เหลือมาก = ลดอาหาร หมดเร็ว = เพิ่ม', ['#trayLift', '[data-act="tray"]', CARE, '#edgeL', POND], { done: 'trayDay', val: day });
    if (age >= 7 && !(day - (k.sample == null ? -99 : k.sample) < 7)) return G(4, 'อายุกุ้ง ' + age + ' วัน', 'สุ่มชั่งกุ้ง ดูว่าโตตามเกณฑ์ไหม', menu('sample'), { done: 'sample', val: day, skip: 'sample', val2: day });
    if (age >= 7 && !has('feeder') && !k.feeder) return G(5, 'อายุกุ้ง ' + age + ' วัน', 'ติดตั้งเครื่องให้อาหารอัตโนมัติ (ไม่บังคับ)', equip('เครื่องให้อาหาร'), { skip: 'feeder' });
    if (age >= 14 && !has('sludgepump') && !k.sludge) return G(6, 'อายุกุ้ง ' + age + ' วัน', 'ติดตั้งปั๊มดูดเลน เอาของเสียออกจากบ่อ (ไม่บังคับ)', equip('ปั๊มดูดเลน'), { skip: 'sludge' });
    return S(4, 6, 6, 'อายุกุ้ง ' + age + ' วัน ทุกอย่างปกติ', 'ให้อาหารตามมื้อ แล้วเดินเวลาต่อ (จับได้เมื่ออายุและน้ำหนักถึงเกณฑ์)', x.speed > 0 ? null : run);
  }

  /* ---------- หน้าจอ ---------- */
  let open = false, guiding = '', cur = null, html = '';
  const css = document.createElement('style');
  css.textContent = '.coach-btn{position:relative;border-color:#facc15!important;color:#fde68a!important;white-space:nowrap}' +
    '.coach-btn.new::after{content:"";position:absolute;top:-3px;right:-3px;width:11px;height:11px;border-radius:50%;background:#ef4444}' +
    '#coachBtn2{position:absolute;left:10px;top:10px;z-index:6}' +
    '#coachCard{position:absolute;right:10px;bottom:118px;z-index:56;width:290px;max-width:78%;max-height:62%;overflow:auto;background:rgba(16,26,51,.96);border:2px solid #facc15;border-radius:14px;padding:12px;color:#e8eefc;font-size:14px;line-height:1.5}' +
    '#coachCard .h{display:flex;justify-content:space-between;gap:8px;font-weight:800;color:#fde68a}#coachCard .x{background:none;border:0;color:#e8eefc;font-size:18px;cursor:pointer;padding:0 4px}' +
    '#coachCard .bar{display:flex;gap:3px;margin:6px 0}#coachCard .bar i{flex:1;height:5px;border-radius:3px;background:#334155}#coachCard .bar i.on{background:#facc15}#coachCard .bar i.ok{background:#16a34a}' +
    '#coachCard .urg{background:#7f1d1d;border-radius:10px;padding:8px;margin:6px 0}#coachCard .nx{font-weight:800;margin-top:4px}#coachCard .mu{opacity:.75;font-size:12.5px;margin-top:4px}' +
    '#coachCard .go{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}' +
    '#coachCard.mini{width:250px;font-size:12.5px;padding:8px}#coachCard.mini .bar,#coachCard.mini .mu,#coachCard.mini .urg{display:none}#coachCard.mini .go{margin-top:4px}' +
    '@media (max-height:500px),(max-width:600px){#coachCard{width:236px;font-size:12px;line-height:1.4;padding:8px;max-height:60%}#coachCard .bar{margin:4px 0}#coachCard .mu{display:none}#coachCard .go{margin-top:5px}#coachCard .go .btn{padding:4px 10px;font-size:12px}#coachCard.mini{width:200px;font-size:11.5px}}' +
    '.coach-blink{outline:3px solid #facc15;outline-offset:2px;animation:guideBlink 1s ease-in-out infinite}.flow .coach-blink{outline:none;animation:guideBlinkSvg 1s ease-in-out infinite}';
  document.head.appendChild(css);
  const mk = (id, cls) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = cls; b.textContent = '🧭 ผู้ช่วยเล่นเกม'; b.hidden = true; b.addEventListener('click', (e) => { e.stopPropagation(); open = !open; if (!open) guiding = ''; tick(); }); return b; };
  const b1 = mk('coachBtn', 'btn ghost small coach-btn'), b2 = mk('coachBtn2', 'btn ghost small coach-btn');   /* คลาสเดียวกับปุ่มกระแสน้ำ = ขนาดเท่ากันทุกจอ */
  const p3 = $('pond3d'); if (p3) p3.appendChild(b1);   /* มุมมอง 3 มิติ: แถวที่ 2 ระหว่างปุ่มบ่อกับโปรไฟล์ (เจ้าของสั่ง 2026-12-24) */
  if (window.ResizeObserver) new ResizeObserver(() => requestAnimationFrame(() => { if (window.__chipPlace) window.__chipPlace(); })).observe(b1);
  if ($('scene')) $('scene').appendChild(b2);
  const card = document.createElement('div'); card.id = 'coachCard'; card.hidden = true; if ($('stage')) $('stage').appendChild(card);

  const onScreen = (e) => { if (!e || e.disabled) return false; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) return false; const st = getComputedStyle(e); if (st.visibility === 'hidden' || st.display === 'none') return false;
    const top = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));   /* ถูกหน้าต่าง/ฉากบังอยู่ = ไม่นับ */
    return !!top && (e.contains(top) || top === e || !!top.closest('#coachCard')); };
  /* มือถือแนวตั้ง #stage หมุน 90° → แปลงกรอบบนจอเป็นพิกัดในเกมก่อนคำนวณ */
  const turned = () => { const st = $('stage'); return !!st && getComputedStyle(st).transform !== 'none' && innerHeight > innerWidth; };
  const loc = (r) => (turned() ? { left: r.top, right: r.bottom, top: innerWidth - r.right, bottom: innerWidth - r.left, width: r.height, height: r.width } : r);
  let scrolled = null;
  function reveal(e) {   /* ปุ่มอยู่นอกส่วนที่มองเห็นของเมนู/หน้าต่างเลื่อนได้ = เลื่อนไปกลางหน้าต่างให้ครั้งเดียว */
    if (!e || e.disabled || !e.getClientRects().length) return false;
    let a = e.parentElement; while (a && a !== document.body && !(a.scrollHeight > a.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(a).overflowY))) a = a.parentElement;
    if (!a || a === document.body) return false;
    const ar = a.getBoundingClientRect(); if (ar.width < 2 || ar.height < 2) return false;
    const top = document.elementFromPoint(ar.left + ar.width / 2, ar.top + ar.height / 2); if (!top || !(a.contains(top) || top.closest('#coachCard'))) return false;   /* หน้าต่างปิดอยู่/ถูกบัง */
    const A = loc(ar), E = loc(e.getBoundingClientRect()); if (E.right <= A.left || E.left >= A.right) return false;
    if (E.top >= A.top && E.bottom <= A.bottom) return false;
    if (scrolled !== e) { scrolled = e; a.scrollTop += (E.top + E.height / 2) - (A.top + A.height / 2); }
    return true;
  }
  function blink(chain) {
    if (!chain) scrolled = null;
    let hit = null;
    for (const s of chain || []) { const e = typeof s === 'function' ? s() : document.querySelector(s); if (onScreen(e) || reveal(e)) { hit = e; break; } }
    document.querySelectorAll('.coach-blink').forEach((e) => { if (e !== hit) e.classList.remove('coach-blink'); });
    if (hit) hit.classList.add('coach-blink');
  }
  const mark = (s, field, val) => { const x = window.__coachCtx && window.__coachCtx(); if (!x || !x.cfg) return; (x.cfg.coach || (x.cfg.coach = {}))[field] = val == null ? 1 : val; if (window.__coachSave) window.__coachSave(); guiding = ''; tick(); };
  function render(s, urg) {
    const sig = JSON.stringify([s.key, s.sig || 0, s.now, s.next, s.note || '', urg && urg[0], guiding]); if (sig === html) return; html = sig;
    card.textContent = '';
    const add = (cls, text, tag) => { const d = document.createElement(tag || 'div'); if (cls) d.className = cls; if (text != null) d.textContent = text; card.appendChild(d); return d; };
    const head = add('h'); const t = document.createElement('span'); t.textContent = 'ขั้นที่ ' + s.n + '/6 ' + STAGES[s.n - 1] + ' (' + s.sub + '/' + s.of + ')'; const xb = document.createElement('button'); xb.type = 'button'; xb.className = 'x'; xb.textContent = '✕'; xb.addEventListener('click', () => { open = false; guiding = ''; tick(); }); head.append(t, xb);
    const bar = add('bar'); STAGES.forEach((_, i) => { const u = document.createElement('i'); u.className = i + 1 < s.n ? 'ok' : i + 1 === s.n ? 'on' : ''; bar.appendChild(u); });
    const btn = (row, label, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = label; b.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); row.appendChild(b); };
    if (urg) { const u = add('urg'); u.appendChild(document.createTextNode('🔴 เรื่องด่วน: ' + urg[0] + ' — ' + urg[1])); const r = document.createElement('div'); r.className = 'go'; u.appendChild(r); btn(r, guiding === 'urgent' ? 'หยุดชี้' : '👉 พาไปแก้', 'btn small', () => { guiding = guiding === 'urgent' ? '' : 'urgent'; tick(); }); }
    add('', 'ตอนนี้: ' + s.now); add('nx', 'ต่อไป: ' + s.next); if (s.note) add('mu', s.note);
    const row = add('go');
    if (s.chain) btn(row, guiding === s.key ? 'หยุดชี้' : '👉 พาไปกด', 'btn small', () => { guiding = guiding === s.key ? '' : s.key; tick(); });
    if (s.done) btn(row, '✓ ทำแล้ว', 'btn small ghost', () => mark(s, s.done, s.val));
    else if (s.skip) btn(row, 'ข้ามขั้นนี้', 'btn small ghost', () => mark(s, s.skip, s.val2));
  }
  const BUSY = '#eqCard,#eqBanner,#bioMenu,#flowMenu,#tankCard,#ptankCard,#feedSet,#pumpBox>*,#chemBox>*,#probioBox>*,#twBox>*,#trayBox>*,#truckBox>*,#journalBox>*,#catGrid,.right,.left,.bio-row2,.speed,.edge-group,.edge-lgroup,#stageBadge,#chipDayWrap,#playBanner,#p3Modes,#p3Lv,#credit,#p3PondMode,#hvBox>*,#hvPumpBox,#hvDragBox,#newGameBtn,.flow .nbt,.coach-blink';
  function place() {   /* หาที่ว่างให้การ์ด ; ไม่มีที่ว่าง = ย่อการ์ดแล้วเลือกจุดที่บังน้อยที่สุด */
    const st = $('stage'); if (!st) return; const S0 = loc(st.getBoundingClientRect()), W = S0.width, H = S0.height;
    const busy = Array.from(document.querySelectorAll(BUSY)).map((e) => { const v = e.getBoundingClientRect(); if (v.width < 2 || v.height < 2 || v.right <= 0 || v.left >= innerWidth || v.bottom <= 0 || v.top >= innerHeight || getComputedStyle(e).visibility === 'hidden') return null; const r = loc(v); return { left: r.left - S0.left, right: r.right - S0.left, top: r.top - S0.top, bottom: r.bottom - S0.top }; }).filter(Boolean);
    const cover = (x, y, w, h) => busy.reduce((a, r) => a + Math.max(0, Math.min(x + w, r.right) - Math.max(x, r.left)) * Math.max(0, Math.min(y + h, r.bottom) - Math.max(y, r.top)), 0);
    let best = null;
    for (const mini of [false, true]) {
      card.classList.toggle('mini', mini); const w = card.offsetWidth, h = card.offsetHeight;
      const xs = [W - w - 10, 10, (W - w) / 2, W * 0.68 - w, W * 0.32], ys = [H - h - (H < 500 ? 78 : 118), 120, 52, (H - h) / 2, 4];
      for (const y of ys) for (const x of xs) { const px = Math.max(4, Math.min(W - w - 4, x)), py = Math.max(4, Math.min(H - h - 4, y)), c = cover(px, py, w, h); if (!best || c < best.c) best = { x: px, y: py, c, mini }; if (!c) { y0(px, py); return; } }
    }
    card.classList.toggle('mini', best.mini); y0(best.x, best.y);
    if (best.c > 1500) card.style.visibility = 'hidden';   /* หน้าต่างเต็มจอเปิดอยู่ ไม่มีที่ว่าง = ซ่อนการ์ดชั่วคราว ปุ่มยังกระพริบนำ */
  }
  const y0 = (x, y) => { card.style.left = Math.round(x) + 'px'; card.style.top = Math.round(y) + 'px'; card.style.right = 'auto'; card.style.bottom = 'auto'; card.style.visibility = ''; };
  function tick() {
    const x = window.__coachCtx ? window.__coachCtx() : null, show = !!(x && x.show);
    window.__coachOn = show; b1.hidden = b2.hidden = !show;
    if (!show) { open = false; card.hidden = true; blink(null); return; }
    let s; try { s = step(x); } catch (e) { return; }
    const key = x.risk && x.risk.length ? x.risk[0] : '', urg = x.stocked && key ? FIX[key] : null;
    if (cur !== s.key) { if (cur !== null && !open) { b1.classList.add('new'); b2.classList.add('new'); } cur = s.key; if (guiding !== 'urgent') guiding = ''; }
    if (open) { b1.classList.remove('new'); b2.classList.remove('new'); render(s, urg); }
    card.hidden = !open;
    blink(open && guiding ? (guiding === 'urgent' ? urg && urg[2] : s.chain) : null);
    const ring = guiding === 'urgent' ? urg && urg[3] : s.ring;
    window.__p3Guide = { pump: false, tank: open && ring === 'tank', tankP: open && ring === 'tankP' };   /* วงเหลืองบอกถังในฉาก 3 มิติ */
    if (open) place();
  }
  /* เปิดดูน้ำ/ยกยอ/สุ่มชั่งเอง ก็นับว่าทำขั้นนั้นแล้ว */
  document.addEventListener('click', (e) => {
    if (!window.__coachOn || !e.target || !e.target.closest) return; const x = window.__coachCtx(); if (!x || !x.cfg) return;
    const k = x.cfg.coach || (x.cfg.coach = {}), day = Math.floor(x.simSec / 86400), on = (q) => !!e.target.closest(q);
    if (on('#edgeR')) k.test = 1; else if (on('#trayLift')) k.trayDay = day; else if (on('[data-act="sample"]')) k.sample = day;
    else if (on('#tkAdd')) k.tkA = 1; else if (on('#tkPump')) k.tkP = 1; else if (on('#tkValve')) { if (k.tkP) k.lime = 1; } else if (on('#pkAdd') || on('#pkChemAdd')) k.pkA = 1; else if (on('#pkPump')) k.pkP = 1; else if (on('#pkValve')) { if (k.pkP) k.micro = 1; }
  }, true);
  setInterval(() => { if (!document.hidden) tick(); }, 700);
})();
