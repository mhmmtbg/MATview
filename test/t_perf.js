// Hız eşiği testi — binary çözüm + .mat yazma, yeni çekirdek eski (2.86, git 98e2a69) çekirdekten yavaş olmamalı (yalnız sentetik veri)
// Aynı süreçte, aynı veriyle sırayla koşturulur (makineden bağımsız oran): yeni ≤ 1.10 × eski + 0,25 sn.
// Veri: ~250 MB, video alanı olmayan sentetik kayıt (/tmp/_mv_perf). Ortam değişkeni PERF_FRAMES ile büyütülebilir.
const fs = require('fs'), cp = require('child_process'), path = require('path');
const ROOT = path.join(__dirname, '..'), D = '/tmp/_mv_perf/';
function loadCore(html) { delete globalThis.TP; new Function(/<script id="tp-core">([\s\S]*?)<\/script>/.exec(html)[1])(); const T = globalThis.TP; delete globalThis.TP; return T; }
const NEW = loadCore(fs.readFileSync(path.join(ROOT, 'src/tlm/telemetri.html'), 'utf8'));
const FR = +process.env.PERF_FRAMES || 20000;
if (!fs.existsSync(D + 'kayit.bin') || +fs.readFileSync(D + 'n', 'utf8').trim() !== FR) {
  fs.mkdirSync(D, { recursive: true });
  const S = NEW.buildSamples().settings; S.frameTypes.forEach(ft => { ft.templateRows = ft.templateRows.filter((r, i) => !i || !/video/i.test(r[3] || '')); });
  fs.writeFileSync(D + 's.json', JSON.stringify({ settings: S }));
  cp.execFileSync('node', [path.join(__dirname, 'make_tlm.js'), D, D + 's.json', String(FR)], { stdio: 'ignore' });
  fs.writeFileSync(D + 'n', String(FR));
}
const S0 = (o => o.settings || o)(JSON.parse(fs.readFileSync(D + 's.json', 'utf8')));
const BIN = fs.readFileSync(D + 'kayit.bin');
async function once(T) {
  const S = Object.assign(JSON.parse(JSON.stringify(S0)), { matEnabled: true, singleMat: true }), sink = new T.MemSink();
  const t0 = process.hrtime.bigint();
  await T.runJobs({ settings: S, files: [new File([BIN], 'kayit.bin')], sink, folderName: 'x', mode: 'concat' }, () => {});
  const ms = Number(process.hrtime.bigint() - t0) / 1e6, bytes = Object.values(sink.out).reduce((a, b) => a + b.length, 0);
  return { ms, bytes };
}
(async () => {
  let old = null; try { old = loadCore(cp.execFileSync('git', ['-C', ROOT, 'show', '98e2a69:src/tlm/telemetri.html'], { maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).toString()); } catch (_) {}
  const mb = BIN.length / 1048576; console.log('veri', mb.toFixed(0), 'MB,', FR, 'çerçeve');
  const tn = [], to = [];
  for (let k = 0; k < 5; k++) { if (global.gc) global.gc(); if (old) to.push((await once(old)).ms); if (global.gc) global.gc(); const r = await once(NEW); tn.push(r.ms); if (k === 0) console.log("çıktı", (r.bytes / 1048576).toFixed(0), "MB"); }
  const bn = Math.min(...tn); console.log('yeni:', tn.map(x => (x / 1000).toFixed(2)).join(' / '), 's · en iyi', (bn / 1000).toFixed(2), 's ·', (mb / bn * 1000).toFixed(0), 'MB/s');
  if (!old) { console.log('(git geçmişi yok: eski çekirdekle karşılaştırma atlandı)'); console.log('OK'); return; }
  const bo = Math.min(...to); console.log('2.86:', to.map(x => (x / 1000).toFixed(2)).join(' / '), 's · en iyi', (bo / 1000).toFixed(2), 's · oran', (bn / bo).toFixed(2));
  if (bn > 1.10 * bo + 250) { console.log('HATA: yeni çekirdek eskisinden yavaş'); process.exit(1); }
  console.log('OK');
})().catch(e => { console.error(e); process.exit(1); });
