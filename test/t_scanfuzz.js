// Çerçeve tarayıcı bulanık (fuzz) testi: rastgele kayıt / header / atlama / yarım çerçeve / rastgele parça boyları ile
// yeni tarayıcının çerçeveleri ve atlanan bayt toplamı 2.86 tarayıcısıyla (git 98e2a69) birebir aynı olmalı. Yalnız sentetik veri.
const fs = require('fs'), cp = require('child_process'), path = require('path');
function load(h) { delete globalThis.TP; new Function(/<script id="tp-core">([\s\S]*?)<\/script>/.exec(h)[1])(); const T = globalThis.TP; delete globalThis.TP; return T; }
let oldH = null; try { oldH = cp.execFileSync('git', ['-C', path.join(__dirname, '..'), 'show', '98e2a69:src/tlm/telemetri.html'], { maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (_) {}
if (!oldH) { console.log('(git geçmişi yok: atlandı)'); console.log('OK'); process.exit(0); }
const A = load(oldH), B = load(fs.readFileSync(path.join(__dirname, '../src/tlm/telemetri.html'), 'utf8'));
let seed = 1; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
let bad = 0, tot = 0;
for (let trial = 0; trial < 400; trial++) {
  const C = 4 + (rnd() * 20 | 0), R = 2 + (rnd() * 10 | 0), FL = C * R, strict = rnd() < 0.5, h = rnd() < 0.15 ? 0 : 2 + (rnd() * 2 | 0);
  const hdrB = Array.from({length: h}, () => rnd() * 256 | 0), S = {cols: C, rows: R, header: hdrB.map(x => x.toString(16).padStart(2, '0')).join(' '), strictSync: strict, headerPos: 'start', syncRepair: false};
  if (rnd() < 0.3) { S.discardEnabled = true; S.discardCount = 1 + (rnd() * 4 | 0); S.discardPos = rnd() < 0.5 ? 'after' : 'before'; }
  const parts = []; const N = 50 + (rnd() * 300 | 0);
  for (let f = 0; f < N; f++) { if (rnd() < 0.1) parts.push(...Array.from({length: rnd() * 40 | 0}, () => rnd() * 256 | 0)); const fr = Array.from({length: FL + (S.discardEnabled ? S.discardCount : 0)}, () => rnd() * 256 | 0); for (let k = 0; k < h; k++) fr[k] = hdrB[k]; if (rnd() < 0.05) fr.length = rnd() * fr.length | 0; parts.push(...fr); }
  const data = Uint8Array.from(parts);
  const run = (T) => { const out = []; let sk = []; const sc = T.createScanner(S, (F, o) => out.push(o + ':' + Buffer.from(F).toString('hex')), (n, at, k) => sk.push(n + '@' + at + k)); let o = 0; const cs = 1 + (rnd() * 3 * FL | 0); while (o < data.length) { const e = Math.min(data.length, o + (rnd() < 0.5 ? cs : 1 + (rnd() * 5 * FL | 0))); sc.push(data.slice(o, e), e >= data.length); o = e; } return out.join('|') + '#' + sk.reduce((s, x) => s + parseInt(x), 0); };
  const s0 = seed; const a = run(A); seed = s0; const b = run(B); tot++;
  if (a !== b) { bad++; if (bad < 3) console.log('FARK', trial, JSON.stringify(S), a.length, b.length); }
}
console.log('denemeler', tot, 'fark', bad);
// başlık onarımı açık (varsayılan): (a) sonuç okuma parçası boyundan bağımsız, (b) temiz kayıtta eski tarayıcıyla birebir aynı,
// (c) bozuk kayıtta sağlam çerçeve kaybı ve çöp çerçeve eski tarayıcıdan fazla değil, toplamda belirgin az; bayt muhasebesi tutar
let lossN = 0, lossO = 0, junkN = 0, junkO = 0, good = 0, b2 = 0;
for (let trial = 0; trial < 300; trial++) {
  const C = 8 + (rnd() * 24 | 0), R = 8 + (rnd() * 16 | 0), FL = C * R, h = 2 + (rnd() * 3 | 0), hdr = Array.from({length: h}, () => rnd() * 256 | 0), clean = trial % 5 === 0, end = rnd() < 0.3, D = rnd() < 0.3 ? 1 + (rnd() * 4 | 0) : 0, W = FL + D;
  const S = {cols: C, rows: R, header: hdr.map(x => x.toString(16).padStart(2, '0')).join(' '), strictSync: rnd() < 0.3, headerPos: end ? 'end' : 'start', discardEnabled: !!D, discardCount: D, discardPos: rnd() < 0.5 ? 'before' : 'after'}, ho = (end ? FL - h : 0) + (D && S.discardPos === 'before' ? D : 0);
  const parts = [], truth = new Set(); for (let f = 0; f < 200; f++) { const fr = Uint8Array.from({length: W}, () => rnd() * 256 | 0); hdr.forEach((x, k) => { fr[ho + k] = x; }); let ok = true; if (!clean) { const q = rnd(); if (q < 0.08) fr[ho + (rnd() * h | 0)] ^= 1 << (rnd() * 8 | 0); else if (q < 0.12) { for (let k = 0; k < W; k++) fr[k] = rnd() * 256 | 0; ok = false; } else if (q < 0.14) { parts.push(...fr.subarray(0, rnd() * W | 0)); continue; } else if (q < 0.16) parts.push(...Array.from({length: rnd() * 60 | 0}, () => rnd() * 256 | 0)); } if (ok) truth.add(parts.length); parts.push(...fr); }
  const data = Uint8Array.from(parts), run = (T, cs) => { const at = [], full = []; let sk = 0; const sc = T.createScanner(S, (F, o) => { at.push(o); full.push(Buffer.from(F).toString('hex')); }, n => { sk += n; }); for (let o = 0; o < data.length; o += cs) sc.push(data.subarray(o, o + cs), o + cs >= data.length); return {at, full: full.join(), sk}; };
  const n1 = run(B, data.length), n2 = run(B, 1 + (rnd() * 3 * W | 0)), n3 = run(B, 1 + (rnd() * 20 | 0)), o1 = run(A, data.length);
  if (n1.full !== n2.full || n1.full !== n3.full || n1.sk !== n2.sk || n1.sk !== n3.sk) { b2++; if (b2 < 3) console.log('PARÇA FARKI', trial, JSON.stringify(S), n1.at.length, n2.at.length, n3.at.length); }
  if (n1.sk + n1.at.length * W !== data.length) { b2++; console.log('bayt muhasebesi', trial, n1.sk + n1.at.length * W, data.length); }
  if (clean && n1.full !== o1.full) { b2++; console.log('temiz kayıt farkı', trial); }
  const L = r => { const s = new Set(r.at); return [[...truth].filter(o => !s.has(o)).length, r.at.filter(o => !truth.has(o)).length]; }, a = L(n1), c = L(o1); lossN += a[0]; junkN += a[1]; lossO += c[0]; junkO += c[1]; good += truth.size;
}
console.log(`başlık onarımı: ${good} sağlam çerçevede kayıp ${lossO} → ${lossN}, çöp çerçeve ${junkO} → ${junkN}`); if (lossN > lossO * 0.35 || junkN > junkO) b2++;
if (bad || b2) process.exit(1); console.log('OK');
