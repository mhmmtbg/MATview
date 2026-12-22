// Altın çıktı (golden) regresyon testi — binary çözüm → .mat / CSV / MATView oturumu (yalnız sentetik veri)
// Her varyantın tüm çıktı dosyalarının ve oturum sütunlarının SHA-1 özetleri test/golden_tlm.json'daki tabanla karşılaştırılır.
// Çözümü değiştirmesi BEKLENEN bir değişiklikten sonra taban bilinçli olarak yenilenir:  node test/t_golden.js --update
// Ayrıca git geçmişinde 2.86 çekirdeği varsa (98e2a69) aynı veri onunla da çözülüp .mat içerikleri birebir karşılaştırılır.
const fs = require('fs'), cp = require('child_process'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), D = '/tmp/_mv_gold/', GOLD = path.join(__dirname, 'golden_tlm.json');
const UPDATE = process.argv.includes('--update');
function loadCore(html) { delete globalThis.TP; new Function(/<script id="tp-core">([\s\S]*?)<\/script>/.exec(html)[1])(); const T = globalThis.TP; delete globalThis.TP; return T; }
const TP = loadCore(fs.readFileSync(path.join(ROOT, 'src/tlm/telemetri.html'), 'utf8'));
// veri: örnek ayarların video alanı OLMAYAN hâli (kamera akışı ffmpeg ile üretildiği için ffmpeg sürümüne göre bayt bayt değişir;
// tabanın her makinede aynı olması için video yok — video çözümü t_vid / pw_vidmat ile ayrıca sınanır)
if (!fs.existsSync(D + 'kayit.bin') || !fs.existsSync(D + 's.json')) {
  fs.mkdirSync(D, { recursive: true });
  const S = TP.buildSamples().settings; S.frameTypes.forEach(ft => { ft.templateRows = ft.templateRows.filter((r, i) => !i || !/video/i.test(r[3] || '')); });
  fs.writeFileSync(D + 's.json', JSON.stringify({ settings: S }));
  cp.execFileSync('node', [path.join(__dirname, 'make_tlm.js'), D, D + 's.json', '1500'], { stdio: 'ignore' });
}
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('  HATA:', m); } else console.log('  ✓', m); };
const sha = u8 => crypto.createHash('sha1').update(u8).digest('hex').slice(0, 16);
// .mat başlığındaki "Created on: <tarih>" metni (ilk 116 bayt) özetten çıkarılır
const norm = (name, u8) => { u8 = new Uint8Array(u8.buffer ? u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) : u8); if (/\.mat$/i.test(name) && u8.length > 128) u8.fill(32, 0, 116); return u8; };
const S0 = JSON.parse(fs.readFileSync(D + 's.json', 'utf8')).settings;
const BIN = fs.readFileSync(D + 'kayit.bin');
const csvOf = rows => rows.map(r => r.map(c => /[",\n]/.test(String(c)) ? '"' + String(c).replace(/"/g, '""') + '"' : c).join(',')).join('\n') + '\n';
// kullanıcı şablonu gibi: Excel düzeninde araya ek sütunlar (Ref Min / Ref Max / açıklama / tanınmayan not) — çözüm değişmemeli
function extraCols(T, S, refs) {
  S.frameTypes.forEach(ft => {
    const ext = ft.templateRows.map(r => [0, 11, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => r[i] == null ? '' : r[i]));
    ext.forEach((r, i) => { const add = i === 0 ? ['Kendi notum', 'Ref Min', 'Ref Max', 'Bit Anlamları'] : ['n' + i, refs && i % 3 === 0 ? '-1e12' : '', refs && i % 3 === 0 ? '1e12' : '', i % 4 ? '' : '0: a\n1: b'];
      r.splice(2, 0, add[0]); r.splice(5, 0, add[1]); r.splice(9, 0, add[2]); r.push(add[3]); });
    ft.templateRows = T.readTemplateFile('t.csv', Buffer.from(csvOf(ext)));
  });
}
function split(buf, cuts) { const out = []; let a = 0; cuts.concat([buf.length]).forEach((e, i) => { out.push(new File([buf.subarray(a, e)], 'kayit_' + (i + 1) + '.bin')); a = e; }); return out; }
const VARIANTS = {
  tam:      { o: { matEnabled: true, csvEnabled: true, singleMat: true } },
  tekmat:   { o: { matEnabled: false, singleMat: true } },
  secim:    { o: { matEnabled: true, singleMat: true }, sel: true },
  parcali:  { o: { matEnabled: true, singleMat: true }, files: () => split(BIN, [Math.floor(BIN.length / 3) + 7, Math.floor(BIN.length * 0.7) + 1]) },
  eksutun:  { o: { matEnabled: true, singleMat: true }, tpl: false },          // ek sütunlar, referans yok → 'tam' ile aynı .mat'ler beklenir
  referans: { o: { matEnabled: true, singleMat: true }, tpl: true },           // referans aralıklı: _ref / _aralikDisi alanları
  kucukparca: { o: { matEnabled: true, csvEnabled: true, singleMat: true }, rc: 65537 },   // okuma parçası küçük: parça sınırı / köprü yolu → 'tam' ile aynı
  parcali_kucuk: { o: { matEnabled: true, singleMat: true }, rc: 4099, files: () => split(BIN, [Math.floor(BIN.length / 3) + 7, Math.floor(BIN.length * 0.7) + 1]) },
  oturum:   { collect: true }                                                  // Çöz ve MATView'de aç: oturum sütunları + oturumdan tek .mat
};
async function decode(T, name, V) {
  const S = Object.assign(JSON.parse(JSON.stringify(S0)), V.o || {});
  if (V.tpl !== undefined) extraCols(T, S, V.tpl);
  if (V.sel) S.labelFilter = { enabled: true, labels: ['OBC', 'EPS'], params: { OBC: ['temp', 'mode'], EPS: ['vbat'] } };
  const files = V.files ? V.files() : [new File([BIN], 'kayit.bin')], out = {};
  if (V.collect) {
    let done = null; const host = T.createHost(m => { if (m.t === 'done' || m.t === 'error') done = m; });
    await host({ cmd: 'start', settings: S, files, folderName: 'x', mode: 'concat', collect: true });
    while (!done) await new Promise(r => setTimeout(r, 10));
    if (done.t === 'error') throw new Error(done.message);
    const ss = done.sessions[0];
    for (let u = 0; u < ss.units.length; u++) for (let c = 0; c < ss.units[u].cols.length; c++) {
      const col = ss.units[u].cols[c]; if (col.kind === 'bytes') continue;
      const r = await T.sessionCmd({ cmd: 'col', sid: ss.id, u, c });
      out['col:' + ss.units[u].name + '.' + col.name] = sha(new Uint8Array(r.v.buffer, r.v.byteOffset, r.v.byteLength)) + (r.t ? '/' + sha(new Uint8Array(r.t.buffer, r.t.byteOffset, r.t.byteLength)) : '');
    }
    const m = await T.sessionCmd({ cmd: 'mat', sid: ss.id, rq: 'g' });
    out['oturum_tum.mat'] = sha(norm('x.mat', new Uint8Array(await m.blob.arrayBuffer())));
    await T.sessionCmd({ cmd: 'sclose', sid: ss.id });
    return out;
  }
  const sink = new T.MemSink();
  await T.runJobs({ settings: S, files, sink, folderName: 'x', mode: 'concat', readChunk: V.rc }, m => { if (m.t === 'error') throw new Error(m.message); });
  for (const f of Object.keys(sink.out).sort()) out[f] = sha(norm(f, sink.out[f]));
  return out;
}
(async () => {
  const gold = fs.existsSync(GOLD) ? JSON.parse(fs.readFileSync(GOLD, 'utf8')) : {}, now = {};
  for (const [name, V] of Object.entries(VARIANTS)) {
    const t0 = Date.now(); now[name] = await decode(TP, name, V);
    const n = Object.keys(now[name]).length; console.log(name + ':', n, 'çıktı', (Date.now() - t0) + ' ms');
    if (!UPDATE) {
      const g = gold[name]; if (!g) { ok(false, name + ': tabanda yok (node test/t_golden.js --update)'); continue; }
      const diff = Object.keys(Object.assign({}, g, now[name])).filter(k => g[k] !== now[name][k]);
      ok(!diff.length, name + ': ' + n + ' çıktı tabanla aynı' + (diff.length ? ' — farklı: ' + diff.slice(0, 8).join(', ') + (diff.length > 8 ? ' …' : '') : ''));
    }
  }
  // tutarlılık: ek (tanınmayan / referanssız) sütunlu şablon, düz şablonla aynı .mat dosyalarını üretir
  const same = Object.keys(now.tam).filter(f => /\.mat$/.test(f)).every(f => now.eksutun[f] === now.tam[f]);
  ok(same, 'ek sütunlu şablon (referanssız) → .mat çıktıları düz şablonla birebir aynı');
  ok(JSON.stringify(now.kucukparca) === JSON.stringify(now.tam), 'küçük okuma parçalarıyla (64 KB+1) çıktılar tam okumayla birebir aynı');
  ok(JSON.stringify(now.parcali_kucuk) === JSON.stringify(now.parcali), 'parçalı kayıt + 4 KB okuma parçası → parçalı çözümle birebir aynı');
  // determinizm: aynı çözüm iki kez aynı özetleri verir
  const again = await decode(TP, 'tam', VARIANTS.tam);
  ok(JSON.stringify(again) === JSON.stringify(now.tam), 'aynı çözüm iki kez birebir aynı (belirlenimci)');
  // 2.86 çekirdeğiyle çapraz karşılaştırma (git geçmişi varsa)
  let old = null; try { old = cp.execFileSync('git', ['-C', ROOT, 'show', '98e2a69:src/tlm/telemetri.html'], { maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (_) {}
  if (old) {
    const O = loadCore(old);
    for (const name of ['tam', 'parcali', 'secim']) {
      const o = await decode(O, name, VARIANTS[name]), keys = Object.keys(o).filter(f => /\.(mat|csv)$/.test(f));
      const diff = keys.filter(f => o[f] !== now[name][f]);
      ok(keys.length && !diff.length, name + ': 2.86 çekirdeğiyle ' + keys.length + ' .mat/.csv birebir aynı' + (diff.length ? ' — farklı: ' + diff.join(', ') : ''));
    }
  } else console.log('  (git geçmişi yok: 2.86 çapraz karşılaştırması atlandı)');
  if (UPDATE) { fs.writeFileSync(GOLD, JSON.stringify(now, null, 1) + '\n'); console.log('taban yazıldı:', GOLD); }
  if (bad) { console.log('BAŞARISIZ', bad); process.exit(1); }
  console.log('OK');
})().catch(e => { console.error(e); process.exit(1); });
