# v3.11 (sentetik): soldaki kanallar Kod sekmesinde adıyla tanınır (betik + komut satırı); sürükleyince ad yazılır
import asyncio, os
import numpy as np, scipy.io as sio
from playwright.async_api import async_playwright
URL = 'file://' + os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../dist/matview.html')
async def main():
    fail = []
    def ok(c, m):
        if not c: fail.append(m); print('HATA', m)
    n = 5000; t = np.arange(n) / 1000.; col = lambda v: v[:, None].astype(float)
    sio.savemat('/tmp/kk1.mat', {'t': col(t), 'ivme_X': col(np.sin(t * 20)), 'ivme_Y': col(np.cos(t * 20) * 2), 'max': col(t * 0 + 7), 'hiz_Z': col(t * 3)})
    sio.savemat('/tmp/kk2.mat', {'t': col(t), 'ivme_X': col(t * 0 + 5)})
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await (await b.new_context(viewport={'width': 1400, 'height': 900})).new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); ev = pg.evaluate
        await pg.goto(URL); await pg.wait_for_timeout(500); await pg.set_input_files('#fileIn', '/tmp/kk1.mat'); await pg.wait_for_function("S.files.length === 1"); await pg.wait_for_timeout(300)
        names = await ev("S.files[0].channels.map(c => [c.name, c.rest, chcName(c)])"); print(names)
        run = lambda code, lab='b.m': ev("""async ([c, l]) => { codeOut('', 'clc'); await codeRunText(c, 0, l, 'betik', -1); for (let i = 0; i < 400 && CODE.running; i++) await sleep(25); await sleep(60); return $('#codeOut').textContent; }""", [code, lab])
        o = await run("m = max(abs(ivme_X)); fprintf('%.4f %d %d\\n', m, size(ivme_X,1), size(ivme_X,2)); fprintf('%.3f %.1f\\n', ivme_X_t(1001), ivme_X_fs);"); ok('1.0000 5000 1' in o and '1.000 1000.0' in o, 'betik: ' + o)
        o = await run("sum(ivme_Y(1:10) > 1.9)", '>>'); ok('10' in o and 'Hata' not in o, 'komut satırı: ' + o); ok(await ev("CODE.ws.some(v => v.n === 'ivme_X' && v.sz.replace(/\\s/g,'') === '5000×1')"), 'çalışma alanında')
        # gerçek komut satırı kutusu
        await ev("switchView('code')"); await pg.fill('#codeCmd', 'ortalama = mean(hiz_Z)'); await pg.press('#codeCmd', 'Enter'); await pg.wait_for_timeout(700); ok('7.49' in await pg.inner_text('#codeOut'), 'komut kutusu')
        # değiştirilmiş değişken: betik yeniden okur, komut satırı korur; kullanıcının değişkeni öncelikli; işlev adı gölgelenmez
        await run("ivme_Y = ivme_Y*10; a1 = max(ivme_Y);"); o = await run("ivme_Y = ivme_Y*10; disp(max(ivme_Y))"); ok('20' in o and '200' not in o and 'yeniden okundu' in o, 'üst üste uygulanmaz: ' + o); o = await run("disp(max(ivme_Y))", '>>'); ok('20' in o, 'komut satırı değişeni korur ' + o)
        o = await run("ivme_X = 3; disp(ivme_X + 1)", '>>'); ok('4' in o, 'atama'); o = await run("clear ivme_X; hiz_Z(1) = 99; disp([hiz_Z(1) numel(ivme_X)])", '>>'); ok('99' in o and '5000' in o, 'clear sonrası: ' + o); o = await run("clear hiz_Z; disp(hiz_Z(1))", '>>'); ok(o.strip().split('\n')[-1].strip() == '0', 'önbellek bozulmadı: ' + o)
        o = await run("x = max([1 2 3]); s = 'ivme_Y'; y = numel(ch('ivme_Y')); disp([x y])"); ok('3' in o and '5000' in o, 'işlev adı / ch: ' + o)
        o = await run("disp(f1(2));\nfunction r = f1(k)\nr = k + ivme_X(1);\nend"); ok('argüman olarak' in o, 'işlev içi ipucu: ' + o)
        # lint: tanımsız uyarısı yok, gerçekten tanımsız olana var
        L = await ev("lintCheck ? 0 : 0") if await ev("typeof lintCheck === 'function'") else None
        await ev("codeNewDoc('k.m', 'q1 = ivme_X_t + 1;\\nq2 = yokboyle + 1;\\n'); switchView('code'); lintRun()"); L = await ev("JSON.stringify(LINT.list || LINT.items || LINT)"); ok('yokboyle' in L and "'ivme_X" not in L, 'lint ' + L[:300])
        # sürükle-bırak (gerçek fare): betiğe ve komut satırına
        await ev("codeNewDoc('s.m', 'y = ;\\n'); switchView('code'); for (const f of S.files) { S.fopen.add(f.id); for (const c of f.channels) S.open.add(f.id + '/' + c.dev); } renderTree()"); await pg.wait_for_timeout(200)
        row = pg.locator('.trow[draggable=true]', has_text='ivme_X').first if await pg.locator('.trow', has_text='ivme_X').count() else pg.locator('.trow[draggable=true]', has_text='X').first
        await row.scroll_into_view_if_needed(); bx = await row.bounding_box(); ed = await pg.locator('#codeEd').bounding_box(); cw = await ev("(() => { const g = document.createElement('canvas').getContext('2d'); g.font = getComputedStyle($('#codeEd')).font; return g.measureText('M').width; })()")
        async def drag(x, y):
            await pg.mouse.move(bx['x'] + 90, bx['y'] + 8); await pg.mouse.down(); await pg.mouse.move(bx['x'] + 140, bx['y'] + 20, steps=4); await pg.mouse.move(x, y, steps=8); await pg.wait_for_timeout(100); await pg.mouse.up(); await pg.wait_for_timeout(300)
        pad = await ev("parseFloat(getComputedStyle($('#codeEd')).paddingLeft)"); await drag(ed['x'] + pad + 4 * cw, ed['y'] + 14); v = await ev("$('#codeEd').value"); ok(v == 'y = ivme_X;\n', 'betiğe bırakma: ' + repr(v)); ok('ivme_X' in await ev("$('.codearea pre, .codearea .codehl') ? $('.codearea').textContent : ''"), 'renklendirme güncellendi')
        await pg.keyboard.press('Control+z'); ok(await ev("$('#codeEd').value") == 'y = ;\n', 'geri al')
        cb = await pg.locator('#codeCmd').bounding_box(); await drag(cb['x'] + 30, cb['y'] + 8); ok(await ev("$('#codeCmd').value") == 'ivme_X', 'komut satırına bırakma'); ok(await ev("S.plot.axes.length") == 0, 'grafiğe eklenmedi')
        # menüden; aynı adlı iki dosya; adı işlevle çakışan kanal
        await pg.set_input_files('#fileIn', '/tmp/kk2.mat'); await pg.wait_for_function("S.files.length === 2"); await pg.wait_for_timeout(300)
        r = await ev("[0,1].map(i => chcName(S.files[i].channels.find(c => c.name.endsWith('ivme_X'))))"); ok(r == ['ivme_X_kk1', 'ivme_X_kk2'], 'dosya ekli adlar ' + str(r)); o = await run("disp([max(ivme_X_kk1) max(ivme_X_kk2)])"); ok('1.0000' in o and '5.0000' in o, 'iki dosya: ' + o); o = await run("clear ivme_X; disp(max(ivme_X))"); ok('2 dosyada var; kk2.mat' in o, 'belirsiz not: ' + o)
        ok(await ev("chcName(S.files[0].channels.find(c => c.name.endsWith('max')))") == 'max_kk1', 'işlev adı'); o = await run('disp(max_kk1(1))'); ok('7' in o, 'işlev adıyla çakışan ' + o); await ev("codeNewDoc('m.m', ''); switchView('code'); $('#codeEd').focus(); chcInsert(S.files[0].channels.filter(c => /ivme_Y|hiz/.test(c.name)))"); v = await ev("$('#codeEd').value"); ok(sorted(v.split(', ')) == ['hiz_Z', 'ivme_Y'], 'menü ' + v)
        # ad değişince yeni ad; tamamlama
        ok(await ev("cedCandidates({kind:'id', pre:'ivm', start:0}).some(x => x.t === 'ivme_X_kk1' || x.t === 'ivme_Y')"), 'tamamlama'); await ev("(() => { const c = S.files[0].channels.find(c => c.name.endsWith('hiz_Z')); c.name = c.rest = c.label = 'Hız Ölçümü (m/s)'; renderTree(); })()"); o = await run("disp(numel(Hiz_Olcumu_m_s))"); ok('5000' in o, 'Türkçe / geçersiz karakterli ad: ' + o)
        ok(await ev("[...chcWords(\"a = b'; c.accX = 1; for k = 1:3, d(k) = e2; end % yorum\\n[p, q] = size(r); s = 'metin'; u = u + 1; v == w\")].join()") == 'b,c,for,k,d,e2,end,size,r,u,v,w', 'sözcükler ' + str(await ev("[...chcWords(\"a = b'; c.accX = 1; for k = 1:3, d(k) = e2; end % yorum\\n[p, q] = size(r); s = 'metin'; u = u + 1; v == w\")].join()")))
        ok(not errs, 'sayfa hatası ' + str(errs)); await b.close()
    print('pw_kanalkod', 'OK' if not fail else f'{len(fail)} HATA'); raise SystemExit(1 if fail else 0)
asyncio.run(main())
