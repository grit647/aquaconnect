// กันบั๊ก "คอมเมนต์ท้ายบรรทัดกลืนโค้ดที่เหลือ" (เกิดจริง 2026-12-07: เติม // กลางบรรทัดที่มีหลายคำสั่ง ทำให้เกมที่โหลดจากเซฟพัง นาฬิกาไม่วิ่ง)
// รัน: node server/commentSwallowTest.js
// ตรวจแบบประมาณ: หาบรรทัดที่มี // (นอกเครื่องหมายคำพูด) แล้วหลังนั้นยังมีหน้าตาเป็นคำสั่งโค้ด เช่น "); state.x = ..." หรือ "); foo(...)"
const fs = require('fs'), path = require('path');
const PUB = path.join(__dirname, '..', 'public');
const files = ['sim.js', 'pond3d.js', 'shrimp.js', 'bio.js', 'rec.js', 'rec-ui.js'].map((f) => path.join(PUB, f))
  .concat(fs.readdirSync(path.join(PUB, 'bio-mods')).map((f) => path.join(PUB, 'bio-mods', f)))
  .concat(fs.readdirSync(path.join(PUB, 'bio-parts')).map((f) => path.join(PUB, 'bio-parts', f)));
const BS = String.fromCharCode(92);   // เครื่องหมาย \
let bad = 0;
files.forEach((f) => {
  fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    let q = null, cut = -1;
    for (let k = 0; k < line.length - 1; k++) {
      const ch = line[k];
      if (q) { if (ch === BS) k++; else if (ch === q) q = null; continue; }
      if (ch === '"' || ch === "'" || ch === '`') { q = ch; continue; }
      if (ch === '/' && line[k + 1] === '/' && line[k - 1] !== ':') { cut = k; break; }
      if (ch === '/' && line[k + 1] !== '/' && /[(,=:?&|!]\s*$/.test(line.slice(0, k))) {   // อาจเป็น regex literal — ข้ามไปหาตัวปิด
        let m = k + 1; while (m < line.length && line[m] !== '/') { if (line[m] === BS) m++; m++; } k = m;
      }
    }
    if (cut < 0) return;
    const rest = line.slice(cut + 2);
    if (/\)\s*;\s*(?:const |let |var |if \(|for \(|return\b|[A-Za-z_$][\w$.]*\s*(?:=[^=]|\())/.test(rest) || /\s(?:let|const|var)\s+[A-Za-z_$][\w$]*\s*=[^=]/.test(rest) || /\selse\s+(?:if\s*\(|\{)/.test(rest) || /\s[A-Za-z_$][\w$.]*\.(?:add|push|remove|setScalar|set)\([^)]*\);\s*$/.test(rest)) {   // + else if/else { ที่ตกอยู่ในคอมเมนต์ + คำสั่ง obj.add(...); ท้ายบรรทัด (พลาดมาแล้วหลายครั้งในงานนกกาน้ำ)   // + ประกาศตัวแปรต่อท้ายคอมเมนต์ (เกิดจริง 2026-12-13: const PING_MS = 8000; // … let curOut = …)
      bad++; console.log('❌', path.basename(f) + ':' + (i + 1), '— มีโค้ดตามหลัง // : ' + rest.slice(0, 90).trim());
    }
  });
});
console.log(bad ? '\n❌ พบ ' + bad + ' จุดที่คอมเมนต์อาจกลืนโค้ด' : '\n✅ ไม่พบคอมเมนต์ที่กลืนโค้ดท้ายบรรทัด (' + files.length + ' ไฟล์)');
process.exit(bad ? 1 : 0);
