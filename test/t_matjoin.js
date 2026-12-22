// Bölünmüş <ad>_p1, <ad>_p2 … değişkenleri .mat açılırken tek kanal olur (yalnız sentetik veri). Çözücü sınırı küçültülerek (TP.MAT_VAR_MAX)
// bölünmüş dosya üretilir; açılınca kanal adları, değerleri ve zamanları bölünmemiş dosyanınkiyle aynı olmalı. Benzer adlı kullanıcı değişkenleri birleşmez.
const fs = require('fs'), path = require('path'), cp = require('child_process');
if (!fs.existsSync('/tmp/_mv_join/s.json')) cp.execFileSync('node', [path.join(__dirname, 't_matsplit.js')], {stdio: 'ignore', env: {...process.env, MV_SPLIT_DIR: '/tmp/_mv_join/'}});
const TP = require('./tlm_core.js')(), src = fs.readFileSync(path.join(__dirname, '../src/mat.js'), 'utf8').replace(/if \(typeof module.*\n/, '');
const MAT = new Function(src + ';return MAT;')();
const file = b => new File([b], 'k.mat', {lastModified: 5});
let bad = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) bad++; };
const same = (x, v) => x.length === v.length && x.every((q, i) => q === v[i] || (q !== q && v[i] !== v[i]));
(async () => {
  const S0 = JSON.parse(fs.readFileSync('/tmp/_mv_join/s.json')).settings, BIN = fs.readFileSync('/tmp/_mv_join/kayit.bin');
  const run = async max => { const k = TP.MAT_VAR_MAX; TP.MAT_VAR_MAX = max; const sink = new TP.MemSink();
    try { await TP.runJobs({settings: Object.assign(JSON.parse(JSON.stringify(S0)), {matEnabled: true, singleMat: true}), files: [new File([BIN], 'k.bin')], sink, folderName: 'x', mode: 'concat'}, () => {}); } finally { TP.MAT_VAR_MAX = k; } return sink.out; };
  const A = await run(0x7FFFFFF0), B = await run(40000);
  for (const lazy of [false, true]) for (const f of ['OBC.mat', 'k_tum.mat']) {
    MAT.lazyMin = lazy ? 0 : 1.5e9; MAT.idxCache = lazy; MAT.splitMin = 32768;
    const a = await MAT.open(file(A[f])), b = await MAT.open(file(B[f])), b2 = lazy ? await MAT.open(file(B[f])) : b;
    ok(b.joined > 0 && !b.vars.some(v => /_p\d+$/.test(v.name)), f + (lazy ? ' (parça parça)' : '') + ': ' + b.joined + ' değişken birleşti, _pN kalmadı');
    ok(b2.vars.length === b.vars.length, '  dizin önbelleğinden de aynı');
    let n = 0, all = true;
    for (const v of b.vars.filter(x => x.parts)) { const w = a.vars.find(x => x.name === v.name || x.name.replace('.', '_') === v.name), d = await MAT.load(b, v); 
      if (w) { n++; if (!same(d, await MAT.load(a, w))) { all = false; console.log('   fark', v.name); } } }
    ok(all && n > 0, '  ' + n + ' birleşik değişken bölünmemişle birebir aynı');
    const tr = await MAT.readAll(b), v0 = b.vars.find(x => x.parts); const t0 = tr.find(t => t.name === v0.name);
    ok(t0 && t0.re.length === v0.count && !tr.some(t => /_p\d+$/.test(t.name)), '  load() ağacında da birleşik');
  }
  // sınıra dayanmamış benzer adlar: birleşmez
  MAT.splitMin = 0x7FFFFFF0 - (1 << 20); MAT.lazyMin = 1.5e9;
  const c = await MAT.open(file(B['OBC.mat'])); ok(!c.joined && c.vars.some(v => /_p1$/.test(v.name)), 'küçük "x_p1 / x_p2" kullanıcı değişkenleri birleşmez');
  if (bad) { console.log('BAŞARISIZ', bad); process.exit(1); } console.log('OK');
})().catch(e => { console.error(e); process.exit(1); });
