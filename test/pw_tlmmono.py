# 2.73: sık sayaç bit hatalı telemetri (çözücü ayıklaması açık, varsayılan): MATView oturumunda hiçbir parametrenin zamanı geri
# gitmemeli (çizgiler zamanda geri dönüyordu); zaman ekseni (sayaç) eşlemesiyle de; zaman tanılama raporu açılmalı (kesirli çerçeve
# zamanında boşluk sınıflaması hata veriyordu: "Cannot read properties of undefined (reading '0')")
import asyncio, os, sys, subprocess, shutil
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'; D = '/tmp/_mv_tlmb/'
shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
subprocess.run(['node', ROOT + 'test/make_tlm.js', D], check=True, env=dict(os.environ, MV_CNT_BURST='200,900,0.35,10'), stdout=subprocess.DEVNULL)
async def main():
    bad = []
    def ok(c, m):
        print(('✓ ' if c else '✗ ') + m)
        if not c: bad.append(m)
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1500, 'height': 950}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await pg.wait_for_timeout(300)
        await pg.set_input_files('#fileIn', [D + 'ayarlar.json'])
        await pg.wait_for_function("typeof TLM !== 'undefined' && TLM.ready && TLM.win.TPHost.hasTemplates()", timeout=20000)
        f = next(fr for fr in pg.frames if fr != pg.main_frame)
        await pg.set_input_files('#fileIn', [D + 'kayit.bin'])
        await f.wait_for_function("document.querySelector('#fileBody .frg-in') !== null", timeout=30000)
        await f.evaluate("document.querySelector('#btnRunMv').click()")
        await pg.wait_for_function("S.files.some(f => f.tlm)", timeout=60000); await pg.wait_for_timeout(500)
        chk = """(async () => { const f = S.files.find(f => f.tlm), bad = []; let n = 0;
          for (const ch of f.channels) { await ensureLoaded(ch); n++; let back = 0; for (let i = 1; i < ch.n; i++) if (ch.t(i) < ch.t(i - 1) - 1e-9) back++; if (back) bad.push(ch.name + ':' + back); }
          return [n, bad.slice(0, 5)]; })()"""
        r = await pg.evaluate(chk); ok(r[0] > 5 and not r[1], 'çözücü zamanı: %d kanalın hiçbirinde geri gitme %s' % (r[0], r[1]))
        await pg.evaluate("(async () => { const f = S.files.find(f => f.tlm); f.tmap = await timeFromChannel(f.channels.find(c => c.tlmCol.counter), 0.01, 'none'); })()")
        r = await pg.evaluate(chk); ok(not r[1], 'sayaç zaman ekseniyle de geri gitme yok %s' % r[1])
        e = await pg.evaluate("(async () => { try { const r = await tlmDiagReport(S.files.find(f => f.tlm)); return ['', typeof r === 'string' ? r : (r && r.text) || JSON.stringify(r).slice(0, 20000)]; } catch (e) { return [e.message, '']; } })()")
        ok(e[0] == '', 'zaman tanılama raporu açıldı ' + e[0]); rep = e[1]
        ok('Kayıp çerçeve boşlukları' in rep and 'Çözücü ayarları: bozuk sayaç değerlerini kayıp sayma AÇIK' in rep, 'rapor içeriği')
        ok(not errs, 'sayfa hatası yok ' + str(errs))
        await b.close()
    print('tlmmono:', 'OK' if not bad else f'{len(bad)} HATA'); sys.exit(1 if bad else 0)
asyncio.run(main())
