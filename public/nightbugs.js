/* แมลงกลางคืนรอบแสงไฟ (เจ้าของสั่ง 2026-12-23): แมลงเม่า แมลงเล็ก ผีเสื้อกลางคืน หิ่งห้อย — สุ่มชนิด/จำนวนใหม่ทุกคืน
   ภาพอย่างเดียว ไม่มีผลกับการเลี้ยง ; เบา: ชนิดละ 1 จุดรวม (วาดไม่เกิน 4 ครั้ง) ไม่โหลดรูปเพิ่ม */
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
  let B = null;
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
    B = { scene, group, layers, night: null, plan: null, lampMix: [] };
  }
  /* sources = ตำแหน่งหลอดไฟที่ติดอยู่ [{x,y,z}] ; night = เลขคืน (null = กลางวัน) ; t = วินาที */
  function tick(scene, sources, t, night, lowQ) {
    if (night == null || !sources.length) { if (B) B.group.visible = false; return; }
    if (!B || B.scene !== scene) build(scene);
    if (B.night !== night) { B.night = night; B.plan = planNight(); B.lampMix = []; }
    B.group.visible = true;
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
          const lit = ff ? Math.pow(Math.max(0, Math.sin(t * (1.3 + q.r) + q.a * 3)), 3) : 1;   /* หิ่งห้อยกะพริบ */
          L.col[j] = L.col[j + 1] = L.col[j + 2] = lit;
        }
      }
      L.geo.setDrawRange(0, n); L.pts.visible = n > 0; L.geo.attributes.position.needsUpdate = true; L.geo.attributes.color.needsUpdate = true;
    });
  }
  window.__nightBugs = { tick, state: () => B && { night: B.night, plan: B.plan, drawn: B.layers.map((L) => L.geo.drawRange.count), visible: B.group.visible } };
})();
