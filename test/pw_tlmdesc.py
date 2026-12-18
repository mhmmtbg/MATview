# Telemetri şablonunda açıklama / bit anlamları sütunu: başlıktan tanınır, telemetri ekranında varsayılan gizli, Sütunlar'dan açılır,
# başlık şablondaki adla görünür, çok satırlı metin korunur ve düzenlenebilir, değer hücresinin ipucunda görünür; çözülen veriye girmez.
# Giriş sayfası kartları 3×2 eşit ızgara. Yalnız sentetik veri.
import asyncio, os, subprocess, json
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
D = '/tmp/_mv_tlm/'; E = '/tmp/_mv_desc/'
if not os.path.exists(D + 'kayit.bin'): subprocess.run(['node', ROOT + 'test/make_tlm.js', D], check=True)
os.makedirs(E, exist_ok=True)
A = json.load(open(D + 'ayarlar.json')); tr = A['settings']['frameTypes'][0]['templateRows']
for r in tr:
    while len(r) < 15: r.append('')
tr[0][14] = 'Bit Anlamları'
ix = next(i for i, r in enumerate(tr) if i and r[2] and r[3] != 'video'); tr[ix][14] = '0: kapalı\n1: açık\n2: arıza'
json.dump(A, open(E + 'ayarlar.json', 'w'))
fails = []
def ok(c, m):
    if not c: fails.append(m); print('  HATA:', m)
    else: print('  ok', m)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1500, 'height': 920}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await pg.wait_for_timeout(400)
        cards = await pg.evaluate("[...document.querySelectorAll('#welcome .wcard')].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; })")
        xs, ys = sorted({c[0] for c in cards}), sorted({c[1] for c in cards})
        ok(len(cards) == 6 and len(xs) == 3 and len(ys) == 2 and len({c[2] for c in cards}) == 1 and len({c[3] for c in cards}) == 1, 'giriş kartları 3×2 eşit ızgara ' + str(cards))
        await pg.evaluate("try{localStorage.removeItem('telemetryParser.cols.v1')}catch(e){}")
        await pg.set_input_files('#fileIn', [E + 'ayarlar.json'])
        await pg.wait_for_function("typeof TLM !== 'undefined' && TLM.ready && TLM.win.TPHost.hasTemplates()", timeout=20000)
        f = next(fr for fr in pg.frames if fr != pg.main_frame)
        await pg.set_input_files('#fileIn', [D + 'kayit.bin'])
        await f.wait_for_function("/\\//.test(document.querySelector('#lvFrInfo').textContent)", timeout=30000)
        ok(await f.evaluate("!document.querySelector('#lvWrap th[data-col=desc]')"), 'açıklama sütunu varsayılan gizli')
        await f.evaluate("document.querySelector('#tlColsBtn').click()"); await pg.wait_for_timeout(200)
        lab = await f.evaluate("(() => { const i = document.querySelector('#tlCols input[data-col=desc]'); return i ? i.closest('label').textContent : null; })()")
        ok(lab and 'Bit Anlamları' in lab, 'Sütunlar listesinde şablondaki adla: ' + str(lab))
        await f.evaluate("document.querySelector('#tlCols input[data-col=desc]').click()"); await pg.wait_for_timeout(300)
        await f.evaluate("document.querySelector('#tlColsBtn').click()"); await pg.wait_for_timeout(200)
        th = await f.evaluate("(() => { const t = document.querySelector('#lvWrap th[data-col=desc]'); return t ? t.textContent : null; })()")
        ok(th and 'Bit Anlamları' in th, 'tablo başlığı: ' + str(th))
        vals = await f.evaluate("[...document.querySelectorAll('#lvWrap textarea.cmulti')].map(t => t.value).filter(Boolean)")
        ok(vals == ['0: kapalı\n1: açık\n2: arıza'], 'çok satırlı açıklama hücrede: ' + json.dumps(vals, ensure_ascii=False))
        await f.evaluate("document.querySelector('#lvConnect').click()"); await pg.wait_for_timeout(1500)
        tip = await f.evaluate("(() => { const t = [...document.querySelectorAll('#lvWrap textarea.cmulti')].find(x => x.value); const td = t.closest('tr').querySelector('td[data-v=value]'); return td ? td.title : null; })()")
        ok(tip and '1: açık' in tip, 'değer hücresinin ipucunda açıklama: ' + repr(tip))
        # düzenleme: Shift+Enter yeni satır; değer şablona yazılır
        k = await f.evaluate("[...document.querySelectorAll('#lvWrap textarea.cmulti')].findIndex(t => t.value)"); ta = f.locator('#lvWrap textarea.cmulti').nth(k)
        await ta.click(); await pg.keyboard.press('Control+End'); await pg.keyboard.type('x'); await pg.keyboard.press('Shift+Enter'); await pg.keyboard.type('3: test')
        await pg.wait_for_timeout(1200); await pg.screenshot(path='/tmp/pw_tlmdesc.png')
        rows = await f.evaluate("TPLive.colValues('desc').map(x => Array.isArray(x) ? x[0] : (x && x.v != null ? x.v : x)).map(String)"); print('   ', rows)
        ok(any(x.endswith('\n3: test') for x in rows), 'düzenlenen açıklama şablona yazıldı (yeni satırla)')
        await f.evaluate("document.activeElement.blur()")
        # çözülen veriye girmez
        await f.evaluate("document.querySelector('#lvConnect').click()"); await pg.wait_for_timeout(400)
        await f.wait_for_function("!document.querySelector('#btnRunMv').disabled", timeout=30000)
        await f.evaluate("document.querySelector('#btnRunMv').click()")
        await pg.wait_for_function("S.files.some(f => f.tlm)", timeout=120000)
        nm = await pg.evaluate("S.files.find(f => f.tlm).channels.map(c => c.name).filter(n => /ackl|anlam|desc/i.test(n))")
        ok(nm == [], 'açıklama kanal olarak gelmedi')
        ok(not errs, 'sayfa hatası yok ' + str(errs[:3]))
        await b.close()
asyncio.run(main())
if fails: print('BAŞARISIZ', len(fails)); raise SystemExit(1)
print('OK')
