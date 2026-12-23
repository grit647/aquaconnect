/* แบบสอบถามผู้เล่น (เจ้าของสั่ง 2026-12-23): ติ๊กได้หลายข้อ (ยกเว้นดาว) จบใน popup เดียว ; เด้งหลังเล่นครบ 5 นาที หรือตอนกดออกจากเกม ; ตอบ/ข้ามแล้วไม่ถามซ้ำ
   ไฟล์นี้ใช้ร่วมกับเซิร์ฟเวอร์ (require) เพื่อให้คำถาม/ตัวเลือกตรงกัน — ป้าย = [ไทย, อังกฤษ] */
(function () {
  'use strict';
  const QS = [
    { k: 'who', q: ['คุณเป็นใคร', 'Who are you?'], o: { farmer: ['เลี้ยงกุ้งอยู่', 'Shrimp farmer'], ex: ['เคยเลี้ยง', 'Used to farm'], want: ['สนใจจะเลี้ยง', 'Want to start farming'], student: ['นักเรียน/นักศึกษา', 'Student'], other: ['อื่นๆ', 'Other'] } },
    { k: 'played', q: ['เคยเล่นเกมแนวนี้ไหม', 'Have you played this kind of game?'], o: { farm: ['เกมฟาร์ม/เลี้ยงสัตว์', 'Farming games'], sim: ['เกมจำลองสถานการณ์', 'Simulation games'], aqua: ['เกมเลี้ยงกุ้ง/ปลา', 'Shrimp or fish farming games'], never: ['ไม่เคย', 'Never'] } },
    { k: 'stage', q: ['เล่นไปถึงไหนแล้ว', 'How far have you got?'], o: { look: ['เพิ่งเข้ามาดู', 'Just looking around'], prep: ['เตรียมน้ำอยู่', 'Preparing water'], stocked: ['ปล่อยกุ้งแล้ว', 'Stocked shrimp'], harvest: ['จับกุ้งแล้ว', 'Harvested'] } },
    { k: 'stuck', q: ['ติดตรงไหน', 'Where did you get stuck?'], o: { next: ['ไม่รู้ว่าต้องทำอะไรต่อ', "Didn't know what to do next"], water: ['เตรียมน้ำยาก', 'Water preparation is hard'], ui: ['ปุ่ม/คำอธิบายเข้าใจยาก', 'Buttons or text are unclear'], slow: ['เกมช้า ต้องรอนาน', 'Too slow, long waits'], crash: ['เครื่องค้างหรือเด้ง', 'Freezes or crashes'], none: ['ไม่ติดอะไร', 'No problem'] } },
    { k: 'level', q: ['ความยากของเกม', 'How difficult is it?'], o: { easy: ['ง่ายไป', 'Too easy'], ok: ['กำลังดี', 'Just right'], hard: ['ยากไป', 'Too hard'] } },
    { k: 'stars', q: ['โดยรวมชอบแค่ไหน', 'How much do you like it?'], single: true, o: { 1: ['1 ⭐', '1 ⭐'], 2: ['2 ⭐', '2 ⭐'], 3: ['3 ⭐', '3 ⭐'], 4: ['4 ⭐', '4 ⭐'], 5: ['5 ⭐', '5 ⭐'] } }
  ];
  if (typeof module !== 'undefined' && module.exports) { module.exports = QS; return; }

  const DONE = 'simSurvey1', SEC = 'simSurveySec', NEED = 300, URL_ = '/api/game/survey';
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* ข้าม */ } return null; };
  const li = () => { let v = 'th'; try { v = localStorage.getItem('simLang'); } catch (e) { /* ข้าม */ } return v === 'en' && window.__xpOk && window.__xpOk() ? 1 : 0; };
  const el = (tag, text, css) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (css) n.style.cssText = css; return n; };
  let state = 'unknown';   /* unknown → asking (ถามเซิร์ฟเวอร์อยู่) → ready (ยังไม่เคยตอบ) / done */
  const player = () => { const p = window.__simPlayer; return !!(p && !p.admin && !window.__simAdmin && !window.__simSecretaryUser && !window.__spectate); };
  function check() {
    if (state !== 'unknown' || !player()) return;
    if (ls(DONE)) { state = 'done'; return; }
    state = 'asking';
    fetch(URL_, { credentials: 'same-origin', cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => { state = j && j.done === false ? 'ready' : 'done'; if (j && j.done) ls(DONE, '1'); }).catch(() => { state = 'done'; });
  }
  function open(after) {
    if (document.getElementById('svPop')) return;
    const L = li(), pick = {};
    const wrap = el('div'); wrap.id = 'svPop'; wrap.className = 'al-pop'; wrap.style.cssText = 'position:fixed;z-index:200';
    const box = el('div', null, 'border-color:#22d3ee;font-size:15px;width:min(640px,96%)'); box.className = 'al-pop-box';
    box.appendChild(el('div', L ? '📝 Tell us what you think (under 1 minute)' : '📝 ช่วยบอกเราหน่อย (ไม่ถึง 1 นาที)', 'font-weight:800;font-size:1.15em'));
    const send = el('button', L ? '✔ Send' : '✔ ส่งคำตอบ'); send.type = 'button'; send.className = 'btn'; send.disabled = true; send.style.opacity = '.4';
    QS.forEach((d, i) => {
      box.appendChild(el('div', (i + 1) + '. ' + d.q[L] + (d.single ? '' : L ? ' (choose any)' : ' (เลือกได้หลายข้อ)'), 'margin:12px 0 6px;font-weight:700'));
      const row = el('div', null, 'display:flex;flex-wrap:wrap;gap:6px'); pick[d.k] = new Set();
      Object.keys(d.o).forEach((key) => {
        const b = el('button', d.o[key][L], 'padding:6px 12px;border-radius:999px;border:1px solid #475569;background:transparent;color:#e8eefc;font:inherit;cursor:pointer'); b.type = 'button';
        b.addEventListener('click', () => {
          const s = pick[d.k]; if (s.has(key)) s.delete(key); else { if (d.single) s.clear(); s.add(key); }
          Array.from(row.children).forEach((c) => { const on = s.has(c.dataset.key); c.style.background = on ? '#0e7490' : 'transparent'; c.style.borderColor = on ? '#22d3ee' : '#475569'; });
          send.disabled = !Object.keys(pick).some((k) => pick[k].size); send.style.opacity = send.disabled ? '.4' : '';
        });
        b.dataset.key = key; row.appendChild(b);
      });
      box.appendChild(row);
    });
    const finish = (skipped) => {
      const answers = {}; if (!skipped) QS.forEach((d) => { const a = Array.from(pick[d.k]); if (a.length) answers[d.k] = a; });
      state = 'done'; ls(DONE, '1'); wrap.remove();
      const req = fetch(URL_, { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ skipped, answers, lang: L ? 'en' : 'th' }) }).catch(() => {});
      if (after) Promise.race([req, new Promise((r) => setTimeout(r, 1500))]).then(after);
    };
    const skip = el('button', L ? 'Skip' : 'ข้าม'); skip.type = 'button'; skip.className = 'btn ghost';
    skip.addEventListener('click', () => finish(true)); send.addEventListener('click', () => finish(false));
    const foot = el('div', null, 'display:flex;gap:10px;justify-content:flex-end;margin-top:16px'); foot.appendChild(skip); foot.appendChild(send); box.appendChild(foot);
    wrap.appendChild(box); document.body.appendChild(wrap);
  }
  const busy = () => !!document.querySelector('.modal:not([hidden]), .al-pop');
  setInterval(() => {
    check(); if (state !== 'ready' || document.hidden) return;
    const s = Number(ls(SEC) || 0) + 5; ls(SEC, String(s)); if (s >= NEED && !busy()) open();
  }, 5000);
  document.addEventListener('click', (e) => {   /* ตอนกดออกจากเกม: ถามก่อน แล้วค่อยออกตามปุ่มเดิม */
    if (state !== 'ready' || !player()) return;
    const t = e.target.closest && e.target.closest('#exitYes, #backBtn'); if (!t) return;
    const p3 = document.getElementById('pond3d'); if (t.id === 'backBtn' && p3 && !p3.hidden) return;   /* ในบ่อ = ปุ่มกลับ ไม่ใช่ออกจากเกม */
    e.preventDefault(); e.stopPropagation(); const ex = document.getElementById('exitBox'); if (ex) ex.hidden = true; open(() => t.click());
  }, true);

  window.__surveyAdmin = (body) => {   /* สรุปผลในหน้าสถิติผู้เล่น (แอดมิน) */
    const sec = el('div'); body.appendChild(sec);
    fetch('/api/admin/game-survey', { credentials: 'same-origin', cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!j) { sec.textContent = '📝 อ่านแบบสอบถามไม่สำเร็จ'; return; }
      sec.appendChild(el('div', '📝 แบบสอบถาม — ตอบ ' + j.answered + ' คน • ข้าม ' + j.skipped + ' คน', 'margin:14px 0 4px;font-weight:800'));
      const sw = el('button', null, 'display:block;margin:4px 0 8px;padding:8px 16px;border-radius:999px;border:1px solid;color:#e8eefc;font:700 14px system-ui,sans-serif;cursor:pointer'); sw.type = 'button'; let on = !!j.on;
      const paint = () => { sw.textContent = on ? '🟢 เปิดถามผู้เล่นอยู่ — แตะเพื่อปิด' : '⚪ ปิดอยู่ (ผู้เล่นไม่เห็นแบบสอบถาม) — แตะเพื่อเปิด'; sw.style.background = on ? '#0e7490' : 'transparent'; sw.style.borderColor = on ? '#22d3ee' : '#64748b'; };
      sw.addEventListener('click', () => { sw.disabled = true; fetch('/api/admin/game-survey', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ on: !on }) }).then((r) => { if (!r.ok) throw new Error('save'); on = !on; paint(); }).catch(() => { sw.textContent = '⚠️ บันทึกไม่สำเร็จ แตะเพื่อลองใหม่'; }).then(() => { sw.disabled = false; }); });
      paint(); sec.appendChild(sw);
      if (j.answered) QS.forEach((d, i) => {
        sec.appendChild(el('div', (i + 1) + '. ' + d.q[0], 'margin:8px 0 2px;font-weight:700'));
        Object.keys(d.o).forEach((key) => { const n = ((j.counts[d.k]) || {})[key] || 0, r = el('div', null, 'display:flex;justify-content:space-between;gap:12px;padding:3px 0;border-bottom:1px dashed var(--line)'); r.appendChild(el('span', d.o[key][0], 'color:var(--muted)')); r.appendChild(el('b', n + ' (' + Math.round(n * 100 / j.answered) + '%)')); sec.appendChild(r); });
      });
    }).catch(() => {});
  };
})();
