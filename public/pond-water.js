// pond-water.js - ผิวน้ำบ่อกุ้งแบบ procedural (ShaderMaterial สำหรับ three.js r149)
// เขียนโดย Gemini ตามสเปกของเรา (2026-11-29) • พี่ใหญ่ตรวจแล้ว แก้เฉพาะจุด: ตัดการประกาศ vClipPosition ซ้ำ (chunk ของ three.js ประกาศเองอยู่แล้ว)
(function (global) {
  'use strict';
  if (!global.THREE) throw new Error('PondWater requires global THREE (r149).');
  var THREE = global.THREE;

  var VERTEX_SHADER = [
    '#include <clipping_planes_pars_vertex>',
    'varying vec3 vWorldPos;',
    'varying vec3 vWorldNormal;',
    'void main() {',
    '  vec4 worldPosition = modelMatrix * vec4(position, 1.0);',
    '  vWorldPos = worldPosition.xyz;',
    '  vWorldNormal = normalize(mat3(modelMatrix) * normal);',
    '  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);',
    '  gl_Position = projectionMatrix * mvPosition;',
    '  #include <clipping_planes_vertex>',
    '}'
  ].join('\n');

  var FRAGMENT_SHADER = [
    'precision highp float;',
    '#include <clipping_planes_pars_fragment>',
    'uniform float uTime;',
    'uniform vec3 uColor;',
    'uniform float uOpacity;',
    'uniform float uRippleScale;',
    'uniform float uSpeed;',
    'uniform float uDim;',
    'uniform float uSun;',
    'varying vec3 vWorldPos;',
    'varying vec3 vWorldNormal;',

    // hash + value noise สำหรับระลอกคลื่นหลายชั้นและแสงระยิบ
    'float hash21(vec2 p) {',
    '  p = fract(p * vec2(123.34, 456.21));',
    '  p += dot(p, p + 45.32);',
    '  return fract(p.x * p.y);',
    '}',
    'float noise2D(vec2 p) {',
    '  vec2 i = floor(p);',
    '  vec2 f = fract(p);',
    '  vec2 u = f * f * (3.0 - 2.0 * f);',
    '  float a = hash21(i);',
    '  float b = hash21(i + vec2(1.0, 0.0));',
    '  float c = hash21(i + vec2(0.0, 1.0));',
    '  float d = hash21(i + vec2(1.0, 1.0));',
    '  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);',
    '}',

    // ความสูงคลื่นตามพิกัดโลก XZ (หลายออกเทฟ)
    'float rippleHeight(vec2 xz, float t) {',
    '  float h = 0.0;',
    '  vec2 p1 = xz * 1.35 + vec2(t * 0.65, -t * 0.45);',
    '  h += sin(p1.x * 2.1 + noise2D(p1 * 0.8) * 2.4) * cos(p1.y * 1.9 - t * 0.5) * 0.42;',
    '  vec2 p2 = xz * 2.9 + vec2(-t * 0.85, t * 0.72);',
    '  h += (noise2D(p2) - 0.5) * 0.65;',
    '  vec2 p3 = xz * 6.4 + vec2(t * 1.35, t * 1.15);',
    '  h += (noise2D(p3) - 0.5) * 0.32;',
    '  vec2 p4 = xz * 13.5 + vec2(-t * 2.1, -t * 1.75);',
    '  h += (noise2D(p4) - 0.5) * 0.14;',
    '  return h;',
    '}',

    'vec3 computeRippleNormal(vec2 xz, float t, vec3 baseN) {',
    '  float eps = max(0.015, 0.035 / max(0.25, uRippleScale));',
    '  float hC = rippleHeight(xz, t);',
    '  float hX = rippleHeight(xz + vec2(eps, 0.0), t);',
    '  float hZ = rippleHeight(xz + vec2(0.0, eps), t);',
    '  float strength = 0.22 * clamp(uRippleScale, 0.1, 8.0);',
    '  vec3 pert = normalize(vec3((hC - hX) * strength / eps, 1.0, (hC - hZ) * strength / eps));',
    '  vec3 up = normalize(baseN);',
    '  if (abs(up.y) > 0.75) {',
    '    return normalize(vec3(up.x + pert.x * 0.85, sign(up.y) * max(0.45, pert.y), up.z + pert.z * 0.85));',
    '  }',
    '  return normalize(mix(up, pert, 0.35));',
    '}',

    'void main() {',
    '  #include <clipping_planes_fragment>',
    '  float t = uTime * uSpeed;',
    '  vec2 xz = vWorldPos.xz * uRippleScale;',
    '  vec3 viewVec = cameraPosition - vWorldPos;',
    '  float viewDist = max(length(viewVec), 0.0001);',
    '  vec3 V = viewVec / viewDist;',

    // รองรับมุมบน/ข้าง/ใต้น้ำ
    '  vec3 geoN = normalize(vWorldNormal);',
    '  bool underwater = dot(V, geoN) < 0.0;',
    '  vec3 surfN = underwater ? -geoN : geoN;',
    '  vec3 N = computeRippleNormal(xz, t, surfN);',

    // Fresnel (Schlick): มองตรงลงโปร่ง มองเฉียงสะท้อนท้องฟ้า
    '  float NdotV = clamp(abs(dot(N, V)), 0.0, 1.0);',
    '  float f0 = underwater ? 0.02 : 0.04;',
    '  float fresnel = f0 + (1.0 - f0) * pow(1.0 - NdotV, 4.2);',
    '  if (underwater) { fresnel *= 0.45; }',

    // สีน้ำเขียวอมฟ้าขุ่นเล็กน้อย + แสงระยิบ
    '  vec3 baseTint = mix(vec3(0.08, 0.56, 0.46), uColor, 0.55);',
    '  float shimmerA = noise2D(xz * 2.2 + vec2(t * 0.4, -t * 0.35));',
    '  float shimmerB = noise2D(xz * 5.1 - vec2(t * 0.6, t * 0.5));',
    '  float shimmer = smoothstep(0.55, 0.92, shimmerA * 0.6 + shimmerB * 0.4);',
    '  vec3 bodyColor = baseTint + vec3(0.14, 0.22, 0.19) * shimmer * 0.35;',

    '  vec3 skyColor = mix(vec3(0.66, 0.87, 0.98), vec3(0.90, 0.96, 1.0), clamp(1.0 - NdotV, 0.0, 1.0));',
    '  vec3 waterColor = mix(bodyColor, skyColor, clamp(fresnel * 0.85, 0.0, 0.85));',

    // แสงอาทิตย์สะท้อนนุ่ม ทิศ normalize(0.4, 0.8, 0.5)
    '  vec3 L = normalize(vec3(0.4, 0.8, 0.5));',
    '  vec3 H = normalize(L + V);',
    '  float NdotH = max(dot(N, H), 0.0);',
    '  float broadGlint = pow(NdotH, 36.0) * 0.24;',
    '  float crispGlint = pow(NdotH, 160.0) * 0.52;',
    '  float glintMask = underwater ? 0.15 : 1.0;',
    '  vec3 sunGlint = vec3(1.0, 0.98, 0.92) * (broadGlint + crispGlint) * glintMask;',
    '  vec3 finalColor = waterColor * uDim + sunGlint * uSun;',

    // alpha ~uOpacity มองตรงลง (เห็นพื้นบ่อ) เพิ่มเล็กน้อยตอนมองเฉียง
    '  float topDownFactor = clamp(NdotV, 0.0, 1.0);',
    '  float grazingBoost = (1.0 - topDownFactor) * 0.28;',
    '  float glintAlpha = clamp((broadGlint + crispGlint) * 0.45, 0.0, 0.25);',
    '  float alpha = clamp(uOpacity + grazingBoost + glintAlpha, 0.0, 0.94);',
    '  gl_FragColor = vec4(finalColor, alpha);',
    '}'
  ].join('\n');

  function createMaterial(opts) {
    var o = opts || {};
    var uniforms = THREE.UniformsUtils.merge([
      THREE.UniformsLib.clipping,
      {
        uTime: { value: 0.0 },
        uColor: { value: new THREE.Color(o.color !== undefined ? o.color : 0x2aa0d8) },
        uOpacity: { value: o.opacity !== undefined ? o.opacity : 0.55 },
        uRippleScale: { value: o.rippleScale !== undefined ? o.rippleScale : 1.0 },
        uSpeed: { value: o.speed !== undefined ? o.speed : 1.0 },
        uDim: { value: 1.0 },
        uSun: { value: 1.0 }
      }
    ]);
    return new THREE.ShaderMaterial({
      uniforms: uniforms, vertexShader: VERTEX_SHADER, fragmentShader: FRAGMENT_SHADER,
      transparent: true, side: THREE.DoubleSide, depthWrite: false, clipping: true, lights: false
    });
  }

  function update(material, timeSeconds) {
    if (!material || !material.uniforms || !material.uniforms.uTime) return;
    material.uniforms.uTime.value = timeSeconds;
  }

  global.PondWater = { createMaterial: createMaterial, update: update };
})(window);
