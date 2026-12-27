# v2.98 (sentetik veri): rapora art arda ekleme, kalıcılık, iki pencere, düzenleme, şekil / tablo listesi, tepe ve değer tabloları, Word
import asyncio, base64, io, os, re, sys, zipfile
import numpy as np
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
URL = 'file://' + os.path.abspath(ROOT + 'dist/matview.html')
SETUP = """()=>{ window.mk=(nm,f,a)=>{const n=20000,d=new Float64Array(n); for(let i=0;i<n;i++) d[i]=a*Math.sin(2*Math.PI*f*i/1000)+.3*a*Math.sin(2*Math.PI*2.7*f*i/1000); const c=addDerived(nm,d,null); c.dtS=.001; c.kind='vib'; c.unit='g'; return c;}; window.A=mk('ornek_a',50,1); window.B=mk('ornek_b',80,2); }"""
async def main():
    fail = []
    def ok(c, m):
        if not c: fail.append(m); print('HATA', m)
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1400, 'height': 900}); pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); ev = pg.evaluate; w = lambda t=250: pg.wait_for_timeout(t)
        await pg.goto(URL); await w(400); await ev(SETUP)
        async def out(txt): await pg.click('#btnOut'); await pg.click(f'#ctxm button:has-text("{txt}")'); await w()
        # yeni grafik çizilip eklenince önceki kalır
        for c in 'AB': await ev(f"replacePlot([{c}])"); await w(300); await out('Rapora ekle (grafik)')
        r = await ev("REP.items.map(i => i.title)"); ok(len(r) == 2 and 'ornek_a' in r[0] and 'ornek_b' in r[1] and '(0–' in r[0], 'art arda ekleme + altyazı ' + str(r)); ok('Şekil 2' in await ev("$('#toast').textContent"), 'bildirimde numara')
        # değer tablosu: numpy ile aynı
        await ev("(() => { S.plot.setXlim(S.plot.axes[0], 2, 7); S.plot.invalidate(); })()"); await w(); await out('Değer tablosunu'); await pg.fill('#mbody input[type=number]', '10')
        await pg.click('#mfoot button:has-text("Rapora ekle")'); await w(400); t = await ev("REP.items[2]"); y = 2 * np.sin(2 * np.pi * 80 * np.arange(20000) / 1000) + .6 * np.sin(2 * np.pi * 216 * np.arange(20000) / 1000)
        num = lambda s: float(s.replace(',', '.')); s = y[2000:2500]; row = t['rows'][0]
        ok(t['head'][:3] == ['Zaman aralığı (s)', 'Min', 'Min zamanı (s)'] and len(t['rows']) == 11 and row[0] == '2 – 2,5' and t['rows'][-1][0] == 'Tüm aralık', f"tablo düzeni {t['head']} {row}")
        ok(abs(num(row[1]) - s.min()) < 1e-3 and abs(num(row[3]) - s.max()) < 1e-3 and abs(num(row[6]) - np.sqrt((s * s).mean())) < 1e-3 and abs(y[int(round(num(row[4]) * 1000))] - s.max()) < 2e-3, 'kesim değerleri ' + str(row))
        # tepe tablosu
        await ev("graphSpectrumAll()"); await w(900); await out('Tepe değerleri'); t = await ev("REP.items[3]"); ok(t['title'].startswith('Spektrum tepe') and abs(num(t['rows'][0][2]) - 80) < 2 and abs(num(t['rows'][1][2]) - 216) < 2, 'tepeler ' + str(t['rows']))
        await out('Rapora ekle (grafik)'); await w(500)
        # yenileme ve ikinci pencere: öğeler kalır, birbirini silmez
        await pg.reload(); await w(700); ok(await ev("REP.items.length") == 5, 'yenilemede kalmalı'); await ev(SETUP)
        p2 = await ctx.new_page(); p2.on('pageerror', lambda e: errs.append(str(e))); await p2.goto(URL); await p2.wait_for_timeout(600); ok(await p2.evaluate("REP.items.length") == 5, 'ikinci pencere aynı raporu görür')
        await p2.evaluate("repAdd({type: 'text', title: 'İkinci', body: 'x'})"); await p2.wait_for_timeout(500); await ev("repAdd({type: 'text', title: 'Birinci', body: 'y'})"); await w(500); await ev("repSync()"); await p2.evaluate("repSync()"); await w(300)
        ok(sorted((await ev("REP.items.map(i => i.title)"))[-2:]) == ['Birinci', 'İkinci'] and await p2.evaluate("REP.items.length") == 7, 'iki pencere birleşir'); await p2.close()
        # düzenleme penceresi: çıkar + geri al, altyazı, tablo hücresi / satırı
        await out('Raporu düzenle'); await w(); ok(await pg.locator('#mbody .repItem').count() == 7, 'düzenleme listesi'); ok(await ev("[...document.querySelectorAll('#mbody .repNo')].map(e => e.textContent).join()") == 'Şekil 1,Şekil 2,Tablo 1,Tablo 2,Şekil 3,Metin,Metin', 'numaralar')
        if os.environ.get('SHOT'): await pg.screenshot(path=os.environ['SHOT'] + '1.png')
        await pg.locator('#mbody .repItem button[title="Rapordan çıkar"]').nth(0).click(); await w(100); ok(await ev("REP.items.length") == 6, 'çıkar'); await ev("$('#toast .tact').click()"); await w(100); ok('ornek_a' in await ev("REP.items[0].title") and await ev("REP.items.length") == 7, 'çıkarmayı geri al')
        await pg.locator('#mbody .repItem input').nth(1).fill('Elle altyazı'); await pg.locator('#mbody .repItem button[title="Düzenle"]').nth(2).click(); await w(100); await pg.locator('.repTbl tbody input').nth(0).fill('hücre'); await pg.locator('.repTbl tbody button').nth(1).click()
        if os.environ.get('SHOT'): await pg.screenshot(path=os.environ['SHOT'] + '2.png')
        await pg.click('#mfoot button:has-text("Kaydet")'); await w(300); ok(await ev("[REP.items[2].rows[0][0], REP.items[2].rows.length, REP.items[1].title].join()") == 'hücre,10,Elle altyazı', 'tablo düzenleme'); ok(await pg.locator('#mbody .repItem').count() == 7, 'listeye dönmeli')
        await pg.reload(); await w(700); ok(await ev("REP.items[2].rows[0][0]") == 'hücre', 'düzenleme saklanır')
        # rapor: ilk sayfada listeler, sayfa numaraları doğru, çok öğede taşma yok
        M = "Object.assign({}, repMeta(), {title: 'Deneme', docNo: 'D1', date: '1', rev: 'A', summary: 'Özet metni', revs: 'A | 1 | ilk'})"
        await ev("(() => { const f = REP.items[0]; for (let i = 0; i < 45; i++) REP.items.push(Object.assign({}, f, {id: 'k' + i, title: 'Ek şekil ' + i})); })()")
        html = await ev(f"repHTML({M})"); p3 = await ctx.new_page(); await p3.set_content(html); await p3.wait_for_timeout(500)
        r = await p3.evaluate("""(() => { const pg = [...document.querySelectorAll('.page')], bad = [], over = []; pg.forEach((q, i) => { const b = q.querySelector('.bd'); if (b && b.scrollHeight > b.clientHeight + 2) over.push(i + 1); });
          for (const d of document.querySelectorAll('.toc>div')) { const s = d.querySelectorAll('span'), t = s[0].textContent, n = +s[1].textContent, k = t.split(':')[0] + ':'; const P = pg[n - 1]; if (!P || ![...P.querySelectorAll('figcaption b, .cap b, h2')].some(e => e.textContent === k || t === e.textContent)) bad.push([t, n]); }
          return {p2: pg[1].textContent.slice(0, 4000), n: pg.length, bad, over, last: pg[pg.length - 1].querySelector('.fr').textContent}; })()""")
        ok('Şekil listesi' in r['p2'] and 'Şekil 1: ' in r['p2'], 'ilk sayfada şekil listesi'); ok('Tablo listesi' in html and 'Tablo 1:' in html, 'tablo listesi'); ok(not r['bad'], 'liste sayfa numaraları ' + str(r['bad'][:3])); ok(not r['over'], 'taşan sayfa ' + str(r['over'])); ok(r['last'].endswith(f"{r['n']} / {r['n']}"), r['last'])
        if os.environ.get('SHOT'): await p3.set_viewport_size({'width': 900, 'height': 1200}); await p3.locator('.page').nth(1).screenshot(path=os.environ['SHOT'] + '3.png'); await p3.locator('.page').nth(4).screenshot(path=os.environ['SHOT'] + '4.png')
        d = await ev("async () => { const b = await repDocx(%s), u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }" % M); z = zipfile.ZipFile(io.BytesIO(base64.b64decode(d))); x = z.read('word/document.xml').decode()
        import xml.dom.minidom; xml.dom.minidom.parseString(x.encode()); ok(x.index('Şekil listesi') < x.index('Tablo listesi') < x.index('Özet metni') and x.count('SEQ Şekil') == 48 and len([n for n in z.namelist() if 'media/image' in n]) == 48, 'Word listeler ve numaralar')
        if os.environ.get('SHOT'): open(os.environ['SHOT'] + '.docx', 'wb').write(base64.b64decode(d))
        # oturum açmak rapordakini silmez
        await ev("REP.items = REP.items.slice(0, 3); repRefreshList()"); await ev("async () => { await loadSession(new File([JSON.stringify({app: 'MATView', v: 2, axes: [], report: {items: [{type: 'text', title: 'Oturumdan', body: 'z'}]}})], 'o.json')); }"); await w(300); ok(await ev("REP.items.length") == 4, 'oturum raporu silmemeli')
        ok(not errs, 'sayfa hatası ' + str(errs)); await b.close()
    print('rapor:', 'OK' if not fail else f'{len(fail)} HATA'); sys.exit(1 if fail else 0)
asyncio.run(main())
