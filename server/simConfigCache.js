// แคชค่าตั้งเกมที่อ่านบ่อยแต่แทบไม่เปลี่ยน (สายพันธุ์/ราคา/โมดูล/สวิตช์/ค่าจมอาหาร/วัสดุ) ไว้ในหน่วยความจำเซิร์ฟเวอร์ — เจ้าของสั่ง 2026-12-13 (ข้อ A หลังวัดประสิทธิภาพ)
// เหตุผล: แต่ละเส้นทางอ่านฐานข้อมูลข้ามภูมิภาค ใช้เวลากลาง 300–700 ms ทั้งที่ค่าไม่เปลี่ยน และเกมเรียก /api/sim/flags ซ้ำ 4 ครั้งตอนเปิด
// ความถูกต้อง: แอดมินบันทึกค่าใด ๆ (PUT/POST/PATCH/DELETE ใน /api/admin) → clear() ทันที ผู้เล่นเห็นค่าใหม่ในคำขอถัดไป ; มีอายุสูงสุด TTL เผื่อแก้ค่าที่อื่น ; ไม่แคชผลที่ล้มเหลว
const store = new Map();   // key → { v, t } (มีผลแล้ว) | { p } (กำลังอ่านอยู่ — ผู้ขอพร้อมกันรอผลเดียวกัน ไม่อ่านซ้ำ)
let gen = 0;
function cached(key, ttlMs, fn) {
  const now = Date.now(), e = store.get(key);
  if (e && 'v' in e && now - e.t < ttlMs) return Promise.resolve(e.v);
  if (e && e.p) return e.p;
  const myGen = gen, entry = {};
  entry.p = (async () => {
    try { const v = await fn(); if (myGen === gen && store.get(key) === entry) store.set(key, { v, t: Date.now() }); return v; }
    catch (err) { if (store.get(key) === entry) store.delete(key); throw err; }
  })();
  store.set(key, entry);
  return entry.p;
}
const clear = () => { gen++; store.clear(); };
module.exports = { cached, clear, _store: store };
