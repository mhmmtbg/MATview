# v2.99 (sentetik veri): hız çarpanı kendiliğinden değişmez; başka alt grafikte aralık değişince ses kaynağı kaymaz; düşük örnekleme gerçek sürede
import asyncio, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
SYN = """async()=>{ const mk=(nm,fs,f,kind)=>{const n=fs*20,d=new Float64Array(n); for(let i=0;i<n;i++) d[i]=Math.sin(2*Math.PI*f*i/fs); const c=addDerived(nm,d,null,0,true); c.kind=kind; c.dtS=1/fs; return c;};
  window.A=mk('ses',16000,440,'ac'); window.B=mk('yavas',200,20,'temp'); await addToNewAxes([A],false); await addToNewAxes([B],false); S.plot.fitAll(); }"""
async def main():
    fail = []
    def ok(c, m):
        if not c: fail.append(m); print('HATA', m)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); pg = await b.new_page(viewport={'width': 1400, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); ev = pg.evaluate
        await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await ev(SYN); await pg.click('#rtabs [data-t=acoustic]'); await pg.wait_for_timeout(200)
        await ev("document.querySelectorAll('#right .card.collapsed').forEach(c => c.classList.remove('collapsed'))")
        st = "({ch: S.audio && S.audio.ch.name, sp: $('#acSpeed').value, dur: S.audio && S.audio.dur, bd: S.audio && S.audio.buf.duration, rate: S.audio && S.audio.buf.sampleRate, src: $('#acSrc').selectedOptions[0].textContent, inf: $('#acSrcI').textContent})"
        play = lambda: pg.click('button:has-text("▶ Orijinal")')
        await ev("S.plot.active = S.plot.axes[0]"); await play(); await pg.wait_for_timeout(500); r = await ev(st); ok(r['ch'] == 'ses' and r['sp'] == '1', 'ilk çalma ' + str(r))
        # alttaki 200 Hz grafikte sürükleyerek kaydır, tekerlekle yakınlaştır: kaynak ve hız değişmez
        q = await ev("(() => { const a = S.plot.axes[1].rect, r = S.plot.cv.getBoundingClientRect(); return [r.left + a.x + a.w / 2, r.top + a.y + a.h / 2]; })()")
        await pg.mouse.move(*q); await pg.mouse.wheel(0, -400); await pg.mouse.down(); await pg.mouse.move(q[0] - 80, q[1], steps=4); await pg.mouse.up(); await pg.wait_for_timeout(300)
        ok(await ev("activeTrace().ch.name") == 'yavas', 'alt grafik etkin olmalı (senaryo)'); await play(); await pg.wait_for_timeout(500); r = await ev(st); ok(r['ch'] == 'ses' and r['sp'] == '1' and r['rate'] == 16000 and 'ses' in r['src'], 'aralık değişince ' + str(r))
        # yavaş kanal elle seçilir: hız 1 kalır, süre gerçek, ton 20 Hz
        await pg.select_option('#acSrc', label='yavas'); await pg.select_option('#acScope', 'all'); await play(); await pg.wait_for_timeout(500); r = await ev(st)
        ok(r['ch'] == 'yavas' and r['sp'] == '1' and abs(r['bd'] - 20) < .01 and r['rate'] >= 8000 and '100 Hz' in r['inf'], 'yavaş kanal ' + str(r))
        e = await ev("(() => { const b = S.audio.buf, d = b.getChannelData(0), f = b.sampleRate; let m = 0; const a = d[f * 5 + f / 80]; for (let i = f * 5; i < f * 6; i++) m = Math.max(m, Math.abs(d[i] / a - Math.sin(2 * Math.PI * 20 * i / f))); return m; })()"); ok(e < .02, f'örnekleme yükseltme hatası {e}')
        # elle verilen çarpan uygulanır, geri alınabilir
        await pg.fill('#acSpeed', '40'); await play(); await pg.wait_for_timeout(400); r = await ev(st); ok(abs(r['bd'] - .5) < .01 and r['rate'] == 8000, '×40 elle ' + str(r)); await pg.fill('#acSpeed', '1'); await play(); await pg.wait_for_timeout(400); r = await ev(st); ok(r['sp'] == '1' and abs(r['bd'] - 20) < .01, '×1 geri ' + str(r))
        w = await ev("async () => { let o; const s = saveBlob; saveBlob = async b => { o = b; }; try { await acWav(false); } finally { saveBlob = s; } const v = new DataView(await o.arrayBuffer()); return [v.getUint32(24, true), (o.size - 44) / 2 / v.getUint32(24, true)]; }"); ok(w[0] >= 8000 and abs(w[1] - 20) < .01, 'WAV süresi ' + str(w))
        # grafikten kaldırılan kanal seçili kalmaz
        await ev("S.plot.removeAxes(S.plot.axes[1]); refreshAll()"); await pg.wait_for_timeout(200); r = await ev(st); ok(r['src'] == 'Otomatik (ses)', r['src'])
        ok(not errs, 'sayfa hatası ' + str(errs)); await b.close()
    print('achiz:', 'OK' if not fail else f'{len(fail)} HATA'); sys.exit(1 if fail else 0)
asyncio.run(main())
