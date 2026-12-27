// Referans aralığı (Ref Min / Ref Max): şablon okuma (sütun yeri başlıktan), çözüm sonrası denetim, günlük uyarısı,
// .mat çıktısında <ad>_ref ve <ad>_aralikDisi, MATView oturumunda ref / aralık dışı sayısı; ref girilmeyen parametre değişmez.
const fs = require('fs'), cp = require('child_process'), path = require('path');
const TP = require('./tlm_core.js')();
const src = ['mat.js'].map(f => fs.readFileSync(path.join(__dirname, '../src/', f), 'utf8').replace(/if \(typeof module.*\n/, '')).join('\n');
const MAT = new Function(src + ';return MAT;')();
const D = '/tmp/_mv_tlm/';
if (!fs.existsSync(D + 'kayit.bin')) cp.execFileSync('node', [path.join(__dirname, 'make_tlm.js'), D]);
let bad = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) bad++; };
const memFile = b => ({ size: b.length, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length), slice: (a, e) => ({ arrayBuffer: async () => b.buffer.slice(b.byteOffset + a, b.byteOffset + (e == null ? b.length : e)) }) });
async function readMat(u8) { const m = await MAT.open(memFile(Buffer.from(u8))); const o = {}; for (const v of m.vars) if (v.numeric) o[v.name] = { dims: v.dims, d: await MAT.load(m, v) }; return o; }
(async () => {
  // 1) şablon: ref sütunları ortada ve sonda, farklı yazımlarla
  const csv = 'Birim,Etiket,Index,Ref. Min,Değişken,Tip,Eleman Sayısı,Formül,Byte Endian,Bit Endian,Örnek Sayısı,Undersample Header,isUndersample,referans_max\n' +
              'OBC,,4,-5,temp,int16,1,x/100,,,,,,"12,5"\nOBC,,auto,,mode,uint8,1,,,,,,,\n';
  const rows = TP.readTemplateFile('s.csv', Buffer.from(csv));
  ok(rows[1][2] === 'temp' && rows[1][3] === 'int16' && rows[1][5] === 'x/100' && rows[1][12] === '-5' && rows[1][13] === '12,5', 'ortadaki ref sütunu başlıktan bulundu, diğer sütunlar kaymadı: ' + JSON.stringify(rows[1]));
  ok(rows[2][12] === '' && rows[2][13] === '' && rows[0][12] === 'Ref Min', 'ref boş satır / başlık');
  // açıklama / bit anlamları sütunu: başlıktan bulunur (Türkçe karakterli başlıklar), çok satırlı metin korunur, diğer sütunlar kaymaz
  const csv2 = 'Birim,Bit Anlamları,Index,Değişken,Tip,Referans Üst\nOBC,"0: kapalı\n1: açık",4,mode,uint8,3\nOBC,,5,temp,int16,\n';
  const r2 = TP.readTemplateFile('d.csv', Buffer.from(csv2));
  ok(r2[1][0] === 'OBC' && r2[1][1] === '4' && r2[1][2] === 'mode' && r2[1][3] === 'uint8' && r2[1][14] === '0: kapalı\n1: açık' && r2[1][13] === '3' && r2[0][14] === 'Bit Anlamları', 'açıklama sütunu (başlık "Bit Anlamları", çok satırlı) ve "Referans Üst": ' + JSON.stringify(r2[1]));
  for (const hd of ['Açıklama', 'AÇIKLAMA', 'Description', 'Bit açıklaması', 'Notlar']) { const rr = TP.readTemplateFile('h.csv', Buffer.from('Birim,Index,Değişken,Tip,' + hd + '\nOBC,4,mode,uint8,x\n')); ok(rr[1][14] === 'x' && rr[1][3] === 'uint8', 'başlık tanındı: ' + hd); }
  const xb = TP.writeXlsx(r2, 'Template'), r3 = TP.readTemplateFile('d.xlsx', xb);
  ok(r3[1][14] === '0: kapalı\n1: açık' && r3[1][2] === 'mode' && r3[0][14] === 'Bit Anlamları', 'Excel\'e yaz / geri oku: açıklama korunur');
  const comp = TP.compileTemplate(r2, TP.buildSamples().settings); ok(!comp.errors.length, 'açıklamalı şablon derlenir');
  const old = 'Birim,Index,Değişken,Tip\nOBC,4,mode,uint8\n', r0 = TP.readTemplateFile('o.csv', Buffer.from(old));
  ok(r0[1][2] === 'mode' && r0[1][12] === '' && r0[1][13] === '', 'ref sütunsuz eski şablon aynen okunur');
  // 2) çözüm: önce ref'siz değerler, sonra OBC.temp için aralık
  const S0 = (o => o.settings || o)(JSON.parse(fs.readFileSync(D + 'ayarlar.json', 'utf8'))); S0.singleMat = true; S0.matEnabled = true;
  const bin = new File([fs.readFileSync(D + 'kayit.bin')], 'kayit.bin');
  const run = async S => { const sink = new TP.MemSink(), logs = []; const r = await TP.runJobs({ settings: S, files: [bin], sink, folderName: 'x', mode: 'concat' }, m => { if (m.t === 'log') logs.push(...m.lines); }); return { r, sink, logs, tum: await readMat(sink.out['kayit_tum.mat']), obc: await readMat(sink.out['OBC.mat']) }; };
  const A = await run(JSON.parse(JSON.stringify(S0)));
  const temp = Array.from(A.tum['OBC.temp'].d), srt = temp.slice().sort((a, b) => a - b), lo = srt[Math.floor(srt.length * 0.1)], hi = srt[Math.floor(srt.length * 0.85)];
  const exp = []; temp.forEach((v, i) => { if (v < lo || v > hi) exp.push(i + 1); });
  ok(!Object.keys(A.tum).some(k => /_ref$|_aralikDisi$/.test(k)) && !A.logs.some(l => /referans/i.test(l.msg || l)), 'ref yokken çıktı ve günlük eskisi gibi');
  const S1 = JSON.parse(JSON.stringify(S0)), tr = S1.frameTypes[0].templateRows;
  tr[0][12] = 'Ref Min'; tr[0][13] = 'Ref Max';
  const ti = tr.findIndex(r => r[0] === 'OBC' && r[2] === 'temp'); tr[ti][12] = String(lo); tr[ti][13] = String(hi);
  const ui = tr.findIndex(r => r[0] === 'OBC' && r[2] === 'uptime'); tr[ui][12] = '0';   // tek taraflı, hepsi içeride
  const B = await run(S1);
  const lg = B.logs.map(l => typeof l === 'string' ? l : (l.lvl || l.level || '') + ' ' + (l.msg || l.text || JSON.stringify(l)));
  console.log(lg.filter(l => /referans/i.test(l)).join('\n'));
  ok(lg.some(l => /OBC\.temp: \d+ örnek referans aralığı/.test(l) && l.includes(String(exp.length))), 'günlükte OBC.temp uyarısı (' + exp.length + ' örnek)');
  ok(lg.some(l => /2 parametre denetlendi, 1 parametrede/.test(l)), 'özet satırı');
  ok(Array.from(B.tum['OBC.temp'].d).every((v, i) => v === temp[i]), 'veri değişmedi');
  const R = B.tum['OBC.temp_ref'], X = B.tum['OBC.temp_aralikDisi'];
  ok(R && R.d[0] === lo && R.d[1] === hi, 'tek .mat: OBC.temp_ref = [min max]');
  const runs = []; exp.forEach(r => { if (runs.length && runs[runs.length - 1][1] === r - 1) runs[runs.length - 1][1] = r; else runs.push([r, r]); });
  const K = runs.length; console.log('kesim', K, 'örnek', exp.length);
  ok(X && X.dims[0] === K && X.dims[1] === 2 && runs.every((r, i) => X.d[i] === r[0] && X.d[K + i] === r[1]), 'tek .mat: OBC.temp_aralikDisi = K×2 [ilk son] satır kesimleri (1 tabanlı)');
  const M = TP.mergeRuns(Float64Array.from([1, 3, 10, 12]), Float64Array.from([2, 5, 6, 6, 13, 20]));
  ok(Array.from(M).join() === '1,6,10,20', 'kesim birleşimi (çakışan / bitişik): ' + Array.from(M).join());
  ok(B.obc.temp_ref && B.obc.temp_aralikDisi && B.obc.temp_aralikDisi.d.length === 2 * K, 'birim .mat da aynı alanlar');
  ok(B.obc.uptime_ref && isNaN(B.obc.uptime_ref.d[1]) && !B.obc.uptime_aralikDisi, 'tek taraflı ref: üst NaN, aralık dışı yok');
  // 2b) kullanıcı şablonu: sütunlar başlık ADINDAN eşlenir — araya eklenen ek / tanınmayan sütunlar, farklı yazımlı başlıklar ve
  //     karışık sütun sırası çözümü değiştirmez (2.87–2.88'de konumdan kayma oluyordu)
  const csvOf = rows => rows.map(r => r.map(c => /[",\n]/.test(String(c)) ? '"' + String(c).replace(/"/g, '""') + '"' : c).join(',')).join('\n') + '\n';
  for (const VAR of ['mid', 'shuffle']) {
    const S2 = JSON.parse(JSON.stringify(S0));
    S2.frameTypes.forEach(ft => {
      const ext = ft.templateRows.map(r => [0, 11, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => r[i] == null ? '' : r[i]));
      ext.forEach((r, i) => {
        const add = i === 0 ? ['Referans Minimum (Ref Min)', 'Referans Maksimum (Ref Max)', 'Bit Anlamları', 'Kendi notum'] : (i % 3 === 0 ? ['-1e12', '1e12', '0: a\n1: b', 'xx'] : ['', '', '', '']);
        if (VAR === 'mid') { r.splice(2, 0, add[3]); r.splice(5, 0, add[0]); r.splice(9, 0, add[1]); r.push(add[2]); }
        else { const o = [r[3], r[0], add[0], r[4], r[2], r[5], add[2], r[1], r[6], r[7], r[8], add[1], r[9], r[10], r[11], add[3]]; r.length = 0; r.push(...o); }
      });
      ft.templateRows = TP.readTemplateFile('t.csv', Buffer.from(csvOf(ext)));
    });
    ok(TP.lastTemplateInfo.byName && TP.lastTemplateInfo.unknown.includes('Kendi notum'), VAR + ': başlık adıyla eşlendi, tanınmayan sütun bildirildi');
    const C = await run(S2), ka = Object.keys(A.tum).sort(), kc = Object.keys(C.tum).filter(k => !/_ref$|_aralikDisi$/.test(k)).sort();
    const same = ka.length === kc.length && ka.every(k => C.tum[k] && C.tum[k].d.length === A.tum[k].d.length && C.tum[k].d.every((v, i) => v === A.tum[k].d[i] || (v !== v && A.tum[k].d[i] !== A.tum[k].d[i])));
    ok(same, VAR + ': ek sütunlu şablonla çözüm, ek sütunsuz çözümle birebir aynı (' + kc.length + ' / ' + ka.length + ' değişken)');
  }
  // 3) MATView oturumu: sütunlarda ref ve sayı
  let done = null; const host = TP.createHost(m => { if (m.t === 'done' || m.t === 'error') done = m; });
  await host({ cmd: 'start', settings: S1, files: [bin], folderName: 'x', mode: 'concat', collect: true });
  for (let i = 0; i < 400 && !done; i++) await new Promise(r => setTimeout(r, 25));
  const ss = done && done.sessions && done.sessions[0], cols = ss ? ss.units.flatMap(u => u.cols.map(c => [u.name + '.' + c.name, c])) : [];
  const tc = (cols.find(x => x[0] === 'OBC.temp') || [])[1];
  ok(tc && tc.ref[0] === lo && tc.ref[1] === hi && tc.oor === exp.length, 'oturum: OBC.temp ref ve aralık dışı sayısı');
  const uc = (cols.find(x => x[0] === 'OBC.uptime') || [])[1]; ok(uc && uc.ref[0] === 0 && uc.ref[1] === null && uc.oor === 0, 'oturum: tek taraflı ref');
  const mc = (cols.find(x => x[0] === 'OBC.mode') || [])[1]; ok(mc && mc.ref === null && mc.oor === null, 'ref girilmeyen parametre');
  // 4) .mat'e yazma seçeneği: ayar kapalıyken / kayıtta ref: false istenince alanlar yok, veri aynı; denetim kapalıyken günlük sessiz
  const E = await run(Object.assign(JSON.parse(JSON.stringify(S1)), { refMat: false })), F = await run(Object.assign(JSON.parse(JSON.stringify(S1)), { refCheck: false }));
  ok(!Object.keys(E.tum).some(k => /_ref$|_aralikDisi$/.test(k)) && Array.from(E.tum['OBC.temp'].d).every((v, i) => v === temp[i]), 'refMat kapalı: .mat içinde ref alanı yok');
  ok(F.tum['OBC.temp_ref'] && F.tum['OBC.temp_aralikDisi'].dims[0] === K && !F.logs.some(l => /referans aralığı/i.test(l.msg || l.text || l)), 'refCheck kapalı: ref alanları yazılır, uyarı yok');
  for (const [rf, want] of [[false, false], [true, true]]) { const r = await TP.sessionCmd({ cmd: 'mat', sid: ss.id, ref: rf, rq: 1 }), m = await readMat(new Uint8Array(await r.blob.arrayBuffer())); ok(Object.keys(m).some(k => /temp_ref$/.test(k)) === want && Object.keys(m).some(k => /temp_aralikDisi$/.test(k)) === want, 'oturumdan kayıt ref: ' + rf); }
  if (bad) { console.log(bad + ' HATA'); process.exit(1); } console.log('OK');
})().catch(e => { console.error(e); process.exit(1); });
