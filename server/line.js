// ตัวช่วยคุยกับ LINE — ตรวจลายเซ็น webhook, ตอบ/ส่งข้อความ, ตรวจ LIFF ID token (ใครกำลังเปิดหน้าเว็บในไลน์)
//
// ตั้งค่าใน .env:
//   LINE_CHANNEL_SECRET, LINE_CHANNEL_ACCESS_TOKEN  — จากช่อง Messaging API ของ OA
//   LINE_LOGIN_CHANNEL_ID, LIFF_ID                  — จากช่อง LINE Login ที่สร้าง LIFF ไว้ (ต้องอยู่ Provider เดียวกับ OA
//                                                     เพื่อให้ userId ตรงกับที่ใช้ส่งแจ้งเตือน)
const crypto = require('crypto');

const API = 'https://api.line.me/v2/bot';

function isConfigured() {
  return !!(process.env.LINE_CHANNEL_SECRET && process.env.LINE_CHANNEL_ACCESS_TOKEN);
}

// ตรวจว่า webhook มาจาก LINE จริง (HMAC-SHA256 ของ body ดิบ ด้วย Channel secret) — ไม่ผ่านต้องไม่ประมวลผลอะไรเลย
function verifySignature(rawBody, signature, secretOverride) {   // secretOverride = secret ของ OA ตัวอื่น (เช่น OA เกม) — ไม่ส่ง = ของเลขาเหมือนเดิม
  const secret = secretOverride || process.env.LINE_CHANNEL_SECRET;
  if (!secret || !signature || !rawBody) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('base64');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function lineApi(path, body, tokenOverride) {   // tokenOverride = access token ของ OA ตัวอื่น
  const res = await fetch(API + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenOverride || process.env.LINE_CHANNEL_ACCESS_TOKEN}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`LINE API ${path} error (${res.status}): ${text.slice(0, 200)}`);
  }
}

// ตัวส่งข้อความออกไปหา LINE — สลับเป็นตัวจำลองได้ตอนทดสอบ (ไม่ส่งข้อความจริง ไม่กินโควตา)
let sender = lineApi;
function setSenderForTests(fn) { sender = fn || lineApi; }

// ตอบกลับข้อความที่ผู้ใช้ส่งมา (reply ไม่นับโควตา push รายเดือน)
function replyText(replyToken, text, tokenOverride) {
  return sender('/message/reply', { replyToken, messages: [{ type: 'text', text }] }, tokenOverride);
}

// ส่งข้อความหาผู้ใช้โดยตรง (push — นับโควตารายเดือนของ OA ใช้เฉพาะเรื่องสำคัญ)
function pushText(lineUserId, text) {
  return sender('/message/push', { to: lineUserId, messages: [{ type: 'text', text }] });
}

// ส่งข้อความพร้อมปุ่มกด (ปุ่ม postback — กดแล้วไลน์ส่งเหตุการณ์กลับมาที่ webhook) text ยาวได้ไม่เกิน 160, label ไม่เกิน 20
function pushButtons(lineUserId, altText, text, actions) {
  return sender('/message/push', {
    to: lineUserId,
    messages: [{
      type: 'template', altText: String(altText).slice(0, 400),
      template: { type: 'buttons', text: String(text).slice(0, 160), actions: actions.map((a) => ({ type: 'postback', label: String(a.label).slice(0, 20), data: a.data, displayText: a.label })) },
    }],
  });
}

// รับเฉพาะ URL รูปโปรไฟล์ที่มาจากโดเมนรูปของ LINE (กันใส่ลิงก์อื่นแล้วหน้าเว็บไปโหลดรูปจากที่ไม่รู้จัก)
function safePictureUrl(u) {
  const s = String(u || '');
  return /^https:\/\/profile\.line-scdn\.net\/[A-Za-z0-9_\-\/.]+$/.test(s) && s.length < 300 ? s : null;
}

// ตรวจ ID token ที่ LIFF ให้มา กับ LINE โดยตรง (ปลอมไม่ได้) — คืน { lineUserId, name, picture }
async function realVerifyIdToken(idToken, clientIdOverride) {   // clientIdOverride = Channel ID ของช่อง LINE Login อื่น (เช่นของเกม)
  const clientId = clientIdOverride || process.env.LINE_LOGIN_CHANNEL_ID;
  if (!clientId) throw new Error('ยังไม่ได้ตั้งค่า LINE_LOGIN_CHANNEL_ID');
  const res = await fetch('https://api.line.me/oauth2/v2.1/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ id_token: String(idToken), client_id: clientId }),
  });
  if (!res.ok) throw new Error('ยืนยันตัวตนกับ LINE ไม่สำเร็จ');
  const data = await res.json();
  if (!data.sub) throw new Error('ยืนยันตัวตนกับ LINE ไม่สำเร็จ');
  return { lineUserId: data.sub, name: data.name || '', picture: safePictureUrl(data.picture) };
}

// ทางสำรองเมื่อ LIFF ไม่ให้ ID token (liff.getIDToken() เป็น null) — ใช้ Access token แทน: ตรวจกับ LINE ว่าเป็นของช่อง LINE Login ของเกมจริง (client_id ตรง + ยังไม่หมดอายุ)
// แล้วดึงโปรไฟล์ (userId/ชื่อ/รูป) จาก LINE เอง ปลอมไม่ได้ ; userId ชุดเดียวกับที่ ID token ให้ (sub) → ผู้เล่นคนเดิมไม่ซ้ำบัญชี
async function realVerifyAccessToken(accessToken, clientIdOverride) {
  const clientId = clientIdOverride || process.env.LINE_LOGIN_CHANNEL_ID;
  if (!clientId) throw new Error('ยังไม่ได้ตั้งค่า LINE_LOGIN_CHANNEL_ID');
  const v = await fetch('https://api.line.me/oauth2/v2.1/verify?access_token=' + encodeURIComponent(String(accessToken)));
  if (!v.ok) throw new Error('ยืนยันตัวตนกับ LINE ไม่สำเร็จ');
  const vd = await v.json();
  if (String(vd.client_id) !== String(clientId) || !(Number(vd.expires_in) > 0)) throw new Error('ยืนยันตัวตนกับ LINE ไม่สำเร็จ');
  const p = await fetch('https://api.line.me/v2/profile', { headers: { Authorization: 'Bearer ' + accessToken } });
  if (!p.ok) throw new Error('ยืนยันตัวตนกับ LINE ไม่สำเร็จ');
  const d = await p.json();
  if (!d.userId) throw new Error('ยืนยันตัวตนกับ LINE ไม่สำเร็จ');
  return { lineUserId: d.userId, name: d.displayName || '', picture: safePictureUrl(d.pictureUrl) };
}
let verifyAccessTokenImpl = realVerifyAccessToken;
function verifyAccessToken(t, clientId) { return verifyAccessTokenImpl(t, clientId); }
function setVerifyAccessTokenForTests(fn) { verifyAccessTokenImpl = fn || realVerifyAccessToken; }

let verifyIdTokenImpl = realVerifyIdToken;
function verifyIdToken(idToken, clientId) { return verifyIdTokenImpl(idToken, clientId); }
function setVerifyIdTokenForTests(fn) { verifyIdTokenImpl = fn || realVerifyIdToken; } // ทดสอบโดยไม่ต้องคุยกับ LINE จริง

module.exports = { safePictureUrl, isConfigured, verifySignature, replyText, pushText, pushButtons, verifyIdToken, setVerifyIdTokenForTests, verifyAccessToken, setVerifyAccessTokenForTests, setSenderForTests };
