// ทดสอบหลังบ้านแอดมิน: node server/adminSmokeTest.js (ผู้ใช้ทดสอบเบอร์ 09999000.. ลบทิ้งเมื่อจบ ค่าตั้งระบบถูกคืนค่าเดิม)
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const app = require('./index');
const { query, getPool } = require('./db');

let failures = 0;
const check = (label, ok, extra) => { if (!ok) failures++; console.log(`${ok ? '✅' : '❌'} ${label}${extra ? '  → ' + extra : ''}`); };
const server = app.listen(0);
const BASE = `http://localhost:${server.address().port}`;
async function call(method, path, body, cookie) {
  const r = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let json = {}; try { json = await r.json(); } catch { /* ไม่มี body */ }
  return { status: r.status, json, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const PHONES = ['0999900031', '0999900032'];
const cleanup = async () => {
  const ids = 'SELECT id FROM users WHERE phone = ANY($1)';
  await query(`DELETE FROM credit_ledger WHERE user_id IN (${ids})`, [PHONES]);
  await query(`DELETE FROM topups WHERE user_id IN (${ids}) OR reviewed_by IN (${ids})`, [PHONES]);
  await query('DELETE FROM users WHERE phone = ANY($1)', [PHONES]);
};

(async () => {
  const baseUsers = (await query('SELECT count(*)::int AS n FROM users')).rows[0].n;
  const oldSetting = (await query("SELECT value FROM app_settings WHERE key = 'commission_rate'")).rows[0];

  const a = await call('POST', '/api/auth/register', { name: 'แอดมิน ทดสอบ', phone: PHONES[0], pin: '111111' });
  const u = await call('POST', '/api/auth/register', { name: 'ผู้ใช้ ทดสอบ', phone: PHONES[1], pin: '222222' });
  await query('UPDATE users SET is_admin = true WHERE phone = $1', [PHONES[0]]);

  check('ไม่ล็อกอิน → 401', (await call('GET', '/api/admin/overview')).status === 401);
  check('ผู้ใช้ทั่วไป → 403', (await call('GET', '/api/admin/overview', null, u.cookie)).status === 403);
  check('ผู้ใช้ทั่วไปแก้ค่าตั้งไม่ได้', (await call('PATCH', '/api/admin/settings/commission_rate', { value: 15 }, u.cookie)).status === 403);

  const ov = await call('GET', '/api/admin/overview', null, a.cookie);
  check('แอดมินดูภาพรวมได้', ov.status === 200 && ov.json.users.total >= 2 && ov.json.messagesPerDay.length === 7);
  { // สถิติการเล่น: ต้องเป็นแอดมิน + โครงข้อมูลครบ (ไม่เขียนข้อมูลจริง)
    check('game-stats ไม่ล็อกอิน → 401', (await call('GET', '/api/admin/game-stats')).status === 401);
    check('game-players/all ผู้ใช้ทั่วไป → 403', (await call('GET', '/api/admin/game-players/all', null, u.cookie)).status === 403);
    const gs = await call('GET', '/api/admin/game-stats', null, a.cookie);
    check('game-stats โครงข้อมูลครบ (3 ชนิดกุ้ง + peak 30 วัน)', gs.status === 200 && Array.isArray(gs.json.species) && gs.json.species.length === 3 && Array.isArray(gs.json.peak) && gs.json.peak.length === 30 && Array.isArray(gs.json.strains), JSON.stringify(gs.json).slice(0, 120));
    const gp = await call('GET', '/api/admin/game-players/all', null, a.cookie);
    check('game-players/all คืนรายชื่อทั้งหมด', gp.status === 200 && Array.isArray(gp.json.players) && (!gp.json.players[0] || ('profile' in gp.json.players[0] && 'game' in gp.json.players[0])));
    { // แคชค่าตั้งเกม: แอดมินแก้สวิตช์แล้ว ผู้เล่นต้องเห็นค่าใหม่ทันที (แคชถูกล้าง) แล้วคืนค่าเดิม
      const f0 = await call('GET', '/api/sim/flags'), want = !f0.json.showZoom;
      await call('PUT', '/api/admin/sim-flags', { showZoom: want }, a.cookie); const f1 = await call('GET', '/api/sim/flags');
      await call('PUT', '/api/admin/sim-flags', { showZoom: !want }, a.cookie); const f2 = await call('GET', '/api/sim/flags');
      check('แอดมินแก้สวิตช์ → ผู้เล่นเห็นค่าใหม่ทันที (แคชถูกล้าง) และคืนค่าเดิมได้', f1.json.showZoom === want && f2.json.showZoom === !want, 'ก่อน ' + !want + ' → ' + f1.json.showZoom + ' → ' + f2.json.showZoom);
    }
    { // ไอเท็มไล่นก (เมนู 9): ค่าเริ่มต้นฟรี → ตั้งราคา → ผู้เล่นเห็น → ตรวจค่าผิด → คืนค่าเดิม
      const old = (await query("SELECT value FROM app_settings WHERE key = 'sim_items'")).rows[0];
      const g0 = await call('GET', '/api/admin/sim-items', null, a.cookie), p0 = await call('GET', '/api/sim/items');
      check('ไอเท็มไล่นก: ไม่ล็อกอินแก้ราคาไม่ได้ (401)', (await call('PUT', '/api/admin/sim-items', { prices: { bird_ammo: 5 } })).status === 401);
      check('ไอเท็มไล่นก: มี 2 รายการ และผู้เล่นอ่านราคาได้', g0.status === 200 && (g0.json.items || []).length === 2 && p0.json.prices && typeof p0.json.prices.bird_ammo === 'number');
      const s1 = await call('PUT', '/api/admin/sim-items', { prices: { bird_ammo: 2.5, bird_bomb: 40 } }, a.cookie), p1 = await call('GET', '/api/sim/items');
      check('ตั้งราคากระสุน 2.5 / ระเบิด 40 → ผู้เล่นเห็นทันที (แคชถูกล้าง)', s1.status === 200 && p1.json.prices.bird_ammo === 2.5 && p1.json.prices.bird_bomb === 40);
      check('ราคาติดลบ/ไม่ใช่ตัวเลข → 400', (await call('PUT', '/api/admin/sim-items', { prices: { bird_ammo: -1 } }, a.cookie)).status === 400 && (await call('PUT', '/api/admin/sim-items', { prices: { bird_bomb: 'abc' } }, a.cookie)).status === 400);
      if (old) await query("UPDATE app_settings SET value = $1::jsonb WHERE key = 'sim_items'", [JSON.stringify(old.value)]); else await query("DELETE FROM app_settings WHERE key = 'sim_items'");
      await call('PUT', '/api/admin/sim-flags', { showZoom: (await call('GET', '/api/sim/flags')).json.showZoom }, a.cookie);   // ล้างแคชหลังคืนค่า
      const p2 = await call('GET', '/api/sim/items'); check('คืนค่าเดิมแล้ว ราคาไอเท็มกลับเป็นค่าเริ่มต้น/ค่าเดิม', old ? p2.json.prices.bird_ammo === old.value.bird_ammo : p2.json.prices.bird_ammo === 0);
    }
    { const pf2 = await call('GET', '/api/admin/perf?full=1', null, a.cookie); check('perf?full=1 (ไฟล์ดาวน์โหลด) มีรายงานดิบ+meta และไม่มีรหัสผู้เล่น', pf2.status === 200 && Array.isArray(pf2.json.reports) && pf2.json.meta && !JSON.stringify(pf2.json.reports).includes('player_id'), pf2.status + ''); }
    check('perf ไม่ล็อกอิน → 401', (await call('GET', '/api/admin/perf')).status === 401);
    const pf = await call('GET', '/api/admin/perf', null, a.cookie);
    check('perf โครงข้อมูลครบ (now/hist/routes/clients/devices/visit)', pf.status === 200 && pf.json.now && Array.isArray(pf.json.hist) && Array.isArray(pf.json.routes) && pf.json.clients && Array.isArray(pf.json.devices) && Array.isArray(pf.json.visit), pf.status + '');
    check('POST /api/game/event ไม่ล็อกอินเกม → 401', (await call('POST', '/api/game/event', { kind: 'start', species: 'vannamei' })).status === 401);
    check('POST /api/game/status ไม่ล็อกอินเกม → 401', (await call('POST', '/api/game/status', { farm: 'x' })).status === 401);
  }
  const us = await call('GET', '/api/admin/users', null, a.cookie);
  check('รายชื่อผู้ใช้ไม่มี pin_hash หลุดออกมา', us.status === 200 && !JSON.stringify(us.json).includes('pin_hash') && !JSON.stringify(us.json).includes('$2'));

  const target = us.json.users.find((x) => x.phone === PHONES[1]);
  check('รายชื่อผู้ใช้มีสถานะสิทธิ์ Google (ค่าเริ่มต้น เปิดให้ทุกคน, นับ 0)', target.google_search_enabled === true && target.google_search_count === 0, JSON.stringify([target.google_search_enabled, target.google_search_count]));
  check('ผู้ใช้ทั่วไปเปิดสิทธิ์ Google ให้ตัวเองไม่ได้ (403)', (await call('PATCH', `/api/admin/users/${target.id}/google`, { enabled: true }, u.cookie)).status === 403);
  check('แอดมินปิดสิทธิ์ Google รายคนได้ (ค่าเริ่มต้นเปิดอยู่)', (await call('PATCH', `/api/admin/users/${target.id}/google`, { enabled: false }, a.cookie)).status === 200 && (await call('GET', '/api/admin/users', null, a.cookie)).json.users.find((x) => x.id === target.id).google_search_enabled === false);
  check('แอดมินเปิดสิทธิ์ Google กลับได้', (await call('PATCH', `/api/admin/users/${target.id}/google`, { enabled: true }, a.cookie)).status === 200);
  check('ระงับผู้ใช้ได้', (await call('PATCH', `/api/admin/users/${target.id}/status`, { status: 'suspended' }, a.cookie)).status === 200);
  check('ผู้ใช้ที่ถูกระงับ login ไม่ได้', (await call('POST', '/api/auth/login', { phone: PHONES[1], pin: '222222' })).status >= 400);
  check('เปิดใช้งานคืนได้', (await call('PATCH', `/api/admin/users/${target.id}/status`, { status: 'active' }, a.cookie)).status === 200);
  const self = us.json.users.find((x) => x.phone === PHONES[0]);
  check('ระงับตัวเองไม่ได้', (await call('PATCH', `/api/admin/users/${self.id}/status`, { status: 'suspended' }, a.cookie)).status === 400);
  check('สถานะมั่ว → 400', (await call('PATCH', `/api/admin/users/${target.id}/status`, { status: 'x' }, a.cookie)).status === 400);

  check('ตั้งส่วนแบ่งในช่วง 10-30 ได้', (await call('PATCH', '/api/admin/settings/commission_rate', { value: 25 }, a.cookie)).status === 200);
  check('ตั้งส่วนแบ่งนอกช่วง → 400', (await call('PATCH', '/api/admin/settings/commission_rate', { value: 90 }, a.cookie)).status === 400);
  check('ค่าตั้งที่ไม่อนุญาต → 404', (await call('PATCH', '/api/admin/settings/withdraw_enabled', { value: 1 }, a.cookie)).status === 404);
  const st = await call('GET', '/api/admin/settings', null, a.cookie);
  check('อ่านค่าตั้งได้และเห็นค่าใหม่', st.json.settings.find((s) => s.key === 'commission_rate').value === 25);

  // ---------- เครดิตรายคน (ปุ่มเข้าดูเครดิตในหลังบ้าน) ----------
  const uid = target.id;
  await query("UPDATE users SET line_picture_url = 'https://profile.line-scdn.net/0hAdminTestPic/preview' WHERE id = $1", [uid]);
  const us2 = await call('GET', '/api/admin/users', null, a.cookie);
  const row0 = us2.json.users.find((x) => x.id === uid);
  check('ผู้ใช้ที่ยังไม่เคยเติมเครดิต: ไม่มีรายการเครดิต (หน้าจอจะไม่แสดงปุ่มดูเครดิต)', row0.topup_count === 0 && row0.ledger_count === 0 && row0.balance === 0);
  check('รายชื่อผู้ใช้ส่งรูปโปรไฟล์ไลน์มาด้วย', row0.picture === 'https://profile.line-scdn.net/0hAdminTestPic/preview');
  await query("INSERT INTO credit_balances (user_id, balance) VALUES ($1, 70) ON CONFLICT (user_id) DO UPDATE SET balance = 70", [uid]);
  await query("INSERT INTO topups (user_id, amount_claimed, status, approved_amount, reviewed_by, reviewed_at) VALUES ($1, 100, 'approved', 100, $2, now())", [uid, self.id]);
  await query("INSERT INTO credit_ledger (user_id, amount, type, note, balance_after) VALUES ($1, 100, 'topup', 'เติมเครดิต', 100), ($1, -30, 'spend', 'ถามเลขาหมวดเสียเงิน', 70)", [uid]);
  const us3 = await call('GET', '/api/admin/users', null, a.cookie);
  const row1 = us3.json.users.find((x) => x.id === uid);
  check('มีการเติมเครดิต → รายชื่อบอกจำนวนรายการและยอดคงเหลือ (หน้าจอแสดงปุ่มดูเครดิต)', row1.topup_count === 1 && row1.ledger_count === 2 && row1.balance === 70);
  const cr = await call('GET', `/api/admin/users/${uid}/credits`, null, a.cookie);
  check('แอดมินดูเครดิตรายคนได้: ยอดคงเหลือ + ยอดสะสมเติม/ใช้', cr.status === 200 && cr.json.balance === 70 && cr.json.totals.topup === 100 && cr.json.totals.spent === 30 && cr.json.totals.earned === 0);
  check('ดูเครดิตรายคน: มีสมุดบัญชีและรายการเติมเงิน', cr.json.ledger.length === 2 && cr.json.topups.length === 1 && cr.json.topups[0].status === 'approved' && cr.json.topups[0].approved_amount === 100);
  check('ดูเครดิตรายคน: ไม่มีข้อมูลสลิป/รหัสผ่านหลุด', !JSON.stringify(cr.json).includes('slip_data') && !JSON.stringify(cr.json).includes('pin_hash'));
  check('ผู้ใช้ทั่วไปดูเครดิตของคนอื่นไม่ได้', (await call('GET', `/api/admin/users/${uid}/credits`, null, u.cookie)).status === 403);
  check('ไม่ล็อกอินดูไม่ได้', (await call('GET', `/api/admin/users/${uid}/credits`)).status === 401);
  check('id มั่ว → 404', (await call('GET', '/api/admin/users/not-a-uuid/credits', null, a.cookie)).status === 404);

  // คืนค่าเดิม + เก็บกวาด
  if (oldSetting) await query("UPDATE app_settings SET value = $1::jsonb WHERE key = 'commission_rate'", [JSON.stringify(oldSetting.value)]);
  await cleanup();
  const left = (await query('SELECT count(*)::int AS n FROM users')).rows[0].n;
  check('ลบข้อมูลทดสอบหมดเกลี้ยง', left === baseUsers, `ก่อน ${baseUsers} หลัง ${left}`);
  server.close(); await getPool().end();
  console.log(failures ? `\n❌ ไม่ผ่าน ${failures} ข้อ` : '\n✅ ผ่านทุกข้อ');
  process.exit(failures ? 1 : 0);
})().catch(async (e) => { console.error('ทดสอบพังกลางทาง:', e); try { await cleanup(); } catch { /* ignore */ } process.exit(1); });
