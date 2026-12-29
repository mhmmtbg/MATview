# v3.03 (sentetik .mat): ad değiştirince kanal ağaçta yerinde kalır, türetilmişe geçmez; grup içi ad; oturumla geri gelir
import asyncio, os, sys, tempfile
import numpy as np, scipy.io as sio
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
async def main():
    fail = []
    def ok(c, m):
        if not c: fail.append(m); print('HATA', m)
    n = 3000; r = np.random.default_rng(1); fn = os.path.join(tempfile.mkdtemp(), 'ornek.mat')
    sio.savemat(fn, {'B': {'obc': {k: r.normal(size=n) for k in ('ivme_X', 'ivme_Y', 'ivme_Z', 'temp')}, 't': np.arange(n) / 1000.}, 'tek': r.normal(size=n)})
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1300, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); ev = pg.evaluate; w = lambda t=250: pg.wait_for_timeout(t)
        await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await w(); await pg.set_input_files('#fileIn', fn); await pg.wait_for_function("S.files.length === 1"); await w(500)
        tree = "[...document.querySelectorAll('#tree .tbody')].map(b => b._items.map(i => i.k + ':' + (i.label || i.base || i.dev)))"
        await ev("addToNewAxes(S.files[0].channels, true)"); await w(400)
        async def ren(old, new):
            await ev("n => legendRename(S.plot, S.plot.axes[0], S.plot.axes[0].traces.find(t => t.ch.name === n))", old); await pg.fill('.lren', new); await pg.keyboard.press('Enter'); await w()
        await ren('B.obc.temp', 'Kart sıcaklığı'); t = await ev(tree); ok(len(t) == 1 and 'ch:obc.Kart sıcaklığı' in t[0] and await ev("!S.derived"), 'yerinde ' + str(t))
        ok(await ev("$('#tree .trow.sel .nm').textContent") == 'obc.Kart sıcaklığı' and 'ornek ▸ B' in await ev("$('#toast').textContent"), 'listede gösterilir')
        await ren('B.obc.ivme_Y', 'Yanal'); t = (await ev(tree))[0]; i = t.index('grp:obc.ivme'); ok(t[i:i + 4] == ['grp:obc.ivme', 'ch:X', 'ch:obc.Yanal', 'ch:Z'], 'grup içinde yerinde ' + str(t))
        await pg.click('#toast .tact'); await w(); t = (await ev(tree))[0]; ok(t[i:i + 4] == ['grp:obc.ivme', 'ch:X', 'ch:Y', 'ch:Z'], 'geri al ' + str(t))
        await ev("chRenameApply(S.files[0].channels.filter(c => c.comp).map(c => chRenamePlan(c, c.rest.replace('obc.', ''))))"); await w(); t = (await ev(tree))[0]; ok('grp:ivme' in t and 'ch:X' in t, 'toplu: grup başlığı ' + str(t))
        # türetilmiş kanal oluşunca dosya listesi kapanmaz; ad değiştirme sayıları değiştirmez
        await ev("addDerived('hesap', new Float64Array(3000), S.files[0].channels[0], 0, true)"); await w(); ok(len(await ev(tree)) == 2, 'dosya listesi açık kalmalı'); await ren('tek', 'Tek yeni')
        r2 = await ev("[S.derived.channels.map(c => c.name).join(), S.files[0].channels.length, S.files[0].channels.some(c => c.name === 'Tek yeni')]"); ok(r2 == ['hesap', 5, True], 'türetilmişe düşmemeli ' + str(r2))
        # oturum: yeni pencerede dosya + oturum → adlar yine dosyanın içinde
        js = await ev("async () => { let o; const s = saveBlob; saveBlob = async b => { o = await b.text(); }; try { await saveSession(); } finally { saveBlob = s; } return o; }")
        await pg.reload(); await w(); await pg.set_input_files('#fileIn', fn); await pg.wait_for_function("S.files.length === 1"); await w(400); await ev("js => loadSession(new File([js], 'o.json'))", js); await w(400)
        r2 = await ev("[S.derived.channels.map(c => c.name).join(), S.files[0].channels.map(c => c.name).sort().join('|'), S.plot.axes[0].traces.every(t => t.ch.file === S.files[0])]"); ok(r2[0] == 'hesap' and 'Tek yeni' in r2[1] and 'B.obc.Kart sıcaklığı' in r2[1] and r2[2], 'oturum ' + str(r2))
        ok(not errs, 'sayfa hatası ' + str(errs)); await b.close()
    print('adyer:', 'OK' if not fail else f'{len(fail)} HATA'); sys.exit(1 if fail else 0)
asyncio.run(main())
