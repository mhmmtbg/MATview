# Zamana ofset (eşlemeli / eşlemesiz, türetilmiş, imleç, oturum, kod) + yoğun titreşim çiziminin boyama süresi ve dışa aktarma eşliği
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'; bad = []
def ok(c, m, x=''):
    print('ok  ' if c else 'HATA', m, '' if c else x)
    if not c: bad.append(m)
SET = '''async () => { const mkF = (id, n) => { const F = {id, name: id, channels: [], vars: [], cnts: {}, mcache: new Map(), Tpkt: 1e-3, baseFs: 1000, baseN: n}; for (let k = 0; k < 4; k++) { const d = new Float64Array(n); let s = 7 + k; for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = s / 0x7fffffff - .5; } F.channels.push(new Channel({name: id + k, label: id + k, unit: 'g', kind: 'vib', file: F, n, data: d, dtS: 1e-3})); } S.files.push(F); return F; };
  window.A = mkF('a', 400000); window.B = mkF('b', 400000); addToNewAxes([A.channels[0], B.channels[0]]); await new Promise(r => setTimeout(r, 400)); }'''
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(); cx = await br.new_context(viewport={'width': 1500, 'height': 900}, device_scale_factor=1.5); pg = await cx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await pg.wait_for_timeout(400); await pg.evaluate(SET); ev = pg.evaluate
        # ofset: eşlemesiz
        r = await ev('''() => { const c = A.channels[0], t = [c.t(0), c.t(1234), c.duration], svg0 = S.plot.toSVG(); const d1 = addDerived('tam', c.data.slice(), c, 0, true), d2 = addDerived('pencere', c.data.slice(1000, 2000), c, 1000, false);
          S.plot.cursors = [{axes: S.plot.axes[0], tr: S.plot.axes[0].traces[0], x: c.t(500), y: 0, i: 500}, {axes: S.plot.axes[1], tr: S.plot.axes[1].traces[0], x: 7, y: 0, i: 7000}]; window.d1 = d1; window.d2 = d2; const w0 = d2.t(0);
          timeOffsetSet(A, 2.5); return [c.t(0) - t[0], c.t(1234) - t[1], c.duration - t[2], Math.round(c.timeIdx(c.t(4321)) * 1e6) / 1e6, B.channels[0].t(0), d1.t(0), d2.t(0) - w0, S.plot.cursors.map(q => q.x), S.plot.toSVG() !== svg0]; }''')
        ok(all(abs(v - 2.5) < 1e-9 for v in r[:3]) and abs(r[3] - 4321) < 1e-6, 'dosyanın kanalları kaydı, zaman ↔ örnek araması tutarlı', r); ok(r[4] == 0, 'diğer dosya yerinde'); ok(abs(r[5] - 2.5) < 1e-9 and abs(r[6] - 2.5) < 1e-9, 'türetilmiş kanallar da kaydı', r); ok(abs(r[7][0] - 3) < 1e-9 and r[7][1] == 7, 'imleç kendi verisiyle kaydı', r[7]); ok(r[8], 'grafik yenilendi')
        r = await ev("(async () => { const o = await codeGather(`x = ch('a0');`); const q = o.chans.a0; return q.time ? [q.time[0], q.time[10]] : null; })()")
        ok(r and abs(r[0] - 2.5) < 1e-9, 'kod çalıştırıcı kaymış zamanı görür', r)
        # eşlemeli: ofset eşlemeyi değiştirmez
        r = await ev('''() => { timeOffsetSet(A, 0); const n = 4000, x = new Float64Array(n), y = new Float64Array(n); for (let i = 0; i < n; i++) { x[i] = i * .1; y[i] = 1000 + i; } A.tmap = makeTimeMap(x, y, {src: 's', scale: .1, chan: null}); const c = A.channels[0], P = [0, 777, 123456, 399999], a = P.map(i => c.t(i)), ys = Array.from(A.tmap.ys);
          timeOffsetSet(A, -12.25); const b = P.map(i => c.t(i)), idx = P.map(i => c.timeIdx(c.t(i))); const same = ys.every((v, i) => v === A.tmap.ys[i]); timeOffsetSet(A, 0); return [P.map((_, i) => b[i] - a[i]), idx.map((v, i) => Math.abs(v - P[i])), same, P.every((q, i) => c.t(q) === a[i])]; }''')
        ok(all(abs(v + 12.25) < 1e-9 for v in r[0]) and max(r[1]) < 1e-3, 'zaman ekseni eşlemesinin üstüne ofset', r); ok(r[2] and r[3], 'eşleme aynen korundu, ofset kaldırılınca zaman bire bir eski', r)
        # pencere: imleç farkı düğmesi, Uygula, Geri al, menü yazısı
        await ev("A.tmap = null; S.plot.cursors = [{axes: S.plot.axes[0], tr: S.plot.axes[0].traces[0], x: 10, y: 0, i: 10000, name: 'C1'}, {axes: S.plot.axes[1], tr: S.plot.axes[1].traces[0], x: 13.5, y: 0, i: 13500, name: 'C2'}]; timeOffsetDlg(A)")
        await pg.locator('#modal button', has_text='C1 → C2').click(); ok(await ev("$('#toVal').value") == '3.5', 'imleç farkı ofsete yazılır', await ev("$('#toVal').value")); await pg.locator('#modal button', has_text='+0,1').click(); ok(await ev("$('#toVal').value") == '3.6', 'adım düğmesi'); await pg.fill('#toVal', '3.5'); await pg.locator('#mfoot button', has_text='Uygula').click(); await pg.wait_for_timeout(150)
        ok(await ev('fileOff(A)') == 3.5 and abs(await ev('S.plot.cursors[0].x') - 13.5) < 1e-9, 'uygulandı: iki olay çakıştı'); await ev("fileMenu(A, 5, 5)"); ok('+3,5 s' in await ev("$('#ctxm').textContent") or '+3.5 s' in await ev("$('#ctxm').textContent"), 'menüde şimdiki ofset', await ev("$('#ctxm').textContent")); await ev("$('#ctxm').classList.add('hidden')")
        await pg.locator('#toast button').click(); ok(await ev('fileOff(A)') == 0, 'Geri al')
        # oturum
        r = await ev('''async () => { timeOffsetSet(A, 1.75); let js = null; const sb = saveBlob; saveBlob = async b => { js = await b.text(); }; await saveSession(); saveBlob = sb; timeOffsetSet(A, 0); await loadSession(new File([js], 'o.json')); return fileOff(A); }'''); ok(r == 1.75, 'oturumda saklanır', r)
        # Grms blok toplamları = doğrudan hesap (silme dahil)
        r = await ev('''() => { const c = B.channels[1], dir = (a, b) => { let s = 0, q = 0, n = 0; for (let i = a; i < b; i++) { const v = c.data[i]; if ((c.del && c.del[i]) || !isFinite(v)) continue; s += v; q += v * v; n++; } return [s, q, n]; }, bad = []; c.data[5000] = NaN; c.pyr = null;
          for (let k = 0; k < 3; k++) { for (const [a, b] of [[0, c.n], [17, 390001], [4096, 40960], [100, 900]]) { const x = c.sums(a, b), y = dir(a, b); if (x[2] !== y[2] || Math.abs(x[1] - y[1]) > 1e-9 * y[1] || Math.abs(x[0] - y[0]) > 1e-7) bad.push([k, a, b, x, y]); } const ix = Uint32Array.from({length: 9000}, (_, i) => 20000 + i * 3); if (k === 0) c.applyDelete(ix); else c.restore(ix); } return bad; }'''); ok(r == [], 'Grms blok toplamları', r[:2])
        # yoğun çizim: %150 ekran ölçeğinde boyama (eski sürüm: alt grafik başına ~150 ms)
        r = await ev('''() => { clearPlot(); addToNewAxes(B.channels.slice()); return new Promise(res => setTimeout(() => { const P = S.plot, o = {}; for (const w of [400, 40, 2.5, .8]) { P.setXlim(P.axes[0], 10, 10 + w); let t = 1e9; for (let i = 0; i < 4; i++) { const t0 = performance.now(); P.draw(); P.cv.getContext('2d').getImageData(0, 0, 1, 1); t = Math.min(t, performance.now() - t0); } o[w] = Math.round(t); } res(o); }, 600)); }'''); ok(max(r.values()) < 120, 'yoğun titreşimde 4 alt grafik hızlı boyanır', r); print('   boyama (ms):', r)
        r = await ev('''() => { const P = S.plot; P.setXlim(P.axes[0], 0, 400); P.axes.forEach(a => { a.yAuto = true; }); const m = [...P.toSVG().matchAll(/ d="([^"]*)"/g)].map(q => q[1]); return [P.axes.length, m.filter(d => d.length > 10000 && d.split('M').length === 2).length, m.map(d => d.length).sort((a, b) => b - a).slice(0, 5)]; }'''); ok(r[:2] == [4, 4], 'dışa aktarmada izler tek parça çizgi', r)
        ok(not errs, 'sayfa hatası yok', errs[:2]); await br.close()
asyncio.run(main()); print('ofset:', 'OK' if not bad else 'HATA'); sys.exit(1 if bad else 0)
