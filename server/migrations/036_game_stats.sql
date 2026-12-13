-- สถิติการเล่นเกม (เจ้าของสั่ง 2026-12-13): ประวัติเลือกชนิดกุ้ง/สายพันธุ์ + ออนไลน์พร้อมกันสูงสุดต่อวัน + สถานะเกมล่าสุดของผู้เล่น
-- หมายเหตุ: server/routes/game.js (ensureStats) สร้างเองอัตโนมัติถ้ายังไม่มี ไฟล์นี้เก็บไว้เป็นบันทึก
CREATE TABLE IF NOT EXISTS game_play_log (
  id         bigserial PRIMARY KEY,
  player_id  uuid REFERENCES game_players(id) ON DELETE SET NULL,
  kind       text NOT NULL,            -- start = เริ่มเกม (ชนิดกุ้ง) | stock = เรียกรถปล่อยลูกกุ้ง (สายพันธุ์)
  species    text,                     -- vannamei | blacktiger | mix
  strain     text,
  rai        numeric,
  stock      bigint,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS game_play_log_kind_idx ON game_play_log (kind, created_at DESC);
CREATE TABLE IF NOT EXISTS game_online_peak (day date PRIMARY KEY, peak int NOT NULL, at timestamptz NOT NULL DEFAULT now());
ALTER TABLE game_players ADD COLUMN IF NOT EXISTS last_status jsonb, ADD COLUMN IF NOT EXISTS last_status_at timestamptz;
ALTER TABLE game_play_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_online_peak ENABLE ROW LEVEL SECURITY;
