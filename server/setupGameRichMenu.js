// สร้างเมนูไลน์ (Rich Menu) ของ OA "Aqua Farm Simulator" แล้วตั้งเป็นเมนูเริ่มต้นของทุกคน (เจ้าของสั่ง 2026-12-08)
//   node server/setupGameRichMenu.js
// ต้องตั้งใน .env (หรือ Environment ของเครื่องที่รัน): GAME_LINE_CHANNEL_ACCESS_TOKEN (ของช่อง Messaging API ของ OA เกม) และ GAME_LIFF_ID
//   (GAME_LIFF_ID ไม่ตั้ง = ใช้ค่าสำรองของจริงในโค้ด) — ห้ามใส่รหัสลับในแชท/โค้ด
// รันซ้ำได้ปลอดภัย: ลบเมนูเก่าที่ชื่อขึ้นต้นด้วย "AquaFarmSim เมนูหลัก" ที่เคยสร้างไว้ก่อน แล้วสร้างใหม่ (ไม่แตะเมนูอื่น)
// ภาพ: richmenu/game-richmenu.jpg 2500x1686 (เรนเดอร์จาก richmenu/game-richmenu.html ด้วย Edge แล้วบีบเป็น JPG ให้ไม่เกิน 1 MB — วิธีอยู่ในคอมเมนต์ของไฟล์ html)
// เมนู 2x2: บนซ้าย = เข้าเล่นเกม (LIFF /sim) • บนขวา = อัปโหลดโปรไฟล์ (LIFF /sim/me?tab=profile) • ล่างซ้าย = ติชม/เสนอแนะ (LIFF /sim/me?tab=feedback) • ล่างขวา = ลงโฆษณาในเกม (ข้อความ "ลงโฆษณา")
// ⚠️ ปุ่มโปรไฟล์/ติชมต้องให้เว็บ Render ดีพลอยโค้ดหน้า /sim/me ก่อน แล้วค่อยรันสคริปต์นี้ ไม่งั้นกดแล้วหน้าว่าง
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');

const TOKEN = process.env.GAME_LINE_CHANNEL_ACCESS_TOKEN;
const LIFF_ID = process.env.GAME_LIFF_ID || '2013068430-WLM3bPqD';
const NAME_PREFIX = 'AquaFarmSim เมนูหลัก';
const IMAGE = path.join(__dirname, '..', 'richmenu', 'game-richmenu.jpg');

async function api(method, url, body, headers = {}) {
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${TOKEN}`, ...(body && !(body instanceof Buffer) ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body instanceof Buffer ? body : body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

async function run() {
  if (!TOKEN) throw new Error('ยังไม่ได้ตั้งค่า GAME_LINE_CHANNEL_ACCESS_TOKEN (โทเคนของ OA เกม ไม่ใช่ของเลขา)');
  if (!fs.existsSync(IMAGE)) throw new Error('ไม่พบภาพเมนู richmenu/game-richmenu.png');

  // 1) ลบเมนูเก่าของเกมที่เคยสร้างไว้ (กันเมนูซ้ำสะสม)
  const { richmenus } = await api('GET', 'https://api.line.me/v2/bot/richmenu/list');
  for (const m of richmenus || []) {
    if (String(m.name).startsWith(NAME_PREFIX)) { await api('DELETE', `https://api.line.me/v2/bot/richmenu/${m.richMenuId}`); console.log('ลบเมนูเก่า:', m.richMenuId); }
  }

  // 2) สร้างเมนู 4 ปุ่มเท่ากัน 2x2 (ภาพ 2500x1686)
  const created = await api('POST', 'https://api.line.me/v2/bot/richmenu', {
    size: { width: 2500, height: 1686 }, selected: true, name: `${NAME_PREFIX} ${new Date().toISOString().slice(0, 10)}`, chatBarText: 'เมนูเกม',
    areas: [
      { bounds: { x: 0, y: 0, width: 1250, height: 843 }, action: { type: 'uri', label: 'เข้าเล่นเกม', uri: `https://liff.line.me/${LIFF_ID}` } },
      { bounds: { x: 1250, y: 0, width: 1250, height: 843 }, action: { type: 'uri', label: 'อัปโหลดโปรไฟล์', uri: `https://liff.line.me/${LIFF_ID}/me?tab=profile` } },
      { bounds: { x: 0, y: 843, width: 1250, height: 843 }, action: { type: 'uri', label: 'ติชม/เสนอแนะ', uri: `https://liff.line.me/${LIFF_ID}/me?tab=feedback` } },
      { bounds: { x: 1250, y: 843, width: 1250, height: 843 }, action: { type: 'message', label: 'ลงโฆษณาในเกม', text: 'ลงโฆษณา' } },
    ],
  });
  const id = created.richMenuId; console.log('สร้างเมนูแล้ว:', id);

  // 3) อัปโหลดภาพ  4) ตั้งเป็นเมนูเริ่มต้นของทุกคน
  await api('POST', `https://api-data.line.me/v2/bot/richmenu/${id}/content`, fs.readFileSync(IMAGE), { 'Content-Type': 'image/jpeg' }); console.log('อัปโหลดภาพแล้ว');
  await api('POST', `https://api.line.me/v2/bot/user/all/richmenu/${id}`);
  console.log('✅ ตั้งเป็นเมนูเริ่มต้นของ OA เกมเรียบร้อย — เปิดแชท OA ในไลน์จะเห็นเมนูใหม่ (อาจต้องปิด-เปิดแชทหนึ่งครั้ง)');
}
run().catch((e) => { console.error('❌', e.message); process.exit(1); });
