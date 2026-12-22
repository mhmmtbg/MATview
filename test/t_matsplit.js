// 2 GB MAT v5 değişken sınırını aşan tek sütun: atlanmaz, satırlarından <ad>_p1, <ad>_p2 … parçalarına bölünür (yalnız sentetik veri)
// Sınır testte küçültülür (TP.MAT_VAR_MAX); parçalar alt alta birleşince bölünmemiş çıktıyla birebir aynı olmalı.
const fs = require('fs'), cp = require('child_process'), path = require('path');
const TP = require('./tlm_core.js')();
const src = fs.readFileSync(path.join(__dirname, '../src/mat.js'), 'utf8').replace(/if \(typeof module.*\n/, '');
const MAT = new Function(src + ';return MAT;')();
const D = process.env.MV_SPLIT_DIR || '/tmp/_mv_split/';   // t_matjoin kendi klasörünü verir (paralel koşuda çakışmasın)
let bad = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) bad++; };
const memFile = b => ({ size: b.length, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length), slice: (a, e) => ({ arrayBuffer: async () => b.buffer.slice(b.byteOffset + a, b.byteOffset + (e == null ? b.length : e)) }) });
async function vars(u8) { const m = await MAT.open(memFile(Buffer.from(u8))), o = {}; for (const v of m.vars) if (v.numeric) o[v.name] = await MAT.load(m, v); return o; }
(async () => {
  if (!fs.existsSync(D + 'kayit.bin')) {
    fs.mkdirSync(D, { recursive: true });
    const S = TP.buildSamples().settings; S.frameTypes.forEach(ft => { ft.templateRows = ft.templateRows.filter((r, i) => !i || !/video/i.test(r[3] || '')); });
    fs.writeFileSync(D + 's.json', JSON.stringify({ settings: S }));
    cp.execFileSync('node', [path.join(__dirname, 'make_tlm.js'), D, D + 's.json', '12000'], { stdio: 'ignore' });
  }
  const S0 = JSON.parse(fs.readFileSync(D + 's.json', 'utf8')).settings, BIN = fs.readFileSync(D + 'kayit.bin');
  const run = async max => {
    const keep = TP.MAT_VAR_MAX; TP.MAT_VAR_MAX = max; const logs = [];
    const S = Object.assign(JSON.parse(JSON.stringify(S0)), { matEnabled: true, singleMat: true }), sink = new TP.MemSink();
    try { await TP.runJobs({ settings: S, files: [new File([BIN], 'k.bin')], sink, folderName: 'x', mode: 'concat' }, m => { if (m.t === 'log') logs.push(...m.lines); }); } finally { TP.MAT_VAR_MAX = keep; }
    return { sink, logs };
  };
  const A = await run(0x7FFFFFF0), B = await run(40000);   // 40 KB: >5000 satırlık her f64 sütun bölünür (parça = 4096 satırlık depo parçalarının katı)
  ok(!B.logs.some(l => /yazılamadı/.test(l)), 'hiçbir alan "yazılamadı" diye atlanmadı');
  ok(B.logs.some(l => /satır parçaları/.test(l)), 'günlükte satır parçalarına bölündüğü yazıyor');
  let tot = 0;
  for (const f of Object.keys(A.sink.out).filter(f => /\.mat$/.test(f))) {
    const a = await vars(A.sink.out[f]), b = await vars(B.sink.out[f]);
    let nSplit = 0, allOk = true;
    const same = (x, v) => x.length === v.length && x.every((q, i) => q === v[i] || (q !== q && v[i] !== v[i]));
    const cat = arrs => { const o = new Float64Array(arrs.reduce((s2, x) => s2 + x.length, 0)); let p = 0; for (const x of arrs) { o.set(x, p); p += x.length; } return o; };
    // bir ad için parçaları topla: ad | ad_p1.. (satır) ; sütunlar ad_1.. (her biri satır parçalı olabilir) ; bayt grupları ad_b1..
    const rowsOf = n => { if (b[n]) return [b[n]]; const ps = []; for (let p = 1; b[n + '_p' + p]; p++) ps.push(b[n + '_p' + p]); return ps.length ? [cat(ps)] : null; };
    const gather = n => { let r = rowsOf(n); if (r) return { arr: r[0], split: !b[n] }; const cs = []; for (let j = 1; ; j++) { const q = rowsOf(n + '_' + j) || (b[n + '_b' + j] ? [b[n + '_b' + j]] : null); if (!q) break; cs.push(q[0]); } return cs.length ? { arr: cat(cs), split: true } : null; };
    for (const [k, v] of Object.entries(a)) {
      const g = gather(k) || gather(k.replace('.', '_'));
      if (!g) { allOk = false; console.log('   eksik', f, k); continue; }
      if (g.split) nSplit++;
      if (!same(g.arr, v)) { allOk = false; console.log('   fark', f, k, g.arr.length, v.length); }
    }
    tot += nSplit;
    ok(allOk, f + ': ' + nSplit + ' alan bölündü; parçalar birleşince bölünmemişle birebir aynı');
  }
  ok(tot > 0, 'toplam ' + tot + ' alan bölündü');
  if (bad) { console.log('BAŞARISIZ', bad); process.exit(1); }
  console.log('OK');
})().catch(e => { console.error(e); process.exit(1); });
