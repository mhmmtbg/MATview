/* Referans aralığı (telemetri şablonunda Ref Min / Ref Max): kanalda c.ref = [min, max] (tanımsız taraf ±∞), c.oorN = aralık dışı örnek sayısı.
   Kaynaklar: çözücü oturumu (tlm.js) ve çözücünün yazdığı .mat dosyaları (<ad>_ref alanı). Grafikte kesikli sınır çizgileri ve kırmızı
   işaretler (plot.js drawRefMarks), ağaçta ⚠, Kalite denetiminde "referans dışı". */
function refTxt(ref) { if (!ref) return ''; const f = v => isFinite(v) ? fmtNum(v, 6) : (v < 0 ? '−∞' : '+∞'); return f(ref[0]) + ' … ' + f(ref[1]); }
// .mat'te <ad>_ref (1×2) alanı olan kanallara referansı bağla; <ad>_ref / <ad>_aralikDisi yardımcı kanallar olarak işaretlenir
async function refFromMat(f) {
  if (!f || !f.channels) return 0; const by = new Map(f.channels.map(c => [c.name, c])); let n = 0;
  for (const c of f.channels) {
    const m = /^(.*)_ref$/.exec(c.name); if (!m || c.n > 2) continue; const base = by.get(m[1]); if (!base) continue;
    try { await ensureLoaded(c); const d = c.data; if (!d || d.length !== 2) continue; base.ref = [isNaN(d[0]) ? -Infinity : d[0], isNaN(d[1]) ? Infinity : d[1]]; c.refAux = true; n++;
      // <ad>_aralikDisi: K×2 [ilk son] satır kesimleri (2.88+), eski dosyalarda K×1 satır listesi; MATView'de tek ya da sütun başına kanal olabilir
      const ixs = f.channels.filter(x => x.name === m[1] + '_aralikDisi' || /^[[(/_]/.test(x.name.slice(m[1].length + 11)) && x.name.startsWith(m[1] + '_aralikDisi'));
      let k = 0;
      if (ixs.length === 2) { await ensureLoaded(ixs[0]); await ensureLoaded(ixs[1]); const a = ixs[0].data, e = ixs[1].data; for (let i = 0; i < Math.min(a.length, e.length); i++) k += e[i] - a[i] + 1; }
      else if (ixs.length === 1) { const ix = ixs[0]; await ensureLoaded(ix); const d = ix.data; if (ix.cols === 2 || (ix.mshape && ix.mshape[1] === 2)) { const K = d.length / 2; for (let i = 0; i < K; i++) k += d[K + i] - d[i] + 1; } else k = d.length; }
      ixs.forEach(x => { x.refAux = true; }); base.oorN = k; } catch (_) {}
  }
  if (n) renderTree();
  return n;
}
// çözülen oturum(lar) / .mat açılınca: referansı olan ve aralık dışına çıkan parametre özeti (yoksa null)
function refSummary(files) {
  const chs = files.flatMap(f => (f && f.channels || []).filter(c => c.ref)); if (!chs.length) return null;
  const bad = chs.filter(c => c.oorN > 0).length;
  return {chs, bad, text: bad ? `⚠ ${bad} parametrede referans aralığı dışı değer (${chs.length} parametre denetlendi)` : `referans aralığı: ${chs.length} parametre, hepsi aralık içinde`};
}
function refSummaryToast(files) { const rs = refSummary(files); if (!rs) return; toast(rs.text.replace(/^r/, 'R'), rs.bad ? 12000 : 6000, rs.bad ? {t: 'Listele', fn: () => refListDlg(rs.chs)} : null); }
function refListDlg(chs) {
  chs = (chs || allFiles().flatMap(f => f.channels.filter(c => c.ref))).slice().sort((a, b) => (b.oorN || 0) - (a.oorN || 0));
  if (!chs.length) return toast('Referans aralığı tanımlı kanal yok');
  const rows = chs.map(c => h('tr', {class: c.oorN > 0 ? 'q2' : ''},
    h('td', null, h('a', {href: '#', onclick: e => { e.preventDefault(); addToNewAxes([c], true); $('#mclose').click(); }}, c.name)),
    h('td', null, refTxt(c.ref)), h('td', {style: 'text-align:right'}, c.oorN == null ? '—' : fmtCnt(c.oorN)), h('td', {style: 'text-align:right'}, c.oorN && c.n ? (100 * c.oorN / c.n).toFixed(c.oorN * 1000 < c.n ? 3 : 1) + ' %' : '')));
  modal('Referans aralığı denetimi', h('div', null, h('div', {class: 'note'}, 'Şablondaki Ref Min / Ref Max sütunlarından. Ada tıklayınca kanal çizilir; grafikte sınırlar kesikli kırmızı çizgi, aralık dışı örnekler kırmızı nokta olarak görünür.'),
    h('div', {style: 'max-height:420px;overflow:auto'}, h('table', {class: 'tbl'}, h('thead', null, h('tr', null, h('th', null, 'Kanal'), h('th', null, 'Referans'), h('th', null, 'Aralık dışı'), h('th', null, 'Oran'))), h('tbody', null, ...rows)))), [{t: 'Kapat', primary: true}]);
}
