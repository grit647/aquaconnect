/* ดึง "ท่อนข้อความ" ตามที่จะขึ้นบนจอ: ต่อสตริง a+x+b เป็น a{}b, ${..} เป็น {}, ตัดแท็ก HTML, แยกบรรทัด */
const fs = require('fs'); const th = /[\u0e01-\u0e5b]/;
const files = ['sim.js','coach.js','stickers.js','splash.js','survey.js','rec-ui.js','rec.js','music.js','intro.js','pin.js','cloudsave.js','shrimp.js','pond3d.js','bio.js','clicksound.js','crashlog.js'];
function tokens(s) { const T = []; let i = 0; const reOK = () => { const p = T[T.length-1]; return !p || (p.t === 'p' && !/[)\]}]/.test(p.v)) || (p.t === 'w' && /^(return|typeof|case)$/.test(p.v)); };
  while (i < s.length) { const c = s[i], d = s[i+1];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && d === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const e = s.indexOf('*/', i+2); i = e < 0 ? s.length : e+2; continue; }
    if (c === '/' && reOK()) { let j = i+1, cls = false; while (j < s.length && s[j] !== '\n') { if (s[j] === '\\') j += 2; else { if (s[j] === '[') cls = true; else if (s[j] === ']') cls = false; else if (s[j] === '/' && !cls) break; j++; } } i = j+1; while (/[a-z]/.test(s[i])) i++; T.push({ t: 'w', v: 're' }); continue; }
    if (c === '"' || c === "'") { let j = i+1, v = ''; while (j < s.length && s[j] !== c) { if (s[j] === '\\') { const n = s[j+1]; v += n === 'n' ? '\n' : n === 'u' ? String.fromCharCode(parseInt(s.substr(j+2,4),16)) : n; j += n === 'u' ? 6 : 2; } else v += s[j++]; } T.push({ t: 's', v }); i = j+1; continue; }
    if (c === '`') { let j = i+1, v = '', inner = []; while (j < s.length && s[j] !== '`') { if (s[j] === '\\') { v += s[j+1] === 'n' ? '\n' : s[j+1]; j += 2; } else if (s[j] === '$' && s[j+1] === '{') { let k = j+2, dep = 1, q = ''; while (k < s.length && dep) { const x = s[k]; if (q) { if (x === '\\') k++; else if (x === q) q = ''; } else if (x === '"' || x === "'" || x === '`') q = x; else if (x === '{') dep++; else if (x === '}') dep--; k++; } inner.push(s.slice(j+2, k-1)); v += '{}'; j = k; } else v += s[j++]; } T.push({ t: 's', v, inner }); i = j+1; continue; }
    if (/[A-Za-z_$0-9\u0E00-\u0E7F]/.test(c)) { let j = i+1; while (j < s.length && /[A-Za-z_$0-9.\u0E00-\u0E7F]/.test(s[j])) j++; T.push({ t: 'w', v: s.slice(i,j) }); i = j; continue; }
    if (c === '+' && (d === '+' || d === '=')) { T.push({ t: 'p', v: c+d }); i += 2; continue; }
    T.push({ t: 'p', v: c }); i++; }
  return T; }
const OPEN = '([{', CLOSE = ')]}';
function chains(T, out) { const used = new Set();
  for (let i = 0; i < T.length; i++) { if (T[i].t !== 's' || used.has(i)) continue;
    let text = '';
    /* ส่วนหน้า: มีนิพจน์ + นำหน้า */
    if (T[i-1] && T[i-1].v === '+') text = '{}';
    let k = i;
    for (;;) { const tk = T[k]; if (tk && tk.t === 's' && (!T[k+1] || T[k+1].v !== '.')) { text += tk.v; used.add(k); k++; }
      else { let dep = 0, n = 0; while (k < T.length) { const v = T[k].t === 'p' ? T[k].v : ''; if (v && OPEN.includes(v)) dep++; else if (v && CLOSE.includes(v)) { if (!dep) break; dep--; } else if (!dep && (v === '+' || v === ',' || v === ';' || v === ':' || v === '?' || v === '=' || v === '|' || v === '&')) break; k++; n++; } if (n) text += '{}'; }
      if (T[k] && T[k].v === '+') { k++; continue; } break; }
    out.push(text); }
  for (const t of T) if (t.inner) for (const e of t.inner) chains(tokens(e), out); }
const norm = (x) => x.replace(/\s+/g, ' ').trim();
function pieces(raw, add) { const attrs = [...raw.matchAll(/(?:title|placeholder|aria-label|alt)="([^"]*)"/g)].map((m) => m[1]);
  for (const part of [...raw.replace(/<[^<>]*>/g, '\n').split('\n'), ...attrs]) { let p = norm(part.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')); p = p.replace(/^(\{\})+$/, ''); if (th.test(p)) add(p); } }
const seen = new Map();
for (const f of files) { const out = []; chains(tokens(fs.readFileSync(__dirname + '/../public/' + f, 'utf8')), out); for (const x of out) pieces(x, (p) => { if (!seen.has(p)) seen.set(p, f); }); }
const html = fs.readFileSync(__dirname + '/../public/sim.html','utf8').replace(/<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g,'');
pieces(html, (p) => { if (!seen.has(p)) seen.set(p, 'sim.html'); });
const list = [...seen].map(([th, f]) => ({ th, f }));
fs.writeFileSync(process.argv[2] || 'seg.json', JSON.stringify(list));
const by = {}; for (const x of list) by[x.f] = (by[x.f] || 0) + 1; console.log(by, list.length, list.map((x) => x.th).join('').length, 'withVar', list.filter((x) => x.th.includes('{}')).length);
console.log(list.filter((_, i) => i % 97 === 0).map((x) => x.th).join('\n'));
