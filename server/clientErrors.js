// บันทึกปัญหาจากเครื่องผู้เล่น (เจ้าของสั่ง 2026-12-22 ใช้หาสาเหตุ เปิด 3 มิติไม่ได้ / เข้าเกมไม่ได้ / หลุด) — เก็บ 14 วัน สูงสุด 2,000 แถว ; ไม่เก็บ IP
const { query } = require('./db');
let ensured = null;
function ensure() {
  if (!ensured) ensured = query('CREATE TABLE IF NOT EXISTS game_client_errors (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), player_id uuid, kind text NOT NULL, message text, info jsonb)')
    .then(() => query('ALTER TABLE game_client_errors ENABLE ROW LEVEL SECURITY'))
    .catch((e) => { ensured = null; throw e; });
  return ensured;
}
const KINDS = ['3d-open', '3d-lost', 'died', 'slow-load', 'js-error', 'load-file', 'high-mem', 'shrimp-lost', 'mass-death'];
async function record(pid, body) {
  const b = body || {}, kind = KINDS.includes(b.kind) ? b.kind : 'js-error';
  let info = JSON.stringify(b.info && typeof b.info === 'object' ? b.info : {});
  if (info.length > 4000) info = JSON.stringify({ cut: info.slice(0, 3500) });
  await ensure();
  await query('INSERT INTO game_client_errors (player_id, kind, message, info) VALUES ($1, $2, $3, $4::jsonb)', [pid || null, kind, String(b.message || '').slice(0, 500), info]);
  if (Math.random() < 0.05) await query("DELETE FROM game_client_errors WHERE at < now() - interval '14 days' OR id <= (SELECT max(id) FROM game_client_errors) - 2000");
}
async function list() {
  await ensure();
  return (await query('SELECT e.at, e.kind, e.message, e.info, p.name, left(e.player_id::text, 6) AS who FROM game_client_errors e LEFT JOIN game_players p ON p.id = e.player_id ORDER BY e.id DESC LIMIT 400')).rows;
}
module.exports = { record, list };
