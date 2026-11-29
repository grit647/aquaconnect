// ฉาก 3 มิติของ "บ่อเลี้ยง" — 3 มุมมอง: ท็อปวิว / ภาพตัด / สำรวจพื้นบ่อ (ต้นแบบ ยังไม่ผูกกับแกนจำลองเคมี/กุ้ง)
// หน้าตาตามภาพต้นแบบของเจ้าของ (2026-11-29): บ่อทรงสี่เหลี่ยมมุมโค้ง คันดินทรายกว้างลาดลงสู่น้ำ ท่อน้ำเข้ามุมซ้ายบน
// ท่อระบายกลางบ่อ แท่นให้อาหาร+สะพานทางเดินฝั่งขวา ถังกลมสีฟ้าริมซ้าย — ขนาดบ่อตามไร่ (1 ไร่ = 1,600 ตร.ม., กว้าง:ยาว = 2:3)
// ตั้งค่าผ่าน window.__pond3dCfg = { rai, pe (บ่อปูผ้า PE), water (ระดับน้ำ ม. 0 = บ่อแห้ง), shrimp (จำนวนกุ้ง 0 = ยังไม่ปล่อย), pumping (กำลังสูบเข้าบ่อเลี้ยง) }
// ระดับน้ำ/การสูบอัปเดตสดขณะเปิดดู (ไม่ต้องสร้างฉากใหม่ทั้งหมด)
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const MAXD = 3.0, P = 5, RAMP = 4, TOP = 5, OUT = 3, MARGIN = 14;   // ลึกสุด • ความโค้งมุม (superellipse) • ความกว้างลาดคัน/หลังคัน/ลาดนอก (ม.) • พื้นรอบนอก
  let L = 60, WD = 40;                                                // ยาว x กว้าง (ม.) — คำนวณจากไร่
  const A = () => L / 2, B = () => WD / 2;
  const nrm = (x, z) => Math.pow(Math.pow(Math.abs(x) / A(), P) + Math.pow(Math.abs(z) / B(), P), 1 / P);   // n = 1 คือขอบบ่อ
  const REF = () => Math.sqrt(A() * B());
  const sstep = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const floorY = (x, z) => -MAXD + 0.6 * Math.min(1, nrm(x, z));      // ก้นบ่อ: ลึก 3.0 ตรงกลาง ตื้นขึ้นเป็น 2.4 ที่ขอบ
  function terrainY(x, z) {
    const n = nrm(x, z); if (n <= 1) return -MAXD + 0.6 * n;
    const d = (n - 1) * REF();
    if (d < RAMP) return -2.4 + 2.8 * sstep(d / RAMP);               // ลาดคันด้านใน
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
  const NOTES = {
    top: 'มองรอบบ่อ — ลากนิ้วเพื่อหมุน/เอียงมุม (เริ่มต้นเอียง 45°) • บีบสองนิ้ว/เลื่อนล้อเมาส์เพื่อซูม • เอียงลงมามากๆ จะเห็นอุปกรณ์เป็น 3 มิติ',
    explore: 'สำรวจพื้นบ่อ — ลากนิ้วเพื่อมอง • แตะค้างบนภาพเพื่อเดินไปข้างหน้า',
  };
  let S = null, R = null, mode = 'top', raf = 0, open = false, staticKey = '', lastChk = 0, lastTod = 0;
  const keys = { f: 0, s: 0 };
  const view = { yaw: Math.PI / 2, pitch: -0.15, x: -10, z: 0 };

  function getCfg() { const c = window.__pond3dCfg || {}; return { rai: c.rai || 1.5, pe: !!c.pe, water: Math.max(0, c.water || 0), shrimp: c.shrimp || 0, pumping: !!c.pumping, species: c.species || 'vannamei' }; }
  const keyOf = (c) => c.rai + '|' + c.pe + '|' + (c.shrimp > 0) + '|' + c.species;
  function disposeObj(o) { o.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); }); }
  function mkMat(m) { S.clipped.push(m); return m; }
  // พื้นผิวจากภาพที่ Gemini สร้าง (public/sim-assets) — โหลดครั้งเดียวแล้วใช้ซ้ำ; repeat = 1 / ความกว้างของแผ่น (เมตร)
  function tex(name, tileM) {
    R.tex = R.tex || {};
    if (!R.tex[name]) { const t = new THREE.TextureLoader().load('/sim-assets/' + name); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, R.renderer.capabilities.getMaxAnisotropy()); R.tex[name] = t; }
    const t = R.tex[name]; t.repeat.set(1 / tileM, 1 / tileM); return t;
  }
  // ภาพอุปกรณ์มุมบน (PNG โปร่งใส) วางแบนบนพื้น — ใช้แทนรูปทรงเรขาคณิตเฉพาะ "ท็อปวิว" (โหมดภาพตัด/สำรวจยังใช้รูปทรง 3 มิติ)
  function img(name) {
    R.img = R.img || {};
    if (!R.img[name]) { const t = new THREE.TextureLoader().load('/sim-assets/' + name); t.anisotropy = Math.min(8, R.renderer.capabilities.getMaxAnisotropy()); R.img[name] = t; }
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

  // ---------- ส่วนที่ไม่เปลี่ยนตามระดับน้ำ: ภูมิประเทศ คันบ่อ ท่อ ถัง ท่อระบาย แท่น ----------
  function buildStatic(cfg) {
    if (!R) {
      const renderer = new THREE.WebGLRenderer({ canvas: $('pond3dCanvas'), antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.localClippingEnabled = true;
      R = { renderer, camera: new THREE.PerspectiveCamera(50, 2, 0.1, 900) };
    }
    if (S) { disposeObj(S.scene); S = null; }
    WD = Math.sqrt(cfg.rai * 1600 / 1.5); L = WD * 1.5;
    const scene = new THREE.Scene(), group = new THREE.Group(); scene.add(group);
    S = { scene, group, clip: new THREE.Plane(new THREE.Vector3(0, 0, -1), 0), clipped: [], cfg, water: null, wheels: [], shrimp: null, sp: [], dust: null, stream: null, splash: null, waterCut: null, hasWater: false, dummy: new THREE.Object3D(), dummy2: new THREE.Object3D(), prim: new THREE.Group(), decals: new THREE.Group(), primTall: new THREE.Group(), decalsTall: new THREE.Group(), decalSets: [], explSet: null, fx: [], dimMats: [], env: null, sky: null, amb: null, sun: null, dim: 1, wprim: null, wdec: null };
    group.add(S.prim, S.decals, S.primTall, S.decalsTall);
    S.amb = new THREE.AmbientLight(0xfff3e2, 0.72); scene.add(S.amb);
    const sun = new THREE.DirectionalLight(0xffe9cc, 0.62); sun.position.set(30, 70, 40); scene.add(sun); S.sun = sun;

    // ภูมิประเทศ (พื้นบ่อ + ลาดคัน + หลังคัน + พื้นนอก) ใช้สีตามโซน
    const W = L + 2 * (RAMP + TOP + OUT + MARGIN), D = WD + 2 * (RAMP + TOP + OUT + MARGIN);
    const g = new THREE.PlaneGeometry(W, D, Math.min(260, Math.round(W / 0.5)), Math.min(260, Math.round(D / 0.5))); g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position, wAttr = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), n = nrm(x, z), d = (n - 1) * REF();       // d = ระยะจากขอบบ่อ (ม.) ติดลบ = ในบ่อ
      pos.setY(i, terrainY(x, z) + (n <= 1 && !cfg.pe ? Math.sin(x * 1.7) * Math.cos(z * 2.1) * 0.04 : 0));
      const toSand = sstep((d + 0.8) / 1.6), toGrass = sstep((d - (RAMP + TOP + 0.5)) / 3.0);
      wAttr[i * 4] = 1 - toSand; wAttr[i * 4 + 1] = toSand * (1 - toGrass); wAttr[i * 4 + 2] = toGrass;
      // เงา/ความชื้น: ขอบน้ำในบ่อเข้มขึ้น (ดินเปียก) • ลาดคันไล่แสงจากล่างขึ้นบน • หลังคันสว่าง
      let sh = 1; if (d < 0) sh = 1 - 0.28 * sstep((d + 6) / 6); else if (d < RAMP) sh = 0.72 + 0.28 * sstep(d / RAMP); else if (d > RAMP + TOP) sh = 1 - 0.08 * sstep((d - RAMP - TOP) / OUT);
      wAttr[i * 4 + 3] = sh;
    }
    g.setAttribute('aW', new THREE.BufferAttribute(wAttr, 4)); g.computeVertexNormals();
    const tF = cfg.pe ? tex('tex-floor-pe.jpg', 6) : tex('tex-floor-mud2.jpg', 5), tS = tex('tex-dike-sand2.jpg', 6), tG = tex('tex-ground-grass2.jpg', 9);
    const tmat = mkMat(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }));
    tmat.onBeforeCompile = (sh) => {
      sh.uniforms.tF = { value: tF }; sh.uniforms.tS = { value: tS }; sh.uniforms.tG = { value: tG }; sh.uniforms.rep = { value: new THREE.Vector3(1 / (cfg.pe ? 6 : 5), 1 / 6, 1 / 9) };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aW;\nvarying vec4 vW;\nvarying vec2 vXZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = aW; vXZ = position.xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vW;\nvarying vec2 vXZ;\nuniform sampler2D tF; uniform sampler2D tS; uniform sampler2D tG; uniform vec3 rep;')
        .replace('#include <map_fragment>', `
          mat2 R2 = mat2(0.8, -0.6, 0.6, 0.8);
          vec3 cf = mix(texture2D(tF, vXZ * rep.x).rgb, texture2D(tF, R2 * vXZ * rep.x * 0.21 + vec2(0.37, 0.11)).rgb, 0.5);
          vec3 cs = mix(texture2D(tS, vXZ * rep.y).rgb, texture2D(tS, R2 * vXZ * rep.y * 0.19 + vec2(0.52, 0.27)).rgb, 0.5);
          vec3 cg = mix(texture2D(tG, vXZ * rep.z).rgb, texture2D(tG, R2 * vXZ * rep.z * 0.23 + vec2(0.71, 0.43)).rgb, 0.5);
          diffuseColor.rgb *= (cf * vW.x + cs * vW.y + cg * vW.z) * vW.w;`);
    };
    group.add(new THREE.Mesh(g, tmat));

    // ฉากรอบนอก (เฉพาะโหมดมองรอบบ่อ): พื้นหญ้าต่อไปถึงขอบฟ้า + ท้องฟ้ารอบทิศจากภาพ Gemini ตามช่วงเวลา (เช้า/กลางวัน/บ่าย/เย็น/กลางคืน)
    S.env = new THREE.Group(); scene.add(S.env);
    { const gt = new THREE.TextureLoader().load('/sim-assets/tex-ground-grass2.jpg'); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(1 / 9, 1 / 9); gt.anisotropy = 4;
      const hx = L / 2 + RAMP + TOP + OUT + MARGIN - 2, hz = WD / 2 + RAMP + TOP + OUT + MARGIN - 2, ring = new THREE.Shape();   // พื้นไกล = ห่วงสี่เหลี่ยมเจาะรูตรงบริเวณภูมิประเทศหลัก (ไม่งั้นบังตัวบ่อ)
      ring.moveTo(-800, -800); ring.lineTo(800, -800); ring.lineTo(800, 800); ring.lineTo(-800, 800); ring.closePath();
      const hole = new THREE.Path(); hole.moveTo(-hx, -hz); hole.lineTo(-hx, hz); hole.lineTo(hx, hz); hole.lineTo(hx, -hz); hole.closePath(); ring.holes.push(hole);
      const far = new THREE.Mesh(new THREE.ShapeGeometry(ring).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: gt, side: THREE.DoubleSide })); far.position.y = -0.62; S.env.add(far);
      const sky = new THREE.Mesh(new THREE.CylinderGeometry(420, 420, 260, 72, 1, true), new THREE.ShaderMaterial({
        uniforms: { tA: { value: null }, tB: { value: null }, uMix: { value: 0 }, rA: { value: 5 }, rB: { value: 5 } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform sampler2D tA; uniform sampler2D tB; uniform float uMix; uniform float rA; uniform float rB; varying vec2 vUv; void main() { vec3 a = texture2D(tA, vec2(vUv.x * rA, vUv.y)).rgb; vec3 b = texture2D(tB, vec2(vUv.x * rB, vUv.y)).rgb; gl_FragColor = vec4(mix(a, b, uMix), 1.0); }',
        side: THREE.BackSide, depthWrite: false, fog: false }));
      sky.position.y = -0.6 + 130; sky.frustumCulled = false; sky.renderOrder = -10; S.env.add(sky); S.sky = sky; }

    // ท่อระบายกลางบ่อ (ตะแกรงกลม + ท่อยกระดับ)
    const dy = floorY(0, 0);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.14, 24), mkMat(new THREE.MeshLambertMaterial({ color: 0x2c3237 }))); ring.position.set(0, dy + 0.06, 0); S.prim.add(ring);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.9, 16), mkMat(new THREE.MeshLambertMaterial({ color: 0xc7ced3 }))); bell.position.set(0, dy + 0.5, 0); S.prim.add(bell);

    // แท่นให้อาหาร + สะพานทางเดินฝั่งขวา
    const px = 0.33 * L, platY = 0.6;
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.18, 20), mkMat(new THREE.MeshLambertMaterial({ color: 0xb9c0c6 }))); plat.position.set(px, platY, 0); S.prim.add(plat);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.5, 14), mkMat(new THREE.MeshLambertMaterial({ color: 0x8f989f }))); hub.position.set(px, platY + 0.3, 0); S.prim.add(hub);
    const bx1 = dxAt(RAMP + 1.5), bLen = bx1 - px, bridge = new THREE.Mesh(new THREE.BoxGeometry(bLen, 0.14, 1.7), mkMat(new THREE.MeshLambertMaterial({ color: 0xaeb6bc })));
    bridge.position.set(px + bLen / 2, platY - 0.02, 0); S.prim.add(bridge);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {   // ขายึดแท่นถึงก้นบ่อ
      const lx = px + sx * 1.0, lz = sz * 1.0, h = platY - floorY(lx, lz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, h, 6), mkMat(new THREE.MeshLambertMaterial({ color: 0x6f777d }))); leg.position.set(lx, floorY(lx, lz) + h / 2, lz); S.prim.add(leg);
    });

    // ถังกลมสีฟ้าริมซ้าย + ท่อสั้นต่อลงบ่อ
    const tx = -dxAt(RAMP + 1.2);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 2.3, 28), mkMat(new THREE.MeshLambertMaterial({ color: 0x2f6fe0 }))); tank.position.set(tx, 0.4 + 1.15, 0); S.primTall.add(tank);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.25, 28), mkMat(new THREE.MeshLambertMaterial({ color: 0x3f80f0 }))); lid.position.set(tx, 0.4 + 2.4, 0); S.primTall.add(lid);
    S.primTall.add(cylBetween(new THREE.Vector3(tx + 1.5, 0.9, 0), new THREE.Vector3(-A() * 0.99, 0.5, 0), 0.22, 0xa4acb3));

    // ท่อน้ำเข้ามุมซ้ายบน (พาดข้ามคัน เทน้ำลงบ่อ)
    const dFar = RAMP + TOP + OUT + 6, E = new THREE.Vector3(-A() * 0.78, 0.9, -B() * 0.78);
    S.primTall.add(cylBetween(new THREE.Vector3(-dxAt(dFar), 2.6, -dzAt(dFar)), E, 0.24, 0xa0a9b2));
    const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.4, 14), mkMat(new THREE.MeshLambertMaterial({ color: 0x6f777d }))); mouth.position.copy(E); mouth.lookAt(E.x + 1, E.y - 0.4, E.z + 1); mouth.rotateX(Math.PI / 2); S.primTall.add(mouth);
    S.pipeEnd = E;
    decal('eq-drain.png', 3.8, 3.8, 0, dy + 1.0, 0, 0, S.decals);
    decal('eq-platform-disc.png', 3.6, 3.6 * 280 / 275, px, platY + 0.6, 0, 0, S.decals);
    { const len = Math.max(1, bx1 - px - 1.6), bt = new THREE.TextureLoader().load('/sim-assets/eq-bridge-strip.png'); bt.wrapS = THREE.RepeatWrapping; bt.repeat.x = len / (1.9 * 212 / 102);
      const bmat = new THREE.MeshBasicMaterial({ map: bt, transparent: true, alphaTest: 0.06, side: THREE.DoubleSide }); S.dimMats.push(bmat); const bm = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.9).rotateX(-Math.PI / 2), bmat); bm.position.set(px + 1.6 + len / 2, platY + 0.5, 0); S.decals.add(bm); }
    decal('eq-tank.png', 5.0, 5.0 * 502 / 482, tx, 3.1, 0, 0, S.decalsTall);
    { // ท่อน้ำเข้า: ย่อเหลือ ~55% ของขนาดเดิม ปลายท่อฝั่งบ่อคงที่เดิม (สั้นลงจากด้านนอก) + เงาตกกระทบบนคัน
      const s0x = -dxAt(dFar), s0z = -dzAt(dFar), dx = E.x - s0x, dz = E.z - s0z, dh = Math.hypot(dx, dz), size = dh / (1.414 * 0.9) * 0.55;
      const ux = dx / dh, uz = dz / dh, half = size * 1.414 * 0.9 / 2, cx = E.x - ux * half, cz = E.z - uz * half, rot = Math.PI / 4 - Math.atan2(dz, dx);
      shadowDecal('eq-inlet-pipe.png', size, size, cx - 1.0, 0.46, cz - 0.8, rot, S.decals, 0.3);
      decal('eq-inlet-pipe.png', size, size, cx, 2.4, cz, rot, S.decalsTall); }
    shadowDecal('eq-tank.png', 5.0, 5.0 * 502 / 482, tx - 1.4, 0.47, -1.1, 0, S.decals, 0.32);
    shadowDecal('eq-platform-disc.png', 3.6, 3.6 * 280 / 275, px - 0.9, platY - 0.05, -0.7, 0, S.decals, 0.28);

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
      const N = 420; S.shrimp = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 8, 6).scale(1, 0.28, 0.28), mkMat(new THREE.MeshLambertMaterial({ color: 0xf29a8a })), N);
      while (S.sp.length < N) { const x = (Math.random() - 0.5) * L, z = (Math.random() - 0.5) * WD; if (nrm(x, z) < 0.86) S.sp.push({ x, z, r: Math.random() * 6.28, ph: Math.random() * 6.28 }); }
      group.add(S.shrimp);
      const SP = { vannamei: ['shrimp-top.png', 512 / 479], blacktiger: ['shrimp-tiger-top.png', 193 / 512], prawn: ['shrimp-giant-prawn-top.png', 314 / 512] };
      const mk = (key, ids) => { const [file, asp] = SP[key], w = asp >= 1 ? 1.5 : 1.5 * asp, h = asp >= 1 ? 1.5 / asp : 1.5;
        const dm = new THREE.MeshBasicMaterial({ map: img(file), transparent: true, alphaTest: 0.06, side: THREE.DoubleSide }); S.dimMats.push(dm); const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), dm, Math.max(1, ids.length)); group.add(mesh); S.decalSets.push({ mesh, ids }); };
      const all = Array.from({ length: N }, (_, i) => i);
      { const g2 = new THREE.PlaneGeometry(0.62, 0.62 * 413 / 512), m2 = new THREE.MeshBasicMaterial({ map: img('shrimp-side.png'), transparent: true, alphaTest: 0.06, side: THREE.DoubleSide });
        S.dimMats.push(m2); S.explSet = new THREE.InstancedMesh(g2, m2, N); S.explSet.visible = false; group.add(S.explSet); }
      if (cfg.species === 'mix') { mk('vannamei', all.filter((i) => i % 3 !== 0)); mk('prawn', all.filter((i) => i % 3 === 0)); }
      else mk(cfg.species === 'blacktiger' ? 'blacktiger' : 'vannamei', all);
    }
    staticKey = keyOf(cfg); orb.set = false;
    view.x = -L / 6; view.z = 0; view.yaw = Math.PI / 2; view.pitch = -0.15;
    buildWater(cfg);
  }

  // ---------- ส่วนที่เปลี่ยนตามระดับน้ำ/การสูบ: ผิวน้ำ เครื่องตีน้ำ ตะกอน น้ำไหลจากท่อ ----------
  function buildWater(cfg) {
    if (S.water) {   // เอาของเก่าออก (รวมวัสดุที่ผูกกับระนาบตัด)
      S.group.remove(S.water); const mats = new Set(); S.water.traverse((m) => { if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => mats.add(x)); });
      S.clipped = S.clipped.filter((m) => !mats.has(m)); disposeObj(S.water);
    }
    S.wprim = null; S.wdec = null;
    const wg = new THREE.Group(), yw = -MAXD + cfg.water, has = cfg.water > 0.01; S.hasWater = has; S.cfg = cfg; S.wheels = []; S.dust = null; S.fx = []; S.waterCut = null;
    if (has) {
      const nw = waterN(yw), shape = new THREE.Shape(superPts(nw, 200));
      const eg = new THREE.ExtrudeGeometry(shape, { depth: cfg.water, bevelEnabled: false, curveSegments: 1 }); eg.rotateX(-Math.PI / 2);
      const water = new THREE.Mesh(eg, mkMat(window.PondWater ? PondWater.createMaterial({ color: 0x2aa0d8, opacity: 0.55 }) : new THREE.MeshBasicMaterial({ map: tex('tex-water.jpg', 9), color: 0xbfe8ff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide })));
      water.position.y = -MAXD; wg.add(water); S.waterMat = water.material;
      // หน้าตัดน้ำ
      const X = S.X, prof = []; for (let x = A() * nw; x >= -A() * nw - 0.01; x -= (2 * A() * nw) / 120) prof.push([x, Math.min(yw, terrainY(x, 0))]);
      const wat = new THREE.Shape(); prof.forEach(([x, y], i) => (i ? wat.lineTo(x, y) : wat.moveTo(x, y))); wat.lineTo(-A() * nw, yw); wat.lineTo(A() * nw, yw); wat.closePath();
      const wm = new THREE.Mesh(new THREE.ShapeGeometry(wat), new THREE.MeshBasicMaterial({ color: 0x2a8fc8, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })); wm.position.z = 0.02; wm.visible = false; wg.add(wm); S.waterCut = wm;
      // เครื่องตีน้ำ
      const wprim = new THREE.Group(), wdec = new THREE.Group(); wg.add(wprim, wdec); S.wprim = wprim; S.wdec = wdec;
      const n = Math.max(2, Math.min(10, Math.round(cfg.rai * 2))), per = Math.ceil(n / 2), lim = 0.8 * Math.min(1, nw);
      for (let i = 0; i < n; i++) {
        const row = i % 2, col = Math.floor(i / 2), x = ((col + 0.5) / per - 0.5) * (L - 12), z = (row ? 1 : -1) * WD * 0.24; if (nrm(x, z) > lim) continue;
        const g = new THREE.Group(); g.position.set(x, yw + 0.05, z);
        g.add(new THREE.Mesh(new THREE.BoxGeometry(3, 0.5, 1), mkMat(new THREE.MeshLambertMaterial({ color: 0xe8e8e8 }))));
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 2.6, 8), mkMat(new THREE.MeshLambertMaterial({ color: 0xf59e0b }))); wh.rotation.z = Math.PI / 2; wh.position.y = 0.2; g.add(wh);
        S.wheels.push(wh); wprim.add(g); if (window.PondFX) addFx(PondFX.createBubbles({ count: 70, center: { x, z }, radius: 1.3, floorY: Math.max(floorY(x, z) + 0.05, yw - 1.1), surfaceY: yw, size: 0.1 }), wg); shadowDecal('eq-aerator.png', 4.6, 4.6 * 278 / 512, x - 0.6, yw + 0.1, z - 0.5, 0, wdec, 0.3); decal('eq-aerator.png', 4.6, 4.6 * 278 / 512, x, yw + 0.12, z, 0, wdec);
      }
      // ตะกอนลอย
      const cnt = 600, pa = new Float32Array(cnt * 3); let k = 0;
      while (k < cnt) { const x = (Math.random() - 0.5) * L, z = (Math.random() - 0.5) * WD; if (nrm(x, z) > 0.95 * Math.min(1, nw)) continue; pa[k * 3] = x; pa[k * 3 + 1] = -MAXD + Math.random() * cfg.water; pa[k * 3 + 2] = z; k++; }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pa, 3));
      S.dust = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xcfe9f5, size: 0.06, transparent: true, opacity: 0.6 })); wg.add(S.dust);
    }
    // น้ำไหลลงจากปากท่อ (เฉพาะตอนกำลังสูบเข้าบ่อเลี้ยง)
    if (cfg.pumping && window.PondFX) {
      const E = S.pipeEnd, mx = E.x + 0.5, mz = E.z + 0.5;
      addFx(PondFX.createInletFlow({ mouth: new THREE.Vector3(mx, E.y, mz), surfaceY: has ? yw : floorY(mx, mz), width: 0.5 }), wg);
    }
    S.water = wg; S.group.add(wg); applyVisuals();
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
  function skyTex(key) {
    R.sky = R.sky || {};
    if (!R.sky[key]) { const t = new THREE.TextureLoader().load('/sim-assets/sky-' + key + '.jpg', (tx) => { tx.userData.asp = tx.image.width / tx.image.height; }); t.wrapS = THREE.MirroredRepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.userData.asp = 2.2; R.sky[key] = t; }
    return R.sky[key];
  }
  function todApply(h) {
    if (!S || !S.env) return;
    let i = 0; while (i < LIGHT.length - 2 && h >= LIGHT[i + 1][0]) i++;
    const a = LIGHT[i], b = LIGHT[i + 1], f = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0])));
    const L2 = (x, y) => x + (y - x) * f, col = (x, y) => _c1.setHex(x).lerp(_c2.setHex(y), f);
    S.amb.color.copy(col(a[1], b[1])); S.amb.intensity = L2(a[2], b[2]);
    S.sun.color.copy(col(a[3], b[3])); S.sun.intensity = L2(a[4], b[4]);
    const ang = (h - 6) / 12 * Math.PI, up = Math.sin(ang); S.sun.position.set(-Math.cos(ang) * 60, up > 0.12 ? up * 70 : 40, 25);   // กลางวัน: แดดเคลื่อนตะวันออก→ตะวันตก • กลางคืน: แสงจันทร์นิ่ง
    const fog = new THREE.Color().copy(col(a[5], b[5])), dim = L2(a[6], b[6]); S.dim = dim;
    S.dimMats.forEach((m) => m.color.setScalar(dim));
    if (S.waterMat && S.waterMat.uniforms && S.waterMat.uniforms.uDim) { S.waterMat.uniforms.uDim.value = dim; S.waterMat.uniforms.uSun.value = Math.min(1.3, L2(a[4], b[4]) / 0.7); }
    const seg = SKY_SEG.find((s) => h >= s[0] && h < s[1]) || SKY_SEG[0], t = (h - seg[0]) / (seg[1] - seg[0]);
    const u = S.sky.material.uniforms, ta = skyTex(seg[2]), tb = skyTex(seg[3]), cyc = (2 * Math.PI * 420) / 260;
    u.tA.value = ta; u.tB.value = tb; u.rA.value = cyc / (ta.userData.asp || 2.2); u.rB.value = cyc / (tb.userData.asp || 2.2);
    u.uMix.value = seg[2] === seg[3] ? 0 : (t * t * (3 - 2 * t));
    if (mode === 'top') {
      S.scene.background = fog; if (!S.fogTop) S.fogTop = new THREE.FogExp2(0xffffff, 0.0011); S.fogTop.color.copy(fog); S.scene.fog = S.fogTop;
    }
  }
  const FLAT_POL = 0.5;   // เอียงน้อยกว่า ~29° = มองเกือบตรงลง → ใช้ภาพวางแบน; เอียงมากกว่านั้นใช้รูปทรง 3 มิติ + กุ้งภาพมุมข้างหันหากล้อง
  const orb = { az: 0, pol: Math.PI / 4, dist: 90, d0: 90, set: false };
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
    S.prim.visible = explore; S.primTall.visible = explore || tilt; S.decals.visible = !explore; S.decalsTall.visible = flat;
    if (S.wprim) { S.wprim.visible = explore; S.wdec.visible = !explore; }
    S.decalSets.forEach((d) => { d.mesh.visible = flat; }); if (S.explSet) S.explSet.visible = !flat;
    if (S.shrimp) S.shrimp.visible = false;
    todApply(hourNow());
    S.group.scale.y = 1;
  }

  function resize() {
    if (!R) return;
    const box = $('pond3d'), w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
    R.renderer.setSize(w, h, false); R.camera.aspect = w / h; R.camera.updateProjectionMatrix();
  }

  function fitDist() { const asp = R.camera.aspect || 2, k = 0.933; return Math.max((L + 36) / (k * asp), (WD + 36) / k) * 0.92; }
  function placeOrbit() {
    const c = R.camera, sp = Math.sin(orb.pol), ty = -1.2; c.up.set(0, 1, 0);
    c.position.set(orb.dist * sp * Math.sin(orb.az), ty + orb.dist * Math.cos(orb.pol), orb.dist * sp * Math.cos(orb.az)); c.lookAt(0, ty, 0);
  }
  function setMode(m) {
    mode = m;
    Array.from(document.querySelectorAll('[data-p3]')).forEach((b) => b.classList.toggle('on', b.dataset.p3 === m));
    $('p3Note').textContent = NOTES[m] + (S.hasWater ? '' : ' • (บ่อยังไม่มีน้ำ — ต้องสูบน้ำเข้าก่อน)');
    applyVisuals();
    const c = R.camera;
    if (m === 'top') { orb.d0 = fitDist(); if (!orb.set) { orb.dist = orb.d0; orb.pol = Math.PI / 4; orb.az = 0; orb.set = true; } placeOrbit(); applyVisuals(); }
    else { c.up.set(0, 1, 0); c.rotation.order = 'YXZ'; }
  }

  function frame(t) {
    if (!open) return; raf = requestAnimationFrame(frame);
    const c = R.camera, time = t / 1000;
    if (time - lastChk > 0.3) {   // ระดับน้ำ/การสูบเปลี่ยน → สร้างเฉพาะส่วนน้ำใหม่ (ถ้าขนาดบ่อ/กุ้งเปลี่ยนค่อยสร้างทั้งฉาก)
      lastChk = time; const nc = getCfg();
      if (keyOf(nc) !== staticKey) { buildStatic(nc); setMode(mode); }
      else if (Math.abs(nc.water - S.cfg.water) > 0.004 || nc.pumping !== S.cfg.pumping) { buildWater(nc); $('p3Note').textContent = NOTES[mode] + (S.hasWater ? '' : ' • (บ่อยังไม่มีน้ำ — ต้องสูบน้ำเข้าก่อน)'); }
    }
    if (window.PondWater && S.waterMat && S.waterMat.uniforms) PondWater.update(S.waterMat, time);
    if (R.tex && R.tex['tex-water.jpg']) { const wt = R.tex['tex-water.jpg']; wt.offset.x = (time * 0.012) % 1; wt.offset.y = (time * 0.007) % 1; }
    S.wheels.forEach((w) => { w.rotation.x = time * 6; });
    S.fx.forEach((f) => f.update(time));
    if (time - lastTod > 0.2) { lastTod = time; todApply(hourNow()); }
    if (mode === 'top') { placeOrbit(); if ((orb.pol < FLAT_POL) !== S.flat) applyVisuals(); }
    if (S.flat && S.decalSets.length) {   // กุ้งภาพวางแบน (มองเกือบตรงลง)
      S.decalSets.forEach((set) => {
        set.ids.forEach((id, k) => { const s = S.sp[id], m = mo(id, time); S.dummy2.position.set(s.x + m.dx, floorY(s.x, s.z) + 0.15 + m.dy, s.z + m.dz); S.dummy2.rotation.set(0, m.yaw + Math.PI, 0); S.dummy2.updateMatrix(); set.mesh.setMatrixAt(k, S.dummy2.matrix); });
        set.mesh.instanceMatrix.needsUpdate = true;
      });
    }
    if (S.explSet && S.explSet.visible) {   // กุ้งภาพมุมข้าง หันหากล้องเสมอ (โหมดสำรวจ และโหมดมองรอบบ่อที่เอียงมาก)
      const face = mode === 'explore' ? view.yaw : orb.az, sz = mode === 'explore' ? 1 : Math.max(1, orb.dist / 45);
      for (let i = 0; i < S.sp.length; i++) { const s = S.sp[i], m = mo(i, time); S.dummy2.position.set(s.x + m.dx, floorY(s.x, s.z) + 0.2 * sz + m.dy, s.z + m.dz); S.dummy2.rotation.set(0, face, 0); S.dummy2.scale.set((i % 2 ? 1 : -1) * (0.85 + (i % 5) * 0.06) * sz, sz, 1); S.dummy2.updateMatrix(); S.explSet.setMatrixAt(i, S.dummy2.matrix); }
      S.dummy2.scale.set(1, 1, 1); S.explSet.instanceMatrix.needsUpdate = true;
    }
    if (mode === 'explore') {
      if (keys.f) { const sp = 7 / 60; view.x += -Math.sin(view.yaw) * sp; view.z += -Math.cos(view.yaw) * sp; const n = nrm(view.x, view.z); if (n > 0.94) { view.x *= 0.94 / n; view.z *= 0.94 / n; } }
      c.position.set(view.x, floorY(view.x, view.z) + 0.55, view.z);
      c.rotation.set(view.pitch, view.yaw, 0);
    }
    R.renderer.render(S.scene, c);
  }

  function openPond() {
    if (typeof THREE === 'undefined') { alert('โหลดตัวแสดงผล 3 มิติไม่สำเร็จ ลองรีเฟรชหน้า'); return; }
    $('pond3d').hidden = false; open = true;
    try { const cfg = getCfg(); if (!S || keyOf(cfg) !== staticKey) buildStatic(cfg); else buildWater(cfg); } catch (e) { console.error(e); $('pond3d').hidden = true; open = false; alert('เครื่อง/เบราว์เซอร์นี้เปิด 3 มิติไม่ได้'); return; }
    resize(); setMode(mode); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }
  function closePond() { clearTimeout(walkT); open = false; cancelAnimationFrame(raf); $('pond3d').hidden = true; keys.f = keys.s = 0; }

  // ----- ปุ่ม/การควบคุม -----
  Array.from(document.querySelectorAll('[data-p3]')).forEach((b) => b.addEventListener('click', () => S && setMode(b.dataset.p3)));
  $('p3Back').addEventListener('click', closePond);
  window.__openPond3d = openPond;

  // ควบคุมด้วยนิ้ว/เมาส์ (ถือแนวตั้ง เวทีถูกหมุน 90° → สลับแกนให้ตรงกับภาพ)
  //  • โหมดมองรอบบ่อ: ลาก 1 นิ้ว = หมุนรอบ/เอียงมุม • บีบ 2 นิ้ว/ล้อเมาส์ = ซูม
  //  • โหมดสำรวจพื้นบ่อ: ลาก = มอง • แตะค้าง = เดินไปข้างหน้า
  let drag = null, walkT = null; const cv = $('pond3dCanvas'); const portraitMq = window.matchMedia('(orientation: portrait)');
  const ptrs = new Map();
  const stopWalk = () => { clearTimeout(walkT); keys.f = 0; };
  const clampDist = () => { orb.dist = Math.max(10, Math.min(orb.d0 * 2.2, orb.dist)); };
  cv.addEventListener('pointerdown', (e) => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }; cv.setPointerCapture(e.pointerId);
    if (mode === 'explore') walkT = setTimeout(() => { keys.f = 1; }, 350);
  });
  const up = (e) => { ptrs.delete(e.pointerId); if (!ptrs.size) drag = null; stopWalk(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointermove', (e) => {
    const prev = ptrs.get(e.pointerId); if (!prev) return;
    if (mode === 'top') {
      if (ptrs.size >= 2) {   // บีบนิ้วซูม
        const other = Array.from(ptrs.entries()).find(([id]) => id !== e.pointerId)[1];
        const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        if (d0 > 5 && d1 > 5) { orb.dist *= d0 / d1; clampDist(); }
      } else {
        let dx = e.clientX - prev.x, dy = e.clientY - prev.y;
        if (portraitMq.matches) { const t = dx; dx = dy; dy = -t; }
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
  if (window.ResizeObserver) new ResizeObserver(() => { resize(); if (open && S) setMode(mode); }).observe($('pond3d')); else window.addEventListener('resize', resize);
})();
