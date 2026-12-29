# v3.04 (sentetik veri): izleme etiketini gizleme, yatay izleme çizgisi
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
URL = 'file://' + os.path.abspath(ROOT + 'dist/matview.html')
SETUP = """async()=>{ const fs=1000,n=4000; const mk=(nm,f,a)=>{const d=new Float64Array(n); for(let i=0;i<n;i++) d[i]=a*Math.sin(2*Math.PI*f*i/fs); const c=addDerived(nm,d,null); c.dtS=1/fs; return c;};
  for (const [k,f,a] of [['ornek_a',2,1],['ornek_b',3,2],['ornek_c',5,3]]) await addToNewAxes([mk(k,f,a)],false); S.plot.axes.forEach(ax=>{ax.xlim=[0,4]; ax.title='Başlık'; ax.ylabel='İvme (g)';}); S.plot.fitAll(); setMode('pan'); return true; }"""
async def main():
    fail = []
    def ok(c, m):
        if not c: fail.append(m); print('HATA', m)
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1400, 'height': 900}); pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(300); await pg.evaluate(SETUP); await pg.wait_for_timeout(300)
        ev = pg.evaluate; w = lambda: pg.wait_for_timeout(150)
        at = lambda i, t, f=.8: ev("([i,t,f]) => { const P = S.plot, ax = P.axes[i], r = P.cv.getBoundingClientRect(); return [r.left + P.xPx(ax, t), r.top + ax.rect.y + ax.rect.h * f]; }", [i, t, f])
        move = lambda x, y: pg.mouse.move(x, y, steps=3)
        cb = lambda: ev("S.plot._cbx.length")
        # 1) gezinirken etiket gizle / göster
        await pg.click('#tb-xhair'); await move(*await at(0, 1.0)); await w(); ok(await cb() == 3, 'varsayılan: üç etiket')
        await pg.keyboard.press('Shift+X'); await w(); ok(await cb() == 0 and await ev("S.plot.hoverX != null && S.plot.crosshair"), 'Shift+X: çizgi kalır, etiket gizli')
        await move(*await at(1, 2.0)); await w(); ok(await cb() == 0, 'imleç hareket ederken etiket görünmemeli')
        ok('y\u00a0=' in await ev("document.querySelector('#hoverinfo').textContent"), 'üstteki yazıda değer sürer')
        x, y = await at(0, 1.5); await pg.mouse.click(x, y); await move(5, 5); await w(); ok(await cb() == 3, 'sabit çizginin etiketi ayrı ayar')
        await pg.click('#tb-xopt'); await pg.click('#popm >> text=Sabit çizgilerde etiket göster'); await w()
        ok(await cb() == 0 and await ev("S.plot._pbx.length") == 0, 'sabit etiketler gizli'); ok('>X <' not in await ev("S.plot.toSVG(true)"), 'çıktıda da gizli')
        await pg.click('#popm >> text=Sabit çizgilerde etiket göster'); await pg.click('#popm >> text=Gezinirken etiket göster'); await w(); ok(await ev("S.plot.xhLab && S.plot.xhPinLab && S.specPlot.xhLab"), 'yeniden göster, tüm grafikler')
        # 2) yatay
        await pg.click('#popm >> text=Yatay'); await pg.keyboard.press('Escape'); await ev("pinsClear(S.plot)"); await pg.wait_for_timeout(500)
        x, y = await at(1, 1.0, .3); await move(x, y); await w()
        q = await ev("(() => { const P = S.plot, h = P.hoverY; return h && [P.axes.indexOf(h.ax), P.yPx(h.ax, h.y) + P.cv.getBoundingClientRect().top, P._cbx.length]; })()")
        ok(q and q[0] == 1 and abs(q[1] - y) < 1.5 and q[2] == 1, f'yatay çizgi imlecin olduğu grafikte {q} {y}')
        await pg.mouse.click(x, y); await move(5, 5); await w()
        ok(await ev("S.plot.axes.map(a => (a.hpins || []).length).join()") == '0,1,0' and await ev("S.plot.xpins.length") == 0, 'yalnız tıklanan grafikte')
        s = await ev("S.plot.toSVG(true)"); ok(s.count('>Y <') == 1 and '>X <' not in s, 'çıktıda Y değeri')
        bx = lambda: ev("(() => { const b = S.plot._pbx.find(q => q.hp), r = S.plot.cv.getBoundingClientRect(); return b && {x: r.left + b.x, y: r.top + b.y, w: b.w, h: b.h, del: b.del && [r.left + b.del[0] + b.del[2] / 2, r.top + b.del[1] + b.del[2] / 2]}; })()")
        k = await bx(); xl = await ev("S.plot.axes[1].xlim.join()"); await pg.mouse.move(k['x'] + 5, k['y'] + 5); await pg.mouse.down(); await pg.mouse.move(k['x'] - 295, k['y'] + 45, steps=5); await pg.mouse.up(); await w(); k2 = await bx()
        ok(abs(k2['x'] - k['x'] + 300) < 2 and abs(k2['y'] - k['y'] - 40) < 2 and await ev("S.plot.axes[1].xlim.join()") == xl, 'kutu sürüklenir, görünüm kaymaz')
        # etiket ve kesin değer
        await pg.mouse.dblclick(k2['x'] + 5, k2['y'] + 5); await pg.fill('#popm textarea', 'Üst sınır'); await pg.fill('#popm input[aria-label="Y değeri"]', '1,25'); await pg.click('#popm >> text=Altına Y değerini ekle'); await pg.click('#popm >> text=Tamam'); await w()
        ok(await ev("S.plot.axes[1].hpins[0].y") == 1.25, 'kesin Y'); s = await ev("S.plot.toSVG(true)"); ok('Üst sınır' in s and '>1.25<' in s, 'etiket ve değer çıktıda')
        k = await bx(); await pg.mouse.dblclick(k['x'] + 5, k['y'] + 5); await pg.fill('#popm textarea', 'olmaz'); await pg.keyboard.press('Escape'); await w(); ok(await ev("S.plot.axes[1].hpins[0].lab.t") == 'Üst sınır', 'Esc vazgeçer')
        # oturum
        js = await ev("""async () => { let out; window.showSaveFilePicker = undefined; const o = URL.createObjectURL; URL.createObjectURL = b => { out = b; return o.call(URL, b); }; await saveSession(); URL.createObjectURL = o; const t = await out.text(); pinsClear(S.plot); await loadSession(new File([t], 'a.mvs')); return S.plot.axes.map(a => (a.hpins || []).map(h => h.y + (h.lab ? h.lab.t : '')).join()).join('|'); }""")
        ok(js == '|1.25Üst sınır|', 'oturum ' + str(js)); await w()
        # ✕ siler, geri alınır; Delete; çizgiye tık
        k = await bx(); await move(k['x'] + 5, k['y'] + 5); await w(); k = await bx(); ok(k['del'], '✕ düğmesi'); await pg.mouse.click(*k['del']); await w(); ok(await ev("S.plot.hpinCount()") == 0, '✕ siler')
        await ev("S.plot.undoPinBox()"); await w(); ok(await ev("S.plot.hpinCount()") == 1, 'geri al')
        k = await bx(); await pg.wait_for_timeout(700); await pg.mouse.click(k['x'] + 5, k['y'] + 5); await pg.keyboard.press('Delete'); ok(await ev("S.plot.hpinCount()") == 0, 'Delete siler')
        x, y = await at(2, 1.0, .4); await pg.mouse.click(x, y); await pg.mouse.click(x + 90, y); ok(await ev("S.plot.hpinCount()") == 0, 'çizgiye tık kaldırır')
        # sağ eksen: tek görünür iz sağdaysa değer sağ eksenden; log eksen
        await ev("S.plot.axes[0].traces[0].yr = true; S.plot.fitAll(); 0"); await w(); x, y = await at(0, 1.0, .25); await move(x, y); await w()
        ok(await ev("(() => { const h = S.plot.hoverY; return h.yr && Math.abs(h.y - .5) < .2; })()"), 'sağ eksen değeri ' + str(await ev("JSON.stringify([S.plot.hoverY.y, S.plot.hoverY.yr])")))
        await ev("S.plot.axes[0].traces[0].yr = false; S.plot.axes[2].ylog = true; S.plot.fitAll(); 0"); await w(); x, y = await at(2, 1.0, .3); await pg.mouse.click(x, y); await w(); ok(await ev("((S.plot.axes[2].hpins || [])[0] || {}).y > 0"), 'log eksen')
        # yön seçimi Gez aracına geçirir; ilk tık sabitler
        await ev("S.plot.axes[2].ylog = false; pinsClear(S.plot); S.plot.fitAll(); setMode('zoom')"); await pg.click('#tb-xopt'); await pg.click('#popm >> text=Yatay'); await pg.keyboard.press('Escape'); x, y = await at(0, 1.0, .3); await pg.mouse.click(x, y); await pg.wait_for_timeout(500)
        ok(await ev("S.plot.mode + S.plot.hpinCount()") == 'pan1', 'yön seçince Gez aracı')
        # spektrum yeniden hesaplanınca yatay çizgiler ve etiketleri kalır; Y ölçeği değişince beklemede
        await ev("graphSpectrumAll()"); await pg.wait_for_function("S.view === 'spec' && S.specPlot.axes.length === 3"); await pg.wait_for_timeout(500)
        sp = lambda i, f: ev("([i,f]) => { const P = S.specPlot, a = P.axes[i].rect, r = P.cv.getBoundingClientRect(); return [r.left + a.x + a.w * .3, r.top + a.y + a.h * f]; }", [i, f])
        for i, f in ((0, .4), (2, .5)): await pg.mouse.click(*await sp(i, f)); await pg.wait_for_timeout(400)
        cnt = "S.specPlot.axes.map(a => (a.hpins || []).length).join()"; ok(await ev(cnt) == '1,0,1', 'spektrumda sabitle ' + await ev(cnt))
        v0 = await ev("S.specPlot.axes[2].hpins[0].lab = {t: 'Sınır'}, S.specPlot.axes[2].hpins[0].y"); await ev("graphSpectrumAll()"); await pg.wait_for_timeout(1200)
        ok(await ev(cnt) == '1,0,1' and await ev("S.specPlot.axes[2].hpins[0].y") == v0 and await ev("S.specPlot.axes[2].hpins[0].lab.t") == 'Sınır', 'yeniden hesapta kalır ' + await ev(cnt))
        y0 = await ev("$('#spY').value"); await ev("y0 => { const e = $('#spY'); e.value = [...e.options].map(o => o.value).find(v => (v === 'db') !== (y0 === 'db')); return graphSpectrumAll(); }", y0); await pg.wait_for_timeout(1200); ok(await ev(cnt) == '0,0,0', 'farklı ölçekte gösterilmez')
        await ev("y0 => { $('#spY').value = y0; return graphSpectrumAll(); }", y0); await pg.wait_for_timeout(1200); ok(await ev(cnt) == '1,0,1', 'ölçek dönünce geri gelir ' + await ev(cnt))
        await ev("pinsClear(S.specPlot); graphSpectrumAll()"); await pg.wait_for_timeout(1200); ok(await ev(cnt) == '0,0,0', 'temizlenen geri gelmez'); await ev("switchView('time')"); await w()
        # 3) ikisi: tek tıkta iki çizgi; ayarlar yeniden açılışta sürer; kapanınca hepsi kalkar
        await ev("S.plot.axes[2].ylog = false; pinsClear(S.plot); xhSet({dir: 'b'}); xhToggleLab()"); x, y = await at(1, 2.2, .35); await pg.mouse.click(x, y); await w(); ok(await ev("[S.plot.xpins.length, S.plot.hpinCount()].join()") == '1,1', 'ikisi birden')
        await pg.screenshot(path='/tmp/yatay.png')
        await pg.click('#tb-xhair'); ok(await ev("S.plot.pinCount()") == 0, 'kapanınca kalkar'); await pg.click('#tb-xhair')
        await pg.reload(); await pg.wait_for_timeout(500); ok(await ev("S.plot.crosshair && S.plot.xhDir === 'b' && !S.plot.xhLab && S.plot.xhPinLab"), 'ayar saklanır')
        ok(not errs, 'sayfa hatası ' + str(errs)); await ctx.close()
        # telefon: alt çubuktan yön ve etiket
        ctx = await b.new_context(viewport={'width': 400, 'height': 820}, has_touch=True, is_mobile=True); pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(400); await pg.evaluate(SETUP); await pg.evaluate("toggleCrosshair(true)"); await pg.wait_for_timeout(300)
        await pg.tap('#actbar >> text=Yön: Dikey'); await pg.wait_for_timeout(200); ok(await pg.evaluate("S.plot.xhDir") == 'h', 'telefon yön')
        xy = await pg.evaluate("(() => { const P = S.plot, a = P.axes[0].rect, r = P.cv.getBoundingClientRect(); return [r.left + a.x + a.w * .5, r.top + a.y + a.h * .6]; })()"); await pg.touchscreen.tap(*xy); await pg.wait_for_timeout(300)
        ok(await pg.evaluate("S.plot.hpinCount()") == 1, 'dokununca yatay çizgi'); await pg.tap('#actbar >> text=Etiketleri gizle'); await pg.wait_for_timeout(200); ok(await pg.evaluate("S.plot._pbx.length") == 0, 'telefon etiket gizle')
        await pg.screenshot(path='/tmp/yatay_m.png'); ok(not errs, 'sayfa hatası ' + str(errs)); await b.close()
    print('YATAY', 'HATA %d' % len(fail) if fail else 'TAMAM'); sys.exit(1 if fail else 0)
asyncio.run(main())
