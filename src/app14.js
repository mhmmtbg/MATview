/* ---------- Faz 2: görünüm geçmişi, senkron izleme, çoklu imleç ölçüm paneli ---------- */
function viewHist(dir) {
  const P = S.view === 'sgram' ? null : curPlot(); if (!P) return;
  const ok = dir < 0 ? P.viewBack() : P.viewFwd();
  if (!ok) toast(dir < 0 ? 'Geri gidilecek görünüm yok' : 'İleri gidilecek görünüm yok', 1500);
  updHistBtns();
}
function updHistBtns() { const P = curPlot(); const b = $('#tb-back'), f = $('#tb-fwd'); if (b) b.disabled = !P || !P.hist.back.length; if (f) f.disabled = !P || !P.hist.fwd.length; }
function pinsClear(P) { P.xpins = []; P.hoverY = null; P.pinLab.clear(); P.pinSel = P._pinHot = P.pinUndo = P._hold = null; for (const a of P.axes) { a.pins = null; a.hpins = null; } P.invalidate(); }
// İzleme kutusuna özel metin: yalnız etiket ya da altında X / parametre değerleri. Yazdıkça grafikte görünür; Esc vazgeçer
function pinEdit(P) {
  const q = P.pinSel; if (q && q.hp) return pinEditH(P, q); if (!q || !P.xpins.includes(q.xp)) return; const {ax, xp} = q, snap = P._pinSnap(xp), st = P.pinState(ax, xp), own = !!(st && st.lab !== undefined), L0 = P.pinLabel(ax, xp) || {t: '', x: false, v: false};
  const b = (P._pbx || []).find(z => z.ax === ax && z.xp === xp && !z.hp), cr = P.cv.getBoundingClientRect(), y = MVUI.coarse ? 50 : Math.max(8, Math.min(innerHeight - 250, cr.top + (b ? b.y + b.h : 0))), x = cr.left + (b ? b.x : 0);
  const anchor = {getBoundingClientRect: () => ({left: x, top: y, bottom: y}), contains: () => false, focus() {}}; popClose();
  const chk = (t, on, title) => { const i = h('input', {type: 'checkbox', checked: on}); return [i, h('label', {class: 'pmchk', title: title || ''}, i, t)]; };
  const ta = h('textarea', {rows: 2, class: 'pinta', placeholder: 'ör. Ateşleme anı', spellcheck: 'false', 'aria-label': 'Etiket metni'}); ta.value = L0.t;
  const [cx, lx] = chk('X değerini de yaz', L0.x), [cv, lv] = chk('Altına parametre değerlerini ekle', L0.v), [ca, la] = chk('Tüm alt grafiklerde', !own);
  const upd = () => { cx.disabled = cv.checked; P._pinBack(snapCopy()); P.setPinLabel(ax, xp, {t: ta.value, x: cx.checked, v: cv.checked}, ca.checked || P.axes.length < 2); };
  const snapCopy = () => ({i: snap.i, x: snap.x, lab: snap.lab, st: snap.st.map(([a, s]) => [a, s && Object.assign({}, s)])});
  const close = back => { if (back) { P._pinBack(snapCopy()); } popClose(); P.onChange('pinsel'); };
  popOpen(anchor, 'İzleme etiketi', () => [ta, lv, lx, P.axes.length > 1 ? la : '',
    h('div', {class: 'pmbtns'}, h('button', {class: 'noic primary', onclick: () => close()}, 'Tamam'), h('button', {class: 'noic', title: 'Metni kaldır; kutu yine X ve parametre değerlerini gösterir', onclick: () => { ta.value = ''; upd(); close(); }}, 'Etiketi kaldır'),
      h('button', {class: 'noic', title: 'Sürüklenen kutuyu otomatik yerine al', onclick: () => { P._pinSet(ax, xp, {dx: null, fy: null}); const s = snap.st.find(z => z[0] === ax); if (s && s[1]) { delete s[1].dx; delete s[1].fy; } P.invalidate(); }}, 'Yerini sıfırla')),
    h('div', {class: 'pmnote'}, MVUI.coarse ? 'Etiket PNG / SVG / rapor çıktısında da görünür.' : 'Enter: tamam · Shift+Enter: yeni satır · Esc: vazgeç. Etiket PNG / SVG / rapor çıktısında da görünür.')]);
  cx.disabled = cv.checked; ta.oninput = upd; for (const c of [cx, cv, ca]) c.onchange = upd;
  ta.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); close(); } };
  const m = $('#popm'); if (m) m.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(true); } }, true);
  if (m && m._esc) { document.removeEventListener('keydown', m._esc, true); m._esc = e => { if (e.key === 'Escape' && $('#popm') === m) { e.stopPropagation(); close(true); } }; document.addEventListener('keydown', m._esc, true); }
  setTimeout(() => { ta.focus(); ta.select(); }, 0);
}
// yatay izleme çizgisinin etiketi ve kesin Y değeri (ör. sınır çizgisi)
function pinEditH(P, q) {
  const {ax, hp} = q; if (!(ax.hpins || []).includes(hp)) return; const s0 = Object.assign({}, hp, {lab: hp.lab ? Object.assign({}, hp.lab) : null}), back = () => { for (const k in hp) delete hp[k]; Object.assign(hp, s0); P.invalidate(); };
  const b = (P._pbx || []).find(z => z.hp === hp), cr = P.cv.getBoundingClientRect(), y = MVUI.coarse ? 50 : Math.max(8, Math.min(innerHeight - 270, cr.top + (b ? b.y + b.h : 0))), x = cr.left + (b ? b.x : 0);
  const ta = h('textarea', {rows: 2, class: 'pinta', placeholder: 'ör. Üst sınır', spellcheck: 'false', 'aria-label': 'Etiket metni'}); ta.value = hp.lab ? hp.lab.t : '';
  const cv = h('input', {type: 'checkbox', checked: !!(hp.lab && hp.lab.v)}), ny = h('input', {type: 'text', inputmode: 'decimal', value: String(hp.y), style: 'width:130px', 'aria-label': 'Y değeri'});
  const upd = () => { const t = ta.value.trim(); hp.lab = t ? {t, v: cv.checked} : null; const v = parseFloat(ny.value.replace(',', '.')); if (isFinite(v) && !(ax.ylog && v <= 0)) hp.y = v; P.invalidate(); };
  const close = no => { if (no) back(); popClose(); P.onChange('pinsel'); }; popClose();
  popOpen({getBoundingClientRect: () => ({left: x, top: y, bottom: y}), contains: () => false, focus() {}}, 'Yatay izleme çizgisi', () => [ta, h('label', {class: 'pmchk'}, cv, 'Altına Y değerini ekle'), pmRow(hp.yr ? 'Y değeri (sağ eksen)' : 'Y değeri', ny),
    h('div', {class: 'pmbtns'}, h('button', {class: 'noic primary', onclick: () => close()}, 'Tamam'), h('button', {class: 'noic', title: 'Metni kaldır; kutu yine Y değerini gösterir', onclick: () => { ta.value = ''; upd(); close(); }}, 'Etiketi kaldır'),
      h('button', {class: 'noic', title: 'Sürüklenen kutuyu otomatik yerine al', onclick: () => { for (const o of [hp, s0]) { delete o.fx; delete o.dy; } P.invalidate(); }}, 'Yerini sıfırla')),
    h('div', {class: 'pmnote'}, 'Çizgi yalnız bu alt grafiktedir; Y değerini yazarak tam yerine koyabilirsiniz.' + (P.xhPinLab === false ? ' Sabit çizgilerin etiketleri şu an gizli (İzleme ▾).' : ''))]);
  ta.oninput = ny.oninput = upd; cv.onchange = upd; for (const e of [ta, ny]) e.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); close(); } else if (ev.key === 'Escape') { ev.preventDefault(); close(true); } };
  const m = $('#popm'); if (m && m._esc) { document.removeEventListener('keydown', m._esc, true); m._esc = e => { if (e.key === 'Escape' && $('#popm') === m) { e.stopPropagation(); close(true); } }; document.addEventListener('keydown', m._esc, true); }
  setTimeout(() => { ta.focus(); ta.select(); }, 0);
}
/* İzleme seçenekleri: yön (dikey / yatay / ikisi) ve etiketler (gezinirken, sabit çizgilerde). Tüm grafik sayfalarında ortak, saklanır */
const XH_DIR = [['v', 'Dikey'], ['h', 'Yatay'], ['b', 'İkisi']];
function xhSet(o, quiet) {
  for (const P of [S.specPlot, S.xyPlot]) if (P) P.keepPins = true;
  for (const P of [S.plot, S.specPlot, S.xyPlot]) if (P) { if (o.dir && XH_DIR.some(q => q[0] === o.dir)) { P.xhDir = o.dir; P.hoverY = null; } if (o.lab != null) P.xhLab = !!o.lab; if (o.pin != null) { P.xhPinLab = !!o.pin; if (!o.pin) P.pinSel = P._pinHot = null; } P.invalidate(); }
  if (!quiet) try { localStorage.setItem('mv.xh', JSON.stringify({dir: S.plot.xhDir, lab: S.plot.xhLab, pin: S.plot.xhPinLab})); } catch (_) {} actBar();
}
function xhToggleLab() { const v = !S.plot.xhLab; xhSet({lab: v}); toast(v ? 'İzleme etiketi görünür (Shift+X)' : 'İzleme etiketi gizli: gezinirken yalnız çizgi görünür (Shift+X)', 2500); }
function xhMenu(anchor) {
  popOpen(anchor, 'İzleme', render => {
    const P = S.plot, C = curPlot(), chk = (t, on, fn, title) => h('label', {class: 'pmchk', title: title || ''}, h('input', {type: 'checkbox', checked: on, onchange: e => { fn(e.target.checked); render(); }}), t);
    return [chk('İzleme açık (X)', P.crosshair, v => toggleCrosshair(v)),
      pmRow('Yön', pmSeg(XH_DIR, P.xhDir, v => { xhSet({dir: v}); if (!P.crosshair) toggleCrosshair(true); if (C.mode !== 'pan') setMode('pan'); toast((v === 'v' ? 'Dikey' : v === 'h' ? 'Yatay' : 'Dikey ve yatay') + ' izleme: çizgiyi sabitlemek için grafiğe tıklayın', 3000); render(); })),
      chk('Gezinirken etiket göster (Shift+X)', P.xhLab, v => xhSet({lab: v}), 'Kapalıyken imleçle birlikte yalnız çizgi hareket eder'),
      chk('Sabit çizgilerde etiket göster', P.xhPinLab, v => xhSet({pin: v}), 'Kapalıyken sabitlenen çizgiler kutusuz görünür (PNG / SVG çıktısında da)'),
      h('div', {class: 'pmbtns'}, h('button', {class: 'noic', disabled: !C.pinCount(), onclick: () => { pinsClear(C); actBar(); render(); }}, 'Sabit çizgileri kaldır')),
      h('div', {class: 'pmnote'}, 'Gez aracındayken grafiğe tıklayınca çizgi sabitlenir (dikey de yatay da), çizgiye yeniden tıklayınca kalkar. Dikey çizgi tüm alt grafiklerde, yatay çizgi yalnız tıklanan alt grafiktedir. Etiketler gizliyken imlecin değeri grafiğin sağ üstündeki t / y yazısında görünmeye devam eder.')];
  });
}
function toggleCrosshair(on) {
  const v = on == null ? !S.plot.crosshair : !!on;
  for (const P of [S.plot, S.specPlot, S.xyPlot]) if (P) { P.crosshair = v; P.keepPins = P !== S.plot; if (!v) { P.hoverX = null; P.hoverY = null; pinsClear(P); } P.invalidate(); }
  try { localStorage.setItem('mv.xhair', v ? '1' : '0'); } catch (_) {}
  const b = $('#tb-xhair'); if (b) b.classList.toggle('on', v); actBar();
  if (on == null) toast(v ? `İzleme açık (X) · ${XH_DIR.find(q => q[0] === S.plot.xhDir)[1].toLowerCase()} — ${curPlot().mode === 'pan' ? '' : 'Gez aracındayken '}grafiğe tıklayınca o konuma çizgi sabitlenir; yön ve etiketler: İzleme ▾` : 'İzleme kapalı (X)', v ? 3500 : 1500);
}
const SNAP_MODES = [['off', 'Yakalama yok'], ['peak', 'Tepe'], ['valley', 'Çukur'], ['auto', 'Tepe/çukur (otomatik)']];
function setSnap(m) { for (const P of [S.plot, S.specPlot, S.xyPlot]) if (P) P.cursorOpt.snap = m; try { localStorage.setItem('mv.snap', m); } catch (_) {} }
/* İmleç paneli grafiğin üstünü kapatmaz: varsayılan olarak grafiğin altında şerit (grafik kısalır); ⧉ ile taşınabilir
   ayrı pencere olur (konumu hatırlanır), ▾ ile yalnız başlığa küçülür. Yalnız açık görünümün paneli görünür. */
const CPAN = {mode: 'dock', min: false, pos: null,
  load() { try { const o = JSON.parse(localStorage.getItem('mv.cpan') || '{}'); this.mode = o.mode === 'float' ? 'float' : 'dock'; this.min = !!o.min; this.pos = o.pos || null; } catch (_) {} },
  save() { try { localStorage.setItem('mv.cpan', JSON.stringify({mode: this.mode, min: this.min, pos: this.pos})); } catch (_) {} }};
CPAN.load();
// yüzen pencereler üst üste binince tıklanan / yeni açılan öne gelir
function floatFront(w) { for (const e of document.querySelectorAll('.float-front')) if (e !== w) e.classList.remove('float-front'); if (w) w.classList.add('float-front'); }
document.addEventListener('pointerdown', e => { const w = e.target.closest && e.target.closest('.la-win, .curpanel.float'); if (w) floatFront(w); }, true);
// imleç paneli ilk kez ayrı pencere olunca açık bir yüzen pencerenin (kamera, canlı dinleme) altına düşmesin: onun soluna yerleşir
function cpanFreeSpot(w, h, x, y) {
  const r0 = {l: x, t: y, r: x + w, b: y + h};
  for (const o of document.querySelectorAll('.la-win:not(.hidden)')) {
    const r = o.getBoundingClientRect(); if (!r.width) continue;
    if (r0.l < r.right && r0.r > r.left && r0.t < r.bottom && r0.b > r.top) { const nx = r.left - w - 10; if (nx >= 0) return {x: nx, y}; return {x, y: Math.min(innerHeight - 60, r.bottom + 10)}; }
  }
  return {x, y};
}
function cpanAll() { for (const P of [S.plot, S.specPlot, S.xyPlot]) if (P && P._cpanel) { try { renderCursorPanel(P); } catch (_) {} } }
function cpanPlace(P, pn) {
  const fl = CPAN.mode === 'float';
  pn.classList.toggle('float', fl); pn.classList.toggle('dock', !fl); pn.classList.toggle('min', CPAN.min);
  if (fl) {
    const fresh = pn.parentElement !== document.body;
    if (fresh) document.body.append(pn);
    const p = CPAN.pos, st = $('#stage').getBoundingClientRect();
    let x = p ? p.x : st.right - 320, y = p ? p.y : st.top + 40;
    if (!p) ({x, y} = cpanFreeSpot(320, 260, x, y));
    if (fresh) floatFront(pn);
    pn.style.left = Math.max(0, Math.min(innerWidth - 120, x)) + 'px'; pn.style.top = Math.max(0, Math.min(innerHeight - 40, y)) + 'px';
  } else {
    pn.style.left = pn.style.top = '';
    const c = $('#center'), sb = $('#statsbar'); if (pn.parentElement !== c || pn.nextElementSibling !== sb) c.insertBefore(pn, sb);
  }
}
function cpanDrag(pn, hd) {
  let dr = null;
  hd.addEventListener('pointerdown', e => { if (CPAN.mode !== 'float' || e.target.closest('button,select')) return; const r = pn.getBoundingClientRect(); dr = {x: e.clientX - r.left, y: e.clientY - r.top}; hd.setPointerCapture(e.pointerId); });
  hd.addEventListener('pointermove', e => { if (!dr) return; const x = Math.max(0, Math.min(innerWidth - 120, e.clientX - dr.x)), y = Math.max(0, Math.min(innerHeight - 40, e.clientY - dr.y)); pn.style.left = x + 'px'; pn.style.top = y + 'px'; CPAN.pos = {x, y}; });
  hd.addEventListener('pointerup', () => { if (dr) { dr = null; CPAN.save(); } });
}
function renderCursorPanel(P) {
  P = P || S.plot; let pn = P._cpanel;
  actBar();
  const show = (P.cursors.length > 0 || (P.mode === 'cursor' && P.axes.length)) && P === curPlot() && S.view !== 'sgram';
  if (!show) { if (pn) pn.classList.add('hidden'); return; }
  if (!pn) {
    pn = P._cpanel = h('div', {class: 'curpanel', role: 'region', 'aria-label': 'İmleç ölçümleri'});
    pn.addEventListener('pointerdown', e => e.stopPropagation());
  }
  cpanPlace(P, pn);
  pn.classList.remove('hidden');
  const st = P.cursorStats(), xn = P.opts.xName || 't', xu = xn === 't' ? ' s' : xn === 'f' ? ' Hz' : '';
  const sel = h('select', {title: 'İmleç yakalama: tıklanan noktanın ±14 px çevresindeki görünür tepe / çukur (en az 3 px). Alt+tık: yakalamadan tam tıklanan yere', onchange: e => setSnap(e.target.value)}, ...SNAP_MODES.map(([v, t]) => h('option', {value: v, selected: P.cursorOpt.snap === v ? '' : null}, t)));
  const fl = CPAN.mode === 'float';
  const nC = P.cursors.length, ks = nC ? Math.max(0, Math.min(P.curSel | 0, nC - 1)) : -1;
  const ed = nC ? h('span', {class: 'cpe'},
    h('button', {class: 'ib noic', title: 'Seçili imleci yukarı taşı (sıra)', disabled: ks <= 0 ? '' : null, onclick: () => { P.moveCursor(ks, -1); renderCursorPanel(P); }}, '↑'),
    h('button', {class: 'ib noic', title: 'Seçili imleci aşağı taşı (sıra)', disabled: ks >= nC - 1 ? '' : null, onclick: () => { P.moveCursor(ks, 1); renderCursorPanel(P); }}, '↓'),
    h('button', {class: 'ib noic cpk1', title: 'Seçili imleci yeniden adlandır (ya da ada çift tıklayın)', onclick: () => cpanRename(P, ks)}, '✎'),
    h('button', {class: 'ib noic cpk1', title: 'Seçili imleci sil (Delete)', onclick: () => { P.deleteCursor(ks); renderCursorPanel(P); }}, '🗑')) : null;
  const head = h('div', {class: 'cph', title: fl ? 'Başlıktan tutup taşıyın' : ''}, h('b', {}, 'İmleçler' + (nC ? ' (' + nC + ')' : '')), sel, ed,
    h('button', {class: 'ib noic', title: CPAN.min ? 'Ölçümleri göster' : 'Yalnız başlık (küçült)', onclick: () => { CPAN.min = !CPAN.min; CPAN.save(); cpanAll(); }}, CPAN.min ? '▸' : '▾'),
    h('button', {class: 'ib noic', title: fl ? 'Grafiğin altına yerleştir' : 'Ayrı pencere yap (taşınabilir)', onclick: () => { CPAN.mode = fl ? 'dock' : 'float'; CPAN.save(); cpanAll(); }}, fl ? '⬓' : '⧉'),
    h('button', {class: 'ib noic cpk1', title: 'Tüm imleçleri temizle (Esc)', onclick: () => { P.cursors = []; P.invalidate(); P.onChange('cursor'); renderCursorPanel(P); }}, '✕'));
  cpanDrag(pn, head);
  const body = h('div', {class: 'cpb'});
  if (!st.rows.length) body.append(h('div', {class: 'note'}, MVUI.coarse ? 'Grafiğe dokunun: imleç · imleci tutup sürükleyin: taşı' : 'Tıkla: imleç · Shift+tıkla: imleç ekle · imlece yakın tık: taşı'));
  else {
    const t = h('table', {class: 'cpt nofilter'});
    t.append(h('tr', {}, ...['İmleç', xn, 'y', st.rows.length > 1 ? xn + '/' + xn + '₁' : ''].map(x => h('th', {}, x))));
    for (const r of st.rows) {
      const nm = h('td', {class: 'cpn', title: r.full + '\nSeçmek için tıklayın · yeniden adlandırmak için çift tıklayın'}, r.name + (r.snap ? (r.snap === 'peak' ? ' ▲' : ' ▼') : ''));
      const row = h('tr', {class: r.k === ks ? 'on' : null, 'data-k': r.k}, nm, ...[fmtNum(r.x, 7), fmtNum(r.y, 6), r.ratio != null ? fmtNum(r.ratio, 4) : ''].map(x => h('td', {}, x)));
      row.onclick = () => { if (P.curSel !== r.k) { P.curSel = r.k; renderCursorPanel(P); } };
      nm.ondblclick = e => { e.stopPropagation(); cpanRename(P, r.k); };
      t.append(row);
    }
    body.append(t);
    for (const p of st.pairs) {
      const L = [['ΔX', fmtNum(p.dx, 6) + xu], ['ΔY', fmtNum(p.dy, 6)], ['1/ΔX', p.inv != null ? fmtNum(p.inv, 6) + (xn === 't' ? ' Hz' : '') : '—'], ['Eğim ΔY/ΔX', p.slope != null ? fmtNum(p.slope, 6) : '—']];
      if (p.n) L.push(['Alan ∫y dx', fmtNum(p.area, 6)], ['Ortalama', fmtNum(p.mean, 6)], ['RMS', fmtNum(p.rms, 6)], ['Tepe-tepe', fmtNum(p.pp, 6)], ['Örnek', fmtCnt(p.n)]);
      else if (st.rows.length > 1) L.push(['Not', 'farklı izler: alan/RMS yok']);
      body.append(h('div', {class: 'cpp'}, h('div', {class: 'cpk'}, `${P.cursorName(p.a)} → ${P.cursorName(p.b)}`), ...L.map(([k, v]) => h('div', {class: 'cpr'}, h('span', {}, k), h('span', {}, v)))));
    }
  }
  pn.replaceChildren(head, body);
  pn.tabIndex = -1;
  pn.onkeydown = e => {   // panel odaktayken: Delete seçili imleci siler, ↑/↓ seçimi değiştirir
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || !P.cursors.length) return;
    const k = Math.max(0, Math.min(P.curSel | 0, P.cursors.length - 1));
    if (e.key === 'Delete') { e.preventDefault(); e.stopPropagation(); P.deleteCursor(k); renderCursorPanel(P); pn.focus(); }
    else if (e.key === 'F2') { e.preventDefault(); cpanRename(P, k); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); const j = k + (e.key === 'ArrowUp' ? -1 : 1); if (j >= 0 && j < P.cursors.length) { if (e.altKey) P.moveCursor(k, j - k); else P.curSel = j; renderCursorPanel(P); pn.focus(); } }
  };
}
// imleç adını tablodaki hücrede düzenle (Enter / odak kaybı: kaydet · Esc: vazgeç)
function cpanRename(P, k) {
  const pn = P._cpanel; if (!pn || !P.cursors[k]) return; if (CPAN.min) { CPAN.min = false; CPAN.save(); renderCursorPanel(P); }
  const td = pn.querySelector(`tr[data-k="${k}"] .cpn`); if (!td) return;
  P.curSel = k; pn.querySelectorAll('.cpt tr.on').forEach(r => r.classList.remove('on')); td.parentNode.classList.add('on');
  const inp = h('input', {type: 'text', class: 'cpin', value: P.cursorName(k), maxlength: 40, 'aria-label': 'İmleç adı'}); let done = false;
  const fin = ok => { if (done) return; done = true; if (ok) P.renameCursor(k, inp.value); renderCursorPanel(P); };
  inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') fin(true); else if (e.key === 'Escape') fin(false); };
  inp.onblur = () => fin(true); inp.onclick = e => e.stopPropagation();
  td.replaceChildren(inp); inp.focus(); inp.select();
}
// başlangıç: tercihler ve kancalar
(function () {
  const prevSet = typeof setMode === 'function' ? setMode : null;
  if (prevSet) setMode = function (m) { prevSet(m); try { renderCursorPanel(S.plot); } catch (_) {} };
  window.addEventListener('DOMContentLoaded', () => setTimeout(() => {
    try { const sn = localStorage.getItem('mv.snap'); if (sn) setSnap(sn); if (localStorage.getItem('mv.xhair') === '1') toggleCrosshair(true); } catch (_) {}
    try { const o = JSON.parse(localStorage.getItem('mv.xh') || 'null'); if (o) xhSet({dir: o.dir, lab: o.lab !== false, pin: o.pin !== false}, true); } catch (_) {}
    if (typeof switchView === 'function') { const sw = switchView; switchView = function (v) { const r = sw.apply(this, arguments); try { cpanAll(); } catch (_) {} return r; }; }
    for (const P of [S.plot, S.specPlot, S.xyPlot]) if (P) { const oc = P.onChange; P.onChange = k => { oc(k); if (k === 'view') updHistBtns(); if (k === 'pin') toast(P.pinCount() ? `İzleme çizgisi: ${P.pinCount()} sabit (dışa aktarmada görünür · kutular sürüklenir, çift tık ya da T: kendi etiketini yaz · ✕ yalnız o grafikteki kutuyu siler · çizgiye tıklayınca kalkar)` : 'Sabit izleme çizgisi kaldırıldı', 2500); if (k === 'pinedit') pinEdit(P); if (/^pin/.test(k || '')) { actBar(); if (k === 'pinbox' || k === 'pinline') toast(k === 'pinbox' ? 'Bu alt grafikteki izleme kutusu silindi' : 'İzleme çizgisi kaldırıldı', 5000, {t: 'Geri al', fn: () => P.undoPinBox()}); } if (k === 'cursor' && P !== S.plot) renderCursorPanel(P); }; }
    updHistBtns();
  }, 0));
})();

/* ---------- Faz 3: yeniden boyutlanabilir yan paneller, gizle/göster kısayolları ---------- */
const RAIL_W = 52;
const PANES = {
  lw: null, rw: null, hideL: false, hideR: false, railR: true,
  load() { try { const o = JSON.parse(localStorage.getItem('mv.panes') || '{}'); Object.assign(this, {lw: o.lw || null, rw: o.rw || null, hideL: !!o.hideL, hideR: false, railR: o.railR != null ? !!o.railR : (o.hideR ? true : this.railR)}); } catch (_) {} },
  save() { if (mobOn()) return; try { localStorage.setItem('mv.panes', JSON.stringify({lw: this.lw, rw: this.rw, hideL: this.hideL, hideR: this.hideR, railR: this.railR})); } catch (_) {} },
  apply() {
    const app = $('#app'); if (!app) return;
    if (mobOn()) return mobPanes();
    app.classList.toggle('hideL', this.hideL); app.classList.toggle('hideR', this.hideR); app.classList.toggle('railR', this.railR && !this.hideR);
    const set = (k, v, hid) => { if (hid) app.style.setProperty(k, '0px'); else if (v) app.style.setProperty(k, v + 'px'); else app.style.removeProperty(k); };
    set('--lw', this.lw, this.hideL); set('--rw', this.railR ? RAIL_W : this.rw, this.hideR);
    const mb = $('#rmin'); if (mb) mb.hidden = this.railR;
    if (S.plot) requestAnimationFrame(() => { for (const P of [S.plot, S.specPlot, S.xyPlot, S.specView]) if (P && P.resize) P.resize(); });
  }
};
function togglePane(which, on) {
  if (which === 'r') return railR(on == null ? !PANES.railR : !on);   // sağ panel: simge çubuğu ↔ açık
  PANES.hideL = on == null ? !PANES.hideL : !on; PANES.apply(); PANES.save();
}
function railR(on) { PANES.hideR = false; PANES.railR = !!on; PANES.apply(); PANES.save(); }
(function () {
  window.addEventListener('DOMContentLoaded', () => {
    PANES.load(); PANES.apply();
    { const mb = $('#rmin'); if (mb) mb.onclick = () => railR(true); const rt = $('#rtitle'), tt = TABS.find(x => x[0] === S.tab); if (rt && tt) rt.textContent = tt[1]; }
    const app = $('#app'), center = $('#center');
    for (const [id, side] of [['left', 'l'], ['right', 'r']]) {
      const pane = $('#' + id); if (!pane) continue;
      const sp = h('div', {class: 'split', role: 'separator', 'aria-orientation': 'vertical', title: 'Sürükle: genişlik · çift tık: varsayılan genişlik · ' + (side === 'l' ? 'Ctrl+B' : 'Ctrl+Shift+B') + ': gizle/göster'});
      sp.addEventListener('pointerdown', e => {
        e.preventDefault(); sp.setPointerCapture(e.pointerId); sp.classList.add('drag'); document.body.classList.add('dragging');
        const ar = app.getBoundingClientRect();
        sp.onpointermove = ev => {
          if (side === 'l') PANES.lw = Math.round(Math.max(170, Math.min(Math.min(720, ar.width * .5), ev.clientX - ar.left)));
          else PANES.rw = Math.round(Math.max(240 + RAIL_W, Math.min(Math.min(880, ar.width * .6), ar.right - ev.clientX)));
          PANES.apply();
        };
        sp.onpointerup = () => { sp.onpointermove = sp.onpointerup = null; sp.classList.remove('drag'); document.body.classList.remove('dragging'); PANES.save(); };
      });
      sp.addEventListener('dblclick', () => { PANES[side === 'l' ? 'lw' : 'rw'] = null; PANES.apply(); PANES.save(); });
      pane.append(sp);
      center.append(h('button', {class: 'reveal ' + side + ' noic', title: (side === 'l' ? 'Sol paneli göster (Ctrl+B)' : 'Sağ paneli göster (Ctrl+Shift+B)'), onclick: () => togglePane(side, true)}, side === 'l' ? '▶' : '◀'));
    }
    window.addEventListener('keydown', e => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'b') return;
      const t = e.target; if (t && t.closest && t.closest('.cm, .codeed')) return;
      e.preventDefault(); e.stopImmediatePropagation(); togglePane(e.shiftKey ? 'r' : 'l');   // B (kutu seçimi) kısayoluna düşmesin
    }, true);
  });
})();

/* ---------- Faz 4: rainflow çevrim sayımı ve kayan basıklık / tepe faktörü ---------- */
function faz4Cards() {
  return [
    card('Rainflow (yorulma çevrim sayımı)',
      fr('Wöhler eğimi m', numIn('rfM', 5, {min: 1, max: 20, step: 0.5})), fr('Eşdeğer çevrim N_eq', numIn('rfNeq', 1e6, {min: 1})),
      fr('S_ref / N_ref (isteğe bağlı)', numIn('rfSref', '', {min: 0}), numIn('rfNref', '', {min: 0})),
      fr('Kutu sayısı', numIn('rfBins', 32, {min: 4, max: 200, step: 1})), fr('Kapsam', selIn('rfScope', [['vis', 'Görünen aralık'], ['all', 'Tüm kanal']], 'all')),
      h('div', {class: 'btns'}, btn('Rainflow sayımı', computeRainflow, 'primary')),
      h('div', {id: 'rfInfo', class: 'note'}, 'ASTM E1049 (3 nokta) yöntemi; yarım çevrimler 0,5 sayılır. Eşdeğer aralık S_eq = (Σ nᵢ·Sᵢᵐ / N_eq)^(1/m). S_ref/N_ref verilirse Miner hasarı D = Σ nᵢ / Nᵢ, Nᵢ = N_ref·(S_ref/Sᵢ)ᵐ.')),
    card('Kayan basıklık / tepe faktörü',
      fr('Pencere / adım (s)', numIn('ksWin', 1, {min: 0}), numIn('ksHop', 0.5, {min: 0})),
      chkIn('ksK', 'Basıklık (kurtosis, Gauss = 3)', true), chkIn('ksC', 'Tepe faktörü (|x−ort|maks / std)', true), chkIn('ksR', 'Kayan RMS', false),
      fr('Kapsam', selIn('ksScope', [['vis', 'Görünen aralık'], ['all', 'Tüm kanal']], 'all')),
      h('div', {class: 'btns'}, btn('Hesapla ve çiz', computeSliding, 'primary')),
      h('div', {class: 'note'}, 'Darbeli / aşınma kaynaklı bileşenler basıklığı 3\'ün üzerine çıkarır. Sonuçlar türetilmiş kanal olarak yeni alt grafiğe eklenir.'))
  ];
}
async function computeRainflow() {
  const tr = activeTrace(), ax = activeAxes(); if (!tr || !tr.ch) return toast('Önce bir zaman izi seçin');
  await busy('Rainflow sayımı…', async prog => { prog.n(2);
    const ch = tr.ch; await ensureLoaded(ch); const [a, b] = specRange(tr, ax, sv('rfScope'));
    const seg = ch.data.subarray ? ch.data.subarray(a, b) : ch.data.slice(a, b), del = ch.del ? ch.del.subarray(a, b) : null;
    const rf = await DSPW.run('rainflow', [Float64Array.from(seg), del ? Uint8Array.from(del) : null]);
    const o = {m: num('rfM') || 5, neq: num('rfNeq') || 1e6, bins: num('rfBins') | 0 || 32, sref: num('rfSref'), nref: num('rfNref')}, sm = DSP.rainflowSummary(rf, o);
    S.lastRainflow = {ch: ch.name, rf, sm};
    const P = S.xyPlot; P.axes.slice().forEach(q => P.removeAxes(q)); P.linkX = true; S.xyKeep = true; syncFeatUI();
    const u = unitOf(ch), w = sm.maxRange / sm.edges.length * (sm.edges.length / (sm.edges.length - 1)) || 1, cx = new Float64Array(sm.hist.length); for (let i = 0; i < cx.length; i++) cx[i] = (sm.edges[i] + sm.edges[i + 1]) / 2;
    const a1 = P.addAxes({xlabel: 'Çevrim aralığı' + (u ? ' (' + u + ')' : ''), ylabel: 'Çevrim sayısı', title: 'Rainflow — ' + ch.name, ylog: true});
    a1.traces.push({kind: 'xy', x: cx, y: Float64Array.from(sm.hist, v => v > 0 ? v : NaN), bars: w, label: 'Çevrim (yarımlar 0,5)', color: '#0072BD', width: 1, visible: true});
    const tot = sm.pseudo || 1, a2 = P.addAxes({xlabel: 'Çevrim aralığı' + (u ? ' (' + u + ')' : ''), ylabel: 'Hasar payı (%)', title: `Göreli hasar katkısı (m = ${sm.m})`});
    a2.traces.push({kind: 'xy', x: cx, y: Float64Array.from(sm.dmg, v => 100 * v / tot), bars: w, label: 'Σ n·Sᵐ payı', color: '#D95319', width: 1, visible: true});
    P.active = a1; switchView('xy'); P.fitAll();
    const full = rf.count.reduce((s, v) => s + (v === 1 ? 1 : 0), 0), half = rf.count.length - full;
    $('#rfInfo').textContent = `${ch.name}: ${fmtCnt(rf.nTurning)} dönüm noktası · ${fmtNum(sm.cycles, 6)} çevrim (${fmtCnt(full)} tam + ${fmtCnt(half)} yarım)\n` +
      `En büyük aralık ${fmtNum(sm.maxRange, 5)}${u ? ' ' + u : ''} · Σ n·Sᵐ = ${fmtNum(sm.pseudo, 5)}\n` +
      `Eşdeğer aralık S_eq @ N_eq=${fmtNum(sm.neq, 4)}: ${fmtNum(sm.seq, 5)} · çevrim başına eşdeğer: ${fmtNum(sm.seqAvg, 5)}` + (sm.damage != null ? `\nMiner hasarı D = ${fmtNum(sm.damage, 5)} (ömür ≈ ${sm.damage > 0 ? fmtNum(1 / sm.damage, 4) : '∞'} × bu kayıt)` : '');
    $('#rfInfo').style.whiteSpace = 'pre-line';
    (S.methodLog = S.methodLog || []).push({t: Date.now(), op: 'rainflow', label: ch.name, m: sm.m, neq: sm.neq, cycles: sm.cycles});
  });
}
async function computeSliding() {
  const tr = activeTrace(), ax = activeAxes(); if (!tr || !tr.ch) return toast('Önce bir zaman izi seçin');
  await busy('Kayan istatistikler…', async prog => { prog.n(2);
    const ch = tr.ch; await ensureLoaded(ch); const [a, b] = specRange(tr, ax, sv('ksScope'));
    const win = num('ksWin'), hop = num('ksHop') || win / 2; if (!(win > 0)) throw new Error('Pencere süresi > 0 olmalı');
    const seg = DSP.segment(ch.data, ch.del, a, b); if (seg.length < Math.round(win * ch.fs)) throw new Error('Aralık pencereden kısa');
    const r = await DSPW.run('slidingStats', [seg, ch.fs, win, hop], [seg]);
    const out = []; const mk = (nm, d, unit) => { S.opDesc = `Kayan ${nm}: pencere ${win} s, adım ${hop} s`; const c = addDerived(ch.name + '_' + nm, d, ch, a, false); c.g = null; c.dtS = r.dt; c.t0 = ch.t(a) + r.t0; c.unit = unit; c.kind = 'calc'; out.push(c); };
    if (ck('ksK')) mk('kurt', r.kurt, ''); if (ck('ksC')) mk('crest', r.crest, ''); if (ck('ksR')) mk('rms', r.rms, unitOf(ch));
    if (!out.length) throw new Error('En az bir çıktı seçin');
    for (const c of out) c._mm = null;
    await addToNewAxes(out, true); toast(out.length + ' kanal eklendi (' + r.kurt.length + ' pencere)');
  });
}
// imleç paneli #stage'e bağlı (kaydırmada sabit kalır); yalnız kendi görünümü açıkken görünür
(function () {
  const sv0 = typeof switchView === 'function' ? switchView : null; if (!sv0) return;
  switchView = function (v) { sv0(v); for (const P of [S.plot, S.specPlot, S.xyPlot]) if (P && P._cpanel) P._cpanel.style.display = P.cv.parentElement.classList.contains('hidden') ? 'none' : ''; };
})();

/* ---------- Lejant ve Düzen açılır menüleri; araç çubuğu taşınca yalnız simge ---------- */
function popClose() { const m = $('#popm'); if (m) { m.remove(); document.removeEventListener('pointerdown', popOutside, true); if (m._esc) document.removeEventListener('keydown', m._esc, true); } }
function popOutside(e) { const m = $('#popm'); if (m && !m.contains(e.target) && !(m._anchor && m._anchor.contains(e.target))) popClose(); }
function popOpen(anchor, title, build) {
  const was = $('#popm'); popClose(); if (was && was._anchor === anchor) return;   // aynı düğme: kapat
  const m = h('div', {id: 'popm', class: 'popm', role: 'dialog', 'aria-label': title}); m._anchor = anchor; document.body.append(m);
  const render = () => { m.replaceChildren(h('div', {class: 'pmh'}, title), ...build(render)); place(); };
  const place = () => { const r = anchor.getBoundingClientRect(), w = m.offsetWidth; m.style.top = r.bottom + 4 + 'px'; m.style.left = Math.max(4, Math.min(innerWidth - w - 4, r.left)) + 'px'; };
  render(); m._render = render;
  setTimeout(() => document.addEventListener('pointerdown', popOutside, true), 0);
  const esc = e => { if (e.key === 'Escape' && $('#popm') === m) { e.stopPropagation(); popClose(); anchor.focus(); } }; m._esc = esc; document.addEventListener('keydown', esc, true);
}
const pmSeg = (opts, cur, fn) => h('div', {class: 'pmseg', role: 'radiogroup'}, ...opts.map(([v, t]) => h('button', {class: 'noic' + (String(cur) === String(v) ? ' on' : ''), role: 'radio', 'aria-checked': String(String(cur) === String(v)), onclick: () => fn(v)}, t)));
const pmRow = (label, ...c) => h('div', {class: 'pmrow'}, h('span', {class: 'pml'}, label), ...c);
function lgSave(P) { try { localStorage.setItem('mv.lg', JSON.stringify({size: P.lgSize || 'm', corner: P.lgCorner || 'tr', full: !!P.lgFull, dt: P.dtStyle || 'mat', cl: !!P.curLine})); } catch (_) {} }
function lgApply(P) { if (P._ov) P._ov._sig = ''; P.invalidate(); }
function legendMenu(anchor) {
  const P = curPlot();
  popOpen(anchor, 'Lejant ve imleç etiketi', render => {
    const set = (k, v) => { P[k] = v; lgApply(P); lgSave(P); render(); };
    const allMin = P.axes.length && P.axes.every(a => a.lgMin);
    return [
      h('label', {class: 'pmchk'}, h('input', {type: 'checkbox', checked: P.legend !== false, onchange: e => { P.legend = e.target.checked; const c = $('#legendOn'); if (c && P === S.plot) c.checked = P.legend; lgApply(P); render(); }}), 'Lejantları göster'),
      pmRow('Katla', pmSeg([['min', 'Tümünü katla'], ['open', 'Tümünü aç']], allMin ? 'min' : (P.axes.every(a => !a.lgMin) ? 'open' : ''), v => { for (const a of P.axes) a.lgMin = v === 'min'; lgApply(P); render(); })),
      pmRow('Boyut', pmSeg([['s', 'Küçük'], ['m', 'Orta'], ['l', 'Büyük']], P.lgSize || 'm', v => set('lgSize', v))),
      pmRow('Ad', pmSeg([['short', 'Kısa'], ['full', 'Tam yol']], P.lgFull ? 'full' : 'short', v => set('lgFull', v === 'full'))),
      pmRow('İmleç etiketi', pmSeg([['mat', 'Yalın (X / Y)'], ['full', 'Ayrıntılı']], P.dtStyle || 'mat', v => set('dtStyle', v))),
      h('label', {class: 'pmchk', title: 'İmlecin olduğu yerden alt grafik boyunca kesikli dikey çizgi'}, h('input', {type: 'checkbox', checked: !!P.curLine, onchange: e => set('curLine', e.target.checked)}), 'İmleçte dikey çizgi'),
      pmRow('Konum', pmSeg([['tl', '↖ Sol üst'], ['tr', '↗ Sağ üst'], ['bl', '↙ Sol alt'], ['br', '↘ Sağ alt']], P.lgCorner || 'tr', v => { for (const a of P.axes) a.lgPos = null; set('lgCorner', v); })),
      h('div', {class: 'pmbtns'}, h('button', {class: 'noic', title: 'Elle sürüklenmiş lejantları seçili köşeye geri al', onclick: () => { for (const a of P.axes) a.lgPos = null; lgApply(P); }}, 'Konumları sıfırla')),
      h('div', {class: 'pmnote'}, 'Lejantın üzerine gelince üstünde beliren ▾ katlar, ⋯ ile sürüklenir. Kısa ad kanal yolunun son parçasıdır (çakışırsa gerektiği kadar uzatılır); tam ad satırın üzerinde görünür. Katlı lejant PNG / SVG çıktısına girmez.')];
  });
}
/* Yazı boyutu: eksen adı, eksen değerleri, başlık, kutular. Zaman, Spektrum, Dağılım, Spektrogram ve kod figürlerinde; ekranda ve çıktıda */
const FZ_PRE = [['Normal', {lab: 11, tick: 11, title: 12, box: 11}], ['Rapor', {lab: 18, tick: 16, title: 18, box: 15}], ['Çok büyük', {lab: 26, tick: 22, title: 26, box: 20}]];
function fzApply() {
  try { localStorage.setItem('mv.fz', JSON.stringify(FZ)); } catch (_) {}
  for (const P of [S.plot, S.specPlot, S.xyPlot, S.specView]) if (P) { if (P._ov) P._ov._sig = ''; P.invalidate(); }
  if (S.view === 'fig' && CODE.figs.length) renderFigure();
}
function fzLoad() { try { const o = JSON.parse(localStorage.getItem('mv.fz') || 'null'); if (o) { for (const k of ['lab', 'tick', 'title', 'box']) if (o[k] >= 8 && o[k] <= 40) FZ[k] = +o[k]; FZ.bold = !!o.bold; } } catch (_) {} }
function fontMenu(anchor) {
  popOpen(anchor, 'Grafik yazı boyutu', render => {
    const set = o => { Object.assign(FZ, o); fzApply(); render(); };
    const row = (label, k, L) => { if (!L.includes(FZ[k])) L = L.concat(FZ[k]).sort((a, b) => a - b); return pmRow(label, pmSeg(L.map(v => [v, String(v)]), FZ[k], v => set({[k]: +v}))); };
    const pre = FZ_PRE.find(([, o]) => Object.keys(o).every(k => o[k] === FZ[k])), T = S.view === 'sgram' ? S.specView : curPlot(), W = T && T.W || 0;
    const pt = v => (v / W * 160 / 0.3528).toFixed(1).replace('.', ',');
    return [
      pmRow('Hazır', pmSeg(FZ_PRE.map(([n]) => [n, n]), pre ? pre[0] : '', v => set(FZ_PRE.find(q => q[0] === v)[1]))),
      row('Eksen adı', 'lab', [11, 14, 18, 22, 26]), row('Eksen sayıları', 'tick', [11, 13, 16, 19, 22]), row('Başlık', 'title', [12, 15, 18, 22, 26]), row('İmleç / izleme', 'box', [11, 13, 15, 18, 20]),
      h('label', {class: 'pmchk'}, h('input', {type: 'checkbox', checked: FZ.bold, onchange: e => set({bold: e.target.checked})}), 'Eksen adları kalın'),
      h('div', {class: 'pmnote'}, (W ? `Bu grafik 16 cm genişlikte bir rapora konunca eksen adı yaklaşık ${pt(FZ.lab)}, sayılar ${pt(FZ.tick)} punto olur. ` : '') + 'Ekranda ve PNG / SVG / pano / rapor çıktısında geçerlidir. Lejant boyutu “Lejant” menüsündedir.')];
  });
}
function layoutSave(P) { try { localStorage.setItem('mv.layout', JSON.stringify({cols: P.cols || 'auto', cellW: P.cellW || null, cellH: P.cellH || null, sync: !!P.syncSize})); } catch (_) {} }
// Alt grafikler ekrandan taşınca grafiğin içindeki tekerlek: yakınlaştır (varsayılan) ya da sayfayı kaydır
function wheelSet(scroll) { for (const P of [S.plot, S.specPlot, S.xyPlot]) if (P) P.wheelScroll = !!scroll; try { localStorage.setItem('mv.wheel', scroll ? 'scroll' : 'zoom'); } catch (_) {} }
function sizeUISync(P) { const m = $('#popm'); if (m && m._size && m._render) m._render(); }
function sizeMenu(anchor) {
  const P = curPlot();
  popOpen(anchor, 'Alt grafik düzeni', render => {
    const m = $('#popm'); if (m) m._size = true;
    const apply = () => { for (const a of P.axes) if (P.cellW || P.cellH) { if (P.cellW) a.wfrac = null; if (P.cellH) a.hpx = null; } P.invalidate(); };
    const num = (k, ph) => h('input', {type: 'number', min: k === 'cellW' ? 120 : 60, step: 10, value: P[k] || '', placeholder: ph, onchange: e => { const v = Math.round(+e.target.value); P[k] = v > 0 ? Math.max(k === 'cellW' ? 120 : 60, v) : null; apply(); render(); }});
    const cols = P.gridCols(), W = P.W || 0, {L, R} = P.margins();
    const fit = P.cellW ? Math.max(1, Math.min(4, Math.floor(W / (P.cellW + L + R)))) : null;
    return [
      pmRow('Sütun', pmSeg([['auto', 'Otomatik'], [1, '1'], [2, '2'], [3, '3'], [4, '4']], P.cols || 'auto', v => { P.cols = v; P.invalidate(); render(); })),
      pmRow('Genişlik (px)', num('cellW', 'otomatik')), pmRow('Yükseklik (px)', num('cellH', 'otomatik')),
      h('label', {class: 'pmchk', title: 'Açıkken herhangi bir alt grafiğin sağ alt köşesinden yapılan boyutlandırma tümüne uygulanır'}, h('input', {type: 'checkbox', checked: !!P.syncSize, onchange: e => { P.syncSize = e.target.checked; render(); }}), 'Köşeden boyutlandırma tüm grafiklere uygulansın'),
      MVUI.coarse ? '' : pmRow('Taşınca tekerlek', pmSeg([['zoom', 'Yakınlaştır'], ['scroll', 'Kaydır']], P.wheelScroll ? 'scroll' : 'zoom', v => { wheelSet(v === 'scroll'); render(); })),
      h('div', {class: 'pmnote'}, `Şu an ${cols} sütun · ${P.axes.length} alt grafik` + (P.cellW && (P.cols || 'auto') === 'auto' ? ` · bu genişlikte panele ${fit} sütun sığıyor (ızgara ortalanır)` : '') + '. Otomatik sütunda genişlik verilince sığan kadar (en çok 4) yan yana dizilir.'),
      MVUI.coarse ? '' : h('div', {class: 'pmnote'}, 'Taşınca tekerlek: grafikler ekrana sığmayınca geçerlidir. Alt+tekerlek her zaman kaydırır.'),
      h('div', {class: 'pmbtns'},
        h('button', {class: 'noic', title: 'Sütun, boyut ve eşzamanlı boyutlandırma ayarını yeni açılışlar için varsayılan yap', onclick: () => { layoutSave(P); toast('Varsayılan düzen kaydedildi'); }}, 'Varsayılan yap'),
        h('button', {class: 'noic', title: 'Otomatik sütun, otomatik boyut; alt grafiklerin tek tek boyutları da sıfırlanır', onclick: () => { P.cols = 'auto'; P.cellW = P.cellH = null; for (const a of P.axes) { a.hpx = null; a.wfrac = null; a.hw = 1; } P.invalidate(); render(); }}, 'Sıfırla'))];
  });
}
// araç çubukları: düğme adları sığmıyorsa yalnız simge göster
function fitBar(el) {
  if (!el) return; el.classList.remove('compact');
  if (el.scrollWidth > el.clientWidth + 1) el.classList.add('compact');
}
(function () {
  window.addEventListener('DOMContentLoaded', () => setTimeout(() => {
    try { const o = JSON.parse(localStorage.getItem('mv.lg') || 'null'); if (o) for (const P of [S.plot, S.specPlot, S.xyPlot]) if (P) { P.lgSize = o.size; P.lgCorner = o.corner; P.lgFull = !!o.full; P.dtStyle = o.dt || 'mat'; P.curLine = !!o.cl; } } catch (_) {}
    try { if (localStorage.getItem('mv.wheel') === 'scroll') wheelSet(true); } catch (_) {}
    fzLoad(); for (const P of [S.plot, S.specPlot, S.xyPlot, S.specView]) if (P) P.invalidate();
    try { const o = JSON.parse(localStorage.getItem('mv.layout') || 'null'); if (o && S.plot) { S.plot.cols = o.cols || 'auto'; S.plot.cellW = o.cellW || null; S.plot.cellH = o.cellH || null; S.plot.syncSize = !!o.sync; S.plot.invalidate(); } } catch (_) {}
    // araç satırları tek satır: önce yazılar gizlenir (compact), yetmezse sondan başlayarak "⋯" menüsüne; sayfa yakınlaştırması kapalı
    MVUI.noZoom(window); MVUI.touch(window);
    const vt = $('#viewtabs'); if (vt) vt.setAttribute('data-ovkeep', '');
    for (const id of ['toolbar', 'viewbar']) { const el = $('#' + id); if (el) MVUI.ovbar(el, {compact: 'compact'}); }
    const hi = $('#hoverinfo'); if (hi) hi.classList.add('mvov-flex');
    MVUI.fx($('#statsbar')); MVUI.tableFilters(document);
    window.addEventListener('resize', () => { const m = $('#popm'); if (m) popClose(); });
  }, 0));
})();

/* ---------- İmleç tablosu dışa aktarılan görsele (PNG / SVG / panoya / rapor) ----------
   İmleçler paneli görünürken (küçültülmemişse) grafiğin altına aynı ölçümler tablo olarak eklenir. */
function cpanExportModel(P) {
  const pn = P._cpanel; if (!pn || pn.classList.contains('hidden') || CPAN.min || !P.cursors.length) return null;
  const st = P.cursorStats(), xn = P.opts.xName || 't', xu = xn === 't' ? ' s' : xn === 'f' ? ' Hz' : '', multi = st.rows.length > 1;
  const head = ['İmleç', 'İz', xn, 'y'].concat(multi ? [xn + '/' + xn + '₁'] : []);
  const rows = st.rows.map(r => [r.name + (r.snap ? (r.snap === 'peak' ? ' ▲' : ' ▼') : ''), r.label, fmtNum(r.x, 7), fmtNum(r.y, 6)].concat(multi ? [r.ratio != null ? fmtNum(r.ratio, 4) : ''] : []));
  const pairs = st.pairs.map(p => {
    const L = [['ΔX', fmtNum(p.dx, 6) + xu], ['ΔY', fmtNum(p.dy, 6)], ['1/ΔX', p.inv != null ? fmtNum(p.inv, 6) + (xn === 't' ? ' Hz' : '') : '—'], ['Eğim', p.slope != null ? fmtNum(p.slope, 6) : '—']];
    if (p.n) L.push(['Alan', fmtNum(p.area, 6)], ['Ortalama', fmtNum(p.mean, 6)], ['RMS', fmtNum(p.rms, 6)], ['Tepe-tepe', fmtNum(p.pp, 6)], ['Örnek', fmtCnt(p.n)]);
    return {k: `${P.cursorName(p.a)} → ${P.cursorName(p.b)}`, L};
  });
  return {head, rows, pairs, colors: P.cursors.map(c => c.tr.color)};
}
// ctx: CanvasRenderingContext2D ya da SvgCtx; (0,0) tablonun sol üstü; dönen: kullanılan yükseklik
function cpanDrawTable(ctx, W, T, m) {
  const pad = 10, rh = Math.round(16 * FZ.box / 11), F = fzBox(), FB = fzBox(true);
  ctx.save(); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.strokeStyle = T.grid; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(pad, .5); ctx.lineTo(W - pad, .5); ctx.stroke();
  let y = 6 + rh / 2; ctx.font = FB; ctx.fillStyle = T.fg; ctx.fillText('İmleçler', pad, y); y += rh + 2;
  // sütun genişlikleri
  const cw = m.head.map((hd, j) => { ctx.font = FB; let w = ctx.measureText(hd).width; ctx.font = F; for (const r of m.rows) w = Math.max(w, ctx.measureText(r[j]).width); return w + 16; });
  let x = pad + 12; ctx.font = FB; ctx.fillStyle = T.muted; m.head.forEach((hd, j) => { ctx.fillText(hd, x, y); x += cw[j]; }); y += rh;
  ctx.font = F;
  m.rows.forEach((r, i) => {
    ctx.fillStyle = m.colors[i] || T.fg; ctx.fillRect(pad, y - 4, 7, 7);   // iz rengi
    x = pad + 12; ctx.fillStyle = T.fg; r.forEach((v, j) => { ctx.fillText(v, x, y); x += cw[j]; }); y += rh;
  });
  // çift ölçümleri: satıra sığdığı kadar, sonra alt satır
  ctx.font = FB; const kw = Math.max(0, ...m.pairs.map(p => ctx.measureText(p.k).width));   // değerler aynı sütundan başlasın
  for (const p of m.pairs) {
    y += 3; ctx.font = FB; ctx.fillStyle = T.fg; ctx.fillText(p.k, pad, y); const x0 = pad + kw + 14; x = x0;
    ctx.font = F;
    for (const [k, v] of p.L) {
      const s = k + ' = ' + v, w = ctx.measureText(s).width + 16;
      if (x + w > W - pad && x > x0) { y += rh - 1; x = x0; }
      ctx.fillStyle = T.muted; ctx.fillText(k + ' =', x, y); ctx.fillStyle = T.fg; ctx.fillText(v, x + ctx.measureText(k + ' = ').width, y); x += w;
    }
    y += rh - 1;
  }
  ctx.restore(); return Math.ceil(y + 4);
}
(function () {
  const mctx = () => (cpanDrawTable._m = cpanDrawTable._m || document.createElement('canvas').getContext('2d'));
  const measure = (W, T, m) => { const g = mctx(); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); const r = cpanDrawTable(g, W, T, m); g.restore(); return r; };
  const oPNG = Plot.prototype.toPNG, oSVG = Plot.prototype.toSVG;
  Plot.prototype.toPNG = function (scale = 2, light = true) {
    const c = oPNG.call(this, scale, light), m = cpanExportModel(this); if (!m) return c;
    const T = light ? THEMES.light : curTheme(), W = this.W, H = this.H, th = measure(W, T, m);
    const o = document.createElement('canvas'); o.width = c.width; o.height = Math.round((H + th) * scale);
    const g = o.getContext('2d'); g.fillStyle = T.bg; g.fillRect(0, 0, o.width, o.height); g.drawImage(c, 0, 0);
    g.scale(scale, scale); g.translate(0, H); cpanDrawTable(g, W, T, m); return o;
  };
  Plot.prototype.toSVG = function (light = true) {
    const m = cpanExportModel(this); if (!m) return oSVG.call(this, light);
    const T = light ? THEMES.light : curTheme(), W = this.W, H = this.H, th = measure(W, T, m), c = new SvgCtx(W, H + th), keep = this.cursors;
    c.fillStyle = T.bg; c.fillRect(0, 0, W, H + th); this.render(c, W, H, T, true); this.cursors = keep;
    c.save(); c.translate(0, H); cpanDrawTable(c, W, T, m); c.restore(); return c.toString();
  };
})();
