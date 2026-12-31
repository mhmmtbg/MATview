/* Veri modeli: Kanal, zaman haritası, piramit, maskeleme, dosya içe aktarma */
const KIND = {
  ac: {name: 'Akustik', ylabel: 'Akustik', color: '#0072BD'}, vib: {name: 'Titreşim', ylabel: 'Titreşim', color: '#D95319'},
  temp: {name: 'Sıcaklık', ylabel: 'Sıcaklık', color: '#A2142F'}, press: {name: 'Basınç', ylabel: 'Basınç', color: '#7E2F8E'},
  strain: {name: 'Gerinim', ylabel: 'Gerinim', color: '#77AC30'}, volt: {name: 'Gerilim', ylabel: 'Gerilim', color: '#EDB120'},
  curr: {name: 'Akım', ylabel: 'Akım', color: '#4DBEEE'}, pos: {name: 'Konum/Açı', ylabel: 'Konum/Açı', color: '#5b7c99'},
  feat: {name: 'Özellik / Sütun', ylabel: '', color: '#5b7c99'}, state: {name: 'Durum/Bit', ylabel: 'Durum', color: '#8b929b'}, other: {name: 'Diğer', ylabel: '', color: '#8b929b'}, spec: {name: 'Spektrum (UNV)', ylabel: '', color: '#b58900'}, calc: {name: 'Türetilmiş', ylabel: '', color: '#2aa198'}
};
function kindOf(full, rest) {
  const s = rest.toLowerCase();
  if (/_related$/.test(s)) return 'other';
  if (/cbit|_bit_|bit_|^tm/.test(s)) return 'state';
  for (const t of s.split(/[_\s.\/]+/)) {   // önek olsa da (BIRIM_alt1_ts11_X) as/ts/ss/hs/bs/pbs/gs + sayı kısaltmaları
    if (/^as\d/.test(t)) return 'ac'; if (/^ts\d/.test(t)) return 'vib'; if (/^(ss|hs)\d/.test(t)) return 'temp'; if (/^p?bs\d/.test(t)) return 'press'; if (/^gs\d/.test(t)) return 'strain';
  }
  if (/^as\d/.test(s)) return 'ac';
  if (/^ts/.test(s)) return 'vib';
  if (/^(ss|hs)\d/.test(s)) return 'temp';
  if (/^p?bs/.test(s)) return 'press';
  if (/^gs\d/.test(s)) return 'strain';
  if (/^(cnt|tmp)$/.test(s)) return 'other';
  if (/tsens|temp|sicak/.test(s)) return 'temp';
  if (/volt|gerilim|_v$|supply.*v/.test(s) && !/akim|current/.test(s)) return 'volt';
  if (/akim|current|_a$/.test(s)) return 'curr';
  if (/pos|enc|deg|angle|aci/.test(s)) return 'pos';
  if (/cbit|bit|state|cntr|durum|^tm$/.test(s)) return 'state';
  return 'other';
}

const PYR_B = 32;
/* Zaman eşlemesi: bir parametrenin değerleri (ölçek / ofsetle) dosyanın yeni zamanı olur. xs: kanalın kendi (eski) zamanı,
   ys: parametre değeri × ölçek + ofset; ikisi de artan tutulur (tekil bozuk değerler atılır, geri gitmede süreklilik korunur, ileri sıçrama boşluktur). Arada doğrusal,
   uçlarda son parçanın eğimiyle. fwd: eski → yeni, inv: yeni → eski. */
/* Sayaç temizleme (telemetri modülündeki cntLane / cntClean ile aynı kod; test/t_tlmcnt.js eşliği denetler) */
function cntLane(u, n, tol, W) {
  // u: açılmış sayaç; dönen on[k] = 1: hatta
  var r = new Float64Array(n), on = new Uint8Array(n), irr = new Uint8Array(n), k, j;
  for (k = 0; k < n; k++) r[k] = u[k] - k;
  for (k = 1; k < n; k++) if (Math.abs(r[k] - r[k - 1]) > tol) { irr[k] = 1; irr[k - 1] = 1; }
  // düzensizliğe W'dan uzak çerçeveler doğrudan hattadır
  var near = new Uint8Array(n), last = -1e9;
  for (k = 0; k < n; k++) { if (irr[k]) last = k; if (k - last <= W) near[k] = 1; }
  last = 1e18; for (k = n - 1; k >= 0; k--) { if (irr[k]) last = k; if (last - k <= W) near[k] = 1; }
  var buf = new Float64Array(W);
  function med(a, b) { var m = 0; for (var q = a; q < b; q++) buf[m++] = r[q]; if (m < 3) return NaN; var s = buf.subarray(0, m).sort(); return s[m >> 1]; }
  for (k = 0; k < n; k++) {
    if (!near[k]) { on[k] = 1; continue; }
    var L = med(Math.max(0, k - W), k), R = med(k + 1, Math.min(n, k + 1 + W));
    if (L !== L && R !== R) on[k] = 1;
    else if ((L === L && Math.abs(r[k] - L) <= tol) || (R === R && Math.abs(r[k] - R) <= tol)) on[k] = 1;
  }
  return on;
}
function cntClean(u, maxGap) {
  var n = u.length, k, q;
  var ps = []; for (k = 1; k < n && ps.length < 200000; k++) { var q0 = u[k] - u[k - 1]; if (q0 > 0 && q0 <= maxGap) ps.push(q0); }
  ps.sort(function (x, y) { return x - y; });
  var P = ps.length ? ps[Math.floor(ps.length * 0.9)] : 1;
  var on = cntLane(u, n, Math.max(0.5, P - 0.5) + (P - 1) * 6, 12), T = new Float64Array(n), glitch = 0, lost = 0, longGaps = 0, resets = 0, shift = 0, a = -1;
  // hattaki çerçeve geri gidiyorsa ya da ileri sıçrıyorsa sonraki çerçeveler karar verir: geri gitme ancak neredeyse hepsi yeni
  // değerden sürerse sıfırlanmadır; tek bit hatasına benzeyen sapmada 64 çerçeve içinde eski dizi 2 kez görülürse bozuk değerdir
  // (yarı yarıya bozulan bitte iki hat da "hatta" görünebilir)
  var accK = new Int32Array(n), accN = 0;   // güvenilen (kabul edilen) çerçeveler
  function votes(k, ref, N) { var up = 0, all = 0; for (var j = k + 1; j < n && all < N; j++) { all++; if (u[j] + shift >= ref) up++; } return { up: up, all: all }; }
  // tek bit hatası: beklenenden sapma 2'nin bir kuvvetine (≥ 8) yakın
  function bitLike(x) { x = Math.abs(x); if (x < 6) return false; var p2 = Math.pow(2, Math.round(Math.log(x) / Math.LN2)); return Math.abs(x - p2) <= Math.max(2 * P + 2, x / 64); }
  for (k = 0; k < n; k++) {
    var v = u[k] + shift;
    if (a >= 0) {
      var d = v - T[a], g = k - a, dev = d - g;
      // hat dışı görünse de önceki güvenilen değerden olağan adımla sürüyorsa kabul (bozuk değerler çoğunlukta olabilir)
      if (!on[k] && !(d >= g && d <= g * P + 6)) { glitch++; continue; }
      if (d < 0) {
        var vb = votes(k, T[a], bitLike(dev) ? 64 : 12);
        if (vb.all && (bitLike(dev) ? vb.up >= 2 : vb.up * 5 > vb.all)) { glitch++; continue; }   // eski dizi sürüyor: bozuk değer
        // bozuk bir kesimden (ör. sayacın kısa süre anlamsız artması) sonra eski diziye dönüş: bu değer daha önce güvenilen bir
        // çerçeveden olağan ilerlemeyle sürüyorsa aradaki kesim bozuktur, geri alınır
        var rb = -1; for (var bi = accN - 1; bi >= 0 && k - accK[bi] <= 3000; bi--) { var b0 = accK[bi], dv0 = v - T[b0]; if (dv0 >= 0 && dv0 <= (k - b0) * Math.max(P, 2) + 10) { rb = b0; break; } }
        if (rb >= 0) { while (accN && accK[accN - 1] > rb) accN--; glitch += k - rb - 1; a = rb; g = k - a; }
        else { v = T[a] + g; shift = v - u[k]; resets++; }   // sıfırlanma / geri gitme: kesintisiz devam
      } else if (dev > P) {
        var vf = votes(k, v - P, 12);
        if (vf.all && (vf.up * 2 < vf.all || (bitLike(dev) && vf.up < vf.all))) { glitch++; continue; }   // sonrakiler bu değerden sürmüyor: bozuk
        lost += dev; if (dev > maxGap) longGaps++;
      } else if (dev > 0) lost += dev;
      for (var q = a + 1; q < k; q++) T[q] = T[a] + (q - a) * (v - T[a]) / g;   // aradaki bozuk çerçeveler
    } else { if (!on[k]) { glitch++; continue; } for (q = 0; q < k; q++) T[q] = v - (k - q); }
    T[k] = v; a = k; accK[accN++] = k;
  }
  if (a < 0) { for (k = 0; k < n; k++) T[k] = u[0] + k; } else for (q = a + 1; q < n; q++) T[q] = T[a] + (q - a);
  return { T: T, glitch: glitch, lost: lost, longGaps: longGaps, resets: resets };
}
/* "Zaman ekseni yap" eşlemesi için sayaç temizleme (yalnız MATView). Hatlar HAM ZAMANA göre sapmayla bulunur:
   r = u - m·x (u: sayaç / olağan adım, x: kanalın kendi zamanı, m: ortanca hız); ham zaman kayıp çerçeveleri ve düzensiz örneklemeyi
   zaten içerdiğinden gerçek hat düz kalır. Kararlı kesimlerden biri eski bir hatta geri dönüyorsa aradakiler süresi ne olursa olsun
   bozuktur (ör. bir bitin dakikalarca yarı yarıya yüksek okunması; cntClean'in 3000 örneklik geri dönüş sınırı burada kalıcı sahte
   sıçrama bırakıyordu). Hat değişimlerinde sayacın kendisine bakılır: geri gittiyse sıfırlanma (süreklilik korunur), ham zamandan
   fazla ilerlediyse gerçek kayıp (boşluk), olağan ilerlediyse ham zamandaki boşluk (sayaç izlenir). Dönüş: cntClean ile aynı. */
function cntCleanMap(u, maxGap, x, unit) {
  // telemetri çözücüsü: bağımsız zaman yok; "zaman" çerçeve sırasıdır (hız = çerçeve başına sayaç artışı), çözücüye özgü kurallar açılır
  let dec = false; if (!x) { x = new Float64Array(u.length); for (let k = 0; k < x.length; k++) x[k] = k; dec = true; }
  // hız iki geçişte: 64 örneklik pencerelerin ortancası (kaba; basamaklı sayaçta nicemlenmiş) → geniş kayma payıyla ana hat →
  // ana hattın kabul edilen örneklerinden doğrusal uydurma (kesin) → sıkı payla son geçiş. Donmuş sayaç (%100 sapma) iki geçişte de elenir.
  const n = u.length; let m0 = 1;
  { const sl = [], L = Math.min(64, Math.max(1, n >> 3)), st = Math.max(1, Math.floor(n / 200000));
    for (let k = L; k < n; k += st) { const du = u[k] - u[k - L], dx = x[k] - x[k - L]; if (du > 0 && dx > 0) sl.push(du / dx); }
    sl.sort((p, q) => p - q); if (sl.length) m0 = sl[sl.length >> 1]; }
  // çözücüde hız çerçeve başına sabit: pencere ortancası kesin (ör. +1 → 1, 1/2 sırayla → 1,5); uydurma kayıplı hatta sapabilir
  if (dec) return cntCleanCore(u, maxGap, x, m0, 0, false, true);
  const p1 = cntCleanCore(u, maxGap, x, m0, 0.1, true, dec);
  let m1 = m0; const S = p1.longest;
  // uydurma ham zamandaki boşluklarda (gerçek ya da sahte kayıp) parçalara bölünür: her parça kendi ortalamasına göre (sahte boşluk
  // ana hatta kalsa da eğimi saptırmaz)
  if (S) { const dxs = []; for (let k = 1; k < n && dxs.length < 50000; k += Math.max(1, Math.floor(n / 50000))) { const d = x[k] - x[k - 1]; if (d > 0) dxs.push(d); }
    dxs.sort((p, q) => p - q); const gapX = 5 * (dxs.length ? dxs[dxs.length >> 1] : Infinity);
    let Sxx = 0, Sxu = 0, c = 0, a0 = -1, sx = 0, su = 0, sxx = 0, sxu = 0, cs = 0, x0 = 0, u0 = 0;
    const flush = () => { if (cs > 1) { Sxx += sxx - sx * sx / cs; Sxu += sxu - sx * su / cs; c += cs; } sx = su = sxx = sxu = cs = 0; };
    for (const R of S.parts) for (let k = R.a; k < R.b; k++) {
      if (k === R.a || a0 < 0 || x[k] - x[k - 1] > gapX || x[k] <= x[k - 1]) { flush(); x0 = x[k]; u0 = u[k]; a0 = k; }
      const xx = x[k] - x0, uu = u[k] - u0; sx += xx; su += uu; sxx += xx * xx; sxu += xx * uu; cs++; }
    flush(); if (c > 8 && Sxx > 0) { const m = Sxu / Sxx; if (m > 0 && Math.abs(m / m0 - 1) < 0.2) m1 = m; } }
  return cntCleanCore(u, maxGap, x, m1, 2e-4, false, dec, unit);
}
function cntCleanCore(u, maxGap, x, mU, DRIFT, wantStack, dec, unit) {
  const n = u.length;
  const X = k => x ? x[k] * mU : k;   // beklenen sayaç ilerlemesi
  const r = new Float64Array(n); for (let k = 0; k < n; k++) r[k] = u[k] - X(k);
  const dd = []; for (let k = 1; k < n && dd.length < 200000; k++) dd.push(Math.abs(r[k] - r[k - 1])); dd.sort((p, q) => p - q);
  const d50 = dd.length ? dd[dd.length >> 1] : 0, d75 = dd.length ? dd[Math.floor(dd.length * 0.75)] : 0;
  // tolerans: eşlemede ham zaman ile sayaç arasındaki titreşim (en az 2,5 sayım); çözücüde sayaç adımları (cntClean ile aynı formül)
  // tolerans: sapmanın olağan titreşimi; eşlemede ham zaman ↔ sayaç için en az 2,5 sayım, çözücüde (hız düzeltilmiş) en az 0,75
  // eşlemede çok bozuk kayıtta (örneklerin %20–40'ı bozuk) ardışık farkların yarısından çoğu bozuk değere değer: ortanca / %75
  // bozukluğun boyunu verir (tolerans saniyelerce büyür, bozuklar kabul edilir). Orada alt çeyrek (%25) temel alınır.
  const d25 = dd.length ? dd[dd.length >> 2] : 0;
  const tol = dec ? Math.max(0.75, 6 * d50, 2 * d75) : Math.max(2.5, 8 * d25), K = 4, DEPTH = 64;
  const slack = (ka, kb) => tol + DRIFT * Math.abs(X(kb) - X(ka));
  // kararlı kesimler: her örnek kesimin BAŞINA göre denetlenir (ardışık örneğe göre değil): donmuş / yanlış hızda ilerleyen sayaç
  // örnek başına az sapsa da birikir ve hat oluşturamaz; gerçek saat kayması için DRIFT payı
  const runs = []; let a = 0;
  for (let k = 1; k <= n; k++) if (k === n || Math.abs(r[k] - r[a]) > slack(a, k)) { runs.push({a, b: k, len: k - a}); a = k; }
  // kararlı kesimler yığını: yeni kesim son DEPTH kesimden birinin hattına dönüyorsa aradakilerin hepsi bozuk
  const isPow2 = v => { v = Math.abs(v); if (v < 8) return false; const p2 = Math.pow(2, Math.round(Math.log2(v))); return Math.abs(v - p2) <= tol + 1; };
  const near = (S, R) => Math.abs(r[R.a] - r[S.e]) <= slack(S.e, R.a), st = []; let lostIn = 0;
  // hat değeri → yığındaki kesim: DEPTH'ten eski kesimlere de anında dönüş (uzun, karışık bozuk kesimlerde yığın büyür)
  const hk = v => Math.round(v / (2 * tol)), lanes = new Map();
  const reg = i => { const E = st[i], k2 = hk(r[E.e]); let a2 = lanes.get(k2); if (!a2) lanes.set(k2, a2 = []); a2.push(E); };
  const findLane = R => { const k2 = hk(r[R.a]); let best = -1;
    for (const kk of [k2 - 1, k2, k2 + 1]) { const a2 = lanes.get(kk); if (!a2) continue;
      for (const E of a2) { const j = st.indexOf(E, Math.max(0, best + 1)); if (j > best && j < st.length - 1 && near(E, R)) best = j; } }
    return best; };
  for (const R of runs) {
    if (R.len < K) continue;
    if (st.length >= 2 && !near(st[st.length - 1], R)) {
      // aradakiler ancak dönülen hattan (yeni parça dahil) uzun değilse bozuktur: kısa bozuk hat uzun doğru hattı silemez
      // (ör. sahte boşluktan sonra 10 örnek bozuk, 290 doğru, 5 yine bozuk: ikinci bozuk parça "dönüş" sayılıp doğru kesim atılıyordu)
      const canPop = j => { let m = 0; for (let q = j + 1; q < st.length; q++) m += st[q].len; return m <= st[j].len + R.len; };
      const jh = findLane(R); if (jh >= 0 && jh < st.length - 1 - DEPTH) { if (canPop(jh)) st.length = jh + 1; }   // DEPTH'ten eski hat
      else for (let j = st.length - 2; j >= Math.max(0, st.length - 1 - DEPTH); j--) {
        if (near(st[j], R)) { if (canPop(j)) st.length = j + 1; break; }
        // çözücü kipinde (bağımsız zaman yok) bozuk kesim sürerken gerçek çerçeveler de kaybolmuş olabilir: gerçek hat biraz ileride
        // döner. Aradaki kesimlerin hepsi bu ilerlemeden çok büyük sapıyorsa (bit hatası gibi) onlar bozuktur; yeni kesim aynı hattır.
        if (dec) { const d = r[R.a] - r[st[j].e], ref = r[st[j].e], lim = 4 * Math.max(d, tol);
          // tam ±2^b ilerleme bit hatasıdır (ör. bit 11 → 2048 çerçeve sahte kayıp), gerçek kayıp sayılmaz
          if (d > tol && !isPow2(d) && canPop(j) && st.slice(j + 1).every(E => Math.abs(r[E.s] - ref) > lim && Math.abs(r[E.e] - ref) > lim)) { st.length = j + 1; st[j].fwd = (st[j].fwd || 0) + d; st[j].fwdAt = st[j].fwdAt || []; st[j].fwdAt.push(R.a); break; } }
      }
    }
    const top = st[st.length - 1];
    if (top && near(top, R)) { top.parts.push(R); top.e = R.b - 1; top.len += R.len; reg(st.length - 1); }
    else if (top && dec && top.fwdAt && top.fwdAt[top.fwdAt.length - 1] === R.a) { top.parts.push(R); top.e = R.b - 1; top.len += R.len; lostIn += r[R.a] - r[top.parts[top.parts.length - 2].b - 1]; reg(st.length - 1); }
    else { st.push({s: R.a, e: R.b - 1, len: R.len, parts: [R]}); reg(st.length - 1); }
  }
  // kayıt bozuk bir kesimle başlıyorsa: baştaki kısa kesim, ardından gelen daha uzun hatla bit hatası kadar farklıysa bozuk
  const bitLike = v => { v = Math.abs(v); if (v < 6) return false; const p2 = Math.pow(2, Math.round(Math.log2(v))); return Math.abs(v - p2) <= Math.max(4, v / 64); };
  while (st.length >= 2 && st[0].len < st[1].len && bitLike(r[st[1].s] - r[st[0].e])) st.shift();
  // geri dönmeden biten bozuk hat (ör. bozuk kesimin sonunda, hemen ardından gerçek bir kesinti / donma): önceki hattan tam ±2^b
  // sapan ve ondan kısa kesim bozuktur (dönüşü sıfırlanma sanılıp kalıcı kayma bırakıyordu)
  for (let i = 1; i < st.length; i++) if (st[i].len < st[i - 1].len && isPow2(r[st[i].s] - r[st[i - 1].e])) { st.splice(i, 1); i--; }
  // iki komşusundan da kısa ara kesim: onu tutmak sayacın geri gitmesini (sıfırlanma) gerektiriyor, atmak komşuları doğal (ileri)
  // bağlıyorsa bozuktur — ör. donma / sahte boşluk yanındaki büyük sıçrama; dönüş hattı ham zamandaki boşluk yüzünden eski hatla aynı
  // düzeyde olmadığından geri dönüş kuralı yakalamıyordu. Gerçek sıfırlanmada atmak da geri gitmeyi gidermez: korunur.
  for (let i = 1; i < st.length - 1; i++) {
    const P = st[i - 1], E = st[i], N = st[i + 1];
    if (!(E.len < P.len && E.len < N.len)) continue;
    const back = u[E.s] - u[P.e] < -tol || u[N.s] - u[E.e] < -tol, direct = u[N.s] - u[P.e] >= -tol;
    if (back && direct) { st.splice(i, 1); i = Math.max(0, i - 2); }
  }
  // [lo, hi] (sayaç birimi) içinde ham değerde 2^b olan sapma; yoksa 0. Aradaki atılmış örnekler ham zamandaki sahte boşluğu da
  // içerebildiğinden gerçek ilerleme 0 ile beklenen arasında kabul edilir, ancak 2^b sapmanın en çok %2 üstünde
  const bitJ = (lo, hi) => { lo *= unit; hi *= unit; if (!(hi >= 64 * unit && hi > 4 * tol * unit)) return 0;
    const p2 = Math.pow(2, Math.ceil(Math.log2(Math.max(lo, 1e-9)))); return p2 <= hi && p2 >= 64 * unit ? p2 / unit : 0; };
  // eşlemede: iki uzun hat arasında kısa kesimler dizisi (uzun bozuk bölgede rastlantıyla oluşan 4–5 örneklik "hatlar") — uzun hatlar
  // doğrudan doğal bağlanıyorsa (sayaç geri gitmiyor, ham zamanın izin verdiğinden fazla ilerlemiyor) aradakiler bozuktur; yoksa
  // her biri sahte boşluk / sıfırlanma olarak zaman ekliyordu (2.71: 60 s bozuk kesimde ~1700 s)
  if (!dec) for (let i = 0; i < st.length - 2; i++) {
    const P = st[i];
    for (let j = i + 2; j < Math.min(st.length, i + 2 + DEPTH); j++) {
      const N = st[j]; let mid = 0, mx = 0; for (let q = i + 1; q < j; q++) { mid += st[q].len; mx = Math.max(mx, st[q].len); }
      if (mx >= 4 * K || mx >= P.len || mid >= P.len) break;
      if (N.len <= mx) continue;
      const du = u[N.s] - u[P.e], ex = Math.max(X(N.s) - X(P.e), N.s - P.e);
      const ok2 = du >= -tol && du <= ex + tol || unit && (du < -tol ? bitJ(-du - tol, Math.min(-du + ex, -du * 2) + tol) : bitJ(du - ex - tol, du + tol));
      if (ok2) { st.splice(i + 1, j - i - 1); break; }
    }
  }
  if (wantStack) return {longest: st.reduce((A, B) => !A || B.len > A.len ? B : A, null)};
  // eşlemede ileri sıçramanın fazlası ham değerde tam ±2^b ise (ör. saniye cinsinden saatte bit 9 → 512 s) bit hatasıdır, zaman
  // geçmemiştir: süreklilik korunur. Hat geri dönünce (−2^b) geri gitme zaten süreklilikle bağlanır; yoksa +2^b zaman ekleniyordu.
  const T = new Float64Array(n), ok = new Uint8Array(n); let shift = 0, lost = lostIn, longGaps = 0, resets = 0, bitJumps = 0, prev = null;
  // ev: eşlemede son kayma olayı. Bit hatası çifti iki ayrı karar olarak görülebilir (ileri sıçrama boşluk sanılır, dönüşü 2^b
  // tanınır ya da tersi): o zaman bozuk hat kalıcı ±2^b kayma bırakıyordu (2.74: imleçler arası 424 s, saat 420 s, fark tam 4 s).
  // Dönüş, önceki olayın tersi olarak açıklanıyorsa ikisi birlikte geri alınır: bozuk hattın zamanı düzeltilir, eski kayma sürer.
  let ev = null;
  for (const S of st) {
    if (prev) {
      const ka = prev.e, kb = S.s, du = u[kb] - u[ka], exp = x ? X(kb) - X(ka) : kb - ka;
      const ex = Math.max(exp, kb - ka), pb = du < -tol && unit && !dec ? bitJ(-du - tol, Math.min(-du + ex, -du * 2) + tol) : 0;
      // geri gitme gerçek boşluk olamaz: aradaki (atılmış örnekler, sahte boşluk) gerçek ilerleme 0 … ham zaman aralığında herhangi
      // bir değer olabilir; −2^b ile açıklanıyorsa bit hatasının dönüşüdür (2.71'de %2 sınırı: uzun bozuk kesimden dönüşte +5 s)
      if (pb) {
        if (ev && (ev.t === 'f' || ev.t === 'n') && ev.du - pb >= -tol && ev.du - pb <= ev.ex + tol) {   // önceki ileri adım aslında +2^b idi
          for (let q = ev.kb; q <= ka; q++) if (ok[q]) T[q] -= pb;
          if (ev.t === 'f') { lost -= ev.add; if (ev.long) longGaps--; } shift = ev.sh; ev = null;
        } else { ev = {t: 'b', sh: shift, pb}; shift = (T[ka] - u[ka]) + pb; }
        bitJumps++;
      }
      else if (du < -tol) {
        // çözücüde: çerçeve sayacının 2^b'lik (ya da saatlerce) geri sıçraması sıfırlanma değil bozukluktur; ayrıca sayılmaz
        shift = (T[ka] + Math.max(exp, kb - ka > 0 ? 1 : 0)) - u[kb]; resets++; ev = null; }   // sayaç geri gitti: sıfırlanma, kesintisiz devam
      else if (du - exp > tol && du > (kb - ka) + tol) {
        // bit hatası: önceki hattın kayması korunur, yalnız 2^b düşülür (aradaki zaman sayacın kendi ilerlemesinden; ham zamandaki
        // sahte boşluk eklenmez)
        const pj = unit && !dec ? bitJ(du - ex - tol, Math.min(du, (du - exp) * 1.02) + tol) : 0;
        if (ev && ev.t === 'b' && du - ev.pb >= -tol && du - ev.pb <= ex + tol) { shift = ev.sh; ev = null; bitJumps++; }   // −2^b'nin dönüşü
        else if (pj) { ev = {t: 'p', sh: shift}; shift = (T[ka] - u[ka]) - pj; bitJumps++; }
        else if (dec && du - exp > 4194304) { shift = (T[ka] + Math.max(exp, 1)) - u[kb]; resets++; ev = null; }   // 2^22 çerçeveden (~12 sa) uzun “kesinti” bozukluktur
        else { const add = du - Math.max(exp, kb - ka), lg = du - exp > maxGap; lost += add; if (lg) longGaps++; ev = unit && !dec ? {t: 'f', sh: shift, du, ex, kb, add, long: lg} : null; } }   // sayaç fazla ilerledi: kayıp
      else if (unit && !dec && du >= 64) {
        // ham zamanın izin verdiği ilerleme (çözücünün sahte boşluğu +2^b'yi gizleyebilir): olay olarak tutulur; önceki −2^b'nin dönüşüyse kapanır
        if (ev && ev.t === 'b' && du - ev.pb >= -tol && du - ev.pb <= ex + tol) { shift = ev.sh; ev = null; bitJumps++; }
        else ev = {t: 'n', sh: shift, du, ex, kb};
      }
    }
    for (const R of S.parts) for (let k = R.a; k < R.b; k++) { T[k] = u[k] + shift; ok[k] = 1; }
    prev = S;
  }
  // çözücü kipi: sık küçük kayıplar arasında kalan kısa kesimler (K'dan kısa) gürültü sayılmıştı; sayaç çerçeve başına en az 1 artar:
  // komşu kabul edilenlerin arasına bu kuralla sığan değer gerçektir (bit hatası çok yukarı / aşağı, donmuş değer yeterince artmaz)
  // eşlemede de: sık bozuk okunan kesimde iyi değerler K'dan kısa kesimler halinde kalıp atılıyordu, zamanları komşulardan tahmin
  // edilince (kesimde gerçek kayıp varsa) saniyelerce sapıyordu (2.75: imleç noktasında saat 5577,65, eşlenmiş 5581,69). Komşu kabul
  // edilenlerin arasına artan sırayla ve ham zamanın izin verdiği ilerlemeyle sığan değer gerçektir
  {
    const minStep = dec && mU >= 1 ? 1 : 0, nxt = new Int32Array(n + 1); nxt[n] = -1; for (let k = n - 1; k >= 0; k--) nxt[k] = ok[k] ? k : nxt[k + 1];
    let lst = -1;
    for (let k = 0; k < n; k++) {
      if (ok[k]) { lst = k; continue; }
      const b2 = nxt[k]; if (lst < 0 || b2 < 0 || T[lst] - u[lst] !== T[b2] - u[b2]) continue;
      if (!dec) {
        // eşleme: boşluktaki adaylardan (iki kabul arasına sığanlar) kesin artan ve her adımda ham zamanın izin verdiğinden
        // fazla ilerlemeyen en uzun dizi; açgözlü seçimde araya giren tek bozuk değer arkasındaki iyi değerleri engelliyordu
        // (2.76: imleçte hâlâ 1,6 s). Donmuş değer (artmıyor) ve bozuk sıçrama (fazla ilerliyor) diziye giremez
        const sh = T[lst] - u[lst], lo = T[lst], hi = T[b2], cand = [];
        for (let q = k; q < b2; q++) { const v = u[q] + sh; if (v > lo && v < hi) cand.push(q); }
        const step = (p0, v0, q, v) => v > v0 && v - v0 <= X(q) - X(p0) + tol;
        if (cand.length) {
          const L = new Int32Array(cand.length), pv = new Int32Array(cand.length).fill(-1); let best = -1, bl = 0;
          for (let c = 0; c < cand.length; c++) { const q = cand[c], v = u[q] + sh; L[c] = step(lst, lo, q, v) ? 1 : 0; if (!L[c]) continue;
            for (let d = c - 1; d >= 0 && d >= c - 400; d--) if (L[d] && L[d] + 1 > L[c] && step(cand[d], u[cand[d]] + sh, q, v)) { L[c] = L[d] + 1; pv[c] = d; }
            if (L[c] > bl && step(q, v, b2, hi)) { bl = L[c]; best = c; } }
          for (let c = best; c >= 0; c = pv[c]) { const q = cand[c]; T[q] = u[q] + sh; ok[q] = 1; }
        }
        lst = b2; k = b2; continue;
      }
      const fits = v => v >= T[lst] + minStep * (k - lst) - 0.5 && v <= T[b2] - minStep * (b2 - k) + 0.5;
      const v = u[k] + (T[lst] - u[lst]);
      if (fits(v)) { T[k] = v; ok[k] = 1; lst = k; }
    }
  }
  // çözücüde çerçeve zamanı geri gidemez: kabul edilenlerin en uzun azalmayan alt dizisi tutulur, kalanlar atılır (sık bit hatasında
  // bozuk hat da 4+ örneklik kesimler oluşturup kabul edilebiliyordu: 197,198,199,1224,201… → MATView'de çizgiler zamanda geri dönüyordu)
  if (dec) { const idx = [], pv = new Int32Array(n).fill(-1); let L = 0;
    for (let k = 0; k < n; k++) { if (!ok[k]) continue; idx.push(k); }
    const tails = new Int32Array(idx.length);
    for (let q = 0; q < idx.length; q++) { const k = idx[q], v = T[k]; let lo = 0, hi = L; while (lo < hi) { const md = (lo + hi) >> 1; if (T[tails[md]] <= v) lo = md + 1; else hi = md; }
      if (lo > 0) pv[k] = tails[lo - 1]; tails[lo] = k; if (lo === L) L++; }
    if (L < idx.length) { const keep = new Uint8Array(n); for (let k = L ? tails[L - 1] : -1; k >= 0; k = pv[k]) keep[k] = 1; for (const k of idx) if (!keep[k]) ok[k] = 0; }
  }
  // atılan örnekler: komşu kabul edilenler arasında doğrusal; uçlarda olağan adım
  let glitch = 0, last = -1;
  for (let k = 0; k < n; k++) {
    if (!ok[k]) { glitch++; continue; }
    if (last < 0) { for (let q = 0; q < k; q++) T[q] = T[k] - (x ? X(k) - X(q) : k - q); }
    else if (k - last > 1) { let span = x ? X(k) - X(last) : 0;   // ham zamana göre (kayıp / düzensiz aralıklar korunur)
      // eşlemede ham zaman aradaki gerçek ilerlemeyle uyuşmuyorsa (çözücünün sahte boşluğu) örnek sırasına göre: yoksa örnekler
      // sahte boşluğun bir yanına yığılıyordu (çok sayıda nokta neredeyse aynı zamanda, "basamak")
      if (span > 0 && !dec && Math.abs(span - (T[k] - T[last])) > tol + Math.abs(T[k] - T[last]) * 0.25) span = 0;
      for (let q = last + 1; q < k; q++) T[q] = T[last] + (span > 0 ? (X(q) - X(last)) / span : (q - last) / (k - last)) * (T[k] - T[last]); }
    last = k;
  }
  if (last < 0) { for (let k = 0; k < n; k++) T[k] = u[0] + k; } else for (let q = last + 1; q < n; q++) T[q] = T[last] + (x ? X(q) - X(last) : q - last);
  return {T, ok, glitch, lost, longGaps, resets, bitJumps};
}
function makeTimeMap(xs0, ys0, info) {
  info = info || {};
  // geçerli noktalar (aynı x'te tekrarlar tek)
  const n0 = Math.min(xs0.length, ys0.length), X0 = [], Y0 = []; let bad = 0;
  for (let i = 0; i < n0; i++) { const x = xs0[i], y = ys0[i]; if (!isFinite(x) || !isFinite(y)) { bad++; continue; } if (X0.length && x <= X0[X0.length - 1]) { if (x < X0[X0.length - 1]) bad++; continue; } X0.push(x); Y0.push(y); }
  const n = X0.length; if (n < 2) throw new Error('Zaman parametresinde kullanılabilir değer yok');
  // bir sayım: ardışık artan adımların ortancası; eğim: sayım / örnek aralığı
  const sl = [], dys = [], dxs = []; for (let i = 1; i < n; i++) { const dx = X0[i] - X0[i - 1], dy = Y0[i] - Y0[i - 1]; dxs.push(dx); if (dy > 0) { sl.push(dy / dx); dys.push(dy); } }
  if (sl.length < n * 0.05) throw new Error('Zaman parametresi artmıyor (artan adım: ' + sl.length + ' / ' + (n - 1) + ')');
  sl.sort((a, b) => a - b); dys.sort((a, b) => a - b); const m = sl[sl.length >> 1], s0 = dys[dys.length >> 1];
  // örnek başına sayaç: bozuk değerler (bit hataları, kısa süre anlamsız kesimler) ayıklanır, ileri sıçrama gerçek boşluktur
  // (MATLAB'de plot(sayaç, x) ile aynı), geri gitmede (sıfırlanma) süreklilik korunur
  const u = new Float64Array(n); for (let i = 0; i < n; i++) u[i] = Y0[i] / s0;
  const cc = cntCleanMap(u, 1000, X0, s0 / (info.scale || 1)), Xa = Float64Array.from(X0), Ya = new Float64Array(n), N = n;
  for (let i = 0; i < n; i++) Ya[i] = cc.T[i] * s0;
  const Yc = Float64Array.from(Ya);   // tanılama: izotonik düzeltme öncesi
  // eşlenmiş zaman ham zamanla birlikte artmalı (geri giderse çizgiler geri döner, zaman → örnek araması bozulur): eşit ağırlıklı
  // izotonik regresyon (havuzlama) — geri giden küçük kesimler komşularıyla aynı zamana çekilir, ilerleyenler değişmez
  { const val = new Float64Array(N), wt = new Float64Array(N), en = new Int32Array(N); let top = -1;
    for (let i = 0; i < N; i++) { top++; val[top] = Ya[i]; wt[top] = 1; en[top] = i;
      while (top > 0 && val[top - 1] > val[top]) { const w = wt[top - 1] + wt[top]; val[top - 1] = (val[top - 1] * wt[top - 1] + val[top] * wt[top]) / w; wt[top - 1] = w; en[top - 1] = en[top]; top--; } }
    let i0 = 0; for (let b = 0; b <= top; b++) { for (let i = i0; i <= en[b]; i++) Ya[i] = val[b]; i0 = en[b] + 1; } }
  if (info.zero) { const y0 = Ya[0]; for (let i = 0; i < N; i++) Ya[i] -= y0; info.off = -y0; }
  const seg = (A, v) => { let lo = 0, hi = N - 2; while (lo < hi) { const md = (lo + hi + 1) >> 1; if (A[md] <= v) lo = md; else hi = md - 1; } return lo; };
  const lerp = (A, B, v) => { const k = v <= A[0] ? 0 : v >= A[N - 1] ? N - 2 : seg(A, v), d = A[k + 1] - A[k]; return d > 0 ? B[k] + (B[k + 1] - B[k]) * (v - A[k]) / d : B[k]; };
  return Object.assign({xs: Xa, ys: Ya, yr: Float64Array.from(Y0), yc: Yc, kept: cc.ok, zoff: info.zero ? info.off : 0, unit: s0, n: N, drop: bad + cc.glitch, outliers: cc.glitch, resets: cc.resets, bitJumps: cc.bitJumps, lost: cc.lost, slope: m, fwd: x => lerp(Xa, Ya, x), inv: y => lerp(Ya, Xa, y)}, info);
}
// eşlemenin genel hızı (gösterilen s / ham s): 200 pencerenin ortancası, aykırı pencereler (boşluk, sıfırlanma) dışarıda
function mapRate(M) {
  if (M._rate) return M._rate; const X = M.xs, n = X ? X.length : 0; let r = M.slope > 0 ? M.slope : 1;
  if (n > 2 && X[n - 1] > X[0]) {
    const K = Math.min(200, n - 1), h = (X[n - 1] - X[0]) / K, d = []; let p = M.fwd(X[0]); for (let k = 1; k <= K; k++) { const q = M.fwd(X[0] + k * h); d.push(q - p); p = q; }
    const s = d.slice().sort((a, b) => a - b), md = s[s.length >> 1], dv = d.map(v => Math.abs(v - md)).sort((a, b) => a - b), tol = Math.max(3 * dv[dv.length >> 1], 1e-9 * Math.abs(md)); let sm = 0, c = 0;
    for (const v of d) if (Math.abs(v - md) <= tol) { sm += v; c++; } if (md > 0 && c) r = sm / c / h;
  }
  if (Math.abs(r - 1) < 1e-7) r = 1; M._rate = r; return r;
}
// Dosyanın zaman ofseti (s): dosyanın ve ondan aynı zamanla türetilen kanalların paylaştığı küçük nesne {s}
function offRefOf(f) { return f && !f.derived ? f.offRef || (f.offRef = {s: 0}) : null; }
const fileOff = f => f && f.offRef ? f.offRef.s : 0;
// dosyanın ham (çözücü / kendi) zamanı ↔ gösterilen zaman: zaman ekseni eşlemesi + ofset (kamera kayıtları da bununla yerleşir)
const fileTime = (f, x) => (f && f.tmap ? f.tmap.fwd(x) : x) + fileOff(f);
const fileRaw = (f, t) => { t -= fileOff(f); return f && f.tmap ? f.tmap.inv(t) : t; };
class Channel {
  constructor(o) {
    Object.assign(this, {t0: 0, data: null, del: null, delCount: 0, pyr: null, derived: false, g: null, spp: 1, Tpkt: 1, dtS: 1, loading: null, uid: Channel.seq++}, o);
  }
  // gerçek hız: zaman ekseni başka parametreye bağlandıysa (tmap) örnekleme hızı da o zamana göredir; fsRaw: dosyanın kendi zamanı
  get fsRaw() { return this.g ? this.spp / this.Tpkt : 1 / this.dtS; }
  get fs() { const M = this.tmapOf(); return M ? this.fsRaw / mapRate(M) : this.fsRaw; }
  setFs(fs) { const M = this.tmapOf(); if (M) fs *= mapRate(M); if (this.g) this.Tpkt = this.spp / fs; else this.dtS = 1 / fs; }
  copyTiming(o) { this.t0 = o.t0; this.g = o.g; this.spp = o.spp; this.Tpkt = o.Tpkt; this.dtS = o.dtS; this.tmap = o.tmapOf(); this.offRef = o.offRef || offRefOf(o.file); }
  tmapOf() { return this.tmap || (this.file && this.file.tmap) || null; }
  // dosyaya "zaman ekseni olarak kullan" ile bir parametrenin zamanı verildiyse (file.tmap): eski zaman → yeni zaman
  // zaman = (eşleme varsa) fwd(ham) + dosyanın ofseti; ofset eşlemeyi değiştirmez (bkz. timeOffsetSet)
  t(i) { const F = this.file, M = this.tmap || (F && F.tmap), R = this.offRef || (F && F.offRef), t = M ? M.fwd(this.tRaw(i)) : this.tRaw(i); return R ? t + R.s : t; }
  tRaw(i) {
    if (!this.g) return this.t0 + i * this.dtS;
    let k = Math.floor(i / this.spp); const L = this.g.length; if (k >= L) k = L - 1; if (k < 0) k = 0;
    return this.t0 + (this.g[k] + (i - k * this.spp) / this.spp) * this.Tpkt;
  }
  timeIdx(t) {
    const F = this.file, R = this.offRef || (F && F.offRef), M = this.tmap || (F && F.tmap); if (R) t -= R.s; if (M) t = M.inv(t);
    t -= this.t0; if (!this.g) return t / this.dtS;
    const g = this.g, pp = t / this.Tpkt; if (pp <= g[0]) return (pp - g[0]) * this.spp;   // ilk örnekten önce: tRaw'ın tersi (g[0] ≠ 0 olabilir)
    let lo = 0, hi = g.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (g[m] <= pp) lo = m; else hi = m - 1; }
    let f = pp - g[lo]; if (lo < g.length - 1 && f > 1) f = 1;
    return (lo + f) * this.spp;
  }
  get duration() { return this.t(this.n - 1); }
  // İki düzeyli piramit: 32'lik bloklar (mn/mx) ve 32 bloktan oluşan 1024'lük üst bloklar (mn2/mx2) → tam görünümde sütun başına birkaç okuma
  buildPyr() {
    const n = this.n, nb = Math.ceil(n / PYR_B), nb2 = Math.ceil(nb / PYR_B), mn = new Float64Array(nb), mx = new Float64Array(nb), mn2 = new Float64Array(nb2).fill(Infinity), mx2 = new Float64Array(nb2).fill(-Infinity);
    const d = this.data, del = this.del, M = 1.7976931348623157e308;
    for (let b = 0; b < nb; b++) {
      const a = b * PYR_B, e = Math.min(n, a + PYR_B); let lo = Infinity, hi = -Infinity;
      if (del) { for (let i = a; i < e; i++) { const v = d[i]; if (del[i] || !(v >= -M && v <= M)) continue; if (v < lo) lo = v; if (v > hi) hi = v; } }
      else for (let i = a; i < e; i++) { const v = d[i]; if (!(v >= -M && v <= M)) continue; if (v < lo) lo = v; if (v > hi) hi = v; }
      mn[b] = lo; mx[b] = hi; const q = (b / PYR_B) | 0; if (lo < mn2[q]) mn2[q] = lo; if (hi > mx2[q]) mx2[q] = hi;
    }
    this.pyr = {mn, mx, mn2, mx2};
  }
  _blk(b, mn, mx) {
    const d = this.data, del = this.del, a = b * PYR_B, e = Math.min(this.n, a + PYR_B); let lo = Infinity, hi = -Infinity;
    for (let i = a; i < e; i++) { const v = d[i]; if ((del && del[i]) || !isFinite(v)) continue; if (v < lo) lo = v; if (v > hi) hi = v; }
    mn[b] = lo; mx[b] = hi;
  }
  _blk2(q) { const p = this.pyr, a = q * PYR_B, e = Math.min(p.mn.length, a + PYR_B); let lo = Infinity, hi = -Infinity; for (let k = a; k < e; k++) { if (p.mn[k] < lo) lo = p.mn[k]; if (p.mx[k] > hi) hi = p.mx[k]; } p.mn2[q] = lo; p.mx2[q] = hi; }
  // [a,b) aralığında min/max -> this._mn/_mx; veri yoksa false
  minmax(a, b) {
    const d = this.data, del = this.del; let lo = Infinity, hi = -Infinity;
    a = Math.max(0, a | 0); b = Math.min(this.n, b | 0);
    if (b - a >= 4 * PYR_B) {
      if (!this.pyr) this.buildPyr();
      const P = this.pyr, ba = Math.ceil(a / PYR_B), bb = Math.floor(b / PYR_B), pm = P.mn, px = P.mx;
      for (let i = a, e = ba * PYR_B; i < e; i++) { const v = d[i]; if ((del && del[i]) || !isFinite(v)) continue; if (v < lo) lo = v; if (v > hi) hi = v; }
      let k = ba;
      if (bb - ba >= 4 * PYR_B) {   // üst düzey: tam 32-blok gruplarını atla
        const qa = Math.ceil(ba / PYR_B), qb = Math.floor(bb / PYR_B), m2 = P.mn2, x2 = P.mx2;
        for (; k < qa * PYR_B; k++) { if (pm[k] < lo) lo = pm[k]; if (px[k] > hi) hi = px[k]; }
        for (let q = qa; q < qb; q++) { if (m2[q] < lo) lo = m2[q]; if (x2[q] > hi) hi = x2[q]; }
        k = qb * PYR_B;
      }
      for (; k < bb; k++) { if (pm[k] < lo) lo = pm[k]; if (px[k] > hi) hi = px[k]; }
      for (let i = bb * PYR_B; i < b; i++) { const v = d[i]; if ((del && del[i]) || !isFinite(v)) continue; if (v < lo) lo = v; if (v > hi) hi = v; }
    } else {
      for (let i = a; i < b; i++) { const v = d[i]; if ((del && del[i]) || !isFinite(v)) continue; if (v < lo) lo = v; if (v > hi) hi = v; }
    }
    this._mn = lo; this._mx = hi; return lo <= hi;
  }
  // [a, b) toplamı, kareler toplamı ve sayısı (silinen / NaN hariç): 4096'lık blokların toplamları saklanır (Grms her kaydırmada yeniden hesaplanır)
  sums(a, b) {
    const d = this.data, del = this.del, B = 4096; let s = 0, s2 = 0, c = 0;
    const run = (i, e) => { for (; i < e; i++) { const v = d[i]; if ((del && del[i]) || !isFinite(v)) continue; s += v; s2 += v * v; c++; } };
    const ba = Math.ceil(a / B), bb = Math.floor(b / B); if (bb - ba < 4) { run(a, b); return [s, s2, c]; }
    if (!this.pyr) this.buildPyr(); const P = this.pyr;
    if (!P.sm) { const nb = Math.floor(this.n / B), m = P.sm = new Float64Array(nb * 3); for (let k = 0; k < nb; k++) { s = s2 = c = 0; run(k * B, k * B + B); m[k * 3] = s; m[k * 3 + 1] = s2; m[k * 3 + 2] = c; } s = s2 = c = 0; }
    run(a, ba * B); const m = P.sm; for (let k = ba; k < bb; k++) { s += m[k * 3]; s2 += m[k * 3 + 1]; c += m[k * 3 + 2]; } run(bb * B, b); return [s, s2, c];
  }
  // silinen indeksleri maskele; gerçekten yeni silinenleri döndürür
  applyDelete(idx) {
    if (!this.del) this.del = new Uint8Array(this.n);
    const del = this.del, blocks = new Set(), out = [];
    for (let k = 0; k < idx.length; k++) { const i = idx[k]; if (!del[i]) { del[i] = 1; out.push(i); blocks.add((i / PYR_B) | 0); } }
    this.delCount += out.length; this._fixBlocks(blocks); return Uint32Array.from(out);
  }
  // maskeyi kaldır; gerçekten geri getirilenleri döndürür
  restore(idx) {
    const del = this.del; if (!del) return new Uint32Array(0); const blocks = new Set(), out = [];
    for (let k = 0; k < idx.length; k++) { const i = idx[k]; if (del[i]) { del[i] = 0; out.push(i); blocks.add((i / PYR_B) | 0); } }
    this.delCount -= out.length; this._fixBlocks(blocks); return Uint32Array.from(out);
  }
  _fixBlocks(blocks) { if (!this.pyr) return; this.pyr.sm = null; const qs = new Set(); for (const b of blocks) { this._blk(b, this.pyr.mn, this.pyr.mx); qs.add((b / PYR_B) | 0); } for (const q of qs) this._blk2(q); }
}
Channel.seq = 1;

function sanitizeName(s) { s = s.replace(/[^A-Za-z0-9_]/g, '_'); if (!/^[A-Za-z]/.test(s)) s = 'v_' + s; return s.slice(0, 60); }

const DEFAULTS = {Tpkt: 0.010, baseFs: 200};
const DEV_RE = /^([A-Za-z0-9]+?)_([a-z]{2,8})_?(\d+)_(\d+)_(.+)$/;   // <önek>_<cihaz><a>_<b>_<ad> (cihaz başına paket sayacı <..>_cnt)

async function importFile(file, onProgress) {
  const mat = await MAT.open(file, onProgress);
  const f = {id: 'f' + (importFile.seq++), name: file.name, size: file.size, srcFile: file, mat, vars: mat.vars, channels: [], mcache: new Map(), Tpkt: DEFAULTS.Tpkt, baseFs: DEFAULTS.baseFs, cnts: {}};
  // paket sayaçları
  for (let vi = 0; vi < mat.vars.length; vi++) {
    const v = mat.vars[vi]; const m = /^([A-Za-z0-9]+?)_([a-z]{2,8})_?(\d+)_(\d+)_cnt$/.exec(v.name);
    if (m && v.numeric) f.cnts[m[1] + '|' + m[2] + m[3] + '_' + m[4]] = vi;
  }
  // dosya düzeyi temel uzunluk (cnt'siz kanallar için)
  let baseN = 0;
  for (const v of mat.vars) if (v.numeric && Math.min(...v.dims) === 1 && !MATVID_RE.test(v.name)) baseN = Math.max(baseN, v.count);
  f.baseN = baseN;
  const sibCache = new Map();   // yapı (ya da düz değişkenler) → o yapıdaki zaman / sayaç vektörlerinin uzunlukları
  const isV = w => w && w.numeric && w.count >= 2 && w.dims.length === 2 && Math.min(w.dims[0], w.dims[1]) === 1;
  const TLEAF = /^(t|time|zaman(_s)?|frame_counter|cnt)$/i, topBy = new Map();
  for (const w of mat.vars) if (!w.top && isV(w)) topBy.set(w.name, w);
  const sibLens = (key, top) => {
    let st = sibCache.get(key); if (st) return st; st = new Set(); sibCache.set(key, st);
    if (top) { for (const w of mat.vars) if (isV(w) && w.top === top && TLEAF.test(w.name.slice(w.top.length + 1))) st.add(w.count); return st; }
    // düz değişken: dosya düzeyi t / time / zaman ve (4 GB'ı aşıp "<birim>_<alan>" olarak yazılan birimler için) "<önek>_t", "<önek>_frame_counter" …
    for (const [nm, w] of topBy) if (TLEAF.test(nm)) st.add(w.count);
    for (let j = key.lastIndexOf('_'); j > 0; j = key.lastIndexOf('_', j - 1)) {
      const P = key.slice(0, j); for (const sf of ['_t', '_time', '_zaman_s', '_zaman', '_frame_counter', '_cnt']) { const w = topBy.get(P + sf); if (w && w.name !== key) st.add(w.count); }
    }
    return st;
  };
  for (let vi = 0; vi < mat.vars.length; vi++) {
    const v = mat.vars[vi]; if (!v.numeric || v.count < 2 || MATVID_RE.test(v.name)) continue;
    const full = v.name, m = v.top ? null : DEV_RE.exec(full);
    let pre, dev, rest;
    if (v.top) { pre = v.top; dev = v.top; rest = full.slice(v.top.length + 1) || full; } else if (m) { pre = m[1]; dev = m[2] + m[3] + '_' + m[4]; rest = m[5]; } else { const k = full.indexOf('_'); pre = k > 0 ? full.slice(0, k) : full; dev = pre; rest = k > 0 ? full.slice(k + 1) : full; }
    const dims = v.dims, vec = dims.length === 2 && Math.min(dims[0], dims[1]) === 1;
    const mk = (nm, restN, n, extra) => {
      const base = restN.replace(/_(X|Y|Z|\d+)$/, ''), comp = restN === base ? '' : restN.slice(base.length + 1);
      return new Channel(Object.assign({name: nm, rest: restN, base, comp, file: f, dev, devKey: m ? devKeyOf(full) : null, kind: kindOf(full, restN), n, varIdx: vi, label: nm}, extra));
    };
    if (vec) f.channels.push(mk(full, rest, v.count));
    else {
      const R = dims[0], C = dims[1];
      // Yönü aynı yapının zaman / sayaç vektörü belirler (telemetri tek .mat'i: N satır × eleman sütun): zaman uzunluğu satır sayısına
      // eşitse sütunlar kanaldır — 256'dan çok elemanlı (spektrum gibi) değişkenler de açılır; sütun sayısına eşitse satırlar kanaldır.
      // Zaman vektörü yoksa eski sezgi: kısa kenar kanal sayısıdır (en çok 256).
      const sl = v.top ? sibLens('\u0000' + v.top, v.top) : sibLens(v.name, null);
      let mode = null;
      if (sl.has(R)) mode = 'col'; else if (sl.has(C)) mode = 'row';
      else if (R <= C && R <= 256) mode = 'row'; else if (C < R && C <= 256) mode = 'col';
      // uint8 matris telemetri byte dizisidir (payload, ham veri): 256'dan çok baytlıysa kanal yapılmaz (oturumda da kanal değil)
      if (v.clsName === 'uint8' && (mode === 'row' ? R : C) > 256) mode = null;
      if (mode === 'row') for (let r = 0; r < R; r++) f.channels.push(mk(full + '[' + (r + 1) + ']', rest + '[' + (r + 1) + ']', C, {row: r, R, C, rowMode: 'row'}));
      else if (mode === 'col') for (let c = 0; c < C; c++) f.channels.push(mk(full + '[' + (c + 1) + ']', rest + '[' + (c + 1) + ']', R, {row: c, R, C, rowMode: 'col'}));
    }
  }
  // sayaçları yükle ve zamanlamayı hesapla
  const gcache = {};
  for (const ch of f.channels) {
    if (ch.devKey && f.cnts[ch.devKey] != null && !gcache[ch.devKey]) {
      const cv = mat.vars[f.cnts[ch.devKey]]; const c = await MAT.load(mat, cv);
      const g = new Float64Array(c.length); let acc = 0;
      for (let k = 1; k < c.length; k++) { let d = ((c[k] - c[k - 1]) % 65536 + 65536) % 65536; if (d === 0 || d > 5000) d = 1; acc += d; g[k] = acc; }
      gcache[ch.devKey] = {g, np: c.length, lost: countLost(g)};
    }
  }
  f.gcache = gcache;
  await detectTimeVec(f);
  applyTiming(f);
  try { const vs = await matVideos(mat); if (vs.length) f.videos = vs; } catch (e) { console.warn('kamera videosu okunamadı', e); }
  return f;
}
// telemetri tek .mat'ine gömülü kamera videoları (MATView_video_<k>[_pN], _sync, _name; telemetri yazıcısı writeMatVideos)
const MATVID_RE = /^MATView_video_\d+(_p\d+|_sync|_name)?$/;
async function matVideos(mat) {
  const by = new Map();
  mat.vars.forEach(v => { const m = /^MATView_video_(\d+)(?:_(p\d+|sync|name))?$/.exec(v.name); if (!m || v.top) return;
    const k = +m[1]; if (!by.has(k)) by.set(k, {parts: [], sync: null, name: null}); const e = by.get(k);
    if (!m[2]) e.parts.push([1, v]); else if (m[2][0] === 'p') e.parts.push([+m[2].slice(1), v]); else e[m[2]] = v; });
  const out = [];
  for (const [k, e] of [...by].sort((a, b) => a[0] - b[0])) {
    if (!e.parts.length) continue;
    e.parts.sort((a, b) => a[0] - b[0]);
    const blobs = []; for (const [, v] of e.parts) blobs.push(await MAT.rawBlob(mat, v));
    const blob = new Blob(blobs, {type: 'video/mp4'});
    let name = 'video ' + k;
    if (e.name) { try { name = new TextDecoder().decode(Uint8Array.from(await MAT.load(mat, e.name))); } catch (_) {} }
    let sync = null, dur = 0;
    if (e.sync && e.sync.dims[1] === 2) { const d = await MAT.load(mat, e.sync), K = e.sync.dims[0]; if (K >= 2) { sync = {vid: d.slice(0, K), tel: d.slice(K, 2 * K)}; dur = sync.vid[K - 1]; } }
    out.push({name, blob, sync, dur: dur || undefined, summary: (blob.size / 1048576).toFixed(1) + ' MB · .mat içinden' + (sync ? ' · kanal zamanıyla eşli' : ''), fromMat: true});
  }
  return out;
}
// Dosyada zaman vektörü varsa (zaman_s, zaman, time, t, …; MATView'in kaydettiği .mat dahil) örnekleme ondan alınır.
// Kayıp çerçeve boşlukları paket haritasına (g) çevrilir: boşluktan sonraki örnekler doğru zamanda kalır.
const TIME_RE = /^(zaman(_s)?|time(_s|_sec)?|t|ts|timestamps?|tvec|t_s|sure_s)$/i;
// Zaman vektörleri: her kanal için en yakın eşleşen zaman değişkeni (eleman sayısı aynı olmalı):
//  1) kanalın kendi zamanı "<ad>_t" (MATView / telemetri tek .mat: farklı hızdaki alanlar)
//  2) aynı yapıdaki zaman alanı "<yapı>.t", "<yapı>.zaman_s" … (telemetri tek .mat: birim başına zaman)
//  3) dosya düzeyinde zaman değişkeni (t, zaman_s, time …)
// Kullanılan zaman değişkenleri kanal olarak listelenmez.
// k. en küçük eleman (0 tabanlı), yerinde quickselect (Hoare bölme); a değişir. NaN içermemeli.
function kthSmallest(a, k) {
  let lo = 0, hi = a.length - 1;
  while (hi > lo) {
    const piv = a[(lo + hi) >> 1]; let i = lo, j = hi;
    while (i <= j) { while (a[i] < piv) i++; while (a[j] > piv) j--; if (i <= j) { const x = a[i]; a[i] = a[j]; a[j] = x; i++; j--; } }
    if (k <= j) hi = j; else if (k >= i) lo = i; else return a[k];
  }
  return a[k];
}
function analyzeTime(t, vi, name) {
  const n = t.length; if (n < 2) return null;
  const d = new Float64Array(Math.min(n - 1, 200000)), st = Math.max(1, Math.floor((n - 1) / d.length));
  for (let k = 0; k < d.length; k++) { const i = k * st; d[k] = t[i + 1] - t[i]; }
  // medyan adım: sıralama yerine doğrusal seçim (sonuç sıralı dizinin aynı elemanı; büyük dosyada açılışı hızlandırır). NaN varsa sıralama.
  let dt, hasNaN = false; for (let k = 0; k < d.length; k++) if (d[k] !== d[k]) { hasNaN = true; break; }
  if (hasNaN) { const ds = Float64Array.from(d).sort(); dt = ds[ds.length >> 1];
    if (!(dt > 0)) { let j = 0; while (j < ds.length && !(ds[j] > 0)) j++; dt = ds[(j + ds.length) >> 1]; } }
  else {
    dt = kthSmallest(Float64Array.from(d), d.length >> 1);
    if (!(dt > 0)) {   // çok sayıda yinelenen zaman: artan adımların medyanı (sıralı dizide (j + L) >> 1. eleman, j = pozitif olmayanların sayısı)
      let j = 0; for (let k = 0; k < d.length; k++) if (!(d[k] > 0)) j++;
      const pos = new Float64Array(d.length - j); let q = 0; for (let k = 0; k < d.length; k++) if (d[k] > 0) pos[q++] = d[k];
      const r = ((j + d.length) >> 1) - j; dt = pos.length && r < pos.length ? kthSmallest(pos, r) : NaN;
    }
  }
  if (!(dt > 0) || !isFinite(dt)) return null;
  // artmalı (yinelenen zamanlar olabilir); büyük sıçramalar = kayıp paketler
  const gaps = []; let bad = 0, dup = 0; for (let i = 1; i < n; i++) { const q = t[i] - t[i - 1]; if (q === 0) dup++; else if (!(q > 0)) { if (++bad > n * 0.001) return null; } else if (q > 1.5 * dt) gaps.push(i); }
  const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
  let spp = 0; for (const i of gaps) spp = gcd(spp, i); if (!(gaps.length && spp >= 2)) spp = 0;   // boşluk konumlarının ortak böleni = çerçeve başına örnek
  const tv = {vi, n, t0: t[0], dt, name};
  if (spp >= 2 && gaps.length) {
    const np = Math.ceil(n / spp), Tp = spp * dt, g = new Float64Array(np); for (let k = 0; k < np; k++) g[k] = Math.round((t[k * spp] - t[0]) / Tp);
    // çerçeve haritası her örneğin zamanını vermeli; vermiyorsa (boşluk konumları rastlantısal ortak bölenli) örnek başına harita
    let ok = true; for (let i = 0; i < n && ok; i++) { const k = Math.floor(i / spp); if (Math.abs(t[0] + (g[k] + (i - k * spp) / spp) * Tp - t[i]) > dt * 0.02) ok = false; }
    if (ok) { tv.g = g; tv.spp = spp; tv.Tpkt = Tp; tv.lost = countLost(g); } else spp = 0;
  }
  // boşluksuz model (t0 + i·dt) de her örnekte doğrulanır: kayan / düzensiz örneklemede yaklaşık zaman gösterilmez
  if (!tv.g && !gaps.length) { const tol = dt * 0.02; for (let i = 0; i < n; i++) if (!(Math.abs(t[0] + i * dt - t[i]) <= tol)) { gaps.push(i); break; } }
  if (!tv.g && (gaps.length || dup || bad)) {   // düzensiz boşluklar: örnek başına harita
    // g kesirli olabilir: t(i) = t0 + g[i]·dt her örnekte kayıttaki zamanın aynısı (düzensiz örneklemede de)
    const g = new Float64Array(n); for (let k = 0; k < n; k++) g[k] = (t[k] - t[0]) / dt; tv.g = g; tv.spp = 1; tv.Tpkt = dt; tv.lost = countLost(g.map(Math.round));
  }
  return tv;
}
async function detectTimeVec(f) {
  const vars = f.vars, isVec = v => v.numeric && v.dims.length === 2 && Math.min(v.dims[0], v.dims[1]) === 1 && v.count >= 2;
  const leaf = v => v.top ? v.name.slice(v.top.length + 1) : v.name;
  const byName = new Map(); vars.forEach((v, i) => { if (v.numeric) byName.set(v.name, i); });
  const isTime = v => isVec(v) && TIME_RE.test(leaf(v));
  const glob = vars.findIndex(v => !v.top && isTime(v) && v.count >= 16);
  const structT = new Map(); vars.forEach((v, i) => { if (v.top && isTime(v) && !structT.has(v.top) && !leaf(v).includes('.')) structT.set(v.top, i); });
  const tvs = new Map(), used = new Set();
  const tvOf = async vi => {
    if (tvs.has(vi)) return tvs.get(vi);
    let tv = null; try { tv = analyzeTime(await MAT.load(f.mat, vars[vi]), vi, vars[vi].name); } catch (_) {}
    tvs.set(vi, tv); return tv;
  };
  const multi = new Map();   // çerçeve başına k örnekli alanlar: yapının zamanından türetilir (çerçeve içinde eşit aralık)
  const multiOf = (ti, tv, k) => {
    const key = ti + '*' + k; if (multi.has(key)) return multi.get(key);
    const m = {vi: ti, n: tv.n * k, t0: tv.t0, dt: tv.dt / k, name: tv.name + '×' + k};
    if (tv.g && tv.spp === 1) { m.g = tv.g; m.spp = k; m.Tpkt = tv.Tpkt; }
    tvs.set(key, m); multi.set(key, m); return m;
  };
  // düz değişkenler (MAT v5 yapı sınırını aşan birimler "<birim>_<alan>" + "<birim>_t" olarak yazılır): en uzun öneki olan zaman
  const TSUF = ['_t', '_time', '_zaman_s', '_zaman'], pref = new Map();
  const prefT = v => {
    if (v.top) return undefined; if (pref.has(v.name)) return pref.get(v.name);
    let r; for (let j = v.name.lastIndexOf('_'); j > 0 && r === undefined; j = v.name.lastIndexOf('_', j - 1)) {
      const P = v.name.slice(0, j); for (const sf of TSUF) { const ti = byName.get(P + sf); if (ti != null && isVec(vars[ti]) && vars[ti].name !== v.name) { r = ti; break; } }
    }
    pref.set(v.name, r); return r;
  };
  // aday zaman vektörleri paralel ön yüklenir (büyük dosyada birim başına bir t okuması; sırayla beklemek açılışı uzatıyordu)
  { const want = new Set(); if (glob >= 0) want.add(glob);
    for (const ch of f.channels) { const v = vars[ch.varIdx]; if (!v) continue; const st = v.top ? structT.get(v.top) : prefT(v);
      for (const ti of [byName.get(v.name + '_t'), byName.get(v.name + '_zaman_s'), byName.get(v.name + '_time'), st]) if (ti != null && ti !== ch.varIdx && vars[ti].count === ch.n) want.add(ti); }
    const list = [...want]; let k = 0;
    await Promise.all(Array.from({length: Math.min(8, list.length)}, async () => { while (k < list.length) await tvOf(list[k++]); })); }
  for (const ch of f.channels) {
    const v = vars[ch.varIdx]; if (!v) continue;
    const st = v.top ? structT.get(v.top) : prefT(v);
    const SRC = ['ad_t', 'ad_zaman_s', 'ad_time', v.top ? 'yapı t' : 'önek t', 'dosya zamanı'];
    const cand = [byName.get(v.name + '_t'), byName.get(v.name + '_zaman_s'), byName.get(v.name + '_time'), st, glob >= 0 ? glob : undefined];   // MATView seçim/binary .mat'i: <ad>_zaman_s
    let done = false; const tried = [];   // tanılama raporu: denenen adaylar ve sonuçları
    for (let ci = 0; ci < cand.length; ci++) {
      const ti = cand[ci]; if (ti == null || ti === ch.varIdx) continue;
      if (vars[ti].count !== ch.n) { tried.push([ti, SRC[ci], 'uzunluk ' + vars[ti].count]); continue; }
      const tv = await tvOf(ti); if (!tv) { tried.push([ti, SRC[ci], 'zaman vektörü geçersiz (artmıyor / sayısal değil)']); continue; }
      ch.tvi = ti; ch.tsrc = SRC[ci]; used.add(ti); done = true; break;
    }
    if (!done) { const C2 = [cand[0], cand[1], st, glob >= 0 ? glob : undefined], S2 = [SRC[0], SRC[1], SRC[3], SRC[4]];
      for (let ci = 0; ci < C2.length; ci++) {   // n = k × (zaman uzunluğu); son çerçeve yarım olabilir (± bir çerçeve)
        const ti = C2[ci]; if (ti == null || ti === ch.varIdx) continue; const nt = vars[ti].count, k = Math.round(ch.n / nt);
        if (!(k >= 1 && Math.abs(ch.n - k * nt) <= k && nt >= 8)) continue;
        const tv = await tvOf(ti); if (!tv) continue;
        if (k === 1) ch.tvi = ti; else { multiOf(ti, tv, k); ch.tvi = ti + '*' + k; }
        ch.tsrc = S2[ci] + (k > 1 ? ' ×' + k : '') + (ch.n !== k * nt ? ' (yakın uzunluk ' + (ch.n - k * nt > 0 ? '+' : '') + (ch.n - k * nt) + ')' : '');
        used.add(ti); done = true; break;
      } }
    if (!done) ch.ttried = tried;
  }
  // "<ad>_t" / "<ad>_zaman_s" zaman alanları (ad kanal olarak açılamasa da, ör. bayt dizisi) ve yapı zamanları listelenmez
  const allNames = new Set(vars.map(v => v.name));
  vars.forEach((v, i) => { const m = /(_t|_zaman_s|_time)$/.exec(v.name); if (m && isVec(v) && allNames.has(v.name.slice(0, -m[1].length))) used.add(i); });
  for (const i of structT.values()) used.add(i);
  for (const i of pref.values()) if (i != null) used.add(i);
  f.tvecs = tvs;
  if (glob >= 0 && tvs.get(glob)) f.tvec = tvs.get(glob);
  // zaman eksenleri kanal olarak listelenmez (dosya düzeyindeki zaman, eşleşen kanal olmasa da)
  if (glob >= 0 && tvs.get(glob)) used.add(glob);
  f.channels = f.channels.filter(c => !used.has(c.varIdx));
  f.noTime = f.channels.filter(c => c.tvi == null && !(c.devKey && f.cnts[c.devKey] != null) && !(f.tvec && f.tvec.n === c.n)).length;   // varsayılan örnekleme hızıyla açılanlar
}
importFile.seq = 1;
function countLost(g) { let c = 0; for (let k = 1; k < g.length; k++) if (g[k] - g[k - 1] > 1) c += g[k] - g[k - 1] - 1; return c; }
function devKeyOf(full) { const m = DEV_RE.exec(full); return m ? m[1] + '|' + m[2] + m[3] + '_' + m[4] : null; }

function applyTiming(f) {
  for (const ch of f.channels) {
    if (ch.derived || ch.bin || ch.spec || ch.tbl) continue;
    const gc = ch.devKey && f.gcache ? f.gcache[ch.devKey] : null;
    const tv = ch.tvi != null && f.tvecs ? f.tvecs.get(ch.tvi) : (f.tvec && f.tvec.n === ch.n ? f.tvec : null);
    if (tv) { ch.t0 = tv.t0; if (tv.g) { ch.g = tv.g; ch.spp = tv.spp; ch.Tpkt = tv.Tpkt; ch.dtS = tv.dt; } else { ch.g = null; ch.dtS = tv.dt; ch.spp = 1; ch.Tpkt = tv.dt; } continue; }
    if (gc) { ch.g = gc.g; ch.spp = ch.n / gc.np; ch.Tpkt = f.Tpkt; ch.dtS = ch.Tpkt / ch.spp; }
    else { ch.g = null; ch.dtS = 1 / (f.baseFs * ch.n / (f.baseN || ch.n)); ch.spp = 1; ch.Tpkt = ch.dtS; }
  }
}
