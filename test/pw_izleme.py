# v2.97 (sentetik veri): izleme kutusu sürükleme, yalnız bir alt grafikte silme, grafik yazı boyutu
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
URL = 'file://' + os.path.abspath(ROOT + 'dist/matview.html')
SETUP = """async()=>{ const fs=1000,n=4000; const mk=(nm,f,a)=>{const d=new Float64Array(n); for(let i=0;i<n;i++) d[i]=a*Math.sin(2*Math.PI*f*i/fs); const c=addDerived(nm,d,null); c.dtS=1/fs; return c;};
  for (const [k,f,a] of [['ornek_a',2,1],['ornek_b',3,2],['ornek_c',5,3]]) await addToNewAxes([mk(k,f,a)],false); S.plot.axes.forEach(ax=>{ax.xlim=[0,4]; ax.title='Başlık'; ax.ylabel='İvme (g)';}); S.plot.fitAll(); setMode('pan'); return true; }"""
BOX = "(([i, k]) => { const P = S.plot, b = P._pbx.filter(q => q.ax === P.axes[i])[k || 0], r = P.cv.getBoundingClientRect(); return b && {x: r.left + b.x, y: r.top + b.y, w: b.w, h: b.h, X: r.left + b.X, del: b.del && [r.left + b.del[0] + b.del[2] / 2, r.top + b.del[1] + b.del[2] / 2]}; })"
async def main():
    fail = []
    def ok(c, m):
        if not c: fail.append(m); print('HATA', m)
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1400, 'height': 900}); pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(300); await pg.evaluate(SETUP); await pg.wait_for_timeout(300)
        box = lambda i, k=0: pg.evaluate(BOX, [i, k])
        at = lambda i, t, f=.8: pg.evaluate("([i,t,f]) => { const P = S.plot, ax = P.axes[i], r = P.cv.getBoundingClientRect(); return [r.left + P.xPx(ax, t), r.top + ax.rect.y + ax.rect.h * f]; }", [i, t, f])
        w = lambda: pg.wait_for_timeout(120)
        await pg.click('#tb-xhair'); x, y = await at(0, 1.0); await pg.mouse.click(x, y); await pg.mouse.move(5, 5); await w()
        ok(await pg.evaluate("S.plot._pbx.length") == 3, 'üç alt grafikte üç kutu')
        # sürükleme: yalnız ortadaki kutu taşınır, görünüm kaymaz
        a0, m0 = await box(0), await box(1); xl = await pg.evaluate("S.plot.axes[1].xlim.slice()")
        await pg.mouse.move(m0['x'] + 8, m0['y'] + 8); await pg.mouse.down(); await pg.mouse.move(m0['x'] + 208, m0['y'] + 48, steps=6); await pg.mouse.up(); await w()
        m1, a1 = await box(1), await box(0)
        ok(abs(m1['x'] - m0['x'] - 200) < 1.5 and abs(m1['y'] - m0['y'] - 40) < 1.5, f'kutu taşınmalı {m0} {m1}')
        ok(a1['x'] == a0['x'] and a1['y'] == a0['y'], 'öteki kutu yerinde'); ok(await pg.evaluate("S.plot.axes[1].xlim.slice()") == xl, 'görünüm kaymamalı')
        ok(await pg.evaluate("S.plot.xpins.length") == 1, 'sürükleme çizgi eklememeli')
        # kaydırınca çizgiye göre yeri korunur; dışarı sürüklenen kutu alt grafiğin içinde kalır
        off = m1['x'] - m1['X']; await pg.evaluate("S.plot.setXlim(S.plot.axes[0], .5, 4.5); S.plot.invalidate()"); await w(); m2 = await box(1); ok(abs(m2['x'] - m2['X'] - off) < 1.5, 'kaydırmada çizgiyle gitmeli')
        await pg.evaluate("S.plot.setXlim(S.plot.axes[0], 0, 4); S.plot.invalidate()"); await w(); m2 = await box(1)
        await pg.mouse.move(m2['x'] + 8, m2['y'] + 8); await pg.mouse.down(); await pg.mouse.move(1395, 895, steps=5); await pg.mouse.up(); await w()
        ok(await pg.evaluate("(() => { const b = S.plot._pbx.find(q => q.ax === S.plot.axes[1]), r = b.ax.rect; return b.x >= r.x && b.y >= r.y && b.x + b.w <= r.x + r.w && b.y + b.h <= r.y + r.h; })()"), 'kutu alt grafikte kalmalı')
        # “Yerini sıfırla”: otomatik yer (çift tık etiket penceresini açar)
        m2 = await box(1); xl = await pg.evaluate("S.plot.axes[1].xlim.slice()"); await pg.mouse.dblclick(m2['x'] + 8, m2['y'] + 8); await w(); await pg.click('#popm button:has-text("Yerini sıfırla")'); await pg.click('#popm button:has-text("Tamam")'); await w(); m3 = await box(1); ok(abs(m3['x'] - m0['x']) < 1.5 and abs(m3['y'] - m0['y']) < 1.5, 'yerini sıfırla'); ok(await pg.evaluate("S.plot.axes[1].xlim.slice()") == xl, 'çift tık sığdırmamalı')
        # ✕: yalnız o alt grafik
        await pg.mouse.move(m3['x'] + 8, m3['y'] + 8); await w(); m3 = await box(1); ok(m3['del'], '✕ görünmeli'); n0 = (await pg.evaluate("S.plot.toSVG(true)")).count('>X <')
        await pg.mouse.dblclick(*m3['del']); await pg.mouse.move(5, 5); await w()
        ok(await box(1) is None and await box(0) and await box(2), 'yalnız ortadaki kutu silinmeli'); ok(await pg.evaluate("S.plot.xpins.length") == 1, 'çizgi kalmalı')
        ok((await pg.evaluate("S.plot.toSVG(true)")).count('>X <') == n0 - 1, 'çıktıda da silinmeli')
        await pg.click('#toast .tact'); await w(); ok(await box(1), 'Geri al')
        # Delete tuşu, çizgiye tıkla geri getirme
        c = await box(2); await pg.mouse.click(c['x'] + 8, c['y'] + 8); await pg.keyboard.press('Delete'); await w(); ok(await box(2) is None and await box(1), 'Delete')
        await pg.wait_for_timeout(400); x, y = await at(2, 1.0, .9); await pg.mouse.click(x, y); await w(); ok(await box(2) and await pg.evaluate("S.plot.xpins.length") == 1, 'çizgiye tık kutuyu geri getirmeli')
        # hepsi silinince çizgi kalkar, geri alınca döner
        await pg.evaluate("(() => { const P = S.plot, x = P.xpins[0]; for (const a of P.axes.slice()) P.hidePinBox(a, x); })()"); ok(await pg.evaluate("S.plot.xpins.length") == 0, 'kutusuz çizgi kalkmalı')
        await pg.evaluate("S.plot.undoPinBox()"); ok(await pg.evaluate("S.plot.xpins.length") == 1, 'geri al çizgiyi getirmeli')
        # yazı boyutu: varsayılan ölçüler eskisiyle aynı
        ok(await pg.evaluate("JSON.stringify(fzM())") == '{"L":74,"LX":13,"R2":72,"RX":10,"R":18,"T":10,"TT":26,"B":40,"XL":21,"gx":26,"gl":16,"gt":16,"dx":90,"dy":40,"e":6}', 'varsayılan ölçü ' + await pg.evaluate("JSON.stringify(fzM())"))
        lg = await pg.evaluate("[S.plot.lgSize || 'm', getComputedStyle(document.querySelector('.lg, .legend, [class*=lg]') || document.body).fontSize]")
        await pg.click('#tb-font'); await pg.click('#popm button:has-text("Rapor")'); await w()
        svg = await pg.evaluate("S.plot.toSVG(true)"); ok('font-size="18"' in svg or '18px' in svg, 'SVG eksen adı 18 px'); ok(await pg.evaluate("S.plot.axes[0].rect.x") > 90, 'sol boşluk büyümeli')
        ok(lg == await pg.evaluate("[S.plot.lgSize || 'm', getComputedStyle(document.querySelector('.lg, .legend, [class*=lg]') || document.body).fontSize]"), 'lejant değişmemeli'); ok('punto' in await pg.inner_text('#popm'), 'punto bilgisi')
        # eksen yazıları tuval içinde ve sayılar eksen adına binmiyor
        for pre in ('Rapor', 'Çok büyük'):
            await pg.click(f'#popm button:has-text("{pre}")'); await w()
            r = await pg.evaluate("""(() => { const P = S.plot, out = [], L = fzM().L; const c = document.createElement('canvas').getContext('2d'); c.font = fzTick(); for (const v of ['-0.5', '-3', '−1.25']) out.push(L - 7 - c.measureText(v).width > fzM().LX + FZ.lab / 2); return out.every(Boolean); })()"""); ok(r, pre + ': sayılar eksen adına binmemeli')
        if os.environ.get('SHOT'): await pg.keyboard.press('Escape'); await pg.evaluate("S.plot.hoverX = null"); await pg.screenshot(path=os.environ['SHOT'])
        await pg.reload(); await pg.wait_for_timeout(400); ok(await pg.evaluate("FZ.lab") == 26, 'ayar saklanmalı')
        ok(not errs, 'sayfa hatası ' + str(errs)); await ctx.close()
        # dokunmatik: kutuya dokun → alttaki çubuktan yalnız o kutuyu sil; parmakla sürükle
        ctx = await b.new_context(viewport={'width': 390, 'height': 800}, has_touch=True, is_mobile=True, device_scale_factor=2); pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(300); await pg.evaluate(SETUP); await pg.evaluate("toggleCrosshair(true)"); await pg.wait_for_timeout(300)
        x, y = await pg.evaluate("(() => { const P = S.plot, ax = P.axes[0], r = P.cv.getBoundingClientRect(); return [r.left + P.xPx(ax, 1), r.top + ax.rect.y + ax.rect.h * .8]; })()"); await pg.touchscreen.tap(x, y); await pg.wait_for_timeout(500)
        b0 = await pg.evaluate(BOX, [0, 0]); ok(b0, 'dokunarak sabitleme'); cdp = await ctx.new_cdp_session(pg)
        tp = lambda t, x=0, y=0: cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [] if t == 'touchEnd' else [{'x': x, 'y': y}]})
        await tp('touchStart', b0['x'] + 20, b0['y'] + 15)
        for k in range(1, 6): await tp('touchMove', b0['x'] + 20 + 12 * k, b0['y'] + 15 + 3 * k)
        await tp('touchEnd'); await pg.wait_for_timeout(500); b1 = await pg.evaluate(BOX, [0, 0]); ok(b1['x'] - b0['x'] > 40, f'parmakla taşıma {b0} {b1}')
        await pg.touchscreen.tap(b1['x'] + 15, b1['y'] + 12); await pg.wait_for_timeout(300); await pg.click('#actbar button:has-text("Bu kutuyu sil")'); await pg.wait_for_timeout(200)
        ok(await pg.evaluate(BOX, [0, 0]) is None and await pg.evaluate(BOX, [1, 0]), 'çubuktan silme'); ok(not errs, 'mobil sayfa hatası ' + str(errs)); await b.close()
    print('izleme:', 'OK' if not fail else f'{len(fail)} HATA'); sys.exit(1 if fail else 0)
asyncio.run(main())
