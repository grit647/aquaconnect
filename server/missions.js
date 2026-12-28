// ตั้งค่ามิสชั่น (เจ้าของสั่ง 2026-12-28): ทุกคนเริ่มเงื่อนไขเดียวกัน แข่งกันทำกำไรสูงสุด ; แยกโหมดจากการเล่นปกติ (ไม่ได้/ไม่เสียเครดิตปกติระหว่างเล่น)
// ตอนนี้มีแค่ส่วนตั้งค่าหลังบ้าน (app_settings 'game_missions') — โหมดเล่นมิสชั่นในเกมยังไม่ได้ทำ
const Shrimp = require('../public/shrimp.js');
const SPECIES = { vannamei: 'กุ้งขาว', blacktiger: 'กุ้งกุลาดำ', mix: 'กุ้งขาวผสมก้ามกราม' };
const PROTEINS = [45, 42, 38, 35, 32], RAIS = [1, 1.5, 2, 2.5, 3, 4, 5], SALTS = [0, 5, 10, 15, 20, 25, 30];
const strains = () => Object.fromEntries(Object.entries(Shrimp.STRAINS).map(([k, v]) => [k, v.name || k]));
const num = (v, def, lo, hi) => { const n = v === '' || v == null ? NaN : Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; };
const int = (v, def, lo, hi) => Math.round(num(v, def, lo, hi));
const text = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const when = (v) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(v)) ? String(v) : '');
const oneOf = (v, list, def) => (list.includes(v) ? v : def);
function mission(m, i) {
  m = m || {};
  return {
    id: typeof m.id === 'string' && m.id !== 'undefined' && /^[a-z0-9]{4,20}$/.test(m.id) ? m.id : 'm' + Date.now().toString(36) + i,
    open: m.open === true, name: text(m.name, 80) || 'มิสชั่นใหม่', sponsor: text(m.sponsor, 80), prizes: text(m.prizes, 600),
    startAt: when(m.startAt), closeAt: when(m.closeAt), endAt: when(m.endAt),   /* เวลาไทย YYYY-MM-DDTHH:mm ; endAt = หมดอายุการเล่น */ maxPlayers: int(m.maxPlayers, 0, 0, 100000), maxAge: int(m.maxAge, 90, 30, 180),   /* อายุกุ้งสูงสุด (วันในเกม) ครบแล้วจับอัตโนมัติ */
    minCredit: int(m.minCredit, 0, 0, 1000000), entryCost: int(m.entryCost, 0, 0, 1000000),
    species: oneOf(m.species, Object.keys(SPECIES), 'vannamei'), strain: oneOf(m.strain, Object.keys(Shrimp.STRAINS), 'cpf'), protein: oneOf(Number(m.protein), PROTEINS, 38),
    rai: oneOf(Number(m.rai), RAIS, 2), stock: int(m.stock, 200000, 100000, 2000000),
    salinity: oneOf(Number(m.salinity), SALTS, 10), level: num(m.level, 1.5, 0.8, 3), alk: int(m.alk, 120, 30, 300),
  };
}
const clean = (v) => ({ on: !!(v && v.on === true), list: (v && Array.isArray(v.list) ? v.list.slice(0, 50) : []).map(mission) });
const options = () => ({ species: SPECIES, strains: strains(), proteins: PROTEINS, rais: RAIS, salinities: SALTS });
module.exports = { clean, options };
