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
  const hdrB = Array.from({length: h}, () => rnd() * 256 | 0), S = {cols: C, rows: R, header: hdrB.map(x => x.toString(16).padStart(2, '0')).join(' '), strictSync: strict, headerPos: 'start'};
  if (rnd() < 0.3) { S.discardEnabled = true; S.discardCount = 1 + (rnd() * 4 | 0); S.discardPos = rnd() < 0.5 ? 'after' : 'before'; }
  const parts = []; const N = 50 + (rnd() * 300 | 0);
  for (let f = 0; f < N; f++) { if (rnd() < 0.1) parts.push(...Array.from({length: rnd() * 40 | 0}, () => rnd() * 256 | 0)); const fr = Array.from({length: FL + (S.discardEnabled ? S.discardCount : 0)}, () => rnd() * 256 | 0); for (let k = 0; k < h; k++) fr[k] = hdrB[k]; if (rnd() < 0.05) fr.length = rnd() * fr.length | 0; parts.push(...fr); }
  const data = Uint8Array.from(parts);
  const run = (T) => { const out = []; let sk = []; const sc = T.createScanner(S, (F, o) => out.push(o + ':' + Buffer.from(F).toString('hex')), (n, at, k) => sk.push(n + '@' + at + k)); let o = 0; const cs = 1 + (rnd() * 3 * FL | 0); while (o < data.length) { const e = Math.min(data.length, o + (rnd() < 0.5 ? cs : 1 + (rnd() * 5 * FL | 0))); sc.push(data.slice(o, e), e >= data.length); o = e; } return out.join('|') + '#' + sk.reduce((s, x) => s + parseInt(x), 0); };
  const s0 = seed; const a = run(A); seed = s0; const b = run(B); tot++;
  if (a !== b) { bad++; if (bad < 3) console.log('FARK', trial, JSON.stringify(S), a.length, b.length); }
}
console.log('denemeler', tot, 'fark', bad); if (bad) process.exit(1); console.log('OK');
