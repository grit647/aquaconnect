/* ใบสั่งจัดการน้ำบ่อกุ้ง — ยกสูตรจาก Excel "excel1.4pro" ของเจ้าของ (เจ้าของยืนยันสูตร 100% เมื่อ 2026-12-29)
 * คิดฝั่งเซิร์ฟเวอร์เท่านั้น (สูตรไม่ส่งไปหน้าเว็บ)
 * ที่มา: ชีต DATA (ค่ามาตรฐานตามความเค็ม, ความเสี่ยง DC-DO, สูตรปรับ CK-CX) · หน้ารวมฯ H-N (ปริมาณปูน/ไร่) · Feedtime Y-AF (เวลาลง) */

/* ค่ามาตรฐาน [ความเค็มเริ่ม, Alk, Ca, Mg] */
const STD = [[36, 180, 450, 900], [26, 180, 400, 800], [21, 170, 400, 700], [16, 160, 350, 600], [13, 150, 250, 450], [9, 130, 200, 300], [3, 120, 120, 150], [0, 100, 80, 30]];

const FIELDS = { area: [0.1, 1000], age: [0, 999], phAm: [5, 11], phPm: [5, 11], alk: [1, 600], mg: [1, 5000], ca: [1, 3000], temp: [10, 45], sal: [0, 45] };
const LABELS = { area: 'ขนาดบ่อ (ไร่)', age: 'อายุกุ้ง (วัน)', phAm: 'pH เช้า', phPm: 'pH บ่าย', alk: 'อัลคาไลน์', mg: 'แมกนีเซียม', ca: 'แคลเซียม', temp: 'อุณหภูมิน้ำ', sal: 'ความเค็ม' };

const text = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').trim().slice(0, n);

/* ตรวจค่าที่กรอก → { input } หรือ { error } */
function parseInput(b) {
  b = b || {};
  const input = { farm: text(b.farm, 60), pond: text(b.pond, 40), date: text(b.date, 10), note: text(b.note, 300) };
  if (!input.pond) return { error: 'กรอกชื่อบ่อก่อน' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || isNaN(Date.parse(input.date)) || new Date(input.date).toISOString().slice(0, 10) !== input.date) return { error: 'วันที่ไม่ถูกต้อง' };
  for (const k of Object.keys(FIELDS)) {
    const raw = k === 'age' && (b[k] === '' || b[k] == null) ? 0 : b[k], v = Number(raw), [min, max] = FIELDS[k];   /* อายุว่าง/0 = เตรียมน้ำ (ยังไม่ปล่อยกุ้ง) */
    if (raw === '' || raw == null || !Number.isFinite(v)) return { error: 'ยังไม่ได้กรอก ' + LABELS[k] };
    if (v < min || v > max) return { error: LABELS[k] + ' ต้องอยู่ระหว่าง ' + min + '–' + max };
    input[k] = v;
  }
  return { input };
}

function stdFor(sal) {
  const s = Math.round(sal), r = STD.find((x) => s >= x[0]) || STD[STD.length - 1];
  return { alk: r[1], ca: r[2], mg: r[3] };
}

function calc(d) {
  const T = stdFor(d.sal), { phAm: am, phPm: pm, alk, ca, mg, temp, sal, age } = d;
  const prep = !age;
  const bio = sal <= 3; /* ความเค็มต่ำใช้จุลินทรีย์แทน BKC */

  const risk = [
    ['EMS', pm < 7.7 && alk < T.alk && ca < T.ca && mg > T.mg],
    ['ตัวแดง', am > 7.8 && ca < T.ca && mg > T.mg && sal > 3],
    ['หัวเหลือง', am > 7.9 && ca > T.ca && mg < T.mg && sal < 10 && ca - T.ca > 180 && age <= 50 && age < 50 && temp > 27],
    ['ตะคริว/ตัวขุ่น', (pm < 7.8 && ca < T.ca && mg < T.mg) || (am > 8 && ca > T.ca && mg < T.mg && temp > 32)],
    ['ลอกคราบนิ่ม', am < 7.6 && ca < T.ca && mg < T.mg && alk < T.alk && age > 50],
    ['EHP/ATM', am > 8 && ca > T.ca && mg < T.mg && age < 45]
  ].map(([name, bad]) => ({ name, bad: !prep && bad }));   /* เตรียมน้ำ = ยังไม่มีกุ้ง ไม่ประเมินโรค */
  const yellow = risk[2].bad;

  /* ปริมาณต่อไร่ (0 = ไม่ใช้) */
  const mgo = (mg <= T.mg && am <= 7.5) ? 10 : 0;
  const calcium = pm <= 7.9 ? 0 : 25;
  const cement = (calcium === 25 || am >= 7.7) ? 0 : 10;
  const gypsum = ca < T.ca ? 5 : 0;
  const molasses = pm >= 8.1 ? 10 : 0;
  const germ = pm >= 8.2 ? (bio ? 30 : 0.5) : 0;
  const mgOk = mg >= T.mg && am >= 7.6;
  const salt = !mgOk ? 10 : (yellow ? 15 : 0);

  /* เวลาลง */
  const diff = pm - am;
  const calciumTime = !calcium ? null : diff >= 0.5 - 1e-9 ? '06.00' : pm >= 8 ? '19.00' : null;
  /* ยิปซัม: สูตรใน Excel ดูเงื่อนไขช่อง MgO (ยกมาตามไฟล์) */
  const gypsumTime = !gypsum ? null : (mgo === 10 && (mg - ca) >= 50 && pm >= 8) ? '19.00' : '06.00';
  const molassesTime = !molasses ? null : pm >= 8.5 ? '21.00' : '19.00';
  const germTime = !germ ? null : bio ? '15.00' : pm >= 8.5 ? '09.00' : pm >= 8.3 ? '13.00' : '15.00';
  const saltTime = !salt ? null : salt === 10 ? (am <= 7.6 ? '06.00' : '19.00') : '19.00';

  const items = [
    ['mgo', 'ปูน MgO', mgo, 'กก.', mgo ? '06.00' : null],
    ['cement', 'ปูนซีเมนต์', cement, 'กก.', cement && am <= 7.6 ? '06.00' : null],
    ['calcium', 'ปูนแคลเซียม', calcium, 'กก.', calciumTime],
    ['gypsum', 'ปูนยิปซัม', gypsum, 'กก.', gypsumTime],
    ['molasses', 'กากน้ำตาล', molasses, 'กก.', molassesTime],
    ['germ', bio ? 'จุลินทรีย์' : 'BKC', germ, 'ลิตร', germTime],
    ['salt', 'ดีเกลือ', salt, 'กก.', saltTime]
  ].map(([key, name, perRai, unit, time]) => ({ key, name, perRai, unit, time, total: Math.round(perRai * d.area * 100) / 100 }));

  /* สูตรปรับค่าอัลคาไลน์ (ใช้เมื่อ Alk ≤ มาตรฐาน) */
  const adjust = [];
  if (am < 7.7 && alk < T.alk && ca < T.ca) adjust.push('โซเดียม 25 กก./ไร่ ปูนขาว 10 กก./ไร่ แร่ธาตุรวม 10 กก./ไร่');
  if (am > 7.8 && alk < T.alk && ca < T.ca) adjust.push('โซเดียม 25 กก./ไร่ แร่ธาตุรวม 10 กก./ไร่');
  if (am > 7.8 && alk < T.alk && mg > T.mg) adjust.push('โซเดียม 25 กก./ไร่ ปูนยิปซัม 10 กก./ไร่ แร่ธาตุรวม 5 กก./ไร่');

  return {
    prep,
    std: T,
    use: items.filter((i) => i.perRai > 0).sort((a, b) => String(a.time || '99').localeCompare(String(b.time || '99'))),
    skip: items.filter((i) => !i.perRai).map((i) => i.name),
    risk, adjust
  };
}

module.exports = { parseInput, calc, stdFor };
