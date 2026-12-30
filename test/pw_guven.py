# v3.09 (sentetik veri): sessiz hatalar — oturum/dosya eşleşmesi, gerçek zamanlı analiz, YETERSİZ VERİ kararı, uzun kayıt, ofsetli istatistik, birim ayrımı
import asyncio, os, sys
import numpy as np, scipy.io as sio
from playwright.async_api import async_playwright
URL = 'file://' + os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../dist/matview.html')
HELP = """()=>{ window.R0 = s => () => (s = (s * 16807) % 2147483647) / 2147483647; const r = R0(77); window.gs = () => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
 window.mk = (nm, d, fs, u) => { const c = addDerived(nm, d, null); c.dtS = 1 / fs; c.unit = u || ''; return c; }; window.show = async l => { await addToNewAxes(l, true); S.plot.active = S.plot.axes.at(-1); S.plot.fitAll(); return S.plot.active; };
 window.pkOf = t => { let m = 1; for (let i = 1; i < t.y.length; i++) if (t.y[i] > t.y[m]) m = i; return [t.x[m], t.y[m]]; }; window.amp = () => { $('#spScale').value = 'amp'; $('#spWin').value = 'flattop'; $('#spY').value = 'lin'; $('#spScope').value = 'all'; $('#spN').value = '4096'; };
 // paketli kanal: tarama g, örnek f(t)
 window.pkt = (nm, np, spp, fs, loss, f, seed) => { const q = R0(seed || 7), g = []; let k = 0; while (g.length < np) { if (q() > loss) g.push(k); k++; } const n = np * spp, d = new Float64Array(n); for (let i = 0; i < n; i++) d[i] = f((g[(i / spp) | 0] * spp + i % spp) / fs); const c = mk(nm, d, fs); c.g = Float64Array.from(g); c.spp = spp; c.Tpkt = spp / fs; return c; };
 window.sess = async () => { let o; const s = saveBlob; saveBlob = async b => { o = await b.text(); return true; }; try { await saveSession(); } finally { saveBlob = s; } return o; }; }"""
async def main():
    fail = []
    def ok(c, m):
        if not c: fail.append(m); print('HATA', m)
    t = np.arange(5000) / 1000.
    for k, a in (('kayit1', 1), ('kayit2', 2)): sio.savemat(f'/tmp/gv_{k}.mat', {'t': t[:, None], 'ivme': (a * np.sin(6 * t))[:, None], 'sayac': (np.arange(5000) * 2.)[:, None]})
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1400, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); ev = pg.evaluate
        await pg.goto(URL); await pg.wait_for_timeout(500); await ev(HELP)
        # 1) kayıp paket: genlik ve frekans doğru, not yazar
        r = await ev("async()=>{ const c = pkt('kayip', 6000, 10, 1000, .022, t => Math.sin(2*Math.PI*132.5*t)); await show([c]); amp(); await computeSpectrum(); return [...pkOf(S.specPlot.axes[0].traces[0]), $('#spInfo').textContent]; }")
        ok(abs(r[0] - 132.5) < .2 and .95 < r[1] <= 1.0 and 'eksik örnek' in r[2], 'kayıp paket ' + str(r))
        # çok kayıp: sonuç güvenilmez denir
        r = await ev("async()=>{ const c = pkt('cokkayip', 6000, 10, 1000, .3, t => Math.sin(2*Math.PI*20*t)); await show([c]); await computeSpectrum(); return $('#spInfo').textContent; }"); ok('GÜVENİLMEZ' in r, 'çok kayıp ' + r)
        # 2) zaman eşlemesi (2 kat, tamsayı sayaç + eşlemede görünen kayıplar): hız ve tepe gerçek zamana göre
        r = await ev("""async()=>{ const n = 40000, d = new Float64Array(n), k = new Float64Array(n), q = R0(5); let c0 = 0; for (let i = 0; i < n; i++) { if (i && q() < .001) c0 += 5; d[i] = Math.sin(2*Math.PI*50*c0*.002); k[i] = c0; c0++; }
          const c = mk('esli', d, 1000), z = mk('tik', k, 1000), M = await timeFromChannel(z, .002, 'zero'); c.tmap = M; const t1 = c.t(n - 1); await show([c]); await computeSpectrum(); return [c.fs, ...pkOf(S.specPlot.axes[0].traces[0]), t1, (c0 - 1) * .002, c.t(12345), k[12345] * .002, $('#spInfo').textContent]; }""")
        ok(abs(r[0] / 500 - 1) < .01 and abs(r[1] - 50) < .13 and r[2] > .95 and 'eksik' in r[7], 'eşleme ' + str(r)); ok(abs((r[3] - r[5]) - (r[4] - r[6])) < 1e-9, 'eşlenen zaman değişmedi %r' % (r[3:7],))
        # kaba tık (10 ms) + hızlı örnek: sahte boşluk üretilmez
        r = await ev("""async()=>{ const n = 30000, d = new Float64Array(n), k = new Float64Array(n); for (let i = 0; i < n; i++) { d[i] = Math.sin(2*Math.PI*20*i/300); k[i] = Math.floor(i / 300 / .01); } const c = mk('kaba', d, 1000), z = mk('tik2', k, 1000); c.tmap = await timeFromChannel(z, .01, 'zero'); const s = anaSeg(c, 0, n); await show([c]); await computeSpectrum(); return [s.fs, s.lost, s.irregular, ...pkOf(S.specPlot.axes[0].traces[0])]; }""")
        ok(abs(r[0] / 300 - 1) < .002 and r[1] < 5 and not r[2] and abs(r[3] - 20) < .1 and r[4] > .95, 'kaba tık ' + str(r))
        # 3) kısmi süzme: türetilen kanal gerçek zamanını korur
        r = await ev("""async()=>{ const c = S.derived.channels.find(q => q.name === 'kayip'), ax = await show([c]); ax.xlim = [c.t(10000), c.t(40000)]; $('#flScope').value = 'vis'; await applyFilterUI(); const y = S.derived.channels.at(-1), [a] = [Math.round(c.timeIdx(y.t(0)))]; let e = 0; for (let i = 0; i < y.n; i += 97) e = Math.max(e, Math.abs(y.t(i) - c.t(a + i))); return [y.name, y.n < c.n, e]; }"""); ok(r[1] and r[2] < 1e-9, 'kısmi türetilen zaman ' + str(r))
        # 4) FRF: farklı başlangıç + kayıp; faz da doğru
        r = await ev("""async()=>{ const N = 120000, x = new Float64Array(N); for (let i = 0; i < N; i++) x[i] = gs(); const a = mk('Ex', x.slice(0, 100000), 1000), e = mk('Ey', x.slice(5000, 105000), 1000); e.t0 = 5; await show([a, e]); refreshFrfPick(); const o = [...$('#frIn').options]; $('#frIn').value = o.find(q => /Ex/.test(q.textContent)).value; $('#frOut').value = o.find(q => /Ey/.test(q.textContent)).value; $('#frScope').value = 'all'; await computeFRF(); const P = S.specPlot.axes, q = n => P.find(z => z.title === n).traces[0].y, co = q('Koherans'), f = q('Faz'); return [Math.min(...co.slice(2)), Math.max(...f.slice(2).map(Math.abs))]; }""")
        ok(r[0] > .999 and r[1] < 1, 'FRF hizalama ' + str(r))
        # 5) uygunluk: ölçülmeyen bant, düşük SD, yeterli veri; toplu özet
        r = await ev("""async()=>{ const out = []; S.profiles.push({id: 'p1', name: 'P20-2000', pts: [[20, .01], [2000, .01]]}, {id: 'p2', name: 'P20-500', pts: [[20, .01], [500, .01]]}); cpFillProf(); $('#cpMode').value = 'one'; tolToUI(TOL_TPL.mil810avg);
          const mkn = (nm, sec) => { const n = 2000 * sec, d = new Float64Array(n); for (let i = 0; i < n; i++) d[i] = Math.sqrt(10) * gs(); return mk(nm, d, 2000, 'g'); }; await show([mkn('uz', 240)]);
          for (const q of ['p1', 'p2']) { $('#cpProf').value = q; await complianceRun(); const z = S.compliance.results[0]; out.push(z.verdict, z.why); } out.push($('#cpBox').innerText.includes('GEÇTİ')); await show([mkn('ks', 4)]); await complianceRun(); out.push(S.compliance.results[0].verdict, S.compliance.results[0].why, methodText().join(' ').includes('veri yetersiz')); return out; }""")
        ok(r[0] == 'YETERSİZ VERİ' and '2000 Hz ölçülmedi' in r[1] and r[2] == 'GEÇTİ' and r[4] and r[5] == 'YETERSİZ VERİ' and 'serbestlik' in r[6] and r[7], 'uygunluk ' + str(r))
        r = await ev("""async()=>{ $('#batPat').value = '^uz$'; $('#batVib').checked = false; fillProfSelects && fillProfSelects(); $('#batProf').value = 'p1'; await batchRun(); return $('#batBox').innerText; }"""); ok('YETERSİZ VERİ' in r and 'ölçülmedi' in r, 'toplu özet ' + r[:300])
        # 6) şok: fs/6 üstü şartname
        r = await ev("""async()=>{ const o = []; for (const fs of [20000, 80000]) { const n = fs / 2, d = new Float64Array(n); for (let i = 0; i < n; i++) { const t = (i - .3 * n) / fs; d[i] = t >= 0 && t <= .011 ? 100 * Math.sin(Math.PI * t / .011) : 0; } await show([mk('sok' + fs, d, fs, 'g')]); $('#shSpec').value = '100 159\\n1000 100\\n10000 100'; await shockRun(); o.push(_sh.rows.at(-1)[1]); } return o; }""")
        ok(r[0].startswith('YETERSİZ VERİ') and 'hesaplanmadı' in r[0] and r[1].startswith('GEÇTİ'), 'şok ' + str(r))
        # 7) uzun kayıt: kısa darbe kaybolmaz
        r = await ev("""async()=>{ const n = 2e7, d = new Float64Array(n); for (let i = 0; i < 3000; i++) d[10003100 + i] = 50 * Math.sin(2*Math.PI*.1*i); await show([mk('uzun', d, 10000, 'g')]); $('#spScale').value = 'psd'; $('#spWin').value = 'hann'; $('#spN').value = '1024'; const t0 = performance.now(); await computeSpectrum(); const t = S.specPlot.axes[0].traces[0]; return [Math.sqrt(t.y.reduce((a, b) => a + b, 0) * t.x[1]), performance.now() - t0]; }""")
        ok(abs(r[0] / .433 - 1) < .01, 'uzun kayıt ' + str(r)); print('uzun kayıt ms', round(r[1])); await ev("clearPlot()")
        # 8) ofset, birimler
        r = await ev("""async()=>{ const d = new Float64Array(20000); for (let i = 0; i < d.length; i++) d[i] = 1.7e9 + .5 * Math.sin(i * .1); switchView('time'); await show([mk('ofs', d, 1000)]); updateStats(); await new Promise(r => setTimeout(r, 500)); const s = await statsChunked(d, null, 0, d.length, S._stTok); return [DSP.stats(d, null, 0, d.length).std, s.std, $('#statsbar').innerText]; }""")
        ok(abs(r[0] - .35355) < 1e-3 and abs(r[1] - .35355) < 1e-3 and '0.35' in r[2] and '1700000000.5' in r[2], 'ofset ' + str(r))
        r = await ev("""async()=>{ const m = (a, u) => { const d = new Float64Array(8000); for (let i = 0; i < 8000; i++) d[i] = Math.sin(i * a); return mk('b' + a, d, 1000, u); }; await show([m(.3, 'g'), m(.5, 'Pa'), m(.7, '')]); $('#spScope').value = 'all'; await computeSpectrum(); return S.specPlot.axes.map(a => [a.ylabel, a.traces.length]); }"""); ok(len(r) == 2 and sorted(x[1] for x in r) == [1, 2] and any('g²' in x[0] for x in r) and any('Pa' in x[0] for x in r), 'birim ' + str(r))
        # 9) oturum: aynı adlı kanal doğru dosyaya; zaman eşlemesi + geçmiş; eski oturum sorar
        await pg.reload(); await pg.wait_for_timeout(500); await ev(HELP); await pg.set_input_files('#fileIn', ['/tmp/gv_kayit1.mat', '/tmp/gv_kayit2.mat']); await pg.wait_for_function("S.files.length === 2"); await pg.wait_for_timeout(700)
        r = await ev("""async()=>{ const ch = S.files.map(f => f.channels.find(c => c.name.endsWith('ivme'))), c = ch[1]; await ensureLoaded(c); c.applyDelete(Uint32Array.from({length: 100}, (_, i) => i + 100)); await show([c]); const f = c.file, z = f.channels.find(q => q.name.endsWith('sayac')); f.tmap = await timeFromChannel(z, .001, 'zero'); logOp('dener', {x: 1}); const tq = c.t(4000);
          window.js_ = await sess(); clearPlot(); for (const q of ch) { q.del = null; q.delCount = 0; q.pyr = null; } f.tmap = null; S.methodLog = []; await loadSession(new File([js_], 'o.json')); return [ch[0].delCount || 0, c.delCount, S.plot.axes[0].traces[0].ch === c, Math.abs(c.t(4000) - tq), tq, S.methodLog.some(q => q.op === 'dener'), S.files[0].tmap == null]; }""")
        ok(r[0] == 0 and r[1] == 100 and r[2] and r[3] < 1e-9 and abs(r[4] - 8) < 1e-6 and r[5] and r[6], 'oturum ' + str(r))
        await ev("""()=>{ const o = JSON.parse(js_); o.v = 2; o.deletions = {}; const n = o.dels[0].ref.n; o.deletions[n] = o.dels[0].rle; delete o.dels; for (const a of o.axes) for (const t of a.traces) delete t.ref; for (const f of S.files) for (const c of f.channels) { c.del = null; c.delCount = 0; } window.done_ = false; loadSession(new File([JSON.stringify(o)], 'e.json')).then(() => { done_ = true; }); }""")
        await pg.wait_for_selector('#sessPick'); await pg.select_option('#sessPick', '1'); await pg.click('#mfoot >> text=Bu dosyaya uygula'); await pg.wait_for_function('done_'); r = await ev("S.files.map(f => f.channels.reduce((a, c) => a + (c.delCount || 0), 0))"); ok(r == [0, 100], 'eski oturum sorar ' + str(r))
        ok(not errs, str(errs)); await b.close()
    print('GÜVEN', 'HATA %d' % len(fail) if fail else 'TAMAM'); sys.exit(1 if fail else 0)
asyncio.run(main())
