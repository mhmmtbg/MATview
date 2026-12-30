# v3.07 (sentetik veri): .fig çizgisini kanala çevirme — X'te tekrar, NaN, geri giden damga, ters yön, üst üste kayıt
import asyncio, os, sys
import numpy as np, scipy.io as sio
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pw_fig import F, props, sarr, ROOT
fail = []
def ok(c, m):
    if not c: fail.append(m); print('HATA', m)
fy = lambda t: np.sin(2 * np.pi * 3 * (t - t[0])) + .1
n = 20000; tu = np.arange(n) / 10000.
C = {}   # ad: (x, y)
C['single'] = ((1000 + tu).astype(np.float32), fy(tu))                       # adım 1e-4, single çözünürlük 6e-5
C['single tekrar'] = ((5000 + tu).astype(np.float32), fy(tu))                # çözünürlük 4,9e-4 → ~5 örnek aynı damga
C['yuvarlak'] = (np.round(tu, 3), fy(tu))
C['paket'] = (np.floor(np.arange(n) / 8) * 8e-4, fy(tu))
x = tu.copy(); x[500] = x[499]; C['tek tekrar'] = (x, fy(tu))
x = tu.copy(); y = fy(tu); x[9000:9100] = np.nan; y[9000:9100] = np.nan; C['NaN'] = (x, y)
x = tu.copy(); x[-3:] = np.nan; C['son NaN'] = (x, fy(tu))
x = tu.copy(); x[7000] = 1e6; x[8000] = 0; C['fırlayan'] = (x, fy(tu))
x = tu.copy(); x[1::50], x[2::50] = tu[2::50].copy(), tu[1::50].copy(); y = fy(tu); y[1::50], y[2::50] = fy(tu)[2::50].copy(), fy(tu)[1::50].copy(); C['karışık'] = (x, y)
C['ters'] = (tu[::-1], fy(tu)[::-1])
C['iki kayıt'] = (np.r_[tu, tu], np.r_[fy(tu), 2 * fy(tu)])
u = np.linspace(0, 1, 500); C['çevrim'] = (np.r_[u, u[::-1][1:]], np.r_[u ** 2, np.sqrt(u[::-1][1:])])
C['basamak'] = (np.repeat([0., 1, 3, 4, 5, 6], 2)[1:], np.repeat([1., 2, 3, 4, 5, 6], 2)[:-1])
C['düzgün'] = (tu, fy(tu)); C['dikey'] = ([5., 5.], [0., 1.])
def fig(path, items):
    L = lambda k, x, y: {'type': 'line', 'handle': 1.0, 'properties': props(XData=np.asarray(x)[None, :], YData=np.asarray(y, float)[None, :], DisplayName=k)}
    ax = {'type': 'axes', 'handle': 3.0, 'properties': props(YScale='linear'), 'children': sarr([L(k, x, y) for k, (x, y) in items])}
    root = {'type': 'figure', 'handle': 1.0, 'properties': props(Name='X'), 'children': sarr([ax])}
    s = np.empty((1, 1), dtype=[(f, 'O') for f in F])
    for f in F: s[0, 0][f] = root.get(f, np.zeros((0, 0)))
    sio.savemat(path, {'hgS_070000': s}, format='5')
async def main():
    fig('/tmp/figx.fig', C.items()); fig('/tmp/figv.fig', [('dikey', C['dikey'])])
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1300, 'height': 800}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await pg.wait_for_timeout(300)
        await pg.set_input_files('#fileIn', '/tmp/figx.fig'); await pg.wait_for_function("CODE.figs.length === 1"); await pg.wait_for_timeout(400)
        await pg.click('text=Kanal olarak aç'); await pg.wait_for_timeout(400); print(await pg.evaluate("document.querySelector('#toast') ? document.querySelector('#toast').textContent : ''"))
        R = {r[0]: r for r in await pg.evaluate("Promise.all(S.files[0].channels.map(async c => { const d = await c.binLoad(); return [c.name, c.n, c.dtS, c.t0, [...d].map(v => isNaN(v) ? null : v)]; }))")}
        print({k: (v[1], v[2], v[3]) for k, v in R.items()})
        def curve(k, t0=0., amp=1., tol=.02, N=n):
            if k not in R: ok(False, k + ' yok'); return
            _, m, dt, x0, d = R[k]; d = np.array([np.nan if v is None else v for v in d]); t = x0 + np.arange(m) * dt - t0; e = np.nanmax(np.abs(d - amp * (np.sin(2 * np.pi * 3 * t) + .1)))
            ok(e < tol and abs(m - N) <= 2 and abs(dt - 1e-4) < 2e-8, f'{k}: hata {e:.4f} n {m} dt {dt}')
        curve('single', 1000); curve('single tekrar', 5000); curve('yuvarlak'); curve('paket'); curve('tek tekrar'); curve('son NaN', N=n - 3); curve('fırlayan'); curve('karışık'); curve('ters'); curve('NaN'); curve('düzgün', tol=1e-9)
        for k in ('single', 'single tekrar', 'yuvarlak', 'paket', 'düzgün', 'ters'): ok(k in R and np.array_equal(np.array(R[k][4]), fy(tu)), k + ': örnekler değişmemeli')
        nn = [i for i, v in enumerate(R['NaN'][4]) if v is None]; ok(len(nn) == 100 and nn[0] == 9000, f'NaN boşluğu {len(nn)}')
        curve('iki kayıt (1)'); curve('iki kayıt (2)', amp=2); ok('iki kayıt (3)' not in R, 'iki parça')
        c1, c2 = R.get('çevrim (1)'), R.get('çevrim (2)'); ok(c1 and c2 and abs(c1[4][250] - (250 * c1[2]) ** 2) < 1e-3 and abs(c2[4][250] - np.sqrt(250 * c2[2])) < 3e-3, 'çevrim eğrisi iki dal')
        ok([R['basamak'][4][i] for i in range(R['basamak'][1])] == [1, 2, 2, 3, 4, 5, 6][:R['basamak'][1]] or R['basamak'][4][1] == 2, 'basamak ' + str(R['basamak'][4])); ok('dikey' not in R, 'dikey çizgi atlanır')
        # kanal gerçekten çizilir; hiç aktarılamayan figürde neden yazar
        await pg.evaluate("(async () => { await addToNewAxes([S.files[0].channels[1]]); switchView('time'); })()"); await pg.wait_for_timeout(400); ok(await pg.evaluate("S.plot.axes.some(a => a.traces.length)"), 'çizildi')
        await pg.set_input_files('#fileIn', '/tmp/figv.fig'); await pg.wait_for_function("CODE.figs.length === 2"); await pg.wait_for_timeout(300); await pg.click('text=Kanal olarak aç'); await pg.wait_for_timeout(200)
        ok('dikey çizgi' in await pg.evaluate("document.body.innerText"), 'neden yazar'); ok(not errs, str(errs)); await b.close()
    print('FİGX', 'HATA %d' % len(fail) if fail else 'TAMAM'); sys.exit(1 if fail else 0)
if __name__ == '__main__': asyncio.run(main())
