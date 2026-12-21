// ส่วนสภาพอากาศจริง (Open-Meteo) ของแบบจำลองน้ำ (แยกจาก bio.js ต่อ 97) — ไม่ใช่โมดูลชีวภาพ จึงอยู่โฟลเดอร์ bio-parts แยกจาก bio-mods
// พฤติกรรมเหมือนเดิมทุกประการ • bio.js ส่งต่อชื่อเดิม (Bio.wxAt ฯลฯ)
(function (root) {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const PROV = [['กรุงเทพมหานคร', 13.75, 100.50], ['กระบี่', 8.09, 98.91], ['กาญจนบุรี', 14.02, 99.53], ['กาฬสินธุ์', 16.43, 103.51], ['กำแพงเพชร', 16.48, 99.52], ['ขอนแก่น', 16.44, 102.84], ['จันทบุรี', 12.61, 102.10], ['ฉะเชิงเทรา', 13.69, 101.07], ['ชลบุรี', 13.36, 100.98], ['ชัยนาท', 15.19, 100.13], ['ชัยภูมิ', 15.81, 102.03], ['ชุมพร', 10.49, 99.18], ['เชียงราย', 19.91, 99.83], ['เชียงใหม่', 18.79, 98.98], ['ตรัง', 7.56, 99.61], ['ตราด', 12.24, 102.52], ['ตาก', 16.88, 99.13], ['นครนายก', 14.20, 101.21], ['นครปฐม', 13.82, 100.06], ['นครพนม', 17.41, 104.78], ['นครราชสีมา', 14.97, 102.10], ['นครศรีธรรมราช', 8.43, 99.96], ['นครสวรรค์', 15.70, 100.14], ['นนทบุรี', 13.86, 100.52], ['นราธิวาส', 6.43, 101.82], ['น่าน', 18.78, 100.77], ['บึงกาฬ', 18.36, 103.65], ['บุรีรัมย์', 14.99, 103.10], ['ปทุมธานี', 14.02, 100.53], ['ประจวบคีรีขันธ์', 11.81, 99.80], ['ปราจีนบุรี', 14.05, 101.37], ['ปัตตานี', 6.87, 101.25], ['พระนครศรีอยุธยา', 14.35, 100.57], ['พะเยา', 19.17, 99.90], ['พังงา', 8.45, 98.53], ['พัทลุง', 7.62, 100.08], ['พิจิตร', 16.44, 100.35], ['พิษณุโลก', 16.82, 100.26], ['เพชรบุรี', 13.11, 99.94], ['เพชรบูรณ์', 16.42, 101.16], ['แพร่', 18.14, 100.14], ['ภูเก็ต', 7.88, 98.39], ['มหาสารคาม', 16.18, 103.30], ['มุกดาหาร', 16.54, 104.72], ['แม่ฮ่องสอน', 19.30, 97.97], ['ยโสธร', 15.79, 104.15], ['ยะลา', 6.54, 101.28], ['ร้อยเอ็ด', 16.05, 103.65], ['ระนอง', 9.96, 98.64], ['ระยอง', 12.68, 101.28], ['ราชบุรี', 13.53, 99.82], ['ลพบุรี', 14.80, 100.65], ['ลำปาง', 18.29, 99.49], ['ลำพูน', 18.57, 99.01], ['เลย', 17.49, 101.72], ['ศรีสะเกษ', 15.12, 104.32], ['สกลนคร', 17.16, 104.15], ['สงขลา', 7.19, 100.60], ['สตูล', 6.62, 100.07], ['สมุทรปราการ', 13.60, 100.60], ['สมุทรสงคราม', 13.41, 100.00], ['สมุทรสาคร', 13.55, 100.27], ['สระแก้ว', 13.82, 102.07], ['สระบุรี', 14.53, 100.91], ['สิงห์บุรี', 14.89, 100.40], ['สุโขทัย', 17.01, 99.82], ['สุพรรณบุรี', 14.47, 100.12], ['สุราษฎร์ธานี', 9.14, 99.33], ['สุรินทร์', 14.88, 103.49], ['หนองคาย', 17.88, 102.74], ['หนองบัวลำภู', 17.20, 102.44], ['อ่างทอง', 14.59, 100.45], ['อำนาจเจริญ', 15.86, 104.63], ['อุดรธานี', 17.41, 102.79], ['อุตรดิตถ์', 17.62, 100.10], ['อุทัยธานี', 15.38, 100.02], ['อุบลราชธานี', 15.24, 104.85]];
  const provLatLon = (name) => { const p = PROV.find((x) => x[0] === name) || PROV.find((x) => x[0] === 'สมุทรสาคร'); return [p[1], p[2]]; };
  function wxUrl(lat, lon) { return 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&hourly=temperature_2m,shortwave_radiation,wind_speed_10m,wind_direction_10m&wind_speed_unit=ms&past_days=2&forecast_days=3&timezone=Asia%2FBangkok'; }
  function wxParse(j) {   // ข้อมูลรายชั่วโมง 5 วัน (ย้อนหลัง 2 + พยากรณ์ 3) → { t:[120], sw:[120], at }
    const h = j && j.hourly; if (!h || !h.temperature_2m || !h.temperature_2m.length) return null;
    const t = h.temperature_2m.map((v) => (v == null ? null : +v)), sw = (h.shortwave_radiation || []).map((v) => (v == null ? 0 : +v)), L = Math.floor(t.length / 24) * 24; if (L < 24) return null;
    const fix = t.slice(0, L); let last = fix.find((v) => v != null); if (last == null) return null; for (let i = 0; i < L; i++) { if (fix[i] == null) fix[i] = last; else last = fix[i]; }
    const fillA = (a, dflt) => { const o = (a || []).slice(0, L).map((v) => (v == null ? null : +v)); let l = o.find((v) => v != null); if (l == null) l = dflt; for (let i = 0; i < L; i++) { if (o[i] == null) o[i] = l; else l = o[i]; } return o; };
    const ws = h.wind_speed_10m ? fillA(h.wind_speed_10m, 2).map((v) => +v.toFixed(1)) : null, wd = h.wind_direction_10m ? fillA(h.wind_direction_10m, 225).map((v) => Math.round(v)) : null;   // ลม: ความเร็ว ม./วิ • ทิศที่ลมพัดมาจาก (องศา จากทิศเหนือตามเข็ม)
    const out = { t: fix.map((v) => +v.toFixed(1)), sw: sw.slice(0, L).map((v) => Math.round(v)), at: Date.now() }; if (ws && wd) { out.ws = ws; out.wd = wd; } return out;
  }
  async function wxFetch(prov, pin) { const [la, lo] = pin ? [pin.lat, pin.lon] : provLatLon(prov), r = await fetch(wxUrl(la, lo)); if (!r.ok) throw new Error('wx ' + r.status); const d = wxParse(await r.json()); if (!d) throw new Error('wx parse'); d.prov = prov; if (pin) d.pin = pin.lat + ',' + pin.lon; return d; }
  // อากาศ ณ เวลาในเกม: วันที่ d ในเกมวนซ้ำข้อมูล 5 วัน (d mod 5) ชั่วโมงไล่ตามนาฬิกาเกม ประมาณค่าระหว่างชั่วโมง; ไม่มีข้อมูล → ค่าจำลองรายวัน
  function wxAt(wx, hoursSinceStart) {
    const day = Math.floor(hoursSinceStart / 24), hr = hoursSinceStart - day * 24;
    if (!wx || !wx.t || wx.t.length < 24) { const T = 28.5 + 4.5 * Math.cos((hr - 15) / 24 * 2 * Math.PI), sw = Math.max(0, 900 * Math.sin(Math.PI * (hr - 6) / 12)); return { T, sw, ws: 1.8 + 1.4 * Math.max(0, Math.sin(Math.PI * (hr - 8) / 12)), wd: 225, synthetic: true }; }   // ลมจำลอง: ตะวันตกเฉียงใต้ ลมแรงช่วงบ่าย
    const nd = wx.t.length / 24, d = ((day % nd) + nd) % nd, i0 = Math.floor(hr), f = hr - i0, a = d * 24 + i0, b = (a + 1) % wx.t.length, dm = wxDaily(wx), P = dm[(d - 1 + nd) % nd], C = dm[d], N = dm[(d + 1) % nd];
    // อุณหภูมิรอบวัน (เจ้าของสั่ง 2026-12-01): ค่อยๆ เพิ่มจากต่ำสุดตอนรุ่งเช้า ไปสูงสุดตอนบ่าย แล้วค่อยๆ ลดลงถึงต่ำสุดของเช้าวันถัดไป — ไม่แกว่งขึ้นลง/ไม่กระโดดตอนเที่ยงคืน
    // ใช้ค่าต่ำสุด/สูงสุด และเวลาของแต่ละวันจากข้อมูลจริง (Open-Meteo) ต่อกันด้วยเส้นโค้งโคไซน์ครึ่งคลื่น (เรียบ ไม่มีแกว่ง); แสงแดดยังใช้ค่าจริงรายชั่วโมง
    const pts = [[P.tx - 24, P.mx], [C.tn, C.mn], [C.tx, C.mx], [24 + N.tn, N.mn]]; let T = C.mn;
    for (let k = 0; k < 3; k++) if (hr >= pts[k][0] && hr < pts[k + 1][0]) { const u = (hr - pts[k][0]) / (pts[k + 1][0] - pts[k][0]); T = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * 0.5 * (1 - Math.cos(Math.PI * u)); break; }
    let ws = 1.8 + 1.4 * Math.max(0, Math.sin(Math.PI * (hr - 8) / 12)), wd = 225; if (wx.ws && wx.wd) { const ra = wx.wd[a] * Math.PI / 180, rb = wx.wd[b] * Math.PI / 180, ux = (wx.ws[a] * Math.sin(ra)) * (1 - f) + (wx.ws[b] * Math.sin(rb)) * f, uz = (wx.ws[a] * Math.cos(ra)) * (1 - f) + (wx.ws[b] * Math.cos(rb)) * f; ws = Math.hypot(ux, uz); wd = (Math.atan2(ux, uz) * 180 / Math.PI + 360) % 360; }
    return { T, sw: (wx.sw[a] || 0) + ((wx.sw[b] || 0) - (wx.sw[a] || 0)) * f, ws, wd, synthetic: false };
  }
  function wxDaily(wx) {   // ต่ำสุดช่วงเช้า (00–11 น.) และสูงสุดช่วงกลางวัน (10–18 น.) ของแต่ละวันในข้อมูล + เวลาที่เกิด (จำกัดช่วงสมเหตุผล)
    if (wx._dm && wx._dm.length === wx.t.length / 24) return wx._dm; const nd = wx.t.length / 24, out = [];
    for (let d = 0; d < nd; d++) { let mn = 1e9, tn = 6, mx = -1e9, tx = 14.5; for (let h = 0; h < 12; h++) { const v = wx.t[d * 24 + h]; if (v < mn) { mn = v; tn = h; } } for (let h = 10; h <= 18; h++) { const v = wx.t[d * 24 + h]; if (v > mx) { mx = v; tx = h; } } out.push({ mn, mx: Math.max(mx, mn + 0.5), tn: clamp(tn, 4, 7), tx: clamp(tx, 12, 16) }); }
    Object.defineProperty(wx, '_dm', { value: out, enumerable: false, configurable: true }); return out;
  }
  const parFromSw = (sw) => sw * 2.0;   // W/ตร.ม. คลื่นสั้น → PAR ประมาณ µmol/ตร.ม./วินาที (≈45% เป็น PAR × 4.57 µmol/J)
  const waterTemp = (airT) => airT - 2;   // กฎของเจ้าของ: อุณหภูมิน้ำ = อุณหภูมิอากาศ − 2 °C (แก้จาก −3 เมื่อ 2026-12-01)
  const P = { PROV, provLatLon, wxUrl, wxParse, wxFetch, wxAt, wxDaily, parFromSw, waterTemp };
  if (typeof module !== 'undefined' && module.exports) module.exports = P; else (root.BioPart = root.BioPart || {})['weather'] = P;
})(typeof window !== 'undefined' ? window : globalThis);
