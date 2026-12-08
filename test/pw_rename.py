# Kanal adlarını değiştirme: toplu bul/değiştir (baş / son / her yer / regex, önizleme, çakışma), tek kanal (F2), izler / lejant / spektrum,
# sık kullanılanlar, geri al, oturum kaydı → yeniden açılış.
import asyncio, os, sys, json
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
        # sentetik CSV: önekli adlar
        csv = 'zaman,harmonic_frequency_for_ivme1,harmonic_frequency_for_ivme2,Harmonic_Frequency_for_ivme3,sicaklik_ham\n' + '\n'.join(f'{i/100},{i%7},{i%5},{i%3},{20+i%2}' for i in range(400))
        open('/tmp/pw_rename.csv', 'w').write(csv)
        async def opencsv():
            await pg.set_input_files('#fileIn', '/tmp/pw_rename.csv'); await pg.wait_for_timeout(1200)
            if await pg.query_selector('#modal:not(.hidden)'): await pg.evaluate("document.querySelector('#mfoot button.primary,#mfoot button').click()"); await pg.wait_for_timeout(800)
        await opencsv()
        names = await pg.evaluate("S.files[0].channels.map(c=>c.rest)"); print(names)
        await pg.evaluate("(async()=>{ const f=S.files[0]; await addToNewAxes([f.channels.find(c=>c.rest==='harmonic_frequency_for_ivme1'), f.channels.find(c=>c.rest==='harmonic_frequency_for_ivme2')], true); toggleFav(f.channels.find(c=>c.rest==='harmonic_frequency_for_ivme1'), true); })()")
        await pg.wait_for_timeout(500)
        # toplu: baştaki ifade, büyük/küçük harf duyarsız → 3 kanal
        await pg.click('#btnRename'); await pg.wait_for_timeout(200)
        inp = pg.locator('#mbody input[type=text]')
        await inp.nth(0).fill('harmonic_frequency_for_'); await inp.nth(1).fill(''); await pg.wait_for_timeout(200)
        info = await pg.evaluate("[...document.querySelectorAll('#mbody .note')].map(e=>e.textContent).join(' | ')"); print(info)
        ok('3 kanalın adı değişecek' in info, 'önizleme: 3 kanal (harf duyarsız)')
        await pg.click('#mfoot .primary'); await pg.wait_for_timeout(500)
        st = await pg.evaluate("""(()=>{ const f=S.files[0]; return {rest: f.channels.map(c=>c.rest), tr: S.plot.axes.flatMap(a=>a.traces.map(t=>t.label)), lg: [...S.plot._ov.querySelectorAll('.lrow .nm')].map(e=>e.textContent), fav: isFav(f.channels.find(c=>c.rest==='ivme1')), tree: [...document.querySelectorAll('.trow')].map(e=>e.textContent).join('|')}; })()"""); print(st)
        ok(st['rest'][:3] == ['ivme1', 'ivme2', 'ivme3'] and 'sicaklik_ham' in st['rest'], 'adlar değişti, değişken adı korundu')
        ok({'ivme1', 'ivme2', 'ivme3'} <= set(st['tr']) and not any('harmonic' in x.lower() for x in st['tr'] + st['lg']) and {'ivme1', 'ivme2'} <= set(st['lg']), 'iz etiketleri ve lejant güncellendi')
        ok(st['fav'], 'sık kullanılan korundu'); ok('ivme1' in st['tree'] and 'harmonic' not in st['tree'], 'ağaç güncellendi')
        # çakışma: sonundaki "_ham" sil → "sicaklik"; sonra "ivme2" → "ivme1" yapmaya çalış (çakışma, uygulanmaz)
        await pg.evaluate("chReplaceDlg()"); await inp.nth(0).fill('ivme2'); await inp.nth(1).fill('ivme1'); await pg.select_option('#mbody select >> nth=0', 'any'); await pg.wait_for_timeout(200)
        info = await pg.evaluate("[...document.querySelectorAll('#mbody .note')].map(e=>e.textContent).join(' | ')"); ok('sorun' in info, 'çakışma uyarısı: ' + info[-80:])
        await pg.click('#mfoot .primary'); await pg.wait_for_timeout(200)
        ok(await pg.evaluate("!document.querySelector('#modal').classList.contains('hidden')"), 'çakışmada pencere kapanmaz')
        await pg.click('#mclose')
        # regex: sicaklik_(\\w+) → T_$1
        await pg.evaluate("chReplaceDlg()"); await pg.select_option('#mbody select >> nth=0', 're'); await inp.nth(0).fill('^sicaklik_(\\w+)$'); await inp.nth(1).fill('T_$1'); await pg.wait_for_timeout(200)
        await pg.click('#mfoot .primary'); await pg.wait_for_timeout(300)
        ok('T_ham' in await pg.evaluate("S.files[0].channels.map(c=>c.rest)"), 'regex ve $1')
        # tek kanal: F2
        await pg.evaluate("(()=>{ const c=S.files[0].channels.find(c=>c.rest==='ivme2'); S.selCh=new Set([c.uid]); renderTree(); })()")
        row = pg.locator('.trow.sel'); await row.focus(); await pg.keyboard.press('F2'); await pg.wait_for_timeout(200)
        await pg.fill('#mbody input[type=text]', 'Z_ivme'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
        st = await pg.evaluate("[S.files[0].channels.map(c=>c.rest), S.plot.axes.flatMap(a=>a.traces.map(t=>t.label))]"); print(st)
        ok('Z_ivme' in st[0] and 'Z_ivme' in st[1], 'F2 ile tek kanal')
        # spektrum izi etiketi de güncellenir
        await pg.evaluate("computeSpectrum(null, true)"); await pg.wait_for_timeout(1500)
        await pg.evaluate("chRenameApply([chRenamePlan(S.files[0].channels.find(c=>c.rest==='ivme1'), 'A1')], true)")
        ok('A1' in await pg.evaluate("S.specPlot.axes[0].traces.map(t=>t.label)"), 'spektrum iz etiketi')
        # geri al (bildirim düğmesi)
        await pg.evaluate("chRenameApply([chRenamePlan(S.files[0].channels.find(c=>c.rest==='A1'), 'B1')])"); await pg.wait_for_timeout(200)
        await pg.evaluate("(()=>{ const b=[...document.querySelectorAll('#toast button')].find(x=>x.textContent==='Geri al'); b && b.click(); })()"); await pg.wait_for_timeout(200)
        ok('A1' in await pg.evaluate("S.files[0].channels.map(c=>c.rest)"), 'geri al')
        # oturum: kaydedilen adlar dosya yeniden açılınca uygulanır
        ses = await pg.evaluate("(()=>({renames: chRenamesSave()}))()"); print(ses)
        ok(ses['renames'].get('pw_rename.csv', {}).get('harmonic_frequency_for_ivme1') == 'A1', 'oturumda ilk ad → yeni ad')
        await pg.evaluate("(()=>{ S.files.length=0; renderTree(); })()")
        await opencsv()
        n = await pg.evaluate("chRenamesRestore(%s)" % json.dumps(ses['renames'])); r2 = await pg.evaluate("S.files[S.files.length-1].channels.map(c=>c.rest)"); print(n, r2)
        ok(r2[:3] == ['A1', 'Z_ivme', 'ivme3'] and 'T_ham' in r2, 'oturum geri yüklemede adlar uygulandı')
        await b.close()
        if errs: print(errs); FAIL.append('js')
        if FAIL: print('rename: BAŞARISIZ', FAIL); sys.exit(1)
        print('rename: OK')
asyncio.run(main())
