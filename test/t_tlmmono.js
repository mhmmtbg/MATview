// 2.73: çözücü sayaç ayıklaması (dayanıklı) sık bit hatasında çerçeve zamanını geri götürmemeli (197,198,199,1224,201… →
// MATView'de çizgiler zamanda geri dönüyordu); kesirli çerçeve zamanları raporun boşluk sınıflamasını bozmamalı (ayrı: pw testi)
const fs = require('fs'), path = require('path');
const h = fs.readFileSync(path.join(__dirname, '../src/tlm/telemetri.html'), 'utf8');
const F = new Function(h.slice(h.indexOf('function cntLane'), h.indexOf('TP.cntLane = cntLane')) + ';return {cntGlitchFix};')();
let bad = 0;
for (const [p, bit, a, z, NN] of [[0.35, 10, 200, 900], [0.5, 3, 100, 1100], [0.6, 7, 300, 1000], [0.2, 15, 100, 5000], [0.45, 11, 1000, 9000], [0.35, 10, 200, 900, 1200]]) {
  let sd = 12345; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const N = NN || 10000, cv = [], old = []; let tF = 0, prev = null;
  for (let k = 0; k < N; k++) { let c = k; if (k >= a && k < z && r() < p) c ^= 1 << bit; cv.push(c);
    if (prev !== null) { const d = c - prev; tF += d >= 1 && d <= 1000 ? d : 1; } prev = c; old.push(tF); }
  const fx = F.cntGlitchFix(cv, old, 2 ** 32, 1000, false, true), m = fx.map ? old.map(fx.map) : old;
  let back = 0, err = 0; for (let k = 1; k < N; k++) if (m[k] < m[k - 1]) back++;
  for (let k = 0; k < N; k++) err = Math.max(err, Math.abs(m[k] - m[0] - k));
  const ok = back === 0 && err < 0.51, nm = '%' + p * 100 + ' bit ' + bit + ' [' + a + ',' + z + ')';
  console.log((ok ? '✓ ' : '✗ ') + nm.padEnd(26) + ' geri ' + back + ' · en büyük çerçeve hatası ' + err.toFixed(2)); if (!ok) bad++;
}
if (bad) { console.log(bad + ' HATA'); process.exit(1); } console.log('OK');
