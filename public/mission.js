// มิสชั่นแข่งเลี้ยง (เจ้าของสั่ง 2026-12-28)
// โหมดปกติ: ปุ่ม "🏁 มิสชั่น" (โชว์เมื่อมีมิสชั่นให้เห็น) → สมัคร/เข้าเล่น
// โหมดมิสชั่น (/sim?mission=รหัส): เซฟแยกจากฟาร์มปกติ • ไม่ส่งสถิติ/เครดิต/สังคมใด ๆ ออกไป
(() => {
  'use strict';
  const id = (/[?&]mission=([a-z0-9]{4,20})/.exec(location.search) || [])[1];
  const $ = (x) => document.getElementById(x);
  const get = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const realFetch = window.fetch.bind(window);
  const api = async (url, opt) => { const r = await realFetch(url, Object.assign({ credentials: 'same-origin', cache: 'no-store' }, opt)); let j = {}; try { j = await r.json(); } catch (e) { /* ไม่มี body */ } if (!r.ok) throw new Error(j.error || 'เกิดข้อผิดพลาด'); return j; };
  const el = (tag, text, css) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (css) e.style.cssText = css; return e; };
  const when = (s) => (s ? new Date(s + ':00+07:00').toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : '-');

  if (id) {
    let m = null; try { m = JSON.parse(sessionStorage.getItem('simMission:' + id) || 'null'); } catch (e) { m = null; }
    if (!m) { location.replace('/sim'); return; }
    window.__mission = m;
    // ห้ามส่งอะไรที่กระทบสถิติ/อันดับ/เครดิต/เพื่อน ระหว่างเล่นมิสชั่น
    const BLOCK = /^\/api\/game\/(event|playtime|mission-failed|status|visit|credit-event|social)(\/|\?|$)/;
    window.fetch = (url, opt) => {
      const u = String((url && url.url) || url).replace(location.origin, '');
      if (BLOCK.test(u)) return Promise.resolve(new Response(u.indexOf('/api/game/social') === 0 ? '{}' : '{"ok":true,"got":0}', { status: u.indexOf('/api/game/social') === 0 ? 403 : 200, headers: { 'Content-Type': 'application/json' } }));
      return realFetch(url, opt);
    };
    let busy = false, again = false;
    const upload = async () => {
      if (busy) { again = true; return; }
      const d = get('simMission:' + id); if (!d || !d.game || !d.game.cfg || !window.CompressionStream) return;
      busy = true;
      try {
        const body = await new Response(new Blob([JSON.stringify(d)]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
        await api('/api/game/missions/' + id + '/save', { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body, keepalive: body.size < 60000 });
      } catch (e) { if (window.__simToast) window.__simToast('บันทึกฟาร์มมิสชั่นขึ้นบัญชีไม่ได้: ' + e.message); }
      finally { busy = false; if (again) { again = false; setTimeout(upload, 1500); } }
    };
    window.__cloudSaved = upload; window.__cloudDelete = async () => {};
    const css = el('style'); css.textContent = '#delBtn,#hDel,#resumeNew,#resumeNew~*,#newGameBtn,#spGoNew,.mf-btns .btn:not(.ghost){display:none!important}'; document.head.appendChild(css);
    window.addEventListener('DOMContentLoaded', () => {
      const bar = el('button', '🏁 ' + m.name + ' • หมดอายุ ' + when(m.endAt) + ' • แตะเพื่อกลับโหมดปกติ', 'position:fixed;left:50%;top:2px;transform:translateX(-50%);z-index:55;max-width:92vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:#3b2a05;color:#fde68a;border:1px solid #f59e0b;border-radius:999px;padding:4px 12px;font-size:12px');
      bar.type = 'button'; bar.addEventListener('click', () => { if (!window.confirm('กลับไปโหมดปกติ? ฟาร์มมิสชั่นจะถูกบันทึกไว้')) return; if (window.__simSave) window.__simSave(); setTimeout(() => { location.href = '/sim'; }, 900); });
      document.body.appendChild(bar);
    });
    return;
  }

  // ----- โหมดปกติ: ปุ่มและหน้าต่างมิสชั่น -----
  let data = null, box = null;
  async function load() { try { data = await api('/api/game/missions'); } catch (e) { data = null; } buttons(); }
  function buttons() {
    const show = !!(data && data.list.length);
    [['startBtn', 'msBtnSetup'], ['resumeYes', 'msBtnResume']].forEach(([near, bid]) => {
      const a = $(near); if (!a) return; let b = $(bid);
      if (!b) { b = el('button', '🏁 มิสชั่น'); b.type = 'button'; b.id = bid; b.className = 'btn ghost'; b.addEventListener('click', open); a.parentElement.appendChild(b); }
      b.hidden = !show;
    });
  }
  async function enter(m, say) {
    try {
      say('กำลังเข้าเล่น…');
      const d = await api('/api/game/missions/' + m.id + '/play'), key = 'simMission:' + m.id, local = get(key), owner = get(key + ':pid');
      if (d.data && (!local || owner !== d.pid || d.savedAt >= (local.savedAt || 0))) localStorage.setItem(key, JSON.stringify(d.data));
      else if (owner !== d.pid) localStorage.removeItem(key);
      localStorage.setItem(key + ':pid', JSON.stringify(d.pid)); sessionStorage.setItem('simMission:' + m.id, JSON.stringify(d.mission));
      if (window.__simSave) window.__simSave();   // เก็บฟาร์มปกติก่อนออกจากหน้า
      setTimeout(() => { location.href = '/sim?mission=' + m.id; }, 900);
    } catch (e) { say(e.message); }
  }
  function draw() {
    const card = box.firstChild; card.textContent = '';
    card.appendChild(el('div', '🏁 มิสชั่นแข่งเลี้ยง', 'font-weight:700;font-size:17px'));
    card.appendChild(el('div', 'ทุกคนเริ่มเงื่อนไขเดียวกัน ใครกำไรสูงสุดชนะ • เล่นได้คนละ 1 รอบ • ไม่ได้/ไม่เสียเครดิตระหว่างเล่น' + (data.preview ? ' • (แอดมินลองเล่น)' : ''), 'font-size:12px;opacity:.75;margin:4px 0 8px'));
    data.list.forEach((m) => {
      const item = el('div', undefined, 'border:1px solid #2c3a63;border-radius:10px;padding:10px;margin-bottom:8px;text-align:left');
      item.appendChild(el('div', m.name + (m.sponsor ? ' • สปอนเซอร์ ' + m.sponsor : ''), 'font-weight:700'));
      if (m.prizes) item.appendChild(el('div', m.prizes, 'white-space:pre-line;font-size:13px;color:#fde68a;margin:2px 0'));
      item.appendChild(el('div', 'กุ้งขาว ' + m.strainName + ' • อาหาร ' + m.protein + '% • บ่อดิน ' + m.rai + ' ไร่ • ปล่อย ' + m.stock.toLocaleString('th-TH') + ' ตัว • ความเค็ม ' + m.salinity + ' ppt • อายุกุ้งสูงสุด ' + m.maxAge + ' วัน', 'font-size:12px;opacity:.85'));
      item.appendChild(el('div', 'เริ่ม ' + when(m.startAt) + ' • ปิดรับ ' + when(m.closeAt || m.endAt) + ' • หมดอายุ ' + when(m.endAt), 'font-size:12px;opacity:.7'));
      item.appendChild(el('div', 'ผู้สมัคร ' + m.players + (m.maxPlayers ? '/' + m.maxPlayers : '') + ' คน • ค่าสมัคร ' + m.entryCost + ' เครดิต' + (m.minCredit ? ' • ต้องมีอย่างน้อย ' + m.minCredit : ''), 'font-size:12px;opacity:.7'));
      const msg = el('div', '', 'font-size:12px;color:#fca5a5'), say = (t) => { msg.textContent = t; };
      const b = el('button', m.joined ? '▶ เข้าเล่น' : 'สมัคร' + (m.entryCost ? ' (หัก ' + m.entryCost + ' เครดิต)' : ' ฟรี'), 'margin-top:6px'); b.type = 'button'; b.className = 'btn';
      b.disabled = m.joined ? !m.canPlay : !m.canJoin;
      if (b.disabled) b.textContent = m.ended ? 'หมดเวลาแล้ว' : m.joined ? 'รอถึงเวลาเริ่ม' : 'ปิดรับสมัครแล้ว';
      b.addEventListener('click', async () => {
        if (m.joined) return enter(m, say);
        if (m.entryCost && !window.confirm('สมัคร "' + m.name + '" หัก ' + m.entryCost + ' เครดิต (ไม่คืน)')) return;
        b.disabled = true;
        try { await api('/api/game/missions/' + m.id + '/join', { method: 'POST' }); await load(); draw(); } catch (e) { say(e.message); b.disabled = false; }
      });
      item.append(b, msg); card.appendChild(item);
    });
    const x = el('button', 'ปิด'); x.type = 'button'; x.className = 'btn ghost'; x.addEventListener('click', () => { box.hidden = true; }); card.appendChild(x);
  }
  async function open() {
    await load(); if (!data) return;
    if (!box) { box = el('div'); box.className = 'modal'; box.style.zIndex = '70'; const card = el('div', undefined, 'max-height:86vh;overflow:auto'); card.className = 'card pick-card'; box.appendChild(card); document.body.appendChild(box); }
    box.hidden = false; draw();
  }
  window.addEventListener('sim-player', load);
  window.addEventListener('DOMContentLoaded', () => setTimeout(load, 1500));
})();
