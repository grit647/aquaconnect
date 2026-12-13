# ย้าย aquaconnect-web จาก Oregon ไปสิงคโปร์ (เจ้าของเลือกแผน A: สร้างบริการใหม่ ทดสอบคู่ขนาน — 2026-12-13)

**เหตุผล:** ผู้เล่นไทย → Oregon ใช้เวลาไปกลับ ~300 ms ต่อคำขอ (วัดจริงจากหลังบ้านเมนู 8) ; ย้ายไปสิงคโปร์น่าจะเหลือ ~40–60 ms · ค่าบริการเท่าเดิม ($7 Starter) · โค้ดไม่ผูกกับที่อยู่เว็บ (ตรวจแล้ว ไม่ต้องแก้โค้ด)

**การตัดสินใจของเจ้าของ:** ยอมให้เกมที่ผู้เล่นเซฟไว้ในเครื่องหาย (เซฟอยู่ใน localStorage ผูกกับที่อยู่เว็บ ที่อยู่ใหม่ = เริ่มใหม่) และ **ไม่ต้องประกาศผู้ทดสอบ** เพื่อความเร็ว

> ห้ามส่งค่าลับ (รหัสผ่าน/โทเคน/คีย์) ให้ผู้ช่วยในแชท — คัดลอกตรงใน Render เอง

---
## ขั้นที่ 1 — สร้างบริการใหม่ (คุณต้นทำที่ Render)
1. Render → **New +** → **Web Service** → เลือก repo เดิม `grit647/aquaconnect` → Branch `main`
2. **Name:** `aquaconnect-sg` (หรือชื่ออื่นที่ยังไม่ซ้ำ — ที่อยู่จะเป็น `https://<ชื่อ>.onrender.com`)
3. **Region: Singapore (Southeast Asia)** ← สำคัญที่สุด
4. **Build Command / Start Command:** ให้ตรงกับบริการเดิม (เปิดบริการเดิม → Settings → Build & Deploy ดูแล้วใส่ให้เหมือนกัน) โดยทั่วไป Build = `npm install`, Start = `npm start`
5. **Instance Type:** Starter ($7)
6. **Auto-Deploy: Off** (ให้กด Manual Deploy เหมือนเดิม)
7. **Environment Variables:** คัดลอกจากบริการเดิมให้ครบ (เปิดบริการเดิม → Environment) รายชื่อที่โค้ดอ่าน:
   - ฐานข้อมูล: `DB_HOST` `DB_PORT` `DB_USER` `DB_NAME` `DB_PASSWORD` (หรือ `DATABASE_URL`) · ปรับแต่ง: `DB_POOL_MAX` `DB_IDLE_MS` (ถ้าตั้งไว้)
   - ความปลอดภัย: **`JWT_SECRET` ต้องค่าเดียวกับของเดิมเป๊ะ**
   - LINE เลขา: `LINE_CHANNEL_SECRET` `LINE_CHANNEL_ACCESS_TOKEN` `LINE_LOGIN_CHANNEL_ID` `LIFF_ID`
   - LINE เกม: `GAME_LINE_CHANNEL_SECRET` `GAME_LINE_CHANNEL_ACCESS_TOKEN` `GAME_LINE_LOGIN_CHANNEL_ID` `GAME_LIFF_ID` `GAME_RICHMENU_AUTOSYNC`
   - ภาพ/ไฟล์: `CLOUDINARY_CLOUD_NAME` `CLOUDINARY_API_KEY` `CLOUDINARY_API_SECRET`
   - Google: `GOOGLE_SHEET_ID` `GOOGLE_SERVICE_ACCOUNT_EMAIL` `GOOGLE_PRIVATE_KEY`
   - AI: `VERTEX_SERVICE_ACCOUNT_EMAIL` `VERTEX_PRIVATE_KEY` `VERTEX_MODEL` `VERTEX_LOCATION` `TTS_MODEL` `TTS_LOCATION` `IMAGEGEN_MODEL` `IMAGEGEN_LOCATION`
   - ประชุมวิดีโอ: `JAAS_APP_ID` `JAAS_KEY_ID` `JAAS_PRIVATE_KEY`
   - **ไม่ต้องคัดลอก:** `PORT` `RENDER*` (Render ตั้งให้เอง) `SEED_ADMIN_*` `STRESS`
   - วิธีคัดลอกให้ครบง่ายที่สุด: ถ้าหน้า Environment ของบริการเดิมมีปุ่มแก้แบบข้อความรวม (Edit / Bulk) ให้คัดลอกทั้งก้อนไปวางหน้าบริการใหม่ ถ้าไม่มีให้คัดลอกทีละตัว
8. กด **Create Web Service** รอจนขึ้น **Live** (ครั้งแรกใช้เวลาหลายนาที)

## ขั้นที่ 2 — ทดสอบที่อยู่ใหม่ก่อน (ยังไม่แตะ LINE)
- แจ้งที่อยู่ใหม่ให้ผู้ช่วย → ผู้ช่วยวัดความเร็วเทียบเก่า/ใหม่จากเครื่องคุณต้นได้ทันที (curl วัดเวลาตอบ)
- เปิด `https://<ชื่อใหม่>.onrender.com/sim` ดูว่าเกมโหลดได้ ภาพ/เพลงขึ้น ไม่มีข้อความผิดปกติ (ล็อกอิน LINE ยังใช้ไม่ได้จนกว่าจะสลับในขั้นที่ 3 — ลองเล่นแบบไม่ล็อกอิน)
- ล็อกอินหลังบ้านแอดมิน (เบอร์/PIN เดิม) ดูเมนูต่าง ๆ ขึ้นปกติ เพราะใช้ฐานข้อมูลเดียวกัน
- ระหว่างนี้ผู้เล่นจริงยังใช้บริการเดิมตามปกติ ไม่กระทบ

## ขั้นที่ 3 — สลับ LINE (ช่วงที่ผู้เล่นน้อย; คุณต้นทำที่ LINE Developers Console)
ทำทีละจุด ทดสอบทุกจุดก่อนไปจุดถัดไป — **จดค่าเดิมไว้ก่อนแก้ทุกจุด** (ใช้ย้อนกลับ)
1. **OA เกม → LIFF:** Endpoint URL เปลี่ยนโดเมนเป็นที่อยู่ใหม่ (พาธท้ายเหมือนเดิม) — ริชเมนูใช้ลิงก์ `liff.line.me/<LIFF_ID>` อยู่แล้ว **ไม่ต้องแก้**
2. **OA เกม → Messaging API → Webhook URL:** `https://<ชื่อใหม่>.onrender.com/api/game/webhook` → กด **Verify** ต้องขึ้น Success
3. **OA เลขา → Messaging API → Webhook URL:** `https://<ชื่อใหม่>.onrender.com/api/line/webhook` → **Verify**
4. **เลขา: LINE Login / LIFF (ถ้ามีใช้):** Callback URL และ Endpoint URL เปลี่ยนโดเมนเป็นที่อยู่ใหม่
5. ทดสอบ: เปิดเกมจากริชเมนูด้วยมือถือ → ล็อกอินได้ → เล่น → เยี่ยมฟาร์ม/แชท → ส่งข้อความหา OA แล้วมีตอบ
- ผู้เล่นที่เปิดเกมค้างอยู่จะยังคุยกับบริการเดิมจนกว่าจะเปิดใหม่ (ไม่เป็นไร)

## ย้อนกลับ (ถ้ามีปัญหา)
แก้ค่าในขั้นที่ 3 กลับเป็นค่าเดิมที่จดไว้ (ใช้เวลา ~1 นาที) บริการเดิมยังเปิดอยู่ตลอด

## ขั้นที่ 4 — หลังย้ายสำเร็จ
- **เก็บบริการเดิม (Oregon) ไว้อย่างน้อย 1 สัปดาห์** แล้วกด **Suspend** (ไม่ลบ) เพื่อประหยัด ($7)
- จากนี้ **กด Manual Deploy ที่บริการใหม่เท่านั้น** (บริการเดิมจะไม่ได้โค้ดใหม่ ห้ามปล่อยให้สับสน)
- ปรับที่อยู่ในที่อื่นที่ชี้บริการเดิม (ถ้ามี): UptimeRobot, บุ๊กมาร์ก, ลิงก์ที่แชร์
- ให้ผู้ช่วยเทียบผลก่อน/หลังด้วยไฟล์ดาวน์โหลดหลังบ้านเมนู 8 (ping ฝั่งผู้เล่นควรลดจาก ~300 ms)

## ที่ตรวจแล้ว (ผู้ช่วย)
- โค้ดไม่มีที่อยู่ `onrender.com` ตายตัว (ระบบใช้ host ของคำขอ) · ริชเมนูใช้ `liff.line.me/<LIFF_ID>`
- เส้นทาง webhook: เกม `/api/game/webhook` · เลขา `/api/line/webhook`
- ตัวเตือนนัดหมายทุก 1 นาทีใช้การ "จอง" ในฐานข้อมูล (`FOR UPDATE SKIP LOCKED`) → รัน 2 บริการพร้อมกันไม่ส่งข้อความซ้ำ
- 2 บริการต่อฐานข้อมูลเดียวกันได้ (สูงสุดรวมประมาณ 6 สาย ไม่เกินเพดาน 15) ; deploy_seq ไม่เพิ่มเพราะ commit เดียวกัน
- ตัวเลขหลังบ้านเมนู 8 ช่วงที่เปิด 2 บริการพร้อมกันจะปนกัน (ใช้ฐานข้อมูลเดียวกัน) — ช่วงวัดผลควรให้ผู้เล่นใช้บริการเดียว

## เครื่องมือวัดเทียบเก่า/ใหม่ (ผู้ช่วยทำไว้แล้ว)
```
node server/compareLatency.js https://aquaconnect-web.onrender.com https://<ที่อยู่ใหม่>.onrender.com
```
- **ค่าฐาน (วัดจากเครื่องคุณต้น 2026-12-13 ไป Oregon):** เส้นทางเบา `/api/sim/build` ไบต์แรกกลาง **~218 ms** · หน้าเกม `/sim` ~238 ms · ไฟล์เกมหลัก ~240 ms (ครบ ~365 ms) · เปิดสายใหม่ (DNS+TCP+TLS+คำขอ) ~270 ms
- เป้าหมายหลังย้าย: เส้นทางเบาต่ำกว่า ~100 ms (ถ้ายังสูง ตรวจว่า Region ของบริการใหม่เป็น Singapore จริง)

## สถานะ (2026-12-13 15:30) — ขั้นที่ 1–2 เสร็จ
- สร้างบริการใหม่แล้ว: **aquaconnect-sg** (Region Singapore, Starter $7, Auto-Deploy Off) ที่ `https://aquaconnect-sg.onrender.com` · ขึ้น Live ครั้งแรกที่ commit 99fa2f0 · ล็อก: `server running` + `[game-richmenu] unchanged` (โทเคน LINE เกมใช้ได้) · `/api/game/config` ตรงกับของเดิม (liffId เดียวกัน loginReady true) · ข้อมูลจากฐานข้อมูลเดียวกัน (flags/sponsors ตรง)
- **ผลวัดเทียบ (จากเครื่องเจ้าของ, ไบต์แรกกลาง):** `/api/sim/build` Oregon 229 ms → Singapore **51 ms (4.5×)** · `/sim` 235 → 58 ms · `sim.js` ครบ 360 → 114 ms · สายใหม่ครบรอบ 266 → 99 ms
- ยังไม่ได้สลับ LINE (ขั้นที่ 3) — รอเจ้าของทดสอบหน้าเกม/หลังบ้านบนที่อยู่ใหม่ แล้วเลือกเวลาที่ผู้เล่นน้อย

## สถานะล่าสุด (2026-12-13 ~16:05) — สลับ LINE ไปแล้ว 3 จุด เหลือตรวจ LIFF ของเลขา
**ทำแล้ว (ที่ LINE Developers/Official Account Manager):**
1. ✅ **LIFF ของเกม** (LIFF ID `2013068430-WLM3bPqD`, channel Aqua Farm Simulator [LINE Login]) Endpoint URL: `https://aquaconnect-web.onrender.com/sim` → `https://aquaconnect-sg.onrender.com/sim` · ทดสอบแล้ว: กด "เข้าเล่นเกม" จากริชเมนูเข้าบริการใหม่ ล็อกอินได้ (เกมเริ่มใหม่ตามที่ตกลง) · **ค่าเดิมสำหรับย้อนกลับ: `https://aquaconnect-web.onrender.com/sim`**
2. ✅ **Webhook OA เกม** (@301hpbcu): `https://aquaconnect-sg.onrender.com/api/game/webhook` Verify = Success · ค่าเดิม: `https://aquaconnect-web.onrender.com/api/game/webhook` · Use webhook เปิด, redelivery ปิด
3. ✅ **Webhook OA เลขา** (@786iworv, channel `aquaconnect` 2012691735): `https://aquaconnect-sg.onrender.com/api/line/webhook` Verify = Success · **เกิดเหตุพาธผิด** เคยตั้งเป็น `/admin` (ตอบ 404) ช่วงสั้น ๆ แก้แล้ว · redelivery เปิดอยู่ (ข้อความที่ตกหล่นจะถูกส่งซ้ำ) · ค่าเดิม (อนุมาน): `https://aquaconnect-web.onrender.com/api/line/webhook`

**ยังค้าง:**
- ⏳ **LIFF ของเลขา** (channel `AquaConnect Login` 2012692131, LIFF ID `2012692131-bPltKaAs`, ชื่อ app "AquaConnect"): ตอนนี้ Endpoint URL = `https://aquaconnect-sg.onrender.com/admin` (เจ้าของแก้โดเมนไปแล้ว แต่พาธ `/admin` **น่าสงสัย** — แชทเลขา `ai.html` อยู่ที่ราก `/` ปุ่มริชเมนู "คุยกับเลขา" เปิดผ่าน `liff.line.me/<LIFF_ID>` → ถ้าเปิดแล้วไม่ใช่หน้าแชทเลขา ให้แก้เป็น `https://aquaconnect-sg.onrender.com/`) · **ยังไม่รู้ค่าเดิมก่อนแก้** · วิธีตัดสิน: กดปุ่ม "คุยกับเลขา" ในริชเมนู OA เลขาบนมือถือ แล้วดูว่าเปิดอะไร · LINE Login tab ของ channel นี้: "Use LINE Login in your web app" ปิด → ไม่มี Callback URL ให้แก้
- ⏳ **แอปเลขา (PWA) ที่ติดตั้งในเครื่องแอดมิน ยังเปิดที่อยู่เดิม** (`aquaconnect-web`): ลิงก์ในเมนู (เช่น "โมเดลจำลอง" = `/sim`) เป็นลิงก์สั้น ไปตามที่อยู่ของหน้าที่เปิดอยู่ → ถ้าจะย้าย: เปิด `https://aquaconnect-sg.onrender.com/` ล็อกอิน ติดตั้งแอปใหม่ แล้วถอนตัวเก่า · **ฟาร์มทดลองของแอดมินที่เซฟในเครื่อง (7 ไร่) อยู่ที่ที่อยู่เดิม จะไม่ย้ายตาม**
- ⏳ เก็บบริการเดิม (aquaconnect-web, Oregon) ไว้ ≥3 วันหลังทุกอย่างปกติ แล้ว **Suspend (ไม่ลบ)** · ระหว่างนี้จ่ายซ้ำซ้อน ~$1.6 ต่อ 7 วัน · จากนี้กด Manual Deploy ที่ aquaconnect-sg เป็นหลัก (บริการเดิม Auto-Deploy ยังเป็นแบบที่เคยตั้ง — ถ้าไม่ได้ปิด จะ deploy เองตามการ push)
- ⏳ ตรวจ UptimeRobot/บุ๊กมาร์ก/ลิงก์ที่แชร์ที่ชี้ `aquaconnect-web` · เทียบผลวัดหลังย้าย (หลังบ้านเมนู 8 → ดาวน์โหลด) หลังผู้เล่นใช้ที่ใหม่สักพัก

**ข้อควรระวังที่พบระหว่างทาง:** ภาพแคชหน้า LINE OA Manager เผลอโชว์ Channel secret ของ OA เกมเต็ม ๆ (เจ้าของรับทราบ) — ถ้าอยากเปลี่ยน ให้ Reissue แล้วอัปเดต `GAME_LINE_CHANNEL_SECRET` ทั้ง 2 บริการ

## สถานะล่าสุด (2026-12-13 ~18:00) — ย้ายครบ รอ Suspend บริการเดิม
- ✅ **LIFF ของเกม**, **webhook OA เกม**, **webhook OA เลขา** (`/api/line/webhook`) ชี้ `aquaconnect-sg` ทั้งหมด (Verify Success)
- ✅ **LIFF ของเลขา** (`2012692131-bPltKaAs`): พบว่า Endpoint เคยเป็น `/admin` (กดปุ่ม "คุยกับเลขา" แล้วเปิดหลังบ้าน + LINE Login ขึ้น 400 Bad Request) → **แก้เป็น `https://aquaconnect-sg.onrender.com/`** แล้ว ทดสอบผ่าน เปิดหน้าแชทเลขาได้ ประวัติแชทยังอยู่
- ✅ **แอปเลขา (PWA) ของแอดมิน**: เจ้าของติดตั้งตัวใหม่จาก `aquaconnect-sg` และถอนตัวเก่าแล้ว (ฟาร์มทดลองเก่าในแอปตัวเก่าไม่ย้ายตาม ตามที่ตกลง)
- ✅ **โค้ดล่าสุดบน sg**: commit c77823d (แคช stale-while-revalidate, สาย DB อุ่น 2 สาย, สถิติฉาก 3 มิติละเอียด) deploy แล้ว 17:33
- **ผู้เล่นเข้าเกมทางริชเมนูทางเดียว** (เจ้าของยืนยัน) → ไม่มีคนใช้ที่อยู่เดิมโดยตรง
- ⏳ **เหลือ: Suspend บริการเดิม `aquaconnect-web` (Oregon)** — แนะนำภายในวันที่ 14 ธ.ค. หลังเช็ค Metrics ของบริการเดิมว่าไม่มีคำขอ (Render → aquaconnect-web → Metrics) · วิธี: Settings → ล่างสุด → **Suspend Service** (**ห้าม Delete**) · ย้อนกลับ = Resume + แก้ที่อยู่ใน LINE กลับ (ค่าเดิมอยู่ในหัวข้อก่อนหน้า) · ค่าซ้ำซ้อนวันละ ~$0.23
- ⏳ ตรวจ UptimeRobot / บุ๊กมาร์ก / ลิงก์ที่แชร์ที่ชี้ `aquaconnect-web` (ถ้ามี)
- **จากนี้กด Manual Deploy ที่ `aquaconnect-sg` เท่านั้น** (บริการเดิมไม่ได้โค้ดใหม่แล้ว)
