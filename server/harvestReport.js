// หลังบ้านเมนู 15 : สรุปผลการจับกุ้งของผู้เล่นแต่ละคน อ่านจากเซฟเกม (เจ้าของสั่ง 2027-01-02)
const zlib = require('zlib');
const num = (v) => (Number.isFinite(Number(v)) && v != null && v !== '' ? Number(v) : null);
const lot = (q) => ({ age: num(q.age), mean: num(q.mean), kg: num(q.kg), price: num(q.price), income: num(q.income), last: !!q.last });
function cropsOf(data) {
  const d = JSON.parse(zlib.gunzipSync(data, { maxOutputLength: 20 * 1024 * 1024 }).toString('utf8'));
  const c = (d.game && d.game.cfg) || (d.data && d.data.game && d.data.game.cfg) || null; if (!c) return null;
  const crops = [].concat(c.past || [], c.crops || []).filter((k) => k && typeof k === 'object').map((k) => ({
    age: num(k.age), stocked: num(k.stocked), surv: num(k.surv), mean: num(k.mean), kg: num(k.kg), fcr: num(k.fcr), price: num(k.price), income: num(k.income), total: num(k.total), profit: num(k.profit),
    partials: (Array.isArray(k.partials) ? k.partials : []).map(lot) }));
  return { farm: String(c.name || ''), crops, pending: (Array.isArray(c.partials) ? c.partials : []).map(lot) };   // pending = พาเชียนของรุ่นที่ยังเลี้ยงอยู่
}
// rows: [{ id, name, data, updated_at }] ; credit: { player_id: เครดิตกำไรสุทธิ } — คืนเฉพาะคนที่เคยจับ
function build(rows, credit) {
  const out = [];
  rows.forEach((r) => {
    let x = null; try { x = r.data && cropsOf(r.data); } catch (e) { x = null; }   // เซฟเสีย = ข้าม
    if (x && (x.crops.length || x.pending.length)) out.push(Object.assign({ name: r.name || 'ผู้เล่น', savedAt: r.updated_at, credit: (credit || {})[r.id] || 0 }, x));
  });
  return out;
}
module.exports = { build };
