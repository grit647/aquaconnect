// เซฟฟาร์มตามบัญชี (เจ้าของสั่ง 2026-12-20): 1 บัญชี = ฟาร์มชุดเดียว เล่นต่อได้ทุกเครื่อง — เครื่องยังเก็บสำเนาใน localStorage เหมือนเดิม
// meta {pid, rev, at} = บัญชี / เลขรุ่นบนเซิร์ฟเวอร์ / เวลาบันทึกของสำเนาในเครื่องที่ตรงกับรุ่นนั้น (at ไม่ตรง = เครื่องนี้มีของยังไม่ได้ส่ง)
(() => {
  'use strict';
  const SAVE = 'simSave1', META = 'simCloud', URL0 = '/api/game/save';
  const get = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); return true; } catch (e) { return false; } };
  const when = (t) => (t ? new Date(t).toLocaleString('th-TH') : '-');
  const local = () => { const d = get(SAVE); return d && d.v === 1 && d.game && d.game.cfg ? d : null; };
  const note = (t) => { if (window.__simToast) window.__simToast(t); };
  let ready = false, busy = false, again = false;
  const api = async (url, opt) => fetch(url, Object.assign({ credentials: 'same-origin', cache: 'no-store' }, opt));

  async function upload(pid, base) {
    const d = local(); if (!d || !window.CompressionStream) return;
    const body = await new Response(new Blob([JSON.stringify(d)]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
    const r = await api(URL0 + '?base=' + base, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body, keepalive: body.size < 60000 });
    if (r.ok) { const j = await r.json(); put(META, { pid, rev: j.rev, at: d.savedAt }); } else if (r.status === 409) again = true;
  }
  function reload() {
    window.__noSave = true;   // กันเกมที่เปิดอยู่บันทึกทับข้อมูลที่เพิ่งดึงมา
    try { sessionStorage.setItem('simResume', '1'); } catch (e) { /* ข้าม */ }
    location.reload();
  }
  async function download(pid) {
    const r = await api(URL0 + '/data'); if (!r.ok) return;
    const rev = Number(r.headers.get('X-Save-Rev')) || 0, text = await r.text(), d = JSON.parse(text);
    const old = localStorage.getItem(SAVE); if (old) put(SAVE + '_backup', old);
    if (!put(SAVE, text)) return note('โหลดฟาร์มจากบัญชีไม่ได้ — พื้นที่เก็บข้อมูลของเบราว์เซอร์เต็มหรือถูกปิด');
    put(META, { pid, rev, at: d.savedAt }); reload();
  }
  // บอกว่าแต่ละฟาร์มคืออะไร ให้ผู้เล่นเลือกถูกชุด (เวลาบันทึกใหม่กว่าไม่ได้แปลว่าเป็นฟาร์มที่เล่นมานานกว่า)
  const farmText = (d) => { const g = d && d.game; if (!g) return 'ไม่ทราบ'; return 'ฟาร์ม "' + ((g.cfg && g.cfg.name) || '-') + '" เล่นมา ' + Math.floor((g.simSec || 0) / 86400) + ' วันเกม ' + (g.stocked ? '(ลงกุ้งแล้ว)' : '(ยังไม่ลงกุ้ง)') + '\n   บันทึกเมื่อ ' + when(d.savedAt); };
  async function remoteText(t) { try { const r = await api(URL0 + '/data'); if (r.ok) return farmText(await r.json()); } catch (e) { /* ใช้เวลาบันทึกแทน */ } return 'บันทึกเมื่อ ' + when(t); }
  async function sync() {
    if (window.__spectate || !window.__simPlayer || window.__simPlayer.admin) return;
    if (busy) { again = true; return; }
    busy = true;
    try {
      const r = await api(URL0 + '/meta'); if (!r.ok) return; const s = await r.json();
      let m = get(META); const other = !!(m && m.pid !== s.pid);
      if (other) { const old = localStorage.getItem(SAVE); if (old) { put(SAVE + '_other', old); localStorage.removeItem(SAVE); } localStorage.removeItem(META); m = null; if (old && !s.has) return reload(); }
      const d = local(), mine = !!(m && m.rev === s.rev), dirty = !!(d && (!m || m.at !== d.savedAt));
      if (s.has) {
        if (mine) { if (dirty) await upload(s.pid, s.rev); }
        else if (!d || (m && !dirty)) await download(s.pid);
        else if (document.hidden) return;
        else if (window.confirm('พบฟาร์ม 2 ชุด เลือกชุดที่จะเก็บไว้ (อีกชุดจะถูกแทนที่)\n\n① บนบัญชี: ' + await remoteText(s.savedAt) + '\n\n② ในเครื่องนี้: ' + farmText(d) + '\n\nกด "ตกลง" = เก็บ ① บนบัญชี\nกด "ยกเลิก" = เก็บ ② ในเครื่องนี้')) await download(s.pid);
        else await upload(s.pid, s.rev);
      } else if (s.rev > 0 && m && m.rev !== s.rev) {   // ถูกลบจากเครื่องอื่นแล้ว
        const old = localStorage.getItem(SAVE); if (old) put(SAVE + '_backup', old); localStorage.removeItem(SAVE); put(META, { pid: s.pid, rev: s.rev, at: 0 }); if (d) reload();
      } else if (d) await upload(s.pid, s.rev);
      else put(META, { pid: s.pid, rev: s.rev, at: 0 });
      ready = true;
    } catch (e) { /* ออฟไลน์/เซิร์ฟเวอร์หลับ → ลองใหม่รอบหน้า */ } finally { busy = false; if (again) { again = false; setTimeout(sync, 1500); } }
  }
  window.__cloudSaved = () => { if (ready) sync(); else setTimeout(sync, 0); };
  window.__cloudDelete = async () => { try { if (!window.__simPlayer || window.__simPlayer.admin) return; const r = await api(URL0, { method: 'DELETE' }); if (r.ok) localStorage.removeItem(META); } catch (e) { /* ข้าม */ } };
  window.addEventListener('sim-player', () => sync());
  if (window.__simPlayer) sync();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
})();
