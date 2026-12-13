// เชื่อมต่อฐานข้อมูล Postgres (Supabase) — ใช้ร่วมกันทั้งแอป
//
// รองรับ 2 วิธีตั้งค่า (ไฟล์ .env):
//   วิธี A (แนะนำ): แยกเป็นช่อง DB_HOST / DB_PORT / DB_USER / DB_NAME / DB_PASSWORD
//     — รหัสผ่านใส่อักขระพิเศษอะไรก็ได้ (@ # / ? ฯลฯ) ไม่ต้องแปลงรหัส (percent-encode)
//   วิธี B: DATABASE_URL บรรทัดเดียว (รหัสผ่านที่มีอักขระพิเศษต้องแปลงเองก่อน)
// ถ้ามีครบวิธี A จะใช้วิธี A ก่อนเสมอ
const { Pool } = require('pg');

function buildConfig() {
  const { DB_HOST, DB_PORT, DB_USER, DB_NAME, DB_PASSWORD, DATABASE_URL } = process.env;
  if (DB_HOST && DB_USER && DB_PASSWORD) {
    return {
      host: DB_HOST,
      port: Number(DB_PORT) || 5432,
      user: DB_USER,
      database: DB_NAME || 'postgres',
      password: DB_PASSWORD,
    };
  }
  if (DATABASE_URL) return { connectionString: DATABASE_URL };
  throw new Error('ยังไม่ได้ตั้งค่าฐานข้อมูลใน .env (ต้องมี DB_HOST/DB_USER/DB_PASSWORD หรือ DATABASE_URL)');
}

let pool = null;
function getPool() {
  if (pool) return pool;
  pool = new Pool({
    ...buildConfig(),
    // Supabase บังคับเชื่อมต่อแบบเข้ารหัส (SSL) — ใบรับรองของ pooler ไม่อยู่ในรายการที่ Node รู้จัก จึงปิดการตรวจใบรับรองเฉพาะจุดนี้
    ssl: { rejectUnauthorized: false },
    // Supabase โหมด session (พอร์ต 5432) จำกัด 15 สายรวมทุกเครื่อง (เครื่องเว็บ + deploy ซ้อน + เครื่อง dev) — เคยเต็มจริงตอน deploy 2026-12-09 (EMAXCONNSESSION)
    // → ลดสายสูงสุดของแอปนี้เหลือ 3 (ปรับได้ด้วย env DB_POOL_MAX) + คืนสายที่ว่างเร็วขึ้น (10 วินาที) ; และแนะนำให้ตั้ง DB_PORT=6543 (โหมด transaction ของ pooler ตัวเดิม) ให้รองรับ client พร้อมกันได้มากกว่ามาก
    max: Math.max(1, Number(process.env.DB_POOL_MAX) || 3),
    // เดิม 10 วิ → ทุกคำขอที่มาหลังว่าง >10 วิต้องเปิดสายใหม่ (วัดจริง 2026-12-13: สายใหม่ ~750–950 ms แต่สายเดิม ~100 ms — เซิร์ฟเวอร์อยู่ไกลฐานข้อมูล) ทำให้เส้นทางที่อ่านฐานข้อมูลช้า ~700 ms
    // ตอนนี้เก็บสายไว้ 60 วิ + ส่งคำสั่งเบา ๆ ทุก 25 วิให้มีสายอุ่นอยู่ 1 สายเสมอ (ยังไม่เกินเพดาน 15 สายของ Supabase โหมด session)
    idleTimeoutMillis: Number(process.env.DB_IDLE_MS) || 60000,
    keepAlive: true,
  });
  pool.on('error', (err) => console.error('[db] pool error:', err.message));
  const warmN = Math.max(1, Math.min(2, Number(process.env.DB_WARM) || 2)), keep = setInterval(() => { if (pool) for (let i = 0; i < warmN; i++) pool.query('SELECT 1').catch(() => {}); }, 25000); keep.unref();   // ยิงพร้อมกัน warmN คำสั่ง = ถือสายอุ่น warmN สาย (วัดจริง 2026-12-13: คำขอที่ซ้อนกันต้องเปิดสายที่ 2 ใหม่ ~500–990 ms)
  return pool;
}

// ยิงคำสั่ง SQL 1 คำสั่ง — ใช้พารามิเตอร์ $1,$2 เสมอ ห้ามต่อสตริงข้อมูลผู้ใช้เข้าคำสั่งโดยตรง (กัน SQL injection)
function query(text, params) {
  return getPool().query(text, params);
}

// ทำหลายคำสั่งเป็นก้อนเดียว (เช่น หักเครดิตคนถาม + เพิ่มเครดิตเจ้าของข้อมูล) — ถ้าพังกลางทางจะย้อนกลับทั้งหมด
async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { getPool, query, withTransaction };
