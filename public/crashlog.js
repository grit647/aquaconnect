// ส่งปัญหาบนเครื่องผู้เล่นเข้าหลังบ้าน (เจ้าของสั่ง 2026-12-22) — โหลดเป็นไฟล์แรก ; ทำงานเงียบ ๆ ส่งไม่ได้ก็ข้าม
(function () {
  'use strict';
  var KEY = 'simAlive', sent = {}, n = 0, born = Date.now(), tab = String(Math.random()).slice(2, 8);
  function gpu() {   // ลองเปิดระบบ 3 มิติชั่วคราวแล้วคืนทันที
    try {
      var c = document.createElement('canvas'), g = c.getContext('webgl2') || c.getContext('webgl');
      if (!g) return { ok: false };
      var d = g.getExtension('WEBGL_debug_renderer_info'), r = { ok: true, v2: !!window.WebGL2RenderingContext && g instanceof WebGL2RenderingContext, name: String(g.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : g.RENDERER)).slice(0, 80), maxTex: g.getParameter(g.MAX_TEXTURE_SIZE) };
      var x = g.getExtension('WEBGL_lose_context'); if (x) x.loseContext();
      return r;
    } catch (e) { return { ok: false, err: String(e && e.message).slice(0, 120) }; }
  }
  function doing() {
    var el = function (id) { return document.getElementById(id); };
    var p = el('pond3d'), s = el('splash'), pct = el('spPct');
    if (p && !p.hidden) return 'ดูบ่อ 3 มิติ';
    if (s && !s.hidden && s.offsetParent !== null) return 'หน้าโหลด ' + (pct ? pct.textContent : '');
    return 'หน้าปกติ';
  }
  function report(kind, message, extra) {
    try {
      message = String(message || '').slice(0, 400);
      var k = kind + message; if (sent[k] || n >= 8) return; sent[k] = 1; n++;
      var meta = document.querySelector('meta[name="build-commit"]');
      var info = { ua: navigator.userAgent.slice(0, 220), screen: screen.width + 'x' + screen.height, dpr: window.devicePixelRatio, mem: navigator.deviceMemory || null, cores: navigator.hardwareConcurrency || null, sec: Math.round((Date.now() - born) / 1000), doing: doing(), build: meta ? meta.content.slice(0, 7) : '', gpu: gpu() };
      for (var x in extra || {}) info[x] = extra[x];
      fetch('/api/game/client-error', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: kind, message: message, info: info }) }).catch(function () {});
    } catch (e) { /* การบันทึกปัญหาต้องไม่ทำให้เกมพัง */ }
  }
  /* เก็บ "เกิดอะไรก่อนหลุด" (เจ้าของสั่ง 2026-12-23): หน่วยความจำ/ความลื่นย้อนหลัง + ปุ่มที่แตะล่าสุด + เป็นแท็บเดิมไหม */
  var trail = [], taps = [], tapAt = 0, fps = null, beats = 0, mem3 = null, wasTab = null, tabId = tab;
  try { wasTab = sessionStorage.getItem('simTabId'); if (wasTab) tabId = wasTab; else sessionStorage.setItem('simTabId', tabId); } catch (e) { /* ข้าม */ }
  function heapMB() { var m = window.performance && performance.memory; return m ? Math.round(m.usedJSHeapSize / 1048576) : null; }
  function measureFps() {   /* นับเฟรมแค่ 1 วินาที ทุก 15 วินาที */
    if (!window.requestAnimationFrame) return;
    var c = 0, t0 = Date.now(), f = function () { c++; var d = Date.now() - t0; if (d < 1000) requestAnimationFrame(f); else if (d < 3000) fps = Math.round(c * 1000 / d); };
    requestAnimationFrame(f);
  }
  document.addEventListener('pointerdown', function (e) {
    try { var el = e.target && e.target.closest ? e.target.closest('[id]') : null; tapAt = Date.now(); taps.push(el ? String(el.id).slice(0, 24) : '-'); if (taps.length > 6) taps.shift(); } catch (x) { /* ข้าม */ }
  }, true);
  window.__report = report;
  window.__gpuCheck = gpu;
  window.addEventListener('error', function (e) {
    var t = e.target;
    if (t && t !== window) { if (t.tagName === 'SCRIPT' && t.src) report('load-file', t.src.replace(location.origin, '')); return; }
    if (e.filename && e.filename.indexOf(location.origin) === 0) report('js-error', e.message, { at: e.filename.replace(location.origin, '') + ':' + e.lineno });
  }, true);
  window.addEventListener('unhandledrejection', function (e) { var r = e.reason; if (r && r.stack && String(r.stack).indexOf(location.host) >= 0) report('js-error', r.message, { stack: String(r.stack).slice(0, 500) }); });
  document.addEventListener('webglcontextlost', function (e) { if (e.target && e.target.id === 'pond3dCanvas') report('3d-lost', 'ระบบภาพ 3 มิติถูกเครื่องตัดระหว่างใช้งาน', { trail: trail, taps: taps, heapMB: heapMB() }); }, true);
  // หลุดแบบเครื่องปิดหน้าเอง: ระหว่างเปิดอยู่เขียน "ยังอยู่" ทุก 5 วินาที ; ปิดตามปกติ/สลับแอปจะลบหรือทำเครื่องหมายไว้ ; เปิดใหม่แล้วพบของค้าง = หลุด
  try {
    var last = JSON.parse(localStorage.getItem(KEY) || 'null'), age = last ? born - last.t : 0;
    if (last && !last.hidden && age > 8000 && age < 600000) {
      var nav = window.performance && performance.getEntriesByType && performance.getEntriesByType('navigation')[0], day = born - 86400000, hist = [];
      try { hist = JSON.parse(localStorage.getItem('simDied') || '[]').filter(function (t) { return t > day; }); hist.push(born); localStorage.setItem('simDied', JSON.stringify(hist.slice(-50))); } catch (e) { /* ข้าม */ }
      var extra = { before: last.doing, playedSec: last.sec, lostAgoSec: Math.round(age / 1000), mem3d: last.m || null,
        sameTab: !!(wasTab && last.st === wasTab), navType: nav ? nav.type : null, discarded: !!document.wasDiscarded, focus: last.focus, tapAgoSec: last.tapAgo, taps: last.taps || [], heapMB: last.heap, heapLimitMB: last.lim, trail: last.trail || [], died24h: hist.length };
      setTimeout(function () { report('died', 'หน้าเกมปิดเองขณะใช้งาน', extra); }, 3000);
    }
    var beat = function (tick) {
      var sec = Math.round((Date.now() - born) / 1000), heap = heapMB(), pm = window.performance && performance.memory;
      if (tick && beats++ % 3 === 0) { mem3 = window.__p3Mem ? window.__p3Mem() : null; trail.push([sec, heap, fps, mem3 ? mem3.texMB : null, mem3 ? mem3.geoms : null]); if (trail.length > 8) trail.shift(); measureFps(); }
      if (heap > 1000 && !sent.hm) { sent.hm = 1; var dg = null; try { dg = window.__diag ? window.__diag() : null; } catch (x) { /* ข้าม */ } report('high-mem', 'หน่วยความจำสูงผิดปกติ', { heapMB: heap, mem3d: window.__p3Mem ? window.__p3Mem() : null, taps: taps, trail: trail, game: dg }); }   /* ดักหาสาเหตุ heap พุ่ง (2026-12-24) รายงานครั้งเดียวต่อการเปิดหน้า */
      localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), tab: tab, st: tabId, hidden: document.hidden, doing: doing(), sec: sec, m: mem3, heap: heap, lim: pm ? Math.round(pm.jsHeapSizeLimit / 1048576) : null,
        focus: document.hasFocus ? document.hasFocus() : null, tapAgo: tapAt ? Math.round((Date.now() - tapAt) / 1000) : null, taps: taps, trail: trail }));
    };
    setInterval(function () { try { if (!document.hidden) beat(true); } catch (e) { /* ข้าม */ } }, 5000);
    document.addEventListener('visibilitychange', function () { try { beat(); } catch (e) { /* ข้าม */ } });
    window.addEventListener('beforeunload', function () { try { localStorage.removeItem(KEY); } catch (e) { /* ข้าม */ } });
    window.addEventListener('pagehide', function () { try { localStorage.removeItem(KEY); } catch (e) { /* ข้าม */ } });
  } catch (e) { /* เก็บข้อมูลในเครื่องไม่ได้ */ }
  setTimeout(function () { var p = document.getElementById('spPct'), s = document.getElementById('splash'); if (!document.hidden && s && !s.hidden && p && p.textContent !== '100%') report('slow-load', 'โหลดเกมเกิน 90 วินาทียังไม่เสร็จ (ถึง ' + p.textContent + ')'); }, 90000);
})();
