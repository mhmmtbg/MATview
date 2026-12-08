# Tüm alt grafiklerin spektrumu: Zaman'daki her alt grafik → Spektrum'da aynı sırayla alt alta; tek alt grafik düğmesi eskisi gibi
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
FAIL = []
def ok(c, m):
    if not c: FAIL.append(m); print('HATA', m)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1400, 'height': 860}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await pg.wait_for_timeout(300)
        await pg.evaluate("""async()=>{ const mk=(nm,f0)=>{const n=40000,d=new Float64Array(n); let s=7; for(let i=0;i<n;i++){ s=(s*16807)%2147483647; d[i]=3*Math.sin(2*Math.PI*f0*i/2000)+(s/2147483647-0.5);} const c=addDerived(nm,d,null); c.dtS=1/2000; c.unit='g'; return c;};
          await addToNewAxes([mk('a',24), mk('b',120)], true); await addToNewAxes([mk('c',63)]); await addToNewAxes([mk('d',250)]); S.plot.fitAll(); }""")
        n = await pg.evaluate("S.plot.axes.length"); ok(n == 3, 'üç alt grafik ' + str(n))
        await pg.click('#tb-specall'); await pg.wait_for_timeout(2500)
        r = await pg.evaluate("""[S.view, S.specPlot.axes.map(a=>a.traces.filter(t=>t.raw).map(t=>[t.label, +t.x[t.y.indexOf(Math.max(...t.y))].toFixed(0)]))]"""); print(r)
        ok(r[0] == 'spec' and len(r[1]) == 3, 'spektrum sayfasında 3 alt grafik')
        ok([[x[0] for x in a] for a in r[1]] == [['a', 'b'], ['c'], ['d']], 'alt grafik sırası ve izler korunur')
        pk = {x[0]: x[1] for a in r[1] for x in a}; ok(abs(pk['a'] - 24) <= 2 and abs(pk['b'] - 120) <= 2 and abs(pk['c'] - 63) <= 2 and abs(pk['d'] - 250) <= 2, 'tepe frekansları ' + str(pk))
        sh = await pg.evaluate("[S.specPlot.xShared(), S.specPlot.axes.map(a=>a._xt)]"); ok(sh[0] and sh[1] == [False, False, True], 'ortak frekans ekseni yalnız en altta ' + str(sh))
        inf = await pg.evaluate("document.querySelector('#spInfo').textContent"); ok('[1. grafik]' in inf and '[3. grafik]' in inf, 'bilgi metni grafik grafik')
        # tek alt grafik
        await pg.evaluate("switchView('time')"); await pg.evaluate("graphSpectrum(S.plot.axes[1])"); await pg.wait_for_timeout(1500)
        one = await pg.evaluate("S.specPlot.axes.map(a=>a.traces.filter(t=>t.raw).map(t=>t.label))"); ok(one == [['c']], 'tek alt grafik spektrumu ' + str(one))
        # Shift+tık alt grafik düğmesi → hepsi
        await pg.evaluate("switchView('time')"); await pg.wait_for_timeout(200)
        await pg.evaluate("(()=>{ const b=[...S.plot._ov.querySelectorAll('.axbar button')].find(x=>/spektrumunu hesapla/.test(x.title)); b.dispatchEvent(new MouseEvent('click',{bubbles:true, shiftKey:true})); })()"); await pg.wait_for_timeout(2500)
        ok(await pg.evaluate("S.specPlot.axes.length") == 3, 'Shift+tık: tüm alt grafikler')
        await b.close()
        if errs: print(errs); FAIL.append('js')
        if FAIL: print('specall: BAŞARISIZ', FAIL); sys.exit(1)
        print('specall: OK')
asyncio.run(main())
