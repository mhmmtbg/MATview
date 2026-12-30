# v3.10 (sentetik): FDS, zarf, sinüs tarama, dağılım kartları; algılayıcı listesi, SHA-256, araç arama, görev rehberi, örnek kayıt
import asyncio, hashlib, os, sys
import numpy as np, scipy.io as sio
from playwright.async_api import async_playwright
URL = 'file://' + os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../dist/matview.html')
async def main():
    fail = []
    def ok(c, m):
        if not c: fail.append(m); print('HATA', m)
    sio.savemat('/tmp/a2.mat', {'t': np.arange(4e5)[:, None] / 1000., 'gerilim_X1': np.sin(np.arange(4e5) / 50)[:, None]})
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1400, 'height': 900}); pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); ev = pg.evaluate
        await pg.goto(URL); await pg.wait_for_timeout(600); await pg.screenshot(path='/tmp/a2_w.png'); await pg.click('#wDemo'); await pg.wait_for_function("S.files.length === 1 && S.plot.axes.length === 1", timeout=60000); await pg.wait_for_timeout(500)
        await pg.screenshot(path='/tmp/a2_d.png'); ok(await pg.is_visible('#taskg') and 'Rastgele titreşim' in await pg.inner_text('#taskg'), 'görev rehberi')
        await pg.click('#taskg >> text=Sahayla hasar'); await pg.wait_for_timeout(200); ok(await ev("S.tab") == 'test' and await ev("(() => { const r = cardAll().find(z => z.t.startsWith('Yorulma')).el.getBoundingClientRect(); return r.top > 0 && r.top < innerHeight; })()"), 'adım kartı açar')
        ok(all(await ev("Object.values(TASKS).flatMap(t => t[1]).map(s => s[1]).filter(c => c && c !== '@rep').map(c => cardAll().some(z => z.t.startsWith(c)))")), 'rehber kartlarının hepsi var')
        sel = lambda n: ev("async n => { const c = S.files[0].channels.filter(q => n.includes(q.name)); await addToNewAxes(c, true); const ax = S.plot.active = S.plot.axes.at(-1); ax.active = ax.traces.findIndex(t => t.ch.name === n[0]); S.plot.fitAll(); }", n)
        # FDS: aynı profil, aynı süre ≈ 1; kısa test kapsamaz
        await sel(['kontrol_ivme'])
        r = await ev("""async()=>{ const ax = S.plot.active; ax.xlim = [61, 89]; S.plot.linkX = false; $('#fdScope').value = 'vis'; $('#fdF1').value = 30; $('#fdF2').value = 400; $('#fdB').value = 4; a2Profs(); $('#fdProf').value = 'pdemo'; $('#fdLife').value = 1; const o = []; for (const t of [60, 5]) { $('#fdTest').value = t; await fdsRun(); o.push(_fds.rows.find(q => q[0].startsWith('Test profili'))[1]); if (t === 60) o.push(Math.max(..._fds.eq.filter(q => q[0] > 40 && q[0] < 300).map(q => Math.abs(q[1] / .02 - 1)))); } const n = S.profiles.length; fdsSaveProf(); o.push(S.profiles.length - n, S.specPlot.axes.length); return o; }""")
        ok(r[1] < .25 and r[2].startswith('KAPSAMIYOR') and r[3] == 1 and r[4] == 2, 'FDS ' + str(r)); await pg.screenshot(path='/tmp/a2_f.png')
        await sel(['rulman_ivme']); r = await ev("async()=>{ $('#enF0').value = 87.3; await envRun(); return [S.specPlot.axes[0].traces[0].peaks.map(p => p.x), _env.note]; }"); ok(any(abs(x - 87.3) < 1 for x in r[0]) and 'Arıza frekansı' in r[1], 'zarf ' + str(r)); await pg.screenshot(path='/tmp/a2_e.png')
        await sel(['tarama_kontrol', 'tarama_cevap']); r = await ev("async()=>{ await sweepRun(); return _swp; }"); q = r['rows'][0]; ok(abs(float(q[1].replace(',', '.')) - 140) < 4 and abs(float(q[3].replace(',', '.')) - 20) < 4 and len(r['rows']) == 1 and await ev("S.specPlot.harm == null"), 'tarama ' + str(r)); await pg.screenshot(path='/tmp/a2_s.png')
        await sel(['cevap_ivme', 'kontrol_ivme']); r = await ev("async()=>{ S.plot.active.xlim = [61, 89]; await distRun(); return _dst.rows; }"); ok(len(r) == 2 and all('Gauss' in x[7] for x in r), 'dağılım ' + str(r)); await pg.screenshot(path='/tmp/a2_g.png')
        n0 = await ev("REP.items.length"); await ev("a2rep(_fds); a2rep(_swp)"); ok(await ev("REP.items.length") == n0 + 2, 'rapora ekle')
        # araç arama
        await pg.keyboard.press('Control+k'); await pg.fill('#cfQ', 'şok darbe'); await pg.screenshot(path='/tmp/a2_k.png'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(200); ok(await ev("S.tab === 'test' && document.querySelector('.cardhit h4').textContent.includes('Şok darbe') && document.querySelector('.cardhit h4').getAttribute('aria-expanded') === 'true'"), 'Ctrl+K')
        # algılayıcı: geçmiş kalibrasyon, V → g, yöntem metni, oturum; SHA-256
        await pg.set_input_files('#fileIn', '/tmp/a2.mat'); await pg.wait_for_function("S.files.length === 2"); await pg.wait_for_timeout(500)
        await ev("sensDlg()"); f = pg.locator('#sensT tbody input'); 
        for i, v in enumerate(['gerilim_X1', '352C33', 'SN-7', '100', 'g', '2024-01-31', '13', '5']): await f.nth(i).fill(v)
        await pg.screenshot(path='/tmp/a2_n.png'); await pg.click('#mfoot >> text=Kaydet')
        r = await ev("""async()=>{ const c = S.files[1].channels.find(q => q.name.endsWith('gerilim_X1')); c.unit = 'V'; await addToNewAxes([c], true); S.plot.active = S.plot.axes.at(-1); await sensApply(); const d = S.derived.channels.at(-1), o = [d.unit, d.data[100] / c.data[100], sensRows().find(q => /gerilim/.test(q[0])), $('#snInfo').textContent]; await shaRun([S.files[1]]); o.push(S.files[1].sha, $('#shaT').value); $('#modal').classList.add('hidden'); o.push(methodText().join(' ')); let s; const k = saveBlob; saveBlob = async b => { s = await b.text(); }; await saveSession(); saveBlob = k; const j = JSON.parse(s); o.push(j.sens.length, j.timing.map(t => t.sha)); return o; }""")
        H = hashlib.sha256(open('/tmp/a2.mat', 'rb').read()).hexdigest(); ok(r[0] == 'g' and abs(r[1] - 10) < 1e-9 and '28.02.2025 (GEÇMİŞ)' in r[2][5] and 'geçmiş' in r[3], 'algılayıcı ' + str(r[:4])); ok(r[4] == H and H in r[6] and 'SN-7' in r[6] and r[7] == 1 and H in r[8], 'SHA-256 / yöntem / oturum')
        r = await ev("[0, 3, 55, 56, 63, 64, 65, 200].map(n => { const s = shaCore(); s.update(new Uint8Array(n).fill(97)); return s.hex(); })"); ok(r == [hashlib.sha256(b'a' * n).hexdigest() for n in (0, 3, 55, 56, 63, 64, 65, 200)], 'SHA-256 sınırları')
        ok(not errs, str(errs)); await ctx.close()
        ctx = await b.new_context(viewport={'width': 400, 'height': 820}, has_touch=True, is_mobile=True); pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); await pg.goto(URL); await pg.wait_for_timeout(600); await pg.screenshot(path='/tmp/a2_m.png')
        await pg.tap('#btnSet'); await pg.tap('#btnFind'); await pg.fill('#cfQ', 'zarf'); await pg.tap('.cfl button >> nth=0'); await pg.wait_for_timeout(400); ok(await pg.evaluate("S.tab") == 'analyze', 'telefon arama'); await pg.screenshot(path='/tmp/a2_m2.png'); ok(not errs, str(errs)); await b.close()
    print('ANA2', 'HATA %d' % len(fail) if fail else 'TAMAM'); sys.exit(1 if fail else 0)
asyncio.run(main())
