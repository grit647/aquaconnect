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
  window.__report = report;
  window.__gpuCheck = gpu;
  window.addEventListener('error', function (e) {
    var t = e.target;
    if (t && t !== window) { if (t.tagName === 'SCRIPT' && t.src) report('load-file', t.src.replace(location.origin, '')); return; }
    if (e.filename && e.filename.indexOf(location.origin) === 0) report('js-error', e.message, { at: e.filename.replace(location.origin, '') + ':' + e.lineno });
  }, true);
  window.addEventListener('unhandledrejection', function (e) { var r = e.reason; if (r && r.stack && String(r.stack).indexOf(location.host) >= 0) report('js-error', r.message, { stack: String(r.stack).slice(0, 500) }); });
  document.addEventListener('webglcontextlost', function (e) { if (e.target && e.target.id === 'pond3dCanvas') report('3d-lost', 'ระบบภาพ 3 มิติถูกเครื่องตัดระหว่างใช้งาน'); }, true);
  // หลุดแบบเครื่องปิดหน้าเอง: ระหว่างเปิดอยู่เขียน "ยังอยู่" ทุก 5 วินาที ; ปิดตามปกติ/สลับแอปจะลบหรือทำเครื่องหมายไว้ ; เปิดใหม่แล้วพบของค้าง = หลุด
  try {
    var last = JSON.parse(localStorage.getItem(KEY) || 'null'), age = last ? born - last.t : 0;
    if (last && !last.hidden && age > 8000 && age < 600000) setTimeout(function () { report('died', 'หน้าเกมปิดเองขณะใช้งาน', { before: last.doing, playedSec: last.sec, lostAgoSec: Math.round(age / 1000), mem3d: last.m || null }); }, 3000);
    var bn = 0, mem3 = null, beat = function () { if (bn++ % 3 === 0) mem3 = window.__p3Mem ? window.__p3Mem() : null; localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), tab: tab, hidden: document.hidden, doing: doing(), sec: Math.round((Date.now() - born) / 1000), m: mem3 })); };
    setInterval(function () { try { if (!document.hidden) beat(); } catch (e) { /* ข้าม */ } }, 5000);
    document.addEventListener('visibilitychange', function () { try { beat(); } catch (e) { /* ข้าม */ } });
    window.addEventListener('pagehide', function () { try { localStorage.removeItem(KEY); } catch (e) { /* ข้าม */ } });
  } catch (e) { /* เก็บข้อมูลในเครื่องไม่ได้ */ }
  setTimeout(function () { var p = document.getElementById('spPct'), s = document.getElementById('splash'); if (!document.hidden && s && !s.hidden && p && p.textContent !== '100%') report('slow-load', 'โหลดเกมเกิน 90 วินาทียังไม่เสร็จ (ถึง ' + p.textContent + ')'); }, 90000);
})();
