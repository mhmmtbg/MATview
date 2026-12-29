# v3.01 (sentetik adlar): lejantta Kısa / Tam yol — noktalı .mat yapıları, boşluklu gruplar, aynı ad, spektrum
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
SETUP = """async()=>{ const mkF=(id,name,L)=>{ const f={id,name,vars:[],channels:[],cnts:{},Tpkt:.001,baseFs:1000,baseN:4000,mcache:new Map()}; for (const [nm,r] of L) f.channels.push(new Channel({name:nm,rest:r,base:r,comp:'',dev:'G',kind:'vib',n:4000,file:f,label:nm,varIdx:-1,unit:'g',tbl:true,data:Float64Array.from({length:4000},(_,i)=>Math.sin(i*.3)),dtS:.001})); S.files.push(f); return f.channels; };
  const a=mkF('a','bir.mat',[['B.obc.ivme','obc.ivme'],['B.obc.hiz_2.5g','obc.hiz_2.5g'],['Grup 1/Kanal 3','Kanal 3'],['B.nav.ivme','nav.ivme'],['duz_ad','ad']]), b=mkF('b','iki.mat',[['B.obc.ivme','obc.ivme']]);
  await addToNewAxes(a.slice(0,3),true); await addToNewAxes([a[0],a[3],a[4]],true); await addToNewAxes([a[0],b[0]],true); S.plot.fitAll(); }"""
async def main():
    fail = []
    def ok(c, m):
        if not c: fail.append(m); print('HATA', m)
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1300, 'height': 1000}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); ev = pg.evaluate
        await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await pg.wait_for_timeout(200); await ev(SETUP); await pg.wait_for_timeout(400)
        L = lambda v: ev("v => [...document.querySelectorAll('#v-' + v + ' .lgd')].map(l => [...l.querySelectorAll('.lrow .nm')].map(e => e.textContent))", v)
        r = await L('time'); ok(r[0] == ['ivme', 'hiz_2.5g', 'Kanal 3'], 'kısa ' + str(r[0])); ok(r[1] == ['obc.ivme', 'nav.ivme', 'duz_ad'], 'çakışan ad uzar ' + str(r[1])); ok(r[2] == ['ivme · bir', 'ivme · iki'], 'iki dosya ' + str(r[2]))
        svg = await ev("S.plot.toSVG(true)"); ok('B.obc.hiz_2.5g' not in svg and 'hiz_2.5g' in svg, 'çıktıda kısa')
        await pg.click('#tb-legend'); await pg.click('#popm button:has-text("Tam yol")'); await pg.wait_for_timeout(200); r = await L('time'); ok(r[0] == ['B.obc.ivme', 'B.obc.hiz_2.5g', 'Grup 1/Kanal 3'], 'tam yol ' + str(r[0])); ok('B.obc.hiz_2.5g' in await ev("S.plot.toSVG(true)"), 'çıktıda tam')
        await pg.click('#popm button:has-text("Kısa")'); await pg.wait_for_timeout(200); ok((await L('time'))[0][0] == 'ivme', 'kısaya dönüş'); await pg.keyboard.press('Escape')
        # lejantta ad değiştirme: boşluklu / noktalı ad kısa kalır, yol korunur, tam yol geri gelir; geri al
        async def ren(ax, k, v):
            await pg.locator('#v-time .lgd').nth(ax).locator('.lrow .nm').nth(k).dblclick(); await pg.wait_for_timeout(300); old = await pg.input_value('.lren'); await pg.fill('.lren', v); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300); return old
        ok(await ren(0, 1, 'Hat hızı 2.kademe / üst') == 'hiz_2.5g', 'düzenlemede kısa ad'); ok((await L('time'))[0] == ['ivme', 'Hat hızı 2.kademe / üst', 'Kanal 3'], 'boşluklu yeni ad ' + str(await L('time')))
        ok(await ren(0, 2, 'Kanal 3 yeni') == 'Kanal 3' and (await L('time'))[0][2] == 'Kanal 3 yeni', 'boşluklu grupta ' + str((await L('time'))[0])); ok(await ren(1, 1, 'gps') == 'ivme' and await ev("S.files[0].channels[3].name") == 'B.nav.gps', 'yol korunur')
        ok((await L('time'))[1] == ['ivme', 'gps', 'duz_ad'], 'çakışma bitince kısalır ' + str((await L('time'))[1])); await ev("S.plot.lgFull = true; S.plot.invalidate()"); await pg.wait_for_timeout(200); ok((await L('time'))[0] == ['B.obc.ivme', 'B.obc.Hat hızı 2.kademe / üst', 'Grup 1/Kanal 3 yeni'], 'yeniden adlandırılanda tam yol ' + str((await L('time'))[0]))
        ok(await ren(0, 1, 'obc.hiz') == 'obc.Hat hızı 2.kademe / üst', 'tam yolda tamamı düzenlenir'); await ev("S.plot.lgFull = false; S.plot.invalidate()"); await pg.wait_for_timeout(200); ok((await L('time'))[0][1] == 'hiz', 'tam yolda verilen ad kısa'); await ren(0, 1, 'hiz_2.5g'); await ren(0, 2, 'Kanal 3')
        await ev("graphSpectrumAll()"); await pg.wait_for_timeout(900); r = await L('spec'); ok(r[0] == ['ivme', 'hiz_2.5g', 'Kanal 3'], 'spektrum kısa ' + str(r)); ok(not errs, 'sayfa hatası ' + str(errs)); await b.close()
    print('kisaad:', 'OK' if not fail else f'{len(fail)} HATA'); sys.exit(1 if fail else 0)
asyncio.run(main())
