// ทดสอบคาราโอเกะ: node server/karaokeTest.js
// (1) ตัวอ่านเนื้อเพลงใน public/music.js (.kar แบบ TIS-620 ภาษาไทย, UTF-8, lyric 0x05) (2) คลังเพลงในฐานข้อมูล (ใส่ → รายการ → ไฟล์ → ลบ) ไม่ทิ้งข้อมูลทดสอบ
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs'), path = require('path'), vm = require('vm');
let failures = 0; const check = (label, ok, extra) => { if (!ok) failures++; console.log((ok ? '✅ ' : '❌ ') + label + (extra ? '  → ' + extra : '')); };

const ctx = { window: {}, Uint8Array, Math, Error, String, Number, TextDecoder, Array }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'music.js'), 'utf8'), ctx);
const { parseMidi, buildLyrics } = ctx.window.SimMidi;

// สร้างไฟล์ MIDI เล็ก ๆ: ความละเอียด 480 tick/ควอเตอร์ เทมโป 500000 us (= 1 ควอเตอร์ 0.5 วิ → 960 tick/วินาที)
function vlq(n) { const out = [n & 0x7f]; while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80); return out; }
function midi(events) {   // events: [{ tick, bytes:[...] }] เรียงตามเวลา
  const body = []; let last = 0; body.push(0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20);
  events.forEach((e) => { body.push(...vlq(e.tick - last), ...e.bytes); last = e.tick; }); body.push(0, 0xff, 0x2f, 0);
  const hdr = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0], trk = [0x4d, 0x54, 0x72, 0x6b, (body.length >>> 24) & 255, (body.length >>> 16) & 255, (body.length >>> 8) & 255, body.length & 255];
  return Buffer.from([...hdr, ...trk, ...body]);
}
const text = (tick, type, bytes) => ({ tick, bytes: [0xff, type, bytes.length, ...bytes] });
const ascii = (s) => Array.from(Buffer.from(s, 'latin1'));
const note = (tick, n, d) => [{ tick, bytes: [0x90, n, 80] }, { tick: tick + d, bytes: [0x80, n, 0] }];

(async () => {
  // --- .kar ไทย TIS-620: "การ" = A1 D2 C3 , "ดี" = B4 D5 ---
  const kar = midi([
    text(0, 0x01, ascii('@T')), text(0, 0x01, [0x40, 0x54, 0xe0, 0xb9, 0xc0]),   // @T + ไบต์ไทยในหัวไฟล์ (ต้องถูกข้าม)
    text(0, 0x01, [0x5c, 0xa1, 0xd2, 0xc3]),       // "\การ" ขึ้นย่อหน้าใหม่
    ...note(0, 60, 240), text(960, 0x01, [0xb4, 0xd5]),   // "ดี" ที่ 1.0 วิ
    text(1920, 0x01, [0x2f, 0xa1, 0xd2]),           // "/กา" ขึ้นบรรทัดใหม่ที่ 2.0 วิ
    text(2880, 0x01, [0xc3, 0x0d]),                 // "ร\r" จบบรรทัด
    text(3840, 0x01, [0xb4, 0xd5]), ...note(3840, 62, 240),
  ]);
  const s1 = parseMidi(kar.buffer.slice(kar.byteOffset, kar.byteOffset + kar.length)), L1 = buildLyrics(s1.lyr);
  check('.kar ไทย TIS-620: ได้ 3 บรรทัด', L1.lines.length === 3, JSON.stringify(L1.lines.map((l) => l.syl.map((x) => x.s).join(''))));
  check('ถอดรหัสไทยถูก (การดี / กา+ร / ดี)', L1.lines[0].syl.map((x) => x.s).join('') === 'การดี' && L1.lines[1].syl.map((x) => x.s).join('') === 'การ' && L1.lines[2].syl.map((x) => x.s).join('') === 'ดี');
  check('ข้ามหัวไฟล์ @T (ไม่เอาไปโชว์เป็นเนื้อเพลง)', !L1.lines.some((l) => l.syl.some((x) => /@/.test(x.s))));
  check('เวลาของคำถูก (1.0 วิ, 2.0 วิ, 4.0 วิ)', Math.abs(L1.lines[0].syl[1].t - 1) < 0.01 && Math.abs(L1.lines[1].t - 2) < 0.01 && Math.abs(L1.lines[2].t - 4) < 0.01, L1.lines.map((l) => l.t.toFixed(2)).join(','));
  check('parseMidi เดิมยังได้โน้ตครบ (2 โน้ต)', s1.notes.length === 2 && s1.length > 0, s1.notes.length + ' โน้ต');
  // --- UTF-8 ผ่าน lyric 0x05 (มาตรฐาน) ---
  const u8 = midi([text(0, 0x05, Array.from(Buffer.from('สวัสดี', 'utf8'))), text(480, 0x05, Array.from(Buffer.from('/ชาวประมง', 'utf8')))]);
  const L2 = buildLyrics(parseMidi(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length)).lyr);
  check('lyric 0x05 UTF-8: ได้ 2 บรรทัด ภาษาไทยถูก', L2.lines.length === 2 && L2.lines[0].syl[0].s === 'สวัสดี' && L2.lines[1].syl[0].s === 'ชาวประมง', JSON.stringify(L2.lines.map((l) => l.syl[0].s)));
  // --- ไม่มีเนื้อเพลง ---
  const nol = midi([...note(0, 60, 480)]); check('ไฟล์ไม่มีเนื้อเพลง → lines ว่าง ไม่พัง', buildLyrics(parseMidi(nol.buffer.slice(nol.byteOffset, nol.byteOffset + nol.length)).lyr).lines.length === 0);
  // --- บรรทัดยาวเกินถูกตัด ---
  const longEv = []; for (let i = 0; i < 30; i++) longEv.push(text(i * 100, 0x05, ascii('abcde'))); const L3 = buildLyrics(parseMidi((() => { const b = midi(longEv); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); })()).lyr);
  check('บรรทัดยาวเกิน 46 ตัวอักษรถูกตัดเป็นหลายบรรทัด', L3.lines.length >= 3 && L3.lines.every((l) => l.syl.map((x) => x.s).join('').length <= 51), L3.lines.length + ' บรรทัด');

  // --- คลังเพลงในฐานข้อมูล ---
  const { query, getPool } = require('./db'), karaoke = require('./karaoke');
  await karaoke.ensureTable();
  check('isMidi: MThd ผ่าน / ไฟล์อื่นไม่ผ่าน', karaoke.isMidi(kar) && !karaoke.isMidi(Buffer.from('hello world, not midi at all')));
  const r = await query('INSERT INTO game_karaoke (title, artist, filename, data, size, enabled, sort_order) VALUES ($1, $2, $3, $4, $5, true, 999999) RETURNING id', ['__ทดสอบ__', 'ศิลปิน', 'test.kar', kar, kar.length]); const id = r.rows[0].id;
  try {
    karaoke.clearCache(); const list = await karaoke.publicList(); check('publicList เห็นเพลงที่เปิดอยู่', list.some((x) => x.id === id && x.title === '__ทดสอบ__'));
    const f = await karaoke.fileOf(id); check('fileOf คืนไบต์ไฟล์ตรงต้นฉบับ', f && Buffer.compare(f, kar) === 0);
    check('fileOf รหัสไม่ถูกรูปแบบ → null', (await karaoke.fileOf("1' OR '1'='1")) === null);
    await query('UPDATE game_karaoke SET enabled = false WHERE id = $1', [id]); karaoke.clearCache();
    check('เพลงที่ปิดอยู่ไม่โผล่ในรายการ และโหลดไฟล์ไม่ได้', !(await karaoke.publicList()).some((x) => x.id === id) && (await karaoke.fileOf(id)) === null);
  } finally { await query('DELETE FROM game_karaoke WHERE id = $1', [id]); karaoke.clearCache(); }
  check('ลบข้อมูลทดสอบแล้ว', ((await query("SELECT count(*)::int AS n FROM game_karaoke WHERE title = '__ทดสอบ__'")).rows[0].n) === 0);
  await getPool().end();
  console.log(failures ? '\n❌ ไม่ผ่าน ' + failures + ' ข้อ' : '\n✅ ผ่านทั้งหมด'); process.exit(failures ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
