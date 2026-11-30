// Kamera videolu telemetri kaydı → tek .mat (dosya kipi ve oturum "tek .mat" kipi) + oturumdaki videolar (karşılaştırma için).
//   node test/make_vidmat.js <klasör>  → kayit_tum.mat (dosya kipi), oturum_tum.mat (oturum kipi), ref_<k>.mp4, beklenen.json
const fs = require('fs'), cp = require('child_process'), path = require('path');
const TP = require('./tlm_core.js')();
const D = (process.argv[2] || '/tmp/_mv_vid') + '/';
(async () => {
  fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D, { recursive: true });
  cp.execFileSync('node', [path.join(__dirname, 'make_tlm.js'), D], { stdio: 'ignore' });
  const S = JSON.parse(fs.readFileSync(D + 'ayarlar.json', 'utf8')).settings; S.singleMat = true; S.matEnabled = false; S.csvEnabled = false;
  const bin = new File([fs.readFileSync(D + 'kayit.bin')], 'kayit.bin');
  // dosya kipi
  const sink = new TP.MemSink(), logs = [];
  await TP.runJobs({ settings: S, files: [bin], sink, folderName: 'x', mode: 'concat' }, m => { if (m.t === 'log') logs.push(...m.lines); });
  const tum = Object.keys(sink.out).find(k => /_tum\.mat$/.test(k)); fs.writeFileSync(D + 'kayit_tum.mat', sink.out[tum]);
  const mp4s = Object.keys(sink.out).filter(k => /\.mp4$/.test(k)).sort();
  // oturum kipi
  let done = null; const rep = new Map();
  const host = TP.createHost(m => { if (m.t === 'done' || m.t === 'error') done = m; if (m.t === 'reply' && rep.has(m.rq)) rep.get(m.rq)(m); });
  await host({ cmd: 'start', settings: S, files: [bin], folderName: 'x', mode: 'concat', collect: true });
  const vids = done.videos || [];
  const ss = done.sessions[0];
  const r = await new Promise(res => { rep.set('m1', res); host({ rq: 'm1', cmd: 'mat', sid: ss.id }); });
  if (!r.r || !r.r.blob) throw new Error('oturum .mat yazılamadı: ' + JSON.stringify(r).slice(0, 300));
  fs.writeFileSync(D + 'oturum_tum.mat', Buffer.from(await r.r.blob.arrayBuffer()));
  const exp = [];
  for (let i = 0; i < vids.length; i++) {
    const v = vids[i]; fs.writeFileSync(D + 'ref_' + (i + 1) + '.mp4', Buffer.from(await v.blob.arrayBuffer()));
    exp.push({ name: v.name, size: v.blob.size, syncN: v.sync ? v.sync.vid.length : 0, vid5: v.sync ? v.sync.vid[5] : null, tel5: v.sync ? v.sync.tel[5] : null });
  }
  // parçalı video (2 GB sınırı benzetimi: sınır 100 KB → videolar _p1, _p2 … parçalarına bölünür)
  const MV = TP.MAT_VAR_MAX, MS = TP.MAT_STRUCT_MAX; TP.MAT_VAR_MAX = 100000; TP.MAT_STRUCT_MAX = 100000000;
  try { const r2 = await new Promise(res => { rep.set('m2', res); host({ rq: 'm2', cmd: 'mat', sid: ss.id }); }); fs.writeFileSync(D + 'parcali_tum.mat', Buffer.from(await r2.r.blob.arrayBuffer())); }
  finally { TP.MAT_VAR_MAX = MV; TP.MAT_STRUCT_MAX = MS; }
  // dosya kipindeki .mp4 dosyaları (oturumdakiyle aynı olmalı)
  const fileMp4 = mp4s.map(k => sink.out[k].length);
  fs.writeFileSync(D + 'beklenen.json', JSON.stringify({ videos: exp, fileMp4, vlogs: logs.filter(l => /kamera videosu/.test(JSON.stringify(l))).length }));
  console.log('video:', exp.map(e => e.name + ' ' + e.size + ' B, eşleme ' + e.syncN).join(' · '), '· dosya kipi mp4:', fileMp4.join(', '));
})().catch(e => { console.error(e); process.exit(1); });
