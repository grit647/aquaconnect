/* เก็บว่าผู้เล่นใหม่ไปถึงขั้นไหน (เจ้าของสั่ง 2026-12-28) ; อ่านสถานะจากหน้าเกมอย่างเดียว ไม่เปลี่ยนวิธีเล่น ; แอดมิน/ผู้เยี่ยมฟาร์มไม่นับ */
(function () {
  'use strict';
  var STEPS = ['load', 'enter', 'save', 'start', 'water', 'stock'], sent = {}, busy = {};
  function reached() {
    var g = window.__funnel ? window.__funnel() : {}, st = document.getElementById('startBtn');
    return {
      load: true,
      enter: !!window.__funnel && !document.documentElement.classList.contains('splash-on'),
      save: !!st && st.getAttribute('aria-disabled') === 'false',
      start: !!g.started, water: !!g.water, stock: !!g.stocked,
    };
  }
  function tick() {
    if (window.__spectate || window.__simAdmin || window.__simAdminUi || !window.__simPlayer || window.__simPlayer.admin) return;   /* ยังไม่ล็อกอิน = ไม่ส่ง */
    var r = reached();
    STEPS.forEach(function (k) {
      if (!r[k] || sent[k] || busy[k]) return; busy[k] = true;
      fetch('/api/game/funnel', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ step: k }), keepalive: true })
        .then(function (x) { busy[k] = false; if (x.ok) sent[k] = true; }, function () { busy[k] = false; });
    });
  }
  setTimeout(tick, 500); setInterval(tick, 5000);
})();
