-- ประวัติแชทระหว่างเยี่ยมฟาร์ม (เจ้าของสั่ง 2026-12-11) — เก็บ 30 วันแล้วลบอัตโนมัติ ; ดูได้เฉพาะผู้เล่นที่ร่วมคุยในห้องนั้น
-- หมายเหตุ: server/routes/gameSocial.js สร้างตารางเองอัตโนมัติถ้ายังไม่มี (CREATE TABLE IF NOT EXISTS) ไฟล์นี้เก็บไว้เป็นบันทึก
CREATE TABLE IF NOT EXISTS game_chat_members (
  sid         text NOT NULL,
  pid         text NOT NULL,
  name        text NOT NULL DEFAULT '',
  host_id     text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (sid, pid)
);
CREATE INDEX IF NOT EXISTS game_chat_members_pid_idx ON game_chat_members (pid, created_at DESC);
CREATE TABLE IF NOT EXISTS game_chat_msgs (
  id          bigserial PRIMARY KEY,
  sid         text NOT NULL,
  from_id     text NOT NULL,
  name        text NOT NULL DEFAULT '',
  body        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS game_chat_msgs_sid_idx ON game_chat_msgs (sid, id);
ALTER TABLE game_chat_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_chat_msgs ENABLE ROW LEVEL SECURITY;
