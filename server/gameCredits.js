// เครดิตในเกม (เจ้าของสั่ง 2026-12-27) — แยกจากเครดิตที่เติมด้วยเงิน (credits.js) ; ตอนนี้มีแค่การตั้งค่า ยังไม่นับ/แจกจริง
// amt = เครดิตต่อครั้ง ; limit = จำนวนครั้งสูงสุดตามช่วงใน per (0 = ไม่จำกัด)
const RULES = [
  { id: 'play_hour', label: 'เล่นครบ 1 ชั่วโมง (เวลาจริง)', amt: 5, limit: 3, per: 'ครั้ง/วัน' },
  { id: 'game_day', label: 'ผ่าน 1 วันในเกม', amt: 1, limit: 30, per: 'ครั้ง/วัน' },
  { id: 'sticker', label: 'ได้รับสติกเกอร์ (นับคนส่งละ 1 ครั้ง/วัน)', amt: 2, limit: 10, per: 'ครั้ง/วัน' },
  { id: 'bird_hit', label: 'ยิงนกบาดเจ็บ', amt: 1, limit: 30, per: 'ครั้ง/วัน' },
  { id: 'bird_kill', label: 'ยิงนกตาย', amt: 3, limit: 10, per: 'ครั้ง/วัน' },
  { id: 'dog_feed', label: 'ให้อาหารหมา', amt: 2, limit: 3, per: 'ครั้ง/วัน' },
  { id: 'profit', label: 'กำไรจากการเลี้ยง (ต่อกำไรทุก 1,000 บาท)', amt: 1, limit: 0, per: 'ครั้ง/รุ่น' },
  { id: 'rank_up', label: 'เลื่อนอันดับ Ranking ขึ้นจากเดิม', amt: 5, limit: 1, per: 'ครั้ง/วัน' },
  { id: 'rank_1', label: 'Ranking อันดับ 1 (ให้ใหม่ทุกวัน)', amt: 15, limit: 1, per: 'ครั้ง/วัน' },
  { id: 'rank_2', label: 'Ranking อันดับ 2 (ให้ใหม่ทุกวัน)', amt: 10, limit: 1, per: 'ครั้ง/วัน' },
  { id: 'rank_3', label: 'Ranking อันดับ 3 (ให้ใหม่ทุกวัน)', amt: 7, limit: 1, per: 'ครั้ง/วัน' },
  { id: 'first_1', label: 'เข้าเล่นคนแรกของวัน', amt: 15, limit: 1, per: 'ครั้ง/วัน' },
  { id: 'first_2', label: 'เข้าเล่นคนที่ 2 ของวัน', amt: 10, limit: 1, per: 'ครั้ง/วัน' },
  { id: 'first_3', label: 'เข้าเล่นคนที่ 3 ของวัน', amt: 7, limit: 1, per: 'ครั้ง/วัน' },
  { id: 'daily_login', label: 'เข้าเกมครั้งแรกของวัน (ทุกคน)', amt: 5, limit: 1, per: 'ครั้ง/วัน' },
  { id: 'streak7', label: 'เข้าเกมติดกัน 7 วัน', amt: 30, limit: 1, per: 'ครั้ง/7 วัน' },
  { id: 'weigh', label: 'สุ่มชั่งกุ้ง', amt: 1, limit: 1, per: 'ครั้ง/วันในเกม' },
  { id: 'tray', label: 'เช็กยอหลังให้อาหาร', amt: 1, limit: 4, per: 'ครั้ง/วันในเกม' },
  { id: 'stock', label: 'ปล่อยกุ้ง', amt: 10, limit: 1, per: 'ครั้ง/รุ่น' },
  { id: 'harvest', label: 'จับกุ้งจบรอบ', amt: 50, limit: 1, per: 'ครั้ง/รุ่น' },
  { id: 'survival70', label: 'อัตรารอดถึง 70% ตอนจับ', amt: 30, limit: 1, per: 'ครั้ง/รุ่น' },
  { id: 'visit', label: 'เยี่ยมฟาร์มเพื่อน', amt: 2, limit: 5, per: 'ครั้ง/วัน' },
  { id: 'survey', label: 'ตอบแบบสอบถาม', amt: 20, limit: 1, per: 'ครั้งเดียว' },
  { id: 'feedback', label: 'แจ้งปัญหา / เสนอแนะ', amt: 10, limit: 1, per: 'ครั้ง/วัน' },
];
const num = (v, d, max) => { const n = Number(v); return v !== '' && v != null && Number.isFinite(n) && n >= 0 ? Math.min(max, Math.floor(n)) : d; };
// ค่าที่บันทึกไว้ทับค่าเริ่มต้น ; สวิตช์รวมปิดจนกว่าแอดมินจะเปิด
function merge(saved) {
  const s = saved && typeof saved === 'object' ? saved : {}, rules = s.rules || {};
  return { on: s.on === true, rules: RULES.map((r) => { const o = rules[r.id] || {}; return { id: r.id, label: r.label, per: r.per, amt: num(o.amt, r.amt, 10000), limit: num(o.limit, r.limit, 10000), on: o.on !== false }; }) };
}
function toStore(body) {
  const b = body || {}, rules = {};
  merge({ rules: Object.fromEntries((Array.isArray(b.rules) ? b.rules : []).map((r) => [r && r.id, r])) }).rules.forEach((r) => { rules[r.id] = { amt: r.amt, limit: r.limit, on: r.on }; });
  return { on: b.on === true, rules };
}
module.exports = { RULES, merge, toStore };
