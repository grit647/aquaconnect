// สั่งซิงก์ริชเมนู OA "Aqua Farm Simulator" เอง (ปกติเซิร์ฟเวอร์ทำให้อัตโนมัติหลัง Deploy อยู่แล้ว ดู server/gameRichMenu.js)
//   node server/setupGameRichMenu.js          → ซิงก์ถ้าเมนูใน LINE ไม่ตรงกับโค้ด
//   node server/setupGameRichMenu.js --force  → สร้างใหม่ทับแม้ตรงกัน
// ต้องตั้งใน .env: GAME_LINE_CHANNEL_ACCESS_TOKEN (โทเคนของ OA เกม) — ห้ามใส่รหัสลับในแชท/โค้ด
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { syncGameRichMenu } = require('./gameRichMenu');
syncGameRichMenu({ force: process.argv.includes('--force'), log: (m) => console.log(m) })
  .then((r) => { console.log(r.action === 'skipped' ? '⚠️ ข้าม: ' + r.reason : r.action === 'unchanged' ? '✅ เมนูใน LINE ตรงกับโค้ดอยู่แล้ว ไม่ต้องทำอะไร' : '✅ อัปเดตเมนูเรียบร้อย — เปิดแชท OA ในไลน์จะเห็นเมนูใหม่ (อาจต้องปิด-เปิดแชทหนึ่งครั้ง)'); process.exit(r.action === 'skipped' ? 1 : 0); })
  .catch((e) => { console.error('❌', e.message); process.exit(1); });
