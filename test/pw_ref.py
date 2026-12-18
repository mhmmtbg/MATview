# Referans aralığı (Ref Min / Ref Max) MATView tarafı: telemetri oturumu kanallarına ref bağlanır, ağaçta ⚠, grafikte kesikli sınır
# çizgileri ve kırmızı aralık dışı işaretleri (seyrek ve yoğun görünüm), açılış özeti + Listele, Kalite denetimi, çözücü .mat'inde ad_ref tanıma,
# giriş sayfasında yalnız "Telemetri binary" kartı. Yalnız sentetik veri.
import asyncio, os
import numpy as np, scipy.io as sio
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
FAIL = []
def ok(c, m):
    if not c: FAIL.append(m); print('HATA', m)
    else: print('ok', m)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1400, 'height': 860}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await pg.wait_for_timeout(300)
        cards = await pg.evaluate("[...document.querySelectorAll('#welcome .wcard b')].map(e=>e.textContent)")
        ok('Telemetri binary' in cards and 'Binary' not in cards and not await pg.query_selector('#wBin'), 'giriş: yalnız Telemetri binary kartı ' + str(cards))
        # sahte çözücü oturumu: temp (ref 0…5, 3 örnek dışarıda), volt (yalnız üst sınır), cnt (ref yok)
        r = await pg.evaluate("""(async()=>{
          const N = 20000, temp = new Float64Array(N), volt = new Float64Array(N), cnt = new Float64Array(N);
          for (let i = 0; i < N; i++) { temp[i] = 2.5 + 2 * Math.sin(i / 500); volt[i] = 10 + Math.cos(i / 300); cnt[i] = i % 256; }
          temp[100] = 7; temp[5000] = -3; temp[15000] = 9;
          const cols = [{name: 'temp', n: N, kind: 'f64', perFrame: 1, ctx: 'frame', group: 'OBC', i: 0, ref: [0, 5], oor: 3}, {name: 'volt', n: N, kind: 'f64', perFrame: 1, ctx: 'frame', group: 'OBC', i: 1, ref: [null, 12], oor: 0}, {name: 'cnt', n: N, kind: 'f64', perFrame: 1, ctx: 'frame', group: 'OBC', i: 2, ref: null, oor: null}];
          const data = [temp, volt, cnt], g = new Float64Array(N); for (let i = 0; i < N; i++) g[i] = i;
          const client = {request: async (op, a) => op === 'rowt' ? {v: g} : {v: data[a.c]}};
          const ss = {id: 's1', label: 'kayit', T: 0.01, span: N, frames: N, t0f: 0, units: [{name: 'OBC', cols}]};
          MATViewTLM.addSessions([ss], client, []); await sleep(800);
          const f = S.files[S.files.length - 1], ch = n => f.channels.find(c => c.rest === n);
          return {t: ch('temp').ref, to: ch('temp').oorN, v: ch('volt').ref, c: ch('cnt').ref === undefined, toast: document.querySelector('#toast').textContent};
        })()"""); print(r)
        ok(r['t'] == [0, 5] and r['to'] == 3 and r['c'], 'oturum kanalına ref / oorN bağlandı, ref yoksa yok')
        ok(r['v'][1] == 12 and r['v'][0] == float('-inf'), 'tek taraflı ref (−∞ alt sınır)')  # -Infinity JSON'da None
        ok('1 parametrede referans aralığı dışı' in r['toast'], 'açılış özeti bildirimi')
        await pg.evaluate("S.open = new Set(S.files.map(f => f.id + '/OBC')); renderTree()"); await pg.wait_for_timeout(200)
        for _ in range(3):
            g = await pg.query_selector('.trow:has-text("▶")')
            if not g: break
            await g.click(); await pg.wait_for_timeout(200)
        print(await pg.evaluate("[...document.querySelectorAll('.trow')].map(e=>e.textContent)"))
        tree = await pg.evaluate("[...document.querySelectorAll('.trow')].filter(e=>e.querySelector('.refw')).map(e=>e.querySelector('.nm').textContent+'|'+e.querySelector('.refw').title)"); print(tree)
        ok(len(tree) == 1 and 'temp' in tree[0] and '3 örnek' in tree[0], 'ağaçta yalnız temp için ⚠')
        # çizim: yoğun görünüm (20000 örnek) → kırmızı pikseller; seyrek görünüm (yakınlaştır) → aralık dışı noktası
        async def red():
            return await pg.evaluate("""(()=>{ const cv = S.plot.cv || document.querySelector('#plot canvas'), x = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < x.length; i += 4) if (x[i] > 190 && x[i+1] < 80 && x[i+2] < 80) n++; return n; })()""")
        await pg.evaluate("(async()=>{ const f = S.files[S.files.length-1]; await addToNewAxes([f.channels.find(c=>c.rest==='cnt')], true); })()"); await pg.wait_for_timeout(600)
        base = await red()
        await pg.evaluate("(async()=>{ const f = S.files[S.files.length-1]; await addToNewAxes([f.channels.find(c=>c.rest==='temp')], true); })()"); await pg.wait_for_timeout(700)
        dense = await red(); print('kırmızı piksel', base, dense)
        ok(dense > base + 150, 'yoğun görünüm: ref çizgileri + işaretler')
        await pg.screenshot(path='/tmp/pw_ref_dense.png')
        await pg.evaluate("(()=>{ for (const ax of S.plot.axes) ax.xlim = [45, 55]; S.plot.invalidate(); })()"); await pg.wait_for_timeout(400)
        await pg.screenshot(path='/tmp/pw_ref_zoom.png')
        zoom = await red(); print('yakın', zoom); ok(zoom > 60, 'seyrek görünüm: t=50 s aralık dışı noktası ve sınır çizgileri')
        # Listele tablosu
        await pg.evaluate("refListDlg()"); await pg.wait_for_timeout(200)
        rows = await pg.evaluate("[...document.querySelectorAll('#mbody tbody tr')].map(e=>e.textContent)"); print(rows)
        ok(len(rows) == 2 and 'temp' in rows[0] and '3' in rows[0], 'Listele: ref tanımlı 2 kanal, aralık dışı en üstte')
        await pg.click('#mclose')
        # Kalite denetimi
        q = await pg.evaluate("(async()=>{ const f = S.files[S.files.length-1]; const r = await qualRun(f.channels); return r.map(x => x.ch.rest + ':' + x.flags.join(',') + ':' + (x.oor||0)); })()"); print(q)
        ok(any(x.startswith('temp:') and 'referans dışı 3' in x for x in q) and not any(x.startswith('volt:') and 'referans' in x for x in q), 'Kalite: referans dışı yalnız temp')
        # çözücünün yazdığı .mat biçimi: OBC.temp, OBC.temp_ref, OBC.temp_aralikDisi
        t = 2.5 + 2 * np.sin(np.arange(3000) / 200.0); t[10] = 8; t[2000:2003] = -2
        sio.savemat('/tmp/pw_ref.mat', {'OBC': {'t': np.arange(3000) * 0.01, 'temp': t, 'temp_ref': np.array([[0.0, 5.0]]), 'temp_aralikDisi': np.array([[11.0, 11.0], [2001.0, 2003.0]]), 'hiz': np.ones(3000), 'hiz_ref': np.array([[np.nan, 4.0]])}})
        await pg.set_input_files('#fileIn', '/tmp/pw_ref.mat'); await pg.wait_for_timeout(1500)
        m = await pg.evaluate("(()=>{ const f = S.files[S.files.length-1]; return f.channels.map(c => c.name + '=' + JSON.stringify(c.ref || null) + '/' + (c.oorN == null ? '' : c.oorN) + (c.refAux ? '*' : '')); })()"); print(m)
        tm = [x for x in m if x.split('=')[0].endswith('temp')]; hz = [x for x in m if x.split('=')[0].endswith('hiz')]
        ok(tm and '[0,5]/4' in tm[0], '.mat: temp_ref tanındı, aralikDisi kesimlerinden 4 örnek')
        ok(hz and '[null,4]/0' in hz[0], '.mat: NaN alt sınır → tek taraflı')
        ok(not errs, 'sayfa hatası yok ' + str(errs[:3]))
        await b.close()
asyncio.run(main())
if FAIL: print('BAŞARISIZ', len(FAIL)); raise SystemExit(1)
print('OK')
