// Bozuk sayaç: tek çerçevede bozulan sayaç değeri zaman eksenini kaydırmamalı (sentetik kayıt: test/make_tlm.js)
const fs = require('fs'), cp = require('child_process'), path = require('path');
const TP = require('./tlm_core.js')(); const D = '/tmp/_mv_tlm/';
if (!fs.existsSync(D + 'kayit.bin')) cp.execFileSync('node', [path.join(__dirname, 'make_tlm.js'), D]);
const S = JSON.parse(fs.readFileSync(D + 'ayarlar.json', 'utf8')).settings;
async function rowT(b) {
  let done = null; const rep = new Map();
  const host = TP.createHost(m => { if (m.t === 'done' || m.t === 'error') done = m; if (m.t === 'reply') rep.get(m.rq)(m); });
  await host({ cmd: 'start', settings: S, files: [new File([b], 'k.bin')], folderName: 'x', mode: 'concat', collect: true });
  const ss = done.sessions[0], req = (cmd, o) => new Promise(res => { const id = Math.random(); rep.set(id, res); host(Object.assign({ rq: id, cmd }, o)); });
  const t = (await req('rowt', { sid: ss.id, u: ss.units.findIndex(u => u.name === 'OBC') })).r.v, j = [];
  for (let i = 1; i < t.length; i++) if (t[i] - t[i - 1] !== 1) j.push([i, t[i] - t[i - 1]]);
  return j;
}
// iki kip: yeni (cntCleanMap, varsayılan) ve eski (cntClean; Ayarlar › Uzun bozuk / donmuş kesimlere dayanıklı ayıklama kapalı)
const ORIG = TP.cntGlitchFix; let ROBUST = true;
TP.cntGlitchFix = (cv, o, M, g, abs) => ORIG(cv, o, M, g, abs, ROBUST);
async function main() {
  S.cntRobust = ROBUST; console.log('--- ' + (ROBUST ? 'yeni ayıklama (varsayılan)' : 'eski ayıklama'));
  const b0 = fs.readFileSync(D + 'kayit.bin'), b = Buffer.from(b0);
  let o = 0; for (let k = 0; k < 300; k++) { o += 12800; if (!(b[o] === 0xC3 && b[o + 1] === 0x5A)) o = b.indexOf(Buffer.from([0xC3, 0x5A]), o - 20); }
  b[o + 159] ^= 0x5A; b[o + 160] ^= 0x3C;
  // v2.54: tek bit hataları (küçük sıçrayıp geri dönme: ±1, ±2, ±4, ±64 …) — önceden "kayıp çerçeve" sayılıp zamana sahte boşluk ekleniyordu
  const at = k0 => { let q = 0; for (let k = 0; k < k0; k++) { q += 12800; if (!(b[q] === 0xC3 && b[q + 1] === 0x5A)) q = b.indexOf(Buffer.from([0xC3, 0x5A]), q - 20); } return q; };
  [[420, 159, 0x04], [500, 160, 0x04], [610, 159, 0x40], [700, 160, 0x02], [820, 159, 0x01], [905, 160, 0x10]].forEach(([k, byte, x]) => { b[at(k) + byte] ^= x; });
  const ref = await rowT(b0), bad = await rowT(b);
  console.log('özgün sıçramalar', JSON.stringify(ref), '· bozuk sayaçla', JSON.stringify(bad));
  if (JSON.stringify(ref) !== JSON.stringify(bad)) { console.log('HATA: bozuk sayaç zaman eksenini değiştirdi'); process.exit(1); }
  // düzeltme kapalıyken eski davranış (bit hataları kayıp sayılır) — karşılaştırma için
  S.cntGlitchFix = false; const off = await rowT(b); S.cntGlitchFix = true;
  console.log('düzeltme kapalı:', JSON.stringify(off)); if (JSON.stringify(off) === JSON.stringify(ref)) { console.log('HATA: test bit hatası üretmedi'); process.exit(1); }
  // birim testi: gerçek kayıp, taşma, tekrar korunur; tek bit hataları kaldırılır
  const cv = [], M = 65536; let c = 65500; for (let k = 0; k < 400; k++) { cv.push(c % M); c += (k === 100 ? 6 : 1); }   // 100'de 5 kayıp, 36'da taşma
  const g = cv.slice(); g[150] ^= 4; g[200] ^= 512; g[250] ^= 0x8000; g[300] = g[299];   // bit hataları + bir tekrar
  const oldT = []; let tf = 0, prev = g[0]; for (let k = 0; k < g.length; k++) { if (k) { let d = (((g[k] - prev) % M) + M) % M; if (d > M / 2) d -= M; tf += d === 0 ? 0 : d > 1 && d - 1 <= 1000 ? d : 1; prev = g[k]; } oldT.push(tf); }
  const fx = TP.cntGlitchFix(g, oldT, M, 1000), nt = oldT.map(fx.map);
  console.log('birim testi:', fx.glitch, 'bozuk ·', fx.lost, 'kayıp · son', nt[nt.length - 1], nt[101] - nt[100], nt[300] - nt[299], nt[150] - nt[149], nt[151] - nt[150]);
  if (fx.glitch !== 4 || fx.lost !== 5 || nt[399] !== 399 + 5 || nt[101] - nt[100] !== 6 || nt[302] - nt[301] !== 1) { console.log('HATA: sayaç düzeltmesi'); process.exit(1); }   // tekrar çerçevesi eski zamanla eşlenir (değer tabanlı eşleme), sonrası doğru
  // v2.55: sonraki çerçevelerle doğrulanan uzun kesinti (> en büyük boşluk) gerçek kayıptır; mutlak zaman = sayaç × periyot
  { const cv2 = []; let c2 = 70000; for (let k = 0; k < 300; k++) { cv2.push(c2 % M); c2 += (k === 99 ? 5001 : 1); }   // 100'de 5000 çerçevelik kesinti
    cv2[200] ^= 1 << 13;   // bit hatası (+8192 sıçrayıp geri dönme)
    const o2 = cv2.map((_, k) => k); const f2 = TP.cntGlitchFix(cv2, o2, M, 1000, false), f3 = TP.cntGlitchFix(cv2, o2, M, 1000, true);
    const n2 = o2.map(f2.map), n3 = o2.map(f3.map);
    console.log('uzun kesinti:', n2[100] - n2[99], 'son', n2[299], '· mutlak ilk', n3[0], 'son', n3[299], '·', f2.longGaps, 'uzun,', f2.glitch, 'bozuk');
    if (n2[100] - n2[99] !== 5001 || n2[299] !== 299 + 5000 || f2.glitch !== 1 || f2.longGaps !== 1 || n3[0] !== 70000 % M || n3[299] - n3[0] !== n2[299]) { console.log('HATA: uzun kesinti / mutlak zaman'); process.exit(1); } }
  // v2.56: sık kayıplı kayıt — uzun kesintiden hemen sonra yeni kayıplar gelse de (doğrulama çerçevesi azken) zaman = sayaç farkı
  { const M4 = 2 ** 32, cv4 = []; let c4 = 1000; for (let k = 0; k < 2000; k++) { cv4.push(c4 % M4); c4 += (k % 2 ? 2 : 1) + (k === 500 ? 40000 : 0) + (k === 1200 ? 9000 : 0); }
    cv4[800] ^= 1 << 15; cv4[1500] ^= 1 << 13; cv4[300] ^= 1 << 2; cv4[1700] ^= 1 << 22;   // bit hataları (dönüyor)
    const o4 = cv4.map((_, k) => k), f4 = TP.cntGlitchFix(cv4, o4, M4, 1000, false), n4 = o4.map(f4.map);
    const want = (cv4[1999] - cv4[0]), got = n4[1999] - n4[0];
    console.log('sık kayıp:', got, 'beklenen', want, '·', f4.glitch, 'bozuk');
    const gl = new Set([300, 800, 1500, 1700]); let fe = 0; for (let k = 0; k < 2000; k++) if (!gl.has(k) && n4[k] - n4[0] !== cv4[k] - cv4[0]) fe++;
    if (got !== want || f4.glitch < 4 || f4.glitch > 8 || fe > 4) { console.log('HATA: sık kayıplı kayıtta zaman sayaç farkından sapıyor'); process.exit(1); } }
  // v2.57: "dikkate alınmayacak sütunlar" dosya için açık ama kayıt atılmış sütunlarla yazılmış (ya da tersi): header aralığından
  // gerçek çerçeve uzunluğu bulunur, uyan ayar kullanılır (aksi hâlde çerçeveler kayar, her şey anlamsız çıkar)
  { const S5 = Object.assign({}, S, { colDrop: { enabled: true, total: S.cols + 3, list: '2-4', file: true, sim: false, live: true, rec: true } });
    const r1 = await TP.checkFrameLen(S5, new File([b0], 'k.bin'), 'file');
    const S6 = Object.assign({}, S5, { colDrop: Object.assign({}, S5.colDrop, { file: false }) }), r2 = await TP.checkFrameLen(S6, new File([b0], 'k.bin'), 'file');
    console.log('çerçeve uzunluğu denetimi:', r1.S.colDrop.file, '·', r2.S === S6);
    if (r1.S.colDrop.file !== false || !r1.msg || r2.S !== S6) { console.log('HATA: çerçeve uzunluğu denetimi'); process.exit(1); } }
  // v2.58: gerçek kayıtlarda görülen bozulmalar (sentetik): bir bit uzun süre yarı yarıya düşük, art arda bit hataları,
  // sayacın kısa süre anlamsız artıp eski diziye dönmesi, gerçek kesinti — zaman = doğru sayaç farkı
  { const M5 = 2 ** 32, tru = []; let c5 = 500000, sd = 7; const rnd = () => (sd = (sd * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let k = 0; k < 30000; k++) { tru.push(c5); c5 += 1 + (k === 20000 ? 1200 : 0) + (k > 25000 && rnd() < 0.05 ? Math.floor(rnd() * 6) : 0); }
    const cv5 = tru.slice(), bad = new Set();
    for (let k = 5000; k < 5400; k++) if (rnd() < 0.5) { cv5[k] -= 8192; bad.add(k); }   // 13. bit yarı yarıya düşük
    for (let k = 9000; k < 9300; k++) if (rnd() < 0.4) { cv5[k] -= 256; bad.add(k); }
    for (let k = 12000; k < 12120; k++) { cv5[k] = tru[12000] + (k - 12000) * 9; bad.add(k); }   // anlamsız artış, sonra eski diziye dönüş
    for (let k = 100; k < 29900; k += 97) { cv5[k] ^= 1 << (3 + (k % 20)); cv5[k + 1] ^= 1 << (3 + (k % 20)); bad.add(k); bad.add(k + 1); }   // art arda bit hataları
    const o5 = cv5.map((_, k) => k), f5 = TP.cntGlitchFix(cv5, o5, M5, 1000, true), n5 = o5.map(f5.map);
    let e5 = 0, w5 = 0; for (let k = 0; k < 30000; k++) if (!bad.has(k)) { const e = Math.abs(n5[k] - tru[k]); if (e > 0) e5++; if (e > w5) w5 = e; }
    console.log('gerçekçi bozulma:', n5[29999] - n5[0], 'beklenen', tru[29999] - tru[0], '· sağlam çerçevede hata', e5, 'en çok', w5, '·', f5.glitch, 'bozuk');
    if (n5[29999] - n5[0] !== tru[29999] - tru[0] || w5 > 3 || e5 > 50) { console.log('HATA: gerçekçi bozulmada zaman sayaç farkından sapıyor'); process.exit(1); } }
  // v2.69 (yalnız yeni ayıklama): gerçek kayıt düzeni — 165 s karışık bozuk blok (bit 15 / 14 / 11 ve +~20000 düzeyi),
  // ardından 120 s donmuş sayaç ve 115 s kayıp, daha sonra kısa bozuk kümeler. Bit 11 (+2048) hattı "kayıp" sayılıp kalıcı
  // 20,48 s kayma bırakıyordu (kullanıcı: 420 s yerine 440 s).
  if (ROBUST) { let sd6 = 1; const r6 = () => (sd6 = (sd6 * 16807) % 2147483647) / 2147483647; let w6 = 0;
    for (const sdv of [7919, 15838, 23757, 31676]) { sd6 = sdv; const cv6 = [], tr6 = [];
      for (let k = 0; k < 260000; k++) { const tru = 494000 + k; let c = tru;
        if (k >= 55000 && k < 71500) { const q = r6(); if (q < 0.35) c = tru ^ (1 << 15); else if (q < 0.5) c = tru ^ (1 << 14); else if (q < 0.6) c = tru ^ (1 << 11); else if (q < 0.7) c = tru + 20000 + (k % 500); }
        else if (k >= 71500 && k < 83500) c = 564000; else if (k >= 83500 && k < 95000) continue;
        else if ((k >= 189000 && k < 190500) || (k >= 222000 && k < 223000)) { if (r6() < 0.6) c = tru ^ (1 << (r6() < 0.5 ? 15 : 11)); }
        cv6.push(c); tr6.push(tru); }
      const o6 = cv6.map((_, k) => k), f6 = TP.cntGlitchFix(cv6, o6, 2 ** 32, 1000, false), n6 = o6.map(f6.map);
      for (let i = 0; i < cv6.length; i++) { const kk = tr6[i] - 494000; if (kk < 55000 || kk >= 95000) w6 = Math.max(w6, Math.abs((n6[i] - n6[0]) - (tr6[i] - tr6[0]))); } }
    console.log('karışık bozuk blok + donma + kayıp: blok dışı en büyük hata', w6);
    if (w6 > 0) { console.log('HATA: karışık bozuk blokta kalıcı kayma'); process.exit(1); } }
  console.log('sayaç dayanıklılığı OK (' + (ROBUST ? 'yeni' : 'eski') + ')');
}
(async () => { ROBUST = true; await main(); ROBUST = false; await main(); })().catch(e => { console.error(e); process.exit(1); });
// ana uygulamadaki kopya (store.js) telemetri modülündekiyle aynı olmalı
{ const t = fs.readFileSync(path.join(__dirname, '../src/tlm/telemetri.html'), 'utf8'), s = fs.readFileSync(path.join(__dirname, '../src/store.js'), 'utf8');
  const cut = (x, a, b) => x.slice(x.indexOf(a), x.indexOf(b, x.indexOf(a)));
  const A = cut(t, 'function cntLane(', 'return on;') + cut(t, 'function cntClean(', 'function cntGlitchFix('), B = cut(s, 'function cntLane(', 'return on;') + cut(s, 'function cntClean(', 'function makeTimeMap(');
  if (A.length < 500 || A !== B) { console.log('HATA: store.js sayaç temizleme kopyası telemetri modülünden farklı'); process.exit(1); } }
