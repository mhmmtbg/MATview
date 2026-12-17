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
  ok(X && X.d.length === exp.length && Array.from(X.d).every((v, i) => v === exp[i]), 'tek .mat: OBC.temp_aralikDisi = aralık dışı satırlar (1 tabanlı)');
  ok(B.obc.temp_ref && B.obc.temp_aralikDisi && B.obc.temp_aralikDisi.d.length === exp.length, 'birim .mat da aynı alanlar');
  ok(B.obc.uptime_ref && isNaN(B.obc.uptime_ref.d[1]) && !B.obc.uptime_aralikDisi, 'tek taraflı ref: üst NaN, aralık dışı yok');
  // 3) MATView oturumu: sütunlarda ref ve sayı
  let done = null; const host = TP.createHost(m => { if (m.t === 'done' || m.t === 'error') done = m; });
  await host({ cmd: 'start', settings: S1, files: [bin], folderName: 'x', mode: 'concat', collect: true });
  for (let i = 0; i < 400 && !done; i++) await new Promise(r => setTimeout(r, 25));
  const ss = done && done.sessions && done.sessions[0], cols = ss ? ss.units.flatMap(u => u.cols.map(c => [u.name + '.' + c.name, c])) : [];
  const tc = (cols.find(x => x[0] === 'OBC.temp') || [])[1];
  ok(tc && tc.ref[0] === lo && tc.ref[1] === hi && tc.oor === exp.length, 'oturum: OBC.temp ref ve aralık dışı sayısı');
  const uc = (cols.find(x => x[0] === 'OBC.uptime') || [])[1]; ok(uc && uc.ref[0] === 0 && uc.ref[1] === null && uc.oor === 0, 'oturum: tek taraflı ref');
  const mc = (cols.find(x => x[0] === 'OBC.mode') || [])[1]; ok(mc && mc.ref === null && mc.oor === null, 'ref girilmeyen parametre');
  if (bad) { console.log(bad + ' HATA'); process.exit(1); } console.log('OK');
})().catch(e => { console.error(e); process.exit(1); });
