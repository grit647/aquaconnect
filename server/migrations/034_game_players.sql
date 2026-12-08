-- ผู้เล่นเกม Aqua Farm Simulator ที่ล็อกอินผ่าน OA เกม (คนละ Provider กับเลขา) — ตารางแยก ไม่แตะ users (2026-12-08)
-- หมายเหตุ: server/routes/game.js สร้างตารางนี้เองอัตโนมัติถ้ายังไม่มี (CREATE TABLE IF NOT EXISTS) ไฟล์นี้เก็บไว้เป็นบันทึกและให้ `npm run db:migrate` สอดคล้องกัน
CREATE TABLE IF NOT EXISTS game_players (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  line_user_id   text NOT NULL UNIQUE,
  name           text NOT NULL DEFAULT '',
  picture_url    text,
  status         text NOT NULL DEFAULT 'active',
  created_at     timestamptz NOT NULL DEFAULT now(),
  last_login_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE game_players ENABLE ROW LEVEL SECURITY;
