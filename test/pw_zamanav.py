# Dosyaya verilen zaman ekseni parametresi ve ofset kameraya, ses oynatmaya, akustik işaretlerine ve imleçlere de uygulanır (sentetik veri)
import asyncio, os, sys, subprocess, tempfile, base64
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'; D = '/tmp/_mv_tlm/'
if not os.path.exists(D + 'kayit.bin'): subprocess.run(['node', ROOT + 'test/make_tlm.js', D], check=True)
async def main():
    fail = []
    def ok(c, m):
        if not c: fail.append(m); print('HATA', m)
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1400, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await pg.wait_for_timeout(300)
        await pg.set_input_files('#fileIn', [D + 'ayarlar.json'])
        await pg.wait_for_function("typeof TLM !== 'undefined' && TLM.ready && TLM.win.TPHost.hasTemplates()", timeout=20000)
        f = next(fr for fr in pg.frames if fr != pg.main_frame)
        await pg.set_input_files('#fileIn', [D + 'kayit.bin'])
        await f.wait_for_function("document.querySelector('#fileBody .frg-in') !== null", timeout=30000)
        await f.evaluate("document.querySelector('#btnRunMv').click()")
        await pg.wait_for_function("S.files.some(f => f.tlm)", timeout=60000); await pg.wait_for_timeout(600)
        info = await pg.evaluate("""(() => { const f = S.files.find(f => f.tlm), v = f.videos && f.videos[0]; if (!v) return null; const s = v.sync;
          let mono = true; for (let i = 1; i < s.tel.length; i++) if (s.tel[i] < s.tel[i - 1] || s.vid[i] < s.vid[i - 1]) mono = false;
          return {n: f.videos.length, k: s.vid.length, mono, t0: s.tel[0], t1: s.tel[s.tel.length - 1], span: f.tlm.ss.span * f.tlm.ss.T}; })()""")
        print('videolar', info)
        ok(info and info['n'] == 2 and info['k'] > 100 and info['mono'], 'video eşlemesi')
        ok(info and 0 <= info['t0'] < info['t1'] <= info['span'] + 0.05, 'eşleme kayıt süresi içinde')
        rows = await pg.evaluate("[...document.querySelectorAll('#tree .tdev, #tree .vidrow')].map(e => e.textContent)")
        ok(rows[0].startswith('▼Kamera') and 'KAMERA_A' in rows[1], 'Kamera grubu en üstte: ' + str(rows[:3]))
        # bir kanalı çiz, videoyu aç
        await pg.evaluate("(async () => { const f = S.files.find(f => f.tlm); await addToNewAxes([f.channels.find(c => !/counter/i.test(c.name))], false); switchView('tlm'); })()"); await pg.wait_for_timeout(500)
        await pg.click('#tree .vidrow >> nth=0'); await pg.wait_for_timeout(1200)
        st = await pg.evaluate("[!document.querySelector('#cvWin').classList.contains('hidden'), CAMV.video.readyState >= 1, S.view, CAMV.current.v.name]")
        ok(st[0] and st[1] and st[2] == 'time' and st[3].startswith('KAMERA_A'), 'kamera penceresi: ' + str(st))
        await pg.evaluate("CAMV.video.pause(); CAMV.video.currentTime = 4; 0"); await pg.wait_for_timeout(500)
        # eşleme: yeni zaman = 1000 + 2 × eski (abartılı ölçek: kaçan yer hemen belli olur)
        r = await pg.evaluate("""async () => { const f = S.files.find(f => f.tlm), c = S.plot.axes[0].traces[0].ch, w = ms => new Promise(r => setTimeout(r, ms)), P0 = S.plot.playhead, v0 = CAMV.video.currentTime, i0 = c.timeIdx(P0);
          S.plot.cursors = [{axes: S.plot.axes[0], tr: S.plot.axes[0].traces[0], x: c.t(100), y: 0, i: 100}]; await w(200); CAMV.video.pause(); CAMV.video.currentTime = 4; await w(400);
          const n = 5000, x = new Float64Array(n), y = new Float64Array(n), D = c.t(c.n - 1); for (let i = 0; i < n; i++) { x[i] = D * i / (n - 1); y[i] = 1000 + 2 * x[i]; } window.MAP = makeTimeMap(x, y, {src: 'saat', scale: 1, chan: c}); const q = MAP.fwd(P0);
          timeChange(f, () => { f.tmap = MAP; }); S.plot.fitAll(true); await w(400); const o = {P0, P1: S.plot.playhead, q, v: CAMV.video.currentTime - v0, idx: c.timeIdx(S.plot.playhead) - i0, cur: S.plot.cursors[0].x - c.t(100)};
          CAMV.seekT(MAP.fwd(3)); await w(500); o.seek = S.plot.playhead - MAP.fwd(3); o.vt = CAMV.vToT(CAMV.current.v, CAMV.tToV(CAMV.current.v, 1005)) - 1005;
          const b = S.plot.playhead; timeOffsetSet(f, 7.5); await w(300); o.off = S.plot.playhead - b; o.vt2 = CAMV.vToT(CAMV.current.v, CAMV.tToV(CAMV.current.v, 1012)) - 1012; timeOffsetSet(f, 0); timeAxisReset(f); await w(300); o.back = S.plot.playhead - CAMV.vToT(CAMV.current.v, CAMV.video.currentTime); o.end = S.plot.playhead; return o; }""")
        ok(abs(r['P1'] - r['q']) < 0.05 and r['P1'] > 1000, 'video konum çizgisi parametrenin zamanında: ' + str(r)); ok(abs(r['v']) < 0.01, 'eşleme kurulunca video sarılmaz'); ok(abs(r['idx']) < 30, 'çizgi aynı örnekte kalır: ' + str(r['idx'])); ok(abs(r['cur']) < 1e-6, 'imleç aynı örnekte')
        ok(abs(r['seek']) < 0.15 and abs(r['vt']) < 0.05, 'yeni zamandan videoya sarma: ' + str(r)); ok(abs(r['off'] - 7.5) < 1e-6 and abs(r['vt2']) < 0.05, 'ofset videoya da uygulanır: ' + str(r)); ok(abs(r['back']) < 0.05 and r['end'] < 100, 'eşleme kaldırılınca video eski zamanda')
        # ses: 20 s, 16 kHz kanal; eşleme çalarken kurulur
        r = await pg.evaluate("""async () => { const w = ms => new Promise(r => setTimeout(r, ms)); CAMV.close(); clearPlot(); const n = 320000, d = new Float64Array(n); for (let i = 0; i < n; i++) d[i] = Math.sin(i * .2) * (i > 160000 ? 1 : .2); const f = {id: 'ses', name: 'ses', channels: [], vars: [], cnts: {}, mcache: new Map(), Tpkt: 1 / 16000, baseFs: 16000, baseN: n}, c = new Channel({name: 'mik', label: 'mik', unit: 'Pa', kind: 'vib', file: f, n, data: d, dtS: 1 / 16000}); f.channels.push(c); S.files.push(f); await addToNewAxes([c]); await w(300);
          S.acMarks = {ch: c, speech: [{t0: 5, t1: 6, snr: 10}], events: [{t0: 12, t1: 12.1, tp: 12.05, db: 9, peak: 1}]}; S.acNoise = [1, 2]; acMarksUI(); acBands(); await acPlay(false); acSeekTo(4, false); await w(200); acTogglePause(); await w(100); const e0 = acPos(), o = {before: S.plot.playhead - e0};
          const x = new Float64Array(2000), y = new Float64Array(2000); for (let i = 0; i < 2000; i++) { x[i] = i * .01; y[i] = 500 + i * .03; } const M = makeTimeMap(x, y, {src: 'saat', scale: 1, chan: c}); timeChange(f, () => { f.tmap = M; }); S.plot.fitAll(true); await w(100);
          o.e = acPos() - e0; o.ph = S.plot.playhead - (500 + 3 * e0); o.marks = [S.acMarks.speech[0].t0 - 515, S.acMarks.events[0].tp - 536.15]; o.noise = [S.acNoise[0] - 503, S.acNoise[1] - 506]; o.band = S.plot.bands.find(b => b.ac === 'sp').x0 - 515;
          acSeekTo(10, true); o.seek = S.plot.playhead - 530; acGoMark(Object.assign({k: 'sp'}, S.acMarks.speech[0])); await w(150); acTogglePause(); o.mark = acPos(); timeOffsetSet(f, -500); o.off = S.plot.playhead - 3 * acPos(); acStop(); return o; }""")
        ok(abs(r['before']) < 0.05 and abs(r['e']) < 1e-6, 'eşleme sesi sarmaz: ' + str(r)); ok(abs(r['ph']) < 0.01 and abs(r['seek']) < 0.01, 'ses konum çizgisi parametrenin zamanında: ' + str(r)); ok(max(map(abs, r['marks'] + r['noise'] + [r['band']])) < 0.01, 'konuşma / olay işaretleri ve gürültü aralığı taşınır: ' + str(r))
        ok(4.6 < r['mark'] < 5.2, 'işarete gitme doğru ana sarar: ' + str(r['mark'])); ok(abs(r['off']) < 0.01, 'ofset sese de uygulanır: ' + str(r))
        ok(not errs, 'sayfa hatası: ' + str(errs[:3])); await b.close()
    print('zamanav:', 'OK' if not fail else f'{len(fail)} HATA'); sys.exit(1 if fail else 0)
asyncio.run(main())
