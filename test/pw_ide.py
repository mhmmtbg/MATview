# Kod sekmesi IDE: kesme noktası, adımlama, çağrı yığını, koşullu durma, hatada durma, duraklat, değişken düzenleyici,
# komut penceresi (tamamlama, çok satır, geçmiş), input, profil, anahat, tanıma git, yeniden adlandır, girinti, sınıf dosyası, figürler
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'; bad = []
def ok(n, c, x=''):
    print('OK  ' if c else 'HATA', n, '' if c else x)
    if not c: bad.append(n)
MAIN = "a = 1;\nb = 2;\nc = topla(a, b);\nfor i = 1:5\n    c = c + i;\nend\ndisp(c)\n\nfunction r = topla(x, y)\n    r = x + y;\n    r = r * 10;\nend\n"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox', '--enable-features=SharedArrayBuffer']); pg = await b.new_page(viewport={'width': 1500, 'height': 950}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await pg.evaluate("switchView('code')"); await pg.wait_for_timeout(300)
        ev = pg.evaluate
        async def wait(js, t=8000):
            for _ in range(t // 50):
                if await ev(js): return True
                await pg.wait_for_timeout(50)
            return False
        idle = "!CODE.running"; paused = "!!IDE.pause"; st = "IDE.pause && IDE.pause.frames.map(f=>f.name+':'+f.line).join('|')"; out = "document.querySelector('#codeOut').innerText"
        async def cmd(s, w=idle): await pg.fill('#codeCmd', s); await pg.press('#codeCmd', 'Enter'); await pg.wait_for_timeout(120); await wait(w)
        await ev("t=>codeSetText(t)", MAIN); await pg.wait_for_timeout(400)
        box = await pg.locator('#codeGut').bounding_box(); await pg.mouse.click(box['x'] + 25, box['y'] + 6 + 18.85 * 2.5); ok('satır numarasına tıklama kesme noktası koyar', await ev("JSON.stringify(ideBps('betik1.m').map(b=>b.line))") == '[3]', await ev("JSON.stringify([...IDE.bps])"))
        await ev("ideToggleBp(8)"); ok('boş satır sonraki deyime kayar', await ev("ideBps('betik1.m').map(b=>b.line).join()") == '3,10', await ev("ideBps('betik1.m').map(b=>b.line).join()")); await ev("ideToggleBp(10)")
        await ev("codeRun('all')"); ok('kesme noktasında durur', await wait(paused) and await ev(st) == 'betik1:3', await ev(st)); ok('değişkenler görünür', await ev("CODE.ws.map(v=>v.n).join()") == 'a,b')
        await pg.screenshot(path='/tmp/ide1.png')
        await pg.keyboard.press('F11'); await wait(f"{st}==='topla:10|betik1:3'"); ok('F11 işleve girer', await ev(st) == 'topla:10|betik1:3', await ev(st)); ok('işlev değişkenleri', await ev("CODE.ws.map(v=>v.n).join()") == 'x,y')
        await pg.keyboard.press('F10'); await wait(f"{st}==='topla:11|betik1:3'"); ok('F10 adımlar', await ev(st) == 'topla:11|betik1:3', await ev(st))
        await cmd('r = r + 100;', paused); await cmd('r', paused); ok('duraklarken komut', 'r = 103' in (await ev(out)).replace('\n', ' '), (await ev(out))[-200:])
        await ev("ideCmd({c:'frame',i:1})"); await pg.wait_for_timeout(200); ok('çağrı yığınında üst çerçeve', await ev("CODE.ws.map(v=>v.n).join()") == 'a,b'); await ev("ideCmd({c:'frame',i:0})"); await pg.wait_for_timeout(150)
        await pg.keyboard.press('Shift+F11'); await wait(f"{st}==='betik1:4'"); ok('Shift+F11 çıkar', await ev(st) == 'betik1:4', await ev(st))
        await pg.keyboard.press('F5'); await wait(idle); ok('devam: değişen değer kullanılır', '1045' in await ev(out), (await ev(out))[-200:])
        await ev("IDE.bps.clear(); ideToggleBp(5,'i==4')"); await ev("codeRun('all')"); await wait(paused); ok('koşullu kesme noktası', await ev("CODE.ws.find(v=>v.n==='i').val") == "4" and await ev(st) == "betik1:5", await ev(st)); await pg.keyboard.press('Shift+F5'); await wait(idle); ok('bitir: çalışma alanı kalır', await ev("CODE.ws.some(v=>v.n==='c')"))
        await ev("IDE.bps.clear(); IDE.onErr=true; codeSetText('x=5;\\ny=f1(x);\\nfunction r=f1(q)\\nz=q*2;\\nr=z(7);\\nend')"); await ev("codeRun('all')"); ok('hatada durur', await wait(paused) and (await ev(st)).startswith('f1:5'), await ev(st)); ok('hata çerçevesi değişkenleri', await ev("CODE.ws.map(v=>v.n).join()") == 'q,z'); await pg.keyboard.press('F5'); await wait(idle); ok('hata + yığın bağlantısı', await ev("[...document.querySelectorAll('#codeOut button.lnk')].map(b=>b.textContent).join()") == 'f1 — betik1.m:5', await ev("[...document.querySelectorAll('#codeOut button.lnk')].map(b=>b.textContent).join()"))
        await ev("codeSetText('try\\n error(\"a\");\\ncatch\\n disp(7)\\nend')"); await ev("codeRun('all')"); await pg.wait_for_timeout(300); ok('try içinde durmaz', await wait(idle, 3000)); await ev("IDE.onErr=false")
        await ev("codeSetText('k=0;\\nwhile true\\n k=k+1;\\nend')"); await ev("codeRun('all')"); await pg.wait_for_timeout(400); await ev("idePauseReq()"); ok('duraklat', await wait(paused)); await ev("codeStop()"); ok('duraklarken durdur', await wait(idle) and await ev("CODE.ws.some(v=>v.n==='k')"))
        await cmd("A = magic(4); s.ad = 'x'; s.v = {1,[2 3]};"); await ev("ideVarOpen('A')"); await pg.wait_for_timeout(300); ok('değişken düzenleyici', await pg.locator('#ideVar td').count() == 16)
        await pg.locator('#ideVar td').first.dblclick(); await pg.keyboard.type('99'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(600); await cmd('A(1,1)'); ok('hücre düzenleme', 'ans = 99' in (await ev(out)).replace('\n', ' '), (await ev(out))[-120:])
        await pg.screenshot(path='/tmp/ide2.png'); await ev("ideVarOpen('s')"); await pg.wait_for_timeout(250); await pg.locator('#ideVar td.lnk').nth(1).dblclick(); await pg.wait_for_timeout(250); ok('yapı içine gezinme', await ev("IDE.watch.expr") == 's.v'); await ev("ideVarClose()")
        await pg.fill('#codeCmd', 'lins'); await pg.press('#codeCmd', 'Tab'); await pg.wait_for_timeout(100); v = await ev("document.querySelector('#codeCmd').value"); ok('Tab tamamlama', v.startswith('lins'), v); await pg.press('#codeCmd', 'Escape')
        await pg.fill('#codeCmd', 'for q=1:2'); await pg.press('#codeCmd', 'Enter'); await pg.keyboard.type("disp(q*11)"); await pg.press('#codeCmd', 'Enter'); await pg.keyboard.type('end'); await pg.press('#codeCmd', 'Enter'); await pg.wait_for_timeout(200); await wait(idle); ok('çok satırlı komut', '22' in (await ev(out))[-40:], (await ev(out))[-80:])
        await pg.press('#codeCmd', 'ArrowUp'); ok('geçmiş', 'for q=1:2' in await ev("document.querySelector('#codeCmd').value")); await pg.fill('#codeCmd', '')
        await ev("codeSetText('n = input(\"sayi? \"); ad = input(\"ad? \",\"s\"); fprintf(\"%d-%s\\\\n\", n*2, ad);')"); await ev("codeRun('all')"); await wait("!!IDE.cmdin"); await pg.fill('#codeCmd', '21'); await pg.press('#codeCmd', 'Enter'); await pg.wait_for_timeout(300); await wait("!!IDE.cmdin"); await pg.fill('#codeCmd', 'Ali'); await pg.press('#codeCmd', 'Enter'); await wait(idle); ok('input', '42-Ali' in await ev(out), (await ev(out))[-150:])
        await ev("t=>codeSetText(t)", MAIN); await ev("IDE.prof=true; codeRun('all')"); await pg.wait_for_timeout(300); await wait(idle); await pg.wait_for_timeout(200); ok('profil', await ev("document.querySelector('#mtitle').textContent") == 'Profil' and 'betik1.m:5' in await ev("document.querySelector('#mbody').innerText")); await pg.screenshot(path='/tmp/ide3.png'); await ev("closeModal()")
        ok('anahat', await ev("ideOutline(codeDoc().text).map(x=>x.n).join()") == 'topla'); await ev("ideGotoDef('topla')"); await pg.wait_for_timeout(100); ok('tanıma git', await ev("$('#codeEd').value.slice(0,$('#codeEd').selectionStart).split('\\n').length") == 9)
        await ev("(()=>{const e=$('#codeEd');const k=e.value.indexOf('r = x');e.focus();e.setSelectionRange(k,k)})()"); await ev("ideRename()"); await pg.wait_for_timeout(100); await pg.locator('#mbody input').fill('sonuc'); await pg.locator('#mfoot button').first.click(); t = await ev("$('#codeEd').value"); ok('yeniden adlandır (yalnız işlev içi)', 'function sonuc = topla' in t and 'sonuc = sonuc * 10' in t and 'for i' in t, t)
        ok('girinti', await ev("ideIndent('if a\\nb=1;\\nswitch c\\ncase 1\\nd=2;\\notherwise\\ne=3;\\nend\\nend\\nx=[1 2 ...\\n3];')") == 'if a\n    b=1;\n    switch c\n        case 1\n            d=2;\n        otherwise\n            e=3;\n    end\nend\nx=[1 2 ...\n    3];', await ev("ideIndent('if a\\nb=1;\\nswitch c\\ncase 1\\nd=2;\\notherwise\\ne=3;\\nend\\nend\\nx=[1 2 ...\\n3];')"))
        await ev("codeStoreCur(); codeNewDoc('Sayac.m','classdef Sayac < handle\\n properties\\n  n = 0\\n end\\n methods\\n  function art(o)\\n   o.n = o.n + 1;\\n  end\\n end\\nend\\n')"); await pg.wait_for_timeout(400); ok('sınıf dosyasında sahte sorun yok', await ev("LINT.diags.length") == 0, await ev("JSON.stringify(LINT.diags)")); await ev("IDE.bps.clear(); ideToggleBp(7)"); await cmd('q = Sayac; q.art(); q.art(); q.n', paused); ok('sınıf yönteminde durur', (await ev(st) or '').startswith('art:7'), await ev(st)); await ev("IDE.bps.clear()"); await ev("ideCmd({c:'cont'})"); await wait(idle); ok('sınıf dosyası çalışır', 'ans = 2' in (await ev(out)).replace('\n', ' ')[-60:], (await ev(out))[-100:])
        await ev("codeCloseDocs([CODE.docs.length-1])"); await ev("codeSetText('plot(')"); await ev("(()=>{const e=$('#codeEd');e.focus();e.setSelectionRange(5,5);ideSigHint()})()"); ok('imza ipucu', 'LineWidth' in await ev("$('#codeSig').textContent"))
        await ev("codeSetText('h=plot(1:3); subplot(2,2,1); surf(peaks(20)); colorbar; subplot(2,2,2); imagesc(magic(5)); subplot(2,2,3); contourf(peaks(20)); subplot(2,2,4); yyaxis left; plot(1:3); yyaxis right; bar([3 1 2]);')"); await ev("codeRun('all')"); await pg.wait_for_timeout(300); await wait(idle); await pg.wait_for_timeout(500); ok('figür: 3B + görüntü + çift eksen', await ev("CODE.figPlots.length") >= 4 and await ev("document.querySelectorAll('#v-fig .figcell').length") == 4, await ev(out))
        ok('sayfa hatası yok', not errs, errs[:3]); await b.close()
asyncio.run(main()); print('ide:', 'OK' if not bad else f'{len(bad)} HATA'); sys.exit(1 if bad else 0)
