// เทสต์ตรรกะอาหารในฉาก 3 มิติ (public/pond3d.js) โดยสกัดฟังก์ชันจริงมารันในโหนด (ไม่ต้องใช้เบราว์เซอร์) — รัน: node server/pond3dLogicTest.js
// ครอบคลุม: ลมขับกระแสก้นบ่อพาเม็ดจมทวนลม, เม็ดลอยถูกลมพัด/คลื่นทำให้จมก่อนเวลา/หลุดไปกับน้ำที่สูบออก, ท่อระบายกลางบ่อดูดเม็ดที่พื้น
const fs = require('fs');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('✅ ' + m); } else { fail++; console.log('❌ ' + m); } };
const src = fs.readFileSync(__dirname + '/../public/pond3d.js', 'utf8');
const a = src.indexOf('  function fsMoveFeed(dt) {'), b = src.indexOf('  window.__p3FeedStat = () => {'); if (a < 0 || b < 0) { console.log('❌ หาฟังก์ชันใน pond3d.js ไม่เจอ'); process.exit(1); }
const code = src.slice(a, b);
global.window = {}; const nx = 40, nz = 30, cs = 2, N = nx * nz, mask = new Uint8Array(N);
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const dx = (i - nx / 2) / (nx / 2 - 1), dz = (j - nz / 2) / (nz / 2 - 1); if (dx * dx + dz * dz < 1) mask[j * nx + i] = 1; }
const mk = () => ({ nx, nz, cs, N, mask, x0: -nx, z0: -nz, feed: new Float32Array(N), pB: new Float32Array(N), pK: new Float32Array(N), pG: new Float32Array(N), u: new Float32Array(N), v: new Float32Array(N), bfx: new Float32Array(N), bfz: new Float32Array(N), feedTotal: 1 });
let FS = mk(); const pelletUc = () => 0.0905, fsKd = () => 0.7 / (1 + 0.6 * 1.2);
eval(code + '; global.moveFeed = fsMoveFeed; global.floatDrift = fsFloatDrift; global.waveHs = waveHs; global.outflow = window.__p3FeedOutflow; global.drainSuck = window.__p3DrainSuck;');
const cxOf = (arr) => { let s = 0, m = 0; for (let n = 0; n < N; n++) { s += arr[n] * (n % nx); m += arr[n]; } return m ? s / m : 0; }, total = (arr) => { let m = 0; for (let n = 0; n < N; n++) m += arr[n]; return m; };

// 1) เม็ดจมที่นอนบนพื้น: ลมเบาไม่ขยับ ลมแรงกลิ้งทวนลม (ก้นบ่อไหลย้อนกระแสผิวน้ำที่ลมขับ)
for (const [U, label] of [[3, 'ลม 3 ม./วิ'], [10, 'ลม 10 ม./วิ']]) { FS = mk(); window.__pond3dCfg = { windU: U, windV: 0 }; FS.feed[15 * nx + 20] = 5000; const x0 = cxOf(FS.feed); for (let k = 0; k < 20; k++) moveFeed(300); console.log('   ' + label + ': เม็ดบนพื้น x ' + x0.toFixed(1) + ' → ' + cxOf(FS.feed).toFixed(1)); if (U === 3) ok(Math.abs(cxOf(FS.feed) - x0) < 0.01, 'ลมเบา (3 ม./วิ): กระแสก้นบ่อต่ำกว่าค่าวิกฤต เม็ดจมที่พื้นนอนนิ่ง'); else ok(cxOf(FS.feed) < x0 - 2 && Math.abs(total(FS.feed) - 5000) < 1, 'ลมแรง (10 ม./วิ): เม็ดจมที่พื้นกลิ้งทวนลม (ไปทางตะวันตก) และมวลไม่หาย'); }
// 2) เม็ดลอย: ลมพัดไปใต้ลม คลื่นทำให้จมก่อนเวลา (มวลรวมเม็ดลอย + ของเสียที่พื้น คงที่)
FS = mk(); window.__pond3dCfg = { windU: 5, windV: 0, floatFeed: true }; FS.feed[15 * nx + 12] = 20000; { const x0 = cxOf(FS.feed); for (let k = 0; k < 12; k++) floatDrift(300); const sunk = total(FS.pB), left = total(FS.feed);
  console.log('   ลม 5 ม./วิ 1 ชม.: เม็ดลอยเหลือ ' + left.toFixed(0) + ' จมเป็นของเสีย ' + sunk.toFixed(0) + ' ศูนย์กลาง x ' + x0.toFixed(1) + ' → ' + cxOf(FS.feed).toFixed(1)); ok(cxOf(FS.feed) > x0 + 5 && Math.abs(left + sunk - 20000) < 1 && sunk > 1500 && sunk < 5000, 'เม็ดลอยถูกลมพัดไปใต้ลม + คลื่นทำให้จมก่อนเวลา ~16%/ชม. และมวลรวมคงที่'); }
FS = mk(); window.__pond3dCfg = { windU: 1.5, windV: 0, floatFeed: true }; FS.feed[15 * nx + 12] = 1000; for (let k = 0; k < 12; k++) floatDrift(300); ok(total(FS.pB) === 0, 'ลมเบา (< 2 ม./วิ): ไม่มีคลื่นพอจะทำให้เม็ดลอยจม');
// 3) เม็ดลอยหลุดไปกับน้ำที่สูบออก (ผิวน้ำถูกดูด 2 เท่าของสัดส่วนปริมาตร) เม็ดจมไม่หลุด
FS = mk(); window.__pond3dCfg = { floatFeed: true }; FS.feed[15 * nx + 20] = 1000; { const lost = outflow(0.1); ok(Math.abs(lost - 200) < 0.5 && Math.abs(total(FS.feed) - 800) < 0.5, 'สูบน้ำออก 10% ของปริมาตร → เม็ดลอยหลุด 20%'); }
FS = mk(); window.__pond3dCfg = { floatFeed: false }; FS.feed[15 * nx + 20] = 1000; ok(outflow(0.1) === 0 && total(FS.feed) === 1000, 'เม็ดจมไม่ถูกดูดออกไปกับน้ำผิว');
// 4) ท่อระบายกลางบ่อ (0,0): ดูดเม็ดจม/ตะกอนที่นอนใกล้ท่อมาก ไกลท่อไม่หลุด
FS = mk(); { const ci = Math.round(FS.nx / 2) + 0, cj = Math.round(FS.nz / 2), center = cj * nx + ci, far = 15 * nx + 33; FS.feed[center] = 1000; FS.feed[far] = 1000; FS.pB[center] = 500; const lost = drainSuck(0.05);
  console.log('   ท่อระบายกลางบ่อ (ระบาย 5%): หลุดจากกลางบ่อ ' + lost.toFixed(0) + ' ก. • เหลือที่กลางบ่อ ' + FS.feed[center].toFixed(0) + ' ที่ไกลท่อ ' + FS.feed[far].toFixed(0)); ok(lost > 100 && FS.feed[center] < 900 && FS.feed[far] === 1000 && FS.pB[center] < 450 && Math.abs(lost - (1000 - FS.feed[center])) < 1, 'ท่อระบายกลางบ่อดูดเม็ดจมและตะกอนที่นอนใกล้ท่อออก ไกลท่อไม่หลุด และนับกรัมที่หลุดถูกต้อง'); }
console.log('\n' + (fail ? '❌ ไม่ผ่าน ' + fail + ' ข้อ' : '✅ ผ่านทั้งหมด ' + pass + ' ข้อ')); process.exit(fail ? 1 : 0);
