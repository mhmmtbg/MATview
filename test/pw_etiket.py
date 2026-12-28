# v3.00 (sentetik adlar): parametre etiketi kuralları, kendi etiketleri, sağ tık, saklama
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
URL = 'file://' + os.path.abspath(ROOT + 'dist/matview.html')
SETUP = """()=>{ const f={id:'t1',name:'ornek.mat',vars:[],channels:[],cnts:{},Tpkt:.01,baseFs:100,baseN:500,mcache:new Map()}; for (const nm of ['alpha','KANAT/alpha_2','beta3','alphabet','GRP_tsxp','sicaklik_1','nem_ic']) { const r=nm.split('/').pop(), d=Float64Array.from({length:500},(_,i)=>i); f.channels.push(new Channel({name:nm,rest:r,base:r,comp:'',dev:'G',kind:kindOf(nm,r),n:500,file:f,label:nm,varIdx:-1,unit:'',tbl:true,data:d,dtS:.01})); } S.files.push(f); renderChips(); renderTree(); refreshAll(); }"""
async def main():
    fail = []
    def ok(c, m):
        if not c: fail.append(m); print('HATA', m)
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1300, 'height': 900}); pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); ev = pg.evaluate; w = lambda t=250: pg.wait_for_timeout(t)
        K = "Object.fromEntries(S.files[0].channels.map(c => [c.name, c.kind]))"
        await pg.goto(URL); await w(); await ev(SETUP); k0 = await ev(K); ok(k0['alpha'] == 'other' and k0['GRP_tsxp'] == 'other' and k0['sicaklik_1'] == 'temp', 'otomatik ' + str(k0))
        await ev("(async () => { await addToNewAxes([S.files[0].channels[0]], false); await addToNewAxes([S.files[0].channels[2]], false); S.plot.axes[1].ylabel = 'elle'; })()"); await w()
        await pg.click('#btnSet'); await pg.click('#btnTags'); await pg.click('#mbody button:has-text("Kural ekle")'); await pg.keyboard.type('alpha, beta'); await w()
        n = await pg.locator('.ktN').nth(0).inner_text(); ok(n.startswith('3 parametre') and 'alphabet' not in n, 'canlı sayım ' + n)
        await pg.click('#mbody button:has-text("Kural ekle")'); await pg.keyboard.type('tsxp'); await pg.locator('.ktRow select[title="Etiket"]').nth(1).select_option(label='Titreşim')
        await pg.click('#mbody button:has-text("Etiket ekle")'); await pg.keyboard.type('Nem'); await pg.keyboard.press('Tab'); await w(); await pg.click('#mbody button:has-text("Kural ekle")'); await pg.keyboard.type('nem*'); await pg.locator('.ktRow select[title="Etiket"]').nth(2).select_option(label='Nem'); await w()
        if os.environ.get('SHOT'): await pg.screenshot(path=os.environ['SHOT'])
        await pg.click('#mfoot button:has-text("Kaydet")'); await w(); k = await ev(K); own = await ev("KTAG.own[0].id")
        ok([k[x] for x in ('alpha', 'KANAT/alpha_2', 'beta3', 'alphabet', 'GRP_tsxp', 'sicaklik_1', 'nem_ic')] == ['pos', 'pos', 'pos', 'other', 'vib', 'temp', own], 'kurallar ' + str(k))
        ok(await ev("S.plot.axes.map(a => a.ylabel).join()") == 'Konum/Açı,elle', 'Y ekseni adı'); ok(await ev("[...document.querySelectorAll('#chips .chip')].some(c => c.title.startsWith('Nem'))"), 'süzgeç simgesi')
        await ev("[...document.querySelectorAll('#chips .chip')].find(c => c.title.startsWith('Konum')).click()"); await w(); t = await pg.inner_text('#tree'); ok('beta3' in t and 'sicaklik_1' not in t, 'süzme'); await ev("S.kinds.clear(); renderTree()")
        # ad değişince yeniden değerlendirilir; yeni açılan / yenilenen oturumda saklı
        await ev("chRenameApply([chRenamePlan(S.files[0].channels[3], 'beta_yeni')])"); ok(await ev("S.files[0].channels[3].kind") == 'pos', 'yeniden adlandırınca'); await pg.reload(); await w(); await ev(SETUP); k = await ev(K); ok(k['alpha'] == 'pos' and k['nem_ic'] == own, 'yenilemede saklı')
        # sağ tık: tam ad kuralı öne geçer, geri al, otomatik
        await ev("chMenu(S.files[0].channels[0], 300, 300)"); await pg.click('#ctxm button:has-text("Etiketini değiştir")'); await pg.select_option('#mbody select', label='Basınç'); await pg.click('#mfoot .primary'); await w(); ok(await ev("S.files[0].channels[0].kind") == 'press' and (await ev(K))['KANAT/alpha_2'] == 'pos', 'sağ tık etiketi')
        await pg.click('#toast .tact'); await w(); ok(await ev("S.files[0].channels[0].kind") == 'pos', 'geri al')
        # düzenle / sil: etiket silinince kuralı da gider; hatalı düzenli ifade kaydedilmez
        await ev("tagDlg()"); await pg.click('.ktO button[title="Etiketi sil"]'); ok(await pg.locator('.ktR .ktRow').count() == 2, 'etiketin kuralı da silinir'); await pg.locator('.ktRow select[title="Nasıl eşleşsin"]').nth(0).select_option('re'); await pg.locator('.ktR input').nth(0).fill('(alpha'); await w(); await pg.click('#mfoot button:has-text("Kaydet")'); ok(await pg.is_visible('#modal') and '⚠' in await pg.locator('.ktN').nth(0).inner_text(), 'hatalı ifade')
        await pg.locator('.ktR input').nth(0).fill('^alpha$'); await pg.locator('.ktR button[title="Kuralı sil"]').nth(1).click(); await pg.click('#mfoot button:has-text("Kaydet")'); await w(); k = await ev(K); ok(k['alpha'] == 'pos' and k['beta3'] == 'other' and k['GRP_tsxp'] == 'other' and k['nem_ic'] == 'other', 'silince otomatik ' + str(k))
        ok(await ev("ktMatch(ktCompile([{p:'açı, İVME', m:'word', k:'pos'}]), 'X_AÇI', 'X_AÇI') === 0 && ktMatch(ktCompile([{p:'IVME', m:'start', k:'vib'}]), 'ivme_x', 'ivme_x') === 0"), 'Türkçe harf'); ok(await ev("ktClean({rules:[{p:'a',k:'__proto__'},{p:'b',k:'u_yok'},{p:'c',m:'zz',k:'vib'}],own:[{id:'x',name:'k'}]}).rules.length") == 1, 'bozuk ayar ayıklanır')
        await ev("tagDlg()"); await pg.set_viewport_size({'width': 390, 'height': 800}); await w(); ok(await ev("(() => { const m = $('#mbody'); return m.scrollWidth <= m.clientWidth + 1; })()"), 'telefon genişliği')
        if os.environ.get('SHOT'): await pg.screenshot(path=os.environ['SHOT'] + '.m.png')
        ok(not errs, 'sayfa hatası ' + str(errs)); await b.close()
    print('etiket:', 'OK' if not fail else f'{len(fail)} HATA'); sys.exit(1 if fail else 0)
asyncio.run(main())
