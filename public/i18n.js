/* สลับภาษา ไทย/EN (เจ้าของสั่ง 2026-12-23: ทยอยทำทีละหน้า) — แปลเฉพาะข้อความบนจอในส่วนที่ระบุใน ROOTS
   ตัวเกมยังทำงานด้วยข้อความไทยเหมือนเดิม ; คำที่ไม่มีในบัญชีแสดงเป็นไทย ; เพิ่มหน้าใหม่ = เพิ่มคำใน EN/RULES + เพิ่ม ROOTS */
(function () {
  'use strict';
  const EN = {
    /* หน้าผังบ่อ */
    '① คลอง': '① Canal', 'แหล่งน้ำธรรมชาติ': 'Natural source', 'น้ำไม่จำกัด': 'Unlimited water',
    '② บ่อพัก': '② Reservoir', 'เตรียมน้ำ': 'Water prep', '③ บ่อเลี้ยง': '③ Grow-out', '🦐 กุ้ง': '🦐 Shrimp',
    '▶ เริ่ม': '▶ Play', 'เล่นเกม': 'game', '🔄 เริ่ม': '🔄 New', 'เกมใหม่': 'game',
    'สูบ': 'Pump', 'เติม/ถ่าย': 'Fill/Drain', 'แตะเพื่อสูบน้ำ': 'Tap to pump water',
    'ระดับน้ำ –': 'Level –', 'ความจุ –': 'Volume –',
    /* แถบเครื่องมือ */
    'ออกจากเกม': 'Exit', 'กลับหน้าเดิม': 'Back', 'อากาศ': 'Weather', 'เงินสด': 'Cash', 'อัปเดต': 'Update', 'บันทึก': 'Log', 'ย่อ': 'Mini', '📺 ย่อ': '📺 Mini', 'สตีม VDO': 'Record'
  };
  const RULES = [
    [/^([\d.,]+) ไร่ • น้ำ ([\d.,]+) ม\.$/, '$1 rai • water $2 m'],
    [/^([\d.,]+) ไร่ • บ่อแห้ง$/, '$1 rai • dry pond'],
    [/^ระดับน้ำ ([\d.,]+) \/ ([\d.,]+) ม\.$/, 'Level $1 / $2 m'],
    [/^ความจุ ([\d.,]+) \/ ([\d.,]+) ลบ\.ม\.$/, 'Vol. $1 / $2 m³'],
    [/^(.*) ม³\/ชม\.$/, '$1 m³/h']
  ];
  const ROOTS = ['#scene svg.flow', 'header.top'];
  const $ = (id) => document.getElementById(id);
  let lang = 'th'; try { lang = localStorage.getItem('simLang') === 'en' ? 'en' : 'th'; } catch (e) { /* ข้าม */ }
  const seen = new WeakMap();
  const allowed = () => !!(window.__xpOk && window.__xpOk());   /* ช่วงยังแปลไม่ครบ: เฉพาะแอดมิน + บัญชีเจ้าของ */
  const cur = () => (lang === 'en' && allowed() ? 'en' : 'th');
  function toEn(raw) {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw), t = m[2]; if (!t) return null;
    if (EN[t] != null) return m[1] + EN[t] + m[3];
    for (const [re, out] of RULES) if (re.test(t)) return m[1] + t.replace(re, out) + m[3];
    return null;
  }
  function node(n, l) {
    const r = seen.get(n), v = n.nodeValue;
    if (r && v === r.en) { if (l === 'th') n.nodeValue = r.th; return; }
    if (l !== 'en') return;
    const en = toEn(v); if (en == null || en === v) return;
    seen.set(n, { th: v, en }); n.nodeValue = en;
  }
  function apply() {
    const l = cur();
    ROOTS.forEach((sel) => { const root = document.querySelector(sel); if (!root) return; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) node(n, l); });
  }
  const btn = document.createElement('button'); btn.type = 'button'; btn.id = 'langBtn'; btn.hidden = true;
  btn.style.cssText = 'position:absolute;top:10px;right:10px;z-index:6;padding:6px 14px;border-radius:999px;border:1px solid #22d3ee;background:rgba(15,23,42,.85);color:#e2e8f0;font:700 14px system-ui,sans-serif;cursor:pointer';
  function paintBtn() {
    btn.textContent = ''; [['th', 'ไทย'], ['en', 'EN']].forEach(([k, lb], i) => { if (i) btn.appendChild(document.createTextNode(' | ')); const s = document.createElement('span'); s.textContent = lb; s.style.color = lang === k ? '#22d3ee' : '#64748b'; btn.appendChild(s); });
  }
  btn.addEventListener('click', (ev) => { ev.stopPropagation(); lang = lang === 'en' ? 'th' : 'en'; try { localStorage.setItem('simLang', lang); } catch (e) { /* ข้าม */ } paintBtn(); apply(); });
  function tickBtn() { const p3 = $('pond3d'); btn.hidden = !(allowed() && (!p3 || p3.hidden)); }
  const scene = $('scene'); if (!scene) return;
  scene.appendChild(btn); paintBtn();
  let queued = false; const later = () => { if (queued) return; queued = true; Promise.resolve().then(() => { queued = false; apply(); }); };
  const mo = new MutationObserver(later);
  ROOTS.forEach((sel) => { const root = document.querySelector(sel); if (root) mo.observe(root, { subtree: true, childList: true, characterData: true }); });
  setInterval(() => { tickBtn(); apply(); }, 1000); tickBtn(); apply();
})();
