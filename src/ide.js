/* ===== Kod sekmesi IDE katmanı: hata ayıklayıcı, değişken düzenleyici, komut penceresi, anahat, dosyalarda ara,
   yeniden adlandırma, imza ipucu, yardım, profil ===== */
const IDE = {bps: new Map(), onErr: false, pause: null, cbs: new Map(), vid: 0, cmdin: null, step: false, prof: false, sig: null, tip: null};
const closeModal = () => $('#modal').classList.add('hidden');
const IDE_BP_KEY = 'mv.code.bps', IDE_HIST_KEY = 'mv.code.hist';
try { const o = JSON.parse(localStorage.getItem(IDE_BP_KEY) || '{}'); for (const f in o) IDE.bps.set(f, o[f]); } catch (_) {}
const ideSaveBps = () => { try { localStorage.setItem(IDE_BP_KEY, JSON.stringify(Object.fromEntries(IDE.bps))); } catch (_) {} };
const ideCanDbg = () => typeof SharedArrayBuffer === 'function';
const ideKey = n => String(n || '').toLowerCase();
const ideBps = n => IDE.bps.get(ideKey(n)) || [];
const ideBpsObj = () => { const o = {}; for (const [f, l] of IDE.bps) { const a = l.filter(b => !b.off); if (a.length) o[f] = a; } return o; };
function ideBpsChanged() { ideSaveBps(); CED.gutSig = ''; codeRefreshEd(); ideDbgMenuSync(); if (CODE.running && CODE.sab && !IDE.pause) Atomics.add(CODE.sab.ctl, 3, 1); }
// kesme noktası yalnız deyim bulunan satıra konur (boş / yorum satırında sonraki deyime kayar)
function ideStmtLines(text) { if (IDE._sl && IDE._sl.t === text) return IDE._sl.s; const s = new Set(); try { const ast = codeMainLib().parse(text), seen = new Set(); const w = n => { if (!n || typeof n !== 'object' || seen.has(n)) return; seen.add(n); if (Array.isArray(n)) { n.forEach(w); return; } if (n instanceof Map) { n.forEach(w); return; } for (const k of ['body', 'other', 'cb', 'cases', 'clauses', 'conds', 'branches', 'funcs', 'classes', 'methods', 'nested']) if (n[k]) w(n[k]); }; const st = b => { if (!Array.isArray(b)) return; for (const x of b) { if (x && x.line) s.add(x.line); if (x && typeof x === 'object') for (const k in x) if (Array.isArray(x[k])) deep(x[k]); else if (x[k] && typeof x[k] === 'object' && k === 'body') deep([x[k]]); } }, deep = a => { for (const x of a) { if (Array.isArray(x)) { deep(x); continue; } if (x && typeof x === 'object') { if (x.body && Array.isArray(x.body)) st(x.body); if (x.t && x.line && /^(assign|expr|if|for|while|switch|try|return|break|continue|global|persistent|do|spmd)$/.test(x.t)) s.add(x.line); for (const k in x) if (Array.isArray(x[k]) && k !== 'args') deep(x[k]); } } }; st(ast.body); for (const f of ast.funcs || []) st(f.body); for (const c of ast.classes || []) for (const f of c.methods || []) st(f.body); } catch (_) { text.split('\n').forEach((l, i) => { if (/^\s*[^%\s]/.test(l)) s.add(i + 1); }); } IDE._sl = {t: text, s}; return s; }
function ideToggleBp(line, cond) {
  const d = codeDoc(); if (!d) return; const k = ideKey(d.name); let l = IDE.bps.get(k) || []; const ex = l.find(b => b.line === line);
  if (ex && cond === undefined) l = l.filter(b => b !== ex); else if (ex) ex.cond = cond || ''; else { const S0 = ideStmtLines($('#codeEd').value), n = $('#codeEd').value.split('\n').length; let q = line; while (q <= n && !S0.has(q)) q++; if (q > n) return toast('Bu satırdan sonra çalıştırılabilir deyim yok'); if (l.some(b => b.line === q)) return; l = [...l, {line: q, cond: cond || ''}]; if (!ideCanDbg() && !IDE.warned) { IDE.warned = 1; toast("Kesme noktaları MATView.exe'de çalışır; tarayıcıda açılan sayfada duraklatma desteklenmiyor", 7000); } }
  if (l.length) IDE.bps.set(k, l.sort((a, b) => a.line - b.line)); else IDE.bps.delete(k); ideBpsChanged();
}
function ideBpMenu(line, x, y) {
  const b = ideBps(codeDoc().name).find(q => q.line === line), it = [];
  it.push({t: b ? 'Kesme noktasını kaldır' : 'Kesme noktası koy', fn: () => ideToggleBp(line)}, {t: b && b.cond ? 'Koşulu değiştir…' : 'Koşullu kesme noktası…', fn: () => { const inp = h('input', {type: 'text', value: b ? b.cond : '', placeholder: 'ör. i > 100 && isnan(x(i))', style: 'width:100%'}); modal('Koşullu kesme noktası — satır ' + line, h('div', null, inp, h('div', {class: 'note'}, 'Koşul doğru olduğunda durur. Satırdaki değişkenler kullanılabilir.')), [{t: 'Tamam', primary: true, fn: () => ideToggleBp(line, inp.value.trim())}, {t: 'Vazgeç'}]); setTimeout(() => inp.focus(), 50); }});
  if (b) it.push({t: b.off ? 'Etkinleştir' : 'Devre dışı bırak', fn: () => { b.off = !b.off; ideBpsChanged(); }}); it.push('-', {t: 'Bu dosyadakileri sil', fn: () => { IDE.bps.delete(ideKey(codeDoc().name)); ideBpsChanged(); }}, {t: 'Tümünü sil', fn: () => { IDE.bps.clear(); ideBpsChanged(); }});
  for (const q of it) if (q !== '-') q.noic = true; ctxMenu(x, y, it);
}
/* ---- duraklama ---- */
function ideReply(o) { guiReply({v: Object.assign({bps: ideBpsObj(), onErr: IDE.onErr}, o)}); }
async function ideRpc(p) {
  if (p.k === 'var') { const cb = IDE.varCb; IDE.varCb = null; if (cb) cb(p.v); return; } if (p.k === 'noop') return;
  const first = !IDE.pause; IDE.pause = p.st; const st = p.st, F = st.frames[st.fr]; CODE.ws = st.vars; codeRenderWs(); ideDbgBar();
  const c = $('#codeCmd'); if (c) { c.disabled = false; c.placeholder = 'Duraklatıldı: bu işlevin değişkenleriyle komut yazabilirsiniz'; } const pr = $('#codeCon .cmdrow span'); if (pr) pr.textContent = 'K>>';
  if (first || p.k === 'pause') { if (st.why === 'err') codeOut('Hata: ' + st.err + '\n', 'err'); if (st.why !== 'step') codeOut(`${st.why === 'bp' ? 'Kesme noktası' : st.why === 'err' ? 'Hatada duruldu' : st.why === 'kb' ? 'keyboard' : 'Duraklatıldı'}: ${F.file} satır ${F.line}\n`, 'warn'); await ideShow(F.file, F.line); if (c && S.view !== 'code') switchView('code'); }
  ideMarkLine(); if (IDE.watch) ideVarRefresh();
}
// duraklarken işçiye komut (yanıt ideRpc ile gelir)
function ideCmd(o) { if (!IDE.pause || IDE.busyCmd) return false; if (['cont', 'over', 'in', 'out', 'quit'].includes(o.c)) { IDE.pause = null; ideDbgBar(); ideMarkLine(); const c = $('#codeCmd'); if (c) { c.disabled = true; c.placeholder = ''; } const pr = $('#codeCon .cmdrow span'); if (pr) pr.textContent = '>>'; } ideReply(o); return true; }
async function ideShow(file, line) {
  let i = CODE.docs.findIndex(d => ideKey(d.name) === ideKey(String(file).replace(/^.*[\\/]/, '')));
  if (i < 0 && typeof wspMIndex === 'function') { try { const it = (await wspMIndex() || new Map()).get(ideKey(file).replace(/^.*[\\/]/, '').replace(/\.m$/, '')); if (it) { const t = await wspText(it); codeStoreCur(); CODE.docs.push({id: CODE_DOC_SEQ++, name: it.name, text: t.replace(/\r\n?/g, '\n'), dirty: false}); i = CODE.docs.length - 1; } } catch (_) {} }
  if (i < 0) return; if (i !== CODE.cur) { codeStoreCur(); CODE.cur = i; codeShowDoc(); await new Promise(r => setTimeout(r, 30)); }
  const ed = $('#codeEd'), lh = parseFloat(getComputedStyle(ed).lineHeight) || 19, y = (line - 1) * lh; if (y < ed.scrollTop + lh || y > ed.scrollTop + ed.clientHeight - 3 * lh) ed.scrollTop = Math.max(0, y - ed.clientHeight / 2); codeRefreshEd();
}
function ideMarkLine() {
  const ed = $('#codeEd'); if (!ed) return; const area = ed.parentElement; let bar = area.querySelector('.code-dbgl'); const P = IDE.pause, F = P && P.frames[P.fr], on = F && codeDoc() && ideKey(codeDoc().name) === ideKey(F.file);
  if (!on) { if (bar) bar.remove(); return; } if (!bar) { bar = h('div', {class: 'code-dbgl', 'aria-hidden': 'true'}); area.insertBefore(bar, area.firstChild); }
  const cs = getComputedStyle(ed), lh = parseFloat(cs.lineHeight) || 19, pt = parseFloat(cs.paddingTop) || 6; bar.style.top = (pt + (F.line - 1) * lh - ed.scrollTop) + 'px'; bar.style.height = lh + 'px'; bar.classList.toggle('err', P.why === 'err' && P.fr === 0);
}
function ideDbgBar() {
  const box = $('#codeDbg'); if (!box) return; const P = IDE.pause; box.classList.toggle('hidden', !P); if (!P) { box.replaceChildren(); return; }
  const B0 = (t, c, tip) => h('button', {class: 'noic', title: tip, onclick: () => ideCmd({c})}, t);
  box.replaceChildren(h('b', null, 'Duraklatıldı'), B0('Devam (F5)', 'cont', 'Sonraki kesme noktasına kadar çalıştır'), B0('Adım (F10)', 'over', 'Sonraki satır'), B0('İçine gir (F11)', 'in', 'Çağrılan işlevin içine gir'), B0('Dışına çık (Shift+F11)', 'out', 'Bu işlevden çıkana kadar çalıştır'), B0('Bitir (Shift+F5)', 'quit', 'Hata ayıklamayı durdur; çalışma alanı korunur'),
    h('span', {class: 'sp'}), h('label', null, 'Çağrı yığını '), h('select', {id: 'codeStack', title: 'Seçilen işlevin değişkenleri gösterilir', onchange: async e => { const i = +e.target.value; IDE.pause.fr = i; const F = IDE.pause.frames[i]; ideCmd({c: 'frame', i}); await ideShow(F.file, F.line); ideMarkLine(); }}, P.frames.map((f, i) => h('option', {value: i, selected: i === P.fr}, `${f.name} — ${f.file}:${f.line}`))));
}
function ideDbgMenu(e) {
  const r = e.target.getBoundingClientRect(), n = [...IDE.bps.values()].reduce((s, l) => s + l.length, 0), on = ideCanDbg(), it = [
    {t: 'Adım adım başlat (F10)', fn: () => { IDE.step = true; codeRun('all'); }}, {t: 'Duraklat', fn: idePauseReq}, '-', {t: (IDE.onErr ? '✓ ' : '') + 'Hatada dur', fn: () => { IDE.onErr = !IDE.onErr; if (CODE.running && CODE.sab && !IDE.pause) Atomics.add(CODE.sab.ctl, 3, 1); toast(IDE.onErr ? 'Hata oluşunca kod o satırda duraklatılacak' : 'Hatada durma kapatıldı'); }}, {t: `Kesme noktaları (${n})…`, fn: ideBpList}, {t: 'Tüm kesme noktalarını sil', fn: () => { IDE.bps.clear(); ideBpsChanged(); }}, '-', {t: 'Profil çıkararak çalıştır', fn: () => { IDE.prof = true; codeRun('all'); }}];
  if (!on) it.unshift({t: "Hata ayıklama MATView.exe'de kullanılabilir", fn: () => {}}); for (const q of it) if (q !== '-') q.noic = true; ctxMenu(r.left, r.bottom + 2, it);
}
function ideDbgMenuSync() {}
function idePauseReq() { if (!CODE.running) return toast('Çalışan kod yok'); if (!CODE.sab) return toast("Duraklatma MATView.exe'de kullanılabilir"); Atomics.store(CODE.sab.ctl, 2, 1); }
function ideBpList() { const l = []; for (const [f, b] of IDE.bps) for (const q of b) l.push([f, q]); modal('Kesme noktaları', l.length ? h('div', {class: 'idelist'}, l.map(([f, q]) => h('div', {class: 'idei', onclick: () => { const i = CODE.docs.findIndex(d => ideKey(d.name) === f); if (i >= 0) { codeGotoLine(i, q.line); CODE.errLine = codeDoc().errLine = 0; codeRefreshEd(); } }}, h('b', null, f + ':' + q.line), q.cond ? h('code', null, '  ' + q.cond) : null, q.off ? h('span', {class: 'muted'}, '  (devre dışı)') : null))) : h('div', {class: 'note'}, 'Kesme noktası yok. Satır numarasına tıklayarak ekleyin; sağ tıkla koşul verin.'), [{t: 'Kapat'}]); }
/* ---- gutter: kesme noktası işaretleri ---- */
(function () {
  const r0 = codeRefreshEd; codeRefreshEd = function () {
    r0(); const ed = $('#codeEd'), gut = $('#codeGut'), d = codeDoc(); if (!ed || !gut || !d) return; const area = gut.parentElement; let L = area.querySelector('.code-bps'); if (!L) { L = h('div', {class: 'code-bps', 'aria-hidden': 'true'}); area.append(L); }
    const l = ideBps(d.name), cs = getComputedStyle(ed), lh = parseFloat(cs.lineHeight) || 19, pt = parseFloat(cs.paddingTop) || 6; L.replaceChildren(...l.map(b => h('i', {class: (b.cond ? 'c' : '') + (b.off ? ' off' : ''), style: `top:${pt + (b.line - 1) * lh - ed.scrollTop + lh / 2 - 5}px`}))); ideMarkLine();
  };
  const s0 = codeSyncScroll; codeSyncScroll = function () { s0(); const ed = $('#codeEd'), L = document.querySelector('.code-bps'), d = codeDoc(); if (!ed || !L || !d) return; const lh = parseFloat(getComputedStyle(ed).lineHeight) || 19, l = ideBps(d.name); [...L.children].forEach((e, i) => { if (l[i]) e.style.top = (6 + (l[i].line - 1) * lh - ed.scrollTop + lh / 2 - 5) + 'px'; }); ideMarkLine(); };
})();
// satır eklenip silinince kesme noktaları kayar
function ideShiftBps(old, now) { const d = codeDoc(), l = d && IDE.bps.get(ideKey(d.name)); if (!l || !l.length) return; const a = old.split('\n'), b = now.split('\n'), dn = b.length - a.length; if (!dn) return; let p = 0; while (p < a.length && p < b.length && a[p] === b[p]) p++; const out = []; for (const q of l) { if (q.line - 1 < p) out.push(q); else if (dn < 0 && q.line - 1 < p - dn && a[q.line - 1] !== b[p]) continue; else out.push({...q, line: q.line + dn}); } if (out.length) IDE.bps.set(ideKey(d.name), out.filter((q, i) => q.line > 0 && out.findIndex(z => z.line === q.line) === i)); else IDE.bps.delete(ideKey(d.name)); ideSaveBps(); }

/* ---- değişken düzenleyici ---- */
function ideGetVar(expr) {
  return new Promise(res => {
    if (IDE.pause) { IDE.varCb = res; ideCmd({c: 'var', expr}); return; } if (CODE.running) return res({err: 'Kod çalışıyor'});
    if (CODE.worker) { const id = ++IDE.vid; IDE.cbs.set(id, res); CODE.worker.postMessage({t: 'getvar', id, expr}); } else res({err: 'Önce kod çalıştırın'});
  });
}
async function ideVarOpen(expr) { IDE.watch = {expr}; const el = $('#ideVar'); if (el) el.remove(); const box = h('div', {id: 'ideVar', class: 'idevar'}); $('#v-code').append(box); await ideVarRefresh(); }
function ideVarClose() { IDE.watch = null; const el = $('#ideVar'); if (el) el.remove(); }
async function ideVarRefresh() {
  const W = IDE.watch, box = $('#ideVar'); if (!W || !box) return; const v = await ideGetVar(W.expr); if (IDE.watch !== W) return; const sx = box.querySelector('.idevb'), sc = sx ? [sx.scrollLeft, sx.scrollTop] : null;
  const path = []; { let e = W.expr; const parts = [e]; let m; while ((m = /^(.*[^\s(])(\.\w+|\{[^{}]*\}|\(\d+(?:,\d+)*\))$/.exec(e))) { e = m[1]; parts.unshift(e); } parts.forEach((q, i) => path.push(h('button', {class: 'noic', onclick: () => ideVarOpen(q)}, i ? q.slice(parts[i - 1].length) : q))); }
  const head = h('div', {class: 'idevh'}, ...path, h('span', {class: 'muted'}, v.err ? '' : `  ${v.sz.join('×')} ${v.cls}`), h('span', {class: 'sp'}), v.k === 'num' ? h('button', {class: 'noic', onclick: () => ideRunCmd(`figure; plot(${W.expr}); title('${W.expr.replace(/'/g, "''")}')`)}, 'Çiz') : null, h('button', {class: 'noic', onclick: () => ideVarCopy(v)}, 'Kopyala'), h('button', {class: 'noic', title: 'Kapat', onclick: ideVarClose}, '✕'));
  let body; const go = (e, s) => h('td', {class: 'lnk', title: 'Aç', ondblclick: () => ideVarOpen(e)}, s), edit = (e, s) => { const td = h('td', {title: String(s)}, String(typeof s === 'number' ? +s.toPrecision(12) : s)); td.ondblclick = () => { const i = h('input', {type: 'text', value: String(s)}); const done = ok => { if (i._d) return; i._d = 1; if (ok && i.value !== String(s)) ideRunCmd(`${e} = ${i.value.trim() || '0'};`).then(ideVarRefresh); else ideVarRefresh(); }; i.onkeydown = q => { if (q.key === 'Enter') done(true); else if (q.key === 'Escape') { q.stopPropagation(); done(false); } }; i.onblur = () => done(false); td.replaceChildren(i); i.focus(); i.select(); }; return td; };
  const grid = (hd, n, rows) => h('table', null, h('tr', null, h('th'), hd.map(x => h('th', null, x))), Array.from({length: n}, (_, i) => h('tr', null, h('th', null, i + 1), rows(i)))), cap = 400;
  if (v.err) body = h('div', {class: 'note'}, v.err); else if (v.k === 'num') { const n = Math.min(v.nr, W.n || cap); body = h('div', null, grid(Array.from({length: v.nc}, (_, j) => j + 1), n, i => Array.from({length: v.nc}, (_, j) => v.nd ? h('td', null, String(v.d[i + j * v.nr])) : edit(`${W.expr}(${i + 1},${j + 1})`, v.d[i + j * v.nr]))), ideMore(v.r, n, v.c, v.nc, v.nr)); }
  else if (v.k === 'cell') { const n = Math.min(v.nr, W.n || cap); body = h('div', null, grid(Array.from({length: v.nc}, (_, j) => j + 1), n, i => Array.from({length: v.nc}, (_, j) => go(`${W.expr}{${i + 1},${j + 1}}`, v.d[i + j * v.nr]))), ideMore(v.r, n, v.c, v.nc, v.nr)); }
  else if (v.k === 'struct') body = h('table', null, h('tr', null, h('th', null, 'Alan'), h('th', null, 'Değer')), v.f.map(([n, s]) => h('tr', null, h('td', {class: 'b'}, n), go(W.expr + '.' + n, s)))); else if (v.k === 'sarr') body = grid(v.f, Math.min(v.d.length, cap), i => v.f.map((f, j) => go(`${W.expr}(${i + 1}).${f}`, v.d[i][j]))); else if (v.k === 'table') body = h('div', null, grid(v.f, Math.min(v.d.length, W.n || cap), i => v.f.map((f, j) => typeof v.d[i][j] === 'number' ? edit(`${W.expr}.${f}(${i + 1})`, v.d[i][j]) : h('td', null, v.d[i][j]))), ideMore(v.n, Math.min(v.d.length, W.n || cap), v.f.length, v.f.length, v.d.length)); else body = h('pre', null, v.rows.join('\n'));
  box.replaceChildren(head, h('div', {class: 'idevb'}, body)); const nb = box.querySelector('.idevb'); if (sc) { nb.scrollLeft = sc[0]; nb.scrollTop = sc[1]; }
}
const ideMore = (r, n, c, nc, max) => n < r || nc < c ? h('div', {class: 'note'}, `${r}×${c} öğeden ilk ${n} satır${nc < c ? `, ${nc} sütun` : ''} gösteriliyor. `, n < max ? h('button', {class: 'noic', onclick: () => { IDE.watch.n = (IDE.watch.n || 400) + 800; ideVarRefresh(); }}, 'Daha fazla') : null) : null;
function ideVarCopy(v) { let t = ''; if (v.k === 'num' || v.k === 'cell') t = Array.from({length: v.nr}, (_, i) => Array.from({length: v.nc}, (_, j) => v.d[i + j * v.nr]).join('\t')).join('\n'); else if (v.k === 'text') t = v.rows.join('\n'); else if (v.k === 'struct') t = v.f.map(q => q.join('\t')).join('\n'); else t = [v.f.join('\t'), ...v.d.map(r => r.join('\t'))].join('\n'); navigator.clipboard.writeText(t).then(() => toast('Kopyalandı'), () => toast('Panoya yazılamadı')); }
// komut çalıştır: duraklamadaysa o işlevin değişkenleriyle
async function ideRunCmd(code) { if (IDE.pause) { codeOut('K>> ' + code + '\n', 'cmd'); ideCmd({c: 'eval', code}); await new Promise(r => setTimeout(r, 60)); return; } await codeRunText(code, 0, '>>', 'komut'); for (let i = 0; i < 400 && CODE.running; i++) await new Promise(r => setTimeout(r, 25)); }

/* ---- komut penceresi ---- */
function ideHistLoad() { try { CODE.hist = JSON.parse(localStorage.getItem(IDE_HIST_KEY) || '[]'); } catch (_) { CODE.hist = []; } CODE.histI = CODE.hist.length; }
function ideHistAdd(v) { const H = CODE.hist; if (H[H.length - 1] !== v) H.push(v); if (H.length > 500) H.splice(0, H.length - 500); CODE.histI = H.length; try { localStorage.setItem(IDE_HIST_KEY, JSON.stringify(H)); } catch (_) {} }
const ideOpen = t => { try { codeMainLib().parse(t); return false; } catch (e) { return /eksik end|dosya sonu/i.test(String(e.message)) && /\b(if|for|while|switch|try|function|parfor|classdef|spmd)\b/.test(t); } };
function ideCmdKey(e) {
  const c = e.target, v = c.value, grow = () => { c.rows = Math.min(8, c.value.split('\n').length); };
  if (IDE.ac2) { if (e.key === 'Tab' || e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopImmediatePropagation(); const A = IDE.ac2; A.i = (A.i + (e.key === 'ArrowUp' || e.shiftKey ? -1 : 1) + A.items.length) % A.items.length; ideCmdAc(); return; } if (e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); ideCmdPick(); return; } if (e.key === 'Escape') { e.preventDefault(); ideCmdAcClose(); return; } ideCmdAcClose(); }
  if (e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); ideCmdTab(c); return; }
  if (e.key === 'Enter') {
    e.preventDefault(); e.stopImmediatePropagation(); if (IDE.cmdin) { const r = IDE.cmdin; IDE.cmdin = null; codeOut(v + '\n', 'cmd'); c.value = ''; c.disabled = true; c.placeholder = ''; const pr = $('#codeCon .cmdrow span'); if (pr) pr.textContent = '>>'; guiReply({v}); return; }
    if (e.shiftKey || (v.trim() && ideOpen(v))) { c.setRangeText('\n', c.selectionStart, c.selectionEnd, 'end'); grow(); return; } if (!v.trim()) { if (IDE.pause) ideCmd({c: 'over'}); return; } c.value = ''; c.rows = 1; ideHistAdd(v);
    if (IDE.pause) { const w = v.trim().replace(/;$/, ''), m = {dbcont: 'cont', dbstep: 'over', 'dbstep in': 'in', 'dbstep out': 'out', dbquit: 'quit', return: 'cont'}[w]; codeOut('K>> ' + v + '\n', 'cmd'); if (m) ideCmd({c: m}); else ideCmd({c: 'eval', code: v}); return; } codeRunText(v, 0, '>>', 'komut'); return;
  }
  const H = CODE.hist, one = !v.includes('\n'); if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && (one || H[CODE.histI] === v)) { e.preventDefault(); e.stopImmediatePropagation(); const up = e.key === 'ArrowUp', pre = CODE.histP != null ? CODE.histP : v; CODE.histP = pre; let i = CODE.histI + (up ? -1 : 1); while (i >= 0 && i < H.length && !H[i].startsWith(pre)) i += up ? -1 : 1; if (i < 0) return; CODE.histI = Math.min(i, H.length); c.value = i >= H.length ? pre : H[i]; grow(); c.setSelectionRange(c.value.length, c.value.length); return; }
  if (e.key === 'Escape') { if (CODE.running && !IDE.pause) return; c.value = ''; c.rows = 1; } if (e.key.length === 1 || e.key === 'Backspace') { CODE.histP = null; CODE.histI = H.length; }
}
function ideCmdTab(c) { const a = c.selectionStart, m = /([A-Za-z_][\w.]*)$/.exec(c.value.slice(0, a)); if (!m) return; const p = m[1], out = [], add = (t, k) => { if (!out.some(x => x.t === t)) out.push({t, k}); }, dot = p.lastIndexOf('.'); if (dot > 0) { const b = p.slice(0, dot), f = p.slice(dot + 1); ideGetVar(b).then(v => { if (v && Array.isArray(v.f)) { for (const q of v.f) { const n = Array.isArray(q) ? q[0] : q; if (n.toLowerCase().startsWith(f.toLowerCase())) add(n, 'alan'); } ideCmdOffer(c, a - f.length, a, out); } }); return; } const lp = p.toLowerCase(); for (const v of CODE.ws) if (v.n.toLowerCase().startsWith(lp)) add(v.n, 'değişken'); { let k = 0; for (const n of chcMap().keys()) if (n.toLowerCase().startsWith(lp) && !chcBusy(n)) { add(n, 'kanal'); if (++k > 200) break; } } for (const d of CODE.docs) { const n = d.name.replace(/\.m$/i, ''); if (n.toLowerCase().startsWith(lp)) add(n, 'dosya'); } for (const n of cedBuiltinNames()) if (n.toLowerCase().startsWith(lp)) add(n, 'işlev'); out.sort((x, y) => (/^(değişken|kanal)$/.test(x.k) ? 0 : 1) - (/^(değişken|kanal)$/.test(y.k) ? 0 : 1) || x.t.length - y.t.length || (x.t < y.t ? -1 : 1)); ideCmdOffer(c, a - p.length, a, out.slice(0, 60)); }
function ideCmdOffer(c, s, e, items) { if (!items.length) return; if (items.length === 1) { c.setRangeText(items[0].t, s, e, 'end'); return; } let cp = items[0].t; for (const x of items) while (!x.t.startsWith(cp)) cp = cp.slice(0, -1); if (cp.length > e - s) { c.setRangeText(cp, s, e, 'end'); e = s + cp.length; } IDE.ac2 = {c, s, e, items, i: 0}; ideCmdAc(); }
function ideCmdAc() { const A = IDE.ac2; let b = $('#cmdAc'); if (!b) { b = h('ul', {id: 'cmdAc', class: 'codeac cmdac'}); $('#codeCon').parentElement.append(b); b.addEventListener('pointerdown', e => e.preventDefault()); } b.replaceChildren(...A.items.map((it, k) => h('li', {class: k === A.i ? 'on' : '', onclick: () => { A.i = k; ideCmdPick(); }}, h('span', {class: 'acn'}, it.t), h('span', {class: 'ack'}, it.k)))); b.classList.remove('hidden'); b.children[A.i].scrollIntoView({block: 'nearest'}); }
function ideCmdPick() { const A = IDE.ac2; ideCmdAcClose(); A.c.setRangeText(A.items[A.i].t, A.s, A.e, 'end'); A.c.focus(); }
function ideCmdAcClose() { IDE.ac2 = null; const b = $('#cmdAc'); if (b) b.classList.add('hidden'); }

/* ---- anahat, tanıma git, kullanımlar, dosyalarda ara ---- */
function ideOutline(t) { const o = []; let cls = null; t.split('\n').forEach((l, i) => { let m; if ((m = /^\s*%%\s*(.*)/.exec(l))) o.push({k: 'bölüm', n: m[1] || '(adsız bölüm)', line: i + 1}); else if ((m = /^\s*classdef\s+(?:\([^)]*\)\s*)?(\w+)/.exec(l))) { cls = m[1]; o.push({k: 'sınıf', n: m[1], line: i + 1}); } else if ((m = /^\s*(properties|methods|events|enumeration)\b/.exec(l)) && cls) o.push({k: 'blok', n: l.trim(), line: i + 1}); else if ((m = /^\s*function\s+(?:(?:\[[^\]]*\]|\w+)\s*=\s*)?([\w.]+)/.exec(l))) o.push({k: 'işlev', n: m[1], line: i + 1, sig: l.trim().replace(/^function\s+/, '')}); }); return o; }
function ideGo(i, line) { codeGotoLine(i, line); CODE.errLine = codeDoc().errLine = 0; codeRefreshEd(); }
function ideOutlineOpen() {
  codeStoreCur(); const q = h('input', {type: 'search', placeholder: 'İşlev, sınıf ya da bölüm ara…', style: 'width:100%'}), box = h('div', {class: 'idelist'}), all = CODE.docs.flatMap((d, i) => ideOutline(d.text).filter(x => x.k !== 'blok').map(x => ({...x, i, f: d.name}))); all.sort((a, b) => (a.i === CODE.cur ? 0 : 1) - (b.i === CODE.cur ? 0 : 1)); let vis = [];
  const fill = () => { const s = q.value.toLowerCase(); vis = all.filter(x => x.n.toLowerCase().includes(s)).slice(0, 300); box.replaceChildren(...vis.map(x => h('div', {class: 'idei', onclick: () => { closeModal(); ideGo(x.i, x.line); }}, h('b', null, x.n), h('span', {class: 'muted'}, `  ${x.k} · ${x.f}:${x.line}`)))); if (!vis.length) box.replaceChildren(h('div', {class: 'note'}, 'Eşleşme yok')); }; q.oninput = fill; q.onkeydown = e => { if (e.key === 'Enter' && vis[0]) { e.preventDefault(); closeModal(); ideGo(vis[0].i, vis[0].line); } }; fill(); modal('Anahat', h('div', {class: 'idewide'}, q, box), [{t: 'Kapat'}]); setTimeout(() => q.focus(), 50);
}
function ideWord(ed) { const v = ed.value; let a = ed.selectionStart, b = a; while (a > 0 && /\w/.test(v[a - 1])) a--; while (b < v.length && /\w/.test(v[b])) b++; const w = v.slice(a, b); return /^[A-Za-z]/.test(w) ? {w, a, b} : null; }
async function ideGotoDef(w) {
  if (!w) return; codeStoreCur(); const order = [CODE.cur, ...CODE.docs.map((_, i) => i).filter(i => i !== CODE.cur)]; for (const i of order) { const x = ideOutline(CODE.docs[i].text).find(q => (q.k === 'işlev' || q.k === 'sınıf') && (q.n === w || q.n.endsWith('.' + w))); if (x) return ideGo(i, x.line); }
  const di = CODE.docs.findIndex(d => ideKey(d.name) === ideKey(w) + '.m'); if (di >= 0 && di !== CODE.cur) return ideGo(di, 1); if (typeof wspMIndex === 'function') { const it = (await wspMIndex() || new Map()).get(w.toLowerCase()); if (it) { await ideShow(it.name, 1); return; } }
  const ls = $('#codeEd').value.split('\n'), re = new RegExp('(^|[^\\w.])' + w + '\\s*(\\([^=]*\\))?\\s*=[^=]|[\\[,]\\s*' + w + '\\s*[,\\]].*=|\\bfor\\s*\\(?\\s*' + w + '\\b'), k = ls.findIndex(l => re.test(l.replace(/%.*/, ''))); if (k >= 0) return ideGo(CODE.cur, k + 1); if (codeMainLib().builtins[w]) return ideHelp(w); toast(`'${w}' için tanım bulunamadı`);
}
async function ideFindFiles(init) {
  codeStoreCur(); const q = h('input', {type: 'search', value: init || '', placeholder: 'Açık sekmelerde ve klasördeki .m dosyalarında ara', style: 'width:100%'}), ww = h('input', {type: 'checkbox', checked: !!init}), cs = h('input', {type: 'checkbox'}), box = h('div', {class: 'idelist'}), st = h('div', {class: 'note'}); let tok = 0;
  const go = async () => { const my = ++tok, s = q.value; box.replaceChildren(); st.textContent = ''; if (s.length < 2) return; const re = new RegExp((ww.checked ? '\\b' : '') + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (ww.checked ? '\\b' : ''), cs.checked ? '' : 'i'); let n = 0, nf = 0; const scan = (name, text, open) => { const rows = []; text.split('\n').forEach((l, i) => { if (n < 1000 && re.test(l)) { n++; rows.push(h('div', {class: 'idei', onclick: async () => { closeModal(); await open(); const di = CODE.docs.findIndex(d => ideKey(d.name) === ideKey(name)); if (di >= 0) ideGo(di, i + 1); }}, h('span', {class: 'muted'}, (i + 1) + ':  '), h('code', null, l.trim().slice(0, 160)))); } }); if (rows.length) { nf++; box.append(h('div', {class: 'idef'}, name + ` (${rows.length})`), ...rows); } }; const seen = new Set(); for (const d of CODE.docs) { seen.add(ideKey(d.name)); scan(d.name, d.text, async () => {}); }
    if (typeof wspMIndex === 'function') { const idx = await wspMIndex() || new Map(); for (const [, it] of idx) { if (my !== tok) return; if (seen.has(ideKey(it.name))) continue; let t; try { t = await wspText(it); } catch (_) { continue; } scan(it.name, t.replace(/\r\n?/g, '\n'), () => ideShow(it.name, 1)); } } if (my === tok) st.textContent = `${nf} dosyada ${n} eşleşme${n >= 1000 ? ' (ilk 1000)' : ''}`; }; let tm; q.oninput = () => { clearTimeout(tm); tm = setTimeout(go, 200); }; ww.onchange = cs.onchange = go; modal('Dosyalarda ara', h('div', {class: 'idewide'}, q, h('div', {class: 'note'}, h('label', null, ww, ' Tam sözcük  '), h('label', null, cs, ' Büyük/küçük harf duyarlı')), st, box), [{t: 'Kapat'}]); setTimeout(() => { q.focus(); q.select(); }, 50); if (init) go();
}
// yeniden adlandır: işlev içindeyse yalnız o işlevde (işlev adıysa tüm dosyada), dize/yorum ve alan adları hariç
function ideRename() {
  const ed = $('#codeEd'), W = ideWord(ed); if (!W) return toast('İmleci bir ada getirin'); const t = ed.value, O = ideOutline(t).filter(x => x.k === 'işlev'), ln = t.slice(0, W.a).split('\n').length, isFn = O.some(x => x.n === W.w), lines = t.split('\n'); let s = 0, e = t.length;
  if (!isFn && O.length) { const pos = l => lines.slice(0, l - 1).join('\n').length + (l > 1 ? 1 : 0), cur = O.filter(x => x.line <= ln).pop(), nx = O.find(x => x.line > ln); if (cur) { s = pos(cur.line); e = nx ? pos(nx.line) : t.length; } else e = nx ? pos(nx.line) : t.length; }
  const m = cedMask(t), hits = [], re = new RegExp('\\b' + W.w + '\\b', 'g'); re.lastIndex = s; let r; while ((r = re.exec(t)) && r.index < e) if (m[r.index] === 1 && !(t[r.index - 1] === '.' && /[\w)\]}]/.test(t[r.index - 2] || ''))) hits.push(r.index);
  const inp = h('input', {type: 'text', value: W.w, style: 'width:100%'}); modal('Yeniden adlandır', h('div', null, inp, h('div', {class: 'note'}, `${hits.length} yerde değişecek (${isFn ? 'dosyanın tamamı' : O.length ? 'bu işlev / bölüm' : 'betik'}).`)), [{t: 'Değiştir', primary: true, fn: () => { const n = inp.value.trim(); if (!/^[A-Za-z]\w*$/.test(n)) { toast('Geçerli bir ad girin'); return false; } if (n === W.w) return; let o = '', p = 0; for (const k of hits) { o += t.slice(p, k) + n; p = k + W.w.length; } ideReplaceAll(ed, o + t.slice(p)); }}, {t: 'Vazgeç'}]); setTimeout(() => { inp.focus(); inp.select(); }, 50);
}
function ideReplaceAll(ed, txt) { const a = ed.selectionStart, sc = ed.scrollTop; ed.focus(); ed.select(); if (!document.execCommand('insertText', false, txt)) { ed.setRangeText(txt, 0, ed.value.length, 'start'); ed.dispatchEvent(new Event('input')); } ed.setSelectionRange(Math.min(a, txt.length), Math.min(a, txt.length)); ed.scrollTop = sc; codeRefreshEd(); }
// akıllı girinti (Ctrl+I)
function ideIndent(text) {
  const out = []; let lv = 0, block = false, cont = false; const sw = [];
  for (const raw of text.split('\n')) {
    const l = raw.trim(); if (block) { out.push(raw); if (/^%\}$/.test(l)) block = false; continue; } if (/^%\{$/.test(l)) { block = true; out.push('    '.repeat(lv) + l); continue; } if (!l) { out.push(''); continue; }
    const c = l.replace(/"(?:[^"]|"")*"/g, '""').replace(/(^|[^\w)\]}'.])'(?:[^']|'')*'/g, "$1''").replace(/%.*$/, '').replace(/\.\.\..*$/, ' '); let op = 0, cl = 0, dep = 0; const re = /[([{]|[)\]}]|\b(if|for|parfor|while|switch|try|function|classdef|spmd|do|end|endif|endfor|endwhile|endfunction|until)\b/g; let m; while ((m = re.exec(c))) { if ('([{'.includes(m[0])) dep++; else if (')]}'.includes(m[0])) dep--; else if (dep > 0 || c[m.index - 1] === '.') continue; else if (/^(end|until)/.test(m[0])) cl++; else op++; }
    if (/^(properties|methods|events|enumeration|arguments)\b\s*(\(.*\))?\s*$/.test(c.trim())) op++; const mid = /^(else|elseif|catch|case|otherwise)\b/.test(c); let ind = lv; if (/^(end|until)\b/.test(c)) { if (sw[sw.length - 1] === lv - 1) { sw.pop(); ind = lv - 2; lv -= 1; } else ind = lv - 1; } else if (/^(case|otherwise)\b/.test(c)) { if (sw[sw.length - 1] === lv - 1) ind = lv - 1; else { sw.push(lv); lv++; ind = lv - 1; } } else if (mid) ind = lv - 1;
    out.push('    '.repeat(Math.max(0, ind + (cont ? 1 : 0))) + l); cont = /\.\.\.\s*(%.*)?$/.test(l); lv = Math.max(0, lv + op - cl);
  } return out.join('\n');
}
function ideLineOp(ed, k) { const v = ed.value, a = ed.selectionStart, b = ed.selectionEnd, ls = v.lastIndexOf('\n', a - 1) + 1; let le = v.indexOf('\n', Math.max(a, b - 1)); if (le < 0) le = v.length; const blk = v.slice(ls, le); if (k === 'dup') ed.setRangeText(blk + '\n' + blk, ls, le, 'preserve'); else if (k === 'del') ed.setRangeText('', ls, Math.min(v.length, le + 1), 'start'); else if (k === 'up' && ls > 0) { const ps = v.lastIndexOf('\n', ls - 2) + 1, pl = v.slice(ps, ls - 1); ed.setRangeText(blk + '\n' + pl, ps, le, 'start'); ed.setSelectionRange(a - pl.length - 1, b - pl.length - 1); } else if (k === 'down' && le < v.length) { let ne = v.indexOf('\n', le + 1); if (ne < 0) ne = v.length; const nl = v.slice(le + 1, ne); ed.setRangeText(nl + '\n' + blk, ls, ne, 'start'); ed.setSelectionRange(a + nl.length + 1, b + nl.length + 1); } ed.dispatchEvent(new Event('input')); }
/* ---- imza + yardım ---- */
const IDE_SIG = `abs(x)|mutlak değer / genlik
accumarray(dizin, değer, boyut, @işlev)|dizine göre toplar
all(x, boyut)|tümü sıfırdan farklı mı
any(x, boyut)|en az biri sıfırdan farklı mı
arrayfun(@işlev, A, 'UniformOutput', false)|her öğeye işlev uygular
axis([xmin xmax ymin ymax])|eksen sınırları / kipi (equal, tight, off, ij, xy)
bar(x, y, 'stacked')|çubuk grafik
butter(n, Wn, tür)|Butterworth süzgeç [b,a]; Wn Nyquist'e göre 0–1
c2d(sys, Ts, 'zoh')|sürekli modeli ayrıklaştırır
cellfun(@işlev, C, 'UniformOutput', false)|her hücreye işlev uygular
ch('ad')|açık kanalın verisi (sütun vektörü)
chfs('ad')|kanalın örnekleme frekansı (Hz)
cht('ad')|kanalın zaman ekseni
addch('ad', y, fs)|sonucu kanal olarak ağaca ekler
cheby1(n, Rp, Wn, tür)|Chebyshev I süzgeç
cheby2(n, Rs, Wn, tür)|Chebyshev II süzgeç
contour(X, Y, Z, düzeyler)|eş yükselti çizgileri
contourf(X, Y, Z, düzeyler)|dolu eş yükselti
conv(a, b, 'same')|evrişim
cumsum(x, boyut)|birikimli toplam
cumtrapz(x, y)|birikimli yamuk integrali
datetime(Y, M, D, h, m, s)|tarih-saat
decimate(x, r)|süzerek örnek seyreltme
detrend(x, n)|eğilim kaldırma
diff(x, n, boyut)|fark
eig(A)|özdeğer / özvektör [V,D]
ellip(n, Rp, Rs, Wn, tür)|eliptik süzgeç
error('kimlik', 'biçim', …)|hata fırlatır
fft(x, n, boyut)|hızlı Fourier dönüşümü
filter(b, a, x, zi)|süzgeç uygular
filtfilt(b, a, x)|sıfır fazlı süzgeç
find(x, n, 'last')|sıfırdan farklı dizinler
findpeaks(y, x, 'MinPeakHeight', h)|tepe bulma [pks,locs]
fir1(n, Wn, tür, pencere)|pencere yöntemiyle FIR
fminsearch(@f, x0, seçenek)|türevsiz en küçükleme
fmincon(@f, x0, A, b, Aeq, beq, lb, ub, @nl)|kısıtlı en küçükleme
fprintf('biçim', …)|biçimli yazdırma
freqz(b, a, n, fs)|frekans yanıtı [h,f]
fzero(@f, x0)|kök bulma
griddata(x, y, v, xq, yq)|düzensiz veriden ızgara
hann(n, 'periodic')|Hann penceresi
histogram(x, kutu)|histogram
imagesc(x, y, C)|matrisi renkli görüntü çizer
integral(@f, a, b)|sayısal integral
interp1(x, y, xq, yöntem, 'extrap')|1B aradeğerleme
interp2(X, Y, V, xq, yq, yöntem)|2B aradeğerleme
legend('ad1', 'ad2', 'Location', 'best')|gösterge
linspace(a, b, n)|eşit aralıklı n nokta
load('dosya.mat')|değişkenleri yükler
logspace(a, b, n)|logaritmik aralıklı
lsim(sys, u, t)|doğrusal benzetim
lsqcurvefit(@f, b0, x, y)|eğri uydurma
max(x, [], boyut)|en büyük [m,i]
mean(x, boyut, 'omitnan')|ortalama
medfilt1(x, n)|ortanca süzgeç
meshgrid(x, y)|ızgara [X,Y]
min(x, [], boyut)|en küçük [m,i]
movmean(x, k)|kayan ortalama
num2str(x, biçim)|sayıyı metne çevirir
ode45(@(t,y) …, [t0 tf], y0, seçenek)|adi diferansiyel denklem [t,y]
ode15s(@(t,y) …, [t0 tf], y0, seçenek)|katı (stiff) diferansiyel denklem
plot(x, y, 'stil', 'LineWidth', 1.5)|çizgi grafik
plot3(x, y, z)|3B çizgi
polyfit(x, y, n)|polinom uydurma
polyval(p, x)|polinom değeri
prctile(x, p)|yüzdelik
pwelch(x, pencere, örtüşme, nfft, fs)|Welch PSD [p,f]
quantile(x, p)|çeyreklik
readtable('dosya.csv')|tablo okur
regexp(metin, desen, 'tokens')|düzenli ifade
regexprep(metin, desen, yeni)|düzenli ifadeyle değiştirir
repmat(A, m, n)|çoğaltma
resample(x, p, q)|p/q oranında yeniden örnekleme
reshape(A, m, n)|yeniden boyutlandırma
round(x, n)|yuvarlama (n basamak)
save('dosya.mat', 'x', 'y')|değişkenleri kaydeder
scatter(x, y, boyut, renk, 'filled')|dağılım grafiği
sort(x, boyut, 'descend')|sıralama [s,i]
spectrogram(x, pencere, örtüşme, nfft, fs)|spektrogram [s,f,t,p]
sprintf('biçim', …)|biçimli metin
std(x, w, boyut)|standart sapma
strsplit(metin, ayraç)|metni böler
struct('alan', değer, …)|yapı
subplot(m, n, p)|alt grafik
sum(x, boyut)|toplam
surf(X, Y, Z)|3B yüzey
svd(A)|tekil değerler [U,S,V]
table(a, b, 'VariableNames', {'A','B'})|tablo
tf(pay, payda, Ts)|aktarım fonksiyonu
title('metin')|başlık
trapz(x, y)|yamuk integrali
unique(x, 'stable')|tekil değerler [u,ia,ic]
var(x, w, boyut)|varyans
writetable(T, 'dosya.csv')|tablo yazar
xcorr(x, y, maxlag, 'coeff')|çapraz korelasyon [r,lags]
xlabel('metin')|x ekseni adı
xlim([a b])|x sınırları
ylabel('metin')|y ekseni adı
ylim([a b])|y sınırları
zeros(m, n)|sıfır matrisi`.split('\n').reduce((m, l) => { const [s, d] = l.split('|'); m.set(s.slice(0, s.indexOf('(')), [s, d]); return m; }, new Map());
function ideSigOf(n) {
  for (const d of CODE.docs) { const m = new RegExp('^\\s*function\\s+((?:(?:\\[[^\\]]*\\]|\\w+)\\s*=\\s*)?' + n + '\\b\\s*(?:\\([^)]*\\))?)[^\\n]*((?:\\n\\s*%[^\\n]*)*)', 'm').exec(d.text); if (m) return [m[1].trim(), m[2].replace(/\n\s*%\s?/g, '\n').trim(), d.name]; }
  if (IDE_SIG.has(n)) return [...IDE_SIG.get(n), 'yerleşik']; const ML = codeMainLib(), src = ML.libSource && ML.libSource(n); if (src) return [/^function\s+(.*)$/m.exec(src)[1].trim(), '', 'MATView kitaplığı', src]; if (ML.builtins[n]) return [n + '(…)', '', 'yerleşik']; return null;
}
function ideHelp(n) { const s = ideSigOf(n); if (!s) return toast(`'${n}' için yardım bulunamadı`); modal(n, h('div', {class: 'idewide'}, h('pre', {class: 'idesrc'}, s[0]), s[1] ? h('div', {style: 'white-space:pre-wrap;margin:6px 0'}, s[1]) : null, h('div', {class: 'note'}, 'Kaynak: ' + s[2]), s[3] ? h('details', null, h('summary', null, 'Kaynak kod'), h('pre', {class: 'idesrc'}, s[3])) : null), [{t: 'Kapat'}]); }
function ideHelpText(n) { const s = ideSigOf(n); codeOut(s ? `  ${s[0]}\n${s[1] ? s[1].split('\n').map(l => '    ' + l).join('\n') + '\n' : ''}` : `'${n}' için yardım bulunamadı.\n`); }
function ideSigHint() {
  const ed = $('#codeEd'); if (!ed) return; const v = ed.value, a = ed.selectionStart, m = cedMask(v); let d = 0, k = a - 1, arg = 0; const lim = Math.max(0, a - 2000); let nm = null; for (; k >= lim; k--) { if (m[k] !== 1) continue; const c = v[k]; if (')]}'.includes(c)) d++; else if ('[{'.includes(c)) { if (d === 0) break; d--; } else if (c === '(') { if (d === 0) { const q = /([A-Za-z]\w*)\s*$/.exec(v.slice(Math.max(0, k - 80), k)); nm = q && q[1]; break; } d--; } else if (c === ',' && d === 0) arg++; else if (c === ';' && d === 0 || c === '\n' && !/\.\.\.\s*$/.test(v.slice(Math.max(0, k - 5), k))) break; }
  let b = $('#codeSig'); if (!nm || CODE.ws.some(w => w.n === nm)) { if (b) b.classList.add('hidden'); return; } const s = IDE_SIG.get(nm) || ideSigOf(nm); if (!s || /\(…\)$/.test(s[0])) { if (b) b.classList.add('hidden'); return; }
  if (!b) { b = h('div', {id: 'codeSig', class: 'codesig'}); $('.codearea').append(b); } const o = s[0].indexOf('('), ps = o >= 0 ? s[0].slice(o + 1, s[0].lastIndexOf(')')).split(/,\s*(?![^[]*\])/) : []; b.replaceChildren(s[0].slice(0, o < 0 ? undefined : o + 1), ...ps.flatMap((p, i) => [i ? ', ' : '', i === Math.min(arg, ps.length - 1) ? h('b', null, p) : p]), o >= 0 ? ')' : '', s[1] ? h('span', {class: 'muted'}, '  ' + s[1].split('\n')[0]) : null);
  b.classList.remove('hidden'); if (!CED.cw) { const g = document.createElement('canvas').getContext('2d'); g.font = getComputedStyle(ed).font; CED.cw = g.measureText('MMMMMMMMMM').width / 10; } const bf = v.slice(0, a), ln = bf.split('\n').length - 1, lh = parseFloat(getComputedStyle(ed).lineHeight) || 19, y = 6 + ln * lh - ed.scrollTop, col = nm ? k - v.lastIndexOf('\n', k) - 1 - nm.length : 0; b.style.top = (y > 26 ? y - 25 : y + lh + 4) + 'px'; b.style.left = Math.max(4, Math.min(ed.clientWidth - 260, 8 + col * CED.cw - ed.scrollLeft)) + 'px';
}
// fare altındaki değişkenin değeri
function ideHover(e) { const ed = $('#codeEd'), r = ed.getBoundingClientRect(), lh = parseFloat(getComputedStyle(ed).lineHeight) || 19; if (!CED.cw) return; const l = Math.floor((e.clientY - r.top - 6 + ed.scrollTop) / lh), c = Math.floor((e.clientX - r.left - 8 + ed.scrollLeft) / CED.cw), ln = ed.value.split('\n')[l]; let t = ''; if (ln != null && c >= 0 && c < ln.length) { let a = c, b = c; while (a > 0 && /\w/.test(ln[a - 1])) a--; while (b < ln.length && /\w/.test(ln[b])) b++; const w = ln.slice(a, b), v = /^[A-Za-z]/.test(w) && CODE.ws.find(x => x.n === w); if (v) t = `${v.n} = ${v.val}   (${v.sz} ${v.cls})`; } if (ed.title !== t) ed.title = t; }
/* ---- profil sonucu ---- */
function ideProfShow(p) {
  if (!p || !p.rows.length) return toast('Profil verisi yok'); const fn = new Map(); for (const r of p.rows) { const k = r.f + (r.fn ? ' › ' + r.fn : ''); const o = fn.get(k) || {t: 0, n: 0, f: r.f, l: r.l}; o.t += r.t; o.n += r.n; o.l = Math.min(o.l, r.l); fn.set(k, o); } const ms = t => t >= 1000 ? (t / 1000).toFixed(2) + ' s' : t.toFixed(1) + ' ms', T = p.rows.reduce((s, r) => s + r.t, 0) || 1, go = (f, l) => { closeModal(); const i = CODE.docs.findIndex(d => ideKey(d.name) === ideKey(f)); if (i >= 0) ideGo(i, l); }, src = (f, l) => { const d = CODE.docs.find(q => ideKey(q.name) === ideKey(f)); return d ? (d.text.split('\n')[l - 1] || '').trim().slice(0, 90) : ''; }, bar = t => h('td', null, h('span', {class: 'idebar', style: `width:${Math.max(1, 80 * t / T)}px`}), ` %${(100 * t / T).toFixed(1)}`);
  modal('Profil', h('div', {class: 'idewide'}, h('div', {class: 'note'}, `Toplam ${ms(p.total)}. Süreler satırın kendisine aittir; satır izleme nedeniyle normal çalışmadan biraz uzundur.`), h('table', {class: 'wst'}, h('tr', null, h('th', null, 'İşlev'), h('th', null, 'Süre'), h('th', null, 'Pay'), h('th', null, 'Deyim sayısı')), [...fn].sort((a, b) => b[1].t - a[1].t).slice(0, 30).map(([k, o]) => h('tr', {onclick: () => go(o.f, o.l)}, h('td', {class: 'b'}, k), h('td', null, ms(o.t)), bar(o.t), h('td', null, o.n)))), h('div', {style: 'font-weight:600;margin:10px 0 4px'}, 'En çok süren satırlar'), h('table', {class: 'wst'}, h('tr', null, h('th', null, 'Satır'), h('th', null, 'Süre'), h('th', null, 'Pay'), h('th', null, 'Sayı'), h('th', null, 'Kod')), p.rows.slice(0, 40).map(r => h('tr', {onclick: () => go(r.f, r.l)}, h('td', {class: 'b'}, r.f + ':' + r.l), h('td', null, ms(r.t)), bar(r.t), h('td', null, r.n), h('td', null, h('code', null, src(r.f, r.l))))))), [{t: 'Kapat'}]);
}
/* ---- bağlama ---- */
(function () {
  const rpc0 = guiRpc; guiRpc = async function (k, p) { if (k === 'dbg') return ideRpc(p); if (k === 'bps') return guiReply({v: {bps: ideBpsObj(), onErr: IDE.onErr}}); if (k === 'cmdin') { const c = $('#codeCmd'), pr = $('#codeCon .cmdrow span'); if (S.view !== 'code') switchView('code'); codeOut(p.prompt || ''); IDE.cmdin = true; c.disabled = false; c.value = ''; c.placeholder = 'Kod giriş bekliyor: yazıp Enter’a basın'; if (pr) pr.textContent = '?'; c.focus(); return; } return rpc0(k, p); };
  const note0 = guiNote; guiNote = function (k, p) { if (k === 'dbstop') { if (p.op === 'err') IDE.onErr = p.on; else if (p.op === 'list') { codeOut([...IDE.bps].flatMap(([f, l]) => l.map(b => `${f} satır ${b.line}${b.cond ? '  koşul: ' + b.cond : ''}\n`)).join('') || 'Kesme noktası yok.\n'); return; } else if (p.op === 'clear') { if (!p.file) IDE.bps.clear(); else { const f = ideKey(p.file).replace(/\.m$/, '') + '.m'; const l = (IDE.bps.get(f) || []).filter(b => p.line && b.line !== p.line); if (l.length) IDE.bps.set(f, l); else IDE.bps.delete(f); } } else { const f = ideKey(p.file || codeDoc().name).replace(/\.m$/, '') + '.m', l = IDE.bps.get(f) || []; if (!l.some(b => b.line === p.line)) l.push({line: p.line, cond: ''}); IDE.bps.set(f, l); } ideBpsChanged(); return; }
    if (k === 'ide') { const a = p.arg[0]; if (p.op === 'help') a ? ideHelpText(a) : codeFuncDialog(); else if (p.op === 'edit') { const i = CODE.docs.findIndex(d => ideKey(d.name).replace(/\.m$/, '') === ideKey(a || '').replace(/\.m$/, '')); if (i >= 0) ideGo(i, 1); else if (a && codeMainLib().libSource(a)) ideHelp(a); else (async () => { const it = typeof wspMIndex === 'function' ? (await wspMIndex() || new Map()).get(ideKey(a || '').replace(/\.m$/, '')) : null; if (it) ideShow(it.name, 1); else { codeStoreCur(); codeNewDoc((a || 'betik').replace(/\.m$/i, '') + '.m', ''); } })(); } else if (p.op === 'type') { const d = CODE.docs.find(q => ideKey(q.name).replace(/\.m$/, '') === ideKey(a || '').replace(/\.m$/, '')); codeOut((d ? d.text : codeMainLib().libSource(a) || `'${a}' yerleşik bir işlev ya da bulunamadı.`) + '\n'); } else if (p.op === 'lookfor') { const s = String(a || '').toLowerCase(); codeOut([...IDE_SIG].filter(([n, q]) => n.includes(s) || q[1].toLowerCase().includes(s)).map(([n, q]) => `  ${q[0]} — ${q[1]}\n`).join('') || 'Eşleşme yok.\n'); } else if (p.op === 'profile') codeOut('Profil için “Hata ayıkla → Profil çıkararak çalıştır” seçeneğini kullanın.\n', 'warn'); return; } return note0(k, p); };
  const msg0 = codeOnMsg; codeOnMsg = function (m) { if (m.t === 'var') { const cb = IDE.cbs.get(m.id); IDE.cbs.delete(m.id); if (cb) cb(m.v); return; } return msg0(m); };
  const fin0 = codeFinish; codeFinish = async function (m) { IDE.pause = null; IDE.cmdin = null; ideDbgBar(); ideMarkLine(); const c = $('#codeCmd'), pr = $('#codeCon .cmdrow span'); if (c) c.placeholder = 'Komut yazın · Tab tamamlar · ↑ geçmiş · Shift+Enter yeni satır'; if (pr) pr.textContent = '>>'; const run = CODE.pendingRun; await fin0(m); if (m.err && m.err.stack && m.err.stack.length) ideStack(m.err, run); if (m.prof) ideProfShow(m.prof); if (IDE.watch) ideVarRefresh(); };
  const stop0 = codeStop; codeStop = function () { if (IDE.pause && CODE.sab) { ideCmd({c: 'quit'}); return; } IDE.pause = null; IDE.cmdin = null; IDE.varCb = null; ideDbgBar(); ideMarkLine(); return stop0(); };
  const ws0 = codeRenderWs; codeRenderWs = function () { ws0(); const w = $('#codeWs'); if (!w) return; w.querySelectorAll('tr').forEach((r, i) => { if (!i) return; const v = CODE.ws[i - 1]; if (!v) return; r.title = 'Çift tık: değişken düzenleyici · Sağ tık: seçenekler'; r.ondblclick = () => ideVarOpen(v.n); r.oncontextmenu = e => { e.preventDefault(); const it = [{t: 'Aç', fn: () => ideVarOpen(v.n)}, {t: 'Komut penceresinde göster', fn: () => ideRunCmd(v.n)}, {t: 'Çiz', fn: () => ideRunCmd(`figure; plot(${v.n}); title('${v.n}')`)}, {t: '.mat olarak kaydet', fn: () => ideRunCmd(`save('${v.n}.mat','${v.n}')`)}, '-', {t: 'Sil', fn: () => ideRunCmd('clear ' + v.n)}]; for (const q of it) if (q !== '-') q.noic = true; ctxMenu(e.clientX, e.clientY, it); }; }); };
  const isF = {}; const b0 = codeBuildView; codeBuildView = function () {
    b0(); const ed = $('#codeEd'); if (!ed || ed._ide) return; ed._ide = true; ideHistLoad(); const root = $('#v-code'), wrap = root.querySelector('.codewrap'), gut = $('#codeGut'), sp = root.querySelector('.codebar .vsep');
    wrap.parentElement.insertBefore(h('div', {id: 'codeDbg', class: 'codedbg hidden'}), wrap); if (sp) sp.before(btn('Hata ayıkla ▾', ideDbgMenu, '', 'codeDbgBtn')); if (sp) sp.after(btn('Git ▾', e => { const r = e.target.getBoundingClientRect(), it = [{t: 'Anahat (Ctrl+Shift+O)', fn: ideOutlineOpen}, {t: 'Tanıma git (F12)', fn: () => { const w = ideWord(ed); ideGotoDef(w && w.w); }}, {t: 'Dosyalarda ara (Ctrl+Shift+F)', fn: () => ideFindFiles()}, {t: 'Kullanımları bul (Shift+F12)', fn: () => { const w = ideWord(ed); ideFindFiles(w && w.w); }}, '-', {t: 'Yeniden adlandır (F2)', fn: ideRename}, {t: 'Girintiyi düzelt (Ctrl+I)', fn: () => ideReindent(ed)}, {t: 'İşlev yardımı (F1)', fn: () => { const w = ideWord(ed); w ? ideHelp(w.w) : codeFuncDialog(); }}, {t: 'Kısayollar', fn: ideKeys}]; for (const q of it) if (q !== '-') q.noic = true; ctxMenu(r.left, r.bottom + 2, it); }, '', 'codeGoBtn'));
    gut.style.pointerEvents = 'auto'; const lineAt = e => { const r = gut.getBoundingClientRect(), lh = parseFloat(getComputedStyle(ed).lineHeight) || 19; return Math.floor((e.clientY - r.top - 6 + ed.scrollTop) / lh) + 1; }, nl = () => ed.value.split('\n').length; gut.title = 'Tıkla: kesme noktası · Sağ tık: koşul'; gut.addEventListener('click', e => { const l = lineAt(e); if (l >= 1 && l <= nl()) ideToggleBp(l); }); gut.addEventListener('contextmenu', e => { e.preventDefault(); const l = lineAt(e); if (l >= 1 && l <= nl()) ideBpMenu(l, e.clientX, e.clientY); });
    let prev = ed.value; ed.addEventListener('beforeinput', () => { prev = ed.value; }); ed.addEventListener('input', () => { ideShiftBps(prev, ed.value); prev = ed.value; ideSigHint(); }); ed.addEventListener('keyup', e => { if (/^Arrow|Home|End/.test(e.key)) ideSigHint(); }); ed.addEventListener('click', e => { ideSigHint(); if (e.ctrlKey || e.metaKey) { const w = ideWord(ed); ideGotoDef(w && w.w); } }); ed.addEventListener('blur', () => { const b = $('#codeSig'); if (b) b.classList.add('hidden'); }); ed.addEventListener('scroll', () => { const b = $('#codeSig'); if (b) b.classList.add('hidden'); }); let ht = 0; ed.addEventListener('mousemove', e => { clearTimeout(ht); ht = setTimeout(() => ideHover(e), 80); });
    ed.addEventListener('keydown', e => ideEdKey(e, ed), true); const c = $('#codeCmd'); const ta = h('textarea', {id: 'codeCmd', class: 'codecmd', rows: 1, spellcheck: 'false', autocomplete: 'off', placeholder: 'Komut yazın · Tab tamamlar · ↑ geçmiş · Shift+Enter yeni satır'}); c.replaceWith(ta); ta.addEventListener('keydown', ideCmdKey, true); ta.addEventListener('blur', () => setTimeout(ideCmdAcClose, 150)); $('#codeCon').addEventListener('mouseup', () => { const s = window.getSelection(); if (!s || s.isCollapsed) ta.focus(); }); codeRefreshEd();
  };
  window.addEventListener('keydown', e => { if (S.view !== 'code') return; const P = IDE.pause; if (P && e.key === 'F5') { e.preventDefault(); e.stopImmediatePropagation(); ideCmd({c: e.shiftKey ? 'quit' : 'cont'}); } else if (e.key === 'F10') { e.preventDefault(); e.stopImmediatePropagation(); if (P) ideCmd({c: 'over'}); else if (!CODE.running) { IDE.step = true; codeRun('all'); } } else if (e.key === 'F11' && P) { e.preventDefault(); e.stopImmediatePropagation(); ideCmd({c: e.shiftKey ? 'out' : 'in'}); } else if (e.key === 'F1') { e.preventDefault(); const ed = $('#codeEd'), w = document.activeElement === ed ? ideWord(ed) : null; w && ideSigOf(w.w) ? ideHelp(w.w) : codeFuncDialog(); } }, true);
})();
function ideReindent(ed) { const v = ed.value, a = ed.selectionStart, b = ed.selectionEnd, r = ideIndent(v); if (b > a) { const L0 = v.slice(0, a).split('\n').length - 1, L1 = v.slice(0, b).split('\n').length - 1, x = v.split('\n'), y = r.split('\n'); for (let i = L0; i <= L1; i++) x[i] = y[i]; ideReplaceAll(ed, x.join('\n')); } else ideReplaceAll(ed, r); }
function ideEdKey(e, ed) {
  const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (e.key === 'F12') { eat(); const w = ideWord(ed); if (e.shiftKey) ideFindFiles(w && w.w); else ideGotoDef(w && w.w); } else if (e.key === 'F2') { eat(); ideRename(); } else if (ctrl && e.shiftKey && k === 'o') { eat(); ideOutlineOpen(); } else if (ctrl && e.shiftKey && k === 'f') { eat(); const s = ed.value.slice(ed.selectionStart, ed.selectionEnd); ideFindFiles(s && !s.includes('\n') ? s : ''); } else if (ctrl && !e.shiftKey && k === 'i') { eat(); ideReindent(ed); } else if (ctrl && !e.shiftKey && k === 'd') { eat(); ideLineOp(ed, 'dup'); } else if (ctrl && e.shiftKey && k === 'k') { eat(); ideLineOp(ed, 'del'); } else if (e.altKey && !ctrl && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { eat(); ideLineOp(ed, e.key === 'ArrowUp' ? 'up' : 'down'); } else if (e.key === 'F9' && ctrl) { eat(); ideToggleBp(ed.value.slice(0, ed.selectionStart).split('\n').length); } else if (e.key === 'Escape') { const b = $('#codeSig'); if (b && !b.classList.contains('hidden')) b.classList.add('hidden'); if (IDE.pause) { eat(); } }
}
function ideStack(err, run) { const o = $('#codeOut'); if (!o || !err.stack.length) return; for (const f of err.stack.slice(0, 12)) { const file = f.file || (run && run.label) || ''; if (!file || file === '>>') continue; o.append(h('span', {class: 'cerr'}, '    '), h('button', {class: 'mini noic lnk', onclick: () => ideShow(file, f.line).then(() => { const i = CODE.docs.findIndex(d => ideKey(d.name) === ideKey(file)); if (i >= 0) ideGo(i, f.line); })}, `${f.name} — ${file}:${f.line}`), '\n'); } const c = o.parentElement; if (c) c.scrollTop = c.scrollHeight; }
function ideKeys() { modal('Kısayollar', h('table', {class: 'wst'}, [['F5', 'Çalıştır / devam et'], ['F9', 'Seçimi çalıştır'], ['Ctrl+Enter', 'Bölümü çalıştır'], ['F10 · F11 · Shift+F11', 'Adım · içine gir · dışına çık'], ['Shift+F5', 'Hata ayıklamayı bitir'], ['Ctrl+F9', 'Kesme noktası koy / kaldır'], ['F1', 'İmleçteki işlevin yardımı'], ['F2', 'Yeniden adlandır'], ['F12 · Ctrl+tık', 'Tanıma git'], ['Shift+F12', 'Kullanımları bul'], ['Ctrl+Shift+O', 'Anahat'], ['Ctrl+Shift+F', 'Dosyalarda ara'], ['Ctrl+Boşluk', 'Tamamlama'], ['Ctrl+I', 'Girintiyi düzelt'], ['Ctrl+D · Ctrl+Shift+K', 'Satırı çoğalt · sil'], ['Alt+↑ / ↓', 'Satırı taşı'], ['Ctrl+R / Ctrl+T', 'Yorum yap / kaldır'], ['Ctrl+F · Ctrl+H · Ctrl+G', 'Bul · değiştir · satıra git']].map(([a, b]) => h('tr', null, h('td', {class: 'b'}, a), h('td', null, b)))), [{t: 'Kapat'}]); }
