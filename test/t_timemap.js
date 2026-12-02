// "Bu kanalı dosyanın zaman ekseni yap" eşlemesi (makeTimeMap / cntCleanMap): sayaçta uzun bozuk kesimler (bir bitin dakikalarca
// yarı yarıya yüksek okunması), gerçek kayıplar, sıfırlanma, düzensiz örnekleme. Regresyon (2.65 ve öncesi): 3000 örnekten uzun
// bozuk kesimde 327,68 s (2^15 × 0,01) kalıcı sahte sıçrama; seçilen sayaca göre farklı kanallar kayıyordu.
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../src/store.js'), 'utf8');
const makeTimeMap = new Function(src.slice(src.indexOf('function cntLane'), src.indexOf('class Channel')) + ';return makeTimeMap;')();
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let bad = 0;
function test(nm, N, truth, obs, keep, expResets, lim) {
  let worst = 0, resets = 0;
  for (let s = 1; s <= 4; s++) {
    seed = s * 7919; const xs = [], ys = [], tr = [];
    for (let k = 0; k < N; k++) { if (keep && !keep(k)) continue; xs.push(k * 0.01); ys.push(obs(k) * 0.01); tr.push(truth(k) * 0.01); }
    const M = makeTimeMap(Float64Array.from(xs), Float64Array.from(ys), {}); resets = M.resets;
    for (let i = 0; i < xs.length; i += 3) worst = Math.max(worst, Math.abs(M.fwd(xs[i]) - tr[i]));
  }
  const ok = worst < (lim || 1e-6) && (expResets == null || resets === expResets);
  console.log((ok ? '✓ ' : '✗ ') + nm.padEnd(46) + ' en büyük hata ' + worst.toFixed(4) + ' s · sıfırlanma ' + resets); if (!ok) bad++;
}
const N = 100000, B = (bits, p, ranges) => k => { let c = 540000 + k; for (const [a, b] of ranges) if (k >= a && k < b && rnd() < p) c ^= 1 << bits; return c; }, id = k => 540000 + k;
const irr = (() => { const s = new Uint8Array(N); let k = 0, q = 99; while (k < N) { s[k] = 1; q = (q * 48271) % 2147483647; k += 1 + q % 20; } return k2 => !!s[k2]; })();
test('bozukluk yok', N, id, id, null, 0);
test('uzun bozuk kesim, bit 15 %50', N, id, B(15, 0.5, [[20000, 36000]]), null, 0);
test('iki uzun kesim, bit 15 %70', N, id, B(15, 0.7, [[20000, 36000], [60000, 76000]]), null, 0);
test('iki uzun kesim, bit 15 %95', N, id, B(15, 0.95, [[20000, 36000], [60000, 76000]]), null, 0);
test('bit sürekli yüksek (16000 örnek)', N, id, B(15, 1.0, [[20000, 36000]]), null, 0);
test('bit 12 %60 (bozuk hat yer değiştirir)', N, id, B(12, 0.6, [[20000, 36000]]), null, 0);
test('bit 4 %60', N, id, B(4, 0.6, [[20000, 36000]]), null, 0);
test('kayıt bozuk başlıyor', N, id, B(15, 0.7, [[0, 3000]]), null, 0);
test('kaydın yarısı bozuk', N, id, B(15, 0.7, [[25000, 75000]]), null, 0);
test('her 4. çerçeve + iki uzun kesim', N, id, B(15, 0.7, [[20000, 36000], [60000, 76000]]), k => k % 4 === 3, 0);
test('çok sayıda gerçek kayıp + uzun kesim', N, id, B(15, 0.7, [[20000, 36000]]), k => k % 997 >= 5, 0);
test('düzensiz örnekleme + uzun kesim', N, id, B(15, 0.7, [[20000, 36000]]), irr, 0);
test('gerçek sıfırlanma (süreklilik)', N, id, k => k < 50000 ? 540000 + k : k - 50000, null, 1);
test('gerçek sıfırlanma + uzun kesim', N, id, k => { let c = k < 50000 ? 540000 + k : k - 50000; if (k >= 20000 && k < 36000 && rnd() < 0.7) c ^= 1 << 15; return c; }, null, 1);
test('tekil bit hataları', N, id, k => { let c = 540000 + k; if (k % 97 === 5) c ^= 1 << 13; return c; }, null, 0);
// donmuş sayaç (zaman ilerlerken aynı değer) ve görseldeki gerçek kayıt düzeni: 540–700 s bozuk bloklar, 700–770 s donmuş,
// 770–780 s veri yok, 780–950 s ileride bir değerde donmuş, 950 s sonra ana hat (2.53–2.66: −207 / 109 / 357 s kayma)
test('donmuş sayaç (70 s)', N, id, k => k >= 30000 && k < 37000 ? 570000 : 540000 + k, null, 0);
test('ileride donmuş sayaç (170 s)', N, id, k => k >= 30000 && k < 47000 ? 563000 : 540000 + k, null, 0);
{ let s2 = 3; const r2 = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647, xs = [], ys = [], tr = [], gd = [];
  for (let k = 0; k < 215000; k++) { const t = k * 0.01, tru = 496000 + k; let c = tru; if (t >= 770 && t < 780) continue;
    if (t >= 540 && t < 700) { const q = r2(); if (q < 0.45) c = tru ^ (1 << 15); else if (q < 0.6) c = tru + 25000 - ((k * 7) % 900); }
    else if (t >= 700 && t < 770) c = 563000; else if (t >= 780 && t < 950) c = 588000 + (t > 880 && t < 900 ? Math.round(300 * Math.sin(t)) : 0);
    else if ((t >= 1150 && t < 1160) || (t >= 1900 && t < 1915) || (t >= 2000 && t < 2050)) { if (r2() < 0.5) c = tru ^ (1 << 15); } else if (t >= 1650 && t < 1700) { if (r2() < 0.6) c = tru - 10000; }
    xs.push(t); ys.push(c * 0.01); tr.push(tru * 0.01); gd.push(c === tru); }
  // sağlam örnekte tam; bozuk / donmuş örneklerin (aradeğerlenen) zamanında 2.76'dan beri en çok birkaç örnek aralığı sapma
  const M = makeTimeMap(Float64Array.from(xs), Float64Array.from(ys), {}); let w = 0, wb = 0; for (let i = 0; i < xs.length; i += 3) { const e = Math.abs(M.fwd(xs[i]) - tr[i]); if (gd[i]) w = Math.max(w, e); else wb = Math.max(wb, e); }
  const ok = w < 1e-6 && wb < 0.05;
  console.log((ok ? '✓ ' : '✗ ') + 'görseldeki kayıt düzeni (bozuk + donmuş + boşluk)'.padEnd(46) + ' en büyük hata ' + w.toFixed(4) + ' s (bozuk örnekte ' + wb.toFixed(4) + ')'); if (!ok) bad++; }
// karışık bozuk blok (bit 15 / 14 / 11, +~20000 düzeyi) + donma + veri boşluğu (kullanıcı kaydı, 2.68: +20,48 s kayma)
test('karışık bozuk blok + donma + boşluk', 260000, k => 494000 + k, k => { const tru = 494000 + k; let c = tru;
  if (k >= 55000 && k < 71500) { const q = rnd(); if (q < 0.35) c = tru ^ (1 << 15); else if (q < 0.5) c = tru ^ (1 << 14); else if (q < 0.6) c = tru ^ (1 << 11); else if (q < 0.7) c = tru + 20000 + (k % 500); }
  else if (k >= 71500 && k < 83500) c = 564000; else if ((k >= 189000 && k < 190500) || (k >= 222000 && k < 223000)) { if (rnd() < 0.6) c = tru ^ (1 << (rnd() < 0.5 ? 15 : 11)); }
  return c; }, k => !(k >= 83500 && k < 95000), 0);
// sistemin kendi zaman sayacı (kullanıcı görseli; 0,01 s çözünürlük, 10 Hz): çözücü zamanı %1 hızlı ve ~330 s sahte boşluklu; sistem
// saatinde bit 11 bozuk hat (20,48 s), tekil sıçramalar, sahte boşluğun hemen yanında bit 17 sıçraması (10 örnek bozuk, 290 doğru, 5 bozuk)
// ve ayrıca donma. Sağlam örnekler sistem saatine gitmeli; donuk örneklerin zamanı bilinemez (ölçülmez).
for (const frz of [false, true]) { let s3 = 3; const r3 = () => (s3 = (s3 * 16807) % 2147483647) / 2147483647, xs = [], ys = [], tr = [], skip = [];
  for (let i = 0; i < 26000; i++) { const tau = i * 0.1, sys = 5000 + tau; let y = Math.round(sys * 100), b = false;
    if (tau >= 596 && tau < 626) { y ^= 1 << 11; b = true; } if (frz && tau >= 1930 && tau < 1960) { y = 693000; b = true; }
    if ((tau >= 1960 && tau < 1961) || (tau >= 1990 && tau < 1990.5)) { y ^= 1 << 17; b = true; } if (r3() < 0.002) { y ^= 1 << (10 + Math.floor(r3() * 8)); b = true; }
    xs.push(4940 + 1.0101 * tau + (tau >= 1960 ? 330 : 0)); ys.push(y / 100); tr.push(sys); skip.push(b); }
  const M = makeTimeMap(Float64Array.from(xs), Float64Array.from(ys), {}); let w = 0; for (let i = 0; i < xs.length; i++) if (!skip[i]) w = Math.max(w, Math.abs(M.fwd(xs[i]) - tr[i]));
  const nm = 'sistem saati: %1 hız + sahte boşluk + bit 11/17' + (frz ? ' + donma' : '');
  console.log((w < 1e-6 ? '✓ ' : '✗ ') + nm.padEnd(46) + ' en büyük hata ' + w.toFixed(4) + ' s'); if (w >= 1e-6) bad++; }
// basamaklı sayaç: 100 Hz okunan, saniyede 10 artan (0,1 s birim) sayaç; uzun bozuk kesimle
test('basamaklı sayaç (10 sayım/s, 100 Hz okuma)', N, k => 54000 + Math.floor(k / 10), k => { let c = 54000 + Math.floor(k / 10); if (k >= 20000 && k < 36000 && rnd() < 0.7) c ^= 1 << 13; return c; }, null, 0, 0.0101);   // basamak içi ara değer ≤ 1 sayım
// ham zamanda sahte boşluk (sayaç kesintisiz): sayaç izlenir
{ const xs = [], ys = []; for (let k = 0; k < 40000; k++) { xs.push(k * 0.01 + (k >= 20000 ? 300 : 0)); ys.push((500000 + k) * 0.01); }
  const M = makeTimeMap(Float64Array.from(xs), Float64Array.from(ys), {}), e = Math.abs((M.fwd(xs[30000]) - M.fwd(xs[10000])) - 200);
  console.log((e < 1e-6 ? '✓ ' : '✗ ') + 'ham zamanda sahte 300 s boşluk: sayaç izlenir'.padEnd(46) + ' fark hatası ' + e); if (e >= 1e-6) bad++; }
// saniye cinsinden sistem saati (200 Hz, 0,005 s adım): tam saniye kısmında bit 9 uzun süre takılı (1 / 0: ±512 s) ve bozuk kesim içinde
// ham zamanda sahte boşluklar (dönüş eski hatla aynı düzeyde değil); ayrıca bit 7 (+128 s) kısa sıçramalar. 2.70: +512 s kalıcı fark.
for (const [lead, stuck] of [[400, 1], [60, 1], [400, 0], [60, 0]]) { const xs = [], ys = [], tr = [], skip = []; let fake = 0; seed = 4242;
  for (let i = 0; i < 300000; i++) { const tau = i * 0.005, sys = 5600 + tau; let y = sys, b = false;
    if (tau >= lead && tau < lead + 500) { y = (stuck ? Math.floor(sys) | 512 : Math.floor(sys) & ~512) + (sys - Math.floor(sys)); b = y !== sys; if (i % 20000 === 0) fake += 5.3; }
    if (tau >= 1200 && tau < 1200.4) { y = (Math.floor(sys) ^ 128) + (sys - Math.floor(sys)); b = true; }
    xs.push(1.01 * tau + fake); ys.push(y); tr.push(sys); skip.push(b); }
  const M = makeTimeMap(Float64Array.from(xs), Float64Array.from(ys), {scale: 1}); let w = 0; for (let i = 0; i < xs.length; i += 7) if (!skip[i]) w = Math.max(w, Math.abs(M.fwd(xs[i]) - tr[i]));
  const nm = 'saniye saati: bit 9 takılı ' + stuck + ' (' + lead + ' s) + sahte boşluk';
  console.log((w < 0.02 ? '✓ ' : '✗ ') + nm.padEnd(46) + ' en büyük hata ' + w.toFixed(4) + ' s · bit hatası ' + M.bitJumps); if (w >= 0.02) bad++; }
// raporlanan oran (ham zaman / satır ≈ 1,5): sık sahte boşluklar (her ~3 s'de 0,5–9 s) + bit 9 takılı + bit 7 sıçramaları;
// gerçek boşluk (saat 300 s ileri, ham zaman yalnız 0,005 s) korunmalı (2^b değil)
for (const stuck of [1, 0]) { const xs = [], ys = [], tr = [], skip = []; let fake = 0, q = 777;
  for (let i = 0; i < 400000; i++) { let tau = i * 0.005; if (tau >= 1500) tau += 300; const sys = 5600 + tau; let y = sys;
    if (tau >= 300 && tau < 1100) y = (stuck ? Math.floor(sys) | 512 : Math.floor(sys) & ~512) + (sys - Math.floor(sys));
    if ((tau >= 700 && tau < 700.5) || (tau >= 1300 && tau < 1301)) y = (Math.floor(y) ^ 128) + (y - Math.floor(y));
    if (i % 600 === 0) { q = (q * 48271) % 2147483647; fake += 0.5 + (q % 850) / 100; }
    xs.push(i * 0.005 + fake); ys.push(y); tr.push(sys); skip.push(y !== sys); }
  const M = makeTimeMap(Float64Array.from(xs), Float64Array.from(ys), {scale: 1}); let w = 0; for (let i = 0; i < xs.length; i += 7) if (!skip[i]) w = Math.max(w, Math.abs(M.fwd(xs[i]) - tr[i]));
  const nm = 'sık sahte boşluk + bit 9 takılı ' + stuck + ' + gerçek 300 s';
  console.log((w < 0.02 ? '✓ ' : '✗ ') + nm.padEnd(46) + ' en büyük hata ' + w.toFixed(4) + ' s · bit hatası ' + M.bitJumps); if (w >= 0.02) bad++; }
// bit 9 takılı kesimden dönüş, öncesinde 15–60 s çok bitli bozuk değer ve içinde sahte boşluk (2.71: dönüş sıfırlanma sayılıp +5,3 s)
for (const [stuck, garb] of [[1, 15], [0, 15], [1, 60], [0, 60]]) { const xs = [], ys = [], tr = [], skip = []; let fake = 0, q = 99;
  for (let i = 0; i < 300000; i++) { const tau = i * 0.005, sys = 5600 + tau; let y = sys;
    if (tau >= 400 && tau < 900) y = (stuck ? Math.floor(sys) | 512 : Math.floor(sys) & ~512) + (sys - Math.floor(sys));
    if (tau >= 900 - garb && tau < 900) { q = (q * 48271) % 2147483647; y = sys + ((q % 2) ? 1 : -1) * (1 << (4 + q % 7)); }
    if (Math.abs(tau - (900 - garb / 2)) < 0.0025) fake += 5.3; if (i % 20000 === 7) fake += 1.1;
    xs.push(1.01 * tau + fake); ys.push(y); tr.push(sys); skip.push(y !== sys); }
  const M = makeTimeMap(Float64Array.from(xs), Float64Array.from(ys), {scale: 1}); let w = 0; for (let i = 0; i < xs.length; i += 7) if (!skip[i]) w = Math.max(w, Math.abs(M.fwd(xs[i]) - tr[i]));
  const nm = 'bit 9 takılı ' + stuck + ' dönüşü, ' + garb + ' s bozuk + sahte boşluk';
  console.log((w < 0.02 ? '✓ ' : '✗ ') + nm.padEnd(46) + ' en büyük hata ' + w.toFixed(4) + ' s'); if (w >= 0.02) bad++; }
// çok bozuk saat (%5 / %20 / %35 bozuk değer) + çözücüde sık sahte boşluk (her 1,5 s'de 0–5 s; ham zaman / gerçek ≈ 2,7):
// eşlenmiş zaman ham zamanla birlikte artmalı (geri gitmesin: çizgiler geri dönüyordu) ve bozuk örnekler sahte boşluğun bir yanına
// yığılmamalı (2.72: %20'de tolerans 4 s'ye çıkıyor, 27 s hata)
for (const [pg, lim] of [[0.05, 0.02], [0.2, 0.02], [0.35, 0.5]]) { const N = 200000, xs = new Float64Array(N), ys = new Float64Array(N); let fake = 0, q = 11;
  for (let i = 0; i < N; i++) { const sys = 5600 + i * 0.005; q = (q * 48271) % 2147483647; let y = sys;
    if ((q % 1000) / 1000 < pg) y = sys + ((q % 2) ? 1 : -1) * (1 << (q % 12)) * ((q % 3) ? 1 : 0.01);
    if (i % 300 === 0) fake += (q % 500) / 100; xs[i] = i * 0.005 + fake; ys[i] = y; }
  const M = makeTimeMap(xs, ys, {scale: 1}); let back = 0, w = 0; for (let i = 1; i < M.n; i++) if (M.ys[i] < M.ys[i - 1]) back++;
  for (let i = 0; i < N; i += 3) w = Math.max(w, Math.abs(M.fwd(xs[i]) - (5600 + i * 0.005)));
  const ok = back === 0 && w < lim, nm = 'bozuk saat %' + pg * 100 + ' + sık sahte boşluk';
  console.log((ok ? '✓ ' : '✗ ') + nm.padEnd(46) + ' en büyük hata ' + w.toFixed(4) + ' s · geri adım ' + back); if (!ok) bad++; }
// +2^b kesimi (4 s) ileri sıçramasında araya bozuk örnekler ve çözücüde sahte boşluk girer (ileri sıçrama bit hatası olarak
// tanınamaz, boşluk sayılır), dönüşü −4 s bit hatası olarak tanınır: 2.74'te kesimden sonrası kalıcı +4 s (424 / 420 s)
for (const [amp, fk] of [[4, 9], [8, 6], [-4, 9]]) { const xs = [], ys = [], tr = [], skip = []; let fake = 0, q = 5;
  for (let i = 0; i < 240000; i++) { const tau = i * 0.005, sys = 5577 + tau; let y = sys;
    if (tau >= 500 && tau < 520) y = sys + amp;
    if (tau >= 499.9 && tau < 500.05) { q = (q * 48271) % 2147483647; y = sys + (q % 97) - 48; }
    if (Math.abs(tau - 499.95) < 0.0025) fake += fk; if (i % 300 === 11) fake += 0.4 + (i % 7) / 10;
    xs.push(1.02 * tau + fake); ys.push(y); tr.push(sys); skip.push(y !== sys); }
  const M = makeTimeMap(Float64Array.from(xs), Float64Array.from(ys), {scale: 1}); let w = 0; for (let i = 0; i < xs.length; i += 7) if (!skip[i]) w = Math.max(w, Math.abs(M.fwd(xs[i]) - tr[i]));
  const nm = (amp > 0 ? '+' : '') + amp + ' s kesim, girişte bozukluk + ' + fk + ' s sahte boşluk';
  console.log((w < 0.05 ? '✓ ' : '✗ ') + nm.padEnd(46) + ' en büyük hata ' + w.toFixed(4) + ' s'); if (w >= 0.05) bad++; }
// sık bozuk okunan kesim (her 2. / 3. değer bozuk: iyi değerler K'dan kısa kesimlerde kalır) + kesimde gerçek kayıplar: iyi değerler
// atılıp zamanları komşulardan tahmin ediliyordu (2.75: ~4 s sapma; raporda saat 5577,65 → eşlenmiş 5581,69)
for (const [every, jumps] of [[3, [3, 2.5, 4]], [2, [5, 1]]]) { const xs = [], ys = [], tr = [], gd = []; let fake = 0, q = 3, tau = 0, xr = 0;
  for (let i = 0; i < 200000; i++) { tau += 0.005; let real = 0; if (tau > 500 && tau < 530 && i % 2500 === 0 && jumps.length) real = jumps.pop(); tau += real; xr += 0.005 + real;
    const sys = 5500 + tau; let y = sys;
    if (tau > 500 && tau < 540 && i % every === 0) { q = (q * 48271) % 2147483647; y = sys + ((q % 2) ? 1 : -1) * (2 + q % 300); }
    if (i % 300 === 7) fake += 0.5 + (i % 5) / 10; xs.push(xr + fake); ys.push(y); tr.push(sys); gd.push(y === sys); }
  const M = makeTimeMap(Float64Array.from(xs), Float64Array.from(ys), {scale: 1}); let w = 0; for (let i = 0; i < xs.length; i++) if (gd[i]) w = Math.max(w, Math.abs(M.fwd(xs[i]) - tr[i]));
  const nm = 'her ' + every + '. değer bozuk + kesimde gerçek kayıp';
  console.log((w < 0.02 ? '✓ ' : '✗ ') + nm.padEnd(46) + ' en büyük hata ' + w.toFixed(4) + ' s'); if (w >= 0.02) bad++; }
if (bad) { console.log('HATALI', bad); process.exit(1); }
console.log('OK');
