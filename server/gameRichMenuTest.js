// ทดสอบการซิงก์ริชเมนู OA เกมอัตโนมัติ (จำลอง LINE API ด้วย fetch ปลอม — ไม่แตะ OA จริง)
// รัน: node server/gameRichMenuTest.js
const RM = require('./gameRichMenu');
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('❌', m); } else console.log('✅', m); };
let menus, defaultId, calls, failOn;
const realFetch = global.fetch;
global.fetch = async (url, init) => {
  const method = (init && init.method) || 'GET'; calls.push(method + ' ' + url.replace(/^https:\/\/api(-data)?\.line\.me/, ''));
  const resp = (status, body) => ({ ok: status < 400, status, text: async () => (body === undefined ? '' : JSON.stringify(body)) });
  if (failOn && failOn.test(method + ' ' + url)) return resp(500, { message: 'boom' });
  if (method === 'GET' && /richmenu\/list/.test(url)) return resp(200, { richmenus: menus });
  if (method === 'GET' && /user\/all\/richmenu/.test(url)) return defaultId ? resp(200, { richMenuId: defaultId }) : resp(404, { message: 'no default' });
  if (method === 'POST' && /\/v2\/bot\/richmenu$/.test(url)) { const b = JSON.parse(init.body); const id = 'rm-' + (menus.length + 1) + '-' + Date.now(); menus.push({ richMenuId: id, name: b.name, size: b.size }); calls.created = b; return resp(200, { richMenuId: id }); }
  if (method === 'POST' && /richmenu\/[^/]+\/content/.test(url)) return resp(200, {});
  if (method === 'POST' && /user\/all\/richmenu\//.test(url)) { defaultId = url.split('/').pop(); return resp(200, {}); }
  if (method === 'DELETE') { const id = url.split('/').pop(); menus = menus.filter((m) => m.richMenuId !== id); return resp(200, {}); }
  return resp(404, {});
};
const reset = (m, d) => { menus = m; defaultId = d; calls = []; failOn = null; };
(async () => {
  let r = await RM.syncGameRichMenu({ token: '' }); ok(r.action === 'skipped', 'ไม่มีโทเคน → ข้าม (ไม่ล้ม)');
  const def = RM.definition('LIFFX'); ok(def.areas.length === 4 && def.size.height === 1686 && def.areas[1].action.uri === 'https://liff.line.me/LIFFX/me?tab=profile' && def.areas[2].action.uri === 'https://liff.line.me/LIFFX/me?tab=feedback' && def.areas[3].action.type === 'postback' && !def.areas[3].action.displayText && !def.areas[3].action.text, 'นิยามเมนู 2x2: โปรไฟล์/ติชมเปิด LIFF /me, โฆษณาปิดไว้ (postback ไม่มีข้อความขึ้นแชต)');
  ok(RM.fingerprint(def, Buffer.from('a')) !== RM.fingerprint(def, Buffer.from('b')) && RM.fingerprint(def, Buffer.from('a')) !== RM.fingerprint(RM.definition('OTHER'), Buffer.from('a')), 'ลายนิ้วมือเปลี่ยนเมื่อภาพหรือปุ่มเปลี่ยน');

  reset([{ richMenuId: 'old1', name: 'AquaFarmSim เมนูหลัก 2026-12-08' }, { richMenuId: 'other', name: 'เมนูอื่นที่ไม่เกี่ยว' }], 'old1');
  r = await RM.syncGameRichMenu({ token: 'T' });
  ok(r.action === 'updated' && defaultId === r.id && calls.created.size.height === 1686, 'เมนูเก่า (ไม่มีลายนิ้วมือ) → สร้างใหม่ + ตั้งเป็นค่าเริ่มต้น');
  ok(!menus.find((m) => m.richMenuId === 'old1') && menus.find((m) => m.richMenuId === 'other'), 'ลบเฉพาะเมนูเก่าของเกม ไม่แตะเมนูอื่น');
  const created = calls.filter((c) => /^POST \/v2\/bot\/richmenu$/.test(c)).length; ok(created === 1, 'สร้างเมนู 1 ครั้ง');

  calls = []; r = await RM.syncGameRichMenu({ token: 'T' });
  ok(r.action === 'unchanged' && !calls.some((c) => c.startsWith('POST') || c.startsWith('DELETE')), 'รันซ้ำ (ตรงกับโค้ดแล้ว) → ไม่ทำอะไร ไม่เขียน LINE');

  defaultId = null; calls = []; r = await RM.syncGameRichMenu({ token: 'T' });
  ok(r.action === 'updated' && defaultId && !calls.some((c) => /^POST \/v2\/bot\/richmenu$/.test(c)), 'เมนูถูกต้องแต่ไม่ได้เป็นค่าเริ่มต้น → แค่ตั้งเป็นค่าเริ่มต้น ไม่สร้างซ้ำ');

  calls = []; const before = menus.length; r = await RM.syncGameRichMenu({ token: 'T', force: true });
  ok(r.action === 'updated' && menus.filter((m) => m.name.startsWith(RM.NAME_PREFIX)).length === 1 && menus.length === before, '--force → สร้างใหม่ทับ เหลือเมนูเกมอันเดียว');

  reset([], null); failOn = /POST .*\/content/; let err = null; try { await RM.syncGameRichMenu({ token: 'T' }); } catch (e) { err = e; } ok(err && /500/.test(err.message), 'LINE ล้มตอนอัปโหลดภาพ → throw ให้ผู้เรียกจับ'); ok(menus.length === 0, 'อัปโหลดภาพล้ม → ลบเมนูครึ่งๆ กลางๆ ทิ้ง ไม่ค้างในบัญชี');
  delete process.env.RENDER; process.env.GAME_LINE_CHANNEL_ACCESS_TOKEN = 'T'; calls = []; r = await RM.autoSyncOnBoot(); ok(r.action === 'skipped' && calls.length === 0, 'เครื่อง dev (ไม่ใช่ Render) → ไม่ซิงก์เอง ไม่แตะ LINE');
  process.env.RENDER = 'true'; reset([], null); failOn = /richmenu\/list/; r = await RM.autoSyncOnBoot(); ok(r.action === 'error', 'บน Render แต่ LINE ขัดข้อง → จับ error ไม่ทำให้เซิร์ฟเวอร์ล้ม');
  reset([], null); r = await RM.autoSyncOnBoot(); ok(r.action === 'updated', 'บน Render + ปกติ → ซิงก์เมนูอัตโนมัติ');
  process.env.GAME_RICHMENU_AUTOSYNC = 'off'; calls = []; r = await RM.autoSyncOnBoot(); ok(r.action === 'skipped' && calls.length === 0, 'ตั้ง GAME_RICHMENU_AUTOSYNC=off → ปิดการซิงก์');
  global.fetch = realFetch; console.log(fail ? '\n❌ ไม่ผ่าน ' + fail + ' ข้อ' : '\n✅ ผ่านทั้งหมด'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.stack || e.message); process.exit(1); });
