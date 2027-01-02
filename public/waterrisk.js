/* ความเสี่ยงของค่าน้ำ 6 ช่อง (เจ้าของสั่ง 2026-12-29) : สูตรจากไฟล์ Excel ของเจ้าของ (ชีท DATA) ; แสดงอย่างเดียว ไม่มีผลต่อกุ้ง */
(function () {
  'use strict';
  /* ค่ามาตรฐานตามความเค็ม 0..45 ppt = [อัลคาไลน์, แคลเซียม, แมกนีเซียม] */
  var T = [];
  [[3, 100, 80, 30], [6, 120, 120, 150], [4, 130, 200, 300], [3, 150, 250, 450], [5, 160, 350, 600], [5, 170, 400, 700], [10, 180, 400, 800], [10, 180, 450, 900]]
    .forEach(function (g) { for (var i = 0; i < g[0]; i++) T.push([g[1], g[2], g[3]]); });
  var NAMES = ['EMS', 'ตัวแดง', 'หัวเหลือง', 'ตะคริว/ตัวขุ่น', 'ลอกคราบนิ่ม', 'EHP/ATM'];
  var SUB = ['Early Mortality Syndrome', 'Red Disease', 'Yellow Head Disease', 'Cramp / Cloudy Body', 'Soft Shell', 'EHP / ATM'];
  /* x = { am, pm } แต่ละรอบ = { ph, temp, alk, ca, mg, sal, age } ; สูตรที่ใช้ pH เช้าดูค่าน้ำรอบเช้า สูตรที่ใช้ pH บ่ายดูรอบบ่าย
     คืน % ต่อโรค = สัดส่วนเงื่อนไขค่าน้ำ (pH, อัลคาไลน์, Ca, Mg) ที่เข้า ; 100 = เข้าครบตามสูตร Excel
     ความเค็ม/อายุ/อุณหภูมิ เป็น "เงื่อนไขประตู" : ไม่เข้า = 0 ; null = ยังไม่มีข้อมูล */
  function evaluate(x) {
    var tmax = x.tmax != null ? x.tmax : Math.max(x.am ? x.am.temp : -99, x.pm ? x.pm.temp : -99);   /* เงื่อนไขอุณหภูมิใช้ค่าสูงสุดของวัน */
    var rule = function (v, gate, list) {
      if (!v) return null; var t = T[Math.max(0, Math.min(45, Math.round(v.sal)))]; if (!gate(v)) return 0;
      var c = list(v, t[0], t[1], t[2]); return Math.round(100 * c.filter(Boolean).length / c.length);
    };
    var any = function () { return true; }, worst = function (p, q) { return p == null ? q : q == null ? p : Math.max(p, q); };
    return [
      rule(x.pm, any, function (v, a, ca, mg) { return [v.ph < 7.7, v.alk < a, v.ca < ca, v.mg > mg]; }),
      rule(x.am, function (v) { return v.sal > 3; }, function (v, a, ca, mg) { return [v.ph > 7.8, v.ca < ca, v.mg > mg]; }),
      rule(x.am, function (v) { return v.sal < 10 && v.age < 50 && tmax > 27; }, function (v, a, ca, mg) { return [v.ph > 7.9, v.ca - ca > 180, v.mg < mg]; }),
      worst(rule(x.pm, any, function (v, a, ca, mg) { return [v.ph < 7.8, v.ca < ca, v.mg < mg]; }),
        rule(x.am, function (v) { return tmax > 32; }, function (v, a, ca, mg) { return [v.ph > 8, v.ca > ca, v.mg < mg]; })),   /* ตะคริว/ขุ่น แบบที่ 2 (เจ้าของเพิ่ม 2026-12-29) : เข้าแบบไหนก็ได้ */
      rule(x.am, function (v) { return v.age > 50; }, function (v, a, ca, mg) { return [v.ph < 7.6, v.ca < ca, v.mg < mg, v.alk < a]; }),
      rule(x.am, function (v) { return v.age < 45; }, function (v, a, ca, mg) { return [v.ph > 8, v.ca > ca, v.mg < mg]; }),
    ];
  }
  if (typeof module !== 'undefined') { module.exports = { evaluate: evaluate, TARGETS: T, NAMES: NAMES }; return; }

  var box, cells, info, last = '', NS = 'http://www.w3.org/2000/svg';
  function el(tag, text, css) { var n = document.createElement(tag); if (text) n.textContent = text; if (css) n.style.cssText = css; return n; }
  function svg(tag, at) { var n = document.createElementNS(NS, tag); for (var k in at) n.setAttribute(k, at[k]); return n; }
  function gauge() {
    var g = svg('svg', { viewBox: '0 0 100 58', width: '100%' }); g.style.cssText = 'display:block;max-width:130px;margin:2px auto 0';
    var pt = function (deg, r) { var a = deg * Math.PI / 180; return (50 - r * Math.cos(a)).toFixed(2) + ' ' + (52 - r * Math.sin(a)).toFixed(2); };
    ['#15803d', '#65a30d', '#a3b81f', '#facc15', '#f97316', '#dc2626'].forEach(function (col, i) { g.appendChild(svg('path', { d: 'M ' + pt(i * 30 + 1, 42) + ' A 42 42 0 0 1 ' + pt(i * 30 + 29, 42), stroke: col, 'stroke-width': 9, fill: 'none' })); });
    var needle = svg('line', { x1: 50, y1: 52, x2: 17, y2: 52, stroke: '#1f2a3d', 'stroke-width': 3.5, 'stroke-linecap': 'round' }); needle.style.cssText = 'transform-origin:50px 52px;transition:transform .6s';
    g.appendChild(needle); g.appendChild(svg('circle', { cx: 50, cy: 52, r: 5, fill: '#e2e8f0', stroke: '#1f2a3d', 'stroke-width': 3 }));
    return { svg: g, needle: needle };
  }
  function build() {
    var params = document.getElementById('params'); if (!params) return false;
    box = el('div', '', 'margin:10px 0 6px'); box.appendChild(el('div', 'การประเมินความเสี่ยงด้านสุขภาพกุ้ง', 'font-weight:700;margin-bottom:6px'));
    var grid = el('div', '', 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px');
    cells = NAMES.map(function (name, i) {
      var c = el('div', '', 'background:#fff;color:#1f2a3d;border-radius:10px;padding:6px 4px;text-align:center;text-shadow:none'); c.appendChild(el('div', name, 'font-size:13px;font-weight:700;line-height:1.3'));
      c.appendChild(el('div', SUB[i], 'font-size:10px;color:#64748b;line-height:1.3')); var g = gauge(); c.appendChild(g.svg);
      var v = el('div', '–', 'display:inline-block;margin-top:4px;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:700;color:#fff;background:#94a3b8'); c.appendChild(v); grid.appendChild(c); return { needle: g.needle, val: v };
    });
    info = el('div', '', 'font-size:12px;margin-bottom:6px;opacity:.85'); box.appendChild(info); box.appendChild(grid); box.appendChild(el('div', '% = สัดส่วนเงื่อนไขค่าน้ำที่เข้า • ไม่ใช่การตรวจโรค', 'font-size:11px;opacity:.6;margin-top:4px'));
    params.parentNode.insertBefore(box, params.nextSibling); return true;
  }
  function tick() {
    if (!box && !build()) return;
    var x = window.__riskIn ? window.__riskIn() : null; box.hidden = !x; if (!x) return;
    var r = x.wait ? [null, null, null, null, null, null] : evaluate(x), key = (x.wait ? 'w' : x.d + '|' + x.t0 + '|' + x.pm.age) + ':' + r.join(); if (key === last) return; last = key;
    info.textContent = x.wait ? 'รอข้อมูลครบ 1 วัน (pH เช้าและบ่าย)' : 'ข้อมูลของวันเลี้ยงที่ ' + x.pm.age;
    r.forEach(function (v, i) {
      var c = cells[i]; c.needle.style.transform = 'rotate(' + Math.round(8 + 1.64 * (v || 0)) + 'deg)';
      c.val.textContent = v == null ? 'รอข้อมูล' : v >= 100 ? 'เสี่ยง ' + v + '%' : v >= 50 ? 'เฝ้าระวัง ' + v + '%' : 'ปรกติ ' + v + '%';
      c.val.style.background = v == null ? '#94a3b8' : v >= 100 ? '#dc2626' : v >= 50 ? '#d97706' : '#16a34a';
    });
  }
  setInterval(tick, 1000);
})();
