/* ===== Ek analizler: oktav bant (dBA/dBC), SRS, FRF (H1/H2 + koherans) ===== */
function extraAnalysisCards() {
  return [
    card('Oktav / 1/3 oktav bant analizi',
      fr('Bant', selIn('ocFrac', [[3, '1/3 oktav'], [1, '1/1 oktav']], 3)),
      fr('Ağırlık', selIn('ocW', [['Z', 'Doğrusal (Z)'], ['A', 'A ağırlıklı (dBA)'], ['C', 'C ağırlıklı (dBC)']], 'Z')),
      fr('Referans', selIn('ocRef', [['2e-5', '20 µPa (ses basıncı, Pa)'], ['1', '1 birim']], '2e-5')),
      fr('f min / f max (Hz)', numIn('ocF1', 20), numIn('ocF2', 10000)),
      fr('Kapsam', selIn('ocScope', [['vis', 'Görünen aralık'], ['all', 'Tüm kanal']], 'vis')),
      h('div', {class: 'btns'}, btn('Bant seviyelerini hesapla', computeOctave, 'primary')),
      h('div', {id: 'ocInfo', class: 'note'}, 'Kanal birimi Pa ise 20 µPa seçin; sonuç dB (re referans) olarak çizilir. Genel seviye (OASPL) bilgi satırında verilir.')),
    card('SRS (şok yanıt spektrumu)',
      fr('f min / f max (Hz)', numIn('srF1', 10), numIn('srF2', 2000)),
      fr('Nokta / oktav', numIn('srPpo', 12, {min: 1, max: 48, step: 1})), fr('Q', numIn('srQ', 10, {min: 0.6})),
      fr('Gösterim', selIn('srShow', [['mm', 'Maksimaks'], ['pn', 'Pozitif ve negatif']], 'mm')),
      fr('Kapsam', selIn('srScope', [['vis', 'Görünen aralık'], ['all', 'Tüm kanal']], 'vis')),
      h('div', {class: 'btns'}, btn('SRS hesapla', computeSRS, 'primary')),
      h('div', {id: 'srInfo', class: 'note'}, 'Smallwood rampa-değişmez süzgeci, mutlak ivme yanıtı (SDOF). f max örnekleme hızının 1/6’sını aşarsa kırpılır; artık (kalıcı) yanıt dahildir.')),
    card('Harmonik / yan-band imleçleri',
      fr('Temel f0 (Hz)', numIn('hmF0', 100)), fr('Harmonik sayısı', numIn('hmN', 10, {min: 1, max: 100, step: 1})),
      fr('Yan-band aralığı (Hz)', numIn('hmFm', 0, {min: 0})), fr('Yan-band sayısı', numIn('hmNs', 2, {min: 1, max: 10, step: 1})),
      chkIn('hmAuto', 'Yeni spektrumda f0’ı en yüksek tepeden otomatik güncelle', true),
      h('div', {class: 'btns'}, btn('Çiz', applyHarm, 'primary'), btn('En yüksek tepeden f0 al', pickHarm), btn('Kaldır', () => { S.specPlot.harm = null; S.specPlot.invalidate(); })),
      h('div', {class: 'note'}, 'Spektrum görünümüne k×f0 çizgileri (ve ± m×aralık yan-bantları) çizer; PNG/SVG çıktısına da girer. Yan-band aralığı için ör. devir/dişli frekansı girilir.')),
    card('FRF (iki kanallı, H1/H2 + koherans)',
      fr('Giriş (referans)', h('select', {id: 'frIn'})), fr('Çıkış (yanıt)', h('select', {id: 'frOut'})),
      fr('NFFT', selIn('frN', [256, 512, 1024, 2048, 4096, 8192, 16384].map(v => [v, v]), 2048)),
      fr('Pencere', selIn('frWin', [['hann', 'Hann'], ['hamming', 'Hamming'], ['blackman', 'Blackman'], ['flattop', 'Flat-top']], 'hann')),
      fr('Örtüşme', selIn('frOv', [['0.5', '%50'], ['0.75', '%75']], '0.5')),
      fr('Tahminci', selIn('frH', [['h1', 'H1 (çıkış gürültüsüne karşı)'], ['h2', 'H2 (giriş gürültüsüne karşı)'], ['both', 'H1 ve H2']], 'h1')),
      fr('Kapsam', selIn('frScope', [['vis', 'Görünen aralık'], ['all', 'Tüm kanal']], 'vis')),
      h('div', {class: 'btns'}, btn('FRF hesapla', computeFRF, 'primary')),
      h('div', {id: 'frInfo', class: 'note'}, 'Aktif alt grafikteki izlerden giriş ve çıkış seçilir; iki kanalın örnekleme hızı aynı olmalıdır. Genlik, faz ve koherans üç ayrı grafikte gelir.'))];
}
let _frfKey = '';
function refreshFrfPick() {
  const a = $('#frIn'), b = $('#frOut'); if (!a || !b) return; const ax = activeAxes(); const tr = ax ? byAdd(ax).filter(t => t.ch) : [];
  const key = tr.map(t => t.label).join('|'); if (key === _frfKey) return; _frfKey = key; const va = a.value, vb = b.value;
  for (const [el, v, d] of [[a, va, 0], [b, vb, 1]]) { el.replaceChildren(...tr.map((t, i) => h('option', {value: i}, t.label))); el.value = v !== '' && +v < tr.length ? v : String(Math.min(d, tr.length - 1)); }
}
function specAxesReset(o) { const P = S.specPlot; P.axes.slice().forEach(a => P.removeAxes(a)); return P; }
async function computeOctave() {
  const ax = activeAxes(); if (!ax || !ax.traces.length) return toast('Önce Zaman grafiğine bir iz ekleyin');
  await busy('Bant seviyeleri hesaplanıyor…', async prog => {
    const W_ = [], frac = +sv('ocFrac'), W = sv('ocW'), ref = +sv('ocRef'), P = specAxesReset(), sa = P.addAxes({xlog: true, ylog: false, title: ax.title || ''}); let k = 0; const info = [];
    sa.ylabel = `Seviye (dB${W !== 'Z' ? W : ''} re ${ref === 2e-5 ? '20 µPa' : ref})`; sa.xlabel = (frac === 3 ? '1/3 oktav' : 'Oktav') + ' merkez frekansı (Hz)';
    const list = ax.traces.filter(t => t.ch && t.visible); prog.n(2 * list.length);
    for (const tr of list) {
      prog.at(2 * k++); await ensureLoaded(tr.ch); const [a, b] = specRange(tr, ax, sv('ocScope')); if (b - a < 256) { toast('Aralık çok kısa: ' + tr.label); continue; }
      const sg = anaSeg(tr.ch, a, b), r = await DSPW.run('octaveBands', [sg.x, sg.fs, {frac, fmin: num('ocF1'), fmax: num('ocF2'), ref, weight: W, bad: sg.bad}]); W_.push([tr.label, sg, r]);
      sa.traces.push({kind: 'xy', x: r.fc, y: r.L, label: tr.label, color: tr.color, width: 1, visible: true, raw: r.L, scale: 'db', df: r.df, srcKind: tr.ch.kind}); specLink(sa.traces[sa.traces.length - 1], tr);
      info.push(`${tr.label}: genel ${fmtNum(r.overall, 4)} dB${W !== 'Z' ? W : ''} · ${r.fc.length} bant · Δf=${fmtNum(r.df, 3)} Hz`);
    }
    anaWarn(W_); $('#ocInfo').textContent = info.join('\n'); $('#ocInfo').style.whiteSpace = 'pre-line';
    if (!sa.traces.length) { P.removeAxes(sa); return; } P.fitAll(); switchView('spec');
  });
}
async function computeSRS() {
  const ax = activeAxes(); if (!ax || !ax.traces.length) return toast('Önce Zaman grafiğine bir iz ekleyin');
  await busy('SRS hesaplanıyor…', async prog => {
    const W_ = [], Q = num('srQ'), P = specAxesReset(), sa = P.addAxes({xlog: true, ylog: true, title: ax.title || ''}); let k = 0; const info = [];
    const list = ax.traces.filter(t => t.ch && t.visible); prog.n(2 * list.length);
    for (const tr of list) {
      prog.at(2 * k++); await ensureLoaded(tr.ch); const ch = tr.ch, [a, b] = specRange(tr, ax, sv('srScope')); if (b - a < 16) continue;
      const fmax = Math.min(num('srF2'), ch.fs / 6), freqs = DSP.srsFreqs(Math.max(0.1, num('srF1')), fmax, Math.max(1, num('srPpo')));
      if (freqs.length < 2) { toast('Frekans aralığı geçersiz (f max ≤ fs/6 = ' + fmtNum(ch.fs / 6, 4) + ' Hz)'); continue; }
      const sg = anaSeg(ch, a, b), r = await DSPW.run('srs', [sg.x, sg.fs, freqs, Q], [sg.x]), u = ch.unit || (ch.kind === 'vib' ? 'g' : 'birim');
      const mk = (y, lab, col) => ({kind: 'xy', x: r.f, y, label: lab, color: col, width: 1.5, visible: true, raw: y, scale: 'srs', srcKind: ch.kind});
      if (sv('srShow') === 'mm') sa.traces.push(specLink(mk(r.maximax, tr.label, tr.color), tr)); else { sa.traces.push(specLink(mk(r.pos, tr.label + ' (+)', tr.color), tr, null, ' (+)')); const t2 = specLink(mk(r.neg, tr.label + ' (−)', tr.color), tr, ['color', 'width'], ' (−)'); t2.dash = [5, 3]; sa.traces.push(t2); }
      let pk = 0, pf = 0; for (let i = 0; i < r.f.length; i++) if (r.maximax[i] > pk) { pk = r.maximax[i]; pf = r.f[i]; }
      sa.ylabel = `Yanıt ivmesi (${u}), Q=${Q}`; W_.push([tr.label, sg]); info.push(`${tr.label}: tepe ${fmtNum(pk, 4)} ${u} @ ${fmtNum(pf, 4)} Hz` + (fmax < num('srF2') ? ` · istenen ${fmtNum(num('srF2'), 5)} Hz yerine ${fmtNum(fmax, 5)} Hz'e kadar (fs/6)` : ''));
    }
    anaWarn(W_); sa.xlabel = 'Doğal frekans (Hz)'; $('#srInfo').textContent = info.join('\n'); $('#srInfo').style.whiteSpace = 'pre-line';
    if (!sa.traces.length) { P.removeAxes(sa); return; } P.fitAll(); switchView('spec');
  });
}
async function computeFRF() {
  const ax = activeAxes(); if (!ax) return toast('Önce Zaman grafiğine iki iz ekleyin'); refreshFrfPick();
  const tr = byAdd(ax).filter(t => t.ch), ti = tr[+sv('frIn')], to = tr[+sv('frOut')]; if (!ti || !to || ti === to) return toast('Farklı bir giriş ve çıkış izi seçin');
  await busy('FRF hesaplanıyor…', async prog => { prog.n(3);
    await ensureLoaded(ti.ch); await ensureLoaded(to.ch); if (Math.abs(ti.ch.fs - to.ch.fs) > 1e-5 * ti.ch.fs) throw new Error('Örnekleme hızları farklı: ' + fmtNum(ti.ch.fs, 6) + ' ve ' + fmtNum(to.ch.fs, 6) + ' Hz');
    const [a, b] = specRange(ti, ax, sv('frScope')), [a2, b2] = specRange(to, ax, sv('frScope')), n = Math.min(b - a, b2 - a2); if (n < 256) throw new Error('Aralık çok kısa');
    // silinen noktalar her iki kanalda da çıkarılır (aynı indisler)
    const A = anaAlign([ti.ch, to.ch], [[a, b], [a2, b2]]); if (A.n < 256) throw new Error('Kanalların ortak zaman aralığı çok kısa');   // aynı an ile aynı an: başlangıcı ya da kaybı farklı kanallar hizalanır
    const r = await DSPW.run('frf', [A.segs[0].x, A.segs[1].x, A.fs, {nfft: +sv('frN'), win: sv('frWin'), overlap: +sv('frOv'), bad: A.bad, delay: A.delay[1] - A.delay[0]}]); anaWarn([[ti.label, A.segs[0], r], [to.label, A.segs[1], r]]);
    const P = specAxesReset(), mode = sv('frH'), lab = `${to.label} / ${ti.label}`;
    const aM = P.addAxes({xlog: true, ylog: true, title: 'FRF genliği'}), aP = P.addAxes({xlog: true, ylog: false, title: 'Faz'}), aC = P.addAxes({xlog: true, ylog: false, title: 'Koherans'});
    aM.hw = 2; aM.ylabel = 'Genlik |H|'; aP.ylabel = 'Faz (°)'; aC.ylabel = 'γ²'; aC.xlabel = 'Frekans (Hz)';
    const mk = (y, label, color) => ({kind: 'xy', x: r.f, y, label, color, width: 1.2, visible: true, raw: y, scale: 'frf', srcKind: 'frf'});
    if (mode !== 'h2') aM.traces.push(mk(r.h1, 'H1 ' + lab, '#2b6cb0')); if (mode !== 'h1') aM.traces.push(mk(r.h2, 'H2 ' + lab, '#c05621'));
    aP.traces.push(mk(r.phase, 'Faz ' + lab, '#2b6cb0')); aC.traces.push(mk(r.coh, 'Koherans', '#2f855a'));
    P.fitAll(); aC.yAuto = false; aC.ylim = [0, 1.05]; for (const q of [aM, aP, aC]) if (q.xlim[0] <= 0) q.xlim[0] = r.f[1]; P.invalidate();
    $('#frInfo').textContent = `Δf=${fmtNum(r.df, 4)} Hz · ${r.nseg} bölüt` + (r.nseg < 8 ? ' · UYARI: bölüt sayısı az, koherans güvenilmez (düşük NFFT veya daha uzun kayıt deneyin)' : ''); switchView('spec');
  });
}

function applyHarm(keepView) { const P = S.specPlot, f0 = num('hmF0'); if (!(f0 > 0)) return toast('f0 > 0 olmalı'); P.harm = {f0, n: Math.max(1, num('hmN') | 0), fm: Math.max(0, num('hmFm') || 0), nsb: Math.max(1, num('hmNs') | 0)}; P.invalidate(); if (keepView !== false) switchView('spec'); }
function peakF0() {
  const P = S.specPlot, ax = P.axes[0], t = ax && ax.traces.find(x => x.visible && x.x); if (!t) return 0;
  let m = -1, v = -Infinity; for (let i = 1; i < t.x.length; i++) { if (t.x[i] < ax.xlim[0] || t.x[i] > ax.xlim[1]) continue; if (t.y[i] > v) { v = t.y[i]; m = i; } }
  return m < 0 ? 0 : +t.x[m].toPrecision(6);
}
function pickHarm() { const f = peakF0(); if (!f) return toast('Önce bir spektrum hesaplayın'); $('#hmF0').value = f; applyHarm(); }
// Yeni spektrum hesaplandığında harmonik çizgiler yeni veriye göre güncellenir
function harmRefresh() { const P = S.specPlot; if (!P.harm || !$('#hmAuto') || !ck('hmAuto')) { if (P.harm) P.invalidate(); return; } const f = peakF0(); if (f) { $('#hmF0').value = f; applyHarm(false); } }

/* ---------- Rezonans analizi: Re/Im (kompleks FRF) -> |H|, faz, Re/Im, Nyquist, mod tablosu ---------- */
let _rzKey = '', _rzRes = null;
function resonanceCard() {
  setTimeout(refreshRezPick);
  return card('Rezonans analizi (Re / Im)',
    h('div', {class: 'note'}, 'Kompleks FRF kanalının (UNV: Genlik/Faz/Re/Im) Re ve Im değerlerinden rezonans tepelerini bulur; yarı-güç bant genişliğinden sönümü hesaplar ve |H|, faz, Re/Im ve Nyquist grafiklerini çizer.'),
    fr('Kanal (Re+Im çifti)', h('select', {id: 'rzPair'})),
    fr('Belirginlik (dB)', numIn('rzProm', 3, {min: 0.5, step: 0.5})), fr('f min / f max (Hz)', numIn('rzF1', ''), numIn('rzF2', '')), fr('En çok tepe', numIn('rzMax', 12, {min: 1, max: 50, step: 1})),
    h('div', {class: 'btns'}, btn('Rezonansları bul ve çiz', computeResonance, 'primary'), btn('Rapora tablo ekle', rezToReport), btn('Tabloyu kopyala', rezCopy)),
    h('div', {id: 'rzTab'}));
}
function rezPairs() {
  const out = []; for (const f of S.files) { if (!f.unv) continue; const m = new Map(); for (const c of f.channels) { if (!c.spec || (c.spec.sub !== 're' && c.spec.sub !== 'im')) continue; if (!m.has(c.spec.idx)) m.set(c.spec.idx, {}); m.get(c.spec.idx)[c.spec.sub] = c; }
    for (const [idx, p] of m) if (p.re && p.im) out.push({key: f.id + '|' + idx, label: f.name + ' · ' + p.re.name.replace(/ \(Re\)$/, ''), re: p.re, im: p.im}); }
  return out;
}
function refreshRezPick() { const sel = $('#rzPair'); if (!sel) return; const ps = rezPairs(), key = ps.map(p => p.key).join(','); if (key === _rzKey) return; _rzKey = key; const v = sel.value; sel.replaceChildren(...(ps.length ? ps.map(p => h('option', {value: p.key}, p.label)) : [h('option', {value: ''}, 'Kompleks UNV kanalı yok')])); if (v) sel.value = v; }
async function computeResonance() {
  refreshRezPick(); const p = rezPairs().find(x => x.key === $('#rzPair').value); if (!p) return toast('Önce Re ve Im içeren (kompleks) bir UNV kanalı açın');
  const x = p.re.spec.x, re = p.re.data, im = p.im.data; if (!x || x.length !== re.length) return toast('Frekans ekseni bulunamadı');
  const f1 = parseFloat($('#rzF1').value), f2 = parseFloat($('#rzF2').value), rs = DSP.resonances(x, re, im, {promDb: num('rzProm'), fmin: isFinite(f1) ? f1 : -Infinity, fmax: isFinite(f2) ? f2 : Infinity, max: num('rzMax') | 0 || 12});
  _rzRes = {rs, name: p.label};
  const P = S.specPlot; P.axes.slice().forEach(a => P.removeAxes(a)); P.harm = null; const mag = Float64Array.from(re, (v, i) => Math.hypot(v, im[i])), ph = Float64Array.from(re, (v, i) => Math.atan2(im[i], v) * 180 / Math.PI), u = p.re.unit || '', nm = p.re.name.replace(/ \(Re\)$/, '');
  const xl = x[0] > 0 && x[x.length - 1] / x[0] > 20;
  const aM = P.addAxes({xlog: xl, ylog: true, title: 'Rezonans analizi — ' + nm}), aP = P.addAxes({xlog: xl, ylog: false, title: ''}), aR = P.addAxes({xlog: xl, ylog: false, title: ''});
  aM.hw = 2; aM.ylabel = '|H|' + (u ? ' (' + u + ')' : ''); aP.ylabel = 'Faz (°)'; aR.ylabel = 'Re / Im'; aR.xlabel = 'Frekans (Hz)';
  const T = (y, label, color, extra) => Object.assign({kind: 'xy', x, y, label, color, width: 1.3, visible: true, raw: y, scale: 'frf', srcKind: 'frf'}, extra || {});
  aM.traces.push(T(mag, '|H|', '#2b6cb0', {peaks: rs.map(r => ({i: r.i, x: r.fn, y: r.mag}))})); aP.traces.push(T(ph, 'Faz', '#2f855a')); aR.traces.push(T(re, 'Re', '#2b6cb0'), T(im, 'Im', '#c05621'));
  const N = S.xyPlot; N.axes.slice().forEach(a => N.removeAxes(a)); S.xyKeep = true; syncFeatUI();
  const nx = N.addAxes({xlabel: 'Re' + (u ? ' (' + u + ')' : ''), ylabel: 'Im' + (u ? ' (' + u + ')' : ''), title: 'Nyquist — ' + nm});
  nx.traces.push({kind: 'xy', x: re, y: im, label: 'Nyquist', color: '#2b6cb0', width: 1.2, visible: true, marker: true, msize: 2.2, alpha: 0.9, raw: im, scale: 'frf', srcKind: 'frf'}, {kind: 'xy', x: Float64Array.from(rs, r => r.re), y: Float64Array.from(rs, r => r.im), label: 'Rezonanslar', color: '#c05621', width: 1, visible: true, marker: true, msize: 7, alpha: 1, raw: im, scale: 'frf', srcKind: 'frf'});
  P.fitAll(); N.fitAll(); for (const q of P.axes) if (q.xlog && q.xlim[0] <= 0) q.xlim[0] = x.find(v => v > 0) || 1e-3; P.invalidate(); N.invalidate(); syncWelcome(); switchView('spec');
  const fmt = v => isFinite(v) ? fmtNum(v, 5) : '–', rows = rs.map((r, k) => [k + 1, fmt(r.fn), fmt(r.mag), fmt(r.zeta * 100), fmt(r.q), fmt(r.phase), fmt(r.f1), fmt(r.f2), fmt(r.fnIm)]);
  _rzRes.head = ['#', 'fn (Hz)', '|H|', 'ζ (%)', 'Q', 'Faz (°)', 'f1 (Hz)', 'f2 (Hz)', 'f(Im pik) (Hz)']; _rzRes.rows = rows;
  const tb = $('#rzTab'); tb.replaceChildren(rs.length ? h('div', {style: 'overflow:auto;max-height:260px'}, h('table', {class: 'ftab'}, h('thead', null, h('tr', null, _rzRes.head.map(t => h('th', null, t)))), h('tbody', null, rows.map(r => h('tr', null, r.map(c => h('td', null, String(c)))))))) : h('div', {class: 'note'}, 'Belirgin rezonans bulunamadı; belirginlik eşiğini düşürün.'));
  toast(rs.length + ' rezonans bulundu · Nyquist: “Dağılım” görünümü', 5000);
}
function rezToReport() { if (!_rzRes || !_rzRes.rows.length) return toast('Önce rezonansları hesaplayın'); REP.items.push({type: 'table', title: 'Rezonans (mod) tablosu — ' + _rzRes.name, head: _rzRes.head, rows: _rzRes.rows, note: 'fn: |H| tepe frekansı (parabolik ara değer); ζ: yarı-güç (−3 dB) bant genişliğinden, ζ ≈ (f2−f1)/(2·fn); Q = 1/(2ζ).'}); repRefreshList(); toast('Rapora eklendi'); }
async function rezCopy() { if (!_rzRes || !_rzRes.rows.length) return toast('Önce rezonansları hesaplayın'); try { await navigator.clipboard.writeText([_rzRes.head, ..._rzRes.rows].map(r => r.join('\t')).join('\n')); toast('Tablo panoya kopyalandı'); } catch (e) { toast('Kopyalanamadı: ' + e.message); } }
