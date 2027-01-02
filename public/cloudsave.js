// เซฟฟาร์มตามบัญชี (เจ้าของสั่ง 2026-12-20): 1 บัญชี = ฟาร์มชุดเดียว เล่นต่อได้ทุกเครื่อง — เครื่องยังเก็บสำเนาใน localStorage เหมือนเดิม
// meta {pid, rev, at} = บัญชี / เลขรุ่นบนเซิร์ฟเวอร์ / เวลาบันทึกของสำเนาในเครื่องที่ตรงกับรุ่นนั้น (at ไม่ตรง = เครื่องนี้มีของยังไม่ได้ส่ง)
(() => {
  'use strict';
  if (window.__mission) return;   /* โหมดมิสชั่น: เซฟแยก (mission.js) ห้ามแตะฟาร์มปกติ */
  const SAVE = 'simSave1', META = 'simCloud', URL0 = '/api/game/save';
  const get = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); return true; } catch (e) { return false; } };
  const when = (t) => (t ? new Date(t).toLocaleString('th-TH') : '-');
  const local = () => { const d = get(SAVE); return d && d.v === 1 && d.game && d.game.cfg ? d : null; };
  const note = (t) => { if (window.__simToast) window.__simToast(t); };
  let ready = false, busy = false, again = false;
  const api = async (url, opt) => fetch(url, Object.assign({ credentials: 'same-origin', cache: 'no-store' }, opt));

  /* กันกุ้งหาย (เจ้าของสั่ง 2026-12-27): สรุปฟาร์มไว้เทียบกัน — "หายผิดปกติ" = ฟาร์มเดียวกัน ไม่ได้จับกุ้ง เวลาเกมใกล้กัน แต่กุ้งเหลือไม่ถึง 10% โดยยอดตายไม่ได้เพิ่มตาม */
  /* หลายบ่อ: ต้องนับรวมทุกบ่อ (บ่อที่กำลังดู + บ่อที่พักใน cfg.pondStore) ไม่งั้นสลับไปบ่อเปล่าจะเข้าใจผิดว่ากุ้งหาย */
  const sum = (d) => { const g = (d && d.game) || {}, c = g.cfg || {};
    const ponds = [{ c, p: g.pop, on: g.stocked }].concat(((c.pondStore && c.pondStore.recs) || []).filter(Boolean).map((r) => ({ c: r.cfg || {}, p: r.pop, on: r.stocked })));
    const o = { name: c.name || '', t: Number(g.simSec) || 0, at: (d && d.savedAt) || 0, on: false, alive: 0, dead: 0, harv: 0, got: 0 };
    ponds.forEach((q) => { const st = (q.p && q.p.stats) || {};
      o.dead += Math.max(Number(st.dead) || 0, Object.keys(st).reduce((a, k) => a + (/^dead./.test(k) ? Number(st[k]) || 0 : 0), 0));
      if (q.on) { o.on = true; o.alive += Math.round(Number(q.p && q.p.alive) || 0); }
      o.harv += (q.c.harvestLog || []).length + (q.c.harvest ? 1000 : 0); o.got += ((q.c.harvest && q.c.harvest.hauls) || []).length; });
    return o; };
  const lost = (poor, rich) => !((poor.got || 0) > (rich.got || 0)) /* ลากอวนเพิ่ม = จับออกเอง ไม่ใช่กุ้งหาย */ && rich.alive > 1000 && poor.alive < rich.alive * 0.1 && poor.name === rich.name && poor.harv === rich.harv && Math.abs(poor.t - rich.t) <= 2 * 86400 && poor.dead - rich.dead < (rich.alive - poor.alive) * 0.5;
  const tell = (where, poor, rich) => { if (window.__report) window.__report('shrimp-lost', 'กุ้งหายผิดปกติ (' + where + ')', { poor, rich }); };
  let keepAsked = false;

  async function upload(pid, base) {
    const d = local(); if (!d || !window.CompressionStream) return;
    const now = sum(d), old = get(META);
    if (old && old.pid === pid && old.farm && lost(now, old.farm)) {   // กำลังจะส่งชุดที่กุ้งหายขึ้นไปทับชุดที่มีกุ้ง
      if (document.hidden) return;
      if (!keepAsked) { keepAsked = true; tell('ก่อนส่งขึ้นบัญชี', now, old.farm);
        if (window.confirm('กุ้งในฟาร์มหายผิดปกติ (เดิมประมาณ ' + old.farm.alive.toLocaleString('th-TH') + ' ตัว)\n\nกด "ตกลง" = โหลดชุดที่ยังมีกุ้งกลับมา\nกด "ยกเลิก" = ใช้ตามที่เห็นตอนนี้')) return download(pid); }
    }
    const body = await new Response(new Blob([JSON.stringify(d)]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
    const r = await api(URL0 + '?base=' + base, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body, keepalive: body.size < 60000 });
    if (r.ok) { const j = await r.json(); put(META, { pid, rev: j.rev, at: d.savedAt, farm: now }); } else if (r.status === 409) again = true;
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
    put(META, { pid, rev, at: d.savedAt, farm: sum(d) }); reload();
  }
  // บอกว่าแต่ละฟาร์มคืออะไร ให้ผู้เล่นเลือกถูกชุด (เวลาบันทึกใหม่กว่าไม่ได้แปลว่าเป็นฟาร์มที่เล่นมานานกว่า)
  const farmText = (d) => { const g = d && d.game; if (!g) return 'ไม่ทราบ'; return 'ฟาร์ม "' + ((g.cfg && g.cfg.name) || '-') + '" เล่นมา ' + Math.floor((g.simSec || 0) / 86400) + ' วันเกม ' + (g.stocked ? '(ลงกุ้งแล้ว)' : '(ยังไม่ลงกุ้ง)') + '\n   บันทึกเมื่อ ' + when(d.savedAt); };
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
        else if (!d) await download(s.pid);
        else {
          let far = null; try { const rr = await api(URL0 + '/data'); if (rr.ok) far = await rr.json(); } catch (e) { /* ใช้เวลาบันทึกแทน */ }
          const near = sum(d), cloud = far && sum(far);
          if (far && far.restored && far.restored !== d.restored) await download(s.pid);   /* ชุดที่ผู้ดูแลกู้คืนให้ ต้องชนะสำเนาในเครื่องเสมอ (2026-12-28 : เกมที่เปิดค้างเซฟทับชุดกู้คืน) */
          else if (cloud && lost(cloud, near)) { tell('ชุดบนบัญชี', cloud, near); await upload(s.pid, s.rev); }   // ชุดที่ไม่มีกุ้งไม่มีสิทธิ์ทับชุดที่มีกุ้ง
          else if (cloud && lost(near, cloud)) { tell('ชุดในเครื่อง', near, cloud); await download(s.pid); }
          else if (m && !dirty) await download(s.pid);
          else if (cloud && cloud.name === near.name && cloud.on === near.on && cloud.harv === near.harv && Math.abs(cloud.at - near.at) <= 30000 && Math.abs(cloud.t - near.t) <= 6 * 3600) {   // ฟาร์มเดียวกัน ห่างกันไม่กี่วินาที = ไม่ต้องถาม เอาชุดใหม่กว่า
            if (near.at >= cloud.at) await upload(s.pid, s.rev); else await download(s.pid);
          }
          else if (document.hidden) return;
          else if (window.confirm('พบฟาร์ม 2 ชุด เลือกชุดที่จะเก็บไว้ (อีกชุดจะถูกแทนที่)\n\n① บนบัญชี: ' + (far ? farmText(far) : 'บันทึกเมื่อ ' + when(s.savedAt)) + '\n\n② ในเครื่องนี้: ' + farmText(d) + '\n\nกด "ตกลง" = เก็บ ① บนบัญชี\nกด "ยกเลิก" = เก็บ ② ในเครื่องนี้')) await download(s.pid);
          else { put(META, { pid: s.pid, rev: s.rev, at: 0 }); await upload(s.pid, s.rev); }
        }
      } else if (s.rev > 0 && m && m.rev !== s.rev) {   // ถูกลบจากเครื่องอื่นแล้ว
        const old = localStorage.getItem(SAVE); if (old) put(SAVE + '_backup', old); localStorage.removeItem(SAVE); put(META, { pid: s.pid, rev: s.rev, at: 0 }); if (d) reload();
      } else if (d) await upload(s.pid, s.rev);
      else put(META, { pid: s.pid, rev: s.rev, at: 0 });
      ready = true;
    } catch (e) { /* ออฟไลน์/เซิร์ฟเวอร์หลับ → ลองใหม่รอบหน้า */ } finally { busy = false; if (again) { again = false; setTimeout(sync, 1500); } }
  }
  /* ส่งฟาร์มขึ้นบัญชีให้เสร็จก่อนย้ายเครื่อง/เบราว์เซอร์ : true = บนบัญชีตรงกับในเครื่องแล้ว */
  window.__cloudFlush = async () => {
    if (!window.__simPlayer || window.__simPlayer.admin) return false;
    for (let i = 0; i < 40; i++) {
      if (!busy) { await sync(); const d = local(), m = get(META); if (ready && (!d || (m && m.at === d.savedAt))) return true; }
      await new Promise((r) => setTimeout(r, 250));
    }
    return false;
  };
  window.__cloudSaved = () => { if (ready) sync(); else setTimeout(sync, 0); };
  window.__cloudDelete = async () => { try { if (!window.__simPlayer || window.__simPlayer.admin) return; const r = await api(URL0, { method: 'DELETE' }); if (r.ok) localStorage.removeItem(META); } catch (e) { /* ข้าม */ } };
  window.addEventListener('sim-player', () => sync());
  if (window.__simPlayer) sync();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
})();
