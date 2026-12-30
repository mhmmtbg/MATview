# v3.08: bildirim geçmişi (tutma, sayma, arama, kopyalama, temizleme, yeniden açılış, telefon)
import asyncio, os, sys
from playwright.async_api import async_playwright
URL = 'file://' + os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../dist/matview.html')
async def main():
    fail = []
    def ok(c, m):
        if not c: fail.append(m); print('HATA', m)
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1300, 'height': 800}, permissions=['clipboard-read', 'clipboard-write']); pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(500); ev = pg.evaluate; rows = lambda: ev("[...document.querySelectorAll('.nti')].map(r => [...r.children].slice(1).map(c => c.textContent).join('|'))")
        await ev("NTS.a = []; toast('İlk <b>bildirim</b>'); toast('Tekrar'); toast('Tekrar'); toast('Tekrar'); toast('Geri alınabilir', 3000, {t: 'Geri al', fn: () => {}}); 0")
        await pg.click('#stNotes'); r = await rows(); ok(r == ['Geri alınabilir', 'Tekrar|×3', 'İlk <b>bildirim</b>'], 'liste ' + str(r))
        await ev("toast('Açıkken gelen')"); ok((await rows())[0] == 'Açıkken gelen', 'pencere açıkken güncellenir')
        await pg.screenshot(path='/tmp/bil.png')
        await pg.fill('.ntw input', 'ilk'); ok(await rows() == ['İlk <b>bildirim</b>'], 'Türkçe arama'); await pg.click('#mfoot >> text=Kopyala'); await pg.wait_for_timeout(200)
        c = await ev("navigator.clipboard.readText()"); ok(c.endswith('\tİlk <b>bildirim</b>') and len(c.split('\n')) == 1, 'kopya ' + c)
        await pg.click('#mfoot >> text=Kapat'); await ev("for (let i = 0; i < 400; i++) toast('n' + i)"); ok(await ev("ntList().length") == 300, 'üst sınır')
        await pg.reload(); await pg.wait_for_timeout(500); ok(await ev("ntList().some(q => q.m === 'n399')"), 'yeniden açılışta kalır')
        await pg.click('#btnSet'); await pg.click('#btnNotes'); await pg.click('#mfoot >> text=Temizle'); ok('Henüz bildirim yok' in await pg.inner_text('.ntl'), 'temizle'); await pg.click('#mfoot >> text=Kapat')
        await ev("localStorage.setItem('mv.notes', '{bozuk')"); await pg.reload(); await pg.wait_for_timeout(400); await pg.click('#stNotes'); ok(await pg.is_visible('.ntl'), 'bozuk kayıt açılışı engellemez'); await ctx.close()
        ctx = await b.new_context(viewport={'width': 400, 'height': 820}, has_touch=True, is_mobile=True); pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(500); await pg.evaluate("toast('Telefonda uzun bir bildirim: tekrar eden X değerleri eşit aralığa yayıldı: 3 çizgi')"); await pg.tap('#btnSet'); await pg.tap('#btnNotes'); await pg.wait_for_timeout(300)
        ok(await pg.evaluate("(() => { const r = document.querySelector('.ntl').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && document.querySelectorAll('.nti').length > 0; })()"), 'telefon'); await pg.screenshot(path='/tmp/bil_m.png')
        ok(not errs, str(errs)); await b.close()
    print('BİLDİRİM', 'HATA %d' % len(fail) if fail else 'TAMAM'); sys.exit(1 if fail else 0)
asyncio.run(main())
