// แคชค่าตั้งเกมที่อ่านบ่อยแต่แทบไม่เปลี่ยน (สายพันธุ์/ราคา/โมดูล/สวิตช์/ค่าจมอาหาร/วัสดุ) ไว้ในหน่วยความจำเซิร์ฟเวอร์ — เจ้าของสั่ง 2026-12-13 (ข้อ A หลังวัดประสิทธิภาพ)
// เหตุผล: แต่ละเส้นทางอ่านฐานข้อมูล (คำสั่งละ ~80–100 ms ข้ามเครื่อง) บางเส้นทางอ่านหลายคำสั่ง + ถ้าสายฐานข้อมูลว่างต้องเปิดสายใหม่ (~700 ms) ทั้งที่ค่าไม่เปลี่ยน
// รุ่นที่ 2 (stale-while-revalidate): หมดอายุ (TTL) แล้ว **ไม่ให้ผู้เล่นรอ** — ตอบค่าเก่าทันทีแล้วรีเฟรชเบื้องหลัง (ผู้ขอพร้อมกันแชร์การรีเฟรชเดียว) ; ค่าเก่าเกิน STALE_MS ถึงจะรอค่าใหม่ ; ถ้ารีเฟรชล้มเหลวคงค่าเก่าไว้
// ความถูกต้อง: แอดมินบันทึกค่าใด ๆ (PUT/POST/PATCH/DELETE ใน /api/admin) → clear() ทันที ผู้เล่นเห็นค่าใหม่ในคำขอถัดไป (ไม่ใช้ค่าเก่า) ; ไม่แคชผลที่ล้มเหลว
const store = new Map();   // key → { v, t, p? } : v/t = ค่ากับเวลาที่ได้มา ; p = กำลังอ่านอยู่ (ผู้ขอพร้อมกันรอผลเดียวกัน ไม่อ่านซ้ำ)
const STALE_MS = 10 * 60 * 1000;
let gen = 0;
function load(key, fn, prev) {
  const myGen = gen, entry = prev ? { v: prev.v, t: prev.t } : {};
  entry.p = (async () => {
    try { const v = await fn(); if (myGen === gen && store.get(key) === entry) store.set(key, { v, t: Date.now() }); return v; }
    catch (err) { if (store.get(key) === entry) { if ('v' in entry) { delete entry.p; } else store.delete(key); } throw err; }   // ล้มเหลว: มีค่าเก่าก็เก็บไว้ ไม่มีก็ลบ
  })();
  store.set(key, entry); return entry.p;
}
function cached(key, ttlMs, fn) {
  const now = Date.now(), e = store.get(key);
  if (e && 'v' in e) {
    const age = now - e.t;
    if (e.p) return age < STALE_MS ? Promise.resolve(e.v) : e.p;                    // กำลังรีเฟรชอยู่แล้ว
    if (age < ttlMs) return Promise.resolve(e.v);                                   // ยังสด
    if (age < STALE_MS) { load(key, fn, e).catch(() => {}); return Promise.resolve(e.v); }   // หมดอายุ: ตอบค่าเก่าทันที + รีเฟรชเบื้องหลัง
    return load(key, fn, null);                                                     // เก่าเกินไป: รอค่าใหม่
  }
  if (e && e.p) return e.p;
  return load(key, fn, null);
}
const clear = () => { gen++; store.clear(); };
module.exports = { cached, clear, _store: store, STALE_MS };
