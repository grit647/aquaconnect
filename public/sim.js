// หน้าโมเดลจำลองการเลี้ยงกุ้ง — ต้นแบบหน้าจอ (ยังไม่มีการคำนวณ ค่าทุกตัวเป็น "–")
// แผนงานเต็ม: D:\shrimp-sim\PLAN.md — แกนจำลองเคมี/ชีววิทยา, แมมแพคสิ่งมีชีวิต, เหตุการณ์, ต้นทุน จะมาแทนค่า "–" ทีหลัง
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const qsa = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  // ค่าบนแดชบอร์ดน้ำ 10 ตัว (เจ้าของกำหนด 2026-11-27: 9 ตัวแรก + DO เป็นตัวที่ 10)
  const PARAMS = [
    { key: 'ph', label: 'pH', unit: '' },
    { key: 'alk', label: 'อัลคาไลน์', unit: 'มก./ล.' },
    { key: 'temp', label: 'อุณหภูมิ', unit: '°C' },
    { key: 'ca', label: 'แคลเซียม', unit: 'มก./ล.' },
    { key: 'mg', label: 'แมกนีเซียม', unit: 'มก./ล.' },
    { key: 'sal', label: 'ความเค็ม', unit: 'ppt' },
    { key: 'tan', label: 'แอมโมเนีย (TAN)', unit: 'มก./ล.' },
    { key: 'no2', label: 'ไนไตรท์', unit: 'มก./ล.' },
    { key: 'secchi', label: 'ความขุ่นใส', unit: 'ซม.' },
    { key: 'do', label: 'ออกซิเจน (DO)', unit: 'มก./ล.' },
  ];
  const PONDS = { canal: '① คลอง (แหล่งน้ำธรรมชาติ)', reservoir: '② บ่อพัก', culture: '③ บ่อเลี้ยง' };
  const ACTS = {
    feed: 'ให้อาหาร — เร็วๆ นี้ (เลือกปริมาณ/มื้อ ดูถาดเช็คอาหาร)',
    aerator: 'เครื่องตีน้ำ — เร็วๆ นี้ (เลือกจำนวน/ชั่วโมง คิดค่าไฟ)',
    pump: 'สูบ/เติม/ถ่ายน้ำ — เร็วๆ นี้ (คลอง→บ่อพัก→บ่อเลี้ยง คิดค่าไฟ/น้ำมัน)',
    lime: 'ปูน/แร่ธาตุ — เร็วๆ นี้ (เลือกชนิด+ปริมาณ แล้วดูผลต่อค่าน้ำ)',
    probiotic: 'จุลินทรีย์/สารปรับน้ำ — เร็วๆ นี้',
    testwater: 'ตรวจน้ำ — เร็วๆ นี้ (โหมดยาก: ชุดตรวจมีดีเลย์/คลาดเคลื่อน)',
    tray: 'เช็คถาดอาหาร — เร็วๆ นี้',
    sample: 'สุ่มชั่งกุ้ง — เร็วๆ นี้ (สุ่มบ่อยแม่นขึ้นแต่กุ้งเครียด)',
    harvest: 'จับกุ้ง — เร็วๆ นี้ (เลือกไซส์/จังหวะ ดูราคาตลาด)',
  };

  const state = { pond: 'culture', started: false, speed: 0, water: 0, cfg: null, stocked: false };
  // โหมดเข้าชมฟาร์มคนอื่น (ดูอย่างเดียว): เปิดหน้าด้วย /sim?spectate=1 + sessionStorage.simSpectate — ห้ามเขียนทับเกมที่บันทึกของผู้เข้าชม (2026-12-10)
  try { if (/[?&]spectate=1/.test(location.search)) { const sp = JSON.parse(sessionStorage.getItem('simSpectate') || 'null'); if (sp && sp.hostId) { window.__spectate = sp; document.body.classList.add('spectating'); ['__onEquipTap', '__onTruckTap', '__onTruckSpot', '__onRitualSpot'].forEach((k) => { Object.defineProperty(window, k, { get: () => () => {}, set: () => {}, configurable: true }); }); } } } catch (e) { /* ข้าม */ }   // โหมดชม: แตะอุปกรณ์/รถในฉากแล้วไม่ต้องขึ้นหน้าต่างใดๆ

  // ----- สร้างการ์ดค่าน้ำ -----
  function renderParams() {
    const box = $('params'); box.textContent = '';
    PARAMS.forEach((p) => {
      const d = document.createElement('div'); d.className = 'param'; d.dataset.key = p.key;
      const l = document.createElement('div'); l.className = 'pl'; l.textContent = p.label;
      const v = document.createElement('div'); v.className = 'pv';
      const val = document.createElement('span'); val.className = 'val'; val.textContent = '–';
      v.appendChild(val);
      if (p.unit) { const u = document.createElement('small'); u.textContent = p.unit; v.appendChild(u); }
      const dot = document.createElement('i'); dot.className = 'dot';
      d.append(l, v, dot); d.addEventListener('click', () => { if (window.openParamChart) window.openParamChart(p.key); }); box.appendChild(d);
    });
    /* ค่าเพิ่ม 2 ช่อง (เจ้าของสั่ง 2026-12-22): ความขุ่น NTU + โพแทสเซียม K — แสดงค่าจริงเฉพาะแอดมิน + บัญชีเจ้าของ (werty647) ; คนอื่นขึ้น 'รออัปเดต' ; ไม่เข้ากราฟ/สรุปค่าเดิม */
    [['ntu', 'ความขุ่น (NTU)'], ['kk', 'โพแทสเซียม K (มก./ล.)']].forEach((p) => {
      const d = document.createElement('div'); d.className = 'param'; d.dataset.key = p[0]; d.style.cursor = 'default';
      const l = document.createElement('div'); l.className = 'pl'; l.textContent = p[1]; const v = document.createElement('div'); v.className = 'pv'; const val = document.createElement('span'); val.className = 'val'; val.textContent = '–'; v.appendChild(val);
      d.append(l, v); box.appendChild(d);
    });
  }
  const XP_TESTERS = ['werty647'];
  window.__xpOk = () => extraParamsOk();
  function extraParamsOk() { const pl = window.__simPlayer || {}, nm = String(pl.name || pl.id || '').toLowerCase(); return !!(window.__simAdmin || window.__simAdminUi || pl.admin || XP_TESTERS.indexOf(nm) >= 0); }

  // ----- toast -----
  let tt = null;
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 2600);
  }
  /* กิจกรรมของเราที่จะให้เพื่อนเห็น (เจ้าของสั่ง 2026-12-23) : เอาเฉพาะสิ่งที่ลงมือทำ ไม่เอาเรื่องต้นทุน/เงิน และข้อความระบบ */
  function noteAct(msg) {
    if (window.__spectate) return;
    let t = String(msg || '');
    /* อาหาร : บอกแค่จำนวน กก. ที่หว่านจริงตอนเสร็จ ไม่เอาด้าน/รัศมี (เจ้าของสั่ง 2026-12-24) */
    const fd = /^หว่านอาหารเสร็จ: .*\(หว่านแล้ว ([\d.]+) กก\.\)/.exec(t);
    if (fd) { if (!(Number(fd[1]) > 0)) return; t = 'หว่านอาหาร ' + fd[1] + ' กก.'; } else if (/^หว่านด้วย(มือ|เรือ) /.test(t)) return;
    /* ถังผสม/ถังหมัก : บอกแค่ของที่ใส่ ไม่บอกการเปิดปิดปั๊ม/วาล์ว (เจ้าของสั่ง 2026-12-29) */
    if (/^(เปิด|ปิด)(ปั๊ม|วาล์ว).*ถัง|^(เปิด|ปิด)วาล์วปล่อย|^ปั๊มถังผสม|^เคลียร์ถัง/.test(t)) return;
    if (/บาท|💰|ราคา|เงิน|ค่าจ้าง|โหลดเกม|ดึงสภาพ|โหมดอุณหภูมิ|บันทึก|แก้ค่า|แก้ไขข้อมูล|🌧|🌦|☁|น้ำล้น|น้ำเกินระดับ|⏰|นกกาน้ำหากิน|นกกาน้ำกินกุ้ง/.test(t)) return;
    /* เข้าคิว ส่งทีละรายการต่อรอบ ping ไม่ให้การกดเปิดวาล์ว/ปั๊มทับรายการลงปูน */
    const q = window.__myActs || (window.__myActs = []), last = q.length ? q[q.length - 1] : window.__myAct;
    q.push({ t: t.replace(/\s*\([a-z0-9_-]{8,}\)/gi, '').split(' • ')[0].slice(0, 80), at: Math.max(Date.now(), last ? last.at + 1 : 0) }); if (q.length > 6) q.shift();
  }
  function log(msg) {
    noteAct(msg);
    const b = $('logBody');
    if (b.firstChild && b.firstChild.classList && b.firstChild.classList.contains('muted')) b.textContent = '';
    const d = document.createElement('div'); d.textContent = msg; b.insertBefore(d, b.firstChild);
    if ($('logBox').hidden) $('logBtn').classList.add('new');
  }

  // ----- เลือกบ่อ -----
  function selectPond(key) {
    if (!PONDS[key]) return;
    state.pond = key;
    qsa('.pond', $('pondTabs')).forEach((b) => b.classList.toggle('on', b.dataset.pond === key));
    qsa('.node', $('scene')).forEach((g) => g.classList.toggle('on', g.dataset.pond === key));
    $('pondName').textContent = PONDS[key] + (key === 'culture' && state.cfg && state.cfg.pond2 ? ' ' + (curPond() + 1) : '');
  }
  // ===== โหมดจัดการบ่อ (เจ้าของสั่ง 2026-12-15): กดสัญลักษณ์วงแหวนที่บ่อในฉาก 3 มิติ → เข้าโหมดบ่อนั้น (รอบ 1: ป้ายโหมด + เลือกบ่อ; รอบถัดไปจะผูกอุปกรณ์/ต้นทุนกับโหมด) =====
  window.__pondMode = 'culture';
  window.__setPondMode = (k) => { if (!PONDS[k]) return; window.__pondMode = k; if (k === 'culture') state.costScope = state.cfg && state.cfg.pondStore && state.cfg.pondStore.active ? 'p2' : 'p1'; pmLabel(); if (state.cfg) state.cfg.pondMode = k; { const tc = $('tankCard'), pc = $('ptankCard'), ec = $('eqCard'); if (tc) tc.hidden = true; if (pc) pc.hidden = true; if (ec && !ec.hidden) { ec.hidden = true; try { eqSel = null; selPush(); } catch (e) { /* ข้าม */ } } } selectPond(k); document.body.dataset.pmode = k; try { if (window.__p3FocusPond) window.__p3FocusPond(k); } catch (e) { /* ข้าม */ } const nm = { canal: '① คลอง', reservoir: '② บ่อพัก', culture: '③ บ่อเลี้ยง' }[k]; toast('🧭 โหมดจัดการ: ' + nm); try { renderCatalog(); } catch (e) { /* ข้าม */ } if (k !== 'culture') { const sh = document.querySelector('.tab[data-tab="shrimp"]'); if (sh && sh.classList.contains('on')) { const wt = document.querySelector('.tab[data-tab="water"]'); if (wt) wt.click(); } } };
  const pmLabel = () => { const el = $('p3PondModeTxt'); if (el) el.textContent = ({ canal: '① คลอง', reservoir: '② บ่อพัก', culture: '③ บ่อเลี้ยง' + (state.cfg && state.cfg.pond2 ? ' ' + ((state.cfg.pondStore ? state.cfg.pondStore.active : 0) + 1) : '') })[window.__pondMode || 'culture'] || ''; };   // ป้ายบอกบ่อที่กำลังจัดการ
  window.__pmLabel = pmLabel; { const pb = $('p3PondMode'); if (pb) pb.addEventListener('click', () => window.__openPondPick()); }
  /* ===== สลับบ่อทั้งหน้าจอ (คุณต้นสั่ง 2027-01-02) : บ่อที่ดูอยู่ใช้ state/cfg ตามเดิม ; บ่อที่พักเก็บใน cfg.pondStore ; ตอนสลับกลับคำนวณเวลาที่ผ่านไปให้ครบ (catchUp) ===== */
  const pondMem = {};   /* กุ้งตัวจริงของบ่อที่พัก (ในเครื่อง ไม่ต้องสร้างใหม่จากตัวอย่างเซฟ) */
  const multiPond = () => !!(state.cfg && state.cfg.pond2), curPond = () => (state.cfg && state.cfg.pondStore ? state.cfg.pondStore.active : 0);
  function pondStoreInit() {   /* แปลง cfg.pond2 เดิม (น้ำ/ต้นทุน/ปั๊ม) เป็นบ่อในคลังบ่อ */
    const c = state.cfg, p = c.pond2; if (c.pondStore) return;
    const i = Ponds.add(state, { rai: p.rai, pe: p.pe }), s = c.pondStore, r = s.recs[i];
    r.cfg.level = p.level || c.level; r.water = p.water || 0; if (p.cost) Object.assign(r.cost, p.cost); r.pump = state.pumps.pond2 || null; state.pumps.pond2 = null;
    if (r.water > 0.01 && c.rwq) r.cfg.wq = JSON.parse(JSON.stringify(c.rwq));
    s.left = {}; s.left[i] = state.simSec; delete p.water; delete p.cost; p.water = r.water;
  }
  function pondBusy() { const c = state.cfg; if (window.__mission) return 'มิสชั่นใช้บ่อเดียวครับ'; const h = c.harvest, hvOn = !!(h && (h.started || h.tow || h.part || (h.pump && h.pump.on) || (h.tubs || []).some((v) => v > 0)));   /* แค่เปิดดูหน้าจับกุ้งก็มี cfg.harvest ว่างๆ : ไม่นับว่ากำลังจับ */
    if (hvActive() || hvOn) return 'กำลังจับกุ้งอยู่ จบการจับก่อนค่อยสลับบ่อครับ'; if (c.flush) return 'กำลังฉีดเลนอยู่ จบงานก่อนค่อยสลับบ่อครับ'; if ((c.trucks || []).some((t) => t.st !== 'gone')) return 'รถลูกกุ้งยังอยู่ ปล่อยกุ้งให้จบก่อนครับ'; if (c.brine) return 'รถน้ำเค็มยังทำงานอยู่ รอจบก่อนครับ'; return ''; }
  /* พิกัดในฉาก 3 มิติ: บ่อที่จัดการอยู่ที่ (0,0) เสมอ ; จัดการบ่อ 2 = เลื่อนของส่วนกลาง (อุปกรณ์บ่อพัก/จุดปล่อยปูน/อาคาร/รถ) ให้อยู่ที่เดิมบนแผนที่ ; cfg.vs = ระยะที่เลื่อนไว้แล้ว */
  const FARM_EQ = (e) => e.pond === 'reservoir' || e.type === 'pump_rc';
  const moveXZ = (o, dx, dz) => { if (!o) return; if (typeof o.x === 'number') o.x += dx; if (typeof o.z === 'number') o.z += dz; if (typeof o.sx === 'number') o.sx += dx; if (typeof o.sz === 'number') o.sz += dz; };
  function syncShift() {
    const c = state.cfg; if (!c) return; const p = c.pond2, on = p && curPond() === 1, tx = on ? -p.x : 0, tz = on ? -p.z : 0, v = c.vs || { x: 0, z: 0 }, dx = tx - v.x, dz = tz - v.z; if (!dx && !dz) return;
    (c.equip || []).filter(FARM_EQ).forEach((e) => moveXZ(e, dx, dz)); if (c.relR) { moveXZ(c.relR.chem, dx, dz); moveXZ(c.relR.mic, dx, dz); } [c.bld, c.veh].forEach((m) => Object.values(m || {}).forEach((o) => moveXZ(o, dx, dz))); c.vs = { x: tx, z: tz };
  }
  function whyBox(text) { const o = document.createElement('div'); o.className = 'modal'; o.style.zIndex = '70'; const card = document.createElement('div'); card.className = 'card'; card.style.maxWidth = '340px'; const t = document.createElement('div'); t.className = 'card-t'; t.textContent = '⚠️ ยังสลับบ่อไม่ได้'; const m = document.createElement('div'); m.style.margin = '8px 0 12px'; m.textContent = text; const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = 'รับทราบ'; b.addEventListener('click', () => o.remove()); card.append(t, m, b); o.appendChild(card); ($('stage') || document.body).appendChild(o); }
  function switchPond(i, then) {
    const c = state.cfg; if (window.__spectate || !state.started || !c || !c.pond2 || window.__catchUp) return; if (i === curPond()) { if (then) then(); return; }
    const why = pondBusy(); if (why) { toast(why); whyBox(why); return; }
    setSpeed(0); pondStoreInit(); const s = c.pondStore, cur = s.active;
    const pop = state.pop, live = { pop: pop && window.Shrimp ? Shrimp.save(pop) : state.popSaved, mass: (pop && pop.mass) || state.massSaved, floor: window.__p3Export ? window.__p3Export() : null };
    pondMem[cur] = pop || null; (s.left || (s.left = {}))[cur] = state.simSec;
    const farmEq = (c.equip || []).filter(FARM_EQ), ox = (c.vs && c.vs.x) || 0, oz = (c.vs && c.vs.z) || 0; c.equip = (c.equip || []).filter((e) => !FARM_EQ(e));
    const carry = state.alMsg; if (carry) carry.forEach((m) => { if (m.pond == null) m.pond = cur; });   /* ข้อความเตือนที่ค้างเป็นของฟาร์ม ไม่หายตอนสลับบ่อ */
    const res = Ponds.switchTo(state, i, live); if (!res) { c.equip = (c.equip || []).concat(farmEq); return; }
    { const own = (c.equip || []).filter((e) => !FARM_EQ(e)), old = (c.equip || []).filter(FARM_EQ); old.forEach((e) => moveXZ(e, ox, oz));   /* ของบ่อพักเป็นของฟาร์ม ไม่ตามบ่อเลี้ยง (old = ค้างในบ่อจากเวอร์ชันก่อน) */ c.equip = own.concat(farmEq, old); }
    const other = s.recs[cur]; c.pond2 = { rai: other.cfg.rai, pe: other.cfg.system === 'pe', level: other.cfg.level, x: c.pond2.x, z: c.pond2.z, water: other.water };
    state.alMsg = carry;
    if (window.__p3Import) { window.__p3Import(null); window.__p3Import(res.floor); }
    state.pop = pondMem[i] || null; if (state.pop) { state.popSaved = null; state.massSaved = null; } window.__shrimpPop = state.pop; bioTick._fs = null; bioTick._kgT = 0; refreshSim._sw = null; state.costScope = i ? 'p2' : 'p1';
    const vx0 = ox, vz0 = oz; syncShift();
    if (window.__pondMode !== 'culture') window.__setPondMode('culture');
    state.pond = 'culture'; paintGame(); pmLabel(); if (window.__p3Tick) window.__p3Tick(0); refreshSim();
    catchUp(s.left[i] == null ? state.simSec : s.left[i], () => { if (window.__p3Glide) window.__p3Glide(((c.vs && c.vs.x) || 0) - vx0, ((c.vs && c.vs.z) || 0) - vz0); saveGame(true); toast('🧭 จัดการบ่อเลี้ยง ' + (i + 1) + ' • บ่อเลี้ยง ' + (cur + 1) + ' อยู่ด้านหลัง'); if (then) then(); });
  }
  function catchUp(from, done) {   /* เดินเวลาของบ่อที่เพิ่งกลับมา ทีละ 150 วิเกม (เท่ากับเล่นความเร็ว ×600) ; ของส่วนกลางเดินไปแล้ว จึงคืนค่าเดิมหลังคำนวณ */
    const c = state.cfg, now = state.simSec, idle = !(state.water > 0.01) && !state.pumps.culture && !state.pop && !state.popSaved;
    if (idle || now - from < 150) { done(); return; }
    const MAXS = 30 * 86400, STEP = 150; let t = Math.max(from, now - MAXS);
    const keep = JSON.stringify({ reservoir: c.reservoir, rwq: c.rwq, rbio: c.rbio, wasteLevel: c.wasteLevel }), res0 = JSON.parse(JSON.stringify(state.cost.res || {})), can0 = JSON.parse(JSON.stringify(state.cost.can || {})), hist0 = c.hist && c.hist.reservoir ? JSON.stringify(c.hist.reservoir) : null;
    let drawn = 0; const farmPumps = { reservoir: state.pumps.reservoir, resout: state.pumps.resout }; state.pumps.reservoir = null; state.pumps.resout = null;   /* ปั๊มของฟาร์ม (คลอง/ระบายบ่อพัก) เดินไปแล้ว ไม่เดินซ้ำ */
    const o = document.createElement('div'); o.id = 'catchBox'; o.style.cssText = 'position:absolute;inset:0;z-index:80;background:rgba(6,11,24,.75);display:flex;align-items:center;justify-content:center;color:#e8eefc;font-weight:800;text-align:center'; ($('stage') || document.body).appendChild(o);
    { const pw = $('parkWarn'); if (pw) pw.remove(); }
    window.__catchUp = true; const noSave0 = window.__noSave; window.__noSave = true; const t0 = t;
    const step = () => {
      const until = performance.now() + (document.hidden ? 700 : 80);
      try {
        while (t < now && performance.now() < until) {
          const dt = Math.min(STEP, now - t); t += dt; state.simSec = t; const lv = c.reservoir.level, pumping = !!state.pumps.culture;
          truckTick(dt); pumpTick(dt); if (pumping) drawn += Math.max(0, lv - c.reservoir.level);
          wkTick(); rainTick(dt); overflowTick(dt); equipTick(dt); autoFeedTick(); boatTick(dt); tankTick(dt); ptankTick(dt); chemTick(dt); bioTick(dt); shrimpTick(dt); phSample(); jrTick(); if (window.__p3Tick) window.__p3Tick(dt);
        }
      } catch (e) { console.error(e); t = now; }
      state.simSec = t; o.textContent = '⏳ กำลังคำนวณเวลาที่ผ่านไปของบ่อนี้ ' + Math.round((t - t0) / Math.max(1, now - t0) * 100) + '%';
      if (t < now) { setTimeout(step, 0); return; }
      const k = JSON.parse(keep);
      [['res', res0], ['can', can0]].forEach(([key, v0]) => { const v = state.cost[key]; if (!v) return; ['kwh', 'fuelL', 'matBaht', 'micBaht'].forEach((q) => { const d = (v[q] || 0) - (v0[q] || 0); if (d > 0) state.cost[q] = Math.max(0, (state.cost[q] || 0) - d); }); state.cost[key] = v0; });
      Object.assign(state.pumps, farmPumps); Object.assign(c, k); c.reservoir.level = Math.max(0, k.reservoir.level - drawn);
      if (hist0) c.hist.reservoir = JSON.parse(hist0);
      window.__catchUp = false; window.__noSave = noSave0; o.remove(); lastT = performance.now(); refreshSim(); done();
    };
    step();
  }
  /* เตือนบ่อที่พัก (คุณต้นเลือกข้อ ข 2027-01-02) : ทุก 1 ชม.เกม ประมาณ DO / แอมโมเนียของบ่อที่ไม่ได้ดู บน "สำเนา" ค่าน้ำ ไม่เขียนทับเซฟ ไม่แตะตัวกุ้ง
     สมมติว่าเครื่องตีน้ำเปิด/ปิดเท่าตอนออกจากบ่อ และกุ้งใช้ออกซิเจน/ขับของเสียเท่าเดิม → เป็นค่าประมาณ */
  let parked = null;
  function parkedCheck() {
    const c = state.cfg, st = c && c.pondStore; if (!st || !c.pond2 || !window.Bio || window.__spectate || window.__mission || window.__catchUp) { parked = null; return; }
    const i = 1 - st.active, r = st.recs[i], from = st.left && st.left[i];
    if (!r || from == null || !r.stocked || !(r.water > 0.05) || !r.cfg.bio || !r.cfg.wq || (r.cfg.shr && r.cfg.shr.alive === 0)) { parked = null; return; }
    if (!parked || parked.r !== r || parked.from !== from) parked = { r, from, t: Math.max(from, state.simSec - 2 * 86400), bio: JSON.parse(JSON.stringify(r.cfg.bio)), wq: JSON.parse(JSON.stringify(r.cfg.wq)), lv: 0, warnAt: -1e12 };
    const f = parked, pc = r.cfg, depth = r.water, area = pc.rai * 1600, VL = area * depth * 1000, sh = pc.shr || {};
    let aerKw = 0; (pc.equip || []).forEach((e) => { if (e.type === 'aerator' && e.on && e.pond !== 'reservoir') aerKw += aerKwOf(e); });
    let n = 0;
    while (state.simSec - f.t >= 3600 && n++ < 12) {
      f.t += 3600;
      const hrs = (6 * 3600 + f.t) / 3600, wx = wxGame(c, hrs), w = f.wq, T = wTc(c), wind = (c.wind && c.wind.sp) || 0;
      const res = Bio.step(f.bio, { T, par: Bio.parFromSw(wx.sw), sal: w.sal, pH: wqPH(w.alk, w.ct, w.sal), depth, area, wind, aerKw, decompG: 0, floorOrgGm2: 0, mud: pc.sludge, bacillus: (w.mic && w.mic.bacillus) || 0, hour: hrs % 24, shrimpKgRai: 0, shrimpO2: (sh.o2 || 0) * 3600 / VL, shrimpTan: (sh.tan || 0) * 3600 / VL, shrimpDet: (sh.det || 0) * 1000 * 0.4 * 3600 / VL, shrimpPo4: (sh.det || 0) * 1000 * 0.065 * 3600 / VL }, 3600);
      w.ct = Math.max(1e-6, w.ct + res.dCt); w.alk = alkStep(w.alk, res.dAlk); co2Exchange(w, 3600, depth, windKLd(wind) * aerCo2Mult(aerKw, area));
      const v = Bio.view(f.bio, { T, pH: wqPH(w.alk, w.ct, w.sal), sal: w.sal, depth }), lv = v.do < 2 ? 2 : v.do < 3 || (v.tan || 0) >= 2 ? 1 : 0;
      if (lv && (lv > f.lv || f.t - f.warnAt >= 12 * 3600)) { f.warnAt = f.t; f.lv = lv; parkedWarn(i, lv, v); return; }
      if (!lv) f.lv = 0;
    }
  }
  function parkedWarn(i, lv, v) {
    { const old = $('parkWarn'); if (old) old.remove(); }
    const why = []; if (v.do < 3) why.push('ออกซิเจน DO ประมาณ ' + v.do.toFixed(1) + ' มก./ล.'); if ((v.tan || 0) >= 2) why.push('แอมโมเนียรวม TAN ประมาณ ' + v.tan.toFixed(2) + ' มก./ล.');
    if (lv >= 2) setSpeed(0);
    const o = document.createElement('div'); o.id = 'parkWarn'; o.className = 'modal'; o.style.zIndex = '70';
    const card = document.createElement('div'); card.className = 'card'; card.style.maxWidth = '340px';
    const t = document.createElement('div'); t.className = 'card-t'; t.textContent = (lv >= 2 ? '🚨' : '⚠️') + ' บ่อเลี้ยง ' + (i + 1) + ' (บ่อที่ไม่ได้ดู)';
    const m = document.createElement('div'); m.style.margin = '8px 0 12px'; m.textContent = why.join(' • ') + (lv >= 2 ? ' — หยุดเวลาให้แล้ว รีบไปดูครับ' : ' — ควรไปตรวจครับ');
    const go = document.createElement('button'); go.type = 'button'; go.className = 'btn primary'; go.textContent = 'ไปบ่อเลี้ยง ' + (i + 1); go.addEventListener('click', () => { o.remove(); switchPond(i); });
    const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'btn ghost'; ok.textContent = 'รับทราบ'; ok.style.marginLeft = '8px'; ok.addEventListener('click', () => o.remove());
    card.append(t, m, go, ok); o.appendChild(card); ($('stage') || document.body).appendChild(o);
  }
  window.__parkedCheck = parkedCheck;
  /* บ่อเลี้ยง 2 : การ์ดจัดการ เลิกใช้ เปลี่ยนเป็นสลับทั้งหน้าจอ */
  window.__openPondPick = () => {   // หน้าต่างเลือกบ่อที่จะจัดการ
    let o = document.getElementById('pmPick'); if (o) o.remove(); o = document.createElement('div'); o.id = 'pmPick'; o.style.cssText = 'position:absolute;inset:0;z-index:60;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center';
    const box = document.createElement('div'); box.style.cssText = 'background:#101a33;border:1px solid #2b3a63;border-radius:14px;padding:16px;min-width:260px;max-width:88vw;color:#e8eefc'; const h = document.createElement('div'); h.textContent = '🧭 เลือกบ่อที่จะจัดการ'; h.style.cssText = 'font-weight:800;margin-bottom:10px'; box.appendChild(h);
    const p2 = state.cfg && state.cfg.pond2, on_ = (k) => (k === 'pond2' ? window.__pondMode === 'culture' && curPond() === 1 : k === 'culture' && p2 ? window.__pondMode === 'culture' && curPond() === 0 : window.__pondMode === k); [['canal', '① คลอง (แหล่งน้ำธรรมชาติ)'], ['reservoir', '② บ่อพัก'], ['culture', p2 ? '③ บ่อเลี้ยง 1' : '③ บ่อเลี้ยง']].concat(p2 ? [['pond2', '③ บ่อเลี้ยง 2']] : []).forEach(([k, lb]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'fchip' + (on_(k) ? ' on' : ''); b.style.cssText = 'display:block;width:100%;margin:6px 0;text-align:left'; b.textContent = lb; b.addEventListener('click', () => { o.remove(); if (p2 && (k === 'pond2' || k === 'culture')) switchPond(k === 'pond2' ? 1 : 0, () => window.__setPondMode('culture')); else window.__setPondMode(k); }); box.appendChild(b); });
    if (p2 && !window.__spectate) { const b = document.createElement('button'); b.type = 'button'; b.className = 'fchip'; b.style.cssText = 'display:block;width:100%;margin:6px 0;text-align:left'; b.textContent = '⚙️ แก้ชนิด / ระดับน้ำ / ขนาดบ่อ 2'; b.addEventListener('click', () => { o.remove(); openAddPond(); }); box.appendChild(b); }
    { const h2 = document.createElement('div'); h2.textContent = '📍 ย้ายกล้องไปดู'; h2.style.cssText = 'font-weight:800;margin:12px 0 4px;font-size:13px;opacity:.85'; box.appendChild(h2);
      [['shed', '🏭 โรงคัดกุ้ง'], ['warehouse', '📦 โกดังอาหาร']].forEach(([k, lb]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'fchip'; b.style.cssText = 'display:block;width:100%;margin:6px 0;text-align:left'; b.textContent = lb; b.addEventListener('click', () => { o.remove(); if (!(window.__p3FocusSpot && window.__p3FocusSpot(k))) toast('ยังโหลดโมเดลไม่เสร็จ ลองอีกครั้งครับ'); }); box.appendChild(b); }); }   // ย้ายกล้องไปโรงคัด/โกดัง (ไม่เปลี่ยนโหมดบ่อ)
    const x = document.createElement('button'); x.type = 'button'; x.className = 'btn ghost'; x.textContent = 'ปิด'; x.style.marginTop = '6px'; x.addEventListener('click', () => o.remove()); box.appendChild(x); o.appendChild(box); o.addEventListener('click', (e) => { if (e.target === o) o.remove(); }); ($('stage') || document.body).appendChild(o);   /* ใส่ใน #stage เพื่อหมุนตามเกมบนมือถือแนวตั้ง */
  };
  qsa('.pond', $('pondTabs')).forEach((b) => b.addEventListener('click', () => selectPond(b.dataset.pond)));
  qsa('.node', $('scene')).forEach((g) => g.addEventListener('click', () => { selectPond(g.dataset.pond); if (g.dataset.pond === 'culture' && window.__openPond3d) window.__openPond3d(); }));

  // ===== โหมดจับกุ้ง ก้อนที่ 1 (เจ้าของกำหนดโฟล 2026-12-20): เช็กลิสต์ไทม์ไลน์ — เกณฑ์เปิด → ติดต่อแพ (ผู้เล่นกรอกราคา แพนัดเวลาแบบสุ่ม) → ติดต่อทีมลาก (ผู้เล่นกรอกค่าทีม) ; ขั้นสูบน้ำ/ลาก/โรงคัด/สรุป ยังไม่สร้าง
  // การติดต่อเป็นหน้าที่ผู้เล่นเสมอ (ไม่มี Auto) ; ข้อมูลเก็บใน state.cfg.harvest → เซฟเกม
  const HV_MIN_KG = 300, HV_MIN_AGE = 7, HV_APPT_HOURS = [6, 9, 17];   // เวลากลางวัน จะได้เห็นภาพตอนจับชัด (เจ้าของสั่ง 2026-12-20)
  const hvData = () => (state.cfg.harvest || (state.cfg.harvest = {}));
  const hvNow = () => 6 * 3600 + (state.simSec || 0);
  const hvWhen = (abs) => { const d = Math.floor(abs / 86400) - Math.floor(hvNow() / 86400), h = Math.floor((abs % 86400) / 3600), mm = Math.floor((abs % 3600) / 60); return (d === 0 ? 'วันนี้' : d === 1 ? 'พรุ่งนี้' : d > 1 ? 'อีก ' + d + ' วัน' : 'เลยมาแล้ว') + ' เวลา ' + String(h).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ' น.'; };
  function hvPond() { let kg = 0, g = 0; try { const pop = window.__shrimpPop || state.pop; if (state.stocked && pop && window.Shrimp) { const sm = Shrimp.summary(pop); kg = sm.biomassKg || 0; g = sm.mean || 0; } } catch (e) { /* ข้าม */ } const age = state.stocked && state.pop ? Math.max(0, Math.floor((state.simSec - (state.pop.t0 || 0)) / 86400)) : 0; return { kg, g, age, ok: kg >= HV_MIN_KG && age > HV_MIN_AGE, loaded: !!state.pop && !state.popSaved }; }   // loaded = ประชากรกุ้งจากเซฟโหลดเสร็จแล้ว (ยังไม่โหลด = kg 0 ห้ามตัดสินว่าบ่อหมด)
  function hvApptTime() { const hr = HV_APPT_HOURS[Math.floor(Math.random() * HV_APPT_HOURS.length)]; let t = Math.floor(hvNow() / 86400) * 86400 + hr * 3600; while (t < hvNow() + 6 * 3600) t += 86400; return t; }
  // ===== เครื่องสูบจับกุ้ง (เจ้าของสั่ง 2026-12-20): โหมดรอจับ → แตะเครื่องสูบ → ติดเครื่อง/ปิดเครื่อง + คันเร่ง ≤100% ; ท่อ 12 นิ้ว เครื่อง 185 แรงม้า
  // ค่าประมาณ: ที่ 100% สูบ ~1,000 ลบ.ม./ชม. (ท่อ 12" ความเร็วน้ำ ~3.8 ม./วิ) ; อัตราไหลแปรตามคันเร่ง ; ดีเซล ≈ 4 + 28×คันเร่ง³ ลิตร/ชม. (กำลังแปรตามรอบยกกำลังสาม)
  const HV_Q_MAX = 1000, HV_MIN_WATER = 0, HV_PART_FLOOR = 0.5;   // สูบได้จนแห้ง (เจ้าของสั่ง) — หลุมจับลึกกว่าก้นบ่อ ยังมีน้ำขังให้กุ้งรวมตัว
  Object.defineProperty(window, '__p3Harvest', { configurable: true, get: () => !!(state.cfg && state.cfg.harvest && state.cfg.harvest.started && !state.cfg.harvest.part) });
  /* หลังจับกุ้ง/ระหว่างฉีดเลน : ยังแสดงพื้นบ่อจริง (เลน ตะกอน) ไม่ใช่พื้นเกลี้ยง (เจ้าของแจ้ง 2026-12-30) */
  Object.defineProperty(window, '__p3Bed', { configurable: true, get: () => { const c = state.cfg; return !!(c && !state.stocked && (c.flush || ((c.harvestLog || []).length && state.water <= 0.15))); } });
  const hvActive = () => !!(state.stocked && state.cfg && state.cfg.harvest && state.cfg.harvest.tow && window.__harvestModeOn && !window.__spectate);
  const hvTubSum = () => ((state.cfg && state.cfg.harvest && state.cfg.harvest.tubs) || []).reduce((a, b) => a + b, 0);
  const HV_DRY = 0.05, HV_LOW_HAUL = 100, HV_CLEAN_SEC = 10 * 60;   // น้ำแห้ง (ม.) • อวนล่าสุดได้ไม่เกินนี้ = หยุดลาก รอจับก้นบ่อ (กก.) • เวลาทีมคัดเก็บของ/ล้างโรงคัด (เวลาเกม)
  // รอน้ำแห้ง (เจ้าของสั่ง 2026-12-20): ลากอวนล่าสุดได้น้อย หรือบ่อไม่เหลือกุ้งแล้วแต่น้ำยังไม่แห้ง
  const hvWaitDry = () => { const h = state.cfg && state.cfg.harvest; if (!h || (h.phase || 'idle') !== 'idle' || h.haul || !(h.hauls || []).length || !(state.water > HV_DRY)) return false; const p = hvPond(); return !!h.final || (p.loaded && !(p.kg > 0.5)); };
  const hvHaulWait = () => { const h = state.cfg && state.cfg.harvest; if (!h || (window.__p3DR && window.__p3DR.on)) return false; return !!(h.haul || h.phase === 'done' || (hvWaitDry() && h.pump && h.pump.on) || h.phase === 'loading' || h.phase === 'unloading' || (h.hauls && !(h.onBank > 0.5) && !(h.carry > 0.5) && (h.phase || 'idle') === 'idle' && hvTubSum() > 0.5)); };   // กำลังรอกิจกรรมและไม่ได้อยู่บนรถ → เร่งได้ ×60 (เจ้าของสั่ง 2026-12-20)
  const hvSpeedLimit = () => (hvActive() && hvWaitDry() ? 600 : hvActive() && (hvHaulWait() || (state.cfg.harvest.appt && hvNow() >= state.cfg.harvest.appt)) ? 60 : 0);   // ถึงเวลานัดแพ: เลือกได้ ×1 / ×60 ; สถานะรอจับก้นบ่อ (รอน้ำแห้ง): ได้ถึง ×600 (เจ้าของสั่ง 2026-12-20) ; 0 = ไม่จำกัด
  const hvArea = () => (Number(state.cfg.rai) || 1.5) * 1600 * Math.min(1, Math.max(0.25, state.water / 0.6));   // พื้นบ่อลาด 60 ซม. → น้ำต่ำ ผิวน้ำแคบลง
  Object.defineProperty(window, '__p3HvFx', { configurable: true, get: () => { const f = state.cfg && state.cfg.flush; if (f && f.drain) return { on: true, thr: 0.45, playing: state.speed > 0 }; const h = state.cfg && state.cfg.harvest, q = h && h.pump; return { on: !!(q && q.on && hvActive()), thr: q ? q.thr : 0, playing: state.speed > 0 }; } });   // ให้ภาพ 3 มิติวาดน้ำพุ่ง/ควัน/ฟันเฟืองตามคันเร่ง
  const hvPumpState = () => { const h = hvData(); return h.pump || (h.pump = { on: false, thr: 0.7 }); };
  // ติดเครื่องครั้งแรกแล้ว = หยุดกิจกรรมการเลี้ยง (เจ้าของสั่ง 2026-12-20): ไม่แสดงข้อมูลกุ้ง/น้ำ, หยุดคำนวณค่าน้ำ/ให้อาหาร, คลังเหลือแค่เสาไฟ, เครื่องลอยน้ำเก็บเข้าคลังเองเมื่อน้ำตื้นเกินลอย
  const hvStarted = () => hvActive() && !!state.cfg.harvest.started && !state.cfg.harvest.part;
  const HV_FLOAT_MIN = 0.3;   // ความลึกขั้นต่ำ (ม.) ที่เครื่องตีน้ำ/เครื่องหว่านยังลอยได้ — ค่าประมาณ
  function hvStoreFloats() {
    const c = state.cfg; if (!c || !c.equip || !window.__p3Floor) return; const yw = -3 + state.water, gone = [];
    c.equip = c.equip.filter((e) => { if ((e.type !== 'aerator' && e.type !== 'feeder') || e.pond === 'reservoir' || yw - window.__p3Floor(e.x, e.z).y >= HV_FLOAT_MIN) return true; gone.push(EQ_KINDS[e.type].name); if (eqSel === e.id) { eqSel = null; $('eqCard').hidden = true; selPush(); } return false; });
    if (gone.length) { log('น้ำตื้นเกินลอย — เก็บเข้าคลังอัตโนมัติ ' + gone.length + ' เครื่อง'); toast('💧 น้ำตื้นแล้ว เก็บเครื่องลอยน้ำ ' + gone.length + ' เครื่องเข้าคลังให้'); refreshSim(); if (window.__p3Refresh) window.__p3Refresh(); }
  }
  { const st = document.createElement('style'), msg = 'content:"🎣 โหมดจับกุ้ง — หยุดกิจกรรมการเลี้ยงแล้ว ไม่แสดงข้อมูล";display:block;padding:18px 10px;text-align:center;font-weight:800;';
    st.textContent = 'body.hv-run #p-water > *, body.hv-run #p-shrimp > *, body.hv-run #bioRows, body.hv-run #bioNote, body.hv-run #bioHeadX { display: none !important; } body.hv-run #p-water::before, body.hv-run #p-shrimp::before { ' + msg + ' } body.hv-run #bioBox .card::after { ' + msg + ' } body.hv-run #hungerChip, body.hv-run [data-fm]:not([data-fm="floor"]):not([data-fm="off"]), body.hv-run [data-act="feed"], body.hv-run [data-act="testwater"], body.hv-run [data-act="tray"], body.hv-run [data-act="sample"] { display: none !important; }'; document.head.appendChild(st); }
  setInterval(() => { const on = hvStarted(), quiet = on || !!(hvActive() && state.cfg.harvest.appt && hvNow() >= state.cfg.harvest.appt); document.body.classList.toggle('hv-quiet', quiet); if (!!window.__hvNoAlert !== quiet) { window.__hvNoAlert = quiet; riskRender(); }   /* ถึงเวลานัดแพ = ปิดการแจ้งเตือนทั้งหมด (เจ้าของสั่ง 2026-12-20) */ document.body.classList.toggle('hv-run', on); if (on) { hvStoreFloats(); hvMudInfo(); } else { const m = $('hvMud'); if (m) m.remove(); } }, 1000);
  function hvMudInfo() {   // ปริมาณเลน/ตะกอนบนพื้นบ่อ (กก.) ใต้คำอธิบายสีของ "ภาพรวมพื้นบ่อ" (เจ้าของสั่ง: จับเสร็จน้ำแห้ง ต้องเห็นแนวเลนและปริมาณ)
    const fl = $('floorLeg'), st = window.__p3FloorStat ? window.__p3FloorStat() : null; if (!fl || fl.hidden || !st) return; let m = $('hvMud'); if (!m) { m = document.createElement('small'); m.id = 'hvMud'; m.style.cssText = 'display:block;font-weight:800;margin-top:4px'; fl.appendChild(m); }
    const kg = (g) => (g / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 }); m.textContent = 'บนพื้นบ่อ: น้ำตาล ' + kg(st.brownG + st.pelletG) + ' กก. • ดำ ' + kg(st.blackG) + ' กก. • เทา ' + kg(st.grayG) + ' กก. • ขาว ' + kg(st.whiteG) + ' กก.';
  }
  // เตือนภัยแล้วหยุดเกมอัตโนมัติ (เจ้าของเลือก 2026-12-20 — กุ้งตายยกบ่อโดยผู้เล่นไม่รู้ตัวตอนเร่ง ×600): ออกซิเจนวิกฤต / ตายหมู่ / แอมโมเนียระดับ 3+ ; เตือนซ้ำเมื่อหายไปเกิน 6 ชม.เกมแล้วกลับมา
  const dangerSeen = {};
  function dangerBox(list) {
    let o = document.getElementById('dangerBox'); if (o) o.remove(); o = document.createElement('div'); o.id = 'dangerBox'; o.style.cssText = 'position:absolute;inset:0;z-index:75;background:rgba(60,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px';
    const el = (tag, css, txt) => { const x = document.createElement(tag); if (css) x.style.cssText = css; if (txt != null) x.textContent = txt; return x; };
    const box = el('div', 'background:#1a0f16;border:3px solid #ef4444;border-radius:16px;padding:18px;max-width:420px;width:100%;color:#fff;max-height:100%;overflow:auto');
    box.appendChild(el('div', 'font-size:19px;font-weight:900;color:#fca5a5;margin-bottom:8px', '🔴 อันตราย — กุ้งเสี่ยงตายยกบ่อ'));
    box.appendChild(el('div', 'font-weight:700;margin-bottom:8px', 'หยุดเกมให้แล้ว แก้ก่อนเดินเวลาต่อ'));
    list.forEach((t) => box.appendChild(el('div', 'margin:3px 0', '• ' + t)));
    box.appendChild(el('div', 'font-size:13px;opacity:.85;margin-top:10px', 'ลองทำ: เปิดเครื่องตีน้ำเพิ่ม • หยุดหรือลดอาหาร • ถ่ายน้ำบางส่วน • ดูแถว "เหตุการณ์ตายหมู่ล่าสุด" ในหน้าต่างกุ้ง'));
    const b = el('button', 'margin-top:12px;width:100%', 'รับทราบ'); b.type = 'button'; b.className = 'btn'; b.addEventListener('click', () => o.remove()); box.appendChild(b); o.appendChild(box); ($('stage') || document.body).appendChild(o);
  }
  setInterval(() => {
    if (!state.started || window.__spectate || !(state.speed > 0) || window.__hvNoAlert || !riskRes) return;
    const hit = riskRes.R.map((q) => q[1]).filter((t) => /^ออกซิเจนต่ำมาก|^เพิ่งเกิดกุ้งตายหมู่|^แอมโมเนีย.*ระดับ [34]/.test(t)); let fresh = false;
    hit.forEach((t) => { const k = t.slice(0, 8), last = dangerSeen[k]; if (last == null || state.simSec - last > 6 * 3600) fresh = true; dangerSeen[k] = state.simSec; });
    if (fresh) { setSpeed(0); log('⚠️ หยุดเกมอัตโนมัติ: ' + hit.join(' • ')); dangerBox(hit); }
  }, 500);
  function hvPumpTick(dt) {
    const lim = hvSpeedLimit(); if (lim && state.speed > lim) { setSpeed(lim); toast('⏰ ถึงเวลานัดแพแล้ว เร่งได้แค่ ×' + lim); }
    if (!hvActive() || !(dt > 0)) return; const q = state.cfg.harvest.pump; if (!q || !q.on) return;
    const floor = state.cfg.harvest.part ? Math.min(state.water, HV_PART_FLOOR) : HV_MIN_WATER; state.water = Math.max(floor, state.water - (HV_Q_MAX * q.thr * dt / 3600) / hvArea()); if (state.cfg.harvest.part && state.water <= HV_PART_FLOOR + 1e-6) { q.on = false; log('เครื่องสูบดับเอง: พาเชียนไม่สูบแห้ง น้ำเหลือ ' + state.water.toFixed(2) + ' ม.'); toast('💧 ดับเครื่องสูบแล้ว พาเชียนไม่สูบแห้ง'); return; }
    state.cost.fuelL = (state.cost.fuelL || 0) + (4 + 28 * q.thr * q.thr * q.thr) * dt / 3600;
    if (state.water <= HV_MIN_WATER + 1e-6) { q.on = false; log('เครื่องสูบจับกุ้งดับเอง: สูบแห้งแล้ว เหลือน้ำขังในหลุมจับ'); toast('💧 สูบแห้งแล้ว กุ้งรวมอยู่ที่หลุมจับ'); }
  }
  function hvDensity() {   // ความหนาแน่นต่อปริมาตรน้ำที่เหลือ — โชว์ให้เห็นว่าแน่นขึ้นเมื่อน้ำลด
    try { const sm = Shrimp.summary(window.__shrimpPop || state.pop), pop = window.__shrimpPop || state.pop, vol = Math.max(5, state.water * hvArea()); if (!state.cfg.harvest.started) return ''; return '🦐 โหมดจับ: หยุดกินอาหาร/ลอกคราบ'; } catch (e) { return ''; }
  }
  function openHvPump() {
    hvCloseOthers(); let o = document.getElementById('hvPumpBox'); if (o) o.remove(); o = document.createElement('div'); o.id = 'hvPumpBox'; o.style.cssText = 'position:absolute;right:12px;bottom:165px;z-index:57;width:300px;max-width:86vw;background:rgba(16,26,51,.96);border:1px solid #2b3a63;border-radius:14px;padding:14px;color:#e8eefc;max-height:calc(100% - 230px);overflow:auto';   // ยกขึ้นพ้นแถวปุ่มด้านล่าง (เจ้าของแจ้ง: ทับปุ่ม)
    const el = (tag, css, txt) => { const x = document.createElement(tag); if (css) x.style.cssText = css; if (txt != null) x.textContent = txt; return x; };
    o.appendChild(el('div', 'font-weight:800', '🚰 เครื่องสูบน้ำจับกุ้ง')); o.appendChild(el('div', 'font-size:12px;opacity:.75;margin-bottom:8px', 'ท่อ 12 นิ้ว • เครื่องยนต์ดีเซล 185 แรงม้า'));
    const stat = el('div', 'font-size:13px;line-height:1.7;margin-bottom:8px'); o.appendChild(stat);
    const row = el('div', 'display:flex;gap:8px'), on = el('button', 'flex:1', '▶ ติดเครื่อง'), off = el('button', 'flex:1', '⏹ ปิดเครื่อง'); on.type = off.type = 'button'; on.className = 'btn'; off.className = 'btn ghost'; row.append(on, off); o.appendChild(row);
    const tl = el('div', 'margin-top:10px;font-weight:700'), sl = el('input', 'width:100%'); sl.type = 'range'; sl.min = '10'; sl.max = '100'; sl.step = '5'; sl.value = String(Math.round(hvPumpState().thr * 100)); sl.style.flex = '1'; sl.style.minWidth = '0';
    const thrRow = el('div', 'display:flex;gap:8px;align-items:center'), mkStep = (txt, d) => { const b = el('button', 'flex:none;min-width:44px;font-size:18px;font-weight:800', txt); b.type = 'button'; b.className = 'btn small ghost'; b.addEventListener('click', () => { const v = Math.max(10, Math.min(100, Math.round(hvPumpState().thr * 100) + d)); hvPumpState().thr = v / 100; sl.value = String(v); paint(); }); return b; }; thrRow.append(mkStep('−', -10), sl, mkStep('+', 10)); o.append(tl, thrRow);
    const al = el('label', 'display:flex;gap:8px;align-items:center;margin-top:8px;font-size:13px'), ab = el('input'); ab.type = 'checkbox'; ab.checked = !!hvData().auto; al.append(ab, document.createTextNode('Auto (ให้เกมจัดการ) — หลังเวลานัดเร่งเกมได้ ×2')); o.appendChild(al);
    const cl = el('button', 'margin-top:8px;width:100%', 'ปิดหน้าต่าง'); cl.type = 'button'; cl.className = 'btn small ghost'; o.appendChild(cl);
    const paint = () => { if (!o.isConnected || !hvActive()) { clearInterval(tm); o.remove(); return; } const q = hvPumpState(), flow = HV_Q_MAX * q.thr, fuel = 4 + 28 * Math.pow(q.thr, 3), vol = Math.max(0, state.water - HV_MIN_WATER) * (Number(state.cfg.rai) || 1.5) * 1600, hrs = vol / flow;
      stat.textContent = ''; [(q.on ? '🟢 เครื่องทำงาน' : '⚪ ดับเครื่อง'), '💧 น้ำในบ่อ ' + state.water.toFixed(2) + ' ม.', 'สูบ ' + Math.round(flow).toLocaleString('en-US') + ' ลบ.ม./ชม. • ดีเซล ~' + fuel.toFixed(1) + ' ลิตร/ชม.', vol > 0 ? 'ถึงก้นบ่ออีกราว ' + hrs.toFixed(1) + ' ชม. (เวลาเกม)' : 'สูบแห้งแล้ว เหลือน้ำขังในหลุมจับ', hvDensity()].forEach((t) => { if (t) stat.appendChild(el('div', '', t)); });
      tl.textContent = 'คันเร่ง ' + Math.round(q.thr * 100) + '%'; on.disabled = q.on || state.water <= HV_MIN_WATER + 1e-6; off.disabled = !q.on; on.style.opacity = on.disabled ? '.4' : ''; off.style.opacity = off.disabled ? '.4' : ''; };   // ปุ่มที่กดไม่ได้จางลงให้เห็นชัด
    on.addEventListener('click', () => { hvData().started = true; hvPumpState().on = true; log('ติดเครื่องสูบจับกุ้ง'); saveGame(true); paint(); });
    off.addEventListener('click', () => { hvPumpState().on = false; log('ปิดเครื่องสูบจับกุ้ง'); saveGame(true); paint(); });
    sl.addEventListener('input', () => { hvPumpState().thr = Number(sl.value) / 100; paint(); });
    ab.addEventListener('change', () => { hvData().auto = ab.checked; saveGame(true); paint(); });
    cl.addEventListener('click', () => { clearInterval(tm); o.remove(); });
    ($('stage') || document.body).appendChild(o); const tm = setInterval(paint, 500); paint();
    // แตะที่ว่างบนหน้าจอ = ปิดหน้าต่าง (เหมือนกดปุ่มปิด) ; ลากเพื่อหมุนมุมกล้องไม่ปิด
    const born = Date.now(); let down = null; const onDown = (e) => { down = [e.clientX, e.clientY]; }, onUp = (e) => { if (!o.isConnected) { unbind(); return; } if (o.contains(e.target) || Date.now() - born < 400 || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 10) return; unbind(); clearInterval(tm); o.remove(); }, unbind = () => { document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('pointerup', onUp, true); }; document.addEventListener('pointerdown', onDown, true); document.addEventListener('pointerup', onUp, true);
  }
  // ทีมงานมาตามเวลา: ทีมลากตามเวลาที่แจ้ง ; ทีมคัด + รถห้องเย็น (≤3 ตัน = 6 ล้อ, เกิน = 10 ล้อ) + ถังน็อคน้ำเย็น ตามเวลานัดแพ
  const hvSaid = {}; let hvBye = false;   // hvBye = จบรอบแล้ว ให้รถทีมคัด/ห้องเย็นขับกลับ
  // ===== จบรอบจับ → ล้างกุ้งรุ่นเก่า กลับเป็น "กำลังเตรียมบ่อ" (เจ้าของสั่ง 2026-12-20) ; กุ้งที่ลงใหม่หลังปิดรอบไม่โดน =====
  setInterval(() => {
    const c = state.cfg; if (!c || window.__spectate || !state.stocked || hvActive() || c.harvest) return; const last = (c.harvestLog || [])[(c.harvestLog || []).length - 1];
    const old = state.pop || state.popSaved; if (!last || ((old && old.t0) || 0) + 6 * 3600 >= last.at) return;
    cropClose(); if (state.pop) { window.__shrimpPop = state.pop; hvRemove(1); }
    state.pop = null; state.popSaved = null; state.massSaved = null; window.__shrimpPop = null; state.stocked = false; c.prep = {}; c.shr = null; c.stockPlan = null; c.stockPl = null; c.stockPlAsked = 0; c.trucks = []; saveGame(true); refreshSim(); log('🏗️ จบครอปแล้ว เริ่มเตรียมบ่อรุ่นใหม่');
  }, 1000);
  // ===== เริ่มครอปใหม่ (เจ้าของสั่ง 2026-12-20): ต้นทุนบนแผงเริ่มนับ 0 + ล้างตั้งเวลาแจ้งเตือน ; ยอดสะสมจริงใน state.cost ไม่ลบ (แสดงเป็นส่วนต่างจาก c.viewBase) =====
  setInterval(() => {
    const c = state.cfg; if (!c || window.__spectate || state.stocked || c.harvest || !(c.harvestLog || []).length || c.viewN === c.harvestLog.length) return;
    c.viewN = c.harvestLog.length; const b = JSON.parse(JSON.stringify(state.cost || {})); delete b.plLog; c.viewBase = b; state.cost.plLog = []; c.alarms = []; state.alMsg = null; saveGame(true); refreshSim(); log('🆕 เริ่มครอปใหม่: ต้นทุนและตั้งเวลาแจ้งเตือนเริ่มนับใหม่');
  }, 1000);
  /* ===== ต้นทุนแยก บ่อ 1 / บ่อ 2 / ฟาร์ม (เฉพาะตอนมี 2 บ่อ ; คุณต้นเคาะ 2027-01-02) : ฟาร์ม = คลอง + บ่อพัก (cost.can, cost.res) + ของส่วนกลาง (cost.farmBaht) ===== */
  function costScopeView(K, otherMode) {
    const pn = $('p-cost'); if (!pn) return; const p2 = state.cfg && state.cfg.pond2, multi = !!p2 && !otherMode; let bar = $('costScope'), farmRow = $('costFarmRow'), allRow = $('costAllRow');
    if (!bar) { if (!multi) return; bar = document.createElement('div'); bar.id = 'costScope'; bar.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 8px';
      [['p1', 'บ่อเลี้ยง 1'], ['p2', 'บ่อเลี้ยง 2'], ['farm', 'ต้นทุนฟาร์ม']].forEach(([k, lb]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'fchip'; b.dataset.cs = k; b.textContent = lb; b.addEventListener('click', () => { state.costScope = k; refreshSim(); }); bar.appendChild(b); });
      pn.insertBefore(bar, pn.children[1]);
      const mkRow = (id, text, cls, vid) => { const r = document.createElement('div'); r.id = id; r.className = cls; const a = document.createElement('span'); a.textContent = text; const v = document.createElement('b'); v.id = vid; r.append(a, v); return r; };
      const tot = $('costTotal').parentNode; farmRow = mkRow('costFarmRow', '🐦 ของส่วนกลาง (ไล่นก ฯลฯ)', 'kv', 'costFarmVal'); pn.insertBefore(farmRow, tot); allRow = mkRow('costAllRow', 'รวมต้นทุนทั้งฟาร์ม', 'kv total', 'costAllVal'); pn.insertBefore(allRow, tot.nextSibling); }
    const mine = [bar, farmRow, allRow];
    if (!multi) { mine.forEach((el) => { el.style.display = 'none'; }); if (!otherMode && pn._scoped) Array.from(pn.children).forEach((ch) => { if (mine.indexOf(ch) < 0) ch.style.display = ''; }); pn._scoped = false; return; }
    const act = state.cfg.pondStore ? state.cfg.pondStore.active : 0, sc = state.costScope || (act ? 'p2' : 'p1'), z = { kwh: 0, fuelL: 0, matBaht: 0, micBaht: 0 }, raw = state.cost || {}, R = raw.res || z, C = raw.can || z, fb = raw.farmBaht || 0;
    const kwhF = (R.kwh || 0) + (C.kwh || 0), fuelF = (R.fuelL || 0) + (C.fuelL || 0), matF = R.matBaht || 0, micF = R.micBaht || 0;
    const minus = (a, b) => Math.max(0, (a || 0) - (b || 0)), parts = (K_, own) => { const kr = own ? K_.res || z : z, kc = own ? K_.can || z : z, brine = K_.brineBaht || 0; return { kwh: minus(K_.kwh, (kr.kwh || 0) + (kc.kwh || 0)), fuel: minus(K_.fuelL, (kr.fuelL || 0) + (kc.fuelL || 0)), mat: minus(K_.matBaht, (kr.matBaht || 0) + brine), mic: minus(K_.micBaht, kr.micBaht), other: minus(K_.otherBaht, own ? K_.farmBaht : 0), brine, feed: K_.feedBaht || 0, feedKg: K_.feedKg || 0, pl: K_.plBaht || 0 }; };
    const sum = (t) => t.kwh * PRICE.kwh + t.fuel * PRICE.diesel + t.mat + t.mic + t.other + t.brine + t.feed + t.pl;
    let parked = { kwh: 0, fuel: 0, mat: 0, mic: 0, other: 0, brine: 0, feed: 0, feedKg: 0, pl: 0 };
    const store = state.cfg.pondStore, rec = store && store.recs[act ? 0 : 1];
    if (rec) { const base = rec.cfg.viewBase, bf = base ? Ponds.farmPart(base) : {}, o_ = {}; ['kwh', 'fuelL', 'matBaht', 'micBaht', 'otherBaht', 'brineBaht', 'feedBaht', 'feedKg', 'plBaht'].forEach((q) => { o_[q] = minus(rec.cost[q], base ? minus(base[q], bf[q]) : 0); }); parked = parts(o_, false); }
    else if (p2.cost) parked = parts(p2.cost, false);
    const here = parts(K, true), t1 = act ? parked : here, t2 = act ? here : parked;
    const sum1 = sum(t1), sum2 = sum(t2), sumF = kwhF * PRICE.kwh + fuelF * PRICE.diesel + matF + micF + fb;
    const put = (id, txt) => { $(id).textContent = txt; }, energy = (kwh, fuel) => { put('costElec', baht(kwh * PRICE.kwh) + ' (' + kwh.toFixed(1) + ' หน่วย)'); put('costFuel', baht(fuel * PRICE.diesel) + ' (' + fuel.toFixed(1) + ' ล.)'); };
    const pondRows = (t) => { energy(t.kwh, t.fuel); put('costPl', baht(t.pl)); put('costFeed', baht(t.feed) + ' (' + t.feedKg.toFixed(1) + ' กก.)'); put('costBrine', baht(t.brine)); put('costMat', baht(t.mat)); put('costMic', baht(t.mic)); put('costOther', baht(t.other)); put('costTotal', baht(sum(t))); };
    let show = null;
    if (sc === 'farm') { energy(kwhF, fuelF); put('costMat', baht(matF)); put('costMic', baht(micF)); put('costFarmVal', baht(fb)); put('costTotal', baht(sumF)); show = ['costElec', 'costFuel', 'costMat', 'costMic', 'costFarmVal', 'costTotal']; }
    else pondRows(sc === 'p2' ? t2 : t1);
    put('costAllVal', baht(sum1 + sum2 + sumF));
    const rows = show && show.map((id) => $(id).parentNode);
    Array.from(pn.children).forEach((ch, i) => { ch.style.display = !rows || i === 0 || ch === bar || ch === allRow || rows.indexOf(ch) >= 0 ? '' : 'none'; });
    if (sc !== 'farm') farmRow.style.display = 'none';
    Array.from(bar.children).forEach((b) => b.classList.toggle('on', b.dataset.cs === sc)); pn._scoped = true;
  }
  const costShown = () => { const sub = (a, b) => { const o = {}; Object.keys(a || {}).forEach((k) => { const v = a[k]; o[k] = typeof v === 'number' ? Math.max(0, v - ((b && b[k]) || 0)) : v && typeof v === 'object' && !Array.isArray(v) ? sub(v, b && b[k]) : v; }); return o; }; return sub(state.cost, state.cfg && state.cfg.viewBase); };
  // ===== หลังจับ: แก้รูปแบบการเลี้ยง/จำนวนปล่อยได้จากแผงกุ้ง ; ความเค็มตามน้ำบ่อพักตอนนี้ =====
  const newCropEdit = () => !!(window.__harvestModeOn && !window.__spectate && state.cfg && !state.stocked && !state.pop && (state.cfg.harvestLog || []).length && !(state.cfg.trucks || []).length);
  function cropEdit(key) {
    if (!(key === 'other' ? otherEdit() : newCropEdit())) return; const c = state.cfg; let o = document.getElementById('cropEditBox'); if (o) o.remove(); o = document.createElement('div'); o.id = 'cropEditBox'; o.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:59;width:320px;max-width:92vw;background:rgba(16,26,51,.98);border:1px solid #2b3a63;border-radius:16px;padding:14px;color:#e8eefc';
    const head = document.createElement('div'); head.style.cssText = 'font-weight:800;margin-bottom:8px'; head.textContent = { species: '🦐 รูปแบบการเลี้ยง', stock: '🦐 จำนวนที่จะปล่อย (ตัว)', level: '💧 ระดับน้ำที่ตั้งใจเลี้ยง (ม.)', other: '🧪 ค่าตรวจ/แรงงาน/อื่นๆ (บาท)' }[key]; o.appendChild(head);
    const inp = document.createElement(key === 'species' ? 'select' : 'input'); inp.style.cssText = 'width:100%;padding:8px;margin-bottom:8px;box-sizing:border-box'; const max = c.rai * 300000;
    if (key === 'species') { const mixOk = c.system === 'earth' && MIX_RAI.includes(c.rai) && !(c.rwq && c.rwq.sal >= 1); Array.from($('fSpecies').options).forEach((op) => { if (op.value !== 'mix' || mixOk) inp.add(new Option(op.text, op.value)); }); inp.value = c.species; }
    else { inp.type = 'number'; inp.value = key === 'stock' ? c.stock : key === 'level' ? c.level : Math.round(costShown().otherBaht || 0); if (key === 'level') inp.step = 0.1; }
    o.appendChild(inp);
    const btn = (txt, cls, fn) => { const x = document.createElement('button'); x.type = 'button'; x.className = cls; x.style.cssText = 'width:100%;margin-top:6px'; x.textContent = txt; x.addEventListener('click', fn); o.appendChild(x); };
    btn('✅ บันทึก', 'btn', () => {
      if (key === 'species') { if (inp.value !== 'vannamei' && inp.value !== c.species) { toast('🦐 ' + SP_SOON); return; } c.species = inp.value; $('fSpecies').value = inp.value; }
      else if (key === 'stock') { const n = Math.round(Number(inp.value)); if (!(n >= 100000 && n <= max)) { toast('ปล่อยได้ 100,000 – ' + fmt(max) + ' ตัว'); return; } c.stock = n; $('fStock').value = n; }
      else if (key === 'level') { const n = Math.round(Number(inp.value) * 10) / 10; if (!(n >= 0.8 && n <= 3)) { toast('ระดับน้ำ 0.8 – 3.0 ม. ครับ'); return; } c.level = n; $('fLevel').value = n; }
      else { const n = Math.round(Number(inp.value)); if (inp.value === '' || !(n >= 0)) { toast('ใส่ตัวเลข 0 ขึ้นไปครับ'); return; } state.cost.otherBaht = ((c.viewBase && c.viewBase.otherBaht) || 0) + n + (c.pond2 ? costShown().farmBaht || 0 : 0); log('✏️ แก้ค่าตรวจ/แรงงาน/อื่นๆ เป็น ' + n.toLocaleString('en-US') + ' บาท'); }
      o.remove(); saveGame(true); paintGame(); refreshSim();
    });
    btn('ยกเลิก', 'btn small ghost', () => o.remove()); ($('stage') || document.body).appendChild(o);
  }
  const otherEdit = () => !!(window.__harvestModeOn && !window.__spectate && state.cfg && state.started);
  const EDIT_ROWS = [['kvSpecies', 'species', newCropEdit], ['kvStock', 'stock', newCropEdit], ['kvLevel', 'level', newCropEdit], ['costOther', 'other', otherEdit]];
  EDIT_ROWS.forEach(([id, key]) => { const b = $(id); if (b) b.parentNode.addEventListener('click', () => cropEdit(key)); });
  setInterval(() => {   // แถวที่แก้ได้ = แถบแบบเดียวกับ "ลูกกุ้ง (ค่าลูกพันธุ์) ✏️ แตะเพื่อแก้ไข" (เจ้าของสั่ง 2026-12-20)
    const on = newCropEdit(), c = state.cfg;
    EDIT_ROWS.forEach(([id, , can]) => { const b = $(id); if (!b) return; const row = b.parentNode, yes = can(), lab = row.firstElementChild; row.classList.toggle('kv-edit', yes);
      let sm = lab.querySelector('small'); if (yes && !sm) { sm = document.createElement('small'); sm.textContent = ' ✏️ แตะเพื่อแก้ไข'; lab.appendChild(sm); } else if (!yes && sm) sm.remove(); });
    if (on && c.rwq) $('kvSalinity').textContent = c.rwq.sal.toFixed(1) + ' ppt (น้ำบ่อพัก)';
  }, 1000);
  // ===== ปุ่มเตรียมพื้นบ่อกลางบ่อ แบบเดอะซิม (เจ้าของสั่ง 2026-12-20): เลือกแล้วเมนูนั้นหายไป ; เอาน้ำเข้า = ซ่อนปุ่มทั้งหมด =====
  // ===== ฉีดเลนล้างบ่อ (เจ้าของสั่ง 2026-12-20): ทีมมากับรถกระบะ+เครื่องฉีดเลน 08:00 วันถัดไป ; ใช้น้ำบ่อพัก น้ำขังในบ่อเลี้ยง ต้องติดเครื่องดูดออก (หรือให้ทำงานเอง) =====
  // อัตราเป็นค่าประมาณ: ฉีด 120 ลบ.ม./ชม. • เครื่องดูดก้นบ่อ 300 ลบ.ม./ชม. • น้ำขังถึง 0.30 ม. = หยุดฉีดรอดูดออก • อัตโนมัติ: ดูดเมื่อ ≥0.15 ม. หยุดเมื่อ ≤0.03 ม.
  const FL_IN = 90, FL_OUT = 300, FL_ON = 0.1, FL_OFF = 0.03, FL_SOFT = 0.12, FL_MAX = 0.22, FL_SRC = 0.2;   // 3 หัวฉีดสาย 2 นิ้ว ~30 ลบ.ม./ชม./หัว ; สายดูดของทีมดูดบ่อพักได้ต่ำถึง 0.2 ม.
  const flHours = () => Math.min(9, Math.max(7, Math.round((7 + ((Number(state.cfg.rai) || 1.5) - 1.5) * 0.5 + (state.cfg.sludge == null ? 15 : state.cfg.sludge) / 30) * 2) / 2));   // วันเดียวเสร็จ 15:00–17:00 (เจ้าของสั่ง)
  const flArea = () => (Number(state.cfg.rai) || 1.5) * 1600 * Math.min(1, Math.max(0.25, state.water / 0.6));
  const flThr = (f) => Math.min(1, Math.max(0.1, f.thr || 0.6)), flFuel = (t) => 4 + 10 * Math.pow(t / 0.6, 2);
  function flStep(f, h) {   // h = วินาทีเวลาเกม (ไม่เกิน 60)
    const c = state.cfg;
    if (f.st === 'run' && state.water < FL_MAX) {
      const w = Math.min(h * (state.water < FL_SOFT ? 1 : 0.5), f.need - f.done), vol = Math.max(0, Math.min(FL_IN * w / 3600, (c.reservoir.level - FL_SRC) * aRes()));
      if (vol > 0) { const wr = vol / (FL_IN * w / 3600), ws = w * wr, k0 = 1 - 0.95 * f.done / f.need; f.done += ws; const k = (1 - 0.95 * f.done / f.need) / k0;
        state.water += vol / flArea(); c.reservoir.level -= vol / aRes(); bioFlow('reservoir', 'culture', vol);
        c.sludge = Math.max(0, (c.sludge == null ? 15 : c.sludge) * k); if (window.__p3MudScale) window.__p3MudScale(k); }
    }
    if (f.auto) { if (state.water >= FL_ON) f.drain = true; else if (state.water <= FL_OFF) f.drain = false; }
    if (f.drain) {
      const thr = f.auto ? (state.water >= FL_SOFT ? 1 : 0.6) : flThr(f); const vol = Math.min(FL_OUT * thr / 0.6 * h / 3600, state.water * flArea());
      if (vol > 0) { bioFlow('culture', 'waste', vol); state.water = Math.max(0, state.water - vol / flArea()); c.wasteLevel = Math.min(2.5, (c.wasteLevel || 0) + vol / 3900); state.cost.fuelL += flFuel(thr) * h / 3600; }
      else if (!f.auto) f.drain = false;
    }
    if (f.st === 'run' && f.done >= f.need - 0.5) { f.st = 'drain'; (c.prep || (c.prep = {})).flush = true; c.mgSed = 0; c.dolMg = 0; log('💦 ทีมฉีดเลนล้างบ่อเสร็จแล้ว'); toast('💦 ฉีดเลนเสร็จแล้ว ทีมกลับ' + (state.water > 0.05 ? ' — ดูดน้ำก้นบ่อให้แห้ง' : '')); saveGame(true); refreshSim(); }
  }
  setInterval(() => {
    const c = state.cfg, f = c && c.flush; if (!f || window.__spectate || !state.started) return;
    if (state.pumps && state.pumps.culture) { stopPump('culture', 'นัดฉีดเลนไว้'); $('pumpBox').hidden = true; toast('🚫 นัดฉีดเลนไว้แล้ว เอาน้ำเข้าบ่อได้หลังฉีดเสร็จและดูดน้ำแห้ง'); }
    (c.equip || []).forEach((e) => { if (e.on && e.dst === 'culture' && EQ_KINDS[e.type] && EQ_KINDS[e.type].pump) { e.on = false; log('หยุด ' + EQ_KINDS[e.type].name + ' (' + e.id + '): นัดฉีดเลนไว้'); toast('🚫 นัดฉีดเลนไว้แล้ว เอาน้ำเข้าบ่อได้หลังฉีดเสร็จและดูดน้ำแห้ง'); } });
    const now = hvNow(), dt = Math.max(0, Math.min(3600, now - (f.t == null ? now : f.t))); f.t = now;
    if (f.st === 'wait') { if (now < f.appt) return; f.st = 'run'; log('🚚 ทีมฉีดเลนมาถึงแล้ว เริ่มฉีดเลน'); toast('🚚 ทีมฉีดเลนมาถึงแล้ว — แตะรถหรือเครื่องดูดเพื่อสั่งดูดน้ำ'); }
    if (state.speed > 60) setSpeed(60);
    const full = state.water >= FL_MAX;
    if (f.st === 'run' && full && !f.drain && !f.auto) { if (!f.warned) { f.warned = 1; toast('⚠️ หยุดฉีด: น้ำขังเยอะ ติดเครื่องดูดน้ำก่อนครับ'); flushCard(); } } else if (state.water < FL_SOFT) f.warned = 0;   // งานหยุดต้องบอกให้รู้ ไม่ใช่เหมือนเกมค้าง
    if (f.need < 7 * 3600) { const n = flHours() * 3600; f.done = f.done * n / f.need; f.need = n; }   // นัดเก่าที่สั้นเกินจริง
    const noRes = f.st === 'run' && !(c.reservoir.level > FL_SRC + 0.005); if (noRes && !f.noRes) toast('⚠️ น้ำบ่อพักไม่พอฉีดเลน (ต้องสูงกว่า ' + FL_SRC + ' ม.) — สูบเข้าบ่อพักก่อน'); f.noRes = noRes;
    for (let left = dt; left > 0 && c.flush; left -= 60) flStep(f, Math.min(60, left));
    if (f.st === 'run' && state.water >= FL_MAX && !full && !f.drain) toast('⚠️ น้ำขังในบ่อเยอะ ทีมหยุดฉีด — ติดเครื่องดูดน้ำก้นบ่อ');
    if (f.st === 'drain' && f.fee == null && !f.askedFee) { f.askedFee = 1; flushCard(); }
    if (f.st === 'drain' && f.fee != null && state.water <= 0.05) { c.flush = null; saveGame(true); log('☀️ ดูดน้ำล้างบ่อออกหมดแล้ว'); refreshSim(); }
  }, 500);
  function flushCard() {
    let o = document.getElementById('flushBox'); if (o) o.remove(); const c = state.cfg; if (!c || window.__spectate || !window.__harvestModeOn) return;
    o = document.createElement('div'); o.id = 'flushBox'; o.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:59;width:320px;max-width:92vw;background:rgba(16,26,51,.97);border:1px solid #2b3a63;border-radius:16px;padding:14px;color:#e8eefc';
    const el = (css, txt) => { const x = document.createElement('div'); x.style.cssText = css; x.textContent = txt; o.appendChild(x); return x; };
    const btn = (fn, ghost) => { const x = document.createElement('button'); x.type = 'button'; x.className = ghost ? 'btn small ghost' : 'btn'; x.style.cssText = 'width:100%;margin-top:6px;min-height:' + (ghost ? 36 : 48) + 'px'; x.addEventListener('click', fn); o.appendChild(x); return x; };
    el('font-weight:800;margin-bottom:8px', '💦 ฉีดเลนล้างบ่อ'); const info = el('white-space:pre-line;line-height:1.6', '');
    const feeInput = () => { const i = document.createElement('input'); i.type = 'number'; i.min = '0'; i.inputMode = 'decimal'; i.placeholder = 'ค่าจ้างฉีดเลน เหมาจ่าย (บาท)'; i.style.cssText = 'width:100%;margin-top:6px;padding:8px;box-sizing:border-box'; o.appendChild(i); return i; };
    const readFee = (i) => { const v = Math.round(Number(i.value)); if (i.value === '' || !(v >= 0)) { toast('กรอกค่าจ้างฉีดเลนก่อนครับ (ฟรีใส่ 0)'); return null; } return v; };
    const payFee = (v) => { state.cost.otherBaht = (state.cost.otherBaht || 0) + v; log('💰 ค่าจ้างทีมฉีดเลน (เหมา) ' + v.toLocaleString('en-US') + ' บาท'); };
    if (!c.flush) {
      const fee = feeInput();
      info.textContent = 'ทีมฉีดเลนเข้าพรุ่งนี้ 08:00 น. (3 หัวฉีด สาย 2 นิ้ว)\nเสร็จประมาณ ' + Math.floor(8 + flHours()) + ':' + (flHours() % 1 ? '30' : '00') + ' น. (ตามขนาดบ่อและเลน)\nใช้น้ำบ่อพัก น้ำจะขังก้นบ่อ ต้องดูดออก' + (c.reservoir.level > FL_SRC + 0.1 ? '' : '\n⚠️ น้ำบ่อพักตอนนี้ไม่พอ สูบเข้าบ่อพักก่อนทีมมา');
      btn(() => { const v = readFee(fee); if (v == null) return; payFee(v); c.flush = { fee: v, appt: (Math.floor(hvNow() / 86400) + 1) * 86400 + 8 * 3600, st: 'wait', need: flHours() * 3600, done: 0, auto: false, drain: false }; log('📞 นัดทีมฉีดเลน พรุ่งนี้ 08:00 น.'); toast('📞 นัดแล้ว ทีมฉีดเลนเข้าพรุ่งนี้ 08:00 น.'); o.remove(); saveGame(true); refreshSim(); }).textContent = '📞 นัดทีมฉีดเลน';
      btn(() => o.remove(), true).textContent = 'ยกเลิก';
    } else {
      if (c.flush.fee == null) { const fee = feeInput(); const bF = btn(() => { const f = c.flush; if (!f) return; const v = readFee(fee); if (v == null) return; f.fee = v; payFee(v); fee.remove(); bF.remove(); saveGame(true); refreshSim(); }); bF.textContent = '💰 บันทึกค่าจ้าง'; }
      o.dataset.dock = '1';
      o.style.cssText = 'position:absolute;right:12px;bottom:165px;z-index:59;width:300px;max-width:86vw;background:rgba(16,26,51,.97);border:1px solid #2b3a63;border-radius:14px;padding:14px;color:#e8eefc;max-height:calc(100% - 230px);overflow:auto';
      const row = el('display:flex;gap:8px;margin-top:8px', ''), mk = (txt, cls, css) => { const x = document.createElement('button'); x.type = 'button'; x.className = cls; x.style.cssText = css; x.textContent = txt; return x; };
      const on = mk('▶ ติดเครื่อง', 'btn', 'flex:1'), off = mk('⏹ ปิดเครื่อง', 'btn ghost', 'flex:1'); row.append(on, off);
      const tl = el('margin-top:10px;font-weight:700', ''), thrRow = el('display:flex;gap:8px;align-items:center', ''), sl = document.createElement('input'); sl.type = 'range'; sl.min = '10'; sl.max = '100'; sl.step = '5'; sl.value = String(Math.round(flThr(c.flush) * 100)); sl.style.cssText = 'flex:1;min-width:0';
      const setThr = (v) => { const f = c.flush; if (!f) return; v = Math.max(10, Math.min(100, v)); f.thr = v / 100; f.auto = false; ab.checked = false; sl.value = String(v); paint(); };
      const step = (txt, d) => { const x = mk(txt, 'btn small ghost', 'flex:none;min-width:44px;font-size:18px;font-weight:800'); x.addEventListener('click', () => setThr(Math.round(flThr(c.flush || {}) * 100) + d)); return x; }; thrRow.append(step('−', -10), sl, step('+', 10));
      const al = document.createElement('label'); al.style.cssText = 'display:flex;gap:8px;align-items:center;margin-top:8px;font-size:13px'; const ab = document.createElement('input'); ab.type = 'checkbox'; ab.checked = !!c.flush.auto; al.append(ab, document.createTextNode('Auto (ให้เกมจัดการ)')); o.appendChild(al);
      btn(() => o.remove(), true).textContent = 'ปิดหน้าต่าง';
      on.addEventListener('click', () => { const f = c.flush; if (!f) return; if (!(state.water > 0.005)) { toast('ยังไม่มีน้ำขังให้ดูด'); return; } f.drain = true; log('🟢 ติดเครื่องดูดน้ำก้นบ่อ'); saveGame(true); paint(); });
      off.addEventListener('click', () => { const f = c.flush; if (!f) return; f.drain = false; f.auto = false; ab.checked = false; log('🔴 ดับเครื่องดูดน้ำก้นบ่อ'); saveGame(true); paint(); });
      sl.addEventListener('input', () => setThr(Number(sl.value)));
      ab.addEventListener('change', () => { const f = c.flush; if (!f) return; f.auto = ab.checked; if (!f.auto) f.drain = false; saveGame(true); paint(); });
      const paint = () => { const f = c.flush; if (!o.isConnected || !f) { o.remove(); return; }
        const head = f.st === 'wait' ? 'รอทีมเข้า ' + hvWhen(f.appt) : f.st === 'drain' ? 'ฉีดเสร็จแล้ว เหลือดูดน้ำออก' : f.noRes ? '⚠️ หยุดฉีด: น้ำบ่อพักไม่พอ สูบเข้าบ่อพักก่อน' : state.water >= FL_MAX ? '⚠️ หยุดฉีด: น้ำขึ้นถึงจุดฉีด เลนจะย้อนกลับ ดูดออกก่อน' : state.water >= FL_SOFT ? '⚠️ ฉีดเบาลง (ดูดไม่ทัน) • เหลือ ' + ((f.need - f.done) / 1800).toFixed(1) + ' ชม.' : 'กำลังฉีด • เหลือ ' + ((f.need - f.done) / 3600).toFixed(1) + ' ชม.';
        const thr = f.auto ? (state.water >= FL_SOFT ? 1 : 0.6) : flThr(f);
        info.textContent = head + '\nคืบหน้า ' + Math.round(100 * f.done / f.need) + '% • น้ำขัง ' + (state.water * 100).toFixed(0) + ' ซม.\n' + (f.drain ? '🟢 เครื่องดูดทำงาน' : '⚪ ดับเครื่อง') + ' • ดูด ' + Math.round(FL_OUT * thr / 0.6) + ' ลบ.ม./ชม. • ดีเซล ~' + flFuel(thr).toFixed(1) + ' ลิตร/ชม.';
        tl.textContent = 'คันเร่ง ' + Math.round(thr * 100) + '%'; if (f.auto) sl.value = String(Math.round(thr * 100)); on.disabled = !!f.drain; off.disabled = !f.drain; on.style.opacity = on.disabled ? '.4' : ''; off.style.opacity = off.disabled ? '.4' : ''; };
      o.paint = paint;
    }
    ($('stage') || document.body).appendChild(o); if (o.paint) { o.paint(); const iv = setInterval(() => { if (!o.isConnected) clearInterval(iv); else o.paint(); }, 500); }
  }
  window.__onFlushTap = flushCard;
  const PREP_LIME = [['caco3', 'ปูนผง (หินปูนบด)'], ['dolo', 'โดโลไมท์'], ['caco3', 'ปูนมาร์ล'], ['caoh2', 'ปูนขาว'], ['cao', 'ปูนร้อน (แคลเซียมออกไซด์)']];
  const prepOn = () => !!(window.__harvestModeOn && !window.__spectate && state.started && state.cfg && ((state.cfg.harvestLog || []).length || state.cfg.flush) && !state.stocked && !state.pop && (state.cfg.flush || state.water <= 0.05) && !(state.pumps && state.pumps.culture) && !(state.cfg.flush && state.cfg.flush.st !== 'wait'));
  function prepMenu(limeForm) {
    let o = document.getElementById('prepBox'); if (o) o.remove(); if (!prepOn()) return; if (state.cfg.flush) { flushCard(); return; }
    o = document.createElement('div'); o.id = 'prepBox'; o.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:58;width:340px;max-width:92vw;max-height:80%;overflow:auto;background:rgba(16,26,51,.96);border:1px solid #2b3a63;border-radius:16px;padding:14px;color:#e8eefc;text-align:center';
    const el = (tag, css, txt) => { const x = document.createElement(tag); if (css) x.style.cssText = css; if (txt != null) x.textContent = txt; return x; };
    const btn = (txt, fn, ghost) => { const x = el('button', 'width:100%;min-height:52px', txt); x.type = 'button'; x.className = ghost ? 'btn small ghost' : 'btn'; x.addEventListener('click', fn); return x; };
    o.appendChild(el('div', 'font-weight:800;margin-bottom:10px', limeForm ? '⚪ หว่านปูนพื้นบ่อ' : '🏗️ เตรียมพื้นบ่อ'));
    const done = state.cfg.prep || {};
    if (limeForm) {
      const sel = el('select', 'width:100%;margin-bottom:8px;padding:8px'); PREP_LIME.forEach(([id, n], i) => { const op = el('option', '', n); op.value = i; sel.appendChild(op); });
      const kg = el('input', 'width:100%;margin-bottom:8px;padding:8px;box-sizing:border-box'); kg.type = 'number'; kg.min = 1; kg.max = 1000; kg.value = 100;
      o.appendChild(sel); o.appendChild(el('div', 'font-size:13px;margin-bottom:4px', 'จำนวน 1–1,000 กก.')); o.appendChild(kg);
      o.appendChild(btn('✅ หว่านปูน', () => {
        const n = Math.round(Number(kg.value)); if (!(n >= 1 && n <= 1000)) { toast('ใส่จำนวน 1–1,000 กก. ครับ'); return; }
        const [id, name] = PREP_LIME[Number(sel.value)], c = state.cfg; (c.floorLime || (c.floorLime = {}))[id] = (c.floorLime[id] || 0) + n; matCost(id, n, 'matBaht'); (c.prep || (c.prep = {})).lime = true;
        log('⚪ หว่าน' + name + ' พื้นบ่อ ' + n + ' กก.'); toast('⚪ หว่าน' + name + ' ' + n + ' กก. แล้ว'); saveGame(true); refreshSim(); prepMenu(false);
      }));
      const back = btn('กลับ', () => prepMenu(false), true); back.style.marginTop = '8px'; o.appendChild(back);
    } else {
      const g = el('div', 'display:grid;grid-template-columns:1fr 1fr;gap:8px'); o.appendChild(g);
      g.appendChild(btn(done.flush ? '💦 ฉีดเลนอีกรอบ' : '💦 ฉีดเลนล้างบ่อ', () => { o.remove(); flushCard(); }));   // ฉีดซ้ำได้ (เจ้าของสั่ง 2026-12-21)
      if (!done.lime) g.appendChild(btn('⚪ หว่านปูน', () => prepMenu(true)));
      if (!done.spray) g.appendChild(btn('🧴 สเปรย์ยาฆ่าเชื้อ', () => toast('กำลังสร้างภาพ 3 มิติ — เร็ว ๆ นี้ครับ')));
      g.appendChild(btn('🚰 เอาน้ำเข้าบ่อ', () => { o.remove(); openPump('culture'); }));
      const cl = btn('ปิด', () => o.remove(), true); cl.style.cssText += ';margin-top:8px;min-height:36px'; o.appendChild(cl);
    }
    ($('stage') || document.body).appendChild(o);
  }
  { const st = document.createElement('style'); st.textContent = '#prepMk { position:absolute; z-index:6; transform:translate(-50%,-100%); background:none; border:0; padding:0; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:6px } #prepMk i { width:30px; height:30px; background:linear-gradient(135deg,#a7f3d0,#16a34a); transform:rotate(45deg); border-radius:5px; box-shadow:0 0 16px #22c55e; animation:prepBob 1.4s ease-in-out infinite } #prepMk span { background:rgba(16,26,51,.95); color:#fff; font:800 14px sans-serif; padding:5px 12px; border-radius:999px; white-space:nowrap } @keyframes prepBob { 50% { margin-top:8px; margin-bottom:-8px } }'; document.head.appendChild(st);
    const b = document.createElement('button'); b.type = 'button'; b.id = 'prepMk'; b.style.display = 'none'; b.innerHTML = '<i></i><span>เตรียมพื้นบ่อ</span>'; b.addEventListener('click', (e) => { e.stopPropagation(); prepMenu(false); }); window.__p3Prep = b; }
  setInterval(() => {
    const on = prepOn(); window.__p3PrepOn = on; if (!on) { const o = document.getElementById('prepBox'); if (o) o.remove(); }
    // ปูนที่หว่านไว้บนพื้นแห้ง เริ่มละลายลงน้ำเมื่อสูบน้ำเข้า (≥ 0.3 ม.)
    const c = state.cfg; if (!c || !c.floorLime || window.__spectate || state.water < 0.3 || !window.__p3Inject) return;
    Object.keys(c.floorLime).forEach((id) => { const kg = c.floorLime[id], m = CHEM_BY[id], mol = kg * 1000 / m.M;
      if (window.__p3Inject(id === 'caco3' || id === 'dolo' ? 'lime' : 'chem', 0, 0, id === 'caco3' || id === 'dolo' ? { g: id === 'dolo' ? kg * 1000 * 100.09 / 184.4 : kg * 1000 } : { ca: mol * m.ca, mg: mol * m.mg, alk: mol * m.alk, ct: mol * m.ct, tds: mol * m.dm })) { if (id === 'dolo') dolSplit(kg * 1000); delete c.floorLime[id]; } });
    if (!Object.keys(c.floorLime).length) c.floorLime = null;
  }, 500);
  setInterval(() => {
    if (!window.__p3HarvestScene || window.__spectate || !state.cfg) return; const h = hvActive() ? state.cfg.harvest : null, t = h ? hvNow() : 0, drag = !!(h && h.tow && t >= h.tow.at), appt = !!(h && h.appt && t >= h.appt);
    if (appt && !h.cold) h.cold = hvPond().kg > 3000 ? 'cold10' : 'cold6';
    const nA = !!(h && t - h.appt < 3600), nD = !!(h && h.tow && t - h.tow.at < 3600);   // เพิ่งถึงเวลา (≤1 ชม.เกม) = ให้เห็นรถวิ่งเข้า ; เกินกว่านั้น (โหลดเกมทีหลัง) = จอดอยู่แล้ว
    const gone = !!(h && h.dragGone);
    if (h && h.appt) hvBye = false;
    const sc = window.__p3HarvestScene({ dragCrew: drag && !gone, sortCrew: appt, cold6: appt && h.cold === 'cold6', cold10: appt && h.cold === 'cold10', props: appt && !!h.crewReady, flushCrew: !!(state.cfg.flush && (state.cfg.flush.st === 'run' || (state.cfg.flush.st === 'wait' && hvNow() >= state.cfg.flush.appt - 10800))), flushSpray: state.cfg.flush && state.cfg.flush.st === 'run' ? { h: hvNow() / 3600, auto: !!state.cfg.flush.auto, water: state.water, soft: state.water >= FL_SOFT, frac: state.cfg.flush.done / state.cfg.flush.need, on: state.water < FL_MAX && !state.cfg.flush.noRes && state.speed > 0 } : null, drive: { dragCrew: nD, sortCrew: nA, cold6: nA, cold10: nA, flushCrew: !!(state.cfg.flush && hvNow() - state.cfg.flush.appt < 3600) }, leave: { dragCrew: gone || hvBye, sortCrew: hvBye, cold6: hvBye, cold10: hvBye, flushCrew: true } });
    // อุปกรณ์ (ถังน็อค ถัง 200 ล.) เตรียมหลังรถทีมคัดมาจอดแล้วเท่านั้น (เจ้าของสั่ง 2026-12-20) ; ถ้าไม่ได้เปิดฉาก 3 มิติ ถือว่าถึงแล้วหลังเวลานัด 15 นาที
    if (appt && !h.crewReady && ((sc && sc.arrived) || t >= h.appt + 900)) { h.crewReady = 1; saveGame(true); log('🧰 ทีมคัดเตรียมถังน็อคและถัง 200 ลิตรเรียบร้อย'); toast('🧰 ทีมคัดเตรียมอุปกรณ์เรียบร้อย ลากกุ้งได้แล้ว'); }
    const say = (k, on, msg) => { if (on && !hvSaid[k]) { hvSaid[k] = 1; log(msg); toast(msg); } else if (!on) hvSaid[k] = 0; };
    if (appt && isNight() && !h.lit) { h.lit = 1; if (!state.cfg.shedLight) { state.cfg.shedLight = true; log('เปิดไฟโรงคัดอัตโนมัติ (ทีมคัดมาถึงตอนกลางคืน)'); } }   // เปิดครั้งเดียว ผู้เล่นปิดเองได้ (เจ้าของสั่ง 2026-12-20)
    say('drag', drag, '🚚 ทีมลากกุ้งมาถึงแล้ว จอดข้างโรงคัด'); say('appt', appt, '🚛 ทีมคัดกับรถห้องเย็นมาถึงแล้ว');
  }, 1000);
  // ===== ทีมลากกุ้ง (เจ้าของสั่ง 2026-12-20): แตะรถทีมลาก → "ลากกุ้ง" ; แต่ละอวนได้ไม่เท่ากัน ขึ้นกับระดับน้ำ ; กุ้งที่ขึ้นมาออกจากบ่อ รอรถฟาร์มขน
  window.__haulProg = () => { const h = state.cfg && state.cfg.harvest; return h && h.haul && !h.bottom ? Math.max(0, Math.min(1, 1 - (h.haul.end - hvNow()) / HV_HAUL_SEC)) : null; };   /* ความคืบหน้าการลากอวน 0–1 ให้ทุ่นอวนในบ่อ (pond3d) */
  const HV_HAUL_SEC = 5 * 60;   // เวลาลาก 1 อวน (เวลาเกม) — ค่าประมาณ เพราะหลังเวลานัดเกมเดินได้ ×1/×2
  const hvCatchFrac = () => (state.water > 1.0 ? 0.2 : state.water > 0.6 ? 0.3 : state.water > 0.2 ? 0.4 : 0.5) * (0.85 + 0.3 * Math.random());   // น้ำตื้น ลากได้มากกว่า
  function hvRemove(f) {   // เอากุ้งออกจากบ่อ (จับ ไม่ใช่ตาย) ทั้งเครื่องยนต์รายตัวและค่าคาดหมาย
    const pop = window.__shrimpPop || state.pop; if (!pop) return;
    if (pop.isPop && pop.eng) { const P = pop.eng; [P.cnt, P.mG, P.mR, P.mE].forEach((a) => { for (let i = 0; i < a.length; i++) a[i] *= 1 - f; }); pop.alive = Math.round(pop.alive * (1 - f)); pop._t = null; if (pop.ok) for (let i = 0; i < pop.ra; i++) if (f >= 1 || Math.random() < f) pop.ok[i] = 0; if (!(pop.alive > 0)) pop.n = pop.ra = 0; }   /* ลบตัวที่ใช้วาด 3 มิติด้วย ไม่งั้นกุ้งที่จับไปแล้วยังนอนเต็มบ่อ (เจ้าของแจ้ง 2026-12-20) */
    else { let gone = 0; for (let i = 0; i < pop.n; i++) if (pop.ok[i] && (f >= 1 || Math.random() < f)) { pop.ok[i] = 0; gone++; } pop.alive = Math.max(0, pop.alive - gone); }
  }
  function hvHaulTick() {
    const h = hvActive() ? state.cfg.harvest : null; if (!h || !h.haul || hvNow() < h.haul.end || !hvPond().loaded) return;
    const p = hvPond(); if (!(p.kg > 0)) { h.haul = null; return; } h.haul = null;
    if (!h.snap) { try { const pop = window.__shrimpPop || state.pop, sm = Shrimp.summary(pop), st = pop.stats || {}; h.snap = { age: Math.max(0, Math.floor((state.simSec - (pop.t0 || 0)) / 86400)), stocked: st.stocked || Number(state.cfg.stock) || 0, alive: Math.round(sm.alive), mean: sm.mean }; } catch (e) { /* ไม่มีข้อมูลรุ่น */ } } let f = hvCatchFrac(); if (h.part) f = Math.min(f, 0.9, hvPartWant(h) / p.kg); else if (h.bottom || p.kg * (1 - f) < 30 || state.water <= 0.12) f = 1; const kg = p.kg * f; if (h.part) h.partN = (h.partN || 0) + Math.round(((window.__shrimpPop || state.pop || {}).alive || 0) * f); hvRemove(f);
    h.hauls = (h.hauls || []).concat(Math.round(kg)); h.onBank = (h.onBank || 0) + kg;
    if (!h.part && !h.bottom && Math.round(kg) <= HV_LOW_HAUL && f < 1) { h.final = 1; log('อวนนี้ได้น้อยแล้ว หยุดลาก รอสูบน้ำให้แห้ง แล้วจับก้นบ่อ'); }
    const kgT = (v) => Math.round(v).toLocaleString('en-US') + ' กก.';   /* น้ำหนักอวนนี้+รวม ให้เพื่อนที่ออนไลน์เห็นด้วย (เจ้าของสั่ง 2026-12-30) */
    const msg = h.bottom ? '🧺 เก็บกุ้งก้นบ่อได้ ' + kgT(kg) + ' (รวม ' + kgT(hvHauled(h)) + ') พร้อมขนเที่ยวสุดท้าย' : '🕸️ อวนที่ ' + h.hauls.length + ' ได้ ' + kgT(kg) + ' (รวม ' + kgT(hvHauled(h)) + ') พร้อมขน'; log(msg); toast(msg); if (h.part && !h.partEnd && hvHauled(h) >= h.part * 0.9) h.partAsk = 1; saveGame(true);
  }
  /* ===== พาเชียน = จับออกบางส่วน ไม่สูบแห้ง (เจ้าของสั่ง 2026-12-27): h.part = น้ำหนักที่นัดแพ (กก.) ; จบแล้วเลี้ยงต่อ ===== */
  const HV_PART_MIN_KG = 500;   // ในบ่อต้องมีเกินนี้จึงพาเชียนได้
  const hvHauled = (h) => (h.hauls || []).reduce((a, b) => a + b, 0);
  const hvPartWant = (h) => { const left = h.part - hvHauled(h); return left > h.part * 0.1 ? left * (0.9 + 0.2 * Math.random()) : Math.max(50, h.part * 0.3) * (0.6 + 0.4 * Math.random()); };   // ใกล้เป้าแล้วแต่สั่งลากอีกรอบ = ได้อีกประมาณไม่เกิน 30% ของเป้า
  const partialsSum = (k) => ((state.cfg && state.cfg.partials) || []).reduce((a, q) => a + (q[k] || 0), 0);
  function hvPartFinish() { const h = state.cfg.harvest; if (!h || !h.part) return; delete h.partAsk; h.partEnd = 1; log('จบการลากพาเชียน ได้ประมาณ ' + Math.round(hvHauled(h)).toLocaleString('en-US') + ' กก. รอขนและชั่ง'); saveGame(true); }
  function hvPartPopup() {
    if (document.getElementById('hvPartAsk')) return; const h = state.cfg.harvest, o = document.createElement('div'); o.id = 'hvPartAsk'; o.style.cssText = 'position:absolute;inset:0;z-index:74;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px';
    const box = document.createElement('div'); box.style.cssText = 'background:#101a33;border:2px solid #3b82f6;border-radius:16px;padding:18px;max-width:330px;width:100%;color:#e8eefc;text-align:center';
    const t = document.createElement('div'); t.style.cssText = 'font-size:18px;font-weight:900;margin-bottom:6px'; t.textContent = '🕸️ ใกล้ถึงน้ำหนักที่นัดแล้ว'; const d = document.createElement('div'); d.textContent = 'ลากได้ประมาณ ' + Math.round(hvHauled(h)).toLocaleString('en-US') + ' กก. จากที่นัด ' + Math.round(h.part).toLocaleString('en-US') + ' กก. (น้ำหนักจริงรู้ตอนชั่ง)'; box.append(t, d);
    const add = (lb, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.style.cssText = 'display:block;width:100%;margin-top:10px'; b.textContent = lb; b.addEventListener('click', () => { o.remove(); fn(); }); box.appendChild(b); };
    add('🕸️ ลากอีกรอบ', 'btn ghost', () => { const q = state.cfg.harvest; if (!q) return; delete q.partAsk; q.haul = { end: hvNow() + HV_HAUL_SEC }; log('ทีมลากลากอีกรอบ'); saveGame(true); });
    add('✅ จบการพาเชียน', 'btn', hvPartFinish);
    o.appendChild(box); ($('stage') || document.body).appendChild(o);
  }
  function openDragCard() {
    if (!hvActive()) return; hvCloseOthers(); let o = document.getElementById('hvDragBox'); if (o) o.remove(); o = document.createElement('div'); o.id = 'hvDragBox'; o.style.cssText = 'position:absolute;right:12px;bottom:165px;z-index:57;width:300px;max-width:86vw;background:rgba(16,26,51,.96);border:1px solid #2b3a63;border-radius:14px;padding:14px;color:#e8eefc;max-height:calc(100% - 230px);overflow:auto';
    const el = (tag, css, txt) => { const x = document.createElement(tag); if (css) x.style.cssText = css; if (txt != null) x.textContent = txt; return x; };
    o.appendChild(el('div', 'font-weight:800;margin-bottom:6px', '🕸️ ทีมลากกุ้ง')); const stat = el('div', 'font-size:13px;line-height:1.7;margin-bottom:8px'); o.appendChild(stat);
    const go = el('button', 'width:100%', '🕸️ ลากกุ้ง'); go.type = 'button'; go.className = 'btn'; o.appendChild(go); const end = el('button', 'margin-top:8px;width:100%', '✅ จบการพาเชียน'); end.type = 'button'; end.className = 'btn small ghost'; end.hidden = true; end.addEventListener('click', () => { hvPartFinish(); paint(); }); o.appendChild(end); const cl = el('button', 'margin-top:8px;width:100%', 'ปิดหน้าต่าง'); cl.type = 'button'; cl.className = 'btn small ghost'; o.appendChild(cl);
    const paint = () => { if (!o.isConnected || !hvActive()) { clearInterval(tm); o.remove(); return; } const h = state.cfg.harvest, p = hvPond(), here = !!(h.tow && hvNow() >= h.tow.at), why = !here ? 'ทีมลากยังไม่มา' : h.partEnd ? 'จบการพาเชียนแล้ว รอขนและชั่ง' : h.partAsk ? 'เลือกก่อนว่าจะลากอีกรอบหรือจบ' : !h.started && !h.part ? 'ติดเครื่องสูบลดน้ำก่อน' : !h.crewReady ? 'รอทีมคัดมาเตรียมอุปกรณ์ก่อน' : !(p.kg > 0) ? 'ลากหมดบ่อแล้ว' : h.final && state.water > HV_DRY ? 'รอน้ำแห้ง แล้วจับก้นบ่อ' : ['ready', 'toPickup', 'loading', 'loaded', 'toShed', 'unloading'].indexOf(h.phase) >= 0 ? 'ขนกุ้งที่ลากขึ้นมาก่อน (แตะการ์ดมุมขวาบน)' : '';
      stat.textContent = ''; ['💧 น้ำในบ่อ ' + state.water.toFixed(2) + ' ม. (น้ำตื้น ลากได้มากกว่า)', '🕸️ ลากแล้ว ' + (h.hauls || []).length + ' อวน', h.part ? '🎯 นัดพาเชียน ' + Math.round(h.part).toLocaleString('en-US') + ' กก. • ลากได้ประมาณ ' + Math.round(hvHauled(h)).toLocaleString('en-US') + ' กก.' : '⚖️ น้ำหนักรู้ตอนชั่งที่โรงคัด'].forEach((t) => stat.appendChild(el('div', '', t)));
      go.disabled = !!(why || h.haul); go.style.opacity = go.disabled ? '.45' : ''; go.textContent = h.haul ? '⏳ กำลังลากอวน… อีก ' + Math.max(1, Math.ceil((h.haul.end - hvNow()) / 60)) + ' นาที (เวลาเกม)' : why || '🕸️ ลากกุ้ง'; if (h.haul && !state.speed) go.textContent += ' — กดเล่นเกม'; end.hidden = !(h.part && !h.partEnd && !h.haul && (h.hauls || []).length); };
    go.addEventListener('click', () => { const h = state.cfg.harvest; if (h.haul) return; h.haul = { end: hvNow() + HV_HAUL_SEC }; log('ทีมลากเริ่มลากอวน'); saveGame(true); paint(); });
    cl.addEventListener('click', () => { clearInterval(tm); o.remove(); }); ($('stage') || document.body).appendChild(o); const tm = setInterval(paint, 500); paint();
  }
  // ===== โฟลขนกุ้ง: การ์ดมุมขวาบนเป็นศูนย์สั่งงาน (เจ้าของสั่ง 2026-12-20): ทีมลาก → ลากกุ้ง → ไปจุดรับ (Auto/ขับเอง) → ย้ายไปโรงคัด (Auto/ขับเอง) → กลับมาสั่งลากต่อ จนหมดบ่อ
  const HV_LOAD_KGM = 90, HV_UNLOAD_KGM = 150, HV_SORT_KGM = 40, HV_TUB_KG = 300;   // กก./นาที (เวลาเกม) ของการตักขึ้นรถ / เทลงถัง / คัด+ชั่ง และความจุถังน็อค — ค่าประมาณ รอเจ้าของยืนยัน
  const HV_TRIP_KG = 900;   // ถัง 200 ล. 6 ใบ × 150 กก.
  const hvOn = () => { const h = hvActive() ? state.cfg.harvest : null; return h && h.tow && hvNow() >= h.tow.at && (h.started || h.part) ? h : null; };
  const hvLeft = () => { const h = state.cfg && state.cfg.harvest, d = h && h.appt ? h.appt - hvNow() : 0; if (!(d > 0)) return ''; const m = Math.ceil(d / 60); return m >= 60 ? 'อีก ' + Math.floor(m / 60) + ' ชม. ' + (m % 60) + ' นาที' : 'อีก ' + m + ' นาที'; };   // นับถอยหลังถึงเวลานัดแพ
  function hvCard() {
    const h = state.cfg.harvest, ph = hvOn() ? h.phase || 'idle' : '', left = h.haul ? Math.max(1, Math.ceil((h.haul.end - hvNow()) / 60)) : 0;
    const T = { idle: ['🕸️ ทีมลากพร้อม', 'แตะเพื่อสั่งลากกุ้ง'], hauling: ['🕸️ กำลังลากกุ้ง', 'อีก ' + left + ' นาที'], ready: ['🚚 ไปจุดรับกุ้ง', 'แตะเพื่อเลือก'], toPickup: ['🚚 รถฟาร์มไปจุดรับ', h.auto2 ? 'กำลังวิ่ง…' : 'ขับไปที่วงสีเขียว'], loading: ['🧺 กำลังขึ้นกุ้ง', h.actEnd ? 'อีก ' + Math.max(1, Math.ceil((h.actEnd - hvNow()) / 60)) + ' นาที' : 'เริ่มแล้ว…'], loaded: ['🏭 ย้ายไปโรงคัด', 'แตะเพื่อเลือก'], toShed: ['🚚 กำลังไปโรงคัด', h.auto2 ? 'กำลังวิ่ง…' : 'ขับไปที่วงสีเขียว'], unloading: [h.full ? '⏳ ถังเต็ม รอทีมคัด' : '🧊 กำลังลงกุ้ง', h.shiftEnd ? 'ขยับรถไปถังถัดไป' : h.full ? 'รอคัด+ชั่งให้ถังว่าง' : 'กำลังลงกุ้ง…'], done: ['✅ จับกุ้งเสร็จแล้ว', 'ชั่งรวม ' + Math.round(h.weighed || 0).toLocaleString('en-US') + ' กก.'] };
    if (ph === 'done') T.done = ['🧹 ทีมคัดเก็บของ ล้างโรงคัด', 'ชั่งรวม ' + Math.round(h.weighed || 0).toLocaleString('en-US') + ' กก.'];
    if (ph === 'hauling' && h.bottom) T.hauling = ['🧺 กำลังเก็บกุ้งก้นบ่อ', 'อีก ' + left + ' นาที'];
    if (ph === 'idle' && hvWaitDry()) T.idle = ['⏳ รอน้ำแห้ง จับก้นบ่อ', h.pump && h.pump.on ? 'น้ำเหลือ ' + state.water.toFixed(2) + ' ม.' : 'แตะเพื่อติดเครื่องสูบ'];
    else if (ph === 'idle' && !h.crewReady) T.idle = h.appt && hvNow() >= h.appt ? ['🚛 ทีมคัดกำลังเข้าฟาร์ม', 'รอเตรียมอุปกรณ์'] : ['🕸️ ทีมลากรอทีมคัด', '📅 แพนัด ' + hvWhen(h.appt)];
    if (ph === 'idle' && (h.hauls || []).length && !(state.water > HV_DRY) && hvPond().loaded && !(hvPond().kg > 0.5) && !((h.onBank || 0) > 0.5)) T.idle = ['⚖️ กำลังคัดและชั่ง', 'ชั่งครบแล้วจึงสรุปน้ำหนัก'];
    if (ph === 'idle' && h.partEnd) T.idle = ['⚖️ กำลังคัดและชั่ง', 'ชั่งครบแล้วจึงสรุปน้ำหนัก']; if (ph === 'done' && h.part) T.done[0] = '🧹 พาเชียนเสร็จ ทีมคัดเก็บของ';
    const left_ = hvLeft(), r = T[ph] || [h.part ? '🎣 รอพาเชียน' : '🎣 รอจับกุ้ง', '📅 แพนัด ' + hvWhen(h.appt)]; return left_ ? [r[0] + ' • ⏳ ' + left_, r[1]] : r;
  }
  function hvChoose(title, dest, next) {   // เลือก Auto หรือขับเอง
    hvCloseOthers(); let o = document.getElementById('hvAsk'); if (o) o.remove(); o = document.createElement('div'); o.id = 'hvAsk'; o.style.cssText = 'position:absolute;inset:0;z-index:60;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px';
    const box = document.createElement('div'); box.style.cssText = 'background:#101a33;border:1px solid #2b3a63;border-radius:14px;padding:16px;width:300px;max-width:100%;color:#e8eefc'; const h4 = document.createElement('div'); h4.style.cssText = 'font-weight:800;margin-bottom:8px'; h4.textContent = title; box.appendChild(h4);
    const add = (lb, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.style.cssText = 'display:block;width:100%;margin:6px 0'; b.textContent = lb; b.addEventListener('click', () => { o.remove(); fn(); }); box.appendChild(b); };
    const start = (auto) => { const h = state.cfg.harvest, F = window.__p3Farm; if (!F || !F.ready()) { toast('รถฟาร์มยังไม่พร้อม ลองอีกครั้ง'); return; } h.auto2 = auto; if (auto) { if (!F.go(dest)) { toast('ลงจากรถก่อนครับ'); return; } } else F.drive(); h.phase = next; saveGame(true); };
    add('🤖 Auto (ให้เกมขับ)', 'btn', () => start(true)); add('🕹️ ขับเอง', 'btn ghost', () => start(false)); add('ปิด', 'btn small ghost', () => {});
    o.appendChild(box); o.addEventListener('click', (e) => { if (e.target === o) o.remove(); }); ($('stage') || document.body).appendChild(o);
  }
  function hvCardTap() {
    const h = hvOn(); if (!h) { openHarvest(); return; } const ph = h.phase || 'idle';
    if (ph === 'idle' && hvWaitDry()) openHvPump(); else if (ph === 'idle' || ph === 'hauling') openDragCard(); else if (ph === 'ready') hvChoose('🚚 ไปจุดรับกุ้ง', 'pickup', 'toPickup'); else if (ph === 'loaded') hvChoose('🏭 ย้ายไปโรงคัด', 'bay', 'toShed'); else openHarvest();
  }
  function hvDonePopup() {
    const h = state.cfg.harvest, o = document.createElement('div'); o.style.cssText = 'position:absolute;inset:0;z-index:74;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px'; const box = document.createElement('div'); box.style.cssText = 'background:#0f2417;border:3px solid #22c55e;border-radius:16px;padding:20px;max-width:360px;width:100%;color:#fff;text-align:center';
    const t = document.createElement('div'); t.style.cssText = 'font-size:20px;font-weight:900;margin-bottom:8px'; t.textContent = h.part ? '✅ พาเชียนเสร็จแล้วครับ' : '✅ จับกุ้งเสร็จแล้วครับ'; const d = document.createElement('div'); d.textContent = 'ลาก ' + (h.hauls || []).length + ' อวน • ชั่งได้รวม ' + Math.round(h.weighed || 0).toLocaleString('en-US') + ' กก.' + (h.part ? ' • ไซส์ ' + sizeTxt(h.snap ? h.snap.mean : 0) + ' • อายุ ' + (h.snap ? h.snap.age : '—') + ' วัน • ราคา ' + (Number(h.price) || 0).toLocaleString('en-US') + ' บาท/กก.' : '') + (h.part ? ' • กุ้งที่เหลือเลี้ยงต่อได้ รายรับจะรวมในสรุปครอปตอนจับหมดบ่อ' : ' • ดูกำไร/ขาดทุนได้ที่ ☰ จัดการ → 📈 สรุปผลการเลี้ยง (หลังทีมคัดกลับ)'); const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.style.cssText = 'margin-top:14px;width:100%'; b.textContent = 'ตกลง'; b.addEventListener('click', () => o.remove()); box.append(t, d, b); o.appendChild(box); ($('stage') || document.body).appendChild(o);
  }
  let hvStepAt = 0;
  setInterval(() => {
    const F = window.__p3Farm; if (window.__spectate || !F) return; const h = hvActive() ? state.cfg.harvest : null;
    if (!h) { F.barrels(0); F.mark(null); F.label(''); return; }
    const appt = h.appt && hvNow() >= h.appt, ready = appt && !!h.crewReady, ph = h.phase || 'idle';
    // รถห้องเย็นมาแล้ว → รถฟาร์มวิ่งไปจอดช่องจอดพร้อมถัง 200 ล.
    if (ready && F.ready() && !h.truckReady) { if (F.at('bay')) { h.truckReady = 1; saveGame(true); } else if (!F.moving() && F.go('bay')) log('🚚 รถฟาร์มไปรอที่ช่องจอดหน้าโรงคัดพร้อมถัง 200 ลิตร'); }
    F.barrels(ready ? 6 : 0);
    F.mark(ph === 'ready' || ph === 'toPickup' ? 'pickup' : ph === 'toShed' ? 'bay' : null);   // ถึงจุดแล้ว (กำลังขึ้น/ลงกุ้ง) เอาช่องกระพริบกับป้ายออก   // พอขึ้น "ไปจุดรับกุ้ง" โชว์จุดขึ้นกุ้งเลย
    if (h.haul && ph !== 'hauling') h.phase = 'hauling';
    if (ph === 'hauling' && !h.haul) h.phase = (h.onBank || 0) > 0.5 ? 'ready' : 'idle';
    const dt = Math.max(0, Math.min(600, hvNow() - (h.lastT || hvNow()))); h.lastT = hvNow();
    const dest = ph === 'toPickup' ? 'pickup' : ph === 'toShed' ? 'bay' : null;
    if (dest) { if (F.at(dest)) { if (!h.auto2) F.stopDrive(); F.park(dest); h.phase = dest === 'pickup' ? 'loading' : 'unloading'; if (dest === 'pickup') { h.carry = Math.min(HV_TRIP_KG, h.onBank || 0); h.onBank = Math.max(0, (h.onBank || 0) - h.carry); delete h.actEnd; } else { h.unloadFrom = h.carry; h.tubIdx = 0; const p = hvPond(); if (!h.dragGone && (h.partEnd || (p.loaded && !(p.kg > 0.5))) && !((h.onBank || 0) > 0.5)) { h.dragGone = 1; log('🚚 เที่ยวสุดท้ายถึงโรงคัดแล้ว ทีมลากเก็บอวนกลับ'); toast('🚚 ทีมลากกุ้งกลับแล้ว'); } } hvStepAt = Date.now(); saveGame(true); } else if (h.auto2 && !F.moving()) F.go(dest); }
    else if (ph === 'loading') {   // ตักกุ้งใส่ถังท้ายรถ: ใช้เวลาตามน้ำหนัก
      if (!h.actEnd) { h.actDur = Math.max(60, (h.carry || 0) / HV_LOAD_KGM * 60); h.actEnd = hvNow() + h.actDur; }
      if (hvNow() >= h.actEnd) { delete h.actEnd; h.phase = 'loaded'; log('🧺 ขึ้นกุ้งเสร็จแล้ว'); toast('🧺 ขึ้นกุ้งเสร็จแล้ว'); saveGame(true); } }
    else if (ph === 'unloading') {   // เทลงถังน็อคน้ำเย็น (ถังละ 300 กก.): เต็มแล้วขยับรถไปถังถัดไป ; เต็มหมดต้องรอทีมคัด
      const T = h.tubs || (h.tubs = [0, 0, 0, 0]); let idx = h.tubIdx || 0;
      if (h.shiftEnd) { if (hvNow() >= h.shiftEnd) delete h.shiftEnd; }
      else { if (HV_TUB_KG - T[idx] < 1) { const nx = T.findIndex((v) => HV_TUB_KG - v >= 30); if (nx >= 0) { h.tubIdx = idx = nx; F.shift(nx); h.shiftEnd = hvNow() + 60; } h.full = nx < 0; }
        if (!h.shiftEnd && HV_TUB_KG - T[idx] >= 1) { h.full = false; const q = Math.min(HV_UNLOAD_KGM / 60 * dt, h.carry || 0, HV_TUB_KG - T[idx]); T[idx] += q; h.carry = Math.max(0, (h.carry || 0) - q); h.inTank = (h.inTank || 0) + q; } }
      if (!((h.carry || 0) > 0.5)) { h.carry = 0; h.full = false; delete h.shiftEnd; log('🧊 ลงกุ้งเสร็จแล้ว'); h.phase = (h.onBank || 0) > 0.5 ? 'ready' : 'idle'; saveGame(true); } }
    // ทีมคัด+ชั่ง ตักจากถังน็อคตลอดเวลาหลังทีมคัดมาถึง → ยอดชั่งค่อยๆ เปิดเผย
    if (ready && h.tubs) { let can = HV_SORT_KGM / 60 * dt; for (let i = 0; i < h.tubs.length && can > 0; i++) { const q = Math.min(can, h.tubs[i]); h.tubs[i] -= q; can -= q; h.weighed = Math.round(((h.weighed || 0) + q) * 10) / 10; } }
    // น้ำแห้งแล้ว → เก็บกุ้งก้นบ่อที่เหลือทั้งหมด (เที่ยวสุดท้าย)
    if (hvOn() && h.crewReady && (h.phase || 'idle') === 'idle' && !h.haul && h.final && state.water <= HV_DRY && hvPond().loaded && hvPond().kg > 0.5) { h.bottom = 1; h.haul = { end: hvNow() + HV_HAUL_SEC }; log('น้ำแห้งแล้ว เริ่มเก็บกุ้งก้นบ่อ'); toast('💧 น้ำแห้งแล้ว เริ่มเก็บกุ้งก้นบ่อ'); saveGame(true); }
    // ป้ายเหนือรถบอกว่ากำลังทำอะไรอยู่
    { const ph2 = h.phase || 'idle'; let tx = '', fr = 0; if (ph2 === 'loading' && h.actEnd) { fr = 1 - (h.actEnd - hvNow()) / h.actDur; tx = '🧺 กำลังขึ้นกุ้ง'; } else if (ph2 === 'unloading') { fr = 1 - (h.carry || 0) / (h.unloadFrom || h.carry || 1); tx = h.shiftEnd ? '🚚 ขยับรถไปถังถัดไป' : h.full ? '⏳ ถังเต็ม รอทีมคัด' : '🧊 กำลังลงกุ้ง'; } F.label(tx, Math.max(0, Math.min(1, fr))); }
    if (h.phase === 'done' && !h.part && hvPond().loaded && hvPond().kg > 0.5) { h.phase = 'idle'; saveGame(true); log('↩️ ยังมีกุ้งในบ่อ กลับไปจับต่อ'); }   // กู้เซฟที่ขึ้น "จับเสร็จ" ผิดตอนเกมยังโหลดกุ้งไม่เสร็จ
    if (h.partAsk) hvPartPopup();
    /* นัดที่ค้างอยู่จากราคาที่กรอกเอง → ปรับเป็นราคากลางครั้งเดียว (นัดที่ใช้ราคากลางแล้วไม่เปลี่ยนตามการแก้ราคาภายหลัง) */
    if (h.appt && !h.central && h.countPerKg && h.phase !== 'done' && centralPrice(h.countPerKg) > 0) { h.price = centralPrice(h.countPerKg); h.central = true; log('ปรับราคารับซื้อเป็นราคากลาง ' + h.price + ' บาท/กก.'); saveGame(true); }
    if (hvOn() && h.part && h.partEnd && (h.phase || 'idle') === 'idle' && !h.haul && !((h.onBank || 0) > 0.5) && !((h.carry || 0) > 0.5) && !(hvTubSum() > 0.5)) { h.dragGone = 1; h.doneAt = hvNow(); h.phase = 'done'; if (h.pump) h.pump.on = false; saveGame(true); hvDonePopup(); log('✅ พาเชียนเสร็จ ชั่งได้ ' + Math.round(h.weighed || 0).toLocaleString('en-US') + ' กก.'); }
    if (hvOn() && !h.part && (h.phase || 'idle') === 'idle' && (h.hauls || []).length && state.water <= HV_DRY && hvPond().loaded && !(hvPond().kg > 0.5) && !((h.onBank || 0) > 0.5) && !((h.carry || 0) > 0.5) && !(hvTubSum() > 0.5)) { h.dragGone = 1; h.doneAt = hvNow(); h.phase = 'done'; const q = h.pump; if (q) q.on = false; saveGame(true); hvDonePopup(); log('✅ จับกุ้งเสร็จแล้ว ชั่งรวม ' + Math.round(h.weighed || 0).toLocaleString('en-US') + ' กก.'); }
    // ทีมคัดเก็บของ/ล้างโรงคัดเสร็จ → รถกลับ แล้วจบโหมดจับ กลับสู่โหมดปกติ
    if (h.phase === 'done') { if (!h.doneAt) h.doneAt = hvNow(); if (hvNow() >= h.doneAt + HV_CLEAN_SEC && h.part) { const c_ = state.cfg, kg = Math.round(h.weighed || 0), fee = h.tow ? Math.round(h.tow.unit === 'kg' ? h.tow.fee * kg : h.tow.fee) : 0; c_.partials = (c_.partials || []).concat({ at: hvNow(), kg, price: Number(h.price) || 0, income: Math.round((Number(h.price) || 0) * kg), fee, n: h.partN || 0, hauls: (h.hauls || []).length, age: h.snap ? h.snap.age : null, mean: h.snap ? h.snap.mean : null }); delete c_.harvest; hvBye = true; setSpeed(1); F.barrels(0); F.mark(null); F.label(''); log('✅ พาเชียนจบ ได้ ' + kg.toLocaleString('en-US') + ' กก. กลับมาเลี้ยงต่อ'); toast('✅ พาเชียนจบ กลับมาเลี้ยงต่อ'); saveGame(true); refreshSim(); return; }
      if (hvNow() >= h.doneAt + HV_CLEAN_SEC) { state.cfg.harvestLog = (state.cfg.harvestLog || []).concat({ at: hvNow(), kg: Math.round(h.weighed || 0), price: h.price, hauls: h.hauls, fee: h.tow, snap: h.snap }); hvRemove(1); cropClose(); delete state.cfg.harvest; hvBye = true; setSpeed(1); F.barrels(0); F.mark(null); F.label(''); log('✅ จบรอบจับกุ้ง ได้รวม ' + Math.round((state.cfg.harvestLog || []).slice(-1)[0].kg || 0).toLocaleString('en-US') + ' กก. ทีมคัดกลับแล้ว'); toast('✅ จบรอบจับกุ้ง กลับสู่โหมดปกติ'); saveGame(true); refreshSim(); return; } }
    if (hvActive()) { const c = hvCard(); $('stageMain').textContent = c[0]; $('stageSub').textContent = c[1]; }
  }, 500);
  window.__onDragCrewTap = openDragCard;
  setInterval(hvHaulTick, 500);
  window.__onHvPumpTap = () => { if (state.cfg && state.cfg.flush) { flushCard(); return true; } if (!hvActive()) return false; openHvPump(); return true; };
  // ===== สรุปผลการเลี้ยง (เจ้าของสั่ง 2026-12-20): รุ่นปัจจุบัน (คำนวณสด) + ประวัติรุ่นที่จับแล้ว (state.cfg.crops — ขั้นสรุปรอบของโหมดจับจะเพิ่มรายการ) =====
  function perfNow() {
    const c = state.cfg, pop = window.__shrimpPop || state.pop; if (!c || !state.stocked || !pop || !window.Shrimp) return null; let sm; try { sm = Shrimp.summary(pop); } catch (e) { return null; }
    const stocked = pop.stats.stocked || pop.n || 0, alive = pop.alive || 0, age = Math.max(0, Math.floor((state.simSec - (pop.t0 || 0)) / 86400)), kg = sm.biomassKg || 0, w0 = Number(c.stockW0) || 0.01, pN = partialsSum('n'), gain = Math.max(0, kg + partialsSum('kg') - stocked * w0 / 1000), feed = Math.max(0, (state.cost.feedKg || 0) - (c.feedAtStock || 0)), rai = Number(c.rai) || 1.5;
    return { age, stocked, alive: alive + pN, surv: stocked ? (alive + pN) / stocked * 100 : 0, mean: sm.mean || 0, kg, kgRai: kg / rai, feed, fcr: gain > 0 ? feed / gain : null, adg: age > 0 ? (sm.mean - w0) / age : null };
  }
  // ===== สรุปครอป กำไร/ขาดทุน (เจ้าของยืนยัน 2026-12-20): รายรับ = น้ำหนักชั่ง × ราคาแพ − ต้นทุนของรุ่นนั้น ; ของซื้อครั้งเดียว (เสาไฟ) เป็นเงินลงทุน ไม่รวม =====
  const costNow = () => { const k = state.cost || {}; return { pl: k.plBaht || 0, feed: k.feedBaht || 0, power: (k.kwh || 0) * PRICE.kwh, fuel: (k.fuelL || 0) * PRICE.diesel, brine: k.brineBaht || 0, mat: Math.max(0, (k.matBaht || 0) + (k.micBaht || 0) - (k.capexBaht || 0) - (k.brineBaht || 0)), other: k.otherBaht || 0 }; };   // ยอดสะสมทั้งฟาร์ม ; ต้นทุนรุ่น = ยอดนี้ − ยอดตอนปิดรุ่นก่อน (c.costBase)
  const cropKey = (n) => { const c = state.cfg; if (!c.cid) c.cid = Date.now().toString(36) + Math.random().toString(36).slice(2, 7); return c.cid + '-' + n; };   /* รหัสรุ่น ใช้กันแจกเครดิตซ้ำ */
  function cropClose() {   // เรียกครั้งเดียวต่อรอบจับ (จาก harvestLog รายการที่ยังไม่มีสรุป)
    const c = state.cfg; if (!c) return; const lg = c.harvestLog || [], crops = c.crops || (c.crops = []); if (lg.length <= crops.length) return; const h = lg[lg.length - 1], pop = window.__shrimpPop || state.pop || state.popSaved, st = (pop && pop.stats) || {};
    const stocked = st.stocked || (pop && pop.n) || Number(c.stock) || 0, alive = Math.max(0, stocked - (st.dead || 0)), parts = c.partials || [], pKg = partialsSum('kg'), pN = partialsSum('n'), kg = (h.kg || 0) + pKg, rai = Number(c.rai) || 1.5, w0 = Number(c.stockW0) || 0.01, age = pop ? Math.max(0, Math.floor((h.at - 6 * 3600 - (pop.t0 || 0)) / 86400)) : 0;
    const sn = h.snap, mean = sn ? sn.mean : c.harvest && c.harvest.countPerKg ? 1000 / c.harvest.countPerKg : (alive ? kg * 1000 / alive : 0), gain = Math.max(0, kg - stocked * w0 / 1000), feed = Math.max(0, (state.cost.feedKg || 0) - (c.feedAtStock || 0));
    const now = costNow(), base = c.costBase || {}, cost = {}; Object.keys(now).forEach((k) => { cost[k] = Math.max(0, Math.round(now[k] - (base[k] || 0))); });
    const fee = h.fee ? Math.round(h.fee.unit === 'kg' ? h.fee.fee * kg : h.fee.fee) : 0; cost.team = fee + partialsSum('fee');
    const total = Object.values(cost).reduce((a, b) => a + b, 0), price = Number(h.price) || 0, income = Math.round(price * (h.kg || 0)) + partialsSum('income');
    crops.push({ age: sn ? sn.age : age, stocked: sn ? sn.stocked : stocked, alive: sn ? sn.alive + pN : alive, surv: sn ? (sn.stocked ? (sn.alive + pN) / sn.stocked * 100 : 0) : stocked ? alive / stocked * 100 : 0, mean, kg, kgRai: kg / rai, feed, fcr: gain > 0 ? feed / gain : null, adg: (sn ? sn.age : age) > 0 ? (mean - w0) / (sn ? sn.age : age) : null, price, income, cost, total, profit: income - total });
    { const lastR = crops[crops.length - 1]; lastR.brine = c.brineLog || []; c.brineLog = []; if (parts.length) { lastR.partials = parts.map((q) => Object.assign({}, q, { age: q.age != null ? q.age : lastR.age > 0 && q.at && h.at ? Math.max(0, lastR.age - Math.round((h.at - q.at) / 86400)) : null })).concat({ kg: h.kg || 0, price, income: Math.round(price * (h.kg || 0)), last: 1, age: lastR.age, mean: lastR.mean }); c.partials = []; } }
    c.costBase = now;
    if (window.__credit) { const r = crops[crops.length - 1], k = cropKey(lg.length - 1); window.__credit('harvest', k); if (r.profit > 0) window.__credit('profit', k, { profit: Math.round(r.profit) }); if (r.surv >= 70) window.__credit('survival70', k); }
  }
  /* สถิติรุ่นที่เคยจับต้องอยู่ต่อแม้เริ่มเกมใหม่ (เจ้าของสั่ง 2026-12-27): อ่านจากเซฟเกมก่อนหน้าแล้วพกไปใน cfg.past (ขึ้นบัญชีไปกับเซฟ) */
  function carriedCrops() { try { const d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'), c = d && d.game && d.game.cfg; return c ? (c.past || []).concat(c.crops || []).slice(-50) : (d && d.past) || []; } catch (e) { return []; } }
  const perfRows = (r) => { const n = (v, d) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); return [['อายุกุ้ง ณ วันจับ', r.age > 0 ? r.age + ' วัน' + (r.est ? ' (ประมาณ)' : '') : '—'], ['ลูกกุ้งที่ปล่อย', n(r.stocked, 0) + ' ตัว'], ['เหลือรอด (ประมาณ)', r.surv == null ? 'ไม่มีข้อมูล' : n(r.alive, 0) + ' ตัว • ' + n(r.surv, 1) + '%'], ['น้ำหนักเฉลี่ย', n(r.mean, r.mean < 1 ? 3 : 2) + ' กรัม' + (r.mean > 0 ? ' (≈' + n(1000 / r.mean, 0) + ' ตัว/กก.)' : '')], ['โตเฉลี่ยต่อวัน (ADG)', r.adg == null ? '—' : n(r.adg, 3) + ' กรัม/วัน'], ['ผลผลิตในบ่อ', n(r.kg, 0) + ' กก. • ' + n(r.kgRai, 0) + ' กก./ไร่'], ['อาหารที่ให้', n(r.feed, 1) + ' กก.'], ['อัตราแลกเนื้อ (FCR)', r.fcr == null ? '—' : n(r.fcr, 2)]]; };
  /* พาเชียน : แยกข้อมูลแต่ละครั้ง (อายุ ไซส์ ราคา) แล้วรวมทั้งหมด (เจ้าของสั่ง 2026-12-30) */
  const lotG = (q) => (q.mean > 0 ? q.mean : q.n > 0 && q.kg > 0 ? q.kg * 1000 / q.n : 0);   /* กรัม/ตัว */
  const sizeTxt = (g) => (g > 0 ? Math.round(1000 / g).toLocaleString('en-US') + ' ตัว/กก. (' + g.toFixed(1) + ' กรัม)' : '—');
  const lotName = (q, i) => (q.last ? 'จับหมดบ่อ' : 'พาเชียนครั้งที่ ' + (i + 1));
  const lotRows = (q) => [['อายุกุ้ง', q.age > 0 ? q.age + ' วัน' : '—'], ['ไซส์', sizeTxt(lotG(q))], ['น้ำหนักที่จับ', Math.round(q.kg).toLocaleString('en-US') + ' กก.'], ['ราคา', Number(q.price).toLocaleString('en-US') + ' บาท/กก.'], ['รายรับ', Math.round(q.income).toLocaleString('en-US') + ' บาท']];
  const lotSum = (list) => { const kg = list.reduce((a, q) => a + (q.kg || 0), 0), income = list.reduce((a, q) => a + (q.income || 0), 0), pcs = list.reduce((a, q) => a + (lotG(q) > 0 ? q.kg * 1000 / lotG(q) : 0), 0), sized = list.every((q) => lotG(q) > 0 || !(q.kg > 0)); return [['จับทั้งหมด', list.length + ' ครั้ง'], ['น้ำหนักรวม', Math.round(kg).toLocaleString('en-US') + ' กก.'], ['ไซส์เฉลี่ย', sized && pcs > 0 ? sizeTxt(kg * 1000 / pcs) : '—'], ['ราคาเฉลี่ย', kg > 0 ? (income / kg).toFixed(1) + ' บาท/กก.' : '—'], ['รายรับรวม', Math.round(income).toLocaleString('en-US') + ' บาท']]; };
  function openPerf() {
    if (!state.cfg) return; hvCloseOthers(); let o = document.getElementById('perfBox'); if (o) o.remove(); o = document.createElement('div'); o.id = 'perfBox'; o.className = 'modal'; o.style.zIndex = '58';
    const el = (tag, css, txt) => { const x = document.createElement(tag); if (css) x.style.cssText = css; if (txt != null) x.textContent = txt; return x; };
    const card = el('div'); card.className = 'card cat-card'; card.style.maxWidth = '520px'; const hd = el('div'); hd.className = 'cat-head'; const tt = el('div', '', '📈 สรุปผลการเลี้ยง'); tt.className = 'card-t'; const cl = el('button', '', '✕ ปิด'); cl.type = 'button'; cl.className = 'btn small'; cl.addEventListener('click', () => o.remove()); hd.append(tt, cl);
    const body = el('div'); body.className = 'adm-body'; card.append(hd, body); o.appendChild(card); o.addEventListener('click', (e) => { if (e.target === o) o.remove(); }); ($('stage') || document.body).appendChild(o);
    const table = (title, rows) => { const b = el('div', 'margin-bottom:12px'); b.className = 'adm-card'; b.appendChild(el('b', '', title)); rows.forEach(([k, v]) => { const l = el('div', 'display:flex;justify-content:space-between;gap:12px;padding:3px 0;border-bottom:1px solid rgba(148,163,184,.18)'); l.append(el('span', 'opacity:.8', k), el('span', 'font-weight:800;text-align:right', v)); b.appendChild(l); }); body.appendChild(b); };
    const catching = !!(state.cfg.harvest && state.cfg.harvest.hauls && state.cfg.harvest.hauls.length); const now = catching ? null : perfNow(); if (catching) body.appendChild(el('div', 'opacity:.8;margin-bottom:10px', 'กำลังจับกุ้ง — ผลจะแสดงหลังชั่งน้ำหนัก')); else if (now) { table('รุ่นที่กำลังเลี้ยง', perfRows(now)); const ps = state.cfg.partials || []; ps.forEach((q, i) => table(lotName(q, i), lotRows(q))); if (ps.length) table('รวมพาเชียนในรุ่นนี้', lotSum(ps)); } else body.appendChild(el('div', 'opacity:.8;margin-bottom:10px', 'ยังไม่มีกุ้งในบ่อ'));
    if ((state.cfg.harvestLog || []).length > (state.cfg.crops || []).length && !state.cfg.harvest && !window.__spectate) { cropClose(); saveGame(true); }   /* รอบที่จบไปก่อนมีระบบสรุป → สรุปย้อนให้ */
    { const c = state.cfg, j = c.journal, days = j ? Object.keys(j.f || {}).filter((d) => j.f[d] > 0).map(Number) : [];
      (c.crops || []).forEach((r, i) => { const h = (c.harvestLog || [])[i]; if (!h || h.snap || r.est) return; r.est = true; r.surv = null; const age = i === 0 && days.length ? Math.floor(h.at / 86400) - Math.min.apply(null, days) : 0; if (age > 0) { r.age = age; r.adg = r.mean > (Number(c.stockW0) || 0.01) ? (r.mean - (Number(c.stockW0) || 0.01)) / age : null; } }); }
    const crops = (state.cfg.past || []).concat(state.cfg.crops || []).reverse(); body.appendChild(el('div', 'font-weight:800;margin:6px 0', 'ประวัติรุ่นที่จับแล้ว'));
    if (!crops.length) body.appendChild(el('div', 'opacity:.7', 'ยังไม่มี — จะบันทึกเมื่อจับกุ้งจบรอบ'));
    else if (window.__shrimpReport && !window.__spectate) { const rb = el('button', 'display:block;width:100%;margin:0 0 12px', '⬇️ โหลดรายงานผลการเลี้ยง (รูปภาพ)'); rb.type = 'button'; rb.className = 'btn'; rb.addEventListener('click', () => window.__shrimpReport((state.cfg.past || []).concat(state.cfg.crops || []), { farm: state.cfg.name })); body.appendChild(rb); }
    const money = (v) => Math.round(v).toLocaleString('en-US') + ' บาท', inRows = (r) => r.partials ? r.partials.map((q, i) => [(q.last ? 'รายรับจับหมดบ่อ' : 'รายรับพาเชียนครั้งที่ ' + (i + 1)) + ' (' + Math.round(q.kg).toLocaleString('en-US') + ' กก. × ' + q.price + ' บาท)', money(q.income)]) : [['รายรับ (' + Math.round(r.kg).toLocaleString('en-US') + ' กก. × ' + r.price + ' บาท)', money(r.income)]], CN = { pl: 'ลูกกุ้ง', feed: 'อาหาร', power: 'ค่าไฟ', fuel: 'น้ำมัน', brine: 'น้ำเค็ม', mat: 'วัสดุ/สารเคมี/จุลินทรีย์', team: 'ค่าทีมจับ', other: 'ค่าอื่น ๆ' };
    crops.forEach((r, i) => { const no = crops.length - i; table('รุ่นที่ ' + no + ' • ผลการเลี้ยง', perfRows(r)); if (r.brine && r.brine.length) table('รุ่นที่ ' + no + ' • น้ำเค็มที่สั่ง', r.brine.map((q) => [q.ppt + ' ppt ' + q.vol + ' ลบ.ม.', q.baht.toLocaleString('en-US') + ' บาท'])); if (r.partials) { r.partials.forEach((q, i) => table('รุ่นที่ ' + no + ' • ' + lotName(q, i), lotRows(q))); table('รุ่นที่ ' + no + ' • รวมการจับทั้งหมด', lotSum(r.partials)); } if (!r.cost) return;
      table('รุ่นที่ ' + no + ' • กำไร/ขาดทุน', inRows(r).concat(Object.keys(CN).filter((k) => r.cost[k] > 0).map((k) => [CN[k], '− ' + money(r.cost[k])]), [['ต้นทุนรวม', money(r.total)], ['ต้นทุนต่อ กก.', r.kg > 0 ? money(r.total / r.kg) : '—'], [r.profit >= 0 ? '✅ กำไร' : '❌ ขาดทุน', money(Math.abs(r.profit))]])); });
    if (state.cost && state.cost.capexBaht) body.appendChild(el('div', 'opacity:.7', 'เงินลงทุนอุปกรณ์ (ไม่รวมในกำไรต่อรุ่น): ' + money(state.cost.capexBaht)));
  }
  const hvCloseOthers = () => { ['hvPumpBox', 'hvBox', 'perfBox', 'hvDragBox', 'hvAsk'].forEach((id) => { const x = document.getElementById(id); if (x) x.remove(); }); };   // เปิดได้ทีละหน้าต่าง (เจ้าของแจ้ง: ซ้อนทับกัน)
  // ถึงเวลานัดแพแล้ว: ซ่อนปุ่มที่ไม่ได้ใช้ตอนจับกุ้ง (เจ้าของสั่ง 2026-12-20)
  { const st = document.createElement('style'); st.textContent = 'body.hv-go #bioBtn, body.hv-go #bioMenu, body.hv-go [data-fm]:not([data-fm="floor"]):not([data-fm="off"]), body.hv-go #hungerChip, body.hv-go .pump-btn, body.hv-go [data-act="feed"], body.hv-go [data-act="testwater"], body.hv-go [data-act="tray"], body.hv-go [data-act="sample"] { display: none !important; }'; document.head.appendChild(st); }
  setInterval(() => { document.body.classList.toggle('hv-go', !!hvSpeedLimit()); }, 1000);
  // การ์ด "รอจับกุ้ง • แพนัด" กระพริบตั้งแต่ 1 ชม. (เวลาเกม) ก่อนเวลานัด (เจ้าของสั่ง 2026-12-20)
  { const st = document.createElement('style'); st.textContent = '@keyframes hvSoon { 0%, 100% { box-shadow: 0 0 0 0 rgba(250,204,21,0); border-color: #facc15; } 50% { box-shadow: 0 0 18px 6px rgba(250,204,21,.9); border-color: #fff3b0; filter: brightness(1.45); } } #stageBadge.hv-soon { animation: hvSoon 1s ease-in-out infinite; border-color: #facc15; }'; document.head.appendChild(st); }
  setInterval(() => { const sb = $('stageBadge'); if (sb) sb.classList.toggle('hv-soon', !!(hvActive() && state.cfg.harvest.appt && state.cfg.harvest.appt - hvNow() <= 3600)); }, 500);
  // แตะการ์ด "รอจับกุ้ง • แพนัด" มุมขวาบน → เปิดเช็กลิสต์จับกุ้ง
  { const sb = $('stageBadge'); if (sb) sb.addEventListener('click', (e) => { if (!hvActive()) return; e.stopImmediatePropagation(); hvCardTap(); }, true); }
  function openHarvest(wantPart) {
    if (window.__spectate || !state.cfg) return;
    { const q = state.cfg.harvest; if (wantPart === true && q && q.appt && !q.part) { toast('มีนัดจับกุ้งหมดบ่ออยู่แล้ว ยกเลิกนัดก่อนจึงพาเชียนได้'); return; } }
    hvCloseOthers(); let o = document.getElementById('hvBox'); if (o) o.remove(); o = document.createElement('div'); o.id = 'hvBox'; o.className = 'modal'; o.style.zIndex = '58';
    const card = document.createElement('div'); card.className = 'card cat-card'; card.style.maxWidth = '520px';
    const hd = document.createElement('div'); hd.className = 'cat-head'; const tt = document.createElement('div'); tt.className = 'card-t'; const qh = state.cfg.harvest, isPart = qh && qh.appt ? !!qh.part : wantPart === true; tt.textContent = isPart ? '🕸️ พาเชียนกุ้ง (จับบางส่วน)' : '🎣 จับกุ้ง'; const cl = document.createElement('button'); cl.type = 'button'; cl.className = 'btn small'; cl.textContent = '✕ ปิด'; cl.addEventListener('click', () => o.remove()); hd.append(tt, cl);
    const body = document.createElement('div'); body.className = 'adm-body'; card.append(hd, body); o.appendChild(card); o.addEventListener('click', (e) => { if (e.target === o) o.remove(); }); ($('stage') || document.body).appendChild(o);
    const el = (tag, css, txt) => { const x = document.createElement(tag); if (css) x.style.cssText = css; if (txt != null) x.textContent = txt; return x; };
    const INP = 'background:#0b1326;color:#e8eefc;border:1px solid #2b3a63;border-radius:8px;padding:8px 10px;font:inherit;min-width:0;width:130px';
    const paint = () => {
      body.textContent = ''; const h = hvData(), p = hvPond();
      const can = isPart ? p.kg > HV_PART_MIN_KG || !!h.appt : p.ok; const steps = [{ t: isPart ? 'กุ้งในบ่อเกิน ' + HV_PART_MIN_KG + ' กก.' : 'กุ้งถึงเกณฑ์จับ', done: can }, { t: 'ติดต่อแพ (ผู้รับซื้อ)', done: !!h.appt }, { t: 'ติดต่อทีมลากกุ้ง', done: !!h.tow }, { t: isPart ? 'สูบน้ำลดระดับ (ไม่บังคับ ไม่สูบแห้ง)' : 'สูบน้ำลดระดับ', done: !!h.started || (isPart && !!h.tow) }, { t: 'ลากอวน และขนกุ้งขึ้นรถ' }, { t: 'คัด/ชั่งที่โรงคัด ขึ้นรถห้องเย็น', soon: true }, { t: 'สรุปรอบ และจ่ายค่าทีมจับ', soon: true }];
      let cur = steps.findIndex((q) => !q.done); if (cur < 0) cur = steps.length;
      steps.forEach((q, i) => {
        const row = el('div', 'display:flex;gap:12px;align-items:stretch'), rail = el('div', 'display:flex;flex-direction:column;align-items:center;width:34px;flex:none');
        const state_ = q.done ? 'done' : i === cur ? 'cur' : 'todo';
        const dot = el('div', 'width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;flex:none;' + (state_ === 'done' ? 'background:#16a34a;color:#fff' : state_ === 'cur' ? 'background:#3b82f6;color:#fff;box-shadow:0 0 0 5px rgba(59,130,246,.3)' : 'border:3px solid #64748b'), state_ === 'done' ? '✓' : state_ === 'cur' ? '…' : '');
        rail.appendChild(dot); if (i < steps.length - 1) rail.appendChild(el('div', 'width:4px;flex:1;min-height:16px;background:' + (q.done ? '#16a34a' : '#334155')));
        const main = el('div', 'flex:1;padding-bottom:14px;min-width:0'); main.appendChild(el('div', 'font-weight:800;padding-top:5px', (i + 1) + '. ' + q.t));
        if (state_ === 'cur') main.appendChild(el('span', 'display:inline-block;background:#3b82f6;color:#fff;border-radius:999px;padding:1px 10px;font-size:12px;font-weight:800;margin:3px 0', '● อยู่ตรงนี้'));
        const note = (txt) => main.appendChild(el('div', 'font-size:13px;opacity:.85;margin-top:2px', txt));
        if (i === 0) { note(h.hauls && h.hauls.length ? 'กำลังจับ — น้ำหนักรู้ตอนชั่ง' : 'ในบ่อ: ' + p.kg.toFixed(0) + ' กก. • เฉลี่ย ' + p.g.toFixed(p.g < 1 ? 3 : 1) + ' กรัม' + (p.g > 0 ? ' (≈' + Math.round(1000 / p.g).toLocaleString('en-US') + ' ตัว/กก.)' : '')); note(isPart ? 'พาเชียนได้เมื่อกุ้งในบ่อรวมเกิน ' + HV_PART_MIN_KG + ' กก. • จับออกบางส่วนแล้วเลี้ยงต่อ' : 'เกณฑ์เริ่มจับ: อายุกุ้งมากกว่า ' + HV_MIN_AGE + ' วัน (ตอนนี้ ' + p.age + ' วัน) และน้ำหนักรวมในบ่อตั้งแต่ ' + HV_MIN_KG + ' กก. ขึ้นไป'); }
        if (i === 1) {
          if (h.appt) { if (h.part) note('🎯 นัดจับออก ' + Math.round(h.part).toLocaleString('en-US') + ' กก.'); note('ราคารับซื้อ ' + Number(h.price).toLocaleString('en-US') + ' บาท/กก.' + (h.countPerKg ? ' (ไซส์ ' + h.countPerKg + ' ตัว/กก.)' : '')); note('📅 แพนัดทีมคัดมาถึง: ' + hvWhen(h.appt) + (hvLeft() ? ' (' + hvLeft() + ')' : '')); }
          else if (can) {
            const cnt = p.g > 0 ? Math.round(1000 / p.g) : 0, cp = cnt ? centralPrice(cnt) : 0; note(cp > 0 ? '💰 ราคากลางวันนี้ ' + cp.toLocaleString('en-US') + ' บาท/กก. (ไซส์ ' + cnt + ' ตัว/กก.) — โทรนัดแพ แพเป็นคนกำหนดเวลา' : 'กรอกราคาที่ตกลงกับแพ ตามไซส์ตอนนี้ (บาท/กก.) แล้วโทรนัด — แพเป็นคนกำหนดเวลา');
            const r = el('div', 'display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;align-items:center'), inp = el('input', INP); inp.type = 'number'; inp.min = '1'; inp.inputMode = 'decimal'; inp.placeholder = 'บาท/กก.'; if (cp > 0) { inp.value = cp; inp.readOnly = true; inp.style.opacity = '0.75'; inp.title = 'ราคากลาง แก้ไม่ได้'; }
            const want = el('input', INP); want.type = 'number'; want.min = '1'; want.inputMode = 'numeric'; want.placeholder = 'จะจับออก (กก.)'; const b = el('button', null, '📞 โทรแพ นัดวันจับ'); b.type = 'button'; b.className = 'btn small'; b.addEventListener('click', () => { const v = cp > 0 ? cp : Number(inp.value); if (!(v > 0)) { toast('กรอกราคา บาท/กก. ก่อนครับ'); return; } const w = Math.round(Number(want.value)); if (isPart) { if (!(w > 0)) { toast('กรอกน้ำหนักที่จะจับออก (กก.) ก่อนครับ'); return; } if (w >= p.kg) { toast('ในบ่อมีประมาณ ' + p.kg.toFixed(0) + ' กก. กรอกให้น้อยกว่านี้ (ถ้าจะจับหมดใช้ 🎣 จับกุ้ง)'); return; } h.part = w; } else delete h.part; h.price = v; h.central = cp > 0; h.countPerKg = p.g > 0 ? Math.round(1000 / p.g) : 0; h.appt = hvApptTime(); log('ติดต่อแพ: ราคา ' + v + ' บาท/กก.' + (h.part ? ' • พาเชียน ' + h.part + ' กก.' : '') + ' • แพนัด ' + hvWhen(h.appt)); saveGame(true); paint(); });
            if (isPart) r.append(inp, want, b); else r.append(inp, b); main.appendChild(r);
          } else note(isPart ? 'กุ้งในบ่อยังไม่เกิน ' + HV_PART_MIN_KG + ' กก.' : 'รอให้กุ้งถึงเกณฑ์ก่อน');
        }
        if (i === 2) {
          if (h.tow) { note('ค่าทีมลาก: ' + Number(h.tow.fee).toLocaleString('en-US') + (h.tow.unit === 'kg' ? ' บาท/กก.' : ' บาท (เหมาครั้ง)')); note('🚚 ทีมลากเข้าบ่อ: ' + hvWhen(h.tow.at)); }
          else if (h.appt) {
            note('แจ้งเวลาให้ทีมลากเข้าบ่อ และกรอกค่าทีมจับ');
            const r = el('div', 'display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;align-items:center'), when = el('select', INP);
            [1, 2, 3, 4, 6].forEach((hr) => { const op = document.createElement('option'); op.value = String(hr); op.textContent = 'ก่อนแพ ' + hr + ' ชม.'; if (hr === 3) op.selected = true; when.appendChild(op); });
            const unit = el('select', INP); [['lump', 'เหมาครั้ง (บาท)'], ['kg', 'บาท/กก.']].forEach(([v, lb]) => { const op = document.createElement('option'); op.value = v; op.textContent = lb; unit.appendChild(op); });
            const fee = el('input', INP); fee.type = 'number'; fee.min = '0'; fee.inputMode = 'decimal'; fee.placeholder = 'ค่าทีมจับ';
            const b = el('button', null, '📞 แจ้งทีมลาก'); b.type = 'button'; b.className = 'btn small'; b.addEventListener('click', () => { const v = Number(fee.value); if (fee.value === '' || !(v >= 0)) { toast('กรอกค่าทีมจับก่อนครับ'); return; } const at = h.appt - Number(when.value) * 3600; if (at <= hvNow()) { toast('เวลานั้นเลยมาแล้ว เลือกให้ใกล้เวลาแพกว่านี้ครับ'); return; } h.tow = { fee: v, unit: unit.value, at }; log('ติดต่อทีมลาก: เข้าบ่อ ' + hvWhen(at)); saveGame(true); paint(); });
            r.append(when, unit, fee, b); main.appendChild(r);
            const est = el('div', 'font-size:13px;font-weight:800;color:#fbbf24;margin-top:4px'), upd = () => { const v = Number(fee.value); est.textContent = fee.value === '' || !(v >= 0) ? '' : unit.value === 'kg' ? '≈ ฿' + Math.round(v * (h.part || p.kg)).toLocaleString('en-US') + ' (฿' + v.toLocaleString('en-US') + '/กก. × ' + (h.part || p.kg).toFixed(0) + (h.part ? ' กก. ที่นัด)' : ' กก. ในบ่อตอนนี้)') : 'ค่าทีมจับรวม ≈ ฿' + v.toLocaleString('en-US'); }; fee.addEventListener('input', upd); unit.addEventListener('change', upd); main.appendChild(est);
          } else note('ติดต่อแพให้ได้เวลานัดก่อน');
        }
        if (i === 3) note(isPart && !h.started ? 'ลากได้เลยโดยไม่ต้องสูบ • ถ้าลดน้ำจะลากได้มากขึ้นต่ออวน (ลดแล้วอย่าลืมเติมน้ำกลับ)' : h.started ? 'เริ่มลดน้ำแล้ว • ตอนนี้ ' + state.water.toFixed(2) + ' ม.' : h.tow ? 'แตะที่เครื่องสูบจับกุ้งมุมบ่อ แล้วกดติดเครื่อง (ลดน้ำล่วงหน้าก่อนเวลานัดได้)' : 'นัดแพและทีมลากก่อน');
        if (i === 4) { note(h.hauls && h.hauls.length ? 'ลากแล้ว ' + h.hauls.length + ' อวน' : 'แตะรถทีมลาก แล้วกด "ลากกุ้ง"'); note('การขนด้วยรถฟาร์ม — กำลังสร้าง'); }
        if (q.soon) note('กำลังสร้าง — จะมาในรอบถัดไป');
        row.append(rail, main); body.appendChild(row);
      });
      if (h.appt && !(h.part && (h.hauls || []).length)) { const c = el('button', 'margin-top:4px', 'ยกเลิกนัดทั้งหมด'); c.type = 'button'; c.className = 'btn ghost small'; c.addEventListener('click', () => { delete h.appt; delete h.tow; delete h.pump; delete h.started; delete h.cold; delete h.lit; delete h.haul; delete h.hauls; delete h.onBank; delete h.phase; delete h.carry; delete h.inTank; delete h.tubs; delete h.weighed; delete h.actEnd; delete h.shiftEnd; delete h.full; delete h.tubIdx; delete h.lastT; delete h.truckReady; delete h.auto2; delete h.final; delete h.bottom; delete h.dragGone; delete h.crewReady; delete h.doneAt; delete h.price; delete h.countPerKg; delete h.part; delete h.partN; delete h.partEnd; delete h.partAsk; log('ยกเลิกนัดจับกุ้ง'); saveGame(true); paint(); }); body.appendChild(c); }
    };
    paint();
  }

  // ----- แท็บขวา -----
  qsa('.tab', $('tabs')).forEach((b) => b.addEventListener('click', () => {
    qsa('.tab', $('tabs')).forEach((x) => x.classList.toggle('on', x === b));
    qsa('.panel').forEach((p) => p.classList.toggle('on', p.id === 'p-' + b.dataset.tab));
  }));

  // ----- ปุ่มจัดการ (ยังไม่ทำงานจริง) -----
  qsa('[data-act]', $('actions')).forEach((b) => b.addEventListener('click', () => {
    if (!state.started) { toast('กด "เริ่มเกม" ก่อนครับ'); $('setup').hidden = false; return; }
    if (b.dataset.act === 'pump') { if (state.pond === 'canal') { toast('คลองเป็นแหล่งน้ำธรรมชาติ — เลือก ② บ่อพัก หรือ ③ บ่อเลี้ยง แล้วกดสูบน้ำ'); return; } openPump(state.pond); return; }
    if (b.dataset.act === 'feed') { if (noShrimp()) { toast('ยังไม่มีกุ้งในบ่อ — ให้อาหารไม่ได้ ปล่อยกุ้งก่อน'); return; } { const bb = $('whMoveBtn'); if (bb) bb.hidden = true; } renderFeedBox(); $('feedSet').hidden = true; feedSetBtnUpd(); $('feedBox').hidden = false; return; }
    if (b.dataset.act === 'testwater') { openTwBox(); return; }
    if (b.dataset.act === 'tray') { openTrayBox(); return; }
    if (b.dataset.act === 'journal') { renderJournal(); $('journalBox').hidden = false; return; }
    if (b.dataset.act === 'lime') { renderChemBox(); $('chemBox').hidden = false; return; }
    if (b.dataset.act === 'probiotic') { renderProbioBox(); $('probioBox').hidden = false; return; }
    if (b.dataset.act === 'perf') { openPerf(); return; }
    if (b.dataset.act === 'addpond') { openAddPond(); return; }
    if (b.dataset.act === 'harvest' && window.__harvestModeOn) { openHarvest(); return; }
    if (b.dataset.act === 'partial' && window.__harvestModeOn) { openHarvest(true); return; }
    toast(ACTS[b.dataset.act] || 'เร็วๆ นี้');
  }));

  // ----- ความเร็วเวลา (ปุ่มเปลี่ยนสถานะอย่างเดียว) -----
  qsa('.sp').forEach((b) => b.addEventListener('click', () => setSpeed(Number(b.dataset.sp))));

  // ----- เต็มจอ + ล็อกแนวนอน (ใช้ได้เฉพาะบางเบราว์เซอร์) -----
  // เข้าเกมแล้วเต็มจออัตโนมัติ (ต้องเรียกจากการกดปุ่มของผู้เล่น เบราว์เซอร์ถึงยอม)
  const autoFs = () => { try { if (!document.fullscreenElement && document.documentElement.requestFullscreen) { const r = document.documentElement.requestFullscreen(); if (r && r.then) r.then(() => { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); }).catch(() => {}); } } catch (e) {} };
  window.__autoFs = autoFs;
  // จัดตำแหน่งปุ่มให้พอดีจอ: วัดความสูงแถบล่าง/ชิปด้านบน แล้วบีบเป็น compact เมื่อจอเตี้ย (มือถือ)
  const fitUi = () => {
    const st = $('stage'), top = document.querySelector('.top'), tc = document.querySelector('.edge-lgroup'), root = document.documentElement.style;
    if (!st || !top) return;
    st.classList.toggle('compact', st.clientHeight < 520 || st.clientWidth < 760);
    root.setProperty('--barh', (top.offsetHeight + 10) + 'px');
    if (tc) root.setProperty('--p3top', (tc.offsetTop + tc.offsetHeight + 8) + 'px');
  };
  window.addEventListener('resize', fitUi); setInterval(fitUi, 700); setTimeout(fitUi, 50);
  // ซ่อนปุ่มหน้าเล่นเกมตอนอยู่หน้าเริ่มเกม (การ์ดตั้งค่า)
  (() => { const su = $('setup'), st = $('stage'); if (!su || !st) return; const sync = () => { st.classList.toggle('in-setup', !su.hidden); if (window.__updateHint) window.__updateHint(); if (window.__fitStage) window.__fitStage(); }; sync(); new MutationObserver(sync).observe(su, { attributes: true, attributeFilter: ['hidden'] }); })();
  // "ออกจากเกม" (เดิมเขียนว่า กลับ แต่พาไปหน้าเลขา) — เปิดจากในแอป LINE (LIFF) = ปิดหน้าต่างเกม ; เปิดจากเบราว์เซอร์ปกติ = ไปหน้าแรกตามลิงก์เดิม
  qsa('.exit-game').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); $('exitBox').hidden = false; }));   /* ถามยืนยันก่อนออกเสมอ (กดพลาดไม่หลุดเกม) */
  /* ===== MISSION FAILED (เจ้าของสั่ง 2026-12-23): กุ้งเหลือต่ำกว่า 15% เพราะตายจากปัญหา โดยยังไม่ได้จับเลย → ป้าย + สรุปสาเหตุ + เริ่มเกมใหม่ ===== */
  const MF_AT = 0.15;
  const MF_WHY = [['deadDO', 'ออกซิเจนต่ำ', 'เปิดเครื่องตีน้ำให้พอ โดยเฉพาะกลางคืนและเช้ามืด'], ['deadWater', 'น้ำเสีย / ค่าน้ำเกินเกณฑ์', 'ตรวจค่าน้ำสม่ำเสมอ ลดอาหารเมื่อแอมโมเนียสูง เปลี่ยนน้ำหรือดูดเลน'], ['deadDisease', 'โรค', 'เตรียมบ่อให้สะอาด รักษาค่าน้ำให้นิ่ง ไม่ปล่อยแน่นเกินไป'], ['deadStarve', 'อดอาหาร', 'ให้อาหารตามที่กุ้งต้องการ และเช็คยอ'], ['deadMolt', 'ลอกคราบไม่ผ่าน / ขาดแร่ธาตุ', 'รักษาอัลคาไลน์และแร่ธาตุให้พอ'], ['deadEaten', 'กินกันเอง', 'ให้อาหารให้พอและกระจายทั่วบ่อ ไม่ปล่อยแน่นเกินไป'], ['deadNat', 'ตายตามธรรมชาติ', 'เป็นการสูญเสียปกติของการเลี้ยง']];
  function mfData() {
    const c = state.cfg, pop = state.pop; if (!c || window.__spectate || !state.started || !state.stocked || !pop || !pop.stats) return null;
    const st = pop.stats, stocked = st.stocked || 0, t0 = pop.t0 || 0; if (!(stocked > 0) || !(pop.alive >= 0)) return null;
    if ((c.harvest && (c.harvest.snap || c.harvest.haul)) || (c.harvestLog || []).some((h) => h && h.at > t0)) return null;   /* มีการจับแล้ว = ไม่ใช่ความล้มเหลว */
    return { c, pop, st, stocked, alive: Math.round(pop.alive), surv: (pop.alive + partialsSum('n')) / stocked, key: String(t0) };
  }
  function mfOpen(d) {
    const box = document.createElement('div'); box.id = 'mfBox'; box.className = 'modal';
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const card = mk('div', 'mf-card'), img = mk('img', 'mf-img'); img.src = '/sim-assets/mission-failed.webp'; img.alt = 'MISSION FAILED';
    const n = (v) => Math.round(v).toLocaleString('th-TH'), sub = mk('div', 'mf-sub', 'กุ้งเหลือรอด ' + (d.surv * 100).toFixed(1) + '% (' + n(d.alive) + ' จาก ' + n(d.stocked) + ' ตัว)');
    const sum = mk('div', 'mf-sum'); sum.hidden = true;
    const line = (a, b, cls) => { const r = mk('div', 'mf-row' + (cls ? ' ' + cls : '')); r.appendChild(mk('span', null, a)); r.appendChild(mk('b', null, b)); sum.appendChild(r); };
    const fill = () => {
      sum.textContent = ''; const st = d.st, lost = Math.max(0, d.stocked - d.alive), age = Math.max(0, Math.floor((state.simSec - (d.pop.t0 || 0)) / 86400));
      line('อายุกุ้ง', age + ' วัน'); line('สูญเสียทั้งหมด', n(lost) + ' ตัว');
      const why = MF_WHY.map((q) => ({ name: q[1], tip: q[2], v: st[q[0]] || 0 })).filter((q) => q.v >= 1).sort((a, b) => b.v - a.v), rest = lost - why.reduce((a, q) => a + q.v, 0);
      if (rest >= Math.max(1, d.stocked * 0.005)) why.push({ name: 'สูญหายอื่นๆ (ไม่ได้บันทึกสาเหตุ)', tip: '', v: rest }); why.sort((a, b) => b.v - a.v);
      sum.appendChild(mk('div', 'mf-h', 'ปัญหามาจากอะไร (มากไปน้อย)'));
      why.forEach((q) => { line(q.name, n(q.v) + ' ตัว • ' + (lost > 0 ? Math.round(q.v / lost * 100) : 0) + '%', 'mf-why'); if (q.tip) sum.appendChild(mk('div', 'mf-tip', 'ครั้งหน้า: ' + q.tip)); });
      if (!why.length) sum.appendChild(mk('div', 'mf-tip', 'ยังไม่มีข้อมูลสาเหตุ'));
      const m = d.pop.mass; if (m) { sum.appendChild(mk('div', 'mf-h', 'ตายหมู่ครั้งล่าสุด (เวลา ' + m.at + ')')); line('ตายใน 1 ชม.', n(m.dead) + ' ตัว'); const f = (v, k) => (typeof v === 'number' ? v.toFixed(k) : '–'); line('ค่าน้ำตอนนั้น', 'DO ' + f(m.doBulk, 1) + ' • pH ' + f(m.pH, 2) + ' • NH₃ ' + f(m.nh3, 2) + ' • ' + f(m.T, 1) + '°C'); if (m.why) sum.appendChild(mk('div', 'mf-tip', m.why)); }
      const now = costNow(), base = d.c.costBase || {}, spent = Object.keys(now).reduce((a, k) => a + Math.max(0, now[k] - (base[k] || 0)), 0), feed = Math.max(0, (state.cost.feedKg || 0) - (d.c.feedAtStock || 0));
      sum.appendChild(mk('div', 'mf-h', 'ต้นทุนของรุ่นนี้')); line('อาหารที่ให้', feed.toFixed(1) + ' กก.'); line('เงินที่ใช้ไป', n(spent) + ' บาท');
    };
    const row = mk('div', 'mf-btns'), bSum = mk('button', 'btn ghost', '📋 ดูสรุปปัญหา'), bNew = mk('button', 'btn', '🆕 เริ่มเกมใหม่'), bX = mk('button', 'mf-x', '✕'); bSum.type = bNew.type = bX.type = 'button'; bX.title = 'ปิดแล้วเลี้ยงต่อ';
    bSum.addEventListener('click', () => { if (sum.hidden) fill(); sum.hidden = !sum.hidden; bSum.textContent = sum.hidden ? '📋 ดูสรุปปัญหา' : '▲ ซ่อนสรุป'; });
    bNew.addEventListener('click', () => { const ng = document.getElementById('newGameBtn'); if (ng) ng.dispatchEvent(new MouseEvent('click', { bubbles: true })); });   /* ปุ่มเป็น SVG <g> ไม่มี .click() */
    bX.addEventListener('click', () => box.remove());
    row.appendChild(bSum); row.appendChild(bNew); card.appendChild(bX); card.appendChild(img); card.appendChild(sub); card.appendChild(row); card.appendChild(sum); box.appendChild(card); ($('stage') || document.body).appendChild(box);
  }
  setInterval(() => {
    const d = mfData(), open = document.getElementById('mfBox'); if (!d) { if (open) open.remove(); return; }
    if (d.surv >= MF_AT || d.c.failSeen === d.key || open) return;
    d.c.failSeen = d.key; mfOpen(d);
    { const pl = window.__simPlayer; if (pl && !pl.admin && !window.__simAdmin && !window.__simSecretaryUser) { const top = MF_WHY.filter((w) => (d.st[w[0]] || 0) > 0).sort((a, b) => d.st[b[0]] - d.st[a[0]])[0];   /* เก็บสถิติให้หลังบ้าน */
      fetch('/api/game/mission-failed', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: d.key, survival: Math.round(d.surv * 1000) / 10, cause: top ? top[1] : '' }) }).catch(() => {}); } } log('💥 MISSION FAILED — กุ้งเหลือรอดต่ำกว่า 15%'); saveGame(true);
  }, 2000);
  { const ng = document.getElementById('newGameBtn'); if (ng) ng.addEventListener('click', (ev) => { ev.stopPropagation();   // เริ่มเกมใหม่: บันทึกเกมปัจจุบันก่อน แล้วรีโหลดกลับไปหน้าตั้งค่าบ่อเริ่มต้น (ข้ามหน้า "เล่นต่อ")
    if (!window.confirm('เริ่มเกมใหม่? เกมปัจจุบันจะถูกบันทึกไว้ก่อน แล้วกลับไปหน้าตั้งค่าบ่อเริ่มต้น')) return;
    try { if (state.started) saveGame(true); } catch (err) { /* ข้าม */ }
    try { sessionStorage.setItem('simForceNew', '1'); } catch (err) { /* ข้าม */ }
    location.reload(); }); }
  { const pm = $('p3Modes'), mm = $('p3ModeMain'); if (pm && mm) { mm.addEventListener('click', () => { const was = mm.classList.contains('on'); pm.classList.toggle('open', was ? !pm.classList.contains('open') : false); }, true); pm.querySelectorAll('#p3More [data-p3]').forEach((b) => b.addEventListener('click', () => pm.classList.remove('open'))); document.addEventListener('pointerdown', (e) => { if (pm.classList.contains('open') && !pm.contains(e.target)) pm.classList.remove('open'); }, true);   /* แตะที่อื่นบนหน้าจอ = หุบรายการมุมมอง (เจ้าของสั่ง 2026-12-11) */ } }   // ปุ่มมุมมองบ่อ: แตะ = ยืด/หุบรายการมุมมองอื่น
  $('exitNo').addEventListener('click', () => { $('exitBox').hidden = true; });
  $('exitYes').addEventListener('click', () => {
    try { if (state.started) saveGame(true); } catch (err) { /* ข้าม */ }
    $('exitBox').hidden = true;
    try { if (window.liff && window.liff.isInClient && window.liff.isInClient()) { window.liff.closeWindow(); return; } } catch (err) { /* ใช้ลิงก์ปกติต่อ */ }
    location.href = '/';
  });
  $('fsBtn').addEventListener('click', async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      else if (document.exitFullscreen && document.fullscreenElement) await document.exitFullscreen();
      if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
    } catch (e) { toast('เบราว์เซอร์นี้ไม่รองรับการล็อกแนวนอน — หมุนจอเองได้เลยครับ'); }
  });

  // ----- ปุ่มซ่อน/ยืดเมนูซ้าย-ขวา (ฉากกลางเต็มจอ) -----
  function togglePanel(side) {
    const el = document.querySelector(side === 'l' ? '.left' : '.right'); const btn = $(side === 'l' ? 'edgeL' : 'edgeR');
    const open = !el.classList.contains('open');
    el.classList.toggle('open', open);
    btn.innerHTML = open ? '<span class="ico">✕</span><span class="lb"> ปิด</span>' : (side === 'l' ? '<span class="ico">☰</span><span class="lb"> จัดการ</span>' : '<span class="ico">📊</span><span class="lb"> ค่า/ต้นทุน</span>');
    if (side === 'r') edgeRUpd();
  }
  function edgeRUpd() {   // มีแจ้งเตือน → ปุ่ม ค่า/ต้นทุน กลายเป็น "⚠️ แจ้งเตือน" กระพริบ (เจ้าของสั่ง 2026-12-17)
    const btn = $('edgeR'), el = document.querySelector('.right'); if (!btn || !el) return; const open = el.classList.contains('open'), ks = window.__hvNoAlert ? {} : (window.__alertKeys || {}), lv = Math.max(0, ...Object.keys(ks).map((k) => ks[k])), on = lv > 0 && !open;
    btn.classList.toggle('alert-blink', on); btn.classList.toggle('alert-red', on && lv >= 2);
    if (on) btn.innerHTML = '<span class="ico">⚠️</span><span class="lb"> แจ้งเตือน (' + Object.keys(ks).length + ')</span>'; else if (!open) btn.innerHTML = '<span class="ico">📊</span><span class="lb"> ค่า/ต้นทุน</span>';
  }
  $('edgeL').addEventListener('click', () => togglePanel('l'));
  $('edgeR').addEventListener('click', () => togglePanel('r'));

  // ----- ตัวเลือกที่วาดเอง แทน <select> ของระบบ (ป๊อปอัประบบไม่หมุนตามภาพตอนถือแนวตั้ง) -----
  qsa('select', $('setup')).forEach((sel) => {
    if (!sel || !sel.options) return;   /* บางเครื่อง (iOS+แปลภาษาอัตโนมัติ) แทนที่ select จนไม่มี .options → ข้ามแทนที่จะพังทั้งหน้า */
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'selbtn';
    const sync = () => { const o = sel.options && sel.options[sel.selectedIndex]; btn.textContent = o ? o.text : '— เลือก —'; btn.disabled = sel.disabled; };
    sync(); sel.addEventListener('change', sync); sel.parentNode.appendChild(btn);
    btn.addEventListener('click', () => {
      const label = sel.parentNode.firstChild.textContent.trim();
      $('pickTitle').textContent = label; const list = $('pickList'); list.textContent = '';
      Array.from(sel.options).forEach((o, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'pick-opt' + (i === sel.selectedIndex ? ' on' : '');
        b.textContent = o.text; b.disabled = o.disabled;
        b.addEventListener('click', () => { sel.selectedIndex = i; sync(); $('picker').hidden = true; });
        list.appendChild(b);
      });
      $('picker').hidden = false;
    });
  });
  $('picker').addEventListener('click', (e) => { if (e.target === $('picker')) $('picker').hidden = true; });

  // ----- หน้าตั้งค่าเริ่มเกม -----
  const fmt = (n) => Number(n).toLocaleString('th-TH');
  const setDis = (id, test) => { Array.from($(id).options).forEach((o) => { o.disabled = test(o.value); }); };
  const setVal = (id, v) => { $(id).value = String(v); $(id).dispatchEvent(new Event('change')); };
  const MIX_RAI = [3, 4, 5];
  function stockInfo() {
    const rai = Number($('fSize').value), max = rai * 300000, v = Number($('fStock').value) || 0;
    $('fStockHint').textContent = 'ปล่อยได้ 100,000 – ' + fmt(max) + ' ตัว (ไม่เกิน 3 แสนตัว/ไร่) • ตอนนี้ ≈ ' + (v / (rai * 1600 * (Number($('fLevel').value) || 1.2))).toFixed(1) + ' ตัว/ลบ.ม. (ที่ระดับน้ำ ' + (Number($('fLevel').value) || 1.2).toFixed(1) + ' ม.)';
    return { rai, max, v };
  }
  function applyRules() {
    const mix = $('fSpecies').value === 'mix';
    setDis('fSystem', (v) => mix && v !== 'earth'); setDis('fSalinity', (v) => mix && v !== '0'); setDis('fSize', (v) => mix && !MIX_RAI.includes(Number(v)));
    if (mix) { setVal('fSystem', 'earth'); setVal('fSalinity', '0'); if (Number($('fSize').value) < 3) setVal('fSize', '3'); }
    $('fRule').textContent = mix ? 'กุ้งขาวผสมก้ามกราม: เลี้ยงได้เฉพาะบ่อดิน • ความเค็ม 0 ppt • ขนาดบ่อ 3 / 4 / 5 ไร่ เท่านั้น' : '';
    const i = stockInfo(); if (i.v > i.max) { $('fStock').value = String(i.max); stockInfo(); }
  }
  /* กุลาดำ / ขาวผสมก้ามกราม ยังไม่เปิดให้เลือก (เจ้าของสั่ง 2026-12-27) : แจ้งวันอัปเดตแล้วกลับเป็นกุ้งขาว */
  const SP_SOON = 'ชนิดนี้จะอัปเดต 28 ม.ค. 70 ครับ';
  $('fSpecies').addEventListener('change', () => { if ($('fSpecies').value === 'vannamei') return; $('fSpecies').value = 'vannamei'; toast('🦐 ' + SP_SOON); $('fSpecies').dispatchEvent(new Event('change', { bubbles: true })); });
  $('fSpecies').addEventListener('change', applyRules); $('fSize').addEventListener('change', applyRules);
  $('fStock').addEventListener('input', stockInfo);
  $('fLevel').addEventListener('input', () => { $('fLevelVal').textContent = Number($('fLevel').value).toFixed(1); if (typeof stockInfo === 'function') stockInfo(); });
  applyRules();
  /* โหมดมิสชั่น: ค่าตั้งต้นล็อกเท่ากันทุกคน */
  if (window.__mission) {
    const M = window.__mission;
    [['fSpecies', 'vannamei'], ['fSystem', 'earth'], ['fSalinity', M.salinity], ['fSize', M.rai], ['fStock', M.stock], ['fLevel', M.level], ['fTemp', 'fixed'], ['fProvince', null]].forEach(([id, v]) => { const x = $(id); if (!x) return; if (v != null) x.value = String(v); x.disabled = true; x.dispatchEvent(new Event('change')); });
    if ($('fPinBtn')) $('fPinBtn').disabled = true;
    $('fLevelVal').textContent = Number(M.level).toFixed(1); stockInfo();
  }

  // วาดหน้าจอเกมจากข้อมูลใน state.cfg (ใช้ทั้งตอนเริ่มเกมใหม่และตอนโหลดเกมที่บันทึกไว้)
  function paintGame() {
    const c = state.cfg, sel = (id) => { const s = $(id); return s.options[s.selectedIndex].text; };
    $('farmName').textContent = c.name; pmLabel(); if (!state.pond || state.pond === 'culture') selectPond('culture');
    const optOf = (id, v) => { const o = Array.from($(id).options).find((x) => x.value === String(v)); return o ? o.text : String(v); };   /* ค่าของบ่อที่กำลังดู (จาก cfg) ไม่ใช่จากฟอร์มตั้งค่าซึ่งเป็นของบ่อ 1 */
    $('kvFarm').textContent = c.name; $('kvSpecies').textContent = optOf('fSpecies', c.species); $('kvSystem').textContent = optOf('fSystem', c.system);
    $('kvSalinity').textContent = optOf('fSalinity', c.salinity); $('kvSize').textContent = c.rai + ' ไร่'; $('kvStock').textContent = fmt(c.stock) + ' ตัว';
    $('kvDensity').textContent = (c.stock / (c.rai * 1600 * c.level)).toFixed(1) + ' ตัว/ลบ.ม.'; $('kvLevel').textContent = c.level.toFixed(1) + ' ม.';
    $('kvProvince').textContent = sel('fProvince');
    $('chipWx').textContent = sel('fProvince'); $('chipCash').textContent = '–';
    window.__pond3dCfg = { rai: c.rai, pe: c.system === 'pe', water: state.water, shrimp: 0, species: c.species, pitCorner: 'tr' };
    $('setup').hidden = true;
    refreshSim();
  }

  $('startBtn').addEventListener('click', () => {
    if (window.__mission) { let d = null; try { d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { d = null; } if (state.started || (d && d.game && d.game.cfg)) { toast('มิสชั่นเล่นได้คนละ 1 รอบ — กดเล่นต่อจากที่บันทึก'); return; } }
    window.__autoFs && window.__autoFs();
    if (window.__p3Import) window.__p3Import(null);
    const sel = (id) => { const s = $(id); return s.options[s.selectedIndex].text; };
    const i = stockInfo();
    if (!(i.v >= 100000 && i.v <= i.max)) { toast('จำนวนที่ปล่อยต้องอยู่ระหว่าง 100,000 – ' + fmt(i.max) + ' ตัว'); $('fStock').focus(); return; }
    const name = ($('fName').value || '').trim() || 'ฟาร์มของฉัน';
    const level = Number($('fLevel').value), resv = Math.round((1 + Math.random() * 2) * 10) / 10, pe = $('fSystem').value === 'pe';
    state.cfg = { pit: 'tr', pin: $('fPin') ? PinMap.parse($('fPin').value) : null, name, species: 'vannamei', system: $('fSystem').value, salinity: Number($('fSalinity').value), rai: i.rai, tempMode: $('fTemp') ? $('fTemp').value : 'real', stock: i.v, level, province: $('fProvince').value, reservoir: { rai: 7, level: resv }, past: carriedCrops() };
    if (window.__mission) { const M = window.__mission; Object.assign(state.cfg, { system: 'earth', salinity: M.salinity, rai: M.rai, stock: M.stock, level: M.level, tempMode: 'fixed', reservoir: { rai: 7, level: 2 }, past: [], feed: { protein: M.protein, size: '01' }, mission: { id: M.id, strain: M.strain, protein: M.protein, stock: M.stock, alk: M.alk, maxAge: M.maxAge } }); }
    state.started = true; gameEvent('start', { species: state.cfg.species, rai: state.cfg.rai, stock: state.cfg.stock });
    state.alMsg = null; state.pop = null; state.popSaved = null; state.massSaved = null; state.water = 0; state.stocked = false; state.simSec = 0; state.cost = { fuelL: 0, kwh: 0 }; state.pumps = { reservoir: null, culture: null };
    paintGame();
    $('setup').hidden = true;
    log('เริ่มเกม: ' + name + ' • ' + sel('fSpecies') + ' • ' + sel('fSystem') + ' • ความเค็ม ' + $('fSalinity').value + ' ppt • บ่อ ' + i.rai + ' ไร่ • ปล่อย ' + fmt(i.v) + ' ตัว • ระดับน้ำ ' + level.toFixed(1) + ' ม.');
    log('บ่อเลี้ยงยังไม่มีน้ำ — ขั้นต่อไป: เตรียมบ่อ → เตรียมน้ำ → ปล่อยกุ้ง จึงเข้าสู่โหมดเลี้ยง (ยังไม่เปิดใช้ในต้นแบบ)');
    log('บ่อพัก 7 ไร่ มีน้ำเริ่มต้น ' + resv.toFixed(1) + ' ม. (สุ่มให้ ต่ำสุด 1 ม. สูงสุด 3 ม.)');
    showAerTip();
  });
  // ป๊อปอัปแจ้ง (ไม่บังคับ): เริ่มเกมใหม่แล้วยังไม่มีเครื่องตีน้ำในบ่อ — แนะนำให้ลง แต่จะลงหรือไม่ก็ได้ ผู้เล่นตัดสินใจเอง
  function showAerTip() {
    ensureEquip(); const c = state.cfg; if (!c || (c.equip || []).some((q) => q.type === 'aerator')) return;
    /* ซ่อนป๊อปอัป "ยังไม่มีเครื่องตีน้ำในบ่อ" (เจ้าของสั่ง 2026-12-11) — คำแนะนำไปอยู่ในโหมดกรอบกระพริบแล้ว */
  }
  $('aerTipOpen').addEventListener('click', () => { $('aerTipBox').hidden = true; renderCatalog(); $('catalogBox').hidden = false; });
  $('aerTipClose').addEventListener('click', () => { $('aerTipBox').hidden = true; });
  $('aerTipBox').addEventListener('click', (e) => { if (e.target === $('aerTipBox')) $('aerTipBox').hidden = true; });

  // ----- กราฟแท่ง "ระดับน้ำ" + "ความจุ" ใต้บ่อพัก/บ่อเลี้ยง (ความจุ = ปริมาตรน้ำ เทียบตอนเต็ม 3 ม. ของพื้นที่บ่อ) -----
  function setBar(id, val, max, txt) { $(id + 'Bar').setAttribute('width', String(Math.max(0, Math.min(1, max ? val / max : 0)) * 120)); $(id + 'Txt').textContent = txt; }
  function updateBars() {
    const c = state.cfg;
    if (!c) { ['resLv', 'resCap', 'culLv', 'culCap'].forEach((id) => setBar(id, 0, 1, id.indexOf('Lv') > 0 ? 'ระดับน้ำ –' : 'ความจุ –')); return; }
    const one = (pfx, area, lv) => {
      setBar(pfx + 'Lv', lv, 3, 'ระดับน้ำ ' + lv.toFixed(pfx === 'cul' ? 3 : 1) + ' / 3.0 ม.');
      setBar(pfx + 'Cap', area * lv, area * 3, 'ความจุ ' + fmt(Math.round(area * lv)) + ' / ' + fmt(area * 3) + ' ลบ.ม.');
    };
    one('res', c.reservoir.rai * 1600, c.reservoir.level);
    one('cul', c.rai * 1600, state.water || 0);
    const t = $('culTick'); t.setAttribute('x1', String(455 + 120 * c.level / 3)); t.setAttribute('x2', String(455 + 120 * c.level / 3)); t.setAttribute('visibility', 'visible');
  }
  updateBars();

  // ===== เวลาเกม + สูบน้ำ (เรียลไทม์: ระดับน้ำขึ้นตามอัตราสูบจริงของอุปกรณ์) =====
  // ราคาวัสดุ ปูน/สารเคมี/ปุ๋ย/กากน้ำตาล (฿/กก.) จากหลังบ้าน (หน้าแอดมิน "ราคาปูน / สารเคมี / ปุ๋ย") → คิดเป็นต้นทุนตอนผู้เล่นใส่วัสดุ (เจ้าของเลือกแบบ A 2026-12-11) ; รายการที่ไม่มีราคา = ไม่คิดเงิน
  /* ===== เพิ่มบ่อเลี้ยง ขั้นที่ 1 : เลือกขนาด → วางบนแผนที่ (เจ้าของสั่ง 2027-01-02 ; เปิดให้เฉพาะคนที่หลังบ้านติ๊ก + แอดมิน) ===== */
  const WK_ENABLED = false;   /* เจ้าของสั่งปิดโหมดผู้จัดการฟาร์ม 2027-01-02 (ซับซ้อน ผู้เล่นต้องสั่งงานเองเหมือนเดิม) ; เปิดใหม่ = true */
  let POND2_OK = false, WK_OK = false;   /* WK_OK = โหมดผู้จัดการฟาร์ม (มีคนงาน) ติ๊กแยกที่หลังบ้าน */
  { let asked = 0; const t = setInterval(async () => { const btn = document.querySelector('[data-act="addpond"]'); if (!btn) return; const show = POND2_OK && !!state.started && !window.__spectate; btn.style.display = show ? '' : 'none';
      if (POND2_OK || asked > 20 || !window.__simPlayer) return; asked++; try { const j = await (await fetch('/api/game/farm-perm', { credentials: 'same-origin', cache: 'no-store' })).json(); POND2_OK = !!j.morePonds; WK_OK = WK_ENABLED && !!j.farmManager; if (!WK_OK && state.cfg) (state.cfg.equip || []).forEach((e) => { delete e.pend; }); if (!POND2_OK) asked = 99; } catch (e) { /* ลองใหม่รอบหน้า */ } }, 2000); }
  function openAddPond() {
    if (!state.cfg || window.__spectate) return;
    const ov = document.createElement('div'); ov.className = 'modal'; ov.style.zIndex = '60'; const card = document.createElement('div'); card.className = 'card'; card.style.maxWidth = '360px';
    const title = document.createElement('div'); title.className = 'card-t'; title.textContent = '➕ เพิ่มบ่อเลี้ยง (ทดลอง)'; const note = document.createElement('div'); note.className = 'muted'; note.style.margin = '6px 0 10px';
    if (curPond() === 1) { toast('สลับไปบ่อเลี้ยง 1 ก่อน แล้วค่อยแก้บ่อ 2 ครับ'); return; }
    const rec2 = () => state.cfg.pondStore && state.cfg.pondStore.recs[1], stocked2 = () => { const r = rec2(); return !!(r && (r.stocked || r.pop)); };
    const old = state.cfg.pond2; note.textContent = old ? 'มีบ่อที่ 2 (' + (old.pe ? 'PE' : 'ดิน') + ' ' + old.rai + ' ไร่ • ระดับน้ำ ' + Number(old.level || state.cfg.level).toFixed(1) + ' ม.) แล้ว • เลือกชนิด/ระดับน้ำแล้วแตะขนาดเพื่อเปลี่ยน' : 'เลือกชนิด ระดับน้ำ และขนาดบ่อ ระบบจะสร้างต่อจากบ่อ 1 ให้เอง';
    card.append(title, note);
    const btn = (text, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.style.cssText = 'margin:4px;min-width:90px'; b.textContent = text; b.addEventListener('click', () => { ov.remove(); if (fn) fn(); }); card.appendChild(b); };
    const place = (rai) => {
      if (old && old.rai !== rai && stocked2()) { toast('บ่อ 2 มีกุ้งอยู่ เปลี่ยนขนาดไม่ได้ครับ'); return; }
      const at = old && old.rai === rai ? old : window.__p3PondAuto && window.__p3PondAuto(rai); if (!at) { toast('เปิดภาพ 3 มิติบ่อก่อน แล้วลองอีกครั้ง'); return; }
      state.cfg.pond2 = { rai, pe, level: lv, x: at.x, z: at.z, water: (old && old.water) || 0, cost: (old && old.cost) || { fuelL: 0, kwh: 0 } }; if (rec2()) { const r = rec2(), p = state.cfg.pond2; Object.assign(r.cfg, { rai, level: lv, system: pe ? 'pe' : 'earth' }); p.water = r.water; delete p.cost; } if (window.__pond3dCfg) window.__pond3dCfg.pond2 = state.cfg.pond2; saveGame(true); const kind = pe ? 'บ่อ PE' : 'บ่อดิน'; const dt = kind + ' ' + rai + ' ไร่ ระดับน้ำ ' + lv.toFixed(1) + ' ม.'; log('➕ สร้างบ่อเลี้ยงที่ 2 ' + dt); toast('สร้างบ่อที่ 2 ' + dt + ' แล้ว'); setTimeout(() => window.__p3PondLook && window.__p3PondLook(at), 700);
    };
    let pe = old ? !!old.pe : false;
    let lv = Number((old && old.level) || state.cfg.level) || 1.2;   /* ระดับน้ำเป้าหมายของบ่อ 2 */
    { const row = document.createElement('div'); row.style.cssText = 'margin:0 0 8px'; const kinds = [[false, '🟤 บ่อดิน'], [true, '⬛ บ่อ PE']].map(([v, text]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.style.cssText = 'margin:4px;min-width:110px'; b.addEventListener('click', () => { pe = v; mark(); }); row.appendChild(b); return [v, b]; }); const mark = () => kinds.forEach(([v, b]) => { b.className = v === pe ? 'btn small' : 'btn ghost small'; }); mark(); const h1 = document.createElement('div'); h1.textContent = '① ชนิดบ่อ'; const h3 = document.createElement('div'); h3.textContent = '② ระดับน้ำที่ใช้เลี้ยง (เมตร)'; const lr = document.createElement('div'); lr.style.cssText = 'display:flex;gap:10px;align-items:center;margin:6px 4px 10px'; const rg = document.createElement('input'); rg.type = 'range'; rg.id = 'p2Level'; rg.min = '0.8'; rg.max = '3'; rg.step = '0.1'; rg.value = String(lv); rg.style.flex = '1'; const out = document.createElement('b'); const show = () => { out.textContent = lv.toFixed(1) + ' ม.'; }; show(); rg.addEventListener('input', () => { lv = Number(rg.value); show(); }); lr.append(rg, out); const h2 = document.createElement('div'); h2.textContent = '③ ขนาดบ่อ (แตะเพื่อสร้าง)'; card.append(h1, row, h3, lr, h2); }
    const sizes = () => [1, 1.5, 2, 2.5, 3, 4, 5].forEach((rai) => btn(rai + ' ไร่', 'btn small', () => place(rai)));
    if (old) { sizes(); btn('ลบบ่อที่ 2', 'btn ghost small', () => { if (stocked2()) { toast('บ่อ 2 มีกุ้งอยู่ ลบไม่ได้ครับ'); return; } delete state.cfg.pondStore; delete pondMem[1]; state.costScope = 'p1'; delete state.cfg.pond2; if (state.pumps) state.pumps.pond2 = null; if (window.__pond3dCfg) window.__pond3dCfg.pond2 = null; saveGame(true); toast('ลบบ่อที่ 2 แล้ว'); }); }
    else sizes();
    btn('ปิด', 'btn ghost small'); ov.appendChild(card); ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); }); ($('stage') || document.body).appendChild(ov);
  }

  /* ราคากลางกุ้งจากหลังบ้านเมนู 14 : คิดเฉลี่ยระหว่างไซส์ ; ปลายตารางใช้ค่าปลาย ; ไม่มีตาราง = 0 (กรอกเอง) */
  let SPRICE = [], SPUP = 0; try { fetch('/api/sim/shrimp-price', { cache: 'no-store' }).then((r) => r.json()).then((j) => { SPUP = Number(j && j.up) || 0; SPRICE = Object.entries((j && j.prices) || {}).map(([c, v]) => [Number(c), Number(v)]).sort((a, b) => a[0] - b[0]); }).catch(() => {}); } catch (e) { /* ข้าม */ }
  function centralPrice(count) { if (!SPRICE.length || !(count > 0)) return 0; if (count <= SPRICE[0][0]) return Math.round(SPRICE[0][1] * (1 + SPUP * (SPRICE[0][0] - count) / 100)); for (let i = 1; i < SPRICE.length; i++) if (count <= SPRICE[i][0]) { const a = SPRICE[i - 1], b = SPRICE[i]; return Math.round(a[1] + (b[1] - a[1]) * (count - a[0]) / (b[0] - a[0])); } return SPRICE[SPRICE.length - 1][1]; }
  let ITEMP = {}; try { fetch('/api/sim/items', { cache: 'no-store' }).then((r) => r.json()).then((j) => { ITEMP = (j && j.prices) || {}; }).catch(() => {}); } catch (e) { /* ข้าม */ }   // ราคาไอเท็มไล่นก (บาท/ชิ้น) จากหลังบ้านเมนู 9 — 0/ไม่มี = ฟรี
  function itemUse(key, label, unit) {   // ใช้ไอเท็ม 1 ชิ้น: นับจำนวนที่ใช้ (เก็บข้อมูลไว้ตั้งราคา) + หักต้นทุนเข้า "ค่าอื่น ๆ" ถ้าราคา > 0 ; ผู้ชมฟาร์มคนอื่นไม่หัก
    if (window.__spectate || !state.cost) return; state.cost[key] = (state.cost[key] || 0) + 1; const p = Number(ITEMP[key]) || 0;
    if (p > 0) { state.cost.otherBaht = (state.cost.otherBaht || 0) + p; state.cost.farmBaht = (state.cost.farmBaht || 0) + p; log('💰 ค่า' + label + ' 1 ' + unit + ' = ' + p.toLocaleString('en') + ' บาท'); }
  }
  let SUPPLY = {}; try { fetch('/api/sim/supplies', { cache: 'no-store' }).then((r) => r.json()).then((j) => { SUPPLY = (j && j.prices) || {}; }).catch(() => {}); } catch (e) { /* ข้าม */ }
  function matCost(key, kg, bucket) { const p = Number(SUPPLY[key]); if (!(p > 0) || !(kg > 0) || !state.cost) return 0; const b = Math.round(p * kg * 100) / 100; state.cost[bucket] = (state.cost[bucket] || 0) + b; return b; }
  const PRICE = { diesel: 40, kwh: 4.0 };   // ฿/ลิตร ดีเซล • ฿/หน่วย ไฟฟ้า (ค่าประมาณ ปรับได้)
  const PUMPS = {                            // q = ลบ.ม./ชม. (ค่าประมาณที่ระยะส่งต่ำของฟาร์ม) • lph = ลิตรดีเซล/ชม. • kw = กำลังไฟที่ใช้จริง
    engine: [
      { label: 'ท่อ 8 นิ้ว', hp: 20, q: 340, lph: 3.0 },
      { label: 'ท่อ 10 นิ้ว', hp: 30, q: 550, lph: 4.5 },
      { label: 'ท่อ 12 นิ้ว', hp: 40, q: 790, lph: 6.0 },
    ],
    electric: [
      { label: 'ท่อ 3 นิ้ว • มอเตอร์ 3 HP', hp: 3, q: 50, kw: 2.6 },
      { label: 'ท่อ 6 นิ้ว • มอเตอร์ 5 HP', hp: 5, q: 190, kw: 4.3 },
      { label: 'ท่อ 8 นิ้ว • มอเตอร์ 10 HP', hp: 10, q: 380, kw: 8.5 },
    ],
  };
  const PNAME = { reservoir: '② บ่อพัก', culture: '③ บ่อเลี้ยง', pond2: 'บ่อเลี้ยงที่ 2', resout: 'ระบายบ่อพักลงคลอง' };   // resout = โรงสูบมุมซ้ายบนของบ่อพัก สูบบ่อพักทิ้งลงคลอง (เจ้าของสั่ง 2026-12-15)
  const RES_DRAIN_TO = 0.05;   // ระบายบ่อพักลงถึงระดับนี้ (ม.) = ทิ้งเกือบทั้งหมด
  const SRC_MIN = 0.8;                       // ระดับน้ำต่ำสุดที่ยังสูบจากบ่อพักได้ (ม.) — เจ้าของสั่ง 80 ซม. (2026-12-10) กันลืมปิดเครื่องแล้วบ่อแห้ง
  Object.assign(state, { pumps: { reservoir: null, culture: null }, simSec: 0, cost: { fuelL: 0, kwh: 0 }, pumpSel: { mode: 'engine', idx: 0 }, pumpPond: null });
  const aRes = () => state.cfg.reservoir.rai * 1600;
  const pondArea = (k) => (k === 'reservoir' || k === 'resout' ? aRes() : (k === 'pond2' ? state.cfg.pond2.rai : state.cfg.rai) * 1600);
  const pondLevel = (k) => (k === 'reservoir' || k === 'resout' ? state.cfg.reservoir.level : k === 'pond2' ? state.cfg.pond2.water || 0 : state.water);
  const setLevel = (k, v) => { if (k === 'reservoir' || k === 'resout') state.cfg.reservoir.level = v; else if (k === 'pond2') state.cfg.pond2.water = v; else state.water = v; };
  const fillsPond = (k) => k === 'culture' || k === 'pond2';   /* สูบจากบ่อพักเข้าบ่อเลี้ยง */
  const pondTarget = (k) => (k === 'resout' ? RES_DRAIN_TO : k === 'reservoir' ? 3.0 : k === 'pond2' ? state.cfg.pond2.level || state.cfg.level : state.cfg.level);
  const eqOf = (m, i) => PUMPS[m][i];
  const hourCost = (eq) => (eq.lph ? eq.lph * PRICE.diesel : eq.kw * PRICE.kwh);
  const fmtDur = (h) => { const m = Math.round(h * 60); return m >= 60 ? Math.floor(m / 60) + ' ชม. ' + (m % 60) + ' นาที' : m + ' นาที'; };
  const baht = (n) => '฿' + fmt(Math.round(n));
  function clockText() {
    const t = 6 * 3600 + state.simSec, d = Math.floor(t / 86400), s = t % 86400;
    return { hhmm: String(Math.floor(s / 3600)).padStart(2, '0') + ':' + String(Math.floor((s % 3600) / 60)).padStart(2, '0'), day: d };
  }
  function truckBusy() { const c = state.cfg; return !!(c && Array.isArray(c.trucks) && c.trucks.some((t) => t.st !== 'gone' && !t.rel)); }   // ห้ามเร่งเวลาเฉพาะช่วงรถขนส่งยังไม่ปล่อย/ยังไม่จ่ายค่ารถ — จ่ายค่ารถคันนั้นแล้ว (rel) ถือว่าจบ เร่งเวลาได้ตามปกติเมื่อครบทุกคัน (เจ้าของสั่ง 2026-12-14)
  const spdText = (n) => (n ? 'เดินเวลา ×' + n + (n === 1 ? ' (เรียลไทม์)' : '') : 'หยุดเวลา');
  /* น้ำล้ม (เจ้าของสั่ง 2026-12-28): เตือนเมื่อแพลงก์ตอนวัยพร้อมตายมาก และเมื่อเริ่มตายเป็นระลอก (ฟองเขียว/น้ำตาล) วันละครั้งต่อเรื่อง */
  function bloomWatch(c) {
    const b = c.bio, fm = b && b.foam; if (!b || !b.age || !fm) return;
    let old = 0, tot = 0; for (const k in b.age) { const w = b.phy[k] || 0; let o = 0; for (let i = 18; i < b.age[k].length; i++) o += b.age[k][i]; old += o * w; tot += w; }
    const day = Math.floor((6 * 3600 + (state.simSec || 0)) / 86400), mark = c.bloomMark || (c.bloomMark = {});
    if (fm.g + fm.b >= 0.08) { if (mark.crash !== day && mark.crash !== day - 1) { log('🫧 น้ำล้ม! แพลงก์ตอนแก่ตายเป็นระลอก เกิดฟอง ' + (fm.g >= fm.b ? 'สีเขียว' : 'สีน้ำตาล') + ' — เฝ้าระวัง DO ตก แอมโมเนียขึ้น'); toast('🫧 น้ำล้ม! เปิดเครื่องตีน้ำ ถ่ายน้ำบางส่วน ลดอาหาร'); } mark.crash = day; }
    else if (tot > 0 && old / tot >= 0.3 && mark.old !== day && mark.old !== day - 1) { log('⚠️ แพลงก์ตอนวัยพร้อมตาย ' + Math.round(old / tot * 100) + '% — อีกไม่นานน้ำอาจล้ม'); mark.old = day; }
  }
  function setSpeed(n) {
    { const lim = hvSpeedLimit(); if (lim && n > lim) { n = lim; toast('⏰ ถึงเวลานัดแพแล้ว เร่งได้แค่ ×' + lim); } }
    if (n > 60 && state.cfg && state.cfg.flush && state.cfg.flush.st !== 'wait') { n = 60; toast('💦 กำลังฉีดเลน เร่งได้แค่ ×60'); }   // เจ้าของสั่ง 2026-12-21
    if (n > 1 && truckBusy()) { n = 1; toast('🚚 ช่วงรถขนส่งลูกกุ้งอยู่ในฟาร์ม เล่นได้แค่ ×1 ก่อน (ปล่อยกุ้งต้องตีน้ำ เปิดเครื่องตีน้ำไว้ด้วยครับ) — จ่ายค่ารถครบแล้วเร่งเวลาได้ตามปกติ'); }
    state.speed = n; qsa('.sp').forEach((x) => x.classList.toggle('on', Number(x.dataset.sp) === n)); if (n > 0) state.alMsg = null; if (typeof updatePlayBanner === 'function') updatePlayBanner();
    if (state.cfg) refreshSim();
    if (state.started && !window.__spectate) { if (!document.body.classList.contains('in-3d')) toast(spdText(n)); }
  }
  function askPond() {   /* มีมากกว่า 1 บ่อ : ถามก่อนว่าจะเอาน้ำเข้าบ่อไหน */
    const old = document.getElementById('pondAskBox'); if (old) old.remove();
    const o = document.createElement('div'); o.id = 'pondAskBox'; o.className = 'modal'; o.style.cssText = 'position:fixed;inset:0;z-index:70;background:rgba(5,10,24,.55);display:flex;align-items:center;justify-content:center;padding:14px';
    const card = document.createElement('div'); card.className = 'card pick-card'; card.style.maxWidth = '380px';
    const t = document.createElement('div'); t.className = 'card-t'; t.textContent = '🚰 จะเอาน้ำเข้าบ่อไหน'; card.appendChild(t);
    const btn = (text, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.className = cls; b.style.cssText = 'display:block;width:100%;margin:6px 0'; b.addEventListener('click', () => { o.remove(); if (fn) fn(); }); card.appendChild(b); };
    [0, 1].forEach((i) => { const here = i === curPond(), k = here ? 'culture' : 'pond2'; btn('บ่อเลี้ยง ' + (i + 1) + ' • ' + pondArea(k) / 1600 + ' ไร่ • น้ำ ' + pondLevel(k).toFixed(2) + ' / ' + pondTarget(k).toFixed(1) + ' ม.' + (here ? ' • กำลังดูอยู่' : ''), 'btn primary', () => { if (here) openPump('culture', true); else switchPond(i, () => openPump('culture', true)); }); });
    btn('ปิด', 'btn ghost small'); o.appendChild(card); ($('stage') || document.body).appendChild(o);
  }
  function openPump(k, picked) {
    if (!state.started) { toast('กด "เริ่มเกม" ก่อนครับ'); $('setup').hidden = false; return; }
    if (k === 'culture' && !picked && state.cfg && state.cfg.pond2 && !window.__spectate) { $('pumpBox').hidden = true; askPond(); return; }
    if (k === 'culture' && state.cfg && state.cfg.flush) { $('pumpBox').hidden = true; toast('🚫 นัดฉีดเลนไว้แล้ว เอาน้ำเข้าบ่อได้หลังฉีดเสร็จและดูดน้ำแห้ง'); return; }
    if (fillsPond(k) && state.cfg && !state.pumps[k] && !(state.cfg.reservoir.level > SRC_MIN + 0.005)) { $('pumpBox').hidden = true; lowResAlert(); return; }
    state.pumpPond = k; $('pumpBox').hidden = false; renderPump();
  }
  function renderPump() {
    const k = state.pumpPond; if (!k) return;
    const run = state.pumps[k], lv = pondLevel(k), tg = pondTarget(k), ar = pondArea(k);
    $('pumpTitle').textContent = k === 'resout' ? '🚰 ระบายน้ำบ่อพัก → ลงคลอง' : '🚰 สูบน้ำเข้า ' + PNAME[k];
    $('pumpInfo').textContent = (k === 'resout' ? 'สูบน้ำจาก ② บ่อพักทิ้งลงคลอง (ใช้ล้างน้ำเสียก่อนรับน้ำคลองใหม่) ถึงระดับ ' + RES_DRAIN_TO + ' ม.' : k === 'reservoir' ? 'สูบจาก ① คลอง' : 'สูบจาก ② บ่อพัก (น้ำในบ่อพักจะลดลงตามที่สูบ)') + ' • ระดับน้ำตอนนี้ ' + lv.toFixed(2) + ' ม. → เป้าหมาย ' + tg.toFixed(1) + ' ม. • พื้นที่ ' + fmt(ar) + ' ตร.ม.';
    $('pumpModes').hidden = !!run; $('pumpList').hidden = !!run;
    qsa('[data-pm]').forEach((b) => b.classList.toggle('on', b.dataset.pm === state.pumpSel.mode));
    const go = $('pumpGo');
    if (run) { updatePumpStatus(); go.textContent = '⏹ หยุดสูบ'; go.disabled = false; return; }
    const lowRes = fillsPond(k) && !(state.cfg.reservoir.level > SRC_MIN + 0.005);
    if (lowRes) $('pumpInfo').textContent = '⚠️ น้ำบ่อพักเหลือ ' + state.cfg.reservoir.level.toFixed(2) + ' ม. ต้องสูงกว่า ' + SRC_MIN + ' ม. จึงสูบเข้าบ่อเลี้ยงได้ — กดปุ่มด้านล่างเพื่อสูบจากคลองเข้าบ่อพักก่อน';
    setTimeout(() => { if (state.pumpPond === k && !state.pumps[k]) go.textContent = lowRes ? '🚰 สูบเข้าบ่อพักก่อน' : '▶ เริ่มสูบ'; if (lowRes) go.disabled = false; }, 0);
    const list = $('pumpList'); list.textContent = '';
    PUMPS[state.pumpSel.mode].forEach((eq, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'pick-opt' + (i === state.pumpSel.idx ? ' on' : '');
      b.textContent = eq.label + (eq.lph ? ' • เครื่องยนต์ดีเซล ~' + eq.hp + ' แรงม้า' : '');
      const sm = document.createElement('small');
      sm.textContent = 'สูบได้ ~' + eq.q + ' ลบ.ม./ชม. • ' + (eq.lph ? 'น้ำมัน ' + eq.lph + ' ลิตร/ชม.' : 'ไฟ ' + eq.kw + ' kW') + ' ≈ ' + baht(hourCost(eq)) + '/ชม. • ≈ ฿' + (hourCost(eq) / eq.q).toFixed(2) + '/ลบ.ม.';
      b.appendChild(sm); b.addEventListener('click', () => { state.pumpSel.idx = i; renderPump(); }); list.appendChild(b);
    });
    const eq = eqOf(state.pumpSel.mode, state.pumpSel.idx), need = Math.max(0, (tg - lv) * ar);
    let est = need <= 0 ? 'ระดับน้ำถึงเป้าหมายแล้ว ไม่ต้องสูบเพิ่ม' : 'ต้องเติม ' + fmt(Math.round(need)) + ' ลบ.ม. → ใช้เวลาประมาณ ' + fmtDur(need / eq.q) + ' (เวลาเกมแบบเรียลไทม์) • ต้นทุนประมาณ ' + baht(need / eq.q * hourCost(eq));
    let can = need > 0;
    if (fillsPond(k)) { const avail = Math.max(0, (state.cfg.reservoir.level - SRC_MIN) * aRes()); if (avail < need) { est += ' • ⚠️ น้ำในบ่อพักมีให้ใช้ ~' + fmt(Math.round(avail)) + ' ลบ.ม. ไม่พอ ต้องสูบเข้าบ่อพักเพิ่มก่อน'; } if (avail <= 0) can = false; }
    if (k === 'resout') { const nd = Math.max(0, (lv - tg) * ar); est = nd <= 0 ? 'บ่อพักแห้งแล้ว ไม่ต้องระบายเพิ่ม' : 'ต้องระบาย ' + fmt(Math.round(nd)) + ' ลบ.ม. → ใช้เวลาประมาณ ' + fmtDur(nd / eq.q) + ' (เวลาในเกม) • ค่าใช้จ่ายประมาณ ' + baht(nd / eq.q * hourCost(eq)); can = nd > 0; }
    $('pumpEst').textContent = est; go.textContent = '▶ เริ่มสูบ'; go.disabled = !can;
  }
  function updatePumpStatus() {
    const k = state.pumpPond, p = k && state.pumps[k]; if (!p) return;
    const eq = eqOf(p.mode, p.idx);
    $('pumpEst').textContent = 'กำลังสูบด้วย ' + eq.label + ' • ระดับน้ำ ' + pondLevel(k).toFixed(2) + ' → ' + pondTarget(k).toFixed(1) + ' ม. • สูบแล้ว ' + fmt(Math.round(p.vol)) + ' ลบ.ม. • ใช้เวลา ' + fmtDur(p.sec / 3600) + ' • ค่าใช้จ่ายรอบนี้ ' + baht(p.sec / 3600 * hourCost(eq));
  }
  function startPump(k) {
    const sel = state.pumpSel, eq = eqOf(sel.mode, sel.idx);
    if (state.pumps[k]) return;
    if (k === 'culture' && state.cfg && state.cfg.flush) { $('pumpBox').hidden = true; toast('🚫 นัดฉีดเลนไว้แล้ว เอาน้ำเข้าบ่อได้หลังฉีดเสร็จและดูดน้ำแห้ง'); return; }
    if (fillsPond(k) && state.cfg && !(state.cfg.reservoir.level > SRC_MIN + 0.005)) { toast('⚠️ น้ำบ่อพักไม่พอ (ต้องสูงกว่า ' + SRC_MIN + ' ม.) — สูบจากคลองเข้าบ่อพักก่อนครับ'); return; }
    state.pumps[k] = { mode: sel.mode, idx: sel.idx, vol: 0, sec: 0 };
    if (!state.speed) setSpeed(1);
    log('[' + clockText().hhmm + '] เริ่มสูบเข้า ' + PNAME[k] + ' ด้วย ' + eq.label + (eq.lph ? ' (เครื่องยนต์)' : ' (ไฟฟ้า)') + ' • เป้าหมาย ' + pondTarget(k).toFixed(1) + ' ม.');
    $('pumpBox').hidden = true; refreshSim();   // กดเริ่มสูบแล้วปิดหน้าต่าง ไม่ขึ้นหน้าต่างที่สอง — ผู้เล่นจัดการหยุดเอง (เจ้าของสั่ง 2026-12-10)
  }
  function lowResAlert() {
    if (window.__spectate || document.getElementById('lowResBox')) return;
    const o = document.createElement('div'); o.id = 'lowResBox'; o.style.cssText = 'position:fixed;inset:0;z-index:70;background:rgba(5,10,24,.55);display:flex;align-items:center;justify-content:center;padding:14px';
    const card = document.createElement('div'); card.className = 'card pick-card'; card.style.maxWidth = '380px';
    const t = document.createElement('div'); t.className = 'card-t'; t.textContent = '⚠️ น้ำบ่อพักต่ำ'; card.appendChild(t);
    const m = document.createElement('div'); m.textContent = 'น้ำบ่อพักเหลือ ' + state.cfg.reservoir.level.toFixed(2) + ' ม. สูบเข้าบ่อเลี้ยงไม่ได้ (ต้องสูงกว่า ' + SRC_MIN + ' ม.) กรุณาสูบน้ำจากคลองเข้าบ่อพักก่อนครับ'; card.appendChild(m);
    const btn = (label, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = label; b.style.cssText = 'width:100%;margin-top:8px'; b.addEventListener('click', () => { o.remove(); if (fn) fn(); }); card.appendChild(b); };
    if (!state.pumps.reservoir) btn('🚰 สูบน้ำเข้าบ่อพัก', 'btn primary', () => openPump('reservoir'));
    btn('ปิด', 'btn');
    o.appendChild(card); ($('stage') || document.body).appendChild(o);
  }
  function stopPump(k, why) {
    const p = state.pumps[k]; if (!p) return; const eq = eqOf(p.mode, p.idx);
    state.pumps[k] = null;
    log('[' + clockText().hhmm + '] หยุดสูบ ' + PNAME[k] + (why ? ': ' + why : '') + ' • สูบแล้ว ' + fmt(Math.round(p.vol)) + ' ลบ.ม. ใช้เวลา ' + fmtDur(p.sec / 3600) + ' ค่าใช้จ่าย ' + baht(p.sec / 3600 * hourCost(eq)));
    if (state.pumpPond === k && !$('pumpBox').hidden) renderPump(); refreshSim();
  }
  function pumpTick(dt) {
    ['reservoir', 'culture', 'pond2', 'resout'].forEach((k) => {
      const p = state.pumps[k]; if (!p) return;
      if (k === 'pond2' && !(state.cfg && state.cfg.pond2)) { state.pumps[k] = null; return; }
      if (k === 'resout') {   // ระบายบ่อพักลงคลอง: ลดระดับบ่อพักจนถึงเป้าหมาย ไม่ผสมน้ำเข้าคลอง; ต้นทุนเป็นของบ่อพัก
        const eq = eqOf(p.mode, p.idx), qs = eq.q / 3600, ar = aRes(); let vol = qs * dt, why = ''; const room = Math.max(0, (state.cfg.reservoir.level - RES_DRAIN_TO) * ar);
        if (vol >= room) { vol = room; why = 'บ่อพักแห้งแล้ว (ถึงระดับเป้าหมาย)'; }
        state.cfg.reservoir.level -= vol / ar; const sec = vol / qs, R = state.cost.res || (state.cost.res = { kwh: 0, fuelL: 0, matBaht: 0, micBaht: 0 });
        if (eq.lph) { state.cost.fuelL += eq.lph * sec / 3600; R.fuelL += eq.lph * sec / 3600; } else { state.cost.kwh += eq.kw * sec / 3600; R.kwh += eq.kw * sec / 3600; }
        p.vol += vol; p.sec += sec; if (why) stopPump(k, why); return;
      }
      const eq = eqOf(p.mode, p.idx), qs = eq.q / 3600, ar = pondArea(k); let vol = qs * dt, why = '';
      const room = Math.max(0, ((p.to != null ? p.to : pondTarget(k)) - pondLevel(k)) * ar);   /* p.to = เป้าที่คนงานถูกสั่ง */
      if (vol >= room) { vol = room; why = 'ถึงระดับเป้าหมายแล้ว'; }
      if (fillsPond(k)) { const avail = Math.max(0, (state.cfg.reservoir.level - SRC_MIN) * aRes()); if (vol >= avail) { vol = avail; why = 'น้ำในบ่อพักเหลือน้อย (ต่ำกว่า ' + SRC_MIN + ' ม.) สูบต่อไม่ได้'; } }
      setLevel(k, pondLevel(k) + vol / ar); if (fillsPond(k)) state.cfg.reservoir.level -= vol / aRes(); if (k !== 'pond2') bioFlow(k === 'culture' ? 'reservoir' : 'canal', k, vol, k === 'culture' && window.__p3PortToward ? window.__p3PortToward('reservoir') : null);
      const sec = vol / qs, LG = k === 'pond2' ? state.cfg.pond2.cost || (state.cfg.pond2.cost = { fuelL: 0, kwh: 0 }) : state.cost; if (eq.lph) LG.fuelL += eq.lph * sec / 3600; else LG.kwh += eq.kw * sec / 3600;   /* ต้นทุนแยกสมุดรายบ่อ */
      if (k === 'reservoir') { const C = state.cost.can || (state.cost.can = { kwh: 0, fuelL: 0 }); if (eq.lph) C.fuelL += eq.lph * sec / 3600; else C.kwh += eq.kw * sec / 3600; }   // สูบจากคลอง = ต้นทุนคลอง
      p.vol += vol; p.sec += sec; if (why) { stopPump(k, why); if (fillsPond(k) && why.indexOf('น้ำในบ่อพัก') === 0) lowResAlert(); }
    });
  }
  // ===== อุปกรณ์ในฟาร์ม (เก็บใน state.cfg.equip → บันทึกเกมอัตโนมัติ) =====
  const assetSrc = (n) => (window.ASSET_BASE || '') + '/sim-assets/' + n;   // ภาพจาก Cloudflare (ถ้าพร้อม) ไม่งั้นจาก Render
  const assetImg = (el, n) => { el.onerror = () => { if (window.ASSET_BASE && el.src.indexOf(window.ASSET_BASE) === 0) { el.onerror = null; el.src = '/sim-assets/' + n; } }; el.src = assetSrc(n); };
  const EQ_KINDS = {
    aerator: { name: 'เครื่องตีน้ำใบพัด', img: 'eq-aerator.png', kw: 2.2, water: true, max: 10, dir: true, note: 'ตีผิวน้ำเติมออกซิเจน • กินไฟ ~2.2 kW (3 แรงม้า) ที่ 100 รอบ/นาที (เริ่มต้น 60 รอบ) — เลือกรอบได้ 60–120 (รอบสูง = ไฟ/ออกซิเจน/แรงดันน้ำมากขึ้น) คิดเข้าต้นทุนค่าไฟตอนเปิด' },
    subpump: { name: 'ปั๊มแช่สูบน้ำออก', img: 'eq-pump-drain.png', kw: 1.1, q: 60, water: true, max: 4, pump: true, fixedSrc: 'culture', note: 'ต้องจมอยู่ในน้ำถึงจะทำงาน • สูบน้ำจากบ่อเลี้ยงออก ~60 ลบ.ม./ชม. • กินไฟ 1.1 kW' },
    pump_e: { name: 'ปั๊มน้ำมอเตอร์ไฟฟ้า', img: 'eq-pump-electric.png', kw: 2.6, q: 50, max: 4, pump: true, ground: true, note: 'วางบนคันบ่อ/ริมคลอง ต้องต่อท่อดูด (ไม่เกิน 12 ม.จากแหล่งน้ำ) และท่อส่งให้ครบ • ~50 ลบ.ม./ชม. • 2.6 kW' },
    pump_rc: { name: 'ปั๊มระบายบ่อพักลงคลอง', img: 'eq-pump-electric.png', kw: 2.6, q: 50, max: 2, pump: true, ground: true, fixedSrc: 'reservoir', fixedDst: 'canal', note: 'วางบนคันบ่อพัก มุมที่ติดคลอง สูบน้ำบ่อพักทิ้งลงคลอง ใช้ไฟฟ้า • ใช้ล้างน้ำบ่อพักที่เสียก่อนรับน้ำคลองใหม่' },
    pump_d: { name: 'เครื่องสูบน้ำเครื่องยนต์ดีเซล', img: 'eq-pump-engine.png', lph: 20, q: 340, max: 3, pump: true, ground: true, note: 'วางบนคันบ่อ/ริมคลอง ต้องต่อท่อดูด (ไม่เกิน 12 ม.จากแหล่งน้ำ) และท่อส่งให้ครบ • ~340 ลบ.ม./ชม. • น้ำมัน ~20 ล./ชม.' }
  };
  Object.assign(EQ_KINDS, {
    blower: { name: 'รูทส์โบลเวอร์ (เครื่องเป่าลม)', img: 'eq-blower.png', kw: 7.5, ground: true, max: 3, air: true, note: 'วางริมบ่อ (ไม่เกิน 15 ม.จากน้ำ) ท่อลมต่อลงก้นบ่อ ฟองอากาศออกตามท่อกระจายอากาศ • เติมออกซิเจนได้มากกว่าใบพัด • 7.5 kW' },
    feeder: { name: 'เครื่องให้อาหารอัตโนมัติ', img: 'eq-autofeeder.png', kw: 0.1, water: true, max: 6, feeder: true, tank: 75, rate: 4, note: 'วางในน้ำ หว่านอาหารเป็นวงกลมรอบตัวเครื่อง (ตั้งรัศมีที่เครื่อง) ถังจุ 75 กก. อาหารหมดถังจะหยุดเอง' },
    sludgepump: { name: 'ปั๊มดูดเลน', img: 'eq-pump-sludge.png', kw: 2.2, q: 25, water: true, max: 2, pump: true, fixedSrc: 'culture', sludge: true, note: 'ต้องจมอยู่ในน้ำ ดูดเลนก้นบ่อทิ้งไปบ่อน้ำทิ้ง (น้ำลดลงตามที่ดูดออก ~25 ลบ.ม./ชม.) • มอเตอร์ 3 แรงม้า • ท่อ 3 นิ้ว • ทุ่นลอยน้ำ • 2.2 kW' },
    tray: { name: 'ถาดเช็คอาหาร (ยอ)', img: 'eq-feedtray.png', water: true, max: 8, passive: true, note: 'วางไว้ก้นบ่อ (ปากยอกว้าง 0.9 ม.) ยกยอดูจำนวนเม็ดอาหารที่ตกลงมาในยอ — ตอนนี้ยังไม่มีกุ้ง เม็ดที่ตกลงยอจะค้างอยู่ จนกว่าจะเทอาหารทิ้ง' }
  });
  EQ_KINDS.ntu = { name: 'เครื่องวัดความขุ่น (NTU)', img: 'item-ntu.png', water: true, max: 3, passive: true, note: '' };   /* เจ้าของสั่ง 2026-12-23: 1 บ่อวางได้ 3 เครื่อง • แตะที่ธง NTU ดูค่าตรงจุดนั้น • ช่องค่าน้ำแสดงค่าเฉลี่ยของทุกเครื่อง */
  function ntuAt(x, z) {   /* ค่าประมาณ ณ จุดวาง: ความขุ่นรวมของบ่อ (15 ÷ Secchi ม.) ปรับตามกระแสน้ำตรงจุด (เจ้าของสั่ง 2026-12-23: จุดอับ/จุดรวมตะกอน สารแขวนลอยค้างและค่อยๆ ตก = ค่าสูง ; จุดน้ำไหล = ตรวจได้น้อยกว่า) + ฝุ่นปูนที่ยังลอย */
    const c = state.cfg; if (!c || !c.wq || !c.bio || !window.Bio || !(state.water > 0.05)) return null;
    const bk = wqBulk(), vw = Bio.view(c.bio, { T: wTc(c), pH: pondPH(), sal: bk.sal, depth: state.water }); if (!vw) return null;
    const base = 15 / (Math.max(5, vw.secchi) / 100), ci = window.__p3CellInfo ? window.__p3CellInfo(x, z) : null; let f = 1;
    if (ci) { const pe = c.system === 'pe', str = Math.min(1, ci.flowMean / 0.01), r = ci.flowMean > 0.0005 ? Math.min(3, ci.flow / ci.flowMean) : 1; f = 1 - str * (pe ? 0.15 : 0.3) * (r - 1); if (ci.mudRel != null) f += str * (pe ? 0.08 : 0.15) * Math.max(0, Math.min(3, ci.mudRel) - 1); f = Math.max(0.5, f); }
    return Math.max(1, Math.min(300, base * f + (ci && ci.lime ? ci.lime : 0)));
  }
  window.__diag = () => { const n = {}; const l = (state.cfg && state.cfg.equip) || []; l.forEach((e) => { n[e.type] = (n[e.type] || 0) + 1; }); const c = !$('eqCard').hidden && l.find((q) => q.id === eqSel); return { eq: n, card: c ? c.type : null, speed: state.speed, day: Math.floor((state.simSec || 0) / 86400), water: Math.round(state.water * 100) / 100, stocked: !!state.stocked }; };   /* ข้อมูลแนบรายงานหน่วยความจำสูง */
  const ntuList = () => ((state.cfg && state.cfg.equip) || []).filter((e) => e.type === 'ntu' && e.pond !== 'reservoir');
  const ntuNote = (e) => { const v = ntuAt(e.x, e.z); return (v == null ? 'ยังอ่านค่าไม่ได้ — บ่อยังไม่มีน้ำ' : '📟 ค่า ณ จุดนี้: ' + v.toFixed(1) + ' NTU (เวลา ' + clockText().hhmm + ')') + ' • เป็นค่าประมาณจากแบบจำลอง • ย้ายจุดวัดได้ที่แท็บ "ย้าย"'; };
  setInterval(() => { if ($('eqCard').hidden || !eqSel) return; const e = ((state.cfg && state.cfg.equip) || []).find((q) => q.id === eqSel); if (e && e.type === 'ntu') $('eqNote').textContent = ntuNote(e); }, 2000);
  EQ_KINDS.streetlight = { name: 'เสาไฟถนน LED 150W (สูง 6 ม.)', img: 'eq-streetlight.png', kw: 0.15, ground: true, max: 999, light: true, price: 1500, note: 'เสาไฟสูง 6 ม. หลอด LED 150 วัตต์ • โหมด Auto (โฟโตสวิตช์: เปิดเองตอนมืด) / เปิดเอง / ปิด • ค่าไฟคิดตามเวลาที่ไฟติดจริง (ลืมปิดก็คิดตามจริง) • วางที่ไหนก็ได้บนพื้นราบ ย้าย/เก็บเข้าคลังได้' };
  const SLUDGE_R = 0.5;   // รัศมีดูดของปั๊มดูดเลน (ม.) — เจ้าของสั่ง 50 ซม.
  const SRCN = { canal: '① คลอง', reservoir: '② บ่อพัก', culture: '③ บ่อเลี้ยง', waste: 'บ่อน้ำทิ้ง' };
  function ensureEquip() {
    const c = state.cfg; if (c && c.wasteLevel == null) c.wasteLevel = 0.6; if (c && c.sludge == null) c.sludge = 15; if (c && !c.feed) c.feed = { protein: 38, size: '01' }; if (c) { wqInit(c); tankInit(c); ptankInit(c); } if (c && c.feedPond == null) c.feedPond = 0; if (c) { bioInit(c); wxEnsure(); }
    if (c && c.equip) ensureTrayNos(c);
    if (!c || c.equip) return;
    c.equip = [];   /* เจ้าของสั่ง (2026-12-09): เริ่มเกมแล้วบ่อยังไม่มีอุปกรณ์ — ไม่วางเครื่องตีน้ำให้เอง ผู้เล่นตัดสินใจวางเองจากคลังอุปกรณ์ (เกมไม่บังคับ แค่แจ้ง) ; เซฟเก่าที่มี equip อยู่แล้วไม่กระทบ */
  }

  // ===== คลังปูน/แร่ธาตุ + เคมีน้ำ (ชุดข้อมูล + ถังผสมปูน) =====
  // ชุดข้อมูลวัสดุ: M = มวลโมเลกุล (ก./โมล), sol = ความสามารถละลายในน้ำบ่อที่ ~30°C (ก./ล. ของวัสดุ), tau = เวลาละลายเข้าใกล้อิ่มตัว (นาที) เมื่อมีปั๊มกวน,
  // dm = มวลของแข็งที่ละลายต่อโมล (ก.), ca/mg = โมลไอออนต่อโมลวัสดุ, alk = อีควิวาเลนต์ความเป็นด่างต่อโมล, ct = โมลคาร์บอนอนินทรีย์ที่เพิ่ม
  // (ค่าละลาย/เวลา เป็นค่าประมาณจากตารางเคมีทั่วไป — ปูนคาร์บอเนตละลายต่ำและช้ามาก ปูนไฮดรอกไซด์ละลายเร็ว)
  const CHEM = [
    { id: 'cao', name: 'ปูนร้อน (ปูนเผา CaO)', f: 'CaO', M: 56.08, sol: 1.2, tau: 15, dm: 74.09, ca: 1, mg: 0, alk: 2, ct: 0, ph: '~12.4 (สารละลายอิ่มตัว) — ด่างแรงมาก', tip: 'ทำปฏิกิริยากับน้ำเป็น Ca(OH)₂ ปล่อยความร้อน ด่างแรงมาก pH สูง ใช้ปรับดิน/ฆ่าเชื้อ ระวังเกินขนาด' },
    { id: 'caoh2', name: 'ปูนขาว (ปูนไฮเดรต Ca(OH)₂)', f: 'Ca(OH)₂', M: 74.09, sol: 1.6, tau: 20, dm: 74.09, ca: 1, mg: 0, alk: 2, ct: 0, ph: '~12.4 (สารละลายอิ่มตัว) — ด่างแรง', tip: 'ละลายเร็ว เพิ่ม pH และความเป็นด่างเร็ว มีแคลเซียม' },
    // ปูนก่อฉาบ (ซีเมนต์ผสม/masonry cement; เจ้าของสั่งเปลี่ยนจากปอร์ตแลนด์ 2026-12-02 เพราะปอร์ตแลนด์มีสมบัติทางเคมีสูง): ต่อ "100 ก. ปูนก่อฉาบ" — ส่วนผสมทั่วไป ปูนเม็ด(คลิงเกอร์)+ยิปซัม ~50% + หินปูนบด(CaCO₃) ~45% + สารกักฟองอากาศ/ช่วยให้เหนียว <1%; ไฮเดรชันปล่อย Ca(OH)₂ อิสระ ~11% ของมวล (= 0.15 โมล → Ca +0.15, ด่าง +0.30 eq) ครึ่งหนึ่งของปอร์ตแลนด์ล้วน; หินปูนบดแทบไม่ละลายที่ pH บ่อ (ถือเป็นตัวเฉื่อยในตะกอน) • เจลซิลิเกต/หินปูนที่เหลือ ~89% ไม่ละลาย; ละลายอิ่มตัวตาม Ca(OH)₂ 1.6 ก./ล. ÷ 0.111 = ~14.4 ก./ล.; ช้า (τ 10 ชม.) • MgO ~1% → Mg(OH)₂ ไม่ละลาย • อัลคาไล/ซัลเฟต ~1 ก. รวมเกลือ (dm 12.0) • Cr(VI) ละลายได้ ~5 มก./กก. (ครึ่งหนึ่งเพราะมีปูนเม็ดครึ่งเดียว) — ค่าองค์ประกอบทั้งหมดเป็นค่าประมาณทั่วไป ไม่ใช่ตารางผลิตภัณฑ์จริง
    { id: 'cement', name: 'ปูนก่อฉาบ (ซีเมนต์ผสม)', f: 'ปูนเม็ด+หินปูนบด', M: 100, sol: 14.4, tau: 600, dm: 12.0, ca: 0.15, mg: 0, alk: 0.31, ct: 0, bio: { cr: 5e-6 }, ph: '~12–13 — ด่างแรง (ปูนซีเมนต์)', tip: 'ปูนก่อ/ฉาบผนัง: ครึ่งหนึ่งเป็นปูนซีเมนต์ อีกครึ่งเป็นหินปูนบด จึงแรงน้อยกว่าปอร์ตแลนด์ล้วน • ค่อยๆ ไฮเดรตปล่อย Ca(OH)₂ ~11% ของน้ำหนัก (ด่างขึ้น Ca ขึ้น; ในถัง pH ยังสูงได้ถึง ~12 เมื่ออิ่มตัว) ส่วนที่เหลือ ~89% (เจลซิลิเกต หินปูน MgO→Mg(OH)₂) ไม่ละลาย กลายเป็นตะกอนที่พื้น ไม่มีประโยชน์ต่อน้ำ • ช้ากว่าปูนไฮเดรตมาก • ปล่อยลงบ่อมากเกินยังทำ pH พุ่งได้ • มี Cr(VI) ละลายได้ปริมาณน้อย (จำลองแล้ว)' },
    { id: 'caco3', name: 'ปูนมาร์ล/แคลเซียมคาร์บอเนต', f: 'CaCO₃', M: 100.09, sol: 0.06, tau: 360, dm: 100.09, ca: 1, mg: 0, alk: 2, ct: 1, ph: '7.8–8.1 — ไม่ดัน pH ให้สูงเกิน (ค่าจากเจ้าของ)', tip: 'ละลายน้อยและช้า เพิ่มความเป็นด่างอ่อนๆ เสถียร pH ไม่พุ่ง' },
    { id: 'dolo', name: 'โดโลไมท์ CaMg(CO₃)₂', f: 'CaMg(CO₃)₂', M: 184.4, sol: 0.03, tau: 720, dm: 184.4, ca: 1, mg: 1, alk: 4, ct: 2, ph: '~7.8–8.3 — คล้ายปูนมาร์ล ไม่ดัน pH (ค่าประมาณ)', tip: 'ให้ทั้งแคลเซียมและแมกนีเซียม ละลายช้ามาก' },
    { id: 'gyp', name: 'ยิปซัม CaSO₄·2H₂O', f: 'CaSO₄·2H₂O', M: 172.17, sol: 2.1, tau: 30, dm: 172.17, ca: 1, mg: 0, alk: 0, ct: 0, ph: '~7 เป็นกลาง — ไม่ส่งผลต่อ pH', tip: 'เพิ่มแคลเซียมและความกระด้าง โดยไม่เพิ่ม pH/ความเป็นด่าง' },
    { id: 'cacl2', name: 'แคลเซียมคลอไรด์ CaCl₂', f: 'CaCl₂·2H₂O', M: 147.01, sol: 600, tau: 8, dm: 110.98, ca: 1, mg: 0, alk: 0, ct: 0, ph: 'ใกล้เป็นกลาง ~7–8 (ไม่ดันค่า pH)', tip: 'ละลายเร็วมาก คายความร้อน ให้แคลเซียม (+คลอไรด์ ทำให้เค็มขึ้นเล็กน้อย) โดยไม่เพิ่ม pH/ความเป็นด่าง — ใช้เติมแคลเซียมให้กุ้งลอกคราบโดยไม่ดัน pH (เหมาะน้ำความเค็มต่ำ) • อยู่กลุ่มคลอไรด์: มีผลต่อการแตกตัว/ค่าแคลเซียม ไม่กระทบ pH' },
    { id: 'nahco3', name: 'โซเดียมไบคาร์บอเนต (เบกกิ้งโซดา)', f: 'NaHCO₃', M: 84.01, sol: 90, tau: 10, dm: 84.01, ca: 0, mg: 0, alk: 1, ct: 1, ph: '~8.3 — บัฟเฟอร์อ่อน ไม่ดัน pH สูง', tip: 'เพิ่มความเป็นด่างเร็ว pH ขึ้นเบาๆ ปลอดภัย' },
    { id: 'na2co3', name: 'โซดาแอช Na₂CO₃', f: 'Na₂CO₃', M: 105.99, sol: 220, tau: 10, dm: 105.99, ca: 0, mg: 0, alk: 2, ct: 1, ph: '~11.3 (สารละลาย 1%) — ดัน pH แรง', tip: 'เพิ่มความเป็นด่างและ pH แรงกว่าเบกกิ้งโซดา' },
    { id: 'epsom', name: 'เกลือเอปซัม MgSO₄·7H₂O', f: 'MgSO₄·7H₂O', M: 246.47, sol: 700, tau: 10, dm: 246.47, ca: 0, mg: 1, alk: 0, ct: 0, ph: '~6–7 เกือบเป็นกลาง — ไม่ส่งผลต่อ pH', tip: 'เพิ่มแมกนีเซียม ใช้ปรับสมดุล Ca:Mg' },
    // แมกนีเซียมคลอไรด์ (เพิ่ม 2026-12-07 เจ้าของสั่ง): เกล็ด/เม็ดที่ขายทั่วไปคือ MgCl₂·6H₂O (M 203.30, Sigma/Merck) • sol 470 ก./ล. = ค่า Merck 468.7 ก./ล. (แหล่งต่างๆ ไม่ตรงกัน เลือกค่าต่ำกว่าไว้ก่อน) • dm = 95.21 (MgCl₂ ไม่รวมน้ำผลึก เหมือน CaCl₂) • tau 10 = ค่าประมาณ (ละลายเร็วระดับเดียวกับเกลืออื่น) • pH 4.5–7.0 ที่ 50 ก./ล. (Merck)
    { id: 'mgcl2', name: 'แมกนีเซียมคลอไรด์ MgCl₂·6H₂O', f: 'MgCl₂·6H₂O', M: 203.30, sol: 470, tau: 10, dm: 95.21, ca: 0, mg: 1, alk: 0, ct: 0, ph: '~4.5–7 (สารละลาย 50 ก./ล.) เกือบเป็นกลาง — ไม่ดัน pH', tip: 'เพิ่มแมกนีเซียมโดยไม่เพิ่มซัลเฟต (อีกทางเลือกแทนเกลือเอปซัม) ใช้ปรับสมดุล Ca:Mg ละลายเร็ว • มีคลอไรด์ ทำให้เค็มขึ้นเล็กน้อย • ดูดความชื้นง่าย เก็บให้แห้ง' },
    { id: 'kcl', name: 'โพแทสเซียมคลอไรด์ KCl', f: 'KCl', M: 74.55, sol: 340, tau: 10, dm: 74.55, ca: 0, mg: 0, alk: 0, ct: 0, ph: '~7 เป็นกลาง — ไม่ส่งผลต่อ pH', tip: 'เพิ่มโพแทสเซียม (ปรับแร่ธาตุน้ำจืด/น้ำความเค็มต่ำ)' },
    { id: 'nacl', name: 'เกลือแกง NaCl', f: 'NaCl', M: 58.44, sol: 360, tau: 10, dm: 58.44, ca: 0, mg: 0, alk: 0, ct: 0, ph: '~7 เป็นกลาง — ไม่ส่งผลต่อ pH', tip: 'เพิ่มความเค็ม' },
    // ----- ปุ๋ย/อินทรีย์/กรด (ปฏิกิริยาหลังลงบ่ออยู่ใน bio.js): bio = กรัมของสารต่อกรัมวัสดุ (urea/tan/no3 = N, po4 = P, det/sug = C, cit = โมล) -----
    { id: 'urea', name: 'ปุ๋ยยูเรีย 46-0-0', f: 'CO(NH₂)₂', M: 60.06, sol: 1000, tau: 8, dm: 60.06, ca: 0, mg: 0, alk: 0, ct: 0, bio: { urea: 0.46 }, tip: 'ไนโตรเจน 46% ละลายเร็วมาก — ในบ่อแบคทีเรียค่อยๆ ย่อยเป็นแอมโมเนีย (TAN) ภายใน ~1–2 วัน (ได้ด่างเล็กน้อย) แล้วไนตริฟิเคชันกินออกซิเจนและด่าง • ใส่มากเกินแอมโมเนียพิษ (โดยเฉพาะ pH สูง) • เร่งแพลงก์ตอนบาน' },
    { id: 'npk', name: 'ปุ๋ยเคมี 16-16-16 (NPK)', f: 'N-P₂O₅-K₂O', M: 100, sol: 350, tau: 15, dm: 100, ca: 0, mg: 0, alk: 0, ct: 0, bio: { urea: 0.08, tan: 0.08, po4: 0.0698 }, tip: 'N 16% (ครึ่งยูเรีย ครึ่งแอมโมเนียม) • P₂O₅ 16% (ฟอสฟอรัส ≈ 7%) • K₂O 16% (ยังไม่จำลองโพแทสเซียม) — ให้ธาตุอาหาร N+P เร่งแพลงก์ตอนบาน (ฟอสเฟตกระตุ้นไซยาโนแบคทีเรียได้) แอมโมเนียส่วนหนึ่งต้องระวัง' },
    { id: 'bran', name: 'รำละเอียด', f: 'อินทรีย์วัตถุ', M: 100, sol: 4, tau: 60, dm: 0, ca: 0, mg: 0, alk: 0, ct: 0, bio: { det: 0.40 }, tip: 'คาร์บอน ~40% ไม่ละลาย แขวนลอยแล้วค่อยจม — เป็นอาหารแบคทีเรียฟล็อก แพลงก์ตอนสัตว์ และสัตว์หน้าดิน ย่อยแล้วใช้ออกซิเจน ปล่อยแอมโมเนีย/ฟอสเฟต (ซากอินทรีย์สะสมก้นบ่อ)' },
    { id: 'molasses', name: 'กากน้ำตาล', f: 'น้ำตาลเชิงซ้อน', M: 100, sol: 1500, tau: 5, dm: 4, ca: 0, mg: 0, alk: 0, ct: 0, bio: { sug: 0.31 }, tip: 'คาร์บอนง่าย (≈ 31% C) แบคทีเรียกินภายในหลายชั่วโมง → ใช้ออกซิเจนมาก ดึงแอมโมเนียไปสร้างเซลล์ (ไบโอฟลอค ลดแอมโมเนียได้) • ใส่มากหรือไม่มีลม ออกซิเจนตกจนกุ้งตายได้' },
    { id: 'sugar', name: 'น้ำตาลทราย (ซูโครส)', f: 'C₁₂H₂₂O₁₁', M: 342.3, sol: 2000, tau: 5, dm: 0, ca: 0, mg: 0, alk: 0, ct: 0, bio: { sug: 0.421 }, tip: 'คาร์บอนง่าย (42% C) ละลายเร็ว ใช้แบบเดียวกับกากน้ำตาล: แบคทีเรียกินเร็ว ออกซิเจนตก ดึงแอมโมเนียไปสร้างเซลล์' },
    { id: 'citric', name: 'กรดมะนาว (กรดซิตริก)', f: 'C₆H₈O₇', M: 192.12, sol: 592, tau: 8, dm: 96, ca: 0, mg: 0, alk: -3, ct: 0, bio: { cit: 1 / 192.12 }, ph: '~2.2 (สารละลาย 1%) — กรด ลด pH', tip: 'กรดอินทรีย์ ลดความเป็นด่างและ pH ทันที (3 eq/โมล) ปล่อยลงบ่อมากจะกด pH แรง • จุลินทรีย์ย่อยแล้วคืนด่างภายใน ~1–2 สัปดาห์ • ใช้ลด pH/ล้างตะกรัน (ระวังกุ้งช็อก)' }
  ];
  const CHEM_BY = {}; CHEM.forEach((m) => { CHEM_BY[m.id] = m; });
  const TANK_PUMP_KW = 0.55, PTANK_PUMP_KW = 0.2;   // ไฟฟ้าปั๊ม 2 นิ้ว ~0.55 kW (ยก ~3 ม. ประสิทธิภาพ ~35%) • ปั๊ม 1 นิ้ว ~0.2 kW (ค่าประมาณ)
  const TANK_CAP = 5000, PUMP2_LPM = 333;   // ถัง 5 ลบ.ม. • ปั๊ม 2 นิ้ว ~20 ลบ.ม./ชม.
  // เคมีคาร์บอเนต (ระบบปิด: A = ความเป็นด่างรวม อีควิวาเลนต์/ลิตร, Ct = คาร์บอนอนินทรีย์รวม โมล/ลิตร) ค่าคงที่ปรับตามความเค็ม
  let WQ_T = 29;   // อุณหภูมิน้ำ °C — อัปเดตทุกก้าวเวลาจากอากาศจริง (น้ำ = อากาศ − 2) ผ่าน bioTick
  const wqLogKsp = (tc) => { const T = tc + 273.15; return -171.9065 - 0.077993 * T + 2839.319 / T + 71.595 * Math.log10(T); };   // log Ksp ของแคลไซต์ (Plummer & Busenberg 1982)
  /* ค่าการแตกตัวเปลี่ยนตามอุณหภูมิ: K1/K2 ใช้ส่วนต่างจาก 29°C (สูตรน้ำจืด Plummer & Busenberg 1982) ค่าที่ 29°C จึงเท่าเดิม ; pKw สูตรมาตรฐานของน้ำ */
  const wqPK1 = (tc) => { const T = tc + 273.15; return 356.3094 + 0.06091964 * T - 21834.37 / T - 126.8339 * Math.log10(T) + 1684915 / (T * T); };
  const wqPK2 = (tc) => { const T = tc + 273.15; return 107.8871 + 0.03252849 * T - 5151.79 / T - 38.92561 * Math.log10(T) + 563713.9 / (T * T); };
  const wqKw = (tc) => Math.pow(10, -(4470.99 / (tc + 273.15) - 6.0875 + 0.01706 * (tc + 273.15)));
  const wqK = (sal) => ({ K1: Math.pow(10, -(6.35 - 0.0143 * sal + wqPK1(WQ_T) - wqPK1(29))), K2: Math.pow(10, -(10.33 - 0.0389 * sal + wqPK2(WQ_T) - wqPK2(29))), Kw: wqKw(WQ_T), Ksp: Math.pow(10, wqLogKsp(WQ_T) + 0.0594 * sal) });
  const OMEGA_CRIT = 20;   // CaCO₃ จะตกตะกอนจริงก็ต่อเมื่ออิ่มตัวเกินแคลไซต์ราว 20 เท่า: น้ำทะเล/บ่อกุ้งอิ่มตัวเกินได้หลายเท่า (น้ำทะเล Ω≈5) โดยไม่ตกตะกอน เพราะ Mg/สารอินทรีย์ยับยั้ง — ใช้ Ksp ตรงๆ ทำให้ Ca ตามตารางเริ่มต้นหายเกือบหมดทันที (เจอ Ca=11 มก./ล. ที่ 11 ppt)
  function wqPH(A, Ct, sal) {
    const c = wqK(sal); let lo = 3, hi = 13.8;
    for (let i = 0; i < 50; i++) { const pH = (lo + hi) / 2, H = Math.pow(10, -pH), d = H * H + c.K1 * H + c.K1 * c.K2, a1 = c.K1 * H / d, a2 = c.K1 * c.K2 / d, f = Ct * (a1 + 2 * a2) + c.Kw / H - H - A; if (f > 0) hi = pH; else lo = pH; }
    return (lo + hi) / 2;
  }
  // มาตรฐานค่าน้ำเริ่มต้นตามความเค็ม (ตารางของเจ้าของ แท็บ DATA — ใช้เบื้องหลัง ไม่โชว์ตารางให้ผู้เล่น): [ความเค็มสูงสุดของช่วง, ด่าง, Ca, Mg, K (มก./ล.)]
  const WQ_STD = [[2, 100, 80, 30, 30], [8, 120, 120, 150, 40], [12, 130, 200, 300, 50], [15, 150, 250, 450, 60], [20, 160, 350, 600, 70], [25, 170, 400, 700, 80], [35, 180, 400, 800, 90], [45, 180, 450, 900, 100]];
  function wqStd(sal) { const s = Math.max(0, Math.min(45, Math.round(Number(sal) || 0))); let r = WQ_STD[WQ_STD.length - 1]; for (let i = 0; i < WQ_STD.length; i++) if (s <= WQ_STD[i][0]) { r = WQ_STD[i]; break; } return { alk: r[1], ca: r[2], mg: r[3], k: r[4] }; }
  function wqInit(c) {
    if (c.wq) return; const sal = Number(c.salinity) || 0, std = wqStd(sal), A = std.alk / 50000, k = wqK(sal), H = 1e-8, d = H * H + k.K1 * H + k.K1 * k.K2, a1 = k.K1 * H / d, a2 = k.K1 * k.K2 / d;
    // ค่าเริ่มต้นตามตารางมาตรฐานความเค็มของเจ้าของ (WQ_STD) pH เริ่ม 8.0
    const A0 = c.mission ? c.mission.alk / 50000 : A;
    c.wq = { ca: std.ca / 40078, mg: std.mg / 24305, alk: A0, ct: A0 / (a1 + 2 * a2), sal, temp: 29, k: std.k };
  }
  function relInit(c) { if (!c.rel) c.rel = { chem: { x: -18, z: 4 }, mic: { x: -18, z: 11 } }; }
  // ===== ระบบชีวภาพ + สภาพอากาศจริง (แกนจำลองอยู่ใน /bio.js — ทดสอบด้วย node server/bioTest.js) =====
  const BIO_CELL_PER_MGC = 5e6;   // 1 มก.C/ล. ≈ 5×10⁶ เซลล์แบคทีเรีย/มล. (เซลล์ ~0.2 พิโคกรัม C)
  (() => { const sel = document.getElementById('fProvince'); if (sel && window.Bio) { const cur = sel.value || 'สมุทรสาคร'; sel.textContent = ''; Bio.PROV.map((p) => p[0]).sort((a, b) => a.localeCompare(b, 'th')).forEach((n) => { const o = document.createElement('option'); o.textContent = n; sel.appendChild(o); }); sel.value = cur; } })();
  function bioRnd(c) { c.bseed = (Math.imul(c.bseed || 12345, 1664525) + 1013904223) >>> 0; return c.bseed / 4294967296; }
  function srcWq(c, sal, exact) {   // เคมีน้ำธรรมชาติแบบสุ่ม (คลอง/บ่อพัก): ด่าง 60–140 มก./ล., pH 7.6–8.3, Ca/Mg ตามความเค็ม ±20%
    const A = (60 + 80 * bioRnd(c)) / 50000, pH = 7.6 + 0.7 * bioRnd(c), k = wqK(sal), H = Math.pow(10, -pH), d = H * H + k.K1 * H + k.K1 * k.K2, a1 = k.K1 * H / d, a2 = k.K1 * k.K2 / d;
    const std = wqStd(sal), j = () => (exact ? 1 : 0.8 + 0.4 * bioRnd(c));   // บ่อพักตอนเริ่ม = ค่ามาตรฐานตรงๆ • คลอง = ค่ามาตรฐาน ±20%
    const Aa = exact ? std.alk / 50000 : A, pHa = exact ? 8.0 : pH, Ha = Math.pow(10, -pHa), da = Ha * Ha + k.K1 * Ha + k.K1 * k.K2, a1b = k.K1 * Ha / da, a2b = k.K1 * k.K2 / da;
    return { ca: std.ca * j() / 40078, mg: std.mg * j() / 24305, alk: Aa, ct: Aa / (a1b + 2 * a2b), sal: exact ? sal : sal * (0.9 + 0.2 * bioRnd(c)), k: std.k * (exact ? 1 : 0.9 + 0.2 * bioRnd(c)), mic: {} };
  }
  // น้ำธรรมชาติ (คลอง): ออกซิเจนละลายราว 3 มก./ล. + แพลงก์ตอนพืชรวม ≈ 2.7 (ใส ~60 ซม.) — ค่าที่โมเดลน้ำลงตัวที่ DO เฉลี่ย ≈ 3 (คำนวณย้อนกลับ 2026-12-16 ตามคำสั่งเจ้าของ); jit = สุ่มรายวัน ±10%
  const NAT_PHY = 2.7, NAT_DO = 3.0, NAT_TAN = 0.01, NAT_NO2 = 0.003;   // TAN น้ำธรรมชาติ ~0.07 มก./ล. (เดิมสุ่ม 0.05–0.30 ทำให้บ่อเริ่มด้วย TAN สูง — จากบัญชี TAN 2026-12-16, เจ้าของเลือกข้อ ก)
  function natCanal(w, jit, r1, r2) { if (!w || !w.phy) return; let t = 0; Object.keys(w.phy).forEach((k) => { t += w.phy[k]; }); const f = t > 1e-9 ? NAT_PHY * jit / t : 1; Object.keys(w.phy).forEach((k) => { w.phy[k] *= f; }); w.do = NAT_DO * jit; w.tan = NAT_TAN * jit; w.no2 = (r1 != null && r1 >= 0.5) ? 0.03 + 0.57 * r2 * r2 : NAT_NO2 * jit; }   /* ไนไตรท์น้ำเริ่มต้น: ครึ่งหนึ่งของบ่อ ≈0 อีกครึ่งมี 0.03–0.6 (ใบตรวจจริง 14 บ่ออายุ 0 วัน: median 0.01, mean 0.10, max 0.6) */   /* ใบตรวจน้ำจริง CPF (บ่ออายุ 0 วัน): แอมโมเนีย 0 ไนไตรท์ 0 → น้ำธรรมชาติ/น้ำเติมเริ่มที่แทบศูนย์ (เจ้าของแจ้ง 2026-12-17) */
  function bioInit(c) {
    if (!window.Bio || !c || c.bio) return; if (!c.bseed) c.bseed = (Date.now() ^ 0x5bd1e995) >>> 0; const sal = Number(c.salinity) || 0;
    c.cbio = Bio.newWater(c.bseed + 1, { sal, T: 28 }); c.rbio = Bio.newWater(c.bseed + 2, { sal, T: 28 }); c.bio = Bio.newWater(c.bseed + 3, { sal, T: 28, botOrg: 0.1 * (c.sludge == null ? 15 : c.sludge) });
    natCanal(c.cbio, 1, bioRnd(c), bioRnd(c));   // คลอง: DO ~3 + แพลงก์ตอน ~2.7
    natCanal(c.rbio, 1, bioRnd(c), bioRnd(c));   // บ่อพักตอนเริ่มก็เป็นน้ำธรรมชาติแบบเดียวกัน (เจ้าของสั่ง 2026-12-16; เดิมตั้งความใส 50 ซม.)   // บ่อพักเริ่มต้น: ความขุ่นใส 50 ซม. (เจ้าของกำหนด 2026-11-30) น้ำสีเขียวอมน้ำตาลอ่อนจากแพลงก์ตอน
    c.cwq = srcWq(c, sal); c.rwq = srcWq(c, sal, true);
  }
  function mixWq(dst, src, Vd, dv) { if (!dst || !src || !(dv > 0)) return; const w = Vd <= 1e-6 ? 1 : dv / (Vd + dv); ['ca', 'mg', 'alk', 'ct', 'sal', 'k'].forEach((k) => { if (src[k] == null) return; if (dst[k] == null) dst[k] = src[k]; dst[k] += (src[k] - dst[k]) * w; }); }
  // % เทียบ feed ของสายพันธุ์ (std × %) ตั้งจากหลังบ้านแอดมิน — ดึงตอนเปิดเกม ถ้าดึงไม่ได้ใช้ค่าเริ่มต้นในโค้ด
  function tanLed(c) { const dayN = Math.floor((6 * 3600 + state.simSec) / 86400); let l = c.tanLed; if (!l) l = c.tanLed = { day: dayN, today: {}, yest: {}, tot: {} }; if (l.day !== dayN) { l.yest = l.today; l.today = {}; l.day = dayN; } return l; }   // บัญชีแอมโมเนีย (กก.N) — เจ้าของสั่ง 2026-12-16 ให้ผู้สร้างเห็นความจริงของโมเดล
  function bioFlow(sk, dk, vol, port) {   // น้ำไหลจากแหล่ง sk เข้า dk (ลบ.ม.) → ผสมเคมี+สิ่งมีชีวิตตามปริมาตร (ต้องเรียกหลังปรับระดับน้ำแล้ว)
    const c = state.cfg; if (!window.Bio || !c || !c.bio || !(vol > 0) || (dk !== 'culture' && dk !== 'reservoir')) return;
    const sB = sk === 'brine' ? c.brineBio : sk === 'culture' ? c.bio : sk === 'reservoir' ? c.rbio : c.cbio, sW = sk === 'brine' ? c.brineWq : sk === 'culture' ? c.wq : sk === 'reservoir' ? c.rwq : c.cwq; if (!sB || !sW) return;
    const dB = dk === 'culture' ? c.bio : c.rbio, dW = dk === 'culture' ? c.wq : c.rwq, area = dk === 'culture' ? c.rai * 1600 : aRes(), lvl = dk === 'culture' ? state.water : c.reservoir.level, Vd = Math.max(0, lvl * area - vol);
    const tan0 = dB.tan; Bio.mix(dB, sB, Vd, vol, dk === 'culture' ? area : 0); if (dk === 'culture') { const led = tanLed(c), kg = (dB.tan - tan0) * (Vd + vol) * 1000 / 1e6; led.today['in_' + sk] = (led.today['in_' + sk] || 0) + kg; led.tot['in_' + sk] = (led.tot['in_' + sk] || 0) + kg; }   // TAN ที่เข้ามากับน้ำสูบเข้าบ่อเลี้ยง   // ชีวภาพ (DO สารอาหาร แพลงก์ตอน) ผสมทั้งบ่อ — โมเดลชีวภาพยังเป็นบ่อเดียวผสมเท่ากัน
    // ไอออนละลาย (Ca Mg ด่าง คาร์บอน ความเค็ม) ที่ต่างกันระหว่างน้ำเข้ากับน้ำในบ่อ: เข้าที่ปลายท่อเป็นก้อนน้ำ แล้วกระจายตามกระแส/การแพร่ (เจ้าของสั่ง 2026-12-02 — กฎ 3 ข้อ: สมจริง/ตามเวลาเกม/ไม่มีราคาเครื่องนอกจากค่าไฟ-น้ำมันที่คิดอยู่แล้ว)
    // ค่าเฉลี่ยทั้งบ่อ = (ค่าเดิม×ปริมาตรเดิม + ก้อนน้ำเข้า) ÷ ปริมาตรใหม่ จึงลดค่าฐานเป็น Vd/(Vd+vol) แล้วใส่ก้อนน้ำเข้าเต็มจำนวน
    if (dk === 'culture' && port && Vd > 1e-6 && window.__p3Inject) {
      // ก้อนน้ำเก็บเฉพาะ "ส่วนที่เข้มกว่าค่าเฉลี่ยใหม่" (ค่าเฉลี่ยทั้งบ่อ M = ผสมตามปริมาตร) แล้วหักส่วนนั้นออกจากค่าฐานเท่าๆ กันทั้งบ่อ → ค่าเฉลี่ยทั้งบ่อ = M เสมอ
      // ถ้าก้อนสารหายไป (เช่นเซลล์ริมตลิ่งแห้ง) ค่าที่ผิดไปมีแค่ส่วนต่างเล็กน้อย ไม่ใช่ไอออนทั้งก้อนที่เข้ามา (เดิมค่าฐานถูกลดตามสัดส่วนน้ำใหม่ แล้วไอออนทั้งหมดไปอยู่ในก้อนสารที่ต้องไม่หาย — ถ้าหายความเค็ม/Ca/Mg/ด่างตกเกือบเป็น 0)
      const keys = ['ca', 'mg', 'alk', 'ct', 'sal'], M = {}, ex = {}, VtL = (Vd + vol) * 1000;
      keys.forEach((q) => { const dv0 = dW[q] != null ? dW[q] : (sW[q] || 0), sv = sW[q] || 0; M[q] = (dv0 * Vd + sv * vol) / (Vd + vol); ex[q] = Math.max(0, (sv - M[q]) * vol * 1000); });
      if (window.__p3Inject('chem', port.x, port.z, { ca: ex.ca, mg: ex.mg, alk: ex.alk, ct: ex.ct, tds: ex.sal })) { keys.forEach((q) => { if (dW[q] != null) dW[q] = M[q] - ex[q] / VtL; }); if (sW.k != null) { if (dW.k == null) dW.k = sW.k; dW.k += (sW.k - dW.k) * (vol / (Vd + vol)); } return; }
    }
    mixWq(dW, sW, Vd, vol);
  }
  // แลก CO₂ กับอากาศ (เจ้าของสั่ง 2026-12-06: กุ้งมากขึ้น คาร์บอนในระบบมากขึ้น pH ควรลดลง แต่บ่อเลี้ยงไม่เคยมีการแลกก๊าซกับอากาศเลย — ระบบปิด) ฟลักซ์ของ CO₂ ที่ละลายอยู่ (CO₂aq = Ct·α0): dCt/dt = (kL/z)·E·(CO₂eq − CO₂aq)
  // kL = ความเร็วถ่ายโอนก๊าซ (สูตรลมเดียวกับการเติม O₂ ผิวน้ำใน bio.js ×0.9 สำหรับ CO₂) • E = ตัวคูณจากปฏิกิริยาเคมีของ CO₂ กับ OH⁻ ที่ pH สูง (1 → 10 เท่า ที่ pH 8.5 → 10.5; ค่าประมาณ) • CO₂eq = 0.030 โมล/ล./บรรยากาศ × 420 ppm • ขีดจำกัดต่อก้าวไม่ให้ข้ามจุดสมดุล
  function co2Exchange(w, dt, depth, kLd) {
    if (!(depth > 0.05) || !(dt > 0)) return; const k = wqK(w.sal), pH = wqPH(w.alk, w.ct, w.sal), H = Math.pow(10, -pH), d0 = H * H + k.K1 * H + k.K1 * k.K2, a0 = H * H / d0, co2eq = 0.030 * 420e-6, E = 1 + 9 * Math.max(0, Math.min(1, (pH - 8.5) / 2));
    const gap = co2eq - w.ct * a0; let dC = (kLd / (depth * 86400)) * E * gap * dt, lim = Math.abs(gap / a0) * 0.5; dC = Math.max(-lim, Math.min(lim, dC)); w.ct = Math.max(1e-6, w.ct + dC);
  }
  const windKLd = (U) => Math.max(0.72, 0.728 * Math.sqrt(U || 0) - 0.317 * (U || 0) + 0.0372 * (U || 0) * (U || 0)) * 0.9;   // ม./วัน
  // ตัวคูณการแลก CO₂ จากเครื่องตีน้ำ (2026-12-07): เพิ่มตามกำลังเครื่องต่อพื้นที่บ่อ (kW/เฮกตาร์) ไม่ใช่แค่เปิด/ปิด — 1 เครื่อง (2.2 kW) ต่อ 1 ไร่ = ×1.5 เท่าค่าเดิม, เพิ่มเครื่องแล้วไล่ CO₂ ได้มากขึ้น (pH ขึ้นมากขึ้น) สูงสุด ×3
  // ⚠ รูปร่างเส้น/เพดานเป็นค่าประมาณ: งานวิจัยยืนยันว่าตีน้ำไล่ CO₂ ได้ แต่ไม่มีตัวเลข pH ต่อจำนวนเครื่อง — ปรับตามบ่อจริงทีหลังได้ (ดู CLAUDE.md ต่อ 98) • การไล่จริงถูกจำกัดด้วยส่วนต่างกับอากาศอยู่แล้ว จึงไม่ไล่ต่ำกว่าสมดุล
  // ความเร็วรอบเครื่องตีน้ำ (2026-12-07 เจ้าของสั่ง): ตัวเลือก 60/80/100/120 รอบ/นาที • 100 รอบ = ค่าเดิม (2.2 kW)
  // กำลังไฟ ออกซิเจนที่เติม (และการไล่ CO₂) และแรงดันน้ำ เพิ่มตามรอบแบบเส้นตรง — งานวิจัย (Ahmad & Boyd 1988 ที่อ้างใน Boyd) ว่ากำลังและ SOTR เพิ่มเป็นเส้นตรงตามความเร็วรอบ, น้ำไหลแรงขึ้นตามรอบ
  // ⚠ ไม่มีสูตรตายตัวสำหรับบ่อกุ้งจริง จึงเป็นค่าประมาณ (ประสิทธิภาพ O₂/kWh เท่ากันทุกรอบ — ของจริงมีจุดที่คุ้มสุด) ปรับตามเครื่องจริงของเจ้าของได้ (ดู CLAUDE.md ต่อ 99)
  // แบบของเครื่องตีน้ำ (เจ้าของสั่งเพิ่ม 2026-12-09): kw = กำลังไฟที่ 100 รอบ/นาที • paddle4: มอเตอร์ 2 แรงม้า ≈ 1.5 kW (จากสเปกสินค้าจริง) • arm: 3 แรงม้า ≈ 2.2 kW เท่าเครื่องเดิม ไม่ขึ้นกับความยาวแขน (เจ้าของกำหนด) •
  // spiron: ยังไม่มีสเปกจริง ใช้ 2.2 kW เท่าเครื่องเดิมเป็นค่าประมาณ (est) — ออกซิเจนที่เติมใช้สูตรเดียวกับทุกแบบ (∝ kW) จึงยังไม่มีค่าประสิทธิภาพเฉพาะแบบ
  const AER_MODELS = {
    paddle: { name: 'เครื่องตีน้ำใบพัด', kw: 2.2 },
    paddle4: { name: 'เครื่องตีน้ำ 4 ใบพัด (ไฟ 3 เฟส 380V)', kw: 1.5, img: 'eq-aerator4.png', note: 'มอเตอร์ 2 แรงม้า (≈1.5 kW) ใบพัด 4 ชุด พ่นน้ำ 2 จุดสองข้างเครื่อง' },
    arm: { name: 'เครื่องตีน้ำแบบต่อแขน', kw: 2.2, img: 'eq-aerator-arm.png', seg: 6, maxSeg: 4, note: 'แท่นเครื่อง + แขนยาว 6 ม. ต่อเพิ่มได้ช่วงละ 6 ม. • กิน 3 แรงม้า (≈2.2 kW) ที่แขน 6 ม. • ต่อเพิ่มทุก 6 ม. กินไฟเพิ่ม 5%' },
    spiron: { name: 'เครื่องตีน้ำแบบสไปล่อน', kw: 2.2, img: 'eq-aerator-spiron.png', est: true, note: 'แท่นเครื่อง + ชุดสไปล่อน 2 ชุด (ท่อ PVC/PE) • กำลังไฟ 2.2 kW เป็นค่าประมาณ รอข้อมูลจริง' },
  };
  const aerModel = (e) => AER_MODELS[(e && e.model) || 'paddle'] || AER_MODELS.paddle;
  const AER_RPMS = [40, 60, 80, 100, 120], AER_REF_RPM = 100, AER_DEF_RPM = 60;   // ค่าเริ่มต้นทุกเครื่อง 60 รอบ (เจ้าของสั่ง 2026-12-07) • AER_REF_RPM = รอบอ้างอิงของ 2.2 kW
  const aerRpm = (e) => AER_RPMS.indexOf(Number(e && e.rpm)) >= 0 ? Number(e.rpm) : AER_DEF_RPM, aerKwOf = (e) => aerModel(e).kw * aerRpm(e) / AER_REF_RPM;
  /* ค่าไฟเครื่องต่อแขน: โหลดเพิ่ม 5% ต่อแขนที่ต่อเพิ่มทุก 6 ม. (เจ้าของสั่ง 2026-12-28) ; คิดเฉพาะการกินไฟ ออกซิเจนใช้ aerKwOf เท่าเดิม */
  const aerPowerKw = (e) => aerKwOf(e) * (e && e.model === 'arm' ? 1 + 0.05 * (Math.max(1, Math.min(4, Math.floor(Number(e.segs) || 1))) - 1) : 1);
  const aerCo2Mult = (aerKw, areaM2) => aerKw > 0 ? Math.min(3, 1 + 0.5 * (aerKw / Math.max(0.01, areaM2 / 10000)) / 13.75) : 1;
  async function wxEnsure(force) {   // ดึงสภาพอากาศจริงรายชั่วโมง 5 วัน (ย้อน 2 + พยากรณ์ 3) ของจังหวัดที่เลือก เก็บไปกับเซฟ; ไม่ได้ก็ใช้ค่าจำลอง
    const c = state.cfg; if (!c || !window.Bio || wxEnsure._busy) return; const prov = c.province || 'สมุทรสาคร';
    const pinKey = c.pin ? c.pin.lat + ',' + c.pin.lon : '';
    if (!force && c.wx && c.wx.prov === prov && (c.wx.pin || '') === pinKey && Date.now() - (c.wx.at || 0) < 6 * 3600e3) return; if (!force && Date.now() - (wxEnsure._try || 0) < 10 * 60e3) return;
    wxEnsure._busy = true; wxEnsure._try = Date.now();
    try { const d = await Bio.wxFetch(prov, c.pin); c.wx = d; log('☁️ ดึงสภาพอากาศจริง ' + prov + ' (5 วัน) สำเร็จ'); toast('☁️ ดึงสภาพอากาศจริง ' + prov + ' แล้ว'); } catch (e) { if (!c.wx) log('ดึงสภาพอากาศจริงไม่ได้ — ใช้ค่าจำลองรายวันแทน'); } finally { wxEnsure._busy = false; }
  }
  // ===== รายงานอากาศ: แตะป้าย "กำลังเตรียมน้ำ" =====
  function wxRender() {
    const c = state.cfg, body = $('wxBody'); if (!c || !window.Bio) { body.textContent = 'ยังไม่เริ่มเกม'; return; }
    const hrs = (6 * 3600 + state.simSec) / 3600, hr = hrs % 24, day = Math.floor(hrs / 24), cur = wxGame(c, hrs), real = c.wx && c.wx.t ? (() => { const bh = (Date.now() / 3600000 + 7) % 24, i = Math.min(c.wx.t.length - 1, 48 + Math.floor(bh)); return { T: c.wx.t[i], sw: c.wx.sw[i] || 0, hh: Math.floor(bh) }; })() : null;
    const hh = []; for (let i = 0; i < 24; i++) hh.push(wxGame(c, day * 24 + i)); const mx = Math.max(...hh.map((x) => x.T)), mn = Math.min(...hh.map((x) => x.T)), pad = (n) => String(n).padStart(2, '0');
    $('wxTitle').textContent = '☁️ รายงานอากาศ — ' + (c.province || '');
    const sunTxt = (sw) => (sw < 20 ? 'ไม่มีแดด (กลางคืน/มืด)' : sw < 250 ? 'แดดอ่อน/เมฆมาก' : sw < 600 ? 'แดดปานกลาง' : 'แดดแรง');
    body.innerHTML = '';
    const mk = (t, cls) => { const d = document.createElement('div'); if (cls) d.className = cls; if (t) d.textContent = t; body.appendChild(d); return d; };
    mk('เวลาในเกม ' + pad(Math.floor(hr)) + ':' + pad(Math.floor((hr % 1) * 60)) + ' (ที่เกมใช้คำนวณน้ำ)', 'sec-t');
    const g1 = mk('', 'wx-now'); [[cur.T.toFixed(1) + '°C', 'อุณหภูมิอากาศ'], [wTc(state.cfg).toFixed(1) + '°C', 'อุณหภูมิน้ำ (เก็บความร้อน ตามอากาศช้าๆ)'], [Math.round(cur.sw) + ' W/ตร.ม.', sunTxt(cur.sw)]].forEach(([v, l]) => { const d = document.createElement('div'); d.innerHTML = '<b></b><small></small>'; d.firstChild.textContent = v; d.lastChild.textContent = l; g1.appendChild(d); });
    { const wsp = cur.ws == null ? 0 : cur.ws, wd = cur.wd == null ? 0 : cur.wd, dirs = ['เหนือ', 'ตะวันออกเฉียงเหนือ', 'ตะวันออก', 'ตะวันออกเฉียงใต้', 'ใต้', 'ตะวันตกเฉียงใต้', 'ตะวันตก', 'ตะวันตกเฉียงเหนือ'], hs = 0.012 * wsp, sub = 0.02 * Math.pow(Math.max(0, wsp - 2), 2);
      mk('ลมและคลื่น (ในเกมตอนนี้)', 'sec-t'); const g3 = mk('', 'wx-now'); [[wsp.toFixed(1) + ' ม./วิ', 'ลมพัดมาจากทิศ' + dirs[Math.round(wd / 45) % 8]], [(hs * 100).toFixed(0) + ' ซม.', 'ความสูงคลื่น (ประมาณ)'], [(sub * 100).toFixed(0) + '%/ชม.', 'เม็ดลอยจมก่อนเวลา (ถ้าใช้เม็ดลอย)']].forEach(([v, l]) => { const d = document.createElement('div'); d.innerHTML = '<b></b><small></small>'; d.firstChild.textContent = v; d.lastChild.textContent = l; g3.appendChild(d); }); }
    if (real) { mk('อากาศจริงตอนนี้ (' + pad(real.hh) + ':00 น.)', 'sec-t'); const g2 = mk('', 'wx-now'); [[real.T.toFixed(1) + '°C', 'อุณหภูมิอากาศจริง'], [wTc(state.cfg).toFixed(1) + '°C', 'น้ำในบ่อ (ในเกมตอนนี้)'], [Math.round(real.sw) + ' W/ตร.ม.', sunTxt(real.sw)]].forEach(([v, l]) => { const d = document.createElement('div'); d.innerHTML = '<b></b><small></small>'; d.firstChild.textContent = v; d.lastChild.textContent = l; g2.appendChild(d); }); }
    mk('อุณหภูมิอากาศตลอดวันนี้ในเกม (ต่ำสุด ' + mn.toFixed(1) + ' • สูงสุด ' + mx.toFixed(1) + '°C)', 'sec-t');
    const bars = mk('', 'wx-bars'); hh.forEach((x, i) => { const b = document.createElement('i'); b.style.height = Math.max(4, (x.T - (mn - 2)) / (mx - mn + 3) * 100) + '%'; b.title = pad(i) + ':00 — ' + x.T.toFixed(1) + '°C'; if (i === Math.floor(hr)) b.className = 'now'; bars.appendChild(b); });
    const ax = mk('', 'wx-axis'); ['00', '06', '12', '18', '24'].forEach((t) => { const s2 = document.createElement('span'); s2.textContent = t + ':00'; ax.appendChild(s2); });
    mk(c.wxSynth || !c.wx ? 'ตอนนี้ใช้ค่าอากาศจำลอง (ยังดึงข้อมูลจริงไม่ได้) — ร้อนสุดบ่าย เย็นสุดเช้ามืด' : 'ข้อมูลจริงจาก Open-Meteo ' + (c.wx.prov || '') + ' (ย้อนหลัง 2 วัน + พยากรณ์ 3 วัน) ดึงเมื่อ ' + new Date(c.wx.at).toLocaleString('th-TH') + ' • วันที่ ' + (day + 1) + ' ในเกมใช้ข้อมูลวันที่ ' + (day % (c.wx.t.length / 24) + 1) + ' จาก 5 วัน', 'muted tiny');
  }
  { const sb = $('stageBadge'); if (sb) sb.addEventListener('click', () => { if (!state.cfg) return; wxRender(); $('wxBox').hidden = false; }); }
  $('wxClose').addEventListener('click', () => { $('wxBox').hidden = true; });
  $('wxBox').addEventListener('click', (e) => { if (e.target === $('wxBox')) $('wxBox').hidden = true; });
  setInterval(() => { if (!$('wxBox').hidden) wxRender(); }, 2000);
  // ===== กราฟย้อนหลัง 24 ชม. ของค่าน้ำ (บันทึกค่าทุก 15 นาทีเกม เก็บ 2 วัน ไปกับเซฟ) =====
  const PDEC = { alive: 0, ph: 2, alk: 0, temp: 1, ca: 0, mg: 0, sal: 1, tan: 2, no2: 3, secchi: 0, do: 1 };
  const PIDEAL = { ph: [7.5, 8.5], alk: [80, 150], temp: [26, 32], tan: [0, 1], no2: [0, 0.5], secchi: [35, 45], do: [4, 12] };   // ช่วงเหมาะกับกุ้ง (ค่าประมาณ)
  function paramSnapshot(pk) {
    const c = state.cfg; if (!c || !window.Bio) return null; const isC = pk === 'culture', isR = pk === 'reservoir', wet = isC ? state.water > 0.05 : isR ? c.reservoir.level > 0.05 : true;
    const w = isC ? (c.wq && wqBulk()) : isR ? c.rwq : c.cwq, b = isC ? c.bio : isR ? c.rbio : c.cbio; if (!w || !b || !wet || c.airT == null) return null;
    const pH = wqPH(w.alk, w.ct, w.sal), vw = Bio.view(b, { T: wTc(c), pH, sal: w.sal, depth: isC ? state.water : isR ? c.reservoir.level : 2 });
    const snap = { ph: pH, alk: w.alk * 50000, temp: wTc(c), ca: w.ca * 40078, mg: w.mg * 24305, sal: w.sal, tan: vw.tan, no2: vw.no2, secchi: vw.secchi, do: vw.do };
    if (isC && state.pop) snap.alive = state.pop.alive;   // จำนวนกุ้งที่ยังมีชีวิต ทุก 15 นาทีเกม — ไว้ดูว่ากุ้งตายตอนไหน (กดแถว "กุ้งที่ยังมีชีวิต")
    return snap;
  }
  function histSample(c, hrs) {
    if (!c.hist) c.hist = {};
    ['culture', 'reservoir', 'canal'].forEach((pk) => { const h = c.hist[pk] || (c.hist[pk] = { t: [], v: {} }); if (h.t.length && hrs - h.t[h.t.length - 1] < 0.25) return; const sn = paramSnapshot(pk); if (!sn) return;
      h.t.push(+hrs.toFixed(3)); Object.keys(sn).forEach((k) => { (h.v[k] || (h.v[k] = [])).push(+sn[k].toFixed(4)); }); if (h.t.length > 200) { h.t.shift(); Object.keys(h.v).forEach((k) => h.v[k].shift()); } });
  }
  window.openParamChart = (key) => {
    const c = state.cfg; if (!c) { toast('เริ่มเกมก่อนนะครับ'); return; } $('pcBox').hidden = false; drawParamChart(key); pcKey = key;
  };
  let pcKey = null;
  function drawParamChart(key) {
    const c = state.cfg, pk = state.pond, p = PARAMS.find((q) => q.key === key) || { label: 'กุ้งที่ยังมีชีวิต', unit: 'ตัว' }, cv = $('pcCanvas'), g = cv.getContext('2d'), W = cv.width, H = cv.height, hrs = (6 * 3600 + state.simSec) / 3600, dec = PDEC[key] == null ? 1 : PDEC[key];
    $('pcTitle').textContent = '📈 ' + p.label + (p.unit ? ' (' + p.unit + ')' : '') + ' — ย้อนหลัง 24 ชม. • ' + PONDS[pk].replace(/^[^ ]+ /, '');
    pcAdjSync(key);
    const h = c.hist && c.hist[pk], pts = []; if (h && h.v[key]) for (let i = 0; i < h.t.length; i++) if (h.t[i] >= hrs - 24 && h.v[key][i] != null) pts.push([h.t[i], h.v[key][i]]);
    g.clearRect(0, 0, W, H); g.fillStyle = '#0e1a30'; g.fillRect(0, 0, W, H);
    const L = 46, R = 12, T = 12, B = 26, pw = W - L - R, ph = H - T - B;
    if (pts.length < 2) { g.fillStyle = '#9fb0d0'; g.font = '16px sans-serif'; g.textAlign = 'center'; g.fillText('ยังมีข้อมูลไม่พอ — เดินเวลาในเกมสักครู่ (บันทึกทุก 15 นาทีเกม)', W / 2, H / 2); $('pcNow').textContent = ''; $('pcInfo').textContent = ''; return; }
    const ys = pts.map((q) => q[1]), id = PIDEAL[key]; let lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys); if (id) { lo = Math.min(lo, id[0]); hi = Math.max(hi, id[1]); }
    if (hi - lo < 1e-6) { lo -= 0.5 * Math.max(1, Math.abs(lo) * 0.05); hi += 0.5 * Math.max(1, Math.abs(hi) * 0.05); } const padY = (hi - lo) * 0.12; lo -= padY; hi += padY; if (key !== 'ph' && key !== 'temp' && lo < 0 && Math.min.apply(null, ys) >= 0) lo = 0;
    const X = (t) => L + (t - (hrs - 24)) / 24 * pw, Y = (v) => T + (1 - (v - lo) / (hi - lo)) * ph;
    if (id) { g.fillStyle = 'rgba(34,211,100,.13)'; const y1 = Y(Math.min(hi, id[1])), y2 = Y(Math.max(lo, id[0])); g.fillRect(L, y1, pw, y2 - y1); }
    g.strokeStyle = '#27345c'; g.fillStyle = '#9fb0d0'; g.font = '12px sans-serif'; g.lineWidth = 1; g.textAlign = 'right';
    for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4, y = Y(v); g.beginPath(); g.moveTo(L, y); g.lineTo(W - R, y); g.stroke(); g.fillText(v.toFixed(dec), L - 5, y + 4); }
    g.textAlign = 'center'; const t0 = Math.ceil(hrs - 24); for (let t = t0; t <= hrs; t++) { if (t % 4 !== 0) continue; const x = X(t); g.beginPath(); g.moveTo(x, T); g.lineTo(x, T + ph); g.stroke(); g.fillText(String(((t % 24) + 24) % 24).padStart(2, '0') + ':00', x, H - 8); }
    g.strokeStyle = '#22d3ee'; g.lineWidth = 2.5; g.beginPath(); pts.forEach((q, i) => { const x = X(q[0]), y = Y(q[1]); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
    const last = pts[pts.length - 1]; g.fillStyle = '#fbbf24'; g.beginPath(); g.arc(X(last[0]), Y(last[1]), 5, 0, 7); g.fill();
    const mn = pts.reduce((a, q) => (q[1] < a[1] ? q : a)), mx = pts.reduce((a, q) => (q[1] > a[1] ? q : a)), clock = (t) => String(Math.floor(((t % 24) + 24) % 24)).padStart(2, '0') + ':' + String(Math.floor((t % 1) * 60)).padStart(2, '0');
    $('pcNow').innerHTML = ''; [['ตอนนี้', last[1].toFixed(dec)], ['ต่ำสุด', mn[1].toFixed(dec) + ' @' + clock(mn[0])], ['สูงสุด', mx[1].toFixed(dec) + ' @' + clock(mx[0])], ['เปลี่ยนใน ' + Math.round(last[0] - pts[0][0]) + ' ชม.', (last[1] - pts[0][1] >= 0 ? '+' : '') + (last[1] - pts[0][1]).toFixed(dec)]].forEach(([a, b]) => { const d = document.createElement('div'); d.innerHTML = a + ' <b></b>'; d.querySelector('b').textContent = b; $('pcNow').appendChild(d); });
    $('pcInfo').textContent = (id ? 'แถบเขียว = ช่วงเหมาะกับกุ้ง (' + id[0] + '–' + id[1] + ') • ' : '') + 'จุดเหลือง = ค่าตอนนี้ • แกนเวลาเป็นนาฬิกาในเกม (บันทึกค่าทุก 15 นาทีเกม)';
  }
  // ----- ปรับความขุ่นใส (เจ้าของสั่ง 2026-12-02): ใส่ค่าที่ต้องการ → โปรแกรมคำนวณแผน เติมได้เฉพาะ "ทำให้ขุ่นขึ้น" (ค่า ซม. ลดลง); จะทำให้ใสขึ้นผู้เลี้ยงต้องจัดการเอง (ถ่าย/เติมน้ำ ดรอปแพลงก์ตอนด้วยสารเคมี ฯลฯ) -----
  // สีน้ำเทียม: 1 มก./ล. ของผลิตภัณฑ์ ≈ ลดแสง kd +1.0 /ม. (ค่าประมาณ) สลายครึ่งชีวิต ~14 วัน • แพลงก์ตอน: ต้องการ ΔPt = Δkd/0.7 มก.C/ล. ใช้ N 0.176 + P 0.0244 มก./มก.C (สัดส่วนเรดฟีลด์) ส่วนที่ขาดชดเชยด้วยยูเรีย (N 46%) + ซูเปอร์ฟอสเฟตสามเท่า (P 20%)
  const PC_DYE_KD = 1.0, PC_N = 0.176, PC_P = 0.0244;
  function pcCtx() {
    const c = state.cfg, pk = state.pond; if (!c || !window.Bio || c.airT == null || (pk !== 'culture' && pk !== 'reservoir')) return null;
    const isC = pk === 'culture', w = isC ? (c.wq && wqBulk()) : c.rwq, b = isC ? c.bio : c.rbio, depth = isC ? state.water : c.reservoir.level, V = isC ? c.rai * 1600 * state.water : aRes() * c.reservoir.level;
    if (!w || !b || !(depth > 0.05)) return null; const vw = Bio.view(b, { T: wTc(c), pH: wqPH(w.alk, w.ct, w.sal), sal: w.sal, depth });
    return { pk, b, V: Math.max(1, V), vw, isC };
  }
  function pcPlan() {
    const x = pcCtx(); if (!x) return { msg: 'บ่อนี้ยังไม่มีน้ำ — เติมน้ำก่อนครับ', ok: false };
    const tgt = Number($('pcTarget').value), cur = x.vw.secchiRaw, kd = x.vw.kd; if (!(tgt >= 10)) return { msg: 'ใส่ความขุ่นใสที่ต้องการ (ซม.) อย่างน้อย 10', ok: false };
    if (tgt >= cur - 0.5) return { msg: 'เป้า ' + tgt + ' ซม. ไม่ต่ำกว่าตอนนี้ (' + Math.round(cur) + ' ซม.) — เครื่องมือนี้ทำให้ขุ่นขึ้นเท่านั้น ถ้าอยากให้ใสขึ้นต้องจัดการเอง เช่น ถ่ายน้ำ/เติมน้ำใหม่ หรือดรอปแพลงก์ตอนด้วยสารเคมี', ok: false };
    const dKd = 170 / tgt - kd, V = x.V, fm = (n) => n.toLocaleString('th-TH', { maximumFractionDigits: n < 10 ? 1 : 0 });
    if ($('pcMode').value === 'dye') { const g = dKd / PC_DYE_KD * V; return { ok: true, mode: 'dye', dKd, g, msg: 'ต้องเติมสีน้ำเทียมประมาณ ' + fm(g / 1000) + ' กก. (น้ำ ~' + fm(V) + ' ลบ.ม.) • ได้ผลทันที แต่ไม่มีแพลงก์ตอนเพิ่ม และแสงใต้น้ำลดลง → แพลงก์ตอน/ออกซิเจนจากการสังเคราะห์แสงลดลง • สีอยู่ได้ราว 1 สัปดาห์แล้วค่อยๆ จาง (จางเร็วขึ้นถ้าใส่ปูน/สารเคมี หรือมีตะกอนมาก) ความใสจึงค่อยๆ กลับมา • ถ่ายน้ำทำให้เจือจาง' }; }
    const dPt = dKd / 0.7, needN = dPt * PC_N, needP = dPt * PC_P, haveN = x.b.tan + x.b.no2 + x.b.no3 + (x.b.urea || 0), haveP = x.b.po4, shN = Math.max(0, needN - haveN), shP = Math.max(0, needP - haveP), gUrea = shN * V / 0.46, gPg = shP * V, gTsp = gPg / 0.20;
    return { ok: true, mode: 'phy', dPt, shN, shP, gUrea, gP: gPg, msg: 'ต้องเพิ่มแพลงก์ตอน ≈ ' + dPt.toFixed(1) + ' มก.C/ล. ใช้ N ' + needN.toFixed(2) + ' + P ' + needP.toFixed(2) + ' มก./ล. • ในน้ำมี N ' + haveN.toFixed(2) + ' P ' + haveP.toFixed(3) + ' → ' + (shN > 0 || shP > 0 ? 'ใส่ยูเรีย ' + fm(gUrea / 1000) + ' กก. + ซูเปอร์ฟอสเฟตสามเท่า ' + fm(gTsp / 1000) + ' กก.' : 'ธาตุอาหารพอแล้ว ใส่ปุ๋ยไม่ช่วยเพิ่ม') + ' • แพลงก์ตอนจะค่อยบานใน ~5–10 วันตามแสง/อุณหภูมิ/pH (ไม่ทันที) • ยูเรียเพิ่มแอมโมเนีย • แพลงก์ตอนมากทำให้ DO กลางวัน-กลางคืนแกว่ง และ pH กลางวันสูงขึ้น' };
  }
  // วินิจฉัยว่าทำไมแพลงก์ตอน/ความใสเป็นแบบนี้: ใครบังแสง + อะไรจำกัดการโต (จากสถานะ/ตัวคูณจริงของ Bio.step)
  function pcDiagText(x) {
    if (!x) return ''; const b = x.b, Pt = x.vw.Pt, parts = [['น้ำพื้นฐาน/ตะกอนแขวนลอย', 0.8], ['แพลงก์ตอน', 0.7 * Pt], ['ซากอินทรีย์', 0.3 * b.det], ['ตะกอนดินขุ่น', 0.04 * b.turb], ['สีน้ำเทียม', b.dye || 0]], tot = parts.reduce((a, q) => a + q[1], 0) || 1;
    let t = '🔎 แสงใต้น้ำถูกบังโดย: ' + parts.filter((q) => q[1] / tot >= 0.02).sort((a, q) => q[1] - a[1]).map((q) => q[0] + ' ' + Math.round(q[1] / tot * 100) + '%').join(' • ') + ' • แพลงก์ตอนรวม ' + Pt.toFixed(2) + ' มก.C/ล.';
    const lm = x.isC && state.cfg && state.cfg.cnFlow && state.cfg.cnFlow.lim;
    if (lm && Pt > 0.02) {
      const fs = [['แสง', lm.L], ['ไนโตรเจน', lm.N], ['ฟอสฟอรัส', lm.P], ['pH', lm.pH], ['อุณหภูมิ', lm.T]], w = fs.slice().sort((a, q) => a[1] - q[1])[0];
      t += '\n🌱 ตัวคูณการโตของแพลงก์ตอน (100% = ไม่ถูกจำกัด): ' + fs.map((q) => q[0] + ' ' + Math.round(q[1] * 100) + '%').join(' • ') + ' → ตัวที่จำกัดสุดตอนนี้: ' + w[0] + ' • สุทธิ ' + (lm.net >= 0 ? '+' : '') + (lm.net * 100).toFixed(0) + '%/วัน (ถูกกิน ' + (lm.graz * 100).toFixed(0) + '% • ตาย/จม ' + (lm.mort * 100).toFixed(0) + '%)';
    } else if (Pt <= 0.02) t += '\nแพลงก์ตอนเกือบหมดบ่อ — ถ้าอยากให้กลับมาต้องมีธาตุอาหาร (N, P) pH 7.5–9 และแสงพอ';
    return t;
  }
  function pcAdjSync(key) {
    const x = key === 'secchi' ? pcCtx() : null, box = $('pcAdj'); box.hidden = !(key === 'secchi' && (state.pond === 'culture' || state.pond === 'reservoir')); if (box.hidden) return;
    if (!$('pcTarget').dataset.pk || $('pcTarget').dataset.pk !== state.pond) { $('pcTarget').dataset.pk = state.pond; $('pcTarget').value = x ? Math.max(10, Math.min(45, Math.round(x.vw.secchiRaw * 0.5))) : 40; }
    $('pcPlan').textContent = pcPlan().msg; $('pcDiag').textContent = pcDiagText(x); $('pcApply').disabled = !pcPlan().ok;
  }
  setInterval(() => { if (!$('pcAdj').hidden) $('pcDiag').textContent = pcDiagText(pcCtx()); }, 2000);
  $('pcTarget').addEventListener('input', () => pcAdjSync('secchi')); $('pcMode').addEventListener('change', () => pcAdjSync('secchi'));
  $('pcApply').addEventListener('click', () => {
    const pl = pcPlan(), x = pcCtx(); if (!pl.ok || !x) { toast(pl.msg); return; } const b = x.b, f = 1000 / x.V;
    if (pl.mode === 'dye') b.dye = (b.dye || 0) + pl.dKd;
    else { if (pl.gUrea > 0) b.urea = (b.urea || 0) + pl.gUrea * 0.46 * f; if (pl.gP > 0) b.po4 += pl.gP * f; }
    toast(pl.mode === 'dye' ? '🎨 เติมสีน้ำเทียมแล้ว' : '🌱 ใส่ปุ๋ยเร่งแพลงก์ตอนแล้ว — รอให้บาน'); refreshSim(); drawParamChart('secchi');
  });
  $('pcClose').addEventListener('click', () => { $('pcBox').hidden = true; pcKey = null; });
  $('pcBox').addEventListener('click', (e) => { if (e.target === $('pcBox')) { $('pcBox').hidden = true; pcKey = null; } });
  setInterval(() => { if (pcKey && !$('pcBox').hidden) drawParamChart(pcKey); }, 2000);
  // ===== สมุดบันทึก (เจ้าของสั่ง 2026-12-02): บันทึกค่าน้ำ 06:00 และ 18:00 ทุกวัน + อาหารที่ให้รวมต่อวัน (ตัดรอบวันที่ 00:00) + อาหารสะสมตั้งแต่วันเตรียมน้ำ =====
  // เก็บใน state.cfg.journal (ไปกับเซฟ): w[วัน] = { am, pm } ค่าน้ำของบ่อเลี้ยง (ถ้ายังไม่มีน้ำใช้บ่อพัก) • f[วัน] = กก.อาหารที่ให้ในวันนั้น • base = อาหารที่ให้ไปแล้วก่อนเริ่มสมุด (เซฟเก่า) • next = เวลา (ชม.เกม) ของการบันทึกครั้งถัดไป
  // วัน 0 = วันเตรียมน้ำวันแรก (เกมเริ่ม 06:00); ถ้าเวลาเกมเดินข้ามจุดบันทึก (ความเร็วสูง) จะบันทึกค่า ณ ตอนนั้นแทน
  // jr(): เกมใหม่ (เพิ่งผ่านเลยเวลา 06:00 ไม่เกิน 1 ชม.) บันทึกรอบ 06:00 วันแรกทันที; เซฟเก่ากลางวัน เริ่มรอบถัดไป (ย้อนบันทึกไม่ได้)
  function jr() { const c = state.cfg; if (!c) return null; if (!c.journal) c.journal = { w: {}, f: {}, base: (state.cost && state.cost.feedKg) || 0, next: 6 + Math.max(0, Math.ceil(((6 * 3600 + state.simSec) / 3600 - 7) / 12)) * 12 }; return c.journal; }
  function jrFeed(kg) { const j = jr(); if (!j || !(kg > 0)) return; const d = Math.floor((6 * 3600 + state.simSec) / 86400); j.f[d] = (j.f[d] || 0) + kg; }
  function jrSnap() {
    const c = state.cfg; if (!window.Bio || !c || c.airT == null) return null; const pk = state.water > 0.05 ? 'culture' : c.reservoir.level > 0.05 ? 'reservoir' : null; if (!pk) return null;
    const sn = paramSnapshot(pk); if (!sn) return null; const r = { p: pk }; ['ph', 'alk', 'temp', 'ca', 'mg', 'sal', 'tan', 'no2', 'secchi', 'do'].forEach((k) => { r[k] = Math.round(sn[k] * 1000) / 1000; }); return r;
  }
  // ===== ไอคอนเตือนความเสี่ยงกุ้งตายยกบ่อ (เขียว/เหลือง/แดงกระพริบ) — เกณฑ์ผูกกับโมเดลกุ้ง: เหลือง = เริ่มกระทบการกิน/เครียด, แดง = ระดับที่ทำให้ตายจริงหรือเพิ่งตายหมู่ (ค่าประมาณของผู้พัฒนา)
  let riskLast = 0, riskKey = '', riskRes = null, riskW = null, riskSince = {};   // riskSince[คีย์] = เวลาเกม (วินาที) ที่เริ่มผิดปกติ — ให้เวลาแก้ไขก่อนขึ้นเตือน (เจ้าของสั่ง 2026-12-15: อัลคาไลน์ 36 ชม. • DO 6 ชม.)
  function riskEval() {
    const c = state.cfg, pop = state.pop; if (!c || !window.Bio || !c.bio || !c.wq || !(state.water > 0.05) || !pop || !(pop.alive > 0)) return null;
    const bk = wqBulk(), pH = wqPH(bk.alk, bk.ct, bk.sal), T = wTc(c), vw = Bio.view(c.bio, { T, pH, sal: bk.sal, depth: state.water }), R = [];
    const grace = (k, bad, hrs) => bad && state.simSec >= hrs * 3600;   /* เวลาแก้ไขนับจากเริ่มเกม (เจ้าของสั่ง 2026-12-15 "นับแต่เริ่ม") — พ้นช่วงแรกแล้วค่าผิดเมื่อไหร่ก็เตือนทันที */
    const add = (lv, t) => { R.push([lv, t]); }, no2Tol = bk.sal < 5 ? 0.4 : 2.0, tox = vw.tox || 0;
    const doGo = grace('do', vw.do < 3, 6);   /* DO ต่ำ: ให้เวลาแก้ 6 ชม. เกมก่อนขึ้นเตือน */
    if (!doGo) { /* ยังอยู่ในเวลาแก้ไข */ } else if (vw.do < 2) add(2, 'ออกซิเจนต่ำมาก DO ' + vw.do.toFixed(1) + ' มก./ล.'); else if (vw.do < 3) add(1, 'ออกซิเจนค่อนข้างต่ำ DO ' + vw.do.toFixed(1) + ' มก./ล.');
    { const tan = vw.tan || 0, at = window.Shrimp && Shrimp.ammTier ? Shrimp.ammTier(tan, vw.no2, bk.sal) : null;   // เกณฑ์ใหม่ตามกฎเจ้าของ 2026-12-15 (แอมโมเนียรวม TAN + ไนไตรท์ทนได้ = ความเค็ม÷2) แทน NH₃/ไนไตรท์เกณฑ์เดิม
      const tierOf = (eq) => (eq >= 4 ? 4 : eq >= 3 ? 3 : eq >= 2 ? 2 : eq >= 1.5 ? 1 : 0), TT = ['', 'ลอกคราบแข็งช้าลง 30% • กินลด 10%', 'กินลด 20%', 'กินลด 30% • พลังชีวิตลด 10%/วัน', 'กินลด 50%'];
      if (at) { const ta = tierOf(tan), tn = tierOf(1.5 * (vw.no2 || 0) / at.tol); if (grace('tan', ta > 0, 72)) add(ta >= 2 ? 2 : 1, 'แอมโมเนียรวม TAN ' + tan.toFixed(2) + ' มก./ล. (ระดับ ' + ta + ') — ' + TT[ta]); if (tn > 0) add(tn >= 2 ? 2 : 1, 'ไนไตรท์ ' + (vw.no2 || 0).toFixed(2) + ' มก./ล. เกินที่ทนได้ ' + at.tol.toFixed(1) + ' (ระดับ ' + tn + ') — ' + TT[tn]); if ((vw.nh3 || 0) >= 0.1) add((vw.nh3 || 0) >= 0.3 ? 2 : 1, 'แอมโมเนียพิษ NH₃ ' + vw.nh3.toFixed(2) + ' มก./ล. — กุ้งลอกคราบทยอยตาย ลดอาหาร/ถ่ายน้ำ'); if (tan >= 5) add(2, 'แอมโมเนียวิกฤตระดับ 4 (TAN ' + tan.toFixed(2) + ') — กุ้งตายฉับพลัน'); } }
    if (!grace('ph', pH < 7 || pH > 8.8, 24)) { /* pH: ให้เวลาแก้ 24 ชม.เกมก่อนขึ้นเตือน */ } else if (pH < 7 || pH > 9.3) add(2, 'pH อันตราย ' + pH.toFixed(2)); else if (pH > 8.8) add(1, 'pH นอกช่วงเหมาะ ' + pH.toFixed(2));
    { const alkMg = bk.alk * 50000; if (grace('alk', alkMg < 70, 36)) add(1, 'อัลคาไลน์ต่ำกว่า 70 มก./ล. (ตอนนี้ ' + alkMg.toFixed(0) + ') — น้ำบัฟเฟอร์น้อย pH แกว่งง่าย ควรเสริมด่าง (เบกกิ้งโซดา/ปูนมาร์ล/โดโลไมท์)'); }   /* เจ้าของสั่ง 2026-12-15 */
    if (vw.secchi > 80) add(1, 'น้ำใสเกินไป ความขุ่นใส ' + vw.secchi.toFixed(0) + ' ซม. (เกิน 80) — แพลงก์ตอนน้อย ควรทำสีน้ำ');   /* เจ้าของสั่ง 2026-12-23: เตือนเฉพาะหลังปล่อยกุ้ง (riskEval ทำงานเมื่อมีกุ้งเท่านั้น) */
    if (T > 35 || T < 14) add(2, 'น้ำ' + (T > 35 ? 'ร้อน' : 'เย็น') + 'จัด ' + T.toFixed(1) + ' °C');   /* เลิกเตือนสีเหลือง "อุณหภูมิเริ่มผิดปกติ" (33–35 / 14–18 °C) — เจ้าของสั่ง 2026-12-15 ; เตือนแดงเฉพาะร้อน/เย็นจัด */
    if (tox > 0.3) add(2, 'สารเคมีตกค้างพิษสูง (ดัชนี ' + tox.toFixed(2) + ')'); else if (tox > 0.05) add(1, 'มีสารเคมีตกค้าง (ดัชนี ' + tox.toFixed(2) + ')');
    if (pop.mass && pop.mass.s != null && state.simSec - pop.mass.s < 6 * 3600) add(2, 'เพิ่งเกิดกุ้งตายหมู่ ' + Math.round(pop.mass.dead).toLocaleString('th-TH') + ' ตัว/ชม. (' + pop.mass.at + ')');
    { const fs = feedSz(), now = Date.now(); if (fs && fs.d > 0 && window.Shrimp) {
        if (!riskW || now - riskW.t > 5000) { const ws = Shrimp.sampleWeigh(pop, 300, 11); let m = 0; ws.forEach((x) => { m += x; }); riskW = { t: now, ws, mean: ws.length ? m / ws.length : 0 }; }
        const dk = 0.03 * Math.pow(fs.d, 3), n = riskW.ws.length; if (n) { let small = 0; riskW.ws.forEach((x) => { if (x < dk) small++; }); const fr = small / n;
          const msg = 'อาหารเบอร์ ' + fs.k + ' (เม็ด ' + fs.d + ' มม.) ใหญ่เกินปากกุ้ง — กุ้งต้องหนักอย่างน้อย ' + dk.toFixed(2) + ' ก. แต่เฉลี่ย ' + riskW.mean.toFixed(2) + ' ก. (' + Math.round(fr * 100) + '% ของกุ้งกินได้น้อยมาก)';
          if (fr >= 0.6) add(2, msg); else if (fr >= 0.2) add(1, msg); } } }
    // (เจ้าของสั่ง 2026-12-17: ตัดการเตือนของบ่อพักออก — เตือนเฉพาะบ่อเลี้ยง)
    let lv = 0; R.forEach((r) => { if (r[0] > lv) lv = r[0]; }); return { lv, R };
  }
  const alertKeyOf = (t) => (/^ออกซิเจน/.test(t) ? 'do' : /^แอมโมเนีย/.test(t) ? 'tan' : /^ไนไตรท์/.test(t) ? 'no2' : /^pH/.test(t) ? 'ph' : /^อัลคาไลน์/.test(t) ? 'alk' : /^น้ำใสเกินไป/.test(t) ? 'secchi' : /^น้ำ(ร้อน|เย็น)/.test(t) ? 'temp' : /^(มี)?สารเคมี/.test(t) ? 'tox' : /^เพิ่งเกิดกุ้งตาย/.test(t) ? 'mass' : /^อาหารเบอร์/.test(t) ? 'feed' : 'other');
  function riskRender() {
    { const ks = {}; ((riskRes && riskRes.R) || []).forEach((q) => { const k = alertKeyOf(q[1]); ks[k] = Math.max(ks[k] || 0, q[0]); }); window.__alertKeys = window.__hvNoAlert ? {} : ks; try { edgeRUpd(); } catch (e) { /* ข้าม */ } try { if (window.__clickSound) window.__clickSound.watch(window.__alertKeys); } catch (e) { /* ข้าม */ } }
    const b = $('p3Alert'); if (!b) return; const PANEL = { do: 1, tan: 1, no2: 1, ph: 1, alk: 1, temp: 1, secchi: 1 };   /* ค่าที่ช่องในแผง "น้ำ" กระพริบเตือนอยู่แล้ว ไม่ต้องขึ้นไอคอน ! ซ้ำ (เจ้าของสั่ง 2026-12-20) */
    const rest = window.__hvNoAlert || !riskRes ? [] : riskRes.R.filter((q) => !PANEL[alertKeyOf(q[1])]); const r = rest.length ? { R: rest, lv: Math.max(...rest.map((q) => q[0])) } : null;   // โหมดจับ: ค่าน้ำหยุดคำนวณแล้ว ไม่ต้องเตือน
    if (!r) { b.hidden = true; $('p3AlertBox').hidden = true; return; }
    if (r.lv === 0) { b.hidden = true; $('p3AlertBox').hidden = true; return; }   // ปกติ = ไม่แสดงไอคอนเตือน (เจ้าของสั่ง 2026-12-17)
    b.hidden = false; b.className = 'p3alert lv' + r.lv; b.textContent = '!';
    const box = $('p3AlertBox'); if (box.hidden) return; box.textContent = '';
    const t = document.createElement('div'); t.className = 'al-t'; t.textContent = r.lv === 2 ? '🔴 อันตราย — เสี่ยงกุ้งตายยกบ่อ' : r.lv === 1 ? '🟡 เฝ้าระวัง' : '🟢 ปกติ ไม่พบความเสี่ยง'; box.appendChild(t);
    const PR = (t0) => { const t = t0.replace(/^บ่อพัก — /, ''); return (/^ออกซิเจน/.test(t) ? 0 : /^แอมโมเนีย/.test(t) ? 1 : /^ไนไตรท์/.test(t) ? 2 : /^pH/.test(t) ? 3 : /^อัลคาไลน์/.test(t) ? 4   : 5); };   /* เรียงตามความเร็วในการแก้: DO(เปิดเครื่องตีน้ำ) → TAN → ไนไตรท์ → pH → อัลคาไลน์ → อื่นๆ (เจ้าของสั่ง 2026-12-15) */
    r.R.sort((x, y) => PR(x[1]) - PR(y[1]) || y[0] - x[0]).forEach((q) => { const d = document.createElement('div'); d.className = 'al-r' + q[0]; d.textContent = '• ' + q[1]; box.appendChild(d); });
  }
  /* ค่าน้ำที่เพิ่งเริ่มเตือน ส่งให้เพื่อนเห็นในแถบกิจกรรม (เจ้าของสั่ง 2026-12-24) ; ค่าเดิมไม่ส่งซ้ำภายใน 10 นาทีจริง ยกเว้นขึ้นจากเหลืองเป็นแดง */
  const alertSent = {};
  function alertAct() {
    if (window.__spectate || window.__hvNoAlert || !riskRes) return;
    riskRes.R.forEach((q) => { const k = alertKeyOf(q[1]); if (!/^(do|tan|no2|ph|alk|secchi|temp|tox)$/.test(k)) return; const s = alertSent[k], now = Date.now(); if (s && now - s.at < 600000 && q[0] <= s.lv) return; alertSent[k] = { at: now, lv: q[0] }; noteAct((q[0] >= 2 ? '🔴 ' : '🟡 ') + q[1].split(' — ')[0]); });
  }
  /* ความเสี่ยงของค่าน้ำ (waterrisk.js) คิดจาก "วันที่ข้อมูลครบ" เท่านั้น (เจ้าของสั่ง 2026-12-29) : pH อุณหภูมิ อัลคาไลน์ Ca Mg ความเค็ม อายุ ทั้งรอบเช้า 07:00 และเย็น 17:00 ของวันเดียวกัน ; ขึ้นวันใหม่จึงย้ายเป็นผลที่แสดง (cfg.riskDone) */
  const riskDay = () => Math.floor((6 * 3600 + (state.simSec || 0)) / 86400);
  function phSample() {
    const c = state.cfg, pop = state.pop; if (!c || !c.wq || window.__spectate || !pop || !(pop.alive > 0) || !(state.water > 0.05)) return;
    const d = riskDay(), t0 = pop.t0 || 0, h = ((6 * 3600 + (state.simSec || 0)) % 86400) / 3600;
    let n = c.riskNow;
    if (n && (n.d !== d || n.t0 !== t0)) { if (n.t0 === t0 && n.am && n.pm) c.riskDone = n; n = null; }
    if (!n) n = c.riskNow = { d, t0 };
    const tw = wTc(c); if (n.tmax == null || tw > n.tmax) n.tmax = tw;   /* อุณหภูมิน้ำสูงสุดของวัน จดตลอดวัน (เจ้าของสั่ง 2026-12-29) */
    const k = h >= 7 && h < 8 ? 'am' : h >= 17 && h < 18 ? 'pm' : null; if (!k || n[k]) return;   /* จดครั้งเดียวตอน 07:00 และ 17:00 */
    const bk = wqBulk(); n[k] = { ph: Math.round(pondPH() * 100) / 100, temp: wTc(c), alk: bk.alk * 50000, ca: bk.ca, mg: bk.mg, sal: bk.sal, age: Math.max(0, Math.floor((state.simSec - t0) / 86400)) };
  }
  window.__riskIn = () => {
    const c = state.cfg, pop = state.pop; if (!c || !c.wq || !(state.water > 0.05) || !pop || !(pop.alive > 0)) return null;
    const r = c.riskDone; return r && r.t0 === (pop.t0 || 0) && typeof r.am === 'object' ? r : { wait: true };
  };
  function riskTick(force) {
    phSample();
    const now = Date.now(); if (!force && now - riskLast < 1000) return; riskLast = now; riskRes = riskEval(); alertAct();
    const k = riskRes ? riskRes.lv + '|' + riskRes.R.map((q) => q[1]).join(';') : ''; if (k === riskKey && !force) return; riskKey = k; riskRender();
  }
  { const ab = $('p3Alert'); if (ab) ab.addEventListener('click', () => { const bx = $('p3AlertBox'); bx.hidden = !bx.hidden; riskTick(true); }); }
  window.__riskTick = riskTick;
  // ===== ป๊อปอัปแจ้งเตือน (แตะช่องค่าที่กระพริบ): ค่าตอนนี้ + มาตรฐาน + ถ้าไม่แก้จะเกิดอะไร + วิธีแก้ + ปุ่ม รับทราบ (เจ้าของสั่ง 2026-12-17) =====
  function alertInfo(key) {
    const c = state.cfg, bk = wqBulk(), pH = wqPH(bk.alk, bk.ct, bk.sal), T = wTc(c), vw = Bio.view(c.bio, { T, pH, sal: bk.sal, depth: state.water }), sal = bk.sal;
    const tanLim = sal < 5 ? 0.5 : sal <= 10 ? 1 : sal <= 15 ? 2 : 5, noLim = sal < 5 ? 0.3 : sal <= 10 ? 0.5 : sal <= 15 ? 2 : 5, tol = Math.max(2, sal / 2), fm = (n, d) => Number(n).toFixed(d);
    const TIER = ['', 'ระดับ 1: ลอกคราบแข็งช้าลง 30% • กินลด 10%', 'ระดับ 2: กินลด 20%', 'ระดับ 3: กินลด 30% • พลังชีวิตลด 10%/วัน', 'ระดับ 4: กินลด 50% • กุ้งทรุดโทรมหนัก'];
    const I = {
      do: { n: 'ออกซิเจนละลายน้ำ (DO)', now: fm(vw.do, 1) + ' มก./ล.', std: ['ควรอยู่ตั้งแต่ 4 มก./ล. ขึ้นไป', 'เกมเตือนเหลืองเมื่อต่ำกว่า 3 • แดงเมื่อต่ำกว่า 2'], bad: ['ต่ำกว่า 3: กุ้งเครียด กินอาหารลดลง โตช้าลง', 'ต่ำกว่า 2: กุ้งลอยหัวริมบ่อ ตายหมู่ได้ภายในไม่กี่ชั่วโมง โดยเฉพาะช่วงเช้ามืด'], fix: ['เปิดเครื่องตีน้ำเพิ่ม/ย้ายให้ครอบคลุมจุดที่กุ้งอยู่', 'ลดหรืองดอาหารชั่วคราว', 'ถ่ายน้ำใหม่ที่ออกซิเจนสูงกว่า', 'หยุดใส่กากน้ำตาล/ปุ๋ยที่ทำให้แบคทีเรียแย่งออกซิเจน'] },
      tan: { n: 'แอมโมเนียรวม (TAN)', now: fm(vw.tan, 2) + ' มก./ล.', std: ['ใบตรวจ CPF: ความเค็มตอนนี้ ' + fm(sal, 1) + ' ppt → ไม่ควรเกิน ' + tanLim + ' มก./ล. (เค็ม <5 ≤0.5 • 5–10 ≤1 • 11–15 ≤2 • >15 ≤5)', 'เกมเริ่มกระทบกุ้งเมื่อ TAN ถึง 1.5 มก./ล.'], bad: [TIER[1], TIER[2] + ' (เมื่อ ≥ 2)', TIER[3] + ' (เมื่อ ≥ 3)', 'pH สูงขึ้น แอมโมเนียยิ่งเป็นพิษ (สัดส่วน NH₃ เพิ่ม)'], fix: ['ลดหรืองดอาหาร 1–2 มื้อ', 'ตีน้ำเพิ่ม (ช่วยระเหย NH₃ และเติมออกซิเจนให้แบคทีเรียกำจัด)', 'ถ่ายน้ำบางส่วน', 'ใส่จุลินทรีย์ไนตริไฟเออร์ / กากน้ำตาล (ไบโอฟล็อก) ผ่านถังผสม'] },
      no2: { n: 'ไนไตรท์ (NO₂)', now: fm(vw.no2, 3) + ' มก./ล.', std: ['ใบตรวจ CPF: เค็ม ' + fm(sal, 1) + ' ppt → ไม่ควรเกิน ' + noLim + ' มก./ล. (เค็ม <5 ≤0.3 • 5–10 ≤0.5 • 11–15 ≤2 • >15 ≤5)', 'เกม: ทนได้ ≈ ' + fm(tol, 1) + ' มก./ล. (ความเค็ม ÷ 2 ขั้นต่ำ 2)'], bad: ['ไนไตรท์เกินที่ทนได้ → กุ้งกินลด ลอกคราบแข็ง/ตาย ตามระดับ:', TIER[1], TIER[2], TIER[3]], fix: ['ถ่ายน้ำบางส่วน (ลดไนไตรท์ตรงๆ)', 'ตีน้ำเพิ่ม (ไนตริฟิเคชันต้องออกซิเจน)', 'ลดอาหาร', 'ใส่จุลินทรีย์ไนตริไฟเออร์ตัวที่ 2 / เพิ่มความเค็มตามที่กุ้งรับได้ (คลอไรด์ลดพิษไนไตรท์)'] },
      ph: { n: 'pH', now: fm(pH, 2), std: ['ใบตรวจ CPF: 7.8 – 8.5', 'เกมเตือนเหลืองเมื่อสูงกว่า 8.8 • แดงเมื่อต่ำกว่า 7.0 หรือสูงกว่า 9.3'], bad: ['pH สูง: แอมโมเนียเป็นพิษมากขึ้น กุ้งเครียด ลอกคราบยาก', 'pH ต่ำ: กุ้งเครียด เปลือกนิ่ม กินลด', 'ถ้าเกินระดับแดง: ตายหมู่ได้'], fix: ['pH สูง: ถ่ายน้ำ ลดแสง/แพลงก์ตอน ใส่กากน้ำตาล/กรดมะนาวตามความเหมาะสม', 'pH ต่ำ: ใส่ปูนมาร์ล/โดโลไมท์/เบกกิ้งโซดา (เพิ่มอัลคาไลน์)', 'ตีน้ำช่วยปรับสมดุล CO₂'] },
      alk: { n: 'อัลคาไลน์', now: Math.round(bk.alk * 50000) + ' มก./ล.', std: ['ใบตรวจ CPF: ไม่ต่ำกว่า 120 มก./ล.', 'เกมเตือนเหลืองเมื่อต่ำกว่า 70'], bad: ['pH แกว่งแรง (ตกหนักกลางคืน) กุ้งเครียด ลอกคราบยาก', 'น้ำบัฟเฟอร์น้อย ปูน/สารที่ใส่ทำให้ pH เปลี่ยนเร็ว'], fix: ['ใส่เบกกิ้งโซดา / ปูนมาร์ล / โดโลไมท์ ผ่านถังผสม', 'หลีกเลี่ยงกรดและสารที่กินด่างมาก'] },
      secchi: { n: 'ความขุ่นใส (น้ำใสเกินไป)', now: Math.round(vw.secchi) + ' ซม.', std: ['ช่วงเหมาะกับกุ้ง 35 – 45 ซม.', 'เกมเตือนเหลืองเมื่อเกิน 80 ซม. (หลังปล่อยกุ้ง)'], bad: ['แพลงก์ตอนน้อย ออกซิเจนจากแสงแดดน้อย น้ำแกว่งง่าย', 'แสงลงถึงก้นบ่อ เกิดขี้แดด/ตะไคร่พื้นบ่อ กุ้งเครียด'], fix: ['ทำสีน้ำ: ใส่ปุ๋ย/กากน้ำตาล/จุลินทรีย์ ผ่านถังผสม', 'ลดการถ่ายน้ำจนกว่าสีน้ำจะขึ้น'] },
      temp: { n: 'อุณหภูมิน้ำ', now: fm(T, 1) + ' °C', std: ['ช่วงเหมาะ 28 – 31 °C', 'เกมเตือนแดงเมื่อสูงกว่า 35 หรือต่ำกว่า 14'], bad: ['ร้อนจัด: ออกซิเจนละลายน้อยลง กุ้งใช้ออกซิเจนมากขึ้น ตายหมู่ได้', 'เย็นจัด: กุ้งไม่กิน โตช้า'], fix: ['ร้อน: ตีน้ำเพิ่ม เติมน้ำเย็นกว่า ลดอาหาร', 'เย็น: ลดอาหาร รอแดด'] },
      tox: { n: 'สารเคมีตกค้าง', now: 'มีตกค้างในน้ำ', std: ['ควรไม่มีสารเคมีพิษตกค้างก่อนปล่อยกุ้ง/ระหว่างเลี้ยง'], bad: ['กุ้งเครียด กินลด ตายได้ถ้าเข้มข้นสูง'], fix: ['รอให้สลาย / ตีน้ำ / ถ่ายน้ำ', 'หยุดใส่สารเคมีเพิ่ม'] },
      mass: { n: 'กุ้งตายหมู่', now: 'เพิ่งเกิดเหตุ', std: ['ปกติควรไม่มีกุ้งตายเป็นจำนวนมาก'], bad: ['ซากกุ้งเน่า ทำให้แอมโมเนียและออกซิเจนแย่ลงต่อ'], fix: ['หาสาเหตุ (DO, แอมโมเนีย/ไนไตรท์, pH)', 'ดูดซากออก / ถ่ายน้ำ / ลดอาหาร'] },
      feed: { n: 'ขนาดอาหารไม่เหมาะกับปากกุ้ง', now: '', std: ['เม็ดอาหารต้องเล็กพอให้กุ้งกินได้'], bad: ['กุ้งกินน้อย โตช้า อาหารเหลือเน่าทำให้น้ำเสีย'], fix: ['เปลี่ยนเบอร์อาหารให้เล็กลง'] }
    };
    return I[key] || { n: 'การแจ้งเตือน', now: '', std: [], bad: [], fix: [] };
  }
  /* ผงออกซิเจน (เจ้าของสั่ง 2026-12-28) : ตอน DO เตือน แตะช่อง DO → ใส่ → คนเดินหว่านรอบบ่อเอง 1 รอบ (เวลาจริง ~24 วิ ทำงานแม้หยุดเวลา) • DO ค่อยๆ บวกรวม 1.5 • 250 บาท/รอบ */
  const OXY_BAHT = 250, OXY_DO = 1.5, OXY_SEC = 24;
  let oxyRoute = null, oxyT = 0;
  function oxyStart() {
    const c = state.cfg; if (!c || !c.bio || window.__spectate || c.oxy) return; if (!(state.water > 0.05)) { toast('บ่อไม่มีน้ำ'); return; }
    c.oxy = { p: 0 }; oxyRoute = null; oxyT = 0; state.cost.otherBaht = (state.cost.otherBaht || 0) + OXY_BAHT; log('💨 ใส่ผงออกซิเจน 1 รอบ = ' + OXY_BAHT + ' บาท'); toast('💨 กำลังหว่านผงออกซิเจนรอบบ่อ'); if (window.__vehSaved) window.__vehSaved();
  }
  setInterval(() => {
    const c = state.cfg, x = c && c.oxy, now = performance.now(), dt = oxyT ? Math.min(0.25, (now - oxyT) / 1000) : 0; oxyT = now;
    if (!x || !state.started || window.__spectate || document.hidden) { window.__oxyWalk = null; return; }
    const dp = Math.min(1 - x.p, dt / OXY_SEC); x.p += dp; if (Math.floor(x.p * 24) !== Math.floor((x.p - dp) * 24)) updateParams();   /* ตัวเลข DO ขยับแม้หยุดเวลา */
    if (c.bio && window.Bio && state.water > 0.05) c.bio.do = Math.min(c.bio.do + OXY_DO * dp, Math.max(c.bio.do, Bio.DOsat(wTc(c), wqBulk().sal) * 1.6));
    if (!oxyRoute || oxyRoute.c !== c || oxyRoute.pts.length < 2) oxyRoute = { c, pts: window.__p3BoatRoute ? window.__p3BoatRoute(['A', 'B', 'C', 'D'], -1.5) : [] };
    const r = oxyRoute.pts; if (r.length > 1) { let total = 0; const L = r.map((p, i) => { const q = r[(i + 1) % r.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]); total += d; return d; }); let s = x.p * total, i = 0; while (i < r.length - 1 && s > L[i]) { s -= L[i]; i++; } const p = r[i], q = r[(i + 1) % r.length], f = L[i] ? Math.min(1, s / L[i]) : 0; window.__oxyWalk = { x: p[0] + (q[0] - p[0]) * f, z: p[1] + (q[1] - p[1]) * f }; }
    if (x.p >= 1 - 1e-6) { c.oxy = null; window.__oxyWalk = null; updateParams(); toast('✅ หว่านผงออกซิเจนครบรอบ — DO +' + OXY_DO); if (window.__vehSaved) window.__vehSaved(); }
  }, 100);
  function openAlertPopup(key) {
    if (!state.cfg || !state.cfg.bio || !window.Bio) return; const I = alertInfo(key); let o = document.getElementById('alPop'); if (o) o.remove();
    o = document.createElement('div'); o.id = 'alPop'; o.className = 'al-pop'; const box = document.createElement('div'); box.className = 'al-pop-box';
    const h = document.createElement('div'); h.className = 'al-pop-h'; h.textContent = '⚠️ ' + I.n + (I.now ? ' — ตอนนี้ ' + I.now : ''); box.appendChild(h);
    const sec = (t, arr, cls) => { if (!arr.length) return; const d = document.createElement('div'); d.className = 'al-pop-s ' + (cls || ''); const b = document.createElement('b'); b.textContent = t; d.appendChild(b); arr.forEach((x) => { const p = document.createElement('div'); p.textContent = '• ' + x; d.appendChild(p); }); box.appendChild(d); };
    sec('📏 มาตรฐาน', I.std); if (key === 'alk' && window.__simAdmin) { const L = state.cfg.alkLog || {}, names = [['nit', 'แบคทีเรียเปลี่ยนแอมโมเนีย'], ['phy', 'แพลงก์ตอนพืช'], ['shr', 'กุ้งดึงแร่ธาตุ'], ['rain', 'ฝนเจือจาง']], txt = (m) => (m ? names.map((n) => n[1] + ' ' + ((m[n[0]] || 0) > 0 ? '+' : '') + (m[n[0]] || 0).toFixed(1)).join(' • ') : 'ยังไม่มีข้อมูล'); sec('🧪 (แอดมิน) วันนี้อัลคาไลน์เปลี่ยนจาก (มก./ล.)', [txt(L.cur)]); sec('🧪 (แอดมิน) เมื่อวาน', [txt(L.prev)]); } sec('🔥 ถ้าไม่แก้ไข จะเกิดอะไร', I.bad, 'bad'); sec('🛠️ วิธีแก้ที่ทำได้ในเกม', I.fix, 'fix');
    const nt = document.createElement('div'); nt.className = 'al-pop-n'; nt.textContent = 'ช่องค่านี้จะหยุดกระพริบเองเมื่อค่ากลับมาปกติ'; box.appendChild(nt);
    if (key === 'do' && !window.__spectate) { const ox = document.createElement('button'); ox.type = 'button'; ox.className = 'btn al-pop-ok'; ox.style.marginBottom = '6px'; ox.disabled = !!state.cfg.oxy; ox.textContent = state.cfg.oxy ? '💨 กำลังหว่านผงออกซิเจน…' : '💨 ใส่ผงออกซิเจน (' + OXY_BAHT + ' บาท/รอบ • DO +' + OXY_DO + ')'; ox.addEventListener('click', () => { o.remove(); $('pcClose').click(); oxyStart(); }); box.appendChild(ox); }
    const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'btn al-pop-ok'; bt.textContent = '✓ รับทราบ'; bt.addEventListener('click', () => o.remove()); box.appendChild(bt); o.appendChild(box); o.addEventListener('click', (e) => { if (e.target === o) o.remove(); }); ($('stage') || document.body).appendChild(o);
  }
  { const pb = $('params'); if (pb) pb.addEventListener('click', (e) => { const d = e.target.closest('.param'); if (d && (d.classList.contains('warn1') || d.classList.contains('warn2'))) openAlertPopup(d.dataset.key); }); }
  function jrTick() {
    const j = jr(); if (!j) return; const hrs = (6 * 3600 + state.simSec) / 3600; let g = 0;
    while (hrs >= j.next && g++ < 100) { const d = Math.floor(j.next / 24), slot = (j.next % 24) === 6 ? 'am' : 'pm'; (j.w[d] || (j.w[d] = {}))[slot] = jrSnap() || { p: null }; j.next += 12; }
  }
  function jrWaterText(r) {
    if (r === undefined) return 'ยังไม่ถึงเวลา'; if (!r || !r.p) return 'ยังไม่มีน้ำในบ่อ'; const f = (n, d) => Number(n).toFixed(d);
    return (r.p === 'reservoir' ? '[บ่อพัก] ' : '') + 'pH ' + f(r.ph, 2) + ' • ด่าง ' + f(r.alk, 0) + ' • ' + f(r.temp, 1) + ' °C • Ca ' + f(r.ca, 0) + ' • Mg ' + f(r.mg, 0) + ' • เค็ม ' + f(r.sal, 1) + ' • TAN ' + f(r.tan, 2) + ' • NO₂ ' + f(r.no2, 3) + ' • ใส ' + f(r.secchi, 0) + ' ซม. • DO ' + f(r.do, 1);
  }
  // ===== บัญชีธาตุ C-H-O-N ที่ใส่เข้าบ่อ (เจ้าของสั่ง 2026-12-03: "สิ่งที่เราต้องเพิ่มคือความเป็น C H O N ในระบบ") =====
  // นับจากสูตรเคมีจริงของสารที่ใส่ผ่านถังผสม/ถังหมัก (ตอนปล่อยลงบ่อ) — กากน้ำตาลใช้ค่าคาร์บอน 0.31 ก./ก. ที่เกมตั้งไว้แล้ว แล้วสัดส่วน H/O ตามซูโครส; NPK ใช้ N 16% ตามชื่อสูตร; ปูนก่อฉาบ/รำ ไม่มีสูตรแน่นอน → ไม่นับ (แจ้งในการ์ด)
  const ATM = { C: 12.011, H: 1.008, O: 15.999, N: 14.007, Ca: 40.078, Mg: 24.305, Na: 22.99, K: 39.098, S: 32.06, Cl: 35.45 };
  function parseFormula(f) {
    const s = String(f || '').replace(/[₀-₉]/g, (ch) => String(ch.charCodeAt(0) - 8320)); if (/[^A-Za-z0-9()·]/.test(s)) return null; const out = {};
    s.split('·').forEach((part) => {
      let lead = 1; const mm = part.match(/^(\d+)(.*)$/); if (mm) { lead = Number(mm[1]); part = mm[2]; }
      const stack = [{}]; let i = 0;
      while (i < part.length) {
        const ch = part[i];
        if (ch === '(') { stack.push({}); i++; }
        else if (ch === ')') { i++; let n = ''; while (/\d/.test(part[i] || '')) n += part[i++]; const top = stack.pop(), mul = n ? Number(n) : 1, par = stack[stack.length - 1]; Object.keys(top).forEach((k) => { par[k] = (par[k] || 0) + top[k] * mul; }); }
        else if (/[A-Z]/.test(ch)) { let el = ch; i++; if (/[a-z]/.test(part[i] || '')) el += part[i++]; let n = ''; while (/\d/.test(part[i] || '')) n += part[i++]; const top = stack[stack.length - 1]; top[el] = (top[el] || 0) + (n ? Number(n) : 1); }
        else return;
      }
      const base = stack[0]; Object.keys(base).forEach((k) => { out[k] = (out[k] || 0) + base[k] * lead; });
    });
    return out;
  }
  const _elemFrac = {};
  function elemFrac(id) {   // กรัมของ C/H/O/N ต่อกรัมสาร (false = ไม่รู้สูตร)
    if (_elemFrac[id] !== undefined) return _elemFrac[id]; let r = false;
    if (id === 'npk') r = { C: 0, H: 0, O: 0, N: 0.16 };
    else if (id === 'molasses') { const s = elemFrac('sugar'); if (s) { const k = 0.31 / s.C; r = { C: 0.31, H: k * s.H, O: k * s.O, N: 0 }; } }
    else { const m = CHEM_BY[id], e = m && parseFormula(m.f); if (e) { let M = 0; Object.keys(e).forEach((k) => { M += e[k] * (ATM[k] || 0); }); if (M > 0) r = { C: (e.C || 0) * ATM.C / M, H: (e.H || 0) * ATM.H / M, O: (e.O || 0) * ATM.O / M, N: (e.N || 0) * ATM.N / M }; } }
    return (_elemFrac[id] = r);
  }
  // อาหารกุ้งคำนวณจากโปรตีนที่ผู้เล่นเลือก (เจ้าของสั่ง 2026-12-03): โปรตีน N = 16% (ที่มาของตัวคูณ 6.25), C/H/O ของโปรตีนค่าทั่วไป 53/7/23 (+S 1%), ไขมัน 8% = ไตรโอลีอิน C₅₇H₁₀₄O₆, ขี้เถ้า 11%, ความชื้น 10% = H₂O, ที่เหลือเป็นคาร์โบไฮเดรต (รวมเส้นใย) = แป้ง C₆H₁₀O₅ — ค่าไขมัน/ขี้เถ้า/ความชื้นเป็นค่ากลางจากอาหารกุ้งขาวเชิงพาณิชย์/งานวิจัย (ดู CLAUDE.md ต่อ 57)
  const FEED_FIX = { lipid: 8, ash: 11, moist: 10 }, PROT_EL = { C: 0.53, H: 0.07, O: 0.23, N: 0.16 }, _feedFrac = {};
  function feedElemFrac(prot) {
    prot = Math.round(Number(prot) || 38); if (_feedFrac[prot]) return _feedFrac[prot];
    const el = (f) => { const e = parseFormula(f); let M = 0; Object.keys(e).forEach((k) => { M += e[k] * (ATM[k] || 0); }); return { C: (e.C || 0) * ATM.C / M, H: (e.H || 0) * ATM.H / M, O: (e.O || 0) * ATM.O / M, N: 0 }; };
    const lip = el('C57H104O6'), carb = el('C6H10O5'), wat = el('H2O'), cp = prot / 100, lp = FEED_FIX.lipid / 100, mw = FEED_FIX.moist / 100, cb = Math.max(0, 1 - cp - lp - mw - FEED_FIX.ash / 100), r = { C: 0, H: 0, O: 0, N: 0 };
    ['C', 'H', 'O', 'N'].forEach((k) => { r[k] = cp * PROT_EL[k] + lp * (lip[k] || 0) + cb * (carb[k] || 0) + mw * (wat[k] || 0); });
    return (_feedFrac[prot] = r);
  }
  function elemAddFeed(kg) {
    const c = state.cfg; if (!c || !(kg > 0)) return; const e = c.elem || (c.elem = { by: {}, skip: {} }), fr = feedElemFrac(c.feed ? c.feed.protein : 38), b = e.by.feed || (e.by.feed = { kg: 0, C: 0, H: 0, O: 0, N: 0 });
    b.kg += kg; ['C', 'H', 'O', 'N'].forEach((k) => { b[k] += kg * 1000 * fr[k]; });
  }
  function elemAdd(id, kg) {
    const c = state.cfg; if (!c || !(kg > 0)) return; const e = c.elem || (c.elem = { by: {}, skip: {} }), fr = elemFrac(id);
    if (!fr) { e.skip[id] = (e.skip[id] || 0) + kg; return; }
    const b = e.by[id] || (e.by[id] = { kg: 0, C: 0, H: 0, O: 0, N: 0 }); b.kg += kg; ['C', 'H', 'O', 'N'].forEach((k) => { b[k] += kg * 1000 * fr[k]; });
  }
  function elemCard(box) {
    const e = state.cfg && state.cfg.elem; const card = document.createElement('div'); card.className = 'jr-card'; const h = document.createElement('div'); h.className = 'jr-h'; h.textContent = '🧬 ธาตุ C-H-O-N ที่ใส่เข้าบ่อ (สะสม)'; card.appendChild(h);
    const line = (txt) => { const d = document.createElement('div'); d.className = 'tiny'; d.textContent = txt; card.appendChild(d); };
    if (!e || !Object.keys(e.by).length) { line('ยังไม่มีสารที่ใส่ผ่านถังผสม/ถังหมักลงบ่อ'); }
    else {
      const tot = { C: 0, H: 0, O: 0, N: 0 }; Object.keys(e.by).forEach((id) => { ['C', 'H', 'O', 'N'].forEach((k) => { tot[k] += e.by[id][k]; }); });
      const f = (g) => (g >= 1000 ? (g / 1000).toFixed(2) + ' กก.' : g.toFixed(0) + ' ก.');
      line('รวม: C ' + f(tot.C) + ' • H ' + f(tot.H) + ' • O ' + f(tot.O) + ' • N ' + f(tot.N));
      Object.keys(e.by).forEach((id) => { const b = e.by[id], m = CHEM_BY[id]; line('• ' + (id === 'feed' ? 'อาหารกุ้งที่ตกลงบ่อ (คำนวณจากโปรตีน)' : m ? m.name : id) + ' ' + b.kg.toFixed(2) + ' กก. → C ' + f(b.C) + ' H ' + f(b.H) + ' O ' + f(b.O) + ' N ' + f(b.N)); });
    }
    const sk = e && e.skip ? Object.keys(e.skip) : []; line('นับเฉพาะสารที่ปล่อยจากถังลงบ่อ' + (sk.length ? ' • ยังไม่นับ (ไม่มีสูตรแน่นอน): ' + sk.map((id) => (CHEM_BY[id] ? CHEM_BY[id].name : id)).join(', ') : '') + ' • ยังไม่นับสารเคมีฆ่าเชื้อ • อาหาร: โปรตีน N 16% + ไขมัน 8% ขี้เถ้า 11% ความชื้น 10% ที่เหลือคาร์โบไฮเดรต (ค่ากลางประมาณ)');
    box.appendChild(card);
  }
  function renderJournal() {
    const box = $('jrList'); if (!box || !state.cfg) return; const j = jr(); box.textContent = ''; elemCard(box); const today = Math.floor((6 * 3600 + state.simSec) / 86400), stockDay = state.pop && state.pop.t0 != null ? Math.floor((6 * 3600 + state.pop.t0) / 86400) : null;
    /* สมุดบันทึกนับใหม่ทุกครอป (เจ้าของสั่ง 2026-12-27): เห็นเฉพาะวันของรอบปัจจุบัน (ตั้งแต่วันจับรอบก่อน) ; หลังปล่อยกุ้ง เลขวัน = อายุกุ้ง */
    const lg = state.cfg.harvestLog || [], from = lg.length ? Math.floor(lg[lg.length - 1].at / 86400) : null, age = stockDay != null ? Math.floor((state.simSec - state.pop.t0) / 86400) : null, mine = (d) => from == null || d >= from;
    const days = {}; Object.keys(j.w).forEach((k) => { days[k] = 1; }); Object.keys(j.f).forEach((k) => { days[k] = 1; }); days[today] = 1; const ds = Object.keys(days).map(Number).filter(mine).sort((a, b) => a - b), cum = {}; let run = from == null ? j.base || 0 : 0; ds.forEach((d) => { run += j.f[d] || 0; cum[d] = run; }); $('jrSum').textContent = 'บันทึกค่าน้ำ 06:00 และ 18:00 • อาหารรวมต่อวัน ตัดรอบ 00:00 • สะสมรอบนี้ = ' + run.toFixed(1) + ' กก.' + (from == null && j.base > 0.05 ? ' (ก่อนเริ่มสมุดนี้ ' + j.base.toFixed(1) + ' กก.)' : ''); const dayName = (d) => (stockDay != null && d >= stockDay ? (d === stockDay ? 'วันปล่อยกุ้ง 🦐' : 'อายุกุ้ง ' + Math.max(0, age - (today - d)) + ' วัน') : 'เตรียมน้ำ วันที่ ' + (d - (from == null ? ds[0] : from) + 1));
    ds.slice().reverse().forEach((d) => {
      const card = document.createElement('div'); card.className = 'jr-card' + (d === today ? ' now' : ''); const w = j.w[d] || {};
      const h = document.createElement('div'); h.className = 'jr-h'; h.textContent = dayName(d) + (d === today ? ' (วันนี้)' : ''); card.appendChild(h);
      [['am', '🌅 06:00'], ['pm', '🌇 18:00']].forEach(([k, lab]) => { const r = document.createElement('div'); r.className = 'jr-w'; const b = document.createElement('b'); b.textContent = lab + ' '; r.append(b, document.createTextNode(jrWaterText(w[k]))); card.appendChild(r); });
      const f = document.createElement('div'); f.className = 'jr-f'; f.textContent = '🍤 อาหารที่ให้' + (d === today ? 'วันนี้ (ถึงตอนนี้)' : 'วันนี้') + ' ' + (j.f[d] || 0).toFixed(1) + ' กก. • สะสม ' + cum[d].toFixed(1) + ' กก.'; card.appendChild(f); box.appendChild(card);
    });
  }
  $('jrClose').addEventListener('click', () => { $('journalBox').hidden = true; }); $('journalBox').addEventListener('click', (e) => { if (e.target === $('journalBox')) $('journalBox').hidden = true; });
  setInterval(() => { if (!$('journalBox').hidden) renderJournal(); }, 2000);
  // ===== กุ้งรายตัว (public/shrimp.js): ปล่อยกุ้ง • ประมวลผลเป็นชุด • ผลต่อน้ำ (O₂ แอมโมเนีย ขี้กุ้ง ซาก) • สรุป/สุ่มชั่ง =====
  function popGrid() { if (window.__p3Tick && !window.__p3ShrimpGrid()) window.__p3Tick(0); return window.__p3ShrimpGrid ? window.__p3ShrimpGrid() : null; }
  function ensurePop() {   // โหลดเกมที่มีกุ้ง: สร้างประชากรกลับจากตัวอย่างที่เซฟไว้เมื่อตารางพื้นบ่อพร้อม
    if (state.pop || !state.popSaved || !window.Shrimp || (state.water < 0.05 && !hvActive())) return !!state.pop; const g = popGrid(); if (!g) return false;
    state.pop = Shrimp.load(state.popSaved, g, 11); state.pop.slices = Math.max(1, Math.min(256, Math.ceil(state.pop.n / 1200))); /* ชิ้นละ ~1,200 ตัว (≈ 30 ms ต่อชิ้น) — เดิม 20,000 ตัว/ชิ้น ใช้ 300–600 ms ค้างเธรดหลักทำให้ภาพกระตุก */ state.pop.lastT.fill(state.simSec); state.pop.grid = g; state.popSaved = null; if (state.massSaved) { state.pop.mass = state.massSaved; state.massSaved = null; } state.pop.t0 = state.pop.t0 || 0; refreshSim(); return true;
  }
  const PL_TYPES = [['pl8', 'PL 8'], ['pl12', 'PL 12'], ['pl18', 'PL 18'], ['big', 'Big PL'], ['super', 'Super PL']];   // ชนิดลูกกุ้ง ; น้ำหนักเริ่มเกมอยู่หลังบ้านเท่านั้น ดึงจาก /api/sim/pl-weight ตอนเรียกรถ (เจ้าของสั่ง 2026-12-14 ไม่ให้เห็นค่าในหน้าเกม)
  function popEngineOn() { try { return !!(window.Shrimp && Shrimp.popAvailable && Shrimp.popAvailable()) && (localStorage.getItem('popEngine') === '1' || /[?&]pop=1/.test(location.search)); } catch (e) { return false; } }   // เครื่องยนต์กุ้งแบบค่าคาดหมาย (ทดลอง) — เปิดด้วย localStorage popEngine=1 หรือ ?pop=1 ; ค่าเริ่มต้น = เครื่องยนต์รายตัวเดิม
  function releaseShrimp(strain, n, spots, w0) {
    const c = state.cfg; if (!window.Shrimp || !c || !state.started) return; if (state.pop || state.stocked) { toast('บ่อนี้ปล่อยกุ้งแล้ว'); return; }
    if (state.water < 0.3) { toast('บ่อยังไม่มีน้ำพอ (อย่างน้อย 0.3 ม.) — สูบน้ำเข้าก่อน'); return; }
    const g = popGrid(); if (!g) { toast('ฉากบ่อยังไม่พร้อม — เปิดหน้า 3 มิติสักครู่แล้วลองใหม่'); return; }
    if (c.mission) { if ((c.harvestLog || []).length || (c.crops || []).length) { toast('มิสชั่นเลี้ยงได้รอบเดียว'); return; } if (strain !== c.mission.strain || Math.round(n) !== c.mission.stock) toast('มิสชั่นกำหนดสายพันธุ์และจำนวนปล่อยไว้แล้ว — ใช้ค่าของมิสชั่น'); strain = c.mission.strain; n = c.mission.stock; }
    const max = c.rai * 300000; n = Math.max(1000, Math.min(max, Math.round(n))); c.stock = n; c.shrimpStrain = strain;
    w0 = w0 > 0 ? w0 : 0.01; c.stockW0 = w0; c.partials = []; c.feedPondAtStock = c.feedPond || 0; c.wlog = []; if (window.__credit) window.__credit('stock', cropKey((c.harvestLog || []).length)); const p = Shrimp.create({ n, strain, w0, seed: (c.bseed || 1) + 77, grid: g, spots: spots || null, popEngine: popEngineOn() }); p.slices = Math.max(1, Math.min(256, Math.ceil(n / 1200))); p.lastT.fill(state.simSec); p.grid = g; p.t0 = state.simSec; state.pop = p; state.stocked = true; c.feedAtStock = state.cost.feedKg || 0; c.stockKg0 = n * w0 / 1000;   // อาหารที่ให้นับตั้งแต่วันปล่อยกุ้ง (ไว้คิด FCR/อาหารเหลือ)
    if (p.isPop) log('🌟 ใช้โหมด Full Management (เครื่องยนต์กุ้งแบบใหม่ ทดสอบใช้งานฟรี) ในรอบนี้'); log('🦐 ปล่อยกุ้งขาว PL สายพันธุ์ ' + Shrimp.STRAINS[strain].name + ' ' + fmt(n) + ' ตัว (' + (n / (c.rai * 1600 * Math.max(0.3, state.water))).toFixed(1) + ' ตัว/ลบ.ม.) น้ำ ' + state.water.toFixed(2) + ' ม.'); toast('🦐 ปล่อยกุ้ง ' + fmt(n) + ' ตัวแล้ว — ดูแลน้ำและให้อาหารเอง'); if (window.__p3Refresh) window.__p3Refresh(); if (bioKey === 'shrimp') openBio('shrimp');
  }
  // กุ้งกินอาหารธรรมชาติ → หักออกจากแหล่งอาหารในบ่อจริง (เจ้าของสั่ง 2026-12-07 "ก"): สัดส่วนเหมือนที่ใช้คิดความอุดมสมบูรณ์ (nat): แพลงก์ตอนพืช 50% • แพลงก์ตอนสัตว์ (โรติเฟอร์/โคพีพอด) 30% • สัตว์หน้าดิน 20%
  // mgC = คาร์บอนของเหยื่อที่ชิ้นกุ้งนี้กินในช่วงเวลานี้ (มก.C) • เหยื่อที่เหลือน้อยหักได้ไม่เกิน 90% ของที่มีต่อก้าว (กันศูนย์พอดี) • กุ้งตัวใหญ่ล่าเหยื่อเล็กได้น้อยลง (nfSize ใน shrimp.js) แรงล่าจึงลด → โรติเฟอร์/แพลงก์ตอนเพิ่มจำนวนได้ตามธรรมชาติ
  const PREY_C = 0.45;   // ก.C ต่อ ก.อาหารธรรมชาติ (แห้ง) — ค่าประมาณทั่วไป ใช้คู่กับ NAT_N ใน shrimp.js
  // อาหารธรรมชาติที่กุ้งจับกินได้จริงในบ่อ (เจ้าของสั่ง 2026-12-15: ต้องจำกัดด้วยของที่มีอยู่จริง ไม่ใช่ดัชนีลอยๆ) : ถังจริง × สัดส่วนที่จับกินได้ต่อวัน ÷ PREY_C → กรัมอาหารเทียบเท่า/วัน
  // สัดส่วนจับกินได้/วัน (ค่าประมาณ รอปรับ): แพลงก์ตอนพืช 5% (กุ้งกินทางอ้อมผ่านฟล็อก) • แพลงก์ตอนสัตว์ 50% • สัตว์หน้าดิน 50% • ซากอินทรีย์ก้นบ่อ 3%
  const NAT_CAP = { phy: 0.05, zoo: 0.5, ben: 0.5, det: 0.03 }, BEN_MGC = { poly: 5, mol: 8, chi: 1.2 };
  function natStocksGC(b, VL, area) { let phy = 0, zoo = 0, ben = 0; for (const k in b.phy) phy += b.phy[k] * VL / 1000; for (const k in b.zoo) zoo += b.zoo[k] * VL / 1000; for (const k in b.ben) ben += b.ben[k] * (BEN_MGC[k] || 1) * area / 1000; return { phy, zoo, ben, det: Math.max(0, (b.bot && b.bot.org) || 0) * area }; }   // ก.C
  function natAvailable(b, VL, area) { const s = natStocksGC(b, VL, area), by = {}; let tot = 0; for (const k in NAT_CAP) { by[k] = s[k] * NAT_CAP[k] / PREY_C; tot += by[k]; } { const zc = (b.zoo && b.zoo.cop) || 0, zr = (b.zoo && b.zoo.rot) || 0; by.cop = zc + zr > 0 ? by.zoo * zc / (zc + zr) : by.zoo * 0.5; by.rot = by.zoo - by.cop; } return { tot, by }; }   // กรัมอาหารเทียบเท่า/วัน
  function natDeplete(b, by, VL, area) {   // หักอาหารธรรมชาติที่กุ้งกินจริงออกจากถัง (กรัมอาหารเทียบเท่า → ก.C)
    if (!b || !by) return; const gC = (g) => g * PREY_C, st = natStocksGC(b, VL, area);
    const sc = (have, take) => (have > 1e-9 ? Math.max(0, 1 - Math.min(take, 0.95 * have) / have) : 1);
    { const f = sc(st.phy, gC(by.phy || 0)); if (f < 1) for (const k in b.phy) b.phy[k] = Math.max(1e-6, b.phy[k] * f); }
    { const f = sc(st.zoo, gC(by.zoo || 0)); if (f < 1) for (const k in b.zoo) b.zoo[k] = Math.max(1e-6, b.zoo[k] * f); }
    { const f = sc(st.ben, gC(by.ben || 0)); if (f < 1) for (const k in b.ben) b.ben[k] = Math.max(0, b.ben[k] * f); }
    if (b.bot && area > 0) b.bot.org = Math.max(0, b.bot.org - Math.min(gC(by.det || 0), 0.95 * st.det) / area);
  }
  function shrimpPredation(b, mgC, VL, area) {
    // ที่หลบภัย (refuge): เหยื่อไม่ถูกล่าจนเกลี้ยง — ที่ว่ายกระจายเป็นหย่อม/ไข่พัก/ตัวที่ซ่อน คงเหลือขั้นต่ำ แพลงก์ตอนพืช 0.005 • แพลงก์ตอนสัตว์ 0.002 (≈1 ตัว/ล.) มก.C/ล. • สัตว์หน้าดิน 0.5 มก.C/ตร.ม. (**ค่าประมาณ** ไม่มีข้อมูลวัด) — ให้ประชากรฟื้นกลับได้เมื่อแรงล่าลด (กุ้งโตจนจับเหยื่อเล็กไม่ได้) ไม่ติดพื้น 1e-6 ที่โตช้ามาก
    if (!b || !(mgC > 0) || !(VL > 0)) return; const take = (have, want, refuge) => Math.min(want, 0.9 * Math.max(0, have - refuge));
    { let have = 0; for (const k in b.phy) have += b.phy[k] * VL; const t = take(have, mgC * 0.5, 0.005 * VL); if (t > 0 && have > 0) { const f = 1 - t / have; for (const k in b.phy) b.phy[k] = Math.max(1e-6, b.phy[k] * f); } }
    { let have = 0; for (const k in b.zoo) have += b.zoo[k] * VL; const t = take(have, mgC * 0.3, 0.002 * VL); if (t > 0 && have > 0) { const f = 1 - t / have; for (const k in b.zoo) b.zoo[k] = Math.max(1e-6, b.zoo[k] * f); } }
    { const mgPer = { poly: 5, mol: 8, chi: 1.2 }; let have = 0; for (const k in b.ben) have += b.ben[k] * (mgPer[k] || 1) * area; const t = take(have, mgC * 0.2, 0.5 * area); if (t > 0 && have > 0) { const f = 1 - t / have; for (const k in b.ben) b.ben[k] = Math.max(0, b.ben[k] * f); } }
  }
  // อาหารที่กุ้งกินจริงของ "วันนี้" (นับจาก 00:00 ตามนาฬิกาเกม; เกมเริ่ม 06:00 จึงเลื่อน 6 ชม.) — ฐาน = ยอดกินสะสมตอนเที่ยงคืน เก็บใน c.fedDay (เซฟไปกับเกม) ; อาหารที่เหลือจากเมื่อวานแล้วกุ้งมากินหลังเที่ยงคืนนับเป็นของวันนี้ (เจ้าของสั่ง 2026-12-15)
  function fedDayBase(c, pop) {
    const dIdx = Math.floor((6 * 3600 + state.simSec) / 86400), mid = dIdx * 86400 - 6 * 3600;
    if (c.fedDay && c.fedDay.d === dIdx) return c.fedDay.base;
    const fl = pop.fedLog || []; let q = null; for (let i = fl.length - 1; i >= 0; i--) if (fl[i][0] <= mid) { q = fl[i]; break; }
    const base = q ? q[1] : pop.stats.fed; c.fedDay = { d: dIdx, base, bo: pop.stats.fedOld || 0, bn: pop.stats.natEaten || 0, nb: Object.assign({ phy: 0, zoo: 0, ben: 0, det: 0 }, pop.stats.natBy) }; return base;
  }
  /* ตารางช่องบ่อของกุ้งต้องเป็นชุดเดียวกับที่ใช้คำนวณออกซิเจน/อาหารเสมอ (เจ้าของแจ้ง 2026-12-28 : กุ้งตายหมู่ทั้งที่ค่าน้ำปกติ — กุ้งค้างอยู่ตารางขนาดบ่อเก่า 59×40 แต่ DO คำนวณบน 53×36 ช่องเหลื่อมกันได้ DO 0) */
  function popRegrid() {
    const pop = state.pop, g = window.__p3ShrimpGrid && window.__p3ShrimpGrid(); if (!pop || !g || !pop.grid || g.mask === pop.grid.mask) return pop;
    if (g.nx === pop.grid.nx && g.nz === pop.grid.nz) { pop.grid = g; if (pop.eng) pop.eng.grid = g; return pop; }
    const np = Shrimp.load(Shrimp.save(pop), g, 11); np.slices = Math.max(1, Math.min(256, Math.ceil(np.n / 1200))); np.lastT.fill(state.simSec); np.grid = g; np.mass = pop.mass; np.t0 = pop.t0 || 0; np.fedLog = pop.fedLog; state.pop = np; window.__shrimpPop = np; return np;
  }
  /* รายงานกุ้งตายหมู่เข้าหลังบ้าน เมนู 8 (เจ้าของสั่ง 2026-12-28 : เผื่อเป็นบั๊กของเกม) — เก็บค่าน้ำรวม ออกซิเจนรายช่อง และขนาดตาราง ณ ตอนเกิดเหตุ ; ส่งอย่างมาก 1 ครั้งต่อ 6 ชม.เกม */
  let massSent = null;
  function massReport(pop, why, dead, vw, f, T, pH, aerOn) {
    try {
      if (window.__spectate || !window.__report || (massSent != null && state.simSec >= massSent && state.simSec - massSent < 6 * 3600)) return; massSent = state.simSec;
      const c = state.cfg, g = pop.grid, fg = window.__p3ShrimpGrid ? window.__p3ShrimpGrid() : null, P = pop.eng;
      let cells = 0, low = 0, min = null, sum = 0;   // ช่องที่มีกุ้ง
      if (P && pop._t && f && f.doL) for (let i = 0; i < g.N; i++) { if (!g.mask[i]) continue; let n = 0; for (let k = 0; k < P.K; k++) n += pop._t.cn[i * P.K + k]; if (!(n > 0.5)) continue; const d = f.doL[i] || 0; cells++; sum += d; if (d < 2) low++; if (min == null || d < min) min = d; }
      let doMin24 = vw.do; const h = c.hist && c.hist.culture; if (h && h.v && h.v.do) for (let i = 0; i < h.t.length; i++) if (h.t[i] >= state.simSec / 3600 - 24 && h.v.do[i] != null) doMin24 = Math.min(doMin24, h.v.do[i]);
      const flags = []; if (fg && (fg.nx !== g.nx || fg.nz !== g.nz)) flags.push('ตารางบ่อไม่ตรงกัน'); if (/^ออกซิเจน/.test(why) && doMin24 >= 4) flags.push('ตายจากออกซิเจน แต่ DO บ่อไม่ต่ำกว่า 4 ใน 24 ชม.');
      const n1 = (v, d) => (v == null || !isFinite(v) ? '–' : Number(v).toFixed(d));
      const detail = 'วันที่ ' + Math.floor(state.simSec / 86400) + ' ' + clockText().hhmm + ' • เหลือ ' + Math.round(pop.alive).toLocaleString('th-TH') + ' ตัว • สาเหตุ: ' + (why || '–') + ' • DO บ่อ ' + n1(vw.do, 1) + ' (ต่ำสุด 24 ชม. ' + n1(doMin24, 1) + ') • DO ช่องที่มีกุ้ง ต่ำสุด ' + n1(min, 1) + ' เฉลี่ย ' + n1(cells ? sum / cells : null, 1) + ' (ต่ำกว่า 2 = ' + low + '/' + cells + ' ช่อง) • TAN ' + n1(vw.tan, 2) + ' NO₂ ' + n1(vw.no2, 3) + ' pH ' + n1(pH, 2) + ' น้ำ ' + n1(T, 1) + '°C ลึก ' + n1(state.water, 2) + ' ม. ' + (c.rai || '–') + ' ไร่ • เครื่องตีน้ำเปิด ' + aerOn + ' • ตาราง ' + g.nx + '×' + g.nz + (fg ? ' / ' + fg.nx + '×' + fg.nz : '') + ' • ความเร็ว ×' + state.speed;
      window.__report('mass-death', (flags.length ? '⚠️ น่าสงสัยบั๊ก: ' + flags.join(' , ') : 'กุ้งตายหมู่') + ' — ' + Math.round(dead).toLocaleString('th-TH') + ' ตัว/ชม. (วันที่ ' + Math.floor(state.simSec / 86400) + ' ' + clockText().hhmm + ')', { detail, suspect: flags.length > 0, engine: pop.isPop ? 'pop' : 'single' });
    } catch (e) { /* การรายงานต้องไม่ทำให้เกมพัง */ }
  }
  function shrimpTick(dt) {
    const c = state.cfg; if (!window.Shrimp || !c) return; if (!state.pop && !ensurePop()) { hungerChipUpd(null); return; } const pop = popRegrid(); if (!pop) { hungerChipUpd(null); return; } window.__shrimpPop = pop;   // ให้ภาพ 3 มิติวาดกุ้งจริงแม้เวลาหยุดอยู่ (ไม่งั้นเห็นกุ้งตัวแทนขนาดผิด)
    if (state.water < 0.05 || !c.bio) return;
    if (!(dt > 0) && !(state.speed > 0)) return; if (dt > 0) (c.equip || []).forEach((e) => { if (e.type === 'tray' && e.pel > 0) e.pel *= Math.exp(-dt / 21600); });   // เม็ดในยอเปื่อยยุ่ยตามเวลา (τ 6 ชม. เหมือนอาหารบนพื้น)
    const nS = pop.slices, now = state.simSec; let ran = 0; const _bt0 = performance.now();
    while (ran < 4 && (ran === 0 || performance.now() - _bt0 < 18)) {   // งบเวลา: อย่างน้อย 1 ชิ้นต่อรอบ แล้วทำต่อเฉพาะถ้ายังไม่เกิน ~18 ms (กันค้างเฟรม)
      const k = pop.cursor % nS, last = pop.lastT[k], dts = Math.min(7200, now - last); if (dts < 120) break;
      const bk = wqBulk(), pH = wqPH(bk.alk, bk.ct, bk.sal), T = wTc(c), vw = Bio.view(c.bio, { T, pH, sal: bk.sal, depth: state.water });
      const aer = []; (c.equip || []).forEach((e) => { if (e.type === 'aerator' && e.on) { const em = window.__aerEmit ? window.__aerEmit(e) : [{ x: e.x, z: e.z, w: 1 }]; em.forEach((q) => aer.push({ x: q.x, z: q.z, w: q.w })); } });
      const f = window.__p3ShrimpField ? window.__p3ShrimpField(c.bio.do, aer) : null; if (!f) break;
      let bio = 0; for (const kk in c.bio.ben) bio += c.bio.ben[kk] * (kk === 'poly' ? 5 : kk === 'mol' ? 8 : 1.2) / 1000;
      const nat = Math.min(1, 1.25 * (0.5 * Math.min(1, vw.Pt / 2) + 0.3 * Math.min(1, (c.bio.zoo.cop + c.bio.zoo.rot) / 0.1) + 0.2 * Math.min(1, bio / 5)));   // ความอุดมสมบูรณ์ของอาหารธรรมชาติ (แพลงก์ตอน/สัตว์หน้าดิน)
      const fs = feedSz(), env = { harvest: !!(c.harvest && c.harvest.started && !c.harvest.part), depth: state.water, hour: ((6 * 3600 + state.simSec) / 3600) % 24, floatFeed: feedIsFloat(), tox: vw.tox || 0, tan: c.bio.tan, grid: pop.grid, doL: f.doL, feed: f.feed, feedOld: f.feedOld, natAvail: pop.isPop ? natAvailable(c.bio, c.rai * 1600 * state.water * 1000, c.rai * 1600).tot : undefined, natAvailBy: pop.isPop ? natAvailable(c.bio, c.rai * 1600 * state.water * 1000, c.rai * 1600).by : undefined, refuge: f.refuge, T, sal: bk.sal, pH, nh3: vw.nh3, no2: vw.no2, ca: bk.ca * 40078, mg: bk.mg * 24305, alk: bk.alk * 50000, protein: (c.feed ? c.feed.protein : 38) / 100, nat, risk: c.bio.ems > 0 ? 0.5 * Math.min(1, c.bio.ems / 1e3) : 0, dmm: fs ? fs.d : 0, fouling: Math.max(0, Math.min(1, c.bio.det / 3 + vw.Pt / 8 + c.bio.turb / 120)), cellN: pop.envCellN, cellD: pop.envCellD };
      const trays = []; (c.equip || []).forEach((e) => { if (e.type === 'tray') { const g = pop.grid, ci = Math.round((e.x - g.x0) / g.cs), cj = Math.round((e.z - g.z0) / g.cs), cc = Math.max(0, Math.min(g.nz - 1, cj)) * g.nx + Math.max(0, Math.min(g.nx - 1, ci)); trays.push({ e, cc, f0: f.feed[cc] }); } });
      { const gN = pop.grid.nx * pop.grid.nz; if (!pop._digCell || pop._digCell.length !== gN) pop._digCell = new Float32Array(gN); else pop._digCell.fill(0); env.digCell = pop._digCell; }   // เก็บว่ากุ้งคุ้ยพื้นที่เซลล์ไหนแรงแค่ไหน
      const r = Shrimp.stepSlice(pop, env, dts, k, nS);
      if (r.digW > 0 && window.__p3Dig) window.__p3Dig(pop._digCell, dts);   // คุ้ยพื้น → เลนถูกเขี่ยไหลไปตามกระแส
      if (r.natG > 0) { if (pop.isPop && r.natBy) natDeplete(c.bio, r.natBy, c.rai * 1600 * state.water * 1000, c.rai * 1600); else shrimpPredation(c.bio, r.natG * 1000 * PREY_C, c.rai * 1600 * state.water * 1000, c.rai * 1600); }   // อาหารธรรมชาติที่กุ้งกิน → หักออกจากแพลงก์ตอน/สัตว์หน้าดิน
      { const m = pop.massAcc || (pop.massAcc = { dead: 0, t0: state.simSec, s0: Object.assign({}, pop.stats) }); m.dead += r.dead || 0;   // บันทึกเหตุการณ์ตายหมู่ (≥1% ของกุ้งใน 1 ชม.เกม) พร้อมค่าน้ำ ณ ตอนนั้น — ไว้ไล่สาเหตุเมื่อกุ้งตายพรวด (เจ้าของ 2026-12-02: วันที่ 15 หายไปทั้งบ่อ)
        if (state.simSec - m.t0 >= 3600) { if (m.dead >= 0.01 * (pop.stats.stocked || pop.n)) { const sx = pop.stats, s0 = m.s0 || {}, why = [['ออกซิเจนต่ำ', 'deadDO'], ['น้ำเสีย', 'deadWater'], ['ถูกกินกันเอง', 'deadEaten'], ['ลอกคราบ/แร่ธาตุ', 'deadMolt'], ['อดอาหาร', 'deadStarve'], ['โรค', 'deadDisease'], ['ธรรมชาติ', 'deadNat']].map((q) => [q[0], (sx[q[1]] || 0) - (s0[q[1]] || 0)]).filter((q) => q[1] > 0).sort((a, b) => b[1] - a[1]).map((q) => q[0] + ' ' + Math.round(q[1]).toLocaleString('th-TH')).join(' • '); pop.mass = { why, s: state.simSec, at: clockText().hhmm, dead: m.dead, T: T, pH: pH, nh3: vw.nh3, tan: vw.tan, no2: vw.no2, doBulk: vw.do, sal: bk.sal, tox: vw.tox || 0, alive: pop.alive, water: sx.deadWater || 0, doDead: sx.deadDO || 0, starve: sx.deadStarve || 0 }; log('⚠️ กุ้งตายหมู่ ' + Math.round(m.dead).toLocaleString('th-TH') + ' ตัวใน 1 ชม. (' + clockText().hhmm + ') • น้ำ ' + T.toFixed(1) + ' °C pH ' + pH.toFixed(2) + ' NH₃ ' + vw.nh3.toFixed(2) + ' TAN ' + vw.tan.toFixed(2) + ' NO₂ ' + vw.no2.toFixed(3) + ' DO ' + vw.do.toFixed(1) + ' • สาเหตุช่วงนี้: ' + (why || '–')); massReport(pop, why, m.dead, vw, f, T, pH, (c.equip || []).filter((e) => e.type === 'aerator' && e.on).length); } pop.massAcc = { dead: 0, t0: state.simSec, s0: Object.assign({}, pop.stats) }; } }
      trays.forEach((q) => { if (q.f0 > 1e-9) q.e.pel = (q.e.pel || 0) * Math.max(0, Math.min(1, f.feed[q.cc] / q.f0)); }); pop.envCellN = env.cellN; pop.envCellD = env.cellD; pop.lastT[k] = last + dts; pop.cursor++; ran++;
      if (r.dig > 0 && pop.alive > 0 && c.bio) c.bio.turb += (r.digW / Math.max(100, c.rai * 1600)) * 0.0023 * dts / 3600;   // กุ้งคุ้ยพื้นหาอาหาร → โคลนฟุ้ง น้ำขุ่นขึ้น
      if (r.deadOrg && window.__p3AddOrganic) for (let i = 0; i < r.deadOrg.length; i += 2) window.__p3AddOrganic(r.deadOrg[i], r.deadOrg[i + 1]);
      const sh = c.shr || (c.shr = { o2: 0, tan: 0, det: 0 }), a = 0.5; sh.o2 += (r.o2 / dts - sh.o2) * a; sh.tan += (r.tan / dts - sh.tan) * a; sh.det += (r.det / dts - sh.det) * a; sh.alive = pop.alive;   // มก./วินาที, มก./วินาที, กรัม/วินาที (ทั้งประชากร)
      state.cost.shrimpFeedKg = (state.cost.shrimpFeedKg || 0); c.stockAlive = pop.alive;
    }
    { const fl = pop.fedLog || (pop.fedLog = []), lt = fl[fl.length - 1]; if (!lt || state.simSec - lt[0] >= 600) { fl.push([state.simSec, pop.stats.fed, state.cost.feedKg || 0, Object.assign({}, pop.diag)]); while (fl.length > 2 && state.simSec - fl[0][0] > 36 * 3600) fl.shift(); } }   // บันทึกอาหารเม็ดที่กุ้งกินสะสมทุก 10 นาทีเกม ไว้คำนวณ "กินจริงต่อวัน" ย้อนหลัง (ไม่เซฟลงไฟล์)
    window.__shrimpPop = pop;   // pond3d เลือกกุ้งที่จะวาดเองจากประชากรจริง
    fedDayBase(c, pop); hungerChipUpd(pop);
  }
  function hungerChipUpd(pop) {   // แถบความหิวเล็กเหนือปุ่ม "สิ่งมีชีวิตในน้ำ" (เจ้าของสั่ง 2026-12-15) — คำนวณทุก ~4 วิจริง กันหนัก
    const ch = $('hungerChip'); if (!ch) return; const now = performance.now(); if (pop && pop._hcT && now - pop._hcT < 4000) return; if (!pop || !(pop.alive > 0)) { ch.hidden = true; return; } pop._hcT = now;
    let h; if (pop.isPop) h = Shrimp.summary(pop).hungry || 0; else { const n = pop.n | 0, step = Math.max(1, Math.floor(n / 2500)); let sat = 0, m = 0; for (let i = 0; i < n; i += step) { if (!pop.ok[i]) continue; const ap = Shrimp.appetite(pop.strain, pop.w[i]) * pop.gene[i]; sat += ap > 0 ? Math.min(1, pop.ing[i] / ap) : 1; m++; } h = m ? 1 - sat / m : 0; }   /* เครื่องยนต์รายตัว: สุ่มตัวอย่าง ≤2,500 ตัว (เดิมวนทุกตัวผ่าน summary → เครื่องช้าสะดุดทุก 4 วิ) */
    h = Math.max(0, Math.min(1, h)); ch.hidden = false; $('hungerFill').style.width = Math.round(h * 100) + '%'; $('hungerPct').textContent = Math.round(h * 100) + '%';
  }
  function shrimpPanel(box) {
    const c = state.cfg, pop = state.pop; let alt = false, tgt = box; const row = (n, v, f, t) => { tgt.appendChild(bioRow(n, v, f, alt, t)); alt = !alt; };
    { const sh = document.createElement('div'); sh.className = 'bio-sec'; sh.textContent = 'สายพันธุ์'; box.appendChild(sh); const sn = document.createElement('div'); sn.className = 'strain-name'; const si = document.createElement('img'); si.alt = ''; si.className = 'strain-img'; assetImg(si, 'shrimp-side.png'); const sx = document.createElement('span'); sx.textContent = (Shrimp.STRAINS[pop.strain] ? Shrimp.STRAINS[pop.strain].name : String(pop.strain)); sn.append(si, sx); box.appendChild(sn);
      const info = document.createElement('div'); info.style.cssText = 'margin:4px 0 6px;font-weight:700'; const age = Math.max(0, Math.floor((state.simSec - (pop.t0 || 0)) / 86400));
      const put = () => { const c = state.cfg, t = PL_TYPES.find((q) => q[0] === c.stockPl); info.textContent = '🦐 ลูกกุ้งที่ลง: ' + (t ? t[1] : 'ไม่ได้บันทึกไว้') + ' • เลี้ยงมาแล้ว ' + age + ' วัน'; }; put(); box.appendChild(info);
      // รุ่นที่ปล่อยก่อนมีการจด: เทียบน้ำหนักตอนปล่อยกับตารางหลังบ้าน (ถามครั้งเดียว)
      const c0 = state.cfg; if (!c0.stockPl && c0.stockW0 > 0 && !c0.stockPlAsked) { c0.stockPlAsked = 1; Promise.all(PL_TYPES.map((q) => fetch('/api/sim/pl-weight?id=' + q[0], { cache: 'no-store' }).then((r) => r.json()).then((j) => [q[0], j.w]))).then((all) => { const hit = all.find((a) => Math.abs(a[1] - c0.stockW0) < 1e-6); if (hit) { c0.stockPl = hit[0]; if (info.isConnected) put(); } }).catch(() => { c0.stockPlAsked = 0; }); } }   /* กราฟิกกุ้ง (ภาพกุ้งขาวด้านข้างจากคลังภาพ) + ชื่อสายพันธุ์ — ยังไม่มีภาพแยกรายสายพันธุ์ */   /* หัวข้อ + ชื่อสายพันธุ์ที่ปล่อยไว้ (เจ้าของสั่ง 2026-12-11) */
    // ปุ่มสุ่มชั่ง/สุ่มตรวจ อยู่แถวเดียวกับหัวแผง "🦐 กุ้ง" (เจ้าของสั่ง 2026-12-14) ; สร้างครั้งเดียวต่อการเปิดแผง (แผงรีเฟรชทุกไม่กี่วินาที ไม่สร้างปุ่มใหม่ทับ)
    { const hx = $('bioHeadX'); if (hx && !hx.firstChild) { const mk = (txt, ttl, fn) => { const q = document.createElement('button'); q.type = 'button'; q.className = 'btn small'; q.textContent = txt; q.title = ttl; q.addEventListener('click', fn); hx.appendChild(q); }; mk('🎣 สุ่มชั่ง', 'สุ่มชั่งกุ้ง (เหวี่ยงแห 100 ตัว)', () => weighShrimp($('bioRows'))); mk('🎯 สุ่มตรวจ', 'สุ่มตรวจตามจุด (วงกลม 1.5 ม.)', startSample); } }
    if (state.weigh) weighDraw(box, state.weigh);
    $('bioTitle').textContent = pop.isPop ? '🦐 กุ้ง • Full Management (ทดสอบใช้งานฟรี)' : '🦐 กุ้ง • ทดลองเล่น (โหมดฝึก)'; const sm = Shrimp.summary(pop), st = pop.stats, days = Math.max(0, (state.simSec - (pop.t0 || 0)) / 86400);
    $('bioNote').textContent = '';   /* ซ่อนข้อความอธิบายใต้หัวแผงกุ้ง (เจ้าของสั่ง 2026-12-11) */
    row('กุ้งที่ยังมีชีวิต', fmt(sm.alive) + ' / ' + fmt(st.stocked) + ' ตัว', sm.survival, 'อัตรารอด ' + (sm.survival * 100).toFixed(1) + '% • ตาย ' + fmt(st.dead) + ' ตัว' + (st.dead > 0 ? ' • สาเหตุสะสม: ' + [['ถูกกินกันเอง', 'deadEaten'], ['ออกซิเจนต่ำ', 'deadDO'], ['น้ำเสีย/ค่าน้ำ', 'deadWater'], ['โรค', 'deadDisease'], ['อดอาหาร', 'deadStarve'], ['ลอกคราบ/แร่ธาตุ', 'deadMolt'], ['ธรรมชาติ', 'deadNat']].filter((q) => (st[q[1]] || 0) >= 1).sort((p, q) => (st[q[1]] || 0) - (st[p[1]] || 0)).map((q) => q[0] + ' ' + fmt(Math.round(st[q[1]]))).join(' • ') : ''));
    { const lr = box.lastChild; if (lr) { lr.style.cursor = 'pointer'; lr.title = 'แตะดูกราฟจำนวนกุ้งที่ยังมีชีวิต ย้อนหลัง 24 ชม. (ดูว่าตายตอนไหน)'; lr.addEventListener('click', () => { if (window.openParamChart) window.openParamChart('alive'); }); } }
    { const am = pop.lastAmm; if (am && am.tier > 0) row('⚠️ ผลแอมโมเนีย/ไนไตรท์', 'ระดับ ' + am.tier + ' • กินลด ' + Math.round((1 - am.eat) * 100) + '%', Math.min(1, am.tier / 4), 'เกณฑ์เทียบเท่า ' + am.eq.toFixed(2) + ' (แอมโมเนียรวม หรือ ไนไตรท์ ' + 'ทนได้ ' + am.tol.toFixed(1) + ' มก./ล. ตามความเค็ม) • ≥1.5 ลอกคราบแข็งช้าลง 30% กินลด 10% • ≥2 กินลด 20% • ≥3 กินลด 30% พลังชีวิตลด 10%/วัน • ≥4 กินลด 50% • NH₃ ≥0.1 ตัวลอกคราบทยอยตาย • TAN ≥5 ตายฉับพลัน'); }
    { const ep = pop.lastEps; if (ep != null && ep > 0) row('ประสิทธิภาพแปลงอาหาร (โต ÷ กิน)', Math.round(ep * 100) + '%', ep, 'อุดมคติ 100% = กิน 1 กรัม โต 1 กรัม • ลดลงเองตามสภาพของกุ้ง: โปรตีนอาหารต่ำกว่าที่ไซส์นั้นต้องการ • ความเครียด (น้ำ/ออกซิเจน/แอมโมเนีย) • พลังชีวิต • แออัด • อุณหภูมินอกช่วง 28–31 °C • เม็ดเก่า/ตะกอนเกาะ • FCR ของฟาร์ม (ให้ ÷ โต) ยังรวมอาหารที่กุ้งกินไม่หมดด้วย'); }
    row('น้ำหนักเฉลี่ย', sm.mean.toFixed(sm.mean < 1 ? 3 : 2) + ' กรัม', Math.min(1, sm.mean / 40), 'ไซส์ ' + (sm.mean > 0 ? Math.round(1000 / sm.mean).toLocaleString('th-TH') : '–') + ' ตัว/กก. • กระจายตัว (ซีวี) ' + (sm.cv * 100).toFixed(0) + '% (ไซส์แตกยิ่งสูง ยิ่งต่างกันมาก)');
    { const S0s = Shrimp.STRAINS[pop.strain] || {}, thy = (w) => Math.min(Shrimp.appetite(pop.strain, w) * Shrimp.FCE, Shrimp.adgRef(w) * Shrimp.GROWTH_CAL * (S0s.gro || 100) / 100), w0 = c.stockW0 > 0 ? c.stockW0 : 0.01, adg = days > 0.2 ? (sm.mean - w0) / days : null, wl = (c.wlog || []).slice(-2), dayOf = (t) => ((t - (pop.t0 || 0)) / 86400).toFixed(1);
      row('ADG — โตเฉลี่ยต่อวัน (ตั้งแต่ปล่อย)', adg == null ? '–' : adg.toFixed(3) + ' ก./วัน', adg == null ? 0 : Math.min(1, adg / 0.6), 'ADG = (น้ำหนักเฉลี่ยตอนนี้ ' + sm.mean.toFixed(2) + ' − น้ำหนักตอนปล่อย ' + w0 + ' ก.) ÷ ' + days.toFixed(1) + ' วัน • ค่าเฉลี่ยทั้งรอบ ดูภาพรวม');
      if (wl.length === 2 && wl[1].s - wl[0].s >= 0.2 * 86400) { const dd = (wl[1].s - wl[0].s) / 86400, pdg = (wl[1].w - wl[0].w) / dd;
        row('PDG — โตต่อวัน ช่วงสุ่มครั้งก่อน → ครั้งล่าสุด', pdg.toFixed(3) + ' ก./วัน', Math.max(0, Math.min(1, pdg / 0.6)), 'PDG = (' + wl[1].w.toFixed(2) + ' ก. [วันที่ ' + dayOf(wl[1].s) + ' • ' + wl[1].src + '] − ' + wl[0].w.toFixed(2) + ' ก. [วันที่ ' + dayOf(wl[0].s) + ' • ' + wl[0].src + ']) ÷ ' + dd.toFixed(1) + ' วัน • เทียบกับ ADG ' + (adg == null ? '–' : adg.toFixed(3)) + ' ก./วัน' + (pdg > 0 && wl[0].w > 0 ? ' • โต ' + (pdg / wl[0].w * 100).toFixed(1) + '% ของตัวต่อวัน' : '') + ' • ตารางสายพันธุ์ (หลังบ้าน) ณ ' + wl[1].w.toFixed(2) + ' ก. = ' + thy(wl[1].w).toFixed(3) + ' ก./วัน (เม็ดล้วน ไม่รวมอาหารธรรมชาติ/อุณหภูมิ — ปรับค่าสายพันธุ์แล้วเลขนี้เปลี่ยนตาม)' + ' (ค่าจากการสุ่ม มีความคลาดเคลื่อนตามจำนวนตัวที่สุ่ม)'); }
      else row('PDG — โตต่อวัน ช่วงสุ่มครั้งก่อน → ครั้งล่าสุด', '–', 0, wl.length < 2 ? 'ยังไม่มี — ต้องสุ่มชั่งอย่างน้อย 2 ครั้ง (เหวี่ยงแห หรือสุ่มตรวจตามจุด) ห่างกันตั้งแต่ ~5 ชม.เกมขึ้นไป' : 'สุ่ม 2 ครั้งล่าสุดห่างกันน้อยเกินไป (< 5 ชม.เกม) — รอสักพักแล้วสุ่มใหม่'); }
    { const fl = pop.fedLog || [], l1 = fl[fl.length - 1], f0 = fl.find((q) => l1 && l1[0] - q[0] <= 24 * 3600) || fl[0], span = l1 && f0 ? l1[0] - f0[0] : 0;   // Feed/Day: อาหารที่ "ผู้เลี้ยงให้" vs ที่ "กุ้งกินจริง" ต่อวัน (ย้อนหลัง ≤24 ชม.เกม) + ความอยากกินสูงสุดของกุ้ง (เจ้าของท้วง 2026-12-14: ให้มาก/น้อย/พอดี เป็นการตัดสินใจของผู้เลี้ยง ไม่ใช่ความผิดปกติของกุ้ง)
      let lagS = 0; const nS0 = pop.slices || 1; for (let k = 0; k < nS0; k++) lagS += state.simSec - pop.lastT[k]; const lagH = lagS / nS0 / 3600, lagTxt = ' • เวลาของกุ้งช้ากว่าเวลาเกม ' + lagH.toFixed(1) + ' ชม. (ยิ่งสูง = เครื่องคำนวณกุ้งตามไม่ทันตอนเร่งเวลา กุ้งหาอาหารไม่ทันก่อนอาหารเน่า)';   // วินิจฉัยความช้าของการคำนวณกุ้ง (เกมแบ่งประชากรเป็นชิ้น ทำทีละ ≤4 ชิ้น/0.25 วินาที ภายใน ~18 ms ; เครื่องช้า+เร่งเวลา → ชิ้นหลุดตามไม่ทัน)
      const want = sm.wantKg, eatD = Math.max(0, (pop.stats.fed - fedDayBase(c, pop)) / 1000), hhNow = ((6 * 3600 + state.simSec) % 86400) / 3600, dayTxt = 'นับตั้งแต่ 00:00 ของวันนี้ (ตอนนี้ ' + String(Math.floor(hhNow)).padStart(2, '0') + ':' + String(Math.floor((hhNow % 1) * 60)).padStart(2, '0') + ') = ' + (sm.biomassKg > 0 ? (eatD / sm.biomassKg * 100).toFixed(1) : '–') + '% ของ Biomass ' + sm.biomassKg.toFixed(0) + ' กก. • รวมอาหารที่เหลือจากเมื่อวานแล้วกุ้งมากินหลังเที่ยงคืน • ถ้าเริ่มให้อาหารตอนสาย ช่วงก่อนหน้านั้นยังเป็น 0', fz0 = feedSz(), wantTxt = 'เบอร์อาหารที่ใช้ ' + fz0.k + ' (' + fz0.d + ' มม.) กินได้ ~' + Math.round(Shrimp.pelletFactor(sm.mean, fz0.d) * 100) + '% ของปกติตามขนาดเม็ด • ความอยากกินสูงสุดของกุ้งทั้งบ่อ ' + want.toFixed(1) + ' กก./วัน (' + (sm.wantPct * 100).toFixed(1) + '% ของ Biomass ' + (pop.isPop ? 'ตามอาหารที่ต้องใช้เพื่อโตถึงศักยภาพของสายพันธุ์ ÷ ประสิทธิภาพแปลงอาหารตอนนี้' : 'ตามตารางสายพันธุ์ ไซส์ปัจจุบัน') + ') — ผู้เลี้ยงจะให้มากกว่า/น้อยกว่า/พอดีก็ได้ เป็นการตัดสินใจของผู้เลี้ยง';
      if (span >= 2 * 3600) { const d1 = l1[3] || {}, d0 = f0[3] || {}, dn = (d1.n || 0) - (d0.n || 0), pc = (key) => (dn > 0 ? Math.round(((d1[key] || 0) - (d0[key] || 0)) / dn * 100) : 0), dgTxt = dn > 50 ? ' • สัดส่วนก้าวคำนวณของกุ้งทุกตัว (วินิจฉัยว่าทำไมกุ้งไม่กิน): กินได้ ' + pc('ate') + '% • อิ่ม/ไม่หิว ' + pc('full') + '% • ตัวนิ่มลอกคราบ ' + pc('soft') + '% • หิวแต่ช่องที่อยู่ไม่มีอาหาร ' + pc('nofood') + '% • เม็ดอาหารขนาดไม่พอดี (ใหญ่แทะนาน/เล็กจับยาก) ' + pc('big') + '% • เม็ดลอยแต่กุ้งไม่ขึ้นผิวน้ำ ' + pc('flt') + '% • หิว+มีอาหารแต่กินไม่ได้ (เกินงบ/กระเพาะเต็ม) ' + pc('nobud') + '%' : '', k = 86400 / span, eat = (l1[1] - f0[1]) / 1000 * k, giv = Math.max(0, (l1[2] - f0[2]) * k), hrs = Math.round(span / 3600), eff = giv > 0.05 ? eat / giv : null;
        row('Feed/Day — กินอาหารเม็ดสด (วันนี้)', 'กิน ' + eatD.toFixed(1) + ' กก.', want > 0 ? Math.min(1, eatD / want) : 0, dayTxt + ' • แถบ = กินแล้วกี่ % ของความอยากกินสูงสุดต่อวัน • ' + wantTxt + lagTxt + dgTxt + ' • นับเฉพาะอาหารเม็ด ไม่รวมอาหารธรรมชาติ'); }
      else row('Feed/Day — กินอาหารเม็ดสด (วันนี้)', 'กิน ' + eatD.toFixed(1) + ' กก.', want > 0 ? Math.min(1, eatD / want) : 0, dayTxt + ' • ' + wantTxt + lagTxt); }
    { const fdy = c.fedDay || {}, eOld = Math.max(0, ((pop.stats.fedOld || 0) - (fdy.bo || 0)) / 1000), eNat = Math.max(0, ((pop.stats.natEaten || 0) - (fdy.bn || 0)) / 1000), nbT = pop.stats.natBy || {}, nb0 = fdy.nb || {}, nbs = ['phy', 'zoo', 'ben', 'det'].map((k) => Math.max(0, ((nbT[k] || 0) - (nb0[k] || 0)) / 1000)), eO = eOld + eNat;   // แถบที่ 2 (เจ้าของสั่ง 2026-12-15): ที่กุ้งพยายามเก็บกินจากของที่เปลี่ยนสภาพ + อาหารอื่นในบ่อ (สัตว์หน้าดิน แพลงก์ตอน)
      if (pop.isPop) row('เก็บกินอาหารอื่น (วันนี้) — เม็ดที่เปลี่ยนสภาพ + อาหารธรรมชาติ', 'กิน ' + eO.toFixed(1) + ' กก.', sm.wantKg > 0 ? Math.min(1, eO / sm.wantKg) : 0, 'นับตั้งแต่ 00:00 • อาหารเม็ดที่กินไม่ทันแล้วเปลี่ยนสภาพ (เน่า/เปื่อย) กุ้งยังพยายามเก็บกิน ' + eOld.toFixed(1) + ' กก. (ให้พลังงานน้อยกว่าของสด) + อาหารธรรมชาติในบ่อ (แพลงก์ตอน สัตว์หน้าดิน ซากอินทรีย์) ' + eNat.toFixed(1) + ' กก. (แพลงก์ตอนพืช ' + nbs[0].toFixed(2) + ' • แพลงก์ตอนสัตว์ ' + nbs[1].toFixed(2) + ' • สัตว์หน้าดิน ' + nbs[2].toFixed(2) + ' • ซากอินทรีย์ก้นบ่อ ' + nbs[3].toFixed(2) + ' กก.) — จำกัดด้วยของที่มีอยู่จริงในบ่อ กุ้งกินแล้วหักออกจากถังนั้นๆ • รวมกับแถวบน = อาหารที่กุ้งได้กินจริงวันนี้ ' + (Math.max(0, (pop.stats.fed - fedDayBase(c, pop)) / 1000) + eO).toFixed(1) + ' กก.'); }
    row('ความหิว (ความต้องการกินที่ยังไม่ได้กิน)', Math.round(sm.hungry * 100) + '%', sm.hungry, 'เทียบกับความต้องการกินของกุ้งแต่ละไซส์/สายพันธุ์ (' + Shrimp.STRAINS[pop.strain].name + ') ตอนนี้ต้องการกิน ~' + sm.wantKg.toFixed(1) + ' กก./วัน (' + (sm.wantPct * 100).toFixed(1) + '% ของน้ำหนักตัว) • ตัวที่กระเพาะว่าง ' + Math.round(sm.gutEmpty * 100) + '% • ให้พอดีไม่ให้เหลือ');
    { const dt = document.createElement('details'); dt.className = 'bio-more'; dt.open = !!window.__shMoreOpen; const sm0 = document.createElement('summary'); sm0.textContent = 'รายละเอียดเพิ่มเติม'; dt.appendChild(sm0); dt.addEventListener('toggle', () => { window.__shMoreOpen = dt.open; }); box.appendChild(dt); tgt = dt; }   // ย่อรายการที่เหลือไว้ (เจ้าของสั่ง: โชว์แค่ มีชีวิต/น้ำหนัก/ADG/PDG/ความหิว) จำสถานะเปิดข้ามการรีเฟรช
    row('Biomass (น้ำหนักกุ้งรวมในบ่อ)', sm.biomassKg.toFixed(sm.biomassKg < 100 ? 1 : 0) + ' กก.', Math.min(1, sm.biomassKg / 3000), 'ความหนาแน่น Biomass ' + (sm.biomassKg / (c.rai * 1600 * Math.max(0.3, state.water))).toFixed(2) + ' กก./ลบ.ม. (กุ้งอยู่ได้ทั้งผิวน้ำ กลางน้ำ พื้นบ่อ)');
    row('ช่วงลอกคราบ', 'ก่อนลอก ' + Math.round(sm.pre * 100) + '% • ตัวนิ่ม ' + (sm.soft * 100).toFixed(1) + '%', Math.min(1, sm.soft * 8), 'กินอาหารพอ → ลอกคราบถี่ขึ้น (กุ้งเล็กลอกได้ราววันละครั้ง) โตเร็ว • อดอาหารลอกช้า • สายพันธุ์โตเร็วลอกถี่กว่า • ตัวนิ่มเปราะบาง ถูกกินกันเองง่าย ต้องมีแคลเซียม/แมกนีเซียมพอ');
    row('พลังชีวิตเฉลี่ย', Math.round(sm.hp * 100) + '%', sm.hp, 'ลดเมื่อออกซิเจนต่ำ น้ำเสีย (แอมโมเนีย/ไนไตรท์/pH) อุณหภูมิสุดโต่ง หรืออดอาหาร • สายพันธุ์โตเร็ว (% สูง) ต้องการความพร้อม/ความสมบูรณ์มากกว่า น้ำหรืออาหารไม่ดีจะลดเร็วกว่า');
    const given = Math.max(0, (state.cost.feedKg || 0) - (c.feedAtStock || 0)), eatenKg = st.fed / 1000, leftKg = Math.max(0, given - eatenKg), leftPct = given > 0 ? leftKg / given : 0, netGain = Math.max(0, sm.biomassKg - (c.stockKg0 || 0)), fcrTot = netGain > 0.05 ? given / netGain : 0;
    { const tw = wTc(c), ft = Shrimp.fTemp(tw); row('การกินตามอุณหภูมิน้ำ', Math.round(ft * 100) + '% ของปกติ (ลดลง ' + Math.round((1 - ft) * 100) + '%)', ft, 'น้ำ ' + tw.toFixed(1) + ' °C — 28–31 °C กิน 100% • 32–33 °C 90% • 34 °C ขึ้นไป 80% • 25–27 °C 80% • 21–24 °C 70% • 18–20 °C 50% • ต่ำกว่า 18 °C ไม่กิน • การโตใช้ค่าเดียวกัน (กินน้อย → โตช้า)'); }
    row('อาหารธรรมชาติในบ่อ (แพลงก์ตอน/สัตว์หน้าดิน)', pop.lastNat == null ? '–' : Math.round(pop.lastNat * 100) + '%', pop.lastNat || 0, 'ลูกกุ้งตัวเล็กอาศัยอาหารธรรมชาติเป็นหลัก (กินเม็ดเบอร์ใหญ่ไม่ได้) • ต่ำ = น้ำใส/แพลงก์ตอนน้อย ลูกกุ้งโตช้าและเสี่ยงอดอาหาร ควรเตรียมน้ำให้มีแพลงก์ตอน/ใช้เม็ดเบอร์เล็ก (01–02)');
    const landedKg = Math.max(0, (c.feedPond || 0) - (c.feedPondAtStock || 0)), offKg = Math.max(0, given - landedKg), lostW = c.feedLostKg || 0;   /* ลงน้ำจริง = เฉพาะส่วนที่ตกในบ่อ (หว่านมือ/เรือส่วนหนึ่งตกบนคัน) */
    row('อาหารที่ให้ / ลงน้ำ / กินจริง', given.toFixed(1) + ' / ' + landedKg.toFixed(1) + ' / ' + eatenKg.toFixed(1) + ' กก.', Math.min(1, leftPct * 1.5), (given > 0 ? 'ให้ทั้งหมด ' + given.toFixed(1) + ' กก. • ตกลงน้ำจริง ' + landedKg.toFixed(1) + ' กก. (ตกบนคัน/พลาดบ่อ ' + offKg.toFixed(1) + ' กก. — ไม่เข้าบ่อ) • หลุดไปกับน้ำที่สูบออก ~' + lostW.toFixed(1) + ' กก. • กุ้งกินจริง ' + eatenKg.toFixed(1) + ' กก. • ที่เหลือ/เน่า ' + Math.max(0, landedKg - eatenKg - lostW).toFixed(1) + ' กก. — ' : 'ยังไม่ได้ให้อาหารตั้งแต่ปล่อยกุ้ง — ') + 'FCR รวม (อาหารที่ให้ ÷ น้ำหนักกุ้งที่เพิ่ม) ≈ ' + (fcrTot ? fcrTot.toFixed(2) : '–') + ' • ข้อมูลกลางๆ ให้ผู้เลี้ยงตัดสินใจเอง — อาหารที่เหลือจะย่อยสลายตามธรรมชาติ (เม็ดจม ~6 ชม. ลอย ~3 ชม.) ผลต่อน้ำเป็นไปตามฟิสิกส์ของเกม');
    const fcr = st.gain > 0 ? (st.fed + (st.nat || 0) * 0) / st.gain : 0;
    row('อาหารเม็ดที่กินสะสม', (st.fed / 1000).toFixed(1) + ' กก.', Math.min(1, st.fed / 1000 / 3000), st.gain > 0 ? 'น้ำหนักเพิ่มสะสมของกุ้งทุกตัว ' + (st.gain / 1000).toFixed(1) + ' กก. • FCR เฉพาะอาหารที่กินจริง ≈ ' + fcr.toFixed(2) + ' (ส่วนที่เหลือมาจากอาหารธรรมชาติ)' : 'ยังไม่มีน้ำหนักเพิ่ม');
    const why = [['ออกซิเจนต่ำ', st.deadDO], ['น้ำเสีย', st.deadWater], ['ตายตามธรรมชาติ', st.deadNat || 0], ['อดอาหาร', st.deadStarve], ['ลอกคราบ/แร่ธาตุ', st.deadMolt], ['ถูกกินกันเอง', st.deadEaten], ['โรค', st.deadDisease]].filter((q) => q[1] > 0).map((q) => q[0] + ' ' + fmt(q[1]));
    row('สาเหตุที่ตาย', st.dead ? fmt(st.dead) + ' ตัว' : '0 ตัว', Math.min(1, st.dead / Math.max(1, st.stocked)), why.length ? why.join(' • ') : 'ยังไม่มีกุ้งตาย');
    if (pop.mass) { const q = pop.mass; row('เหตุการณ์ตายหมู่ล่าสุด', fmt(Math.round(q.dead)) + ' ตัว/ชม.', Math.min(1, q.dead / Math.max(1, q.alive + q.dead)), 'เวลา ' + q.at + ' • น้ำ ' + q.T.toFixed(1) + ' °C • pH ' + q.pH.toFixed(2) + ' • NH₃ ' + q.nh3.toFixed(2) + ' • TAN ' + q.tan.toFixed(2) + ' • NO₂ ' + q.no2.toFixed(3) + ' • DO ' + q.doBulk.toFixed(1) + ' • ความเป็นพิษสารเคมี ' + q.tox.toFixed(2) + ' • สาเหตุที่ตายในชั่วโมงนั้น: ' + (q.why || 'ไม่มีข้อมูล (เกมเก่า)') + ' (ค่าตอนชั่วโมงที่ตายพรวด ใช้ไล่หาสาเหตุ)'); }
    { const fs = feedSz(), pf = Shrimp.pelletFactor(sm.mean, fs.d), big = fs.d > Math.cbrt(sm.mean / 0.03); if (pf < 0.95) row(big ? '⚠️ เม็ดอาหารใหญ่กว่าที่กุ้งกินสะดวก' : '⚠️ เม็ดอาหารเล็กกว่าที่กุ้งจับถนัด', 'เบอร์ ' + fs.k + ' (' + fs.d + ' มม.) • กินได้ ~' + Math.round(pf * 100) + '% ของปกติ', 1 - pf, big ? 'กุ้งอุ้มเม็ดไปแทะได้แต่ใช้เวลากินนานต่อเม็ด จึงกินช้าลง (ไม่ใช่กินไม่ได้) — เบอร์ที่เล็กลงจะกินเร็วขึ้นในเมนู 🍤 อาหารกุ้ง' : 'เม็ดเล็กเกินไปสำหรับกุ้งขนาดนี้ จับไม่ถนัด กินได้ลดลง — เบอร์ที่ใหญ่ขึ้นจะเหมาะกว่า'); }
  }
  // ===== สุ่มตรวจตามจุด: แตะผิวน้ำ → วงกลมกว้าง 1.5 ม. → ตรวจสภาพกุ้งในวง (อาหารในลำไส้ หนวด ตับ เหงือก เครียด ตัวนิ่ม ฯลฯ) =====
  let spCancel = null;
  function startSample() {
    if (!state.pop || !window.__p3PickPoint) return; $('bioBox').hidden = true; bioKey = null; if (!$('pond3d') || $('pond3d').hidden) { if (window.__openPond3d) window.__openPond3d(); }
    { const pb = $('playBanner'); $('spBanner').style.top = (pb && !pb.hidden ? Math.round(pb.getBoundingClientRect().bottom + 6) : 56) + 'px'; }
    $('spBanner').hidden = false; if (spCancel) spCancel(); spCancel = window.__p3PickPoint((x, z) => { spCancel = null; $('spBanner').hidden = true; doSample(x, z); });
  }
  $('spCancel').addEventListener('click', () => { if (spCancel) spCancel(); spCancel = null; $('spBanner').hidden = true; });
  $('spClose').addEventListener('click', () => { $('spBox').hidden = true; if (window.__p3SampleRing) window.__p3SampleRing(null); });
  function doSample(x, z) {
    const pop = state.pop; if (!pop) return; if (window.__p3SampleRing) window.__p3SampleRing(x, z); const r = Shrimp.inspect(pop, x, z, 0.75, state.water), ci = window.__p3CellInfo ? window.__p3CellInfo(x, z) : null; if (r.n >= 3) recWeight(r.meanW, r.n, 'สุ่มตามจุด ' + r.n + ' ตัว');
    const body = $('spBody'); body.textContent = ''; $('spTitle').textContent = '🎯 สุ่มตรวจกุ้ง — วงกลมกว้าง 1.5 ม. (' + clockText().hhmm + ')'; log('🎯 สุ่มตรวจกุ้งที่จุด (' + x.toFixed(0) + ', ' + z.toFixed(0) + ') พบ ' + r.n + ' ตัว');
    const G = '#22c55e', Y = '#fbbf24', Rd = '#ef4444', pc = (v) => Math.round(v * 100) + '%', col = (v, y, rr) => (v >= rr ? Rd : v >= y ? Y : G);
    if (!r.n) { body.innerHTML = '<div class="muted">ไม่พบกุ้งในวงนี้ (0 ตัว) — การเจอกุ้งขึ้นกับตำแหน่งที่กุ้งอยู่จริงตอนนี้ (นับทั้งผิวน้ำ กลางน้ำ และพื้นบ่อ) กุ้งหิวจะรวมกลุ่มตามจุดที่มีอาหาร กุ้งเล็กอยู่ริมขอบ ไม่ได้ขึ้นกับจำนวนที่ปล่อย — ลองแตะจุดอื่น หรือจุดที่มีอาหาร</div>'; $('spBox').hidden = false; return; }
    const area = Math.PI * 0.75 * 0.75, dens = r.n / area, gutC = r.gutMean >= 0.4 ? G : r.gutMean >= 0.12 ? Y : Rd;
    const org = [   // [x%, y%, ชื่อ, สี, ข้อความสั้น]
      [21, 32, 'ตา/หัว', G, ''], [44, 14, 'หนวด', col(r.antBroken, 0.15, 0.4), 'ขาด ' + pc(r.antBroken)], [43, 38, 'ตับ', r.liverOk >= 0.6 ? G : r.liverBad >= 0.3 ? Rd : Y, 'ปกติ ' + pc(r.liverOk)], [62, 34, 'ลำไส้', gutC, 'มีอาหาร ' + pc(r.gutMean)],
      [41, 47, 'เหงือก', col(r.gillDirty, 0.15, 0.4), 'สกปรก ' + pc(r.gillDirty)], [45, 29, 'หัวใจ/เครียด', col(r.stressMean, 0.25, 0.5), 'เครียด ' + pc(r.stressMean)], [68, 54, 'กล้ามเนื้อ', col(r.cramp, 0.2, 0.5), r.cramp >= 0.2 ? 'เสี่ยงตะคริว/ขาวขุ่น' : 'ปกติ'], [68, 24, 'เปลือก', col(r.soft, 0.12, 0.3), 'ตัวนิ่ม ' + pc(r.soft)], [90, 72, 'หางพัด', G, '']];
    const img = document.createElement('div'); img.className = 'sp-img'; img.innerHTML = '<img src="' + assetSrc('shrimp-anatomy.jpg') + '" data-fb="/sim-assets/shrimp-anatomy.jpg" onerror="this.onerror=null;this.src=this.dataset.fb" alt="กายวิภาคกุ้ง">'; org.forEach(([px, py, nm, c, tx]) => { const d = document.createElement('div'); d.className = 'sp-dot'; d.style.left = px + '%'; d.style.top = py + '%'; d.innerHTML = '<i></i><b></b>'; d.querySelector('i').style.background = c; d.querySelector('b').textContent = nm + (tx ? ' • ' + tx : ''); d.querySelector('b').style.color = c; img.appendChild(d); }); body.appendChild(img);
    const store = []; const row = (c, t, s2) => { const d = document.createElement('div'); d.className = 'sp-row'; d.innerHTML = '<i></i><div><b></b><small></small></div>'; d.querySelector('i').style.background = c; d.querySelector('b').textContent = t; d.querySelector('small').textContent = s2 || ''; store.push(d); };
    row('#22d3ee', 'พบกุ้งในวงนี้ ' + r.n + ' ตัว (นับทั้งผิวน้ำ กลางน้ำ และพื้นบ่อ)', 'น้ำหนักเฉลี่ย ' + r.meanW.toFixed(r.meanW < 1 ? 3 : 2) + ' ก. (เล็กสุด ' + r.minW.toFixed(2) + ' • ใหญ่สุด ' + r.maxW.toFixed(2) + ') • ไซส์แตก ซีวี ' + pc(r.cv));
    row('#22d3ee', 'ชั้นน้ำที่เจอกุ้ง: ผิวน้ำ ' + r.layers.surf + ' • กลางน้ำ ' + r.layers.mid + ' • พื้นบ่อ ' + r.layers.bot + ' ตัว', 'กุ้งขาวอยู่พื้นเป็นหลัก ขึ้นกลางน้ำตอนกลางคืน/รอกินที่จุดอาหาร ขึ้นผิวน้ำเมื่อออกซิเจนต่ำ (ลอยหัว) หรือมีเม็ดลอย • ก่อนลอกคราบ/ตัวนิ่มหลบที่พื้น');
    row(gutC, 'อาหารในลำไส้: เฉลี่ย ' + pc(r.gutMean), 'ลำไส้ว่าง (ใส) ' + pc(r.gutEmpty) + ' • เต็ม ' + pc(r.gutFull) + (r.gutEmpty > 0.6 ? ' — กุ้งหิวเป็นส่วนใหญ่ (ให้ไม่พอ/เม็ดใหญ่เกิน/ยังไม่ถึงมื้อ)' : ''));
    row(col(r.antBroken, 0.15, 0.4), 'หนวด: ขาด/สั้น ' + pc(r.antBroken), r.antBroken > 0.15 ? 'กุ้งแย่งกัน/หนาแน่นสูง/หิว — หนวดงอกใหม่เมื่อลอกคราบ' : 'หนวดสมบูรณ์');
    row(r.liverOk >= 0.6 ? G : r.liverBad >= 0.3 ? Rd : Y, 'ตับและตับอ่อน (hepatopancreas): ปกติ ' + pc(r.liverOk) + ' • ซีด ' + pc(r.liverPale) + ' • ฝ่อ ' + pc(r.liverBad), r.liverOk < 0.6 ? 'ขาดอาหารต่อเนื่อง/น้ำเสีย/เครียด ทำให้ตับซีดฝ่อ' : 'ตับสีเข้มอ้วน สมบูรณ์');
    row(col(r.gillDirty, 0.15, 0.4), 'เหงือก: สกปรก ' + pc(r.gillDirty), r.gillDirty > 0.15 ? 'น้ำมีซากอินทรีย์/แพลงก์ตอนหนาแน่น/ตะกอนมาก — เหงือกสะอาดขึ้นเมื่อลอกคราบ ควรถ่ายน้ำ/ตีน้ำ' : 'เหงือกสะอาด');
    row(col(r.stressMean, 0.25, 0.5), 'ความเครียด: เฉลี่ย ' + pc(r.stressMean) + ' (เครียดสูง ' + pc(r.stressHigh) + ')', 'พลังชีวิตเฉลี่ย ' + pc(r.hpMean) + (r.hpLow > 0.05 ? ' • อ่อนแอ ' + pc(r.hpLow) : ''));
    row(col(r.soft, 0.12, 0.3), 'กุ้งนิ่ม (เพิ่งลอกคราบ): ' + pc(r.soft) + ' • ใกล้ลอกคราบ ' + pc(r.pre), r.soft > 0.12 ? 'ลอกคราบพร้อมกันเยอะ — ระวังถูกกินกัน ต้องมี Ca/Mg พอ' : 'ปกติ');
    row(col(r.cramp, 0.2, 0.5), 'กล้ามเนื้อ: ' + (r.cramp >= 0.2 ? 'เสี่ยงตะคริว/ขาวขุ่น ' + pc(r.cramp) : 'ปกติ'), 'ขึ้นกับแคลเซียม/แมกนีเซียมเทียบความเค็ม');
    if (ci) row('#8aa0c8', 'สภาพที่จุดนี้: ออกซิเจน ' + (ci.doL != null ? ci.doL.toFixed(1) : '–') + ' มก./ล. • อาหารเม็ดค้างพื้น ' + (ci.feedG * 1000 < 1000 ? Math.round(ci.feedG * 1000) + ' มก.' : ci.feedG.toFixed(1) + ' ก.') + ' (ช่อง 2×2 ม.)', ci.mudRel != null ? 'เลนที่พื้นเทียบค่าเฉลี่ยบ่อ ' + ci.mudRel.toFixed(1) + ' เท่า' : '');
    const warn = []; if (r.gutEmpty > 0.6) warn.push('กุ้งหิว — ลำไส้ว่างส่วนใหญ่'); if (r.gillDirty > 0.3) warn.push('เหงือกสกปรก — น้ำมีของเสียมาก'); if (r.antBroken > 0.3) warn.push('หนวดขาดมาก — หนาแน่นสูง/แย่งอาหาร'); if (r.liverOk < 0.5) warn.push('ตับไม่สมบูรณ์ — ขาดอาหาร/เครียด'); if (r.stressMean > 0.4) warn.push('กุ้งเครียด — เช็กออกซิเจน/แอมโมเนีย/pH'); if (r.soft > 0.2) warn.push('กุ้งนิ่มเยอะ — ลอกคราบพร้อมกัน'); if (r.cramp > 0.4) warn.push('แร่ธาตุต่ำ — เสี่ยงตะคริว/ลอกคราบไม่ออก');
    const sm = document.createElement('div'); sm.className = 'sp-sum'; sm.textContent = warn.length ? 'ข้อสังเกต: ' + warn.join(' • ') : 'กุ้งกลุ่มนี้สมบูรณ์ดี ไม่พบความผิดปกติเด่นชัด'; store.push(sm);
    // ขึ้นแค่รูปกุ้งก่อน — แตะจุดบนตัวกุ้งแล้วค่อยแสดงรายละเอียดของจุดนั้น (เจ้าของสั่ง 2026-12-03); ลำดับ store: 0 พบกุ้ง 1 ชั้นน้ำ 2 ลำไส้ 3 หนวด 4 ตับ 5 เหงือก 6 เครียด 7 นิ่ม 8 กล้ามเนื้อ [9 สภาพจุดนี้] สุดท้าย=ข้อสังเกต
    { const sumI = store.length - 1, gen = [0, 1].concat(ci ? [9] : []).concat([sumI]), map = [gen, [3], [4], [2], [5], [6], [8], [7], gen];
      const head = document.createElement('div'); head.className = 'sp-head'; head.textContent = 'พบกุ้ง ' + r.n + ' ตัว • น้ำหนักเฉลี่ย ' + r.meanW.toFixed(r.meanW < 1 ? 3 : 2) + ' ก. • แตะจุดบนตัวกุ้งเพื่อดูรายละเอียด'; body.appendChild(head);
      const detail = document.createElement('div'); detail.className = 'sp-detail'; body.appendChild(detail); const dots = Array.from(img.querySelectorAll('.sp-dot'));
      dots.forEach((dt, di) => dt.addEventListener('click', () => { dots.forEach((x) => x.classList.toggle('on', x === dt)); detail.textContent = ''; (map[di] || gen).forEach((i) => { if (store[i]) detail.appendChild(store[i]); }); })); }
    const again = document.createElement('button'); again.type = 'button'; again.className = 'btn'; again.style.marginTop = '8px'; again.textContent = '🎯 สุ่มตรวจจุดอื่น'; again.addEventListener('click', () => { $('spBox').hidden = true; startSample(); }); body.appendChild(again);
    $('spBox').hidden = false;
  }
  function recWeight(m, n, src) { const c = state.cfg; if (!c || !(m > 0) || !(n > 0)) return; const L = c.wlog || (c.wlog = []); L.push({ s: state.simSec, w: m, n, src }); if (L.length > 40) L.shift(); }
  function weighShrimp(box) { if (!state.pop) return; if (window.__credit) window.__credit('weigh'); const w = Shrimp.sampleWeigh(state.pop, 100, (Date.now() & 0xffff) + 1); state.weigh = { w, at: clockText().hhmm }; recWeight(w.reduce((a, b) => a + b, 0) / Math.max(1, w.length), w.length, 'เหวี่ยงแห ' + w.length + ' ตัว'); log('🎣 สุ่มชั่งกุ้ง ' + w.length + ' ตัว ' + clockText().hhmm); box.textContent = ''; shrimpPanel(box); }
  function weighDraw(box, wg) {
    const w = wg.w; if (!w.length) return; const n = w.length, m = w.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(w.reduce((a, b) => a + (b - m) * (b - m), 0) / n), mn = Math.min.apply(null, w), mx = Math.max.apply(null, w);
    const t = document.createElement('div'); t.className = 'muted tiny'; t.textContent = 'ผลสุ่มชั่ง (' + wg.at + '): ' + n + ' ตัว • เฉลี่ย ' + m.toFixed(2) + ' ก. • เล็กสุด ' + mn.toFixed(2) + ' • ใหญ่สุด ' + mx.toFixed(2) + ' • ส่วนเบี่ยงเบน ' + sd.toFixed(2) + ' (ซีวี ' + (m > 0 ? sd / m * 100 : 0).toFixed(0) + '%) • ไซส์ ~' + Math.round(1000 / Math.max(0.01, m)) + ' ตัว/กก.'; box.appendChild(t);
    const cv = document.createElement('canvas'); cv.width = 520; cv.height = 130; cv.style.cssText = 'width:100%;background:#0e1a30;border:1px solid var(--line);border-radius:10px;margin-top:4px'; box.appendChild(cv); const g = cv.getContext('2d'), B = 12, lo = mn, hi = mx > mn ? mx : mn + 0.01, bins = new Array(B).fill(0); w.forEach((x) => { bins[Math.min(B - 1, Math.floor((x - lo) / (hi - lo) * B))]++; });
    const top = Math.max.apply(null, bins), bw = (cv.width - 20) / B; g.fillStyle = '#22d3ee'; bins.forEach((v, i) => { const h = v / top * 86; g.fillRect(10 + i * bw + 2, 100 - h, bw - 4, h); }); g.fillStyle = '#9fb0d0'; g.font = '12px sans-serif'; g.textAlign = 'center'; g.fillText(lo.toFixed(2) + ' ก.', 36, 120); g.fillText(((lo + hi) / 2).toFixed(2), cv.width / 2, 120); g.fillText(hi.toFixed(2) + ' ก.', cv.width - 36, 120);
  }
  // ===== รถขนส่งลูกกุ้ง (เจ้าของสั่ง 2026-12-09): รถวิ่งเข้าฟาร์ม → ผู้เล่นเลือกจุดปล่อย → รถไปจอดที่คันบ่อ → แตะรถเปิดหน้าต่างปล่อย (รอบ 2: เพิ่มขั้นตอนปรับอุณหภูมิน้ำก่อนปล่อย) =====
  const TRUCK_MAX = 250000, PL_TRANSPORT_T = 24.5;   // รถ 1 คันบรรทุก ≤ 250,000 ตัว (เจ้าของกำหนด) ; อุณหภูมิถังขนส่ง ~24–25 °C (เจ้าของบอก)
  const trSync = () => { if (window.__pond3dCfg) { window.__pond3dCfg.trucks = (state.cfg && state.cfg.trucks) || []; window.__pond3dCfg.ritual = (state.cfg && state.cfg.ritual) || null; } };
  function orderTrucks(strain, n, pl, w0) {
    const c = state.cfg; if (!window.Shrimp || !c || !state.started) return; if (state.pop || state.stocked) { toast('บ่อนี้ปล่อยกุ้งแล้ว'); return; } if (c.stockPlan && c.trucks && c.trucks.length) { toast('มีรถขนส่งกำลังดำเนินการอยู่แล้ว'); return; }
    if (state.water < 0.3) { toast('บ่อยังไม่มีน้ำพอ (อย่างน้อย 0.3 ม.) — สูบน้ำเข้าก่อน'); return; } if (!popGrid()) { toast('ฉากบ่อยังไม่พร้อม — เปิดหน้า 3 มิติสักครู่แล้วลองใหม่'); return; }
    if (c.mission) { if ((c.harvestLog || []).length || (c.crops || []).length) { toast('มิสชั่นเลี้ยงได้รอบเดียว'); return; } if (strain !== c.mission.strain || Math.round(n) !== c.mission.stock) toast('มิสชั่นกำหนดสายพันธุ์และจำนวนปล่อยไว้แล้ว — ใช้ค่าของมิสชั่น'); strain = c.mission.strain; n = c.mission.stock; }
    const max = c.rai * 300000; n = Math.max(1000, Math.min(max, Math.round(n))); const nTrucks = Math.ceil(n / TRUCK_MAX), baseQ = Math.floor(n / nTrucks), remQ = n - baseQ * nTrucks, trs = []; for (let k = 0; k < nTrucks; k++) { const q = baseQ + (k < remQ ? 1 : 0);   /* แบ่งยอดเท่าๆ กันทุกคัน ไม่ใช่เต็ม 250,000 แล้วคันสุดท้ายเศษ (เจ้าของสั่ง 2026-12-10) */ trs.push({ id: 'tk' + Date.now().toString(36) + k, n: q, q: k, st: 'drive_in', delay: k * 0.8, x: null, z: null, hd: null, spot: null, th: null, rel: false }); }
    c.stockPlan = { strain, total: n, pl: pl || 'pl12', w0 }; c.stockPl = pl || 'pl12'; gameEvent('stock', { species: c.species, strain, rai: c.rai, stock: n }); c.trucks = trs; if (state.speed > 1) setSpeed(1); trSync(); log('🚚 เรียกรถขนส่งลูกกุ้ง ' + trs.length + ' คัน (รวม ' + fmt(n) + ' ตัว สายพันธุ์ ' + Shrimp.STRAINS[strain].name + ')'); toast('🚚 รถขนส่งลูกกุ้ง ' + trs.length + ' คันกำลังเข้าฟาร์ม'); $('bioBox').hidden = true; bioKey = null; if (window.__openPond3d) window.__openPond3d();
  }
  const trFind = (id) => ((state.cfg && state.cfg.trucks) || []).find((t) => t.id === id);
  function trNextWait() { return ((state.cfg && state.cfg.trucks) || []).find((t) => t.st === 'wait' && !t.spot); }
  window.__onTruckState = (tr, st) => {
    if (st === 'wait') { toast('🚚 รถคันที่ ' + ((tr.q || 0) + 1) + ' มาถึงแล้ว — แตะที่ผิวน้ำใกล้คันบ่อเพื่อเลือกจุดปล่อย'); if (!window.__p3TruckPick) window.__p3TruckPick = tr.id; }
    else if (st === 'parked' && tr.relDone) { tr.st = 'fee'; showNextFee(); }
    else if (st === 'parked') toast('🚚 รถคันที่ ' + ((tr.q || 0) + 1) + ' ถึงจุดปล่อยแล้ว — แตะที่รถเพื่อปล่อยลูกกุ้ง');
    else if (st === 'gone') { const c = state.cfg; if (c && c.trucks && c.trucks.every((t) => t.st === 'gone')) { c.trucks = []; c.stockPlan = null; trSync(); } }
  };
  window.__onTruckSpot = (id, x, z, why, th) => {
    const tr = trFind(id); if (!tr) { window.__p3TruckPick = null; return; }
    if (x == null) { toast(why === 'near' ? 'จุดนี้ใกล้รถคันอื่นเกินไป — เลือกจุดห่างกันอย่างน้อยประมาณ 8 ม. ไม่ให้รถขวางกัน' : why === 'deep' ? 'จุดนี้ลึกเข้าไปในบ่อมากเกินไป — รถปล่อยจากคันบ่อได้ไม่เกินประมาณ 15 ม. จากขอบน้ำ' : 'จุดนี้อยู่ไกลจากบ่อเกินไป — แตะให้ใกล้ขอบน้ำ (ไม่เกินประมาณ 10 ม.)'); return; }
    if (tr.st === 'parked') tr.prevTh = tr.th; tr.spot = { x, z }; tr.th = th; if (tr.st === 'wait' || tr.st === 'parked') { tr.st = 'to_spot'; } toast('🚚 รถคันที่ ' + ((tr.q || 0) + 1) + ' กำลังไปจุดปล่อย'); const nx = trNextWait(); window.__p3TruckPick = nx ? nx.id : null; if (nx) toast('เลือกจุดปล่อยของรถคันที่ ' + ((nx.q || 0) + 1) + ' ต่อ');
  };
  // กันคลิกผี (ghost click) บนมือถือ: แตะรถ/อุปกรณ์ในฉาก 3 มิติ → ป๊อปอัปเปิดตอนนิ้วยก (pointerup) แล้วเบราว์เซอร์ยิง "click" ตามมาที่จุดเดียวกัน ซึ่งตกบนพื้นหลังป๊อปอัปที่เพิ่งขึ้น → ป๊อปอัปปิดทันที (เจ้าของแจ้ง 2026-12-13 "กดรถยนต์ popup ขึ้นแล้วหายไป")
  // วิธีแก้: ภายใน 450 ms หลังนิ้วยกจากฉาก 3 มิติ ทิ้ง click ที่ตกบน .modal/.eqcard (คลิกจริงของผู้เล่นต้องแตะใหม่ ซึ่งช้ากว่านั้น)
  { let lastUp = 0; const cv3 = document.getElementById('pond3dCanvas'); if (cv3) { cv3.addEventListener('pointerup', () => { lastUp = performance.now(); }, true); cv3.addEventListener('pointercancel', () => { lastUp = performance.now(); }, true); }
    document.addEventListener('click', (e) => { if (performance.now() - lastUp < 450 && e.target && e.target.closest && e.target.closest('.modal, .eqcard')) { e.stopPropagation(); e.preventDefault(); } }, true); }
  // ===== แตะที่ว่าง = ปิดหน้าต่าง (เจ้าของสั่ง 2026-12-21) ; ไม่รวมช่องยืนยัน/ค่าขนส่งที่ต้องเลือกก่อน =====
  { const BACK = { spBox: ['spClose', 'spCancel'], wxModeBox: ['wxmClose'], birdPop: ['birdClose'], ritualBox: ['ritualCancel'], ritualRes: ['ritualResClose'], recBox: ['recClose'] };
    document.addEventListener('click', (e) => { const m = e.target; if (!m || !m.id) return;   // หน้าต่างมีฉากหลังเต็มจอ: แตะโดนฉากหลังตรง ๆ
      if (BACK[m.id]) { const b = BACK[m.id].map((id) => document.getElementById(id)).find((x) => x && x.offsetParent && !x.disabled); if (b) b.click(); } else if (m.id === 'lowResBox' || m.id === 'dangerBox') m.remove(); });
    let pre = [], at = null;   // หน้าต่างลอยกลางจอ: ปิดเฉพาะตัวที่เปิดอยู่ก่อนนิ้วแตะ และไม่ใช่การลากหมุนกล้อง
    document.addEventListener('pointerdown', (e) => { at = [e.clientX, e.clientY]; pre = ['prepBox', 'flushBox', 'cropEditBox', 'hvDragBox'].map((id) => document.getElementById(id)).filter((o) => o); }, true);
    document.addEventListener('pointerup', (e) => { const t = e.target; if (!at || Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 10 || (t.closest && t.closest('.modal, #numKb, #toast'))) return; pre.forEach((o) => { if (o.isConnected && !o.contains(t)) o.remove(); }); pre = []; }, true);
    // แผงคุมเครื่องดูดเลน: แตะที่ว่างปิดได้ (แตะรถเปิดใหม่) และหลบเมื่อมีหน้าต่างอื่นเปิด
    setInterval(() => { const p = document.getElementById('flushBox'); if (!p || !p.dataset.dock) return; const busy = [...document.querySelectorAll('.modal, .eqcard, .info-pop, #bldCard, #lowResBox, #dangerBox, #prepBox, #cropEditBox')].some((x) => x.id !== 'closedBox' && !x.hidden && x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden'); p.style.visibility = busy ? 'hidden' : ''; }, 200); }
  window.__onTruckTap = (id) => {
    const tr = trFind(id); if (!tr) return;
    if (tr.st === 'fee') showNextFee(); else if (tr.st === 'parked') openTruckBox(tr); else if (tr.st === 'wait') { window.__p3TruckPick = tr.id; toast('แตะที่ผิวน้ำใกล้คันบ่อเพื่อเลือกจุดปล่อยของรถคันที่ ' + ((tr.q || 0) + 1)); } else if (tr.st === 'drive_in' || tr.st === 'to_spot') toast('รถกำลังเดินทาง รอสักครู่'); 
  };
  let truckSel = null;
  function openTruckBox(tr) {
    truckSel = tr.id; const c = state.cfg, T = wTc(c), plan = c.stockPlan || {};
    $('truckTitle').textContent = '🚚 รถขนส่งลูกกุ้ง คันที่ ' + ((tr.q || 0) + 1) + ' จาก ' + ((c.trucks || []).length);
    $('truckInfo').textContent = 'ลูกกุ้ง (PL) ' + fmt(tr.n) + ' ตัว • สายพันธุ์ ' + ((window.Shrimp && Shrimp.STRAINS[plan.strain]) ? Shrimp.STRAINS[plan.strain].name : '-') + ' • จอดที่คันบ่อ ปล่อยลงน้ำตรงจุดที่เลือก';
    $('truckTemp').textContent = 'อุณหภูมิน้ำในถังขนส่ง ~' + PL_TRANSPORT_T.toFixed(1) + ' °C (ลูกกุ้งถูกทำให้เย็นระหว่างขนส่ง) • น้ำบ่อตอนนี้ ' + T.toFixed(1) + ' °C • ต่างกัน ' + Math.abs(T - PL_TRANSPORT_T).toFixed(1) + ' °C — ควรปรับอุณหภูมิให้ใกล้กันก่อนปล่อย (ขั้นตอนปรับอุณหภูมิจะเพิ่มในรอบถัดไป)';
    $('truckBox').hidden = false; renderTruckAcc(tr);
  }
  // ปรับอุณหภูมิก่อนปล่อย (สอนอย่างเดียว ไม่มีบทลงโทษ): อุณหภูมิถังค่อยๆ เข้าใกล้น้ำบ่อ ; อัตรา 1 °C ต่อ 60 วินาทีเกม (ค่าออกแบบเกม ประมาณการ ไม่ใช่ค่าจริง)
  const TRUCK_ACC_SEC_PER_C = 60;
  function renderTruckAcc(tr) {
    const w = $('truckAccWrap'); if (!w || !tr) return; const T = wTc(state.cfg); $('truckAcc').hidden = tr.accOn || tr.st !== 'parked';
    if (!tr.accOn) { w.hidden = true; return; } w.hidden = false; const g0 = Math.abs(tr.accT0 - T) || 1, g = Math.abs(tr.accT - T), done = g < 0.05;
    $('truckAccTxt').textContent = done ? '✅ อุณหภูมิถัง ' + tr.accT.toFixed(1) + ' °C เท่าน้ำบ่อแล้ว' : '🌡️ ถัง ' + tr.accT.toFixed(1) + ' °C → น้ำบ่อ ' + T.toFixed(1) + ' °C • ต่างกัน ' + g.toFixed(1) + ' °C (กำลังลดลง)';
    $('truckAccBar').style.width = Math.max(0, Math.min(100, (1 - g / g0) * 100)) + '%';
  }
  $('truckAcc').addEventListener('click', () => { const tr = trFind(truckSel); if (!tr || tr.st !== 'parked' || tr.accOn) return; tr.accOn = true; tr.accT0 = PL_TRANSPORT_T; tr.accT = PL_TRANSPORT_T; tr.accDone = Math.abs(PL_TRANSPORT_T - wTc(state.cfg)) < 0.05; trSync(); renderTruckAcc(tr); toast('🌡️ เริ่มปรับอุณหภูมิถัง — จะปล่อยก่อนครบก็ได้'); });
  // ===== ไหว้บ่อก่อนปล่อย (ของเล่นลับ ไม่ประกาศบอกผู้เล่น): เลือกเครื่องเซ่น → แตะพื้นคันบ่อวาง → จุดธูปเทียน → ได้เลขธูป 3 หลัก → แชร์ =====
  const RITUAL_ITEMS = [['🍌', 'ผลไม้'], ['🍗', 'ไก่ต้ม'], ['🥃', 'เหล้าขาว'], ['🌸', 'ดอกไม้'], ['🍬', 'ขนม']], GAME_SHARE_URL = 'https://liff.line.me/2013068430-WLM3bPqD', RITUAL_GAME_SEC = 600, RITUAL_COST = 1000;   // ธูปไหม้ 10 นาที "เวลาในเกม" (เจ้าของสั่ง) — หยุดเวลา = หยุดนับ
  let ritualKind = null, ritualTimer = null;
  $('ritualOpts').innerHTML = RITUAL_ITEMS.map((x, i) => '<button class="btn ghost" data-ri="' + i + '" type="button" style="font-size:18px">' + x[0] + ' ' + x[1] + '</button>').join('');
  $('truckRitual').addEventListener('click', () => { const tr = trFind(truckSel), c = state.cfg; if (!tr || tr.st !== 'parked') return; if (c.ritual) { toast('ไหว้ไปแล้ว'); return; } $('truckBox').hidden = true; ritualKind = '🙏'; window.__p3RitualPick = true; toast('🙏 แตะพื้นคันบ่อจุดที่จะตั้งโต๊ะไหว้ (ค่าชุดไหว้ 1,000 บาท)'); });   // ชุดเดียว ไม่ต้องเลือกรายการ ; ค่าใช้จ่ายอื่นๆ 1,000 บาทตอนวางโต๊ะ
  $('ritualCancel').addEventListener('click', () => { $('ritualBox').hidden = true; });
  $('ritualOpts').addEventListener('click', (ev) => { const b = ev.target.closest('[data-ri]'); if (!b) return; ritualKind = RITUAL_ITEMS[Number(b.dataset.ri)][0]; $('ritualBox').hidden = true; window.__p3RitualPick = true; toast('🙏 แตะพื้นคันบ่อจุดที่จะวางเครื่องเซ่น'); });
  window.__onRitualSpot = (x, z) => {
    if (x == null) { toast('จุดนี้ไกลจากบ่อเกินไป — แตะที่คันบ่อใกล้ขอบน้ำ'); return; }
    window.__p3RitualPick = null; const c = state.cfg; if (!c) return; state.cost.otherBaht = (state.cost.otherBaht || 0) + RITUAL_COST; log('🙏 ค่าชุดไหว้บ่อ ' + RITUAL_COST.toLocaleString('en-US') + ' บาท (ค่าใช้จ่ายอื่นๆ)'); c.ritual = { x, z, kind: ritualKind || '🙏', s0: state.simSec, num: String(Math.floor(Math.random() * 1000)).padStart(3, '0') }; trSync(); toast('🕯️ จุดธูปจุดเทียนแล้ว — รอธูปไหม้ ~10 นาทีในเกม'); 
  };
  function ritualShow() { const r = state.cfg && state.cfg.ritual; if (!r) return; r.shown = true; $('ritualNum').textContent = r.num; $('truckBox').hidden = true; $('ritualRes').hidden = false; }   // ปิดหน้าต่างรถก่อน ไม่ให้ป๊อปอัพซ้อนทับ
  function ritualWatch() { const c = state.cfg; if (c && c.ritual && c.ritual.shown) ritualShow(); }   // โหลดเกมที่บันทึกไว้ตอนเลขขึ้นแล้วแต่ยังไม่กดปิด
  function ritualTick() { const r = state.cfg && state.cfg.ritual; if (r && !r.shown && state.simSec - (r.s0 || 0) >= RITUAL_GAME_SEC) ritualShow(); }
  $('ritualResClose').addEventListener('click', () => { $('ritualRes').hidden = true; if (state.cfg) { state.cfg.ritual = null; trSync(); } });   // กดปิด = โต๊ะไหว้หายไป
  $('ritualShare').addEventListener('click', () => {
    const c = state.cfg, num = c && c.ritual ? c.ritual.num : '', txt = 'จุดธูปไหว้บ่อในเกมเลี้ยงกุ้ง AquaConnect ได้เลข ' + num + ' 😄 มาเล่นด้วยกัน ' + GAME_SHARE_URL;
    if (navigator.share) navigator.share({ text: txt }).catch(() => {}); else window.open('https://line.me/R/share?text=' + encodeURIComponent(txt), '_blank');
  });
  // ย้ายจุดปล่อย: ปิดหน้าต่าง → แตะผิวน้ำจุดใหม่ → รถขับออกแล้วถอยท้ายเข้าจุดใหม่ (แตะที่รถอีกครั้ง = ยกเลิก)
  $('truckMove').addEventListener('click', () => { const tr = trFind(truckSel); $('truckBox').hidden = true; if (!tr || tr.st !== 'parked') return; window.__p3TruckPick = tr.id; toast('📍 แตะผิวน้ำใกล้คันบ่อเพื่อเลือกจุดปล่อยใหม่ (แตะที่รถ = ยกเลิก)'); });
  window.__onTruckPickCancel = () => { const id = window.__p3TruckPick; window.__p3TruckPick = null; const tr = trFind(id); if (tr && tr.st === 'wait') toast('ยกเลิกแล้ว — แตะที่รถอีกครั้งเมื่อพร้อมเลือกจุดปล่อย'); else toast('ยกเลิกการย้ายจุดปล่อย'); };
  $('truckClose').addEventListener('click', () => { $('truckBox').hidden = true; truckSel = null; });
  $('truckBox').addEventListener('click', (ev) => { if (ev.target === $('truckBox')) { $('truckBox').hidden = true; truckSel = null; } });
  $('truckRelease').addEventListener('click', () => {
    const tr = trFind(truckSel); $('truckBox').hidden = true; if (!tr || tr.st !== 'parked') return;
    tr.st = 'releasing'; tr.relP = 0; tr.relDur = TRUCK_REL_BASE + TRUCK_REL_PER100K * tr.n / 100000; trSync();   // ใช้เวลาเกม (วินาที) — หยุดเวลา = หยุดปล่อย
    toast('🦐 กำลังปล่อยลูกกุ้งผ่านท่อ ประมาณ ' + Math.round(tr.relDur) + ' วินาที — เปิดเครื่องตีน้ำไว้ระหว่างปล่อยครับ');
  });
  // โหลดเกมที่บันทึกไว้: รถที่ค้างกลางทางเริ่มใหม่จากถนน (สถานะรอ/จอด → วิ่งใหม่ไปจุดเดิม) ; กำลังปล่อย = ปล่อยเสร็จแล้ว
  const TRUCK_REL_BASE = 12, TRUCK_REL_PER100K = 8;   // ค่าออกแบบเกม (ประมาณการ ไม่ใช่ค่าจริง): วินาทีเกมต่อการปล่อย = 12 + 8 ต่อ 100,000 ตัว

  // ===== รถน้ำเค็ม (เจ้าของสั่ง 2026-12-22): แตะรถ → ขับรถ / ไปรับน้ำเค็ม ; เลือกความเค็ม+จังหวัด+กรอกราคา → รถออกไปรับเอง (ใช้เวลาเกม + น้ำมันตามระยะทางจริง) ; ถึงแล้วรถกลับมาพร้อมน้ำเต็มถัง
  // ค่าแร่น้ำเค็มจากนาเกลือ (ไม่ขึ้นกับความเค็ม): Ca 250 • Mg 400–600 • ด่าง 80–120 • K 40/50/60 (80/100/200 ppt) ; ⚠ น้ำหนักรถ/ถัง/ความเร็วเป็นค่าประมาณ ปรับตามจริงทีหลังได้
  const BRINE = { types: { 80: { k: 40, prov: ['ชลบุรี', 'ฉะเชิงเทรา'] }, 100: { k: 50, prov: ['ชลบุรี', 'ฉะเชิงเทรา'] }, 200: { k: 60, prov: ['สมุทรสงคราม'] }, 300: { k: 60, prov: ['เพชรบุรี'] } }, ca: 250, caMax: 1200, mgLo: 400, mgHi: 600, alkLo: 80, alkHi: 120, tank: { t: 15, r: 15 }, mass: { t: 15, r: 13.5 }, kmh: 50, roadK: 1.3, loadSec: 3600, kmPerL: 3 };
  const brSel = { ppt: 80, prov: 'ชลบุรี', coupled: null };
  const brXY = (n) => { const p = (window.Bio && Bio.PROV ? Bio.PROV : []).find((q) => q[0] === n); return p ? [p[1], p[2]] : null; };
  function brKm(a0, b0) { const a = a0 && typeof a0 === 'object' ? [a0.lat, a0.lon] : brXY(a0), b = brXY(b0);   /* ต้นทาง = หมุดบ่อถ้าปักไว้ ไม่งั้นศูนย์กลางจังหวัดของฟาร์ม (เจ้าของสั่ง 2026-12-22) */ if (!a || !b) return 60; const rd = Math.PI / 180, dLa = (b[0] - a[0]) * rd, dLo = (b[1] - a[1]) * rd, h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a[0] * rd) * Math.cos(b[0] * rd) * Math.sin(dLo / 2) * Math.sin(dLo / 2); return Math.max(15, 2 * 6371 * Math.asin(Math.sqrt(h)) * BRINE.roadK); }
  function brCap(ppt, coupled) { const d = 1 + 0.00075 * ppt, one = (t) => Math.min(BRINE.tank[t], BRINE.mass[t] / d); return Math.floor((one('t') + (coupled ? one('r') : 0)) * 10) / 10; }
  const brClock = (absSec) => { const now = 6 * 3600 + state.simSec, t = 6 * 3600 + absSec, dd = Math.floor(t / 86400) - Math.floor(now / 86400), s = t % 86400; return String(Math.floor(s / 3600)).padStart(2, '0') + ':' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') + ' น.' + (dd > 0 ? (dd === 1 ? ' (พรุ่งนี้)' : ' (อีก ' + dd + ' วัน)') : ''); };   /* เวลาในเกมที่รถจะถึงฟาร์ม */
  const brFmtT = (s) => { const m = Math.max(1, Math.ceil(s / 60)); return m >= 60 ? Math.floor(m / 60) + ' ชม. ' + (m % 60) + ' นาที' : m + ' นาที'; };
  Object.defineProperty(window, '__saltAway', { configurable: true, get: () => !!(state.cfg && state.cfg.brine && state.cfg.brine.st === 'away') });
  function brPlan() { const c = state.cfg, rig = window.__p3SaltRig ? window.__p3SaltRig() : null, coupled = brSel.coupled == null ? !!(rig && rig.coupled) : brSel.coupled, cap = brCap(brSel.ppt, coupled), pin = c.pin && c.pin.lat != null, km = brKm(pin ? c.pin : (c.province || 'สมุทรสาคร'), brSel.prov), sec = 2 * km / BRINE.kmh * 3600 + BRINE.loadSec, fuel = 2 * km / BRINE.kmPerL; return { coupled, cap, km, sec, fuel, pin }; }
  function saltRender() {
    const c = state.cfg, b = c && c.brine, body = $('saltBody'); if (!body || !c) return;
    const driveBtn = '<button class="btn" id="saltDrive" type="button">🚗 ขับรถ</button>';
    if (b && b.st === 'away') { body.innerHTML = '<div class="muted">🚛 รถออกไปรับน้ำเค็ม ' + b.ppt + ' ppt จาก ' + b.prov + ' (' + fmt(b.vol) + ' ลบ.ม.) — อีกประมาณ ' + brFmtT(b.dur - (state.simSec - b.t0)) + ' (เวลาเกม) • <b>กลับถึงฟาร์มราว ' + brClock(b.t0 + b.dur) + '</b></div>'; return; }
    const load = b && b.load && b.load.vol > 0.01 ? b.load : null;
    let h = '<div class="row" style="flex-wrap:wrap;margin-bottom:6px">' + driveBtn + '</div>';
    if (load) h += '<div class="muted" style="margin:6px 0">💧 น้ำเค็มในถัง: <b>' + fmt(Math.round(load.vol * 10) / 10) + ' ลบ.ม.</b> ความเค็ม ' + load.ppt + ' ppt (Ca ' + load.ca + ' • Mg ' + load.mg + ' • K ' + load.k + ' • ด่าง ' + load.alk + ' มก./ล.)</div>';
    if (load) {
      if (b.rel) h += '<div class="muted" style="margin:6px 0">💧 กำลังปล่อยลงบ่อผ่านสายยาง ' + BR_RATE + ' ลบ.ม./ชม. (เวลาเกม) — เหลือ ' + fmt(Math.round(load.vol * 10) / 10) + ' ลบ.ม.</div><div class="row"><button class="btn ghost" id="brStop" type="button">⏸ หยุดปล่อย</button></div>';
      else h += '<div class="row" style="margin-top:6px"><button class="btn" id="brRel" type="button">💧 ปล่อยน้ำลงบ่อเลี้ยง</button></div><div class="muted tiny" style="margin-top:4px">รถขึ้นคันบ่อไม่ได้ — จอดรถใกล้คันบ่อ (สายยางยาว ' + HOSE_M + ' ม.) แล้วแตะผิวน้ำเลือกจุดปล่อย • ต้องมีน้ำในบ่อมากกว่า 80 ซม. (ตอนนี้ ' + Math.round((state.water || 0) * 100) + ' ซม.) • ความเค็มคำนวณตามปริมาณน้ำจริงในบ่อ • ปล่อยหมดถังก่อนจึงสั่งรอบใหม่ได้</div>';
      body.innerHTML = h; return;
    }
    h += '<div class="card-t" style="margin-top:8px">🚛 ไปรับน้ำเค็ม</div><div class="muted tiny">เหมาะกับฟาร์มที่เลี้ยงความเค็มต่ำ (0–5 ppt) แล้วต้องเติมความเค็ม</div>';
    h += '<div class="row" style="flex-wrap:wrap;margin:6px 0">' + [80, 100, 200, 300].map((p) => '<button class="btn ghost" data-brp="' + p + '" type="button" style="' + (brSel.ppt === p ? 'outline:2px solid #7fe3ff' : '') + '">' + p + ' ppt</button>').join('') + '</div>';
    h += '<div class="row" style="flex-wrap:wrap;margin:6px 0">' + BRINE.types[brSel.ppt].prov.map((p) => '<button class="btn ghost" data-brv="' + p + '" type="button" style="' + (brSel.prov === p ? 'outline:2px solid #7fe3ff' : '') + '">📍 ' + p + '</button>').join('') + '</div>';
    const brIn = 'display:block;width:100%;box-sizing:border-box;margin-top:4px;height:48px;font-size:22px;font-weight:800;padding:4px 10px;border-radius:10px;border:2px solid #7fe3ff;background:#fff;color:#0e1a38';
    h += '<div style="display:flex;gap:12px;margin-top:8px"><label style="flex:1;font-size:15px;font-weight:700">ค่าน้ำต่อเที่ยว (บาท)<input id="brPrice" type="number" inputmode="decimal" min="0" step="1" placeholder="เช่น 3000" style="' + brIn + '"></label></div>';
    const brC = brPlan().coupled, brOpt = (on, t) => '<button class="btn ghost" data-brm="' + (t ? 'c' : 's') + '" type="button" style="flex:1;' + (on ? 'outline:2px solid #7fe3ff' : '') + '">' + (on ? '☑ ' : '☐ ') + (t ? '1 พ่วง (หัว+พ่วง)' : 'ท่อนหน้าอย่างเดียว') + '</button>';
    h += '<div style="font-size:15px;font-weight:700;margin-top:8px">การบรรทุก (เต็มความจุ)</div><div class="row" style="gap:8px;margin:4px 0">' + brOpt(!brC, false) + brOpt(brC, true) + '</div><input id="brVol" type="hidden">';
    h += '<div class="muted tiny" id="brSum" style="margin:6px 0"></div><div id="brTotal" style="font-size:24px;font-weight:800;text-align:center;margin:6px 0;color:#facc15"></div><div class="row"><button class="btn" id="brGo" type="button">🚛 ส่งรถไปรับ</button></div>';
    const oldPr = $('brPrice') ? $('brPrice').value : ''; body.innerHTML = h; const pl = brPlan(); $('brVol').value = pl.cap; if (oldPr) $('brPrice').value = oldPr; saltSum();
  }
  function saltSum() {
    const pl = brPlan(), v = Math.min(pl.cap, Math.max(0, Number($('brVol').value) || 0)), pr = Math.max(0, Number($('brPrice').value) || 0);
    $('brSum').textContent = 'ระยะทางจาก' + (pl.pin ? 'หมุดบ่อของคุณ' : 'จังหวัดฟาร์ม') + ' ' + Math.round(pl.km) + ' กม. (ไป-กลับ ' + Math.round(2 * pl.km) + ') • ใช้เวลา ' + brFmtT(pl.sec) + ' เวลาเกม • น้ำมัน ' + Math.round(pl.fuel) + ' ลิตร ≈ ' + fmt(Math.round(pl.fuel * PRICE.diesel)) + ' บาท • รถจะกลับถึงฟาร์มราว ' + brClock(state.simSec + pl.sec) + ' • บรรทุก ' + pl.cap + ' ลบ.ม. (' + (pl.coupled ? '1 พ่วง' : 'ท่อนหน้าอย่างเดียว') + ') • ค่าน้ำ ' + fmt(Math.round(pr)) + ' บาท/เที่ยว'; brShowTotal(v, pr);
  }
  /* กดส่งรถต้องกด 2 ครั้ง: ครั้งแรกให้เห็นยอดเงินรวม ราคาที่กรอกเป็นค่าน้ำต่อ 1 เที่ยว ไม่คูณปริมาตร (เจ้าของยืนยัน 2026-12-27) */
  let brAsk = '';
  function brShowTotal(v, pr) {
    const el = $('brTotal'), go = $('brGo'), ask = brAsk === v + '|' + pr && pr > 0;
    if (el) el.textContent = pr > 0 ? 'ค่าน้ำเที่ยวนี้ ' + fmt(Math.round(pr)) + ' บาท' : '';
    if (go) go.textContent = ask ? '✅ ยืนยันส่งรถ — จ่ายค่าน้ำ ' + fmt(Math.round(pr)) + ' บาท' : '🚛 ส่งรถไปรับ';
  }
  function saltOrder() {
    const c = state.cfg, pl = brPlan(), v = Math.min(pl.cap, Math.max(0, Number($('brVol').value) || 0)), pr = Math.max(0, Number($('brPrice').value) || 0);
    if (!(v >= 1)) { toast('ใส่ปริมาตรอย่างน้อย 1 ลบ.ม. ครับ'); return; } if (!(pr > 0)) { toast('กรอกค่าน้ำต่อเที่ยว (บาท) ก่อนครับ'); return; }
    const st = BRINE.types[brSel.ppt], mg = Math.round(39.1 * brSel.ppt * (0.95 + 0.1 * bioRnd(c))), ca = Math.min(BRINE.caMax, Math.round(11.6 * brSel.ppt)), alk = Math.round(BRINE.alkLo + (BRINE.alkHi - BRINE.alkLo) * bioRnd(c));
    if (brAsk !== v + '|' + pr) { brAsk = v + '|' + pr; brShowTotal(v, pr); return; } brAsk = '';
    (c.brineLog || (c.brineLog = [])).push({ at: state.simSec, ppt: brSel.ppt, prov: brSel.prov, vol: v, price: pr, baht: Math.round(pr) });   /* เก็บราคาที่สั่งไว้ดูย้อนหลังในประวัติรุ่น */
    state.cost.brineBaht = (state.cost.brineBaht || 0) + Math.round(pr);   /* ยอดค่าน้ำเค็มแยกบรรทัด (ยังรวมอยู่ใน matBaht ด้วย) */
    state.cost.matBaht = (state.cost.matBaht || 0) + Math.round(pr); state.cost.fuelL = (state.cost.fuelL || 0) + pl.fuel;
    c.brine = { st: 'away', ppt: brSel.ppt, prov: brSel.prov, price: pr, vol: v, km: pl.km, t0: state.simSec, dur: pl.sec, load: { ppt: brSel.ppt, vol: v, ca, mg, k: Math.round(10.9 * brSel.ppt), alk } };
    if (window.__p3SaltTrip) window.__p3SaltTrip(true); $('saltBox').hidden = true;
    log('🚛 ส่งรถไปรับน้ำเค็ม ' + brSel.ppt + ' ppt จาก' + brSel.prov + ' ' + fmt(v) + ' ลบ.ม. (ค่าน้ำต่อเที่ยว ' + fmt(Math.round(pr)) + ' + น้ำมัน ' + Math.round(pl.fuel) + ' ลิตร) — ถึงฟาร์มอีก ~' + brFmtT(pl.sec) + ' (ราว ' + brClock(state.simSec + pl.sec) + ')'); saveGame(true); refreshSim();
  }
  /* ปล่อยน้ำเค็มลงบ่อเลี้ยง (เจ้าของสั่ง 2026-12-22): ลากสายยางจากรถไปจุดที่เลือกบนผิวน้ำ ปล่อยทีละน้อยตามเวลาเกม ผสมด้วย bioFlow (แหล่ง 'brine': แร่ตามที่สุ่มได้ ไม่มีแพลงก์ตอน) */
  const HOSE_M = 45, BR_RATE = 30;   /* ม. / ลบ.ม.ต่อชม. — ค่าประมาณเอง (ปั๊มรถขนน้ำทั่วไป ~20–40 ลบ.ม./ชม.) */
  Object.defineProperty(window, '__saltRel', { configurable: true, get: () => (state.cfg && state.cfg.brine && state.cfg.brine.load && state.cfg.brine.rel) || null });
  function brineSrc(load) {
    const c = state.cfg, sal = load.ppt, k = wqK(sal), H = 1e-8, d = H * H + k.K1 * H + k.K1 * k.K2, a1 = k.K1 * H / d, a2 = k.K1 * k.K2 / d, A = load.alk / 50000;
    c.brineWq = { ca: load.ca / 40078, mg: load.mg / 24305, alk: A, ct: A / (a1 + 2 * a2), sal, k: load.k, mic: {} };
    if (window.Bio && !c.brineBio) { const w = Bio.newWater((c.bseed || 1) + 777, { sal, T: 28 }); Object.keys(w.phy || {}).forEach((q) => { w.phy[q] = 0; }); Object.keys(w.zoo || {}).forEach((q) => { w.zoo[q] = 0; }); w.tan = 0; w.no2 = 0; w.no3 = 0.05; w.po4 = 0; w.det = 0; w.turb = 0; c.brineBio = w; }
  }
  function brStop(msg) { const c = state.cfg, b = c && c.brine; if (b) b.rel = null; if (c) { delete c.brineBio; delete c.brineWq; } saveGame(true); if (msg) { toast('💧 ' + msg); log('💧 หยุดปล่อยน้ำเค็ม — ' + msg); } }
  window.__onSaltSpot = (x, z, why) => {
    const c = state.cfg, b = c && c.brine; if (!b || !b.load || !(b.load.vol > 0.01)) { window.__p3SaltPick = false; return; }
    if (x == null) { toast(why === 'deep' ? 'จุดนี้ลึกเข้าไปในบ่อมากเกินไป — เลือกใกล้ขอบน้ำกว่านี้' : 'จุดนี้อยู่ไกลจากบ่อเกินไป — แตะผิวน้ำใกล้คันบ่อ'); return; }
    const r = window.__p3SaltRig ? window.__p3SaltRig() : null, d = r && r.x != null ? Math.hypot(x - r.x, z - r.z) : null;
    if (d != null && d > HOSE_M) { toast('สายยางยาว ' + HOSE_M + ' ม. แต่จุดนี้ห่างรถ ' + Math.round(d) + ' ม. — ขับรถเข้าใกล้คันบ่อก่อน หรือเลือกจุดที่ใกล้กว่า'); return; }
    if (!(state.water > 0.8)) { window.__p3SaltPick = false; toast('⚠️ ระดับน้ำบ่อเลี้ยงต้องมากกว่า 80 ซม. ถึงจะปล่อยน้ำเค็มได้ (ตอนนี้ ' + Math.round(state.water * 100) + ' ซม.) — สูบน้ำเข้าบ่อก่อน'); return; }
    const room0 = (BR_MAXLV - state.water) * pondArea('culture'); if (!(room0 > 0.05)) { window.__p3SaltPick = false; toast('⚠️ บ่อเลี้ยงเต็มความลึกสูงสุดแล้ว (' + state.water.toFixed(2) + ' / ' + BR_MAXLV.toFixed(1) + ' ม.) ปล่อยน้ำเค็มเพิ่มไม่ได้ — ระบายน้ำออกบางส่วนก่อน'); return; }
    window.__p3SaltPick = false; brineSrc(b.load); b.rel = { x, z, t0: state.simSec }; saveGame(true); brSavedAt = Date.now();
    toast('💧 ต่อสายยางแล้ว กำลังปล่อยน้ำเค็มลงบ่อ ~' + brFmtT(b.load.vol / BR_RATE * 3600) + ' (เวลาเกม)'); log('💧 เริ่มปล่อยน้ำเค็ม ' + b.load.ppt + ' ppt ' + fmt(Math.round(b.load.vol * 10) / 10) + ' ลบ.ม. ลงบ่อเลี้ยง');
  };
  const BR_MAXLV = 3.0;   /* ปล่อยน้ำเค็มได้จนบ่อลึกสูงสุด 3.0 ม. (ไม่ผูกกับระดับเป้าหมาย — เจ้าของสั่ง 2026-12-22) */
  let brSavedAt = 0;
  function brineRelease(dt) {
    const c = state.cfg, b = c && c.brine; if (!b || !b.rel || !b.load) return;
    if (!c.brineWq) brineSrc(b.load);   /* โหลดเกมที่บันทึกไว้ระหว่างปล่อย */
    const r = window.__p3SaltRig ? window.__p3SaltRig() : null; if (r && r.x != null && Math.hypot(b.rel.x - r.x, b.rel.z - r.z) > HOSE_M + 3) { brStop('สายยางตึง — รถห่างจากจุดปล่อยเกินไป (ขับกลับเข้าใกล้แล้วเลือกจุดปล่อยใหม่)'); return; }
    const ar = pondArea('culture'), room = Math.max(0, (BR_MAXLV - state.water) * ar), vol = Math.min(BR_RATE * dt / 3600, b.load.vol, room);
    if (!(vol > 1e-6)) { brStop('บ่อเต็มความลึกสูงสุดแล้ว ปล่อยต่อไม่ได้ — ระบายน้ำออกบางส่วนก่อนแล้วปล่อยใหม่'); return; }
    setLevel('culture', state.water + vol / ar); bioFlow('brine', 'culture', vol, { x: b.rel.x, z: b.rel.z }); b.load.vol -= vol;
    if (b.load.vol > 0.01 && Date.now() - brSavedAt > 20000) { brSavedAt = Date.now(); saveGame(true); }   /* บันทึกระหว่างปล่อยทุก ~20 วิ กันเกมปิดแล้วความเค็มหาย (เจ้าของสั่ง 2026-12-23) */
    if (b.load.vol <= 0.01) { log('💧 ปล่อยน้ำเค็มหมดถังแล้ว — ความเค็มบ่อ ' + (c.wq && c.wq.sal != null ? c.wq.sal.toFixed(1) : '–') + ' ppt'); toast('💧 ปล่อยน้ำเค็มหมดถังแล้ว'); delete c.brineBio; delete c.brineWq; c.brine = null; if (!$('saltBox').hidden) saltRender(); saveGame(true); }
  }
  /* ท่อน้ำล้น 6 นิ้ว (เจ้าของสั่ง 2026-12-22): ปากท่ออยู่ที่ระดับน้ำที่ตั้งไว้ (cfg.level) ไหลลงคลองธรรมชาติ ;
     น้ำสูงกว่า → ไหลออกตามหัวน้ำ Q = Cd·A·√(2gh) (Cd 0.6, ท่อ 0.1524 ม.) ≈ 169·√h ลบ.ม./ชม. ; ไหลไม่ทัน (ฝน/เติมเร็ว) ระดับจึงสูงกว่าเป้าได้ จนถึงสันคันบ่อ BR_MAXLV แล้วล้นข้ามคัน ;
     ไม่มีน้ำเติม → ค่อยๆ ลดลงมาเท่าระดับท่อ ; น้ำที่ไหลออกไม่เปลี่ยนค่าน้ำที่เหลือ ; แก้สมการ d√h/dt เป็นเส้นตรงจึงไม่เพี้ยนตอนเร่งเวลา */
  /* ฝนตก (เจ้าของสั่ง 2026-12-22): แอดมินเปิดที่หลังบ้าน (rainMode) + ช่วงเวลา rainStart→rainEnd (ชั่วโมงเกม ข้ามเที่ยงคืนได้) + ปริมาณรวม rainMm ต่อรอบ ; ตกทุกวันในช่วงนั้น ;
     ความแรงคงที่ = rainMm ÷ ชั่วโมงที่ตก ; น้ำฝนเติมระดับบ่อเลี้ยงโดยตรง (มม. ÷ 1000 เมตร) แล้วท่อน้ำล้นระบายส่วนเกิน */
  function rainNow() {
    const f = window.__simFlags || {}, c = state.cfg; if (!f.rainMode || !state.started || !c) return { k: 0, mmh: 0, on: false };
    const s = Number(f.rainStart), e = Number(f.rainEnd), lv = Number(f.rainLevel), mm = [1, 2, 3, 4].includes(lv) ? null : Number(f.rainMm); if (!(isFinite(s) && isFinite(e) && (mm == null || mm > 0))) return { k: 0, mmh: 0, on: false };
    const dur = ((e - s) % 24 + 24) % 24; if (!(dur > 0)) return { k: 0, mmh: 0, on: false };
    const h = ((6 + state.simSec / 3600) % 24 + 24) % 24, pos = ((h - s) % 24 + 24) % 24; if (pos >= dur) return { k: 0, mmh: 0, on: false };
    const mmh = mm == null ? [1.5, 7, 25, 50][lv - 1] : mm / dur; return { k: Math.max(0.2, Math.min(1, 0.2 + mmh / 25)), mmh, on: true };
  }
  function hoursToRain() {   /* อีกกี่ชั่วโมงเกมฝนจะตก (null = ไม่มีฝน) — ใช้ทำเสียงฟ้าร้องไกลก่อนฝน */
    const f = window.__simFlags || {}; if (!f.rainMode) return null;
    const s = Number(f.rainStart), e = Number(f.rainEnd); if (!(isFinite(s) && isFinite(e) && ((e - s) % 24 + 24) % 24 > 0)) return null;
    const h = ((6 + state.simSec / 3600) % 24 + 24) % 24; return ((s - h) % 24 + 24) % 24;
  }
  function rainTick(dt) {
    const c = state.cfg; if (!c || resDepth) return; const r = rainNow();
    if (r.on && !c.rainOn) { c.rainOn = true; c.rainAcc = 0; log('🌧️ ฝนเริ่มตก ' + r.mmh.toFixed(1) + ' มม./ชม.'); toast('🌧️ ฝนเริ่มตก'); }
    if (!r.on) { if (c.rainOn) { c.rainOn = false; log('🌦️ ฝนหยุดแล้ว ตกรวม ' + (c.rainAcc || 0).toFixed(1) + ' มม.'); toast('🌦️ ฝนหยุดแล้ว'); } return; }
    const d = r.mmh * dt / 3600; c.rainAcc = (c.rainAcc || 0) + d; /* น้ำฝนแทบไม่มีแร่ธาตุ → เจือจางอัลคาไลน์/แคลเซียม/แมกนีเซียม/โพแทสเซียม/ความเค็ม ตามสัดส่วนน้ำฝนต่อน้ำในบ่อ (เจ้าของสั่ง 2026-12-23) */
    if (c.wq && state.water > 0.05) { const w = c.wq, r2 = state.water / (state.water + d / 1000), a0 = w.alk; ['ca', 'mg', 'alk', 'ct', 'sal', 'k'].forEach((q) => { if (w[q] != null) w[q] *= r2; }); alkNote(c, 'rain', (w.alk - a0) * 50000); }
    if (state.water > 0 || state.stocked) state.water = Math.min(BR_MAXLV, state.water + d / 1000);
  }
  const OVF_K = 169 / 3600;
  /* บัญชีอัลคาไลน์รายวันเกม (มก./ล. เทียบ CaCO₃ ; ลบ = ลดลง) ให้แอดมินดูว่าอะไรกินด่าง */
  function alkNote(c, key, mg) { if (!c || !Number.isFinite(mg)) return; const day = Math.floor((6 * 3600 + state.simSec) / 86400); let L = c.alkLog; if (!L || L.day !== day) L = c.alkLog = { day, prev: L ? L.cur : null, cur: {} }; if (!L.cur) L.cur = {}; L.cur[key] = (L.cur[key] || 0) + mg; }
  /* กุ้งดึงแร่ธาตุจากน้ำตามน้ำหนักที่โตขึ้น (ค่าประมาณ รอข้อมูลอ้างอิง): ต่อน้ำหนักเพิ่ม 1 กรัม ดึง Ca 9.6 มก. (ด่าง+คาร์บอน ตาม CaCO₃) และ Mg 1 มก. ; ปรับได้ที่หลังบ้าน alkShrPct */
  const SHR_CA_G = 0.0096, SHR_MG_G = 0.001;
  function shrimpMinerals(c) {
    const pop = state.pop, w = c.wq; if (!state.stocked || !pop || !pop.stats || !w) return; const gain = Number(pop.stats.gain) || 0, key = String(pop.t0 || 0);
    if (c.minKey !== key || !(gain >= c.minGain)) { c.minKey = key; c.minGain = gain; return; }   /* รุ่นใหม่ / โหลดเกมครั้งแรก: เริ่มนับจากตรงนี้ ไม่หักย้อนหลัง */
    const dg = gain - c.minGain; if (!(dg > 0)) return; c.minGain = gain;
    const fl = window.__simFlags || {}, k = fl.alkShrPct != null ? fl.alkShrPct / 100 : 1, V = pondVolL(c); if (!(V > 0) || !(k > 0)) return;
    const ca = Math.min(Math.max(0, w.ca) * 0.5, dg * SHR_CA_G * k / 40.078 / V), mg = Math.min(Math.max(0, w.mg) * 0.5, dg * SHR_MG_G * k / 24.305 / V), a0 = w.alk;
    w.ca -= ca; w.mg -= mg; w.alk = alkStep(w.alk, -2 * ca); w.ct = Math.max(1e-6, w.ct - ca); alkNote(c, 'shr', (w.alk - a0) * 50000);
  }
  function overflowTick(dt) {
    const c = state.cfg; if (!c || !state.started || resDepth || !(c.level > 0)) return;
    const ar = c.rai * 1600; let h = state.water - c.level; if (!(h > 0)) { c.ovfOn = false; return; }
    const was = state.water, s = Math.max(0, Math.sqrt(h) - OVF_K * dt / (2 * ar)); let w = c.level + s * s;
    if (w > BR_MAXLV) { w = BR_MAXLV; if (!c.ovfSpill) { c.ovfSpill = true; log('🌊 น้ำล้นสันคันบ่อ — ระดับสูงเกินท่อน้ำล้นระบายไม่ทัน'); toast('🌊 น้ำล้นคันบ่อแล้ว! ท่อน้ำล้น 6 นิ้วระบายไม่ทัน'); } } else c.ovfSpill = false;
    state.water = w; const out = (was - w) * ar;
    if (!c.ovfOn && out > 0.5) { c.ovfOn = true; log('💧 น้ำเกินระดับที่ตั้งไว้ (' + c.level.toFixed(2) + ' ม.) — ไหลออกท่อน้ำล้น 6 นิ้ว ลงคลองธรรมชาติ'); }
    c.ovfVol = (c.ovfVol || 0) + out;
  }
  function brineTick(dt) {
    brineRelease(dt);
    const c = state.cfg, b = c && c.brine; if (!b || b.st !== 'away' || state.simSec - b.t0 < b.dur) return;
    b.st = 'back'; if (window.__p3SaltTrip) window.__p3SaltTrip(false); log('🚛 รถน้ำเค็มกลับถึงฟาร์มแล้ว — น้ำเค็ม ' + b.ppt + ' ppt ' + fmt(b.vol) + ' ลบ.ม. (Ca ' + b.load.ca + ' • Mg ' + b.load.mg + ' • K ' + b.load.k + ' • ด่าง ' + b.load.alk + ' มก./ล.)'); toast('🚛 รถน้ำเค็มกลับถึงฟาร์มแล้ว'); saveGame(true);
  }
  window.__onSaltTap = (i) => { if (!state.cfg) return; window.__p3SaltPick = false; window.__saltIdx = i; saltRender(); $('saltBox').hidden = false; };
  $('saltClose').addEventListener('click', () => { $('saltBox').hidden = true; });
  $('saltBox').addEventListener('click', (ev) => {
    if (ev.target === $('saltBox')) { $('saltBox').hidden = true; return; }
    const t = ev.target.closest('button'); if (!t) return;
    if (t.id === 'saltDrive') { $('saltBox').hidden = true; if (window.__p3DriveEnter) window.__p3DriveEnter(window.__saltIdx); return; }
    if (t.id === 'brGo') { saltOrder(); return; }
    if (t.id === 'brRel') { $('saltBox').hidden = true; window.__p3SaltPick = true; toast('📍 แตะผิวน้ำใกล้คันบ่อเพื่อเลือกจุดปล่อยน้ำเค็ม (แตะที่รถ = ยกเลิก)'); return; }
    if (t.id === 'brStop') { brStop('หยุดปล่อยตามสั่ง (น้ำที่เหลืออยู่ในถัง)'); saltRender(); return; }
    if (t.dataset.brp) { brSel.ppt = Number(t.dataset.brp); if (BRINE.types[brSel.ppt].prov.indexOf(brSel.prov) < 0) brSel.prov = BRINE.types[brSel.ppt].prov[0]; saltRender(); return; }
    if (t.dataset.brv) { brSel.prov = t.dataset.brv; saltRender(); }
    if (t.dataset.brm) { brSel.coupled = t.dataset.brm === 'c'; saltRender(); }
  });
  $('saltBox').addEventListener('input', (ev) => { if (ev.target.id === 'brPrice' || ev.target.id === 'brVol') saltSum(); });
  function truckTick(dt) {
    ritualTick(); brineTick(dt);
    const c = state.cfg; if (!c || !Array.isArray(c.trucks)) return;
    c.trucks.forEach((tr) => { if (!tr.accOn || tr.accDone || tr.st === 'gone') return; const T = wTc(c), d = T - tr.accT, step = dt / TRUCK_ACC_SEC_PER_C; if (Math.abs(d) <= step) { tr.accT = T; tr.accDone = true; toast('🌡️ รถคันที่ ' + ((tr.q || 0) + 1) + ' ปรับอุณหภูมิถังเท่าน้ำบ่อแล้ว'); } else tr.accT += Math.sign(d) * step; if (!$('truckBox').hidden && truckSel === tr.id) renderTruckAcc(tr); });
    c.trucks.forEach((tr) => { if (tr.st !== 'releasing') return; tr.relP = (tr.relP || 0) + dt / (tr.relDur || 20); if (tr.relP < 1) return;
      tr.st = 'fee'; tr.relDone = true; log('🚚 รถคันที่ ' + ((tr.q || 0) + 1) + ' ปล่อยลูกกุ้ง ' + fmt(tr.n) + ' ตัวลงบ่อแล้ว — รอบันทึกค่าขนส่งก่อนรถกลับ'); showNextFee(); trSync(); });
  }
  // ค่าขนส่งลูกกุ้ง: ปล่อยเสร็จก่อนรถกลับ ขึ้นหน้าต่างให้กรอกค่าขนส่ง (หรือกด "ฟรีค่าขนส่ง") — จ่ายแยกคัน บันทึกเป็น "ค่าใช้จ่ายอื่นๆ" (เจ้าของสั่ง 2026-12-10)
  let feeId = null;
  const plCap = () => { const sp = state.cfg && state.cfg.species; return sp === 'mix' ? 5 : 1; };   // เพดานราคาลูกพันธุ์ต่อตัว (บาท): กุ้งขาว/กุลาดำ ≤ 1 • มีก้ามกราม ≤ 5 (เจ้าของสั่ง 2026-12-17 กันกรอกผิด)
  const plInfoText = () => { const c = state.cfg, pn = c && c.stockPlan; if (!pn) return ''; const st = window.Shrimp && Shrimp.STRAINS[pn.strain] ? Shrimp.STRAINS[pn.strain].name : String(pn.strain), spn = ({ vannamei: 'กุ้งขาว', blacktiger: 'กุ้งกุลาดำ', mix: 'กุ้งขาวผสมก้ามกราม' })[c.species] || '', plt = (PL_TYPES.find((q) => q[0] === pn.pl) || [0, String(pn.pl || '')])[1]; return '🧬 สายพันธุ์ ' + st + (spn ? ' • ' + spn : '') + ' • ขนาดลูกกุ้งที่ปล่อย ' + plt; };
  function showNextFee() {
    if (feeId) return; const c = state.cfg, tr = c && (c.trucks || []).find((q) => q.st === 'fee'); if (!tr) return;
    feeId = tr.id; $('truckBox').hidden = true; $('feeTitle').textContent = '🚚 ค่าขนส่ง — รถคันที่ ' + ((tr.q || 0) + 1) + ' จาก ' + c.trucks.length;
    $('feeInfo').textContent = 'ปล่อยลูกกุ้ง ' + fmt(tr.n) + ' ตัวเสร็จแล้ว กรอกค่าขนส่งของรถคันนี้ (บาท) หรือเลือก "ฟรีค่าขนส่ง" แล้วรถจะกลับ'; $('feeAmt').value = ''; $('feePl').value = c.plPrice != null ? String(c.plPrice) : ''; { const pi = $('feePlInfo'); if (pi) pi.textContent = plInfoText() + ' • ราคาลูกพันธุ์ต้องไม่เกิน ' + plCap() + ' บาท/ตัว'; } plSum(tr); $('feeBox').hidden = false;
  }
  // ค่าลูกพันธุ์ (ตัวละกี่บาท × จำนวนตัวของรถคันนี้) บังคับกรอกพร้อมค่าขนส่ง (เจ้าของสั่ง 2026-12-11) → หมวด "ค่าลูกพันธุ์" ในหน้าต้นทุน ; ราคาที่กรอกจำไว้เป็นค่าเริ่มต้นของรถคันถัดไป
  const plVal = () => { const s = String($('feePl').value || '').trim(); if (s === '') return null; const v = Number(s); return Number.isFinite(v) && v >= 0 ? v : null; };
  function plSum(tr) { const v = plVal(); $('feePlSum').textContent = v == null ? 'กรอกราคาลูกพันธุ์ต่อตัวก่อน (กรอก 0 ได้ถ้าได้ลูกพันธุ์ฟรี)' : 'ลูกพันธุ์ ' + fmt(tr.n) + ' ตัว × ' + v + ' บาท = ' + Math.round(v * tr.n).toLocaleString('en-US') + ' บาท'; }
  $('feePl').addEventListener('input', () => { const tr = trFind(feeId); if (tr) plSum(tr); });
  function finishTruck(tr, baht) {
    const c = state.cfg; if (!c || !tr) return; const pl = plVal(); if (pl == null) { toast('กรอกราคาลูกพันธุ์ ตัวละกี่บาท ก่อนครับ (บังคับกรอก)'); $('feePl').focus(); return; } if (pl > plCap()) { toast('ราคาลูกพันธุ์ต้องไม่เกิน ' + plCap() + ' บาท/ตัว (กรอกผิดหรือเปล่า?)'); $('feePl').focus(); return; } feeId = null; $('feeBox').hidden = true;
    { const plB = Math.round(pl * (tr.n || 0)); c.plPrice = pl; state.cost.plBaht = (state.cost.plBaht || 0) + plB; log('🦐 ค่าลูกพันธุ์รถคันที่ ' + ((tr.q || 0) + 1) + ': ' + fmt(tr.n) + ' ตัว × ' + pl + ' บาท = ' + plB.toLocaleString('en-US') + ' บาท'); }
    if (baht > 0) { state.cost.otherBaht = (state.cost.otherBaht || 0) + baht; log('🚚 ค่าขนส่งลูกกุ้งรถคันที่ ' + ((tr.q || 0) + 1) + ': ' + baht.toLocaleString('en-US') + ' บาท (ค่าใช้จ่ายอื่นๆ)'); } else log('🚚 รถคันที่ ' + ((tr.q || 0) + 1) + ': ฟรีค่าขนส่ง');
    { const lg = state.cost.plLog || (state.cost.plLog = []); lg.push({ q: (tr.q || 0) + 1, n: tr.n || 0, pl: pl, fee: baht > 0 ? baht : 0 }); }   // เก็บรายคันไว้ให้แก้ไขภายหลังได้ (หน้าต้นทุน → ลูกกุ้ง)
    tr.rel = true; tr.st = 'leaving'; const all = c.trucks, left = all.filter((q) => !q.rel).length;
    if (!left && c.stockPlan) { const plan = c.stockPlan; releaseShrimp(plan.strain, plan.total, all.map((q) => ({ x: q.spot.x, z: q.spot.z, n: q.n })), plan.w0); } else if (left) toast('เหลืออีก ' + left + ' คัน');
    trSync(); showNextFee(); try { refreshSim(); } catch (e) { /* ข้าม */ }   /* อัปเดตตัวเลขหน้าต้นทุนทันที */
  }
  $('feeOk').addEventListener('click', () => { const tr = trFind(feeId); if (!tr) return; const v = Math.round(Number($('feeAmt').value)); if (!(v > 0)) { toast('กรอกค่าขนส่งเป็นตัวเลข หรือกด "ฟรีค่าขนส่ง"'); return; } finishTruck(tr, v); });
  $('feeFree').addEventListener('click', () => { const tr = trFind(feeId); if (tr) finishTruck(tr, 0); });
  // ===== แก้ไขข้อมูลลูกกุ้ง (ราคาลูกพันธุ์/ตัว + ค่าขนส่งรายคัน) จากหน้าต้นทุน — เจ้าของสั่ง 2026-12-13 (บางคนกรอกตัวเลขผิด) =====
  function openPlEdit() {
    if (window.__spectate) return; const lg = state.cost && state.cost.plLog || [], list = $('plEditList'); list.textContent = '';
    const mkField = (label, val, key, isInt) => { const w = document.createElement('label'); w.className = 'blab'; w.textContent = label; const i = document.createElement('input'); i.type = 'text'; i.setAttribute('data-numpad', '1'); if (isInt) i.setAttribute('data-int', '1'); i.setAttribute('autocomplete', 'off'); i.setAttribute('inputmode', isInt ? 'numeric' : 'decimal'); i.value = String(val); i.dataset.k = key; i.style.cssText = 'width:100%;box-sizing:border-box;margin-top:4px;padding:12px 14px;font-size:20px;font-weight:700;border-radius:12px;border:1px solid var(--line);background:#0e1730;color:var(--text);text-align:right'; w.appendChild(i); window.__numpadApply && window.__numpadApply(i); return w; };
    if (lg.length) { $('plEditInfo').textContent = 'แก้ราคาลูกพันธุ์ตัวละ (บาท) และค่าขนส่งของแต่ละคัน — ยอดต้นทุนจะปรับตามให้'; lg.forEach((e, k) => { const box = document.createElement('div'); box.className = 'adm-card'; box.dataset.i = String(k); const t = document.createElement('b'); t.style.fontSize = '1em'; t.textContent = 'รถคันที่ ' + e.q + ' • ลูกกุ้ง ' + fmt(e.n) + ' ตัว'; box.append(t, mkField('ราคาลูกพันธุ์ ตัวละ (บาท)', e.pl, 'pl', false), mkField('ค่าขนส่งคันนี้ (บาท)', e.fee || 0, 'fee', true)); list.appendChild(box); }); }
    else if ((state.cost.plBaht || 0) > 0) { $('plEditInfo').textContent = 'เกมนี้บันทึกก่อนมีระบบแก้ไขรายคัน — แก้ได้เฉพาะยอดรวมค่าลูกพันธุ์ (ค่าขนส่งแก้ไม่ได้)'; const box = document.createElement('div'); box.className = 'adm-card'; box.dataset.legacy = '1'; box.appendChild(mkField('รวมค่าลูกพันธุ์ (บาท)', Math.round(state.cost.plBaht), 'total', true)); list.appendChild(box); }
    else { toast('ยังไม่มีข้อมูลลูกกุ้งให้แก้ไข (ต้องปล่อยกุ้งและกรอกราคาก่อน)'); return; }
    $('plEditBox').hidden = false;
  }
  function savePlEdit() {
    const lg = state.cost.plLog || [], num = (el) => { const s = String(el.value || '').trim(); if (s === '') return null; const v = Number(s); return Number.isFinite(v) && v >= 0 ? v : null; };
    const boxes = qsa('#plEditList > div'); let bad = false, dPl = 0, dFee = 0; const upd = [];
    boxes.forEach((b) => { if (b.dataset.legacy) { const v = num(b.querySelector('[data-k=total]')); if (v == null) bad = true; else dPl += Math.round(v) - Math.round(state.cost.plBaht || 0); return; }
      const e = lg[Number(b.dataset.i)], p = num(b.querySelector('[data-k=pl]')), f = num(b.querySelector('[data-k=fee]')); if (!e || p == null || f == null) { bad = true; return; }
      dPl += Math.round(p * e.n) - Math.round(e.pl * e.n); dFee += Math.round(f) - Math.round(e.fee || 0); upd.push([e, p, Math.round(f)]); });
    if (bad) { toast('กรอกตัวเลขให้ครบทุกช่อง (0 ได้ ติดลบไม่ได้)'); return; } if (upd.some(([e, p]) => p > plCap())) { toast('ราคาลูกพันธุ์ต้องไม่เกิน ' + plCap() + ' บาท/ตัว'); return; }
    upd.forEach(([e, p, f]) => { e.pl = p; e.fee = f; if (state.cfg) state.cfg.plPrice = p; });
    state.cost.plBaht = Math.max(0, Math.round((state.cost.plBaht || 0) + dPl)); state.cost.otherBaht = Math.max(0, Math.round((state.cost.otherBaht || 0) + dFee));
    log('✏️ แก้ไขข้อมูลลูกกุ้ง: ค่าลูกพันธุ์ ' + (dPl >= 0 ? '+' : '') + dPl.toLocaleString('en-US') + ' บาท • ค่าขนส่ง ' + (dFee >= 0 ? '+' : '') + dFee.toLocaleString('en-US') + ' บาท'); $('plEditBox').hidden = true; try { saveGame(true); } catch (e) { /* ข้าม */ } try { refreshSim(); } catch (e) { /* ข้าม */ } toast('✅ แก้ไขข้อมูลลูกกุ้งแล้ว');
  }
  $('costPlRow').addEventListener('click', openPlEdit); $('costPlRow').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') openPlEdit(); });
  $('plEditCancel').addEventListener('click', () => { $('plEditBox').hidden = true; }); $('plEditOk').addEventListener('click', savePlEdit); $('plEditBox').addEventListener('click', (e) => { if (e.target === $('plEditBox')) $('plEditBox').hidden = true; });
  /* ===== หน้าต่างเครดิต (เจ้าของสั่ง 2026-12-27): สิทธิ์การได้รับ • แคมเปญ • เติมเครดิต (2 หัวข้อหลังรออัปเดต) ===== */
  (function creditBox() {
    const box = $('creditBox'), body = $('creditBody'); let tab = 'earn', data = null, bal = null, seen = null, busy = false;
    const chip = () => { if (bal != null && !window.__spectate) $('chipCash').textContent = bal.toLocaleString('th-TH'); };
    async function refresh() {   // ยอดเพิ่มขึ้น (จากฝั่งไหนก็ตาม) = บอกผู้เล่น
      if (busy || document.hidden) return; busy = true;
      try { const r = await fetch('/api/game/credits', { credentials: 'same-origin', cache: 'no-store' }); if (r.ok) { const j = await r.json(); if (seen != null && j.balance > seen) toast('💰 +' + (j.balance - seen).toLocaleString('th-TH') + ' เครดิต'); else if (seen != null && j.balance < seen) toast('💰 −' + (seen - j.balance).toLocaleString('th-TH') + ' เครดิต'); seen = bal = Number(j.balance) || 0; chip(); if (j.idleLost) { const m = '💤 ไม่ได้เข้าเกมหลายวัน ถูกหัก ' + Number(j.idleLost).toLocaleString('th-TH') + ' เครดิต'; setTimeout(() => toast(m), 1500); log(m); } } } catch (e) { /* ข้าม */ }
      busy = false;
    }
    let nextAt = 0; const flash = (msg) => { const wait = Math.max(0, nextAt - Date.now()); nextAt = Date.now() + wait + 700; setTimeout(() => { const d = document.createElement('div'); d.className = 'credit-float'; d.textContent = msg; d.style.marginLeft = Math.round(Math.random() * 60 - 30) + 'px'; $('stage').appendChild(d); if (window.__clickSound) window.__clickSound.coin(); setTimeout(() => d.remove(), 3800); }, wait); };   /* ได้เครดิต = ป้ายลอยขึ้นแบบสติกเกอร์ + เสียงหยอดกระปุก ; ได้พร้อมกันหลายอย่างขึ้นทีละอัน */
    const gain = (j) => { if (!j || !j.got) return; if (j.got < 0) { flash('💰 −' + (-j.got).toLocaleString('th-TH') + ' เครดิต'); if (j.balance != null) { seen = bal = j.balance; chip(); } return; } flash('💰 +' + j.got.toLocaleString('th-TH') + ' เครดิต'); if (j.balance != null) { seen = bal = Math.max(bal || 0, j.balance); chip(); } };   /* ได้เครดิต = ยอดขึ้นทันทีจากคำตอบของเซิร์ฟเวอร์ */
    window.__creditGain = gain;
    /* ของขวัญจากหมา (เจ้าของสั่ง 2026-12-30) : เข้าฟาร์มมาแล้วยังมีสิทธิ์วันนี้ = หมาคาบกล่องมาให้ แตะที่หมาเพื่อเปิด */
    { let asked = false; const ask = setInterval(async () => { if (window.__spectate) return; if (!state.started || !state.cfg || !window.__p3DogGift) return; clearInterval(ask); if (asked) return; asked = true;
        try { const r = await fetch('/api/game/dog-gift', { credentials: 'same-origin', cache: 'no-store' }); if (r.ok && (await r.json()).ready) { window.__p3DogGift(true); toast('🎁 หมาคาบของขวัญมาให้ แตะที่หมาได้เลย'); } } catch (e) { /* ออฟไลน์ : ข้าม */ } }, 3000); }
    window.__dogGiftClaim = async () => { try { const r = await fetch('/api/game/dog-gift', { method: 'POST', credentials: 'same-origin' }), j = await r.json(); if (j.got) { gain(j); toast('🎁 ได้ของขวัญ +' + j.got + ' เครดิต'); log('🎁 หมาคาบของขวัญมาให้ +' + j.got + ' เครดิต'); } else toast('🎁 ของขวัญวันนี้รับไปแล้ว'); } catch (e) { toast('เปิดของขวัญไม่สำเร็จ ลองเข้าใหม่อีกครั้ง'); } };
    window.__credit = (type, key, extra) => { if (window.__spectate) return; fetch('/api/game/credit-event', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ type, key: String(key || (Date.now().toString(36) + Math.random().toString(36).slice(2, 7))) }, extra || {})) }).then((r) => (r.ok ? r.json() : null)).then(gain).catch(() => {}); };
    setTimeout(refresh, 4000); setInterval(refresh, 20000);   /* รายการฝั่งเซิร์ฟเวอร์ (สติกเกอร์ • เยี่ยม • อันดับ) */ setInterval(chip, 2000);
    let wasFull = null;   // เอาน้ำเข้าจนถึงระดับที่ตั้งไว้ (นับตอนเปลี่ยนจากยังไม่เต็ม → เต็ม)
    setInterval(() => { const c = state.cfg; if (!c || !state.started || window.__spectate) { wasFull = null; return; } const full = state.water > 0.5 && state.water >= (Number(c.level) || 0) - 0.02; if (full && wasFull === false) window.__credit('fill_pond', cropKey((c.harvestLog || []).length)); wasFull = full; }, 2000);
    let lastDay = null, lastFarm = null;   // ผ่านไป 1 วันในเกม
    setInterval(() => { const c = state.cfg; if (!c || !state.started || window.__spectate) { lastDay = null; return; } const d = Math.floor(state.simSec / 86400), farm = cropKey(0); if (farm === lastFarm && lastDay != null && d > lastDay) for (let i = Math.max(lastDay, d - 3) + 1; i <= d; i++) window.__credit('game_day', farm + '.' + i); lastDay = d; lastFarm = farm; }, 3000);
    const line = (l, r) => { const d = document.createElement('div'); d.style.cssText = 'display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px solid rgba(148,163,184,.18)'; const a = document.createElement('span'); a.textContent = l; const b = document.createElement('b'); b.style.textAlign = 'right'; b.textContent = r; d.append(a, b); body.appendChild(d); };
    const note = (t) => { const d = document.createElement('div'); d.className = 'muted'; d.style.cssText = 'padding:10px 0'; d.textContent = t; body.appendChild(d); };
    function draw() {
      body.textContent = ''; qsa('#creditBox [data-ct]').forEach((b) => b.classList.toggle('ghost', b.dataset.ct !== tab));
      const admBtn = box.querySelector('[data-ct="adm"]'); if (admBtn) admBtn.hidden = !(data && data.admin);
      if (tab === 'adm') { drawAdm(); return; }
      if (tab !== 'earn' && tab !== 'week') { note('⏳ รออัปเดต'); return; }
      if (!data) { note('กำลังโหลด…'); return; }
      if (data.error) { note('โหลดข้อมูลไม่สำเร็จ ลองเปิดใหม่อีกครั้ง'); return; }
      if (!data.on) { note('เร็ว ๆ นี้ — ยังไม่เริ่มแจกเครดิต'); if (data.why) note('🔧 แอดมิน: ' + data.why); }
      if (data.sim) note('🧪 โหมดทดลอง — เครดิตจำลอง ไม่หักกองกลาง');
      if (tab === 'week') { const p = data.pool; if (!p) return; const f = (v) => v.toLocaleString('th-TH') + ' เครดิต'; line('เครดิตกลางคงเหลือ', f(p.remaining)); line('เติมสัปดาห์นี้', f(p.weekAdded)); line('แจกไปแล้วสัปดาห์นี้', f(p.weekUsed)); note('เครดิตที่ผู้เล่นได้รับจะหักจากกองกลาง • กองหมดจะหยุดแจกจนกว่าจะมีการเติม'); return; }
      const num = (v) => (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('th-TH');
      if (data.on) { line('รวมได้รับ', num(data.earned || 0) + ' เครดิต'); line('ถูกหัก', num(-(data.lost || 0)) + ' เครดิต'); line('ยอดเครดิตคงเหลือ', num((data.earned || 0) - (data.lost || 0)) + ' เครดิต'); }
      if (data.on && data.pool) line('เครดิตกลางคงเหลือ', data.pool.remaining.toLocaleString('th-TH') + ' เครดิต');
      data.rules.forEach((r) => line(r.label, data.on ? num(r.mine || 0) : ''));   /* ท้ายหัวข้อ = ยอดที่ผู้เล่นคนนี้ได้จริงจากหัวข้อนั้น (ไม่บอกอัตราแจก) (เจ้าของสั่ง 2026-12-28) */
    }
    /* แท็บแอดมิน: เครดิตของผู้เล่นทุกคน + รายการล่าสุด อัปเดตเองทุก 10 วิ ; แตะชื่อ = ดูแยกหัวข้อ */
    let adm = null, admOpen = '';
    async function loadAdm() { try { const r = await fetch('/api/game/credit-admin', { credentials: 'same-origin', cache: 'no-store' }); adm = r.ok ? await r.json() : { error: 1 }; } catch (e) { adm = { error: 1 }; } if (tab === 'adm' && !box.hidden) draw(); }
    function drawAdm() {
      if (!adm) { note('กำลังโหลด…'); return; }
      if (adm.error) { note('โหลดข้อมูลไม่สำเร็จ ลองเปิดใหม่อีกครั้ง'); return; }
      const n = (v) => (v < 0 ? '−' : v > 0 ? '+' : '') + Math.abs(v).toLocaleString('th-TH');
      line('เครดิตกลางคงเหลือ', adm.pool.remaining.toLocaleString('th-TH') + ' เครดิต'); line('อยู่ในมือผู้เล่นรวม', adm.players.reduce((a, p) => a + p.balance, 0).toLocaleString('th-TH') + ' เครดิต');
      note('👥 ผู้เล่น ' + adm.players.length + ' คน (แตะชื่อเพื่อดูแยกหัวข้อ)');
      adm.players.forEach((p) => { line(p.name, p.balance.toLocaleString('th-TH') + ' เครดิต  (ได้ ' + p.earned.toLocaleString('th-TH') + ' / หัก ' + p.lost.toLocaleString('th-TH') + ')'); const row = body.lastChild; row.style.cursor = 'pointer'; row.addEventListener('click', () => { admOpen = admOpen === p.name ? '' : p.name; draw(); }); if (admOpen === p.name) Object.keys(p.by).forEach((k) => { line('　• ' + k, n(p.by[k])); body.lastChild.style.fontSize = '.85em'; }); });
      note('🕒 รายการล่าสุด');
      adm.recent.forEach((r) => { line(new Date(r.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' ' + r.name + ' — ' + r.label + (r.test ? ' (ทดลอง)' : ''), n(r.amount)); body.lastChild.style.fontSize = '.85em'; });
    }
    setInterval(() => { if (tab === 'adm' && !box.hidden && !document.hidden) loadAdm(); }, 10000);
    async function open() { hvCloseOthers(); box.hidden = false; tab = 'earn'; draw(); await refresh(); try { const r = await fetch('/api/game/credit-rules', { credentials: 'same-origin' }); data = r.ok ? await r.json() : { error: 1 }; } catch (e) { data = { error: 1 }; } draw(); }
    $('creditChip').addEventListener('click', open); $('creditClose').addEventListener('click', () => { box.hidden = true; });
    box.addEventListener('click', (e) => { if (e.target === box) box.hidden = true; const b = e.target.closest('[data-ct]'); if (b) { tab = b.dataset.ct; draw(); if (tab === 'adm') loadAdm(); } });
  })();
  // ===== แป้นตัวเลขในเกม: มือถือแนวตั้ง (เวทีหมุน) ใช้แป้นของเกมแทนแป้นเครื่อง — ช่องที่มี data-numpad =====
  (function numpad() {
    const kb = $('numKb'); let cur = null; const portrait = () => !!(window.matchMedia && window.matchMedia('(orientation: portrait)').matches);
    const fire = () => { if (cur) cur.dispatchEvent(new Event('input', { bubbles: true })); };
    function type(c) { if (!cur) return; let v = cur.value; if (c === '.') { if (cur.dataset.int === '1' || v.indexOf('.') >= 0) return; if (v === '') v = '0'; } if (v.length >= 12) return; cur.value = v + c; fire(); }
    function render() { kb.textContent = ''; const mk = (l, fn, cls) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'nk' + (cls ? ' ' + cls : ''); b.textContent = l; b.addEventListener('click', fn); kb.appendChild(b); }; '1234567890'.split('').forEach((c) => mk(c, () => type(c))); mk('.', () => type('.')); mk('⌫', () => { if (cur) { cur.value = cur.value.slice(0, -1); fire(); } }, 'wide'); mk('เสร็จ', hide, 'wide go'); }
    function show(inp) { if (cur && cur !== inp) cur.classList.remove('np-on'); cur = inp; inp.classList.add('np-on'); if (kb.hidden) { render(); kb.hidden = false; document.body.classList.add('numpad-open'); } }
    function hide() { if (cur) cur.classList.remove('np-on'); cur = null; kb.hidden = true; document.body.classList.remove('numpad-open'); }
    function apply(inp) { if (portrait()) { inp.readOnly = true; inp.setAttribute('inputmode', 'none'); } else { inp.readOnly = false; inp.setAttribute('inputmode', inp.dataset.int === '1' ? 'numeric' : 'decimal'); } }
    /* ช่องตัวเลขที่สร้างทีหลัง (จำนวนลูกกุ้ง ราคา ค่าจ้าง ฯลฯ) ก็ใช้แป้นของเกมด้วย — แปลงตั้งแต่ตอนช่องถูกสร้าง (แปลงตอนแตะจะทำให้แตะครั้งแรกไม่ขึ้นแป้น) ; หน้าตั้งค่าฟาร์มตั้งตรงอยู่แล้วจึงเว้น (เจ้าของแจ้ง 2026-12-27) */
    function adopt(root) { if (!root || !root.querySelectorAll) return; const list = Array.from(root.querySelectorAll('input[type=number]')); if (root.matches && root.matches('input[type=number]')) list.push(root); list.forEach((i) => { if (i.closest('#setup')) return; if (i.inputMode === 'numeric') i.dataset.int = '1'; i.type = 'text'; i.setAttribute('data-numpad', '1'); apply(i); }); }
    adopt($('stage')); try { new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach(adopt))).observe($('stage'), { childList: true, subtree: true }); } catch (e) { /* ข้าม */ }
    window.__numpadApply = apply; qsa('[data-numpad]').forEach(apply);
    try { window.matchMedia('(orientation: portrait)').addEventListener('change', () => { qsa('[data-numpad]').forEach(apply); hide(); }); } catch (e) { /* ข้าม */ }
    document.addEventListener('click', (e) => { const t = e.target, inp = t.closest && t.closest('[data-numpad]'); if (inp && portrait()) { show(inp); return; } if (t.closest && t.closest('#numKb')) return; if (!kb.hidden) hide(); });
  })();
  function trNormalize() { const c = state.cfg; if (!c || !Array.isArray(c.trucks)) return; c.trucks.forEach((t) => { if (t.st === 'releasing') { t.rel = true; t.st = 'leaving'; } if (t.st === 'fee') { t.st = 'parked'; } if (t.st !== 'gone') { t.x = null; t.z = null; t.hd = null; t.delay = 0; t.prevTh = null; if (t.st === 'wait') t.st = 'drive_in'; else if (t.st === 'parked') t.st = 'to_spot'; } }); trSync(); }
  // กดปุ่มปล่อยกุ้งสำเร็จ = ยืนยันการปล่อย ปิดป๊อปอัพทันที (เจ้าของสั่ง 2026-12-06)
  function releasePanel(box, wet) {
    const c = state.cfg; $('bioTitle').textContent = '🦐 กุ้ง'; $('bioNote').textContent = state.stocked ? '' : 'ยังไม่ได้ปล่อยกุ้ง — ' + (wet ? 'บ่อมีน้ำแล้ว เลือกสายพันธุ์/จำนวนแล้วปล่อยลูกกุ้ง (เลือกขนาด PL ได้)' : 'บ่อยังไม่มีน้ำ');
    const wrap = document.createElement('div'); wrap.className = 'rel-shrimp';
    const lab1 = document.createElement('label'); lab1.className = 'blab'; lab1.textContent = 'สายพันธุ์กุ้งขาว'; const sel = document.createElement('select'); const SEL_STRAINS = ['cpf', 'tpp', 'sis', 'sai', 'bur'];   /* เลือกได้เฉพาะ 5 สายพันธุ์นี้ (เจ้าของสั่ง 2026-12-11 ตัด CB line ออกต่อ) — API / BDS / อื่นๆ ยังอยู่ในโมดูลแต่ซ่อนจากรายการเลือก */
    Object.keys(Shrimp.STRAINS).filter((k) => SEL_STRAINS.indexOf(k) >= 0).forEach((k) => { const o = document.createElement('option'); o.value = k; o.textContent = Shrimp.STRAINS[k].name; sel.appendChild(o); }); sel.value = SEL_STRAINS.indexOf(c.shrimpStrain) >= 0 ? c.shrimpStrain : 'cpf'; lab1.appendChild(sel);
    const labP = document.createElement('label'); labP.className = 'blab'; labP.textContent = 'ขนาดลูกกุ้ง (PL) ตอนปล่อย'; const plSel = document.createElement('select'); PL_TYPES.forEach((q) => { const o = document.createElement('option'); o.value = q[0]; o.textContent = q[1]; plSel.appendChild(o); }); plSel.value = (c.stockPlan && c.stockPlan.pl) || 'pl12'; plSel.disabled = !!(c.stockPlan && c.trucks && c.trucks.length); labP.appendChild(plSel);
    const lab2 = document.createElement('label'); lab2.className = 'blab'; const max = c.rai * 300000; lab2.textContent = 'จำนวนลูกกุ้ง (ตัว) สูงสุด ' + fmt(max); const inp = document.createElement('input'); inp.type = 'number'; inp.min = 1000; inp.max = max; inp.step = 10000; inp.value = Math.min(max, c.stock || 150000); lab2.appendChild(inp);
    const info = document.createElement('div'); info.className = 'muted tiny'; const upd = () => { const n = Number(inp.value) || 0; info.textContent = 'ความหนาแน่น ' + (n / (c.rai * 1600 * Math.max(0.3, state.water || c.level || 1.2))).toFixed(1) + ' ตัว/ลบ.ม. • ลูกกุ้งตัวเล็กกินได้เฉพาะเม็ดเล็ก (เบอร์ 01–02) เม็ดใหญ่เกินปากจะกินไม่ได้ • ช่วงแรกพึ่งอาหารธรรมชาติ (แพลงก์ตอน/สัตว์หน้าดิน) — เตรียมน้ำให้พร้อมก่อนปล่อย';  }; inp.addEventListener('input', upd); upd();
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; const plan = c.stockPlan && c.trucks && c.trucks.length;
    const nTr = () => Math.max(1, Math.ceil((Number(inp.value) || 0) / TRUCK_MAX)); b.textContent = plan ? '🚚 รถกำลังดำเนินการ — เปิดฉากบ่อ' : '🚚 เรียกรถขนส่งลูกกุ้ง (' + nTr() + ' คัน)'; inp.addEventListener('input', () => { if (!plan) b.textContent = '🚚 เรียกรถขนส่งลูกกุ้ง (' + nTr() + ' คัน)'; });
    b.disabled = !wet; b.addEventListener('click', () => { if (plan) { $('bioBox').hidden = true; bioKey = null; if (window.__openPond3d) window.__openPond3d(); return; } b.disabled = true; fetch('/api/sim/pl-weight?id=' + encodeURIComponent(plSel.value), { cache: 'no-store' }).then((r) => r.json()).then((j) => { b.disabled = !wet; if (!(j && j.w > 0)) { toast('โหลดขนาดลูกกุ้งไม่ได้ ลองใหม่อีกครั้ง'); return; } orderTrucks(sel.value, Number(inp.value), plSel.value, j.w); }).catch(() => { b.disabled = !wet; toast('โหลดขนาดลูกกุ้งไม่ได้ ลองใหม่อีกครั้ง'); }); });
    const note = document.createElement('div'); note.className = 'muted tiny'; note.textContent = 'รถขนส่ง 1 คันบรรทุกลูกกุ้งได้ไม่เกิน ' + fmt(TRUCK_MAX) + ' ตัว — ถ้ามากกว่านั้นเพิ่มจำนวนรถ • แตะผิวน้ำใกล้คันบ่อเพื่อเลือกจุดปล่อย แล้วแตะที่รถเพื่อปล่อย';
    const labE = document.createElement('div'); labE.className = 'mode-pick';   /* เลือกโหมดการเล่น: ทดลองเล่น (เครื่องยนต์เดิม) ค่าเริ่มต้น / Full Management (เครื่องยนต์กุ้งแบบใหม่ ทดสอบใช้งานฟรี) */
    { const urlPop = /[?&]pop=1/.test(location.search), isMob = (() => { try { return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (window.matchMedia && matchMedia('(pointer: coarse)').matches); } catch (e) { return false; } })(); let full = urlPop || isMob;   /* มือถือ: Full Management เป็นค่าเริ่มต้น (ผู้เล่นเลือกทดลองเล่นเองได้) — เจ้าของสั่ง 2026-12-16 */ try { localStorage.setItem('popEngine', full ? '1' : '0'); } catch (e) { /* ไม่มี localStorage */ }   // เริ่มที่ "ทดลองเล่น" ทุกครั้งที่เปิดฟอร์ม (เจ้าของสั่ง 2026-12-15)
      const mk = (val, title, sub, badge, bcls) => { const lb = document.createElement('label'); lb.className = 'mode-card' + ((val === 'full') === full ? ' on' : ''); const rd = document.createElement('input'); rd.type = 'radio'; rd.name = 'engMode'; rd.value = val; rd.checked = (val === 'full') === full; const tx = document.createElement('div'); tx.className = 'mc-tx'; const t1 = document.createElement('b'); t1.textContent = title; const t2 = document.createElement('small'); t2.textContent = sub; tx.append(t1, t2); const bd = document.createElement('span'); bd.className = 'mc-badge ' + bcls; bd.textContent = badge; lb.append(rd, tx, bd);
        rd.addEventListener('change', () => { full = val === 'full'; try { localStorage.setItem('popEngine', full ? '1' : '0'); } catch (e) { /* ไม่มี localStorage */ } labE.querySelectorAll('.mode-card').forEach((x) => x.classList.toggle('on', x === lb)); toast(full ? '🌟 รอบปล่อยกุ้งนี้ใช้ Full Management (ทดสอบใช้งานฟรี)' : '🎓 รอบปล่อยกุ้งนี้ใช้โหมดทดลองเล่น (ฝึกการใช้งาน)'); }); return lb; };
      const hd = document.createElement('div'); hd.className = 'mode-h'; hd.textContent = 'โหมดการเล่น (เลือกก่อนปล่อยกุ้ง)'; labE.append(hd, mk('trial', '🎓 ทดลองเล่น', 'ฝึกการใช้งาน — โหมดเดิมของเกม', 'PRACTICE', 'b-prac'), mk('full', '🌟 Full Management', 'จำลองพฤติกรรมกุ้งเชิงลึก (การกิน การโต FCR) — เครื่องยนต์ใหม่', 'FREE TRIAL · ทดสอบใช้งานฟรี', 'b-full')); }
    if (window.Shrimp && Shrimp.popAvailable && Shrimp.popAvailable()) wrap.append(lab1, labP, lab2, labE, info, b, note); else wrap.append(lab1, labP, lab2, info, b, note); box.appendChild(wrap);
  }
  // อุณหภูมิน้ำ (เจ้าของสั่งเขียนใหม่ 2026-12-02): น้ำเก็บความร้อนได้ — ตามอุณหภูมิอากาศช้าๆ (ค่าเฉลี่ยน้ำ Tm ไล่ตาม อากาศ−2 ด้วยค่าคงที่เวลา ~30 ชม. → ถ้าอากาศเย็นลงจริง 2–3 วัน น้ำถึงค่อยเย็นลง)
  // + แกว่งรอบวันเล็กน้อย (30% ของส่วนต่างอากาศกับ Tm) และจำกัดให้ต่างจากค่าเฉลี่ยไม่เกิน ±3.5 °C → ช่วงรอบวันไม่เกิน 7 °C จากค่าสูงสุดของวัน
  function wTc(c) { return c && c.waterT != null ? c.waterT : (c && c.airT != null ? c.airT : 28.5) - 1; }   // อุณหภูมิน้ำ = อากาศจริง −1 °C (เจ้าของสั่ง 2026-12-14 แทนสูตรน้ำเก็บความร้อนช้าๆ เดิม)
  // วันแรกในเกม = อากาศ "วันนี้" : ข้อมูลเริ่มย้อนหลัง 2 วัน จึงเลื่อนไป 48 ชม. (เจ้าของสั่ง 2026-12-21)
  const wxGame = (c, hrs) => Bio.wxAt(c.wx, hrs + (c.wx && c.wx.t && c.wx.t.length >= 96 ? 48 : 0));
  // น้ำเก็บความร้อน (เจ้าของเลือก 2026-12-21 แทนกฎ อากาศ −1): น้ำ = ค่าเฉลี่ยอากาศรอบ 24 ชม. + 35% ของส่วนแกว่ง ตามหลัง 2 ชม. → แกว่งวันละราว 2–3 °C
  function stepWaterT(c, hrs) {
    let sum = 0; for (let k = -12; k < 12; k += 2) sum += wxGame(c, hrs + k).T;
    const mean = sum / 12; c.waterTm = mean; c.waterT = mean + 0.35 * (wxGame(c, hrs - 2).T - mean);
  }
  // อุณหภูมิน้ำโหมดทดสอบ (สุ่มรายวัน อยู่ใน 28–34 °C): วัน d เริ่ม 06:00 → ขึ้นจาก min(d) ถึง max(d) ที่ชั่วโมงสูงสุด pk(d) (13–15 น.) แล้วลงไปหา min(d+1) ตอน 06:00 วันถัดไป (ต่อเนื่องไม่กระโดด)
  function fixedWaterT(seed, hrs) {
    const r = (d, k) => { let x = Math.imul((seed | 0) ^ Math.imul(d + 1000, 0x9E3779B1) ^ Math.imul(k, 0x85EBCA6B), 0x27d4eb2d); x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; return ((x >>> 0) % 100000) / 100000; };
    const mn = (d) => 28 + 1.6 * r(d, 1), mx = (d) => 32.4 + 1.6 * r(d, 2), t6 = hrs - 6, di = Math.floor(t6 / 24), ph = t6 - di * 24, rise = 7 + 2 * r(di, 3);
    const frac = ph < rise ? 0.5 - 0.5 * Math.cos(Math.PI * ph / rise) : 0.5 + 0.5 * Math.cos(Math.PI * (ph - rise) / (24 - rise));
    return ph < rise ? mn(di) + (mx(di) - mn(di)) * frac : mn(di + 1) + (mx(di) - mn(di + 1)) * frac;
  }
  // ===== ปักหมุดบ่อ (เจ้าของสั่ง 2026-12-21) =====
  const provCenter = (name) => { const ll = Bio.provLatLon(name || 'สมุทรสาคร'); return { lat: ll[0], lon: ll[1] }; };
  function pinLabel() { const b = $('fPinBtn'), i = $('fPin'); if (b && i) b.textContent = i.value ? '📍 ปักหมุดแล้ว ' + i.value + ' (แตะแก้)' : '📍 ปักหมุดบ่อ (อากาศใกล้เคียงขึ้น)'; }
  function pinGame() {
    const c = state.cfg; if (!c || window.__spectate) return;
    PinMap.open(c.pin, c.pin || provCenter(c.province), (p) => { c.pin = p; if ($('fPin')) $('fPin').value = p ? p.lat + ',' + p.lon : ''; pinLabel(); log(p ? '📍 ปักหมุดบ่อ ' + p.lat + ', ' + p.lon : '📍 เอาหมุดออก ใช้ค่าจังหวัด ' + c.province); wxEnsure._busy = false; wxEnsure(true); saveGame(true); });
  }
  if ($('fPinBtn')) { $('fPinBtn').addEventListener('click', () => { const i = $('fPin'); PinMap.open(PinMap.parse(i.value), PinMap.parse(i.value) || provCenter($('fProvince').value), (p) => { i.value = p ? p.lat + ',' + p.lon : ''; pinLabel(); }); }); $('fProvince').addEventListener('change', () => { $('fPin').value = ''; pinLabel(); }); setInterval(() => { if (!$('setup').hidden) pinLabel(); }, 700); }
  if ($('wxmPin')) $('wxmPin').addEventListener('click', () => { $('wxModeBox').hidden = true; pinGame(); });
  function openWxMode() {   // แตะชิปอากาศ → เลือกโหมดอุณหภูมิระหว่างเล่น (เจ้าของสั่ง 2026-12-14) เหมือนตอนตั้งค่าฟาร์ม
    const c = state.cfg, box = $('wxModeBox'); if (!c || !box || window.__spectate) return; const cur = c.tempMode === 'fixed' ? 'fixed' : 'real';
    [['real', 'wxmReal'], ['fixed', 'wxmFixed']].forEach((q) => { const b = $(q[1]); b.classList.toggle('on', q[0] === cur); b.onclick = () => { c.tempMode = q[0]; if (q[0] === 'real') { c.wxSynth = false; } box.hidden = true; log('🌤 เปลี่ยนโหมดอุณหภูมิเป็น ' + (q[0] === 'fixed' ? 'คงที่ 28–34 °C (จำลอง)' : 'เรียลไทม์ (อากาศจริงของจังหวัด)')); toast(q[0] === 'fixed' ? '🌤 โหมดอุณหภูมิ: จำลอง 28–34 °C' : '🌤 โหมดอุณหภูมิ: เรียลไทม์'); refreshSim(); }; });
    box.hidden = false;
  }
  $('wxmClose').addEventListener('click', () => { $('wxModeBox').hidden = true; });
  function bioTick(dt) {
    const c = state.cfg; if (!window.Bio || !c) return; bioInit(c); if (!c.bio) return;
    const hrs = (6 * 3600 + state.simSec) / 3600, wx = wxGame(c, hrs), par = Bio.parFromSw(wx.sw), hour = hrs % 24;
    c.airT = wx.T; stepWaterT(c, hrs);
    if (c.tempMode === 'fixed') {
      // โหมดทดสอบ: น้ำอยู่ในช่วง 28–34 °C เสมอ แต่ "ไม่เหมือนกันทุกวัน" (เจ้าของสั่ง 2026-12-06) — ต่ำสุดประจำวัน 28–29.6, สูงสุด 32.4–34, เวลาที่ร้อนสุด 13–15 น. สุ่มจาก seed ของเกม+เลขวัน (เซฟ/โหลดแล้วได้ค่าเดิม); ไม่มีความเฉื่อย/ไม่ตามอากาศจริง
      const Tw = fixedWaterT(c.bseed || 1, hrs);
      c.airT = Tw + 2; c.waterTm = Tw; c.waterT = Tw; c.wxSynth = true;
    }
    const T = wTc(c); c.wxSynth = !!wx.synthetic || c.tempMode === 'fixed'; { const wr = (wx.wd == null ? 225 : wx.wd) * Math.PI / 180, wsp = wx.ws == null ? 2 : wx.ws; c.wind = { u: -Math.sin(wr) * wsp, v: Math.cos(wr) * wsp, sp: wsp, dir: wx.wd == null ? 225 : wx.wd }; }   // ลม: เวกเตอร์ที่ลมพัดไป (x = ตะวันออก, z = ใต้) ใช้พัดเม็ดอาหารลอย WQ_T = T; if (c.wq) c.wq.temp = Math.round(T * 10) / 10;
    if (!(dt > 0)) return;
    if (c.rwq && c.rwq.mic && c.rwq.mic.nitrify > 0 && c.rbio) { const m = c.rwq.mic.nitrify / BIO_CELL_PER_MGC; c.rbio.aob += m * 0.5; c.rbio.nob += m * 0.5; c.rwq.mic.nitrify = 0; }   // หัวเชื้อไนตริไฟเออร์ในบ่อพัก
    if (c.wq && c.wq.mic && c.wq.mic.nitrify > 0) { const m = c.wq.mic.nitrify / BIO_CELL_PER_MGC; c.bio.aob += m * 0.5; c.bio.nob += m * 0.5; c.wq.mic.nitrify = 0; }   // หัวเชื้อไนตริไฟเออร์เพิ่มเชื้อในบ่อ
    const day = Math.floor(hrs / 24); if (c.cday !== day) { c.cday = day; if (c.cbio) { const fresh = Bio.newWater((c.bseed + 1000 + day * 7) >>> 0, { sal: Number(c.salinity) || 0, T }); natCanal(fresh, 0.9 + 0.2 * bioRnd(c), bioRnd(c), bioRnd(c)); Bio.mix(c.cbio, fresh, 1, 0.54, 0); const fw = srcWq(c, Number(c.salinity) || 0); mixWq(c.cwq, fw, 1, 0.54); } }   // น้ำในคลองเปลี่ยนไปทุกวัน (สุ่ม)
    let rem = dt, first = true;
    while (rem > 1e-6) {
      const d = Math.min(rem, 21600); rem -= d;
      { const L = c.reservoir.level, w = c.rwq; if (L > 0.05 && w && c.rbio) { const r = Bio.step(c.rbio, { T, par, bacillus: (w.mic && w.mic.bacillus) || 0, sal: w.sal, pH: wqPH(w.alk, w.ct, w.sal), depth: L, area: aRes(), wind: (c.wind && c.wind.sp) || 0, aerKw: (c.equip || []).reduce((q, e) => q + (e.type === 'aerator' && e.on && e.pond === 'reservoir' ? aerKwOf(e) : 0), 0), decompG: 0, floorOrgGm2: 0, mud: 5, hour }, d); w.ct = Math.max(1e-6, w.ct + r.dCt); w.alk = Math.max(1e-6, w.alk + r.dAlk); co2Exchange(w, d, L, windKLd((c.wind && c.wind.sp) || 0)); } }
      if (state.water >= 0.05 && c.wq) {
        const bk = wqBulk(), w = c.wq; let aerKw = 0; (c.equip || []).forEach((e) => { if (e.type === 'aerator' && e.on && e.pond !== 'reservoir') aerKw += aerKwOf(e); });
        const decompG = first && window.__p3TakeDecomp ? window.__p3TakeDecomp() : 0;
        if (!bioTick._fs || performance.now() - bioTick._fsT > 2000) { bioTick._fsT = performance.now(); bioTick._fs = window.__p3FloorStat ? window.__p3FloorStat() : null; }
        if (!(performance.now() - (bioTick._kgT || -1e9) < 5000)) { bioTick._kgT = performance.now(); try { bioTick._kg = window.__shrimpPop && window.Shrimp ? (Shrimp.summary(window.__shrimpPop).biomassKg || 0) : 0; } catch (e) { bioTick._kg = 0; } }   // น้ำหนักกุ้งรวม (แคช 5 วิ) → กก./ไร่ ให้สัตว์หน้าดินใช้ (ผลผลิตสูง = หนอนแดงเกิดน้อย)
        const fs = bioTick._fs, area = c.rai * 1600, floorOrg = fs ? (fs.brownG + fs.pelletG + 0.3 * fs.blackG) / area : 0;
        const VL = area * state.water * 1000, sh = c.shr || null, r = Bio.step(c.bio, { T, par, sal: bk.sal, pH: wqPH(bk.alk, bk.ct, bk.sal), depth: state.water, area, wind: (c.wind && c.wind.sp) || 0, aerKw, decompG, floorOrgGm2: floorOrg, mud: c.sludge, bacillus: (w.mic && w.mic.bacillus) || 0, hour, shrimpKgRai: (bioTick._kg || 0) / Math.max(0.1, c.rai), shrimpO2: sh ? sh.o2 * 3600 / VL : 0, shrimpTan: sh ? sh.tan * 3600 / VL : 0, shrimpDet: sh ? sh.det * 1000 * 0.4 * 3600 / VL : 0, shrimpPo4: sh ? sh.det * 1000 * 0.065 * 3600 / VL : 0 }, d);
        if (r.fx && d > 0) { const led = tanLed(c), kgf = VL / 1e6; for (const k in r.fx) if (/^t_|^vol$/.test(k)) { const v = r.fx[k] * kgf; led.today[k] = (led.today[k] || 0) + v; led.tot[k] = (led.tot[k] || 0) + v; } }   // บัญชี TAN สะสมเป็น กก.N (ต่อวัน/รวม)
        if (r.fx && d > 0) { const f = c.cnFlow || (c.cnFlow = {}), hrs = d / 3600; for (const k in r.fx) f[k] = (f[k] == null ? r.fx[k] / hrs : f[k] + (r.fx[k] / hrs - f[k]) * 0.2); { const dead = r.fx.phyDet || 0; c.scum = (c.scum || 0) * Math.exp(-d / 129600) + 0.3 * dead; }   /* คราบแพลงก์ตอนตายลอยผิวน้ำ: สะสม 30% ของที่ตาย สลาย ~1.5 วัน → ส่งให้ pond3d */ f.o2Def = r.o2Def; if (r.lim) f.lim = r.lim; bloomWatch(c); }   // การไหลของ C/N (มก./ล./ชม. เฉลี่ยเรียบ) ไว้แสดงแผงวัฏจักร
        w.ct = Math.max(1e-6, w.ct + r.dCt); w.alk = alkStep(w.alk, r.dAlk); if (r.fx) { alkNote(c, 'nit', (r.fx.alkNit || 0) * 50); alkNote(c, 'phy', (r.fx.alkPhy || 0) * 50); }
        { const ct0 = w.ct; co2Exchange(w, d, state.water, windKLd((c.wind && c.wind.sp) || 0) * aerCo2Mult(aerKw, area)); if (d > 0) { const f = c.cnFlow || (c.cnFlow = {}), v = (w.ct - ct0) * 12000 / (d / 3600); f.air = f.air == null ? v : f.air + (v - f.air) * 0.2; } }   // บ่อเลี้ยงแลก CO₂ กับอากาศ (เครื่องตีน้ำเพิ่มการแลก)
        window.__pondWaterRGB = Bio.waterColor(null, c.bio).rgb;   // สีน้ำจากแพลงก์ตอน/ตะกอน → ใช้ย้อมสีน้ำในฉาก 3 มิติ
      }
      first = false;
    }
    histSample(c, hrs);
  }
  function wqBulk() { const w = state.cfg.wq, hc = window.__spectate && state.hostChem, pm = hc ? hc.pm : window.__p3PlumeMean ? window.__p3PlumeMean() : null; return pm ? { ca: Math.max(0, w.ca + pm.ca), mg: Math.max(0, w.mg + pm.mg), alk: w.alk + pm.alk, ct: w.ct + pm.ct, sal: w.sal + pm.sal, k: w.k } : { ca: w.ca, mg: w.mg, alk: w.alk, ct: w.ct, sal: w.sal, k: w.k }; }
  window.__wqPH = (A, Ct, sal) => wqPH(A, Ct, sal);
  function tankInit(c) { relInit(c); if (!c.tank) c.tank = { vol: 0, solids: {}, dis: {}, amt: { ca: 0, mg: 0, alk: 0, ct: 0, tds: 0 }, pump: false, valve: false, rate: 60 }; }
  function tankSol() { const t = state.cfg.tank, v = t.vol; if (v < 1) return null; const a = t.amt, sal = a.tds / v; return { ph: wqPH(a.alk / v, a.ct / v, sal), alk: a.alk / v * 50000, ca: a.ca / v * 40078, mg: a.mg / v * 24305, sal }; }
  function pondVolL(c) { return c.rai * 1600 * Math.max(0, state.water) * 1000; }
  const MIX_TAU = 8 * 3600;   /* สารที่เติมรวมเข้าน้ำหลัก ~95% ใน 1 วันเกม (ค่าประมาณ) */
  /* โดโลไมท์ที่ลงพื้นบ่อ: ส่วนแคลเซียมไปเป็นกองปูน (เทียบเป็นกรัม CaCO₃) ส่วนแมกนีเซียมคาร์บอเนตเก็บไว้ใน c.dolMg (โมล) ค่อยๆ ละลายใน chemTick */
  function dolSplit(g) { const n = g / 184.4; state.cfg.dolMg = (state.cfg.dolMg || 0) + n; return n * 100.09; }
  function plumeMix(dt) {
    const c = state.cfg; if (window.__spectate || !window.__p3PlumeMerge || !c || !c.wq || state.water < 0.05 || !(dt > 0)) return;
    const m = window.__p3PlumeMerge(1 - Math.exp(-dt / MIX_TAU)); if (!m) return; const w = c.wq;
    w.ca = Math.max(0, w.ca + m.ca); w.mg = Math.max(0, w.mg + m.mg); w.alk += m.alk; w.ct = Math.max(1e-6, w.ct + m.ct); w.sal = Math.max(0, w.sal + m.sal);
  }
  /* เปลี่ยนด่างจากการใช้/สร้าง: การใช้ดันได้ไม่ต่ำกว่าเกือบ 0 แต่ด่างที่ติดลบอยู่แล้ว (กรดเกิน) ต้องคงไว้ ไม่ปัดเป็น 0 (ปัด = ได้ด่างฟรี) */
  function alkStep(a0, d) { return d < 0 ? Math.max(Math.min(a0, 1e-6), a0 + d) : a0 + d; }
  function chemTick(dt) {   // เคมีบ่อเลี้ยง: ดูดซับ CO₂ จากอากาศ (τ ≈ 2 วัน) + ตกตะกอน CaCO₃ เมื่อเกินค่าละลาย (Ksp) — คำนวณบนค่าเฉลี่ยทั้งบ่อ
    if (state.cfg && state.cfg.wq && state.water >= 0.05) shrimpMinerals(state.cfg);
    plumeMix(dt);
    const c = state.cfg; if (!c || !c.wq || state.water < 0.05) return; const w = c.wq, bk = wqBulk(), b = { ca: bk.ca, mg: bk.mg, alk: bk.alk, ct: bk.ct, sal: bk.sal }, k = wqK(b.sal);
    // (2026-12-07) เดิมตรงนี้ดึง CO₂ เข้าสู่สมดุลกับอากาศ (τ 2 วัน) ซ้ำกับ co2Exchange() ที่ทำงานทุกก้าวเวลาอยู่แล้ว → pH ไต่กลับเร็วเกินจริงหลังเติมกรด — ตัดออก เหลือกลไกแลก CO₂ ชุดเดียว (co2Exchange)
    let pH = wqPH(b.alk, b.ct, b.sal), H = Math.pow(10, -pH); let d = H * H + k.K1 * H + k.K1 * k.K2; const co3 = b.ct * (k.K1 * k.K2 / d);
    if (b.ca * co3 > k.Ksp * OMEGA_CRIT * 1.0001) {
      let lo = 0, hi = Math.min(b.ca, b.ct) * 0.999;
      const g = (x) => { const A2 = b.alk - 2 * x, C2 = b.ct - x, h = Math.pow(10, -wqPH(A2, C2, b.sal)), dd = h * h + k.K1 * h + k.K1 * k.K2; return (b.ca - x) * C2 * (k.K1 * k.K2 / dd) - k.Ksp * OMEGA_CRIT; };
      for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (g(m) > 0) lo = m; else hi = m; }
      let x = lo * (1 - Math.exp(-dt / (24 * 3600))); x = Math.min(x, Math.max(0, w.ca) * 0.999, Math.max(0, w.ct) * 0.999, Math.max(0, w.alk) / 2);   // ตกตะกอนได้ไม่เกินแคลเซียม/คาร์บอนที่มีอยู่ในน้ำพื้นฐานจริง (ส่วนที่อยู่ในก้อนสารยังไม่กระจาย หักไม่ได้) กันแคลเซียมติดลบ
      b.ca -= x; b.ct -= x; b.alk -= 2 * x; if (window.__p3Precip) window.__p3Precip(x * pondVolL(c) * 100.09);   // กรัม CaCO₃ ตกตะกอนลงพื้น
    }
    /* Mg(OH)₂ ตกตะกอนเมื่อ pH สูงมาก เก็บเป็นตะกอนแมกนีเซียม (c.mgSed โมล) แล้วละลายคืนเป็น Mg เมื่อ pH ลดต่ำกว่า 9.3 (~5 วัน ค่าประมาณ) */
    { const x0 = Bio.brucite(b.mg, b.alk, b.ct, b.sal, wqPH, wqKw(WQ_T)), V = pondVolL(c);
      if (x0 > 0) { let x = x0 * (1 - Math.exp(-dt / (2 * 3600))); x = Math.max(0, Math.min(x, Math.max(0, w.mg) * 0.999, Math.max(0, w.alk) / 2)); b.mg -= x; b.alk -= 2 * x; c.mgSed = (c.mgSed || 0) + x * V; }
      else if (c.mgSed > 0 && V > 0 && wqPH(b.alk, b.ct, b.sal) < 9.3) { const mol = c.mgSed * (1 - Math.exp(-dt / (5 * 86400))); c.mgSed -= mol; b.mg += mol / V; b.alk += 2 * mol / V; } }
    { const V = pondVolL(c); if (c.dolMg > 0 && V > 0) { const tau = (wqPH(b.alk, b.ct, b.sal) < 7.6 ? 5 : 60) * 86400, mol = c.dolMg * (1 - Math.exp(-dt / tau)); c.dolMg -= mol; b.mg += mol / V; b.alk += 2 * mol / V; b.ct += mol / V; } }
    { const ex = b.alk - 250 / 50000, dca = ex > 0 ? Math.min(ex * (1 - Math.exp(-dt / (6 * 3600))) / 2, Math.max(0, w.alk) / 2, Math.max(0, b.ca - 100 / 40078), Math.max(0, w.ca) * 0.999, Math.max(0, w.ct) * 0.999) : 0;   /* เกิน 250 ด่างส่วนเกินค่อย ๆ กลายเป็นตะกอนปูน (เจ้าของสั่ง 2026-12-27) ต้องมีแคลเซียมให้จับ */
      if (dca > 0) { b.ca -= dca; b.ct -= dca; b.alk -= 2 * dca; if (window.__p3Precip) window.__p3Precip(dca * pondVolL(c) * 100.09); } }
    w.ca = Math.max(0, w.ca + b.ca - bk.ca); w.mg = Math.max(0, w.mg + b.mg - bk.mg); w.alk += b.alk - bk.alk; w.ct += b.ct - bk.ct; w.sal += b.sal - bk.sal; w.ph = wqPH(b.alk, b.ct, b.sal);
  }
  /* พิกัดละลายของปูน: น้ำเค็มต่ำละลายได้มากกว่า (น้ำเค็มมีแคลเซียมอยู่มากแล้ว) และน้ำร้อนละลายได้น้อยลง — ค่าประมาณ, ค่าอ้างอิง = เค็ม 5, 29°C */
  const LIME_IDS = ['cao', 'caoh2', 'cement', 'caco3', 'dolo'];
  const limeSolF = (sal) => (1.25 / (1 + Math.max(0, sal) / 20)) * Math.max(0.85, Math.min(1.15, 1 - 0.007 * (WQ_T - 29)));
  function tankTick(dt) {
    const c = state.cfg; if (!c || !c.tank || !c.wq) return; const t = c.tank, w = wqBulk(), area = c.rai * 1600;
    if (t.pump && state.water <= 0.1) { t.pump = false; log('ปั๊มถังผสมหยุด: ไม่มีน้ำในบ่อให้ดูด'); toast('ปั๊มถังผสมหยุด — บ่อไม่มีน้ำ'); }
    if (t.pump) { const kwh = TANK_PUMP_KW * dt / 3600; state.cost.kwh += kwh; t.kwh = (t.kwh || 0) + kwh; }
    if (t.pump && t.vol < TANK_CAP && state.water > 0.1) {   // ปั๊ม 2 นิ้วดูดน้ำบ่อเข้าถัง
      const dv = Math.min(TANK_CAP - t.vol, PUMP2_LPM * dt / 60, pondVolL(c) * 0.01); t.amt.ca += dv * w.ca; t.amt.mg += dv * w.mg; t.amt.alk += dv * w.alk; t.amt.ct += dv * w.ct; t.amt.tds += dv * w.sal; t.vol += dv; state.water = Math.max(0, state.water - dv / 1000 / area);
    }
    if (t.pump && !t.valve && t.vol >= TANK_CAP - 0.5) { t.pump = false; log('ปั๊มถังผสมตัดอัตโนมัติ: ถังเต็ม และวาล์วน้ำออกปิดอยู่'); toast('🔌 ปั๊มตัดอัตโนมัติ — ถังเต็ม วาล์วน้ำออกปิดอยู่ (สารที่ใส่ไว้ยังละลายต่อตามเวลา)'); }   // เจ้าของสั่ง 2026-12-02: เปิดปั๊มแต่ปิดวาล์วออก → ตัดอัตโนมัติเมื่อเต็ม; สารที่ค้างอยู่ละลายต่อเองตามอัตราการแตกตัว (ไม่มีปั๊มกวน = ช้าลง); เปิดทั้งปั๊มเข้า+วาล์วออก = น้ำไหลผ่านถัง ละลาย/ปล่อยตามอัตราไหล
    if (t.vol > 1) {   // ละลายตามเวลา จนอิ่มตัว (เหลือเป็นตะกอน)
      const mix = t.pump ? 1 : 0.15;
      Object.keys(t.solids).forEach((id) => {
        const m = CHEM_BY[id], s = t.solids[id] || 0; if (!m || s <= 0) return; const dis = t.dis[id] || 0, sat = m.sol * t.vol / 1000 * (LIME_IDS.includes(id) ? limeSolF(w.sal) : 1);
        // ปูนคาร์บอเนตถูกกรดกัดละลายได้ (CaCO₃ + 2H⁺ → Ca²⁺ + CO₂ + H₂O): ถ้าในถังมีกรดเหลือ (ด่างรวมของสารละลายติดลบ) ละลายได้เกินพิกัดปกติเท่าที่กรดเหลือจะกินหมด และเร็วขึ้นมาก (เจ้าของสั่ง 2026-12-03) — Ca/Mg/CO₂ ออกมาตามเดิม ด่างที่ได้หักล้างกรดเอง จึงใช้กรดหมดเป็นขีดจำกัด
        const acidF = (id === 'caco3' || id === 'dolo' || id === 'cement') && m.alk > 0 ? Math.max(0, -t.amt.alk) : 0, tgt = Math.min(s + dis, Math.max(dis, sat) + (acidF > 0 ? acidF / m.alk * m.M / 1000 : 0)), tauE = acidF > 0 ? m.tau * 0.02 : m.tau;
        let dd = (tgt - dis) * (1 - Math.exp(-dt * mix / (tauE * 60))); if (dd <= 0) return; dd = Math.min(dd, s); t.solids[id] = s - dd; t.dis[id] = dis + dd;
        const mol = dd * 1000 / m.M; t.amt.ca += mol * m.ca; t.amt.mg += mol * m.mg; t.amt.alk += mol * m.alk; t.amt.ct += mol * m.ct; t.amt.tds += mol * m.dm;
        if (m.bio) { t.bio = t.bio || {}; Object.keys(m.bio).forEach((k3) => { t.bio[k3] = (t.bio[k3] || 0) + dd * 1000 * m.bio[k3]; }); }   // ปุ๋ย/น้ำตาล/กรด ที่ละลายแล้ว (กรัมของสาร)
      });
    }
    if (t.valve && t.vol > 0.5) {   // เปิดวาล์วค่อยๆ ปล่อยน้ำที่ละลายแล้วลงบ่อ (ตะกอนค้างในถัง)
      const dv = Math.min(t.vol, t.rate * dt / 60), fr = dv / t.vol, Vp = pondVolL(c); if (Vp > 1) {
        const wb = c.wq;   // ปล่อยที่จุดปล่อย (วงสีฟ้า) เป็นก้อนสารที่ไหลตามกระแสน้ำและกระจายตัว — ถ้ายังไม่มีฉากให้ผสมทั้งบ่อทันที
        const am = { ca: t.amt.ca * fr, mg: t.amt.mg * fr, alk: t.amt.alk * fr, ct: t.amt.ct * fr, tds: t.amt.tds * fr }, susp = t.pump ? 0.8 : 0.05, bioAdd = {}; let limeG = 0;   // น้ำที่ถูกปั๊มกวนเป็นสารละลายข้น (slurry) ผงปูนที่ยังไม่ละลายแขวนลอยอยู่ในน้ำ ปล่อยวาล์วแล้วหลุดลงบ่อไปด้วยมาก; ถ้าไม่กวน ผงจะนอนก้นถัง
        Object.keys(t.solids).forEach((id) => {   // ผงละเอียดที่ยังไม่ละลายถูกพาออกไปกับน้ำ (ยิ่งกวนยิ่งหลุดมาก): ปูนไฮดรอกไซด์/ยิปซัมละลายต่อในบ่อทันที ส่วนปูนคาร์บอเนต/โดโลไมท์ละลายยากกลายเป็นตะกอนขาว
          const m = CHEM_BY[id], cr = (t.solids[id] || 0) * susp * fr; if (!m || cr <= 0) return; t.solids[id] -= cr; elemAdd(id, cr);
          if (id === 'dolo') limeG += dolSplit(cr * 1000); else if (id === 'caco3' || id === 'cement') limeG += cr * 1000; else { const mol = cr * 1000 / m.M; am.ca += mol * m.ca; am.mg += mol * m.mg; am.alk += mol * m.alk; am.ct += mol * m.ct; am.tds += mol * m.dm; if (m.bio) Object.keys(m.bio).forEach((k3) => { bioAdd[k3] = (bioAdd[k3] || 0) + cr * 1000 * m.bio[k3]; }); }
        });
        if (t.bio) Object.keys(t.bio).forEach((k3) => { bioAdd[k3] = (bioAdd[k3] || 0) + t.bio[k3] * fr; t.bio[k3] *= (1 - fr); });
        if (['cao', 'caoh2', 'cement', 'caco3', 'dolo'].some((id) => (t.solids[id] || 0) + (t.dis[id] || 0) > 0.05)) {   /* บ่อด่างถึง 250 แล้ว ปูนแตกตัวต่อได้ช้า: ส่วนที่ไม่แตกตัวลงพื้นเป็นตะกอน (เจ้าของสั่ง 2026-12-27) */
          const bw = wqBulk(), pass = Math.max(0.1, Math.min(1, 1 - (bw.alk * 50000 - 250) / 50)), cut = Math.min(am.alk * (1 - pass), 2 * am.ca); if (cut > 0) { am.alk -= cut; am.ca -= cut / 2; am.ct = Math.max(0, am.ct - cut / 2); limeG += cut / 2 * 100.09; } }
        applyBioAdd(c, bioAdd, Vp);   // ปุ๋ย/น้ำตาล/กรด/อินทรีย์ เข้าแกนชีวภาพของบ่อ (ผสมทั้งบ่อ — ยังไม่แยกก้อนสารตามกระแสน้ำ)
        if (limeG > 0 && window.__p3Inject) window.__p3Inject('lime', c.rel.chem.x, c.rel.chem.z, { g: limeG });
        if (!(window.__p3Inject && window.__p3Inject('chem', c.rel.chem.x, c.rel.chem.z, am))) {
          wb.ca = (wb.ca * Vp + t.amt.ca * fr) / (Vp + dv); wb.mg = (wb.mg * Vp + t.amt.mg * fr) / (Vp + dv); wb.alk = (wb.alk * Vp + t.amt.alk * fr) / (Vp + dv); wb.ct = (wb.ct * Vp + t.amt.ct * fr) / (Vp + dv); wb.sal = (wb.sal * Vp + t.amt.tds * fr) / (Vp + dv);
        }
        Object.keys(t.dis).forEach((k2) => { elemAdd(k2, (t.dis[k2] || 0) * fr); }); Object.keys(t.amt).forEach((k2) => { t.amt[k2] *= (1 - fr); }); Object.keys(t.dis).forEach((k2) => { t.dis[k2] *= (1 - fr); }); t.vol -= dv; state.water += dv / 1000 / area;
      }
    }
    { const S = Object.keys(t.solids).reduce((a, id) => a + (t.solids[id] || 0), 0); if (S >= 0.05) t.melting = true; else if (t.melting && t.pump && t.valve) { t.pump = false; t.melting = false; log('ปั๊มถังผสมตัดอัตโนมัติ: วัสดุในถังละลายหมดแล้ว (วาล์วยังเปิดปล่อยน้ำในถังลงบ่อ)'); toast('🔌 ละลายหมดแล้ว — ปั๊มตัดอัตโนมัติ'); } }   /* เจ้าของสั่ง 2026-12-27 */
  }
  function applyBioAdd(c, add, Vp) {   // เติมปุ๋ย/น้ำตาล/กรด/อินทรีย์ (กรัม) เข้าแกนชีวภาพ → มก./ล. ในบ่อ
    const b = c.bio; if (!b || !add) return; ['urea', 'sug', 'cit', 'cr'].forEach((k) => { if (!(b[k] >= 0)) b[k] = 0; }); const f = 1000 / Math.max(1, Vp);
    if (add.urea) b.urea += add.urea * f; if (add.tan) b.tan += add.tan * f; if (add.no3) b.no3 += add.no3 * f; if (add.po4) b.po4 += add.po4 * f; if (add.det) b.det += add.det * f; if (add.sug) b.sug += add.sug * f; if (add.cit) b.cit += add.cit / Math.max(1, Vp); if (add.cr) b.cr += add.cr * f;
  }
  function tankStatus(c) {
    const t = c.tank, ids = Object.keys(t.solids); let S = 0, D = 0;
    if ((t.pump || t.valve) && !state.speed) return '⏸ เวลาหยุด — กดเล่นเวลาก่อน'; ids.forEach((id) => { S += t.solids[id] || 0; }); Object.keys(t.dis).forEach((id) => { D += t.dis[id] || 0; });
    if (t.valve && t.vol > 0.5) return t.pump ? 'น้ำไหลผ่านถัง (เข้า ' + PUMP2_LPM + ' / ออก ' + t.rate + ' ล./นาที) — ละลายและปล่อยตามอัตราไหล' + (S >= 0.05 ? ' • ยังเหลือตะกอน ' + S.toFixed(1) + ' กก.' : '') : 'ปล่อยลงบ่อ ' + t.rate + ' ล./นาที';
    if (S < 0.05 && D < 0.05) return t.pump ? '⚠ ปั๊มเดินเปล่า ไม่มีวัสดุ' : '';
    if (t.vol < 1) return 'ใส่วัสดุแล้ว รอเปิดปั๊มน้ำ';
    let sat = false; ids.forEach((id) => { if ((t.solids[id] || 0) > 0.05) { const m = CHEM_BY[id]; if ((t.dis[id] || 0) >= 0.97 * m.sol * t.vol / 1000) sat = true; } });
    if (S < 0.05) return t.pump ? '⚠ ละลายหมดแล้ว ปิดปั๊มได้' : 'ละลายหมดแล้ว';
    if (sat) return (t.pump ? '⚠ ' : '') + 'อิ่มตัว เหลือตะกอน ' + S.toFixed(1) + ' กก.' + (t.pump ? ' ปิดปั๊มได้' : '');
    return 'กำลังละลาย ' + Math.round(D / (S + D) * 100) + '%';
  }
  const tankView = () => { const c = state.cfg; if (!c || !c.tank) return null; const sl = tankSol(); return { solid: Object.keys(c.tank.solids).reduce((a, k2) => a + (c.tank.solids[k2] || 0), 0), diss: Object.keys(c.tank.dis).reduce((a, k2) => a + (c.tank.dis[k2] || 0), 0), vol: c.tank.vol, ph: sl ? sl.ph : null, alk: sl ? sl.alk : null, ca: sl ? sl.ca : null, mg: sl ? sl.mg : null, sal: sl ? sl.sal : null, pump: !!c.tank.pump, valve: !!c.tank.valve, status: tankStatus(c), kwh: c.tank.kwh || 0, baht: (c.tank.kwh || 0) * PRICE.kwh }; };
  // หมวดในคลัง (จัดหน้าตาเท่านั้น ไม่กระทบสูตร): ปูน • ด่างอ่อน/บัฟเฟอร์ (เบกกิ้งโซดา ไม่ใช่ปูน) • เกลือแร่/แร่ธาตุ • ปุ๋ย/อินทรีย์/กรด
  const CHEM_CAT = { cao: 0, caoh2: 0, cement: 0, caco3: 0, dolo: 0, nahco3: 1, na2co3: 1, gyp: 2, cacl2: 2, epsom: 2, mgcl2: 2, kcl: 2, nacl: 2 }, CHEM_CAT_NAME = ['ปูน', 'ด่างอ่อน / บัฟเฟอร์ (ไม่ใช่ปูน)', 'เกลือแร่ / แร่ธาตุ', 'ปุ๋ย / อินทรีย์ / กรด'];
  const tkHas = (t, id) => !!t && ((t.solids || {})[id] || 0) + ((t.dis || {})[id] || 0) > 0.05;
  function tkOptions() {   /* สร้างรายการใหม่เฉพาะตอนของในถังเปลี่ยน (ไม่ให้ dropdown ที่เปิดค้างเด้ง) */
    const sel = $('tkMat'), list = CHEM.filter((m) => !tkHas(state.cfg.tank, m.id)), key = 'k' + list.map((m) => m.id).join(); if (sel.dataset.k === key) return; const old = sel.value; sel.dataset.k = key; sel.textContent = '';
    list.forEach((m) => { const o = document.createElement('option'); o.value = m.id; o.textContent = m.name; sel.appendChild(o); }); if (list.some((m) => m.id === old)) sel.value = old; $('tkAdd').disabled = !list.length;
  }
  function renderChemBox() {
    const box = $('chemList'); box.textContent = ''; let lastCat = -1;
    CHEM.slice().sort((x, y) => (CHEM_CAT[x.id] == null ? 3 : CHEM_CAT[x.id]) - (CHEM_CAT[y.id] == null ? 3 : CHEM_CAT[y.id])).forEach((m) => {
      const cg = CHEM_CAT[m.id] == null ? 3 : CHEM_CAT[m.id]; if (cg !== lastCat) { lastCat = cg; const h = document.createElement('div'); h.className = 'tk-t'; h.style.margin = '10px 0 4px'; h.textContent = CHEM_CAT_NAME[cg]; box.appendChild(h); }
      const r = document.createElement('div'); r.className = 'chem-item';
      const mn = document.createElement('div'); mn.className = 'ci-main'; const b = document.createElement('b'); b.textContent = m.name + ' (' + m.f + ')'; const sm = document.createElement('small'); sm.textContent = 'ละลายได้ ~' + m.sol + ' ก./ล.' + (m.ph ? ' • pH ของสาร: ' + m.ph : '') + ' • ' + m.tip; mn.append(b, sm);
      const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'btn small'; const had = tkHas(state.cfg && (uiRes() ? state.cfg.tankR : state.cfg.tank), m.id); bt.textContent = had ? '✓ อยู่ในถังแล้ว' : '➕ ใส่ถัง'; bt.disabled = had; bt.addEventListener('click', () => { $('chemBox').hidden = true; openTank(m.id); });
      r.append(mn, bt); box.appendChild(r);
    });
  }
  function fillTankUI() {
    if ($('tankCard').hidden || !state.cfg || !state.cfg.tank) return; const t = state.cfg.tank, sl = tankSol();
    $('tkState').textContent = 'น้ำในถัง ' + Math.round(t.vol).toLocaleString('th-TH') + ' / ' + TANK_CAP.toLocaleString('th-TH') + ' ล. • ปั๊ม ' + (t.pump ? '🟢 เปิด' : '⚪ ปิด') + ' • วาล์ว ' + (t.valve ? '🟢 เปิด' : '⚪ ปิด');
    $('tkBar').style.width = (t.vol / TANK_CAP * 100) + '%'; $('tkPump').textContent = t.pump ? '⏹ ปิดปั๊ม' : '🔌 เปิดปั๊ม ดูดน้ำจากบ่อเข้าถัง'; $('tkValve').textContent = t.valve ? '⏹ ปิดวาล์ว' : '🚰 เปิดวาล์วปล่อยลงบ่อ';
    const w = wqBulk(); const rows = [['pH', sl ? sl.ph.toFixed(2) : '—'], ['ด่าง (มก./ล.)', sl ? Math.round(sl.alk).toLocaleString('th-TH') : '—'], ['แคลเซียม (มก./ล.)', sl ? Math.round(sl.ca).toLocaleString('th-TH') : '—'], ['แมกนีเซียม (มก./ล.)', sl ? Math.round(sl.mg).toLocaleString('th-TH') : '—'], ['ความเค็ม (ppt)', sl ? sl.sal.toFixed(1) : '—'], ['บ่อเลี้ยงตอนนี้ pH', w ? pondPH().toFixed(2) : '—']];
    $('tkVals').innerHTML = rows.map((r) => '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('');
    $('tkWarn').textContent = (t.pump || t.valve) && !state.speed ? '⏸ ตั้งปั๊ม/วาล์วไว้แล้ว แต่เวลาเกมหยุดอยู่ — กดเล่นเวลา ปั๊มถึงจะทำงาน' : sl && sl.ph > 9.5 ? '⚠️ ด่างแรงมาก ปล่อยเร็วๆ ลงบ่อจะทำให้ pH บ่อพุ่งเป็นอันตรายต่อสัตว์น้ำ ควรปล่อยช้าๆ' : '';
    const lines = Object.keys(t.solids).concat(Object.keys(t.dis).filter((k2) => !(k2 in t.solids))).filter((id, i, a) => a.indexOf(id) === i).map((id) => { const m = CHEM_BY[id], s = t.solids[id] || 0, d = t.dis[id] || 0; return (s > 0.05 || d > 0.05) ? m.name.split(' ')[0] + ': วัสดุยังไม่ละลาย ' + s.toFixed(1) + ' กก. • ละลายแล้ว ' + d.toFixed(2) + ' กก.' : ''; }).filter(Boolean);
    tkOptions();
    $('tkSolids').innerHTML = lines.length ? lines.join('<br>') : 'ยังไม่มีวัสดุในถัง';
  }
  function openTank(preId) {
    if (!state.started || !state.cfg) { toast('กด "เริ่มเกม" ก่อนครับ'); return; } wqInit(state.cfg); tankInit(state.cfg);
    tkOptions(); if (preId && !tkHas(state.cfg.tank, preId)) $('tkMat').value = preId; $('tkAmtV').textContent = $('tkAmt').value; $('tkRate').value = state.cfg.tank.rate; $('tkRateV').textContent = state.cfg.tank.rate; $('tankCard').hidden = false; $('eqCard').hidden = true; fillTankUI();
  }
  $('tkAmt').addEventListener('input', () => { $('tkAmtV').textContent = $('tkAmt').value; });
  $('tkRate').addEventListener('input', () => { state.cfg.tank.rate = Number($('tkRate').value); $('tkRateV').textContent = $('tkRate').value; });
  $('tkAdd').addEventListener('click', () => { const t = state.cfg.tank, id = $('tkMat').value, kg = Number($('tkAmt').value); if (!CHEM_BY[id] || tkHas(t, id)) return; t.solids[id] = (t.solids[id] || 0) + kg; log('ใส่ ' + CHEM_BY[id].name + ' ' + kg + ' กก. ลงถังผสม'); { const cb = matCost(id, kg, 'matBaht'); if (cb) { log('💰 ค่าวัสดุ ' + CHEM_BY[id].name + ' ' + kg + ' กก. = ' + cb.toLocaleString('en-US') + ' บาท'); refreshSim(); } } fillTankUI(); });
  $('tkPump').addEventListener('click', () => { const t = state.cfg.tank; if (!t.pump && state.water < 0.1) { toast('บ่อเลี้ยงยังไม่มีน้ำให้ปั๊มดูด'); return; } t.pump = !t.pump; log((t.pump ? 'เปิด' : 'ปิด') + 'ปั๊ม 2 นิ้วของถังผสม'); fillTankUI(); });
  $('tkValve').addEventListener('click', () => { const t = state.cfg.tank; t.valve = !t.valve; log((t.valve ? 'เปิด' : 'ปิด') + 'วาล์วปล่อยจากถังผสมลงบ่อ'); fillTankUI(); });
  $('tkClear').addEventListener('click', () => { const t = state.cfg.tank; t.solids = {}; t.dis = {}; t.bio = {}; t.amt = { ca: 0, mg: 0, alk: 0, ct: 0, tds: 0 }; t.vol = 0; t.pump = false; t.valve = false; t.melting = false; log('เคลียร์ถังผสม (ทิ้งตะกอนและน้ำที่เหลือ)'); toast('เคลียร์ถังแล้ว'); fillTankUI(); });
  function startRelMove(id) {
    $('tankCard').hidden = true; $('ptankCard').hidden = true; $('eqCard').hidden = true; eqSel = null; eqMove = id; selPush(); $('eqBanner').hidden = false; $('eqDial').hidden = true;
    $('eqBannerTxt').textContent = id === '__relC' || id === '__relRC' ? '📍 ลากจุดปล่อยปูน/สารเคมี (วงสีฟ้า) ไปวางในบ่อ' : '📍 ลากจุดปล่อยจุลินทรีย์ (จุดสีส้ม) ไปวางในบ่อ'; if (window.__openPond3d) window.__openPond3d(); if (window.__p3Move) window.__p3Move(id);
  }
  $('tkRel').addEventListener('click', () => startRelMove(window.__pondMode === 'reservoir' ? '__relRC' : '__relC'));
  $('tkClose').addEventListener('click', () => { $('tankCard').hidden = true; });
  $('tkX').addEventListener('click', () => { $('tankCard').hidden = true; });
  $('chemClose').addEventListener('click', () => { $('chemBox').hidden = true; });
  setInterval(() => fillTankUI(), 500);
  // ===== ตรวจน้ำ: เลือกคลอง/บ่อพัก/บ่อเลี้ยง → ค่าน้ำทั้งหมด + โพแทสเซียม (แสดงเฉพาะที่นี่ ไม่มีแนวโน้มขึ้น/ลง; แบบจำลองยังไม่เปลี่ยนค่า K) =====
  let twSel = 'reservoir';
  function openTwBox() { if (!state.cfg) { toast('เริ่มเกมก่อนนะครับ'); return; } $('twBox').hidden = false; renderTwBox(); }
  function renderTwBox() {
    const c = state.cfg, body = $('twBody'); body.textContent = ''; if (!c) return;
    const tabs = document.createElement('div'); tabs.className = 'tray-list'; ['canal', 'reservoir', 'culture'].forEach((k) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'fchip' + (k === twSel ? ' on' : ''); b.textContent = PONDS[k]; b.addEventListener('click', () => { twSel = k; renderTwBox(); }); tabs.appendChild(b); }); body.appendChild(tabs);
    const snap = paramSnapshot(twSel), box = document.createElement('div'); box.className = 'tray-det'; body.appendChild(box);
    if (!snap) { box.textContent = twSel === 'canal' ? 'ยังไม่มีข้อมูลอากาศ — รอสักครู่' : 'ยังไม่มีน้ำในบ่อนี้'; return; }
    const w = twSel === 'culture' ? wqBulk() : twSel === 'reservoir' ? c.rwq : c.cwq, kv = w.k != null ? w.k : wqStd(w.sal).k;
    PARAMS.forEach((p) => { const d = document.createElement('div'); d.style.cssText = 'display:flex;justify-content:space-between;padding:2px 6px'; const a = document.createElement('span'), b = document.createElement('b'); a.textContent = p.label; b.textContent = snap[p.key].toFixed(PDEC[p.key]) + (p.unit ? ' ' + p.unit : ''); d.appendChild(a); d.appendChild(b); box.appendChild(d); });
    const d = document.createElement('div'); d.style.cssText = 'display:flex;justify-content:space-between;padding:2px 6px'; const a = document.createElement('span'), b = document.createElement('b'); a.textContent = 'โพแทสเซียม (K)'; b.textContent = Math.round(kv) + ' มก./ล.'; d.appendChild(a); d.appendChild(b); box.appendChild(d);
  }
  $('twClose').addEventListener('click', () => { $('twBox').hidden = true; });
  $('twBox').addEventListener('click', (ev) => { if (ev.target === $('twBox')) $('twBox').hidden = true; });
  setInterval(() => { if (!$('twBox').hidden && state.cfg) renderTwBox(); }, 3000);
  function pondPH() {   // pH ของทั้งบ่อ = เฉลี่ยของ pH เฉพาะจุดทุกเซลล์ (ถ้ายังมีก้อนสารที่ไม่กระจายทั่ว pH จะค่อยๆ เปลี่ยนตามการผสม) — คำนวณทุก ~1.5 วินาที
    const w = state.cfg.wq, now = performance.now(), hc = window.__spectate && state.hostChem; if (hc) return hc.ph != null ? hc.ph : wqPH(w.alk, w.ct, w.sal);
    if (now - (pondPH._t || 0) > 1500) { pondPH._t = now; pondPH._v = window.__p3PHMean ? window.__p3PHMean() : null; }
    return pondPH._v != null ? pondPH._v : wqPH(w.alk, w.ct, w.sal);
  }
  function updateParams() {   // แสดงค่าน้ำจริงของบ่อที่เลือก (บ่อเลี้ยง/บ่อพัก/คลอง) จากแกนจำลองเคมี+ชีวภาพ
    const c = state.cfg; if (!c) { qsa('.param', $('params')).forEach((d) => { const v = d.querySelector('.val'); if (v && v.textContent !== '–') v.textContent = '–'; }); return; }
    const pk = state.pond, isC = pk === 'culture', isR = pk === 'reservoir', wet = isC ? state.water > 0.05 : isR ? c.reservoir.level > 0.05 : true;
    const w = isC ? (c.wq && wqBulk()) : isR ? c.rwq : c.cwq, b = isC ? c.bio : isR ? c.rbio : c.cbio;
    let pH = null, vw = null; if (w && b && wet && window.Bio) { pH = isC ? pondPH() : wqPH(w.alk, w.ct, w.sal); const Tw = wTc(c); vw = Bio.view(b, { T: Tw, pH, sal: w.sal, depth: isC ? state.water : isR ? c.reservoir.level : 2 }); }
    qsa('.param', $('params')).forEach((d) => { const k = d.dataset.key, v = d.querySelector('.val'); if (!v) return; let t = '–'; { const wl = isC ? ((window.__alertKeys || {})[k] || 0) : 0; d.classList.toggle('warn1', wl === 1); d.classList.toggle('warn2', wl >= 2); }
      if (k === 'ntu' && isC && extraParamsOk()) { const vs = ntuList().map((e) => ntuAt(e.x, e.z)).filter((x) => x != null); t = vs.length ? Math.round(vs.reduce((p, q) => p + q, 0) / vs.length) : '–'; if (v.textContent !== String(t)) v.textContent = t; d.style.fontSize = ''; d.title = vs.length ? 'ค่าเฉลี่ยจากเครื่องวัด NTU ' + vs.length + ' เครื่องในบ่อ (ค่าประมาณ)' : 'ยังไม่มีเครื่องวัด NTU ในบ่อ — วางจาก คลัง → บ่อ/ระบบน้ำ'; return; }
      if (k === 'ntu' || k === 'kk') { if (!extraParamsOk()) t = 'รออัปเดต'; else if (w && wet) { if (k === 'kk') t = w.k != null ? Math.round(w.k) : '–'; else if (vw) t = Math.round(Math.max(1, Math.min(300, 15 / (Math.max(5, vw.secchi) / 100)))); } if (v.textContent !== String(t)) v.textContent = t; d.style.fontSize = t === 'รออัปเดต' ? '0.85em' : ''; if (k === 'ntu') d.title = 'ความขุ่น NTU ประมาณจากความขุ่นใส (≈ 15 ÷ Secchi เมตร) — ค่าประมาณ ไม่ใช่ค่าวัดจริง'; return; }
      if (w && wet) { if (k === 'ph') t = pH.toFixed(2); else if (k === 'alk') t = Math.max(0, Math.round(w.alk * 50000)); else if (k === 'ca') t = Math.round(w.ca * 40078); else if (k === 'mg') t = Math.round(w.mg * 24305); else if (k === 'sal') t = w.sal.toFixed(1); else if (k === 'temp') t = c.airT == null ? '–' : wTc(c).toFixed(1);
        else if (vw) { if (k === 'tan') t = vw.tan.toFixed(2); else if (k === 'no2') t = vw.no2.toFixed(3); else if (k === 'secchi') t = Math.round(vw.secchi); else if (k === 'do') t = vw.do.toFixed(1); } }
      if (k === 'tan' && vw) d.title = 'แอมโมเนียไม่แตกตัว (NH₃ พิษ) ตอนนี้ ≈ ' + vw.nh3.toFixed(3) + ' มก./ล. • ไนเตรต ' + vw.no3.toFixed(2) + ' • ฟอสเฟต ' + vw.po4.toFixed(3);
      if (k === 'temp' && window.Shrimp) { const tw = wTc(state.cfg), ft = Shrimp.fTemp(tw); d.title = 'อุณหภูมิน้ำ ' + tw.toFixed(1) + ' °C • กุ้งกินได้ ' + Math.round(ft * 100) + '% ของปกติ (ลดลง ' + Math.round((1 - ft) * 100) + '%) • ตาราง: 28–31 °C 100% • 32–33 90% • 34 ขึ้นไป 80% • 25–27 80% • 21–24 70% • 18–20 50% • ต่ำกว่า 18 ไม่กิน'; }
      if (k === 'secchi' && vw) { const sc = vw.secchi; d.title = 'ค่าสูง = น้ำใส ค่าต่ำ = น้ำขุ่น (วัดจากแพลงก์ตอน+สารแขวนลอย) • เหมาะเลี้ยงกุ้ง 35–45 ซม. • ตอนนี้' + (vw.secchiBottom ? 'ใสจนมองเห็นถึงก้นบ่อ (วัดได้เท่าความลึกน้ำ ' + Math.round(sc) + ' ซม.)' : '') + (sc > 45 ? ' ใสเกินไป (แพลงก์ตอนน้อย แสงลงถึงพื้น)' : sc < 35 ? ' ขุ่นเกินไป (แพลงก์ตอน/ตะกอนมาก)' : ' อยู่ในช่วงเหมาะสม'); }
      if (k === 'do' && vw) d.title = 'ออกซิเจนอิ่มตัวที่อุณหภูมินี้ ≈ ' + vw.sat.toFixed(1) + ' มก./ล.';
      if (k === 'temp' && c.airT != null) d.title = 'อากาศ ' + c.airT.toFixed(1) + '°C (' + (c.wxSynth ? 'ค่าจำลอง' : 'อากาศจริง ' + (c.province || '')) + ') • น้ำ = อากาศ − 2';
      if (v.textContent !== String(t)) v.textContent = t; });
    { const wc = $('chipWx'); if (wc && c.airT != null) { const ch = wc.closest('.chip'); if (ch && !ch.dataset.wxk) { ch.dataset.wxk = '1'; ch.style.cursor = 'pointer'; ch.title = 'แตะเพื่อเลือกโหมดอุณหภูมิ (เรียลไทม์ / จำลอง)'; ch.addEventListener('click', openWxMode); } const fx = c.tempMode === 'fixed', tx = fx ? 'น้ำ ' + wTc(c).toFixed(1) + '°C (จำลอง)' : (c.province || '') + ' ' + c.airT.toFixed(0) + '°C' + (c.wxSynth ? ' (จำลอง)' : ''); if (ch) ch.classList.toggle('wx-sim', fx); if (wc.textContent !== tx) wc.textContent = tx; } }
  }


  // ===== จุลินทรีย์: ถังหมักใบเล็ก (หัวเชื้อ + กากน้ำตาล + เติมอากาศ → เพิ่มจำนวน → ปล่อยลงบ่อ) =====
  // ชุดข้อมูลผลิตภัณฑ์: cfu = CFU ต่อกรัมหัวเชื้อ, mu = อัตราเพิ่มจำนวนสูงสุด (ต่อชม. ที่ ~30°C), aerob = ต้องการอากาศ (ไม่มีลม → โตช้ามาก)
  // (ค่าประมาณจากเอกสารจุลชีววิทยาทั่วไป: Bacillus เพิ่มเป็นสองเท่า ~1 ชม., ไนตริไฟเออร์ ~1 วัน — ยังไม่ใช่ตารางผลิตภัณฑ์จริง)
  const PROBIO = [
    { id: 'bacillus', name: 'จุลินทรีย์ย่อยสลายเลน (Bacillus spp.)', cfu: 2e9, mu: 0.7, aerob: true, acid: 0.001, tip: 'ย่อยสารอินทรีย์/เลนก้นบ่อ — เร่งการเปลี่ยนน้ำตาล→ดำ→เทา (มีผลในแบบจำลองแล้ว)' },
    { id: 'nitrify', name: 'จุลินทรีย์ไนตริไฟเออร์ (Nitrosomonas/Nitrobacter)', cfu: 1e9, mu: 0.04, aerob: true, acid: 0, tip: 'ย่อยแอมโมเนีย→ไนไตรท์→ไนเตรต (โตช้ามาก — รอระบบแอมโมเนียในแบบจำลอง)' },
    { id: 'psb', name: 'แบคทีเรียสังเคราะห์แสง (PSB)', cfu: 5e8, mu: 0.2, aerob: false, acid: 0.002, tip: 'ลดไฮโดรเจนซัลไฟด์/แอมโมเนีย (รอระบบในแบบจำลอง)' },
    { id: 'lab', name: 'จุลินทรีย์กรดแลคติก (Lactobacillus)', cfu: 1e9, mu: 0.5, aerob: false, acid: 0.0089, tip: 'แข่งกับเชื้อก่อโรค ปรับสมดุลน้ำ (รอระบบในแบบจำลอง)' }
  ];
  // acid = กรดที่เชื้อสร้างตอนหมัก (โมลกรด/อีควิวาเลนต์ ต่อกรัมน้ำตาลที่ถูกกิน): LAB หมักน้ำตาลเป็นกรดแลคติก 2 โมลต่อกลูโคส 1 โมล (180 ก.) ผลผลิต ~0.9 → 0.0089 • Bacillus/PSB สร้างกรดอินทรีย์เล็กน้อย • ไนตริไฟเออร์ไม่ใช้น้ำตาล
  // (ค่าผลผลิตกรดเป็นค่าประมาณของ Claude ยังไม่มีเอกสารยืนยัน) • กรดในถังลดความเป็นด่างของน้ำหมัก (pH หัวเชื้อ) แล้วลดด่าง/pH ของบ่อตอนปล่อยลงบ่อ
  const PROBIO_BY = {}; PROBIO.forEach((m) => { PROBIO_BY[m.id] = m; });
  const PTANK_CAP = 300, PUMP1_LPM = 100, SUGAR_Y = 1e11;   // ถัง 300 ล. • ปั๊ม 1 นิ้ว ~6 ลบ.ม./ชม. • ผลผลิตเชื้อ 1e11 CFU ต่อกรัมน้ำตาล
  function ptankInit(c) { relInit(c); if (!c.ptank) c.ptank = { vol: 0, prod: null, ncfu: 0, sugar: 0, pump: false, aer: false, valve: false, rate: 20, hrs: 0, chem: {}, acid: 0 }; if (!c.ptank.chem) c.ptank.chem = {}; if (!(c.ptank.acid >= 0)) c.ptank.acid = 0; if (c.wq && !c.wq.mic) c.wq.mic = {}; }
  function ptankTick(dt) {
    const c = state.cfg; if (!c || !c.ptank || !c.wq) return; const t = c.ptank, w = c.wq, area = c.rai * 1600; if (!w.mic) w.mic = {};
    if (t.pump && t.vol < PTANK_CAP && state.water > 0.1) { const dv = Math.min(PTANK_CAP - t.vol, PUMP1_LPM * dt / 60); t.vol += dv; state.water = Math.max(0, state.water - dv / 1000 / area); }
    { const kw = (t.pump ? PTANK_PUMP_KW : 0) + (t.aer ? 0.15 : 0), kwh = kw * dt / 3600; if (kwh > 0) { state.cost.kwh += kwh; t.kwh = (t.kwh || 0) + kwh; } }   // ปั๊มลมเล็ก ~0.15 kW
    if (t.vol > 5 && t.prod && t.ncfu > 0) {   // เพิ่มจำนวนเชื้อ: Monod ตามน้ำตาลที่เหลือ (Ks = 0.5 ก./ล.) • ไม่มีลมแล้วเชื้อที่ต้องการอากาศโตช้า
      const m = PROBIO_BY[t.prod], steps = Math.min(40, Math.max(1, Math.ceil(dt / 360))), h = dt / steps / 3600, mu = m.mu * (m.aerob && !t.aer ? 0.08 : 1);
      for (let i = 0; i < steps; i++) { const S = t.sugar / t.vol, g = mu * S / (0.5 + S); let dN = t.ncfu * (Math.exp(g * h) - 1); dN = Math.min(dN, SUGAR_Y * t.sugar); t.ncfu += dN; t.sugar -= dN / SUGAR_Y; t.acid += dN / SUGAR_Y * (m.acid || 0); if (t.sugar < 0.001) { t.ncfu *= Math.exp(-0.02 * h); } }
      if (t.aer) t.hrs += dt / 3600;
    }
    if (t.chem && t.vol > 5 && t.ncfu > 0) { let kb = 0; Object.keys(t.chem).forEach((k) => { if (window.Bio && Bio.CHEMX[k]) kb += (t.chem[k] || 0) / t.vol * Bio.CHEMX[k].k.bw; }); if (kb > 0) t.ncfu *= Math.exp(-kb * dt / 3600); }   // สารเคมีในถังฆ่าหัวเชื้อที่เลี้ยงไว้
    if (t.valve && t.vol > 0.5) {
      const dv = Math.min(t.vol, t.rate * dt / 60), fr = dv / t.vol, Vp = c.rai * 1600 * Math.max(0, state.water) * 1000;
      if (Vp > 1 && t.chem && c.bio) { if (!c.bio.chem) c.bio.chem = { cl: 0, mn: 0, io: 0, bk: 0, hp: 0 }; Object.keys(t.chem).forEach((k) => { const mg = (t.chem[k] || 0) * fr; if (mg > 0) { c.bio.chem[k] = (c.bio.chem[k] || 0) + mg / Vp; t.chem[k] -= mg; } }); }   // ผสมทั้งบ่อทันที (มก./ล.)
      if (Vp > 1 && t.prod) { const cf = t.ncfu * fr; if (!(t.prod === 'bacillus' && window.__p3Inject && window.__p3Inject('mic', c.rel.mic.x, c.rel.mic.z, { mic: cf }))) w.mic[t.prod] = (w.mic[t.prod] || 0) + cf / (Vp * 1000); }
      if (Vp > 1 && t.acid > 0) { const ea = t.acid * fr; t.acid -= ea; if (!(window.__p3Inject && window.__p3Inject('chem', c.rel.mic.x, c.rel.mic.z, { ca: 0, mg: 0, alk: -ea, ct: 0, tds: 0 }))) w.alk = Math.max(1e-6, w.alk - ea / Vp); }   // กรดจากการหมัก (เช่นกรดแลคติก) ปล่อยลงบ่อไปกับน้ำหัวเชื้อ → ลดความเป็นด่าง/pH ตรงจุดปล่อยก่อนกระจาย
      if (Vp > 1 && t.sugar > 0) { elemAdd('sugar', t.sugar * fr / 1000); applyBioAdd(c, { sug: t.sugar * fr * 0.421 }, Vp); }   // น้ำตาลที่เหลือในถังหมักไหลลงบ่อไปกับน้ำ (เดิมหายไปเฉยๆ) เป็นคาร์บอนอินทรีย์ในบ่อ (C 42.1% ของซูโครส)
      t.ncfu *= (1 - fr); t.sugar *= (1 - fr); t.vol -= dv; state.water += dv / 1000 / area;
    }
    { let kb = 0; if (c.bio && c.bio.chem && window.Bio) Object.keys(c.bio.chem).forEach((k) => { if (Bio.CHEMX[k]) kb += (c.bio.chem[k] || 0) * Bio.CHEMX[k].k.bw; }); if (kb > 0) Object.keys(w.mic).forEach((k) => { w.mic[k] *= Math.exp(-kb * dt / 3600); }); }   // สารเคมีในบ่อฆ่าจุลินทรีย์ดีที่ใส่ไว้ด้วย
    Object.keys(w.mic).forEach((k) => { w.mic[k] *= Math.exp(-dt / (3 * 86400)); if (w.mic[k] < 1e-3) w.mic[k] = 0; });   // เชื้อในบ่อลดลงเอง (ครึ่งชีวิตประมาณ 2 วัน)
  }
  const ptankView = () => { const c = state.cfg; if (!c || !c.ptank) return null; const t = c.ptank; const m = t.prod ? PROBIO_BY[t.prod] : null, n = t.vol > 1 ? t.ncfu / (t.vol * 1000) : 0;
    let st = ''; if ((t.pump || t.aer || t.valve) && !state.speed) st = '⏸ เวลาหยุด — กดเล่นเวลาก่อน'; else if (t.valve && t.vol > 0.5) st = 'ปล่อยลงบ่อ ' + t.rate + ' ล./นาที'; else if (!t.prod) st = (t.pump || t.aer) ? '⚠ เดินเปล่า ยังไม่มีหัวเชื้อ' : ''; else if (t.vol < 5) st = 'ใส่หัวเชื้อแล้ว รอเติมน้ำ'; else if (t.sugar < 0.01 * t.vol) st = (t.pump || t.aer ? '⚠ ' : '') + 'น้ำตาลหมด เชื้อหยุดโต' + (t.pump || t.aer ? ' ปิดเครื่องได้' : ''); else st = (m.aerob && !t.aer) ? '⚠ รอลม เชื้อโตช้า' : 'กำลังเพิ่มจำนวนเชื้อ';
    return { vol: t.vol, n, prod: t.prod, aer: !!t.aer, pump: !!t.pump, valve: !!t.valve, sugar: t.vol > 1 ? t.sugar / t.vol : 0, status: st, kwh: t.kwh || 0, baht: (t.kwh || 0) * PRICE.kwh }; };
  const fmtN = (n) => (n < 1 ? '0' : n >= 1e3 ? (n / Math.pow(10, Math.floor(Math.log10(n)))).toFixed(1) + '×10^' + Math.floor(Math.log10(n)) : Math.round(n));
  function renderProbioBox() {
    const box = $('probioList'); box.textContent = '';
    PROBIO.forEach((m) => {
      const r = document.createElement('div'); r.className = 'chem-item';
      const mn = document.createElement('div'); mn.className = 'ci-main'; const b = document.createElement('b'); b.textContent = m.name; const sm = document.createElement('small'); sm.textContent = 'หัวเชื้อ ~' + fmtN(m.cfu) + ' CFU/กรัม • โต ' + (m.mu * 100).toFixed(0) + '%/ชม. • ' + (m.aerob ? 'ต้องเติมอากาศ' : 'ไม่ต้องใช้อากาศมาก') + ' • กรดที่เชื้อสร้างตอนหมัก: ' + (m.acid >= 0.005 ? 'มาก (ปล่อยลงบ่อแล้ว pH/ด่างลด)' : m.acid > 0 ? 'น้อย' : 'ไม่มี') + ' • ' + m.tip; mn.append(b, sm);
      const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'btn small'; bt.textContent = '➕ ใส่ถัง'; bt.addEventListener('click', () => { $('probioBox').hidden = true; openPTank(m.id); });
      r.append(mn, bt); box.appendChild(r);
    });
    const hd = document.createElement('div'); hd.className = 'tk-t'; hd.style.margin = '10px 0 4px'; hd.textContent = '🧪 สารเคมี (ฆ่าเชื้อ / คุมแพลงก์ตอน)'; box.appendChild(hd);
    const nt = document.createElement('div'); nt.className = 'muted tiny'; nt.textContent = 'ใช้ฆ่าเชื้อน้ำ/จัดการแพลงก์ตอน — แต่ฆ่าจุลินทรีย์ดี (และกุ้ง!) ด้วยถ้าตกค้าง ใส่ผ่านถังใบเล็กใบเดียวกัน อย่าใส่ปนกับหัวเชื้อที่กำลังเลี้ยง'; box.appendChild(nt);
    Object.keys(Bio.CHEMX).forEach((id) => {
      const X = Bio.CHEMX[id], r = document.createElement('div'); r.className = 'chem-item';
      const mn = document.createElement('div'); mn.className = 'ci-main'; const b = document.createElement('b'); b.textContent = X.name; const sm = document.createElement('small'); sm.textContent = CHEM_USE[id].use; mn.append(b, sm);
      const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'btn small'; bt.textContent = '➕ ใส่ถัง'; bt.addEventListener('click', () => { $('probioBox').hidden = true; openPTank(null, id); });
      r.append(mn, bt); box.appendChild(r);
    });
  }
  // คำอธิบาย/ช่วงใช้ทั่วไปของสารเคมี (ค่าประมาณจากเอกสารการใช้ในฟาร์มกุ้ง — dose = มก./ล. ของสารออกฤทธิ์; max = ค่าสูงสุดของสไลเดอร์)
  const CHEM_USE = {
    cl: { dose: '5–30 มก./ล.', max: 40, use: 'ฆ่าเชื้อน้ำก่อนเลี้ยง (5–30 มก./ล.) ฆ่าได้ทั้งแบคทีเรีย/แพลงก์ตอน/ศัตรูกุ้ง ถูกแอมโมเนีย/อินทรีย์ใช้ไป สลายด้วยแสง/ตีน้ำ — กุ้งตายที่ ~0.15 มก./ล. ต้องรอหมดก่อนปล่อยกุ้ง' },
    mn: { dose: '1–4 มก./ล.', max: 6, use: 'ออกซิไดซ์ของเสีย/ไนไตรท์/ซัลไฟด์ ลดแพลงก์ตอนระดับปานกลาง (1–4 มก./ล.) ถูกอินทรีย์ใช้หมดใน ~ครึ่งวัน น้ำเป็นสีน้ำตาลอมม่วงชั่วคราว — กุ้งเริ่มตายที่ ~2.5 มก./ล.' },
    io: { dose: '0.5–2 มก./ล. (ไอโอดีนอิสระ)', max: 4, use: 'ฆ่าแบคทีเรีย/ไวรัส/วิบริโอได้ดี แต่แพลงก์ตอนกระทบน้อย (0.5–2 มก./ล. ไอโอดีนอิสระ) โพวิโดนไอโอดีน 10% มีไอโอดีนอิสระ ~1% — กุ้งเริ่มตายที่ ~8 มก./ล.' },
    bk: { dose: '0.5–1 มก./ล.', max: 3, use: 'ฆ่าวิบริโอ/คุมแพลงก์ตอน (ไซยาโน/ไดโนแฟลเจลเลต) เก่งมาก (0.5–1 มก./ล.) แต่ตกค้างนานเป็นวัน เป็นพิษกับกุ้ง (เริ่มตาย ~2 มก./ล.) น้ำใสวูบ ตามด้วยซากแพลงก์ตอนเน่า' },
    hp: { dose: '5–20 มก./ล.', max: 40, use: 'ออกซิไดซ์อินทรีย์/ไนไตรท์ คุมไซยาโนแบคทีเรียเป็นพิเศษ (ไดอะตอม/สาหร่ายเขียวทนกว่า) เพิ่มออกซิเจนชั่วคราว สลายเป็นน้ำ+ออกซิเจนใน ~ครึ่งวัน — กุ้งเริ่มตาย ~30 มก./ล.' }
  };
  // สารเคมีแต่ละตัวเป็นของแข็ง (ใช้ กก.) หรือของเหลว (ใช้ ลิตร) — เจ้าของสั่ง 2026-12-13 ; ภายในยังคิดเป็นกรัม (ของเหลว 1 ลิตร ≈ 1,000 ก. ตามเดิม)
  const CHEM_FORM = { cl: 's', mn: 's', io: 'l', bk: 'l', hp: 'l' };
  const chemLiquid = (id) => CHEM_FORM[id] === 'l', chemUnit = (id) => (chemLiquid(id) ? 'ลิตร' : 'กก.'), chemAmt = (g) => (Math.round(g) / 1000).toLocaleString('th-TH', { maximumFractionDigits: 2 });
  function chemPondM3() { const c = state.cfg; return Math.max(1, c ? c.rai * 1600 * Math.max(state.water, 0.5) : 1); }
  const CHEM_MAX_G = 150000;   /* ใส่ได้ครั้งละไม่เกิน 150 กก./ลิตร (เจ้าของสั่ง 2026-12-29) ; ค่าสไลเดอร์เป็นกรัม/มล. */
  function fillChemUI() {
    const id = $('pkChem').value, X = Bio.CHEMX[id], u = CHEM_USE[id], V = chemPondM3(), maxG = CHEM_MAX_G, t = state.cfg.ptank, cur = Number($('pkChemAmt').value);
    if (Number($('pkChemAmt').max) !== maxG || $('pkChemAmt').dataset.id !== id) { $('pkChemAmt').max = maxG; $('pkChemAmt').min = 1000; $('pkChemAmt').step = 1000; if (cur > maxG || $('pkChemAmt').dataset.id !== id) $('pkChemAmt').value = 5000; }
    $('pkChemAmt').dataset.id = id; const g = Number($('pkChemAmt').value); $('pkChemV').textContent = chemAmt(g); $('pkChemU').textContent = chemUnit(id); $('pkChemStpU').textContent = chemUnit(id); $('pkChemForm').textContent = chemLiquid(id) ? '(ของเหลว)' : '(ของแข็ง)';
    const dose = g * X.act / V, inTank = (t.chem[id] || 0) / 1000 / V;
    $('pkChemInfo').textContent = 'สารออกฤทธิ์ ' + Math.round(X.act * 100) + '% • ใส่ ' + chemAmt(g) + ' ' + chemUnit(id) + ' ถ้าปล่อยลงบ่อทั้งหมด (น้ำ ~' + Math.round(V).toLocaleString('th-TH') + ' ลบ.ม.) ≈ ' + dose.toFixed(dose < 1 ? 2 : 1) + ' มก./ล. • ช่วงที่ใช้ทั่วไป ' + u.dose + (inTank > 0 ? ' • ในถังตอนนี้ ≈ ' + inTank.toFixed(inTank < 1 ? 2 : 1) + ' มก./ล. (เมื่อปล่อยหมด)' : '');
  }
  // ===== ถังหมักจุลินทรีย์ 2 หัวข้อ: ลงจุล / ลงสารเคมี (เจ้าของสั่ง 2026-12-13) =====
  // ถังมีของอีกชนิดค้างอยู่ → ห้ามใส่ ต้องกด "เคลียร์ถัง" ก่อน (ปุ่มเคลียร์กระพริบเตือน) ; จุลินทรีย์ = หัวเชื้อ/กากน้ำตาล ; สารเคมี = สารออกฤทธิ์ในถัง
  let pkTab = 'mic', pkFlashT = 0;
  const pkMicContent = () => { const t = state.cfg && state.cfg.ptank; return !!(t && (t.prod || t.ncfu > 0 || t.sugar > 0.01 || t.addedG > 0 || t.addedSug > 0)); };
  const pkChemContent = () => { const t = state.cfg && state.cfg.ptank; return !!(t && t.chem && Object.keys(t.chem).some((k) => t.chem[k] > 0.01)); };
  function pkConflictNow() { return pkTab === 'chem' ? pkMicContent() : pkChemContent(); }
  function pkBlock(kind) {   // kind = ชนิดที่กำลังจะใส่ ('mic' | 'chem') ; คืน true = ถูกบล็อก
    const bad = kind === 'chem' ? pkMicContent() : pkChemContent(); if (!bad) return false;
    toast(kind === 'chem' ? '🧹 ในถังมีจุลินทรีย์/กากน้ำตาลอยู่ — กด "เคลียร์ถัง" ก่อนจึงจะลงสารเคมีได้' : '🧹 ในถังมีสารเคมีอยู่ — กด "เคลียร์ถัง" ก่อนจึงจะลงจุลินทรีย์ได้');
    const b = $('pkClear'); b.classList.add('flash'); clearTimeout(pkFlashT); pkFlashT = setTimeout(fillPTankUI, 3500); return true;
  }
  function setPkTab(tab) {
    pkTab = tab === 'chem' ? 'chem' : 'mic'; const card = $('ptankCard');
    qsa('#pkTabs .pk-tab').forEach((b) => b.classList.toggle('on', b.dataset.pk === pkTab));
    qsa('#ptankCard [data-pk]').forEach((e) => { if (e.classList.contains('pk-tab')) return; e.hidden = !(e.dataset.pk === 'both' || e.dataset.pk === pkTab); });
    let n = 0; const dig = ['①', '②', '③', '④', '⑤', '⑥'];
    qsa('#ptankCard .tk-sec').forEach((s) => { if (s.hidden) return; const tt = s.querySelector('.tk-t'); if (!tt || !tt.dataset.base) return; const base = (pkTab === 'chem' && tt.dataset.baseChem) || tt.dataset.base; tt.textContent = (pkTab === 'chem' && s.id === 'pkChemSec' ? '🧪 ' : dig[n] + ' ') + base; n++; });
    card.classList.toggle('pk-chem', pkTab === 'chem'); fillPTankUI();
  }
  qsa('#pkTabs .pk-tab').forEach((b) => b.addEventListener('click', () => setPkTab(b.dataset.pk)));
  function fillPTankUI() {
    if ($('ptankCard').hidden || !state.cfg || !state.cfg.ptank) return; const t = state.cfg.ptank, w = state.cfg.wq, n = t.vol > 1 ? t.ncfu / (t.vol * 1000) : 0;
    $('pkState').textContent = 'น้ำ ' + Math.round(t.vol) + ' / ' + PTANK_CAP + ' ล. • ปั๊มน้ำ ' + (t.pump ? '🟢' : '⚪') + ' • ลม ' + (t.aer ? '🟢' : '⚪') + ' • วาล์ว ' + (t.valve ? '🟢' : '⚪') + (t.prod ? ' • ' + PROBIO_BY[t.prod].name.split(' ')[0] : '');
    { const cf = pkConflictNow(), box = $('pkConflict'); box.hidden = !cf; if (cf) box.textContent = pkTab === 'chem' ? '⚠️ ในถังมีจุลินทรีย์/กากน้ำตาลอยู่ — กด 🧹 เคลียร์ถัง (ปุ่มกระพริบด้านล่าง) ก่อนจึงจะลงสารเคมีได้' : '⚠️ ในถังมีสารเคมีอยู่ — กด 🧹 เคลียร์ถัง (ปุ่มกระพริบด้านล่าง) ก่อนจึงจะลงจุลินทรีย์ได้'; $('pkClear').classList.toggle('flash', cf);
      ['pkAdd', 'pkSugAdd'].forEach((id) => $(id).classList.toggle('blocked', pkChemContent())); $('pkChemAdd').classList.toggle('blocked', pkMicContent()); }
    $('pkBar').style.width = (t.vol / PTANK_CAP * 100) + '%'; $('pkPump').textContent = t.pump ? '⏹ ปิดปั๊มน้ำ' : '🔌 เปิดปั๊ม 1 นิ้ว ดูดน้ำจากบ่อ'; $('pkAer').textContent = t.aer ? '⏹ ปิดปั๊มลม' : '💨 เปิดปั๊มลม (เติมอากาศ)'; $('pkValve').textContent = t.valve ? '⏹ ปิดวาล์ว' : '🚰 เปิดวาล์วปล่อยลงบ่อ';
    // เครื่องหมายถูกบนปุ่ม: บอกว่าใส่หัวเชื้อ/กากน้ำตาลลงถังแล้วเท่าไร (รวมตั้งแต่เคลียร์ถังครั้งล่าสุด) — ยังกดใส่เพิ่มได้
    { const ba = $('pkAdd'), bs = $('pkSugAdd'), ag = t.addedG || 0, as = t.addedSug || 0;
      ba.textContent = ag > 0 && t.prod ? '✓ ใส่หัวเชื้อแล้ว ' + ag + ' กรัม (กดเพิ่มได้)' : '➕ ใส่หัวเชื้อ'; ba.classList.toggle('done', ag > 0 && !!t.prod);
      bs.textContent = as > 0 ? '✓ ใส่กากน้ำตาลแล้ว ' + as + ' กก. (กดเพิ่มได้)' : '➕ ใส่กากน้ำตาล'; bs.classList.toggle('done', as > 0); }
    const mic = (w && w.mic && t.prod) ? (w.mic[t.prod] || 0) : 0;
    if (pkTab === 'chem') { const rows = [['น้ำในถัง (ล.)', Math.round(t.vol)]].concat(Object.keys(t.chem || {}).filter((k) => t.chem[k] > 0.01).map((k) => [Bio.CHEMX[k].name.split(' ')[0] + ' สารออกฤทธิ์ในถัง (กก. / มก.ต่อล.)', (t.chem[k] / 1e6).toFixed(3) + ' / ' + (t.vol > 1 ? (t.chem[k] / t.vol).toFixed(1) : '—')])); if (rows.length === 1) rows.push(['สารเคมีในถัง', 'ยังไม่ได้ใส่']); $('pkVals').innerHTML = rows.map((r) => '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join(''); }
    else $('pkVals').innerHTML = [['เชื้อในถัง (CFU/มล.)', fmtN(n)], ['กากน้ำตาลเหลือ (ก./ล.)', t.vol > 1 ? (t.sugar / t.vol).toFixed(2) : '—'], ['เติมอากาศมาแล้ว', t.hrs.toFixed(1) + ' ชม.'], ['เชื้อชนิดนี้ในบ่อ (CFU/มล.)', fmtN(mic)]].concat(t.vol > 5 && w ? [['กรดในถัง (มก.CaCO₃ เทียบ/ล.)', (t.acid / t.vol * 50000).toFixed(0)], ['pH น้ำหัวเชื้อ (ประมาณ)', wqPH(w.alk - t.acid / t.vol, w.ct, w.sal).toFixed(1)]] : []).concat(Object.keys(t.chem || {}).filter((k) => t.chem[k] > 0 && t.vol > 1).map((k) => [Bio.CHEMX[k].name.split(' ')[0] + ' ในถัง (มก./ล.)', (t.chem[k] / t.vol).toFixed(1)])).map((r) => '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('');
    const m = t.prod ? PROBIO_BY[t.prod] : null;
    $('pkWarn').textContent = (t.pump || t.aer || t.valve) && !state.speed ? '⏸ ตั้งเครื่องไว้แล้ว แต่เวลาเกมหยุดอยู่ — กดเล่นเวลา เครื่องถึงจะทำงาน' : pkTab === 'chem' ? (pkChemContent() ? (t.vol < 5 ? 'ℹ️ เปิดปั๊มดูดน้ำจากบ่อมาละลายสารก่อน แล้วเปิดวาล์วปล่อยลงบ่อ' : 'ℹ️ พร้อมปล่อยลงบ่อ — เปิดวาล์วเมื่อต้องการ (สารเคมีไหลลงบ่อเลี้ยงทันที)') : 'เลือกสารเคมีและปริมาณ แล้วกด ใส่สารเคมีลงถัง') : !t.prod ? 'ใส่หัวเชื้อก่อน' : (m.aerob && !t.aer && t.vol > 5 ? '⚠️ เชื้อชนิดนี้ต้องการอากาศ — ไม่เปิดปั๊มลมจะเพิ่มจำนวนช้ามาก' : (t.sugar < 0.01 * Math.max(1, t.vol) && t.ncfu > 0 ? 'ℹ️ กากน้ำตาลหมดแล้ว เชื้อหยุดเพิ่มจำนวน (ปล่อยลงบ่อได้)' : ''));
  }
  function openPTank(preId, chemId) {
    if (!state.started || !state.cfg) { toast('กด "เริ่มเกม" ก่อนครับ'); return; } wqInit(state.cfg); ptankInit(state.cfg);
    if (!$('pkProd').options.length) PROBIO.forEach((m) => { const o = document.createElement('option'); o.value = m.id; o.textContent = m.name; $('pkProd').appendChild(o); });
    if (!$('pkChem').options.length) Object.keys(Bio.CHEMX).forEach((k) => { const o = document.createElement('option'); o.value = k; o.textContent = Bio.CHEMX[k].name; $('pkChem').appendChild(o); });
    if (chemId) $('pkChem').value = chemId; fillChemUI();
    if (preId) $('pkProd').value = preId; $('pkAmtV').textContent = $('pkAmt').value; $('pkSugV').textContent = $('pkSug').value; $('pkRate').value = state.cfg.ptank.rate; $('pkRateV').textContent = state.cfg.ptank.rate; $('ptankCard').hidden = false; $('eqCard').hidden = true; $('tankCard').hidden = true; if (chemId) pkTab = 'chem'; else if (preId) pkTab = 'mic'; setPkTab(pkTab);   // เข้าจากสารเคมี → แท็บลงสารเคมี ; เข้าจากจุลินทรีย์ → แท็บลงจุล ; ไม่งั้นจำแท็บล่าสุด
  }
  window.__openPTank = (a, b) => openPTank(a, b);   // (สำหรับทดสอบ)
  $('pkAmt').addEventListener('input', () => { $('pkAmtV').textContent = $('pkAmt').value; });
  $('pkChem').addEventListener('change', () => { fillChemUI(); });
  $('pkChemAmt').addEventListener('input', () => { fillChemUI(); });
  function doChemAdd(id, g) {
    const t = state.cfg.ptank, X = Bio.CHEMX[id]; t.chem[id] = (t.chem[id] || 0) + g * X.act * 1000;   // มก.สารออกฤทธิ์
    { const cb = matCost('chem_' + id, g / 1000, 'matBaht'); if (cb) { log('💰 ค่าสารเคมี ' + X.name.split(' ')[0] + ' ' + (g / 1000).toFixed(2) + ' กก. = ' + cb.toLocaleString('en-US') + ' บาท'); refreshSim(); } }
    log('ใส่ ' + X.name + ' ' + chemAmt(g) + ' ' + chemUnit(id) + ' ลงถังหมัก (สารออกฤทธิ์ ' + chemAmt(g * X.act) + ' กก.)'); toast('✓ ใส่' + X.name.split(' ')[0] + ' ' + chemAmt(g) + ' ' + chemUnit(id) + ' ลงถังแล้ว'); fillChemUI(); fillPTankUI();
  }
  // ป๊อปอัปกลางจอยืนยันก่อนใส่สารเคมี (เจ้าของสั่ง 2026-12-02 กันกดพลาด) — แสดงข้อเท็จจริงกลางๆ ไม่ห้าม ผู้เลี้ยงตัดสินใจเอง
  $('pkChemAdd').addEventListener('click', () => {
    if (pkBlock('chem')) return;
    const t = state.cfg.ptank, id = $('pkChem').value, X = Bio.CHEMX[id], u = CHEM_USE[id], g = Number($('pkChemAmt').value), V = chemPondM3(), dose = g * X.act / V, inTank = (t.chem[id] || 0) / 1000 / V, tot = dose + inTank, fd = (n) => n.toFixed(n < 1 ? 2 : 1), L = [];
    L.push(['สาร', X.name]); L.push(['ปริมาณที่ใส่', chemAmt(g) + ' ' + chemUnit(id) + ' (' + (chemLiquid(id) ? 'ของเหลว' : 'ของแข็ง') + ') • สารออกฤทธิ์ ' + chemAmt(g * X.act) + ' กก.']);
    L.push(['ถ้าปล่อยลงบ่อเลี้ยงหมด', '≈ ' + fd(dose) + ' มก./ล. (น้ำบ่อ ~' + Math.round(V).toLocaleString('th-TH') + ' ลบ.ม.)' + (inTank > 0 ? ' • รวมที่มีในถังอยู่แล้ว ≈ ' + fd(tot) + ' มก./ล.' : '')]);
    L.push(['ช่วงที่ใช้ทั่วไป', u.dose + ' • กุ้งเริ่มตายที่ ~' + X.lc + ' มก./ล. (LC50 โมเดล) • ปริมาณนี้ ≈ ' + Math.round(tot / X.lc * 10) / 10 + ' เท่าของระดับนั้น']);
    L.push(['วาล์วปล่อยลงบ่อ', t.valve ? '🟢 เปิดอยู่ — สารจะไหลลงบ่อเลี้ยงทันทีที่ผสม' : '⚪ ปิดอยู่ — สารค้างในถังจนกว่าจะเปิดวาล์ว']);
    const box = $('ccLines'); box.textContent = ''; L.forEach(([k, v]) => { const d = document.createElement('div'); d.className = 'cc-l'; const b = document.createElement('b'); b.textContent = k + ': '; d.append(b, document.createTextNode(v)); box.appendChild(d); });
    $('chemCfBox').hidden = false; $('ccYes').onclick = () => { $('chemCfBox').hidden = true; doChemAdd(id, g); };
  });
  $('ccNo').addEventListener('click', () => { $('chemCfBox').hidden = true; }); $('chemCfBox').addEventListener('click', (e) => { if (e.target === $('chemCfBox')) $('chemCfBox').hidden = true; });
  $('pkSug').addEventListener('input', () => { $('pkSugV').textContent = $('pkSug').value; });
  $('pkRate').addEventListener('input', () => { state.cfg.ptank.rate = Number($('pkRate').value); $('pkRateV').textContent = $('pkRate').value; });
  $('pkAdd').addEventListener('click', () => {
    if (pkBlock('mic')) return;
    const t = state.cfg.ptank, id = $('pkProd').value, g = Number($('pkAmt').value);
    if (t.prod && t.prod !== id && t.ncfu > 0) { toast('ในถังมีเชื้อ ' + PROBIO_BY[t.prod].name.split(' ')[0] + ' อยู่ — เคลียร์ถังก่อนจึงเปลี่ยนชนิด'); return; }
    t.prod = id; t.ncfu += g * PROBIO_BY[id].cfu; t.addedG = (t.addedG || 0) + g; toast('✓ ใส่หัวเชื้อแล้ว ' + g + ' กรัม'); log('ใส่หัวเชื้อ ' + PROBIO_BY[id].name + ' ' + g + ' กรัม ลงถังหมักจุลินทรีย์'); fillPTankUI();
  });
  $('pkSugAdd').addEventListener('click', () => { if (pkBlock('mic')) return; const t = state.cfg.ptank, kg = Number($('pkSug').value); t.sugar += kg * 1000 * 0.5; t.addedSug = (t.addedSug || 0) + kg; { const cb = matCost('molasses', kg, 'micBaht'); if (cb) { log('💰 ค่ากากน้ำตาล ' + kg + ' กก. = ' + cb.toLocaleString('en-US') + ' บาท (ถังจุลินทรีย์)'); refreshSim(); } } toast('✓ ใส่กากน้ำตาลแล้ว ' + kg + ' กก.'); log('ใส่กากน้ำตาล ' + kg + ' กก. ลงถังหมักจุลินทรีย์'); fillPTankUI(); });   // กากน้ำตาลมีน้ำตาล ~50%
  $('pkPump').addEventListener('click', () => { const t = state.cfg.ptank; if (!t.pump && state.water < 0.1) { toast('บ่อเลี้ยงยังไม่มีน้ำให้ปั๊มดูด'); return; } t.pump = !t.pump; fillPTankUI(); });
  $('pkAer').addEventListener('click', () => { const t = state.cfg.ptank; t.aer = !t.aer; log((t.aer ? 'เปิด' : 'ปิด') + 'ปั๊มลมถังหมักจุลินทรีย์'); fillPTankUI(); });
  $('pkValve').addEventListener('click', () => { const t = state.cfg.ptank; t.valve = !t.valve; log((t.valve ? 'เปิด' : 'ปิด') + 'วาล์วปล่อยจุลินทรีย์ลงบ่อ'); fillPTankUI(); });
  $('pkClear').addEventListener('click', () => { const t = state.cfg.ptank; Object.assign(t, { vol: 0, prod: null, ncfu: 0, sugar: 0, pump: false, aer: false, valve: false, hrs: 0, chem: {}, acid: 0, addedG: 0, addedSug: 0 }); log('เคลียร์ถังหมักจุลินทรีย์'); toast('เคลียร์ถังแล้ว'); fillPTankUI(); });
  $('pkRel').addEventListener('click', () => startRelMove(window.__pondMode === 'reservoir' ? '__relRM' : '__relM'));
  $('pkClose').addEventListener('click', () => { $('ptankCard').hidden = true; });
  $('pkX').addEventListener('click', () => { $('ptankCard').hidden = true; });
  $('probioClose').addEventListener('click', () => { $('probioBox').hidden = true; });
  setInterval(() => fillPTankUI(), 500);
  // ===== บ่อพัก: ถังลงปูน (ถังผสม) + ถังลงจุลินทรีย์ (ถังหมัก) — เจ้าของสั่ง 2026-12-15 =====
  // ใช้ตรรกะถังเดิมทั้งหมด โดย "สลับบริบท" เป็นบ่อพักชั่วคราว: c.tank/ptank → tankR/ptankR, c.wq/bio → rwq/rbio, state.water → ระดับบ่อพัก, c.rai → ไร่บ่อพัก
  // ปิดการฉีดก้อนสาร 3 มิติของบ่อเลี้ยง (ผสมทั้งบ่อพักทันที) • ต้นทุนที่เกิดระหว่างสลับ (ไฟ/น้ำมัน/วัสดุ/จุลินทรีย์) บันทึกเป็นของบ่อพักใน state.cost.res
  let resDepth = 0, resSave = null;
  function resInit(c) {
    if (!c.tankR) c.tankR = { vol: 0, solids: {}, dis: {}, amt: { ca: 0, mg: 0, alk: 0, ct: 0, tds: 0 }, pump: false, valve: false, rate: 60 };
    if (!c.ptankR) c.ptankR = { vol: 0, prod: null, ncfu: 0, sugar: 0, pump: false, aer: false, valve: false, rate: 20, hrs: 0, chem: {}, acid: 0 };
    if (!c.rwq.mic) c.rwq.mic = {};
  }
  function resEnter() {
    const c = state.cfg; if (!c || !c.rwq || !c.rbio || !c.reservoir) return false; if (resDepth++ > 0) return true; resInit(c);
    resSave = { tank: c.tank, ptank: c.ptank, wq: c.wq, bio: c.bio, rai: c.rai, water: state.water, inj: window.__p3Inject, plm: window.__p3PlumeMean, mrg: window.__p3PlumeMerge, prc: window.__p3Precip, kwh: state.cost.kwh, fuel: state.cost.fuelL, mat: state.cost.matBaht || 0, mic: state.cost.micBaht || 0 };
    resSave.mgs = c.mgSed; resSave.dol = c.dolMg; c.mgSed = c.rmgSed; c.dolMg = c.rdolMg; c.tank = c.tankR; c.ptank = c.ptankR; c.wq = c.rwq; c.bio = c.rbio; c.rai = c.reservoir.rai; state.water = c.reservoir.level; window.__p3Inject = null; window.__p3PlumeMean = null; window.__p3PlumeMerge = null; window.__p3Precip = null; return true;
  }
  function resLeave() {
    if (resDepth <= 0) { resDepth = 0; return; } if (--resDepth > 0) return; const c = state.cfg, v = resSave; resSave = null; if (!c || !v) return;
    c.rmgSed = c.mgSed; c.rdolMg = c.dolMg; c.mgSed = v.mgs; c.dolMg = v.dol; c.tankR = c.tank; c.ptankR = c.ptank; c.reservoir.level = state.water; c.tank = v.tank; c.ptank = v.ptank; c.wq = v.wq; c.bio = v.bio; c.rai = v.rai; state.water = v.water; window.__p3Inject = v.inj; window.__p3PlumeMean = v.plm; window.__p3PlumeMerge = v.mrg; window.__p3Precip = v.prc;
    const R = state.cost.res || (state.cost.res = { kwh: 0, fuelL: 0, matBaht: 0, micBaht: 0 }); R.kwh += state.cost.kwh - v.kwh; R.fuelL += state.cost.fuelL - v.fuel; R.matBaht = (R.matBaht || 0) + (state.cost.matBaht || 0) - v.mat; R.micBaht = (R.micBaht || 0) + (state.cost.micBaht || 0) - v.mic;
  }
  function withRes(fn) { if (!resEnter()) return undefined; try { return fn(); } finally { resLeave(); } }
  const uiRes = () => window.__pondMode === 'reservoir';
  { const wrap = (nm, f) => function () { const a = arguments; return uiRes() ? withRes(() => f.apply(null, a)) : f.apply(null, a); };
    openTank = wrap('openTank', openTank); openPTank = wrap('openPTank', openPTank); fillTankUI = wrap('fillTankUI', fillTankUI); fillPTankUI = wrap('fillPTankUI', fillPTankUI); fillChemUI = wrap('fillChemUI', fillChemUI); }
  ['tankCard', 'ptankCard', 'chemCfBox'].forEach((id) => { const el = $(id); if (!el) return; ['click', 'input', 'change'].forEach((ev) => {
    el.addEventListener(ev, (e) => { if (uiRes() && resEnter()) e._resIn = true; }, true);   // เข้าบริบทบ่อพักก่อนตัวจัดการเหตุการณ์ของปุ่ม/ช่องในการ์ด
    el.addEventListener(ev, (e) => { if (e._resIn) { e._resIn = false; resLeave(); } }, false); }); });
  function resTick(dt) { const c = state.cfg; if (!c || !c.rwq || !c.rbio || !(c.reservoir && c.reservoir.level > 0)) return; withRes(() => { if (c.tankR) tankTick(dt); if (c.ptankR) ptankTick(dt); chemTick(dt); }); }   /* chemTick = เคมีบ่อพักเหมือนบ่อเลี้ยง (ตกตะกอน CaCO₃/Mg(OH)₂ เมื่อเกินค่าละลาย) */
  function resRel() {   // จุดปล่อยลงบ่อพัก (ปูน/จุลินทรีย์) — ย้ายได้ ค่าเริ่มต้นหน้าถัง
    const c = state.cfg, sp = window.__p3ResSpot ? window.__p3ResSpot() : null; if (!c.relR) c.relR = { chem: { x: sp ? sp.cx - 7 : 0, z: sp ? sp.cz + sp.b * 0.6 : 0 }, mic: { x: sp ? sp.cx + 7 : 0, z: sp ? sp.cz + sp.b * 0.6 : 0 } }; return c.relR;
  }
  const resViews = () => { const c = state.cfg; if (!c || !c.tankR) return { t: null, p: null }; return { t: withRes(() => tankView()) || null, p: withRes(() => ptankView()) || null }; };

  // ===== อาหารกุ้ง: โปรตีน + เบอร์เม็ด =====
  // จำนวนเม็ด/กรัม: คำนวณจากขนาดเม็ดสมมติ (เส้นผ่านศูนย์กลาง d, ยาว 1.2d, ความหนาแน่นเม็ด 1.25 ก./ซม.³; เม็ดบด crumble คิดปริมาตร 60% ของแท่งกลม) — ยังไม่ใช่ตารางผู้ผลิตจริง
  const FEED_P = [32, 35, 38, 42, 45];
  const FEED_PRICE = { 45: 52, 42: 48, 38: 44, 35: 34, 32: 30 };   // ราคาอาหารเม็ด ฿/กก. ตามโปรตีน (เจ้าของกำหนด 2026-11-30) — คิดต้นทุนตั้งแต่วันเริ่มเกม ตามอาหารที่ใช้จริง (หว่าน/มือ/เครื่องหว่าน)
  // ราคาที่แอดมินตั้ง (หลังบ้าน → จำลองเลี้ยงกุ้ง) ดึงตอนเปิดเกม — ถ้าดึงไม่ได้ใช้ค่าเริ่มต้นด้านบน/ด้านล่าง; ค่าไฟ/น้ำมันคิดจากหน่วยสะสม × ราคาปัจจุบัน (เปลี่ยนราคาระหว่างเกม ยอดสะสมเปลี่ยนตาม) ส่วนอาหารคิดตามราคา ณ ตอนใช้
  function feedCostAdd(kg) { if (!(kg > 0) || !state.cfg) return; const pr = FEED_PRICE[state.cfg.feed ? state.cfg.feed.protein : 38] || 44; state.cost.feedBaht = (state.cost.feedBaht || 0) + kg * pr; jrFeed(kg); }
  const FEED_T = [['01', 0.6, 0], ['02', 0.9, 0], ['02s', 1.1, 0], ['03', 1.3, 0], ['03s', 1.5, 0], ['03p', 1.7, 1], ['04s', 1.9, 1], ['04', 2.1, 1], ['05', 2.4, 1]];
  const FEED_RHO = 1.25;
  // อัตราจมน้ำ/ลอยน้ำของอาหารแต่ละเบอร์ ที่แอดมินตั้ง (หลังบ้าน → จำลองเลี้ยงกุ้ง → อาหารเม็ด); ว่าง = ใช้สูตรแรงต้านน้ำของฟิสิกส์ใน pond3d.js
  const FEED_SINK = {};
  // ค่าจากหลังบ้านแอดมิน (สายพันธุ์/ราคา/ความเร็วจมอาหาร) ดึงใหม่ทุกครั้งแบบไม่แคช: ตอนเปิดหน้า, ตอนกดเริ่ม/เล่นต่อเกม, ตอนกลับมาที่แท็บ/แอป และทุก 5 นาที — มือถือกับคอมจะได้ค่าเดียวกัน ไม่ค้างค่าเก่าที่โหลดไว้ตั้งแต่เปิดหน้า (เจ้าของสั่ง 2026-12-06)
  const NOSTORE = { cache: 'no-store' };
  function syncServerCfg() {
    if (window.Shrimp) fetch('/api/sim/strain-pct', NOSTORE).then((r) => r.json()).then((j) => { if (j && j.cfg) Shrimp.setCfg(j.cfg); else if (j && j.pct) Shrimp.setPct(j.pct); }).catch(() => {});
    fetch('/api/sim/prices', NOSTORE).then((r) => r.json()).then((j) => { const p = j && j.prices; if (!p) return; [45, 42, 38, 35, 32].forEach((k) => { if (p['feed' + k] > 0) FEED_PRICE[k] = p['feed' + k]; }); if (p.kwh > 0) PRICE.kwh = p.kwh; if (p.diesel > 0) PRICE.diesel = p.diesel; }).catch(() => {});
    fetch('/api/sim/modules', NOSTORE).then((r) => r.json()).then((j) => { if (window.Bio && Bio.setEnabled) Bio.setEnabled(j && j.modules ? j.modules : null); }).catch(() => {});   // เปิด/ปิดโมดูลน้ำจากหลังบ้าน (ไม่ได้ค่า = เปิดทุกตัว)
    fetch('/api/sim/feed-sink', NOSTORE).then((r) => r.json()).then((j) => { if (j && j.sink) { Object.keys(FEED_SINK).forEach((k) => { delete FEED_SINK[k]; }); Object.keys(j.sink).forEach((k) => { FEED_SINK[k] = j.sink[k]; }); } }).catch(() => {});
  }
  fetch('/api/sim/flags', { cache: 'no-store' }).then((r) => r.json()).then((j) => { window.__trZoomFree = !!(j && j.truckZoomFree); }).catch(() => {});   // สวิตช์หลังบ้าน: ซูมรถขนส่งได้ใกล้สุดไหม (ปิด = จำกัดซูมตอนมีรถ)
  syncServerCfg(); setInterval(syncServerCfg, 5 * 60 * 1000); $('startBtn').addEventListener('click', syncServerCfg);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncServerCfg(); });
  const feedIsFloat = () => { const f = state.cfg && state.cfg.feed; if (!f) return false; if (f.type === 'float') return true; const o = FEED_SINK[f.size]; return !!(o && o.float); };   // เม็ดลอย = ผู้เล่นเลือก "เม็ดลอย" หรือแอดมินตั้งเบอร์นั้นเป็นลอยน้ำ
  const feedPPG = (t) => 1 / (Math.PI / 4 * t[1] * t[1] * (1.2 * t[1]) * (t[2] ? 1 : 0.6) * 1e-3 * FEED_RHO);
  function feedSetBtnUpd() { const b = $('feedSetBtn'), c = state.cfg; if (!b) return; const f = c && c.feed ? c.feed : { protein: 38, size: '01' }; b.textContent = '🍤 เลือกอาหาร (' + f.protein + '% • เบอร์ ' + f.size + ') ' + ($('feedSet').hidden ? '▾' : '▴'); }
  $('feedSetBtn').addEventListener('click', () => { $('feedSet').hidden = !$('feedSet').hidden; feedSetBtnUpd(); });
  // เปิดหน้าอาหารกุ้งทุกครั้ง (ไม่ว่าเปิดจากเมนู/แจ้งเตือน/ปุ่มไปทำ) ให้ส่วนเลือกอาหาร (โปรตีน/เบอร์/จม-ลอย) ย่ออยู่เสมอ ลดความยาวการ์ด (เจ้าของสั่ง 2026-12-11)
  { const fb = $('feedBox'); new MutationObserver(() => { if (!fb.hidden && !$('feedSet').hidden) { $('feedSet').hidden = true; feedSetBtnUpd(); } }).observe(fb, { attributes: true, attributeFilter: ['hidden'] }); }
  const feedSz = () => { const f = (state.cfg && state.cfg.feed) || { size: '01' }, t = FEED_T.find((x) => x[0] === f.size) || FEED_T[0]; return { k: t[0], d: t[1], pellet: !!t[2], ppg: feedPPG(t) }; };
  // อัตราไหลของอาหารผ่านรูล่างถัง (Beverloo): W = 0.58·ρ_bulk·√g·(D0 − 1.4·d)^2.5 ; รูเล็กกว่า ~6 เท่าของเม็ด = อาหารสะพานติด ไม่ไหล
  // เครื่องหว่านอาหารแบบลอยน้ำ (เจ้าของสั่งเพิ่ม 2026-12-09): ใช้ระบบเดิมทั้งหมด ต่างที่รูปร่าง + ถังจุ 100 กก. (ตัวเลข 100 กก. เจ้าของกำหนดเอง ไม่ใช่สเปกจริงของสินค้า)
  const FEEDER_MODELS = { float: { name: 'เครื่องหว่านอาหารลอยน้ำ', img: 'eq-feeder-float.png', tank: 100 } };
  const feederTankMax = (e) => (FEEDER_MODELS[e && e.model] || EQ_KINDS.feeder).tank;
  const feederFlow = (e, sz) => { const D0 = e.hole / 1000, d = sz.d / 1000; if (e.hole < 6 * sz.d) return 0; const eff = D0 - 1.4 * d; return eff <= 0 ? 0 : 0.58 * 600 * Math.sqrt(9.81) * Math.pow(eff, 2.5) * 1000; };
  const feederDefaults = (e) => { if (e.hole == null) e.hole = 15; if (e.rad == null) e.rad = 5; if (e.cast == null) e.cast = 6; if (e.rest == null) e.rest = 180; if (e.tank == null) e.tank = 0; if (e.tank > feederTankMax(e)) e.tank = feederTankMax(e); if (e.rest > 3600) e.rest = 3600; };
  function renderFeedBox() {
    const c = state.cfg; if (!c.feed) c.feed = { protein: 38, size: '01' }; renderBoat(); feedSetBtnUpd();
    const pr = $('feedProt'), sz = $('feedSize'), ft = $('feedType'); pr.textContent = ''; sz.textContent = ''; ft.textContent = '';
    [['sink', 'เม็ดจม (จมถึงพื้นในไม่กี่วินาที กุ้งกินที่พื้น/กลางน้ำ)'], ['float', 'เม็ดลอย (ลอยที่ผิวน้ำ กุ้งต้องขึ้นมากิน เห็นกินชัด แต่เหลือลอยเน่า/ลมพัดออก)']].forEach(([k, lb]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'fchip' + ((c.feed.type || 'sink') === k ? ' on' : ''); b.textContent = lb; b.addEventListener('click', () => { c.feed.type = k; renderFeedBox(); log('เลือกอาหาร' + (k === 'float' ? 'เม็ดลอย' : 'เม็ดจม')); }); ft.appendChild(b); });
    FEED_P.forEach((p) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'fchip' + (c.feed.protein === p ? ' on' : ''); b.textContent = p + '% • ' + FEED_PRICE[p] + ' ฿/กก.'; if (c.mission) b.disabled = p !== c.mission.protein; b.addEventListener('click', () => { c.feed.protein = p; renderFeedBox(); log('เลือกอาหารโปรตีน ' + p + '%'); }); pr.appendChild(b); });
    FEED_T.forEach((t) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'fchip' + (c.feed.size === t[0] ? ' on' : ''); b.textContent = 'เบอร์ ' + t[0]; b.addEventListener('click', () => { c.feed.size = t[0]; renderFeedBox(); log('เลือกอาหารเบอร์ ' + t[0]); }); sz.appendChild(b); });
    const s = feedSz(); $('feedInfo').textContent = 'ตอนนี้: โปรตีน ' + c.feed.protein + '% • เบอร์ ' + s.k + ' (เม็ด ≈ ' + s.d + ' มม. แบบ' + (s.pellet ? 'เม็ดอัด' : 'บด crumble') + ') • ประมาณ ' + Math.round(s.ppg).toLocaleString('th-TH') + ' เม็ด/กรัม — ค่านี้คำนวณจากขนาดเม็ดสมมติ ไม่ใช่ตารางของผู้ผลิต (แต่ละยี่ห้อต่างกัน) • เครื่องหว่านใช้เบอร์นี้คิดการไหลและจำนวนเม็ด';
    { const o = FEED_SINK[c.feed.size], pv = window.__p3PelletVt ? window.__p3PelletVt(s.d, s.pellet, 15) : null, vt = o && o.vt > 0 ? o.vt / 100 : pv; $('feedInfo').textContent += ' • ' + (feedIsFloat() ? 'ลอยน้ำ (กุ้งต้องขึ้นผิวน้ำกิน ลมพัดไปกองริมขอบ)' : vt ? 'จม ≈ ' + (vt * 100).toFixed(1) + ' ซม./วินาที' + (o && o.vt > 0 ? ' (ตั้งโดยแอดมิน)' : '') : ''); }
  }
  // ===== หว่านอาหารด้วยเรือ / มือ (เทอาหารใส่เรือ → เรือวิ่งตามขอบบ่อด้านที่เลือก หว่านครึ่งวงกลมหน้าเรือ; ไม่มีตั้งเวลา ผู้เลี้ยงสั่งเอง) =====
  /* ไม่มีกุ้งในบ่อ = สั่ง/ตั้งเวลาให้อาหารไม่ได้ทุกทาง (เจ้าของสั่ง 2026-12-25) : เมนูอาหาร เรือ/มือ เครื่องให้อาหาร ออโต้ และตั้งเวลาเตือนหว่านอาหาร */
  const noShrimp = () => !state.stocked || !!(state.pop && !(state.pop.alive > 0));
  const BOAT_SIDES = ['A', 'B', 'C', 'D'];
  function boatCfg() { const c = state.cfg; if (!c.boatSet) c.boatSet = { mode: 'boat', kg: 0, rad: 8, sides: ['A', 'B', 'C', 'D'] }; return c.boatSet; }   // ค่าเริ่มต้น = รอบบ่อ (ทั้ง 4 ด้าน) เจ้าของสั่ง 2026-12-13
  function boatStop(why) { const b = state.cfg && state.cfg.boat; if (!b || !b.active) return; flushBoat(b, true); b.active = false; if (window.__p3FeedFinish) window.__p3FeedFinish(); b.casting = false; log('หว่านอาหารเสร็จ: ' + why + ' (หว่านแล้ว ' + (b.thrown || 0).toFixed(1) + ' กก.)'); toast('🚤 ' + why); if (window.__p3Refresh) window.__p3Refresh(); renderBoat(); }
  function flushBoat(b, force) {   // ส่งอาหารที่สะสมไว้ให้ฉาก 3 มิติคำนวณจุดตกจริง
    if (!(b.acc > 0) || (!force && b.acc < 150)) return; const g = b.acc; b.acc = 0; const fr = window.__p3BoatCast ? window.__p3BoatCast(b.x, b.z, b.hd, b.rad, g) : 1;
    state.cfg.feedPond = (state.cfg.feedPond || 0) + g / 1000 * fr; elemAddFeed(g / 1000 * fr); state.cost.feedKg = (state.cost.feedKg || 0) + g / 1000; feedCostAdd(g / 1000); b.thrown = (b.thrown || 0) + g / 1000;
  }
  function boatTick(dt) {
    const c = state.cfg, b = c && c.boat; if (!b || !b.active) return;
    if (state.water < 0.05) { boatStop('บ่อไม่มีน้ำ'); return; }
    if (noShrimp() && !window.__spectate) { boatStop('ไม่มีกุ้งในบ่อ'); return; }
    let mv = (b.mode === 'hand' ? 1.2 : 2.0) * dt;   // ความเร็ว: เรือ 2 ม./วินาที, เดินหว่านริมคัน 1.2 ม./วินาที (ค่าประมาณ)
    if (b.mode !== 'hand') state.cost.fuelL += 1.5 * dt / 3600;   // เรือติดเครื่องท้าย ~1.5 ลิตร/ชม. (ค่าประมาณ)
    while (mv > 1e-6 && b.seg < b.route.length - 1) {
      const p = b.route[b.seg], q = b.route[b.seg + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 0.001, st = Math.min(mv, L - b.off); b.off += st; mv -= st; const f = b.off / L;
      b.x = p[0] + (q[0] - p[0]) * f; b.z = p[1] + (q[1] - p[1]) * f; b.hd = b.mode === 'hand' ? Math.atan2(-b.z, -b.x) : Math.atan2(q[1] - p[1], q[0] - p[0]); b.casting = !!q[2];
      if (q[2]) b.acc = (b.acc || 0) + st * b.gpm; flushBoat(b, false);
      if (b.off >= L - 1e-6) { b.seg++; b.off = 0; }
    }
    if (b.seg >= b.route.length - 1) boatStop('ครบทุกด้านที่เลือกแล้ว');
  }
  function boatStart(o) {   /* o = คำสั่งของคนงาน (คืนข้อความเมื่อหว่านไม่ได้, คืน '' เมื่อเริ่มแล้ว) ; ไม่ส่ง o = ผู้เล่นกดเอง */
    const job = o && o.sides ? o : null, c = state.cfg, s = job || boatCfg(), fail = (m) => { if (!job) toast(m); return m; }; if (!state.started) { return fail('เริ่มเกมก่อนนะครับ'); }
    if (state.water < 0.05) { return fail('บ่อยังไม่มีน้ำ — สูบน้ำเข้าก่อนถึงจะหว่านได้'); }
    if (!s.sides.length) { return fail('เลือกด้านที่จะหว่านก่อน (A B C D)'); }
    if (!(s.kg >= 1)) { return fail('ตั้งปริมาณอาหารที่จะหว่านก่อน (ตอนนี้ 0 กก.)'); }
    if (c.boat && c.boat.active) { if (job) return 'กำลังหว่านอยู่'; boatStop('ผู้เล่นสั่งหยุด'); return; }
    if (noShrimp()) { return fail('ยังไม่มีกุ้งในบ่อ — ให้อาหารไม่ได้ ปล่อยกุ้งก่อน'); }
    const route = window.__p3BoatRoute ? window.__p3BoatRoute(s.sides, s.mode === 'hand' ? -1.5 : Math.max(3, s.rad * 0.6)) : []; if (route.length < 2) { return fail('ยังวางเส้นทางไม่ได้ (เปิดหน้า 3 มิติสักครั้งก่อน)'); }
    let Lc = 0; for (let i = 1; i < route.length; i++) if (route[i][2]) Lc += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]); if (Lc < 1) { return fail('เส้นทางสั้นเกินไป'); }
    c.boat = { active: true, mode: s.mode, kg: s.kg, rad: s.mode === 'hand' ? Math.min(s.rad, 10) : s.rad, sides: s.sides.slice(), route, seg: 0, off: 0, x: route[0][0], z: route[0][1], hd: 0, casting: false, acc: 0, thrown: 0, gpm: s.kg * 1000 / Lc, len: Lc };
    log((s.mode === 'hand' ? 'หว่านด้วยมือ ' : 'หว่านด้วยเรือ ') + s.kg + ' กก. ด้าน ' + s.sides.join('') + ' รัศมี ' + c.boat.rad + ' ม.'); if (window.__p3Refresh) window.__p3Refresh(); if (job) { renderBoat(); return ''; } $('feedBox').hidden = true; renderBoat();
    if (!state.speed) setSpeed(1);   // เกมหยุดอยู่ (เช่นเด้งเตือนเวลาให้อาหาร) → กดเริ่มหว่านแล้วเดินเวลาต่อเอง ไม่ต้องกด ▶ เล่นต่อซ้ำ (เจ้าของสั่ง 2026-12-06)
      // กดเริ่มหว่านแล้วปิดหน้าต่างอาหารกุ้งทันที (เจ้าของสั่ง 2026-12-02) เพื่อดูเรือ/มือหว่าน
  }
  function renderBoat() {
    const c = state.cfg; if (!c) return; const s = boatCfg(), b = c.boat, act = !!(b && b.active);
    const mb = $('boatMode'); mb.textContent = ''; [['boat', '🚤 เรือ'], ['hand', '🖐️ มือ']].forEach((m) => { const x = document.createElement('button'); x.type = 'button'; x.className = 'fchip' + (s.mode === m[0] ? ' on' : ''); x.textContent = m[1]; x.addEventListener('click', () => { s.mode = m[0]; renderBoat(); }); mb.appendChild(x); });
    const sd = $('boatSides'); sd.textContent = ''; BOAT_SIDES.concat(['รอบบ่อ']).forEach((k) => { const all = k === 'รอบบ่อ', on = all ? s.sides.length === 4 : s.sides.indexOf(k) >= 0, x = document.createElement('button'); x.type = 'button'; x.className = 'fchip' + (on ? ' on' : ''); x.textContent = all ? 'รอบบ่อ' : 'ด้าน ' + k;
      x.addEventListener('click', () => { if (all) s.sides = s.sides.length === 4 ? ['A'] : BOAT_SIDES.slice(); else { const i = s.sides.indexOf(k); if (i >= 0) s.sides.splice(i, 1); else s.sides.push(k); } renderBoat(); }); sd.appendChild(x); });
    BOAT_SIDES.forEach((k) => $('bm' + k).classList.toggle('on', s.sides.indexOf(k) >= 0));
    wkFeedSec();
    if (document.activeElement !== $('boatKg')) $('boatKg').value = s.kg; $('boatKgV').textContent = s.kg; if (document.activeElement !== $('boatRad')) $('boatRad').value = s.rad; $('boatRadV').textContent = s.rad; $('boatRadHint').textContent = s.mode === 'hand' ? '(ครึ่งวงกลมหันเข้าบ่อ จากริมคัน ไกลสุด 10 ม.)' : '(ครึ่งวงกลมหน้าเรือ)';
    $('boatGo').textContent = act ? '⏹ หยุดหว่าน' : (s.mode === 'hand' ? '🖐️ เริ่มหว่านด้วยมือ' : '🚤 เริ่มหว่านด้วยเรือ');
    $('boatInfo').textContent = act ? 'กำลังหว่าน' + (b.mode === 'hand' ? 'ด้วยมือ' : 'ด้วยเรือ') + ' ด้าน ' + b.sides.join('') + ' — หว่านแล้ว ' + (b.thrown || 0).toFixed(1) + ' / ' + b.kg + ' กก. (ต้องกดเล่นเวลาเรือถึงจะวิ่ง)' : 'ด้าน A = หน้า (ใกล้กล้อง) • B = ขวา • C = หลัง • D = ซ้าย • เรือวิ่ง ~2 ม./วินาที ใช้น้ำมันเครื่องท้าย ~1.5 ล./ชม. (ค่าประมาณ) • กดแล้วอาหารกระจายตามที่เรือผ่าน';
  }
  $('boatKg').addEventListener('input', () => { boatCfg().kg = Number($('boatKg').value); renderBoat(); });
  $('boatRad').addEventListener('input', () => { boatCfg().rad = Number($('boatRad').value); renderBoat(); });
  $('boatGo').addEventListener('click', () => boatStart());
  setInterval(() => { if (!$('feedBox').hidden && state.cfg) renderBoat(); }, 700);
  // ④ Auto feed (เจ้าของสั่ง 2026-12-18): มีเครื่องหว่านอาหาร (feeder) ในบ่อแล้ว → ในหน้าต่างอาหารกุ้งมีรายการเครื่อง + เปิด/ปิด + ไปตั้งค่า
  // แตะชื่อเครื่อง/ปุ่ม ⚙️ ในรายการ = ไปหน้าตั้งค่าหว่านอาหารของเครื่อง เหมือนแตะที่ตัวเครื่อง (เจ้าของสั่ง 2026-12-18)
  function renderAutoFeed() {
    const sec = $('autoFeedSec'), list = $('autoFeedList'); if (!sec || !list) return; const fs = (state.cfg && state.cfg.equip || []).filter((q) => q.type === 'feeder'); sec.hidden = !fs.length; if (!fs.length) { list.textContent = ''; return; }
    const key = fs.map((q) => q.id + ':' + (q.on ? 1 : 0) + ':' + Math.round(q.tank || 0)).join('|'); if (list.dataset.k === key) return; list.dataset.k = key; list.textContent = '';
    fs.forEach((q) => { const row = document.createElement('div'); row.className = 'efl'; row.style.cssText = 'display:flex;gap:8px;align-items:center;margin:4px 0;flex-wrap:wrap';
      const lb = document.createElement('span'); lb.style.flex = '1 1 140px'; lb.textContent = (q.on ? '🟢 ' : '⚪ ') + ((FEEDER_MODELS[q.model] || EQ_KINDS.feeder).name) + ' #' + q.id.slice(-3) + ' • ถัง ' + Math.round(q.tank || 0) + '/' + feederTankMax(q) + ' กก.';
      const b1 = document.createElement('button'); b1.type = 'button'; b1.className = 'btn small'; b1.textContent = q.on ? '⏹ ปิด' : '▶ เปิด'; b1.addEventListener('click', () => { eqSel = q.id; $('eqToggle').click(); list.dataset.k = ''; renderAutoFeed(); });
      const b2 = document.createElement('button'); b2.type = 'button'; b2.className = 'btn small'; b2.textContent = '⚙️ ตั้งค่าหว่านอาหาร'; b2.addEventListener('click', () => { $('feedBox').hidden = true; showEqCard(q.id); });
      lb.style.cursor = 'pointer'; lb.addEventListener('click', () => b2.click()); row.append(lb, b2, b1); list.appendChild(row); });
  }
  window.__onWarehouseTap = () => { if (!state.cfg) return; { let bb = $('whMoveBtn'); if (!bb) { bb = document.createElement('button'); bb.id = 'whMoveBtn'; bb.type = 'button'; bb.className = 'btn small ghost'; bb.textContent = '🏗 ย้าย/หมุนโกดัง'; bb.addEventListener('click', () => { $('feedBox').hidden = true; bldCard('wh'); }); const hd = $('feedClose').parentElement; hd.insertBefore(bb, $('feedClose')); } bb.hidden = false; } renderFeedBox(); $('feedSet').hidden = true; feedSetBtnUpd(); $('feedBox').hidden = false; };   // แตะโกดังอาหาร = เปิดหน้าต่างอาหารกุ้ง
  setInterval(() => { if (!$('feedBox').hidden && state.cfg) renderAutoFeed(); }, 700);
  $('feedClose').addEventListener('click', () => { $('feedBox').hidden = true; });
  // สรุปการหว่านตามที่ตั้งไว้ (เจ้าของสั่ง 2026-12-02): แสดงเฉพาะตัวเลข "1 ชม. หว่านได้กี่ กก." ไม่มีคำอธิบาย — อัตราไหล (ก./วิ จาก feederFlow) × เวลาหว่านต่อรอบ × จำนวนรอบ/ชม. (รอบ = หว่าน + พัก)
  function feederSum(e, flow) {
    const el = $('efSum'); if (!el) return; if (!(flow > 0) || !(e.cast > 0)) { el.textContent = ''; if ($('efTop')) $('efTop').hidden = true; return; }
    const kg = flow * e.cast * (3600 / (e.cast + e.rest)) / 1000;
    if ($('efTop')) { $('efTop').hidden = false; $('efTopV').textContent = kg >= 10 ? kg.toFixed(1) : kg >= 1 ? kg.toFixed(2) : kg.toFixed(3); }   // การ์ดเล็กด้านบน (ติดขอบบนตอนเลื่อน) ไม่ต้องเลื่อนลงไปดูตัวเลขตอนปรับค่า
    el.textContent = '📊 1 ชม. หว่านได้ ' + (kg >= 10 ? kg.toFixed(1) : kg >= 1 ? kg.toFixed(2) : kg.toFixed(3)) + ' กก.';
  }
  function feederInfo(e) {
    const s = feedSz(), flow = feederFlow(e, s);
    $('efHoleV').textContent = e.hole; $('efRadV').textContent = e.rad; $('efDia').textContent = '(กว้าง ' + (e.rad * 2) + ' ม.)'; $('efCastV').textContent = e.cast; $('efTankV').textContent = Math.round(e.tank);
    const useMin = e.restU === 60; $('efRestV').textContent = (useMin ? e.rest / 60 : e.rest) + (useMin ? ' นาที' : ' วินาที');
    feederSum(e, flow);
    $('efInfo').textContent = flow <= 0 ? '⚠️ รูปล่อย ' + e.hole + ' มม. เล็กเกินไปสำหรับเม็ดเบอร์ ' + s.k + ' — อาหารสะพานติด ไม่ไหล (ต้องเปิดรูอย่างน้อย ~' + Math.ceil(6 * s.d) + ' มม.)' : '';
  }
  function feederUI(e) {
    feederDefaults(e); e.land = window.__p3FeedLand ? window.__p3FeedLand(e.x, e.z, e.rad) : (e.land == null ? 1 : e.land);
    if (e.restU == null) e.restU = (e.rest >= 120 && e.rest % 60 === 0) ? 60 : 1;
    if (e.restU === 60) e.rest = Math.min(60, Math.max(1, Math.round(e.rest / 60))) * 60; else e.rest = Math.min(60, Math.max(1, Math.round(e.rest)));
    if (e.tank <= 0.001 && e.tankSet > 0) { e.tank = Math.min(e.tankSet, feederTankMax(e)); log('ถังอาหารว่าง — ตั้งปริมาณเท่าที่เคยตั้งไว้ ' + Math.round(e.tank) + ' กก. (' + e.id + ')'); }
    $('efHole').value = e.hole; $('efRad').value = e.rad; $('efCast').value = e.cast; $('efRestU').value = String(e.restU); $('efRest').value = e.restU === 60 ? e.rest / 60 : e.rest; $('efTank').max = feederTankMax(e); $('efTankMax').textContent = feederTankMax(e); $('efTank').value = Math.round(e.tank); feederInfo(e);
  }
  (() => {
    const cur = () => state.cfg.equip.find((q) => q.id === eqSel), upd = () => { const e = cur(); if (!e) return; e.land = window.__p3FeedLand ? window.__p3FeedLand(e.x, e.z, e.rad) : e.land; feederInfo(e); if (window.__p3Refresh) window.__p3Refresh(); };
    $('efHole').addEventListener('input', () => { const e = cur(); if (e) { e.hole = Number($('efHole').value); upd(); } });
    $('efRad').addEventListener('input', () => { const e = cur(); if (e) { e.rad = Number($('efRad').value); upd(); } });
    $('efCast').addEventListener('input', () => { const e = cur(); if (e) { e.cast = Number($('efCast').value); upd(); } });
    const rest = () => { const e = cur(); if (e) { e.restU = Number($('efRestU').value); e.rest = Math.max(1, Math.min(60, Number($('efRest').value) || 1)) * e.restU; upd(); } };
    $('efRest').addEventListener('input', rest); $('efRestU').addEventListener('change', rest);
    $('efTank').addEventListener('input', () => { const e = cur(); if (e) { e.tank = Number($('efTank').value); e.tankSet = e.tank; upd(); } });
    // ปุ่ม −/＋ (กดค้างเพื่อปรับต่อเนื่อง) — แถบเลื่อนกดตรงๆ ไม่ได้ (pointer-events:none ใน CSS)
    qsa('.stp-chips .chip-s.on').forEach((c) => { (window.__stpUser || (window.__stpUser = {}))[c.closest('.stp-chips').dataset.for] = Number(c.dataset.v); });
    qsa('.stp-chips').forEach((g) => { g.querySelectorAll('.chip-s').forEach((c) => c.addEventListener('click', () => { (window.__stpUser || (window.__stpUser = {}))[g.dataset.for] = Number(c.dataset.v); g.querySelectorAll('.chip-s').forEach((x) => x.classList.toggle('on', x === c)); })); });   // ชิปเลือกขั้น −/＋ (เจ้าของสั่ง 2026-12-14: ปุ่มเล็ก 1 5 10)
    qsa('[data-stp]').forEach((b) => { let t1 = 0, t2 = 0; const inp = $(b.dataset.stp), d = Number(b.dataset.d);
      const go = () => { const us = Number((window.__stpUser || {})[b.dataset.stp]) || 0, st = Number(inp.step) || 1, mn = Number(inp.min), mx = Number(inp.max); let v = us > 0 ? Number(inp.value) + d * us : Math.round((Number(inp.value) + d * st) / st) * st; v = Math.max(mn, Math.min(mx, v)); if (v !== Number(inp.value)) { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); } };   // us = ขั้นที่ผู้เล่นเลือกจากชิป 1/5/10 (ถ้ามี)
      const stop = () => { clearTimeout(t1); clearInterval(t2); };
      b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); stop(); go(); t1 = setTimeout(() => { t2 = setInterval(go, 110); }, 450); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((n) => b.addEventListener(n, stop));
      b.addEventListener('click', (ev) => { if (ev.detail === 0) go(); }); });
  })();
  setInterval(() => {   // แถบอาหารเหลือในถัง อัปเดตสดขณะเปิดการ์ดเครื่องหว่าน
    if ($('eqCard').hidden || !eqSel || !state.cfg || !state.cfg.equip) return; const e = state.cfg.equip.find((q) => q.id === eqSel); if (!e || e.type !== 'feeder' || e.tank == null) return;
    const fr = Math.min(1, Math.max(0, e.tank / feederTankMax(e))); $('efTankBar').style.width = (fr * 100) + '%'; $('efTankBar').style.background = fr > 0.4 ? '#22d36b' : fr > 0.15 ? '#fbbf24' : '#ef4444';
    if (document.activeElement !== $('efTank')) $('efTank').value = Math.round(e.tank); $('efTankV').textContent = e.tank.toFixed(e.tank < 10 ? 1 : 0); feederSum(e, feederFlow(e, feedSz()));
  }, 500);
  // ===== ยอ (ถาดเช็คอาหาร): ยกดูจำนวนเม็ดอาหารที่ตกลงยอ =====
  function ensureTrayNos(c) { if (!c || !c.equip) return; ['tray', 'ntu'].forEach((t) => { let mx = 0; c.equip.forEach((e) => { if (e.type === t && e.no > mx) mx = e.no; }); c.equip.forEach((e) => { if (e.type === t && !(e.no > 0)) e.no = ++mx; }); }); }   // หมายเลขยอ 1–N คงที่ตามลำดับที่วาง
  function trayDraw(e, cvEl) {
    const cv = cvEl || $('trayPic'), g = cv.getContext('2d'), W = cv.width, H = cv.height, n = Math.round(e.pel || 0), R = 62, cx = W / 2, cy = H / 2;
    g.clearRect(0, 0, W, H); g.fillStyle = '#12254a'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.lineWidth = 5; g.strokeStyle = '#2a323c'; g.stroke(); g.lineWidth = 1.5; g.strokeStyle = '#8b97a8'; g.beginPath(); g.arc(cx, cy, R - 4, 0, 7); g.stroke();
    let h = 0; for (let i = 0; i < e.id.length; i++) h = (h * 31 + e.id.charCodeAt(i)) >>> 0; const rnd = () => { h = (h + 0x6D2B79F5) >>> 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const m = Math.min(n, 700); g.fillStyle = '#f0cf86'; for (let i = 0; i < m; i++) { const a = rnd() * 6.2832, r = (R - 8) * Math.sqrt(rnd()); g.beginPath(); g.arc(cx + r * Math.cos(a), cy + r * Math.sin(a), 2.1, 0, 7); g.fill(); }
    cv.hidden = false;
  }
  // ===== เมนู "เช็คถาดอาหาร": เลือกยอ 1–N แล้วยกดูเม็ดอาหาร (ยอแต่ละอันมีเสาธงเลขกำกับในบ่อ) =====
  let traySel = null;
  function openTrayBox() { const c = state.cfg; if (!c) { toast('เริ่มเกมก่อนนะครับ'); return; } ensureEquip(); ensureTrayNos(c); $('trayBox').hidden = false; renderTrayBox(); }
  function renderTrayBox() {
    const c = state.cfg, body = $('trayBoxBody'); body.textContent = ''; const trays = (c.equip || []).filter((e) => e.type === 'tray').sort((a, b) => a.no - b.no);
    if (!trays.length) { body.innerHTML = '<div class="muted">ยังไม่มียอในบ่อ — วางที่ คลัง → อาหาร → ถาดเช็คอาหาร (ยอ) (วางได้สูงสุด ' + EQ_KINDS.tray.max + ' อัน)</div>'; if (window.__p3SelectEq) window.__p3SelectEq(null); return; }
    if (!trays.find((e) => e.id === traySel)) traySel = trays[0].id;
    const info = document.createElement('div'); info.className = 'muted tiny'; info.textContent = 'ยอที่วางไว้ทั้งหมด ' + trays.length + ' อัน — แต่ละอันมีเสาธงเลขกำกับอยู่ในบ่อ แตะเลือกยอที่จะตรวจ'; body.appendChild(info);
    const list = document.createElement('div'); list.className = 'tray-list'; trays.forEach((e) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'fchip' + (e.id === traySel ? ' on' : ''); const n = Math.round(e.pel || 0); b.innerHTML = '<span></span><small></small>'; b.firstChild.textContent = 'ยอ ' + e.no; b.querySelector('small').textContent = n < 1 ? 'ว่าง' : n.toLocaleString('th-TH') + ' เม็ด'; b.addEventListener('click', () => { traySel = e.id; renderTrayBox(); }); list.appendChild(b); }); body.appendChild(list);
    const e = trays.find((q) => q.id === traySel), det = document.createElement('div'); det.className = 'tray-det'; body.appendChild(det);
    if (window.__pond3dCfg) window.__pond3dCfg.selEq = e.id;   // ไฮไลต์ยอที่เลือกในฉาก
    const nm = document.createElement('b'); nm.textContent = '🔍 ยอ ' + e.no + ' (ตำแหน่ง ' + e.x.toFixed(0) + ', ' + e.z.toFixed(0) + ' ม.)'; det.appendChild(nm);
    const sh = state.pop && window.Shrimp ? Shrimp.inspect(state.pop, e.x, e.z, 0.6).n : null; const sub = document.createElement('div'); sub.className = 'muted tiny'; sub.textContent = sh == null ? 'ปากยอกว้าง 0.9 ม. วางก้นบ่อ' : 'กุ้งอยู่รอบยอตอนนี้ ~' + sh + ' ตัว (วง 1.2 ม.) • ปากยอกว้าง 0.9 ม.'; det.appendChild(sub);
    const lift = document.createElement('button'); lift.type = 'button'; lift.className = 'btn'; lift.textContent = '🪣 ยกยอดู'; lift.style.margin = '6px 0'; det.appendChild(lift);
    const cv = document.createElement('canvas'); cv.width = 180; cv.height = 180; cv.hidden = true; det.appendChild(cv); const txt = document.createElement('div'); txt.className = 'muted tiny'; det.appendChild(txt);
    const clr = document.createElement('button'); clr.type = 'button'; clr.className = 'btn ghost'; clr.hidden = true; clr.textContent = '🗑️ เทอาหารทิ้ง วางยอคืน'; det.appendChild(clr);
    lift.addEventListener('click', () => { const n = Math.round(e.pel || 0), s = feedSz(); trayDraw(e, cv); cv.hidden = false; txt.textContent = n < 1 ? 'ยกยอ ' + e.no + ': ไม่มีเม็ดอาหารเหลือในยอ' : 'ยกยอ ' + e.no + ': มีเม็ดอาหารในยอ ' + n.toLocaleString('th-TH') + ' เม็ด (~' + (n / s.ppg).toFixed(1) + ' กรัม, เบอร์ ' + s.k + ')'; clr.hidden = n < 1; log('ยกยอ ' + e.no + ' พบเม็ดอาหาร ' + n + ' เม็ด'); if (window.__credit) window.__credit('tray'); });
    clr.addEventListener('click', () => { e.pel = 0; cv.hidden = true; clr.hidden = true; txt.textContent = 'เทอาหารทิ้งแล้ว วางยอ ' + e.no + ' คืนที่เดิม'; renderTrayBox(); });
  }
  $('trayBoxClose').addEventListener('click', () => { $('trayBox').hidden = true; if (window.__pond3dCfg) window.__pond3dCfg.selEq = eqSel || null; });
  $('trayBox').addEventListener('click', (ev) => { if (ev.target === $('trayBox')) { $('trayBox').hidden = true; if (window.__pond3dCfg) window.__pond3dCfg.selEq = eqSel || null; } });
  let trayTouchT = -1e9, trayDown = false;   // กำลังแตะในกล่องยอ → ห้ามสร้างปุ่มใหม่ (บนมือถือแตะแล้วปุ่มถูกแทนที่กลางทาง = กดไม่ติด; เจ้าของแจ้ง 2026-12-16)
  ['pointerdown', 'touchstart'].forEach((ev) => $('trayBox').addEventListener(ev, () => { trayDown = true; trayTouchT = performance.now(); }, true));
  ['pointerup', 'pointercancel', 'touchend', 'touchcancel'].forEach((ev) => $('trayBox').addEventListener(ev, () => { trayDown = false; trayTouchT = performance.now(); }, true));
  setInterval(() => { if (!$('trayBox').hidden && state.cfg && !trayDown && performance.now() - trayTouchT > 2500) { const cvs = $('trayBoxBody').querySelector('canvas'); if (!cvs || cvs.hidden) renderTrayBox(); } }, 3000);   // ตัวเลขเม็ดในยอบนปุ่มอัปเดตเอง (ไม่รีเฟรชตอนกำลังดูภาพยกยอ)
  function trayUI(e) {
    $('trayPic').hidden = true; $('trayClear').hidden = true; $('trayTxt').textContent = '';
    $('trayLift').onclick = () => {
      const n = Math.round(e.pel || 0), s = feedSz();
      trayDraw(e); $('trayTxt').textContent = n < 1 ? 'ยกยอดู: ไม่มีเม็ดอาหารตกลงในยอ' : 'ยกยอดู: มีเม็ดอาหารในยอ ' + n.toLocaleString('th-TH') + ' เม็ด (~' + (n / s.ppg).toFixed(1) + ' กรัม, เบอร์ ' + s.k + ')';
      $('trayClear').hidden = n < 1; log('ยกยอ (' + e.id + ') พบเม็ดอาหาร ' + n + ' เม็ด'); if (window.__credit) window.__credit('tray');
    };
    $('trayClear').onclick = () => { e.pel = 0; $('trayPic').hidden = true; $('trayClear').hidden = true; $('trayTxt').textContent = 'เทอาหารทิ้งแล้ว วางยอคืนที่เดิม'; };
  }
  let eqSel = null, eqMove = null;
  const selPush = () => { if (window.__pond3dCfg) window.__pond3dCfg.selEq = eqMove || eqSel || null; };
  function eqTab(t) { qsa('[data-eqt]', $('eqCard')).forEach((b) => b.classList.toggle('on', b.dataset.eqt === t)); $('eqPaneSet').hidden = t !== 'set'; $('eqPaneMove').hidden = t !== 'move'; }
  qsa('[data-eqt]', $('eqCard')).forEach((b) => b.addEventListener('click', () => eqTab(b.dataset.eqt)));
  let eqPrev = null;
  function showEqCard(id) {
    if (typeof id === 'string' && id.indexOf('__slp:') === 0) id = id.slice(6);   // แตะวงจุดดูดเลน → เปิดการ์ดของปั๊มดูดเลนตัวนั้น
    if (id != null && window.__pondMode && window.__pondMode !== 'culture') {   // โหมดบ่อพัก/คลอง: ทำกิจกรรมของบ่อเลี้ยงไม่ได้ (เหมือนเยี่ยมฟาร์ม) — เปิดได้เฉพาะของบ่อพัก (เจ้าของสั่ง 2026-12-15)
      const eq0 = (state.cfg && state.cfg.equip || []).find((q) => q.id === id), ok = id === '__pumpC' || id === '__pumpO' || id === '__tankR' || id === '__ptankR' || id === '__relRC' || id === '__relRM' || (eq0 && eq0.pond === 'reservoir');
      const ok2 = window.__pondMode === 'canal' ? id === '__pumpC' : ok;   // โหมดคลอง = เหมือนเยี่ยมฟาร์ม: กดของบ่อพัก/บ่อเลี้ยงไม่ได้ เหลือแค่โรงสูบริมคลอง
      if (!ok2) { toast('🧭 โหมด' + (window.__pondMode === 'reservoir' ? 'บ่อพัก' : 'คลอง') + ' — ทำกิจกรรมของบ่อเลี้ยงไม่ได้ (กดวงแหวนแล้วเลือก ③ บ่อเลี้ยงก่อน)'); return; }
    }
    const wasOpen = !$('eqCard').hidden; const _prev = eqSel;
    if (id != null && !($('eqCard').hidden === false && eqSel === id)) eqTab('set');
    if (id === '__pumpC') { openPump('reservoir'); return; }   // โรงสูบน้ำริมคลอง → สูบคลองเข้าบ่อพัก
    if (id === '__pumpO') { openPump('resout'); return; }   // โรงสูบมุมซ้ายบนบ่อพัก → ระบายบ่อพักลงคลอง
    if (id === '__pumpR') { openPump('culture'); return; }   // โรงสูบน้ำมุมบ่อพัก → สูบบ่อพักเข้าบ่อเลี้ยง
    if (id === '__tankR' || id === '__ptankR' || id === '__relRC' || id === '__relRM') { if (window.__pondMode !== 'reservoir') window.__setPondMode('reservoir'); if (id === '__tankR' || id === '__relRC') openTank(); else openPTank(); return; }   // ถังของบ่อพัก
    if (id === '__tank' || id === '__relC') { openTank(); return; }
    if (id === '__ptank' || id === '__relM') { openPTank(); return; }
    if (id == null) { if (!$('eqCard').hidden) { $('eqCard').hidden = true; eqSel = null; selPush(); } return; }
    ensureEquip(); const e = state.cfg.equip.find((q) => q.id === id); if (!e) return; eqSel = id; selPush(); const k = EQ_KINDS[e.type];
    const idx = state.cfg.equip.filter((q) => q.type === e.type && (q.model || '') === (e.model || '')).indexOf(e) + 1, am = e.type === 'aerator' ? aerModel(e) : null;
    const fm = e.type === 'feeder' ? FEEDER_MODELS[e.model] : null; assetImg($('eqImg'), (am && am.img ? am.img : fm ? fm.img : k.img)); $('eqName').textContent = (am ? am.name : fm ? fm.name : k.name) + ' #' + idx;
    $('eqState').textContent = e.on ? '🟢 กำลังทำงาน' : '⚪ ปิดอยู่'; $('eqNote').textContent = k.feeder ? k.note.replace('75', String(feederTankMax(e))) : k.note;
    const t = $('eqToggle'); t.textContent = e.on ? '🔌 ปิดเครื่อง' : '🔌 เปิดเครื่อง'; t.classList.toggle('off', e.on);
    const nl = e.type !== 'aerator', rt = $('eqRoute'), lk = $('eqLink'); rt.hidden = !k.pump || !!k.fixedDst; lk.hidden = !nl;
    $('eqSuck').hidden = !k.sludge; $('eqToggle').hidden = !!k.passive; $('eqFill').hidden = true; if ($('efTop')) $('efTop').hidden = true; $('eqAuto').hidden = AUTO_TYPES.indexOf(e.type) < 0; if (!$('eqAuto').hidden) eqAutoUI(e); $('eqFeed').hidden = !k.feeder; if (k.feeder) feederUI(e); $('eqTray').hidden = e.type !== 'tray'; if (e.type === 'tray' && !(wasOpen && _prev === id)) trayUI(e);
    if (e.type === 'ntu') { $('eqNote').textContent = ntuNote(e); $('eqState').textContent = '📟 เครื่องวัดค่า'; }
    if (k.sludge) { const sx = e.sx != null ? e.sx : e.x, sz = e.sz != null ? e.sz : e.z, dn = window.__p3SludgeAt ? window.__p3SludgeAt(sx, sz) : 1; $('eqNote').textContent = k.note + ' • ดูดเฉพาะรอบ "จุดดูด" รัศมี 50 ซม. (วงที่วางในบ่อ — ย้ายได้ที่แท็บ "ย้าย") ไม่ได้ดูดทั้งบ่อ • เลนที่จุดดูดตอนนี้หนาแน่น ' + dn.toFixed(1) + ' เท่าของค่าเฉลี่ยทั้งบ่อ' + (dn < 0.3 ? ' — เลนตรงจุดดูดหมดแล้ว (ดูดได้แต่น้ำใส) ย้ายจุดไปที่ใหม่ หรือรอให้กระแสน้ำพาเลน/ปูนพื้นบ่อมารวมใหม่' : '') + ' • ตะกอนก้นบ่อรวม ~' + Math.round(state.cfg.sludge) + '%'; }
    if (nl && !k.pump) {
      e.link = window.__p3Link ? window.__p3Link(e) : (e.link || { ok: false, reason: 'เปิดหน้า 3 มิติเพื่อตรวจ' });
      lk.className = 'eq-link ' + (e.link.ok ? 'ok' : 'bad');
      lk.textContent = e.link.ok ? (k.air ? '✅ ท่อลมถึงบ่อแล้ว — ลมไหลลงก้นบ่อเลี้ยง' : k.feeder ? '✅ วางอยู่ในน้ำ — หว่านอาหารรอบตัวเครื่อง' : e.type === 'ntu' ? '✅ หย่อนอยู่ในน้ำแล้ว' : '✅ วางก้นบ่อแล้ว') : '⚠️ ' + e.link.reason;
    }
    if (k.pump) {
      e.src = e.src || k.fixedSrc || 'canal'; e.dst = k.fixedDst || e.dst || (k.fixedSrc ? 'waste' : 'reservoir');
      $('eqSrcL').style.display = k.fixedSrc ? 'none' : ''; $('eqSrc').value = e.src; $('eqDst').value = e.dst;
      e.link = window.__p3Link ? window.__p3Link(e) : (e.link || { ok: false, reason: 'เปิดหน้า 3 มิติเพื่อตรวจท่อ' });
      lk.className = 'eq-link ' + (e.link.ok ? 'ok' : 'bad'); lk.textContent = e.link.ok ? '✅ ต่อท่อครบ — น้ำไหล ' + SRCN[e.src] + ' ➜ ' + SRCN[e.dst] : '⚠️ ' + e.link.reason;
    }
    { const rb = $('eqRot'); if (rb) rb.hidden = !k.light; }
    if (k.light) { const md = e.mode || 'auto', lit = lampLit(e); $('eqState').textContent = (lit ? '💡 ไฟติด' : '⚫ ไฟดับ') + ' • โหมด ' + ({ auto: 'Auto (เปิดตอนมืด)', on: 'เปิดเอง', off: 'ปิด' })[md]; $('eqToggle').textContent = '🔁 เปลี่ยนโหมด (ตอนนี้: ' + ({ auto: 'Auto', on: 'เปิด', off: 'ปิด' })[md] + ')'; $('eqToggle').classList.remove('off'); $('eqToggle').hidden = false; lk.hidden = true; $('eqNote').textContent = k.note + ' • ค่าไฟ ≈ ' + baht(k.kw * PRICE.kwh) + '/ชม. ตอนไฟติด'; }
    aerRpmUI(e);
    $('eqCard').hidden = false;
  }
  function aerRpmUI(e) {
    const box = $('eqAer'); if (!box) return; box.hidden = !e || e.type !== 'aerator'; if (box.hidden) return; const r = aerRpm(e), kw = aerPowerKw(e);
    qsa('[data-rpm]', box).forEach((b) => b.classList.toggle('on', Number(b.dataset.rpm) === r));
    const am = aerModel(e), segs = Math.max(1, Math.min(4, Math.floor(Number(e.segs) || 1))); $('eqBlade').hidden = e.model === 'spiron'; qsa('[data-blade]', $('eqBlade')).forEach((b) => b.classList.toggle('on', (e.blade || 'orange') === b.dataset.blade)); $('eqArm').hidden = e.model !== 'arm'; if (e.model === 'arm') { $('eqArmLen').textContent = (segs * 6) + ' ม. (' + segs + ' ช่วง)'; $('eqArmLess').disabled = segs <= 1; $('eqArmMore').disabled = segs >= 4; }
    $('eqAerSum').textContent = (am.note ? am.note + ' — ' : '') + r + ' รอบ/นาที • ไฟ ' + kw.toFixed(2) + ' kW ≈ ' + baht(kw * PRICE.kwh) + '/ชม. • ออกซิเจนที่เติม ' + Math.round(r / AER_REF_RPM * am.kw / 2.2 * 100) + '% • แรงดันน้ำ ' + Math.round(r / AER_REF_RPM * am.kw / 2.2 * 100) + '% (เทียบเครื่องใบพัดเดิมที่ 100 รอบ)';
  }
  const armSegs = (d) => { const e = state.cfg && state.cfg.equip && state.cfg.equip.find((q) => q.id === eqSel); if (!e || e.type !== 'aerator' || e.model !== 'arm') return; const n = Math.max(1, Math.min(4, (Math.floor(Number(e.segs) || 1)) + d)); if (n === (e.segs || 1)) return; if (d > 0 && window.__p3ArmFits && !window.__p3ArmFits(e, n)) { toast('⚠️ แขนจะชนฝั่ง — ย้ายหรือหมุนเครื่องออกจากฝั่งก่อน จึงต่อแขนได้'); return; } e.segs = n; log((d > 0 ? 'ต่อแขน ' : 'ลดแขน ') + aerModel(e).name + ' (' + e.id + ') เป็น ' + (n * 6) + ' ม.'); aerRpmUI(e); if (window.__p3Refresh) window.__p3Refresh(); };
  qsa('[data-blade]', $('eqBlade')).forEach((b) => b.addEventListener('click', () => { const e = state.cfg && state.cfg.equip && state.cfg.equip.find((q) => q.id === eqSel); if (!e || e.type !== 'aerator' || e.model === 'spiron') return; e.blade = b.dataset.blade; log('เปลี่ยนแบบใบตีน้ำ ' + aerModel(e).name + ' (' + e.id + ') เป็น ' + (e.blade === 'black' ? 'ใบโค้งดำ' : 'ใบส้มเจาะรู')); aerRpmUI(e); if (window.__p3Refresh) window.__p3Refresh(); }));
  $('eqArmMore').addEventListener('click', () => armSegs(1)); $('eqArmLess').addEventListener('click', () => armSegs(-1));
  qsa('#eqAer [data-rpm]').forEach((b) => b.addEventListener('click', () => { const e = state.cfg && state.cfg.equip && state.cfg.equip.find((q) => q.id === eqSel); if (!e || e.type !== 'aerator') return; e.rpm = Number(b.dataset.rpm); aerRpmUI(e); log('ตั้ง ' + EQ_KINDS.aerator.name + ' (' + e.id + ') เป็น ' + e.rpm + ' รอบ/นาที'); }));   // ไม่เรียก __p3Refresh (สร้างฉากน้ำใหม่ทั้งฉาก ทำให้ภาพสะดุด) — ใบพัดอ่านรอบทุกเฟรม, กระแสน้ำคำนวณใหม่เองจาก fsSig
  window.__onEquipTap = showEqCard;
  { const rb = $('eqRot'); if (rb) rb.addEventListener('click', () => { const e = state.cfg.equip.find((q) => q.id === eqSel); if (!e) return; e.rot = (((typeof e.rot === 'number' ? e.rot : 0) + Math.PI / 2) % (Math.PI * 2)); log('หมุนเสาไฟ ' + e.id + ' → ' + Math.round(e.rot * 180 / Math.PI) + '°'); showEqCard(eqSel); if (window.__p3Refresh) window.__p3Refresh(); }); }   // หมุนเสาไฟทีละ 90° (4 ทิศ)
  let lastPlaceWarn = '';
  window.__onEquipMove = (id, x, z) => { if (typeof id === 'string' && id.indexOf('__slp:') === 0) { const q = state.cfg && state.cfg.equip && state.cfg.equip.find((u) => u.id === id.slice(6)); if (q) { q.sx = x; q.sz = z; } return; } if (id === '__relC' || id === '__relM') { const r = id === '__relC' ? state.cfg.rel.chem : state.cfg.rel.mic; r.x = x; r.z = z; return; } if (id === '__relRC' || id === '__relRM') { const rr = resRel(), r = id === '__relRC' ? rr.chem : rr.mic; r.x = x; r.z = z; return; } const e = state.cfg && state.cfg.equip && state.cfg.equip.find((q) => q.id === id); if (e) { e.x = x; e.z = z; if (e.type !== 'aerator' && window.__p3Link) { e.link = window.__p3Link(e); if (!e.link.ok && !/3 มิติ/.test(e.link.reason || '')) { if (lastPlaceWarn !== e.link.reason) { lastPlaceWarn = e.link.reason; toast('⚠️ ' + e.link.reason); } } else lastPlaceWarn = ''; } if (e.type === 'feeder' && window.__p3FeedLand) e.land = window.__p3FeedLand(e.x, e.z, e.rad || 5); } };
  $('eqFill').addEventListener('click', () => { const e = state.cfg.equip.find((q) => q.id === eqSel); if (e) { noteFeedAdd(e, feederTankMax(e) - (Number(e.tank) || 0)); e.tank = feederTankMax(e); e.tankSet = e.tank; log('เติมอาหารเต็มถัง (' + e.id + ')'); showEqCard(eqSel); } });
  $('eqSrc').addEventListener('change', () => { const e = state.cfg.equip.find((q) => q.id === eqSel); if (e) { e.src = $('eqSrc').value; showEqCard(eqSel); if (window.__p3Refresh) window.__p3Refresh(); } });
  $('eqDst').addEventListener('change', () => { const e = state.cfg.equip.find((q) => q.id === eqSel); if (e) { e.dst = $('eqDst').value; showEqCard(eqSel); if (window.__p3Refresh) window.__p3Refresh(); } });
  // ตั้งค่า/ย้ายอุปกรณ์: ซ่อนปุ่มลอย (กระแสน้ำ/คลัง/สิ่งมีชีวิต) และปิดเมนูข้างที่ล้นจอมือถือ ให้เห็นบ่อเต็มๆ (เจ้าของสั่ง 2026-12-03)
  // ป๊อปอัพ/การ์ดกลางจอขึ้น → ซ่อนเมนูข้าง + ป้ายกำลังเลี้ยง (ไม่ให้ข้อความทับกัน) และเลื่อนป๊อปอัพลงมาอยู่ใต้แถบสถานะ (เล่น/น้ำ/pH) — เจ้าของสั่ง 2026-12-03; เมนูข้างกลับมาเองเมื่อปิดป๊อปอัพ (สถานะ open ไม่ถูกแตะ)
  (() => {
    const ids = ['cycleBox', 'logBox', 'alBox', 'twBox', 'trayBox', 'spBox', 'pcBox', 'wxBox', 'bioBox', 'chemBox', 'probioBox', 'ptankCard', 'tankCard', 'feedBox', 'catalogBox', 'eqCard', 'journalBox', 'chemCfBox', 'confirmBox', 'pumpBox', 'musicBox', 'autoBox', 'gfxBox', 'saltBox', 'picker'].map((id) => $(id)).filter(Boolean);
    const upd = () => {
      const open = ids.some((e) => !e.hidden); document.body.classList.toggle('popup-open', open);
      if (open) { const pb = $('playBanner'), par = ids[0].offsetParent || ids[0].parentElement; if (pb && !pb.hidden && par) { let y = 0, e = pb; while (e && e !== par) { y += e.offsetTop; e = e.offsetParent; } document.documentElement.style.setProperty('--pbh', Math.max(0, Math.round(y + pb.offsetHeight + 6)) + 'px');   /* ใช้ตำแหน่งตามโครงหน้า (offsetTop) ไม่ใช่ getBoundingClientRect — มือถือแนวตั้งหน้าเกมถูกหมุน 90° ด้วย CSS ทำให้ค่าสลับแกน (--pbh ได้ ~500px แทน ~32px ป๊อปอัพถังปูนเลยหดจนเหลือแค่หัว) */ } }
    };
    const mo = new MutationObserver(upd); ids.forEach((e) => mo.observe(e, { attributes: true, attributeFilter: ['hidden'] })); upd();
  })();
  // เมนูข้าง (☰ จัดการ / 📊 ค่า/ต้นทุน) เปิดอยู่ → ซ่อนองค์ประกอบลอยที่ซ้อนทับ (ป้ายกำลังเลี้ยง แถบซูม ปุ่มมือ ปุ่มกระแสน้ำ/คลัง/สิ่งมีชีวิต แถบมุมมอง ไอคอนเตือน) ให้หน้าเล่นสะอาด (เจ้าของสั่ง 2026-12-03)
  qsa('#leftTabs .ltab').forEach((b) => b.addEventListener('click', () => { qsa('#leftTabs .ltab').forEach((x) => x.classList.toggle('on', x === b)); document.querySelector('.left').classList.toggle('water', b.dataset.lt === 'water'); }));   /* เมนูจัดการ 2 แถบ: การเลี้ยง (ค่าเริ่มต้น) / ระบบน้ำ (เจ้าของสั่ง 2026-12-24) */
  (() => { const ps = [document.querySelector('.left'), document.querySelector('.right')].filter(Boolean); if (!ps.length) return;
    const upd = () => { document.body.classList.toggle('side-open', ps.some((p) => p.classList.contains('open'))); };
    const mo = new MutationObserver(upd); ps.forEach((p) => mo.observe(p, { attributes: true, attributeFilter: ['class'] })); upd(); })();
  // แตะ/คลิกที่ฉาก (นอกเมนู) → ปิดเมนูข้างที่เปิดอยู่ เหมือนกดปุ่มปิด (เจ้าของสั่ง 2026-12-03)
  document.addEventListener('pointerdown', (ev) => {
    const open = ['.left', '.right'].some((s) => { const e = document.querySelector(s); return e && e.classList.contains('open'); }); if (!open) return;
    const tg = ev.target; if (!tg || !tg.closest || tg.closest('.left, .right, .edge, .edge-group, .edge-lgroup, .modal, .eqcard, .eqbanner, #playBanner, #toast, #picker')) return;
    closeSidePanels();
  }, true);
  // คีย์บอร์ดมือถือขึ้น: ป๊อปอัพยกขึ้นเหนือคีย์บอร์ด (ใช้ visualViewport) + เลื่อนช่องที่กำลังพิมพ์เข้ากลางป๊อปอัพ เห็นข้อความที่พิมพ์ (เจ้าของสั่ง 2026-12-03)
  (() => {
    const vv = window.visualViewport; if (!vv) return;
    const fit = () => { const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)); document.documentElement.style.setProperty('--kb', kb + 'px'); document.body.classList.toggle('kb-open', kb > 80); };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
    document.addEventListener('focusin', (ev) => { const e = ev.target; if (!e || !/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) || !e.closest('.modal, .eqcard')) return; setTimeout(() => { fit(); if (e.scrollIntoView) e.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 320); });
  })();
  // เมนูสิ่งมีชีวิตในน้ำ (กุ้ง/แพลงก์ตอน/สัตว์หน้าดิน/แบคทีเรีย) เปิด → ซ่อนของลอยด้านหลัง (แถบซูม ปุ่มมือ ปุ่มนาฬิกา ป้ายสถานะ เมนูข้าง) แต่คงปุ่มเมนูไว้ (เจ้าของสั่ง 2026-12-03)
  (() => { const m = $('bioMenu'); if (!m) return; const upd = () => { document.body.classList.toggle('bio-menu-open', !m.hidden); }; new MutationObserver(upd).observe(m, { attributes: true, attributeFilter: ['hidden'] }); upd(); })();
  // หน้าภาพรวมฟาร์ม (ไม่ได้เปิดมุมมอง 3 มิติ): ใช้ class นี้ซ่อนป้ายสถานะที่ทับการ์ดบ่อบนมือถือ (เจ้าของแจ้ง 2026-12-03)
  (() => { const p = $('pond3d'); if (!p) return; const upd = () => { document.body.classList.toggle('in-3d', !p.hidden); }; new MutationObserver(upd).observe(p, { attributes: true, attributeFilter: ['hidden'] }); upd(); })();
  function closeSidePanels() { ['l', 'r'].forEach((s) => { const el = document.querySelector(s === 'l' ? '.left' : '.right'); if (el && el.classList.contains('open')) togglePanel(s); }); }
  (() => { const card = $('eqCard'), bn = $('eqBanner'); if (!card || !bn) return; let was = false;
    const upd = () => { const busy = !card.hidden || !bn.hidden; document.body.classList.toggle('eq-busy', busy); if (busy && !was) closeSidePanels(); was = busy; };
    const mo = new MutationObserver(upd); mo.observe(card, { attributes: true, attributeFilter: ['hidden'] }); mo.observe(bn, { attributes: true, attributeFilter: ['hidden'] }); upd(); })();
  function eqDialUpdate() {
    const e = state.cfg.equip.find((q) => q.id === eqMove); if (!e) return; const az = window.__p3Az ? window.__p3Az() : 0, rot = Number(e.rot || 0), hx = Math.cos(rot), hz = -Math.sin(rot);
    const kx = hx * Math.cos(az) + hz * -Math.sin(az), ky = hx * -Math.sin(az) + hz * -Math.cos(az), ball = $('eqDialBall'); ball.style.left = (50 + kx * 34) + '%'; ball.style.top = (50 - ky * 34) + '%'; { const dg = ((Math.round(-rot * 180 / Math.PI) % 360) + 360) % 360; ball.textContent = dg + '°'; }   /* องศาตามเข็มนาฬิกา: 0° = ชี้ขวาจอ (ทิศ +x ของฉาก) */
  }
  function startMove(id) {
    const e = state.cfg.equip.find((q) => q.id === id); eqMove = id; selPush(); closeSidePanels(); $('eqCard').hidden = true; $('eqBanner').hidden = false; if (window.__p3Move) window.__p3Move(id);
    const dir = e && EQ_KINDS[e.type].dir; $('eqDial').hidden = !dir; $('eqBannerTxt').textContent = dir ? '✋ ลากย้ายในฉาก • แตะลูกบอลหมุนทีละ 15° (กดค้าง = ย้อนกลับ)' : '✋ ลากในฉากเพื่อย้ายอุปกรณ์'; if (dir) eqDialUpdate();
  }
  (() => {
    const dl = $('eqDial'); let down = false, dialT = 0, dialTimer = null;
    // หมุนทิศเครื่องตีน้ำ: ทุกการลากเดิมสั่งสร้างฉากน้ำใหม่ทั้งหมดทุกเฟรม (หนัก ทำให้ลูกบอลสะดุด ทั้งคอม/มือถือ) → ลดเหลือ ~11 ครั้ง/วินาที + สั่งครั้งสุดท้ายตอนปล่อย (2026-12-10)
    const refreshThrottled = (force) => { const now = performance.now(), wait = 90 - (now - dialT); if (force || wait <= 0) { clearTimeout(dialTimer); dialTimer = null; dialT = now; if (window.__p3Refresh) window.__p3Refresh(); } else if (!dialTimer) dialTimer = setTimeout(() => { dialTimer = null; dialT = performance.now(); if (window.__p3Refresh) window.__p3Refresh(); }, wait); };
    // หมุนทิศเครื่องตีน้ำ: แตะลูกบอล/วงหมุน = หมุนตามเข็มนาฬิกาทีละ 15° ; กดค้าง (≥0.5 วิ) = หมุนทวนเข็ม ; บนลูกบอลแสดงองศาปัจจุบัน (เจ้าของสั่ง 2026-12-11 แทนการลากหมุนที่สะดุด)
    const STEP = Math.PI / 12; let tDown = 0, held = false, holdTm = null;
    const stepRot = (dir) => { const e = state.cfg.equip.find((q) => q.id === eqMove); if (!e) return; e.rot = Number(e.rot || 0) + dir * STEP; eqDialUpdate(); refreshThrottled(true); };
    dl.addEventListener('pointerdown', (ev) => { down = true; held = false; clearTimeout(holdTm); holdTm = setTimeout(() => { if (down) { held = true; stepRot(+1); } }, 500); ev.preventDefault(); });   /* rot เพิ่ม = ทวนเข็ม (มองจากด้านบน) */
    dl.addEventListener('pointerup', () => { if (!down) return; down = false; clearTimeout(holdTm); if (!held) stepRot(-1); });
    dl.addEventListener('pointercancel', () => { down = false; clearTimeout(holdTm); });
  })();
  $('eqMove').addEventListener('click', () => { if (eqSel) startMove(eqSel); });
  $('eqSuck').addEventListener('click', () => { if (!eqSel) return; const id = '__slp:' + eqSel; closeSidePanels(); eqMove = id; selPush(); $('eqCard').hidden = true; $('eqBanner').hidden = false; $('eqDial').hidden = true; $('eqBannerTxt').textContent = '📍 ลากวงจุดดูดเลน (รัศมี 50 ซม.) ไปวางตรงที่อยากดูด'; if (window.__openPond3d) window.__openPond3d(); if (window.__p3Move) window.__p3Move(id); });
  $('eqDone').addEventListener('click', () => { $('eqBanner').hidden = true; eqMove = null; selPush(); if (window.__p3Move) window.__p3Move(null); log('ย้ายอุปกรณ์เรียบร้อย'); refreshSim(); });
  $('eqRemove').addEventListener('click', () => {
    const c = state.cfg, i = c.equip.findIndex((q) => q.id === eqSel); if (i < 0) return;
    const nm = EQ_KINDS[c.equip[i].type].name; aerStash(c.equip[i]); c.equip.splice(i, 1); $('eqCard').hidden = true; eqSel = null; selPush(); log('เก็บ ' + nm + ' เข้าคลัง'); toast('เก็บเข้าคลังแล้ว — หยิบมาวางใหม่ได้จาก 🧰 คลัง'); refreshSim();
  });
  function addEquip(type, model) {
    ensureEquip(); const c = state.cfg, k = EQ_KINDS[type];
    if (!state.started) { toast('เริ่มเกมก่อนนะครับ'); return; }
    const toRes = window.__pondMode === 'reservoir' && type === 'aerator';   // โหมดบ่อพัก: วางลงบ่อพัก (เจ้าของสั่ง 2026-12-15)
    if (toRes && !(c.reservoir.level > 0.05)) { toast('บ่อพักยังไม่มีน้ำ — สูบน้ำเข้าบ่อพักก่อน แล้วค่อยวาง' + k.name); return; }
    if (c.equip.filter((q) => q.type === type && (q.pond === 'reservoir') === toRes).length >= k.max) { toast('วาง' + k.name + 'ได้สูงสุด ' + k.max + ' ชิ้น'); return; }
    if (!toRes && k.water && state.water < 0.05) { toast('บ่อเลี้ยงยังไม่มีน้ำ — สูบน้ำเข้าก่อน แล้วค่อยวาง' + k.name + 'ลงบ่อ'); return; }
    if (k.light) { const placed = c.equip.filter((q) => q.type === type).length; c.lampOwned = c.lampOwned || 0; if (placed >= c.lampOwned) { c.lampOwned++; state.cost.matBaht = (state.cost.matBaht || 0) + k.price; state.cost.capexBaht = (state.cost.capexBaht || 0) + k.price; log('🛒 ซื้อ' + k.name + ' ' + k.price.toLocaleString('en') + ' บาท'); toast('ซื้อเสาไฟ ' + k.price.toLocaleString('en') + ' บาท (เก็บเข้าคลัง/ย้ายได้ ไม่ต้องซื้อซ้ำ)'); } }
    if (!toRes && k.water && window.__credit) window.__credit('first_equip', cropKey((c.harvestLog || []).length));   /* เครดิต: ชิ้นแรกของรุ่น (เซิร์ฟเวอร์กันซ้ำด้วยรหัสรุ่น) */
    const id = 'a' + Date.now().toString(36); const nn = c.equip.length; ensureTrayNos(c); const rcs = type === 'pump_rc' && window.__p3ResCanalSpot ? window.__p3ResCanalSpot() : null, rs0 = toRes && window.__p3ResSpot ? window.__p3ResSpot() : null, rn = c.equip.filter((q) => q.pond === 'reservoir').length; c.equip.push({ id, type, pond: toRes ? 'reservoir' : undefined, on: false, src: type === 'pump_rc' ? 'reservoir' : undefined, dst: type === 'pump_rc' ? 'canal' : undefined, x: rcs ? rcs.x : rs0 ? rs0.cx + ((rn % 5) - 2) * 6 : k.ground ? ((nn % 5) - 2) * 7 : ((nn % 5) - 2) * 5, z: rcs ? rcs.z : rs0 ? rs0.cz + (Math.floor(rn / 5) % 3 - 1) * 6 : k.ground ? Math.sqrt(c.rai * 1600 / 1.5) / 2 + 6 : (Math.floor(nn / 5) % 3 - 1) * 5, model: type === 'aerator' ? (model || 'paddle') : type === 'feeder' ? (model || undefined) : undefined, segs: type === 'aerator' && model === 'arm' ? 1 : undefined, tank: k.feeder ? 0 : k.tank, hole: k.feeder ? 15 : undefined, rad: k.feeder ? 5 : undefined, cast: k.feeder ? 6 : undefined, rest: k.feeder ? 180 : undefined }); log('หยิบ ' + k.name + ' มาวาง' + (toRes ? 'ในบ่อพัก' : 'ในฟาร์ม'));
    aerUnstash(c.equip[c.equip.length - 1]);
    if (WK_OK && type === 'aerator' && !toRes) { const ne = c.equip[c.equip.length - 1]; ne.pend = true; ne.on = false; toast('👷 เลือกจุดวาง แล้วกดเสร็จ — คนงานจะขนไปลงให้'); }
    $('catalogBox').hidden = true; if (window.__openPond3d) window.__openPond3d(); setTimeout(() => { refreshSim(); if (c.equip.find((q) => q.id === id && q.pond === 'reservoir') && window.__p3FocusPond) { window.__p3FocusPond('reservoir'); if (window.__p3Cam) { const sp = window.__p3ResSpot && window.__p3ResSpot(); if (sp) window.__p3Cam(sp.cx, sp.cz, Math.max(sp.a, sp.b) * 2.2 + 20); } } startMove(id); }, 400);   /* วางเครื่องในบ่อพักแล้วกล้องต้องอยู่ที่บ่อพัก (เดิมเด้งกลับบ่อเลี้ยง) */
  }

  $('eqClose').addEventListener('click', () => { $('eqCard').hidden = true; eqSel = null; selPush(); });
  // แตะนอกการ์ด = ปิดการ์ด (แตะที่ว่างในฉาก 3 มิติปิดผ่าน pond3d)
  document.addEventListener('pointerdown', (ev) => { const fl = $('floorLeg'); if (fl && !fl.hidden && !ev.target.closest('#p3Flow, #flowMenu, #floorLeg')) fl.hidden = true; }, true);   // แตะหน้าจอ = ซ่อนแถบอธิบายสีพื้นบ่อ (เลือกโหมดภาพรวมพื้นบ่อใหม่จะขึ้นอีกครั้ง)
  document.addEventListener('pointerdown', (ev) => { if (ev.target.closest && ev.target.closest('#selPick')) return; const cd = $('eqCard'); if (!cd.hidden && !cd.contains(ev.target) && ev.target.id !== 'pond3dCanvas') { cd.hidden = true; eqSel = null; selPush(); } const tc = $('tankCard'); if (!tc.hidden && !tc.contains(ev.target)) tc.hidden = true; const pc = $('ptankCard'); if (!pc.hidden && !pc.contains(ev.target)) pc.hidden = true; }, true);
  $('eqToggle').addEventListener('click', () => {
    { const pe = state.cfg.equip.find((q) => q.id === eqSel); if (pe && pe.pend) { toast('👷 รอคนงานขนเครื่องไปลงก่อน'); return; } }
    const e = state.cfg && state.cfg.equip && state.cfg.equip.find((q) => q.id === eqSel); if (!e) return;
    if (EQ_KINDS[e.type] && EQ_KINDS[e.type].light) { e.mode = ({ auto: 'on', on: 'off', off: 'auto' })[e.mode || 'auto']; log('เสาไฟ ' + e.id + ' → ' + ({ auto: 'Auto (เปิดตอนมืด)', on: 'เปิด', off: 'ปิด' })[e.mode]); showEqCard(eqSel); refreshSim(); return; }
    if (!e.on && e.type === 'feeder' && noShrimp()) { toast('ยังไม่มีกุ้งในบ่อ — ให้อาหารไม่ได้ ปล่อยกุ้งก่อน'); return; }
    if (!e.on && e.type !== 'aerator') {
      e.link = window.__p3Link ? window.__p3Link(e) : e.link;
      if (!e.link || !e.link.ok) { toast('เปิดไม่ได้: ' + (e.link ? e.link.reason : 'ยังไม่ได้ต่อท่อ')); showEqCard(eqSel); return; }
    }
    if (!e.on && e.dmg === 100) { toast('เครื่องพังแล้ว — แตะไอคอนประแจเพื่อซ่อมก่อน'); return; }
    e.on = !e.on; log((e.on ? 'เปิด ' : 'ปิด ') + EQ_KINDS[e.type].name + ' (' + e.id + ')'); showEqCard(eqSel); refreshSim();
  });
  // ===== เสาไฟถนน + ไฟโรงคัด (เจ้าของสั่ง 2026-12-18) =====
  const isNight = () => { const h = ((6 * 3600 + (state.simSec || 0)) % 86400) / 3600; return h >= 18 || h < 6; };
  Object.defineProperty(window, '__isNight', { configurable: true, get: () => isNight() });   // ให้ฉาก 3 มิติเปิดไฟหน้ารถ
  const lampLit = (e) => { const m = e.mode || 'auto'; return m === 'on' || (m === 'auto' && isNight()); };
  window.__nightAudio = () => (state.started ? { night: isNight() ? Math.floor(((state.simSec || 0) - 21600) / 86400) : null, rain: rainNow().on, rainK: rainNow().k, toRain: hoursToRain(), sec: state.simSec || 0 } : null);
  window.__bugNight = () => (isNight() ? Math.floor(((state.simSec || 0) - 21600) / 86400) : null);   /* เลขคืน (เปลี่ยนตอนเที่ยง) ให้แมลงสุ่มใหม่ทุกคืน */
  window.__lampOn = (id) => { const c0 = state.cfg, r = c0 && c0.pond2 && c0.pondStore && c0.pondStore.recs[1 - curPond()], e = c0 && c0.equip && (c0.equip.find((q) => q.id === id) || ((r && r.cfg && r.cfg.equip) || []).find((q) => q.id === id)); return !!(e && lampLit(e)); };
  Object.defineProperty(window, '__shedLightOn', { configurable: true, get: () => !!(state.cfg && state.cfg.shedLight) });
  Object.defineProperty(window, '__vehStore', { configurable: true, get: () => (state.cfg ? (state.cfg.veh || (state.cfg.veh = {})) : null) });   // ตำแหน่งรถที่จอด (เก็บในเซฟ)
  Object.defineProperty(window, '__saltRigOn', { configurable: true, get: () => (state.cfg ? Number(state.cfg.salinity) <= 5 : undefined) });   /* รถน้ำเค็ม+พวงแสดงเฉพาะฟาร์มที่เลือกความเค็มไม่เกิน 5 ppt (เจ้าของสั่ง 2026-12-22) */
  window.__vehSaved = () => { try { if (state.started) saveGame(true); } catch (e) { /* ข้าม */ } };
  const shedLightToggle = () => { const c = state.cfg; if (!c) return; c.shedLight = !c.shedLight; toast(c.shedLight ? '💡 เปิดไฟโรงคัด (' + SHED_KW * 1000 + ' W) — ค่าไฟคิดตามเวลาที่เปิด' : '💡 ปิดไฟโรงคัดแล้ว'); log((c.shedLight ? 'เปิด' : 'ปิด') + 'ไฟโรงคัด'); };
  // การ์ดอาคาร (เจ้าของสั่ง 2026-12-18): แตะโรงคัด/โกดัง → ย้าย / หมุน 4 ทิศ (+ โรงคัด: สวิตช์ไฟ) ; ตำแหน่งเก็บใน state.cfg.bld
  Object.defineProperty(window, '__bldStore', { configurable: true, get: () => (state.cfg ? (state.cfg.bld || (state.cfg.bld = {})) : null) });
  function bldCard(key) {
    let o = document.getElementById('bldCard'); if (o) o.remove(); o = document.createElement('div'); o.id = 'bldCard'; o.style.cssText = 'position:absolute;inset:0;z-index:60;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center';
    const box = document.createElement('div'); box.style.cssText = 'background:#101a33;border:1px solid #2b3a63;border-radius:14px;padding:16px;min-width:260px;max-width:88vw;color:#e8eefc';
    const h = document.createElement('div'); h.textContent = key === 'shed' ? '🏭 โรงคัดกุ้ง' : '📦 โกดังอาหาร'; h.style.cssText = 'font-weight:800;margin-bottom:8px'; box.appendChild(h);
    const add = (lb, fn, cls) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls || 'btn'; b.style.cssText = 'display:block;width:100%;margin:6px 0'; b.textContent = lb; b.addEventListener('click', fn); box.appendChild(b); return b; };
    if (key === 'shed') { const lb = () => '💡 ไฟโรงคัด: ' + (state.cfg && state.cfg.shedLight ? 'เปิดอยู่ (กดเพื่อปิด)' : 'ปิดอยู่ (กดเพื่อเปิด)'); const b = add(lb(), () => { shedLightToggle(); b.textContent = lb(); }, 'btn ghost'); }
    else add('🍤 เปิดหน้าต่างอาหารกุ้ง', () => { o.remove(); window.__onWarehouseTap(); }, 'btn ghost');
    add('✋ ย้ายตำแหน่ง', () => { o.remove(); closeSidePanels(); $('eqCard').hidden = true; eqSel = null; eqMove = key === 'shed' ? '__bShed' : '__bWh'; selPush(); $('eqBanner').hidden = false; $('eqDial').hidden = true; $('eqBannerTxt').textContent = '✋ ลากในฉากเพื่อย้าย' + (key === 'shed' ? 'โรงคัด' : 'โกดัง') + ' (วงเขียว = วางได้ • วงแดง = วางตรงนี้ไม่ได้: ทับบ่อ/ถนน/คลอง/พื้นเอียง) แล้วกด ✓ เสร็จ'; if (window.__p3Move) window.__p3Move(eqMove); });
    add('🔄 หมุน 90° (4 ทิศ)', () => { if (!(window.__p3BldRot && window.__p3BldRot(key))) toast('หมุนตรงนี้ไม่ได้ครับ (จะทับบ่อ/ถนน/คลอง/อาคารอื่น) ลองย้ายไปที่โล่งกว่านี้ก่อน'); });
    add('ปิด', () => o.remove(), 'btn ghost'); o.appendChild(box); o.addEventListener('click', (e) => { if (e.target === o) o.remove(); }); ($('stage') || document.body).appendChild(o);
  }
  window.__onShedTap = () => { if (!state.cfg) return; bldCard('shed'); };
  const SHED_KW = 0.2;
  function equipTick(dt) {
    if (!window.__spectate && state.cfg && noShrimp()) (state.cfg.equip || []).forEach((e) => { if (e.type === 'feeder' && e.on) { e.on = false; log('ปิดเครื่องให้อาหาร (' + e.id + ') เพราะไม่มีกุ้งในบ่อ'); } });
    const c = state.cfg; if (!c || !c.equip) return;
    const LV = {
      canal: { inf: true },
      reservoir: { get: () => c.reservoir.level, set: (v) => { c.reservoir.level = v; }, area: aRes(), min: SRC_MIN, max: 3.0 },
      culture: { get: () => state.water, set: (v) => { state.water = v; }, area: c.rai * 1600, min: SRC_MIN, max: Math.max(c.level, 0.5) },
      waste: { get: () => c.wasteLevel, set: (v) => { c.wasteLevel = v; }, area: 3900, min: 0, max: 2.5 }
    };
    if (c.shedLight && dt > 0) state.cost.kwh += SHED_KW * dt / 3600;   // ไฟโรงคัด 200 W
    c.equip.forEach((e) => {
      { const k0 = EQ_KINDS[e.type]; if (k0 && k0.light) { e.lit = lampLit(e); if (e.lit && dt > 0) state.cost.kwh += k0.kw * dt / 3600; return; } }   // เสาไฟ: คิดค่าไฟเฉพาะตอนไฟติดจริง
      const k = EQ_KINDS[e.type]; if (e.pend) { if (!WK_ENABLED) delete e.pend; else { e.on = false; return; } } if (!e.on || !k) return;
      const stop = (why) => { e.on = false; log('หยุด ' + k.name + ' (' + e.id + '): ' + why); toast(k.name + ' หยุด: ' + why); };
      if (!k.pump) {
        if (k.air) { if (!e.link || !e.link.ok) { stop('ท่อลมไม่ถึงบ่อ'); return; } state.cost.kwh += k.kw * dt / 3600; return; }
        if (k.feeder) {
          if (!e.link || !e.link.ok) { stop('เครื่องหว่านต้องวางในน้ำของบ่อเลี้ยง'); return; }
          feederDefaults(e); const sz = feedSz(), flow = feederFlow(e, sz);
          if (flow <= 0) { stop('รูปล่อยอาหารเล็กเกินไปสำหรับเม็ดเบอร์ ' + sz.k + ' (อาหารสะพานติด)'); return; }
          const cyc = e.cast + e.rest, t0 = e.ph || 0, t1 = t0 + dt, cw = (t) => Math.floor(t / cyc) * e.cast + Math.min(t % cyc, e.cast);
          let used = cw(t1) - cw(t0), g = flow * used, out = false; if (g > e.tank * 1000) { g = e.tank * 1000; out = true; }
          e.tank -= g / 1000; c.feedPond = (c.feedPond || 0) + g / 1000 * (e.land == null ? 1 : e.land); elemAddFeed(g / 1000 * (e.land == null ? 1 : e.land)); if (g > 0 && window.__p3FeedDrop) window.__p3FeedDrop(e.id, g * (e.land == null ? 1 : e.land)); state.cost.feedKg = (state.cost.feedKg || 0) + g / 1000; feedCostAdd(g / 1000); state.cost.kwh += k.kw * dt / 3600; e.ph = t1 % cyc;
          if (out || e.tank <= 0.001) { e.emptyAt = hmS(((6 * 3600 + state.simSec) / 3600) % 24); e._aw = false; stop('อาหารหมดถัง — เปิดการ์ดแล้วกด "เติมอาหาร"'); } return;
        }
        { const rvE = e.pond === 'reservoir'; if ((rvE ? c.reservoir.level > 0.05 : state.water > 0.05) && k.kw) { const kwh = (e.type === 'aerator' ? aerPowerKw(e) : k.kw) * dt / 3600; state.cost.kwh += kwh; if (rvE) { const R = state.cost.res || (state.cost.res = { kwh: 0, fuelL: 0, matBaht: 0, micBaht: 0 }); R.kwh += kwh; } } } return;
      }
      if (!e.link || !e.link.ok) { stop('ท่อไม่ครบ/ตำแหน่งไม่ถูก'); return; }
      const s0 = LV[e.src || k.fixedSrc || 'canal'], d0 = e.dst === 'waste' ? { get: () => c.wasteLevel, set: (v) => { c.wasteLevel = Math.min(2.5, v); }, area: 3900, min: 0, max: Infinity } : LV[e.dst];   /* บ่อน้ำทิ้งรับน้ำได้ไม่จำกัด ไม่มีเต็ม (เจ้าของสั่ง 2026-12-15) — ระดับน้ำที่แสดงหยุดที่ 2.5 ม. */ if (!s0 || !d0) { stop('ยังไม่ได้เลือกแหล่งน้ำ'); return; }
      const qs = k.q / 3600; let vol = qs * dt, why = '';
      if (!s0.inf) { const av = Math.max(0, (s0.get() - s0.min) * s0.area); if (vol >= av) { vol = av; why = 'น้ำต้นทางเหลือน้อยจนสูบต่อไม่ได้'; } }
      if (!d0.inf) { const rm = Math.max(0, (d0.max - d0.get()) * d0.area); if (vol >= rm) { vol = rm; why = 'น้ำปลายทางเต็มแล้ว'; } }
      if (!s0.inf) { const lv0 = s0.get(); s0.set(lv0 - vol / s0.area); if ((e.src || k.fixedSrc) === 'culture' && vol > 0 && window.__p3FeedOutflow) { const lost = window.__p3FeedOutflow(vol / Math.max(1, s0.area * Math.max(0.1, lv0))); if (k === EQ_KINDS.subpump && window.__p3DrainSuck) { const frv = vol / Math.max(1, s0.area * Math.max(0.1, lv0)), lost2 = window.__p3DrainSuck(frv); if (lost2 > 20) { c.feedLostKg = (c.feedLostKg || 0) + lost2 / 1000; if (state.simSec - (c._drainLog || -1e9) > 600) { c._drainLog = state.simSec; log('ท่อระบายกลางบ่อดูดเม็ดอาหารที่นอนบนพื้นออก ~' + Math.round(lost2) + ' ก. (รวม ' + c.feedLostKg.toFixed(1) + ' กก.)'); } } }
      if (lost > 0) { c.feedLostKg = (c.feedLostKg || 0) + lost / 1000; if (lost > 50 && state.simSec - (c._lostLog || -1e9) > 600) { c._lostLog = state.simSec; log('เม็ดอาหารลอยหลุดไปกับน้ำที่สูบออก ~' + Math.round(lost) + ' ก. (รวม ' + c.feedLostKg.toFixed(1) + ' กก.)'); } } } }
      // (แก้บั๊ก 2026-12-02: คอมเมนต์ท้ายบรรทัดเดิมกลืนโค้ดเติมน้ำปลายทาง+ผสมน้ำ ทำให้ปั๊มดูดน้ำต้นทางออกแต่ปลายทางไม่ได้น้ำ)
      const srcKey = e.src || k.fixedSrc || 'canal';
      if (srcKey === 'culture' && vol > 0 && window.__p3PlumeOut) window.__p3PlumeOut(vol / Math.max(1, s0.area * (s0.get() + vol / s0.area)));   // น้ำออก → ก้อนสารออกตามสัดส่วน
      if (!d0.inf) d0.set(d0.get() + vol / d0.area);
      if (!d0.inf) { const pp = e.dst === 'culture' && window.__p3PumpPorts ? window.__p3PumpPorts(e) : null; bioFlow(srcKey, e.dst, vol, pp && pp.pd ? pp.pd : null); }   // เติมเข้าบ่อเลี้ยง = ไหลเข้าที่ปลายท่อ
      const sec = vol / qs; if (k.lph) state.cost.fuelL += k.lph * sec / 3600; else if (k.kw) state.cost.kwh += k.kw * sec / 3600;
      if (e.src === 'canal' && !k.sludge) { const C = state.cost.can || (state.cost.can = { kwh: 0, fuelL: 0 }); if (k.lph) C.fuelL += k.lph * sec / 3600; else if (k.kw) C.kwh += k.kw * sec / 3600; }
      else if ((e.dst === 'reservoir' || (e.src === 'reservoir' && e.dst !== 'culture')) && !k.sludge) { const R = state.cost.res || (state.cost.res = { kwh: 0, fuelL: 0, matBaht: 0, micBaht: 0 }); if (k.lph) R.fuelL += k.lph * sec / 3600; else if (k.kw) R.kwh += k.kw * sec / 3600; }   /* ปั๊มที่เกี่ยวกับบ่อพัก คิดเป็นต้นทุนบ่อพัก */
      if (k.sludge) {   // ดูดทั้งน้ำและเลนจริง: เลนลดลงเฉพาะรอบจุดดูด รัศมี 50 ซม. (เลนรอบๆ ค่อยไหลมารวมใหม่ตามกระแสน้ำ) สีน้ำที่ออกตามความเข้มข้นเลน/สีตะกอนที่ดูดขึ้นมา
        const sk = window.__p3SludgeSuck ? window.__p3SludgeSuck(e.sx != null ? e.sx : e.x, e.sz != null ? e.sz : e.z, vol, SLUDGE_R, vol / qs) : null;   // ดูดเฉพาะรอบจุดดูด (รัศมี 50 ซม.) ของเครื่องนี้
        if (sk) { const conc = vol > 0 ? sk.kg / vol : 0, al = 1 - Math.exp(-conc / 6), W0 = [70, 125, 130]; e.disch = { r: W0[0] + (sk.r - W0[0]) * al, g: W0[1] + (sk.g - W0[1]) * al, b: W0[2] + (sk.b - W0[2]) * al, conc: conc }; c.sludgeOutKg = (c.sludgeOutKg || 0) + sk.kg; const mm = window.__p3MudMean ? window.__p3MudMean() : null; if (mm != null) c.sludge = Math.max(0, Math.min(100, mm)); }
        else { const dens = Math.max(0.25, Math.min(3, window.__p3SludgeAt ? (window.__p3SludgeAt(e.x, e.z) || 0.25) : 1)); c.sludge = Math.max(0, c.sludge - 8 * dens * sec / 3600); }
        if (c.sludge <= 0.05 && !why) why = 'ตะกอนก้นบ่อหมดแล้ว';
      }
      if (why) stop(why);
    });
    if (state.water > 0.1) { const mm = window.__p3MudMean ? window.__p3MudMean() : null; if (mm != null) c.sludge = Math.max(0, Math.min(100, mm)); else c.sludge = Math.min(100, (c.sludge == null ? 15 : c.sludge) + 0.4 * dt / 86400); }   // ถ้ามีแผนที่เลนจริงแล้ว ปริมาณเลนรวม = ค่าเฉลี่ยของแผนที่เลน
  }

  let feedSubKey = '';
  function feedMenuSubUpd() {
    const el = $('feedMenuSub'), c = state.cfg; if (!el) return; let t = '';
    if (c && state.started) { const parts = ['เรือ ' + (c.boatSet && c.boatSet.kg != null ? c.boatSet.kg : 0) + ' กก.'], fe = (c.equip || []).filter((e) => e.type === 'feeder' && e.tank != null);
      if (fe.length) { let s = 0; fe.forEach((e) => { s += e.tank; }); parts.push('ถังเครื่อง ' + (s < 10 ? s.toFixed(1) : Math.round(s)) + ' กก.'); } t = parts.join(' • '); }
    if (t !== feedSubKey) { feedSubKey = t; el.textContent = t; }
  }
  // ===== ออโต้ (เจ้าของสั่ง 2026-12-03): ปุ่ม 🍤 = สวิตช์รวม แมนนวล/ออโต้ ของทุกเครื่อง; เวลาเปิด-ปิดตั้งที่การ์ดของอุปกรณ์แต่ละตัว (e.auto) ภายในวันเดียว 00:00–24:00 ไม่ข้ามคืน — ตอนนี้ใช้กับเครื่องหว่านอาหาร เพิ่มชนิดอื่นได้ที่ AUTO_TYPES =====
  const AUTO_TYPES = ['feeder'];
  const feedAuto = () => { const c = state.cfg; if (!c) return null; if (!c.feedAuto) c.feedAuto = { mode: 'manual', start: '06:00', stop: '18:00' }; return c.feedAuto; };
  const hmH = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); return m ? Number(m[1]) + Number(m[2]) / 60 : null; };
  const hmS = (h) => String(Math.floor(h + 1e-9)).padStart(2, '0') + ':' + String(Math.round((h % 1) * 60)).padStart(2, '0');
  function devAuto(e) {   // เวลาของอุปกรณ์ (ค่าเริ่มต้น 06:00–18:00 หรือค่าที่เคยตั้งแบบรวมไว้)
    const fa = feedAuto() || {}; if (!e.auto) e.auto = { start: fa.start || '06:00', stop: fa.stop || '18:00' };
    let s = hmH(e.auto.start), p = hmH(e.auto.stop); if (s == null || p == null || p <= s || s < 0 || p > 24) { e.auto.start = '06:00'; e.auto.stop = '18:00'; }
    return e.auto;
  }
  function autoFeedTick() {
    const c = state.cfg, g = c && c.feedAuto; if (!g || g.mode !== 'auto' || !c.equip) return;
    const hh = ((6 * 3600 + state.simSec) / 3600) % 24;
    c.equip.forEach((e) => {
      if (AUTO_TYPES.indexOf(e.type) < 0) return; const a = devAuto(e), s = hmH(a.start), p = hmH(a.stop), want = hh >= s && hh < p && !noShrimp();   // ภายในวันเดียว ไม่ข้ามเที่ยงคืน
      if (want && !e.on && !(e.tank > 0.001)) e._aw = false;   /* อาหารหมดถังระหว่างรอบ : ยังถือว่าไม่ได้เปิด เติมแล้วต้องเปิดเองต่อ (เจ้าของแจ้ง 2026-12-29) */
      if (e._aw === want) return;
      if (want) {
        if (e.on) { e._aw = true; return; }
        // เปิดไม่สำเร็จ → ไม่ตั้ง _aw ให้ลองใหม่ทุกรอบจนสำเร็จ (บั๊กเดิม: ตั้ง _aw ก่อนเปิด แล้วถ้าฉาก 3 มิติยังไม่ถูกสร้าง/ยังไม่ได้วางในน้ำ จะไม่ลองอีกทั้งช่วงเวลา) — บันทึกเตือนครั้งเดียว
        const lk = window.__p3Link ? window.__p3Link(e) : null, noScene = !!(lk && !lk.ok && /3 มิติ/.test(lk.reason || '')), ok = noScene ? !!(e.link && e.link.ok) : !!(lk && lk.ok);
        const warn = (m) => { if (!e._awWarn) { e._awWarn = 1; log('🤖 ออโต้: ' + EQ_KINDS[e.type].name + ' ' + e.id + ' ยังไม่เริ่ม — ' + m + ' (ลองใหม่อัตโนมัติ)'); } };
        if (!ok) { warn(noScene ? 'รอเปิดมุมมอง 3 มิติ 1 ครั้ง' : 'ยังไม่ได้วางในน้ำของบ่อเลี้ยง'); return; }
        if (e.type === 'feeder' && !(e.tank > 0.001)) { warn('อาหารหมดถัง'); return; }
        if (!noScene) e.link = lk; e.on = true; e._aw = true; e._awWarn = 0; log('🤖 ออโต้ เปิด ' + EQ_KINDS[e.type].name + ' (' + e.id + ') ตามเวลา ' + a.start);
      } else { e._aw = false; e._awWarn = 0; if (e.on) { e.on = false; log('🤖 ออโต้ ปิด ' + EQ_KINDS[e.type].name + ' (' + e.id + ') ตามเวลา ' + a.stop); } }
    });
  }
  /* อาหารหมดถัง (เจ้าของสั่ง 2026-12-29): เด้งขึ้นแบบสติกเกอร์แล้วหายไป ครั้งเดียวต่อการหมด 1 ครั้ง ; เติมแล้วหมดใหม่จึงแจ้งอีก */
  function feedEmptyNotify() {
    const c = state.cfg, g = c && c.feedAuto; if (!c || !c.equip || window.__spectate) return; let n = 0;
    c.equip.forEach((e) => {
      if (e.type !== 'feeder' || !e.emptyAt) return;
      if (e.tank > 0.001) { delete e.emptyAt; delete e.emptyShown; return; }
      if (!g || !g.showEmpty || e.emptyShown === e.emptyAt) return;
      e.emptyShown = e.emptyAt; const delay = n++ * 900;
      setTimeout(() => {
        const d = document.createElement('div'); d.className = 'st-float';
        const ic = document.createElement('span'); ic.className = 'st-ic'; ic.style.fontSize = '26px'; ic.textContent = '🍤';
        const tx = document.createElement('span'); tx.className = 'st-tx'; const b = document.createElement('b'); b.textContent = 'อาหารหมดถัง ' + e.emptyAt + ' น.'; const sm = document.createElement('small'); sm.textContent = EQ_KINDS.feeder.name + ' ' + e.id; tx.append(b, sm);
        if (window.__clickSound) window.__clickSound.bell();
        d.append(ic, tx); $('stage').appendChild(d); setTimeout(() => d.remove(), 5200);
      }, delay);
    });
  }
  /* อาหารเหลือในถังของแต่ละเครื่อง (ในหน้าต่างของไอคอน 🕒) */
  /* ยอดที่กดเติมในวันเกมนี้ (เจ้าของสั่ง 2026-12-30) : ถังลดตลอดเวลาหว่าน จึงดูจากในถังไม่ได้ว่าเติมไปเท่าไร */
  const feedDay = () => Math.floor((6 * 3600 + (state.simSec || 0)) / 86400);
  const feedAdded = (e) => (e.addDay === feedDay() ? Number(e.addKg) || 0 : 0);
  function noteFeedAdd(e, kg) { if (kg > 0.001) { e.addKg = feedAdded(e) + kg; e.addDay = feedDay(); } }
  function renderFeedLeft() {
    const box = $('autoFeedLeft'); if (!box) return;
    const fe = ((state.cfg && state.cfg.equip) || []).filter((e) => e.type === 'feeder'), ids = fe.map((e) => e.id).join() + (window.__spectate ? 's' : '');
    if (box._ids !== ids || box.childElementCount !== fe.length) {   /* สร้างแถวครั้งเดียว แล้วอัปเดตตัวเลขในที่เดิม (วาดใหม่ทุกรอบ ปุ่มจะกดไม่ติด) */
      box._ids = ids; box.textContent = '';
      fe.forEach((dev) => {
        const id = dev.id, mk = (tag, css, text, cls) => { const n = document.createElement(tag); if (css) n.style.cssText = css; if (text) n.textContent = text; if (cls) n.className = cls; if (tag === 'button') n.type = 'button'; return n; };
        const row = mk('div', 'margin:8px 0'), t = mk('div', 'display:flex;justify-content:space-between;gap:8px;font-size:14px;font-weight:700'), a = mk('span', '', '🍤 อาหารเหลือในถัง (' + id + ')'), b = mk('span'); t.append(a, b);
        const bar = mk('div', 'height:10px;border-radius:6px;background:#27345c;overflow:hidden;margin-top:4px'), fill = mk('div', 'height:100%'); bar.appendChild(fill);
        const w = mk('div', 'margin-top:4px;font-size:14px;font-weight:800;color:#ffd24a'); row.append(t, bar, w);
        let add = null, sum = null, chips = [];
        if (!window.__spectate) {   /* ปุ่มเติมอาหาร + ปรับครั้งละ 1/5/10 แบบปูน เริ่มต้น 5 (เจ้าของสั่ง 2026-12-29) */
          const ch = mk('div', 'margin-top:6px', '', 'stp-chips'); ch.appendChild(mk('span', '', 'ครั้งละ', 'muted tiny'));
          chips = [1, 5, 10].map((v) => { const c = mk('button', '', String(v), 'chip-s'); c.dataset.v = v; c.addEventListener('click', () => { (window.__stpUser || (window.__stpUser = {})).efTank = v; qsa('.stp-chips[data-for="efTank"] .chip-s').forEach((x) => x.classList.toggle('on', Number(x.dataset.v) === v)); renderFeedLeft(); }); ch.appendChild(c); return c; });
          sum = mk('b', 'margin-left:auto;color:#5ee88a;font-size:14px;white-space:nowrap'); sum.title = 'เติมไปแล้ววันนี้'; ch.appendChild(sum);
          add = mk('button', '', '', 'btn small');
          add.addEventListener('click', () => { const e = state.cfg.equip.find((q) => q.id === id); if (!e) return; const step = Number((window.__stpUser || {}).efTank) || 5; const was = Math.max(0, Number(e.tank) || 0); e.tank = Math.min(feederTankMax(e), was + step); noteFeedAdd(e, e.tank - was); e.tankSet = e.tank; log('เติมอาหาร ' + step + ' กก. (' + id + ') ในถังมี ' + e.tank.toFixed(1) + ' กก.'); autoFeedTick(); renderFeedLeft(); });
          ch.appendChild(add); row.appendChild(ch);
        }
        row._upd = () => {
          const e = state.cfg.equip.find((q) => q.id === id); if (!e) return; const max = feederTankMax(e), kg = Math.max(0, Number(e.tank) || 0), fr = Math.min(1, kg / max), step = Number((window.__stpUser || {}).efTank) || 5;
          b.textContent = kg.toFixed(1) + ' / ' + max + ' กก.'; fill.style.width = Math.round(fr * 100) + '%'; fill.style.background = fr > 0.4 ? '#22d36b' : fr > 0.15 ? '#fbbf24' : '#ef4444';
          w.hidden = kg > 0.001; w.textContent = e.emptyAt ? '⏱ อาหารหมดถังเวลา ' + e.emptyAt + ' น.' : '⏱ อาหารหมดถังแล้ว';
          if (sum) { const s = feedAdded(e); sum.textContent = s > 0 ? '+' + (Math.round(s * 10) / 10) + ' กก.' : ''; }
          if (add) { add.textContent = '➕ เติมอาหาร ' + step + ' กก.'; add.disabled = kg >= max - 0.001; chips.forEach((c) => c.classList.toggle('on', Number(c.dataset.v) === step)); }
        };
        box.appendChild(row);
      });
    }
    Array.from(box.children).forEach((r) => r._upd && r._upd());
  }
  function autoBtnUpd() { const b = $('p3Auto'), a = state.cfg && state.cfg.feedAuto; if (!b) return; { const F = window.__simFlags || {}, has = !!(state.cfg && (state.cfg.equip || []).some((e) => AUTO_TYPES.indexOf(e.type) >= 0)); b.style.display = (F.showAutoBtn && has) ? '' : 'none'; }   /* ปุ่ม Auto: โชว์เมื่อหลังบ้านเปิด + มีเครื่องหว่านอาหารในบ่อแล้วเท่านั้น (เจ้าของสั่ง 2026-12-13) */ const on = !!(a && a.mode === 'auto'); b.classList.toggle('on', on); b.classList.toggle('run', on && ((state.cfg.equip || []).some((e) => AUTO_TYPES.indexOf(e.type) >= 0 && e.on))); const tg = $('p3AutoTag'); if (tg && tg.textContent !== (on ? 'A' : 'M')) tg.textContent = on ? 'A' : 'M'; const nw = performance.now(); if (!autoBtnUpd._t || nw - autoBtnUpd._t > 1500) { autoBtnUpd._t = nw; feedEmptyNotify(); if (!$('autoBox').hidden) renderFeedLeft(); } }   /* ตรวจทุก ~1.5 วินาที ไม่ทุกเฟรม กันสะดุด */
  function renderAutoBox() {
    const a = feedAuto(); if (!a) return; const m = $('autoMode'); m.textContent = '';
    [['manual', '✋ แมนนวล — สั่งเปิด/ปิดเครื่องเอง'], ['auto', '🤖 ออโต้ — เปิด/ปิดตามเวลาของแต่ละเครื่อง']].forEach(([k, lb]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'fchip' + (a.mode === k ? ' on' : ''); b.textContent = (a.mode === k ? '✓ ' : '') + lb;
      b.addEventListener('click', () => { a.mode = k; if (k === 'auto') (state.cfg.equip || []).forEach((e) => { delete e._aw; }); autoBtnUpd(); if (k === 'auto') autoFeedTick(); renderAutoBox(); }); m.appendChild(b); });
    { const row = document.createElement('label'); row.className = 'tiny'; row.style.cssText = 'display:flex;gap:6px;align-items:center;margin:8px 0 2px;cursor:pointer'; const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!a.showEmpty; cb.addEventListener('change', () => { a.showEmpty = cb.checked; if (cb.checked) (state.cfg.equip || []).forEach((e) => { delete e.emptyShown; }); autoBtnUpd._t = 0; autoBtnUpd(); }); row.appendChild(cb); row.appendChild(document.createTextNode('แจ้งเมื่ออาหารหมดถัง (เด้งขึ้นแล้วหายไป)')); m.parentNode.insertBefore(row, $('autoList')); const old = m.parentNode.querySelectorAll('label.al-empty'); old.forEach((x) => x.remove()); row.classList.add('al-empty'); }
    const list = $('autoList'); list.textContent = ''; const fe = ((state.cfg && state.cfg.equip) || []).filter((e) => AUTO_TYPES.indexOf(e.type) >= 0);
    fe.forEach((e) => { const d = document.createElement('div'); d.className = 'al-dev'; const x = devAuto(e); d.textContent = '• ' + EQ_KINDS[e.type].name + ' ' + e.id + ' — เปิด ' + x.start + ' ปิด ' + x.stop + ' น. • ' + (e.on ? '🟢 เปิดอยู่' : '⚪ ปิดอยู่'); list.appendChild(d); });
    renderFeedLeft();
    if (!fe.length) { const n = document.createElement('div'); n.className = 'muted'; n.style.marginTop = '6px'; n.textContent = 'ยังไม่มีอุปกรณ์ที่ตั้งออโต้ได้ในบ่อ — หยิบเครื่องหว่านอาหารจากคลังอุปกรณ์มาวางก่อน'; list.appendChild(n); }
  }
  // ช่องเวลาในการ์ดอุปกรณ์ (ชั่วโมง : นาที) — ปิดเลือกได้ถึง 24:00 ภายในวัน
  function eqAutoUI(e) {
    const a = devAuto(e), fill = (el, vals, cur) => { if (!el.options.length) vals.forEach((v) => { const o = document.createElement('option'); o.value = v; o.textContent = v; el.appendChild(o); }); el.value = cur; };
    const hrs = (n) => Array.from({ length: n }, (_, i) => String(i).padStart(2, '0')), mins = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));
    const [sh, sm] = a.start.split(':'), [eh, em] = a.stop.split(':'); fill($('eaSH'), hrs(24), sh); fill($('eaSM'), mins, sm); fill($('eaEH'), hrs(25), eh); fill($('eaEM'), mins, em);
    const g = feedAuto(); $('eaInfo').textContent = 'โหมดรวมตอนนี้: ' + (g && g.mode === 'auto' ? '🤖 ออโต้ (ทำงานตามเวลานี้)' : '✋ แมนนวล (เวลานี้ยังไม่ทำงาน)') + ' — เปลี่ยนโหมดที่ปุ่ม 🍤 ข้างแถบซูม • ภายในวันเดียว 00:00–24:00';
  }
  ['eaSH', 'eaSM', 'eaEH', 'eaEM'].forEach((id) => $(id).addEventListener('change', () => {
    const e = state.cfg && state.cfg.equip && state.cfg.equip.find((q) => q.id === eqSel); if (!e) return; const a = devAuto(e);
    let s = Number($('eaSH').value) + Number($('eaSM').value) / 60, p = Number($('eaEH').value) + Number($('eaEM').value) / 60; if (p > 24) p = 24;
    if (p <= s) { if (id === 'eaSH' || id === 'eaSM') p = Math.min(24, s + 5 / 60); else s = Math.max(0, p - 5 / 60); if (p <= s) { s = 0; p = 24; } }   // ปิดต้องหลังเปิดเสมอ
    a.start = hmS(s); a.stop = hmS(p); delete e._aw; autoFeedTick(); eqAutoUI(e); }));
  // ---------- วัฏจักรคาร์บอน / ไนโตรเจน (แสดงผลอย่างเดียว) — ถังและลูกศรมาจากสถานะ/การไหลจริงของ Bio.step บ่อเลี้ยง ----------
  let cycTab = 'C';
  function renderTanLedger(body, c) {   // บอร์ด 'บัญชีแอมโมเนีย' สำหรับแอดมิน/ผู้สร้างโมเดล
    const l = tanLed(c), z = Math.max(0.1, state.water || 1), VL = (c.rai || 1) * 1600 * z * 1000, pool = c.bio.tan * VL / 1e6;
    const src = [['t_shr', '🦐 กุ้งขับถ่าย (กินอาหารสด+ธรรมชาติ × โปรตีน × N × 45%)'], ['t_dc', '🍤 อาหารเหลือ/ขี้กุ้ง/ซากบนพื้น เน่า (decomp ฉาก 3 มิติ 6% N)'], ['t_bot', '🟤 แบคทีเรียก้นบ่อ ย่อยเลน'], ['t_ben', '🐛 สัตว์หน้าดิน'], ['t_floc', '🧫 แบคทีเรียฟล็อกในน้ำ ย่อยซาก (สุทธิ)'], ['t_zoo', '🦠 แพลงก์ตอนสัตว์ (ขับถ่าย)'], ['t_phy', '🌿 แพลงก์ตอนพืช (หายใจ+ตายเน่า − ดูดไปโต) สุทธิ'], ['t_add', '🧪 ยูเรีย/น้ำตาล/ปุ๋ยที่ใส่'], ['in_reservoir', '💧 มากับน้ำสูบจากบ่อพัก'], ['in_canal', '💧 มากับน้ำสูบจากคลอง'], ['t_nit', '⚗️ ไนตริฟิเคชัน (แอมโมเนีย→ไนไตรท์) [ลบ = หายไป]'], ['t_den', '⚗️ ดีไนตริฟิเคชัน [สุทธิ]'], ['vol', '☁️ ระเหยเป็น NH₃ [ลบ = หายไป]']];
    const sg = (k, v) => (k === 'vol' ? -v : v), fm = (v) => (Math.abs(v) < 0.005 ? '0' : v.toFixed(Math.abs(v) < 1 ? 3 : 2)); let html = '<div class="muted tiny" style="margin-bottom:6px">เพื่อผู้สร้างโมเดล: กก.N ที่แต่ละแหล่งเพิ่ม/ลด TAN ในบ่อเลี้ยง (วันนี้ = ตั้งแต่ 00:00 เวลาเกม) • 1 มก./ล. ≈ ' + (VL / 1e6).toFixed(2) + ' กก.N ในบ่อตอนนี้</div><table class="tl" style="width:100%;border-collapse:collapse;font-size:.78em"><tr style="color:var(--muted)"><th align=left>แหล่ง</th><th>วันนี้</th><th>เมื่อวาน</th><th>รวม</th></tr>'; let sT = 0, sY = 0, sA = 0;
    src.forEach(([k, nm]) => { const t = sg(k, l.today[k] || 0), y = sg(k, l.yest[k] || 0), a = sg(k, l.tot[k] || 0); sT += t; sY += y; sA += a; html += '<tr style="border-top:1px solid #2b3a63"><td>' + nm + '</td><td align=right style="color:' + (t >= 0 ? '#ff9a9a' : '#7fe3a0') + '">' + fm(t) + '</td><td align=right>' + fm(y) + '</td><td align=right>' + fm(a) + '</td></tr>'; });
    html += '<tr style="border-top:2px solid #5a6a99;font-weight:800"><td>รวมสุทธิ (กก.N)</td><td align=right>' + fm(sT) + '</td><td align=right>' + fm(sY) + '</td><td align=right>' + fm(sA) + '</td></tr></table><div class="tiny" style="margin-top:6px">TAN ในน้ำตอนนี้ <b>' + c.bio.tan.toFixed(2) + ' มก./ล.</b> = <b>' + pool.toFixed(2) + ' กก.N</b> • สีแดง = เพิ่ม TAN, เขียว = ลด TAN • ตัวเลขนับตั้งแต่เปิดบัญชี (เกมเก่าเริ่มนับตอนอัปเดต); ส่วนต่างระหว่างรวมสุทธิกับ TAN ปัจจุบันมาจากเปลี่ยนน้ำ/เจือจาง/ก่อนเริ่มนับ</div>'; body.innerHTML = html;
  }
  function renderCycle() {
    const c = state.cfg, body = $('cycBody'); if (!c || !c.bio || !c.wq || !window.Bio) { body.textContent = 'ยังไม่มีบ่อเลี้ยง'; return; }
    if (cycTab === 'T') { renderTanLedger(body, c); $('cycNote').textContent = ''; return; }
    const b = c.bio, z = Math.max(0.1, state.water || 1), area = (c.rai || 1) * 1600, VL = area * z * 1000, f = c.cnFlow || {}, sh = c.shr || {};
    let Pt = 0; for (const k in b.phy) Pt += b.phy[k]; let Zt = 0; for (const k in b.zoo) Zt += b.zoo[k];
    let shKg = 0; try { if (window.__shrimpPop && window.Shrimp) shKg = Shrimp.summary(window.__shrimpPop).biomassKg || 0; } catch (e) { shKg = 0; }
    const shL = shKg * 1e6 / VL;   // มก. (น้ำหนักสด) ต่อ ล.
    const kg = (v) => v * VL / 1e6, fmt = (v) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(2) : v.toFixed(3));
    const isC = cycTab === 'C', S = 0.12, shC = shL * 0.11, shN = shL * 0.025;   // กุ้งสด: C ≈ 11% • N ≈ 2.5% ของน้ำหนักสด (ค่าประมาณทั่วไป)
    const shO2 = (sh.o2 || 0) * 3600 / VL, shTan = (sh.tan || 0) * 3600 / VL, shDet = (sh.det || 0) * 1000 * 0.4 * 3600 / VL;
    const nodes = isC ? [
      { id: 'dic', t: 'CO₂/ไบคาร์บอเนต', x: 180, y: 40, v: c.wq.ct * 12000, col: '#5fb0ff' },
      { id: 'air', t: 'อากาศ (CO₂)', x: 310, y: 40, v: null, col: '#7a8aa8' },
      { id: 'phy', t: 'แพลงก์ตอนพืช', x: 60, y: 120, v: Pt, col: '#4cc36a' },
      { id: 'zoo', t: 'แพลงก์ตอนสัตว์', x: 60, y: 215, v: Zt, col: '#e0b24a' },
      { id: 'shr', t: 'กุ้ง', x: 300, y: 120, v: shC, col: '#ff9966' },
      { id: 'bac', t: 'แบคทีเรีย/ฟล็อก', x: 300, y: 215, v: b.bw, col: '#c58cff' },
      { id: 'det', t: 'ซากอินทรีย์ในน้ำ', x: 180, y: 170, v: b.det, col: '#b08a5a' },
      { id: 'bot', t: 'ตะกอนก้นบ่อ', x: 180, y: 275, v: (b.bot.org + b.bot.bb) / z, col: '#8a6a45' }
    ] : [
      { id: 'air', t: 'อากาศ (N₂/NH₃)', x: 180, y: 28, v: null, col: '#7a8aa8' },
      { id: 'tan', t: 'แอมโมเนีย (TAN)', x: 60, y: 110, v: b.tan, col: '#ff6b6b' },
      { id: 'no2', t: 'ไนไตรท์', x: 60, y: 195, v: b.no2, col: '#ffb347' },
      { id: 'no3', t: 'ไนเตรต', x: 60, y: 275, v: b.no3, col: '#5fd6c0' },
      { id: 'phy', t: 'แพลงก์ตอน (พืช+สัตว์)', x: 300, y: 110, v: (Pt + Zt) / 5.7, col: '#4cc36a' },
      { id: 'shr', t: 'กุ้ง', x: 300, y: 195, v: shN, col: '#ff9966' },
      { id: 'det', t: 'ซาก+แบคทีเรีย+ตะกอน', x: 300, y: 275, v: b.det / 8 + b.bw / 5 + (b.bot.org / 8 + b.bot.bb / 5) / z, col: '#b08a5a' }
    ];
    const O = 2.67, r = (k) => (f[k] || 0);
    // รายการการไหล: [จาก, ถึง, มก./ล./ชม., ป้าย]
    const L = isC ? [
      ['dic', 'phy', r('photo'), 'สังเคราะห์แสง'], ['air', 'dic', Math.max(0, r('air')), 'ดูดจากอากาศ'], ['dic', 'air', Math.max(0, -r('air')), 'คายสู่อากาศ'], ['phy', 'dic', r('phyResp'), 'หายใจ'], ['phy', 'det', r('phyDet'), 'ตาย'], ['phy', 'bot', r('phySink'), 'จม'], ['phy', 'zoo', r('graze'), 'ถูกกิน'],
      ['zoo', 'det', r('zooDet'), 'ขี้/ตาย'], ['zoo', 'dic', r('zooResp'), 'หายใจ'], ['det', 'bac', r('bacEat'), 'ถูกย่อย'], ['bac', 'dic', r('bacResp'), 'หายใจ'],
      ['det', 'bot', r('settle'), 'ตกตะกอน'], ['bot', 'dic', r('botResp') + r('benResp'), 'ย่อยก้นบ่อ'], ['shr', 'dic', shO2 / O, 'หายใจ'], ['shr', 'det', shDet, 'ขี้กุ้ง']
    ] : [
      ['air', 'phy', r('nFix'), 'ตรึง N₂'], ['tan', 'phy', r('upTan'), 'ดูดแอมโมเนีย'], ['no3', 'phy', r('upNo3'), 'ดูดไนเตรต'], ['tan', 'no2', r('nit1'), 'ไนตริฟาย 1'], ['no2', 'no3', r('nit2'), 'ไนตริฟาย 2'],
      ['tan', 'air', r('vol'), 'ระเหย NH₃'], ['no3', 'air', r('denit'), 'ดีไนตริฟาย (N₂)'], ['det', 'tan', r('minTan') - shTan, 'ย่อยสลาย'], ['shr', 'tan', shTan, 'กุ้งขับ'], ['shr', 'det', shDet / 8, 'ขี้กุ้ง']
    ];
    const P = {}; nodes.forEach((n) => { P[n.id] = n; });
    let svg = '<svg viewBox="0 0 360 320" xmlns="http://www.w3.org/2000/svg"><defs><marker id="cyA" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 z" fill="#8fa6d8"/></marker></defs>';
    const mx = Math.max(1e-9, ...L.map((q) => q[2]));
    const off = {};
    L.forEach((q) => {
      const A = P[q[0]], B = P[q[1]]; if (!A || !B) return; const key = [q[0], q[1]].sort().join(), k = off[key] = (off[key] || 0) + 1, dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, sh2 = (k === 1 ? 0 : 7) + (A.id > B.id ? 4 : -4);
      const x1 = A.x + dx / len * 24 + nx * sh2, y1 = A.y + dy / len * 20 + ny * sh2, x2 = B.x - dx / len * 28 + nx * sh2, y2 = B.y - dy / len * 22 + ny * sh2, w = 0.8 + 3.2 * Math.sqrt(Math.max(0, q[2]) / mx), on = q[2] > 1e-9;
      svg += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="' + (on ? '#8fa6d8' : '#3b4766') + '" stroke-width="' + w.toFixed(1) + '" marker-end="url(#cyA)" opacity="' + (on ? 0.9 : 0.4) + '"/>';
      svg += '<text x="' + ((x1 + x2) / 2).toFixed(1) + '" y="' + ((y1 + y2) / 2 - 2).toFixed(1) + '" font-size="7.5" text-anchor="middle" paint-order="stroke" stroke="#0d1326" stroke-width="2.5">' + q[3] + '</text>';
    });
    nodes.forEach((n) => {
      svg += '<rect x="' + (n.x - 50) + '" y="' + (n.y - 19) + '" width="100" height="38" rx="9" fill="#141c36" stroke="' + n.col + '" stroke-width="2"/><text x="' + n.x + '" y="' + (n.y - 5) + '" font-size="9" text-anchor="middle" font-weight="700">' + n.t + '</text>';
      svg += '<text x="' + n.x + '" y="' + (n.y + 10) + '" font-size="9.5" text-anchor="middle" fill="' + n.col + '" style="fill:' + n.col + '">' + (n.v == null ? '' : fmt(n.v) + ' มก.' + (isC ? 'C' : 'N') + '/ล. • ' + fmt(kg(n.v)) + ' กก.') + '</text>';
    });
    body.innerHTML = svg + '</svg><div class="cyc-flows">' + L.filter((q) => q[2] > 1e-9).sort((a, c2) => c2[2] - a[2]).map((q) => (P[q[0]] ? P[q[0]].t : q[0]) + ' → ' + (P[q[1]] ? P[q[1]].t : q[1]) + ' (' + q[3] + '): <b>' + fmt(kg(q[2]) * 24) + ' กก./วัน</b>').join('<br>') + '</div>';
    const d = c.cnFlow && c.cnFlow.o2Def; $('cycNote').textContent = (isC ? 'คาร์บอนทั้งหมดในน้ำ+ก้นบ่อ ไม่หายไปไหน — แค่ย้ายถังและกลับเป็น CO₂ ตอนหายใจ' : 'ไนโตรเจนวนจากแอมโมเนีย → ไนไตรท์ → ไนเตรต → แพลงก์ตอน/กุ้ง → ซาก → แอมโมเนียอีกครั้ง') + ' • กุ้งคิดเป็นน้ำหนักสด (C≈11%, N≈2.5% ค่าประมาณ)' + (d && (d[1] > 0.05 || d[2] > 0.05 || d[3] > 0.05) ? ' • ⚠️ ออกซิเจนไม่พอ: ตัวเล็กตายก่อน (แบคทีเรีย ' + Math.round(d[3] * 100) + '%, แพลงก์ตอนพืช ' + Math.round(d[2] * 100) + '%)' : '');
  }
  $('p3Cyc').addEventListener('click', () => { if (!state.cfg) return; renderCycle(); $('cycleBox').hidden = false; });
  $('cycClose').addEventListener('click', () => { $('cycleBox').hidden = true; });
  $('cycleBox').addEventListener('click', (e) => { if (e.target === $('cycleBox')) $('cycleBox').hidden = true; });
  $('cycTabs').addEventListener('click', (e) => { const t = e.target.closest('[data-cy]'); if (!t) return; cycTab = t.dataset.cy; $('cycTabs').querySelectorAll('[data-cy]').forEach((x) => x.classList.toggle('on', x === t)); renderCycle(); });
  setInterval(() => { if (!$('cycleBox').hidden) renderCycle(); }, 2000);
  $('p3Auto').addEventListener('click', () => { if (!state.cfg) return; renderAutoBox(); $('autoBox').hidden = false; });
  $('autoClose').addEventListener('click', () => { $('autoBox').hidden = true; });
  $('autoBox').addEventListener('click', (e) => { if (e.target === $('autoBox')) $('autoBox').hidden = true; });
  /* แท็บกุ้ง : ผลการเลี้ยงของบ่อที่กำลังดู */
  function kvPerfUpd() {
    const c = state.cfg; if (!c || !$('kvAbw')) return; const key = [c.pondStore ? c.pondStore.active : 0, !!state.stocked, !!state.pop, c.rai, c.stock, c.level].join('|'), nw = performance.now();
    if (key === kvPerfUpd._k && nw - kvPerfUpd._t < 3000) return; kvPerfUpd._k = key; kvPerfUpd._t = nw;
    const pop = state.pop, p = state.stocked && pop ? perfNow() : null, set = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
    const n = p ? p.stocked : c.stock, lab = $('kvStock').parentNode.firstElementChild.firstChild, lt = p ? 'จำนวนที่ปล่อย' : 'จำนวนที่จะปล่อย'; if (lab && lab.nodeValue !== lt) lab.nodeValue = lt;
    set('kvStock', fmt(n) + ' ตัว'); set('kvDensity', (n / (c.rai * 1600 * c.level)).toFixed(1) + ' ตัว/ลบ.ม.');
    const g = p && p.mean > 0 ? p.mean : 0; let sm = null; if (p) { try { sm = Shrimp.summary(pop); } catch (e) { sm = null; } }
    set('kvAbw', (g ? g.toFixed(g < 1 ? 3 : 2) : '–') + ' ก.'); set('kvCnt', g ? fmt(Math.round(1000 / g)) : '–');
    set('kvAdg', p && p.adg != null ? p.adg.toFixed(3) : '–'); set('kvFcr', p && p.fcr != null && p.feed > 0 ? p.fcr.toFixed(2) : '–');
    set('kvSurv', (p ? Math.min(100, p.surv).toFixed(1) : '–') + ' %');
    set('kvHealth', sm && sm.hp != null ? 'พลังชีวิต ' + Math.round(sm.hp * 100) + '% • หิว ' + Math.round((sm.hungry || 0) * 100) + '%' : '–');
  }
  function refreshSim() {
    if (state.cfg && !refreshSim._pm) { refreshSim._pm = 1; const pm = state.cfg.pondMode; if (pm && pm !== 'culture' && PONDS[pm]) { window.__pondMode = pm; document.body.dataset.pmode = pm; if (window.__pmLabel) window.__pmLabel(); try { selectPond(pm); renderCatalog(); } catch (e) { /* ข้าม */ } } }   /* โหมดจัดการบ่อติดไปกับเซฟ — รีโหลด/ดีพลอยแล้วไม่เด้งกลับบ่อเลี้ยง (เจ้าของแจ้ง: ต้นทุนบ่อพักหาย) */
    { const b1 = document.querySelector('.sp[data-sp="1"]'); if (b1) b1.classList.toggle('setup-blink', !window.__spectate && truckBusy()); }   // รถขนส่งลูกกุ้งอยู่ในฟาร์ม (ยังไม่จ่ายค่ารถ) → ปุ่ม ▶ ×1 กระพริบให้รู้ว่าเล่นได้แค่ ×1
    autoBtnUpd();
    feedMenuSubUpd();
    if (!state.cfg) return;
    ensureEquip();
    const c = clockText(); $('chipTime').textContent = c.hhmm; { const pop = state.pop; if (pop) { const age = Math.max(0, Math.floor((state.simSec - (pop.t0 || 0)) / 86400)), prep = Math.floor((6 * 3600 + (pop.t0 || 0)) / 86400); $('chipDay').textContent = 'อายุกุ้ง ' + age + ' วัน';   /* ปล่อยกุ้งแล้ว: ซ่อนวันเตรียมน้ำ (ดูได้ในสมุดบันทึก) */ } else if (state.stocked) $('chipDay').textContent = 'เลี้ยงกุ้ง'; else $('chipDay').textContent = 'ก่อนปล่อยกุ้ง (เตรียมน้ำ ' + c.day + ' วัน)'; }   // หลังปล่อยกุ้ง: บอกอายุกุ้งเป็นหลัก วันเตรียมน้ำไว้ในวงเล็บด้านหลัง
    updateBars(); updateParams(); kvPerfUpd();
    const rl = state.cfg.reservoir.level;
    $('nodeCulSub').textContent = state.cfg.rai + ' ไร่ • ' + (state.water > 0.01 ? 'น้ำ ' + state.water.toFixed(3) + ' ม.' : 'บ่อแห้ง'); $('nodeResSub').textContent = '7 ไร่ • น้ำ ' + rl.toFixed(2) + ' ม.';
    { const lb = $('p3Lv'); if (lb) lb.style.visibility = hvActive() && !state.cfg.harvest.part ? 'hidden' : ''; }   // โหมดรอจับ: ซ่อนหลอดระดับน้ำมุมซ้าย (เจ้าของสั่ง — ดูระดับน้ำจากแถบกลางบนแทน)
    { const lv0 = state.water || 0, pc = Math.min(100, lv0 / 3 * 100) + '%', tk = (Math.min(3, state.cfg.level || 0) / 3 * 100) + '%', tx = 'ระดับน้ำ ' + lv0.toFixed(3) + ' / 3.0 ม.'; if ($('p3LvFill')) { $('p3LvFill').style.width = pc; $('p3LvTick').style.left = tk; $('p3LvTxt').textContent = tx; } const b3 = state.cfg.brine, t3 = $('p3Truck'); if (t3) { const on3 = !!(b3 && b3.st === 'away'); t3.hidden = !on3; if (on3) { const rem3 = b3.t0 + b3.dur - state.simSec; t3.textContent = '🚛 ถึงฟาร์ม ' + brClock(b3.t0 + b3.dur) + ' (อีก ' + brFmtT(Math.max(0, rem3)) + ')'; t3.classList.toggle('near', rem3 <= 3600); } }
      const s3 = $('p3Salt'); if (s3) { const ld = b3 && b3.load, on4 = !!(ld && b3.st === 'back' && ld.vol > 0.01); s3.hidden = !on4; if (on4) { const pc = Math.max(0, Math.min(100, Math.round(ld.vol / (b3.vol || ld.vol || 1) * 100))); s3.style.setProperty('--pc', pc + '%'); s3.textContent = (b3.rel ? (state.speed > 0 ? '💧 กำลังปล่อย' : '⏸ หยุดเวลาอยู่ — น้ำจะไหลเมื่อเวลาเดิน •') : '💧 น้ำเค็มในถัง') + ' เหลือ ' + (Math.round(ld.vol * 10) / 10) + ' / ' + (Math.round((b3.vol || 0) * 10) / 10) + ' ลบ.ม. (' + pc + '%)'; if (b3.rel && !$('saltBox').hidden && Date.now() - (window.__saltLiveT || 0) > 1000) { window.__saltLiveT = Date.now(); saltRender(); } } } }   // แถบระดับน้ำชุดใหม่ใต้ปุ่มมองรอบบ่อ
    qsa('.pl-bar').forEach((b) => { const v = b.dataset.lv === 'culture' ? state.water || 0 : Number(state.cfg.reservoir.level) || 0; b.firstElementChild.style.width = Math.max(0, Math.min(100, v / 3 * 100)) + '%'; b.lastElementChild.textContent = 'ระดับน้ำ ' + v.toFixed(2) + ' / 3.0 ม.'; });
    { const lv = state.water || 0; $('stageFill').style.width = Math.min(100, lv / 3 * 100) + '%'; $('stageTick').style.left = (Math.min(3, state.cfg.level || 0) / 3 * 100) + '%'; $('stageBarTxt').textContent = 'ระดับน้ำ ' + lv.toFixed(3) + ' / 3.0 ม.'; const bb = state.cfg.brine, stT = $('stageTruck'); if (stT) { const on = !!(bb && bb.st === 'away'); stT.hidden = !on; if (on) { const rem = bb.t0 + bb.dur - state.simSec; stT.textContent = '🚛 รถน้ำเค็มถึงฟาร์ม ' + brClock(bb.t0 + bb.dur) + ' (อีก ' + brFmtT(Math.max(0, rem)) + ')'; stT.classList.toggle('near', rem <= 3600); } } }
    $('kvResv').textContent = '7 ไร่ • น้ำ ' + rl.toFixed(2) + ' ม. (สูงสุด 3 ม.)';
    if (!window.__catchUp) syncShift();
    if (window.__pond3dCfg) Object.assign(window.__pond3dCfg, { rain: rainNow().k, rainMmh: rainNow().mmh, rainAcc: (state.cfg && state.cfg.rainOn && state.cfg.rainAcc) || 0, pitCorner: 'tr', oldFeed: !!(state.pop && state.pop.isPop), foam: (state.cfg && state.cfg.bio && state.cfg.bio.foam && !(window.__simFlags && window.__simFlags.phyAge === false)) ? state.cfg.bio.foam : null, scum: (window.__simFlags && window.__simFlags.plankScum && state.cfg && state.cfg.scum) || 0, trucks: (state.cfg && state.cfg.trucks) || [], windU: (state.cfg.wind && state.cfg.wind.u) || 0, windV: (state.cfg.wind && state.cfg.wind.v) || 0, floatFeed: feedIsFloat(), feedVt: (() => { const f = state.cfg.feed, o = f && FEED_SINK[f.size]; return o && !o.float && o.vt > 0 ? o.vt / 100 : 0; })(), boat: state.cfg.boat || null, sludge: state.cfg.sludge, water: state.water, pumping: !!state.pumps.culture, pond2: state.cfg.pond2 || null, pondSw: curPond() === 1, p2Eq: state.cfg.pond2 && state.cfg.pondStore ? (((state.cfg.pondStore.recs[1 - curPond()] || {}).cfg || {}).equip || null) : null, p2Water: state.cfg.pond2 ? state.cfg.pond2.water || 0 : 0, p2Rgb: (() => { const r = state.cfg.pond2 && state.cfg.pondStore && state.cfg.pondStore.recs[1 - curPond()], b = r && r.cfg && r.cfg.bio; return b && window.Bio && Bio.waterColor ? Bio.waterColor(null, b).rgb : null; })(), shrimp: state.stocked ? state.cfg.stock : 0, species: state.cfg.species, tankView: tankView(), ptankView: ptankView(), rel: state.cfg.rel, wqBase: state.cfg.wq, bacBase: (state.cfg.wq && state.cfg.wq.mic && state.cfg.wq.mic.bacillus) || 0, bactF: 1 + (((state.cfg.wq && state.cfg.wq.mic && state.cfg.wq.mic.bacillus) || 0) / 1000), feedPPG: feedSz().ppg, feedD: feedSz().d, feedPellet: feedSz().pellet, sal: state.cfg.salinity, simSec: state.simSec, speed: state.speed, alertLv: riskRes ? riskRes.lv : 0, moltSoft: (() => { const now = Date.now(); if (!window.__moltMs || now - window.__moltMs.t > 4000) { let v = 0; try { if (state.pop && window.Shrimp) v = Shrimp.summary(state.pop).soft || 0; } catch (e) { /* ข้าม */ } window.__moltMs = { t: now, v }; } return window.__moltMs.v; })(), birdOK: birdPolicy(), birdHurt: hurtNow(), birdFlock: (state.cfg.bird && state.cfg.bird.flock != null) ? state.cfg.bird.flock : 20, birdP: window.__birdCatchP ? window.__birdCatchP() : null, aerPts: (state.cfg.equip || []).filter((e) => e.type === 'aerator' && e.on && e.pond !== 'reservoir').map((e) => ({ x: e.x, z: e.z })), waterTemp: (() => { try { return wTc(state.cfg); } catch (e) { return null; } })(), midge: (() => { const n = state.cfg.bio && state.cfg.bio.ben ? state.cfg.bio.ben.chi : 0; return n > 0 ? Math.min(1, n / 4000) : 0; })(), equip: state.cfg.equip, resRai: state.cfg.reservoir.rai, resLevel: state.cfg.reservoir.level, relR: (state.cfg && state.cfg.rwq && window.__p3ResSpot && window.__p3ResSpot()) ? resRel() : null, tankViewR: resViews().t, ptankViewR: resViews().p, pumpingRes: !!state.pumps.reservoir, pumpingOut: !!state.pumps.resout, draining: state.cfg.equip.some((q) => q.on && q.type === 'subpump'), wasteLevel: state.cfg.wasteLevel == null ? 0.6 : state.cfg.wasteLevel, hour: ((6 + state.simSec / 3600) % 24 + 24) % 24 });
    const isRes = window.__pondMode === 'reservoir', isCan = window.__pondMode === 'canal', K = costShown(), R0 = K.res || { kwh: 0, fuelL: 0, matBaht: 0, micBaht: 0 }, C0 = K.can || { kwh: 0, fuelL: 0 };   // โหมดบ่อพัก: ต้นทุนแยก 4 รายการ (เจ้าของสั่ง 2026-12-15)
    { const pn = $('p-cost'); { const mk = isRes ? 'r' : isCan ? 'c' : 'k'; if (pn && pn._mk !== mk) { pn._mk = mk; const keep = isCan ? [pn.firstElementChild, $('costElec').parentNode, $('costFuel').parentNode, $('costTotal').parentNode] : [pn.firstElementChild, $('costElec').parentNode, $('costFuel').parentNode, $('costMat').parentNode, $('costMic').parentNode, $('costTotal').parentNode]; Array.from(pn.children).forEach((ch) => { ch.style.display = ((isRes || isCan) && keep.indexOf(ch) < 0) ? 'none' : ''; }); } } }
    const cKwh = isRes ? R0.kwh : isCan ? C0.kwh : K.kwh - R0.kwh - C0.kwh, cFuelL = isRes ? R0.fuelL : isCan ? C0.fuelL : K.fuelL - R0.fuelL - C0.fuelL, cBrine = isRes || isCan ? 0 : (K.brineBaht || 0), cMat = isRes ? (R0.matBaht || 0) : Math.max(0, (K.matBaht || 0) - (R0.matBaht || 0) - cBrine), cMic = isRes ? (R0.micBaht || 0) : (K.micBaht || 0) - (R0.micBaht || 0);
    const fuel = cFuelL * PRICE.diesel, el = cKwh * PRICE.kwh, fdB = (isRes || isCan) ? 0 : (K.feedBaht || 0);
    $('costFeed').textContent = baht(fdB) + ' (' + (K.feedKg || 0).toFixed(1) + ' กก.)';
    $('costFuel').textContent = baht(fuel) + ' (' + cFuelL.toFixed(1) + ' ล.)'; $('costElec').textContent = baht(el) + ' (' + cKwh.toFixed(1) + ' หน่วย)'; $('costOther').textContent = baht(K.otherBaht || 0); $('costPl').textContent = baht(K.plBaht || 0); $('costBrine').textContent = baht(cBrine); $('costMat').textContent = baht(cMat); $('costMic').textContent = baht(cMic); $('costTotal').textContent = baht(isCan ? fuel + el : isRes ? fuel + el + cMat + cMic : fuel + el + fdB + (K.otherBaht || 0) + (K.plBaht || 0) + cBrine + cMat + cMic);
    costScopeView(K, isRes || isCan);
    // ภาพเคลื่อนไหวบนผัง: ลูกศรไหล + ใบพัดหมุน + ขอบบ่อปลายทางเรืองแสง ขณะกำลังสูบ (หยุดนิ่งเมื่อเวลาหยุด)
    updatePlayBanner(); $('scene').classList.toggle('paused', !state.speed); $('scene').dataset.speed = String(state.speed);
    [['res', 'reservoir', 1], ['cul', 'culture', 2]].forEach(([id, k]) => {
      const p = state.pumps[k], g = $('flow_' + id); g.classList.toggle('on', !!p);
      document.querySelector('.node[data-pond=' + k + ']').classList.toggle('filling', !!p);
      if (p) { const eq = eqOf(p.mode, p.idx); $('flow_' + id + '_a').textContent = (eq.lph ? '⛽' : '⚡') + eq.q + ' ม³/ชม.'; $('flow_' + id + '_b').textContent = (state.speed ? '+' : '⏸ +') + (eq.q / pondArea(k) * 100).toFixed(0) + ' ซม./ชม.'; }
    });
    // สถานะช่วงของเกม (ตรงกลางจอ): ยังไม่มีน้ำ = กำลังเตรียมบ่อ • เริ่มมีน้ำ = กำลังเตรียมน้ำ • ปล่อยกุ้งแล้ว = กำลังเลี้ยง
    { const bd = $('stageBadge'), cfg = state.cfg; bd.hidden = false; bd.className = 'stage-badge';
      if (state.stocked && cfg.harvest && cfg.harvest.tow && window.__harvestModeOn) { bd.classList.add('s-grow'); const hc_ = hvCard(); $('stageMain').textContent = hc_[0]; $('stageSub').textContent = hc_[1]; }   // แจ้งทีมลากแล้ว = โหมดรอจับ: ไม่แสดงขนาดกุ้ง (เจ้าของสั่ง 2026-12-20)
      else if (state.stocked) { bd.classList.add('s-grow'); $('stageMain').textContent = '🦐 กำลังเลี้ยง'; let wt = ''; if (state.pop && window.Shrimp) { const nw = performance.now(); if (!refreshSim._sw || nw - refreshSim._sw.t > 3000) { try { const sm = Shrimp.summary(state.pop); refreshSim._sw = { t: nw, mean: sm.mean, kg: sm.biomassKg }; } catch (e) { refreshSim._sw = null; } } const q = refreshSim._sw; if (q && q.mean > 0) wt = '⚖️ ' + q.mean.toFixed(q.mean < 1 ? 3 : 2) + ' ก./ตัว' + ((window.__simAdminUi || window.__simAdmin) ? ' • ' + Math.round(1000 / q.mean).toLocaleString('th-TH') + ' ตัว/กก.' : ''); }   /* ป้ายแสดงเฉพาะน้ำหนักเฉลี่ยต่อตัว (เจ้าของสั่ง 2026-12-16: ไม่เอายอดปล่อย/น้ำหนักรวม) */ $('stageSub').textContent = wt || '—'; }
      else if (state.water > 0.01) { bd.classList.add('s-water'); $('stageMain').textContent = '💧 กำลังเตรียมน้ำ'; $('stageSub').textContent = state.water >= cfg.level - 0.005 ? 'ถึงระดับที่ตั้งไว้แล้ว (' + cfg.level.toFixed(1) + ' ม.) — พร้อมปล่อยกุ้ง' : 'ระดับน้ำ ' + state.water.toFixed(2) + ' / เป้าหมาย ' + cfg.level.toFixed(1) + ' ม.'; }
      else { const dry = !!(cfg.harvestLog || []).length; bd.classList.add('s-pond'); $('stageMain').textContent = dry ? '☀️ ตากบ่อ' : '🏗️ กำลังเตรียมบ่อ'; $('stageSub').textContent = 'บ่อยังไม่มีน้ำ'; } }
      const fl_ = state.cfg && state.cfg.flush; if (fl_ && !state.stocked && !(state.water > 0.8)) { $('stageMain').textContent = fl_.st === 'wait' ? '📞 รอทีมฉีดเลน' : fl_.st === 'run' ? '💦 กำลังฉีดเลน' : '🚰 ดูดน้ำล้างบ่อ'; $('stageSub').textContent = fl_.st === 'wait' ? hvWhen(fl_.appt) : 'แตะรถทีมฉีดเลนเพื่อสั่งดูดน้ำ'; }
    qsa('.gear-btn').forEach((g) => g.classList.toggle('run', !!state.pumps[g.dataset.pump]));
    qsa('.pump-btn').forEach((b) => { const run = !!state.pumps[b.dataset.pump]; b.classList.toggle('run', run); b.textContent = run ? '🚰 สูบอยู่…' : '🚰 สูบน้ำ'; });
    if (!$('pumpBox').hidden && state.pumpPond && state.pumps[state.pumpPond]) updatePumpStatus();
  }
  qsa('.pump-btn, .gear-btn').forEach((b) => b.addEventListener('click', () => openPump(b.dataset.pump)));
  qsa('[data-pm]').forEach((b) => b.addEventListener('click', () => { state.pumpSel = { mode: b.dataset.pm, idx: 0 }; renderPump(); }));
  $('pumpClose').addEventListener('click', () => { $('pumpBox').hidden = true; });
  $('pumpBox').addEventListener('click', (e) => { if (e.target === $('pumpBox')) $('pumpBox').hidden = true; });
  $('pumpGo').addEventListener('click', () => { const k = state.pumpPond; if (state.pumps[k]) { stopPump(k, 'ผู้เล่นสั่งหยุด'); $('pumpBox').hidden = true; } else if (k === 'culture' && !state.cfg.flush && !(state.cfg.reservoir.level > SRC_MIN + 0.005)) openPump('reservoir'); else startPump(k); });
  // ===== เตือนงานตามเวลาเกม: กดป้ายเวลา → ตั้งเวลา/หัวข้อ/ข้อความ (หว่านอาหาร • เช็คยอ • ลงปูน/สารเคมี • ลงจุลินทรีย์ • เตือนเฉยๆ • อื่นๆ) ติ๊ก "ทุกวัน" หรือเฉพาะวันนี้ ถึงเวลาเกมหยุด + ข้อความขึ้นกลางจอด้านบน =====
  const AL_TYPES = [['feed', '🍤 หว่านอาหาร'], ['tray', '🔍 เช็คยอ'], ['lime', '🧂 ลงปูน/สารเคมี'], ['micro', '🧫 ลงจุลินทรีย์'], ['note', '📝 เตือนเฉยๆ'], ['other', '✏️ อื่นๆ']], alType = (k) => (AL_TYPES.find((q) => q[0] === k) || AL_TYPES[4])[1];
  const alTod = (hhmm) => { const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || ''); return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 : null; }, alNow = () => { const t = 6 * 3600 + state.simSec; return { day: Math.floor(t / 86400), sec: t % 86400 }; };
  const alList = () => { const c = state.cfg; if (!c) return []; if (!Array.isArray(c.alarms)) c.alarms = []; return c.alarms; };
  /* สองบ่อ (คุณต้นเลือกข้อ ข 2027-01-02) : เตือนของบ่อที่ไม่ได้ดูเด้งตรงเวลาด้วย + ตารางเวลารวม ; ข้อความเตือนมี pond บอกว่าเป็นของบ่อไหน */
  const twoPonds = () => !!(state.cfg && state.cfg.pond2 && state.cfg.pondStore);
  const otherPond = () => { if (!twoPonds()) return null; const i = 1 - curPond(), r = state.cfg.pondStore.recs[i]; return r ? { i, r } : null; };
  const recShrimp = (r) => !!(r.stocked && !(r.cfg.shr && r.cfg.shr.alive === 0));
  const alPondName = (i) => (twoPonds() ? 'บ่อ ' + ((i == null ? curPond() : i) + 1) + ' ' : '');
  function alFire(a, pi) { const i = pi == null ? curPond() : pi; state.alMsg = state.alMsg || []; state.alMsg.push({ id: a.id, time: a.time, type: a.type, note: a.note, pond: i }); log('⏰ เตือนงาน ' + alPondName(i) + a.time + ' ' + alType(a.type).replace(/^\S+ /, '') + (a.note ? ' — ' + a.note : '')); }
  function alarmCheck() {
    const hv = !!(state.stocked && state.cfg && state.cfg.harvest && state.cfg.harvest.tow && window.__harvestModeOn);   // โหมดจับกุ้ง: เวลาที่ตั้งไว้ของบ่อนั้นหยุดทำงาน (เจ้าของสั่ง 2026-12-20)
    if (hv && state.alMsg) { const keep = state.alMsg.filter((m) => m.pond != null && m.pond !== curPond()); state.alMsg = keep.length ? keep : null; }
    const n = alNow(); let fired = false;
    const due = (a) => { const s = alTod(a.time); if (s == null || !((a.daily || a.day === n.day) && a.lastKey !== n.day && n.sec >= s)) return false; a.lastKey = n.day; return true; };
    if (!hv) alList().forEach((a) => { if (!due(a) || (a.type === 'feed' && noShrimp()) || wkCovers(state.cfg, a, n)) return; alFire(a); fired = true; });
    const o = window.__spectate || window.__catchUp ? null : otherPond();
    if (o) (o.r.cfg.alarms || []).forEach((a) => { if (!due(a) || (a.type === 'feed' && !recShrimp(o.r)) || wkCovers(o.r.cfg, a, n)) return; alFire(a, o.i); fired = true; });
    if (fired && state.speed) { state.speed = 0; qsa('.sp').forEach((x) => x.classList.toggle('on', Number(x.dataset.sp) === 0)); toast('⏰ ถึงเวลาแจ้งเตือน — เกมหยุด'); refreshSim(); }
    if (fired) updatePlayBanner();
  }
  function renderAlAll() {   /* ตารางเวลารวมของทั้ง 2 บ่อ (บ่อที่กำลังตั้ง = ค่าในฟอร์มตอนนี้) */
    const list = $('alList'); let box = $('alAll');
    if (!twoPonds()) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement('div'); box.id = 'alAll'; box.style.cssText = 'margin-top:12px;border-top:1px solid rgba(120,140,190,.35);padding-top:8px'; list.parentNode.appendChild(box); }
    const cur = curPond(), o = otherPond(), at = {}, add = (time, i, text) => { const row = at[time] || (at[time] = [[], []]); row[i].push(text); };
    qsa('.al-row', list).forEach((r) => add(alGetTime(r), cur, alType(r.querySelector('.al-k').value) + (r.querySelector('.al-d').checked ? '' : ' (วันเดียว)')));
    if (o) (o.r.cfg.alarms || []).forEach((a) => { if (a.daily === false && a.day != null && a.day < alNow().day) return; add(a.time, o.i, alType(a.type) + (a.daily === false ? ' (วันเดียว)' : '')); });
    [[cur, state.cfg], o ? [o.i, o.r.cfg] : null].forEach((q) => { if (!q) return; const cf = q[1]; if (!cf.feedAuto || cf.feedAuto.mode !== 'auto') return; const seen = {}; (cf.equip || []).forEach((e) => { if (AUTO_TYPES.indexOf(e.type) < 0) return; const d = e.auto || { start: cf.feedAuto.start || '06:00', stop: cf.feedAuto.stop || '18:00' }, k = d.start + '|' + d.stop; seen[k] = (seen[k] || 0) + 1; }); Object.keys(seen).forEach((k) => { const t = k.split('|'); add(t[0], q[0], '🤖 เครื่องหว่าน ' + seen[k] + ' ตัว ถึง ' + t[1]); }); });
    box.textContent = ''; const cell = (text, bold) => { const d = document.createElement('div'); d.textContent = text; d.style.cssText = 'padding:3px 6px;font-size:13px' + (bold ? ';font-weight:800' : ''); return d; };
    box.appendChild(cell('🗓️ ตารางเวลารวม 2 บ่อ', true));
    const grid = document.createElement('div'); grid.style.cssText = 'display:grid;grid-template-columns:auto 1fr 1fr;gap:2px 4px';
    grid.append(cell('เวลา', true), cell('บ่อเลี้ยง 1', true), cell('บ่อเลี้ยง 2', true));
    Object.keys(at).sort().forEach((t) => { const row = at[t], same = row[0].length && row[1].length, cells = [cell(t + (same ? ' ⚠️' : ''), true), cell(row[0].join(', ') || '–'), cell(row[1].join(', ') || '–')]; if (same) cells.forEach((c) => { c.style.background = 'rgba(251,191,36,.18)'; }); grid.append(...cells); });
    box.appendChild(Object.keys(at).length ? grid : cell('ยังไม่มีการตั้งเวลา'));
    box.appendChild(cell('⚠️ = สองบ่อตั้งเวลาตรงกัน • จะแก้เวลาของอีกบ่อ ให้สลับไปบ่อนั้นก่อน'));
  }

  /* ===== คนงานประจำบ่อ (คุณต้นสั่ง 2027-01-02) : แตะวงกลม "คนงาน บ่อ N" ในฉาก 3 มิติ → ปุ่มเล็กล้อมตัวแบบเมนูหมา → สั่งงาน + เวลา → คนงานเดินไปทำเอง
     เก็บใน cfg.wk ของแต่ละบ่อ : jobs = คำสั่งที่ตั้งไว้, q = ถึงเวลาแล้วรอคนงาน, cur = คนงานกำลังเดิน/ลงมือ, runs = งานที่เครื่องกำลังทำต่อ, rep = รายงาน
     เปิดเฉพาะคนที่หลังบ้านติ๊ก "ผู้จัดการฟาร์ม" (ข้อ 16) ===== */
  const WK_WALK = 180, WK_ACT = 300, WK_STEP = 150, WK_TOUCH = 120;   // เดินไปถัง 3 นาทีเกม • ลงมือ 5 นาทีเกม
  const wkData = () => { const c = state.cfg, W = c.wk || (c.wk = {}); ['jobs', 'q', 'runs', 'rep'].forEach((k) => { if (!Array.isArray(W[k])) W[k] = []; }); if (W.cur && (W.cur.ph === 'run' || W.cur.ph === 'wait')) { W.runs.push(W.cur); W.cur = null; } return W; };
  const wkHHMM = () => clockText().hhmm;
  const wkEq = (test) => (state.cfg.equip || []).filter((e) => { const k = EQ_KINDS[e.type]; if (e.pond === 'reservoir' || !k) return false; if (k.pump) { e.src = e.src || k.fixedSrc || 'canal'; e.dst = k.fixedDst || e.dst || (k.fixedSrc ? 'waste' : 'reservoir'); } return test(e, k); });   /* ค่าแหล่งน้ำตั้งต้นแบบเดียวกับตอนเปิดการ์ดปั๊ม */
  const wkLinkOk = (e) => { if (window.__p3Link && (!e.link || !e.link.ok)) e.link = window.__p3Link(e); return !!(e.link && e.link.ok); };
  const wkWhyNot = (L, none) => { const e = L.find((q) => q.link && !q.link.ok); return e ? 'ปั๊มต่อไม่ครบ — ' + e.link.reason : none; };
  const wkSum = (o) => Object.keys(o || {}).reduce((a, k) => a + (o[k] || 0), 0);
  function wkSay(msg) { const t = '👷 คนงาน ' + (twoPonds() ? 'บ่อ ' + (curPond() + 1) + ' ' : '') + msg; log(t + ' (' + wkHHMM() + ' น.)'); const W = wkData(); W.rep.unshift({ d: alNow().day + 1, t: wkHHMM(), m: msg }); W.rep.length = Math.min(W.rep.length, 20); if (!window.__catchUp) toast(t); }
  /* งานแต่ละชนิด : busy = ต้องรอ • start คืน true ถ้าเครื่องต้องทำต่อ • step คืน true เมื่อจบ */
  const WK_TASK = {
    lime: {
      btn: '🧂 ลงปูน', name: (j) => 'ลง' + ((CHEM_BY[j.mat] || {}).name || j.mat).split(' (')[0] + ' ' + j.kg + ' กก.',
      busy: (c) => { tankInit(c); const t = c.tank; return t.pump || t.valve || t.vol > 1 || wkSum(t.solids) > 0.05 || wkSum(t.dis) > 0.05 ? 'ถังผสมว่าง' : ''; },
      start: (c, j) => {
        if (state.water <= 0.1) { wkSay(wkName(j) + ' ไม่ได้: บ่อไม่มีน้ำให้ปั๊มดูด'); return false; }
        wqInit(c); const t = c.tank; t.solids = {}; t.dis = {}; t.solids[j.mat] = j.kg; t.rate = j.rate; t.pump = true; t.valve = true; t.melting = false;
        const cb = matCost(j.mat, j.kg, 'matBaht'); if (cb) log('💰 ค่าวัสดุ ' + wkName(j) + ' = ' + cb.toLocaleString('en-US') + ' บาท');
        wkSay('ใส่ถังแล้ว เปิดปั๊มและวาล์ว: ' + wkName(j)); return true;
      },
      step: (c, j, el) => {
        const t = c.tank;
        if (!t.pump && t.vol < 1) { t.valve = false; const left = wkSum(t.solids); wkSay(wkName(j) + (left > 0.5 ? ' จบแล้ว เหลือตะกอนในถัง ' + left.toFixed(1) + ' กก.' : ' เรียบร้อย')); return true; }
        if (el > 86400) { t.pump = false; t.valve = false; wkSay('หยุดงาน ' + wkName(j) + ': เกิน 1 วัน ตรวจถังผสมด้วย'); return true; }
        return false;
      }
    },
    micro: {
      btn: '🧫 จุลินทรีย์', name: (j) => 'ลง ' + ((PROBIO_BY[j.prod] || {}).name || j.prod).split(' (')[0] + ' ' + j.g + ' ก. หมัก ' + j.hrs + ' ชม.',
      busy: (c) => { ptankInit(c); const t = c.ptank; return t.pump || t.aer || t.valve || t.vol > 1 || t.ncfu > 0 ? 'ถังหมักว่าง' : ''; },
      start: (c, j) => {
        if (state.water <= 0.1) { wkSay(wkName(j) + ' ไม่ได้: บ่อไม่มีน้ำ'); return false; }
        wqInit(c); ptankInit(c); Object.assign(c.ptank, { vol: 0, prod: j.prod, ncfu: j.g * PROBIO_BY[j.prod].cfu, sugar: j.sug * 500, pump: true, aer: true, valve: false, rate: j.rate, hrs: 0, chem: {}, acid: 0, addedG: j.g, addedSug: j.sug });
        const cb = matCost('molasses', j.sug, 'micBaht'); if (cb) log('💰 ค่ากากน้ำตาล ' + j.sug + ' กก. = ' + cb.toLocaleString('en-US') + ' บาท');
        j.st = 'fill'; wkSay('ใส่หัวเชื้อและกากน้ำตาลแล้ว เปิดปั๊มน้ำกับปั๊มลม'); return true;
      },
      step: (c, j, el) => {
        const t = c.ptank;
        if (j.st === 'fill') { if (t.vol >= PTANK_CAP * 0.98) { t.pump = false; j.st = 'ferment'; j.t1 = state.simSec; } else if (el > 6 * 3600) { t.pump = false; t.aer = false; wkSay('หยุดงานจุลินทรีย์: น้ำไม่เข้าถังหมัก'); return true; } return false; }
        if (j.st === 'ferment') { if (state.simSec - j.t1 >= j.hrs * 3600) { t.valve = true; j.st = 'drain'; wkSay('หมักครบ ' + j.hrs + ' ชม. เปิดวาล์วปล่อยลงบ่อ'); } return false; }
        if (t.vol < 1) { Object.assign(t, { valve: false, aer: false, pump: false, prod: null, ncfu: 0, sugar: 0, hrs: 0, acid: 0, addedG: 0, addedSug: 0 }); wkSay(wkName(j) + ' เรียบร้อย'); return true; }
        return false;
      }
    },
    aer: {   /* เดินไปเปิด/ปิดทีละตัว (เจ้าของสั่ง 2027-01-02) */
      btn: '🌀 ตีน้ำ', name: (j) => (j.on ? 'เปิด' : 'ปิด') + 'เครื่องตีน้ำ' + (j.ids ? ' ' + j.ids.length + ' เครื่อง' : 'ทั้งหมด'),
      stops: (c, j) => wkAerList().filter((e) => !j.ids || j.ids.indexOf(e.id) >= 0).map((e) => e.id),
      none: () => wkSay('ไม่พบเครื่องตีน้ำที่สั่งในบ่อ'),
      visit: (c, j, e) => { if (j.on && EQ_KINDS[e.type].air && !wkLinkOk(e)) { j.bad = (j.bad || 0) + 1; return; } e.on = !!j.on; j.n = (j.n || 0) + 1; log('👷 คนงาน' + (j.on ? 'เปิด ' : 'ปิด ') + EQ_KINDS[e.type].name + ' (' + e.id + ')'); },
      done: (c, j) => wkSay((j.on ? 'เปิด' : 'ปิด') + 'เครื่องตีน้ำแล้ว ' + (j.n || 0) + ' เครื่อง' + (j.bad ? ' (ต่อท่อไม่ครบ ' + j.bad + ' เครื่อง)' : ''))
    },
    place: {   /* ขนเครื่องตีน้ำไปลงตรงจุดที่ผู้เล่นเลือก */
      name: () => 'ขนเครื่องตีน้ำไปลงบ่อ',
      stops: (c, j) => (c.equip || []).filter((e) => e.id === j.eq && e.pend).map((e) => e.id),
      none: () => {},
      visit: (c, j, e) => { delete e.pend; wkSay('ลง ' + wkEqName(e) + ' ตรงจุดแล้ว — แตะที่เครื่องเพื่อตั้งทิศและรอบได้เลย'); },
      done: () => {}
    },
    cast: {   /* คนงานติดงานจนหว่านเสร็จ */
      btn: '🍤 หว่านอาหาร', hold: true,
      name: (j) => 'หว่านอาหาร' + (j.mode === 'hand' ? 'ด้วยมือ ' : 'ด้วยเรือ ') + j.kg + ' กก. เบอร์ ' + ((j.feed || {}).size || '') + ' ด้าน ' + (j.sides || []).join(''),
      busy: (c) => (c.boat && c.boat.active ? 'การหว่านรอบก่อนเสร็จ' : ''),
      start: (c, j) => { c.feed = Object.assign({}, c.feed, j.feed); const err = boatStart(j); if (err) { wkSay('หว่านอาหารไม่ได้: ' + err); return false; } wkSay('เริ่ม' + wkName(j)); return true; },
      step: (c, j, el) => { const b = c.boat; if (b && b.active && el < 86400) return false; if (b && b.active) boatStop('เกินเวลา'); wkSay('หว่านอาหารจบ หว่านแล้ว ' + ((b && b.thrown) || 0).toFixed(1) + ' / ' + j.kg + ' กก.'); return true; }
    },
    feed: {
      btn: '🌾 เติมอาหาร', name: () => 'เติมอาหารเครื่องหว่าน',
      start: () => {
        const L = wkEq((e) => e.type === 'feeder'); let kg = 0;
        L.forEach((e) => { feederDefaults(e); const add = Math.max(0, feederTankMax(e) - e.tank); noteFeedAdd(e, add); e.tank = feederTankMax(e); e.tankSet = e.tank; kg += add; });
        wkSay(L.length ? 'เติมอาหารเครื่องหว่าน ' + L.length + ' เครื่องจนเต็ม (เพิ่ม ' + Math.round(kg) + ' กก.)' : 'ไม่พบเครื่องหว่านอาหารในบ่อ'); return false;
      }
    },
    tray: {
      btn: '🔍 เช็คยอ', name: (j) => 'เช็คยอ' + (j.dump ? ' แล้วเทอาหารเหลือทิ้ง' : ''),
      start: (c, j) => {
        const L = wkEq((e) => e.type === 'tray'); ensureTrayNos(c); L.sort((a, b) => a.no - b.no); const sz = feedSz();
        wkSay(L.length ? 'ยกยอ: ' + L.map((e) => { const n = Math.round(e.pel || 0); if (j.dump) e.pel = 0; return 'ยอ ' + e.no + (n < 1 ? ' หมด' : ' เหลือ ' + n.toLocaleString('en-US') + ' เม็ด (~' + (n / sz.ppg).toFixed(2) + ' ก.)'); }).join(' • ') : 'ยังไม่มียอในบ่อ'); return false;
      }
    },
    test: {
      btn: '🧪 ตรวจน้ำ', name: () => 'ตรวจน้ำ',
      start: (c) => {
        if (!(state.water > 0.05) || !c.wq || !c.bio || !window.Bio) { wkSay('ตรวจน้ำไม่ได้: บ่อยังไม่มีน้ำ'); return false; }
        const w = wqBulk(), pH = pondPH(), v = Bio.view(c.bio, { T: wTc(c), pH, sal: w.sal, depth: state.water });
        wkSay('ผลตรวจน้ำ: DO ' + v.do.toFixed(1) + ' • pH ' + pH.toFixed(2) + ' • แอมโมเนีย ' + v.tan.toFixed(2) + ' • ไนไตรท์ ' + v.no2.toFixed(3) + ' • ด่าง ' + Math.max(0, Math.round(w.alk * 50000)) + ' • ' + wTc(c).toFixed(1) + ' °C • เค็ม ' + w.sal.toFixed(1) + ' • ระดับน้ำ ' + state.water.toFixed(2) + ' ม.'); return false;
      }
    },
    water: {
      btn: '💧 น้ำเข้า/ออก', name: (j) => (j.dir === 'in' ? 'สูบน้ำเข้าถึง ' : 'สูบน้ำออกเหลือ ') + j.level.toFixed(2) + ' ม.',
      busy: () => (state.pumps.culture ? 'ปั๊มสูบเข้าว่าง' : ''),
      start: (c, j) => {
        if (j.dir === 'in') {
          if (c.flush) { wkSay('สูบน้ำเข้าไม่ได้: นัดฉีดเลนไว้'); return false; }
          if (state.water >= j.level - 0.005) { wkSay('ระดับน้ำ ' + state.water.toFixed(2) + ' ม. ถึงเป้าแล้ว ไม่ต้องสูบ'); return false; }
          if (!(c.reservoir.level > SRC_MIN + 0.005)) { wkSay('สูบน้ำเข้าไม่ได้: น้ำบ่อพักเหลือน้อย'); return false; }
          state.pumps.culture = { mode: j.mode, idx: j.idx, vol: 0, sec: 0, to: j.level }; wkSay('เริ่มสูบน้ำเข้า เป้าหมาย ' + j.level.toFixed(2) + ' ม. (' + eqOf(j.mode, j.idx).label + ')'); return true;
        }
        if (state.water <= j.level + 0.005) { wkSay('ระดับน้ำ ' + state.water.toFixed(2) + ' ม. ถึงเป้าแล้ว ไม่ต้องถ่าย'); return false; }
        const A = wkEq((e, k) => k.pump && !k.sludge && (e.src || k.fixedSrc) === 'culture' && (e.dst || k.fixedDst || 'waste') !== 'culture'), L = A.filter(wkLinkOk);
        if (!L.length) { wkSay('ถ่ายน้ำไม่ได้: ' + wkWhyNot(A, 'ยังไม่มีปั๊มสูบออกจากบ่อเลี้ยง (คลังอุปกรณ์ → ปั๊ม)')); return false; }
        L.forEach((e) => { e.on = true; }); j.ids = L.map((e) => e.id); wkSay('เปิดปั๊มสูบออก ' + L.length + ' ตัว เป้าหมาย ' + j.level.toFixed(2) + ' ม.'); return true;
      },
      step: (c, j, el) => {
        if (j.dir === 'in') { if (state.pumps.culture) return false; wkSay('สูบน้ำเข้าจบ ระดับน้ำ ' + state.water.toFixed(2) + ' ม.'); return true; }
        const L = (c.equip || []).filter((e) => j.ids.indexOf(e.id) >= 0), done = state.water <= j.level + 0.005;
        if (!done && L.some((e) => e.on) && el < 3 * 86400) return false;
        L.forEach((e) => { e.on = false; }); wkSay((done ? 'ถ่ายน้ำถึงเป้าแล้ว' : 'ปั๊มสูบออกหยุดก่อนถึงเป้า') + ' ระดับน้ำ ' + state.water.toFixed(2) + ' ม.'); return true;
      }
    },
    sludge: {
      btn: '🟤 ดูดเลน', name: (j) => 'ดูดเลน ' + j.hrs + ' ชม.',
      busy: (c) => ((c.equip || []).some((e) => e.type === 'sludgepump' && e.on) ? 'ปั๊มดูดเลนว่าง' : ''),
      start: (c, j) => {
        const A = wkEq((e) => e.type === 'sludgepump'), L = A.filter(wkLinkOk);
        if (!L.length || state.water <= 0.1) { wkSay('ดูดเลนไม่ได้: ' + (L.length ? 'บ่อไม่มีน้ำ' : wkWhyNot(A, 'ยังไม่มีปั๊มดูดเลนวางในบ่อ'))); return false; }
        L.forEach((e) => { e.on = true; }); j.ids = L.map((e) => e.id); wkSay('เปิดปั๊มดูดเลน ' + L.length + ' ตัว นาน ' + j.hrs + ' ชม.'); return true;
      },
      step: (c, j, el) => {
        const L = (c.equip || []).filter((e) => j.ids.indexOf(e.id) >= 0);
        if (el < j.hrs * 3600 && L.some((e) => e.on)) return false;
        const early = el < j.hrs * 3600; L.forEach((e) => { e.on = false; }); wkSay(early ? 'ปั๊มดูดเลนหยุดก่อนครบเวลา' : 'ดูดเลนครบ ' + j.hrs + ' ชม. ปิดปั๊มแล้ว'); return true;
      }
    }
  };
  const wkAerList = () => wkEq((e, k) => e.type === 'aerator' || k.air).filter((e) => !e.pend);
  const wkEqName = (e) => { const m = e.type === 'aerator' ? aerModel(e) : null; return m ? m.name : EQ_KINDS[e.type].name; };
  const wkEqById = (id) => (state.cfg.equip || []).find((e) => e.id === id);
  const wkPos = (id) => { const e = id && wkEqById(id); return e ? { x: e.x, z: e.z } : null; };
  const wkTaskOf = (j) => WK_TASK[j.type || 'lime'], wkName = (j) => wkTaskOf(j).name(j);
  function wkDue(j, n) { const s = alTod(j.time); if (s == null || !((j.daily || j.day === n.day) && j.lastKey !== n.day && n.sec >= s)) return false; j.lastKey = n.day; return true; }
  const wkQueueOf = (j) => { const o = Object.assign({}, j); ['id', 'time', 'daily', 'day', 'lastKey', 'said'].forEach((k) => delete o[k]); return o; };
  function wkTick() {
    const c = state.cfg; if (!c || !state.started || window.__spectate || !WK_OK) return; const n = alNow();
    if (!window.__catchUp) { const o = otherPond(), w = o && o.r.cfg.wk; if (w && w.jobs) w.jobs.forEach((j) => { const s = alTod(j.time); if (s == null || !((j.daily || j.day === n.day) && j.lastKey !== n.day && j.said !== n.day && n.sec >= s)) return; j.said = n.day; const t = '👷 คนงานบ่อ ' + (o.i + 1) + ' เริ่มงาน: ' + wkName(j) + ' — ผลและรายงานจะเห็นเมื่อสลับไปบ่อนั้น'; log(t); toast(t); }); }
    const pend = (c.equip || []).filter((e) => e.pend && e.id !== eqMove); if (!c.wk && !pend.length) return; const W = wkData();
    pend.forEach((e) => { if (!(W.q.some((q) => q.eq === e.id) || (W.cur && W.cur.eq === e.id))) W.q.push({ type: 'place', eq: e.id }); });
    W.jobs.slice().forEach((j) => { if (!wkDue(j, n)) return; W.fired = (W.fired || []).concat(n.day + ':' + alTod(j.time) + ':' + (j.type || 'lime')).slice(-30); W.q.push(wkQueueOf(j)); if (!j.daily) W.jobs.splice(W.jobs.indexOf(j), 1); });
    if (!W.cur && W.q.length) {
      W.cur = Object.assign(W.q.shift(), { ph: 'walk', t0: state.simSec, i: 0 }); W.back = null; W.bp = null;
      const T = wkTaskOf(W.cur); if (T.stops) { W.cur.st = T.stops(c, W.cur); if (!W.cur.st.length) { T.none(); W.cur = null; } }
    }
    const j = W.cur;
    if (j) {
      const T = wkTaskOf(j), el = state.simSec - j.t0, home = (at) => { W.cur = null; W.back = state.simSec; W.bp = at || null; refreshSim(); saveGame(true); };
      if (T.stops) {   /* เดินไปทีละจุด */
        if (j.ph === 'walk' && el >= (j.i ? WK_STEP : WK_WALK)) { const e = wkEqById(j.st[j.i]); if (e) T.visit(c, j, e); j.ph = 'act'; j.t0 = state.simSec; refreshSim(); }
        else if (j.ph === 'act' && el >= WK_TOUCH) { if (j.i + 1 < j.st.length) { j.i++; j.ph = 'walk'; j.t0 = state.simSec; } else { T.done(c, j); home(wkPos(j.st[j.i])); } }
      } else if (T.hold) {   /* คนงานทำเองจนจบ งานอื่นรอคิว */
        if (j.ph === 'walk' && el >= WK_WALK) { if (!T.busy(c)) { if (T.start(c, j)) { j.ph = 'hold'; j.t0 = state.simSec; refreshSim(); saveGame(true); } else home(); } else if (el > 6 * 3600) { wkSay('ยกเลิกงาน ' + wkName(j) + ': รอเกิน 6 ชม.'); home(); } }
        else if (j.ph === 'hold' && T.step(c, j, el)) home(c.boat ? { x: c.boat.x, z: c.boat.z } : null);
      } else if (j.ph === 'walk' && el >= WK_WALK) {
        const wait = T.busy ? T.busy(c) : '', run = wkQueueOf(j);
        if (wait) { run.ph = 'wait'; run.t0 = state.simSec; W.runs.push(run); wkSay('รอ' + wait + 'ก่อน: ' + wkName(j)); }
        else if (T.start(c, run)) { run.ph = 'run'; run.t0 = state.simSec; W.runs.push(run); }
        j.ph = 'act'; j.t0 = state.simSec; refreshSim(); saveGame(true);
      } else if (j.ph === 'act' && el >= WK_ACT) { W.cur = null; W.back = state.simSec; }
    }
    W.runs.slice().forEach((r) => {
      const T = wkTaskOf(r), el = state.simSec - r.t0; let end = false;
      if (r.ph === 'wait') {
        if (!T.busy(c)) { if (T.start(c, r)) { r.ph = 'run'; r.t0 = state.simSec; } else end = true; }
        else if (el > 6 * 3600) { wkSay('ยกเลิกงาน ' + wkName(r) + ': รอเกิน 6 ชม.'); end = true; }
      } else end = T.step(c, r, el);
      if (end) { W.runs.splice(W.runs.indexOf(r), 1); refreshSim(); saveGame(true); }
    });
  }
  window.__workerState = () => {
    const c = state.cfg; if (!c || !state.started || window.__spectate || !WK_OK) return null; const W = c.wk || {}, j = W.cur;
    let k = 0, move = false, from = null, to = null;
    if (j) {
      k = j.ph === 'walk' ? Math.min(1, (state.simSec - j.t0) / (j.st && j.i ? WK_STEP : WK_WALK)) : 1; move = j.ph === 'walk';
      if (j.st) { from = j.i ? wkPos(j.st[j.i - 1]) : null; to = wkPos(j.st[j.i]); }
      if (j.ph === 'hold' && c.boat && c.boat.active) { to = { x: c.boat.x, z: c.boat.z }; move = true; }
    } else if (W.back != null && state.simSec - W.back < WK_WALK) { k = 1 - (state.simSec - W.back) / WK_WALK; move = true; to = W.bp || null; }
    const o = otherPond();
    return { pond: curPond() + 1, k, move: move && state.speed > 0, work: !!(j && j.ph === 'act'), other: o ? o.i + 1 : 0, from, to };
  };
  window.__onWorkerTap = (n) => { if (n - 1 !== curPond()) switchPond(n - 1); else openWorkerMenu(); };
  function wkWhen() {   /* ช่องเวลา + วันนี้/ทุกวัน (เจ้าของสั่ง 2027-01-02) ; add(งาน) = บันทึกเข้ารายการ คืน true เมื่อสำเร็จ */
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const css = 'background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:9px;padding:6px 8px;font:inherit', row = 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin:8px 0;font-size:14px';
    const pad = (n) => String(n).padStart(2, '0'), sel = (len, val) => { const s = mk('select'); s.style.cssText = css; for (let i = 0; i < len; i++) { const o = mk('option', null, pad(i)); o.value = pad(i); s.appendChild(o); } s.value = val; return s; };
    const h = Math.floor(alNow().sec / 3600), hh = sel(24, pad(h === 23 ? 23 : h + 1)), mm = sel(60, h === 23 ? '59' : '00'), el = mk('div');
    const line = (label, node) => { const d = mk('div'); d.style.cssText = row; d.append(mk('span', null, label), node); el.appendChild(d); };
    const tm = mk('span'); tm.append(hh, mk('span', null, ' : '), mm); line('เวลา', tm);
    const pick = mk('span'), name = 'wkDay' + Math.random().toString(36).slice(2, 7), opt = (label, on) => { const l = mk('label'), r = mk('input'); r.type = 'radio'; r.name = name; r.checked = on; l.style.cssText = 'display:inline-flex;align-items:center;gap:5px;margin-left:16px;cursor:pointer'; l.append(r, mk('span', null, label)); pick.appendChild(l); return r; };
    opt('วันนี้', true); const daily = opt('ทุกวัน', false); line('ทำเมื่อไหร่', pick);
    return { el, add: (p) => {
      const W = wkData(), time = hh.value + ':' + mm.value, n = alNow(), past = n.sec >= alTod(time); if (past && !daily.checked) { toast('วันนี้เวลา ' + time + ' น. ผ่านไปแล้ว เลือกเวลาใหม่ หรือสั่งทำเลย'); return false; }
      const j = Object.assign(p, { id: 'w' + Date.now().toString(36), time, daily: daily.checked, day: daily.checked ? null : n.day, lastKey: past ? n.day : null }); W.jobs.push(j);
      log('📋 สั่งคนงาน ' + time + ' น. ' + wkName(j)); toast(past ? 'เวลานี้ผ่านไปแล้ว คนงานจะทำพรุ่งนี้ ' + time + ' น.' : 'สั่งงานแล้ว ' + time + ' น.'); saveGame(true); return true;
    } };
  }
  function wkFeedSec() {   /* หน้าต่างอาหารกุ้ง : สั่งคนงานหว่านตามเวลา ด้วยค่าที่ตั้งไว้ด้านบน */
    let sec = $('wkFeedSec'); const show = WK_OK && !window.__spectate && (!window.__pondMode || window.__pondMode === 'culture');
    if (!show) { if (sec) sec.remove(); return; } if (sec) return;
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    sec = mk('div'); sec.id = 'wkFeedSec'; const when = wkWhen(), b = mk('button', 'btn', '👷 ให้คนงานหว่าน'); b.type = 'button';
    sec.append(mk('div', 'sec-t', '👷 ให้คนงานหว่านตามเวลา'), mk('div', 'muted tiny', 'ใช้ วิธีหว่าน ปริมาณ รัศมี ด้าน และเบอร์อาหาร ที่ตั้งไว้ตอนกดปุ่มนี้'), when.el, b);
    b.addEventListener('click', () => {
      const c = state.cfg, s = boatCfg(); if (!s.sides.length) { toast('เลือกด้านที่จะหว่านก่อน (A B C D)'); return; } if (!(s.kg >= 1)) { toast('ตั้งปริมาณอาหารที่จะหว่านก่อน (ตอนนี้ 0 กก.)'); return; }
      if (when.add({ type: 'cast', mode: s.mode, kg: s.kg, rad: s.rad, sides: s.sides.slice(), feed: Object.assign({}, c.feed || { protein: 38, size: '01' }) })) $('feedBox').hidden = true;
    });
    $('boatInfo').after(sec);
  }
  function wkCovers(c, a, n) {   /* ตารางแจ้งเตือนเวลาเดียวกับงานที่สั่งคนงานไว้ = คนงานทำให้ เกมไม่ต้องหยุดเตือน */
    const t = { feed: 'cast', tray: 'tray', lime: 'lime', micro: 'micro' }[a.type], W = c && c.wk, s = alTod(a.time); if (!WK_OK || !t || !W || s == null) return false;
    return (W.jobs || []).some((j) => (j.type || 'lime') === t && alTod(j.time) === s && (j.daily || j.day === n.day)) || (W.fired || []).indexOf(n.day + ':' + s + ':' + t) >= 0;
  }
  function openWorkerMenu() {   /* ปุ่มเล็กล้อมตัวคนงาน (แบบเมนูหมา) : pond3d เลื่อนตามตัว ; แตะที่อื่น = ปิด */
    const cvs = $('pond3dCanvas'); if (!state.cfg || !cvs) return; if ($('wkMenu')) $('wkMenu').remove();
    const box = document.createElement('div'); box.className = 'dog-pie aer-pie'; box.id = 'wkMenu';
    const off = (ev) => { if (!box.contains(ev.target)) close(); }, close = () => { document.removeEventListener('pointerdown', off, true); box.remove(); };
    const add = (cls, text, tr, fn) => { const b = document.createElement(fn ? 'button' : 'span'); b.className = cls; b.textContent = text; b.style.transform = tr; if (fn) { b.type = 'button'; b.addEventListener('click', () => { close(); fn(); }); } box.appendChild(b); };
    add('dp-t', '👷 คนงาน บ่อ ' + (curPond() + 1), 'translate(-50%, -132px)');
    const keys = ['cast', 'lime', 'micro', 'aer', 'feed', 'tray', 'test', 'water', 'sludge'];
    keys.forEach((k, i) => add('dp-b', WK_TASK[k].btn, 'translate(' + (i < 5 ? 'calc(-100% - 36px)' : '36px') + ', ' + ((i % 5) * 42 - 80) + 'px)', () => (k === 'cast' ? document.querySelector('[data-act="feed"]').click() : openWorkerBox(k))));
    add('dp-b', '🗒️ งาน / รายงาน', 'translate(-50%, 132px)', () => openWorkerBox('list'));
    cvs.parentElement.appendChild(box); if (window.__p3WorkerPlace) window.__p3WorkerPlace(); document.addEventListener('pointerdown', off, true);
  }
  function openWorkerBox(type) {
    if (!state.cfg || $('wkBox')) return; const prev = state.speed; if (prev) setSpeed(0); const c = state.cfg;
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const box = mk('div', 'modal'); box.id = 'wkBox'; box.style.zIndex = '60'; const card = mk('div', 'card'); card.style.cssText = 'max-width:380px;max-height:100%;overflow:auto';
    const head = mk('div', 'cat-head'), x = mk('button', 'btn small', '✕ ปิด'), body = mk('div'); x.type = 'button'; head.append(mk('div', 'card-t', (type === 'list' ? '🗒️ งาน / รายงาน' : WK_TASK[type].btn) + ' • คนงานบ่อ ' + (curPond() + 1)), x); card.append(head, body); box.appendChild(card);
    const close = () => { box.remove(); if (prev && !state.speed) setSpeed(prev); };
    x.addEventListener('click', close); box.addEventListener('click', (e) => { if (e.target === box) close(); });
    const css = 'background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:9px;padding:6px 8px;font:inherit';
    const field = (label, el) => { const d = mk('label'); d.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin:6px 0;font-size:14px'; d.append(mk('span', null, label), el); return d; };
    const sel = (list, val) => { const s = mk('select'); s.style.cssText = css + ';max-width:230px'; list.forEach(([v, t]) => { const o = mk('option', null, t); o.value = v; s.appendChild(o); }); s.value = val; return s; };
    const num = (v, a, b, step) => { const el = mk('input'); el.type = 'number'; el.min = a; el.max = b; el.step = step || 1; el.value = v; el.style.cssText = css + ';width:90px'; return el; };
    const chk = (on) => { const el = mk('input'); el.type = 'checkbox'; el.checked = !!on; return el; };
    const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => [String(i + a).padStart(2, '0'), String(i + a).padStart(2, '0')]);
    const inRange = (el, label) => { const v = Number(el.value); if (el.value === '' || !(v >= Number(el.min) && v <= Number(el.max))) { toast(label + ' ต้องอยู่ระหว่าง ' + el.min + ' – ' + el.max); return null; } return v; };
    const head2 = (t) => body.appendChild(mk('div', 'tk-t', t));
    if (type !== 'list') {
      let read = null, rel = null;
      const add = (label, el) => { body.appendChild(field(label, el)); return el; };
      if (type === 'lime') {
        const mat = add('ชนิด', sel(CHEM.map((m) => [m.id, m.name]), 'cao')), kg = add('ปริมาณ (กก.)', num(20, 1, 200)), rate = add('อัตราปล่อย (ล./นาที)', num(Number((c.tank || {}).rate) || 60, 10, 200)); rel = '__relC';
        read = () => { const q = inRange(kg, 'ปริมาณ'), r = inRange(rate, 'อัตราปล่อย'); return q == null || r == null ? null : { mat: mat.value, kg: q, rate: r }; };
      } else if (type === 'micro') {
        const prod = add('หัวเชื้อ', sel(PROBIO.map((m) => [m.id, m.name]), PROBIO[0].id)), g = add('หัวเชื้อ (กรัม)', num(100, 1, 1000)), sug = add('กากน้ำตาล (กก.)', num(3, 0, 30)), hrs = add('หมักกี่ชั่วโมง', num(24, 1, 72)), rate = add('อัตราปล่อย (ล./นาที)', num(20, 5, 60)); rel = '__relM';
        read = () => { const a = inRange(g, 'หัวเชื้อ'), b = inRange(sug, 'กากน้ำตาล'), h = inRange(hrs, 'ชั่วโมงหมัก'), r = inRange(rate, 'อัตราปล่อย'); return a == null || b == null || h == null || r == null ? null : { prod: prod.value, g: a, sug: b, hrs: h, rate: r }; };
      } else if (type === 'aer') {
        const on = add('คำสั่ง', sel([['1', 'เปิดเครื่องตีน้ำ'], ['0', 'ปิดเครื่องตีน้ำ']], '1')), L = wkAerList(), cnt = {};
        head2('เลือกตัวที่จะให้คนงานไปเปิด/ปิด'); if (!L.length) body.appendChild(mk('div', 'muted tiny', 'ยังไม่มีเครื่องตีน้ำในบ่อ'));
        const boxes = L.map((e) => { cnt[e.type] = (cnt[e.type] || 0) + 1; const b = chk(true); add(wkEqName(e) + ' #' + cnt[e.type] + (e.on ? ' 🟢' : ' ⚪'), b); return b; });
        read = () => { const ids = L.filter((e, i) => boxes[i].checked).map((e) => e.id); if (!ids.length) { toast('เลือกเครื่องตีน้ำอย่างน้อย 1 ตัว'); return null; } return { on: on.value === '1', ids: ids.length === L.length ? null : ids }; };
      } else if (type === 'tray') {
        const dump = add('เทอาหารเหลือทิ้งด้วย', chk(false)); read = () => ({ dump: dump.checked });
      } else if (type === 'water') {
        const dir = add('คำสั่ง', sel([['in', 'สูบน้ำเข้า (จากบ่อพัก)'], ['out', 'สูบน้ำออก (ปั๊มที่ติดตั้งไว้)']], 'in')), lv = add('ระดับน้ำเป้าหมาย (ม.)', num(Number(c.level) || 1.2, 0.8, 3, 0.05));
        const pump = add('ปั๊มสูบเข้า', sel([].concat(...Object.keys(PUMPS).map((m) => PUMPS[m].map((p, i) => [m + ':' + i, (m === 'engine' ? 'เครื่องยนต์ ' : 'ไฟฟ้า ') + p.label]))), 'engine:0'));
        dir.addEventListener('change', () => { pump.parentElement.hidden = dir.value !== 'in'; pump.parentElement.style.display = dir.value === 'in' ? 'flex' : 'none'; });
        read = () => { const v = inRange(lv, 'ระดับน้ำ'), p = pump.value.split(':'); return v == null ? null : { dir: dir.value, level: v, mode: p[0], idx: Number(p[1]) }; };
      } else if (type === 'sludge') {
        const hrs = add('เดินปั๊มกี่ชั่วโมง', num(2, 1, 12)); read = () => { const h = inRange(hrs, 'ชั่วโมง'); return h == null ? null : { hrs: h }; };
      } else read = () => ({});
      const when = wkWhen(); body.appendChild(when.el);
      const row = mk('div', 'row'), ok = mk('button', 'btn', '✅ สั่งตามเวลา'), now = mk('button', 'btn', '▶ ทำเลย'); ok.type = now.type = 'button'; row.style.flexWrap = 'wrap'; ok.style.whiteSpace = now.style.whiteSpace = 'nowrap'; row.append(ok, now);
      if (rel) { const m = mk('button', 'btn ghost', '📍 ย้ายจุดปล่อย'); m.type = 'button'; m.style.whiteSpace = 'nowrap'; m.addEventListener('click', () => { close(); tankInit(state.cfg); startRelMove(rel); }); row.appendChild(m); }
      body.appendChild(row); body.appendChild(mk('div', 'muted tiny', 'เวลาเกมตอนนี้ ' + wkHHMM() + ' น.'));
      ok.addEventListener('click', () => { const p = read(); if (!p) return; if (when.add(Object.assign({ type }, p))) close(); });
      now.addEventListener('click', () => { const p = read(); if (!p) return; const j = Object.assign({ type }, p); wkData().q.push(j); log('📋 สั่งคนงานทำเลย: ' + wkName(j)); close(); if (!state.speed) setSpeed(60); toast('👷 คนงานกำลังไป: ' + wkName(j)); saveGame(true); });
    } else {
      const paint = () => {
        const W = wkData(); body.textContent = '';
        const doing = (W.cur ? [W.cur] : []).concat(W.runs);
        head2('🔧 กำลังทำ'); if (!doing.length && !W.q.length) body.appendChild(mk('div', 'muted tiny', 'ว่าง'));
        doing.forEach((j) => body.appendChild(mk('div', 'tiny', (j.ph === 'wait' ? '⏳ รออยู่: ' : '• ') + wkName(j)))); W.q.forEach((j) => body.appendChild(mk('div', 'tiny', '⏳ รอคิว: ' + wkName(j))));
        head2('📋 งานที่สั่งไว้'); if (!W.jobs.length) body.appendChild(mk('div', 'muted tiny', 'ยังไม่มีงาน'));
        W.jobs.slice().sort((a, b) => alTod(a.time) - alTod(b.time)).forEach((j) => { const d = mk('div'), del = mk('button', 'btn small ghost', '🗑'); del.type = 'button'; d.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 0;font-size:14px'; d.append(mk('span', null, j.time + ' น. • ' + wkName(j) + (j.daily ? ' • ทุกวัน' : j.day > alNow().day ? ' • พรุ่งนี้' : ' • วันนี้')), del); del.addEventListener('click', () => { W.jobs.splice(W.jobs.indexOf(j), 1); saveGame(true); paint(); }); body.appendChild(d); });
        head2('📨 รายงานจากคนงาน'); if (!W.rep.length) body.appendChild(mk('div', 'muted tiny', 'ยังไม่มีรายงาน'));
        W.rep.forEach((r) => { const d = mk('div', 'tiny', 'วันที่ ' + r.d + ' ' + r.t + ' น. — ' + r.m); d.style.cssText = 'padding:3px 0;border-bottom:1px solid rgba(120,140,190,.25)'; body.appendChild(d); });
      };
      paint();
    }
    ($('stage') || document.body).appendChild(box);
  }
  // ===== ป๊อปอัพข้อมูลสั้นกลางจอ: แตะ "วันที่เลี้ยง" / "น้ำ °C" / "pH" (เจ้าของสั่ง 2026-12-03) — การ์ดเล็ก ตัวใหญ่ แตะที่ใดก็ได้เพื่อปิด =====
  let infoKey = '', infoClosedAt = 0;
  function infoShow(key) {
    const c = state.cfg, el = $('infoPop'); if (!c || !state.started) return; if (infoKey === key && Date.now() - infoClosedAt < 600) return;   // แตะซ้ำที่เดิมตอนกำลังปิด = ปิดเฉยๆ
    const rows = [], row = (txt, cls) => { rows.push([txt, cls || '']); }; let title = '', big = '';
    if (key === 'day') {
      title = '📅 วันที่เลี้ยง'; big = ($('chipDay') || {}).textContent || '–'; const k = clockText(), day = Math.floor((6 * 3600 + state.simSec) / 86400) + 1;
      row('วันที่ในเกม: วันที่ ' + day + ' • เวลา ' + k.hhmm); if (state.pop) { row('ปล่อยกุ้ง ' + fmt(c.stock || state.pop.alive || 0) + ' ตัว • ยังมีชีวิต ' + fmt(state.pop.alive || 0) + ' ตัว'); row('เตรียมน้ำก่อนปล่อยกุ้ง ' + Math.floor((6 * 3600 + (state.pop.t0 || 0)) / 86400) + ' วัน (รายละเอียดดูในสมุดบันทึก)'); } else row('ยังไม่ได้ปล่อยกุ้ง — เตรียมบ่อ → เตรียมน้ำ → ปล่อยกุ้ง', 'ip-warn');
    } else if (key === 'temp') {
      const T = window.Bio && c.airT != null ? wTc(c) : null; title = '🌡️ อุณหภูมิน้ำ'; if (T == null) { big = '–'; row('ยังไม่มีข้อมูลอากาศ'); } else {
        big = T.toFixed(1) + ' °C'; const f = window.Shrimp ? Shrimp.fTemp(T) : 1, pct = Math.round(f * 100); row('อากาศ ' + c.airT.toFixed(1) + ' °C (' + (c.tempMode === 'fixed' ? 'โหมดทดสอบ 28–34 °C' : c.wxSynth ? 'ค่าจำลอง' : 'อากาศจริง ' + (c.province || '')) + ')');
        row('กุ้งกินได้ ' + pct + '% ของปกติที่อุณหภูมินี้' + (pct === 0 ? ' (ไม่กิน)' : ''), pct >= 100 ? 'ip-ok' : pct >= 70 ? 'ip-warn' : 'ip-bad'); row('กินเต็มที่ 28–31 °C • ต่ำกว่า 18 °C ไม่กิน'); } 
    } else if (key === 'ph') {
      const p = bannerPH(); title = '⚗️ ค่า pH'; if (!p) { big = '–'; row('ยังไม่มีน้ำในบ่อ'); } else {
        big = p.v.toFixed(2); const ok = p.v >= 7.5 && p.v <= 8.5, bad = p.v < 7.3 || p.v > 8.9; row((p.t ? 'น้ำใน' + p.t.trim() : 'น้ำในบ่อเลี้ยง') + (ok ? ' — อยู่ในช่วงเหมาะ' : bad ? ' — นอกช่วง กุ้งเริ่มเครียด' : ' — เริ่มนอกช่วงเหมาะ'), ok ? 'ip-ok' : bad ? 'ip-bad' : 'ip-warn');
        row('ช่วงเหมาะ 7.5–8.5 • เครียดเมื่อต่ำกว่า 7.3 หรือสูงกว่า 8.9'); if (!p.t && c.wq) { const bk = wqBulk(); row('ด่าง ' + Math.max(0, Math.round(bk.alk * 50000)) + ' มก./ล.');
          // วินิจฉัย: pH คิดได้ 3 แบบ — (ก) จากค่าเฉลี่ยน้ำทั้งบ่อ (ข) รวมก้อนสารที่ยังไม่กระจาย (ค) เฉลี่ย pH ของทุกจุด (ที่หน้านี้แสดง) — ถ้าสามค่าห่างกันมาก แปลว่ามีก้อนสาร/ปูนละลายไม่สม่ำเสมอ
          const w0 = c.wq, pa = wqPH(w0.alk, w0.ct, w0.sal), pb = wqPH(bk.alk, bk.ct, bk.sal), pm = window.__p3PHMean ? window.__p3PHMean() : null;
          row('คิด pH แบบต่างๆ: น้ำเฉลี่ยทั้งบ่อ ' + pa.toFixed(2) + ' • รวมก้อนสาร ' + pb.toFixed(2) + ' • เฉลี่ยทุกจุด ' + (pm == null ? '(ไม่มีก้อนสาร จึงใช้ค่าน้ำเฉลี่ย)' : pm.toFixed(2)) + ' • คาร์บอนอนินทรีย์ ' + (w0.ct * 12000).toFixed(1) + ' มก.C/ล.'); } } }
    el.textContent = ''; const t1 = document.createElement('div'); t1.className = 'ip-t'; t1.textContent = title; el.appendChild(t1); const b1 = document.createElement('div'); b1.className = 'ip-big'; b1.textContent = big; el.appendChild(b1);
    rows.forEach(([x, cls]) => { const d = document.createElement('div'); d.className = 'ip-r ' + cls; d.textContent = x; el.appendChild(d); }); const hint = document.createElement('div'); hint.className = 'ip-hint'; hint.textContent = 'แตะที่จอเพื่อปิด'; el.appendChild(hint);
    infoKey = key; el.hidden = false;
  }
  document.addEventListener('pointerdown', () => { const el = $('infoPop'); if (el && !el.hidden) { el.hidden = true; infoClosedAt = Date.now(); } }, true);
  document.addEventListener('click', (ev) => { const tg = ev.target; if (!tg || !tg.closest) return; if (tg.closest('#chipDayWrap')) infoShow('day'); else if (tg.closest('#playBanner .pb-pill.temp')) infoShow('temp'); else if (tg.closest('#playBanner .pb-pill.ph')) infoShow('ph'); });
  let pbKey = '';
  function bannerPH() { const c = state.cfg; if (!c || !c.wq || !window.Bio) return null; if (state.water > 0.05) return { v: pondPH(), t: '' }; if (c.rwq && c.reservoir && c.reservoir.level > 0.05) return { v: wqPH(c.rwq.alk, c.rwq.ct, c.rwq.sal), t: 'บ่อพัก ' }; return null; }
  // แตะหลอดระดับน้ำ (ในเมนูจัดการ) = หน้าต่างระดับน้ำบ่อเลี้ยง + บ่อพัก (เจ้าของสั่ง 2026-12-24)
  function openWaterBox() {
    if (!state.started || !state.cfg || $('waterBox')) return;
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const box = mk('div', 'modal'), card = mk('div', 'card pick-card wl-card'), head = mk('div', 'cat-head'), x = mk('button', 'btn small', '✕ ปิด'), body = mk('div'); box.id = 'waterBox'; box.style.zIndex = '60'; x.type = 'button';
    head.appendChild(mk('div', 'card-t', '💧 ระดับน้ำ')); head.appendChild(x); card.appendChild(head); card.appendChild(body); box.appendChild(card);
    const pond = (name, rai, lv) => { const d = mk('div', 'wl-pond'), top = mk('div', 'wl-top'), bar = mk('div', 'wl-bar'), fill = mk('i'); top.appendChild(mk('b', null, name)); top.appendChild(mk('b', 'wl-lv', lv.toFixed(2) + ' / 3.0 ม.')); fill.style.width = Math.max(0, Math.min(100, lv / 3 * 100)) + '%'; bar.appendChild(fill); d.appendChild(top); d.appendChild(bar); d.appendChild(mk('small', 'muted', rai + ' ไร่ • น้ำ ' + fmt(Math.round(rai * 1600 * lv)) + ' / ' + fmt(rai * 1600 * 3) + ' ลบ.ม.')); return d; };
    const paint = () => { if (!state.cfg) return; body.textContent = ''; body.appendChild(pond('③ บ่อเลี้ยง', Number(state.cfg.rai) || 1.5, state.water || 0)); body.appendChild(pond('② บ่อพัก', 7, Number(state.cfg.reservoir && state.cfg.reservoir.level) || 0)); };
    paint(); const tm = setInterval(paint, 1000), close = () => { clearInterval(tm); box.remove(); }; x.addEventListener('click', close); box.addEventListener('click', (e) => { if (e.target === box) close(); }); ($('stage') || document.body).appendChild(box);   /* ต้องอยู่ใน #stage ไม่งั้นมือถือแนวตั้ง (เกมหมุน 90°) popup จะไม่หมุนตาม */
  }
  qsa('.pl-bar').forEach((b) => b.addEventListener('click', openWaterBox));
  { const rb = () => updatePlayBanner(); const p3 = $('pond3d'); if (p3) new MutationObserver(rb).observe(p3, { attributes: true, attributeFilter: ['hidden'] }); new MutationObserver(rb).observe(document.body, { attributes: true, attributeFilter: ['data-pmode'] }); }   /* เปิด/ปิด 3 มิติ หรือสลับบ่อขณะหยุดเกม = ย้ายแถบเวลาที่ตั้งไว้ทันที */
  function updatePlayBanner() {
    const el = $('playBanner'); if (!el) return; if (!state.started || !state.cfg) { if (!el.hidden) el.hidden = true; const o = $('p3Next'); if (o) o.remove(); return; }
    const inP3 = !!($('pond3d') && !$('pond3d').hidden && $('p3Lv') && !/reservoir|canal/.test(document.body.dataset.pmode || ''));   /* มุมมอง 3 มิติ: แถบเวลาที่ตั้งไว้อยู่ใต้ระดับน้ำ (เจ้าของสั่ง 2026-12-24) */
    const n = alNow(), msgs = state.alMsg || [], op = otherPond(), soon = (a) => alTod(a.time) != null && (a.daily || a.day === n.day) && a.lastKey !== n.day, nxt = alList().filter((a) => soon(a) && !(a.type === 'feed' && noShrimp())).map((a) => Object.assign({ pond: curPond() }, a)).concat(op ? (op.r.cfg.alarms || []).filter((a) => soon(a) && !(a.type === 'feed' && !recShrimp(op.r))).map((a) => Object.assign({}, a, { pond: op.i })) : []).sort((x, y) => alTod(x.time) - alTod(y.time)).slice(0, 3);
    const wT = state.cfg.airT != null && window.Bio ? wTc(state.cfg) : null, phv = bannerPH(), hvw = !!(state.stocked && state.cfg.harvest && state.cfg.harvest.tow && window.__harvestModeOn), key = [hvw ? 'hv' + state.water.toFixed(2) + ':' + (state.cfg.harvest.weighed || 0) : '', state.speed, wT == null ? '' : wT.toFixed(1), phv ? phv.t + phv.v.toFixed(2) : '', msgs.map((m) => m.id + ':' + m.pond).join(','), nxt.map((a) => a.id + a.time + a.note + a.pond).join('|'), inP3 ? 'p3' : '', curPond()].join('#'); if (key === pbKey && !el.hidden) return; pbKey = key; el.textContent = ''; el.hidden = false; { const o = $('p3Next'); if (o) o.remove(); }
    { const sp = document.createElement('span'); sp.className = 'pb-pill ' + (state.speed ? 'play' + (state.speed >= 600 ? ' x600' : state.speed >= 60 ? ' x60' : '') : 'stop'); sp.textContent = spdText(state.speed); el.appendChild(sp); }   // สถานะความเร็วแสดงตลอดกลางจอบน : หยุด=นิ่ง ×1=กระพริบช้า ×60=เร็วขึ้น ×600=เร็ว (เจ้าของสั่ง 2026-12-24)
    if (hvw) { const wl = document.createElement('span'); wl.className = 'pb-pill temp'; wl.style.pointerEvents = 'none'; wl.textContent = '💧 น้ำในบ่อ ' + state.water.toFixed(2) + ' ม.'; el.appendChild(wl); }   // โหมดรอจับกุ้ง: ซ่อนอุณหภูมิน้ำ/pH แสดงระดับน้ำแทน จะได้เห็นตอนสูบน้ำออก (เจ้าของสั่ง 2026-12-20)
    const card = (cls, html) => { const d = document.createElement('div'); d.className = 'pb-card ' + cls; d.innerHTML = html; el.appendChild(d); return d; }, esc = (t) => String(t || '').replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
    // โหมดจับกุ้ง: ซ่อนแถบเวลาที่ตั้งไว้ แสดงน้ำหนักกุ้งที่ชั่งแล้วแทน (เจ้าของสั่ง 2026-12-20) — h.weighed (กก.) เพิ่มโดยขั้นชั่งที่โรงคัด
    if (hvw) card('next', '⚖️ ชั่งกุ้งแล้ว <b>' + Number(state.cfg.harvest.weighed || 0).toLocaleString('en-US', { maximumFractionDigits: 1 }) + '</b> กก.');
    else if (!state.speed && msgs.length) {
      const d = card('', msgs.map((m) => '⏰ <b>' + alPondName(m.pond) + esc(m.time) + ' ' + esc(alType(m.type)) + '</b>' + (m.note ? ' — ' + esc(m.note) : '')).join('<br>') + '<div class="pb-act"></div>'), act = d.querySelector('.pb-act'), seen = {};
      msgs.forEach((m) => { const go = { feed: () => { renderFeedBox(); $('feedBox').hidden = false; }, tray: () => openTrayBox(), lime: () => { const b = document.querySelector('[data-act=lime]'); if (b) b.click(); }, micro: () => { const b = document.querySelector('[data-act=probiotic]'); if (b) b.click(); } }[m.type]; if (m.pond != null && m.pond !== curPond() && twoPonds()) { if (seen['p' + m.pond]) return; seen['p' + m.pond] = 1; const g = document.createElement('button'); g.type = 'button'; g.className = 'btn small'; g.textContent = 'ไปบ่อเลี้ยง ' + (m.pond + 1); g.addEventListener('click', () => switchPond(m.pond)); act.appendChild(g); return; } if (!go || seen[m.type]) return; seen[m.type] = 1;
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn small'; b.textContent = 'ไปทำ: ' + alType(m.type); b.addEventListener('click', go); act.appendChild(b); });
      const pl = document.createElement('button'); pl.type = 'button'; pl.className = 'btn small'; pl.textContent = '▶ เล่นต่อ'; pl.addEventListener('click', () => setSpeed(1)); act.appendChild(pl);
    } else if (!state.speed && nxt.length) { const nc = card('next', '⏰ ที่ตั้งไว้: ' + nxt.map((a) => '<b>' + alPondName(a.pond) + esc(a.time) + '</b> ' + esc(alType(a.type)) + (a.note ? ' — ' + esc(a.note) : '')).join(' • ')); if (inP3) { nc.id = 'p3Next'; $('p3Lv').after(nc); } }
  }
  let alPrevSpeed = 0;
  // เวลาตั้งแบบ 24 ชั่วโมง 00:00–23:59 ตามนาฬิกาในเกม (ไม่ใช้ช่อง time ของเบราว์เซอร์ที่ขึ้น AM/PM)
  function alSetTime(r, hhmm) { const hs = r.querySelector('.al-h'), ms = r.querySelector('.al-m'); if (!hs.options.length) { for (let h = 0; h < 24; h++) { const o = document.createElement('option'); o.value = o.textContent = String(h).padStart(2, '0'); hs.appendChild(o); } for (let m = 0; m < 60; m++) { const o = document.createElement('option'); o.value = o.textContent = String(m).padStart(2, '0'); ms.appendChild(o); } } const t = /^(\d{1,2}):(\d{2})/.exec(hhmm || '08:00') || ['', '08', '00']; hs.value = String(Math.min(23, Number(t[1]))).padStart(2, '0'); ms.value = String(Math.min(59, Number(t[2]))).padStart(2, '0'); }
  const alGetTime = (r) => r.querySelector('.al-h').value + ':' + r.querySelector('.al-m').value;
  function alRow(a) {
    const d = document.createElement('div'); d.className = 'al-row'; d.dataset.id = a.id || ('a' + Date.now().toString(36) + Math.floor(Math.random() * 1e4)); d.dataset.lastKey = a.lastKey == null ? '' : a.lastKey;
    d.innerHTML = '<span class="al-t"><select class="al-h" aria-label="ชั่วโมง"></select> : <select class="al-m" aria-label="นาที"></select> น.</span><select class="al-k"></select><input type="text" class="al-n" maxlength="120" placeholder="ข้อความเตือน เช่น หว่านรอบเช้า 5 กก."><label><input type="checkbox" class="al-d"> ทุกวัน</label><button type="button" class="btn small ghost al-x" title="ลบรายการนี้">🗑</button>';
    alSetTime(d, a.time || '08:00'); const sel = d.querySelector('.al-k'); AL_TYPES.forEach(([k, lb]) => { const o = document.createElement('option'); o.value = k; o.textContent = lb; if (k === 'feed' && noShrimp()) o.disabled = true; sel.appendChild(o); }); sel.value = a.type || 'feed'; d.dataset.oldType = a.type || '';
    d.querySelector('.al-n').value = a.note || ''; d.querySelector('.al-d').checked = a.daily !== false; d.dataset.day = a.day == null ? '' : a.day; d.dataset.old = a.time || '';
    const n = alNow(); if (a.daily === false && a.day != null && a.day < n.day) d.classList.add('old');
    d.querySelector('.al-x').addEventListener('click', () => { d.remove(); if (!$('alList').querySelector('.al-row')) $('alList').innerHTML = '<div class="al-empty">ยังไม่มีรายการ — กด "เพิ่มรายการ"</div>'; });
    return d;
  }
  function renderAlBox() {
    const box = $('alList'); box.textContent = ''; const L = alList(); $('alNow').textContent = (twoPonds() ? 'กำลังตั้งของบ่อเลี้ยง ' + (curPond() + 1) + ' • ' : '') + 'เวลาเกมตอนนี้ ' + clockText().hhmm + ' (วันที่ ' + (alNow().day + 1) + ' ของเกม) • เกมหยุดอยู่ระหว่างตั้งค่า';
    if (!L.length) box.innerHTML = '<div class="al-empty">ยังไม่มีรายการ — กด "เพิ่มรายการ"</div>'; else L.forEach((a) => box.appendChild(alRow(a)));
    renderAlAll();
  }
  function openAlBox() { if (!state.started || !state.cfg) { toast('กด "เริ่มเกม" ก่อนครับ'); return; } alPrevSpeed = state.speed; if (state.speed) setSpeed(0); renderAlBox(); $('alBox').hidden = false; }
  function closeAlBox(save) {
    if (save) {
      const n = alNow(), out = []; let bad = false;
      qsa('.al-row', $('alList')).forEach((r) => { const tm = alGetTime(r); if (alTod(tm) == null) { bad = true; return; } const daily = r.querySelector('.al-d').checked, old = r.dataset.old === tm && r.dataset.lastKey !== '', a = { id: r.dataset.id, time: tm, type: r.querySelector('.al-k').value, note: r.querySelector('.al-n').value.trim(), daily, day: daily ? null : (r.dataset.day === '' ? n.day : Number(r.dataset.day)) };
        if (a.type === 'feed' && noShrimp() && r.dataset.oldType !== 'feed') bad = 'feed';
        a.lastKey = old ? Number(r.dataset.lastKey) : (n.sec >= alTod(tm) ? n.day : null); out.push(a); });
      if (bad) { toast(bad === 'feed' ? 'ยังไม่มีกุ้งในบ่อ — ให้อาหารไม่ได้ ปล่อยกุ้งก่อน' : 'มีรายการที่ยังไม่ได้ใส่เวลา'); return; }
      state.cfg.alarms = out; log('⏰ บันทึกตั้งเวลาแจ้งเตือน ' + out.length + ' รายการ'); toast('บันทึกแล้ว (' + out.length + ' รายการ)');
    }
    $('alBox').hidden = true; pbKey = ''; if (alPrevSpeed > 0 && !state.speed && !(state.alMsg && state.alMsg.length)) setSpeed(alPrevSpeed); else updatePlayBanner(); alPrevSpeed = 0;
  }
  ['change', 'click'].forEach((ev) => $('alList').addEventListener(ev, () => setTimeout(renderAlAll, 0)));
  $('alAdd').addEventListener('click', () => setTimeout(renderAlAll, 0));
  $('chipTimeBtn').addEventListener('click', openAlBox); $('chipTimeBtn').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAlBox(); } });
  $('alAdd').addEventListener('click', () => { const box = $('alList'), em = box.querySelector('.al-empty'); if (em) em.remove(); const n = alNow(), t = ((Math.floor(n.sec / 3600) + 1) % 24); box.appendChild(alRow({ time: String(t).padStart(2, '0') + ':00', type: noShrimp() ? 'note' : 'feed', note: '', daily: true })); box.lastElementChild.dataset.oldType = ''; });   // ไม่โฟกัสช่องข้อความอัตโนมัติ — คีย์บอร์ดมือถือจะเด้งทันที (เจ้าของสั่ง 2026-12-03) ให้แตะช่องเองเมื่อจะพิมพ์
  $('alSave').addEventListener('click', () => closeAlBox(true)); $('alClose').addEventListener('click', () => closeAlBox(false)); $('alBox').addEventListener('click', (e) => { if (e.target === $('alBox')) closeAlBox(false); });
  /* ===== หมาในฟาร์ม (เจ้าของสั่ง 2026-12-25) : หมาจรจัด ไล่ได้/ให้อาหารได้ ; ให้อาหารครบ 3 ครั้ง (นับวันละครั้ง) = หมาเฝ้าฟาร์ม ต้องเลี้ยงทุกวัน ขาดเต็มวัน = กลับเป็นหมาจรจัด ===== */
  const dogDay = () => Math.floor((6 * 3600 + state.simSec) / 86400);
  const dogCfg = () => state.cfg.dog || (state.cfg.dog = { n: 0, last: null, guard: false, away: null });
  /* อาหารหมาเฝ้าฟาร์ม: ให้ 1 ครั้งพอ 1 วันเกม (หลอดลดลงเรื่อย ๆ) หมดแล้วจึงให้ได้อีก ; ปล่อยหมดต่ออีก 1 วัน = กลับเป็นหมาจรจัด */
  const dogNow = () => 6 * 3600 + state.simSec, dogFood = (d) => (d.guard && d.fedAt != null ? Math.max(0, Math.min(1, 1 - (dogNow() - d.fedAt) / 86400)) : 0);
  /* ฝีมือหมาเก็บเป็น % : ไล่ขโมย/ไล่นก ฝึกครั้งละ 10 , คาบของ 20 , ลืมให้อาหารลดครั้งละ 20 (เจ้าของสั่ง 2026-12-28) ; เซฟเดิมเก็บเป็นขั้นละ 20% จึงแปลงครั้งเดียว */
  function dogTrain(d) { const t = d.train || (d.train = {}); if (!t.pct) { ['chase', 'bird', 'fetch'].forEach((k) => { t[k] = Math.min(100, (t[k] || 0) * 20); }); t.pct = 1; } return t; }
  window.__dogSulk = (treat) => {   /* ความน้อยใจของหมา : ให้ขนม = หาย ; เรียกแล้วไม่ให้ = สะสม (สูงสุด 5) */
    if (window.__spectate || !state.cfg) return; const d = dogCfg();
    if (treat) { const was = d.sulk || 0; d.sulk = 0; log('🦴 ให้ขนมหมา'); toast(was >= 2 ? '🐕 หมาหายน้อยใจแล้ว' : '🐕 หมาดีใจได้ขนม'); }
    else { d.sulk = Math.min(5, (d.sulk || 0) + 1); if (d.sulk === 2) toast('🐕 เรียกมาแล้วไม่ให้ขนม หมาเริ่มน้อยใจ'); }
    if (window.__vehSaved) window.__vehSaved();
  };
  window.__dogState = () => { if (!state.started || !state.cfg) return null; const d = state.cfg.dog || {}, f = dogFood(d), fl_ = state.cfg.flush, hv_ = state.cfg.harvest; return { sulk: d.sulk || 0, stocked: !!state.stocked, job: fl_ && fl_.st === 'run' ? 'flush' : hv_ && hv_.tow && hvNow() >= hv_.tow.at && hv_.phase !== 'done' ? 'harvest' : null, show: d.away !== dogDay(), guard: !!d.guard, house: !!d.house, food: f, hungry: !!d.guard && f <= 0, chase: Math.round(dogTrain(d).chase / 10), bird: Math.round(dogTrain(d).bird / 10), night: isNight(), hot: !isNight() && Number(state.cfg.airT) >= 34, airT: Number(state.cfg.airT), day: dogDay() }; };
  /* ===== จอมโจร (เจ้าของสั่ง 2026-12-27) : มาช่วง 18:00–04:00 เวลาสุ่ม (ราว 3 ใน 4 คืน) ; ครั้งแรกมาดูเฉยๆ ; ครั้งต่อไปสุ่มว่าจะขโมย ; กุ้งไม่หาย หักเครดิตอย่างเดียว ; เปิดให้ทุกคน = สวิตช์หลังบ้าน thiefMode ===== */
  function thiefTick() {
    if (!window.__thiefOn || window.__mission /* มิสชั่นไม่มีโจร */ || window.__spectate || !state.started || !state.cfg || !window.__p3Thief) return;   /* บ่อไม่มีกุ้งก็มาได้ (หว่านแหได้ แต่ไม่หักเครดิต) */
    if (state.cfg.harvest && state.cfg.harvest.tow) return;
    const since = 6 * 3600 + (state.simSec || 0) - 18 * 3600, night = Math.floor(since / 86400), off = since - night * 86400, c = state.cfg.thief || (state.cfg.thief = { n: 0 });
    if (c.night !== night) { c.night = night; c.count = 0; c.max = Math.random() < 0.5 ? 2 : 3; c.at = Math.random() < 0.75 ? Math.floor(Math.random() * 36000) : -1; c.done = false; }
    if (c.done || c.at < 0 || off < c.at || off >= 36000) return;
    if (window.__p3Thief((c.n || 0) > 0 && Math.random() < 0.65)) { c.done = true; c.n = (c.n || 0) + 1; c.count = (c.count || 0) + 1; toast('👂 ได้ยินเสียงคนย่องเข้าฟาร์ม... มองหาให้เจอ'); log('👂 ได้ยินเสียงคนย่องเข้าฟาร์ม'); if (window.__vehSaved) window.__vehSaved(); }
  }
  window.__onThiefSteal = () => {
    if (!(state.stocked && state.water > 0.1 && (!state.pop || state.pop.alive > 0))) { log('🕵️ โจรหว่านแห แต่ไม่ได้อะไร (บ่อยังไม่มีกุ้ง)'); toast('🕵️ โจรหว่านแหเปล่า บ่อยังไม่มีกุ้ง'); return; }
    log('🕵️ โจรหว่านแหขโมยกุ้งไปแล้ว'); toast('🕵️ โจรขโมยกุ้งไปแล้ว!'); if (window.__credit) window.__credit('thief_loss'); };
  window.__onThiefDog = () => {
    log('🐕 หมาเฝ้าฟาร์มไล่โจรหนีไปแล้ว'); let msg = '🐕 หมาไล่โจรหนีไปแล้ว!';
    const d = dogSent && state.cfg && state.cfg.dog; dogSent = false;
    if (d && d.guard && d.huntDay !== dogDay()) { const t = dogTrain(d); if (t.chase < 100) { t.chase = Math.min(100, t.chase + 10); d.huntDay = dogDay(); msg += ' • ฝีมือไล่ขโมยเพิ่มเป็น ' + t.chase + '%'; log('🎓 หมาได้ประสบการณ์ ไล่ขโมย ' + t.chase + '%'); if (window.__vehSaved) window.__vehSaved(); } }
    toast(msg);
  };
  /* โจรมา = หยุดเวลาในเกมให้เอง จะได้มีเวลาหา (โจรยังทำกิจกรรมต่อ) ; โจรไปแล้วคืนความเร็วเดิม ถ้าผู้เล่นไม่ได้กดเปลี่ยนเอง (เจ้าของสั่ง 2026-12-27) */
  let thiefSpeed = 0, dogSent = false;
  window.__onThiefCome = () => { thiefSpeed = state.speed; if (state.speed > 0) setSpeed(0); };
  /* โจรทำเครื่องตีน้ำชำรุด (เจ้าของสั่ง 2026-12-28): เข้ามาแล้วไม่ถูกไล่ = 1 เครื่องชำรุด 50% (ยังทำงาน) ; เครื่องที่ชำรุดค้างไว้โดนซ้ำ = 100% (พัง เปิดไม่ได้) */
  const aerDamage = () => {
    const list = ((state.cfg && state.cfg.equip) || []).filter((e) => e.type === 'aerator' && e.pond !== 'reservoir'), half = list.filter((e) => e.dmg === 50), ok = list.filter((e) => !e.dmg), pool = half.length ? half : ok; if (!pool.length) return;
    const e = pool[(Math.random() * pool.length) | 0]; e.dmg = e.dmg === 50 ? 100 : 50; if (e.dmg === 100) e.on = false;
    log('🔧 เครื่องตีน้ำชำรุด ' + e.dmg + '% หลังคนแปลกหน้าเข้าฟาร์ม'); toast(e.dmg === 100 ? '🔧 เครื่องตีน้ำพังแล้ว (100%) — แตะไอคอนประแจเพื่อซ่อม' : '🔧 เครื่องตีน้ำชำรุด 50% — แตะไอคอนประแจเพื่อซ่อม'); refreshSim();
  };
  /* เก็บเครื่องที่ชำรุดเข้าคลัง = จำความเสียหายไว้ วางรุ่นเดิมใหม่ก็ยังชำรุดเท่าเดิม */
  const aerStash = (e) => { if (e.type === 'aerator' && e.dmg) (state.cfg.aerStore || (state.cfg.aerStore = [])).push({ model: e.model || '', dmg: e.dmg }); };
  const aerUnstash = (q) => { const s = state.cfg.aerStore || [], i = s.findIndex((u) => u.model === (q.model || '')); if (q.type !== 'aerator' || i < 0) return; q.dmg = s.splice(i, 1)[0].dmg; toast('🔧 เครื่องจากคลังยังชำรุด ' + q.dmg + '%'); };
  const aerBtns = {}, aerBar = (pct) => { const bar = dogMk('span', 'dp-bar'), fill = dogMk('i'); fill.style.width = pct + '%'; fill.style.background = pct > 50 ? '#22c55e' : pct > 0 ? '#f59e0b' : '#ef4444'; bar.appendChild(fill); return bar; };
  let aerMenu = null;
  const aerClose = () => { if (aerMenu) { aerMenu.box.remove(); aerMenu = null; } };
  function aerOpen(id) {
    const e = state.cfg.equip.find((q) => q.id === id), host = $('pond3dCanvas') && $('pond3dCanvas').parentElement; if (!e || !e.dmg || !host) return; aerClose();
    const box = dogMk('div', 'dog-pie aer-pie'), title = dogMk('span', 'dp-t'), pct = 100 - e.dmg, label = dogMk('small', null, 'สภาพ ' + pct + '%');
    title.appendChild(dogMk('span', null, '🔧 ' + (e.dmg === 100 ? 'เครื่องพัง' : 'ชำรุด 50%'))); title.appendChild(aerBar(pct)); title.appendChild(label);
    const keep = dogMk('button', 'dp-b dp-l', '📦 เก็บเข้าคลัง'), fix = dogMk('button', 'dp-b dp-r', '🛠️ ซ่อมแซม (−' + (e.dmg === 100 ? 2 : 1) + ' เครดิต)'), x = dogMk('button', 'dp-b dp-d', '✕'); keep.type = fix.type = x.type = 'button';
    keep.addEventListener('click', () => { const c = state.cfg, i = c.equip.findIndex((q) => q.id === id); aerClose(); if (i < 0) return; aerStash(c.equip[i]); c.equip.splice(i, 1); log('เก็บเครื่องตีน้ำที่ชำรุดเข้าคลัง'); toast('เก็บเข้าคลังแล้ว'); refreshSim(); });
    x.addEventListener('click', aerClose);
    fix.addEventListener('click', () => {
      fix.disabled = keep.disabled = x.disabled = true; const type = e.dmg === 100 ? 'aer_repair_full' : 'aer_repair';
      fetch('/api/game/credit-event', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type, key: Date.now().toString(36) }) }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => {
        if (j && j.broke) { toast('เครดิตไม่พอสำหรับซ่อม'); aerClose(); return; }
        if (j && window.__creditGain) window.__creditGain(j); const from = 100 - e.dmg; delete e.dmg; log('🛠️ ซ่อมเครื่องตีน้ำเรียบร้อย'); refreshSim();
        let p = from; const bar = title.querySelector('.dp-bar i'), tm = setInterval(() => { p = Math.min(100, p + 2); bar.style.width = p + '%'; bar.style.background = p > 50 ? '#22c55e' : '#f59e0b'; label.textContent = 'กำลังซ่อม ' + p + '%'; if (p >= 100) { clearInterval(tm); label.textContent = 'ซ่อมเสร็จ 100%'; toast('🛠️ ซ่อมเสร็จแล้ว เปิดเครื่องได้ตามปกติ'); setTimeout(aerClose, 900); } }, 80);
      });
    });
    [title, keep, fix, x].forEach((n) => box.appendChild(n)); host.appendChild(box); aerMenu = { box, x: e.x, z: e.z, res: e.pond === 'reservoir' };
  }
  let aerNext = 0; { const ab = $('aerAlert'); if (ab) ab.addEventListener('click', () => { const l = ((state.cfg && state.cfg.equip) || []).filter((e) => e.dmg); if (!l.length) return; const e = l[aerNext++ % l.length]; if (window.__p3FocusXZ) window.__p3FocusXZ(e.x, e.z, 32); }); }
  const aerAlertUpd = () => { const ab = $('aerAlert'); if (!ab) return; const l = ((!window.__spectate && state.cfg && state.cfg.equip) || []).filter((e) => e.dmg), txt = '🔧 เครื่องชำรุด' + (l.length > 1 ? ' (' + l.length + ')' : ''); ab.hidden = !l.length; if (ab.textContent !== txt) ab.textContent = txt; };
  window.__wrenchFrame = () => {
    aerAlertUpd();
    const c = state.cfg, host = $('pond3dCanvas') && $('pond3dCanvas').parentElement; if (!host || !window.__p3WrenchPlace) return;
    const list = (c && !window.__spectate && c.equip) || [], live = {};
    list.forEach((e) => {
      if (!e.dmg) return; let b = aerBtns[e.id];
      if (!b) { b = aerBtns[e.id] = dogMk('button', 'aer-wrench', '🔧'); b.type = 'button'; b.addEventListener('click', () => aerOpen(e.id)); }
      if (b.parentElement !== host) host.appendChild(b);
      live[e.id] = 1; b.classList.toggle('broken', e.dmg === 100); b.hidden = !window.__p3WrenchPlace(b, e.x, e.z, e.pond === 'reservoir'); if (e.dmg === 100 && e.on) { e.on = false; refreshSim(); }
    });
    Object.keys(aerBtns).forEach((k) => { if (!live[k]) { aerBtns[k].remove(); delete aerBtns[k]; } });
    if (aerMenu) window.__p3WrenchPlace(aerMenu.box, aerMenu.x, aerMenu.z, aerMenu.res);
  };
  window.__aerDamage = aerDamage;
  window.__onThiefGone = (t) => {
    if (t && !t.fled && !window.__spectate) aerDamage();
    if (thiefSpeed > 0 && state.speed === 0) setSpeed(thiefSpeed); thiefSpeed = 0; dogSent = false;
    /* ไม่ได้โทรแจ้ง/หมาไม่ได้ไล่ = กลับมาอีกในคืนเดียวกัน รวม 2–3 ครั้ง (เว้น 30 นาที–2.5 ชม.ในเกม) */
    const c = state.cfg && state.cfg.thief; if (!c || !t || t.fled || window.__spectate || (c.count || 0) >= (c.max || 1)) return;
    const since = 6 * 3600 + (state.simSec || 0) - 18 * 3600, off = since - Math.floor(since / 86400) * 86400; if (off >= 36000) return;
    c.at = Math.min(35900, Math.floor(off + 1800 + Math.random() * 7200)); c.done = false;
  };
  /* นกกาน้ำกินกุ้งแล้วไม่ไล่ = หักเครดิต ; นก 1 ตัวโดนหักได้วันละครั้งเดียว (วันในเกม) (เจ้าของสั่ง 2026-12-27) ; เปิดพร้อมสวิตช์จอมโจร */
  window.__onBirdFee = (i) => {
    if (!window.__thiefOn || window.__spectate || !state.cfg || !window.__credit) return;
    const day = dogDay(); let f = state.cfg.birdFee; if (!f || f.day !== day) f = state.cfg.birdFee = { day, ids: [] };
    if (f.ids.includes(i)) return; f.ids.push(i); log('🐦 นกกาน้ำกินกุ้ง (ไล่ไม่ทัน หักเครดิต)');
    window.__credit('bird_eat', 'd' + day + '.b' + i + '.r' + (state.cfg.harvestLog || []).length); if (window.__vehSaved) window.__vehSaved();
  };
  /* กล้องส่องกลางคืน (เจ้าของสั่ง 2026-12-28): ปุ่มขึ้นเมื่อมีจอมโจร • ใช้ 1 ครั้ง = หัก 1 เครดิต • ซูม/เลื่อนหาเอง เจอแล้วค่อยโทรแจ้ง */
  const nv = { on: false, z: 1.5, ax: 0.5, ay: 0.5, p: null, pd: 0, gone: 0, busy: false, ptr: new Map() };
  const nvApply = () => { if (window.__p3Nv) window.__p3Nv(nv.on, nv.z, nv.ax, nv.ay); $('nvLab').textContent = 'ZOOM: ' + nv.z.toFixed(1) + 'x'; $('nvKnob').style.top = (69.6 - (nv.z - 1) * 4.99 - 0.55) + '%'; };
  const nvZoom = (z) => { nv.z = Math.max(1, Math.min(8, z)); nvApply(); };
  const nvAim = (x, y) => { nv.ax = Math.max(-0.2, Math.min(1.2, x)); nv.ay = Math.max(-0.2, Math.min(1.2, y)); nvApply(); };
  function nvOpen() { nv.on = true; nv.z = 1.5; nv.ax = 0.5; nv.ay = 0.5; nv.gone = 0; nv.ptr.clear(); document.body.classList.add('nvon'); $('nvOv').hidden = false; $('nvBtn').hidden = true; const b = $('thiefBox'); if (b) b.remove(); nvApply(); }
  function nvClose() { if (!nv.on) return; nv.on = false; document.body.classList.remove('nvon'); $('nvOv').hidden = true; nvApply(); }
  $('nvBtn').addEventListener('click', () => {
    if (window.__spectate || nv.busy || nv.on) return; nv.busy = true;
    fetch('/api/game/credit-event', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'night_cam', key: Date.now().toString(36) }) }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((j) => { nv.busy = false; if (j && j.broke) { toast('เครดิตไม่พอ ใช้กล้องกลางคืนไม่ได้'); return; } if (j && window.__creditGain) window.__creditGain(j); log('🔭 ใช้กล้องส่องกลางคืน'); nvOpen(); });
  });
  $('nvIn').addEventListener('click', () => nvZoom(nv.z + 0.5)); $('nvOut').addEventListener('click', () => nvZoom(nv.z - 0.5)); $('nvExit').addEventListener('click', nvClose);
  $('nvCall').addEventListener('click', () => { if (window.__p3NvSee && window.__p3NvSee() && window.__p3ThiefFlee('phone')) { if (window.__nightSound && window.__nightSound.siren) window.__nightSound.siren(); log('📞 โทรแจ้งแล้ว โจรหนีไป'); toast('🚨 โจรได้ยินไซเรนแล้วหนีไป'); } });
  window.addEventListener('keydown', (e) => { if (nv.on && (e.key === 'Escape' || e.key === 'Esc')) { e.preventDefault(); e.stopPropagation(); nvClose(); } }, true);
  { const bk = $('p3Back'); if (bk) bk.addEventListener('click', nvClose); }
  { const cz = $('nvCatch');   // คอม: ภาพตามเมาส์ + ล้อซูม • มือถือ: ลากนิ้วเลื่อนจุดส่อง + สองนิ้วซูม
    const at = (e) => { const p = scopeXY(e), st = $('stage'); return { x: p.x / (st.clientWidth || innerWidth), y: p.y / (st.clientHeight || innerHeight) }; }, pd = () => { const v = [...nv.ptr.values()]; return v.length > 1 ? Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y) : 0; };
    cz.addEventListener('pointermove', (e) => { const p = at(e); if (e.pointerType === 'mouse') { nvAim(p.x, p.y); return; } const old = nv.ptr.get(e.pointerId); if (!old) return; nv.ptr.set(e.pointerId, p);
      if (nv.ptr.size >= 2) { const d = pd(); if (nv.pd > 0 && d > 0) nvZoom(nv.z * d / nv.pd); nv.pd = d; } else nvAim(nv.ax - (p.x - old.x) * 1.4 / Math.sqrt(nv.z), nv.ay - (p.y - old.y) * 1.4 / Math.sqrt(nv.z)); });
    cz.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; nv.ptr.set(e.pointerId, at(e)); nv.pd = pd(); try { cz.setPointerCapture(e.pointerId); } catch (err) { /* ข้าม */ } });
    const up = (e) => { nv.ptr.delete(e.pointerId); nv.pd = pd(); }; cz.addEventListener('pointerup', up); cz.addEventListener('pointercancel', up);
    cz.addEventListener('wheel', (e) => { e.preventDefault(); nvZoom(nv.z + (e.deltaY < 0 ? 0.5 : -0.5)); }, { passive: false }); }
  setInterval(() => {
    const here = !!(window.__p3ThiefPos && window.__p3ThiefPos()), show = here && !nv.on && !window.__spectate && !document.body.classList.contains('scoped'); if ($('nvBtn').hidden === show) $('nvBtn').hidden = !show;
    if (!nv.on) return; const see = here && window.__p3NvSee(); $('nvCall').disabled = !see; $('nvMsg').textContent = !here ? 'เป้าหมายหนีไปแล้ว' : see ? '🎯 พบคนแปลกหน้า — กดโทรแจ้ง' : 'เลื่อนหาคนแปลกหน้าแล้ววางไว้กลางกล้อง';
    nv.gone = here ? 0 : nv.gone + 1; if (nv.gone > 12) nvClose();
  }, 250);
  window.__onThiefTap = () => {
    const host = $('pond3dCanvas') && $('pond3dCanvas').parentElement; if (!host || $('thiefBox')) return;
    const box = dogMk('div', 'dog-pie thief-pie'); box.id = 'thiefBox';
    box.appendChild(dogMk('span', 'dp-t', '🕵️ พบคนแปลกหน้าในฟาร์ม!'));
    const call = dogMk('button', 'dp-b dp-l', '📞 โทรแจ้ง'); call.type = 'button'; call.addEventListener('click', () => { box.remove(); if (window.__p3ThiefFlee && window.__p3ThiefFlee('phone')) { if (window.__nightSound && window.__nightSound.siren) window.__nightSound.siren(); log('📞 โทรแจ้งแล้ว โจรหนีไป'); toast('🚨 โจรได้ยินไซเรนแล้วหนีไป'); } });
    const no = dogMk('button', 'dp-b dp-r', '✕ ปิด'); no.type = 'button'; no.addEventListener('click', () => box.remove());
    box.appendChild(call); box.appendChild(no);
    const ds = window.__dogState && window.__dogState();
    if (ds && ds.guard) {   /* หาโจรเจอแล้วสั่งหมาไปไล่ (เจ้าของสั่ง 2026-12-28) ; ไล่สำเร็จ = ฝึกไล่ขโมยเพิ่ม 1 ขั้น */
      const go = dogMk('button', 'dp-b dp-d', ds.hungry ? '🐕 หมาหิว ไม่ไป' : '🐕 ให้หมาไปไล่'); go.type = 'button'; go.disabled = !!ds.hungry;
      go.addEventListener('click', () => { box.remove(); if (window.__p3DogChase && window.__p3DogChase()) { dogSent = true; toast('🐕 ไปเลย! หมากำลังวิ่งไปไล่'); } });
      box.appendChild(go);
    }
    host.appendChild(box);
  };
  function dogTick() {
    if (window.__spectate || !state.started || !state.cfg || !state.cfg.dog) return; const d = state.cfg.dog, today = dogDay(), now = dogNow();
    if (d.last != null && d.last > today) d.last = today - 1;   // เวลาเกมถูกรีเซ็ต
    if (d.away != null && d.away > today) d.away = null;
    if (d.guard && (d.fedAt == null || d.fedAt > now)) d.fedAt = d.last === today ? now : now - 86400;
    /* ลืมให้อาหาร (เจ้าของสั่ง 2026-12-28): อาหารหมดแล้วปล่อยเต็มวัน = 1 ครั้ง → สกิลลด 1 อย่าง ; ครบ 3 ครั้ง (ลบยอดให้อาหาร 3 ครั้งเดิมหมด) = กลับเป็นหมาจรจัด ฝึกใหม่ทั้งหมด */
    while (d.guard && now - d.fedAt >= ((d.missed || 0) + 2) * 86400) {
      d.missed = (d.missed || 0) + 1; d.n = Math.max(0, 3 - d.missed); const t = dogTrain(d); /* ลดครั้งละ 1 สกิล วนตามลำดับ คาบของ → ไล่นก → ไล่ขโมย (สกิลที่เป็น 0 ข้ามไป) */
      let cut = ''; for (let k = 0; k < 3 && !cut; k++) { const n = ((d.cut || 0) + k) % 3, id = ['fetch', 'bird', 'chase'][n]; if (t[id] > 0) { t[id] = Math.max(0, t[id] - 20); d.cut = (n + 1) % 3; cut = DOG_SKILLS.find((x) => x[0] === id)[1]; } }
      const lost = cut ? cut + ' ลดลง 20%' : 'ยังไม่มีสกิลให้ลด';
      if (d.missed >= 3) { d.guard = false; d.n = 0; d.missed = 0; d.train = {}; log('🐕 หมาขาดอาหารครบ 3 ครั้ง — กลับเป็นหมาจรจัด ต้องเลี้ยงและฝึกใหม่'); toast('🐕 หมาขาดอาหารครบ 3 ครั้ง กลับเป็นหมาจรจัดแล้ว'); }
      else { log('🐕 ลืมให้อาหารหมา ครั้งที่ ' + d.missed + '/3 — ' + lost); toast('🐕 ลืมให้อาหารหมา (' + d.missed + '/3) ' + lost); }
      if (window.__vehSaved) window.__vehSaved();
    }
  }
  function startDogHouseMove() {
    closeSidePanels(); $('eqCard').hidden = true; eqSel = null; eqMove = '__bDog'; selPush(); $('eqBanner').hidden = false; $('eqDial').hidden = true;
    $('eqBannerTxt').textContent = '✋ ลากในฉากเพื่อย้ายบ้านหมา (วงเขียว = วางได้ • วงแดง = วางไม่ได้ ต้องเป็นพื้นราบ) แล้วกดเสร็จ'; if (window.__p3Move) window.__p3Move('__bDog');
  }
  function openDogBox(at) {   /* เมนูเล็กล้อมตัวหมา/บ้านหมาแบบเกม The Sims (เจ้าของสั่ง 2026-12-25) : pond3d เลื่อนตำแหน่งตามเป้า ; แตะที่อื่น = ปิด */
    if (!state.started || !state.cfg || window.__spectate) return; const cvs = $('pond3dCanvas'); if (!cvs) return; if ($('dogBox')) $('dogBox').remove();
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const house = at === 'house', d = dogCfg(), today = dogDay(), food = dogFood(d), canFeed = d.guard ? food <= 0 : d.last !== today, box = mk('div', 'dog-pie'); box.id = 'dogBox'; box.dataset.at = house ? 'house' : 'dog';
    const off = (ev) => { if (box.contains(ev.target)) return; close(); }, close = () => { document.removeEventListener('pointerdown', off, true); box.remove(); };
    const title = mk('span', 'dp-t'); title.appendChild(mk('span', null, house ? '🏠 บ้านสุนัข' : d.guard ? '🐕 หมาเฝ้าฟาร์ม' : '🐕 หมาจรจัด ' + (d.n || 0) + '/3'));
    if (d.guard) { const bar = mk('span', 'dp-bar'), fill = mk('i'); fill.style.width = Math.round(food * 100) + '%'; fill.style.background = food > 0.5 ? '#22c55e' : food > 0.2 ? '#f59e0b' : '#ef4444'; bar.appendChild(fill); title.appendChild(bar); title.appendChild(mk('small', null, (food > 0 ? 'อาหารเหลือ ' + Math.ceil(food * 100) + '%' : 'อาหารหมด') + (d.missed ? ' • ขาดอาหาร ' + d.missed + '/3' : ''))); }
    box.appendChild(title);
    const left = (label, fn) => { const b = mk('button', 'dp-b dp-l', label); b.type = 'button'; b.addEventListener('click', () => { close(); fn(); }); box.appendChild(b); };
    const shoo = () => { d.away = today; if (window.__p3DogRun) window.__p3DogRun(); log('👋 ไล่หมาออกจากฟาร์ม (พรุ่งนี้อาจกลับมา)'); };
    if (!house && window.__p3DogInWater && window.__p3DogInWater()) {   /* หมาอยู่ในน้ำ : ดุ / เฉยๆ (หมาจรมีปุ่มไล่เพิ่ม) */
      left('😠 ดุ', () => { window.__p3DogScold(); toast('🐕 หมาค่อยๆ ขึ้นจากน้ำ'); });
      const ok = mk('button', 'dp-b dp-r', '😌 เฉยๆ'); ok.type = 'button'; ok.addEventListener('click', close); box.appendChild(ok);
      if (!d.guard) { const go = mk('button', 'dp-b dp-d', '👋 ไล่'); go.type = 'button'; go.addEventListener('click', () => { close(); shoo(); }); box.appendChild(go); }
      cvs.parentElement.appendChild(box); if (window.__p3DogPlace) window.__p3DogPlace(); document.addEventListener('pointerdown', off, true); return;
    }
    if (house) left('✋ ย้าย', startDogHouseMove);
    else if (!d.guard) left('👋 ไล่', shoo);
    else if (!d.house) left('🏠 สร้างบ้านสุนัข', () => { d.house = true; if (!(window.__p3DogHouseSpot && window.__p3DogHouseSpot())) { d.house = false; toast('ยังไม่มีพื้นราบว่างพอสำหรับบ้านหมา'); return; } log('🏠 สร้างบ้านสุนัขแล้ว'); startDogHouseMove(); });
    if (d.guard && !house) { const tb = mk('button', 'dp-b dp-d', '🎓 ฝึก'); tb.type = 'button'; tb.addEventListener('click', () => { close(); openDogTrain(); }); box.appendChild(tb); }
    if (!house || d.guard) {
      const fb = mk('button', 'dp-b dp-r', canFeed ? '🍖 ให้อาหาร' : d.guard ? '🍖 ยังไม่หมด' : '✅ อิ่มแล้ววันนี้'); fb.type = 'button'; fb.disabled = !canFeed;
      const feed = () => { d.last = today; d.fedAt = dogNow(); d.missed = 0; if (d.guard) d.n = 3; if (d.guard) { log('🍖 ให้อาหารหมาเฝ้าฟาร์ม'); toast('🍖 ให้อาหารหมาแล้ว'); } else { d.n = (d.n || 0) + 1; if (d.n >= 3) { d.guard = true; log('🐕 หมากลายเป็นหมาเฝ้าฟาร์มแล้ว'); toast('🐕 ได้หมาเฝ้าฟาร์มแล้ว!'); } else { log('🍖 ให้อาหารหมาจรจัด (' + d.n + '/3)'); toast('🍖 ให้อาหารแล้ว (' + d.n + '/3)'); } } close(); };   /* ให้อาหารหมา 1 ครั้ง หัก 1 เครดิต (เจ้าของสั่ง 2026-12-28) ; ระบบเครดิตปิด/ต่อเน็ตไม่ได้ = ให้ได้ตามปกติ */
      fb.addEventListener('click', () => { if (window.__spectate) return; fb.disabled = true; fetch('/api/game/credit-event', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'dog_food', key: Date.now().toString(36) }) }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
        .then((j) => { if (j && j.broke) { fb.disabled = false; toast('เครดิตไม่พอ ให้อาหารหมาไม่ได้'); return; } if (j && window.__creditGain) window.__creditGain(j); feed(); }); });
      box.appendChild(fb);
    }
    cvs.parentElement.appendChild(box); if (window.__p3DogPlace) window.__p3DogPlace(); document.addEventListener('pointerdown', off, true);
  }
  /* ===== ฝึกหมาเฝ้าฟาร์ม (เจ้าของสั่ง 2026-12-27) : 3 อย่าง อย่างละ 5 ครั้ง = 100% ; ฝึกได้วันละ 1 อย่าง (วันในเกม) ; คาบของ = ผู้เล่นแตะพื้นวางไม้ ===== */
  const DOG_SKILLS = [['chase', '🚨 ไล่ขโมย'], ['bird', '🐦 ไล่นก'], ['fetch', '🦴 คาบของ']];
  const dogMk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function dogTrainDone(id) {
    const d = dogCfg(), t = dogTrain(d), today = dogDay(); if (!d.guard || d.trainDay === today || t[id] >= 100) return;
    t[id] = Math.min(100, t[id] + (id === 'fetch' ? 20 : 10)); d.trainDay = today; const name = DOG_SKILLS.find((x) => x[0] === id)[1];
    log('🎓 ฝึกหมา ' + name + ' ได้ ' + t[id] + '%'); toast('🎓 ฝึก ' + name + ' แล้ว ได้ ' + t[id] + '%'); if (window.__vehSaved) window.__vehSaved();
  }
  function startFetch() {
    const host = $('pond3dCanvas') && $('pond3dCanvas').parentElement; if (!host || !window.__p3Fetch) return;
    const ban = dogMk('div', 'dog-ban'); ban.id = 'dogBan'; ban.appendChild(dogMk('span', null, '🦴 แตะพื้นดินหรือคันบ่อ เพื่อวางไม้ให้หมาไปคาบ'));
    const x = dogMk('button', null, 'ยกเลิก'); x.type = 'button'; x.addEventListener('click', () => { window.__p3FetchPick = false; ban.remove(); }); ban.appendChild(x); host.appendChild(ban);
    window.__p3FetchPick = true;
    window.__onFetchSpot = (ok) => { if (!ok) { toast('วางตรงนี้ไม่ได้ ลองแตะบนคันบ่อหรือพื้นดินใกล้บ่อ'); return; } window.__p3FetchPick = false; ban.remove(); window.__p3Fetch(ok.x, ok.z); };
    window.__onFetchDone = () => { toast('🦴 หมาคาบไม้กลับมาแล้ว'); dogTrainDone('fetch'); };
  }
  function openDogTrain() {
    const host = $('pond3dCanvas') && $('pond3dCanvas').parentElement; if (!host) return; if ($('dogTrain')) $('dogTrain').remove();
    const d = dogCfg(), t = dogTrain(d), today = dogDay(), used = d.trainDay === today, hungry = dogFood(d) <= 0, box = dogMk('div', 'dog-train'); box.id = 'dogTrain';
    const head = dogMk('div', 'dt-h'); head.appendChild(dogMk('b', null, '🎓 ฝึกหมาเฝ้าฟาร์ม')); const cl = dogMk('button', 'dt-x', '✕'); cl.type = 'button'; cl.addEventListener('click', () => box.remove()); head.appendChild(cl); box.appendChild(head);
    box.appendChild(dogMk('small', null, hungry ? 'หมากำลังหิว ให้อาหารก่อนจึงฝึกได้' : used ? 'วันนี้ฝึกไปแล้ว พรุ่งนี้ฝึกได้อีก' : 'ฝึกได้วันละ 1 อย่าง'));
    DOG_SKILLS.forEach(([id, name]) => {
      const pct = Math.min(100, t[id]), segs = id === 'fetch' ? 5 : 10, n = Math.round(pct / 100 * segs), row = dogMk('div', 'dt-r'), cap = dogMk('span', 'dt-cap' + (segs > 5 ? ' ten' : '')); for (let i = 0; i < segs; i++) cap.appendChild(dogMk('i', i < n ? 'on' : ''));
      const play = id === 'fetch' && (used || pct >= 100), b = dogMk('button', 'dt-b', play ? 'คาบเล่น' : pct >= 100 ? 'ครบแล้ว' : 'ฝึก'); b.type = 'button'; b.disabled = hungry || (!play && (used || pct >= 100));
      b.addEventListener('click', () => { box.remove(); if (id === 'fetch') { startFetch(); return; } if (window.__p3DogDrill) window.__p3DogDrill(); dogTrainDone(id); });
      row.appendChild(dogMk('span', 'dt-n', name)); row.appendChild(cap); row.appendChild(dogMk('span', 'dt-p', pct + '%')); row.appendChild(b); box.appendChild(row);
    });
    host.appendChild(box);
  }
  window.__onDogTap = () => openDogBox('dog'); window.__onDogHouseTap = () => openDogBox('house');
  let lastT = performance.now();
  // วัดเวลาที่ลูปเกม (250 ms) ใช้ต่อก้าว แยกตามความเร็ว — ไว้ไล่อาการ "ภาพสะดุดตอนกดเร่งเวลา" (เจ้าของแจ้ง 2026-12-14) : window.__tickStat() ดูในคอนโซล / ส่งไปกับรายงาน perf (scene.tick)
  const TK = {}; window.__tickStat = () => { const o = {}; Object.keys(TK).forEach((k) => { const a = TK[k].slice().sort((x, y) => x - y); o['x' + k] = { n: a.length, p50: Math.round(a[Math.floor(a.length * 0.5)] * 10) / 10, p95: Math.round(a[Math.floor(a.length * 0.95)] * 10) / 10, max: Math.round(a[a.length - 1] * 10) / 10, over50: a.filter((v) => v > 50).length }; }); return o; };
  // ตัววัดความช้าแยกส่วน (เจ้าของแจ้งเกมสะดุด 2026-12-15): พิมพ์ __perfTop() ในคอนโซล = ตารางเวลา (มิลลิวินาที) แต่ละส่วนของลูปเกม + เฟรม 3 มิติ + เฟรมที่ช้า/long task ; __perfTop(true) = รีเซ็ตแล้วนับใหม่
  const PS = {}, pt = (k, f, ms) => { let d = ms; if (f) { const t = performance.now(); f(); d = performance.now() - t; } const o = PS[k] || (PS[k] = { n: 0, sum: 0, max: 0, over30: 0 }); o.n++; o.sum += d; if (d > o.max) o.max = d; if (d > 30) o.over30++; };
  const FR = { n: 0, gt33: 0, gt50: 0, gt100: 0, max: 0 }, LT = { n: 0, max: 0, total: 0 }; { let last = 0; const rf = (t) => { if (last) { const g = t - last; FR.n++; if (g > 33) FR.gt33++; if (g > 50) FR.gt50++; if (g > 100) FR.gt100++; if (g > FR.max) FR.max = g; } last = t; requestAnimationFrame(rf); }; requestAnimationFrame(rf); try { new PerformanceObserver((l) => { l.getEntries().forEach((e) => { LT.n++; LT.total += e.duration; if (e.duration > LT.max) LT.max = e.duration; }); }).observe({ entryTypes: ['longtask'] }); } catch (e) { /* ไม่รองรับ */ } }
  window.__perfTop = (reset, quiet) => { const fmt = (P) => Object.keys(P).map((k) => ({ ส่วน: k, ครั้ง: P[k].n, เฉลี่ยms: +(P[k].sum / Math.max(1, P[k].n)).toFixed(2), สูงสุดms: +P[k].max.toFixed(1), เกิน30ms: P[k].over30, รวมms: Math.round(P[k].sum) })).sort((a, b) => b.รวมms - a.รวมms); const out = { ลูปเกม: fmt(PS), เฟรม3มิติ: fmt(window.__p3Prof || {}), เฟรมที่ช้า: { เฟรมทั้งหมด: FR.n, เกิน33ms: FR.gt33, เกิน50ms: FR.gt50, เกิน100ms: FR.gt100, ช้าสุดms: Math.round(FR.max) }, longtask: { ครั้ง: LT.n, ช้าสุดms: Math.round(LT.max), รวมms: Math.round(LT.total) }, ความเร็วเกม: state.speed }; if (reset) { Object.keys(PS).forEach((k) => delete PS[k]); const P3 = window.__p3Prof || {}; Object.keys(P3).forEach((k) => delete P3[k]); FR.n = FR.gt33 = FR.gt50 = FR.gt100 = FR.max = 0; LT.n = LT.max = LT.total = 0; } if (!quiet) { console.table(out.ลูปเกม); console.table(out.เฟรม3มิติ); console.log(JSON.stringify({ เฟรมที่ช้า: out.เฟรมที่ช้า, longtask: out.longtask, ความเร็วเกม: out.ความเร็วเกม })); } return JSON.stringify(out); };
  const tkRec = (sp, ms) => { const a = TK[sp] || (TK[sp] = []); a.push(ms); if (a.length > 240) a.shift(); };
  function simLoop() {
    if (window.__catchUp) return;
    const now = performance.now(), dtReal = Math.min(60, (now - lastT) / 1000); lastT = now;
    if (!state.started) return; if (!state.speed) { shrimpTick(0); riskTick(); feedMenuSubUpd(); return; }   // เวลาหยุด: ยังสร้าง/โหลดกุ้งให้ภาพ 3 มิติ แต่ไม่คำนวณชีวิตกุ้ง
    const dt = dtReal * state.speed; state.simSec += dt;
    if (window.__spectate) { truckTick(dt); pumpTick(dt); overflowTick(dt); if (!state.pop) ensurePop(); if (state.pop) window.__shrimpPop = state.pop; refreshSim(); if (window.__p3Tick) window.__p3Tick(dt); return; }   // ผู้ชมฟาร์ม = โหมดเบา (เจ้าของสั่ง 2026-12-14): ไม่คำนวณชีวภาพ/กุ้ง/สารเคมี/อุปกรณ์เองทุกก้าว ใช้ค่าจากสแนปช็อตของเจ้าของ (ดึงทุก 8 วิ) เดินแค่นาฬิกา+รถ+ปั๊ม+ภาพ 3 มิติ
    if (resDepth) { resDepth = 1; resLeave(); }   /* กันค้างบริบทบ่อพัก (เหตุการณ์ที่ถูกหยุดส่งต่อ) */
    const _l0 = performance.now(); pt('parked', parkedCheck); pt('truck', () => truckTick(dt)); pt('alarm', alarmCheck); pt('worker', wkTick); pt('dog', dogTick); pt('thief', thiefTick); pt('pump', () => pumpTick(dt)); pt('rain', () => rainTick(dt)); pt('overflow', () => overflowTick(dt)); pt('hvPump', () => hvPumpTick(dt)); pt('equip', () => equipTick(dt)); pt('autoFeed', () => { if (!hvStarted()) autoFeedTick(); }); pt('boat', () => { if (!hvStarted()) boatTick(dt); }); pt('tank', () => tankTick(dt)); pt('ptank', () => ptankTick(dt)); pt('tankR', () => resTick(dt)); pt('chem', () => { if (!hvStarted()) chemTick(dt); }); pt('bio', () => { if (!hvStarted()) bioTick(dt); }); pt('shrimp', () => shrimpTick(dt)); pt('journal', jrTick); pt('risk', () => { if (!hvStarted()) riskTick(); }); pt('refresh', refreshSim); pt('p3Tick', () => { if (window.__p3Tick) window.__p3Tick(dt); }); pt('LOOP_total', () => 0, performance.now() - _l0);
  }
  setInterval(() => { const t0 = performance.now(), sp = state.speed; simLoop(); if (state.started && sp > 0) tkRec(sp, performance.now() - t0); }, 250);

  // ===== บันทึก / โหลด / ลบ เกม (เก็บในเครื่องนี้ด้วย localStorage) =====
  const SAVE_KEY = window.__mission ? 'simMission:' + window.__mission.id : 'simSave1', FORM_IDS = ['fName', 'fSpecies', 'fSystem', 'fSalinity', 'fSize', 'fStock', 'fLevel', 'fProvince', 'fPin', 'fMode'];
  const readForm = () => { const o = {}; FORM_IDS.forEach((id) => { o[id] = $(id).value; }); return o; };
  function applyForm(o) {
    FORM_IDS.forEach((id) => { if (o[id] != null) { $(id).value = o[id]; $(id).dispatchEvent(new Event('change')); } });
    $('fLevelVal').textContent = Number($('fLevel').value).toFixed(1); stockInfo();
  }
  /* บันทึกเหตุการณ์ + เหตุการณ์ตายหมู่ล่าสุด ต้องอยู่ในเซฟด้วย (เจ้าของแจ้ง 2026-12-25: กุ้งหายยกบ่อ แต่เปิดเกมใหม่แล้วบันทึกว่าง หาสาเหตุไม่ได้) */
  const logLines = () => Array.from($('logBody').children).filter((x) => !x.classList.contains('muted')).slice(0, 80).map((x) => ((window.__thText ? window.__thText(x) : x.textContent) || '').slice(0, 300));
  function restoreLog(list) { if (!Array.isArray(list) || !list.length) return; const lb = $('logBody'); lb.textContent = ''; list.forEach((m) => { const d = document.createElement('div'); d.textContent = m; lb.appendChild(d); }); }
  function buildSaveData(light) { return { v: 1, savedAt: Date.now(), past: state.cfg ? undefined : carriedCrops(), /* ยังไม่เริ่มเกม: ปุ่มบันทึกหน้าตั้งค่าต้องไม่ล้างสถิติเก่า */ form: readForm(), log: state.started ? logLines() : [], game: state.started ? { mass: (state.pop ? state.pop.mass : state.massSaved) || null, speed: state.speed, cfg: state.cfg, stocked: state.stocked, water: state.water, simSec: state.simSec, cost: state.cost, pumps: state.pumps, floor: light ? null : (window.__p3Export ? window.__p3Export() : null), pop: light ? null : (state.pop && window.Shrimp ? Shrimp.save(state.pop) : (state.popSaved || null)) } : null }; }
  window.__simSave = () => saveGame(true);
  function saveGame(silent) {
    if (window.__spectate || window.__noSave) return;   // โหมดเข้าชม: ไม่เขียนทับเกมของผู้เข้าชม ; __noSave = กำลังโหลดฟาร์มจากบัญชี/ลบ
    const data = buildSaveData();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); if (window.__cloudSaved) window.__cloudSaved(); if (silent === true) { $('hSave').title = 'บันทึกล่าสุด ' + new Date().toLocaleTimeString('th-TH'); return; } toast(state.started ? '💾 บันทึกเกมแล้ว (' + clockText().hhmm + ' ระดับน้ำบ่อเลี้ยง ' + state.water.toFixed(2) + ' ม.)' : '💾 บันทึกค่าที่ตั้งไว้แล้ว'); }
    catch (e) { toast('บันทึกไม่ได้ — เบราว์เซอร์ไม่อนุญาตให้เก็บข้อมูล'); }
  }
  window.__saveNow = () => { if (state.started && $('resumeBox').hidden) saveGame(true); };   /* ก่อนย้ายไปเบราว์เซอร์ ; ยังไม่กดเล่นต่อ = ห้ามบันทึกทับ */
  function askDelete() {
    if (window.__mission) { toast('มิสชั่นเล่นได้คนละ 1 รอบ ลบ/เริ่มใหม่ไม่ได้'); return; }
    $('cfTitle').textContent = '🗑 ลบเกมที่บันทึกไว้?';
    $('cfMsg').textContent = 'จะลบข้อมูลฟาร์มที่บันทึกไว้ (ทั้งในเครื่องและบนบัญชี) แล้วเริ่มใหม่ทั้งหมด (ระดับน้ำ ค่าน้ำมัน/ค่าไฟที่สะสมไว้จะหาย กู้คืนไม่ได้)';
    $('confirmBox').hidden = false;
  }
  $('cfNo').addEventListener('click', () => { $('confirmBox').hidden = true; });
  $('cfYes').addEventListener('click', async () => { window.__noSave = true; try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ข้าม */ } if (window.__cloudDelete) await window.__cloudDelete(); location.reload(); });
  ['saveBtn', 'hSave'].forEach((id) => $(id).addEventListener('click', () => saveGame()));
  // ===== ชื่อฟาร์มจำไว้ข้ามเกมใหม่ + ปุ่มแก้ไข/ยืนยัน • บันทึกกระพริบ → กดแล้วไปกระพริบที่เริ่มเกม (เจ้าของสั่ง 2026-12-14) =====
  (() => {
    const KEY = 'simFarmName', inp = $('fName'), ed = $('fNameEdit'), ok = $('fNameOk'), sv = $('saveBtn'), st = $('startBtn'); let saved = '';
    try { saved = (localStorage.getItem(KEY) || '').trim(); } catch (e) { /* ข้าม */ }
    const lock = (on) => { inp.readOnly = on; ed.hidden = !on; ok.hidden = on; inp.classList.toggle('nm-lock', on); };
    let needSave = true;   // ต้องกด "บันทึก" ก่อน จึงเริ่มเกมได้ (เจ้าของสั่ง 2026-12-20) ; เปลี่ยนค่าตั้งต้นแล้วต้องบันทึกใหม่
    const blink = (saveOn) => { needSave = saveOn; st.style.opacity = saveOn ? '.45' : ''; st.setAttribute('aria-disabled', String(saveOn)); sv.classList.toggle('setup-blink', saveOn); st.classList.toggle('setup-blink', !saveOn); };
    st.parentElement.addEventListener('click', (e) => { if (needSave && e.target.closest('#startBtn')) { e.stopPropagation(); toast('กด 💾 บันทึก ก่อนเริ่มเกมครับ'); } }, true);
    const confirmName = () => { const v = (inp.value || '').trim(); if (!v) { toast('กรอกชื่อฟาร์มก่อนกดยืนยัน'); return false; } inp.value = v; saved = v; try { localStorage.setItem(KEY, v); } catch (e) { /* ข้าม */ } lock(true); return true; };
    const init = () => { if (saved) { inp.value = saved; lock(true); } else lock(false); };
    window.__fnInit = init; init(); blink(true);
    ed.addEventListener('click', () => { lock(false); inp.focus(); inp.select(); });
    ok.addEventListener('click', () => { if (confirmName()) { blink(true); toast('✓ จำชื่อฟาร์มไว้แล้ว — เกมใหม่ครั้งต่อไปใช้ชื่อนี้'); } });
    $('setup').addEventListener('input', (e) => { if (e.target === inp && inp.readOnly) return; blink(true); });
    $('setup').addEventListener('change', (e) => { if (e.target === inp && inp.readOnly) return; blink(true); });
    sv.addEventListener('click', () => { if (!ok.hidden && !confirmName()) return; blink(false); });
    st.addEventListener('click', () => { if (!ok.hidden) confirmName(); sv.classList.remove('setup-blink'); st.classList.remove('setup-blink'); });
    $('resumeNew').addEventListener('click', () => { init(); blink(true); });
  })();
  // บันทึกอัตโนมัติ: ทุก 3 นาที (เวลาจริง) ขณะเล่น + ตอนซ่อนหน้า/ปิดหน้า — ไม่เด้งข้อความรบกวน (เล่นจริงทุกอย่างเรียลไทม์ ไม่ควรเสียความคืบหน้า)
  // ===== วัดประสิทธิภาพ (เจ้าของสั่ง 2026-12-13) — เก็บ FPS / เวลาโหลด / เวลาตอบ API ที่เครื่องผู้เล่นเห็น / เวลาในขั้นตอนเยี่ยมฟาร์ม แล้วส่งรายงานสั้น ๆ ให้หลังบ้านหัวข้อ 8 =====
  // ไม่เก็บ User-Agent เต็ม/IP/ข้อมูลส่วนตัว ; ผู้เล่นที่ล็อกอินเท่านั้น (ไม่นับแอดมิน/โหมดชม) ; ล้มเหลวเงียบ ๆ ไม่กระทบการเล่น
  (function perfMeter() {
    const SID = Math.random().toString(36).slice(2, 10), api = {}, fpsAll = [], fps3d = [], visitEv = [], T0 = performance.now(); let sent = 0, sendT = 0;
    const apiKey = (u) => String(u).split('?')[0].replace(/^https?:\/\/[^/]+/, '').replace(/^\/api\//, '').replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ':id').replace(/\/(chat|snapshot|chat-history)\/[^/]+$/, '/$1/:id').slice(0, 40);
    const _fetch = window.fetch.bind(window);
    window.fetch = function (u, o) { const url = typeof u === 'string' ? u : (u && u.url) || '', t0 = performance.now(), p = _fetch(u, o); if (url.indexOf('/api/game/') >= 0 || url.indexOf('/api/sim/') >= 0) p.then(() => { const k = apiKey(url), a = api[k] || (api[k] = []); if (a.length < 200) a.push(performance.now() - t0); }, () => {}); return p; };   // จับเวลาจนได้หัวตอบกลับ (ไม่แก้ผลลัพธ์ของ fetch)
    window.__perfNote = (k, ms) => { if (visitEv.length < 20 && Number.isFinite(ms) && ms >= 0) visitEv.push({ k, ms: Math.round(ms) }); };
    const pc = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p / 100 * s.length))] : null; };
    // FPS: ทุก 20 วิ นับเฟรม 2.5 วิ (ข้ามถ้าแท็บซ่อน/เบราว์เซอร์ไม่วาดเฟรม) ; แยกตอนเปิดฉาก 3 มิติ
    function sampleFps() { if (document.hidden) return; let n = 0; const t0 = performance.now(), is3d = !!($('pond3d') && !$('pond3d').hidden); const f = () => { n++; const dt = performance.now() - t0; if (dt < 2500) requestAnimationFrame(f); else if (document.hidden || n < 4) return; else { const v = Math.round(n / dt * 1000 * 10) / 10; (is3d ? fps3d : fpsAll).push(v); if (fpsAll.length > 40) fpsAll.shift(); if (fps3d.length > 40) fps3d.shift(); } }; requestAnimationFrame(f); }
    setInterval(sampleFps, 20000); setTimeout(sampleFps, 8000);
    function report(final) {
      if (!(perfOk() || (window.__simPlayer && window.__simPlayer.admin)) || performance.now() - T0 < 45000 && !final) return;   /* แอดมิน(เจ้าของ)ก็ส่งรายงานประสิทธิภาพของเครื่องตัวเองด้วย (2026-12-15 ไล่ปัญหาสะดุดบนโน้ตบุ๊กเจ้าของ) ติดธง scene.adm */ const now = Date.now(); if (!final && now - sendT < 240000) return; sendT = now;
      const nav = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || null, cn = navigator.connection || {}, apiOut = {}; Object.keys(api).slice(0, 12).forEach((k) => { if (api[k].length) apiOut[k] = { n: api[k].length, p50: pc(api[k], 50), p95: pc(api[k], 95), max: Math.max.apply(null, api[k]) }; });
      let q = ''; try { q = localStorage.getItem('p3q') || 'auto'; } catch (e) { /* ข้าม */ }
      let scene = null; try { scene = window.__p3Stats ? window.__p3Stats() : null; if (scene && window.__spectate) scene.spec = true; if (scene && window.__tickStat) scene.tick = window.__tickStat(); if (scene && window.__simPlayer && window.__simPlayer.admin) scene.adm = true; if (scene && window.__perfTop) scene.prof = JSON.parse(window.__perfTop(false, true)); } catch (e) { scene = null; }   // ของในฉาก 3 มิติตอนนี้ (spec = กำลังเข้าชมฟาร์มคนอื่น)
      const body = { sid: SID, dev: { mob: !!((window.matchMedia && matchMedia('(pointer: coarse)').matches) || /Mobi|Android/i.test(navigator.userAgent)), cores: navigator.hardwareConcurrency || null, mem: navigator.deviceMemory || null, dpr: window.devicePixelRatio || 1, sw: screen.width, sh: screen.height, conn: cn.effectiveType || '', rtt: cn.rtt || null, q }, load: { dcl: nav ? Math.round(nav.domContentLoadedEventEnd) : null, load: nav && nav.loadEventEnd ? Math.round(nav.loadEventEnd) : null }, fps: { all: fpsAll.slice(-20), p3d: fps3d.slice(-20) }, api: apiOut, visit: visitEv.splice(0), sess: Math.round((performance.now() - T0) / 6000) / 10, heap: (performance.memory && performance.memory.usedJSHeapSize) ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, scene };   // sess=นาทีที่เปิดหน้านี้ heap=MB หน่วยความจำ JS (เฉพาะ Chrome/Android) scene=สถิติฉาก 3 มิติ
      try { _fetch('/api/game/perf', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(() => {}); sent++; } catch (e) { /* ข้าม */ }
    }
    setInterval(() => report(false), 60000); document.addEventListener('visibilitychange', () => { if (document.hidden) report(true); });
  })();
  // ส่งสถิติให้หลังบ้าน (เฉพาะผู้เล่นที่ล็อกอิน ไม่นับแอดมิน/โหมดชม): เหตุการณ์เริ่มเกม/เลือกสายพันธุ์ + สรุปสถานะเกมล่าสุด — ล้มเหลวเงียบ ๆ ไม่กระทบการเล่น (เจ้าของสั่ง 2026-12-13)
  function perfOk() { return !!(window.__simPlayer && !window.__simPlayer.admin && !window.__simAdmin); }   // วัดประสิทธิภาพ: นับผู้เข้าชมฟาร์มด้วย (ติดธง spec ใน scene) ไว้ดูว่าโหมดชมสะดุดแค่ไหน (เจ้าของสั่ง 2026-12-14) ; เหตุการณ์/สถานะเกมยังใช้ statsOk (ไม่นับผู้ชม)
  function statsOk() { return !!(window.__simPlayer && !window.__simPlayer.admin && !window.__simAdmin && !window.__spectate); }
  function gameEvent(kind, extra) { if (!statsOk()) return; try { fetch('/api/game/event', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ kind }, extra)), keepalive: true }).catch(() => {}); } catch (e) { /* ข้าม */ } }
  let lastStatusAt = 0;
  function pushStatus(force) {
    if (!statsOk() || !state.started || !state.cfg) return; const now = Date.now(); if (!force && now - lastStatusAt < 150000) return; lastStatusAt = now;
    try { const c = state.cfg, pop = state.pop, k = state.cost || {}, spent = Math.round((k.fuelL || 0) * PRICE.diesel + (k.kwh || 0) * PRICE.kwh + (k.feedBaht || 0) + (k.otherBaht || 0) + (k.plBaht || 0) + (k.matBaht || 0) + (k.micBaht || 0));
      fetch('/api/game/status', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, keepalive: true, body: JSON.stringify({ crops: (c.past || []).length + Math.max((c.crops || []).length, (c.harvestLog || []).length), farm: c.name, species: c.species, strain: pop ? pop.strain : (c.stockPlan ? c.stockPlan.strain : ''), rai: c.rai, stock: c.stock, age: pop ? Math.max(0, Math.floor((state.simSec - (pop.t0 || 0)) / 86400)) : null, alive: pop ? Math.round(pop.alive) : null, biomassKg: (pop && window.Shrimp ? (() => { try { return Shrimp.summary(pop).biomassKg || 0; } catch (e) { return 0; } })() : 0), birdHit: (c.bird && c.bird.hits) || 0, birdKill: (c.bird && c.bird.killed) || 0, water: state.water, spent, stocked: !!(pop || state.stocked), gameDays: Math.floor(state.simSec / 86400) }) }).catch(() => {}); } catch (e) { /* ข้าม */ }
  }
  setInterval(() => { if (!document.hidden) pushStatus(false); }, 60000); document.addEventListener('visibilitychange', () => { if (document.hidden) pushStatus(true); });
  const AUTOSAVE_MS = 3 * 60 * 1000;
  setInterval(() => { if (state.started) { saveGame(true); toast('💾 บันทึกอัตโนมัติแล้ว'); } }, AUTOSAVE_MS);
  document.addEventListener('visibilitychange', () => { if (document.hidden && state.started) saveGame(true); });
  window.addEventListener('pagehide', () => { if (state.started) saveGame(true); });
  ['delBtn', 'hDel'].forEach((id) => $(id).addEventListener('click', askDelete));
  function applyGameData(d, full) {
    const g = d.game; if (full) applyForm(d.form || {});
    if (window.__spectate) state.hostChem = g.chem || null;
    Object.assign(state, { cfg: g.cfg, started: true, stocked: !!g.stocked, water: g.water || 0, simSec: g.simSec || 0, cost: g.cost || { fuelL: 0, kwh: 0 }, pumps: g.pumps || { reservoir: null, culture: null }, speed: window.__spectate ? state.speed : 0 });
    if (window.__spectate && (Number(g.speed) || 0) !== state.speed) setSpeed(Number(g.speed) || 0);   /* ผู้ชมเห็นเกมเดินตามเจ้าของ: เล่น/หยุด/เร่งเวลา เหมือนกัน */
    if (full) { if (window.__p3Import) window.__p3Import(g.floor || null); state.pop = null; state.popSaved = g.pop || null; state.massSaved = g.mass || null; trNormalize(); ritualWatch(); paintGame(); } else { trSync(); refreshSim(); }
  }
  // นกกาน้ำดำน้ำกินกุ้ง: ลบกุ้งจริง k ตัว (1 ตัวในประชากร = 1 ตัวจริง) นับเป็น "ถูกกิน" ; ผู้ชมฟาร์มคนอื่นไม่แก้ข้อมูลของเจ้าของ
  // ===== นกกาน้ำ: อาหารที่จับได้จริง + ความจำ "หากินไม่ได้" (เจ้าของสั่ง 2026-12-13) =====
  const BIRD_W0 = 2, BIRD_W1 = 35;   // กรัม: ขนาดกุ้งที่นกกาน้ำจับกินได้จริง (เล็กกว่านี้ไม่คุ้ม/ใหญ่กว่านี้กลืนไม่ได้) → ลูกกุ้งที่เพิ่งปล่อย (0.01 ก.) ยังไม่ใช่อาหารของนก
  let birdFoodAt = 0, birdFoodD = 0;
  function birdFood() {   // ความหนาแน่นกุ้งขนาดกินได้ (ตัว/ตร.ม.) คำนวณซ้ำทุก 4 วินาที
    const now = Date.now(); if (now - birdFoodAt < 4000) return birdFoodD; birdFoodAt = now; const p = state.pop, c = state.cfg; let n = 0;
    if (p && p.alive > 0 && c) { for (let i = 0; i < p.n; i++) if (p.ok[i] && p.w[i] >= BIRD_W0 && p.w[i] <= BIRD_W1) n++; birdFoodD = n / Math.max(400, (c.rai || 1) * 1600); } else birdFoodD = 0;
    return birdFoodD;
  }
  window.__birdCatchP = () => (window.__spectate || state.speed > 0 ? 0.75 * (1 - Math.exp(-birdFood() / 15)) : 0);   // เกมหยุดอยู่ (speed 0) = จับกุ้งไม่ได้ ต้องกดเล่นเกมก่อน (เจ้าของสั่ง)   // โอกาสจับได้ต่อการดำ 1 ครั้ง (สูงสุด 75%): 1 ตัว/ตร.ม. ≈ 5% • 5 ≈ 22% • 15 ≈ 47% • 50 ≈ 72%
  function birdPolicy() {   // นกลงบ่อแล้วหากินไม่ได้ติดกัน 3 วัน → ไม่มา แล้วแวะมาดูใหม่ห่างกันหลายวัน (ถี่/ห่างตามปริมาณกุ้งที่จับได้)
    const c = state.cfg; if (!c || window.__spectate) return true; const bd = c.bird || (c.bird = { day: -1, vis: 0, got: 0, fails: 0, skip: -1, flock: 20 }), day = Math.floor(state.simSec / 86400);
    if (bd.flock == null) bd.flock = 20;   // นกกาน้ำทั้งเกม 20 ตัว (เก็บไว้ให้โหมดยิงปืนลดจำนวนถาวรในอนาคต) ; แต่ละรอบที่มาใช้ 1–4 ตัวสลับกัน
    if (bd.day !== day) {
      if (bd.day >= 0 && bd.vis) { if (bd.got) bd.fails = 0; else bd.fails++; if (bd.fails >= 3) { const d = birdFood(), mean = d >= 10 ? 2 : d >= 3 ? 4 : d >= 0.5 ? 7 : 12; bd.skip = day + mean + Math.floor(Math.random() * mean * 0.6); bd.fails = 0; log('🐦 นกกาน้ำหากินในบ่อไม่ได้ 3 วันติด — จะหายไปสักพัก แล้วแวะมาดูใหม่'); } }
      bd.day = day; bd.vis = 0; bd.got = 0;
    }
    return day >= bd.skip;
  }
  window.__birdKilled = (k) => { const c = state.cfg; if (!c || window.__spectate) return 20; const bd = c.bird || (c.bird = { day: -1, vis: 0, got: 0, fails: 0, skip: -1, flock: 20 }); bd.flock = Math.max(0, (bd.flock == null ? 20 : bd.flock) - k); bd.killed = (bd.killed || 0) + k; return bd.flock; };   // ยิงตาย → ลดฝูง 20 ตัวถาวร (เซฟในเกม)
  window.__birdHit = (n) => { const c = state.cfg; if (!c || window.__spectate || !n) return; const bd = c.bird || (c.bird = { day: -1, vis: 0, got: 0, fails: 0, skip: -1, flock: 20 }); bd.hits = (bd.hits || 0) + n; };   /* นับนกที่ยิงโดน (บาดเจ็บ+ตาย) สะสมในเซฟ → Ranking */
  const HEAL_SEC = 3 * 86400;   // นกที่บาดเจ็บหายดีเองหลัง 3 วันเกม (เลือดกลับเป็น 100%)
  function hurtNow() { const bd = state.cfg && state.cfg.bird; if (!bd || !bd.hurt) return []; const now = state.simSec || 0; bd.hurt = bd.hurt.filter((h) => h && typeof h === 'object' && now - h.t < HEAL_SEC); return bd.hurt.map((h) => h.i); }   // ค่าเก่าที่เป็นตัวเลขล้วน (เซฟรุ่นก่อน) ถือว่าหายแล้วและถูกล้างทิ้ง
  window.__birdWound = (idx) => { const c = state.cfg; if (!c || window.__spectate) return; const bd = c.bird || (c.bird = { day: -1, vis: 0, got: 0, fails: 0, skip: -1, flock: 20 }); bd.hurt = (bd.hurt || []).filter((h) => h && typeof h === 'object' && h.i !== idx); bd.hurt.push({ i: idx, t: state.simSec || 0 }); };   // นกที่ถูกยิงโดนตัวครั้งแรก (เลือดเหลือ 50%) จำไว้พร้อมเวลาเกมในเซฟ
  window.__birdVisit = () => { const b = state.cfg && state.cfg.bird; if (b && !window.__spectate) b.vis = 1; };
  window.__birdGot = () => { const b = state.cfg && state.cfg.bird; if (b && !window.__spectate) b.got = 1; };
  // เสียงเอฟเฟกต์ "สร้างสด" ด้วย WebAudio (ไม่ใช้ไฟล์เสียง) — เจ้าของสั่ง 2026-12-13: tick = ติ๊กนับถอยหลังระเบิด (3 วิสุดท้ายถี่/แหลมขึ้น) • boom = ระเบิด • shot = ยิงปืน ; window.__sfxOff = true ปิดเสียงทั้งหมด (ใช้ตอนทดสอบ)
  const sfx = (() => {
    let ac = null; const get = () => { if (window.__sfxOff) return null; if (!ac) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ac = new AC(); } if (ac.state === 'suspended') ac.resume().catch(() => {}); return ac; };
    const noise = (c, sec) => { const n = Math.max(1, Math.floor(c.sampleRate * sec)), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; };
    const env = (g, t, a, dec, peak) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); };
    return {
      ding() { const c = get(); if (!c) return; const t = c.currentTime;   /* เสียงข้อความแชทเข้า: 2 โน้ตสั้นๆ (เจ้าของสั่ง 2026-12-22) */
        [[880, 0], [1320, 0.11]].forEach((p) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = p[0]; env(g, t + p[1], 0.006, 0.22, 0.22); o.connect(g); g.connect(c.destination); o.start(t + p[1]); o.stop(t + p[1] + 0.3); }); },
      tick(urgent) { const c = get(); if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = urgent ? 1500 : 900; env(g, t, 0.004, 0.07, urgent ? 0.18 : 0.12); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.1); },
      boom() { const c = get(); if (!c) return; const t = c.currentTime, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator(), og = c.createGain(); n.buffer = noise(c, 1.6); f.type = 'lowpass'; f.frequency.setValueAtTime(3500, t); f.frequency.exponentialRampToValueAtTime(120, t + 1.4); env(g, t, 0.005, 1.4, 0.9); n.connect(f); f.connect(g); g.connect(c.destination); n.start(t); o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.9); env(og, t, 0.005, 1.0, 1.0); o.connect(og); og.connect(c.destination); o.start(t); o.stop(t + 1.2); },
      shot() { const c = get(); if (!c) return; const t = c.currentTime, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator(), og = c.createGain(), dl = c.createDelay(), dg = c.createGain(); n.buffer = noise(c, 0.6); f.type = 'highpass'; f.frequency.value = 900; env(g, t, 0.002, 0.28, 0.8); n.connect(f); f.connect(g); g.connect(c.destination); dl.delayTime.value = 0.13; dg.gain.value = 0.25; g.connect(dl); dl.connect(dg); dg.connect(c.destination); n.start(t); o.type = 'triangle'; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15); env(og, t, 0.002, 0.2, 0.7); o.connect(og); og.connect(c.destination); o.start(t); o.stop(t + 0.3); }
    };
  })();
  window.__sfx = sfx;
  // ปุ่ม "ไล่นก" กะพริบด้านล่างจอ ขึ้นเมื่อมีนกกาน้ำลงบ่อ (เจ้าของสั่ง 2026-12-14 — กันคนไม่รู้ว่าต้องแตะที่ตัวนก) ; แตะ = เหมือนแตะที่ตัวนก
  { const ba = $('birdAlert'); if (ba) { ba.addEventListener('click', () => { const p = window.__cmLanded; if (p && window.__onBirdTap) window.__onBirdTap(p.x, p.z); });
    setInterval(() => { const on = !!window.__cmLanded && !window.__spectate && !scope.on && $('birdPop').hidden && !document.body.classList.contains('scoped'); if (ba.hidden === on) ba.hidden = !on; }, 500); } }
  // แตะที่ตัวนก → ป๊อปอัปไล่นก 3 วิธี
  window.__onBirdTap = (bx, bz) => {
    const box = $('birdPop'); if (!box || window.__spectate) return; box.hidden = false;
    $('birdWalk').onclick = () => { box.hidden = true; toast('🚶 คนเดินวนรอบบ่อไล่นก — นกในวง 20 ม. จะบินหนี จนไม่มีนกเหลือในบ่อ'); if (window.__p3Walker) window.__p3Walker(bx, bz, 20, (n) => toast(n ? '🚶 ไล่นกบินหนี ' + n + ' ตัว' : '🚶 ไม่มีนกอยู่ในระยะ')); };
    $('birdBomb').onclick = () => { box.hidden = true; toast('💥 แตะจุดว่างบนบก (นอกบ่อ) เพื่อวางระเบิดไล่นก'); if (window.__birdPickOff) window.__birdPickOff(); window.__birdPickOff = window.__p3PickLand ? window.__p3PickLand((x, z) => { window.__birdPickOff = null; toast('⏳ ระเบิดจะดังใน 10 วินาที — รัศมี 30 ม.'); itemUse('bird_bomb', 'ระเบิดไล่นก', 'ลูก'); window.__p3Firecracker(x, z, 10, 30, (n) => toast(n ? '💥 ระเบิด! นกบินหนี ' + n + ' ตัว' : '💥 ระเบิดแล้ว ไม่มีนกอยู่ในระยะ 30 ม.')); }) : null; };
    $('birdGun').onclick = () => { box.hidden = true; scopeOpen(); };
    $('birdClose').onclick = () => { box.hidden = true; };
  };
  // โหมดกล้องเล็งปืนไล่นก (เจ้าของสั่ง: ซูมได้แต่ไม่ต้องใกล้เกินไป → ×1.5–×3) — ยิง = นกที่อยู่กลางกล้องบินหนี (ยังไม่ทำให้นกตาย ฝูง 20 ตัวเก็บไว้ให้ต่อยอด)
  const scope = { on: false, z: 2, cd: 0, openAt: 0, x: 0, y: 0, ptr: new Map(), pd: 0 };
  function scopeXY(e) { const st = $('stage'), rot = window.matchMedia && matchMedia('(orientation: portrait)').matches && !st.classList.contains('in-setup'); return rot ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY }; }   // พิกัดจอ → พิกัดในเวที (#stage หมุน 90° ตอนถือมือถือแนวตั้ง)
  function scopePos(x, y) { const st = $('stage'), W = st.clientWidth || innerWidth, H = st.clientHeight || innerHeight; scope.x = Math.max(0, Math.min(W, x)); scope.y = Math.max(0, Math.min(H, y)); const o = $('scopeOv'); o.style.setProperty('--sx', scope.x + 'px'); o.style.setProperty('--sy', scope.y + 'px'); fireSide(W, H); }
  function fireSide(W, H) { const o = $('scopeOv'), f = o.querySelector('.sc-fire'), ln = o.querySelector('.sc-lens'); if (!f || !ln) return; const hf = (ln.offsetWidth || 0) / 2 + 8, fw = f.offsetWidth || 136, fh = f.offsetHeight || 92, m = 0.11 * W, ov = (L) => scope.x + hf > L && scope.x - hf < L + fw && scope.y + hf > H / 2 - fh / 2 && scope.y - hf < H / 2 + fh / 2, oR = ov(W - m - fw), oL = ov(m); o.classList.toggle('fire-left', oR && (!oL || scope.x > W / 2)); }   // ปุ่มยิงหนีไปด้านซ้ายถ้าวงเล็งไปทับด้านขวา
  function scopeSet(z, free) { scope.z = Math.max(1.5, Math.min(6, free ? z : Math.round(z * 2) / 2)); $('scZoomT').textContent = '×' + scope.z.toFixed(1); if (window.__p3Scope) window.__p3Scope(true, scope.z); }
  function scopeOpen() { scope.on = true; scopeClear(); scope.openAt = Date.now(); document.body.classList.add('scoped'); $('scopeOv').hidden = false; { const st = $('stage'); scopePos((st.clientWidth || innerWidth) / 2, (st.clientHeight || innerHeight) / 2); } { const hn = document.querySelector('#scopeOv .sc-hint'), co = window.matchMedia && matchMedia('(pointer: coarse)').matches; if (hn) hn.textContent = co ? 'ลากนิ้วบนจอเพื่อเลื่อนวงเล็งหานก • บีบ/ขยายสองนิ้วเพื่อซูม • แล้วกดปุ่มยิงด้านขวา' : 'ขยับเมาส์เพื่อเล็ง • คลิกซ้ายเพื่อยิง • ล้อเมาส์ซูม • Esc ออก'; } scopeSet(3); toast('🔫 โหมดกล้องเล็ง — เลื่อนวงเล็งไปที่นก แล้วยิง'); }
  function scopeClear() { ['scShot', 'scMission', 'scMsg'].forEach((id) => { const e = $(id); if (e) e.classList.remove('show'); }); }   // เคลียร์ป้ายผลยิงเก่า — ไม่งั้นแอนิเมชันที่ค้างคลาส show จะเล่นซ้ำทุกครั้งที่เปิดโหมดใหม่ (display:none → แสดง)
  function scopeClose() { scope.on = false; scopeClear(); document.body.classList.remove('scoped'); scope.ptr.clear(); $('scopeOv').hidden = true; if (window.__p3Scope) window.__p3Scope(false, 1); }
  function scShot(kind) { const im = $('scShot'); im.classList.remove('show'); if (!kind) return; im.src = '/sim-assets/' + (kind === 'hit' ? 'shot-hit.png' : 'shot-miss.png'); void im.offsetWidth; im.classList.add('show'); }   // ป้ายภาพ ยิงโดนเป้า!/พลาดเป้า!
  function scMsg(text, tone) { const mi = $('scMission'); mi.classList.remove('show'); scShot(null); const m = $('scMsg'); m.className = 'sc-msg'; void m.offsetWidth; m.textContent = text; m.className = 'sc-msg ' + tone; void m.offsetWidth; m.classList.add('show'); }   // ผลยิงใหม่แทนที่ของเก่าทันที (ล้างข้อความ+ป้ายมิชชันเก่าก่อน ไม่ให้ซ้อนกัน)   // ข้อความผลการยิงกลางกล้องซูม
  function scopeFire() {
    const now = Date.now(); if (now - scope.cd < 700 || now - scope.openAt < 700) return;   // 700 มิลลิวินาทีแรกหลังเปิดโหมดไม่ยิง (กันคลิกที่ใช้เปิดโหมดกลายเป็นนัดยิง)
    scope.cd = now; sfx.shot(); itemUse('bird_ammo', 'กระสุนไล่นก', 'นัด'); const fl = $('scFlash'); fl.classList.add('on'); setTimeout(() => fl.classList.remove('on'), 90);
    const r = window.__p3Shoot ? window.__p3Shoot(!window.__spectate) : { k: 0, w: 0, s: 0, head: false }; if (r.k && window.__birdKilled) window.__birdKilled(r.k); if (window.__credit) { if (r.k) window.__credit('bird_kill', 0, { n: r.k }); if (r.w) window.__credit('bird_hit', 0, { n: r.w }); } if ((r.w || 0) + (r.k || 0) > 0 && window.__birdHit) window.__birdHit((r.w || 0) + (r.k || 0));
    scMsg('', 'miss'); $('scMsg').className = 'sc-msg';
    if (r.k) { const mi = $('scMission'); void mi.offsetWidth; mi.classList.add('show'); }
    else scShot(r.w ? 'hit' : 'miss');
    if (r.w) log('🐦 ยิงโดนนกกาน้ำ บาดเจ็บ บินหนี');
    if (r.k) log('🐦 ยิงนกกาน้ำตาย ' + r.k + ' ตัว');   // ไม่บอกจำนวนฝูงที่เหลือ (เจ้าของสั่ง — จะผูกกับไอเท็มกระสุน/ระเบิดในคลังภายหลัง)
  }
  $('scZoomIn').addEventListener('click', () => scopeSet(scope.z + 0.5)); $('scZoomOut').addEventListener('click', () => scopeSet(scope.z - 0.5)); $('scExit').addEventListener('click', scopeClose);
  window.addEventListener('keydown', (e) => { if (scope.on && (e.key === 'Escape' || e.key === 'Esc')) { e.preventDefault(); e.stopPropagation(); scopeClose(); } }, true);   // คอม: กด Esc ออกจากโหมดกล้องเล็ง (เจ้าของสั่ง)
  $('scFire').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); scopeFire(); });   // ยิงทันทีที่แตะ (ไม่รอปล่อยนิ้ว) กันกดไม่ติดบนมือถือ
  $('scFire').addEventListener('click', scopeFire);
  { const bk = $('p3Back'); if (bk) bk.addEventListener('click', () => { if (scope.on) scopeClose(); }); }
  { const cz = $('scCatch');   // คอม: วงเลนส์ตามเมาส์ + คลิกยิง + ล้อเมาส์ซูม • มือถือ: ลากนิ้วเลื่อนวงเล็ง + บีบ/ขยายสองนิ้วซูม (ปุ่มยิงอยู่ด้านขวา) — พิกัดแปลงเป็นพิกัดเวทีเสมอ
    const pdist = () => { const v = [...scope.ptr.values()]; return v.length > 1 ? Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y) : 0; };
    cz.addEventListener('pointermove', (e) => { const p = scopeXY(e);
      if (e.pointerType === 'mouse') { scopePos(p.x, p.y); return; }
      const old = scope.ptr.get(e.pointerId); if (!old) return; scope.ptr.set(e.pointerId, p);
      if (scope.ptr.size >= 2) { const d = pdist(); if (scope.pd > 0 && d > 0) scopeSet(scope.z * d / scope.pd, true); scope.pd = d; }
      else scopePos(scope.x + (p.x - old.x) * 1.4, scope.y + (p.y - old.y) * 1.4); });
    cz.addEventListener('pointerdown', (e) => { const p = scopeXY(e);
      if (e.pointerType === 'mouse') { if (e.button === 0) { scopePos(p.x, p.y); scopeFire(); } return; }
      scope.ptr.set(e.pointerId, p); scope.pd = pdist(); try { cz.setPointerCapture(e.pointerId); } catch (err) { /* ข้าม */ } });
    const up = (e) => { scope.ptr.delete(e.pointerId); scope.pd = pdist(); }; cz.addEventListener('pointerup', up); cz.addEventListener('pointercancel', up);
    cz.addEventListener('wheel', (e) => { e.preventDefault(); scopeSet(scope.z + (e.deltaY < 0 ? 0.5 : -0.5)); }, { passive: false }); }
  window.__birdEat = (k) => {
    const p = state.pop; if (window.__spectate || !(state.speed > 0) || !p || !(p.alive > 0)) return 0; let n = 0;
    for (let t = 0; t < k * 60 && n < k; t++) { const i = (Math.random() * p.n) | 0; if (!p.ok[i] || p.w[i] < BIRD_W0 || p.w[i] > BIRD_W1) continue; p.ok[i] = 0; p.alive--; p.stats.dead++; p.stats.deadEaten++; n++; }
    if (n) { window.__birdEaten = (window.__birdEaten || 0) + n; if (window.__birdEaten === n || Math.floor(window.__birdEaten / 20) !== Math.floor((window.__birdEaten - n) / 20)) log('🐦 นกกาน้ำกินกุ้งในบ่อไปแล้วรวม ' + window.__birdEaten + ' ตัว (ตั้งปิดได้ที่หลังบ้าน)'); }
    return n;
  };
  window.__simToast = (t) => toast(t);
  function loadSaved() {
    if (window.__spectate) return;
    let d = null; try { d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { d = null; }
    if (!d || d.v !== 1) return;
    if (!(d.game && d.game.cfg)) { applyForm(d.form || {}); toast('โหลดค่าที่บันทึกไว้แล้ว'); return; }
    // มีเกมที่เล่นค้างไว้ → ให้ผู้เล่นเลือก เล่นต่อ หรือ เริ่มใหม่
    const g = d.game, t = 6 * 3600 + (g.simSec || 0), hh = String(Math.floor((t % 86400) / 3600)).padStart(2, '0') + ':' + String(Math.floor((t % 3600) / 60)).padStart(2, '0');
    const money = Math.round((g.cost ? g.cost.fuelL * PRICE.diesel + g.cost.kwh * PRICE.kwh + (g.cost.feedBaht || 0) + (g.cost.otherBaht || 0) + (g.cost.plBaht || 0) + (g.cost.matBaht || 0) + (g.cost.micBaht || 0) : 0));
    $('resumeInfo').textContent = 'ฟาร์ม "' + g.cfg.name + '" • บันทึกเมื่อ ' + new Date(d.savedAt).toLocaleString('th-TH') + ' • เวลาเกม ' + hh + (t >= 86400 ? ' (+' + Math.floor(t / 86400) + ' วัน)' : '') + ' • บ่อเลี้ยงน้ำ ' + (g.water || 0).toFixed(2) + ' ม. • บ่อพักน้ำ ' + g.cfg.reservoir.level.toFixed(2) + ' ม. • ต้นทุนสะสม ' + baht(money);
    $('resumeBox').hidden = false;
    $('resumeYes').onclick = () => {
      window.__autoFs && window.__autoFs();
      applyForm(d.form || {});
      Object.assign(state, { cfg: g.cfg, started: true, stocked: !!g.stocked, water: g.water || 0, simSec: g.simSec || 0, cost: g.cost || { fuelL: 0, kwh: 0 }, pumps: g.pumps || { reservoir: null, culture: null }, speed: 0 });
      if (window.__p3Import) window.__p3Import(g.floor || null); state.pop = null; state.popSaved = g.pop || null;
      state.massSaved = g.mass || null; restoreLog(d.log); trNormalize(); ritualWatch(); paintGame(); $('resumeBox').hidden = true;
      log('โหลดเกมที่บันทึกไว้ (บันทึกเมื่อ ' + new Date(d.savedAt).toLocaleString('th-TH') + ') • เวลาหยุดอยู่ กด ▶ เพื่อเดินต่อ');
      toast('เล่นต่อจากที่บันทึกไว้');
    };
    $('resumeNew').onclick = () => { $('resumeBox').hidden = true; };
  }

  // ===== หน้าต่างลอย (Picture-in-Picture): ย่อสถานะเกมเป็นวิดีโอเล็กลอยเหนือแอปอื่น เกมเดินต่อเนื่อง =====
  const PIP_W = 480, PIP_H = 270; let pip = null, pipPrevSpeed = 1, pipIgnore = false;
  const pipSupported = () => !!(document.pictureInPictureEnabled && HTMLCanvasElement.prototype.captureStream);
  function drawGearC(ctx, cx, cy, rot, color) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.beginPath();
    for (let i = 0; i < 8; i++) for (const [a, r] of [[-11, 8], [-7, 11], [7, 11], [11, 8]]) { const t = (i * 45 + a - 90) * Math.PI / 180; ctx[i === 0 && a === -11 ? 'moveTo' : 'lineTo'](r * Math.cos(t), r * Math.sin(t)); }
    ctx.closePath(); ctx.fillStyle = '#2a2410'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = color; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, 6.3); ctx.stroke(); ctx.restore();
  }
  function drawPip(ctx) {
    const w = PIP_W, h = PIP_H, t = Date.now() / 1000, f = '"Segoe UI","Noto Sans Thai",sans-serif', c = state.cfg;
    ctx.fillStyle = '#0b0f1e'; ctx.fillRect(0, 0, w, h); ctx.textBaseline = 'top';
    ctx.fillStyle = '#22d3ee'; ctx.font = 'bold 20px ' + f; ctx.fillText('🦐 ' + (c ? c.name : 'ฟาร์มกุ้งจำลอง'), 14, 10);
    if (!c) { ctx.fillStyle = '#8d98c4'; ctx.font = '16px ' + f; ctx.fillText('ยังไม่ได้เริ่มเกม', 14, 50); return; }
    const ck = clockText();
    ctx.fillStyle = '#e8ecff'; ctx.font = 'bold 16px ' + f; ctx.fillText(ck.hhmm + (ck.day ? ' (+' + ck.day + ' วัน)' : '') + '    ' + (state.speed ? '▶ ×' + state.speed : '⏸ หยุดเวลา'), 14, 40);
    const bar = (y, label, val, max, color, tick) => {
      ctx.fillStyle = '#8d98c4'; ctx.font = '13px ' + f; ctx.fillText(label, 14, y);
      ctx.fillStyle = '#27345c'; ctx.fillRect(14, y + 18, w - 28, 10); ctx.fillStyle = color; ctx.fillRect(14, y + 18, (w - 28) * Math.min(1, Math.max(0, val / max)), 10);
      if (tick) { ctx.fillStyle = '#fbbf24'; ctx.fillRect(14 + (w - 28) * tick / max - 1, y + 15, 3, 16); }
    };
    bar(70, '② บ่อพัก น้ำ ' + c.reservoir.level.toFixed(2) + ' / 3.0 ม.', c.reservoir.level, 3, '#22d3ee');
    bar(112, '③ บ่อเลี้ยง น้ำ ' + state.water.toFixed(2) + ' / 3.0 ม. (เป้า ' + c.level.toFixed(1) + ')', state.water, 3, '#a78bfa', c.level);
    let y = 158; ctx.font = '14px ' + f;
    ['reservoir', 'culture'].forEach((k) => {
      const p = state.pumps[k]; if (!p) return; const eq = eqOf(p.mode, p.idx);
      drawGearC(ctx, 26, y + 9, state.speed ? t * 4 * Math.min(3, 1 + Math.log10(state.speed)) : 0, '#fbbf24');
      ctx.fillStyle = '#fbbf24'; ctx.fillText('สูบเข้า ' + PNAME[k] + ' • ' + eq.label + ' • +' + (eq.q / pondArea(k) * 100).toFixed(0) + ' ซม./ชม.', 46, y); y += 26;
    });
    if (y === 158) { ctx.fillStyle = '#8d98c4'; ctx.fillText('ไม่มีปั๊มทำงาน', 14, y); }
    ctx.fillStyle = '#34d399'; ctx.font = 'bold 15px ' + f; ctx.fillText('ต้นทุนอาหาร/น้ำมัน/ไฟสะสม ' + baht(state.cost.fuelL * PRICE.diesel + state.cost.kwh * PRICE.kwh + (state.cost.feedBaht || 0)), 14, h - 28);
  }
  function cleanupPip() {
    if (pip) { clearInterval(pip.timer); try { pip.video.pause(); pip.video.srcObject = null; pip.video.remove(); } catch (e) { /* ข้าม */ } pip = null; }
    $('pipBtn').textContent = '📺 ย่อ';
  }
  async function togglePip() {
    if (document.pictureInPictureElement) { try { await document.exitPictureInPicture(); } catch (e) { /* ข้าม */ } cleanupPip(); return; }
    if (!pipSupported()) { toast('เครื่องนี้เปิดหน้าต่างลอยไม่ได้ — ใช้ Chrome/Edge (ไม่ใช่เบราว์เซอร์ในไลน์) และเปิดสิทธิ์ "ภาพซ้อนภาพ" ในตั้งค่ามือถือ'); return; }
    try {
      const canvas = document.createElement('canvas'); canvas.width = PIP_W; canvas.height = PIP_H;
      const ctx = canvas.getContext('2d'), video = document.createElement('video');
      video.muted = true; video.playsInline = true; video.autoplay = true; video.srcObject = canvas.captureStream(10);
      Object.assign(video.style, { position: 'fixed', left: '0', top: '0', width: '2px', height: '2px', opacity: '0.01', pointerEvents: 'none' });
      document.body.appendChild(video); drawPip(ctx);
      pip = { video, timer: setInterval(() => drawPip(ctx), 100) };
      await video.play(); await video.requestPictureInPicture();
      video.addEventListener('leavepictureinpicture', cleanupPip, { once: true });
      // ปุ่มเล่น/หยุดบนหน้าต่างลอย = หยุด/เดินเวลาเกม (วิดีโอยังเล่นต่อเพื่อให้ภาพยังอัปเดต)
      video.addEventListener('pause', () => {
        if (!pip || pipIgnore) return;
        if (state.speed) { pipPrevSpeed = state.speed; setSpeed(0); } else setSpeed(pipPrevSpeed || 1);
        pipIgnore = true; video.play().catch(() => {}).then(() => { pipIgnore = false; });
      });
      $('pipBtn').textContent = '↩️ กลับ';
      toast('ย่อเป็นหน้าต่างลอยแล้ว — เกมเดินต่อเนื่อง • ปุ่มเล่น/หยุดบนหน้าต่างลอย = หยุด/เดินเวลาเกม');
    } catch (e) { cleanupPip(); toast('เปิดหน้าต่างลอยไม่ได้: ' + (e && e.message ? e.message : e)); }
  }
  $('pipBtn').addEventListener('click', togglePip);

  // ===== คลังอุปกรณ์ฟาร์ม (ภาพจาก public/sim-assets • ตัวเลขอ้างอิงตาราง PUMPS) =====
  const CATS = { all: 'ทั้งหมด', air: '💨 ให้อากาศ', pump: '🚰 สูบน้ำ', feed: '🍤 ให้อาหาร', pond: '🏞️ บ่อ/ระบบน้ำ', shrimp: '🦐 กุ้ง', item: '🎒 ไอเท็ม' };   // ไอเท็มอยู่ท้ายสุด (เจ้าของสั่ง 2026-12-14)
  const pumpSpec = (list) => list.map((p) => p.label + ': ~' + p.q + ' ม³/ชม. • ' + (p.lph ? p.lph + ' ล./ชม. (' + p.hp + ' แรงม้า)' : p.kw + ' kW')).join('  |  ');
  const ITEMS = [
    { cat: 'item', priceKey: 'bird_ammo', unit: 'นัด', img: 'water-gun.png', name: 'กระสุนไล่นก', d: 'ใช้กับปืนไล่นกในโหมดกล้องเล็ง (แตะที่ตัวนก → ยิงปืนไล่) — หักทุกครั้งที่ยิง', s: '', on: true },
    { cat: 'item', priceKey: 'bird_bomb', unit: 'ลูก', img: 'bomb_mark.png', name: 'ระเบิดไล่นก', d: 'วางบนบกนอกบ่อ นับถอยหลัง 10 วินาที แล้วระเบิดไล่นกในรัศมี 30 เมตร — หักทุกครั้งที่วาง', s: '', on: true },
    { cat: 'air', add: 'aerator', img: 'eq-aerator.png', name: 'เครื่องตีน้ำใบพัด', d: 'ตีผิวน้ำให้ออกซิเจนละลายและทำให้น้ำหมุนเวียน ลอยอยู่กลางบ่อ', s: 'ทั่วไป: ไฟฟ้า ~2–5 HP หรือดีเซล ~7.5–16 HP • เกมวางให้ 2 ตัว/ไร่ (สูงสุด 10)', on: true },
    // เครื่องตีน้ำ 3 แบบใหม่ (paddle4 / arm / spiron — เจ้าของสั่งเพิ่ม 2026-12-09) ใช้ในเกมจริงแล้ว: วางในบ่อได้ผ่าน addEquip('aerator', model) • กำลังไฟ/ช่วงแขน/จุดพ่นน้ำ ดู AER_MODELS ใน sim.js และ AERM/aerEmitters ใน pond3d.js
    { cat: 'air', add: 'aerator', model: 'paddle4', img: 'eq-aerator4.png', name: 'เครื่องตีน้ำ 4 ใบพัด (ไฟ 3 เฟส 380V)', d: 'กังหันตีน้ำลอยน้ำ 4 ใบพัด ทุ่นพลาสติกสีฟ้า 2 ลูก โครงสแตนเลส ใบพัดพลาสติกสีเขียว 2 ชุดต่อด้าน — รุ่นสำหรับฟาร์มที่เดินระบบไฟโรงงาน', s: 'ข้อมูลจากสินค้าจริง: มอเตอร์ 2 แรงม้า • ไฟ 3 เฟส 380V • ราคาอ้างอิงร้านออนไลน์ ~15,000 บาท (สินค้าใหม่ ธ.ค. 2569) • ใช้ในเกมแล้ว — ไฟ ≈1.5 kW ที่ 100 รอบ เลือกรอบ 60–120 ได้ • ออกซิเจนเติมตามกำลังไฟ (เทียบเครื่องใบพัดเดิม 2.2 kW)', on: true },
    { cat: 'air', add: 'aerator', model: 'arm', img: 'eq-aerator-arm.png', name: 'เครื่องตีน้ำแบบต่อแขน (แท่นเครื่อง + แขน 6 ม.)', d: 'แท่นเครื่องมอเตอร์ลอยน้ำ พร้อมแขนใบพัดตีน้ำยาว 6 เมตร (ใบพัด 6 ชุด) ปลายแขนมีหน้าแปลนต่อแขนเพิ่มได้ — เหมาะบ่อใหญ่', s: 'กติกาในเกม: เริ่มต้น 1 แท่น + แขน 6 ม. • ต่อแขนเพิ่มได้ช่วงละ 6 ม. • กินไฟเท่าเครื่องตีน้ำใบพัดเดิม (3 แรงม้า ~2.2 kW) • เลือกรอบ/นาทีได้เหมือนเดิม • ใช้ในเกมแล้ว — ต่อแขน/ลดแขนได้ในการ์ดอุปกรณ์ • ออกซิเจนรวมตามกำลังไฟ (คงที่) แต่น้ำถูกตีกระจายกว้างขึ้นเมื่อแขนยาวขึ้น', on: true },
    { cat: 'air', add: 'aerator', model: 'spiron', img: 'eq-aerator-spiron.png', name: 'เครื่องตีน้ำแบบสไปล่อน (แท่นเครื่อง + ชุดสไปล่อน 2 อัน)', d: 'แท่นเครื่องมอเตอร์ลอยน้ำ พร้อมชุดสไปล่อน 2 ชุด — ดุมทรงกระบอกที่มีท่อ PVC/PE ยื่นออกรอบแกนเหมือนหนาม หมุนตีและแทงน้ำให้ออกซิเจนละลาย ทุ่นพลาสติกสีเขียว ขาตั้งสีฟ้า', s: 'ข้อมูลจากการใช้งานจริงในฟาร์ม: 1 แท่นเครื่อง + สไปล่อน 2 ชุด • วัสดุ PVC หรือ PE • ใช้ในเกมแล้ว — กำลังไฟ 2.2 kW เป็นค่าประมาณ (รอข้อมูลจริง) • ออกซิเจนเติมตามกำลังไฟ', on: true },
    { cat: 'item', add: 'streetlight', on: true, img: 'eq-streetlight.png', name: 'เสาไฟถนน LED 150W (สูง 6 ม.)', d: 'ให้แสงสว่างรอบเสาตอนกลางคืน ตั้ง Auto/เปิด/ปิดได้ — วางบนพื้นราบที่ไหนก็ได้', s: 'ราคา 1,500 บาท/ต้น • 150 W • ซื้อครั้งเดียว เก็บเข้าคลัง/ย้ายได้' },
    { cat: 'item', own: 'shed', img: 'item-shed.png', name: 'โรงคัดกุ้ง', d: 'โรงคัดกุ้งหลังคาเหล็ก มีป้ายชื่อฟาร์ม + รูปโปรไฟล์ แตะที่โรงเพื่อเปิด/ปิดไฟ ย้าย หรือหมุน 4 ทิศได้', s: 'มีอยู่ในเกมแล้วทุกฟาร์ม • ไฟโรง 200 W ค่าไฟคิดตามเวลาที่เปิดจริง • ไว้ใช้ตอนจับกุ้ง', on: true },
    { cat: 'item', own: 'warehouse', img: 'item-warehouse.png', name: 'โกดังอาหารกุ้ง', d: 'โกดังเก็บอาหารกุ้ง แตะที่โกดังเพื่อเปิดหน้าต่างอาหารกุ้ง (เลือกอาหาร หว่านเรือ/มือ ตั้ง Auto feed) ย้าย หรือหมุน 4 ทิศได้', s: 'มีอยู่ในเกมแล้วทุกฟาร์ม', on: true },
    { cat: 'item', own: 'veh', img: 'item-pickup.png', name: 'รถกระบะใช้งานในฟาร์ม', d: 'รถกระบะจอดข้างโรงคัด แตะเพื่อขับ (โหมดขับรถ) ลงจากรถแล้วรถจอดตรงที่ลง', s: 'มีอยู่ในเกมแล้ว • ขับเล่นรอบฟาร์ม', on: true },
    { cat: 'item', own: 'veh', tag: 'มาตอนจับกุ้ง', img: 'item-truck10.png', name: 'รถ 10 ล้อ ห้องเย็น', d: 'รถบรรทุกห้องเย็น 10 ล้อ ไว้ขนกุ้ง มาเฉพาะตอนจับกุ้ง', s: 'ใช้ในโหมดจับกุ้ง', on: true },
    { cat: 'item', own: 'veh', tag: 'มาตอนจับกุ้ง', img: 'item-truck6.png', name: 'รถ 6 ล้อ ห้องเย็น', d: 'รถบรรทุกห้องเย็น 6 ล้อ มาเฉพาะตอนจับกุ้ง', s: 'ใช้ในโหมดจับกุ้ง', on: true },
    { cat: 'item', own: 'veh', tag: 'มาตอนจับกุ้ง', img: 'item-teampickup.png', name: 'รถกระบะทีมลาก (ตอนจับกุ้ง)', d: 'รถกระบะมีคอกท้าย เป็นรถของทีมลากตอนจับกุ้ง มาตอนจับกุ้ง (หน้าที่ในขั้นตอนจับกุ้งจะเพิ่มในโหมดจับกุ้ง)', s: 'ใช้ในโหมดจับกุ้ง', on: true },
    { cat: 'item', own: 'veh', tag: 'มาตอนจับกุ้ง', img: 'item-teamtruck.png', name: 'รถ 6 ล้อมีคอก (ทีมงานคัดกุ้ง)', d: 'รถ 6 ล้อมีคอก เป็นรถของทีมงานคัดกุ้ง มาเฉพาะตอนจับกุ้ง (หน้าที่ในขั้นตอนจับกุ้งจะเพิ่มในโหมดจับกุ้ง)', s: 'ใช้ในโหมดจับกุ้ง', on: true },
    { cat: 'item', own: 'veh', img: 'item-tractor.png', name: 'รถไถ', d: 'รถไถสำหรับงานฟาร์ม แตะเพื่อขับ และใช้ลากรถคันอื่นได้ (เข้าใกล้หน้า/ท้ายรถแล้วกด "ลากรถ")', s: 'มีอยู่ในเกมแล้ว • ขับเล่นรอบฟาร์ม', on: true },
    { cat: 'item', tag: 'ใช้ตอนลากกุ้ง', img: 'item-netfloat.png', name: 'ทุ่นอวน', d: 'ทุ่นลอยสีเหลืองติดไปกับอวน ดูบนผิวน้ำได้ว่าลากไปถึงช่วงไหนของบ่อแล้ว', s: 'ขึ้นในบ่อเองตอนทีมงานลากอวน', on: true },
    { cat: 'item', hm: true, tag: 'อุปกรณ์จับกุ้ง', img: 'item-barrel.png', name: 'ถัง 200 ลิตร (ขนกุ้ง)', d: 'ถังพลาสติก 200 ลิตร วางท้ายรถฟาร์ม ไปรับกุ้งที่ขอบบ่อ เที่ยวละ 1–6 ใบ', s: 'บรรจุกุ้งได้ 150 กก./ใบ • ใช้ในโหมดจับกุ้ง', on: true },
    { cat: 'item', hm: true, tag: 'อุปกรณ์จับกุ้ง', img: 'item-icetub.png', name: 'ถังน็อคน้ำเย็น (โรงคัด)', d: 'ถังใหญ่ที่โรงคัด เทกุ้งลงน็อคน้ำเย็น รอนำไปคัด', s: 'บรรจุกุ้งได้ 300 กก./ใบ • ใช้ในโหมดจับกุ้ง', on: true },
    { cat: 'item', hm: true, tag: 'อุปกรณ์จับกุ้ง', img: 'item-basket.png', name: 'ตะกร้าคัดกุ้ง', d: 'ตะกร้าใส่กุ้งที่คัดแล้ว วางรอชั่งน้ำหนัก', s: 'ใช้ในโหมดจับกุ้ง', on: true },
    { cat: 'item', hm: true, tag: 'อุปกรณ์จับกุ้ง', img: 'item-rack.png', name: 'ชั้นวางตะกร้า', d: 'โครงวางตะกร้า ส่วนล่างวางตะกร้ารอชั่ง', s: 'ใช้ในโหมดจับกุ้ง', on: true },
    { cat: 'item', tag: 'ขนส่งลูกกุ้งก้ามกราม', img: 'item-prawntruck.png', name: 'รถกระบะขนลูกกุ้งก้ามกราม', d: 'รถกระบะหลังคาเปิดบรรทุกถังพลาสติกสีฟ้าเรียงเต็มกระบะ มีเครื่องปั๊มลมติดท้ายห้องโดยสารต่อสายอากาศลงทุกถัง ให้ออกซิเจนลูกกุ้งระหว่างเดินทาง', s: 'ภาพไอเท็มจากเจ้าของ • ยังไม่เปิดใช้ในเกม', on: false },
    { cat: 'item', tag: 'ขนส่งลูกกุ้งก้ามกราม', img: 'item-prawntruck-open.png', name: 'รถขนลูกกุ้งก้ามกราม (เปิดฝาท้าย)', d: 'ภาพตอนเปิดฝาท้ายกระบะ ไว้ใช้ตอนเทลูกกุ้งลงบ่อ', s: 'ภาพไอเท็มจากเจ้าของ • ยังไม่เปิดใช้ในเกม', on: false },
    { cat: 'item', tag: 'ขนส่งลูกกุ้งก้ามกราม', img: 'item-prawntank.png', name: 'ถังขนลูกกุ้งก้ามกราม', d: 'ถังพลาสติกสีฟ้าเจาะช่องด้านบนสำหรับใส่ลูกกุ้ง มีสายอากาศใส่ลงในน้ำเพื่อเติมออกซิเจนระหว่างขนส่ง', s: 'ภาพไอเท็มจากเจ้าของ • ยังไม่เปิดใช้ในเกม', on: false },
    { cat: 'air', add: 'blower', on: true, img: 'eq-blower.png', name: 'รูทส์โบลเวอร์ (เครื่องเป่าลม)', d: 'เป่าลมผ่านท่อกระจายอากาศใต้น้ำ เติมออกซิเจนทั่วบ่อ', s: 'ยังไม่กำหนดตัวเลขกำลัง/ประสิทธิภาพ • ยังไม่เปิดใช้ในเกม', on: false },
    { cat: 'pump', add: 'pump_d', img: 'eq-pump-engine.png', name: 'เครื่องสูบน้ำเครื่องยนต์ดีเซล', d: 'สูบน้ำเข้าบ่อพัก/บ่อเลี้ยง ปริมาณมาก', s: pumpSpec(PUMPS.engine), on: true },
    { cat: 'pump', add: 'pump_e', img: 'eq-pump-electric.png', name: 'ปั๊มน้ำมอเตอร์ไฟฟ้า', d: 'สูบน้ำเข้าบ่อ ใช้ไฟฟ้า เสียงเบากว่า ต้นทุนต่อลูกบาศก์เมตรถูกกว่า', s: pumpSpec(PUMPS.electric), on: true },
    { cat: 'pump', add: 'subpump', img: 'eq-pump-drain.png', name: 'ปั๊มแช่สูบน้ำออก', d: 'สูบน้ำออกจากบ่อ ระบายน้ำทิ้ง', s: 'ใช้ในเกมแล้ว — ต้องจมน้ำ ส่งน้ำไปบ่อน้ำทิ้ง', on: true },
    { cat: 'pump', add: 'sludgepump', img: 'eq-pump-sludge.png', name: 'ปั๊มดูดเลน', d: 'ดูดตะกอนเลนก้นบ่อออก (ทำให้ระดับน้ำลดลงตามน้ำที่ดูดออก)', s: 'ใช้ในเกมแล้ว — ต้องจมน้ำ ลดตะกอนก้นบ่อ', on: true },
    { cat: 'feed', add: 'feeder', model: 'float', img: 'eq-feeder-float.png', name: 'เครื่องหว่านอาหารลอยน้ำ (ถัง 100 กก.)', d: 'ถังสแตนเลสบนโครงอลูมิเนียม ลอยด้วยทุนพลาสติก 3 ลูก หว่านอาหารเป็นวงรอบตัวเครื่อง ตั้งเวลา/รัศมี/ปริมาณได้เหมือนเครื่องเดิม', s: 'ใช้ในเกมแล้ว — วางลอยในบ่อเลี้ยง จุอาหาร 100 กก. (ตัวเลขความจุเจ้าของกำหนด)', on: true },
    { hidden: true, cat: 'feed', add: 'feeder', img: 'eq-autofeeder.png', name: 'เครื่องให้อาหารอัตโนมัติ', d: 'ถังอาหารพร้อมจานสาดอาหาร ตั้งเวลาให้อาหารเองได้', s: 'ใช้ในเกมแล้ว — วางบนคันบ่อ เติมอาหารเอง', on: true },
    { cat: 'pond', add: 'ntu', img: 'item-ntu.png', name: 'เครื่องวัดความขุ่น (NTU)', d: 'หย่อนลงบ่อเลี้ยง มีธง NTU บอกตำแหน่ง แตะที่ธงดูค่าความขุ่นตรงจุดนั้น', s: 'วางได้ 3 เครื่องต่อบ่อ • ช่องค่าน้ำแสดงค่าเฉลี่ยของทุกเครื่อง', on: true },
    { cat: 'feed', add: 'tray', img: 'eq-feedtray.png', name: 'ถาดเช็คอาหาร (ยอ)', d: 'วางก้นบ่อ ดูว่ากุ้งกินอาหารหมดไหม ใช้ปรับปริมาณอาหาร', s: 'วางเองได้ในบ่อเลี้ยง (ใช้งานจริงเมื่อปล่อยกุ้ง)', on: true },
    { cat: 'feed', img: 'eq-platform.png', name: 'แท่นให้อาหาร + สะพาน', d: 'แท่นยื่นจากคันบ่อ ใช้เดินไปให้อาหาร/เก็บตัวอย่าง', s: 'แสดงในบ่อฝั่งขวา', on: true },
    { cat: 'feed', img: 'eq-bridge.png', name: 'สะพานให้อาหารแบบยาว', d: 'สะพานเหล็กตะแกรงพาดยาวกลางบ่อ', s: 'สะพานเหล็กตะแกรงพาดยาว • ยังไม่เปิดใช้ในเกม (ตอนนี้ใช้สะพานของแท่นให้อาหาร)', on: false },
    { cat: 'pond', img: 'eq-drain.png', name: 'ท่อระบายกลางบ่อ', d: 'ท่อระบายน้ำ/เลนที่จุดลึกสุดกลางบ่อ', s: 'แสดงกลางบ่อ', on: true },
    { cat: 'pond', img: 'eq-inlet-pipe.png', name: 'ท่อน้ำเข้า', d: 'ท่อเหล็กพาดข้ามคันเทน้ำลงบ่อ น้ำไหลลงเมื่อกำลังสูบเข้าบ่อเลี้ยง', s: 'แสดงมุมซ้ายบน', on: true },
    { cat: 'pond', img: 'eq-tank.png', name: 'ถังกลมสีฟ้า', d: 'ถังพักน้ำ/ถังเก็บ ริมคันบ่อ', s: 'ตกแต่ง (ยังไม่มีหน้าที่ในเกม)', on: true },
    { cat: 'shrimp', img: 'shrimp-top.png', name: 'กุ้งขาวแวนนาไม', d: 'กุ้งหลักของเกม เลี้ยงบ่อดิน/ผ้า PE ความเค็ม 0–30 ppt', s: 'แสดงในบ่อเมื่อปล่อยกุ้ง', on: true },
    { cat: 'shrimp', img: 'shrimp-tiger-top.png', name: 'กุ้งกุลาดำ', d: 'ตัวเลือกรูปแบบการเลี้ยง ลำตัวลายแถบสีเข้ม', s: 'แสดงในบ่อเมื่อเลือกเลี้ยงกุลาดำและปล่อยกุ้ง', on: true },
    { cat: 'shrimp', img: 'shrimp-giant-prawn-top.png', name: 'กุ้งก้ามกราม', d: 'เลี้ยงผสมกับกุ้งขาวในบ่อดิน ความเค็ม 0 ขนาด 3–5 ไร่', s: 'แสดงในบ่อเมื่อเลือกกุ้งขาวผสมก้ามกรามและปล่อยกุ้ง (สัดส่วนภาพ ขาว 2 : ก้ามกราม 1 — สัดส่วนจริงรอกำหนด)', on: true },
    { cat: 'shrimp', img: 'shrimp-side.png', name: 'กุ้งขาว (มุมข้าง)', d: 'ภาพมุมข้างสำหรับหน้าจอสถานะกุ้ง/ตรวจสุขภาพ', s: 'ยังไม่เปิดใช้ในเกม', on: false },
    { cat: 'shrimp', img: 'pl-cluster.png', name: 'ลูกกุ้ง (PL) เป็นกลุ่ม', d: 'ภาพสำหรับขั้นตอนปล่อยลูกกุ้ง', s: 'ยังไม่เปิดใช้ในเกม', on: false },
  ];
  let catSel = 'all';
  function showCatDetail(it, im, d, sp, tag) {
    $('cdTitle').textContent = it.name; const ib = $('cdImg'); ib.textContent = ''; const src = im.querySelector('img'); if (src) { const i2 = document.createElement('img'); i2.alt = it.name; i2.src = src.src; ib.appendChild(i2); }
    $('cdDesc').textContent = d.textContent; $('cdSpec').textContent = sp.textContent; $('cdTag').textContent = tag.textContent; $('cdTag').className = tag.className; $('catDetail').hidden = false;
  }
  function renderCatalog() {
    const tabs = $('catTabs'); tabs.textContent = '';
    const resMode = window.__pondMode === 'reservoir'; if (resMode && catSel !== 'all' && catSel !== 'air' && catSel !== 'pump') catSel = 'all';   /* โหมดบ่อพัก: ไม่มีเครื่องมือเลี้ยง เหลือเฉพาะเครื่องตีน้ำ (เจ้าของสั่ง 2026-12-15) */
    Object.keys(CATS).filter((k) => !resMode || k === 'all' || k === 'air' || k === 'pump').forEach((k) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = CATS[k]; b.className = k === catSel ? 'on' : ''; b.addEventListener('click', () => { catSel = k; renderCatalog(); }); tabs.appendChild(b); });
    const grid = $('catGrid'); grid.textContent = '';
    ITEMS.filter((it) => !it.hidden && (!hvStarted() || it.add === 'streetlight') && (!it.hm || window.__harvestModeOn) && (it.add !== 'ntu' || extraParamsOk()) && (catSel === 'all' || it.cat === catSel) && (resMode ? (it.add === 'aerator' || it.add === 'pump_rc') : !it.resOnly)).map((it, i) => ({ it, i })).sort((a, b) => ((a.it.cat === 'item') - (b.it.cat === 'item')) || (a.i - b.i)).map((x) => x.it).forEach((it) => {   // หน้า "ทั้งหมด": ไอเท็มไปท้ายสุด เริ่มด้วยอุปกรณ์ตีน้ำ
      const c = document.createElement('div'); c.className = 'cat-item';
      const im = document.createElement('div'); im.className = 'ci-img';
      const i = document.createElement('img'); i.alt = it.name; i.loading = 'lazy'; i.src = assetSrc(it.img);
      i.onerror = () => { if (window.ASSET_BASE && i.src.indexOf(window.ASSET_BASE) === 0) { i.onerror = () => { im.textContent = '🖼️ ภาพกำลังมา'; }; i.src = '/sim-assets/' + it.img; return; } im.textContent = '🖼️ ภาพกำลังมา'; }; im.appendChild(i);
      const t = document.createElement('b'); t.textContent = it.name; t.title = it.name;
      const d = document.createElement('div'); d.className = 'ci-d'; d.textContent = it.d;
      const sp = document.createElement('div'); sp.className = 'ci-s'; sp.textContent = it.priceKey ? (Number(ITEMP[it.priceKey]) > 0 ? 'ราคา ' + Number(ITEMP[it.priceKey]).toLocaleString('en') + ' บาท/' + it.unit : 'ใช้ฟรี (ช่วงเปิดตัว) — ต่อไปจะต้องซื้อ') : it.s;
      const tag = document.createElement('span'); tag.className = 'ci-tag' + (it.on ? '' : ' soon'); tag.textContent = it.tag ? it.tag : it.own ? '✔ มีอยู่ในเกมแล้ว' : it.on ? 'ใช้ในเกมแล้ว' : 'เร็วๆ นี้';
      // การ์ดสั้น: รูป + ชื่อ 1 บรรทัด + ป้ายสถานะ ; รายละเอียด (คำอธิบาย/สเปก) เปิดเป็นป๊อปอัพ (เจ้าของสั่ง 2026-12-10)
      const ib = document.createElement('button'); ib.type = 'button'; ib.className = 'btn small ghost ci-info'; ib.textContent = 'ℹ️ รายละเอียด'; ib.addEventListener('click', () => showCatDetail(it, im, d, sp, tag));
      c.append(im, t, tag, ib);
      if (it.add) { const ab = document.createElement('button'); ab.type = 'button'; ab.className = 'btn small ci-add'; ab.textContent = EQ_KINDS[it.add].ground ? '➕ วางในฟาร์ม' : (resMode ? '➕ วางลงบ่อพัก' : '➕ วางลงบ่อเลี้ยง'); ab.addEventListener('click', () => addEquip(it.add, it.model)); c.appendChild(ab); }
      if (it.own === 'shed' || it.own === 'warehouse') { const gb = document.createElement('button'); gb.type = 'button'; gb.className = 'btn small ci-add'; gb.textContent = '📍 ไปดูในฟาร์ม'; gb.addEventListener('click', () => { $('catalogBox').hidden = true; if (window.__openPond3d) window.__openPond3d(); setTimeout(() => { if (!(window.__p3FocusSpot && window.__p3FocusSpot(it.own))) toast('ยังโหลดฉากไม่เสร็จ ลองอีกครั้งครับ'); }, 400); }); c.appendChild(gb); }   // ของที่มีอยู่แล้ว: ปุ่มพากล้องไปดู
      grid.appendChild(c);
    });
  }
  $('catBtn').addEventListener('click', () => {
    renderCatalog(); $('catalogBox').hidden = false;
    // เปิดคลังแล้วมีการ์ดกระพริบ (ไกด์แนะนำ) → เลื่อนไปที่การ์ดนั้นให้เลย ไม่ต้องไล่หาเอง (เจ้าของสั่ง 2026-12-14) ; ถ้าอยู่แท็บหมวดอื่นแล้วการ์ดไม่โผล่ → สลับไป "ทั้งหมด" ก่อน
    const goBlink = () => { if (window.__guideTick) window.__guideTick(); return document.querySelector('#catGrid .cat-item.guide-blink'); };
    let t = goBlink(); if (!t && catSel !== 'all') { catSel = 'all'; renderCatalog(); t = goBlink(); }
    if (t) setTimeout(() => { try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { t.scrollIntoView(); } }, 60);
  });
  $('catClose').addEventListener('click', () => { $('catalogBox').hidden = true; });
  $('tipClose').addEventListener('click', () => { $('tipBox').hidden = true; }); $('tipBox').addEventListener('click', (e) => { if (e.target === $('tipBox')) $('tipBox').hidden = true; });
  $('cdClose').addEventListener('click', () => { $('catDetail').hidden = true; }); $('catDetail').addEventListener('click', (e) => { if (e.target === $('catDetail')) $('catDetail').hidden = true; });
  $('catalogBox').addEventListener('click', (e) => { if (e.target === $('catalogBox')) $('catalogBox').hidden = true; });

  // ===== บันทึก/เหตุการณ์ (เป็นปุ่ม + หน้าต่าง ลดพื้นที่หน้าจอ) =====
  $('specLogBtn').addEventListener('click', () => { $('logBox').hidden = false; });
  $('logBtn').addEventListener('click', () => { $('logBox').hidden = false; $('logBtn').classList.remove('new'); });
  $('logClose').addEventListener('click', () => { $('logBox').hidden = true; });
  $('logBox').addEventListener('click', (e) => { if (e.target === $('logBox')) $('logBox').hidden = true; });

  // ===== สิ่งมีชีวิตในน้ำ: ปุ่มขวาล่าง → เมนูเลือกกลุ่ม → หน้าต่างรายละเอียด (ชนิด/ปริมาณ + กราฟ) =====
  const BIO = {
    plankton: { title: '🌿 แพลงก์ตอน', secs: [
      { h: 'แพลงก์ตอนพืช', rows: [['ไดอะตอม', 'เซลล์/มล.'], ['สาหร่ายเขียว', 'เซลล์/มล.'], ['สาหร่ายเขียวแกมน้ำเงิน (ไซยาโนแบคทีเรีย)', 'เซลล์/มล.'], ['ไดโนแฟลเจลเลต', 'เซลล์/มล.']] },
      { h: 'แพลงก์ตอนสัตว์', rows: [['โคพีพอด', 'ตัว/ล.'], ['โรติเฟอร์', 'ตัว/ล.']] }] },
    benthos: { title: '🐚 สัตว์หน้าดิน', secs: [
      { h: 'สัตว์หน้าดินในโคลนก้นบ่อ', rows: [['หนอนทะเล (โพลีคีท)', 'ตัว/ตร.ม.'], ['หอยและตัวอ่อนหอย', 'ตัว/ตร.ม.'], ['ไส้เดือนน้ำและตัวอ่อนแมลง', 'ตัว/ตร.ม.']] }] },
    bacteria: { title: '🧫 แบคทีเรีย', secs: [
      { h: 'แบคทีเรียที่เป็นประโยชน์', rows: [['บาซิลลัส (ย่อยของเสีย)', 'CFU/มล.'], ['ไนตริไฟเออร์ (ย่อยแอมโมเนีย/ไนไตรท์)', 'CFU/มล.']] },
      { h: 'แบคทีเรียก่อโรค', rows: [['วิบริโอ (Vibrio)', 'CFU/มล.'], ['วิบริโอก่อโรคตายด่วน (EMS/AHPND)', 'CFU/มล.']] }] },
  };
  // เนื้อหา "เพิ่มเติม" ของแต่ละหัวข้อในแผงสิ่งมีชีวิต (เจ้าของจะส่งเนื้อหามาเพิ่มภายหลัง): คีย์ = ชื่อแถว เช่น 'ไดอะตอม' ; ไม่แสดงข้อความอธิบายที่มาจากโมดูลอีกต่อไป (เจ้าของสั่ง 2026-12-10) ; ตัวพารามิเตอร์ tip ของ bioRow ใช้แค่เป็นตัวบอกว่าแถวนี้มีปุ่ม
  const BIO_INFO = {};
  function bioRow(name, vText, frac, alt, tip) {
    const r = document.createElement('div'); r.className = 'bio-row' + (alt ? ' alt' : '');
    const h = document.createElement('div'); h.className = 'br-h'; const b = document.createElement('b'); b.textContent = name; const v = document.createElement('span'); v.textContent = vText;
    const nm = document.createElement('span'); nm.className = 'br-nm'; nm.appendChild(b);
    if (tip) { const mb = document.createElement('button'); mb.type = 'button'; mb.className = 'btn small ghost br-more'; mb.textContent = 'ℹ️ เพิ่มเติม'; mb.addEventListener('click', () => { $('tipTitle').textContent = name; $('tipVal').textContent = vText; $('tipTxt').textContent = BIO_INFO[name] || 'ข้อมูลเพิ่มเติมของหัวข้อนี้กำลังจัดทำ — จะอัปเดตเร็วๆ นี้'; $('tipBox').hidden = false; }); nm.appendChild(mb); }   /* ข้อความอธิบายใต้แถบ → ย้ายไปป๊อปอัพ "เพิ่มเติม" (เจ้าของสั่ง 2026-12-10) ; ข้อมูลยังมาจากโมดูลเดิม ไม่แก้โมดูล */
    h.append(nm, v);
    const bar = document.createElement('div'); bar.className = 'bio-bar'; const i = document.createElement('i'); i.style.width = Math.max(0, Math.min(1, frac || 0)) * 100 + '%'; bar.appendChild(i);
    r.append(h, bar); return r;
  }
  function openBio(key) {
    const box = $('bioRows'); box.textContent = ''; { const hx = $('bioHeadX'); if (hx) hx.textContent = ''; } window.__shMoreOpen = false;   // เปิดแผงใหม่ทุกครั้ง = พับ "รายละเอียดเพิ่มเติม" ไว้ก่อน (เจ้าของสั่ง 2026-12-14) ; ระหว่างเปิดค้างที่รีเฟรชทุก 1.5 วิ ยังคงสถานะที่ผู้เล่นกางไว้
    const wet = state.water > 0.01, c = state.cfg;
    if (key === 'shrimp') {
      if (window.Shrimp && state.pop) { bioKey = 'shrimp'; shrimpPanel(box); }
      else if (window.Shrimp && state.popSaved && ensurePop()) { bioKey = 'shrimp'; shrimpPanel(box); }
      else if (window.Shrimp && !state.stocked) { releasePanel(box, wet); }
      else { $('bioNote').textContent = 'กุ้งที่ปล่อยไว้ ' + (c ? fmt(c.stock) : '0') + ' ตัว'; box.appendChild(bioRow('จำนวนกุ้งในบ่อ', c ? fmt(c.stock) + ' ตัว' : '0 ตัว', 0)); }
    } else {
      const g = BIO[key]; $('bioTitle').textContent = g.title;
      $('bioNote').textContent = wet ? '' : 'บ่อยังไม่มีน้ำ — ยังไม่มีสิ่งมีชีวิตกลุ่มนี้';
      if (wet && c && c.bio && window.Bio) { bioKey = key; bioFill(key, box); }
      else g.secs.forEach((sec, si) => { const h = document.createElement('div'); h.className = 'bio-sec'; h.textContent = sec.h; box.appendChild(h); sec.rows.forEach(([n, u], ri) => box.appendChild(bioRow(n, wet ? '— ' + u : '0 ' + u, 0, (si + ri) % 2 === 1))); });
    }
    if (key === 'shrimp' && !state.pop) bioKey = null;
    $('bioBox').hidden = false; $('bioMenu').hidden = true;
  }
  let bioKey = null;
  const fmtCell = (x) => (x < 1 ? '0' : x < 1000 ? String(Math.round(x)) : (x / Math.pow(10, Math.floor(Math.log10(x)))).toFixed(1) + '×10^' + Math.floor(Math.log10(x)));
  const logFrac = (x, top) => Math.log10(1 + Math.max(0, x)) / top;
  function bioFill(key, box) {   // แสดงค่าจริงจากแกนจำลองชีวภาพ (สิ่งมีชีวิตในบ่อเลี้ยงตอนนี้) — อัปเดตสดทุก ~1.5 วินาทีขณะเปิดอยู่
    const c = state.cfg, b = c.bio, bk = wqBulk(), pH = pondPH(), Tw = wTc(c), vw = Bio.view(b, { T: Tw, pH, sal: bk.sal, depth: state.water }), sec = (t) => { const h = document.createElement('div'); h.className = 'bio-sec'; h.textContent = t; box.appendChild(h); };
    let alt = false; const row = (n, v, f, t) => { box.appendChild(bioRow(n, v, f, alt, t)); alt = !alt; };
    $('bioNote').textContent = '';   /* ไม่แสดงบรรทัดสรุปค่าจากโมดูลแล้ว (เจ้าของสั่ง 2026-12-10) */
    if (key === 'plankton') {
      sec('แพลงก์ตอนพืช');
      const names = { dia: 'ไดอะตอม', grn: 'สาหร่ายเขียว', cya: 'สาหร่ายเขียวแกมน้ำเงิน (ไซยาโนแบคทีเรีย)', din: 'ไดโนแฟลเจลเลต' };
      Object.keys(Bio.PHY).forEach((k) => { const g = Bio.PHY[k], f = Bio.phyFpH(g, pH), ok = f > 0.7 ? 'เหมาะ' : f > 0.35 ? 'พอใช้' : 'ไม่เหมาะ';
        row(names[k], fmtCell(vw.phy[k]) + ' เซลล์/มล.', logFrac(vw.phy[k], 7), 'ชอบ pH ≈ ' + g.pHo + ' • pH ตอนนี้' + ok + ' (' + Math.round(f * 100) + '%)' + (k === 'cya' ? ' • ไม่ชอบ pH ต่ำ ตรึงไนโตรเจนเองได้ เด่นเมื่อ N น้อย P สูง' : k === 'grn' ? ' • ชอบ pH 7.5–7.8' : k === 'dia' ? ' • ชอบ pH 7.8–8.5 ต้องมีธาตุอาหารสมบูรณ์' : ' • เติบโตช้า ชอบน้ำนิ่งอุ่น'));
      });
      if (vw.ageStages) {
        sec('วัยของแพลงก์ตอน (รอบ 21 วัน)'); alt = false; const A = ['เกิดใหม่ (1–3 วัน)', 'เริ่มต้น (4–7 วัน)', 'วัยรุ่น (8–12 วัน)', 'สมบูรณ์ (13–18 วัน)', 'พร้อมตาย (19–21 วัน)'];
        A.forEach((t, i) => row(t, vw.ageStages[i].toFixed(0) + ' %', vw.ageStages[i] / 100, i === 4 ? 'มาก = เสี่ยงน้ำล้ม • ถ่ายน้ำบางส่วน เปิดเครื่องตีน้ำ ลดอาหาร' : ''));
      }
      sec('แพลงก์ตอนสัตว์'); alt = false;
      row('โคพีพอด', fmtCell(vw.zoo.cop) + ' ตัว/ล.', logFrac(vw.zoo.cop, 4), 'ชอบน้ำกร่อย-เค็ม (ความเค็ม 8–30 ppt) • ออกซิเจนต่ำกว่า 1.5 ตาย');
      row('โรติเฟอร์', fmtCell(vw.zoo.rot) + ' ตัว/ล.', logFrac(vw.zoo.rot, 4), 'ชอบน้ำจืด-กร่อยอ่อน (0–8 ppt) โตเร็ว กินแบคทีเรีย/ซากอินทรีย์');
      { const wc = Bio.waterColor(vw, b); row('สีน้ำ', wc.name, Math.min(1, wc.intensity + wc.clay * 0.5), 'สีมาจากแพลงก์ตอนกลุ่มเด่น: เขียวสด = สาหร่ายเขียว • น้ำตาลทอง = ไดอะตอม • เขียวเข้ม/แกมน้ำเงิน = ไซยาโนแบคทีเรีย • น้ำตาลแดง = ไดโนแฟลเจลเลต • เหลืองน้ำตาลขุ่น = ตะกอนดิน — แสดงในสีน้ำของฉาก 3 มิติด้วย'); }
      row('ความโปร่งใสของน้ำ (Secchi)', Math.round(vw.secchi) + ' ซม.' + (vw.secchiBottom ? ' (เห็นถึงก้นบ่อ)' : ''), Math.min(1, vw.secchi / 100), 'ค่าสูง = ใส ค่าต่ำ = ขุ่น (แพลงก์ตอน+ซากอินทรีย์+ตะกอนดิน) • เหมาะเลี้ยงกุ้ง 35–45 ซม. • ตอนนี้' + (vw.secchi > 45 ? 'ใสเกินไป' : vw.secchi < 35 ? 'ขุ่นเกินไป' : 'อยู่ในช่วงเหมาะสม'));
    } else if (key === 'benthos') {
      sec('สัตว์หน้าดินในโคลนก้นบ่อ');
      row('หนอนทะเล (โพลีคีท)', fmtCell(vw.ben.poly) + ' ตัว/ตร.ม.', logFrac(vw.ben.poly, 4), 'ต้องมีความเค็ม ≥ 5 ppt (เหมาะ 12–32) ตัวอ่อนมากับน้ำที่สูบเข้า');
      row('หอยและตัวอ่อนหอย', fmtCell(vw.ben.mol) + ' ตัว/ตร.ม.', logFrac(vw.ben.mol, 4), 'ต้องมีความเค็ม ≥ 8 ppt (เหมาะ 15–32) ตัวอ่อนมากับน้ำที่สูบเข้า');
      row('ไส้เดือนน้ำและตัวอ่อนแมลง (หนอนแดง)', fmtCell(vw.ben.chi) + ' ตัว/ตร.ม.', logFrac(vw.ben.chi, 4), 'แม่แมลงมาวางไข่เองตอนเย็น-กลางคืน: ไม่วางไข่ถ้าน้ำเค็ม (>8 ppt) pH สูง (>9.3) มีปูนช็อก/สารเคมีตกค้าง ออกซิเจนต่ำ หรือมีเครื่องตีน้ำรบกวน');
      row('ซากอินทรีย์ที่จมสะสมก้นบ่อ (อาหารของสัตว์หน้าดิน)', vw.botOrg.toFixed(1) + ' ก.C/ตร.ม.', Math.min(1, vw.botOrg / 40), 'มาจากแพลงก์ตอนตาย/ซากที่ตกตะกอน ถูกแบคทีเรียก้นบ่อและสัตว์หน้าดินย่อย');
    } else if (key === 'bacteria') {
      const bac = (c.wq.mic && c.wq.mic.bacillus) || 0;
      sec('แบคทีเรียที่เป็นประโยชน์');
      row('บาซิลลัส (ย่อยของเสีย)', fmtCell(bac) + ' CFU/มล.', logFrac(bac, 8), 'มาจากถังหมักจุลินทรีย์ เร่งย่อยซากอินทรีย์ แย่งที่วิบริโอ (ลดลงเองครึ่งชีวิต ~2 วัน)');
      row('ไนตริไฟเออร์ (แอมโมเนีย→ไนไตรท์→ไนเตรต)', fmtCell((vw.aob + vw.nob) * BIO_CELL_PER_MGC) + ' CFU/มล.', logFrac((vw.aob + vw.nob) * BIO_CELL_PER_MGC, 8), 'ต้องออกซิเจน pH 6.8–9.4 และกินด่าง • โตช้า (เพิ่มเป็นเท่าตัวใน ~1 วัน) • ไนไตรท์ ' + vw.no2.toFixed(3) + ' ไนเตรต ' + vw.no3.toFixed(2) + ' มก./ล.');
      row('แบคทีเรียฟล็อกในน้ำ (ย่อยซากอินทรีย์)', fmtCell(vw.bw * BIO_CELL_PER_MGC) + ' CFU/มล.', logFrac(vw.bw * BIO_CELL_PER_MGC, 8), 'อาหาร = ซากอินทรีย์ในน้ำ ' + vw.det.toFixed(2) + ' มก.C/ล. • ที่อยู่ = พื้นผิวฟล็อก/แพลงก์ตอน • ใช้ออกซิเจนตอนย่อยสลาย');
      if (vw.urea > 0.01 || vw.sug > 0.01 || vw.cit > 1e-6) row('วัสดุที่ใส่ไว้ รอจุลินทรีย์ย่อย', (vw.urea > 0.01 ? 'ยูเรีย ' + vw.urea.toFixed(2) + ' มก.N/ล. ' : '') + (vw.sug > 0.01 ? 'น้ำตาล ' + vw.sug.toFixed(2) + ' มก.C/ล. ' : '') + (vw.cit > 1e-6 ? 'กรดซิตริก ' + (vw.cit * 192120).toFixed(1) + ' มก./ล.' : ''), Math.min(1, (vw.urea / 5 + vw.sug / 10 + vw.cit * 192120 / 100) / 1.5), 'ยูเรียย่อยเป็นแอมโมเนีย • น้ำตาลกินออกซิเจน/ดึงแอมโมเนียไปสร้างเซลล์ • กรดซิตริกลดด่างแล้วค่อยๆ ย่อยคืนด่าง');
      { const cm = vw.chem || {}, ids = Object.keys(Bio.CHEMX).filter((k) => cm[k] > 0.001); if (ids.length) { sec('สารเคมีตกค้างในบ่อ'); alt = false; ids.forEach((k) => { const X = Bio.CHEMX[k]; row(X.name.split(' ')[0], cm[k].toFixed(cm[k] < 0.1 ? 3 : 2) + ' มก./ล.', Math.min(1, cm[k] / X.lc), 'ดัชนีพิษต่อกุ้ง ' + (cm[k] / X.lc).toFixed(2) + ' (1.0 = กุ้งเริ่มตายราวครึ่งใน ~4 วัน) • สลายตัว/ถูกใช้ไปตามเวลา — ใช้ทั่วไป ' + CHEM_USE[k].dose); }); row('ดัชนีพิษรวมต่อกุ้ง', vw.tox.toFixed(2), Math.min(1, vw.tox), 'ผลรวมทุกสาร: ≥ 0.3 กุ้งเริ่มเครียด/กินน้อยลง, ≥ 1 เริ่มตาย — รอให้สารสลายก่อนปล่อยกุ้ง'); } }
      sec('แบคทีเรียก่อโรค'); alt = false;
      row('วิบริโอ (Vibrio)', fmtCell(vw.vib) + ' CFU/มล.', logFrac(vw.vib, 6), 'ต้องมีความเค็ม ชอบน้ำอุ่น ~33°C กินซากอินทรีย์ — น้ำจืดแทบไม่โต');
      row('วิบริโอก่อโรคตายด่วน (EMS/AHPND)', fmtCell(vw.ems) + ' CFU/มล.', logFrac(vw.ems, 5), 'ยังไม่มีกุ้งในแบบจำลอง จึงยังไม่ก่อโรค');
    }
  }
  setInterval(() => { if (bioKey && !$('bioBox').hidden && state.cfg && state.cfg.bio && state.water > 0.01) { const card = $('bioRows').closest('.card'), top = card ? card.scrollTop : 0; const box = $('bioRows'); box.textContent = ''; if (bioKey === 'shrimp') { if (state.pop) shrimpPanel(box); } else bioFill(bioKey, box); if (card) card.scrollTop = top; } }, 1500);
  $('bioBtn').addEventListener('click', () => { $('bioMenu').hidden = !$('bioMenu').hidden; });
  qsa('[data-bio]', $('bioMenu')).forEach((b) => b.addEventListener('click', () => openBio(b.dataset.bio)));
  $('bioClose').addEventListener('click', () => { $('bioBox').hidden = true; bioKey = null; });
  $('bioBox').addEventListener('click', (e) => { if (e.target === $('bioBox')) $('bioBox').hidden = true; });
  document.addEventListener('click', (e) => { if (!$('bioMenu').hidden && !e.target.closest('.bio-wrap')) $('bioMenu').hidden = true; });
  // แตะพื้นที่นอกการ์ดของ popup ทุกอัน = ปิด เหมือนกดปุ่มปิด (ยกเว้นหน้าเริ่มเกม/ถามเล่นต่อ ที่ต้องเลือกเอง)
  [['logBox', 'logClose'], ['bioBox', 'bioClose'], ['catalogBox', 'catClose'], ['pumpBox', 'pumpClose'], ['musicBox', 'musicClose'], ['confirmBox', 'cfNo'], ['chemBox', 'chemClose'], ['probioBox', 'probioClose'], ['feedBox', 'feedClose']].forEach(([m, c]) => { const el = $(m), bt = $(c); if (el && bt) el.addEventListener('click', (e) => { if (e.target === el) bt.click(); }); });
  if ($('picker')) $('picker').addEventListener('click', (e) => { if (e.target === $('picker')) $('picker').hidden = true; });

  // ===== โปรไฟล์ → เลือกความละเอียดภาพ 3 มิติ: Auto / Full / Smooth (เจ้าของสั่ง 2026-12-07 แทนปุ่มกลมที่แน่นหน้าจอ) =====
  (function () {
    const box = $('gfxBox'), cr = $('credit'); if (!box || !cr) return;
    const NAMES = { auto: 'Auto', sharp: 'Full', smooth: 'Smooth' }, cur = () => (window.__p3Quality && window.__p3Quality.get()) || (function () { try { const m = localStorage.getItem('p3q'); return m === 'auto' || m === 'sharp' || m === 'smooth' ? m : 'sharp'; } catch (e) { return 'sharp'; } })();
    const tag = $('gfxTag'), tagUp = () => { const m = cur(); if (tag) { tag.textContent = 'Graphics: ' + NAMES[m]; tag.classList.toggle('hot', m !== 'sharp'); } };   // ป้ายเหนือโปรไฟล์บอกโหมดที่เลือกอยู่ (Auto เป็นสีเทา, Full/Smooth ไฮไลต์)
    const paint = () => { const m = cur(); qsa('[data-gfx]', box).forEach((b) => b.classList.toggle('on', b.dataset.gfx === m)); $('gfxNow').textContent = 'ตอนนี้: ' + NAMES[m]; tagUp(); };
    tagUp();
    const lgT = (s) => { const m = Math.floor(s / 60), h = Math.floor(m / 60); return h > 0 ? h + ' ชม. ' + (m % 60) + ' น.' : m + ' นาที'; };
    const lgD = (s) => { if (!s) return ''; const p = s.split('-'); return Number(p[2]) + '/' + Number(p[1]) + '/' + (Number(p[0]) + 543); };
    function rankLoad() {
      const box2 = $('rankList'), note = $('rankNote'); if (!box2) return; const pl = window.__simPlayer;
      if (!pl || pl.admin || window.__simAdmin || window.__spectate) { box2.innerHTML = ''; note.textContent = !pl || window.__simAdmin ? (window.__simAdmin ? 'บัญชีแอดมิน/ทดสอบ ไม่อยู่ในการจัดอันดับ' : 'เข้าสู่ระบบด้วย LINE เพื่อดูอันดับของคุณ') : 'ดูอันดับได้เมื่อเข้าสู่ระบบด้วย LINE'; return; }
      fetch('/api/game/ranking', { credentials: 'same-origin', cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => {
        if (!j) return; const fv = (t) => (t.key === 'playSec' ? lgT(t.value) : t.key === 'biomassKg' ? (Math.round(t.value * 10) / 10).toLocaleString('th-TH') + ' กก.' : t.value.toLocaleString('th-TH') + ' ' + t.unit);
        box2.innerHTML = ''; j.topics.forEach((t) => { const row = document.createElement('div'); row.className = 'rk-row'; const l = document.createElement('div'); l.className = 'rk-t'; l.textContent = t.title; const s = document.createElement('small'); s.textContent = t.value > 0 ? 'ของคุณ ' + fv(t) : 'ยังไม่มีสถิติ'; l.appendChild(s); if (t.top > 0) { const s2 = document.createElement('small'); s2.style.display = 'block'; s2.textContent = t.rank === 1 ? '🥇 คุณอยู่อันดับ 1' : '🥇 อันดับ 1: ' + fv({ ...t, value: t.top }) + (t.value > 0 ? ' • ห่างอีก ' + fv({ ...t, value: t.top - t.value }) : ''); l.appendChild(s2); } const n = document.createElement('div'); n.className = 'rk-n' + (t.rank ? '' : ' none'); n.textContent = t.rank ? '#' + t.rank : '–'; row.append(l, n); box2.appendChild(row); });
        const tm = new Date(j.updatedAt), hh = String(tm.getHours()).padStart(2, '0') + ':' + String(tm.getMinutes()).padStart(2, '0'); note.textContent = 'ผู้เล่นทั้งหมด ' + (j.total || 0).toLocaleString('th-TH') + ' คน • คะแนนเท่ากันนับเป็นอันดับเดียวกัน • อัปเดตทุก ' + (j.everyHours || 2) + ' ชั่วโมง (ล่าสุด ' + hh + ')' + (j.inSnapshot ? '' : ' • คุณจะอยู่ในอันดับตั้งแต่รอบอัปเดตถัดไป');
      }).catch(() => {});
    }
    function logbookLoad() {
      const sec = $('gfxLog'); if (!sec) return; const pl = window.__simPlayer; sec.hidden = false;
      if (!pl || pl.admin || window.__simAdmin || window.__spectate) { $('lgVisits').textContent = $('lgTime').textContent = $('lgDays').textContent = '–'; $('lgSince').textContent = !pl || window.__simAdmin ? (window.__simAdmin ? 'บัญชีแอดมิน/ทดสอบ ไม่นับประวัติการเล่น' : 'เข้าสู่ระบบด้วย LINE เพื่อเริ่มสะสมประวัติการเล่น') : 'ประวัติการเล่นเริ่มนับเมื่อเข้าสู่ระบบด้วย LINE'; return; }
      fetch('/api/game/logbook', { credentials: 'same-origin', cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (!j) return; $('lgVisits').textContent = (j.visits || 0).toLocaleString('th-TH'); $('lgTime').textContent = lgT(j.playSec || 0); $('lgDays').textContent = (j.days || 0).toLocaleString('th-TH'); $('lgSince').textContent = j.firstDay ? 'เริ่มเล่นเมื่อ ' + lgD(j.firstDay) + (j.lastDay && j.lastDay !== j.firstDay ? ' • เล่นล่าสุด ' + lgD(j.lastDay) : '') : ''; }).catch(() => {});
    }
    /* เข้าเกมใหม่ (เป็นผู้เล่น LINE): กรอบปุ่มโปรไฟล์กะพริบ → เปิดแล้วแท็บ Ranking กะพริบ → กดแล้วหยุด (ชวนให้ไปเช็กอันดับตัวเอง — เจ้าของสั่ง 2026-12-22) ; ต่อหนึ่งการเข้าเกม 1 ครั้ง */
    const rankTab = box.querySelector('[data-pf="rank"]'); let pfHint = 0;
    const pfArm = () => { if (pfHint || !window.__simPlayer || window.__simPlayer.admin || window.__simAdmin || window.__spectate) return; pfHint = 1; cr.classList.add('pf-blink'); };
    pfArm(); window.addEventListener('sim-player', pfArm);
    const pfShow = (k) => { if (k === 'rank' && rankTab) rankTab.classList.remove('pf-blink'); qsa('.pf-tab', box).forEach((t) => t.classList.toggle('on', t.dataset.pf === k)); qsa('.pf-pane', box).forEach((p) => { p.hidden = p.dataset.pfp !== k; }); if (k === 'log') logbookLoad(); if (k === 'rank') rankLoad(); };
    qsa('.pf-tab', box).forEach((t) => t.addEventListener('click', () => pfShow(t.dataset.pf)));
    cr.addEventListener('click', () => { paint(); box.hidden = false; pfShow('log'); if (pfHint === 1) { pfHint = 2; cr.classList.remove('pf-blink'); if (rankTab) rankTab.classList.add('pf-blink'); } else cr.classList.remove('pf-blink'); });
    $('gfxClose').addEventListener('click', () => { box.hidden = true; });
    box.addEventListener('click', (e) => { if (e.target === box) box.hidden = true; });
    qsa('[data-gfx]', box).forEach((b) => b.addEventListener('click', () => {
      const m = b.dataset.gfx;
      if (window.__p3Quality) window.__p3Quality.set(m); else { try { localStorage.setItem('p3q', m); if (m === 'auto') localStorage.removeItem('p3pr'); } catch (e) { /* ข้าม */ } }   // ยังไม่เปิด 3 มิติ: เก็บค่าไว้ใช้ตอนเปิด
      paint(); toast('🖼️ Graphics: ' + NAMES[m]);
    }));
  })();

  // รูปโปรไฟล์ไลน์ของผู้เล่น แทนรูปกุ้งบนหัวหน้าตั้งค่า (ไม่มีรูป/ยังไม่ล็อกอิน = คงรูปกุ้งไว้)
  (async function () {
    try {
      const inLine = /\sLine\//i.test(navigator.userAgent);   /* เปิดในแอป LINE = ผู้เล่น LINE เสมอ (ไม่ใช้ตัวตนแอดมิน/เลขา แม้เครื่องนี้เคยล็อกอินเลขา) — เจ้าของสั่ง 2026-12-10 */
      if (inLine) return;
      const r = await fetch('/api/auth/me', { credentials: 'same-origin' }); const j = await r.json();
      if (j && j.user && j.user.isAdmin) { window.__simAdminUi = true; document.body.classList.remove('hide-cyc'); document.body.classList.add('sim-admin'); }   /* แอดมินเห็นปุ่มวัฏจักร + บัญชี TAN เสมอ */
      const url = j && j.user && j.user.pictureUrl; if (j && j.user) window.__simSecretaryUser = true;   /* ผู้ใช้เลขาล็อกอินอยู่: ผู้เล่นเกมไม่ทับชื่อ/รูป */
      let gamePlayer = null; if (j && j.user && j.user.isAdmin) { try { gamePlayer = (await (await fetch('/api/game/me', { credentials: 'same-origin', cache: 'no-store' })).json()).player; } catch (e) { /* ข้าม */ } }   /* ล็อกอิน LINE ของเกมอยู่แล้ว = ใช้ตัวตนผู้เล่น LINE ไม่ใช่แอดมิน */
      if (j && j.user && j.user.isAdmin && !gamePlayer) {   /* แอดมิน (เจ้าของ) เข้าเกมจากฝั่งเลขาบนคอม = ผู้เล่น "แอดมิน" 1 คนในเกม รูปเป็นโลโก้ (เจ้าของสั่ง 2026-12-10) */
        window.__simAdmin = true; window.__simPlayer = { name: 'แอดมิน', admin: true }; const lg = '/brand/aqua-farm-simulator-logo.jpg';
        ['setupAv', 'creditAv'].forEach((id) => { const el = $(id); if (!el) return; el.textContent = ''; const im = document.createElement('img'); im.alt = ''; im.src = lg; im.style.cssText = 'width:100%;height:100%;border-radius:50%;object-fit:cover'; el.appendChild(im); });
        const nm = $('creditTxt'); if (nm) nm.textContent = 'แอดมิน'; window.dispatchEvent(new Event('sim-player')); return;
      }
      if (url && /^https:\/\/profile\.line-scdn\.net\//.test(url)) {
        const img = document.createElement('img'); img.alt = ''; img.referrerPolicy = 'no-referrer';
        img.onload = () => { ['setupAv', 'creditAv'].forEach((id, k) => { const el = $(id); el.textContent = ''; el.appendChild(k ? img.cloneNode() : img); }); };
        img.src = url;
      }
    } catch (e) { /* ใช้รูปกุ้งต่อไป */ }
  })();

  // ===== ผู้เล่นเกมผ่าน OA เกม (LINE Login + LIFF, เจ้าของสั่ง 2026-12-08) =====
  // แยกจากเลขา: ตาราง game_players + คุกกี้ aq_game (server/routes/game.js) • ล็อกอินไม่บังคับ — ไม่ล็อกอินเล่นแบบทดลองได้ • ตอนนี้ล็อกอินแค่ยืนยันตัวตน (ชื่อ+รูป) เซฟเกมยังเก็บในเครื่อง
  (function () {
    const acct = $('gfxAcct'); if (!acct) return;
    let player = null, liffPromise = null;
    const paint = () => {
      const nm = $('creditTxt'), tx = $('gfxAcctTxt'), li = $('gfxLogin'), lo = $('gfxLogout');
      if (player && !window.__simSecretaryUser) { nm.textContent = player.name; if (player.picture && /^https:\/\/profile\.line-scdn\.net\//.test(player.picture)) { const img = document.createElement('img'); img.alt = ''; img.referrerPolicy = 'no-referrer'; img.onload = () => { const el = $('creditAv'); el.textContent = ''; el.appendChild(img); }; img.src = player.picture; } }
      tx.textContent = player ? 'เข้าสู่ระบบเกมแล้ว: ' + player.name : 'ยังไม่ได้เข้าสู่ระบบเกม'; li.hidden = !!player; lo.hidden = !player;
    };
    const loadLiff = () => liffPromise || (liffPromise = (async () => {
      const cfg = await (await fetch('/api/game/config', { cache: 'no-store' })).json(); if (!cfg.liffId) throw new Error('ยังไม่ได้ตั้งค่า LIFF ของเกม');
      if (!window.liff) await new Promise((ok, bad) => { const sc = document.createElement('script'); sc.charset = 'utf-8'; sc.src = 'https://static.line-scdn.net/liff/edge/2/sdk.js'; sc.onload = ok; sc.onerror = () => bad(new Error('โหลดตัวล็อกอิน LINE ไม่ได้ (ตรวจอินเทอร์เน็ต)')); document.head.appendChild(sc); });
      await window.liff.init({ liffId: cfg.liffId }); return window.liff;
    })());
    // ปุ่ม "ออกจากเกม" ของผู้เล่น LINE: กลับหน้า LINE (ปิดหน้าต่างเกม LIFF) แทนการไปหน้าเลขา "/" (เจ้าของสั่ง 2026-12-10) ; แอดมิน/ผู้ใช้เลขายังไปหน้าเลขาเหมือนเดิม
    const backBtn = $('backBtn');
    if (backBtn) backBtn.addEventListener('click', async (e) => {
      if (!$('pond3d').hidden || !player || window.__simAdmin || window.__simSecretaryUser) return;   /* กำลังดูภาพ 3 มิติ = ปุ่มนี้ทำหน้าที่ "กลับหน้าเดิม" ของมันเอง */
      e.preventDefault(); try { saveGame(true); } catch (err) { /* ข้าม */ }
      try { const liff = await loadLiff(); if (liff.isInClient && liff.isInClient()) { liff.closeWindow(); return; } } catch (err) { /* ข้าม */ }
      try { window.close(); } catch (err) { /* ข้าม */ }
      setTimeout(() => { location.href = '/sim/me'; }, 300);   /* ปิดหน้าต่างไม่ได้ (เปิดนอกแอป LINE) → ไปหน้าโปรไฟล์ผู้เล่นเกม */
    });
    // ช่วงทดสอบจำกัดผู้เล่น (ต่อ 214): ครบจำนวน/ยังไม่ล็อกอิน → หน้าต่างบังคับ (ปิดไม่ได้) มีปุ่มล็อกอินสำหรับผู้เล่นเดิม
    const showClosed = (msg) => { $('closedMsg').textContent = msg || 'ตอนนี้เปิดให้ทดสอบครบจำนวนแล้ว'; $('closedBox').hidden = false; };
    $('closedLogin').addEventListener('click', () => { loginWithLine().then(() => { $('closedBox').hidden = true; }).catch((e) => { if (e && e.full) showClosed(e.message); else toast((e && e.message) || 'เข้าสู่ระบบไม่สำเร็จ'); }); });
    const codeLogin = async () => {   // เข้าบัญชีเดิมด้วย Code ID (เปิดผ่านลิงก์/URL นอกแอป LINE)
      const out = $('closedCodeMsg'), v = $('closedCode').value.trim(); out.textContent = ''; if (!v) { out.textContent = 'กรอก Code ID ก่อนครับ'; return; }
      try { const r = await fetch('/api/game/code-login', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: v }) }), d = await r.json();
        if (!r.ok || !d.ok) { out.textContent = d.error || 'ยืนยันไม่สำเร็จ'; return; } player = d.player; window.__simPlayer = player; window.dispatchEvent(new Event('sim-player')); paint(); $('closedBox').hidden = true; toast('✅ เข้าสู่ระบบเกมแล้ว: ' + player.name);
      } catch (e) { out.textContent = 'เชื่อมต่อไม่ได้ ลองใหม่อีกครั้ง'; }
    };
    $('closedCodeBtn').addEventListener('click', codeLogin); $('closedCode').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') codeLogin(); });
    async function loginWithLine() {
      const liff = await loadLiff();
      if (!liff.isLoggedIn()) { liff.login({ redirectUri: location.href }); return; }
      const idToken = liff.getIDToken(), accessToken = idToken ? null : liff.getAccessToken();   /* ไม่มี ID token → ใช้ Access token แทน */
      if (!idToken && !accessToken) throw new Error('ไม่ได้รับข้อมูลยืนยันตัวตนจาก LINE');
      const r = await fetch('/api/game/login', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(idToken ? { idToken } : { accessToken }) }), j = await r.json();
      if (!r.ok || !j.ok) { const er = new Error(j.error || 'เข้าสู่ระบบไม่สำเร็จ'); er.full = !!j.full; throw er; } player = j.player; window.__simPlayer = player; window.dispatchEvent(new Event('sim-player')); paint(); toast('✅ เข้าสู่ระบบเกมแล้ว: ' + player.name);
    }
    $('gfxLogin').addEventListener('click', () => { loginWithLine().catch((e) => { if (e && e.full) showClosed(e.message); else toast((e && e.message) || 'เข้าสู่ระบบไม่สำเร็จ'); }); });
    $('gfxLogout').addEventListener('click', async () => { try { await fetch('/api/game/logout', { method: 'POST', credentials: 'same-origin' }); } catch (e) { /* ข้าม */ } try { if (window.liff && window.liff.isLoggedIn()) window.liff.logout(); } catch (e) { /* ข้าม */ } player = null; $('creditTxt').textContent = 'ทดลองใช้งาน'; if (!window.__simSecretaryUser) { const el = $('creditAv'); el.textContent = '👤'; } paint(); toast('ออกจากระบบเกมแล้ว'); if (!window.__simAdmin && !window.__simSecretaryUser) showClosed('ออกจากระบบแล้ว — ล็อกอินด้วย LINE หรือใส่ Code ID เพื่อเล่นต่อ'); });
    (async function boot() {
      try {
        const j = await (await fetch('/api/game/me', { credentials: 'same-origin', cache: 'no-store' })).json(); if (j && j.player) { player = j.player; window.__simPlayer = player; window.dispatchEvent(new Event('sim-player')); paint(); return; }
        paint();
        const inLine = / Line\//i.test(navigator.userAgent) || (/[?&]code=/.test(location.search) && /[?&]liffClientId=/i.test(location.search));   /* เบราว์เซอร์ภายนอกที่เปิดผ่านลิงก์ (มีแค่ liff.state) ไม่พาไปหน้าล็อกอิน LINE เอง — ให้ขึ้นหน้าต่างเลือก (Code ID / LINE) ก่อน (เจ้าของสั่ง 2026-12-20) */   /* เปิดจากในแอป LINE (เช่นกดเมนู OA เกม) → ล็อกอินให้อัตโนมัติ */
        if (inLine) { try { await loginWithLine(); } catch (e) { if (e && e.full) showClosed(e.message); else if (j && j.closed) showClosed(j.msg); } } else if (j && j.closed) showClosed(j.msg);
      } catch (e) { /* ล็อกอินไม่สำเร็จ = เล่นแบบทดลองต่อได้ ไม่รบกวนผู้เล่น */ }
    })();
  })();

  // ===== โหมดแนะนำการเล่น: กรอบปุ่มกระพริบนำผู้เล่นใหม่ (เจ้าของสั่ง 2026-12-11, ต่อ 196) =====
  // ปุ่มที่ควรกดตามขั้นตอนกระพริบ (กรอบเหลือง) → กดเข้าไปดูแล้วหยุดกระพริบ (จำต่อผู้เล่นในเครื่องนี้) ; ผู้เล่นใช้งานครบ 7 วัน (นับจากวันแรกที่เปิดเกม) โหมดนี้หายไปเอง ; แอดมินเปิด/ปิดทั้งระบบที่หลังบ้าน (สวิตช์ guideBlink)
  // เพิ่มขั้นตอนใหม่: เติมแถวใน STEPS = { id (ไม่ซ้ำ), sel: 'ตัวเลือก CSS' หรือ els: () => [องค์ประกอบ] หรือ g: 'pump'|'tank' (วงกระพริบในฉาก 3 มิติ), when: () => เงื่อนไข }
  // ค่าเปิด/ปิดจากหลังบ้าน (แถบซูม / ปุ่ม Auto) + ปุ่ม 🔄 อัปเดตเวอร์ชัน: นับจำนวน deploy ใหม่ตั้งแต่เปิดหน้านี้ ; ครบ 3 ครั้งกระพริบ ; กด = บันทึกเกมแล้วโหลดใหม่
  (function simFlagsAndUpdate() {
    document.body.classList.add('hide-zoom', 'hide-cyc');
    fetch('/api/sim/flags', { cache: 'no-store' }).then((r) => r.json()).then((f) => { window.__simFlags = f || {}; document.body.classList.toggle('hide-zoom', !(f && f.showZoom)); document.body.classList.toggle('hide-cyc', !(f && f.showCycleBtn) && !window.__simAdminUi); try { autoBtnUpd(); } catch (e) { /* ข้าม */ } }).catch(() => {});
    setInterval(() => { fetch('/api/sim/flags', { cache: 'no-store' }).then((r) => r.json()).then((f) => { if (f) { const o = window.__simFlags || (window.__simFlags = {}); ['btnSound', 'alertSound', 'nightSound', 'lightning', 'actFeed', 'actSticker', 'coach', 'english', 'playerDM', 'volMusic', 'volClick', 'volAlarm', 'volBell', 'volCricket', 'volFrog', 'volDog', 'volRain', 'volThunder', 'volWelcome', 'volDay', 'volSongNight', 'volEvening', 'volThief', 'volSiren', 'volTts', 'rainMode', 'rainStart', 'rainEnd', 'rainMm', 'rainLevel', 'alkNitPct', 'alkPhyPct', 'alkShrPct', 'thiefMode', 'phyAge', 'phyDropPct', 'phyReactPct'].forEach((k) => { o[k] = f[k]; }); } }).catch(() => {}); }, 45000);   /* ฝน: แอดมินแก้หลังบ้าน เกมที่เปิดอยู่รับค่าใหม่ภายใน ~1.5 นาที (เซิร์ฟเวอร์แคช 60 วิ) */
    let base = null, baseCalc = null, calcNew = false; const chip = $('chipUpd'), num = $('chipUpdN');
    // ป๊อปอัปกลางจอ "มีเวอร์ชันใหม่" (เจ้าของสั่ง 2026-12-17): ปกติมี 2 ปุ่ม (อัปเดตเลย/ไว้ทีหลัง เด้งซ้ำทุก 10 นาที) ; ถ้าเปิดสวิตช์ "บังคับอัปเดต" ในหลังบ้าน = ปุ่มเดียว ปิดไม่ได้ ; อยู่ใน #stage (กันหมุนจอแนวตั้งบนมือถือ)
    let pop = null, dismissedAt = 0;
    function updPopup(n) {
      const force = !!(window.__simFlags && window.__simFlags.forceUpdate) || calcNew || n >= 5;   /* calcNew = เซิร์ฟเวอร์แก้สูตรคำนวณหลังเปิดหน้านี้ → บังคับทันที */   // เจ้าของสั่ง: ป๊อปอัปเริ่มเด้งเมื่อมีอัปเดตค้าง ≥3 ครั้ง (เลื่อนได้) ; ≥5 ครั้ง = บังคับ ปุ่มเดียว
      if (n < 3 && !force || n < 1 || window.__spectate || (!force && Date.now() - dismissedAt < 600000)) { if (pop) pop.style.display = 'none'; return; }
      if (!pop) { pop = document.createElement('div'); pop.style.cssText = 'position:fixed;inset:0;z-index:9500;display:flex;align-items:center;justify-content:center;background:rgba(5,10,25,.62)';
        pop.innerHTML = '<div style="background:#101a33;border:1px solid #3a5aa8;border-radius:16px;padding:22px 24px;max-width:min(420px,86%);text-align:center;color:#e8eefc;font-family:inherit;box-shadow:0 10px 40px rgba(0,0,0,.5)"><div id="updT" style="font-size:20px;font-weight:800;margin-bottom:8px"></div><div id="updD" style="font-size:14px;opacity:.85;margin-bottom:16px;line-height:1.5"></div><div style="display:flex;gap:10px;justify-content:center"><button id="updGo" type="button" style="background:linear-gradient(135deg,#f59e0b,#ea580c);color:#fff;border:0;border-radius:10px;padding:10px 22px;font-weight:800;font-size:15px;cursor:pointer">🔄 อัปเดตเลย</button><button id="updLater" type="button" style="background:transparent;color:#9fb3e8;border:1px solid #3a5aa8;border-radius:10px;padding:10px 16px;font-size:14px;cursor:pointer">ไว้ทีหลัง</button></div></div>';
        (document.getElementById('stage') || document.body).appendChild(pop);
        pop.querySelector('#updGo').addEventListener('click', doUpdate); pop.querySelector('#updLater').addEventListener('click', () => { dismissedAt = Date.now(); pop.style.display = 'none'; }); }
      pop.querySelector('#updT').textContent = force ? '🔄 ต้องอัปเดตก่อนเล่นต่อ' : '🔄 มีเวอร์ชันใหม่ของเกม';
      pop.querySelector('#updD').textContent = force ? 'มีการแก้ไขสำคัญ กดอัปเดตเพื่อเล่นต่อ — เกมจะบันทึกให้อัตโนมัติก่อน' : 'กดอัปเดตเพื่อใช้ฟีเจอร์และการแก้ไขล่าสุด — เกมจะบันทึกให้อัตโนมัติก่อน';
      pop.querySelector('#updLater').style.display = force ? 'none' : ''; pop.style.display = 'flex';
    }
    async function poll() {
      try { const j = await (await fetch('/api/sim/build', { cache: 'no-store' })).json(), s = Number(j && j.seq); if (!Number.isFinite(s)) return; const cv = Number(j.calc) || 0; if (base === null) { base = s; baseCalc = cv; return; } calcNew = cv > baseCalc;
        const n = Math.max(0, s - base); chip.hidden = n < 1 || !!window.__spectate; num.textContent = String(n); chip.classList.toggle('blink', n >= 3);
        try { const f = await (await fetch('/api/sim/flags', { cache: 'no-store' })).json(); if (f) window.__simFlags = Object.assign(window.__simFlags || {}, { forceUpdate: f.forceUpdate === true }); } catch (e) { /* ข้าม */ }
        updPopup(n); } catch (e) { /* ข้าม */ }
    }
    // โหมดจับกุ้ง (เครื่องสูบ): เปิดให้แอดมิน + ผู้เล่นทดสอบ werty647 เสมอ ; คนอื่นต้องให้เจ้าของเปิดสวิตช์ "โหมดจับกุ้ง" ในหลังบ้าน (ปิด = ซ่อนเครื่องสูบ โชว์ป้ายหลุมจับ)
    const HM_TESTERS = ['werty647'];
    function hmUpd() { const f = window.__simFlags || {}, pl = window.__simPlayer || {}, nm = String(pl.name || pl.id || '').toLowerCase(); window.__harvestModeOn = !!(f.harvestMode || window.__simAdminUi || window.__simAdmin || pl.admin || HM_TESTERS.indexOf(nm) >= 0); { const pb = document.querySelector('[data-act=perf]'); if (pb) pb.style.display = window.__harvestModeOn ? '' : 'none'; } window.__thiefOn = !!(f.thiefMode || window.__simAdminUi || window.__simAdmin || pl.admin || HM_TESTERS.indexOf(nm) >= 0); window.__driveOn = !!(f.driveMode || window.__simAdminUi || window.__simAdmin || pl.admin || HM_TESTERS.indexOf(nm) >= 0); }
    hmUpd(); setInterval(hmUpd, 3000); window.addEventListener('sim-player', hmUpd);
    poll(); setInterval(() => { if (!document.hidden) poll(); }, 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
    async function doUpdate() {
      try { saveGame(true); } catch (e) { /* ข้าม */ } toast('💾 บันทึกเกมให้แล้ว กำลังอัปเดต…'); try { sessionStorage.setItem('simResume', '1'); } catch (e) { /* ข้าม */ }
      // รีโหลดธรรมดาเช็คใหม่เฉพาะหน้า HTML — โค้ด/ภาพ/โมเดลที่ชื่อไฟล์เดิม (แคช 1 วัน) จะยังเป็นของเก่า (ต้อง Ctrl+F5) → ก่อนรีโหลดให้ไล่ "ถามเซิร์ฟเวอร์ใหม่" ทุกไฟล์ที่หน้านี้โหลดไว้ (ไฟล์ไม่เปลี่ยน = 304 ไม่โหลดซ้ำ) แล้วค่อยรีโหลด; รอไม่เกิน 8 วินาที
      // รอจนหน้าที่ได้จากเซิร์ฟเวอร์มีรหัส commit ตรงกับเซิร์ฟเวอร์ปัจจุบัน (กันกดครั้งแรกแล้วได้หน้าเก่าจากเครื่องที่ Render ยังไม่สลับ) สูงสุด ~9 วินาที
      try { const j = await (await fetch('/api/sim/build', { cache: 'no-store' })).json(), want = j && j.commit; if (want) { for (let i = 0; i < 6; i++) { const html = await (await fetch(location.pathname, { cache: 'no-store' })).text(); if (html.indexOf('name="build-commit" content="' + want + '"') >= 0) break; await new Promise((r) => setTimeout(r, 1500)); } } } catch (e) { /* ข้าม */ }
      try {
        const urls = Array.from(new Set(performance.getEntriesByType('resource').map((e) => e.name).filter((u) => u.indexOf(location.origin) === 0 && u.indexOf('/api/') < 0))).concat([location.href]);
        const job = (async () => { for (let i = 0; i < urls.length; i += 8) await Promise.allSettled(urls.slice(i, i + 8).map((u) => fetch(u, { cache: 'no-cache' }).then((r) => r.arrayBuffer ? r.arrayBuffer() : null))); })();
        await Promise.race([job, new Promise((r) => setTimeout(r, 8000))]);
      } catch (e) { /* ข้าม */ }
      location.reload();
    }
    chip.addEventListener('click', doUpdate);
  })();
  (function guide() {
    const DAY = 86400000, TTL_DAYS = 7; let flagOn = true, rec = null, last = '';
    try { fetch('/api/sim/flags', { cache: 'no-store' }).then((r) => r.json()).then((j) => { flagOn = !(j && j.guideBlink === false); }).catch(() => {}); } catch (e) { /* ข้าม */ }
    const pid = () => (window.__simPlayer && (window.__simPlayer.id || window.__simPlayer.name)) || (window.__simAdmin ? 'admin' : 'guest');
    function persist() { try { localStorage.setItem(rec.key, JSON.stringify({ first: rec.first, seen: rec.seen })); } catch (e) { /* ข้าม */ } }
    function load() {
      const key = 'simGuide:' + pid(); if (rec && rec.key === key) return rec; let o = null; try { o = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { o = null; }
      if (!o || !o.first) o = { first: Date.now(), seen: {} }; o.seen = o.seen || {}; o.key = key; rec = o; persist(); return rec;
    }
    const hasWater = () => !!state.cfg && state.water > 0.01, stocked = () => !!(state.pop || state.stocked);
    const ageD = () => (state.pop ? Math.max(0, (state.simSec - (state.pop.t0 || 0)) / 86400) : 0);
    const fed = () => ((state.cost && state.cost.feedBaht) || 0) > 0 || !!(state.pop && state.pop.stats && state.pop.stats.fed > 0);
    const catCard = (word) => () => qsa('#catGrid .cat-item').filter((c) => ((window.__thText ? window.__thText(c.querySelector('b')) : (c.querySelector('b') || {}).textContent) || '').indexOf(word) === 0);
    const waterFull = () => !!state.cfg && state.water >= (Number(state.cfg.level) || 0) - 0.02 && state.water > 0.01, canStock = () => hasWater() && !stocked() && state.water >= 0.8, needFeed = () => stocked() && !fed(),   /* ปล่อยกุ้งเสร็จแล้วยังไม่เคยให้อาหาร → จัดการ/อาหารกุ้ง/4 ปุ่มวิธีหว่านกระพริบทันที (เจ้าของสั่ง 2026-12-11 เดิมรอกุ้งอายุ ≥1 วัน) */ prep = () => hasWater() && !stocked();
    const STEPS = [
      // หน้าหลัก 3 ปุ่มเริ่มต้น
      { id: 'edgeL0', sel: '#edgeL', when: () => true }, { id: 'edgeR0', sel: '#edgeR', when: () => true }, { id: 'cat0', sel: '#catBtn', when: waterFull }, { id: 'cardAer', els: catCard('เครื่องตีน้ำ'), when: waterFull },
      // ยังไม่มีน้ำเข้าบ่อ: ฟันเฟืองสูบน้ำ/เติมน้ำ (หน้าการ์ด) + โรงสูบน้ำในฉาก 3 มิติ
      { id: 'gearRes', sel: '.gear-btn[data-pump="reservoir"]', when: () => !hasWater() }, { id: 'gearCul', sel: '.gear-btn[data-pump="culture"]', when: () => !hasWater() }, { id: 'pump3d', g: 'pump', when: () => !hasWater() },
      // มีน้ำแล้ว ยังไม่ปล่อยกุ้ง (ช่วงเตรียมน้ำ): สิ่งมีชีวิตในน้ำ → กุ้ง + ถังผสมในฉาก (ปรับค่าน้ำ)
      { id: 'bio1', sel: '#bioBtn', when: canStock }, { id: 'bioShrimp', sel: '[data-bio="shrimp"]', when: canStock }, { id: 'tankBig', g: 'tank', when: prep }, { id: 'tankSmall', g: 'tankP', when: prep },
      // หน้าต่างรถขนส่งลูกกุ้ง (ก่อนปล่อย): ปรับอุณหภูมิ + ไหว้บ่อ กระพริบ (เจ้าของสั่ง 2026-12-11)
      { id: 'truckAcc', sel: '#truckAcc', when: () => !$('truckBox').hidden }, { id: 'truckRitual', sel: '#truckRitual', when: () => !$('truckBox').hidden },
      // ปล่อยกุ้งแล้ว: เวลา → เพิ่มรายการ/บันทึก
      { id: 'time1', sel: '#chipTimeBtn', when: stocked }, { id: 'alAdd', sel: '#alAdd', when: stocked }, { id: 'alSave', sel: '#alSave', when: stocked },
      // ปล่อยกุ้งเสร็จแล้วยังไม่ให้อาหาร: จัดการ → อาหารกุ้ง → 4 ปุ่มวิธีหว่าน
      { id: 'edgeLfeed', sel: '#edgeL', when: needFeed }, { id: 'actFeed', sel: '[data-act="feed"]', when: needFeed },
      { id: 'feedSetBtn', sel: '#feedSetBtn', when: needFeed }, { id: 'boatMode', sel: '#boatMode', when: needFeed }, { id: 'boatSides', sel: '#boatSides', when: needFeed }, { id: 'boatGo', sel: '#boatGo', when: needFeed },
      // กุ้งอายุครบ 7 วัน: คลัง → เครื่องหว่านอาหาร ; ปล่อยกุ้งแล้ว: คลัง → ถาดเช็คอาหาร (ยอ)
      { id: 'cat7', sel: '#catBtn', when: () => stocked() && ageD() >= 7 }, { id: 'cardFeeder', els: catCard('เครื่องหว่านอาหาร'), when: () => stocked() && ageD() >= 7 },
      { id: 'cat14', sel: '#catBtn', when: () => stocked() && ageD() >= 14 }, { id: 'cardSludge', els: catCard('ปั๊มดูดเลน'), when: () => stocked() && ageD() >= 14 },
      { id: 'catTray', sel: '#catBtn', when: stocked }, { id: 'cardTray', els: catCard('ถาดเช็คอาหาร'), when: stocked }
    ];
    const elsOf = (s) => (s.els ? s.els() : s.sel ? qsa(s.sel) : []);
    function activeSteps() {
      if (!flagOn || window.__coachOn || window.__spectate || !state.started || !state.cfg) return [];   /* มีปุ่มแนะนำแล้ว ปิดกระพริบแบบเดิม (เจ้าของเลือก 2026-12-24) */
      const r = load(); if (Date.now() - r.first > TTL_DAYS * DAY) return [];
      return STEPS.filter((s) => !r.seen[s.id] && s.when());
    }
    function tick() {
      const act = activeSteps(), on = new Set(), g = { pump: false, tank: false, tankP: false };
      act.forEach((s) => { if (s.g) g[s.g] = true; else elsOf(s).forEach((e) => on.add(e)); });
      qsa('.guide-blink').forEach((e) => { if (!on.has(e)) e.classList.remove('guide-blink'); }); on.forEach((e) => e.classList.add('guide-blink'));
      const sig = g.pump + '|' + g.tank + '|' + g.tankP; if (sig !== last) { last = sig; window.__p3Guide = g; } else if (!window.__p3Guide) window.__p3Guide = g;
    }
    function mark(ids) { if (!rec) return; let ch = false; ids.forEach((i) => { if (!rec.seen[i]) { rec.seen[i] = 1; ch = true; } }); if (ch) { persist(); tick(); } }
    // กดเข้าไปที่เป้าหมายที่กำลังกระพริบ = รับรู้แล้ว
    document.addEventListener('click', (ev) => { const tg = ev.target; if (!tg || !tg.closest) return; const hit = activeSteps().filter((s) => !s.g && elsOf(s).some((e) => e === tg || e.contains(tg))).map((s) => s.id); if (hit.length) mark(hit); }, true);
    // เปิดหน้าต่างสูบน้ำ / การ์ดถังผสม = รับรู้ขั้นตอนในฉาก 3 มิติ
    [['pumpBox', ['pump3d', 'gearRes', 'gearCul']], ['tankCard', ['tankBig']], ['ptankCard', ['tankSmall']]].forEach(([id, ids]) => { const el = $(id); if (!el) return; new MutationObserver(() => { if (!el.hidden) mark(ids); }).observe(el, { attributes: true, attributeFilter: ['hidden'] }); });
    window.__guideTick = tick; setInterval(tick, 700);
  })();

  /* ข้อมูลให้ปุ่มแนะนำ 🧭 (coach.js) : แอดมิน + werty647 เสมอ ; คนอื่นเมื่อเปิดสวิตช์ coach ในหลังบ้าน */
  window.__coachSave = () => { try { saveGame(true); } catch (e) { /* ข้าม */ } };
  let coachAge = { t: 0, v: null };
  window.__funnel = () => ({ started: !!state.started, water: !!(state.started && ((state.water || 0) > 0 || (state.pumps && (state.pumps.reservoir || state.pumps.culture)))), stocked: !!(state.started && (state.stocked || state.pop || (state.cfg && state.cfg.stockPlan))) });
  window.__coachCtx = () => {
    const f = window.__simFlags || {}, pl = window.__simPlayer || {}, nm = String(pl.name || pl.id || '').toLowerCase();
    const show = !!(state.started && state.cfg && !window.__spectate && (f.coach || window.__simAdminUi || window.__simAdmin || pl.admin || nm === 'werty647'));
    if (!show) return { show: false };
    if (Date.now() - coachAge.t > 3000 || !coachAge.v) coachAge = { t: Date.now(), v: hvPond() };
    const risk = ((riskRes && riskRes.R) || []).slice().sort((a, b) => b[0] - a[0]).map((q) => alertKeyOf(q[1])), pop = state.pop;
    return { show: true, cfg: state.cfg, water: state.water || 0, stocked: !!(state.stocked || pop), simSec: state.simSec || 0, speed: state.speed, pumpRes: !!(state.pumps && state.pumps.reservoir), pumpCul: !!(state.pumps && state.pumps.culture), srcMin: SRC_MIN,
      age: coachAge.v.age || 0, hvOk: !!coachAge.v.ok, hvMode: !!window.__harvestModeOn, fed: ((state.cost && state.cost.feedBaht) || 0) > 0 || !!(pop && pop.stats && pop.stats.fed > 0), risk, harvested: !!(state.cfg.harvestLog && state.cfg.harvestLog.length) };
  };

  // ===== ผู้เล่นออนไลน์ + เข้าเยี่ยมฟาร์ม (ล็อกอิน LINE เท่านั้น) — เจ้าของสั่ง 2026-12-10 =====
  (function social() {
    const PING_MS = 8000; let curOut = null, visitSeen = false, timer = null, lastOut = null, reqShown = null, watchersN = 0, listOpen = false;   // PING_MS ปกติ 8 วิ (เดิม 15) ; มีคำขอ/กำลังเข้าชม/มีผู้ชม/เปิดรายชื่อ = 3 วิ (เจ้าของสั่งแก้ช้า 2026-12-13)
    /* รุ่นเครื่องที่ใช้เล่น (ให้หลังบ้านดูว่าคนที่หลุดบ่อยใช้อะไร) — Android บอกรุ่นได้, iPhone บอกได้แค่เวอร์ชัน iOS */
    const devInfo = { app: !!((window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone), mem: navigator.deviceMemory || null, model: '', os: '' };
    try { if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) navigator.userAgentData.getHighEntropyValues(['model', 'platformVersion']).then((v) => { devInfo.model = v.model || ''; devInfo.os = v.platformVersion || ''; }).catch(() => {}); } catch (e) { /* ข้าม */ }
    const post = (p, b) => fetch('/api/game/social' + p, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p === '/ping' ? Object.assign({ dev: devInfo }, b) : b || {}) }).then((r) => r.json().then((j) => ({ ok: r.ok, j })));
    const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const farmSum = () => {
      if (window.__spectate) return null; const c = state.cfg, o = { name: c ? c.name : '', day: state.started ? Math.floor(state.simSec / 86400) : 0, stocked: !!state.stocked };
      if (c) {
        o.rai = c.rai; o.sal = c.salinity;
        if (state.stocked || state.pop) {   // ปล่อยกุ้งแล้ว: ส่งจำนวนที่ลง สายพันธุ์ และความหนาแน่น
          const p = state.pop || state.popSaved || {}, st = (p.stats && p.stats.stocked) || p.n || c.stock || 0, S = window.Shrimp && Shrimp.STRAINS && Shrimp.STRAINS[p.strain];
          o.stock = st; o.strain = S ? S.name : ''; o.dens = c.rai && st ? Math.round(st / (c.rai * 1600 * Math.max(0.3, state.water || 0)) * 10) / 10 : 0;
        }
      }
      return o;
    };
    function watchUi(ws) {   /* ฝั่งเจ้าของฟาร์ม: แสดงโปรไฟล์ผู้เข้าชมไว้บนฉาก (คนเดียว = รูป+ชื่อ ; มากกว่า 1 = จำนวนคนที่ชม) */
      { const sw = $('socWatch'); window.__watchNames = ws.map((w) => w.name); if (sw) { if (ws.length && !window.__spectate) { sw.textContent = '👀 ' + ws.length; sw.classList.add('on'); } else sw.classList.remove('on'); } }   /* จอเล็ก: ชิป 👀 N ในกลุ่มปุ่มล่างซ้าย */
      const el = $('watchHud'); if (!el) return; if (!ws.length || window.__spectate) { el.hidden = true; return; }
      const av = (w) => (w.pic ? '<img src="' + esc(w.pic) + '" alt="">' : '<span class="wav">👤</span>');
      el.innerHTML = ws.length === 1 ? av(ws[0]) + '<span><b>' + esc(ws[0].name) + '</b> กำลังชมฟาร์มของคุณ</span>' : ws.slice(0, 3).map(av).join('') + '<span><b>' + ws.length + ' คน</b>กำลังชมฟาร์มของคุณ</span>'; el.hidden = false;
    }
    function place() { const cr = $('credit'); if (!cr || !cr.offsetWidth) return; const st = document.documentElement.style; const pm = $('p3PondMode'), cb = $('coachBtn'); st.removeProperty('--chip-w'); st.setProperty('--chip-w', Math.max(cr.offsetWidth, pm ? pm.offsetWidth : 0) + 'px'); st.setProperty('--coach-w', (cb && cb.offsetWidth ? cb.offsetWidth + 8 : 0) + 'px'); window.__chipPlace = place; st.setProperty('--credit-w', (cr.offsetWidth + 8) + 'px'); st.setProperty('--credit-bw', cr.offsetWidth + 'px'); st.setProperty('--credit-h', cr.offsetHeight + 'px'); st.setProperty('--credit-fs', getComputedStyle(cr).fontSize); }
    { const cr = $('credit'); if (cr && window.ResizeObserver) { const ro = new ResizeObserver(() => requestAnimationFrame(place)); ro.observe(cr); const pm = $('p3PondMode'); if (pm) ro.observe(pm); } }   /* ปุ่มเลือกบ่อ (.p3pm) ใช้ขนาดเดียวกับชิปโปรไฟล์ */
    function reqUi(inc) {
      if (!inc.length) { if (reqShown) { reqShown = null; $('visitReq').hidden = true; } return; }
      const q = inc[0]; if (reqShown !== q.id) { reqShown = q.id; if (window.__perfNote) window.__perfNote('reqSeen', (300 - q.left) * 1000); $('visitReqTxt').textContent = (q.from.name || 'ผู้เล่น') + ' ขอเข้าชมฟาร์มของคุณ (ดูอย่างเดียว ควบคุมอะไรไม่ได้) — ไม่ตอบภายใน 5 นาทีคำขอจะหมดเวลา'; $('visitReq').hidden = false; }
    }
    function outUi(o) {
      const prev = lastOut; lastOut = o ? o.status + ':' + o.id : null; if (!o || lastOut === prev) return;
      if (window.__spectate) return;   /* อยู่ในหน้าโหมดชมอยู่แล้ว ห้ามเปิดซ้ำ (เคยวนลูปโหลดไปมา) */
      if (o.status !== 'accepted') $('visitGo').hidden = true;
      if (o.status === 'accepted') { if (window.__perfNote) window.__perfNote('acceptSeen', (1800 - o.left) * 1000); showVisitGo(o); }   /* เด้งหน้าต่างในหน้าที่เล่นอยู่เลย ไม่โหลดหน้าใหม่ (เจ้าของสั่ง 2026-12-10) */
      else if (o.status === 'declined') toast('❌ ' + o.to.name + ' ไม่อนุญาตให้เข้าชมครั้งนี้');
      else if (o.status === 'busy') toast('⏳ ' + o.to.name + ' กำลังเข้าชมฟาร์มคนอื่นอยู่ ลองขอใหม่ภายหลัง');
      else if (o.status === 'expired') toast('⌛ คำขอเข้าชมหมดเวลา (เจ้าของฟาร์มไม่ตอบใน 5 นาที)');
      else if (o.status === 'ended' && prev && /^accepted/.test(prev)) { toast('จบการเข้าชมฟาร์มแล้ว'); if (window.__leaveSpectate) window.__leaveSpectate(true); }
    }
    /* แถบกิจกรรมเพื่อน: "ชื่อ : ทำอะไร" วนทีละคน */
    let feed = [], evq = [], notes = [], noteI = 0, evSeen = null, actTimer = null, kind = '';   /* kind = สิ่งที่โชว์อยู่: ev ข่าว • act กิจกรรม • note ข้อความหลังบ้าน • '' ว่าง */
    const ACT_MS = 15000, shown = new Set();   /* กิจกรรมแต่ละรายการแสดงครั้งเดียว ไม่วนซ้ำ (เจ้าของสั่ง 2026-12-24) */
    const turn = new Map(); let turnN = 0;   /* คิวหมุนตามคน: คนที่ไม่ได้ขึ้นนานสุดได้ก่อน คนที่ทำหลายอย่างจะไม่กินคิวคนอื่น ; ไม่แสดงของตัวเอง (เจ้าของสั่ง 2026-12-29) */
    const fresh = () => feed.filter((f) => f.pid !== window.__socMe && !shown.has(f.pid + ':' + f.n)).sort((a, b) => (turn.get(a.pid) || 0) - (turn.get(b.pid) || 0))[0];
    function actShow() {
      clearTimeout(actTimer); actTimer = setTimeout(actShow, ACT_MS);
      const box = $('actFeed'); if (!box || document.hidden || picker) return;
      target = null; box.style.cursor = '';
      const off = window.__spectate || (window.__simFlags && window.__simFlags.actFeed === false);
      let who = '', text = ''; kind = '';
      if (!off) {
        const ev = evq.shift(), f = ev ? null : fresh();
        if (ev) { kind = 'ev'; who = ev.name; text = ev.text; }
        else if (f) { kind = 'act'; who = f.name; text = f.act; turn.set(f.pid, ++turnN); if (stickersOn()) target = f; shown.add(f.pid + ':' + f.n); if (shown.size > 300) shown.delete(shown.values().next().value); }
        else if (notes.length) { kind = 'note'; text = notes[noteI++ % notes.length]; }
      }
      box.style.visibility = kind ? 'visible' : 'hidden'; if (!kind) return;
      box.textContent = ''; if (who) { const n = document.createElement('b'); n.textContent = who; box.append(n, ' : ' + text); } else box.textContent = '📣 ' + text;
      if (target) { box.style.cursor = 'pointer'; const hint = document.createElement('span'); hint.className = 'st-hint'; hint.innerHTML = window.__stickers[2].svg; box.prepend(hint, ' '); }   /* กดได้ = มีหน้ายิ้มเล็กหน้าข้อความ (ไม่โดนตัดตอนจอแคบ) */
      if (box.animate) box.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], 350);
    }
    /* สติกเกอร์: กดข้อความกิจกรรมของเพื่อน → เลือก → เจ้าของข้อความเห็นรูปเรา + สติกเกอร์ลอยขึ้น */
    let target = null, picker = null, pickT = null;
    const stickersOn = () => !!window.__stickers && !(window.__simFlags && window.__simFlags.actSticker === false);
    function closePick() { if (!picker) return; picker.remove(); picker = null; clearTimeout(pickT); clearTimeout(actTimer); actTimer = setTimeout(actShow, 3000); }
    function openPick(f) {
      closePick(); picker = document.createElement('div'); picker.className = 'st-pick';
      window.__stickers.forEach((st, i) => { const b = document.createElement('button'); b.type = 'button'; b.title = st.label; b.setAttribute('aria-label', st.label); b.innerHTML = st.svg;
        b.addEventListener('click', async () => { closePick(); try { const { ok, j } = await post('/react', { to: f.pid, n: f.n, s: i }); toast(ok ? 'ส่งสติกเกอร์ให้ ' + f.name + ' แล้ว' + (j.broke ? ' (เครดิตไม่พอ เพื่อนไม่ได้เครดิต)' : '') : j.error || 'ส่งไม่สำเร็จ'); if (ok && j.credit && window.__creditGain) window.__creditGain(j.credit); } catch (e) { toast('ส่งไม่สำเร็จ'); } });
        picker.appendChild(b); });
      $('stage').appendChild(picker); clearTimeout(actTimer); pickT = setTimeout(closePick, 8000);
    }
    $('actFeed').addEventListener('click', () => { if (picker) closePick(); else if (target) openPick(target); });
    document.addEventListener('pointerdown', (e) => { if (picker && !picker.contains(e.target) && !$('actFeed').contains(e.target)) closePick(); }, true);
    function floatSticker(m, delay) {
      setTimeout(() => {
        const st = window.__stickers && window.__stickers[m.s]; if (!st || !stickersOn()) return;
        const d = document.createElement('div'); d.className = 'st-float';
        const av = document.createElement(m.pic ? 'img' : 'span'); av.className = 'st-av'; if (m.pic) { av.referrerPolicy = 'no-referrer'; av.alt = ''; av.src = m.pic; } else av.textContent = '👤';
        const ic = document.createElement('span'); ic.className = 'st-ic'; ic.innerHTML = st.svg;
        const tx = document.createElement('span'); tx.className = 'st-tx'; const nm = document.createElement('b'); nm.textContent = m.name; const sm = document.createElement('small'); sm.textContent = m.text; tx.append(nm, sm);
        if (window.__clickSound) window.__clickSound.bell();
        d.append(av, ic, tx); d.style.marginLeft = Math.round(Math.random() * 60 - 30) + 'px'; $('stage').appendChild(d); setTimeout(() => d.remove(), 5200);
      }, delay);
    }
    /* ข่าวและกิจกรรมใหม่ขึ้นแทนข้อความหลังบ้าน/แถบว่างทันที ; รอบแรกไม่เล่นข่าวเก่าย้อนหลัง */
    function actFeed(j) {
      window.__socMe = (j.me && j.me.id) || window.__socMe;   /* ต้องรู้ตัวเองก่อน กิจกรรมของเราจะได้ไม่กดได้ */
      (Array.isArray(j.inbox) ? j.inbox : []).forEach((m, i) => floatSticker(m, i * 900));
      feed = Array.isArray(j.feed) ? j.feed : []; notes = Array.isArray(j.notes) ? j.notes : [];
      const es = Array.isArray(j.events) ? j.events : [], top = es.reduce((m, e) => Math.max(m, e.n), 0);
      if (evSeen === null) evSeen = top || Date.now() - 1000; else { evq = evq.concat(es.filter((e) => e.n > evSeen)).slice(-6); evSeen = Math.max(evSeen, top); }
      if (!actTimer || (evq.length && kind !== 'ev') || ((kind === '' || kind === 'note') && fresh())) actShow();
    }
    /* บอกเซิร์ฟเวอร์ตอนพักหน้าจอ/ปิดเกม */
    let leaving = false;
    const sendState = (st) => { if (!window.__simPlayer || window.__spectate) return; try { fetch('/api/game/social/state', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ s: st }) }).catch(() => {}); } catch (e) { /* ข้าม */ } };
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (!leaving) sendState('away'); } else leaving = false; });
    window.addEventListener('pagehide', () => { leaving = true; sendState('left'); });
    window.addEventListener('pageshow', () => { leaving = false; });
    async function ping() {
      if (!window.__simPlayer || document.hidden) return;
      if (window.__myActs && window.__myActs.length) window.__myAct = window.__myActs.shift();
      try { const { ok, j } = await post('/ping', { farm: farmSum(), act: window.__myAct && Date.now() - window.__myAct.at < 15 * 60000 ? window.__myAct.t : '', actId: window.__myAct ? window.__myAct.at : 0 }); if (!ok) return; actFeed(j); $('soc').hidden = false; $('socN').textContent = String(j.online); if (typeof j.total === 'number') { $('socTN').textContent = String(j.total); $('socTotal').hidden = false; } $('socVisit').classList.toggle('soc-blink', j.online > 1 && !visitSeen && !window.__spectate);   /* มีผู้เล่นอื่นออนไลน์ → ปุ่มเยี่ยมฟาร์มกระพริบทุกครั้งที่เข้าเกม จนกว่าจะกดเข้าไปดู (เจ้าของสั่ง 2026-12-11) */ place(); reqUi(j.incoming || []); curOut = j.outgoing || null; outUi(j.outgoing);
        window.__socMe = (j.me && j.me.id) || window.__socMe; watchUi(j.watchers || []); const w = (j.watchers || []).length; $('socChat').hidden = w < 1; if (w > watchersN) { toast('👀 มีคนเข้าชมฟาร์มของคุณ'); window.__socWatchers = w; lastFullReset(); pushSnap(); } watchersN = w; window.__socWatchers = w; if (listOpen) renderList();
      } catch (e) { /* เครือข่ายสะดุด ข้าม */ }
    }
    // รายละเอียดฟาร์มในรายการขอเข้าชม: ปล่อยกุ้งแล้ว = บ่อกี่ไร่ • ลงกี่ตัว • สายพันธุ์ • ความเค็ม • ความหนาแน่น (ดูความเข้มข้นการเลี้ยงของแต่ละคน)
    function farmDetail(f) {
      if (!f || !f.name) return ''; const bits = [];
      if (f.rai) bits.push('บ่อ ' + f.rai + ' ไร่');
      if (f.stocked && f.stock) bits.push('ลง ' + Number(f.stock).toLocaleString('en-US') + ' ตัว');
      if (f.stocked && f.strain) bits.push('สายพันธุ์ ' + esc(f.strain));
      if (f.sal != null) bits.push('ความเค็ม ' + f.sal + ' ppt');
      if (f.stocked && f.dens) bits.push('หนาแน่น ' + f.dens + ' ตัว/ลบ.ม.');
      return bits.length ? '<br>' + bits.join(' • ') : '';
    }
    let online = []; const closeVisit = () => { listOpen = false; $('visitBox').hidden = true; };
    { const c = $('visitBox').querySelector('.pick-card'), mark = () => { $('visitList')._scAt = Date.now(); }; c.addEventListener('scroll', mark, { passive: true }); c.addEventListener('touchmove', mark, { passive: true }); }
    async function renderList() {
      const box = $('visitList');
      try { const j = await (await fetch('/api/game/social/online', { credentials: 'same-origin', cache: 'no-store' })).json(); const ps = j.players || [];
        const pend = curOut && curOut.status === 'pending' ? '<div class="vrow"><span class="vt"><b>📨 รอ ' + esc(curOut.to && curOut.to.name) + ' ตอบรับ…</b><small class="muted">คุณส่งคำขอเข้าชมไว้แล้ว (ส่งคำขอใหม่ไม่ได้จนกว่าจะตอบ/ยกเลิก)</small></span><button class="btn small ghost" data-cancel="' + esc(curOut.id) + '" type="button">ยกเลิกคำขอ</button></div>' : '';
        const html = pend + (ps.length ? ps.map((p) => '<div class="vrow"><span class="vav">' + (p.pic ? '<img src="' + esc(p.pic) + '" alt="">' : '👤') + '</span><span class="vt"><b>' + esc(p.name) + '</b><small class="muted">' + (p.farm && p.farm.name ? esc(p.farm.name) + ' • ' + (p.farm.stocked ? 'เลี้ยงมา ' + p.farm.day + ' วัน' : 'กำลังเตรียมบ่อ') : 'กำลังตั้งค่าฟาร์ม') + farmDetail(p.farm) + '</small></span><button class="btn small" data-v="' + esc(p.id) + '" type="button">ขอเข้าชม</button>' + (window.__dm && window.__dm.on() ? '<button class="btn small ghost" data-dm="' + esc(p.id) + '" type="button">💬 แชท</button><button class="btn small ghost" data-greet="' + esc(p.id) + '" type="button"' + (window.__dm.greeted(p.id) ? ' disabled>✓ ทักแล้ว' : '>👋 ทักทาย') + '</button>' : '') + '</div>').join('') : '<div class="muted">ยังไม่มีผู้เล่นคนอื่นออนไลน์ตอนนี้</div>'); if (box._h !== html && Date.now() - (box._scAt || 0) > 1500) { box._h = html; box.innerHTML = html; }   /* วาดใหม่เฉพาะตอนข้อมูลเปลี่ยนและไม่ได้กำลังเลื่อนอยู่ (เลื่อนแล้วอืด) */
        online = ps; if (window.__dm) { if (window.__dm.on()) window.__dm.threads($('dmThreads'), false, closeVisit); else $('dmThreads').textContent = ''; }
      } catch (e) { box._h = ''; box.innerHTML = '<div class="muted">โหลดรายชื่อไม่สำเร็จ ลองใหม่อีกครั้ง</div>'; }
    }
    $('socOnline').addEventListener('click', () => { ping(); toast('🟢 ออนไลน์ตอนนี้ ' + $('socN').textContent + ' คน (รวมคุณ)'); });
    $('socWatch').addEventListener('click', () => { toast('👀 กำลังชมฟาร์มของคุณ: ' + (window.__watchNames || []).join(', ')); });
    // แอดมิน (ผู้ใช้เลขาที่ล็อกอินอยู่) กด 👥 = เปิดสถิติผู้เล่นเกม (ข้อมูลชุดเดียวกับหน้าหลังบ้าน "ผู้เล่นเกม") ; ผู้เล่นทั่วไปได้ข้อความสั้น ๆ
    const fmtTh = (iso) => { try { return new Date(iso).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
    // แอดมินกด 👥 ในเกม = ชุดข้อมูลเดียวกับหลังบ้าน (การ์ดสถิติ / ออนไลน์พร้อมกันสูงสุด / ชนิดกุ้ง+สายพันธุ์ / รายชื่อผู้เล่นทั้งหมด ค้นหาได้ กดชื่อดูโปรไฟล์+สถานะเกมล่าสุด) — ตัวอักษรใหญ่ (เจ้าของสายตาไม่ชัด สั่ง 2026-12-13)
    let adm = null, admQ = '', admScroll = 0;
    const mk = (tag, text, css, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (css) e.style.cssText = css; if (cls) e.className = cls; return e; };
    const admBar = (box, rows, valKey, labKey, fmtV) => { const max = Math.max(1, ...rows.map((r) => r[valKey])); rows.forEach((r) => { const w = mk('div', null, 'display:grid;grid-template-columns:minmax(0,30%) minmax(0,1fr) auto;gap:6px;align-items:center;margin:4px 0;min-width:0'); w.appendChild(mk('span', r[labKey], 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0')); const tr = mk('div', null, 'height:12px;background:var(--panel2);border-radius:6px;overflow:hidden'); tr.appendChild(mk('i', null, 'display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,#22d3ee,#8b5cf6);width:' + Math.max(3, Math.round(r[valKey] / max * 100)) + '%')); w.appendChild(tr); w.appendChild(mk('b', fmtV ? fmtV(r) : String(r[valKey]), 'white-space:nowrap;font-size:.92em')); box.appendChild(w); }); };
    function admSec(body, title) { body.appendChild(mk('div', title, 'margin:14px 0 6px;color:#22d3ee;font-weight:800;font-size:1.05em')); }
    function drawAdmMain() {
      const body = $('admStatsBody'); body.textContent = ''; const g = adm.g, c = adm.c, s = adm.s;
      const cards = mk('div', null, null, 'adm-cards');
      [['ผู้เล่นทั้งหมด', g.total], ['ใหม่วันนี้', g.newToday], ['ใหม่ 7 วัน', g.new7d], ['ใหม่ 30 วัน', g.new30d], ['เข้าเกมวันนี้', g.activeToday], ['เข้าเกม 7 วัน', g.active7d], ['เข้าเกม 30 วัน', g.active30d], ['ถูกระงับ', g.suspended]].forEach(([k, v]) => { const d = mk('div', null, null, 'adm-card'); d.append(mk('b', String(v == null ? 0 : v)), mk('small', k)); cards.appendChild(d); }); body.appendChild(cards);
      if (c) body.appendChild(mk('div', c.cap ? '🔒 ช่วงทดสอบ: รับผู้เล่นใหม่ ' + c.cap + ' คน • เข้ามาแล้ว ' + c.used + ' • เหลือที่ว่าง ' + c.remaining : '🔓 ไม่จำกัดจำนวนผู้เล่น', null, 'adm-cap'));
      if (window.__surveyAdmin) window.__surveyAdmin(body);
      if (s) {
        admSec(body, '👥 ออนไลน์พร้อมกันสูงสุดต่อวัน (14 วันล่าสุด)'); body.appendChild(mk('div', s.best ? 'สูงสุดตลอดกาล ' + s.best.peak + ' คนพร้อมกัน (วันที่ ' + s.best.day + ')' : 'ยังไม่มีข้อมูล — เริ่มเก็บตั้งแต่อัปเดตระบบ', 'color:var(--muted);margin-bottom:4px'));
        const pk = s.peak.slice(-14), mx = Math.max(1, ...pk.map((d) => d.peak)), bars = mk('div', null, 'display:flex;align-items:flex-end;gap:5px;height:96px;padding:4px 2px');
        pk.forEach((d) => { const col = mk('div', null, 'flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;font-size:.78em;color:var(--muted)'); col.appendChild(mk('span', String(d.peak))); col.appendChild(mk('i', null, 'display:block;width:100%;border-radius:4px;background:linear-gradient(180deg,#22d3ee,#8b5cf6);height:' + Math.max(2, Math.round(d.peak / mx * 60)) + 'px')); col.appendChild(mk('span', d.day.slice(8))); bars.appendChild(col); }); body.appendChild(bars);
        admSec(body, '🦐 ชนิดกุ้งที่ผู้เล่นเลือกเลี้ยง (นับตอนเริ่มเกม)'); admBar(body, s.species, 'plays', 'label', (r) => r.plays + ' ครั้ง • ' + r.players + ' คน');
        admSec(body, '🧬 สายพันธุ์ลูกกุ้งที่เลือกปล่อย'); if (s.strains.length) admBar(body, s.strains, 'count', 'label', (r) => r.count + ' ครั้ง • ' + r.n30 + ' (30 วัน)'); else body.appendChild(mk('div', 'ยังไม่มีข้อมูล', 'color:var(--muted)'));
      }
      admSec(body, '🧑‍🌾 ผู้เล่นทั้งหมด (' + adm.all.length + ' คน) — กดชื่อเพื่อดูรายละเอียด');
      const inp = mk('input', null, 'width:100%;box-sizing:border-box;margin-bottom:8px;padding:12px 14px;font-size:18px;border-radius:10px;border:1px solid var(--line);background:#0e1730;color:var(--text)'); inp.type = 'text'; inp.placeholder = '🔍 ค้นหาชื่อผู้เล่น'; inp.value = admQ; body.appendChild(inp);
      const wrap = mk('div', null, 'max-height:46vh;overflow-y:auto;border:1px solid var(--line);border-radius:10px'); body.appendChild(wrap);
      const drawList = () => { wrap.textContent = ''; const q = admQ.trim().toLowerCase(), rows = adm.all.filter((p) => !q || p.name.toLowerCase().indexOf(q) >= 0 || (p.profile && String(p.profile.displayName).toLowerCase().indexOf(q) >= 0));
        const tb = mk('table', null, 'width:100%;border-collapse:collapse;font-size:1em'), hr = mk('tr'); rows.sort((a, b) => ((b.visits || 0) - (a.visits || 0)) || (new Date(b.lastLoginAt) - new Date(a.lastLoginAt))); ['#', 'ผู้เล่น', 'เข้าเล่นรวม (ครั้ง)', 'วัน'].forEach((x, xi) => hr.appendChild(mk('th', x, 'text-align:' + (xi >= 2 ? 'right' : 'left') + ';color:var(--muted);padding:8px 6px;position:sticky;top:0;background:#131a30;white-space:nowrap' + (xi === 3 ? ';padding-right:16px' : '')))); tb.appendChild(hr);   // เรียงตามเข้าเล่นรวม มาก→น้อย ; วันที่สมัคร/เข้าล่าสุดดูในหน้ารายละเอียด (เจ้าของสั่ง 2026-12-14)
        if (!rows.length) { const r = mk('tr'), td = mk('td', 'ไม่พบชื่อที่ค้นหา', 'padding:10px'); td.colSpan = 4; r.appendChild(td); tb.appendChild(r); }
        rows.forEach((p, ri) => { const r = mk('tr', null, 'cursor:pointer'), nm = mk('td', null, 'padding:10px 6px;border-top:1px solid rgba(255,255,255,.07)'); if (p.picture) { const im = document.createElement('img'); im.alt = ''; im.referrerPolicy = 'no-referrer'; im.src = p.picture; im.style.cssText = 'width:26px;height:26px;border-radius:50%;vertical-align:middle;margin-right:8px'; nm.appendChild(im); } nm.appendChild(document.createTextNode((p.test ? '🧪 ' : '') + p.name + (p.suspended ? ' (ถูกระงับ)' : '')));
          const d0 = mk('td', String(ri + 1), 'padding:10px 6px;border-top:1px solid rgba(255,255,255,.07);color:var(--muted);font-size:.88em'), d1 = mk('td', String(p.visits || 0), 'padding:10px 6px;border-top:1px solid rgba(255,255,255,.07);text-align:right;font-weight:800;font-size:1.05em'), d2 = mk('td', String(p.visitDays || 0), 'padding:10px 16px 10px 6px;border-top:1px solid rgba(255,255,255,.07);text-align:right;font-size:.88em;color:var(--muted)'); r.append(d0, nm, d1, d2); r.addEventListener('click', () => { admScroll = wrap.scrollTop; drawAdmPlayer(p); }); tb.appendChild(r); });
        wrap.appendChild(tb); };
      drawList(); inp.addEventListener('input', () => { admQ = inp.value; drawList(); }); wrap.scrollTop = admScroll;
    }
    function drawAdmPlayer(p) {
      const body = $('admStatsBody'); body.textContent = ''; const back = mk('button', '← กลับรายชื่อ', 'margin-bottom:8px', 'btn small'); back.type = 'button'; back.addEventListener('click', drawAdmMain); body.appendChild(back);
      const head = mk('div', null, 'display:flex;gap:10px;align-items:center;margin-bottom:6px'); if (p.picture) { const im = document.createElement('img'); im.alt = ''; im.referrerPolicy = 'no-referrer'; im.src = p.picture; im.style.cssText = 'width:44px;height:44px;border-radius:50%'; head.appendChild(im); } head.appendChild(mk('b', (p.test ? '🧪 ' : '') + p.name + (p.suspended ? ' (ถูกระงับ)' : ''), 'font-size:1.25em')); body.appendChild(head);
      const kv = (k, v) => { const r = mk('div', null, 'display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px dashed var(--line)'); r.appendChild(mk('span', k, 'color:var(--muted)')); r.appendChild(mk('b', v == null || v === '' ? '–' : String(v), 'text-align:right')); body.appendChild(r); }, num = (v) => (v == null ? null : Number(v).toLocaleString('en-US'));
      admSec(body, 'บัญชี'); kv('สมัครครั้งแรก', fmtTh(p.createdAt)); kv('เข้าเกมล่าสุด', fmtTh(p.lastLoginAt)); kv('เครื่องที่ใช้', p.device || 'ยังไม่มีข้อมูล'); kv('เข้าเล่นรวมทั้งหมด', (p.visits || 0) + ' ครั้ง ใน ' + (p.visitDays || 0) + ' วัน');
      admSec(body, 'โปรไฟล์ที่ผู้เล่นกรอกเอง'); if (p.profile) { kv('ชื่อที่ใช้', p.profile.displayName); kv('สถานะ', p.profile.status); kv('จังหวัด', p.profile.province); kv('ประสบการณ์เลี้ยงกุ้ง', p.profile.exp); kv('อัปเดตโปรไฟล์ล่าสุด', fmtTh(p.profile.updatedAt)); } else body.appendChild(mk('div', 'ยังไม่เคยกรอก/อัปเดตโปรไฟล์', 'color:var(--muted)'));
      admSec(body, 'สถานะเกมล่าสุด'); if (p.game) { const q = p.game; kv('บันทึกล่าสุดเมื่อ', fmtTh(q.at)); kv('ชื่อฟาร์ม', q.farm); kv('ชนิดกุ้ง', q.speciesLabel); kv('สายพันธุ์', q.stocked ? q.strainLabel : 'ยังไม่ปล่อยกุ้ง'); kv('ขนาดบ่อ', q.rai != null ? q.rai + ' ไร่' : null); kv('ลงกุ้ง', q.stock != null ? num(q.stock) + ' ตัว' : null); kv('อายุกุ้ง', q.age != null ? q.age + ' วัน' : null); kv('กุ้งที่ยังมีชีวิต', q.alive != null ? num(q.alive) + ' ตัว' : null); kv('ระดับน้ำ', q.water != null ? Number(q.water).toFixed(2) + ' ม.' : null); kv('ต้นทุนสะสม', q.spent != null ? '฿' + num(q.spent) : null); kv('เวลาในเกม', q.gameDays != null ? q.gameDays + ' วัน' : null); } else body.appendChild(mk('div', 'ยังไม่มีข้อมูล — ผู้เล่นต้องเข้าเล่นเกมหลังอัปเดตระบบนี้', 'color:var(--muted)'));
    }
    async function openAdmStats() {
      const body = $('admStatsBody'); body.textContent = ''; body.appendChild(mk('div', 'กำลังโหลด…', 'color:var(--muted)')); $('admStats').hidden = false; admQ = ''; admScroll = 0;
      try {
        const opt = { credentials: 'same-origin', cache: 'no-store' }, ok = (r) => (r.ok ? r.json() : null);
        const [rg, rc, ra, rs] = await Promise.all([fetch('/api/admin/game-players', opt), fetch('/api/admin/game-cap', opt), fetch('/api/admin/game-players/all', opt), fetch('/api/admin/game-stats', opt)]);
        if (!rg.ok) throw new Error('forbidden'); adm = { g: await rg.json(), c: await ok(rc), all: ((await ok(ra)) || {}).players || [], s: await ok(rs) }; drawAdmMain();
      } catch (e) { $('admStats').hidden = true; toast('👥 ผู้เล่นทั้งหมดที่ลงทะเบียน ' + $('socTN').textContent + ' คน'); }
    }
    $('socTotal').addEventListener('click', () => { $('gfxBox').hidden = true; if (window.__simSecretaryUser || window.__simAdmin) openAdmStats(); else toast('👥 ผู้เล่นทั้งหมดที่ลงทะเบียน ' + $('socTN').textContent + ' คน'); });
    $('admStatsClose').addEventListener('click', () => { $('admStats').hidden = true; }); $('admStats').addEventListener('click', (e) => { if (e.target === $('admStats')) $('admStats').hidden = true; });
    $('socVisit').addEventListener('click', () => { visitSeen = true; $('socVisit').classList.remove('soc-blink'); listOpen = true; $('visitBox').hidden = false; $('visitList')._h = ''; $('visitList').innerHTML = '<div class="muted">กำลังโหลด…</div>'; renderList(); });
    $('visitClose').addEventListener('click', () => { listOpen = false; $('visitBox').hidden = true; });
    $('visitBox').addEventListener('click', (e) => { if (e.target === $('visitBox')) { listOpen = false; $('visitBox').hidden = true; } });   // แตะพื้นที่นอกกล่อง = ปิด (เหมือนปุ่มปิด) เจ้าของสั่ง 2026-12-13
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('visitBox').hidden) { listOpen = false; $('visitBox').hidden = true; } });
    $('visitList').addEventListener('click', async (ev) => { const cb = ev.target.closest('[data-cancel]'); if (cb) { cb.disabled = true; try { await post('/visit/end', { id: cb.dataset.cancel }); curOut = null; toast('ยกเลิกคำขอแล้ว'); renderList(); ping(); } catch (e) { cb.disabled = false; toast('ยกเลิกไม่สำเร็จ'); } return; }
      const grb = ev.target.closest('[data-greet]'); if (grb) { if (window.__dm) { grb.disabled = true; window.__dm.greet(grb.dataset.greet).then((ok) => { if (ok) grb.textContent = '✓ ทักแล้ว'; else grb.disabled = false; }); } return; }
      const dmb = ev.target.closest('[data-dm]'); if (dmb) { const p = online.find((x) => String(x.id) === dmb.dataset.dm); if (p && window.__dm) { closeVisit(); window.__dm.open(p); } return; }
      const b = ev.target.closest('[data-v]'); if (!b) return; b.disabled = true;
      try { const { ok, j } = await post('/visit', { toId: b.dataset.v }); if (!ok) { toast(j.error || 'ส่งคำขอไม่สำเร็จ'); b.disabled = false; return; } listOpen = false; $('visitBox').hidden = true; toast('📨 ส่งคำขอแล้ว รอเจ้าของฟาร์มอนุญาต (สูงสุด 5 นาที)'); window.__socKick(); } catch (e) { toast('ส่งคำขอไม่สำเร็จ'); b.disabled = false; } });
    $('visitYes').addEventListener('click', async () => { const id = reqShown; $('visitReq').hidden = true; if (id) { try { await post('/visit/respond', { id, accept: true }); toast('✅ อนุญาตให้เข้าชมแล้ว'); } catch (e) { /* ข้าม */ } reqShown = id; try { await ping(); lastFullReset(); pushSnap(); } catch (e) { /* ข้าม */ } window.__socKick(); } });
    $('visitNo').addEventListener('click', async () => { const id = reqShown; $('visitReq').hidden = true; if (id) { try { await post('/visit/respond', { id, accept: false }); } catch (e) { /* ข้าม */ } reqShown = id; ping(); } });
    // ---- เจ้าของฟาร์ม: ส่งสแนปชอตฟาร์มขึ้นเซิร์ฟเวอร์ทุก 8 วิ ตอนมีผู้เข้าชม (บีบอัด gzip) ----
    let lastFull = 0, snapBusy = false; const lastFullReset = () => { lastFull = 0; };
    async function pushSnap() {
      if (!(window.__socWatchers > 0) || !state.started || window.__spectate || document.hidden || snapBusy) return;
      snapBusy = true;
      try { const full = Date.now() - lastFull > 60000;   // ส่งเต็ม (พื้นบ่อ+ประชากรกุ้ง ซึ่งหนัก) นาทีละครั้ง ที่เหลือส่งแบบเบา (ลดการกระตุกของเครื่องเจ้าของฟาร์ม)
        const sd = buildSaveData(!full); if (sd.game) sd.game.chem = { pm: window.__p3PlumeMean ? window.__p3PlumeMean() : null, ph: window.__p3PHMean ? window.__p3PHMean() : null };   /* สารที่ยังกระจายไม่หมด + pH ที่เจ้าของเห็น ส่งให้ผู้ชมใช้ชุดเดียวกัน */
        sd.log = Array.from($('logBody').children).slice(0, 80).map((x) => ((window.__thText ? window.__thText(x) : x.textContent) || '').slice(0, 300)); const json = JSON.stringify({ full, data: sd });   /* แนบบันทึกเหตุการณ์ล่าสุด 80 รายการให้ผู้ชมดู */ let body, type = 'application/octet-stream';
        if (window.CompressionStream) body = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).blob(); else { body = json; type = 'application/json'; }
        const r = await fetch('/api/game/social/snapshot', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': type }, body });
        if (r.status === 409) lastFull = 0; else if (r.ok && full) lastFull = Date.now();
      } catch (e) { /* ข้าม */ } finally { snapBusy = false; }
    }
    setInterval(pushSnap, 10000);
    // ---- แชทระหว่างเยี่ยมฟาร์ม (เจ้าของสั่ง 2026-12-11): ห้องของเจ้าของฟาร์ม 1 ห้อง = เจ้าของ + ผู้ชมที่ได้รับอนุญาต · เก็บในหน่วยความจำเซิร์ฟเวอร์ ไม่บันทึกประวัติ · จบการเยี่ยม = ล้าง ----
    let chatHost = null, chatSeq = 0, chatTick = 0, chatUnread = 0;
    const chatCtx = () => (window.__spectate ? window.__spectate.hostId : (watchersN > 0 ? window.__socMe : null)) || null;
    const chatDots = () => { const on = chatUnread > 0; $('chatDot').hidden = $('specChatDot').hidden = !on; $('socChat').classList.toggle('chat-blink', on); $('specChat').classList.toggle('chat-blink', on); };   // มีข้อความใหม่ที่ยังไม่อ่าน: จุดแดง + ปุ่ม 💬 กระพริบ ทั้งฝั่งเจ้าของฟาร์มและผู้ชม (เจ้าของสั่ง 2026-12-11) ; เปิดแชทอ่านแล้วหยุด
    function chatReset() { chatFirst = true; chatHost = null; chatSeq = 0; chatUnread = 0; $('chatList').textContent = ''; $('chatBox').hidden = true; kbHide(); chatDots(); if (window.__dm) window.__dm.reset(); }
    let myChatName = '';
    function chatPaint(msgs) {
      const box = $('chatList'), me = window.__socMe;
      msgs.forEach((m) => { if (m.from === me && m.name) myChatName = m.name; const d = document.createElement('div'); d.className = 'chat-m' + (m.from === me ? ' me' : ''); const b = document.createElement('b'); b.textContent = m.name; const s = document.createElement('span'); s.textContent = m.text; d.append(b, s); box.appendChild(d); });
      while (box.children.length > 80) box.removeChild(box.firstChild);
      box.scrollTop = box.scrollHeight;
    }
    let liveSid = '';   // ห้องแชทสดตอนนี้ (ใช้ทำเครื่องหมายว่าอ่านแล้ว)
    let chatBusy = false, chatSending = false, chatFirst = true;   /* chatFirst: โพลครั้งแรกหลังเปิดห้องเป็นประวัติเก่า ไม่ส่งเสียง */   // กันโพลซ้อน/กดส่งซ้ำ: เดิมกดส่งแล้วโพลทันที ชนกับโพลตามเวลา ได้ข้อความเดียวกัน 2 รอบ → ขึ้นข้อความซ้ำ (เจ้าของแจ้ง 2026-12-11)
    async function chatPoll() { if (chatBusy || (window.__dm && window.__dm.active())) return; chatBusy = true; try { await chatPollOnce(); } finally { chatBusy = false; } }
    async function chatPollOnce() {
      const h = chatCtx(); if (!h) { if (chatHost) chatReset(); return; }
      if (h !== chatHost) { chatReset(); chatHost = h; }
      try {
        const r = await fetch('/api/game/social/chat/' + encodeURIComponent(h) + '?after=' + chatSeq, { credentials: 'same-origin', cache: 'no-store' });
        if (r.status === 403) { if (chatHost) chatReset(); return; }
        const j = await r.json(); if (h !== chatHost || !j.msgs) return; if (j.sid) liveSid = j.sid; const fresh = j.msgs.filter((m) => m.n > chatSeq); if (!fresh.length) return; if (!$('chatBox').hidden && j.sid) unreadMark(j.sid);
        chatPaint(fresh); chatSeq = Math.max(chatSeq, j.last);
        { const o2 = fresh.filter((m) => m.from !== window.__socMe); if (window.__readMsg) fresh.filter((m) => m.from !== window.__socMe && Date.now() - m.t < 60000).slice(-3).forEach((m) => window.__readMsg('farm' + h + ':' + m.n, m.name, m.text)); chatFirst = false; }
        if ($('chatBox').hidden) { const others = fresh.filter((m) => m.from !== window.__socMe); if (others.length) { if (!chatUnread) toast('💬 ' + others[0].name + ': ' + others[0].text.slice(0, 40)); chatUnread += others.length; chatDots(); } }
      } catch (e) { /* เครือข่ายสะดุด รอรอบหน้า */ }
    }
    setInterval(() => { if (!chatCtx()) { if (chatHost) chatReset(); return; } chatTick++; if ((!document.hidden && !$('chatBox').hidden) || chatTick % 3 === 0) chatPoll(); }, 1500);   /* ย่อหน้าจออยู่ก็ยังรับข้อความ+แจ้งเสียง (เจ้าของสั่ง 2026-12-29) */   // เปิดแชทอยู่ = ทุก 1.5 วิ (เดิม 2.5) ; ปิดอยู่ = ทุก 4.5 วิ ; ปิดอยู่ = ทุก 5 วิ (เพื่อขึ้นจุดแดง)
    // ประวัติแชทย้อนหลัง 30 วัน: รายการห้องที่เคยคุย → กดดูข้อความ (เซิร์ฟเวอร์ให้ดูได้เฉพาะสมาชิกห้อง)
    const histTh = (iso) => { try { return new Date(iso).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
    function replyRow(sid, msgs) {   // ช่องตอบข้อความย้อนหลัง (ส่งได้แม้อีกฝ่ายออฟไลน์)
      const row = document.createElement('div'), inp = document.createElement('input'), go = document.createElement('button'); row.style.cssText = 'display:flex;gap:6px;margin-top:8px;cursor:auto';
      inp.type = 'text'; inp.maxLength = 200; inp.placeholder = 'พิมพ์ตอบกลับ…'; inp.autocomplete = 'off'; inp.style.cssText = 'flex:1;min-width:0;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:#0f162c;color:var(--text);font:inherit'; go.type = 'button'; go.className = 'btn small'; go.textContent = 'ส่ง';
      const send = async () => {
        const text = inp.value.trim(); if (!text || go.disabled) return; go.disabled = true;
        try { const { ok, j } = await post('/chat/reply', { sid, text }); if (!ok) { toast(j.error || 'ส่งข้อความไม่สำเร็จ'); return; } inp.value = ''; const l = document.createElement('div'); l.style.cssText = 'margin-top:4px;text-align:right'; l.textContent = text; msgs.insertBefore(l, row); toast('ส่งแล้ว อีกฝ่ายจะเห็นเมื่อเข้าเกม'); unreadMark(sid); } catch (e) { toast('ส่งข้อความไม่สำเร็จ'); } finally { go.disabled = false; }
      };
      go.addEventListener('click', send); inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); send(); } }); row.addEventListener('click', (e) => e.stopPropagation()); row.append(inp, go); msgs.appendChild(row);
    }
    async function openChatHist() {
      const body = $('chatHistBody'); body.textContent = 'กำลังโหลด…'; $('chatHist').hidden = false;
      try {
        const r = await fetch('/api/game/social/chat-history', { credentials: 'same-origin', cache: 'no-store' }); if (!r.ok) throw new Error('x'); const j = await r.json(); body.textContent = '';
        if (!j.rooms.length) { const d = document.createElement('div'); d.className = 'muted'; d.textContent = 'ยังไม่มีประวัติการคุย'; body.appendChild(d); return; }
        j.rooms.forEach((rm) => {
          const row = document.createElement('div'); row.className = 'adm-card'; row.style.cssText = 'margin-bottom:6px;cursor:pointer';
          const t = document.createElement('b'); t.style.fontSize = '1em'; t.textContent = rm.host + (rm.others ? ' · คุยกับ ' + rm.others : ''); const s = document.createElement('small'); s.textContent = histTh(rm.last) + ' · ' + rm.n + ' ข้อความ (กดเพื่อดู)';
          const msgs = document.createElement('div'); msgs.hidden = true; row.append(t, document.createElement('br'), s, msgs);
          row.addEventListener('click', async () => {
            if (!msgs.hidden) { msgs.hidden = true; return; } msgs.hidden = false; if (msgs.dataset.ok) return; msgs.textContent = '…';
            try { const mr = await fetch('/api/game/social/chat-history/' + encodeURIComponent(rm.sid), { credentials: 'same-origin', cache: 'no-store' }); const mj = await mr.json(); msgs.textContent = ''; msgs.dataset.ok = '1';
              (mj.msgs || []).forEach((m) => { const l = document.createElement('div'); l.style.cssText = 'margin-top:3px;text-align:' + (m.me ? 'right' : 'left'); l.textContent = (m.me ? '' : m.name + ': ') + m.text + '  ' + histTh(m.t); msgs.appendChild(l); });
              replyRow(rm.sid, msgs);
            } catch (e) { msgs.textContent = 'โหลดไม่สำเร็จ'; }
          });
          body.appendChild(row);
        });
      } catch (e) { body.textContent = 'โหลดประวัติไม่สำเร็จ ลองใหม่ภายหลัง'; }
    }
    // ===== ข้อความที่ยังไม่ได้อ่าน (เจ้าของสั่ง 2026-12-18): ออกจากการเยี่ยมฟาร์มแล้วยังมีข้อความที่ยังไม่ได้อ่าน → ปุ่ม ✉️ กระพริบจนกว่าจะเข้าอ่าน (อ่านอย่างเดียว บอกว่าใครส่ง/ข้อความอะไร) =====
    async function unreadMark(sid) { try { await fetch('/api/game/social/chat-read', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sid }) }); unreadPoll(); } catch (e) { /* ข้าม */ } }
    let unreadTotal = 0, unreadPolled = false;
    const unreadBtn = (() => { const soc = $('soc'); if (!soc) return null; const b = document.createElement('button'); b.type = 'button'; b.className = 'soc-c'; b.id = 'socUnread'; b.hidden = true; b.title = 'ข้อความที่ยังไม่ได้อ่าน'; b.style.cssText = 'width:auto;padding:0 .7em;border-radius:1.1em;gap:.3em;font-weight:800'; b.innerHTML = '✉️<b id="socUnreadN">0</b>'; soc.appendChild(b); return b; })();
    async function unreadPoll() {
      if (!unreadBtn || window.__spectate) return;
      try { const r = await fetch('/api/game/social/chat-unread', { credentials: 'same-origin', cache: 'no-store' }); if (!r.ok) return; const j = await r.json(); const inLive = !!chatCtx(); const prevU = unreadTotal; unreadTotal = (j.total || 0) + (window.__dm ? await window.__dm.unread() : 0); const farmN = j.total || 0, farmWas = unreadPoll.farm || 0; unreadPoll.farm = farmN; if (farmN > farmWas && unreadPolled) { try { window.__sfx.ding(); } catch (e2) { /* ข้าม */ } } unreadPolled = true; const show = unreadTotal > 0 && !inLive; unreadBtn.hidden = !show; $('socUnreadN').textContent = String(unreadTotal); unreadBtn.classList.toggle('chat-blink', show); unreadBtn.dataset.rooms = JSON.stringify(j.rooms || []); } catch (e) { /* ข้าม */ }
    }
    async function openUnread() {
      let o = document.getElementById('unreadBox'); if (o) o.remove(); o = document.createElement('div'); o.id = 'unreadBox'; o.className = 'modal'; o.style.zIndex = '64';
      const card = document.createElement('div'); card.className = 'card cat-card'; card.style.maxWidth = '560px'; const hd = document.createElement('div'); hd.className = 'cat-head'; const tt = document.createElement('div'); tt.className = 'card-t'; tt.textContent = '✉️ ข้อความที่ยังไม่ได้อ่าน'; const cl = document.createElement('button'); cl.type = 'button'; cl.className = 'btn small'; cl.textContent = '✕ ปิด'; cl.addEventListener('click', () => { o.remove(); unreadPoll(); }); hd.append(tt, cl);
      const body = document.createElement('div'); body.className = 'adm-body'; card.append(hd, body); o.appendChild(card); o.addEventListener('click', (e) => { if (e.target === o) { o.remove(); unreadPoll(); } }); ($('stage') || document.body).appendChild(o); body.textContent = 'กำลังโหลด…';
      let rooms = []; try { const r = await fetch('/api/game/social/chat-unread', { credentials: 'same-origin', cache: 'no-store' }); rooms = (await r.json()).rooms || []; } catch (e) { body.textContent = 'โหลดไม่สำเร็จ ลองใหม่ภายหลัง'; return; }
      body.textContent = ''; const dmBox = document.createElement('div'); body.appendChild(dmBox); const dmN = window.__dm ? await window.__dm.threads(dmBox, true, () => o.remove()) : 0; if (!rooms.length) { if (dmN) return; const d = document.createElement('div'); d.className = 'muted'; d.textContent = 'ไม่มีข้อความที่ยังไม่ได้อ่านแล้วครับ'; body.appendChild(d); return; }
      rooms.forEach((rm) => {
        const row = document.createElement('div'); row.className = 'adm-card'; row.style.cssText = 'margin-bottom:6px;cursor:pointer';
        const t = document.createElement('b'); t.style.fontSize = '1em'; t.textContent = '✉️ จาก ' + rm.from + ' · ' + rm.host; const s2 = document.createElement('small'); s2.textContent = histTh(rm.last) + ' · ' + rm.n + ' ข้อความที่ยังไม่ได้อ่าน (กดเพื่ออ่าน)'; const msgs = document.createElement('div'); msgs.hidden = true; row.append(t, document.createElement('br'), s2, msgs);
        row.addEventListener('click', async () => {
          if (msgs.dataset.ok) { msgs.hidden = !msgs.hidden; return; } msgs.hidden = false; msgs.textContent = '…';
          try { const mr = await fetch('/api/game/social/chat-unread/' + encodeURIComponent(rm.sid), { credentials: 'same-origin', cache: 'no-store' }); const mj = await mr.json(); msgs.textContent = ''; msgs.dataset.ok = '1';
            (mj.msgs || []).forEach((m) => { const l = document.createElement('div'); l.style.cssText = 'margin-top:4px'; const nb = document.createElement('b'); nb.textContent = m.name + ': '; l.append(nb, document.createTextNode(m.text + '  ' + histTh(m.t))); msgs.appendChild(l); });
            s2.textContent = histTh(rm.last) + ' · อ่านแล้ว'; if (window.__dm && window.__dm.on() && (mj.peers || []).length) {   /* ตอบในห้องแชทส่วนตัว : แป้นในเกม ส่งรูปได้ (เจ้าของสั่ง 2026-12-29) */
              mj.peers.forEach((p) => { const go = document.createElement('button'); go.type = 'button'; go.className = 'btn small'; go.style.cssText = 'margin:8px 8px 0 0'; go.textContent = '💬 ตอบ ' + p.name;
                go.addEventListener('click', (ev) => { ev.stopPropagation(); o.remove(); window.__dm.open(p, (mj.msgs || []).filter((m) => m.from === p.id)); unreadPoll(); }); msgs.appendChild(go); });
            } else replyRow(rm.sid, msgs);
            await unreadMark(rm.sid);
          } catch (e) { msgs.textContent = 'โหลดไม่สำเร็จ'; }
        });
        body.appendChild(row);
      });
    }
    if (unreadBtn) { unreadBtn.addEventListener('click', openUnread); setTimeout(unreadPoll, 4000); setInterval(() => { if (!document.hidden) unreadPoll(); }, 20000); }
    $('chatHistBtn').addEventListener('click', openChatHist); $('chatHistClose').addEventListener('click', () => { $('chatHist').hidden = true; }); $('chatHist').addEventListener('click', (e) => { if (e.target === $('chatHist')) $('chatHist').hidden = true; });
    function chatToggle() { const h = chatCtx(); if (!h) return; if (window.__dm && window.__dm.active()) chatReset(); if (h !== chatHost) { chatReset(); chatHost = h; } const box = $('chatBox'); box.classList.toggle('adm', !!window.__simAdmin);   /* แอดมินเห็นกล่องใหญ่กลางจอ */ /* ซิงก์ห้องก่อนเปิด ไม่งั้นรอบโพลแรกจะรีเซ็ตแล้วปิดกล่อง */ box.hidden = !box.hidden; if (!box.hidden && liveSid) unreadMark(liveSid); if (!box.hidden) { chatUnread = 0; chatDots(); chatPoll(); if (kbWanted()) kbShow(); else setTimeout(() => $('chatInput').focus(), 50); } else kbHide(); }
    $('socChat').addEventListener('click', chatToggle); $('specChat').addEventListener('click', chatToggle); $('chatClose').addEventListener('click', () => { if (window.__dm && window.__dm.active()) chatReset(); else { $('chatBox').hidden = true; kbHide(); } });
    window.__dmHost = { reset: chatReset, toast, show: () => { const box = $('chatBox'); box.classList.toggle('adm', !!window.__simAdmin); box.hidden = false; if (kbWanted()) kbShow(); else kbHide(); } };   /* แชทส่วนตัว (dm.js) ใช้กล่องแชท+แป้นพิมพ์ชุดเดียวกัน */
    async function chatSend() {
      if (window.__dm && window.__dm.active()) return window.__dm.send();
      const inp = $('chatInput'), text = inp.value.trim(), h = chatCtx(); if (!text || !h || chatSending) return; chatSending = true; inp.value = '';   /* ล้างช่องทันที กันกดซ้ำ ถ้าส่งไม่สำเร็จคืนข้อความให้ */
      chatPaint([{ from: window.__socMe, name: myChatName, text }]); const mine = $('chatList').lastElementChild; mine.style.opacity = '.55';   /* ขึ้นทันที จางไว้จนเซิร์ฟเวอร์รับ */
      try { const { ok, j } = await post('/chat/send', { hostId: h, text }); if (!ok) { mine.remove(); toast(j.error || 'ส่งข้อความไม่สำเร็จ'); if (!inp.value) inp.value = text; return; } if (j.n === chatSeq + 1) { chatSeq = j.n; chatFirst = false; mine.style.opacity = ''; } else { mine.remove(); chatPoll(); } } catch (e) { mine.remove(); toast('ส่งข้อความไม่สำเร็จ'); if (!inp.value) inp.value = text; } finally { chatSending = false; }
    }
    $('chatSend').addEventListener('click', chatSend); $('chatInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); chatSend(); } });
    // ---- แป้นพิมพ์ในเกม: ใช้เฉพาะตอนถือมือถือแนวตั้ง (ฉากถูกหมุน) ; คอม/มือถือแนวนอนใช้แป้นพิมพ์ปกติ ----
    // แป้นไทย Kedmanee ครบ 4 แถว (เดิมขาดแถวบน ๅ / - ภ ถ ุ ึ ค ต จ ข ช) + ชั้นตัวเลข/สัญลักษณ์แยกด้วยปุ่ม 123 (เจ้าของสั่ง 2026-12-11)
    const KB_TH = [['ๅ', '/', '-', 'ภ', 'ถ', 'ุ', 'ึ', 'ค', 'ต', 'จ', 'ข', 'ช'], ['ๆ', 'ไ', 'ำ', 'พ', 'ะ', 'ั', 'ี', 'ร', 'น', 'ย', 'บ', 'ล'], ['ฟ', 'ห', 'ก', 'ด', 'เ', '้', '่', 'า', 'ส', 'ว', 'ง'], ['ผ', 'ป', 'แ', 'อ', 'ิ', 'ื', 'ท', 'ม', 'ใ', 'ฝ']];
    const KB_THS = [['+', '๑', '๒', '๓', '๔', 'ู', '฿', '๕', '๖', '๗', '๘', '๙'], ['๐', '"', 'ฎ', 'ฑ', 'ธ', 'ํ', '๊', 'ณ', 'ฯ', 'ญ', 'ฐ', ','], ['ฤ', 'ฆ', 'ฏ', 'โ', 'ฌ', '็', '๋', 'ษ', 'ศ', 'ซ', '.'], ['(', ')', 'ฉ', 'ฮ', 'ฺ', '์', '?', 'ฒ', 'ฬ', 'ฦ']];
    const KB_EN = [['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) => d), ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'], ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'], ['z', 'x', 'c', 'v', 'b', 'n', 'm']];
    const KB_NUM = [['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'], ['๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙', '๐'], ['-', '/', ':', ';', '(', ')', '฿', '&', '@', '"'], ['.', ',', '?', '!', "'", '%', '+', '=', '#', '*']];
    const kbSt = { lang: 'th', shift: false, num: false };
    const kbWanted = () => !!(window.matchMedia && window.matchMedia('(orientation: portrait)').matches) && !$('stage').classList.contains('in-setup');
    let kbScrollQ = false; const kbScroll = () => { if (kbScrollQ) return; kbScrollQ = true; requestAnimationFrame(() => { kbScrollQ = false; const i2 = $('chatInput'); i2.scrollTop = i2.scrollHeight; }); };   /* เลื่อนช่องพิมพ์แบบรวมครั้งเดียวต่อเฟรม (เดิมอ่าน scrollHeight ทุกครั้งที่กดปุ่ม = บังคับคำนวณเลย์เอาต์ซ้ำตอนฉาก 3 มิติหนัก ทำให้พิมพ์หน่วง) */
    function kbType(ch) { const inp = $('chatInput'); if (inp.value.length >= 200) return; inp.value += ch; kbScroll(); if (kbSt.shift) { kbSt.shift = false; kbRender(); } }
    function kbRender() {
      const kb = $('chatKb'); kb.textContent = '';
      const row = (keys) => { const r = document.createElement('div'); r.className = 'kb-r'; keys.forEach((k) => r.appendChild(k)); if (!kb.firstChild) r.appendChild(closeKey()); kb.appendChild(r); return r; };   /* ปุ่มปิดแชทอยู่ท้ายแถวบนสุดของแป้น (เจ้าของสั่ง 2026-12-29) */
      const closeKey = () => { const b = document.createElement('button'); b.type = 'button'; b.className = 'kb-k kb-x'; b.textContent = '✕'; b.title = 'ปิดแชท'; b.setAttribute('aria-label', 'ปิดแชท'); b.addEventListener('click', () => $('chatClose').click()); return b; };
      const key = (label, fn, cls) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'kb-k' + (cls ? ' ' + cls : ''); b.textContent = label; b.addEventListener('pointerdown', (e) => { e.preventDefault(); fn(); }); b.addEventListener('click', (e) => { if (e.detail === 0) fn(); }); return b; };   /* แตะแล้วทำงานทันที (pointerdown) ; click ที่ detail=0 = กดด้วยคีย์บอร์ดจริง */
      const back = key('⌫', () => { const inp = $('chatInput'); inp.value = Array.from(inp.value).slice(0, -1).join(''); kbScroll(); }, 'kb-w'), go = key('ส่ง', () => chatSend(), 'kb-w kb-go'), space = key('เว้นวรรค', () => kbType(' '), 'kb-sp');
      if (kbSt.num) {   // ชั้นตัวเลข/สัญลักษณ์ (เลขอารบิก + เลขไทย + เครื่องหมาย)
        KB_NUM.forEach((r) => row(r.map((c) => key(c, () => kbType(c)))));
        row([key(kbSt.lang === 'th' ? 'กขค' : 'ABC', () => { kbSt.num = false; kbRender(); }, 'kb-w'), space, key('.', () => kbType('.')), back, go]);
        return;
      }
      const rows = kbSt.lang === 'th' ? (kbSt.shift ? KB_THS : KB_TH) : KB_EN.map((r) => r.map((c) => (kbSt.shift ? c.toUpperCase() : c)));
      rows.forEach((r) => row(r.map((c) => key(c, () => kbType(c)))));
      row([key('⇧', () => { kbSt.shift = !kbSt.shift; kbRender(); }, 'kb-w' + (kbSt.shift ? ' kb-on' : '')), key('123', () => { kbSt.num = true; kbSt.shift = false; kbRender(); }, 'kb-w'), key(kbSt.lang === 'th' ? 'ไทย' : 'EN', () => { kbSt.lang = kbSt.lang === 'th' ? 'en' : 'th'; kbSt.shift = false; kbRender(); }, 'kb-w'),
        space, key('.', () => kbType('.')), back, go]);
    }
    function kbShow() { window.__kbOpen = true; const inp = $('chatInput'); inp.readOnly = true; inp.setAttribute('inputmode', 'none'); kbRender(); $('chatKb').hidden = false; $('chatBox').classList.add('kb-open'); const L = $('chatList'); L.scrollTop = L.scrollHeight; setTimeout(() => { L.scrollTop = L.scrollHeight; }, 60); }
    function kbHide() { window.__kbOpen = false; const inp = $('chatInput'); inp.readOnly = false; inp.removeAttribute('inputmode'); $('chatKb').hidden = true; $('chatBox').classList.remove('kb-open'); }
    // ---- ผู้เยี่ยม: เปิดหน้าโหมดเข้าชม (หน้าใหม่ ไม่ปนกับเกมของตัวเอง) ----
    // เข้าชมในหน้าเดิม (ไม่โหลดหน้าใหม่ / ไม่ผ่านหน้าโหลด): เก็บเกมของผู้เยี่ยมไว้ในหน่วยความจำ → ใส่ข้อมูลฟาร์มเจ้าของลงฉาก → ออกแล้วคืนเกมเดิม (เจ้าของสั่ง 2026-12-10)
    const SPEC_KEYS = ['__onEquipTap', '__onTruckTap', '__onTruckSpot', '__onRitualSpot']; let own = null, leaveHook = null, specGuardOff = () => {};
    function showVisitGo(o) {
      $('visitGoTxt').textContent = (o.to.name || 'เจ้าของฟาร์ม') + ' อนุญาตให้เข้าชมฟาร์มแล้ว (ดูอย่างเดียว เวลาเข้าชม 30 นาที) — เกมของคุณจะถูกพักไว้ แล้วกลับมาเล่นต่อได้เมื่อออกจากโหมดชม';
      $('visitGo').hidden = false; $('visitGoYes').onclick = () => { $('visitGo').hidden = true; window.__enterSpectate(o); };
      $('visitGoNo').onclick = async () => { $('visitGo').hidden = true; try { await post('/visit/end', { id: o.id }); } catch (e) { /* ข้าม */ } };
    }
    // รูปโปรไฟล์ของ "คนหว่านด้วยมือ" ในฉาก 3D: ตอนชมฟาร์ม = รูปเจ้าของฟาร์ม ; ตอนเล่นเอง = รูปผู้เล่น (ผ่านตัวกลางของเซิร์ฟเวอร์ เพื่อให้ใช้เป็นเท็กซ์เจอร์ได้)
    window.__simSpeed = { get: () => state.speed, set: (n, msg) => { setSpeed(n); if (msg) { try { toast(msg); } catch (e) { /* ข้าม */ } } } };   // ให้โหมดขับรถ (pond3d.js) ล็อกความเร็วเกมเป็น x1 ตอนขับ
    window.__farmSignInfo = () => { const sp = window.__spectate, pl = window.__simPlayer || {}; let pic = window.__walkerPicUrl ? window.__walkerPicUrl() : ''; const adm = sp ? (sp.hostName === 'แอดมิน') : !!(pl.admin || window.__simAdmin); if (!pic && adm) pic = '/brand/aqua-farm-simulator-logo.jpg'; return { name: sp ? ('ฟาร์ม ' + (sp.hostName || '')) : ((state.cfg && state.cfg.name) || ''), pic }; };   // ป้ายชื่อฟาร์ม+รูปโปรไฟล์ไลน์จริงบนหลังคาโรงคัดกุ้ง (แอดมิน = โลโก้เกม) — pond3d.js
    window.__walkerPicUrl = () => { const sp = window.__spectate, p = sp ? sp.hostPic : (window.__simPlayer && window.__simPlayer.picture); return (p && /^https:\/\/profile\.line-scdn\.net\//.test(p)) ? '/api/game/social/avatar?u=' + encodeURIComponent(p) : ''; };
    window.__enterSpectate = (o) => {
      if (window.__spectate) return; try { saveGame(true); } catch (e) { /* ข้าม */ }
      own = { logHtml: $('logBody').innerHTML, started: !!state.started, data: state.started ? buildSaveData(false) : null, setup: !$('setup').hidden, acc: {} };
      qsa('.modal').forEach((m) => { m.hidden = true; }); if (window.__closePond3d && !$('pond3d').hidden) window.__closePond3d();
      window.__spectate = { hostId: o.to.id, hostName: o.to.name, hostPic: o.to.pic || '', reqId: o.id, left: o.left }; document.body.classList.add('spectating');
      SPEC_KEYS.forEach((k) => { own.acc[k] = window[k]; Object.defineProperty(window, k, { get: () => () => {}, set: () => {}, configurable: true }); });
      startSpectate();
    };
    function leaveSpectate() {
      const sp = window.__spectate; if (!sp) return; lastOut = 'ended:' + sp.reqId;
      $('specHud').hidden = true; $('specMsg').hidden = true; document.body.classList.remove('spectating'); delete window.__spectate;
      qsa('.modal').forEach((m) => { m.hidden = true; }); if (window.__closePond3d && !$('pond3d').hidden) window.__closePond3d();
      SPEC_KEYS.forEach((k) => { delete window[k]; window[k] = own && own.acc[k]; }); if (own && own.logHtml != null) $('logBody').innerHTML = own.logHtml;
      window.__shrimpPop = null;
      if (own && own.started && own.data) { applyGameData(own.data, true); setSpeed(0); toast('กลับมาที่ฟาร์มของคุณแล้ว (เกมหยุดอยู่ กดเล่นเมื่อพร้อม)'); }
      else { window.__noSave = true; try { sessionStorage.setItem('simQuick', '1'); } catch (e) { /* ข้าม */ } location.reload(); }   /* ยังไม่เคยเริ่มเกม: โหลดหน้าตั้งค่าใหม่ (ข้ามหน้าโหลด) */
      own = null;
    }
    function startSpectate() {
      const sp = window.__spectate; if (!sp) return; const hud = $('specHud'); hud.hidden = false; $('specName').textContent = sp.hostName || 'เจ้าของฟาร์ม';
      const specT0 = performance.now(); let left = Number(sp.left) || 1800, ended = false, popAt = 0, first = true; const mmss = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
      const draw = () => { $('specTime').textContent = 'เหลือ ' + mmss(Math.max(0, left)); };
      const exit = async (msg) => { if (ended) return; ended = true; if (msg) toast(msg); try { await post('/visit/end', { id: sp.reqId }); } catch (e) { /* ข้าม */ } clearInterval(tClock); clearInterval(tPull); specGuardOff(); leaveSpectate(); };
      let tClock = null, tPull = null; $('specExit').onclick = () => exit();
      draw(); tClock = setInterval(() => { if (ended) return; left -= 1; draw(); if (left <= 0) exit('⌛ หมดเวลาเข้าชมฟาร์ม'); }, 1000);
      let pulling = false, needFast = false;
      async function pull() { if (pulling) return; pulling = true; try { await pullOnce(); } finally { pulling = false; } if (needFast && !ended) { needFast = false; setTimeout(pull, 1500); } }
      async function pullOnce() {
        let away = false;   // เจ้าของฟาร์มพักหน้าจอ (ยังไม่ถึงเวลาตัดการเข้าชม)
        if (ended) return;
        try { const pj = await post('/ping', {}); if (pj.ok && pj.j.outgoing && pj.j.outgoing.id === sp.reqId) { if (pj.j.outgoing.status !== 'accepted') return exit('จบการเข้าชมฟาร์มแล้ว'); left = pj.j.outgoing.left; draw(); away = !!pj.j.outgoing.away; } } catch (e) { /* ข้าม */ }
        if (ended || window.__spectate !== sp) return;
        try { const r = await fetch('/api/game/social/snapshot/' + sp.hostId, { credentials: 'same-origin', cache: 'no-store' }); if (r.status === 403) return exit('จบการเข้าชมฟาร์มแล้ว'); const j = await r.json();
          if (ended || window.__spectate !== sp) return;   /* กดออกจากการชมระหว่างที่ข้อมูลฟาร์มเพื่อนยังโหลดอยู่ = ทิ้งข้อมูลนั้น ไม่งั้นเขียนทับฟาร์มตัวเอง (กุ้งหาย ค่าน้ำเพี้ยน 2026-12-24) */
          if (!j.data || !j.data.game || !j.data.game.cfg) { $('specMsg').textContent = 'รอข้อมูลฟาร์มจากเจ้าของ…'; $('specMsg').hidden = false; needFast = true; return; } $('specMsg').hidden = !away; if (away) $('specMsg').textContent = '⏳ เจ้าของฟาร์มพักหน้าจออยู่… รอสักครู่ (ระบบยังไม่ตัดการเข้าชม)';
          const d = j.data; if (!first && Date.now() - popAt < 60000) d.game.pop = null; else popAt = Date.now();
          const keepPop = !first && !d.game.pop; const oldPop = state.popSaved, oldLive = state.pop;
          if (Array.isArray(d.log)) { const lb = $('logBody'); lb.textContent = ''; d.log.forEach((m) => { const dv = document.createElement('div'); dv.textContent = m; lb.appendChild(dv); }); if (!d.log.length) lb.innerHTML = '<div class="muted">ฟาร์มนี้ยังไม่มีเหตุการณ์</div>'; }
          const wasFirst = first; if (first && window.__perfNote) window.__perfNote('snapReady', performance.now() - specT0); applyGameData(d, first); if (!first && keepPop) { state.popSaved = oldPop; state.pop = oldLive; } else if (!first) { state.popSaved = d.game.pop; state.pop = null; } first = false;   /* รอบเต็มใหม่ (ทุก ~1 นาที) ต้องเอาประชากรกุ้งของเจ้าของมาใช้จริง — เดิมตั้ง pop=null แต่ไม่ได้ใส่ popSaved ใหม่ ทำให้ข้อมูลกุ้งค้างเก่า */
          if (wasFirst && window.__openPond3d && $('pond3d').hidden) window.__openPond3d();   /* เข้าชมแล้วเปิดภาพ 3 มิติของฟาร์มเจ้าของเลย: ตารางพื้นบ่อพร้อม → แผงกุ้ง/สิ่งมีชีวิตแสดงข้อมูลของฟาร์มที่ชมได้ครบ (เจ้าของสั่ง 2026-12-11) */
          if (!state.pop && state.popSaved) { try { ensurePop(); } catch (e) { /* ตารางพื้นบ่อยังไม่พร้อม ลองใหม่รอบหน้า */ } }
        } catch (e) { /* เครือข่ายสะดุด รอรอบหน้า */ }
      }
      // โหมดชมฟาร์ม = ดูอย่างเดียว (เจ้าของสั่ง 2026-12-10: ปุ่มยืนยัน/ปรับค่า/ช่องกรอกทุกอย่างต้องกดไม่ได้) → ใช้ "รายการที่อนุญาต" (allowlist): ปิดกั้นทุกปุ่ม/ช่องกรอก/ตัวเลือก ยกเว้นปุ่มที่ดูข้อมูลล้วนๆ (ปิดหน้าต่าง สลับแท็บดู มุมมอง 3 มิติ เมนูสิ่งมีชีวิต ตัวกรองคลัง ฯลฯ)
      const SAFE_SEL = '#specHud, #specChat, #chatBox, #chatKb, #specLogBtn, #catTabs, .ci-info, .br-more, [data-p3], .zoomsl, #flowMenu, #p3Flow, .p3-modes, #p3Pan, #p3More, #p3Cyc, #p3Alert, #p3Back, #edgeR, .bio-wrap, [data-tab], [data-bio], [data-cy], [data-fm], .tab, #musicBox, [data-gfx]';
      const CTRL_SEL = 'button, .btn, select, input, textarea, .gear-btn, [role=button], label';
      const isSafeCtl = (el) => {
        if (el.closest(SAFE_SEL)) return true;
        const txt = (el.textContent || '').trim();
        return /^(ปิด|✕|×|รับทราบ|ปิดกระแส|← กลับหน้าเดิม|← Back)/.test(txt) || /(Close|Cancel|Back)$/i.test(el.id || '') || /^[a-z]+X$/.test(el.id || '');   /* ปุ่มปิด (tkX/pkX ฯลฯ) */
      };
      const blocker = (e) => {
        const el = e.target.closest && e.target.closest(CTRL_SEL); if (!el || isSafeCtl(el)) return;
        e.preventDefault(); e.stopPropagation(); toast('👀 โหมดชมฟาร์ม: ดูได้อย่างเดียว');
      };
      // ช่องกรอก/สไลเดอร์/ตัวเลือก: กันตั้งแต่กดลง/แตะ/พิมพ์/โฟกัส (ไม่ใช่แค่คลิก) เพื่อไม่ให้ค่าเปลี่ยนได้เลย
      const FORM_SEL = 'input, select, textarea';
      const formGuard = (e) => { const el = e.target && e.target.closest && e.target.closest(FORM_SEL); if (!el || el.closest(SAFE_SEL)) return; e.preventDefault(); e.stopPropagation(); if (e.type === 'focusin') { try { el.blur(); } catch (err) { /* ข้าม */ } } };
      const GUARD_EV = ['mousedown', 'touchstart', 'keydown', 'focusin', 'change', 'input'];
      GUARD_EV.forEach((n) => document.addEventListener(n, formGuard, true));
      specGuardOff = () => { document.removeEventListener('click', blocker, true); GUARD_EV.forEach((n) => document.removeEventListener(n, formGuard, true)); };
      document.addEventListener('click', blocker, true);
      document.addEventListener('click', blocker, true);
      pull(); tPull = setInterval(pull, 8000);
    }
    if (window.__spectate) startSpectate();
    const nextPingMs = () => (((curOut && (curOut.status === 'pending' || curOut.status === 'accepted')) || reqShown || listOpen || watchersN > 0 || window.__spectate) ? 3000 : PING_MS);
    function pingLoop() { ping().then(() => {}, () => {}).then(() => { timer = setTimeout(pingLoop, nextPingMs()); }); }
    window.__socKick = () => { clearTimeout(timer); pingLoop(); };   // เช็คสถานะทันทีแล้วเข้าจังหวะเร็ว (หลังส่งคำขอ/ตอบรับ)
    function start() { if (timer) return; timer = true; pingLoop(); document.addEventListener('visibilitychange', () => { if (!document.hidden) window.__socKick(); }); }
    if (window.__simPlayer) start(); else window.addEventListener('sim-player', start, { once: true });
    // นับการเข้าเล่นเกม 1 ครั้งต่อการเปิดหน้า (ไว้ทำสถิติหลังบ้าน เมนูผู้เล่น) — ไม่นับแอดมิน/ผู้ชมฟาร์ม
    { setInterval(() => { try { if (document.hidden || !state.started || window.__spectate || !window.__simPlayer || window.__simPlayer.admin || window.__simAdmin) return; fetch('/api/game/playtime', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sec: 60 }), keepalive: true }).catch(() => {}); } catch (e) { /* ข้าม */ } }, 60000); }   /* นับเวลาเล่นจริง: ทุก 60 วินาทีที่เปิดเกมอยู่ (แท็บไม่ถูกซ่อน เริ่มเกมแล้ว) */
    { const sendVisit = () => { try { if (window.__visitSent || window.__spectate || !window.__simPlayer || window.__simPlayer.admin || window.__simAdmin) return; window.__visitSent = true; fetch('/api/game/visit', { method: 'POST', credentials: 'same-origin', keepalive: true }).catch(() => {}); } catch (e) { /* ข้าม */ } }; if (window.__simPlayer) sendVisit(); else window.addEventListener('sim-player', sendVisit, { once: true }); }
  })();

  // ขนาดเวทีตามพื้นที่เห็นจริงของเบราว์เซอร์ (100dvh บางเครื่องล้ำไปใต้แถบปุ่มระบบ ทำให้ปุ่มขวาหาย)
  const stageEl = $('stage');
  let typing = false;   // กำลังพิมพ์ = แป้นพิมพ์บนมือถือย่อพื้นที่เห็น → ห้ามย่อเวทีตาม (ไม่งั้นฟอร์มบีบเละ)
  document.addEventListener('focusin', (e) => { if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range') typing = true; });
  document.addEventListener('focusout', () => { typing = false; setTimeout(fitStage, 350); });
  // ===== รายการเลือก (select) แบบในเกม เมื่อถือมือถือแนวตั้ง (เจ้าของแจ้ง 2026-12-11) =====
  // ฉากเกมถูกหมุน 90° ด้วย CSS แต่หน้าต่างเลือกของระบบ (native <select>) หมุนไม่ได้ จึงโผล่แนวตั้งทับฉากที่หมุนอยู่ → ดักการแตะ select แล้วเปิดรายการเลือกที่วาดอยู่ในฉากเอง (หมุนตามฉาก) ; หน้าตั้งค่าฟาร์ม (ตั้งตรง) / จอแนวนอน / คอม ใช้ตัวเลือกของระบบตามเดิม
  (() => {
    const sp = $('selPick'); if (!sp) return; let openedAt = 0, curSel = null;
    const rotated = () => !!(window.matchMedia && window.matchMedia('(orientation: portrait)').matches) && !$('stage').classList.contains('in-setup');
    const hit = (e) => { const s = e.target && e.target.closest && e.target.closest('select'); return (s && !s.disabled && !window.__spectate && rotated()) ? s : null; };
    const labelOf = (s) => { const l = s.closest('label'); let tx = ''; if (l) { const c = l.cloneNode(true); c.querySelectorAll('select, option').forEach((x) => x.remove()); tx = (c.textContent || '').trim(); } return s.getAttribute('aria-label') || s.title || tx || 'เลือก'; };
    function openPick(s) {
      curSel = s; $('selPickT').textContent = labelOf(s).slice(0, 80); const box = $('selPickList'); box.textContent = '';
      Array.from(s.options).forEach((o) => { if (o.disabled || o.hidden) return; const r = document.createElement('button'); r.type = 'button'; r.className = 'sel-row' + (o.value === s.value ? ' on' : ''); r.textContent = o.textContent; r.dataset.v = o.value; box.appendChild(r); });
      openedAt = performance.now(); sp.hidden = false; const on = box.querySelector('.on'); if (on) on.scrollIntoView({ block: 'center' });
    }
    document.addEventListener('mousedown', (e) => { if (hit(e)) e.preventDefault(); }, true);   /* กันหน้าต่างเลือกของระบบเด้ง */
    document.addEventListener('click', (e) => { const s = hit(e); if (!s) return; e.preventDefault(); e.stopPropagation(); openPick(s); }, true);
    $('selPickList').addEventListener('click', (e) => {
      const r = e.target.closest('.sel-row'); if (!r || !curSel || performance.now() - openedAt < 250) return;
      curSel.value = r.dataset.v; curSel.dispatchEvent(new Event('input', { bubbles: true })); curSel.dispatchEvent(new Event('change', { bubbles: true })); sp.hidden = true; curSel = null;
    });
    $('selPickClose').addEventListener('click', () => { sp.hidden = true; curSel = null; }); sp.addEventListener('click', (e) => { if (e.target === sp) { sp.hidden = true; curSel = null; } });
  })();
  function fitStage() {
    if (typing) return;
    const vv = window.visualViewport;
    const W = Math.floor(vv ? vv.width : window.innerWidth), H = Math.floor(Math.min(window.innerHeight, vv ? vv.height : window.innerHeight));
    if (window.matchMedia('(orientation: portrait)').matches && stageEl.classList.contains('in-setup')) {
      /* หน้าตั้งค่าฟาร์ม: ตั้งตรงตามจอแนวตั้ง (ไม่หมุน 90°) — CSS #stage.in-setup จัดให้ */
      stageEl.style.width = ''; stageEl.style.height = ''; stageEl.style.left = '';
      document.documentElement.style.setProperty('--u', (W / 100) + 'px'); document.documentElement.style.setProperty('--sh', H + 'px');
    } else if (window.matchMedia('(orientation: portrait)').matches) {
      stageEl.style.width = H + 'px'; stageEl.style.height = W + 'px'; stageEl.style.left = W + 'px';
      document.documentElement.style.setProperty('--u', (W / 100) + 'px'); document.documentElement.style.setProperty('--sh', W + 'px');   /* ความสูงเวทีจริง (หมุน 90° แล้ว = ความกว้างจอ) */
    } else {
      stageEl.style.width = ''; stageEl.style.height = ''; stageEl.style.left = '';
      document.documentElement.style.setProperty('--u', (H / 100) + 'px'); document.documentElement.style.setProperty('--sh', H + 'px');
    }
  }
  fitStage(); window.__fitStage = fitStage;
  window.addEventListener('resize', fitStage); window.addEventListener('orientationchange', () => setTimeout(fitStage, 150));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fitStage);

  // ถือแนวตั้ง = ภาพถูกหมุนตะแคงด้วย CSS → บอกให้ผู้ใช้หมุนมือถือให้ภาพตรง (หายเองหรือแตะเพื่อปิด)
  const portraitMq = window.matchMedia ? window.matchMedia('(orientation: portrait)') : null;
  let hintTimer = null;
  function updateHint() {
    const h = $('rotHint');
    if (portraitMq && portraitMq.matches && !$('stage').classList.contains('in-setup')) {   /* หน้าตั้งค่าฟาร์มโชว์ตั้งตรงแนวตั้ง ไม่ต้องบอกให้หมุนจอ */ h.hidden = false; clearTimeout(hintTimer); hintTimer = setTimeout(() => { h.hidden = true; }, 7000); }
    else { h.hidden = true; clearTimeout(hintTimer); }
  }
  $('rotHint').addEventListener('click', () => { $('rotHint').hidden = true; });
  if (portraitMq) { (portraitMq.addEventListener ? portraitMq.addEventListener('change', updateHint) : portraitMq.addListener(updateHint)); }
  updateHint(); window.__updateHint = updateHint;

  renderParams();
  selectPond('culture');
  loadSaved(); if (window.__fnInit) window.__fnInit();   // ชื่อฟาร์มที่จำไว้ ชนะชื่อในเซฟฟอร์มเก่า
})();
/* เปิดแชทอยู่ = ซ่อนแถบบน : ใช้คลาสแทน body:has() ซึ่งทำให้เครื่องต้องคิดสไตล์ใหม่บ่อย */
(function () { const b = document.getElementById('chatBox'); if (!b || !window.MutationObserver) return; const f = () => document.body.classList.toggle('chat-open', !b.hidden); new MutationObserver(f).observe(b, { attributes: true, attributeFilter: ['hidden'] }); f(); })();
