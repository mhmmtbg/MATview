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
        await ev("graphSpectrumAll()"); await pg.wait_for_timeout(900); r = await L('spec'); ok(r[0] == ['ivme', 'hiz_2.5g', 'Kanal 3'], 'spektrum kısa ' + str(r)); ok(not errs, 'sayfa hatası ' + str(errs)); await b.close()
    print('kisaad:', 'OK' if not fail else f'{len(fail)} HATA'); sys.exit(1 if fail else 0)
asyncio.run(main())
