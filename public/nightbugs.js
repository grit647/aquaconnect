/* แมลงกลางคืนรอบแสงไฟ (เจ้าของสั่ง 2026-12-23): แมลงเม่า แมลงเล็ก ผีเสื้อกลางคืน หิ่งห้อย — สุ่มชนิด/จำนวนใหม่ทุกคืน
   ค้างคาวบินโฉบกินแมลง (รูปจากเจ้าของ sim-assets/bat-top.png กระพือปีกจริง)
   ภาพอย่างเดียว ไม่มีผลกับการเลี้ยง ; เบา: แมลงชนิดละ 1 จุดรวม + ค้างคาวไม่เกิน 4 ตัว */
(function () {
  'use strict';
  /* key, ขนาด (ม.), จำนวนต่อดวง [ต่ำสุด,สูงสุด], โอกาสมีในคืนนั้น, รัศมีบิน, ความเร็ว */
  const KINDS = [
    { k: 'alate', size: 0.62, n: [6, 26], p: 0.6, r: 1.6, v: 2.6 },
    { k: 'gnat', size: 0.3, n: [10, 34], p: 0.85, r: 1.1, v: 4.2 },
    { k: 'moth', size: 0.9, n: [1, 5], p: 0.45, r: 2.2, v: 1.3 },
    { k: 'firefly', size: 0.85, n: [4, 14], p: 0.5, r: 5, v: 0.35 },
  ];
  const MAX = 160;   /* เพดานต่อชนิด รวมทุกดวง */
  const rnd = (a, b) => a + Math.random() * (b - a);
  function planNight() {
    const list = KINDS.map((d) => (Math.random() < d.p ? Math.round(rnd(d.n[0], d.n[1])) : 0));
    if (!list.some((n) => n > 0)) list[1] = 12;
    return list;
  }
  function tex(kind) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const oval = (x, y, rx, ry, a, col) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(rx, ry); g.beginPath(); g.arc(0, 0, 1, 0, 6.2832); g.restore(); g.fillStyle = col; g.fill(); };
    if (kind === 'alate') { oval(19, 25, 19, 7, 0.5, 'rgba(255,245,215,.75)'); oval(45, 25, 19, 7, -0.5, 'rgba(255,245,215,.75)'); oval(32, 36, 6, 15, 0, '#8a5a2b'); }
    else if (kind === 'moth') { oval(19, 27, 18, 13, 0.4, '#c9b08a'); oval(45, 27, 18, 13, -0.4, '#c9b08a'); oval(22, 43, 11, 9, -0.5, '#a98d68'); oval(42, 43, 11, 9, 0.5, '#a98d68'); oval(32, 34, 5, 17, 0, '#5f4a33'); }
    else { const ff = kind === 'firefly', r = g.createRadialGradient(32, 32, 1, 32, 32, 30); r.addColorStop(0, ff ? 'rgba(250,255,190,1)' : 'rgba(60,45,30,1)'); r.addColorStop(ff ? 0.25 : 0.4, ff ? 'rgba(190,255,70,.9)' : 'rgba(215,200,160,.85)'); r.addColorStop(1, ff ? 'rgba(120,255,40,0)' : 'rgba(215,200,160,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }
    return new THREE.CanvasTexture(c);
  }
  let B = null, batTex = null;
  /* ค้างคาว: ปีกซ้าย-ลำตัว-ปีกขวา ตัดจากรูปเดียว ปีกพับขึ้นลงที่ขอบลำตัว ; หัว = ทิศ -z */
  const BAT_W = 1.5, BAT_H = BAT_W * 226 / 418, BODY = 0.13, BAT_MAX = 4;
  function strip(u0, u1, pivot) {
    const g = new THREE.PlaneGeometry((u1 - u0) * BAT_W, BAT_H), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * (u1 - u0));
    g.translate(((u0 + u1) / 2 - 0.5 - pivot) * BAT_W, 0, 0); g.rotateX(-Math.PI / 2); return g;
  }
  function makeBats(group) {
    if (!batTex) batTex = new THREE.TextureLoader().load('/sim-assets/bat-top.png');
    const mat = new THREE.MeshBasicMaterial({ map: batTex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide });
    const geo = [strip(0, 0.5 - BODY, -BODY), strip(0.5 - BODY, 0.5 + BODY, 0), strip(0.5 + BODY, 1, BODY)];
    const list = []; for (let i = 0; i < BAT_MAX; i++) {
      const obj = new THREE.Group(), left = new THREE.Mesh(geo[0], mat), body = new THREE.Mesh(geo[1], mat), right = new THREE.Mesh(geo[2], mat);
      left.position.x = -BODY * BAT_W; right.position.x = BODY * BAT_W; obj.add(left, body, right); obj.visible = false; obj.renderOrder = 47; group.add(obj);
      list.push({ obj, left, right, a: rnd(0, 6.28), c: rnd(0, 6.28), w: rnd(0.8, 1.25) * (Math.random() < 0.5 ? -1 : 1), hop: rnd(8, 15), flap: rnd(15, 21) });
    }
    return list;
  }
  function batPos(q, sources, t, out) {
    const k = t / q.hop + q.a, i = Math.floor(k), f = Math.min(1, (k - i) * q.hop / 3), e = f * f * (3 - 2 * f);   /* ย้ายไปหากินเสาถัดไปแบบนุ่มนวล */
    const A = sources[(((i - 1) % sources.length) + sources.length) % sources.length], Z = sources[i % sources.length];
    const rad = 0.3 + 5 * Math.abs(Math.sin(t * 0.55 * q.w + q.c)), ang = t * 1.35 * q.w + q.a;   /* รัศมีหด = โฉบเข้าฝูงแมลง */
    return out.set(A.x + (Z.x - A.x) * e + Math.cos(ang) * rad, A.y + (Z.y - A.y) * e + 0.2 + Math.sin(t * 1.7 + q.c) * 1.3 * Math.min(1, rad / 2.5), A.z + (Z.z - A.z) * e + Math.sin(ang * 1.3) * rad);
  }
  function build(scene) {
    const group = new THREE.Group(); scene.add(group);
    const layers = KINDS.map((d) => {
      const geo = new THREE.BufferGeometry(), pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 3).fill(1);
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setDrawRange(0, 0);
      const mat = new THREE.PointsMaterial({ map: tex(d.k), size: d.size, transparent: true, depthWrite: false, vertexColors: true, blending: d.k === 'firefly' ? THREE.AdditiveBlending : THREE.NormalBlending });
      const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 46; group.add(pts);
      const bugs = []; for (let i = 0; i < MAX; i++) bugs.push({ a: rnd(0, 6.28), b: rnd(0, 6.28), c: rnd(0, 6.28), w: rnd(0.6, 1.5) * (Math.random() < 0.5 ? -1 : 1), r: rnd(0.35, 1), h: rnd(-1, 1) });
      return { d, pts, pos, col, geo, bugs };
    });
    B = { scene, group, layers, bats: makeBats(group), batN: 0, night: null, plan: null, lampMix: [] };
  }
  /* sources = ตำแหน่งหลอดไฟที่ติดอยู่ [{x,y,z}] ; night = เลขคืน (null = กลางวัน) ; t = วินาที */
  function tick(scene, sources, t, night, lowQ) {
    if (night == null || !sources.length) { if (B) B.group.visible = false; return; }
    if (!B || B.scene !== scene) build(scene);
    if (B.night !== night) { B.night = night; B.plan = planNight(); B.lampMix = []; B.batN = Math.random() < 0.8 ? 1 + Math.floor(Math.random() * BAT_MAX) : 0; }
    B.group.visible = true;
    const prey = [];
    B.bats.forEach((q, i) => {
      q.obj.visible = i < B.batN; if (!q.obj.visible) return;
      const now = batPos(q, sources, t, q.obj.position), nx = batPos(q, sources, t + 0.06, new THREE.Vector3()); prey.push(now);
      q.obj.rotation.y = Math.atan2(-(nx.x - now.x), -(nx.z - now.z)); q.obj.rotation.x = Math.max(-0.5, Math.min(0.5, (nx.y - now.y) * 3));
      const glide = Math.sin(t * 0.9 + q.c) > 0.75, th = glide ? 0.12 : Math.sin(t * q.flap + q.a) * 0.75;   /* กระพือ สลับร่อน */
      q.right.rotation.z = th; q.left.rotation.z = -th;
    });
    B.layers.forEach((L, ki) => {
      const d = L.d, ff = d.k === 'firefly'; let n = 0;
      for (let s = 0; s < sources.length && n < MAX; s++) {
        const mix = B.lampMix[s * 4 + ki] || (B.lampMix[s * 4 + ki] = rnd(0.4, 1.4));   /* แต่ละดวงมากน้อยไม่เท่ากัน */
        const want = Math.min(MAX - n, Math.round(B.plan[ki] * mix * (lowQ ? 0.4 : 1))), src = sources[s];
        for (let i = 0; i < want; i++, n++) {
          const q = L.bugs[n], sp = t * d.v * q.w, rad = d.r * q.r * (1 + 0.35 * Math.sin(t * 0.7 + q.c)), j = n * 3;
          L.pos[j] = src.x + Math.cos(sp + q.a) * rad + (ff ? 0 : Math.sin(t * 7.3 * q.w + q.b) * 0.18);
          L.pos[j + 2] = src.z + Math.sin(sp * 1.17 + q.b) * rad + (ff ? 0 : Math.cos(t * 6.1 * q.w + q.c) * 0.18);
          L.pos[j + 1] = ff ? Math.max(0.3, src.y - 4.2 + q.h * 1.6 + Math.sin(t * 0.8 + q.c) * 0.5) : src.y + q.h * d.r * 0.55 + Math.sin(sp * 2.3 + q.c) * 0.35;
          for (let p = 0; p < prey.length; p++) { const dx = L.pos[j] - prey[p].x, dy = L.pos[j + 1] - prey[p].y, dz = L.pos[j + 2] - prey[p].z; if (dx * dx + dy * dy + dz * dz < 0.16) q.gone = t + rnd(0.8, 2); }   /* ค้างคาวกิน: หายไปสักพัก */
          if (q.gone > t) L.pos[j + 1] = -100;
          const lit = ff ? Math.pow(Math.max(0, Math.sin(t * (1.3 + q.r) + q.a * 3)), 3) : 1;   /* หิ่งห้อยกะพริบ */
          L.col[j] = L.col[j + 1] = L.col[j + 2] = lit;
        }
      }
      L.geo.setDrawRange(0, n); L.pts.visible = n > 0; L.geo.attributes.position.needsUpdate = true; L.geo.attributes.color.needsUpdate = true;
    });
  }
  window.__nightBugs = { tick, state: () => B && { night: B.night, plan: B.plan, drawn: B.layers.map((L) => L.geo.drawRange.count), bats: B.batN, eaten: B.layers.reduce((a, L) => a + L.bugs.filter((q) => q.gone).length, 0), visible: B.group.visible } };
})();
