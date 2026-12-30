# MATLAB .fig: grafik figürü (eksen + çizgi) Figür sekmesinde çizilir; GUIDE arayüzü önizlemede kalır (+ "Çizimleri göster");
# çizgisiz figürde yapı raporu; "Kanal olarak aç"; .mat miUTF8 metinde Türkçe karakter. Sentetik hgS_070000 (scipy) ile.
import asyncio, os, sys
import numpy as np, scipy.io as sio
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
FAIL = []
def ok(c, m):
    if not c: FAIL.append(m); print('HATA', m)
F = ['type', 'handle', 'properties', 'children', 'special']
def sarr(items):
    a = np.empty((len(items), 1), dtype=[(f, 'O') for f in F])
    for i, it in enumerate(items):
        for f in F: a[i, 0][f] = it.get(f, np.zeros((0, 0)))
    return a
def props(**kw):
    a = np.empty((1, 1), dtype=[(k, 'O') for k in kw])
    for k, v in kw.items(): a[0, 0][k] = v
    return a
def line(x, y, col, **kw): return {'type': 'line', 'handle': 1.0, 'properties': props(XData=np.array([x], float), YData=np.array([y], float), Color=np.array([col], float), **kw)}
def text(s): return {'type': 'text', 'handle': 2.0, 'properties': props(String=s)}
def mkfig(path, gui=False, nolines=False, two=False):
    t = np.linspace(0, 300, 601); y = 50 * np.sin(np.pi * t / 300)
    kids = [] if nolines else [line(t[t <= 100], y[t <= 100], [0.8, 0.2, 0.2], LineWidth=2.0, DisplayName='faz 1'), line(t[t >= 100], y[t >= 100], [0.2, 0.2, 0.8], LineWidth=2.0, LineStyle='--', DisplayName='faz 2'),
                                line([100.0], [50 * np.sin(np.pi / 3)], [0.2, 0.8, 0.2], LineStyle='none', Marker='o', MarkerSize=8.0, DisplayName='ayrılma')]
    kids += [text('İrtifa profili'), text('Zaman (s)'), text('İrtifa (km)')]; n = len(kids)
    axs = [{'type': 'axes', 'handle': 3.0, 'properties': props(Position=np.array([[0.13, 0.58 if two else 0.11, 0.775, 0.34 if two else 0.815]]), XLim=np.array([[0, 320.0]]), XLimMode='manual'), 'children': sarr(kids), 'special': np.array([[n - 2.0, n - 1.0, float(n), 0.0]])}]
    if two: axs.append({'type': 'axes', 'handle': 4.0, 'properties': props(Position=np.array([[0.13, 0.11, 0.775, 0.34]]), YScale='log'), 'children': sarr([line(t, np.exp(t / 100), [0, 0, 0])])})
    if gui: axs.append({'type': 'uicontrol', 'handle': 9.0, 'properties': props(Style='pushbutton', String='Çiz', Tag='pushbutton1', Position=np.array([[10, 10, 60, 20.0]]))})
    root = {'type': 'figure', 'handle': 1.0, 'properties': props(Name='A', Position=np.array([[100, 100, 800, 420.0]])), 'children': sarr(axs)}
    s = np.empty((1, 1), dtype=[(f, 'O') for f in F])
    for f in F: s[0, 0][f] = root.get(f, np.zeros((0, 0)))
    sio.savemat(path, {'hgS_070000': s}, format='5')
async def main():
    d = '/tmp/pw_fig'; os.makedirs(d, exist_ok=True)
    mkfig(d + '/A.fig', two=True); mkfig(d + '/G.fig', gui=True); mkfig(d + '/E.fig', nolines=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1300, 'height': 800}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await pg.wait_for_timeout(300)
        await pg.set_input_files('#fileIn', d + '/A.fig'); await pg.wait_for_timeout(1500)
        r = await pg.evaluate("[S.view, !!document.querySelector('#modal:not(.hidden)'), CODE.figs.map(f=>({id:f.id, rows:f.rows, cols:f.cols, ax:f.axes.map(a=>({p:a.p, t:a.title, xl:a.xlabel, yl:a.ylabel, n:a.traces.length, xlim:a.xlim, ys:a.yscale, nm:a.traces.map(t=>t.name), dash:a.traces.map(t=>!!t.dash), mk:a.traces.map(t=>t.marker)}))}))]"); print(r)
        ok(r[0] == 'fig' and not r[1], 'grafik .fig → Figür sekmesi (arayüz önizlemesi açılmadı)')
        f = r[2][0]; ok(f['id'] == 'A.fig' and f['rows'] == 2 and f['cols'] == 1, 'iki eksen alt alta')
        a0 = f['ax'][0]; ok(a0['p'] == 1 and a0['t'] == 'İrtifa profili' and a0['xl'] == 'Zaman (s)' and a0['yl'] == 'İrtifa (km)', 'başlık / eksen adları (Türkçe karakter)')
        ok(a0['n'] == 3 and a0['nm'] == ['faz 1', 'faz 2', 'ayrılma'] and a0['dash'] == [False, True, False] and a0['mk'][2] == 'o' and a0['xlim'] == [0, 320], 'çizgiler, kesikli çizgi, işaretçi, x sınırı')
        ok(f['ax'][1]['p'] == 2 and f['ax'][1]['ys'] == 'log', 'ikinci eksen ve log ölçek')
        n = await pg.evaluate("CODE.figPlots.length"); ok(n == 2, 'iki grafik çizildi')
        await pg.click('text=Kanal olarak aç'); await pg.wait_for_timeout(400)
        c = await pg.evaluate("S.files[0].channels.map(c=>[c.name, c.n, +c.dtS.toFixed(3), c.t0])"); print(c)
        ok([x[0] for x in c] == ['faz 1', 'faz 2', 'çizgi 1'] and c[0][2] == 0.5 and c[1][3] == 100, 'kanal olarak aç (işaretçi tek nokta atlandı)')
        await pg.set_input_files('#fileIn', d + '/G.fig'); await pg.wait_for_timeout(1500)
        m = await pg.evaluate("[!!document.querySelector('#modal:not(.hidden)'), document.querySelector('#mtitle') ? document.querySelector('#mtitle').textContent : '', [...document.querySelectorAll('#mfoot button')].map(b=>b.textContent)]"); print(m)
        ok(m[0] and 'arayüz' in m[1] and any('Çizimleri göster' in x for x in m[2]), 'arayüz .fig → önizleme + Çizimleri göster')
        await pg.click('#mclose'); await pg.wait_for_timeout(200)
        await pg.set_input_files('#fileIn', d + '/E.fig'); await pg.wait_for_timeout(1500)
        e = await pg.evaluate("[document.querySelector('#mtitle').textContent, document.querySelector('#mbody textarea') ? document.querySelector('#mbody textarea').value : '']"); print(e[0]); print(e[1][:200])
        ok('figür' in e[0] and 'hgS_070000' in e[1] and 'axes' in e[1] and 'İrtifa' not in e[1], 'çizgisiz figür: yapı raporu (değer yok)')
        await b.close()
        if errs: print(errs); FAIL.append('js')
        if FAIL: print('fig: BAŞARISIZ', FAIL); sys.exit(1)
        print('fig: OK')
if __name__ == '__main__': asyncio.run(main())
