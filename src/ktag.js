/* Parametre etiketleri (tür): Sıcaklık, Titreşim, Konum/Açı … normalde addan / birimden çıkarılır (kindOf, guessKind, tdmsKind).
   Kullanıcı kuralları bunun önüne geçer: ad kalıbı → etiket. Kendi etiketleri de (ad + renk) tanımlanabilir. Bu bilgisayarda saklanır.
   Channel.kind bir erişimcidir: otomatik tür _k0'da durur, kural varsa o döner; kural ya da ad değişince kendiliğinden yenilenir. */
const KTAG = {v: 1, rules: [], own: []};
const KT_MODES = [['word', 'kelime olarak'], ['start', 'ile başlayan'], ['has', 'içinde geçen'], ['exact', 'tam ad'], ['re', 'düzenli ifade']];
const ktFold = s => String(s || '').replace(/[İIı]/g, 'i').toLowerCase();
function ktRe(p, m) {
  if (m === 're') return new RegExp(p, 'iu');
  const L = p.split(',').map(s => ktFold(s.trim())).filter(Boolean); if (!L.length) return null;
  const P = '(?:' + L.map(s => s.replace(/[.+^${}()|[\]\\\/]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')).join('|') + ')';
  return new RegExp(m === 'exact' ? '^' + P + '$' : m === 'start' ? '^' + P : m === 'has' ? P : '(?:^|[^\\p{L}\\p{N}])' + P + '\\d*(?![\\p{L}\\p{N}])', 'u');
}
function ktCompile(rules) { return rules.map(r => { let re = null, err = ''; try { re = ktRe(r.p, r.m); } catch (_) { err = 'düzenli ifade hatalı'; } return {k: r.k, m: r.m, re, err}; }); }
function ktMatch(C, name, rest) {
  if (!C.length) return -1; const R = rest || name || '', nm = name || R, raw = [R, nm, R.split(/[\/.]/).pop()], f = raw.map(ktFold);
  for (let i = 0; i < C.length; i++) { const r = C[i]; if (!r.re) continue; const L = r.m === 're' ? raw : f; if (r.re.test(L[0]) || r.re.test(L[2]) || (r.m !== 'start' && r.re.test(L[1]))) return i; }
  return -1;
}
function ktOwn(list) {
  for (const k of Object.keys(KIND)) if (KIND[k].user) delete KIND[k];
  for (const o of list) KIND[o.id] = {name: o.name, ylabel: o.name, color: o.color, ic: 'tag', user: true};
}
function ktSet(rules, own, save) {
  KTAG.rules = rules; KTAG.own = own; KTAG.c = ktCompile(rules); KTAG.v++; ktOwn(own);
  if (save) try { localStorage.setItem('mv.tags', JSON.stringify({rules, own})); } catch (_) {}
}
function ktClean(o) {   // saklanan / içe aktarılan ayarın denetimi
  const col = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#5b7c99', own = (Array.isArray(o && o.own) ? o.own : []).filter(x => x && /^u_\w+$/.test(x.id) && String(x.name || '').trim()).map(x => ({id: x.id, name: String(x.name).trim().slice(0, 40), color: col(x.color)}));
  const ok = new Set(Object.keys(KIND).filter(k => !KIND[k].user).concat(own.map(x => x.id)));
  return {own, rules: (Array.isArray(o && o.rules) ? o.rules : []).filter(r => r && String(r.p || '').trim() && ok.has(r.k)).map(r => ({p: String(r.p).trim(), m: KT_MODES.some(q => q[0] === r.m) ? r.m : 'word', k: r.k}))};
}
Object.defineProperty(Channel.prototype, 'kind', {
  get() {
    if (this._kv !== KTAG.v || this._kn !== this.name) { this._kv = KTAG.v; this._kn = this.name; const i = this._k0 === 'spec' ? -1 : ktMatch(KTAG.c, this.name, this.rest); this._kt = i >= 0 ? KTAG.c[i].k : null; }
    const k = this._kt || this._k0; return KIND[k] ? k : 'other';
  },
  set(v) { this._k0 = v; }, configurable: true
});
{ let o = null; try { o = JSON.parse(localStorage.getItem('mv.tags') || 'null'); } catch (_) {} const c = ktClean(o); ktSet(c.rules, c.own); }

// kuralları uygular: ağaç, simgeler, süzgeçler, Y ekseni adları (elle yazılmamışsa), lejant, bilgi paneli
function ktApply(rules, own) {
  const auto = ax => { const t = {traces: ax.traces}; axisLabelFor(t); return [t.ylabel, t.ylabel2]; }, was = S.plot.axes.map(ax => [ax, auto(ax)]);
  ktSet(rules, own, true);
  for (const [ax, [a, b]] of was) { const n = auto(ax); if ((ax.ylabel || '') === a) ax.ylabel = n[0]; if ((ax.ylabel2 || '') === b) ax.ylabel2 = n[1]; }
  for (const k of [...S.kinds]) if (!KIND[k]) S.kinds.delete(k);
  renderChips(); renderTree(); refreshAll(); for (const P of [S.plot, S.specPlot]) if (P) { if (P._ov) P._ov._sig = ''; P.invalidate(); }
}
const ktKinds = own => Object.keys(KIND).filter(k => !KIND[k].user && !['spec', 'feat', 'calc'].includes(k)).map(k => [k, KIND[k].name]).concat(own.map(o => [o.id, o.name || '(adsız)']));
const ktChs = () => allFiles().flatMap(f => f.channels).filter(c => c._k0 !== 'spec');

/* ---- Ayarlar ▸ Parametre etiketleri ---- */
function tagDlg() {
  let R = KTAG.rules.map(r => ({...r})), O = KTAG.own.map(o => ({...o})); const chs = ktChs(), bR = h('div', {class: 'ktR'}), bO = h('div', {class: 'ktO'}); let outs = [], t = 0;
  const count = () => {
    const C = ktCompile(R), hit = R.map(() => []); for (const c of chs) { const i = ktMatch(C, c.name, c.rest); if (i >= 0) hit[i].push(chDisplayName(c)); }
    outs.forEach((el, i) => { const L = hit[i], bad = C[i].err || (!R[i].p.trim() ? 'ad kalıbı yazın' : ''); el.textContent = bad ? '⚠ ' + bad : L.length ? `${L.length} parametre: ${[...new Set(L)].slice(0, 4).join(', ')}${L.length > 4 ? ' …' : ''}` : chs.length ? 'açık dosyalarda eşleşen yok' : ''; el.style.color = bad ? 'var(--danger)' : ''; });
  };
  const later = () => { clearTimeout(t); t = setTimeout(count, 120); };
  const sel = (L, v, fn, title) => h('select', {title, 'aria-label': title, onchange: e => { fn(e.target.value); later(); }}, L.map(([k, n]) => h('option', {value: k, selected: k === v}, n)));
  const draw = foc => {
    outs = []; bR.replaceChildren(...R.map((r, i) => { const o = h('div', {class: 'note ktN'}); outs.push(o);
      return h('div', {class: 'ktRow'}, h('input', {type: 'text', value: r.p, placeholder: 'ör. alpha, beta', spellcheck: 'false', 'aria-label': 'Ad kalıbı', oninput: e => { r.p = e.target.value; later(); }}), sel(KT_MODES, r.m, v => { r.m = v; }, 'Nasıl eşleşsin'), h('span', {class: 'ktA'}, '→'), sel(ktKinds(O), r.k, v => { r.k = v; }, 'Etiket'),
        h('button', {class: 'noic', title: 'Yukarı al (üstteki kural önceliklidir)', disabled: !i, onclick: () => { R.splice(i - 1, 0, R.splice(i, 1)[0]); draw(); }}, '↑'), h('button', {class: 'noic', title: 'Kuralı sil', onclick: () => { R.splice(i, 1); draw(); }}, '×'), o); }),
      ...(R.length ? [] : [h('div', {class: 'note'}, 'Henüz kural yok: etiketler addan ve birimden otomatik veriliyor.')]));
    bO.replaceChildren(...O.map((o, i) => h('div', {class: 'ktRow'}, h('input', {type: 'color', value: o.color, 'aria-label': 'Renk', oninput: e => { o.color = e.target.value; }}), h('input', {type: 'text', value: o.name, placeholder: 'ör. Nem, Tork, Hücum açısı', 'aria-label': 'Etiket adı', oninput: e => { o.name = e.target.value; }, onchange: () => draw()}),
      h('button', {class: 'noic', title: 'Etiketi sil', onclick: () => { O.splice(i, 1); R = R.filter(r => r.k !== o.id); draw(); }}, '×'))));
    count(); if (foc) { const L = (foc === 'r' ? bR : bO).querySelectorAll('input[type=text]'); if (L.length) L[L.length - 1].focus(); }
  };
  const file = h('input', {type: 'file', accept: '.json', class: 'hidden', onchange: async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const c = ktClean(JSON.parse(await f.text())); if (!c.rules.length && !c.own.length) throw 0; for (const o of c.own) if (!O.some(x => x.id === o.id)) O.push(o); for (const r of c.rules) if (!R.some(x => x.p === r.p && x.m === r.m)) R.push(r); draw(); } catch (_) { toast('Dosyada etiket kuralı bulunamadı'); } }});
  const pack = () => { for (const o of O) o.name = o.name.trim(); if (O.some(o => !o.name)) { toast('Adı boş etiket var'); return null; } const C = ktCompile(R.filter(r => r.p.trim())); if (C.some(c => c.err)) { toast('Düzenli ifadesi hatalı kural var'); return null; } return ktClean({rules: R, own: O}); };
  modal('Parametre etiketleri', h('div', null,
    h('div', {class: 'note'}, 'Adı kalıba uyan parametreye seçtiğiniz etiket verilir; uymayanlar otomatik tanınmaya devam eder. Virgülle birden çok ad yazılabilir, * herhangi bir metindir. Birden çok kural uyarsa üstteki geçerlidir. “Kelime olarak”: alpha → alpha, KANAT_alpha, alpha_2, alpha3 (alphabet değil).'),
    bR, h('div', {class: 'btns'}, btn('Kural ekle', () => { R.push({p: '', m: 'word', k: 'pos'}); draw('r'); })),
    h('h4', null, 'Kendi etiketlerim'), h('div', {class: 'note'}, 'Hazır etiketlerde olmayan türler için. Eklediğiniz etiket yukarıdaki listelerde ve soldaki süzgeçlerde görünür.'), bO,
    h('div', {class: 'btns'}, btn('Etiket ekle', () => { O.push({id: 'u_' + Date.now().toString(36) + O.length, name: '', color: '#2e7d6b'}); draw('o'); }), btn('Dosyaya aktar', () => { const c = pack(); if (c) saveBlob(new Blob([JSON.stringify({app: 'MATView', tags: 1, ...c}, null, 1)], {type: 'application/json'}), 'matview_etiketler.json'); }), btn('Dosyadan al', () => file.click())), file),
  [{t: 'Kaydet', primary: true, fn: () => { const c = pack(); if (!c) return false; ktApply(c.rules, c.own); toast(c.rules.length ? `Etiket kuralları kaydedildi (${c.rules.length} kural)` : 'Etiketler otomatik'); }}, {t: 'Vazgeç'}]);
  draw();
}
// ağaçta sağ tık: seçili parametrelere doğrudan etiket ("tam ad" kuralı olarak saklanır; aynı adlı parametre her dosyada tanınır)
function tagQuick(chs) {
  const same = new Set(chs.map(c => c.kind)).size === 1 ? chs[0].kind : '', nm = [...new Set(chs.map(c => chDisplayName(c)))], s = h('select', {'aria-label': 'Etiket'}, [['', 'Otomatik (addan / birimden)'], ...ktKinds(KTAG.own)].map(([k, n]) => h('option', {value: k, selected: k === same}, n)));
  modal('Etiketi değiştir', h('div', null, h('div', {class: 'note'}, nm.length > 1 ? `${nm.length} parametre: ${nm.slice(0, 4).join(', ')}${nm.length > 4 ? ' …' : ''}` : nm[0]), fr('Etiket', s), h('div', {class: 'btns'}, btn('Tüm kurallar…', () => { setTimeout(tagDlg, 0); }))),
    [{t: 'Uygula', primary: true, fn: () => {
      const F = new Set(nm.map(ktFold)), rules = KTAG.rules.map(r => r.m !== 'exact' ? r : {...r, p: r.p.split(',').map(x => x.trim()).filter(x => x && !F.has(ktFold(x))).join(', ')}).filter(r => r.p), old = KTAG.rules;
      if (s.value) { const e = rules.find(r => r.m === 'exact' && r.k === s.value); if (e) { e.p += ', ' + nm.join(', '); rules.splice(rules.indexOf(e), 1); rules.unshift(e); } else rules.unshift({p: nm.join(', '), m: 'exact', k: s.value}); }
      ktApply(rules, KTAG.own); toast(s.value ? `${nm.length > 1 ? nm.length + ' parametrenin' : nm[0] + ':'} etiketi ${KIND[s.value].name}` : 'Etiket otomatik', 6000, {t: 'Geri al', fn: () => ktApply(old, KTAG.own)});
    }}, {t: 'Vazgeç'}]);
}
