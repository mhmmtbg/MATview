/* Rapor öğeleri: kalıcı depo, düzenleme penceresi, otomatik altyazı ve grafikten tablo (tepe değerleri, zaman aralığı özeti, imleç ölçümleri).
   Öğeler yalnız bu bilgisayarda, uygulamanın kendi tarayıcı deposunda (IndexedDB) tutulur: pencere yenilense / kapansa da kaybolmaz.
   Her öğe ayrı kayıttır; iki MATView penceresi açıkken biri ötekinin eklediğini silmez, pencereye dönünce listeler birleşir. */
const REPDB = {p: null, saved: new Map(), t: 0, ready: false, off: false};
const repSig = (it, i) => JSON.stringify([i, it.title, it.note, !!it.half, it.body, it.head, it.rows, it.url ? it.url.length + it.url.slice(-40) : 0]);
const repUid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
function repDb() { return REPDB.p || (REPDB.p = new Promise((res, rej) => { try { const r = indexedDB.open('matview-rapor', 1); r.onupgradeneeded = () => r.result.createObjectStore('oge', {keyPath: 'id'}); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } })); }
function repIds() { for (const it of REP.items) if (!it.id) it.id = repUid(); }
function repSave() { repIds(); if (!REPDB.ready || REPDB.off) return; clearTimeout(REPDB.t); REPDB.t = setTimeout(repFlush, 250); }
async function repFlush() {
  clearTimeout(REPDB.t); REPDB.t = 0; if (REPDB.off || !REPDB.ready) return;
  try {
    const db = await repDb(), st = db.transaction('oge', 'readwrite').objectStore('oge'), now = new Map();
    REP.items.forEach((it, i) => { const sg = repSig(it, i); now.set(it.id, sg); if (REPDB.saved.get(it.id) !== sg) st.put({id: it.id, ord: i, it}); });
    for (const id of REPDB.saved.keys()) if (!now.has(id)) st.delete(id);
    REPDB.saved = now;
  } catch (e) { REPDB.off = true; if (typeof logErr === 'function') logErr('rapor deposu', e.message || String(e)); }
}
// depodaki liste ile birleştirir (açılışta ve pencereye dönünce)
async function repSync() {
  if (REPDB.off || REPDB.t) return;
  try {
    const db = await repDb(), rows = await new Promise((res, rej) => { const r = db.transaction('oge').objectStore('oge').getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    repIds(); const have = new Set(REP.items.map(x => x.id)), inDb = new Set(rows.map(r => r.id)), add = rows.filter(r => !have.has(r.id) && !REPDB.saved.has(r.id)).sort((a, b) => a.ord - b.ord);
    const gone = REP.items.filter(x => REPDB.saved.has(x.id) && !inDb.has(x.id)), first = !REPDB.ready; REPDB.ready = true;
    if (add.length || gone.length) { const G = new Set(gone), A = add.map(r => r.it), K = REP.items.filter(x => !G.has(x)); REP.items = first ? A.concat(K) : K.concat(A); for (const g of gone) REPDB.saved.delete(g.id); repRefreshList(); } else if (first && REP.items.length) repSave();
  } catch (_) { REPDB.off = true; REPDB.ready = true; }
}
window.addEventListener('DOMContentLoaded', () => setTimeout(repSync, 0));
window.addEventListener('focus', () => { if (REPDB.ready) repSync(); }); window.addEventListener('pagehide', () => { if (REPDB.t) repFlush(); });

/* ---- numara ve altyazı ---- */
function repNums() { let f = 0, t = 0; return REP.items.map(it => it.type === 'fig' ? 'Şekil ' + ++f : it.type === 'table' ? 'Tablo ' + ++t : 'Metin'); }
const repN = v => fmtNum(v, 5).replace('.', ',');
const repList = L => L.length <= 3 ? L.join(', ') : L.slice(0, 3).join(', ') + ' ve ' + (L.length - 3) + ' parametre daha';
function repNames(P) { const L = []; for (const ax of P.axes) for (const t of ax.traces) if (t.visible !== false && !t.noLegend) { const n = P.lgFull ? t.label : shortLabels(ax.traces.filter(q => !q.noLegend)).get(t) || t.label; if (!L.includes(n)) L.push(n); } return L; }
// grafiğin kendisinden altyazı: görünüm – parametreler (görünen aralık)
function repCaption(T) {
  if (T === S.specView) return 'Spektrogram' + (T.chName ? ' – ' + T.chName : '') + ` (${repN(T.xlim[0])}–${repN(T.xlim[1])} s)`;
  const ttl = [...new Set(T.axes.map(a => a.title).filter(Boolean))], nm = repList(repNames(T)), xl = T.axes[0].xlim, base = VIEWNAME_TR[S.view] || 'Grafik';
  return base + (ttl.length === 1 ? ' – ' + ttl[0] : '') + (nm ? ' – ' + nm : '') + (S.view === 'time' ? ` (${repN(xl[0])}–${repN(xl[1])} s)` : S.view === 'spec' ? ` (${repN(xl[0])}–${repN(xl[1])} Hz)` : '');
}
function repAdd(its) {
  its = [].concat(its); if (!its.length) return; REP.items.push(...its); repRefreshList(); const n = repNums(), a = n.slice(-its.length);
  toast(`Rapora eklendi: ${a.length > 1 ? a[0] + ' … ' + a[a.length - 1] : a[0]} · raporda ${REP.items.length} öğe`, 5000, {t: 'Raporu düzenle', fn: repOpen});
}

/* ---- grafikten tablo ---- */
// spektrum (ve benzeri) sayfasında otomatik işaretlenen tepeler
function repAddPeaks() {
  const P = S.specPlot, rows = []; let yl = '', xl = 'Frekans (Hz)'; const info = new Set(), names = [], many = P.axes.length > 1;
  P.axes.forEach((ax, ai) => { for (const t of ax.traces) {
    if (t.visible === false || t.noLegend || !t.x || !t.y || t.dash && t.profileId) continue;
    const pk = (t.peaks && t.peaks.length ? t.peaks : findPeaks(t.x, t.y, num('spPkN') || 3)).slice().sort((a, b) => b.y - a.y); if (!pk.length) continue;
    yl = yl || ax.ylabel; if (!names.includes(t.label)) names.push(t.label); if (t.df) info.add('Δf = ' + repN(t.df) + ' Hz');
    pk.forEach((p, i) => rows.push([...(many ? [String(ai + 1)] : []), t.label, String(i + 1), repN(p.x), repN(p.y), ...(many ? [ax.ylabel || ''] : [])]));
  } });
  if (!rows.length) return toast('Önce spektrum hesaplayın');
  const head = many ? ['Grafik', 'Parametre', 'Sıra', xl, 'Değer', 'Birim'] : ['Parametre', 'Sıra', xl, yl || 'Değer'];
  repAdd({type: 'table', title: 'Spektrum tepe değerleri – ' + repList(names), head, rows, note: 'Tepeler her parametrede büyükten küçüğe sıralıdır.' + (info.size ? ' Frekans çözünürlüğü: ' + [...info].join('; ') + '.' : '')});
}
// görünen aralık eşit adımlara bölünür; her satır o adımdaki en küçük / en büyük (zamanlarıyla), ortalama, RMS, std
const REP_SEG = [['min', 'Min'], ['tmin', 'Min zamanı (s)'], ['max', 'Maks'], ['tmax', 'Maks zamanı (s)'], ['mean', 'Ortalama'], ['rms', 'RMS'], ['std', 'Std'], ['pp', 'Tepe-tepe'], ['n', 'Örnek']];
function repSegStats(ch, i0, i1) {
  const d = ch.data, del = ch.del; let n = 0, s = 0, q = 0, mn = Infinity, mx = -Infinity, a = -1, b = -1;
  for (let i = i0; i < i1; i++) { if (del && del[i]) continue; const v = d[i]; if (!isFinite(v)) continue; n++; s += v; q += v * v; if (v < mn) { mn = v; a = i; } if (v > mx) { mx = v; b = i; } }
  if (!n) return null; const m = s / n; let w = 0; for (let i = i0; i < i1; i++) { if (del && del[i]) continue; const v = d[i]; if (isFinite(v)) w += (v - m) * (v - m); }
  return {n, min: mn, max: mx, tmin: ch.t(a), tmax: ch.t(b), mean: Math.abs(m) < 1e-12 * Math.max(Math.abs(mn), Math.abs(mx)) ? 0 : m, rms: Math.sqrt(q / n), std: Math.sqrt(w / n), pp: mx - mn};
}
function repSegTable(tr, ax, nRows, cols) {
  const ch = tr.ch, last = ch.n - 1, lo = Math.max(ax.xlim[0], ch.t(0)), hi = Math.min(ax.xlim[1], ch.t(last)); if (!(hi > lo)) return null;
  const step = niceTicks(lo, hi, nRows).step, ed = [lo]; for (let k = Math.floor(lo / step + 1e-9) + 1; k * step < hi - step * 1e-6; k++) ed.push(+(k * step).toPrecision(12)); ed.push(hi);
  const at = t => Math.max(0, Math.min(ch.n, Math.ceil(ch.timeIdx(t) - 1e-6))), C = REP_SEG.filter(([k]) => cols.includes(k)), f = (r, k) => r ? k === 'n' ? fmtCnt(r.n) : repN(r[k]) : '—';
  const dg = Math.max(0, Math.min(9, 1 - Math.floor(Math.log10(step)))), ft = v => String(+v.toFixed(dg)).replace('.', ','), rows = [];
  const cell = r => C.map(([k]) => k === 'tmin' || k === 'tmax' ? r ? String(+r[k].toFixed(dg + 2)).replace('.', ',') : '—' : f(r, k));
  for (let j = 0; j < ed.length - 1; j++) rows.push([ft(ed[j]) + ' – ' + ft(ed[j + 1]), ...cell(repSegStats(ch, at(ed[j]), j === ed.length - 2 ? Math.min(ch.n, at(hi) + 1) : at(ed[j + 1])))]);
  rows.push(['Tüm aralık', ...cell(repSegStats(ch, at(lo), Math.min(ch.n, at(hi) + 1)))]);
  const u = ch.unit || (ch.kind === 'vib' ? 'g' : '');
  return {type: 'table', title: `${tr.label}${u ? ' (' + u + ')' : ''} – zaman aralığı özeti (${ft(lo)}–${ft(hi)} s)`, head: ['Zaman aralığı (s)', ...C.map(c => c[1])], rows, note: `Her satır ${ft(step)} s’lik kesimdir; değerler kesimdeki tüm örneklerden hesaplanmıştır (seyreltme yok), silinen noktalar dışarıdadır.` + (cols.includes('std') ? ' Std, ortalaması çıkarılmış RMS’tir (titreşimde Grms).' : '')};
}
function repSegDlg() {
  const L = []; S.plot.axes.forEach((ax, i) => ax.traces.forEach(t => { if (t.ch && t.visible) L.push({ax, t, i}); })); if (!L.length) return toast('Zaman grafiğinde görünür iz yok');
  let o = {n: 20, c: ['min', 'tmin', 'max', 'tmax', 'mean', 'rms']}; try { o = Object.assign(o, JSON.parse(localStorage.getItem('mv.repseg') || '{}')); } catch (_) {}
  const act = activeTrace(), cks = L.map(q => h('input', {type: 'checkbox', checked: L.length <= 4 || q.t === act})), cc = REP_SEG.map(([k]) => h('input', {type: 'checkbox', checked: o.c.includes(k)}));
  const nIn = h('input', {type: 'number', min: 2, max: 200, step: 1, value: o.n, style: 'width:80px'}), info = h('div', {class: 'note'});
  const upd = () => { const q = L.find((_, i) => cks[i].checked) || L[0], n = Math.max(2, Math.min(200, Math.round(+nIn.value) || 20)), T = q.t.ch.data ? repSegTable(q.t, q.ax, n, ['min']) : null; info.textContent = T ? `Görünen aralık: parametre başına ${T.rows.length - 1} satır + toplam satırı. Daha dar aralık için önce grafikte yakınlaştırın.` : ''; };
  nIn.oninput = upd; cks.forEach(c => { c.onchange = upd; });
  const col = (els, txt) => h('div', {class: 'repPick'}, els.map((e, i) => h('label', {class: 'pmchk'}, e, txt(i))));
  modal('Değer tablosu – görünen aralık', h('div', null, h('div', {class: 'note'}, 'Görünen zaman aralığı eşit kesimlere bölünür; her kesimin değerleri bir satır olur. Her parametre ayrı tablodur.'),
    fr('Yaklaşık satır sayısı', nIn), info, h('h4', null, 'Parametreler'), col(cks, i => (S.plot.axes.length > 1 ? (L[i].i + 1) + '. grafik · ' : '') + L[i].t.label), h('h4', null, 'Sütunlar'), col(cc, i => REP_SEG[i][1])),
  [{t: 'Rapora ekle', primary: true, fn: () => {
    const c = REP_SEG.filter((_, i) => cc[i].checked).map(q => q[0]), n = Math.max(2, Math.min(200, Math.round(+nIn.value) || 20)), pick = L.filter((_, i) => cks[i].checked); if (!pick.length || !c.length) { toast('En az bir parametre ve bir sütun seçin'); return false; }
    try { localStorage.setItem('mv.repseg', JSON.stringify({n, c})); } catch (_) {}
    (async () => { const out = []; for (const q of pick) { await ensureLoaded(q.t.ch); const T = repSegTable(q.t, q.ax, n, c); if (T) out.push(T); } if (out.length) repAdd(out); else toast('Görünen aralıkta veri yok'); })();
  }}, {t: 'Vazgeç'}]); upd();
}
function repAddCursors() { const m = curPlot().cursors.length ? curPlot().cursorStats() : null; if (!m) return toast('Önce imleç koyun'); const P = curPlot(), xn = P.opts.xName === 'f' ? 'Frekans (Hz)' : P.opts.xName === 't' ? 'Zaman (s)' : 'x';
  const out = [{type: 'table', title: 'İmleç değerleri', head: ['İmleç', 'Parametre', xn, 'Değer'], rows: m.rows.map(r => [r.name, r.label, repN(r.x), repN(r.y)]), note: ''}];
  if (m.pairs.length) out.push({type: 'table', title: 'İmleçler arası ölçümler', head: ['Aralık', 'ΔX', 'ΔY', 'Ortalama', 'RMS', 'Tepe-tepe', 'Örnek'], rows: m.pairs.map(p => [P.cursorName(p.a) + ' → ' + P.cursorName(p.b), repN(p.dx), repN(p.dy), p.n ? repN(p.mean) : '—', p.n ? repN(p.rms) : '—', p.n ? repN(p.pp) : '—', p.n ? fmtCnt(p.n) : '—']), note: ''}); repAdd(out); }
// Dışa aktar menüsü: o an açık görünüme uygun rapor seçenekleri
function repMenu() {
  const it = [{t: 'Rapora ekle (grafik)', ic: 'report', fn: repAddView}];
  if (S.view === 'time') it.push({t: 'Değer tablosunu rapora ekle…', ic: 'table', fn: repSegDlg}, {t: 'İstatistik özetini rapora ekle', ic: 'chart', fn: repAddStats});
  if (S.view === 'spec') it.push({t: 'Tepe değerleri tablosunu rapora ekle', ic: 'table', fn: repAddPeaks});
  const P = ['time', 'spec', 'xy'].includes(S.view) && curPlot(); if (P && P.cursors.length) it.push({t: 'İmleç ölçümlerini rapora ekle', ic: 'pos', fn: repAddCursors});
  it.push({t: `Raporu düzenle… (${REP.items.length} öğe)`, ic: 'pen', fn: repOpen}, '-'); return it;
}

/* ---- düzenleme ---- */
function repDel(i) { const it = REP.items[i], nm = repNums()[i]; REP.items.splice(i, 1); repRefreshList(); toast(`${nm} rapordan çıkarıldı`, 7000, {t: 'Geri al', fn: () => { const c = Object.assign({}, it, {id: repUid()}); REP.items.splice(Math.min(i, REP.items.length), 0, c); repRefreshList(); }}); }
function repClear() { if (!REP.items.length) return; const L = REP.items; REP.items = []; repRefreshList(); toast(`Rapor boşaltıldı (${L.length} öğe)`, 9000, {t: 'Geri al', fn: () => { REP.items = L.map(x => Object.assign({}, x, {id: repUid()})).concat(REP.items); repRefreshList(); }}); }
function repOpen() {
  modal('Rapor', h('div', null, h('div', {class: 'note'}, 'Öğeler eklendikleri sırayla durur: ⠿ ile sürükleyin, altyazıyı değiştirin, ✎ ile düzenleyin, × ile çıkarın. Şekil ve tablo numaraları ile ilk sayfadaki listeler kendiliğinden güncellenir. Liste bu bilgisayarda saklanır; program kapanıp açılsa da durur.'),
    h('div', {class: 'btns'}, btn('Not / metin ekle', repAddText), btn('Listeyi temizle', repClear)), h('div', {class: 'repListBox wide'})), [{t: 'Kapat'}, {t: 'Raporu oluştur', primary: true, fn: () => { setTimeout(() => repMetaDialog(true), 0); }}]);
  repRefreshList();
}
function repEdit(i) {
  const it = REP.items[i]; if (!it) return; const nm = repNums()[i], back = () => setTimeout(repOpen, 0);
  const ti = h('input', {type: 'text', value: it.title || '', style: 'width:100%'}), nt = h('textarea', {rows: 2, style: 'width:100%'}, it.note || ''), top = [fr(nm === 'Metin' ? 'Başlık' : nm + ':', ti)];
  if (it.type === 'text') { const b = h('textarea', {rows: 12, style: 'width:100%'}, it.body || ''); return modal('Metni düzenle', h('div', null, top, b), [{t: 'Kaydet', primary: true, fn: () => { it.title = ti.value.trim(); it.body = b.value; repRefreshList(); back(); }}, {t: 'Vazgeç', fn: back}]); }
  if (it.type === 'fig') {
    let url = it.url, ar = it.ar; const im = h('img', {src: url, class: 'repBig'}), T = exportTarget(), can = T && (T === S.specView ? T.spec : T.axes.length);
    return modal(nm + ' – düzenle', h('div', null, top, fr('Açıklama', nt), im, can ? h('div', {class: 'btns'}, btn('Görseli açık görünümle değiştir', () => { const c = T.toPNG(2, true); url = c.toDataURL('image/png'); ar = c.height / c.width; im.src = url; })) : ''),
      [{t: 'Kaydet', primary: true, fn: () => { Object.assign(it, {title: ti.value.trim(), note: nt.value.trim(), url, ar}); repRefreshList(); back(); }}, {t: 'Vazgeç', fn: back}]);
  }
  // tablo: hücreler doğrudan yazılır; satır / sütun çıkarılır, satır eklenir
  let H = it.head.slice(), R = it.rows.map(r => H.map((_, k) => r[k] ?? '')); const box = h('div', {class: 'repTbl'});
  const cell = (v, set) => h('input', {type: 'text', value: v, oninput: e => set(e.target.value)});
  const draw = () => box.replaceChildren(h('table', {class: 'tbl'}, h('thead', null, h('tr', null, H.map((x, k) => h('th', null, cell(x, v => { H[k] = v; }))), h('th')), h('tr', null, H.map((_, k) => h('th', null, H.length > 1 ? h('button', {class: 'noic', title: 'Sütunu çıkar', onclick: () => { H.splice(k, 1); R.forEach(r => r.splice(k, 1)); draw(); }}, '×') : '')), h('th'))),
    h('tbody', null, R.slice(0, 300).map((r, j) => h('tr', null, r.map((x, k) => h('td', null, cell(x, v => { r[k] = v; }))), h('td', null, h('button', {class: 'noic', title: 'Satırı çıkar', onclick: () => { R.splice(j, 1); draw(); }}, '×')))))), R.length > 300 ? h('div', {class: 'note'}, `İlk 300 satır gösteriliyor (toplam ${R.length})`) : ''); draw();
  modal(nm + ' – düzenle', h('div', null, top, box, h('div', {class: 'btns'}, btn('Satır ekle', () => { R.push(H.map(() => '')); draw(); })), fr('Açıklama', nt)), [{t: 'Kaydet', primary: true, fn: () => { Object.assign(it, {title: ti.value.trim(), note: nt.value.trim(), head: H, rows: R}); repRefreshList(); back(); }}, {t: 'Vazgeç', fn: back}]);
}
