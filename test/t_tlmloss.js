// Sağlıklı veri kaybı: çözücü hangi durumda çerçeve / parametre / paket düşürüyor (sentetik kayıt, doğru değerler biliniyor)
const TP = require('./tlm_core.js')(); const V = process.argv.includes('-v');
let bad = 0; const ok = (c, m, x) => { console.log((c ? '✓ ' : '✗ ') + m + (c && !V ? '' : x == null ? '' : '  → ' + x)); if (!c) bad++; };
const C = 32, R = 16, FL = C * R, H = TP.TEMPLATE_COLUMNS;   // 512 bayt çerçeve
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
// satır: [birim, index, ad, tip, eleman, formül, bayt sırası, bit sırası, örnek, us header, us]
const row = a => { const r = new Array(15).fill(''); a.forEach((v, i) => { r[i] = v == null ? '' : String(v); }); return r; };
const tpl = rows => [H.slice().concat(new Array(15).fill('')).slice(0, 15), ...rows.map(row)];
const base = [['A', 4, 'n', 'uint32'], ['A', 'auto', 'v', 'float32'], ['A', 'auto', 'm', 'uint8'], ['A', 20, 'son', 'int16']];
const SET = o => Object.assign({ version: 1, cols: C, rows: R, header: 'C3 5A', headerPos: 'start', transpose: false, strictSync: false, streamInnerSearch: true, discardEnabled: false, discardCount: 0, discardPos: 'before', frameIdEnabled: false, frameIdIndex: 8, frameTypes: [], counterEnabled: true, counterIndex: 2, counterType: 'uint16', counterEndian: 'little', counterToOutput: false, matEnabled: false, csvEnabled: false, cntGlitchFix: true, cntRobust: true, cntAbsTime: false, singleMat: false, framePeriodMs: 10, rawOut: { enabled: false, units: [], custom: '' }, labelFilter: { enabled: false, labels: [], params: {} }, colDrop: { enabled: false } }, o);
function rec(N, noise) { const b = new Uint8Array(N * FL), dv = new DataView(b.buffer); for (let i = 0; i < b.length; i++) b[i] = noise ? Math.floor(rnd() * 256) : 0; for (let k = 0; k < N; k++) { const o = k * FL; b[o] = 0xC3; b[o + 1] = 0x5A; dv.setUint16(o + 2, k & 65535, true); dv.setUint32(o + 4, k, true); dv.setFloat32(o + 8, k / 8, true); b[o + 12] = k % 3; dv.setInt16(o + 20, -k, true); } return b; }
let sid = 0;
async function dec(b, rows, o) {
  const logs = [], r = await TP.runJobs({ settings: SET(Object.assign({ frameTypes: [{ name: 'T', id: '0', templateName: 't', templateRows: tpl(rows) }] }, o)), files: [new File([b], 'k.bin')], collect: true, mode: 'concat' }, m => { if (m.t === 'log') logs.push(...m.lines); });
  const ss = r.sessions[0], out = { ss, logs, stats: r.stats, c: {}, t: {} };
  for (let u = 0; u < ss.units.length; u++) { const rt = (await TP.sessionCmd({ cmd: 'rowt', sid: ss.id, u })).v; for (const c of ss.units[u].cols) { const q = await TP.sessionCmd({ cmd: 'col', sid: ss.id, u, c: c.i }); out.c[c.name] = Array.from(q.v, Number); out.t[c.name] = Array.from(q.t || rt); } }
  await TP.sessionCmd({ cmd: 'sclose', sid: ss.id }); return out;
}
const has = (a, k) => a && a.includes(k), junk = (r, N) => r.c.n.filter((v, i) => v >= N || r.c.v[i] !== Math.fround(v / 8)).length;
(async () => {
  const N = 1200;
  { // 0) temiz kayıt: hiçbir değer elenmez / değişmez (uç değerler, NaN, Inf, sabit kanal dahil)
    const b = rec(N, true), dv = new DataView(b.buffer); dv.setFloat32(5 * FL + 8, 1e38, true); dv.setFloat32(6 * FL + 8, NaN, true); dv.setFloat32(7 * FL + 8, Infinity, true); dv.setFloat32(8 * FL + 8, -9999, true);
    const r = await dec(b, base); ok(r.c.n.length === N && r.c.n.every((v, i) => v === i) && r.c.v[5] === Math.fround(1e38) && Number.isNaN(r.c.v[6]) && r.c.v[7] === Infinity && r.c.v[8] === -9999, 'değerler olduğu gibi: uç değer, NaN, Inf elenmez');
  }
  { // 1) başlığında tek bit hatası olan ama içi sağlam çerçeveler
    const b = rec(N, true), hit = []; for (let k = 10; k < N - 5; k += 12) { b[k * FL + (k % 2)] ^= 1 << (k % 8); hit.push(k); }
    const r = await dec(b, base), kayip = hit.filter(k => !has(r.c.n, k)).length, kom = Array.from({ length: N }, (_, k) => k).filter(k => !hit.includes(k) && !has(r.c.n, k)).length;
    ok(!kayip && !kom && !junk(r, N), 'başlığı 1 bit bozuk çerçevelerin sağlam parametreleri korunur', `${hit.length} bozuk başlıktan ${kayip} çerçeve kayıp; yanında ${kom} sağlam çerçeve de kayıp; ${junk(r, N)} çöp çerçeve`);
    ok(r.t.n.every((t, i) => t === r.c.n[i]), 'zaman ekseni doğru');
  }
  { // 2) başlığı tamamen bozuk çerçeve: içeride tesadüfi başlığa kilitlenip sonraki sağlam çerçeveyi yutmamalı
    const b = rec(N, true), hit = []; for (let k = 10; k < N - 5; k += 12) { const o = k * FL; for (let q = 0; q < FL; q++) b[o + q] = q % 7 ? 0 : 85; b[o + 200] = 0xC3; b[o + 201] = 0x5A; hit.push(k); }
    const r = await dec(b, base), kom = Array.from({ length: N }, (_, k) => k).filter(k => !hit.includes(k) && !has(r.c.n, k)).length;
    ok(!kom && !junk(r, N), 'bozuk çerçevenin içindeki sahte başlık sonraki sağlam çerçeveyi yutmaz', `${kom} sağlam çerçeve kayıp, ${junk(r, N)} çöp çerçeve`);
  }
  { // 3) sıkı eşzamanlama: bozuk çerçeveden önceki sağlam çerçeve
    const b = rec(N, false); for (const k of [100, 101, 103]) b.fill(0, k * FL, (k + 1) * FL); const r = await dec(b, base, { strictSync: true });
    ok(has(r.c.n, 102) && r.c.n.length === N - 3, 'sıkı başlık denetiminde iki bozukluk arasındaki tek sağlam çerçeve korunur', `${N - 3 - r.c.n.length} sağlam çerçeve kayıp`);
  }
  { // 4) şablon hataları: aynı ad, formül hatası, bozuk satırdan sonraki auto index
    const r = await dec(rec(50), [['A', 4, 'n', 'uint32'], ['A', 'auto', 'v', 'float32'], ['A', 'auto', 'm', 'uint8'], ['A', 20, 'son', 'int16'], ['A', 12, 'm', 'uint8'], ['A', 20, 'fx', 'int16', 1, 'x*/2']]);
    ok(r.c.m && r.c.m_2 && r.c.m_2.every((v, i) => v === i % 3), 'aynı adlı ikinci parametre düşmez (m_2)', Object.keys(r.c).join());
    ok(r.c.fx_ham && r.c.fx_ham[7] === -7, 'formülü hatalı parametre ham değeriyle gelir (fx_ham)', Object.keys(r.c).join());
    const q = await dec(rec(50), [['A', 4, 'n', 'uint32'], ['A', 'auto', 'x1', 'float32', 1, '', 'litle'], ['A', 'auto', 'm', 'uint8']]);
    ok(q.c.m && q.c.m.every((v, i) => v === i % 3), 'hatalı satırdan sonraki auto index kaymaz', q.c.m && q.c.m.slice(0, 5).join());
  }
  { // 5) undersample paketi: tek bozuk sayaç değeri paket düşürmemeli; gerçek kayıpta karışık paket üretilmemeli
    const P = 50, SL = 20, us = [['A', 4, 'n', 'uint32'], ['U', 100, 'str', 'stream', SL, '', '', '', '', 'AB CD', 1], ['U', 'auto', 'pk', 'uint32', 1, '', '', '', '', '', 1], ['U', 46, 'pk2', 'uint32', 1, '', '', '', '', '', 1]];
    const mk = () => { const b = rec(N), nP = Math.floor(N * SL / P), s = new Uint8Array(N * SL), d = new DataView(s.buffer); for (let i = 0; i < nP; i++) { s[i * P] = 0xAB; s[i * P + 1] = 0xCD; d.setUint32(i * P + 2, i, true); d.setUint32(i * P + 46, i, true); } for (let k = 0; k < N; k++) b.set(s.subarray(k * SL, (k + 1) * SL), k * FL + 100); return [b, nP]; };
    for (const [nm, bit] of [['büyük sıçrama', 14], ['küçük sıçrama', 5]]) { const [b, nP] = mk(); let n = 0; for (let k = 21; k < N - 5; k += 11) { b[k * FL + 2 + (bit >> 3)] ^= 1 << (bit & 7); n++; } const r = await dec(b, us); ok(r.c.pk.length === nP && r.c.pk.every((v, i) => v === i && r.c.pk2[i] === i), `bozuk sayaç değeri (${nm}) undersample paketi düşürmez`, `${n} bozuk sayaçta ${nP - r.c.pk.length} / ${nP} paket kayıp`); ok(r.t.pk.every((t, i) => t === Math.ceil((i + 1) * P / SL) - 1), `paket zamanları doğru (${nm})`); }
    const [b] = mk(), cut = new Uint8Array(b.length - 3 * FL * 2); { let o = 0; for (let k = 0; k < N; k++) if (!(k >= 101 && k < 104) && !(k >= 501 && k < 504)) { cut.set(b.subarray(k * FL, (k + 1) * FL), o); o += FL; } } const r = await dec(cut, us); ok(r.c.pk.every((v, i) => v === r.c.pk2[i]), 'gerçek çerçeve kaybında iki paketin yarısı birleşmez', r.c.pk.filter((v, i) => v !== r.c.pk2[i]).length + ' karışık paket');
  }
  { // 6) hiç değer üretmeyen / gelmeyen parametreler bildirilir
    const r = await dec(rec(60), [...base, ['A', 12, 'kos', 'uint8', 1, 'if(x > 200) x'], ['Z', 200, 'str', 'stream', 20, '', '', '', '', 'EE EE', 1], ['Z', 'auto', 'zz', 'uint8', 1, '', '', '', '', '', 1], ['A', 900, 'disari', 'uint8']]);
    const m = r.ss.missing || []; ok(['kos', 'zz', 'disari'].every(n => m.some(x => x.name === n && x.why)), 'MATView\'e gelmeyen her parametre nedeniyle bildirilir', JSON.stringify(m));
  }
  { // 7) parametre seçimi yapıldıktan sonra şablona eklenen parametre
    const lf = { enabled: true, labels: ['A'], params: { A: ['n', 'v'] }, known: { A: ['n', 'v', 'm'] } };
    const r = await dec(rec(50), [...base, ['B', 30, 'yeni', 'uint8']], { labelFilter: lf });
    ok(r.c.son && r.c.yeni && !r.c.m, 'seçimden sonra şablona eklenen parametre / birim çözülür; bilerek bırakılan çözülmez', Object.keys(r.c).join());
    ok((r.ss.missing || []).some(x => x.name === 'm' && x.kind === 'secim'), 'seçim dışı bırakılan parametre listede');
  }
  console.log(bad ? `tlmloss: ${bad} HATA` : 'tlmloss: OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('HATA', e); process.exit(1); });
