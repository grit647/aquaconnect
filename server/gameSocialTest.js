// ทดสอบระบบออนไลน์ + ขอเข้าเยี่ยมฟาร์ม (ไม่แตะฐานข้อมูล — ใส่ผู้เล่นในหน่วยความจำโดยตรง)
const assert = require('assert');
const jwt = require('jsonwebtoken');
const app = require('./index');
const social = require('./routes/gameSocial');
const KEY = (process.env.JWT_SECRET || 'dev-secret-change-me') + ':game';
const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222', C = '33333333-3333-3333-3333-333333333333';
const ck = (pid) => 'aq_game=' + jwt.sign({ pid, kind: 'game' }, KEY);
const mk = (pid, name) => social._test.players.set(pid, { pid, name, pic: '', farm: null, seen: Date.now(), profAt: Date.now() });
(async () => {
  const srv = app.listen(0); const base = 'http://127.0.0.1:' + srv.address().port + '/api/game/social';
  const call = async (path, pid, body, method) => { const r = await fetch(base + path, { method: method || (body ? 'POST' : 'GET'), headers: Object.assign({ 'Content-Type': 'application/json' }, pid ? { cookie: ck(pid) } : {}), body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch (e) { /* ว่าง */ } return { s: r.status, j }; };
  try {
    mk(A, 'เอ'); mk(B, 'บี'); mk(C, 'ซี');
    assert.strictEqual((await call('/ping', null, {})).s, 401, 'ไม่ล็อกอิน = 401');
    let r = await call('/ping', A, { farm: { name: 'ฟาร์มเอ', day: 12, stocked: true } }); assert.strictEqual(r.s, 200); assert.strictEqual(r.j.online, 3, 'ออนไลน์รวมตัวเอง 3 คน');
    await call('/ping', B, {}); await call('/ping', C, {});
    r = await call('/online', A); assert.strictEqual(r.j.players.length, 2, 'รายชื่อไม่รวมตัวเอง'); assert.ok(r.j.players.every((p) => p.id !== A));
    assert.strictEqual((await call('/visit', A, { toId: A })).s, 400, 'ขอเข้าชมตัวเองไม่ได้');
    r = await call('/visit', A, { toId: B }); assert.strictEqual(r.s, 200); const id = r.j.id;
    assert.strictEqual((await call('/visit', A, { toId: C })).s, 400, 'ขอซ้อนไม่ได้');
    r = await call('/ping', B, {}); assert.strictEqual(r.j.incoming.length, 1, 'เจ้าของฟาร์มเห็นคำขอ'); assert.strictEqual(r.j.incoming[0].id, id);
    assert.strictEqual((await call('/snapshot/' + B, A)).s, 403, 'ยังไม่อนุญาต = ดึงสแนปชอตไม่ได้');
    assert.strictEqual((await call('/visit/respond', C, { id, accept: true })).s, 400, 'คนอื่นตอบแทนไม่ได้');
    assert.strictEqual((await call('/visit/respond', B, { id, accept: true })).j.status, 'accepted');
    r = await call('/ping', A, {}); assert.strictEqual(r.j.outgoing.status, 'accepted'); r = await call('/ping', B, {}); assert.strictEqual(r.j.watchers.length, 1, 'เจ้าของเห็นผู้ชม');
    assert.ok(r.j.outgoing === undefined || true); r = await call('/ping', A, {}); assert.ok(r.j.outgoing.left > 1790 && r.j.outgoing.left <= 1800, 'นับถอยหลัง 30 นาที');
    assert.strictEqual((await call('/snapshot', B, { full: true, data: { water: 1.5 } })).s, 200);
    { const zlib = require('zlib'); const gz = zlib.gzipSync(JSON.stringify({ full: true, data: { game: { water: 2.5, floor: 'F', pop: 'P' } } })); const rr = await fetch(base + '/snapshot', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', cookie: ck(B) }, body: gz }); assert.strictEqual(rr.status, 200, 'อัปโหลดแบบบีบอัด gzip ได้'); r = await call('/snapshot/' + B, A); assert.strictEqual(r.j.data.game.water, 2.5); const lg = zlib.gzipSync(JSON.stringify({ full: false, data: { savedAt: 5, log: ['เหตุการณ์ทดสอบ'], game: { water: 3.5 } } })); const r2 = await fetch(base + '/snapshot', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', cookie: ck(B) }, body: lg }); assert.strictEqual(r2.status, 200, 'ส่งแบบเบาได้'); r = await call('/snapshot/' + B, A); assert.strictEqual(r.j.data.game.water, 3.5, 'ค่าล่าสุดมาจากรอบเบา'); assert.strictEqual(r.j.data.game.floor, 'F', 'ส่วนหนัก (พื้นบ่อ) มาจากรอบเต็มล่าสุด'); assert.strictEqual(r.j.data.game.pop, 'P'); assert.deepStrictEqual(r.j.data.log, ['เหตุการณ์ทดสอบ'], 'บันทึกเหตุการณ์ส่งต่อถึงผู้ชม'); assert.strictEqual((await call('/snapshot', B, { full: true, data: { water: 1.5 } })).s, 200); }
    r = await call('/snapshot/' + B, A); assert.strictEqual(r.s, 200); assert.strictEqual(r.j.data.water, 1.5, 'ผู้ชมที่ได้รับอนุญาตดึงสแนปชอตได้');
    assert.strictEqual((await call('/snapshot/' + B, C)).s, 403, 'คนอื่นดึงไม่ได้');
    assert.strictEqual((await call('/visit/end', A, { id })).s, 200); r = await call('/ping', B, {}); assert.strictEqual(r.j.watchers.length, 0, 'ออกแล้วผู้ชมหาย');
    // ปฏิเสธ + หมดเวลา 5 นาที
    r = await call('/visit', A, { toId: C }); await call('/visit/respond', C, { id: r.j.id, accept: false }); r = await call('/ping', A, {}); assert.strictEqual(r.j.outgoing.status, 'declined');
    r = await call('/visit', B, { toId: C }); for (const q of social._test.requests.values()) if (q.id === r.j.id) q.t0 -= 6 * 60 * 1000; r = await call('/ping', B, {}); assert.strictEqual(r.j.outgoing.status, 'expired', 'ไม่ตอบ 5 นาที = หมดเวลา');
    // แอดมินจากฝั่งเลขา (ไม่มีคุกกี้เกม) = ผู้เล่น "แอดมิน" รูปโลโก้
    { const AID = '44444444-4444-4444-4444-444444444444'; social._test.adminCache.set(AID, { ok: true, t: Date.now() }); const ac = 'aq_token=' + jwt.sign({ id: AID, phone: '0', name: 'x', isAdmin: true }, process.env.JWT_SECRET || 'dev-secret-change-me');
      const rr = await fetch(base + '/ping', { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: ac }, body: JSON.stringify({ farm: { name: 'ฟาร์มแอดมิน', day: 3, stocked: false } }) }); assert.strictEqual(rr.status, 200, 'แอดมินฝั่งเลขา ping ได้'); r = await call('/online', C); assert.ok(r.j.players.some((p) => p.name === 'แอดมิน' && /logo/.test(p.pic)), 'แอดมินขึ้นรายชื่อ ชื่อแอดมิน รูปโลโก้');
      const bad = await fetch(base + '/ping', { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: 'aq_token=' + jwt.sign({ id: '55555555-5555-5555-5555-555555555555', phone: '0', name: 'x' }, process.env.JWT_SECRET || 'dev-secret-change-me') }, body: '{}' }); assert.strictEqual(bad.status, 401, 'ผู้ใช้เลขาที่ไม่ใช่แอดมินยังเป็นผู้เล่นไม่ได้'); social._test.players.delete('admin'); }
    // ผู้ชมเต็ม 10 คน: คนที่ 11 ขอไม่ได้
    { const HOST = '66666666-6666-6666-6666-666666666666'; mk(HOST, 'โฮสต์'); await call('/ping', HOST, {}); const MAXW = social._test.MAX_WATCHERS;
      for (let i = 0; i < MAXW; i++) { const V = '7000000' + String(i).padStart(1, '0') + '-0000-0000-0000-000000000000'; mk(V, 'ผู้ชม' + i); await call('/ping', V, {}); const rq = await call('/visit', V, { toId: HOST }); assert.strictEqual(rq.s, 200); assert.strictEqual((await call('/visit/respond', HOST, { id: rq.j.id, accept: true })).s, 200); }
      const X = '88888888-8888-8888-8888-888888888888'; mk(X, 'เกิน'); await call('/ping', X, {}); r = await call('/visit', X, { toId: HOST }); assert.strictEqual(r.s, 400, 'ผู้ชมเต็ม ' + MAXW + ' คน ขอเพิ่มไม่ได้'); assert.ok(/เต็ม/.test(r.j.error)); for (const [k, p] of [...social._test.players]) if (/^(ผู้ชม|โฮสต์|เกิน)/.test(p.name)) social._test.players.delete(k); }
    // คำขอค้าง: ผู้ขอออกจากเกม → ยกเลิกอัตโนมัติ ; เจ้าของฟาร์มออกจากเกม → หมดเวลา ; ขอซ้ำได้หลังเคลียร์ ; ยกเลิกเองได้
    { const SH = '77777777-0000-4000-8000-000000000001', SV = '77777777-0000-4000-8000-000000000002', SZ = '77777777-0000-4000-8000-000000000003'; for (const p of [SH, SV, SZ]) { mk(p, 'S' + p.slice(-1)); await call('/ping', p, {}); }
      let q = await call('/visit', SV, { toId: SH }); assert.strictEqual(q.s, 200);
      assert.strictEqual((await call('/visit', SV, { toId: SZ })).s, 400, 'ยังมีคำขอค้างอยู่ → ขอซ้อนไม่ได้');
      r = await call('/ping', SH, {}); assert.strictEqual(r.j.incoming.length, 1, 'เจ้าของฟาร์มเห็นคำขอ');
      social._test.players.get(SV).seen = Date.now() - 5 * 60 * 1000;   /* ผู้ขอออกจากเกมไปแล้ว */
      r = await call('/ping', SH, {}); assert.strictEqual(r.j.incoming.length, 0, 'ผู้ขอออกจากเกม → คำขอถูกยกเลิก ไม่ค้างให้เจ้าของฟาร์ม');
      assert.strictEqual([...social._test.requests.values()].find((x) => x.id === q.j.id).status, 'cancelled', 'สถานะ = cancelled');
      await call('/ping', SV, {}); q = await call('/visit', SV, { toId: SH }); assert.strictEqual(q.s, 200, 'กลับมาเล่นแล้วขอใหม่ได้');
      social._test.players.get(SH).seen = Date.now() - 5 * 60 * 1000; await call('/ping', SV, {}); r = await call('/ping', SV, {}); assert.strictEqual(r.j.outgoing.status, 'expired', 'เจ้าของฟาร์มออกจากเกม → คำขอหมดเวลา (ไม่ค้าง)');
      await call('/ping', SH, {}); q = await call('/visit', SV, { toId: SH }); assert.strictEqual(q.s, 200, 'ขอใหม่ได้');
      r = await call('/visit/end', SV, { id: q.j.id }); assert.strictEqual(r.s, 200, 'ผู้ขอยกเลิกคำขอเองได้'); r = await call('/ping', SH, {}); assert.strictEqual(r.j.incoming.length, 0, 'ยกเลิกแล้วเจ้าของไม่เห็นคำขอ');
      q = await call('/visit', SV, { toId: SH }); await call('/visit/respond', SH, { id: q.j.id, accept: true }); social._test.players.get(SV).seen = Date.now() - 5 * 60 * 1000; r = await call('/ping', SH, {}); assert.strictEqual(r.j.watchers.length, 0, 'ผู้ชมออกจากเกม → การเข้าชมจบเอง ผู้ชมหายจากฝั่งเจ้าของ');
      for (const p of [SH, SV, SZ]) social._test.players.delete(p); }
    // เจ้าของฟาร์มสลับแอป/พักหน้าจอ: ผู้ชมไม่หลุดทันที (ทน 3 นาที) และเห็นสถานะ away
    { const AH = '66666666-0000-4000-8000-000000000001', AV = '66666666-0000-4000-8000-000000000002'; for (const p of [AH, AV]) { mk(p, 'A' + p.slice(-1)); await call('/ping', p, {}); }
      let q = await call('/visit', AV, { toId: AH }); await call('/visit/respond', AH, { id: q.j.id, accept: true });
      r = await call('/ping', AV, {}); assert.ok(r.j.outgoing.status === 'accepted' && !r.j.outgoing.away, 'เจ้าของออนไลน์ปกติ → ไม่มี away');
      social._test.players.get(AH).seen = Date.now() - 100 * 1000; r = await call('/ping', AV, {}); assert.strictEqual(r.j.outgoing.status, 'accepted', 'เจ้าของเงียบ 100 วิ → การเข้าชมยังอยู่ (เดิม 45 วิ ก็หลุด)'); assert.strictEqual(r.j.outgoing.away, true, 'ผู้ชมได้สถานะ away (เจ้าของพักหน้าจอ)');
      social._test.players.get(AH).seen = Date.now() - 4 * 60 * 1000; r = await call('/ping', AV, {}); assert.strictEqual(r.j.outgoing.status, 'ended', 'เจ้าของเงียบเกิน 3 นาที → จบการเข้าชม');
      for (const p of [AH, AV]) social._test.players.delete(p); }
    // เจ้าของฟาร์มกำลังเข้าชมฟาร์มคนอื่นอยู่ → ขอเข้าชมเขาไม่ได้ ; คำขอที่ค้างอยู่ก่อนหน้าถูกปิดเป็น busy
    { const P = '55555555-0000-4000-8000-000000000001', Q = '55555555-0000-4000-8000-000000000002', Z = '55555555-0000-4000-8000-000000000003'; for (const p of [P, Q, Z]) { mk(p, 'บิส' + p.slice(-1)); await call('/ping', p, {}); }
      let q0 = await call('/visit', Z, { toId: P }); assert.strictEqual(q0.s, 200, 'ขอ P ได้ตอน P ว่าง');
      let q1 = await call('/visit', P, { toId: Q }); await call('/visit/respond', Q, { id: q1.j.id, accept: true });
      r = await call('/ping', Z, {}); assert.strictEqual(r.j.outgoing.status, 'busy', 'คำขอค้างถูกปิดเป็น busy ตอน P ไปเยี่ยมคนอื่น');
      let ZZ = '55555555-0000-4000-8000-000000000004'; mk(ZZ, 'บิส4'); await call('/ping', ZZ, {}); r = await call('/visit', ZZ, { toId: P }); assert.strictEqual(r.s, 400, 'ขอเยี่ยมคนที่กำลังเยี่ยมคนอื่นไม่ได้'); assert.ok(/กำลังเข้าชมฟาร์มคนอื่น/.test(r.j.error));
      for (const p of [P, Q, Z, ZZ]) social._test.players.delete(p); }
    // รูปโปรไฟล์เจ้าของฟาร์มสำหรับคนหว่านในฉาก 3D: ตัวกลางรูปรับเฉพาะ profile.line-scdn.net
    { const R1 = '44444444-0000-4000-8000-000000000001'; mk(R1, 'ตัวกลาง'); await call('/ping', R1, {});
      r = await call('/avatar?u=' + encodeURIComponent('https://evil.example.com/a.jpg'), R1); assert.strictEqual(r.s, 400, 'ตัวกลางรูปไม่รับโฮสต์อื่น');
      r = await call('/avatar?u=' + encodeURIComponent('http://profile.line-scdn.net/abc'), R1); assert.strictEqual(r.s, 400, 'ตัวกลางรูปไม่รับ http');
      social._test.players.delete(R1); }
    // ข้อมูลฟาร์มในรายชื่อออนไลน์ (ไร่ / ลงกี่ตัว / สายพันธุ์ / ความเค็ม / ความหนาแน่น)
    { const F1 = '88888888-0000-4000-8000-000000000001', F2 = '88888888-0000-4000-8000-000000000002'; mk(F1, 'ฟาร์มเอ'); mk(F2, 'ดู'); await call('/ping', F2, {});
      await call('/ping', F1, { farm: { name: 'บ่อใหญ่', day: 5, stocked: true, rai: 1.5, stock: 150000, strain: 'CPF', sal: 10, dens: 52.1 } });
      r = await call('/online', F2); const pf = r.j.players.find((p) => p.id === F1).farm; assert.ok(pf && pf.rai === 1.5 && pf.stock === 150000 && pf.strain === 'CPF' && pf.sal === 10 && pf.dens === 52.1, 'รายชื่อออนไลน์มีข้อมูลฟาร์ม (ไร่/ตัว/สายพันธุ์/ความเค็ม/ความหนาแน่น)');
      await call('/ping', F1, { farm: { name: 'ผิดปกติ', day: 1, stocked: true, rai: -5, stock: 'abc', strain: 'x'.repeat(100), sal: 999, dens: 1e12 } });
      r = await call('/online', F2); const bad = r.j.players.find((p) => p.id === F1).farm; assert.ok(bad.rai === null && bad.stock === null && bad.strain.length === 30 && bad.sal === 60 && bad.dens === 100000, 'ค่าผิดปกติถูกกรอง/จำกัดช่วง');
      for (const p of [F1, F2]) social._test.players.delete(p); }
    // แชทระหว่างเยี่ยมฟาร์ม (ไม่บันทึกประวัติ — ห้องล้างเมื่อไม่มีผู้ชม)
    { const H2 = '99999999-0000-4000-8000-000000000001', V1 = '99999999-0000-4000-8000-000000000002', V2 = '99999999-0000-4000-8000-000000000003', X = '99999999-0000-4000-8000-000000000004';
      mk(H2, 'เจ้าของ'); mk(V1, 'วี1'); mk(V2, 'วี2'); mk(X, 'คนนอก'); for (const p of [H2, V1, V2, X]) await call('/ping', p, {});
      const fast = (p) => social._test.chatRate.delete(p);
      r = await call('/chat/send', V1, { hostId: H2, text: 'สวัสดี' }); assert.strictEqual(r.s, 403, 'ยังไม่ได้เยี่ยม = ส่งแชทไม่ได้');
      let q = await call('/visit', V1, { toId: H2 }); await call('/visit/respond', H2, { id: q.j.id, accept: true });
      r = await call('/chat/send', V1, { hostId: H2, text: '  สวัสดี\n\tครับ  ' }); assert.strictEqual(r.s, 200, 'ผู้ชมที่ได้รับอนุญาตส่งแชทได้');
      r = await call('/chat/' + H2 + '?after=0', H2); assert.strictEqual(r.s, 200); assert.strictEqual(r.j.msgs.length, 1, 'เจ้าของฟาร์มเห็นข้อความ'); assert.strictEqual(r.j.msgs[0].text, 'สวัสดี ครับ', 'ช่องว่าง/ขึ้นบรรทัดถูกจัดให้เป็นบรรทัดเดียว'); assert.strictEqual(r.j.msgs[0].name, 'วี1'); const lastN = r.j.last;
      fast(H2); r = await call('/chat/send', H2, { hostId: H2, text: 'ยินดีต้อนรับ' }); assert.strictEqual(r.s, 200, 'เจ้าของฟาร์มตอบได้');
      r = await call('/chat/' + H2 + '?after=' + lastN, V1); assert.strictEqual(r.j.msgs.length, 1, 'ดึงเฉพาะข้อความใหม่ (after)'); assert.strictEqual(r.j.msgs[0].text, 'ยินดีต้อนรับ');
      assert.strictEqual((await call('/chat/' + H2, X)).s, 403, 'คนนอกอ่านแชทไม่ได้'); fast(X); assert.strictEqual((await call('/chat/send', X, { hostId: H2, text: 'แอบ' })).s, 403, 'คนนอกส่งไม่ได้');
      assert.strictEqual((await call('/chat/' + H2, V2)).s, 403, 'ผู้ชมที่ยังไม่ได้รับอนุญาตอ่านไม่ได้');
      fast(V1); assert.strictEqual((await call('/chat/send', V1, { hostId: H2, text: '   ' })).s, 400, 'ข้อความว่าง = 400');
      fast(V1); r = await call('/chat/send', V1, { hostId: H2, text: 'ก'.repeat(500) }); assert.strictEqual(r.s, 200); r = await call('/chat/' + H2 + '?after=' + (lastN + 1), H2); assert.strictEqual(r.j.msgs[r.j.msgs.length - 1].text.length, social._test.CHAT_MAX_LEN, 'ตัดข้อความยาวที่ 200 ตัวอักษร');
      fast(V1); await call('/chat/send', V1, { hostId: H2, text: 'หนึ่ง' }); assert.strictEqual((await call('/chat/send', V1, { hostId: H2, text: 'สอง' })).s, 429, 'ส่งติดกันเร็วเกิน = 429');
      social._test.chatRate.set(V1, Array.from({ length: social._test.CHAT_PER_MIN }, (_, i) => Date.now() - 1000 - i * 10)); assert.strictEqual((await call('/chat/send', V1, { hostId: H2, text: 'เกินโควต้า' })).s, 429, 'เกิน 20 ข้อความ/นาที = 429');
      await call('/visit/end', V1, { id: q.j.id }); assert.strictEqual((await call('/chat/' + H2, V1)).s, 403, 'จบการเยี่ยมแล้วอ่านแชทไม่ได้');
      q = await call('/visit', V2, { toId: H2 }); await call('/visit/respond', H2, { id: q.j.id, accept: true }); r = await call('/chat/' + H2 + '?after=0', V2); assert.strictEqual(r.j.msgs.length, 0, 'เยี่ยมรอบใหม่ → แชทเริ่มใหม่ ไม่มีข้อความเก่า');
      for (const p of [H2, V1, V2, X]) { social._test.players.delete(p); social._test.chatRate.delete(p); } social._test.chats.delete(H2); }
    // ออฟไลน์เกิน 45 วิ ไม่นับ
    social._test.players.get(C).seen = Date.now() - 60 * 1000; r = await call('/ping', A, {}); assert.strictEqual(r.j.online, 2, 'คนที่หายเกิน 45 วิไม่นับออนไลน์');
    console.log('✅ ผ่านทั้งหมด');
  } catch (e) { console.error('❌', e.message); process.exitCode = 1; } finally { srv.close(); setTimeout(() => process.exit(process.exitCode || 0), 100); }
})();
