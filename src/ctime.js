/* ---------- Analizler için gerçek zaman ----------
   Kanalın örnekleri bellekte art ardadır; kayıp paket, düzensiz zaman ve "dosyanın zaman ekseni yap" eşlemesi yalnız zamanı değiştirir.
   Spektrum, FRF, SRS … eşit aralıklı veri ister. anaSeg örnekleri gerçek zamanlarına göre ızgaraya yerleştirir: eksik örnekler
   doğrusal doldurulur ve işaretlenir (bad), Welch çok dolgulu bölütü ortalamaya katmaz. Zaman eşlemesinin kendisi burada DEĞİŞMEZ, yalnız okunur. */
// [a, b) aralığında örneklerin gerçek hızı ve boşlukları → {fs, runs: [{i0, i1, miss}] (miss: parçadan önceki eksik örnek), lost, irregular}
function chanRuns(ch, a, b) {
  const M = ch.tmapOf(), one = {fs: ch.fs, runs: [{i0: a, i1: b, miss: 0}], lost: 0, irregular: false}; if ((!ch.g && !M) || b - a < 3) return one;
  const spp = ch.g && Number.isInteger(ch.spp) ? ch.spp : 1, k0 = Math.floor(a / spp), k1 = Math.ceil(b / spp), m = k1 - k0, g = ch.g; if (m < 2) return one;
  const raw = spp > 1 ? k => ch.t0 + g[k] * ch.Tpkt : g && ch.spp === 1 ? k => ch.t0 + g[k] * ch.Tpkt : k => ch.tRaw(k), D = new Float64Array(m - 1);
  let exact = !M; { let j = 0, prev = 0; const X = M && M.xs, Y = M && M.ys, N = X ? X.length : 0;
    for (let i = 0; i < m; i++) { let v = raw(k0 + i); if (M) { if (N > 1) { while (j < N - 2 && X[j + 1] <= v) j++; const d = X[j + 1] - X[j]; v = d > 0 ? Y[j] + (Y[j + 1] - Y[j]) * (v - X[j]) / d : Y[j]; } else v = M.fwd(v); } if (i) { D[i - 1] = v - prev; if (exact && spp === 1 && g && !Number.isInteger(g[k0 + i])) exact = false; } prev = v; } }
  let nom = spp / ch.fs, thr = 0.5 * nom;
  if (!exact) {
    const st = Math.max(1, Math.floor(D.length / 100000)), sm = []; for (let i = 0; i < D.length; i += st) sm.push(D[i]); sm.sort((p, q) => p - q); const med = sm[sm.length >> 1], p90 = () => { const r = sm.map(v => Math.abs(v - nom)).sort((p, q) => p - q); return r[Math.floor(r.length * 0.9)]; };
    nom = med; let J = p90(); if (!(nom > 0) || J > 0.1 * nom) { const W = Math.min(16, D.length), w = []; let s = 0; for (let i = 0; i < D.length; i++) { s += D[i]; if (i >= W) s -= D[i - W]; if (i >= W - 1 && i % st === 0) w.push(s / W); } w.sort((p, q) => p - q); nom = w[w.length >> 1]; if (!(nom > 0)) return Object.assign(one, {irregular: true}); }
    for (let it = 0; it < 3; it++) { J = p90(); thr = Math.max(0.5 * nom, 1.5 * J); let s = 0, c = 0; for (let i = 0; i < D.length; i++) if (D[i] - nom <= thr) { s += D[i]; c++; } if (!c || !(s > 0)) break; const nx = s / c, done = Math.abs(nx - nom) < 1e-9 * nom; nom = nx; if (done) break; }
    thr = Math.max(0.5 * nom, 1.5 * p90());
  }
  let fs = spp / nom; if (Math.abs(fs / ch.fs - 1) < 1e-5) fs = ch.fs; const runs = []; let i0 = a, miss = 0, lost = 0;
  for (let i = 0; i < D.length; i++) if (D[i] - nom > thr) { const at = (k0 + i + 1) * spp; if (at <= a || at >= b) continue; const q = Math.round((D[i] - nom) * spp / nom); if (q < 1) continue; runs.push({i0, i1: at, miss}); i0 = at; miss = q; lost += q; }
  runs.push({i0, i1: b, miss}); return {fs, runs, lost, irregular: runs.length > 50 && runs.length > 0.3 * m};
}
// analiz bölümü: {x, fs, t0, bad (Uint8 | null: doldurulan örnek), fill (doldurulan oran), gaps, lost, del, squeezed, pick(y): özgün örneklere dönüş}
function anaSeg(ch, a, b, opt) {
  opt = opt || {}; const seg = DSP.segment(ch.data, ch.del, a, b), n = seg.length, R = chanRuns(ch, a, b), d = ch.data, del = ch.del; let nb = 0;
  for (let i = a; i < b; i++) if ((del && del[i]) || !isFinite(d[i])) nb++;
  const base = {fs: R.fs, t0: ch.t(a), gaps: R.runs.length - 1, lost: R.lost, del: nb, irregular: R.irregular, name: ch.name}, isBad = i => (del && del[a + i]) || !isFinite(d[a + i]) ? 1 : 0;
  if (R.runs.length === 1) { let bad = null; if (nb) { bad = new Uint8Array(n); for (let i = 0; i < n; i++) bad[i] = isBad(i); } return Object.assign(base, {x: seg, bad, fill: n ? nb / n : 0, squeezed: false, pick: y => y}); }
  // çok uzun boşluk belleği doldurmasın: boşluk başına üst sınır (Welch bölütünden uzun kalır, iki yaka aynı bölüte girmez)
  let cap = opt.cap || 262144, tot = 0; const budget = Math.max(5e6, 3 * n); for (;;) { tot = 0; for (const r of R.runs) tot += Math.min(cap, r.miss); if (tot <= budget || cap <= 16) break; cap = Math.floor(cap / 2); }
  const N = n + tot, x = new Float64Array(N), bad = new Uint8Array(N), off = []; let p = 0, sq = false;
  for (const r of R.runs) {
    const m = Math.min(cap, r.miss); if (m < r.miss) sq = true; const s0 = r.i0 - a, L = r.i1 - r.i0;
    if (m) { const u = x[p - 1], v = seg[s0]; for (let i = 0; i < m; i++) { x[p + i] = u + (v - u) * (i + 1) / (m + 1); bad[p + i] = 1; } p += m; }
    x.set(seg.subarray(s0, s0 + L), p); if (nb) for (let i = 0; i < L; i++) bad[p + i] = isBad(s0 + i); off.push([s0, p, L]); p += L;
  }
  return Object.assign(base, {x, bad, fill: (tot + nb) / N, squeezed: sq, pick: y => { const o = new Float64Array(n); for (const [s, q, L] of off) o.set(y.subarray(q, q + L), s); return o; }});
}
// sonucun yanında gösterilecek veri notu ('' = kusursuz); res: Welch / FRF sonucu
function anaNote(s, res) {
  const o = [], pc = v => '%' + (v < 0.001 ? '<0,1' : (100 * v).toFixed(1).replace('.', ',')); if (s.lost) o.push(`${fmtCnt(s.gaps)} zaman boşluğunda ${fmtCnt(s.lost)} eksik örnek`); if (s.del) o.push(`${fmtCnt(s.del)} silinmiş / geçersiz örnek`);
  if (o.length) o[o.length - 1] += ` (dolgu ${pc(s.fill)})`; if (res && res.skipped) o.push(`${fmtCnt(res.skipped)} bölüt dolgu fazla olduğu için dışarıda`);
  if (s.irregular) o.push('örnekleme düzensiz'); if (anaPoor(s, res)) o.push('SONUÇ GÜVENİLMEZ'); return o.join(' · ');
}
const anaPoor = (s, res) => !!(s.irregular || (res && res.forced));
function anaWarn(items) {   // [[ad, seg, sonuç]] → tek bildirim
  const L = items.map(([nm, s, r]) => [nm, anaNote(s, r), anaPoor(s, r)]).filter(q => q[1]); if (!L.length) return;
  toast((L.some(q => q[2]) ? 'UYARI — ' : 'Eksik veri dikkate alındı — ') + L.slice(0, 3).map(q => q[0] + ': ' + q[1]).join(' | ') + (L.length > 3 ? ` | +${L.length - 3} kanal` : ''), L.some(q => q[2]) ? 10000 : 6000);
}
// kanalları ortak gerçek zamanda hizalar: ranges = [[a, b]…] → {segs, n, fs, delay: [ızgara içi kalan gecikme (s)], bad}
function anaAlign(chs, ranges) {
  let ts = -Infinity, te = Infinity; chs.forEach((c, i) => { const [a, b] = ranges[i]; ts = Math.max(ts, c.t(a)); te = Math.min(te, c.t(Math.max(a, b - 1))); });
  if (!(te > ts)) throw new Error('Kanalların ortak zaman aralığı yok: ' + chs.map(c => c.name).join(', '));
  const delay = [], segs = chs.map((c, i) => { const h = 0.5 / c.fs, a = Math.max(ranges[i][0], Math.ceil(c.timeIdx(ts - h) - 1e-6)), b = Math.min(ranges[i][1], Math.floor(c.timeIdx(te + h) + 1e-6) + 1), s = anaSeg(c, a, b, {cap: 1e8}); if (s.squeezed) throw new Error(c.name + ': kayıtta çok uzun boşluk var; aralığı daraltın'); s.a = a; return s; });
  const at = segs.map(s => s.t0), t0 = Math.max(...at), fs = segs[0].fs;   // başı eksik olan kanal varsa hepsi oradan başlar
  segs.forEach((s, i) => { const k = Math.max(0, Math.round((t0 - at[i]) * s.fs)); if (k) { s.x = s.x.subarray(k); if (s.bad) s.bad = s.bad.subarray(k); s.pick = null; } const dl = at[i] + k / s.fs - t0; delay.push(Math.abs(dl) * fs < 1e-6 ? 0 : dl); });
  const n = Math.min(...segs.map(s => s.x.length)); let bad = null; for (const s of segs) { s.x = s.x.slice(0, n); if (s.bad) { s.bad = s.bad.slice(0, n); if (!bad) bad = new Uint8Array(n); for (let i = 0; i < n; i++) if (s.bad[i]) bad[i] = 1; } }
  return {segs, n, fs, delay, bad, t0};
}
// kaynağın bir bölümünden türetilen kanal: örnekler kaynaktaki gerçek zamanlarını korur (boşluklar ve zaman eşlemesi dahil)
function derTiming(c, src, i0) {
  if (!src || (!src.g && !src.tmapOf()) || i0 + c.n > src.n) return; const dt = src.g ? src.Tpkt / src.spp : src.dtS, t0 = src.tRaw(i0), g = new Float64Array(c.n); for (let i = 0; i < c.n; i++) g[i] = (src.tRaw(i0 + i) - t0) / dt;
  c.t0 = t0; c.g = g; c.spp = 1; c.Tpkt = dt; c.dtS = dt; c.tmap = src.tmapOf(); c.offRef = src.offRef || offRefOf(src.file); c.srcOff = null;
}
/* ---------- Oturum: kanalı dosyasıyla birlikte tanıma ---------- */
function chRef(c) {
  const f = c.file, same = allFiles().filter(q => q.name === f.name && (q.size || 0) === (f.size || 0)), nm = f.channels.filter(q => q.name === c.name);
  return {n: c.name, f: f.derived ? null : f.name, z: f.size || 0, o: Math.max(0, same.indexOf(f)), k: Math.max(0, nm.indexOf(c))};
}
// kayıttaki dosya → açık dosya: ad + boyut + sıra; boyut tutmuyorsa yalnız adı tek olan
function fileByRef(r) { const A = allFiles().filter(f => !f.derived && f.name === r.f), B = r.z ? A.filter(f => (f.size || 0) === r.z) : A; return B.length ? B[Math.min(r.o || 0, B.length - 1)] : A.length === 1 ? A[0] : null; }
// ref (3.09+) ya da yalnız ad (eski oturum); pick: belirsiz adlar için kullanıcının seçtiği dosya
function chByRef(r, pick) {
  if (r == null) return null; if (typeof r === 'string') { const A = chAllByName(r); return A.length < 2 ? A[0] || null : pick ? A.find(c => c.file === pick) || null : null; }
  if (r.f === null) return S.derived ? S.derived.channels.find(c => c.name === r.n) || null : null;
  const f = fileByRef(r); if (!f) return null; const A = f.channels.filter(c => c.name === r.n || c.origName === r.n); return A[Math.min(r.k || 0, A.length - 1)] || null;
}
function chAllByName(nm) { const o = []; for (const f of allFiles()) for (const c of f.channels) if (c.name === nm) o.push(c); return o; }
// eski oturum + aynı adlı kanallar: hangi dosyaya ait olduğu kayıtta yok → sor
function sessAsk(names) {
  const fs_ = [...new Set(names.flatMap(n => chAllByName(n).map(c => c.file)))].filter(f => !f.derived);
  return new Promise(res => { let done = false; const end = v => { if (!done) { done = true; res(v); } }, sel = h('select', {id: 'sessPick'}, ...fs_.map((f, i) => h('option', {value: i}, f.name)));
    modal('Oturum hangi dosyaya ait?', h('div', null, h('div', {class: 'note'}, `Bu oturum eski bir sürümde kaydedilmiş ve dosya bilgisini içermiyor. ${names.length} kanal adı birden çok açık dosyada var (${names.slice(0, 3).join(', ')}${names.length > 3 ? '…' : ''}). Silinen noktalar ve grafikler seçtiğiniz dosyaya uygulanır.`), fr('Dosya', sel)),
      [{t: 'Bu dosyaya uygula', primary: true, fn: () => end(fs_[+sel.value])}, {t: 'Bu kanalları atla', fn: () => end(null)}]); const x = $('#mclose').onclick; $('#mclose').onclick = () => { x(); end(null); }; });
}
