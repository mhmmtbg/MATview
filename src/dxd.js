/* Dewesoft veri dosyası okuyucu (.dxd / .dxz / .d7d), kurulumsuz.
   Dosya yapısı (Dewesoft'un yayımlanmış bir belgesi yok; resmi DWDataReader kütüphanesinin çıktısıyla karşılaştırılarak çözüldü):
   - .dxd/.d7d: "MULTI_STREAM_FILE_VER0xxx" — sayfalı, adlandırılmış akışlardan (SETUP, DBDATA, DBASDAT0, IBDATA0, EVENTS …) oluşan kap.
     Sayfa başlığı 32 bayt: "PAG1", sayfa sırası, önceki / sonraki sayfa (−2: sayfa ___PAGES tablosunda), akış no, bu sayfadaki bayt.
   - .dxz: aynı akışlar zip içinde ayrı dosyalar.
   - SETUP: kanal tanımları (XML). Saklanan kanallar <StoredChannels>; her kanalın <OnlineInfo><DBOffset> (senkron blok içi konum) ve
     <IBStream Level="0"><Offset> (blok dizin kaydı içi konum) alanları.
   - EVENTS: kayıt başı / sonu (blok no × blok boyu + işaretli örnek ofseti).
   - Senkron kanallar: DBDATA = blok başına her kanal için (blok boyu / SRDiv) örnek, DBOffset konumunda.
   - Asenkron kanallar: IBDATA0 blok kaydında [istatistik][n][birikimli n][DBASDAT0 ofseti]; veride n değer + n zaman (float32, blok başına göre).
   - IBDATA0 senkron kayıt: ham min / maks / ortalama + ölçekli RMS → ölçek katsayısı veriden doğrulanır (gerekirse veriden bulunur). */
const DXD = (() => {
  const SZ = {0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 8, 7: 8, 8: 4, 9: 8, 10: 16};
  const TNAME = {0: 'u8', 1: 'i8', 2: 'i16', 3: 'u16', 4: 'i32', 5: 'f32', 6: 'i64', 7: 'f64', 8: 'u32', 9: 'c64', 10: 'c128', 11: 'metin', 12: 'ikili'};
  const asc = (u8, o, n) => { let s = ''; for (let i = 0; i < n; i++) { const c = u8[o + i]; if (!c) break; s += String.fromCharCode(c); } return s; };
  const i64 = (dv, o) => { const lo = dv.getUint32(o, true), hi = dv.getInt32(o + 4, true); return hi * 4294967296 + lo; };

  // ---------- kap: akışlar ----------
  // Rastgele erişim: File / Blob ise dosyanın tamamı belleğe alınmaz (2 GB+ dosyalar); yalnız istenen aralıklar okunur.
  function mkRA(src) {
    if (src instanceof ArrayBuffer || ArrayBuffer.isView(src)) { const u8 = src instanceof ArrayBuffer ? new Uint8Array(src) : new Uint8Array(src.buffer, src.byteOffset, src.byteLength); return {size: u8.length, read: async (p, n) => u8.subarray(p, Math.min(u8.length, p + n))}; }
    return {size: src.size, read: async (p, n) => new Uint8Array(await src.slice(p, Math.min(src.size, p + n)).arrayBuffer())};
  }
  // Akış = dosyadaki sayfa listesi. Küçük akışlar (SETUP, EVENTS, IBDATA0 …) all() ile belleğe alınır; DBDATA parça parça read() ile.
  function mkStream(ra, pages) {
    let len = 0; const st = []; for (const p of pages) { st.push(len); len += p.len; }
    const find = pos => { let lo = 0, hi = pages.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (st[m] <= pos) lo = m; else hi = m - 1; } return lo; };
    let full = null;
    const S = {len, pages,
      async read(pos, n) {
        n = Math.max(0, Math.min(n, len - pos)); if (full) return full.subarray(pos, pos + n); if (!n) return new Uint8Array(0);
        const jobs = []; let o = 0, k = find(pos), r = pos - st[k]; while (o < n && k < pages.length) { const q = pages[k], m = Math.min(n - o, q.len - r); jobs.push([q.off + r, m, o]); o += m; k++; r = 0; }
        if (jobs.length === 1) return ra.read(jobs[0][0], jobs[0][1]);
        const out = new Uint8Array(n); await Promise.all(jobs.map(async ([a, m, oo]) => out.set(await ra.read(a, m), oo))); return out;
      },
      async all() { if (!full) full = await S.read(0, len); return full; },
      bytes(pos = 0, n = len - pos) { if (!full) throw new Error('akış belleğe alınmadı'); return full.subarray(pos, pos + n); }};
    return S;
  }
  async function msOpen(ra) {
    const h0 = await ra.read(0, 0x200), hdv = new DataView(h0.buffer, h0.byteOffset, h0.byteLength);
    const head = asc(h0, 0, 26); if (!head.startsWith('MULTI_STREAM_FILE_VER0')) throw new Error('Dewesoft veri dosyası değil (MULTI_STREAM başlığı yok)');
    const ver = parseInt(head.slice(22, 25), 10) || 0, W = ver >= 210 ? 46 : 45, C = W - 5;
    const ent = (b, bdv, o) => ({name: asc(b, o + 8, 8).trim(), first: i64(bdv, o + 16), last: i64(bdv, o + 24), szl: bdv.getUint32(o + 32, true), npx: bdv.getInt32(o + 36, true), cap: bdv.getUint32(o + C, true)});
    const pc = new Map();
    const page = async p => { if (pc.has(p)) return pc.get(p); if (p < 0 || p + 32 > ra.size) throw new Error('Bozuk sayfa: 0x' + p.toString(16)); const b = await ra.read(p, 32), dv = new DataView(b.buffer, b.byteOffset, 32);
      if (dv.getUint32(0, true) !== 0x31474150) throw new Error('Bozuk sayfa: 0x' + p.toString(16)); const r = {idx: dv.getUint32(4, true), next: i64(dv, 16), sid: dv.getUint32(24, true), len: dv.getUint32(28, true)}; pc.set(p, r); return r; };
    const chain = async (e, table) => {
      if (e.first < 0) return [];
      const h = await page(e.first);
      if (h.next === -2) { const offs = table.get(h.sid) || [], hs = await Promise.all(offs.map(page)); return offs.map((o, i) => ({o, h: hs[i]})).sort((a, b) => a.h.idx - b.h.idx).map(({o, h}) => ({off: o + 32, len: Math.max(0, Math.min(h.len || e.cap, ra.size - o - 32))})); }
      const out = []; let p = e.first, guard = 0;
      while (p >= 0 && guard++ < 1e7) { const q = await page(p); out.push({off: p + 32, len: Math.max(0, Math.min(q.len || (q.next >= 0 ? e.cap : e.szl), ra.size - p - 32))}); p = q.next; }
      return out;
    };
    const idx = await mkStream(ra, await chain(ent(h0, hdv, 0x7e), new Map())).all(), idv = new DataView(idx.buffer, idx.byteOffset, idx.byteLength), n = idv.getUint32(0, true);
    const E = []; for (let i = 0; i < n && 4 + (i + 1) * W <= idx.length; i++) E.push(ent(idx, idv, 4 + i * W));
    const table = new Map(), pe = E.find(e => e.name === '___PAGES');
    if (pe) { const pb = await mkStream(ra, await chain(pe, new Map())).all(), pdv = new DataView(pb.buffer, pb.byteOffset, pb.byteLength), cnt = pdv.getUint32(4, true);
      for (let i = 0; i < cnt && 8 + i * 12 + 12 <= pb.length; i++) { const sid = pdv.getUint32(8 + i * 12, true), off = i64(pdv, 12 + i * 12); if (!table.has(sid)) table.set(sid, []); table.get(sid).push(off); } }
    const S = new Map(); for (const e of E) S.set(e.name, mkStream(ra, await chain(e, table)));
    return {ver, streams: S, size: ra.size};
  }
  async function zipOpen(buf) {
    const get = await XLSX.unzip(buf), S = new Map();
    for (const nm of get.names) { const b = await get(nm); const key = nm.split('/').pop(); if (b && key) S.set(key, mkStream(mkRA(b), [{off: 0, len: b.length}])); }
    return {ver: 0, streams: S, size: buf.byteLength};
  }

  // ---------- olaylar ----------
  function events(st) {
    const out = []; if (!st || !st.len) return out;
    const b = st.bytes(), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    for (let i = 4; i + 19 <= b.length; i++) {
      if (b[i] !== 0x86 || b[i + 1] !== 0x45 || b[i + 2] !== 0x76 || asc(b, i + 1, 6) !== 'EventS') continue;
      const type = dv.getInt32(i - 4, true), v = dv.getInt32(i + 7, true), bucket = dv.getInt32(i + 11, true), off = dv.getInt32(i + 15, true);
      out.push({type, ver: v, bucket, off});
    }
    return out;
  }

  // ---------- kurulum (XML) ----------
  const kids = (el, tag) => { const r = []; for (const c of el.children) if (c.tagName === tag) r.push(c); return r; };
  const kid = (el, tag) => { for (const c of el.children) if (c.tagName === tag) return c; return null; };
  const txt = (el, tag) => { const c = el && kid(el, tag); return c ? c.textContent.trim() : null; };
  const num = (s, d) => { if (s == null || s === '') return d; const v = Number(String(s).replace(',', '.')); return Number.isFinite(v) ? v : d; };
  function setupXml(st) {
    let s = new TextDecoder('utf-8').decode(st.bytes()); const e = s.lastIndexOf('>'); if (e > 0) s = s.slice(0, e + 1);
    s = s.replace(/^[\s\S]*?(?=<\?xml|<)/, '');
    const doc = new DOMParser().parseFromString(s, 'application/xml'); if (doc.getElementsByTagName('parsererror').length) throw new Error('SETUP XML çözülemedi');
    return doc;
  }

  async function open(ms, opts = {}) {
    const S = ms.streams, warn = [];
    const ss = S.get('SETUP') || S.get('SETUP_'); if (!ss) throw new Error('SETUP akışı yok'); await ss.all();
    if (S.get('EVENTS')) await S.get('EVENTS').all();
    const doc = setupXml(ss), ds = doc.getElementsByTagName('DewesoftSetup')[0] || doc.documentElement;
    const devs = kid(ds, 'Devices') || ds;
    const B = num(txt(devs, 'BlockSize'), 0) || num((ds.getElementsByTagName('BlockSize')[0] || {}).textContent, 1000);
    const fs = num(txt(devs, 'SampleRate'), 0) || num((ds.getElementsByTagName('SampleRate')[0] || {}).textContent, 1);
    // tanım: <Index>…</Index> doğrudan çocuğu olan öğe
    const defs = new Map(); for (const ix of doc.getElementsByTagName('Index')) { const p = ix.parentElement; if (p && p.tagName !== 'Channel' && p.tagName !== 'InputChannel' && !defs.has(ix.textContent.trim()) && kid(p, 'Name')) defs.set(ix.textContent.trim(), p); }
    const stEl = ds.getElementsByTagName('StoredChannels')[0]; if (!stEl) throw new Error('Saklanan kanal listesi (StoredChannels) yok');
    const ev = events(S.get('EVENTS')), starts = ev.filter(e => e.type === 1), stops = ev.filter(e => e.type === 2);
    const st0 = starts[0] || {bucket: 0, off: 0}, sp = stops[stops.length - 1] || null;
    if (starts.length > 1) warn.push(`${starts.length} kayıt başlangıcı var; ilk başlangıçtan son bitişe kadar tek kayıt olarak okundu`);
    const startS = st0.bucket * B + st0.off;
    const db = S.get('DBDATA'), dba = S.get('DBASDAT0') || S.get('DBASDAT'), ib = S.get('IBDATA0');
    if (ib && ib.len) await ib.all(); if (dba && dba.len && dba.len <= 512e6) await dba.all();   // asenkron veri genelde küçük; büyükse kayıt kayıt okunur
    let nBlk = sp ? sp.bucket - st0.bucket + (sp.off > 0 ? 1 : 0) : 0;
    const chs = [], skipped = {}, dg = [];   // dg: tanılama (ad / değer yok)
    for (const c of kids(stEl, 'Channel')) {
      const ix = c.getAttribute('Index'), d = defs.get(ix), ik = String(ix || '').split(';')[0], g = {k: ik}; dg.push(g); if (!d) { g.karar = 'tanım yok'; skipped['tanımsız'] = (skipped['tanımsız'] || 0) + 1; continue; }
      g.etiketler = [...new Set([...d.children].map(x => x.tagName))].join(','); g.dt = txt(d, 'DataType'); g.async = txt(d, 'Async'); g.asyncN = txt(c, 'AsyncSamples'); g.bits = txt(d, 'BitsLog'); g.srdiv = txt(d, 'SRDiv');
      if (/^Event log/i.test(ix)) { g.karar = 'olay günlüğü'; continue; }
      const oi = kid(d, 'OnlineInfo'), lv0 = oi && kids(oi, 'IBStream').find(x => x.getAttribute('Level') === '0');
      const dix = txt(d, 'Index') || ix, dev = d.closest ? d.closest('Device') : null, dtE = txt(d, 'DataType'), isAI = dtE == null && (/^AI;/.test(dix) || (dev && dev.getAttribute('Type') === 'AI') || /^1;\d+$/.test(dix)), slot = d.tagName === 'Slot' ? d : d.parentElement;
      const asyncSm = num(txt(c, 'AsyncSamples'), 0), async = txt(d, 'Async') === 'True' || asyncSm > 0;
      let name = txt(d, 'Name') || ix; if (/^Math;/.test(ix)) { let a = d.parentElement; while (a && a !== ds) { const nm = txt(a, 'Name'); if (nm && a.tagName !== 'Slot' && a.tagName !== 'OutputChannel') { name = nm + '/' + name; break; } a = a.parentElement; } }
      // çevrimdışı (kayıttan sonra) hesaplanmış modül: veri ayrı akışta, konumlar <Channel><OfflineInfo> içinde
      const ofi = kid(c, 'OfflineInfo'); let off = null;
      if (ofi) { const l0 = kids(ofi, 'IBStream').find(x => x.getAttribute('Level') === '0');
        off = {db: txt(ofi, 'DBStreamName'), pdb: num(txt(ofi, 'PosInDBStream'), 0), ib: l0 && txt(l0, 'IBStreamName'), pib: l0 ? num(txt(l0, 'PosInIBStream'), 0) : 0, sb: num(txt(ofi, 'StartPos'), 0), eb: num(txt(ofi, 'EndPos'), 0)};
        g.offline = 1; if (async && off.ib && S.get(off.ib)) await S.get(off.ib).all();
        if (!async || !off.ib || !S.get(off.db) || !S.get(off.ib)) { g.karar = 'çevrimdışı atlandı'; skipped['çevrimdışı hesaplanmış (senkron / akışı yok)'] = (skipped['çevrimdışı hesaplanmış (senkron / akışı yok)'] || 0) + 1; continue; } }
      const arr = kid(d, 'ArrayInfo') || (d.getElementsByTagName('ArrayInfo')[0] || null);
      const ch = {name, idx: ix, unit: txt(d, 'Unit') || txt(c, 'Unit') || '', async, dt: dtE != null ? +dtE : null, isAI, srdiv: Math.max(1, num(txt(d, 'SRDiv'), 1)),
        dbo: oi ? num(txt(oi, 'DBOffset'), 0) : 0, hasDbo: !!(oi && txt(oi, 'DBOffset') != null), ibo: lv0 ? num(txt(lv0, 'Offset'), 0) : null, hasIb: !!lv0,
        bits: num(txt(d, 'BitsLog'), 16), scale: num(txt(d, 'Scale'), null), offset: num(txt(d, 'Offset'), null),
        off, amplScale: slot ? num(txt(slot, 'AmplScale'), null) : null, amplOffset: slot ? num(txt(slot, 'AmplOffset'), null) : null, desc: txt(d, 'Description') || ''};
      if (arr) g.dizi = txt(arr, 'Size');
      if (arr && num(txt(arr, 'Size'), 0) > 1) { g.karar = 'dizi atlandı'; skipped['dizi (FFT/spektrum)'] = (skipped['dizi (FFT/spektrum)'] || 0) + 1; continue; }
      if (ch.dt === 11 || ch.dt === 12 || ch.dt >= 13) { g.karar = 'metin/ikili atlandı'; skipped['metin/ikili/CAN'] = (skipped['metin/ikili/CAN'] || 0) + 1; continue; }
      g.karar = async ? 'asenkron' : 'senkron'; g.dbo = ch.hasDbo ? ch.dbo : null; g.ibo = ch.ibo; ch.g = g; chs.push(ch);
    }
    const sync = chs.filter(c => !c.async), asy = chs.filter(c => c.async && !c.off), asyOff = chs.filter(c => c.async && c.off);
    // ---- senkron: blok baytı ve kanal boyları DBOffset sırasından ----
    let blockBytes = 0;
    if (sync.length && db && db.len) {
      if (!nBlk) nBlk = Math.max(1, Math.round(db.len / sync.reduce((a, c) => a + (B / c.srdiv) * (SZ[c.dt != null ? c.dt : 2] || 2), 0)));
      blockBytes = db.len / nBlk;
      if (!Number.isInteger(blockBytes)) { warn.push('DBDATA boyu blok sayısına tam bölünmüyor; son eksik blok atlandı'); blockBytes = Math.floor(blockBytes); }
      // eski dosyalarda (.d7d) DBOffset yazılmaz: kanallar saklama sırasıyla art arda
      if (sync.length > 1 && !sync.some(c => c.hasDbo)) { let o = 0; for (const c of sync) { c.dbo = o; o += (B / c.srdiv) * (c.dt != null ? SZ[c.dt] || 4 : (c.bits > 16 ? 4 : 2)); } }
      const so = [...sync].sort((a, b) => a.dbo - b.dbo);
      so.forEach((c, k) => { const nx = k + 1 < so.length ? so[k + 1].dbo : blockBytes, per = B / c.srdiv, sz = (nx - c.dbo) / per;
        if (c.dt != null) { if (SZ[c.dt] !== sz && sz > 0 && Number.isInteger(sz)) warn.push(`${c.name}: veri tipi ${TNAME[c.dt]} ama blokta ${sz} bayt yer var`); c.sz = SZ[c.dt]; }
        else { c.sz = [1, 2, 4, 8].includes(sz) ? sz : 2; c.dt = c.sz === 2 ? 2 : c.sz === 4 ? 4 : c.sz === 1 ? 1 : 7; c.guess = true; } });
    }
    // ---- blok dizin kaydı (IBDATA0) adımı ----
    let ibR = 0, ibN = 0;
    if (ib && ib.len) {
      const b = ib.bytes(), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
      const tryR = R => { const n = b.length / R; if (!Number.isInteger(n) || n < 1) return false;
        for (const c of asy) { if (c.ibo == null) continue; const so = c.ibo + ((c.dt === 9 || c.dt === 10) ? 48 : 16); if (so + 24 > R) return false; let cum = 0; for (let r = 0; r < Math.min(n, 50); r++) { const o = r * R + so, k = i64(dv, o), cu = i64(dv, o + 8); if (k < 0 || cu !== cum + k) return false; cum = cu; } }
        return true; };
      const cand = []; if (nBlk) cand.push(b.length / nBlk);
      let mx = 16; for (const c of chs) if (c.ibo != null) mx = Math.max(mx, c.ibo + (c.async ? ((c.dt === 9 || c.dt === 10) ? 72 : 40) : 16));
      for (let R = mx; R <= Math.min(b.length, mx + 4096); R += 4) cand.push(R);
      ibR = cand.find(R => Number.isInteger(R) && tryR(R)) || 0; ibN = ibR ? b.length / ibR : 0;
      if (asy.length && !ibR) warn.push('Asenkron kanalların blok dizini çözülemedi');
    }
    const T0 = startS / fs, Tend = sp ? (sp.bucket * B + sp.off) / fs : Infinity;
    const out = [];
    for (const c of sync) {
      if (!blockBytes) break;
      const per = B / c.srdiv, dtS = c.srdiv / fs, first = Math.floor(st0.off / c.srdiv), total = nBlk * per, last = sp ? Math.min(total, Math.floor(((sp.bucket - st0.bucket) * B + sp.off) / c.srdiv)) : total;
      const n = Math.max(0, last - first);
      out.push({name: c.name, unit: c.unit, kind: 'sync', type: TNAME[c.dt], n, dt: dtS, t0: 0, idx: c.idx, desc: c.desc, load: prog => loadSync(c, per, first, n, prog), cached: () => rawCache.has(c)});
    }
    for (const c of asyOff) out.push({name: c.name, unit: c.unit, kind: 'async', type: TNAME[c.dt], n: null, idx: c.idx, desc: c.desc, offline: true, load: () => loadAsync(c)});
    for (const c of asy) {
      if (!ibR || c.ibo == null || !dba) continue;
      out.push({name: c.name, unit: c.unit, kind: 'async', type: TNAME[c.dt], n: null, idx: c.idx, desc: c.desc, load: () => loadAsync(c)});
    }
    // ---- senkron okuma ----
    // DBDATA büyük parçalarla (~32 MB) tek geçişte okunur. Aynı anda istenen kanallar aynı geçişte çıkar; bellek payına (varsayılan 1 GB)
    // sığan diğer senkron kanallar da ham (sıkışık) hâlde önbelleğe alınır → sonraki kanallar diske gitmeden gelir.
    const TA = {0: Uint8Array, 1: Int8Array, 2: Int16Array, 3: Uint16Array, 4: Int32Array, 5: Float32Array, 6: Float64Array, 7: Float64Array, 8: Uint32Array};
    const rawCache = new Map(); let rawBytes = 0, queue = new Map(), timer = 0, qchain = Promise.resolve(), passes = 0;
    const dm = (typeof navigator !== 'undefined' && navigator.deviceMemory) || 8, BUDGET = opts.budget != null ? opts.budget : (dm >= 8 ? 1.5 : dm >= 4 ? 0.75 : 0.4) * 1073741824, CHUNK = opts.chunk || (32 << 20);
    const perOf = c => B / c.srdiv, bpeOf = c => c.dt === 6 ? 8 : c.sz, rawSize = c => nBlk * perOf(c) * (c.dt === 6 ? 8 : TA[c.dt].BYTES_PER_ELEMENT);
    const rd = (dv, dt, o) => { switch (dt) { case 0: return dv.getUint8(o); case 1: return dv.getInt8(o); case 2: return dv.getInt16(o, true); case 3: return dv.getUint16(o, true); case 4: return dv.getInt32(o, true); case 5: return dv.getFloat32(o, true); case 6: return Number(dv.getBigInt64(o, true)); case 7: return dv.getFloat64(o, true); case 8: return dv.getUint32(o, true); } return NaN; };
    function want(c, prog) {
      if (rawCache.has(c)) return Promise.resolve(rawCache.get(c));
      return new Promise((res, rej) => { let q = queue.get(c); if (!q) queue.set(c, q = []); q.push({res, rej, prog});
        if (!timer) timer = setTimeout(() => { timer = 0; const Q = queue; queue = new Map(); qchain = qchain.then(() => pass(Q), () => pass(Q)); }, 0); });
    }
    async function pass(Q) {
      for (const [c, ws] of Q) if (rawCache.has(c)) { ws.forEach(w => w.res(rawCache.get(c))); Q.delete(c); }
      const req = [...Q.keys()]; if (!req.length) return;
      const prog = ([...Q.values()].flat().find(w => w.prog) || {}).prog;
      const take = [...req]; let used = rawBytes + req.reduce((a, c) => a + rawSize(c), 0);
      for (const c of sync) if (!rawCache.has(c) && !Q.has(c) && used + rawSize(c) <= BUDGET) { take.push(c); used += rawSize(c); }
      // bellek ayrılamazsa (RangeError) önbelleğe alma orada durur; istenen kanallar yine okunur
      const dst = []; for (const c of take) { try { dst.push([c, new TA[c.dt](nBlk * perOf(c)), perOf(c), bpeOf(c), TA[c.dt]]); } catch (e) { if (Q.has(c)) { for (const ws of Q.values()) ws.forEach(w => w.rej(new Error('Kanal için bellek ayrılamadı (' + Math.round(rawSize(c) / 1048576) + ' MB)'))); return; } break; } }
      const K = Math.max(1, Math.floor(CHUNK / blockBytes)); passes++;
      try {
        for (let k0 = 0; k0 < nBlk; k0 += K) {
          const nk = Math.min(K, nBlk - k0), buf = await db.read(k0 * blockBytes, nk * blockBytes);
          if (buf.length < nk * blockBytes) throw new Error('DBDATA beklenenden kısa (dosya kesik olabilir)');
          for (const [c, arr, per, bpe, T] of dst) for (let j = 0; j < nk; j++) {
            const o = j * blockBytes + c.dbo, at = (k0 + j) * per;
            if (c.dt !== 6 && (buf.byteOffset + o) % bpe === 0 && T.BYTES_PER_ELEMENT === bpe) arr.set(new T(buf.buffer, buf.byteOffset + o, per), at);
            else { const dv = new DataView(buf.buffer, buf.byteOffset + o, per * bpe); for (let i = 0; i < per; i++) arr[at + i] = rd(dv, c.dt, i * bpe); }
          }
          if (prog) prog((k0 + nk) / nBlk);
        }
      } catch (e) { for (const ws of Q.values()) ws.forEach(w => w.rej(e)); return; }
      for (const [c, arr] of dst) { rawCache.set(c, arr); rawBytes += arr.byteLength; }
      for (const [c, ws] of Q) ws.forEach(w => w.res(rawCache.get(c)));
    }
    // ölçek: kurulumdan; IB'deki blok RMS'iyle doğrulanır, uymazsa veriden bulunur
    function syncScale(c, raw, per) {
      let a, b = 0, src = 'XML';
      if (c.isAI && c.dt !== 5 && c.dt !== 7) { const s = c.amplScale != null ? c.amplScale : c.scale != null ? c.scale : 1; a = s * 10 / Math.pow(2, c.sz === 2 ? 16 : c.bits > 16 ? c.bits : 16); b = c.amplOffset != null ? -c.amplOffset : (c.offset || 0); }
      else { a = c.scale != null ? c.scale : 1; b = c.offset != null ? c.offset : 0; }
      if (ibR && c.hasIb && c.ibo != null && c.ibo + 16 <= ibR) {
        const ibb = ib.bytes(), dv = new DataView(ibb.buffer, ibb.byteOffset, ibb.byteLength), K = Math.min(nBlk, ibN), pick = [];
        for (let j = 0; j < 12; j++) pick.push(Math.min(K - 1, Math.floor(j * K / 12)));
        const rows = []; for (const k of [...new Set(pick)]) { const r = raw.subarray(k * per, (k + 1) * per); let s1 = 0, s2 = 0, mn = Infinity, mx = -Infinity; for (const v of r) { s1 += v; s2 += v * v; if (v < mn) mn = v; if (v > mx) mx = v; } const o = k * ibR + c.ibo; rows.push({m1: s1 / per, m2: s2 / per, mn, mx, imn: dv.getFloat32(o, true), imx: dv.getFloat32(o + 4, true), rms: dv.getFloat32(o + 12, true)}); }
        const rawOk = rows.every(q => Math.abs(q.mn - q.imn) <= 1e-3 * Math.max(1, Math.abs(q.imn)) && Math.abs(q.mx - q.imx) <= 1e-3 * Math.max(1, Math.abs(q.imx)));
        if (!rawOk) c.rawMismatch = true;
        const err = (A, Bb) => Math.max(...rows.map(q => { const p = Math.sqrt(Math.max(0, A * A * q.m2 + 2 * A * Bb * q.m1 + Bb * Bb)); return Math.abs(p - q.rms) / Math.max(1e-30, Math.abs(q.rms)); }));
        if (rows.length && rows.some(q => q.rms > 0) && err(a, b) > 2e-3) {
          const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], v = [0, 0, 0];
          for (const q of rows) { const x = [q.m2, q.m1, 1], y = q.rms * q.rms; for (let i = 0; i < 3; i++) { v[i] += x[i] * y; for (let j = 0; j < 3; j++) M[i][j] += x[i] * x[j]; } }
          const sol = solve3(M, v);
          if (sol && sol[0] > 0) { const A2 = Math.sqrt(sol[0]), B2 = sol[1] / (2 * A2); if (err(A2, B2) < err(a, b)) { a = A2; b = B2; src = 'veriden'; } }
          if (src === 'XML') { const r0 = rows.find(q => q.rms > 0); if (r0) { const A3 = Math.sqrt(Math.max(0, r0.rms * r0.rms - b * b) / Math.max(1e-30, r0.m2)); if (err(A3, b) < err(a, b)) { a = A3; src = 'veriden'; } } }
        }
        c.scaleErr = err(a, b);
      }
      c.a = a; c.b = b; c.scaleSrc = src; return [a, b];
    }
    async function loadSync(c, per, first, n, prog) {
      const raw = await want(c, prog), [a, b] = c.a != null ? [c.a, c.b] : syncScale(c, raw, per), y = new Float64Array(n);
      for (let i = 0; i < n; i++) y[i] = raw[first + i] * a + b;
      // uygulama kendi kopyasını tutar: ham kopya bırakılır, yer sonraki geçişte kalan kanallara açılır (2 GB dosya en çok ~2 geçiş)
      if (!opts.keepRaw && rawCache.get(c) === raw) { rawCache.delete(c); rawBytes -= raw.byteLength; }
      return {y};
    }
    async function loadAsync(c) {
      const cx = c.dt === 9 || c.dt === 10, es = cx ? 72 : 40, vs = SZ[c.dt] || 4, O = c.off;
      // çevrimiçi: IBDATA0 her blok kaydında kanalın yeri; çevrimdışı: kanalın kayıtları kendi akışında art arda
      const ibS = O ? S.get(O.ib) : ib, dbS = O ? S.get(O.db) : dba, nR = O ? Math.max(0, O.eb - O.sb) : ibN, b0 = O ? O.sb : st0.bucket;
      const ibb = await ibS.all(), dv = new DataView(ibb.buffer, ibb.byteOffset, ibb.byteLength);
      const ys = [], ts = [];
      for (let r = 0; r < nR; r++) {
        const o = O ? O.pib + r * es + es - 24 : r * ibR + c.ibo + es - 24; if (o + 24 > ibb.length) break;
        const k = i64(dv, o), off = i64(dv, o + 16) + (O ? O.pdb : 0); if (k <= 0 || off < 0 || off + k * (vs + 4) > dbS.len) continue;
        const bb = await dbS.read(off, k * (vs + 4)), d2 = new DataView(bb.buffer, bb.byteOffset, bb.byteLength), base = (b0 + r) * B / fs;
        for (let i = 0; i < k; i++) {
          const t = base + d2.getFloat32(k * vs + i * 4, true); if (t < T0 - 1e-9 || t > Tend + 1e-9) continue;
          let v; const p = i * vs;
          switch (c.dt) { case 0: v = d2.getUint8(p); break; case 1: v = d2.getInt8(p); break; case 2: v = d2.getInt16(p, true); break; case 3: v = d2.getUint16(p, true); break; case 4: v = d2.getInt32(p, true); break; case 5: v = d2.getFloat32(p, true); break; case 6: v = Number(d2.getBigInt64(p, true)); break; case 7: v = d2.getFloat64(p, true); break; case 8: v = d2.getUint32(p, true); break;
            case 9: v = Math.hypot(d2.getFloat32(p, true), d2.getFloat32(p + 4, true)); break; case 10: v = Math.hypot(d2.getFloat64(p, true), d2.getFloat64(p + 8, true)); break; default: v = NaN; }
          ys.push(v * (c.scale != null ? c.scale : 1) + (c.offset || 0)); ts.push(t - T0);
        }
      }
      return {y: Float64Array.from(ys), t: Float64Array.from(ts)};
    }
    function diag() {
      const L = ['MATView Dewesoft tanılama raporu (kanal adı, birim ve ölçüm değeri içermez)', 'Kap sürümü: ' + (ms.ver || 'zip (.dxz)'), 'Blok boyu: ' + B + ' · örnekleme: ' + fs + ' Hz · blok sayısı: ' + nBlk + ' · blok baytı: ' + blockBytes + ' · IB kaydı: ' + ibR + ' × ' + ibN,
        'Olaylar: ' + ev.map(e => `tip ${e.type} (s${e.ver}) blok ${e.bucket} ofset ${e.off}`).join(' | '), 'Akışlar: ' + [...S.entries()].map(([k, v]) => k + '=' + v.len + (v.pages.length > 1 ? '/' + v.pages.length + 's' : '')).join(', '),
        'Atlanan: ' + (Object.entries(skipped).map(([k, v]) => v + ' ' + k).join(', ') || 'yok'), 'Uyarılar: ' + (warn.join(' | ') || 'yok'), '', 'Kanallar (K#: dizin türü · karar · veri tipi · bayt · async · bit · SRDiv · DBOffset · IB · dizi · ölçek kaynağı / hata):'];
      dg.forEach((g, i) => { const c = chs.find(x => x.g === g); L.push(`K${i + 1}: ${g.k} · ${g.karar || '?'} · dt=${g.dt ?? (c && c.dt != null ? c.dt + '(tahmin)' : '-')} · sz=${c && c.sz || '-'} · async=${g.async ?? '-'}/${g.asyncN ?? '-'} · bit=${g.bits ?? '-'} · srdiv=${g.srdiv ?? '-'} · dbo=${g.dbo ?? '-'} · ib=${g.ibo ?? '-'} · dizi=${g.dizi ?? '-'}${g.offline ? ' · çevrimdışı' : ''}${c && c.scaleSrc ? ` · ölçek ${c.scaleSrc} ${c.scaleErr != null ? '(rms hata ' + c.scaleErr.toExponential(1) + ')' : ''}${c.rawMismatch ? ' · ham min/maks IB ile uyuşmuyor' : ''}` : ''}`); });
      const tags = new Set(); dg.forEach(g => (g.etiketler || '').split(',').forEach(t => t && tags.add(t))); L.push('', 'Kanal tanımlarında geçen XML etiketleri: ' + [...tags].sort().join(', '));
      return L.join('\n');
    }
    return {diag, fs, blockSize: B, nBlocks: nBlk, start: T0, duration: Number.isFinite(Tend) ? Tend - T0 : null, channels: out, skipped, warn, ver: ms.ver,
      startTime: await dateOf(S), _sync: sync, _async: asy, ibR, ibN, blockBytes, size: ms.size, stats: () => ({passes, rawBytes, cached: rawCache.size})};
  }
  function solve3(M, v) {
    const A = M.map((r, i) => [...r, v[i]]);
    for (let i = 0; i < 3; i++) { let p = i; for (let r = i + 1; r < 3; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; if (Math.abs(A[i][i]) < 1e-300) return null;
      for (let r = 0; r < 3; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c < 4; c++) A[r][c] -= f * A[i][c]; } }
    return [A[0][3] / A[0][0], A[1][3] / A[1][1], A[2][3] / A[2][2]];
  }
  // kayıt başlangıç zamanı (OLE tarih: 1899-12-30'dan gün)
  async function dateOf(S) {
    for (const nm of ['DATEINFO', 'INFO_']) { const s = S.get(nm); if (!s || !s.len || s.len > 1e6) continue; const m = /<StartStoreTime\w*>([\d.,]+)</.exec(new TextDecoder().decode(await s.all())); if (m) { const d = Number(m[1].replace(',', '.')); if (d > 1000) return new Date(Date.UTC(1899, 11, 30) + d * 864e5); } }
    return null;
  }
  // src: File / Blob (önerilen: büyük dosyalar belleğe alınmaz) ya da ArrayBuffer
  async function read(src, opts) {
    const ra = mkRA(src); let ms = null, hb = null;
    try { hb = await ra.read(0, 32);
      if (hb[0] === 0x50 && hb[1] === 0x4b) { if (ra.size > 1.9e9) throw new Error('.dxz (sıkıştırılmış) dosya 1,9 GB’tan büyük; Dewesoft’ta .dxd olarak kaydedin'); ms = await zipOpen(src instanceof ArrayBuffer ? src : await src.arrayBuffer()); }
      else ms = await msOpen(ra); const up = opts && opts.prog; if (up) up(0.4);
      const r = await open(ms, opts); if (up) up(1); return r; }
    catch (e) { const m = ms; e.diag = () => ['MATView Dewesoft tanılama raporu (kanal adı ve değer içermez)', 'Hata: ' + e.message, 'Boyut: ' + ra.size, 'Başlık: ' + (hb ? asc(hb, 0, 26).replace(/[^\x20-\x7e]/g, '.') : '-'), m ? 'Akışlar: ' + [...m.streams.entries()].map(([k, v]) => k + '=' + v.len).join(', ') : 'Kap çözülemedi'].join('\n'); throw e; }
  }
  return {read, msOpen, events};
})();
