// โมดูล วงจรชีวิตแพลงก์ตอน + ฟอสฟอรัสหมุนเวียน ของแบบจำลองน้ำ (เจ้าของสั่ง 2026-12-15 หลังพบว่าน้ำใสเกินจริง แพลงก์ตอนไม่บาน)
// มี 3 ส่วน: (1) ธนาคารเมล็ดพันธุ์แพลงก์ตอนพืช — ส่วนหนึ่งของที่จมก้นบ่อกลายเป็นระยะพัก (สปอร์/ซีสต์) แล้วงอกคืนเมื่อโดนกวน (ลม ใบพัดตีน้ำ กุ้งคุ้ย) • (2) ไข่พักของแพลงก์ตอนสัตว์ในตะกอน ฟักตามอุณหภูมิ/ความเค็ม ทำให้ฟื้นเองได้แม้เหลือ 0 • (3) การคืนฟอสฟอรัสคู่กับไนโตรเจนทุกครั้งที่จุลินทรีย์/สัตว์ย่อยสลาย (N:P มวล 7.2 เท่า phyto.js) — เดิมคืนแต่ N ทำให้ N ล้น P ขาด
// ที่มา: บ่อกุ้งจริงมี P หมุนเวียนจากตะกอน (Lemonnier 2018, Thailand nutrient budget) • ซีสต์/สปอร์ในตะกอนงอกเมื่อถูกกวนขึ้นมา (Ellegaard 2017, Frontiers 2025 — เป็นงานทะเลสาบ/ชายฝั่ง ใช้กับบ่ออนุมาน) • ค่าคงที่ด้านล่างเป็น **ค่าประมาณตั้งต้น** ปรับได้
(function (root) {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const NP = 7.2;   // มวล N ต่อ P ของสารอินทรีย์ที่ย่อยสลาย (C:N 5.7 และ C:P 41 เดียวกับ phyto.js)
  const SEED_F = { dia: 0.25, grn: 0.05, cya: 0.2, din: 0.3 };   // สัดส่วนของที่จมที่กลายเป็นระยะพัก
  const SEED0 = { dia: 0.02, grn: 0.02, cya: 0.004, din: 0.004 }, EGG0 = { cop: 0.005, rot: 0.005 };   // ธนาคารเริ่มต้นของบ่อใหม่ g C/ตร.ม. (ดินบ่อธรรมชาติมีเมล็ดพันธุ์ติดมา)
  const KG = 0.02, KH = 0.01, SEED_DEC = 0.0004, EGG_DEC = 0.0005, EGG_F = 0.1;   // งอก/ฟัก/สลายต่อชม. • สัดส่วนผลผลิตซูแพลงก์ตอนที่เป็นไข่พัก
  const fresh = () => ({ seed: Object.assign({}, SEED0), egg: Object.assign({}, EGG0) });
  // e = { h, z, fT2, wind, aerKw, act(กิจกรรมกุ้ง 0–1), sinkBy{กลุ่ม: ก.C/ตร.ม./ชม.}, zoo: {cop:{prod(มก.C/ล./ชม.), sf}, rot:{…}} }
  // คืน { dPhy{}, dZoo{}, seedForm(ก.C/ตร.ม./ชม. — ให้ตัวกลางหักออกจากของที่จมลงตะกอนอินทรีย์), res }
  const M = { id: 'recycle', NP, fresh, step(s, e, U) {
    const rc = s.rc || (s.rc = fresh()), h = e.h, z = e.z, fT2 = e.fT2;
    const res = clamp(0.1 + 0.05 * Math.min(10, e.wind || 0) + 0.3 * Math.min(1, (e.aerKw || 0) / 3) + 0.4 * (e.act || 0), 0, 1);   // ดัชนีการกวนตะกอน
    const dPhy = {}; let seedForm = 0;
    for (const k in SEED_F) { const form = SEED_F[k] * ((e.sinkBy && e.sinkBy[k]) || 0), germ = KG * res * fT2 * (rc.seed[k] || 0); rc.seed[k] = Math.max(SEED0[k] * 0.5, (rc.seed[k] || 0) + (form - germ - SEED_DEC * (rc.seed[k] || 0)) * h);   /* ก้นบ่อ/ลม/น้ำเติมมีเชื้อติดมาเสมอ ไม่หมดเกลี้ยง */ dPhy[k] = germ / z; seedForm += form; }
    const dZoo = {}; for (const k in EGG0) { const zi = e.zoo && e.zoo[k] ? e.zoo[k] : { prod: 0, sf: 0 }, form = EGG_F * zi.prod, hatch = KH * fT2 * zi.sf * (rc.egg[k] || 0); rc.egg[k] = Math.max(0, (rc.egg[k] || 0) + (form * z - hatch - EGG_DEC * (rc.egg[k] || 0)) * h); dZoo[k] = hatch / z - form; }
    return { dPhy, dZoo, seedForm, res };
  } };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else (root.BioMod = root.BioMod || {})['recycle'] = M;
})(typeof window !== 'undefined' ? window : globalThis);
