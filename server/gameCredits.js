// เครดิตในเกม (เจ้าของสั่ง 2026-12-27) — แยกจากเครดิตที่เติมด้วยเงิน (credits.js) ; นับ/แจกเฉพาะตอนสวิตช์รวมเปิด
// สมุดรายการ game_credit_ledger : UNIQUE (player_id, rule_id, ref) กันแจกซ้ำ ; ยอดคงเหลือ = ผลรวม
// amt = เครดิตต่อครั้ง ; limit = จำนวนครั้งสูงสุดตามช่วงใน per (0 = ไม่จำกัด)
const RULES = [
  { id: 'starter', label: '🎁 เครดิตเริ่มต้น (คนละครั้งเดียว)', amt: 0, limit: 1, per: 'ครั้งเดียว' },
  { id: 'play_hour', label: 'เล่นครบ 1 ชั่วโมง (เวลาจริง)', amt: 5, limit: 3, per: 'ครั้ง/วัน' },
  { id: 'game_day', label: 'ผ่าน 1 วันในเกม', amt: 1, limit: 30, per: 'ครั้ง/วัน' },
  { id: 'sticker', label: 'ได้รับสติกเกอร์ (นับคนส่งละ 1 ครั้ง/วัน)', amt: 2, limit: 10, per: 'ครั้ง/วัน' },
  { id: 'bird_hit', label: 'ยิงนกบาดเจ็บ', amt: 1, limit: 30, per: 'ครั้ง/วัน' },
  { id: 'bird_kill', label: 'ยิงนกตาย', amt: 3, limit: 10, per: 'ครั้ง/วัน' },
  { id: 'dog_feed', label: 'ให้อาหารหมา (เลิกใช้)', amt: 2, limit: 3, per: 'ครั้ง/วัน', retired: true },   /* เปลี่ยนเป็นหักเครดิต dog_food 2026-12-28 */
  { id: 'dog_food', label: '🍖 ให้อาหารหมา (หักเครดิต ต่อครั้ง)', amt: 1, limit: 0, per: 'ครั้ง/วัน' },
  { id: 'idle_loss', label: '💤 ไม่เข้าเกมหลายวัน (หักเครดิต ต่อวัน)', amt: 2, limit: 0, per: 'ครั้ง/วัน' },
  { id: 'thief_loss', label: '🕵️ โจรขโมยกุ้ง (หักเครดิต ต่อครั้ง)', amt: 3, limit: 10, per: 'ครั้ง/วัน' },
  { id: 'bird_eat', label: '🐦 นกกาน้ำกินกุ้ง (หักเครดิต ต่อนก 1 ตัว/วันในเกม)', amt: 2, limit: 0, per: 'ครั้ง/วัน' },
  { id: 'sticker_send', label: '💌 ส่งสติกเกอร์ให้เพื่อน (หักคนส่ง เฉพาะครั้งที่เพื่อนได้เครดิต ตั้งให้เท่ากับที่ผู้รับได้)', amt: 2, limit: 0, per: 'ครั้ง/วัน' },
  { id: 'night_cam', label: '🔭 ใช้กล้องส่องกลางคืน (หักเครดิต ต่อครั้ง)', amt: 1, limit: 0, per: 'ครั้ง/วัน' },
  { id: 'aer_repair', label: '🛠️ ซ่อมเครื่องตีน้ำชำรุด 50% (หักเครดิต ต่อครั้ง)', amt: 1, limit: 0, per: 'ครั้ง/วัน' },
  { id: 'aer_repair_full', label: '🛠️ ซ่อมเครื่องตีน้ำพัง 100% (หักเครดิต ต่อครั้ง)', amt: 2, limit: 0, per: 'ครั้ง/วัน' },
  { id: 'rx_use', label: '📋 วิเคราะห์การจัดการบ่อเลี้ยงจริง (หักเครดิต ต่อครั้ง)', amt: 15, limit: 0, per: 'ครั้ง/วัน' },
  { id: 'profit', label: 'กำไรจากการเลี้ยง', amt: 1, limit: 0, per: 'ครั้ง/รุ่น', step: 1000 },
  { id: 'rank_up', label: 'เลื่อนอันดับ Ranking ขึ้นจากเดิม', amt: 5, limit: 1, per: 'ครั้ง/วัน' },
  { id: 'rank_1', label: 'Ranking อันดับ 1 (ให้ใหม่ทุกวัน)', amt: 15, limit: 1, per: 'ครั้ง/วัน' },
  { id: 'rank_2', label: 'Ranking อันดับ 2 (ให้ใหม่ทุกวัน)', amt: 10, limit: 1, per: 'ครั้ง/วัน' },
  { id: 'rank_3', label: 'Ranking อันดับ 3 (ให้ใหม่ทุกวัน)', amt: 7, limit: 1, per: 'ครั้ง/วัน' },
  { id: 'first_1', label: 'เข้าเล่นคนแรกของวัน', amt: 15, limit: 1, per: 'ครั้ง/วัน' },
  { id: 'first_2', label: 'เข้าเล่นคนที่ 2 ของวัน', amt: 10, limit: 1, per: 'ครั้ง/วัน' },
  { id: 'first_3', label: 'เข้าเล่นคนที่ 3 ของวัน', amt: 7, limit: 1, per: 'ครั้ง/วัน' },
  { id: 'daily_login', label: 'เข้าเกมครั้งแรกของวัน (ทุกคน)', amt: 5, limit: 1, per: 'ครั้ง/วัน' },
  { id: 'streak7', label: 'เข้าเกมติดกัน 7 วัน', amt: 30, limit: 1, per: 'ครั้ง/7 วัน' },
  { id: 'weigh', label: 'สุ่มชั่งกุ้ง', amt: 1, limit: 1, per: 'ครั้ง/วัน' },
  { id: 'tray', label: 'เช็กยอหลังให้อาหาร', amt: 1, limit: 4, per: 'ครั้ง/วัน' },
  { id: 'fill_pond', label: 'เอาน้ำเข้าบ่อเลี้ยงเต็มระดับ', amt: 5, limit: 1, per: 'ครั้ง/รุ่น' },
  { id: 'first_equip', label: 'วางอุปกรณ์ลงบ่อเลี้ยงชิ้นแรก', amt: 5, limit: 1, per: 'ครั้ง/รุ่น' },
  { id: 'stock', label: 'ปล่อยกุ้ง', amt: 10, limit: 1, per: 'ครั้ง/รุ่น' },
  { id: 'harvest', label: 'จับกุ้งจบรอบ', amt: 50, limit: 1, per: 'ครั้ง/รุ่น' },
  { id: 'survival70', label: 'อัตรารอดถึง 70% ตอนจับ', amt: 30, limit: 1, per: 'ครั้ง/รุ่น' },
  { id: 'visit', label: 'เยี่ยมฟาร์มเพื่อน', amt: 2, limit: 5, per: 'ครั้ง/วัน', retired: true },   /* ยกเลิกโบนัสผู้เยี่ยม 2026-12-28 (กองกลางสมดุล) ; แถวยังอยู่เพื่อแสดงยอดที่เคยได้ */
  { id: 'visited', label: 'เพื่อนเข้าเยี่ยมฟาร์มของเรา (นับคนละ 1 ครั้ง/วัน)', amt: 5, limit: 0, per: 'ครั้ง/วัน' },
  { id: 'visited_long', label: 'เพื่อนอยู่เยี่ยมครบ 5 นาที (ได้เพิ่มอีก)', amt: 5, limit: 0, per: 'ครั้ง/วัน' },
  { id: 'visit_pay', label: '🏡 เยี่ยมฟาร์มเพื่อน (หักผู้เยี่ยมเท่าที่เจ้าของฟาร์มได้ อัตโนมัติ ช่องเครดิตไม่มีผล)', amt: 5, limit: 0, per: 'ครั้ง/วัน' },
  { id: 'dog_gift', label: '🎁 ของขวัญจากหมา (สุ่ม สูงสุดตามค่านี้ วันละครั้ง)', amt: 5, limit: 1, per: 'ครั้ง/วัน' },   /* เข้าฟาร์มมาใหม่ หมาคาบของขวัญมาให้ (เจ้าของสั่ง 2026-12-30) */
  { id: 'survey', label: 'ตอบแบบสอบถาม', amt: 20, limit: 1, per: 'ครั้งเดียว' },
  { id: 'feedback', label: 'แจ้งปัญหา / เสนอแนะ', amt: 10, limit: 1, per: 'ครั้ง/วัน' },
];
const num = (v, d, max) => { const n = Number(v); return v !== '' && v != null && Number.isFinite(n) && n >= 0 ? Math.min(max, Math.floor(n)) : d; };
/* หักเครดิตเมื่อไม่เข้าเกม (เจ้าของสั่ง 2026-12-28) : เว้น free วัน แล้วหักตาม steps (ตัวสุดท้ายใช้ต่อทุกวัน) จนเหลือ floor ; from = วันที่เปิดสวิตช์ (ไม่นับย้อนหลัง) */
function idleCfg(v) {
  const o = v && typeof v === 'object' ? v : {}, raw = Array.isArray(o.steps) ? o.steps : String(o.steps == null ? '' : o.steps).split(','), steps = raw.map((x) => num(String(x).trim(), -1, 10000)).filter((n) => n >= 0).slice(0, 30);
  return { on: o.on === true, free: num(o.free, 3, 365), steps: steps.length ? steps : [5, 4, 3, 2], floor: num(o.floor, 25, 10000000), from: /^\d{4}-\d\d-\d\d$/.test(o.from) ? o.from : '' };
}
// ค่าที่บันทึกไว้ทับค่าเริ่มต้น ; สวิตช์รวมปิดจนกว่าแอดมินจะเปิด
function merge(saved) {
  const s = saved && typeof saved === 'object' ? saved : {}, rules = s.rules || {};
  /* testOnly (ค่าเริ่มต้น = ใช่) : แจกเฉพาะชื่อ/รหัสผู้เล่นใน testers */
  const idle = idleCfg(s.idle);
  return { idle, on: s.on === true, testOnly: s.testOnly !== false, testers: (Array.isArray(s.testers) ? s.testers : []).map((x) => String(x).trim().slice(0, 100)).filter(Boolean).slice(0, 30), rules: RULES.map((r) => { const o = rules[r.id] || {}; if (r.id === 'idle_loss') return { id: r.id, label: r.label, per: r.per, step: 0, amt: idle.steps[idle.steps.length - 1], limit: 0, on: idle.on }; return { id: r.id, label: r.label, per: r.per, step: r.step ? Math.max(1, num(o.step, r.step, 10000000)) : 0, amt: num(o.amt, r.amt, 10000), limit: num(o.limit, r.limit, 10000), on: !r.retired && o.on !== false }; }) };
}
function toStore(body, prev) {
  const b = body || {}, rules = {};
  merge({ rules: Object.fromEntries((Array.isArray(b.rules) ? b.rules : []).map((r) => [r && r.id, r])) }).rules.forEach((r) => { rules[r.id] = { amt: r.amt, limit: r.limit, on: r.on, ...(r.step ? { step: r.step } : {}) }; });
  const m = merge({ testOnly: b.testOnly, testers: b.testers });
  const was = idleCfg(prev && prev.idle), idle = b.idle ? idleCfg(b.idle) : was;
  idle.from = idle.on ? (was.on && was.from) || bkkDay() : '';   /* เปิดใหม่ = เริ่มนับจากวันนี้ */
  return { idle, on: b.on === true, testOnly: m.testOnly, testers: m.testers, rules };
}

const CROP = new Set(['fill_pond', 'first_equip', 'stock', 'harvest', 'profit', 'survival70']), CROP_PER_DAY = 3;   // ของรายรุ่น: กันยิงคำขอปลอมรัว ๆ
const PAID = new Set(['dog_food', 'visit_pay', 'sticker_send', 'night_cam', 'aer_repair', 'aer_repair_full']);
const FROM_GAME = new Set(['dog_food', 'night_cam', 'aer_repair', 'aer_repair_full', 'thief_loss', 'bird_eat', 'fill_pond', 'first_equip', 'game_day', 'bird_hit', 'bird_kill', 'dog_feed', 'weigh', 'tray', 'stock', 'harvest', 'profit', 'survival70']);
const FIRST = ['first_1', 'first_2', 'first_3'], RANKS = ['rank_1', 'rank_2', 'rank_3'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const query = (sql, p) => require('./db').query(sql, p);
const ADMIN = '00000000-0000-0000-0000-000000000000';   /* แอดมินที่ไม่มีบัญชีผู้เล่น: ได้เครดิตจำลองเฉพาะช่วงทดลอง */
const bkkDay = (t) => new Date((t || Date.now()) + 7 * 3600 * 1000).toISOString().slice(0, 10);
let ready = null, cfg = null, cfgAt = 0, chain = Promise.resolve();
function ensure() {
  if (!ready) ready = query('CREATE TABLE IF NOT EXISTS game_credit_ledger (id bigserial PRIMARY KEY, player_id uuid NOT NULL REFERENCES game_players(id) ON DELETE CASCADE, rule_id text NOT NULL, ref text NOT NULL, amount int NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (player_id, rule_id, ref))')
    .then(() => query('ALTER TABLE game_credit_ledger ENABLE ROW LEVEL SECURITY'))
    .then(() => query('ALTER TABLE game_credit_ledger DROP CONSTRAINT IF EXISTS game_credit_ledger_player_id_fkey'))   /* ให้บันทึกรายการของ ADMIN ได้ */
    .then(() => query("CREATE TABLE IF NOT EXISTS game_credit_state (player_id uuid PRIMARY KEY REFERENCES game_players(id) ON DELETE CASCADE, ranks jsonb NOT NULL DEFAULT '{}'::jsonb)"))
    .then(() => query('ALTER TABLE game_credit_state ENABLE ROW LEVEL SECURITY'))
    .then(() => query("CREATE TABLE IF NOT EXISTS game_credit_pool (id bigserial PRIMARY KEY, amount int NOT NULL, note text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now())"))
    .then(() => query('ALTER TABLE game_credit_pool ENABLE ROW LEVEL SECURITY'))
    .then(() => query("ALTER TABLE game_credit_state ADD COLUMN IF NOT EXISTS idle_done text NOT NULL DEFAULT ''"))
    .then(() => query('ALTER TABLE game_credit_state ADD COLUMN IF NOT EXISTS idle_note int NOT NULL DEFAULT 0'))
    .catch((e) => { ready = null; throw e; });
  return ready;
}
async function config() {
  if (cfg && Date.now() - cfgAt < 30000) return cfg;
  const r = await query("SELECT value FROM app_settings WHERE key = 'game_credits'"); cfg = merge(r.rows[0] && r.rows[0].value); cfgAt = Date.now(); return cfg;
}
const forget = () => { cfg = null; };
const count = async (sql, p) => Number((await query(sql, p)).rows[0].c);
/* กองเครดิตกลาง (สปอนเซอร์) : คงเหลือ = ที่เติมทั้งหมด − ที่แจกตั้งแต่เติมครั้งแรก ; ยอดเหลือยกไปสัปดาห์ถัดไป ; สัปดาห์ = จันทร์–อาทิตย์ เวลาไทย */
const WEEK = "(date_trunc('week', now() AT TIME ZONE 'Asia/Bangkok') AT TIME ZONE 'Asia/Bangkok')";
const TEST_POOL = 3000;   /* กองกลางจำลองช่วงทดลอง (เจ้าของสั่ง 2026-12-27) ของจริงเติมที่หลังบ้าน */
async function pool(sim) {
  await ensure();
  /* แจก = รายการบวก ; รับคืน = เครดิตที่หักจากผู้เล่น (โจร • นกกินกุ้ง) กลับเข้ากองกลางเสมอ แม้หักก่อนเติมครั้งแรกหรือหักจากเครดิตเริ่มต้น (เจ้าของสั่ง 2026-12-28) */
  if (sim) {
    const t = (await query('SELECT COALESCE(sum(amount) FILTER (WHERE amount > 0), 0) AS used, COALESCE(-sum(amount) FILTER (WHERE amount < 0), 0) AS back, COALESCE(sum(amount) FILTER (WHERE amount > 0 AND created_at >= ' + WEEK + '), 0) AS wused FROM game_credit_ledger WHERE rule_id LIKE \'test:%\' AND rule_id <> \'test:starter\'')).rows[0];
    return { total: TEST_POOL, used: Number(t.used), returned: Number(t.back), remaining: Math.max(0, TEST_POOL - Number(t.used) + Number(t.back)), weekAdded: TEST_POOL, weekUsed: Number(t.wused) };
  }
  const real = 'FROM game_credit_ledger WHERE rule_id NOT LIKE \'test:%\'', given = real + ' AND rule_id <> \'starter\' AND amount > 0 AND created_at >= (SELECT min(created_at) FROM game_credit_pool)';
  const x = (await query('SELECT (SELECT COALESCE(sum(amount), 0) FROM game_credit_pool) AS total, (SELECT COALESCE(sum(amount), 0) ' + given + ') AS used, (SELECT COALESCE(-sum(amount), 0) ' + real + ' AND amount < 0) AS back, (SELECT COALESCE(sum(amount), 0) FROM game_credit_pool WHERE created_at >= ' + WEEK + ') AS wadd, (SELECT COALESCE(sum(amount), 0) ' + given + ' AND created_at >= ' + WEEK + ') AS wused')).rows[0];
  return { total: Number(x.total), used: Number(x.used), returned: Number(x.back), remaining: Math.max(0, Number(x.total) - Number(x.used) + Number(x.back)), weekAdded: Number(x.wadd), weekUsed: Number(x.wused) };
}
async function poolAdmin() { const p = await pool(); p.list = (await query('SELECT amount, note, created_at FROM game_credit_pool ORDER BY id DESC LIMIT 20')).rows; return p; }
function topUp(amount, note) {
  const n = Math.trunc(Number(amount)); if (!Number.isFinite(n) || !n || Math.abs(n) > 10000000) return Promise.resolve(false);
  return serial(async () => { await ensure(); await query('INSERT INTO game_credit_pool (amount, note) VALUES ($1, $2)', [n, String(note || '').trim().slice(0, 100)]); return true; });
}
async function insert(pid, id, ref, amount) {
  if (!id.startsWith('test:') && id !== 'starter') amount = Math.min(amount, (await pool()).remaining);   // เครดิตเริ่มต้นไม่เกี่ยวกับกองกลาง   // กองหมด = ไม่แจก ; เครดิตจำลอง (test:) ไม่หักกอง
  if (!(amount > 0)) return 0;
  const r = await query('INSERT INTO game_credit_ledger (player_id, rule_id, ref, amount) VALUES ($1, $2, $3, $4) ON CONFLICT (player_id, rule_id, ref) DO NOTHING RETURNING amount', [pid, id, ref, amount]);
  return r.rows.length ? amount : 0;
}
async function give(pid, id, key, units) {
  const rule = (await config()).rules.find((x) => x.id === id); if (!rule || !rule.on || !(rule.amt > 0)) return 0;
  const amount = rule.amt * units; if (!(amount > 0)) return 0;
  const day = bkkDay(), like = day + '|%', rid = tag(await config(), id);
  if (rule.per === 'ครั้งเดียว') return insert(pid, rid, 'once', amount);
  if (CROP.has(id)) {
    if (await count("SELECT count(*) AS c FROM game_credit_ledger WHERE player_id = $1 AND rule_id = $2 AND created_at > now() - interval '1 day'", [pid, rid]) >= CROP_PER_DAY) return 0;
    return insert(pid, rid, String(key), amount);
  }
  if (id === 'streak7' && await count("SELECT count(*) AS c FROM game_credit_ledger WHERE player_id = $1 AND rule_id = $2 AND created_at > now() - interval '6 days 12 hours'", [pid, rid])) return 0;
  if (rule.limit && await count('SELECT count(*) AS c FROM game_credit_ledger WHERE player_id = $1 AND rule_id = $2 AND ref LIKE $3', [pid, rid, like]) >= rule.limit) return 0;
  return insert(pid, rid, day + '|' + key, amount);
}
// โหมดทดลองรายชื่อ = เครดิตจำลอง : เก็บด้วยชื่อกติกานำหน้า test: แยกจากของจริงทุกอย่าง (เพดาน • คนแรกของวัน • กองกลาง • อันดับ)
const tag = (c, id) => (c.testOnly ? 'test:' : '') + id;
// สวิตช์รวมเปิด และ (โหมดทดลอง) ผู้เล่นคนนี้อยู่ในรายชื่อ
async function allowed(pid) {
  const c = await config(); if (!c.on) return false; if (pid === ADMIN) return c.testOnly; if (!c.testOnly) return true;
  const list = c.testers.map((x) => x.toLowerCase()); if (!list.length) return false;
  const p = (await query('SELECT name FROM game_players WHERE id = $1', [pid])).rows[0];
  return !!p && (list.includes(String(pid).toLowerCase()) || list.includes(String(p.name).trim().toLowerCase()));
}
// เข้าคิวทีละรายการ (เซิร์ฟเวอร์ตัวเดียว) กันสองคำขอชนกันจนเกินเพดาน ; พลาดแล้วไม่ทำให้งานหลักของผู้เรียกพัง
function serial(job) { const p = chain.then(job).catch((e) => { console.error('game credit:', e.message); return 0; }); chain = p; return p; }
function award(pid, id, key, units) {
  if (!UUID.test(String(pid))) return Promise.resolve(0);
  return serial(async () => { if (!await allowed(pid)) return 0; await ensure(); return give(pid, id, String(key == null ? 1 : key).slice(0, 80), units == null ? 1 : units); });
}
// ของขวัญจากหมา : เซิร์ฟเวอร์เป็นคนสุ่ม 1..amt และกันรับซ้ำในวันเดียว ; claim = false คือแค่ถามว่ายังมีสิทธิ์ไหม
function dogGift(pid, claim) {
  if (!UUID.test(String(pid))) return Promise.resolve({ ready: false, got: 0 });
  return serial(async () => {
    const no = { ready: false, got: 0 }; if (!await allowed(pid)) return no; await ensure();
    const c = await config(), rule = c.rules.find((x) => x.id === 'dog_gift'); if (!rule || !rule.on || !(rule.amt > 0)) return no;
    const rid = tag(c, 'dog_gift'), day = bkkDay();
    if (await count('SELECT count(*) AS c FROM game_credit_ledger WHERE player_id = $1 AND rule_id = $2 AND ref LIKE $3', [pid, rid, day + '|%'])) return no;
    if (!claim) return { ready: true, got: 0 };
    return { ready: false, got: await insert(pid, rid, day + '|gift', require('crypto').randomInt(1, rule.amt + 1)) };
  }).then((r) => r || { ready: false, got: 0 });
}
// หักเครดิต (โจรขโมยกุ้ง • นกกินกุ้ง) : บันทึกเป็นยอดติดลบ ไม่ให้ยอดคงเหลือต่ำกว่า 0 ; คืนค่าติดลบ = จำนวนที่หักจริง
function lose(pid, id, key) {
  if (!UUID.test(String(pid))) return Promise.resolve(0);
  return serial(() => take(pid, id, key));
}
/* พื้นเครดิต (เจ้าของสั่ง 2026-12-28) : หักลงได้ต่ำสุด FLOOR ; แตะพื้นแล้วทุกกิจกรรมทำงานปกติแต่ไม่หัก จนยอดกลับถึง RESUME จึงเริ่มหักใหม่ ; คืนจำนวนที่หักได้ตอนนี้ (คิดจากสมุดรายการ ไม่ต้องเก็บสถานะ) */
const FLOOR = 25, RESUME = 40;
async function room(pid, have) {
  if (have <= FLOOR) return 0; const sim = (await config()).testOnly;
  const r = await query('SELECT COALESCE(max(id) FILTER (WHERE amount < 0 AND bal <= $2), 0) > COALESCE(max(id) FILTER (WHERE bal >= $3), 0) AS locked FROM (SELECT id, amount, sum(amount) OVER (ORDER BY id) AS bal FROM game_credit_ledger WHERE player_id = $1' + (sim ? '' : " AND rule_id NOT LIKE 'test:%'") + ') t', [pid, FLOOR, RESUME]);
  return r.rows[0].locked ? 0 : have - FLOOR;
}
async function take(pid, id, key, exact) {   /* ต้องเรียกภายใน serial เท่านั้น */
    if (!await allowed(pid)) return 0; await ensure(); const c = await config(), rule = c.rules.find((x) => x.id === id); if (!rule || !rule.on || !(rule.amt > 0)) return 0;
    const rid = tag(c, id), day = bkkDay();
    if (rule.limit && await count('SELECT count(*) AS c FROM game_credit_ledger WHERE player_id = $1 AND rule_id = $2 AND ref LIKE $3', [pid, rid, day + '|%']) >= rule.limit) return 0;
    const want = exact || rule.amt, have = (await balance(pid)).balance, amount = Math.min(want, await room(pid, have)); if (!(amount > 0)) return 0;
    const r = await query('INSERT INTO game_credit_ledger (player_id, rule_id, ref, amount) VALUES ($1, $2, $3, $4) ON CONFLICT (player_id, rule_id, ref) DO NOTHING RETURNING amount', [pid, rid, day + '|' + key, -amount]);
    return r.rows.length ? -amount : 0;
}
/* ค่าสมัครมิสชั่น: หักครั้งเดียว ต้องมีเครดิตครบ ; เครดิตกลับเข้ากองกลาง (ยอดติดลบ) */
function pay(pid, id, key) {   /* บริการที่ผู้เล่นกดใช้เอง : เครดิตต้องพอ (ไม่ต่ำกว่าพื้น) ; key เดิม = ไม่หักซ้ำ */
  return serial(async () => {
    if (!await allowed(pid)) return { ok: false, why: 'off' }; await ensure(); const c = await config(), rule = c.rules.find((x) => x.id === id), rid = tag(c, id), cost = rule && rule.on && rule.amt > 0 ? rule.amt : 0;
    if (!cost || await count('SELECT count(*) AS c FROM game_credit_ledger WHERE player_id = $1 AND rule_id = $2 AND ref = $3', [pid, rid, key])) return { ok: true, cost: 0 };
    if ((await balance(pid)).balance - cost < FLOOR) return { ok: false, why: 'low', cost, floor: FLOOR };
    await query('INSERT INTO game_credit_ledger (player_id, rule_id, ref, amount) VALUES ($1, $2, $3, $4)', [pid, rid, key, -cost]); return { ok: true, cost };
  }).then((r) => r || { ok: false, why: 'error' });
}
async function price(id) { const r = (await config()).rules.find((x) => x.id === id); return r && r.on && r.amt > 0 ? r.amt : 0; }
function payEntry(pid, cost, key) {
  return serial(async () => {
    if (!(cost > 0)) return true; if (!await allowed(pid)) return false; await ensure(); const rid = tag(await config(), 'mission_entry');
    if (await count('SELECT count(*) AS c FROM game_credit_ledger WHERE player_id = $1 AND rule_id = $2 AND ref = $3', [pid, rid, key])) return true;
    if ((await balance(pid)).balance - cost < FLOOR) return false;   /* ค่าสมัครต้องไม่ทำให้เหลือต่ำกว่าพื้นเครดิต */
    await query('INSERT INTO game_credit_ledger (player_id, rule_id, ref, amount) VALUES ($1, $2, $3, $4)', [pid, rid, key, -cost]); return true;
  }).then((r) => r === true);
}
// โอนเครดิตระหว่างผู้เล่น: ผู้รับได้ตามกติกา earnId • ผู้จ่ายถูกหักตามกติกา payId เฉพาะครั้งที่ผู้รับได้จริง ; mirror = หักเท่าที่ผู้รับได้ ; ผู้จ่ายอยู่ที่พื้นเครดิต = ผู้รับยังได้ แต่ผู้จ่ายไม่ถูกหัก
function transfer(from, to, earnId, payId, ref, mirror) {
  if (!UUID.test(String(to))) return Promise.resolve({ got: 0 });   /* ผู้จ่ายเป็นแอดมิน = ให้ผู้รับโดยไม่หักใคร */
  return serial(async () => {
    if (!await allowed(to)) return { got: 0 }; await ensure(); const rules = (await config()).rules, earn = rules.find((x) => x.id === earnId), rule = rules.find((x) => x.id === payId), pay = !!(rule && rule.on && (mirror || rule.amt > 0)) && UUID.test(String(from)) && await allowed(from);
    const got = await give(to, earnId, String(from).slice(0, 80), 1);
    return { got, paid: got > 0 && pay ? await take(from, payId, ref, mirror ? got : 0) : 0 };
  });
}
const gift = (from, to) => transfer(from, to, 'sticker', 'sticker_send', String(to));
const visit = (guest, host, earnId) => transfer(guest, host, earnId, 'visit_pay', earnId + ':' + host, true);
/* หักวันที่ผ่านไปครบแล้วโดยไม่ได้เข้าเกม (ไม่รวมวันนี้) ; idle_done กันคิดวันเดิมซ้ำ/ย้อนหักเมื่อได้เครดิตทีหลัง ; ต้องเรียกภายใน serial เท่านั้น */
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const dayDiff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
async function idleTake(pid, today) {
  const c = await config(), I = c.idle; if (!c.on || !I.on || !I.from || !await allowed(pid)) return 0; await ensure();
  today = today || bkkDay();
  const last = (await query("SELECT to_char(max(day), 'YYYY-MM-DD') AS d FROM game_visit_counts WHERE player_id = $1 AND day < $2::date", [pid, today])).rows[0].d; if (!last) return 0;
  const st = (await query('SELECT idle_done FROM game_credit_state WHERE player_id = $1', [pid])).rows[0], done = (st && st.idle_done) || '';
  const anchor = last > I.from ? last : I.from, end = addDays(today, -1); let day = addDays(done > anchor ? done : anchor, 1), total = 0;
  if (day > end) return 0;
  const have = (await balance(pid)).balance; let left = Math.min(await room(pid, have), have - I.floor);
  if (dayDiff(day, end) > 400) day = addDays(end, -400);
  for (; day <= end && left > 0; day = addDays(day, 1)) {
    const k = dayDiff(anchor, day) - I.free; if (k < 1) continue;
    const amount = Math.min(I.steps[Math.min(k, I.steps.length) - 1], left); if (!(amount > 0)) continue;
    const r = await query('INSERT INTO game_credit_ledger (player_id, rule_id, ref, amount) VALUES ($1, $2, $3, $4) ON CONFLICT (player_id, rule_id, ref) DO NOTHING RETURNING amount', [pid, tag(c, 'idle_loss'), day + '|idle', -amount]);
    if (r.rows.length) { total += amount; left -= amount; }
  }
  await query('INSERT INTO game_credit_state (player_id, idle_done, idle_note) VALUES ($1, $2, $3) ON CONFLICT (player_id) DO UPDATE SET idle_done = EXCLUDED.idle_done, idle_note = game_credit_state.idle_note + EXCLUDED.idle_note', [pid, end, total]);
  return total;
}
/* กวาดทุกคนที่มีเครดิต (คนที่ไม่กลับมาก็ถูกหักตามวัน) */
async function idleSweep(today) {
  const c = await config(); if (!c.on || !c.idle.on) return 0; await ensure(); let n = 0;
  const ids = (await query('SELECT DISTINCT l.player_id AS pid FROM game_credit_ledger l JOIN game_players p ON p.id = l.player_id')).rows;
  for (const r of ids) n += await serial(() => idleTake(r.pid, today));
  return n;
}
/* ยอดที่ถูกหักเพราะไม่เข้าเกม ที่ยังไม่ได้บอกผู้เล่น (อ่านแล้วล้าง) */
function idleNotice(pid) {
  if (!UUID.test(String(pid))) return Promise.resolve(0);
  return serial(async () => {
    if (!(await config()).idle.on) return 0; await ensure();
    const r = (await query('SELECT idle_note FROM game_credit_state WHERE player_id = $1', [pid])).rows[0]; if (!r || !(r.idle_note > 0)) return 0;
    await query('UPDATE game_credit_state SET idle_note = 0 WHERE player_id = $1', [pid]); return r.idle_note;
  });
}
// เข้าเกม: ครั้งแรกของวัน • คนที่ 1-3 ของวัน • ติดกัน 7 วัน
function onLogin(pid) {
  if (!UUID.test(String(pid))) return Promise.resolve(0);
  return serial(async () => {
    if (!await allowed(pid)) return 0; await ensure(); await idleTake(pid); const c = await config(), day = bkkDay(); let got = await give(pid, 'starter', 1, 1); got += await give(pid, 'daily_login', 1, 1);
    if (!await count('SELECT count(*) AS c FROM game_credit_ledger WHERE player_id = $1 AND rule_id = ANY($2) AND ref LIKE $3', [pid, FIRST.map((x) => tag(c, x)), day + '|%'])) {
      for (const id of FIRST) if (!await count('SELECT count(*) AS c FROM game_credit_ledger WHERE rule_id = $1 AND ref LIKE $2', [tag(c, id), day + '|%'])) { got += await give(pid, id, 1, 1); break; }
    }
    if (await count("SELECT count(*) AS c FROM game_visit_counts WHERE player_id = $1 AND day > (now() AT TIME ZONE 'Asia/Bangkok')::date - 7", [pid]) >= 7) got += await give(pid, 'streak7', 1, 1);
    return got;
  });
}
// ระหว่างเล่น: ครบชั่วโมง + อันดับ (ranks = { หัวข้อ: อันดับ } จากชุดอันดับล่าสุด ไม่รวมหัวข้อเครดิตเอง)
function onPlay(pid, sec, ranks) {
  if (!UUID.test(String(pid))) return Promise.resolve(0);
  return serial(async () => {
    if (!await allowed(pid)) return 0; await ensure(); const c = await config(); let got = 0; const day = bkkDay();
    for (let h = 1; h <= Math.min(24, Math.floor(sec / 3600)); h++) got += await give(pid, 'play_hour', h, 1);
    const now = ranks || {}, best = Math.min(99, ...Object.values(now));
    if (best <= 3 && !await count('SELECT count(*) AS c FROM game_credit_ledger WHERE player_id = $1 AND rule_id = ANY($2) AND ref LIKE $3', [pid, RANKS.map((x) => tag(c, x)), day + '|%'])) got += await give(pid, RANKS[best - 1], 1, 1);
    const old = (await query('SELECT ranks FROM game_credit_state WHERE player_id = $1', [pid])).rows[0];
    if (old && Object.keys(now).some((k) => old.ranks[k] > now[k])) got += await give(pid, 'rank_up', 1, 1);
    if (!old || JSON.stringify(old.ranks) !== JSON.stringify(now)) await query('INSERT INTO game_credit_state (player_id, ranks) VALUES ($1, $2::jsonb) ON CONFLICT (player_id) DO UPDATE SET ranks = EXCLUDED.ranks', [pid, JSON.stringify(now)]);
    return got;
  });
}
// เหตุการณ์ที่ตัวเกมแจ้งมา
async function fromGame(pid, body) {
  const b = body || {}, id = String(b.type || ''); if (!FROM_GAME.has(id)) return 0;
  const key = String(b.key == null ? '' : b.key).replace(/[^\w.:-]/g, '').slice(0, 60); if (!key) return 0;
  if (id === 'profit') { const rule = (await config()).rules.find((x) => x.id === id), units = Math.min(5000, Math.floor((Number(b.profit) || 0) / (rule.step || 1000))); return units > 0 ? award(pid, id, key, units) : 0; }
  if (id === 'thief_loss' || id === 'bird_eat' || PAID.has(id)) return lose(pid, id, key);
  let got = 0; const n = Math.max(1, Math.min(20, Math.floor(Number(b.n) || 1)));
  for (let i = 0; i < n; i++) got += await award(pid, id, n > 1 ? key + '.' + i : key, 1);
  return got;
}
async function balance(pid) {
  if (!UUID.test(String(pid))) return { on: false, balance: 0 };
  const on = await allowed(pid), sim = on && (await config()).testOnly; await ensure();   // คนที่กำลังทดลองเห็นยอดรวมจำลองด้วย คนอื่นเห็นเฉพาะของจริง
  return { on, sim, balance: await count('SELECT COALESCE(sum(amount), 0) AS c FROM game_credit_ledger WHERE player_id = $1' + (sim ? '' : " AND rule_id NOT LIKE 'test:%'"), [pid]) };
}
// ยอดของผู้เล่น 1 คน แยกตามกติกา (บวก = ได้รับ, ลบ = ถูกหัก) นับชุดเดียวกับยอดคงเหลือ
async function breakdown(pid) {
  if (!UUID.test(String(pid))) return {};
  const sim = (await config()).testOnly && await allowed(pid); await ensure(); const out = {};
  (await query('SELECT rule_id, sum(amount) AS c FROM game_credit_ledger WHERE player_id = $1' + (sim ? '' : " AND rule_id NOT LIKE 'test:%'") + ' GROUP BY rule_id', [pid])).rows.forEach((r) => { const id = String(r.rule_id).replace(/^test:/, ''); out[id] = (out[id] || 0) + Number(r.c); });
  return out;
}
// เครดิตปัจจุบันของทุกคน (ตารางผู้เล่นหลังบ้าน) : คืน { player_id: ยอด } ตรงกับที่ผู้เล่นเห็น
async function balances() {
  await ensure(); const c = await config(), list = c.testOnly && c.on ? c.testers.map((x) => x.toLowerCase()) : [], out = {};
  (await query("SELECT l.player_id AS pid, p.name, COALESCE(sum(l.amount) FILTER (WHERE l.rule_id NOT LIKE 'test:%'), 0) AS real, sum(l.amount) AS every FROM game_credit_ledger l LEFT JOIN game_players p ON p.id = l.player_id GROUP BY l.player_id, p.name")).rows.forEach((r) => { const t = list.includes(String(r.pid).toLowerCase()) || list.includes(String(r.name || '').trim().toLowerCase()); out[r.pid] = Number(t ? r.every : r.real); });
  return out;
}
// ภาพรวมให้แอดมินเช็คระหว่างเล่น: ผู้เล่นทุกคนที่มีรายการเครดิต (คงเหลือ/ได้/ถูกหัก/แยกหัวข้อ) + รายการล่าสุด ; ผู้ทดลองเห็นยอดรวมจำลองเหมือนที่ตัวเองเห็น
async function overview() {
  await ensure(); const c = await config(), list = c.testOnly && c.on ? c.testers.map((x) => x.toLowerCase()) : [], label = {}, players = new Map(); c.rules.forEach((r) => { label[r.id] = r.label; });
  const isTester = (id, name) => list.includes(String(id).toLowerCase()) || list.includes(String(name || '').trim().toLowerCase()), nameOf = (id) => String(label[String(id).replace(/^test:/, '')] || id);
  (await query('SELECT l.player_id AS pid, p.name, l.rule_id, sum(l.amount) AS c FROM game_credit_ledger l JOIN game_players p ON p.id = l.player_id GROUP BY l.player_id, p.name, l.rule_id')).rows.forEach((r) => {
    if (String(r.rule_id).startsWith('test:') && !isTester(r.pid, r.name)) return; const n = Number(r.c); let p = players.get(r.pid); if (!p) { p = { name: r.name || 'ผู้เล่น', balance: 0, earned: 0, lost: 0, by: {} }; players.set(r.pid, p); }
    p.balance += n; if (n > 0) p.earned += n; else p.lost -= n; const k = nameOf(r.rule_id); p.by[k] = (p.by[k] || 0) + n;
  });
  const recent = (await query('SELECT p.name, l.rule_id, l.amount, l.created_at FROM game_credit_ledger l JOIN game_players p ON p.id = l.player_id ORDER BY l.id DESC LIMIT 40')).rows.map((r) => ({ name: r.name || 'ผู้เล่น', label: nameOf(r.rule_id), amount: Number(r.amount), at: r.created_at, test: String(r.rule_id).startsWith('test:') }));
  return { pool: await pool(c.testOnly), players: [...players.values()].sort((a, b) => b.balance - a.balance), recent };
}
// ระบบหักเครดิตใช้กับคนนี้อยู่ แต่เครดิตหมด (ใช้กล้องกลางคืนไม่ได้)
module.exports = { dogGift, pay, price, FLOOR, idleSweep, idleNotice, idleTake, payEntry, overview, visit, gift, breakdown, balances, ADMIN, RULES, merge, toStore, ensure, forget, pool, poolAdmin, topUp, allowed, award, onLogin, onPlay, fromGame, balance };
