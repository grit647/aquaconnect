// pond-fx.js — เอฟเฟกต์บ่อ: ฟองอากาศ, น้ำไหลลงจากท่อ+ละอองกระเซ็น, การเคลื่อนไหวของกุ้ง (three.js r149)
// เขียนโดย Gemini ตามสเปกของเรา (2026-11-29) • พี่ใหญ่ตรวจแล้ว: ไม่มีการเรียกเครือข่าย/eval, เป็นโค้ดกราฟิกล้วน
(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2.0;

  // ตัวสุ่มคงที่ในช่วง [0, 1)
  function hash1(n) {
    var s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  // รวม uniforms ของ clipping เข้ากับ uniforms ของเรา
  function makeUniforms(custom) {
    return THREE.UniformsUtils.merge([THREE.UniformsLib.clipping, custom]);
  }

  // (A) ฟองอากาศลอยขึ้นจากก้นบ่อสู่ผิวน้ำ
  function createBubbles(opts) {
    opts = opts || {};
    var count = opts.count != null ? opts.count : 400;
    var center = opts.center || { x: 0, z: 0 };
    var radius = opts.radius != null ? opts.radius : 4.0;
    var floorY = opts.floorY != null ? opts.floorY : 0.0;
    var surfaceY = opts.surfaceY != null ? opts.surfaceY : 2.0;
    var size = opts.size != null ? opts.size : 0.12;
    var color = new THREE.Color(opts.color != null ? opts.color : 0xbbeeff);

    var geometry = new THREE.BufferGeometry();
    var positions = new Float32Array(count * 3);
    var seeds = new Float32Array(count * 4); // x: เฟส, y: สเกลความเร็ว, z: สเกลขนาด, w: เฟสส่าย

    for (var i = 0; i < count; i++) {
      var r = radius * Math.sqrt(hash1(i * 4 + 1));
      var theta = hash1(i * 4 + 2) * TWO_PI;
      positions[i * 3] = center.x + Math.cos(theta) * r;
      positions[i * 3 + 1] = floorY;
      positions[i * 3 + 2] = center.z + Math.sin(theta) * r;

      seeds[i * 4] = hash1(i * 4 + 3);
      seeds[i * 4 + 1] = 0.65 + 0.7 * hash1(i * 4 + 4);
      seeds[i * 4 + 2] = 0.55 + 0.85 * hash1(i * 4 + 5);
      seeds[i * 4 + 3] = hash1(i * 4 + 6) * TWO_PI;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    geometry.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(center.x, (floorY + surfaceY) * 0.5, center.z),
      Math.max(radius, Math.abs(surfaceY - floorY)) + 1.0
    );

    var uniforms = makeUniforms({
      uTime: { value: 0.0 },
      uFloorY: { value: floorY },
      uSurfaceY: { value: surfaceY },
      uSize: { value: size },
      uPixelRatio: { value: typeof window !== 'undefined' ? (window.devicePixelRatio || 1.0) : 1.0 },
      uColor: { value: color }
    });

    var vertexShader = [
      'attribute vec4 aSeed;',
      'uniform float uTime;',
      'uniform float uFloorY;',
      'uniform float uSurfaceY;',
      'uniform float uSize;',
      'uniform float uPixelRatio;',
      'varying float vAlpha;',
      '#include <clipping_planes_pars_vertex>',
      'void main() {',
      '  float life = fract(aSeed.x + uTime * 0.22 * aSeed.y);',
      '  float span = max(0.001, uSurfaceY - uFloorY);',
      '  vec3 pos = position;',
      '  pos.y = uFloorY + life * span;',
      '  float wobbleFreq = 2.4 + aSeed.y * 1.5;',
      '  float wobbleAmp = 0.045 * (0.4 + 0.6 * life);',
      '  pos.x += sin(uTime * wobbleFreq + aSeed.w) * wobbleAmp;',
      '  pos.z += cos(uTime * (wobbleFreq * 0.87) + aSeed.w * 1.3) * wobbleAmp;',
      '  float fadeIn = smoothstep(0.0, 0.1, life);',
      '  float fadeOut = 1.0 - smoothstep(0.78, 1.0, life);',
      '  vAlpha = fadeIn * fadeOut;',
      '  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);',
      '  gl_Position = projectionMatrix * mvPosition;',
      '  float dist = max(0.1, -mvPosition.z);',
      '  gl_PointSize = clamp((uSize * aSeed.z * uPixelRatio * 420.0) / dist, 1.5, 96.0);',
      '  #include <clipping_planes_vertex>',
      '}'
    ].join('\n');

    var fragmentShader = [
      'uniform vec3 uColor;',
      'varying float vAlpha;',
      '#include <clipping_planes_pars_fragment>',
      'void main() {',
      '  #include <clipping_planes_fragment>',
      '  vec2 uv = gl_PointCoord * 2.0 - 1.0;',
      '  float d2 = dot(uv, uv);',
      '  if (d2 > 1.0) discard;',
      '  float d = sqrt(d2);',
      '  float rim = smoothstep(0.45, 0.92, d) * (1.0 - smoothstep(0.92, 1.0, d));',
      '  float core = (1.0 - d2) * 0.35;',
      '  float spec = exp(-dot(uv - vec2(-0.32, -0.32), uv - vec2(-0.32, -0.32)) * 18.0) * 0.85;',
      '  float alpha = clamp((rim * 0.85 + core + spec) * vAlpha, 0.0, 1.0);',
      '  vec3 col = mix(uColor, vec3(1.0), clamp(spec + rim * 0.4, 0.0, 1.0));',
      '  gl_FragColor = vec4(col, alpha * 0.75);',
      '}'
    ].join('\n');

    var material = new THREE.ShaderMaterial({
      uniforms: uniforms, vertexShader: vertexShader, fragmentShader: fragmentShader,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, clipping: true
    });

    var points = new THREE.Points(geometry, material);
    points.frustumCulled = false;

    return {
      object: points,
      update: function (t) { uniforms.uTime.value = t; }
    };
  }

  // (B) น้ำไหลลงจากปากท่อ + วงละอองกระเซ็น/ฟองตรงจุดตกกระทบ
  function createInletFlow(opts) {
    opts = opts || {};
    var mouth = opts.mouth ? opts.mouth.clone() : new THREE.Vector3(0, 1.5, 0);
    var surfaceY = opts.surfaceY != null ? opts.surfaceY : 0.0;
    var width = opts.width != null ? opts.width : 0.5;

    var group = new THREE.Group();
    var dropHeight = Math.max(0.05, mouth.y - surfaceY);
    var topRadius = width * 0.46;
    var bottomRadius = width * 0.68;

    // 1) สายน้ำตก: กระบอกปลายบานแบบเปิด
    var streamGeo = new THREE.CylinderGeometry(topRadius, bottomRadius, dropHeight, 24, 16, true);
    var streamUniforms = makeUniforms({
      uTime: { value: 0.0 },
      uColorDeep: { value: new THREE.Color(0x5ec8f8) },
      uColorFoam: { value: new THREE.Color(0xeafaff) }
    });

    var streamVert = [
      'uniform float uTime;',
      'varying vec2 vUv;',
      'varying vec3 vNormalView;',
      'varying vec3 vViewDir;',
      '#include <clipping_planes_pars_vertex>',
      'void main() {',
      '  vUv = uv;',
      '  vec3 pos = position;',
      '  float fall = 1.0 - uv.y;',
      '  float wave = sin(uv.x * 18.84955 + uTime * 7.0) * 0.025 + cos(uv.y * 12.0 + uTime * 9.5) * 0.02;',
      '  pos.xz += normal.xz * wave * (0.3 + 0.7 * fall);',
      '  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);',
      '  vNormalView = normalize(normalMatrix * normal);',
      '  vViewDir = normalize(-mvPosition.xyz);',
      '  gl_Position = projectionMatrix * mvPosition;',
      '  #include <clipping_planes_vertex>',
      '}'
    ].join('\n');

    var streamFrag = [
      'uniform float uTime;',
      'uniform vec3 uColorDeep;',
      'uniform vec3 uColorFoam;',
      'varying vec2 vUv;',
      'varying vec3 vNormalView;',
      'varying vec3 vViewDir;',
      '#include <clipping_planes_pars_fragment>',
      'float hash21(vec2 p) {',
      '  p = fract(p * vec2(123.34, 456.21));',
      '  p += dot(p, p + 45.32);',
      '  return fract(p.x * p.y);',
      '}',
      'float noise(vec2 p) {',
      '  vec2 i = floor(p);',
      '  vec2 f = fract(p);',
      '  f = f * f * (3.0 - 2.0 * f);',
      '  float a = hash21(i);',
      '  float b = hash21(i + vec2(1.0, 0.0));',
      '  float c = hash21(i + vec2(0.0, 1.0));',
      '  float d = hash21(i + vec2(1.0, 1.0));',
      '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
      '}',
      'void main() {',
      '  #include <clipping_planes_fragment>',
      '  float flow1 = noise(vec2(vUv.x * 14.0, vUv.y * 5.0 + uTime * 4.2));',
      '  float flow2 = noise(vec2(vUv.x * 26.0 + 3.1, vUv.y * 9.0 + uTime * 6.8));',
      '  float stripes = smoothstep(0.45, 0.92, flow1 * 0.65 + flow2 * 0.45);',
      '  float fresnel = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.6);',
      '  float impactFoam = smoothstep(0.28, 0.0, vUv.y) * (0.4 + 0.6 * flow2);',
      '  float topEdge = smoothstep(1.0, 0.94, vUv.y);',
      '  float foam = clamp(stripes * 0.8 + impactFoam + fresnel * 0.35, 0.0, 1.0);',
      '  vec3 col = mix(uColorDeep, uColorFoam, foam);',
      '  float alpha = clamp((0.36 + foam * 0.55) * topEdge, 0.0, 0.92);',
      '  gl_FragColor = vec4(col, alpha);',
      '}'
    ].join('\n');

    var streamMat = new THREE.ShaderMaterial({
      uniforms: streamUniforms, vertexShader: streamVert, fragmentShader: streamFrag,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, clipping: true
    });

    var streamMesh = new THREE.Mesh(streamGeo, streamMat);
    streamMesh.position.set(mouth.x, mouth.y - dropHeight * 0.5, mouth.z);
    group.add(streamMesh);

    // 2) ละอองกระเซ็น/ฟองวงแหวนที่จุดตกกระทบ
    var splashCount = 220;
    var splashGeo = new THREE.BufferGeometry();
    var splashPos = new Float32Array(splashCount * 3);
    var splashSeeds = new Float32Array(splashCount * 4); // x: มุม, y: เฟส, z: ความเร็ว, w: ขนาด/โค้ง

    for (var i = 0; i < splashCount; i++) {
      splashPos[i * 3] = mouth.x;
      splashPos[i * 3 + 1] = surfaceY;
      splashPos[i * 3 + 2] = mouth.z;

      splashSeeds[i * 4] = hash1(i * 5 + 11) * TWO_PI;
      splashSeeds[i * 4 + 1] = hash1(i * 5 + 12);
      splashSeeds[i * 4 + 2] = 0.65 + 0.7 * hash1(i * 5 + 13);
      splashSeeds[i * 4 + 3] = 0.5 + 0.9 * hash1(i * 5 + 14);
    }

    splashGeo.setAttribute('position', new THREE.BufferAttribute(splashPos, 3));
    splashGeo.setAttribute('aSeed', new THREE.BufferAttribute(splashSeeds, 4));
    splashGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(mouth.x, surfaceY, mouth.z), width * 3.0 + 1.0);

    var splashUniforms = makeUniforms({
      uTime: { value: 0.0 },
      uBaseRadius: { value: bottomRadius * 0.85 },
      uSpread: { value: width * 1.15 },
      uHopHeight: { value: Math.min(0.45, Math.max(0.14, dropHeight * 0.22)) },
      uPixelRatio: { value: typeof window !== 'undefined' ? (window.devicePixelRatio || 1.0) : 1.0 },
      uColor: { value: new THREE.Color(0xe6f9ff) }
    });

    var splashVert = [
      'attribute vec4 aSeed;',
      'uniform float uTime;',
      'uniform float uBaseRadius;',
      'uniform float uSpread;',
      'uniform float uHopHeight;',
      'uniform float uPixelRatio;',
      'varying float vAlpha;',
      '#include <clipping_planes_pars_vertex>',
      'void main() {',
      '  float t = fract(aSeed.y + uTime * (1.25 * aSeed.z));',
      '  float ang = aSeed.x + sin(uTime * 0.7 + aSeed.x) * 0.15;',
      '  float radial = uBaseRadius + uSpread * pow(t, 0.72) * aSeed.z;',
      '  float arc = 4.0 * t * (1.0 - t) * uHopHeight * (0.45 + 0.75 * aSeed.w);',
      '  vec3 pos = position;',
      '  pos.x += cos(ang) * radial;',
      '  pos.z += sin(ang) * radial;',
      '  pos.y += arc;',
      '  vAlpha = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.65, 1.0, t));',
      '  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);',
      '  gl_Position = projectionMatrix * mvPosition;',
      '  float dist = max(0.1, -mvPosition.z);',
      '  gl_PointSize = clamp((38.0 * aSeed.w * uPixelRatio) / dist, 1.5, 64.0);',
      '  #include <clipping_planes_vertex>',
      '}'
    ].join('\n');

    var splashFrag = [
      'uniform vec3 uColor;',
      'varying float vAlpha;',
      '#include <clipping_planes_pars_fragment>',
      'void main() {',
      '  #include <clipping_planes_fragment>',
      '  vec2 uv = gl_PointCoord * 2.0 - 1.0;',
      '  float d2 = dot(uv, uv);',
      '  if (d2 > 1.0) discard;',
      '  float soft = pow(1.0 - d2, 1.5);',
      '  gl_FragColor = vec4(uColor, soft * vAlpha * 0.85);',
      '}'
    ].join('\n');

    var splashMat = new THREE.ShaderMaterial({
      uniforms: splashUniforms, vertexShader: splashVert, fragmentShader: splashFrag,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, clipping: true
    });

    var splashPoints = new THREE.Points(splashGeo, splashMat);
    splashPoints.frustumCulled = false;
    group.add(splashPoints);

    return {
      object: group,
      update: function (t) { streamUniforms.uTime.value = t; splashUniforms.uTime.value = t; },
      dispose: function () { streamGeo.dispose(); streamMat.dispose(); splashGeo.dispose(); splashMat.dispose(); }
    };
  }

  // (C) การเคลื่อนไหวของกุ้งตามดัชนี: คลานช้าๆ บนพื้น + ว่ายพุ่งสั้นๆ เป็นช่วง (ไม่สร้างออบเจ็กต์ใหม่ในฟังก์ชัน)
  function shrimpMotion(i, t, out) {
    var s1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453;
    s1 -= Math.floor(s1);
    var s2 = Math.sin(i * 78.233 + 4.56) * 43758.5453;
    s2 -= Math.floor(s2);
    var s3 = Math.sin(i * 39.425 + 7.89) * 43758.5453;
    s3 -= Math.floor(s3);
    var s4 = Math.sin(i * 93.989 + 2.34) * 43758.5453;
    s4 -= Math.floor(s4);

    // รอบพุ่งว่าย ~6–9.5 วินาที ต่อตัว
    var period = 6.0 + s1 * 3.5;
    var u = t / period + s2;
    var cyc = u - Math.floor(u);

    var bIn = cyc / 0.10;
    if (bIn > 1.0) bIn = 1.0;
    bIn = bIn * bIn * (3.0 - 2.0 * bIn);

    var bOut = (0.28 - cyc) / 0.18;
    if (bOut < 0.0) bOut = 0.0;
    if (bOut > 1.0) bOut = 1.0;
    bOut = bOut * bOut * (3.0 - 2.0 * bOut);

    var burst = bIn * bOut;

    var baseRate = 0.22 + s3 * 0.14;
    var phase = t * baseRate + s4 * TWO_PI + burst * (0.45 + 0.25 * s1);

    var rx = 0.55 + s1 * 0.45;
    var rz = 0.55 + s2 * 0.45;
    var subAmp = 0.18 + s3 * 0.10;
    var subFreq = 2.3 + s4 * 0.7;

    var p2 = phase * subFreq + s1 * TWO_PI;
    var dx = Math.cos(phase) * rx + Math.cos(p2) * subAmp;
    var dz = Math.sin(phase * 0.83 + s2 * 3.14) * rz + Math.sin(p2 * 1.15) * subAmp;

    var vx = -Math.sin(phase) * rx - Math.sin(p2) * subAmp * subFreq;
    var vz = Math.cos(phase * 0.83 + s2 * 3.14) * rz * 0.83 + Math.cos(p2 * 1.15) * subAmp * subFreq * 1.15;

    var maxLift = 0.22 + s3 * 0.12;
    var dy = burst * maxLift + (1.0 - burst) * 0.008 * Math.abs(Math.sin(t * 5.0 + s4 * 6.28));

    var dBurst = (cyc < 0.10) ? 1.0 : (cyc < 0.28 ? -0.65 : 0.0);
    var pitch = dBurst * (0.28 + 0.12 * s2) * (burst > 0.01 ? (0.35 + 0.65 * burst) : 0.0);

    out.dx = dx;
    out.dz = dz;
    out.dy = dy;
    out.yaw = Math.atan2(vx, vz);
    out.pitch = pitch;
    return out;
  }

  global.PondFX = { createBubbles: createBubbles, createInletFlow: createInletFlow, shrimpMotion: shrimpMotion };
})(typeof window !== 'undefined' ? window : this);
