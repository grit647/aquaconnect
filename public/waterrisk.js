/* ความเสี่ยงของค่าน้ำ 6 ช่อง (เจ้าของสั่ง 2026-12-29) : สูตรจากไฟล์ Excel ของเจ้าของ (ชีท DATA) ; แสดงอย่างเดียว ไม่มีผลต่อกุ้ง */
(function () {
  'use strict';
  /* ค่ามาตรฐานตามความเค็ม 0..45 ppt = [อัลคาไลน์, แคลเซียม, แมกนีเซียม] */
  var T = [];
  [[3, 100, 80, 30], [6, 120, 120, 150], [4, 130, 200, 300], [3, 150, 250, 450], [5, 160, 350, 600], [5, 170, 400, 700], [10, 180, 400, 800], [10, 180, 450, 900]]
    .forEach(function (g) { for (var i = 0; i < g[0]; i++) T.push([g[1], g[2], g[3]]); });
  var NAMES = ['EMS', 'ตัวแดง', 'หัวเหลือง', 'ตะคริว/ตัวขุ่น', 'ลอกคราบนิ่ม', 'EHP/ATM'];
  /* x = { am, pm (pH เช้า/บ่าย ; null = ยังไม่ได้วัด), alk, ca, mg, sal, temp, age } ; คืน true=เสี่ยง false=ปกติ null=รอวัด pH */
  function evaluate(x) {
    var t = T[Math.max(0, Math.min(45, Math.round(x.sal)))], a = t[0], ca = t[1], mg = t[2];
    var am = function (f) { return x.am == null ? null : f(x.am); }, pm = function (f) { return x.pm == null ? null : f(x.pm); };
    return [
      pm(function (p) { return p < 7.7 && x.alk < a && x.ca < ca && x.mg > mg; }),
      am(function (p) { return p > 7.8 && x.ca < ca && x.mg > mg && x.sal > 3; }),
      am(function (p) { return p > 7.9 && x.ca > ca && x.mg < mg && x.sal < 10 && x.ca - ca > 180 && x.age < 50 && x.temp > 27; }),
      pm(function (p) { return p < 7.8 && x.ca < ca && x.mg < mg; }),
      am(function (p) { return p < 7.6 && x.ca < ca && x.mg < mg && x.alk < a && x.age > 50; }),
      am(function (p) { return p > 8 && x.ca > ca && x.mg < mg && x.age < 45; }),
    ];
  }
  if (typeof module !== 'undefined') { module.exports = { evaluate: evaluate, TARGETS: T, NAMES: NAMES }; return; }

  var box, cells, note, last = '';
  function el(tag, text, css) { var n = document.createElement(tag); if (text) n.textContent = text; if (css) n.style.cssText = css; return n; }
  function build() {
    var params = document.getElementById('params'); if (!params) return false;
    box = el('div', '', 'margin:10px 0 6px'); box.appendChild(el('div', 'ความเสี่ยงของค่าน้ำ', 'font-weight:700;margin-bottom:6px'));
    var grid = el('div', '', 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px');
    cells = NAMES.map(function (name) { var c = el('div', '', 'border:1px solid rgba(148,163,184,.35);border-radius:8px;padding:5px 8px;text-align:center'); c.appendChild(el('div', name, 'font-size:12px;opacity:.85')); var v = el('b', '–', 'font-size:13px'); c.appendChild(v); grid.appendChild(c); return { box: c, val: v }; });
    box.appendChild(grid); note = el('div', 'ประเมินจากค่าน้ำ ไม่ใช่การตรวจโรค', 'font-size:11px;opacity:.6;margin-top:4px'); box.appendChild(note);
    params.parentNode.insertBefore(box, params.nextSibling); return true;
  }
  function tick() {
    if (!box && !build()) return;
    var x = window.__riskIn ? window.__riskIn() : null; box.hidden = !x; if (!x) return;
    var r = evaluate(x), key = r.join(); if (key === last) return; last = key;
    r.forEach(function (v, i) { var c = cells[i]; c.val.textContent = v == null ? 'รอวัด pH' : v ? 'มีความเสี่ยง' : 'ปกติ'; c.val.style.color = v ? '#fff' : v == null ? '' : '#4ade80'; c.box.style.background = v ? '#b91c1c' : ''; });
  }
  setInterval(tick, 1000);
})();
