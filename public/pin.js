// ปักหมุดตำแหน่งบ่อ เพื่อดึงอากาศจริงตรงจุด (เจ้าของสั่ง 2026-12-21) — แผนที่ OpenStreetMap แบบง่าย ไม่พึ่งไลบรารี
// พิกัดปัดเหลือ 2 ตำแหน่ง (~1 กม.) ก่อนเก็บลงเซฟ/ส่งขออากาศ
(function () {
  const round = (v) => Math.round(v * 100) / 100;
  const parse = (s) => { const m = String(s || '').match(/(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)/); if (!m) return null; const lat = +m[1], lon = +m[2]; return Math.abs(lat) <= 85 && Math.abs(lon) <= 180 && (lat || lon) ? { lat: round(lat), lon: round(lon) } : null; };
  function open(cur, center, done) {
    let o = document.getElementById('pinBox'); if (o) o.remove();
    const el = (tag, css, txt) => { const x = document.createElement(tag); if (css) x.style.cssText = css; if (txt != null) x.textContent = txt; return x; };
    const btn = (txt, cls, fn) => { const b = el('button', 'flex:1;min-height:40px', txt); b.type = 'button'; b.className = cls; b.addEventListener('click', fn); return b; };
    o = el('div'); o.id = 'pinBox'; o.className = 'modal'; o.style.cssText = 'position:fixed;inset:0;z-index:90;background:rgba(5,10,24,.7);display:flex;align-items:center;justify-content:center;padding:10px';
    const card = el('div', 'background:#101a33;border:1px solid #2b3a63;border-radius:14px;padding:10px;color:#e8eefc;width:520px;max-width:100%;max-height:100%;overflow:auto');
    card.appendChild(el('div', 'font-weight:800;margin-bottom:6px', '📍 ปักหมุดบ่อ — เลื่อนแผนที่ให้หมุดตรงบ่อ'));
    const map = el('div', 'position:relative;overflow:hidden;height:min(300px,45vh);border-radius:10px;background:#24324f;touch-action:none;cursor:grab'), tiles = el('div', 'position:absolute;inset:0');
    const mark = el('div', 'position:absolute;left:50%;top:50%;transform:translate(-50%,-92%);font-size:34px;pointer-events:none', '📍');
    const credit = el('div', 'position:absolute;right:4px;bottom:2px;font-size:10px;color:#111;background:rgba(255,255,255,.8);padding:0 4px;pointer-events:none', '© OpenStreetMap contributors');
    map.append(tiles, mark, credit); card.appendChild(map);
    let c = cur || center, z = cur ? 13 : 10;
    const toPx = (p) => { const n = 256 * Math.pow(2, z), r = p.lat * Math.PI / 180; return { x: (p.lon + 180) / 360 * n, y: (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n }; };
    const toLL = (x, y) => { const n = 256 * Math.pow(2, z); return { lat: Math.max(-85, Math.min(85, Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI)), lon: x / n * 360 - 180 }; };
    const inp = el('input', 'width:100%;box-sizing:border-box;padding:8px;margin-top:6px'); inp.type = 'text'; inp.placeholder = 'หรือวางพิกัดจาก Google Maps เช่น 13.55, 100.27';
    const info = el('div', 'font-size:12px;opacity:.8;margin-top:4px');
    function draw() {
      const w = map.clientWidth, h = map.clientHeight, p = toPx(c), max = Math.pow(2, z), x0 = p.x - w / 2, y0 = p.y - h / 2; tiles.textContent = '';
      for (let tx = Math.floor(x0 / 256); tx * 256 < x0 + w; tx++) for (let ty = Math.floor(y0 / 256); ty * 256 < y0 + h; ty++) {
        if (ty < 0 || ty >= max) continue; const im = el('img', 'position:absolute;width:256px;height:256px;max-width:none;left:' + Math.round(tx * 256 - x0) + 'px;top:' + Math.round(ty * 256 - y0) + 'px'); im.draggable = false; im.alt = '';
        im.src = 'https://tile.openstreetmap.org/' + z + '/' + (((tx % max) + max) % max) + '/' + ty + '.png'; tiles.appendChild(im);
      }
      info.textContent = 'ตำแหน่งหมุด ' + c.lat.toFixed(2) + ', ' + c.lon.toFixed(2) + ' (ละเอียดราว 1 กม.)';
    }
    let drag = null;
    map.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, p: toPx(c) }; try { map.setPointerCapture(e.pointerId); } catch (x) { /* ข้าม */ } });
    map.addEventListener('pointermove', (e) => { if (!drag) return; c = toLL(drag.p.x - (e.clientX - drag.x), drag.p.y - (e.clientY - drag.y)); draw(); });
    ['pointerup', 'pointercancel'].forEach((n) => map.addEventListener(n, () => { drag = null; }));
    const zoom = (d) => { z = Math.max(6, Math.min(17, z + d)); draw(); };
    inp.addEventListener('change', () => { const p = parse(inp.value); if (!p) { info.textContent = 'อ่านพิกัดไม่ได้ ใส่แบบ 13.55, 100.27'; return; } c = p; z = 13; draw(); });
    const here = () => {
      if (!navigator.geolocation) { info.textContent = 'เครื่องนี้ไม่รองรับการหาตำแหน่ง'; return; }
      info.textContent = 'กำลังหาตำแหน่ง…';
      navigator.geolocation.getCurrentPosition((g) => { c = { lat: g.coords.latitude, lon: g.coords.longitude }; z = 14; draw(); }, () => { info.textContent = 'หาตำแหน่งไม่ได้ (ไม่ได้รับอนุญาต) — เลื่อนแผนที่หรือวางพิกัดแทนได้'; }, { timeout: 10000, maximumAge: 60000 });
    };
    const r1 = el('div', 'display:flex;gap:6px;margin-top:6px'); r1.append(btn('➖ ซูมออก', 'btn small ghost', () => zoom(-1)), btn('➕ ซูมเข้า', 'btn small ghost', () => zoom(1)), btn('🎯 ตำแหน่งตอนนี้', 'btn small ghost', here));
    const r2 = el('div', 'display:flex;gap:6px;margin-top:6px'), close = btn('ปิด', 'btn small ghost', () => o.remove()); close.id = 'pinClose';
    r2.append(close, btn('🗑 ใช้ค่าจังหวัด', 'btn small ghost', () => { o.remove(); done(null); }), btn('✅ ปักหมุดตรงนี้', 'btn', () => { o.remove(); done({ lat: round(c.lat), lon: round(c.lon) }); }));
    card.append(inp, info, r1, r2); o.appendChild(card);
    o.addEventListener('click', (e) => { if (e.target === o) o.remove(); });
    (document.fullscreenElement || document.body).appendChild(o); draw();
  }
  window.PinMap = { open, parse };
})();
