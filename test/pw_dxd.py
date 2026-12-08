# Dewesoft .dxd / .dxz okuyucu: sentetik dosya (gerçek / üçüncü taraf veri yok) üretilip uygulamada açılır.
# Kapsam: sayfalı kap (bağlantılı + ___PAGES tablolu sayfalar), SETUP XML, EVENTS (başlangıç ofseti, negatif bitiş ofseti),
# senkron int16 AI (AmplScale) + float Math (DBOffset), asenkron float32 kanal (IBDATA0 kaydı + DBASDAT0), yanlış ölçeğin IB RMS'ten düzeltilmesi,
# .dxz (zip), tanılama raporunda kanal adı olmaması.
import asyncio, os, struct, sys, zipfile, math
import numpy as np
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
FAIL = []
def ok(c, m):
    if not c: FAIL.append(m); print('HATA', m)
async def launch(p):
    b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1400, 'height': 900}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await pg.wait_for_timeout(300)
    return b, pg, errs
def fin(errs, nm):
    if errs: print('JS hataları', errs); FAIL.append('js')
    if FAIL: print(nm + ': BAŞARISIZ', FAIL); sys.exit(1)
    print(nm + ': OK')

B, FS, NB = 200, 1000.0, 4                      # blok boyu, örnekleme, blok sayısı
START_OFF, STOP_OFF = 10, -100                  # kayıt: blok 0 örnek 10 → blok 4 − 100
SC0, OF0 = 0.25, -0.5                           # AI0: değer = ham·SC0·10/65536 − OF0
SC1_TRUE, SC1_XML = 2.0, 3.0                    # AI1: XML'de yanlış ölçek → IB RMS'ten bulunmalı

def build():
    rng = np.random.default_rng(3)
    n = B * NB; t = np.arange(n) / FS
    raw0 = np.round(8000 * np.sin(2 * np.pi * 7 * t) + 300 * rng.standard_normal(n)).astype('<i2')
    raw1 = np.round(5000 * np.cos(2 * np.pi * 3 * t) + 1000).astype('<i2')
    mth = (np.sin(2 * np.pi * 1.5 * t) * 4.5).astype('<f4')
    a0, a1 = SC0 * 10 / 65536, SC1_TRUE * 10 / 65536
    v0, v1 = raw0 * a0 - OF0, raw1 * a1
    # DBDATA: blok başına [AI0 int16 × B][AI1 int16 × B][Math f32 × B]
    db = b''.join(raw0[k*B:(k+1)*B].tobytes() + raw1[k*B:(k+1)*B].tobytes() + mth[k*B:(k+1)*B].tobytes() for k in range(NB))
    # asenkron kanal: blok başına 7 örnek, zaman blok başına göre (float32)
    dba = b''; ibrec = []; cum = 0; at, av = [], []
    for k in range(NB):
        ts = np.sort(rng.uniform(0, B / FS, 7)).astype('<f4'); vs = (k * 10 + np.arange(7)).astype('<f4')
        ibrec.append((7, cum + 7, len(dba))); cum += 7; dba += vs.tobytes() + ts.tobytes()
        at += list(k * B / FS + ts.astype(float)); av += list(vs.astype(float))
    # IBDATA0: kayıt = AI0(16) AI1(16) Math(16) Async(40) = 88 bayt
    ib = b''
    for k in range(NB):
        rec = b''
        for raw, a, b in ((raw0, a0, -OF0), (raw1, a1, 0.0)):
            r = raw[k*B:(k+1)*B].astype(float); v = r * a + b
            rec += struct.pack('<4f', r.min(), r.max(), r.mean(), math.sqrt((v * v).mean()))
        m = mth[k*B:(k+1)*B].astype(float); rec += struct.pack('<4f', m.min(), m.max(), m.mean(), math.sqrt((m * m).mean()))
        nn, cu, off = ibrec[k]; rec += struct.pack('<4f3q', 0, 0, 0, 0, nn, cu, off)
        ib += rec
    def och(idx, name, unit, extra, dbo=None, ibo=None):
        oi = '<OnlineInfo>' + (f'<DBOffset>{dbo}</DBOffset>' if dbo is not None else '') + (f'<IBStream Level="0"><Offset>{ibo}</Offset></IBStream>' if ibo is not None else '<IBStream Level="0"></IBStream>') + '</OnlineInfo>'
        return f'<OutputChannel><Name>{name}</Name><Unit>{unit}</Unit><Used>True</Used><Index>{idx}</Index>{extra}{oi}</OutputChannel>'
    xml = ('<?xml version="1.0" encoding="UTF-8"?>\r\n<DataFileSetup><System><DewesoftSetup><Devices><StartStoreTime>45000.5</StartStoreTime>'
        f'<SampleRate>{FS:g}</SampleRate><BlockSize>{B}</BlockSize>'
        '<Device Type="AI"><Slot Index="0">' + och('AI;0', 'ivme_x', 'g', '<BitsLog>16</BitsLog>', None, 0) + f'<AmplScale>{SC0}</AmplScale><AmplOffset>{OF0}</AmplOffset></Slot>'
        '<Slot Index="1">' + och('AI;1', 'ivme_y', 'g', '<BitsLog>16</BitsLog>', 2 * B, 16) + f'<AmplScale>{SC1_XML}</AmplScale><AmplOffset>0</AmplOffset></Slot></Device></Devices>'
        '<Math><Math Type="Formula" Index="2"><Name>MOD</Name>' + och('Math;2;0;f', 'formul', 'V', '<DataType>5</DataType>', 4 * B, 32)
        + och('Math;2;0;a', 'tepe', 'g', '<DataType>5</DataType><Async>True</Async>', None, 48) + '</Math></Math>'
        '<StoredChannels><Channel Index="AI;0"><AsyncSamples>0</AsyncSamples></Channel><Channel Index="AI;1"><AsyncSamples>0</AsyncSamples></Channel>'
        '<Channel Index="Math;2;0;f"><AsyncSamples>0</AsyncSamples></Channel><Channel Index="Math;2;0;a"><AsyncSamples>28</AsyncSamples></Channel></StoredChannels>'
        '</DewesoftSetup></System></DataFileSetup>\r\n').encode()
    def evrec(typ, bucket, off): return struct.pack('<i', typ) + b'\x86EventS' + struct.pack('<iii', 7, bucket, off) + bytes(24) + b'\x87EventS'
    ev = struct.pack('<i', 2) + evrec(1, 0, START_OFF) + evrec(2, NB, STOP_OFF) + b'\xff\xff\xff\xff'
    streams = [('SETUP', xml, 'link', 0x200), ('EVENTS', ev, 'link', 0x400), ('DBDATA', db, 'table', 0x800), ('IBDATA0', ib, 'table', 0x100), ('DBASDAT0', dba, 'link', 0x80)]
    return streams, dict(v0=v0, v1=v1, mth=mth.astype(float), at=np.array(at), av=np.array(av))

def write_dxd(path, streams):
    W = 46; out = bytearray(b'MULTI_STREAM_FILE_VER02106'.ljust(0x200, b'\0')); pages = []   # (sid, off)
    def ent(pos, name, first, last, szl, npx, cap): return struct.pack('<q8sqqIiB I B', pos, name.encode().ljust(8, b'\0'), first, last, szl, npx, 0, cap, 0)
    meta = []
    allst = streams + [('___PAGES', None, 'link', 0x400)]
    def put(sid, data, mode, cap):
        chunks = [data[i:i+cap] for i in range(0, len(data), cap)] or [b'']; offs = []
        for i, ch in enumerate(chunks):
            off = len(out); offs.append(off); out.extend(b'PAG1' + struct.pack('<I', i) + bytes(16) + struct.pack('<II', sid, len(ch) if mode == 'table' else 0) + ch.ljust(cap, b'\0'))
        for i, off in enumerate(offs):
            prev, nxt = (-2, -2) if mode == 'table' else (offs[i-1] if i else -1, offs[i+1] if i + 1 < len(offs) else -1)
            struct.pack_into('<qq', out, off + 8, prev, nxt)
            if mode == 'table': pages.append((sid, off))
        return offs[0], offs[-1], len(chunks[-1]), len(chunks) - 1
    for sid, (nm, data, mode, cap) in enumerate(streams): meta.append((nm, cap) + put(sid, data, mode, cap))
    pt = struct.pack('<II', 1, len(pages)) + b''.join(struct.pack('<Iq', s, o) for s, o in pages)
    meta.append(('___PAGES', 0x400) + put(len(streams), pt, 'link', 0x400))
    idx = struct.pack('<I', len(meta)) + b''.join(ent(4 + i * W, nm, f, l, szl, npx, cap) for i, (nm, cap, f, l, szl, npx) in enumerate(meta))
    f0, l0, szl, npx = put(len(meta) + 1, idx, 'link', 0x800)
    out[0x7e:0x7e + W] = ent(0x7e, '___INDEX', f0, l0, szl, npx, 0x800)
    open(path, 'wb').write(out)

async def main():
    streams, ref = build(); d = '/tmp/pw_dxd'; os.makedirs(d, exist_ok=True)
    write_dxd(d + '/sentetik.dxd', streams)
    with zipfile.ZipFile(d + '/sentetik.dxz', 'w') as z:
        for nm, data, _, _ in streams: z.writestr(nm, data)
    async with async_playwright() as p:
        b, pg, errs = await launch(p)
        for fn in ('sentetik.dxd', 'sentetik.dxz'):
            await pg.set_input_files('#fileIn', d + '/' + fn); await pg.wait_for_timeout(1500)
        r = await pg.evaluate("""async()=>{ const out={}; for (const f of S.files) { const o={}; for (const c of f.channels) { await ensureLoaded(c); o[c.name]={n:c.n, dt:c.dtS, t0:c.t0, unit:c.unit, dev:c.dev, y:Array.from(c.data)}; } out[f.name]={ch:o, diag:f.dxd.diag(), dur:f.dxd.duration, start:f.dxd.start, t:f.startTime && f.startTime.toISOString()}; } return out; }""")
        s0, s1 = START_OFF, NB * B + STOP_OFF
        for fn in ('sentetik.dxd', 'sentetik.dxz'):
            R = r[fn]; C = R['ch']; print(fn, sorted(C), R['dur'], R['t'])
            ok(set(C) == {'ivme_x', 'ivme_y', 'MOD/formul', 'MOD/tepe'}, fn + ': kanal adları (modül öneki)')
            ok(abs(R['dur'] - (s1 - s0) / FS) < 1e-9 and abs(R['start'] - s0 / FS) < 1e-12, fn + ': kayıt süresi olaylardan')
            for nm, key in (('ivme_x', 'v0'), ('ivme_y', 'v1'), ('MOD/formul', 'mth')):
                y = np.array(C[nm]['y']); e = ref[key][s0:s1]
                ok(C[nm]['n'] == s1 - s0 and abs(C[nm]['dt'] - 1 / FS) < 1e-12 and np.max(np.abs(y - e)) < 1e-6 * max(1, np.max(np.abs(e))), f'{fn}: {nm} değerleri (en büyük fark {np.max(np.abs(y - e)):.2e})')
            ok(C['ivme_x']['unit'] == 'g' and C['ivme_x']['dev'] == 'Senkron' and C['MOD/formul']['dev'] == 'MOD', fn + ': birim / grup')
            # asenkron: pencere içindeki örnekler, düzenli ızgaraya aradeğerlenmiş; uçlar ve değer aralığı tutmalı
            m = (ref['at'] >= s0 / FS) & (ref['at'] <= s1 / FS); y = np.array(C['MOD/tepe']['y'])
            ok(abs(C['MOD/tepe']['t0'] - (ref['at'][m][0] - s0 / FS)) < 1e-6 and abs(y[0] - ref['av'][m][0]) < 1e-6 and y.min() >= ref['av'][m].min() - 1e-6 and y.max() <= ref['av'][m].max() + 1e-6, fn + ': asenkron kanal')
            dg = R['diag']; print(dg.split('\n')[0:3])
            ok(not any(w in dg for w in ('ivme', 'formul', 'tepe', 'MOD')), fn + ': tanılama raporunda kanal / modül adı yok')
            ok('ölçek veriden' in dg and 'ölçek XML' in dg, fn + ': yanlış XML ölçeği IB RMS ile düzeltildi')
        # tür süzgeci kanal gizleyince ağaçta açıkça yazar; "Süzgeci kaldır" hepsini geri getirir
        hid = await pg.evaluate("(()=>{ const c=S.files[0].channels.find(c=>c.name==='ivme_x'); S.kinds.add(c.kind); renderChips(); renderTree(); return [...document.querySelectorAll('.thid')].map(e=>e.textContent); })()"); print('gizli', hid)
        ok(len(hid) >= 1 and 'süzgeç nedeniyle gizli' in hid[0], 'süzgeçte gizlenen kanal satırı')
        await pg.click('.thid button'); n = await pg.evaluate("[S.kinds.size, document.querySelectorAll('.thid').length]"); ok(n == [0, 0], 'süzgeç kaldırıldı ' + str(n))
        # büyük dosya yolu: Blob'tan rastgele erişim, küçük bellek payı ve küçük parça → birden çok geçiş, sayfa sınırını aşan parçalar
        import base64
        b64 = base64.b64encode(open(d + '/sentetik.dxd', 'rb').read()).decode()
        g = await pg.evaluate('''async(b64)=>{ const bin=atob(b64), u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i);
          const r=await DXD.read(new Blob([u]), {budget: 3000, chunk: 1000}); const out={};
          for (const c of r.channels.filter(c=>c.kind==='sync')) { const L=await c.load(); out[c.name]=Array.from(L.y); }
          const a=r.channels.find(c=>c.kind==='async'); const La=await a.load(); return {out, st:r.stats(), an:La.y.length}; }''', b64)
        print('blob yolu', g['st'], g['an'])
        for nm, key in (('ivme_x', 'v0'), ('ivme_y', 'v1'), ('MOD/formul', 'mth')):
            y = np.array(g['out'][nm]); e = ref[key][s0:s1]; ok(len(y) == len(e) and np.max(np.abs(y - e)) < 1e-6 * max(1, np.max(np.abs(e))), 'Blob yolu: ' + nm)
        ok(g['st']['passes'] >= 2 and g['st']['rawBytes'] == 0, 'Blob yolu: küçük bellek payıyla çok geçiş, teslimden sonra ham kopya bırakıldı ' + str(g['st']))
        await b.close(); fin(errs, 'dxd')
asyncio.run(main())
