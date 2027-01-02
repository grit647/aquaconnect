// ทดสอบการแยกข้อมูลหลายบ่อ (public/ponds.js) — ไม่ใช้ฐานข้อมูล
const assert = require('assert');
const P = require('../public/ponds');

const make = () => ({
  water: 1.2, stocked: true, popSaved: { n: 150000, t0: 10 }, massSaved: null, pumps: { reservoir: { on: 'res' }, culture: { on: 'cul' } }, alMsg: null,
  cost: { fuelL: 10, kwh: 500, feedBaht: 9000, plBaht: 22500, capexBaht: 70000, res: { kwh: 5 } },
  cfg: { name: 'ฟาร์ม', rai: 1.5, system: 'earth', salinity: 10, species: 'vannamei', stock: 150000, level: 1.2, pit: 'tr', cid: 'abc', equip: [{ id: 1, type: 'aerator' }], harvestLog: [{ kg: 100 }], crops: [{ p: 1 }],
    wq: { ph: 8 }, rwq: { ph: 7 }, bio: { b: 1 }, rbio: { b: 2 }, reservoir: { rai: 7, level: 2 }, dog: { n: 3 }, aerStore: [{ model: 'x' }], hist: { culture: { t: [1] }, reservoir: { t: [2] } } }
});

// 1) เซฟเดิม = บ่อเดียว ไม่มีอะไรเปลี่ยน
let s = make();
assert.strictEqual(P.count(s), 1); assert.strictEqual(P.switchTo(s, 1), null); assert.strictEqual(P.addPool(s, { kwh: 5 }), false); assert.deepStrictEqual(P.drawShare(s, 10, 100), {});
assert.deepStrictEqual(s, make());

// 2) เพิ่มบ่อ 2 แล้วสลับไป : บ่อใหม่ว่าง ส่วนกลางคงเดิม
assert.strictEqual(P.add(s, { rai: 3, pe: true }), 1);
assert.ok(P.switchTo(s, 1, { floor: { nx: 1 } }));
assert.strictEqual(s.water, 0); assert.strictEqual(s.stocked, false); assert.strictEqual(s.popSaved, null); assert.strictEqual(s.cfg.rai, 3); assert.strictEqual(s.cfg.system, 'pe'); assert.strictEqual(s.cfg.stock, 300000);
assert.strictEqual(s.cfg.cid, undefined, 'บ่อใหม่ต้องได้รหัสรุ่นของตัวเอง (กันเครดิตซ้ำ/ชนกัน)');
['equip', 'harvestLog', 'crops', 'wq', 'bio'].forEach((k) => assert.strictEqual(s.cfg[k], undefined, k));
assert.deepStrictEqual(s.cost, { fuelL: 0, kwh: 5, capexBaht: 70000, res: { kwh: 5 } }, 'ต้นทุนบ่อพักตามมาเป็นของฟาร์ม');
assert.deepStrictEqual(s.cfg.rwq, { ph: 7 }); assert.deepStrictEqual(s.cfg.rbio, { b: 2 }); assert.deepStrictEqual(s.cfg.dog, { n: 3 }); assert.strictEqual(s.cfg.aerStore.length, 1);
assert.strictEqual(s.cfg.hist.culture, undefined); assert.deepStrictEqual(s.cfg.hist.reservoir, { t: [2] });
assert.deepStrictEqual(s.pumps, { reservoir: { on: 'res' }, culture: null });

// 3) ใช้บ่อ 2 แล้วสลับกลับ ผ่านการเซฟ/โหลด (JSON) : บ่อ 1 กลับมาครบ บ่อ 2 ไม่หาย
s.water = 0.5; s.cost.kwh = 40; s.cfg.equip = [{ id: 9, type: 'pump' }];
s = JSON.parse(JSON.stringify(s));
const back = P.switchTo(s, 0);
assert.deepStrictEqual(back.floor, { nx: 1 });
const o = make();
P.POND_CFG.forEach((k) => assert.deepStrictEqual(s.cfg[k], o.cfg[k], k));
assert.deepStrictEqual(s.cost, o.cost); assert.strictEqual(s.water, 1.2); assert.strictEqual(s.stocked, true); assert.deepStrictEqual(s.popSaved, o.popSaved);
assert.deepStrictEqual(s.cfg.hist, o.cfg.hist); assert.deepStrictEqual(s.pumps, o.pumps);
assert.strictEqual(s.cfg.pondStore.recs[1].water, 0.5); assert.strictEqual(s.cfg.pondStore.recs[1].cost.kwh, 35);   /* 40 มีส่วนบ่อพัก 5 ปนอยู่ */ assert.strictEqual(s.cfg.pondStore.recs[0], null);

// 4) ปันต้นทุนตามปริมาณน้ำ : ตัวอย่าง 10,000 บาท ดึง 6,000 แล้ว 4,000 จากน้ำ 10,000 คิว
assert.strictEqual(P.addPool(s, { matBaht: 10000, feedBaht: 999 }), true);
const m0 = s.cost.matBaht || 0;
P.drawShare(s, 6000, 10000);
assert.strictEqual(Math.round(s.cost.matBaht - m0), 6000);
P.switchTo(s, 1); P.drawShare(s, 4000, 4000);
assert.strictEqual(Math.round(s.cost.matBaht), 4000);
assert.strictEqual(Math.round(s.cfg.pondStore.pool.matBaht), 0);
assert.strictEqual(s.cfg.pondStore.pool.feedBaht, undefined, 'ค่าอาหารไม่ใช่ต้นทุนส่วนกลาง');
// น้ำที่ยังไม่ถูกดึง ต้นทุนค้างในกอง
P.addPool(s, { kwh: 100 }); P.drawShare(s, 25, 100);
assert.strictEqual(Math.round(s.cfg.pondStore.pool.kwh), 75);

console.log('ponds: ผ่านทั้งหมด');
