# v2.98 (sentetik veri): izleme etiketi, lejantta katman / ad düzenleme, spektrum görünümünün eşitlenmesi, ref denetimi anahtarı
import asyncio, json, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
URL = 'file://' + os.path.abspath(ROOT + 'dist/matview.html')
SETUP = """async()=>{ const fs=1000,n=40000; let q=1; const rnd=()=>{q=(q*16807)%2147483647;return q/2147483647-.5}; window.mk=(nm,f,a)=>{const d=new Float64Array(n); for(let i=0;i<n;i++) d[i]=a*Math.sin(2*Math.PI*f*i/fs)+rnd(); const c=addDerived(nm,d,null); c.dtS=1/fs; c.kind='vib'; c.unit='g'; return c;};
  window.A=mk('ornek_a',20,1); window.B=mk('ornek_b',50,2); window.C=mk('ornek_c',90,3); await addToNewAxes([A],true); await addToAxes(activeAxes(),[B]); await addToAxes(activeAxes(),[C]); S.plot.fitAll(); S.plot.setXlim(S.plot.axes[0],0,4); setMode('pan'); return true; }"""
async def main():
    fail = []
    def ok(c, m):
        if not c: fail.append(m); print('HATA', m)
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1400, 'height': 900}); pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); ev = pg.evaluate; w = lambda t=150: pg.wait_for_timeout(t)
        await pg.goto(URL); await w(300); await ev(SETUP); await w(300)
        names = "S.plot.axes[0].traces.map(t => t.ch.name).join()"; rows = "[...document.querySelectorAll('#v-time .lrow .nm')].map(e => e.textContent).join()"
        # son eklenen: etkin, lejantta üstte, önde çizilir
        ok(await ev(names) == 'ornek_c,ornek_b,ornek_a' and await ev("activeTrace().ch.name") == 'ornek_c', 'son eklenen etkin ' + await ev(names)); ok(await ev(rows) == 'ornek_c,ornek_b,ornek_a', 'lejant sırası')
        ok(await ev("S.plot.zorder(S.plot.axes[0]).map(t => t.ch.name).pop()") == 'ornek_c', 'üstteki en son (önde) çizilir'); cols = await ev("S.plot.axes[0].traces.map(t => t.ch.name + t.color).sort().join()")
        # sürükleyerek katman: c en alta
        await pg.locator('#v-time .lrow').nth(0).drag_to(pg.locator('#v-time .lrow').nth(2), target_position={'x': 40, 'y': 15}); await w()
        ok(await ev(names) == 'ornek_b,ornek_a,ornek_c', 'sürükleme ' + await ev(names)); ok(await ev("S.plot.axes.length") == 1 and not await pg.query_selector('#dz') and not await pg.query_selector('.pov.drg'), 'sürükleme temiz bitmeli')
        ok(await ev("S.plot.axes[0].traces.map(t => t.ch.name + t.color).sort().join()") == cols and await ev("activeTrace().ch.name") == 'ornek_c', 'renkler ve etkin iz korunur')
        px = """(() => { const P = S.plot, c = P.toPNG(1, true), g = c.getContext('2d'), n = {}; const d = g.getImageData(0, 0, c.width, c.height).data; for (const t of P.axes[0].traces) { const h = parseInt(t.color.slice(1), 16); let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === h >> 16 && d[i + 1] === (h >> 8 & 255) && d[i + 2] === (h & 255)) k++; n[t.ch.name] = k; } return n; })()"""
        n0 = await ev(px); await pg.click('#toast .tact'); await w(); ok(await ev(names) == 'ornek_c,ornek_b,ornek_a', 'geri al'); n1 = await ev(px); ok(n1['ornek_c'] > n0['ornek_c'] * 1.2, f'öne gelen iz çıktıda daha çok görünmeli {n0} {n1}')
        await pg.locator('#v-time .lrow').nth(2).click(button='right'); await pg.click('#ctxm button:has-text("En öne getir")'); await w(); ok(await ev(names) == 'ornek_a,ornek_c,ornek_b', 'menü: en öne')
        # lejanttan ad: çift tık, her yerde eşitlenir; Esc vazgeçer
        await ev("graphSpectrumAll()"); await w(900); await ev("switchView('time')"); await w(300)
        await pg.locator('#v-time .lrow .nm').nth(0).dblclick(); await w(300); ok(await pg.query_selector('.lren'), 'çift tık düzenleme açmalı'); ok(await ev("A && S.plot.axes[0].traces.every(t => t.visible)"), 'çift tık gizlememeli')
        await pg.fill('.lren', 'yeni_ad'); await pg.keyboard.press('Enter'); await w(300)
        ok(await ev("A.name") == 'yeni_ad' and 'yeni_ad' in await ev(rows), 'ad değişmeli'); ok(await ev("S.specPlot.axes[0].traces.some(t => t.label === 'yeni_ad') && !S.specPlot.axes[0].traces.some(t => /ornek_a/.test(t.label))"), 'spektrum adı eşitlenmeli')
        await pg.focus('#v-time .lrow'); await pg.keyboard.press('F2'); await pg.fill('.lren', 'olmaz'); await pg.keyboard.press('Escape'); await w(); ok(await ev("A.name") == 'yeni_ad', 'Esc vazgeçmeli')
        await pg.locator('#v-time .lrow .nm').nth(1).click(); await w(500); ok(await ev("S.plot.axes[0].traces[1].visible") is False, 'tek tık gizler'); await pg.locator('#v-time .lrow .nm').nth(1).click(); await w(500); ok(await ev("S.plot.axes[0].traces[1].visible") and not await pg.query_selector('.lren'), 'ayrı tıklar düzenleme açmaz')
        # spektrum görünümü: sonradan değişen kalınlık / renk / sıra aktarılır, elle verilen korunur
        await ev("(() => { const a = S.plot.axes[0].traces; a[0].width = 3; a[0].color = '#123456'; a[0].autoColor = false; layerMove(S.plot, S.plot.axes[0], a[0], a[2], true); })()"); await ev("switchView('spec')"); await w()
        r = await ev("S.specPlot.axes[0].traces.map(t => [t.label, t.width, t.color])"); ok(r[2] == ['yeni_ad', 3, '#123456'] and [x[0] for x in r] == (await ev(names)).split(','), 'spektrum görünümü ' + str(r))
        await ev("S.specPlot.axes[0].traces[2].width = 1.5; switchView('time'); switchView('spec')"); ok(await ev("S.specPlot.axes[0].traces[2].width") == 1.5, 'spektrumda elle verilen korunur')
        await pg.focus('#v-spec .lrow'); await pg.keyboard.press('F2'); old = await ev("S.specPlot.axes[0].traces[0].label"); await pg.fill('.lren', 'spk_ad'); await pg.keyboard.press('Enter'); await w(300); ok('spk_ad' in await ev(names) and old not in await ev(names), 'spektrumdan ad değişimi zamana geçmeli')
        # yoğun log çizim: sütun ve çizgi kesimi birleşik (SVG'de tek parçalar), nokta kaybı yok
        ok(await ev("S.specPlot.toSVG(true).length > 1000"), 'spektrum SVG')
        # izleme etiketi
        await ev("switchView('time')"); await ev("addToNewAxes([mk('ornek_d',10,1)],false)"); await w(400); await ev("S.plot.setXlim(S.plot.axes[0],0,4); S.plot.invalidate()"); await pg.click('#tb-xhair'); await w()
        at = lambda i, t: ev("([i,t]) => { const P = S.plot, ax = P.axes[i], r = P.cv.getBoundingClientRect(); return [r.left + P.xPx(ax, t), r.top + ax.rect.y + ax.rect.h * .85]; }", [i, t])
        await pg.mouse.click(*(await at(0, 1.0))); await w()
        bx = lambda i: ev("(i) => { const P = S.plot, b = P._pbx.find(q => q.ax === P.axes[i]), r = P.cv.getBoundingClientRect(); return {x: r.left + b.x, y: r.top + b.y, w: b.w, h: b.h, ed: b.ed && [r.left + b.ed[0] + b.ed[2] / 2, r.top + b.ed[1] + b.ed[2] / 2]}; }", i)
        q = await bx(0); await pg.mouse.dblclick(q['x'] + 8, q['y'] + 8); await w(); await pg.keyboard.type('Ateşleme anı'); await w(); svg = await ev("S.plot.toSVG(true)")
        ok(svg.count('Ateşleme anı') == 2 and '>X <' not in svg and '>Y <' not in svg, 'yalnız etiket, iki alt grafikte')
        await pg.click('#popm label:has-text("parametre değerlerini")'); await w(); svg = await ev("S.plot.toSVG(true)"); ok(svg.count('Ateşleme anı') == 2 and svg.count('>X <') == 2 and '>Y <' in svg, 'etiket + değerler')
        if os.environ.get('SHOT'): await pg.screenshot(path=os.environ['SHOT'])
        await pg.keyboard.press('Escape'); await w(); ok('Ateşleme' not in await ev("S.plot.toSVG(true)") and not await pg.query_selector('#popm'), 'Esc vazgeçer')
        q = await bx(1); await pg.mouse.move(q['x'] + 8, q['y'] + 8); await w(); q = await bx(1); await pg.mouse.click(*q['ed']); await w(); await pg.click('#popm label:has-text("Tüm alt")'); await pg.fill('.pinta', 'yalnız burada'); await pg.focus('.pinta'); await pg.keyboard.press('Enter'); await w()
        svg = await ev("S.plot.toSVG(true)"); ok(svg.count('yalnız burada') == 1 and svg.count('>X <') == 1, 'tek alt grafikte etiket')
        # oturum: çizgi ve etiketler geri gelir
        js = await ev("async () => { let o = null; const sb = saveBlob; saveBlob = async b => { o = await b.text(); return true; }; try { await saveSession(); } finally { saveBlob = sb; } return o; }"); ord0 = await ev("S.plot.axes[0].traces.map(t => t.ch.name).join()")
        await ev("async js => { pinsClear(S.plot); toggleCrosshair(false); await loadSession(new File([js], 'o.json')); }", js); await w(500); ok('yalnız burada' in await ev("S.plot.toSVG(true)") and await ev("S.plot.crosshair"), 'oturumdan etiket'); ok(await ev(names) == ord0, 'oturumdan katman sırası')
        # çizgiye tık + geri al etiketi de geri getirir
        await pg.mouse.move(5, 5); await pg.mouse.click(*(await at(1, 1.0))); await w(); ok(await ev("S.plot.xpins.length") == 0, 'çizgi kalkar'); await pg.click('#toast .tact'); await w(); ok('yalnız burada' in await ev("S.plot.toSVG(true)"), 'geri al etiketi getirir')
        # ref denetimi anahtarı
        await ev("D => 0", 0); await ev("(() => { A.ref = [-.2, .2]; A.oorN = 5; renderTree(); S.plot.invalidate(); })()"); ok('ref max' in await ev("S.plot.toSVG(true)"), 'ref çizgisi')
        await pg.click('#btnSet'); await pg.click('#btnRef'); await w(); ok('ref max' not in await ev("S.plot.toSVG(true)") and await ev("refSummary([{channels: [A]}])") is None and 'kapalı' in await ev("$('#btnRef').textContent"), 'ref kapalı')
        ok(not any('referans' in f for f in await ev("qualMetrics(A).then(r => r.flags)")), 'kalitede ref yok')
        await ev("tlmEnsure()"); await pg.wait_for_function("TLM.ready"); ok(await ev("TLM.win.document.querySelector('#s_refCheck').checked") is False, 'telemetri ayarı eşit')
        await ev("(() => { const e = TLM.win.document.querySelector('#s_refCheck'); e.checked = true; e.dispatchEvent(new Event('change')); })()"); ok(await ev("refOn()") and 'ref max' in await ev("S.plot.toSVG(true)"), 'telemetriden açınca')
        # .mat kaydederken ref seçeneği; geri açınca tanınır; vazgeçince kaydedilmez
        SAVE = "async on => { let out = null; const sb = saveBlob; saveBlob = async b => { out = b; return true; }; try { const p = matSelExport([A, B]); await sleep(150); const c = $('#refMatCk'); if (on == null) { $('#mclose').click(); await p; return out === null; } c.checked = on; $('#mfoot .primary').click(); await p; const m = await MAT.open(new File([out], 'x.mat')); const o = {}; for (const v of m.vars) o[v.name] = [v.dims.join('x'), v.dims[0] * v.dims[1] < 3 ? [...await MAT.load(m, v)] : 0]; window._mat = out; return o; } finally { saveBlob = sb; } }"
        await ev("A.oorN = null"); r = await ev(SAVE, True); an = await ev("sanitizeName(A.name)"); ok(r.get(an + '_ref') == ['1x2', [-.2, .2]] and an + '_aralikDisi' in r and not any('ornek_b_ref' in k for k in r), 'ref yazılır ' + str(list(r)))
        r = await ev(SAVE, False); ok(an in r and not any(k.endswith('_ref') or 'aralikDisi' in k for k in r), 'ref yazılmaz ' + str(list(r))); ok(await ev(SAVE, None), 'vazgeç kaydetmez')
        ok(await ev("async () => { let n = 0; const o = modal; modal = function () { n++; return o.apply(this, arguments); }; const r = await refAsk([B]); modal = o; return r && !n; }"), 'ref yoksa sorulmaz')
        ok(not errs, 'sayfa hatası ' + str(errs)); await ctx.close()
        # dokunmatik: ≡ ile katman, çubuktan etiket
        ctx = await b.new_context(viewport={'width': 390, 'height': 800}, has_touch=True, is_mobile=True, device_scale_factor=2); pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); ev = pg.evaluate
        await pg.goto(URL); await pg.wait_for_timeout(300); await ev(SETUP); await pg.wait_for_timeout(500); cdp = await ctx.new_cdp_session(pg)
        tp = lambda t, x=0, y=0: cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [] if t == 'touchEnd' else [{'x': x, 'y': y}]})
        g = await ev("[...document.querySelectorAll('#v-time .lrow')].map(r => { const h = r.querySelector('.lh').getBoundingClientRect(); return [h.left + h.width / 2, h.top + h.height / 2]; })")
        await tp('touchStart', *g[0])
        for k in range(1, 7): await tp('touchMove', g[0][0], g[0][1] + (g[2][1] + 6 - g[0][1]) * k / 6)
        if os.environ.get('SHOT'): await pg.screenshot(path=os.environ['SHOT'] + '.m.png')
        await tp('touchEnd'); await pg.wait_for_timeout(300); ok(await ev(names) == 'ornek_b,ornek_a,ornek_c', 'parmakla katman ' + await ev(names))
        await ev("toggleCrosshair(true); S.plot.xpins = [1]; S.plot.pinSel = {ax: S.plot.axes[0], xp: 1}; S.plot.invalidate(); actBar()"); await pg.wait_for_timeout(300); await pg.click('#actbar button:has-text("Etiket yaz")'); await pg.fill('.pinta', 'T0'); await pg.click('#popm button:has-text("Tamam")'); await pg.wait_for_timeout(200)
        ok('>T0<' in await ev("S.plot.toSVG(true)"), 'telefonda etiket'); ok(not errs, 'mobil sayfa hatası ' + str(errs)); await b.close()
    print('lejant:', 'OK' if not fail else f'{len(fail)} HATA'); sys.exit(1 if fail else 0)
asyncio.run(main())
