// ตัวอัดคลิปวิดีโอของเกม (อัดในเครื่องผู้เล่น ไม่ส่งขึ้นเซิร์ฟเวอร์)
//  แบบ A: ภาพบ่อ 3 มิติ (คัดลอกจาก canvas หลัง render, ย่อไม่เกิน 1920x1080, 30 เฟรม/วินาที)
//  แบบ B: ทั้งหน้าจอ (getDisplayMedia — คอมเท่านั้น; มือถือไม่รองรับ → แนะนำปุ่มอัดจอของเครื่อง)
//  อัดได้ครั้งละไม่เกิน 5 นาที แล้วหยุดและดาวน์โหลดอัตโนมัติ
(function (root) {
  'use strict';
  const MAX_SEC = 300, WARN_SEC = 270, MAX_W = 1920, MAX_H = 1080, FPS = 30, BPS = 6e6;

  // เลือกชนิดไฟล์: MP4 ก่อนเสมอ ถ้าเครื่องไม่รองรับค่อย WebM
  function pickMime(hasAudio) {
    const mp4 = hasAudio ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4']
                         : ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4'];
    const webm = hasAudio ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
                          : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    if (typeof MediaRecorder === 'undefined') return null;
    for (const m of mp4.concat(webm)) { try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) { /* ข้าม */ } }
    return '';   // ให้เบราว์เซอร์เลือกเอง
  }
  function extOf(mime) { return /mp4/.test(mime || '') ? 'mp4' : 'webm'; }
  function stamp() {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }
  function fmt(s) { return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function canDisplay() { return !!(root.navigator && navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia); }
  function canRecord() { return typeof MediaRecorder !== 'undefined'; }

  const Rec = { MAX_SEC, pickMime, extOf, fmt, canDisplay, canRecord, active: null, onTick: null, onEnd: null };

  function finish(st, why) {
    if (!st || st.done) return; st.done = true;
    clearInterval(st.timer); clearTimeout(st.cap);
    root.__p3AfterRender = null;
    try { if (st.rec.state !== 'inactive') st.rec.stop(); } catch (e) { /* ปิดไปแล้ว */ }
    try { st.stream.getTracks().forEach(t => t.stop()); } catch (e) { /* ข้าม */ }
    if (st.srcStream) { try { st.srcStream.getTracks().forEach(t => t.stop()); } catch (e) { /* ข้าม */ } }
    st.why = why;
  }

  function begin(stream, mime, srcStream, mode, extra) {
    const chunks = [];
    const opts = { videoBitsPerSecond: BPS }; if (mime) opts.mimeType = mime;
    let rec;
    try { rec = new MediaRecorder(stream, opts); } catch (e) { rec = new MediaRecorder(stream); }
    const st = { rec, stream, srcStream, mode, t0: Date.now(), done: false, mime: rec.mimeType || mime || '' };
    rec.ondataavailable = ev => { if (ev.data && ev.data.size) chunks.push(ev.data); };
    rec.onstop = () => {
      const type = st.mime || (chunks[0] && chunks[0].type) || 'video/webm';
      const blob = new Blob(chunks, { type });
      const secs = Math.round((Date.now() - st.t0) / 1000);
      Rec.active = null;
      let url = null, name = 'aquaconnect-' + stamp() + '.' + extOf(type);
      if (blob.size) {
        url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
      if (Rec.onEnd) Rec.onEnd({ ok: !!blob.size, name, ext: extOf(type), mb: blob.size / 1048576, secs, why: st.why || 'user', mode });
    };
    rec.start(1000);
    st.timer = setInterval(() => {
      const s = Math.floor((Date.now() - st.t0) / 1000);
      if (Rec.onTick) Rec.onTick(s, s >= WARN_SEC);
    }, 500);
    st.cap = setTimeout(() => finish(st, 'limit'), MAX_SEC * 1000);
    Rec.active = st;
    if (extra) extra(st);
    return st;
  }

  // แบบ A — ภาพบ่อ 3 มิติ
  Rec.startPond = function (glCanvas) {
    if (!canRecord()) throw new Error('เบราว์เซอร์นี้ไม่รองรับการอัดวิดีโอ');
    const gw = glCanvas.width || 1280, gh = glCanvas.height || 720;
    const k = Math.min(1, MAX_W / gw, MAX_H / gh);
    const cv = document.createElement('canvas');
    cv.width = Math.max(2, Math.round(gw * k / 2) * 2); cv.height = Math.max(2, Math.round(gh * k / 2) * 2);
    const ctx = cv.getContext('2d');
    ctx.drawImage(glCanvas, 0, 0, cv.width, cv.height);
    const stream = cv.captureStream(FPS);
    const mime = pickMime(false);
    const st = begin(stream, mime, null, 'A', st2 => {
      root.__p3AfterRender = el => {
        if (st2.done) return;
        if (el.width !== gw || el.height !== gh) { /* ขนาดหน้าต่างเปลี่ยน: ยืดให้พอดีกรอบเดิม */ }
        ctx.drawImage(el, 0, 0, cv.width, cv.height);
      };
    });
    st.w = cv.width; st.h = cv.height;
    return st;
  };

  // แบบ B — ทั้งหน้าจอ (ผู้เล่นต้องกดอนุญาตแชร์จอ)
  Rec.startScreen = async function () {
    if (!canRecord()) throw new Error('เบราว์เซอร์นี้ไม่รองรับการอัดวิดีโอ');
    if (!canDisplay()) throw new Error('เครื่องนี้ไม่รองรับการแชร์จอ — ใช้ปุ่มอัดหน้าจอของเครื่องแทน');
    const src = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: FPS, max: FPS }, width: { ideal: MAX_W, max: MAX_W }, height: { ideal: MAX_H, max: MAX_H } },
      audio: true
    });
    const hasAudio = src.getAudioTracks().length > 0;
    const mime = pickMime(hasAudio);
    const st = begin(src, mime, null, 'B', st2 => {
      const vt = src.getVideoTracks()[0];
      if (vt) vt.addEventListener('ended', () => finish(st2, 'share-ended'));
    });
    st.hasAudio = hasAudio;
    return st;
  };

  Rec.stop = function (why) { finish(Rec.active, why || 'user'); };

  if (typeof module !== 'undefined' && module.exports) module.exports = Rec; else root.Rec = Rec;
})(typeof window !== 'undefined' ? window : globalThis);
