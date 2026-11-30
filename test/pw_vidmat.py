# Tek .mat'e gömülü kamera videoları: MATView açınca Kamera grubunda, baytları oturumdaki MP4'le aynı, kanal zamanıyla eşli;
# video değişkenleri kanal olmaz. Normal, büyük dosya (parça parça) ve 2 GB'ı aşan videonun parçalara bölündüğü durum.
import asyncio, os, sys, json, subprocess, hashlib
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
D = '/tmp/_mv_vid/'
subprocess.run(['node', ROOT + 'test/make_vidmat.js', D], check=True, cwd=ROOT + 'test')
EXP = json.load(open(D + 'beklenen.json'))
REF = [hashlib.sha1(open(D + 'ref_%d.mp4' % (i + 1), 'rb').read()).hexdigest() for i in range(len(EXP['videos']))]
JS = """async () => {
  const f = S.files[S.files.length - 1], vs = f.videos || [];
  const sha = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-1', await b.arrayBuffer()))].map(x => x.toString(16).padStart(2, '0')).join('');
  const out = []; for (const v of vs) out.push({name: v.name, size: v.blob.size, sha: await sha(v.blob), syncN: v.sync ? v.sync.vid.length : 0, vid5: v.sync && v.sync.vid[5], tel5: v.sync && v.sync.tel[5], dur: v.dur});
  return {vids: out, vidCh: f.channels.filter(c => /MATView_video/.test(c.name)).length, nCh: f.channels.length, rows: document.querySelectorAll('.vidrow').length};
}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox']); pg = await b.new_page(viewport={'width': 1500, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(ROOT + 'dist/matview.html')); await pg.wait_for_timeout(300)
        bad = []
        def chk(c, m):
            print(('✓ ' if c else '✗ ') + m)
            if not c: bad.append(m)
        chk(EXP['fileMp4'] == [v['size'] for v in EXP['videos']], 'dosya kipindeki .mp4 dosyaları oturumdakiyle aynı boyutta')
        chk(EXP['vlogs'] == len(EXP['videos']), 'işlem kaydında video satırları (%d)' % EXP['vlogs'])
        nCh0 = None
        for fn, lazy in [('kayit_tum.mat', False), ('kayit_tum.mat', True), ('oturum_tum.mat', False), ('parcali_tum.mat', True)]:
            await pg.evaluate('S.files.length = 0; MAT.lazyMin = %s; MAT.idxCache = false' % ('1' if lazy else '1.5e9'))
            await pg.set_input_files('#fileIn', [D + fn]); await pg.wait_for_timeout(1500)
            r = await pg.evaluate(JS); tag = fn + (' (parça parça)' if lazy else '')
            if nCh0 is None and fn == 'kayit_tum.mat': nCh0 = r['nCh']
            chk(len(r['vids']) == len(EXP['videos']), tag + ': %d video' % len(r['vids']))
            for i, (v, e) in enumerate(zip(r['vids'], EXP['videos'])):
                chk(v['name'] == e['name'] and v['size'] == e['size'] and v['sha'] == REF[i], tag + ': %s baytları aynı' % v['name'])
                chk(v['syncN'] == e['syncN'] and abs(v['vid5'] - e['vid5']) < 1e-12 and abs(v['tel5'] - e['tel5']) < 1e-12 and v['dur'] > 0, tag + ': %s kanal zamanıyla eşli (%d kare)' % (v['name'], v['syncN']))
            chk(r['vidCh'] == 0, tag + ': video değişkenleri kanal değil')
            chk(r['rows'] == len(EXP['videos']), tag + ': sol panelde Kamera satırları (%d)' % r['rows'])
        # tarama dizini önbelleği: aynı dosyanın ikinci açılışı önbellekten; kanallar ve videolar aynı
        await pg.evaluate('S.files.length = 0; MAT.lazyMin = 1; MAT.idxCache = true; MAT.IDX.clear()')
        res = []
        for k in range(2):
            await pg.evaluate("S.files.length = 0; window._fi = null; if (!MAT._wr) { MAT._wr = 1; const o = MAT.open; MAT.open = async (...a) => { const r = await o(...a); window._fi = !!r.fromIdx; return r; }; } 0")
            await pg.set_input_files('#fileIn', [D + 'kayit_tum.mat']); await pg.wait_for_timeout(1500)
            r = await pg.evaluate(JS); r['fromIdx'] = await pg.evaluate('window._fi'); res.append(r)
        chk(res[0]['fromIdx'] is False and res[1]['fromIdx'] is True, 'ikinci açılış tarama önbelleğinden (%s, %s)' % (res[0]['fromIdx'], res[1]['fromIdx']))
        chk(res[1]['nCh'] == res[0]['nCh'] == nCh0 and [v['sha'] for v in res[1]['vids']] == REF, 'önbellekten açılış: kanallar (%d) ve videolar aynı' % res[1]['nCh'])
        await pg.evaluate('MAT.IDX.clear(); MAT.lazyMin = 1.5e9')
        # kamera penceresi açılır, video kaynağı .mat içinden
        r = await pg.evaluate("() => { const f = S.files[S.files.length - 1]; CAMV.open(f, f.videos[0]); const w = document.getElementById('cvWin'); return [!!w && !w.classList.contains('hidden'), !!CAMV.video.src, CAMV.current && CAMV.current.v.name] }")
        chk(r[0] and r[1], 'kamera penceresi açıldı (%s)' % r[2])
        # tanılama raporu video değişkenlerini doğru nedenle listeler
        rep = await pg.evaluate("timeDiagReport(S.files[S.files.length - 1])")
        chk('kamera videosu (sol panelde Kamera grubunda)' in rep, 'tanılama raporunda kamera videosu nedeni')
        await b.close()
        if errs: print('ERR', errs); sys.exit(1)
        if bad: print('HATALI', bad); sys.exit(1)
        print('OK')
asyncio.run(main())
