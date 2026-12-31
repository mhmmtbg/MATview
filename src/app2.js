/* ===== Uygulama: paneller, analiz, akustik, çıktı, başlatma ===== */
const fr = (label, ...c) => h('div', {class: 'fr'}, h('label', null, label), ...c);
const numIn = (id, v, o = {}) => h('input', {type: 'number', id, value: v, step: o.step ?? 'any', min: o.min, max: o.max, placeholder: o.placeholder, title: o.title});
const selIn = (id, opts, v) => h('select', {id}, opts.map(([val, txt]) => h('option', {value: val, selected: String(val) === String(v)}, txt)));
const chkIn = (id, label, on) => h('div', {class: 'fr chk'}, h('label', {for: id}, label), h('input', {type: 'checkbox', id, checked: on}));
const num = id => parseFloat($('#' + id).value), sv = id => $('#' + id).value, ck = id => $('#' + id).checked;
const card = (title, ...c) => h('div', {class: 'card'}, h('h4', null, title), ...c);
const btn = (t, fn, cls, id) => h('button', {class: cls || '', onclick: fn, id}, t);

const TABS = [['traces', 'İzler'], ['clean', 'Temizle'], ['analyze', 'Analiz'], ['expr', 'Formül'], ['acoustic', 'Akustik'], ['unv', 'UNV'], ['feat', 'Veri'], ['qual', 'Kalite'], ['test', 'Test'], ['tools', 'Araçlar'], ['output', 'Çıktı']];
function buildRight() {
  const tabs = $('#rtabs'), body = $('#rbody'); tabs.replaceChildren(); body.replaceChildren(); S.panels = {};
  const builders = {traces: buildTraces, clean: buildClean, analyze: buildAnalyze, expr: buildExpr, acoustic: buildAcoustic, unv: buildUnv, feat: buildFeat, qual: buildQual, test: buildTest, tools: buildTools, output: buildOutput};
  for (const [k, t] of TABS) {
    tabs.append(h('button', {class: k === S.tab ? 'on' : '', 'data-t': k, 'data-ic': k, role: 'tab', title: k === 'unv' ? 'UNV içe aktarma ve profil karşılaştırma' : t, onclick: () => rtabClick(k)}, h('span', {class: 'tl'}, t)));
    const p = builders[k](); p.id = 'p-' + k; if (k !== S.tab) p.classList.add('hidden'); body.append(p); S.panels[k] = p;
  }
}
function buildTools() { const r = h('div'); for (const c of toolsCards()) r.append(c); if (typeof extraToolCards === 'function') for (const c of extraToolCards()) r.append(c); return r; }
// Sağ panel: dikey simge çubuğu. Simgeye tık: paneli o sekmeyle açar; açık sekmenin simgesine (ya da ») tık: simge
// durumuna küçültür. Bir işlem sekme açtığında (setTab) panel de açılır.
function setTab(k, keep) {
  S.tab = k; for (const b of $('#rtabs').children) b.classList.toggle('on', b.dataset.t === k); for (const t in S.panels) S.panels[t].classList.toggle('hidden', t !== k);
  const tt = TABS.find(x => x[0] === k), rt = $('#rtitle'); if (rt && tt) rt.textContent = tt[1];
  if (!keep && typeof PANES !== 'undefined' && PANES.railR) railR(false);
}
function rtabClick(k) { if (typeof PANES !== 'undefined' && !PANES.railR && !PANES.hideR && k === S.tab) return railR(true); setTab(k); }

/* ---------- İzler ---------- */
function buildTraces() {
  const r = h('div');
  r.append(card('Grafik',
    chkIn('linkX', 'X eksenlerini bağla (linkaxes)', true), chkIn('gridOn', 'Izgara', true), chkIn('legendOn', 'Gösterge', true),
    fr('X aralığı (s)', numIn('xmin', 0), numIn('xmax', 1)),
    fr('Titreşim lejantı', selIn('grmsMode', [['off', 'Grms yok'], ['all', 'Grms (tüm kayıt)'], ['vis', 'Grms (görünen aralık)']], 'off')), chkIn('grmsDc', 'Grms için DC (ortalama) çıkar', true),
    h('div', {class: 'btns'}, btn('Uygula', applyXlim), btn('Tümünü sığdır', () => S.plot.fitAll()), btn('Yeni alt grafik', () => { const ax = S.plot.addAxes(); S.plot.active = ax; refreshAll(); }), btn('Grafiği temizle', clearPlot, 'danger'))));
  r.append(h('div', {id: 'axesList'}));
  r.append(card('Aktif iz', h('div', {id: 'trInfo', class: 'note'}, 'İz seçilmedi'), fr('Örnekleme (Hz)', numIn('fsIn', '', {min: 0}), btn('Uygula', applyFs)), h('div', {class: 'note'}, 'Kanal zaman ekseni cnt sayacından türetilir; fs buradan elle düzeltilebilir.')));
  setTimeout(() => {
    $('#linkX').onchange = e => { S.plot.linkX = e.target.checked; if (S.plot.linkX && S.plot.axes.length) { const x = S.plot.axes[0].xlim; for (const a of S.plot.axes) a.xlim = x.slice(); } S.plot.invalidate(); };
    $('#gridOn').onchange = e => { for (const P of [S.plot, S.specPlot, S.xyPlot]) if (P) { P.grid = e.target.checked; P.invalidate(); } };
    $('#grmsMode').onchange = e => { S.plot.grms.mode = e.target.value; S.plot.invalidate(); S.specPlot.invalidate(); }; $('#grmsDc').onchange = e => { S.plot.grms.dc = e.target.checked; S.plot.invalidate(); S.specPlot.invalidate(); };
    $('#legendOn').onchange = e => { S.plot.legend = e.target.checked; S.plot.invalidate(); };
  });
  return r;
}
function applyXlim() { const ax = activeAxes(); if (!ax) return; S.plot.setXlim(ax, num('xmin'), num('xmax')); S.plot.invalidate(); syncLimits(); }
function clearPlot() {
  S.plot.axes.slice().forEach(a => S.plot.removeAxes(a)); S.plot.active = null; S.colorIdx = 0; pinsClear(S.plot); if (S.specPlot) pinsClear(S.specPlot);
  if (S.specPlot) { S.specPlot.axes.slice().forEach(a => S.specPlot.removeAxes(a)); S.specPlot.active = null; S.specPlot.harm = null; S.specPlot.invalidate(); }   // spektrum görünümü de temizlenir
  if (S.specView && S.specView.spec) { S.specView.spec = null; S.specView.rebuild && S.specView.rebuild(); S.specView.dirty = true; }
  for (const id of ['spInfo', 'ocInfo', 'srInfo', 'frInfo']) { const e = $('#' + id); if (e && e.textContent) e.textContent = ''; }
  if (S.xyKeep) { S.xyKeep = false; S.xyPlot.axes.slice().forEach(a => S.xyPlot.removeAxes(a)); S.xyPlot.invalidate(); if (typeof syncFeatUI === 'function') syncFeatUI(); }
  if (S.view !== 'time') switchView('time'); refreshAll();
}
function applyFs() { const tr = activeTrace(); const v = num('fsIn'); if (!tr || !(v > 0)) return; tr.ch.setFs(v); S.plot.fitAll(true); refreshAll(); toast('Örnekleme frekansı güncellendi'); }
function refreshAll() { refreshAxesUI(); refreshTraceInfo(); updateStats(); S.plot.invalidate(); uiChanged(); }
// Bellek göstergesi ve seçim listeleri (hesap kaynağı, FRF/rezonans çiftleri, MAT kartı): değişiklik olunca bir sonraki karede tek sefer
let _uiPend = 0;
function uiChanged() {
  if (_uiPend) return;
  _uiPend = requestAnimationFrame(() => {
    _uiPend = 0;
    try {
      let b = 0; for (const f of allFiles()) for (const c of f.channels) if (c.data) b += c.data.length * 8;
      const t = 'Bellekteki veri: ' + (b / 1048576).toFixed(0) + ' MB', el = $('#st1'); if (el && el.textContent !== t) el.textContent = t;
      if (typeof refreshCalcUI === 'function') refreshCalcUI(); if (typeof refreshFrfPick === 'function') refreshFrfPick(); refreshAcSrc(); if (typeof refreshMatCard === 'function') refreshMatCard(); if (typeof refreshRezPick === 'function') refreshRezPick();
    } catch (e) { if (typeof logErr === 'function') logErr('arayüz', e.message, e.stack); }
  });
}
function refreshAxesUI() {
  const box = $('#axesList'); if (!box) return; box.replaceChildren();
  S.plot.axes.forEach((ax, i) => {
    const traces = ax.traces.map((tr, k) => h('div', {class: 'trace' + (k === (ax.active || 0) ? ' act' : '')},
      h('input', {type: 'color', value: tr.color, oninput: e => { tr.color = e.target.value; S.plot.invalidate(); }}),
      h('span', {class: 'nm', title: tr.label, onclick: () => { ax.active = k; S.plot.active = ax; refreshAxesUI(); refreshTraceInfo(); updateStats(); }}, tr.label),
      h('select', {title: 'Çizgi kalınlığı', onchange: e => { tr.width = parseFloat(e.target.value); S.plot.invalidate(); }}, [0.75, 1, 1.5, 2, 3].map(w => h('option', {value: w, selected: w === (tr.width || 1)}, w))),
      h('input', {type: 'checkbox', checked: tr.visible, title: 'Göster/gizle', onchange: e => { tr.visible = e.target.checked; S.plot.invalidate(); updateStats(); }}),
      h('button', {title: 'İzi kaldır', onclick: () => { ax.traces.splice(k, 1); ax.active = 0; if (!ax.traces.length && S.plot.axes.length > 0) S.plot.removeAxes(ax); S.plot.clearSelection(); refreshAll(); }}, '×')));
    box.append(h('div', {class: 'card'}, h('h4', null, 'Alt grafik ' + (i + 1), ' ', h('button', {style: 'float:right;padding:0 6px', onclick: () => { S.plot.removeAxes(ax); refreshAll(); }}, 'Sil')),
      fr('Başlık', h('input', {type: 'text', value: ax.title, oninput: e => { ax.title = e.target.value; S.plot.invalidate(); }})),
      fr('Y etiketi', h('input', {type: 'text', value: ax.ylabel, oninput: e => { ax.ylabel = e.target.value; S.plot.invalidate(); }})),
      fr('Y aralığı', h('input', {type: 'number', step: 'any', 'data-ax': i, 'data-k': 'y0', value: ax.ylim[0], onchange: e => { S.plot.setYlim(ax, parseFloat(e.target.value), ax.ylim[1]); S.plot.invalidate(); refreshAxesUI(); }}), h('input', {type: 'number', step: 'any', 'data-ax': i, 'data-k': 'y1', value: ax.ylim[1], onchange: e => { S.plot.setYlim(ax, ax.ylim[0], parseFloat(e.target.value)); S.plot.invalidate(); refreshAxesUI(); }})),
      h('div', {class: 'fr chk'}, h('label', null, 'Y eksenini otomatik ölçekle'), h('input', {type: 'checkbox', checked: ax.yAuto, onchange: e => { ax.yAuto = e.target.checked; S.plot.invalidate(); }})),
      h('div', {class: 'fr chk'}, h('label', null, 'Y log ölçek'), h('input', {type: 'checkbox', checked: ax.ylog, onchange: e => { ax.ylog = e.target.checked; ax.yAuto = true; S.plot.invalidate(); }})),
      ...traces, !ax.traces.length ? h('div', {class: 'note'}, 'Bu alt grafik boş. Soldan bir kanal sürükleyin.') : null));
  });
  syncLimits();
}
function syncLimits() {
  const ax = activeAxes(); if (ax && document.activeElement && !['xmin', 'xmax'].includes(document.activeElement.id)) { if ($('#xmin')) { $('#xmin').value = +ax.xlim[0].toPrecision(8); $('#xmax').value = +ax.xlim[1].toPrecision(8); } }
  document.querySelectorAll('#axesList input[data-k]').forEach(el => { if (document.activeElement === el) return; const ax2 = S.plot.axes[+el.dataset.ax]; if (ax2) el.value = +ax2.ylim[el.dataset.k === 'y0' ? 0 : 1].toPrecision(6); });
}
function refreshTraceInfo() {
  const tr = activeTrace(), el = $('#trInfo'); if (!el) return;
  if (!tr) { el.textContent = 'İz seçilmedi'; return; }
  const c = tr.ch, gc = c.file && c.file.gcache && c.devKey ? c.file.gcache[c.devKey] : null;
  el.replaceChildren(h('b', null, c.name), h('br'), `${fmtCnt(c.n)} örnek · ${fmtNum(c.fs, 7)} Hz · ${fmtDur(c.duration)}`, h('br'), `Tür: ${KIND[c.kind].name}` + (gc ? ` · kayıp paket: ${gc.lost}` : '') + ` · silinen: ${fmtCnt(c.delCount)}`);
  if (document.activeElement !== $('#fsIn')) $('#fsIn').value = +c.fs.toPrecision(8);
}
function updateStats() {
  clearTimeout(S._st); const _tr = typeof activeTrace === 'function' ? activeTrace() : null, _big = _tr && _tr.ch && _tr.ch.n > 2e6; S._st = setTimeout(() => {
    const el = $('#statsbar'); el.replaceChildren();
    const tr = activeTrace(), ax = activeAxes();
    if (S.view !== 'time' || !tr || !tr.ch.data) { el.append(h('span', {class: 'muted'}, S.view === 'time' ? 'İstatistik: bir iz seçin' : '')); return; }
    const [a, b] = visRange(tr, ax), f = v => fmtNum(v, 6), tok = S._stTok = (S._stTok || 0) + 1;
    if (b - a > 1.5e6) { el.append(h('span', {class: 'muted'}, 'Görünen aralık · ' + tr.label + ' · istatistik hesaplanıyor… '), h('span', {class: 'muted', id: 'stPct'}, '%0')); statsChunked(tr.ch.data, tr.ch.del, a, b, tok, p => { const e = $('#stPct'); if (e) e.textContent = pctTxt(p); }).then(s => { if (s) paintStats(el, tr, s); }); return; }
    paintStats(el, tr, DSP.stats(tr.ch.data, tr.ch.del, a, b));
  }, _big ? 250 : 70);   // büyük kanalda istatistik, etkileşim durulunca hesaplanır
}
// büyük aralıkta istatistik parça parça hesaplanır (arayüz donmaz); görünüm değişirse yarıda bırakılır
async function statsChunked(x, del, i0, i1, tok, prog) {
  let n = 0, s = 0, s2 = 0, mn = Infinity, mx = -Infinity, nd = 0, c = NaN; const CH = 1 << 20;
  for (let a = i0; a < i1; a += CH) {
    const e = Math.min(i1, a + CH);
    for (let i = a; i < e; i++) { if (del && del[i]) { nd++; continue; } const v = x[i]; if (!isFinite(v)) continue; if (!n) c = v; n++; const u = v - c; s += u; s2 += u * u; if (v < mn) mn = v; if (v > mx) mx = v; }
    if (prog) prog((e - i0) / (i1 - i0)); await new Promise(r => setTimeout(r, 0)); if (S._stTok !== tok) return null;
  }
  const du = n ? s / n : NaN, mean = c + du, vr = n ? Math.max(0, s2 / n - du * du) : NaN, rms = n ? Math.sqrt(vr + mean * mean) : NaN, std = n > 1 ? Math.sqrt(vr * n / (n - 1)) : NaN;
  return {n, mean, rms, std, min: mn, max: mx, p2p: mx - mn, deleted: nd};
}
function paintStats(el, tr, s) {
  // büyük ofsette (ör. zaman damgası) Min / Maks / Ort ayırt edilebilsin: basamak sayısı değişime göre
  const dg = s.p2p > 0 ? Math.max(6, Math.min(15, Math.ceil(Math.log10(Math.max(Math.abs(s.min), Math.abs(s.max)) / s.p2p)) + 4)) : 6, f = v => dg > 6 && Math.abs(v) > 100 * s.p2p ? String(+v.toPrecision(dg)) : fmtNum(v, 6); el.replaceChildren();
    el.append(...[h('span', {class: 'muted'}, 'Görünen aralık · ' + tr.label), h('span', null, h('b', null, 'N '), fmtCnt(s.n)), h('span', null, h('b', null, 'Min '), f(s.min)), h('span', null, h('b', null, 'Maks '), f(s.max)), h('span', null, h('b', null, 'Ort '), f(s.mean)), h('span', null, h('b', null, 'RMS '), f(s.rms)), h('span', null, h('b', null, 'Std '), f(s.std)), h('span', null, h('b', null, 'Tepe-tepe '), f(s.p2p)), s.deleted ? h('span', null, h('b', null, 'Silinen '), fmtCnt(s.deleted)) : null].filter(Boolean));
}

/* ---------- Temizle ---------- */
function buildClean() {
  const r = h('div');
  r.append(card('Otomatik temizle',
    fr('Hassasiyet', selIn('auSens', [['low', 'Düşük: yalnız bozuk değerler'], ['mid', 'Orta'], ['high', 'Yüksek']], 'mid')),
    fr('Uygula', selIn('auWhat', [['tr', 'Aktif iz'], ['ax', 'Alt grafikteki tüm izler'], ['all', 'Grafikteki tüm izler']], 'tr')),
    fr('Kapsam', selIn('auScope', [['all', 'Tüm kanal'], ['vis', 'Görünen aralık']], 'all')),
    h('div', {class: 'btns'}, btn('Otomatik temizle', () => autoSpikeClean(true), 'primary'), btn('Önizle (seç)', () => autoSpikeClean(false))),
    h('div', {id: 'auInfo', class: 'note'}, 'Gürültüyü bulur ve siler: NaN/Inf, verinin gövdesinden binlerce kat kopuk dev değerler (ör. ±1e155; art arda gelseler de) ve kalan sıçramalar. Gerçek seviye değişimleri silinmez. Ctrl+Z ile geri alınır.')));
  r.append(card('Seçim ve silme',
    h('div', {class: 'btns', style: 'margin-top:0'}, btn('Kutu seç', () => setMode('box')), btn('Kement seç', () => setMode('lasso'))),
    h('div', {class: 'note'}, 'Grafikte nokta seçin (kırmızı görünür), sonra "Seçilenleri sil" (Delete). Silme orijinal dosyayı değiştirmez, geri alınabilir.'),
    chkIn('showDel', 'Silinenleri göster (soluk gri)', false),
    chkIn('applyAll', 'Seçimi grafikteki tüm izlere uygula', false),
    h('div', {id: 'selInfo', class: 'note'}, 'Seçim yok'),
    h('div', {class: 'btns'}, btn('Seçilenleri sil', deleteSelection, 'danger', 'btnDel'), btn('Seçimi kaldır', () => S.plot.clearSelection()), btn('Geri al', undo), btn('Yinele', redo)),
    h('div', {class: 'btns'}, btn('Seçilenleri geri getir', restoreSelection, '', 'btnRst'), btn('Görünen aralıktakileri geri getir', restoreVisible)),
    h('div', {class: 'note'}, 'Geri getirme: "Silinenleri göster"i açın, silinen noktaları kutu / kement ile seçin (yeşil çerçeveli görünür) ve "Seçilenleri geri getir" (Shift+Delete). Görünen aralıktakiler: aktif iz ya da "tüm izlere uygula" açıksa grafikteki tüm izler. Ctrl+Z ile yeniden silinir.')));
  r.append(card('Eşik ile bul',
    fr('Koşul', selIn('thMode', [['abs', '|y| > a'], ['gt', 'y > a'], ['lt', 'y < a'], ['out', 'y, [a, b] dışında']], 'abs')),
    fr('a / b', numIn('thA', 1), numIn('thB', 1)),
    fr('Kapsam', selIn('thScope', [['vis', 'Görünen aralık'], ['all', 'Tüm kanal']], 'all')),
    h('div', {class: 'btns'}, btn('Bul ve seç', () => findOutliers('th')))));
  r.append(card('Sıçrama (spike) bul – Hampel',
    fr('Yarı pencere (örnek)', numIn('hmK', 10, {min: 1, step: 1})), fr('Eşik (σ)', numIn('hmS', 5, {min: 1})),
    fr('En az sapma', numIn('hmG', '', {min: 0, placeholder: 'oto', title: 'İsteğe bağlı, kanalın biriminde: yerel medyandan bundan az sapan nokta seçilmez (küçük gürültü dalgalanmaları korunur). Boş: yalnız σ eşiği'})),
    fr('Kapsam', selIn('hmScope', [['vis', 'Görünen aralık'], ['all', 'Tüm kanal']], 'vis')),
    h('div', {class: 'btns'}, btn('Bul ve seç', () => findOutliers('hampel'))),
    h('div', {class: 'note'}, 'Yerel medyandan σ·MAD kadar uzak noktalar seçilir (basamaklı / kuantalı veride MAD yerine en az veri adımı). Gerçek seviye değişimlerinin kenarı seçilmez. Yarı pencere, ardışık bozuk nokta sayısının en az iki katı olmalı. Uygulamadan önce sonucu kırmızı olarak görürsünüz.')));
  r.append(card('Diğer', h('div', {class: 'btns', style: 'margin-top:0'}, btn('NaN/Inf noktaları bul', () => findOutliers('nan')), btn('Aktif izdeki tüm silmeleri geri al', () => { const t = activeTrace(); if (t) restoreChannel(t.ch); }))));
  r.append(card('Silinen noktalar', h('div', {id: 'delInfo', class: 'note'}, '—')));
  return r;
}
function refreshCleanInfo() {
  const el = $('#delInfo'); if (!el) return; const list = [];
  for (const f of allFiles()) for (const c of f.channels) if (c.delCount) list.push(`${c.name}: ${fmtCnt(c.delCount)}`);
  el.textContent = list.length ? list.join('\n') : 'Silinen nokta yok'; el.style.whiteSpace = 'pre-line';
  $('#tb-undo').disabled = !S.undo.length; $('#tb-redo').disabled = !S.redo.length; actBar();
}
function onSelect(sel) {
  const n = selCount(), el = $('#selInfo');
  const nd = sel && sel.delHits ? sel.delHits.reduce((a, h) => a + h.idx.length, 0) : 0;
  if (el) el.textContent = sel ? `Seçili: ${fmtCnt(n)} nokta (${selectionHits().length} iz)` + (nd ? ` · ${fmtCnt(nd)} silinmiş nokta (geri getirilebilir)` : '') : 'Seçim yok';
  const br = $('#btnRst'); if (br) br.disabled = !nd;
  $('#st3').textContent = sel ? `Seçili: ${fmtCnt(n)} nokta` : ''; $('#tb-del').disabled = !n; actBar();
}
async function findOutliers(kind) {
  const ax = activeAxes(), tr = activeTrace(); if (!tr) return toast('Önce bir iz seçin');
  await busy('Aranıyor…', async prog => { prog.n(kind === 'hampel' ? 2 : 1);
    const ch = tr.ch; await ensureLoaded(ch);
    const scope = kind === 'th' ? sv('thScope') : kind === 'hampel' ? sv('hmScope') : 'all';
    let [a, b] = scope === 'vis' ? visRange(tr, ax) : [0, ch.n]; const d = ch.data, del = ch.del; let idx = [];
    if (kind === 'nan') { for (let i = a; i < b; i++) if (!(del && del[i]) && !isFinite(d[i])) idx.push(i); }
    else if (kind === 'th') {
      const m = sv('thMode'), A = num('thA'), B = num('thB'); const lo = Math.min(A, B), hi = Math.max(A, B);
      for (let i = a; i < b; i++) { if (del && del[i]) continue; const v = d[i]; if (!isFinite(v)) continue; if (m === 'abs' ? Math.abs(v) > A : m === 'gt' ? v > A : m === 'lt' ? v < A : (v < lo || v > hi)) idx.push(i); }
    } else {
      const g = parseFloat($('#hmG') && $('#hmG').value);
      const f = await DSPW.run('hampelFlags', [d.subarray(a, b), Math.max(1, num('hmK') | 0), num('hmS'), del ? del.subarray(a, b) : null, g > 0 ? g : 0, true]);
      for (const k of f) idx.push(k + a);
    }
    S.plot.sel = {axes: ax, type: 'idx', hits: idx.length ? [{tr, idx: Uint32Array.from(idx)}] : []}; S.plot.onSelect(S.plot.sel); S.plot.invalidate();
    toast(idx.length ? `${fmtCnt(idx.length)} nokta bulundu — silmek için "Seçilenleri sil"` : 'Eşleşen nokta bulunamadı');
  });
}

// Temizle › Otomatik temizle: bozuk değerler + sıçramalar (DSP.spikeAuto, işçide); uygula = sil (geri alınabilir)
const AU_SENS = {low: {gap: 4, local: false}, mid: {gap: 3, nsig: 7, gminFrac: 0.2}, high: {gap: 2, nsig: 5, gminFrac: 0.05}};
async function autoSpikeClean(apply) {
  if (apply && S.rawOn) return toast('Ham veri görünümünde silme kapalı — önce “İşlenmiş görünüme dön”');
  const ax0 = activeAxes(), what = sv('auWhat'), scope = sv('auScope'), opt = AU_SENS[sv('auSens')] || AU_SENS.mid;
  const list = []; for (const ax of what === 'all' ? S.plot.axes : ax0 ? [ax0] : []) for (const tr of ax.traces) if (tr.ch && tr.visible && (what !== 'tr' || tr === activeTrace())) list.push([tr, ax]);
  if (!list.length) return toast('Önce Zaman grafiğine bir iz ekleyin');
  const hits = [], info = [];
  await busy('Gürültü aranıyor…', async prog => {
    let k = 0; prog.n(2 * list.length);
    for (const [tr, ax] of list) {
      if (S.cancel) break; const ch = tr.ch; await ensureLoaded(ch);
      const [a, b] = scope === 'vis' ? visRange(tr, ax) : [0, ch.n]; if (b - a < 8) continue;
      const r = await DSPW.run('spikeAuto', [ch.data.subarray(a, b), ch.del ? ch.del.subarray(a, b) : null, opt]);
      if (r.idx.length) { const idx = new Uint32Array(r.idx.length); for (let i = 0; i < idx.length; i++) idx[i] = r.idx[i] + a; hits.push({tr, idx}); }
      info.push(`${tr.label}: ${fmtCnt(r.idx.length)} nokta` + (r.idx.length ? ` (bozuk ${fmtCnt(r.gross)}, sıçrama ${fmtCnt(r.local)})` : ''));
      prog.at(2 * ++k);
    }
  });
  if (S.cancel) return;
  const n = hits.reduce((s, h) => s + h.idx.length, 0), el = $('#auInfo');
  if (el) { el.textContent = info.join('\n'); el.style.whiteSpace = 'pre-line'; }
  if (!n) return toast('Gürültü bulunamadı');
  if (!apply) { S.plot.sel = {axes: ax0, type: 'idx', hits}; S.plot.onSelect(S.plot.sel); S.plot.invalidate(); return toast(`${fmtCnt(n)} nokta seçildi (kırmızı) — silmek için "Seçilenleri sil" ya da "Otomatik temizle"`); }
  const group = [];
  for (const hh of hits) { const done = hh.tr.ch.applyDelete(hh.idx); if (done.length) { group.push({ch: hh.tr.ch, idx: done}); logOp('autoclean', {ch: hh.tr.ch.name, n: done.length}); } }
  S.plot.clearSelection(); if (group.length) { S.undo.push(group); S.redo = []; }
  for (const [, ax] of list) { ax.yAuto = true; ax.yAuto2 = true; }
  toast(fmtCnt(group.reduce((s, g) => s + g.idx.length, 0)) + ' gürültülü nokta silindi (Ctrl+Z ile geri alınır)', 3500, undoAct()); afterEdit();
}

/* ---------- Analiz ---------- */
function buildAnalyze() {
  const r = h('div');
  r.append(card('Spektrum (FFT / PSD)',
    fr('Hesap', selIn('spScale', [['psd', 'PSD (Welch)'], ['amp', 'Genlik spektrumu (tepe)'], ['rms', 'Genlik spektrumu (RMS)']], 'psd')),
    fr('NFFT', selIn('spN', [256, 512, 1024, 2048, 4096, 8192, 16384, 32768, 65536].map(v => [v, v]), 4096)),
    fr('Tam Δf (Hz)', numIn('spDf', '', {min: 0, step: 'any', placeholder: 'boş: NFFT', title: 'Verilirse pencere uzunluğu fs/Δf olur (ikinin kuvveti olması gerekmez): ör. fs=1000 Hz, Δf=1 Hz → 1000 nokta. NFFT seçimini geçersiz kılar.'})),
    fr('Pencere', selIn('spWin', [['hann', 'Hann'], ['hamming', 'Hamming'], ['blackman', 'Blackman'], ['flattop', 'Flat-top'], ['rect', 'Dikdörtgen']], 'hann')),
    fr('Örtüşme', selIn('spOv', [['0', '%0'], ['0.5', '%50'], ['0.75', '%75']], '0.5')),
    fr('Kapsam', selIn('spScope', [['vis', 'Görünen aralık'], ['all', 'Tüm kanal']], 'vis')),
    fr('Y ekseni', selIn('spY', [['log', 'Logaritmik (g²/Hz)'], ['lin', 'Lineer'], ['db', 'dB']], 'log')),
    fr('X ekseni', selIn('spX', [['log', 'Logaritmik'], ['lin', 'Lineer']], 'log')),
    chkIn('spPeak', 'En yüksek tepeleri işaretle', true), fr('Tepe sayısı', numIn('spPkN', 3, {min: 1, max: 50, step: 1})), chkIn('spCI', '%95 güven aralığını (kesikli) çiz', false),
    h('div', {class: 'btns'}, btn('Spektrumu hesapla', () => computeSpectrum(), 'primary'), btn('Tüm grafikler (alt alta)', () => computeSpectrum(null, true)), btn('Tepeleri rapora ekle', repAddPeaks)),
    h('div', {id: 'spInfo', class: 'note'}, 'Aktif alt grafikteki görünür tüm izler için hesaplanır.')));
  r.append(card('Spektrogram (STFT)',
    fr('NFFT', selIn('sgN', [256, 512, 1024, 2048, 4096, 8192].map(v => [v, v]), 1024)),
    fr('Pencere', selIn('sgWin', [['hann', 'Hann'], ['hamming', 'Hamming'], ['blackman', 'Blackman']], 'hann')),
    fr('Örtüşme', selIn('sgOv', [['0.5', '%50'], ['0.75', '%75'], ['0.9', '%90']], '0.75')),
    fr('Kapsam', selIn('sgScope', [['vis', 'Görünen aralık'], ['all', 'Tüm kanal']], 'vis')),
    fr('Renk haritası', selIn('sgMap', [['viridis', 'Viridis'], ['turbo', 'Turbo'], ['inferno', 'Inferno'], ['magma', 'Magma'], ['jet', 'Jet'], ['gri', 'Gri']], 'viridis')),
    fr('dB aralığı', numIn('sgLo', ''), numIn('sgHi', '')),
    chkIn('sgLog', 'Logaritmik frekans ekseni', false), chkIn('sgSl', 'İmleç kesitleri (spektrum + zaman)', true),
    h('div', {class: 'btns'}, btn('Spektrogramı hesapla', computeSpectrogram, 'primary'), btn('Renk aralığını uygula', applyClim)),
    h('div', {id: 'sgCur', class: 'note'}, 'Spektrogram üzerine tıklayın: imleç (t, f, dB) ve kesitler.'),
    h('div', {class: 'note'}, 'Çok uzun aralıklarda kare sayısı 1500 ile sınırlıdır; daha ayrıntı için önce yakınlaştırın.')));
  for (const c of extraAnalysisCards()) r.append(c);
  r.append(envCard(), distCard());
  setTimeout(refreshFrfPick);
  if (typeof faz4Cards === 'function') for (const c of faz4Cards()) r.append(c);
  r.append(filterCard());
  return r;
}
function specRange(tr, ax, scope) { const ch = tr.ch; return scope === 'vis' ? visRange(tr, ax) : [0, ch.n]; }
// Spektrum: etkin alt grafik (all=false) ya da Zaman sekmesindeki tüm alt grafikler (all=true) → Spektrum sayfasında aynı sırayla alt alta
async function computeSpectrum(only, all) {
  if (only && !only.ch) only = null;
  const axs = all ? S.plot.axes.filter(a => a.traces.some(t => t.ch && t.visible)) : [activeAxes()].filter(Boolean);
  if (!axs.length || !axs.some(a => a.traces.length)) return toast('Önce Zaman grafiğine bir iz ekleyin');
  await busy(axs.length > 1 ? `Spektrum hesaplanıyor (${axs.length} alt grafik)…` : 'Spektrum hesaplanıyor…', async prog => {
    const P = S.specPlot; P.axes.slice().forEach(a => P.removeAxes(a));
    const info = [], W = []; prog.n(2 * Math.max(1, axs.reduce((s, ax) => s + (only ? 1 : ax.traces.filter(t => t.ch && t.visible).length), 0)));
    for (let i = 0; i < axs.length; i++) {
      const ax = axs[i], list = only ? [only] : ax.traces.filter(t => t.ch);
      // birimleri farklı izler ayrı eksene (g²/Hz ile Pa²/Hz aynı ölçekte okunmasın); birimi yazılmamış izler ilk gruba katılır
      const gu = new Map(); for (const t of list.filter(t => t.visible)) { const u = specUnit(t.ch), k = u || [...gu.keys()][0] || ''; if (u && gu.has('') && gu.size === 1) { gu.set(u, gu.get('')); gu.delete(''); } if (!gu.has(k)) gu.set(k, []); gu.get(k).push(t); }
      const inf = []; for (const L of gu.values()) inf.push(...await spectrumOfAxes(ax, L, P, W));
      if (inf.length) info.push((axs.length > 1 ? `[${i + 1}. grafik${ax.title ? ' · ' + ax.title : ''}]\n` : '') + inf.join('\n'));
    }
    anaWarn(W); $('#spInfo').textContent = info.join('\n'); $('#spInfo').style.whiteSpace = 'pre-line';
    if (!P.axes.length) return;
    P.active = P.axes[0]; P.fitAll(); for (const sa of P.axes) if (sa.xlog) sa.xlim[0] = Math.max(sa.xlim[0], sa.traces[0].x[1] || 1e-3); harmRefresh(); switchView('spec');
  });
}
const specUnit = ch => ch.unit || (ch.kind === 'vib' ? 'g' : '');
async function spectrumOfAxes(ax, list, P, W) {
  {
    const o = {nfft: +sv('spN'), win: sv('spWin'), overlap: +sv('spOv'), scale: sv('spScale')}; { const df = num('spDf'); if (df > 0) o.df = df; }
    const ys = sv('spY');
    const sa = P.addAxes({xlog: sv('spX') === 'log', ylog: ys === 'log', title: ax.title || ''}); sa.topFront = true; sa.srcAx = ax;
    const k0 = list.find(t => t.visible && t.ch), ku = k0 ? (k0.ch.unit || (k0.ch.kind === 'vib' ? 'g' : 'birim')) : 'birim', u2 = ku.length > 1 ? '(' + ku + ')' : ku;
    sa.isDb = ys === 'db';
    sa.ylabel = o.scale === 'psd' ? (ys === 'db' ? `PSD (dB re 1 ${u2}²/Hz)` : `PSD (${u2}²/Hz)`) : (ys === 'db' ? `Genlik (dB re 1 ${u2})` : (o.scale === 'amp' ? `Tepe genlik (${ku})` : `RMS genlik (${ku})`)); sa.xlabel = 'Frekans (Hz)';
    const info = [];
    for (const tr of list) {
      if (!tr.visible) continue; await ensureLoaded(tr.ch); const ch = tr.ch; const [a, b] = specRange(tr, ax, sv('spScope'));
      if (b - a < 64) { toast('Aralık çok kısa: ' + tr.label); continue; }
      const sg = anaSeg(ch, a, b), seg = sg.x, res = await DSPW.run('welch', [seg, sg.fs, sg.bad ? Object.assign({}, o, {bad: sg.bad}) : o]), nt = anaNote(sg, res); if (W) W.push([tr.label, sg, res]);
      let y = res.y; if (ys === 'db') { const kf = o.scale === 'psd' ? 10 : 20; y = res.y.map(v => kf * Math.log10(v + 1e-300)); let pk = -Infinity; for (const v of y) if (v > pk) pk = v; y = y.map(v => Math.max(v, pk - 180)); }
      const sd = DSP.stats(seg, null, 0, seg.length); if (!(sd.std > 1e-9 * (Math.abs(sd.mean) + 1e-12))) toast('Uyarı: ' + tr.label + ' seçili aralıkta sabit (değişmiyor), spektrum anlamsız.', 6000);
      const t = {kind: 'xy', x: res.f, y, label: tr.label, color: tr.color, width: 1, visible: true, raw: res.y, scale: o.scale, df: res.df, srcKind: ch.kind, pts: true}; specLink(t, tr); if (tr === ax.traces[ax.active || 0]) sa.active = sa.traces.length;
      if (ck('spPeak')) t.peaks = findPeaks(res.f, y, Math.max(1, Math.min(50, Math.round(num('spPkN')) || 3)));
      sa.traces.push(t); const ci = DSP.psdCI(res.dof, 0.95), pw = o.scale === 'psd' ? 1 : 0.5, cl = Math.pow(ci[0], pw), ch_ = Math.pow(ci[1], pw);
      t.ci = {dof: res.dof, lo: cl, hi: ch_}; if (ck('spCI')) for (const [nm, fct] of [['−%95', cl], ['+%95', ch_]]) sa.traces.push(specLink({kind: 'xy', x: res.f, y: ys === 'db' ? y.map(v => v + (o.scale === 'psd' ? 10 : 20) * Math.log10(fct)) : y.map(v => v * fct), label: tr.label + ' ' + nm, color: tr.color, width: 1, dash: [4, 4], visible: true, raw: res.y, scale: o.scale, df: res.df, srcKind: ch.kind, noLegend: true}, tr, ['color'], ' ' + nm));
      info.push(`${tr.label}: Δf=${fmtNum(res.df, 4)} Hz · ENBW=${fmtNum(res.enbw, 4)} Hz · ${res.nseg} bölüt (etkin ${fmtNum(res.keff, 3)}) · sd=${fmtNum(res.dof, 3)} · %95 aralık ${(10 * Math.log10(ci[0])).toFixed(2)}/+${(10 * Math.log10(ci[1])).toFixed(2)} dB${nt ? '\n   ⚠ ' + nt : ''}`); (S.methodLog = S.methodLog || []).push({t: Date.now(), op: 'spectrum', label: tr.label, nfft: res.nfft, win: o.win, overlap: o.overlap, scale: o.scale, nseg: res.nseg, dof: res.dof, df: res.df, enbw: res.enbw, del: ch.delCount || 0, fs: sg.fs, note: nt});
    }
    if (!sa.traces.length) P.removeAxes(sa);
    return info;
  }
}
// Spektrum izini zaman izine bağlar: renk, çizgi kalınlığı, kesiklik ve ad zaman grafiğindekiyle aynı kalır
function specLink(t, tr, keys, sfx) { t.srcTr = tr; t.sfx = sfx || ''; t._syn = {}; for (const k of keys || ['color', 'width', 'dash']) { t[k] = k === 'dash' ? (tr.dash ? tr.dash.slice() : null) : k === 'width' ? tr.width || 1 : tr[k]; t._syn[k] = String(t[k]); } return t; }
// Spektrum sayfası açılırken: zaman grafiğinde sonradan değişen görünüm (renk / kalınlık / kesiklik) ve katman sırası aktarılır.
// Spektrum sayfasında elle verilen görünüm, zaman grafiğindeki değişmedikçe korunur
function specStyleSync() {
  const P = S.specPlot; if (!P) return; let ch = false;
  for (const sa of P.axes) {
    for (const t of sa.traces) if (t.srcTr && t._syn) for (const k in t._syn) { const v = k === 'dash' ? (t.srcTr.dash && t.srcTr.dash.length ? t.srcTr.dash.slice() : null) : k === 'width' ? t.srcTr.width || 1 : t.srcTr[k]; if (String(v) !== t._syn[k]) { t[k] = v; t._syn[k] = String(v); ch = true; } }
    const src = sa.srcAx; if (!src) continue; const key = src.traces.map(t => t._sq).join(','); if (sa._ord == null) { sa._ord = key; continue; } if (sa._ord === key) continue; sa._ord = key;
    const cur = sa.traces[sa.active || 0], ix = t => { const i = t.srcTr ? src.traces.indexOf(t.srcTr) : -1; return i < 0 ? 1e9 : i; }; sa.traces = sa.traces.map((t, i) => [ix(t), i, t]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(q => q[2]); sa.active = Math.max(0, sa.traces.indexOf(cur)); ch = true;
  }
  if (ch) P.invalidate();
}
function findPeaks(f, y, n) {
  const c = []; for (let i = 2; i < y.length - 1; i++) if (isFinite(y[i]) && y[i] > y[i - 1] && y[i] >= y[i + 1]) c.push(i);
  c.sort((a, b) => y[b] - y[a]); const out = [];
  for (const i of c) { if (out.every(p => Math.abs(p.i - i) > 8)) out.push({i, x: f[i], y: y[i]}); if (out.length >= n) break; } return out;
}
async function computeSpectrogram() {
  const ax = activeAxes(), tr = activeTrace(); if (!tr) return toast('Önce bir iz seçin');
  await busy('Spektrogram hesaplanıyor…', async prog => { prog.n(2);
    const ch = tr.ch; await ensureLoaded(ch); const [a, b] = specRange(tr, ax, sv('sgScope'));
    if (b - a < +sv('sgN') * 2) throw new Error('Aralık NFFT için çok kısa');
    const sg = anaSeg(ch, a, b), seg = sg.x; if (sg.squeezed) toast('Kayıtta çok uzun boşluk var: spektrogramın zaman ekseninde boşluk kısaltıldı; aralığı daraltın', 9000); else anaWarn([[tr.label, sg]]);
    const sp = await DSPW.run('spectrogram', [seg, sg.fs, {nfft: +sv('sgN'), win: sv('sgWin'), overlap: +sv('sgOv'), maxFrames: 1500}], [seg]);
    S.specView.cmap = sv('sgMap'); S.specView.slices = ck('sgSl'); S.specView.logF = ck('sgLog'); S.specView.setSpec(sp, sg.fs, ch.t(a)); S.specView.chName = ch.name; sgCursorInfo(null);
    $('#sgLo').value = Math.round(S.specView.clim[0]); $('#sgHi').value = Math.round(S.specView.clim[1]);
    switchView('sgram'); toast(`${sp.nf} kare · Δf=${fmtNum(sp.df, 4)} Hz · Δt=${fmtNum(sp.dt * 1000, 4)} ms`);
  });
}
function applyClim() { const v = S.specView; v.cmap = sv('sgMap'); v.slices = ck('sgSl'); v.logF = ck('sgLog'); const lo = num('sgLo'), hi = num('sgHi'); if (isFinite(lo) && isFinite(hi) && hi > lo) v.clim = [lo, hi]; if (v.spec && v.logF && v.ylim[0] < v.fMin()) v.ylim[0] = v.fMin(); v.rebuild(); v.invalidate(); }
function sgCursorInfo(c) { const e = $('#sgCur'); if (!e) return; e.textContent = c ? `İmleç: t = ${fmtNum(c.t, 6)} s · f = ${fmtNum(c.f, 6)} Hz · ${c.v.toFixed(2)} dB` : 'Spektrogram üzerine tıklayın: imleç (t, f, dB) ve kesitler.'; }
document.addEventListener('change', e => { if (e.target && ['sgMap', 'sgLog', 'sgSl'].includes(e.target.id) && S.specView) applyClim(); });
document.addEventListener('change', e => { if (e.target && e.target.id === 'showDel') toggleShowDel(e.target.checked); });
function addDerived(name, data, src, i0, full) {
  if (!S.derived) S.derived = {id: 'derived', name: 'Türetilmiş kanallar', derived: true, channels: [], mcache: new Map()};
  const c = new Channel({name, rest: name, base: name, comp: '', dev: 'türetilmiş', kind: src ? src.kind : 'calc', n: data.length, file: S.derived, label: name, derived: true, data, varIdx: -1});
  if (src && full && src.n === data.length) c.copyTiming(src); else if (src) { c.g = null; c.dtS = 1 / src.fs; c.t0 = src.t(i0 || 0); } else c.dtS = 1;
  c.desc = S.opDesc || ''; c.srcName = src ? src.name : ''; c.srcOff = src ? src.offRef || offRefOf(src.file) || src.srcOff : null; S.derived.channels.push(c); logOp('derived', {name, src: src ? src.name : '', desc: S.opDesc || ''}); S.opDesc = ''; renderChips(); renderTree(); return c;
}
async function addDerivedToPlot(c, ax) { const tr = makeTrace(c); const a = ax || activeAxes() || S.plot.addAxes(); axFront(a, tr); if (!S.plot.active) S.plot.active = a; switchView('time'); refreshAll(); }
// Süzgeç: Butterworth / Chebyshev I / Bessel (IIR, bilineer) ve pencereli sinc FIR; canlı Bode (genlik / faz) önizlemesi
function filterCard() {
  const fam = selIn('flFam', [['butter', 'Butterworth'], ['cheby1', 'Chebyshev Tip I'], ['bessel', 'Bessel'], ['fir', 'FIR (pencereli sinc)']], 'butter');
  const c = card('Süzgeç (IIR / FIR, canlı Bode)',
    fr('Tasarım', fam),
    fr('Tür', selIn('flType', [['lp', 'Alçak geçiren'], ['hp', 'Yüksek geçiren'], ['bp', 'Band geçiren'], ['bs', 'Band söndüren'], ['notch', 'Notch (çentik, Butterworth)']], 'lp')),
    fr('f1 / f2 (Hz)', numIn('flF1', 100), numIn('flF2', 500)),
    h('div', {class: 'fr', id: 'flOrdRow'}, h('label', null, 'Derece'), numIn('flOrd', 4, {min: 1, max: 20, step: 1})),
    h('div', {class: 'fr', id: 'flRpRow'}, h('label', null, 'Dalgalanma (dB)'), numIn('flRp', 1, {min: 0.01, max: 10, step: 0.1})),
    h('div', {class: 'fr', id: 'flQRow'}, h('label', null, 'Q (notch)'), numIn('flQ', 30)),
    h('div', {class: 'fr', id: 'flTapRow'}, h('label', null, 'FIR katsayı / pencere'), numIn('flTaps', 101, {min: 3, max: 8191, step: 2}), selIn('flWin', [['hamming', 'Hamming'], ['hann', 'Hann'], ['blackman', 'Blackman'], ['kaiser', 'Kaiser'], ['rect', 'Dikdörtgen']], 'hamming')),
    h('div', {class: 'fr', id: 'flBetaRow'}, h('label', null, 'Kaiser β'), numIn('flBeta', 8.6, {min: 0, step: 0.1})),
    chkIn('flZero', 'Sıfır faz (IIR: ileri-geri · FIR: gecikme düzeltmeli)', true),
    fr('Kapsam', selIn('flScope', [['vis', 'Görünen aralık'], ['all', 'Tüm kanal']], 'all')),
    h('div', {class: 'bode'}, h('canvas', {id: 'flBode', width: 320, height: 190, 'aria-label': 'Bode diyagramı'})), h('div', {id: 'flInfo', class: 'note'}, ''),
    h('div', {class: 'btns'}, btn('Süz ve yeni kanal olarak ekle', applyFilterUI, 'primary')));
  c.addEventListener('input', () => bodeSoon()); c.addEventListener('change', () => bodeSoon());
  setTimeout(bodeSoon, 0); return c;
}
let _bodeT = 0; function bodeSoon() { clearTimeout(_bodeT); _bodeT = setTimeout(drawBode, 60); }
function filterSpec() {
  return {family: sv('flFam'), type: sv('flType'), order: num('flOrd') | 0, f1: num('flF1'), f2: num('flF2'), Q: num('flQ'), rp: num('flRp'), taps: num('flTaps') | 0, win: sv('flWin'), beta: num('flBeta')};
}
function filterFs() { const tr = typeof activeTrace === 'function' && activeTrace(); return tr && tr.ch && tr.ch.fs > 0 ? tr.ch.fs : null; }
function drawBode() {
  const cv = $('#flBode'); if (!cv) return; const sp = filterSpec(), fir = sp.family === 'fir', zero = ck('flZero');
  const vis = (id, on) => { const e = $('#' + id); if (e) e.style.display = on ? '' : 'none'; };
  vis('flOrdRow', !fir && sp.type !== 'notch'); vis('flRpRow', sp.family === 'cheby1'); vis('flQRow', sp.type === 'notch'); vis('flTapRow', fir); vis('flBetaRow', fir && sp.win === 'kaiser');
  const fs = filterFs() || 2 * Math.max(1000, (sp.f2 || sp.f1) * 4), info = $('#flInfo');
  const W = cv.clientWidth || 320, H = 190, dpr = devicePixelRatio || 1; cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const T = curTheme(); g.fillStyle = T.bg; g.fillRect(0, 0, W, H); g.font = '10px system-ui'; g.textBaseline = 'middle';
  let F, R; try { if (sp.type === 'notch' && fir) throw new Error('Notch yalnız IIR (Butterworth) ile'); if (sp.type === 'notch' && sp.family !== 'butter') sp.family = 'butter'; F = DSP.filterDesign(sp, fs); R = DSP.freqResp(F, fs, 400, zero && !fir); }
  catch (e) { g.fillStyle = T.muted; g.textAlign = 'center'; g.fillText(e.message, W / 2, H / 2); if (info) info.textContent = ''; return; }
  const L = 40, Rr = W - 40, top = 8, h1 = (H - 34) * 0.62, h2 = (H - 34) * 0.38 - 8, y2 = top + h1 + 10, lx = f => L + Math.log10(Math.max(f, fs / 2000)) / 1 * 0, xf = f => L + (Math.log10(Math.max(f, fs / 1e4)) - Math.log10(fs / 1e4)) / (Math.log10(fs / 2) - Math.log10(fs / 1e4)) * (Rr - L);
  void lx; const mLo = -100, mHi = 5, ym = v => top + (mHi - Math.max(mLo, Math.min(mHi, v))) / (mHi - mLo) * h1;
  let pmin = Infinity, pmax = -Infinity; for (const v of R.ph) { pmin = Math.min(pmin, v); pmax = Math.max(pmax, v); } if (pmax - pmin < 1) { pmin -= 90; pmax += 90; }
  const yp = v => y2 + (pmax - v) / (pmax - pmin) * h2;
  g.strokeStyle = T.grid; g.lineWidth = 1; g.beginPath();
  for (const v of [0, -20, -40, -60, -80]) { g.moveTo(L, ym(v) + .5); g.lineTo(Rr, ym(v) + .5); }
  for (let e = Math.ceil(Math.log10(fs / 1e4)); Math.pow(10, e) <= fs / 2; e++) { const x = Math.round(xf(Math.pow(10, e))) + .5; g.moveTo(x, top); g.lineTo(x, y2 + h2); }
  g.stroke(); g.strokeStyle = T.axis; g.strokeRect(L + .5, top + .5, Rr - L, h1); g.strokeRect(L + .5, y2 + .5, Rr - L, h2);
  g.fillStyle = T.muted; g.textAlign = 'right'; for (const v of [0, -40, -80]) g.fillText(v + ' dB', L - 3, ym(v)); g.fillText(Math.round(pmax) + '°', L - 3, y2 + 4); g.fillText(Math.round(pmin) + '°', L - 3, y2 + h2 - 4);
  g.textAlign = 'center'; for (let e = Math.ceil(Math.log10(fs / 1e4)); Math.pow(10, e) <= fs / 2; e++) g.fillText(fmtNum(Math.pow(10, e), 3), xf(Math.pow(10, e)), y2 + h2 + 9);
  g.textAlign = 'left'; g.fillText('Hz (fs = ' + fmtNum(fs, 5) + (filterFs() ? '' : ', örnek') + ')', Rr - 70, y2 + h2 + 20);
  const line = (ys, col) => { g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); let st = false; for (let i = 1; i < R.f.length; i++) { const x = xf(R.f[i]), y = ys[i]; if (!isFinite(y)) { st = false; continue; } st ? g.lineTo(x, y) : g.moveTo(x, y); st = true; } g.stroke(); };
  line(Array.from(R.mag, ym), '#0072BD'); line(Array.from(R.ph, yp), '#D95319');
  g.strokeStyle = '#e15759'; g.setLineDash([3, 3]); g.beginPath(); for (const f of [sp.f1, ['bp', 'bs'].includes(sp.type) ? sp.f2 : null]) if (f > 0) { const x = Math.round(xf(f)) + .5; g.moveTo(x, top); g.lineTo(x, y2 + h2); } g.stroke(); g.setLineDash([]);
  const at = f => { let i = 1; while (i < R.f.length - 1 && R.f[i] < f) i++; const t = (f - R.f[i - 1]) / (R.f[i] - R.f[i - 1]); return R.mag[i - 1] + (R.mag[i] - R.mag[i - 1]) * Math.max(0, Math.min(1, t)); };
  if (info) info.textContent = (fir ? `FIR ${F.b.length} katsayı · gecikme ${fmtNum((F.b.length - 1) / 2 / fs * 1000, 4)} ms` : `IIR ${F.sos.length} ikinci derece bölüm`) + ` · |H(f1)| = ${at(sp.f1).toFixed(2)} dB` + (zero ? (fir ? ' · sıfır faz (gecikme düzeltildi)' : ' · ileri-geri: genlik², faz 0') : ' · tek geçiş (nedensel) faz');
}
async function applyFilterUI() {
  const tr = activeTrace(), ax = activeAxes(); if (!tr) return toast('Önce bir iz seçin');
  await busy('Süzülüyor…', async prog => { prog.n(2);
    const ch = tr.ch; await ensureLoaded(ch); const [a, b] = specRange(tr, ax, sv('flScope'));
    const sp = filterSpec(), zero = ck('flZero'); if (sp.type === 'notch') sp.family = sp.family === 'fir' ? 'butter' : 'butter';
    if ((sp.type === 'bp' || sp.type === 'bs') && !(sp.f2 > sp.f1)) throw new Error('f2, f1\'den büyük olmalı');
    const sg = anaSeg(ch, a, b), F = DSP.filterDesign(sp, sg.fs); anaWarn([[tr.label, sg]]); const y = sg.pick(await DSPW.run('filterApply', [F, sg.x, zero], [sg.x]));   // boşluklar gerçek süreleriyle süzülür, sonuç özgün örneklere döner
    const nm = {butter: 'Butterworth', cheby1: 'Chebyshev I (' + sp.rp + ' dB)', bessel: 'Bessel', fir: 'FIR ' + (F.b ? F.b.length : '') + ' katsayı ' + sp.win}[sp.family];
    const tag = {lp: 'LP' + sp.f1, hp: 'HP' + sp.f1, bp: 'BP' + sp.f1 + '-' + sp.f2, bs: 'BS' + sp.f1 + '-' + sp.f2, notch: 'N' + sp.f1}[sp.type] + (sp.family === 'butter' ? '' : '_' + {cheby1: 'C1', bessel: 'BE', fir: 'FIR'}[sp.family]);
    S.opDesc = `${nm} ${sp.type.toUpperCase()} ${zero ? 'sıfır faz' : 'tek geçiş'}${sp.family !== 'fir' && sp.type !== 'notch' ? ', derece ' + sp.order : ''}, f1=${sp.f1}${sp.type === 'bp' || sp.type === 'bs' ? ', f2=' + sp.f2 : ''}${sp.type === 'notch' ? ', Q=' + sp.Q : ''} Hz`;
    const c = addDerived(ch.name + '_' + tag, y, ch, a, a === 0 && b === ch.n); if (c.n !== ch.n) derTiming(c, ch, a); await addDerivedToPlot(c, ax);
    toast('Süzülmüş kanal eklendi: ' + c.name);
  });
}

/* ---------- İfade ---------- */
function resolveChannel(name) {
  let m = []; for (const f of allFiles()) for (const c of f.channels) if (c.name === name) m.push(c);
  if (!m.length) for (const f of allFiles()) for (const c of f.channels) if (c.name.endsWith('_' + name) || c.rest === name) m.push(c);
  if (!m.length) throw new Error('Kanal bulunamadı: ' + name);
  if (m.length > 1) { const onPlot = m.filter(c => S.plot.axes.some(a => a.traces.some(t => t.ch === c))); if (onPlot.length === 1) return onPlot[0]; throw new Error('Belirsiz ad "' + name + '": ' + m.slice(0, 3).map(c => c.name).join(', ') + '…'); }
  return m[0];
}
/* ---------- Akustik ---------- */
function buildAcoustic() {
  const r = h('div');
  r.append(card('Kaynak',
    fr('Kanal', h('select', {id: 'acSrc', title: 'Otomatik: etkin iz ses olarak çalınabiliyorsa o, değilse son dinlenen ya da akustik iz', onchange: e => { S.acPick = e.target.value; refreshAcSrc(); }})), h('div', {id: 'acSrcI', class: 'note'}),
    fr('Aralık', selIn('acScope', [['vis', 'Görünen aralık'], ['all', 'Tüm kanal']], 'vis')),
    fr('Hız çarpanı', numIn('acSpeed', 1, {min: 0.05, step: 'any'})), fr('Ses düzeyi', h('input', {type: 'range', id: 'acVol', min: 0, max: 1, step: 0.01, value: 0.5, oninput: e => { if (S.audio && S.audio.gain) S.audio.gain.gain.value = +e.target.value; if (S.audio && S.audio.el) S.audio.el.volume = Math.min(1, +e.target.value); }})),
    chkIn('acLoop', 'Döngü', false),
    h('div', {class: 'note'}, 'Hız çarpanı yalnız siz değiştirince değişir. Dinlemeden önce ses düzeyini düşük tutun.')));
  r.append(card('Otomatik temizleme',
    h('div', {class: 'note'}, 'Kaynak izi inceler: DC/eğilim, şebeke (50/60 Hz) ya da başka bir sabit frekanslı tonal parazit ve harmonikleri (arka planda aranır), düşük frekans gürültüsü, tık/pop ve sessiz bölümden gürültü profilini kendisi bulup aşağıdaki ayarları doldurur. Sonra dinleyip ayarları değiştirebilirsiniz.'),
    h('div', {class: 'btns'}, btn('Otomatik temizle (tespit + uygula)', acAutoRun, 'primary'), btn('Yalnız ayarla', () => acAuto(false)))));
  r.append(card('Parazit temizleme',
    fr('DC / eğilim', selIn('acDc', [['none', 'Yok'], ['mean', 'Ortalamayı çıkar'], ['lin', 'Doğrusal eğilimi çıkar']], 'mean')),
    h('div', {class: 'fr chk'}, h('label', {for: 'acHpOn'}, 'Yüksek geçiren (Hz)'), numIn('acHp', 20), h('input', {type: 'checkbox', id: 'acHpOn'})),
    h('div', {class: 'fr chk'}, h('label', {for: 'acLpOn'}, 'Alçak geçiren (Hz)'), numIn('acLp', 10000), h('input', {type: 'checkbox', id: 'acLpOn'})),
    h('div', {class: 'fr chk'}, h('label', {for: 'acNOn'}, 'Notch f0 (Hz)'), numIn('acNf', 50), h('input', {type: 'checkbox', id: 'acNOn'})),
    fr('  Q / harmonik', numIn('acNq', 30), numIn('acNh', 3, {min: 1, step: 1})),
    h('div', {class: 'fr chk', title: 'Darbe, kopma (ör. cıvata), çarpma gibi gerçek olaylar gürültü sayılmaz: tık / çıtırtı temizleme sönümü olan ya da güçlü olaylara dokunmaz, gürültü azaltma olay boyunca açılır.'}, h('label', {for: 'acProt'}, 'Olayları koru (darbe, kopma, çarpma)'), h('input', {type: 'checkbox', id: 'acProt', checked: true})),
    h('div', {class: 'fr chk'}, h('label', {for: 'acClOn'}, 'Tık / pop temizle'), h('input', {type: 'checkbox', id: 'acClOn'})),
    fr('  Pencere / σ', numIn('acClK', 5, {min: 1, step: 1}), numIn('acClS', 8)),
    h('div', {class: 'fr chk', title: 'Sık ve çok kısa (≤ 5 ms) geniş bant patlamaları (iletim / elektronik çıtırtısı) arka plan seviyesine indirir; yalnız 300 Hz üstü etkilenir.'}, h('label', {for: 'acCrOn'}, 'Çıtırtı bastır (eşik dB)'), numIn('acCrDb', 8), h('input', {type: 'checkbox', id: 'acCrOn'})),
    h('div', {class: 'fr chk'}, h('label', {for: 'acDnOn'}, 'Spektral gürültü azaltma'), h('input', {type: 'checkbox', id: 'acDnOn'})),
    fr('  Yöntem', selIn('acDnM', [['omlsa', 'OM-LSA (değişen gürültüyü izler)'], ['wiener', 'Wiener (sabit profil)']], 'omlsa')),
    fr('  Azaltma (dB) / α', numIn('acDnDb', 15, {title: 'En çok bastırma (OM-LSA: konuşma olmayan hücrelerde kazanç tabanı)'}), numIn('acDnA', 2, {title: 'Yalnız Wiener: aşırı çıkarma katsayısı'})),
    fr('  Gürültü aralığı (s)', numIn('acN0', ''), numIn('acN1', '')),
    fr('  Kuantalama adımı', numIn('acQ', '', {min: 0, placeholder: 'yok', title: 'Sinyal kaba kuantalıysa (az sayıda ayrık seviye) ADC adımı: gürültü tabanı en az adım²/12 alınır. Otomatik temizleme doldurur.'})),
    h('div', {class: 'btns'}, btn('Görünen aralığı gürültü yap', setNoiseFromView), btn('Aralığı kaldır', () => { S.acNoise = null; $('#acN0').value = ''; $('#acN1').value = ''; acBands(); })),
    h('div', {class: 'note'}, 'Gürültü aralığı: yalnızca arka plan gürültüsünün olduğu sessiz bir bölüm seçin. Wiener bu bölümün ortalama spektrumunu çıkarır; OM-LSA gürültüyü kayıt boyunca izler ve bu bölümü alt sınır olarak kullanır.'),
    h('div', {class: 'btns'}, h('button', {id: 'acCleanAdd', class: 'primary', title: 'Bu karttaki ayarlarla temizler, temiz kanalı ekler ve grafiğe çizer', onclick: acAddClean}, 'Temizle ve grafiğe ekle'))));
  r.append(card('Konuşma ve olaylar',
    fr('Ön ayar', selIn('acPreset', [['', '—'], ['clean', 'Temiz dinleme'], ['speech', 'Konuşma odaklı']], ''), h('button', {id: 'acPresetBtn', onclick: acPresetApply}, 'Uygula')),
    h('div', {class: 'fr chk', title: '100 Hz altı (uğultu, gövde titreşimi) ve 5 kHz üstü (tıslama) kesilir; konuşmanın anlaşılırlığını taşıyan bant kalır'}, h('label', {for: 'acSpOn'}, 'Konuşma bandı (100–5000 Hz)'), h('input', {type: 'checkbox', id: 'acSpOn'})),
    h('div', {class: 'fr chk', title: 'Ünsüzlerin (s, ş, t, k…) bulunduğu ~3 kHz çevresi yükseltilir'}, h('label', {for: 'acEqOn'}, 'Ünsüz vurgusu (+dB, 3 kHz)'), numIn('acEqDb', 4), h('input', {type: 'checkbox', id: 'acEqOn'})),
    h('div', {class: 'fr chk', title: 'Yalnız dinlerken: kısık konuşma yükseltilir, yüksek sesler sınırlanır; eşik altı (gürültü) yükseltilmez. Kanal / kalibre WAV etkilenmez.'}, h('label', {for: 'acAgc'}, 'Seviye dengeleme (dinleme)'), h('input', {type: 'checkbox', id: 'acAgc'})),
    h('div', {class: 'fr chk', title: 'Hız çarpanı 1 değilken sesi inceltip kalınlaştırmadan yavaşlatır / hızlandırır (WSOLA)'}, h('label', {for: 'acPitch'}, 'Yavaşlatırken perdeyi koru'), h('input', {type: 'checkbox', id: 'acPitch', checked: true})),
    h('div', {class: 'fr chk', title: 'Yalnız dinlerken: bulunan konuşma / olay bölümleri dışı 20 dB kısılır'}, h('label', {for: 'acMute'}, 'Bölüm dışını kıs (dinleme)'), h('input', {type: 'checkbox', id: 'acMute'})),
    h('div', {class: 'btns'}, btn('Konuşma ve olayları bul', acFindMarks, 'primary'), btn('İşaretleri kaldır', () => { S.acMarks = null; acMarksUI(); acBands(); })),
    h('div', {id: 'acMarks', class: 'acmarks'}),
    h('div', {class: 'note'}, 'Konuşma: 300–3400 Hz bandında gürültü tabanının üstünde, perdeli ve hece hızında dalgalanan bölümler (yeşil). Olay: geniş bantlı ani darbeler — kopma, çarpma, kırılma (kırmızı). Listeden seçerek o noktaya gidin; oynatma çubuğundaki ⇤ ⇥ ile bölümler arasında atlayın.')));
  r.append(card('Dinle ve kaydet',
    h('div', {class: 'btns', style: 'margin-top:0'}, btn('▶ Orijinal', () => acPlay(false), 'primary noic'), btn('▶ Temizlenmiş', () => acPlay(true), 'primary noic'), btn('■ Durdur', acStop, 'noic')),
    h('div', {class: 'actr', id: 'acTr'},
      h('button', {id: 'acBack', title: 'Geri sar (Shift+←)', onclick: () => acSkip(-1), disabled: true}, '⏪'),
      h('button', {id: 'acPP', title: 'Duraklat / devam (Shift+Boşluk)', onclick: acTogglePause, disabled: true}, '❚❚'),
      h('button', {id: 'acFwd', title: 'İleri sar (Shift+→)', onclick: () => acSkip(1), disabled: true}, '⏩'),
      selIn('acStep', [['1', '1 s'], ['5', '5 s'], ['10', '10 s'], ['30', '30 s']], '5'),
      h('input', {type: 'range', id: 'acSeek', min: 0, max: 1000, step: 1, value: 0, disabled: true, title: 'Sürükleyerek konuma git', 'aria-label': 'Oynatma konumu',
        oninput: e => { const A = S.audio; if (A && A.buf) acSeekTo(+e.target.value / 1000 * A.dur, true); }}),
      h('span', {id: 'acPos', class: 'muted'}, '–')),
    h('div', {class: 'btns'}, btn('Temizlenmiş kanalı ekle', acAddClean), btn('Önce/sonra spektrum', acCompare)),
    h('div', {class: 'btns'}, btn('WAV kaydet (orijinal)', () => acWav(false)), btn('WAV kaydet (temiz)', () => acWav(true))),
    h('div', {class: 'btns'}, btn('WAV kaydet (kalibre, 32-bit float)', () => acWav(false, true))),
    h('div', {class: 'note'}, 'Normal WAV dinlemek içindir: tepe değere göre ölçeklenir, mutlak seviye (Pa) kaybolur. Kalibre WAV örnekleri olduğu gibi (ör. Pa) 32-bit kayan noktalı yazar; MATView ya da bir ses/akustik analiz programında yeniden açıldığında değerler ve dB SPL (re 20 µPa) korunur.'),
    h('div', {id: 'acLog', class: 'note', style: 'white-space:pre-line'})));
  return r;
}
async function acAuto(add) {
  await busy('Parazitler analiz ediliyor…', async prog => { prog.n(2);
    const {tr, ax} = acGetSeg(), ch = tr.ch; await ensureLoaded(ch); const [a, b] = specRange(tr, ax, sv('acScope'));
    if (b - a < 1024) throw new Error('Aralık çok kısa');
    const x = DSP.segment(ch.data, ch.del, a, b), r = await DSPW.run('autoClean', [x, ch.fs]), p = r.plan;
    $('#acDc').value = p.dc; $('#acHpOn').checked = !!p.hp; if (p.hp) $('#acHp').value = p.hp; $('#acLpOn').checked = !!p.lp; if (p.lp) $('#acLp').value = p.lp;
    $('#acNOn').checked = !!p.notch; if (p.notch) { $('#acNf').value = p.notch; $('#acNq').value = p.nq; $('#acNh').value = p.nh; }
    if (p.dnMode === 'min') { $('#acN0').value = ''; $('#acN1').value = ''; S.acNoise = null; acBands(); }
    $('#acProt').checked = p.protect !== false; $('#acCrOn').checked = !!p.crackle; $('#acCrDb').value = p.crDb || 8; $('#acDnM').value = p.dnM || 'omlsa';
    $('#acQ').value = p.q ? +p.q.toPrecision(6) : ''; $('#acClOn').checked = p.click; $('#acClK').value = p.ck; $('#acClS').value = p.cs; $('#acDnOn').checked = p.dn; $('#acDnDb').value = p.dnDb; $('#acDnA').value = p.dnA;
    if (r.noise) { const t0 = ch.t(a + r.noise[0]), t1 = ch.t(a + r.noise[1]); $('#acN0').value = +t0.toPrecision(8); $('#acN1').value = +t1.toPrecision(8); S.acNoise = [t0, t1]; acBands(); }
    $('#acLog').textContent = 'OTOMATİK ANALİZ\n' + r.log.join('\n');
    if (add) await acAddClean();
  });
}
function setNoiseFromView() { const q = acSource(), ax = q ? q.ax : activeAxes(); if (!ax) return; $('#acN0').value = +ax.xlim[0].toPrecision(8); $('#acN1').value = +ax.xlim[1].toPrecision(8); S.acNoise = [ax.xlim[0], ax.xlim[1]]; acBands(); toast('Gürültü aralığı atandı'); }
function acGetSeg() {
  const q = acSource(); if (!q) throw new Error('Önce bir iz seçin (tercihen akustik, as…)');
  S.acLast = q.tr.ch.uid; return q;
}
// Dinlenecek iz: listeden seçilen; Otomatik'te etkin iz ses hızındaysa o, değilse son dinlenen, o da yoksa akustik iz. Böylece başka
// bir alt grafikte (ör. 200 Hz telemetri) yakınlaştırmak / kaydırmak ses kaynağını değiştirmez
function acPlotted() { const L = []; for (const ax of S.plot.axes) for (const tr of byAdd(ax)) if (tr.ch) L.push({tr, ax}); return L; }
function acSource() {
  const L = acPlotted(), by = id => L.find(q => String(q.tr.ch.uid) === String(id)), tr = activeTrace(), ax = activeAxes(), snd = c => c.kind === 'ac' || c.fs >= 3000;
  if (S.acPick && by(S.acPick)) return by(S.acPick);
  if (tr && tr.ch && snd(tr.ch)) return {tr, ax};
  return (S.acLast && by(S.acLast)) || L.find(q => q.tr.visible && q.tr.ch.kind === 'ac') || (tr && tr.ch ? {tr, ax} : null);
}
function refreshAcSrc() {
  const e = $('#acSrc'), inf = $('#acSrcI'); if (!e || !S.plot) return; const L = acPlotted(), seen = new Set(), P = S.acPick; S.acPick = P && L.some(q => String(q.tr.ch.uid) === P) ? P : ''; const q = acSource();
  const op = [['', 'Otomatik' + (q ? ' (' + q.tr.label + ')' : '')]]; for (const x of L) if (!seen.has(x.tr.ch.uid)) { seen.add(x.tr.ch.uid); op.push([x.tr.ch.uid, x.tr.label]); }
  const key = JSON.stringify([op, S.acPick]); if (e._k !== key) { e._k = key; e.replaceChildren(...op.map(([v, t]) => h('option', {value: v}, t))); e.value = S.acPick; }
  const c = q && q.tr.ch, tx = !c ? 'Grafikte iz yok.' : fmtNum(c.fs, 6) + ' Hz örnekleme' + (c.fs < 3000 ? ` · bu kanalda en çok ${fmtNum(c.fs / 2, 4)} Hz’e kadar ses var; duyulmuyorsa hız çarpanını yükseltin` : ''); if (inf.textContent !== tx) inf.textContent = tx;
}
// Tarayıcı 8 kHz altındaki tamponu çalmaz: hız çarpanını değiştirmek yerine sinyal k katına örneklenir (pencereli sinc; süre, perde aynı)
function acUp(y, k) {
  const H = 12, W = 2 * H, T = new Float64Array(k * W), n = y.length, out = new Float64Array(n * k);
  for (let p = 0; p < k; p++) { let s = 0; for (let j = 0; j < W; j++) { const u = j - H + 1 - p / k, v = Math.abs(u) < 1e-12 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u) * (Math.abs(u) < H ? 0.5 + 0.5 * Math.cos(Math.PI * u / H) : 0); T[p * W + j] = v; s += v; } for (let j = 0; j < W; j++) T[p * W + j] /= s; }
  for (let i = 0, o = 0; i < n; i++) for (let p = 0; p < k; p++, o++) { let s = 0; for (let j = 0, q = i - H + 1, t = p * W; j < W; j++, q++) s += T[t + j] * y[q < 0 ? 0 : q >= n ? n - 1 : q]; out[o] = s; }
  return out;
}
function acFit(y, rate) { if (rate >= 8000) return {y, rate}; const k = Math.ceil(8000 / rate); if (y.length * k > 1.2e8) throw new Error('Bu örnekleme hızında aralık dinlemek için çok uzun: daha kısa bir aralık seçin ya da hız çarpanını yükseltin'); return {y: acUp(y, k), rate: rate * k}; }
function opts() { return {dc: sv('acDc'), hp: ck('acHpOn') ? num('acHp') : 0, lp: ck('acLpOn') ? num('acLp') : 0, notch: ck('acNOn') ? num('acNf') : 0, nq: num('acNq'), nh: num('acNh') | 0, click: ck('acClOn'), ck: num('acClK') | 0, cs: num('acClS'), dn: ck('acDnOn'), dnDb: num('acDnDb'), dnA: num('acDnA'), q: num('acQ') > 0 ? num('acQ') : 0, protect: ck('acProt'), crackle: ck('acCrOn'), crDb: num('acCrDb') || 8, dnM: sv('acDnM'), sp: ck('acSpOn'), eq: ck('acEqOn') ? num('acEqDb') || 0 : 0}; }
// acPrepare'de çalışacak arka plan hesabı sayısı (yüzde için)
function acSteps(clean) { if (!clean || acCached(true)) return 0; const o = opts(), q = acSource(), fs = q && q.tr.ch ? q.tr.ch.fs : 48000, pc = (o.hp ? 1 : 0) + (o.lp && o.lp < fs / 2 ? 1 : 0) + (o.notch ? 1 : 0), w = o.dn && o.dnM === 'wiener'; return pc + (o.click ? 1 : 0) + (o.crackle ? 1 : 0) + (o.dn ? 1 : 0) + (w ? (num('acN1') > num('acN0') ? pc : 1) : 0) + (o.sp ? 1 : 0) + (o.eq && 3000 < fs * 0.45 ? 1 : 0); }
async function preChain(x, fs, o, log) {
  let y = x;
  if (o.dc === 'mean') { let m = 0; for (const v of y) m += v; m /= y.length; y = y.map(v => v - m); } else if (o.dc === 'lin') y = DSP.detrendLinear(y);
  const own = () => y === x ? [] : [y];   // girişi (çağıranın dizisi) aktarma
  if (o.hp) y = await DSPW.run('filtfilt', [DSP.design('hp', {order: 4, f1: o.hp}, fs), y], own());
  if (o.lp && o.lp < fs / 2) y = await DSPW.run('filtfilt', [DSP.design('lp', {order: 4, f1: o.lp}, fs), y], own());
  if (o.notch) y = await DSPW.run('filtfilt', [DSP.design('notch', {f1: o.notch, Q: o.nq, harmonics: o.nh}, fs), y], own());
  return y;
}
// Temizlenmiş sonuç önbelleği: aynı kanal, aralık ve ayarlarla yeniden istenirse (ör. otomatik temizlemeden sonra
// "temiz oynat") hesap tekrarlanmaz
function acKey(ch, a, b) { return JSON.stringify([ch.uid || ch.name, ch.n, a, b, opts(), num('acN0'), num('acN1')]); }
function acCached(clean) {
  if (!clean) return false;
  try { const {tr, ax} = acGetSeg(), ch = tr.ch; if (ch.acClean) return true; if (!ch.data) return false; const [a, b] = specRange(tr, ax, sv('acScope')); return !!S.acCache && S.acCache.key === acKey(ch, a, b); } catch (_) { return false; }
}
async function acPrepare(clean) {
  const {tr, ax} = acGetSeg(), ch = tr.ch; await ensureLoaded(ch); const fs = ch.fs; const [a, b] = specRange(tr, ax, sv('acScope'));
  if (b - a < 256) throw new Error('Aralık çok kısa');
  // seçili iz zaten temizlenmiş kanal (…_temiz): yeniden temizlenmez, olduğu gibi kullanılır
  if (clean && ch.acClean) { const r = await acPrepare0(false, ch, fs, a, b, ax); r.log.push('Seçili kanal zaten temizlenmiş: olduğu gibi kullanıldı'); return r; }
  if (clean) { const key = acKey(ch, a, b), c = S.acCache; if (c && c.key === key && c.ch === ch) return Object.assign({}, c.res, {ax, log: c.res.log.concat(['(önceki temizleme sonucu kullanıldı)'])}); }
  const res = await acPrepare0(clean, ch, fs, a, b, ax);
  if (clean) S.acCache = {key: acKey(ch, a, b), ch, res};
  return res;
}
async function acPrepare0(clean, ch, fs, a, b, ax) {
  let x = DSP.segment(ch.data, ch.del, a, b), log = [];
  if (!clean) { let m = 0; for (const v of x) m += v; m /= x.length; return {y: x.map(v => v - m), fs, a, b, ch, log, raw: x, ax}; }
  const o = opts(); let y = await preChain(x, fs, o);
  if (o.click) { const r = await DSPW.run('declick', [y, o.ck, o.cs, 2, o.protect ? Math.round(fs * 0.002) : 0]); y = r.y; log.push(`Tık temizleme: ${r.events} olay, ${fmtCnt(r.count)} örnek düzeltildi` + (r.kept ? `, ${r.kept} darbe olayı korundu` : '')); }
  const pre = y;   // gürültü profili için (çıtırtı dahil arka plan)
  if (o.crackle) { const r = await DSPW.run('decrackle', [y, fs, {thrDb: o.crDb, keepDb: o.protect ? 30 : 200}]); y = r.y; log.push(`Çıtırtı bastırma: ${fmtCnt(r.bursts)} kısa patlama (saniyede ${r.rate.toFixed(0)})` + (o.protect && r.kept ? `, ${fmtCnt(r.kept)} uzun / güçlü olay korundu` : '')); }
  if (o.dn && o.dnM !== 'wiener') {
    const n0 = num('acN0'), n1 = num('acN1'), N = DSP.omlsaN(fs); let floor = null;
    if (n1 > n0) {
      const na = Math.max(0, Math.floor(ch.timeIdx(n0))) - a, nb = Math.min(ch.n, Math.ceil(ch.timeIdx(n1))) - a;
      if (na >= 0 && nb <= pre.length && nb - na >= N) floor = DSP.noiseProfile(pre.subarray(na, nb), N);
      else { const nz = await preChain(DSP.segment(ch.data, ch.del, na + a, nb + a), fs, o); if (nz.length >= N) floor = DSP.noiseProfile(nz, N); }
    }
    const r = await DSPW.run('omlsa', [y, fs, {gminDb: -Math.abs(o.dnDb || 15), noiseFloor: floor, minVar: o.q * o.q / 12, protect: o.protect, floorScale: o.sp ? 0.5 : 1}]);
    y = r.y; log.push(`OM-LSA: en çok ${Math.abs(o.dnDb || 15)} dB, gürültü kayıt boyunca izlendi` + (floor ? ' (sessiz bölüm alt sınır)' : '') + (o.protect ? `; ${r.events.length} darbe olayında kazanç açık tutuldu` : ''));
  } else if (o.dn) {
    const n0 = num('acN0'), n1 = num('acN1');
    if (n1 > n0) {
      const na = Math.max(0, Math.floor(ch.timeIdx(n0))), nb = Math.min(ch.n, Math.ceil(ch.timeIdx(n1)));
      const nz = await preChain(DSP.segment(ch.data, ch.del, na, nb), fs, o); y = await DSPW.run('spectralDenoise', [y, nz, {nfft: 2048, reduceDb: o.dnDb, alpha: o.dnA, minVar: o.q * o.q / 12}], y === x ? [nz] : [y, nz]); log.push(`Gürültü profili: ${fmtCnt(nb - na)} örnek (seçilen sessiz bölüm)`);
    } else {   // sessiz bölüm verilmedi: durağan gürültü tabanı sinyalden tahmin edilir
      const Pn = await DSPW.run('noiseFloorMinStat', [y, 2048, 0.1]); y = await DSPW.run('spectralDenoise', [y, null, {nfft: 2048, reduceDb: o.dnDb, alpha: o.dnA, noisePower: Pn, minVar: o.q * o.q / 12}], y === x ? [] : [y]); log.push('Gürültü profili: sinyalden otomatik tahmin (frekans başına en düşük %10 çerçeve)');
    }
  }
  if (o.sp) { y = await DSPW.run('filtfilt', [DSP.design('bp', {order: 4, f1: Math.min(100, fs * 0.1), f2: Math.min(5000, fs * 0.45)}, fs), y], y === x ? [] : [y]); log.push('Konuşma bandı: 100–' + Math.round(Math.min(5000, fs * 0.45)) + ' Hz'); }
  if (o.eq && 3000 < fs * 0.45) { y = await DSPW.run('filtfilt', [DSP.design('peak', {f1: 3000, gain: o.eq / 2, Q: 0.8}, fs), y], y === x ? [] : [y]); log.push('Ünsüz vurgusu: +' + o.eq + ' dB (3 kHz)'); }
  return {y, fs, a, b, ch, log, raw: x, ax};
}
function acStop() { const A = S.audio; if (A) { try { A.src && A.src.stop(); } catch (e) {} if (A.el) { try { A.el.pause(); } catch (_) {} } clearTimeout(A.chk); A.stopped = true; A.buf = null; } S.plot.playhead = null; S.plot.xtra = null; S.plot.invalidate(); acTrUI(); }
// grafikteki oynatma çubuğu: çalan kanalın alt grafiğinin altında (eksen yazılarından sonra) şerit
function acBarSync(P, ov) {
  const A = S.audio, on = !!(A && A.buf && !A.stopped && A.ax && P.axes.includes(A.ax) && A.ax.rect);
  let bar = P._acBar;
  if (!on) { if (bar) bar.remove(); if (P.xtra) { P.xtra = null; P.invalidate(); } return; }
  if (!P.xtra || P.xtra.ax !== A.ax) { P.xtra = {ax: A.ax, px: 34}; P.invalidate(); }
  if (!bar) {
    const b = (cls, title, fn, txt) => h('button', {class: cls, title, 'aria-label': title, onclick: e => { e.stopPropagation(); fn(); }}, txt);
    bar = P._acBar = h('div', {class: 'acbar', onpointerdown: e => e.stopPropagation(), onwheel: e => e.stopPropagation()},
      b('acb-back', 'Geri sar (Shift+←)', () => acSkip(-1), '⏪'), b('acb-pp', 'Duraklat / devam (Shift+Boşluk)', acTogglePause, '❚❚'), b('acb-fwd', 'İleri sar (Shift+→)', () => acSkip(1), '⏩'),
      h('input', {type: 'range', class: 'acb-seek', min: 0, max: 1000, step: 1, value: 0, title: 'Sürükleyerek konuma git', 'aria-label': 'Oynatma konumu', oninput: e => { const A = S.audio; if (A && A.buf) acSeekTo(+e.target.value / 1000 * A.dur, true); }}),
      h('span', {class: 'acb-pos'}), h('span', {class: 'acb-nm'}), b('acb-prev', 'Önceki konuşma / olay', () => acJumpMark(-1), '⇤'), b('acb-next', 'Sonraki konuşma / olay', () => acJumpMark(1), '⇥'), b('acb-x', 'Durdur', acStop, '■'));
  }
  if (!bar.isConnected || bar.parentElement !== ov) ov.append(bar);
  const r = A.ax.rect, last = A.ax.row === P.axes[P.axes.length - 1].row;
  bar.style.left = r.x + 'px'; bar.style.width = r.w + 'px'; bar.style.top = (r.y + r.h + (last ? fzM().B - 2 : 9 + FZ.tick)) + 'px';
  acTrUI();
}
// konum (sinyal saniyesi): offset + (şimdi − başlangıç) × hız; döngüde süreye göre sarılır
function acPos() { const A = S.audio; if (!A || !A.buf) return 0; let el = A.paused ? A.offset : A.mode === 'el' ? A.el.currentTime * A.speed : A.offset + (A.ctx.currentTime - A.start) * A.speed; if (A.loop) el = ((el % A.dur) + A.dur) % A.dur; return Math.max(0, Math.min(A.dur, el)); }
// çalınan saniye ↔ grafikteki zaman: kanalın örnekleri üzerinden (zaman ekseni eşlemesi, ofset ve kayıp paketler dahil)
const acT = (A, el) => A.ch.t(A.a + el * A.fs), acEl = (A, t) => (A.ch.timeIdx(t) - A.a) / A.fs;
function acStartAt(el) {
  const A = S.audio; if (!A || !A.buf) return;
  if (A.mode === 'el') {   // yedek oynatıcı: <audio> öğesi (Web Audio çıkışı ilerlemiyorsa)
    el = Math.max(0, Math.min(A.dur, el)); const au = A.el; au.loop = A.loop; au.volume = Math.min(1, +sv('acVol'));
    try { au.currentTime = Math.min(A.dur / A.speed - 1e-3, el / A.speed); } catch (_) {}
    Object.assign(A, {offset: el, paused: false, stopped: false});
    au.onended = () => { if (S.audio === A && !A.loop && !A.paused) { A.offset = A.dur; A.paused = true; S.plot.playhead = null; S.plot.invalidate(); acTrUI(); } };
    const pr = au.play(); if (pr && pr.catch) pr.catch(e => { A.paused = true; acTrUI(); toast('Ses çalınamadı: ' + (e && e.message || e) + ' — Windows ses çıkış aygıtını (hoparlör / kulaklık) denetleyin.', 9000); });
    acTrUI(); requestAnimationFrame(acTick); return;
  }
  if (A.ctx.state === 'suspended') { try { A.ctx.resume(); } catch (_) {} }
  if (A.src) { A.src.onended = null; try { A.src.stop(); } catch (e) {} }
  el = Math.max(0, Math.min(A.dur, el));
  const src = A.ctx.createBufferSource(); src.buffer = A.buf; src.loop = A.loop; src.connect(A.gain);
  src.start(0, Math.min(A.buf.duration - 1e-3, el / A.speed));
  Object.assign(A, {src, start: A.ctx.currentTime, offset: el, paused: false, stopped: false});
  src.onended = () => { if (S.audio === A && A.src === src && !A.loop && !A.paused) { A.offset = A.dur; A.paused = true; S.plot.playhead = null; S.plot.invalidate(); acTrUI(); } };
  acTrUI(); requestAnimationFrame(acTick);
  // Web Audio saati ilerlemiyorsa (ses aygıtı açılamadı / askıda) <audio> öğesiyle çal
  clearTimeout(A.chk); const c0 = A.ctx.currentTime; A.chk = setTimeout(() => { if (S.audio !== A || A.paused || A.stopped || A.mode === 'el') return; if (A.ctx.state !== 'running' || A.ctx.currentTime - c0 < 0.2) acToElement(A, el); }, 900);
}
function acToElement(A, el) {
  try { if (A.src) { A.src.onended = null; A.src.stop(); } } catch (_) {}
  const d = A.buf.getChannelData(0), url = URL.createObjectURL(DSP.wavBlob(d, A.buf.sampleRate, {float: true}));
  const au = S.acEl || (S.acEl = new Audio()); if (au._url) URL.revokeObjectURL(au._url); au._url = url; au.src = url; au.preload = 'auto';
  A.mode = 'el'; A.el = au; A.src = null;
  const why = 'Web Audio durumu: ' + A.ctx.state + ', saat ' + A.ctx.currentTime.toFixed(2) + ' s, ' + A.ctx.sampleRate + ' Hz';
  const lg = $('#acLog'); if (lg) lg.textContent += (lg.textContent ? '\n' : '') + 'Ses çıkışı: Web Audio ilerlemedi (' + why + '); yedek oynatıcıya (<audio>) geçildi.';
  acStartAt(el);
}
function acTick() {
  const A = S.audio; if (!A || !A.buf || A.stopped) return;
  const el = acPos(); S.plot.playhead = acT(A, el); S.plot.invalidate(); acTrUI(el);
  if (!A.paused) requestAnimationFrame(acTick);
}
function acSeekTo(el, keepPaused) { const A = S.audio; if (!A || !A.buf) return; if (A.paused && keepPaused) { A.offset = Math.max(0, Math.min(A.dur, el)); S.plot.playhead = acT(A, A.offset); S.plot.invalidate(); acTrUI(); } else acStartAt(el); }
function acSkip(dir) { const A = S.audio; if (!A || !A.buf) return; acSeekTo(acPos() + dir * (+sv('acStep') || 5), true); }
function acTogglePause() {
  const A = S.audio; if (!A || !A.buf) return;
  if (A.paused) { acStartAt(A.offset >= A.dur - 1e-3 ? 0 : A.offset); return; }
  A.offset = acPos(); A.paused = true; clearTimeout(A.chk); if (A.mode === 'el') { try { A.el.pause(); } catch (_) {} } if (A.src) { A.src.onended = null; try { A.src.stop(); } catch (e) {} } acTrUI();
}
function acTrUI(el) {
  const A = S.audio, on = !!(A && A.buf && !A.stopped); for (const id of ['acBack', 'acPP', 'acFwd', 'acSeek']) { const e = $('#' + id); if (e) e.disabled = !on; }
  if (el == null) el = on ? acPos() : 0;
  // sabit basamak (2 ondalık) + sabit genişlikli kutu: süre akarken çubuk uzayıp kısalmaz
  const dg = on ? A.dur.toFixed(2).length : 0, t = on ? `${el.toFixed(2).padStart(dg, '\u2007')} / ${A.dur.toFixed(2)} s` + (A.paused ? ' · duraklatıldı' : '') : '–', v = on ? Math.round(el / A.dur * 1000) : 0, pp = on && A.paused ? '▶' : '❚❚';
  const wch = on ? (2 * dg + 6 + 17) + 'ch' : '';
  const set = (e, k, x) => { if (e && e[k] !== x) e[k] = x; };
  set($('#acPP'), 'textContent', pp); set($('#acPos'), 'textContent', t); { const ps = $('#acPos'); if (ps && ps.style.width !== wch) ps.style.width = wch; } { const sk = $('#acSeek'); if (sk && on && document.activeElement !== sk) sk.value = v; }
  const bar = S.plot && S.plot._acBar; if (bar && bar.isConnected) {
    set(bar.querySelector('.acb-pp'), 'textContent', pp); set(bar.querySelector('.acb-pos'), 'textContent', t); { const ps = bar.querySelector('.acb-pos'); if (ps.style.width !== wch) ps.style.width = wch; }
    set(bar.querySelector('.acb-nm'), 'textContent', on ? (A.clean ? 'temizlenmiş' : 'orijinal') + (A.speed !== 1 ? ' · ×' + fmtNum(A.speed, 3) : '') : '');
    const sk = bar.querySelector('.acb-seek'); if (sk && on && document.activeElement !== sk) sk.value = v;
  }
}
// Ses çıkışı tıklama anında (kullanıcı etkileşimi geçerliyken) açılır: uzun temizleme sonrasında oluşturulan
// AudioContext tarayıcı / WebView2 tarafından askıda bırakılır ve ses çalmaz.
function acCtx() {
  if (!S.acEl) { try { S.acEl = new Audio(); } catch (_) {} }
  let c = S.acCtx; if (!c || c.state === 'closed') { c = S.acCtx = new (window.AudioContext || window.webkitAudioContext)(); }
  if (c.state === 'suspended') { try { c.resume(); } catch (_) {} }
  return c;
}
async function acCtxReady(c) {
  if (c.state === 'running') return true;
  try { await Promise.race([c.resume(), sleep(1500)]); } catch (_) {}
  return c.state === 'running';
}
async function acPlay(clean) {
  const ctx0 = acCtx();
  acStop();
  await busy(clean && !acCached(true) ? 'Temizleniyor…' : 'Hazırlanıyor…', async prog => { prog.n(1 + acSteps(clean) + (ck('acAgc') ? 1 : 0) + (ck('acPitch') && Math.abs((num('acSpeed') || 1) - 1) > 1e-3 ? 1 : 0));
    const p = await acPrepare(clean); $('#acLog').textContent = p.log.join('\n');
    let y = p.y, fs = p.fs, dec = 1; while (fs / dec > 96000) dec++; if (dec > 1) { const o = new Float64Array(Math.floor(y.length / dec)); for (let i = 0; i < o.length; i++) o[i] = y[i * dec]; y = o; fs /= dec; }
    const speed = Math.max(0.05, num('acSpeed') || 1);
    const dur = y.length / fs, extra = [];
    // yalnız dinleme: bölüm dışını kıs, seviye dengeleme, perdeyi koruyarak hız (kanal ve WAV'lar etkilenmez)
    if (ck('acMute') && S.acMarks && (S.acMarks.speech.length || S.acMarks.events.length)) {
      const g = new Float64Array(y.length).fill(0.1), at = t => Math.round((p.ch.timeIdx(t) - p.a) / dec), rp = Math.max(1, Math.round(fs * 0.02));
      for (const m of S.acMarks.speech.concat(S.acMarks.events)) { const i0 = Math.max(0, at(m.t0) - rp), i1 = Math.min(y.length, at(m.t1) + rp); for (let i = i0; i < i1; i++) g[i] = 1; }
      let c = 0.1; const k = 1 / rp; y = Float64Array.from(y, (v, i) => { c += (g[i] - c) * k; return v * c; }); extra.push('bölüm dışı −20 dB');
    }
    if (ck('acAgc')) { y = await DSPW.run('levelAgc', [y, fs, {}]); extra.push('seviye dengeleme'); }
    let rate = fs * speed;
    if (ck('acPitch') && Math.abs(speed - 1) > 1e-3 && fs >= 3000) { y = await DSPW.run('wsola', [y, fs, speed]); rate = fs; extra.push('perde korunarak ×' + fmtNum(speed, 3)); }
    if (extra.length) $('#acLog').textContent += (p.log.length ? '\n' : '') + 'Dinleme: ' + extra.join(', ');
    const ctx = ctx0.state === 'closed' ? acCtx() : ctx0;
    await acCtxReady(ctx);   // askıda kalırsa acStartAt <audio> yedeğine geçer
    { const f = acFit(y, rate); if (f.y !== y) await sleep(0); y = f.y; rate = Math.round(f.rate); }
    const buf = ctx.createBuffer(1, y.length, rate), d = buf.getChannelData(0);
    const sm = []; const st = Math.max(1, Math.floor(y.length / 20000)); for (let i = 0; i < y.length; i += st) sm.push(Math.abs(y[i])); sm.sort((u, v) => u - v); const pk = sm[Math.floor(sm.length * 0.999)] || 1;
    const nrm = 0.9 / pk, fade = Math.min(Math.floor(rate * 0.01), y.length >> 2);
    for (let i = 0; i < y.length; i++) { let v = y[i] * nrm; v = v > 1 ? 1 : v < -1 ? -1 : v; if (i < fade) v *= i / fade; else if (i > y.length - fade) v *= (y.length - i) / fade; d[i] = v; }
    const gain = ctx.createGain(); gain.gain.value = +sv('acVol'); gain.connect(ctx.destination);
    S.audio = {ctx, buf, gain, src: null, ax: p.ax, clean, ch: p.ch, a: p.a, fs: p.fs, get t0() { return this.ch.t(this.a); }, speed, dur, loop: ck('acLoop'), offset: 0, paused: false, stopped: false, start: ctx.currentTime};
    acStartAt(0);
  });
}
// ---- konuşma / olay işaretleri ----
function acBands() {
  const keep = (S.plot.bands || []).filter(b => !b.ac), out = [];
  if (S.acNoise) out.push({x0: S.acNoise[0], x1: S.acNoise[1], color: '#2aa198', ac: 'noise'});
  if (S.acMarks) { for (const m of S.acMarks.speech) out.push({x0: m.t0, x1: m.t1, color: '#2e9e44', ac: 'sp'}); for (const m of S.acMarks.events) out.push({x0: m.t0, x1: Math.max(m.t1, m.t0 + 0.01), color: '#d62728', ac: 'ev'}); }
  S.plot.bands = keep.concat(out); S.plot.invalidate();
}
function acPresetApply() {
  const v = sv('acPreset'); if (!v) return;
  const set = (id, on) => { const e = $('#' + id); if (e) e.checked = on; };
  set('acDnOn', true); $('#acDnM').value = 'omlsa'; set('acProt', true);
  if (v === 'speech') { $('#acDnDb').value = 15; set('acSpOn', true); set('acEqOn', true); set('acAgc', true); toast('Konuşma odaklı: OM-LSA 15 dB, konuşma bandı, ünsüz vurgusu, seviye dengeleme'); }
  else { $('#acDnDb').value = 25; set('acSpOn', false); set('acEqOn', false); set('acAgc', false); toast('Temiz dinleme: OM-LSA 25 dB, tam bant'); }
}
async function acFindMarks() {
  await busy('Konuşma ve olaylar aranıyor…', async prog => { prog.n(3 + acSteps(true));
    const p = await acPrepare(true), T = i => p.ch.t(p.a + i), fs = p.fs;
    let base = p.raw; { let m = 0; for (const v of base) m += v; m /= base.length; base = base.map(v => v - m); }
    const ev = await DSPW.run('transientEvents', [base, fs, {thrDb: 12}]);
    const sp = await DSPW.run('speechSegments', [p.y, fs, {events: ev}]);
    S.acMarks = {ch: p.ch, speech: sp.map(s => ({t0: T(s.i0), t1: T(s.i1), snr: s.snr})), events: ev.map(e => ({t0: T(e.i0), t1: T(e.i1), tp: T(e.ip), db: e.db, peak: e.peak}))};
    acMarksUI(); acBands();
    $('#acLog').textContent = p.log.join('\n') + (p.log.length ? '\n' : '') + `Bulunan: ${sp.length} konuşma bölümü, ${ev.length} darbe olayı`;
  });
}
function acMarkList() { const M = S.acMarks; if (!M) return []; return M.speech.map(m => Object.assign({k: 'sp'}, m)).concat(M.events.map(m => Object.assign({k: 'ev'}, m))).sort((a, b) => a.t0 - b.t0); }
function acMarksUI() {
  const box = $('#acMarks'); if (!box) return; box.replaceChildren();
  const L = acMarkList(); if (!S.acMarks) return;
  if (!L.length) { box.append(h('div', {class: 'muted'}, 'Konuşma ya da darbe olayı bulunamadı')); return; }
  const fk = S.acMkF || '';
  box.append(h('div', {class: 'acmkh'}, h('span', {class: 'muted'}, `${S.acMarks.speech.length} konuşma · ${S.acMarks.events.length} olay`),
    h('select', {title: 'Türe göre süz', onchange: e => { S.acMkF = e.target.value; acMarksUI(); }}, ...[['', 'Tümü'], ['sp', 'Konuşma'], ['ev', 'Olay']].map(([v, t]) => h('option', {value: v, selected: v === fk}, t)))));
  for (const m of L.filter(m => !fk || m.k === fk).slice(0, 300)) box.append(h('button', {class: 'acmk ' + m.k, title: 'Bu noktaya git' + (S.audio && S.audio.buf ? ' (çalarken oradan sürdürür)' : ''), onclick: () => acGoMark(m)},
    h('span', {class: 'dot'}), `${fmtNum(m.t0, 5)} s`, h('span', {class: 'muted'}, m.k === 'sp' ? ` konuşma · ${fmtNum(m.t1 - m.t0, 3)} s · ${m.snr.toFixed(0)} dB` : ` olay · +${m.db.toFixed(0)} dB · ${fmtNum((m.t1 - m.t0) * 1000, 3)} ms`)));
}
function acGoMark(m) {
  const A = S.audio;
  if (A && A.buf && !A.stopped) { acSeekTo(Math.max(0, acEl(A, m.t0) - 0.3), false); return; }
  const src = acSource(), ax = src ? src.ax : activeAxes(); if (!ax) return; const w = Math.max((m.t1 - m.t0) * 3, 0.5), c = (m.t0 + m.t1) / 2; ax.xlim = [c - w / 2, c + w / 2]; S.plot.invalidate();
}
function acJumpMark(dir) {
  const A = S.audio, L = acMarkList(); if (!A || !A.buf || !L.length) { toast('Önce "Konuşma ve olayları bul"'); return; }
  const t = acT(A, acPos()); let m = null;
  if (dir > 0) m = L.find(x => x.t0 > t + 0.35); else for (const x of L) if (x.t0 < t - 0.5) m = x;
  if (m) acSeekTo(Math.max(0, acEl(A, m.t0) - 0.3), true); else toast(dir > 0 ? 'Sonrasında bölüm yok' : 'Öncesinde bölüm yok');
}
// grafikteki oynatma çizgisi tutulup sürüklenerek konuma gidilir (sürüklerken ses duraklar, bırakınca kaldığı yerden sürer)
(function () {
  const near = e => {
    const A = S.audio, P = S.plot; if (!A || !A.buf || A.stopped || P.playhead == null || S.view !== 'time') return null;
    const ax = A.ax && P.axes.includes(A.ax) ? A.ax : null; if (!ax || !ax.rect) return null;
    const r = P.cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, px = P.xPx(ax, P.playhead);
    return Math.abs(x - px) <= 6 && P.axes.some(a => a.rect && y >= a.rect.y && y <= a.rect.y + a.rect.h && x >= a.rect.x && x <= a.rect.x + a.rect.w) ? {ax, r} : null;
  };
  const hook = () => {
    const P = S.plot; if (!P || !P.cv || P._phHook) return; P._phHook = true; const cv = P.cv; let drag = null, prevCur = null;
    cv.addEventListener('pointermove', e => {
      if (drag) return; const n = near(e);
      if (n && prevCur === null) { prevCur = cv.style.cursor; cv.style.cursor = 'ew-resize'; cv.title = 'Oynatma konumunu sürükleyin'; }
      else if (!n && prevCur !== null) { cv.style.cursor = prevCur; prevCur = null; cv.title = ''; }
    });
    cv.addEventListener('pointerdown', e => {
      if (e.button !== 0) return; const n = near(e); if (!n) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const A = S.audio, was = !A.paused; if (was) acTogglePause();
      drag = {ax: n.ax, was}; try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      const mv = ev => { const r = cv.getBoundingClientRect(), t = P.pxX(drag.ax, ev.clientX - r.left); acSeekTo(Math.max(0, Math.min(A.dur, acEl(A, t))), true); };
      const up = () => { cv.removeEventListener('pointermove', mv, true); cv.removeEventListener('pointerup', up, true); cv.removeEventListener('pointercancel', up, true); const d = drag; drag = null; if (d && d.was && S.audio === A && A.paused) acTogglePause(); };
      cv.addEventListener('pointermove', mv, true); cv.addEventListener('pointerup', up, true); cv.addEventListener('pointercancel', up, true);
    }, true);
  };
  window.addEventListener('DOMContentLoaded', () => setTimeout(hook, 0)); if (document.readyState !== 'loading') setTimeout(hook, 0);
})();
// Shift+← / Shift+→ sar, Shift+Boşluk duraklat (yalnız ses çalarken; giriş kutularında değil)
window.addEventListener('keydown', e => {
  const A = S.audio; if (!A || !A.buf || A.stopped || !e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
  const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== 'range') return;
  if (e.key === 'ArrowLeft') { e.preventDefault(); acSkip(-1); } else if (e.key === 'ArrowRight') { e.preventDefault(); acSkip(1); } else if (e.key === ' ') { e.preventDefault(); acTogglePause(); }
}, true);
async function acAddClean() {
  await busy('Temizleniyor…', async prog => { prog.n(1 + acSteps(true));
    const p = await acPrepare(true); $('#acLog').textContent = p.log.join('\n');
    S.opDesc = 'akustik otomatik/elle temizleme'; const c = addDerived(p.ch.name + '_temiz', p.y, p.ch, p.a, p.a === 0 && p.b === p.ch.n); if (c.n !== p.ch.n) derTiming(c, p.ch, p.a); c.acClean = true; await addDerivedToPlot(c, p.ax);
  });
}
async function acCompare() {
  await busy('Spektrum karşılaştırılıyor…', async prog => { prog.n(2 + acSteps(true));
    const o = await acPrepare(false), c = await acPrepare(true); acDrawCompare(o, c); $('#acLog').textContent = c.log.join('\n');
  });
}
// Önce/sonra spektrumunu çizer; ölçüm özetini döndürür
function acDrawCompare(o, c) {
  { const P = S.specPlot; P.axes.slice().forEach(a => P.removeAxes(a));
    const sa = P.addAxes({title: 'Önce / sonra (PSD)', ylabel: 'PSD (dB re birim²/Hz)', xlabel: 'Frekans (Hz)'});
    for (const [p, nm, col] of [[o, 'Orijinal', '#8b929b'], [c, 'Temizlenmiş', '#0072BD']]) { const r = DSP.welch(p.y, p.fs, {nfft: 4096, overlap: .5, scale: 'psd', maxSeg: 3000}); sa.traces.push({kind: 'xy', x: r.f, y: r.y.map(v => 10 * Math.log10(v + 1e-300)), label: nm, color: col, width: 1, visible: true, raw: r.y}); }
    P.fitAll(); switchView('spec');
  }
  const W = o2 => DSP.welch(o2.y, o2.fs, {nfft: 4096, overlap: .5, scale: 'psd', maxSeg: 3000}), wo = W(o), wc = W(c), fs = o.fs, med = a => { const v = Array.from(a).sort((p, q) => p - q); return v[v.length >> 1]; };
  const lo = Math.max(wo.f.findIndex(f => f > fs * 0.02), 1), hi = wo.f.findIndex(f => f > fs * 0.45), idx = []; for (let i = lo; i < (hi < 0 ? wo.f.length : hi); i++) idx.push(i);
  const rms = a => { let s = 0, s2 = 0; for (const v of a) { s += v; s2 += v * v; } const m = s / a.length; return Math.sqrt(Math.max(0, s2 / a.length - m * m)); };
  const floorDb = 10 * Math.log10(med(idx.map(i => wc.y[i])) / med(idx.map(i => wo.y[i])));
  return {rmsO: rms(o.y), rmsC: rms(c.y), floorDb, wo, wc};
}
// Tek tık: tespit et + uygula + temiz kanalı ekle + önce/sonra spektrum + ölçülen etki
async function acAutoRun() {
  await acAuto(false);
  await busy('Temizleniyor…', async prog => { prog.n(2 + acSteps(true));
    const o = await acPrepare(false), c = await acPrepare(true), m = acDrawCompare(o, c), p = opts();
    const ch = c.ch, d = addDerived(ch.name + '_temiz', c.y, ch, c.a, c.a === 0 && c.b === ch.n); if (d.n !== ch.n) derTiming(d, ch, c.a); d.acClean = true; await addDerivedToPlot(d, c.ax); switchView('spec');
    const lines = [$('#acLog').textContent, '', 'UYGULANAN: ' + [p.dc !== 'none' ? 'DC' : '', p.hp ? 'HP ' + p.hp + ' Hz' : '', p.lp ? 'LP ' + p.lp + ' Hz' : '', p.notch ? 'Notch ' + p.notch + ' Hz×' + p.nh : '', p.click ? 'tık temizleme' : '', p.crackle ? 'çıtırtı bastırma' : '', p.dn ? (p.dnM === 'wiener' ? 'Wiener ' : 'OM-LSA ') + p.dnDb + ' dB' : '', p.protect ? 'olay koruma' : ''].filter(Boolean).join(', '),
      ...c.log, 'ETKİ (ölçülen):', `  Toplam RMS: ${m.rmsO.toPrecision(4)} → ${m.rmsC.toPrecision(4)} (${(100 * (m.rmsC / m.rmsO - 1)).toFixed(1)} %)`, `  Gürültü tabanı (medyan PSD): ${m.floorDb.toFixed(1)} dB`];
    if (p.notch) { let mx = -Infinity; for (let i = 0; i < m.wo.f.length; i++) if (Math.abs(m.wo.f[i] - p.notch) < 1.5) mx = Math.max(mx, 10 * Math.log10(m.wc.y[i] / m.wo.y[i])); if (isFinite(mx)) lines.push(`  ${p.notch} Hz tepesi: ${mx.toFixed(1)} dB`); }
    if (Math.abs(m.floorDb) < 0.5 && !p.notch && !p.click) lines.push('  Belirgin bir etki yok: kayıtta giderilebilecek parazit bulunamadı (kırpılma varsa filtreyle düzeltilemez).');
    $('#acLog').textContent = lines.join('\n');
  });
}
async function acWav(clean, calib) {
  await busy('WAV hazırlanıyor…', async prog => { prog.n(1 + acSteps(clean));
    const p = await acPrepare(clean); let y = p.y, fs = p.fs;
    if (calib) { const r = Math.round(fs); if (Math.abs(r - fs) > 1e-6 * fs) toast('Örnekleme ' + fmtNum(fs, 8) + ' Hz → WAV başlığına ' + r + ' Hz yazıldı', 6000); await saveBlob(DSP.wavBlob(y, r, {float: true}), sanitizeName(p.ch.name) + (clean ? '_temiz' : '') + '_' + (p.ch.unit || 'kalibre').replace(/[^A-Za-z0-9]/g, '') + '.wav'); return; } let dec = 1; while (fs / dec > 96000) dec++; if (dec > 1) { const o = new Float64Array(Math.floor(y.length / dec)); for (let i = 0; i < o.length; i++) o[i] = y[i * dec]; y = o; fs /= dec; }
    let pk = 0; for (let i = 0; i < y.length; i++) { const a = Math.abs(y[i]); if (a > pk) pk = a; } const g = 0.95 / (pk || 1);
    const f = acFit(y, fs * Math.max(1, num('acSpeed') || 1)), rate = Math.round(f.rate); y = f.y; await saveBlob(DSP.wavBlob(y.map(v => v * g), rate), sanitizeName(p.ch.name) + (clean ? '_temiz' : '') + '.wav');
  });
}

/* ---------- Çıktı ---------- */
function buildOutput() {
  const r = h('div');
  r.append(card('Görüntü (açık olan görünüm)', h('div', {class: 'note'}, 'Zaman, Spektrum ve Spektrogram görünümlerinin hepsi PNG veya SVG (vektör) olarak kaydedilir.'), fr('PNG ölçeği', selIn('pngScale', [[1, '1×'], [2, '2×'], [3, '3×'], [4, '4×']], 2)), chkIn('pngLight', 'Açık tema ile (baskı için)', true), h('div', {class: 'btns'}, btn('PNG kaydet', savePng, 'primary'), btn('SVG kaydet', saveSvg), btn('Panoya kopyala', copyPng), btn('Yazı boyutu…', e => fontMenu(e.currentTarget)))));
  r.append(buildMatCard()); r.append(buildReportCard()); r.append(methodCard()); r.append(historyCard()); setTimeout(repRefreshList);
  r.append(card('Veri (CSV / MAT)',
    h('div', {class: 'note'}, 'Grafikteki izlerin verisi aktarılır.'),
    fr('Aralık', selIn('exScope', [['vis', 'Görünen aralık'], ['all', 'Tüm kanal']], 'all')),
    fr('Silinenler', selIn('exDel', [['remove', 'Noktayı çıkar'], ['nan', 'NaN yap (uzunluk korunur)']], 'remove')),
    fr('Seyreltme (her N)', numIn('exDec', 1, {min: 1, step: 1})),
    h('div', {class: 'btns'}, btn('CSV kaydet', () => exportData('csv')), btn('MAT (v5) kaydet', () => exportData('mat'), 'primary'))));
  r.append(card('Oturum', h('div', {class: 'note'}, 'Grafik düzeni (çift Y dahil), silinen noktalar, türetilmiş kanallar (veri + formül), test fazları, şartname profilleri, kontrol/cevap rolleri ve rapor öğeleri oturum.json dosyasına kaydedilir; aynı dosyalar açıkken geri yüklenir.'), h('div', {class: 'btns'}, btn('Oturumu kaydet', saveSession), btn('Oturumu yükle…', () => $('#sessIn').click()), h('input', {type: 'file', id: 'sessIn', accept: '.json', hidden: true, onchange: e => { if (e.target.files[0]) loadSession(e.target.files[0]); e.target.value = ''; }}))));
  r.append(sensCard(), shaCard());
  return r;
}
// Çıktı alırken: grafikte titreşim izi varsa ve Grms lejantı kapalıysa sorar
function pngAsk(scale, light, then, svg) {
  const render = grms => { const old = S.plot.grms; if (grms) S.plot.grms = grms; try { return svg ? S.plot.toSVG(light) : S.plot.toPNG(scale, light); } finally { S.plot.grms = old; S.plot.invalidate(); } };
  const hasVib = S.plot.axes.some(ax => ax.traces.some(t => t.kind === 'ts' && t.ch.kind === 'vib'));
  if (!hasVib || S.plot.grms.mode !== 'off') return then(render(null));
  const body = h('div', null, h('div', {class: 'note'}, 'Grafikte titreşim verisi var. Lejanta Grms değeri eklensin mi?'),
    fr('Lejant', selIn('gqMode', [['all', 'Grms ekle (tüm kayıt)'], ['vis', 'Grms ekle (görünen aralık)'], ['off', 'Ekleme']], 'all')), chkIn('gqDc', 'DC (ortalama) çıkar', true));
  modal('Lejant', body, [{t: 'Devam', primary: true, fn: () => { then(render({mode: sv('gqMode'), dc: ck('gqDc')})); }}, {t: 'Vazgeç'}]);
}
const VIEWNAME = {time: 'zaman', spec: 'spektrum', sgram: 'spektrogram', xy: 'dagilim'};
function exportTarget() { return S.view === 'sgram' ? S.specView : S.view === 'spec' ? S.specPlot : S.view === 'xy' ? S.xyPlot : S.plot; }
function exportReady() { const T = exportTarget(); if (T === S.specView ? !T.spec : !T.axes.length) { toast('Bu görünümde kaydedilecek grafik yok'); return null; } return T; }
const expOpt = () => ({scale: $('#pngScale') ? +sv('pngScale') : 2, light: $('#pngLight') ? ck('pngLight') : true});
// Dosya adı: grafikte görünen parametrelerin adı (1–3 parametre adları; daha çoksa ilk ikisi + kaç tane daha);
// zaman dışı görünümlerde görünüm adı eklenir. Ör. OBC.temp.png · OBC.temp_spektrum.png · A_B_ve_3_parametre.png
function exportName(T) {
  T = T || exportTarget(); const names = [];
  if (T === S.specView) { if (T.chName) names.push(T.chName); }
  else for (const ax of T.axes || []) for (const t of byAdd(ax)) { if (t.visible === false) continue; const n = (t.ch && t.ch.name) || t.label || ''; if (n && !names.includes(n)) names.push(n); }
  const safe = x => String(x).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/\s+/g, '_').replace(/_+/g, '_').replace(/^[._]+|[._]+$/g, '');
  const parts = names.map(safe).filter(Boolean);
  let base = !parts.length ? 'MATView' : parts.length <= 3 ? parts.join('_') : parts.slice(0, 2).join('_') + '_ve_' + (parts.length - 2) + '_parametre';
  if (base.length > 120) base = base.slice(0, 120).replace(/[._]+$/, '');
  return S.view === 'time' || !parts.length ? (parts.length ? base : 'MATView_' + VIEWNAME[S.view]) : base + '_' + VIEWNAME[S.view];
}
async function savePng() {
  const T = exportReady(); if (!T) return; const o = expOpt(), nm = exportName(T);
  if (T === S.plot) pngAsk(o.scale, o.light, c => c.toBlob(b => saveBlob(b, nm + '.png'))); else T.toPNG(o.scale, o.light).toBlob(b => saveBlob(b, nm + '.png'));
}
async function saveSvg() {
  const T = exportReady(); if (!T) return; const o = expOpt(), nm = exportName(T), out = x => saveBlob(new Blob([x], {type: 'image/svg+xml'}), nm + '.svg');
  if (T === S.plot) pngAsk(1, o.light, out, true); else out(T.toSVG(o.light));
}
async function copyPng() {
  const T = exportReady(); if (!T) return; const o = expOpt();
  const go = async c => { try { const b = await new Promise(r => c.toBlob(r)); await navigator.clipboard.write([new ClipboardItem({'image/png': b})]); toast('Panoya kopyalandı'); } catch (e) { toast('Panoya kopyalanamadı: ' + e.message); } };
  if (T === S.plot) pngAsk(2, o.light, go); else go(T.toPNG(2, o.light));
}
async function graphSpectrum(ax, tr) { S.plot.active = ax; if (tr) ax.active = ax.traces.indexOf(tr); setTab('analyze', mobOn()); await computeSpectrum(tr); }
async function graphSpectrumAll() { setTab('analyze', mobOn()); await computeSpectrum(null, true); }
async function graphSpectrogram(ax, tr) { S.plot.active = ax; tr = tr || ax.traces.find(t => t.visible && t.ch) || ax.traces.find(t => t.ch); if (!tr) return toast('Bu grafikte zaman izi yok'); ax.active = ax.traces.indexOf(tr); setTab('analyze'); await computeSpectrogram(); }
function plotChannels() { const seen = new Set(), out = []; for (const ax of S.plot.axes) for (const t of byAdd(ax)) if (t.visible && !seen.has(t.ch.uid)) { seen.add(t.ch.uid); out.push({ch: t.ch, ax}); } return out; }
async function exportData(kind) {
  const list = plotChannels(); if (!list.length) return toast('Grafikte iz yok');
  const wr = kind === 'mat' ? await refAsk(list.map(q => q.ch)) : false; if (wr == null) return;
  await busy('Dışa aktarılıyor…', async prog => {
    const dec = Math.max(1, num('exDec') | 0), nan = sv('exDel') === 'nan', cols = []; let k = 0; prog.n(list.length + 1);
    for (const {ch, ax} of list) {
      await ensureLoaded(ch); const [a, b] = sv('exScope') === 'vis' ? [Math.max(0, Math.floor(ch.timeIdx(ax.xlim[0]))), Math.min(ch.n, Math.ceil(ch.timeIdx(ax.xlim[1])) + 1)] : [0, ch.n];
      const idx = []; for (let i = a; i < b; i += dec) { if (ch.del && ch.del[i] && !nan) continue; idx.push(i); }
      const t = new Float64Array(idx.length), v = new Float64Array(idx.length);
      for (let j = 0; j < idx.length; j++) { t[j] = ch.t(idx[j]); v[j] = (ch.del && ch.del[idx[j]]) ? NaN : ch.data[idx[j]]; }
      cols.push({name: ch.name, t, v, ch}); prog.at(++k); await prog.tick();
    }
    if (kind === 'csv') {
      const rows = Math.max(...cols.map(c => c.v.length)); if (rows > 1048576) toast('Uyarı: ' + fmtCnt(rows) + ' satır, Excel sınırını (1.048.576) aşıyor.', 6000);
      const parts = [cols.map(c => `t[${c.name}],${c.name}`).join(',') + '\n']; const CH = 50000;
      for (let s = 0; s < rows; s += CH) { const lines = []; for (let i = s; i < Math.min(rows, s + CH); i++) lines.push(cols.map(c => i < c.v.length ? c.t[i] + ',' + c.v[i] : ',').join(',')); parts.push(lines.join('\n') + '\n'); prog.unit(s / rows); await prog.tick(); }
      await saveBlob(new Blob(parts, {type: 'text/csv'}), 'veri.csv');
    } else {
      const vars = [], used = new Set(); for (const c of cols) { const mx = wr && c.ch.ref ? 52 : 61; let nm = sanitizeName(c.name).slice(0, mx), k = 2; while (used.has(nm)) nm = sanitizeName(c.name).slice(0, mx - 4) + '_' + k++; used.add(nm); vars.push({name: nm, data: c.v}, {name: nm + '_t', data: c.t}); if (wr) refVars(vars, nm, c.ch, c.v); }   // <ad>_t açarken kanalın zamanı
      await saveBlob(matWrite(vars), 'veri.mat');
    }
  });
}
function matWrite(vars) {
  if (typeof methodText === 'function' && !vars.noLog && S.methodLog && S.methodLog.length && (!$('#mxLog') || ck('mxLog'))) vars = [...vars, {name: 'MATView_islem_gunlugu', chr: methodText().join('\n').replace(/[çÇğĞıİöÖşŞüÜ]/g, m => ({'ç': 'c', 'Ç': 'C', 'ğ': 'g', 'Ğ': 'G', 'ı': 'i', 'İ': 'I', 'ö': 'o', 'Ö': 'O', 'ş': 's', 'Ş': 'S', 'ü': 'u', 'Ü': 'U'})[m]).replace(/[^\x20-\x7E\n]/g, '?')}];
  vars = vars.map(v => v.chr != null ? Object.assign({}, v, {data: Uint16Array.from(Array.from(v.chr, ch => ch.charCodeAt(0) & 0xFFFF)), rows: 1, cols: v.chr.length, cls: 4, dt: 4, bps: 2}) : v);
  const hdr = new Uint8Array(128); const txt = 'MATLAB 5.0 MAT-file, MATView ile olusturuldu'; for (let i = 0; i < 116; i++) hdr[i] = i < txt.length ? txt.charCodeAt(i) : 32; hdr[124] = 0x00; hdr[125] = 0x01; hdr[126] = 0x49; hdr[127] = 0x4D;
  const parts = [hdr];
  // MAT v5 değişken sınırı (2 GB): aşan değişken satırlarından <ad>_p1, <ad>_p2 … parçalarına bölünür (MATLAB'da alt alta birleşir);
  // çok sütunlu olanlar önce sütunlarına (<ad>_1 …). Eskiden boyut alanı taşıp bozuk dosya yazılıyordu.
  const VMAX = matWrite.vmax || 0x7FFFFFF0, out = [];   // matWrite.vmax: yalnız test için küçültülür
  for (const v of vars) {
    const bps = v.bps || (v.u8 ? 1 : 8), rows = v.rows || v.data.length, cols = v.cols || 1;
    if (v.data.length * bps <= VMAX) { out.push(v); continue; }
    const colVars = cols > 1 ? Array.from({length: cols}, (_, j) => Object.assign({}, v, {name: v.name + '_' + (j + 1), data: v.data.subarray(j * rows, (j + 1) * rows), rows, cols: 1})) : [v];
    for (const cv of colVars) {
      if (cv.data.length * bps <= VMAX) { out.push(cv); continue; }
      const per = Math.floor(VMAX / bps); for (let r = 0, k = 1; r < cv.data.length; r += per, k++) { const d = cv.data.subarray(r, Math.min(cv.data.length, r + per)); out.push(Object.assign({}, cv, {name: cv.name + '_p' + k, data: d, rows: d.length, cols: 1})); }
    }
  }
  vars = out;
  for (const v of vars) {
    const nm = v.name, nmPad = (nm.length + 7) & ~7, small = nm.length <= 4, nameBytes = small ? 8 : 8 + nmPad, dataBytes = v.data.length * (v.bps || (v.u8 ? 1 : 8)), pad = (8 - dataBytes % 8) % 8;
    const total = 16 + 16 + nameBytes + 8 + dataBytes + pad, head = new ArrayBuffer(8 + 16 + 16 + nameBytes + 8), dv = new DataView(head); let o = 0;
    dv.setUint32(o, 14, true); dv.setUint32(o + 4, total, true); o += 8;
    dv.setUint32(o, 6, true); dv.setUint32(o + 4, 8, true); dv.setUint32(o + 8, v.cls || (v.u8 ? 9 : 6), true); dv.setUint32(o + 12, 0, true); o += 16;
    dv.setUint32(o, 5, true); dv.setUint32(o + 4, 8, true); dv.setInt32(o + 8, v.rows || v.data.length, true); dv.setInt32(o + 12, v.cols || 1, true); o += 16;
    if (small) { dv.setUint32(o, (nm.length << 16) | 1, true); for (let i = 0; i < nm.length; i++) dv.setUint8(o + 4 + i, nm.charCodeAt(i)); o += 8; }
    else { dv.setUint32(o, 1, true); dv.setUint32(o + 4, nm.length, true); for (let i = 0; i < nm.length; i++) dv.setUint8(o + 8 + i, nm.charCodeAt(i)); o += 8 + nmPad; }
    dv.setUint32(o, v.dt || (v.u8 ? 2 : 9), true); dv.setUint32(o + 4, dataBytes, true);
    parts.push(new Uint8Array(head), new Uint8Array(v.data.buffer, v.data.byteOffset, dataBytes)); if (pad) parts.push(new Uint8Array(pad));
  }
  return new Blob(parts, {type: 'application/octet-stream'});
}
function rle(del) { const out = []; let s = -1; for (let i = 0; i < del.length; i++) { if (del[i]) { if (s < 0) s = i; } else if (s >= 0) { out.push([s, i]); s = -1; } } if (s >= 0) out.push([s, del.length]); return out; }
// Oturum (oturum.json, v2): grafik düzeni (çift Y dahil), silmeler, zaman ayarları, notlar + türetilmiş kanallar (veri ve formül/işlem
// açıklamasıyla), test fazları, şartname profilleri, kontrol/cevap rolleri, rapor öğeleri ve rapor bilgileri.
const b64enc = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const b64dec = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
function chByName(nm) { for (const f of allFiles()) for (const c of f.channels) if (c.name === nm) return c; return null; }
async function saveSession() {
  const o = {app: 'MATView', v: 3, ver: APP_VER, pins: S.plot.xpins.map(x => ({x, lab: S.plot.pinLab.get(x) || null})), notes: S.notes, linkX: S.plot.linkX, files: S.files.map(f => f.name),
    axes: S.plot.axes.map(ax => ({title: ax.title, ylabel: ax.ylabel, ylabel2: ax.ylabel2 || '', xlim: ax.xlim, ylim: ax.ylim, yAuto: ax.yAuto, ylim2: ax.ylim2, yAuto2: ax.yAuto2 !== false, ylog: ax.ylog, hw: ax.hw,
      lgMin: !!ax.lgMin, pins: ax.pins ? [...ax.pins].filter(([x]) => S.plot.xpins.includes(x)) : [], hpins: ax.hpins || [], front: true, active: ax.active || 0, hpx: ax.hpx || null, wfrac: ax.wfrac || null, traces: ax.traces.filter(t => t.ch).map(t => ({name: t.ch.name, ref: chRef(t.ch), color: t.color, width: t.width, visible: t.visible, yr: !!t.yr}))})),
    deletions: {}, log: (S.methodLog || []).slice(-2000), timing: S.files.map(f => ({name: f.name, ref: {f: f.name, z: f.size || 0, o: S.files.filter(q => q.name === f.name && (q.size || 0) === (f.size || 0)).indexOf(f)}, sha: f.sha || null, tmap: f.tmap && f.tmap.chan ? {ref: chRef(f.tmap.chan), scale: f.tmap.scale, zero: !!f.tmap.zero} : null, Tpkt: f.Tpkt, baseFs: f.baseFs, off: fileOff(f)})), renames: typeof chRenamesSave === 'function' ? chRenamesSave() : {}};
  for (const f of allFiles()) for (const c of f.channels) if (c.delCount) (o.dels = o.dels || []).push({ref: chRef(c), rle: rle(c.del)});
  // türetilmiş kanallar
  o.derived = [];
  for (const c of (S.derived ? S.derived.channels : [])) {
    if (!c.data) continue; const d = c.data instanceof Float64Array ? c.data : Float64Array.from(c.data), big = d.length > 4e6 && c.formula;
    const e = {name: c.name, kind: c.kind, unit: c.unit || '', desc: c.desc || '', formula: c.formula || '', src: c.srcName || '', n: d.length};
    if (c.g && c.srcName && chAllByName(c.srcName).length === 1 && chByName(c.srcName).n === d.length) e.timing = 'src'; else if (c.g || c.tmapOf()) { const T = new Float64Array(d.length); for (let i = 0; i < T.length; i++) T[i] = c.t(i); e.timing = {t: b64enc(new Uint8Array(T.buffer))}; } else e.timing = {t0: c.t(0), dt: d.length > 1 ? (c.t(d.length - 1) - c.t(0)) / (d.length - 1) : (c.dtS || 1)};
    if (!big) e.data = b64enc(new Uint8Array(d.buffer, d.byteOffset, d.byteLength));
    o.derived.push(e);
  }
  if (S.levels && S.levels.ch) { const L = S.levels; o.phases = {ch: L.ch.name, chr: chRef(L.ch), a: L.a, ref: L.ref, prof: L.prof ? L.prof.id || L.prof.name : null, segs: L.segs.map(s => ({level: s.level, t0: s.t0, t1: s.t1, i0: s.i0, i1: s.i1, grms: s.grms, db: s.db}))}; }
  o.profiles = S.profiles || []; o.sens = sensList();
  o.roles = {ctl: (S.roles.ctl || []).map(chByUid).filter(Boolean).map(chRef), resp: (S.roles.resp || []).map(chByUid).filter(Boolean).map(chRef)};
  if (typeof REP !== 'undefined') { repIds(); o.report = {items: REP.items, meta: REP.meta}; }
  await saveBlob(new Blob([JSON.stringify(o)], {type: 'application/json'}), 'oturum.json');
}
async function loadSession(file) {
  const o = JSON.parse(await file.text()); let miss = 0, nd = 0;
  // 3.08 ve öncesi: yalnız kanal adı kayıtlı. Aynı ad birden çok açık dosyadaysa tahmin etme, sor
  let pick = null; if (!(o.v >= 3)) { const nm = new Set([...Object.keys(o.deletions || {}), ...(o.axes || []).flatMap(a => (a.traces || []).map(t => t.name)), ...(o.phases ? [o.phases.ch] : [])]), amb = [...nm].filter(n => chAllByName(n).length > 1); if (amb.length) pick = await sessAsk(amb); }
  const R = r => chByRef(r, pick), maps = [];
  await busy('Oturum yükleniyor…', async prog => { prog.n((o.derived || []).length + (o.axes || []).reduce((s, a) => s + (a.traces || []).length, 0) + Object.keys(o.deletions || {}).length + (o.dels || []).length + (o.timing || []).filter(t => t.tmap).length);
    for (const t of o.timing || []) { const f = t.ref ? fileByRef(t.ref) : S.files.find(x => x.name === t.name); if (f) { f.Tpkt = t.Tpkt; f.baseFs = t.baseFs; applyTiming(f); if (isFinite(t.off)) offRefOf(f).s = +t.off; if (t.sha) { f.shaWas = t.sha; if (f.sha && f.sha !== t.sha) toast(`UYARI — ${f.name}: içerik oturumun kaydedildiği dosyayla aynı değil`, 10000); } if (t.tmap) maps.push([f, t.tmap]); } }
    // kanal ad değişiklikleri (izler yeni adlarla kayıtlı)
    if (o.renames && typeof chRenamesRestore === 'function') chRenamesRestore(o.renames);
    // zaman ekseni eşlemesi: aynı parametreyle yeniden kurulur
    for (const [f, m] of maps) { const c = R(m.ref); if (!c || c.file !== f) { miss++; continue; } if (f.tmap && f.tmap.chan === c && f.tmap.scale === m.scale) continue; f.tmap = await timeFromChannel(c, m.scale, m.zero ? 'zero' : 'keep'); }
    // türetilmiş kanallar (önce: grafik izleri bunlara başvurabilir)
    for (const e of o.derived || []) {
      if (chByName(e.name)) continue; let data = null; const src = e.src ? chByName(e.src) : null;
      if (e.data) { const u = b64dec(e.data); data = new Float64Array(u.buffer, 0, u.length / 8); }
      else if (e.formula && typeof evalFormula === 'function') { try { const r = await evalFormula(e.formula, {}); data = r && r.v ? Float64Array.from(r.v) : null; } catch (_) { data = null; } }
      if (!data) { miss++; continue; }
      if (src) await ensureLoaded(src);
      S.opDesc = e.desc || ''; const c = addDerived(e.name, data, e.timing === 'src' ? src : null, 0, e.timing === 'src' && !!src);
      if (e.timing !== 'src' || !src) { c.g = null; c.dtS = e.timing && e.timing.dt || 1; c.t0 = e.timing && e.timing.t0 || 0; if (e.timing && e.timing.t) { const T = new Float64Array(b64dec(e.timing.t).buffer), m = T.length; if (m === c.n && m > 1) { const df = Float64Array.from({length: Math.min(m - 1, 100000)}, (_, i) => { const q = Math.floor(i * (m - 1) / Math.min(m - 1, 100000)); return T[q + 1] - T[q]; }).sort(), dt = df[df.length >> 1] || (T[m - 1] - T[0]) / (m - 1); c.t0 = T[0]; c.Tpkt = c.dtS = dt; c.spp = 1; c.g = T.map(v => (v - T[0]) / dt); } } }
      c.kind = e.kind || c.kind; c.unit = e.unit || ''; c.formula = e.formula || ''; c.srcName = e.src || ''; c.desc = e.desc || ''; nd++;
    }
    clearPlot(); S.plot.linkX = o.linkX !== false; if (o.notes) { S.notes = o.notes; if (typeof noteSave === 'function') noteSave(); S.plot.notes = S.notes; }
    for (const a of o.axes || []) {
      const ax = S.plot.addAxes({title: a.title, ylabel: a.ylabel, ylabel2: a.ylabel2 || '', ylim: a.ylim, yAuto: a.yAuto, ylim2: a.ylim2 || [0, 1], yAuto2: a.yAuto2 !== false, ylog: a.ylog, xlim: a.xlim}); if (a.hw) ax.hw = a.hw; if (a.hpx) ax.hpx = a.hpx; if (a.wfrac) ax.wfrac = a.wfrac; if (a.lgMin) ax.lgMin = true; if (Array.isArray(a.pins) && a.pins.length) ax.pins = new Map(a.pins); if (Array.isArray(a.hpins) && a.hpins.length) ax.hpins = a.hpins.filter(q => q && isFinite(q.y)).map(q => Object.assign({}, q));
      for (const t of a.traces) { const c = R(t.ref || t.name); if (!c) { miss++; continue; } await ensureLoaded(c); ax.traces.push({kind: 'ts', ch: c, label: c.name, color: t.color, width: t.width, visible: t.visible, yr: !!t.yr}); }
      if (a.front) ax.active = Math.min(a.active || 0, Math.max(0, ax.traces.length - 1)); else ax.traces.reverse();   // 2.97 ve öncesi: son iz öndeydi
    }
    if (S.plot.hpinCount()) toggleCrosshair(true);
    if (Array.isArray(o.pins) && o.pins.length) { toggleCrosshair(true); S.plot.xpins = o.pins.map(p => p.x); S.plot.pinLab = new Map(o.pins.filter(p => p.lab && p.lab.t).map(p => [p.x, p.lab])); }
    for (const [r, L] of [...Object.entries(o.deletions || {}), ...(o.dels || []).map(q => [q.ref, q.rle])]) { const c = R(r); if (!c) { miss++; continue; } await ensureLoaded(c); if (L.length && L[L.length - 1][1] > c.n) { miss++; continue; } const idx = []; for (const [s, e] of L) for (let i = s; i < e; i++) idx.push(i); c.applyDelete(Uint32Array.from(idx)); }
    if (Array.isArray(o.profiles) && o.profiles.length) { const have = new Set((S.profiles || []).map(p => p.id || p.name)); for (const p of o.profiles) if (!have.has(p.id || p.name)) S.profiles.push(p); if (typeof saveProfiles === 'function') saveProfiles(); if (typeof refreshUnvPanel === 'function') try { refreshUnvPanel(); } catch (_) {} }
    if (Array.isArray(o.sens) && o.sens.length) { const L = sensList(), key = q => [q.p, q.s || ''].join('|'), hv = new Set(L.map(key)); let ad = 0; for (const q of o.sens) if (q && q.p && !hv.has(key(q))) { L.push(q); ad++; } if (ad) sensSave(); }
    if (o.roles) { S.roles = {ctl: o.roles.ctl.map(R).filter(Boolean).map(c => c.uid), resp: o.roles.resp.map(R).filter(Boolean).map(c => c.uid)}; if (typeof roleRender === 'function') roleRender(); }
    if (o.phases) { const ch = R(o.phases.chr || o.phases.ch); if (ch) { await ensureLoaded(ch); const prof = o.phases.prof != null ? (S.profiles || []).find(p => (p.id || p.name) === o.phases.prof) || null : null; S.levels = {ch, a: o.phases.a, ref: o.phases.ref, prof, segs: o.phases.segs.map(s => Object.assign({}, s))}; if (typeof phBands === 'function') phBands(); if (typeof phaseTable === 'function') try { phaseTable(); } catch (_) {} } else miss++; }
    if (Array.isArray(o.log)) { const now = S.methodLog || []; S.methodLog = o.log.concat(now.filter(q => q.op !== 'derived')); }   // rapor yöntem metni oturumla sürer
    if (o.report && typeof REP !== 'undefined') { const hv = new Set(REP.items.map(x => x.id)), nw = (o.report.items || []).filter(x => !x.id || !hv.has(x.id)); REP.items = REP.items.concat(nw); if (o.report.meta) REP.meta = o.report.meta; if (typeof repRefreshList === 'function') repRefreshList(); }
    S.plot.active = S.plot.axes[0] || null; renderTree(); refreshAll(); refreshCleanInfo();
  });
  toast((miss ? `Oturum yüklendi, ${miss} öğe bulunamadı (ilgili dosyaları açın)` : 'Oturum yüklendi') + (nd ? ` · ${nd} türetilmiş kanal` : ''));
}

/* ---------- Ayarlar / yardım ---------- */
function timeDialog() {
  const body = h('div'); if (!S.files.length) body.append(h('div', {class: 'note'}, 'Önce bir dosya açın.'));
  const rows = [];
  for (const f of S.files.filter(x => !x.binary && !x.unv && !x.table)) {
    const ndev = Object.keys(f.gcache || {}).length, lost = Object.values(f.gcache || {}).reduce((a, g) => a + g.lost, 0), nocnt = f.channels.some(c => !(c.devKey && f.gcache[c.devKey]));
    const t = h('input', {type: 'number', step: 'any', value: f.Tpkt * 1000}), b = h('input', {type: 'number', step: 'any', value: f.baseFs}); rows.push({f, t, b});
    body.append(h('div', {class: 'card'}, h('h4', null, f.name), h('div', {class: 'note'}, `${ndev} cihazda cnt sayacı bulundu · toplam kayıp paket: ${lost}`),
      ndev ? fr('Paket süresi (ms)', t) : null, nocnt ? fr('Temel fs (Hz)', b) : null,
      nocnt ? h('div', {class: 'note'}, 'cnt sayacı olmayan kanallar için en uzun kanalın örnekleme frekansı; diğerleri uzunluk oranıyla ölçeklenir.') : null));
  }
  body.append(h('div', {class: 'note'}, 'Zaman = paket sırası × paket süresi. Kayıp paketler zaman eksenindeki boşluk olarak yansıtılır. Varsayılan paket süresi 10 ms.'));
  modal('Zaman ayarları', body, [{t: 'Uygula', primary: true, fn: () => { for (const {f, t, b} of rows) { f.Tpkt = Math.max(1e-6, parseFloat(t.value) / 1000 || f.Tpkt); f.baseFs = parseFloat(b.value) || f.baseFs; applyTiming(f); } S.plot.fitAll(true); refreshAll(); }}, {t: 'İptal'}]);
}
function helpBody() {
  const body = h('div', {style: 'line-height:1.7'}, h('b', null, 'Fare'), h('br'), 'Tekerlek: X yakınlaştır · Shift+tekerlek: Y · Ctrl+tekerlek: ikisi', h('br'), 'Eksen kenarında sürükle/tekerlek: yalnız o eksen · Çift tık: tümünü sığdır', h('br'), 'Alt grafikler ekrandan taşınca Alt+tekerlek: sayfayı kaydır', h('br'), 'Soldan kanal sürükleyip grafiğe bırakın (alt grafiğin üstüne = üst üste, boşluğa = yeni alt grafik)', h('br'), h('br'),
    h('b', null, 'Klavye'), h('br'), h('kbd', null, 'P'), ' gez  ', h('kbd', null, 'Z'), ' yakınlaştır  ', h('kbd', null, 'C'), ' veri imleci  ', h('kbd', null, 'B'), ' kutu seç  ', h('kbd', null, 'L'), ' kement', h('br'), h('kbd', null, 'Delete'), ' seçileni sil  ', h('kbd', null, 'Ctrl+Z'), '/', h('kbd', null, 'Ctrl+Y'), ' geri al/yinele  ', h('kbd', null, 'Home'), ' sığdır  ', h('kbd', null, 'Esc'), ' seçimi kaldır', h('br'), h('br'),
    h('b', null, 'Binary'), h('br'), '"Binary aç…": çerçeve matrisini Excel (.xlsx) ile tanımlayın; her hücre 1 bayt, hücredeki ad kanal adıdır (aynı ad tekrar ederse AD_1, AD_2…). Senaryo sayfası: okuma sırası, senkron kelimesi, kare hızı, sayaç alanı. Alanlar sayfası: birleşik değer (u8/i8/u16/i16/u32/i32/f32/f64, BE/LE), bit aralığı ve x ile dönüşüm formülü. Çözülmüş alanlar sol listede dosya başlığındaki .mat düğmesiyle dışa aktarılır.', h('br'), h('br'),
    h('b', null, 'UNV ve profil'), h('br'), 'UNV (dataset 58, ASCII) dosyaları "Dosya aç…" ile açılır; kanal sayısı dosyadan okunur, kompleks kanallar Genlik/Faz/Re/Im gelir. Kanallar Spektrum görünümüne çizilir. "UNV / Profil" sekmesinde profil girilir (frekans–seviye çiftleri, ± tolerans), profille karşılaştırma tablosu alınır.', h('br'), h('br'),
    h('b', null, 'Veri'), h('br'), 'as = akustik · ts = titreşim · ss/hs = sıcaklık · bs = basınç · gs = gerinim. Zaman ekseni cnt paket sayacından üretilir (varsayılan 10 ms/paket; "Zaman ayarları"ndan değiştirilebilir).', h('br'), 'Silinen noktalar orijinal dosyayı değiştirmez; dışa aktarırken çıkarılır veya NaN yapılır.');
  return body;
}

/* ---------- başlatma ---------- */
// imleç konumu: tek satır, boşluklar bölünmez; tam metin ipucunda
function hoverTxt(t) { const e = $('#hoverinfo'); if (!e) return; t = String(t || '').replace(/ /g, '\u00a0'); if (e.textContent !== t) { e.textContent = t; e.title = t; } }
function onHover1(p) { const P = S.plot, hx = p ? p.x : null; if ((P.crosshair || (P.axes.length > 1 && P.linkX)) && P.hoverX !== hx) { P.hoverX = hx; P.invalidate(); } else P.hoverX = hx; hoverTxt(p ? `t = ${fmtNum(p.x, 7)} s   y = ${fmtNum(p.y, 6)}` : ''); }
function onPlotChange(kind) {
  if (kind === 'view') { syncLimits(); updateStats(); }
  else if (kind === 'active') { refreshAxesUI(); refreshTraceInfo(); updateStats(); }
  else if (kind === 'cursor') {
    renderCursorPanel(S.plot);
    const c = S.plot.cursors; if (c.length === 2) { const dx = c[1].x - c[0].x, dy = c[1].y - c[0].y; $('#st2').textContent = `ΔX = ${fmtNum(dx, 6)} s   ΔY = ${fmtNum(dy, 6)}   1/ΔX = ${fmtNum(1 / Math.abs(dx), 6)} Hz`; } else $('#st2').textContent = c.length ? `İmleç: t = ${fmtNum(c[0].x, 7)} s, y = ${fmtNum(c[0].y, 6)}` : '';
  }
}
function applyTheme(t) { document.documentElement.dataset.theme = t; try { localStorage.setItem('matview-theme', t); } catch (e) {} S.plot && S.plot.invalidate(); S.specPlot && S.specPlot.invalidate(); S.specView && S.specView.invalidate(); }
function init() {
  let th = 'light'; try { th = localStorage.getItem('matview-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); } catch (e) {}
  document.documentElement.dataset.theme = th;
  S.plot = new Plot($('#cv-time'), {onDraw: syncLimits, onChange: onPlotChange, onSelect, onHover: onHover1, xName: 't'}); S.plot.topFront = true; S.plot.notes = S.notes;
  S.plot.selectionTargets = ax => ck('applyAll') ? ax.traces.filter(t => t.visible) : ax.traces.length ? [ax.traces[Math.min(ax.active || 0, ax.traces.length - 1)]] : [];
  S.specPlot = new Plot($('#cv-spec'), {xlabel: 'Frekans (Hz)', xName: 'f', emptyText: 'Spektrum için sağdaki "Analiz" sekmesinden "Spektrumu hesapla"ya basın',
    onHover: p => { hoverTxt(p ? `f = ${fmtNum(p.x, 7)} Hz   y = ${fmtNum(p.y, 6)}` : ''); }});
  S.xyPlot = new Plot($('#cv-xy'), {xlabel: 'x', xName: 'x', emptyText: 'Sağdaki “Veri” sekmesinden X ve Y sütunlarını seçip “Çiz”e basın', onHover: p => { hoverTxt(p ? `x = ${fmtNum(p.x, 7)}   y = ${fmtNum(p.y, 6)}` : ''); }}); S.xyPlot.grms = {mode: 'off', dc: true};
  S.specView = new SpecView($('#cv-sgram')); S.specView.onCursor = c => sgCursorInfo(c); S.specView.onHover = p => { hoverTxt(`t = ${fmtNum(p.t, 6)} s   f = ${fmtNum(p.f, 6)} Hz` + (p.v != null ? `   ${p.v.toFixed(1)} dB` : '')); };
  buildToolbar(); buildRight(); renderChips(); renderTree(); refreshAll(); refreshCleanInfo(); setMode('pan');
  for (const b of $('#viewtabs').children) b.onclick = () => { switchView(b.dataset.v); };
  $('#btnBin').onclick = () => binDialog();
  $('#btnOpen').onclick = async () => {
    if (window.showOpenFilePicker) { try { const hs = await showOpenFilePicker({multiple: true, types: [{description: 'Veri dosyaları', accept: {'application/octet-stream': ['.mat', '.slx', '.mdl', '.mvsim', '.m', '.fig', '.unv', '.uff', '.csv', '.tsv', '.txt', '.xlsx', '.wav', '.tdms', '.mf4', '.mdf', '.dxd', '.dxz', '.d7d']}}]}); const fl = []; for (const x of hs) fl.push(await x.getFile()); return openFiles(fl); } catch (e) { if (e.name === 'AbortError') return; } }
    $('#fileIn').click();
  };
  $('#fileIn').onchange = e => { openFiles(e.target.files); e.target.value = ''; };
  $('#btnTime').onclick = timeDialog; $('#btnHelp').onclick = helpDialog; $('#btnFree').onclick = freeMemory;
  $('#btnTheme').onclick = () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  $('#q').oninput = e => { S.q = e.target.value.trim().toLowerCase(); clearTimeout(S._qT); S._qT = setTimeout(renderTree, S.rowOrder && S.rowOrder.length > 3000 ? 120 : 0); };
  try { S.fav = new Set(JSON.parse(localStorage.getItem('mv.fav') || '[]')); } catch (_) { S.fav = new Set(); }
  { const fb = h('button', {id: 'btnFavOnly', class: 'noic', title: 'Yalnız sık kullanılan (★) kanalları göster', 'aria-pressed': 'false', onclick: () => { S.favOnly = !S.favOnly; fb.classList.toggle('on', S.favOnly); fb.setAttribute('aria-pressed', S.favOnly); renderTree(); }}, '★');
    const hb = h('button', {class: 'noic qhelp', title: 'Arama sözdizimi:\n  metin — ad içinde geçen\n  /^acc_.*x$/i — düzenli ifade\n  [g]  [°C]  [m/s²] — birim süzgeci\n  fs>1000  fs<=500  fs=2k — örnekleme frekansı\n  ★ veya fav — yalnız sık kullanılanlar\nHepsi birleştirilebilir: /^T/ [°C] fs>=10\nKanal satırında ☆ ya da * tuşu: sık kullanılan', 'aria-label': 'Arama sözdizimi'}, '?');
    // kanal adlarında toplu bul / değiştir (arama süzgeci açıksa kapsam: eşleşen kanallar)
    const rb = h('button', {id: 'btnRename', class: 'noic', title: 'Kanal adlarında bul / değiştir (ör. baştaki ortak ifadeyi sil). Tek kanal: sağ tık ▸ Yeniden adlandır ya da F2', onclick: () => { const fl = (S.q || S.kinds.size || S.favOnly) ? allFiles().flatMap(f => f.channels.filter(c => chMatches(c))) : null; chReplaceDlg(fl && fl.length ? fl : null, fl && fl.length ? 'süzgeçle görünen ' + fl.length + ' kanal' : ''); }}, 'A→');
    $('#q').parentElement.append(fb, rb, hb); $('#q').placeholder = 'Ara: ad, /regex/, [g], fs>1000, ★'; }
  $('#btnStack').onclick = () => { const l = chsFromSel(); if (l.length) addToNewAxes(l); else toast('Önce soldan kanal seçin'); };
  $('#btnOverlay').onclick = () => { const l = chsFromSel(); if (l.length) addToAxes(activeAxes(), l); else toast('Önce soldan kanal seçin'); };
  // sürükle-bırak
  const stage = $('#stage'); let dragDepth = 0;
  window.addEventListener('dragenter', e => { if ([...(e.dataTransfer.types || [])].includes('Files')) { dragDepth++; $('#dropmsg').classList.remove('hidden'); } });
  window.addEventListener('dragleave', e => { if ([...(e.dataTransfer.types || [])].includes('Files') && --dragDepth <= 0) { dragDepth = 0; $('#dropmsg').classList.add('hidden'); } });
  window.addEventListener('dragover', e => { if (!chcDropT(e)) e.preventDefault(); });   // kod düzenleyiciye bırakılan kanal adını tarayıcı imlecin yerine yazar
  window.addEventListener('drop', e => {
    dragDepth = 0; $('#dropmsg').classList.add('hidden'); if (chcDropT(e)) { const t = e.target; setTimeout(() => t.focus(), 0); return; } e.preventDefault();
    const ids = e.dataTransfer.getData('text/matview');
    if (ids) { const chs = JSON.parse(ids).map(chByUid).filter(Boolean); const r = $('#cv-time').getBoundingClientRect(); const inside = S.view === 'time' && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; if (!inside) return; const hh = S.plot.hit(e); if (hh) addToAxes(hh.ax, chs); else addToNewAxes(chs); return; }
    const wn = e.dataTransfer.getData('text/matview-wsp'); if (wn) { if (!(e.target.closest && e.target.closest('#lp-folder'))) wspDropName(wn, e); return; }
    if (typeof wspDropItems === 'function' && wspDropItems(e.dataTransfer)) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length) openFiles(e.dataTransfer.files);
  });
  // F11: tam ekran (MATView.exe yerel penceresinde pencere stili değişir, tarayıcıda Fullscreen API)
  window.addEventListener('keydown', e => {
    if (e.key !== 'F11') return; e.preventDefault();
    if (typeof window.mvFullscreen === 'function') { S.fullscreen = !S.fullscreen; window.mvFullscreen(S.fullscreen).then(v => { S.fullscreen = !!v; }).catch(() => {}); }
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else document.documentElement.requestFullscreen().catch(() => {});
  }, true);
  window.addEventListener('keydown', e => {
    const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !(t.type === 'range')) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); undo(); } else if ((e.ctrlKey || e.metaKey) && (k === 'y' || (e.shiftKey && k === 'z'))) { e.preventDefault(); redo(); }
    else if ((k === 'delete' || k === 'backspace') && e.shiftKey) { if (S.plot.sel && S.plot.sel.delHits && S.plot.sel.delHits.length) { e.preventDefault(); restoreSelection(); } }
    else if ((k === 'delete' || k === 'backspace') && curPlot() && curPlot().pinSel && ['time', 'spec', 'xy'].includes(S.view)) { e.preventDefault(); const P = curPlot(), q = P.pinSel; if (q.hp) P.removeH(q.ax, q.hp); else P.hidePinBox(q.ax, q.xp); }
    else if (k === 'delete' || k === 'backspace') { if (selCount()) { e.preventDefault(); deleteSelection(); } }
    else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); viewHist(e.key === 'ArrowLeft' ? -1 : 1); }
    else if (k === 'x' && !e.ctrlKey && !e.metaKey && !e.altKey) { if (e.shiftKey) xhToggleLab(); else toggleCrosshair(); }
    else if (k === 'escape') { S.plot.clearSelection(); if (S.plot.cursors.length) { S.plot.cursors = []; S.plot.invalidate(); onPlotChange('cursor'); } } else if (k === 'home') curPlot().fitAll(); else if (k === '-' || k === '_') curPlot().zoomOut(); else if (k === '+' || k === '=') curPlot().zoomIn(); else if (k === 'p') setMode('pan'); else if (k === 'z') setMode('zoom'); else if (k === 'c') setMode('cursor'); else if (k === 'b') { setMode('box'); setTab('clean'); } else if (k === 'l') { setMode('lasso'); setTab('clean'); }
  });
  S.specPlot.grms = S.plot.grms; S.plot.onChangeOrig = S.plot.onChange;
  // olay güdümlü arayüz yenileme (eskiden 1,5 sn'de bir): veri/grafik değişince ve kullanıcı etkileşiminden sonra bir kez
  ['pointerup', 'keyup', 'change'].forEach(ev => window.addEventListener(ev, uiChanged, true)); uiChanged();
  initUX(); syncFeatUI(); startupFiles();
}
async function startupFiles() {
  // eski http başlatıcısı (dosya listesi /api/args): file:// ile açılınca istek hiç yapılmaz (konsola hata düşmesin);
  // MATView.exe dosyaları artık adresin sonuna #open=… olarak ekliyor
  if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
  try {
    const r = await fetch('/api/args'); if (!r.ok) return; const list = await r.json(); S.server = true;
    setInterval(() => fetch('/api/ping').catch(() => {}), 3000);
    window.addEventListener('pagehide', () => { try { navigator.sendBeacon('/api/bye'); } catch (e) {} });
    const files = []; for (let i = 0; i < list.length; i++) { const b = await (await fetch('/api/file/' + i)).blob(); files.push(new File([b], list[i])); }
    if (files.length) openFiles(files);
  } catch (e) { /* sunucu yok: tek dosyalık HTML */ }
}
window.addEventListener('DOMContentLoaded', init);
