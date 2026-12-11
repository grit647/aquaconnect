// ซิงก์ริชเมนูของ OA "Aqua Farm Simulator" ให้ตรงกับโค้ดอัตโนมัติ — เจ้าของแจ้งปัญหา "ริชเมนูไม่อัปเดตอัตโนมัติ" (2026-12-09)
// เดิมต้องรันสคริปต์เองทุกครั้งที่แก้เมนู ตอนนี้เซิร์ฟเวอร์เช็คเองตอนเริ่มทำงาน (หลัง Deploy):
//   ลายนิ้วมือ (hash) ของ "นิยามปุ่ม + ภาพ" ต่อท้ายชื่อเมนูใน LINE → ถ้าเมนูที่เป็นค่าเริ่มต้นอยู่ตอนนี้ตรงกับโค้ดแล้ว ไม่ทำอะไร
//   ถ้าไม่ตรง → สร้างเมนูใหม่ + อัปโหลดภาพ + ตั้งเป็นค่าเริ่มต้นของทุกคน + ลบเมนูเก่าของเกม (ไม่แตะเมนูอื่น)
// ใช้ได้ 2 ทาง: เซิร์ฟเวอร์เรียกอัตโนมัติ (server/index.js — เฉพาะบน Render หรือเมื่อ GAME_RICHMENU_AUTOSYNC=on) และสั่งเองด้วย `node server/setupGameRichMenu.js`
// ตั้งค่า: GAME_LINE_CHANNEL_ACCESS_TOKEN (โทเคนของ OA เกม) ; GAME_LIFF_ID (ไม่ตั้ง = ใช้ค่าสำรอง) ; GAME_RICHMENU_AUTOSYNC=off ปิดการซิงก์อัตโนมัติ
// ⚠️ แก้ปุ่ม/ภาพ = ผู้เล่นทุกคนเห็นเมนูใหม่ทันทีหลัง Deploy (ไม่ผ่านด่านรุ่นของแพลตฟอร์ม เพราะเป็นของ OA เกมที่ใช้ร่วมกันทั้งระบบ)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const NAME_PREFIX = 'AquaFarmSim เมนูหลัก';
const DEFAULT_LIFF_ID = '2013068430-WLM3bPqD';
const IMAGE = path.join(__dirname, '..', 'richmenu', 'game-richmenu.jpg');

function definition(liffId) {
  return {
    size: { width: 2500, height: 1686 }, selected: true, chatBarText: 'เมนูเกม',
    areas: [
      { bounds: { x: 0, y: 0, width: 1250, height: 843 }, action: { type: 'uri', label: 'เข้าเล่นเกม', uri: `https://liff.line.me/${liffId}` } },
      { bounds: { x: 1250, y: 0, width: 1250, height: 843 }, action: { type: 'uri', label: 'อัปโหลดโปรไฟล์', uri: `https://liff.line.me/${liffId}/me?tab=profile` } },
      { bounds: { x: 0, y: 843, width: 1250, height: 843 }, action: { type: 'uri', label: 'ติชม/เสนอแนะ', uri: `https://liff.line.me/${liffId}/me?tab=feedback` } },
      { bounds: { x: 1250, y: 843, width: 1250, height: 843 }, action: { type: 'postback', label: 'ลงโฆษณาในเกม', data: 'ads=off' } },   // ปิดใช้งานชั่วคราว (เจ้าของสั่ง 2026-12-11): ใช้ postback ไม่ใส่ displayText = กดแล้วไม่มีข้อความขึ้นในแชต และเซิร์ฟเวอร์ไม่ตอบอะไร ; เปิดกลับ: เปลี่ยนเป็น { type: 'message', label: 'ลงโฆษณาในเกม', text: 'ลงโฆษณา' } แล้วตั้ง ADS_ENABLED = true ใน routes/game.js

    ],
  };
}
const fingerprint = (def, img) => crypto.createHash('sha1').update(JSON.stringify(def)).update(img).digest('hex').slice(0, 10);

// คืน { action: 'unchanged' | 'updated' | 'skipped', id?, reason? } ; ไม่ throw เมื่อ "ไม่มีโทเคน" แต่ throw เมื่อ LINE ตอบผิดพลาด (ผู้เรียกจับเอง)
async function syncGameRichMenu(opts) {
  const o = opts || {}, log = o.log || (() => {});
  const token = o.token || process.env.GAME_LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) return { action: 'skipped', reason: 'ไม่มี GAME_LINE_CHANNEL_ACCESS_TOKEN' };
  if (!fs.existsSync(IMAGE)) return { action: 'skipped', reason: 'ไม่พบภาพเมนู richmenu/game-richmenu.jpg' };
  const img = fs.readFileSync(IMAGE);
  if (img.length > 1024 * 1024) throw new Error('ภาพเมนูใหญ่เกิน 1 MB (LINE รับไม่ได้)');
  const liffId = o.liffId || process.env.GAME_LIFF_ID || DEFAULT_LIFF_ID;
  const def = definition(liffId), tag = fingerprint(def, img), name = `${NAME_PREFIX} #${tag}`;

  async function api(method, url, body, headers) {
    const res = await fetch(url, {
      method, headers: { Authorization: `Bearer ${token}`, ...(body && !(body instanceof Buffer) ? { 'Content-Type': 'application/json' } : {}), ...(headers || {}) },
      body: body instanceof Buffer ? body : body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    if (!res.ok) { const e = new Error(`${method} ${url} → ${res.status}: ${text.slice(0, 200)}`); e.status = res.status; throw e; }
    return text ? JSON.parse(text) : {};
  }

  const { richmenus } = await api('GET', 'https://api.line.me/v2/bot/richmenu/list');
  const mine = (richmenus || []).filter((m) => String(m.name).startsWith(NAME_PREFIX));
  const current = mine.find((m) => m.name === name);
  let defaultId = null; try { defaultId = (await api('GET', 'https://api.line.me/v2/bot/user/all/richmenu')).richMenuId || null; } catch (e) { if (e.status !== 404) throw e; }

  if (current && defaultId === current.richMenuId && !o.force) return { action: 'unchanged', id: current.richMenuId };

  let id = current && !o.force ? current.richMenuId : null;
  if (!id) {
    const created = await api('POST', 'https://api.line.me/v2/bot/richmenu', { ...def, name });
    id = created.richMenuId; log('สร้างเมนูแล้ว: ' + id);
    try { await api('POST', `https://api-data.line.me/v2/bot/richmenu/${id}/content`, img, { 'Content-Type': 'image/jpeg' }); log('อัปโหลดภาพแล้ว'); }
    catch (e) { try { await api('DELETE', `https://api.line.me/v2/bot/richmenu/${id}`); } catch (e2) { /* ข้าม */ } throw e; }   /* อัปโหลดภาพไม่สำเร็จ → ลบเมนูครึ่งๆ กลางๆ ทิ้ง ไม่ให้รอบหน้านึกว่าพร้อมใช้ */
  }
  await api('POST', `https://api.line.me/v2/bot/user/all/richmenu/${id}`); log('ตั้งเป็นเมนูเริ่มต้นของทุกคนแล้ว');
  for (const m of mine) if (m.richMenuId !== id) { try { await api('DELETE', `https://api.line.me/v2/bot/richmenu/${m.richMenuId}`); log('ลบเมนูเก่า: ' + m.richMenuId); } catch (e) { log('ลบเมนูเก่าไม่สำเร็จ (ข้ามได้): ' + e.message); } }
  return { action: 'updated', id };
}

// เรียกตอนเซิร์ฟเวอร์เริ่มทำงาน: ไม่บล็อกการเปิดเซิร์ฟเวอร์ และไม่ทำให้เซิร์ฟเวอร์ล้มถ้า LINE ขัดข้อง
function autoSyncOnBoot() {
  const on = process.env.GAME_RICHMENU_AUTOSYNC === 'on' || (process.env.RENDER && process.env.GAME_RICHMENU_AUTOSYNC !== 'off');   // เครื่อง dev ไม่ซิงก์เอง (กันแก้ OA จริงโดยไม่ตั้งใจ)
  if (!on) return Promise.resolve({ action: 'skipped', reason: 'ปิดอยู่ (ไม่ได้รันบน Render)' });
  return syncGameRichMenu({ log: (m) => console.log('[game-richmenu]', m) })
    .then((r) => { console.log('[game-richmenu]', r.action, r.reason || r.id || ''); return r; })
    .catch((e) => { console.error('[game-richmenu] ซิงก์ไม่สำเร็จ:', e.message); return { action: 'error', reason: e.message }; });
}

module.exports = { syncGameRichMenu, autoSyncOnBoot, definition, fingerprint, NAME_PREFIX };
