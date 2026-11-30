# 2.72: alt grafik çubuğunda "Eksen aralığı" penceresi (X / Y elle, Aykırısız Y, Otomatik Y, Tüm X; Enter / Esc),
# çubuk ve pencere yarı saydam (üzerinde %75), imleç açıklama kutusu tutulup taşınır (çift tık: yerine), yarı saydam.
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
SETUP = r"""async () => {
  const n = 20000, v = new Float64Array(n); for (let i = 0; i < n; i++) v[i] = Math.sin(i / 400) * 10;
  v[5000] = 3e12; v[12000] = -7e11;   // astronomik gürültü
  const c = addDerived('gurultu', v, null); c.dtS = 1e-3; c.Tpkt = 1e-3; c.spp = 1; c.t0 = 0; c.g = null;
  clearPlot(); await addToNewAxes([c]); await sleep(200); window._ax = S.plot.axes[0]; S.plot.invalidate(); await sleep(100);
  return S.plot.axes[0].ylim[1];
}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox']); pg = await b.new_page(viewport={'width': 1500, 'height': 950}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await pg.wait_for_timeout(300)
        bad = []
        def chk(c, m):
            print(('✓ ' if c else '✗ ') + m)
            if not c: bad.append(m)
        y1 = await pg.evaluate(SETUP); chk(y1 > 1e11, 'otomatik Y gürültüyle astronomik (%g)' % y1)
        # çubuk görünür olsun: alt grafiğin üstüne gel
        box = await pg.evaluate("(() => { const r = S.plot.cv.getBoundingClientRect(), a = _ax.rect; return [r.left + a.x + a.w / 2, r.top + a.y + a.h / 2]; })()")
        await pg.mouse.move(box[0], box[1]); await pg.wait_for_timeout(150)
        op = await pg.evaluate("getComputedStyle(document.querySelector('.axbar.show')).opacity")
        chk(abs(float(op) - 0.45) < 0.05, 'çubuk yarı saydam (%s)' % op)
        await pg.click('.axbar.show button[title^="Eksen aralıklarını"]'); await pg.wait_for_selector('.axrng')
        chk(await pg.evaluate("document.activeElement.closest('.axrng') !== null"), 'pencere açıldı, X kutusunda odak')
        # Y elle: -20 … 20 (virgüllü yazım), Enter
        ins = await pg.query_selector_all('.axrng input')
        await ins[2].fill('-20'); await ins[3].fill('20,5'); await ins[3].press('Enter'); await pg.wait_for_timeout(100)
        yl = await pg.evaluate("[_ax.ylim[0], _ax.ylim[1], _ax.yAuto]")
        chk(yl[0] == -20 and yl[1] == 20.5 and yl[2] is False, 'Y elle uygulandı %s' % yl)
        await ins[0].fill('2'); await ins[1].fill('5'); await ins[1].press('Enter'); await pg.wait_for_timeout(100)
        xl = await pg.evaluate("_ax.xlim.slice()"); chk(abs(xl[0] - 2) < 1e-9 and abs(xl[1] - 5) < 1e-9, 'X elle uygulandı %s' % xl)
        yl = await pg.evaluate("_ax.ylim.slice()"); chk(yl == [-20, 20.5], 'X değişince Y korunur %s' % yl)
        # Tüm X + Otomatik Y → astronomik; Aykırısız Y → ~±10.5
        await pg.click('.axrng button:text("Tüm X")'); await pg.click('.axrng button:text("Otomatik Y")'); await pg.wait_for_timeout(100)
        a = await pg.evaluate("_ax.ylim[1]"); chk(a > 1e11, 'Otomatik Y yeniden astronomik (%g)' % a)
        await pg.click('.axrng button:text("Aykırısız Y")'); await pg.wait_for_timeout(100)
        yl = await pg.evaluate("_ax.ylim.slice()"); chk(-12 < yl[0] < -9 and 9 < yl[1] < 12, 'Aykırısız Y ±10 civarı %s' % yl)
        vals = await pg.evaluate("[...document.querySelectorAll('.axrng input')].map(i => i.value)")
        chk(abs(float(vals[3]) - yl[1]) < 1e-6, 'pencere değerleri güncel %s' % vals[:4])
        # hatalı giriş: en büyük < en küçük
        await ins[2].fill('5'); await ins[3].fill('1'); await ins[3].press('Enter'); await pg.wait_for_timeout(50)
        m = await pg.inner_text('.axrng .rmsg'); chk('Y' in m and 'büyük' in m, 'hata iletisi: ' + m)
        op1 = await pg.evaluate("getComputedStyle(document.querySelector('.axrng')).opacity"); chk(abs(float(op1) - 0.75) < 0.05, 'üzerinde / odakta %%75 (%s)' % op1)
        await pg.keyboard.press('Escape'); chk(await pg.evaluate("!document.querySelector('.axrng')"), 'Esc ile kapandı')
        # imleç: açıklama kutusunu sürükle
        r = await pg.evaluate("""(async () => { setMode && setMode('cursor'); S.plot.mode = 'cursor'; const ax = _ax; const r = S.plot.cv.getBoundingClientRect();
          return [r.left + S.plot.xPx(ax, 6), r.top + S.plot.yPx(ax, 0)]; })()""")
        await pg.mouse.click(r[0], r[1]); await pg.wait_for_timeout(100)
        bx = await pg.evaluate("(() => { const c = S.plot.cursors[0], b = c && c._box, r = S.plot.cv.getBoundingClientRect(); return b ? [r.left + b.x + b.w / 2, r.top + b.y + 6, c.x] : null; })()")
        chk(bx is not None, 'imleç kondu, kutu var')
        cx0 = bx[2]
        await pg.mouse.move(bx[0], bx[1]); await pg.mouse.down(); await pg.mouse.move(bx[0] + 120, bx[1] + 90, steps=5); await pg.mouse.up(); await pg.wait_for_timeout(100)
        st = await pg.evaluate("(() => { const c = S.plot.cursors[0]; return [c.lbl, c.x, S.plot.cursors.length]; })()")
        chk(st[0] and abs(st[0]['dx'] - 120) < 2 and abs(st[0]['dy'] - 90) < 2 and st[1] == cx0 and st[2] == 1, 'kutu taşındı, imleç yerinde %s' % st)
        nb = await pg.evaluate("(() => { const c = S.plot.cursors[0], b = c._box, r = S.plot.cv.getBoundingClientRect(); return [r.left + b.x + 10, r.top + b.y + 6]; })()")
        await pg.mouse.dblclick(nb[0], nb[1]); await pg.wait_for_timeout(100)
        chk(await pg.evaluate("!S.plot.cursors[0].lbl && S.plot.cursors.length === 1"), 'çift tık: kutu varsayılan yerde')
        chk(not errs, 'sayfa hatası yok ' + str(errs))
        await b.close()
    print('axrange:', 'OK' if not bad else f'{len(bad)} HATA'); sys.exit(1 if bad else 0)
asyncio.run(main())
