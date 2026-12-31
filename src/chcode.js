/* ===== Kanal ↔ kod: soldaki listede açık olan parametreler Kod sekmesinde adıyla değişken gibi tanınır =====
   accX      → kanalın verisi (sütun vektörü; silinen örnekler NaN)
   accX_t    → zaman ekseni (s), accX_fs → örnekleme frekansı (Hz)   (bu adda gerçek kanal / değişken yoksa)
   accX_dosya→ aynı ad birden çok dosyada varsa belirli dosyadaki kanal
   Değişkenler yalnız kodda adı geçince yüklenir. Kullanıcının kendi değişkeni her zaman önceliklidir. */
const CHC = {map: null, sent: null, w: null, bytes: 0, note: ''};
const CHC_KW = new Set(['i', 'j', 'e', 'pi', 'ans', 'end', 'for', 'while', 'if', 'else', 'elseif', 'switch', 'case', 'otherwise', 'function', 'return', 'break', 'continue', 'try', 'catch', 'global', 'persistent', 'classdef', 'parfor', 'spmd', 'varargin', 'varargout', 'nargin', 'nargout', 'this']);
const chcTR = {ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'C', Ğ: 'G', İ: 'I', Ö: 'O', Ş: 'S', Ü: 'U'};
// kanal adı → geçerli MATLAB adı ('' = üretilemedi)
function chcId(s) { s = String(s == null ? '' : s); if (/^[A-Za-z]\w*$/.test(s)) return s; s = s.replace(/[çğıöşüÇĞİÖŞÜ]/g, q => chcTR[q]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, ''); return !s ? '' : /^[A-Za-z]/.test(s) ? s : 'x' + s; }
const chcFile = f => f === S.derived ? 'turetilmis' : chcId(String(f.name || '').replace(/\.[A-Za-z0-9]{1,5}$/, ''));
function chcMap() {   // ad → {full: tam adı eşleşenler, short: listedeki kısa adı eşleşenler}; liste yeniden çizilince tazelenir
  if (CHC.map) return CHC.map; const M = new Map(), put = (k, f, c) => { if (!k) return; let e = M.get(k); if (!e) M.set(k, e = {full: [], short: []}); if (!e.full.includes(c) && !e[f].includes(c)) e[f].push(c); };
  for (const f of allFiles()) for (const c of f.channels) { put(chcId(c.name), 'full', c); if (c.rest && c.rest !== c.name) put(chcId(c.rest), 'short', c); } return CHC.map = M;
}
// ad → {c, n: aynı adlı kanal sayısı} | {amb: [kanallar]} | null
function chcFind(id) {
  const e = chcMap().get(id), pick = L => { if (L.length === 1) return {c: L[0], n: 1}; const fs = new Set(L.map(c => c.file)); if (fs.size < L.length) return {amb: L}; const on = L.filter(c => S.plot.axes.some(a => a.traces.some(t => t.ch === c))); return {c: on.length === 1 ? on[0] : L[L.length - 1], n: L.length}; };
  if (e) return pick(e.full.length ? e.full : e.short);
  for (const f of allFiles()) { const q = chcFile(f); if (!q || !id.endsWith('_' + q)) continue; const b = chcMap().get(id.slice(0, -q.length - 1)); if (!b) continue; const L = (b.full.length ? b.full : b.short).filter(c => c.file === f || (f === S.derived && f.channels.includes(c))); if (L.length === 1) return {c: L[0], n: 1}; } return null;
}
const chcBusy = id => CHC_KW.has(id) || !!(MLAB.builtins && MLAB.builtins[id]);
// kanalın koda yazılacak adı: aynı adlı başka kanal varsa dosya adı eklenir, işlev adıyla çakışırsa ch('ad')
function chcName(c) {
  const f = c.file || S.derived, L = [chcId(c.rest || ''), chcId(c.name)].filter((x, i, a) => x && a.indexOf(x) === i); if (c.name !== c.rest) L.reverse();
  for (const id of L) if (!chcBusy(id)) { const r = chcFind(id); if (r && r.c === c && r.n === 1) return id; } for (const id of L) { const a = id + '_' + chcFile(f), r = chcFind(a); if (r && r.c === c) return a; } return `ch('${String(c.name).replace(/'/g, "''")}')`;
}
// yorum ve dizeler ayıklanmış kodda okunan adlar; ilk kez atamayla geçen ad kullanıcının değişkenidir
function chcWords(src) {
  src = src.replace(/%\{[\s\S]*?\n\s*%\}/g, ' ').split('\n').map(l => l.replace(/(^|[\s([{,;=+\-*/^&|~<>:])(?:'(?:[^'\n]|'')*'|"(?:[^"\n]|"")*")/g, "$1''").replace(/[%#].*$/, '')).join('\n'); const fi = src.search(/^\s*function\b/m), own = new Set(), out = new Set(); if (fi >= 0) src = src.slice(0, fi);
  const lhs = new Set(); for (const m of src.matchAll(/(?:^|[;\n,])\s*\[([^\]=]*)\]\s*=(?!=)/g)) lhs.add(m.index); const re = /(?<![\w.'])[A-Za-z]\w*/g; let m; while ((m = re.exec(src))) { const w = m[0]; if (out.has(w) || own.has(w)) continue; const a = src.slice(m.index + w.length, m.index + w.length + 40), b = src.slice(Math.max(0, m.index - 200), m.index); if (/^\s*=(?!=)/.test(a) && /(^|[;\n,]|\bfor\s*\(?)\s*$/.test(b)) { const st = src.slice(m.index + w.length).split(/[;\n]/)[0]; if (new RegExp('\\b' + w + '\\b').test(st)) out.add(w); else own.add(w); } else if (/(^|[;\n])\s*\[[^\]=\n]*$/.test(b) && /^[^\][=\n]*\]\s*=(?!=)/.test(a)) own.add(w); else out.add(w); } return out;
}
const chcHash = d => { const u = new Uint32Array(d.buffer, d.byteOffset, d.length * 2); let h = 2166136261, k = 5381; for (let i = 0; i < u.length; i += 2) { h = Math.imul(h ^ u[i], 16777619); k = Math.imul(k, 33) ^ u[i + 1]; } return d.length + ':' + (h >>> 0).toString(36) + ':' + (k >>> 0).toString(36); };
async function chcData(c) { await ensureLoaded(c); const d = new Float64Array(c.data); if (c.del) for (let i = 0; i < d.length; i++) if (c.del[i]) d[i] = NaN; return d; }
function chcTime(c, n) { const t = new Float64Array(n); for (let i = 0; i < n; i++) t[i] = c.t(i); return t; }
// çalıştırılacak kodda geçen kanallar → [{n: ad, k: önbellek anahtarı, d: veri (işçide yoksa)}]
async function chcGather(code, scripts, libs) {
  CHC.note = ''; const fn = new Set((libs || []).map(l => String(l.name).replace(/^.*[\\/]/, '').replace(/\.m$/i, ''))), W = new Set(), done = new Set(), q = [code]; while (q.length) for (const w of chcWords(q.pop())) { W.add(w); if (scripts && scripts[w] != null && !done.has(w)) { done.add(w); q.push(scripts[w]); } }
  if (CHC.w !== CODE.worker) { CHC.w = CODE.worker; CHC.sent = new Set(); CHC.bytes = 0; } const out = [], notes = [], chs = []; let clr = false;
  for (const w of W) {
    if (chcBusy(w) || fn.has(w) || (scripts && scripts[w] != null)) continue; let r = chcFind(w), kind = 'd'; if (!r) { const z = /^(.+)_(t|fs)$/.exec(w); if (z) { r = chcFind(z[1]); kind = z[2]; } } if (!r) continue;
    if (r.amb) { notes.push(`“${w}” birden çok kanalı karşılıyor (${r.amb.slice(0, 3).map(c => c.name).join(', ')}${r.amb.length > 3 ? ' …' : ''}); tam adını yazın ya da soldan sürükleyin.`); continue; }
    if (r.n > 1 && kind === 'd') notes.push(`“${w}” ${r.n} dosyada var; ${r.c.file ? r.c.file.name : 'türetilmiş kanal'} kullanılıyor. Diğeri için adını soldan sürükleyin.`); const c = r.c; if (!chs.includes(c)) chs.push(c); let d = await chcData(c); if (kind === 't') d = chcTime(c, d.length); else if (kind === 'fs') d = Float64Array.of(c.fs); const k = chcHash(d), e = {n: w, k}; if (!CHC.sent.has(k) || !CODE.worker) { if (CODE.worker && CHC.bytes + d.byteLength > 6e8 && CHC.sent.size) { clr = true; CHC.sent = new Set(); CHC.bytes = 0; for (const o of out) if (!o.d) o.need = true; } e.d = d; if (CODE.worker) { CHC.sent.add(k); CHC.bytes += d.byteLength; } } if (!e.d) e._c = [c, kind]; out.push(e);
  }
  for (const o of out) { if (o.need) { let d = await chcData(o._c[0]); if (o._c[1] === 't') d = chcTime(o._c[0], d.length); else if (o._c[1] === 'fs') d = Float64Array.of(o._c[0].fs); o.d = d; CHC.sent.add(o.k); CHC.bytes += d.byteLength; } delete o._c; delete o.need; } return {vars: out, clr, notes, chs};
}
// işçide (ve işçi yoksa ana iş parçacığında) çalışır: adları temel çalışma alanına koyar; kullanıcının değiştirdiği değişkene dokunmaz
// a.fresh (betik / bölüm çalıştırma): önceki çalıştırmada değiştirilmiş kanal değişkeni kanaldan yeniden okunur; yoksa accX = accX*9.81 satırı her çalıştırmada üst üste uygulanırdı
function chcApply(ML, it, a, cache) { const re = []; if (!a) return re; if (a.clr) cache.clear(); const own = it._chv || (it._chv = new Map()), late = it._chl = a.vars.length ? new Map() : null; for (const q of a.vars) { let m = cache.get(q.k); if (q.d) { m = new ML.M(q.d.length, 1, q.d); cache.set(q.k, m); } if (!m) continue; late.set(q.n, m); const cur = it.base.vars.get(q.n); if (cur === undefined || cur === own.get(q.n) || (a.fresh && own.has(q.n))) { if (cur !== undefined && cur !== own.get(q.n)) re.push(q.n); it.base.vars.set(q.n, m); own.set(q.n, m); } } if (re.length) it.out('Not: ' + re.join(', ') + ' kanaldan yeniden okundu (önceki çalıştırmada değişmişti).\n', 'warn'); return re; }
// “tanımsız” hatası bir kanalı gösteriyorsa neden görünmediğini söyler
function chcHint(msg, fn) { const m = /'([A-Za-z]\w*)' tanımsız/.exec(msg || ''); if (!m) return ''; const r = chcFind(m[1]); if (!r) return ''; return r.amb ? '' : `“${m[1]}” soldaki listede bir kanal; ${fn ? 'işlevlerin içinden görünmez. İşleve argüman olarak verin' : 'bu satırda okunamadı. Betikte doğrudan adıyla kullanın'} ya da ch('${r.c.name}') yazın.`; }
/* --- sürükle-bırak ve menü --- */
const chcText = list => list.map(chcName).join(', ');
const chcDropT = e => { const t = e.target; return t && t.closest && t.closest('#codeEd,#codeCmd') && [...(e.dataTransfer.types || [])].includes('text/matview'); };
function chcInsert(list) {   // imlecin olduğu yere yazar (menü; dokunmatik ekranda sürükleme yok)
  codeBuildView(); switchView('code'); const ed = CHC.last && CHC.last.isConnected ? CHC.last : $('#codeEd'), t = chcText(list); ed.focus(); const s = ed.selectionStart, e2 = ed.selectionEnd; if (!document.execCommand || !document.execCommand('insertText', false, t)) { ed.setRangeText(t, s, e2, 'end'); ed.dispatchEvent(new Event('input', {bubbles: true})); }
}
window.addEventListener('focusin', e => { if (e.target && /^code(Ed|Cmd)$/.test(e.target.id)) CHC.last = e.target; });
