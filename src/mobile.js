/* Telefon düzeni ve Android uygulaması.
   - Telefon düzeni (MOB.on): dokunmatik ve dar ekranda sol / sağ paneller çekmece olur, grafik tüm ekranı kaplar.
     Masaüstü düzeni ve ölçüleri değişmez (yalnız body.mob / html.touch altındaki stiller).
   - Android (window.MVAndroid): dosya kaydetme, klasör, “MATView ile aç” ve geri tuşu android/ klasöründeki kabukla konuşur.
     Kabuk, MATView.exe'nin sunduğu işlevlerin (mvFsInfo, mvSaveFile, mvPickFolder …) aynısını sağlar. */
const MOB = {on: false, mq: null, back: []};
function mobOn() { return MOB.on; }
function mobPanes() {   // PANES durumu → çekmeceler (aynı anda yalnız biri açık)
  const b = document.body, l = !PANES.hideL, r = !PANES.railR && !document.body.classList.contains('tlm-on');
  if (l && r) { if (b.classList.contains('mob-l')) PANES.hideL = true; else PANES.railR = true; return mobPanes(); }
  const app = $('#app'); app.classList.remove('hideL', 'hideR', 'railR'); app.style.removeProperty('--lw'); app.style.removeProperty('--rw');
  b.classList.toggle('mob-l', l); b.classList.toggle('mob-r', r); const m = $('#rmin'); if (m) m.hidden = false;
}
function mobClose() { if (!MOB.on) return false; const o = !PANES.hideL || !PANES.railR; PANES.hideL = true; PANES.railR = true; mobPanes(); return o; }
function mobSet(on) {
  if (on === MOB.on) return; MOB.on = on; document.body.classList.toggle('mob', on); $('#btnOut').toggleAttribute('data-ovkeep', on);
  if (on) { PANES.hideL = true; PANES.railR = true; mobPanes(); }
  else { document.body.classList.remove('mob-l', 'mob-r'); PANES.load(); PANES.apply(); }
  requestAnimationFrame(() => { for (const P of [S.plot, S.specPlot, S.xyPlot, S.specView]) if (P && P.resize) P.resize(); });
}
/* Geri tuşu / hareketi: en üstteki açık öğeyi kapatır. Dönüş false ise uygulama arkaya alınır. */
window.mvaBack = function () {
  const vis = q => { const e = $(q); return e && !e.classList.contains('hidden') ? e : null; };
  try { const w = TLM.ready && S.view === 'tlm' && TLM.win.document, m = w && [...w.querySelectorAll('.overlay:not(.hidden)')].pop(); if (m) { const c = m.querySelector('.panel-h button'); if (c) { c.click(); return true; } } } catch (_) {}
  if ($('#repPrev')) { $('#repPrev').remove(); return true; }
  if (vis('#ctxm')) { $('#ctxm').classList.add('hidden'); return true; }
  if ($('#popm')) { popClose(); return true; }
  if (vis('.ddm:not(.hidden)')) { document.querySelectorAll('.ddm').forEach(d => d.classList.add('hidden')); return true; }
  if (vis('.mvov-pop:not(.hidden)')) { document.querySelectorAll('.mvov-pop').forEach(d => d.classList.add('hidden')); return true; }
  if (vis('#modal')) { $('#mclose').click(); return true; }
  if (mobClose()) return true;
  if (S.view === 'time' && S.plot.sel) { S.plot.clearSelection(); return true; }
  { const P = curPlot(); if (['time', 'spec', 'xy'].includes(S.view) && P && P.axes.length && P.mode !== 'pan') { setMode('pan'); renderCursorPanel(P); return true; } }
  if (S.fullscreen && window.mvFullscreen) { S.fullscreen = false; window.mvFullscreen(false); return true; }
  if (S.view !== 'time' && S.files && S.files.length) { switchView('time'); return true; }
  return false;
};
window.addEventListener('DOMContentLoaded', () => {
  const top = $('#top'), brand = top.querySelector('.brand'), ic = d => { const s = document.createElement('span'); s.className = 'ico'; s.innerHTML = `<svg class="ic" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`; return s; };
  top.insertBefore(h('button', {id: 'mobL', class: 'mobb noic', 'aria-label': 'Kanallar ve dosyalar', onclick: () => togglePane('l')}, ic('M3 5h14M3 10h14M3 15h9')), brand);
  top.append(h('button', {id: 'mobR', class: 'mobb noic', 'aria-label': 'Araç paneli', onclick: () => togglePane('r')}, ic('M3 4h14v12H3zM12 4v12')));
  document.body.append(h('div', {id: 'mobScrim', onclick: () => mobClose()}));
  // çizime götüren işlemden sonra çekmece kapanır; + düğmeleri art arda kanal eklemek için açık bırakır
  $('#left').addEventListener('click', e => { if (MOB.on && e.target.closest('#btnStack,#btnOverlay')) setTimeout(() => S.selCh.size && mobClose(), 0); });
  $('#left').addEventListener('dblclick', e => { if (MOB.on && e.target.closest('.trow')) setTimeout(mobClose, 0); });
  const sw = switchView; switchView = function (v) { const r = sw(v); if (MOB.on) { mobClose(); const b = $('#viewtabs').querySelector('.on'); if (b) b.scrollIntoView({block: 'nearest', inline: 'center'}); } if (MVUI.coarse) mobNoKeys($('#v-' + v)); return r; };
  if (MVUI.coarse) {
    { const r = $('#right'); let q = 0; const go = () => { q = 0; mobNoKeys(r); }; new MutationObserver(() => { if (!q) q = requestAnimationFrame(go); }).observe(r, {childList: true, subtree: true}); go(); }
    $('#btnSelMore').onclick = e => { const c = chsFromSel()[0]; if (!c) return toast('Önce kanal seçin'); const r = e.currentTarget.getBoundingClientRect(); chMenu(c, r.left, r.top); };
    const wp = $('#welcome p.muted'); if (wp) wp.textContent = 'Başlamak için bir veri dosyası açın. Grafikte iki parmakla yakınlaştırın, çift dokunuşla sığdırın, basılı tutarak imleç koyun.';
    MOB.mq = matchMedia('(max-width:820px), (max-height:520px)'); mobSet(MOB.mq.matches); MOB.mq.addEventListener('change', () => mobSet(MOB.mq.matches));
    document.addEventListener('dragstart', e => { if (e.isTrusted) e.preventDefault(); }, true);   // basılı tutma sürüklemeyi değil sağ tık menüsünü açar
  }
  if (window.MVAndroid) androidInit();
});

/* ---------- işlem çubuğu (dokunmatik) ----------
   Klavye kısayollarının yerini tutar: o anki araca ya da seçime uygun işlemler grafiğin altında düğme olarak durur.
   Seçim → sil / geri getir / yakınlaş · imleç → ekle / sil / adlandır · yakınlaştır → uzaklaş / önceki · izleme → çizgileri kaldır */
function actItems() {
  if (!['time', 'spec', 'xy'].includes(S.view)) return null; const P = curPlot(); if (!P || !P.axes.length) return null;
  const fit = {t: 'Sığdır', ic: 'fit', fn: () => P.fitAll()}, done = {t: 'Bitti', ic: 'check', fn: () => setMode('pan')};
  if (P === S.plot && P.sel) {
    const s = P.sel, n = selCount(), nd = (s.delHits || []).reduce((a, x) => a + x.idx.length, 0), xs = s.type === 'box' ? [s.x0, s.x1] : (s.poly || []).map(q => q[0]);
    const it = [];
    if (n) it.push({t: 'Sil', ic: 'del', cls: 'danger', fn: deleteSelection});
    if (nd) it.push({t: 'Geri getir', ic: 'undo', fn: restoreSelection});
    if (xs.length > 1) it.push({t: 'Buraya yakınlaş', ic: 'zin', fn: () => { P.pushView(); P.setXlim(s.axes, Math.min(...xs), Math.max(...xs)); P.clearSelection(); P.onChange('view'); P.invalidate(); }});
    it.push({t: 'Seçimi kaldır', ic: 'close', fn: () => P.clearSelection()});
    return {txt: n || nd ? [n ? fmtCnt(n) + ' nokta seçili' : '', nd ? fmtCnt(nd) + ' silinmiş nokta' : ''].filter(Boolean).join(' · ') : 'Seçimde nokta yok', it};
  }
  if (P === S.plot && ['box', 'lasso'].includes(P.mode)) {
    const it = [{t: 'Kutu', ic: 'box', on: P.mode === 'box', fn: () => setMode('box')}, {t: 'Kement', ic: 'lasso', on: P.mode === 'lasso', fn: () => setMode('lasso')}];
    if (S.undo.length) it.push({t: 'Geri al', ic: 'undo', fn: undo}); if (S.redo.length) it.push({t: 'Yinele', ic: 'redo', fn: redo});
    it.push({t: 'Silinenler', ic: 'eye', on: !!P.showDel, fn: () => { toggleShowDel(); actBar(); }}, done);
    return {txt: P.mode === 'box' ? 'Seçmek için noktaların üzerinde kutu çizin' : 'Seçmek için noktaların çevresini çizin', it};
  }
  if (P.mode === 'cursor' || P.cursors.length) {
    const n = P.cursors.length, k = Math.max(0, Math.min(P.curSel | 0, n - 1)), it = [], upd = () => renderCursorPanel(P);
    if (n) it.push({t: 'İmleç ekle', ic: 'plus', on: !!P.addCur, fn: () => { P.addCur = !P.addCur; if (P.addCur && P.mode !== 'cursor') { setMode('cursor'); P.addCur = true; } actBar(); }});
    if (n) it.push({t: P.cursorName(k) + ' sil', ic: 'del', cls: 'danger', fn: () => { P.deleteCursor(k); upd(); }}, {t: 'Adlandır', ic: 'expr', fn: () => cpanRename(P, k)});
    if (n > 1) it.push({t: 'Araya yakınlaş', ic: 'zin', fn: () => { const x = P.cursors.map(c => c.x), a = Math.min(...x), b = Math.max(...x), m = (b - a) * .05; if (!(b > a)) return; P.pushView(); P.setXlim(P.cursors[0].axes, a - m, b + m); P.onChange('view'); P.invalidate(); }}, {t: 'Hepsini sil', ic: 'clear', fn: () => { P.cursors = []; P.invalidate(); P.onChange('cursor'); upd(); }});
    if (P.mode === 'cursor') it.push(done);
    return {txt: !n ? 'İmleç koymak için grafiğe dokunun' : P.addCur ? 'Yeni imleç için grafiğe dokunun' : n + ' imleç · taşımak için tutup sürükleyin', it};
  }
  if (P.mode === 'zoom') return {txt: 'Kutu çizin ya da dokunun: yakınlaşır', it: [{t: 'Yaklaş', ic: 'zin', fn: () => P.zoomIn()}, {t: 'Uzaklaş', ic: 'zout', fn: () => P.zoomOut()}, {t: 'Önceki', ic: 'back', fn: () => viewHist(-1)}, fit, done]};
  if (P.crosshair && P.pinSel) { const q = P.pinSel; return {txt: 'İzleme kutusu · taşımak için sürükleyin', it: [{t: 'Etiket yaz', ic: 'expr', fn: () => pinEdit(P)}, {t: 'Bu kutuyu sil', ic: 'del', cls: 'danger', fn: () => q.hp ? P.removeH(q.ax, q.hp) : P.hidePinBox(q.ax, q.xp)},
    ...(q.hp ? [] : [{t: 'Çizgiyi kaldır', ic: 'clear', fn: () => { P.removePin(q.xp); }}]), {t: 'Bitti', ic: 'check', fn: () => { P.pinSel = null; P.invalidate(); actBar(); }}]}; }
  if (P.crosshair) return {txt: 'İzleme: çizgi sabitlemek için grafiğe dokunun', it: [{t: 'Yön: ' + XH_DIR.find(q => q[0] === P.xhDir)[1], ic: 'xopt', fn: () => xhSet({dir: {v: 'h', h: 'b', b: 'v'}[P.xhDir]})}, ...(P.pinCount() ? [{t: P.xhPinLab ? 'Etiketleri gizle' : 'Etiketleri göster', ic: 'xhair', fn: () => xhSet({pin: !P.xhPinLab})}, {t: 'Çizgileri kaldır', ic: 'clear', fn: () => { pinsClear(P); actBar(); }}, ...(P.axes.some(a => (a.pins && a.pins.size) || (a.hpins || []).some(q => q.fx != null)) ? [{t: 'Kutuları sıfırla', ic: 'undo', fn: () => P.resetPinBoxes()}] : [])] : []), {t: 'İzlemeyi kapat', ic: 'xhair', fn: () => toggleCrosshair(false)}]};
  return null;
}
function actBar() {
  if (!MVUI.coarse || actBar._r) return;
  actBar._r = requestAnimationFrame(() => {
    actBar._r = 0; const el = $('#actbar'); if (!el || !S.plot || !S.specPlot) return; const a = actItems();
    el.classList.toggle('hidden', !a); const lift = () => document.documentElement.style.setProperty('--acth', a ? innerHeight - el.getBoundingClientRect().top + 'px' : '0px');   // bildirim çubuğun üstünde durur
    if (!a) { lift(); el._sig = ''; el.replaceChildren(); return; }
    el._it = a.it; const sig = a.txt + '|' + a.it.map(x => x.t + (x.on ? '*' : '')).join('|'); if (sig === el._sig) return;   // aynı düğmeler: yalnız işlevler yenilenir
    el._sig = sig; const old = el.querySelector('.abb'), sx = old ? old.scrollLeft : 0;
    const row = h('div', {class: 'abb'}, ...a.it.map((x, i) => h('button', {class: 'noic' + (x.cls ? ' ' + x.cls : '') + (x.on ? ' on' : ''), 'aria-pressed': x.on == null ? null : String(!!x.on), onclick: () => el._it[i].fn()}, actIcon(x.ic), x.t)));
    el.replaceChildren(h('div', {class: 'abt', 'aria-live': 'polite'}, a.txt), row); row.scrollLeft = sx; lift();
  });
}
function actIcon(n) { if (!ICON[n]) return icEl(n, 16); const s = document.createElement('span'); s.className = 'ico'; s.innerHTML = ICON[n]; return s; }
// düğme ve notlardaki klavye kısayolu ekleri dokunmatik ekranda gösterilmez
function mobNoKeys(root) { if (!root) return; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const t = w.currentNode, p = t.parentElement; if (p && p.closest('textarea,pre,.codehl,.codeout')) continue; const v = noKeys(t.nodeValue); if (v !== t.nodeValue) t.nodeValue = v; } }

/* ---------- Android kabuğu ---------- */
const AND = {info: null, seq: 0, wait: new Map(), dir: null};
const andReq = async (op, p, o) => { const r = await fetch(`/${op}?t=${AND.info.token}&p=${encodeURIComponent(p)}${o && o.a ? '&a=1' : ''}`, {method: o && o.body ? 'PUT' : o && o.get ? 'GET' : 'POST', body: o && o.body}); if (!r.ok) throw new Error(await r.text()); return r; };
// klasör tutamacı: tarayıcının FileSystemDirectoryHandle arayüzünün kullanılan bölümü (Klasör paneli, betiklerin dosya yazması)
class AndFile {
  constructor(p, st) { this.kind = 'file'; this.path = p; this.name = p.split('/').pop(); if (st) this.mvStat = {size: st.size, mtime: st.mtime}; }
  async getFile() { return new File([await (await andReq('read', this.path, {get: true})).blob()], this.name, {lastModified: this.mvStat ? this.mvStat.mtime : Date.now()}); }
  async createWritable() { const p = this.path; let first = true; return {write: async d => { const b = d instanceof Blob ? d : new Blob([d]); for (let o = 0; o < b.size || first; o += 16 << 20) { await andReq('write', p, {body: b.slice(o, o + (16 << 20)), a: !first}); first = false; } }, close: async () => { if (first) await andReq('write', p, {body: new Blob([])}); await andReq('close', p); }, abort: () => andReq('remove', p)}; }
}
class AndDir {
  constructor(p) { this.kind = 'directory'; this.path = p; this.name = p.split('/').pop(); }
  async *entries() { for (const x of await (await andReq('list', this.path, {get: true})).json()) yield [x.name, x.dir ? new AndDir(this.path + '/' + x.name) : new AndFile(this.path + '/' + x.name, x)]; }
  async *values() { for await (const [, v] of this.entries()) yield v; }
  async _has(p) { return (await (await andReq('exists', p, {get: true})).text()) === '1'; }
  async getDirectoryHandle(n, o) { const p = this.path + '/' + n; if (o && o.create) await andReq('mkdir', p); else if (!(await this._has(p))) throw new DOMException('Klasör yok: ' + n, 'NotFoundError'); return new AndDir(p); }
  async getFileHandle(n, o) { const p = this.path + '/' + n; if (!(o && o.create) && !(await this._has(p))) throw new DOMException('Dosya yok: ' + n, 'NotFoundError'); return new AndFile(p); }
  async removeEntry(n) { await andReq('remove', this.path + '/' + n); }
  async isSameEntry(o) { return !!o && o.path === this.path; }
  async queryPermission() { return this.path.split('/').length < 2 || window.MVAndroid.allowDir(this.path) || AND.sub(this.path) ? 'granted' : 'prompt'; }
  async requestPermission() { return this.queryPermission(); }
}
AND.sub = p => { while ((p = p.slice(0, p.lastIndexOf('/')))) if (MVAndroid.allowDir(p)) return true; return false; };
function androidInit() {
  const A = window.MVAndroid; AND.info = JSON.parse(A.info()); document.body.classList.add('android');
  const pick = f => new Promise(r => { const id = ++AND.seq; AND.wait.set(id, r); f(id); });
  window.mvaDone = (id, p) => { const r = AND.wait.get(id); AND.wait.delete(id); if (r) r(p || ''); };
  window.mvFsInfo = async () => AND.info; window.mvLiveInfo = async () => AND.info;
  window.mvSaveFile = name => pick(id => A.pickSave(id, name)); window.mvPickFolder = () => pick(id => A.pickDir(id));
  window.mvAllowDir = async p => A.allowDir(p); window.mvOpenFolder = async p => A.openFolder(p);
  window.mvFullscreen = async on => { A.fullscreen(!!on); return !!on; };
  window.showDirectoryPicker = async () => { const p = await window.mvPickFolder(); if (!p) throw new DOMException('İptal edildi', 'AbortError'); return new AndDir(p); };
  try { Object.defineProperty(navigator.clipboard, 'writeText', {value: async t => A.copy(String(t)), configurable: true}); } catch (_) {}
  // <a download> bağlantıları (ana sayfa ve telemetri modülü): WebView indirmez, kaydetme penceresi açılır
  const dl = (doc, w) => doc.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[download]'); if (!a || !/^(blob|data):/.test(a.href)) return; e.preventDefault(); w.fetch(a.href).then(r => r.blob()).then(b => saveBlob(b, a.download || 'dosya')).catch(x => toast('Kaydedilemedi: ' + (x.message || x), 7000)); }, true);
  dl(document, window);
  const rdy = window.MATViewTLM.ready; window.MATViewTLM.ready = function (w) { dl(w.document, w); try { Object.defineProperty(w.navigator.clipboard, 'writeText', {value: async t => A.copy(String(t)), configurable: true}); } catch (_) {} return rdy.call(this, w); };
  // uzun işlemde ekran kapanmaz (kapanırsa Android işlemi durdurabilir)
  let awake = null; const wake = () => { const on = !$('#busy').classList.contains('hidden') || S.view === 'tlm'; if (on !== awake) A.awake(awake = on); };
  new MutationObserver(wake).observe($('#busy'), {attributes: true}); new MutationObserver(wake).observe(document.body, {attributes: true, attributeFilter: ['class']});
  const bars = () => { const c = getComputedStyle(document.documentElement).getPropertyValue('--panel').trim(); A.bars(c, document.documentElement.dataset.theme !== 'dark'); };
  new MutationObserver(bars).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']}); bars();
  // “MATView ile aç” / paylaş ile gelen dosyalar
  window.mvaShared = async () => {
    if (AND.taking) return; const list = JSON.parse(A.shared()); if (!list.length) return; AND.taking = true; let fs;
    try {
      fs = await busy('Dosya alınıyor…', async prog => { const out = []; for (const x of list) { prog(out.length / list.length); const r = await fetch(`/shared?t=${AND.info.token}&i=${x.i}`); if (!r.ok) throw new Error(x.name + ' okunamadı: ' + (await r.text())); const L = +r.headers.get('Content-Length') || +x.size || 0, rd = L > 4e6 && r.body ? r.body.getReader() : null, cs = []; if (rd) { let n = 0; for (;;) { const {done, value} = await rd.read(); if (done) break; cs.push(value); n += value.length; prog((out.length + Math.min(1, n / L)) / list.length); } } out.push(new File(rd ? cs : [await r.blob()], x.name)); } return out; });
    } finally { for (const x of list) A.sharedDone(x.i); AND.taking = false; }   // önce okunur, sonra listeden düşülür
    if (fs && fs.length) await openFiles(fs); window.mvaShared();
  };
  setTimeout(window.mvaShared, 0);
}
