/* สติกเกอร์ 8 ตัว วาดเองเป็น SVG (เจ้าของสั่ง 2026-12-24) — ไม่พึ่งอิโมจิของเครื่อง จึงหน้าตาเหมือนกันทุกเครื่อง ; ลำดับคือรหัสที่ส่งข้ามเครื่อง ห้ามสลับ */
(function () {
  'use strict';
  const svg = (body) => '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' + body + '</svg>';
  const face = (c, body) => svg('<circle cx="32" cy="32" r="29" fill="' + c + '" stroke="#e09200" stroke-width="2.5"/><ellipse cx="23" cy="14" rx="12" ry="6" fill="#fff" opacity=".35"/>' + body);
  const ln = (d, w, c) => '<path d="' + d + '" fill="none" stroke="' + (c || '#4a2a0a') + '" stroke-width="' + (w || 3.5) + '" stroke-linecap="round" stroke-linejoin="round"/>';
  const skin = 'fill="#ffc94d" stroke="#c57b00" stroke-width="2.5" stroke-linejoin="round"';
  const list = [
    ['like', 'ถูกใจ', svg('<rect x="6" y="28" width="12" height="29" rx="3" fill="#2f80ed" stroke="#1c5bb0" stroke-width="2.5"/><path d="M19 30c7-4 11-12 11-20 0-4 9-4 9 5 0 4-1 8-3 11h16c7 0 8 9 2 10 4 2 4 9-2 10 3 3 1 9-4 9 1 6-4 7-8 7H29c-4 0-7-2-10-4z" ' + skin + '/>' + ln('M44 36h9M43 46h8', 2, '#c57b00'))],
    ['love', 'ใจ', svg('<path d="M32 57C13 43 5 33 5 22 5 14 11 8 19 8c6 0 10 3 13 8 3-5 7-8 13-8 8 0 14 6 14 14 0 11-8 21-27 35z" fill="#ff3b5c" stroke="#c4173a" stroke-width="2.5"/><ellipse cx="18" cy="19" rx="7" ry="5" transform="rotate(-35 18 19)" fill="#fff" opacity=".55"/>')],
    ['smile', 'ยิ้ม', face('#ffd23f', ln('M17 25q5-6 10 0M37 25q5-6 10 0') + '<path d="M16 36h32c-2 12-9 17-16 17s-14-5-16-17z" fill="#6b2a10"/><path d="M19 37h26l-2 5H21z" fill="#fff"/><ellipse cx="32" cy="49" rx="8" ry="3.5" fill="#ff6b7d"/>')],
    ['lol', 'ขำกลิ้ง', face('#ffd23f', ln('M17 19l10 6-10 5M47 19l-10 6 10 5') + '<path d="M15 35h34c-1 14-9 20-17 20S16 49 15 35z" fill="#6b2a10"/><path d="M18 36h28l-1 5H19z" fill="#fff"/><ellipse cx="32" cy="50" rx="9" ry="4" fill="#ff6b7d"/><path d="M8 30c-7 6-8 13-3 15s10-4 9-12zM56 30c7 6 8 13 3 15s-10-4-9-12z" fill="#57c1ff" stroke="#1f86c9" stroke-width="2"/>')],
    ['wai', 'ขอบคุณ', svg('<path d="M31 6c-3 0-5 3-6 7l-8 22c-1 3-2 5-5 8l6 9c6-2 13-7 13-15z" ' + skin + '/><path d="M33 6c3 0 5 3 6 7l8 22c1 3 2 5 5 8l-6 9c-6-2-13-7-13-15z" ' + skin + '/>' + '<path d="M12 43l10 14-7 5-11-13zM52 43L42 57l7 5 11-13z" fill="#7b5ce0" stroke="#5638b0" stroke-width="2.5" stroke-linejoin="round"/>' + ln('M32 8v27', 2, '#c57b00') + ln('M9 14l6 5M55 14l-6 5M20 4l2 6M44 4l-2 6', 2.5, '#ffb400'))],
    ['target', 'แม่นมาก', svg('<circle cx="29" cy="35" r="26" fill="#e8343f" stroke="#a51622" stroke-width="2.5"/><circle cx="29" cy="35" r="18" fill="#fff"/><circle cx="29" cy="35" r="11" fill="#e8343f"/><circle cx="29" cy="35" r="4.5" fill="#fff"/>' + ln('M29 35L53 11', 4, '#2b3550') + '<path d="M48 16l1-11 6 4 4-4 0 8 4 4-11 1z" fill="#2f9bff" stroke="#1c5bb0" stroke-width="2" stroke-linejoin="round"/>')],
    ['fight', 'สู้ๆ', svg('<path d="M17 24c0-5 8-5 8 0v-7c0-5 8-5 8 0v-1c0-5 8-5 8 0v3c0-5 8-5 8 1v17c0 8-6 13-13 13H28c-7 0-11-5-13-10l-5-9c-2-5 4-8 7-3z" ' + skin + '/>' + ln('M25 24v7M33 20v11M41 21v10M17 32h15c5 0 5 8-1 8h-5', 2.5, '#c57b00') + ln('M6 10l7 6M56 8l-6 7M3 24h7M61 24h-7', 3, '#ff6b2c') + '<rect x="6" y="40" width="52" height="24" rx="12" fill="#ff6b2c" stroke="#fff" stroke-width="2"/><text x="32" y="57" text-anchor="middle" font-size="15" font-weight="700" font-family="sans-serif" fill="#fff">สู้ๆ</text>')],
    ['sad', 'เสียใจด้วย', face('#ffd23f', ln('M17 24q5 5 11 1M36 25q6 4 11-1') + ln('M22 48q10-10 20 0') + '<path d="M46 31c-5 7-6 11-2 13s8-3 2-13z" fill="#57c1ff" stroke="#1f86c9" stroke-width="2"/>')],
  ];
  window.__stickers = list.map(([key, label, s]) => ({ key, label, svg: s }));
})();
