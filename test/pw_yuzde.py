# v3.13 (sentetik): ilerleme yüzdesi — dosya açma, kanal yükleme, analizler, akustik temizleme, dışa aktarma, Kod sekmesi, model
import asyncio, os, tempfile, zlib, struct
import numpy as np, scipy.io as sio
from playwright.async_api import async_playwright
URL = 'file://' + os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../dist/matview.html')
async def main():
    fail = []; tmp = tempfile.mkdtemp()
    def ok(c, m):
        if not c: fail.append(m); print('HATA', m)
    n = 3000000; t = np.arange(n) / 10000.; rng = np.random.default_rng(1); a = np.sin(2 * np.pi * 50 * t) + .3 * rng.standard_normal(n); a[rng.integers(0, n, 200)] += 8
    sio.savemat(tmp + '/b.mat', {'t': t[:, None], 'ivme_a': a[:, None], 'ivme_b': np.roll(a, 5)[:, None]}, do_compression=True)
    with open(tmp + '/tablo.csv', 'w') as f: f.write('zaman,deger\n' + '\n'.join(f'{i / 100},{i % 7}' for i in range(150000)))
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1300, 'height': 850}, accept_downloads=True); pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); ev = pg.evaluate
        await pg.add_init_script("delete window.showSaveFilePicker; delete window.showOpenFilePicker"); await pg.goto(URL); await pg.wait_for_timeout(500)
        # her iş metni için görülen yüzdeler
        await ev("""() => { window.PC = {}; const rec = () => { const b = document.querySelector('#busy'); if (b.classList.contains('hidden')) return; const k = document.querySelector('#busytxt').textContent, m = /^%(\\d+)/.exec(document.querySelector('#busypct').textContent); if (!m) { (PC.hata = PC.hata || []).push(k); return; } const L = PC[k] = PC[k] || []; if (L[L.length - 1] !== +m[1]) L.push(+m[1]); }; new MutationObserver(rec).observe(document.querySelector('#busy'), {subtree: true, childList: true, characterData: true, attributes: true}); }""")
        async def seen(key, mn, name=None):
            q = await ev("k => { const r = Object.entries(PC).filter(([n]) => n.startsWith(k)).map(q => q[1]); for (const n in PC) if (n.startsWith(k)) delete PC[n]; return r; }", key); L = q[-1] if q else []
            ok(len(L) >= mn and all(L[i] >= L[i - 1] for i in range(1, len(L))) and L[-1] <= 100, f'{name or key}: {L}')
        await pg.set_input_files('#fileIn', tmp + '/b.mat'); await pg.wait_for_function("S.files.length === 1 && !S.busyDepth"); await seen('Dosya taranıyor', 2)
        await ev("addToNewAxes(S.files[0].channels.filter(c => /ivme/.test(c.name)), true)"); await pg.wait_for_function("S.plot.axes.length && !S.busyDepth"); await seen('Veri yükleniyor', 3)
        async def job(js, key, mn, pre=''):
            if pre: await ev(pre)
            await ev(js); await pg.wait_for_function("!S.busyDepth", timeout=120000); await seen(key, mn)
        await ev("setTab('ana')") if False else None
        await ev("() => { for (const t of document.querySelectorAll('[data-tab]')) t.click(); }")
        await job("computeSpectrum && computeSpectrum()", 'Spektrum hesaplanıyor', 4); await job("switchView('time') || computeSpectrogram()", 'Spektrogram', 3)
        for fn, key, mn in [('computeOctave', 'Bant seviyeleri', 3), ('computeSRS', 'SRS', 5), ('envRun', 'Zarf', 5), ('fdsRun', 'Yorulma', 3), ('distRun', 'Genlik dağılımı', 2), ("findOutliers.bind(null, 'hampel')", 'Aranıyor', 5), ('autoSpikeClean.bind(null, false)', 'Gürültü aranıyor', 5)]: await job(f"(async () => {{ switchView('time'); await ({fn})(); }})()", key, mn)
        await job("(async () => { switchView('time'); await acAuto(false); await acAddClean(); })()", 'Temizleniyor', 5); await seen('Parazitler', 4)
        await ev("switchView('time')")
        async with pg.expect_download() as d: await ev("exportData('csv')")
        await d.value; await seen('Dışa aktarılıyor', 5); ok('hata' not in await ev("PC"), 'yüzdesiz an ' + str(await ev("PC.hata")))
        await pg.set_input_files('#fileIn', tmp + '/tablo.csv'); await pg.wait_for_function("!$('#modal').classList.contains('hidden')", timeout=60000); await seen('Tablo okunuyor', 2); await ev("$('#modal').classList.add('hidden')")
        # Kod sekmesi: döngü, ode45, waitbar
        await ev("""() => { codeBuildView(); switchView('code'); window.KP = []; new MutationObserver(() => { const e = $('#codeProg'); if (e.textContent) KP.push([e.textContent, e.title]); }).observe($('#codeProg'), {childList: true, characterData: true, subtree: true}); }""")
        async def kod(src):
            await ev("KP.length = 0"); await ev("s => codeRunText(s, 0, 'x.m', 'betik', -1)", src); await pg.wait_for_function("!CODE.running", timeout=60000); return await ev("KP")
        r = await kod("s = 0;\nfor k = 1:400\n  A = rand(160); s = s + sum(sum(A*A));\nend"); q = [int(x[0][1:].split(' ')[0]) for x in r if x[0].startswith('%')]; ok(len(q) >= 3 and q == sorted(q) and any('2. satır' in x[1] for x in r), 'betik döngüsü ' + str(r[:6])); ok(await ev("$('#codeProg').textContent") == '', 'bitince temizlenir')
        r = await kod("w = waitbar(0, 'Hesap'); for k = 1:20, waitbar(k/20, w); s = 0; for j = 1:40000, s = s + j; end, end"); ok(any(x[1] == 'Hesap' or x[0].startswith('%') for x in r), 'waitbar ' + str(r[:4]))
        # model
        await ev("switchView('model'); smSet(smDemo()); SMU.m.cfg.dt = '0.000002'; window.MP = []; new MutationObserver(() => MP.push($('.smmsg').textContent)).observe($('.smmsg'), {childList: true, subtree: true, characterData: true})"); await ev("smRun()"); await pg.wait_for_function("!SMU.run", timeout=60000); r = [x for x in await ev("MP") if '%' in x]; ok(len(r) >= 3, 'model yüzdesi ' + str(r[:5]))
        ok(not errs, 'sayfa hatası ' + str(errs)); await b.close()
    print('pw_yuzde', 'OK' if not fail else f'{len(fail)} HATA'); raise SystemExit(1 if fail else 0)
asyncio.run(main())
