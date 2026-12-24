/* ปุ่มแนะนำการเล่น 🧭 (เจ้าของสั่ง 2026-12-24) สำหรับคนไม่เคยเล่นเกม/ไม่เคยเลี้ยงกุ้ง
   บอกขั้นตอนหลัก + สถานะย่อย + สิ่งที่ควรทำต่อ ; "พาไปกด" = กระพริบทีละปุ่ม ; ค่าน้ำอันตรายแทรกก่อน
   เห็นเฉพาะแอดมิน + werty647 จนกว่าเปิดสวิตช์ coach ในหลังบ้าน ; สถานะอ่านจาก window.__coachCtx() (sim.js) */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const STAGES = ['เอาน้ำเข้าบ่อ', 'เตรียมน้ำ', 'ปล่อยลูกกุ้ง', 'เลี้ยงกุ้ง', 'จับขาย', 'เตรียมรอบใหม่'];
  /* ห่วงโซ่ปุ่ม: เรียงจากปุ่มลึกสุดไปตื้นสุด กระพริบตัวแรกที่เห็นอยู่บนจอ */
  const byText = (t) => () => Array.from(document.querySelectorAll('button')).find((b) => b.textContent.indexOf(t) >= 0 && !b.closest('#coachCard'));
  const cat = (name) => () => { const c = Array.from(document.querySelectorAll('#catGrid .cat-item')).find((x) => ((x.querySelector('b') || {}).textContent || '').indexOf(name) === 0); return c && (Array.from(c.querySelectorAll('button')).find((x) => x.textContent.indexOf('วาง') >= 0) || c); };
  const POND = '.flow .node[data-pond="culture"]';
  const menu = (act) => ['[data-act="' + act + '"]', '#edgeL', POND];
  const equip = (name) => [cat(name), '#catBtn', POND];
  const pump = (k) => ['#pumpGo', '.flow .gear-btn[data-pump="' + k + '"]', '.pump-btn[data-pump="' + k + '"]', '[data-act="pump"]', '#edgeL'];
  const run = ['.speed .sp[data-sp="60"]'];
  /* คำแนะนำเมื่อค่าผิดปกติ (คีย์เดียวกับที่เกมใช้เตือน) */
  const FIX = {
    do: ['ออกซิเจนต่ำ', 'เปิดเครื่องตีน้ำเพิ่ม และงดอาหารชั่วคราว', menu('aerator')],
    tan: ['แอมโมเนียสูง', 'ลดอาหาร 1–2 มื้อ และถ่ายน้ำบางส่วน', menu('pump')],
    no2: ['ไนไตรท์สูง', 'ถ่ายน้ำบางส่วน ตีน้ำเพิ่ม ลดอาหาร', menu('pump')],
    ph: ['pH ผิดช่วง', 'ตีน้ำเพิ่ม แล้วปรับด้วยปูน/แร่ธาตุ', menu('lime')],
    alk: ['อัลคาไลน์ต่ำ', 'เติมเบกกิ้งโซดา ปูนมาร์ล หรือโดโลไมท์', menu('lime')],
    secchi: ['น้ำใสเกินไป', 'ทำสีน้ำ: ใส่ปุ๋ยเร่งแพลงก์ตอน หรือเติมสีน้ำเทียม', menu('testwater')],
    temp: ['อุณหภูมิน้ำผิดปกติ', 'ตีน้ำเพิ่ม และลดอาหาร', menu('aerator')],
    tox: ['สารเคมีตกค้าง', 'หยุดใส่สารเคมี ตีน้ำ หรือถ่ายน้ำ', menu('aerator')],
    mass: ['กุ้งตายหมู่', 'ตรวจน้ำหาสาเหตุ แล้วดูดซาก/ถ่ายน้ำ', menu('testwater')],
    feed: ['เม็ดอาหารใหญ่เกินปากกุ้ง', 'เปลี่ยนเบอร์อาหารให้เล็กลง', ['#feedSetBtn', '[data-act="feed"]', '#edgeL', POND]],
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
      if (!aer.some((e) => e.on) && !k.aer) return S(2, 2, 5, 'มีเครื่องตีน้ำแล้ว ยังไม่เปิด', 'แตะที่เครื่องตีน้ำ แล้วกดเปิด', ['#eqToggle'].concat(menu('aerator')), { skip: 'aer' });
      if (!k.test) return S(2, 3, 5, 'ยังไม่ได้ตรวจน้ำ', 'ตรวจน้ำดูค่า pH อัลคาไลน์ และความขุ่นใส', menu('testwater'), { skip: 'test', done: 'test' });
      if (!k.lime) return S(2, 4, 5, 'ปรับคุณภาพน้ำ', 'ค่าที่ต้องการ: pH 7.5–8.5 อัลคาไลน์ 100 มก./ล. ขึ้นไป ถ้าต่ำให้ใส่ปูน/แร่ธาตุ', menu('lime'), { skip: 'lime' });
      if (!k.micro) return S(2, 5, 5, 'ทำสีน้ำและเติมจุลินทรีย์', 'ให้น้ำมีสีเขียวอ่อน (ความขุ่นใส 35–45 ซม.) ก่อนปล่อยกุ้ง', menu('probiotic'), { skip: 'micro' });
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
    if (!x.fed) return G(1, 'ปล่อยกุ้งแล้ว ยังไม่ได้ให้อาหาร', 'เลือกอาหาร แล้วหว่านอาหาร', ['#boatGo', '#boatSides button', '#boatMode button', '#feedSetBtn', '[data-act="feed"]', '#edgeL', POND]);
    if (!has('tray') && !k.tray) return G(2, 'ยังไม่มีถาดเช็คอาหาร (ยอ)', 'วางยอในบ่อ ไว้ดูว่ากุ้งกินหมดไหม', equip('ถาดเช็คอาหาร'), { skip: 'tray' });
    if (age >= 1 && has('tray') && k.trayDay !== day) return G(3, 'อายุกุ้ง ' + age + ' วัน', 'ยกยอดูว่าอาหารเหลือไหม: เหลือมาก = ลดอาหาร หมดเร็ว = เพิ่ม', ['#trayLift', '[data-act="tray"]', '#edgeL', POND], { done: 'trayDay', val: day });
    if (age >= 7 && !(day - (k.sample == null ? -99 : k.sample) < 7)) return G(4, 'อายุกุ้ง ' + age + ' วัน', 'สุ่มชั่งกุ้ง ดูว่าโตตามเกณฑ์ไหม', menu('sample'), { done: 'sample', val: day, skip: 'sample', val2: day });
    if (age >= 7 && !has('feeder') && !k.feeder) return G(5, 'อายุกุ้ง ' + age + ' วัน', 'ติดตั้งเครื่องให้อาหารอัตโนมัติ (ไม่บังคับ)', equip('เครื่องให้อาหาร'), { skip: 'feeder' });
    if (age >= 14 && !has('sludgepump') && !k.sludge) return G(6, 'อายุกุ้ง ' + age + ' วัน', 'ติดตั้งปั๊มดูดเลน เอาของเสียออกจากบ่อ (ไม่บังคับ)', equip('ปั๊มดูดเลน'), { skip: 'sludge' });
    return S(4, 6, 6, 'อายุกุ้ง ' + age + ' วัน ทุกอย่างปกติ', 'ให้อาหารตามมื้อ แล้วเดินเวลาต่อ (จับได้เมื่ออายุและน้ำหนักถึงเกณฑ์)', x.speed > 0 ? null : run);
  }

  /* ---------- หน้าจอ ---------- */
  let open = false, guiding = '', cur = null, html = '';
  const css = document.createElement('style');
  css.textContent = '.coach-btn{padding:8px 14px;border-radius:999px;border:2px solid #facc15;background:rgba(19,26,48,.94);color:#fde68a;font:800 1em inherit;font-family:inherit;cursor:pointer;position:relative}' +
    '.coach-btn.new::after{content:"";position:absolute;top:-3px;right:-3px;width:11px;height:11px;border-radius:50%;background:#ef4444}' +
    '#coachBtn2{position:absolute;left:10px;top:10px;z-index:6}' +
    '#coachCard{position:absolute;right:10px;bottom:118px;z-index:56;width:290px;max-width:78%;max-height:62%;overflow:auto;background:rgba(16,26,51,.96);border:2px solid #facc15;border-radius:14px;padding:12px;color:#e8eefc;font-size:14px;line-height:1.5}' +
    '#coachCard .h{display:flex;justify-content:space-between;gap:8px;font-weight:800;color:#fde68a}#coachCard .x{background:none;border:0;color:#e8eefc;font-size:18px;cursor:pointer;padding:0 4px}' +
    '#coachCard .bar{display:flex;gap:3px;margin:6px 0}#coachCard .bar i{flex:1;height:5px;border-radius:3px;background:#334155}#coachCard .bar i.on{background:#facc15}#coachCard .bar i.ok{background:#16a34a}' +
    '#coachCard .urg{background:#7f1d1d;border-radius:10px;padding:8px;margin:6px 0}#coachCard .nx{font-weight:800;margin-top:4px}#coachCard .mu{opacity:.75;font-size:12.5px;margin-top:4px}' +
    '#coachCard .go{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}' +
    '#coachCard.mini{bottom:auto;top:4px;max-height:92px;width:330px}#coachCard.mini .bar,#coachCard.mini .mu,#coachCard.mini .go,#coachCard.mini .urg{display:none}' +
    '.coach-blink{outline:3px solid #facc15;outline-offset:2px;animation:guideBlink 1s ease-in-out infinite}.flow .coach-blink{outline:none;animation:guideBlinkSvg 1s ease-in-out infinite}';
  document.head.appendChild(css);
  const mk = (id, cls) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = cls; b.textContent = '🧭 ผู้ช่วยเล่นเกม'; b.hidden = true; b.addEventListener('click', (e) => { e.stopPropagation(); open = !open; if (!open) guiding = ''; tick(); }); return b; };
  const b1 = mk('coachBtn', 'coach-btn'), b2 = mk('coachBtn2', 'coach-btn');
  const flow = $('p3Flow'); if (flow) flow.parentNode.insertBefore(b1, flow);
  if ($('scene')) $('scene').appendChild(b2);
  const card = document.createElement('div'); card.id = 'coachCard'; card.hidden = true; if ($('stage')) $('stage').appendChild(card);

  const onScreen = (e) => { if (!e || e.disabled) return false; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) return false; const st = getComputedStyle(e); if (st.visibility === 'hidden' || st.display === 'none') return false;
    const top = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));   /* ถูกหน้าต่าง/ฉากบังอยู่ = ไม่นับ */
    return !!top && (e.contains(top) || top === e || !!top.closest('#coachCard')); };
  function blink(chain) {
    let hit = null;
    for (const s of chain || []) { const e = typeof s === 'function' ? s() : document.querySelector(s); if (onScreen(e)) { hit = e; break; } }
    document.querySelectorAll('.coach-blink').forEach((e) => { if (e !== hit) e.classList.remove('coach-blink'); });
    if (hit) hit.classList.add('coach-blink');
  }
  const mark = (s, field, val) => { const x = window.__coachCtx && window.__coachCtx(); if (!x || !x.cfg) return; (x.cfg.coach || (x.cfg.coach = {}))[field] = val == null ? 1 : val; if (window.__coachSave) window.__coachSave(); guiding = ''; tick(); };
  function render(s, urg) {
    const sig = JSON.stringify([s.key, s.now, s.next, s.note || '', urg && urg[0], guiding]); if (sig === html) return; html = sig;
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
  function tick() {
    const x = window.__coachCtx ? window.__coachCtx() : null, show = !!(x && x.show);
    window.__coachOn = show; b1.hidden = b2.hidden = !show;
    if (!show) { open = false; card.hidden = true; blink(null); return; }
    let s; try { s = step(x); } catch (e) { return; }
    const key = x.risk && x.risk.length ? x.risk[0] : '', urg = x.stocked && key ? FIX[key] : null;
    if (cur !== s.key) { if (cur !== null && !open) { b1.classList.add('new'); b2.classList.add('new'); } cur = s.key; if (guiding !== 'urgent') guiding = ''; }
    if (open) { b1.classList.remove('new'); b2.classList.remove('new'); render(s, urg); }
    card.hidden = !open;
    if (open) { const busy = ['catGrid', 'eqBanner'].some((id) => { const g = $(id); return !!g && g.getBoundingClientRect().width > 2; }); card.classList.toggle('mini', busy); }   /* คลังเปิดอยู่ = ย่อการ์ดไปมุมบน ไม่บังปุ่มวาง */
    blink(open && guiding ? (guiding === 'urgent' ? urg && urg[2] : s.chain) : null);
  }
  /* เปิดดูน้ำ/ยกยอ/สุ่มชั่งเอง ก็นับว่าทำขั้นนั้นแล้ว */
  document.addEventListener('click', (e) => {
    if (!window.__coachOn || !e.target || !e.target.closest) return; const x = window.__coachCtx(); if (!x || !x.cfg) return;
    const k = x.cfg.coach || (x.cfg.coach = {}), day = Math.floor(x.simSec / 86400);
    if (e.target.closest('[data-act="testwater"]')) k.test = 1; else if (e.target.closest('#trayLift')) k.trayDay = day; else if (e.target.closest('[data-act="sample"]')) k.sample = day; else if (e.target.closest('[data-act="lime"]')) k.lime = 1; else if (e.target.closest('[data-act="probiotic"]')) k.micro = 1;
  }, true);
  setInterval(() => { if (!document.hidden) tick(); }, 700);
})();
