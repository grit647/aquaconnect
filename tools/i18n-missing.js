/* หาข้อความไทยในเกมที่ยังไม่มีคำแปล: node tools/i18n-missing.js  (ใช้หลังเพิ่มข้อความใหม่ในเกม) */
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const out = path.join(os.tmpdir(), 'aqua-seg.json');
cp.execFileSync(process.execPath, [path.join(__dirname, 'i18n-extract.js'), out], { stdio: 'ignore' });
global.window = {}; require('../public/i18n-en.js');
const miss = JSON.parse(fs.readFileSync(out, 'utf8')).filter((x) => window.__EN[x.th] == null && !/^[ก-๙]$/.test(x.th));
miss.forEach((x) => console.log(x.f + '\t' + x.th));
console.log('ยังไม่มีคำแปล', miss.length, 'รายการ');
