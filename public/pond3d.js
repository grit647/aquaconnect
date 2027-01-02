// ฉาก 3 มิติของ "บ่อเลี้ยง" — 3 มุมมอง: ท็อปวิว / ภาพตัด / สำรวจพื้นบ่อ (ต้นแบบ ยังไม่ผูกกับแกนจำลองเคมี/กุ้ง)
// หน้าตาตามภาพต้นแบบของเจ้าของ (2026-11-29): บ่อทรงสี่เหลี่ยมมุมโค้ง คันดินทรายกว้างลาดลงสู่น้ำ ท่อน้ำเข้ามุมซ้ายบน
// ท่อระบายกลางบ่อ แท่นให้อาหาร+สะพานทางเดินฝั่งขวา ถังกลมสีฟ้าริมซ้าย — ขนาดบ่อตามไร่ (1 ไร่ = 1,600 ตร.ม., กว้าง:ยาว = 2:3)
// ตั้งค่าผ่าน window.__pond3dCfg = { rai, pe (บ่อปูผ้า PE), water (ระดับน้ำ ม. 0 = บ่อแห้ง), shrimp (จำนวนกุ้ง 0 = ยังไม่ปล่อย), pumping (กำลังสูบเข้าบ่อเลี้ยง) }
// ระดับน้ำ/การสูบอัปเดตสดขณะเปิดดู (ไม่ต้องสร้างฉากใหม่ทั้งหมด)
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  // ลดหน่วยความจำ (เจ้าของสั่ง 2026-12-22): โมเดล .glb มีภาพ normal/metal-rough ที่เกมไม่ใช้ (สลับเป็นวัสดุ Lambert ใช้แค่ภาพสี) → หลังโหลดเสร็จและโค้ดผู้เรียกสลับวัสดุแล้ว ปล่อยภาพที่ไม่มีใครใช้ทิ้งทันที ภาพที่ใช้วาดไม่ถูกแตะ
  (function () { const GL = window.THREE && THREE.GLTFLoader; if (!GL || GL.prototype.__lean) return; GL.prototype.__lean = true; const orig = GL.prototype.load, KEYS = ['map', 'alphaMap', 'bumpMap', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'lightMap', 'displacementMap'], EXTRA = ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'bumpMap', 'lightMap', 'displacementMap'];
    const mats = (scene) => { const out = []; scene.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => out.push(m)); }); return out; };
    GL.prototype.load = function (url, onLoad) { const rest = Array.prototype.slice.call(arguments, 2);
      return orig.apply(this, [url, function (g) { let junk = new Set(); try { mats(g.scene).forEach((m) => EXTRA.forEach((k) => { if (m[k]) junk.add(m[k]); })); } catch (e) { junk = new Set(); }
        try { onLoad.apply(this, arguments); } finally { try { const used = new Set(); mats(g.scene).forEach((m) => KEYS.forEach((k) => { if (m[k]) used.add(m[k]); })); junk.forEach((t) => { if (used.has(t)) return; if (t.dispose) t.dispose(); const im = t.image; if (im && typeof im.close === 'function') im.close(); t.image = null; }); } catch (e) { /* ข้าม */ } } }].concat(rest)); }; })();
  const SMOOTH_PR = 0.6;   // ความละเอียดของโหมด "ลื่นสุด"
  const MAXD = 3.0, P = 5, RAMP = 4, TOP = 5, OUT = 3, MARGIN = 14;   // ลึกสุด • ความโค้งมุม (superellipse) • ความกว้างลาดคัน/หลังคัน/ลาดนอก (ม.) • พื้นรอบนอก
  let L = 60, WD = 40;                                                // ยาว x กว้าง (ม.) — คำนวณจากไร่
  const A = () => L / 2, B = () => WD / 2;
  const nrm = (x, z) => Math.pow(Math.pow(Math.abs(x) / A(), P) + Math.pow(Math.abs(z) / B(), P), 1 / P);   // n = 1 คือขอบบ่อ
  const REF = () => Math.sqrt(A() * B());
  const sstep = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  // ก้นบ่อรูปแบบใหม่ (เจ้าของสั่ง 2026-12-17): พื้น "ลาดเอียง" ต่างกัน 60 ซม. เข้าหา **หลุมจับกุ้ง** (เลือกมุมได้ ค่าเริ่มต้น มุมขวาบน) + **หลุมกลางบ่อ** Ø3 ม. ลึก 30 ซม. (ก้นแบน ผนังลาด) + หลุมจับ Ø4.5 ม. ลึก 40 ซม.
  // ริมบ่อ (n→1) กลับมาที่ −2.4 เสมอ เพื่อต่อกับลาดคันเดิม/ขอบน้ำ (waterN) • มุมมองเกม: ขวา = +x, ล่าง = +z (ขวาบน = +x,−z)
  const PIT_MAP = { tr: [1, -1], tl: [-1, -1], br: [1, 1], bl: [-1, 1] }, PIT = { sx: 1, sz: -1, k: 'tr' };
  function setPit(k) { const m = PIT_MAP[k] || PIT_MAP.tr; PIT.sx = m[0]; PIT.sz = m[1]; PIT.k = PIT_MAP[k] ? k : 'tr'; }
  const pitShape = (r, rf, rt) => (r <= rf ? 1 : r >= rt ? 0 : 1 - sstep((r - rf) / (rt - rf)));   // หลุมก้นแบน ผนังลาดนุ่ม (รัศมีก้น rf, รัศมีปาก rt)
  const pitCtr = () => [PIT.sx * A() * 0.857, PIT.sz * B() * 0.857];   // มุมบ่อ บนแนวเชิงตลิ่ง (n ≈ 0.985) — เจ้าของแก้ 2026-12-17 (เดิมอยู่ลึกเข้าไป 0.72)
  const PIT_BOTTOM = -3.2, pitCarve = (base, x, z) => { const hc = pitCtr(), r = Math.hypot(x - hc[0], z - hc[1]); if (r >= 2.25) return base; const h = r <= 1.0 ? PIT_BOTTOM : PIT_BOTTOM + (base - PIT_BOTTOM) * sstep((r - 1.0) / 1.25); return Math.min(base, h); };   // หลุมจับ = จุดลึกสุดของบ่อ (ปลายท่อดูดน้ำจุ่ม) ก้นแบน Ø2 ม. ปากหลุม Ø4.5 ม.
  // พื้นลาดต่อเนื่องลงหลุมจับ (เจ้าของแจ้ง 2026-12-19: น้ำต้องเต็มจากที่ลึกสุดขึ้นมา และแห้งไปรวมที่ลึกสุด): ก่อนหน้านี้ใกล้ริมบ่อพื้นยกกลับเป็น −2.4 → หลุมจับ (−3.2) ถูกกั้นด้วยสันตื้นจากพื้นลาดด้านใน (−3.0)
  // น้ำเลยเกาะที่ด้านในก่อน ไม่ไหลเข้าหลุม → ใกล้หลุม (≤3 ม. เต็ม จางหายที่ ~17 ม.) ให้ลาดต่อเนื่องไม่มีสัน
  const pitProx = (x, z) => { const hc = pitCtr(); return 1 - sstep((Math.hypot(x - hc[0], z - hc[1]) - 3) / 14); };
  const slopeT = (x, z) => { const s = PIT.sx * x / A() + PIT.sz * z / B(); return Math.max(0, Math.min(1, (1.45 - s) / 2.9)); };
  const floorY = (x, z) => {
    const n = nrm(x, z), t = slopeT(x, z), w = Math.max(sstep((1 - n) / 0.18), pitProx(x, z));
    return pitCarve(-2.4 - 0.6 * (1 - t) * w - 0.45 * pitShape(Math.hypot(x, z), 0.9, 3.8), x, z);
  };
  window.__p3Floor = (x, z) => ({ y: floorY(x, z), pit: pitCtr(), k: PIT.k });   // (ทดสอบ) ความสูงพื้นบ่อ + ตำแหน่งหลุมจับ
  // โหมดจับกุ้ง: วาดกุ้งให้อยู่เฉพาะในน้ำ — ตัวที่อยู่บนพื้นแห้งถูกดึงเข้าหาหลุมจับ (กระจายเต็มพื้นที่น้ำที่เหลือ ไม่เรียงอยู่แค่ขอบ) ; เปลี่ยนเฉพาะภาพ ใช้ได้กับเครื่องยนต์กุ้งทั้งสองแบบ
  function hvWet(x, z, i) {
    if (!window.__p3Harvest || !S || !S.cfg) return null; const yw = -MAXD + (S.cfg.water || 0), lim = yw - 0.03; if (floorY(x, z) < lim) return [x, z, yw];
    const h = pitCtr(); let lo = 0, hi = 1; for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; if (floorY(h[0] + (x - h[0]) * m, h[1] + (z - h[1]) * m) < lim) lo = m; else hi = m; }
    const u = ((i * 2654435761) >>> 0) / 4294967296, f = lo * Math.sqrt(0.02 + 0.98 * u); return [h[0] + (x - h[0]) * f + (u - 0.5) * 0.8, h[1] + (z - h[1]) * f + (((i * 40503) % 1000) / 1000 - 0.5) * 0.8, yw];
  }
  function terrainY(x, z) {
    const n = nrm(x, z); if (n <= 1) return floorY(x, z);
    const d = (n - 1) * REF();
    if (d < RAMP) { const u = sstep(d / RAMP); return pitCarve(-2.4 + 2.8 * u - 0.6 * (1 - slopeT(x, z)) * pitProx(x, z) * (1 - u), x, z); }               // ลาดคันด้านใน (+ หลุมจับตัดเข้าลาดคันที่มุม)
    if (d < RAMP + TOP) return 0.4;                                  // หลังคัน (ทราย)
    if (d < RAMP + TOP + OUT) return 0.4 - 1.0 * sstep((d - RAMP - TOP) / OUT);
    return -0.6;                                                     // พื้นรอบนอก
  }
  const zoneOf = (x, z) => { const n = nrm(x, z); if (n <= 1) return 0; const d = (n - 1) * REF(); return d < RAMP ? 1 : (d < RAMP + TOP ? 2 : 3); };
  const dxAt = (d) => A() + d * Math.sqrt(A() / B()), dzAt = (d) => B() + d * Math.sqrt(B() / A());   // ตำแหน่งตามแกน x / z ที่ระยะ d จากขอบบ่อ
  function waterN(yw) {                                                // ขอบน้ำ (ค่า n) ที่ระดับ yw
    if (yw <= -2.4) return Math.max(0, (yw + MAXD) / 0.6);
    let lo = 0, hi = RAMP; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (-2.4 + 2.8 * sstep(m / RAMP) < yw) lo = m; else hi = m; }
    return 1 + ((lo + hi) / 2) / REF();
  }
  function superPts(n, cnt) {
    const pts = [];
    for (let i = 0; i < cnt; i++) { const t = i / cnt * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); pts.push(new THREE.Vector2(Math.sign(c) * Math.pow(Math.abs(c), 2 / P) * A() * n, Math.sign(s) * Math.pow(Math.abs(s), 2 / P) * B() * n)); }
    return pts;
  }
  /* ลดขนาดรูปพื้นผิวของโมเดล GLB ตอนโหลด (2026-12-22): ไฟล์ 1–2 MB ต่อโมเดลฝังรูป 1024–2048 px รวม ~90 MB ในการ์ดจอ ทุกเครื่อง — มือถือ/iPhone ใน LINE โดนระบบปิดหน้า (รายงาน 'หน้าเกมปิดเอง' 22 ครั้ง/วัน ล้วน texMB ~95–107) ; มือถือจำกัด 512 px, เครื่องอื่น 1024 px ; ครอบ GLTFLoader.load ที่เดียว ไม่ต้องแก้ทุกจุดที่โหลด */
  (function capGlbTextures() {
    try {
      if (!THREE.GLTFLoader || THREE.GLTFLoader.prototype.__capTex) return;
      const mobile = !!((window.matchMedia && matchMedia('(pointer: coarse)').matches) || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)), CAP = mobile ? 512 : 1024, orig = THREE.GLTFLoader.prototype.load;
      THREE.GLTFLoader.prototype.__capTex = true;
      THREE.GLTFLoader.prototype.load = function (url, onLoad, onProg, onErr) {
        return orig.call(this, url, function (g) {
          try {
            const seen = new Set();
            g.scene.traverse((o) => { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { if (!m) return; ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach((k) => {
              const t = m[k]; if (!t || !t.isTexture || seen.has(t)) return; seen.add(t); const im = t.image, w = im && (im.width || 0), h = im && (im.height || 0); if (!w || !h || Math.max(w, h) <= CAP) return;
              const s = CAP / Math.max(w, h), cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * s)); cv.height = Math.max(1, Math.round(h * s)); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
              try { if (im.close) im.close(); } catch (e) { /* ข้าม */ } t.image = cv; t.needsUpdate = true; }); }); });
          } catch (e) { /* ย่อรูปไม่ได้ก็ใช้รูปเดิม */ }
          if (onLoad) onLoad(g);
        }, onProg, onErr);
      };
    } catch (e) { /* ข้าม */ }
  })();
  const NOTES = {
    top: 'มองรอบบ่อ — ลากนิ้วเพื่อหมุน/เอียงมุม (เริ่มต้นเอียง 45°) • บีบสองนิ้ว/เลื่อนล้อเมาส์เพื่อซูม • เอียงลงมามากๆ จะเห็นอุปกรณ์เป็น 3 มิติ',
    farm: 'ทั้งฟาร์ม — เห็นคลอง บ่อพักน้ำ บ่อเลี้ยง บ่อน้ำทิ้ง และถนน • ลากหมุน/เอียง บีบนิ้วซูม • ตอนสูบ/ระบายน้ำจะเห็นน้ำวิ่งตามท่อ',
    explore: 'สำรวจพื้นบ่อ — ลากนิ้วเพื่อมอง • แตะค้างบนภาพเพื่อเดินไปข้างหน้า',
  };
  const SHOW_FIXED = false;   // ซ่อนสะพาน/แท่นให้อาหาร/ท่อและปั๊มประจำฟาร์มไว้ก่อน (คุณต้นสั่ง) — เปลี่ยนเป็น true เพื่อเอากลับมา
  let ptime = 0, lastFt = 0;   // เวลาแอนิเมชันของอุปกรณ์: เดินเฉพาะตอนเกมเล่นอยู่
  let S = null, R = null, mode = 'top', raf = 0, open = false, staticKey = '', lastChk = 0, lastTod = 0, frameT = 0, qMode = 'sharp', adaptEma = 0, adaptT = 0, adaptBad = 0;   // adapt* = ลดความละเอียดภาพอัตโนมัติเมื่อเครื่องวาดไม่ทัน (ดู frame())
  const keys = { f: 0, s: 0 };
  const view = { yaw: Math.PI / 2, pitch: -0.15, x: -10, z: 0 };

  function getCfg() { const c = window.__pond3dCfg || {}; setPit(c.pitCorner); return { pitCorner: PIT.k, sludge: c.sludge, rai: c.rai || 1.5, pe: !!c.pe, water: Math.max(0, c.water || 0), shrimp: c.shrimp || 0, pumping: !!c.pumping, species: c.species || 'vannamei', pond2: c.pond2 ? (c.pondSw ? Object.assign({}, c.pond2, { x: -c.pond2.x, z: -c.pond2.z, sw: true }) : c.pond2) : null, resRai: c.resRai || 7, resLevel: Math.max(0, c.resLevel == null ? 1.5 : c.resLevel), wasteLevel: Math.max(0, c.wasteLevel == null ? 0.6 : c.wasteLevel), pumpingRes: !!c.pumpingRes, draining: !!c.draining, equip: Array.isArray(c.equip) ? c.equip : null, selEq: c.selEq || null, flowOn: !!window.__p3FlowMode, flowMode: window.__p3FlowMode || '', rel: c.rel || null, p2Eq: c.p2Eq || null, p2Water: Math.max(0, Number(c.p2Water) || 0) }; }
  const eqSig = (c) => (c.equip ? c.equip.map((e) => [e.id, e.type, Number(e.x).toFixed(1), Number(e.z).toFixed(1), e.on ? 1 : 0, Number(e.rot || 0).toFixed(2), Number(e.rad || 0).toFixed(1), e.no || 0, e.model || '', e.segs || 0, e.blade || '', e.pend ? (c.selEq === e.id ? 2 : 1) : 0].join(':')).join('|') + '|' + (c.flowMode === 'feed' ? (c.selEq || '') : '') + '|' + (c.flowMode || '') + (c.rel ? '|' + [c.rel.chem.x, c.rel.chem.z, c.rel.mic.x, c.rel.mic.z].map((v) => Number(v).toFixed(1)).join(':') : '') : '');
  const keyOf = (c) => c.rai + '|' + c.pe + '|' + (c.shrimp > 0) + '|' + c.species + '|' + c.resRai + '|' + c.pitCorner + '|' + p2Key(c);
  const p2Key = (c) => (c.pond2 ? c.pond2.rai + ',' + c.pond2.x + ',' + c.pond2.z + ',' + (c.pond2.pe ? 1 : 0) + (c.pond2.sw ? 's' : '') : '');   /* บ่อเลี้ยงที่ 2 (เจ้าของสั่ง 2027-01-02) */
  // ===== ปั๊ม: ตำแหน่งต้องถูกเงื่อนไข + ท่อต่อถึงแหล่งน้ำต้นทาง/ปลายทาง =====
  // ขนาดอุปกรณ์ = ขนาดจริง (กว้างเป็นเมตร): ปั๊มไฟฟ้า ~0.9 ม., เครื่องสูบดีเซล ~1.4 ม., ปั๊มแช่ ~0.55 ม., โบลเวอร์ ~1.6 ม., เครื่องหว่านอาหาร ~0.7×1.4 ม., ปั๊มดูดเลนบนทุ่น ~2.4 ม., ถาดเช็คอาหาร ~0.9 ม.
  const EQV = { ntu: ['item-ntu.png', 1.5, 1.351], pump_e: ['eq-pump-electric.png', 5, 512 / 440], pump_d: ['eq-pump-engine.png', 7, 472 / 512], pump_rc: ['eq-pump-electric.png', 5, 512 / 440], subpump: ['eq-pump-drain.png', 1.5, 444 / 512] };   // ปั๊ม/เครื่องหว่านอาหาร ไม่มีผลต่อกระแสน้ำ → ใช้ขนาดแสดงผลเดิม (เจ้าของสั่ง 2026-11-30) • เครื่องตีน้ำ/เรือ ใช้สเกลจริงเพราะมีผลต่อกระแสน้ำ
  EQV.blower = ['eq-blower.png', 1.6, 1.196]; EQV.feeder = ['eq-autofeeder.png', 3.4, 1.992]; EQV.sludgepump = ['eq-pump-sludge.png', 1.8, 0.734]; EQV.tray = ['eq-feedtray.png', 0.9, 0.805]; EQV.feederFloat = ['eq-feeder-float.png', 3.0, 0.936];
  const eqv = (e) => (e.type === 'feeder' && e.model === 'float') ? EQV.feederFloat : EQV[e.type];   // เครื่องหว่านอาหารลอยน้ำใช้ภาพคนละใบกับเครื่องเดิม
  const UNDER_T = { tray: 1, subpump: 1, sludgepump: 1 },   // ของใต้น้ำ: วางที่ก้นบ่อ (เจ้าของสั่ง 2026-12-09: แยก ลอยน้ำ / ใต้น้ำ / บนคันบ่อ ให้สมจริง ไม่ให้ลอยบนผิวน้ำ)
    GROUND_T = { pump_e: 1, pump_d: 1, pump_rc: 1, blower: 1, streetlight: 1 }, LAMP_T = { pump_e: 1, pump_d: 1, pump_rc: 1, subpump: 1, blower: 1, sludgepump: 1 };
  function edgeAbs(key, x, z) {   // จุดขอบน้ำของแหล่งน้ำ ที่ใกล้ตำแหน่ง (x,z) + ระยะ + อยู่ในน้ำหรือไม่
    const cf = S.cfg;
    if (key === 'canal') {
      let bd = 1e9, q = null; F.canalPts.forEach((p) => { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; q = p; } });
      const inside = bd < F.cw / 2, k = inside ? 0 : (bd - F.cw / 2) / bd; return { x: x + (q.x - x) * (1 - k), z: z + (q.z - z) * (1 - k), d: inside ? 0 : bd - F.cw / 2, inside, y: -0.9 };
    }
    if (key === 'culture') {
      const yw = -MAXD + cf.water, n = nrm(x, z), nw = waterN(yw), inside = cf.water > 0.01 && n < nw, k = n > 1e-6 ? nw / n : 1;
      const ex = x * k, ez = z * k; return { x: ex, z: ez, d: inside ? 0 : Math.hypot(x - ex, z - ez), inside, y: yw };
    }
    const bs = key === 'reservoir' ? F.res : F.waste, lv = key === 'reservoir' ? cf.resLevel : cf.wasteLevel, yw = -MAXD + lv, n = bs.n(x, z), nw = waterNb(bs, yw), inside = lv > 0.02 && n < nw, k = n > 1e-6 ? nw / n : 1;
    const ex = bs.cx + (x - bs.cx) * k, ez = bs.cz + (z - bs.cz) * k; return { x: ex, z: ez, d: inside ? 0 : Math.hypot(x - ex, z - ez), inside, y: yw };
  }
  function edgeOf(key, x, z) {   /* ตอนวาดบ่อที่พัก (S.off) พิกัดเป็นของบ่อนั้น : แหล่งน้ำส่วนกลางต้องแปลงเป็นพิกัดฟาร์มก่อน */
    if (!S.off || key === 'culture') return edgeAbs(key, x, z);
    const r = edgeAbs(key, x + S.off.x, z + S.off.z); return Object.assign(r, { x: r.x - S.off.x, z: r.z - S.off.z });
  }
  function groundY(x, z) { return Math.max(-0.5, S && S.off ? terrainY(x, z) : farmSample(x, z).h); }
  function linkGeom(e) {
    if (!S) return { ok: false, reason: 'เปิดหน้า 3 มิติก่อน' };
    const cn = { canal: 'คลอง', reservoir: 'บ่อพัก', culture: 'บ่อเลี้ยง', waste: 'บ่อน้ำทิ้ง' };
    if (e.type === 'ntu') { const c = edgeOf('culture', e.x, e.z); return c.inside ? { ok: true } : { ok: false, reason: 'เครื่องวัด NTU ต้องหย่อนในน้ำของบ่อเลี้ยง' }; }
    if (e.type === 'tray') { const c = edgeOf('culture', e.x, e.z); return c.inside ? { ok: true } : { ok: false, reason: 'ถาดเช็คอาหารต้องวางในน้ำของบ่อเลี้ยง (ที่ก้นบ่อ)' }; }
    if (e.type === 'feeder') { const c = edgeOf('culture', e.x, e.z); return c.inside ? { ok: true } : { ok: false, reason: 'เครื่องหว่านอาหารรุ่นนี้ต้องวางในน้ำของบ่อเลี้ยง (หว่านเป็นวงกลมรอบตัวเครื่อง)' }; }
    if (e.type === 'blower') {
      const c = edgeOf('culture', e.x, e.z), lim = e.type === 'blower' ? 15 : 10;
      if (c.inside || ['canal', 'reservoir', 'waste'].some((k) => edgeOf(k, e.x, e.z).inside)) return { ok: false, reason: 'เครื่องนี้ห้ามวางในน้ำ ให้วางบนคันบ่อ' };
      if (c.d > lim) return { ok: false, reason: (e.type === 'blower' ? 'ท่อลมไม่ถึง' : 'สาดอาหารไม่ถึงบ่อ') + ': เครื่องอยู่ห่างขอบบ่อเลี้ยง ' + Math.round(c.d) + ' ม. (ต้องไม่เกิน ' + lim + ' ม.)' };
      const y0 = groundY(e.x, e.z) + 0.6, gm = { ok: true, pm: { x: e.x, z: e.z, y: y0 }, pd: { x: c.x, z: c.z, y: c.y + 0.2 } };
      if (e.type === 'blower') { const dx = -c.x, dz = -c.z, dl = Math.hypot(dx, dz) || 1; gm.diff = []; for (let t = 1.5; t < 30; t += 5) gm.diff.push({ x: c.x + dx / dl * t, z: c.z + dz / dl * t }); }
      return gm;
    }
    if (e.type === 'subpump' || e.type === 'sludgepump') {
      const dst = e.dst || 'waste', c = edgeOf('culture', e.x, e.z), d = edgeOf(dst, e.x, e.z);
      if (!c.inside) return { ok: false, reason: 'ปั๊มแช่ต้องวางใต้น้ำที่ก้นบ่อเลี้ยง (ลากมาวางในน้ำ) ถึงจะทำงานได้' };
      if (d.d > 70) return { ok: false, reason: 'สายส่งไป' + cn[dst] + ' ไม่ถึง (ห่าง ' + Math.round(d.d) + ' ม. เกิน 70 ม.)' };
      const fyp = Math.max(floorY(e.x, e.z), c.y - 3) + 0.06; return { ok: true, ps: { x: e.x, z: e.z, y: fyp }, pm: { x: e.x, z: e.z, y: fyp + 0.5 }, pd: { x: d.x, z: d.z, y: d.y + 0.15 }, dDst: d.d };
    }
    const src = e.src || 'canal', dst = e.dst || 'reservoir';
    if (src === dst) return { ok: false, reason: 'ต้นทางกับปลายทางต้องเป็นคนละแหล่ง' };
    const s0 = edgeOf(src, e.x, e.z), d0 = edgeOf(dst, e.x, e.z), y0 = groundY(e.x, e.z) + 0.6;
    if (['canal', 'reservoir', 'culture', 'waste'].some((k) => edgeOf(k, e.x, e.z).inside)) return { ok: false, reason: 'ปั๊มชนิดนี้ห้ามวางในน้ำ ให้วางบนคันบ่อ/ริมคลอง' };
    if (s0.d > 12) return { ok: false, reason: 'ท่อดูดไม่ถึง: เครื่องอยู่ห่าง' + cn[src] + ' ' + Math.round(s0.d) + ' ม. (ต้องไม่เกิน 12 ม.) — ย้ายเครื่องเข้าไปใกล้ขึ้น' };
    if (d0.d > 35) return { ok: false, reason: 'ท่อส่งไม่ถึง: เครื่องอยู่ห่าง' + cn[dst] + ' ' + Math.round(d0.d) + ' ม. (ต้องไม่เกิน 35 ม.)' };
    return { ok: true, ps: { x: s0.x, z: s0.z, y: s0.y + 0.15 }, pm: { x: e.x, z: e.z, y: y0 }, pd: { x: d0.x, z: d0.z, y: d0.y + 0.15 }, dSrc: s0.d, dDst: d0.d };
  }
  window.__p3Az = () => orb.az;
  window.__p3FlowMode = '';
  (() => {
    const main = document.getElementById('p3Flow'), menu = document.getElementById('flowMenu'); if (!main || !menu) return;
    const items = Array.prototype.slice.call(menu.querySelectorAll('[data-fm]'));
    let cam0 = null;
    /* กราฟิกเครื่องตีน้ำ/กระแสผิวน้ำ/พื้นบ่อ (เจ้าของสั่ง 2026-12-30) : โชว์ 3 นาทีเวลาเกม แล้วค่อยๆ จางปิด ; กดเร่งเวลา = จางปิด ; วางอุปกรณ์ = ปิดทันที */
    const AUTO = { aer: 1, surf: 1, bot: 1 }, FLOW_SEC = 180, FADE_MS = 1500; let T = null;
    const pc = () => window.__pond3dCfg || {};
    window.__p3FlowAuto = (view) => {
      if (!T) return; const c = pc(), sim = Number(c.simSec) || 0, sp = Number(c.speed) || 0;
      if (sim < T.t0) T.t0 = sim;
      if (T.fade == null && (sim - T.t0 >= FLOW_SEC || (sp !== T.sp && sp > 1))) T.fade = performance.now();
      T.sp = sp; if (T.fade == null) return;
      const k = Math.max(0, 1 - (performance.now() - T.fade) / FADE_MS);
      ((view && view.objs) || []).forEach((o) => o.traverse((n) => { const m = n.material; if (!m) return; if (m.userData.op0 == null) m.userData.op0 = m.opacity; m.transparent = true; m.opacity = m.userData.op0 * k; }));
      if (k <= 0) { T = null; setTimeout(() => apply('off'), 0); }
    };
    window.__p3FlowStop = () => { if (T) { T = null; apply('off'); } };
    const apply = (m) => { const prevM = window.__p3FlowMode; window.__p3FlowMode = m === 'off' ? '' : m;
      T = AUTO[m] ? { t0: Number(pc().simSec) || 0, sp: Number(pc().speed) || 0, fade: null } : null;
      if (window.__p3FlowMode === 'floor' && prevM !== 'floor') { cam0 = { tx: orb.tx, tz: orb.tz, dist: orb.dist, pol: orb.pol, az: orb.az }; orb.tx = 0; orb.tz = 0; orb.az = 0; orb.pol = 0.14; if (R) orb.dist = fitDist(); }
      else if (prevM === 'floor' && window.__p3FlowMode !== 'floor' && cam0) { Object.assign(orb, cam0); cam0 = null; }
      main.classList.toggle('on', !!window.__p3FlowMode); { const fl = document.getElementById('floorLeg'); if (fl) fl.hidden = window.__p3FlowMode !== 'floor'; } items.forEach((b) => b.classList.toggle('on', b.dataset.fm === window.__p3FlowMode)); menu.hidden = true; if (open && S) buildWater(getCfg()); };
    main.addEventListener('click', () => { document.getElementById('bioMenu').hidden = true; menu.hidden = !menu.hidden; });
    items.forEach((b) => b.addEventListener('click', () => apply(b.dataset.fm)));
    document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !e.target.closest('.bio-wrap')) menu.hidden = true; }, true);
  })();
  window.__p3ResSpot = () => (F && F.res ? { cx: F.res.cx, cz: F.res.cz, a: F.res.a, b: F.res.b } : null);   // ตำแหน่ง/ขนาดบ่อพัก (วางเครื่องตีน้ำบ่อพัก)
  window.__p3ResCanalSpot = () => {   // มุมบ่อพักที่ติดคลองที่สุด (วางปั๊มระบายลงคลอง) — ออกจากกลางบ่อไปทางมุมนั้นจนพ้นขอบน้ำเล็กน้อย
    if (!F || !F.res || !F.canalPts || !F.canalPts.length) return null; const r = F.res; let best = null, bd = 1e9;
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sz]) => { const x = r.cx + sx * r.a, z = r.cz + sz * r.b; let m = 1e9; F.canalPts.forEach((q) => { const d = Math.hypot(q.x - x, q.z - z); if (d < m) m = d; }); if (m < bd) { bd = m; best = [sx, sz]; } });
    for (let k = 0.5; k <= 1.6; k += 0.01) { const x = r.cx + best[0] * r.a * k, z = r.cz + best[1] * r.b * k; if (r.n(x, z) >= 1.06) return { x, z }; }
    return { x: r.cx + best[0] * r.a * 1.2, z: r.cz + best[1] * r.b * 1.2 };
  };
  window.__p3Link = (e) => { const g = linkGeom(e); return { ok: g.ok, reason: g.reason || '' }; };
  // ท่อน้ำเข้า/ออกของบ่อเลี้ยง (เจ้าของสั่ง 2026-12-02): น้ำเติมไหลเข้าที่ปลายท่อริมขอบบ่อ (pd) ไม่ใช่ผสมทั้งบ่อทันที; น้ำที่สูบออกพาก้อนสารออกตามสัดส่วน
  window.__p3PumpPorts = (e) => { if (!S) return null; const g = linkGeom(e); return g && g.ok ? { ps: g.ps || null, pd: g.pd || null } : null; };
  window.__p3PortToward = (key) => {   // จุดริมขอบน้ำบ่อเลี้ยงที่ใกล้แหล่ง key ที่สุด (ใช้กับปุ่มเติม/ถ่ายที่ไม่มีปั๊มวางจริง)
    if (!S) return null; let cx, cz; if (key === 'reservoir' && F.res) { cx = F.res.cx; cz = F.res.cz; } else if (key === 'waste' && F.waste) { cx = F.waste.cx; cz = F.waste.cz; } else if (key === 'canal' && F.canalPts && F.canalPts[0]) { cx = F.canalPts[0].x; cz = F.canalPts[0].z; } else return null;
    // ปลายท่ออยู่ที่ "ขอบบ่อ" (ขอบคัน ที่ระดับน้ำเต็ม) เสมอ ไม่ใช่ที่ขอบน้ำ — บ่อว่างเปล่าขอบน้ำหดเข้ากลางบ่อ ท่อจะยื่นไปกลางบ่อ (เจ้าของสั่ง 2026-12-02: ท่อเติมลงที่ขอบบ่อพอ)
    const nwR = waterN(-MAXD + Math.max(S.cfg.water || 0, MAXD - 0.2)), n = nrm(cx, cz), k = n > 1e-6 ? nwR / n : 1; return { x: cx * k, z: cz * k };
  };
  window.__p3PlumeOut = (frac) => { const Fs = FS; if (!Fs || !(frac > 0) || !Fs.plumeAny) return; const kk = Math.max(0, 1 - Math.min(0.95, frac)); [Fs.pCa, Fs.pMg, Fs.pAlk, Fs.pCt, Fs.pSal, Fs.pMic].forEach((arr) => { for (let n = 0; n < arr.length; n++) arr[n] *= kk; }); };   // น้ำออกจากบ่อ → ก้อนสารออกตามสัดส่วนปริมาตร (ความเข้มข้นเฉลี่ยคงเดิม)
  /* เครื่องตีน้ำกวนจนสารที่เติมกลายเป็นเนื้อเดียวกับน้ำ: ตัดสัดส่วน frac ออกจากก้อนสาร แล้วคืนค่าต่อลิตรให้ sim.js ไปบวกเข้าน้ำหลัก (ยอดรวมในบ่อเท่าเดิม) */
  window.__p3PlumeMerge = (frac) => { const Fs = FS; if (!Fs || !(frac > 0) || !Fs.plumeAny || !window.__p3PlumeMean) return null; const m = window.__p3PlumeMean(); if (!m) return null; const k = Math.min(1, frac), kk = 1 - k; [Fs.pCa, Fs.pMg, Fs.pAlk, Fs.pCt, Fs.pSal].forEach((arr) => { for (let n = 0; n < arr.length; n++) arr[n] *= kk; }); return { ca: m.ca * k, mg: m.mg * k, alk: m.alk * k, ct: m.ct * k, sal: m.sal * k }; };
  const _lampTex = {}; let _gearTex = null;
  function gearMat() {
    if (!_gearTex) { const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); g.translate(48, 48); g.fillStyle = '#ffd24a'; g.strokeStyle = '#0b0f1e'; g.lineWidth = 5; g.beginPath(); for (let i = 0; i < 16; i++) { const a0 = i / 16 * Math.PI * 2, a1 = (i + 0.5) / 16 * Math.PI * 2, r1 = i % 2 ? 44 : 33; g.lineTo(Math.cos(a0) * r1, Math.sin(a0) * r1); g.lineTo(Math.cos(a1) * r1, Math.sin(a1) * r1); } g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fillStyle = '#0b0f1e'; g.fill(); _gearTex = new THREE.CanvasTexture(c); _gearTex.userData.keep = true; }
    const m = new THREE.SpriteMaterial({ map: _gearTex, depthTest: false, transparent: true }); S.gears.push(m); return m;
  }
  // ===== เครื่องตีน้ำหลายแบบ (เจ้าของสั่ง 2026-12-09): e.model = paddle (เดิม) | paddle4 | arm | spiron =====
  // แกนของโมเดล: ทิศพ่นน้ำ = +x ของกลุ่ม (rot) • แกนเพลา = +z ของกลุ่ม (ตั้งฉากกับทิศพ่น)
  const AERM = { paddle: { kw: 2.2 }, paddle4: { kw: 1.5 }, arm: { kw: 2.2 }, spiron: { kw: 2.2 } };   // kW ที่ 100 รอบ/นาที — ต้องตรงกับ AER_MODELS ใน sim.js
  const ARM_EM = [2.29, 4.12, 5.96];   // ตำแหน่งจุดพ่นของช่วงแขนแรก (ม. จากแท่นเครื่องตามแนวเพลา) — ช่วงถัดไป +6 ม. ; หัวแท่นยาวถึง 1.24 ม. ช่วงแขนเริ่มที่ 1.12 ม.
  const aerSegs = (e) => Math.max(1, Math.min(4, Math.floor(Number(e && e.segs) || 1)));
  /* ต่อแขนได้ต่อเมื่อปลายแขนยังอยู่ในน้ำ ไม่ชนฝั่ง (เจ้าของสั่ง 2026-12-28) */
  window.__p3ArmFits = (e, segs) => {
    if (!S || !S.cfg) return true; const rot = Number(e.rot || 0), qx = Math.sin(rot), qz = Math.cos(rot), res = e.pond === 'reservoir', lv = res ? S.cfg.resLevel : S.cfg.water, yw = -MAXD + (lv > 0.3 ? lv : 1.5);
    for (let s = 1; s <= 6 * segs + 1.24; s += 0.4) { const x = e.x + qx * s, z = e.z + qz * s; if (res ? F.res.n(x, z) >= waterNb(F.res, yw) : nrm(x, z) >= waterN(yw)) return false; }
    return true;
  };
  function aerEmitters(e) {   // จุดพ่นน้ำของเครื่อง 1 เครื่อง [{ x, z, hx, hz, w }] — ผลรวม w = กำลังไฟเทียบเครื่องเดิม 2.2 kW (แรงน้ำ/ออกซิเจนเฉพาะที่ ∝ กำลังไฟ)
    const rot = Number(e.rot || 0), hx = Math.cos(rot), hz = -Math.sin(rot), qx = Math.sin(rot), qz = Math.cos(rot), m = e.model || 'paddle', kf = (AERM[m] || AERM.paddle).kw / 2.2, out = [];
    const at = (sz, w) => out.push({ x: e.x + qx * sz, z: e.z + qz * sz, hx, hz, w });
    if (m === 'paddle4') { at(0.82, kf / 2); at(-0.82, kf / 2); }
    else if (m === 'arm') { const S = aerSegs(e); for (let k = 0; k < S; k++) ARM_EM.forEach((d) => at(d + 6 * k, kf / (3 * S))); }   // ใบพัด 6 ชุดต่อช่วง รวมเป็นคู่ → 3 จุดพ่นต่อช่วง
    else if (m === 'spiron') { at(1.41, kf / 2); at(3.11, kf / 2); }
    else out.push({ x: e.x, z: e.z, hx, hz, w: kf });
    return out;
  }
  window.__aerEmit = aerEmitters;
  function headArrow(x, y, z, hx, hz, len, color) {   // ลูกศรเส้นเล็กๆ ชี้ทิศทางการทำงาน
    const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 });
    const st = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.07), mat); st.position.x = len / 2;
    const hd = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 8), mat); hd.rotation.z = -Math.PI / 2; hd.position.x = len + 0.25;
    g.add(st, hd); g.position.set(x, y, z); g.rotation.y = Math.atan2(-hz, hx); g.renderOrder = 20; return g;
  }
  // กระแสน้ำจากเครื่องตีน้ำ: เดินตามทิศที่เครื่องดัน ระยะส่งสูงสุด R ม. ชนคัน/ขอบบ่อแล้วไถลไปตามขอบ (เสียกำลังบางส่วน)
  function currentPaths(x0, z0, hx0, hz0, nw, R) {
    const lim = nw * 0.97, paths = [], hits = [], ends = [], EPS = 0.4;
    const norm = (x, z) => { const gx = nrm(x + EPS, z) - nrm(x - EPS, z), gz = nrm(x, z + EPS) - nrm(x, z - EPS), l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l]; };
    [-0.22, 0, 0.22].forEach((spread, si) => {
      const ca = Math.cos(spread), sa = Math.sin(spread); let dx = hx0 * ca - hz0 * sa, dz = hx0 * sa + hz0 * ca, x = x0 + hx0 * 1.8, z = z0 + hz0 * 1.8, left = R, hitN = 0;
      const pts = [{ x, z }];
      for (let i = 0; i < 70 && left > 0; i++) {
        let nx = x + dx, nz = z + dz;
        if (nrm(nx, nz) > lim) {
          const [gx, gz] = norm(nx, nz), dn = dx * gx + dz * gz; hitN++;
          if (hitN === 1 && si === 1) hits.push({ x: nx, z: nz });
          let tx = dx - dn * gx, tz = dz - dn * gz, tl = Math.hypot(tx, tz);
          if (tl < 0.25) { tx = -gz; tz = gx; tl = 1; }   // ชนตรงๆ → ไถลไปตามขอบ
          dx = tx / tl; dz = tz / tl; left -= R * 0.18; nx = x + dx * 0.6; nz = z + dz * 0.6; if (nrm(nx, nz) > lim) { nx = x; nz = z; }
        }
        x = nx; z = nz; left -= 1; pts.push({ x, z }); if (hitN > 3) break;
      }
      paths.push(pts); if (si === 1) ends.push({ x, z });
    });
    return { paths, hits, ends };
  }
  // ===== แบบจำลองกระแสน้ำก้นบ่อ → แผนที่เลนสะสม =====
  // กระแสผิวน้ำจากเครื่องตีน้ำ (เจ็ตตามทิศหัน อ่อนลงตามระยะ ไถลตามคัน) → น้ำไหลย้อนกลับที่ก้นบ่อสวนทาง (ยิ่งลึกยิ่งอ่อน)
  // โบลเวอร์: ฟองอากาศยกน้ำขึ้นตามแนวท่อ ก้นบ่อไหลเข้าหาแนวท่อ • เลนตกตะกอนมากที่จุดกระแสก้นบ่อนิ่ง/รวมกัน และจุดลึกกลางบ่อ
  function computeFlow(cfg, nw, yw) {
    const A0 = A() * nw, B0 = B() * nw, cs = 2, nx = Math.ceil(2 * A0 / cs) + 1, nz = Math.ceil(2 * B0 / cs) + 1, x0 = -A0, z0 = -B0, N = nx * nz;
    const vx = new Float32Array(N), vz = new Float32Array(N), paths = [], hitsAll = [], endsAll = [], eqs = cfg.equip || [];
    const inside = (x, z) => nrm(x, z) < 0.97 * nw, R = 3.5;
    const splat = (x, z, ax, az) => { const i0 = Math.max(0, Math.floor((x - R - x0) / cs)), i1 = Math.min(nx - 1, Math.ceil((x + R - x0) / cs)), j0 = Math.max(0, Math.floor((z - R - z0) / cs)), j1 = Math.min(nz - 1, Math.ceil((z + R - z0) / cs)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(x0 + i * cs - x, z0 + j * cs - z); if (d < R) { const w = 1 - d / R; vx[j * nx + i] += ax * w; vz[j * nx + i] += az * w; } } };
    eqs.forEach((e) => {
      if (e.type !== 'aerator' || !e.on || nrm(e.x, e.z) > 0.97 * nw) return;
      aerEmitters(e).forEach((em) => {
        const cur = currentPaths(em.x, em.z, em.hx, em.hz, nw, 30); paths.push({ id: e.id, cur });
        cur.paths.forEach((pts, si) => { for (let k = 0; k < pts.length - 1; k++) { const dx = pts[k + 1].x - pts[k].x, dz = pts[k + 1].z - pts[k].z, l = Math.hypot(dx, dz) || 1, v = 0.35 * em.w * Math.exp(-k / 18) * (si === 1 ? 1 : 0.55); splat(pts[k].x, pts[k].z, dx / l * v, dz / l * v); } });
      });
    });
    const kd = 0.7 / (1 + 0.6 * cfg.water), bx = new Float32Array(N), bz = new Float32Array(N);
    for (let n = 0; n < N; n++) { bx[n] = -kd * vx[n]; bz[n] = -kd * vz[n]; }
    eqs.forEach((e) => {   // โบลเวอร์: ก้นบ่อไหลเข้าหาแนวท่อกระจายอากาศ
      if (e.type !== 'blower' || !e.on) return; const gm = linkGeom(e); if (!gm.ok || !gm.diff) return;
      gm.diff.concat([{ x: gm.pd.x, z: gm.pd.z }]).forEach((p) => { for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const dx = p.x - (x0 + i * cs), dz = p.z - (z0 + j * cs), d = Math.hypot(dx, dz); if (d < 9 && d > 0.3) { const v = 0.12 * (1 - d / 9) / (1 + 0.6 * cfg.water); bx[j * nx + i] += dx / d * v; bz[j * nx + i] += dz / d * v; } } });
    });
    const w = new Float32Array(N); let sum = 0, cnt = 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * cs, z = z0 + j * cs, n = j * nx + i; if (!inside(x, z)) { w[n] = 0; continue; }
      const sp = Math.hypot(bx[n], bz[n]);
      const dv = (i > 0 && i < nx - 1 && j > 0 && j < nz - 1) ? ((bx[n + 1] - bx[n - 1]) + (bz[n + nx] - bz[n - nx])) / (2 * cs) : 0;   // ค่าลบ = กระแสก้นบ่อไหลมารวมกัน
      const base = Math.exp(-Math.pow(sp / 0.06, 2)), focus = 1 + 0.9 * Math.pow(1 - Math.min(1, nrm(x, z) / nw), 1.5), conv = 1 + 35 * Math.max(0, -dv);
      w[n] = base * focus * conv; sum += w[n]; cnt++;
    }
    const mean = sum / Math.max(1, cnt); for (let n = 0; n < N; n++) w[n] /= mean || 1;
    const F2 = { nx, nz, cs, x0, z0, w, bx, bz, vx, vz, paths, inside, nw };
    F2.at = (x, z) => { const i = Math.round((x - x0) / cs), j = Math.round((z - z0) / cs); return i < 0 || j < 0 || i >= nx || j >= nz ? 0 : w[j * nx + i]; };
    return F2;
  }
  function sludgeMesh(fl, yw, nw) {   // แผนที่ความหนาของเลน (สีน้ำตาลเข้ม = เลนสะสมมาก)
    const c = document.createElement('canvas'); c.width = fl.nx; c.height = fl.nz; const g = c.getContext('2d'), im = g.createImageData(fl.nx, fl.nz);
    for (let n = 0; n < fl.w.length; n++) { const v = fl.w[n], a = v <= 0 ? 0 : Math.max(0, Math.min(0.72, (v - 0.5) * 0.55)); im.data[n * 4] = 92; im.data[n * 4 + 1] = 58; im.data[n * 4 + 2] = 26; im.data[n * 4 + 3] = Math.round(a * 255); }
    g.putImageData(im, 0, 0); const tx = new THREE.CanvasTexture(c); tx.magFilter = THREE.LinearFilter; tx.minFilter = THREE.LinearFilter;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(fl.nx * fl.cs, fl.nz * fl.cs).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, depthTest: !(kind === 'floor' && window.__p3Harvest) }));   // โหมดจับ น้ำแห้ง: แผ่นสีพื้นบ่ออยู่ต่ำกว่าพื้น ต้องวาดทับ m.position.set(fl.x0 + (fl.nx - 1) * fl.cs / 2, yw + 0.08, fl.z0 + (fl.nz - 1) * fl.cs / 2); m.renderOrder = 6; return m;
  }
  // ภาพรวมกระแสน้ำที่หมุนวนในบ่อ: รวมกระแสของทุกเครื่อง เกลี่ยให้ต่อเนื่อง บังคับให้ไหลไถลไปตามคัน แล้วลากเส้นกระแสจากหลายจุด
  function overviewLines(fl) {
    const { nx, nz, cs, x0, z0, nw } = fl, N = nx * nz;
    const blur = (a, passes) => { let cur = a; for (let p = 0; p < passes; p++) { const nxt = new Float32Array(N); for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const n = j * nx + i; nxt[n] = (4 * cur[n] + cur[n - 1] + cur[n + 1] + cur[n - nx] + cur[n + nx]) / 8; } cur = nxt; } return cur; };
    const slide = (ux, uz) => {   // ตัดส่วนที่พุ่งเข้าหาคัน ให้ไหลไถลตามขอบ
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const n = j * nx + i, x = x0 + i * cs, z = z0 + j * cs, r = nrm(x, z) / nw; if (r < 0.65) continue; const gx = nrm(x + 0.4, z) - nrm(x - 0.4, z), gz = nrm(x, z + 0.4) - nrm(x, z - 0.4), gl = Math.hypot(gx, gz) || 1, nxn = gx / gl, nzn = gz / gl, dn = ux[n] * nxn + uz[n] * nzn, wgt = sstep((r - 0.65) / 0.3); ux[n] -= dn * nxn * wgt; uz[n] -= dn * nzn * wgt; }
    };
    const S1x = blur(fl.vx, 4), S1z = blur(fl.vz, 4), B1x = blur(fl.bx, 4), B1z = blur(fl.bz, 4); slide(S1x, S1z); slide(B1x, B1z);
    const samp = (ux, uz, x, z) => { const i = Math.round((x - x0) / cs), j = Math.round((z - z0) / cs); if (i < 0 || j < 0 || i >= nx || j >= nz) return [0, 0]; return [ux[j * nx + i], uz[j * nx + i]]; };
    const trace = (ux, uz, minV) => {
      const lines = [], seen = new Set();
      for (let z = z0 + 3; z < -z0; z += 5) for (let x = x0 + 3; x < -x0; x += 5) {
        if (nrm(x, z) > 0.9 * nw) continue; const [sx, sz] = samp(ux, uz, x, z); if (Math.hypot(sx, sz) < minV) continue;
        const key = Math.round(x / 5) + ',' + Math.round(z / 5); if (seen.has(key)) continue;
        const pts = [{ x, z }]; let px = x, pz = z;
        for (let k = 0; k < 55; k++) { const [vx2, vz2] = samp(ux, uz, px, pz), sp = Math.hypot(vx2, vz2); if (sp < minV * 0.5) break; const nxp = px + vx2 / sp * 1.2, nzp = pz + vz2 / sp * 1.2; if (nrm(nxp, nzp) > 0.96 * nw) break; px = nxp; pz = nzp; pts.push({ x: px, z: pz }); seen.add(Math.round(px / 5) + ',' + Math.round(pz / 5)); }
        if (pts.length > 6) lines.push(pts);
        if (lines.length >= 22) return lines;
      }
      return lines;
    };
    return { surface: trace(S1x, S1z, 0.012), bottom: trace(B1x, B1z, 0.009) };
  }
  function addLines(wg, y, lines, color, op, dotsOn) {
    lines.forEach((pts) => {
      const arr = new Float32Array(pts.length * 3); pts.forEach((p, i) => { arr[i * 3] = p.x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = p.z; });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3)); const ln = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: op, depthTest: false })); ln.renderOrder = 18; wg.add(ln);
      const n = Math.max(2, Math.floor(pts.length / 4)), dp = new Float32Array(n * 3), dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
      const dots = new THREE.Points(dg, new THREE.PointsMaterial({ color, size: 0.55, map: dropTex(), transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, alphaTest: 0.05 })); dots.frustumCulled = false; dots.renderOrder = 19; wg.add(dots);
      S.flows.push({ pts, dots, dp, n, yw: y + 0.02 });
      const l = pts[pts.length - 1], p = pts[pts.length - 2], hd = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 8), new THREE.MeshBasicMaterial({ color, depthTest: false })); hd.position.set(l.x, y, l.z); hd.rotation.set(0, Math.atan2(-(l.z - p.z), l.x - p.x), -Math.PI / 2); hd.renderOrder = 20; wg.add(hd);
    });
  }

  // ===== จำลองกระแสน้ำจริงตามเวลาเกม (ของไหลไม่อัดตัว 2 มิติ แบบ Stable Fluids) =====
  // น้ำเริ่มนิ่ง → เครื่องตีน้ำให้แรงผลักต่อเนื่อง (แรง/ความลึกน้ำ) → กระแสค่อยๆ เร่งขึ้นตามเวลาเกม, มีแรงเสียดทานก้นบ่อทำให้ลดลง,
  // น้ำที่ถูกดันต้องไหลอ้อมกลับ (ไม่ทะลุคัน) • กระแสก้นบ่อ = ไหลย้อนกลับของผิวน้ำ (ยิ่งลึกยิ่งอ่อน) + ลมจากโบลเวอร์ • เลนสะสมตามค่าเฉลี่ยกระแสก้นบ่อ
  let FS = null;
  const FLOW = { A: 0.012, MU: 0.0012, GAIN: 25 };
  function fsEnsure() {
    if (FS) return FS;
    const nwMax = 1.45, A0 = A() * nwMax, B0 = B() * nwMax, cs = 2, nx = Math.ceil(2 * A0 / cs) + 2, nz = Math.ceil(2 * B0 / cs) + 2, N = nx * nz, mk = () => new Float32Array(N);
    const _c0 = getCfg(); FS = { gk: _c0.rai + '|' + _c0.resRai, nx, nz, cs, x0: -A0, z0: -B0, N, mask: new Uint8Array(N), u: mk(), v: mk(), a: mk(), b: mk(), p: mk(), dv: mk(), avg: mk(), bfx: mk(), bfz: mk(), fx: mk(), fz: mk(), w: mk(), last: null, nw: 1, depth: 1, view: null, hasForce: false, tW: 0, tO: 0, feed: mk(), feedOld: mk(), pLm: mk(), pW: mk(), pCa: mk(), pMg: mk(), pAlk: mk(), pCt: mk(), pSal: mk(), pMic: mk(), plumeAny: false, pB: mk(), pK: mk(), pG: mk(), fT: mk(), fTTL: mk(), mud: mk(), mudInit: false, gdx: mk(), gdz: mk(), feedTotal: 0, simT: 0, feedW: {} };
    if (window.__p3Pending) applyPending();
    FS.atW = (x, z) => { const i = Math.round((x - FS.x0) / FS.cs), j = Math.round((z - FS.z0) / FS.cs); return i < 0 || j < 0 || i >= FS.nx || j >= FS.nz ? 0 : FS.w[j * FS.nx + i]; };
    return FS;
  }
  // ===== บันทึก/โหลดสถานะก้นบ่อ+กระแสน้ำ ไปกับเซฟเกม (เก็บเฉพาะเซลล์ที่มีค่า เพื่อให้ไฟล์เล็ก) =====
  window.__p3Export = () => {
    const F = FS; if (!F) return window.__p3Pending || null; const sp = (a, d) => { const o = []; for (let n = 0; n < a.length; n++) { const v = a[n]; if (Math.abs(v) > 1e-4) o.push(n, +v.toFixed(d)); } return o; };
    return { nx: F.nx, nz: F.nz, feed: sp(F.feed, 3), pB: sp(F.pB, 3), pK: sp(F.pK, 3), pG: sp(F.pG, 3), u: sp(F.u, 4), v: sp(F.v, 4), avg: sp(F.avg, 4), pLm: sp(F.pLm, 3), pW: sp(F.pW, 3), mud: sp(F.mud, 2), mudInit: !!F.mudInit, pCa: sp(F.pCa, 6), pMg: sp(F.pMg, 6), pAlk: sp(F.pAlk, 6), pCt: sp(F.pCt, 6), pSal: sp(F.pSal, 4), pMic: sp(F.pMic, 0), plumeAny: !!F.plumeAny, feedTotal: F.feedTotal, simT: F.simT };
  };
  function applyPending() {
    const o = window.__p3Pending, F = FS; if (!o || !F) return; window.__p3Pending = null; if (o.nx !== F.nx || o.nz !== F.nz) return;
    const put = (arr, lst) => { arr.fill(0); for (let i = 0; i + 1 < lst.length; i += 2) arr[lst[i]] = lst[i + 1]; };
    put(F.feed, o.feed || []); put(F.pB, o.pB || []); put(F.pK, o.pK || []); put(F.pG, o.pG || []); put(F.u, o.u || []); put(F.v, o.v || []); put(F.avg, o.avg || []); put(F.pLm, o.pLm || []); put(F.pW, o.pW || []); put(F.mud, o.mud || []); F.mudInit = !!o.mudInit; put(F.pCa, o.pCa || []); put(F.pMg, o.pMg || []); put(F.pAlk, o.pAlk || []); put(F.pCt, o.pCt || []); put(F.pSal, o.pSal || []); put(F.pMic, o.pMic || []); F.plumeAny = !!o.plumeAny; F.feedTotal = o.feedTotal || 0; F.simT = o.simT || 0;
  }
  window.__p3Import = (o) => { window.__p3Pending = o || null; if (!o) FS = null; else if (FS) applyPending(); };
  const fsKd = () => 0.7 / (1 + 0.6 * FS.depth);
  function fsMask(nw) {
    const F = FS, lost = []; for (let j = 0; j < F.nz; j++) for (let i = 0; i < F.nx; i++) { const n = j * F.nx + i, x = F.x0 + i * F.cs, z = F.z0 + j * F.cs, f = (i > 0 && j > 0 && i < F.nx - 1 && j < F.nz - 1 && nrm(x, z) < 0.97 * nw) ? 1 : 0; F.mask[n] = f; if (!f) { if (F.pCa[n] || F.pMg[n] || F.pAlk[n] || F.pCt[n] || F.pSal[n]) lost.push(n, F.pCa[n], F.pMg[n], F.pAlk[n], F.pCt[n], F.pSal[n]); F.u[n] = 0; F.v[n] = 0; F.avg[n] = 0; F.pB[n] = 0; F.pK[n] = 0; F.pG[n] = 0; F.gdx[n] = 0; F.gdz[n] = 0; F.pCa[n] = 0; F.pMg[n] = 0; F.pAlk[n] = 0; F.pCt[n] = 0; F.pSal[n] = 0; F.pMic[n] = 0; F.pLm[n] = 0; F.pW[n] = 0; }
      else { const hx = (floorY(x + F.cs, z) - floorY(x - F.cs, z)) / (2 * F.cs), hz = (floorY(x, z + F.cs) - floorY(x, z - F.cs)) / (2 * F.cs), mg = Math.hypot(hx, hz); if (mg > 1e-4) { const sc = 0.01 * Math.min(1, mg / 0.1) / mg; F.gdx[n] = -hx * sc; F.gdz[n] = -hz * sc; } else { F.gdx[n] = 0; F.gdz[n] = 0; } } }
    // น้ำลดลงจนเซลล์ริมตลิ่งแห้ง: ไอออนในก้อนสารที่อยู่ตรงนั้นต้องไม่หายไปเฉยๆ (ความเค็ม/Ca/Mg/ด่างจะตกเอง) — ย้ายไปเซลล์ที่ยังเปียกใกล้สุด (ไม่เกิน 4 เซลล์)
    for (let q = 0; q < lost.length; q += 6) {
      const n0 = lost[q], i0 = n0 % F.nx, j0 = Math.floor(n0 / F.nx); let best = -1, bd = 1e9;
      for (let dj = -4; dj <= 4; dj++) for (let di = -4; di <= 4; di++) { const ii = i0 + di, jj = j0 + dj; if (ii < 0 || jj < 0 || ii >= F.nx || jj >= F.nz) continue; const m = jj * F.nx + ii; if (!F.mask[m]) continue; const d = di * di + dj * dj; if (d < bd) { bd = d; best = m; } }
      if (best >= 0) { F.pCa[best] += lost[q + 1]; F.pMg[best] += lost[q + 2]; F.pAlk[best] += lost[q + 3]; F.pCt[best] += lost[q + 4]; F.pSal[best] += lost[q + 5]; }
    }
  }
  function fsForces(cfg, nw) {
    const F = FS, { nx, nz, cs } = F; F.fx.fill(0); F.fz.fill(0); F.bfx.fill(0); F.bfz.fill(0); F.hasForce = false;
    const dep = Math.max(0.5, cfg.water), Amp = FLOW.A * (1.2 / dep);
    (cfg.equip || []).forEach((e) => {
      if (e.type === 'aerator' && e.on && nrm(e.x, e.z) < 0.97 * nw) {
        F.hasForce = true; const rpmK0 = ([40, 60, 80, 100, 120].indexOf(Number(e.rpm)) >= 0 ? Number(e.rpm) : 60) / 100;   // แรงดันน้ำ ∝ รอบ/นาที (เริ่มต้น 60 รอบ; ค่าอ้างอิง 100) × กำลังไฟของแบบเครื่อง (em.w)
        aerEmitters(e).forEach((em) => {
        const hx = em.hx, hz = em.hz, rpmK = rpmK0 * em.w;
        const i0 = Math.max(1, Math.floor((em.x - 17 - F.x0) / cs)), i1 = Math.min(nx - 2, Math.ceil((em.x + 17 - F.x0) / cs)), j0 = Math.max(1, Math.floor((em.z - 17 - F.z0) / cs)), j1 = Math.min(nz - 2, Math.ceil((em.z + 17 - F.z0) / cs));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const rx = F.x0 + i * cs - em.x, rz = F.z0 + j * cs - em.z, s = rx * hx + rz * hz; if (s < 0.5 || s > 16) continue;
          const t = -rx * hz + rz * hx, sg = 1.2 + 0.12 * s, wgt = Math.exp(-Math.pow(t / sg, 2)) * Math.exp(-s / 9) * sstep((s - 0.5) / 1.5), n = j * nx + i; F.fx[n] += Amp * rpmK * wgt * hx; F.fz[n] += Amp * rpmK * wgt * hz;
        }
        });
      }
      if (e.type === 'blower' && e.on) {
        if (!S) return; const gm = linkGeom(e); if (!gm.ok || !gm.diff) return; F.hasForce = true;
        gm.diff.concat([{ x: gm.pd.x, z: gm.pd.z }]).forEach((p) => { for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const dx = p.x - (F.x0 + i * cs), dz = p.z - (F.z0 + j * cs), d = Math.hypot(dx, dz); if (d < 9 && d > 0.3) { const v = 0.12 * (1 - d / 9) / (1 + 0.6 * cfg.water), n = j * nx + i; F.bfx[n] += dx / d * v; F.bfz[n] += dz / d * v; } } });
      }
    });
  }
  function fsBil(arr, gi, gj) {
    const F = FS, i = Math.max(0, Math.min(F.nx - 1.001, gi)), j = Math.max(0, Math.min(F.nz - 1.001, gj)), i0 = Math.floor(i), j0 = Math.floor(j), fx = i - i0, fz = j - j0, n = j0 * F.nx + i0;
    return arr[n] * (1 - fx) * (1 - fz) + arr[n + 1] * fx * (1 - fz) + arr[n + F.nx] * (1 - fx) * fz + arr[n + F.nx + 1] * fx * fz;
  }
  function fsStep(dt) {
    const F = FS, { nx, nz, N, mask, u, v, a, b, p, dv } = F, damp = Math.exp(-FLOW.MU * dt), cs = F.cs;
    for (let n = 0; n < N; n++) { if (mask[n]) { u[n] = (u[n] + F.fx[n] * dt) * damp; v[n] = (v[n] + F.fz[n] * dt) * damp; } else { u[n] = 0; v[n] = 0; } }
    a.set(u); b.set(v); const k = dt / cs;   // พาความเร็วไปกับน้ำเอง (semi-Lagrangian)
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const n = j * nx + i; if (!mask[n]) continue; const gi = i - k * a[n], gj = j - k * b[n]; u[n] = fsBil(a, gi, gj); v[n] = fsBil(b, gi, gj); }
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const n = j * nx + i; if (!mask[n]) { dv[n] = 0; p[n] = 0; continue; } dv[n] = -0.5 * cs * ((u[n + 1] - u[n - 1]) + (v[n + nx] - v[n - nx])); p[n] = 0; }
    for (let it = 0; it < 20; it++) for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const n = j * nx + i; if (!mask[n]) continue; const pc = p[n], pl = mask[n - 1] ? p[n - 1] : pc, pr = mask[n + 1] ? p[n + 1] : pc, pu = mask[n - nx] ? p[n - nx] : pc, pd = mask[n + nx] ? p[n + nx] : pc; p[n] = (dv[n] + pl + pr + pu + pd) / 4;
    }
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const n = j * nx + i; if (!mask[n]) continue; const pc = p[n], pl = mask[n - 1] ? p[n - 1] : pc, pr = mask[n + 1] ? p[n + 1] : pc, pu = mask[n - nx] ? p[n - nx] : pc, pd = mask[n + nx] ? p[n + nx] : pc;
      u[n] -= 0.5 * (pr - pl) / cs; v[n] -= 0.5 * (pd - pu) / cs;
    }
  }
  const fsVb = (n) => { const F = FS, kd = fsKd(); return [-kd * F.u[n] + F.bfx[n], -kd * F.v[n] + F.bfz[n]]; };
  function fsWeights() {   // ความหนาแน่นเลนสัมพัทธ์ ตามค่าเฉลี่ยกระแสก้นบ่อ + จุดกระแสรวมกัน + จุดลึกกลางบ่อ
    const F = FS, { nx, nz, cs } = F; let sum = 0, cnt = 0; const bx = new Float32Array(F.N), bz = new Float32Array(F.N), kd = fsKd();
    for (let n = 0; n < F.N; n++) { bx[n] = -kd * F.u[n] + F.bfx[n]; bz[n] = -kd * F.v[n] + F.bfz[n]; }
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const n = j * nx + i; if (!F.mask[n]) { F.w[n] = 0; continue; } const x = F.x0 + i * cs, z = F.z0 + j * cs;
      const dvg = F.mask[n - 1] && F.mask[n + 1] && F.mask[n - nx] && F.mask[n + nx] ? ((bx[n + 1] - bx[n - 1]) + (bz[n + nx] - bz[n - nx])) / (2 * cs) : 0;
      const base = Math.exp(-Math.pow(F.avg[n] / 0.035, 2)), focus = 1 + 2.2 * Math.pow(1 - Math.min(1, nrm(x, z) / F.nw), 1.5), conv = 1 + 35 * Math.max(0, -dvg);
      F.w[n] = base * focus * conv; sum += F.w[n]; cnt++;
    }
    const mean = sum / Math.max(1, cnt) || 1; for (let n = 0; n < F.N; n++) F.w[n] /= mean;
    if (!F.mudInit) { const sl = (getCfg().sludge); if (sl != null) { for (let n = 0; n < F.N; n++) F.mud[n] = F.mask[n] ? F.w[n] * sl : 0; F.mudInit = true; } }   // เลนก้นบ่อ: เริ่มจากรูปแบบการสะสมตามกระแสน้ำ × ปริมาณเลนรวม (%)
  }
  // กุ้งคุ้ยพื้น: ในเซลล์ที่มีกุ้งคุ้ย เลนถูกเขี่ย ~70% ไหลไปเซลล์ปลายน้ำตามกระแส (พื้นตรงนั้นสะอาดขึ้น) อีก ~30% ฟุ้งลอยไปเฉยๆ แล้วตกกลับ (นับเป็นความขุ่นฝั่ง sim.js) — arr[n] = Σ√น้ำหนักกุ้งที่คุ้ยในเซลล์ (เจ้าของสั่ง 2026-12-11)
  window.__p3Dig = (arr, dtSec) => {
    const F = FS; if (!F || !F.mudInit || !arr) return; const dh = (dtSec || 0) / 3600;
    for (let n = 0; n < F.N; n++) {
      const a = arr[n]; if (!(a > 0) || !F.mask[n]) continue; const f = Math.min(0.08, a * 0.0006 * dh), mv = F.mud[n] * f; if (!(mv > 0)) continue;
      const i = n % F.nx, j = (n / F.nx) | 0, u = F.u[n], v = F.v[n], di = Math.abs(u) >= Math.abs(v) ? (u >= 0 ? 1 : -1) : 0, dj = di ? 0 : (v >= 0 ? 1 : -1), ni = i + di, nj = j + dj;
      F.mud[n] -= mv; const m2 = (ni >= 0 && nj >= 0 && ni < F.nx && nj < F.nz) ? nj * F.nx + ni : -1;
      F.mud[(m2 >= 0 && F.mask[m2]) ? m2 : n] += 0.7 * mv;
    }
  };
  window.__p3MudScale = (k) => { const F = FS; if (!F || !F.mudInit || !(k >= 0)) return; for (let n = 0; n < F.N; n++) { F.mud[n] *= k; F.pB[n] *= k; F.pK[n] *= k; F.pG[n] *= k; F.pW[n] *= k; } };   // ฉีดเลน: ลดเลนทั้งบ่อตามสัดส่วน
  window.__p3MudMean = () => { const F = FS; if (!F || !F.mudInit) return null; let s = 0, c = 0; for (let n = 0; n < F.N; n++) if (F.mask[n]) { s += F.mud[n]; c++; } return c ? s / c : 0; };
  // ปั๊มดูดเลนดูดเฉพาะรอบ "จุดดูด" (x,z) รัศมี R ม. (เจ้าของสั่ง 50 ซม.) — ไม่ดูดทั้งบ่อ: เลนในเซลล์ตรงจุดดูดถูกดึงด้วยอัตราจำกัด (หัวดูดเอื้อมถึงรัศมี ~1.5R เพราะเลนอ่อนไหลเข้า; เลนรอบๆ ค่อยไหลมาเติมหลุมในอัตรา ~1/20 นาที — ค่าประมาณของ Claude)
  // เลนที่ถูกดูดแล้วสะสมกลับเองทีหลังตามกระแสน้ำ (fsAdvance: เลนไหลรวมเข้าที่กระแสอ่อน + ตกใหม่) • คืนมวลเลน (กก.) + สีเฉลี่ย
  window.__p3SludgeSuck = (x, z, vol, R, sec) => {
    const F = FS; if (!F || !F.mudInit || !(vol > 0)) return null; R = R > 0 ? R : 0.5; const cs = F.cs, i = Math.round((x - F.x0) / cs), j = Math.round((z - F.z0) / cs);
    if (i < 0 || j < 0 || i >= F.nx || j >= F.nz) return null; const n = j * F.nx + i; if (!F.mask[n]) return { kg: 0, r: 74, g: 58, b: 42 };
    const cellM = F.mud[n] * 0.5 * cs * cs, pc = Math.min(1, Math.PI * Math.pow(1.5 * R, 2) / (cs * cs)), rate = cellM * pc / 1200, cap = vol * 60;   // 1 หน่วยเลน = 0.5 กก./ม.² (ค่าประมาณ) • cap = เลนเข้มข้นสุด ~60 กก./ม.³ ของน้ำที่ปั๊มดูด
    const r0 = Math.min(cap, rate * (sec > 0 ? sec : vol / 0.00694), cellM * 0.95); if (!(r0 > 1e-6) || !(cellM > 0)) return { kg: 0, r: 74, g: 58, b: 42 };
    const f = r0 / cellM, f2 = Math.min(0.95, f * 3), pb = F.pB[n] * f2, pk = F.pK[n] * f2, pg = F.pG[n] * f2, pw = F.pW[n] * f2;
    F.mud[n] *= (1 - f); F.pB[n] -= pb; F.pK[n] -= pk; F.pG[n] -= pg; F.pW[n] -= pw;
    let tot = 0, wr = 0, wg = 0, wb = 0, ws = 0; const add = (kg, r, g, b) => { if (kg <= 0) return; tot += kg; wr += kg * r; wg += kg * g; wb += kg * b; ws += kg; };
    add(r0, 74, 58, 42); add(pb * 0.02, 139, 90, 43); add(pk * 0.02, 16, 16, 20); add(pg * 0.02, 150, 156, 162); add(pw * 0.02, 236, 239, 241);
    return { kg: tot, r: ws > 0 ? wr / ws : 74, g: ws > 0 ? wg / ws : 58, b: ws > 0 ? wb / ws : 42 };
  };
  function fsOverlay(wg, yw, kind) {   // แผ่นสีบนผิวน้ำ: 'sludge' = แผนที่เลน, 'reach' = ระยะที่กระแสน้ำไปถึง (ฟ้า) + จุดที่ชนคัน (ส้ม)
    const F = FS, c = document.createElement('canvas'); c.width = F.nx; c.height = F.nz; const tx = new THREE.CanvasTexture(c); tx.magFilter = THREE.LinearFilter; tx.minFilter = THREE.LinearFilter;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(F.nx * F.cs, F.nz * F.cs).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false }));
    m.userData.keep = true; m.position.set(F.x0 + (F.nx - 1) * F.cs / 2, yw + (kind === 'sludge' ? 0.08 : (kind === 'feed' || kind === 'floor') ? 0.09 : kind === 'dose' ? 0.12 : 0.1), F.z0 + (F.nz - 1) * F.cs / 2); m.renderOrder = kind === 'sludge' ? 6 : 7; wg.add(m);
    const g = c.getContext('2d'), im = g.createImageData(F.nx, F.nz);
    return { c, tx, g, im, update() {
      const d = im.data;
      for (let j = 0; j < F.nz; j++) for (let i = 0; i < F.nx; i++) {
        const n = j * F.nx + i, o = n * 4; let r = 0, gg = 0, bb = 0, al = 0;
        if (F.mask[n]) {
          if (kind === 'sludge') { const vv = F.mudInit ? F.mud[n] / 15 : F.w[n]; r = 92; gg = 58; bb = 26; al = Math.max(0, Math.min(0.72, (vv - 0.5) * 0.55)); }
          else if (kind === 'floor') {
            const bt = (F.pB[n] + F.feed[n]) / (F.cs * F.cs), k = F.pK[n] / (F.cs * F.cs), gg2 = F.pG[n] / (F.cs * F.cs), wh = (F.pW[n] + F.pLm[n]) / (F.cs * F.cs), tot = bt + k + gg2 + wh;
            if (tot > 0.005) { r = (139 * bt + 16 * k + 150 * gg2 + 236 * wh) / tot; gg = (90 * bt + 16 * k + 156 * gg2 + 239 * wh) / tot; bb = (43 * bt + 20 * k + 162 * gg2 + 241 * wh) / tot; al = Math.min(0.92, 1 - Math.exp(-tot / 12)); }
          }
          else if (kind === 'dose') {
            const Vc = F.cs * F.cs * Math.max(0.1, F.depth) * 1000, dA = F.pAlk[n] / Vc * 50000, dM = F.pMic[n] / (Vc * 1000);
            if (dA > 0.5 || dM > 5) { if (dA / 60 >= dM / 1500) { r = 58; gg = 184; bb = 255; al = Math.min(0.8, dA / 120); } else { r = 255; gg = 140; bb = 40; al = Math.min(0.8, dM / 3000); } }
          }
          else if (kind === 'feed') { const gm2 = F.feed[n] / (F.cs * F.cs), fresh = (F.simT - F.fT[n]) < F.fTTL[n]; r = 255; gg = 190; bb = 60; al = gm2 <= 0 || !fresh || (window.__pond3dCfg || {}).floatFeed ? 0 : Math.min(0.8, 0.12 + gm2 * 0.012); }   // อาหารที่เหลือไปอยู่ในภาพรวมพื้นบ่อ/เลนแล้ว จึงซ่อนจุดอาหารเมื่อพ้นเวลา
          else {
            const sp = Math.hypot(F.u[n], F.v[n]), edge = i > 0 && j > 0 && i < F.nx - 1 && j < F.nz - 1 && (!F.mask[n - 1] || !F.mask[n + 1] || !F.mask[n - F.nx] || !F.mask[n + F.nx]);
            if (edge && sp > 0.06) { r = 255; gg = 122; bb = 61; al = Math.min(0.85, sp * 5); } else { r = 90; gg = 200; bb = 255; al = Math.max(0, Math.min(0.5, (sp - 0.025) * 3.2)); }
          }
        }
        d[o] = r; d[o + 1] = gg; d[o + 2] = bb; d[o + 3] = Math.round(al * 255);
      }
      g.putImageData(im, 0, 0); tx.needsUpdate = true;
    } };
  }
  function fsTracers(wg, yw, count, bottom) {
    const F = FS, pos = new Float32Array(count * 2), age = new Float32Array(count), seg = new Float32Array(count * 6), col = new Float32Array(count * 6), pp = new Float32Array(count * 3);
    const spawn = (i) => { for (let t = 0; t < 40; t++) { const gi = 1 + Math.random() * (F.nx - 3), gj = 1 + Math.random() * (F.nz - 3), n = Math.round(gj) * F.nx + Math.round(gi); if (F.mask[n]) { pos[i * 2] = F.x0 + gi * F.cs; pos[i * 2 + 1] = F.z0 + gj * F.cs; age[i] = Math.random() * 6; return; } } pos[i * 2] = 0; pos[i * 2 + 1] = 0; age[i] = 0; };
    for (let i = 0; i < count; i++) spawn(i);
    const g1 = new THREE.BufferGeometry(); g1.setAttribute('position', new THREE.BufferAttribute(seg, 3)); g1.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const lines = new THREE.LineSegments(g1, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, blending: THREE.AdditiveBlending })); lines.frustumCulled = false; lines.renderOrder = 19; wg.add(lines);
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(pp, 3));
    const pts = new THREE.Points(g2, new THREE.PointsMaterial({ color: bottom ? 0xffa04a : 0x7fe3ff, size: 0.4, map: dropTex(), transparent: true, opacity: 0.55, depthTest: false, depthWrite: false, alphaTest: 0.05 })); pts.frustumCulled = false; pts.renderOrder = 19; wg.add(pts);
    const y = yw + (bottom ? 0.18 : 0.3), base = bottom ? [1, 0.63, 0.29] : [0.5, 0.89, 1];
    return { update(dtR) {
      const kd = fsKd();
      for (let i = 0; i < count; i++) {
        const gi = (pos[i * 2] - F.x0) / F.cs, gj = (pos[i * 2 + 1] - F.z0) / F.cs; let vx = fsBil(F.u, gi, gj), vz = fsBil(F.v, gi, gj);
        if (bottom) { vx = -kd * vx + fsBil(F.bfx, gi, gj); vz = -kd * vz + fsBil(F.bfz, gi, gj); }
        const sp = Math.hypot(vx, vz); age[i] += dtR;
        pos[i * 2] += vx * FLOW.GAIN * dtR; pos[i * 2 + 1] += vz * FLOW.GAIN * dtR;
        const ni = Math.round((pos[i * 2] - F.x0) / F.cs), nj = Math.round((pos[i * 2 + 1] - F.z0) / F.cs);
        if (ni < 1 || nj < 1 || ni >= F.nx - 1 || nj >= F.nz - 1 || !F.mask[nj * F.nx + ni] || age[i] > 14) spawn(i);
        const tl = FLOW.GAIN * 0.6, k = sp < 0.008 ? 0 : Math.min(1, 0.3 + sp / 0.1), o = i * 6;
        seg[o] = pos[i * 2]; seg[o + 1] = y; seg[o + 2] = pos[i * 2 + 1]; seg[o + 3] = pos[i * 2] - vx * tl; seg[o + 4] = y; seg[o + 5] = pos[i * 2 + 1] - vz * tl;
        col[o] = base[0] * k; col[o + 1] = base[1] * k; col[o + 2] = base[2] * k; col[o + 3] = 0; col[o + 4] = 0; col[o + 5] = 0;
        pp[i * 3] = pos[i * 2]; pp[i * 3 + 1] = y; pp[i * 3 + 2] = pos[i * 2 + 1];
      }
      g1.attributes.position.needsUpdate = true; g1.attributes.color.needsUpdate = true; g2.attributes.position.needsUpdate = true;
    } };
  }
  // ตะกอนบนพื้นบ่อจริง (เจ้าของสั่ง 2026-12-20: น้ำลดแล้วต้องเห็นแนวตะกอน): แผ่นโค้งตามความชันพื้น สีเดียวกับ "ภาพรวมพื้นบ่อ" แสดงเฉพาะช่องที่พ้นน้ำแล้ว
  function fsBed(wg, yw) {
    const ov = fsOverlay(wg, yw, 'floor'), F = FS, m = wg.children[wg.children.length - 1], w = F.nx * F.cs, h = F.nz * F.cs;
    const geo = new THREE.PlaneGeometry(w, h, F.nx * 2, F.nz * 2).rotateX(-Math.PI / 2), pos = geo.attributes.position, cx = F.x0 + (F.nx - 1) * F.cs / 2, cz = F.z0 + (F.nz - 1) * F.cs / 2;
    for (let k = 0; k < pos.count; k++) pos.setY(k, terrainY(cx + pos.getX(k), cz + pos.getZ(k)) + 0.06);
    pos.needsUpdate = true; m.geometry.dispose(); m.geometry = geo; m.position.y = 0; m.renderOrder = 5;
    const paint = ov.update;
    ov.update = () => { paint(); const d = ov.im.data; for (let j = 0; j < F.nz; j++) for (let i = 0; i < F.nx; i++) if (terrainY(F.x0 + i * F.cs, F.z0 + j * F.cs) < yw - 0.02) d[(j * F.nx + i) * 4 + 3] = 0; ov.g.putImageData(ov.im, 0, 0); ov.tx.needsUpdate = true; };
    ov.update(); return ov;
  }
  function fsAttach(wg, cfg, yw) {   // เรียกทุกครั้งที่สร้างฉากน้ำใหม่
    const nw = waterN(yw), F = fsEnsure(); F.nw = nw; F.yw = yw; F.depth = cfg.water; fsMask(window.__p3Harvest || window.__p3Bed ? Math.max(nw, 1.0) : nw); fsForces(cfg, nw); F.sig = fsSig(cfg); F.view = null; const n0_ = () => wg.children.length;   // โหมดจับ: คง mask ทั้งบ่อ ไม่งั้นเลนในจุดที่น้ำแห้งถูกล้างเป็น 0
    S.flowW = { at: (x, z) => F.atW(x, z) }; fsWeights();
    F.bed = (window.__p3Harvest || window.__p3Bed) && cfg.flowMode !== 'floor' ? fsBed(wg, yw) : null;
    if (!cfg.flowOn) return;
    const v = { tr: [], ov: [] }, from = n0_();
    if (cfg.flowMode !== 'feed' && cfg.flowMode !== 'floor' && cfg.flowMode !== 'dose') v.ov.push(fsOverlay(wg, yw, 'sludge'));
    if (cfg.flowMode === 'floor') { v.ov.push(fsOverlay(wg, yw, 'floor')); }
    else if (cfg.flowMode === 'dose') { v.ov.push(fsOverlay(wg, yw, 'dose')); v.tr.push(fsTracers(wg, yw, 90, false)); }
    else if (cfg.flowMode === 'feed') {
      v.ov.push(fsOverlay(wg, yw, 'feed')); v.tr.push(fsTracers(wg, yw, 90, false));
      (cfg.equip || []).forEach((e) => { if (e.type !== 'feeder' || !(e.on || cfg.selEq === e.id)) return; const r = feedLanding(e, true); if (!r) return;
        r.paths.forEach((p) => { const arr = new Float32Array(p.length * 3); p.forEach((q, i) => { arr[i * 3] = q[0]; arr[i * 3 + 1] = q[1]; arr[i * 3 + 2] = q[2]; }); const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(arr, 3)); const ln = new THREE.Line(g2, new THREE.LineBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.55, depthTest: false })); ln.renderOrder = 18; wg.add(ln); });
      });
    } else if (cfg.flowMode === 'surf') v.tr.push(fsTracers(wg, yw, 200, false));
    else if (cfg.flowMode === 'floor') { /* ภาพรวมพื้นบ่อ: แผ่นสีอย่างเดียว */ }
    else if (cfg.flowMode === 'bot') v.tr.push(fsTracers(wg, yw, 200, true));
    else { v.ov.push(fsOverlay(wg, yw, 'reach')); v.tr.push(fsTracers(wg, yw, 150, false)); }
    v.objs = wg.children.slice(from); F.view = v; fsWeights(); v.ov.forEach((o) => o.update());
  }

  // ===== เม็ดอาหารจมในน้ำที่ไหล: ความเร็วปลายทาง (สมการแรงต้าน) + กระแสพา → จุดตกถึงพื้นบ่อ =====
  // สมดุลแรง: (ρp−ρw)·g·V = ½·ρw·Cd·A·v²  →  v = √(4·g·d·(ρp−ρw) / (3·Cd·ρw)) ; Cd ตามเลขเรย์โนลด์ Re = v·d/ν (Clift–Gauvin), เม็ดบดเป็นก้อนไม่กลม Cd ×1.3
  // ระหว่างจมจากผิวน้ำถึงพื้น ความเร็วแนวนอนของน้ำไล่จากกระแสผิวน้ำ (บน) ไปกระแสก้นบ่อ (ล่าง) ตามสัดส่วนความลึกที่จมแล้ว
  function pelletVt(dmm, pellet, sal) {
    const d = dmm / 1000, rw = 1000 + 0.75 * (sal || 0), rp = 1120, nu = 1.0e-6, sh = pellet ? 1 : 1.3; let v = 0.05;
    for (let i = 0; i < 60; i++) { const Re = Math.max(0.05, v * d / nu), Cd = sh * (24 / Re * (1 + 0.15 * Math.pow(Re, 0.687)) + 0.42 / (1 + 42500 / Math.pow(Re, 1.16))); const vn = Math.sqrt(4 * 9.81 * d * (rp - rw) / (3 * Cd * rw)); v = 0.5 * v + 0.5 * vn; }
    return v;
  }
  function geomEnsure(cfg) { if (!(S && staticKey === keyOf(cfg))) { const k = cfg.rai + '|' + cfg.resRai + '|' + p2Key(cfg); if (_geomKey !== k) { WD = Math.sqrt(cfg.rai * 1600 / 1.5); L = WD * 1.5; layoutFarm(cfg.resRai, cfg.pond2); _geomKey = k; FS = null; } } }
  function feedLanding(e, force) {
    const cfg = getCfg(), c = window.__pond3dCfg || {}; if (cfg.water < 0.05) return null; geomEnsure(cfg); const F = fsEnsure(); F.feedW = F.feedW || {};
    const key = [e.x.toFixed(1), e.z.toFixed(1), Number(e.rad || 5), cfg.water.toFixed(2), c.feedD, c.feedPellet, c.sal, c.feedVt, c.floatFeed ? 1 : 0, (c.windU || 0).toFixed(1), (c.windV || 0).toFixed(1)].join('|'), old = F.feedW[e.id];
    if (!force && old && old.key === key && performance.now() - old.rt < 4000) return old;
    const nw = waterN(-MAXD + cfg.water), yw = -MAXD + cfg.water, vt = c.feedVt > 0 ? c.feedVt : pelletVt(c.feedD || 1.3, !!c.feedPellet, c.sal || 0), kd = 0.7 / (1 + 0.6 * cfg.water), rad = Number(e.rad || 5), N = 220, fl = !!c.floatFeed, wu = (c.windU || 0) * 0.03, wv = (c.windV || 0) * 0.03;   // vt = ความเร็วจม (แอดมินตั้งทับได้) • fl = เม็ดลอยไม่จม • wu,wv = กระแสผิวน้ำจากลม ≈ 3% ของความเร็วลม (ลดลงเมื่อจมลึก)
    const cnt = new Map(), paths = [], pts = []; let tot = 0, drift = 0, tsum = 0;
    for (let i = 0; i < N; i++) {
      const r = rad * Math.sqrt((i + 0.5) / N), a = i * 2.39996; let x = e.x + r * Math.cos(a), z = e.z + r * Math.sin(a); if (nrm(x, z) >= 0.97 * nw) continue;
      const x0 = x, z0 = z; let fallen = 0, t = 0, h = Math.max(0.05, yw - floorY(x, z)); const pth = (paths.length < 12 && i % 9 === 0) ? [[x, yw, z]] : null;
      for (let it = 0; it < 4000 && fallen < h && !fl; it++) {
        const dt = 0.05, gi = (x - F.x0) / F.cs, gj = (z - F.z0) / F.cs, us = fsBil(F.u, gi, gj), vs = fsBil(F.v, gi, gj), ub = -kd * us + fsBil(F.bfx, gi, gj), vb = -kd * vs + fsBil(F.bfz, gi, gj), s = Math.min(1, fallen / h);
        x += (us * (1 - s) + ub * s + wu * (1 - s) * (1 - s)) * dt; z += (vs * (1 - s) + vb * s + wv * (1 - s) * (1 - s)) * dt; fallen += vt * dt; t += dt; h = Math.max(0.05, yw - floorY(x, z));
        if (pth && it % 10 === 0) pth.push([x, yw - fallen, z]);
      }
      if (pth) { pth.push([x, yw - fallen, z]); paths.push(pth); }
      const ci = Math.round((x - F.x0) / F.cs), cj = Math.round((z - F.z0) / F.cs); if (ci < 1 || cj < 1 || ci >= F.nx - 1 || cj >= F.nz - 1) continue;
      pts.push([x, z]); const k2 = cj * F.nx + ci; cnt.set(k2, (cnt.get(k2) || 0) + 1); tot++; drift += Math.hypot(x - x0, z - z0); tsum += t;
    }
    const idx = Int32Array.from(cnt.keys()), w = Float32Array.from(Array.from(cnt.values()).map((v) => v / Math.max(1, tot)));
    return (F.feedW[e.id] = { key, rt: performance.now(), t: F.simT || 0, pts, nIn: tot, idx, w, vt, drift: tot ? drift / tot : 0, sinkT: tot ? tsum / tot : 0, paths });
  }
  // ===== หว่านอาหารด้วยเรือ/มือ: เส้นทางตามขอบบ่อ (ด้าน A B C D) + หว่านเป็นครึ่งวงกลมหน้าเรือ =====
  // ด้าน: A = ด้านหน้า (ใกล้กล้อง, z+) • B = ด้านขวา (x+) • C = ด้านหลัง (z−) • D = ด้านซ้าย (x−)
  const boatSideOf = (th) => { const pc = Math.atan2(B(), A()); if (Math.abs(th) <= pc) return 'B'; if (th > pc && th < Math.PI - pc) return 'A'; if (Math.abs(th) >= Math.PI - pc) return 'D'; return 'C'; };
  window.__p3BoatRoute = (sides, inset) => {   // เส้นทางเรือ/คนเดินวนตามขอบน้ำ (เข้ามาจากขอบ inset ม.) เฉพาะช่วงด้านที่เลือก — คืน [[x, z, หว่าน?], ...] เรียงทวนเข็ม
    const cfg = getCfg(); if (cfg.water < 0.05) return []; geomEnsure(cfg); const nw = waterN(-MAXD + cfg.water), M = 480, raw = [], sel = [];
    for (let i = 0; i < M; i++) { const th = i / M * 2 * Math.PI, dx = Math.cos(th), dz = Math.sin(th), rb = nw / nrm(dx, dz), r = Math.max(rb * 0.3, rb - inset), thn = th > Math.PI ? th - 2 * Math.PI : th; raw.push([dx * r, dz * r]); sel.push(sides.indexOf(boatSideOf(thn)) >= 0); }
    const nSel = sel.filter(Boolean).length; if (!nSel) return [];
    let start = 0, len = M;
    if (nSel < M) {   // เริ่มหลังช่วงว่างที่ยาวที่สุด (ไม่ต้องวิ่งอ้อมโดยไม่จำเป็น)
      let bestRun = -1, bestEnd = 0; for (let i = 0; i < M; i++) { if (sel[i] || !sel[(i - 1 + M) % M]) continue; let k = 0; while (!sel[(i + k) % M]) k++; if (k > bestRun) { bestRun = k; bestEnd = (i + k) % M; } }
      start = bestEnd; len = M - bestRun;
    }
    const out = []; let acc = 0, prev = null, pf = null;
    for (let k = 0; k < len; k++) { const i = (start + k) % M, p = raw[i], f = sel[i]; if (prev) acc += Math.hypot(p[0] - prev[0], p[1] - prev[1]); if (!prev || acc >= 1.5 || f !== pf || k === len - 1) { out.push([p[0], p[1], f]); acc = 0; } prev = p; pf = f; }
    // สิ่งกีดขวางจริง: เรือ (อยู่ในน้ำ) ต้องอ้อมอุปกรณ์ในน้ำ — คนเดินหว่าน (ริมคัน) ต้องอ้อมอุปกรณ์บนคัน; จุดทางเดินที่ชนสิ่งกีดขวางจะถูกดันออกไปรอบๆ
    const hand = inset < 0, obs = [];
    (cfg.equip || []).forEach((e) => { const inW = nrm(e.x, e.z) < 0.97 * nw; if (hand ? inW : !inW) return; const v = eqv(e), base = e.type === 'aerator' ? 2.2 : e.type === 'feeder' ? 2.2 : e.type === 'sludgepump' ? 2.6 : e.type === 'tray' ? 0.7 : v ? v[1] * 0.5 + 0.2 : 1.2; obs.push([e.x, e.z, base + (hand ? 0.8 : 1.7)]); if (e.type === 'aerator' && e.model && e.model !== 'paddle') { const Ln = e.model === 'arm' ? 6 * aerSegs(e) + 1 : e.model === 'spiron' ? 4.2 : 0, rr = Number(e.rot || 0); for (let sd = 3; sd <= Ln; sd += 3) obs.push([e.x + Math.sin(rr) * sd, e.z + Math.cos(rr) * sd, 2.2 + (hand ? 0.8 : 1.7)]); } });
    const inWater = (x, z) => nrm(x, z) < 0.95 * nw;
    obs.forEach((o) => {   // ช่วงทางเดินที่ทะลุสิ่งกีดขวาง → แทนด้วยส่วนโค้งอ้อมรอบสิ่งกีดขวาง (เรืออ้อมด้านในบ่อ / คนเดินอ้อมด้านนอกคัน; ถ้าด้านนั้นไม่มีที่ ใช้อีกด้าน)
      for (let guard = 0; guard < 40; guard++) {
        let i0 = -1, i1 = -1; for (let k = 0; k < out.length; k++) { const inside = Math.hypot(out[k][0] - o[0], out[k][1] - o[1]) < o[2] - 0.05; if (inside && i0 < 0) i0 = k; if (inside) i1 = k; else if (i0 >= 0) break; }
        if (i0 < 0) break;
        if (i0 === 0 || i1 === out.length - 1) { for (let k = i0; k <= i1; k++) { const dx = out[k][0] - o[0], dz = out[k][1] - o[1], d = Math.hypot(dx, dz) || 0.01; out[k][0] = o[0] + dx / d * o[2]; out[k][1] = o[1] + dz / d * o[2]; } break; }
        const en = out[i0 - 1], ex = out[i1 + 1], a0 = Math.atan2(en[1] - o[1], en[0] - o[0]); let a1 = Math.atan2(ex[1] - o[1], ex[0] - o[0]), dA = a1 - a0; while (dA > Math.PI) dA -= 2 * Math.PI; while (dA < -Math.PI) dA += 2 * Math.PI;
        const pref = Math.atan2(o[1], o[0]), mid = (d2) => a0 + d2 / 2, score = (d2) => Math.cos(mid(d2) - pref), alt = dA > 0 ? dA - 2 * Math.PI : dA + 2 * Math.PI;
        const okMid = (d2) => { const m = mid(d2), mx = o[0] + o[2] * Math.cos(m), mz = o[1] + o[2] * Math.sin(m); return hand ? true : nrm(mx, mz) < 0.985 * nw; };
        let use = score(dA) >= score(alt) ? dA : alt; if (!okMid(use) && okMid(use === dA ? alt : dA)) use = use === dA ? alt : dA;
        const steps = Math.max(2, Math.ceil(Math.abs(use) / 0.35)), arc = []; for (let s3 = 1; s3 < steps; s3++) { const a = a0 + use * s3 / steps; arc.push([o[0] + o[2] * Math.cos(a), o[1] + o[2] * Math.sin(a), out[i0][2]]); }
        out.splice(i0, i1 - i0 + 1, ...arc);
      }
    });
    out.forEach((q) => { q[0] = +q[0].toFixed(2); q[1] = +q[1].toFixed(2); });
    return out;
  };
  window.__p3FeedFinish = () => { const F = FS; if (!F) return; for (let n = 0; n < F.N; n++) if (F.fT[n] === Infinity) F.fT[n] = F.simT; };   // หว่านด้วยเรือ/มือเสร็จ → เริ่มนับ 5 นาทีก่อนกราฟิกจุดอาหารหายไป
  window.__p3BoatCast = (x, z, hd, rad, grams) => {   // หว่านอาหาร grams ที่ (x,z) ทิศหัวเรือ hd เป็นครึ่งวงกลมรัศมี rad: เม็ดจมตามแรงจม+กระแสน้ำ (เหมือนเครื่องหว่าน) ตกบนคันหายไป → คืนสัดส่วนที่ตกน้ำ
    const cfg = getCfg(), c = window.__pond3dCfg || {}; if (cfg.water < 0.05 || !(grams > 0)) return 0; geomEnsure(cfg); const F = fsEnsure();
    const nw = waterN(-MAXD + cfg.water), yw = -MAXD + cfg.water, vt = c.feedVt > 0 ? c.feedVt : pelletVt(c.feedD || 1.3, !!c.feedPellet, c.sal || 0), kd = 0.7 / (1 + 0.6 * cfg.water), fl = !!c.floatFeed, wu = (c.windU || 0) * 0.03, wv = (c.windV || 0) * 0.03, N = 90, cnt = new Map(), pts = [], off = Math.random(); let tot = 0;
    for (let i = 0; i < N; i++) {
      const r = rad * Math.sqrt((i + 0.5) / N), a = hd + (((i * 0.6180339 + off) % 1) - 0.5) * Math.PI; let x1 = x + r * Math.cos(a), z1 = z + r * Math.sin(a); if (nrm(x1, z1) >= 0.97 * nw) { for (let q = 0; q < 60 && nrm(x1, z1) >= 0.97 * nw; q++) { x1 *= 0.96; z1 *= 0.96; } if (nrm(x1, z1) >= 0.97 * nw) continue; }   /* เจ้าของสั่ง 2026-12-15: อาหารที่ให้ต้องลงน้ำทั้งหมด ไม่มี % ตกบนคันตายตัว — เม็ดที่ถูกเหวี่ยงเลยขอบถูกดึงเข้ามาที่ผิวน้ำริมขอบ */
      let fallen = 0, h = Math.max(0.05, yw - floorY(x1, z1));
      for (let it = 0; it < 4000 && fallen < h && !fl; it++) {
        const dt = 0.05, gi = (x1 - F.x0) / F.cs, gj = (z1 - F.z0) / F.cs, us = fsBil(F.u, gi, gj), vs = fsBil(F.v, gi, gj), ub = -kd * us + fsBil(F.bfx, gi, gj), vb = -kd * vs + fsBil(F.bfz, gi, gj), s2 = Math.min(1, fallen / h);
        x1 += (us * (1 - s2) + ub * s2 + wu * (1 - s2) * (1 - s2)) * dt; z1 += (vs * (1 - s2) + vb * s2 + wv * (1 - s2) * (1 - s2)) * dt; fallen += vt * dt; h = Math.max(0.05, yw - floorY(x1, z1));
      }
      let ci = Math.max(1, Math.min(F.nx - 2, Math.round((x1 - F.x0) / F.cs))), cj = Math.max(1, Math.min(F.nz - 2, Math.round((z1 - F.z0) / F.cs)));
      if (!F.mask[cj * F.nx + ci]) { let ok = false; for (let rr = 1; rr <= 4 && !ok; rr++) for (let di = -rr; di <= rr && !ok; di++) for (let dj = -rr; dj <= rr && !ok; dj++) { const a2 = ci + di, b2 = cj + dj; if (a2 >= 1 && b2 >= 1 && a2 < F.nx - 1 && b2 < F.nz - 1 && F.mask[b2 * F.nx + a2]) { ci = a2; cj = b2; ok = true; } } if (!ok) continue; }
      pts.push([x1, z1]); const k2 = cj * F.nx + ci; cnt.set(k2, (cnt.get(k2) || 0) + 1); tot++;
    }
    if (!tot) return 0; const fr = tot / N; cnt.forEach((v, k2) => { F.feed[k2] += grams * v / N; F.fT[k2] = Infinity; F.fTTL[k2] = 300; });   // เรือ/มือ: แสดงตลอดที่หว่าน และอีก 5 นาทีหลังหว่านเสร็จ (__p3FeedFinish) F.feedTotal += grams * fr;
    const ppg = c.feedPPG || 0;   // ยอ (ถาดเช็คอาหาร) รับเม็ดที่ตกใกล้ๆ เหมือนกับเครื่องหว่าน
    if (ppg > 0) { const per = grams * fr * ppg / tot, sg = 0.7, inv = 1 / (2 * Math.PI * sg * sg), area = Math.PI * 0.45 * 0.45;
      (cfg.equip || []).forEach((t) => { if (t.type !== 'tray') return; let sm = 0; for (let i = 0; i < pts.length; i++) { const dx = pts[i][0] - t.x, dz = pts[i][1] - t.z, d2 = dx * dx + dz * dz; if (d2 < 9) sm += Math.exp(-d2 / (2 * sg * sg)); } t.pel = (t.pel || 0) + per * sm * inv * area; }); }
    return fr;
  };
  window.__p3PelletVt = (dmm, pellet, sal) => pelletVt(dmm, pellet, sal);
  window.__p3FeedInfo = (e) => { const r = feedLanding(e); return r ? { vt: r.vt, sinkT: r.sinkT, drift: r.drift } : null; };
  window.__p3FeedDrop = (id, grams) => {   // อาหารที่ลงน้ำ (กรัม) ตกถึงพื้นตามจุดที่คำนวณจากแรงจม+กระแสน้ำ
    const cfg = getCfg(); const e = (cfg.equip || []).find((q) => q.id === id); if (!e || !(grams > 0)) return; const r = feedLanding(e); if (!r) return; const F = FS;
    for (let k = 0; k < r.idx.length; k++) { F.feed[r.idx[k]] += grams * r.w[k]; if (F.fT[r.idx[k]] !== Infinity) { F.fT[r.idx[k]] = F.simT; F.fTTL[r.idx[k]] = 5; } } F.feedTotal += grams;   // เครื่องหว่านอัตโนมัติ: จุดอาหารตกพื้นแสดงแค่ 5 วินาที (เวลาเกม) หลังหว่านแต่ละรอบ
    const ppg = (window.__pond3dCfg || {}).feedPPG || 0;   // ยอ (ถาดเช็คอาหาร) ปากกว้าง 0.9 ม.: คาดการณ์จำนวนเม็ดที่ตกเข้าปากยอจากการกระจายของจุดตกพื้น (ความหนาแน่นแบบเกาส์เซียน σ = 0.7 ม. แทนการกระเด็น/คลาดเคลื่อน)
    if (ppg > 0 && r.nIn > 0) { const per = grams * ppg / r.nIn, sg = 0.7, inv = 1 / (2 * Math.PI * sg * sg), area = Math.PI * 0.45 * 0.45;
      (cfg.equip || []).forEach((t) => { if (t.type !== 'tray') return; let sm = 0; for (let i = 0; i < r.pts.length; i++) { const dx = r.pts[i][0] - t.x, dz = r.pts[i][1] - t.z, d2 = dx * dx + dz * dz; if (d2 < 9) sm += Math.exp(-d2 / (2 * sg * sg)); } t.pel = (t.pel || 0) + per * sm * inv * area; }); }
  };

  // ===== เม็ดอาหารที่นอนอยู่ก้นบ่อ ถูกกระแสน้ำก้นบ่อพาเคลื่อนที่ (การเคลื่อนที่ของตะกอนบนพื้น) =====
  // ความเร็วกระแสก้นบ่อวิกฤตที่เม็ดอาหารเริ่มขยับ: ใช้ค่าจากการทดลองรางน้ำ (flume) ของอาหารปลาเชิงพาณิชย์ u_c ≈ 8.6–9.5 ซม./วินาที (วิทยานิพนธ์ Univ. of Strathclyde)
  // และแรงเฉือนวิกฤต τ_c ≈ 0.03–0.28 Pa ตามชนิดพื้น (Law et al. 2016) — ค่าทฤษฎี Shields ของเม็ดทรายสูงเกินจริงสำหรับเม็ดอาหารเบา (~0.30 ม./วินาที)
  // ปรับตามขนาดเม็ดด้วย u_c ∝ √d (รูปเดียวกับ Shields) อ้างอิงเม็ด 2.4 มม. = 9.05 ซม./วินาที ; เม็ดเล็กขยับง่ายกว่า — กระแสต่ำกว่า u_c เม็ดนอนนิ่ง
  // เมื่อเกิน u_c เม็ดกลิ้ง/กระโดดไปตามกระแส (saltation) ด้วยความเร็ว v_p = 0.5·(u_b − u_c) ทิศเดียวกับกระแสก้นบ่อ (upwind รักษามวลรวม) ชนคันแล้วกองที่ขอบ
  function pelletUc() { if (window.__p3UcOverride) return window.__p3UcOverride; const c = window.__pond3dCfg || {}, d = (c.feedD || 1.3); return 0.0905 * Math.sqrt(d / 2.4); }
  function fsMoveFeed(dt) {
    const F = FS; if (!(F.feedTotal > 0)) return; const wc = window.__pond3dCfg || {}, wsx = (wc.windU || 0) * 0.03, wsz = (wc.windV || 0) * 0.03, uc = pelletUc(), kd = fsKd(),   // ลมขับกระแสผิวน้ำ (≈3% ของลม) ก้นบ่อไหลย้อนทวนลม → เม็ดจมที่พื้นกลิ้งไปทวนลมเมื่อลมแรง
     { nx, nz, cs, mask } = F, nxt = F.tmpF || (F.tmpF = new Float32Array(F.N));
    const ns = Math.min(10, Math.max(1, Math.ceil(dt / 6))), h = dt / ns;
    for (let s = 0; s < ns; s++) {
      nxt.set(F.feed);
      for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
        const n = j * nx + i, m = F.feed[n]; if (!(m > 0) || !mask[n]) continue;   // !(m>0) กัน NaN (NaN <= 0 เป็นเท็จ เดิมหลุดเข้าไปคำนวณต่อ)
        const bx = -kd * (F.u[n] + wsx) + F.bfx[n], bz = -kd * (F.v[n] + wsz) + F.bfz[n], sp = Math.hypot(bx, bz); if (!(sp > uc)) continue;   // กระแสก้นบ่อเป็น NaN → ไม่ขยับเม็ด (เดิมพ่น NaN ใส่ช่องข้างเคียง)
        const vp = 0.5 * (sp - uc), fx = vp * (bx / sp) * h / cs, fz = vp * (bz / sp) * h / cs, ax = Math.min(0.45, Math.abs(fx)), az = Math.min(0.45, Math.abs(fz)), tx = n + (fx > 0 ? 1 : -1), tz = n + (fz > 0 ? nx : -nx);
        const mx = mask[tx] ? m * ax : 0, mz = mask[tz] ? m * az : 0; nxt[n] -= mx + mz; nxt[tx] += mx; nxt[tz] += mz;
      }
      F.feed.set(nxt);
    }
  }
  // เม็ดอาหารลอย: ลอยที่ผิวน้ำ ถูกลมพัดพาด้วยความเร็ว ≈ 3% ของความเร็วลม (windage ของวัตถุลอยน้ำ) ไปทางที่ลมพัดไป ชนคันแล้วกองที่ขอบบ่อด้านใต้ลม (เน่าเร็วกว่ากลางบ่อ)
  // คลื่นจากลม (บ่อเล็ก fetch สั้น): ความสูงคลื่นนัยสำคัญ Hs ≈ 0.012·U (ม., U = ม./วิ) เช่นลม 5 → 6 ซม. 8 → 10 ซม.
  const waveHs = (U) => 0.012 * U;
  window.__p3WaveHs = waveHs;
  // เม็ดลอยถูกลมพัดด้วยความเร็ว ≈ 3% ของลม × (1 + คลื่น: Stokes drift เพิ่มได้ถึง 2 เท่าเมื่อ Hs ≥ 15 ซม.) ชนคันแล้วกองที่ขอบด้านใต้ลม
  // คลื่นทำให้เม็ดลอยเปียก/ถูกกลืนจมก่อนเวลา: อัตรา 0.02·(U − 2)² ต่อชั่วโมง (ลม 3 → 2%/ชม., 5 → 18%/ชม., 8 → 72%/ชม.) เม็ดที่จมกลายเป็นของเสียที่พื้น (pB) กุ้งกินไม่ทัน
  function fsFloatDrift(dt) {
    const F = FS, c = window.__pond3dCfg || {}, U = Math.hypot(c.windU || 0, c.windV || 0), boost = 1 + Math.min(1, waveHs(U) / 0.15), wu = (c.windU || 0) * 0.03 * boost, wv = (c.windV || 0) * 0.03 * boost;
    const kSub = 0.02 * Math.pow(Math.max(0, U - 2), 2); if (kSub > 0) { const fr = 1 - Math.exp(-kSub * dt / 3600); for (let n = 0; n < F.N; n++) { const m = F.feed[n]; if (m > 0) { const d = m * fr; F.feed[n] -= d; F.pB[n] += d; } } }
    if (Math.hypot(wu, wv) < 0.002) return;
    const { nx, nz, cs, mask } = F, nxt = F.tmpF || (F.tmpF = new Float32Array(F.N)), ns = Math.min(10, Math.max(1, Math.ceil(dt / 6))), h = dt / ns, fx = wu * h / cs, fz = wv * h / cs, ax = Math.min(0.45, Math.abs(fx)), az = Math.min(0.45, Math.abs(fz)), dx = fx > 0 ? 1 : -1, dz = fz > 0 ? nx : -nx;
    for (let s = 0; s < ns; s++) {
      nxt.set(F.feed);
      for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const n = j * nx + i, m = F.feed[n]; if (!(m > 1e-4) || !mask[n]) continue; const tx = n + dx, tz = n + dz, mx = mask[tx] ? m * ax : 0, mz = mask[tz] ? m * az : 0; nxt[n] -= mx + mz; nxt[tx] += mx; nxt[tz] += mz; }
      F.feed.set(nxt);
    }
  }
  // เม็ดลอยหลุดไปกับน้ำที่สูบ/ระบายออกจากบ่อเลี้ยง: ผิวน้ำถูกดูดออกมากกว่าสัดส่วนปริมาตร (×2) คืนจำนวนกรัมที่หลุด
  window.__p3FeedOutflow = (fr) => { const F = FS, c = window.__pond3dCfg || {}; if (!F || !c.floatFeed || !(fr > 0)) return 0; const k = Math.min(0.9, 2 * fr); let lost = 0; for (let n = 0; n < F.N; n++) { const m = F.feed[n]; if (m > 0) { F.feed[n] = m * (1 - k); lost += m * k; } } return lost; };
  // ท่อระบายกลางบ่อ (จุดลึกสุดที่ x=0,z=0) ตอนระบายน้ำออก: ดูดน้ำก้นบ่อ → เม็ดอาหารจมและตะกอนอินทรีย์ที่นอนอยู่รอบท่อถูกดึงออก
  // สัดส่วนที่หลุด ≈ 3 × (ปริมาตรที่ระบาย ÷ ปริมาตรบ่อ) × เกาส์เซียนรัศมี 4 ม. (ใกล้ท่อมาก ไกลออกไปน้อย) จำกัด 95% ต่อรอบ — คืนกรัมอาหารที่หลุด
  window.__p3DrainSuck = (frVol) => {
    const F = FS; if (!F || !(frVol > 0)) return 0; const R = 4, cs = F.cs, rc = Math.ceil(2 * R / cs), i0 = Math.round((0 - F.x0) / cs), j0 = Math.round((0 - F.z0) / cs); let lost = 0;
    for (let j = j0 - rc; j <= j0 + rc; j++) for (let i = i0 - rc; i <= i0 + rc; i++) {
      if (i < 0 || j < 0 || i >= F.nx || j >= F.nz) continue; const n = j * F.nx + i; if (!F.mask[n]) continue; const d2 = (Math.pow(F.x0 + i * cs, 2) + Math.pow(F.z0 + j * cs, 2)) / (R * R); if (d2 > 4) continue;
      const k = Math.min(0.95, 3 * frVol * Math.exp(-d2)); if (!(k > 0)) continue; lost += F.feed[n] * k; F.feed[n] *= (1 - k); F.feedOld[n] *= (1 - k); F.pB[n] *= (1 - k); F.pK[n] *= (1 - k); F.pG[n] *= (1 - k);
    }
    return lost;
  };
  window.__p3FeedStat = () => { if (!FS) return null; const F = FS; let sum = 0, cx = 0, cz = 0, mx = 0, vmax = 0; for (let n = 0; n < F.N; n++) { const m = F.feed[n]; if (m > 0) { const x = F.x0 + (n % F.nx) * F.cs, z = F.z0 + Math.floor(n / F.nx) * F.cs; sum += m; cx += m * x; cz += m * z; if (m > mx) mx = m; } const b = Math.hypot(-fsKd() * F.u[n] + F.bfx[n], -fsKd() * F.v[n] + F.bfz[n]); if (b > vmax) vmax = b; } return { totalG: sum, cx: sum ? cx / sum : 0, cz: sum ? cz / sum : 0, maxCellG: mx, uc: pelletUc(), maxBottom: vmax }; };

  // ===== สารอินทรีย์ที่พื้นบ่อ 3 กลุ่ม: 🟤 น้ำตาล (สดใหม่: ซากแพลงก์ตอน เศษอาหาร อาหารที่ตกพื้น) → ⚫ ดำ (กำลังย่อย/กลายเป็นเลนและของเสีย) → ⚪ เทา (ย่อยสลายสมบูรณ์ ไม่เป็นพิษ) =====
  // น้ำตาล→ดำ: อัตรา 1/(2 วัน) × ตัวคูณขาดออกซิเจน (กระแสก้นบ่อนิ่ง → ออกซิเจนต่ำ → เปลี่ยนเร็วขึ้น 0.4–2.0 เท่า) ; ดำ→เทา: 1/(7 วัน) ; เม็ดอาหารที่นอนอยู่ → น้ำตาล: 1/(6 ชม.)
  // ซากแพลงก์ตอนตกพื้นเป็นฟลักซ์พื้นฐาน 0.5 ก./ตร.ม./วัน (ยังไม่มีแบบจำลองแพลงก์ตอน — ค่าประมาณ)
  // การเคลื่อนที่: อนุภาคละเอียดถูกกระแสก้นบ่อพา (เมื่อเร็ว > 3 ซม./วินาที ตามข้อมูลวัดจริงที่ตะกอนตกเมื่อกระแส < 3 ซม./วินาที) และไหลลงตามความลาดของพื้น (~1 ซม./วินาที) → ไปกองในหลุมกลางบ่อ/จุดกระแสนิ่ง
  const ORG_UC = 0.03;
  function fsBottomStep(dt) {
    const F = FS, { nx, nz, N, cs, mask } = F, kd = fsKd(), area = cs * cs, flux = 0.5 * area / 86400, ns = Math.min(2, Math.max(1, Math.ceil(dt / 6))), h = dt / ns, tmp = F.tmpP || (F.tmpP = new Float32Array(N));
    const wcc = window.__pond3dCfg || {}, wsx = (wcc.windU || 0) * 0.03, wsz = (wcc.windV || 0) * 0.03;
    let _vx = 0, _vz = 0, _sp = 0; const velAt = (n) => { const bx = -kd * (F.u[n] + wsx) + F.bfx[n], bz = -kd * (F.v[n] + wsz) + F.bfz[n], sp = Math.hypot(bx, bz); let vx = F.gdx[n], vz = F.gdz[n]; if (sp > ORG_UC) { const q = 0.8 * (sp - ORG_UC) / sp; vx += bx * q; vz += bz * q; } _vx = vx; _vz = vz; _sp = sp; };   /* ไม่สร้างอาร์เรย์ใหม่ต่อเซลล์ (เดิมสร้างทุกเซลล์ทุกสเต็ป กิน GC) ; จำกัดสเต็ปย่อย ≤3 (เดิม ≤12) */
    const move = (arr, vxs, vzs) => {
      tmp.set(arr);
      for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
        const n = j * nx + i, m = arr[n]; if (m <= 1e-5 || !mask[n]) continue; const fx = vxs[n] * h / cs, fz = vzs[n] * h / cs, ax = Math.min(0.45, Math.abs(fx)), az = Math.min(0.45, Math.abs(fz)), tx = n + (fx > 0 ? 1 : -1), tz = n + (fz > 0 ? nx : -nx);
        const mx = mask[tx] ? m * ax : 0, mz = mask[tz] ? m * az : 0; tmp[n] -= mx + mz; tmp[tx] += mx; tmp[tz] += mz;
      }
      arr.set(tmp);
    };
    const floatM = !!(window.__pond3dCfg || {}).floatFeed, oldOn = !!(window.__pond3dCfg || {}).oldFeed; if (!F.edgeC) { F.edgeC = new Uint8Array(N); for (let n = 0; n < N; n++) if (mask[n]) { const cx = n % nx; F.edgeC[n] = (cx === 0 || cx === nx - 1 || n < nx || n >= N - nx || !mask[n - 1] || !mask[n + 1] || !mask[n - nx] || !mask[n + nx]) ? 1 : 0; } }   // เม็ดลอยเปียกน้ำเปื่อยยุ่ย/เน่า: τ 3 ชม. (กองที่ขอบ 1.5 ชม.) เทียบเม็ดจมที่พื้น 6 ชม.
    const bacB = (window.__pond3dCfg || {}).bacBase || 0, VcmL = F.cs * F.cs * Math.max(0.1, F.depth) * 1e6;   // จุลินทรีย์ย่อยสลายในบ่อ เร่งการเปลี่ยนสี น้ำตาล→ดำ→เทา
    const vxs = F.tvx || (F.tvx = new Float32Array(N)), vzs = F.tvz || (F.tvz = new Float32Array(N)), spd = F.tsp || (F.tsp = new Float32Array(N));
    for (let s = 0; s < ns; s++) {
      for (let n = 0; n < N; n++) {
        if (!mask[n]) { vxs[n] = 0; vzs[n] = 0; continue; }
        velAt(n); const sp = _sp; vxs[n] = _vx; vzs[n] = _vz; spd[n] = sp;
        const fBn = Math.min(6, 1 + (bacB + F.pMic[n] / VcmL) / 1000), an = (0.4 + 1.6 * Math.exp(-Math.pow(sp / 0.03, 2))) * fBn;
        const tauF = ((floatM ? (F.edgeC[n] ? 1.5 : 3) : 6) * 3600), df = F.feed[n] * (1 - Math.exp(-h / tauF)); F.feed[n] -= df;
        if (oldOn) { F.feedOld[n] += df; const dO = F.feedOld[n] * (1 - Math.exp(-h / tauF)); F.feedOld[n] -= dO; F.pB[n] += dO + flux * h; } else F.pB[n] += df + flux * h;   /* อาหารที่เน่า → "อาหารเปลี่ยนสภาพ" (feedOld) ก่อน ค่อยกลายเป็นของเสีย pB — กุ้ง (เครื่องยนต์ใหม่) ยังเก็บกินได้ */
        const bk = F.pB[n] * (1 - Math.exp(-h * an / (2 * 86400))); F.pB[n] -= bk; F.pK[n] += bk;
        const kg = F.pK[n] * (1 - Math.exp(-h * fBn / (7 * 86400))); F.pK[n] -= kg; F.pG[n] += kg;
        F.decomp = (F.decomp || 0) + bk * 0.4 + kg * 0.6;   // กรัมอินทรีย์วัตถุที่ถูกย่อยสลาย (ใช้ออกซิเจน ปล่อยแอมโมเนีย) ให้แกนชีวภาพนำไปใช้
      }
      move(F.pB, vxs, vzs); move(F.pK, vxs, vzs); move(F.pG, vxs, vzs); move(F.pW, vxs, vzs); if (oldOn) move(F.feedOld, vxs, vzs);
      // ตะกอนปูนที่พื้น (CaCO₃/Mg(OH)₂) ละลายช้ามากเมื่อ pH ปกติ (~60 วัน) แต่ละลายเร็วเมื่อ pH ในเซลล์นั้นต่ำ (ตรงที่กรดไหลผ่าน) — Ca/CO₂/ด่างที่ได้กลับลงน้ำในเซลล์เดียวกัน (กรัมตะกอน ÷ 100.09 = โมล) ค่าคงที่เป็นค่าประมาณ (เจ้าของสั่ง 2026-12-03)
      { const wb = (window.__pond3dCfg || {}).wqBase, Vc = F.cs * F.cs * Math.max(0.1, F.depth) * 1000, kb = h / (60 * 86400);
        for (let n = 0; n < N; n++) { const wgt = F.pW[n]; if (!(wgt > 1e-6) || !F.mask[n]) continue; let k = kb;
          if (wb && window.__wqPH) { const ph = window.__wqPH(wb.alk + F.pAlk[n] / Vc, wb.ct + F.pCt[n] / Vc, wb.sal + F.pSal[n] / Vc), f = Math.max(0, Math.min(1, (7.6 - ph) / 1.6)); if (f > 0) k += f * h / (0.5 * 86400); }
          const dm = wgt * (1 - Math.exp(-k)); F.pW[n] -= dm; const mol = dm / 100.09; F.pCa[n] += mol; F.pCt[n] += mol; F.pAlk[n] += 2 * mol; if (mol > 0) F.plumeAny = true; } }
    }
  }
  // ===== สิ่งแวดล้อมของกุ้งรายตัว (ตารางเซลล์เดียวกับกระแสน้ำ/พื้นบ่อ): ออกซิเจนรายเซลล์ + อาหารบนพื้น =====
  window.__p3ShrimpGrid = () => { const F = FS; return F ? { nx: F.nx, nz: F.nz, x0: F.x0, z0: F.z0, cs: F.cs, N: F.N, mask: F.mask } : null; };
  window.__p3ShrimpField = (bulkDO, aer) => {   // DO รายเซลล์ = ค่าเฉลี่ยทั้งบ่อ + เติมรอบเครื่องตีน้ำที่เปิด (รัศมี ~10 ม.) − พื้นก้นหลุมที่เลนหนา (ออกซิเจนต่ำที่พื้น)
    const F = FS; if (!F) return null; const doL = F.doL || (F.doL = new Float32Array(F.N)); let mm = 0, cnt = 0; if (F.mudInit) for (let n = 0; n < F.N; n++) if (F.mask[n]) { mm += F.mud[n]; cnt++; } mm = cnt ? mm / cnt : 1;
    for (let n = 0; n < F.N; n++) { if (!F.mask[n]) continue; const x = F.x0 + (n % F.nx) * F.cs, z = F.z0 + ((n / F.nx) | 0) * F.cs; let v = bulkDO; for (let k = 0; k < aer.length; k++) { const d2 = ((x - aer[k].x) * (x - aer[k].x) + (z - aer[k].z) * (z - aer[k].z)) / 100; if (d2 < 4) v += 2.2 * (aer[k].w == null ? 1 : aer[k].w) * Math.exp(-d2); } if (F.mudInit) v -= 1.3 * Math.max(0, Math.min(1, (F.mud[n] / Math.max(1, mm) - 1) / 2.5)); doL[n] = Math.max(0.1, v); }
    const ref = F.refuge || (F.refuge = new Float32Array(F.N)), nw = F.nw || 1;   // "ที่หลบ" ของตัวนิ่ม (เจ้าของกำหนด 2026-12-14): กลางบ่อ + แนวเลน + จุดที่น้ำเคลื่อนตัวช้า → 0..1 (ใช้ลดความเสี่ยงถูกกินกันเอง 50% และเป็นจุดที่กุ้งก่อนลอกคราบไปรอ)
    for (let n = 0; n < F.N; n++) { if (!F.mask[n]) { ref[n] = 0; continue; } const x = F.x0 + (n % F.nx) * F.cs, z = F.z0 + ((n / F.nx) | 0) * F.cs, slow = F.avg ? Math.max(0, Math.min(1, 1 - F.avg[n] / 0.01)) : 0, sl = F.mudInit ? Math.max(0, Math.min(1, (F.mud[n] / Math.max(1, mm) - 1) / 1.5)) : 0, mid = Math.max(0, Math.min(1, 1 - nrm(x, z) / (0.97 * nw))); ref[n] = Math.max(0, Math.min(1, 0.5 * slow + 0.35 * sl + 0.15 * mid)); }
    return { doL, feed: F.feed, feedOld: F.feedOld, refuge: ref };
  };
  window.__p3AddOrganic = (cell, g) => { if (FS && cell >= 0 && cell < FS.N) FS.pB[cell] += g; };   // ซากกุ้ง/ของเสียตกที่เซลล์นั้น (กรัมน้ำหนักแห้ง)
  // ===== สุ่มตรวจตามจุด: แตะผิวน้ำเพื่อวางวงกลมสุ่ม (กว้าง 1.5 ม.) =====
  // หมายเหตุ: ใน pointerup ห้ามเรียก stopPropagation — pointerup จะไม่ถึงตัวจัดการกล้อง (ptrs/drag ค้าง → หมุน/เลื่อนภาพไม่ได้หลังออกจากโหมด) จึงใช้ธง __p3NoTap กันการแตะเลือกอุปกรณ์แทน
  window.__p3PickPoint = (cb) => {   // รอแตะ 1 ครั้งบนผิวน้ำ (ไม่ใช่การลาก) → cb(x, z); คืนฟังก์ชันยกเลิก
    const cv = R.renderer.domElement; let d0 = null; const off = () => { cv.removeEventListener('pointerdown', dn, true); cv.removeEventListener('pointerup', up, true); };
    const dn = (e) => { d0 = { x: e.clientX, y: e.clientY, t: performance.now() }; };
    const up = (e) => { if (!d0 || Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 8 || performance.now() - d0.t > 700) return; const r = cv.getBoundingClientRect(), nd = new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), rc = new THREE.Raycaster(); rc.setFromCamera(nd, R.camera);
      const yw = -MAXD + ((S && S.cfg) ? S.cfg.water : 1), hit = new THREE.Vector3(); if (rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -yw), hit)) { if (nrm(hit.x, hit.z) < 0.97 * waterN(yw)) { off(); window.__p3NoTap = true; setTimeout(() => { window.__p3NoTap = false; }, 0); cb(hit.x, hit.z); } } };
    cv.addEventListener('pointerdown', dn, true); cv.addEventListener('pointerup', up, true); return off;
  };
  window.__p3SampleRing = (x, z) => {   // วงกลมเส้นผ่านศูนย์กลาง 1.5 ม. ที่จุดสุ่ม (x=null ซ่อน)
    if (!S || !S.scene) return; if (!R.sampRing) { const g = new THREE.Group(), ring = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.75, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.95, depthTest: false, side: THREE.DoubleSide })), disc = new THREE.Mesh(new THREE.CircleGeometry(0.68, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.14, depthTest: false, side: THREE.DoubleSide })); ring.renderOrder = 60; disc.renderOrder = 59; g.add(ring, disc); R.sampRing = g; }
    if (R.sampRing.parent !== S.scene) S.scene.add(R.sampRing); if (x == null) { R.sampRing.visible = false; return; } R.sampRing.visible = true; R.sampRing.position.set(x, -MAXD + (S.cfg ? S.cfg.water : 1) + 0.06, z);
  };
  window.__p3CellInfo = (x, z) => { const F = FS; if (!F) return null; const i = Math.round((x - F.x0) / F.cs), j = Math.round((z - F.z0) / F.cs); if (i < 0 || j < 0 || i >= F.nx || j >= F.nz) return null; const n = j * F.nx + i; let mm = 0, cnt = 0; if (F.mudInit) for (let k = 0; k < F.N; k++) if (F.mask[k]) { mm += F.mud[k]; cnt++; } let sa = 0, sn = 0; for (let k = 0; k < F.N; k++) if (F.mask[k]) { sa += F.avg[k]; sn++; } let la = 0, ln = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < F.nx && b < F.nz && F.mask[b * F.nx + a]) { la += F.avg[b * F.nx + a]; ln++; } } return { flow: ln ? la / ln : 0, flowMean: sn ? sa / sn : 0, lime: F.pLm[n] / (F.cs * F.cs * Math.max(0.2, F.depth)), doL: F.doL ? F.doL[n] : null, feedG: F.feed[n], pelletOrg: F.pB[n], mudRel: F.mudInit && cnt ? F.mud[n] / Math.max(0.5, mm / cnt) : null }; };
  window.__p3TakeDecomp = () => { const F = FS; if (!F) return 0; const v = F.decomp || 0; F.decomp = 0; return v; };
  window.__p3FloorStat = () => { if (!FS) return null; const F = FS; let b = 0, k = 0, g = 0, f = 0, mg = 0, cgx = 0, cgz = 0; for (let n = 0; n < F.N; n++) { b += F.pB[n]; k += F.pK[n]; g += F.pG[n]; f += F.feed[n]; if (F.pG[n] > mg) mg = F.pG[n]; const x = F.x0 + (n % F.nx) * F.cs, z = F.z0 + Math.floor(n / F.nx) * F.cs; cgx += F.pG[n] * x; cgz += F.pG[n] * z; } let wh = 0; for (let n = 0; n < F.N; n++) wh += F.pW[n] + F.pLm[n]; return { whiteG: wh, brownG: b, blackG: k, grayG: g, pelletG: f, maxGrayCellG: mg, grayCenter: g ? [cgx / g, cgz / g] : null }; };

  // ===== ก้อนสารที่ปล่อยจากถัง กระจายตามกระแสน้ำ (ปริมาณต่อเซลล์ ผสมไปกับกระแสผิวน้ำ + การแพร่แบบปั่นป่วน D ≈ 0.08 ม.²/วินาที) =====
  function fsPlumeStep(dt) {
    const F = FS; if (!F.plumeAny && !(F.pLm.some((v) => v > 0))) return; const arrs = [F.pCa, F.pMg, F.pAlk, F.pCt, F.pSal, F.pMic, F.pLm], { nx, nz, cs, mask, N } = F, tmp = F.tmpS || (F.tmpS = new Float32Array(N));
    const ns = Math.min(12, Math.max(1, Math.ceil(dt / 2))), h = dt / ns, Dh = 0.08, np = Math.min(6, Math.max(1, Math.ceil(Dh * h / (0.2 * cs * cs)))), a = Math.min(0.2, Dh * h / (np * cs * cs));
    for (let s = 0; s < ns; s++) {
      arrs.forEach((arr) => {
        tmp.set(arr);
        for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
          const n = j * nx + i, m = arr[n]; if (m <= 0 || !mask[n]) continue; const fx = F.u[n] * h / cs, fz = F.v[n] * h / cs, ax = Math.min(0.45, Math.abs(fx)), az = Math.min(0.45, Math.abs(fz)), tx = n + (fx > 0 ? 1 : -1), tz = n + (fz > 0 ? nx : -nx);
          const mx = mask[tx] ? m * ax : 0, mz = mask[tz] ? m * az : 0; tmp[n] -= mx + mz; tmp[tx] += mx; tmp[tz] += mz;
        }
        arr.set(tmp);
      });
      for (let p = 0; p < np; p++) arrs.forEach((arr) => {
        tmp.set(arr);
        for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const n = j * nx + i; if (!mask[n]) continue; if (mask[n + 1]) { const d = a * (arr[n] - arr[n + 1]); tmp[n] -= d; tmp[n + 1] += d; } if (mask[n + nx]) { const d = a * (arr[n] - arr[n + nx]); tmp[n] -= d; tmp[n + nx] += d; } }
        arr.set(tmp);
      });
    }
    const kd = Math.exp(-dt / (3 * 86400)), fsd = 1 - Math.exp(-0.002 * dt / Math.max(0.2, F.depth)); for (let n = 0; n < N; n++) { F.pMic[n] *= kd; const mv = F.pLm[n] * fsd; F.pLm[n] -= mv; F.pW[n] += mv; }   // เชื้อในก้อนตายลงเองเหมือนในบ่อ
  }
  window.__p3Inject = (kind, x, z, am) => {   // ปล่อยสารลงที่จุดที่เลือก (คืนค่า false ถ้ายังไม่มีเรขาคณิตบ่อ)
    const cfg = getCfg(); if (cfg.water < 0.05) return false; geomEnsure(cfg); const F = fsEnsure(); if (!F.mask || !F.mask.some((v) => v)) { F.sig = ''; return false; }
    let ci = Math.round((x - F.x0) / F.cs), cj = Math.round((z - F.z0) / F.cs); ci = Math.max(1, Math.min(F.nx - 2, ci)); cj = Math.max(1, Math.min(F.nz - 2, cj)); let n = cj * F.nx + ci;
    if (!F.mask[n]) { let best = -1, bd = 1e9; for (let q = 0; q < F.N; q++) if (F.mask[q]) { const dx = q % F.nx - ci, dz = Math.floor(q / F.nx) - cj, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = q; } } if (best < 0) return false; n = best; }
    if (kind === 'lime') { F.pLm[n] += am.g; F.plumeAny = true; return true; }
    if (kind === 'chem') { F.pCa[n] += am.ca; F.pMg[n] += am.mg; F.pAlk[n] += am.alk; F.pCt[n] += am.ct; F.pSal[n] += am.tds; } else if (kind === 'mic') { F.pMic[n] += am.mic; }
    F.plumeAny = true; return true;
  };
  window.__p3Precip = (g) => {   // ตะกอนปูน (CaCO₃) ที่ตกตะกอนเองจากน้ำ → กองขาวที่พื้น กระจายตามที่ที่น้ำด่างเข้มข้น (ใกล้จุดปล่อย) หรือเท่าๆ กันถ้าไม่มีก้อนสาร
    const F = FS; if (!F || !(g > 0)) return; let tot = 0; for (let n = 0; n < F.N; n++) if (F.mask[n]) tot += F.pAlk[n]; const uni = 1 / Math.max(1, F.mask.reduce((a, v) => a + (v ? 1 : 0), 0));
    for (let n = 0; n < F.N; n++) if (F.mask[n]) F.pW[n] += g * (tot > 0 ? 0.8 * F.pAlk[n] / tot + 0.2 * uni : uni);
  };
  window.__p3PlumeMean = () => {   // ค่าเฉลี่ยทั้งบ่อของส่วนเกินจากก้อนสาร (ต่อลิตรของน้ำในบ่อ)
    const F = FS; if (!F || !F.plumeAny) return null; const cfg = getCfg(), V = cfg.rai * 1600 * Math.max(0.05, cfg.water) * 1000; let a = 0, b = 0, c = 0, d = 0, e = 0;
    for (let n = 0; n < F.N; n++) { a += F.pCa[n]; b += F.pMg[n]; c += F.pAlk[n]; d += F.pCt[n]; e += F.pSal[n]; } return { ca: a / V, mg: b / V, alk: c / V, ct: d / V, sal: e / V };
  };
  window.__p3PHMean = () => {
    const F = FS, b = (window.__pond3dCfg || {}).wqBase; if (!F || !F.plumeAny || !b || !window.__wqPH) return null; const Vc = F.cs * F.cs * Math.max(0.1, F.depth) * 1000; let s = 0, c = 0;
    for (let n = 0; n < F.N; n++) { if (!F.mask[n]) continue; s += window.__wqPH(b.alk + F.pAlk[n] / Vc, b.ct + F.pCt[n] / Vc, b.sal + F.pSal[n] / Vc); c++; } return c ? s / c : null;
  };
  window.__p3PlumeAt = (x, z) => {   // ส่วนเกินความเข้มข้นที่จุดหนึ่ง (ต่อลิตร) + เชื้อ CFU/มล.
    const F = FS; if (!F) return null; const i = Math.round((x - F.x0) / F.cs), j = Math.round((z - F.z0) / F.cs); if (i < 0 || j < 0 || i >= F.nx || j >= F.nz) return null; const n = j * F.nx + i, Vc = F.cs * F.cs * Math.max(0.1, F.depth) * 1000;
    return { ca: F.pCa[n] / Vc, mg: F.pMg[n] / Vc, alk: F.pAlk[n] / Vc, ct: F.pCt[n] / Vc, sal: F.pSal[n] / Vc, mic: F.pMic[n] / (Vc * 1000) };
  };
  const fsSig = (cfg) => eqSig(cfg) + '|' + cfg.water.toFixed(2) + '|' + (cfg.equip || []).map((e) => e.type === 'aerator' ? (e.rpm || 60) + (e.model || '') + (e.segs || '') : '').join(',');   // รอบเครื่องตีน้ำอยู่ที่นี่ ไม่อยู่ใน eqSig — เปลี่ยนรอบแล้วคำนวณกระแสน้ำใหม่เฉยๆ ไม่ต้องสร้างฉากน้ำใหม่ (กันภาพสะดุด)
  let _geomKey = '';
  function fsAdvance(dtG) {   // เดินแบบจำลองตามเวลาเกม (เรียกจากนาฬิกาเกม ไม่ต้องเปิดหน้า 3 มิติ)
    const cfg = getCfg(); if (cfg.water < 0.05 || window.__p3Harvest) return;   // โหมดจับ: หยุดคำนวณพื้นบ่อ เลนคงอยู่ตามที่สะสมไว้
    if (!(S && staticKey === keyOf(cfg))) { const k = cfg.rai + '|' + cfg.resRai + '|' + p2Key(cfg); if (_geomKey !== k) { WD = Math.sqrt(cfg.rai * 1600 / 1.5); L = WD * 1.5; layoutFarm(cfg.resRai, cfg.pond2); _geomKey = k; FS = null; } }
    const F = fsEnsure(), sg = fsSig(cfg);
    if (F.sig !== sg) { F.sig = sg; F.depth = cfg.water; F.nw = waterN(-MAXD + cfg.water); fsMask(F.nw); fsForces(cfg, F.nw); }
    if (!(dtG > 0)) return; dtG = Math.min(dtG, 7200); F.simT += dtG;
    let en = 0; for (let n = 0; n < F.N; n++) en += F.u[n] * F.u[n] + F.v[n] * F.v[n];
    if (F.hasForce || en > 1e-8) { const _a0 = performance.now(), ns = Math.min(2, Math.max(1, Math.ceil(dtG / 12))), dts = Math.min(12, dtG / ns); for (let s = 0; s < ns; s++) fsStep(dts); p3t('fs.step', performance.now() - _a0); }   /* ลดจาก ≤8 สเต็ป/รอบ เหลือ ≤2 (ขนาดสเต็ป ≤12 วิ เท่าเดิม) — รายงาน perf พบ p3Tick กิน ~45–55 ms/รอบที่ ×600 (เจ้าของแจ้งสะดุดที่ ×60/×600) ; กระแสน้ำเข้าสู่สมดุลภายในไม่กี่นาทีเกม จึงไม่เสียพฤติกรรม */
    { const _b0 = performance.now(); if ((window.__pond3dCfg || {}).floatFeed) fsFloatDrift(dtG); else fsMoveFeed(dtG); const _b1 = performance.now(); F.bAcc = (F.bAcc || 0) + dtG; if (F.bAcc >= 6) { fsBottomStep(F.bAcc); F.bAcc = 0; } const _b2 = performance.now(); fsPlumeStep(dtG); const _b3 = performance.now(); p3t('fs.feed', _b1 - _b0); p3t('fs.bottom', _b2 - _b1); p3t('fs.plume', _b3 - _b2); }
    if (!F.mudInit || F.simT - (F.tWt || 0) > 600) { F.tWt = F.simT; fsWeights(); }
    if (F.mudInit) { const am = 0.4 * dtG / 86400; for (let n = 0; n < F.N; n++) if (F.mask[n]) F.mud[n] = Math.min(300, F.mud[n] + am * F.w[n]); }   // เลนสะสมใหม่เรื่อยๆ ตามกระแสน้ำ/การตีน้ำ (ที่ไหนกระแสอ่อน/รวมตัว สะสมมากกว่า)
    // เลนไหลรวมตามกระแสน้ำ (อนุรักษ์มวล): ย้ายเลนจากเซลล์ที่เกินรูปแบบสมดุล (w × เลนเฉลี่ย) ไปเซลล์ที่ขาด — หลุมที่ปั๊มดูดเลนเว้นไว้จึงถูกเติมคืนเอง ช้า/เร็วตามกระแสก้นบ่อ (กระแสแรงพาเลนมารวมเร็วกว่า)
    // อัตราพื้นฐาน 1/20 วัน × (0.3 + กระแส/0.005 ม./วิ สูงสุด 3 เท่า) เป็นค่าประมาณของ Claude ยังไม่มีข้อมูลจริง
    if (F.mudInit) { let sM = 0, cn = 0; for (let n = 0; n < F.N; n++) if (F.mask[n]) { sM += F.mud[n]; cn++; } const Mm = cn ? sM / cn : 0;
      if (Mm > 0.05) { const dlt = F.mudD || (F.mudD = new Float32Array(F.N)); let tt = 0; for (let n = 0; n < F.N; n++) { if (!F.mask[n]) { dlt[n] = 0; continue; } const kr = (1 / (20 * 86400)) * (0.3 + Math.min(3, F.avg[n] / 0.005)), d = (1 - Math.exp(-kr * dtG)) * (F.w[n] * Mm - F.mud[n]); dlt[n] = d; tt += d; }
        const sh = tt / cn; for (let n = 0; n < F.N; n++) if (F.mask[n]) F.mud[n] = Math.max(0, Math.min(300, F.mud[n] + dlt[n] - sh)); } }
    const kd = fsKd(), ka = 1 - Math.exp(-dtG / 1800);   // ค่าเฉลี่ยกระแสก้นบ่อย้อนหลัง ~30 นาทีเกม
    for (let n = 0; n < F.N; n++) if (F.mask[n]) { const sp = Math.hypot(-kd * F.u[n] + F.bfx[n], -kd * F.v[n] + F.bfz[n]); F.avg[n] += (sp - F.avg[n]) * ka; }
  }
  window.__p3Tick = fsAdvance;
  window.__p3FeedLand = (x, z, r) => {   // สัดส่วนของวงหว่านที่ตกในน้ำของบ่อเลี้ยง (ที่เหลือตกบนคัน)
    const cfg = getCfg(); if (cfg.water < 0.05) return 0;
    if (!(S && staticKey === keyOf(cfg))) { const k = cfg.rai + '|' + cfg.resRai + '|' + p2Key(cfg); if (_geomKey !== k) { WD = Math.sqrt(cfg.rai * 1600 / 1.5); L = WD * 1.5; layoutFarm(cfg.resRai, cfg.pond2); _geomKey = k; FS = null; } }
    const nw = waterN(-MAXD + cfg.water); let inn = 0, tot = 0;
    for (let i = 0; i < 14; i++) { const rr = r * Math.sqrt((i + 0.5) / 14); for (let j = 0; j < 24; j++) { const a = j / 24 * Math.PI * 2; tot++; if (nrm(x + rr * Math.cos(a), z + rr * Math.sin(a)) < 0.97 * nw) inn++; } }
    return inn / tot;
  };
  window.__p3Spin = (n) => { for (let i = 0; i < n; i++) fsFrame(0.05); };   // (ทดสอบ) เดินอนุภาคล่วงหน้า
  function fsFrame(dtR) {   // วาดเท่านั้น: อนุภาคตามกระแส + แผ่นสี
    const F = FS; if (!F || !S || !S.hasWater) return;
    F.tW += dtR; if (F.tW > 0.8) { F.tW = 0; fsWeights(); }
    if (F.view) { F.view.tr.forEach((t) => t.update(dtR)); F.tO += dtR; if (F.tO > 0.6) { F.tO = 0; F.view.ov.forEach((o) => o.update()); } if (window.__p3FlowAuto) window.__p3FlowAuto(F.view); }
    if (F.bed) { F.bedT = (F.bedT || 0) + dtR; if (F.bedT > 1) { F.bedT = 0; F.bed.update(); } }
  }
  window.__p3FlowStat = () => { if (!FS) return null; let m = 0, k = 0; for (let n = 0; n < FS.N; n++) { const sp = Math.hypot(FS.u[n], FS.v[n]); if (sp > m) m = sp; if (sp > 0.03) k++; } return { maxSpeed: m, cellsOver3cm: k, cells: FS.N, force: FS.hasForce, last: FS.last }; };
  window.__p3SludgeAt = (x, z) => { const F = FS; if (F && F.mudInit) { const mm = window.__p3MudMean() || 1, i = Math.round((x - F.x0) / F.cs), j = Math.round((z - F.z0) / F.cs); return i < 0 || j < 0 || i >= F.nx || j >= F.nz ? 0 : F.mud[j * F.nx + i] / Math.max(0.5, mm); } return S && S.flowW ? S.flowW.at(x, z) : 1; };
  function addCurrent(wg, yw, cur, color) {
    cur.paths.forEach((pts, pi) => {
      const arr = new Float32Array(pts.length * 3); pts.forEach((p, i) => { arr[i * 3] = p.x; arr[i * 3 + 1] = yw + 0.32; arr[i * 3 + 2] = p.z; });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const ln = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: pi === 1 ? 0.8 : 0.16, depthTest: false })); ln.renderOrder = 18; wg.add(ln);
      if (pi !== 1) return;   // เส้นข้างแสดงจางๆ ไม่ใส่จุด ลดความรก
      const n = Math.max(3, Math.floor(pts.length / 3.5)), dp = new Float32Array(n * 3), dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
      const dots = new THREE.Points(dg, new THREE.PointsMaterial({ color, size: 0.5, map: dropTex(), transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, alphaTest: 0.05 })); dots.frustumCulled = false; dots.renderOrder = 19; wg.add(dots);
      S.flows.push({ pts, dots, dp, n, yw: yw + 0.34 });
    });
    cur.hits.forEach((h) => { const rg = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.0, 20), new THREE.MeshBasicMaterial({ color: 0xff7a3d, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.9 })); rg.rotation.x = -Math.PI / 2; rg.position.set(h.x, yw + 0.36, h.z); rg.renderOrder = 21; wg.add(rg); });
    cur.ends.forEach((h) => { const ds = new THREE.Mesh(new THREE.CircleGeometry(2.6, 24), new THREE.MeshBasicMaterial({ color: 0x8a5a2b, transparent: true, opacity: 0.38, depthTest: false, depthWrite: false })); ds.rotation.x = -Math.PI / 2; ds.position.set(h.x, yw + 0.3, h.z); ds.renderOrder = 17; wg.add(ds); });
  }
  let _dropTex = null;
  function dropTex() { if (!_dropTex) { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 1, 16, 16, 15); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.6, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); _dropTex = new THREE.CanvasTexture(c); _dropTex.userData.keep = true; } return _dropTex; }
  function makeFeedCast(e, y0, yl, rr) {   // เม็ดอาหารถูกหว่านเป็นวงกลมรอบเครื่อง (เห็นเฉพาะช่วงที่เครื่องกำลังหว่านตามเวลาที่ตั้ง)
    const N = 240, pos = new Float32Array(N * 3), tl = new Float32Array(N * 2), age = new Float32Array(N), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xf0cf86, size: 0.55, map: dropTex(), transparent: true, opacity: 1, depthTest: false, depthWrite: false, alphaTest: 0.05 })); pts.frustumCulled = false;
    const f = { pts, pos, tl, age, N, e, y0, yl, rr, T: 0.9 };
    f.reset = (i, d) => { const a = Math.random() * Math.PI * 2, r = rr * Math.sqrt(Math.random()); tl[i * 2] = e.x + r * Math.cos(a); tl[i * 2 + 1] = e.z + r * Math.sin(a); age[i] = -d; };
    for (let i = 0; i < N; i++) f.reset(i, Math.random() * f.T);
    return f;
  }
  function makeSpray(x, y, z, hx, hz) {   // น้ำกระเด็นจากใบพัดเครื่องตีน้ำ
    const N = 100, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), age = new Float32Array(N), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xeaf8ff, size: 0.35, map: dropTex(), transparent: true, opacity: 0.95, depthWrite: false, alphaTest: 0.05 })); pts.frustumCulled = false;
    const sp = { pts, pos, vel, age, N, x, y, z, hx, hz };
    sp.reset = (i, delay) => { const sd = 2.5 + Math.random() * 3.5, side = (Math.random() - 0.5) * 3.2; pos[i * 3] = x + (Math.random() - 0.5) * 0.4; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.4; vel[i * 3] = hx * sd - hz * side; vel[i * 3 + 1] = 3.5 + Math.random() * 4.5; vel[i * 3 + 2] = hz * sd + hx * side; age[i] = -delay; };
    for (let i = 0; i < N; i++) sp.reset(i, Math.random() * 1.4);
    return sp;
  }
  function makeDischarge(x, y, z, hx, hz, yf, e) {   // น้ำ+เลนพุ่งออกปลายท่อ ตกลงน้ำ — สีตามน้ำที่ดูดออกจริง
    const N = 240, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), age = new Float32Array(N), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0x7ab4bb, size: 1.25, map: dropTex(), transparent: true, opacity: 1, depthTest: false, depthWrite: false, alphaTest: 0.05 }), pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 25;
    const sp = { pts, pos, vel, age, N, x, y, z, hx, hz, yf, e, mat };
    sp.reset = (i, delay) => { const sd = 3.2 + Math.random() * 1.6, side = (Math.random() - 0.5) * 0.5; pos[i * 3] = x + (Math.random() - 0.5) * 0.25; pos[i * 3 + 1] = y + (Math.random() - 0.5) * 0.25; pos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.25; vel[i * 3] = hx * sd - hz * side; vel[i * 3 + 1] = 0.6 + Math.random() * 1.2; vel[i * 3 + 2] = hz * sd + hx * side; age[i] = -delay; };
    for (let i = 0; i < N; i++) sp.reset(i, Math.random() * 1.2);
    return sp;
  }
  const shrU = { value: 0 };   // เวลาแอนิเมชันกุ้ง (เดินเฉพาะตอนเวลาเกมเดิน)
  function shrimpMat(m, half, len, axis) {   // ดัดตัวกุ้งตามความยาวลำตัวด้วย vertex shader: คลื่นลำตัว+หางสะบัด ความแรงตาม aAct (0 = นิ่ง/ลอกคราบ … 1 = ว่ายเร็ว) เฟสต่างกันทุกตัว (aSeed)
    m.onBeforeCompile = (sh) => { sh.uniforms.uSt = shrU;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uSt; attribute float aAct; attribute float aSeed;').replace('#include <begin_vertex>', '#include <begin_vertex>\n float ph = aSeed * 6.2831 + uSt * (2.2 + 7.0 * aAct); float uu = position.x / ' + half.toFixed(4) + '; float amp = (0.025 + 0.085 * aAct) * ' + len.toFixed(4) + '; transformed.' + axis + ' += sin(ph - uu * 3.4) * amp * (0.25 + 0.75 * abs(uu)) + sin(ph * 0.5) * amp * 0.15;'); };
    return m;
  }
  function addAnim(mesh, count) { const act = new THREE.InstancedBufferAttribute(new Float32Array(count), 1), seed = new THREE.InstancedBufferAttribute(new Float32Array(count), 1); for (let i = 0; i < count; i++) seed.array[i] = Math.random(); mesh.geometry.setAttribute('aAct', act); mesh.geometry.setAttribute('aSeed', seed); return act; }
  function lampMat(on) {
    const k = on ? 'on' : 'off';
    if (!_lampTex[k]) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.beginPath(); g.arc(32, 32, 26, 0, 7); g.fillStyle = on ? '#22e06b' : '#8a93a8'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#0b0f1e'; g.stroke(); g.beginPath(); g.arc(24, 24, 7, 0, 7); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill(); _lampTex[k] = new THREE.CanvasTexture(c); _lampTex[k].userData.keep = true; }
    return new THREE.SpriteMaterial({ map: _lampTex[k], depthTest: false, transparent: true });
  }
  // คืนทรัพยากรการ์ดจอของวัตถุที่เลิกใช้ — แก้รั่ว (พบจากไฟล์ perf 2026-12-13: texture สะสมเพิ่มขึ้น 40–200 ภาพ/นาที จนเป็นพัน ๆ เพราะเดิมคืนแค่ geometry+material ไม่คืน texture ของป้าย/สไปรต์ที่สร้างใหม่ทุกครั้งที่สร้างฉากน้ำใหม่) ; ภาพกลางที่ใช้ร่วมกัน (แคช img/tex/sky/ฟัน/หยด/ไฟ/แผ่น ฯลฯ) ติดธง userData.keep ไม่ถูกคืน
  const TEX_KEYS = ['map', 'alphaMap', 'bumpMap', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'];
  function disposeObj(o) { o.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => { TEX_KEYS.forEach((k) => { const tx = x[k]; if (tx && tx.dispose && !(tx.userData && tx.userData.keep)) tx.dispose(); }); x.dispose(); }); }); }
  function mkMat(m) { S.clipped.push(m); return m; }
  // ทุนเขียวทรงจริง: พื้นสนามกีฬาปลายมน (ยาว 1.72 × กว้าง 0.31 ม.) ฝาบนแบนมีขอบยก ตัวเรือเรียวลงด้านล่าง ยาว 1.60 × 0.25 + แท่นยึดสีน้ำเงินกลางทุน ; (0,0,0) = ศูนย์กลางทุน ผิวฝาบนอยู่ที่ y≈+0.09
  const _flGeo = {};
  function stadiumPath(P, L, W) { const r = W / 2, h = Math.max(0.001, L / 2 - r); P.moveTo(-h, -r); P.lineTo(h, -r); P.absarc(h, 0, r, -Math.PI / 2, Math.PI / 2, false); P.lineTo(-h, r); P.absarc(-h, 0, r, Math.PI / 2, Math.PI * 1.5, false); return P; }
  // ล้อใบตีน้ำ 2 แบบ (เจ้าของส่งภาพสินค้าจริงมา 2026-12-09): 'orange' = ใบแผ่นเจาะรู 8 ใบบนก้านล้อ ; 'black' = ใบโค้ง 8 ใบ ดุมจานกลม — ต่างกันแค่รูปร่าง (ยังไม่มีข้อมูลสมรรถนะที่ต่างกัน)
  let _plateTex = null;
  function plateTex() { if (_plateTex) return _plateTex; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#f08c1a'; x.fillRect(0, 0, 64, 64); x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.beginPath(); x.arc(8 + i * 16, 8 + j * 16, 4.2, 0, 6.3); x.fill(); } _plateTex = new THREE.CanvasTexture(c); _plateTex.userData.keep = true; return _plateTex; }
  function makePaddleWheel(style, dia, th) {
    const R = (style === 'black' ? 0.66 : dia) / 2, w = new THREE.Group(); w.userData.axis = 'z';
    const lm = (c) => mkMat(new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide })), dark = lm(0x2c3139);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(0.04, 0.1 * R), Math.max(0.04, 0.1 * R), th * 1.1, 10), dark); hub.rotation.x = Math.PI / 2; w.add(hub);
    if (style === 'black') {
      const bm = lm(0x23262b), BW = 0.14, nI = Math.max(1, Math.round(th / 0.26)), spI = th / nI;   // ใบดำ: เส้นผ่านศูนย์กลาง ~66 ซม. (63–69) ความกว้างหน้าใบ ~14 ซม. (10–18) ตามข้อมูลที่เจ้าของส่งมา — ล้อกว้างเรียงหลายแผ่นต่อกันบนเพลา
      for (let k = 0; k < nI; k++) { const zc = (k - (nI - 1) / 2) * spI; const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.38 * R, 0.38 * R, BW * 0.6, 16), bm); disc.rotation.x = Math.PI / 2; disc.position.z = zc; w.add(disc);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) {
        const t0 = j / 4, t1 = (j + 1) / 4, r0 = (0.38 + 0.62 * t0) * R, r1 = (0.38 + 0.62 * t1) * R, f0 = i * Math.PI / 4 + 1.0 * t0 * t0, f1 = i * Math.PI / 4 + 1.0 * t1 * t1;
        const x0 = r0 * Math.cos(f0), y0 = r0 * Math.sin(f0), x1 = r1 * Math.cos(f1), y1 = r1 * Math.sin(f1), len = Math.hypot(x1 - x0, y1 - y0) + 0.01;
        const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1 * R * (1 - 0.45 * t0), BW), bm); seg.position.set((x0 + x1) / 2, (y0 + y1) / 2, zc); seg.rotation.z = Math.atan2(y1 - y0, x1 - x0); w.add(seg);
      }
      }
    } else {
      const om = lm(0xf08c1a), pm = mkMat(new THREE.MeshLambertMaterial({ map: plateTex(), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62 * R, 0.035 * R, 6, 24), om); w.add(ring);
      for (let i = 0; i < 8; i++) {
        const pv = new THREE.Group(); pv.rotation.z = i * Math.PI / 4;
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.64 * R, 0.05 * R, Math.min(th * 0.3, 0.06)), om); sp.position.x = 0.34 * R; pv.add(sp);
        const pg = new THREE.Group(); pg.position.x = 0.82 * R; pg.rotation.z = 0.65; const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.4 * R, th), pm); pl.rotation.x = Math.PI / 2; pg.add(pl); pv.add(pg);
        w.add(pv);
      }
    }
    return w;
  }
  function realFloat(g, px, pz, mx, noMount) {   // mx = ระยะแท่นรองเพลาจากกลางทุนตามความยาวทุน (ม.) ให้ตรงแนวเพลา ; noMount = ไม่ใส่แท่น
    const gn = (L, W, depth, bev) => { const geo = new THREE.ExtrudeGeometry(stadiumPath(new THREE.Shape(), L, W), { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.8, bevelSegments: 3, curveSegments: 14 }); geo.rotateX(-Math.PI / 2); return geo; };
    if (!_flGeo.hull) {
      _flGeo.hull = gn(1.58, 0.24, 0.1, 0.03); _flGeo.hull.translate(0, -0.1, 0);
      _flGeo.deck = gn(1.72, 0.31, 0.04, 0.02); _flGeo.deck.translate(0, 0.0, 0);
      const rs = new THREE.Shape(); stadiumPath(rs, 1.72, 0.31); const hp = new THREE.Path(); stadiumPath(hp, 1.64, 0.23); rs.holes.push(hp);
      _flGeo.rim = new THREE.ExtrudeGeometry(rs, { depth: 0.03, bevelEnabled: false, curveSegments: 14 }); _flGeo.rim.rotateX(-Math.PI / 2); _flGeo.rim.translate(0, 0.06, 0);
      // ตุ๊กตา (แท่นรองเพลา) ตามภาพเจ้าของ: แผ่นฐานมีช่องยึดน็อต + ตัวแท่นกลางต่ำมีช่องสี่เหลี่ยม + เสาตั้งสองข้างปลาย (ตามแนวเพลา = แกน z) มีเบ้ารองเพลาสีเทาด้านใน ; ขนาด ~ยาวตามเพลา 40 × ลึก 21 × สูง ~27 ซม. = **ค่าประมาณจากสัดส่วนในภาพ** (เจ้าของยังไม่ได้ให้ขนาดจริง)
      _flGeo.plate = new THREE.BoxGeometry(0.21, 0.025, 0.40); _flGeo.body = new THREE.BoxGeometry(0.17, 0.1, 0.27); _flGeo.post = new THREE.BoxGeometry(0.17, 0.2425, 0.07); _flGeo.bush = new THREE.CylinderGeometry(0.03, 0.03, 0.075, 12); _flGeo.bush.rotateX(Math.PI / 2); _flGeo.holeT = new THREE.BoxGeometry(0.055, 0.004, 0.05); _flGeo.holeS = new THREE.BoxGeometry(0.004, 0.07, 0.06);
    }
    const GREEN = mkMat(new THREE.MeshLambertMaterial({ color: 0x1f9d55 })), GREEN2 = mkMat(new THREE.MeshLambertMaterial({ color: 0x178a48 })), BLUE = mkMat(new THREE.MeshLambertMaterial({ color: 0x1f4fd0 })), DK = mkMat(new THREE.MeshLambertMaterial({ color: 0x2c3139 }));
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(px + x, y + 0.08, pz + z); g.add(m); return m; };   // +0.08 = ยกทุนให้โผล่พ้นน้ำพอเห็นฝาบน/ขอบ/แท่นยึด
    add(_flGeo.hull, GREEN, 0, 0, 0); add(_flGeo.deck, GREEN, 0, 0, 0); add(_flGeo.rim, GREEN2, 0, 0, 0);
    if (!noMount) { const mxx = mx || 0; add(_flGeo.plate, BLUE, mxx, 0.1, 0); add(_flGeo.body, BLUE, mxx, 0.1 + 0.0125 + 0.05, 0);
      [-0.165, 0.165].forEach((zz) => { add(_flGeo.post, BLUE, mxx, 0.1 + 0.0125 + 0.12125, zz); add(_flGeo.bush, DK, mxx, 0.34, zz * 0.86); });
      [-0.06, 0.06].forEach((zz) => add(_flGeo.holeT, DK, mxx, 0.1 + 0.0125 + 0.1 + 0.003, zz)); [-1, 1].forEach((sx) => [-0.07, 0.07].forEach((zz) => add(_flGeo.holeS, DK, mxx + sx * 0.0865, 0.16, zz))); }
  }
  const loadAsset = (n, onLoad) => { const t = new THREE.TextureLoader().load((window.ASSET_BASE || '') + '/sim-assets/' + n, onLoad, undefined, () => { if (window.ASSET_BASE) new THREE.TextureLoader().load('/sim-assets/' + n, (tx) => { t.image = tx.image; t.needsUpdate = true; if (onLoad) onLoad(tx); }); }); return t; };   // โหลดภาพจาก Cloudflare ; พลาด → โหลดจาก Render แทน
  // พื้นผิวจากภาพที่ Gemini สร้าง (public/sim-assets) — โหลดครั้งเดียวแล้วใช้ซ้ำ; repeat = 1 / ความกว้างของแผ่น (เมตร)
  function tex(name, tileM) {
    R.tex = R.tex || {};
    if (!R.tex[name]) { const t = loadAsset(name); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, R.renderer.capabilities.getMaxAnisotropy()); t.userData.keep = true; R.tex[name] = t; }
    const t = R.tex[name]; t.repeat.set(1 / tileM, 1 / tileM); return t;
  }
  // ภาพอุปกรณ์มุมบน (PNG โปร่งใส) วางแบนบนพื้น — ใช้แทนรูปทรงเรขาคณิตเฉพาะ "ท็อปวิว" (โหมดภาพตัด/สำรวจยังใช้รูปทรง 3 มิติ)
  function img(name) {
    R.img = R.img || {};
    if (!R.img[name]) { const t = loadAsset(name); t.anisotropy = Math.min(8, R.renderer.capabilities.getMaxAnisotropy()); t.userData.keep = true; R.img[name] = t; }
    return R.img[name];
  }
  function decal(name, w, h, x, y, z, rotY, parent) {
    const mat = new THREE.MeshBasicMaterial({ map: img(name), transparent: true, alphaTest: 0.06, side: THREE.DoubleSide }); S.dimMats.push(mat);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), mat);
    m.position.set(x, y, z); m.rotation.y = rotY || 0; parent.add(m); return m;
  }
  function shadowDecal(name, w, h, x, y, z, rotY, parent, op) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: img(name), color: 0x000000, transparent: true, opacity: op, alphaTest: 0.06, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.rotation.y = rotY || 0; m.renderOrder = 1; parent.add(m); return m;
  }
  const MO = { dx: 0, dz: 0, dy: 0, yaw: 0, pitch: 0 };
  const ZERO_MO = { dx: 0, dz: 0, dy: 0, yaw: 0, pitch: 0 };
  // ความยาวตัวกุ้งจริง (ม.) จากน้ำหนัก (ก.): L = 4.7·w^0.34 ซม. (0.01 ก. ≈ 1 ซม. • 1 ก. ≈ 4.7 • 10 ก. ≈ 10 • 40 ก. ≈ 16.5)
  const shrimpLenM = (w) => 0.047 * Math.pow(Math.max(0.005, w), 0.34);
  function updateFloatPellets(time) {   // เม็ดอาหารลอยที่ผิวน้ำ (จุดสีส้มทอง) ตามปริมาณอาหารรายเซลล์ ลมพัดไปกองด้านใต้ลม
    const c = window.__pond3dCfg || {}, F = FS; let P = S.fpPts;
    if (!c.floatFeed || !F || !S.scene) { if (P) P.visible = false; return; }
    if (!P) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 6000), 3)); P = S.fpPts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xe8b050, size: 0.16, sizeAttenuation: true, depthWrite: false, transparent: true, opacity: 0.95 })); P.frustumCulled = false; P.renderOrder = 30; S.scene.add(P); }
    if (S._fpT && time - S._fpT < 0.25) return; S._fpT = time; P.visible = true;
    const pos = P.geometry.attributes.position.array, ys = -MAXD + (c.water || 1) + 0.03; let k = 0;
    for (let n = 0; n < F.N && k < 6000; n++) { const m = F.feed[n]; if (!(m > 0.4) || !F.mask[n]) continue; const cnt = Math.max(2, Math.min(16, Math.round(2 + Math.sqrt(m))));
      for (let q = 0; q < cnt && k < 6000; q++) { const h1 = Math.sin(n * 12.9898 + q * 78.233) * 43758.5453, h2 = Math.sin(n * 39.346 + q * 11.135) * 24634.6345, jx = (h1 - Math.floor(h1) - 0.5) * F.cs, jz = (h2 - Math.floor(h2) - 0.5) * F.cs; pos[k * 3] = F.x0 + (n % F.nx) * F.cs + jx; pos[k * 3 + 1] = ys + (0.012 + 0.5 * waveHs(Math.hypot(c.windU || 0, c.windV || 0))) * Math.sin(time * 2 + q + n); pos[k * 3 + 2] = F.z0 + Math.floor(n / F.nx) * F.cs + jz; k++; } }
    P.geometry.setDrawRange(0, k); P.geometry.attributes.position.needsUpdate = true;
  }
  // ===== คราบแพลงก์ตอนตายลอยที่ผิวน้ำ (เจ้าของสั่ง 2026-12-15): ปริมาณมาจาก cfg.scum (มก.C/ล. สะสมจากแพลงก์ตอนที่ตาย/ล่ม สลายช้า ~1.5 วัน) → จำนวนก้อนคราบน้ำตาล (ภาพมุม 45° ทำเป็นสไปรต์หันหน้าเข้ากล้อง ไล่เฟรมไป-กลับ)
  // เคลื่อนที่ตามลม (≈3% ของความเร็วลม) + กระแสน้ำในบ่อ ถ้าชนขอบบ่อจะไถลตามขอบแล้วนิ่ง = กองสะสมที่มุมอับ/ท้ายลม
  function updateScum(time, dt) {
    const c = window.__pond3dCfg || {}, F = FS, sc = c.scum || 0, cover = Math.max(0, Math.min(1, (sc - 0.004) / 0.08)), target = F && S.scene && (c.water || 0) > 0.05 ? Math.round(cover * 36) : 0; let G = S.scum;
    if (!G) { if (target <= 0) return; G = S.scum = { list: [], base: null, ready: false, t: time }; G.base = loadAsset('scum-brown.png', () => { G.ready = true; }); G.base.userData.keep = true; }
    if (!G.ready || !S.scene) return; dt = Math.min(0.5, Math.max(0, dt || 0)); const ys = -MAXD + (c.water || 1), U = Math.hypot(c.windU || 0, c.windV || 0), wk = 0.03;
    while (G.list.length < target) { const t = G.base.clone(); t.needsUpdate = true; t.repeat.set(1 / 6, 1); t.offset.set(0, 0); const w = 5 + 4 * Math.random(), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0 })); sp.scale.set(w, w * 137 / 192, 1); sp.renderOrder = 26; sp.visible = false; S.scene.add(sp); G.list.push({ sp, t, w, x: 0, z: 0, fo: Math.random() * 10, on: false, a: 0 }); }
    for (let i = 0; i < G.list.length; i++) { const p = G.list[i], want = i < target;
      if (want && !p.on) { p.on = true; let n = 0; for (let tr = 0; tr < 40; tr++) { const q = (Math.random() * F.N) | 0; if (F.mask[q]) { n = q; break; } } p.x = F.x0 + (n % F.nx) * F.cs + (Math.random() - 0.5) * F.cs; p.z = F.z0 + ((n / F.nx) | 0) * F.cs + (Math.random() - 0.5) * F.cs; }
      p.a += ((want ? 0.95 : 0) - p.a) * Math.min(1, dt * 0.8); if (!want && p.a < 0.02) { p.on = false; p.sp.visible = false; continue; } if (!p.on) continue;
      const ix = Math.round((p.x - F.x0) / F.cs), jz = Math.round((p.z - F.z0) / F.cs), n0 = Math.max(0, Math.min(F.nz - 1, jz)) * F.nx + Math.max(0, Math.min(F.nx - 1, ix)), fu = F.u ? F.u[n0] || 0 : 0, fv = F.v ? F.v[n0] || 0 : 0;
      const vx = (c.windU || 0) * wk + fu + 0.01 * Math.sin(time * 0.3 + i), vz = (c.windV || 0) * wk + fv + 0.01 * Math.cos(time * 0.27 + i * 1.7), nx2 = p.x + vx * dt, nz2 = p.z + vz * dt, okAt = (x, z) => { const a = Math.round((x - F.x0) / F.cs), b = Math.round((z - F.z0) / F.cs); return a >= 0 && a < F.nx && b >= 0 && b < F.nz && F.mask[b * F.nx + a] === 1; };
      if (okAt(nx2, nz2)) { p.x = nx2; p.z = nz2; } else if (okAt(nx2, p.z)) p.x = nx2; else if (okAt(p.x, nz2)) p.z = nz2;   // ชนขอบ: ไถลตามขอบ/นิ่ง = สะสมที่มุม
      const ph = (time * 1.6 + p.fo) % 10, fr = Math.min(5, Math.floor(ph < 5 ? ph * 1.2 : (10 - ph) * 1.2));   // ไล่เฟรมไป-กลับ 0→5→0
      p.t.offset.x = fr / 6; p.sp.position.set(p.x, ys + 0.03 + p.w * 0.07, p.z); p.sp.material.opacity = p.a; p.sp.visible = true; }
  }
  // ===== ฟองน้ำล้ม 3 สี (เจ้าของสั่ง 2026-12-28): ขาว = โปรตีน/สารอินทรีย์ • เขียว = สาหร่ายเขียวตาย • น้ำตาล = ไดอะตอม/ไดโนฯ ตาย ; ลอยตามลม/กระแสน้ำไปกองตามขอบบ่อ =====
  function foamTex(rgb) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
    for (let i = 0; i < 260; i++) { const a = Math.random() * 6.283, d = Math.pow(Math.random(), 0.7) * 52, r = 2 + Math.random() * Math.random() * 11, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, k = 0.85 + Math.random() * 0.3;
      g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fillStyle = 'rgba(' + rgb.map((v) => Math.min(255, Math.round(v * k))).join(',') + ',0.82)'; g.fill(); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,0.55)'; g.stroke(); }
    const t = new THREE.CanvasTexture(cv); t.userData = { keep: true }; return t;
  }
  const FOAM = [['w', [236, 234, 222], 0.15, 0.6], ['g', [150, 176, 92], 0.02, 0.07], ['b', [168, 128, 82], 0.02, 0.07]];   /* [ช่อง, สี, ค่าเริ่มเห็น, ช่วงจนเต็ม] */
  function updateFoam(time, dt) {
    const c = window.__pond3dCfg || {}, F = FS, fm = c.foam, wet = F && S.scene && (c.water || 0) > 0.05; let G = S.foam;
    const want = FOAM.map(([k, , from, span]) => (wet && fm ? Math.round(Math.max(0, Math.min(1, ((fm[k] || 0) - from) / span)) * 22) : 0));
    if (!G) { if (!want.some((n) => n > 0)) return; G = S.foam = { sets: FOAM.map((f) => ({ tex: foamTex(f[1]), list: [] })) }; }
    if (!S.scene) return; dt = Math.min(0.5, Math.max(0, dt || 0)); const fade = Math.min(0.5, Math.max(0, time - (G.t || time))); G.t = time;   /* จางเข้า/ออกตามเวลาจริง แม้หยุดเกม */
    const ys = -MAXD + (c.water || 1), okAt = (x, z) => { const a = Math.round((x - F.x0) / F.cs), b = Math.round((z - F.z0) / F.cs); return a >= 0 && a < F.nx && b >= 0 && b < F.nz && F.mask[b * F.nx + a] === 1; };
    G.sets.forEach((set, s) => {
      while (set.list.length < want[s]) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: set.tex, transparent: true, depthWrite: false, opacity: 0 })), w = 2.5 + 3 * Math.random(); sp.scale.set(w, w * 0.6, 1); sp.renderOrder = 27; sp.visible = false; S.scene.add(sp); set.list.push({ sp, x: 0, z: 0, a: 0, on: false }); }
      for (let i = 0; i < set.list.length; i++) { const p = set.list[i], on = i < want[s];
        if (on && !p.on) { p.on = true; let n = 0; const edge = Math.random() < 0.8; for (let tr = 0; tr < 200; tr++) { const q = (Math.random() * F.N) | 0; if (!F.mask[q]) continue; n = q; const x = F.x0 + (q % F.nx) * F.cs, z = F.z0 + ((q / F.nx) | 0) * F.cs; if (!edge || !(okAt(x + 3, z) && okAt(x - 3, z) && okAt(x, z + 3) && okAt(x, z - 3))) break; }   /* ส่วนใหญ่เกิดชิดขอบ/มุมบ่อ */
          p.x = F.x0 + (n % F.nx) * F.cs; p.z = F.z0 + ((n / F.nx) | 0) * F.cs; }
        if (!p.on) continue; p.a += ((on ? 0.92 : 0) - p.a) * Math.min(1, fade * 0.8); if (!on && p.a < 0.02) { p.on = false; p.sp.visible = false; continue; }
        const ix = Math.round((p.x - F.x0) / F.cs), jz = Math.round((p.z - F.z0) / F.cs), n0 = Math.max(0, Math.min(F.nz - 1, jz)) * F.nx + Math.max(0, Math.min(F.nx - 1, ix));
        const vx = (c.windU || 0) * 0.03 + (F.u ? F.u[n0] || 0 : 0) + 0.015 * Math.sin(time * 0.3 + i + s), vz = (c.windV || 0) * 0.03 + (F.v ? F.v[n0] || 0 : 0) + 0.015 * Math.cos(time * 0.27 + i * 1.7 + s), nx = p.x + vx * dt, nz = p.z + vz * dt;
        if (okAt(nx, nz)) { p.x = nx; p.z = nz; } else if (okAt(nx, p.z)) p.x = nx; else if (okAt(p.x, nz)) p.z = nz;
        p.sp.position.set(p.x, ys + 0.3, p.z); p.sp.material.opacity = p.a; p.sp.visible = true; }
    });
  }
  // ระดับรายละเอียด (LOD) เครื่องตีน้ำ: มุมมองเฉียงวาดโมเดล 3 มิติของทุกเครื่อง (ล้อใบ+ฐาน+ใบพัด ~19 ชิ้นต่อเครื่อง) — เครื่องเจ้าของมี 88 เครื่อง = ~2,000 คำสั่งวาด/เฟรม (รายงาน perf: render ~70 ms) →
  // เครื่องที่ไกลกว่า LOD_R จากกล้องใช้ภาพแบนแทน (1 ชิ้น) ใกล้กว่าใช้โมเดลเหมือนเดิม ; โหมดอื่น (มองตรงบน/สำรวจ) ไม่เปลี่ยน
  const LOD_R = 38;
  function updateAerLod() {
    if (!S.aerLod || !R || !R.camera) return; const G = S.gh, L = S.aerLod, on = mode === 'top' && S.wprim && S.wprim.visible;
    if (G && S.wprim) { G.wprim.visible = S.wprim.visible; G.wdec.visible = S.wdec.visible; G.wlod.visible = !!on; }
    if (!L.length) return; const cp = R.camera.position, R2 = LOD_R * LOD_R;
    if (S.wlod) S.wlod.visible = !!on;
    for (let i = 0; i < L.length; i++) { const o = L[i]; if (!on) { o.g.visible = true; o.ld.visible = false; continue; } const dx = cp.x - o.x, dz = cp.z - o.z, dy = cp.y - (S.cfg ? -MAXD + (S.cfg.water || 1) : 0), far = dx * dx + dz * dz + dy * dy > R2; o.g.visible = !far; o.ld.visible = far; }
  }
  function shrimpSlots(pop, time, dt, cam) {
    const N = S.sp.length, local = mode === 'explore' || (cam.position.y - floorY(cam.position.x, cam.position.z)) < 14;
    if (!S._shSelT || time - S._shSelT > 0.8) {   // เลือกกุ้งที่จะวาดใหม่: ใกล้กล้อง (ความหนาแน่นจริง รัศมีตามจำนวนช่อง) หรือสุ่มกระจายทั้งบ่อ (มองจากสูง)
      S._shSelT = time; if (!pop.slotOf || pop.slotOf.length !== pop.n) { pop.slotOf = new Int32Array(pop.n).fill(-1); pop.stamp = new Uint32Array(pop.n); S._shStamp = 0; for (let k = 0; k < N; k++) S.sp[k].a = -1; }
      const st = ++S._shStamp, F = FS, area = Math.max(100, F ? F.mask.reduce((a, v) => a + (v ? 1 : 0), 0) * F.cs * F.cs : 2400), rho = (pop.ra || pop.alive) / area, cap = local ? N : Math.min(N, 3000), sel = []; let seen = 0;
      if (local) { const R = Math.min(70, Math.sqrt(cap * 0.92 / (Math.PI * Math.max(rho, 1e-4)))), R2 = R * R, cx = cam.position.x, cz = cam.position.z;
        for (let i = 0; i < pop.n; i++) { if (!pop.ok[i]) continue; const dx = pop.x[i] - cx, dz = pop.z[i] - cz; if (dx * dx + dz * dz > R2) continue; seen++; if (sel.length < cap) sel.push(i); else { const r = (Math.random() * seen) | 0; if (r < cap) sel[r] = i; } } }
      else { const stride = (pop.ra || pop.alive) / cap; let acc = 0, c2 = 0; for (let i = 0; i < pop.n && c2 < cap; i++) { if (!pop.ok[i]) continue; if (acc >= c2 * stride) { sel.push(i); c2++; } acc++; } }
      sel.forEach((a) => { pop.stamp[a] = st; });
      for (let k = 0; k < N; k++) { const s = S.sp[k]; if (s.a >= 0 && (!pop.ok[s.a] || pop.stamp[s.a] !== st)) { pop.slotOf[s.a] = -1; s.a = -1; } }
      let k = 0; for (let q = 0; q < sel.length; q++) { const a = sel[q]; if (pop.slotOf[a] >= 0) continue; while (k < N && S.sp[k].a >= 0) k++; if (k >= N) break; const s = S.sp[k]; s.a = a; pop.slotOf[a] = k; s.x = pop.x[a]; s.z = pop.z[a]; s.r = pop.hd[a]; s.v = 0; k++; }
    }
    const nw = waterN(-MAXD + (S.cfg ? S.cfg.water : 1)), camDist = mode === 'explore' ? 1.2 : orb.dist, minL = 0.004;   // ขนาดจริงเสมอ (มองจากสูงจะเห็นเล็กมาก — ใช้ปุ่มสุ่มตรวจแทน)
    for (let k = 0; k < N; k++) {
      const s = S.sp[k], a = s.a; if (a < 0 || !pop.ok[a]) { s.hide = true; s.a = -1; continue; }
      s.hide = false; s.ag = 1; { const surfY = -MAXD + (S.cfg ? S.cfg.water : 1), maxH = Math.max(0.03, surfY - floorY(s.x, s.z) - 0.06), yt = Math.min(pop.y ? pop.y[a] || 0 : 0, maxH); s.yh = s.yh == null ? yt : s.yh + (yt - s.yh) * Math.min(1, 2 * dt); }   // ความสูงจากพื้นตามความลึกรายตัวของโมเดล (ผิว/กลาง/พื้น)
      const stt = pop.st[a], len = shrimpLenM(pop.w[a]); s.disp = Math.max(len, minL);
      const target = stt === 2 ? 0 : pop.gut[a] < 0.5 ? 0.5 : 0.22;   // ตัวนิ่มไม่ขยับ • หิวหาอาหารเคลื่อนมาก • อิ่มพักเดินช้า
      s.tx = pop.x[a]; s.tz = pop.z[a]; const dx = s.tx - s.x, dz = s.tz - s.z, d = Math.hypot(dx, dz);
      if (d > 1.2) { const want = Math.atan2(dz, dx); s.r += Math.max(-1, Math.min(1, Math.atan2(Math.sin(want - s.r), Math.cos(want - s.r)))) * Math.min(1, 3 * dt); }   // ไปหาตำแหน่งจริงของกุ้ง
      else s.r += (Math.random() - 0.5) * 3 * dt;
      const v = target * (0.04 + 0.2 * Math.min(1, d / 6)) * Math.max(1, len / 0.1) ** 0.5; s.v += (v - s.v) * Math.min(1, 4 * dt); s.act += ((s.v > 0.03 ? Math.min(1, s.v / 0.2) : 0.02) - (s.act || 0)) * Math.min(1, 5 * dt); if (!(s.act >= 0)) s.act = 0;
      let nx = s.x + Math.cos(s.r) * s.v * dt, nz = s.z + Math.sin(s.r) * s.v * dt; if (nrm(nx, nz) > 0.93 * nw) { s.r += Math.PI * 0.7; nx = s.x; nz = s.z; } s.x = nx; s.z = nz;
      if (d > 8) { s.x = s.tx; s.z = s.tz; }   // ตามไม่ทัน (เวลาเกมเร็วมาก) วาร์ปไปตำแหน่งจริง
    }
  }
  function mo(i, time) {   // การเคลื่อนไหวของกุ้งตัวที่ i (จาก pond-fx.js ที่ Gemini เขียน; ไม่มีไฟล์ก็ใช้แบบส่ายเบาๆ)
    if (window.PondFX) { PondFX.shrimpMotion(i, time, MO); MO.dx *= 0.7; MO.dz *= 0.7; return MO; }
    const s = S.sp[i]; MO.dx = Math.sin(time * 0.3 + s.ph) * 0.3; MO.dz = Math.cos(time * 0.25 + s.ph) * 0.3; MO.dy = 0; MO.yaw = s.r + Math.sin(time * 0.4 + s.ph) * 0.4; MO.pitch = 0; return MO;
  }
  function addFx(fx, parent) { S.fx.push(fx); parent.add(fx.object); fx.object.traverse((m) => { if (m.material) S.clipped.push(m.material); }); }
  const cylBetween = (p1, p2, r, color) => {
    const dir = new THREE.Vector3().subVectors(p2, p1), len = dir.length();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), mkMat(new THREE.MeshLambertMaterial({ color })));
    mesh.position.copy(p1).addScaledVector(dir, 0.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()); return mesh;
  };

  // ===== ฟาร์มโดยรอบ ตามแผนผังของเจ้าของ: คลองโค้ง • บ่อพักน้ำ (ซ้าย) • บ่อเลี้ยง (กลาง) • บ่อน้ำทิ้ง (ขวา) • ถนน • ท่อ/ปั๊มที่เห็นน้ำไหล =====
  const F = { res: null, waste: null, canalPts: [], cw: 22, roadPts: [], rw: 8, x0: 0, x1: 0, z0: 0, z1: 0, cx: 0, cz: 0 };
  function mkBasin(cx, cz, len, wid, Pp) {
    const a = len / 2, b = wid / 2;
    return { cx, cz, a, b, P: Pp, ref: Math.sqrt(a * b), n(x, z) { return Math.pow(Math.pow(Math.abs(x - cx) / a, Pp) + Math.pow(Math.abs(z - cz) / b, Pp), 1 / Pp); } };
  }
  function profH(n, ref) {   // โปรไฟล์บ่อ/คัน ตามค่า n (เหมือน terrainY ของบ่อเลี้ยง)
    if (n <= 1) return -MAXD + 0.6 * n;
    const d = (n - 1) * ref;
    if (d < RAMP) return -2.4 + 2.8 * sstep(d / RAMP);
    if (d < RAMP + TOP) return 0.4;
    if (d < RAMP + TOP + OUT) return 0.4 - 1.0 * sstep((d - RAMP - TOP) / OUT);
    return -0.6;
  }
  function distPoly(pts, x, z) {
    let best = 1e9;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i].x, az = pts[i].z, bx = pts[i + 1].x - ax, bz = pts[i + 1].z - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1)));
      const dx = x - (ax + bx * t), dz = z - (az + bz * t), d = dx * dx + dz * dz; if (d < best) best = d;
    }
    return Math.sqrt(best);
  }
  function canalH(dl) {   // dl = ระยะจากขอบคลอง (ติดลบ = ในคลอง)
    if (dl <= 0) return -2.2;
    if (dl < 3) return -2.2 + 2.2 * sstep(dl / 3);
    if (dl < 6) return 0.0;
    if (dl < 9) return -0.6 * sstep((dl - 6) / 3);
    return -0.6;
  }
  function smoothPts(arr, n) { const c = new THREE.CatmullRomCurve3(arr.map((p) => new THREE.Vector3(p[0], 0, p[1]))); return c.getSpacedPoints(n); }
  function layoutFarm(resRai, p2) {
    F.p2 = null; if (p2 && p2.rai > 0) { const W2 = Math.sqrt(p2.rai * 1600 / 1.5); F.p2 = mkBasin(p2.x, p2.z, W2 * 1.5, W2, 5); }
    F.sw = !!(F.p2 && p2.sw);   /* กำลังจัดการบ่อ 2 : บ่อละเอียดอยู่ที่ (0,0) ส่วนฟาร์มทั้งหมด (ยึดบ่อ 1) เลื่อนไป (ox,oz) */
    const ox = F.sw ? p2.x : 0, oz = F.sw ? p2.z : 0;
    if (TR.cacheMap) TR.cacheMap = {};   /* ผังเปลี่ยน = เส้นทางรถที่จำไว้ใช้ไม่ได้ */
    const a = F.sw ? F.p2.a : A(), Wr = Math.sqrt((resRai || 7) * 1600 / 1.5), Lr = Wr * 1.5;
    F.res = mkBasin(ox - (a + 30 + Lr / 2), oz, Lr, Wr, 5);
    F.waste = mkBasin(ox + a + 70, oz + 6, 80, 56, 3);
    const rx = F.res.cx - ox, mv = (arr) => arr.map((p) => [p[0] + ox, p[1] + oz]);
    F.canalPts = smoothPts(mv([[rx - 300, 150], [rx - 210, 50], [rx - 150, -30], [rx - 95, -100], [rx, -112], [rx + 120, -140], [rx + 260, -195], [rx + 420, -260]]), 160);
    F.roadPts = smoothPts(mv([[rx - 130, 82], [rx - 20, 84], [0, 80], [a + 130, 74], [a + 330, 58]]), 90);
    F.x0 = F.res.cx - 330; F.x1 = F.waste.cx + F.waste.a + 150; F.z0 = oz - 340; F.z1 = oz + 170; F.cx = (F.x0 + F.x1) / 2 - 40; F.cz = (F.z0 + F.z1) / 2 + 20;
  }
  const asP2 = (fn) => { const l = L, w = WD; L = F.p2.a * 2; WD = F.p2.b * 2; try { return fn(); } finally { L = l; WD = w; } };   /* คิดรูปทรงบ่อ 2 ด้วยสูตรเดียวกับบ่อ 1 : สลับขนาดชั่วคราว */
  const p2Y = (x, z) => asP2(() => terrainY(x - F.p2.cx, z - F.p2.cz));   /* ความสูงพื้น/คันบ่อ 2 (พิกัดฟาร์ม) รวมพื้นลาดและหลุมจับ */
  function farmSample(x, z) {   // ความสูง + ระยะจากขอบสิ่งที่ใกล้ที่สุด (ใช้ระบายสีพื้น)
    let best = { h: -0.6, d: 99 };
    const take = (h, d) => { if (d < best.d) best = { h, d }; };
    const nc = nrm(x, z), dc = (nc - 1) * REF(); if (dc < 12) take(terrainY(x, z), dc);
    [F.res, F.waste, F.p2].forEach((bs) => { if (!bs) return; const n = bs.n(x, z), d = (n - 1) * bs.ref; if (d < 12) take(bs === F.p2 ? p2Y(x, z) : profH(n, bs.ref), d); });
    const dl = distPoly(F.canalPts, x, z) - F.cw / 2; if (dl < 9) take(canalH(dl), dl);
    return best;
  }
  function waterNb(bs, yw) {
    if (yw <= -2.4) return Math.max(0, (yw + MAXD) / 0.6);
    let lo = 0, hi = RAMP; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (-2.4 + 2.8 * sstep(m / RAMP) < yw) lo = m; else hi = m; }
    return 1 + ((lo + hi) / 2) / bs.ref;
  }
  function superPtsB(bs, n, cnt) {
    const pts = [];
    for (let i = 0; i < cnt; i++) { const t = i / cnt * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); pts.push(new THREE.Vector2(Math.sign(c) * Math.pow(Math.abs(c), 2 / bs.P) * bs.a * n, Math.sign(s) * Math.pow(Math.abs(s), 2 / bs.P) * bs.b * n)); }
    return pts;
  }
  function ribbon(pts, width, y, uvLen) {   // y = ตัวเลข (ราบ) หรือฟังก์ชัน (จุด) → ความสูงต่อจุด   // แถบพื้นราบตามเส้นทาง (คลอง/ถนน) พร้อม UV ตามความยาว
    const pos = [], uv = [], nor = [], idx = []; let acc = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], r = pts[Math.max(i - 1, 0)];
      let tx = q.x - r.x, tz = q.z - r.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl; const nx = -tz, nz = tx;
      if (i > 0) acc += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      const yy = typeof y === 'function' ? y(p) : y; pos.push(p.x + nx * width / 2, yy, p.z + nz * width / 2, p.x - nx * width / 2, yy, p.z - nz * width / 2); uv.push(0, acc / uvLen, 1, acc / uvLen); nor.push(0, 1, 0, 0, 1, 0);
      if (i < pts.length - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
  }
  function newWaterMat() {
    const m = window.PondWater ? PondWater.createMaterial({ color: 0x2aa0d8, opacity: 0.55 }) : new THREE.MeshBasicMaterial({ color: 0x2aa0d8, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
    S.waterMats.push(m); return m;
  }
  function basinWater(bs, lv) {
    const yw = -MAXD + lv, nw = waterNb(bs, yw), eg = new THREE.ExtrudeGeometry(new THREE.Shape(superPtsB(bs, nw, 160)), { depth: lv, bevelEnabled: false, curveSegments: 1 }); eg.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(eg, newWaterMat()); m.position.set(bs.cx, -MAXD, bs.cz); return m;
  }
  // ท่อที่เห็นน้ำไหล: ปกติเป็นโลหะเทา ตอนมีการสูบ/ระบาย จะมีแถบน้ำสีฟ้าวิ่งตามท่อ
  function flowPipe(p1, p2, r, key, tint) {
    const dir = new THREE.Vector3().subVectors(p2, p1), len = dir.length();
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uLen: { value: len }, uDim: { value: 1 }, uTint: { value: tint || new THREE.Vector3(0.30, 0.78, 1.0) } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN; void main() { vUv = uv; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uTime; uniform float uOn; uniform float uLen; uniform float uDim; uniform vec3 uTint; varying vec2 vUv; varying vec3 vN; void main() { float sh = 0.55 + 0.45 * max(dot(normalize(vN), normalize(vec3(0.4, 0.8, 0.5))), 0.0); vec3 base = vec3(0.60, 0.65, 0.70) * sh; float band = smoothstep(0.55, 1.0, sin(vUv.y * uLen * 0.9 - uTime * 7.0) * 0.5 + 0.5); vec3 col = mix(base, uTint, band * 0.6 * uOn); gl_FragColor = vec4(col * uDim, 1.0); }' });
    S.pipeMats.push({ mat, key });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), mat);
    mesh.position.copy(p1).addScaledVector(dir, 0.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()); return mesh;
  }
  function pumpSprite(name, x, y, z, size, ratio) {
    const m = new THREE.SpriteMaterial({ map: img(name), transparent: true, alphaTest: 0.06 }); S.dimMats.push(m);
    const sp = new THREE.Sprite(m); sp.center.set(0.5, 0); sp.scale.set(size, size * ratio, 1); sp.position.set(x, y, z); return sp;
  }

  // ---------- ส่วนที่ไม่เปลี่ยนตามระดับน้ำ: ภูมิประเทศ คันบ่อ ท่อ ถัง ท่อระบาย แท่น ----------
  function buildStatic(cfg) {
    if (!R) {
      const renderer = new THREE.WebGLRenderer({ canvas: $('pond3dCanvas'), antialias: true });
      try { const m = localStorage.getItem('p3q'); if (m === 'auto' || m === 'sharp' || m === 'smooth') qMode = m; } catch (e) { /* ข้าม */ }   // โหมดภาพที่ผู้เล่นเลือกไว้ (อัตโนมัติ/คมสุด/ลื่นสุด)
      let pr0 = Math.min(window.devicePixelRatio || 1, 2); if (qMode === 'smooth') pr0 = SMOOTH_PR; else if (qMode === 'auto') { try { const sv = JSON.parse(localStorage.getItem('p3pr') || 'null'); if (sv && sv.v >= 0.5 && sv.v < pr0 && Date.now() - sv.t < 3 * 86400e3) pr0 = sv.v; /* ใช้ค่าที่เคยลดไว้ไม่เกิน 3 วัน */ } catch (e) { /* ข้าม */ } }   // ถ้าเครื่องนี้เคยวาดไม่ทัน จะเริ่มที่ความละเอียดที่ลดไว้แล้ว
      renderer.setPixelRatio(pr0); renderer.localClippingEnabled = true;
      R = { renderer, camera: new THREE.PerspectiveCamera(50, 2, 0.1, 1800) };
    }
    if (S) { disposeObj(S.scene); S = null; }
    WD = Math.sqrt(cfg.rai * 1600 / 1.5); L = WD * 1.5; layoutFarm(cfg.resRai, cfg.pond2); if (FS && FS.gk !== cfg.rai + '|' + cfg.resRai) FS = null;   // ขนาดบ่อเปลี่ยนเท่านั้นถึงรีเซ็ตสถานะก้นบ่อ/กระแสน้ำ
    const scene = new THREE.Scene(), group = new THREE.Group(); scene.add(group);
    S = { scene, group, clip: new THREE.Plane(new THREE.Vector3(0, 0, -1), 0), clipped: [], cfg, water: null, wheels: [], shrimp: null, sp: [], dust: null, stream: null, splash: null, waterCut: null, hasWater: false, dummy: new THREE.Object3D(), dummy2: new THREE.Object3D(), prim: new THREE.Group(), decals: new THREE.Group(), primTall: new THREE.Group(), decalsTall: new THREE.Group(), decalSets: [], explSet: null, fx: [], dimMats: [], waterMats: [], pipeMats: [], env: null, sky: null, amb: null, sun: null, dim: 1, wprim: null, wdec: null };
    group.add(S.prim, S.decals, S.primTall, S.decalsTall); S.pumpG = new THREE.Group(); group.add(S.pumpG);   // S.pumpG = โมเดล 3 มิติเครื่องสูบจับกุ้ง (โชว์ทุกมุมมอง รวมมองจากบนตรงๆ)
    S.amb = new THREE.AmbientLight(0xfff3e2, 0.72); scene.add(S.amb);
    const sun = new THREE.DirectionalLight(0xffe9cc, 0.62); sun.position.set(30, 70, 40); scene.add(sun); S.sun = sun;

    // ภูมิประเทศ (พื้นบ่อ + ลาดคัน + หลังคัน + พื้นนอก) ใช้สีตามโซน
    const W = L + 2 * (RAMP + TOP + OUT + MARGIN), D = WD + 2 * (RAMP + TOP + OUT + MARGIN);
    const g = new THREE.PlaneGeometry(W, D, Math.min(260, Math.round(W / 0.5)), Math.min(260, Math.round(D / 0.5))); g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position, wAttr = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i); let n = nrm(x, z), d = (n - 1) * REF(), hy = null;       // d = ระยะจากขอบบ่อ (ม.) ติดลบ = ในบ่อ
      if (F.p2) { const n2 = F.p2.n(x, z), d2 = (n2 - 1) * F.p2.ref; if (d2 < d) { hy = p2Y(x, z); n = n2; d = d2; } }   /* พื้นละเอียดของบ่อ 1 ยื่นไปถึงบ่อ 2 : ใช้รูปทรงบ่อ 2 ไม่ให้แผ่นพื้นคลุมทับ */
      pos.setY(i, (hy != null ? hy : terrainY(x, z)) + (n <= 1 && !cfg.pe ? Math.sin(x * 1.7) * Math.cos(z * 2.1) * 0.04 : 0));
      const toSand = sstep((d + 0.8) / 1.6), toGrass = sstep((d - (RAMP + TOP + 0.5)) / 3.0);
      wAttr[i * 4] = 1 - toSand; wAttr[i * 4 + 1] = toSand * (1 - toGrass); wAttr[i * 4 + 2] = toGrass;
      // เงา/ความชื้น: ขอบน้ำในบ่อเข้มขึ้น (ดินเปียก) • ลาดคันไล่แสงจากล่างขึ้นบน • หลังคันสว่าง
      let sh = 1; if (d < 0) sh = 1 - 0.28 * sstep((d + 6) / 6); else if (d < RAMP) sh = 0.72 + 0.28 * sstep(d / RAMP); else if (d > RAMP + TOP) sh = 1 - 0.08 * sstep((d - RAMP - TOP) / OUT);
      if (n <= 1) sh *= 1 - 0.45 * pitShape(Math.hypot(x, z), 0.9, 3.8);   // หลุมกลางบ่อ (เจ้าของส่งภาพจริง 2026-12-21)
      wAttr[i * 4 + 3] = sh;
    }
    g.setAttribute('aW', new THREE.BufferAttribute(wAttr, 4)); g.computeVertexNormals();
    const groundMat = (pe) => {   /* วัสดุพื้นดิน/ทราย/หญ้า แบบไม่เห็นรอยต่อ ; pe = พื้นบ่อปูผ้า */
    const tF = pe ? tex('tex-floor-pe.jpg', 6) : tex('tex-floor-mud2.jpg', 5), tS = tex('tex-dike-sand2.jpg', 6), tG = tex('tex-ground-grass2.jpg', 9);
    const tmat = mkMat(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }));
    tmat.onBeforeCompile = (sh) => {
      sh.uniforms.tF = { value: tF }; sh.uniforms.tS = { value: tS }; sh.uniforms.tG = { value: tG }; sh.uniforms.rep = { value: new THREE.Vector3(1 / (pe ? 6 : 5), 1 / 6, 1 / 9) };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aW;\nvarying vec4 vW;\nvarying vec2 vXZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = aW; vXZ = position.xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vW;\nvarying vec2 vXZ;\nuniform sampler2D tF; uniform sampler2D tS; uniform sampler2D tG; uniform vec3 rep;')
        .replace('#include <map_fragment>', `
          mat2 R2 = mat2(0.8, -0.6, 0.6, 0.8);
          vec3 cf = mix(texture2D(tF, vXZ * rep.x).rgb, texture2D(tF, R2 * vXZ * rep.x * 0.21 + vec2(0.37, 0.11)).rgb, 0.5);
          vec3 cs = mix(texture2D(tS, vXZ * rep.y).rgb, texture2D(tS, R2 * vXZ * rep.y * 0.19 + vec2(0.52, 0.27)).rgb, 0.5);
          vec3 cg = mix(texture2D(tG, vXZ * rep.z).rgb, texture2D(tG, R2 * vXZ * rep.z * 0.23 + vec2(0.71, 0.43)).rgb, 0.5);
          diffuseColor.rgb *= (cf * vW.x + cs * vW.y + cg * vW.z) * vW.w;`);
    };
    return tmat;
    };
    const tmat = groundMat(cfg.pe);
    group.add(new THREE.Mesh(g, tmat));
    const addCone = (ox, oz, yAt) => {   // หลุมกลางบ่อ: กรวยปูสีเข้มมีขอบปาก Ø8 ม. แนบตามพื้น (เจ้าของส่งภาพจริง 2026-12-21)
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const q = cv.getContext('2d'), gr = q.createRadialGradient(128, 128, 0, 128, 128, 126);
      gr.addColorStop(0, 'rgba(15,12,8,0.9)'); gr.addColorStop(0.3, 'rgba(30,26,18,0.8)'); gr.addColorStop(0.88, 'rgba(70,58,40,0.55)'); gr.addColorStop(0.93, 'rgba(225,205,160,0.75)'); gr.addColorStop(1, 'rgba(225,205,160,0)');
      q.fillStyle = gr; q.fillRect(0, 0, 256, 256);
      const cg = new THREE.PlaneGeometry(8.4, 8.4, 32, 32); cg.rotateX(-Math.PI / 2); const cp = cg.attributes.position; for (let i = 0; i < cp.count; i++) cp.setY(i, yAt(cp.getX(i), cp.getZ(i)) + 0.1);
      const cone = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false })); cone.renderOrder = 4.5; cone.position.set(ox, 0, oz); group.add(cone);
    };
    addCone(0, 0, floorY);
    { // ภูมิประเทศหยาบทั้งฟาร์ม (เซลล์ 2.5 ม.) ต่ำกว่าพื้นละเอียด 3 ซม. ให้พื้นละเอียดของบ่อเลี้ยงเด่นกว่า
      const cw = F.x1 - F.x0, cd = F.z1 - F.z0, gc = new THREE.PlaneGeometry(cw, cd, Math.ceil(cw / 2.5), Math.ceil(cd / 2.5)); gc.rotateX(-Math.PI / 2); gc.translate((F.x0 + F.x1) / 2, 0, (F.z0 + F.z1) / 2);
      const pc = gc.attributes.position, wc = new Float32Array(pc.count * 4);
      for (let i = 0; i < pc.count; i++) {
        const x = pc.getX(i), z = pc.getZ(i), sm = farmSample(x, z), d = sm.d; let low = 0.03; if (F.p2) { const d2 = (F.p2.n(x, z) - 1) * F.p2.ref; if (d2 < RAMP) low += 0.6 * Math.min(1, (RAMP - d2) / 1.5); }   /* พื้นหยาบใต้ผิวบ่อ 2 กดลงกันทะลุ */
        pc.setY(i, sm.h - low);
        const toSand = sstep((d + 0.8) / 1.6), toGrass = sstep((d - (RAMP + TOP + 0.5)) / 3.0);
        wc[i * 4] = 1 - toSand; wc[i * 4 + 1] = toSand * (1 - toGrass); wc[i * 4 + 2] = toGrass;
        let sh = 1; if (d < 0) sh = 1 - 0.28 * sstep((d + 6) / 6); else if (d < RAMP) sh = 0.72 + 0.28 * sstep(d / RAMP); else if (d > RAMP + TOP) sh = 1 - 0.08 * sstep((d - RAMP - TOP) / OUT);
        wc[i * 4 + 3] = sh;
      }
      gc.setAttribute('aW', new THREE.BufferAttribute(wc, 4)); gc.computeVertexNormals(); const gcm = new THREE.Mesh(gc, tmat); gcm.userData.farm = true; group.add(gcm);
      // ถนนเข้าฟาร์ม (ภาพพื้นผิวถนนจาก Gemini วนซ้ำตามความยาว)
      const rt = loadAsset('tex-road.jpg'); rt.wrapS = rt.wrapT = THREE.RepeatWrapping; rt.anisotropy = 4;
      const road = new THREE.Mesh(ribbon(F.roadPts, F.rw, -0.55, F.rw), new THREE.MeshLambertMaterial({ map: rt, side: THREE.DoubleSide })); road.userData.farm = true; group.add(road);
      { // ถนนเข้าบ่อเลี้ยง + ถนนรอบบ่อบนสันคัน (เจ้าของสั่ง 2026-12-10: รถขนส่งต้องวิ่งบนถนน) — เส้นทางเดียวกับที่รถขนส่งใช้ (trRoadIn / trRingPt)
        const hy = (p) => Math.max(groundY(p.x, p.z), groundY(p.x + 1.8, p.z), groundY(p.x - 1.8, p.z), groundY(p.x, p.z + 1.8), groundY(p.x, p.z - 1.8)) + 0.09, rm = new THREE.MeshLambertMaterial({ map: rt, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        const e0 = baseRing(TR.TH0); let bi = 0, bd = 1e9; F.roadPts.forEach((p, i) => { const d = Math.hypot(p.x - e0.x, p.z - e0.z); if (d < bd) { bd = d; bi = i; } });
        const alen = Math.hypot(e0.x - F.roadPts[bi].x, e0.z - F.roadPts[bi].z) || 1, u0 = -1.2 / alen, u1 = 1 + 1.8 / alen, acc = []; for (let i = 0; i <= 32; i++) { const u = u0 + (u1 - u0) * i / 32; acc.push({ x: F.roadPts[bi].x + (e0.x - F.roadPts[bi].x) * u, z: F.roadPts[bi].z + (e0.z - F.roadPts[bi].z) * u }); }
        const ringPts = []; for (let i = 0; i <= 160; i++) ringPts.push(trRingPt(TR.TH0 + (i / 160) * 2 * Math.PI));
        [acc, ringPts].forEach((pts) => { const m = new THREE.Mesh(ribbon(pts, 3.6, hy, 3.6), rm); m.userData.farm = true; group.add(m); });
        if (F.p2 && cfg.pond2) {   /* ผิวบ่อ 2 ตามชนิดที่เลือก : ดิน หรือ ปูผ้า PE (คลุมพื้น+ลาดคันถึงขอบบน) */
          const NR = 90, NT = 360, top = 1 + (RAMP + 0.8) / F.p2.ref, unit = superPtsB(F.p2, 1, NT), pos = [], w4 = [], idx = [];
          for (let r = 0; r <= NR; r++) { const n = top * r / NR, d = (n - 1) * F.p2.ref; for (let t = 0; t <= NT; t++) { const q = unit[t % NT], x = F.p2.cx + q.x * n, z = F.p2.cz + q.y * n, toSand = sstep((d + 0.8) / 1.6); pos.push(x, p2Y(x, z) + 0.07, z); let sh = d < 0 ? 1 - 0.28 * sstep((d + 6) / 6) : 0.72 + 0.28 * sstep(d / RAMP); if (n <= 1) sh *= 1 - 0.45 * pitShape(Math.hypot(x - F.p2.cx, z - F.p2.cz), 0.9, 3.8); w4.push(1 - toSand, toSand, 0, sh); } }
          for (let r = 0; r < NR; r++) for (let t = 0; t < NT; t++) { const a0 = r * (NT + 1) + t, b0 = a0 + NT + 1; idx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0); }
          const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('aW', new THREE.Float32BufferAttribute(w4, 4)); bg.setIndex(idx); bg.computeVertexNormals();
          const bed = new THREE.Mesh(bg, groundMat(cfg.pond2.pe)); bed.userData.farm = true; group.add(bed);
          { // โครงสร้างประจำบ่อเหมือนบ่อ 1 : หลุมกลาง + ท่อระบาย + ถังสีฟ้า 2 ใบ
            const cx = F.p2.cx, cz = F.p2.cz, dy2 = p2Y(cx, cz), txp = cx - asP2(() => dxAt(RAMP + 1.2));
            addCone(cx, cz, (x, z) => p2Y(x + cx, z + cz) + 0.04);
            const put = (geo, color, x, y, z, parent) => { const m = new THREE.Mesh(geo, mkMat(new THREE.MeshLambertMaterial({ color }))); m.position.set(x, y, z); parent.add(m); };
            put(new THREE.CylinderGeometry(1.8, 1.8, 0.14, 24), 0x2c3237, cx, dy2 + 0.06, cz, S.prim); put(new THREE.CylinderGeometry(0.55, 0.55, 0.9, 16), 0xc7ced3, cx, dy2 + 0.5, cz, S.prim);
            put(new THREE.CylinderGeometry(2.3, 2.3, 2.3, 28), 0x2f6fe0, txp, 1.55, cz, S.primTall); put(new THREE.CylinderGeometry(2.0, 2.0, 0.25, 28), 0x3f80f0, txp, 2.8, cz, S.primTall);
            put(new THREE.CylinderGeometry(1.15, 1.15, 1.3, 24), 0x2f6fe0, txp, 1.05, cz + 7, S.primTall); put(new THREE.CylinderGeometry(1.0, 1.0, 0.18, 24), 0x3f80f0, txp, 1.78, cz + 7, S.primTall);
            decal('eq-drain.png', 1.2, 1.2, cx, dy2 + 1.0, cz, 0, S.decals);
            decal('eq-tank.png', 5.0, 5.0 * 502 / 482, txp, 3.1, cz, 0, S.decalsTall); shadowDecal('eq-tank.png', 5.0, 5.0 * 502 / 482, txp - 1.4, 0.47, cz - 1.1, 0, S.decals, 0.32);
            decal('eq-tank.png', 2.5, 2.5 * 502 / 482, txp, 1.7, cz + 7, 0, S.decalsTall); shadowDecal('eq-tank.png', 2.5, 2.5 * 502 / 482, txp - 0.7, 0.47, cz + 6.45, 0, S.decals, 0.32);
          }
        }
        if (F.p2) {   /* บ่อ 2 : ถนนรอบบ่อ + ทางเชื่อมเส้นที่สั้นที่สุดไปถนนเดิมโดยไม่ข้ามน้ำ */
          const ring2 = []; for (let i = 0; i <= 120; i++) { const th = i / 120 * 2 * Math.PI, c = Math.cos(th), sn = Math.sin(th), want = 1 + 6.5 / F.p2.ref; let lo = 0, hi = 500; for (let j = 0; j < 30; j++) { const m = (lo + hi) / 2; if (F.p2.n(F.p2.cx + m * c, F.p2.cz + m * sn) < want) lo = m; else hi = m; } ring2.push({ x: F.p2.cx + lo * c, z: F.p2.cz + lo * sn }); }
          const wet = (x, z) => nrm(x, z) < 1.04 || F.res.n(x, z) < 1.03 || F.waste.n(x, z) < 1.03 || F.p2.n(x, z) < 1.03 || distPoly(F.canalPts, x, z) < F.cw / 2 + 2;
          let link = null, ld = 1e9; ring2.forEach((a0, i) => { if (i % 4) return; (F.sw ? ringPts : ringPts.concat(F.roadPts)).forEach((b0) => { const d = Math.hypot(a0.x - b0.x, a0.z - b0.z); if (d >= ld) return; for (let k = 1; k < 20; k++) if (wet(a0.x + (b0.x - a0.x) * k / 20, a0.z + (b0.z - a0.z) * k / 20)) return; link = [a0, b0]; ld = d; }); });
          F.link = link; const lines = [ring2]; if (link) { const pts = []; for (let i = 0; i <= 40; i++) pts.push({ x: link[0].x + (link[1].x - link[0].x) * i / 40, z: link[0].z + (link[1].z - link[0].z) * i / 40 }); lines.push(pts); }
          lines.forEach((pts) => { const m = new THREE.Mesh(ribbon(pts, 3.6, hy, 3.6), rm); m.userData.farm = true; group.add(m); }); } }
      // โรงคัดกุ้ง (เจ้าของสั่ง 2026-12-17): ริมถนนเข้าบ่อเลี้ยง ฝั่งขวา กึ่งกลางทางไปถนนใหญ่ หันหน้าไปทางถนนใหญ่ — โมเดล 3 มิติ sorting-shed.glb (Hunyuan3D) แสดงให้ทุกคนเห็นในมุมมองทั้งฟาร์ม
      if (THREE.GLTFLoader) fetch('/sim-assets/sorting-shed.glb', { method: 'HEAD' }).then((rs) => { if (!rs.ok) return; new THREE.GLTFLoader().load('/sim-assets/sorting-shed.glb', (gl) => {
        const e0 = baseRing(TR.TH0); let bi = 0, bd = 1e9; F.roadPts.forEach((p, i) => { const d = Math.hypot(p.x - e0.x, p.z - e0.z); if (d < bd) { bd = d; bi = i; } });
        const rp = F.roadPts[bi], ux = rp.x - e0.x, uz = rp.z - e0.z, len = Math.hypot(ux, uz) || 1, dx = ux / len, dz = uz / len, SW = (typeof window.__shedW === 'number' ? window.__shedW : 16), side = 1.8 + SW / 2 + 2.5;
        const cx = e0.x + dx * len * 0.62 + dz * side, cz = e0.z + dz * len * 0.62 - dx * side;
        const md = gl.scene; md.traverse((o) => { if (o.isMesh && o.material) { const m0 = o.material; o.material = new THREE.MeshLambertMaterial({ map: m0.map || null, color: m0.color ? m0.color.clone() : 0xcccccc, transparent: !!m0.transparent, opacity: m0.opacity == null ? 1 : m0.opacity, alphaTest: m0.alphaTest || 0, side: m0.side, emissive: 0x2a2a2a, emissiveMap: m0.map || null }); } });
        const bx = new THREE.Box3().setFromObject(md), sz = bx.getSize(new THREE.Vector3()), k = SW / Math.max(sz.x, sz.z), holder = new THREE.Group(); md.position.set(-(bx.min.x + bx.max.x) / 2, -bx.min.y, -(bx.min.z + bx.max.z) / 2); holder.add(md); holder.scale.setScalar(k);
        holder.position.set(cx, groundY(cx, cz) - 0.05, cz); holder.rotation.y = Math.atan2(dx, dz) + (typeof window.__shedRot === 'number' ? window.__shedRot : 0);   // หน้าโมเดล (+z) หันไปทางถนนใหญ่
        holder.userData.farm = true; group.add(holder); window.__shedInfo = { cx, cz, k, size: [sz.x * k, sz.y * k, sz.z * k] };
        // ป้ายหน้าโรงคัด: ชื่อฟาร์ม + รูปโปรไฟล์ของเจ้าของ (เจ้าของสั่ง 2026-12-17) — วาดลง canvas แล้วแปะบนแผ่นที่คานหน้าหลังคา
        const SZ_ = window.__shedInfo.size; S.shedBox = { cx, cz, th: holder.rotation.y, hx: SZ_[0] / 2 + 1.2, hz: SZ_[2] / 2 + 1.0 }; (S.bldObj || (S.bldObj = {})).shed = { holder, size: SZ_ }; S.entryRoad = { a: e0, b: F.roadPts[bi] };
          { // ไฟโรงคัด (สวิตช์แยกของโรง — แตะที่โรงเพื่อเปิด/ปิด): แสงอุ่นบนพื้นใต้หลังคา + หลอดเรืองแสง ; กล่องแตะครอบโรง
            const G = lampGlow(), gh = new THREE.Group(); gh.position.copy(holder.position); gh.rotation.y = holder.rotation.y; gh.visible = false;
            const fl = new THREE.Mesh(new THREE.PlaneGeometry(SZ_[0] * 1.05, SZ_[2] * 1.05).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: G.pool, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); fl.position.y = 0.35; fl.renderOrder = 5; gh.add(fl);
            [-0.25, 0.25].forEach((ox) => { const hd = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.head, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); hd.scale.set(5, 5, 1); hd.position.set(SZ_[0] * ox, SZ_[1] * 0.5, 0); hd.renderOrder = 44; gh.add(hd); });
            group.add(gh); S.shedGlow = gh; S.bldObj.shed.gh = gh;
            const sp = new THREE.Mesh(new THREE.BoxGeometry(SZ_[0] * 1.1, SZ_[1], SZ_[2] * 1.1), new THREE.MeshBasicMaterial({ visible: false })); sp.position.set(0, SZ_[1] / 2, 0); gh.add(sp); S.shedPick = sp; } { const SZ = SZ_, cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
          const sg = new THREE.Group(); sg.position.copy(holder.position); sg.rotation.y = holder.rotation.y; sg.userData.farm = true; group.add(sg); S.bldObj.shed.sg = sg;
          const bw = typeof window.__signW === 'number' ? window.__signW : 10.5, bh = bw / 4, mesh = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false })); mesh.position.set(0, (typeof window.__signY === 'number' ? window.__signY : SZ[1] * 0.78), SZ[2] / 2 + (typeof window.__signZ === 'number' ? window.__signZ : 0.35)); mesh.renderOrder = 7; sg.add(mesh);
          let key = '', img = null, last = 0;
          const paint = (nm) => { const g = cv.getContext('2d'); g.clearRect(0, 0, 1024, 256); g.fillStyle = 'rgba(12,24,52,.94)'; g.beginPath(); if (g.roundRect) g.roundRect(6, 6, 1012, 244, 36); else g.rect(6, 6, 1012, 244); g.fill(); g.lineWidth = 10; g.strokeStyle = '#ffb454'; g.stroke();
            g.save(); g.beginPath(); g.arc(138, 128, 96, 0, 6.283); g.closePath(); g.clip(); if (img && img.complete && img.naturalWidth) g.drawImage(img, 42, 32, 192, 192); else { g.fillStyle = '#2a3f78'; g.fillRect(42, 32, 192, 192); g.fillStyle = '#9fb3e8'; g.font = '110px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('👤', 138, 136); } g.restore(); g.beginPath(); g.arc(138, 128, 96, 0, 6.283); g.lineWidth = 8; g.strokeStyle = '#ffb454'; g.stroke();
            let px = 96; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; do { g.font = '800 ' + px + 'px sans-serif'; px -= 4; } while (g.measureText(nm).width > 720 && px > 30); g.fillText(nm, 262, 132); tex.needsUpdate = true; };
          S.shedSign = () => { const now = performance.now(); if (now - last < 1000) return; last = now; const inf = window.__farmSignInfo ? window.__farmSignInfo() : { name: '', pic: '' }, k2 = inf.name + '|' + inf.pic; if (k2 === key) return; key = k2; img = null; paint(inf.name || 'ฟาร์มกุ้ง'); if (inf.pic) { const im = new Image(); im.onload = () => { img = im; paint(inf.name || 'ฟาร์มกุ้ง'); }; im.src = inf.pic; } }; }
        // โกดังอาหารกุ้ง (เจ้าของสั่ง 2026-12-18): ฝั่งซ้ายของถนนเข้าบ่อ (ตรงข้ามโรงคัด) หันหน้าไปทางถนนใหญ่ — feed-warehouse.glb ; แตะโกดัง = เปิดหน้าต่างอาหารกุ้ง (window.__onWarehouseTap)
        new THREE.GLTFLoader().load('/sim-assets/feed-warehouse.glb', (gw) => {
          const WW = (typeof window.__whW === 'number' ? window.__whW : 17), wside = 1.8 + WW / 2 + 2.5, wcx = e0.x + dx * len * 0.62 - dz * wside, wcz = e0.z + dz * len * 0.62 + dx * wside;
          const wm = gw.scene; wm.traverse((o) => { if (o.isMesh && o.material) { const m0 = o.material; o.material = new THREE.MeshLambertMaterial({ map: m0.map || null, color: m0.color ? m0.color.clone() : 0xcccccc, transparent: !!m0.transparent, opacity: m0.opacity == null ? 1 : m0.opacity, alphaTest: m0.alphaTest || 0, side: m0.side, emissive: 0x2a2a2a, emissiveMap: m0.map || null }); } });
          const wb = new THREE.Box3().setFromObject(wm), wz_ = wb.getSize(new THREE.Vector3()), wk = WW / Math.max(wz_.x, wz_.z), wh = new THREE.Group(); wm.position.set(-(wb.min.x + wb.max.x) / 2, -wb.min.y, -(wb.min.z + wb.max.z) / 2); wh.add(wm); wh.scale.setScalar(wk);
          wh.position.set(wcx, groundY(wcx, wcz) - 0.05, wcz); wh.rotation.y = Math.atan2(dx, dz) + (typeof window.__whRot === 'number' ? window.__whRot : 0); wh.userData.farm = true; group.add(wh);
          const WS = [wz_.x * wk, wz_.y * wk, wz_.z * wk]; window.__whInfo = { cx: wcx, cz: wcz, size: WS }; (S.bldObj || (S.bldObj = {})).wh = { holder: wh, size: WS }; {   // ป้ายข้อความเล็กๆ บนหลังคาโกดัง (เจ้าของสั่ง 2026-12-19) — แปะเอียงตามความลาดหลังคาฝั่งหน้า ; ปรับได้ด้วย window.__whSign = { y, z, a(องศาหลังคา), w }
            const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; { const g = cv.getContext('2d'); g.fillStyle = 'rgba(12,24,52,.9)'; g.beginPath(); if (g.roundRect) g.roundRect(4, 4, 504, 120, 28); else g.rect(4, 4, 504, 120); g.fill(); g.lineWidth = 6; g.strokeStyle = '#ffb454'; g.stroke(); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; let px = 64; do { g.font = '800 ' + px + 'px sans-serif'; px -= 4; } while (g.measureText('📦 โกดังอาหารกุ้ง').width > 460 && px > 20); g.fillText('📦 โกดังอาหารกุ้ง', 256, 68); }
            const tx = new THREE.CanvasTexture(cv); tx.anisotropy = 4; const O = window.__whSign || {}, sw = O.w || 6.4, th = (O.a != null ? O.a : 24) * Math.PI / 180, sy = O.y != null ? O.y : WS[1] * 0.80, sz = O.z != null ? O.z : WS[2] * 0.18;
            const sgw = new THREE.Group(); sgw.position.copy(wh.position); sgw.rotation.y = wh.rotation.y; sgw.userData.farm = true; group.add(sgw);
            const sm = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw / 4), new THREE.MeshBasicMaterial({ map: tx, transparent: true, side: THREE.DoubleSide, depthWrite: false })); sm.rotation.x = -(Math.PI / 2 - th); sm.position.set(0, sy, sz); sm.renderOrder = 7; sgw.add(sm);
            try {   // วางตามผิวหลังคาจริง: ยิงรังสีลงจากด้านบนที่ตำแหน่งหน้าโกดัง แล้วหันป้ายตามเส้นตั้งฉากของหลังคา (ไม่ต้องเดาความลาด)
              wh.updateMatrixWorld(true); const rc = new THREE.Raycaster(), ang = wh.rotation.y, ca = Math.cos(ang), sa = Math.sin(ang), lz = O.z != null ? O.z : WS[2] * 0.2, ox = wh.position.x + lz * sa, oz = wh.position.z + lz * ca;
              rc.set(new THREE.Vector3(ox, wh.position.y + WS[1] + 6, oz), new THREE.Vector3(0, -1, 0)); const hit = rc.intersectObject(wm, true)[0];
              if (hit && hit.face) { const nrmW = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize(); if (nrmW.y < 0) nrmW.negate(); const lp = hit.point.clone().sub(wh.position), inv = -ang, c2 = Math.cos(inv), s2 = Math.sin(inv), rot = (v) => new THREE.Vector3(v.x * c2 + v.z * s2, v.y, -v.x * s2 + v.z * c2), ln = rot(nrmW), pp = rot(lp).addScaledVector(ln, 0.18);
                sm.rotation.set(0, 0, 0); sm.position.copy(pp); sm.up.set(0, 1, 0); sgw.updateMatrixWorld(true); sm.lookAt(sgw.localToWorld(pp.clone().add(ln))); } } catch (e2) { /* ใช้ตำแหน่งเดา */ } S.bldObj.wh.sg = sgw; S.whSign = sm; }

          const wp = new THREE.Mesh(new THREE.BoxGeometry(WS[0] * 1.05 / wk, WS[1] / wk, WS[2] * 1.05 / wk), new THREE.MeshBasicMaterial({ visible: false })); wp.position.set(0, WS[1] / 2 / wk, 0);   // (กล่องอยู่ใต้กลุ่มที่ถูกสเกล wk → หารด้วย wk ไม่งั้นใหญ่เกินจนกล้องอยู่ข้างใน แตะไม่โดน)
           wh.add(wp); S.whPick = wp;
        }, undefined, () => { /* ข้าม */ });
        // รถกระบะใช้งานในฟาร์ม จอดหน้าโรงคัด (เจ้าของสั่ง 2026-12-17) — farm-truck.glb (Hunyuan3D) จอดขนานถนนใหญ่ ระหว่างลานโรงคัดกับถนน
        new THREE.GLTFLoader().load('/sim-assets/farm-truck.glb', (g2) => {
          const th = holder.rotation.y, ox = (typeof window.__truckX === 'number' ? window.__truckX : -3), oz = SZ_[2] / 2 + (typeof window.__truckZ === 'number' ? window.__truckZ : 9.6), wx = cx + ox * Math.cos(th) + oz * Math.sin(th), wz = cz - ox * Math.sin(th) + oz * Math.cos(th);
          const tm = g2.scene; tm.traverse((o) => { if (o.isMesh && o.material) { const m0 = o.material; o.material = new THREE.MeshLambertMaterial({ map: m0.map || null, color: m0.color ? m0.color.clone() : 0xcccccc, transparent: !!m0.transparent, opacity: m0.opacity == null ? 1 : m0.opacity, alphaTest: m0.alphaTest || 0, side: m0.side, emissive: 0x2a2a2a, emissiveMap: m0.map || null }); } });
          const bx = new THREE.Box3().setFromObject(tm), sz = bx.getSize(new THREE.Vector3()), along = Math.max(sz.x, sz.z), kk = (typeof window.__truckLen === 'number' ? window.__truckLen : 5.4) / along, hold = new THREE.Group();
          tm.position.set(-(bx.min.x + bx.max.x) / 2, -bx.min.y, -(bx.min.z + bx.max.z) / 2); if (sz.z > sz.x) tm.rotation.y = Math.PI / 2; hold.add(tm); hold.scale.setScalar(kk);
          hold.position.set(wx, groundY(wx, wz) - 0.03, wz); hold.rotation.y = th + (typeof window.__truckRot === 'number' ? window.__truckRot : 0); hold.userData.farm = true; group.add(hold);
          const pickM = new THREE.Mesh(new THREE.BoxGeometry(8 / kk, 4 / kk, 5 / kk), new THREE.MeshBasicMaterial({ visible: false })); pickM.position.set(0, 1.3 / kk, 0); hold.add(pickM);   // กล่องแตะ (ใหญ่กว่าตัวรถให้นิ้วแตะง่าย)
          const lc = document.createElement('canvas'); lc.width = 512; lc.height = 128; { const g = lc.getContext('2d'); g.fillStyle = 'rgba(14,26,56,.92)'; g.beginPath(); if (g.roundRect) g.roundRect(4, 4, 504, 120, 30); else g.rect(4, 4, 504, 120); g.fill(); g.lineWidth = 6; g.strokeStyle = '#ffb454'; g.stroke(); g.fillStyle = '#ffe3b0'; g.font = '800 54px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🚗 แตะเพื่อขับ', 256, 68); }
          const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(lc), transparent: true, depthTest: false })); label.scale.set(5.2, 1.3, 1); label.position.set(wx, groundY(wx, wz) + 4.2, wz); label.renderOrder = 46; label.visible = false; group.add(label);
          S.parkTruck = { hold, wx, wz, rot: hold.rotation.y, flip: 0, len: 5.4, pick: pickM, label }; (S.vehicles || (S.vehicles = [])).push(S.parkTruck); vehApply(S.parkTruck, 'farm-truck'); window.__truckInfo = { wx, wz, kk, size: [sz.x * kk, sz.y * kk, sz.z * kk] };
        }, undefined, () => { /* ข้าม */ });
        // รถห้องเย็น 10 ล้อ + 6 ล้อ จอดข้างโรงคัด (ฝั่งขวา หันหัวไปทางถนนใหญ่) — ขับได้ด้วยโลจิกเดียวกับรถกระบะ (เจ้าของสั่ง 2026-12-18)
        const addVeh = (url, len, lx, lz, flip, op) => new THREE.GLTFLoader().load(url, (g3) => { op = op || {};
          const th = holder.rotation.y, wx = holder.position.x + lx * Math.cos(th) + lz * Math.sin(th), wz = holder.position.z - lx * Math.sin(th) + lz * Math.cos(th), psi = op.along ? th : Math.atan2(dz, -dx);
          const tm = g3.scene; tm.traverse((o) => { if (o.isMesh && o.material) { const m0 = o.material; o.material = new THREE.MeshLambertMaterial({ map: m0.map || null, color: m0.color ? m0.color.clone() : 0xcccccc, transparent: !!m0.transparent, opacity: m0.opacity == null ? 1 : m0.opacity, alphaTest: m0.alphaTest || 0, side: m0.side, emissive: 0x2a2a2a, emissiveMap: m0.map || null }); } });
          const bx = new THREE.Box3().setFromObject(tm), sz = bx.getSize(new THREE.Vector3()), kk = len / Math.max(sz.x, sz.z), hold = new THREE.Group();
          tm.position.set(-(bx.min.x + bx.max.x) / 2, -bx.min.y, -(bx.min.z + bx.max.z) / 2); if (sz.z > sz.x) tm.rotation.y = Math.PI / 2; hold.add(tm); if (op.sign) truckSign(hold, tm, op.sign); hold.scale.setScalar(kk);
          hold.position.set(wx, groundY(wx, wz) - 0.03, wz); hold.rotation.y = psi + flip; hold.userData.farm = true; group.add(hold); if (op.cargo) op.cargo(hold, len / kk, kk);
          const pickM = new THREE.Mesh(new THREE.BoxGeometry((len + 2) / kk, 4.6 / kk, 4.2 / kk), new THREE.MeshBasicMaterial({ visible: false })); pickM.position.set(0, 1.8 / kk, 0); hold.add(pickM);
          const lc = document.createElement('canvas'); lc.width = 512; lc.height = 128; { const g = lc.getContext('2d'); g.fillStyle = 'rgba(14,26,56,.92)'; g.beginPath(); if (g.roundRect) g.roundRect(4, 4, 504, 120, 30); else g.rect(4, 4, 504, 120); g.fill(); g.lineWidth = 6; g.strokeStyle = '#ffb454'; g.stroke(); g.fillStyle = '#ffe3b0'; g.font = '800 54px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((op.icon || '🚚') + ' ' + (op.label || 'แตะเพื่อขับ'), 256, 68); }
          const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(lc), transparent: true, depthTest: false })); label.scale.set(5.2, 1.3, 1); label.position.set(wx, groundY(wx, wz) + 5.6, wz); label.renderOrder = 46; label.visible = false; group.add(label);
          { const nv = { hold, wx, wz, rot: psi, flip, len, pick: pickM, label, lh: op.tractor ? 4.6 : 5.6, tractor: !!op.tractor, maxv: op.maxv || 0 }; (S.vehicles || (S.vehicles = [])).push(nv); if (op.temp) { nv.key = op.key || url; const dk = S.hvDrive && S.hvDrive[nv.key]; if (op.at) { const p = op.at(); nv.wx = p.x; nv.wz = p.z; nv.rot = p.r; nv.hold.position.set(p.x, groundY(p.x, p.z) - 0.03, p.z); nv.hold.rotation.y = p.r + flip; nv.label.position.set(p.x, groundY(p.x, p.z) + nv.lh, p.z); } if (dk) { S.hvDrive[nv.key] = 0; try { hvPath(nv, dk); } catch (e) { console.warn('hvPath', e); } } } else vehApply(nv, url); }
        }, undefined, () => { /* ข้าม */ });
        const VX = typeof window.__coldX === 'number' ? window.__coldX : 11.8;
        // รถทีมงาน/รถห้องเย็น: ไม่จอดในฟาร์มแล้ว (เจ้าของสั่ง 2026-12-20 — มาเฉพาะในโฟลจับกุ้ง) ; ฟาร์มเหลือแค่รถกระบะฟาร์มกับรถไถ. เรียกใช้ภายหลังด้วย S.harvestVeh.<ชื่อ>()
        S.harvestVeh = {};
        S.harvestVeh.cold10 = () => addVeh('/sim-assets/truck-10w-cold.glb', 10.5, VX, -1.0, typeof window.__cold10Flip === 'number' ? window.__cold10Flip : Math.PI, { sign: 1, temp: 1 });
        S.harvestVeh.cold6 = () => addVeh('/sim-assets/truck-6w-cold.glb', 8.4, VX + 3.8, 1.2, typeof window.__cold6Flip === 'number' ? window.__cold6Flip : Math.PI, { sign: 1, temp: 1 });
        S.harvestVeh.sortCrew = () => addVeh('/sim-assets/team-cage-truck.glb', 7.6, VX + 7.6, 0.6, typeof window.__cageFlip === 'number' ? window.__cageFlip : Math.PI, { icon: '🚚', temp: 1 });   // รถ 6 ล้อมีคอก = รถทีมงานคัดกุ้ง (เจ้าของสั่ง 2026-12-20)
        // รถกระบะทีมฉีดเลน: เครื่องฉีดเลน (flush-pump.glb) วางท้ายกระบะ จอดบนคันบ่อฝั่งบ่อพัก ใกล้ท่อน้ำเข้า (เจ้าของสั่ง 2026-12-20)
        S.harvestVeh.flushCrew = () => addVeh('/sim-assets/team-pickup.glb', 5.4, VX + 11.4, 1.8, typeof window.__teamPickFlip === 'number' ? window.__teamPickFlip : Math.PI, { key: 'flushCrew', icon: '💦', label: 'แตะสั่งดูดน้ำ', temp: 1,
          at: () => { const th = (F.res ? Math.atan2(F.res.cz, F.res.cx) : Math.PI) + (typeof window.__flushTh === 'number' ? window.__flushTh : 0.22), q = trRingPt(th, 2.2), q2 = trRingPt(th + 0.05, 2.2); return { x: q.x, z: q.z, r: Math.atan2(q2.z - q.z, -(q2.x - q.x)) }; },
          cargo: (hold, L, kk) => new THREE.GLTFLoader().load('/sim-assets/flush-pump.glb', (gp) => { const m = gp.scene; m.traverse((o) => { if (o.isMesh && o.material) { const m0 = o.material; o.material = new THREE.MeshLambertMaterial({ map: m0.map || null, emissive: 0x333333, emissiveMap: m0.map || null }); } });
            const bx = new THREE.Box3().setFromObject(m), z = bx.getSize(new THREE.Vector3()), k = (typeof window.__flushLen === 'number' ? window.__flushLen : 2.3) / kk / Math.max(z.x, z.z), g = new THREE.Group(); m.position.set(-(bx.min.x + bx.max.x) / 2, -bx.min.y, -(bx.min.z + bx.max.z) / 2); g.add(m); if (z.z > z.x) g.rotation.y = Math.PI / 2; g.scale.setScalar(k); g.position.set(-L * 0.3, (typeof window.__flushY === 'number' ? window.__flushY : 1.05) / kk, 0); hold.add(g); }) });
        S.harvestVeh.dragCrew = () => addVeh('/sim-assets/team-pickup.glb', 5.4, VX + 11.4, 1.8, typeof window.__teamPickFlip === 'number' ? window.__teamPickFlip : Math.PI, { icon: '🚚', label: 'แตะสั่งลากกุ้ง', temp: 1, at: () => { const th = Math.atan2(PIT.sz * dzAt(RAMP + TOP * 0.6), PIT.sx * A() * 0.3), q = trRingPt(th, 2.2), q2 = trRingPt(th + 0.05, 2.2); return { x: q.x, z: q.z, r: Math.atan2(q2.z - q.z, -(q2.x - q.x)) }; } });   // ทีมลาก: บนคันข้างบ่อฝั่งท่อสูบ ห่างหลุมจับพอให้จุดขึ้นกุ้งว่าง (เจ้าของสั่ง 2026-12-20)   // รถกระบะ = รถทีมลากตอนจับกุ้ง (เจ้าของสั่ง 2026-12-20)
        addVeh('/sim-assets/tractor.glb', 5.2, 5.2, SZ_[2] / 2 + 17.6, typeof window.__tractorFlip === 'number' ? window.__tractorFlip : 0, { tractor: true, icon: '🚜', maxv: 9, along: true });   // รถไถ: ขับด้วยโลจิกเดียวกัน แต่ไต่คันบ่อ/ลาดได้ และลากรถคันอื่นได้
        // รถ 10 ล้อวิ่งน้ำเค็ม + พวง (เจ้าของสั่ง 2026-12-22): 2 โมเดล (salt-truck / salt-trailer) ; จอดต่อพวงอยู่หลังโรงคัด/หน้าโรงคัด ที่แรกที่ว่าง ; ขับรถหัวลาก → ปุ่ม 🔗 ต่อพวง / ⛓️ ถอดพวง ; ตำแหน่ง+สถานะต่อพวงจำในเซฟ (salt-truck / salt-trailer)
        {
          const RK = 8.9, th0 = holder.rotation.y, c0 = Math.cos(th0), s0 = Math.sin(th0), psi0 = Math.atan2(dz, -dx), SZZ = SZ_[2], got = {};
          const WP = (lx, lz) => ({ x: holder.position.x + lx * c0 + lz * s0, z: holder.position.z - lx * s0 + lz * c0 });
          const rigInit = () => {
            const T = got.t, R = got.r; if (!T || !R || T.inited) return; if (window.__saltRigOn === false) return;   /* ความเค็มฟาร์ม > 5 ppt → ไม่มีรถน้ำเค็ม */ T.inited = R.inited = true; T.key = 'salt-truck'; R.key = 'salt-trailer';
            const st = window.__vehStore, ot = st && st[T.key], orr = st && st[R.key]; let coupled = true;
            if (ot && typeof ot.x === 'number' && orr && typeof orr.x === 'number') { T.wx = ot.x; T.wz = ot.z; T.rot = ot.r; R.wx = orr.x; R.wz = orr.z; R.rot = orr.r; coupled = !!orr.c; }
            else {
              const gap = R.eyeD + T.hookD, span = R.len + gap + T.len / 2 - R.len / 2;
              const res = (lx, lz) => (Math.abs(lx + 3) < 5.5 && Math.abs(lz - (SZZ / 2 + 2.6)) < 4.5) || (Math.abs(lx - 5.2) < 4.5 && Math.abs(lz - (SZZ / 2 + 4.6)) < 4.5) || (lx > 8.5 && lz > -9 && lz < SZZ / 2 + 7);
              const free = (lx, zr) => {
                const cR = zr + R.len / 2, cT = cR + gap, z1 = cT + T.len / 2 + 1;
                for (let z = zr - 1; z <= z1; z += 1.5) for (const o of [-2.8, 0, 2.8]) { const q = WP(lx + o, z); if (res(lx + o, z) || !drivable(q.x, q.z)) return false; for (const v of S.vehicles || []) { const ddx = q.x - v.wx, ddz = q.z - v.wz, fvx = -Math.cos(v.rot), fvz = Math.sin(v.rot); if (Math.abs(ddx * fvx + ddz * fvz) < v.len * 0.5 + 1 && Math.abs(-ddx * fvz + ddz * fvx) < 2.6) return false; } }
                return true;
              };
              let spot = null; const zrs = [SZZ / 2 + 11, -SZZ / 2 - 4 - span, -SZZ / 2 - 12 - span, SZZ / 2 + 22, -SZZ / 2 - 20 - span];
              for (const zr of zrs) { for (const lx of [4, 8, 0, 12, -4, 16, -8]) if (free(lx, zr)) { spot = { lx, zr }; break; } if (spot) break; }
              if (!spot) { console.warn('salt rig: ไม่พบที่จอดว่าง'); return; }
              const cR = spot.zr + R.len / 2, cT = cR + gap, pr = WP(spot.lx, cR), pt = WP(spot.lx, cT); R.wx = pr.x; R.wz = pr.z; R.rot = psi0; T.wx = pt.x; T.wz = pt.z; T.rot = psi0; window.__saltSpot = { lx: spot.lx, zr: spot.zr };
            }
            [T, R].forEach((v) => { v.hold.visible = true; (S.vehicles || (S.vehicles = [])).push(v); rigPlace(v); }); if (coupled) rigCouple(T, R);
            if (window.__saltAway) window.__p3SaltTrip(true);   /* โหลดเกมที่รถยังออกไปรับน้ำอยู่ */
          };
          const loadRig = (url, role) => new THREE.GLTFLoader().load(url, (gg) => {
            const tm = gg.scene; tm.traverse((o) => { if (o.isMesh && o.material) { const m0 = o.material; o.material = new THREE.MeshLambertMaterial({ map: m0.map || null, color: m0.color ? m0.color.clone() : 0xcccccc, transparent: !!m0.transparent, opacity: m0.opacity == null ? 1 : m0.opacity, alphaTest: m0.alphaTest || 0, side: m0.side, emissive: 0x2a2a2a, emissiveMap: m0.map || null }); } });
            const bx = new THREE.Box3().setFromObject(tm), sz = bx.getSize(new THREE.Vector3()), len = Math.max(sz.x, sz.z) * RK, hold = new THREE.Group();
            tm.position.set(-(bx.min.x + bx.max.x) / 2, -bx.min.y, -(bx.min.z + bx.max.z) / 2); hold.add(tm); hold.scale.setScalar(RK); hold.visible = false; hold.userData.farm = true; group.add(hold);
            const nv = { hold, wx: 0, wz: 0, rot: 0, flip: 0, len, rig: role, lh: 6.6 };
            if (role === 't') {
              const pickM = new THREE.Mesh(new THREE.BoxGeometry((len + 2) / RK, 4.6 / RK, 4.2 / RK), new THREE.MeshBasicMaterial({ visible: false })); pickM.position.set(0, 1.8 / RK, 0); hold.add(pickM);
              const lc = document.createElement('canvas'); lc.width = 512; lc.height = 128; { const g = lc.getContext('2d'); g.fillStyle = 'rgba(14,26,56,.92)'; g.beginPath(); if (g.roundRect) g.roundRect(4, 4, 504, 120, 30); else g.rect(4, 4, 504, 120); g.fill(); g.lineWidth = 6; g.strokeStyle = '#ffb454'; g.stroke(); g.fillStyle = '#ffe3b0'; g.font = '800 54px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🚛 แตะเพื่อขับ', 256, 68); }
              const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(lc), transparent: true, depthTest: false })); label.scale.set(5.2, 1.3, 1); label.renderOrder = 46; label.visible = false; group.add(label);
              nv.pick = pickM; nv.label = label; nv.maxv = 10; nv.steer = 0.5; nv.hookD = len / 2 - 0.25;
            } else { nv.eyeD = len / 2 - 0.05; nv.axD = 1.8; }
            got[role] = nv; rigInit();
          }, undefined, () => { /* ข้าม */ });
          loadRig('/sim-assets/salt-truck.glb?v=1', 't'); loadRig('/sim-assets/salt-trailer.glb?v=2', 'r');
        }
       }, undefined, () => { /* ข้าม */ }); }).catch(() => {});
    }

    // ฉากรอบนอก (เฉพาะโหมดมองรอบบ่อ): พื้นหญ้าต่อไปถึงขอบฟ้า + ท้องฟ้ารอบทิศจากภาพ Gemini ตามช่วงเวลา (เช้า/กลางวัน/บ่าย/เย็น/กลางคืน)
    S.env = new THREE.Group(); scene.add(S.env);
    { const gt = loadAsset('tex-ground-grass2.jpg'); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(1 / 9, 1 / 9); gt.anisotropy = 4;
      const ring = new THREE.Shape();   // พื้นไกล = ห่วงสี่เหลี่ยมเจาะรูตรงบริเวณภูมิประเทศหลัก (ไม่งั้นบังตัวบ่อ)
      ring.moveTo(-640, -640); ring.lineTo(640, -640); ring.lineTo(640, 640); ring.lineTo(-640, 640); ring.closePath();
      const hole = new THREE.Path(); hole.moveTo(F.x0 + 2, F.z0 + 2); hole.lineTo(F.x0 + 2, F.z1 - 2); hole.lineTo(F.x1 - 2, F.z1 - 2); hole.lineTo(F.x1 - 2, F.z0 + 2); hole.closePath(); ring.holes.push(hole);
      const far = new THREE.Mesh(new THREE.ShapeGeometry(ring).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: gt, side: THREE.DoubleSide })); far.position.y = -0.62; S.env.add(far);
      const sky = new THREE.Mesh(new THREE.CylinderGeometry(900, 900, 520, 96, 1, true), new THREE.ShaderMaterial({
        uniforms: { tA: { value: null }, tB: { value: null }, uMix: { value: 0 }, rA: { value: 5 }, rB: { value: 5 } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform sampler2D tA; uniform sampler2D tB; uniform float uMix; uniform float rA; uniform float rB; varying vec2 vUv; void main() { vec3 a = texture2D(tA, vec2(vUv.x * rA, vUv.y)).rgb; vec3 b = texture2D(tB, vec2(vUv.x * rB, vUv.y)).rgb; gl_FragColor = vec4(mix(a, b, uMix), 1.0); }',
        side: THREE.BackSide, depthWrite: false, fog: false }));
      sky.position.y = -0.6 + 260; sky.frustumCulled = false; sky.renderOrder = -10; S.env.add(sky); S.sky = sky; }

    // ท่อระบายกลางบ่อ (ตะแกรงกลม + ท่อยกระดับ)
    const dy = floorY(0, 0);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.14, 24), mkMat(new THREE.MeshLambertMaterial({ color: 0x2c3237 }))); ring.position.set(0, dy + 0.06, 0); S.prim.add(ring);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.9, 16), mkMat(new THREE.MeshLambertMaterial({ color: 0xc7ced3 }))); bell.position.set(0, dy + 0.5, 0); S.prim.add(bell);

    // แท่นให้อาหาร + สะพานทางเดินฝั่งขวา
    const _sp = S.prim; if (!SHOW_FIXED) S.prim = new THREE.Group();
    const FIXD = SHOW_FIXED ? S.decals : new THREE.Group();
    const px = 0.33 * L, platY = 0.6;
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.18, 20), mkMat(new THREE.MeshLambertMaterial({ color: 0xb9c0c6 }))); plat.position.set(px, platY, 0); S.prim.add(plat);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.5, 14), mkMat(new THREE.MeshLambertMaterial({ color: 0x8f989f }))); hub.position.set(px, platY + 0.3, 0); S.prim.add(hub);
    const bx1 = dxAt(RAMP + 1.5), bLen = bx1 - px, bridge = new THREE.Mesh(new THREE.BoxGeometry(bLen, 0.14, 1.7), mkMat(new THREE.MeshLambertMaterial({ color: 0xaeb6bc })));
    bridge.position.set(px + bLen / 2, platY - 0.02, 0); S.prim.add(bridge);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {   // ขายึดแท่นถึงก้นบ่อ
      const lx = px + sx * 1.0, lz = sz * 1.0, h = platY - floorY(lx, lz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, h, 6), mkMat(new THREE.MeshLambertMaterial({ color: 0x6f777d }))); leg.position.set(lx, floorY(lx, lz) + h / 2, lz); S.prim.add(leg);
    });

    S.prim = _sp;
    // ถังกลมสีฟ้าริมซ้าย + ท่อสั้นต่อลงบ่อ
    const tx = -dxAt(RAMP + 1.2);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 2.3, 28), mkMat(new THREE.MeshLambertMaterial({ color: 0x2f6fe0 }))); tank.position.set(tx, 0.4 + 1.15, 0); S.primTall.add(tank);   // ถังผสมปูน/ถังหมัก: ขนาดแสดงผลเดิม (ไม่มีผลต่อกระแสน้ำ — เจ้าของสั่ง)
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.25, 28), mkMat(new THREE.MeshLambertMaterial({ color: 0x3f80f0 }))); lid.position.set(tx, 0.4 + 2.4, 0); S.primTall.add(lid);
    const sTank = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 1.3, 24), mkMat(new THREE.MeshLambertMaterial({ color: 0x2f6fe0 }))); sTank.position.set(tx, 0.4 + 0.65, 7); S.primTall.add(sTank);
    const sLid = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.18, 24), mkMat(new THREE.MeshLambertMaterial({ color: 0x3f80f0 }))); sLid.position.set(tx, 0.4 + 1.38, 7); S.primTall.add(sLid);
    if (SHOW_FIXED) S.primTall.add(cylBetween(new THREE.Vector3(tx + 1.5, 0.9, 0), new THREE.Vector3(-A() * 0.99, 0.5, 0), 0.22, 0xa4acb3));

    // ท่อส่งน้ำจากบ่อพักน้ำ (ซ้าย) พาดข้ามคันมาเทลงบ่อเลี้ยงที่มุมซ้ายบน — มีแถบน้ำวิ่งตามท่อตอนสูบ
    const fxg = SHOW_FIXED ? group : new THREE.Group();
    const dFar = RAMP + TOP + OUT + 6, E = new THREE.Vector3(-A() * 0.78, 0.9, -B() * 0.78);
    fxg.add(flowPipe(new THREE.Vector3(F.res.cx + F.res.a - 6, 1.3, E.z), E, 0.3, 'transfer'));
    const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.4, 14), mkMat(new THREE.MeshLambertMaterial({ color: 0x6f777d }))); mouth.position.copy(E); mouth.lookAt(E.x + 1, E.y - 0.4, E.z + 1); mouth.rotateX(Math.PI / 2); fxg.add(mouth);
    { // ปั๊มส่งน้ำริมบ่อพัก
      fxg.add(pumpSprite('eq-pump-electric.png', F.res.cx + F.res.a + 7, 0.4, E.z + 4, 5, 1.16)); }
    { // ปั๊มดูดน้ำจากคลองเข้าบ่อพักน้ำ: ตั้งริมฝั่งคลองด้านใต้ แล้วท่อพาดข้ามคันเทลงบ่อพักน้ำ
      const ix = F.res.cx + 15; let pz = -112; { let bd = 1e9; F.canalPts.forEach((p) => { const dd = Math.abs(p.x - ix); if (dd < bd) { bd = dd; pz = p.z; } }); }
      const bankZ = pz + F.cw / 2 + 4.5, endZ = -F.res.b + 8;
      fxg.add(pumpSprite('eq-pump-engine.png', ix, 0.0, bankZ, 7, 0.92));
      fxg.add(flowPipe(new THREE.Vector3(ix, 1.6, bankZ - 1), new THREE.Vector3(ix, 1.0, endZ), 0.34, 'intake'));
      S.intakeMouth = new THREE.Vector3(ix + 0.0, 1.0, endZ); }
    { // ท่อระบายน้ำทิ้งจากบ่อเลี้ยง (ฝั่งขวา) ไปบ่อน้ำทิ้ง
      fxg.add(flowPipe(new THREE.Vector3(A() - 6, 0.75, 0), new THREE.Vector3(F.waste.cx - F.waste.a + 8, 0.75, F.waste.cz), 0.36, 'drain')); }
    S.pipeEnd = E;
    decal('eq-drain.png', 1.2, 1.2, 0, dy + 1.0, 0, 0, S.decals);
    decal('eq-platform-disc.png', 3.6, 3.6 * 280 / 275, px, platY + 0.6, 0, 0, FIXD);
    { const len = Math.max(1, bx1 - px - 1.6), bt = loadAsset('eq-bridge-strip.png'); bt.wrapS = THREE.RepeatWrapping; bt.repeat.x = len / (1.9 * 212 / 102);
      const bmat = new THREE.MeshBasicMaterial({ map: bt, transparent: true, alphaTest: 0.06, side: THREE.DoubleSide }); S.dimMats.push(bmat); const bm = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.9).rotateX(-Math.PI / 2), bmat); bm.position.set(px + 1.6 + len / 2, platY + 0.5, 0); FIXD.add(bm); }
    decal('eq-tank.png', 5.0, 5.0 * 502 / 482, tx, 3.1, 0, 0, S.decalsTall);
    shadowDecal('eq-tank.png', 5.0, 5.0 * 502 / 482, tx - 1.4, 0.47, -1.1, 0, S.decals, 0.32);
    decal('eq-tank.png', 2.5, 2.5 * 502 / 482, tx, 1.7, 7, 0, S.decalsTall); shadowDecal('eq-tank.png', 2.5, 2.5 * 502 / 482, tx - 0.7, 0.47, 6.45, 0, S.decals, 0.32);
    shadowDecal('eq-platform-disc.png', 3.6, 3.6 * 280 / 275, px - 0.9, platY - 0.05, -0.7, 0, FIXD, 0.28);

    // หน้าตัดดิน (โหมดภาพตัด)
    const X = W / 2, prof = []; for (let x = X; x >= -X - 0.01; x -= W / 200) prof.push([x, terrainY(x, 0)]);
    const soil = new THREE.Shape(); soil.moveTo(-X, -3.6); soil.lineTo(X, -3.6); prof.forEach(([x, y]) => soil.lineTo(x, y)); soil.closePath();
    S.cut = new THREE.Group(); S.cut.add(new THREE.Mesh(new THREE.ShapeGeometry(soil), new THREE.MeshBasicMaterial({ color: cfg.pe ? 0x4c5860 : 0x4a3322, side: THREE.DoubleSide })));
    S.cut.visible = false; group.add(S.cut); S.X = X;

    // ถาดอาหาร + กุ้ง (เมื่อปล่อยกุ้งแล้ว)
    if (cfg.shrimp > 0) {
      [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]].forEach(([fx, fz]) => {
        const x = fx * L, z = fz * WD, t = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.08, 16), mkMat(new THREE.MeshLambertMaterial({ color: 0xfbbf24 })));
        t.position.set(x, floorY(x, z) + 0.06, z); S.prim.add(t); decal('eq-feedtray.png', 2.2, 2.2 * 412 / 512, x, floorY(x, z) + 0.12, z, 0, S.decals);
      });
      const N = (navigator.hardwareConcurrency || 4) <= 4 ? 2500 : 6000; S.shrimp = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 8, 6).scale(1, 0.28, 0.28), mkMat(new THREE.MeshLambertMaterial({ color: 0xf29a8a })), N);
      while (S.sp.length < N) { const x = (Math.random() - 0.5) * L, z = (Math.random() - 0.5) * WD; if (nrm(x, z) < 0.86) S.sp.push({ x, z, r: Math.random() * 6.28, ph: Math.random() * 6.28, hide: true }); }   /* ซ่อนไว้จนกว่าจะมีกุ้งจริง (ไม่งั้นบ่อที่จับหมดแล้วยังเห็นกุ้งเต็มบ่อ) */
      group.add(S.shrimp);
      const SP = { vannamei: ['shrimp-top.png', 512 / 479], blacktiger: ['shrimp-tiger-top.png', 193 / 512], prawn: ['shrimp-giant-prawn-top.png', 314 / 512] };
      const mk = (key, ids) => { const [file, asp] = SP[key], w = asp >= 1 ? 1.5 : 1.5 * asp, h = asp >= 1 ? 1.5 / asp : 1.5;
        const dm = shrimpMat(new THREE.MeshBasicMaterial({ map: img(file), transparent: true, alphaTest: 0.06, side: THREE.DoubleSide }), w / 2, w, 'z'); S.dimMats.push(dm); const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(w, h, 8, 1).rotateX(-Math.PI / 2), dm, Math.max(1, ids.length)); const act = addAnim(mesh, Math.max(1, ids.length)); group.add(mesh); S.decalSets.push({ mesh, ids, act }); };
      const all = Array.from({ length: N }, (_, i) => i);
      { const g2 = new THREE.PlaneGeometry(0.62, 0.62 * 413 / 512, 8, 1), m2 = shrimpMat(new THREE.MeshBasicMaterial({ map: img('shrimp-side.png'), transparent: true, alphaTest: 0.06, side: THREE.DoubleSide }), 0.31, 0.62, 'y');
        S.dimMats.push(m2); S.explSet = new THREE.InstancedMesh(g2, m2, N); S.explAct = addAnim(S.explSet, N); S.explSet.visible = false; group.add(S.explSet); }
      if (cfg.species === 'mix') { mk('vannamei', all.filter((i) => i % 3 !== 0)); mk('prawn', all.filter((i) => i % 3 === 0)); }
      else mk(cfg.species === 'blacktiger' ? 'blacktiger' : 'vannamei', all);
    }
    staticKey = keyOf(cfg); orb.set = false;
    view.x = -L / 6; view.z = 0; view.yaw = Math.PI / 2; view.pitch = -0.15;
    buildWater(cfg);
  }

  // ---------- ส่วนที่เปลี่ยนตามระดับน้ำ/การสูบ: ผิวน้ำ เครื่องตีน้ำ ตะกอน น้ำไหลจากท่อ ----------
  function p2Water() {   /* ผิวน้ำบ่อ 2 : สร้างใหม่เฉพาะตอนระดับเปลี่ยนเกิน 5 มม. */
    const c = window.__pond3dCfg && window.__pond3dCfg.pond2, lv = F && F.p2 && c ? Math.max(0, Number(c.water) || 0) : 0;
    if (S.p2Mesh && S.p2Mesh.parent === S.group && Math.abs(lv - S.p2Lv) < 0.005) { if (S.waterMats.indexOf(S.p2Mesh.material) < 0) S.waterMats.push(S.p2Mesh.material); return; }
    if (S.p2Mesh) { if (S.p2Mesh.parent) S.p2Mesh.parent.remove(S.p2Mesh); S.clipped = S.clipped.filter((m) => m !== S.p2Mesh.material); S.waterMats = S.waterMats.filter((m) => m !== S.p2Mesh.material); S.p2Mesh.geometry.dispose(); S.p2Mesh.material.dispose(); S.p2Mesh = null; }
    if (!(lv > 0.01)) return;
    const nw = asP2(() => waterN(-MAXD + lv)), eg = new THREE.ExtrudeGeometry(new THREE.Shape(superPtsB(F.p2, Math.max(nw, 1), 160)), { depth: lv, bevelEnabled: false, curveSegments: 1 }); eg.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(eg, mkMat(window.PondWater ? PondWater.createMaterial({ color: 0x2aa0d8, opacity: 0.55 }) : new THREE.MeshBasicMaterial({ map: tex('tex-water.jpg', 9), color: 0xbfe8ff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide })));
    S.waterMats.push(m.material); m.position.set(F.p2.cx, -MAXD, F.p2.cz); S.group.add(m); S.p2Mesh = m; S.p2Lv = lv;
  }
  function buildWater(cfg) {
    S.gh = null;
    if (S.water) {   // เอาของเก่าออก (รวมวัสดุที่ผูกกับระนาบตัด)
      S.group.remove(S.water); const mats = new Set(); S.water.traverse((m) => { if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => mats.add(x)); });
      S.clipped = S.clipped.filter((m) => !mats.has(m)); S.dimMats = S.dimMats.filter((m) => !mats.has(m)); S.pipeMats = S.pipeMats.filter((q) => !mats.has(q.mat)); S.obst = []; S.phFx = [];   /* วัสดุของฉากเก่าต้องออกจากทุกรายการ ไม่งั้นหน่วยความจำค้างทุกครั้งที่สร้างใหม่ (ผู้เล่นโดนปิดเกมตอนย้าย/หมุนอุปกรณ์) */ disposeObj(S.water);
    }
    S.wprim = null; S.wdec = null; S.waterMesh = null;
    let yw = -MAXD + cfg.water, wg = new THREE.Group(); const has = cfg.water > 0.01; S.hasWater = has; S.cfg = cfg; S.wheels = []; S.picks = []; S.sprays = []; S.gears = []; S.flows = []; S.feeds = []; S.selObjs = []; S.feedBars = []; S.feedInd = []; S.dust = null; S.fx = []; S.waterCut = null; S.waterMats = []; S.guideA = { pump: [], tank: [], tankP: [] };
    if (window.__p3Harvest && cfg.water <= 0.12) {   // สูบแห้งแล้ว: หลุมจับลึกกว่าก้นบ่อ ยังมีน้ำขังให้เห็น (กุ้งรวมอยู่ตรงนี้)
      const hp = pitCtr(), disc = new THREE.Mesh(new THREE.CircleGeometry(2.1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2f8f86, transparent: true, opacity: 0.6, depthWrite: false })); disc.position.set(hp[0], -MAXD - 0.03, hp[1]); wg.add(disc);
    }
    let nw = has ? waterN(yw) : 0, parkedAer = null;
    if (has) {
      const shape = new THREE.Shape(superPts(Math.max(nw, 1.0), 200));   // เจ้าของแจ้ง 2026-12-19: พื้นลาดลงหลุมจับ น้ำต้องเริ่มที่จุดลึกสุดก่อน → แผ่นน้ำคลุมทั้งบ่อเสมอ ให้พื้นบ่อตัดเอง (depth test) แทนวงรีรวมศูนย์ที่ไม่ตรงกับพื้นลาด
      const eg = new THREE.ExtrudeGeometry(shape, { depth: cfg.water, bevelEnabled: false, curveSegments: 1 }); eg.rotateX(-Math.PI / 2);
      const water = new THREE.Mesh(eg, mkMat(window.PondWater ? PondWater.createMaterial({ color: 0x2aa0d8, opacity: 0.55 }) : new THREE.MeshBasicMaterial({ map: tex('tex-water.jpg', 9), color: 0xbfe8ff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide })));
      water.position.y = -MAXD; wg.add(water); S.waterMesh = water; S.builtWater = cfg.water; S.builtAt = performance.now(); S.waterMat = water.material; S.waterMats.push(water.material);
      // หน้าตัดน้ำ
      const X = S.X, prof = []; for (let x = A() * nw; x >= -A() * nw - 0.01; x -= (2 * A() * nw) / 120) prof.push([x, Math.min(yw, terrainY(x, 0))]);
      const wat = new THREE.Shape(); prof.forEach(([x, y], i) => (i ? wat.lineTo(x, y) : wat.moveTo(x, y))); wat.lineTo(-A() * nw, yw); wat.lineTo(A() * nw, yw); wat.closePath();
      const wm = new THREE.Mesh(new THREE.ShapeGeometry(wat), new THREE.MeshBasicMaterial({ color: 0x2a8fc8, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })); wm.position.z = 0.02; wm.visible = false; wg.add(wm); S.waterCut = wm;
    }
    {
      // เครื่องตีน้ำ (สร้างแม้บ่อนี้แห้ง เพราะบ่อที่พักอาจมีน้ำ)
      let wprim = new THREE.Group(), wdec = new THREE.Group(), wlod = new THREE.Group(); wg.add(wprim, wdec, wlod); S.wprim = wprim; S.wdec = wdec; S.wlod = wlod; S.aerLod = [];
      let lim = 0.8 * Math.min(1, nw);
      let eqs = cfg.equip;
      if (!eqs) eqs = [];   // เจ้าของสั่ง (2026-12-09): เริ่มเกมใหม่บ่อต้องว่าง — เดิมวางเครื่องตีน้ำให้เองตามขนาดบ่อเมื่อยังไม่มี cfg.equip
      // เครื่องตีน้ำแบบใหม่ (paddle4 / arm / spiron): ประกอบจากชิ้นส่วน 3 มิติ — ใบพัด/ดุมสไปล่อนหมุนตามรอบ, มีน้ำกระเซ็น/ฟองอากาศ/ลูกศรทิศพ่นเหมือนเครื่องเดิม
      const buildNewAer = (e, g, x, z, rot, hx, hz) => {
        const m = e.model, matOf = (c) => mkMat(new THREE.MeshLambertMaterial({ color: c })), qx = Math.sin(rot), qz = Math.cos(rot);
        const BLUE = 0x2f6fd6, GREEN = 0x2fae6b, STEEL = 0xc5ccd6, DARK = 0x2c3139, ORANGE = 0xf08c1a, WHEEL = 0x24b26a;
        const box = (sx, sy, sz, c, px, py, pz) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), matOf(c)); b.position.set(px, py, pz); g.add(b); return b; };
        const flt = (len, ht, wd, c, px, py, pz, ax) => { const r = wd / 2, m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.01, len - wd), 4, 12), matOf(c)); if (ax === 'z') { m.rotation.x = Math.PI / 2; m.scale.set(1, 1, ht / wd); } else { m.rotation.z = Math.PI / 2; m.scale.set(ht / wd, 1, 1); } m.position.set(px, py, pz); g.add(m); return m; };   // ทุนพลาสติกทรงเรียวปลายมน (เจ้าของสั่ง 2026-12-09: ไม่ใช่กล่อง)
        // เพลา: ท่อเหล็กชุบสีเงินเงา เส้นผ่านศูนย์กลาง 1 นิ้ว + แถบสีน้ำเงิน #0D5CA3 (เจ้าของส่งภาพ+รหัสสีมา 2026-12-09) ; แถบอยู่ใกล้ปลายทั้งสองข้าง (+ รอยต่อช่วงแขน) — ตำแหน่ง/จำนวนแถบเป็นการตีความจากภาพตัวอย่าง
        const shaft = (len, cz, bandAt) => {
          const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0127, 0.0127, len, 14), mkMat(new THREE.MeshPhongMaterial({ color: 0xbfc5cc, shininess: 70, specular: 0x777777 }))); m.rotation.x = Math.PI / 2; m.position.set(0.3, 0.42, cz); g.add(m);
          const bm = mkMat(new THREE.MeshPhongMaterial({ color: 0x0d5ca3, shininess: 40, specular: 0x222222 }));
          (bandAt || [-len / 2 + 0.12, len / 2 - 0.12]).forEach((dz) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0147, 0.0147, 0.05, 14), bm); b.rotation.x = Math.PI / 2; b.position.set(0.3, 0.42, cz + dz); g.add(b); });
        };
        const cyl = (r, len, c, px, py, pz, axis) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), matOf(c)); if (axis === 'z') b.rotation.x = Math.PI / 2; else if (axis === 'x') b.rotation.z = Math.PI / 2; b.position.set(px, py, pz); g.add(b); return b; };
        const spinners = [];
        const wheel = (pz, dia, th, nb, c) => { const w = makePaddleWheel(e.blade, dia, th); w.position.set(0.3, 0.42, pz); g.add(w); spinners.push(w); };   // แบบใบตามที่ผู้เล่นเลือก (e.blade: 'orange' | 'black')
        const drum = (pz, len) => { const d = new THREE.Group(); d.position.set(0.3, 0.42, pz); d.userData.axis = 'z'; const core = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, len, 12), matOf(DARK)); core.rotation.x = Math.PI / 2; d.add(core); for (let r = 0; r < 6; r++) for (let a2 = 0; a2 < 8; a2++) { const ang = a2 * Math.PI / 4 + (r % 2) * Math.PI / 8, p = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 6), matOf(0x30353d)); p.position.set(Math.cos(ang) * 0.38, Math.sin(ang) * 0.38, (r - 2.5) * (len / 6)); p.rotation.z = ang - Math.PI / 2; d.add(p); } g.add(d); spinners.push(d); };
        // ภาพจากด้านบน (Gemini) วางบนผิวน้ำ — แกนภาพ: ขวา = ทิศพ่นน้ำ (+x), ล่าง = ตามแนวเพลา (+z) ; ขนาด/ตำแหน่งตามของจริง (ม.) ; ภาพหัวแท่น/ช่วงแขน/สไปล่อนต่อกันตามเพลา
        const lodG = new THREE.Group(); lodG.visible = false; wlod.add(lodG);   // ภาพแบนสำหรับ LOD ไกลกล้อง (ดู updateAerLod)
        const dc = (name, w, h, lz) => { const px = x + qx * lz, pz = z + qz * lz; shadowDecal(name, w, h, px - 0.2, yw + 0.1, pz - 0.15, rot, wdec, 0.2); decal(name, w, h, px, yw + 0.12, pz, rot, wdec); decal(name, w, h, px, yw + 0.12, pz, rot, lodG); };
        const zc = [0];   // จุดแตะเลือก (ตามความยาวเครื่อง)
        let midZ = 0;
        if (m === 'paddle4') {
          dc('eq-top-paddle4.png', 2.2, 2.238, 0);
          realFloat(g, 0, 0.5, 0.3); realFloat(g, 0, -0.5, 0.3);
          box(0.12, 0.08, 1.6, STEEL, -0.5, 0.3, 0); box(0.12, 0.08, 1.6, STEEL, 0.5, 0.3, 0); box(0.55, 0.4, 0.5, BLUE, -0.15, 0.55, 0);
          shaft(2.4, 0); [0.67, 0.97, -0.67, -0.97].forEach((pz) => wheel(pz, 0.9, 0.26, 3, WHEEL));
        } else if (m === 'arm') {
          const S6 = aerSegs(e), L = 6 * S6;
          dc('eq-top-arm-head.png', 1.8, 1.58, 0.45); for (let k = 0; k < S6; k++) dc('eq-top-arm-seg.png', 1.25, 6.0, 4.12 + 6 * k);
          realFloat(g, 0, 0.5, 0.3); realFloat(g, 0, -0.5, 0.3); box(0.12, 0.08, 1.5, STEEL, -0.5, 0.3, 0); box(0.12, 0.08, 1.5, STEEL, 0.5, 0.3, 0); cyl(0.24, 0.8, BLUE, -0.2, 0.62, 0, 'x');
          { const slen = L + 0.9, scz = (0.4 + L + 1.24) / 2, bands = [-slen / 2 + 0.12, slen / 2 - 0.12]; for (let k = 1; k < S6; k++) bands.push(1.12 + 6 * k - scz); shaft(slen, scz, bands); }
          [0.116, 0.274, 0.425, 0.575, 0.727, 0.885].forEach((f) => { for (let k = 0; k < S6; k++) wheel(1.12 + 6 * k + f * 6, 0.8, 0.26, 4, ORANGE); });
          [0.205, 0.506, 0.804].forEach((f) => { for (let k = 0; k < S6; k++) { const pz = 1.12 + 6 * k + f * 6; realFloat(g, 0.3, pz); } });
          for (let t = 4; t < L; t += 4) zc.push(1.12 + t); midZ = L / 2;
        } else if (m === 'spiron') {
          dc('eq-top-spiron.png', 1.5, 4.5, 1.93);
          [-0.27, 0.27].forEach((o) => realFloat(g, 0.3, 0 + o, 0, true)); cyl(0.25, 0.9, BLUE, 0.3, 0.55, 0, 'z');
          shaft(4.2, 2.0);
          [0.58, 2.28, 3.98].forEach((pz) => { [-0.27, 0.27].forEach((o) => realFloat(g, 0.3, pz + o, 0, true)); box(0.4, 0.3, 0.3, BLUE, 0.3, 0.28, pz); });
          drum(1.41, 1.0); drum(3.11, 1.0); zc.push(1.7, 3.4); midZ = 2.0;
        }
        wprim.add(g); S.aerLod.push({ g, ld: lodG, x, z });   // โมเดล 3 มิติโชว์เฉพาะโหมดสำรวจใต้น้ำ (wprim) ; มุมมองปกติโชว์ภาพแบนใน wdec
        const ems = aerEmitters(e);
        if (e.on) {
          g.children.filter((c) => c.userData && c.userData.axis).forEach((w) => { w.userData.eq = e; S.wheels.push(w); });
          if (window.PondFX) ems.filter((q, i) => i % Math.max(1, Math.ceil(ems.length / 4)) === 0).forEach((q) => addFx(PondFX.createBubbles({ count: 50, center: { x: q.x, z: q.z }, radius: 1.3, floorY: Math.max(floorY(q.x, q.z) + 0.05, yw - 1.1), surfaceY: yw, size: 0.1 }), wg));
          ems.filter((q, i) => i % Math.max(1, Math.ceil(ems.length / 6)) === 0).forEach((q) => { const sp = makeSpray(q.x + q.hx * 1.0, yw + 0.2, q.z + q.hz * 1.0, q.hx, q.hz); S.sprays.push(sp); wg.add(sp.pts); });
        }
        { const ar = headArrow(x + qx * midZ + hx * 2.4, yw + 0.4, z + qz * midZ + hz * 2.4, hx, hz, 1.6, 0xffd24a); ar.userData = { id: e.id, always: !!(cfg.flowOn && e.on) }; S.selObjs.push(ar); wg.add(ar); }
        const lamp = new THREE.Sprite(lampMat(e.on)); lamp.scale.set(0.75, 0.75, 1); lamp.userData.icon = true; lamp.renderOrder = 45; lamp.position.set(x, yw + 2.2, z); wg.add(lamp);
        zc.forEach((q) => { const pick = new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); pick.position.set(x + qx * q, yw + 0.8, z + qz * q); pick.userData.eqId = e.id; wg.add(pick); S.picks.push(pick); });
      };
      const aerOne = (e0) => {   // เครื่องตีน้ำของบ่อพัก (e.pond==='reservoir') วาดที่ระดับน้ำบ่อพัก: สลับ yw ชั่วคราวระหว่างสร้างเครื่องนี้
        if (e0.type !== 'aerator') return; const rv0 = e0.pond === 'reservoir', ySave = yw; if (rv0) { if (!((cfg.resLevel || 0) > 0.05)) return; yw = -MAXD + cfg.resLevel; }
        try { ((e) => {
        const x = e.x, z = e.z; if (!rv0 && nrm(x, z) > Math.max(lim, 0.92 * Math.min(1, nw))) return;
        const rot = Number(e.rot || 0), hx = Math.cos(rot), hz = -Math.sin(rot);
        const g = new THREE.Group(); g.position.set(x, yw + 0.05, z); g.rotation.y = rot;
        if (e.model && e.model !== 'paddle') { buildNewAer(e, g, x, z, rot, hx, hz); return; }
        realFloat(g, -0.1, 0.6); realFloat(g, -0.1, -0.6);
        const wh = makePaddleWheel(e.blade, 0.9, 1.05); wh.position.set(1.2, 0.38, 0);   // ล้อใบตีน้ำแบบที่เลือก (กว้าง 1.05 ม. เส้นผ่านศูนย์กลาง 0.9 ม.)
        g.add(wh);
        { const mm = mkMat(new THREE.MeshLambertMaterial({ color: 0xd9dde3 })), sm = mkMat(new THREE.MeshLambertMaterial({ color: 0xc5ccd6 })), mb = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.55), mm); mb.position.set(0.1, 0.45, 0); g.add(mb);
          [0.5, -0.5].forEach((zz) => { const br = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 0.09), sm); br.position.set(0, 0.32, zz); g.add(br); }); }
        wprim.add(g);
        { const ld = decal('eq-aerator.png', 3.0, 3.0 * 278 / 512, x, yw + 0.12, z, rot, wlod); ld.visible = false; S.aerLod.push({ g, ld, x, z }); }   // ภาพแบนแทนโมเดล 3 มิติเมื่ออยู่ไกลกล้อง (ลดจำนวนคำสั่งวาด)
        if (e.on) { wh.userData.eq = e; S.wheels.push(wh); if (window.PondFX) addFx(PondFX.createBubbles({ count: 70, center: { x, z }, radius: 1.3, floorY: Math.max(floorY(x, z) + 0.05, yw - 1.1), surfaceY: yw, size: 0.1 }), wg); }
        shadowDecal('eq-aerator.png', 3.0, 3.0 * 278 / 512, x - 0.4, yw + 0.1, z - 0.3, rot, wdec, 0.3); decal('eq-aerator.png', 3.0, 3.0 * 278 / 512, x, yw + 0.12, z, rot, wdec);
        if (e.on) { const sp = makeSpray(x + hx * 1.1, yw + 0.2, z + hz * 1.1, hx, hz); S.sprays.push(sp); wg.add(sp.pts); }
        { const ar = headArrow(x + hx * 2.2, yw + 0.4, z + hz * 2.2, hx, hz, 1.6, 0xffd24a); ar.userData = { id: e.id, always: !!(cfg.flowOn && e.on) }; S.selObjs.push(ar); wg.add(ar); }
        // ไฟสถานะ (เขียว = ติด, เทา = ดับ) + จุดสำหรับแตะ
        const lamp = new THREE.Sprite(lampMat(e.on)); lamp.scale.set(0.75, 0.75, 1); lamp.userData.icon = true; lamp.renderOrder = 45; lamp.position.set(x, yw + 2.2, z); wg.add(lamp);
        const pick = new THREE.Mesh(new THREE.SphereGeometry(2.8, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); pick.position.set(x, yw + 0.8, z); pick.userData.eqId = e.id; wg.add(pick); S.picks.push(pick);
      })(e0); } finally { yw = ySave; }
      };
      if (has) eqs.forEach((e) => { if (!e.pend || cfg.selEq === e.id) aerOne(e); });   /* pend = รอคนงานขนไปลง ยังไม่โผล่ในบ่อ */
      parkedAer = (list, pcfg, root, off) => {   /* เครื่องตีน้ำของบ่อที่พัก : ใช้โค้ดชุดเดียวกับบ่อที่เลือก (ละอองน้ำ/ฟอง/ลูกศร/ไฟสถานะครบ) */
        const a = new THREE.Group(), b = new THREE.Group(), c = new THREE.Group(); root.add(a, b, c);
        const keep = [yw, wprim, wdec, wlod, S.aerLod, wg, nw, lim, cfg];
        wprim = a; wdec = b; wlod = c; S.aerLod = []; wg = root; yw = -MAXD + pcfg.water; nw = waterN(yw); lim = 0.8 * Math.min(1, nw); cfg = pcfg;
        list.forEach(aerOne);
        const lod = S.aerLod; lod.forEach((o) => { o.x += off.x; o.z += off.z; });
        S.gh = { wprim: a, wdec: b, wlod: c }; [yw, wprim, wdec, wlod, S.aerLod, wg, nw, lim, cfg] = keep; S.aerLod.push.apply(S.aerLod, lod);
      };
    }
    if (has) {
      // ตะกอนลอย
      const cnt = 600, pa = new Float32Array(cnt * 3); let k = 0;
      while (k < cnt) { const x = (Math.random() - 0.5) * L, z = (Math.random() - 0.5) * WD; if (nrm(x, z) > 0.95 * Math.min(1, nw)) continue; pa[k * 3] = x; pa[k * 3 + 1] = -MAXD + Math.random() * cfg.water; pa[k * 3 + 2] = z; k++; }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pa, 3));
      S.dust = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xcfe9f5, size: 0.06, transparent: true, opacity: 0.6 })); wg.add(S.dust);
    }
    // ท่อสูบน้ำจับกุ้ง (เจ้าของสั่ง 2026-12-17): ปลายท่อจุ่มในหลุมจับ (จุดลึกสุด) พาดตามลาดคันแนวทแยงมุม ระยะแนวนอน ~4.5 ม. ไปจบที่กล่องปั๊มบนคัน — วาดอย่างเดียวก่อน (ยังไม่มีระบบจับกุ้ง)
    // สำคัญ: บล็อกนี้อยู่ใน buildWater (เรียกทุกครั้งที่ระดับน้ำเปลี่ยน) แต่ของที่สร้างอยู่ในกลุ่มถาวร → ต้องสร้างครั้งเดียว ไม่งั้นเครื่องสูบซ้อนกันเรื่อยๆ จนกระตุก/เกมเด้ง (เจ้าของแจ้ง 2026-12-20)
    if (S.hpKey !== PIT.k) { S.hpKey = PIT.k; (S.pumpImgs || []).concat(S.pumpTopFlat || []).forEach((o) => { if (o && o.parent) o.parent.remove(o); }); S.pumpG.clear(); S.pumpMain = null; S.hvFx = null; S.glbLoaded = false;
      const hc = pitCtr(), dl = Math.hypot(PIT.sx, PIT.sz), ux = PIT.sx / dl, uz = PIT.sz / dl, e1x = hc[0] + ux * 4.6, e1z = hc[1] + uz * 4.6, y1 = terrainY(e1x, e1z) + 0.35;
      // ภาพเครื่องสูบน้ำจับกุ้ง (เจ้าของส่งมา 2026-12-17: harvest-pump.png 1024×745, ตัดพื้นเขียวแล้ว) ติดบนระนาบตั้งตามแนวทแยง: ปลายท่อกรอง (strainer) ถึงก้นหลุมจับ, เครื่องยนต์อยู่บนคัน
      { const Wp = 9, U = Wp / 518, Hp = 209 * U, y0 = PIT_BOTTOM + 0.12; let th = 0.15;   // U = เมตรต่อพิกเซลของภาพ
        // ชุดภาพเครื่องสูบ 4 มุม (เจ้าของส่งแผ่นภาพหลายมุมมา 2026-12-17): ข้าง / บน / หัวท้าย — เลือกแสดงตามมุมกล้อง (เฟดผสมกันตามน้ำหนักทิศ) วางเอียงตามลาดคัน ปลายกรองที่ก้นหลุม
        let dc = 6, ym = -9; for (let d = 0.5; d <= 16; d += 0.25) { const yy = terrainY(hc[0] + ux * d, hc[1] + uz * d); if (yy > ym + 0.02) { ym = yy; dc = d; } }   // ยอดคัน = จุดสูงสุดตามแนวทแยง
        for (let d = 0.5; d <= dc; d += 0.25) th = Math.max(th, Math.atan2(terrainY(hc[0] + ux * d, hc[1] + uz * d) + 0.3 - y0, d));
        th = Math.min(th, 1.1);
        const sc0 = Math.min(1.3, Math.max(0.45, (dc / Math.cos(th)) / (Wp - 0.5)));   // ปลายเครื่องยนต์พอดียอดคัน ไม่ลอยพ้นลาดด้านนอก
        const ry = -Math.atan2(uz, ux), gp = new THREE.Group(); gp.position.set(hc[0], y0, hc[1]); gp.rotation.y = ry;
        const g3 = new THREE.Group(); g3.rotation.z = th; g3.scale.setScalar(sc0); gp.add(g3);
        const xw = [Math.cos(ry), -Math.sin(ry)], zw = [Math.sin(ry), Math.cos(ry)], cth = Math.cos(th), sth = Math.sin(th), _wp = new THREE.Vector3(), yb = -0.268 * Hp;   // yb = ระดับล่างสุดของล้อเทียบแกนท่อ
        const SEL = window.__p3PumpSel = { i: -1 };   // ภาพที่เลือกตามมุมกล้อง (เลือกใบเดียว ไม่ซ้อนกัน) ; -1 = ไม่มีภาพตรงมุมนี้ → แสดงโมเดลชั่วคราวรออัปเดท 3 มิติ
        const VD = [[0, 0, 1], [0, 0, -1], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [-0.587, 0.643, 0.492], [-0.587, 0.643, -0.492], [-0.25, 0.5, 0.83], [-0.25, 0.5, -0.83], [-0.642, 0.755, -0.136], [-0.642, 0.755, 0.136], [-0.371, 0.788, 0.492], [-0.371, 0.788, -0.492]].map((v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; });   // ทิศกล้อง (a,u,z) ที่ภาพแต่ละใบถ่ายมา: ข้าง+/ข้าง−/บน/ท้ายเครื่องยนต์/ปลายกรอง/เฉียง+/เฉียง−
        const IMG_OF = [0, 0, 1, 2, 3, 4, 4, 5, 5, 6, 6, 7, 7], TH_DOT = 0.68;
        const pick = (cam) => { gp.getWorldPosition(_wp); const dx = cam.position.x - _wp.x, dy = cam.position.y - _wp.y, dz = cam.position.z - _wp.z, cx = dx * xw[0] + dz * xw[1], cz = dx * zw[0] + dz * zw[1], l = Math.hypot(dx, dy, dz) || 1,
          ca = (cx * cth + dy * sth) / l, cu = (-cx * sth + dy * cth) / l, cs = cz / l; let best = -1, bd = TH_DOT; VD.forEach((v, k) => { const d = v[0] * ca + v[1] * cu + v[2] * cs; if (d > bd) { bd = d; best = IMG_OF[k]; } }); SEL.i = best;
        };
        const mk = (idx, file, w, h, geoFn) => { const m = new THREE.MeshBasicMaterial({ map: loadAsset(file), transparent: true, alphaTest: 0.06, side: THREE.DoubleSide, depthWrite: false, depthTest: false }); S.dimMats.push(m);
          const me = new THREE.Mesh(geoFn(new THREE.PlaneGeometry(w, h)), m); me.renderOrder = 6; me.onBeforeRender = (r, sc, cam) => { pick(cam); m.opacity = SEL.i === idx ? 1 : 0; }; g3.add(me); return me; };
        mk(0, 'harvest-pump.png', Wp, Hp, (g) => g.translate(Wp / 2, 0.232 * Hp, 0));                                                              // ด้านข้าง (กลับด้านเองเมื่อมองจากอีกฝั่ง)
        mk(1, 'harvest-pump-top.png', 521 * U, 149 * U, (g) => g.rotateX(-Math.PI / 2).translate(521 * U / 2, 0.05, 0));                           // มองจากบน
        mk(2, 'harvest-pump-front.png', 172 * U, 210 * U, (g) => g.rotateY(Math.PI / 2).translate(Wp - 0.2, yb + 105 * U, 0));                     // มองจากท้ายเครื่องยนต์
        mk(3, 'harvest-pump-back.png', 172 * U, 209 * U, (g) => g.rotateY(Math.PI / 2).translate(0.3, yb + 104 * U, 0));                           // มองจากปลายท่อกรอง
        // ภาพเฉียง (4,5) เป็นภาพมุมมอง 3 มิติ → ทำเป็นป้ายหันหน้าเข้ากล้อง (หมุนรอบแกนตั้ง) ปักที่ปลายกรอง; กลับด้านภาพอัตโนมัติให้เครื่องยนต์อยู่ฝั่งเดียวกับที่เห็นจริง
        const gB = new THREE.Group(); gB.position.copy(gp.position); gB.scale.setScalar(sc0); S.primTall.add(gB); S.pumpImgs = [gp, gB]; S.glbLoaded = false;
        const bb = (idx, file, Wo, Ho, ax, ay, sg = 1) => { const m = new THREE.MeshBasicMaterial({ map: loadAsset(file), transparent: true, alphaTest: 0.06, side: THREE.DoubleSide, depthWrite: false, depthTest: false }); S.dimMats.push(m);
          const me = new THREE.Mesh(new THREE.PlaneGeometry(Wo, Ho).translate(Wo * (0.5 - ax), Ho * (ay - 0.5), 0), m); me.renderOrder = 6;
          me.onBeforeRender = (r, sc, cam) => { pick(cam); m.opacity = SEL.i === idx ? 1 : 0; if (SEL.i !== idx) return; const hx = cam.position.x - gB.position.x, hz = cam.position.z - gB.position.z, l = Math.hypot(hx, hz) || 1; me.rotation.y = Math.atan2(hx, hz); me.scale.x = (xw[0] * (hz / l) - xw[1] * (hx / l)) >= 0 ? sg : -sg; me.updateMatrix(); me.matrixWorld.multiplyMatrices(gB.matrixWorld, me.matrix); };
          gB.add(me); return me; };
        bb(4, 'harvest-pump-obl.png', 8.4, 8.4 * 530 / 640, 0.102, 0.895);      // เฉียงสูง
        bb(5, 'harvest-pump-obl2.png', 9.4, 9.4 * 305 / 640, 0.059, 0.659);     // เฉียงต่ำ (เห็นล้อ)
        bb(6, 'harvest-pump-a.png', 8.2 * 392 / 795, 8.2, 0.863, 0.941, -1);    // มองจากหน้าปลายกรอง เงยสูง (348°/49° และกลับด้าน 12°)
        bb(7, 'harvest-pump-b.png', 8.8, 8.8 * 518 / 640, 0.065, 0.937);        // เฉียงสูงมาก (53°/52° และ 307°)
        // โมเดล 3 มิติจริงของเครื่องสูบ (ไฟล์ /sim-assets/harvest-pump.glb — ถ้ามีไฟล์ จะใช้แทนภาพแบนทุกมุม) : หาแกนท่อ = ด้านยาวสุดของกล่อง, ด้านเครื่องยนต์ = ปลายที่สูงกว่า, ปรับให้ปลายกรองอยู่จุดหมุน ความยาวรวม 8.5 ม.
        if (THREE.GLTFLoader) fetch('/sim-assets/harvest-pump.glb', { method: 'HEAD' }).then((rs) => { if (!rs.ok) return; new THREE.GLTFLoader().load('/sim-assets/harvest-pump.glb', (gl) => {
          // เตรียมโมเดล: เอา transform ของโหนดอบเข้าเรขาคณิต, หมุนให้แกนยาว=x และเครื่องยนต์อยู่ +x, ขยายตัวรถ 1.4 เท่า, ยืดช่วงท่อตรงให้ปลายกรองถึงหลุมจับ (ปลายท่อยาวเท่าที่ต้องการให้เครื่องยนต์พอดียอดคัน)
          gl.scene.updateMatrixWorld(true); const ms = []; gl.scene.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.attributes.position) ms.push(o); });
          const flat = new THREE.Group(); ms.forEach((m) => { m.geometry = m.geometry.clone(); m.geometry.applyMatrix4(m.matrixWorld); m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1); flat.add(m);
            const m0 = m.material; m.material = new THREE.MeshLambertMaterial({ map: m0.map || null, color: m0.color ? m0.color.clone() : 0xaaaaaa, transparent: !!m0.transparent, opacity: m0.opacity == null ? 1 : m0.opacity, alphaTest: m0.alphaTest || 0, side: m0.side, emissive: 0x2a2a2a, emissiveMap: m0.map || null }); S.dimMats.push(m.material); });
          const bbox = () => { const b0 = new THREE.Box3(); ms.forEach((m) => { m.geometry.computeBoundingBox(); b0.union(m.geometry.boundingBox); }); return b0; };
          let bx = bbox(), sz = bx.getSize(new THREE.Vector3()); if (sz.z > sz.x) { ms.forEach((m) => m.geometry.rotateY(Math.PI / 2)); bx = bbox(); }
          { const mid = (bx.min.x + bx.max.x) / 2, v = new THREE.Vector3(); let hl = 0, nl = 0, hh = 0, nh = 0; ms.forEach((m) => { const ps = m.geometry.attributes.position; for (let i = 0; i < ps.count; i += 3) { v.fromBufferAttribute(ps, i); if (v.x < mid) { hl += v.y; nl++; } else { hh += v.y; nh++; } } }); if (nl && nh && hh / nh < hl / nl) { ms.forEach((m) => m.geometry.rotateY(Math.PI)); bx = bbox(); } }
          const L = bx.max.x - bx.min.x, k = 8.5 * 1.18 / L, wantTot = Math.min(24, dc / Math.cos(th)), ext = (typeof window.__pumpPipeExt === 'number' ? window.__pumpPipeExt : Math.max(0, wantTot - 8.5 * 1.18)) / k;   // ext = ความยาวท่อที่ต้องเพิ่ม (หน่วยโมเดล)
          { const xa = bx.min.x + 0.16 * L, xb = bx.min.x + 0.26 * L; ms.forEach((m) => { const ps = m.geometry.attributes.position; for (let i = 0; i < ps.count; i++) { const x = ps.getX(i); ps.setX(i, x <= xa ? x : x >= xb ? x + ext : xa + (x - xa) * (1 + ext / (xb - xa))); } ps.needsUpdate = true; m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere(); }); bx = bbox(); }
          const tipY = bx.min.y + (bx.max.y - bx.min.y) * 0.18, holder = new THREE.Group(); holder.scale.setScalar(k); holder.position.set(-bx.min.x * k, -tipY * k, -((bx.min.z + bx.max.z) / 2) * k); holder.add(flat);
          gp.visible = false; gB.visible = false; { const gpm = new THREE.Group(); gpm.position.copy(gp.position); gpm.rotation.y = gp.rotation.y; const g3m = new THREE.Group(); g3m.rotation.z = th; g3m.add(holder); gpm.add(g3m); S.pumpG.add(gpm); S.pumpMain = gpm; S.glbLoaded = true; S.hvFx = makeHvFx(g3m, (bx.max.x - bx.min.x) * k); } if (S.pumpTopFlat) S.pumpTopFlat.visible = false; window.__pumpGlbLoaded = true; window.__pumpGlbInfo = { L, k, ext, extM: ext * k, wantTot }; }, undefined, () => { /* ไม่มีไฟล์/โหลดไม่ได้ → ใช้ชุดภาพเดิม */ }); }).catch(() => {});
        // โมเดลชั่วคราว (โชว์เฉพาะมุมที่ยังไม่มีภาพ): ท่อ + กล่องสีน้ำเงิน + เครื่องดำ
        { const tm = [0x9aa3a8, 0x3f6fc0, 0x1b1f22].map((c) => { const m = new THREE.MeshLambertMaterial({ color: c, transparent: true }); mkMat(m); return m; });
          const ph = (geo, mi, x, y, z) => { const me = new THREE.Mesh(geo, tm[mi]); me.position.set(x, y, z); me.onBeforeRender = (r, sc, cam) => { pick(cam); const o = SEL.i < 0 ? 1 : 0; tm[0].opacity = tm[1].opacity = tm[2].opacity = o; }; g3.add(me); };
          ph(new THREE.CylinderGeometry(0.25, 0.25, 5.4, 14).rotateZ(Math.PI / 2), 0, 3.0, 0.05, 0); ph(new THREE.BoxGeometry(1.9, 0.9, 1.3), 1, 6.4, 0.45, 0); ph(new THREE.BoxGeometry(1.1, 1.2, 1.0), 2, 7.6, 1.2, 0); }
        // สัญลักษณ์หลุมจับกุ้ง (โชว์เมื่อ "โหมดจับกุ้ง" ปิด แทนเครื่องสูบ) — ป้ายลูกศรชี้ลงลอยเหนือหลุมจับ
        { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g2 = cv.getContext('2d'); g2.fillStyle = 'rgba(10,20,40,.80)'; g2.beginPath(); g2.arc(64, 64, 56, 0, 6.283); g2.fill(); g2.lineWidth = 7; g2.strokeStyle = '#ffb454'; g2.stroke(); g2.fillStyle = '#ffb454'; g2.beginPath(); g2.moveTo(64, 94); g2.lineTo(34, 58); g2.lineTo(53, 58); g2.lineTo(53, 32); g2.lineTo(75, 32); g2.lineTo(75, 58); g2.lineTo(94, 58); g2.closePath(); g2.fill();
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthTest: false })); sp.scale.set(2.6, 2.6, 1); sp.position.set(hc[0], Math.max(-MAXD + cfg.water, 0) + 1.6, hc[1]); sp.renderOrder = 45; S.pitSprite = sp; S.pumpG.add(sp); }
        S.primTall.add(gp); }
      // มุมมองจากบนตรงๆ (มือถือ/แนวราบ): ใช้ภาพมองจากด้านบนของเครื่องสูบ (เดิมเป็นแท่งสี่เหลี่ยมสีฟ้า) ยาวเท่าโมเดล 3 มิติ (8.5×1.18 ม.) ปลายกรองที่ศูนย์หลุมจับ
      { const pk = new THREE.Mesh(new THREE.SphereGeometry(5.5, 10, 8), new THREE.MeshBasicMaterial({ visible: false })); pk.position.set(hc[0] + ux * 4, 1.0, hc[1] + uz * 4); S.pumpG.add(pk); S.hvPumpPick = pk; }   // กล่องแตะเครื่องสูบจับกุ้ง
      { const Wt = 8.5 * 1.18, Ht = Wt * 149 / 521, tm = new THREE.MeshBasicMaterial({ map: loadAsset('harvest-pump-top.png'), transparent: true, alphaTest: 0.06, side: THREE.DoubleSide, depthWrite: false }); S.dimMats.push(tm);
        const tp = new THREE.Mesh(new THREE.PlaneGeometry(Wt, Ht).rotateX(-Math.PI / 2), tm); tp.position.set(hc[0] + ux * Wt / 2, y1 + 0.3, hc[1] + uz * Wt / 2); tp.rotation.y = -Math.atan2(uz, ux); tp.renderOrder = 6; S.decalsTall.add(tp); S.pumpTopFlat = tp; } }
    // โรงสูบน้ำ 2 จุด (ภาพจาก Gemini 2026-12-03): ริมคลองธรรมชาติ (คลอง→บ่อพัก) และมุมบ่อพักด้านบ่อเลี้ยง (บ่อพัก→บ่อเลี้ยง) — แตะเพื่อเลือกเครื่องสูบ (เหมือนปุ่มเฟืองหน้าภาพรวม) และมีฟันเฟืองหมุนตอนสูบทำงาน
    { const ixC = F.res.cx + 15; let pzC = -112; { let bd = 1e9; F.canalPts.forEach((p) => { const dd = Math.abs(p.x - ixC); if (dd < bd) { bd = dd; pzC = p.z; } }); }
      const spots = [{ id: '__pumpC', x: ixC, z: pzC + F.cw / 2 + 6.5, gear: 'pumpGearC' }, { id: '__pumpR', x: F.res.cx + F.res.a + 9, z: F.res.cz + 7, gear: 'pumpGearR' }, { id: '__pumpO', x: F.res.cx - F.res.a * 0.72, z: F.res.cz - F.res.b - 9, gear: 'pumpGearO' }];   /* __pumpO = มุมซ้ายบนของบ่อพัก สูบบ่อพักทิ้งลงคลอง ; __pumpR ย้ายมาแนวเดียวกับถังจุลินทรีย์ (z=7) ตรงข้ามถัง — เจ้าของสั่ง 2026-12-17 ให้เลือกอุปกรณ์/เติมน้ำโดยไม่ต้องเลื่อนจอ (บนมือถือเดิมถูกแผงซ้ายบนบัง) */
      spots.forEach((q) => { (S.obst || (S.obst = [])).push({ x: q.x, z: q.z, r: 5.5 }); const gy = Math.max(0.0, groundY(q.x, q.z)), sz = 8.4, hh = sz * 1.022;
        const phSpr = pumpSprite('eq-pumphouse.png', q.x, gy, q.z, sz, 1.022); wg.add(phSpr); S.guideA.pump.push({ x: q.x, y: gy + hh * 0.55, z: q.z });
        // โรงสูบน้ำโมเดล 3 มิติ (เจ้าของสั่งเปลี่ยน 2026-12-18): sim-assets/pump-house.glb แทนภาพบ้านเดิม (ภาพเดิมเป็นตัวสำรองถ้าโหลดไม่ได้) ; หันด้านหน้าไปทางน้ำ ; ยาว 7.5 ม.
        if (THREE.GLTFLoader) { const PH = window.__PH || (window.__PH = { base: null, loading: false, q: [] }), it = { q, gy, phSpr, wg }; q.__phIt = it;
          const place = (it2) => { const m = PH.base.clone(true), hold = new THREE.Group(), bx = PH.bx, sz2 = PH.sz; m.position.set(-(bx.min.x + bx.max.x) / 2, -bx.min.y, -(bx.min.z + bx.max.z) / 2); if (sz2.z > sz2.x) m.rotation.y = Math.PI / 2; hold.add(m); hold.scale.setScalar(PH.kk);
            // ปลายท่อดูด (ฝั่ง -x ของโมเดล = ท่อเขียว/ตะแกรง ; หมุน +π ให้ชี้เข้าน้ำ) ต้องจุ่มน้ำ (เจ้าของสั่ง 2026-12-18): หันปลายท่อเข้าหาน้ำ, เลื่อนเครื่องให้ปลายท่อยื่นเลยขอบน้ำ ~1.2 ม., แล้วต่อท่ออ่อนทอดลงไปใต้ผิวน้ำ
            const tgt = { __pumpC: [0, -1], __pumpR: [-1, 0], __pumpO: [0, 1] }[it2.q.id] || [0, 1], e = Math.max(0, farmSample(it2.q.x, it2.q.z).d || 0), half = PH.kk * Math.max(PH.sz.x, PH.sz.z) / 2, sh = Math.max(-3, Math.min(14, e + 0.3 - half)), cx2 = it2.q.x + tgt[0] * sh, cz2 = it2.q.z + tgt[1] * sh, gy2 = (() => { const h = farmSample(cx2, cz2).h; return Number.isFinite(h) ? h : Math.max(0.0, groundY(cx2, cz2)); })();   // ความสูงพื้นจริง (ไม่ตัดที่ −0.5) → ล้อแตะพื้นลาดคัน
            const tpx = cx2 + tgt[0] * half * 0.9, tpz = cz2 + tgt[1] * half * 0.9, yT = farmSample(tpx, tpz).h, yC = gy2, pitch = typeof window.__pumpPitch === 'number' ? window.__pumpPitch : 0.32;   // วางบนคันบ่อ แล้วก้มหัวท่อดูดลง ~18° ให้ปลายท่ออยู่ในน้ำ (เจ้าของสั่ง 2026-12-18; ปรับได้ที่ window.__pumpPitch)   // เอียงตามความลาดของพื้น (ล้อนอนบนลาด) ปลายท่อดูดชี้ลงน้ำ   // ก้มหัวท่อดูดลงให้ปลายท่อจมน้ำ (เจ้าของสั่ง: ตูดท่อต้องอยู่ในน้ำ)
            hold.position.set(cx2, gy2, cz2); hold.rotation.order = 'YXZ'; hold.rotation.set(0, Math.atan2(-tgt[1], tgt[0]) + Math.PI + (typeof window.__pumpHouseRot === 'number' ? window.__pumpHouseRot : 0), pitch);
            it2.pos = { x: cx2, z: cz2, gy: gy2 }; if (it2.apply) it2.apply(); const tipx = cx2 + tgt[0] * half, tipz = cz2 + tgt[1] * half; it2.wg.add(hold);
            // (เอาท่อดูดต่อยาวที่ผมเพิ่มออกแล้ว — เจ้าของสั่งซ่อน ใช้การก้มหัวท่อแทน)
            it2.phSpr.visible = false;
            // น้ำไหลออกปากท่อตอนสูบ (เจ้าของสั่ง 2026-12-18): อนุภาคน้ำพุ่งออกปลายท่อออก (ฝั่งตรงข้ามท่อดูด) แล้วตกลงพื้น — โชว์เมื่อเฟืองหมุน (เครื่องกำลังสูบ)
            { const N = 48, ox = cx2 - tgt[0] * half, oz = cz2 - tgt[1] * half, oy = gy2 + 0.9 + half * Math.sin(pitch), pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), age = new Float32Array(N), life = new Float32Array(N); for (let i = 0; i < N; i++) { age[i] = Math.random(); life[i] = 0.7 + Math.random() * 0.4; pos[i * 3] = ox; pos[i * 3 + 1] = oy; pos[i * 3 + 2] = oz; }
              const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcdeeff, size: 0.42, transparent: true, opacity: 0.85, depthWrite: false })); pts.frustumCulled = false; pts.visible = false; it2.wg.add(pts);
              (S.phFx || (S.phFx = [])).push({ pts, pos, vel, age, life, N, ox, oy, oz, out: [-tgt[0], -tgt[1]], gearOf: () => S[it2.q.gear] }); }
            };
          if (PH.base) place(it); else { PH.q.push(it); if (!PH.loading) { PH.loading = true; new THREE.GLTFLoader().load('/sim-assets/pump-house.glb', (g2) => {
            const base = g2.scene; base.traverse((o) => { if (o.isMesh && o.material) { const m0 = o.material; o.material = new THREE.MeshLambertMaterial({ map: m0.map || null, color: m0.color ? m0.color.clone() : 0xcccccc, transparent: !!m0.transparent, opacity: m0.opacity == null ? 1 : m0.opacity, alphaTest: m0.alphaTest || 0, side: m0.side, emissive: 0x2a2a2a, emissiveMap: m0.map || null }); } });
            PH.base = base; PH.bx = new THREE.Box3().setFromObject(base); PH.sz = PH.bx.getSize(new THREE.Vector3()); PH.kk = (typeof window.__pumpHouseLen === 'number' ? window.__pumpHouseLen : 7.5) / Math.max(PH.sz.x, PH.sz.z); PH.q.forEach(place); PH.q = []; }, undefined, () => { PH.loading = false; /* ข้าม: ใช้ภาพเดิม */ }); } } }
        const pk = new THREE.Mesh(new THREE.SphereGeometry(4.6, 10, 8), new THREE.MeshBasicMaterial({ visible: false })); pk.position.set(q.x, gy + hh * 0.45, q.z); pk.userData.eqId = q.id; wg.add(pk); S.picks.push(pk);
        const gg = new THREE.Sprite(gearMat()); gg.scale.set(1.2, 1.2, 1); gg.position.set(q.x, gy + hh + 1.4, q.z); gg.renderOrder = 41; gg.visible = false; wg.add(gg); S[q.gear] = gg; { const ph = q.__phIt; if (ph) { ph.apply = () => { if (ph.pos) { pk.position.set(ph.pos.x, ph.pos.gy + 1.4, ph.pos.z); gg.position.set(ph.pos.x, ph.pos.gy + 3.6, ph.pos.z); } }; ph.apply(); } } }); }
    { const bx = F.res.cx, bz = F.res.cz + F.res.b + 9;   // ถังบ่อพัก: ถังลงปูน (ใหญ่) + ถังลงจุลินทรีย์ (เล็ก) กลางบ่อพักด้านล่าง
      [{ id: '__tankR', x: bx - 7, big: true }, { id: '__ptankR', x: bx + 7, big: false }].forEach((q) => { const gy = Math.max(0, groundY(q.x, bz)), w = q.big ? 5.0 : 2.5, hh = w * 502 / 482;
        if (!S.primTall.userData[q.id]) { S.primTall.userData[q.id] = 1;   /* ตัวถังอยู่ในกลุ่มถาวร สร้างครั้งเดียว ไม่งั้นซ้อนเพิ่มทุกครั้งที่น้ำเปลี่ยนระดับ (หน่วยความจำรั่ว) */
        decal('eq-tank.png', w, hh, q.x, gy + (q.big ? 2.63 : 1.23), bz, 0, S.decalsTall); shadowDecal('eq-tank.png', w, hh, q.x - (q.big ? 1.4 : 0.7), gy, bz - (q.big ? 1.1 : 0.55), 0, S.decals, 0.32);
        { const rb = q.big ? 2.3 : 1.15, hb = q.big ? 2.3 : 1.3, bd = new THREE.Mesh(new THREE.CylinderGeometry(rb, rb, hb, q.big ? 28 : 24), mkMat(new THREE.MeshLambertMaterial({ color: 0x2f6fe0 }))); bd.position.set(q.x, gy + hb / 2, bz); S.primTall.add(bd);   // โมเดล 3 มิติ (โชว์ตอนมุมเอียง/สำรวจ — ภาพแบนโชว์เฉพาะมองจากบน)
          const ld = new THREE.Mesh(new THREE.CylinderGeometry(rb * 0.87, rb * 0.87, q.big ? 0.25 : 0.18, q.big ? 28 : 24), mkMat(new THREE.MeshLambertMaterial({ color: 0x3f80f0 }))); ld.position.set(q.x, gy + hb + (q.big ? 0.12 : 0.09), bz); S.primTall.add(ld); }
        }
        const pk = new THREE.Mesh(new THREE.SphereGeometry(q.big ? 4.4 : 2.6, 10, 8), new THREE.MeshBasicMaterial({ visible: false })); pk.position.set(q.x, gy + (q.big ? 2.2 : 1.6), bz); pk.userData.eqId = q.id; wg.add(pk); S.picks.push(pk);
        const cvs = document.createElement('canvas'); cvs.width = 320; cvs.height = q.big ? 178 : 118; const tx = new THREE.CanvasTexture(cvs), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true })); sp.scale.set(7.4, q.big ? 4.12 : 2.73, 1); sp.position.set(q.x, gy + (q.big ? 8.4 : 6.0), bz); sp.renderOrder = 40; wg.add(sp);
        const gr = new THREE.Sprite(gearMat()); gr.scale.set(q.big ? 1.1 : 1.0, q.big ? 1.1 : 1.0, 1); gr.position.set(q.x, gy + (q.big ? 3.7 : 2.6), bz);   /* ฟันเฟืองชิดฝาถัง (เจ้าของสั่ง 2026-12-28) */ gr.renderOrder = 41; gr.visible = false; wg.add(gr);
        if (q.big) { S.tankLblR = { c: cvs, tx, last: '' }; S.tankGearR = gr; } else { S.ptankLblR = { c: cvs, tx, last: '' }; S.ptankGearR = gr; }
        // จุดปล่อยลงบ่อพัก (วงฟ้า = ปูน/สารเคมี • วงส้ม = จุลินทรีย์) + ท่อจากถังไปจุดปล่อย (ท่อมีแถบน้ำวิ่งตอนเปิดวาล์ว) — ตำแหน่งคงที่หน้าถัง
        if ((cfg.resLevel || 0) > 0.05) { const ywR = -MAXD + cfg.resLevel, r = (cfg.relR && (q.big ? cfg.relR.chem : cfg.relR.mic)) || { x: q.x, z: F.res.cz + F.res.b * 0.6 }, col = q.big ? 0x3ab8ff : 0xff8a1f, solid = !q.big;
          const g2 = new THREE.Group(), mt = (o) => new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: o });
          const ring = new THREE.Mesh(new THREE.RingGeometry(solid ? 1.0 : 1.15, solid ? 1.25 : 1.65, 40), mt(0.95)); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 22; g2.add(ring);
          const dot = new THREE.Mesh(new THREE.CircleGeometry(solid ? 0.8 : 0.3, 24), mt(0.95)); dot.rotation.x = -Math.PI / 2; dot.position.y = 0.01; dot.renderOrder = 22; g2.add(dot); g2.position.set(r.x, ywR + 0.4, r.z); wg.add(g2);
          { const pk2 = new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); pk2.position.set(r.x, ywR + 0.4, r.z); pk2.userData.eqId = q.big ? '__relRC' : '__relRM'; wg.add(pk2); S.picks.push(pk2); }   // แตะ/ลากจุดปล่อยได้เหมือนบ่อเลี้ยง
          const trd = q.big ? 2.3 : 1.15, pa = new THREE.Vector3(q.x, gy + (q.big ? 1.55 : 1.0), bz - trd), pb = new THREE.Vector3(r.x, ywR + 0.55, r.z); wg.add(flowPipe(pa, pb, 0.07, q.big ? 'relR:C' : 'relR:M', q.big ? new THREE.Vector3(0.3, 0.8, 1.0) : new THREE.Vector3(1.0, 0.6, 0.2)));
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.3, 8), new THREE.MeshBasicMaterial({ color: col, depthTest: false })); cone.position.copy(pa.clone().add(pb).multiplyScalar(0.5)); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pb.clone().sub(pa).normalize()); wg.add(cone);
          const lc = document.createElement('canvas'); lc.width = 190; lc.height = 50; { const g3 = lc.getContext('2d'); g3.fillStyle = 'rgba(11,15,30,.55)'; g3.fillRect(2, 2, 186, 46); g3.strokeStyle = q.big ? '#3ab8ff' : '#ff8a1f'; g3.lineWidth = 3; g3.strokeRect(2, 2, 186, 46); g3.fillStyle = '#fff'; g3.font = 'bold 26px sans-serif'; g3.textAlign = 'center'; g3.fillText(q.big ? 'ลงปูน' : 'ลงจุลินทรีย์', 95, 34); }
          const lsp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(lc), depthTest: false, transparent: true })); lsp.scale.set(4.4, 1.16, 1); lsp.position.set(r.x, ywR + 2.6, r.z); lsp.renderOrder = 42; wg.add(lsp); } }); }
    { const tx0 = -dxAt(RAMP + 1.2), pk0 = new THREE.Mesh(new THREE.SphereGeometry(4.4, 10, 8), new THREE.MeshBasicMaterial({ visible: false })); pk0.position.set(tx0, 2.2, 0); pk0.userData.eqId = '__tank'; wg.add(pk0); S.picks.push(pk0);
      const pk1 = new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 8), new THREE.MeshBasicMaterial({ visible: false })); pk1.position.set(tx0, 1.6, 7); pk1.userData.eqId = '__ptank'; wg.add(pk1); S.picks.push(pk1); S.guideA.tank.push({ x: tx0, y: 3.2, z: 0, s: 3.4 }); S.guideA.tankP.push({ x: tx0, y: 2.4, z: 7, s: 1.9 });   /* วงเล็กพอดีขอบถังแต่ละใบ (เจ้าของสั่ง 2026-12-11) */
      const c5 = document.createElement('canvas'); c5.width = 320; c5.height = 118; const t5 = new THREE.CanvasTexture(c5), sp5 = new THREE.Sprite(new THREE.SpriteMaterial({ map: t5, depthTest: false, transparent: true })); sp5.scale.set(7.4, 2.73, 1); sp5.position.set(tx0, 6.0, 7); sp5.renderOrder = 40; wg.add(sp5); S.ptankLbl = { c: c5, tx: t5, last: '' };
      const gp = new THREE.Sprite(gearMat()); gp.scale.set(1.0, 1.0, 1); gp.position.set(tx0, 2.6, 7); gp.renderOrder = 41; gp.visible = false; wg.add(gp); S.ptankGear = gp;
      const c3 = document.createElement('canvas'); c3.width = 320; c3.height = 178; const t3 = new THREE.CanvasTexture(c3), sp3 = new THREE.Sprite(new THREE.SpriteMaterial({ map: t3, depthTest: false, transparent: true })); sp3.scale.set(7.4, 4.12, 1); sp3.position.set(tx0, 8.4, 0); sp3.renderOrder = 40; wg.add(sp3); S.tankLbl = { c: c3, tx: t3, last: '' };
      const gt = new THREE.Sprite(gearMat()); gt.scale.set(1.1, 1.1, 1); gt.position.set(tx0, 3.7, 0); gt.renderOrder = 41; gt.visible = false; wg.add(gt); S.tankGear = gt; }
    S.relLbls = [];
    if (cfg.rel && has) {   // จุดปล่อยจากถัง: วงแถบสีฟ้า = ถังผสมปูน/สารเคมี • จุดสีส้ม = ถังจุลินทรีย์ (ย้ายได้) + ท่อจากถังไปจุดปล่อย
      const tx1 = -dxAt(RAMP + 1.2);
      const mkMark = (r, col, solid, id, tz, key, tint) => {
        const g = new THREE.Group(), mat = (o) => new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: o });
        const ring = new THREE.Mesh(new THREE.RingGeometry(solid ? 1.0 : 1.15, solid ? 1.25 : 1.65, 40), mat(0.95)); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 22; g.add(ring);
        const dot = new THREE.Mesh(new THREE.CircleGeometry(solid ? 0.8 : 0.3, 24), mat(0.95)); dot.rotation.x = -Math.PI / 2; dot.position.y = 0.01; dot.renderOrder = 22; g.add(dot);
        g.position.set(r.x, yw + 0.4, r.z); wg.add(g);
        const pk = new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); pk.position.set(r.x, yw + 0.4, r.z); pk.userData.eqId = id; wg.add(pk); S.picks.push(pk);
        const trd = tz === 0 ? 2.3 : 1.15, tyy = tz === 0 ? 1.55 : 1.0, ddx = r.x - tx1, ddz = r.z - tz, dL = Math.hypot(ddx, ddz) || 1;   // ท่อออกจากผนังถังด้านที่หันไปหาจุดปล่อย
        const pa = new THREE.Vector3(tx1 + ddx / dL * trd, tyy, tz + ddz / dL * trd), pb = new THREE.Vector3(r.x, yw + 0.55, r.z); wg.add(flowPipe(pa, pb, 0.07, key, tint));
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.3, 8), new THREE.MeshBasicMaterial({ color: col, depthTest: false })); cone.position.copy(pa.clone().add(pb).multiplyScalar(0.5)); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pb.clone().sub(pa).normalize()); wg.add(cone);
        const cv = document.createElement('canvas'); cv.width = 190; cv.height = 50; const tx = new THREE.CanvasTexture(cv), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true })); sp.scale.set(4.4, 1.16, 1); sp.position.set(r.x, yw + 2.6, r.z); sp.renderOrder = 42; sp.visible = false; wg.add(sp); S.relLbls.push({ kind: id, r, sp, cv, tx, last: '' });
      };
      if (cfg.water > 0.35) mkMark(cfg.rel.chem, 0x3ab8ff, false, '__relC', 0, 'rel:C', new THREE.Vector3(0.3, 0.8, 1.0));  if (cfg.water > 0.35) mkMark(cfg.rel.mic, 0xff8a1f, true, '__relM', 7, 'rel:M', new THREE.Vector3(1.0, 0.6, 0.2));
      // จุดดูดเลนของปั๊มดูดเลนแต่ละตัว: วงสีน้ำตาลทองรัศมี 0.5 ม. + เส้นสายดูดจากตัวปั๊ม (ลาก/ย้ายได้จากแท็บ "ย้าย" ของปั๊ม)
      (cfg.equip || []).filter((q) => q.type === 'sludgepump').forEach((q) => {
        const sx = q.sx != null ? q.sx : q.x, sz = q.sz != null ? q.sz : q.z, col = 0xd9a441, g = new THREE.Group(), mt = (o) => new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: o });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.62, 36), mt(0.95)); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 23; g.add(ring);
        const dot = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), mt(0.95)); dot.rotation.x = -Math.PI / 2; dot.position.y = 0.01; dot.renderOrder = 23; g.add(dot); g.position.set(sx, yw + 0.4, sz); wg.add(g);
        const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(q.x, yw + 0.4, q.z), new THREE.Vector3(sx, yw + 0.4, sz)]), new THREE.LineBasicMaterial({ color: col, depthTest: false, transparent: true, opacity: 0.8 })); ln.renderOrder = 22; wg.add(ln);
        const pk = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); pk.position.set(sx, yw + 0.4, sz); pk.userData.eqId = '__slp:' + q.id; wg.add(pk); S.picks.push(pk);
      });
    }
    // ปั๊มที่ผู้เล่นวาง + ท่อ (ท่อมีแถบน้ำวิ่งตามทิศทางการไหล + ลูกศรชี้ปลายทาง)
    S.pipeMats = S.pipeMats.filter((p) => String(p.key).indexOf('eq:') !== 0);
    S.lamps = [];
    const eqOne = (e, cfg, wg, yw, has) => {
      if (e.type === 'streetlight') { buildLamp(e, wg); return; }
      const v = eqv(e); if (!v) return;
      const rvE = e.pond === 'reservoir', ywE = rvE ? -MAXD + (cfg.resLevel || 0) : yw, ground = !!GROUND_T[e.type], fl = e.type === 'tray', gy = ground ? groundY(e.x, e.z) : (UNDER_T[e.type] ? Math.max(floorY(e.x, e.z), yw - 3) + 0.06 : ywE + 0.05);
      if (!ground && !(rvE ? (cfg.resLevel || 0) > 0.05 : has)) return;
      if (fl) { const tm = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 6, 24), new THREE.MeshBasicMaterial({ color: 0x20262e })); tm.rotation.x = Math.PI / 2; tm.position.set(e.x, gy + 0.05, e.z); wg.add(tm); }
      wg.add(pumpSprite(v[0], e.x, e.type === 'ntu' ? gy - 0.7 : gy, e.z, v[1], v[2]));
      if (LAMP_T[e.type]) {
        const lamp = new THREE.Sprite(lampMat(e.on)); lamp.scale.set(0.75, 0.75, 1); lamp.userData.icon = true; lamp.renderOrder = 45; lamp.position.set(e.x, gy + v[1] * v[2] + 1.0, e.z); wg.add(lamp);
        if (e.on) { const gr = new THREE.Sprite(gearMat()); gr.scale.set(0.85, 0.85, 1); gr.position.set(e.x, gy + v[1] * v[2] + 2.7, e.z); gr.renderOrder = 30; wg.add(gr); }
      }
      if (e.type === 'feeder') {   // ตัวบอกสถานะ: ปิด = ไฟเทา • เปิดรอหว่านตามเวลา = ฟันเฟืองหมุน • กำลังหว่าน = ไฟเขียวกระพริบ
        const iy = gy + v[1] * v[2] + 2.0, lOff = new THREE.Sprite(lampMat(false)), lOn = new THREE.Sprite(lampMat(true)), gr = new THREE.Sprite(gearMat());
        [lOff, lOn].forEach((q) => { q.scale.set(0.8, 0.8, 1); q.position.set(e.x, iy, e.z); q.renderOrder = 45; wg.add(q); }); gr.scale.set(0.9, 0.9, 1); gr.position.set(e.x, iy, e.z); gr.renderOrder = 30; wg.add(gr);
        const cc = document.createElement('canvas'); cc.width = 320; cc.height = 88; const ctx2 = new THREE.CanvasTexture(cc), cd = new THREE.Sprite(new THREE.SpriteMaterial({ map: ctx2, depthTest: false, transparent: true })); cd.center.set(0, 0.5); cd.scale.set(4.0, 1.1, 1); cd.position.set(e.x, iy, e.z); cd.renderOrder = 31; wg.add(cd);
        S.feedInd.push({ e, lOff, lOn, gr, cd, cc, ctx2, last: '' });
      }
      if (e.type === 'feeder') {   // วงหว่านอาหาร (รัศมีตั้งที่เครื่อง) + เม็ดอาหารกระจายตอนหว่าน
        const rr = Number(e.rad || 5), rg = new THREE.Mesh(new THREE.RingGeometry(rr - 0.12, rr, 72), new THREE.MeshBasicMaterial({ color: 0xffd24a, side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthTest: false })); rg.rotation.x = -Math.PI / 2; rg.position.set(e.x, Math.max(gy, yw) + 0.5, e.z); rg.renderOrder = 18; rg.userData = { id: e.id, always: false }; S.selObjs.push(rg); wg.add(rg);
        if (e.on) { const fs = makeFeedCast(e, gy + v[1] * v[2] * 0.7, Math.max(gy, yw) + 0.25, rr); S.feeds.push(fs); wg.add(fs.pts); }
      }
      if (e.type === 'tray' || e.type === 'ntu') { const fp = new THREE.Mesh(new THREE.SphereGeometry(1.9, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); fp.position.set(e.x + 1.65, yw + 1.6, e.z); fp.userData.eqId = e.id; fp.userData.kind = e.type; wg.add(fp); S.picks.push(fp); }   // แตะที่ธง/เสาก็เลือกยอได้ (นิ้วบนมือถือ)
      if (e.type === 'tray' || e.type === 'ntu') {   // เสาธงเล็กๆ ที่ยอ พร้อมเลขยอกำกับ (ขนาดจริง: เสาสูง ~1.5 ม. ธงเล็ก)
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 6), new THREE.MeshBasicMaterial({ color: 0xf2f2f2 })); pole.position.set(e.x + 0.55, yw + 1.4, e.z); wg.add(pole);   // ขยายเสา/ธงให้เห็นชัดบนมือถือ (เจ้าของสั่ง 2026-12-02)
        { const rg = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.0, 28), new THREE.MeshBasicMaterial({ color: 0xff3b4a, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })); rg.rotation.x = -Math.PI / 2; rg.position.set(e.x, yw + 0.07, e.z); wg.add(rg); }   // วงแดงบอกตำแหน่งยอจริง (ถาดอยู่กลางวง ธงอยู่ข้างๆ)
        const fc = document.createElement('canvas'); fc.width = 128; fc.height = 96; { const g2 = fc.getContext('2d'); g2.fillStyle = '#e63946'; g2.fillRect(4, 8, 120, 72); g2.strokeStyle = '#fff'; g2.lineWidth = 5; g2.strokeRect(4, 8, 120, 72); g2.fillStyle = '#fff'; g2.font = 'bold 64px sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; if (e.type === 'ntu') { g2.font = 'bold 46px sans-serif'; g2.fillText('NTU', 64, 46); } else g2.fillText(String(e.no || '?'), 64, 46); }
        const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(fc), depthTest: false, transparent: true })); fl.scale.set(2.2, 1.65, 1); fl.position.set(e.x + 0.55 + 1.1, yw + 2.45, e.z); fl.renderOrder = 22; wg.add(fl);
      }
      // จุดแตะเลือกอุปกรณ์ให้พอดีตัวเครื่อง (เจ้าของสั่ง 2026-12-02: ยอที่วางในวงเครื่องหว่านต้องแตะโดนยอ ไม่ใช่ไปเปิดตั้งค่าเครื่องหว่าน)
      const hh = v[1] * v[2], pr = e.type === 'tray' || e.type === 'ntu' ? 2.6 : e.type === 'feeder' ? 3.2 : Math.max(3, hh / 2 + 0.8, v[1] / 2 + 0.8), pick = new THREE.Mesh(new THREE.SphereGeometry(pr, 10, 8), new THREE.MeshBasicMaterial({ visible: false })); pick.position.set(e.x, e.type === 'feeder' ? gy + 3.0 : e.type === 'tray' || e.type === 'ntu' ? yw + 0.3 : gy + hh / 2, e.z); pick.userData.eqId = e.id; pick.userData.kind = e.type; wg.add(pick); S.picks.push(pick);
      if (e.type === 'sludgepump' || e.type === 'subpump' || e.type === 'pump_e' || e.type === 'pump_d' || e.type === 'pump_rc' || e.type === 'tray' || e.type === 'ntu') { const br = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 40), new THREE.MeshBasicMaterial({ color: 0xffd24a, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthTest: false })); br.rotation.x = -Math.PI / 2; br.position.set(e.x, Math.max(gy, yw) + 0.5, e.z); br.renderOrder = 18; br.userData = { id: e.id, always: false, blink: true }; S.selObjs.push(br); wg.add(br); }   /* อุปกรณ์เล็ก (ปั๊ม/ปั๊มดูดเลน): วงกลมกระพริบเมื่อเลือก (เจ้าของสั่ง 2026-12-15) */
      const gm = linkGeom(e); if (!gm.ok || !gm.pd || e.type === 'feeder') return;
      const air = e.type === 'blower', tint = air ? new THREE.Vector3(1, 1, 1) : null;
      const mk = (a2, b2) => {
        const pa = new THREE.Vector3(a2.x, a2.y, a2.z), pb = new THREE.Vector3(b2.x, b2.y, b2.z); wg.add(flowPipe(pa, pb, air ? 0.07 : 0.1, 'eq:' + e.id, tint));
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.7, 10), new THREE.MeshBasicMaterial({ color: air ? 0xffffff : 0x2ad4ff })); const mid = pa.clone().add(pb).multiplyScalar(0.5); cone.position.copy(mid);
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pb.clone().sub(pa).normalize()); wg.add(cone);
      };
      if (e.type === 'sludgepump') {   // ท่อฝังดิน: แสดงแค่ปลายท่อที่ขอบแหล่งน้ำปลายทาง + น้ำ/เลนพุ่งออกตอนดูด (สีตามน้ำที่ดูดออกจริง)
        let hx = gm.pd.x - e.x, hz = gm.pd.z - e.z; const hl = Math.hypot(hx, hz) || 1; hx /= hl; hz /= hl; const my = gm.pd.y + 0.9;
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 4.2, 14), new THREE.MeshBasicMaterial({ color: 0x8793a6 })); pipe.rotation.z = Math.PI / 2; pipe.rotation.y = -Math.atan2(hz, hx); pipe.position.set(gm.pd.x - hx * 1.9, my, gm.pd.z - hz * 1.9); wg.add(pipe);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.12, 8, 16), new THREE.MeshBasicMaterial({ color: 0x2a2f38 })); ring.rotation.y = Math.PI / 2 - Math.atan2(hz, hx); ring.position.set(gm.pd.x + hx * 0.1, my, gm.pd.z + hz * 0.1); wg.add(ring);
        window.__p3Mouth = { x: gm.pd.x, z: gm.pd.z, y: gm.pd.y };
        if (e.on && !(e.link && e.link.ok === false)) { const dp = makeDischarge(gm.pd.x + hx * 0.4, my, gm.pd.z + hz * 0.4, hx, hz, gm.pd.y - 0.1, e); S.sprays.push(dp); wg.add(dp.pts); }
        return;
      }
      if (e.type === 'subpump' || e.type === 'sludgepump' || air) mk(gm.pm, gm.pd); else { mk(gm.ps, gm.pm); mk(gm.pm, gm.pd); }
      if (air && has && gm.diff && gm.diff.length) {   // ท่อกระจายอากาศก้นบ่อ + ฟองอากาศตามแนวท่อ
        const last = gm.diff[gm.diff.length - 1], fy = (x, z) => Math.max(floorY(x, z), yw - 3) + 0.12, A0 = new THREE.Vector3(gm.pd.x, fy(gm.pd.x, gm.pd.z), gm.pd.z), B0 = new THREE.Vector3(last.x, fy(last.x, last.z), last.z);
        const dl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, A0.distanceTo(B0), 8), new THREE.MeshBasicMaterial({ color: 0x1b2230 })); dl.position.copy(A0).add(B0).multiplyScalar(0.5); dl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B0.clone().sub(A0).normalize()); wg.add(dl);
        if (e.on && window.PondFX) gm.diff.forEach((p) => addFx(PondFX.createBubbles({ count: 70, center: { x: p.x, z: p.z }, radius: 1.1, floorY: fy(p.x, p.z), surfaceY: yw, size: 0.09 }), wg));
      }
    };
    (cfg.equip || []).forEach((e) => { if (!e.pend || cfg.selEq === e.id) eqOne(e, cfg, wg, yw, has); });   /* pend = รอคนงานขนไปลง ยังไม่โผล่ในบ่อ */
    /* บ่อเลี้ยงที่พัก (คุณต้น 2027-01-02 : ต้องเหมือนจริงทุกอย่าง ต่างแค่ว่าเราไปจัดการบ่อไหน) : วาดในกลุ่มที่เลื่อนไปตำแหน่งบ่อนั้น ใช้พิกัดและรูปทรงของบ่อนั้น */
    if (F.p2 && cfg.p2Eq && cfg.p2Eq.length && cfg.p2Water > 0.05 && parkedAer) {
      const off = { x: F.p2.cx, z: F.p2.cz }, root = new THREE.Group(); root.position.set(off.x, 0, off.z); wg.add(root);
      const list = cfg.p2Eq.filter((e) => e.pond !== 'reservoir').map((e) => Object.assign({}, e, { _pk: 1 }));
      const pcfg = Object.assign({}, cfg, { water: cfg.p2Water, equip: list, pumping: false, draining: false }), picks = S.picks.length, mouth = window.__p3Mouth, keepCfg = S.cfg;
      S.off = off; S.cfg = pcfg;
      try { asP2(() => { parkedAer(list, pcfg, root, off); list.forEach((e) => eqOne(e, pcfg, root, -MAXD + pcfg.water, true)); }); }
      finally { S.off = null; S.cfg = keepCfg; S.picks.length = picks; window.__p3Mouth = mouth; }   /* แตะเลือกอุปกรณ์ได้เฉพาะบ่อที่กำลังจัดการ */
    }
    {   // เรือหว่านอาหาร / คนหว่านด้วยมือ (วาดเฉพาะตอนกำลังหว่าน) + เม็ดอาหารที่สาดเป็นครึ่งวงกลมหน้าเรือ
      R.boatTex = R.boatTex || loadAsset('eq-boat.png'); R.boatTex.userData.keep = true;
      const bg = new THREE.Group(), bm = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 4.4), new THREE.MeshBasicMaterial({ map: R.boatTex, transparent: true, depthWrite: false, side: THREE.DoubleSide })); bm.rotation.x = -Math.PI / 2; bm.renderOrder = 22; bg.add(bm); bg.visible = false; wg.add(bg);
      const hc = document.createElement('canvas'); hc.width = hc.height = 64; { const g2 = hc.getContext('2d'); g2.beginPath(); g2.arc(32, 32, 29, 0, 7); g2.fillStyle = '#1b2a4e'; g2.fill(); g2.save(); g2.beginPath(); g2.arc(32, 32, 27, 0, 7); g2.clip(); g2.fillStyle = '#e8eefc'; g2.beginPath(); g2.arc(32, 25, 10, 0, 7); g2.fill(); g2.beginPath(); g2.ellipse(32, 55, 20, 17, 0, 0, 7); g2.fill(); g2.restore(); g2.lineWidth = 4; g2.strokeStyle = '#22d3ee'; g2.beginPath(); g2.arc(32, 32, 29, 0, 7); g2.stroke(); }   // ไอคอนโปรไฟล์ (หัว+ไหล่ในวงกลม) แทนคนหว่าน
      const hTex = new THREE.CanvasTexture(hc), hDef = hc.getContext('2d').getImageData(0, 0, 64, 64), hs = new THREE.Sprite(new THREE.SpriteMaterial({ map: hTex, depthTest: false, transparent: true })); hs.scale.set(3.2, 3.2, 1); hs.renderOrder = 30; hs.visible = false; wg.add(hs);
      const N = 110, pos = new Float32Array(N * 3), sx = new Float32Array(N * 2), tl = new Float32Array(N * 2), age = new Float32Array(N), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xf0cf86, size: 0.5, map: dropTex(), transparent: true, opacity: 1, depthTest: false, depthWrite: false, alphaTest: 0.05 })); pts.frustumCulled = false; pts.renderOrder = 24; wg.add(pts);
      for (let i = 0; i < N; i++) { age[i] = -Math.random() * 0.9; pos[i * 3 + 1] = -50; }
      /* คนหว่านผงออกซิเจน : รูปเดียวกับคนหว่านอาหาร + ผงสีขาวฟ้า */
      const os = new THREE.Sprite(new THREE.SpriteMaterial({ map: hTex, depthTest: false, transparent: true })); os.scale.set(3.2, 3.2, 1); os.renderOrder = 30; os.visible = false; wg.add(os);
      const opos = new Float32Array(90 * 3).fill(-50), ogeo = new THREE.BufferGeometry(); ogeo.setAttribute('position', new THREE.BufferAttribute(opos, 3));
      const opts = new THREE.Points(ogeo, new THREE.PointsMaterial({ color: 0xdff8ff, size: 0.55, map: dropTex(), transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, alphaTest: 0.05 })); opts.frustumCulled = false; opts.renderOrder = 24; wg.add(opts);
      S.boatObj = { bg, hs, hc, hTex, hDef, picUrl: '', pts, pos, sx, tl, age, N, yw, os, opos, opts, ost: [] };
    }
    S.flowW = null;
    if (has || window.__p3Harvest || window.__p3Bed) fsAttach(wg, cfg, yw); else if (FS) { FS.view = null; FS.bed = null; FS.u.fill(0); FS.v.fill(0); }
    // น้ำไหลลงจากปากท่อ (เฉพาะตอนกำลังสูบเข้าบ่อเลี้ยง)
    if (SHOW_FIXED && cfg.pumping && window.PondFX) {
      const E = S.pipeEnd, mx = E.x + 0.5, mz = E.z + 0.5;
      addFx(PondFX.createInletFlow({ mouth: new THREE.Vector3(mx, E.y, mz), surfaceY: has ? yw : floorY(mx, mz), width: 0.5 }), wg);
    }
    // เติมน้ำจากปุ่มเติม/ถ่าย (เจ้าของสั่ง 2026-12-02: ยังไม่เห็นน้ำเข้าบ่อเลี้ยง): ท่อจากฝั่งบ่อพัก พาดคันมาปากท่อริมขอบบ่อเลี้ยง + น้ำไหลลงที่จุดเดียวกับที่ค่าน้ำไหลเข้าในโมเดล (__p3PortToward)
    if (!SHOW_FIXED && cfg.pumping && window.PondFX && window.__p3PortToward) {
      const pt = window.__p3PortToward('reservoir');
      if (pt) {
        const nn = Math.hypot(pt.x, pt.z) || 1, ix = -pt.x / nn, iz = -pt.z / nn, mx = pt.x + ix * 0.5, mz = pt.z + iz * 0.5, sy = Math.max(has ? yw : -1e9, floorY(pt.x, pt.z)), mouthY = Math.max(sy + 1.5, 1.0), rs = edgeOf('reservoir', pt.x, pt.z);   // ปากท่อสูงเหนือคันเสมอ (ไม่ลดตามระดับน้ำ ไม่งั้นท่อมุดดิน) น้ำไหลลงตามคันถึงผิวน้ำ
        S.pipeMats = S.pipeMats.filter((q) => q.key !== 'transfer');
        wg.add(flowPipe(new THREE.Vector3(rs.x, 1.3, rs.z), new THREE.Vector3(mx - ix * 1.2, mouthY + 0.2, mz - iz * 1.2), 0.42, 'transfer'));
        const mouth2 = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.8, 16), mkMat(new THREE.MeshLambertMaterial({ color: 0x6f777d }))); mouth2.position.set(mx - ix * 1.0, mouthY + 0.15, mz - iz * 1.0); mouth2.lookAt(mx, mouthY - 0.3, mz); mouth2.rotateX(Math.PI / 2); wg.add(mouth2);
        addFx(PondFX.createInletFlow({ mouth: new THREE.Vector3(mx, mouthY, mz), surfaceY: sy, width: 1.5 }), wg);
        { const fr = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.8, 32), new THREE.MeshBasicMaterial({ color: 0xbff3ff, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })); fr.rotation.x = -Math.PI / 2; fr.position.set(pt.x + ix * 0.4, sy + 0.05, pt.z + iz * 0.4); wg.add(fr); }   // วงฟองขาวที่จุดน้ำไหลเข้า (มองเห็นชัดบนมือถือ)
      }
    }
    // น้ำทั้งฟาร์ม: บ่อพักน้ำ + บ่อน้ำทิ้ง + คลอง (+ น้ำไหลลงบ่อพักตอนสูบจากคลอง)
    if (cfg.resLevel > 0.02) wg.add(basinWater(F.res, cfg.resLevel));
    if (cfg.wasteLevel > 0.02) wg.add(basinWater(F.waste, cfg.wasteLevel));
    { const cm = new THREE.Mesh(ribbon(F.canalPts, F.cw + 3.2, -0.9, 20), newWaterMat()); wg.add(cm); }
    if (SHOW_FIXED && cfg.pumpingRes && window.PondFX && S.intakeMouth) addFx(PondFX.createInletFlow({ mouth: S.intakeMouth.clone(), surfaceY: cfg.resLevel > 0.02 ? -MAXD + cfg.resLevel : -2.6, width: 0.6 }), wg);
    S.water = wg; S.eqSigStr = eqSig(cfg); S.group.add(wg); applyVisuals();   // เก็บลายเซ็นอุปกรณ์ตอนสร้าง (cfg.equip เป็นอาร์เรย์เดียวกับของจริง เทียบกับตัวเองไม่ได้ → ปิด/เปิดเครื่องต้องสร้างฉากใหม่ทันที)
  }

  // ===== เวลาในเกม → ท้องฟ้า + แสง + หมอก (เกมเรียลไทม์ ภาพเปลี่ยนตามนาฬิกาเกม) =====
  const SKY_SEG = [   // [ชม.เริ่ม, ชม.จบ, ภาพเริ่ม, ภาพจบ] — ช่วงที่ภาพต่างกันจะค่อยๆ เฟดต่อกัน
    [0, 5, 'night', 'night'], [5, 6.6, 'night', 'morning'], [6.6, 9.5, 'morning', 'morning'], [9.5, 11, 'morning', 'noon'], [11, 14, 'noon', 'noon'],
    [14, 15.5, 'noon', 'afternoon'], [15.5, 17, 'afternoon', 'afternoon'], [17, 18.2, 'afternoon', 'evening'], [18.2, 19, 'evening', 'evening'], [19, 20.2, 'evening', 'night'], [20.2, 24.01, 'night', 'night']];
  const LIGHT = [     // [ชม., สีแสงรอบทิศ, ความแรง, สีแดด/จันทร์, ความแรง, สีหมอก, ความสว่างภาพ/น้ำ]
    [0, 0x3a4a80, 0.42, 0x8fa8ff, 0.14, 0x0a1226, 0.48], [5, 0x3a4a80, 0.42, 0x8fa8ff, 0.14, 0x0a1226, 0.48], [6.6, 0xffd9c8, 0.62, 0xffc0a0, 0.40, 0xe9c4b8, 0.85],
    [9.5, 0xfff0e0, 0.72, 0xffecd0, 0.58, 0xcfe0ee, 0.98], [12, 0xffffff, 0.76, 0xfff4e0, 0.70, 0xc9e1f5, 1.0], [15.5, 0xfff0dc, 0.72, 0xffe2b0, 0.62, 0xd6dcc8, 1.0],
    [18.2, 0xffc59a, 0.52, 0xff9a60, 0.40, 0x9a6a62, 0.72], [20.2, 0x3a4a80, 0.42, 0x8fa8ff, 0.14, 0x0a1226, 0.48], [24, 0x3a4a80, 0.42, 0x8fa8ff, 0.14, 0x0a1226, 0.48]];
  const _c1 = new THREE.Color(), _c2 = new THREE.Color();
  const hourNow = () => { const h = window.__pond3dCfg && window.__pond3dCfg.hour; return typeof h === 'number' ? ((h % 24) + 24) % 24 : 12; };
  // ===== นกนางแอ่น (2026-12-13) — เฉพาะกลางวัน (05:30–19:00) ; กลางคืนไม่แสดงแม้มีเตือน =====
  // เช้า/เย็น = บินวนสูง • ปุ่มแจ้งเตือนขึ้น (lv>=1) = บินโฉบต่ำที่ผิวน้ำ (ธรรมชาติเตือน) • แมลงตัวเต็มวัยเยอะ (หนอนแดงมาก) = โฉบกิน ; จำนวนตัวตั้งที่หลังบ้าน (swallowCount)
  // ===== นกกาน้ำ (2026-12-13) — เจ้าของสั่ง: บินมาลงบ่อ ว่ายน้ำ ดำน้ำหากิน กินกุ้งได้ แล้วขึ้นยืนตากปีกที่ขอบบ่อ (จุดไหนก็ได้ รอบบ่อ) แล้วลงหากินใหม่ ; ครั้งละ 1–4 ตัวบินไปบินกลับ ; มาได้ตั้งแต่ 05:30 ถึงบ่ายสาม (ตั้งที่หลังบ้าน) =====
  const CM = { grp: null, birds: [], last: 0 };
  function cormorantFrame(time) {
    const cfg = window.__pond3dCfg || {}, fl = window.__simFlags || {}, hr = hourNow();
    const nCfg = Math.max(0, Math.min(8, cfg.birdFlock == null ? 20 : cfg.birdFlock, fl.cormorantCount == null ? 4 : Math.round(Number(fl.cormorantCount) || 0))), until = fl.cormorantUntil == null || !Number.isFinite(Number(fl.cormorantUntil)) ? 15 : Number(fl.cormorantUntil), eatOn = fl.cormorantEat !== false;
    const active = hr >= 5.5 && hr < until && S.hasWater && nCfg > 0 && cfg.birdOK !== false;   // birdOK = ความจำของนก: หากินไม่ได้ 3 วันติด → หายไปหลายวัน (sim.js birdPolicy)
    const dt = CM.last ? Math.min(0.1, time - CM.last) : 0.016; CM.last = time;
    if (!CM.grp) { if (!active) return; CM.grp = new THREE.Group(); S.scene.add(CM.grp); } else if (CM.grp.parent !== S.scene) S.scene.add(CM.grp);
    const yw = -MAXD + (S.cfg ? S.cfg.water : 1), wn = waterN(yw), half = Math.max(10, Math.min(70, Math.sqrt((cfg.rai || 4) * 1600) / 2 + 6));
    const dirPt = (nT) => { const a = Math.random() * 6.283, dx = Math.cos(a), dz = Math.sin(a), s = nT / Math.max(1e-6, nrm(dx, dz)); return [dx * s, dz * s]; };
    // แหล่งรบกวนนก (เจ้าของสั่ง 2026-12-17 ให้สมจริง): รถ/คน (เรือ-หว่านมือ), อุปกรณ์ที่กำลังทำงาน → นกไม่เข้าใกล้ และถ้าอยู่ใกล้จะบินหนี
    const EQR = { aerator: 8, subpump: 8, sludgepump: 8, pump_e: 12, pump_d: 16, pump_rc: 12, blower: 14 }, srcs = [];
    (cfg.trucks || []).forEach((t) => { if (t && t.st !== 'gone' && t.x != null) srcs.push({ x: t.x, z: t.z, r: 24 }); });
    (cfg.equip || []).forEach((e) => { if (!e.on || e.pond === 'reservoir') return; if (e.type === 'feeder') srcs.push({ x: e.x, z: e.z, r: Number(e.rad || 5) + 6 }); else if (EQR[e.type]) srcs.push({ x: e.x, z: e.z, r: EQR[e.type] }); });
    const aer = cfg.aerPts || [], bt = cfg.boat, boatOn = !!(bt && bt.active && S.hasWater), near = (x, z) => aer.some((q) => Math.hypot(q.x - x, q.z - z) < 8) || (boatOn && Math.hypot(bt.x - x, bt.z - z) < 14) || srcs.some((s) => Math.hypot(s.x - x, s.z - z) < s.r), waterPt = () => { let p = dirPt(wn * (0.1 + 0.75 * Math.random())); for (let k = 0; k < 14 && near(p[0], p[1]); k++) p = dirPt(wn * (0.1 + 0.75 * Math.random())); return p; }, bankPt = () => { const mk = () => dirPt(1 + (RAMP + 0.6 + Math.random() * (TOP - 1.2)) / REF()); let q = mk(); for (let k = 0; k < 16 && near(q[0], q[1]); k++) q = mk(); return q; };   // ขอบบ่อ = หลังคันทั้งวงรอบบ่อ ไม่จำกัดจุด
    const farPt = () => { const a = Math.random() * 6.283; return [Math.cos(a) * (half + 40), Math.sin(a) * (half + 40)]; };
    if (!CM.frT || time - CM.frT > 1.5) { CM.frT = time; let ok = 0; for (let i = 0; i < 80; i++) { const p = dirPt(wn * 0.95 * Math.sqrt(Math.random())); if (!aer.some((q) => Math.hypot(q.x - p[0], q.z - p[1]) < 8)) ok++; } CM.free = ok / 80; }   // พื้นที่ผิวน้ำที่ยังว่างจากเครื่องตีน้ำที่เปิดอยู่ (รัศมี 8 ม./เครื่อง)
    const blocked = aer.length > 0 && (CM.free == null ? 1 : CM.free) < 0.25;   // เครื่องตีน้ำเต็มบ่อ → นกไม่ลงน้ำ แค่บินวน
    if (cfg.birdFlock != null && CM.lastFlock != null && cfg.birdFlock > CM.lastFlock) CM.birds.forEach((q) => { q.dead = false; q.hp = 1; q.backSec = 0; });   // เกมใหม่/ฝูงถูกคืนค่า → นกที่เคยถูกยิงกลับมา
    CM.lastFlock = cfg.birdFlock;
    while (CM.birds.filter((q) => !q.dead).length < nCfg) {
      const g = new THREE.Group(), mat = (name) => new THREE.MeshBasicMaterial({ map: img(name), transparent: true, alphaTest: 0.06, side: THREE.FrontSide });
      const fly = new THREE.Group(), fup = new THREE.Mesh(new THREE.PlaneGeometry(1.76, 1.27), mat('cormorant_flytop.png')), fdn = new THREE.Mesh(new THREE.PlaneGeometry(1.76, 1.27), mat('cormorant_flyunder.png')); fup.rotation.x = -Math.PI / 2; fdn.rotation.x = Math.PI / 2; fdn.position.y = -0.01; fly.add(fup, fdn); fly.up = fup; fly.dn = fdn;   // บิน: กางปีกเต็ม มองจากบน/ล่าง กระพือด้วยย่อ-ขยายความกว้างปีก (เจ้าของแจ้งว่าท่าเดิมแข็ง)
      const swim = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.99), mat('cormorant_swim.png')); swim.rotation.x = -Math.PI / 2;   // ว่ายน้ำ: เล็กลง 70% (เจ้าของสั่ง) ; มุมกล้องต่ำใช้ภาพด้านข้าง sw2 แทน
      const sp = (name, w, h) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: img(name), transparent: true, alphaTest: 0.06 })); s.center.set(0.5, 0); s.scale.set(w, h, 1); return s; };
      const frames = [0, 1, 2, 3].map((k) => img('cormorant_wing' + k + '.png')), stand = sp('cormorant_wing0.png', 1.46, 1.13), dry = sp('cormorant_wing0.png', 1.46, 1.13);   // 4 เฟรมยืนตากปีก (เจ้าของส่งมา): 0 พับปีก • 1–2 ยกปีก • 3 กางปีกออกข้าง
      const fr3 = (nm, d) => d.map((s, k) => [img('cormorant_f' + nm + (k ? k : '') + '.png'), s[0], s[1]]), sv = { left: fr3('left', [[304, 126], [303, 117], [305, 121]]), right: fr3('right', [[305, 126], [303, 117], [306, 120]]), front: fr3('front', [[134, 155], [134, 146], [134, 150]]), back: fr3('back', [[134, 167], [134, 160], [134, 163]]) };   // 4 ด้านของนกลอยน้ำ × 3 เฟรมองศาหัว (เจ้าของส่งมา) เลือกด้านตามทิศที่ว่ายเทียบกล้อง ; เฟรมสลับทุก 1–3.5 วิ ให้นกขยับหัวดูสมจริง
      const sw2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: sv.left[0][0], transparent: true, alphaTest: 0.06 })); sw2.center.set(0.5, 0.15); sw2.scale.set(1.5, 0.63, 1);
      g.add(fly, swim, sw2, stand, dry); g.visible = false; CM.grp.add(g);
      const cat = [0, 1].map((r) => [0, 1, 2].map((c) => [img('cormorant_c' + r + c + '.png'), 331, 152, img('cormorant_m' + r + c + '.png')]));   // ภาพงับกุ้ง 3 เฟรม: แถว 0 = กุ้งขาว • แถว 1 = กุ้งก้ามกราม/กุลาดำ (เจ้าของส่งมา)
      CM.birds.push({ idx: CM.birds.length, hp: (cfg.birdHurt || []).indexOf(CM.birds.length) >= 0 ? 0.5 : 1, backSec: 0, g, fly, swim, sw2, sv, cat, cg: 0, cr: 0, fi: 0, ft: 1 + Math.random() * 2, stand, dry, frames, x: 0, z: 0, y: 0, h: 0, st: 'away', wait: 3 + Math.random() * 30, t: 0, tx: 0, tz: 0, dv: 0, nd: 5, cyc: 1, sw1: 1, spd: 0.9 + Math.random() * 0.25, bank: 0 });
    }
    const dm = Math.max(0.8, S.dim == null ? 1 : S.dim), cnt = {};
    const bs = SCP.on ? 0.5 : 1;   // ตอนอยู่ในโหมดกล้องเล็ง นกเคลื่อนที่ช้าลงครึ่งหนึ่ง (ช่วยเล็ง — เจ้าของแจ้งว่าเป้าเคลื่อนที่ทำให้ยิงยาก)
    let rank = 0;   // นับเฉพาะนกที่ยังไม่ตายเพื่อตัดสินว่าตัวไหนอยู่ในจำนวนที่ใช้งาน
    CM.birds.forEach((b) => {
      if (b.dead) { b.g.visible = false; return; }
      if (b.hp < 1 && cfg.birdHurt && cfg.birdHurt.indexOf(b.idx) < 0 && performance.now() - (b.woundAt || 0) > 6000) b.hp = 1;   // หายดีแล้ว (ครบ 3 วันเกม) — รอ 6 วิหลังโดนยิง กันเวลาซิงก์รายการบาดเจ็บยังไม่ทัน
      const on = rank++ < nCfg;
      const steer = (tx, tz, sp, tr) => { const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz); let dh = Math.atan2(-dx, -dz) - b.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); const turn = Math.max(-tr * dt, Math.min(tr * dt, dh)); b.h += turn; b.x += -Math.sin(b.h) * sp * b.spd * bs * dt; b.z += -Math.cos(b.h) * sp * b.spd * bs * dt; b.bank = turn / Math.max(dt, 1e-3); return d; };
      const leave = () => { b.st = 'out'; const p = farPt(); b.tx = p[0]; b.tz = p[1]; };
      if (b.st === 'away') {
        b.g.visible = false; cnt.away = (cnt.away || 0) + 1; if (!(active && on)) return; if (b.backSec && cfg.simSec != null && cfg.simSec < b.backSec) return; b.wait -= dt; if (b.wait > 0) return;
        const a = Math.random() * 6.283, r = half + 32; b.x = Math.cos(a) * r; b.z = Math.sin(a) * r; b.y = yw + 9 + Math.random() * 4; b.h = Math.atan2(b.x, b.z); b.cyc = 1 + Math.floor(Math.random() * 3);
        const p = waterPt(); b.tx = p[0]; b.tz = p[1]; b.st = blocked ? 'circle' : 'in'; b.t = 25 + Math.random() * 35; b.oa = a; b.od = Math.random() < 0.5 ? 1 : -1;   // บินเข้าจากมุมไหนก็ได้ ; ถ้าเครื่องตีน้ำเต็มบ่อ = บินวนอย่างเดียว
      }
      if (!(active && on) && b.st !== 'out') leave();   // นอกเวลา/ปิด/ไม่มีน้ำ → บินออกไป
      if (boatOn && ['in', 'swim', 'towater', 'tobank', 'perch', 'circle'].includes(b.st) && Math.hypot(bt.x - b.x, bt.z - b.z) < (b.st === 'perch' ? 11 : 16)) { leave(); b.fw = 40 + Math.random() * 70; }   // หลบเรือ
      if (srcs.length && ['in', 'swim', 'towater', 'tobank', 'perch', 'circle'].includes(b.st) && srcs.some((s) => Math.hypot(s.x - b.x, s.z - b.z) < s.r * (b.st === 'perch' ? 0.8 : 1))) { leave(); b.fw = 40 + Math.random() * 70; }   // รถ/อุปกรณ์ทำงาน/คน อยู่ใกล้ → บินหนี
      if (blocked && (b.st === 'swim' || b.st === 'towater')) { leave(); b.fw = 30 + Math.random() * 40; } else if (blocked && b.st === 'in') { b.st = 'circle'; b.t = 25 + Math.random() * 35; b.oa = Math.atan2(b.z, b.x); b.od = Math.random() < 0.5 ? 1 : -1; }
      let d = 0, ty = yw + 6, vF = false, vS = false, vSt = false, vD = false, gnd = 0;
      if (b.st === 'in') { d = steer(b.tx, b.tz, 9, 1.8); ty = d < 18 ? yw + 0.12 : yw + 6; b.y += (ty - b.y) * Math.min(1, dt * (d < 18 ? 1.6 : 0.5)); vF = true; if (d < 1.5) { window.__birdVisit && window.__birdVisit(); b.st = 'swim'; b.t = 45 + Math.random() * 50; b.nd = 4 + Math.random() * 6; b.dv = 0; const p = waterPt(); b.tx = p[0]; b.tz = p[1]; b.y = yw + 0.06; vF = false; } }
      else if (b.st === 'circle') { b.oa += b.od * dt * 0.35 * b.spd; d = steer(Math.cos(b.oa) * half * 0.9, Math.sin(b.oa) * half * 0.9, 8, 2.4); b.y += (yw + 7 - b.y) * Math.min(1, dt * 0.8); vF = true; b.t -= dt; if (!blocked) { b.st = 'in'; const p = waterPt(); b.tx = p[0]; b.tz = p[1]; } else if (b.t <= 0) { leave(); b.fw = 20 + Math.random() * 40; } }
      else if (b.st === 'swim') {
        b.y = yw + 0.06; vS = true;
        if (b.dv > 0) { b.dv -= dt; if (b.dv <= 0) { let p = null; for (let k = 0; k < 8 && !p; k++) { const q = waterPt(); if (Math.hypot(q[0] - b.x, q[1] - b.z) < 14) p = q; } if (p) { b.x = p[0]; b.z = p[1]; } const q2 = waterPt(); b.tx = q2[0]; b.tz = q2[1]; b.nd = 6 + Math.random() * 9; if (Math.random() < (cfg.birdP == null ? 0.55 : cfg.birdP)) { let got = true; if (eatOn && window.__birdEat) { got = window.__birdEat(1 + Math.floor(Math.random() * 3)) > 0; if (got && window.__onBirdFee) window.__onBirdFee(CM.birds.indexOf(b)); } if (got) { b.cg = 3.6; b.cr = cfg.species === 'blacktiger' ? 1 : cfg.species === 'mix' ? (Math.random() < 0.5 ? 0 : 1) : 0; window.__birdGot && window.__birdGot(); } }   /* จับได้หรือไม่ = สุ่มต่อครั้งตามปริมาณกุ้งขนาดที่กินได้ในบ่อ (birdP จาก sim.js) ; ได้ = เล่นภาพงับกุ้ง 3.6 วิ */ } }   // โผล่แล้วมีโอกาสได้กุ้ง 1–3 ตัว
        else { d = steer(b.tx, b.tz, 1.5, 2.5); if (d < 1.5) { const p = waterPt(); b.tx = p[0]; b.tz = p[1]; } b.nd -= dt; if (b.nd <= 0) b.dv = 3 + Math.random() * 3; b.t -= dt; if (b.t <= 0) { b.st = 'tobank'; const p = bankPt(); b.tx = p[0]; b.tz = p[1]; } }
        b.sw1 += ((b.dv > 0 ? 0 : 1) - b.sw1) * Math.min(1, dt * 4); vS = b.sw1 > 0.03;
      }
      else if (b.st === 'tobank') { gnd = terrainY(b.tx, b.tz); d = steer(b.tx, b.tz, 8, 2.2); ty = d < 10 ? gnd + 0.05 : gnd + 3; b.y += (ty - b.y) * Math.min(1, dt * 1.5); vF = true; if (d < 1.2) { b.st = 'perch'; b.t = 22 + Math.random() * 35; b.t0 = b.t; b.x = b.tx; b.z = b.tz; b.y = gnd; vF = false; } }
      else if (b.st === 'perch') { gnd = terrainY(b.x, b.z); b.y = gnd; b.t -= dt; vSt = b.t > b.t0 - 3; vD = !vSt; if (vD) { const sq = [1, 2, 3, 3, 2, 3, 2, 1, 0, 0], k = Math.max(0, Math.floor((b.t0 - b.t - 3) / 0.5)); b.dry.material.map = b.frames[sq[k % sq.length]]; }   /* กระพือปีกเป็นแอนิเมชันเฟรมต่อเฟรม */ if (b.t <= 0) { b.cyc--; if (b.cyc > 0) { b.st = 'towater'; const p = waterPt(); b.tx = p[0]; b.tz = p[1]; } else leave(); } }   // ยืน 3 วิ แล้วกางปีกตากตัว
      else if (b.st === 'towater') { d = steer(b.tx, b.tz, 8, 2.2); ty = d < 10 ? yw + 0.12 : yw + 3; b.y += (ty - b.y) * Math.min(1, dt * 1.2); vF = true; if (d < 1.5) { window.__birdVisit && window.__birdVisit(); b.st = 'swim'; b.t = 40 + Math.random() * 45; b.nd = 4 + Math.random() * 6; b.dv = 0; const p = waterPt(); b.tx = p[0]; b.tz = p[1]; b.y = yw + 0.06; vF = false; } }
      else if (b.st === 'out') { d = steer(b.tx, b.tz, 10, 2); b.y += (yw + 8 - b.y) * Math.min(1, dt * 0.8); vF = true; if (Math.hypot(b.x, b.z) > half + 25) { b.st = 'away'; b.wait = b.fw || (15 + Math.random() * 70); b.fw = 0; } }
      cnt[b.st] = (cnt[b.st] || 0) + 1;
      b.g.visible = b.st !== 'away'; b.fly.visible = vF; const low = orb.pol > 0.95; b.swim.visible = vS && !low; b.sw2.visible = vS && low; b.stand.visible = vSt; b.dry.visible = vD;
      b.g.position.set(b.x, b.y, b.z); b.fly.rotation.z = 0; b.g.rotation.y = (vF || vS) ? b.h : 0; b.g.rotation.z = vF ? -b.bank * 0.2 : 0; b.swim.scale.set(b.sw1, 1, b.sw1); { const e = R.camera.matrixWorld.elements, vx = -Math.sin(b.h), vz = -Math.cos(b.h), dR = vx * e[0] + vz * e[2], dF = vx * -e[8] + vz * -e[10], k = Math.max(0.001, b.sw1); const key = Math.abs(dF) > Math.abs(dR) * 1.2 ? (dF > 0 ? 'back' : 'front') : (dR > 0 ? 'right' : 'left'); b.ft -= dt; if (b.ft <= 0) { b.fi = (b.fi + 1 + Math.floor(Math.random() * 2)) % 3; b.ft = 1 + Math.random() * 2.5; } let q = b.sv[key][b.fi], tx = q[0], cx = 0.5; if (b.cg > 0) { b.cg -= dt; q = b.cat[b.cr][Math.min(2, Math.floor((3.6 - b.cg) / 1.2))]; tx = dR > 0 ? q[3] : q[0]; cx = dR > 0 ? 0.46 : 0.54; } b.sw2.center.set(cx, 0.15); if (b.sw2.material.map !== tx) b.sw2.material.map = tx; b.sw2.scale.set(q[1] * 0.0036 * k, q[2] * 0.0036 * k, 1); b.sw2.material.color.setScalar(dm); }   // เลือกภาพ หน้า/หลัง/ซ้าย/ขวา ตามทิศที่ว่ายเทียบกับกล้อง ; ขนาดรวมเล็กลง 70% ตามที่เจ้าของสั่ง
      [b.fly.up, b.fly.dn, b.swim].forEach((m) => m.material.color.setScalar(dm)); b.ph = (b.ph || 0) + dt * 9 * b.spd; b.fly.scale.set(vF ? (b.st === 'in' && d < 6 ? 0.9 + 0.1 * Math.abs(Math.sin(b.ph * 0.3)) : 0.55 + 0.45 * Math.abs(Math.sin(b.ph))) : 1, 1, 1);   [b.stand, b.dry].forEach((m) => m.material.color.setScalar(dm));   // ใกล้ลงน้ำ = กางร่อน
    });
    window.__cmState = cnt; { const lb = CM.birds.find((b) => !b.dead && (b.st === 'swim' || b.st === 'tobank' || b.st === 'perch' || b.st === 'in' || b.st === 'towater')); window.__cmLanded = lb ? { x: lb.x, z: lb.z } : null; }   // นกกาน้ำที่กำลังลง/ลงบ่อแล้ว (บินเข้า/ว่าย/ขึ้นตลิ่ง/ตากปีก) → ใช้โชว์ปุ่ม ไล่นก
  }
  // ===== ไล่นกกาน้ำ (2026-12-13): เดินไปไล่ (วงกลม 30 ม. กระพริบ) • ระเบิด (นับถอยหลัง 10 วิ รัศมี 30 ม.) • ปืน (รออัปเดต) =====
  const CH = { grp: null, items: [], last: 0 }; window.__CH = CH;   // ดีบัก: ดูรายการไล่นกที่กำลังทำงาน
  function chTextTex(txt, size) { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const cx = cv.getContext('2d'); cx.font = 'bold ' + size + 'px sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineWidth = 8; cx.strokeStyle = '#000'; cx.strokeText(txt, 64, 70); cx.fillStyle = '#fff'; cx.fillText(txt, 64, 70); return new THREE.CanvasTexture(cv); }
  function chEnsure() { if (!CH.grp) CH.grp = new THREE.Group(); if (CH.grp.parent !== S.scene) S.scene.add(CH.grp); }
  function chRing(r, color) { const m = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.05, r - 0.12), r, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide })); m.renderOrder = 20; return m; }
  function chAdd(tex, w, h) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, blending: THREE.AdditiveBlending })); s.scale.set(w, h, 1); s.renderOrder = 21; return s; }   // สไปรต์เรืองแสง (ภาพพื้นดำ/โปร่งใส บวกสีเข้าไปในฉาก)
  function chSprite(tex, w, h) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })); s.scale.set(w, h, 1); s.renderOrder = 21; return s; }
  function chaseFrame(time) {
    const dt = CH.last ? Math.min(0.1, time - CH.last) : 0.016; CH.last = time; if (!CH.items.length) return; chEnsure();
    for (let i = CH.items.length - 1; i >= 0; i--) { const it = CH.items[i]; if (it.upd(dt, time)) { CH.grp.remove(it.g); it.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map && (o.material.map.isCanvasTexture || o.material.map.userData.own)) o.material.map.dispose(); o.material.dispose(); } }); CH.items.splice(i, 1); } }
  }
  window.__p3BankBird = (x, z, r) => { let best = null, bd = r; CM.birds.forEach((b) => { if (b.dead || (b.st !== 'perch' && b.st !== 'tobank')) return; const d = Math.hypot(b.x - x, b.z - z); if (d < bd) { bd = d; best = b; } }); return best ? { x: best.x, z: best.z } : null; };   /* นกกาน้ำที่ขึ้นขอบบ่อ ใกล้จุด (x,z) ที่สุด */
  window.__birdScare = (x, z, r) => {   // นกที่อยู่ในรัศมี r (ม.) รอบจุด (x,z) บินหนีออกนอกฉากทันที แล้วไม่กลับมาสักพัก (90–210 วิ)
    let n = 0; const half = Math.max(10, Math.min(70, Math.sqrt(((window.__pond3dCfg || {}).rai || 4) * 1600) / 2 + 6));
    CM.birds.forEach((b) => { if (b.st === 'away' || b.st === 'out' || !b.g.visible) return; const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz); if (d > r) return; n++; b.st = 'out'; b.cg = 0; b.dv = 0; const k = d > 0.5 ? 1 / d : 0, a = Math.random() * 6.283; b.tx = b.x + (k ? dx * k : Math.cos(a)) * (half + 60); b.tz = b.z + (k ? dz * k : Math.sin(a)) * (half + 60); b.fw = 90 + Math.random() * 120; });
    return n;
  };
  const SCP = { on: false, base: 50, z: 2, cam: null };
  window.__p3Scope = (on, z) => { SCP.on = !!on; SCP.z = Math.max(1, z || 1); };   // กล้องเล็ง: ซูมด้วยการเรนเดอร์ซ้ำเฉพาะวงเลนส์ด้วยกล้องที่มุมแคบ (ดู scopePass) ; วงเลนส์เลื่อนตามเมาส์/นิ้ว
  function scopePass(c) {   // วาดฉากซ้ำในกรอบเลนส์ (#scopeOv .sc-lens) ด้วยกล้องที่เล็งตามจุดกลางเลนส์ + มุมแคบ (fov/ซูม)
    const el = document.querySelector('#scopeOv .sc-lens'), ov = document.getElementById('scopeOv'); if (!el || !ov) return; const cv = R.renderer.domElement, cr = { width: cv.clientWidth, height: cv.clientHeight }, size = el.offsetWidth; if (!(size > 20) || !(cr.width > 0)) return;   // พิกัดในเวที (หมุน 90° ตอนมือถือแนวตั้ง) ใช้ --sx/--sy ที่ sim.js ตั้งไว้
    const cx = (parseFloat(ov.style.getPropertyValue('--sx')) || cr.width / 2) - (cv.offsetLeft || 0), cy = (parseFloat(ov.style.getPropertyValue('--sy')) || cr.height / 2) - (cv.offsetTop || 0); if (!SCP.cam) SCP.cam = new THREE.PerspectiveCamera(20, 1, c.near, c.far);
    const ray = new THREE.Raycaster(), cam = SCP.cam; ray.setFromCamera(new THREE.Vector2(cx / cr.width * 2 - 1, -(cy / cr.height) * 2 + 1), c);
    cam.position.copy(c.position); cam.up.copy(c.up); cam.lookAt(c.position.clone().add(ray.ray.direction)); cam.fov = c.fov / SCP.z; cam.aspect = 1; cam.near = c.near; cam.far = c.far; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    R.renderer.setScissorTest(true); R.renderer.setViewport(cx - size / 2, cr.height - cy - size / 2, size, size); R.renderer.setScissor(cx - size / 2, cr.height - cy - size / 2, size, size);
    R.renderer.render(S.scene, cam); R.renderer.setScissorTest(false); R.renderer.setViewport(0, 0, cr.width, cr.height);
  }
  function birdPts(b) {   // จุดกลางตัว + จุดหัวของนก (พิกัดโลก) ไว้ตัดสินยิงหัว/ยิงตัว
    const fx = -Math.sin(b.h), fz = -Math.cos(b.h);
    if (b.st === 'perch') return { bx: b.x, by: b.y + 0.5, bz: b.z, hx: b.x, hy: b.y + 0.95, hz: b.z };   // ยืน/กางปีกบนฝั่ง: หัวอยู่บนสุด
    if (b.st === 'swim') return { bx: b.x, by: b.y + 0.3, bz: b.z, hx: b.x + fx * 0.45, hy: b.y + 0.5, hz: b.z + fz * 0.45 };   // ลอยน้ำ: หัวอยู่ด้านหน้า สูงกว่าตัวเล็กน้อย
    return { bx: b.x, by: b.y + 0.3, bz: b.z, hx: b.x + fx * 0.6, hy: b.y + 0.3, hz: b.z + fz * 0.6 };   // บิน: หัวอยู่ด้านหน้า
  }
  window.__cmScreen = () => { const v = new THREE.Vector3(), W = R.renderer.domElement.clientWidth, H = R.renderer.domElement.clientHeight; return CM.birds.filter((b) => !b.dead && b.g.visible && b.st !== 'away').map((b) => { const q = birdPts(b); v.set(q.bx, q.by, q.bz).project(R.camera); const o = { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, st: b.st, hp: b.hp }; v.set(q.hx, q.hy, q.hz).project(R.camera); o.hx = (v.x + 1) / 2 * W; o.hy = (1 - v.y) / 2 * H; return o; }); };   // ดีบัก: ตำแหน่งตัว/หัวนกบนจอ (พิกัดเวที)
  window.__p3Shoot = (kill) => {   // ยิง 1 นัด = โดนได้ 1 ตัว (ตัวที่ใกล้เส้นเล็งที่สุด) : ยิงหัว = ตาย ; ยิงตัวครั้งแรก = เลือดเหลือ 50% บินหนี ; ยิงตัวที่เจ็บอยู่ = ตาย ; นกตัวอื่นห่างจากตัวที่โดนไม่เกิน 3 ม. ตกใจบินหนี ; ทุกตัวที่บินหนีเพราะปืนกลับไม่เร็วกว่า 1 วันเกม ; คืน { k: ตาย, w: บาดเจ็บ, s: ตกใจ, head: ยิงหัว }
    const none = { k: 0, w: 0, s: 0, head: false }; if (!CM.grp || !SCP.cam) return none; const cfg = window.__pond3dCfg || {}, v = new THREE.Vector3(), cp = R.camera.position, half = Math.max(10, Math.min(70, Math.sqrt((cfg.rai || 4) * 1600) / 2 + 6)), HEAD_R = 0.07, BODY_R = 0.15;
    const sa = Math.random() * 6.2832, sr = 0.04 * Math.sqrt(Math.random()), ox = Math.cos(sa) * sr, oy = Math.sin(sa) * sr;   // กระสุนกระจาย: จุดตกจริงเบี้ยงจากจุดเล็งแบบสุ่มในวงรัศมี 4% ของรัศมีวงเล็ง (เจ้าของสั่ง 2026-12-14 ให้ถูกเป้ายากขึ้น)
    const proj = (x, y, z) => { v.set(x, y, z).project(SCP.cam); return v.z > 1 ? null : Math.hypot(v.x - ox, v.y - oy); };
    let best = null;
    CM.birds.forEach((b) => { if (b.dead || !b.g.visible || b.st === 'away' || b.st === 'out') return; const q = birdPts(b), dh = proj(q.hx, q.hy, q.hz), db = proj(q.bx, q.by, q.bz), dist = Math.max(1, Math.hypot(b.x - cp.x, b.y - cp.y, b.z - cp.z)), kz = 1 / (dist * Math.tan(SCP.cam.fov * Math.PI / 360)), hr = Math.min(0.288, Math.max(0.0384, 0.256 * kz)), br = Math.min(0.576, Math.max(0.0864, 0.612 * kz)); let kind = null, d = 9;
      if (dh != null && dh <= hr && (db == null || dh < db)) { kind = 'head'; d = dh; } else if (db != null && db <= br) { kind = 'body'; d = db; }   // ยิงหัวได้ก็ต่อเมื่อเส้นเล็งใกล้หัวมากกว่าใกล้กลางตัว
      if (kind && (!best || d < best.d)) best = { b, kind, d }; });
    if (!best) return none;
    const b = best.b, back = (cfg.simSec || 0) + 86400, flee = (q) => { q.st = 'out'; q.cg = 0; q.dv = 0; q.backSec = back; const dx = q.x - cp.x, dz = q.z - cp.z, dd = Math.max(1, Math.hypot(dx, dz)); q.tx = q.x + dx / dd * (half + 60); q.tz = q.z + dz / dd * (half + 60); q.fw = 60; };
    let k = 0, w = 0, s = 0; const head = best.kind === 'head';
    if ((head || b.hp < 1) && kill) { k = 1; b.dead = true; b.st = 'away'; b.cg = 0; b.dv = 0; b.g.visible = false; }
    else { w = 1; b.hp = 0.5; b.woundAt = performance.now(); flee(b); if (window.__birdWound) window.__birdWound(b.idx); }
    CM.birds.forEach((q) => { if (q === b || q.dead || q.st === 'away' || q.st === 'out' || !q.g.visible) return; if (Math.hypot(q.x - b.x, q.y - b.y, q.z - b.z) <= 3) { s++; flee(q); } });   // ตกใจเสียงปืน (รัศมี 3 ม.)
    return { k, w, s, head };
  };
  window.__p3PickLand = (cb) => {   // รอแตะ 1 ครั้งบนบก (หลังคัน/นอกบ่อ ไม่ใช่การลาก) → cb(x, z) ; คืนฟังก์ชันยกเลิก
    const cv = R.renderer.domElement; let d0 = null; const off = () => { cv.removeEventListener('pointerdown', dn, true); cv.removeEventListener('pointerup', up, true); };
    const dn = (e) => { d0 = { x: e.clientX, y: e.clientY, t: performance.now() }; };
    const up = (e) => {
      if (!d0 || Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 8 || performance.now() - d0.t > 700) return;
      const pn = ptrNdc(e), rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(pn.x, pn.y), R.camera);   // ptrNdc รองรับเวทีที่หมุน 90° บนมือถือแนวตั้ง (เดิมใช้พิกัดจอตรง ๆ จึงคลาดเคลื่อน)
      const hit = new THREE.Vector3(); let hf = false; { const o = rc.ray.origin, dr = rc.ray.direction; for (let s = 0; s < 1200; s++) { const q = s * 0.5; hit.set(o.x + dr.x * q, o.y + dr.y * q, o.z + dr.z * q); if (hit.y <= terrainY(hit.x, hit.z)) { hf = true; break; } } }   // เดินตามรังสีจนชนผิวดินจริง (เดิมตัดระนาบสูง -0.4 คงที่ → จุดคลาดบนคัน/ตลิ่งที่สูงกว่านั้น)
      if (hf && zoneOf(hit.x, hit.z) >= 2) { off(); window.__p3NoTap = true; setTimeout(() => { window.__p3NoTap = false; }, 0); cb(hit.x, hit.z); }
    };
    cv.addEventListener('pointerdown', dn, true); cv.addEventListener('pointerup', up, true); return off;
  };
  window.__p3Firecracker = (x, z, secs, r, done) => {   // ระเบิดไล่นก: วงรัศมี r กระพริบ + เลขนับถอยหลัง → ระเบิด → นกในรัศมีบินหนี
    chEnsure(); const g = new THREE.Group(), ring = chRing(r, 0xff5533), dot = chAdd(img('bomb_mark.png'), 1.4, 0.84), lab = chSprite(chTextTex(String(secs), 90), 3.4, 3.4); lab.position.y = 1.2; g.add(ring, dot, lab); g.position.set(x, terrainY(x, z) + 0.3, z); CH.grp.add(g);
    let left = secs, boom = 0, shown = secs, flash = null;
    CH.items.push({ g, upd(dt, tm) {
      if (boom === 0) { left -= dt; ring.material.opacity = 0.3 + 0.4 * Math.abs(Math.sin(tm * 6)); const s = Math.max(0, Math.ceil(left)); if (s !== shown) { shown = s; lab.material.map.dispose(); lab.material.map = chTextTex(String(s), 90); if (s > 0 && window.__sfx) window.__sfx.tick(s <= 3); }
        if (left <= 0) { boom = 0.001; if (window.__sfx) window.__sfx.boom(); const n = window.__birdScare(x, z, r); if (done) done(n); g.remove(lab); g.remove(dot); flash = [['expG.png', 3.2, 3.36, 0.3], ['expR.png', 2.4, 2.52, 0.7]].map((q) => { const t = loadAsset(q[0]); t.userData.own = true; t.repeat.set(1 / 8, 1); const s = chAdd(t, q[1], q[2]); s.position.y = q[3]; g.add(s); return s; }); } else dot.material.opacity = 0.55 + 0.4 * Math.abs(Math.sin(tm * 4)); return false; }   // ระเบิด: ภาพ 8 เฟรมที่เจ้าของสร้างให้ (ระเบิดพื้น + ลูกไฟกลม) ; จุดวาง = วงกลมเรืองแสงกระพริบ
      boom += dt * 0.9; const fi = Math.min(7, Math.floor(boom * 8)); flash.forEach((s) => { s.material.map.offset.x = fi / 8; }); ring.material.opacity = Math.max(0, 0.9 - boom * 0.9); return boom > 1.0;
    } });
  };
  window.__p3Walker = (bx, bz, r, done) => {   // เดินไปไล่: คนเดินจากถนนทางเข้า (ทิศใต้) ไปตามหลังคันรอบบ่อถึงใกล้ตัวนก พร้อมวงกลม r ม. กระพริบ — นกในวงบินหนี
    chEnsure(); if (CH.items.some((q) => q.walker)) return; const g = new THREE.Group(), ring = chRing(r, 0xffd24a), WF = { R: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => img('walk_R' + k + '.png')), L: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => img('walk_L' + k + '.png')) }, man = chSprite(WF.R[0], 1.27, 2.6); man.center.set(0.5, 0); g.add(ring, man); CH.grp.add(g);   // คนเดิน 8 เฟรม หันหน้าตามทิศเดินเทียบกล้อง (ภาพเจ้าของสร้างให้)
    const tx0 = -dxAt(RAMP + 1.2), obs = [[tx0, 0, 6], [tx0, 7, 4]];   // สิ่งกีดขวางบนคันบ่อ: ถังใหญ่ + ถังหมักใบเล็ก (ตำแหน่งตามที่สร้างในฉาก) + ปั๊ม/เครื่องเป่าลมที่ผู้เล่นวาง
    ((window.__pond3dCfg || {}).equip || []).forEach((e) => { if (GROUND_T[e.type] && e.x != null) obs.push([e.x, e.z, 4]); });
    const avoid = (p) => { let x = p[0], z = p[1]; for (let k = 0; k < 3; k++) obs.forEach((o) => { const dx = x - o[0], dz = z - o[1], d = Math.hypot(dx, dz); if (d < o[2]) { const px = d > 0.05 ? dx / d : x / Math.max(1, Math.hypot(x, z)), pz = d > 0.05 ? dz / d : z / Math.max(1, Math.hypot(x, z)); x = o[0] + px * o[2]; z = o[1] + pz * o[2]; } }); return [x, z]; };   // ถ้าจุดเดินอยู่ใกล้สิ่งกีดขวางเกินรัศมี ดันออกไปรอบ ๆ
    const nT = 1 + (RAMP + TOP / 2) / REF(), crest = (a) => { const dx = Math.cos(a), dz = Math.sin(a), s = nT / Math.max(1e-6, nrm(dx, dz)); return avoid([dx * s, dz * s]); };
    const a0 = Math.PI / 2, p0 = crest(a0);
    let ang = a0, none = 0, life = 0, since = 0, scared = 0, wd = 'R', wt = 0, pp = null;   // เดินวนรอบบ่อไปเรื่อย ๆ (เจ้าของสั่ง 2026-12-14) จนไม่มีนกในบ่อเหลือ → คนหายไป
    CH.items.push({ g, walker: true, upd(dt, tm) {
      life += dt; const p = crest(ang); ang += (2.4 / Math.max(8, Math.hypot(p[0], p[1]))) * dt; g.position.set(p[0], terrainY(p[0], p[1]) + 0.3, p[1]); ring.material.opacity = 0.25 + 0.4 * Math.abs(Math.sin(tm * 5));
      if (pp) { const e = R.camera.matrixWorld.elements, dR = (p[0] - pp[0]) * e[0] + (p[1] - pp[1]) * e[2]; if (Math.abs(dR) > 1e-4) wd = dR > 0 ? 'R' : 'L'; } pp = p; wt += dt; man.material.map = WF[wd][Math.floor(wt * 9) % 8];
      since += dt; if (since > 0.4) { since = 0; scared += window.__birdScare(p[0], p[1], r); }
      none = window.__cmLanded ? 0 : none + dt; if (none > 2 || life > 900) { if (done) done(scared); return true; } return false;   // ไม่มีนกในบ่อต่อเนื่อง 2 วิ (หรือเดินเกิน 15 นาที) = จบ ; ปุ่ม "ไล่นก" ก็หายเองเพราะ __cmLanded เป็น null
    } });
  };
  function birdTapAt(e) {   // แตะใกล้ตัวนก → คืนตำแหน่งนกตัวนั้น ; ใช้ ptrNdc (รองรับเวทีที่หมุน 90° บนมือถือแนวตั้ง) และรัศมีแตะกว้างขึ้นบนจอสัมผัส (110 พิกเซล เดิม 46) เพราะนกตัวเล็ก
    if (!CM.grp) return null; const nd = ptrNdc(e), v = new THREE.Vector3(), w = cv.clientWidth / 2, h = cv.clientHeight / 2; let best = null, bd = e.pointerType === 'mouse' ? 64 : 110;
    CM.birds.forEach((b) => { if (!b.g.visible || b.st === 'away') return; v.set(b.x, b.y + 0.5, b.z).project(R.camera); if (v.z > 1) return; const d = Math.hypot((v.x - nd.x) * w, (v.y - nd.y) * h); if (d < bd) { bd = d; best = { x: b.x, z: b.z }; } });
    return best;
  }
  const SW = { grp: null, birds: [], last: 0, tex: ['swallow_top.png', 'swallow_under.png'], spdK: 1.2, W: 1.15, ar: 193 / 300, cnt: 'swallowCount', def: 8, max: 30, st: '__swState' };
  // นกนางนวล (2026-12-13): พฤติกรรมเหมือนนกนางแอ่น แต่ตัวใหญ่กว่า และมาเฉพาะเมื่ออุณหภูมิอากาศอยู่ในช่วงที่ตั้งที่หลังบ้าน (gullTempMin–gullTempMax)
  const GL = { grp: null, birds: [], last: 0, tex: ['gull_top.png', 'gull_under.png'], W: 3.2, ar: 138 / 300, cnt: 'gullCount', def: 4, max: 20, st: '__glState', temp: true, mid: 0.5 };   // mid = มาได้ทั้งวัน: ช่วงที่ไม่ใช่เช้า/เย็น/มีเตือน/แมลงเยอะ มาแค่ครึ่งหนึ่งของจำนวนตั้ง และนาน ๆ บินวนมาที
  function flockFrame(SW, time) {
    const cfg = window.__pond3dCfg || {}, fl = window.__simFlags || {}, hr = hourNow(), day = hr >= 5.5 && hr < 19;
    const nCfg = Math.max(0, Math.min(SW.max, fl[SW.cnt] == null ? SW.def : Math.round(Number(fl[SW.cnt]) || 0))), tmin = fl.gullTempMin == null ? 24 : Number(fl.gullTempMin), tmax = fl.gullTempMax == null ? 34 : Number(fl.gullTempMax), tOk = !SW.temp || (cfg.waterTemp != null && cfg.waterTemp >= tmin && cfg.waterTemp <= tmax);
    const alert = (cfg.alertLv || 0) >= 1, midge = Math.max(0, Math.min(1, cfg.midge || 0)), morn = (hr >= 5.5 && hr < 8.5) || (hr >= 16 && hr < 19);
    const molt = !!SW.mid && (cfg.moltSoft || 0) >= 0.12, busy = alert || midge >= 0.25 || morn || molt, calm = !busy && !!SW.mid, want = day && tOk && S.hasWater && nCfg > 0 && (busy ? nCfg : SW.mid ? Math.max(1, Math.ceil(nCfg * SW.mid)) : 0);
    const dt = SW.last ? Math.min(0.1, time - SW.last) : 0.016; SW.last = time;
    if (!SW.grp) { if (!want) return; SW.grp = new THREE.Group(); SW.grp.frustumCulled = false; S.scene.add(SW.grp); }
    else if (SW.grp.parent !== S.scene) S.scene.add(SW.grp);   // ฉากถูกสร้างใหม่
    const half = Math.max(10, Math.min(70, Math.sqrt((cfg.rai || 4) * 1600) / 2 + 6)), yw = -MAXD + (S.cfg ? S.cfg.water : 1), swoopP = alert ? 0.85 : midge >= 0.25 ? 0.35 + 0.55 * midge : molt ? 0.15 : 0.06;
    while (SW.birds.length < want) {   // สร้างเพิ่มตามต้องการ (ไม่เกิน 30)
      const i = SW.birds.length, g = new THREE.Group(), W = SW.W, H = W * SW.ar;
      const mk = (name, rx) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: img(name), transparent: true, alphaTest: 0.06, side: THREE.FrontSide })); m.rotation.x = rx; return m; };
      const up = mk(SW.tex[0], -Math.PI / 2), dn = mk(SW.tex[1], Math.PI / 2); dn.position.y = -0.01; g.add(up, dn); g.rotation.order = 'YXZ'; g.visible = false; SW.grp.add(g);
      const a = Math.random() * 6.283, r = half + 8;
      SW.birds.push({ g, up, dn, x: Math.cos(a) * r, z: Math.sin(a) * r, y: yw + 8, h: a + Math.PI, tx: 0, tz: 0, ty: yw + 8, sw: false, ph: Math.random() * 6, sc: 0, k: i, spd: 1 + Math.random() * 0.3, st: 'in', n: 2 + Math.floor(Math.random() * 3), wait: Math.random() * 6 });   // แต่ละตัวอิสระ: เข้าฉากจากมุมไหนก็ได้ → หากินในบ่อ 2–4 รอบ → บินออกนอกฉาก → พักสุ่ม → เข้าใหม่
    }
    let shown = 0;
    SW.birds.forEach((b, i) => {
      const on = i < want, goal = on ? 1 : 0; b.sc += (goal - b.sc) * Math.min(1, dt * 1.5);
      if (b.sc < 0.02 && !on) { b.g.visible = false; return; } b.g.visible = true; shown++;
      if (b.st === 'away') {   // อยู่นอกฉาก รอเวลาแล้วเข้าใหม่ทางมุมสุ่ม
        b.wait -= dt; b.g.visible = false; shown--; if (b.wait > 0 || !on) return;
        const a = Math.random() * 6.283, r = half + 22; b.x = Math.cos(a) * r; b.z = Math.sin(a) * r; b.y = yw + 5 + Math.random() * 6; b.h = Math.atan2(b.x, b.z); b.st = 'in'; b.n = calm ? 1 + Math.floor(Math.random() * 2) : molt ? 6 + Math.floor(Math.random() * 4) : 2 + Math.floor(Math.random() * 3); b.init = 0; b.sc = 1; b.g.visible = true; shown++;
      }
      const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz);
      if (b.st === 'out' && Math.hypot(b.x, b.z) > half + 18) { b.st = 'away'; b.wait = calm ? 25 + Math.random() * 50 : 2 + Math.random() * 10; b.g.visible = false; shown--; return; }
      const spN = (b.sw ? 10 : 6.5) * b.spd * (SW.spdK || 1); b.tt = (b.tt || 0) + dt;   // รัศมีวงเลี้ยว R = ความเร็ว/อัตราเลี้ยว (2.4 rad/วิ) ; เป้าที่อยู่ใกล้กว่า ~2R นกเลี้ยวตามไม่ทัน → วนอยู่กับที่ไม่จบ (บั๊กนกนางแอ่นวนรอบเป้า) → ถือว่าถึงเมื่อเข้าในรัศมี 2.2R หรือพยายามเกิน 12 วิ
      if (d < Math.max(2, 2.2 * spN / 2.4) || b.tt > 12 || !b.init) {   // เลือกเป้าใหม่
        if (b.init && b.st === 'in' && --b.n <= 0) b.st = 'out';
        b.init = 1; b.tt = 0;
        if (b.st === 'out') { const a = Math.random() * 6.283; b.sw = false; b.tx = Math.cos(a) * (half + 30); b.tz = Math.sin(a) * (half + 30); b.ty = yw + 5 + Math.random() * 6; }   // ออกนอกฉากทางมุมสุ่ม
        else if (molt && !(b.sw = Math.random() < swoopP)) { b.od = b.od || (Math.random() < 0.5 ? 1 : -1); b.oa = (b.oa == null ? Math.atan2(b.z, b.x) : b.oa) + b.od * 0.9; const r = half * 0.85; b.tx = Math.cos(b.oa) * r; b.tz = Math.sin(b.oa) * r; b.ty = yw + 4 + Math.random() * 3; }   // กุ้งลอกคราบพร้อมกันเยอะ (กลิ่นคาว) → นกนางนวลบินวนรอบบ่อ
        else { b.sw = molt ? b.sw : Math.random() < swoopP; const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * half * 0.9; b.tx = Math.cos(a) * r; b.tz = Math.sin(a) * r; b.ty = b.sw ? yw + 0.35 + Math.random() * 0.3 : yw + 6 + Math.random() * 6; }   // หากินเฉพาะพื้นที่บ่อน้ำ
      }
      const want_h = Math.atan2(-dx, -dz); let dh = want_h - b.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); const turn = Math.max(-2.4 * dt, Math.min(2.4 * dt, dh)); b.h += turn;
      const sp = (b.sw ? 10 : 6.5) * b.spd * (SW.spdK || 1); b.x += -Math.sin(b.h) * sp * dt; b.z += -Math.cos(b.h) * sp * dt; b.y += (b.ty - b.y) * Math.min(1, dt * (b.sw ? 2.2 : 1));
      b.ph += dt * (b.sw ? 16 : 11) * b.spd * (SW.spdK || 1); const fl2 = 0.62 + 0.38 * Math.abs(Math.sin(b.ph));   // กระพือปีก (ย่อ/ขยายความกว้างปีก)
      b.g.position.set(b.x, b.y, b.z); b.g.rotation.y = b.h; b.g.rotation.z = -turn / Math.max(dt, 1e-3) * 0.25; b.g.scale.set(fl2 * b.sc, b.sc, b.sc);
      const dm = Math.max(0.8, S.dim == null ? 1 : S.dim); b.up.material.color.setScalar(dm); b.dn.material.color.setScalar(dm);
    });
    window[SW.st] = { away: SW.birds.filter((q) => q.st === "away").length, outN: SW.birds.filter((q) => q.st === "out").length, b0: SW.birds[0] && [SW.birds[0].x, SW.birds[0].y, SW.birds[0].z, SW.birds[0].g.visible, SW.birds[0].g.scale.x, SW.birds[0].g.parent && 1], shown, want, swoop: SW.birds.filter((b) => b.g.visible && b.sw).length };
  }
  function skyTex(key) {
    R.sky = R.sky || {};
    if (!R.sky[key]) { const t = loadAsset('sky-' + key + '.jpg', (tx) => { tx.userData.asp = tx.image.width / tx.image.height; }); t.wrapS = THREE.MirroredRepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.userData.asp = 2.2; t.userData.keep = true; R.sky[key] = t; }
    return R.sky[key];
  }
  const RN = { k: 0, tgt: 0, g: null, mat: null, rg: null, rings: [], acc: 0, T: 0 };   /* ฝนตก: k = ความแรงที่ปรับนุ่ม 0..1 (ตั้งเป้าจาก __pond3dCfg.rain) */
  /* กล้องส่องกลางคืน : เรนเดอร์ทั้งจอด้วยกล้องซูม + แสงเต็ม (ย้อมเขียวแบบอินฟราเรดด้วย CSS) ; (ax, ay) = จุดที่ส่อง เป็นสัดส่วนของจอ */
  const NV = { on: false, z: 1.5, ax: 0.5, ay: 0.5, cam: null };
  window.__p3Nv = (on, z, ax, ay) => { const was = NV.on; NV.on = !!on; if (on) { NV.z = z; NV.ax = ax; NV.ay = ay; } if (R && R.renderer) R.renderer.domElement.classList.toggle('nv-ir', NV.on); if (was !== NV.on) { todApply(hourNow()); Object.keys(TH.models).forEach((k) => TH.models[k].traverse((m) => { if (m.isMesh && m.material && m.material.map) { m.material.emissiveMap = NV.on ? null : m.material.map; m.material.emissiveIntensity = NV.on ? 0.85 : 0.22; m.material.needsUpdate = true; } })); } };
  function nvCamUpd(c) {
    if (!NV.cam) NV.cam = new THREE.PerspectiveCamera(20, 1, c.near, c.far);
    const ray = new THREE.Raycaster(), cam = NV.cam; ray.setFromCamera(new THREE.Vector2(NV.ax * 2 - 1, -(NV.ay * 2 - 1)), c);
    cam.position.copy(c.position); cam.up.copy(c.up); cam.lookAt(c.position.clone().add(ray.ray.direction)); cam.fov = c.fov / NV.z; cam.aspect = c.aspect; cam.near = c.near; cam.far = c.far; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); return cam;
  }
  window.__p3NvSee = () => {   // โจรอยู่ใกล้กากบาทกลางกล้องหรือยัง
    const t = TH.on; if (!NV.on || !NV.cam || !t || t.phase === 'flee') return false; const v = new THREE.Vector3(t.x, Math.max(-0.2, terrainY(t.x, t.z)) + 1.0, t.z).project(NV.cam), el = R.renderer.domElement;
    return v.z < 1 && Math.hypot(v.x * el.clientWidth / 2, v.y * el.clientHeight / 2) < 0.2 * el.clientHeight;
  };
  function todApply(h) {
    if (!S || !S.env) return;
    if (NV.on) h = 12;
    let i = 0; while (i < LIGHT.length - 2 && h >= LIGHT[i + 1][0]) i++;
    const a = LIGHT[i], b = LIGHT[i + 1], f = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0])));
    const L2 = (x, y) => x + (y - x) * f, col = (x, y) => _c1.setHex(x).lerp(_c2.setHex(y), f);
    S.amb.color.copy(col(a[1], b[1])); S.amb.intensity = L2(a[2], b[2]) * (1 - 0.3 * RN.k);
    S.sun.color.copy(col(a[3], b[3])); S.sun.intensity = L2(a[4], b[4]) * (1 - 0.65 * RN.k);
    const ang = (h - 6) / 12 * Math.PI, up = Math.sin(ang); S.sun.position.set(-Math.cos(ang) * 60, up > 0.12 ? up * 70 : 40, 25);   // กลางวัน: แดดเคลื่อนตะวันออก→ตะวันตก • กลางคืน: แสงจันทร์นิ่ง
    const fog = new THREE.Color().copy(col(a[5], b[5])), dim = L2(a[6], b[6]) * (1 - 0.18 * RN.k); S.dim = dim; if (RN.k > 0.001) fog.lerp(_c2.setHex(0x7d8791), 0.65 * RN.k);   /* ฟ้าหม่นตอนฝนตก */
    S.dimMats.forEach((m) => m.color.setScalar(dim));
    S.waterMats.forEach((m) => { if (m.uniforms && m.uniforms.uDim) { m.uniforms.uDim.value = dim; m.uniforms.uSun.value = Math.min(1.3, L2(a[4], b[4]) / 0.7); } });
    S.pipeMats.forEach((p) => { p.mat.uniforms.uDim.value = dim; });
    const seg = SKY_SEG.find((s) => h >= s[0] && h < s[1]) || SKY_SEG[0], t = (h - seg[0]) / (seg[1] - seg[0]);
    const u = S.sky.material.uniforms, ta = skyTex(seg[2]), tb = skyTex(seg[3]), cyc = (2 * Math.PI * 900) / 520;
    u.tA.value = ta; u.tB.value = tb; u.rA.value = cyc / (ta.userData.asp || 2.2); u.rB.value = cyc / (tb.userData.asp || 2.2);
    u.uMix.value = seg[2] === seg[3] ? 0 : (t * t * (3 - 2 * t));
    if (mode === 'top') {
      S.scene.background = fog; if (!S.fogTop) S.fogTop = new THREE.FogExp2(0xffffff, 0.0011); S.fogTop.density = 0.0011 + 0.0014 * RN.k; S.fogTop.color.copy(fog); S.scene.fog = S.fogTop;
    }
  }
  const FLOW_HIDE_POL = 1.3;   // กล้องเอียงเกิน ~75° จากแนวตั้ง (เกือบแนวนอนจริงๆ เท่านั้น ; มุมเอียงปานกลางยังโชว์ — เจ้าของสั่ง 2026-12-10) = มองระดับสายตา → ซ่อนเส้นกระแสน้ำ/ลูกศร
  const FLAT_POL = 0.5;   // เอียงน้อยกว่า ~29° = มองเกือบตรงลง → ใช้ภาพวางแบน; เอียงมากกว่านั้นใช้รูปทรง 3 มิติ + กุ้งภาพมุมข้างหันหากล้อง
  const orb = { az: 0, pol: Math.PI / 4, dist: 90, d0: 90, set: false, tx: 0, tz: 0, preset: 'top' };
  window.__p3CamDbg = { orb, pitCtr: () => pitCtr(), place: () => placeOrbit() };   // ตัวช่วยตรวจมุมกล้อง (ใช้ทดสอบเท่านั้น)
  let btnKey = 'top';
  function floorOnlyApply() {   // โหมด "ภาพรวมพื้นบ่อ": ตัดทุกอย่างออก เหลือแต่พื้นบ่อ + แผ่นสีสารอินทรีย์ (มองง่าย ไม่มีน้ำ/อุปกรณ์/ฉากหลัง)
    if (!S) return; const on = window.__p3FlowMode === 'floor' && mode === 'top';
    S.group.children.forEach((c) => { if (!(c.userData && c.userData.farm)) return; if (on) { if (c.visible) { c.userData.flHid = true; c.visible = false; } } else if (c.userData.flHid) { delete c.userData.flHid; c.visible = true; } });   // คืนเฉพาะชิ้นที่โหมดนี้ซ่อนเอง (เดิมสั่งเปิดทุกชิ้นทุก 0.2 วิ ทำให้ป้าย/ช่องจอด/ไฟหน้าที่ซ่อนไว้กระพริบ)
    if (!on) return;
    S.env.visible = false; S.prim.visible = false; S.primTall.visible = false; if (S.pumpG) S.pumpG.visible = false; S.decals.visible = false; S.decalsTall.visible = false; S.decalSets.forEach((d) => { d.mesh.visible = false; }); if (S.explSet) S.explSet.visible = false;
    if (S.wprim) { S.wprim.visible = false; S.wdec.visible = false; }
    if (S.water) S.water.children.forEach((c) => { if (!(c.userData && c.userData.keep)) c.visible = false; });
    S.scene.background = new THREE.Color(0x0b0f1e); S.scene.fog = null;
  }
  function applyVisuals() {
    S.cut.visible = false; if (S.waterCut) S.waterCut.visible = false;
    S.clipped.forEach((x) => { x.clippingPlanes = []; });
    if (S.dust) S.dust.visible = mode === 'explore';
    const under = mode === 'explore' && S.hasWater && S.cfg.water > 0.6;
    const dimK = 0.3 + 0.7 * (S.dim || 1);
    S.scene.background = new THREE.Color(under ? 0x0e4a6b : (mode === 'explore' ? 0x8fb8d8 : 0x0b0f1e)).multiplyScalar(dimK);
    S.scene.fog = under ? new THREE.FogExp2(new THREE.Color(0x0e4a6b).multiplyScalar(dimK), 0.075) : null;
    S.env.visible = mode === 'top';
    // โหมดมองรอบบ่อ: เอียงน้อย (เกือบตรงลง) = ภาพวางแบนทั้งหมด • เอียงมาก = ของแบนใช้ภาพวางแบน แต่ของสูง (ถัง/ท่อ) ใช้รูปทรง 3 มิติ • โหมดสำรวจ = รูปทรง 3 มิติทั้งหมด
    const explore = mode === 'explore', flat = mode === 'top' && orb.pol < FLAT_POL, tilt = mode === 'top' && !flat; S.flat = flat;
    S.prim.visible = explore; S.primTall.visible = explore || tilt; if (S.pumpG) S.pumpG.visible = true; S.decals.visible = !explore; S.decalsTall.visible = flat;
    if (S.wprim) { S.wprim.visible = explore || tilt; S.wdec.visible = !explore && !tilt; }   // เจ้าของสั่ง 2026-12-09: มุมมองเฉียง (ปกติ) เห็นโมเดล 3 มิติ ใบพัดหมุนตามรอบ ; มองตรงจากด้านบนยังใช้ภาพนิ่งเหมือนเดิม
    S.decalSets.forEach((d) => { d.mesh.visible = flat; }); if (S.explSet) S.explSet.visible = !flat;
    if (S.shrimp) S.shrimp.visible = false;
    todApply(hourNow());
    floorOnlyApply();
    S.group.scale.y = 1;
  }

  function resize() {
    if (!R) return;
    const box = $('pond3d'), w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
    R.renderer.setSize(w, h, false); R.camera.aspect = w / h; R.camera.updateProjectionMatrix();
  }

  function fitDist() { const asp = R.camera.aspect || 2, k = 0.933; return Math.max((L + 36) / (k * asp), (WD + 36) / k) * 0.92; }
  window.__p3Dbg = () => S; window.__p3FSDbg = () => FS;   // (ทดสอบ)
  window.__p3FocusPond = (key) => {   // โหมดจัดการบ่อ: ย้ายกล้องไปมองบ่อที่เลือก
    const F2 = F; if (!F2 || !F2.res || !orb) return; let tx = 0, tz = 0, dist = orb.d0;
    if (key === 'reservoir' && F2.res) { tx = F2.res.cx; tz = F2.res.cz; dist = Math.max(F2.res.a, F2.res.b) * 3.4 + 20; }
    else if (key === 'canal' && F2.canalPts && F2.canalPts.length) { const p = F2.canalPts[Math.floor(F2.canalPts.length * 0.5)]; tx = p.x; tz = p.z; dist = 170; }
    orb.preset = null; orb.set = true; orb.tx = tx; orb.tz = tz; orb.dist = dist; orb.pol = Math.PI / 4; orb.az = 0;
  };
  // ===== ย้าย/หมุนโรงคัดกับโกดังอาหาร (เจ้าของสั่ง 2026-12-18): ตำแหน่ง+ทิศเก็บใน state.cfg.bld (window.__bldStore) → เซฟ/ผู้ชมเห็น =====
  function bldPts(o, x, z, r) { const hx = o.size[0] / 2, hz = o.size[2] / 2, c = Math.cos(r), s = Math.sin(r), P = [[x, z]]; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => { const lx = a * hx, lz = b * hz; P.push([x + lx * c + lz * s, z - lx * s + lz * c]); }); return P; }
  function segDist(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1; let u = ((px - ax) * dx + (pz - az) * dz) / L2; u = Math.max(0, Math.min(1, u)); return Math.hypot(px - (ax + dx * u), pz - (az + dz * u)); }
  function bldValid(key, x, z, r) {   // วางได้ไหม: ในขอบฟาร์ม • ไม่ทับบ่อ/คลอง/ถนน/อาคารอีกหลัง • พื้นราบ
    const o = S.bldObj && S.bldObj[key]; if (!o) return false; const P = bldPts(o, x, z, r); let ymin = 1e9, ymax = -1e9;
    for (const [px, pz] of P) {
      if (px < F.x0 + 10 || px > F.x1 - 10 || pz < F.z0 + 10 || pz > F.z1 - 10) return false;
      if (nrm(px, pz) < 1.12) return false; if (F.res && F.res.n(px, pz) < 1.12) return false; if (F.p2 && F.p2.n(px, pz) < 1.3) return false; if (F.waste && F.waste.n && F.waste.n(px, pz) < 1.12) return false;
      for (const q of F.canalPts) if (Math.hypot(px - q.x, pz - q.z) < F.cw / 2 + 4) return false;
      for (let i = 0; i + 1 < F.roadPts.length; i++) if (segDist(px, pz, F.roadPts[i].x, F.roadPts[i].z, F.roadPts[i + 1].x, F.roadPts[i + 1].z) < F.rw / 2 + 2.5) return false;
      if (S.entryRoad && segDist(px, pz, S.entryRoad.a.x, S.entryRoad.a.z, S.entryRoad.b.x, S.entryRoad.b.z) < 3.2) return false;
      const y = groundY(px, pz); ymin = Math.min(ymin, y); ymax = Math.max(ymax, y);
    }
    if (ymax - ymin > (key === 'dog' ? 0.15 : 1.0)) return false;   /* บ้านหมา: พื้นราบเท่านั้น และไม่ทับอุปกรณ์/ถังบนคัน */
    if (key === 'dog') { const tx0 = -dxAt(RAMP + 1.2), obs = [[tx0, 0, 6], [tx0, 7, 4]]; ((window.__pond3dCfg || {}).equip || []).forEach((e) => { if (e.x != null) obs.push([e.x, e.z, 3.5]); }); for (const q of obs) if (Math.hypot(x - q[0], z - q[1]) < q[2] + 1.5) return false; }
    for (const k2 of Object.keys(S.bldObj)) if (k2 !== key) { const o2 = S.bldObj[k2], ox = o2.holder.position.x, oz = o2.holder.position.z; if (Math.hypot(x - ox, z - oz) < (Math.max(o.size[0], o.size[2]) + Math.max(o2.size[0], o2.size[2])) / 2 + 1) return false; }
    return true;
  }
  function bldApply(key, x, z, r) {
    const o = S.bldObj && S.bldObj[key]; if (!o) return; const gy = groundY(x, z) - 0.05; o.holder.position.set(x, gy, z); o.holder.rotation.y = r;
    if (o.sg) { o.sg.position.set(x, gy, z); o.sg.rotation.y = r; } if (o.gh) { o.gh.position.set(x, gy, z); o.gh.rotation.y = r; }
    if (key === 'shed') { if (S.shedBox) { S.shedBox.cx = x; S.shedBox.cz = z; S.shedBox.th = r; } if (window.__shedInfo) { window.__shedInfo.cx = x; window.__shedInfo.cz = z; } } else if (key === 'wh' && window.__whInfo) { window.__whInfo.cx = x; window.__whInfo.cz = z; }
  }
  function bldTick() {   // โหลดตำแหน่งที่เซฟไว้ครั้งเดียวต่ออาคาร (หลังโมเดลโหลดเสร็จ)
    if (S && S.vehicles && S.vehicles.length !== S.vehChk) { S.vehChk = S.vehicles.length; if (S.vehicles.length >= 2 && vehSeparate()) vehPersist(); }
    if (!S || !S.bldObj || !window.__bldStore) return; for (const k of Object.keys(S.bldObj)) { const o = S.bldObj[k]; if (o.done) continue; if (k === 'shed' && !(o.sg && o.gh)) continue; o.done = true; const v = window.__bldStore[k]; if (v && typeof v.x === 'number') bldApply(k, v.x, v.z, v.r); }
  }
  function bldMoveTo(e) {
    const key = moveId === '__bShed' ? 'shed' : moveId === '__bDog' ? 'dog' : 'wh', o = S.bldObj && S.bldObj[key]; if (!o) return; tapRay.setFromCamera(ptrNdc(e), R.camera); const pt = new THREE.Vector3(); if (!tapRay.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.4), pt)) return;
    const ok = bldValid(key, pt.x, pt.z, o.holder.rotation.y); if (ok) { bldApply(key, pt.x, pt.z, o.holder.rotation.y); const st = window.__bldStore; if (st) st[key] = { x: +pt.x.toFixed(2), z: +pt.z.toFixed(2), r: +o.holder.rotation.y.toFixed(4) }; }
    moveGhostAt(pt.x, pt.z, 0.4); moveGhost.scale.setScalar(6); moveGhost.material.color.set(ok ? 0x22ee88 : 0xff4444);   // เขียว = วางได้ / แดง = วางตรงนี้ไม่ได้ (ทับบ่อ ถนน คลอง อาคาร หรือพื้นเอียง)
  }
  window.__p3BldRot = (key) => {   // หมุนทีละ 90° (4 ทิศ) ; คืน false ถ้าหมุนแล้วชนของอื่น
    const o = S && S.bldObj && S.bldObj[key]; if (!o) return false; const r2 = o.holder.rotation.y + Math.PI / 2, x = o.holder.position.x, z = o.holder.position.z; if (!bldValid(key, x, z, r2)) return false;
    bldApply(key, x, z, r2); const st = window.__bldStore; if (st) st[key] = { x: +x.toFixed(2), z: +z.toFixed(2), r: +r2.toFixed(4) }; if (window.__vehSaved) window.__vehSaved(); return true;
  };
  // ย้ายกล้องไปดูโรงคัด/โกดังอาหาร (เจ้าของสั่ง 2026-12-18): ไม่เปลี่ยนโหมดบ่อ — แค่เลื่อนภาพไปที่นั่นแบบนุ่มๆ จากจุดที่อยู่ตอนนี้
  window.__p3FocusSpot = (key) => {
    const inf = key === 'shed' ? window.__shedInfo : key === 'warehouse' ? window.__whInfo : null; if (!inf || !orb) return false;
    orb.preset = null; orb.set = true; const f = { tx: orb.tx, tz: orb.tz, dist: orb.dist, pol: orb.pol, az: orb.az }, t = { tx: inf.cx, tz: inf.cz, dist: 60, pol: 0.95, az: 0 }, t0 = performance.now(), D = 900;
    let dA = t.az - f.az; dA = Math.atan2(Math.sin(dA), Math.cos(dA));
    const step = () => { const u = Math.min(1, (performance.now() - t0) / D), e = u * u * (3 - 2 * u); orb.tx = f.tx + (t.tx - f.tx) * e; orb.tz = f.tz + (t.tz - f.tz) * e; orb.dist = f.dist + (t.dist - f.dist) * e; orb.pol = f.pol + (t.pol - f.pol) * e; orb.az = f.az + dA * e; try { placeOrbit(); } catch (e2) { /* ข้าม */ } if (u < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step); return true;
  };
  window.__p3FocusXZ = (x, z, dist) => {   /* พากล้องเลื่อน+ซูมไปที่จุดบนฟาร์ม (ปุ่มเครื่องตีน้ำชำรุด) */
    if (!orb) return false; orb.preset = null; orb.set = true; const f = { tx: orb.tx, tz: orb.tz, dist: orb.dist, pol: orb.pol }, t = { tx: x, tz: z, dist: dist || 32, pol: 0.85 }, t0 = performance.now(), D = 900;
    const step = () => { const u = Math.min(1, (performance.now() - t0) / D), e = u * u * (3 - 2 * u); orb.tx = f.tx + (t.tx - f.tx) * e; orb.tz = f.tz + (t.tz - f.tz) * e; orb.dist = f.dist + (t.dist - f.dist) * e; orb.pol = f.pol + (t.pol - f.pol) * e; try { placeOrbit(); } catch (e2) { /* ข้าม */ } if (u < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step); return true;
  };
  window.__p3Glide = (dx, dz) => {   /* สลับบ่อ: เริ่มจากจุดของบ่อเดิม (พิกัดใหม่ = dx,dz) แล้วบินมาบ่อที่เลือก (0,0) */
    if (!orb) return false; setMode('farm'); const d1 = R ? fitDist() : orb.dist; orb.preset = 'farm'; orb.set = true; const t0 = performance.now(), D = 1600, d0 = Math.max(d1, Math.hypot(dx, dz) * 1.9 + 60);
    const step = () => { const u = Math.min(1, (performance.now() - t0) / D), e = u * u * (3 - 2 * u); orb.tx = dx * (1 - e); orb.tz = dz * (1 - e); orb.dist = d0 + (d1 - d0) * e; orb.pol = Math.PI / 4; orb.az = 0; try { placeOrbit(); } catch (e2) { /* ข้าม */ } if (u < 1) requestAnimationFrame(step); };
    step(); return true;
  };
  window.__p3Cam = (tx, tz, dist, pol) => { orb.tx = tx; orb.tz = tz; if (dist) orb.dist = dist; if (pol) orb.pol = pol; orb.set = true; };   // (ทดสอบ) ย้ายกล้องไปที่จุดที่ต้องการ
  // ===== โหมดขับรถ (ขับเล่นรอบฟาร์ม — เจ้าของสั่ง 2026-12-17) : ขับรถกระบะที่จอดหน้าโรงคัด ; เปิดจากหลังบ้าน `driveMode` (แอดมิน/ผู้เล่นทดสอบใช้ได้ก่อน) =====
  // หัวรถ = ทิศ -x ของโมเดล (ฝากระโปรงอยู่ซ้าย) → เวกเตอร์เดินหน้า = (-cos ψ, sin ψ) เมื่อ ψ = มุมหมุนรอบแกนตั้งของรถ ; เลี้ยวขวา = ψ ลดลง
  const DR = window.__p3DR = { on: false, x: 0, z: 0, psi: 0, v: 0, jx: 0, jy: 0, keys: {}, cam0: null, last: 0, ui: null };
  function drivable(x, z) {
    if (!F || farmSample(x, z).h < (S.parkTruck && S.parkTruck.tractor ? -0.95 : -0.62)) return false;
    if (x < F.x0 + 30 || x > F.x1 - 30 || z < F.z0 + 30 || z > F.z1 - 20) return false;
    { const wo = S.bldObj && S.bldObj.wh; if (wo) { const hw = wo.holder, dx = x - hw.position.x, dz = z - hw.position.z, c = Math.cos(hw.rotation.y), s = Math.sin(hw.rotation.y), lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) < wo.size[0] / 2 + 2.5 && Math.abs(lz) < wo.size[2] / 2 + 2.0) return false; } }   // โกดังอาหารกันรถขับทะลุ
    const b = S.shedBox; if (b) { const dx = x - b.cx, dz = z - b.cz, c = Math.cos(b.th), s = Math.sin(b.th), lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) < b.hx + 1.5 && Math.abs(lz) < b.hz + 1.0) return false; }
    if (S.obst) for (const o of S.obst) if (Math.hypot(x - o.x, z - o.z) < o.r + 1.6) return false;
    if (S.vehicles) for (const v of S.vehicles) if (v !== S.parkTruck && v !== DR.towVeh && v !== (S.parkTruck && (S.parkTruck.cpl || S.parkTruck.passThru))) { const ddx = x - v.wx, ddz = z - v.wz, fvx = -Math.cos(v.rot), fvz = Math.sin(v.rot), al = ddx * fvx + ddz * fvz, sd = -ddx * fvz + ddz * fvx; if (Math.abs(al) < v.len * 0.5 + 0.8 && Math.abs(sd) < 2.1) return false; }   // ชนรถคันอื่นที่จอดอยู่ไม่ได้ (กล่องตามทิศรถ)
    return true;
  }
  // ===== จำตำแหน่งรถที่จอด (เจ้าของสั่ง 2026-12-18): เก็บใน state.cfg.veh ผ่านเซฟเกม → อัปเดตเว็บแล้วรถจอดตรงที่เคยจอด =====
  const FARM_PARK = { 'farm-truck': 2, '/sim-assets/tractor.glb': 2 };
  function vehApply(v, key) {
    v.key = key; try { const st = window.__vehStore, o = st && st[key]; if (!o || typeof o.x !== 'number') return; if (FARM_PARK[key] && o.p !== FARM_PARK[key]) return;   /* ช่องจอดย้าย 2026-12-27: ตำแหน่งจำเก่าไม่ใช้ */ v.wx = o.x; v.wz = o.z; v.rot = o.r;
      v.hold.position.set(v.wx, groundY(v.wx, v.wz) - 0.03, v.wz); v.hold.rotation.y = v.rot + (v.flip || 0); if (v.label) v.label.position.set(v.wx, groundY(v.wx, v.wz) + (v.lh || 4.2), v.wz); } catch (e) { /* ข้าม */ }
  }
  // กันรถจอดซ้อนกัน (เจ้าของแจ้ง 2026-12-18: รีเฟรชแล้วรถ 2 คันทับกัน): ตรวจทุกคู่ด้วยสี่เหลี่ยมหมุน (SAT) ถ้าทับกันให้ถอยคันหลังออกจากคันแรกจนพ้น (ไม่แตะรถที่กำลังขับ/ถูกลาก)
  function vehOverlap(a, b) {
    if (a.path || b.path) return false;   // กำลังวิ่งเข้าฟาร์ม ไม่นับว่าจอดทับ
    const ax = [-Math.cos(a.rot), Math.sin(a.rot)], bx = [-Math.cos(b.rot), Math.sin(b.rot)], ay = [ax[1], -ax[0]], by = [bx[1], -bx[0]], ha = [a.len / 2 + 0.4, 1.6], hb = [b.len / 2 + 0.4, 1.6], d = [b.wx - a.wx, b.wz - a.wz];
    for (const ax_ of [ax, ay, bx, by]) { const dd = Math.abs(d[0] * ax_[0] + d[1] * ax_[1]); const ra = ha[0] * Math.abs(ax[0] * ax_[0] + ax[1] * ax_[1]) + ha[1] * Math.abs(ay[0] * ax_[0] + ay[1] * ax_[1]), rb = hb[0] * Math.abs(bx[0] * ax_[0] + bx[1] * ax_[1]) + hb[1] * Math.abs(by[0] * ax_[0] + by[1] * ax_[1]); if (dd > ra + rb) return false; }
    return true;
  }
  function vehSeparate() {
    if (!S || !S.vehicles || DR.on || window.__spectate) return false; let moved = false;
    for (let i = 0; i < S.vehicles.length; i++) for (let j = i + 1; j < S.vehicles.length; j++) {
      const a = S.vehicles[i], b = S.vehicles[j]; if (a === DR.towVeh || b === DR.towVeh || a.cplTo === b || b.cplTo === a || !vehOverlap(a, b)) continue;
      let dx = b.wx - a.wx, dz = b.wz - a.wz; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; if (L < 0.01) { dx = 1; dz = 0; }
      for (let k = 0; k < 60 && vehOverlap(a, b); k++) { b.wx += dx * 0.5; b.wz += dz * 0.5; moved = true; }
      b.hold.position.set(b.wx, groundY(b.wx, b.wz) - 0.03, b.wz); if (b.label) b.label.position.set(b.wx, groundY(b.wx, b.wz) + (b.lh || 4.2), b.wz);
    }
    return moved;
  }
  function vehPersist(noSave) {
    try { const st = window.__vehStore; if (!st || !S || !S.vehicles) return; S.vehicles.forEach((v) => { if (v.key) { st[v.key] = { x: +v.wx.toFixed(2), z: +v.wz.toFixed(2), r: +v.rot.toFixed(4) }; if (FARM_PARK[v.key]) st[v.key].p = FARM_PARK[v.key]; if (v.rig === 'r') st[v.key].c = v.cplTo ? 1 : 0; } }); if (!noSave && window.__vehSaved) window.__vehSaved(); } catch (e) { /* ข้าม */ }
  }
  function driveUi() {
    if (DR.ui) return DR.ui; const host = document.getElementById('pond3d'); if (!host) return null;
    const mk = (css, html) => { const e = document.createElement('div'); e.style.cssText = 'position:absolute;z-index:70;touch-action:none;user-select:none;-webkit-user-select:none;' + css; if (html) e.innerHTML = html; host.appendChild(e); return e; };
    const btn = { style: {}, addEventListener() {} };   // (ไม่มีปุ่ม "ขับรถ" บนจอแล้ว — เจ้าของสั่ง: แตะที่ตัวรถเพื่อขึ้นรถ)
    const out = mk('right:34px;bottom:282px;background:rgba(14,26,56,.92);color:#fff;border:2px solid #7fe3ff;border-radius:14px;padding:10px 16px;font:800 15px sans-serif;cursor:pointer;display:none;', '🚪 ลงจากรถ');
    const spd = mk('left:24px;bottom:205px;color:#fff;font:800 20px sans-serif;text-shadow:0 1px 4px #000;display:none;pointer-events:none;', '0 กม./ชม.');
    const base = mk('right:20px;bottom:110px;width:150px;height:150px;border-radius:50%;background:rgba(14,26,56,.55);border:3px solid rgba(255,180,84,.8);display:none;'), knob = document.createElement('div'); knob.style.cssText = 'position:absolute;left:43px;top:43px;width:64px;height:64px;border-radius:50%;background:rgba(255,180,84,.9);box-shadow:0 2px 8px rgba(0,0,0,.5);pointer-events:none'; base.appendChild(knob);
    const brk = mk('left:24px;bottom:130px;width:124px;height:60px;border-radius:16px;background:rgba(160,30,40,.88);border:3px solid #ffd0d0;color:#fff;font:800 20px/54px sans-serif;text-align:center;display:none;', '🛑 เบรก');
    { const stl = document.createElement('style'); stl.textContent = 'body.p3driving #p3Pan, body.p3driving #p3Cyc, body.p3driving #stageBadge { display: none !important; } @keyframes p3spblink { 0%, 100% { box-shadow: 0 0 0 0 rgba(255,180,84,0); filter: none; } 50% { box-shadow: 0 0 14px 4px rgba(255,180,84,.95); filter: brightness(1.5); } } body.p3driving .sp[data-sp="1"] { animation: p3spblink 1s infinite; }'; document.head.appendChild(stl); }   // โหมดขับรถ: ซ่อนปุ่มมือ(เลื่อนภาพ) ปุ่มวัฏจักร และการ์ดสถานะกุ้ง "กำลังเลี้ยง" (ซ้อนกับปุ่มเบรกบนมือถือ) ฝั่งขวา
    { let bp = null; brk.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); bp = e.pointerId; brk.setPointerCapture(bp); DR.keys[' '] = 1; brk.style.filter = 'brightness(1.3)'; }); const bu = (e) => { if (e.pointerId !== bp) return; bp = null; delete DR.keys[' ']; brk.style.filter = ''; }; brk.addEventListener('pointerup', bu); brk.addEventListener('pointercancel', bu); }
    const camB = mk('width:56px;height:56px;border-radius:50%;background:rgba(14,26,56,.92);border:3px solid #ffb454;color:#fff;font:800 26px/50px sans-serif;text-align:center;display:none;cursor:pointer;animation:p3spblink 1s infinite;', '🎥'); camB.title = 'กลับโหมดกล้องปกติ'; camB.id = 'p3CamBack';   /* ตำแหน่งอยู่ใน sim.css (#p3CamBack) */
    camB.addEventListener('pointerdown', (e) => e.stopPropagation()); camB.addEventListener('click', (e) => { e.stopPropagation(); const c = DR.camRest; DR.camRest = null; camB.style.display = 'none'; if (c) { orb.tx = c.tx; orb.tz = c.tz; orb.dist = c.dist; orb.pol = c.pol; orb.az = c.az; orb.preset = c.preset; orb.set = c.set; try { placeOrbit(); } catch (e2) { /* ข้าม */ } } });   // ปุ่มกระพริบ: โผล่เฉพาะหลังลงจากรถ → กดแล้วกลับมุมกล้องปกติ (ก่อนขึ้นรถ)
    const tow = mk('right:34px;bottom:350px;min-width:124px;text-align:center;background:rgba(20,80,40,.92);border:3px solid #b8ffd0;border-radius:16px;color:#fff;font:800 18px/54px sans-serif;display:none;cursor:pointer;', '🪢 ลากรถ'), relB = mk('right:34px;bottom:350px;min-width:124px;text-align:center;background:rgba(110,70,10,.92);border:3px solid #ffe3a0;border-radius:16px;color:#fff;font:800 18px/54px sans-serif;display:none;cursor:pointer;', '🔓 ปล่อยรถ');
    const hitB = mk('right:34px;bottom:350px;min-width:124px;text-align:center;background:rgba(16,60,120,.92);border:3px solid #a8d4ff;border-radius:16px;color:#fff;font:800 18px/54px sans-serif;display:none;cursor:pointer;', '🔗 ต่อพวง'), unhB = mk('right:34px;bottom:350px;min-width:124px;text-align:center;background:rgba(120,50,20,.92);border:3px solid #ffc9a0;border-radius:16px;color:#fff;font:800 18px/54px sans-serif;display:none;cursor:pointer;', '⛓️ ถอดพวง');
    [tow, relB, hitB, unhB].forEach((b) => b.addEventListener('pointerdown', (e) => e.stopPropagation())); hitB.addEventListener('click', (e) => { e.stopPropagation(); const tr = rigNear(); if (tr) { rigCouple(S.parkTruck, tr); vehPersist(true); } }); unhB.addEventListener('click', (e) => { e.stopPropagation(); if (Math.abs(DR.v) < 1) rigUncouple(S.parkTruck); }); tow.addEventListener('click', (e) => { e.stopPropagation(); towAttach(); }); relB.addEventListener('click', (e) => { e.stopPropagation(); towRelease(); });
    let pid = null; const setJ = (e) => { const r = base.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = e.clientX - cx, dy = e.clientY - cy; if (portraitMq.matches) { const t = dx; dx = dy; dy = -t; } const L = Math.hypot(dx, dy), R0 = 60, k = L > R0 ? R0 / L : 1; dx *= k; dy *= k; DR.jx = dx / R0; DR.jy = -dy / R0; knob.style.left = (43 + dx) + 'px'; knob.style.top = (43 + dy) + 'px'; };
    base.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); pid = e.pointerId; base.setPointerCapture(pid); setJ(e); });
    base.addEventListener('pointermove', (e) => { if (e.pointerId === pid) { e.preventDefault(); setJ(e); } });
    const rel = (e) => { if (e.pointerId !== pid) return; pid = null; DR.jx = DR.jy = 0; knob.style.left = '43px'; knob.style.top = '43px'; };
    base.addEventListener('pointerup', rel); base.addEventListener('pointercancel', rel);
    out.addEventListener('click', (e) => { e.stopPropagation(); driveExit(); });
    out.addEventListener('pointerdown', (e) => e.stopPropagation());
    // ปุ่มคีย์บอร์ด (ใช้ e.code → ใช้ได้แม้เปลี่ยนเป็นแป้นภาษาไทย): W/↑ เดินหน้า, S/↓ ถอย, A/← เลี้ยวซ้าย, D/→ เลี้ยวขวา, Space เบรก, Esc ลงรถ
    const KM = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ArrowUp: 'arrowup', ArrowDown: 'arrowdown', ArrowLeft: 'arrowleft', ArrowRight: 'arrowright', Space: ' ' };
    window.addEventListener('keydown', (e) => { if (!DR.on) return; const t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return; const k = KM[e.code]; if (k) { DR.keys[k] = 1; e.preventDefault(); } if (e.code === 'Escape') driveExit(); });
    window.addEventListener('keyup', (e) => { const k = KM[e.code]; if (k) delete DR.keys[k]; });
    return (DR.ui = { btn, out, spd, base, brk, tow, rel: relB, hit: hitB, unh: unhB, camB });
  }
  // ===== รถ 10 ล้อวิ่งน้ำเค็ม + พวง (เจ้าของสั่ง 2026-12-22): ต่อ/ถอดพวงได้ ; ลากแบบธรรมชาติ = ท้ายพวงตามหลังเป็นมุมเรียวเมื่อเลี้ยว (จุดแกนท้ายถูกตะขอลากไปตามความยาวคงที่) =====
  const rigF = (r) => ({ x: -Math.cos(r), z: Math.sin(r) });
  const rigAng = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  function rigPose(tk, x, z, psi) {
    const tr = tk.cpl, ft = rigF(psi), hx = x - ft.x * tk.hookD, hz = z - ft.z * tk.hookD, fo = rigF(tr.rot), ax = tr.wx - fo.x * tr.axD, az = tr.wz - fo.z * tr.axD, D = tr.eyeD + tr.axD;
    let ux = ax - hx, uz = az - hz, L = Math.hypot(ux, uz); if (L < 1e-4) { ux = -ft.x; uz = -ft.z; L = 1; } ux /= L; uz /= L;
    const fx = -ux, fz = -uz, cx = hx + ux * D, cz = hz + uz * D;
    return { wx: cx + fx * tr.axD, wz: cz + fz * tr.axD, rot: Math.atan2(fz, -fx) };
  }
  function rigPlace(v) {
    const f = rigF(v.rot), hl = v.len * 0.45, yF = groundY(v.wx + f.x * hl, v.wz + f.z * hl), yB = groundY(v.wx - f.x * hl, v.wz - f.z * hl);
    v.hold.rotation.order = 'YXZ'; v.hold.position.set(v.wx, groundY(v.wx, v.wz) - 0.03, v.wz); v.hold.rotation.set(0, v.rot + (v.flip || 0), -Math.atan2(yF - yB, hl * 2)); if (v.label) v.label.position.set(v.wx, groundY(v.wx, v.wz) + (v.lh || 4.2), v.wz);
  }
  function rigNear() {
    const tk = S && S.parkTruck; if (!tk || tk.rig !== 't' || tk.cpl || !S.vehicles) return null; const ft = rigF(DR.psi), hx = DR.x - ft.x * tk.hookD, hz = DR.z - ft.z * tk.hookD;
    for (const v of S.vehicles) { if (v.rig !== 'r' || v.cplTo) continue; const fo = rigF(v.rot), ex = v.wx + fo.x * v.eyeD, ez = v.wz + fo.z * v.eyeD; if (Math.hypot(ex - hx, ez - hz) < 3.4 && Math.abs(rigAng(v.rot - DR.psi)) < 1.15) return v; }
    return null;
  }
  function rigCouple(tk, tr) {
    const ft = rigF(tk.rot), hx = tk.wx - ft.x * tk.hookD, hz = tk.wz - ft.z * tk.hookD, fo = rigF(tr.rot);
    tr.wx = hx - fo.x * tr.eyeD; tr.wz = hz - fo.z * tr.eyeD; tk.cpl = tr; tr.cplTo = tk; tk.passThru = null; rigPlace(tr);
  }
  function rigUncouple(tk) { const tr = tk && tk.cpl; if (!tr) return; tk.cpl = null; tr.cplTo = null; tk.passThru = tr; vehPersist(); }
  /* รถน้ำเค็มออกไปรับน้ำ (เจ้าของสั่ง 2026-12-22): ซ่อนรถหัวลาก (+พวงถ้าต่ออยู่) ออกจากฉากและจากรายการรถ แล้วคืนกลับที่เดิมเมื่อถึงเวลา */
  window.__p3SaltRig = () => { const T = S && S.vehicles && S.vehicles.find((v) => v.rig === 't'); if (!T) return { coupled: false }; const dr = DR.on && S.parkTruck === T; return { coupled: !!T.cpl, x: dr ? DR.x : T.wx, z: dr ? DR.z : T.wz }; };
  function saltHide(T) { T.leave = null; (T.awayList || []).forEach((v) => { v.hold.visible = false; if (v.label) v.label.visible = false; }); S.vehicles = S.vehicles.filter((v) => (T.awayList || []).indexOf(v) < 0); }
  function saltLeaveStep(dt) {   /* รถน้ำเค็มค่อยๆ ขับออกจากฟาร์มตามถนน แล้วค่อยหายไป (เจ้าของสั่ง 2026-12-22) */
    const T = window.__p3AwayT; if (!S || !T || !(T.leave || T.arrive)) return; const L = T.leave || T.arrive; let left = 9 * Math.min(dt || 0.016, 0.1);
    while (left > 0 && L.i < L.pts.length) { const t = L.pts[L.i], dx = t.x - T.wx, dz = t.z - T.wz, d = Math.hypot(dx, dz); if (d < 1e-6) { L.i++; continue; } T.rot = Math.atan2(dz, -dx); const a = Math.min(left, d); T.wx += dx / d * a; T.wz += dz / d * a; left -= a; if (a >= d - 1e-9) L.i++; }
    rigPlace(T); if (T.cpl) { T.cpl.rot = T.rot; rigCouple(T, T.cpl); }
    if (L.i >= L.pts.length) { if (T.leave) saltHide(T); else { T.arrive = null; T.rot = T.home.rot; T.awayList = null; window.__p3AwayT = null; rigPlace(T); if (T.cpl) { T.cpl.rot = T.rot; rigCouple(T, T.cpl); } } }
  }
  /* เส้นทางจากจุด (x,z) ออกไปทางถนน: ตรงไปได้ถ้าไม่ตัดบ่อ ; ถ้าตัดบ่อให้อ้อมตามสันคันไปทางเข้า แล้วออกถนน (เจ้าของแจ้งรถลุยน้ำ 2026-12-23) */
  function saltRoute(x, z) {
    let bi = 0, bd = 1e9; F.roadPts.forEach((p, i) => { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; bi = i; } });
    const q = F.roadPts[bi], lim = trRingR(-3); let cross = false; for (let k = 0; k <= 40 && !cross; k++) if (nrm(x + (q.x - x) * k / 40, z + (q.z - z) * k / 40) < lim) cross = true;
    return cross ? [{ x, z }].concat(trArc(Math.atan2(z, x), TR.TH0), trRoadOut().slice(1)) : [{ x, z }].concat(F.roadPts.slice(bi));
  }
  window.__p3SaltTrip = (on) => {
    if (!S) return; if (on) {
      const T = (S.vehicles || []).find((v) => v.rig === 't'); if (!T || T.awayList) return; if (DR.on && S.parkTruck === T) driveExit();
      T.awayList = [T].concat(T.cpl ? [T.cpl] : []); window.__p3AwayT = T; T.home = { x: T.wx, z: T.wz, rot: T.rot };
      T.leave = { pts: saltRoute(T.wx, T.wz), i: 1 }; T.awayList.forEach((v) => { if (v.label) v.label.visible = false; });
    } else {
      const T = window.__p3AwayT; if (!T || !T.awayList) return; T.leave = null;
      T.awayList.forEach((v) => { v.hold.visible = true; if (S.vehicles.indexOf(v) < 0) S.vehicles.push(v); });
      if (T.home && F.roadPts && F.roadPts.length > 1) {   /* ขับเข้าฟาร์มตามถนนมาจอดที่เดิม (เจ้าของสั่ง 2026-12-22) */
        const pts = saltRoute(T.home.x, T.home.z).reverse(); T.wx = pts[0].x; T.wz = pts[0].z; T.arrive = { pts, i: 1 }; if (T.cpl) T.cpl.rot = T.rot; rigPlace(T); if (T.cpl) rigCouple(T, T.cpl);
      } else { T.awayList.forEach((v) => rigPlace(v)); T.awayList = null; window.__p3AwayT = null; }
    }
  };
  function driveEnter(veh) {
    if (DR.on || !S || !S.parkTruck) return; if (veh) S.parkTruck = veh; const pt = S.parkTruck; try { const sp = window.__simSpeed; if (sp && sp.get() !== 1) sp.set(1, '🚗 โหมดขับรถ: ล็อกความเร็วเกมเป็น ×1 (กันภาพกระตุก) — เวลาเกมนับต่อ'); } catch (e) { /* ข้าม */ } DR.on = true; DR.x = pt.wx; DR.z = pt.wz; DR.psi = pt.rot; DR.len = pt.len || 5.4; DR.v = 0; DR.last = performance.now();
    DR.cam0 = { tx: orb.tx, tz: orb.tz, dist: orb.dist, pol: orb.pol, az: orb.az, preset: orb.preset, set: orb.set }; orb.preset = null; orb.set = true; document.body.classList.add('p3driving');
  }
  // ===== โหมดลากรถ (เจ้าของสั่ง 2026-12-18): ขับรถไถเข้าพื้นที่ "หน้า/ท้าย" ของรถคันอื่น → ปุ่ม "ลากรถ" → รถคันนั้นตามหลังรถไถ → "ปล่อยรถ" =====
  function towNear() {
    const me = S.parkTruck; if (!me || !me.tractor || !S.vehicles) return null; let best = null, bd = 1e9;
    for (const v of S.vehicles) { if (v === me || v.tractor || v.rig) continue; const fvx = -Math.cos(v.rot), fvz = Math.sin(v.rot), hl = v.len / 2 + 1.4;
      for (const end of [1, -1]) { const ax = v.wx + fvx * hl * end, az = v.wz + fvz * hl * end, d = Math.hypot(DR.x - ax, DR.z - az); if (d < 4.2 && d < bd) { bd = d; best = { v, end }; } } }
    return best;
  }
  function towAttach() {
    if (DR.towVeh || !DR.on) return; const n = towNear(); if (!n) return; const v = n.v, me = S.parkTruck;
    // ยึดรถคันที่ลากเข้ากับรถไถแบบแข็ง (rigid): จำตำแหน่ง/ทิศสัมพัทธ์ตอนกดลาก → รถคันที่ถูกลากไม่กลับหัว ไม่เปลี่ยนมุม แค่ถูกดึงไปข้างหน้าหรือถอยหลังตามรถไถ
    // (เอาหัวรถไถไปต่อท้ายรถ = ลากด้วยการถอยหลัง ; เอาท้ายรถไถไปต่อ = ลากเดินหน้า — เจ้าของสั่ง 2026-12-18)
    const ux = -Math.cos(DR.psi), uz = Math.sin(DR.psi), wx = Math.sin(DR.psi), wz = Math.cos(DR.psi), dx = v.wx - DR.x, dz = v.wz - DR.z; let a = dx * ux + dz * uz, b = dx * wx + dz * wz, dr = v.rot - DR.psi;
    dr = Math.atan2(Math.sin(dr), Math.cos(dr)); const alignedRel = Math.abs(Math.sin(dr)) < 0.5, minD = (me.len + v.len) / 2 + 0.4;
    if (alignedRel && Math.abs(a) < minD) { a = (a >= 0 ? 1 : -1) * minD; b *= 0.3; }   // กันซ้อนทับกันตอนคล้อง
    DR.towVeh = v; DR.tow = { a, b, dr };
  }
  function towRelease() { DR.towVeh = null; DR.tow = null; }
  function towStep(dt, fx, fz) {
    const v = DR.towVeh, T = DR.tow; if (!v || !T) return; const ux = -Math.cos(DR.psi), uz = Math.sin(DR.psi), wx = Math.sin(DR.psi), wz = Math.cos(DR.psi);
    v.wx = DR.x + T.a * ux + T.b * wx; v.wz = DR.z + T.a * uz + T.b * wz; v.rot = DR.psi + T.dr;
    const hl = v.len * 0.45, vfx = -Math.cos(v.rot), vfz = Math.sin(v.rot), yF = groundY(v.wx + vfx * hl, v.wz + vfz * hl), yB = groundY(v.wx - vfx * hl, v.wz - vfz * hl);
    v.hold.rotation.order = 'YXZ'; v.hold.position.set(v.wx, groundY(v.wx, v.wz) - 0.03, v.wz); v.hold.rotation.set(0, v.rot + (v.flip || 0), (v.flip ? 1 : -1) * Math.atan2(yF - yB, hl * 2)); if (v.label) v.label.position.set(v.wx, groundY(v.wx, v.wz) + (v.lh || 4.2), v.wz);
  }
  window.__p3Veh = () => (S && S.vehicles || []).map((v, i) => ({ i, key: v.key || '', rig: v.rig || '', x: +v.wx.toFixed(2), z: +v.wz.toFixed(2), r: +v.rot.toFixed(3), len: v.len, cpl: !!v.cpl, cplTo: !!v.cplTo }));   /* (ทดสอบ) รายการรถ */
  window.__p3DriveEnter = (i) => driveEnter(S && S.vehicles && S.vehicles[i]);   // (ทดสอบ) ขึ้นรถคันที่ i
  function driveExit() {
    if (!DR.on) return; towRelease(); DR.on = false; DR.v = 0; DR.jx = DR.jy = 0; DR.keys = {}; document.body.classList.remove('p3driving'); const pt = S && S.parkTruck;
    if (pt) { pt.wx = DR.x; pt.wz = DR.z; pt.rot = DR.psi; if (pt.label) pt.label.position.set(DR.x, groundY(DR.x, DR.z) + (pt.lh || 4.2), DR.z); }   // ลงจากรถ = รถจอดอยู่ตรงที่ลง (เจ้าของสั่ง) ; ขึ้นครั้งหน้าเริ่มจากตรงนี้
    DR.on = false; vehSeparate(); vehPersist(); DR.camRest = DR.cam0; DR.cam0 = null; orb.preset = null; orb.set = true; orb.dist = Math.max(orb.dist, 40); try { placeOrbit(); } catch (e) { /* ข้าม */ }   // ลงรถ: ใช้มุมกล้องตรงนั้นต่อเลย (ไม่เด้งกลับมุมเดิม — เจ้าของสั่ง)
  }
  function driveTick() {
    // ผู้ชมฟาร์ม: รถเลื่อนตามตำแหน่งในสแนปชอตของเจ้าของ (ค่อยๆ ไหลไป ไม่กระโดด) ; เจ้าของที่กำลังขับ: เขียนตำแหน่งลง state.cfg.veh ทุก ~0.5 วิ ให้สแนปชอตส่งไปให้ผู้ชม
    if (S && S.vehicles && window.__vehStore) {
      if (window.__spectate) { S.vehicles.forEach((v) => { const o = v.key && window.__vehStore[v.key]; if (!o || typeof o.x !== 'number') return; const dx = o.x - v.wx, dz = o.z - v.wz; if (Math.hypot(dx, dz) > 80) { v.wx = o.x; v.wz = o.z; v.rot = o.r; } else { v.wx += dx * 0.06; v.wz += dz * 0.06; let dr = o.r - v.rot; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); v.rot += dr * 0.06; } v.hold.position.set(v.wx, groundY(v.wx, v.wz) - 0.03, v.wz); v.hold.rotation.y = v.rot + (v.flip || 0); if (v.label) v.label.position.set(v.wx, groundY(v.wx, v.wz) + (v.lh || 4.2), v.wz); }); }
      else if (DR.on) { const t0 = performance.now(); if (!DR.vp || t0 - DR.vp > 500) { DR.vp = t0; S.vehicles.forEach((v) => { if (v === S.parkTruck) { v.wx = DR.x; v.wz = DR.z; v.rot = DR.psi; } }); vehPersist(true); } }
    }
    const ui = driveUi(); if (!ui || !S || !S.parkTruck) return; const can = !!(window.__driveOn === true && !window.__spectate);
    (S.vehicles || [S.parkTruck]).forEach((v) => { if (v.label) v.label.visible = can && !DR.on; }); ui.out.style.display = DR.on ? '' : 'none'; ui.camB.style.display = (!DR.on && DR.camRest && can) ? '' : 'none'; if (DR.on) DR.camRest = null; ui.spd.style.display = DR.on ? '' : 'none'; ui.base.style.display = DR.on ? '' : 'none'; ui.brk.style.display = DR.on ? '' : 'none'; { const nr = DR.on && !DR.towVeh && S.parkTruck.tractor && towNear(); ui.tow.style.display = nr ? '' : 'none'; ui.rel.style.display = DR.on && DR.towVeh ? '' : 'none'; const rg = DR.on && S.parkTruck && S.parkTruck.rig === 't'; ui.hit.style.display = rg && !S.parkTruck.cpl && rigNear() ? '' : 'none'; ui.unh.style.display = rg && S.parkTruck.cpl && Math.abs(DR.v) < 1 ? '' : 'none'; }
    if (!DR.on) return; if (!can) { driveExit(); return; } try { const sp = window.__simSpeed; if (sp && sp.get() > 1) sp.set(1); } catch (e) { /* ข้าม */ }
    const now = performance.now(), dt = Math.min(0.05, Math.max(0.001, (now - DR.last) / 1000)); DR.last = now; const k = DR.keys;
    const t = Math.max(-1, Math.min(1, DR.jy + ((k.arrowup || k.w) ? 1 : 0) - ((k.arrowdown || k.s) ? 1 : 0))), st = Math.max(-1, Math.min(1, DR.jx + ((k.arrowright || k.d) ? 1 : 0) - ((k.arrowleft || k.a) ? 1 : 0)));
    const MAXV = (S.parkTruck.maxv || 14) * (S.parkTruck.cpl ? 0.8 : 1), ACC = 10;
    if (k[' ']) { /* เบรก: ไม่เร่ง */ } else if (t > 0.05) DR.v += ACC * t * dt; else if (t < -0.05) DR.v += ACC * 1.4 * t * dt; else DR.v *= Math.max(0, 1 - 2.2 * dt);
    if (k[' ']) DR.v *= Math.max(0, 1 - 6 * dt);
    DR.v = Math.max(-5, Math.min(MAXV, DR.v)); if (Math.abs(DR.v) < 0.05 && Math.abs(t) < 0.05) DR.v = 0;
    const psi0 = DR.psi; DR.psi -= st * 1.5 * (S.parkTruck.steer || 1) * (S.parkTruck.cpl ? 0.9 : 1) * Math.max(-1.2, Math.min(1.2, DR.v / 7)) * dt;
    const fx = -Math.cos(DR.psi), fz = Math.sin(DR.psi), nx = DR.x + fx * DR.v * dt, nz = DR.z + fz * DR.v * dt;
    const Lh = (DR.len || 5.4) * 0.5, rpv = S.parkTruck.cpl ? rigPose(S.parkTruck, nx, nz, DR.psi) : null; let okMove = drivable(nx, nz) && drivable(nx + fx * Lh, nz + fz * Lh) && drivable(nx - fx * Lh, nz - fz * Lh);
    if (rpv) { const rf = rigF(rpv.rot), hh = S.parkTruck.cpl.len * 0.5; okMove = okMove && Math.abs(rigAng(DR.psi - rpv.rot)) < 1.45 && drivable(rpv.wx, rpv.wz) && drivable(rpv.wx - rf.x * hh, rpv.wz - rf.z * hh) && drivable(rpv.wx + rf.x * hh, rpv.wz + rf.z * hh); }
    if (!okMove && !rpv) { const bad = (x, z, p) => [0, 1, -1].filter((i) => !drivable(x - Math.cos(p) * Lh * i, z + Math.sin(p) * Lh * i)).length, stuck = bad(DR.x, DR.z, psi0); okMove = stuck > 0 && bad(nx, nz, DR.psi) <= stuck; }   /* รถที่จอดล้ำเขตกันชนอยู่แล้วต้องขับออกได้ (เจ้าของแจ้ง 2026-12-27: ขับออกไม่ได้) */
    if (okMove) { const sl = Math.abs(groundY(nx, nz) - groundY(DR.x, DR.z)) / Math.max(0.01, Math.abs(DR.v) * dt); if (sl < (S.parkTruck.tractor ? 1.2 : 0.55)) { DR.x = nx; DR.z = nz; if (rpv) { const rt = S.parkTruck.cpl; rt.wx = rpv.wx; rt.wz = rpv.wz; rt.rot = rpv.rot; } } else DR.v *= -0.2; } else { DR.v *= -0.25; if (rpv) DR.psi = psi0; }
    const pv = S.parkTruck, pt = pv.hold, hl = (pv.len || 5.4) * 0.45, yF = groundY(DR.x + fx * hl, DR.z + fz * hl), yB = groundY(DR.x - fx * hl, DR.z - fz * hl);
    pt.rotation.order = 'YXZ'; pt.position.set(DR.x, groundY(DR.x, DR.z) - 0.03, DR.z); pt.rotation.set(0, DR.psi + (pv.flip || 0), (pv.flip ? 1 : -1) * Math.atan2(yF - yB, hl * 2)); pv.wx = DR.x; pv.wz = DR.z; pv.rot = DR.psi; towStep(dt, fx, fz); if (pv.cpl) rigPlace(pv.cpl); if (pv.passThru && !vehOverlap(pv, pv.passThru)) pv.passThru = null;
    ui.spd.textContent = Math.round(Math.abs(DR.v) * 3.6) + ' กม./ชม.';
    // กล้องตามหลังรถ
    const wantAz = Math.atan2(Math.cos(DR.psi), -Math.sin(DR.psi)); let da = wantAz - orb.az; da = Math.atan2(Math.sin(da), Math.cos(da)); orb.az += da * Math.min(1, dt * 3.2);
    orb.tx += (DR.x + fx * (pv.cpl ? -1 : 4) - orb.tx) * Math.min(1, dt * 6); orb.tz += (DR.z + fz * (pv.cpl ? -1 : 4) - orb.tz) * Math.min(1, dt * 6); orb.dist = 24 + Math.abs(DR.v) * 0.5 + ((DR.len || 5.4) - 5.4) * 1.6 + (pv.cpl ? pv.cpl.len * 0.7 : 0); orb.pol = 1.12; orb.preset = null; orb.set = true; placeOrbit();
  }
  // ===== เสาไฟถนน (เจ้าของสั่ง 2026-12-18): โมเดล street-light.glb สูง 6 ม. + วงแสงบนพื้น/หลอดเรืองแสง (แสงหลอก ไม่ใช้ไฟจริง — เบา) =====
  const GLOW = { pool: null, head: null };
  const glowTex = (stops) => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); stops.forEach((q) => gr.addColorStop(q[0], q[1])); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c); };
  function lampGlow() {
    if (!GLOW.pool) { GLOW.pool = glowTex([[0, 'rgba(255,236,170,0.85)'], [0.35, 'rgba(255,214,120,0.45)'], [0.7, 'rgba(255,190,90,0.14)'], [1, 'rgba(255,170,70,0)']]); GLOW.head = glowTex([[0, 'rgba(255,255,235,1)'], [0.3, 'rgba(255,240,170,0.75)'], [1, 'rgba(255,200,90,0)']]); }
    return GLOW;
  }
  const SL = window.__SL || (window.__SL = { base: null, loading: false, q: [], k: 5.29 });
  function buildLamp(e, wg) {
    const gy = groundY(e.x, e.z), hold = new THREE.Group(), rot = (typeof e.rot === 'number' ? e.rot : 0);
    hold.position.set(e.x, gy, e.z); hold.rotation.y = rot; wg.add(hold);
    const fill = () => { const m = SL.base.clone(true), bx = SL.bx; m.position.set(-(bx.min.x + bx.max.x) / 2 + 0.0, -bx.min.y, -(bx.min.z + bx.max.z) / 2); const g2 = new THREE.Group(); g2.add(m); g2.scale.setScalar(SL.k); hold.add(g2); };
    if (SL.base) fill(); else { SL.q.push(fill); if (!SL.loading && THREE.GLTFLoader) { SL.loading = true; new THREE.GLTFLoader().load('/sim-assets/street-light.glb', (g3) => {
      const base = g3.scene; base.traverse((o) => { if (o.isMesh && o.material) { const m0 = o.material; o.material = new THREE.MeshLambertMaterial({ map: m0.map || null, color: m0.color ? m0.color.clone() : 0xaaaaaa, transparent: !!m0.transparent, opacity: m0.opacity == null ? 1 : m0.opacity, alphaTest: m0.alphaTest || 0, side: m0.side, emissive: 0x2a2a2a, emissiveMap: m0.map || null }); } });
      SL.base = base; SL.bx = new THREE.Box3().setFromObject(base); SL.k = 6 / Math.max(0.1, SL.bx.max.y - SL.bx.min.y); SL.q.forEach((f) => f()); SL.q = []; }, undefined, () => { SL.loading = false; }); } }
    // กล่องแตะเสา
    const pk = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 6.6, 8), new THREE.MeshBasicMaterial({ visible: false })); pk.position.set(e.x, gy + 3.3, e.z); pk.userData.eqId = e.id; wg.add(pk); S.picks.push(pk);
    // แสง: วงบนพื้น (สว่างใกล้เสา จางตามระยะ) + หลอดเรืองแสง — โชว์เฉพาะตอนไฟติด (ดู lampTick)
    const G = lampGlow(), hx = e.x + Math.cos(rot) * 1.45, hz = e.z - Math.sin(rot) * 1.45;
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: G.pool, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); pool.position.set(hx, gy + 0.12, hz); pool.renderOrder = 5; pool.visible = false; wg.add(pool);
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.head, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); head.scale.set(3.4, 3.4, 1); head.position.set(hx, gy + 5.75, hz); head.renderOrder = 44; head.visible = false; wg.add(head);
    S.lamps.push({ id: e.id, pool, head });
  }
  function lampTick() {
    if (!S) return; const f = window.__lampOn;
    if (S.lamps) S.lamps.forEach((L) => { const on = !!(f && f(L.id)); L.pool.visible = on; L.head.visible = on; });
    if (S.shedGlow) S.shedGlow.visible = !!window.__shedLightOn;
    if (window.__nightBugs && S.scene) {   /* แมลงรอบไฟกลางคืน (nightbugs.js) */
      const src = []; if (S.lamps) S.lamps.forEach((L) => { if (L.head.visible) src.push(L.head.getWorldPosition(new THREE.Vector3())); });
      if (S.shedGlow && S.shedGlow.visible) S.shedGlow.children.forEach((o) => { if (o.isSprite) src.push(o.getWorldPosition(new THREE.Vector3())); });
      window.__nightBugs.tick(S.scene, src, performance.now() / 1000, window.__bugNight ? window.__bugNight() : null, qMode === 'smooth');
    }
  }
  let _fxT = 0;
  // ===== เอฟเฟกต์เครื่องสูบจับกุ้ง (เจ้าของสั่ง 2026-12-20): น้ำพุ่งปากท่อ + ฟันเฟืองหมุน + ควันเครื่องยนต์ ; แรงตามคันเร่ง (window.__p3HvFx จาก sim.js) ; หยุดเกม = ภาพค้าง
  function makeHvFx(body, len) {
    // ล้างเอฟเฟกต์ชุดเก่าก่อนเสมอ: ฉากถูกสร้างซ้ำ/โมเดลโหลดซ้อน → ชุดเก่าไม่ถูกอัปเดตอีก ควัน+ฟันเฟืองค้างทั้งที่ดับเครื่องแล้ว (เจ้าของแจ้ง 2026-12-20)
    if (S.hvFx) [S.hvFx.water, S.hvFx.gear].concat(S.hvFx.smoke.map((k) => k.sp)).forEach((o) => { if (o.parent) o.parent.remove(o); });
    S.pumpG.children.filter((o) => o.userData && o.userData.hvfx).forEach((o) => S.pumpG.remove(o));
    const dot = (inner, outer) => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 30); r.addColorStop(0, inner); r.addColorStop(1, outer); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
    const N = 260, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), age = new Float32Array(N), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); for (let i = 0; i < N; i++) { age[i] = Math.random(); pos[i * 3 + 1] = -100; }
    const water = new THREE.Points(geo, new THREE.PointsMaterial({ map: dot('rgba(235,250,255,1)', 'rgba(120,200,235,0)'), size: 0.7, transparent: true, depthWrite: false })); water.frustumCulled = false; water.renderOrder = 46; water.visible = false; water.userData.hvfx = 1; S.pumpG.add(water);
    const stex = dot('rgba(90,90,95,.85)', 'rgba(90,90,95,0)'), smoke = []; for (let i = 0; i < 18; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: stex, transparent: true, depthWrite: false, opacity: 0 })); sp.renderOrder = 47; sp.visible = false; sp.userData.hvfx = 1; S.pumpG.add(sp); smoke.push({ sp, t: i / 18 }); }
    const gc = document.createElement('canvas'); gc.width = gc.height = 128; { const g = gc.getContext('2d'); g.fillStyle = 'rgba(10,20,40,.82)'; g.beginPath(); g.arc(64, 64, 60, 0, 6.283); g.fill(); g.font = '82px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('⚙️', 64, 68); }
    const gear = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, depthTest: false })); gear.scale.set(2.2, 2.2, 1); gear.renderOrder = 48; gear.visible = false; gear.userData.hvfx = 1; S.pumpG.add(gear);
    return { body, len, N, pos, vel, age, water, smoke, gear, last: 0 };
  }
  function hvFxTick() {
    const f = S && S.hvFx; if (!f) return; const q = window.__p3HvFx, on = !!(q && q.on && S.pumpMain && S.pumpMain.visible); f.water.visible = on; f.gear.visible = on; f.smoke.forEach((k) => { k.sp.visible = on; });
    const now = performance.now(), dt = q && q.playing ? Math.min(0.08, Math.max(0, (now - (f.last || now)) / 1000)) : 0; f.last = now; if (!on) return;
    const thr = q.thr; f.body.updateWorldMatrix(true, false); const at = (x, y) => f.body.localToWorld(new THREE.Vector3(x, y, 0)), out = at(f.len, 0), dir = out.clone().sub(at(f.len - 1, 0)); dir.y = 0; dir.normalize();
    const gy = groundY(out.x + dir.x * 2, out.z + dir.z * 2), live = Math.round(f.N * (0.25 + 0.75 * thr)), v0 = 2.5 + 7.5 * thr;
    for (let i = 0; i < f.N; i++) { const j = i * 3; if (i >= live) { f.pos[j + 1] = -100; continue; } f.age[i] += dt; if (f.age[i] > 1 || f.pos[j + 1] < gy - 0.05) { f.age[i] = f.pos[j + 1] < -50 ? f.age[i] % 1 : 0; const sp = v0 * (0.85 + 0.3 * Math.random()), w = 0.25 + 0.5 * thr; f.pos[j] = out.x + (Math.random() - 0.5) * w; f.pos[j + 1] = out.y + (Math.random() - 0.5) * w; f.pos[j + 2] = out.z + (Math.random() - 0.5) * w; f.vel[j] = dir.x * sp + (Math.random() - 0.5); f.vel[j + 1] = Math.random() * 0.8; f.vel[j + 2] = dir.z * sp + (Math.random() - 0.5); }
      f.vel[j + 1] -= 9.8 * dt; f.pos[j] += f.vel[j] * dt; f.pos[j + 1] += f.vel[j + 1] * dt; f.pos[j + 2] += f.vel[j + 2] * dt; }
    f.water.material.size = 0.45 + 0.55 * thr; f.water.geometry.attributes.position.needsUpdate = true;
    const ex = at(f.len * 0.72, 1.7);
    f.smoke.forEach((k, i) => { k.t += dt * (0.25 + 0.9 * thr); if (k.t >= 1) k.t -= 1; const t = k.t; k.sp.position.set(ex.x + Math.sin(i * 2.1) * 0.3 + t * 1.2, ex.y + t * (2.5 + 4 * thr), ex.z + Math.cos(i * 1.7) * 0.3); const s = 0.6 + t * (1.6 + 2.8 * thr); k.sp.scale.set(s, s, 1); k.sp.material.opacity = (1 - t) * (0.25 + 0.65 * thr); });
    const gp = at(f.len * 0.55, 0); f.gear.position.set(gp.x, gp.y + 4.2, gp.z); f.gear.material.rotation -= dt * (2 + 10 * thr);
  }
  // ตัวหนังสือข้างตู้รถห้องเย็น (เจ้าของสั่ง 2026-12-20 — พื้นที่สำหรับสปอนเซอร์ในอนาคต, ไม่มีเบอร์โทร) ; เปลี่ยนข้อความได้ด้วย window.__sponsorText ; หาผิวตู้ด้วยการยิงรังสีจากด้านข้าง
  function truckSign(hold, tm, _on) {
    try {
      hold.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(tm), s = bb.getSize(new THREE.Vector3()), txt = window.__sponsorText || 'กุ้งสดห้องเย็น';
      const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; { const g = cv.getContext('2d'); g.fillStyle = '#173a8a'; g.textAlign = 'center'; g.textBaseline = 'middle'; let px = 180; do { g.font = '900 ' + px + 'px sans-serif'; px -= 4; } while (g.measureText(txt).width > 980 && px > 40); g.fillText(txt, 512, 134); }
      const tx = new THREE.CanvasTexture(cv); tx.anisotropy = 4; const mat = new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false }), x = -0.17 * s.x, y = bb.min.y + 0.64 * s.y, w = 0.5 * s.x, rc = new THREE.Raycaster();
      [1, -1].forEach((side) => { rc.set(new THREE.Vector3(x, y, side * (s.z + 1)), new THREE.Vector3(0, 0, -side)); const hit = rc.intersectObject(tm, true)[0], z = hit ? hit.point.z : side * s.z * 0.5; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), mat); m.position.set(x, y, z + side * s.z * 0.012); if (side < 0) m.rotation.y = Math.PI; m.renderOrder = 7; hold.add(m); });
    } catch (e) { console.warn("truckSign", e); }
  }
  // ===== โหมดจับกุ้ง: ทีมงาน/รถมาถึงตามเวลานัด (เจ้าของสั่ง 2026-12-20) — sim.js บอกว่าต้องมีอะไร ที่นี่สร้าง/เอาออกให้ตรง (สร้างครั้งเดียว ไม่ซ้อน) =====
  function hvProps() {   // ถังน็อคน้ำเย็นหน้าโรงคัด + ช่องจอดรถฟาร์ม
    const sh = S.bldObj && S.bldObj.shed, root = S.pumpG && S.pumpG.parent; if (!sh || !root) return null; const g = new THREE.Group(); g.position.copy(sh.holder.position); g.rotation.y = sh.holder.rotation.y; g.userData.farm = true; root.add(g); const fz = sh.size[2] / 2;
    new THREE.GLTFLoader().load('/sim-assets/gear-icetub.glb', (gl) => { const m = gl.scene; m.traverse((o) => { if (o.isMesh && o.material) { const m0 = o.material; o.material = new THREE.MeshLambertMaterial({ map: m0.map || null, color: m0.color ? m0.color.clone() : 0x2f6fe0, emissive: 0x2a2a2a, emissiveMap: m0.map || null }); } });
      const bx = new THREE.Box3().setFromObject(m), sz = bx.getSize(new THREE.Vector3()), k = 1.35 / Math.max(sz.x, sz.z); m.position.set(-(bx.min.x + bx.max.x) / 2, -bx.min.y, -(bx.min.z + bx.max.z) / 2);
      for (let i = 0; i < 4; i++) { const w = new THREE.Group(); w.add(m.clone(true)); w.scale.setScalar(k); w.position.set(0.8 + i * 1.6, 0.05, fz + 1.3); g.add(w); } }, undefined, () => { /* ข้าม */ });
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512; { const c = cv.getContext('2d'); c.strokeStyle = '#ffd54a'; c.lineWidth = 14; c.setLineDash([36, 22]); c.strokeRect(10, 10, 236, 492); c.fillStyle = '#ffd54a'; c.font = '800 44px sans-serif'; c.textAlign = 'center'; c.fillText('จอดรถฟาร์ม', 128, 270); }
    const spot = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 6.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false })); spot.position.set(3, 0.14, fz + 6.5); spot.renderOrder = 6; g.add(spot);
    return g;
  }
  // อุปกรณ์ทีมคัดบนกระบะรถ 6 ล้อ (เจ้าของสั่ง 2026-12-20): เห็นตอนรถวิ่งเข้า (ขนมา) และตอนกลับ (ยกขึ้นรถแล้วขนกลับ) ; จอดทำงาน = ของอยู่หน้าโรงคัด
  function hvCargo() {
    const root = S.pumpG && S.pumpG.parent; if (!root) return null; const g = new THREE.Group(); g.userData.farm = true; g.visible = false; root.add(g);
    const load = (url, fallback, size, byH, spots) => new THREE.GLTFLoader().load(url, (gl) => { const m = gl.scene; m.traverse((o) => { if (o.isMesh && o.material) { const m0 = o.material; o.material = new THREE.MeshLambertMaterial({ map: m0.map || null, color: m0.color ? m0.color.clone() : fallback, emissive: 0x2a2a2a, emissiveMap: m0.map || null }); } });
      const bx = new THREE.Box3().setFromObject(m), sz = bx.getSize(new THREE.Vector3()), k = size / ((byH ? sz.y : Math.max(sz.x, sz.z)) || 1); m.position.set(-(bx.min.x + bx.max.x) / 2, -bx.min.y, -(bx.min.z + bx.max.z) / 2);
      spots.forEach(([x, y, z]) => { const w = new THREE.Group(); w.add(m.clone(true)); w.scale.setScalar(k); w.position.set(x, y, z); g.add(w); }); }, undefined, () => { /* ข้าม */ });
    load('/sim-assets/gear-icetub.glb', 0x2f6fe0, 1.05, false, [[0.1, 1.4, 0], [1.25, 1.4, 0], [2.4, 1.4, 0], [1.25, 2.0, 0]]);   // แกน +X ของกลุ่ม = ท้ายรถ
    load('/sim-assets/gear-barrel.glb', 0x2255cc, 0.85, true, [[0.55, 1.4, 0.75], [1.85, 1.4, 0.75], [0.55, 1.4, -0.75], [1.85, 1.4, -0.75]]);
    return g;
  }
  function hvCargoTick() {
    const v = S.vehicles.find((q) => q.key === '/sim-assets/team-cage-truck.glb'), on = !!(v && v.path);
    if (S.hvCargoG && S.hvCargoG.parent !== (S.pumpG && S.pumpG.parent)) S.hvCargoG = null;
    if (on && !S.hvCargoG) S.hvCargoG = hvCargo();
    const g = S.hvCargoG; if (!g) return; g.visible = on; if (on) { g.position.set(v.wx, groundY(v.wx, v.wz), v.wz); g.rotation.y = v.rot; }
  }
  window.__p3HarvestScene = (want) => {
    if (!S || !S.harvestVeh || !S.vehicles || !(S.bldObj && S.bldObj.shed && S.bldObj.shed.done)) return false; const have = S.hvHave || (S.hvHave = {}), KEY = { dragCrew: '/sim-assets/team-pickup.glb', sortCrew: '/sim-assets/team-cage-truck.glb', cold6: '/sim-assets/truck-6w-cold.glb', cold10: '/sim-assets/truck-10w-cold.glb', flushCrew: 'flushCrew' };
    Object.keys(KEY).forEach((k) => {
      if (want[k] && !have[k]) { have[k] = 1; if (want.drive && want.drive[k]) (S.hvDrive || (S.hvDrive = {}))[KEY[k]] = k; S.harvestVeh[k](); }
      else if (!want[k] && have[k]) { const v = S.vehicles.find((q) => q.key === KEY[k]); if (!v || (DR.on && S.parkTruck === v) || (v.path && v.path.leaving)) return;
        if (want.leave && want.leave[k] && ((window.__pond3dCfg || {}).speed || 0) > 0) hvLeave(v, k); else hvRemoveVeh(v, k); }
    });
    flushSprayShow(want.flushSpray ? S.vehicles.find((q) => q.key === 'flushCrew' && !q.path) : null, want.flushSpray);
    if (want.props && !S.hvPropsG) S.hvPropsG = hvProps(); else if (!want.props && S.hvPropsG) { if (S.hvPropsG.parent) S.hvPropsG.parent.remove(S.hvPropsG); S.hvPropsG = null; }
    const here = (k) => S.vehicles.some((v) => v.key === KEY[k] && !v.path);
    return { arrived: !!want.sortCrew && here('sortCrew') && (!want.cold6 || here('cold6')) && (!want.cold10 || here('cold10')) };
  };
  // ===== รถทีมงาน/ห้องเย็นวิ่งเข้าฟาร์ม (เจ้าของสั่ง 2026-12-20): ใช้ถนนเดียวกับรถส่งลูกกุ้ง (trRoadIn/trArc) ; เจอรถจอดขวางให้เบี่ยงหลบ ไม่หยุดตัน =====
  // ===== กราฟิกฉีดเลน (เจ้าของสั่ง 2026-12-20): สาย 2 นิ้ว 3 หัวฉีดในบ่อ + น้ำพุ่ง + พื้นที่ฉีดแล้ว (เปียกเป็นมัน ขอบฟอง) ไล่จากฝั่งรถไปหลุมจับตามงานที่ทำ ; คนงาน 3D เพิ่มภายหลัง =====
  function flushSprayShow(v, want) {
    if (!v || !want) { if (S.flFx) S.flFx.g.visible = false; return; }
    if (!S.flFx || S.flFx.g.parent !== v.hold.parent) {
      const g = new THREE.Group(); v.hold.parent.add(g);
      const floor = (x, z) => (window.__p3Floor ? window.__p3Floor(x, z).y : groundY(x, z));
      const c = document.createElement('canvas'); c.width = c.height = 32; const q = c.getContext('2d'), r = q.createRadialGradient(16, 16, 1, 16, 16, 15); r.addColorStop(0, 'rgba(245,252,255,1)'); r.addColorStop(1, 'rgba(150,205,235,0)'); q.fillStyle = r; q.fillRect(0, 0, 32, 32); const tex = new THREE.CanvasTexture(c);
      const NX = 90, NZ = 60, hx = A() * 0.95, hz = B() * 0.95;
      const pg = new THREE.PlaneGeometry(2 * hx, 2 * hz, NX, NZ); pg.rotateX(-Math.PI / 2); const P = pg.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, floor(P.getX(i), P.getZ(i)) + 0.07);
      const col = new Float32Array(P.count * 4); pg.setAttribute('color', new THREE.BufferAttribute(col, 4));
      const wet = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })); wet.frustumCulled = false; wet.renderOrder = 4; g.add(wet);
      const jets = [0, 1, 2].map((i) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(140 * 3), 3)); const water = new THREE.Points(geo, new THREE.PointsMaterial({ map: tex, size: 0.65, transparent: true, depthWrite: false })); water.frustumCulled = false; water.renderOrder = 46; g.add(water);
        const hose = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ color: 0x1f6fe0, emissive: 0x0a2a55 })); hose.frustumCulled = false; g.add(hose); return { water, hose, i, hx: 1e9, hz: 1e9 }; });
      const ctr = new THREE.Mesh(new THREE.CircleGeometry(2.3, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6b5a3c, transparent: true, opacity: 0.75, depthWrite: false })); ctr.position.set(0, -MAXD - 0.03, 0); ctr.renderOrder = 5; g.add(ctr);   // น้ำค้างหลุมกลาง
      const fx = { g, wet, jets, ctr, frac: -1 }; S.flFx = fx;
      const gc = document.createElement('canvas'); gc.width = gc.height = 128; const gq = gc.getContext('2d'); gq.translate(64, 64); gq.fillStyle = '#ffd24a'; gq.strokeStyle = '#1a2440'; gq.lineWidth = 6; gq.beginPath();
      for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, r = (i % 4 < 2) ? 56 : 42; gq[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } gq.closePath(); gq.stroke(); gq.fill(); gq.beginPath(); gq.arc(0, 0, 17, 0, Math.PI * 2); gq.fillStyle = '#1a2440'; gq.fill();
      const gear = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, depthTest: false, depthWrite: false })); gear.scale.set(2.4, 2.4, 1); gear.renderOrder = 60; g.add(gear);
      // คนฉีดเลน 3D (โมเดลจากเจ้าของ 2026-12-21, ตัดก้อนน้ำออก) ไม่มีกระดูก = ยืนถือหัวฉีด หันส่าย และเลื่อนตามแนวที่ฉีด
      if (THREE.GLTFLoader) new THREE.GLTFLoader().load('/sim-assets/flush-man.glb', (gl) => { if (S.flFx !== fx) return; const src = gl.scene; src.traverse((o) => { if (o.isMesh && o.material) { const map = o.material.map || null; o.material = new THREE.MeshLambertMaterial({ map, emissive: 0x333333, emissiveMap: map, side: THREE.DoubleSide }); } });
        const bx = new THREE.Box3().setFromObject(src), H = (typeof window.__flushManH === 'number' ? window.__flushManH : 2.6), k = H / Math.max(0.01, bx.max.y - bx.min.y);
        jets.forEach((m) => { const man = new THREE.Group(), body = src.clone(); body.position.y = -bx.min.y; man.add(body); man.scale.setScalar(k); g.add(man); m.man = man; m.mk = k; }); g.userData.moved = true; });
      // คนที่ 4 คอยลากสายยางให้ (เจ้าของสั่ง 2026-12-21: สายยิ่งยาวยิ่งหนัก) — โมเดลของเจ้าของ 2 ท่า: ลากสาย / ก้มยกสาย
      const helper = fx.helper = { man: new THREE.Group(), pose: {}, x: null, z: 0, st: 'rest', job: null, t: 0, wait: 3, tired: [0, 0, 0], side: 1, last: 0, step: 0 }; helper.man.visible = false; g.add(helper.man);
      if (THREE.GLTFLoader) [['pull', 2.6], ['lift', 2.1], ['walk1', 2.6], ['walk2', 2.6], ['sit', 2.25]].forEach(([name, H]) => new THREE.GLTFLoader().load('/sim-assets/flush-helper-' + name + '.glb?v=2', (gl) => { if (S.flFx !== fx) return; const src = gl.scene; src.traverse((o) => { if (o.isMesh && o.material) { const map = o.material.map || null; o.material = new THREE.MeshLambertMaterial({ map, emissive: 0x333333, emissiveMap: map, side: THREE.DoubleSide }); } });
        const bx = new THREE.Box3().setFromObject(src), body = new THREE.Group(); src.position.y = -bx.min.y; body.add(src); body.scale.setScalar((typeof window.__flushManH === 'number' ? window.__flushManH : H) / Math.max(0.01, bx.max.y - bx.min.y)); body.visible = false; body.userData.k = body.scale.x; helper.man.add(body); helper.pose[name] = body; }));
      const tick = () => { if (S.flFx !== fx || !g.parent) return; requestAnimationFrame(tick); if (!g.visible) return; const u = g.userData; if (!u.v) return;
        const t = u.want.on ? (u.t = performance.now() / 1000) : (u.t || 0), tx = u.v.wx, tz = u.v.wz, d = Math.hypot(tx, tz) || 1, ix = -tx / d, iz = -tz / d, f = Math.max(0, Math.min(1, u.want.frac || 0));
        let s0 = 1e9, s1 = -1e9; [[-hx, -hz], [-hx, hz], [hx, -hz], [hx, hz]].forEach(([x, z]) => { const s = (x - tx) * ix + (z - tz) * iz; s0 = Math.min(s0, s); s1 = Math.max(s1, s); });
        const front = s0 + (s1 - s0) * f;
        // คนฉีดเดินเร็วช้าไม่เท่ากัน ไม่เรียงหน้ากระดาน (เจ้าของสั่ง 2026-12-21) ; heavy = คนฝั่งล่าง (พื้นที่เยอะ) ที่คนกลางมาช่วย
        const heavy = ix >= 0 ? 2 : 0, hd = heavy - 1, env = Math.max(0, Math.min(1, f / 0.08, (0.95 - f) / 0.2));
        const leadL = (3.5 * Math.sin(f * 9 + 0.6) + 1.5) * env, leadM = (3 * Math.sin(f * 13 + 2.4) + 0.5) * env, leadH = (2.5 * Math.sin(f * 11 + 4.2) - 2) * env;
        const sm = (a) => { const u = Math.max(0, Math.min(1, a)); return u * u * (3 - 2 * u); };
        const leadAt = (w) => { const n = w * hd / hz; return n < 0.2 ? leadL + (leadM - leadL) * sm((n + 0.4) / 0.6) : leadM + (leadH - leadM) * sm((n - 0.2) / 0.5); };
        fx.ctr.visible = (u.want.water || 0) <= 0.12; fx.ctr.material.color.setHex(f < 0.66 ? 0x6b5a3c : 0x2f8f86);
        gear.visible = !!u.want.on; if (u.want.on) { gear.position.set(tx, u.v.hold.position.y + 3.6, tz); gear.material.rotation = -performance.now() / 500; }
        if (Math.abs(f - fx.frac) > 0.004 || u.moved) { fx.frac = f; const C = pg.attributes.color;
          for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), s = (x - tx) * ix + (z - tz) * iz, wob = Math.sin((x * iz - z * ix) * 0.55) * 1.4 + Math.sin((x * iz - z * ix) * 1.7) * 0.6, k = front + wob + leadAt((z - tz) * ix - (x - tx) * iz) - s, edge = Math.max(0, Math.min(1, (0.97 - nrm(x, z)) / 0.08));
            if (!(k > 0) || f <= 0.002) C.setXYZW(i, 0, 0, 0, 0); else if (k < 1.6) C.setXYZW(i, 0.93, 0.97, 1, 0.48 * edge); else { const n = Math.sin(x * 0.9) * Math.sin(z * 1.1); C.setXYZW(i, 0.42 + n * 0.05, 0.66 + n * 0.05, 0.74 + n * 0.05, 0.25 * edge); } }
          C.needsUpdate = true; }
        jets.forEach((m) => {
          const tm = t * 0.4;   // เดิน/กวาดหัวฉีดช้าลง 60% (ต้องลากสายน้ำ) ; สายน้ำยังพุ่งความเร็วเดิม (เจ้าของสั่ง 2026-12-21)
          const role = m.i === 1 ? 'mid' : m.i === heavy ? 'heavy' : 'light', lead = role === 'mid' ? leadM : role === 'heavy' ? leadH : leadL, dr = role === 'light' ? -hd : hd;
          const lane = dr * hz * (role === 'mid' ? 0.25 : 0.55), fwd = Math.max(s0 + 2, Math.min(s1 - 3, front - 1 + lead)) + Math.sin(tm * (0.17 + m.i * 0.05) + m.i * 2) * 1.2;
          let x = tx + ix * fwd - iz * lane, z = tz + iz * fwd + ix * lane;
          const inside = (px, pz) => nrm(px, pz) <= 0.9;
          { const px = tx + ix * fwd, pz = tz + iz * fwd;   // กวาดตามแถบของตัวเอง: เบา = ฝั่งบนทั้งแถบ ; กลาง = ครึ่งในของฝั่งล่าง ; หนัก = ครึ่งติดคันฝั่งล่าง
            if (inside(px, pz)) { let lo = 0, hi = 80; for (let k = 0; k < 10; k++) { const md = (lo + hi) / 2; if (inside(px - iz * md * dr, pz + ix * md * dr)) lo = md; else hi = md; }
              const sw = 0.5 + 0.5 * Math.sin(tm * (role === 'mid' ? 0.33 : role === 'heavy' ? 0.24 : 0.35) + m.i * 2), q = lo * (role === 'light' ? -0.1 + 1.1 * sw : role === 'mid' ? 0.05 + 0.45 * sw : 0.55 + 0.45 * sw); x = px - iz * q * dr; z = pz + ix * q * dr; } }
          const nr = nrm(x, z); if (nr > 0.9) { x *= 0.9 / nr; z *= 0.9 / nr; }
          // คนกลางถึงหลุมกลางแล้วยืนฉีดล้างสักพัก จากนั้นกลับไปช่วยฝั่งล่างต่อ
          const reach = front - 1 + leadM - d, ck0 = m.i === 1 ? Math.max(0, Math.min(1, (reach + 3) / 2, (8 - reach) / 2)) : 0, ck = ck0 * ck0 * (3 - 2 * ck0), ca = Math.atan2(-iz, -ix) + Math.sin(tm * 0.25) * 1.3;
          if (ck > 0) { x += (4.2 * Math.cos(ca) - x) * ck; z += (4.2 * Math.sin(ca) - z) * ck; }
          // ช่วงท้าย (เกิน 75%): ทุกคนมารวมกันรอบหลุมจับ ฉีดไล่ตะกอนลงก้นหลุม (เจ้าของสั่ง 2026-12-21 ตามวิธีล้างเลนจริง)
          const gk = Math.max(0, Math.min(1, (f - 0.75) / 0.07)), gat = gk * gk * (3 - 2 * gk), pit = window.__p3Floor ? window.__p3Floor(0, 0).pit : [hx, -hz], pl = Math.hypot(pit[0], pit[1]) || 1, ang = (m.i - 1) * 0.7 + Math.sin(tm * 0.17 + m.i * 2) * 0.12, R = 7 - 2.5 * Math.max(0, f - 0.82) / 0.18, cx = -pit[0] / pl, cz = -pit[1] / pl;
          // 2 คนล้างที่ตูดท่อ ; อีกคน (ฝั่งล่าง) ไปเริ่มมุมขวาล่าง ค่อยๆ ฉีดไล่เลนลงหลุม (เจ้าของสั่ง 2026-12-21)
          let gx = pit[0] + R * (cx * Math.cos(ang) - cz * Math.sin(ang)), gz = pit[1] + R * (cz * Math.cos(ang) + cx * Math.sin(ang));
          const chaser = m.i === (ix * -pit[1] >= 0 ? 2 : 0);
          if (chaser) { const go = Math.max(0, Math.min(1, (f - 0.82) / 0.18)), sx = Math.sign(pit[0]) * A() * 0.86, sz = -Math.sign(pit[1]) * B() * 0.86, ex = pit[0] + cx * 9, ez = pit[1] + cz * 9, weave = Math.sign(pit[0]) * A() * 0.16 * (0.5 - 0.5 * Math.cos(tm * 0.4)) * (1 - go); gx = sx + (ex - sx) * go - weave; gz = sz + (ez - sz) * go; }   // ส่ายจากชิดคันเข้าด้านในให้ทั่ว
          if (gat > 0) { x += (gx - x) * gat; z += (gz - z) * gat; }
          const toPit = Math.atan2(pit[1] - z, pit[0] - x), f0 = Math.atan2(iz, ix), toC = Math.atan2(-z, -x), free = f0 + Math.atan2(Math.sin(toC - f0), Math.cos(toC - f0)) * ck, turn = Math.atan2(Math.sin(toPit - free), Math.cos(toPit - free)), aim = free + turn * gat + Math.sin(tm * 0.9 + m.i * 2.1) * (0.6 - (chaser ? 0 : 0.32 * gat) - 0.3 * ck * (1 - gat));
          const y = floor(x, z), dx = Math.cos(aim), dz = Math.sin(aim);
          // แรงน้ำช่วงท้าย: ดูดก้นหลุมไม่ทัน (น้ำขังสูง) บางสายอ่อนลง
          const wl = u.want.water || 0, pw = 1 - gat * (1 - (chaser || m.i === 1 && ix * -pit[1] < 0 || m.i === 0 ? 1 : Math.max(m.i === 1 ? 0.55 : 0.35, 1 - (wl - 0.06) * (m.i === 1 ? 2.5 : 4))));
          const pow = Math.min(1, pw) * (u.want.soft ? 0.55 : 1);
          m.water.visible = !!u.want.on; const mk = m.mk || 3.1, nx = x + dx * 0.26 * mk - dz * 0.054 * mk, nz = z + dz * 0.26 * mk + dx * 0.054 * mk, ny = y + 0.4 * mk;   // ปลายหัวฉีดของโมเดล (หน้าตัว)
          if (m.man) { m.man.position.set(x, y, z); m.man.rotation.y = Math.atan2(dx, dz); }
          if (u.want.on) { const p = m.water.geometry.attributes.position; for (let k = 0; k < p.count; k++) { const a = (k / p.count + t * 3.2 + m.i * 0.3) % 1, L = 7.5 * pow * a, w = ((k % 7) - 3) * (0.008 + 0.13 * a * a * a * a); p.setXYZ(k, nx + dx * L - dz * w, ny + 0.45 * pow * a - (ny - y + 0.45 * pow - 0.05) * a * a, nz + dz * L + dx * w); } p.needsUpdate = true; }
          if (Math.hypot(x - m.hx, z - m.hz) > 0.3 || u.moved) { m.hx = x; m.hz = z; const at = (k) => { const px = tx + (x - tx) * k, pz = tz + (z - tz) * k, bow = Math.sin(k * Math.PI) * lane * 0.3; const qx = px - iz * bow, qz = pz + ix * bow; return new THREE.Vector3(qx, floor(qx, qz) + 0.2, qz); };
            const pts = []; for (let k = 1; k <= 12; k++) { const q = at(k / 15); if (Math.abs(q.x) <= hx && Math.abs(q.z) <= hz) pts.push(q); } { const tl = Math.hypot(tx - x, tz - z) || 1; let bx = (tx - x) / tl - dx, bz = (tz - z) / tl - dz; const bl = Math.hypot(bx, bz); if (bl < 0.3) { bx = -dx; bz = -dz; } else { bx /= bl; bz /= bl; } const qx = x + bx * 2.2, qz = z + bz * 2.2; pts.push(new THREE.Vector3(qx, floor(qx, qz) + 0.2, qz)); }
            pts.push(new THREE.Vector3(x + dx * 0.25, y + 0.38 * mk, z + dz * 0.25));
            m.pts = pts; m.hose.geometry.dispose(); m.hose.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, 0.055, 6, false); m.held = ''; }
          m.px = x; m.pz = z; m.lane = lane;
        });
        { // คนช่วยลากสาย (เจ้าของออกแบบ 2026-12-21): ไม่ได้ลากตลอด — ลากสายไปกองเผื่อเป็นวงกว้างหลังแนวฉีด แล้วนั่งพัก ;
          // ราวทุก 2 ชม.เกม เดินไปเปลี่ยนมือกับคนฉีดที่เหนื่อยสุด ; เปิด Auto = เดินไปดูเครื่องดูดน้ำที่หลุม
          const H = helper, now = performance.now(), dt = Math.min(0.6, (now - (H.last || now)) / 1000); H.last = now;
          const run = ((window.__pond3dCfg || {}).speed || 0) > 0, gh = u.want.h || 0;
          if (H.gh == null || gh < H.gh - 0.1 || u.moved) { H.gh = gh; H.swapH = gh; H.pumpH = gh; H.x = null; H.wasOn = !!u.want.on; H.st = 'rest'; H.job = null; H.t = 0; H.wait = 3; jets.forEach((o) => { o.slack = null; }); }
          const dh = Math.max(0, gh - H.gh); H.gh = gh; if (u.want.on) jets.forEach((o) => { H.tired[o.i] += dh * (o.i === heavy ? 1.25 : o.i === 1 ? 1 : 0.8); });
          const tube = (o, path, seg) => { o.hose.geometry.dispose(); o.hose.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path, false, 'centripetal'), seg, 0.055, 6, false); };
          const G = (x, z) => new THREE.Vector3(x, floor(x, z) + 0.2, z);
          const anchor = (o) => {   // จุดบนสายถอยจากคนฉีดไป 5 หน่วย + ทิศของสายตรงนั้น (ชี้ไปหาหัวฉีด)
            const ln = o.pts.slice(0, Math.max(2, o.pts.length - 2)), acc = [0]; for (let i = 1; i < ln.length; i++) acc.push(acc[i - 1] + Math.hypot(ln[i].x - ln[i - 1].x, ln[i].z - ln[i - 1].z));
            const tot = acc[acc.length - 1], want = tot > 8 ? tot - 5 : tot * 0.6; let i = 1; while (i < ln.length - 1 && acc[i] < want) i++;
            const a = ln[i - 1], b = ln[i], L = acc[i] - acc[i - 1] || 1, w = Math.max(0, Math.min(1, (want - acc[i - 1]) / L));
            return { x: a.x + (b.x - a.x) * w, z: a.z + (b.z - a.z) * w, ux: (b.x - a.x) / L, uz: (b.z - a.z) / L, ln };
          };
          const shape = (o, A0, cx, cz, via) => {   // ดัดสายให้โค้งกว้างผ่านจุด via รอบตำแหน่ง (cx,cz) ; ไม่หักมุม
            const along = (p) => (p.x - cx) * A0.ux + (p.z - cz) * A0.uz;
            tube(o, A0.ln.filter((p) => along(p) < -3.6).concat(via, A0.ln.filter((p) => along(p) > 3.6), o.pts.slice(-2)), 90);
          };
          const ready = jets.every((o) => o.pts && o.pts.length >= 2);   // ช่วงต้นสายยังสั้นก็ต้องเห็นคน
          if (ready) {
            const m1 = jets[1], seatBack = () => {   /* นั่งพักนอกแนวงานทั้งหมด: อยู่ด้านข้างสุดของแถวคนฉีด เลยแนวสายยางทุกเส้นออกไป (เจ้าของแจ้ง 2026-12-22 นั่งขวางงาน) */
              const lat = (o) => -o.px * iz + o.pz * ix, ls = jets.map(lat), lo = Math.min.apply(null, ls) - 5, hi = Math.max.apply(null, ls) + 5, a0 = m1.px * ix + m1.pz * iz - 7;
              const at = (l) => ({ x: a0 * ix - l * iz, z: a0 * iz + l * ix }), c1 = at(H.side > 0 ? hi : lo), c2 = at(H.side > 0 ? lo : hi); let q = nrm(c1.x, c1.z) <= 0.85 ? c1 : nrm(c2.x, c2.z) <= 0.85 ? c2 : (nrm(c1.x, c1.z) <= nrm(c2.x, c2.z) ? c1 : c2);
              const n = nrm(q.x, q.z); if (n > 0.85) q = { x: q.x * 0.85 / n, z: q.z * 0.85 / n }; return q; };
            if (H.x == null) { const q = seatBack(); H.x = q.x; H.z = q.z; }
            const walk = (gx, gz) => { const ex = gx - H.x, ez = gz - H.z, d0 = Math.hypot(ex, ez); if (d0 < 0.25) return true; if (run) { const k = Math.min(1, 1.8 * dt / d0); H.x += ex * k; H.z += ez * k; H.step += dt; H.dir = Math.atan2(ex, ez); } return false; };
            const next = (st) => { H.st = st; H.t = 0; };
            if (run) H.t += dt;
            const amp = (o) => (o.slack ? Math.max(0, Math.min(1, 1 - (Math.hypot(o.px - o.slack.sx, o.pz - o.slack.sz) - 2) / 7)) : 0);
            jets.forEach((o) => { if (o.slack && (amp(o) <= 0.05 || f > 0.75)) o.slack = null; });
            if (H.st === 'rest' && H.t > H.wait && run) {
              const pit = window.__p3Floor ? window.__p3Floor(0, 0).pit : [hx, -hz];
              if (u.want.auto && (gh - H.pumpH >= 1.5 || H.wasOn !== !!u.want.on)) { H.job = { type: 'pump', x: pit[0] * 0.86, z: pit[1] * 0.86 }; next('go'); }
              else if (u.want.on && f < 0.75 && gh - H.swapH >= 2) { const o = jets.slice().sort((p, q) => H.tired[q.i] - H.tired[p.i])[0]; H.job = { type: 'swap', m: o }; next('go'); }
              else if (f < 0.75) { const long = (p) => { let L = 0; for (let i = 1; i < p.pts.length; i++) L += Math.hypot(p.pts[i].x - p.pts[i - 1].x, p.pts[i].z - p.pts[i - 1].z); return L >= 12; }; const o = jets.slice().sort((p, q) => amp(p) - amp(q) || (p.i === heavy ? -1 : q.i === heavy ? 1 : 0)).sort((p, q) => long(q) - long(p) || amp(p) - amp(q))[0]; if (amp(o) < 0.35 && long(o)) { H.job = { type: 'haul', m: o }; o.slack = null; next('go'); } }
              H.wasOn = !!u.want.on;
            }
            const J = H.job, o = J && J.m;
            if (H.st === 'go') {
              if (J.type === 'pump') { if (walk(J.x, J.z)) next('check'); }
              else if (J.type === 'swap') { if (walk(o.px - ix * 1.3, o.pz - iz * 1.3)) { H.tired[o.i] = 0; H.swapH = gh; H.wait = 12; const q = seatBack(); H.seat = q; next('leave'); } }   // เปลี่ยนมือ: คนฉีดเดิมเดินออกมาพัก
              else { const A0 = anchor(o); if (walk(A0.x, A0.z)) {
                const ok = (sd) => ({ x: A0.x - A0.uz * 4.5 * sd, z: A0.z + A0.ux * 4.5 * sd }); H.side = -H.side; let q = ok(H.side); if (nrm(q.x, q.z) > 0.85) { H.side = -H.side; q = ok(H.side); }
                J.x = q.x; J.z = q.z; next('drag'); } }
            }
            else if (H.st === 'drag') { if (walk(J.x, J.z) || H.t > 20) next('place'); }
            else if (H.st === 'place') { if (H.t > 2.5) { o.slack = { x: H.x, z: H.z, sx: o.px, sz: o.pz }; o.held = ''; H.wait = 6; H.seat = seatBack(); next('leave'); } }
            else if (H.st === 'check') { if (H.t > 4) { H.pumpH = gh; H.wait = 6; H.seat = seatBack(); next('leave'); } }
            else if (H.st === 'leave') { const q = H.seat, n = nrm(q.x, q.z), k = n > 0.85 ? 0.85 / n : 1; if (walk(q.x * k, q.z * k)) { H.job = null; next('rest'); } }
            const hauling = H.st === 'drag' || H.st === 'place';
            jets.forEach((p) => {
              if (hauling && p === H.job.m) return;
              const k = amp(p);
              if (k > 0.05) { const key = 's ' + k.toFixed(2); if (p.held !== key) { const A0 = anchor(p), x = A0.x + (p.slack.x - A0.x) * k, z = A0.z + (p.slack.z - A0.z) * k; shape(p, A0, A0.x, A0.z, [G(x, z)]); p.held = key; } }
              else if (p.held) { p.held = ''; tube(p, p.pts, 36); }
            });
            const moving = run && (H.st === 'go' || H.st === 'leave' || H.st === 'drag');
            const name = H.st === 'rest' ? 'sit' : H.st === 'drag' ? 'pull' : H.st === 'place' || H.st === 'check' ? 'lift' : (Math.floor(H.step / 0.45) % 2 ? 'walk2' : 'walk1'), body = H.pose[name];
            if (body) { for (const n in H.pose) H.pose[n].visible = n === name;
              const K = body.userData.k; let px = H.x, pz = H.z, ry = H.st === 'rest' ? Math.atan2(ix, iz) : H.st === 'check' ? Math.atan2(H.x, H.z) : H.dir || 0; const py = floor(H.x, H.z) + (moving ? Math.abs(Math.sin(now / 260)) * 0.06 : 0);
              if (hauling) { const p = H.job.m, A0 = anchor(p);
                // มือในโมเดล (หน่วยโมเดล x, สูง, หน้า) : ท่าลาก = มือหลัง,มือหน้า ; ท่ายก = มือซ้าย,ขวา
                const hands = name === 'pull' ? [[-0.075, 0.43, 0.05], [-0.015, 0.355, 0.115]] : [[-0.11, 0.215, 0.135], [0.11, 0.215, 0.135]];
                ry = name === 'pull' ? Math.atan2(A0.ux, A0.uz) : Math.atan2(-A0.uz, A0.ux); const cs = Math.cos(ry), sn = Math.sin(ry), mx = (hands[0][0] + hands[1][0]) / 2 * K, mz = (hands[0][2] + hands[1][2]) / 2 * K;
                px = H.x - (mx * cs + mz * sn); pz = H.z - (-mx * sn + mz * cs);
                const key = 'h ' + name + px.toFixed(2) + ' ' + pz.toFixed(2);
                if (key !== p.held) { p.held = key; const hp = hands.map((h) => new THREE.Vector3(px + h[0] * K * cs + h[2] * K * sn, py + h[1] * K, pz - h[0] * K * sn + h[2] * K * cs)).sort((a, b) => (a.x - b.x) * A0.ux + (a.z - b.z) * A0.uz);
                  shape(p, A0, H.x, H.z, [G(H.x - A0.ux * 2.4, H.z - A0.uz * 2.4)].concat(hp, [G(H.x + A0.ux * 2.4, H.z + A0.uz * 2.4)])); }
              }
              H.man.visible = true; H.man.position.set(px, py, pz); H.man.rotation.y = ry;
            }
          }
        }
        u.moved = false; };
      requestAnimationFrame(tick); }
    const g = S.flFx.g, u = g.userData; if (u.v !== v || !g.visible) u.moved = true; u.v = v; u.want = want; g.visible = true;
  }
  function hvRemoveVeh(v, k) { if (v.hold.parent) v.hold.parent.remove(v.hold); if (v.label && v.label.parent) v.label.parent.remove(v.label); const i = S.vehicles.indexOf(v); if (i >= 0) S.vehicles.splice(i, 1); if (S.parkTruck === v) S.parkTruck = S.vehicles[0]; if (S.hvHave) S.hvHave[k] = 0; }
  function hvRoute(key, end) {   // เส้นทางจากปากทางฟาร์มถึงจุดจอด
    let pts;
    if (key === 'dragCrew' || key === 'flushCrew') { const th = Math.atan2(end.z, end.x), road = trRoadIn(); pts = road.concat(trArc(TR.TH0, th).slice(1), [end]); }
    else { let j = 0, bd = 1e9; F.roadPts.forEach((p, i) => { const d = Math.hypot(p.x - end.x, p.z - end.z); if (d < bd) { bd = d; j = i; } }); pts = []; for (let i = F.roadPts.length - 1; i >= j; i--) pts.push({ x: F.roadPts[i].x, z: F.roadPts[i].z }); pts.push(end); }
    return pts;
  }
  function hvLeave(v, k) {   // ขับกลับออกจากฟาร์มตามทางเดิม แล้วเอาออกจากฉาก
    const pts = hvRoute(k, { x: v.wx, z: v.wz }).reverse(), acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    v.path = { pts, acc, s: 0, off: 0, endRot: v.rot, wait: k === 'sortCrew' ? 4 : 0, len: acc[acc.length - 1], leaving: k };   // รถทีมคัดจอดรอให้เห็นของขึ้นรถก่อนออก
  }
  function hvPath(nv, key) {
    const end = { x: nv.wx, z: nv.wz }, pts = hvRoute(key, end);
    const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    nv.path = { pts, acc, s: 0, off: 0, endRot: nv.rot, wait: ({ dragCrew: 0, sortCrew: 0, cold6: 2.5, cold10: 2.5 })[key] || 0, len: acc[acc.length - 1] }; nv.wx = pts[0].x; nv.wz = pts[0].z; hvPlace(nv, nv.wx, nv.wz, nv.rot);
  }
  function hvPlace(v, x, z, r) { v.wx = x; v.wz = z; v.rot = r; v.hold.position.set(x, groundY(x, z) - 0.03, z); v.hold.rotation.set(0, r + (v.flip || 0), 0); if (v.label) v.label.position.set(x, groundY(x, z) + (v.lh || 5.6), z); }
  let hvDrvT = 0;
  function hvDriveTick() {
    const now = performance.now(), dt = Math.min(0.35, Math.max(0, (now - (hvDrvT || now)) / 1000)); hvDrvT = now; if (!S || !S.vehicles) return; hvCargoTick(); if (!(((window.__pond3dCfg || {}).speed || 0) > 0)) return;
    S.vehicles.forEach((v) => {
      const P = v.path; if (!P) return; if (P.wait > 0) { P.wait -= dt; return; }
      const left = P.len - P.s; P.s = Math.min(P.len, P.s + dt * (v.key === 'flushCrew' && !P.leaving ? 3.5 : 1) * Math.max(3, Math.min(11, left * 0.5)));
      let i = 1; while (i < P.acc.length - 1 && P.acc[i] < P.s) i++; const a = P.pts[i - 1], b = P.pts[i], L = P.acc[i] - P.acc[i - 1] || 1, u = Math.max(0, Math.min(1, (P.s - P.acc[i - 1]) / L)), dx = (b.x - a.x) / L, dz = (b.z - a.z) / L, bx = a.x + (b.x - a.x) * u, bz = a.z + (b.z - a.z) * u;
      let want = 0; if (left > 9) for (const o of S.vehicles) { if (o === v || (o.path && o.path.wait > 0)) continue; const ox = o.wx - bx, oz = o.wz - bz, ahead = ox * dx + oz * dz, side = -ox * dz + oz * dx; if (ahead > -3 && ahead < 14 && Math.abs(side) < 3.4) want = side > 0 ? -3.6 : 3.6; }   // เบี่ยงไปฝั่งตรงข้ามกับรถที่ขวาง
      P.off += (want - P.off) * Math.min(1, dt * 2.5); const x = bx - dz * P.off, z = bz + dx * P.off, ex = x - v.wx, ez = z - v.wz;
      hvPlace(v, x, z, Math.hypot(ex, ez) > 0.02 ? Math.atan2(ez, -ex) : v.rot);
      if (P.s >= P.len - 0.01) { hvPlace(v, P.pts[P.pts.length - 1].x, P.pts[P.pts.length - 1].z, P.endRot); delete v.path; if (P.leaving) hvRemoveVeh(v, P.leaving); else vehSeparate(); }
    });
  }
  // ===== รถฟาร์มขนกุ้ง (เจ้าของสั่ง 2026-12-20): ไปรอที่ช่องจอดหน้าโรงคัดพร้อมถัง 200 ล. → จุดรับกุ้งริมบ่อ → กลับโรงคัด ; วิ่งเอง (Auto) หรือผู้เล่นขับเอง =====
  const FT = { barrels: null, n: 0, base: null, mark: null, loading: false };
  const ftVeh = () => S && S.vehicles && S.vehicles.find((v) => v.key === 'farm-truck');
  function ftSpot(dest) {
    if (dest === 'bay') { const sh = S.bldObj && S.bldObj.shed; if (!sh) return null; const h = sh.holder, th = h.rotation.y, lx = 3, lz = sh.size[2] / 2 + 6.5; return { x: h.position.x + lx * Math.cos(th) + lz * Math.sin(th), z: h.position.z - lx * Math.sin(th) + lz * Math.cos(th), r: th + Math.PI / 2 }; }
    const th = Math.atan2(PIT.sz * B() * 0.45, PIT.sx * dxAt(RAMP + TOP * 0.6)), q = trRingPt(th, 0), q2 = trRingPt(th + 0.05, 0); return { x: q.x, z: q.z, th, r: Math.atan2(q2.z - q.z, -(q2.x - q.x)) };
  }
  function ftGo(dest) {
    const v = ftVeh(), to = v && ftSpot(dest); if (!to || DR.on) return false; const cur = { x: v.wx, z: v.wz }, er = S.entryRoad, proj = (p) => { if (!er) return p; const dx = er.b.x - er.a.x, dz = er.b.z - er.a.z, u = Math.max(0, Math.min(1, ((p.x - er.a.x) * dx + (p.z - er.a.z) * dz) / (dx * dx + dz * dz || 1))); return { x: er.a.x + dx * u, z: er.a.z + dz * u }; };
    const pk = ftSpot('pickup'), bay = ftSpot('bay'), nearPk = Math.hypot(cur.x - pk.x, cur.z - pk.z) < 14; let pts = [cur];
    if (dest === 'pickup' && !nearPk) pts = pts.concat([proj(cur), er ? er.a : cur], trArc(TR.TH0, pk.th), [to]);
    else if (dest === 'bay' && nearPk) pts = pts.concat(trArc(pk.th, TR.TH0), [proj(bay), to]);
    else pts.push(to);
    const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    v.path = { pts, acc, s: 0, off: 0, endRot: to.r, wait: 0, len: Math.max(0.1, acc[acc.length - 1]) }; return true;
  }
  function ftBarrels(n) {
    FT.n = n; const root = S && S.pumpG && S.pumpG.parent; if (!root) return;
    if (FT.barrels && FT.barrels.parent !== root) FT.barrels = null;
    if (!FT.barrels) { if (!n) return; FT.barrels = new THREE.Group(); FT.barrels.userData.farm = true; root.add(FT.barrels); }
    const fill = () => { if (!FT.barrels || !FT.base) return; FT.barrels.clear(); for (let i = 0; i < FT.n; i++) { const m = FT.base.clone(true); m.position.set((Math.floor(i / 2) - 1) * 0.62, 0, (i % 2 ? 1 : -1) * 0.34); FT.barrels.add(m); } };
    if (FT.base) fill(); else if (!FT.loading) { FT.loading = true; new THREE.GLTFLoader().load('/sim-assets/gear-barrel.glb', (gl) => { const m = gl.scene; m.traverse((o) => { if (o.isMesh && o.material) { const m0 = o.material; o.material = new THREE.MeshLambertMaterial({ map: m0.map || null, color: m0.color ? m0.color.clone() : 0x2255cc, emissive: 0x2a2a2a, emissiveMap: m0.map || null }); } });
      const bx = new THREE.Box3().setFromObject(m), sz = bx.getSize(new THREE.Vector3()), k = 0.9 / (sz.y || 1); m.position.set(-(bx.min.x + bx.max.x) / 2, -bx.min.y, -(bx.min.z + bx.max.z) / 2); const w = new THREE.Group(); w.add(m); w.scale.setScalar(k); const g = new THREE.Group(); g.add(w); FT.base = g; FT.loading = false; fill(); }, undefined, () => { FT.loading = false; }); }
  }
  function ftTick() {
    const v = ftVeh();
    if (FT.mark && FT.mark.visible && v && FT.dest) { const to = ftSpot(FT.dest); if (to) { const x = DR.on && S.parkTruck === v ? DR.x : v.wx, z = DR.on && S.parkTruck === v ? DR.z : v.wz, on = Math.hypot(x - to.x, z - to.z) < 3; FT.mark.material.opacity = on ? 0.9 : 0.15 + 0.85 * Math.abs(Math.sin(performance.now() / 280)); if (FT.lb) FT.lb.s.visible = !on && !DR.on; } }
    if (v && v.label && ((FT.mark && FT.mark.visible) || (FT.tag && FT.tag.visible))) v.label.visible = false; if (FT.barrels && v) { const fx = -Math.cos(v.rot), fz = Math.sin(v.rot), x = v.wx - fx * 1.35, z = v.wz - fz * 1.35; FT.barrels.position.set(x, groundY(v.wx, v.wz) + 0.9, z); FT.barrels.rotation.y = v.rot; FT.barrels.visible = FT.n > 0; }
  }
  window.__p3Farm = {
    ready: () => !!(ftVeh() && S.bldObj && S.bldObj.shed && S.bldObj.shed.done),
    go: ftGo,
    barrels: (n) => { if (n !== FT.n || (n && (!FT.barrels || FT.barrels.parent !== (S.pumpG && S.pumpG.parent)))) ftBarrels(n); },
    at: (dest) => { const v = ftVeh(), to = v && ftSpot(dest); if (!to) return false; const x = DR.on && S.parkTruck === v ? DR.x : v.wx, z = DR.on && S.parkTruck === v ? DR.z : v.wz; return !v.path && Math.hypot(x - to.x, z - to.z) < 6; },
    moving: () => { const v = ftVeh(); return !!(v && v.path); },
    drive: () => { const v = ftVeh(); if (!v) return; delete v.path; driveEnter(v); },
    stopDrive: () => { if (DR.on) driveExit(); },
    shift: (idx) => { const v = ftVeh(), to = v && ftSpot('bay'), sh = S.bldObj && S.bldObj.shed; if (!to || !sh) return; const th = sh.holder.rotation.y, d = idx * 1.6 - 2.2; delete v.path; hvPlace(v, to.x + d * Math.cos(th), to.z - d * Math.sin(th), to.r); },   // ถอยไปถังถัดไป
    label: (text, frac) => { const v = ftVeh(), root = S && S.pumpG && S.pumpG.parent; if (!text || !v || !root) { if (FT.tag) FT.tag.visible = false; return; } const p = Math.round(frac * 20) * 5, key = text + p; if (!FT.tag || FT.tag.parent !== root) { FT.tagCv = document.createElement('canvas'); FT.tagCv.width = 640; FT.tagCv.height = 160; FT.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(FT.tagCv), transparent: true, depthTest: false })); FT.tag.scale.set(4, 1, 1); FT.tag.renderOrder = 49; FT.tag.userData.farm = true; root.add(FT.tag); FT.tagKey = ''; }
      if (FT.tagKey !== key) { FT.tagKey = key; const g = FT.tagCv.getContext('2d'); g.clearRect(0, 0, 640, 160); g.fillStyle = 'rgba(14,26,56,.95)'; g.beginPath(); if (g.roundRect) g.roundRect(4, 4, 632, 152, 30); else g.rect(4, 4, 632, 152); g.fill(); g.fillStyle = '#fff'; g.font = '800 52px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 320, 58); g.fillStyle = '#334155'; g.fillRect(40, 108, 560, 28); g.fillStyle = '#22ee88'; g.fillRect(40, 108, 5.6 * p, 28); FT.tag.material.map.needsUpdate = true; }
      FT.tag.visible = true; FT.tag.position.set(v.wx, groundY(v.wx, v.wz) + 5.4, v.wz); },
    park: (dest) => { const v = ftVeh(), to = v && ftSpot(dest); if (!to) return; delete v.path; hvPlace(v, to.x, to.z, to.r); vehPersist(true); },   // ถึงเป้าหมายแล้วจอดให้ตรงช่องเอง (ผู้เล่นไม่ต้องถอย หลังคาบัง)
    mark: (dest) => { const to = dest && ftSpot(dest); if (!to) { if (FT.mark) FT.mark.visible = false; if (FT.lb) FT.lb.s.visible = false; return; } if (!S || !S.pumpG) return; const root = S.pumpG.parent; if (!FT.mark || FT.mark.parent !== root) { const mc = document.createElement('canvas'); mc.width = 256; mc.height = 512; { const g = mc.getContext('2d'); g.strokeStyle = '#22ee88'; g.lineWidth = 6; g.setLineDash([26, 20]); g.strokeRect(6, 6, 244, 500); } FT.mark = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 6.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(mc), depthTest: false, depthWrite: false, transparent: true, opacity: 0.9 })); FT.mark.renderOrder = 47; FT.mark.userData.farm = true; root.add(FT.mark); } FT.mark.visible = true; FT.mark.position.set(to.x, groundY(to.x, to.z) + 0.18, to.z); FT.mark.rotation.y = to.r - Math.PI / 2; FT.dest = dest;
      if (!FT.lb || FT.lb.dest !== dest || FT.lb.s.parent !== root) { if (FT.lb && FT.lb.s.parent) FT.lb.s.parent.remove(FT.lb.s); const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d'); g.fillStyle = 'rgba(6,40,24,.92)'; g.beginPath(); if (g.roundRect) g.roundRect(4, 4, 504, 120, 30); else g.rect(4, 4, 504, 120); g.fill(); g.lineWidth = 6; g.strokeStyle = '#22ee88'; g.stroke(); g.fillStyle = '#d7ffe8'; g.font = '800 58px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(dest === 'pickup' ? '📍 จุดขึ้นกุ้ง' : '📍 จอดเทกุ้ง', 256, 68); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthTest: false })); sp.scale.set(3.4, 0.85, 1); sp.renderOrder = 48; sp.userData.farm = true; root.add(sp); FT.lb = { s: sp, dest }; }
      FT.lb.s.position.set(to.x, groundY(to.x, to.z) + 2.8, to.z); },
  };
  // ===== ไฟหน้ารถ: เปิดเองตอนกลางคืนทุกคัน (เจ้าของสั่ง 2026-12-20) — แสงหลอก (วงแสงบนพื้น + หลอดเรืองแสง) ไม่ใช้ไฟจริง ไม่หน่วงมือถือ =====
  let HL = [];
  function headTick() {
    if (!S || !S.vehicles) return; const root = S.pumpG && S.pumpG.parent; if (!root) return; const night = !!window.__isNight;
    HL = HL.filter((h) => { if (S.vehicles.indexOf(h.v) >= 0 && h.g.parent === root) return true; if (h.g.parent) h.g.parent.remove(h.g); if (h.v.hlg === h) h.v.hlg = null; return false; });
    S.vehicles.forEach((v) => {
      if (!v.hlg) { if (!night || !(DR.on && S.parkTruck === v)) return; const G = lampGlow(), g = new THREE.Group(); g.userData.farm = true; const pool = new THREE.Mesh(new THREE.PlaneGeometry(14, 7.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: G.pool, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); pool.renderOrder = 5; g.add(pool);
        const heads = [-1, 1].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.head, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.set(1.5, 1.5, 1); s.renderOrder = 44; g.add(s); return s; }); root.add(g); v.hlg = { v, g, pool, heads }; HL.push(v.hlg); }
      const h = v.hlg, drv = DR.on && S.parkTruck === v; h.g.visible = night && drv; if (!h.g.visible) return;
      const x = drv ? DR.x : v.wx, z = drv ? DR.z : v.wz, r = drv ? DR.psi : v.rot, fx = -Math.cos(r), fz = Math.sin(r), half = (v.len || 5.4) / 2, gy = groundY(x, z);
      const px = x + fx * (half + 6.2), pz = z + fz * (half + 6.2); h.pool.position.set(px, groundY(px, pz) + 0.14, pz); h.pool.rotation.y = r;
      h.heads.forEach((s, i) => { const side = i ? 0.75 : -0.75; s.position.set(x + fx * (half - 0.1) - fz * side, gy + 0.95, z + fz * (half - 0.1) + fx * side); });
    });
  }
  function pumpFxTick() {
    if (!S || !S.phFx || !S.phFx.length) return; const now = performance.now(), dt = Math.min(0.08, Math.max(0.001, (now - (_fxT || now)) / 1000)); _fxT = now;
    S.phFx.forEach((f) => { const g = f.gearOf && f.gearOf(), on = !!(g && g.visible); f.pts.visible = on; if (!on) return; const pa = f.pts.geometry.attributes.position, gyF = groundY(f.ox + f.out[0] * 1.2, f.oz + f.out[1] * 1.2);
      for (let i = 0; i < f.N; i++) { f.age[i] += dt; const j = i * 3; if (f.age[i] > f.life[i] || f.pos[j + 1] < gyF - 0.05) { f.age[i] = 0; f.pos[j] = f.ox; f.pos[j + 1] = f.oy; f.pos[j + 2] = f.oz; const sp = 1.6 + Math.random() * 1.2; f.vel[j] = f.out[0] * sp + (Math.random() - 0.5) * 0.5; f.vel[j + 1] = 0.5 + Math.random() * 0.8; f.vel[j + 2] = f.out[1] * sp + (Math.random() - 0.5) * 0.5; }
        f.vel[j + 1] -= 9.8 * dt; f.pos[j] += f.vel[j] * dt; f.pos[j + 1] += f.vel[j + 1] * dt; f.pos[j + 2] += f.vel[j + 2] * dt; }
      pa.needsUpdate = true; });
  }
  // โหมดจับกุ้ง (เปิด/ปิดจากหลังบ้าน ; แอดมิน/ผู้เล่นทดสอบเปิดเสมอ — ดู sim.js): ปิด = ซ่อนเครื่องสูบ โชว์ป้ายหลุมจับแทน ; เปิด = โชว์เครื่องสูบ
  function harvestVis() {
    if (!S) return; const on = window.__harvestModeOn === true;
    if (S.pitSprite) S.pitSprite.visible = !on;
    if (S.pumpMain) S.pumpMain.visible = on;
    if (!S.glbLoaded) { if (S.pumpImgs) S.pumpImgs.forEach((o) => { o.visible = on; }); if (S.pumpTopFlat) S.pumpTopFlat.visible = on; }
  }
  function placeOrbit() {
    const c = R.camera, sp = Math.sin(orb.pol), ty = -1.2; c.up.set(0, 1, 0);
    c.position.set(orb.tx + orb.dist * sp * Math.sin(orb.az), ty + orb.dist * Math.cos(orb.pol), orb.tz + orb.dist * sp * Math.cos(orb.az)); c.lookAt(orb.tx, ty, orb.tz);
  }
  function setMode(m) {
    btnKey = m; mode = m === 'explore' ? 'explore' : 'top'; { const pb = $('p3Pan'); if (pb) pb.style.display = mode === 'top' ? '' : 'none'; }
    Array.from(document.querySelectorAll('[data-p3]')).forEach((b) => b.classList.toggle('on', b.dataset.p3 === m));
    $('p3Note').textContent = NOTES[m] + (S.hasWater || m === 'farm' ? '' : ' • (บ่อเลี้ยงยังไม่มีน้ำ — ต้องสูบน้ำเข้าก่อน)');
    applyVisuals();
    const c = R.camera;
    if (mode === 'top') {
      orb.d0 = fitDist();
      if (!orb.set) { orb.dist = orb.d0; orb.pol = Math.PI / 4; orb.az = 0; orb.tx = 0; orb.tz = 0; orb.preset = 'top'; orb.set = true; }
      if (m === 'farm' && orb.preset !== 'farm') { orb.tx = F.cx; orb.tz = F.cz; orb.dist = 520; orb.pol = 1.0; orb.az = 0.15; orb.preset = 'farm'; }
      else if (m === 'top' && orb.preset !== 'top') { orb.tx = 0; orb.tz = 0; orb.dist = orb.d0; orb.pol = Math.PI / 4; orb.az = 0; orb.preset = 'top'; }
      placeOrbit(); applyVisuals();
    } else { c.up.set(0, 1, 0); c.rotation.order = 'YXZ'; }
  }

  const P3T = window.__p3Prof = {}, p3t = (k, ms) => { const o = P3T[k] || (P3T[k] = { n: 0, sum: 0, max: 0, over30: 0 }); o.n++; o.sum += ms; if (ms > o.max) o.max = ms; if (ms > 30) o.over30++; }; let _pf0 = 0;   // วัดเวลา CPU ต่อเฟรม: ก่อนส่งภาพ (pre) / ส่งคำสั่งวาด (render) — ดูด้วย __perfTop() ในคอนโซล
  /* ฝนตกลงพื้น (2026-12-22): (ก) น้ำขังเป็นแอ่งที่พื้น โตตามน้ำฝนสะสม (เริ่มขังที่ ~3 มม. เต็มที่ ~60 มม.) พร้อมวงน้ำกระเซ็นในแอ่ง (ข) น้ำหยดจากชายคาโรงคัด/โกดัง ถี่และเป็นสายขึ้นตามมม./ชม. */
  /* ทุ่นอวน (เจ้าของสั่ง 2026-12-23): ลอยตามแนวอวน เลื่อนจากปลายบ่อด้านหนึ่งไปอีกด้านตามความคืบหน้าการลาก • ภายหลังจะเพิ่มหลายลูกตามความยาวอวน (แก้ NF_Z) */
  const NF = { grp: null, loading: false }, NF_LEN = 2.2, NF_Z = [0];   /* ใหญ่กว่าทุ่นจริง (~15 ซม.) เพื่อให้มองเห็นจากมุมสูง */
  function netFloatTick(time) {
    const sc = S && S.scene, pr = window.__haulProg ? window.__haulProg() : null, cfg0 = window.__pond3dCfg || {};
    if (!sc || pr == null || !((cfg0.water || 0) >= 0.2)) { if (NF.grp) NF.grp.visible = false; return; }
    if (!NF.grp) {
      if (NF.loading || !THREE.GLTFLoader) return; NF.loading = true;
      new THREE.GLTFLoader().load('/sim-assets/net-float.glb', (g) => { const m = g.scene, b = new THREE.Box3().setFromObject(m), sz = b.getSize(new THREE.Vector3()), k = NF_LEN / (sz.x || 1), c = b.getCenter(new THREE.Vector3()); m.traverse((o) => { const t = o.material; if (o.isMesh && t) { t.metalness = 0; t.metalnessMap = null; t.roughness = 0.6; t.roughnessMap = null; if (t.map) { t.emissive = new THREE.Color(0xffffff); t.emissiveMap = t.map; t.emissiveIntensity = 0.5; } } }); m.scale.setScalar(k); m.position.copy(c).multiplyScalar(-k);
        NF.grp = new THREE.Group(); NF_Z.forEach((z) => { const one = new THREE.Group(), body = m.clone(); body.rotation.set(0, 0, 0); one.add(body); one.rotation.y = Math.PI / 2; one.position.z = z; NF.grp.add(one); }); NF.grp.visible = false; }, undefined, () => { NF.loading = false; });
      return;
    }
    if (NF.grp.parent !== sc) sc.add(NF.grp);
    const half = Math.max(8, Math.sqrt((cfg0.rai || 4) * 1600) / 2 * 0.8), yw = -MAXD + (S.cfg ? S.cfg.water : 1);
    NF.grp.visible = true; NF.grp.position.set(-half + 2 * half * pr, yw + 0.18 + Math.sin(time * 2.2) * 0.025, 0); NF.grp.children.forEach((q, i) => { q.rotation.z = Math.sin(time * 1.7 + i) * 0.08; });
  }
  function rainGround(sc, dt, yw, cfg0, mmh) {
    const acc = cfg0.rainAcc || 0, wet = Math.max(0, Math.min(1, (acc - 3) / 57));
    if (!RN.pd || RN.pd.parent !== sc) {
      if (RN.pd && RN.pd.parent) RN.pd.parent.remove(RN.pd); RN.pd = new THREE.Group(); RN.pds = []; sc.add(RN.pd);
      for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 22), new THREE.MeshBasicMaterial({ color: 0x6f93ad, transparent: true, opacity: 0.5, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.rotation.x = -Math.PI / 2; m.renderOrder = 3; m.visible = false; m.userData = { fx: Math.random(), fz: Math.random(), rx: 0.6 + Math.random() * 0.8, rz: 0.5 + Math.random() * 0.7, set: false }; RN.pd.add(m); RN.pds.push(m); }
    }
    const org = orb, spread = 90, hz = Math.max(8, Math.sqrt((cfg0.rai || 4) * 1600) / 2) * 1.95;
    RN.pds.forEach((m) => { const u = m.userData; if (!u.set) { u.set = true; u.x = org.tx + (u.fx - 0.5) * spread * 2; u.z = org.tz + (u.fz - 0.5) * spread * 2; let ok = !(Math.abs(u.x) < hz && Math.abs(u.z) < hz); try { if (!ok) throw 0; const gy = groundY(u.x, u.z); if (gy < yw + 0.35) ok = false; u.y = gy + 0.05; } catch (e) { ok = false; } u.ok = ok; }
      const r = u.ok ? wet * (1.6 + 3 * u.rx) : 0; if (r < 0.2) { m.visible = false; return; } m.visible = true; m.position.set(u.x, u.y, u.z); m.scale.set(r * u.rx, r * u.rz, 1); m.material.opacity = 0.2 + 0.35 * wet; });
    if (wet > 0.05) { RN.pa = (RN.pa || 0) + dt * Math.min(14, 1 + mmh * 0.5) * wet; while (RN.pa >= 1) { RN.pa -= 1; const pm = RN.pds.filter((q) => q.visible); if (!pm.length) break; const p = pm[Math.floor(Math.random() * pm.length)], q = RN.rings.find((z) => z.userData.age >= 1); if (!q) break; q.userData.age = 0; q.position.set(p.position.x + (Math.random() - 0.5) * p.scale.x, p.position.y + 0.04, p.position.z + (Math.random() - 0.5) * p.scale.y); q.visible = true; } }
    /* น้ำหยดจากชายคา */
    if (!RN.dm) RN.dm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uT: { value: 0 }, uK: { value: 0 }, uDen: { value: 0 }, uH: { value: 3 } },
      vertexShader: 'uniform float uT; uniform float uDen; uniform float uH; attribute float aEnd; attribute float aS; attribute float aPh; varying float vA; void main(){ float fr = fract(uT * (0.7 + aS * 0.5) + aPh); float y = uH * (1.0 - fr * fr); vA = (1.0 - aEnd * 0.8) * step(aS, uDen); gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, y + aEnd * 1.3, position.z, 1.0); }',
      fragmentShader: 'uniform float uK; varying float vA; void main(){ gl_FragColor = vec4(0.9, 0.96, 1.0, 0.95 * uK * vA); }' });
    RN.dm.uniforms.uT.value = RN.T; RN.dm.uniforms.uK.value = 1; RN.dm.uniforms.uDen.value = Math.max(0.1, Math.min(1, 0.1 + mmh / 22));
    if (S.bldObj) for (const k of Object.keys(S.bldObj)) {
      const o = S.bldObj[k]; if (!o || !o.holder || !o.size) continue;
      if (!o.drip) {
        const sx = o.size[0], sz = o.size[2], th0 = o.holder.rotation.y, ca = Math.cos(th0), sa = Math.sin(th0), hp = o.holder.position, rc = new THREE.Raycaster(), hAt = (dx, dz) => { try { o.holder.updateMatrixWorld(true); rc.set(new THREE.Vector3(hp.x + dx * ca + dz * sa, hp.y + o.size[1] + 8, hp.z - dx * sa + dz * ca), new THREE.Vector3(0, -1, 0)); const h = rc.intersectObject(o.holder, true).filter((q) => q.object.material && q.object.material.visible !== false && !q.object.isSprite)[0]; return h ? h.point.y - hp.y : null; } catch (e) { return null; } };
        /* ชายคาอยู่ฝั่งที่หลังคา "ต่ำ": ยิงรังสีลงที่ขอบ 4 ด้าน — ด้านหัวจั่วสูงเกือบเท่ายอด ส่วนด้านชายคาต่ำ/ไม่โดนหลังคา ; ชายคา = คู่ด้านที่ต่ำกว่า แล้วไล่เข้ามาหาความสูงขอบหลังคาจริง (>1.5 ม.) */
        const hh2 = (v) => (v == null ? 0 : v), gz = (hh2(hAt(0, sz * 0.46)) + hh2(hAt(0, -sz * 0.46))) / 2, gx = (hh2(hAt(sx * 0.46, 0)) + hh2(hAt(-sx * 0.46, 0))) / 2, long = gz <= gx;   /* long = ชายคาอยู่ที่ ±z (หยดเรียงตามแกน x) */
        let eH = Math.max(1.8, o.size[1] * 0.55), off = (long ? sz : sx) / 2 * 0.95; for (let tt = 0.48; tt >= 0.2; tt -= 0.04) { const q = long ? hAt(0, sz * tt) : hAt(sx * tt, 0); if (q != null && q > 1.5) { eH = Math.max(1.6, q - 0.2); off = (long ? sz : sx) * tt; break; } }
        const L = long ? sx : sz, N = 36, pos = new Float32Array(N * 2 * 3), en = new Float32Array(N * 2), sd = new Float32Array(N * 2), ph = new Float32Array(N * 2);
        for (let i = 0; i < N; i++) { const side = i % 2 ? 1 : -1, t = (Math.random() - 0.5) * L * 0.95; for (let j = 0; j < 2; j++) { pos.set(long ? [t, 0, side * off] : [side * off, 0, t], (i * 2 + j) * 3); en[i * 2 + j] = j; sd[i * 2 + j] = i / N; ph[i * 2 + j] = Math.random(); } }
        const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gm.setAttribute('aEnd', new THREE.BufferAttribute(en, 1)); gm.setAttribute('aS', new THREE.BufferAttribute(sd, 1)); gm.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
        const mat = RN.dm.clone(); mat.uniforms = { uT: RN.dm.uniforms.uT, uK: RN.dm.uniforms.uK, uDen: RN.dm.uniforms.uDen, uH: { value: eH } };
        const ls = new THREE.LineSegments(gm, mat); ls.frustumCulled = false; ls.renderOrder = 6; const g = new THREE.Group(); g.add(ls); sc.add(g); o.drip = g;
      }
      if (o.drip.parent !== sc) sc.add(o.drip); o.drip.visible = mmh > 0.5; o.drip.position.copy(o.holder.position); o.drip.rotation.y = o.holder.rotation.y;
    }
  }
  function rainTick(dt, time) {
    const cfg0 = window.__pond3dCfg || {}; RN.tgt = Math.max(0, Math.min(1, cfg0.rain || 0)); RN.T += dt;
    RN.k += (RN.tgt - RN.k) * Math.min(1, dt * 0.8); if (RN.tgt === 0 && RN.k < 0.004) RN.k = 0;
    const sc = S && S.scene; if (!sc) return; const show = RN.k > 0.01 && mode === 'top';
    if (!RN.g) {
      const N = 1100, pos = new Float32Array(N * 6), end = new Float32Array(N * 2), sd = new Float32Array(N * 2);
      for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * 100, y = Math.random() * 45, z = (Math.random() - 0.5) * 100, s = Math.random(); for (let j = 0; j < 2; j++) { pos.set([x, y, z], (i * 2 + j) * 3); end[i * 2 + j] = j; sd[i * 2 + j] = s; } }
      const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gm.setAttribute('aEnd', new THREE.BufferAttribute(end, 1)); gm.setAttribute('aS', new THREE.BufferAttribute(sd, 1));
      RN.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uT: { value: 0 }, uK: { value: 0 }, uDen: { value: 1 }, uLen: { value: 1 }, uSp: { value: 1 } },
        vertexShader: 'uniform float uT; uniform float uDen; uniform float uLen; uniform float uSp; attribute float aEnd; attribute float aS; varying float vA; void main(){ vec3 p = position; float y = mod(p.y - uT * (38.0 + aS * 14.0) * uSp, 45.0); vec3 q = vec3(p.x + y * 0.14 + aEnd * 0.9 * uLen, y + aEnd * 6.0 * uLen, p.z); vA = (1.0 - aEnd * 0.85) * step(aS, uDen); gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0); }',
        fragmentShader: 'uniform float uK; varying float vA; void main(){ gl_FragColor = vec4(0.84, 0.92, 1.0, 0.5 * uK * vA); }' });
      RN.g = new THREE.LineSegments(gm, RN.mat); RN.g.frustumCulled = false; RN.g.renderOrder = 20; RN.g.visible = false;
    }
    if (RN.g.parent !== sc) { if (RN.g.parent) RN.g.parent.remove(RN.g); sc.add(RN.g); }
    RN.g.visible = show; if (!RN.rg || RN.rg.parent !== sc) { if (RN.rg && RN.rg.parent) RN.rg.parent.remove(RN.rg); RN.rg = new THREE.Group(); RN.rings = []; sc.add(RN.rg); for (let i = 0; i < 48; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 24), new THREE.MeshBasicMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0, depthWrite: false, fog: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.visible = false; m.userData.age = 9; RN.rg.add(m); RN.rings.push(m); } }
    if (!show) { RN.rg.visible = false; if (RN.pd) RN.pd.visible = false; if (S.bldObj) for (const k of Object.keys(S.bldObj)) { const o = S.bldObj[k]; if (o && o.drip) o.drip.visible = false; } return; }
    if (RN.pd) RN.pd.visible = true;
    const mmh = Math.max(0, cfg0.rainMmh || 0); RN.m = RN.m == null ? mmh : RN.m + (mmh - RN.m) * Math.min(1, dt * 0.8);   /* ขนาด/ความหนาเม็ดฝนตามมม./ชม.: ละออง <2.5 • ปานกลาง ~5–10 • หนัก 20+ • หนักมาก 40+ */
    RN.mat.uniforms.uT.value = RN.T; RN.mat.uniforms.uK.value = Math.min(1, 0.18 + Math.min(1, RN.m / 18) * 0.82); RN.mat.uniforms.uDen.value = Math.max(0.08, Math.min(1, 0.08 + RN.m / 24)); RN.mat.uniforms.uLen.value = 0.3 + Math.min(1.9, RN.m / 13); RN.mat.uniforms.uSp.value = 0.55 + Math.min(0.45, RN.m / 40);
    const yw = -MAXD + (S.cfg ? S.cfg.water : 1), W = Math.max(60, Math.min(170, orb.dist * 1.15));
    RN.g.position.set(orb.tx, yw - 2, orb.tz); RN.g.scale.set(W / 100, 1, W / 100);
    RN.rg.visible = !!(S.cfg && S.cfg.water > 0.05); if (!RN.rg.visible) return;
    const half = Math.max(8, Math.sqrt((cfg0.rai || 4) * 1600) / 2 * 0.85); RN.acc += dt * (3 + Math.min(40, RN.m * 1.8));
    while (RN.acc >= 1) { RN.acc -= 1; const m = RN.rings.find((q) => q.userData.age >= 1); if (!m) break; m.userData.age = 0; m.position.set((Math.random() * 2 - 1) * half, yw + 0.05, (Math.random() * 2 - 1) * half); m.visible = true; }
    RN.rings.forEach((m) => { const u = m.userData; if (u.age >= 1) { m.visible = false; return; } u.age += dt / 0.9; const a = Math.min(1, u.age); m.scale.setScalar((0.3 + a * 2.0) * (0.4 + Math.min(1, RN.m / 25) * 0.9)); m.material.opacity = (1 - a) * 0.7; });
    rainGround(sc, dt, yw, cfg0, mmh);
  }
  let kbSkip = false;
  /* ===== หมาในฟาร์ม (เจ้าของสั่ง 2026-12-25) : เดิน/ยืน/นอนบนคันบ่อ แตะแล้วเปิดเมนู (sim.js) ; หมาเฝ้าฟาร์มไล่นกที่อยู่ใกล้ตัว ===== */
  const DOG = { sp: null, models: {}, yaw: 0, ang: 2.2, dir: 1, st: 'walk', left: 8, step: 0, pp: null, run: 0, off: 0, since: 0, icon: null };
  /* โมเดล 3 มิติ 3 ท่า (เจ้าของสร้างเอง) : s = ตัวคูณขนาด, off = มุมที่ต้องหมุนเพิ่มให้หัวชี้ทิศเดิน (ท่านอนหันข้าง) ; โหลดครั้งเดียว */
  const DOG_M = { walk: { s: 2.11, off: 0 }, stand: { s: 2.07, off: 0 }, lie: { s: 1.95, off: Math.PI / 2 }, sit: { s: 2.08, off: Math.PI / 2 } };   /* เจ้าของสั่ง 2026-12-28: ใหญ่ขึ้น 30% ให้มองเห็นชัด */
  function dogBuild() {
    const g = new THREE.Group(); Object.keys(DOG_M).forEach((k) => { const holder = new THREE.Group(); holder.visible = false; g.add(holder); DOG.models[k] = holder;
      new THREE.GLTFLoader().load('/sim-assets/dog-' + k + '.glb', (gl) => { const o = gl.scene; o.scale.setScalar(DOG_M[k].s); o.updateMatrixWorld(true); const bx = new THREE.Box3().setFromObject(o), c = bx.getCenter(new THREE.Vector3()); o.position.set(-c.x, -bx.min.y, -c.z); o.traverse((m) => { if (m.isMesh) { const t = m.material.map; if (t) { t.userData.keep = true; t.encoding = THREE.LinearEncoding; } m.material = new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0x2e2e2e });   /* ฉากนี้ไม่ได้แปลงสี sRGB : ถ้าใช้วัสดุเดิมของโมเดลจะมืดเกือบดำ */ } }); holder.add(o); }); });
    return g;
  }
  function dogCrest(a) {
    const nT = 1 + (RAMP + TOP / 2) / REF(), dx = Math.cos(a), dz = Math.sin(a), s = (nT + DOG.off / REF()) / Math.max(1e-6, nrm(dx, dz)); let x = dx * s, z = dz * s;
    const tx0 = -dxAt(RAMP + 1.2), obs = [[tx0, 0, 6], [tx0, 7, 4]]; ((window.__pond3dCfg || {}).equip || []).forEach((e) => { if (GROUND_T[e.type] && e.x != null) obs.push([e.x, e.z, 3.5]); });
    obs.forEach((o) => { const ox = x - o[0], oz = z - o[1], d = Math.hypot(ox, oz); if (d < o[2] && d > 0.05) { x = o[0] + ox / d * o[2]; z = o[1] + oz / d * o[2]; } });
    return [x, z];
  }
  window.__p3DogRun = () => { const w = DOG.wet; if (w && w.s > 0) { w.out = true; w.then = 'run'; } else { DOG.run = 2.5; DOG.wet = null; } };   /* อยู่ในน้ำ: ขึ้นฝั่งก่อนแล้วค่อยวิ่งหนี */
  window.__p3DogInWater = () => !!(DOG.wet && !DOG.wet.out && DOG.wet.s > 0.15);
  window.__p3DogScold = () => { if (DOG.wet) { DOG.wet.out = true; DOG.wet.slow = true; } };   /* ดุ: ค่อยๆ ขึ้นจากน้ำ (เจ้าของสั่ง 2026-12-28) */
  /* พื้นแห้ง = นอกขอบน้ำของบ่อเลี้ยงและไม่ใช่คลอง/บ่อพัก (เจ้าของสั่ง 2026-12-28: ตอนไล่ หมาต้องไม่วิ่งลงน้ำ) */
  const dogDry = (x, z) => (nrm(x, z) - 1) * REF() > RAMP * 0.8 && farmSample(x, z).h > -0.75;
  /* อากาศร้อน : หมาลงไปนั่งแช่น้ำตื้น หรือว่ายน้ำใกล้คันบ่อ แล้วขึ้นมาพัก (เจ้าของสั่ง 2026-12-28) */
  /* ละอองน้ำตอนหมาสลัดขน (เจ้าของสั่ง 2026-12-28) : เม็ดเล็กๆ กระเด็นออกรอบตัวแล้วตกลง */
  function dogDrops(dt, at) {
    let D = DOG.drops; if (!D) { if (!at) return; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(120 * 3), 3)); const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xdbf4ff, size: 0.1, transparent: true, opacity: 0.95, depthWrite: false })); pts.frustumCulled = false; pts.renderOrder = 48; D = DOG.drops = { pts, list: [] }; }
    if (at) for (let i = 0; i < 7 && D.list.length < 120; i++) { const a = Math.random() * 6.283, v = 1.6 + Math.random() * 2.4; D.list.push({ x: at.x + Math.cos(a) * 0.35, y: at.y + 0.8 + Math.random() * 0.6, z: at.z + Math.sin(a) * 0.35, vx: Math.cos(a) * v, vy: 0.8 + Math.random() * 2.6, vz: Math.sin(a) * v, t: 0.45 + Math.random() * 0.35 }); }
    const pos = D.pts.geometry.attributes.position; let n = 0;
    D.list = D.list.filter((p) => { p.t -= dt; if (p.t <= 0) return false; p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; pos.setXYZ(n++, p.x, p.y, p.z); return true; });
    pos.needsUpdate = true; D.pts.geometry.setDrawRange(0, n); D.pts.visible = n > 0; if (S && S.scene && D.pts.parent !== S.scene) S.scene.add(D.pts);
  }
  function dogWet(info, dt, tm, held) {
    const c = window.__pond3dCfg || {}, water = (S.cfg && S.cfg.water) || 0, feeding = !!(c.boat && c.boat.active), want = !!info.hot && !(info.guard && info.hungry) && !feeding && water > 0.6, ys = -MAXD + water; let w = DOG.wet;
    if (DOG.ring) DOG.ring.visible = false;
    if (!w) {
      if (!want || held) return false;
      /* ลงเล่นน้ำวันละ 1–3 รอบตามอากาศ (เจ้าของสั่ง 2026-12-28) : 34°C = 1 รอบ, 35.5°C = 2, 37°C ขึ้นไป = 3 */
      if (!DOG.dips || DOG.dips.day !== info.day) DOG.dips = { day: info.day, n: 0 };
      if (DOG.dips.n >= (info.airT >= 37 ? 3 : info.airT >= 35.5 ? 2 : 1)) return false;
      DOG.wetWait = (DOG.wetWait == null ? 6 : DOG.wetWait) - dt; if (DOG.wetWait > 0) return false;
      const C = dogCrest(DOG.ang), swim = Math.random() < 0.5, depth = Math.max(0.15, swim ? Math.min(0.8, water * 0.55) : Math.min(0.4, water * 0.3)); let f = 1.6;
      while (f > 0.6 && terrainY(C[0] * f, C[1] * f) > ys - depth) f -= 0.003;   /* เดินลงลาดคันจนน้ำลึกพอ (ใช้ความสูงพื้นจริง) */
      DOG.dips.n++; w = DOG.wet = { swim, f, s: 0, t: swim ? 14 + Math.random() * 10 : 20 + Math.random() * 20, out: false };
    }
    if (!want) w.out = true;
    const C = dogCrest(DOG.ang), len = Math.max(1, Math.hypot(C[0], C[1]) * (1 - w.f));
    if (!held) { if (w.out) w.s -= dt * (w.slow ? 0.9 : 2.2) / len; else if (w.s < 1) w.s = Math.min(1, w.s + dt * 1.6 / len); else { w.t -= dt; if (w.t <= 0) w.out = true; } }
    const shaking = w.out && w.s <= 0;   /* ขึ้นถึงคันบ่อ : ยืนสลัดขนก่อน (เจ้าของสั่ง 2026-12-28) */
    if (shaking) { w.s = 0; w.shake = (w.shake == null ? 2.2 : w.shake) - dt; if (w.shake <= 0) { DOG.wet = null; DOG.wetWait = w.slow ? 90 + Math.random() * 60 : 25 + Math.random() * 35; if (w.then === 'run') DOG.run = 2.5; return false; } }   /* โดนดุแล้วเว้นนานหน่อยก่อนลงใหม่ */
    const there = w.s >= 1 && !w.out, drift = w.swim && there ? Math.sin(tm * 0.35) * 0.07 : 0; w.drift = (w.drift || 0) + (drift - (w.drift || 0)) * Math.min(1, dt * 2);
    const k = 1 + (w.f - 1) * Math.max(0, w.s), ca = Math.cos(w.drift), sa = Math.sin(w.drift), x = (C[0] * ca - C[1] * sa) * k, z = (C[0] * sa + C[1] * ca) * k;
    const fy = terrainY(x, z), inWater = ys - fy > 0.12, y = inWater ? Math.max(fy - 0.35, ys - (w.swim ? 1.05 : 0.6)) + (w.swim ? 0.05 * Math.sin(tm * 3) : 0) : terrainY(x, z) + 0.05;
    DOG.step += dt; const pose = shaking ? 'stand' : !w.swim && there ? 'sit' : held ? 'stand' : (Math.floor(DOG.step / (w.swim ? 0.16 : 0.25)) % 2) ? 'walk' : 'stand';
    let yaw = DOG.yaw; if (held || (!w.swim && there)) yaw = Math.atan2(R.camera.position.x - x, R.camera.position.z - z); else if (DOG.pp && Math.hypot(x - DOG.pp[0], z - DOG.pp[1]) > 0.004) yaw = Math.atan2(x - DOG.pp[0], z - DOG.pp[1]); DOG.pp = [x, z];
    DOG.yaw += Math.atan2(Math.sin(yaw - DOG.yaw), Math.cos(yaw - DOG.yaw)) * Math.min(1, dt * 5);
    Object.keys(DOG_M).forEach((q) => { DOG.models[q].visible = q === pose; }); DOG.sp.rotation.y = DOG.yaw + DOG_M[pose].off; DOG.sp.position.set(x, y, z); DOG.sp.visible = true; DOG.icon.visible = false; if (DOG.woof) DOG.woof.visible = false;
    if (shaking && w.shake < 1.9) { const q = tm * 38; DOG.sp.rotation.y += Math.sin(q) * 0.22; DOG.sp.rotation.z = Math.sin(q + 1.3) * 0.24; if (w.shake > 0.45) dogDrops(0, DOG.sp.position); }
    if (inWater) {
      if (!DOG.ring) { DOG.ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.05, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide })); DOG.ring.rotation.x = -Math.PI / 2; DOG.ring.renderOrder = 28; }
      if (DOG.ring.parent !== S.scene) S.scene.add(DOG.ring); const ph = (tm * (w.swim ? 0.9 : 0.4)) % 1; DOG.ring.scale.setScalar(0.8 + ph * 1.1); DOG.ring.material.opacity = 0.55 * (1 - ph); DOG.ring.position.set(x, ys + 0.04, z); DOG.ring.visible = true;
    }
    window.__p3DogPlace(); return true;
  }
  window.__p3DogChase = () => { if (!window.__p3ThiefPos()) return false; DOG.cmd = true; return true; };
  window.__p3DogDrill = () => { DOG.drill = 3; if (window.__nightSound && window.__nightSound.guardBark) window.__nightSound.guardBark(); };
  /* คาบของ (เจ้าของสั่ง 2026-12-27) : เดินตามสันคันไปมุมเดียวกับไม้ แล้วค่อยออกไปหาไม้ (ไม่ตัดผ่านบ่อ) คาบกลับมาที่เดิม */
  function dogFetchEnd() { const f = DOG.fetch; if (f && f.stick.parent) f.stick.parent.remove(f.stick); DOG.fetch = null; }
  window.__p3Fetch = (x, z) => {
    if (!DOG.sp || !S || !S.scene) return; dogFetchEnd();
    const a0 = DOG.ang, a1 = Math.atan2(z, x), d = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)), n = Math.max(1, Math.ceil(Math.abs(d) / 0.05)), pts = [];
    for (let i = 0; i <= n; i++) pts.push(dogCrest(a0 + d * i / n)); pts.push([x, z]);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 1.1, 8), new THREE.MeshLambertMaterial({ color: 0x8b5a2b, emissive: 0x2a1a08 })); stick.rotation.z = Math.PI / 2; stick.position.set(x, terrainY(x, z) + 0.12, z); S.scene.add(stick);
    const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    DOG.fetch = { pts, acc, len: acc[acc.length - 1], s: 0, back: false, wait: 0, stick };
  };
  function dogFetchStep(dt) {
    const f = DOG.fetch, nowF = performance.now(); dt = Math.min(0.5, (nowF - (f.last || nowF)) / 1000); f.last = nowF;   /* ใช้เวลาจริง: เครื่องช้าก็ยังวิ่งเร็วเท่าเดิม */ if (f.stick.parent !== S.scene) S.scene.add(f.stick);
    if (f.wait > 0) f.wait -= dt; else f.s += (f.back ? -1 : 1) * 9 * dt;
    if (!f.back && f.s >= f.len) { f.s = f.len; f.back = true; f.wait = 0.8; }
    const done = f.back && f.s <= 0; f.s = Math.max(0, Math.min(f.len, f.s));
    let i = 1; while (i < f.pts.length - 1 && f.acc[i] < f.s) i++;
    const A = f.pts[i - 1], B = f.pts[i], u = (f.s - f.acc[i - 1]) / Math.max(1e-6, f.acc[i] - f.acc[i - 1]), px = A[0] + (B[0] - A[0]) * u, pz = A[1] + (B[1] - A[1]) * u, y = terrainY(px, pz) + 0.05;
    const dx = (B[0] - A[0]) * (f.back ? -1 : 1), dz = (B[1] - A[1]) * (f.back ? -1 : 1); if (f.wait <= 0 && Math.hypot(dx, dz) > 0.01) DOG.yaw = Math.atan2(dx, dz);
    DOG.step += dt * 2; const pose = f.wait > 0 ? 'stand' : (Math.floor(DOG.step / 0.18) % 2) ? 'walk' : 'stand';
    Object.keys(DOG_M).forEach((k) => { DOG.models[k].visible = k === pose; }); DOG.sp.rotation.y = DOG.yaw + DOG_M[pose].off; DOG.sp.position.set(px, y, pz); DOG.sp.visible = true; DOG.icon.visible = false; if (DOG.woof) DOG.woof.visible = false;
    if (f.back) { f.stick.position.set(px + Math.sin(DOG.yaw) * 0.75, y + 0.85, pz + Math.cos(DOG.yaw) * 0.75); f.stick.rotation.set(0, DOG.yaw, Math.PI / 2); }
    window.__p3DogPlace();
    if (done) { dogFetchEnd(); if (window.__onFetchDone) window.__onFetchDone(); }
  }
  window.__p3FetchPick = false;
  function fetchFromTap() {   /* ไล่ตามลำแสงจนชนพื้น : วางได้บนคันบ่อ/พื้นดินรอบบ่อเลี้ยง (ไม่ใช่ในบ่อหรือในคลอง) */
    const o = tapRay.ray.origin, d = tapRay.ray.direction; let hit = null;
    for (let t = 0; t < 900; t += 0.4) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y <= terrainY(x, z)) { hit = { x, z }; break; } }
    const ok = !!hit && (nrm(hit.x, hit.z) - 1) * REF() > RAMP * 0.8 && (nrm(hit.x, hit.z) - 1) * REF() < 45 && farmSample(hit.x, hit.z).h > -0.75;
    if (window.__onFetchSpot) window.__onFetchSpot(ok ? hit : null);
  }
  window.__p3WrenchPlace = (el, x, z, res) => {   /* วางไอคอนประแจ/เมนูซ่อม ให้ตรงตัวเครื่องตีน้ำบนจอ */
    if (!R || !R.camera) return false; const v = new THREE.Vector3(x, res ? 0.6 : -3 + getCfg().water + 1.6, z).project(R.camera), w = cv.clientWidth, h = cv.clientHeight;
    if (v.z > 1) return false; el.style.left = Math.round(cv.offsetLeft + (v.x + 1) / 2 * w) + 'px'; el.style.top = Math.round(cv.offsetTop + (1 - v.y) / 2 * h) + 'px'; return Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
  };
  window.__p3DogPlace = () => {   /* วางเมนูเล็กให้ตรงตัวหมาบนจอ (พิกัดในกรอบ canvas จึงหมุนตามจอมือถือเอง) */
    const el = $('dogBox'); if (!el) return; const at = el.dataset.at === 'house' ? (DH.g && DH.g.parent ? DH.g : null) : (DOG.sp && DOG.sp.visible && !(DOG.run > 0) ? DOG.sp : null); if (!at) { el.remove(); return; }
    const v = at.position.clone(); v.y += at === DH.g ? 1.8 : 1.1; v.project(R.camera); const w = cv.clientWidth, h = cv.clientHeight;
    el.style.left = Math.round(cv.offsetLeft + Math.max(185, Math.min(w - 130, (v.x + 1) / 2 * w))) + 'px'; el.style.top = Math.round(cv.offsetTop + Math.max(70, Math.min(h - 30, (1 - v.y) / 2 * h))) + 'px';
  };
  /* ===== บ้านหมา (เจ้าของสั่ง 2026-12-25) : ใช้ระบบย้ายอาคารเดิม (S.bldObj.dog, ตำแหน่งใน cfg.bld.dog) วางได้เฉพาะพื้นราบ ; มีแถบอาหารลอยเหนือหลังคา ===== */
  const DH = { g: null, bar: null, key: '' }, DH_SIZE = [4.1, 3.3, 4.5];
  function houseEnsure() {
    if (!S || !S.scene || !THREE.GLTFLoader) return false;
    if (!DH.g) { DH.g = new THREE.Group(); new THREE.GLTFLoader().load('/sim-assets/dog-house.glb', (gl) => { const o = gl.scene; o.scale.setScalar(5.2); o.updateMatrixWorld(true); const bx = new THREE.Box3().setFromObject(o), c = bx.getCenter(new THREE.Vector3()); o.position.set(-c.x, -bx.min.y, -c.z); o.traverse((m) => { if (m.isMesh) { const t = m.material.map; if (t) { t.userData.keep = true; t.encoding = THREE.LinearEncoding; } m.material = new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0x2e2e2e }); } }); DH.g.add(o); });
      const cvs = document.createElement('canvas'); cvs.width = 160; cvs.height = 40; DH.bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cvs), transparent: true, depthTest: false })); DH.bar.scale.set(4, 1, 1); DH.bar.renderOrder = 46; DH.cv = cvs; }
    if (DH.g.parent !== S.scene) { S.scene.add(DH.g); S.scene.add(DH.bar); }
    const B = S.bldObj || (S.bldObj = {}); if (!B.dog || B.dog.holder !== DH.g) B.dog = { holder: DH.g, size: DH_SIZE };
    return true;
  }
  function houseFrame(info) {
    if (!info || !info.house) { if (DH.g && DH.g.parent) { DH.g.parent.remove(DH.g); DH.bar.parent && DH.bar.parent.remove(DH.bar); } if (S && S.bldObj) delete S.bldObj.dog; return; }
    if (!houseEnsure()) return;
    DH.bar.visible = !!info.guard; DH.bar.position.set(DH.g.position.x, DH.g.position.y + 4.3, DH.g.position.z);
    const key = String(Math.ceil(info.food * 20));
    if (key !== DH.key) { DH.key = key; const g = DH.cv.getContext('2d'), f = info.food; g.clearRect(0, 0, 160, 40); g.fillStyle = 'rgba(15,23,42,.85)'; g.fillRect(0, 4, 160, 32); g.font = '22px sans-serif'; g.textBaseline = 'middle'; g.fillText('🍖', 5, 21); g.fillStyle = '#334155'; g.fillRect(36, 13, 116, 14);
      if (f > 0) { g.fillStyle = f > 0.5 ? '#22c55e' : f > 0.2 ? '#f59e0b' : '#ef4444'; g.fillRect(36, 13, Math.max(4, 116 * f), 14); } else { g.strokeStyle = '#ef4444'; g.lineWidth = 3; g.strokeRect(36, 13, 116, 14); } DH.bar.material.map.needsUpdate = true; }
    const el = $('dogBox'); if (el && el.dataset.at === 'house') window.__p3DogPlace();
  }
  window.__p3DogHouseSpot = () => {   /* หาที่ราบว่างใกล้คันบ่อด้านหน้าให้บ้านหลังใหม่ */
    if (!houseEnsure() || !window.__bldStore) return false; const prefX = dxAt(0) * 0.6, prefZ = -dzAt(RAMP + TOP + OUT + 5); let best = null, bd = 1e9;
    for (let x = F.x0 + 12; x < F.x1 - 12; x += 3) for (let z = F.z0 + 12; z < F.z1 - 12; z += 3) { const d = Math.hypot(x - prefX, z - prefZ); if (d < bd && bldValid('dog', x, z, 0)) { bd = d; best = [x, z]; } }
    if (!best) return false; window.__bldStore.dog = { x: +best[0].toFixed(2), z: +best[1].toFixed(2), r: 0 }; bldApply('dog', best[0], best[1], 0); return true;
  };
  /* ===== หมาเดินอิสระทั่วฟาร์ม (เจ้าของสั่ง 2026-12-30) : คันบ่อเลี้ยง บ่อพัก บ่อน้ำทิ้ง คลอง โรงคัด โกดัง บ้านหมา ; ฉีดเลน = เล่นน้ำ/นอนใกล้คนพัก ; จับกุ้ง = ตามรถ เฝ้าโรงคัด ; กด "เรียก" = วิ่งมานั่งเห่ารอ ===== */
  const dogLand = (x, z) => farmSample(x, z).h > -0.75;
  function dogGrid() {
    const key = [F.x0, F.x1, F.z0, F.z1, F.res && F.res.cx].join(',') + ',' + A() + ',' + B(); if (DOG.grid && DOG.grid.key === key) return DOG.grid;
    const cs = 2.5, nx = Math.max(2, Math.ceil((F.x1 - F.x0) / cs)), nz = Math.max(2, Math.ceil((F.z1 - F.z0) / cs)), ok = new Uint8Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) ok[j * nx + i] = dogLand(F.x0 + (i + 0.5) * cs, F.z0 + (j + 0.5) * cs) ? 1 : 0;
    return (DOG.grid = { key, cs, nx, nz, ok });
  }
  /* หาทางบนบก (ไม่ลุยน้ำ) ; หาไม่ได้/ต้นทางอยู่ในน้ำ = เดินตรง */
  function dogPath(x0, z0, x1, z1) {
    const G = dogGrid(), cl = (v, n) => Math.max(0, Math.min(n - 1, v)), cell = (x, z) => cl(Math.floor((z - F.z0) / G.cs), G.nz) * G.nx + cl(Math.floor((x - F.x0) / G.cs), G.nx), s = cell(x0, z0), t = cell(x1, z1);
    if (s === t || !dogLand(x0, z0)) return [[x1, z1]];
    const from = new Int32Array(G.nx * G.nz).fill(-1), q = [s]; from[s] = s;
    for (let h = 0; h < q.length && from[t] < 0; h++) { const c = q[h], i = c % G.nx, j = (c / G.nx) | 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= G.nx || b >= G.nz) continue; const n = b * G.nx + a; if (from[n] >= 0 || !(G.ok[n] || n === t)) continue; from[n] = c; q.push(n); } }
    if (from[t] < 0) return [[x1, z1]];
    const cells = []; for (let c = t; c !== s; c = from[c]) cells.push([F.x0 + (c % G.nx + 0.5) * G.cs, F.z0 + (((c / G.nx) | 0) + 0.5) * G.cs]); cells.reverse(); cells[cells.length - 1] = [x1, z1];
    const clear = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2); for (let k = 1; k < n; k++) if (!dogLand(ax + (bx - ax) * k / n, az + (bz - az) * k / n)) return false; return true; };
    const out = []; let ax = x0, az = z0, k = 0; while (k < cells.length) { let m = k; while (m + 1 < cells.length && m - k < 20 && clear(ax, az, cells[m + 1][0], cells[m + 1][1])) m++; out.push(cells[m]); ax = cells[m][0]; az = cells[m][1]; k = m + 1; } return out;
  }
  /* สุ่มที่ไปต่อ : [x, z, ชนิด] */
  function dogSpot(info) {
    const rnd = (a, b) => a + Math.random() * (b - a), inF = (p) => p && p[0] > F.x0 + 3 && p[0] < F.x1 - 3 && p[1] > F.z0 + 3 && p[1] < F.z1 - 3 && dogLand(p[0], p[1]);
    const bank = (bs) => { if (!bs) return null; const a = rnd(0, 6.283), dx = Math.cos(a), dz = Math.sin(a); for (let r = 1; r < 200; r += 0.8) { const x = bs.cx + dx * r, z = bs.cz + dz * r; if (bs.n(x, z) > 1 && dogLand(x, z)) return [x + dx * 1.2, z + dz * 1.2]; } return null; };
    const pond = () => dogCrest(rnd(0, 6.283)), bld = (k, out) => { const o = S.bldObj && S.bldObj[k]; if (!o || !o.holder) return null; const h = o.holder, th = h.rotation.y, hz = o.size ? o.size[2] / 2 : 2, lx = rnd(-out, out), lz = hz + rnd(2, out + 2); return [h.position.x + lx * Math.cos(th) + lz * Math.sin(th), h.position.z - lx * Math.sin(th) + lz * Math.cos(th)]; };
    const canal = () => { const P = F.canalPts; if (!P || P.length < 2) return null; for (let k = 0; k < 8; k++) { const i = 1 + ((Math.random() * (P.length - 1)) | 0), a = P[i - 1], b = P[i], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, sd = Math.random() < 0.5 ? 1 : -1, r = F.cw / 2 + 2.5, p = [b.x - (b.z - a.z) / l * r * sd, b.z + (b.x - a.x) / l * r * sd]; if (inF(p)) return p; } return null; };
    const list = [['pond', info.stocked ? 5 : 2, pond], ['res', 2, () => bank(F.res)], ['waste', 1.5, () => bank(F.waste)], ['canal', 1.5, canal], ['shed', 1, () => bld('shed', 7)], ['wh', 1, () => bld('wh', 4)], ['home', info.night ? 2 : 0.7, () => (DH.g && DH.g.parent ? [DH.g.position.x + rnd(-3, 3), DH.g.position.z + rnd(2, 5)] : null)]];
    let sum = list.reduce((a, q) => a + q[1], 0); for (let n = 0; n < 10; n++) { let r = Math.random() * sum, it = list[0]; for (const q of list) { r -= q[1]; if (r <= 0) { it = q; break; } } const p = it[2](); if (inF(p)) return [p[0], p[1], it[0]]; }
    const p = pond(); return [p[0], p[1], 'pond'];
  }
  function dogRoam(info, dt, held, tm) {
    dt = Math.min(0.2, Math.max(0, dt || 0));
    let J = DOG.jp; if (!J || !Number.isFinite(J.x + J.z)) { const p = dogCrest(DOG.ang); J = DOG.jp = { x: p[0], z: p[1], mode: 'new', t: 0, drip: 0, path: null, kind: 'pond' }; }
    const fx = S.flFx, flush = info.job === 'flush' && !!(fx && fx.g.visible && fx.g.userData.want), shed = S.bldObj && S.bldObj.shed && S.bldObj.shed.holder, harvest = info.job === 'harvest' && !!shed;
    const hungry = !!(info.guard && info.hungry), C = DOG.call, job = DOG.gift ? 'gift' : C ? 'call' : hungry ? 'hungry' : flush ? 'flush' : harvest ? 'harvest' : 'roam';
    if (J.job !== job) { J.job = job; J.mode = 'new'; J.t = 0; J.path = null; J.gx = J.x; J.gz = J.z; }
    const rnd = (a, b) => a + Math.random() * (b - a), ys = -MAXD + ((S.cfg && S.cfg.water) || 0);
    const go = (x, z) => { J.gx = x; J.gz = z; J.path = dogPath(J.x, J.z, x, z); };
    let speed = 3.2, rest = 'stand', inPond = false, barkNow = false, faceCam = false;
    if (job === 'gift') {   /* คาบของขวัญมาหาผู้เล่น : มาถึงคันบ่อฝั่งกล้อง แล้วนั่งรอให้แตะ */
      speed = 5.5;
      if (J.mode === 'new') { J.mode = 'bring'; const a = Math.atan2(R.camera.position.z, R.camera.position.x), from = dogCrest(a + 0.7), to = dogCrest(a); J.x = from[0]; J.z = from[1]; go(to[0], to[1]); J.bark = 0.5; }
      if (!J.path.length) { rest = 'sit'; faceCam = true; J.bark -= dt; if (J.bark <= 0) { J.bark = rnd(5, 8); DOG.hop = 1.4; if (window.__nightSound && window.__nightSound.guardBark) window.__nightSound.guardBark(); } barkNow = true; }
    } else if (job === 'call') {
      const sk = Math.min(4, Math.max(0, (info.sulk || 0) - 1));   /* เรียกแล้วไม่ให้ขนมบ่อยๆ = น้อยใจ มาช้าลง (ครั้งแรกยังไม่เป็นไร) */
      speed = 9 - sk * 1.7; if (J.mode === 'new') { J.mode = 'come'; go(C.x, C.z); J.sulkT = sk >= 3 ? 2.5 : 0; }
      if (J.sulkT > 0) { J.sulkT -= dt; speed = 0; rest = 'lie'; }   /* น้อยใจมาก : นอนเมินแป๊บหนึ่งก่อนลุกมา */
      if (J.mode === 'come' && !J.path.length) { J.mode = 'wait'; J.t = 12; J.bark = 0; }
      if (J.mode === 'wait') { rest = 'sit'; faceCam = true; J.t -= dt; J.bark -= dt; if (J.bark <= 0) { J.bark = rnd(2.5, 3.5); DOG.hop = 1.4; if (window.__nightSound && window.__nightSound.guardBark) window.__nightSound.guardBark(); } barkNow = true; if (J.t <= 0) { DOG.call = null; if (window.__dogSulk) window.__dogSulk(false); } }
      if (J.mode === 'eat') { rest = 'sit'; faceCam = true; J.t -= dt; DOG.hop = Math.max(DOG.hop || 0, 0.2); if (J.t <= 0) DOG.call = null; }
    } else if (job === 'hungry') {   /* หิว : เดินไปสามแยกถนน แล้วให้ท่านั่งเห่าเดิมทำงานต่อ */
      speed = 7; if (J.mode === 'new') { const keep = DOG.off; DOG.off = 0; const p = dogCrest(TR.TH0); DOG.off = keep; J.mode = 'post'; go(p[0], p[1]); }
      if (!J.path.length) { DOG.ang = TR.TH0; DOG.jp = null; return false; }
    } else if (job === 'flush') {
      const H = fx.helper, spraying = !!fx.g.userData.want.on, men = fx.jets.filter((m) => m.man);
      if (nrm(J.x, J.z) > 1.6 && J.mode !== 'near') { J.mode = 'near'; const p = dogCrest(Math.atan2(J.z, J.x)); go(p[0], p[1]); speed = 6; }
      else if (J.mode === 'near' && J.path.length) speed = 6;
      else {
        inPond = true; J.t -= dt;
        if (J.mode === 'new' || J.mode === 'near' || (spraying && J.mode === 'nap' && J.t <= 0)) { J.mode = 'play'; J.t = rnd(30, 50); J.path = []; }
        else if (J.mode === 'play' && (!spraying || J.t <= 0)) { J.mode = 'nap'; J.t = rnd(18, 30); J.spot = null; J.shake = 2; J.path = []; }
        if (J.mode === 'play') {
          speed = 4.6;
          if (!J.path || !J.path.length) { const m = men.length ? men[(Math.random() * men.length) | 0].man.position : { x: 0, z: 0 }, a = rnd(0, 6.283), r = rnd(3, 8); J.gx = Math.max(-A() * 0.8, Math.min(A() * 0.8, m.x + Math.cos(a) * r)); J.gz = Math.max(-B() * 0.8, Math.min(B() * 0.8, m.z + Math.sin(a) * r)); J.path = [[J.gx, J.gz]]; }
        } else {
          if (!J.spot) { const bx = H && H.x != null ? H.x : fx.g.userData.v.wx || 0, bz = H && H.x != null ? H.z : fx.g.userData.v.wz || 0; J.spot = [bx + rnd(-2.2, -1.2), bz + rnd(1.2, 2.2)]; J.path = [J.spot.slice()]; }
          rest = 'lie';
        }
      }
    } else if (job === 'harvest') {
      const mv = DR.on && S.parkTruck ? { x: DR.x, z: DR.z } : (() => { const v = (S.vehicles || []).find((q) => q.path && Number.isFinite(q.wx + q.wz)); return v ? { x: v.wx, z: v.wz } : null; })();
      if (mv && J.truck && Math.hypot(mv.x - J.truck.x, mv.z - J.truck.z) > 0.02) J.moved = 1.5; J.truck = mv ? { x: mv.x, z: mv.z } : null; J.moved = Math.max(0, (J.moved || 0) - dt);
      if (mv && J.moved > 0) { speed = 7; J.mode = 'follow'; J.re = (J.re || 0) - dt; if (J.re <= 0) { J.re = 0.6; const dx = J.x - mv.x, dz = J.z - mv.z, d = Math.hypot(dx, dz) || 1; go(mv.x + dx / d * 4, mv.z + dz / d * 4); } }
      else {
        J.t -= dt;
        if (J.mode !== 'guard' || J.t <= 0) { const sz = S.bldObj.shed.size || [12, 5, 8], th = shed.rotation.y, lx = rnd(-sz[0] * 0.75, sz[0] * 0.75), lz = sz[2] / 2 + rnd(3, 11); J.mode = 'guard'; go(shed.position.x + lx * Math.cos(th) + lz * Math.sin(th), shed.position.z - lx * Math.sin(th) + lz * Math.cos(th)); J.t = rnd(12, 28); J.pose = Math.random() < 0.4 ? 'lie' : Math.random() < 0.5 ? 'sit' : 'stand'; }
        rest = J.pose || 'stand';
      }
    } else {
      const bt = (window.__pond3dCfg || {}).boat;
      if (bt && bt.active && Number.isFinite(bt.x + bt.z)) {   /* มีคนหว่านอาหาร : เดินตามบนคัน */
        speed = 2; J.mode = 'boat'; J.kind = 'pond'; J.re = (J.re || 0) - dt; if (J.re <= 0) { J.re = 1; const p = dogCrest(Math.atan2(bt.z, bt.x)); if (Math.hypot(p[0] - J.x, p[1] - J.z) > 2.5) go(p[0], p[1]); }
      } else {
        const moving = J.path && J.path.length; if (!moving) J.t -= dt;
        if (J.mode !== 'roam' || (!moving && J.t <= 0)) { const s = dogSpot(info); J.mode = 'roam'; J.kind = s[2]; go(s[0], s[1]); const q = Math.random(); J.pose = info.night || q < 0.4 ? 'lie' : q < 0.7 ? 'sit' : 'stand'; J.t = J.pose === 'lie' ? rnd(14, 35) : rnd(5, 12); }
        rest = J.pose || 'stand'; if (info.night && info.chase > 0) speed = 2.4;
      }
    }
    /* เดินตามจุดในเส้นทาง */
    let moving = false; let left = held ? 0 : speed * dt;
    while (left > 0 && J.path && J.path.length) { const w = J.path[0], dx = w[0] - J.x, dz = w[1] - J.z, d = Math.hypot(dx, dz); if (d < 0.3) { J.path.shift(); continue; } const s = Math.min(d, left); J.x += dx / d * s; J.z += dz / d * s; left -= s; DOG.yaw = Math.atan2(dx, dz); moving = true; }
    DOG.ang = Math.atan2(J.z, J.x);
    const gy = inPond ? terrainY(J.x, J.z) : groundY(J.x, J.z), inWater = inPond && ys - gy > 0.12, y = inWater ? Math.max(gy, ys - 0.55) : gy + 0.05;
    let pose;
    if (moving) { DOG.step += dt * (speed > 5 ? 2.4 : 1.4); pose = (Math.floor(DOG.step / 0.18) % 2) ? 'walk' : 'stand'; } else pose = held ? 'stand' : rest;
    if (held || (faceCam && !moving)) DOG.yaw = Math.atan2(R.camera.position.x - J.x, R.camera.position.z - J.z);
    DOG.hop = Math.max(0, (DOG.hop || 0) - dt); const barking = barkNow && DOG.hop > 0;
    Object.keys(DOG_M).forEach((k) => { DOG.models[k].visible = k === pose; }); DOG.sp.rotation.y = DOG.yaw + DOG_M[pose].off; DOG.sp.position.set(J.x, y + (barking ? Math.abs(Math.sin(DOG.hop * 9)) * 0.12 : 0), J.z); DOG.sp.visible = true; DOG.icon.visible = false; if (DOG.ring) DOG.ring.visible = false;
    if (job === 'gift') { dogRing(J.x, y, J.z); if (!DOG.giftSp) { DOG.giftSp = emojiSprite('🎁', 1.3); DOG.giftSp.material.depthTest = false; DOG.giftSp.renderOrder = 47; } if (DOG.giftSp.parent !== S.scene) S.scene.add(DOG.giftSp); DOG.giftSp.visible = true; DOG.giftSp.position.set(J.x, y + 2.3 + 0.12 * Math.sin(performance.now() / 220), J.z); }
    if (job === 'call' && J.mode === 'wait') { dogRing(J.x, y, J.z); dogTreatShow(J.x, y, J.z, held); }
    if (job === 'call' && J.mode === 'eat') { if (!DOG.bone) { DOG.bone = emojiSprite('🦴', 0.9); DOG.bone.material.depthTest = false; DOG.bone.renderOrder = 47; } if (DOG.bone.parent !== S.scene) S.scene.add(DOG.bone); DOG.bone.visible = true; DOG.bone.position.set(J.x, y + 1.9 + 0.15 * Math.abs(Math.sin(performance.now() / 150)), J.z); }
    if (barking) dogWoof(); if (DOG.woof) { if (DOG.woof.parent !== S.scene) S.scene.add(DOG.woof); DOG.woof.visible = barking; DOG.woof.position.set(J.x, y + 3.3, J.z); }
    if (inPond && J.mode === 'play' && moving) { J.drip -= dt; if (J.drip <= 0) { J.drip = 0.22; dogDrops(0, DOG.sp.position); } }
    if (inPond && J.mode === 'nap' && !moving && J.shake > 0) { J.shake -= dt; const q = performance.now() / 26; DOG.sp.rotation.y += Math.sin(q) * 0.22; DOG.sp.rotation.z = Math.sin(q + 1.3) * 0.24; dogDrops(0, DOG.sp.position); }
    if (info.guard && dt > 0 && window.__birdScare && !window.__spectate) { DOG.since += dt; if (DOG.since > 0.5) { DOG.since = 0; window.__birdScare(J.x, J.z, 8); } }
    window.__p3DogPlace(); return true;
  }
  /* มีป๊อปอัป/การ์ด/เมนูข้างเปิดอยู่ตอนนิ้วเริ่มแตะ = แตะครั้งนี้คือการออกจากหน้าต่างนั้น ไม่ขึ้นปุ่มเรียก (เจ้าของสั่ง 2026-12-30) ; ต้องเช็คก่อนหน้าต่างจะถูกปิด */
  const DOG_POPS = '.modal, .eqcard, .al-pop, #alPop, #bldCard, #cropEditBox, #dangerBox, #dogBox, #flushBox, #greetCard, #hvAsk, #hvBox, #hvDragBox, #hvPartAsk, #hvPumpBox, #lowResBox, #mfBox, #perfBox, #prepBox, #thiefBox, #unreadBox, #waterBox, #chatBox, #bioMenu, #flowMenu, #infoPop, #nvOv, #scopeOv, #repBox, #openOutBox';
  let dogUiOpen = false;
  window.addEventListener('pointerdown', () => { dogUiOpen = document.body.classList.contains('popup-open') || document.body.classList.contains('side-open') || [...document.querySelectorAll(DOG_POPS)].some((el) => !el.hidden && el.getClientRects().length > 0); }, true);
  /* แตะพื้น = ปุ่มเรียกหมาเล็กๆ ตรงจุดที่แตะ */
  function dogCallAsk(e) {
    const old = $('dogCall'); if (old) { old.remove(); return; }   /* ปุ่มค้างอยู่ : แตะครั้งถัดไปคือเอาออก แตะอีกครั้งจึงขึ้นจุดใหม่ (เจ้าของสั่ง 2026-12-30) */
    if (dogUiOpen || DOG.gift || window.__spectate || DR.on || !DOG.sp || !DOG.sp.visible || DOG.run > 0) return;
    const pt = new THREE.Vector3(); if (!tapRay.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.2), pt)) return;
    if (!(pt.x > F.x0 && pt.x < F.x1 && pt.z > F.z0 && pt.z < F.z1) || !dogLand(pt.x, pt.z)) return;
    const host = cv.parentElement, nd = ptrNdc(e), w = cv.clientWidth, h = cv.clientHeight, b = document.createElement('button');   /* พิกัดในกรอบ canvas : มือถือแนวตั้งหมุนจอ 90 องศา จะใช้พิกัดนิ้วตรงๆ ไม่ได้ */ b.id = 'dogCall'; b.type = 'button'; b.textContent = '📣 เรียก';
    b.style.cssText = 'position:absolute;z-index:40;transform:translate(-50%,-175%);padding:5px 12px;border-radius:999px;border:1.5px solid #facc15;background:rgba(15,23,42,.92);color:#fff;font:700 13px sans-serif;cursor:pointer';
    b.style.left = Math.round(cv.offsetLeft + Math.max(60, Math.min(w - 60, (nd.x + 1) / 2 * w))) + 'px'; b.style.top = Math.round(cv.offsetTop + Math.max(56, Math.min(h - 10, (1 - nd.y) / 2 * h))) + 'px';
    b.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    const born = performance.now(); b.addEventListener('click', (ev) => { ev.stopPropagation(); if (performance.now() - born < 450) return;   /* คลิกที่ตามมาจากการแตะครั้งเดียวกัน ไม่นับว่ากดปุ่ม */
      b.remove(); if (DOG.call && DOG.jp && DOG.jp.mode === 'wait' && window.__dogSulk) window.__dogSulk(false); DOG.call = { x: pt.x, z: pt.z }; DOG.wet = null; if (DOG.jp) DOG.jp.job = null; });
    host.appendChild(b); setTimeout(() => b.remove(), 4500);
  }
  function dogTreatShow(x, y, z, held) {   /* ปุ่ม "ให้ขนม" ลอยเหนือหมาตอนมานั่งรอ : เป็นรางวัล ไม่หักอะไร */
    let b = $('dogTreat'); if (window.__spectate || held) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('button'); b.id = 'dogTreat'; b.type = 'button'; b.textContent = '🦴 ให้ขนม';
      b.style.cssText = 'position:absolute;z-index:40;transform:translate(-50%,-100%);padding:7px 14px;border-radius:999px;border:2px solid #facc15;background:#fff;color:#111827;font:700 14px sans-serif;cursor:pointer';
      b.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      b.addEventListener('click', (ev) => { ev.stopPropagation(); b.remove(); if (!DOG.call || !DOG.jp || DOG.jp.mode !== 'wait') return; DOG.jp.mode = 'eat'; DOG.jp.t = 3.5; if (window.__dogSulk) window.__dogSulk(true); if (window.__nightSound && window.__nightSound.guardBark) window.__nightSound.guardBark(); });
      cv.parentElement.appendChild(b); }
    const v = new THREE.Vector3(x, y + 2.6, z).project(R.camera), w = cv.clientWidth, h = cv.clientHeight;
    b.style.left = Math.round(cv.offsetLeft + Math.max(60, Math.min(w - 60, (v.x + 1) / 2 * w))) + 'px'; b.style.top = Math.round(cv.offsetTop + Math.max(52, Math.min(h - 10, (1 - v.y) / 2 * h))) + 'px';
  }
  window.__p3DogGift = (on) => { DOG.gift = !!on; };
  function dogRing(x, y, z) {   /* วงกลมกะพริบรอบตัวหมา : ตอนหิว และตอนนั่งรอหลังถูกเรียก */
    if (!DOG.hring) { DOG.hring = new THREE.Mesh(new THREE.RingGeometry(2.05, 2.3, 64), new THREE.MeshBasicMaterial({ color: 0xffe14a, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); DOG.hring.rotation.x = -Math.PI / 2; DOG.hring.renderOrder = 45; }
    if (DOG.hring.parent !== S.scene) S.scene.add(DOG.hring);
    const bl = 0.5 + 0.5 * Math.sin(performance.now() / 160); DOG.hring.material.opacity = 0.15 + 0.85 * bl; DOG.hring.scale.setScalar(1 + 0.18 * bl); DOG.hring.position.set(x, y + 0.2, z); DOG.hring.visible = true;
  }
  function dogWoof() {
    if (!DOG.woof) { const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d'); g.font = '800 52px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 8; g.strokeStyle = '#1e293b'; g.strokeText('โฮ่ง! โฮ่ง!', 128, 48); g.fillStyle = '#fff'; g.fillText('โฮ่ง! โฮ่ง!', 128, 48); DOG.woof = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false })); DOG.woof.scale.set(3.2, 1.2, 1); DOG.woof.renderOrder = 47; }
  }
  /* ===== คนงานประจำบ่อ : ใช้วงกลมเขียนชื่อแทนโมเดล 3 มิติไปก่อน (คุณต้นสั่ง 2027-01-02) ; ยืนข้างถังผสม เดินเข้าหาถังตอนทำงาน ===== */
  const WK = { a: null, b: null };
  function wkSprite(n) {
    const c = document.createElement('canvas'); c.width = c.height = 192; const g = c.getContext('2d');
    g.beginPath(); g.arc(96, 96, 88, 0, Math.PI * 2); g.fillStyle = '#0f766e'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#fef08a'; g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 44px sans-serif'; g.fillText('คนงาน', 96, 72); g.font = 'bold 48px sans-serif'; g.fillText('บ่อ ' + n, 96, 128);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false })); sp.scale.set(4.6, 4.6, 1); sp.renderOrder = 47; sp.userData.n = n; return sp;
  }
  function wkPut(key, n) {
    if (!n) { if (WK[key] && WK[key].parent) WK[key].parent.remove(WK[key]); return null; }
    if (!WK[key] || WK[key].userData.n !== n) { if (WK[key] && WK[key].parent) WK[key].parent.remove(WK[key]); WK[key] = wkSprite(n); }
    if (WK[key].parent !== S.scene) S.scene.add(WK[key]); return WK[key];
  }
  function workerFrame(tm) {
    const w = window.__workerState && S && S.scene ? window.__workerState() : null;
    if (!w) { ['a', 'b'].forEach((k) => { if (WK[k] && WK[k].parent) WK[k].parent.remove(WK[k]); }); const m = $('wkMenu'); if (m) m.remove(); return; }
    const tx = -dxAt(RAMP + 1.2), a = wkPut('a', w.pond);
    const x = tx - 4 + 1.6 * w.k, z = -11 + 8.5 * w.k, hop = w.move ? Math.abs(Math.sin(tm * 7)) * 0.35 : w.work ? Math.abs(Math.sin(tm * 3)) * 0.15 : 0;
    let px = x, pz = z;
    if (w.from || w.to) {   /* เดินเลียบคันบ่อไปหาจุดที่ใกล้อุปกรณ์/เรือ */
      const R0 = nrm(tx - 3, 0), bank = (qx, qz) => { const n = nrm(qx, qz); return n > 1e-6 ? [qx * R0 / n, qz * R0 / n] : [tx - 3, 0]; };
      const A = w.from ? bank(w.from.x, w.from.z) : [tx - 4, -11], B = w.to ? bank(w.to.x, w.to.z) : [tx - 2.4, -2.5];
      let a0 = Math.atan2(A[1], A[0]), d = Math.atan2(B[1], B[0]) - a0; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      const th = a0 + d * w.k; [px, pz] = w.k >= 1 ? B : w.k <= 0 ? A : bank(Math.cos(th), Math.sin(th));
    }
    a.position.set(px, groundY(px, pz) + 2.6 + hop, pz); window.__p3WorkerPlace();
    const b = wkPut('b', F.p2 ? w.other : 0); if (b) { const q = asP2(() => -dxAt(RAMP + 1.2)), bx = F.p2.cx + q - 4, bz = F.p2.cz - 11; b.position.set(bx, p2Y(bx, bz) + 2.6, bz); }
  }
  window.__p3WorkerPlace = () => {   /* วางปุ่มเล็กให้ตรงตัวคนงานบนจอ */
    const el = $('wkMenu'), at = WK.a; if (!el) return; if (!at || !at.parent) { el.remove(); return; }
    const v = at.position.clone(); v.project(R.camera); const w = cv.clientWidth, h = cv.clientHeight;
    el.style.left = Math.round(cv.offsetLeft + Math.max(170, Math.min(w - 170, (v.x + 1) / 2 * w))) + 'px'; el.style.top = Math.round(cv.offsetTop + Math.max(140, Math.min(h - 165, (1 - v.y) / 2 * h))) + 'px';
  };
  function workerHit() { for (const k of ['a', 'b']) { const sp = WK[k]; if (sp && sp.parent && tapRay.intersectObject(sp, false)[0]) return sp.userData.n; } return 0; }
  function dogFrame(dt, dtReal, tm) {
    workerFrame(tm);
    const info = window.__dogState ? window.__dogState() : null; houseFrame(info);
    dogDrops(dtReal, null); if (DOG.sp) DOG.sp.rotation.z = 0;
    if (DOG.hring) DOG.hring.visible = false;
    if (DOG.bone) DOG.bone.visible = false; if (DOG.giftSp) DOG.giftSp.visible = false; if (!(DOG.call && DOG.jp && DOG.jp.mode === 'wait' && info && info.show)) { const t = $('dogTreat'); if (t) t.remove(); }
    if (!S || !S.scene || !info || (!info.show && !(DOG.run > 0) && !(DOG.wet && DOG.wet.then))) { if (DOG.woof) DOG.woof.visible = false; if (DOG.ring) DOG.ring.visible = false; if (DOG.sp) DOG.sp.visible = false; return; }
    if (!DOG.sp) { if (!THREE.GLTFLoader) return; DOG.sp = dogBuild(); DOG.icon = emojiSprite('🍖', 0.8); DOG.icon.material.depthTest = false; DOG.icon.renderOrder = 46; }
    if (DOG.sp.parent !== S.scene) { S.scene.add(DOG.sp); S.scene.add(DOG.icon); }
    let atPost = false; let pose = DOG.st; const held = !!$('dogBox') && $('dogBox').dataset.at !== 'house' && !(DOG.run > 0);   /* เมนูเปิดอยู่ = หมายืนรอ */
    if (DOG.run > 0 || DOG.fetch || DOG.drill > 0) { DOG.call = null; DOG.jp = null; }
    if (DOG.fetch && !(DOG.run > 0)) { DOG.wet = null; if (DOG.ring) DOG.ring.visible = false; dogFetchStep(dtReal); return; }
    if (!(DOG.run > 0) && !held && !DOG.call && dogHunt(info)) { DOG.wet = null; DOG.jp = null; if (DOG.ring) DOG.ring.visible = false; return; }
    const byPond = !DOG.gift && !DOG.call && !info.job && (!DOG.jp || DOG.jp.kind === 'pond');   /* ไล่นก/ลงแช่น้ำ เฉพาะตอนอยู่แถวคันบ่อเลี้ยง */
    if (DOG.run > 0) DOG.bp = null;
    else if (byPond && !held && !(DOG.drill > 0) && !DOG.wet && dogBird(info, dt > 0 ? Math.min(0.1, dtReal) : 0)) { DOG.jp = null; if (DOG.ring) DOG.ring.visible = false; return; }
    if (DOG.gift) DOG.wet = null;
    if (!(DOG.run > 0) && !(DOG.drill > 0) && (DOG.wet || (byPond && (!DOG.jp || !(DOG.jp.path && DOG.jp.path.length)))) && dogWet(info, dtReal, tm, held)) { DOG.jp = null; return; }
    if (!(DOG.run > 0) && !(DOG.drill > 0) && dogRoam(info, dtReal, held, tm)) return;
    if (DOG.drill > 0) { DOG.drill -= dtReal; DOG.ang += DOG.dir * dtReal * 6 / 40; DOG.step += dtReal * 2; DOG.st = 'walk'; DOG.left = 4; }
    if (DOG.run > 0) { DOG.run -= dtReal; DOG.off += 9 * dtReal; { const q = dogCrest(DOG.ang); if (!dogDry(q[0], q[1])) { DOG.off -= 9 * dtReal; DOG.ang += DOG.dir * 9 * dtReal / 40; } }   /* ข้างหน้าเป็นน้ำ: วิ่งเลียบคันแทน */ DOG.step += dtReal * 2.2; pose = (Math.floor(DOG.step * 5) % 2) ? 'walk' : 'stand'; if (DOG.run <= 0) { DOG.off = 0; DOG.ang += Math.PI; DOG.sp.visible = false; DOG.icon.visible = false; return; } }
    else if (held) pose = info.guard && info.hungry ? 'sit' : DOG.st === 'lie' ? 'lie' : 'stand';
    else if (info.guard && info.hungry) {   /* หมาเฝ้าฟาร์มหิว : เดินไปยืนเห่าที่สามแยกถนนเข้าบ่อ (เจ้าของสั่ง 2026-12-27) */
      const q = dogCrest(DOG.ang), rad = Math.max(8, Math.hypot(q[0], q[1])), d = Math.atan2(Math.sin(TR.TH0 - DOG.ang), Math.cos(TR.TH0 - DOG.ang));
      if (Math.abs(d) * rad > 0.6) { DOG.ang += Math.sign(d) * Math.min(Math.abs(d), 4 * dt / rad); DOG.step += dt; pose = (Math.floor(DOG.step / 0.18) % 2) ? 'walk' : 'stand'; }
      else {
        pose = 'sit'; atPost = true;   /* นั่งเห่าขออาหาร (โมเดล dog-sit.glb ของเจ้าของ) */
        if (dt > 0) { DOG.barkT = (DOG.barkT == null ? 0.3 : DOG.barkT) - dtReal; if (DOG.barkT <= 0) { DOG.barkT = 4 + Math.random() * 4; DOG.hop = 1.4; if (!window.__spectate && window.__nightSound && window.__nightSound.guardBark) window.__nightSound.guardBark(); } }
      }
    }
    else {
      if (info.guard && info.chase > 0 && info.night) { DOG.st = 'walk'; DOG.left = 5; DOG.ang += DOG.dir * (1.3 / 40) * dt; }   /* ฝึกไล่โจรแล้ว: กลางคืนเดินตรวจรอบบ่อ */
      DOG.left -= dt;
      if (DOG.left <= 0) { const q = Math.random(), day = !info.night; DOG.st = q < (day ? 0.25 : 0.55) ? 'walk' : q < (day ? 0.4 : 0.75) ? 'stand' : 'lie'; DOG.left = DOG.st === 'walk' ? 8 + Math.random() * 12 : DOG.st === 'stand' ? 3 + Math.random() * 3 : day ? 25 + Math.random() * 35 : 6 + Math.random() * 9;   /* กลางวันนอนพักเป็นส่วนใหญ่ (เจ้าของสั่ง 2026-12-27) */ if (Math.random() < 0.3) DOG.dir = -DOG.dir; }
      pose = DOG.st;
      const bt = (window.__pond3dCfg || {}).boat;
      if (bt && bt.active && Number.isFinite(bt.x)) {   /* มีคนเดินหว่าน/เรือหว่านอาหาร : หมาค่อยๆ เดินตามบนคัน (เจ้าของสั่ง 2026-12-28) */
        const q = dogCrest(DOG.ang), rad = Math.max(8, Math.hypot(q[0], q[1])), a = Math.atan2(bt.z, bt.x), d = Math.atan2(Math.sin(a - DOG.ang), Math.cos(a - DOG.ang));
        if (Math.abs(d) * rad > 2.5) { DOG.ang += Math.sign(d) * Math.min(Math.abs(d), 1.4 * dtReal / rad); DOG.step += dtReal; pose = (Math.floor(DOG.step / 0.26) % 2) ? 'walk' : 'stand'; } else pose = 'stand';
        DOG.st = 'stand'; DOG.left = 4;
      }
      else if (pose === 'walk') { const p = dogCrest(DOG.ang); DOG.ang += DOG.dir * (1.1 / Math.max(8, Math.hypot(p[0], p[1]))) * dt; DOG.step += dt; pose = (Math.floor(DOG.step / 0.28) % 2) ? 'walk' : 'stand'; }
    }
    const p = dogCrest(DOG.ang), y = terrainY(p[0], p[1]) + 0.05;
    /* หันตัวตามทิศที่เดินจริง (เดินออกไปเห็นหลัง เดินเข้าหาเห็นหน้า) ; เปิดเมนูอยู่ = หันมาหาผู้เล่น */
    let want = DOG.yaw; if (held) want = Math.atan2(R.camera.position.x - p[0], R.camera.position.z - p[1]); else if (DOG.pp && Math.hypot(p[0] - DOG.pp[0], p[1] - DOG.pp[1]) > 0.002) want = Math.atan2(p[0] - DOG.pp[0], p[1] - DOG.pp[1]); DOG.pp = p;
    if (atPost && S.entryRoad) want = Math.atan2(S.entryRoad.b.x - p[0], S.entryRoad.b.z - p[1]);   /* หันหน้าไปทางถนนที่แยกลงไป */
    DOG.yaw += Math.atan2(Math.sin(want - DOG.yaw), Math.cos(want - DOG.yaw)) * Math.min(1, dtReal * 6);
    Object.keys(DOG_M).forEach((k) => { DOG.models[k].visible = k === pose; }); DOG.sp.rotation.y = DOG.yaw + DOG_M[pose].off; DOG.sp.position.set(p[0], y, p[1]); DOG.sp.visible = true;
    DOG.icon.visible = !!(info.guard && info.hungry); DOG.icon.position.set(p[0], y + 2.3 + 0.08 * Math.sin(tm * 4), p[1]);
    DOG.hop = Math.max(0, (DOG.hop || 0) - dtReal); const barking = atPost && DOG.hop > 0;
    if (info.guard && info.hungry) {   /* หมาหิว : วงกลมกะพริบรอบตัว ให้หาเจอแม้ตอนมืด (เจ้าของสั่ง 2026-12-29) */
      dogRing(p[0], y, p[1]);
    }
    if (barking) DOG.sp.position.y += Math.abs(Math.sin(DOG.hop * 9)) * 0.12;
    if (barking) dogWoof();
    if (DOG.woof) { if (DOG.woof.parent !== S.scene) S.scene.add(DOG.woof); DOG.woof.visible = barking; DOG.woof.position.set(p[0], y + 3.3, p[1]); }
    if (info.guard && dt > 0 && window.__birdScare && !window.__spectate) { DOG.since += dt; if (DOG.since > 0.5) { DOG.since = 0; window.__birdScare(p[0], p[1], 8); } }
    window.__p3DogPlace();
  }
  /* ===== จอมโจร (เจ้าของสั่ง 2026-12-27) : คลานเข้ามาจากทิศสุ่มรอบบ่อ • ขโมย = ยืนหว่านแห แล้วกลับ • ครั้งแรกมาดูลาดตระเวนเฉยๆ • เดินเวลาเฉพาะตอนเกมเดิน ===== */
  const TH = { on: null, models: {}, fx: [] };
  function thiefLoad(k) {
    const h = new THREE.Group(); h.visible = false;
    new THREE.GLTFLoader().load('/sim-assets/thief-' + k + '.glb', (gl) => { const o = gl.scene; o.scale.setScalar(3); o.updateMatrixWorld(true); const bx = new THREE.Box3().setFromObject(o), c = bx.getCenter(new THREE.Vector3()); o.position.set(-c.x, -bx.min.y, -c.z); o.traverse((m) => { if (m.isMesh && m.material) { m.material.metalness = 0; m.material.roughness = 1; if (m.material.alphaTest) m.material.needsUpdate = true; if (m.material.map) { m.material.emissive = new THREE.Color(0xffffff); m.material.emissiveMap = m.material.map; m.material.emissiveIntensity = 0.22; } } }); h.add(o); });
    return h;
  }
  function thiefEnd() {
    const t = TH.on; if (!t) return; TH.on = null; if (window.__nightSound && window.__nightSound.sneakStop) window.__nightSound.sneakStop(); Object.keys(TH.models).forEach((k) => { TH.models[k].visible = false; }); const b = $('thiefBox'); if (b) b.remove(); if (window.__onThiefGone) window.__onThiefGone(t);
  }
  window.__p3Thief = (steal) => {
    if (TH.on || !open || !S || !S.scene || !THREE.GLTFLoader) return false;
    if (!TH.models.crawl) { TH.models.crawl = thiefLoad('b'); TH.models.cast = thiefLoad('a'); TH.models.prone = thiefLoad('c'); }
    const a = Math.random() * Math.PI * 2, keep = DOG.off; DOG.off = 0; const e = dogCrest(a); DOG.off = keep; const r = Math.hypot(e[0], e[1]) || 1;
    TH.on = { a, steal: !!steal, phase: 'in', k: 0, s: [e[0] + e[0] / r * 14, e[1] + e[1] / r * 14], e, x: 0, z: 0, fled: '', last: 0, nextAlert: performance.now() + 15000 };
    if (window.__nightSound && window.__nightSound.sneak) window.__nightSound.sneak();
    if (window.__onThiefCome) window.__onThiefCome();
    return true;
  };
  window.__p3ThiefPos = () => (TH.on && TH.on.phase !== 'flee' ? { x: TH.on.x, z: TH.on.z, a: TH.on.a } : null);
  window.__p3ThiefFlee = (by) => { const t = TH.on; if (!t || t.phase === 'flee') return false; t.fled = by; t.k = Math.hypot(t.x - t.s[0], t.z - t.s[1]) / Math.max(0.1, Math.hypot(t.e[0] - t.s[0], t.e[1] - t.s[1])); t.phase = 'flee'; if (window.__nightSound && window.__nightSound.sneakStop) window.__nightSound.sneakStop(); const b = $('thiefBox'); if (b) b.remove(); return true; };
  /* น้ำกระเพื่อมตอนแหลงน้ำ (แบบเดียวกับตอนปล่อยลูกกุ้ง) : วงคลื่นขยายออก + หยดน้ำกระเซ็นรอบวง */
  function thiefSplashSpot(t) {
    const yw = -MAXD + ((S.cfg && S.cfg.water) || 0); if (!(S.cfg && S.cfg.water > 0.05)) return null; const r = Math.hypot(t.e[0], t.e[1]) || 1;
    for (let d = 1; d < r; d += 0.5) { const x = t.e[0] - t.e[0] / r * d, z = t.e[1] - t.e[1] / r * d; if (terrainY(x, z) < yw - 0.1) return { x: x - t.e[0] / r * 2, z: z - t.e[1] / r * 2, y: yw }; }
    return null;
  }
  function thiefRipple(p, delay) { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 6, 40), new THREE.MeshBasicMaterial({ color: 0xdff8ff, transparent: true, opacity: 0.9 })); m.rotation.x = Math.PI / 2; m.position.set(p.x, p.y + 0.12, p.z); S.scene.add(m); TH.fx.push({ m, t0: performance.now() + delay, ring: true }); }
  function thiefSplash(p) {
    [0, 280, 560].forEach((d) => thiefRipple(p, d));
    const g = new THREE.SphereGeometry(0.09, 6, 5); for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, m = new THREE.Mesh(g.clone(), new THREE.MeshBasicMaterial({ color: 0xeffcff, transparent: true })); S.scene.add(m); TH.fx.push({ m, t0: performance.now(), x: p.x + Math.cos(a) * 1.6, y: p.y, z: p.z + Math.sin(a) * 1.6, a, up: 0.6 + Math.random() * 0.9 }); }
  }
  function thiefFx() {
    const now = performance.now(); for (let i = TH.fx.length - 1; i >= 0; i--) {
      const f = TH.fx[i], a = (now - f.t0) / (f.ring ? 2200 : 800); if (a < 0) { f.m.visible = false; continue; }
      if (a >= 1) { if (f.m.parent) f.m.parent.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); TH.fx.splice(i, 1); continue; }
      f.m.visible = true; f.m.material.opacity = 0.9 * (1 - a);
      if (f.ring) { const k = 1 + a * 3.5; f.m.scale.set(k, k, k); } else f.m.position.set(f.x + Math.cos(f.a) * a * 0.9, f.y + Math.sin(a * Math.PI) * f.up, f.z + Math.sin(f.a) * a * 0.9);
    }
  }
  function thiefFrame() {   /* โจรเดินตามเวลาจริง แม้เวลาในเกมหยุดอยู่ */
    thiefFx(); const t = TH.on; if (!t) return; const now = performance.now(), dt = Math.min(0.5, (now - (t.last || now)) / 1000); t.last = now;
    if (t.phase !== 'flee' && !t.beat && (t.steal ? t.phase === 'act' && t.wait <= 11 : now > t.nextAlert)) { t.beat = true; if (window.__nightSound && window.__nightSound.sneak) window.__nightSound.sneak('heart'); }   /* เสียงที่ 2 = หัวใจเต้น: ตอนหว่านแห ; ถ้าแค่มาดู = 15 วิหลังมา */
    const L = Math.max(0.1, Math.hypot(t.e[0] - t.s[0], t.e[1] - t.s[1]));
    if (t.phase === 'in') { t.k += dt * 0.5 / L; if (t.k >= 1) { t.k = 1; t.phase = 'act'; t.wait = t.steal ? 15 : 12; } }
    else if (t.phase === 'act') { t.wait -= dt; if (t.wait <= 0) { t.phase = 'out'; if (t.steal && window.__onThiefSteal) window.__onThiefSteal(); } }
    else { t.k -= dt * (t.phase === 'flee' ? 5 : 0.8) / L; if (t.k <= 0) { thiefEnd(); return; } }
    t.x = t.s[0] + (t.e[0] - t.s[0]) * t.k; t.z = t.s[1] + (t.e[1] - t.s[1]) * t.k;
    const cast = t.phase === 'act' && t.steal && t.wait <= 11, prone = t.phase === 'out' || (t.phase === 'act' && !cast), pose = cast ? 'cast' : prone ? 'prone' : 'crawl', m = TH.models[pose]; Object.keys(TH.models).forEach((k) => { if (k !== pose) TH.models[k].visible = false; });   /* หมอบซุ่ม = ตอนดูลาดตระเวน/ก่อนหว่านแห 4 วิ และตอนคลานกลับ */ if (m.parent !== S.scene) S.scene.add(m);
    const back = t.phase === 'out' || t.phase === 'flee', dx = back ? t.s[0] - t.e[0] : t.e[0] - t.s[0], dz = back ? t.s[1] - t.e[1] : t.e[1] - t.s[1];
    if (cast && now > (t.splashAt || 0)) { const sp = thiefSplashSpot(t); if (sp) { if (!t.splashAt) thiefSplash(sp); else thiefRipple(sp, 0); } t.splashAt = now + (t.splashAt ? 900 : 1500); }
    m.visible = true; m.rotation.y = Math.atan2(dx, dz) + (cast ? -Math.PI / 2 : 0); m.position.set(t.x, Math.max(-0.2, terrainY(t.x, t.z)) + (cast ? 0 : Math.abs(Math.sin(t.k * L * 3)) * 0.08), t.z);
  }
  function thiefHit(e) {
    const t = TH.on; if (!t || t.phase === 'flee') return false; const nd = ptrNdc(e), v = new THREE.Vector3(t.x, Math.max(-0.2, terrainY(t.x, t.z)) + 1.0, t.z); v.project(R.camera); if (v.z > 1) return false;
    return Math.hypot((v.x - nd.x) * cv.clientWidth / 2, (v.y - nd.y) * cv.clientHeight / 2) < (e.pointerType === 'mouse' ? 40 : 60);
  }
  /* หมาที่ฝึกไล่โจร : 20% เห็นเฉพาะตอนโจรอยู่ใกล้ ; ยิ่งฝึกยิ่งได้ยินไกล ; 100% รู้ทิศทันทีแล้ววิ่งไป */
  const HUNT_R = [0, 5, 8, 11, 13, 16, 19, 23, 27, 40, 1e9];   /* ระดับ 0–10 = ฝึก 0–100% ขั้นละ 10% */
  function dogHunt(info) {
    const th = window.__p3ThiefPos(); if (!th) DOG.cmd = false;   /* ผู้เล่นสั่งให้ไป = ไปได้แม้ยังไม่ได้ฝึก และรู้ตำแหน่งโจรแล้ว */
    const lv = info.guard && !info.hungry ? (DOG.cmd ? Math.max(1, info.chase || 0) : info.chase || 0) : 0;
    if (!th || !lv) { if (!DOG.hp) return false; }
    const now = performance.now(), dt = Math.min(0.5, (now - (DOG.hpT || now)) / 1000); DOG.hpT = now;
    if (!DOG.hp) { const p = DOG.jp ? [DOG.jp.x, DOG.jp.z] : dogCrest(DOG.ang); if (!DOG.cmd && Math.hypot(th.x - p[0], th.z - p[1]) > HUNT_R[lv]) return false; DOG.hp = [p[0], p[1]]; if (window.__nightSound && window.__nightSound.guardBark) window.__nightSound.guardBark(); }
    let gx, gz; const back = !th || !lv;
    if (back) { const p = dogCrest(DOG.ang); gx = p[0]; gz = p[1]; }
    else { const d = Math.atan2(Math.sin(th.a - DOG.ang), Math.cos(th.a - DOG.ang)), p = dogCrest(DOG.ang), rad = Math.max(8, Math.hypot(p[0], p[1])), sp = 5 + lv / 2;
      if (Math.abs(d) * rad > 2) { DOG.ang += Math.sign(d) * Math.min(Math.abs(d), sp * dt / rad); const q = dogCrest(DOG.ang); gx = q[0]; gz = q[1]; DOG.hp = [gx, gz]; } else { gx = th.x; gz = th.z; } }
    const dx = gx - DOG.hp[0], dz = gz - DOG.hp[1], dist = Math.hypot(dx, dz), step = Math.min(dist, (5 + lv / 2) * dt);
    let blocked = false;
    if (dist > 0.01) { const nx = DOG.hp[0] + dx / dist * step, nz = DOG.hp[1] + dz / dist * step; if (dogDry(nx, nz)) { DOG.hp[0] = nx; DOG.hp[1] = nz; } else if (back) { DOG.hp = null; return false; } else blocked = true; DOG.yaw = Math.atan2(dx, dz); }
    else if (!back) { const q = dogCrest(DOG.ang), qx = q[0] - (DOG.pp ? DOG.pp[0] : q[0]), qz = q[1] - (DOG.pp ? DOG.pp[1] : q[1]); if (Math.hypot(qx, qz) > 0.002) DOG.yaw = Math.atan2(qx, qz); DOG.pp = q; }
    DOG.step += dt * 2; const pose = (Math.floor(DOG.step / 0.18) % 2) ? 'walk' : 'stand', y = Math.max(-0.2, terrainY(DOG.hp[0], DOG.hp[1])) + 0.05;
    Object.keys(DOG_M).forEach((k) => { DOG.models[k].visible = k === pose; }); DOG.sp.rotation.y = DOG.yaw + DOG_M[pose].off; DOG.sp.position.set(DOG.hp[0], y, DOG.hp[1]); DOG.sp.visible = true; DOG.icon.visible = false; window.__p3DogPlace();
    if (!back && Math.hypot(th.x - DOG.hp[0], th.z - DOG.hp[1]) < (blocked ? 8 : 2.2)) { if (window.__nightSound && window.__nightSound.guardBark) window.__nightSound.guardBark(); if (window.__p3ThiefFlee('dog') && window.__onThiefDog) window.__onThiefDog(); }
    if (back && dist < 0.3) DOG.hp = null;
    return true;
  }
  /* หมาวิ่งไล่นกกาน้ำที่ขอบบ่อ (เจ้าของสั่ง 2026-12-28) : รัศมีตามระดับฝึกไล่นก ; 100% เห็นทั้งบ่อ ; หมาจร/หมาหิว เฉยๆ */
  const BIRD_R = [8, 9, 10, 12, 14, 17, 20, 24, 28, 40, 1e9];
  function dogBird(info, dt) {
    if (DOG.bpWait > 0) DOG.bpWait -= dt;
    const can = info.guard && !info.hungry && !window.__spectate && window.__p3BankBird && !(DOG.bpWait > 0), from = DOG.bp || (can ? dogCrest(DOG.ang) : null);
    const bird = can ? window.__p3BankBird(from[0], from[1], BIRD_R[info.bird || 0] + (DOG.bp ? 10 : 0)) : null;
    if (!bird && !DOG.bp) return false;
    if (!DOG.bp) { DOG.bp = dogCrest(DOG.ang); if (window.__nightSound && window.__nightSound.guardBark) window.__nightSound.guardBark(); }
    let gx, gz; const sp = 6 + (info.bird || 0) / 2;
    if (!bird) { const q = dogCrest(DOG.ang); gx = q[0]; gz = q[1]; }
    else { const p = dogCrest(DOG.ang), rad = Math.max(8, Math.hypot(p[0], p[1])), a = Math.atan2(bird.z, bird.x), d = Math.atan2(Math.sin(a - DOG.ang), Math.cos(a - DOG.ang));
      if (Math.abs(d) * rad > 3) { DOG.ang += Math.sign(d) * Math.min(Math.abs(d), sp * dt / rad); const q = dogCrest(DOG.ang); gx = q[0]; gz = q[1]; if (Math.hypot(gx - DOG.bp[0], gz - DOG.bp[1]) > 0.002) DOG.yaw = Math.atan2(gx - DOG.bp[0], gz - DOG.bp[1]);   /* หันหน้าตามทิศที่วิ่งเลียบคัน */ DOG.bp = [gx, gz]; } else { gx = bird.x; gz = bird.z; } }
    const dx = gx - DOG.bp[0], dz = gz - DOG.bp[1], dist = Math.hypot(dx, dz), step = Math.min(dist, sp * dt); let blocked = false;
    if (dist > 0.01) { const nx = DOG.bp[0] + dx / dist * step, nz = DOG.bp[1] + dz / dist * step; if (dogDry(nx, nz)) { DOG.bp[0] = nx; DOG.bp[1] = nz; DOG.yaw = Math.atan2(dx, dz); } else blocked = true; }
    if (bird && dt > 0 && Math.hypot(bird.x - DOG.bp[0], bird.z - DOG.bp[1]) < (blocked ? 9 : 4)) { window.__birdScare(DOG.bp[0], DOG.bp[1], 10); if (window.__nightSound && window.__nightSound.guardBark) window.__nightSound.guardBark(); }
    else if (bird && blocked) { DOG.bpWait = 12; }   /* นกอยู่ฝั่งน้ำ ไปไม่ถึง : เลิกก่อน */
    if (!bird && (dist < 0.3 || blocked)) { DOG.bp = null; return false; }
    DOG.step += dt * 2; const pose = (Math.floor(DOG.step / 0.18) % 2) ? 'walk' : 'stand', y = Math.max(-0.2, terrainY(DOG.bp[0], DOG.bp[1])) + 0.05;
    Object.keys(DOG_M).forEach((k) => { DOG.models[k].visible = k === pose; }); DOG.sp.rotation.y = DOG.yaw + DOG_M[pose].off; DOG.sp.position.set(DOG.bp[0], y, DOG.bp[1]); DOG.sp.visible = true; DOG.icon.visible = false; if (DOG.woof) DOG.woof.visible = false; window.__p3DogPlace();
    return true;
  }
  function dogHit(e) {   /* แตะใกล้ตัวหมา ; หมาหิว (มีวงเหลือง) = แตะตรงไหนในวงก็ติด แม้มองจากด้านบน (เจ้าของแจ้ง 2026-12-29) */
    if (!DOG.sp || !DOG.sp.visible || DOG.run > 0) return false; const nd = ptrNdc(e), w = cv.clientWidth / 2, h = cv.clientHeight / 2, hungry = !!(DOG.hring && DOG.hring.visible);
    const lim = e.pointerType === 'mouse' ? (hungry ? 70 : 40) : (hungry ? 110 : 60);
    return [0, 1.0, 2.3].some((up) => { if (up > 1 && !hungry) return false; const v = DOG.sp.position.clone(); v.y += up; v.project(R.camera); return v.z <= 1 && Math.hypot((v.x - nd.x) * w, (v.y - nd.y) * h) < lim; });
  }
  function frame(t) { if (S && S.group) p2Water();
    if (!open) return; raf = requestAnimationFrame(frame); if (window.__kbOpen) { kbSkip = !kbSkip; if (kbSkip) return; }   /* แป้นพิมพ์ในเกมเปิดอยู่: วาดภาพ 3 มิติเว้นเฟรม ให้การกดแป้นตอบสนองไวขึ้น */
    _pf0 = performance.now();
    const _gap = frameT ? t - frameT : 0; frameT = t;
    // ปรับความละเอียดภาพอัตโนมัติ (2026-12-07): ภาพค้างที่เจอส่วนใหญ่เป็นการรอการ์ดจอวาด (วาดฝั่งโค้ดเร็ว แต่เฟรมห่าง 130–400 ms) → ถ้าเฉลี่ยเฟรมห่างเกิน ~45 ms ต่อเนื่อง ลดความละเอียดลงทีละ 20% (ต่ำสุด 0.5×) ภาพหยาบลงนิดแต่ลื่นขึ้น และจำค่าไว้ใช้ครั้งหน้า
    if (_gap > 0 && _gap < 2000 && document.visibilityState === 'visible') adaptEma = adaptEma ? adaptEma * 0.92 + Math.min(_gap, 400) * 0.08 : _gap;
    if (!adaptT) adaptT = t; else if (t - adaptT > 2500) { adaptT = t; const cur = R.renderer.getPixelRatio(); adaptBad = qMode === 'auto' && adaptEma > 45 ? adaptBad + 1 : 0;   // ปรับอัตโนมัติเฉพาะโหมด "อัตโนมัติ"
        // ต้องช้าต่อเนื่อง 2 ครั้งติด (≈5 วินาที) ถึงลด — กระตุกครั้งเดียว (เช่น ตอนโหลดกุ้ง) ไม่นับ
      if (adaptBad >= 2 && cur > 0.55) { adaptBad = 0; const np = Math.max(0.5, +(cur * 0.8).toFixed(2)); R.renderer.setPixelRatio(np); resize(); adaptEma = 0; try { localStorage.setItem('p3pr', JSON.stringify({ v: np, t: Date.now() })); } catch (e) { /* ข้าม */ } } }
    const c = R.camera, time = t / 1000; syncZoom(); try { harvestVis(); bldTick(); if (S && S.shedSign) S.shedSign(); driveTick(); pumpFxTick(); hvFxTick(); hvDriveTick(); ftTick(); headTick(); lampTick(); } catch (e) { /* ข้าม */ }
    const dtR0 = Math.min(0.05, Math.max(0, time - (lastFt || time))); lastFt = time; const run = ((window.__pond3dCfg || {}).speed || 0) > 0; if (run) ptime += dtR0; const dtRun = run ? dtR0 : 0; syncTrucks(dtR0); try { thiefFrame(); dogFrame(dtR0, dtR0, time);   /* หมาทำกิจกรรมเองแม้เวลาในเกมหยุด เหมือนนกและโจร */ } catch (e) { /* ข้าม */ }
    if (time - lastChk > 0.3) {   // ระดับน้ำ/การสูบเปลี่ยน → สร้างเฉพาะส่วนน้ำใหม่ (ถ้าขนาดบ่อ/กุ้งเปลี่ยนค่อยสร้างทั้งฉาก)
      lastChk = time; const nc = getCfg();
      if (keyOf(nc) !== staticKey) { buildStatic(nc); setMode(btnKey); }
      else if (window.__p3Harvest && S.waterMesh && nc.water > 0.12 && eqSig(nc) === S.eqSigStr && (Math.abs(nc.water - S.builtWater) < 0.2 || performance.now() - S.builtAt < 4000)) { if (nc.water !== S.cfg.water) { S.waterMesh.scale.y = nc.water / S.builtWater; S.cfg.water = nc.water; } }   // สูบน้ำจับกุ้ง: น้ำลดแค่ย่อแผ่นน้ำ สร้างฉากใหม่เมื่อต่างกันมาก (กันกระตุก)
      else if (Math.abs(nc.water - S.cfg.water) > 0.004 || nc.pumping !== S.cfg.pumping || Math.abs(nc.resLevel - S.cfg.resLevel) > 0.004 || nc.pumpingRes !== S.cfg.pumpingRes || nc.draining !== S.cfg.draining || Math.abs(nc.wasteLevel - S.cfg.wasteLevel) > 0.004 || eqSig(nc) !== S.eqSigStr || nc.p2Eq !== S.cfg.p2Eq) { buildWater(nc); try { lampTick(); } catch (e) { /* ข้าม */ } $('p3Note').textContent = NOTES[mode] + (S.hasWater ? '' : ' • (บ่อยังไม่มีน้ำ — ต้องสูบน้ำเข้าก่อน)'); }   // lampTick หลังสร้างใหม่: ไฟไม่กะพริบดับ
    }
    if (window.PondWater) S.waterMats.forEach((m) => { if (m.uniforms) PondWater.update(m, time); });
    if (S.waterMat && S.waterMat.uniforms && S.waterMat.uniforms.uColor && window.__pondWaterRGB) { const w = window.__pondWaterRGB; S.waterMat.uniforms.uColor.value.setRGB((42 + (w[0] - 42) * 0.85) / 255, (160 + (w[1] - 160) * 0.85) / 255, (216 + (w[2] - 216) * 0.85) / 255); }   // สีน้ำตามแพลงก์ตอน/ตะกอน
    { const m = S.p2Mesh && S.p2Mesh.material, w = (window.__pond3dCfg || {}).p2Rgb; if (m && m.uniforms && m.uniforms.uColor && w) m.uniforms.uColor.value.setRGB((42 + (w[0] - 42) * 0.85) / 255, (160 + (w[1] - 160) * 0.85) / 255, (216 + (w[2] - 216) * 0.85) / 255); }   /* สีน้ำของบ่อที่พัก ตามแพลงก์ตอน/ตะกอนของบ่อนั้น */
    S.pipeMats.forEach((p) => { p.mat.uniforms.uTime.value = ptime; p.mat.uniforms.uOn.value = p.key === 'rel:C' ? ((((window.__pond3dCfg || {}).tankView || {}).valve) ? 1 : 0) : p.key === 'rel:M' ? ((((window.__pond3dCfg || {}).ptankView || {}).valve) ? 1 : 0) : p.key === 'relR:C' ? ((((window.__pond3dCfg || {}).tankViewR || {}).valve) ? 1 : 0) : p.key === 'relR:M' ? ((((window.__pond3dCfg || {}).ptankViewR || {}).valve) ? 1 : 0) : String(p.key).indexOf('eq:') === 0 ? ((S.cfg.equip || []).concat(S.cfg.p2Eq || []).some((q) => 'eq:' + q.id === p.key && q.on) ? 1 : 0) : (p.key === 'intake' ? S.cfg.pumpingRes : (p.key === 'transfer' ? S.cfg.pumping : S.cfg.draining)) ? 1 : 0; });
    if (R.tex && R.tex['tex-water.jpg']) { const wt = R.tex['tex-water.jpg']; wt.offset.x = (time * 0.012) % 1; wt.offset.y = (time * 0.007) % 1; }
    S.wheels.forEach((w) => { const q = w.userData.eq, rpm = [40, 60, 80, 100, 120].indexOf(Number(q && q.rpm)) >= 0 ? Number(q.rpm) : 60; w.rotation[w.userData.axis || 'x'] += dtRun * rpm * Math.PI / 30; });   // หมุนตามรอบ/นาทีจริง (rpm × 2π/60 เรเดียน/วินาที)
    (S.feedInd || []).forEach((q) => {
      const e = q.e, cyc = (e.cast || 6) + (e.rest || 180), casting = e.on && ((e.ph || 0) % cyc) < (e.cast || 6);
      q.lOff.visible = !e.on; q.gr.visible = !!e.on && !casting; q.lOn.visible = casting && (Math.floor(ptime * 4) % 2 === 0);
      q.cd.visible = !!e.on && !casting;
      if (q.cd.visible) {   // เวลาที่เหลือก่อนรอบหว่านถัดไป (นับถอยหลังตามเวลาเกม)
        const left = Math.max(0, Math.ceil(cyc - ((e.ph || 0) % cyc))), txt = left >= 60 ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') + ' น.' : left + ' วิ';
        if (txt !== q.last) { q.last = txt; const g3 = q.cc.getContext('2d'); g3.setTransform(2, 0, 0, 2, 0, 0); g3.clearRect(0, 0, 160, 44); g3.fillStyle = 'rgba(11,15,30,.4)'; g3.beginPath(); g3.rect ? g3.rect(58, 6, 98, 32) : 0; g3.fill(); g3.strokeStyle = '#3b4766'; g3.lineWidth = 2; g3.strokeRect(58, 6, 98, 32); g3.fillStyle = '#ffd24a'; g3.font = 'bold 22px sans-serif'; g3.textAlign = 'left'; g3.fillText(txt, 66, 30); q.ctx2.needsUpdate = true; }
      }
    });
    const drawLbl = (lb, lines, warn, bar, bar2) => {
      if (lb === S.tankLbl || lb === S.ptankLbl || lb === S.tankLblR || lb === S.ptankLblR) { lines = []; bar = bar2 = null; warn = false; }   // ซ่อนป้ายเหนือถังปูน/จุลินทรีย์ (เจ้าของสั่ง 2026-12-20) ; ฟันเฟืองเตือนปั๊มยังอยู่   // ป้ายหลายบรรทัดเหนือถัง + แถบระดับน้ำ (ย่อตัวอักษรอัตโนมัติไม่ให้ล้นกรอบ)
      const key = lines.join('|') + (warn ? '!' : '') + (bar ? '|' + Math.round(bar.frac * 200) + bar.text : '') + (bar2 ? '|' + Math.round(bar2.frac * 200) + bar2.text : ''); if (key === lb.last) return; lb.last = key; const g = lb.c.getContext('2d'), W = lb.c.width, H = lb.c.height; g.clearRect(0, 0, W, H);
      if (!lines.length) { lb.tx.needsUpdate = true; return; }
      g.fillStyle = 'rgba(11,15,30,.4)'; g.fillRect(3, 3, W - 6, H - 6); g.strokeStyle = warn ? '#ff9a3c' : '#3b4766'; g.lineWidth = 3; g.strokeRect(3, 3, W - 6, H - 6);
      g.textAlign = 'center';
      lines.forEach((ln, i) => { let px = i === 0 ? 22 : 20; const wt = i === 0 ? 'bold ' : ''; g.font = wt + px + 'px sans-serif'; while (g.measureText(ln).width > W - 24 && px > 11) { px -= 1; g.font = wt + px + 'px sans-serif'; } g.fillStyle = i === 0 ? (warn ? '#ffb454' : '#7fe3ff') : '#e8eefc'; g.fillText(ln, W / 2, 27 + i * 25); });
      if (bar) {   // แถบระดับน้ำในถัง
        const x0 = 14, y0 = H - 31, w0 = W - 28, h0 = 20; g.fillStyle = '#27345c'; g.fillRect(x0, y0, w0, h0); g.fillStyle = bar.color || '#22d3ee'; g.fillRect(x0, y0, w0 * Math.max(0, Math.min(1, bar.frac)), h0); g.strokeStyle = '#3b4766'; g.lineWidth = 2; g.strokeRect(x0, y0, w0, h0);
        g.font = 'bold 16px sans-serif'; g.fillStyle = '#ffffff'; g.fillText(bar.text, W / 2, y0 + 15);
      }
      if (bar2) {   // แถบที่ 2 (ตะกอน/เนื้อปูนที่ยังไม่ละลาย) วางเหนือแถบน้ำ
        const x0 = 14, y0 = H - 58, w0 = W - 28, h0 = 20; g.fillStyle = '#27345c'; g.fillRect(x0, y0, w0, h0); g.fillStyle = bar2.color || '#e8e2d0'; g.fillRect(x0, y0, w0 * Math.max(0, Math.min(1, bar2.frac)), h0); g.strokeStyle = '#3b4766'; g.lineWidth = 2; g.strokeRect(x0, y0, w0, h0);
        g.font = 'bold 16px sans-serif'; g.fillStyle = '#ffffff'; g.fillText(bar2.text, W / 2, y0 + 15);
      }
      lb.tx.needsUpdate = true;
    };
    const fmtE = (n) => (n >= 1e3 ? (n / Math.pow(10, Math.floor(Math.log10(n)))).toFixed(1) + 'e' + Math.floor(Math.log10(n)) : String(Math.round(n)));
    (S.relLbls || []).forEach((lb) => {
      const pc = window.__pond3dCfg || {}, pa = window.__p3PlumeAt ? window.__p3PlumeAt(lb.r.x, lb.r.z) : null; let txt = '';
      if (pa && lb.kind === '__relC' && pa.alk * 50000 > 2 && pc.wqBase && window.__wqPH) { const b = pc.wqBase; txt = 'pH Mix ' + window.__wqPH(b.alk + pa.alk, b.ct + pa.ct, b.sal + pa.sal).toFixed(1); }
      else if (pa && lb.kind === '__relM' && pa.mic > 20) txt = 'เชื้อ ' + fmtE(pa.mic) + '/มล.';
      if (txt !== lb.last) { lb.last = txt; const g6 = lb.cv.getContext('2d'); g6.clearRect(0, 0, 190, 50); if (txt) { g6.fillStyle = 'rgba(11,15,30,.4)'; g6.fillRect(3, 5, 184, 40); g6.strokeStyle = lb.kind === '__relC' ? '#3ab8ff' : '#ff8a1f'; g6.lineWidth = 2; g6.strokeRect(3, 5, 184, 40); g6.fillStyle = '#e8eefc'; g6.font = 'bold 20px sans-serif'; g6.textAlign = 'center'; g6.fillText(txt, 95, 32); } lb.tx.needsUpdate = true; lb.sp.visible = !!txt; }
    });
    if (S.ptankLbl) {   // ป้ายถังหมักจุลินทรีย์ + ฟันเฟืองเมื่อปั๊ม/ลมทำงาน
      const pv = (window.__pond3dCfg || {}).ptankView, on = !!(pv && (pv.vol > 1 || pv.pump || pv.aer || pv.n > 0)), run = !!(pv && (pv.pump || pv.aer));
      drawLbl(S.ptankLbl, on ? [(pv.status || 'ว่าง') + (pv.valve ? ' 🚰' : ''), 'เชื้อ ' + (pv.n >= 1 ? fmtE(pv.n) : '0') + ' /มล.  น้ำตาล ' + pv.sugar.toFixed(1) + ' ก./ล.'] : [], on && /⚠/.test(pv.status || ''), on ? { frac: pv.vol / 300, text: 'น้ำ ' + Math.round(pv.vol) + ' / 300 ล.' } : null);
      if (S.ptankGear) S.ptankGear.visible = run;
    }
    if (S.tankLbl) {   // ป้ายถังผสมปูน/สารเคมี + ฟันเฟืองเมื่อปั๊มทำงาน (กันลืมปิดปั๊ม)
      const tv = (window.__pond3dCfg || {}).tankView, on = !!(tv && (tv.vol > 1 || tv.pump || tv.status || tv.solid > 0.05));
      drawLbl(S.tankLbl, on ? [(tv.status || 'ว่าง') + (tv.valve ? ' 🚰' : ''), 'วัสดุยังไม่ละลาย ' + tv.solid.toFixed(1) + ' กก. • ละลายแล้ว ' + tv.diss.toFixed(1), tv.ph ? 'pH ' + tv.ph.toFixed(2) + '   ด่าง ' + Math.round(tv.alk).toLocaleString('en-US') : 'ยังไม่มีน้ำในถัง', tv.ph ? 'Ca ' + Math.round(tv.ca) + '  Mg ' + Math.round(tv.mg) + '  เค็ม ' + tv.sal.toFixed(1) : 'น้ำ ' + Math.round(tv.vol) + '/5000 ล.'] : [], on && /⚠/.test(tv.status || ''), on ? { frac: tv.vol / 5000, text: 'น้ำ ' + Math.round(tv.vol).toLocaleString('en-US') + ' / 5,000 ล.' } : null, on ? { frac: tv.solid / 100, color: '#d8cfae', text: 'ตะกอนปูน ' + tv.solid.toFixed(1) + ' / 100 กก.' } : null);
      if (S.tankGear) S.tankGear.visible = !!(tv && tv.pump);
    }
    // ป้ายถังของบ่อพัก (ถังลงปูน/ถังลงจุลินทรีย์)
    if (S.ptankLblR) {   // ป้ายถังหมักจุลินทรีย์ + ฟันเฟืองเมื่อปั๊ม/ลมทำงาน
      const pv = (window.__pond3dCfg || {}).ptankViewR, on = !!(pv && (pv.vol > 1 || pv.pump || pv.aer || pv.n > 0)), run = !!(pv && (pv.pump || pv.aer));
      drawLbl(S.ptankLblR, on ? [(pv.status || 'ว่าง') + (pv.valve ? ' 🚰' : ''), 'เชื้อ ' + (pv.n >= 1 ? fmtE(pv.n) : '0') + ' /มล.  น้ำตาล ' + pv.sugar.toFixed(1) + ' ก./ล.'] : [], on && /⚠/.test(pv.status || ''), on ? { frac: pv.vol / 300, text: 'น้ำ ' + Math.round(pv.vol) + ' / 300 ล.' } : null);
      if (S.ptankGearR) S.ptankGearR.visible = run;
    }
    if (S.tankLblR) {   // ป้ายถังผสมปูน/สารเคมี + ฟันเฟืองเมื่อปั๊มทำงาน (กันลืมปิดปั๊ม)
      const tv = (window.__pond3dCfg || {}).tankViewR, on = !!(tv && (tv.vol > 1 || tv.pump || tv.status || tv.solid > 0.05));
      drawLbl(S.tankLblR, on ? [(tv.status || 'ว่าง') + (tv.valve ? ' 🚰' : ''), 'วัสดุยังไม่ละลาย ' + tv.solid.toFixed(1) + ' กก. • ละลายแล้ว ' + tv.diss.toFixed(1), tv.ph ? 'pH ' + tv.ph.toFixed(2) + '   ด่าง ' + Math.round(tv.alk).toLocaleString('en-US') : 'ยังไม่มีน้ำในถัง', tv.ph ? 'Ca ' + Math.round(tv.ca) + '  Mg ' + Math.round(tv.mg) + '  เค็ม ' + tv.sal.toFixed(1) : 'น้ำ ' + Math.round(tv.vol) + '/5000 ล.'] : [], on && /⚠/.test(tv.status || ''), on ? { frac: tv.vol / 5000, text: 'น้ำ ' + Math.round(tv.vol).toLocaleString('en-US') + ' / 5,000 ล.' } : null, on ? { frac: tv.solid / 100, color: '#d8cfae', text: 'ตะกอนปูน ' + tv.solid.toFixed(1) + ' / 100 กก.' } : null);
      if (S.tankGearR) S.tankGearR.visible = !!(tv && tv.pump);
    }
    syncGuide();
    { const pc = window.__pond3dCfg || {}; if (S.pumpGearC) S.pumpGearC.visible = !!pc.pumpingRes; if (S.pumpGearR) S.pumpGearR.visible = !!pc.pumping; if (S.pumpGearO) S.pumpGearO.visible = !!pc.pumpingOut; }   // ฟันเฟืองโรงสูบน้ำหมุนตอนสูบ (หมุนโดยรายการ S.gears)
    (S.feedBars || []).forEach((b) => {
      const lv = Math.max(0, Number(b.e.tank) || 0), key = Math.round(lv * 5); if (key === b.last) return; b.last = key; const g2 = b.c.getContext('2d'), W = b.c.width / 2, H = b.c.height / 2, fr = Math.min(1, lv / 75); g2.setTransform(2, 0, 0, 2, 0, 0);
      g2.clearRect(0, 0, W, H); g2.fillStyle = 'rgba(11,15,30,.4)'; g2.beginPath(); g2.roundRect ? g2.roundRect(2, 2, W - 4, H - 4, 12) : g2.rect(2, 2, W - 4, H - 4); g2.fill(); g2.lineWidth = 2; g2.strokeStyle = '#3b4766'; g2.stroke();
      g2.fillStyle = '#27345c'; g2.fillRect(10, 30, W - 20, 12); g2.fillStyle = fr > 0.4 ? '#22d36b' : fr > 0.15 ? '#fbbf24' : '#ef4444'; g2.fillRect(10, 30, (W - 20) * fr, 12);
      g2.fillStyle = '#e8eefc'; g2.font = 'bold 20px sans-serif'; g2.textAlign = 'center'; g2.fillText('อาหาร ' + lv.toFixed(lv < 10 ? 1 : 0) + ' กก.', W / 2, 24); b.tx.needsUpdate = true;
    });
    { const se = (window.__pond3dCfg || {}).selEq || null; (S.selObjs || []).forEach((o) => { o.visible = o.userData.always || o.userData.id === se; if (o.userData.blink && o.visible) { const bl = 0.5 + 0.5 * Math.sin(performance.now() / 160); o.material.opacity = 0.15 + 0.85 * bl; o.scale.setScalar(1 + 0.25 * bl); } }); }
    fsFrame(dtRun);
    if (window.__p3FlowMode === 'floor') floorOnlyApply();
    { const dtp = dtRun;
      (S.sprays || []).forEach((sp) => { for (let i = 0; i < sp.N; i++) { sp.age[i] += dtp; if (sp.age[i] < 0) { sp.pos[i * 3 + 1] = -50; continue; } sp.vel[i * 3 + 1] -= 9.8 * dtp; sp.pos[i * 3] += sp.vel[i * 3] * dtp; sp.pos[i * 3 + 1] += sp.vel[i * 3 + 1] * dtp; sp.pos[i * 3 + 2] += sp.vel[i * 3 + 2] * dtp; if (sp.pos[i * 3 + 1] < (sp.yf != null ? sp.yf : sp.y - 0.05)) sp.reset(i, Math.random() * 0.5); } if (sp.e && sp.e.disch) sp.mat.color.setRGB(sp.e.disch.r / 255, sp.e.disch.g / 255, sp.e.disch.b / 255); sp.pts.geometry.attributes.position.needsUpdate = true; });
      (S.feeds || []).forEach((f) => {
        const e = f.e, cyc = (e.cast || 6) + (e.rest || 180), casting = e.on && !(e.link && e.link.ok === false) && ((e._pk ? ptime : e.ph || 0) % cyc) < (e.cast || 6);
        for (let i = 0; i < f.N; i++) {
          if (!casting && f.age[i] <= 0) { f.pos[i * 3 + 1] = -50; continue; }
          if (casting || f.age[i] > 0) f.age[i] += dtRun; if (f.age[i] < 0) { f.pos[i * 3 + 1] = -50; continue; }
          const t = f.age[i] / f.T; if (t >= 1) { f.reset(i, casting ? Math.random() * 0.3 : 99); f.pos[i * 3 + 1] = -50; continue; }
          f.pos[i * 3] = e.x + (f.tl[i * 2] - e.x) * t; f.pos[i * 3 + 2] = e.z + (f.tl[i * 2 + 1] - e.z) * t; f.pos[i * 3 + 1] = f.y0 + (f.yl - f.y0) * t + 4 * 2.4 * t * (1 - t);
        }
        f.pts.geometry.attributes.position.needsUpdate = true;
      });
      if (S.boatObj) {   // เรือ/คนหว่านอาหาร: ตำแหน่งจากสถานะเกม + เม็ดอาหารสาดเป็นโค้งลงน้ำ
        const bo = S.boatObj, bt = (window.__pond3dCfg || {}).boat, on = !!(bt && bt.active && S.hasWater), cast = on && bt.casting;
        bo.bg.visible = on && bt.mode !== 'hand'; bo.hs.visible = on && bt.mode === 'hand';
        const ox = S.hasWater ? window.__oxyWalk : null; bo.os.visible = !!ox; if (ox) bo.os.position.set(ox.x, bo.yw + 1.6, ox.z);
        for (let i = 0; i < 90; i++) {
          if (!ox) { bo.opos[i * 3 + 1] = -50; bo.ost[i] = null; continue; }
          let q = bo.ost[i]; if (!q) q = bo.ost[i] = { age: -Math.random() * 0.9 }; q.age += dtR0; if (q.age < 0) continue;
          if (q.age >= 0.9 || q.x == null) { const a = Math.atan2(-ox.z, -ox.x) + (Math.random() - 0.5) * 2.2, r = 2 + Math.random() * 6; q.x = ox.x; q.z = ox.z; q.tx = ox.x + r * Math.cos(a); q.tz = ox.z + r * Math.sin(a); q.age = 0; }
          const t = q.age / 0.9; bo.opos[i * 3] = q.x + (q.tx - q.x) * t; bo.opos[i * 3 + 2] = q.z + (q.tz - q.z) * t; bo.opos[i * 3 + 1] = bo.yw + 1.3 * (1 - t) + 4 * 1.6 * t * (1 - t);
        }
        bo.opts.geometry.attributes.position.needsUpdate = true;
        if (bo.hs.visible || bo.os.visible) {   // คนหว่านด้วยมือ = รูปโปรไฟล์ของเจ้าของฟาร์มคนนั้น (ผู้เล่นเอง / ตอนชมฟาร์ม = เจ้าของฟาร์ม) ; ไม่มีรูป/โหลดไม่ได้ = ไอคอนหัว+ไหล่เดิม (เจ้าของสั่ง 2026-12-11)
          let url = ''; try { url = (window.__walkerPicUrl && window.__walkerPicUrl()) || ''; } catch (e) { url = ''; }
          if (url !== bo.picUrl) {
            bo.picUrl = url; const g3 = bo.hc.getContext('2d');
            if (!url) { g3.putImageData(bo.hDef, 0, 0); bo.hTex.needsUpdate = true; }
            else { const im = new Image(); im.onload = () => { if (bo.picUrl !== url) return; g3.clearRect(0, 0, 64, 64); g3.save(); g3.beginPath(); g3.arc(32, 32, 28, 0, 7); g3.clip(); g3.drawImage(im, 4, 4, 56, 56); g3.restore(); g3.lineWidth = 4; g3.strokeStyle = '#22d3ee'; g3.beginPath(); g3.arc(32, 32, 29, 0, 7); g3.stroke(); bo.hTex.needsUpdate = true; }; im.onerror = () => { /* ใช้ไอคอนเดิม */ }; im.src = url; }
          }
        }
        if (on) { bo.bg.position.set(bt.x, bo.yw + 0.12, bt.z); bo.bg.rotation.y = -bt.hd - Math.PI / 2; bo.hs.position.set(bt.x, bo.yw + 1.6, bt.z); }
        for (let i = 0; i < bo.N; i++) {
          if (!cast) { bo.pos[i * 3 + 1] = -50; bo.age[i] = -Math.random() * 0.5; continue; }
          bo.age[i] += dtRun; if (bo.age[i] < 0) { bo.pos[i * 3 + 1] = -50; continue; }
          const T = 0.85; if (bo.age[i] >= T || bo.sx[i * 2] === 0 && bo.sx[i * 2 + 1] === 0) {
            const a = bt.hd + (Math.random() - 0.5) * Math.PI, r = (bt.rad || 8) * Math.sqrt(Math.random()); bo.sx[i * 2] = bt.x; bo.sx[i * 2 + 1] = bt.z; bo.tl[i * 2] = bt.x + r * Math.cos(a); bo.tl[i * 2 + 1] = bt.z + r * Math.sin(a); bo.age[i] = 0;
          }
          const t = bo.age[i] / T; bo.pos[i * 3] = bo.sx[i * 2] + (bo.tl[i * 2] - bo.sx[i * 2]) * t; bo.pos[i * 3 + 2] = bo.sx[i * 2 + 1] + (bo.tl[i * 2 + 1] - bo.sx[i * 2 + 1]) * t; bo.pos[i * 3 + 1] = bo.yw + 1.3 * (1 - t) + 4 * 1.8 * t * (1 - t);
        }
        bo.pts.geometry.attributes.position.needsUpdate = true;
      }
      shrU.value = ptime;
      (S.gears || []).forEach((m) => { m.rotation = -ptime * 3; });
      // ไฟสถานะเปิด/ปิด + ฟันเฟืองเหนือเครื่อง: ซูมเข้าใกล้ → ย่อลง (ไม่ให้ใหญ่กลบเครื่อง) ; ไกลเท่าเดิม (2026-12-10)
      if (S.iconScene !== S.scene) { S.iconScene = S.scene; S.iconSp = []; S.scene.traverse((o) => { if (o.isSprite && (o.renderOrder === 30 || o.renderOrder === 41 || o.renderOrder === 45 || o.userData.icon) && o.scale.x <= 2.5) S.iconSp.push({ o, sx: o.scale.x * ((S.gears || []).indexOf(o.material) >= 0 ? 0.8 : 1), sy: o.scale.y * ((S.gears || []).indexOf(o.material) >= 0 ? 0.8 : 1) }); }); }
      S.iconSp.forEach((q) => { const k = 0.7 * Math.max(0.42, Math.min(1, c.position.distanceTo(q.o.position) / 55)); q.o.scale.set(q.sx * k, q.sy * k, 1); });
      (S.flows || []).forEach((f) => { const L = f.pts.length - 1; if (L < 1) return; for (let k = 0; k < f.n; k++) { const u = ((ptime * 4 + k * (L / f.n)) % L), i = Math.floor(u), t = u - i, a = f.pts[i], b = f.pts[Math.min(i + 1, L)]; f.dp[k * 3] = a.x + (b.x - a.x) * t; f.dp[k * 3 + 1] = f.yw; f.dp[k * 3 + 2] = a.z + (b.z - a.z) * t; } f.dots.geometry.attributes.position.needsUpdate = true; }); }
    // เส้นกระแสน้ำ/หยดน้ำวิ่ง/หัวลูกศร (renderOrder 18–20 + ลูกศรเครื่อง): ซ่อนตอนมองระดับสายตา (โหมดเดินรอบบ่อ หรือกล้องเอียงเกือบแนวนอน) — โชว์เฉพาะตอนมองจากด้านบน (เจ้าของสั่ง 2026-12-10)
    { if (S.fvScene !== S.flows) { if (S.fvHid && S.fvObjs) S.fvObjs.forEach((q) => { q.o.visible = q.v; }); S.fvScene = S.flows; S.fvObjs = []; S.fvHid = false; S.scene.traverse((o) => { if ((o.isLine || o.isPoints || o.isMesh) && o.renderOrder >= 18 && o.renderOrder <= 20) S.fvObjs.push({ o, v: true }); }); (S.selObjs || []).forEach((o) => S.fvObjs.push({ o, v: true })); }
      const low = mode === 'explore' || (mode === 'top' && orb.pol > FLOW_HIDE_POL);
      if (low && !S.fvHid) { S.fvHid = true; S.fvObjs.forEach((q) => { q.v = q.o.visible; }); }
      if (low) S.fvObjs.forEach((q) => { q.o.visible = false; }); else if (S.fvHid) { S.fvHid = false; S.fvObjs.forEach((q) => { q.o.visible = q.v; }); } }
    S.fx.forEach((f) => f.update(ptime));
    try { flockFrame(SW, time); flockFrame(GL, time); cormorantFrame(time); chaseFrame(time); } catch (e) { window.__p3Err = e && (e.stack || String(e)); /* นกผิดพลาดห้ามกระทบฉาก — เก็บข้อผิดพลาดไว้ดู */ }
    if (time - lastTod > 0.2) { lastTod = time; todApply(hourNow()); floorOnlyApply(); }
    if (mode === 'top' && orb.dist < zoomMin()) orb.dist = zoomMin();
    if (mode === 'top') { placeOrbit(); if ((orb.pol < FLAT_POL) !== S.flat) applyVisuals(); }
    { const pop = window.__shrimpPop; if (pop && S.sp.length) shrimpSlots(pop, time, dtRun, c); else S.sp.forEach((s) => { s.hide = true; s.a = -1; }); updateFloatPellets(time); }
    updateScum(time, dtRun); updateFoam(time, dtRun); updateAerLod(); try { rainTick(dtR0, time); } catch (e) { /* ข้ามฝน */ }
    try { netFloatTick(time); } catch (e) { window.__p3Err = e && (e.stack || String(e)); }
    if (S.flat && S.decalSets.length) {   // กุ้งภาพวางแบน (มองเกือบตรงลง)
      S.decalSets.forEach((set) => {
        set.ids.forEach((id, k) => { const s = S.sp[id], m = s.ag ? ZERO_MO : mo(id, time), sc = s.hide ? 0.0001 : (s.ag ? s.disp / 1.5 : (s.sc || 1)); const W = hvWet(s.x, s.z, id), px = W ? W[0] : s.x, pz = W ? W[1] : s.z, fy = floorY(px, pz); let py = fy + 0.03 + 0.1 * (s.ag ? s.disp : 0.15) + m.dy + (s.yh || 0); if (W) py = Math.min(py, Math.max(fy + 0.03, W[2] - 0.02)); S.dummy2.position.set(px + (W ? 0 : m.dx), py, pz + (W ? 0 : m.dz)); S.dummy2.rotation.set(0, (s.ag ? -s.r : m.yaw) + Math.PI, 0); S.dummy2.scale.set(sc, sc, sc); S.dummy2.updateMatrix(); set.mesh.setMatrixAt(k, S.dummy2.matrix); if (set.act) set.act.array[k] = s.act || 0; });
        S.dummy2.scale.set(1, 1, 1); if (set.act) set.act.needsUpdate = true;
        set.mesh.instanceMatrix.needsUpdate = true;
      });
    }
    if (S.explSet && S.explSet.visible) {   // กุ้งภาพมุมข้าง หันหากล้องเสมอ (โหมดสำรวจ และโหมดมองรอบบ่อที่เอียงมาก)
      const face = mode === 'explore' ? view.yaw : orb.az, sz = mode === 'explore' ? 1 : Math.max(1, orb.dist / 45);
      for (let i = 0; i < S.sp.length; i++) { const s = S.sp[i], m = s.ag ? ZERO_MO : mo(i, time), se = s.hide ? 0.0001 : (s.ag ? s.disp / 0.62 : sz * (s.sc || 1)); const W = hvWet(s.x, s.z, i), px = W ? W[0] : s.x, pz = W ? W[1] : s.z, fy = floorY(px, pz); let py = fy + (s.ag ? 0.16 * s.disp : 0.2 * sz) + m.dy + (s.yh || 0); if (W) py = Math.min(py, Math.max(fy + 0.05, W[2] - 0.02)); S.dummy2.position.set(px + (W ? 0 : m.dx), py, pz + (W ? 0 : m.dz)); S.dummy2.rotation.set(0, face, 0); const fl = s.ag ? (Math.sin(s.r - face) > 0 ? 1 : -1) : (i % 2 ? 1 : -1); S.dummy2.scale.set(fl * se, se, 1); S.dummy2.updateMatrix(); S.explSet.setMatrixAt(i, S.dummy2.matrix); if (S.explAct) S.explAct.array[i] = s.act || 0; }
      S.dummy2.scale.set(1, 1, 1); S.explSet.instanceMatrix.needsUpdate = true; if (S.explAct) S.explAct.needsUpdate = true;
    }
    if (mode === 'explore') {
      if (keys.f) { const sp = 7 / 60; view.x += -Math.sin(view.yaw) * sp; view.z += -Math.cos(view.yaw) * sp; const n = nrm(view.x, view.z); if (n > 0.94) { view.x *= 0.94 / n; view.z *= 0.94 / n; } }
      c.position.set(view.x, floorY(view.x, view.z) + 0.55, view.z);
      c.rotation.set(view.pitch, view.yaw, 0);
    }
    { const _r0 = performance.now(); p3t('pre', _r0 - _pf0); R.renderer.render(S.scene, NV.on ? nvCamUpd(c) : c); p3t('render', performance.now() - _r0); }
    if (SCP.on) { try { scopePass(c); } catch (e) { window.__p3Err = e && (e.stack || String(e)); } }   // วงเลนส์กล้องเล็ง
    if (window.__wrenchFrame) window.__wrenchFrame();
    pmUpdate(c);   // สัญลักษณ์วงแหวนที่แต่ละบ่อ — กดเข้าโหมดจัดการบ่อนั้น (เจ้าของสั่ง 2026-12-15)
    if (window.__p3AfterRender) window.__p3AfterRender(R.renderer.domElement);   // ตัวอัดคลิป (rec.js) คัดลอกภาพตอนเฟรมยังอยู่
  }

  function openPond() {
    if (typeof THREE === 'undefined') { alert('โหลดตัวแสดงผล 3 มิติไม่สำเร็จ ลองรีเฟรชหน้า'); return; }
    $('pond3d').hidden = false; open = true; setBack(true); { const fb = document.getElementById('p3Flow'); if (fb) fb.classList.add('vis'); }
    try { const cfg = getCfg(); if (!S || keyOf(cfg) !== staticKey) buildStatic(cfg); else buildWater(cfg); } catch (e) { console.error(e); $('pond3d').hidden = true; open = false; const why = String((e && e.message) || e).slice(0, 160), g = window.__gpuCheck ? window.__gpuCheck() : { ok: true }, gl = !g.ok || /WebGL context/i.test(why); if (window.__report) window.__report('3d-open', why, { stack: String((e && e.stack) || '').slice(0, 700), hadRenderer: !!R }); alert('เปิด 3 มิติไม่ได้\n' + (gl ? 'เครื่องไม่ยอมเปิดระบบภาพ 3 มิติ (หน่วยความจำอาจเต็ม) — ลองปิดแอปแล้วเปิดใหม่' : 'โปรแกรมเกมผิดพลาด') + '\nรายละเอียด: ' + why); return; }
    resize(); setMode(btnKey); cancelAnimationFrame(raf); frameT = 0; raf = requestAnimationFrame(frame);
  }
  function setBack(on) { const b = document.getElementById('backBtn'); if (b) b.innerHTML = on ? '← <span class="lbl">กลับหน้าเดิม</span>' : '← <span class="lbl">กลับ</span>'; }
  document.getElementById('backBtn').addEventListener('click', (e) => { if (open) { e.preventDefault(); closePond(); } });
  // ===== สัญลักษณ์โหมดจัดการบ่อ (DOM ซ้อนบนฉาก ฉายพิกัด 3 มิติ→จอทุกเฟรม) =====
  const PMK = {};
  function pmPts() {   // ตำแหน่งสัญลักษณ์: "บนคันบ่อ" มุมล่างขวาของแต่ละบ่อ (นอกน้ำ ไม่ขวางอุปกรณ์)
    if (!F || !F.res) return null; const cp = F.canalPts && F.canalPts.length ? F.canalPts[Math.floor(F.canalPts.length * 0.5)] : null;
    const bank = (fn, cx, cz, a, b) => { for (let k = 0.7; k < 2; k += 0.01) { const x = cx + a * 0.8 * k, z = cz + b * 0.8 * k; if (fn(x, z) >= 1.12) return [x, z]; } return [cx + a * 1.3, cz + b * 1.3]; };
    return { canal: cp ? [cp.x, cp.z] : null, reservoir: bank((x, z) => F.res.n(x, z), F.res.cx, F.res.cz, F.res.a, F.res.b), culture: bank((x, z) => nrm(x, z), 0, 0, A(), B()) };
  }
  function pmUpdate(cam) {   // สัญลักษณ์เดียว ย้ายไปอยู่มุมล่างขวาของบ่อที่กำลังจัดการ; กด = เปิดหน้าต่างเลือกบ่อ
    const host = document.getElementById('pond3d'); if (!host || !R || !R.renderer) return; const pts = pmPts(), cv = R.renderer.domElement, rc = cv.getBoundingClientRect(), v = new THREE.Vector3(), cur = (window.__pondMode || 'culture'), hide = document.body.classList.contains('side-open') || document.body.classList.contains('popup-open') || document.body.classList.contains('bio-menu-open');
    if (!pmUpdate._f) { pmUpdate._f = 1; if (cur !== 'culture' && window.__p3FocusPond) window.__p3FocusPond(cur); }   // เปิดเกมใหม่ในโหมดบ่อพัก → กล้องไปที่บ่อนั้น
    { const pb = window.__p3Prep; if (pb) { if (pb.parentNode !== host) host.appendChild(pb); v.set(0, floorY(0, 0) + 1.5, 0).project(cam); const show = window.__p3PrepOn && cur === 'culture' && !hide && v.z <= 1 && Math.abs(v.x) <= 1.1 && Math.abs(v.y) <= 1.1; pb.style.display = show ? '' : 'none'; if (show) { pb.style.left = (cv.offsetLeft + (v.x * 0.5 + 0.5) * cv.clientWidth) + 'px'; pb.style.top = (cv.offsetTop + (-v.y * 0.5 + 0.5) * cv.clientHeight) + 'px';
      const e = new THREE.Vector3(A(), 0, 0).project(cam), w = new THREE.Vector3(-A(), 0, 0).project(cam), px = Math.hypot((e.x - w.x) * cv.clientWidth, (e.y - w.y) * cv.clientHeight) / 2; pb.style.transformOrigin = '50% 100%'; pb.style.transform = 'translate(-50%,-100%) scale(' + Math.max(0.55, Math.min(1, px / 650)).toFixed(2) + ')'; } } }   /* ซูมออก ปุ่มย่อตามขนาดบ่อบนจอ (เจ้าของสั่ง 2026-12-20) */   // ปุ่มเตรียมพื้นบ่อกลางบ่อ
    let el = PMK.main; if (!el) { el = PMK.main = document.createElement('button'); el.type = 'button'; el.className = 'p3mk on'; el.title = 'กดเพื่อเลือกบ่อที่จะจัดการ'; el.addEventListener('click', (e) => { e.stopPropagation(); if (window.__openPondPick) window.__openPondPick(); }); host.appendChild(el); }
    const p = pts && pts[cur]; if (!p || hide) { el.style.display = 'none'; return; }
    v.set(p[0], 1.5, p[1]).project(cam); if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) { el.style.display = 'none'; return; }
    el.style.display = ''; el.style.left = (cv.offsetLeft + (v.x * 0.5 + 0.5) * cv.clientWidth) + 'px'; el.style.top = (cv.offsetTop + (-v.y * 0.5 + 0.5) * cv.clientHeight) + 'px';   /* พิกัดภายในกล่อง (ไม่ใช้พิกัดหน้าจอ) → ใช้ได้ตอนมือถือหมุนฉาก #stage 90° */
  }
  function closePond() { try { if (DR.on) driveExit(); } catch (e) { /* ข้าม */ } setBack(false); { const fb = document.getElementById('p3Flow'), fm = document.getElementById('flowMenu'); if (fb) fb.classList.remove('vis'); if (fm) fm.hidden = true; const fl2 = document.getElementById('floorLeg'); if (fl2) fl2.hidden = true; } clearTimeout(walkT); open = false; cancelAnimationFrame(raf); $('pond3d').hidden = true; keys.f = keys.s = 0; }

  // ----- ปุ่ม/การควบคุม -----
  Array.from(document.querySelectorAll('[data-p3]')).forEach((b) => b.addEventListener('click', () => { if (!S) return; if (b.dataset.p3 === btnKey) orb.preset = null; setMode(b.dataset.p3); }));
  $('p3Back').addEventListener('click', closePond);
  window.__openPond3d = openPond; window.__closePond3d = closePond;

  // ควบคุมด้วยนิ้ว/เมาส์ (ถือแนวตั้ง เวทีถูกหมุน 90° → สลับแกนให้ตรงกับภาพ)
  //  • โหมดมองรอบบ่อ: ลาก 1 นิ้ว = หมุนรอบ/เอียงมุม • บีบ 2 นิ้ว/ล้อเมาส์ = ซูม
  //  • โหมดสำรวจพื้นบ่อ: ลาก = มอง • แตะค้าง = เดินไปข้างหน้า
  let drag = null, walkT = null; const cv = $('pond3dCanvas'); const portraitMq = window.matchMedia('(orientation: portrait)');
  const ptrs = new Map();
  const stopWalk = () => { clearTimeout(walkT); keys.f = 0; };
  // แถบเลื่อนซูม (แนวตั้ง): บน = ซูมออก, ล่าง = ซูมเข้า — ใช้บนมือถือแทนการบีบนิ้ว (สเกลลอการิทึม)
  // ซูมเข้าใกล้สุด: ปกติ 10 ม. ; ตอนมีรถขนส่งลูกกุ้งในฟาร์มจำกัดที่ TRUCK_ZOOM_MIN (กลบความหยาบของโมเดลรถ — เจ้าของสั่ง 2026-12-10) จนกว่าหลังบ้านเปิดสวิตช์ truckZoomFree
  const TRUCK_ZOOM_FRAC = 0.6;   // ตำแหน่งสไลเดอร์ซูมสูงสุดที่อนุญาตตอนมีรถ (0 = ไกลสุด, 1 = ใกล้สุด) — เจ้าของสั่ง 60% (2026-12-10)
  const zoomMin = () => { const tl = (window.__pond3dCfg || {}).trucks; return (!window.__trZoomFree && Array.isArray(tl) && tl.some((t) => t.st !== 'gone')) ? zMax() * Math.pow(10 / zMax(), TRUCK_ZOOM_FRAC) : 10; };
  const zMin = 10, zMax = () => Math.max(orb.d0 * 2.2, 650);
  const zoomBox = document.createElement('div'); zoomBox.className = 'zoomsl';
  zoomBox.innerHTML = '<span>－</span><input type="range" min="0" max="1000" step="1" value="500" aria-label="ซูม"><span>＋</span>';
  $('pond3d').appendChild(zoomBox);
  const zIn = zoomBox.querySelector('input');
  zIn.addEventListener('input', () => { const v = Number(zIn.value) / 1000; orb.dist = Math.max(zoomMin(), zMax() * Math.pow(zMin / zMax(), v)); });
  const syncZoom = () => { if (document.activeElement === zIn) return; zIn.value = String(Math.round(1000 * Math.log(orb.dist / zMax()) / Math.log(zMin / zMax()))); zoomBox.style.display = mode === 'top' ? '' : 'none'; };
  // เลื่อนมุมมองซ้าย-ขวา-หน้า-หลัง (เลื่อนจุดที่กล้องมอง) — ปุ่ม ✋ เลื่อนภาพ / คลิกขวาลาก / ใช้สองนิ้วลาก
  let panMode = false;
  const panBy = (dx, dy) => {
    const k = 2 * Math.tan(R.camera.fov * Math.PI / 360) * orb.dist / Math.max(200, R.renderer.domElement.clientHeight), sa = Math.sin(orb.az), ca = Math.cos(orb.az);
    orb.tx += (-ca * dx * k) + (-sa * dy * k); orb.tz += (sa * dx * k) + (-ca * dy * k);
    orb.tx = Math.max(F.x0, Math.min(F.x1, orb.tx)); orb.tz = Math.max(F.z0, Math.min(F.z1, orb.tz));
  };
  // ความละเอียดภาพ 3 มิติ (เจ้าของสั่ง 2026-12-07): เลือกที่หน้าโปรไฟล์ (sim.js) — auto = ปรับเองตามความแรงเครื่อง • full = ความละเอียดเต็มของจอ ไม่ลดเอง • smooth = 0.6 เท่าคงที่
  // ค่าที่เก็บ (localStorage p3q) ใช้ชื่อเดิม: auto / sharp (= Full) / smooth
  // สถิติฉาก 3 มิติสำหรับรายงานประสิทธิภาพ (หลังบ้านเมนู 8): ใช้ดูว่า FPS ตกเพราะของในฉากสะสมเพิ่ม (รั่ว) หรือเพราะมือถือร้อน — calls/tris = ของเฟรมล่าสุด, geoms/texs = ทรัพยากรที่ค้างในการ์ดจอ, objs = จำนวนวัตถุในฉาก
  window.__p3Scene = () => (S && S.scene) || null;
  window.__p3Lod = () => ({ n: S && S.aerLod ? S.aerLod.length : 0, near: S && S.aerLod ? S.aerLod.filter((o) => o.g.visible).length : 0, cam: R && R.camera ? [R.camera.position.x, R.camera.position.y, R.camera.position.z].map((v) => Math.round(v)) : null, mode: String(mode || ''), wprimVis: !!(S && S.wprim && S.wprim.visible) });   // ดีบัก: เข้าถึงฉาก 3 มิติจากคอนโซล/เครื่องมือทดสอบ
  window.__p3Mem = () => { try { if (!R || !S || !S.scene || !open) return null; const i = R.renderer.info, seen = new Set(); let mb = 0; S.scene.traverse((o) => { if (!o.material) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => TEX_KEYS.forEach((k) => { const t = m[k]; if (t && !seen.has(t)) { seen.add(t); const im = t.image; if (im && im.width) mb += im.width * im.height * 4 * (t.generateMipmaps === false ? 1 : 1.33) / 1048576; } })); }); return { geoms: i.memory.geometries, texs: i.memory.textures, texMB: Math.round(mb), pr: Math.round(R.renderer.getPixelRatio() * 100) / 100 }; } catch (e) { return null; } };   /* ประมาณหน่วยความจำภาพพื้นผิวที่ค้างในการ์ดจอ (MB) สำหรับตัวบันทึกปัญหา */
  window.__p3Stats = () => { try { if (!R || !S || !S.scene) return null; const i = R.renderer.info; let objs = 0; S.scene.traverse(() => { objs++; }); let mesh = 0, inst = 0, instN = 0, spr = 0, pts = 0, lines = 0, vis = 0; S.scene.traverseVisible((o) => { vis++; if (o.isInstancedMesh) { inst++; instN += o.count || 0; } else if (o.isMesh) mesh++; else if (o.isSprite) spr++; else if (o.isPoints) pts++; else if (o.isLine) lines++; });   // นับเฉพาะที่ visible (ไม่รวมที่ถูกซ่อน)
    const kc = {}, gc = {}; S.scene.traverseVisible((o) => { if (!o.isMesh || o.isInstancedMesh) return; const g = o.geometry, mt = Array.isArray(o.material) ? o.material[0] : o.material, pa = g && g.parameters ? Object.keys(g.parameters).slice(0, 3).map((k) => { const x = g.parameters[k]; return typeof x === 'number' ? Math.round(x * 100) / 100 : ''; }).join('/') : '', k = (g ? g.type : '?') + ' ' + ((g && g.attributes && g.attributes.position) ? g.attributes.position.count : 0) + 'v ' + pa + ' ' + (mt ? mt.type.replace('Material', '') : '?') + (mt && mt.transparent ? ' T' : '') + (o.userData && o.userData.farm ? ' farm' : ''); kc[k] = (kc[k] || 0) + 1; let a = o, d = 0; while (a.parent && a.parent !== S.scene && d < 6) { a = a.parent; d++; } const gk = (a.parent === S.scene ? S.scene.children.indexOf(a) : -1) + ':' + (a.type || '') + ':' + (a.name || '') + ':' + (a.children ? a.children.length : 0); gc[gk] = (gc[gk] || 0) + 1; });   // สำรวจชนิดชิ้นที่ visible (ไว้ไล่หาตัวการที่ทำให้จำนวนชิ้นบวมตามเวลาเล่น) : topK = ชนิดเรขาคณิต+วัสดุ , topG = กลุ่มบนสุดของฉากที่มีชิ้นเยอะสุด
    const top = (m) => Object.keys(m).sort((x, y) => m[y] - m[x]).slice(0, 6).map((k) => m[k] + ' x ' + k);
    return { calls: i.render.calls, tris: i.render.triangles, geoms: i.memory.geometries, texs: i.memory.textures, objs, vis, mesh, inst, instN, spr, pts, lines, mode: String(mode || ''), pr: Math.round(R.renderer.getPixelRatio() * 100) / 100, open: !!open, topK: top(kc), topG: top(gc) }; } catch (e) { return null; } };
  window.__p3Quality = {
    get: () => qMode,
    set(m) {
      if (m !== 'auto' && m !== 'sharp' && m !== 'smooth') return; qMode = m; try { localStorage.setItem('p3q', qMode); if (qMode === 'auto') localStorage.removeItem('p3pr'); } catch (e) { /* ข้าม */ }
      if (R) { const full = Math.min(window.devicePixelRatio || 1, 2); R.renderer.setPixelRatio(qMode === 'smooth' ? SMOOTH_PR : full); resize(); }
      adaptEma = 0; adaptBad = 0;
    }
  };
  const panBtn = $('p3Pan'); if (panBtn) panBtn.addEventListener('click', () => { panMode = !panMode; panBtn.classList.toggle('on', panMode); });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  const clampDist = () => { orb.dist = Math.max(zoomMin(), Math.min(Math.max(orb.d0 * 2.2, 650), orb.dist)); };
  { const endDrag = () => document.body.classList.remove('p3drag'); window.addEventListener('pointerup', endDrag, true); window.addEventListener('pointercancel', endDrag, true); window.addEventListener('blur', endDrag); }   // ระหว่างลากหมุนกล้อง: ปิดการลากคลุมข้อความ + ให้แถบข้อความโปร่งต่อเมาส์ (เจ้าของแจ้ง 2026-12-15 ลากแล้วติดแถบข้อความ)
  cv.addEventListener('pointerdown', (e) => {
    document.body.classList.add('p3drag'); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }; cv.setPointerCapture(e.pointerId);
    if (mode === 'explore') walkT = setTimeout(() => { keys.f = 1; }, 350);
  });
  // แตะ (ไม่ลาก) ที่อุปกรณ์ → แจ้งหน้าเกมให้เปิดการ์ดสั่งงาน
  const tapRay = new THREE.Raycaster(); let tapStart = null, moveId = null, refreshQ = false;
  function ptrNdc(e) {
    const r = cv.getBoundingClientRect();
    if (portraitMq.matches) return { x: ((e.clientY - r.top) / cv.clientWidth) * 2 - 1, y: -(((r.right - e.clientX) / cv.clientHeight) * 2 - 1) };
    return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -(((e.clientY - r.top) / r.height) * 2 - 1) };
  }
  /* ===== วางบ่อเลี้ยงที่ 2 : ผู้เล่นเลือกแค่ขนาด ระบบวางตำแหน่งเอง (เจ้าของสั่ง 2027-01-02) ===== */
  function p2Fits(x, z, a2, b2) {
    const gap = 18, bx = [[0, 0, A(), B()], [F.res.cx, F.res.cz, F.res.a, F.res.b], [F.waste.cx, F.waste.cz, F.waste.a, F.waste.b]];
    if (x - a2 - 12 < F.x0 || x + a2 + 12 > F.x1 || z - b2 - 12 < F.z0 || z + b2 + 12 > F.z1) return false;
    if (bx.some((q) => Math.abs(x - q[0]) < q[2] + a2 + gap && Math.abs(z - q[1]) < q[3] + b2 + gap)) return false;
    const near = (p, w) => Math.abs(p.x - x) < a2 + 9 + w && Math.abs(p.z - z) < b2 + 9 + w;
    if (F.canalPts.some((p) => near(p, F.cw / 2)) || F.roadPts.some((p) => near(p, F.rw / 2))) return false;
    return !Object.values((S && S.bldObj) || {}).some((o) => o.holder && near(o.holder.position, Math.max(o.size[0], o.size[2]) / 2));
  }
  /* ระบบวางให้เอง : ต่อจากบ่อ 1 ฝั่งตรงข้ามโรงเก็บของ (ทางคลอง) ; ไม่พอค่อยหาจุดใกล้ที่สุด */
  window.__p3PondAuto = (rai) => {
    if (!R || !S || !open) return null;
    const W2 = Math.sqrt(rai * 1600 / 1.5), a2 = W2 * 0.75, b2 = W2 / 2; let at = null;
    for (const x of [0, 10, -10, 20, -20, 35, -35, 50, -50]) { for (let z = -Math.ceil(B() + b2 + 18); z > -220 && !at; z -= 2) if (p2Fits(x, z, a2, b2)) at = { x, z }; if (at) break; }
    if (!at) for (let r = 0; r < 300 && !at; r += 6) for (let i = 0; i < 24 && !at; i++) { const th = i / 24 * 2 * Math.PI, x = Math.round(r * Math.cos(th)), z = Math.round(r * Math.sin(th)); if (p2Fits(x, z, a2, b2)) at = { x, z }; }
    return at;
  };
  window.__p3PondLook = (at) => { if (!R || !S || !open) return; setMode('farm'); orb.tx = at.x / 2; orb.tz = at.z / 2; orb.dist = 250; orb.pol = 0.75; orb.az = 0; placeOrbit(); };
  let moveGhost = null, moveRefT = 0, moveRefTm = null;
  function moveGhostAt(x, z, yw) {
    if (!S || !S.group) return;
    if (!moveGhost || moveGhost.parent !== S.group) { moveGhost = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.08, 6, 32), new THREE.MeshBasicMaterial({ color: 0x22d3ee, depthTest: false, transparent: true, opacity: 0.95 })); moveGhost.rotation.x = Math.PI / 2; moveGhost.renderOrder = 47; S.group.add(moveGhost); }
    moveGhost.visible = true; moveGhost.scale.setScalar(1); moveGhost.material.color.set(0x22d3ee); moveGhost.position.set(x, yw + 0.3, z);
  }
  window.__p3Move = (id) => { if (id && window.__p3FlowStop) window.__p3FlowStop();   /* วาง/ย้ายอุปกรณ์ : ปิดกราฟิกกระแสน้ำ กันภาพกระตุก */
    const wasB = moveId && String(moveId).indexOf('__b') === 0; moveId = id || null; if (!moveId && wasB && window.__vehSaved) window.__vehSaved(); cv.style.cursor = moveId ? 'move' : ''; if (!moveId) { clearTimeout(moveRefTm); moveRefTm = null; if (moveGhost) moveGhost.visible = false; if (window.__p3Refresh) window.__p3Refresh(); } };

  // ===== รถขนส่งลูกกุ้ง (เจ้าของสั่ง 2026-12-09) =====
  // สถานะรถ (เก็บใน cfg.trucks ฝั่ง sim.js — ที่นี่แค่ขยับ/วาด): drive_in → wait (รอผู้เล่นเลือกจุด) → to_spot → parked (แตะรถเปิดหน้าต่างปล่อย) → releasing → leaving → gone
  // tr = { id, n, st, x, z, hd, q (ลำดับคิว), spot:{x,z} (จุดปล่อยในน้ำ), th (มุมจุดจอดรอบบ่อ), delay (วินาทีก่อนออกวิ่ง) }
  const TR = { group: null, scene: null, objs: {}, picks: [], paths: new WeakMap(), fx: [], TH0: Math.PI / 2 };
  const trRingR = (ex) => 1 + (6.5 + (ex || 0)) / REF();   // n ของแนวสันคันบ่อ (กลางสันคันห่างขอบบ่อ 6.5 ม.) — ตัวแปร ex คือระยะถอยออกด้านนอกเพิ่ม (ม.)
  function trRingPt(th, ex) { const c = Math.cos(th), s = Math.sin(th), tgt = trRingR(ex); let lo = 0.5, hi = 500; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (nrm(m * c, m * s) < tgt) lo = m; else hi = m; } return { x: lo * c, z: lo * s }; }
  function trArc(a, b, ex) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d <= -Math.PI) d += 2 * Math.PI; const n = Math.max(1, Math.ceil(Math.abs(d) / 0.04)), out = []; for (let i = 0; i <= n; i++) out.push(trRingPt(a + d * i / n, ex)); return out; }
  const ringAng = (p) => Math.atan2(p.z - F.p2.cz, p.x - F.p2.cx);
  function baseRing(th, ex) { if (!F.sw) return trRingPt(th, ex); const p = asP2(() => trRingPt(th, ex)); return { x: p.x + F.p2.cx, z: p.z + F.p2.cz }; }   /* จุดบนสันคันของบ่อ 1 (ทางเข้าฟาร์มยึดบ่อ 1 เสมอ) */
  function trVia() { if (!F.sw || !F.link) return []; const a0 = F.link[0], b0 = F.link[1]; return asP2(() => trArc(TR.TH0, ringAng(a0))).map((p) => ({ x: p.x + F.p2.cx, z: p.z + F.p2.cz })).concat(trArc(Math.atan2(b0.z, b0.x), TR.TH0)); }
  function trRoadIn() { const e = baseRing(TR.TH0); let bi = 0, bd = 1e9; F.roadPts.forEach((p, i) => { const d = Math.hypot(p.x - e.x, p.z - e.z); if (d < bd) { bd = d; bi = i; } }); const pts = []; for (let i = F.roadPts.length - 1; i >= bi; i--) pts.push({ x: F.roadPts[i].x, z: F.roadPts[i].z }); return pts.concat([e], trVia()); }
  function trRoadOut(ex) { const e = baseRing(TR.TH0, ex); let bi = 0, bd = 1e9; F.roadPts.forEach((p, i) => { const d = Math.hypot(p.x - e.x, p.z - e.z); if (d < bd) { bd = d; bi = i; } }); const pts = trVia().reverse().concat([e]); for (let i = bi; i < F.roadPts.length; i++) pts.push({ x: F.roadPts[i].x, z: F.roadPts[i].z }); return pts; }
  const trWaitTh = (q) => TR.TH0 + 0.14 * (q || 0);
  function trParkPath(waitTh, th) {
    const arc = trArc(waitTh, th), P = arc[arc.length - 1], pv = arc.length > 1 ? arc[arc.length - 2] : trRingPt(th - 0.03), S = trRingPt(th, 9);
    let tx = P.x - pv.x, tz = P.z - pv.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    let nx = S.x - P.x, nz = S.z - P.z; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    const p1 = { x: P.x + tx * 6, z: P.z + tz * 6 }, p2 = { x: S.x - nx * 6, z: S.z - nz * 6 }, out = arc.slice();
    for (let i = 1; i <= 16; i++) { const u = i / 16, a = (1 - u) * (1 - u) * (1 - u), b = 3 * (1 - u) * (1 - u) * u, c = 3 * (1 - u) * u * u, d = u * u * u; out.push({ x: a * P.x + b * p1.x + c * p2.x + d * S.x, z: a * P.z + b * p1.z + c * p2.z + d * S.z }); }
    for (let i = 1; i <= 6; i++) { const u = i / 6; out.push({ x: S.x + (P.x - S.x) * u, z: S.z + (P.z - S.z) * u, rev: true }); }   // ถอยหลังเข้าจุดจอด
    return out;
  }
  function trRepark(thOld, thNew) {
    const P0 = trRingPt(thOld), S0 = trRingPt(thOld, 9), out = [P0, S0]; trArc(thOld, thNew, 9).slice(1).forEach((p) => out.push(p));
    const S1 = out[out.length - 1], pv = out[out.length - 2], S2 = trRingPt(thNew, 18), P1 = trRingPt(thNew);
    let tx = S1.x - pv.x, tz = S1.z - pv.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl; let nx = S2.x - P1.x, nz = S2.z - P1.z; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    const p1 = { x: S1.x + tx * 6, z: S1.z + tz * 6 }, p2 = { x: S2.x - nx * 6, z: S2.z - nz * 6 };
    for (let i = 1; i <= 16; i++) { const u = i / 16, a = (1 - u) * (1 - u) * (1 - u), b = 3 * (1 - u) * (1 - u) * u, c = 3 * (1 - u) * u * u, d = u * u * u; out.push({ x: a * S1.x + b * p1.x + c * p2.x + d * S2.x, z: a * S1.z + b * p1.z + c * p2.z + d * S2.z }); }
    for (let i = 1; i <= 8; i++) { const u = i / 8; out.push({ x: S2.x + (P1.x - S2.x) * u, z: S2.z + (P1.z - S2.z) * u, rev: true }); }
    return out;
  }
  function trLeavePath(th) { const P = trRingPt(th), S = trRingPt(th, 9); return [P, S].concat(trArc(th, TR.TH0, 9).slice(1)).concat(trRoadOut(9).slice(1)); }
  // โมเดลรถกระบะขนส่งลูกกุ้ง — ปรับจากโค้ดที่เจ้าของส่งมา (2026-12-10): ขนาดจริง ยาว ~5.1 ม. กว้าง 1.85 ม. ; หน้ารถ = +z ในโมเดล (ตอนใช้หมุนเป็น +x) ; วัสดุ Standard ลดความเป็นโลหะ (ฉากไม่มีแผนที่แสงสะท้อน ถ้าโลหะสูงรถจะดำสนิท) ; กระจกบังลมสองด้าน + กระจกข้าง/หลัง ; สายรัดพาดบนฝาถัง
  // โมเดลรถกระบะขนส่งลูกกุ้ง v3 (เจ้าของสั่ง 2026-12-10 "เหมือนจริง ~70%"): ตัวรถ = เส้นขอบด้านข้างที่วัดจากภาพรถของเจ้าของ (public/sim-assets/eq-truck-ref.jpg) ดันเป็นแท่นกว้าง 1.85 ม. + ปะภาพด้านข้าง/หน้า/บนของรถลงผิวแต่ละด้านตามทิศหน้าที่ของหน้านั้น ; ล้อ 3 มิติจริงวางทับ ; หน้ารถ = +x ในโมเดล (ไม่ต้องหมุน)
  const TRK = { bot: '32,327 38,333 44,336 50,337 56,341 62,345 68,347 74,346 80,351 86,363 92,369 98,373 104,375 110,375 116,375 122,375 128,374 134,371 140,367 146,360 152,356 158,352 164,346 170,346 176,346 182,346 188,346 194,346 200,346 206,347 212,347 218,346 224,346 230,346 236,346 242,346 248,346 254,346 260,346 266,346 272,346 278,346 284,346 290,346 296,346 302,346 308,345 314,345 320,345 326,345 332,344 338,343 344,342 350,344 356,348 362,347 368,342 374,342 380,349 386,350 392,354 398,359 404,367 410,371 416,374 422,375 428,375 434,375 440,375 446,373 452,368 458,362 464,352 470,341 476,340 482,338 488,338 494,338 500,336 506,334 512,330 518,330 524,328 530,327 536,327 542,328 548,328 554,326', prof: '32,288 38,275 44,266 50,262 56,259 62,257 68,256 74,254 80,253 86,252 92,251 98,250 104,249 110,249 116,248 122,247 128,246 134,246 140,245 146,245 152,244 158,241 164,239 170,235 176,230 182,226 188,222 194,217 200,214 206,210 212,206 218,203 224,200 230,196 236,191 248,194 254,194 260,193 266,193 272,193 278,192 284,192 290,192 296,192 302,194 308,195 314,193 320,177 326,172 332,172 338,172 344,172 350,171 356,171 362,169 368,167 374,167 380,167 386,167 392,167 398,167 404,168 410,169 416,170 422,170 428,170 434,168 440,167 446,167 452,167 458,167 464,167 470,168 476,169 482,172 488,171 494,171 500,172 506,172 512,171 518,172 524,178 530,244 536,245 542,245 548,266 554,311', s: 0.01011, cx: 294, ground: 378, base: 350, AW: 1152, AH: 864 };   // ภาพ eq-truck-ref.jpg (1152×864, 4 มุมมอง) — พิกเซลของมุมมองข้าง: ยาว 524 px = 5.3 ม.
  function trTruckModel() {
    const T = new THREE.Group(), s = TRK.s, cx = TRK.cx, gr = TRK.ground, W = 1.85;
    const tex = loadAsset('eq-truck-ref.png');   // ภาพ 4 มุมมองที่ตัดพื้นเขียวเป็นพื้นโปร่งใสแล้ว — ใช้ alphaTest ตัดขอบตามตัวรถ (ไม่เห็นขอบขาว)
    const pts = TRK.prof.split(' ').map((p) => { const q = p.split(','); return new THREE.Vector2((cx - Number(q[0])) * s, (gr - Number(q[1])) * s); });
    // เส้นขอบล่างของตัวถังจริง (ท้องรถ/กันชน/ซุ้มล้อ ตามภาพ) — ส่วนที่ล้อยื่นต่ำกว่าท้องรถตัดที่ระดับท้องรถ (ล้อเป็น 3 มิติแยกอยู่แล้ว) ไม่มีแผ่นสีดำยื่นใต้กันชน/ท้ายรถ
    { const bp = TRK.bot.split(' ').map((p) => { const q = p.split(','); return [Number(q[0]), Math.min(Number(q[1]), 348)]; }).reverse(); bp.forEach((q) => pts.push(new THREE.Vector2((cx - q[0]) * s, (gr - q[1]) * s))); }
    let geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: W, bevelEnabled: false, steps: 1 });   // ไม่ลบมุม: รอยลบมุมไปอ่านพื้นขาวของภาพทำให้เกิดขอบขาว
    geo.translate(0, 0, -W / 2); geo = geo.toNonIndexed();
    const pos = geo.attributes.position, uv = new Float32Array(pos.count * 2), AW = TRK.AW, AH = TRK.AH, s2 = 0.01035, s3 = 0.00783, s4 = 0.00789;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), isSide = [];
    for (let i = 0; i < pos.count; i += 3) {
      A.fromBufferAttribute(pos, i); B.fromBufferAttribute(pos, i + 1); C.fromBufferAttribute(pos, i + 2); N.subVectors(C, B).cross(new THREE.Vector3().subVectors(A, B)).normalize();
      // ฉายภาพลงแต่ละหน้าตามทิศของหน้านั้น: ข้าง / บน / หน้า / ท้าย ; ใต้ท้องใช้สีตัวถังเทา
      const mode = Math.abs(N.z) >= 0.6 ? 'side' : (N.y >= 0.5 && N.y > Math.abs(N.x)) ? 'top' : (N.x >= 0.5) ? 'front' : (N.x <= -0.5) ? 'rear' : 'plain';
      isSide.push(mode === 'side');
      [A, B, C].forEach((P, k) => {
        let xi, yi;
        if (mode === 'side') { xi = cx - P.x / s; yi = gr - P.y / s; }
        else if (mode === 'top') { xi = 859 - P.x / s2; yi = 274 - P.z / s2; }
        else if (mode === 'front') { xi = 286.5 - P.z / s3; yi = 801 - P.y / s3; }
        else if (mode === 'rear') { xi = 863.5 + P.z / s4; yi = 801 - P.y / s4; }
        else { xi = 250; yi = 330; }
        uv[(i + k) * 2] = xi / AW; uv[(i + k) * 2 + 1] = 1 - yi / AH;
      });
    }
    // แยกเป็น 2 ชิ้น: ผิวด้านข้างตัดขอบโปร่งใสตามรูปรถ (alphaTest) ; ผิวบน/หน้า/ท้าย/ใต้ท้อง ไม่ตัด (สีตัวรถไหลต่อออกไปในส่วนโปร่งใสของภาพแล้ว) → ไม่มีช่องมองทะลุเป็นเส้นสีพื้นดินตามขอบ + รอยต่อเนียนขึ้น
    const mkPart = (flag) => { const P = [], U = []; for (let t = 0; t < isSide.length; t++) { if (isSide[t] !== flag) continue; for (let k = 0; k < 3; k++) { const j = t * 3 + k; P.push(pos.getX(j), pos.getY(j), pos.getZ(j)); U.push(uv[j * 2], uv[j * 2 + 1]); } } if (!P.length) return null; const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g2.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g2.computeVertexNormals(); return g2; };
    const lit = (extra) => new THREE.MeshLambertMaterial(Object.assign({ map: tex, color: 0x808080, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.7 }, extra || {}));   // แสงตามทิศหน้าเบาลง สีจากภาพเด่น → รอยต่อระหว่างหน้าข้าง/บนไม่ต่างกันมาก
    const gS = mkPart(true), gO = mkPart(false); if (gS) T.add(new THREE.Mesh(gS, lit({ alphaTest: 0.5 }))); if (gO) T.add(new THREE.Mesh(gO, lit()));
    // ล้อจริง: หน้าล้อพร้อมแม็ก (ภาพเจ้าของ) + ดอกยาง ; ยางเส้นผ่านศูนย์กลาง 0.76 ม. กว้าง 0.26 ม.
    const wf = loadAsset('eq-wheel-face.png'), wt = loadAsset('eq-wheel-tread.jpg'); wt.wrapS = THREE.RepeatWrapping; wt.repeat.set(3, 1);
    const sideM = new THREE.MeshLambertMaterial({ map: wt, emissive: 0xffffff, emissiveMap: wt, emissiveIntensity: 0.25 }), faceM = new THREE.MeshLambertMaterial({ map: wf, emissive: 0xffffff, emissiveMap: wf, emissiveIntensity: 0.35 });
    const tireG = new THREE.CylinderGeometry(0.38, 0.38, 0.26, 40), ax1 = (cx - 115) * s, ax2 = (cx - 430) * s;   // ศูนย์กลางล้อหน้า/หลังในภาพข้าง ~115 / ~430 px
    [[-0.86, ax1], [0.86, ax1], [-0.86, ax2], [0.86, ax2]].forEach((p) => { const w = new THREE.Mesh(tireG, [sideM, faceM, faceM]); w.rotation.x = Math.PI / 2; w.position.set(p[1], 0.38, p[0]); T.add(w); });
    return T;
  }
  function trBuild(tr) {
    const g = new THREE.Group(); const mdl = trTruckModel(); g.add(mdl);   // หมุนให้หน้ารถชี้ +x (ระบบรถใช้ +x เป็นทิศหน้า)
    const pick = new THREE.Mesh(new THREE.SphereGeometry(3.2, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); pick.position.set(0, 1.4, 0); pick.userData.truckId = tr.id; g.add(pick); TR.picks.push(pick);
    const c = null, tex = null, sp = null;   // ไม่มีป้ายเหนือรถ (เจ้าของสั่ง 2026-12-10) — ข้อความแนะนำขึ้นเป็น toast ด้านล่างจอ
    return { g, pick, lbl: { c, tex, txt: '' }, sp, ring: null, rel: false };
  }
  function trLabel(o, text, hi) {   // ป้ายข้อความเหนือรถ (ปิดใช้งาน: o.sp = null)
    if (!o.sp || o.lbl.txt === text) return; o.lbl.txt = text; const c = o.lbl.c, ls = text.split('|'), FS = 30, LH = 40, PAD = 22;
    let x = c.getContext('2d'); x.font = 'bold ' + FS + 'px sans-serif'; let wmax = 0; ls.forEach((t) => { wmax = Math.max(wmax, x.measureText(t).width); });
    c.width = Math.ceil(wmax + PAD * 2); c.height = ls.length * LH + PAD; x = c.getContext('2d');   // ตั้งขนาดใหม่ = ล้างภาพ
    const W = c.width, H = c.height, r = 14; x.fillStyle = hi ? 'rgba(14,116,144,0.94)' : 'rgba(15,23,42,0.88)'; x.strokeStyle = hi ? '#22d3ee' : '#94a3b8'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(r, 3); x.lineTo(W - r, 3); x.quadraticCurveTo(W - 3, 3, W - 3, r); x.lineTo(W - 3, H - r); x.quadraticCurveTo(W - 3, H - 3, W - r, H - 3); x.lineTo(r, H - 3); x.quadraticCurveTo(3, H - 3, 3, H - r); x.lineTo(3, r); x.quadraticCurveTo(3, 3, r, 3); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = '#fff'; x.font = 'bold ' + FS + 'px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; ls.forEach((t, i) => x.fillText(t, W / 2, PAD / 2 + LH / 2 + i * LH + 2));
    o.lbl.tex.dispose(); o.lbl.tex.needsUpdate = true; if (o.sp) o.sp.scale.set(W * 0.0125, H * 0.0125, 1);
  }
  function trSet(tr, st) { if (tr.st === st) return; tr.st = st; if (window.__onTruckState) window.__onTruckState(tr, st); }
  // รถขนส่งไม่วิ่งชน/ไม่ขวางกัน (เจ้าของสั่ง 2026-12-10): รถที่กำลังจะวิ่งไปทางที่มีรถอีกคันอยู่ข้างหน้าใกล้กว่า TR_GAP ม. ให้รอ — รถจอด/รอ/ปล่อย/จ่ายค่าขนส่งเป็นสิ่งกีดขวาง ; รถที่วิ่งด้วยกัน คันลำดับน้อยกว่า (q) ไปก่อน ; รอเกิน 12 วินาทีให้ไปต่อ กันค้างถาวร
  const TR_GAP = 6.5;
  function trBlocked(tr, ux, uz, dt) {
    const list = (window.__pond3dCfg || {}).trucks || []; let hit = false;
    for (let i = 0; i < list.length; i++) { const o = list[i]; if (o === tr || o.st === 'gone' || o.x == null || o.delay > 0) continue; const rx = o.x - tr.x, rz = o.z - tr.z, d = Math.hypot(rx, rz); if (d >= TR_GAP || rx * ux + rz * uz <= 0) continue;
      const moving = o.st === 'drive_in' || o.st === 'to_spot' || o.st === 'leaving'; if (moving && (o.q || 0) > (tr.q || 0)) continue; hit = true; break; }
    if (hit) { tr.blockT = (tr.blockT || 0) + dt; if (tr.blockT > 12) return false; return true; } tr.blockT = 0; return false;
  }
  function trMove(tr, path, dt) {   // เดินตามเส้นทาง; คืน true เมื่อถึงปลายทาง
    let p = TR.paths.get(tr); if (!p || p.src !== path) { p = { src: path, i: 0 }; TR.paths.set(tr, p); if (tr.x == null) { tr.x = path[0].x; tr.z = path[0].z; } }
    let left = (window.__trSpeed || 11) * dt;   // ความเร็ว 11 ม./วิ (เวลาจริง ไม่ผูกกับเวลาเกม)
    while (left > 0 && p.i < path.length) { const t = path[p.i], dx = t.x - tr.x, dz = t.z - tr.z, d = Math.hypot(dx, dz), f = t.rev ? 0.4 : 1; if (d < 1e-6) { p.i++; continue; } if (trBlocked(tr, dx / d, dz / d, dt)) return false; if (!t.rev) tr.hd = Math.atan2(dz, dx); const av = left * f; if (d <= av) { tr.x = t.x; tr.z = t.z; left -= d / f; p.i++; } else { tr.x += dx / d * av; tr.z += dz / d * av; left = 0; } }
    return p.i >= path.length;
  }
  function trStep(tr, dt) {
    if (tr.delay > 0) { tr.delay -= dt; return; }
    if (tr.st === 'drive_in') { if (trMove(tr, TR.cache('in' + tr.q, () => trRoadIn().concat(tr.q ? trArc(TR.TH0, trWaitTh(tr.q)).slice(1) : [])), dt)) trSet(tr, 'wait'); }
    else if (tr.st === 'to_spot') { if (trMove(tr, TR.cache('to' + tr.id + ':' + tr.th + ':' + (tr.prevTh == null ? '' : tr.prevTh), () => tr.prevTh != null ? trRepark(tr.prevTh, tr.th) : trParkPath(trWaitTh(tr.q), tr.th)), dt)) { tr.prevTh = null; trSet(tr, 'parked'); } }
    else if (tr.st === 'leaving') { if (trMove(tr, TR.cache('out' + tr.id, () => tr.th == null ? trArc(trWaitTh(tr.q), TR.TH0).concat(trRoadOut().slice(1)) : trLeavePath(tr.th)), dt)) trSet(tr, 'gone'); }
  }
  TR.cacheMap = {}; TR.cache = (k, fn) => { if (!TR.cacheMap[k]) TR.cacheMap[k] = fn(); return TR.cacheMap[k]; };
  // วงกระพริบนำสายตาในฉาก 3 มิติ (โหมดแนะนำการเล่น ต่อ 196): sim.js ตั้ง window.__p3Guide = { pump: bool, tank: bool } → วงสีเหลืองเต้นที่โรงสูบน้ำ / ถังผสม
  function syncGuide() {
    if (!S || !S.group || !S.guideA) return; const G = window.__p3Guide || {}; S.guideSp = S.guideSp || {};
    ['pump', 'tank', 'tankP'].forEach((key) => {
      const list = S.guideA[key] || [];
      list.forEach((p, i) => {
        const id = key + i; let sp = S.guideSp[id];
        if (!G[key]) { if (sp) sp.visible = false; return; }
        if (!sp || sp.parent !== S.group) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.lineWidth = 12; g.strokeStyle = '#facc15'; g.shadowColor = '#facc15'; g.shadowBlur = 14; g.beginPath(); g.arc(64, 64, 46, 0, Math.PI * 2); g.stroke(); sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false })); sp.renderOrder = 60; S.group.add(sp); S.guideSp[id] = sp; }
        const k = 1 + 0.25 * Math.sin(performance.now() / 180), base = p.s || (key === 'pump' ? 11 : 8); sp.visible = true; sp.scale.set(base * k, base * k, 1); sp.position.set(p.x, p.y, p.z); sp.material.opacity = 0.55 + 0.45 * Math.abs(Math.sin(performance.now() / 300));
      });
    });
  }
  function syncTrucks(dt) {
    if (!S || !S.scene) return; saltLeaveStep(dt);
    const cfg = window.__pond3dCfg || {}, list = Array.isArray(cfg.trucks) ? cfg.trucks : [];
    if (!TR.group || TR.scene !== S.scene) { TR.group = new THREE.Group(); S.scene.add(TR.group); TR.scene = S.scene; TR.objs = {}; TR.picks = []; TR.cacheMap = {}; TR.paths = new WeakMap(); }
    TR.group.visible = mode !== 'explore'; syncRitual(); syncRitualRing();
    Object.keys(TR.objs).forEach((id) => { if (!list.some((t) => t.id === id && t.st !== 'gone')) { const o = TR.objs[id]; TR.group.remove(o.g); disposeObj(o.g); if (o.ring) { TR.group.remove(o.ring); disposeObj(o.ring); } if (o.hose) { TR.group.remove(o.hose.g); disposeObj(o.hose.g); } TR.picks = TR.picks.filter((p) => p !== o.pick); delete TR.objs[id]; } });
    const yw = -MAXD + (S.cfg ? S.cfg.water : 0); syncSaltHose(yw);
    list.forEach((tr) => {
      if (tr.st === 'gone') return;
      let o = TR.objs[tr.id];
      if (!o) { o = trBuild(tr); TR.objs[tr.id] = o; TR.group.add(o.g); if (tr.x == null) { const e = F.roadPts[F.roadPts.length - 1]; tr.x = e.x; tr.z = e.z; tr.hd = Math.PI; } }
      if (['drive_in', 'to_spot', 'leaving'].indexOf(tr.st) >= 0) trStep(tr, dt);
      else if (tr.st === 'wait' || tr.st === 'parked' || tr.st === 'releasing') { /* จอดอยู่กับที่ */ }
      if (tr.accOn && !tr.accDone && tr.st !== 'leaving') { if (!o.gear) { o.gear = new THREE.Sprite(gearMat()); o.gear.scale.set(1.44, 1.44, 1); o.gear.position.set(0, 4.6, 0); o.g.add(o.gear); } o.gear.visible = true; } else if (o.gear) o.gear.visible = false;
      if (tr.delay > 0 && tr.st === 'drive_in') { o.g.visible = false; } else o.g.visible = true;
      o.g.position.set(tr.x, groundY(tr.x, tr.z), tr.z); o.g.rotation.y = -(tr.hd || 0);
      const lab = { drive_in: 'กำลังเข้าฟาร์ม', wait: 'มาถึงแล้ว — แตะที่ผิวน้ำ|ใกล้คันบ่อเพื่อเลือกจุดปล่อย', to_spot: 'กำลังไปจุดปล่อย', parked: 'ถึงจุดปล่อยแล้ว|แตะที่รถ', releasing: 'กำลังปล่อยลูกกุ้ง...', leaving: 'ปล่อยแล้ว — กำลังออก' }[tr.st] || '';
      trLabel(o, '🚚 คันที่ ' + ((tr.q || 0) + 1) + ' • ' + (tr.n || 0).toLocaleString('en-US') + ' ตัว' + (lab ? '|' + lab : ''), tr.st === 'wait' || tr.st === 'parked');
      if (tr.spot && tr.st !== 'leaving' && tr.st !== 'gone') { if (!o.ring) { o.ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.07, 6, 28), new THREE.MeshBasicMaterial({ color: 0x22d3ee })); o.ring.rotation.x = Math.PI / 2; TR.group.add(o.ring); } o.ring.position.set(tr.spot.x, yw + 0.15, tr.spot.z); const k = 1 + 0.08 * Math.sin(performance.now() / 260); o.ring.scale.set(k, k, k); }
      else if (o.ring) { TR.group.remove(o.ring); disposeObj(o.ring); o.ring = null; }
      if (tr.st === 'releasing' && tr.spot) {   // ท่อปล่อยลูกกุ้งจากท้ายรถลงบ่อ จนกว่า sim.js นับความคืบหน้า (tr.relP) ครบ (2026-12-10)
        const now = performance.now();
        if (!o.hose) {
          const hd = tr.hd || 0, rx = tr.x + Math.cos(hd) * -4.6, rz = tr.z + Math.sin(hd) * -4.6, gy = groundY(rx, rz) + 1.1;
          const sx = tr.spot.x, sz = tr.spot.z, dl = Math.hypot(sx - rx, sz - rz) || 1, np = Math.max(8, Math.ceil(dl / 0.8)), pts3 = [new THREE.Vector3(rx, gy, rz)];   // ท่อวางราบไปตามพื้น (เจ้าของสั่ง 2026-12-10): ออกจากท้ายรถแล้วลงมาแตะพื้นเร็ว ๆ แล้วตามความสูงพื้น/ผิวน้ำ
          for (let i = 1; i <= np; i++) { const u = i / np, x = rx + (sx - rx) * u, z = rz + (sz - rz) * u, hy = Math.max(groundY(x, z), yw) + 0.2; pts3.push(new THREE.Vector3(x, i === 1 ? Math.max(hy, gy - 0.5) : hy, z)); }
          const cur = new THREE.CatmullRomCurve3(pts3);
          const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.TubeGeometry(cur, Math.max(40, np * 4), 0.01905, 8, false), new THREE.MeshLambertMaterial({ color: 0x374151 })));
          const dm = new THREE.MeshBasicMaterial({ color: 0xbff4ff }), dg = new THREE.SphereGeometry(0.035, 6, 5), drops = []; for (let k = 0; k < 16; k++) { const d = new THREE.Mesh(dg, dm); g.add(d); drops.push(d); }
          TR.group.add(g); o.hose = { g, cur, drops, nextRip: 0 }; o.rel = true;
        }
        const h = o.hose; h.drops.forEach((d, k) => { const u = ((now / 900) + k / h.drops.length) % 1; d.position.copy(h.cur.getPoint(u)); });
        if (now > h.nextRip) { h.nextRip = now + 700; const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 6, 32), new THREE.MeshBasicMaterial({ color: 0xbff4ff, transparent: true, opacity: 0.9 })); m.rotation.x = Math.PI / 2; m.position.set(tr.spot.x, yw + 0.12, tr.spot.z); TR.group.add(m); TR.fx.push({ m, t0: now }); }
      } else if (o.hose) { TR.group.remove(o.hose.g); disposeObj(o.hose.g); o.hose = null; }
    });
    for (let i = TR.fx.length - 1; i >= 0; i--) { const f = TR.fx[i], a = (performance.now() - f.t0) / 2200; if (a < 0) { f.m.visible = false; continue; } f.m.visible = true; if (a >= 1) { TR.group.remove(f.m); disposeObj(f.m); TR.fx.splice(i, 1); continue; } const sc = 1 + a * 7; f.m.scale.set(sc, sc, sc); f.m.material.opacity = 0.9 * (1 - a); }
  }
  window.__p3RitualPick = null;
  function ritualCalc() {   // จุดบนคันบ่อที่ลำแสงชี้ + ใช้ได้ไหม (ห่างขอบน้ำ ~1.2–18 ม.)
    if (!S || !S.cfg) return null; const yw = -MAXD + S.cfg.water, pt = new THREE.Vector3(); if (!tapRay.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -(yw + 0.6)), pt)) return null;
    const nw = waterN(yw), n = nrm(pt.x, pt.z), ref = REF(), dOut = (n - nw) * ref; return { x: pt.x, z: pt.z, ok: dOut > 1.2 && dOut < 18 };
  }
  function ritualFromTap() { const r = ritualCalc(); TR.ritHover = r || TR.ritHover; if (r && window.__onRitualSpot) window.__onRitualSpot(r.ok ? r.x : null, r.ok ? r.z : null); }
  // วงกลมเลือกตำแหน่งวางโต๊ะไหว้ (เจ้าของสั่ง 2026-12-10): โชว์ตอนอยู่ในโหมดเลือกตำแหน่ง เลื่อนตามเมาส์/นิ้ว ฟ้า = วางได้ แดง = ไกล/ใกล้น้ำเกินไป
  function syncRitualRing() {
    const on = !!window.__p3RitualPick && TR.group && mode !== 'explore';
    if (!on) { if (TR.ritRing) TR.ritRing.visible = false; return; }
    if (!TR.ritRing || TR.ritRing.parent !== TR.group) { TR.ritRing = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.09, 6, 40), new THREE.MeshBasicMaterial({ color: 0x22d3ee, depthTest: false, transparent: true })); TR.ritRing.rotation.x = Math.PI / 2; TR.ritRing.renderOrder = 46; TR.group.add(TR.ritRing); }
    let h = TR.ritHover; if (!h) { const t = ((window.__pond3dCfg || {}).trucks || []).find((q) => q.st === 'parked'); if (t) { const a2 = (t.hd || 0) + Math.PI / 2; h = { x: t.x + Math.cos(a2) * 5, z: t.z + Math.sin(a2) * 5, ok: true }; } }
    if (!h) { TR.ritRing.visible = false; return; }
    TR.ritRing.visible = true; TR.ritRing.position.set(h.x, groundY(h.x, h.z) + 0.2, h.z); TR.ritRing.material.color.setHex(h.ok ? 0x22d3ee : 0xf87171); const k = 1 + 0.08 * Math.sin(performance.now() / 220); TR.ritRing.scale.set(k, k, k);
    if (!TR.ritDefaultSet && !TR.ritHover) TR.ritDefault = h;
  }
  function emojiSprite(ch, s) { const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); g.font = '70px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 48, 52); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true })); sp.scale.set(s, s, 1); return sp; }
  function syncRitual() {   // โต๊ะเซ่นไหว้ (ภาพจาก Gemini ที่เจ้าของทำ eq-ritual-table.png ตัดพื้นเขียวแล้ว) ตั้งบนคันบ่อ + ควันธูปเคลื่อนไหว
    const r = (window.__pond3dCfg || {}).ritual; if (TR.rit && (!r || TR.rit.r !== r || TR.rit.scene !== S.scene)) { if (TR.rit.g.parent) TR.rit.g.parent.remove(TR.rit.g); TR.rit = null; }
    if (!r || TR.rit) { if (TR.rit) { TR.rit.smoke.forEach((m, i) => { const u = ((performance.now() / 2500) + i / TR.rit.smoke.length) % 1; m.position.set(-0.44 + Math.sin(u * 6 + i) * 0.1, 1.2 + u * 1.2, Math.sin(u * 4 + i * 2) * 0.08); m.material.opacity = 0.5 * (1 - u); }); } return; }
    const g = new THREE.Group(), gy = groundY(r.x, r.z); g.position.set(r.x, gy, r.z);
    const W = 2.24, H = W * 468 / 640, tex = loadAsset('eq-ritual-table.png'), tb = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.3 })); tb.center.set(0.5, 0); tb.scale.set(W, H, 1); g.add(tb);
    const smoke = []; for (let k = 0; k < 8; k++) { const sm = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xd1d5db, transparent: true, opacity: 0.4, depthWrite: false })); sm.scale.set(0.35, 0.35, 1); g.add(sm); smoke.push(sm); }
    S.scene.add(g); TR.rit = { g, r, scene: S.scene, smoke };
  }
  Object.defineProperty(window, '__p3SaltHose', { configurable: true, get: () => !!TR.sh });   /* ไว้ตรวจว่าสายยางน้ำเค็มถูกสร้างในฉากแล้ว (ใช้ทดสอบ) */
  window.__p3SaltPick = false;   /* sim.js ตั้งเป็น true ตอนให้เลือกจุดปล่อยน้ำเค็ม (แตะผิวน้ำ) */
  function saltSpotFromTap() {
    if (!S || !S.cfg) return;
    const yw = -MAXD + S.cfg.water, pt = new THREE.Vector3(); if (!tapRay.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -yw), pt)) return;
    const nw = waterN(yw), n = nrm(pt.x, pt.z), ref = REF(); let x = pt.x, z = pt.z, ok = true, why = '';
    if (n >= nw) { const dOut = (n - nw) * ref; if (dOut > 10) { ok = false; why = 'far'; } else { const k = (nw - 2.5 / ref) / n; x = pt.x * k; z = pt.z * k; } }
    else { const dIn = (nw - n) * ref; if (dIn > 15) { ok = false; why = 'deep'; } }
    if (window.__onSaltSpot) window.__onSaltSpot(ok ? x : null, ok ? z : null, why);
  }
  function syncSaltHose(yw) {   /* สายยางน้ำเค็ม: จากท้ายรถ (ปลายพวงถ้าต่ออยู่) ไปจุดปล่อยบนผิวน้ำ ขณะกำลังปล่อย */
    const rel = window.__saltRel, T = S.vehicles && S.vehicles.find((v) => v.rig === 't');
    if (!rel || !T) { if (TR.sh) { TR.group.remove(TR.sh.g); disposeObj(TR.sh.g); TR.sh = null; } if (TR.shGear) TR.shGear.visible = false; return; }
    let tail = T; while (tail.cpl) tail = tail.cpl; const dr = DR.on && S.parkTruck === T && tail === T, px = dr ? DR.x : tail.wx, pz = dr ? DR.z : tail.wz, F = rigF(dr ? DR.psi : tail.rot), hl = (tail.len || 5.4) / 2 + 0.3, rx = px - F.x * hl, rz = pz - F.z * hl, key = [rx.toFixed(1), rz.toFixed(1), rel.x.toFixed(1), rel.z.toFixed(1)].join();
    if (!TR.sh || TR.sh.key !== key) {
      if (TR.sh) { TR.group.remove(TR.sh.g); disposeObj(TR.sh.g); }
      const gy = groundY(rx, rz) + 1.0, sx = rel.x, sz = rel.z, dl = Math.hypot(sx - rx, sz - rz) || 1, np = Math.max(8, Math.ceil(dl / 0.8)), pts = [new THREE.Vector3(rx, gy, rz)];
      for (let i = 1; i <= np; i++) { const u = i / np, x = rx + (sx - rx) * u, z = rz + (sz - rz) * u, hy = Math.max(groundY(x, z), yw) + 0.2; pts.push(new THREE.Vector3(x, i === 1 ? Math.max(hy, gy - 0.5) : hy, z)); }
      const cur = new THREE.CatmullRomCurve3(pts), g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.TubeGeometry(cur, Math.max(40, np * 4), 0.05, 8, false), new THREE.MeshLambertMaterial({ color: 0x1f6fe0, emissive: 0x0a2a55 })));
      const dm = new THREE.MeshBasicMaterial({ color: 0xe8fbff }), dg = new THREE.SphereGeometry(0.07, 6, 5), drops = []; for (let k = 0; k < 18; k++) { const d = new THREE.Mesh(dg, dm); g.add(d); drops.push(d); }
      TR.group.add(g); TR.sh = { g, cur, drops, key, nextRip: 0 };
    }
    if (!TR.shGear || TR.shGear.parent !== TR.group) { TR.shGear = new THREE.Sprite(gearMat()); TR.shGear.scale.set(1.44, 1.44, 1); TR.group.add(TR.shGear); }   /* เครื่องหมายเฟืองเหนือรถตอนปล่อย เหมือนรถปล่อยลูกกุ้ง */
    TR.shGear.visible = true; TR.shGear.position.set(px, groundY(px, pz) + 4.6, pz);
    const now = performance.now(), h = TR.sh, run = ((window.__pond3dCfg || {}).speed || 0) > 0; h.clk = (h.clk || 0) + (run ? Math.min(100, now - (h.last || now)) : 0); h.last = now;   /* เวลาหยุด = น้ำไม่ไหล (เจ้าของสั่ง 2026-12-22) */
    h.drops.forEach((d, k) => { const u = ((h.clk / 900) + k / h.drops.length) % 1; d.position.copy(h.cur.getPoint(u)); });
    if (run && now > h.nextRip) { h.nextRip = now + 700; const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 6, 32), new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.9 })); m.rotation.x = Math.PI / 2; m.position.set(rel.x, yw + 0.12, rel.z); TR.group.add(m); TR.fx.push({ m, t0: now }); }
  }
  window.__p3TruckPick = null;   // sim.js ตั้ง id รถที่กำลังให้เลือกจุดปล่อย (แล้วแตะผิวน้ำ)
  function trSpotFromTap(e) {
    if (!S || !S.cfg) return;
    const yw = -MAXD + S.cfg.water, pt = new THREE.Vector3(); if (!tapRay.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -yw), pt)) return;
    const nw = waterN(yw), n = nrm(pt.x, pt.z), ref = REF(); let x = pt.x, z = pt.z, ok = true, why = '';
    if (n >= nw) { const dOut = (n - nw) * ref; if (dOut > 10) { ok = false; why = 'far'; } else { const k = (nw - 2.5 / ref) / n; x = pt.x * k; z = pt.z * k; } }
    else { const dIn = (nw - n) * ref; if (dIn > 15) { ok = false; why = 'deep'; } }
    if (ok) { const me = window.__p3TruckPick; (((window.__pond3dCfg || {}).trucks) || []).forEach((o) => { if (o.id !== me && o.st !== 'gone' && o.spot && Math.hypot(x - o.spot.x, z - o.spot.z) < 8) { ok = false; why = 'near'; } }); }
    if (window.__onTruckSpot) window.__onTruckSpot(window.__p3TruckPick, ok ? x : null, ok ? z : null, why, Math.atan2(z, x));
  }
  window.__p3Refresh = () => { if (open && S && !refreshQ) { refreshQ = true; requestAnimationFrame(() => { refreshQ = false; if (open && S) buildWater(getCfg()); }); } };
  function moveTo(e) {   // ลากอุปกรณ์ไปวางบนผิวน้ำ (จำกัดให้อยู่ในน้ำ)
    if (moveId && String(moveId).indexOf('__b') === 0) { bldMoveTo(e); return; }
    tapRay.setFromCamera(ptrNdc(e), R.camera); const me = (S.cfg.equip || []).find((q) => q.id === moveId), ground = me && !!GROUND_T[me.type];
    const inRes = (me && me.pond === 'reservoir') || moveId === '__relRC' || moveId === '__relRM', yw = ground ? 0.4 : (inRes ? -MAXD + (S.cfg.resLevel || 0) : -MAXD + S.cfg.water), pt = new THREE.Vector3();
    if (!tapRay.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -yw), pt)) return;
    let x = pt.x, z = pt.z;
    if (ground) { x = Math.max(F.x0 + 6, Math.min(F.x1 - 6, x)); z = Math.max(F.z0 + 6, Math.min(F.z1 - 6, z)); }
    else if (inRes && F.res) { const n = F.res.n(x, z), lim = 0.86 * Math.min(1, waterNb(F.res, yw)); if (n > lim) { x = F.res.cx + (x - F.res.cx) * lim / n; z = F.res.cz + (z - F.res.cz) * lim / n; } }
    else { const n = nrm(x, z), lim = 0.86 * Math.min(1, waterN(yw)); if (n > lim) { x *= lim / n; z *= lim / n; } }
    if (window.__onEquipMove) window.__onEquipMove(moveId, x, z);
    // ลากแล้วภาพไม่หน่วง (เจ้าของแจ้ง 2026-12-10): วงนำทางขยับตามนิ้วทุกเฟรมทันที ส่วนฉากน้ำที่สร้างใหม่ทั้งฉาก (หนัก) สร้างใหม่แค่ ~7 ครั้ง/วินาที และสร้างครบอีกครั้งตอนปล่อย
    moveGhostAt(x, z, yw);
    const now = performance.now(), wait = 140 - (now - moveRefT);
    if (wait <= 0) { clearTimeout(moveRefTm); moveRefTm = null; moveRefT = now; window.__p3Refresh(); } else if (!moveRefTm) moveRefTm = setTimeout(() => { moveRefTm = null; moveRefT = performance.now(); if (moveId) window.__p3Refresh(); }, wait);
  }
  cv.addEventListener('pointerdown', (e) => { tapStart = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  function tryTap(e) {
    if (window.__p3NoTap) return; if (!tapStart || !S || !S.picks) return;
    { const tch = e.pointerType === 'touch'; if (Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) > (tch ? 18 : 8) || performance.now() - tapStart.t > (tch ? 900 : 500)) return; }   // นิ้วบนมือถือขยับ/แตะนานกว่าเมาส์ → ผ่อนเกณฑ์ 'แตะ' (เจ้าของแจ้ง 2026-12-16: แตะยอไม่ค่อยติด)
    if (moveId) return;
    tapRay.setFromCamera(ptrNdc(e), R.camera);
    if (!DR.on && !window.__spectate && thiefHit(e)) { if (window.__onThiefTap) window.__onThiefTap(); return; }
    if (window.__p3FetchPick && !DR.on && !window.__spectate) { fetchFromTap(); return; }
    if (!DR.on && !window.__spectate && window.__onWorkerTap && !window.__p3RitualPick && !window.__p3TruckPick && !window.__p3SaltPick) { const wn = workerHit(); if (wn) { window.__onWorkerTap(wn); return; } }
    if (!DR.on && !window.__spectate && window.__onDogTap && !window.__p3RitualPick && !window.__p3TruckPick && !window.__p3SaltPick && dogHit(e)) { if (DOG.gift && window.__dogGiftClaim) { DOG.gift = false; window.__dogGiftClaim(); } else window.__onDogTap(); return; }
    if (!DR.on && !window.__spectate && DH.g && DH.g.parent && window.__onDogHouseTap && !window.__p3RitualPick && !window.__p3TruckPick && !window.__p3SaltPick) { DH.g.updateMatrixWorld(true); if (tapRay.intersectObject(DH.g, true)[0]) { window.__onDogHouseTap(); return; } }
    // รถทีมลาก: ไม่ใช่รถให้ขับ แตะ = สั่งงานลากกุ้ง (เจ้าของสั่ง 2026-12-20)
    if (!DR.on && !window.__spectate && S.vehicles && window.__onFlushTap && !window.__p3RitualPick && !window.__p3TruckPick) { const fc = S.vehicles.find((v) => v.key === 'flushCrew' && v.pick && tapRay.intersectObject(v.pick, false)[0]); if (fc) { window.__onFlushTap(); return; } }
    if (!DR.on && !window.__spectate && S.vehicles && window.__onDragCrewTap && !window.__p3RitualPick && !window.__p3TruckPick) { const dc = S.vehicles.find((v) => v.pick && /team-pickup/.test(v.key || '') && tapRay.intersectObject(v.pick, false)[0]); if (dc) { window.__onDragCrewTap(); return; } }
    if (!DR.on && window.__driveOn === true && !window.__spectate && S.vehicles && S.vehicles.length && !window.__p3RitualPick && !window.__p3TruckPick) { const vv = S.vehicles.find((v) => v.pick && tapRay.intersectObject(v.pick, false)[0]); if (vv) { if (vv.rig === 't' && window.__onSaltTap) { window.__onSaltTap(S.vehicles.indexOf(vv)); return; } driveEnter(vv); return; } }   // แตะที่ตัวรถกระบะ = ขึ้นรถขับ (เจ้าของสั่ง 2026-12-17)
    if (S.hvPumpPick && !window.__p3RitualPick && !window.__p3TruckPick && !window.__spectate && window.__onHvPumpTap) { S.hvPumpPick.parent.updateMatrixWorld(true); if (tapRay.intersectObject(S.hvPumpPick, false)[0] && window.__onHvPumpTap()) return; }   // โหมดรอจับ: แตะเครื่องสูบ = หน้าต่างคุมเครื่อง
    if (S.whPick && !window.__p3RitualPick && !window.__p3TruckPick && !window.__spectate && window.__onWarehouseTap) { S.whPick.parent.updateMatrixWorld(true); if (tapRay.intersectObject(S.whPick, false)[0]) { window.__onWarehouseTap(); return; } }   // แตะโกดังอาหาร = เปิดหน้าต่างอาหารกุ้ง
    if (S.shedPick && !window.__p3RitualPick && !window.__p3TruckPick && !window.__spectate && window.__onShedTap) { gh_update: { S.shedPick.parent.updateMatrixWorld(true); if (tapRay.intersectObject(S.shedPick, false)[0]) { window.__onShedTap(); return; } } }   // แตะที่โรงคัด = เปิด/ปิดไฟโรงคัด (เจ้าของสั่ง 2026-12-18)
    if (window.__p3RitualPick) { ritualFromTap(); return; }
    if (window.__p3SaltPick) { saltSpotFromTap(); return; }
    if (window.__p3TruckPick) { const ch = TR.picks && TR.picks.length ? tapRay.intersectObjects(TR.picks, false)[0] : null; if (ch && ch.object.userData.truckId === window.__p3TruckPick && window.__onTruckPickCancel) { window.__onTruckPickCancel(); return; } trSpotFromTap(e); return; }
    { const th = TR.picks && TR.picks.length ? tapRay.intersectObjects(TR.picks, false)[0] : null; if (th) { if (window.__onTruckTap) window.__onTruckTap(th.object.userData.truckId); return; } }
    // (เจ้าของสั่ง 2026-12-15) ตัดการแตะที่ตัวนกกาน้ำ — แตะอุปกรณ์แล้วไปติดไล่นก ; ไล่นกใช้ปุ่ม "ไล่นก" ที่กะพริบด้านล่างจอแทน (ฟังก์ชัน birdTapAt ยังอยู่ ไม่ถูกเรียกจากการแตะ)
    const hits = tapRay.intersectObjects(S.picks, false); let hit = hits[0]; const th = hits.find((q) => q.object.userData.kind === 'tray' || q.object.userData.kind === 'ntu'); if (th) hit = th;   // ยอมีลำดับก่อน (วางอยู่ในวงเครื่องหว่าน/ใกล้เครื่องอื่นได้)
    if (window.__onEquipTap) window.__onEquipTap(hit ? hit.object.userData.eqId : null);
    if (!hit) dogCallAsk(e); else { const c = $('dogCall'); if (c) c.remove(); }
  }
  const up = (e) => { if (e.type === 'pointerup') tryTap(e); ptrs.delete(e.pointerId); if (!ptrs.size) drag = null; stopWalk(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointermove', (e) => { if (window.__p3RitualPick && S && S.cfg && R) { tapRay.setFromCamera(ptrNdc(e), R.camera); const rc = ritualCalc(); if (rc) TR.ritHover = rc; } });
  cv.addEventListener('pointermove', (e) => {
    const prev = ptrs.get(e.pointerId); if (!prev) return;
    if (mode === 'top' && moveId) { moveTo(e); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); return; }
    if (mode === 'top') {
      if (ptrs.size >= 2) {   // บีบนิ้วซูม
        const other = Array.from(ptrs.entries()).find(([id]) => id !== e.pointerId)[1];
        const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        if (d0 > 5 && d1 > 5) { orb.dist *= d0 / d1; clampDist(); }
        { let mx = (e.clientX - prev.x) / 2, my = (e.clientY - prev.y) / 2; if (portraitMq.matches) { const t = mx; mx = my; my = -t; } panBy(mx, my); }
      } else {
        let dx = e.clientX - prev.x, dy = e.clientY - prev.y;
        if (portraitMq.matches) { const t = dx; dx = dy; dy = -t; }
        if (panMode || e.buttons & 6 || e.shiftKey) { panBy(dx, dy); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); return; }
        orb.az -= dx * 0.006; orb.pol = Math.max(0.12, Math.min(1.45, orb.pol - dy * 0.005));
      }
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); return;
    }
    if (!drag || mode !== 'explore') return;
    if (!keys.f && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 10) clearTimeout(walkT);
    let dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    if (portraitMq.matches) { const t = dx; dx = dy; dy = -t; }
    view.yaw += dx * 0.006; view.pitch = Math.max(-1.2, Math.min(1.2, view.pitch + dy * 0.006));
  });
  cv.addEventListener('wheel', (e) => { if (mode !== 'top') return; e.preventDefault(); orb.dist *= Math.exp(e.deltaY * 0.001); clampDist(); }, { passive: false });
  if (window.ResizeObserver) new ResizeObserver(() => { resize(); if (open && S) setMode(btnKey); }).observe($('pond3d')); else window.addEventListener('resize', resize);
})();
