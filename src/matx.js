/* .mat araçları: anonim zaman tanılama raporu · içerik görüntüleyici / düzenleyici · MAT v5 kodlayıcı */

/* ---------- Anonim adlar ----------
   Ad parçaları (_ . ( ) { } [ ] ile ayrılan) tutarlı biçimde A1, A2 … olur; yalnız zamanla ilgili genel sözcükler
   (t, time, zaman, s, frame, counter, cnt …) ve sayılar korunur. Böylece "<birim>_t", "<yapı>.t", "<ad>_t"
   ilişkileri raporda görünür, adların kendisi görünmez. */
function mxAnon() {
  const KEEP = new Set(['t', 'time', 'zaman', 's', 'sec', 'ts', 'tvec', 'frame', 'counter', 'cnt', 'timestamp', 'timestamps', 'sure', 'bayt', 'no']);
  const map = new Map(); let k = 0;
  return name => String(name).split(/([._/(){}[\]×*|\s]+)/).map(p => {
    if (!p || /^[._/(){}[\]×*|\s]+$/.test(p) || /^\d+$/.test(p) || KEEP.has(p.toLowerCase())) return p;
    if (!map.has(p)) map.set(p, 'A' + (++k)); return map.get(p);
  }).join('');
}

/* ---------- Zaman tanılama raporu ---------- */
// sayaç / saat vektörünün adım dağılımı: kaç kez +1, +2 … geri; varsa eş zaman vektörüyle sayaç hızı
function mxSteps(v, t) {
  const n = v.length, B = [['0', 0], ['+1', 0], ['+2', 0], ['+3…+10', 0], ['+11…+1000', 0], ['> +1000', 0], ['geri (azalan)', 0], ['NaN', 0]], cnt = new Map(), rs = [];
  let big = [];
  for (let k = 1; k < n; k++) {
    const d = v[k] - v[k - 1]; if (!(d === d)) { B[7][1]++; continue; }
    const b = d === 0 ? 0 : d === 1 ? 1 : d === 2 ? 2 : d > 0 && d <= 10 ? 3 : d > 10 && d <= 1000 ? 4 : d > 1000 ? 5 : 6; B[b][1]++;
    if (b >= 5 || b === 6) big.push([k, v[k - 1], v[k]]);
    if (cnt.size < 5000 || cnt.has(d)) cnt.set(d, (cnt.get(d) || 0) + 1);
    if (t && t.length === n && k % Math.max(1, Math.floor(n / 50000)) === 0) { const dt = t[k] - t[k - 1]; if (dt > 0 && d > 0) rs.push(d / dt); }
  }
  const top = [...cnt].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([d, c]) => fmtNum(d, 6) + ' (' + fmtCnt(c) + ')').join(', ');
  rs.sort((a, b) => a - b);
  return {B, top, rate: rs.length ? rs[rs.length >> 1] : NaN, big: big.slice(0, 6), nBig: big.length};
}
function mxStepLines(L, name, v, t, num) {
  const s = mxSteps(v, t);
  L.push('- ' + name + ' · n=' + fmtCnt(v.length) + ' · ilk ' + num(v[0]) + ' · son ' + num(v[v.length - 1]),
    '    adımlar: ' + s.B.filter(b => b[1]).map(([k, c]) => k + ' ' + fmtCnt(c)).join(' · ') + ' · en sık: ' + s.top,
    '    eş zamana göre hız: ' + (isFinite(s.rate) ? fmtNum(s.rate, 6) + ' sayım/s' : '—') + (s.nBig ? ' · büyük sıçrama / geri dönüş ' + s.nBig + ': ' + s.big.map(([k, a, b]) => '(' + (k + 1) + ') ' + num(a) + '→' + num(b)).join(', ') : ''));
}
async function timeDiagReport(f, opt) {
  opt = opt || {};
  const an = mxAnon(), L = [], vars = f.vars || [], m = f.mat || {};
  const isVec = v => v && v.numeric && v.dims && v.dims.length === 2 && Math.min(v.dims[0], v.dims[1]) === 1 && v.count >= 2;
  const dims = v => (v.dims || []).join('×'), sec = x => (x == null || !isFinite(x)) ? '—' : fmtNum(x, 6) + ' s';
  const sz = n => n >= 1e9 ? (n / 1e9).toFixed(2) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.round(n / 1e3) + ' kB';
  L.push('MATView zaman tanılama raporu (anonim)', 'Sürüm ' + APP_VER + ' · ' + new Date().toISOString().slice(0, 16).replace('T', ' '),
    'Değişken ve dosya adları gizlidir (A1, A2 …); yalnız t / time / zaman / frame_counter gibi genel sözcükler korunur. Ölçüm değerleri yoktur' +
    (opt.cursors ? '; "İmleç noktaları" bölümünde yalnız zaman / sayaç vektörlerinin o noktalardaki değerleri vardır.' : ', başlangıç zamanı da yoktur.'), '');
  const ext = (f.name.match(/\.[^.]+$/) || [''])[0];
  L.push('== Dosya ==', 'Ad: D1' + ext + ' · ' + (f.mat && f.mat.file ? sz(f.mat.file.size) : f.mat && f.mat.u8 ? sz(f.mat.u8.length) : '?'),
    'Biçim: ' + (m.h5 ? 'MAT v7.3 (HDF5)' : 'MAT v5') + (m.lazy ? ' · büyük dosya (parça parça okunuyor)' : '') + (vars.some(v => v.compressed) ? ' · sıkıştırılmış öğeler var' : ''),
    'Değişken: ' + vars.length + ' (sayısal ' + vars.filter(v => v.numeric).length + ', yapı/hücre ' + vars.filter(v => !v.numeric && v.top == null).length + ', yapı içi alan ' + vars.filter(v => v.top != null).length + ')',
    'Kanal: ' + f.channels.length + ' · varsayılan hız ' + fmtNum(f.baseFs, 6) + ' Hz · temel uzunluk ' + (f.baseN || '—'),
    f.tmap ? 'ZAMAN EKSENİ: kanal ' + an(f.tmap.src) + ' × ' + f.tmap.scale + (f.tmap.off ? ' (ilk değer 0)' : '') + ' · ' + f.tmap.n + ' eşleme noktası, ' + f.tmap.drop + ' atlanan değer, ' + (f.tmap.wraps || 0) + ' taşma açıldı, ' + (f.tmap.resets || 0) + ' sıfırlanma / sıçrama köprülendi, eğim ' + fmtNum(f.tmap.slope, 6) + ' s/s' : 'Zaman ekseni: dosyanın kendi zamanı', ...(fileOff(f) ? ['Zaman ofseti: ' + offTxt(fileOff(f))] : []), '');
  // zaman vektörleri: ada göre zaman olan ya da bir kanala bağlanan
  const used = new Map(); for (const c of f.channels) if (c.tvi != null) { const k = String(c.tvi).split('*')[0]; used.set(+k, (used.get(+k) || 0) + 1); }
  const leaf = v => v.top ? v.name.slice(v.top.length + 1) : v.name;
  const tcand = []; vars.forEach((v, i) => { if (isVec(v) && (TIME_RE.test(leaf(v)) || /(_t|_time|_zaman_s|_zaman)$/.test(v.name) || used.has(i))) tcand.push(i); });
  L.push('== Zaman vektörleri (' + tcand.length + ') ==');
  if (!tcand.length) L.push('(yok — dosyada t / time / zaman / <ad>_t biçiminde vektör bulunamadı)');
  let ti = 0; for (const i of tcand.slice(0, 400)) {
    if (opt.prog) opt.prog(0.8 * ti++ / Math.min(400, tcand.length)); const v = vars[i]; let s = an(v.name) + ' · n=' + v.count + ' · ' + v.clsName + (used.has(i) ? ' · ' + used.get(i) + ' kanal kullanıyor' : ' · kullanılmıyor');
    try {
      const t = await MAT.load(m, v); const n = t.length; let dup = 0, back = 0, nan = 0, maxGap = 0, dmin = Infinity, dmax = -Infinity;
      const ds = []; for (let j = 1; j < n; j++) { const q = t[j] - t[j - 1]; if (q !== q) { nan++; continue; } if (q === 0) dup++; else if (q < 0) back++; else { if (q < dmin) dmin = q; if (q > dmax) dmax = q; } if (j % Math.max(1, Math.floor(n / 50000)) === 0) ds.push(q); }
      ds.sort((a, b) => a - b); const med = ds[ds.length >> 1];
      let gaps = 0; if (med > 0) for (let j = 1; j < n; j++) { const q = t[j] - t[j - 1]; if (q > 1.5 * med) { gaps++; if (q > maxGap) maxGap = q; } }
      const tv = f.tvecs && f.tvecs.get(i);
      s += '\n    süre ' + sec(t[n - 1] - t[0]) + ' · medyan adım ' + sec(med) + (med > 0 ? ' (' + fmtNum(1 / med, 6) + ' Hz)' : '') + ' · en küçük / en büyük adım ' + sec(dmin) + ' / ' + sec(dmax) +
        '\n    boşluk (>1,5×adım) ' + gaps + (gaps ? ', en büyüğü ' + sec(maxGap) : '') + ' · yinelenen ' + dup + ' · geri giden ' + back + (nan ? ' · NaN ' + nan : '') +
        '\n    model: ' + (tv ? (tv.g ? (tv.spp > 1 ? 'çerçeve haritası (çerçeve başına ' + tv.spp + ')' : 'örnek başına harita') : 'düzgün (t0 + i·adım)') : used.has(i) ? '—' : 'çözümlenmedi');
    } catch (e) { s += '\n    okunamadı: ' + (e.message || e); }
    L.push('- ' + s);
  }
  if (tcand.length > 400) L.push('… ' + (tcand.length - 400) + ' zaman vektörü daha');
  L.push('');
  // sayaç / saat vektörleri: adım dağılımı (ilk birimdekiler ve zaman ekseni yapılan kanal)
  const CNT = /(^|_)(frame_?counter|cnt|counter|tick\w*|sayac)$/i, seenTop = new Set(), cv = [];
  vars.forEach((v, i) => { if (!isVec(v) || !CNT.test(leaf(v))) return; const key = leaf(v).toLowerCase() === 'frame_counter' ? 'fc' : v.name; if (seenTop.has(key)) return; seenTop.add(key); cv.push(i); });
  if (f.tmap && f.tmap.chan) { const vi = f.tmap.chan.varIdx; if (vi != null && !cv.includes(vi)) cv.unshift(vi); }
  L.push('== Sayaç / saat vektörleri (' + cv.length + ') ==');
  for (const i of cv.slice(0, 30)) {
    const v = vars[i]; let x, tt = null; try { x = await MAT.load(m, v); } catch (e) { L.push('- ' + an(v.name) + ' okunamadı'); continue; }
    const tv = vars.findIndex(w => w.top == v.top && TIME_RE.test(leaf(w)) && w.count === v.count); if (tv >= 0) { try { tt = await MAT.load(m, vars[tv]); } catch (_) {} }
    mxStepLines(L, an(v.name) + (f.tmap && f.tmap.chan && f.tmap.chan.varIdx === i ? ' (ZAMAN EKSENİ)' : ''), x, tt, x2 => x2 == null ? '—' : fmtNum(Number(x2), 10));
  }
  L.push('');
  // kanallar: zamanın kaynağına göre
  const groups = new Map();
  for (const c of f.channels) {
    const src = c.tsrc || (c.tvi != null ? 'zaman vektörü' : c.devKey && f.cnts && f.cnts[c.devKey] != null ? 'paket sayacı (_cnt)' : f.tvec && f.tvec.n === c.n ? 'dosya zamanı' : 'YOK — varsayılan hız');
    if (!groups.has(src)) groups.set(src, []); groups.get(src).push(c);
  }
  L.push('== Kanalların zaman kaynağı ==');
  for (const [k, a] of [...groups].sort((x, y) => (x[0].startsWith('YOK') ? 1 : 0) - (y[0].startsWith('YOK') ? 1 : 0))) L.push((k.startsWith('YOK') ? '! ' : '  ') + k + ': ' + a.length + ' kanal');
  L.push('');
  for (const [k, a] of groups) {
    const none = k.startsWith('YOK'), lim = none ? 500 : 60;
    L.push('-- ' + k + ' (' + a.length + ') --');
    for (const c of a.slice(0, lim)) {
      const v = vars[c.varIdx], tvn = c.tvi != null ? an(vars[+String(c.tvi).split('*')[0]].name) : null;
      let s = an(c.name) + ' · n=' + c.n + (v ? ' · ' + dims(v) + ' ' + v.clsName : '') + (tvn ? ' · zaman: ' + tvn : '') + ' · adım ' + sec(c.dtS) + ' · süre ' + sec(c.n > 1 ? c.t(c.n - 1) - c.t(0) : 0);
      if (none && c.ttried) s += c.ttried.length ? '\n    denenen: ' + c.ttried.map(([ti, src, why]) => src + ' ' + an(vars[ti].name) + ' (' + why + ')').join(' · ') : '\n    denenen: aday zaman vektörü yok (ad_t, yapı t, <önek>_t, dosya düzeyi t / time / zaman bulunamadı)';
      L.push('  ' + s);
    }
    if (a.length > lim) L.push('  … ' + (a.length - lim) + ' kanal daha');
  }
  // kanala açılmayan sayısal değişkenler ve nedeni (zaman / sayaç vektörleri ayrıca sayılır)
  const withCh = new Set(f.channels.map(c => c.varIdx)), tset = new Set(tcand), miss = new Map();
  vars.forEach((v, i) => {
    if (!v.numeric || withCh.has(i)) return;
    let why;
    if (typeof MATVID_RE !== 'undefined' && MATVID_RE.test(v.name)) why = 'kamera videosu (sol panelde Kamera grubunda)';
    else if (tset.has(i) || CNT.test(leaf(v))) why = 'zaman / sayaç vektörü (kanal olarak listelenmez)';
    else if (v.count < 2) why = 'tek değer (' + dims(v) + ')';
    else if (v.dims.length > 2) why = (v.dims.length) + ' boyutlu dizi';
    else if (v.clsName === 'uint8' && Math.min(v.dims[0], v.dims[1]) > 1) why = 'byte dizisi (uint8 matris)';
    else if (Math.min(v.dims[0], v.dims[1]) > 256) why = 'geniş matris, yönü bulunamadı (aynı yapıda eşit uzunlukta t / frame_counter yok)';
    else why = 'bilinmiyor';
    if (!miss.has(why)) miss.set(why, []); miss.get(why).push(v);
  });
  const nMiss = [...miss.values()].reduce((a, b) => a + b.length, 0);
  L.push('', '== Kanala açılmayan sayısal değişkenler (' + nMiss + ') ==');
  if (!nMiss) L.push('(yok)');
  for (const [why, a] of miss) {
    L.push('-- ' + why + ': ' + a.length);
    for (const v of a.slice(0, 40)) L.push('   ' + an(v.name) + ' · ' + dims(v) + ' ' + v.clsName);
    if (a.length > 40) L.push('   … ' + (a.length - 40) + ' değişken daha');
  }
  L.push('Sayısal değişken ' + vars.filter(v => v.numeric).length + ' · kanal veren ' + withCh.size + ' · kanal ' + f.channels.length);
  if (opt.cursors) await diagCursors(f, an, L, tcand);
  return L.join('\n');
}
// İmleç noktaları: her imlecin örneği için MATView'in zamanı, bağlı zaman vektörünün dosyadaki değeri (ve komşuları),
// aynı uzunluktaki (ya da tam katı) diğer zaman / sayaç vektörlerinin o örnekteki değeri. MATLAB'de aynı indeksle karşılaştırılabilir.
async function diagCursors(f, an, L, tcand) {
  const P = S.plot, vars = f.vars, m = f.mat, num = x => x == null ? '—' : fmtNum(Number(x), 10);
  const cs = (P.cursors || []).map((c, k) => [c, k]).filter(([c]) => c.tr && c.tr.ch && c.tr.ch.file === f);
  L.push('', '== İmleç noktaları (' + cs.length + ') ==');
  if (!cs.length) { L.push('(bu dosyanın kanallarında imleç yok: grafikte imleç koyup raporu yeniden oluşturun)'); return; }
  const cache = new Map(), raw = async vi => { if (!cache.has(vi)) { try { cache.set(vi, await MAT.load(m, vars[vi])); } catch (e) { cache.set(vi, null); } } return cache.get(vi); };
  const isVec = v => v && v.numeric && v.dims.length === 2 && Math.min(v.dims[0], v.dims[1]) === 1 && v.count >= 2;
  const leaf = v => v.top ? v.name.slice(v.top.length + 1) : v.name;
  const other = []; vars.forEach((v, i) => { if (isVec(v) && (tcand.includes(i) || /(^|_)(frame_?counter|cnt|counter|sayac|timestamp)s?$/i.test(leaf(v)))) other.push(i); });
  for (const [c, k] of cs) {
    const ch = c.tr.ch, i = Math.max(0, Math.min(ch.n - 1, c.i != null ? c.i : Math.round(ch.timeIdx(c.x))));
    L.push(P.cursorName(k) + ' · kanal ' + an(ch.name) + ' (n=' + ch.n + ') · örnek ' + (i + 1) + ' (MATLAB indeksi, 1 tabanlı) · MATView zamanı ' + num(ch.t(i)) + ' s');
    if (ch.tvi != null) {
      const [vi0, kk0] = String(ch.tvi).split('*'), vi = +vi0, kk = +(kk0 || 1), j = Math.floor(i / kk), r = await raw(vi);
      if (r) {
        L.push('  bağlı zaman: ' + an(vars[vi].name) + '(' + (j + 1) + ') = ' + num(r[j]) + (kk > 1 ? ' · çerçeve başına ' + kk + ' örnek, bu örnek ' + (i - j * kk + 1) + '. sırada' : '') + ' · kaynak: ' + (ch.tsrc || '—'));
        const nb = []; for (let q = Math.max(0, j - 2); q <= Math.min(r.length - 1, j + 2); q++) nb.push('(' + (q + 1) + ')=' + num(r[q])); L.push('  komşular: ' + nb.join('  '));
        // model ↔ dosya: kanalın her (çerçeve başı) örneğinde
        let mx = 0, at = -1; for (let q = 0; q < Math.min(r.length, Math.ceil(ch.n / kk)); q++) { const e = Math.abs(ch.t(q * kk) - r[q]); if (e > mx || e !== e) { mx = e; at = q; } }
        L.push('  MATView zamanı ile dosyadaki zaman arasındaki en büyük fark: ' + num(mx) + ' s' + (mx > 1e-6 ? ' (örnek ' + (at * kk + 1) + ': MATView ' + num(ch.t(at * kk)) + ', dosya ' + num(r[at]) + ')' : ' (aynı)'));
      } else L.push('  bağlı zaman ' + an(vars[vi].name) + ' okunamadı');
    } else L.push('  bağlı zaman yok: varsayılan hız (' + fmtNum(f.baseFs, 6) + ' Hz) kullanılıyor');
    const rows = [];
    for (const vi of other) {
      const v = vars[vi]; if (ch.tvi != null && +String(ch.tvi).split('*')[0] === vi) continue;
      const kk = Math.round(ch.n / v.count); if (!(kk >= 1 && Math.abs(ch.n - kk * v.count) <= kk)) continue;
      const r = await raw(vi); if (!r) continue; const j = Math.min(r.length - 1, Math.floor(i / kk));
      rows.push('    ' + an(v.name) + '(' + (j + 1) + ') = ' + num(r[j]) + ' · n=' + v.count + (kk > 1 ? ' (×' + kk + ')' : '') + ' · ilk ' + num(r[0]) + ' · son ' + num(r[r.length - 1]));
      if (rows.length >= 20) break;
    }
    L.push(rows.length ? '  aynı uzunluktaki diğer zaman / sayaç vektörleri (aynı örnekte):\n' + rows.join('\n') : '  aynı uzunlukta başka zaman / sayaç vektörü yok');
  }
  if (cs.length >= 2) { const [a] = cs[0], [b] = cs[cs.length - 1]; L.push('Fark (son − ilk imleç, MATView): ' + num(b.tr.ch.t(Math.max(0, Math.min(b.tr.ch.n - 1, b.i))) - a.tr.ch.t(Math.max(0, Math.min(a.tr.ch.n - 1, a.i)))) + ' s'); }
}
function timeDiagDlg(f, withCur) {
  if (withCur == null) withCur = true;
  busy('Zaman tanılaması…', async prog => {
    const up = p => prog(p); let txt = await (f.tlm ? tlmDiagReport(f, {cursors: withCur, prog: up}) : timeDiagReport(f, {cursors: withCur, prog: up})); const pre = h('pre', {class: 'mx-rep'}, txt);
    const cb = h('input', {type: 'checkbox', checked: withCur ? '' : null}); cb.onchange = () => timeDiagDlg(f, cb.checked);
    const nC = (S.plot.cursors || []).filter(c => c.tr && c.tr.ch && c.tr.ch.file === f).length;
    modal('Zaman tanılama raporu (anonim)', h('div', null, h('div', {class: 'note', style: 'margin-bottom:6px'}, 'Adlar gizlenmiştir; ölçüm değeri içermez. Sorun bildirirken bu metni paylaşabilirsiniz.'),
      h('label', {class: 'chk', style: 'display:block;margin-bottom:6px'}, cb, ' İmleç noktalarındaki zaman / sayaç değerlerini ekle (' + nC + ' imleç; yanlış zaman şüphesinde MATLAB\'deki aynı indeksle karşılaştırmak için)'), pre),
      [{t: 'Panoya kopyala', fn: () => { navigator.clipboard.writeText(txt).then(() => toast('Rapor panoya kopyalandı'), () => toast('Kopyalanamadı')); return false; }},
       {t: '.txt kaydet', fn: () => { saveBlob(new Blob([txt.replace(/\n/g, '\r\n')], {type: 'text/plain'}), 'MATView_zaman_tanilama.txt'); return false; }}, {t: 'Kapat'}]);
  });
}

/* ---------- MAT v5 kodlayıcı (MAT.readAll ağacından, sıkıştırmasız) ---------- */
const MXE = (() => {
  const pad8 = n => Math.ceil(n / 8) * 8;   // bitsel değil: 2 GB üstünde taşmasın
  const TY = {d: [6, 9, Float64Array], s: [7, 7, Float32Array], i8: [8, 1, Int8Array], u8: [9, 2, Uint8Array], i16: [10, 3, Int16Array], u16: [11, 4, Uint16Array], i32: [12, 5, Int32Array], u32: [13, 6, Uint32Array], i64: [14, 12, BigInt64Array], u64: [15, 13, BigUint64Array], c: [4, 4, Uint16Array], l: [9, 2, Uint8Array]};
  const LIM = {i8: [-128, 127], u8: [0, 255], i16: [-32768, 32767], u16: [0, 65535], i32: [-2147483648, 2147483647], u32: [0, 4294967295], c: [0, 65535], l: [0, 1]};
  const enc8 = s => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0xFF; return b; };
  function el(type, bytes) { const o = new Uint8Array(8 + pad8(bytes.length)), dv = new DataView(o.buffer); dv.setUint32(0, type, true); dv.setUint32(4, bytes.length, true); o.set(bytes, 8); return o; }
  function typed(cls, src) {
    const [, , T] = TY[cls], n = src.length, out = new T(n), lim = LIM[cls];
    if (T === BigInt64Array || T === BigUint64Array) { for (let i = 0; i < n; i++) { const v = Number(src[i]); out[i] = BigInt(isFinite(v) ? Math.round(v) : 0); } }
    else if (lim) { for (let i = 0; i < n; i++) { let v = Math.round(Number(src[i])); if (!(v === v)) v = 0; out[i] = Math.max(lim[0], Math.min(lim[1], v)); } }
    else for (let i = 0; i < n; i++) out[i] = src[i];
    return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
  }
  const cat = parts => { let n = 0; for (const p of parts) n += p.length; const o = new Uint8Array(n); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o; };
  function head(clsCode, flags, dims, name) {
    const fl = new Uint8Array(8), dv = new DataView(fl.buffer); dv.setUint32(0, clsCode | flags, true);
    const dm = new Int32Array(dims.length ? dims : [0, 0]);
    return [el(6, fl), el(5, new Uint8Array(dm.buffer)), el(1, enc8(name || ''))];
  }
  function enc(nd, name) {
    let body;
    if (nd.k === 'num') {
      const cls = nd.sparse ? 'd' : nd.cls, [code, mi] = TY[cls] || TY.d, flags = (nd.im ? 0x800 : 0) | (cls === 'l' ? 0x200 : 0);
      body = head(code, flags, nd.dims, name); body.push(el(mi, typed(TY[cls] ? cls : 'd', nd.re))); if (nd.im) body.push(el(mi, typed(TY[cls] ? cls : 'd', nd.im)));
    } else if (nd.k === 'cell') { body = head(1, 0, nd.dims, name); for (const c of nd.v) body.push(enc(c, '')); }
    else if (nd.k === 'struct') {
      const obj = !!nd.className; body = head(obj ? 3 : 2, 0, nd.dims, name);
      if (obj) body.push(el(1, enc8(nd.className)));
      const Lw = Math.min(64, Math.max(8, ...nd.f.map(s => s.length + 1))), fn = new Uint8Array(Lw * nd.f.length);
      nd.f.forEach((s, i) => fn.set(enc8(s.slice(0, Lw - 1)), i * Lw));
      body.push(el(5, new Uint8Array(new Int32Array([Lw]).buffer)), el(1, fn));
      for (const o of nd.v) for (const k of nd.f) body.push(enc(o[k], ''));
    } else throw new Error((nd.name || name || 'değişken') + ': bu öğe türü (' + (nd.cls || nd.k) + ') yeniden yazılamıyor');
    return el(14, cat(body));
  }
  // ağaçta "a.b(2).c{3}" yolundaki düğüm
  function nodeAt(tr, path) {
    let nd = tr; const toks = path.slice(tr.name.length).match(/\.[^.({]+|\(\d+\)|\{\d+\}/g) || [];
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (nd.k === 'struct') { let k = 0; if (t[0] === '(') { k = +t.slice(1, -1) - 1; i++; } const fld = (toks[i] || '').slice(1); const o = nd.v[k]; if (!o || !(fld in o)) return null; nd = o[fld]; }
      else if (nd.k === 'cell' && t[0] === '{') { nd = nd.v[+t.slice(1, -1) - 1]; if (!nd) return null; }
      else return null;
    }
    return nd;
  }
  return {enc, nodeAt, cat, el};
})();

/* ---------- İçerik görüntüleyici / düzenleyici ---------- */
const MXV = {};
function matContentDlg(f) {
  const m = f.mat; if (!m) return toast('Bu dosya .mat değil');
  const st = MXV[f.id] = MXV[f.id] || {edits: new Map(), del: new Set(), ren: new Map()};
  const vars = m.vars, editable = !m.h5;
  let q = '', sel = null, data = null, page = 0, cpage = 0; const PR = 100, PC = 12;
  const depth = v => v.top == null ? 0 : (v.name.slice(v.top.length).match(/\.|\{|\(/g) || []).length;
  const topOf = v => v.top == null ? v.name : v.top;
  const list = h('div', {class: 'mx-list'}), right = h('div', {class: 'mx-right'}), qi = h('input', {type: 'search', placeholder: 'Ara: değişken adı', class: 'mx-q'});
  const dirty = () => st.edits.size || st.del.size || st.ren.size;
  const status = h('div', {class: 'mx-st note'});
  const updStatus = () => { const ne = [...st.edits.values()].reduce((a, mp) => a + mp.size, 0); status.textContent = dirty() ? `Kaydedilmemiş değişiklik: ${ne} değer · ${st.del.size} silinecek · ${st.ren.size} yeniden adlandırılacak değişken` : 'Değişiklik yok · değeri düzenlemek için hücreye çift tıklayın'; };
  function renderList() {
    const qq = q.toLowerCase(); list.replaceChildren();
    let shown = 0;
    vars.forEach((v, i) => {
      if (qq && !v.name.toLowerCase().includes(qq)) return; if (++shown > 3000) return;
      const top = topOf(v), gone = st.del.has(top), nm = v.top == null ? (st.ren.get(v.name) || v.name) : v.name.slice(v.top.length);
      const ed = st.edits.has(v.name);
      const row = h('div', {class: 'mx-row' + (sel === i ? ' on' : '') + (gone ? ' del' : ''), title: v.name, style: 'padding-left:' + (6 + 14 * depth(v)) + 'px'},
        h('span', {class: 'mx-n'}, (v.numeric ? '' : (v.cls === 2 ? '▸ ' : v.cls === 1 ? '{} ' : '')) + nm + (ed ? ' ●' : '')), h('span', {class: 'mx-d'}, (v.dims || []).join('×') + ' ' + (v.clsName || '')));
      row.onclick = () => pick(i); list.append(row);
    });
    if (shown > 3000) list.append(h('div', {class: 'note'}, '… ' + (shown - 3000) + ' değişken daha (aramayı daraltın)'));
    if (!shown) list.append(h('div', {class: 'note'}, 'Eşleşen değişken yok'));
  }
  async function pick(i) {
    sel = i; page = 0; cpage = 0; data = null; renderList(); const v = vars[i];
    right.replaceChildren(h('div', {class: 'note'}, 'Yükleniyor…'));
    if (v.numeric && !v.complex) { const nt = right.firstChild; try { data = await MAT.load(m, v, p => { if (nt) nt.textContent = 'Yükleniyor… ' + pctTxt(p); }); } catch (e) { data = null; right.replaceChildren(info(v), h('div', {class: 'note'}, 'Okunamadı: ' + (e.message || e))); return; } }
    renderRight();
  }
  function info(v) {
    const top = v.top == null, nm = top ? (st.ren.get(v.name) || v.name) : v.name;
    const bx = h('div', {class: 'mx-info'}, h('b', null, nm), h('span', null, ' · ' + (v.dims || []).join('×') + ' · ' + v.clsName + (v.complex ? ' (karmaşık)' : '') + (v.compressed ? ' · sıkıştırılmış' : '') + ' · ' + fmtCnt(v.count || 0) + ' öğe'));
    if (data && data.length) { let mn = Infinity, mx = -Infinity, s = 0, k = 0; for (let j = 0; j < data.length; j++) { const x = Number(data[j]); if (x === x) { if (x < mn) mn = x; if (x > mx) mx = x; s += x; k++; } } bx.append(h('span', {class: 'mx-dim'}, ` · en küçük ${fmtNum(mn, 6)} · en büyük ${fmtNum(mx, 6)} · ortalama ${fmtNum(k ? s / k : NaN, 6)}`)); }
    const tools = h('div', {class: 'btns mx-tools'});
    if (top && editable) {
      tools.append(btn(st.del.has(v.name) ? 'Silmeyi geri al' : 'Değişkeni sil', () => { if (st.del.has(v.name)) st.del.delete(v.name); else st.del.add(v.name); updStatus(); renderList(); renderRight(); }),
        btn('Yeniden adlandır', () => { const nn = prompt('Yeni ad (harfle başlamalı; harf, rakam, _ ):', st.ren.get(v.name) || v.name); if (nn == null) return; const s2 = nn.trim(); if (!/^[A-Za-z]\w{0,62}$/.test(s2)) return toast('Geçersiz MATLAB adı'); if (s2 === v.name) st.ren.delete(v.name); else st.ren.set(v.name, s2); updStatus(); renderList(); renderRight(); }));
    }
    if (st.edits.has(v.name)) tools.append(btn('Bu değişkendeki düzenlemeleri geri al', () => { st.edits.delete(v.name); updStatus(); renderList(); renderRight(); }));
    return h('div', null, bx, tools);
  }
  function renderRight() {
    const v = vars[sel]; if (!v) return right.replaceChildren(h('div', {class: 'note'}, 'Soldan bir değişken seçin'));
    if (!v.numeric || v.complex || !data) { right.replaceChildren(info(v), h('div', {class: 'note'}, v.numeric ? (v.complex ? 'Karmaşık değerler tabloda gösterilmez.' : '') : 'Yapı / hücre / metin: alanları soldaki listede.')); return; }
    const R = v.dims[0] || 1, C = Math.max(1, Math.round(data.length / R)), np = Math.ceil(R / PR), ncp = Math.ceil(C / PC);
    page = Math.max(0, Math.min(page, np - 1)); cpage = Math.max(0, Math.min(cpage, ncp - 1));
    const ed = st.edits.get(v.name) || new Map(), r0 = page * PR, r1 = Math.min(R, r0 + PR), c0 = cpage * PC, c1 = Math.min(C, c0 + PC);
    const tb = h('table', {class: 'mx-t nofilter'}), hr = h('tr', null, h('th', null, '#'));
    for (let c = c0; c < c1; c++) hr.append(h('th', null, C > 1 ? String(c + 1) : 'değer')); tb.append(hr);
    for (let r = r0; r < r1; r++) {
      const tr = h('tr', null, h('th', null, String(r + 1)));
      for (let c = c0; c < c1; c++) { const ix = r + c * R, has = ed.has(ix), val = has ? ed.get(ix) : Number(data[ix]); const td = h('td', {class: has ? 'ed' : null, 'data-i': ix}, fmtNum(val, 10)); tr.append(td); }
      tb.append(tr);
    }
    tb.ondblclick = e => {
      const td = e.target.closest('td[data-i]'); if (!td || !editable) return; const ix = +td.dataset.i, cur = ed.has(ix) ? ed.get(ix) : Number(data[ix]);
      const inp = h('input', {type: 'text', class: 'mx-in', value: String(cur)}); let done = false;
      const fin = ok => { if (done) return; done = true; if (ok) { const s = inp.value.trim().replace(',', '.'); const x = /^[+-]?inf$/i.test(s) ? (s[0] === '-' ? -Infinity : Infinity) : /^nan$/i.test(s) ? NaN : Number(s);
          if (s === '' || (x !== x && !/^nan$/i.test(s))) { toast('Sayı girin (NaN, Inf da olur)'); }
          else { if (/int|uint/.test(v.clsName) && !Number.isInteger(x)) toast('Tamsayı tipinde: kaydederken yuvarlanır'); if (Object.is(x, Number(data[ix])) || x === Number(data[ix])) ed.delete(ix); else ed.set(ix, x); if (ed.size) st.edits.set(v.name, ed); else st.edits.delete(v.name); updStatus(); renderList(); } }
        renderRight(); };
      inp.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter') fin(true); else if (ev.key === 'Escape') fin(false); };
      inp.onblur = () => fin(true); td.replaceChildren(inp); inp.focus(); inp.select();
    };
    const go = h('input', {type: 'number', min: 1, max: R, value: r0 + 1, class: 'mx-go', title: 'Satıra git'}); go.onchange = () => { page = Math.floor((Math.max(1, Math.min(R, +go.value || 1)) - 1) / PR); renderRight(); };
    const nav = h('div', {class: 'mx-nav'},
      btn('◀', () => { page--; renderRight(); }), h('span', null, ` satır ${fmtCnt(r0 + 1)}–${fmtCnt(r1)} / ${fmtCnt(R)} `), btn('▶', () => { page++; renderRight(); }), h('span', null, ' git: '), go,
      ncp > 1 ? h('span', null, '   sütun ', btn('◀', () => { cpage--; renderRight(); }), ` ${c0 + 1}–${c1} / ${C} `, btn('▶', () => { cpage++; renderRight(); })) : null);
    right.replaceChildren(info(v), nav, h('div', {class: 'mx-tw'}, tb));
  }
  qi.oninput = () => { q = qi.value.trim(); renderList(); };
  const body = h('div', {class: 'mx-wrap'}, h('div', {class: 'mx-left'}, qi, list), right);
  renderList(); updStatus(); right.replaceChildren(h('div', {class: 'note'}, editable ? 'Soldan bir değişken seçin. Değeri değiştirmek için hücreye çift tıklayın; değişiklikler "Düzenlenmiş kopyayı kaydet" ile yeni bir .mat dosyasına yazılır (asıl dosya değişmez).' : 'MAT v7.3 (HDF5) dosyası: yalnız görüntüleme.'));
  modal('İçerik · ' + f.name, h('div', null, body, status), [
    ...(editable ? [{t: 'Düzenlenmiş kopyayı kaydet…', primary: true, fn: () => { if (!dirty()) { toast('Değişiklik yok'); return false; } matSaveEdited(f); return false; }},
      {t: 'Tüm değişiklikleri geri al', fn: () => { st.edits.clear(); st.del.clear(); st.ren.clear(); updStatus(); renderList(); renderRight(); return false; }}] : []), {t: 'Kapat'}]);
  $('#modal').classList.add('mx-modal');   // geniş pencere; sonraki modal() çağrısı kaldırır
}
// düzenlenmiş kopya: değişmeyen üst düzey öğeler bayt bayt kopyalanır (sıkıştırılmışlar da), değişenler ağaçtan yeniden yazılır
async function matBuildEdited(f, prog) {
  const m = f.mat, st = MXV[f.id], file = m.file || new Blob([m.u8]), le = m.le !== false;
  if (!le) throw new Error('Büyük-endian .mat dosyası düzenlenemiyor');
  const rd = async (a, n) => new Uint8Array(await file.slice(a, Math.min(file.size, a + n)).arrayBuffer());
  const touched = new Set(); for (const k of st.edits.keys()) { const v = m.vars.find(x => x.name === k); if (v) touched.add(v.top == null ? v.name : v.top); } for (const k of st.ren.keys()) touched.add(k);
  const parts = [await rd(0, 128)], seen = new Set(); let o = 128, nEnc = 0;
  while (o + 8 <= file.size) {
    if (prog) prog(o / file.size); const tb = await rd(o, 8), dv = new DataView(tb.buffer), type = dv.getUint32(0, true), size = dv.getUint32(4, true);
    const next = o + 8 + (type === 15 ? size : Math.ceil(size / 8) * 8); if (next <= o || next > file.size + 8) break;
    let name = '';
    if (type === 14 || type === 15) {
      let hb = type === 14 ? await rd(o, 1024) : await MAT.inflate(file.slice(o + 8, o + 8 + size), 1024);
      const hv = new DataView(hb.buffer, hb.byteOffset, hb.byteLength); let p = 8; const step = q => { const t = hv.getUint32(q, true), small = t >>> 16; return small ? q + 8 : q + 8 + Math.ceil(hv.getUint32(q + 4, true) / 8) * 8; };
      p = step(p); p = step(p); const nt = hv.getUint32(p, true), small = nt >>> 16, ln = small ? small : hv.getUint32(p + 4, true), d0 = small ? p + 4 : p + 8;
      for (let i = 0; i < ln && d0 + i < hb.length; i++) name += String.fromCharCode(hb[d0 + i]);
    }
    const first = !seen.has(name); seen.add(name);
    if (name && first && st.del.has(name)) { o = next; continue; }
    if (name && first && touched.has(name)) {
      const [tr] = await MAT.readAll(m, [name]); if (!tr) throw new Error(name + ' okunamadı');
      for (const [vn, mp] of st.edits) {
        const v = m.vars.find(x => x.name === vn); if (!v || (v.top == null ? v.name : v.top) !== name) continue;
        const nd = v.top == null ? tr : MXE.nodeAt(tr, vn); if (!nd || nd.k !== 'num') throw new Error(vn + ': düğüm bulunamadı');
        if (!(nd.re instanceof Float64Array)) nd.re = Float64Array.from(nd.re, Number);
        for (const [ix, val] of mp) nd.re[ix] = val;
      }
      parts.push(MXE.enc(tr, st.ren.get(name) || name)); nEnc++;
    } else parts.push(file.slice(o, Math.min(next, file.size)));
    o = next;
  }
  return {blob: new Blob(parts), nEnc};
}
function matSaveEdited(f) {
  busy('Düzenlenmiş .mat hazırlanıyor…', async prog => {
    const {blob} = await matBuildEdited(f, prog), nm = f.name.replace(/\.mat$/i, '') + '_duzenlenmis.mat';
    const ok = await saveBlob(blob, nm);
    if (ok !== false) toast(nm + ' kaydedildi', 7000, {t: 'MATView\'de aç', fn: () => openFiles([new File([blob], nm)])});
  });
}

// Ayarlar menüsü: açık .mat dosyalarından birini seç (birden fazlaysa sorar; imleçli dosya önce)
function matPick(fn, tlmOk) {
  const ok = f => f.mat || (tlmOk && f.tlm), ms = S.files.filter(ok); if (!ms.length) return toast(tlmOk ? 'Önce bir .mat dosyası açın ya da telemetri kaydını MATView’de açın' : 'Önce bir .mat dosyası açın');
  const cf = (S.plot.cursors || []).map(c => c.tr && c.tr.ch && c.tr.ch.file).find(f => f && ok(f));
  if (ms.length === 1) return fn(ms[0]);
  const box = h('div', null, h('div', {class: 'note', style: 'margin-bottom:6px'}, 'Dosya seçin:'));
  for (const f of ms.sort((a, b) => (b === cf) - (a === cf))) box.append(h('div', null, btn(f.name + (f === cf ? '  (imleçler bunda)' : ''), () => { $('#modal').classList.add('hidden'); fn(f); })));
  modal('Dosya seç', box, [{t: 'Vazgeç'}]);
}
(() => { const a = document.getElementById('btnTdiag'), b = document.getElementById('btnMatx');
  if (a) a.onclick = () => matPick(f => timeDiagDlg(f), true); if (b) b.onclick = () => matPick(f => matContentDlg(f)); })();

/* ---------- Telemetri oturumu (Çöz ve MATView'de aç) için zaman tanılaması ----------
   Çerçeve tanımındaki örnek sayısı / bağlam ile MATView'in her parametreye verdiği zamanı karşılaştırır. */
/* zaman ekseni eşlemesi: imleç çevresindeki saat örnekleri — mutlak değer yok, imleçteki örneğe göre farklar (ad / ölçüm içermez):
   kabul / atıldı, ham ve eşlenmiş farkı, eşlemenin bu örnekte ham değerden sapması, en yakın kabul edilen örnekler */
function tmapNear(M, lo, sec, num) {
  const L = [], n = M.n, K = M.kept, yr = M.yr, ys = M.ys, yc = M.yc, xs = M.xs, z = M.zoff || 0;
  if (!K || !yr) return L;
  const dev = k => ys[k] - z - yr[k];
  let a = lo, b = lo; while (a > 0 && !K[a]) a--; while (b < n - 1 && !K[b]) b++;
  const w0 = Math.max(0, lo - 200), w1 = Math.min(n - 1, lo + 200); let kc = 0, mx = 0, iso = 0; for (let k = w0; k <= w1; k++) { if (K[k]) { kc++; mx = Math.max(mx, Math.abs(dev(k))); } if (yc && Math.abs(ys[k] - yc[k]) > 1e-9) iso++; }
  L.push('    eşleme bu örnekte: ' + (K[lo] ? 'KABUL' : 'atıldı (aradeğer)') + ' · eşlenmiş − ham: ' + num(dev(lo)) + ' s' + (yc && Math.abs(ys[lo] - yc[lo]) > 1e-9 ? ' · geri gitme düzeltmesi: ' + num(ys[lo] - yc[lo]) + ' s' : ''));
  L.push('    en yakın kabul: önce ' + (lo - a) + ' örnek (' + sec(xs[lo] - xs[a]) + ' çözücü zamanı, ham fark ' + num(yr[a] - yr[lo]) + ' s), sonra ' + (b - lo) + ' örnek (' + sec(xs[b] - xs[lo]) + ', ham fark ' + num(yr[b] - yr[lo]) + ' s)');
  L.push('    ±200 örnek: kabul ' + kc + ' / ' + (w1 - w0 + 1) + ' · kabullerde eşlenmiş − ham en çok ' + num(mx) + ' s · geri gitme düzeltmesi ' + iso + ' örnekte');
  L.push('    çevre (örnek farkı · çözücü zamanı farkı · ham fark · eşlenmiş fark · durum):');
  for (let k = Math.max(0, lo - 12); k <= Math.min(n - 1, lo + 12); k++)
    L.push('      ' + String(k - lo).padStart(4) + ' · ' + sec(xs[k] - xs[lo]).padStart(9) + ' · ' + num(yr[k] - yr[lo]).padStart(12) + ' · ' + num(ys[k] - ys[lo]).padStart(12) + ' · ' + (K[k] ? 'kabul' : 'atıldı'));
  return L;
}
async function tlmDiagReport(f, opt) {
  opt = opt || {};
  const ss = f.tlm.ss, cl = f.tlm.client, an = mxAnon(), L = [], T = ss.T, D = ss.diag || {}, num = x => x == null || !isFinite(x) ? '—' : fmtNum(Number(x), 10);
  const sec = x => num(x) + ' s', hz = x => x > 0 && isFinite(x) ? fmtNum(x, 6) + ' Hz' : '—';
  L.push('MATView zaman tanılama raporu (anonim) · telemetri oturumu', 'Sürüm ' + APP_VER + ' · ' + new Date().toISOString().slice(0, 16).replace('T', ' '),
    'Birim ve parametre adları gizlidir (A1, A2 …). Ölçüm değeri yoktur' + (opt.cursors ? '; imleç noktalarında yalnız çerçeve no / sayaç / zaman değerleri vardır.' : '.'), '');
  const rowT = ui => { let p = f.tlm.rowT.get(ui); if (!p) { p = cl.request('rowt', {sid: ss.id, u: ui}).then(r => r.v); f.tlm.rowT.set(ui, p); } return p; };
  L.push('== Kayıt ==', 'Çözülen çerçeve: ' + fmtCnt(ss.frames) + ' · zaman aralığı (kayıplar dahil): ' + fmtCnt(ss.span) + ' çerçeve = ' + sec(ss.span * T),
    (f.tmap ? '' : 'ZAMAN EKSENİ: yok — MATView zamanı çözücü zamanıdır (“Bu kanalı dosyanın zaman ekseni yap” bu oturumda uygulanmamış)\n') + (fileOff(f) ? 'Zaman ofseti: ' + offTxt(fileOff(f)) + ' (MATView zamanına eklenir)\n' : '') +
    (D.cntFixOn != null ? 'Çözücü ayarları: bozuk sayaç değerlerini kayıp sayma ' + (D.cntFixOn ? 'AÇIK' : 'KAPALI') + ' · uzun bozuk / donmuş kesimlere dayanıklı ayıklama ' + (D.cntRobustOn ? 'AÇIK' : 'KAPALI') + (D.cntUnreliable ? ' — SAYAÇ ÇOK BOZUK (~%' + D.cntUnreliable + ' tutarsız): ayıklama uygulanmadı, ham sayaç kuralı kullanıldı' : '') + '\n' : '') +
    (f.tmap ? 'ZAMAN EKSENİ: parametre ' + an(f.tmap.src) + ' × ' + f.tmap.scale + (f.tmap.off ? ' (ilk değer 0)' : '') + ' · ' + f.tmap.n + ' eşleme noktası, ' + f.tmap.drop + ' atlanan değer' + (f.tmap.resets != null ? ' · ' + f.tmap.resets + ' geri gitme (süreklilik), ' + (f.tmap.bitJumps || 0) + ' bit hatası sıçraması (2^b, zaman sayılmadı), ileri boşluk toplamı ' + sec((f.tmap.lost || 0) * (f.tmap.unit || 1) / (f.tmap.scale || 1)) : '') + ' (aşağıdaki süre / zamanlar sayaç zamanıdır; imleç noktalarındaki MATView zamanı eşlenmiş zamandır)\n' : '') +
    'Çerçeve periyodu: ' + num(T * 1000) + ' ms (' + hz(1 / T) + ')' + (D.periodSet === false ? ' — Ayarlar’da tanımlı değil, VARSAYILAN 10 ms kullanıldı' : ''),
    'Çerçeve sayacı: ' + (D.counter ? D.counter + ' (kayıp çerçeveler sayaçtan hesaplanır)' : 'yok (çerçeveler art arda sayılır, kayıp çerçeve bilinemez)') + ' · kayıp çerçeve: ' + fmtCnt(D.lost || 0) + ' · atlanan bayt: ' + fmtCnt(D.skipped || 0) + (D.unknownId ? ' · tanınmayan çerçeve tipi: ' + fmtCnt(D.unknownId) : ''),
    'Sayaç: ' + (D.lostRaw != null ? fmtCnt(D.cntGlitch || 0) + ' bozuk okunmuş değer düzeltildi, ' + fmtCnt(D.cntLong || 0) + ' doğrulanmış uzun kesinti kayıp sayıldı' + (D.cntResets ? ', ' + fmtCnt(D.cntResets) + ' sayaç sıfırlanması' : '') + ' (kayıp ' + fmtCnt(D.lostRaw || 0) + ' → ' + fmtCnt(D.lost || 0) + ')' + (D.absBase ? ' · zaman sayaç değerinden başlar (' + fmtCnt(D.absBase) + ' × periyot)' : '') + ' · ' : 'sayaç düzeltmesi: değişiklik yok · ') + fmtCnt(D.cntDup || 0) + ' tekrar (zaman ilerlemedi) · ' + fmtCnt(D.cntJumps || 0) + ' makul olmayan sıçrama (kayıp sayılmadı) · kayıp kabul edilen en büyük boşluk ' + (D.cntMaxGap ? fmtCnt(D.cntMaxGap) + ' çerçeve = ' + sec(D.cntMaxGap * T) : '—'),
    'Çerçeve tipi: ' + (D.frameTypes || 1) + (D.types && D.types.length > 1 ? ' (' + D.types.map((t, i) => 'tip ' + (i + 1) + ': ' + fmtCnt(t.frames || 0)).join(', ') + ' çerçeve)' : '') + (D.packetsOk || D.packetsDropped ? ' · akış paketi: ' + fmtCnt(D.packetsOk || 0) + ' sağlam, ' + fmtCnt(D.packetsDropped || 0) + ' atılan' : ''), '');
  // birimler
  L.push('== Birimler (' + ss.units.length + ') ==');
  const rows = [];
  for (let ui = 0; ui < ss.units.length; ui++) {
    if (opt.prog) opt.prog(0.5 * ui / ss.units.length);
    const u = ss.units[ui]; let g = null; try { g = await rowT(ui); } catch (_) {}
    let gaps = 0, miss = 0, back = 0, dup = 0; if (g) for (let k = 1; k < g.length; k++) { const d = g[k] - g[k - 1]; if (d > 1) { gaps++; miss += d - 1; } else if (d === 0) dup++; else if (d < 0) back++; }
    rows[ui] = g;
    L.push('- ' + an(u.name) + ' · satır ' + fmtCnt(g ? g.length : u.rows) + ' (' + (ss.frames ? fmtNum(100 * (g ? g.length : u.rows) / ss.frames, 4) : '—') + '% çerçevede) · ilk / son çerçeve ' + (g && g.length ? fmtCnt(g[0]) + ' / ' + fmtCnt(g[g.length - 1]) : '—') +
      ' · süre ' + (g && g.length ? sec((g[g.length - 1] - g[0]) * T) : '—') + ' · boşluk ' + gaps + (miss ? ' (' + fmtCnt(miss) + ' çerçeve)' : '') + (dup ? ' · aynı çerçevede ' + dup + ' satır (sayaç tekrarı)' : '') + (back ? ' · GERİ GİDEN satır zamanı ' + back : '') + ' · ' + u.cols.length + ' sütun');
  }
  // çerçeve sayacı sütununun adım dağılımı
  { const ui = ss.units.findIndex(u => u.cols.some(c => c.counter)); if (ui >= 0) { const ci = ss.units[ui].cols.findIndex(c => c.counter);
      try { const v = (await cl.request('col', {sid: ss.id, u: ui, c: ci})).v, g = rows[ui]; L.push('', 'Çerçeve sayacı sütunu:'); mxStepLines(L, an(ss.units[ui].name) + '/frame_counter', v, g ? Float64Array.from(g, x => x * T) : null, num); } catch (_) {} } }
  // kayıp çerçeve boşluklarının dağılımı (her çerçevede gelen ilk birimin satırlarından)
  const gi = rows.findIndex(g => g && g.length && g.length === Math.max(...rows.map(x => (x && x.length) || 0)));
  if (gi >= 0) {
    const g = rows[gi], B = [[1, 1], [2, 9], [10, 99], [100, 999], [1000, Infinity]], cnt = B.map(() => [0, 0]), big = [];
    for (let k = 1; k < g.length; k++) { const d = Math.round(g[k] - g[k - 1] - 1); if (d < 1) continue; const b = B.findIndex(([a, z]) => d >= a && d <= z); if (b < 0) continue; cnt[b][0]++; cnt[b][1] += d; big.push([d, g[k - 1], k]); }
    big.sort((a, b) => b[0] - a[0]);
    L.push('', 'Kayıp çerçeve boşlukları (' + an(ss.units[gi].name) + ' satırlarına göre): ' + B.map(([a, z], i) => (z === Infinity ? '≥' + a : a === z ? a : a + '–' + z) + ' çerçeve: ' + cnt[i][0] + ' boşluk / ' + fmtCnt(cnt[i][1]) + ' çerçeve').join(' · '),
      'En büyük boşluklar: ' + (big.slice(0, 8).map(([d, f0, k]) => fmtCnt(d) + ' çerçeve (' + sec(d * T) + ') çerçeve ' + fmtCnt(f0) + ' sonrası, satır ' + fmtCnt(k)).join(' · ') || '—'));
    const dec = g.length, spanR = g[g.length - 1] - g[0] + 1; L.push('Satır no × periyot ile sayaç zamanı oranı: ' + fmtNum(spanR / Math.max(1, dec), 6) + ' (1 ise kayıp yok; büyükse sayaç zamanı çözülen çerçevelerden o kadar uzun)');
  }
  L.push('');
  // parametreler: MATView'in kullandığı zaman
  const modes = new Map(), lines = [];
  for (let ui = 0; ui < ss.units.length; ui++) {
    if (opt.prog) opt.prog(0.5 + 0.5 * ui / ss.units.length);
    const u = ss.units[ui], g = rows[ui] || [];
    for (const col of u.cols) {
      if (col.kind === 'bytes' || !col.n) continue;
      const spp = Math.max(1, col.perFrame | 0), expN = g.length * spp; let mode, t0 = null, t1 = null, why = '';
      let tc = null; if (col.ownT) { try { tc = (await cl.request('colt', {sid: ss.id, u: ui, c: col.i})).t; } catch (_) {} }
      if (col.ownT && tc && tc.length === col.n) { mode = 'kendi zamanı (koşullu / akış)'; t0 = tc[0] * T; t1 = tc[tc.length - 1] * T; }
      else if (col.ctx === 'frame' && !col.timeBad && !col.conditional && expN === col.n) { mode = 'birim satır zamanı' + (spp > 1 ? ' ×' + spp : ''); t0 = g[0] * T; t1 = (g[g.length - 1] + (spp - 1) / spp) * T; }
      else {
        mode = 'EŞİT ARALIKLA YAYILMIŞ (tüm kayıt süresine)'; t0 = 0; t1 = (col.n - 1) * ss.span * T / col.n;
        why = col.ownT ? 'kendi zamanı var ama uzunluğu farklı (' + (tc ? tc.length : '?') + ')' : col.timeBad ? 'zaman sütunu bozuk işaretli' : col.conditional ? 'koşullu, kendi zamanı yok' : col.ctx !== 'frame' ? col.ctx + ' bağlamı, kendi zamanı yok' : 'örnek sayısı satır × çerçeve başına örnek değil (' + fmtCnt(col.n) + ' ≠ ' + fmtCnt(g.length) + ' × ' + spp + ' = ' + fmtCnt(expN) + ')';
      }
      const dur = t1 - t0, rate = dur > 0 ? (col.n - 1) / dur : NaN, expRate = col.ctx === 'frame' && !col.conditional ? spp / T : NaN;
      modes.set(mode, (modes.get(mode) || 0) + 1);
      lines.push([mode.startsWith('EŞİT') ? 0 : 1, (mode.startsWith('EŞİT') ? '! ' : '  ') + an(u.name + '/' + col.name) + ' · ' + col.ctx + (col.conditional ? ' koşullu' : '') + ' · çerçeve başına ' + spp + ' · n=' + fmtCnt(col.n) + (col.ctx === 'frame' && !col.conditional ? ' (beklenen ' + fmtCnt(expN) + ')' : '') +
        '\n      zaman: ' + mode + (why ? ' — neden: ' + why : '') + ' · ' + sec(t0) + ' → ' + sec(t1) + ' · hız ' + hz(rate) + (isFinite(expRate) ? ' (çerçeveden beklenen ' + hz(expRate) + ')' : '')]);
    }
  }
  // saat parametresi arama: kayıtta zamanı taşıyan (artan) parametreler — MATLAB'de x ekseni olarak kullanılan zaman olabilir
  if (opt.clocks !== false) {
    const KW = /zaman|time|saat|s[uü]re|tick|clock|gps|utc|tow|epoch|stamp|msec|usec|(^|_)(t|ms|us|sec|sn)(_|\d|$)/i, cand = [];
    ss.units.forEach((u, ui) => { const g = rows[ui] || []; for (const col of u.cols) { if (col.kind === 'bytes' || col.counter || col.ctx !== 'frame' || col.conditional || (col.perFrame | 0) > 1 || col.n !== g.length || col.n < 100) continue; const kw = KW.test(col.name); cand.push([ui, col, kw]); } });
    // önce adı zamanla ilgili, sonra tamsayı, sonra ondalıklı
    cand.sort((a, b) => (b[2] - a[2]) || ((a[1].kind === 'f64') - (b[1].kind === 'f64'))); const pick = cand.slice(0, 300), found = [];
    for (const [ui, col, kw] of pick) {
      let v; try { v = (await cl.request('col', {sid: ss.id, u: ui, c: col.i})).v; } catch (_) { continue; }
      const g = rows[ui], n = v.length; let up = 0, dn = 0, eq = 0; for (let k = 1; k < n; k++) { const d = v[k] - v[k - 1]; if (d > 0) up++; else if (d < 0) dn++; else eq++; }
      if (!(up > n * 0.05 && dn <= Math.max(3, (up + dn) * 0.02))) continue;
      // doğrusal uyum: değer ↔ sayaç zamanı (g·T) ve ↔ satır zamanı (k·T); seyrek örnekle
      const fit = xf => { const st = Math.max(1, Math.floor(n / 20000)); let sx = 0, sy = 0, sxx = 0, sxy = 0, m = 0; for (let k = 0; k < n; k += st) { const x = xf(k), y = v[k]; if (!isFinite(y)) continue; sx += x; sy += y; sxx += x * x; sxy += x * y; m++; }
        const a = (m * sxy - sx * sy) / (m * sxx - sx * sx), b = (sy - a * sx) / m; let e = 0, q = 0; for (let k = 0; k < n; k += st) { const y = v[k]; if (!isFinite(y)) continue; e = Math.max(e, Math.abs(y - (a * xf(k) + b))); q++; } return {a, b, e}; };
      const fc = fit(k => g[k] * T), fr = fit(k => k * T);
      found.push({ui, col, kw, up, dn, n, fc, fr, v0: v[0], v1: v[n - 1]});
      if (found.length >= 25) break;
    }
    const unitName = a => { const r = Math.abs(a); return [[1, 's'], [1e3, 'ms'], [1e6, 'µs'], [1e-3, 'ks'], [100, '10 ms'], [10, '100 ms']].map(([k, u]) => [Math.abs(Math.log10(r / k)), u]).sort((x, y) => x[0] - y[0])[0]; };
    L.push('== Saat / zaman taşıyan parametre adayları (' + found.length + ' bulundu, ' + pick.length + ' parametre tarandı) ==');
    if (!found.length) L.push('(kayıt boyunca düzenli artan parametre bulunamadı)');
    for (const r of found) {
      const uc = unitName(r.fc.a), ur = unitName(r.fr.a);
      L.push('- ' + an(ss.units[r.ui].name + '/' + r.col.name) + (r.kw ? ' (adı zamanla ilgili)' : '') + ' · ' + r.col.kind + ' · artan ' + fmtNum(100 * r.up / (r.n - 1), 4) + '%, azalan ' + r.dn +
        ' · ilk / son değer ' + num(r.v0) + ' / ' + num(r.v1) + ' (fark ' + num(r.v1 - r.v0) + ')',
        '    sayaç zamanına göre eğim ' + fmtNum(r.fc.a, 6) + ' birim/s' + (uc[0] < 0.03 ? ' ≈ ' + uc[1] + ' saati' : '') + ', en büyük sapma ' + num(r.fc.e) +
        ' · satır no × periyoda göre eğim ' + fmtNum(r.fr.a, 6) + ' birim/s' + (ur[0] < 0.03 ? ' ≈ ' + ur[1] + ' saati' : '') + ', en büyük sapma ' + num(r.fr.e));
    }
    if (found.length) L.push('  Yorum: bir saat parametresinin sayaç zamanına göre sapması küçükse MATView zamanı doğrudur; satır zamanına göre sapması küçükse sayaçtaki boşluklar gerçek kayıp değildir. Eğim saniyeden farklı çıkarsa (ör. 1,16) çerçeve periyodu ayarı yanlıştır.');
    L.push('');
    tlmDiagReport._clocks = found;
  }
  L.push('== Parametrelerin zamanı ==');
  for (const [k, n] of [...modes].sort((a, b) => (b[0].startsWith('EŞİT') ? 1 : 0) - (a[0].startsWith('EŞİT') ? 1 : 0))) L.push((k.startsWith('EŞİT') ? '! ' : '  ') + k + ': ' + n + ' parametre');
  if ([...modes.keys()].some(k => k.startsWith('EŞİT'))) L.push('  ! işaretliler kaydın tamamına eşit aralıkla yayılır: parametre kaydın yalnız bir bölümünde geliyorsa zamanı yanlış görünür.');
  L.push('');
  lines.sort((a, b) => a[0] - b[0]); const lim = 800;
  for (const [, s] of lines.slice(0, lim)) L.push(s);
  if (lines.length > lim) L.push('… ' + (lines.length - lim) + ' parametre daha');
  if (opt.cursors) {
    const P = S.plot, cs = (P.cursors || []).map((c, k) => [c, k]).filter(([c]) => c.tr && c.tr.ch && c.tr.ch.file === f);
    L.push('', '== İmleç noktaları (' + cs.length + ') ==');
    if (!cs.length) L.push('(bu kaydın kanallarında imleç yok)');
    const cnt = new Map(), dg = new Map();
    for (const [c, k] of cs) {
      const ch = c.tr.ch, col = ch.tlmCol, ui = ss.units.findIndex(u => u.cols.includes(col)), u = ss.units[ui], g = rows[ui] || [];
      const i = Math.max(0, Math.min(ch.n - 1, c.i != null ? c.i : Math.round(ch.timeIdx(c.x)))), spp = Math.max(1, col.perFrame | 0);
      L.push(P.cursorName(k) + ' · ' + an(ch.name) + ' (n=' + fmtCnt(ch.n) + ') · örnek ' + (i + 1) + ' (1 tabanlı) · MATView zamanı ' + sec(ch.t(i)) + ' · zaman kaynağı: ' + (ch.g ? (ch.g === g ? 'birim satır zamanı' : 'kendi zamanı') : 'eşit aralıkla yayılmış'));
      if (col.ownT) { try { const tc = (await cl.request('colt', {sid: ss.id, u: ui, c: col.i})).t; if (tc && tc[i] != null) L.push('  kendi zamanı: çerçeve ' + num(tc[i]) + ' → ' + sec(tc[i] * T)); } catch (_) {} }
      const row = col.ctx === 'frame' && !col.conditional ? Math.floor(i / spp) : null;
      if (row != null && g[row] != null) L.push('  birim satırı ' + (row + 1) + ': çerçeve ' + fmtCnt(g[row]) + ' → ' + sec(g[row] * T));
      const ci = u ? u.cols.findIndex(x => x.counter) : -1;
      if (ci >= 0 && row != null) { const key = ui + '/' + ci; if (!cnt.has(key)) { try { cnt.set(key, (await cl.request('col', {sid: ss.id, u: ui, c: ci})).v); } catch (_) { cnt.set(key, null); } }
        const v = cnt.get(key); if (v && v[row] != null) L.push('  çerçeve sayacı (frame_counter) bu satırda: ' + num(v[row])); }
      L.push('  eşit aralıklı yaymada olacak zaman: ' + sec(i * ss.span * T / ch.n) + ' · satır no × periyotta: ' + (row != null ? sec(row * T) : '—'));
      L.push('  çözücü zamanı (eşleme öncesi): ' + sec(ch.tRaw(i)));
      const M = f.tmap; if (M && M.xs) { const xr = ch.tRaw(i); let lo = 0, hi = M.n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (M.xs[m] < xr) lo = m + 1; else hi = m; }
        if (lo > 0 && Math.abs(M.xs[lo - 1] - xr) < Math.abs(M.xs[lo] - xr)) lo--;
        L.push('  zaman ekseni parametresi ' + an(M.src) + ' en yakın değeri (çözücü zamanı ' + sec(M.xs[lo]) + '): ham ' + (M.yr ? num(M.yr[lo]) : '—') + ' · ayıklanmış ' + num(M.ys[lo]));
        L.push(...tmapNear(M, lo, sec, num)); }
      let cv0 = null; { const cv = ci >= 0 && row != null && cnt.get(ui + '/' + ci); if (cv && cv[row] != null) cv0 = cv[row]; }
      // satırı olmayan (akış / koşullu) parametre: en uzun birimin aynı çözücü zamanındaki satırının sayacı
      if (cv0 == null && gi >= 0) { const gu = ss.units[gi], gc = gu ? gu.cols.findIndex(x => x.counter) : -1, g3 = rows[gi];
        if (gc >= 0 && g3 && g3.length) { const fr = ch.tRaw(i) / T; let lo = 0, hi = g3.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (g3[m] < fr) lo = m + 1; else hi = m; }
          const key = gi + '/' + gc; if (!cnt.has(key)) { try { cnt.set(key, (await cl.request('col', {sid: ss.id, u: gi, c: gc})).v); } catch (_) { cnt.set(key, null); } }
          const v = cnt.get(key); if (v && v[lo] != null) { cv0 = v[lo]; L.push('  çerçeve sayacı (en yakın satır ' + (lo + 1) + ', ' + an(gu.name) + '): ' + num(cv0)); } } }
      dg.set(c, {row, cnt: cv0});
      // saat adaylarının bu andaki değeri (aynı çerçeve: satır zamanından en yakın satır)
      for (const r of (tlmDiagReport._clocks || []).slice(0, 6)) {
        const g2 = rows[r.ui]; if (!g2 || !g2.length) continue; const fr = ch.tRaw(i) / T; let lo = 0, hi = g2.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (g2[m] < fr) lo = m + 1; else hi = m; }
        let v; try { v = (await cl.request('col', {sid: ss.id, u: r.ui, c: r.col.i})).v; } catch (_) { continue; }
        L.push('  saat adayı ' + an(ss.units[r.ui].name + '/' + r.col.name) + ' bu anda: ' + num(v[lo]));
      }
    }
    if (cs.length >= 2) {
      const a = cs[0][0], b = cs[cs.length - 1][0], ta = a.tr.ch.tRaw(a.i), tb = b.tr.ch.tRaw(b.i), da = dg.get(a) || {}, db = dg.get(b) || {};
      L.push('Fark (son − ilk imleç), kaynağa göre:', '  MATView (gösterilen' + (f.tmap ? ', zaman ekseni eşlemesiyle' : '') + '): ' + sec(b.tr.ch.t(b.i) - a.tr.ch.t(a.i)),
        '  çözücü zamanı (kayıplar dahil, eşleme öncesi): ' + sec(tb - ta));
      if (da.cnt != null && db.cnt != null) L.push('  ham çerçeve sayacı farkı × periyot: ' + sec((db.cnt - da.cnt) * T));
      if (da.row != null && db.row != null && a.tr.ch.g === b.tr.ch.g) L.push('  birim satır farkı × periyot (kayıp yok sayılırsa): ' + sec((db.row - da.row) * T));
      if (gi >= 0) { const g = rows[gi], lb = x => { let lo = 0, hi = g.length; while (lo < hi) { const m = (lo + hi) >> 1; if (g[m] < x) lo = m + 1; else hi = m; } return lo; };
        const ra = lb(ta / T), rb = lb(tb / T);
        L.push('Aynı aralıkta çözülen çerçeve: ' + fmtCnt(rb - ra) + ' → kayıplar sayılmasaydı fark ' + sec((rb - ra) * T) + ' · aradaki kayıp çerçeve: ' + fmtCnt(Math.round((tb - ta) / T) - (rb - ra))); }
    }
  }
  return L.join('\n');
}

/* ---------- Bir parametreyi dosyanın zaman ekseni yapmak ----------
   Ör. telemetrideki tick sayacı (×0,01 s) ya da saniye cinsinden saat alanı: dosyanın tüm kanalları bu parametrenin
   aynı andaki değerine göre zamanlanır (MATLAB'de plot(saat, x) ile aynı). Eşleme kanalın kendi (sayaç / t) zamanı
   üzerinden doğrusal yapılır; geri giden ya da sıçrayan değerler atılır. */
// işaretsiz sayaç taşması (2^8 / 2^16 / 2^24 / 2^32): geri dönüşler modülle açılır
function mxUnwrap(r) {
  const n = r.length; let mx = -Infinity; const st = []; for (let i = 0; i < n; i++) { const v = r[i]; if (v > mx && isFinite(v)) mx = v; if (i && st.length < 200000) { const q = v - r[i - 1]; if (q > 0) st.push(q); } }
  if (!st.length) return {r, W: 0, wraps: 0}; st.sort((a, b) => a - b); const s = st[st.length >> 1];
  const W = [2 ** 8, 2 ** 16, 2 ** 24, 2 ** 32].find(w => mx < w); if (!W || W < 4 * s) return {r, W: 0, wraps: 0};
  const out = new Float64Array(n); let acc = 0, wraps = 0;
  for (let i = 0; i < n; i++) { if (i) { const q = r[i] - r[i - 1]; if (q < 0 && q + W > 0 && q + W <= 3 * s) { acc += W; wraps++; } } out[i] = r[i] + acc; }
  return wraps ? {r: out, W, wraps} : {r, W: 0, wraps: 0};
}
// yaygın saat frekansları (Hz): ölçek önerisi = 1 / f
const MX_CLK = [1, 10, 100, 200, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1.6e7, 2e7, 2.5e7, 4e7, 5e7, 6.4e7, 8e7, 1.25e8, 1.5e8, 1.6e8, 2e8, 2.4e8, 2.5e8, 3e8, 1e9 / 3, 4e8, 4.8e8, 5e8, 6e8, 6.4e8, 8e8, 1e9];
function mxSuggestScale(rate) { if (!(rate > 0)) return 1; const f = MX_CLK.map(c => [Math.abs(Math.log(rate / c)), c]).sort((a, b) => a[0] - b[0])[0]; return f[0] < 0.25 ? 1 / f[1] : 1 / Number(rate.toPrecision(3)); }
async function timeFromChannel(ch, scale, offMode) {
  await ensureLoaded(ch); const n = ch.n, d = ch.data, xs = new Float64Array(n), raw = new Float64Array(n), ys = new Float64Array(n);
  for (let i = 0; i < n; i++) { xs[i] = ch.tRaw(i); raw[i] = (ch.del && ch.del[i]) ? NaN : Number(d[i]); }
  const uw = mxUnwrap(raw); for (let i = 0; i < n; i++) ys[i] = uw.r[i] * scale;
  const M = makeTimeMap(xs, ys, {src: ch.name, scale, off: 0, zero: offMode === 'zero', chan: ch}); M.wraps = uw.wraps; M.wrapW = uw.W; return M;
}
function timeAxisDlg(ch) {
  const f = ch.file; if (!f) return;
  busy('Parametre inceleniyor…', async prog => { prog.n(1);
    await ensureLoaded(ch); const n = ch.n, d = ch.data, sl = [], st = Math.max(1, Math.floor(n / 5000));
    for (let i = st; i < n; i += st) { const dx = ch.tRaw(i) - ch.tRaw(i - st), dy = Number(d[i]) - Number(d[i - st]); if (dx > 0 && isFinite(dy)) sl.push(dy / dx); }
    sl.sort((a, b) => a - b); const m = sl.length ? sl[sl.length >> 1] : NaN;
    const sug = Number(mxSuggestScale(m).toPrecision(10)), clk = m > 0 ? (1 / sug >= 1e6 ? fmtNum(1 / sug / 1e6, 6) + ' MHz' : 1 / sug >= 1e3 ? fmtNum(1 / sug / 1e3, 6) + ' kHz' : fmtNum(1 / sug, 6) + ' Hz') : '';
    const sc = h('input', {type: 'number', step: 'any', value: sug, style: 'width:10em'}), of = h('input', {type: 'number', step: 'any', value: fileOff(f), id: 'taAdd', style: 'width:10em'}), om = selIn('taOff', [['raw', 'Değerin kendisi (ör. açılıştan beri geçen süre)'], ['zero', 'İlk değer 0 olsun']], 'raw');
    const body = h('div', null,
      h('div', {class: 'note'}, `“${ch.name}” dosyanın zaman ekseni olur: ${f.name} içindeki tüm kanallar${(f.videos || []).length ? ', kamera kayıtları' : ''} ve ses oynatma bu parametrenin aynı andaki değerine göre zamanlanır (MATLAB’de bu parametreyle çizmek gibi).`),
      h('div', {class: 'note'}, isFinite(m) ? `Değer, şimdiki zamana göre saniyede ${fmtNum(m, 6)} artıyor (≈ ${clk} saat); önerilen ölçek ${sug} s (zaman = değer × ölçek). İşaretsiz sayaç taşmaları (ör. 32 bit) kendiliğinden açılır.` : 'Parametrenin değeri artmıyor; zaman olarak kullanılamayabilir.'),
      fr('Ölçek (s / birim)', sc), fr('Başlangıç', om), fr('Ofset (s)', of),
      h('div', {class: 'note'}, 'Ofset, eşleme kurulduktan sonra zamana eklenir (+ sağa, − sola kaydırır); eşlemeyi değiştirmez. Sonradan “Zamana ofset ekle…” ile de değiştirilebilir.'));
    modal('Zaman ekseni olarak kullan', body, [{t: 'Uygula', primary: true, fn: () => {
      const k = parseFloat(String(sc.value).replace(',', '.')); if (!(k > 0)) { toast('Ölçek pozitif olmalı'); return false; }
      const add = offParse(of.value); if (add == null) { toast('Ofset sayı olmalı'); return false; }
      busy('Zaman ekseni kuruluyor…', async prog => { prog.n(2);
        const M = await timeFromChannel(ch, k, sv('taOff')); timeChange(f, () => { f.tmap = M; }); timeOffsetSet(f, add, true);
        S.plot.fitAll(true); refreshAll(); renderTree();
        toast(`${f.name}: zaman ekseni “${ch.name}” × ${k} (${fmtCnt(M.n)} nokta${M.drop ? ', ' + fmtCnt(M.drop) + ' bozuk değer atlandı' : ''}${M.wraps ? ', ' + M.wraps + ' taşma açıldı' : ''}${M.resets ? ', ' + M.resets + ' sıfırlanma / sıçrama köprülendi' : ''}${add ? ', ofset ' + offTxt(add) : ''})`, 9000, {t: 'Geri al', fn: () => timeAxisReset(f)});
      });
    }}, {t: 'Vazgeç'}]);
  });
}
/* ---------- Zamana ofset ekleme ----------
   Dosyanın tüm kanallarının zamanına sabit saniye eklenir. Zaman ekseni eşlemesi varsa ona dokunulmaz: ofset eşlenmiş zamanın
   üstüne eklenir. Değer mutlaktır (0 = ofset yok). Aynı dosyadan türetilen kanallar ve kamera kaydı birlikte kayar. */
const offTxt = s => (s > 0 ? '+' : '') + fmtNum(s, 9) + ' s';
function offParse(v) { v = String(v).trim().replace(',', '.'); if (v === '') return 0; const x = Number(v); return isFinite(x) ? x : null; }
/* Dosyanın zamanı değişirken (eşleme / ofset) zamana bağlı her şey verisiyle birlikte taşınır: imleçler, akustik işaretleri ve
   gürültü aralığı, test fazları, kamera ve ses konum çizgisi. fn: değişikliği yapar. */
function timeChange(f, fn) {
  const R = offRefOf(f), mine = ch => ch && (ch.file === f || (R && (ch.offRef === R || ch.srcOff === R)));
  const pin = (ch, t) => { const i = ch.timeIdx(t); return () => ch.t(i); }, move = [];   // zaman → örnek; sonra örnek → yeni zaman
  for (const c of S.plot.cursors) if (c.tr && mine(c.tr.ch)) { const g = c.i != null && Math.abs(c.tr.ch.t(c.i) - c.x) < 1e-9 ? () => c.tr.ch.t(c.i) : pin(c.tr.ch, c.x); move.push(() => { c.x = g(); }); }
  const M = S.acMarks; if (M && mine(M.ch)) for (const m of M.speech.concat(M.events)) for (const k of ['t0', 't1', 'tp']) if (m[k] != null) { const g = pin(M.ch, m[k]); move.push(() => { m[k] = g(); }); }
  const N = S.acNoise, nc = (S.audio && S.audio.ch) || (M && M.ch) || (activeTrace() || {}).ch;
  if (N && nc && mine(nc)) { const a = pin(nc, N[0]), b = pin(nc, N[1]); move.push(() => { S.acNoise = [a(), b()]; $('#acN0').value = +S.acNoise[0].toPrecision(10); $('#acN1').value = +S.acNoise[1].toPrecision(10); }); }
  const L = S.levels; if (L && L.ch && mine(L.ch)) move.push(() => { for (const q of L.segs) { q.t0 = L.ch.t(L.a + q.i0); q.t1 = L.ch.t(L.a + q.i1); } });
  fn(); for (const g of move) g();
  if (S.plot.sel) S.plot.clearSelection();
  if (L && L.ch && mine(L.ch)) { phBands(); phaseTable(); }
  if (M || N) { acMarksUI(); acBands(); }
  const A = S.audio; if (A && A.buf && !A.stopped && mine(A.ch)) S.plot.playhead = acT(A, acPos());
  CAMV.retime(f); S.plot.invalidate();
}
function timeOffsetSet(f, s, quiet) {
  const R = offRefOf(f); if (!R) return 0; const d = s - R.s; if (!d) return 0;
  timeChange(f, () => { R.s = s; for (const c of (S.derived && S.derived.channels) || []) if (!c.offRef && c.srcOff === R) c.t0 += d; });   // penceresi / hızı farklı türetilmiş kanallar başlangıcı kopyalamıştır: onlar da kayar
  if (quiet) return d;
  // görünüm korunur; kayan veri ekranın dışında kaldıysa sığdırılır
  const ts = S.plot.axes.flatMap(ax => ax.traces.filter(t => t.ch && t.ch.data).map(t => t.ch.t(0) < ax.xlim[1] && t.ch.t(t.ch.n - 1) > ax.xlim[0]));
  if (ts.length && !ts.some(Boolean)) S.plot.fitAll(true); refreshAll(); renderCursorPanel(S.plot); return d;
}
function timeOffsetDlg(f) {
  if (!f || f.derived) return; const old = fileOff(f), c0 = f.channels.find(c => c.data) || f.channels[0];
  const inp = h('input', {type: 'number', step: 'any', value: old, id: 'toVal', style: 'width:11em'}), set = v => { inp.value = +v.toPrecision(12); }, cur = () => offParse(inp.value) || 0;
  const cs = S.plot.cursors, q = [c0 ? btn('İlk örnek 0 s olsun', () => set(old - c0.t(0))) : null, btn('Ofseti kaldır', () => set(0))];
  if (cs.length > 1) q.unshift(btn(`${S.plot.cursorName(0)} → ${S.plot.cursorName(1)} (${offTxt(cs[1].x - cs[0].x)})`, () => set(old + cs[1].x - cs[0].x)));
  const step = v => btn((v > 0 ? '+' : '−') + String(Math.abs(v)).replace('.', ','), () => set(cur() + v));
  modal('Zamana ofset ekle', h('div', null,
    h('div', {class: 'note'}, `${f.name}: ${f.channels.length ? 'tüm kanalların' + ((f.videos || []).length ? ' ve kameranın' : '') : 'videonun'} zamanına bu kadar saniye eklenir (+ sağa, − sola kaydırır). Veri değerleri değişmez.` + (f.tmap ? ` Zaman ekseni eşlemesi (“${f.tmap.src}”) korunur, ofset onun üstüne eklenir.` : '')),
    fr('Ofset (s)', inp), h('div', {class: 'btns'}, ...[-1, -0.1, -0.01, 0.01, 0.1, 1].map(step)), h('div', {class: 'btns'}, ...q.filter(Boolean)),
    h('div', {class: 'note'}, cs.length > 1 ? 'İmleç düğmesi: bu dosyadaki olay birinci imleçte, eşleşmesi gereken an ikinci imleçteyse ikisini çakıştırır.' : 'İpucu: başka bir kayıtla çakıştırmak için birinci imleci bu dosyadaki olaya, ikinci imleci diğer kayıttaki aynı olaya koyup bu pencereyi açın; farkı tek düğmeyle ekler.')),
  [{t: 'Uygula', primary: true, fn: () => {
    const v = offParse(inp.value); if (v == null) { toast('Ofset sayı olmalı'); return false; }
    timeOffsetSet(f, v); renderTree(); toast(f.name + (v ? ': zaman ofseti ' + offTxt(v) : ': zaman ofseti yok'), 7000, v === old ? null : {t: 'Geri al', fn: () => { timeOffsetSet(f, old); renderTree(); }});
  }}, {t: 'Vazgeç'}]);
}
function timeAxisReset(f) { if (!f || !f.tmap) return; timeChange(f, () => { f.tmap = null; }); S.plot.fitAll(true); refreshAll(); renderTree(); toast(f.name + ': dosyanın kendi zamanına dönüldü'); }
