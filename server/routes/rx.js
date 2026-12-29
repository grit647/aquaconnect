/* ใบสั่งจัดการน้ำ — ตอนนี้เปิดเฉพาะแอดมิน (เจ้าของสั่ง 2026-12-29) */
const express = require('express');
const { query } = require('../db');
const { requireAdmin } = require('../auth');
const { parseInput, calc } = require('../rxCalc');

const router = express.Router();
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.use(requireAdmin);

let ready = null;
const ensure = () => ready || (ready = query('CREATE TABLE IF NOT EXISTS rx_records (id bigserial PRIMARY KEY, user_id uuid NOT NULL, pond text NOT NULL, rec_date date NOT NULL, input jsonb NOT NULL, result jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE (user_id, pond, rec_date))').catch((e) => { ready = null; throw e; }));
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => { console.error('rx error:', e.message); res.status(500).json({ error: 'ทำรายการไม่สำเร็จ' }); });

router.post('/calc', (req, res) => {
  const p = parseInput(req.body);
  if (p.error) return res.status(400).json({ error: p.error });
  res.json({ input: p.input, result: calc(p.input) });
});

/* บ่อเดียวกันวันเดียวกัน = เขียนทับ */
router.post('/records', wrap(async (req, res) => {
  const p = parseInput(req.body);
  if (p.error) return res.status(400).json({ error: p.error });
  const result = calc(p.input);
  await ensure();
  await query('INSERT INTO rx_records (user_id, pond, rec_date, input, result) VALUES ($1, $2, $3, $4::jsonb, $5::jsonb) ON CONFLICT (user_id, pond, rec_date) DO UPDATE SET input = EXCLUDED.input, result = EXCLUDED.result, updated_at = now()',
    [req.user.id, p.input.pond, p.input.date, JSON.stringify(p.input), JSON.stringify(result)]);
  res.json({ input: p.input, result });
}));

router.get('/records', wrap(async (req, res) => {
  await ensure();
  const r = await query('SELECT id, input, result FROM rx_records WHERE user_id = $1 ORDER BY rec_date DESC, updated_at DESC LIMIT 200', [req.user.id]);
  res.json({ records: r.rows.map((x) => ({ id: String(x.id), input: x.input, result: x.result })) });
}));

router.delete('/records/:id', wrap(async (req, res) => {
  if (!/^\d{1,18}$/.test(req.params.id)) return res.status(400).json({ error: 'รหัสไม่ถูกต้อง' });
  await ensure();
  await query('DELETE FROM rx_records WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
  res.json({ ok: true });
}));

module.exports = router;
