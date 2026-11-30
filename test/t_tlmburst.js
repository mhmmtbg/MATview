// Uçtan uca telemetri çözücüsü: sayaçta 4000 çerçevelik uzun bozuk kesim (bit 13 %70 ters okunur). Yeni ayıklama (varsayılan)
// ham zamanı bozmamalı; eski ayıklamada (Ayarlar › Uzun bozuk / donmuş kesimlere dayanıklı ayıklama kapalı) 8192 çerçevelik kayma
// beklenir (geri döndürülebilirlik ve karşılaştırma için).
const fs = require('fs'), cp = require('child_process'), path = require('path');
const TP = require('./tlm_core.js')(); const D = '/tmp/_mv_tlmburst/';
fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D, { recursive: true });
cp.execFileSync('node', [path.join(__dirname, 'make_tlm.js'), D, '', '12000'], { stdio: 'ignore', env: Object.assign({}, process.env, { MV_CNT_BURST: '3000,7000,0.7,13' }) });
const S = JSON.parse(fs.readFileSync(D + 'ayarlar.json', 'utf8')).settings, bin = fs.readFileSync(D + 'kayit.bin');
async function rowT(robust) {
  S.cntRobust = robust; let done = null; const rep = new Map();
  const host = TP.createHost(m => { if (m.t === 'done' || m.t === 'error') done = m; if (m.t === 'reply') rep.get(m.rq)(m); });
  await host({ cmd: 'start', settings: S, files: [new File([bin], 'k.bin')], folderName: 'x', mode: 'concat', collect: true });
  const ss = done.sessions[0], req = (cmd, o) => new Promise(res => { const id = Math.random(); rep.set(id, res); host(Object.assign({ rq: id, cmd }, o)); });
  const t = (await req('rowt', { sid: ss.id, u: ss.units.findIndex(u => u.name === 'OBC') })).r.v, j = [];
  for (let i = 1; i < t.length; i++) if (t[i] - t[i - 1] !== 1) j.push([i, t[i] - t[i - 1]]);
  return { j, span: t[t.length - 1] - t[0], n: t.length, lost: done.stats ? done.stats.lost : null };
}
(async () => {
  const a = await rowT(true), b = await rowT(false);
  // make_tlm: 1200 + 3 kayıp çerçeve (NF/2'de 3) → beklenen: tek sıçrama 4 (3 kayıp), toplam süre = n - 1 + 3
  // bozuk blok (gönderilen 3000–7000) içindeki gerçek kaybın yeri belirsizdir (çevresindeki değerler de bozuk): adımlar orada
  // yayılabilir; blok dışında adımlar tam 1, toplam fazlalık = 3 kayıp, toplam süre tam doğru olmalı
  const outside = a.j.filter(([i]) => i < 2990 || i > 7000), extra = a.j.reduce((s2, [, d]) => s2 + (d - 1), 0);
  console.log('yeni ayıklama: tam 1 olmayan adım', a.j.length, '(blok dışında', outside.length + ') · fazlalık', extra.toFixed(6), '· süre', a.span, '/ beklenen', a.n - 1 + 3);
  console.log('eski ayıklama: sıçramalar', JSON.stringify(b.j.slice(0, 6)), '· süre', b.span);
  let bad = 0;
  if (a.span !== a.n - 1 + 3 || outside.length || Math.abs(extra - 3) > 1e-6 || a.j.some(([, d]) => d < 1 - 1e-9 || d > 4 + 1e-9)) { console.log('HATA: yeni ayıklamada ham zaman bozuk'); bad++; }
  if (b.span === a.span) { console.log('HATA: test eski ayıklamada sorunu üretmedi (karşılaştırma anlamsız)'); bad++; }
  if (bad) process.exit(1); console.log('OK');
})().catch(e => { console.error(e); process.exit(1); });
