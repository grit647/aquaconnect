// สร้างเมนูไลน์ (Rich Menu) ของ OA "Aqua Farm Simulator" แล้วตั้งเป็นเมนูเริ่มต้นของทุกคน (เจ้าของสั่ง 2026-12-08)
//   node server/setupGameRichMenu.js
// ต้องตั้งใน .env (หรือ Environment ของเครื่องที่รัน): GAME_LINE_CHANNEL_ACCESS_TOKEN (ของช่อง Messaging API ของ OA เกม) และ GAME_LIFF_ID
//   (GAME_LIFF_ID ไม่ตั้ง = ใช้ค่าสำรองของจริงในโค้ด) — ห้ามใส่รหัสลับในแชท/โค้ด
// รันซ้ำได้ปลอดภัย: ลบเมนูเก่าที่ชื่อขึ้นต้นด้วย "AquaFarmSim เมนูหลัก" ที่เคยสร้างไว้ก่อน แล้วสร้างใหม่ (ไม่แตะเมนูอื่น)
// ภาพ: richmenu/game-richmenu.png (เรนเดอร์จาก richmenu/game-richmenu.html ด้วย Edge — วิธีเรนเดอร์อยู่ในคอมเมนต์ของไฟล์ html)
// ปุ่มซ้าย = เข้าเล่นเกม (เปิด LIFF ของเกม) • ปุ่มขวา = ลงโฆษณาในเกม (ส่งข้อความ "ลงโฆษณา" → webhook /api/game/webhook ตอบรายละเอียด)
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');

const TOKEN = process.env.GAME_LINE_CHANNEL_ACCESS_TOKEN;
const LIFF_ID = process.env.GAME_LIFF_ID || '2013068430-WLM3bPqD';
const NAME_PREFIX = 'AquaFarmSim เมนูหลัก';
const IMAGE = path.join(__dirname, '..', 'richmenu', 'game-richmenu.png');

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

  // 2) สร้างเมนู 2 ปุ่มเท่ากัน (ภาพ 2500x843)
  const created = await api('POST', 'https://api.line.me/v2/bot/richmenu', {
    size: { width: 2500, height: 843 }, selected: true, name: `${NAME_PREFIX} ${new Date().toISOString().slice(0, 10)}`, chatBarText: 'เมนูเกม',
    areas: [
      { bounds: { x: 0, y: 0, width: 1250, height: 843 }, action: { type: 'uri', label: 'เข้าเล่นเกม', uri: `https://liff.line.me/${LIFF_ID}` } },
      { bounds: { x: 1250, y: 0, width: 1250, height: 843 }, action: { type: 'message', label: 'ลงโฆษณาในเกม', text: 'ลงโฆษณา' } },
    ],
  });
  const id = created.richMenuId; console.log('สร้างเมนูแล้ว:', id);

  // 3) อัปโหลดภาพ  4) ตั้งเป็นเมนูเริ่มต้นของทุกคน
  await api('POST', `https://api-data.line.me/v2/bot/richmenu/${id}/content`, fs.readFileSync(IMAGE), { 'Content-Type': 'image/png' }); console.log('อัปโหลดภาพแล้ว');
  await api('POST', `https://api.line.me/v2/bot/user/all/richmenu/${id}`);
  console.log('✅ ตั้งเป็นเมนูเริ่มต้นของ OA เกมเรียบร้อย — เปิดแชท OA ในไลน์จะเห็นเมนูใหม่ (อาจต้องปิด-เปิดแชทหนึ่งครั้ง)');
}
run().catch((e) => { console.error('❌', e.message); process.exit(1); });
