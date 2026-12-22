# MATView .mat yazıcısı: 2 GB değişken sınırını aşan seçim bozuk dosya yerine <ad>_p1, <ad>_p2 … parçalarına bölünür (sınır testte küçültülür)
import asyncio, os
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await pg.wait_for_timeout(300)
        r = await pg.evaluate("""(async () => {
          matWrite.vmax = 8000;
          const x = new Float64Array(2500).map((_, i) => i * 0.5), m = new Float64Array(3 * 900).map((_, i) => -i), k = new Float64Array(10).fill(7);
          const blob = matWrite(Object.assign([{name: 'x', data: x}, {name: 'm', data: m, rows: 900, cols: 3}, {name: 'k', data: k}], {noLog: true}));
          matWrite.vmax = 0;
          const mm = await MAT.open(new File([blob], 't.mat')), o = {};
          for (const v of mm.vars) if (v.numeric) o[v.name] = Array.from(await MAT.load(mm, v));
          const names = Object.keys(o), cat = ns => ns.flatMap(n => o[n]);
          const xs = names.filter(n => /^x_p\\d+$/.test(n)).sort((a, b) => +a.slice(3) - +b.slice(3));
          const xOk = xs.length === 3 && cat(xs).length === 2500 && cat(xs).every((v, i) => v === i * 0.5);
          const mOk = ['m_1', 'm_2', 'm_3'].every(n => o[n] && o[n].length === 900) && cat(['m_1', 'm_2', 'm_3']).every((v, i) => v === -i);
          return {names, xOk, mOk, kOk: o.k && o.k.length === 10};
        })()""")
        print(r)
        ok = r['xOk'] and r['mOk'] and r['kOk'] and not errs
        await b.close()
        print('OK' if ok else 'BAŞARISIZ'); raise SystemExit(0 if ok else 1)
asyncio.run(main())
