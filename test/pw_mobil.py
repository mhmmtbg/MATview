# Telefon düzeni ve dokunma: çekmeceler, kanal seçimi, sıkıştırarak yakınlaştırma, yön kilidi, basılı tutma, çift dokunuş, Android köprüsü (sahte)
import asyncio, os, sys, http.server, threading, json, urllib.parse
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'; E = '/tmp/_mv_mobil/'; os.makedirs(E, exist_ok=True); bad = []
def ok(c, m, x=''):
    print('ok  ' if c else 'HATA', m, '' if c else x)
    if not c: bad.append(m)
open(E + 'v.csv', 'w').write('t,a,b,c\n' + ''.join(f'{i/100:.2f},{i%50},{(i*7)%31},{i}\n' for i in range(2000)))
# Android kabuğundaki sunucunun taklidi (aynı istekler; dosyalar bellekte)
FS = {'/k': None}; LOG = []; HTML = open(ROOT + 'dist/matview.html', 'rb').read()
class H(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def out(self, b=b'', st=200, ty='text/plain'): self.send_response(st); self.send_header('Content-Type', ty); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do(self):
        u = urllib.parse.urlparse(self.path); q = dict(urllib.parse.parse_qsl(u.query)); body = self.rfile.read(int(self.headers.get('Content-Length') or 0))
        if u.path == '/': return self.out(HTML, ty='text/html; charset=utf-8')
        if q.get('t') != 'saf-test': return self.out(b'yetkisiz', 403)
        p = q.get('p'); LOG.append((u.path, p, q.get('a')))
        if u.path == '/write': FS[p] = (FS.get(p) or b'' if q.get('a') == '1' else b'') + body
        elif u.path == '/mkdir': FS[p] = None
        elif u.path == '/remove': FS.pop(p, None)
        elif u.path == '/exists': return self.out(b'1' if p in FS else b'0')
        elif u.path == '/read': return self.out(FS[p])
        elif u.path == '/shared': LOG.append(('paylaşım', None)); return self.out(open(E + 'v.csv', 'rb').read())
        elif u.path == '/list': return self.out(json.dumps([{'name': k[len(p) + 1:], 'dir': v is None, 'size': len(v or b''), 'mtime': 1} for k, v in FS.items() if k.startswith(p + '/') and '/' not in k[len(p) + 1:]]).encode())
        self.out()
    do_GET = do_POST = do_PUT = do
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); PORT = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
FAKE = '''window.MVAndroid = {log: [], sh: [{i: 0, name: 'v.csv', size: 1}], info: () => JSON.stringify({port: %d, token: 'saf-test'}), shared() { return JSON.stringify(this.sh); }, sharedDone(i) { this.sh = this.sh.filter(x => x.i !== i); this.log.push('bitti'); }, pickSave(id, n) { setTimeout(() => mvaDone(id, '/' + n), 5); }, pickDir(id) { setTimeout(() => mvaDone(id, '/k'), 5); }, allowDir: p => p === '/k', openFolder: () => true, awake() {}, fullscreen() {}, bars() {}, copy(t) { this.log.push(t); }, print(h, n) { this.log.push('yazdir ' + n); }};''' % PORT
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(); cx = await br.new_context(viewport={'width': 393, 'height': 800}, device_scale_factor=2, is_mobile=True, has_touch=True); pg = await cx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await pg.wait_for_timeout(400); cdp = await cx.new_cdp_session(pg)
        T = lambda ty, pts: cdp.send('Input.dispatchTouchEvent', {'type': ty, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
        async def drag(a, b, n=8):   # a, b: parmak başına başlangıç / bitiş
            await T('touchStart', a[:1])
            if len(a) > 1: await T('touchStart', a)
            for k in range(1, n + 1): await T('touchMove', [(u[0] + (v[0] - u[0]) * k / n, u[1] + (v[1] - u[1]) * k / n) for u, v in zip(a, b)])
            await T('touchEnd', []); await pg.wait_for_timeout(420)   # tarayıcı kaydırmadan hemen sonraki dokunuşu yutar
        ok(await pg.evaluate("document.body.classList.contains('mob') && document.documentElement.classList.contains('touch')"), 'telefon düzeni açık')
        await pg.set_input_files('#fileIn', [E + 'v.csv']); await pg.wait_for_timeout(700)
        if await pg.evaluate("!document.querySelector('#modal').classList.contains('hidden')"): await pg.evaluate("document.querySelector('#mfoot button.primary').click()")
        await pg.wait_for_function("S.files.length === 1 && S.files[0].channels.length >= 3"); await pg.evaluate("S.plot.axes.length = 0; S.plot.active = null; refreshAll()")
        ok(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth && $('#center').getBoundingClientRect().width === innerWidth"), 'yatay taşma yok, grafik tam genişlik')
        await pg.tap('#mobL'); await pg.wait_for_timeout(260); ok(await pg.evaluate("$('#left').getBoundingClientRect().left === 0"), 'sol çekmece'); await pg.evaluate("S.open = new Set(S.open); renderTree()")
        rows = pg.locator('#tree .trow:has(.fav)'); n = await rows.count(); await rows.nth(n - 2).tap(); await pg.wait_for_timeout(450); await rows.nth(n - 1).tap(); await pg.wait_for_timeout(100); ok(await pg.evaluate("S.selCh.size") == 2, 'dokunarak çoklu seçim', await pg.evaluate("S.selCh.size"))
        ok(await pg.evaluate("[...document.querySelectorAll('#tree .trow')].every(r => r.getBoundingClientRect().height >= 38)"), 'satır yüksekliği')
        await pg.tap('#btnStack'); await pg.wait_for_timeout(500); ok(await pg.evaluate("S.plot.axes.length === 2 && !document.body.classList.contains('mob-l')"), 'alt alta çizildi, çekmece kapandı')
        r = await pg.evaluate("(() => { const b = S.plot.cv.getBoundingClientRect(), r = S.plot.axes[1].rect; return [b.left + r.x, b.top + r.y, r.w, r.h]; })()"); X = lambda f: r[0] + r[2] * f; Y = lambda f: r[1] + r[3] * f; lim = lambda: pg.evaluate("[S.plot.axes[1].xlim.slice(), S.plot.axes[1].ylim.slice(), S.plot.axes[1].yAuto]")
        l0 = await lim(); await drag([(X(.4), Y(.6)), (X(.6), Y(.6))], [(X(.2), Y(.6)), (X(.8), Y(.6))]); l1 = await lim()
        ok(abs((l1[0][1] - l1[0][0]) / (l0[0][1] - l0[0][0]) - 1 / 3) < .03 and l1[2], 'yatay sıkıştırma: x 3 kat yakınlaşır, y otomatik kalır', [l0, l1]); c0 = sum(l0[0]) / 2; ok(abs(sum(l1[0]) / 2 - c0) < .03 * (l0[0][1] - l0[0][0]), 'parmakların arası sabit kalır')
        await drag([(X(.7), Y(.5))], [(X(.4), Y(.53))]); l2 = await lim(); ok(abs((l2[0][0] - l1[0][0]) - .3 * (l1[0][1] - l1[0][0])) < .01 * (l1[0][1] - l1[0][0]) and l2[2], 'yatay kaydırma y eksenini elle ayara geçirmez', [l1, l2])
        await drag([(X(.5), Y(.4)), (X(.5), Y(.6))], [(X(.5), Y(.3)), (X(.5), Y(.7))]); l3 = await lim(); ok(abs((l3[1][1] - l3[1][0]) / (l2[1][1] - l2[1][0]) - .5) < .04 and l3[0] == l2[0], 'dikey sıkıştırma yalnız y', [l2, l3])
        await T('touchStart', [(X(.5), Y(.5))]); await pg.wait_for_timeout(600); await T('touchMove', [(X(.55), Y(.5))]); await T('touchEnd', []); await pg.wait_for_timeout(80); ok(await pg.evaluate("S.plot.cursors.length") == 1 and (await lim()) == l3, 'basılı tutma imleç koyar')
        for _ in range(2): await pg.touchscreen.tap(X(.3), Y(.7)); await pg.wait_for_timeout(60)
        await pg.wait_for_timeout(100); l4 = await lim(); ok(l4[0][1] - l4[0][0] >= .98 * (l0[0][1] - l0[0][0]), 'çift dokunuş sığdırır', l4)
        # işlem çubuğu: klavye gerekmeden seç / sil / geri al / imleç
        bar = lambda: pg.evaluate("$('#actbar').classList.contains('hidden') ? null : [$('#actbar .abt').textContent, [...document.querySelectorAll('#actbar button')].map(b => b.textContent)]"); btn = lambda t: pg.locator('#actbar button', has_text=t).first.tap()
        async def geo(): return await pg.evaluate("(() => { const b = S.plot.cv.getBoundingClientRect(), r = S.plot.axes[1].rect; return [b.left + r.x, b.top + r.y, r.w, r.h]; })()")
        await pg.evaluate("S.plot.cursors = []; S.plot.onChange('cursor')"); await pg.wait_for_timeout(80); ok(await bar() is None, 'gezinirken işlem çubuğu yok', await bar())
        await pg.tap('#tool-box'); await pg.wait_for_timeout(200); b = await bar(); ok(b and 'kutu çizin' in b[0] and 'Bitti' in b[1], 'kutu aracı yönergesi', b); r = await geo()
        await drag([(X(.2), Y(.35))], [(X(.6), Y(.95))]); await pg.wait_for_timeout(120); b = await bar(); ok(b and 'nokta seçili' in b[0] and b[1][:1] == ['Sil'] and 'Seçimi kaldır' in b[1], 'seçimde Sil düğmesi', b); await pg.screenshot(path='/tmp/ab1.png')
        n = await pg.evaluate('selCount()'); await btn('Sil'); await pg.wait_for_timeout(250); dc = lambda: pg.evaluate("S.files[0].channels.reduce((a, c) => a + (c.delCount || 0), 0)"); ok(n > 0 and await dc() == n, 'Sil düğmesi noktaları siler', [n, await dc()])
        t = await pg.evaluate("$('#toast').innerText"); ok('Ctrl' not in t and 'Geri al' in t, 'bildirimde kısayol yerine Geri al düğmesi', t); b = await bar(); ok('Geri al' in b[1], 'çubukta Geri al', b); await btn('Geri al'); await pg.wait_for_timeout(200); ok(await dc() == 0, 'geri alındı'); await btn('Yinele'); await pg.wait_for_timeout(200)
        await btn('Silinenler'); await pg.wait_for_timeout(100); await drag([(X(.2), Y(.35))], [(X(.6), Y(.95))]); await pg.wait_for_timeout(120); b = await bar(); ok('Geri getir' in b[1], 'silinmiş noktalarda Geri getir', b); await btn('Geri getir'); await pg.wait_for_timeout(200); ok(await dc() == 0, 'geri getirildi', [await dc(), await bar(), await pg.evaluate("$('#toast').innerText")])
        await drag([(X(.2), Y(.35))], [(X(.4), Y(.95))]); await pg.wait_for_timeout(120); await btn('Buraya yakınlaş'); await pg.wait_for_timeout(120); l = await lim(); ok(abs((l[0][1] - l[0][0]) / (l4[0][1] - l4[0][0]) - .2) < .03, 'seçime yakınlaşır', l); await pg.evaluate("S.plot.fitAll(false)")
        ok(await pg.evaluate("mvaBack()") and await pg.evaluate("S.plot.mode") == 'pan', 'geri tuşu araçtan çıkar'); await pg.tap('#tool-cursor'); await pg.wait_for_timeout(250); r = await geo(); await pg.touchscreen.tap(X(.3), Y(.5)); await pg.wait_for_timeout(250); await btn('İmleç ekle'); await pg.wait_for_timeout(150); r = await geo(); await pg.touchscreen.tap(X(.7), Y(.5)); await pg.wait_for_timeout(200); b = await bar(); ok(await pg.evaluate('S.plot.cursors.length') == 2 and 'Hepsini sil' in b[1], 'dokunarak ikinci imleç', b); await pg.screenshot(path='/tmp/ab2.png')
        await btn('Hepsini sil'); await pg.wait_for_timeout(100); ok(await pg.evaluate('S.plot.cursors.length') == 0, 'imleçler silindi'); await pg.tap('#tool-zoom'); await pg.wait_for_timeout(100); ok('Uzaklaş' in (await bar())[1], 'yakınlaştırma işlemleri'); await btn('Bitti'); await pg.wait_for_timeout(100); ok(await bar() is None, 'Bitti gezinmeye döner')
        ok(not await pg.evaluate("/\\((Ctrl|Shift|Delete)/.test($('#right').textContent)"), 'panellerde klavye kısayolu yazmaz', await pg.evaluate("($('#right').textContent.match(/.{30}\\((Ctrl|Shift|Delete).{20}/g) || []).slice(0, 4)"))
        await pg.tap('#mobR'); await pg.wait_for_timeout(260); ok(await pg.evaluate("Math.round($('#right').getBoundingClientRect().right) === innerWidth && $('#rbody').getBoundingClientRect().width > 250"), 'sağ çekmece'); ok(await pg.evaluate("mvaBack()") and not await pg.evaluate("document.body.classList.contains('mob-r')"), 'geri tuşu çekmeceyi kapatır')
        ok(await pg.evaluate("mvaBack()") is False, 'kapatacak bir şey yoksa geri tuşu uygulamaya kalır')
        await pg.evaluate("graphSpectrumAll()"); await pg.wait_for_function("S.view === 'spec'"); ok(not await pg.evaluate("document.body.classList.contains('mob-r')"), 'spektrum sonucu panelle örtülmez')
        for v in ('code', 'sgram', 'tlm'):
            await pg.evaluate(f"switchView('{v}')"); await pg.wait_for_timeout(300); ok(await pg.evaluate("getComputedStyle($('#toolbar')).display === 'none' && document.documentElement.scrollWidth <= innerWidth"), v + ' görünümü sığıyor')
        await pg.wait_for_function("TLM.ready"); f = next(x for x in pg.frames if x != pg.main_frame)
        ok(await f.evaluate("['#btnRunMv', '#lvConnect', '#lvPause', '#lvFrSlider'].every(q => { const r = document.querySelector(q).getBoundingClientRect(); return r.width > 20 && r.left >= 0 && r.right <= innerWidth; })"), 'telemetri düğmeleri ekranda')
        r2 = await f.evaluate("""(() => { const c = {type: 'line', num: 1, mode: '', sel: {a: new Set([1, 2])}, tips: [], series: [], L: null}; TP.touchBar(c); const q = () => { const e = document.querySelector('#tlAct'); return e && [e.firstChild.textContent, [...e.querySelectorAll('button')].map(b => b.textContent)]; }, a = q(); c.sel = {}; TP.touchBar(c); return [a, q()]; })()""")
        ok(r2[0][1] == ['Sil', 'Seçimi kaldır'] and r2[1] is None, 'telemetri şekillerinde işlem çubuğu', r2)
        await pg.evaluate("switchView('time')"); await pg.set_viewport_size({'width': 800, 'height': 360}); await pg.wait_for_timeout(300); ok(await pg.evaluate("document.body.classList.contains('mob') && S.plot.cv.getBoundingClientRect().height > 170"), 'yatay ekran', await pg.evaluate("S.plot.cv.getBoundingClientRect().height"))
        ok(not errs, 'sayfa hatası yok', errs[:2]); await cx.close()
        # --- Android köprüsü ---
        cx = await br.new_context(viewport={'width': 393, 'height': 800}); pg = await cx.new_page(); errs2 = []; pg.on('pageerror', lambda e: errs2.append(str(e))); await pg.add_init_script("if (window === top) {" + FAKE + "}"); await pg.goto(f'http://127.0.0.1:{PORT}/')
        await pg.wait_for_timeout(900); ok(await pg.evaluate("!matchMedia('(pointer:coarse)').matches && document.body.classList.contains('mob')"), 'kendini fareli bildiren telefonda da telefon düzeni')
        if await pg.evaluate("!document.querySelector('#modal').classList.contains('hidden')"): await pg.evaluate("document.querySelector('#mfoot button.primary').click()")
        await pg.wait_for_function("S.files.length === 1", timeout=8000); ok(LOG.count(('paylaşım', None)) == 1 and await pg.evaluate("MVAndroid.sh.length === 0"), '“MATView ile aç” dosyası bir kez yüklendi')
        ok(await pg.evaluate("saveBlob(new Blob([new Uint8Array(40 << 20).fill(7)]), 'buyuk.mat')"), 'kaydetme'); ok(len(FS['/buyuk.mat']) == 40 << 20 and [a for a in LOG if a[1] == '/buyuk.mat'] == [('/write', '/buyuk.mat', '0'), ('/write', '/buyuk.mat', '1'), ('/write', '/buyuk.mat', '1'), ('/close', '/buyuk.mat', None)], 'parça parça yazıldı ve kapatıldı', LOG[-6:])
        await pg.evaluate("(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['abc'])); a.download = 'x.txt'; document.body.append(a); a.click(); a.remove(); })()"); await pg.wait_for_timeout(400); ok(FS.get('/x.txt') == b'abc', 'indirme bağlantısı kaydetmeye çevrilir')
        FS['/k/b.m'] = b'x = 3\n'; FS['/k/alt'] = None; await pg.evaluate("wspPick()"); await pg.wait_for_function("WSP.items.length === 2"); ok(await pg.evaluate("wspGetFile('b.m').then(f => f.text())") == 'x = 3\n', 'klasör paneli okur'); await pg.evaluate("wspWriteOut('y.m', new Blob(['y']))"); ok(FS.get('/k/y.m') == b'y', 'klasöre yazar')
        await pg.wait_for_timeout(200); await pg.reload(); await pg.wait_for_function("WSP.items.length === 3", timeout=8000); ok(True, 'klasör yeniden açılışta hatırlanır')
        ok(not errs2, 'sayfa hatası yok (Android)', errs2[:2]); await cx.close()
        # masaüstü etkilenmez
        pg = await br.new_page(viewport={'width': 700, 'height': 500}); await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await pg.wait_for_timeout(300); ok(await pg.evaluate("!document.body.classList.contains('mob') && !document.documentElement.classList.contains('touch') && getComputedStyle($('#mobL')).display === 'none' && TREE_RH === 22"), 'dar masaüstü penceresi masaüstü düzeninde'); await br.close()
asyncio.run(main()); print('mobil:', 'OK' if not bad else 'HATA'); sys.exit(1 if bad else 0)
