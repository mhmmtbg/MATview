/* Sinyal işleme: FFT, PSD, STFT, Butterworth, filtfilt, Hampel, gürültü azaltma */
const DSP = (() => {
  const twCache = {};
  // İlerleme: uzun işlevler 0–1 arası bildirir (işçide yüzdeye çevrilir); iç içe çağrılar üst işlevin aralığına eşlenir. Dinleyen yoksa bedeli yok
  const PR = {on: null, a: 0, b: 1}, prg = p => { if (PR.on) PR.on(PR.a + (PR.b - PR.a) * p); };
  const part = (a, b, f) => { if (!PR.on) return f(); const a0 = PR.a, b0 = PR.b; PR.a = a0 + (b0 - a0) * a; PR.b = a0 + (b0 - a0) * b; try { return f(); } finally { PR.a = a0; PR.b = b0; } };
  function onProg(f) { PR.on = f; PR.a = 0; PR.b = 1; }
  function tw(n) {
    if (twCache[n]) return twCache[n];
    const c = new Float64Array(n / 2), s = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) { c[i] = Math.cos(2 * Math.PI * i / n); s[i] = -Math.sin(2 * Math.PI * i / n); }
    const rev = new Uint32Array(n); const bits = Math.log2(n) | 0;
    for (let i = 0; i < n; i++) { let r = 0, x = i; for (let b = 0; b < bits; b++) { r = (r << 1) | (x & 1); x >>= 1; } rev[i] = r; }
    return twCache[n] = {c, s, rev};
  }
  // yerinde karmaşık FFT (n ikinin kuvveti); inverse=true -> ters (1/n uygulanmaz)
  function fft(re, im, inverse) {
    const n = re.length, {c, s, rev} = tw(n);
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    const sg = inverse ? -1 : 1;
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1, step = n / len;
      for (let i = 0; i < n; i += len) {
        for (let j = 0, k = 0; j < half; j++, k += step) {
          const wr = c[k], wi = sg * s[k];
          const a = i + j, b = a + half;
          const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        }
      }
    }
  }
  // Spektral analiz için periyodik (DFT-even) pencere: scipy.signal.get_window(fftbins=True) ve MATLAB pwelch ile aynı
  function window(type, n) {
    const w = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const x = i / n;
      switch (type) {
        case 'hann': w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * x); break;
        case 'hamming': w[i] = 0.54 - 0.46 * Math.cos(2 * Math.PI * x); break;
        case 'blackman': w[i] = 0.42 - 0.5 * Math.cos(2 * Math.PI * x) + 0.08 * Math.cos(4 * Math.PI * x); break;
        case 'flattop': w[i] = 0.2156 - 0.4160 * Math.cos(2 * Math.PI * x) + 0.2781 * Math.cos(4 * Math.PI * x) - 0.0836 * Math.cos(6 * Math.PI * x) + 0.0069 * Math.cos(8 * Math.PI * x); break;
        default: w[i] = 1;
      }
    }
    return w;
  }
  const nextPow2 = n => { let p = 1; while (p < n) p <<= 1; return p; };

  // x[i0..i1) bölümü, maske (del) varsa silinenler çıkarılmaz; NaN->0 yerine ortalama
  function segment(x, del, i0, i1) {
    const n = i1 - i0, out = new Float64Array(n);
    let sum = 0, cnt = 0;
    for (let i = 0; i < n; i++) { const v = x[i0 + i]; if ((del && del[i0 + i]) || !isFinite(v)) { out[i] = NaN; } else { out[i] = v; sum += v; cnt++; } }
    const m = cnt ? sum / cnt : 0;
    // boşluklar (silinen / NaN) komşu geçerli örnekler arasında doğrusal doldurulur (ortalama ile doldurmak
    // eğilimli kayıtlarda basamak ve tık üretir); uçlarda en yakın geçerli değer
    for (let i = 0; i < n; i++) if (isNaN(out[i])) {
      let e = i; while (e < n && isNaN(out[e])) e++;
      const a = i > 0 ? out[i - 1] : (e < n ? out[e] : m), b = e < n ? out[e] : a;
      for (let j = i; j < e; j++) out[j] = a + (b - a) * (j - i + 1) / (e - i + 1);
      i = e;
    }
    return out;
  }

  // Welch PSD. opt: nfft, overlap(0..0.9), win, detrend('mean'|'none'), scale('psd'|'amp')
  function welch(x, fs, opt, onProgress) {
    // opt.df verilirse NFFT = fs/Δf (ikinin kuvveti olması gerekmez; Bluestein DFT) — tam Δf çözünürlüğü
    const anyN = opt.df > 0, nfft = anyN ? Math.max(8, Math.min(Math.round(fs / opt.df), x.length)) : Math.min(opt.nfft, nextPow2(x.length)), F = anyN ? fftAny : fft;
    const w = window(opt.win || 'hann', nfft);
    let s1 = 0, s2 = 0; for (let i = 0; i < nfft; i++) { s1 += w[i]; s2 += w[i] * w[i]; }
    let hop = Math.max(1, Math.round(nfft * (1 - (opt.overlap ?? 0.5))));
    const maxSeg = opt.maxSeg || Infinity;   // varsayılan: verinin tamamı kullanılır
    if ((x.length - nfft) / hop + 1 > maxSeg) hop = Math.ceil((x.length - nfft) / (maxSeg - 1));
    const nb = Math.floor(nfft / 2) + 1, acc = new Float64Array(nb), last = nfft % 2 === 0 ? nb - 1 : -1;
    const re = new Float64Array(nfft), im = new Float64Array(nfft);
    let nseg = 0;
    const bad = opt.bad && opt.bad.length === x.length ? opt.bad : null, lim = 0.1 * nfft; let skipped = 0, forced = false;   // bad: doldurulan örnekler; %10'dan fazlası dolgu olan bölüt ortalamaya girmez
    for (let pass = 0; pass < 2 && !nseg; pass++) { if (pass) { if (!skipped) break; forced = true; skipped = 0; }
    for (let st = 0; st + nfft <= x.length; st += hop) {
      if (bad && !pass) { let c = 0; for (let i = st; i < st + nfft; i++) c += bad[i]; if (c > lim) { skipped++; continue; } }
      let mean = 0;
      if (opt.detrend !== 'none') { for (let i = 0; i < nfft; i++) mean += x[st + i]; mean /= nfft; }
      for (let i = 0; i < nfft; i++) { re[i] = (x[st + i] - mean) * w[i]; im[i] = 0; }
      F(re, im, false);
      for (let k = 0; k < nb; k++) acc[k] += re[k] * re[k] + im[k] * im[k];
      nseg++; prg(st / x.length);
    } }
    if (!nseg) { // veri nfft'den kısa
      for (let i = 0; i < nfft; i++) { re[i] = (i < x.length ? x[i] : 0) * w[i]; im[i] = 0; }
      F(re, im, false); for (let k = 0; k < nb; k++) acc[k] = re[k] * re[k] + im[k] * im[k]; nseg = 1;
    }
    const f = new Float64Array(nb), y = new Float64Array(nb);
    for (let k = 0; k < nb; k++) {
      f[k] = k * fs / nfft;
      const p = acc[k] / nseg;
      const e1 = k === 0 || k === last;
      if (opt.scale === 'amp') { y[k] = Math.sqrt(p) * (e1 ? 1 : 2) / s1; }       // tepe genlik
      else if (opt.scale === 'rms') { y[k] = Math.sqrt(p) * (e1 ? 1 : Math.SQRT2) / s1; }
      else { y[k] = p / (fs * s2) * (e1 ? 1 : 2); }                           // birim²/Hz
    }
    // Doğruluk bilgileri: ENBW, etkin ortalama sayısı ve serbestlik derecesi (Welch, örtüşmeli pencere korelasyonu ile)
    const enbw = fs * s2 / (s1 * s1); let K = nseg, ro = 0;
    if (nseg > 1) { let wa = 0; for (let m = 1; m * hop < nfft; m++) { let c = 0; for (let i = 0; i + m * hop < nfft; i++) c += w[i] * w[i + m * hop]; const r = c / s2; if (r < 1e-6) break; wa += 2 * r * r * (1 - m / nseg); } ro = wa; K = nseg / (1 + wa); }
    return {f, y, nseg, nfft, df: fs / nfft, enbw, keff: K, dof: 2 * K, hop, s1, s2, skipped, forced, used: Math.min(1, nseg * Math.min(hop, nfft) / x.length + (nseg ? (nfft - Math.min(hop, nfft)) / x.length : 0))};
  }
  // Ki-kare kuantili (Wilson–Hilferty) ve Welch PSD için %güven aralığı çarpanları [alt, üst]
  function chi2q(p, k) { const z = normQ(p), a = 2 / (9 * k); return k * Math.pow(1 - a + z * Math.sqrt(a), 3); }
  function normQ(p) { // Acklam yaklaşımı
    const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572],
      c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    const pl = 0.02425; let q, r; if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    if (p > 1 - pl) return -normQ(1 - p); q = p - 0.5; r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  function psdCI(dof, conf) { conf = conf || 0.95; const lo = dof / chi2q(1 - (1 - conf) / 2, dof), hi = dof / chi2q((1 - conf) / 2, dof); return [lo, hi]; }

  // Spektrogram: dB, kare sayısı en fazla maxFrames
  function spectrogram(x, fs, opt) {
    const nfft = Math.min(opt.nfft, nextPow2(x.length));
    const w = window(opt.win || 'hann', nfft);
    let s2 = 0; for (let i = 0; i < nfft; i++) s2 += w[i] * w[i];
    let hop = Math.max(1, Math.round(nfft * (1 - (opt.overlap ?? 0.5))));
    const maxFrames = opt.maxFrames || 1500;
    const frames0 = Math.floor((x.length - nfft) / hop) + 1;
    if (frames0 > maxFrames) hop = Math.ceil((x.length - nfft) / (maxFrames - 1));
    const nf = Math.max(1, Math.floor((x.length - nfft) / hop) + 1), nb = nfft / 2 + 1;
    const z = new Float32Array(nf * nb);
    const re = new Float64Array(nfft), im = new Float64Array(nfft);
    // kare adımı pencereden uzunsa (uzun kayıt) aradaki veri atlanmaz: karedeki tüm bölütlerin gücü ortalanır
    const sub = Math.max(1, Math.round(hop / nfft)), pw = new Float64Array(nb);
    for (let fI = 0; fI < nf; fI++) {
      pw.fill(0); let c = 0;
      for (let q = 0; q < sub; q++) {
        const st = fI * hop + Math.floor(q * hop / sub); if (st + nfft > x.length && q) break; let mean = 0; c++;
        for (let i = 0; i < nfft; i++) mean += x[st + i]; mean /= nfft;
        for (let i = 0; i < nfft; i++) { re[i] = (x[st + i] - mean) * w[i]; im[i] = 0; }
        fft(re, im, false); for (let k = 0; k < nb; k++) pw[k] += re[k] * re[k] + im[k] * im[k];
      }
      for (let k = 0; k < nb; k++) z[fI * nb + k] = 10 * Math.log10(pw[k] / c / (fs * s2) + 1e-30); prg(fI / nf);
    }
    return {z, nf, nb, hop, nfft, df: fs / nfft, dt: hop / fs, tStart: (nfft / 2) / fs};
  }

  // ---- Butterworth / biquad ----
  function rbj(type, f0, Q, fs) {
    const w0 = 2 * Math.PI * f0 / fs, cw = Math.cos(w0), sw = Math.sin(w0), al = sw / (2 * Q);
    let b0, b1, b2, a0 = 1 + al, a1 = -2 * cw, a2 = 1 - al;
    if (type === 'lp') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; }
    else if (type === 'hp') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; }
    else if (type === 'notch') { b0 = 1; b1 = -2 * cw; b2 = 1; }
    else throw new Error('tip');
    return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
  }
  function firstOrder(type, fc, fs) {
    const K = Math.tan(Math.PI * fc / fs);
    if (type === 'lp') return [K / (1 + K), K / (1 + K), 0, (K - 1) / (K + 1), 0];
    return [1 / (1 + K), -1 / (1 + K), 0, (K - 1) / (K + 1), 0];
  }
  function butter(type, order, fc, fs) { // type lp|hp
    const sec = []; const N = order;
    fc = Math.min(fc, fs * 0.499);
    for (let k = 1; k <= Math.floor(N / 2); k++) {
      const Q = 1 / (2 * Math.sin((2 * k - 1) * Math.PI / (2 * N)));
      sec.push(rbj(type, fc, Q, fs));
    }
    if (N % 2) sec.push(firstOrder(type, fc, fs));
    return sec;
  }
  // tip: lp|hp|bp|bs|notch ; p: {order, f1, f2, Q}
  function design(type, p, fs) {
    const o = p.order || 4;
    if (type === 'lp') return butter('lp', o, p.f1, fs);
    if (type === 'hp') return butter('hp', o, p.f1, fs);
    if (type === 'bp') return butter('hp', o, p.f1, fs).concat(butter('lp', o, p.f2, fs));
    if (type === 'notch') { const s = []; const n = p.harmonics || 1; for (let h = 1; h <= n; h++) { const f = p.f1 * h; if (f < fs * 0.49) s.push(rbj('notch', f, p.Q || 30, fs)); } return s; }
    if (type === 'peak') { const w0 = 2 * Math.PI * p.f1 / fs, cw = Math.cos(w0), al = Math.sin(w0) / (2 * (p.Q || 1)), A = Math.pow(10, (p.gain || 0) / 40), a0 = 1 + al / A; return [[(1 + al * A) / a0, -2 * cw / a0, (1 - al * A) / a0, -2 * cw / a0, (1 - al / A) / a0]]; }
    if (type === 'bs') { const f0 = Math.sqrt(p.f1 * p.f2), Q = f0 / (p.f2 - p.f1); const s = []; for (let i = 0; i < Math.max(1, Math.floor(o / 2)); i++) s.push(rbj('notch', f0, Q, fs)); return s; }
    throw new Error('Bilinmeyen filtre');
  }
  function sosRun(sos, x, y, reverse) {
    const n = x.length;
    for (let i = 0; i < n; i++) y[i] = x[i];
    let sk = 0; for (const [b0, b1, b2, a1, a2] of sos) {
      let z1 = 0, z2 = 0; prg(sk++ / sos.length);
      if (!reverse) {
        for (let i = 0; i < n; i++) { const v = y[i]; const o = b0 * v + z1; z1 = b1 * v - a1 * o + z2; z2 = b2 * v - a2 * o; y[i] = o; }
      } else {
        for (let i = n - 1; i >= 0; i--) { const v = y[i]; const o = b0 * v + z1; z1 = b1 * v - a1 * o + z2; z2 = b2 * v - a2 * o; y[i] = o; }
      }
    }
  }
  // sıfır faz (ileri-geri) süzme, uçlarda tek yönlü yansıtma
  function filtfilt(sos, x) {
    const n = x.length; if (!sos.length || n < 4) return Float64Array.from(x);
    const pad = Math.min(n - 1, 3000);
    const ext = new Float64Array(n + 2 * pad);
    for (let i = 0; i < pad; i++) { ext[pad - 1 - i] = 2 * x[0] - x[i + 1]; ext[pad + n + i] = 2 * x[n - 1] - x[n - 2 - i]; }
    ext.set(x, pad);
    const t = new Float64Array(ext.length);
    part(0, 0.5, () => sosRun(sos, ext, t, false)); part(0.5, 1, () => sosRun(sos, t, ext, true));
    return ext.slice(pad, pad + n);
  }

  // ---- Hampel / medyan ----
  // robust (Temizle › Hampel): (1) pencerede MAD = 0 olsa da (basamaklı / kuantalı veri) ölçek en az veri adımı (q) alınır;
  // (2) gerçek seviye değişimlerinin kenarı silinmesin: noktanın bir yanındaki yarım pencerenin medyanına yakınsa sıçrama sayılmaz
  function hampelFlags(x, k, nsig, del, gmin, robust) {
    const n = x.length, w = 2 * k + 1, buf = new Float64Array(w), dev = new Float64Array(w);
    const flags = [];
    let q = 0;
    if (robust) {
      let mx = 0; for (let i = 0; i < n; i++) if (!(del && del[i]) && isFinite(x[i]) && Math.abs(x[i]) > mx) mx = Math.abs(x[i]);   // silinmiş dev değerler veri adımını bozmasın
      const tiny = mx * 1e-9; q = Infinity;
      for (let i = 1; i < n; i++) { const d = Math.abs(x[i] - x[i - 1]); if (d > tiny && d < q && !(del && (del[i] || del[i - 1]))) q = d; }
      if (!isFinite(q)) return new Uint32Array(0);
    }
    const LB = robust ? Math.max(nsig * q, gmin || 0) : 0;   // eşiğin alt sınırı
    const sideMed = (a, b) => { let m = 0; for (let j = a; j <= b; j++) if (!(del && del[j]) && isFinite(x[j])) buf[m++] = x[j]; if (!m) return NaN; const s2 = buf.subarray(0, m).sort(); return s2[m >> 1]; };
    for (let i = 0; i < n; i++) {
      if (!(i & 32767)) prg(i / n);
      if (del && del[i]) continue;
      if (!isFinite(x[i])) continue;
      const a = Math.max(0, i - k), b = Math.min(n - 1, i + k); let m = 0;
      for (let j = a; j <= b; j++) if (!(del && del[j]) && isFinite(x[j])) buf[m++] = x[j];   // silinmiş / NaN örnekler medyanı bozmasın
      if (m < 3) continue;
      if (LB > 0) { const xi = x[i]; let near = 0; for (let j = 0; j < m; j++) if (Math.abs(buf[j] - xi) <= LB) near++; if (2 * near > m) continue; }   // medyan ±LB içinde: sıçrama olamaz (sıralamadan hızlı)
      // küçük pencerede ekleme sıralaması, TypedArray.sort'tan çok daha hızlı
      const sub = buf.subarray(0, m); if (m <= 64) { for (let u = 1; u < m; u++) { const t = sub[u]; let w2 = u - 1; while (w2 >= 0 && sub[w2] > t) { sub[w2 + 1] = sub[w2]; w2--; } sub[w2 + 1] = t; } } else sub.sort();
      const med = sub[m >> 1];
      for (let j = 0; j < m; j++) dev[j] = Math.abs(sub[j] - med);
      const dsub = dev.subarray(0, m); if (m <= 64) { for (let u = 1; u < m; u++) { const t = dsub[u]; let w2 = u - 1; while (w2 >= 0 && dsub[w2] > t) { dsub[w2 + 1] = dsub[w2]; w2--; } dsub[w2 + 1] = t; } } else dsub.sort();
      const mad = 1.4826 * dsub[m >> 1];
      const d = Math.abs(x[i] - med);
      if (!robust) { if (mad > 0 && d > nsig * mad && d > (gmin || 0)) flags.push(i); continue; }
      const thr = Math.max(nsig * Math.max(mad, q), gmin || 0);
      if (!(d > thr)) continue;
      if (Math.abs(x[i] - sideMed(a, i - 1)) <= thr || Math.abs(x[i] - sideMed(i + 1, b)) <= thr) continue;   // seviye değişiminin kenarı
      flags.push(i);
    }
    return Uint32Array.from(flags);
  }

  // ---- Otomatik sıçrama temizleme (Temizle › Otomatik temizle) ----
  // 1) NaN/Inf ve "bozuk" değerler: medyandan sapmaların büyüklük (log10) dağılımında, verinin gövdesinden en az
  //    `gap` onluk (10^gap kat) kopuk duran üst grup (ör. ±1e155 gibi yanlış çözülmüş örnekler). Küme hâlinde gelseler de bulunur.
  // 2) kalan sıçramalar: bozuk noktalar dışarıda bırakılarak yinelemeli Hampel (seviye değişimlerinin kenarı korunur). |değer| > 1e20 her zaman bozuk sayılır.
  const ABSURD = 1e20;   // int64 aralığının da üstü: ölçülmüş bir değer olamaz
  function grossFlags(x, del, gap) {
    const n = x.length, step = Math.max(1, Math.floor(n / 200000)), smp = [];
    for (let i = 0; i < n; i += step) { const v = x[i]; if (!(del && del[i]) && isFinite(v)) smp.push(v); }
    const out = {mask: new Uint8Array(n), thr: Infinity, med: NaN};
    if (smp.length >= 8) {
      const so = Float64Array.from(smp).sort(), med = so[so.length >> 1]; out.med = med;
      const d = Float64Array.from(smp, v => Math.abs(v - med)).sort(), N = d.length;
      let i0 = N >> 1; while (i0 < N && !(d[i0] > 0)) i0++;   // gövde: sapmaların alt yarısı
      for (let i = Math.max(i0, 1); i < N; i++) {
        if (!(d[i - 1] > 0)) { const ref = Math.abs(med); if (i === i0 && ref > 0 && Math.log10(d[i] / ref) >= gap && (N - i) / N <= 0.45) { out.thr = Math.sqrt(d[i] * ref); break; } continue; }
        if (Math.log10(d[i] / d[i - 1]) >= gap && (N - i) / N <= 0.45) { out.thr = Math.sqrt(d[i] * d[i - 1]); break; }
      }
    }
    for (let i = 0; i < n; i++) { if (del && del[i]) continue; const v = x[i]; if (!isFinite(v) || Math.abs(v - out.med) > out.thr || Math.abs(v) > ABSURD) out.mask[i] = 1; }
    return out;
  }
  function spikeAuto(x, del, opt) {
    opt = opt || {}; const n = x.length, nsig = opt.nsig || 6, gap = opt.gap || 3, it = opt.iter || 3;
    const g = grossFlags(x, del, gap), m = g.mask; let gross = 0, run = 0, maxRun = 0;
    for (let i = 0; i < n; i++) { if (m[i]) { gross++; if (++run > maxRun) maxRun = run; } else run = 0; }
    const dm = new Uint8Array(n); for (let i = 0; i < n; i++) dm[i] = (del && del[i]) || m[i] ? 1 : 0;
    const k = opt.k || 30;   // bozuk noktalar medyana girmez: uzun bozuk kümeler pencereyi büyütmeyi gerektirmez
    // en az sapma: verinin yayılımının (%1–%99) bir kesri; kuantalı tabanda MAD = 0 iken küçük, olağan dalgalanmalar silinmesin
    let gmin = opt.gmin || 0;
    if (opt.gminFrac) { const st = Math.max(1, Math.floor(n / 100000)), sm = []; for (let i = 0; i < n; i += st) if (!dm[i] && isFinite(x[i])) sm.push(x[i]);
      if (sm.length > 10) { const so = Float64Array.from(sm).sort(), L = so.length; gmin = Math.max(gmin, opt.gminFrac * (so[Math.floor(L * 0.99)] - so[Math.floor(L * 0.01)])); } }
    let local = 0;
    if (opt.local !== false) for (let r = 0; r < it; r++) {
      const f = part(r / it, (r + 1) / it, () => hampelFlags(x, k, nsig, dm, gmin, true)); if (!f.length) break;
      for (const i of f) { dm[i] = 1; m[i] = 1; } local += f.length;
    }
    const idx = new Uint32Array(gross + local); let j = 0; for (let i = 0; i < n; i++) if (m[i]) idx[j++] = i;
    return {idx: idx.subarray(0, j), gross, local, thr: g.thr, med: g.med, k, gmin};
  }

  // ---- Akustik temizleme ----
  function detrendLinear(x) {
    const n = x.length; let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) { sx += i; sy += x[i]; sxx += i * i; sxy += i * x[i]; }
    const d = n * sxx - sx * sx || 1, b = (n * sxy - sx * sy) / d, a = (sy - b * sx) / n;
    const o = new Float64Array(n); for (let i = 0; i < n; i++) o[i] = x[i] - (a + b * i); return o;
  }
  // tık/pop: Hampel ile işaretle, genişlet, doğrusal ara değerle
  // Genel gürültü düzeyi (birinci farkın sağlam σ'sı): küçük pencerede MAD'in rastlantısal küçülmesinden doğan yanlış alarmları önler
  function clickMin(x) {
    const n = x.length, d = new Float64Array(Math.max(0, n - 1)); for (let i = 1; i < n; i++) d[i - 1] = Math.abs(x[i] - x[i - 1]);
    if (!d.length) return 0; const s = d.slice().sort(); return 6 * 1.4826 * s[s.length >> 1] / Math.SQRT2;
  }
  // protect (örnek sayısı, ör. 2 ms): fiziksel darbeler (ör. cıvata kopması) korunur — yalnız birkaç örneklik, ardından
  // çınlama / sönüm gelmeyen yalıtık sıçramalar (sensör / iletim tıkı) düzeltilir.
  function declick(x, k, nsig, grow, protect) {
    let flags = hampelFlags(x, k, nsig, null, clickMin(x)), kept = 0;
    const n = x.length, bad = new Uint8Array(n);
    if (protect > 0 && flags.length) {
      const P = Math.max(4, protect | 0), keep = [], rmsAt = (a, b) => { a = Math.max(0, a); b = Math.min(n, b); let q = 0; for (let i = a; i < b; i++) q += x[i] * x[i]; return b > a ? Math.sqrt(q / (b - a)) : 0; };
      for (let u = 0; u < flags.length;) {
        let v = u; while (v + 1 < flags.length && flags[v + 1] - flags[v] <= 2) v++;
        const i0 = flags[u], i1 = flags[v] + 1, before = rmsAt(i0 - 3 - 4 * P, i0 - 3), after = rmsAt(i1 + 3, i1 + 3 + 4 * P);
        if (i1 - i0 <= 4 && after <= 2.5 * before + 1e-300) for (let q = u; q <= v; q++) keep.push(flags[q]); else kept++;
        u = v + 1;
      }
      flags = keep;
    }
    for (const i of flags) for (let j = Math.max(0, i - grow); j <= Math.min(n - 1, i + grow); j++) bad[j] = 1;
    const o = Float64Array.from(x); let cnt = 0;
    for (let i = 0; i < n; ) {
      if (!bad[i]) { i++; continue; }
      let j = i; while (j < n && bad[j]) j++;
      const a = i > 0 ? o[i - 1] : (j < n ? o[j] : 0), b = j < n ? o[j] : a;
      for (let m = i; m < j; m++) o[m] = a + (b - a) * (m - i + 1) / (j - i + 1);
      cnt += j - i; i = j;
    }
    return {y: o, count: cnt, events: flags.length, kept};
  }
  // Sessiz bölüm yokken gürültü tabanı: her frekans için en düşük %pct çerçeve gücü (minimum istatistik).
  // Gauss gürültüde güç üstel dağılımlıdır: pct. yüzdelik = -ln(1-pct)·ortalama → ortalamaya çevrilir.
  function noiseFloorMinStat(x, N, pct) {
    pct = pct || 0.1; const nb = N / 2 + 1, w = window('hann', N), re = new Float64Array(N), im = new Float64Array(N);
    const nfr = Math.floor((x.length - N) / (N / 2)) + 1; if (nfr < 8) throw new Error('Gürültü tabanı tahmini için kayıt çok kısa');
    const use = Math.min(nfr, 600), P = []; for (let k = 0; k < nb; k++) P.push(new Float64Array(use));
    for (let f = 0; f < use; f++) {
      const st = Math.round(f * (nfr - 1) / Math.max(1, use - 1)) * (N / 2);
      for (let i = 0; i < N; i++) { re[i] = x[st + i] * w[i]; im[i] = 0; } fft(re, im, false);
      for (let k = 0; k < nb; k++) P[k][f] = re[k] * re[k] + im[k] * im[k]; prg(f / use);
    }
    const out = new Float64Array(nb), q = Math.max(0, Math.floor(pct * (use - 1))), c = -Math.log(1 - pct) ;
    for (let k = 0; k < nb; k++) { P[k].sort(); out[k] = P[k][q] / c; }
    // Sabit tonlarda yüzdelik tahmini gürültüyü şişirir (tonlar üstel dağılımlı değil): komşu medyanına göre sınırla
    const cap = new Float64Array(nb), R = 10;
    for (let k = 0; k < nb; k++) { const a = Math.max(0, k - R), b = Math.min(nb, k + R + 1), v = Array.from(out.subarray(a, b)).sort((p, r) => p - r); cap[k] = 2 * v[v.length >> 1]; }
    for (let k = 0; k < nb; k++) if (out[k] > cap[k]) out[k] = cap[k];
    return out;
  }
  // Test seviyesi plato tespiti (ör. -9/-6/-3/0 dB): pencere RMS'i dB'ye çevrilir, adım katlarına yuvarlanır, ardışık aynı seviyeler birleştirilir.
  // opt: step (dB), minDur (s), win (s), ref (Grms; verilmezse en yüksek seviye = 0 dB)
  function levelSegments(x, fs, opt) {
    const step = opt.step || 3, W = Math.max(64, Math.round((opt.win || 0.5) * fs)), nw = Math.floor(x.length / W), rms = new Float64Array(nw);
    for (let k = 0; k < nw; k++) { let s = 0, s2 = 0; for (let i = k * W; i < (k + 1) * W; i++) { s += x[i]; s2 += x[i] * x[i]; } const m = s / W; rms[k] = Math.sqrt(Math.max(0, s2 / W - m * m)); }
    const so = Array.from(rms).sort((a, b) => a - b); let ref = opt.ref || so[Math.min(nw - 1, Math.floor(nw * 0.95))] || 1;
    const lab = new Array(nw).fill(null), dbv = new Float64Array(nw), minLvl = -(step * 7 + step / 2);
    for (let k = 0; k < nw; k++) { const d = 20 * Math.log10(Math.max(rms[k], 1e-300) / ref); dbv[k] = d; if (d < minLvl) { lab[k] = 'idle'; continue; } const q = (Math.min(opt.ref ? 99 : 0, Math.round(d / step) * step)) || 0; if (Math.abs(d - q) <= 0.35 * step) lab[k] = q; }
    for (let k = 1; k + 1 < nw; k++) if (lab[k] === null && lab[k - 1] !== null && lab[k - 1] === lab[k + 1]) lab[k] = lab[k - 1];
    const segs = [], minW = Math.max(1, Math.ceil((opt.minDur || 1) * fs / W));
    for (let k = 0; k < nw;) {
      if (lab[k] === null || lab[k] === 'idle') { k++; continue; }
      let e = k; while (e < nw && lab[e] === lab[k]) e++;
      if (e - k >= minW) { let s = 0, s2 = 0; const i0 = k * W, i1 = e * W; for (let i = i0; i < i1; i++) { s += x[i]; s2 += x[i] * x[i]; } const m = s / (i1 - i0), g = Math.sqrt(Math.max(0, s2 / (i1 - i0) - m * m)); segs.push({level: lab[k], i0, i1, grms: g, db: 20 * Math.log10(g / ref)}); }
      k = e;
    }
    return {segs, ref, rms, win: W};
  }
  // Spektral gürültü azaltma: noiseSeg gürültü profili çıkarmak için
  function spectralDenoise(x, noiseSeg, opt) {
    const N = opt.nfft || 2048, hop = N / 4, w = window('hann', N);
    const nb = N / 2 + 1, re = new Float64Array(N), im = new Float64Array(N);
    let Pn = new Float64Array(nb), cnt = 0;
    if (opt.noisePower) Pn = Float64Array.from(opt.noisePower);
    else {
      for (let st = 0; st + N <= noiseSeg.length; st += hop) {
        for (let i = 0; i < N; i++) { re[i] = noiseSeg[st + i] * w[i]; im[i] = 0; }
        fft(re, im, false); for (let k = 0; k < nb; k++) Pn[k] += re[k] * re[k] + im[k] * im[k]; cnt++;
      }
      if (!cnt) throw new Error('Gürültü aralığı en az ' + N + ' örnek olmalı.');
      for (let k = 0; k < nb; k++) Pn[k] /= cnt;
    }
    if (opt.minVar > 0) { let sw = 0; for (let i = 0; i < N; i++) sw += w[i] * w[i]; const pf = opt.minVar * sw; for (let k = 0; k < nb; k++) if (Pn[k] < pf) Pn[k] = pf; }   // ör. kuantalama gürültüsü q²/12
    const alpha = opt.alpha ?? 2, floor = Math.pow(10, -(opt.reduceDb ?? 15) / 20);
    const n = x.length, out = new Float64Array(n + N), norm = new Float64Array(n + N);
    const pad = new Float64Array(n + 2 * N); pad.set(x, N);
    // karar yönlendirmeli (Ephraim–Malah) a priori SNR ile Wiener kazancı: kısa süreli gürültü tepelerinin bıraktığı
    // "müzikal" kalıntıyı ve arka plan dip gürültüsünü klasik spektral çıkarmadan çok daha iyi bastırır
    let prevG = new Float64Array(nb).fill(1); const prevS = new Float64Array(nb), dd = opt.dd ?? 0.98, ov = alpha / 2;
    for (let st = 0; st + N <= pad.length; st += hop) {
      prg(st / pad.length); for (let i = 0; i < N; i++) { re[i] = pad[st + i] * w[i]; im[i] = 0; }
      fft(re, im, false);
      const G = new Float64Array(nb);
      for (let k = 0; k < nb; k++) {
        const py = re[k] * re[k] + im[k] * im[k] + 1e-30, pn = ov * Pn[k] + 1e-30, gam = py / pn;
        const xi = Math.max(1e-3, dd * prevS[k] / pn + (1 - dd) * Math.max(0, gam - 1));
        const g = Math.max(floor, xi / (1 + xi)); prevS[k] = g * g * py;
        G[k] = g;
      }
      prevG = G;
      // frekans yönünde hafif yumuşatma
      const Gs = new Float64Array(nb); for (let k = 0; k < nb; k++) Gs[k] = (G[Math.max(0, k - 1)] + 2 * G[k] + G[Math.min(nb - 1, k + 1)]) / 4;
      for (let k = 0; k < nb; k++) { re[k] *= Gs[k]; im[k] *= Gs[k]; if (k > 0 && k < nb - 1) { re[N - k] = re[k]; im[N - k] = -im[k]; } }
      fft(re, im, true);
      for (let i = 0; i < N; i++) { const t = st + i - N; if (t >= 0 && t < n) { out[t] += re[i] / N * w[i]; norm[t] += w[i] * w[i]; } }
    }
    const y = new Float64Array(n); for (let i = 0; i < n; i++) y[i] = norm[i] > 1e-9 ? out[i] / norm[i] : x[i];
    return y;
  }

  // ---- yardımcılar ----
  function resample(x, n) { // doğrusal, bağıl konuma göre
    if (x.length === n) return x;
    const o = new Float64Array(n), m = x.length;
    if (m === 1) { o.fill(x[0]); return o; }
    const r = (m - 1) / Math.max(1, n - 1);
    for (let i = 0; i < n; i++) { const p = i * r, i0 = Math.floor(p), i1 = Math.min(m - 1, i0 + 1), f = p - i0; o[i] = x[i0] * (1 - f) + x[i1] * f; }
    return o;
  }
  function stats(x, del, i0, i1) {
    let n = 0, s = 0, s2 = 0, mn = Infinity, mx = -Infinity, nd = 0, c = NaN;   // c: ilk değer; toplamlar ondan farkla alınır (büyük ofsette std kaybolmaz)
    for (let i = i0; i < i1; i++) {
      if (del && del[i]) { nd++; continue; }
      const v = x[i]; if (!isFinite(v)) continue;
      if (!n) c = v; n++; const u = v - c; s += u; s2 += u * u; if (v < mn) mn = v; if (v > mx) mx = v;
    }
    const du = n ? s / n : NaN, mean = c + du, vr = n ? Math.max(0, s2 / n - du * du) : NaN, rms = n ? Math.sqrt(vr + mean * mean) : NaN;
    const std = n > 1 ? Math.sqrt(vr * n / (n - 1)) : NaN;
    return {n, mean, rms, std, min: mn, max: mx, p2p: mx - mn, deleted: nd};
  }
  // opt.float: 32-bit IEEE kayan nokta (değerler ölçeklenmeden; ör. Pa), aksi hâlde 16-bit PCM (−1…1)
  function wavBlob(y, rate, opt) {
    if (opt && opt.float) {
      const n = y.length, buf = new ArrayBuffer(58 + n * 4), dv = new DataView(buf), wr = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
      wr(0, 'RIFF'); dv.setUint32(4, 50 + n * 4, true); wr(8, 'WAVE'); wr(12, 'fmt '); dv.setUint32(16, 18, true);
      dv.setUint16(20, 3, true); dv.setUint16(22, 1, true); dv.setUint32(24, rate, true); dv.setUint32(28, rate * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 32, true); dv.setUint16(36, 0, true);
      wr(38, 'fact'); dv.setUint32(42, 4, true); dv.setUint32(46, n, true); wr(50, 'data'); dv.setUint32(54, n * 4, true);
      for (let i = 0; i < n; i++) dv.setFloat32(58 + i * 4, y[i], true);
      return new Blob([buf], {type: 'audio/wav'});
    }
    const n = y.length, buf = new ArrayBuffer(44 + n * 2), dv = new DataView(buf);
    const wr = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    wr(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); wr(8, 'WAVE'); wr(12, 'fmt '); dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true);
    dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); wr(36, 'data'); dv.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, y[i])) * 32767, true);
    return new Blob([buf], {type: 'audio/wav'});
  }
  // ---------- Konuşma / olay odaklı akustik iyileştirme ----------
  function expint1(v) {   // E1(v), v > 0 (Abramowitz–Stegun 5.1.53 / 5.1.56)
    if (v <= 0) return 50; if (v > 60) return 0;
    if (v <= 1) return -Math.log(v) - 0.57721566 + v * (0.99999193 + v * (-0.24991055 + v * (0.05519968 + v * (-0.00976004 + v * 0.00107857))));
    return Math.exp(-v) / v * (v * v + 2.334733 * v + 0.250621) / (v * v + 3.330657 * v + 1.681534);
  }
  // OM-LSA + MCRA (Cohen & Berdugo 2001): gürültü kayıt boyunca izlenir (yerel minimuma göre konuşma varlığı, değişken
  // yumuşatma), her zaman-frekans hücresi için konuşma olasılığı p hesaplanır, kazanç G = G_H1^p · Gmin^(1−p).
  // opt: gminDb (−25), noisePower (başlangıç profili), minVar (kuantalama tabanı), protect (olay koruma, varsayılan açık),
  // ddAlpha (0.92). Olay koruma: geniş bantlı ani enerji sıçramasında (darbe, kopma, çarpma) kazanç ~120 ms boyunca anlık
  // SNR'ye göre açılır ve gürültü tahmini dondurulur; kısa olaylar bastırılmaz, gürültü sanılmaz. Dönüş: {y, events, noisePower}
  function omlsa(x, fs, opt) {
    opt = opt || {};
    let N = 256; while (N < fs * 0.032 && N < 4096) N *= 2;
    const hop = N / 4, nb = N / 2 + 1, w = window('hann', N), n = x.length, hopMs = hop / fs * 1000;
    const ad = Math.pow(0.95, hopMs / 8), as = Math.pow(0.8, hopMs / 8), ap = Math.pow(0.2, hopMs / 8), aDD = opt.ddAlpha ?? 0.92, beta = Math.pow(0.7, hopMs / 8);
    const L = Math.max(8, Math.round(800 / hopMs)), delta = 5, gmin = Math.pow(10, (opt.gminDb ?? -25) / 20), qmax = 0.95, hold = Math.round(120 / hopMs);
    let sw = 0; for (let i = 0; i < N; i++) sw += w[i] * w[i]; const pf = (opt.minVar || 0) * sw;
    const re = new Float64Array(N), im = new Float64Array(N), Y2 = new Float64Array(nb), lam = new Float64Array(nb), S = new Float64Array(nb), Smin = new Float64Array(nb), Stmp = new Float64Array(nb);
    const pp = new Float64Array(nb), xiPrev = new Float64Array(nb), zeta = new Float64Array(nb), G = new Float64Array(nb), Sf = new Float64Array(nb), xi = new Float64Array(nb), gam = new Float64Array(nb), Gs = new Float64Array(nb);
    const pad = new Float64Array(n + 2 * N); pad.set(x, N);
    const out = new Float64Array(n + 2 * N), norm = new Float64Array(n + 2 * N), nfr = Math.floor((pad.length - N) / hop) + 1;
    if (opt.noisePower) lam.set(opt.noisePower);
    else lam.set(part(0, 0.03, () => noiseFloorMinStat(x.length >= N * 8 ? x : Float64Array.from({length: N * 8}, (_, i) => x[i % x.length] || 0), N, 0.2)));
    // noiseFloor: sessiz bölümden ölçülen profil (|FFT|², N noktalı Hann) — izlenen gürültü hiçbir zaman bunun altına inmez;
    // çıtırtılı / dürtülü arka planda MCRA'nın minimuma dayalı tahmini gürültüyü düşük gösterir, profil tabanı bunu önler
    const nfl = opt.noiseFloor ? Float64Array.from(opt.noiseFloor, v => v * (opt.floorScale ?? 1)) : null;
    for (let k = 0; k < nb; k++) { if (nfl && lam[k] < nfl[k]) lam[k] = nfl[k]; if (lam[k] < pf) lam[k] = pf; S[k] = Smin[k] = Stmp[k] = lam[k]; xiPrev[k] = 1; G[k] = 1; }
    const lo = Math.max(1, Math.round(100 / fs * N)), hi = Math.min(nb - 1, Math.round(Math.min(8000, fs * 0.45) / fs * N));
    const zl = 0.1, zh = Math.pow(10, -0.5), lz = Math.log10(zh / zl), pmap = z => z <= zl ? 0 : z >= zh ? 1 : Math.log10(z / zl) / lz;
    let evHold = 0, prevE = 0, evOn = -1; const events = [], cz = new Float64Array(nb + 1);
    for (let f = 0; f < nfr; f++) {
      const st = f * hop; prg(0.03 + 0.97 * f / nfr);
      for (let i = 0; i < N; i++) { re[i] = pad[st + i] * w[i]; im[i] = 0; } fft(re, im, false);
      for (let k = 0; k < nb; k++) Y2[k] = re[k] * re[k] + im[k] * im[k];
      // MCRA: zaman-frekansta yumuşatılmış güç, yerel minimum, konuşma varlığı → değişken yumuşatmalı gürültü
      for (let k = 0; k < nb; k++) Sf[k] = 0.25 * Y2[Math.max(0, k - 1)] + 0.5 * Y2[k] + 0.25 * Y2[Math.min(nb - 1, k + 1)];
      for (let k = 0; k < nb; k++) { S[k] = as * S[k] + (1 - as) * Sf[k]; if (S[k] < Smin[k]) Smin[k] = S[k]; if (S[k] < Stmp[k]) Stmp[k] = S[k]; }
      if (f % L === L - 1) for (let k = 0; k < nb; k++) { Smin[k] = Math.min(Stmp[k], S[k]); Stmp[k] = S[k]; }
      // olay: bandın genelinde enerji önceki çerçevelerin ve gürültünün çok üstüne ani sıçrar
      let E = 0, En = 0, hot = 0; for (let k = lo; k <= hi; k++) { E += Y2[k]; En += lam[k]; if (Y2[k] > 10 * lam[k]) hot++; }
      if (opt.protect !== false && E > 6 * (prevE + 1e-300) && E > 30 * En && hot > 0.3 * (hi - lo + 1)) { if (!evHold && evOn < 0) evOn = Math.max(0, st - N); evHold = hold; }
      prevE = 0.6 * prevE + 0.4 * E;
      for (let k = 0; k < nb; k++) {
        pp[k] = ap * pp[k] + (1 - ap) * (S[k] > delta * Smin[k] ? 1 : 0);
        if (!evHold) { const a = ad + (1 - ad) * pp[k]; lam[k] = a * lam[k] + (1 - a) * Y2[k]; if (lam[k] < pf) lam[k] = pf; if (nfl && lam[k] < nfl[k]) lam[k] = nfl[k]; }
      }
      for (let k = 0; k < nb; k++) { gam[k] = Y2[k] / (lam[k] + 1e-300); xi[k] = Math.max(1e-3, aDD * G[k] * G[k] * xiPrev[k] + (1 - aDD) * Math.max(gam[k] - 1, 0)); zeta[k] = beta * zeta[k] + (1 - beta) * xi[k]; cz[k + 1] = cz[k] + zeta[k]; }
      let zf = 0; for (let k = lo; k <= hi; k++) zf += zeta[k]; const Pf = pmap(zf / (hi - lo + 1));
      const avg = (c, r) => { const a = Math.max(0, c - r), b = Math.min(nb - 1, c + r); return (cz[b + 1] - cz[a]) / (b - a + 1); };
      for (let k = 0; k < nb; k++) {
        const q = Math.min(qmax, 1 - pmap(avg(k, 1)) * pmap(avg(k, 15)) * Pf), v = gam[k] * xi[k] / (1 + xi[k]);
        const gh1 = Math.min(1, xi[k] / (1 + xi[k]) * Math.exp(0.5 * expint1(Math.max(v, 1e-6))));
        const p = 1 / (1 + q / (1 - q) * (1 + xi[k]) * Math.exp(-Math.min(v, 50)));
        let g = Math.pow(gh1, p) * Math.pow(gmin, 1 - p);
        if (evHold) g = Math.max(g, 1 - 1 / Math.max(gam[k], 1));   // olay sırasında anlık Wiener: gecikmesiz açılır
        G[k] = Math.max(gmin, Math.min(1, g)); xiPrev[k] = gam[k];
      }
      // konuşma olasılığı düşük bölgede kazanç frekansta hafif yumuşatılır ("müzikal" kalıntı azalır)
      for (let k = 0; k < nb; k++) Gs[k] = k > 0 && k < nb - 1 && pp[k] < 0.5 && !evHold ? (G[k - 1] + 2 * G[k] + G[k + 1]) / 4 : G[k];
      for (let k = 0; k < nb; k++) { re[k] *= Gs[k]; im[k] *= Gs[k]; if (k > 0 && k < nb - 1) { re[N - k] = re[k]; im[N - k] = -im[k]; } }
      fft(re, im, true);
      for (let i = 0; i < N; i++) { out[st + i] += re[i] / N * w[i]; norm[st + i] += w[i] * w[i]; }
      if (evHold && !--evHold && evOn >= 0) { events.push([evOn, Math.min(n, st)]); evOn = -1; }
    }
    if (evOn >= 0) events.push([evOn, n]);
    const y = new Float64Array(n); for (let i = 0; i < n; i++) { const t = i + N; y[i] = norm[t] > 1e-9 ? out[t] / norm[t] : x[i]; }
    return {y, events, noisePower: lam, nfft: N};
  }
  // Ani olay (darbe) bulucu: 2 ms'lik enerji zarfı arka planın (önceki 0,4 s'nin medyanı) en az thrDb üstüne ani
  // çıkarsa olay başlar; zarf arka planın 2 katına inince (ya da 1 s sonra) biter. Dönüş: [{i0, i1, ip, peak, db}]
  function transientEvents(x, fs, opt) {
    opt = opt || {}; const W = Math.max(8, Math.round(fs * 0.002)), nf = Math.floor(x.length / W), thr = Math.pow(10, (opt.thrDb ?? 12) / 10), e = new Float64Array(nf);
    let m = 0; for (let i = 0; i < x.length; i++) m += x[i]; m /= Math.max(1, x.length);
    for (let j = 0; j < nf; j++) { let q = 0; for (let i = j * W; i < (j + 1) * W; i++) { const v = x[i] - m; q += v * v; } e[j] = q / W; }
    const B = Math.max(20, Math.round(0.4 / 0.002)), bg = new Float64Array(nf), tmp = [];
    for (let j = 0; j < nf; j += 10) { tmp.length = 0; for (let k = Math.max(0, j - B); k < j; k++) tmp.push(e[k]); if (!tmp.length) for (let k = j; k < Math.min(nf, j + B); k++) tmp.push(e[k]); tmp.sort((a, b) => a - b); const md = tmp[tmp.length >> 1] || 1e-300; for (let k = j; k < Math.min(nf, j + 10); k++) bg[k] = md; }
    const ev = [], maxLen = Math.round(1 / 0.002);
    for (let j = 1; j < nf; j++) {
      const pre = Math.max(e[j - 1], j > 1 ? e[j - 2] : 0, j > 2 ? e[j - 3] : 0);
      if (!(e[j] > thr * bg[j] && e[j] > 6 * pre + 1e-300)) continue;
      // geniş bant / yüksek frekans payı: türev enerjisinin enerjiye oranı (ses perdeli konuşmada küçük, darbede büyük)
      { let q = 0, d = 0; for (let i = j * W + 1; i < Math.min(x.length, (j + 3) * W); i++) { q += (x[i] - m) ** 2; d += (x[i] - x[i - 1]) ** 2; } if (fs / (2 * Math.PI) * Math.sqrt(d / (q + 1e-300)) < (opt.fc ?? 2700)) continue; }   // eşdeğer merkez frekansı (Hz)
      const b0 = bg[j]; let k = j, pk = 0, ip = j * W;
      while (k < nf && k - j < maxLen && e[k] > 2 * b0) { for (let i = k * W; i < (k + 1) * W; i++) { const a = Math.abs(x[i] - m); if (a > pk) { pk = a; ip = i; } } k++; }
      const db = 10 * Math.log10(Math.max(...Array.from(e.subarray(j, Math.max(j + 1, k)))) / (b0 + 1e-300));
      // çok kısa (< 4 ms) patlamalar ancak çok güçlüyse (≥ 25 dB) olay sayılır: tek tük çıtırtı olay listesini doldurmaz
      if ((k - j) * W < fs * 0.004 && db < (opt.shortDb ?? 25)) { j = k; continue; }
      ev.push({i0: j * W, i1: Math.min(x.length, k * W), ip, peak: pk, db});
      j = k + Math.round(0.05 / 0.002);
    }
    return ev;
  }
  // Konuşma bulucu (rVAD-fast'tan esinlenir): 20 ms çerçevede 300–3400 Hz bant enerjisinin gürültü tabanına oranı (SNR) ve
  // spektral düzlük (perdeli seste düşük). Kısa boşluklar birleştirilir, çok kısa parçalar atılır; darbe olayları konuşma sayılmaz.
  // Dönüş: [{i0, i1, snr}]
  function speechSegments(x, fs, opt) {
    opt = opt || {}; let N = 256; while (N < fs * 0.02 && N < 4096) N *= 2;
    const hop = Math.round(fs * 0.01), w = window('hann', N), nb = N / 2 + 1, re = new Float64Array(N), im = new Float64Array(N);
    const k0 = Math.max(1, Math.round(300 / fs * N)), k1 = Math.min(nb - 1, Math.round(Math.min(3400, fs * 0.45) / fs * N)), nf = Math.max(0, Math.floor((x.length - N) / hop) + 1);
    const E = new Float64Array(nf), F = new Float64Array(nf);
    for (let f = 0; f < nf; f++) {
      prg(f / nf); let m = 0; for (let i = 0; i < N; i++) m += x[f * hop + i]; m /= N;
      for (let i = 0; i < N; i++) { re[i] = (x[f * hop + i] - m) * w[i]; im[i] = 0; } fft(re, im, false);
      let s = 0, lg = 0; for (let k = k0; k <= k1; k++) { const p = re[k] * re[k] + im[k] * im[k] + 1e-300; s += p; lg += Math.log(p); }
      const c = k1 - k0 + 1; E[f] = s / c; F[f] = Math.exp(lg / c) / (s / c);
    }
    // gürültü tabanı: 1,5 s'lik bloklarda en düşük %15 bant enerjisi (değişen gürültüyü izler)
    const Bk = Math.max(30, Math.round(1.5 / 0.01)), floor = new Float64Array(nf);
    for (let a = 0; a < nf; a += Bk) { const b = Math.min(nf, a + Bk), v = Array.from(E.subarray(Math.max(0, a - Bk), Math.min(nf, b + Bk))).sort((p, q) => p - q), fl = v[Math.floor(v.length * 0.15)] || 1e-300; for (let k = a; k < b; k++) floor[k] = fl; }
    const thr = Math.pow(10, (opt.snrDb ?? 6) / 10), fmax = opt.flat ?? 0.3, sp = new Uint8Array(nf), ev = opt.events || [];
    for (let f = 0; f < nf; f++) sp[f] = E[f] > thr * floor[f] && F[f] < fmax ? 1 : 0;
    for (const e of ev) for (let f = Math.max(0, Math.floor(e.i0 / hop) - 2); f <= Math.min(nf - 1, Math.ceil(e.i1 / hop) + 12); f++) sp[f] = 0;   // darbe ve 120 ms sönümü
    // 150 ms askı, 250 ms'den kısa boşlukları birleştir, 200 ms'den kısa parçaları at
    const segs = []; let a = -1, last = -1;
    for (let f = 0; f < nf; f++) if (sp[f]) { if (a < 0) a = f; else if (f - last > 25) { segs.push([a, last]); a = f; } last = f; }
    if (a >= 0) segs.push([a, last]);
    // konuşma hece hızında (≈2–8 Hz) dalgalanır: bant enerjisinin dB cinsinden oynaklığı düşük (durağan ton / uğultu) parçalar atılır
    return segs.map(([s0, s1]) => [s0, Math.min(nf - 1, s1 + 15)]).filter(([s0, s1]) => s1 - s0 >= 20).map(([s0, s1]) => {
      let q = 0, c = 0, m1 = 0, m2 = 0; for (let f = s0; f <= s1; f++) { q += E[f] / floor[f]; c++; const d = 10 * Math.log10(E[f] + 1e-300); m1 += d; m2 += d * d; }
      const sd = Math.sqrt(Math.max(0, m2 / c - (m1 / c) ** 2));
      return {i0: s0 * hop, i1: Math.min(x.length, s1 * hop + N), snr: 10 * Math.log10(q / Math.max(1, c)), mod: sd};
    }).filter(g => g.mod >= (opt.modDb ?? 3) && g.snr >= (opt.snrDb ?? 6));
  }
  // Dinleme için seviye dengeleme: 10 ms RMS zarfı hedefe çekilir (kazanç en çok maxDb), gürültü tabanı yükseltilmez
  // (zarf tabanın 4 katının altındaysa kazanç artmaz), hızlı düşüş / yavaş yükseliş, 5 ms ileri bakışlı tepe sınırlayıcı.
  function levelAgc(x, fs, opt) {
    opt = opt || {}; const n = x.length, W = Math.max(16, Math.round(fs * 0.01)), nw = Math.ceil(n / W), env = new Float64Array(nw);
    for (let j = 0; j < nw; j++) { let q = 0, c = 0; for (let i = j * W; i < Math.min(n, (j + 1) * W); i++) { q += x[i] * x[i]; c++; } env[j] = Math.sqrt(q / Math.max(1, c)); }
    const so = Array.from(env).sort((a, b) => a - b), floor = so[Math.floor(so.length * 0.1)] || 1e-12, top = so[Math.floor(so.length * 0.995)] || 1;
    const target = opt.target || top * 0.5, gmax = Math.pow(10, (opt.maxDb ?? 24) / 20), g = new Float64Array(nw), gate = Math.max(floor * 4, top * Math.pow(10, -(opt.gateDb ?? 35) / 20));
    const up = Math.exp(-W / fs / 0.3), dn = Math.exp(-W / fs / 0.005); let cur = 1;
    for (let j = 0; j < nw; j++) {
      const want = env[j] > gate ? Math.min(gmax, Math.max(1 / gmax, target / env[j])) : 1;   // eşik altı (gürültü / sessizlik) yükseltilmez
      cur = want < cur ? dn * cur + (1 - dn) * want : up * cur + (1 - up) * want; g[j] = cur;
    }
    const y = new Float64Array(n); for (let i = 0; i < n; i++) { const p = i / W - 0.5, j = Math.max(0, Math.min(nw - 1, Math.floor(p))), f = Math.max(0, Math.min(1, p - j)), gg = g[j] * (1 - f) + g[Math.min(nw - 1, j + 1)] * f; y[i] = x[i] * gg; }
    // tepe sınırlayıcı: 5 ms ileri bakış, |y| ≤ lim
    let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(y[i]));
    const lim = opt.limit || target * 2.5; if (pk > lim) {
      const L = Math.max(1, Math.round(fs * 0.005)), red = new Float64Array(n);
      for (let i = 0; i < n; i++) { const a = Math.abs(y[i]); red[i] = a > lim ? lim / a : 1; }
      const r2 = new Float64Array(n); let dq = []; // kayan minimum (ileri bakış L)
      for (let i = n - 1; i >= 0; i--) { while (dq.length && red[dq[dq.length - 1]] >= red[i]) dq.pop(); dq.push(i); while (dq[0] > i + L) dq.shift(); r2[i] = red[dq[0]]; }
      let s = 1; const rel = Math.exp(-1 / (fs * 0.05)); for (let i = 0; i < n; i++) { s = r2[i] < s ? r2[i] : rel * s + (1 - rel) * r2[i]; y[i] *= Math.min(s, r2[i]); }
    }
    return y;
  }
  // Perdeyi koruyarak hız değiştirme (WSOLA): 40 ms Hann pencereleri yarı örtüşmeyle eklenir, her pencere ±10 ms içinde
  // önceki pencerenin doğal devamına en çok benzeyen konumdan alınır (önce kaba, sonra ince arama). speed < 1 yavaşlatır.
  function wsola(x, fs, speed) {
    if (!(speed > 0) || Math.abs(speed - 1) < 1e-3) return Float64Array.from(x);
    const Wl = Math.max(64, Math.round(fs * 0.04) & ~1), Hs = Wl / 2, Ha = Hs * speed, D = Math.round(fs * 0.01), n = x.length;
    const nOut = Math.floor(n / speed), y = new Float64Array(nOut + Wl), nw = new Float64Array(nOut + Wl), w = window('hann', Wl);
    let prev = 0;
    for (let k = 0; k * Hs < nOut; k++) {
      prg(k * Hs / nOut);
      const nom = Math.round(k * Ha); let best = Math.max(0, Math.min(n - Wl, nom));
      if (k > 0) {
        const nat = prev + Hs, a0 = Math.max(0, nom - D), a1 = Math.min(n - Wl, nom + D); let bc = -Infinity;
        if (nat + Wl <= n && a1 >= a0) {
          const corr = (d, st) => { let c = 0; for (let i = 0; i < Wl; i += st) c += x[nat + i] * x[d + i]; return c; };
          for (let d = a0; d <= a1; d += 4) { const c = corr(d, 4); if (c > bc) { bc = c; best = d; } }
          const b0 = best; bc = -Infinity; for (let d = Math.max(a0, b0 - 4); d <= Math.min(a1, b0 + 4); d++) { const c = corr(d, 1); if (c > bc) { bc = c; best = d; } }
        }
      }
      const o = k * Hs; for (let i = 0; i < Wl && best + i < n; i++) { y[o + i] += x[best + i] * w[i]; nw[o + i] += w[i]; }
      prev = best;
    }
    const out = new Float64Array(nOut); for (let i = 0; i < nOut; i++) out[i] = nw[i] > 1e-6 ? y[i] / nw[i] : 0;
    return out;
  }
  // Çıtırtı bastırma: sık, çok kısa (≤ maxMs), orta şiddetli geniş bant patlamalar (iletim / elektronik çıtırtısı) 1 ms'lik
  // zarfta yerel arka planın (200 ms medyan) thrDb üstünde bulunur ve yalnız 300 Hz üstü bileşeni arka plan seviyesine
  // indirilir. Uzun süren, arkasından sönüm/çınlama gelen ya da çok güçlü (≥ keepDb) olaylar — cıvata kopması, çarpma,
  // konuşma patlamaları — dokunulmadan kalır. Dönüş: {y, bursts, rate (1/s), kept}
  function decrackle(x, fs, opt) {
    opt = opt || {}; const n = x.length, W = Math.max(4, Math.round(fs * 0.001)), nf = Math.floor(n / W);
    const hp = part(0, 0.3, () => filtfilt(design('hp', {order: 4, f1: Math.min(300, fs * 0.2)}, fs), x)), e = new Float64Array(nf);
    for (let j = 0; j < nf; j++) { let q = 0; for (let i = j * W; i < (j + 1) * W; i++) q += hp[i] * hp[i]; e[j] = Math.sqrt(q / W); }
    const B = 200, bg = new Float64Array(nf), tmp = [];
    for (let j = 0; j < nf; j += 20) { tmp.length = 0; for (let k = Math.max(0, j - B / 2); k < Math.min(nf, j + B / 2); k++) tmp.push(e[k]); tmp.sort((a, b) => a - b); const md = tmp[tmp.length >> 1] || 1e-300; for (let k = j; k < Math.min(nf, j + 20); k++) bg[k] = md; }
    const thr = Math.pow(10, (opt.thrDb ?? 8) / 20), keep = Math.pow(10, (opt.keepDb ?? 30) / 20), maxF = Math.max(1, Math.round(opt.maxMs ?? 12)), tail = 15;
    // yalnız arka planda: yerel taban genel tabanın ~6 dB üstündeyse (konuşma / olay sürüyor) dokunulmaz — perdeli sesin
    // gırtlak darbeleri ve hece başları çıtırtı sanılmaz
    const sb = Array.from(bg).sort((p, q) => p - q), gfl = sb[Math.floor(sb.length * 0.2)] || 1e-300, act = (opt.actX ?? 4) * gfl;
    // perdeli ses koruması: gırtlak darbeleri de kısa patlamalar gibidir ama 2,5–12,5 ms (80–400 Hz) aralıkla düzenli tekrarlar.
    // |yüksek geçiren| zarfının 40 ms pencerede öz ilintisi bu gecikmelerde yüksekse (≥ 0,45) bölge ±30 ms korunur
    const D4 = Math.max(1, Math.floor(fs / 4000)), m4 = Math.floor(n / D4), r4 = new Float64Array(m4);
    for (let i = 0; i < m4; i++) { let q = 0; for (let u = i * D4; u < (i + 1) * D4; u++) q += Math.abs(hp[u]); r4[i] = q / D4; }
    const f4 = fs / D4, Lw = Math.round(f4 * 0.04), l0 = Math.max(1, Math.floor(f4 / 400)), l1 = Math.ceil(f4 / 80), hopB = Math.max(1, Math.round(f4 * 0.01)), voiced = new Uint8Array(nf), seg = new Float64Array(Lw + l1);
    let run = 0;
    for (let c = 0; c + Lw + l1 < m4; c += hopB) {
      prg(0.3 + 0.7 * c / m4);
      let mu = 0; for (let i = 0; i < Lw + l1; i++) { seg[i] = r4[c + i]; mu += seg[i]; } mu /= Lw + l1; for (let i = 0; i < Lw + l1; i++) seg[i] -= mu;
      let e0 = 0; for (let i = 0; i < Lw; i++) e0 += seg[i] * seg[i]; if (e0 <= 0) continue; let best = 0;
      for (let l = l0; l <= l1; l++) { let cc = 0, el = 0; for (let i = 0; i < Lw; i++) { cc += seg[i] * seg[i + l]; el += seg[i + l] * seg[i + l]; } const r = cc / Math.sqrt(e0 * el + 1e-300); if (r > best) best = r; }
      run = best >= (opt.voicedR ?? 0.5) ? run + 1 : 0;   // en az 3 ardışık blok (≥ 30 ms) düzenli: rastgele çıtırtı tek tük eşleşmez
      if (run >= 3) { const a0 = Math.max(0, Math.floor(((c - 2 * hopB) * D4) / W) - 30), a1 = Math.min(nf, Math.ceil(((c + Lw + l1) * D4) / W) + 30); for (let j = a0; j < a1; j++) voiced[j] = 1; }
    }
    const g = new Float64Array(nf).fill(1); let bursts = 0, kept = 0;
    for (let j = 0; j < nf;) {
      if (!(e[j] > thr * bg[j]) || bg[j] > act || voiced[j]) { j++; continue; }
      let k = j; while (k < nf && e[k] > thr * bg[j] * 0.7) k++;
      let pk = 0; for (let u = j; u < k; u++) pk = Math.max(pk, e[u] / bg[j]);
      const tl = Array.from(e.subarray(Math.min(nf, k + 2), Math.min(nf, k + 2 + tail))).sort((p, q) => p - q), after = tl.length ? tl[tl.length >> 1] : 0;   // medyan: komşu çıtırtılar sönüm sayılmaz
      if (k - j <= maxF && pk < keep && after < 1.6 * bg[j]) { for (let u = Math.max(0, j - 1); u < Math.min(nf, k + 1); u++) g[u] = Math.min(g[u], Math.min(1, bg[j] / (e[u] + 1e-300))); bursts++; }
      else kept++;
      j = k;
    }
    // kazanç 1 ms'lik pencerelerden örneğe doğrusal geçişle; yalnız yüksek geçiren bileşen zayıflatılır (alçak frekanslar aynen kalır)
    const y = Float64Array.from(x);
    for (let i = 0; i < n; i++) { const p = i / W - 0.5, j = Math.max(0, Math.min(nf - 1, Math.floor(p))), f = Math.max(0, Math.min(1, p - j)), gg = g[j] * (1 - f) + g[Math.min(nf - 1, j + 1)] * f; if (gg < 1) y[i] -= (1 - gg) * hp[i]; }
    return {y, bursts, kept, rate: bursts / Math.max(1e-9, n / fs)};
  }
  // Gürültü profili (ortalama |FFT|², N noktalı Hann, %75 örtüşme): omlsa noiseFloor / spectralDenoise noisePower için
  function noiseProfile(x, N) {
    const nb = N / 2 + 1, w = window('hann', N), re = new Float64Array(N), im = new Float64Array(N), P = new Float64Array(nb); let c = 0;
    for (let st = 0; st + N <= x.length; st += N / 4) { for (let i = 0; i < N; i++) { re[i] = x[st + i] * w[i]; im[i] = 0; } fft(re, im, false); for (let k = 0; k < nb; k++) P[k] += re[k] * re[k] + im[k] * im[k]; c++; }
    if (!c) throw new Error('Gürültü aralığı en az ' + N + ' örnek olmalı.'); for (let k = 0; k < nb; k++) P[k] /= c; return P;
  }
  function omlsaN(fs) { let N = 256; while (N < fs * 0.032 && N < 4096) N *= 2; return N; }
  // Kaba kuantalama tespiti: ayrık değer sayısı ≤ 256 ise adım = ardışık ayrık değer farklarının en küçüğü (yuvarlama hatasına dayanıklı)
  function quantStep(x) {
    const set = new Set(); const st = Math.max(1, Math.floor(x.length / 400000));
    for (let i = 0; i < x.length; i += st) { const v = x[i]; if (isFinite(v)) { set.add(v); if (set.size > 256) return null; } }
    if (set.size < 2) return null; const u = Array.from(set).sort((a, b) => a - b); let q = Infinity, span = u[u.length - 1] - u[0];
    for (let i = 1; i < u.length; i++) { const d = u[i] - u[i - 1]; if (d > span * 1e-9 && d < q) q = d; }
    return isFinite(q) ? {q, levels: u.length} : null;
  }
  // Arka plandaki tonal aile: en sessiz pencerelerin ince çözünürlüklü PSD'sinde belirgin tepeler bulunur, en güçlü
  // tepelerden temel frekans adayları (f, f/2, f/3) denenir; harmonik dizisi en güçlü olan seçilir. {f0, nh, hits, prom, mains} | null
  function tonalFamily(x, fs) {
    const n = x.length, W = Math.max(16384, Math.round(fs * 0.5)), nw = Math.floor(n / W); let bg = x;
    if (nw >= 6) {
      const r = []; for (let w = 0; w < nw; w++) { let s = 0, m = 0; for (let i = w * W; i < (w + 1) * W; i++) m += x[i]; m /= W; for (let i = w * W; i < (w + 1) * W; i++) s += (x[i] - m) ** 2; r.push([s, w]); }
      r.sort((a, b) => a[0] - b[0]); const k = Math.max(3, Math.ceil(nw * 0.4)), sel = r.slice(0, k).map(v => v[1]).sort((a, b) => a - b);
      bg = new Float64Array(k * W); sel.forEach((w, j) => bg.set(x.subarray(w * W, (w + 1) * W), j * W));
    }
    let nfft = 4096; while (nfft * 4 <= bg.length && nfft < 262144) nfft *= 2;
    if (bg.length < nfft) return null;
    const P = welch(bg, fs, {nfft, win: 'hann', overlap: 0.5, scale: 'psd', maxSeg: 64}), y = P.y, df = P.df, fmax = Math.min(2000, fs * 0.45), kmax = Math.min(y.length - 4, Math.floor(fmax / df));
    const R = Math.max(30, Math.round(5 / df)), prom = new Float64Array(y.length), pk = [];
    for (let k = Math.max(3, Math.ceil(4 / df)); k <= kmax; k++) {
      let isMax = true; for (let j = k - 3; j <= k + 3; j++) if (j !== k && y[j] > y[k]) { isMax = false; break; } if (!isMax) continue;
      const v = []; for (let j = Math.max(1, k - R); j <= Math.min(y.length - 1, k + R); j++) if (Math.abs(j - k) > 3) v.push(y[j]); v.sort((a, b) => a - b);
      const p = 10 * Math.log10(y[k] / (v[v.length >> 1] + 1e-300)); if (p >= 8) { prom[k] = p; pk.push(k); }
    }
    if (!pk.length) return null;
    const near = (f, tol) => { let b = -1; for (const k of pk) if (Math.abs(k * df - f) <= tol && (b < 0 || prom[k] > prom[b])) b = k; return b; };
    const refine = k => { const a = y[k - 1], b = y[k], c = y[k + 1], d = a - 2 * b + c; return (k + (d < 0 ? 0.5 * (a - c) / d : 0)) * df; };
    const seeds = pk.filter(k => prom[k] >= 15).sort((a, b) => prom[b] - prom[a]).slice(0, 8); let best = null;
    for (const s of seeds) for (let d = 1; d <= 3; d++) {
      const f0 = refine(s) / d; if (f0 < 4) continue;
      const hits = [], ks = []; let miss = 0, score = 0;
      for (let h = 1; h <= 20 && h * f0 <= fmax; h++) {
        const k = near(h * f0, Math.max(2 * df, 0.004 * h * f0));
        if (k >= 0) { hits.push(h); ks.push(k); score += prom[k]; miss = 0; } else if (h === 1 || ++miss >= 2) break;
      }
      if (!hits.includes(1)) continue;
      if (hits.length < 2 && prom[ks[0]] < 20) continue;
      if (!best || score > best.score) best = {f0, hits, ks, score};
    }
    if (!best) return null;
    let sw = 0, sf = 0; best.ks.forEach((k, i) => { sw += prom[k]; sf += prom[k] * refine(k) / best.hits[i]; }); let f0 = sf / sw;
    const mains = [50, 60].find(m => Math.abs(f0 - m) < Math.max(0.5, df)); f0 = mains || Math.round(f0 * 100) / 100;
    return {f0, nh: best.hits[best.hits.length - 1], hits: best.hits, prom: prom[best.ks[0]], mains: !!mains};
  }
  // Otomatik parazit analizi: DC/eğilim, şebeke uğultusu (50/60 Hz + harmonikler), düşük frekans gürültüsü,
  // tık/pop, sessiz bölümden gürültü profili. Çıktı: {plan, log, noise:[a,b)|null}
  function autoClean(x, fs) {
    const n = x.length, log = [], plan = {dc: 'mean', hp: 0, lp: 0, notch: 0, nq: 30, nh: 1, click: false, ck: 5, cs: 8, dn: false, dnDb: 12, dnA: 2, crackle: false, crDb: 8, dnM: 'omlsa', protect: true}, res = {plan, log, noise: null};
    let mean = 0; for (let i = 0; i < n; i++) mean += x[i]; mean /= n;
    let sd = 0; for (let i = 0; i < n; i++) sd += (x[i] - mean) ** 2; sd = Math.sqrt(sd / n);
    if (!(sd > 1e-12)) { log.push('Sinyal sabit; temizlenecek bir şey yok.'); plan.dc = 'none'; return res; }
    const dl = detrendLinear(x); let sr = 0; for (let i = 0; i < n; i++) sr += (dl[i]) ** 2; sr = Math.sqrt(sr / n);
    if (sr < 0.9 * sd) { plan.dc = 'lin'; log.push(`Eğilim: doğrusal kayma bulundu (σ ${sd.toPrecision(3)} → ${sr.toPrecision(3)}), çıkarılacak`); } else log.push('DC: ortalama çıkarılacak');
    // kırpılma bilgisi
    let mx = 0; for (let i = 0; i < n; i++) { const a = Math.abs(x[i]); if (a > mx) mx = a; }
    const qz = quantStep(x), coarse = !!(qz && mx / qz.q < 64);   // birkaç seviyelik sinyalde "en büyük genlik" kırpılma değildir
    if (coarse) mx = Infinity;
    let clip = 0; for (let i = 0; i < n; i++) if (Math.abs(x[i]) >= mx * 0.999) clip++;
    if (clip / n > 0.001) log.push(`UYARI: örneklerin %${(100 * clip / n).toFixed(2)}'i en büyük genlikte (doygunluk/kırpılma); bu bozulma filtreyle düzeltilemez.`);
    // kaba kuantalama (ADC çözünürlüğü sınırında sinyal): seviye sayısı az, gürültü 1 adım civarında
    plan.q = 0;
    if (qz) {
      plan.q = qz.q; const sdq = sd / qz.q;
      log.push(`UYARI: sinyal yalnız ${qz.levels} ayrık seviyeden oluşuyor (adım ${qz.q.toPrecision(4)}, σ ≈ ${sdq.toFixed(1)} adım): ses bilgisi ölçüm çözünürlüğünün sınırında. ` + (sdq < 4 ? 'Temizleme gerçek sesi geri getiremez; yalnızca kuantalama cızırtısını ve seviye atlamalarını bastırır. Sensör kazancı/ölçüm aralığı kontrol edilmeli.' : 'Kuantalama gürültüsü gürültü tabanına eklenecek.'));
      if (!plan.hp) { plan.hp = Math.min(20, fs / 40); log.push(`Kuantalı sinyalde yavaş kayma/basamaklar → yüksek geçiren ${plan.hp} Hz`); }
    }
    // PSD
    const nfft = Math.min(8192, nextPow2(n) >> (n < 16384 ? 1 : 0)); if (nfft < 256) return res;
    const P = part(0, 0.05, () => welch(plan.dc === 'lin' ? dl : x, fs, {nfft, win: 'hann', overlap: 0.5, scale: 'psd', maxSeg: 600})), f = P.f, y = P.y, df = P.df, nyq = fs / 2;
    const med = (a, b) => { const c = Array.from(y.slice(Math.max(0, a), Math.min(y.length, b))).sort((p, q) => p - q); return c.length ? c[c.length >> 1] : 0; };
    // tonal parazit (şebeke 50/60 Hz ya da herhangi bir temel frekans + harmonikleri): yalnız arka planda (en sessiz
    // pencerelerde) aranır; böylece yalnızca olay sırasında görünen gerçek sinyal tonları parazit sayılmaz
    const tn = part(0.05, 0.1, () => tonalFamily(plan.dc === 'lin' ? dl : x, fs));
    if (tn) {
      plan.notch = tn.f0; plan.nh = tn.nh; plan.nq = 30;
      log.push(`${tn.mains ? 'Şebeke uğultusu' : 'Tonal parazit'}: ${tn.f0} Hz ve harmonikleri (${tn.hits.join(', ')}. harmonik, arka plandan ${tn.prom.toFixed(0)} dB yüksek) → notch ×${tn.nh}`);
    } else log.push('Şebeke uğultusu / tonal parazit bulunmadı');
    // düşük frekans gürültüsü
    const fc = Math.min(20, nyq / 20), ref = med(Math.round(Math.min(200, nyq / 4) / df), Math.round(Math.min(2000, nyq / 2) / df));
    let lowPow = 0, lc = 0; for (let i = 1; i < y.length && f[i] < fc; i++) { lowPow += y[i]; lc++; }
    if (lc && ref > 0 && 10 * Math.log10(lowPow / lc / ref) > 20) { plan.hp = fc; log.push(`Düşük frekans gürültüsü (<${fc} Hz) baskın → yüksek geçiren ${fc} Hz`); } else log.push('Düşük frekans gürültüsü belirgin değil');
    if (fs > 44100) { plan.lp = 20000; log.push('Örnekleme >44,1 kHz: 20 kHz üstü alçak geçiren ile kesilecek'); }
    // ön temizleme kopyası (tık ve sessiz bölüm analizi için)
    let z = plan.dc === 'lin' ? dl : Float64Array.from(x, v => v - mean);
    if (plan.hp) z = part(0.1, 0.15, () => filtfilt(design('hp', {order: 4, f1: plan.hp}, fs), z));
    if (plan.notch) z = part(0.15, 0.25, () => filtfilt(design('notch', {f1: plan.notch, Q: plan.nq, harmonics: plan.nh}, fs), z));
    // tık / pop
    if (coarse) log.push('Tık/pop: kuantalı sinyalde 1 adımlık geçişler tık sayılmaz; atlandı');
    else for (const sg of [8, 12]) {
      const fl = part(sg === 8 ? 0.25 : 0.4, sg === 8 ? 0.4 : 0.55, () => hampelFlags(z, 5, sg, null, clickMin(z))), frac = fl.length / n;
      if (frac < 0.005) { if (fl.length) { plan.click = true; plan.cs = sg; log.push(`Tık/pop: ${fl.length} olay (σ>${sg}) → temizlenecek`); } else log.push('Tık/pop bulunmadı'); break; }
      if (sg === 12) log.push(`Tık/pop: aykırı örnek oranı yüksek (%${(100 * frac).toFixed(2)}), sinyalin doğal yapısı olabilir; otomatik temizleme atlandı`);
    }
    // çıtırtı: sık, çok kısa geniş bant patlamalar (saniyede ≥ 5) → bastırılır; darbe olayları (sönümlü / güçlü) korunur
    if (!coarse && n >= fs * 2) {
      const cr = part(0.55, 0.97, () => decrackle(z, fs, {thrDb: 8}));
      if (cr.rate >= 5) { plan.crackle = true; log.push(`Çıtırtı: saniyede ${cr.rate.toFixed(0)} kısa patlama → bastırılacak (${cr.kept} uzun/güçlü olay korunuyor)`); }
      else log.push('Çıtırtı bulunmadı');
    }
    // sessiz bölüm yoksa: durağan gürültü tabanını minimum istatistikle tahmin et (yalnızca sinyal/gürültü ayrımı mümkünse)
    let pkr = 0; { let mxp = 0; for (let i = 1; i < y.length; i++) if (y[i] > mxp) mxp = y[i]; pkr = 10 * Math.log10(mxp / (med(1, y.length) + 1e-300)); }
    const minStat = (why, range) => {
      if (n < 16384) { log.push(why + '; kayıt gürültü tabanı tahmini için çok kısa, spektral azaltma atlandı'); return; }
      if (range < 1.5 && pkr < 30) { log.push(why + '; kayıt durağan ve belirgin bir bileşen yok (sinyal/gürültü ayrılamaz), spektral azaltma atlandı'); return; }
      plan.dn = true; plan.dnMode = 'min'; plan.dnDb = 10; log.push(why + ' → durağan gürültü tabanı sinyalden otomatik tahmin edilecek (frekans başına en düşük %10 çerçeve), spektral azaltma 10 dB');
    };
    // sessiz bölüm -> gürültü profili
    const W = Math.max(16384, Math.round(fs * 0.5)), nw = Math.floor(n / W);
    if (nw >= 4) {
      const rms = [], clipW = []; for (let w = 0; w < nw; w++) { let s = 0, c = 0; for (let i = w * W; i < (w + 1) * W; i++) { s += z[i] * z[i]; if (Math.abs(x[i]) >= mx * 0.999) c++; } rms.push(Math.sqrt(s / W)); clipW.push(c > 0); }
      const ok = rms.map((r, i) => i).filter(i => !clipW[i]); const sorted = ok.map(i => rms[i]).sort((a, b) => a - b);
      if (sorted.length >= 4) {
        const q = Math.max(sorted[0], plan.q ? plan.q / Math.sqrt(12) : 0), top = Math.max(q, sorted[sorted.length - 1]), range = 20 * Math.log10(top / (q + 1e-300));
        if (range >= 3 && q > 0) {
          // en sessiz pencereyi içeren ve ondan en çok 3 dB yüksek pencerelerden oluşan en uzun kesintisiz bölüm (en çok 30 s):
          // tek kısa pencere gürültüyü olduğundan düşük gösterip arka planda kalıntı bırakır
          const lim = q * 1.413, good = i => !clipW[i] && rms[i] <= lim; let bs = -1, be = -1;
          for (let i = 0; i < nw;) { if (!good(i)) { i++; continue; } let e = i; while (e < nw && good(e)) e++; if (e - i > be - bs) { bs = i; be = e; } i = e; }
          const maxW = Math.max(1, Math.floor(30 * fs / W)); if (be - bs > maxW) { const c = (bs + be) >> 1; bs = c - (maxW >> 1); be = bs + maxW; }
          const wi = bs; res.noise = [bs * W, be * W]; plan.dn = true; plan.dnDb = plan.dnM === 'omlsa' ? Math.min(25, Math.max(18, Math.round(range) + 6)) : Math.min(25, Math.max(10, Math.round(range))); log.push(`Sessiz bölüm bulundu (${(bs * W / fs).toFixed(3)}–${(be * W / fs).toFixed(3)} s, dinamik fark ${range.toFixed(1)} dB) → spektral gürültü azaltma ${plan.dnDb} dB`); }
        else minStat(`Belirgin sessiz bölüm yok (dinamik fark ${range.toFixed(1)} dB)`, range);
      } else minStat('Sessiz bölüm analizi için yeterli temiz pencere yok', 0);
    } else minStat('Kayıt kısa', 0);
    if (coarse && plan.dn && plan.dnDb < 25) { plan.dnDb = 25; log.push('Kuantalı sinyal: tek adımlık geçişler gürültü tabanında; azaltma 25 dB'); }
    return res;
  }

  // WAV okuyucu: PCM 8/16/24/32 ve float 32/64, çok kanallı; kanallar tam ölçeğe (±1) normalize edilir
  function parseWav(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), tag = o => String.fromCharCode(u8[o], u8[o + 1], u8[o + 2], u8[o + 3]);
    if (u8.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('Geçerli bir WAV dosyası değil');
    let p = 12, fmt = null, data = null;
    while (p + 8 <= u8.length) { const id = tag(p), sz = dv.getUint32(p + 4, true), b = p + 8;
      if (id === 'fmt ') fmt = {tag: dv.getUint16(b, true), ch: dv.getUint16(b + 2, true), rate: dv.getUint32(b + 4, true), bits: dv.getUint16(b + 14, true), ext: sz >= 26 ? dv.getUint16(b + 24, true) : 0};
      else if (id === 'data') { data = [b, Math.min(sz, u8.length - b)]; break; }
      p = b + sz + (sz & 1); }
    if (!fmt || !data) throw new Error('WAV başlığı eksik');
    const ft = fmt.tag === 0xFFFE ? fmt.ext : fmt.tag, B = fmt.bits >> 3, nch = fmt.ch, n = Math.floor(data[1] / (B * nch));
    if (!(ft === 1 || ft === 3) || ![1, 2, 3, 4, 8].includes(B)) throw new Error('Desteklenmeyen WAV biçimi (tür ' + ft + ', ' + fmt.bits + ' bit)');
    const out = Array.from({length: nch}, () => new Float64Array(n));
    for (let i = 0; i < n; i++) for (let c = 0; c < nch; c++) { const o = data[0] + (i * nch + c) * B; let v;
      if (ft === 3) v = B === 4 ? dv.getFloat32(o, true) : dv.getFloat64(o, true);
      else if (B === 1) v = (dv.getUint8(o) - 128) / 128; else if (B === 2) v = dv.getInt16(o, true) / 32768;
      else if (B === 3) { let x = u8[o] | (u8[o + 1] << 8) | (u8[o + 2] << 16); if (x & 0x800000) x -= 0x1000000; v = x / 8388608; } else v = dv.getInt32(o, true) / 2147483648;
      out[c][i] = v; }
    return {rate: fmt.rate, channels: out, bits: fmt.bits, float: ft === 3};
  }

  // ---- Rezonans (mod) tespiti: FRF'nin Re/Im değerlerinden |H| tepeleri, yarı-güç bant genişliği ile sönüm ----
  // opt: promDb (en az tepe belirginliği, dB), fmin, fmax, max (en çok tepe sayısı)
  function resonances(f, re, im, opt = {}) {
    const n = f.length, mag = new Float64Array(n), promDb = opt.promDb ?? 3, fmin = opt.fmin ?? -Infinity, fmax = opt.fmax ?? Infinity;
    for (let i = 0; i < n; i++) mag[i] = Math.hypot(re[i], im[i]);
    const cand = []; for (let i = 1; i < n - 1; i++) if (mag[i] > mag[i - 1] && mag[i] >= mag[i + 1] && f[i] >= fmin && f[i] <= fmax && isFinite(mag[i])) cand.push(i);
    const out = [], ratio = 10 ** (promDb / 20);
    for (const i of cand) {
      let lm = mag[i], j = i; while (j > 0 && mag[j - 1] < mag[i]) { j--; if (mag[j] < lm) lm = mag[j]; }
      let rm = mag[i], k = i; while (k < n - 1 && mag[k + 1] < mag[i]) { k++; if (mag[k] < rm) rm = mag[k]; }
      const base = Math.max(lm, rm); if (!(mag[i] >= ratio * Math.max(base, 1e-300))) continue;
      // parabolik ara değer (tepe frekansı ve genliği)
      const a = mag[i - 1], b = mag[i], c = mag[i + 1], den = a - 2 * b + c, d = den !== 0 ? 0.5 * (a - c) / den : 0, df = f[i + 1] - f[i];
      const fn = f[i] + d * df, pk = b - 0.25 * (a - c) * d, half = pk / Math.SQRT2;
      let f1 = NaN, f2 = NaN;
      for (let q = i; q > 0; q--) if (mag[q - 1] < half) { f1 = f[q - 1] + (half - mag[q - 1]) / (mag[q] - mag[q - 1]) * (f[q] - f[q - 1]); break; }
      for (let q = i; q < n - 1; q++) if (mag[q + 1] < half) { f2 = f[q] + (mag[q] - half) / (mag[q] - mag[q + 1]) * (f[q + 1] - f[q]); break; }
      const bw = isFinite(f1) && isFinite(f2) ? f2 - f1 : isFinite(f1) ? 2 * (fn - f1) : isFinite(f2) ? 2 * (f2 - fn) : NaN, zeta = bw / (2 * fn);
      let imx = i, lo = isFinite(f1) ? f1 : f[Math.max(0, i - 3)], hi = isFinite(f2) ? f2 : f[Math.min(n - 1, i + 3)];
      for (let q = 0; q < n; q++) if (f[q] >= lo && f[q] <= hi && Math.abs(im[q]) > Math.abs(im[imx])) imx = q;
      out.push({i, fn, mag: pk, re: re[i], im: im[i], phase: Math.atan2(im[i], re[i]) * 180 / Math.PI, f1, f2, bw, zeta, q: zeta > 0 ? 1 / (2 * zeta) : NaN, fnIm: f[imx], prom: mag[i] / Math.max(base, 1e-300)});
    }
    out.sort((x, y) => y.mag - x.mag); const mx = opt.max || 20; const top = out.slice(0, mx); top.sort((x, y) => x.fn - y.fn); return top;
  }

  // ---- 1/3 oktav (ve 1/1 oktav) bant seviyeleri: PSD'nin bantlar üzerinden integrali ----
  function wA(f) { const f2 = f * f, r = 12194 ** 2 * f2 * f2 / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2)); return 20 * Math.log10(r) + 2.0; }
  function wC(f) { const f2 = f * f, r = 12194 ** 2 * f2 / ((f2 + 20.6 ** 2) * (f2 + 12194 ** 2)); return 20 * Math.log10(r) + 0.06; }
  // opt: frac (3 = 1/3 oktav, 1 = oktav), fmin, fmax, ref, weight ('Z'|'A'|'C'), win, overlap
  function octaveBands(x, fs, opt) {
    const frac = opt.frac || 3, fmin = opt.fmin || 20, fmax = Math.min(opt.fmax || fs / 2.5, fs / 2.2), ref = opt.ref || 1;
    const nfft = Math.min(131072, Math.max(1024, nextPow2(Math.ceil(fs / (fmin * (frac === 3 ? 0.06 : 0.12))))));
    const ps = welch(x, fs, {nfft, overlap: opt.overlap ?? 0.5, win: opt.win || 'hann', scale: 'psd', bad: opt.bad});
    const df = ps.df, fc = [], L = [], P = [], step = frac === 3 ? 0.1 : 0.3, half = frac === 3 ? 0.05 : 0.15, W = opt.weight || 'Z';
    for (let n = -40; n <= 20; n++) {
      const c = 1000 * 10 ** (n * step), lo = c * 10 ** -half, hi = c * 10 ** half; if (hi < fmin * 0.999 || lo > fmax) continue;
      let pw = 0; for (let k = Math.max(0, Math.floor(lo / df)); k <= Math.min(ps.f.length - 1, Math.ceil(hi / df)); k++) { const a = Math.max(lo, (k - 0.5) * df), b = Math.min(hi, (k + 0.5) * df); if (b > a) pw += ps.y[k] * (b - a); }
      const wdb = W === 'A' ? wA(c) : W === 'C' ? wC(c) : 0; pw *= 10 ** (wdb / 10);
      fc.push(c); P.push(pw); L.push(10 * Math.log10(pw / (ref * ref) + 1e-300));
    }
    let tot = 0; for (const p of P) tot += p;
    return {fc: Float64Array.from(fc), L: Float64Array.from(L), power: Float64Array.from(P), overall: 10 * Math.log10(tot / (ref * ref) + 1e-300), nfft, df, skipped: ps.skipped, forced: ps.forced};
  }

  // ---- SRS: Smallwood rampa-değişmez dijital süzgeç, mutlak ivme yanıtı (SDOF) ----
  function srs(x, fs, freqs, Q) {
    const T = 1 / fs, z = 1 / (2 * Q), n = x.length, pos = new Float64Array(freqs.length), neg = new Float64Array(freqs.length);
    for (let j = 0; j < freqs.length; j++) {
      const w = 2 * Math.PI * freqs[j], wd = w * Math.sqrt(1 - z * z), E = Math.exp(-z * w * T), K = wd * T, C = E * Math.cos(K), Sn = E * Math.sin(K), Sp = Sn / K;
      const b0 = 1 - Sp, b1 = 2 * (Sp - C), b2 = E * E - Sp, a1 = -2 * C, a2 = E * E;
      let x1 = x[0], x2 = x[0], y1 = x[0], y2 = x[0], mx = -Infinity, mn = Infinity;   // başlangıçta sabit durum
      for (let i = 0; i < n; i++) { const xi = x[i], y = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = xi; y2 = y1; y1 = y; if (y > mx) mx = y; if (y < mn) mn = y; }
      // artık yanıt: giriş bittikten sonra sıfır girişle salınım (en fazla ~2 periyot)
      const tail = Math.min(Math.ceil(2 * fs / freqs[j]), 200000);
      for (let i = 0; i < tail; i++) { const yy = b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = 0; y2 = y1; y1 = yy; if (yy > mx) mx = yy; if (yy < mn) mn = yy; }
      pos[j] = mx; neg[j] = -mn; prg((j + 1) / freqs.length);
    }
    const mm = pos.map((v, i) => Math.max(v, neg[i])); return {f: Float64Array.from(freqs), pos, neg, maximax: mm};
  }
  function srsFreqs(fmin, fmax, ppo) { const o = []; for (let f = fmin; f <= fmax * 1.0001; f = f * 2 ** (1 / ppo)) o.push(f); return o; }

  // ---- FRF: H1, H2, koherans (x = giriş, y = çıkış) ----
  function frf(x, y, fs, opt) {
    const n0 = Math.min(x.length, y.length), nfft = Math.min(opt.nfft, nextPow2(n0)), w = window(opt.win || 'hann', nfft), nb = nfft / 2 + 1;
    let hop = Math.max(1, Math.round(nfft * (1 - (opt.overlap ?? 0.5)))); const maxSeg = opt.maxSeg || Infinity; if ((n0 - nfft) / hop + 1 > maxSeg) hop = Math.ceil((n0 - nfft) / (maxSeg - 1));
    const Sxx = new Float64Array(nb), Syy = new Float64Array(nb), Sr = new Float64Array(nb), Si = new Float64Array(nb);
    const ar = new Float64Array(nfft), ai = new Float64Array(nfft), br = new Float64Array(nfft), bi = new Float64Array(nfft); let nseg = 0;
    const bad = opt.bad && opt.bad.length === n0 ? opt.bad : null, lim = 0.1 * nfft; let skipped = 0, forced = false;   // bad: doldurulan örnekler; %10'dan fazlası dolgu olan bölüt ortalamaya girmez
    for (let pass = 0; pass < 2 && !nseg; pass++) { if (pass) { if (!skipped) break; forced = true; skipped = 0; }
    for (let st = 0; st + nfft <= n0; st += hop) {
      if (bad && !pass) { let c = 0; for (let i = st; i < st + nfft; i++) c += bad[i]; if (c > lim) { skipped++; continue; } }
      let mx = 0, my = 0; for (let i = 0; i < nfft; i++) { mx += x[st + i]; my += y[st + i]; } mx /= nfft; my /= nfft;
      for (let i = 0; i < nfft; i++) { ar[i] = (x[st + i] - mx) * w[i]; ai[i] = 0; br[i] = (y[st + i] - my) * w[i]; bi[i] = 0; }
      fft(ar, ai, false); fft(br, bi, false);
      for (let k = 0; k < nb; k++) { Sxx[k] += ar[k] * ar[k] + ai[k] * ai[k]; Syy[k] += br[k] * br[k] + bi[k] * bi[k]; Sr[k] += ar[k] * br[k] + ai[k] * bi[k]; Si[k] += ar[k] * bi[k] - ai[k] * br[k]; }   // conj(X)*Y
      nseg++; prg(st / n0);
    } }
    if (!nseg) throw new Error('Veri NFFT için çok kısa');
    const f = new Float64Array(nb), h1 = new Float64Array(nb), h2 = new Float64Array(nb), ph = new Float64Array(nb), coh = new Float64Array(nb);
    for (let k = 0; k < nb; k++) {
      f[k] = k * fs / nfft; const sxy2 = Sr[k] * Sr[k] + Si[k] * Si[k], sxy = Math.sqrt(sxy2);
      h1[k] = sxy / (Sxx[k] || 1e-300); h2[k] = Syy[k] / (sxy || 1e-300); ph[k] = Math.atan2(Si[k], Sr[k]) * 180 / Math.PI; if (opt.delay) { ph[k] -= 360 * f[k] * opt.delay; ph[k] -= 360 * Math.round(ph[k] / 360); } coh[k] = sxy2 / ((Sxx[k] * Syy[k]) || 1e-300);
    }
    return {f, h1, h2, phase: ph, coh, nseg, nfft, df: fs / nfft, skipped, forced};
  }


  // ---- Faz 4: genel IIR tasarımı (analog prototip → frekans dönüşümü → bilineer, scipy.signal ile aynı zpk) ----
  const C = {add: (a, b) => [a[0] + b[0], a[1] + b[1]], sub: (a, b) => [a[0] - b[0], a[1] - b[1]], mul: (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]],
    div: (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; },
    sqrt: a => { const r = Math.hypot(a[0], a[1]), m = Math.sqrt((r + Math.abs(a[0])) / 2); if (m === 0) return [0, 0]; return a[0] >= 0 ? [m, a[1] / (2 * m)] : [Math.abs(a[1]) / (2 * m), a[1] >= 0 ? m : -m]; },
    sc: (a, k) => [a[0] * k, a[1] * k]};
  const cprod = (arr, f) => arr.reduce((acc, v) => C.mul(acc, f(v)), [1, 0]);
  // polinom kökleri (Aberth–Ehrlich); katsayılar yüksekten düşüğe, gerçel
  function polyRoots(c) {
    const n = c.length - 1, a = c.map(v => v / c[0]); let z = [];
    const R = 1 + Math.max(...a.slice(1).map(Math.abs));
    for (let k = 0; k < n; k++) { const t = 2 * Math.PI * k / n + 0.4; z.push([R * 0.7 * Math.cos(t), R * 0.7 * Math.sin(t)]); }
    const ev = (x) => { let p = [1, 0], d = [0, 0]; for (let i = 1; i <= n; i++) { d = C.add(C.mul(d, x), p); p = C.add(C.mul(p, x), [a[i], 0]); } return [p, d]; };
    for (let it = 0; it < 500; it++) {
      let mx = 0;
      for (let i = 0; i < n; i++) {
        const [p, d] = ev(z[i]); const r = C.div(p, d); let s = [0, 0];
        for (let j = 0; j < n; j++) if (j !== i) s = C.add(s, C.div([1, 0], C.sub(z[i], z[j])));
        const w = C.div(r, C.sub([1, 0], C.mul(r, s))); z[i] = C.sub(z[i], w); mx = Math.max(mx, Math.hypot(w[0], w[1]) / (1 + Math.hypot(z[i][0], z[i][1])));
      }
      if (mx < 1e-15) break;
    }
    return z;
  }
  // analog alçak geçiren prototipler (ωc = 1 rad/s): {z, p, k}
  function protoButter(N) { const p = []; for (let k = 0; k < N; k++) { const t = Math.PI * (2 * k + N + 1) / (2 * N); p.push([Math.cos(t), Math.sin(t)]); } return {z: [], p, k: 1}; }
  function protoCheby1(N, rp) {
    const eps = Math.sqrt(Math.pow(10, rp / 10) - 1), mu = Math.asinh(1 / eps) / N, p = [];
    for (let k = 1; k <= N; k++) { const t = Math.PI * (2 * k - 1) / (2 * N); p.push([-Math.sinh(mu) * Math.sin(t), Math.cosh(mu) * Math.cos(t)]); }
    let k = cprod(p, v => C.sc(v, -1))[0]; if (N % 2 === 0) k /= Math.sqrt(1 + eps * eps); return {z: [], p, k};
  }
  // Bessel, scipy norm='phase' (yüksek frekansta faz eğrisi ile Butterworth uyumlu)
  function protoBessel(N) {
    const fac = n => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }, c = [];
    for (let k = N; k >= 0; k--) c.push(fac(2 * N - k) / (Math.pow(2, N - k) * fac(k) * fac(N - k)));   // ters Bessel polinomu, yüksek→düşük derece
    const a0 = c[c.length - 1], sc = Math.pow(a0, -1 / N), p = polyRoots(c).map(v => C.sc(v, sc));
    return {z: [], p, k: 1};
  }
  function lp2(zpk, type, w1, w2) {
    const {z, p, k} = zpk, deg = p.length - z.length;
    if (type === 'lp') return {z: z.map(v => C.sc(v, w1)), p: p.map(v => C.sc(v, w1)), k: k * Math.pow(w1, deg)};
    if (type === 'hp') { const z2 = z.map(v => C.div([w1, 0], v)).concat(Array(deg).fill([0, 0])), p2 = p.map(v => C.div([w1, 0], v)); return {z: z2, p: p2, k: k * C.div(cprod(z, v => C.sc(v, -1)), cprod(p, v => C.sc(v, -1)))[0]}; }
    const wo = Math.sqrt(w1 * w2), bw = w2 - w1;
    if (type === 'bp') {
      const tr = arr => { const o = []; for (const v of arr) { const h = C.sc(v, bw / 2), r = C.sqrt(C.sub(C.mul(h, h), [wo * wo, 0])); o.push(C.add(h, r), C.sub(h, r)); } return o; };
      return {z: tr(z).concat(Array(deg).fill([0, 0])), p: tr(p), k: k * Math.pow(bw, deg)};
    }
    if (type === 'bs') {
      const tr = arr => { const o = []; for (const v of arr) { const h = C.div([bw / 2, 0], v), r = C.sqrt(C.sub(C.mul(h, h), [wo * wo, 0])); o.push(C.add(h, r), C.sub(h, r)); } return o; };
      const zz = tr(z); for (let i = 0; i < deg; i++) zz.push([0, wo], [0, -wo]);
      return {z: zz, p: tr(p), k: k * C.div(cprod(z, v => C.sc(v, -1)), cprod(p, v => C.sc(v, -1)))[0]};
    }
    throw new Error('tür');
  }
  function bilinearZpk({z, p, k}, fs) {
    const f2 = 2 * fs, bz = v => C.div(C.add([f2, 0], v), C.sub([f2, 0], v));
    const zd = z.map(bz).concat(Array(p.length - z.length).fill([-1, 0])), pd = p.map(bz);
    const kd = k * C.div(cprod(z, v => C.sub([f2, 0], v)), cprod(p, v => C.sub([f2, 0], v)))[0];
    return {z: zd, p: pd, k: kd};
  }
  // zpk → ikinci derece bölümler: eşlenik kutuplar birim çembere yakınlığa göre, sıfırlar en yakın olanlarla eşlenir
  function zpk2sos({z, p, k}) {
    const pairs = arr => { const re = [], cx = []; for (const v of arr) { if (Math.abs(v[1]) < 1e-10 * (1 + Math.abs(v[0]))) re.push(v[0]); else if (v[1] > 0) cx.push(v); } re.sort((a, b) => Math.abs(a) - Math.abs(b)); return {re, cx}; };
    const P = pairs(p), Z = pairs(z), secs = [];
    const pq = P.cx.map(v => ({c: v, d: 1 - Math.hypot(v[0], v[1])})).sort((a, b) => b.d - a.d);   // içten dışa: en son en keskin
    let zc = Z.cx.slice(), zr = Z.re.slice(), pr = P.re.slice();
    const takeZ = (near) => {   // iki sıfır: önce eşlenik çift, yoksa iki gerçel
      if (zc.length) { let bi = 0, bd = Infinity; zc.forEach((v, i) => { const d = Math.hypot(v[0] - near[0], v[1] - near[1]); if (d < bd) { bd = d; bi = i; } }); const v = zc.splice(bi, 1)[0]; return [-2 * v[0], v[0] * v[0] + v[1] * v[1]]; }
      const a = zr.length ? zr.shift() : null, b = zr.length ? zr.shift() : null;
      if (a === null) return [0, 0]; if (b === null) return [-a, 0]; return [-(a + b), a * b];
    };
    for (const {c} of pq) { const [b1, b2] = takeZ(c); secs.push([1, b1, b2, -2 * c[0], c[0] * c[0] + c[1] * c[1]]); }
    while (pr.length) {
      const a = pr.shift(), b = pr.length ? pr.shift() : null; const [b1, b2] = takeZ([a, 0]);
      const a1 = b === null ? -a : -(a + b), a2 = b === null ? 0 : a * b;
      if (b === null && zr.length === 0 && zc.length === 0 && b2 !== 0) secs.push([1, b1, b2, a1, a2]); else secs.push([1, b1, b2, a1, a2]);
    }
    while (zc.length || zr.length) { const [b1, b2] = takeZ([0, 0]); secs.push([1, b1, b2, 0, 0]); }
    if (!secs.length) secs.push([1, 0, 0, 0, 0]);
    // biçim: [b0,b1,b2,a1,a2] (a0=1) — kazanç ilk bölüme
    secs[0][0] *= k; secs[0][1] *= k; secs[0][2] *= k;
    return secs;
  }
  // design2: {family:'butter'|'cheby1'|'bessel', type, order, f1, f2, rp} → sos ([b0,b1,b2,a1,a2] dizisi)
  function iirDesign(o, fs) {
    const N = Math.max(1, Math.min(20, o.order | 0)), proto = o.family === 'cheby1' ? protoCheby1(N, o.rp || 1) : o.family === 'bessel' ? protoBessel(N) : protoButter(N);
    const nyq = fs / 2, wa = f => { if (!(f > 0 && f < nyq)) throw new Error('Kesim frekansı 0 ile Nyquist (' + nyq + ' Hz) arasında olmalı'); return 2 * fs * Math.tan(Math.PI * f / fs); };
    const t = o.type, w1 = wa(o.f1), w2 = (t === 'bp' || t === 'bs') ? wa(o.f2) : 0;
    if ((t === 'bp' || t === 'bs') && !(o.f2 > o.f1)) throw new Error('f2 > f1 olmalı');
    const s = sosFix(zpk2sos(bilinearZpk(lp2(proto, t, w1, w2), fs)));
    return s;
  }
  // bölümlerdeki b dizilerini a0 = 1 ile; (zaten) — sayısal küçük sanal kalıntılar yok
  function sosFix(s) { return s.map(r => r.map(v => Math.abs(v) < 1e-300 ? 0 : v)); }
  // ---- FIR: pencereli sinc (scipy.signal.firwin, scale=True) ----
  function i0(x) { let s = 1, t = 1; for (let k = 1; k < 60; k++) { t *= (x / (2 * k)) * (x / (2 * k)); s += t; if (t < 1e-17 * s) break; } return s; }
  function symWindow(type, n, beta) {
    const w = new Float64Array(n), M = n - 1;
    for (let i = 0; i < n; i++) {
      const x = M ? i / M : 0.5;
      switch (type) {
        case 'hann': w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * x); break;
        case 'hamming': w[i] = 0.54 - 0.46 * Math.cos(2 * Math.PI * x); break;
        case 'blackman': w[i] = 0.42 - 0.5 * Math.cos(2 * Math.PI * x) + 0.08 * Math.cos(4 * Math.PI * x); break;
        case 'kaiser': { const r = M ? 2 * i / M - 1 : 0; w[i] = i0((beta || 8.6) * Math.sqrt(Math.max(0, 1 - r * r))) / i0(beta || 8.6); break; }
        default: w[i] = 1;
      }
    }
    return w;
  }
  function firwin(numtaps, type, f1, f2, fs, win, beta) {
    const nyq = fs / 2; let edges, passZero;
    if (type === 'lp') { edges = [f1]; passZero = true; } else if (type === 'hp') { edges = [f1]; passZero = false; }
    else if (type === 'bp') { edges = [f1, f2]; passZero = false; } else if (type === 'bs') { edges = [f1, f2]; passZero = true; } else throw new Error('FIR türü: lp/hp/bp/bs');
    for (const e of edges) if (!(e > 0 && e < nyq)) throw new Error('Kesim frekansı 0 ile Nyquist arasında olmalı');
    if (edges.length === 2 && !(f2 > f1)) throw new Error('f2 > f1 olmalı');
    if (!passZero && type !== 'bp' && numtaps % 2 === 0) numtaps++;   // yüksek geçiren / band söndüren: tek sayıda katsayı gerekli
    if (type === 'bs' && numtaps % 2 === 0) numtaps++;
    const cut = edges.map(e => e / nyq), bands = [];
    let list = (passZero ? [0] : []).concat(cut); if (list.length % 2) list.push(1);
    for (let i = 0; i < list.length; i += 2) bands.push([list[i], list[i + 1]]);
    const al = (numtaps - 1) / 2, h = new Float64Array(numtaps), sinc = x => x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    for (let i = 0; i < numtaps; i++) { const m = i - al; let v = 0; for (const [l, r] of bands) v += r * sinc(r * m) - l * sinc(l * m); h[i] = v; }
    const w = symWindow(win || 'hamming', numtaps, beta); for (let i = 0; i < numtaps; i++) h[i] *= w[i];
    // ölçekleme: ilk geçirme bandının merkezinde (ya da DC'de) kazanç 1
    const [l, r] = bands[0], fsc = l === 0 ? 0 : r === 1 ? 1 : (l + r) / 2; let sr = 0, si = 0;
    for (let i = 0; i < numtaps; i++) { const m = i - al; sr += h[i] * Math.cos(Math.PI * m * fsc); }
    for (let i = 0; i < numtaps; i++) h[i] /= sr; void si;
    return h;
  }
  // FIR uygulama: FFT ile doğrusal evrişim; zero=true → (N-1)/2 gecikme düzeltilir (doğrusal faz → sıfır faz)
  function firApply(b, x, zero) {
    const n = x.length, m = b.length; if (!n) return new Float64Array(0);
    const L = n + m - 1, N = nextPow2(Math.min(L, Math.max(4 * m, 1 << 14)) + m), blk = N - m + 1, out = new Float64Array(L);
    const hr = new Float64Array(N), hi = new Float64Array(N); hr.set(b); fft(hr, hi, false);
    const xr = new Float64Array(N), xi = new Float64Array(N);
    for (let s0 = 0; s0 < n; s0 += blk) {
      prg(s0 / n);
      xr.fill(0); xi.fill(0); const e = Math.min(n, s0 + blk); for (let i = s0; i < e; i++) xr[i - s0] = x[i];
      fft(xr, xi, false);
      for (let k = 0; k < N; k++) { const a = xr[k] * hr[k] - xi[k] * hi[k], c = xr[k] * hi[k] + xi[k] * hr[k]; xr[k] = a; xi[k] = c; }
      fft(xr, xi, true); const lim = Math.min(N, L - s0); for (let i = 0; i < lim; i++) out[s0 + i] += xr[i] / N;
    }
    if (!zero) return out.slice(0, n);
    const d = Math.floor((m - 1) / 2); return out.slice(d, d + n);
  }
  // tek tip süzgeç nesnesi: {kind:'sos', sos} | {kind:'fir', b}
  function filterDesign(o, fs) {
    if (o.family === 'fir') return {kind: 'fir', b: firwin(Math.max(3, o.taps | 0), o.type, o.f1, o.f2, fs, o.win, o.beta)};
    if (o.family === 'butter' && o.type === 'notch') return {kind: 'sos', sos: design('notch', o, fs)};
    return {kind: 'sos', sos: iirDesign(o, fs)};
  }
  function filterApply(F, x, zero) {
    if (F.kind === 'fir') return firApply(F.b, x, zero !== false);
    if (zero !== false) return filtfilt(F.sos, x);
    const y = new Float64Array(x.length); sosRun(F.sos, x, y, false); return y;
  }
  // frekans yanıtı: f (Hz), genlik (dB), faz (derece, açılmış), grup gecikmesi yok; zero → |H|² ve 0 faz (ileri-geri)
  function freqResp(F, fs, n, zero) {
    n = n || 512; const f = new Float64Array(n), mag = new Float64Array(n), ph = new Float64Array(n);
    let prev = 0, off = 0;
    for (let i = 0; i < n; i++) {
      const fr = (i / (n - 1)) * fs / 2; f[i] = fr; const w = 2 * Math.PI * fr / fs; let H = [1, 0];
      if (F.kind === 'fir') { let r = 0, im = 0; for (let k = 0; k < F.b.length; k++) { r += F.b[k] * Math.cos(w * k); im -= F.b[k] * Math.sin(w * k); } H = [r, im]; }
      else for (const [b0, b1, b2, a1, a2] of F.sos) { const c1 = Math.cos(w), s1 = -Math.sin(w), c2 = Math.cos(2 * w), s2 = -Math.sin(2 * w); H = C.mul(H, C.div([b0 + b1 * c1 + b2 * c2, b1 * s1 + b2 * s2], [1 + a1 * c1 + a2 * c2, a1 * s1 + a2 * s2])); }
      let a = Math.hypot(H[0], H[1]), p = Math.atan2(H[1], H[0]);
      if (zero) { a = a * a; p = 0; if (F.kind === 'fir') a = Math.sqrt(a); }
      else if (F.kind === 'fir' && zero !== false) { /* doğrusal faz */ }
      if (i) { let d = p + off - prev; while (d > Math.PI) { off -= 2 * Math.PI; d -= 2 * Math.PI; } while (d < -Math.PI) { off += 2 * Math.PI; d += 2 * Math.PI; } }
      mag[i] = 20 * Math.log10(a + 1e-300); ph[i] = (p + off) * 180 / Math.PI; prev = p + off;
    }
    return {f, mag, ph};
  }
  // ---- Rainflow çevrim sayımı (ASTM E1049-85, 3 nokta yöntemi; yarım çevrimler 0.5) ----
  function turningPoints(x, del) {
    const tp = [], ix = []; let last = NaN, dir = 0;
    for (let i = 0; i < x.length; i++) {
      const v = x[i]; if ((del && del[i]) || !isFinite(v)) continue;
      if (isNaN(last)) { tp.push(v); ix.push(i); last = v; continue; }
      if (v === last) continue; const d = v > last ? 1 : -1;
      if (dir === 0 || d === dir) { if (dir !== 0) { tp[tp.length - 1] = v; ix[ix.length - 1] = i; } else { tp.push(v); ix.push(i); } }
      else { tp.push(v); ix.push(i); }
      dir = d; last = v;
    }
    return {tp, ix};
  }
  function rainflow(x, del) {
    const {tp} = turningPoints(x, del), st = [], cyc = [];   // [aralık, ortalama, sayım]
    let ti = 0; for (const v of tp) {
      if (!(ti++ & 32767)) prg(ti / tp.length); st.push(v);
      while (st.length >= 3) {
        const n = st.length, X = Math.abs(st[n - 1] - st[n - 2]), Y = Math.abs(st[n - 2] - st[n - 3]);
        if (X < Y) break;
        if (n === 3) { cyc.push([Y, (st[0] + st[1]) / 2, 0.5]); st.shift(); }
        else { cyc.push([Y, (st[n - 2] + st[n - 3]) / 2, 1]); st.splice(n - 3, 2); }
      }
    }
    for (let i = 0; i + 1 < st.length; i++) cyc.push([Math.abs(st[i + 1] - st[i]), (st[i + 1] + st[i]) / 2, 0.5]);
    const n = cyc.length, range = new Float64Array(n), mean = new Float64Array(n), count = new Float64Array(n);
    cyc.forEach((c, i) => { range[i] = c[0]; mean[i] = c[1]; count[i] = c[2]; });
    return {range, mean, count, nTurning: tp.length};
  }
  // aralık histogramı + Basquin/Miner eşdeğer hasar: D_rel = Σ n·S^m, S_eq(N_eq) = (Σ n·S^m / N_eq)^(1/m)
  function rainflowSummary(rf, opt) {
    opt = opt || {}; const m = opt.m || 5, nb = opt.bins || 32, Neq = opt.neq || 1e6; let mx = 0, tot = 0, dm = 0;
    for (let i = 0; i < rf.range.length; i++) { mx = Math.max(mx, rf.range[i]); tot += rf.count[i]; dm += rf.count[i] * Math.pow(rf.range[i], m); }
    const edges = new Float64Array(nb + 1), hist = new Float64Array(nb), dmg = new Float64Array(nb);
    for (let i = 0; i <= nb; i++) edges[i] = mx * i / nb;
    for (let i = 0; i < rf.range.length; i++) { const k = mx > 0 ? Math.min(nb - 1, Math.floor(rf.range[i] / mx * nb)) : 0; hist[k] += rf.count[i]; dmg[k] += rf.count[i] * Math.pow(rf.range[i], m); }
    let D = null; if (opt.sref > 0 && opt.nref > 0) D = dm / (opt.nref * Math.pow(opt.sref, m));
    return {edges, hist, dmg, cycles: tot, maxRange: mx, m, pseudo: dm, seq: Math.pow(dm / Neq, 1 / m), neq: Neq, seqAvg: tot ? Math.pow(dm / tot, 1 / m) : 0, damage: D};
  }
  // ---- kayan basıklık (kurtosis, Pearson: Gauss = 3) ve tepe faktörü (|x−ort|maks / std) ----
  function slidingStats(x, fs, win, hop) {
    const W = Math.max(4, Math.round(win * fs)), H = Math.max(1, Math.round((hop || win / 2) * fs)), n = x.length;
    const nf = Math.max(0, Math.floor((n - W) / H) + 1), kurt = new Float64Array(nf), crest = new Float64Array(nf), rms = new Float64Array(nf);
    for (let j = 0; j < nf; j++) {
      if (!(j & 63)) prg(j / nf); const a = j * H; let s = 0; for (let i = a; i < a + W; i++) s += x[i]; const mu = s / W;
      let m2 = 0, m4 = 0, pk = 0; for (let i = a; i < a + W; i++) { const d = x[i] - mu, d2 = d * d; m2 += d2; m4 += d2 * d2; const ad = Math.abs(d); if (ad > pk) pk = ad; }
      m2 /= W; m4 /= W; kurt[j] = m2 > 0 ? m4 / (m2 * m2) : NaN; rms[j] = Math.sqrt(m2); crest[j] = m2 > 0 ? pk / Math.sqrt(m2) : NaN;
    }
    return {kurt, crest, rms, W, H, dt: H / fs, t0: (W - 1) / 2 / fs};
  }
  // ---- keyfi uzunlukta DFT (Bluestein) — tam Δf çözünürlüğü için (ör. fs=1000, Δf=1 → N=1000) ----
  const blueCache = {};
  function fftAny(re, im, inverse) {
    const n = re.length; if ((n & (n - 1)) === 0) return fft(re, im, inverse);
    const M = nextPow2(2 * n - 1), key = n + (inverse ? 'i' : 'f'); let B = blueCache[key];
    if (!B) {
      const wr = new Float64Array(n), wi = new Float64Array(n), sg = inverse ? 1 : -1;
      for (let k = 0; k < n; k++) { const a = Math.PI * ((k * k) % (2 * n)) / n; wr[k] = Math.cos(a); wi[k] = sg * Math.sin(a); }
      const br = new Float64Array(M), bi = new Float64Array(M); br[0] = wr[0]; bi[0] = -wi[0];
      for (let k = 1; k < n; k++) { br[k] = br[M - k] = wr[k]; bi[k] = bi[M - k] = -wi[k]; }
      fft(br, bi, false); B = blueCache[key] = {wr, wi, br, bi}; if (Object.keys(blueCache).length > 16) for (const k in blueCache) { if (k !== key) { delete blueCache[k]; break; } }
    }
    const ar = new Float64Array(M), ai = new Float64Array(M);
    for (let k = 0; k < n; k++) { ar[k] = re[k] * B.wr[k] - im[k] * B.wi[k]; ai[k] = re[k] * B.wi[k] + im[k] * B.wr[k]; }
    fft(ar, ai, false);
    for (let k = 0; k < M; k++) { const r = ar[k] * B.br[k] - ai[k] * B.bi[k], i = ar[k] * B.bi[k] + ai[k] * B.br[k]; ar[k] = r; ai[k] = i; }
    fft(ar, ai, true);
    for (let k = 0; k < n; k++) { const r = ar[k] / M, i = ai[k] / M; re[k] = r * B.wr[k] - i * B.wi[k]; im[k] = r * B.wi[k] + i * B.wr[k]; }
  }
  // ---- Yorulma hasar spektrumu (FDS) ----
  // SDOF bağıl yer değiştirme yanıtı (× ω² = sözde ivme; Smallwood rampa-değişmez süzgeç), dönüm noktalarında parabolik tepe
  // düzeltmesi, akan yağmur akışı sayımı. Hasar = Σ genlik^b (yarım çevrim 0,5); K = C = 1, yalnız karşılaştırma için anlamlıdır
  function fds(x, fs, freqs, Q, b) {
    const T = 1 / fs, z = 1 / (2 * Q), n = x.length, D = new Float64Array(freqs.length), rms = new Float64Array(freqs.length), rt = Math.sqrt(1 - z * z); let m0 = 0; for (let i = 0; i < n; i++) m0 += x[i]; m0 /= n || 1;
    for (let j = 0; j < freqs.length; j++) {
      const w = 2 * Math.PI * freqs[j], wT = w * T, E = Math.exp(-z * wT), C = E * Math.cos(w * rt * T), S = E * Math.sin(w * rt * T), k = (2 * z * z - 1) / rt;
      const b0 = (2 * z * (C - 1) + k * S + wT) / wT, b1 = (-2 * C * wT + 2 * z * (1 - E * E) - 2 * k * S) / wT, b2 = (E * E * (wT + 2 * z) - 2 * z * C + k * S) / wT, a1 = -2 * C, a2 = E * E;
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0, d = 0, s2 = 0, top = 0, st = new Float64Array(1024); const add = (r, c) => { d += c * Math.pow(r / 2, b); };
      const push = v => { if (top === st.length) { const q = new Float64Array(2 * top); q.set(st); st = q; } st[top++] = v;
        while (top >= 3) { const X = Math.abs(st[top - 1] - st[top - 2]), Y = Math.abs(st[top - 2] - st[top - 3]); if (X < Y) break; if (top === 3) { add(Y, 0.5); st[0] = st[1]; st[1] = st[2]; top = 2; } else { add(Y, 1); st[top - 3] = st[top - 1]; top -= 2; } } };
      push(0); for (let i = 0; i < n; i++) {
        const u = x[i] - m0, y = b0 * u + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = u; s2 += y * y;
        if ((y1 > y2 && y1 >= y) || (y1 < y2 && y1 <= y)) { const p = y2 - 2 * y1 + y, q = p ? 0.5 * (y2 - y) / p : 0; push(y1 - 0.25 * (y2 - y) * q); }   // parabolik tepe
        y2 = y1; y1 = y;
      }
      push(y1); for (let i = 0; i + 1 < top; i++) add(Math.abs(st[i + 1] - st[i]), 0.5); D[j] = d; rms[j] = Math.sqrt(s2 / (n || 1)); prg((j + 1) / freqs.length);
    }
    return {f: Float64Array.from(freqs), D, rms, dur: n / fs};
  }
  // Gauss titreşim profilinin T saniyedeki beklenen FDS'i (dar bant, Rayleigh tepeler): D = ν0·T·(√2·σ)^b·Γ(1 + b/2)
  function gammaFn(x) { const g = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]; if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gammaFn(1 - x)); x -= 1; let a = 0.99999999999980993; for (let i = 0; i < 8; i++) a += g[i] / (x + i + 1); const t = x + 7.5; return Math.sqrt(2 * Math.PI) * Math.pow(t, x + 0.5) * Math.exp(-t) * a; }
  function psdFds(pf, pg, freqs, Q, b, T) {   // pf / pg: sık örneklenmiş PSD
    const z = 1 / (2 * Q), D = new Float64Array(freqs.length), rms = new Float64Array(freqs.length), G = gammaFn(1 + b / 2);
    for (let j = 0; j < freqs.length; j++) { const fn = freqs[j]; let m0 = 0, m2 = 0, p0 = 0, p2 = 0; for (let i = 0; i < pf.length; i++) { const r = pf[i] / fn, h = pg[i] / ((1 - r * r) * (1 - r * r) + 4 * z * z * r * r), h2 = h * pf[i] * pf[i]; if (i) { const d = pf[i] - pf[i - 1]; m0 += (h + p0) / 2 * d; m2 += (h2 + p2) / 2 * d; } p0 = h; p2 = h2; }
      rms[j] = Math.sqrt(m0); D[j] = m0 > 0 ? Math.sqrt(m2 / m0) * T * Math.pow(2 * m0, b / 2) * G : 0; }
    return {f: Float64Array.from(freqs), D, rms, dur: T};
  }
  // Aynı hasarı T saniyede veren PSD (Miles: σ² = π/2·f·Q·G)
  function fdsPsd(freqs, D, Q, b, T) { const G = gammaFn(1 + b / 2); return Float64Array.from(freqs, (f, i) => D[i] > 0 ? Math.pow(D[i] / (f * T * G), 2 / b) / 2 / (Math.PI / 2 * f * Q) : 0); }
  // ---- Zarf spektrumu ---- spektral basıklık: darbeli enerjinin en belirgin olduğu bant (Antoni; STFT tabanlı)
  function specKurt(x, fs) {
    const out = []; let best = null;
    for (let N = 16; N <= 1024 && N * 40 <= x.length; N *= 2) {
      const w = window('hann', N), nb = N / 2 + 1, m2 = new Float64Array(nb), m4 = new Float64Array(nb), re = new Float64Array(N), im = new Float64Array(N), hop = Math.max(N / 2, Math.floor(x.length / 60000)); let c = 0;
      for (let s = 0; s + N <= x.length; s += hop) { let mu = 0; for (let i = 0; i < N; i++) mu += x[s + i]; mu /= N; for (let i = 0; i < N; i++) { re[i] = (x[s + i] - mu) * w[i]; im[i] = 0; } fft(re, im, false); for (let k = 0; k < nb; k++) { const p = re[k] * re[k] + im[k] * im[k]; m2[k] += p; m4[k] += p * p; } if (!(c++ & 255)) prg((Math.log2(N) - 4 + s / x.length) / 7); }
      for (let k = 2; k < nb - 2; k++) { const sk = m2[k] > 0 ? m4[k] * c / (m2[k] * m2[k]) - 2 : 0, q = {f: k * fs / N, bw: 2 * fs / N, sk, n: c, N}; if (sk - 4 / Math.sqrt(c) * 2 > (best ? best.sk - 8 / Math.sqrt(best.n) : 0)) best = q; } out.push(N);
    }
    return best;
  }
  function envelope(x, fs, f1, f2) {   // f1–f2 bandının genlik zarfı: karmaşık demodülasyon + alçak geçiren (sıfır faz)
    const n = x.length, fc = (f1 + f2) / 2, hb = (f2 - f1) / 2, a = new Float64Array(n), b = new Float64Array(n), w = 2 * Math.PI * fc / fs; for (let i = 0; i < n; i++) { a[i] = x[i] * Math.cos(w * i); b[i] = -x[i] * Math.sin(w * i); }
    const F = design('lp', {order: 4, f1: Math.min(hb, 0.45 * fs)}, fs), p = part(0.05, 0.5, () => filtfilt(F, a)), q = part(0.5, 0.95, () => filtfilt(F, b)), e = new Float64Array(n); for (let i = 0; i < n; i++) e[i] = 2 * Math.hypot(p[i], q[i]); return e;
  }
  function envSpec(x, fs, f1, f2, opt) {
    const e = part(0, 0.9, () => envelope(x, fs, f1, f2)), D = Math.max(1, Math.floor(fs / (4 * (f2 - f1)))), m = Math.floor(e.length / D), y = new Float64Array(m); for (let i = 0; i < m; i++) { let s = 0; for (let k = 0; k < D; k++) s += e[i * D + k]; y[i] = s / D; }
    const fd = fs / D, df = Math.max(opt && opt.df || 0.5, 2 * fd / m), r = part(0.9, 1, () => welch(y, fd, {df, win: 'hann', overlap: 0.5, scale: 'amp'})); let mu = 0; for (const v of y) mu += v; return Object.assign(r, {mean: mu / m, fsd: fd});
  }
  // ---- Sinüs tarama: izleyici süzgeç ---- frekans ve faz referansın yukarı sıfır geçişlerinden; her pencerede (cyc çevrim) her kanala
  // a·cos φ + b·sin φ + c en küçük kareler uydurulur. chs[0] = referans
  function sweepTrack(chs, fs, opt) {
    const r = chs[0], n = r.length, cyc = Math.max(3, opt.cycles || 10), Z = []; let mu = 0; for (const v of r) mu += v; mu /= n || 1; let pk = 0; for (const v of r) { const a = Math.abs(v - mu); if (a > pk) pk = a; }
    const dec = Math.exp(-1 / (0.5 * fs)); let env = 0, arm = false; for (let i = 1; i < n; i++) { const p = r[i - 1] - mu, v = r[i] - mu, a = Math.abs(v); env = Math.max(a, env * dec); const h = Math.max(0.25 * env, 0.01 * pk); if (v < -h) arm = true; if (arm && p < 0 && v >= 0) { Z.push(i - 1 + p / (p - v)); arm = false; } }
    const K = Z.length, f = [], t = [], amp = chs.map(() => []), ph = chs.map(() => []), res = []; if (K < cyc + 1) return {f, t, amp, ph, res, cycles: K};
    const step = Math.max(1, Math.floor(cyc / 2));
    for (let k = 0; k + cyc < K; k += step) {
      prg(0.1 + 0.9 * k / K);
      const P = (Z[k + cyc] - Z[k]) / cyc, fr = fs / P; let okk = true; for (let i = k; i < k + cyc; i++) { const d = Z[i + 1] - Z[i]; if (d > 1.5 * P || d < 0.6 * P) { okk = false; break; } } if (!okk || (opt.f1 && fr < opt.f1) || (opt.f2 && fr > opt.f2)) continue;
      const i0 = Math.ceil(Z[k]), i1 = Math.floor(Z[k + cyc]); if (i1 - i0 < 8) continue; let q = k, cc = 0, ss = 0, cs = 0, c1 = 0, s1 = 0, N = 0; const ac = chs.map(() => 0), as = chs.map(() => 0), a0 = chs.map(() => 0), pw = chs.map(() => 0);
      for (let i = i0; i <= i1; i++) { while (q < k + cyc - 1 && i > Z[q + 1]) q++; const u = 2 * Math.PI * (i - Z[q]) / (Z[q + 1] - Z[q]), c = Math.cos(u), s = Math.sin(u); cc += c * c; ss += s * s; cs += c * s; c1 += c; s1 += s; N++; for (let j = 0; j < chs.length; j++) { const v = chs[j][i]; ac[j] += v * c; as[j] += v * s; a0[j] += v; pw[j] += v * v; } }
      const A = cc - c1 * c1 / N, B = cs - c1 * s1 / N, C = ss - s1 * s1 / N, det = A * C - B * B; if (!(det > 0)) continue;
      for (let j = 0; j < chs.length; j++) { const u = ac[j] - c1 * a0[j] / N, v = as[j] - s1 * a0[j] / N, a = (u * C - v * B) / det, b = (v * A - u * B) / det; amp[j].push(Math.hypot(a, b)); ph[j].push(Math.atan2(a, b) * 180 / Math.PI); if (j === 0) { const tot = pw[0] - a0[0] * a0[0] / N, fit = a * u + b * v; res.push(tot > 0 ? Math.sqrt(Math.max(0, 1 - fit / tot)) : 0); } }
      f.push(fr); t.push((Z[k] + Z[k + cyc]) / 2 / fs);
    }
    return {f, t, amp, ph, res, cycles: K};
  }
  // ---- Genlik dağılımı ----
  function distrib(x, del, nb) {
    const s = stats(x, del, 0, x.length), h = new Float64Array(nb), w = (s.max - s.min) / nb || 1; let m3 = 0, m4 = 0, m2 = 0, o3 = 0, n = 0; for (let i = 0; i < x.length; i++) { if (del && del[i]) continue; const v = x[i]; if (!isFinite(v)) continue; n++; h[Math.min(nb - 1, Math.floor((v - s.min) / w))]++; const d = v - s.mean, d2 = d * d; m2 += d2; m3 += d2 * d; m4 += d2 * d2; if (Math.abs(d) > 3 * s.std) o3++; }
    m2 /= n; const sd = Math.sqrt(m2); return {x: Float64Array.from({length: nb}, (_, i) => s.min + (i + 0.5) * w), y: h.map(v => v / n / w), n, mean: s.mean, std: s.std, skew: m3 / n / (sd * m2), kurt: m4 / n / (m2 * m2), crest: Math.max(s.max - s.mean, s.mean - s.min) / s.std, out3: o3 / n, w};
  }
  return {onProg, fds, psdFds, fdsPsd, gammaFn, specKurt, envelope, envSpec, sweepTrack, distrib, chi2q, psdCI, noiseFloorMinStat, levelSegments, autoClean, quantStep, omlsa, omlsaN, noiseProfile, decrackle, transientEvents, speechSegments, levelAgc, wsola, fft, window, nextPow2, segment, welch, spectrogram, design, filtfilt, hampelFlags, spikeAuto, grossFlags, detrendLinear, declick, spectralDenoise, resample, stats, wavBlob, octaveBands, resonances, parseWav, srs, srsFreqs, frf, wA, wC, iirDesign, firwin, firApply, filterDesign, filterApply, freqResp, rainflow, rainflowSummary, turningPoints, slidingStats, fftAny, polyRoots};
})();
if (typeof module !== 'undefined') module.exports = DSP;
