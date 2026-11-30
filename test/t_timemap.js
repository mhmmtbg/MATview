// "Bu kanalı dosyanın zaman ekseni yap" eşlemesi (makeTimeMap / cntCleanMap): sayaçta uzun bozuk kesimler (bir bitin dakikalarca
// yarı yarıya yüksek okunması), gerçek kayıplar, sıfırlanma, düzensiz örnekleme. Regresyon (2.65 ve öncesi): 3000 örnekten uzun
// bozuk kesimde 327,68 s (2^15 × 0,01) kalıcı sahte sıçrama; seçilen sayaca göre farklı kanallar kayıyordu.
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../src/store.js'), 'utf8');
const makeTimeMap = new Function(src.slice(src.indexOf('function cntLane'), src.indexOf('class Channel')) + ';return makeTimeMap;')();
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let bad = 0;
function test(nm, N, truth, obs, keep, expResets) {
  let worst = 0, resets = 0;
  for (let s = 1; s <= 4; s++) {
    seed = s * 7919; const xs = [], ys = [], tr = [];
    for (let k = 0; k < N; k++) { if (keep && !keep(k)) continue; xs.push(k * 0.01); ys.push(obs(k) * 0.01); tr.push(truth(k) * 0.01); }
    const M = makeTimeMap(Float64Array.from(xs), Float64Array.from(ys), {}); resets = M.resets;
    for (let i = 0; i < xs.length; i += 3) worst = Math.max(worst, Math.abs(M.fwd(xs[i]) - tr[i]));
  }
  const ok = worst < 1e-6 && (expResets == null || resets === expResets);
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
// ham zamanda sahte boşluk (sayaç kesintisiz): sayaç izlenir
{ const xs = [], ys = []; for (let k = 0; k < 40000; k++) { xs.push(k * 0.01 + (k >= 20000 ? 300 : 0)); ys.push((500000 + k) * 0.01); }
  const M = makeTimeMap(Float64Array.from(xs), Float64Array.from(ys), {}), e = Math.abs((M.fwd(xs[30000]) - M.fwd(xs[10000])) - 200);
  console.log((e < 1e-6 ? '✓ ' : '✗ ') + 'ham zamanda sahte 300 s boşluk: sayaç izlenir'.padEnd(46) + ' fark hatası ' + e); if (e >= 1e-6) bad++; }
if (bad) { console.log('HATALI', bad); process.exit(1); }
console.log('OK');
