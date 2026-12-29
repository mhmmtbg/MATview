/* Kanal (parametre) adlarını değiştirme: tek kanal (sağ tık / F2) ve toplu bul–değiştir (baştaki / sondaki / her yerdeki ifade, düzenli ifade).
   Yalnız ağaçta görünen ad (c.rest) değişir; grup / cihaz öneki ("SİSTEM/…") korunur. Ad her yerde güncellenir: ağaç, lejant, iz etiketleri
   (zaman / spektrum / XY), sık kullanılanlar, imleç tablosu, dışa aktarma. Oturum kaydı ilk adları da saklar → oturum yeniden açılınca
   adlar yine uygulanır. Geri alma: bildirimdeki “Geri al”. */
function chDisplayName(c) { return c.rest != null ? c.rest : c.name; }
function chRenamePlan(c, newRest) {
  const oldRest = chDisplayName(c), name = c.name, pre = name.endsWith(oldRest) ? name.slice(0, name.length - oldRest.length) : '';
  return {c, oldRest, newRest, oldName: name, newName: pre + newRest};
}
// plan listesi: [{c, newRest}] → çakışma / boş ad denetimi
function chRenameCheck(plans) {
  const bad = [], byFile = new Map();
  for (const p of plans) { if (!p.newRest.trim()) bad.push({p, why: 'boş ad'}); }
  const moving = new Set(plans.map(p => p.c.uid));
  for (const p of plans) { const f = p.c.file || {id: '-'}; if (!byFile.has(f)) byFile.set(f, new Map((f.channels || []).filter(x => !moving.has(x.uid)).map(x => [x.name, x]))); }
  for (const p of plans) { const m = byFile.get(p.c.file || {id: '-'}); if (!m) continue; if (m.has(p.newName)) bad.push({p, why: 'aynı dosyada bu adda kanal var'}); else m.set(p.newName, p.c); }
  return bad;
}
function chRenameApply(plans, quiet) {
  plans = plans.filter(p => p.newName !== p.oldName); if (!plans.length) return 0;
  const bad = chRenameCheck(plans); if (bad.length) { toast(`${bad.length} adda sorun (${bad[0].p.oldRest}: ${bad[0].why}); hiçbir ad değiştirilmedi`, 7000); return 0; }
  const plots = [S.plot, S.specPlot, S.xyPlot].filter(Boolean), lab = new Map();
  for (const p of plans) {
    const c = p.c, oldFav = typeof favKey === 'function' ? favKey(c) : null, wasFav = oldFav && S.fav && S.fav.has(oldFav);
    if (c.origName == null) c.origName = p.oldName;
    lab.set(c.label || p.oldName, p.newName); lab.set(p.oldName, p.newName);
    c.name = p.newName; c.rest = p.newRest; c.label = p.newName;   // base / comp / dev değişmez: ağaçtaki yeri korunur
    if (c.file) { if (!c.file.renames) c.file.renames = new Map(); if (c.origName === p.newName) c.file.renames.delete(c.origName); else c.file.renames.set(c.origName, p.newName); }
    if (wasFav) { S.fav.delete(oldFav); S.fav.add(favKey(c)); }
  }
  if (S.fav) try { localStorage.setItem('mv.fav', JSON.stringify([...S.fav].slice(-5000))); } catch (_) {}
  // izler: zaman izleri kanala bağlı; spektrum / XY izleri adın kopyasını taşır
  const ids = new Set(plans.map(p => p.c.uid));
  for (const P of plots) { for (const ax of P.axes) for (const t of ax.traces) { if (t.ch && ids.has(t.ch.uid)) t.label = t.ch.name; else if (t.srcTr) { if (t.srcTr.ch && ids.has(t.srcTr.ch.uid)) t.label = t.srcTr.ch.name + (t.sfx || ''); } else if (!t.ch && lab.has(t.label)) t.label = lab.get(t.label); } if (P._ov) P._ov._sig = ''; P.invalidate && P.invalidate(); }
  for (const ax of S.plot.axes) tagDupLabels(ax); if (S.specView && lab.has(S.specView.chName)) S.specView.chName = lab.get(S.specView.chName);
  if (typeof logOp === 'function') logOp('rename', {n: plans.length, ornek: plans.slice(0, 3).map(p => p.oldRest + ' → ' + p.newRest).join(', ')});
  renderTree(); if (typeof refreshAll === 'function') refreshAll(); if (typeof renderCursorPanel === 'function') try { renderCursorPanel(); } catch (_) {}
  if (!quiet) {
    if (plans.length === 1) treeReveal(plans[0].c); const c0 = plans[0].c, yer = c0.derived ? ' (Türetilmiş kanallar)' : c0.file ? ` (${fileShort(c0.file)} ▸ ${c0.dev})` : '';
    const undo = plans.map(p => chRenamePlan(p.c, p.oldRest));
    toast(plans.length === 1 ? `Ad değişti: ${plans[0].oldRest} → ${plans[0].newRest}${yer}` : `${plans.length} kanalın adı değişti`, 8000, {t: 'Geri al', fn: () => chRenameApply(undo, true) && toast('Adlar geri alındı')});
  }
  return plans.length;
}
// tek kanal
function chRenameDlg(c) {
  const cur = chDisplayName(c), inp = h('input', {type: 'text', value: cur, style: 'width:100%', spellcheck: 'false'}), msg = h('div', {class: 'note'});
  const pre = c.name.endsWith(cur) ? c.name.slice(0, c.name.length - cur.length) : '';
  const chk = () => { const v = inp.value; const b = v === cur ? [] : chRenameCheck([chRenamePlan(c, v)]); msg.textContent = b.length ? '⚠ ' + b[0].why : (pre ? 'Tam ad: ' + pre + v : ''); msg.style.color = b.length ? 'var(--danger)' : ''; return !b.length; };
  inp.addEventListener('input', chk); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#mfoot .primary').click(); } });
  modal('Kanalı yeniden adlandır', h('div', null, h('div', {class: 'note', style: 'margin-bottom:6px'}, (c.file ? fileShort(c.file) + ' · ' : '') + (c.origName && c.origName !== c.name ? 'ilk ad: ' + c.origName : 'ad: ' + c.name)), inp, msg,
    h('div', {class: 'note', style: 'margin-top:8px'}, 'Birden çok kanalda aynı ifadeyi değiştirmek için: sağ tık ▸ “Adlarda bul / değiştir…”.')),
    [{t: 'Vazgeç'}, {t: 'Yeniden adlandır', primary: true, fn: () => { if (inp.value === cur) return; if (!chk()) return false; chRenameApply([chRenamePlan(c, inp.value)]); }}]);
  setTimeout(() => { inp.focus(); inp.select(); }, 30);
}
// toplu bul / değiştir
function chReplaceDlg(scopeChs, scopeName) {
  const files = allFiles();
  const scopes = [];
  if (scopeChs && scopeChs.length) scopes.push(['given', scopeName || ('seçili ' + scopeChs.length + ' kanal')]);
  const selc = typeof chsFromSel === 'function' ? chsFromSel() : []; if (selc.length > 1 && !(scopeChs && scopeChs.length)) scopes.push(['sel', 'seçili ' + selc.length + ' kanal']);
  scopes.push(['all', 'tüm dosyalar (' + files.reduce((a, f) => a + f.channels.length, 0) + ' kanal)']); for (const f of files) scopes.push(['f:' + f.id, fileShort(f) + ' (' + f.channels.length + ')']);
  let last = {}; try { last = JSON.parse(localStorage.getItem('mv.ren') || '{}'); } catch (_) {}
  const q = h('input', {type: 'text', value: last.q || '', placeholder: 'ör. harmonic_frequency_for_', spellcheck: 'false', style: 'width:100%'});
  const r = h('input', {type: 'text', value: last.r || '', placeholder: '(boş: ifadeyi sil)', spellcheck: 'false', style: 'width:100%'});
  const mode = h('select', null, ...[['start', 'Adın başında'], ['end', 'Adın sonunda'], ['any', 'Her yerde (tümü)'], ['re', 'Düzenli ifade (regex)']].map(([v, t]) => h('option', {value: v, selected: (last.m || 'start') === v}, t)));
  const cs = h('input', {type: 'checkbox', checked: !!last.cs}), sc = h('select', null, ...scopes.map(([v, t], i) => h('option', {value: v, selected: i === 0}, t)));
  const info = h('div', {class: 'note', style: 'margin:6px 0'}), tbl = h('div', {style: 'max-height:300px;overflow:auto;border:1px solid var(--border);font:12px ui-monospace,monospace'});
  const pool = () => { const v = sc.value; return v === 'given' ? scopeChs : v === 'sel' ? selc : v === 'all' ? files.flatMap(f => f.channels) : (files.find(f => 'f:' + f.id === v) || {channels: []}).channels; };
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const build = () => {
    const Q = q.value, R = r.value, m = mode.value, fl = cs.checked ? '' : 'i'; let rx = null, err = '';
    if (!Q) return {plans: [], err: 'Aranacak ifadeyi yazın'};
    try { rx = m === 're' ? new RegExp(Q, 'g' + fl) : m === 'start' ? new RegExp('^' + esc(Q), fl) : m === 'end' ? new RegExp(esc(Q) + '$', fl) : new RegExp(esc(Q), 'g' + fl); } catch (e) { return {plans: [], err: 'Düzenli ifade hatalı: ' + e.message}; }
    const plans = []; for (const c of pool()) { const o = chDisplayName(c); rx.lastIndex = 0; if (!rx.test(o)) continue; rx.lastIndex = 0; const n = o.replace(rx, m === 're' ? R : () => R); if (n !== o) plans.push(chRenamePlan(c, n)); }
    return {plans, err};
  };
  const upd = () => {
    const {plans, err} = build(), bad = chRenameCheck(plans), bm = new Map(bad.map(b => [b.p, b.why]));
    info.textContent = err || (plans.length ? `${plans.length} kanalın adı değişecek` + (bad.length ? ` · ⚠ ${bad.length} adda sorun (kırmızı) — düzeltilmeden uygulanmaz` : '') : 'Eşleşen ad yok');
    info.style.color = bad.length || err ? 'var(--danger)' : '';
    tbl.replaceChildren(...plans.slice(0, 400).map(p => h('div', {style: 'display:flex;gap:8px;padding:2px 6px;border-bottom:1px solid var(--border)' + (bm.has(p) ? ';color:var(--danger)' : ''), title: bm.get(p) || (p.c.file ? fileShort(p.c.file) : '')},
      h('span', {style: 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--muted)'}, p.oldRest), h('span', null, '→'), h('span', {style: 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'}, p.newRest || '(boş)'))),
      ...(plans.length > 400 ? [h('div', {class: 'note', style: 'padding:4px 6px'}, '… ve ' + (plans.length - 400) + ' kanal daha')] : []));
    return {plans, bad, err};
  };
  for (const e of [q, r, mode, cs, sc]) { e.addEventListener('input', upd); e.addEventListener('change', upd); }
  const fr2 = (l, el) => h('div', {class: 'fr', style: 'display:flex;align-items:center;gap:8px;margin:4px 0'}, h('label', {style: 'width:120px;flex:none'}, l), h('div', {style: 'flex:1'}, el));
  modal('Kanal adlarında bul / değiştir', h('div', {style: 'min-width:520px'},
    fr2('Aranan', q), fr2('Yerine', r), fr2('Konum', mode), fr2('Kapsam', sc), h('label', {style: 'display:flex;gap:6px;align-items:center;margin:4px 0'}, cs, 'Büyük / küçük harf duyarlı'),
    h('div', {class: 'note'}, 'Yalnız ağaçta görünen kanal adı değişir; grup / cihaz öneki korunur. Düzenli ifadede yerine $1, $2 … kullanılabilir. Uyguladıktan sonra bildirimdeki “Geri al” ile dönülür.'),
    info, tbl),
    [{t: 'Vazgeç'}, {t: 'Değiştir', primary: true, fn: () => { const {plans, bad, err} = upd(); if (err || !plans.length || bad.length) return false; try { localStorage.setItem('mv.ren', JSON.stringify({q: q.value, r: r.value, m: mode.value, cs: cs.checked})); } catch (_) {} chRenameApply(plans); }}]);
  upd(); setTimeout(() => { q.focus(); q.select(); }, 30);
}
// oturum: dosya açıldıktan sonra kayıtlı ad değişikliklerini uygula ({dosya adı: {ilk ad: yeni ad}})
function chRenamesSave() { const o = {}; for (const f of allFiles()) if (f.renames && f.renames.size) o[f.name] = Object.fromEntries(f.renames); return o; }
function chRenamesRestore(o) {
  if (!o) return 0; const plans = [];
  for (const f of allFiles()) { const m = o[f.name]; if (!m) continue; for (const c of f.channels) { const nn = m[c.origName || c.name]; if (nn && nn !== c.name) { const pre = c.name.endsWith(chDisplayName(c)) ? c.name.slice(0, c.name.length - chDisplayName(c).length) : ''; plans.push(chRenamePlan(c, nn.startsWith(pre) ? nn.slice(pre.length) : nn)); } } }
  return plans.length ? chRenameApply(plans, true) : 0;
}
