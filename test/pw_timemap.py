# Uçtan uca: iki birimli dosya (A her çerçevede, B her 4. çerçevede); her birimin frame_counter'ında farklı uzun bozuk kesimler
# (bit 15 dakikalarca yarı yarıya yüksek). Hangi birimin sayacıyla "zaman ekseni yap" uygulanırsa uygulansın iki birimin tüm
# örnekleri sayaç zamanına gitmeli; sayacı değiştirmek / tekrar uygulamak hiçbir zamanı kaydırmamalı; grafikteki izler de.
# Regresyon (2.65 ve öncesi): seçilen sayaca göre 327,68 s / 655,36 s kayma, tekrar uygulamada kanalların bir kısmının kayması.
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
HTML = sys.argv[1] if len(sys.argv) > 1 else os.path.abspath(ROOT + 'dist/matview.html')
SETUP = r"""async () => {
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const N = 60000, tA = [], cA = [], xA = [], tB = [], cB = [], xB = [];
  for (let k = 0; k < N; k++) {
    if (k >= 30000 && k < 30400) continue;                          // gerçek kayıp (ham zamanda boşluk)
    const t = k * 0.01; let c = 540000 + k;
    if (k >= 8000 && k < 24000 && rnd() < 0.7) c ^= 1 << 15;          // A: 160 s bozuk
    tA.push(t); cA.push(c); xA.push(Math.sin(k / 300));
    if (k % 4 === 3) { let c2 = 540000 + k; if (k >= 36000 && k < 52000 && rnd() < 0.6) c2 ^= 1 << 15; tB.push(t); cB.push(c2); xB.push(Math.cos(k / 300)); }   // B: başka yerde bozuk
  }
  const F = a => Float64Array.from(a);
  await openFiles([new File([matWrite([{name: 'A_t', data: F(tA)}, {name: 'A_frame_counter', data: F(cA)}, {name: 'A_x', data: F(xA)},
    {name: 'B_t', data: F(tB)}, {name: 'B_frame_counter', data: F(cB)}, {name: 'B_x', data: F(xB)}])], 'iki_birim.mat')]); await sleep(300);
  const f = S.files[S.files.length - 1], ch = nm => f.channels.find(c => c.name === nm);
  for (const c of f.channels) await ensureLoaded(c);
  clearPlot(); await addToNewAxes([ch('A_x')], false); await addToNewAxes([ch('B_x')], false); switchView('time'); S.plot.fitAll(); await sleep(100);
  window._f = f; window._ch = ch; return [f.channels.map(c => c.name), ch('A_x').n, ch('B_x').n];
}"""
# beklenen: her örnek zamanı = (540000 + k) × 0,01, k = ham zaman / 0,01
CHECK = r"""() => { const f = _f, out = {}; let worst = 0;
  for (const nm of ['A_x', 'B_x', 'A_frame_counter', 'B_frame_counter']) { const c = _ch(nm); let w = 0;
    for (let i = 0; i < c.n; i++) { const k = Math.round(c.tRaw(i) / 0.01), e = Math.abs(c.t(i) - (540000 + k) * 0.01); if (e > w) w = e; }
    out[nm] = +w.toFixed(4); worst = Math.max(worst, w); }
  const ax = S.plot.axes; out.xlim = ax.map(a => a.xlim.map(v => Math.round(v))); out.worst = worst; return out; }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox']); pg = await b.new_page(viewport={'width': 1400, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + HTML); await pg.wait_for_timeout(300)
        bad = []
        def chk(c, m):
            print(('✓ ' if c else '✗ ') + m)
            if not c: bad.append(m)
        r = await pg.evaluate(SETUP); print('kanallar', r)
        snaps = []
        for src in ['A_frame_counter', 'B_frame_counter', 'A_frame_counter', 'A_frame_counter']:
            await pg.evaluate("(async () => { _f.tmap = await timeFromChannel(_ch('%s'), 0.01, 'raw'); S.plot.fitAll(true); refreshAll(); await sleep(50); 0 })()" % src)
            r = await pg.evaluate(CHECK); print(src, r)
            chk(r['worst'] < 1e-6, '%s ile: tüm kanallar sayaç zamanında (en büyük hata %.4f s)' % (src, r['worst']))
            chk(all(5390 <= x[0] and x[1] <= 6010 for x in r['xlim']), '%s ile: grafik eksenleri sayaç zamanında %s' % (src, r['xlim']))
            snaps.append(await pg.evaluate("[_ch('A_x'), _ch('B_x')].map(c => Array.from({length: 200}, (_, j) => c.t(Math.floor(j * (c.n - 1) / 199))))"))
        dmax = max(abs(a - b0) for s in snaps for u, v in zip(s, snaps[0]) for a, b0 in zip(u, v))
        chk(dmax < 1e-9, 'sayacı değiştirmek / tekrar uygulamak zamanları değiştirmiyor (en büyük fark %.2e s)' % dmax)
        # imleç: grafikte bir örneğe en yakın nokta sayaç zamanıyla bulunur
        r = await pg.evaluate("(() => { const c = _ch('B_x'), i = 5000, t = c.t(i), j = Math.round(c.timeIdx(t)); return [i, j]; })()")
        chk(r[0] == r[1], 'timeIdx tersi (%s)' % r)
        await pg.evaluate("timeAxisReset(_f); 0")
        r = await pg.evaluate("(() => { const c = _ch('B_x'); return Math.abs(c.t(5000) - c.tRaw(5000)); })()"); chk(r < 1e-12, 'geri al: kendi zamanı')
        await b.close()
        if errs: print('ERR', errs); sys.exit(1)
        if bad: print('HATALI', bad); sys.exit(1)
        print('OK')
asyncio.run(main())
