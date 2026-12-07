// ทดสอบทะเบียนโมดูลของ Bio: ทุกช่อง state ต้องมีเจ้าของ 1 โมดูลพอดี — รัน: node server/bioModulesTest.js
const Bio = require('../public/bio.js');
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('❌', m); } else console.log('✅', m); };
const s = Bio.newWater(1, { sal: 5 }); s.dye = 0; s.cr = 0;
const owner = {}; let dup = [];
Bio.MODULES.forEach((m) => m.pools.forEach((k) => { if (owner[k]) dup.push(k + ' (' + owner[k] + ' และ ' + m.id + ')'); owner[k] = m.id; }));
ok(Bio.MODULES.length >= 10 && Bio.MODULES.every((m) => m.id && m.name && Array.isArray(m.pools) && m.where && Array.isArray(m.settings)), 'ทะเบียนโมดูลครบรูปแบบ (' + Bio.MODULES.length + ' โมดูล)');
ok(!dup.length, 'ไม่มีช่อง state ที่มีเจ้าของซ้ำ ' + dup.join(', '));
const orphan = Object.keys(s).filter((k) => !owner[k]); ok(!orphan.length, 'ทุกช่อง state มีเจ้าของ' + (orphan.length ? ' — ไม่มีเจ้าของ: ' + orphan.join(', ') : ''));
const ghost = Object.keys(owner).filter((k) => !(k in s)); ok(!ghost.length, 'ไม่มีช่องที่ลงทะเบียนแต่ไม่มีจริง' + (ghost.length ? ': ' + ghost.join(', ') : ''));
console.log(fail ? '\n❌ ไม่ผ่าน ' + fail + ' ข้อ' : '\n✅ ผ่านทั้งหมด'); process.exit(fail ? 1 : 0);
