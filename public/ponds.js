/* ponds.js — หลายบ่อเลี้ยง (คุณต้นสั่ง 2027-01-02) : แยก "ข้อมูลรายบ่อ" กับ "ส่วนกลางฟาร์ม" + บัญชีต้นทุนกลาง
   หลักการ: โค้ดเกมเดิมใช้ช่อง state / state.cfg ของ "บ่อที่กำลังดู" เหมือนเดิมทุกอย่าง ; บ่อที่ไม่ได้ดูเก็บพักไว้ใน cfg.pondStore (ติดไปกับเซฟเอง)
   เซฟเดิมไม่มี pondStore = มีบ่อเดียว = บ่อ 1 ไม่ต้องแปลงอะไร
   เพิ่มคีย์ใหม่ใน cfg ที่เป็นของบ่อ ต้องใส่ใน POND_CFG (ไม่ใส่ = ถือเป็นส่วนกลาง) แล้วรัน node server/pondsTest.js */
(function (root) {
  'use strict';
  const POND_CFG = [
    // รูปบ่อ + การเลี้ยง
    'pit', 'system', 'salinity', 'rai', 'species', 'stock', 'level', 'shrimpStrain', 'stockPlan', 'stockPl', 'stockPlAsked', 'stockW0', 'stockKg0', 'stockAlive', 'plPrice', 'trucks', 'prep', 'shr',
    // อาหาร
    'feed', 'feedAuto', 'feedPond', 'feedPondAtStock', 'feedAtStock', 'feedLostKg', 'fedDay', 'boat', 'boatSet',
    // น้ำ ดิน สาร ในบ่อ (ของบ่อพักใช้ชื่อลงท้าย R : tankR ptankR relR rmgSed rdolMg rwq rbio → ส่วนกลาง)
    'wq', 'bio', 'tank', 'ptank', 'rel', 'mgSed', 'dolMg', 'floorLime', 'sludge', 'sludgeOutKg', 'flush', 'elem', 'alkLog', 'tanLed', 'cnFlow', 'scum', 'oxy', 'bloomMark', 'waterT', 'waterTm', 'ovfOn', 'ovfVol', 'ovfSpill', '_drainLog', '_lostLog',
    // อุปกรณ์ที่ติดตั้งในบ่อ
    'equip', 'ritual', 'wk',
    // รุ่นการเลี้ยง จับกุ้ง รายงาน
    'harvest', 'harvestLog', 'partials', 'crops', 'cid', 'costBase', 'viewBase', 'viewN', 'alarms', 'journal', 'wlog', 'riskDone', 'riskNow', 'failSeen', 'minGain', 'minKey'
  ];
  const SHARED_COST = ['capexBaht', 'res', 'can', 'farmBaht'];   // เงินลงทุนอุปกรณ์ + คลอง/บ่อพัก/ของส่วนกลาง = ของฟาร์ม
  /* ยอดรวม (kwh ฯลฯ) ในเกมมีส่วนของฟาร์มปนอยู่ : เก็บบ่อต้องหักออก ใช้บ่อต้องบวกกลับ */
  const farmPart = (cost) => { const R = (cost && cost.res) || {}, C = (cost && cost.can) || {}, o = {}; ['kwh', 'fuelL', 'matBaht', 'micBaht'].forEach((k) => { o[k] = (R[k] || 0) + (C[k] || 0); }); o.otherBaht = (cost && cost.farmBaht) || 0; return o; };
  const POOL_KEYS = ['kwh', 'fuelL', 'matBaht', 'micBaht', 'brineBaht', 'otherBaht'];   // ต้นทุนบ่อพัก/สูบจากคลองที่รอปันเข้าบ่อ
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

  /* ถ่ายข้อมูลบ่อที่กำลังดูออกมาเป็นก้อนเดียว ; live.pop / live.floor = กุ้งและพื้นบ่อที่แปลงเป็นข้อมูลเซฟแล้ว */
  function capture(state, live) {
    const c = state.cfg, cfg = {}, cost = {};
    POND_CFG.forEach((k) => { if (c[k] !== undefined) cfg[k] = clone(c[k]); });
    Object.keys(state.cost || {}).forEach((k) => { if (SHARED_COST.indexOf(k) < 0) cost[k] = clone(state.cost[k]); });
    const fp = farmPart(state.cost); Object.keys(fp).forEach((k) => { if (fp[k] && cost[k] !== undefined) cost[k] = Math.max(0, cost[k] - fp[k]); });
    return { cfg, cost, hist: clone(c.hist && c.hist.culture), water: state.water || 0, stocked: !!state.stocked, pump: clone(state.pumps && state.pumps.culture) || null,
      pop: clone((live && live.pop) || state.popSaved) || null, mass: clone((live && live.mass) || state.massSaved) || null, floor: clone(live && live.floor) || null, alMsg: state.alMsg || null };
  }

  /* เอาก้อนข้อมูลบ่อกลับเข้าช่องใช้งาน ; คืนข้อมูลพื้นบ่อให้ผู้เรียกส่งเข้าฉาก 3 มิติ */
  function apply(state, rec) {
    const c = state.cfg, shared = {};
    POND_CFG.forEach((k) => { delete c[k]; if (rec.cfg[k] !== undefined) c[k] = clone(rec.cfg[k]); });
    SHARED_COST.forEach((k) => { if (state.cost && state.cost[k] !== undefined) shared[k] = state.cost[k]; });
    state.cost = Object.assign({ fuelL: 0, kwh: 0 }, clone(rec.cost), shared);
    const fp = farmPart(state.cost); Object.keys(fp).forEach((k) => { if (fp[k]) state.cost[k] = (state.cost[k] || 0) + fp[k]; });
    const hist = c.hist || (c.hist = {}); delete hist.culture; if (rec.hist) hist.culture = clone(rec.hist);
    state.water = rec.water || 0; state.stocked = !!rec.stocked;
    state.pumps = Object.assign({ reservoir: null, culture: null }, state.pumps, { culture: clone(rec.pump) || null });
    state.pop = null; state.popSaved = clone(rec.pop) || null; state.massSaved = clone(rec.mass) || null; state.alMsg = rec.alMsg || null;
    return clone(rec.floor) || null;
  }

  /* บ่อใหม่ (แห้ง ว่าง) ใช้ค่าพื้นฐานจากบ่อที่มีอยู่ */
  function blank(opt, state) {
    const c = state.cfg;
    return { cfg: { pit: c.pit || 'tr', system: opt.pe ? 'pe' : 'earth', salinity: c.salinity, rai: opt.rai, species: c.species, stock: Math.round((c.stock || 0) / (c.rai || opt.rai) * opt.rai), level: c.level },
      cost: { fuelL: 0, kwh: 0 }, hist: null, water: 0, stocked: false, pump: null, pop: null, mass: null, floor: null, alMsg: null };
  }

  const count = (state) => { const s = state.cfg && state.cfg.pondStore; return s ? s.recs.length : 1; };
  const active = (state) => { const s = state.cfg && state.cfg.pondStore; return s ? s.active : 0; };

  /* เพิ่มบ่อ : ช่องของบ่อที่กำลังดูเป็น null (ข้อมูลจริงอยู่ใน state) */
  function add(state, opt) {
    const s = state.cfg.pondStore || (state.cfg.pondStore = { active: 0, recs: [null], pool: {} });
    s.recs.push(blank(opt, state));
    return s.recs.length - 1;
  }

  /* สลับไปบ่อ i ; คืน { floor } หรือ null ถ้าสลับไม่ได้ */
  function switchTo(state, i, live) {
    const s = state.cfg && state.cfg.pondStore;
    if (!s || i === s.active || !s.recs[i]) return null;
    const next = s.recs[i];
    s.recs[s.active] = capture(state, live); s.recs[i] = null; s.active = i;
    return { floor: apply(state, next) };
  }

  /* ต้นทุนส่วนกลาง : เก็บเข้ากองเมื่อมีมากกว่า 1 บ่อ (บ่อเดียวคิดตรงเข้าบ่อเหมือนเดิม) */
  function addPool(state, delta) {
    const s = state.cfg && state.cfg.pondStore;
    if (!s || s.recs.length < 2) return false;
    const p = s.pool || (s.pool = {});
    POOL_KEYS.forEach((k) => { const v = Number(delta[k]) || 0; if (v > 0) p[k] = (p[k] || 0) + v; });
    return true;
  }

  /* บ่อที่กำลังดูดึงน้ำจากบ่อพัก drawM3 จากที่มีอยู่ resM3 (ก่อนดึง) → รับต้นทุนจากกองตามสัดส่วนน้ำ (คุณต้นเลือกข้อ ก) */
  function drawShare(state, drawM3, resM3) {
    const s = state.cfg && state.cfg.pondStore, moved = {};
    if (!s || !s.pool || !(drawM3 > 0) || !(resM3 > 0)) return moved;
    const f = Math.min(1, drawM3 / resM3), cost = state.cost || (state.cost = { fuelL: 0, kwh: 0 });
    POOL_KEYS.forEach((k) => { const v = (s.pool[k] || 0) * f; if (v > 0) { s.pool[k] -= v; cost[k] = (cost[k] || 0) + v; moved[k] = v; } });
    return moved;
  }

  const api = { farmPart, POND_CFG, SHARED_COST, POOL_KEYS, capture, apply, blank, add, switchTo, addPool, drawShare, count, active };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Ponds = api;
})(typeof window !== 'undefined' ? window : globalThis);
