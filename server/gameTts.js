// เสียงพูดข้อความแชทในเกมด้วย Gemini TTS (เจ้าของสั่ง 2026-12-29) — ใช้กับเครื่องที่ไม่มีเสียงอ่านในตัว (เช่น เบราว์เซอร์ในไลน์)
// กันค่าใช้จ่ายบาน: (1) พูดได้เฉพาะข้อความแชทที่ส่งถึงผู้ขอจริง ไม่รับข้อความอิสระ (2) เพดานงบต่อเดือน sim_flags.ttsBudget (บาท ; 0 = ปิด) แยกจากเสียงเลขา (3) ข้อความซ้ำใช้เสียงเดิม (4) จำกัดต่อคน
const { query } = require('./db');
const tts = require('./tts');

const DEFAULT_BUDGET = 50, PER_10MIN = 30, CACHE_MAX = 60;
const cache = new Map(), rate = new Map();   // ข้อความ → Promise<Buffer>
let ready = null;
function ensure() {
  if (!ready) ready = (async () => {
    await query('CREATE TABLE IF NOT EXISTS game_tts_usage (id bigserial PRIMARY KEY, month text NOT NULL, chars int NOT NULL, seconds numeric NOT NULL, cost_thb numeric NOT NULL, created_at timestamptz NOT NULL DEFAULT now())');
    await query('ALTER TABLE game_tts_usage ENABLE ROW LEVEL SECURITY');
    await query('CREATE TABLE IF NOT EXISTS game_voice (pid text PRIMARY KEY, g text NOT NULL, by_self boolean NOT NULL DEFAULT false, updated_at timestamptz NOT NULL DEFAULT now())');
    await query('ALTER TABLE game_voice ENABLE ROW LEVEL SECURITY');
  })().catch((e) => { ready = null; throw e; });
  return ready;
}
async function usage() {
  await ensure();
  const f = await query("SELECT value FROM app_settings WHERE key = 'sim_flags'"), v = f.rows[0] && f.rows[0].value;
  const budget = v && v.ttsBudget != null && Number.isFinite(Number(v.ttsBudget)) ? Math.max(0, Number(v.ttsBudget)) : DEFAULT_BUDGET;
  const u = (await query('SELECT COALESCE(sum(cost_thb), 0) AS thb, count(*)::int AS n FROM game_tts_usage WHERE month = $1', [tts.monthNow()])).rows[0];
  return { budget, spent: Math.round(Number(u.thb) * 100) / 100, count: u.n };
}
/* คืน Buffer (WAV) หรือ null ถ้าเต็มงบ/ถี่เกินไป */
/* เสียงผู้หญิงให้เลือกที่หลังบ้าน (sim_flags.ttsVoice) ; กำกับสไตล์ว่าเป็นผู้หญิงด้วย */
const FEMALE = ['Leda', 'Aoede', 'Zephyr', 'Kore'], STYLE = 'a young Thai woman, female voice, bright, warm and polite';
const MALE = 'Puck', MALE_STYLE = 'a Thai man, male voice, friendly and polite';
async function voiceNow() {
  const f = await query("SELECT value FROM app_settings WHERE key = 'sim_flags'"), v = f.rows[0] && f.rows[0].value && f.rows[0].value.ttsVoice;
  return FEMALE.includes(v) ? v : FEMALE[0];
}
async function speak(pid, text, gender) {
  const man = gender === 'm', voice = man ? MALE : await voiceNow(), key = voice + '|' + text;
  if (cache.has(key)) return cache.get(key);
  const now = Date.now(), arr = (rate.get(pid) || []).filter((x) => now - x < 600000);
  if (arr.length >= PER_10MIN) return null;
  const u = await usage(); if (!(u.budget > 0 && u.spent < u.budget)) return null;
  if (cache.has(key)) return cache.get(key);
  arr.push(now); rate.set(pid, arr);
  const job = (async () => {
    const { wav, seconds } = await tts.synth(text, voice, man ? MALE_STYLE : STYLE);
    const c = await query("SELECT value FROM app_settings WHERE key = 'tts_cost_thb_per_minute'"), per = Number(c.rows[0] && c.rows[0].value) || 0.7;
    await query('INSERT INTO game_tts_usage (month, chars, seconds, cost_thb) VALUES ($1, $2, $3, $4)', [tts.monthNow(), text.length, Math.round(seconds * 100) / 100, Math.round((seconds / 60) * per * 10000) / 10000]);
    return wav;
  })();
  cache.set(key, job); job.catch(() => cache.delete(key));
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  return job;
}
/* จำเพศเสียงของแต่ละผู้เล่น (เจ้าของสั่ง 2026-12-29) : เจ้าตัวเลือกเอง (by_self) หรือระบบจำครั้งแรกที่รู้จากคำลงท้าย แล้วไม่เปลี่ยนตามข้อความอีก */
async function getGender(pid) { await ensure(); const r = await query('SELECT g FROM game_voice WHERE pid = $1', [String(pid)]); return r.rows[0] ? r.rows[0].g : null; }
async function setGender(pid, g, bySelf) {
  await ensure();
  await query('INSERT INTO game_voice (pid, g, by_self) VALUES ($1, $2, $3) ON CONFLICT (pid) DO ' + (bySelf ? 'UPDATE SET g = EXCLUDED.g, by_self = true, updated_at = now()' : 'NOTHING'), [String(pid), g === 'm' ? 'm' : 'f', !!bySelf]);
}
module.exports = { speak, usage, getGender, setGender };
