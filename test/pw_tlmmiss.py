# Çöz ve MATView'de aç: başlığı bozuk çerçeve korunur, gelmeyen parametreler nedeniyle listelenir, kısa bayt dizisi kanal olur (sentetik)
import asyncio, os, json, struct, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'; E = '/tmp/_mv_miss/'; os.makedirs(E, exist_ok=True); FL = 512; N = 300; bad = []
def ok(c, m, x=''):
    print('ok  ' if c else 'HATA', m, '' if c else x)
    if not c: bad.append(m)
b = bytearray(N * FL)
for k in range(N):
    o = k * FL; b[o:o + 4] = bytes([0xC3, 0x5A]) + struct.pack('<H', k); b[o + 4:o + 8] = struct.pack('<I', k); b[o + 8:o + 11] = bytes([1, k % 7, 3])
for k in range(20, 290, 20): b[k * FL] ^= 4
open(E + 'k.bin', 'wb').write(b)
row = lambda *a: (list(a) + [''] * 15)[:15]
T = [row('Birim', 'Index', 'Değişken', 'Tip', 'Eleman Sayısı', 'Formül', 'Byte Endian', 'Bit Endian', 'Örnek Sayısı', 'Undersample Header', 'isUndersample', 'Etiket', 'Ref Min', 'Ref Max', 'Açıklama'), row('A', '4', 'n', 'uint32'), row('A', '8', 'dizi', 'byte', '3'), row('A', '8', 'kos', 'uint8', '1', 'if(x > 200) x'), row('A', '900', 'disari', 'uint8'), row('A', '4', 'n', 'uint16')]
json.dump({'app': 'telemetryParser', 'settings': {'version': 1, 'cols': 32, 'rows': 16, 'header': 'C3 5A', 'headerPos': 'start', 'counterEnabled': True, 'counterIndex': 2, 'counterType': 'uint16', 'frameTypes': [{'name': 'T', 'id': '0', 'templateName': 't', 'templateRows': T}]}}, open(E + 'ayarlar.json', 'w'))
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(); pg = await br.new_page(viewport={'width': 1500, 'height': 920}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await pg.wait_for_timeout(400)
        await pg.set_input_files('#fileIn', [E + 'ayarlar.json']); await pg.wait_for_function("typeof TLM !== 'undefined' && TLM.ready && TLM.win.TPHost.hasTemplates()", timeout=20000)
        f = next(x for x in pg.frames if x != pg.main_frame)
        ok(await f.evaluate("document.querySelector('#s_syncRepair') !== null && (document.querySelector('#btnSettings')||{click(){}}).click() === undefined"), 'onarım ayarı var')
        await pg.evaluate("tlmShow('file')"); await f.set_input_files('#fileInput', [E + 'k.bin']); await pg.wait_for_timeout(500)
        await f.evaluate("document.querySelector('#btnRunMv').click()"); await pg.wait_for_function("S.files.length === 1", timeout=20000)
        ch = await pg.evaluate("S.files[0].channels.map(c => c.name)"); ok(ch == ['A/n', 'A/dizi[0]', 'A/dizi[1]', 'A/dizi[2]', 'A/n_2'] or set(ch) >= {'A/n', 'A/dizi[0]', 'A/dizi[1]', 'A/dizi[2]', 'A/n_2'}, 'kanallar', ch)
        v = await pg.evaluate("(async () => { const g = async n => { const c = S.files[0].channels.find(c => c.name === n); await ensureLoaded(c); return Array.from(c.data); }; return [await g('A/n'), await g('A/dizi[1]')]; })()")
        ok(v[0] == list(range(N)), 'başlığı bozuk çerçeveler dahil tüm çerçeveler', len(v[0])); ok(v[1] == [k % 7 for k in range(N)], 'bayt dizisi değerleri')
        t = await pg.evaluate("document.body.innerText"); ok('2 parametre gelmedi' in t, 'bildirim', t[-300:])
        await pg.evaluate("tlmMissDlg([S.files[0]])"); await pg.wait_for_timeout(150); m = await pg.evaluate("document.querySelector('#mbody').innerText"); ok('A / kos' in m and 'hiç sağlanmadı' in m and 'A / disari' in m and 'dışına taşıyor' in m, 'liste nedenleri', m); await pg.screenshot(path='/tmp/miss.png')
        ok('2 parametre gelmedi' in await f.evaluate("document.querySelector('#result').innerText"), 'telemetri sonuç paneli', await f.evaluate("document.querySelector('#result').innerText")); ok(not errs, 'sayfa hatası yok', errs[:2]); await br.close()
asyncio.run(main()); print('tlmmiss:', 'OK' if not bad else 'HATA'); sys.exit(1 if bad else 0)
