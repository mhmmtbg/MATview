# v3.10: FDS, zarf spektrumu, sinüs tarama, genlik dağılımı — SciPy / kuram ile karşılaştırma (sentetik)
import numpy as np, json, subprocess, os, tempfile, sys
from scipy import signal, special, stats
R = os.path.dirname(os.path.abspath(__file__)) + '/..'; T = tempfile.mkdtemp(); fail = []
def ok(c, m):
    print(('ok   ' if c else 'HATA ') + m)
    if not c: fail.append(m)
rng = np.random.default_rng(3); fs = 10000; n = fs * 300
G = .01; x = rng.standard_normal(n) * np.sqrt(G * fs / 2); x.tofile(T + '/x')
tb = np.arange(fs * 20) / fs; bear = rng.standard_normal(tb.size) * .5
for k in range(int(20 * 87.3)): i = int(k / 87.3 * fs); m = min(60, tb.size - i); bear[i:i + m] += 3 * np.exp(-np.arange(m) / 12) * np.sin(2 * np.pi * 3000 * np.arange(m) / fs)
bear.tofile(T + '/b')
ts = np.arange(fs * 60) / fs; fi = 10 * (1000 / 10) ** (ts / 60); ph = 2 * np.pi * np.cumsum(fi) / fs; ref = np.sin(ph) + .01 * rng.standard_normal(ts.size)
f0, Q = 200, 15; b, a = signal.bilinear([2 * np.pi * f0 / Q, (2 * np.pi * f0) ** 2], [1, 2 * np.pi * f0 / Q, (2 * np.pi * f0) ** 2], fs); rsp = signal.lfilter(b, a, ref) + .01 * rng.standard_normal(ts.size); ref.tofile(T + '/r'); rsp.tofile(T + '/s')
js = f"""const D=require('{R}/src/dsp.js'),fs=require('fs'),L=k=>new Float64Array(new Uint8Array(fs.readFileSync('{T}/'+k)).buffer),A=a=>Array.from(a),x=L('x'),o={{}};
const F=[20,50,100,200,400,800];for(const b of[2,4,6]){{const r=D.fds(x,{fs},F,10,b);o['D'+b]=A(r.D);o.rms=A(r.rms);const pf=new Float64Array(20001).map((_,i)=>i*.25),pg=pf.map(()=>{G});o['P'+b]=A(D.psdFds(pf,pg,F,10,b,300).D);o['G'+b]=A(D.fdsPsd(F,D.psdFds(pf,pg,F,10,b,300).D,10,b,300));}}
const s=new Float64Array(200000).map((_,i)=>Math.sin(2*Math.PI*50*i/{fs}));o.sin=A(D.fds(s,{fs},[50,2000],10,4).D);
const y=L('b'),k=D.specKurt(y,{fs});o.k=k;const e=D.envSpec(y,{fs},Math.max(1,k.f-k.bw/2),Math.min({fs}/2-1,k.f+k.bw/2),{{df:.25}});o.ef=A(e.f);o.ey=A(e.y);
const am=new Float64Array(100000).map((_,i)=>(1+.5*Math.sin(2*Math.PI*20*i/{fs}))*Math.sin(2*Math.PI*1000*i/{fs}));const q=D.envSpec(am,{fs},800,1200,{{df:.5}});let m=1;q.y.forEach((v,i)=>{{if(i&&v>q.y[m])m=i}});o.am=[q.f[m],q.y[m],q.mean];
const w=D.sweepTrack([L('r'),L('s')],{fs},{{cycles:10}});o.sf=w.f;o.sa=w.amp;o.sp=w.ph;
const g=D.distrib(x,null,60);o.g=[g.skew,g.kurt,g.std,g.out3,g.y.reduce((a,b)=>a+b,0)*g.w];o.gm=[D.gammaFn(3.5),D.gammaFn(5)];console.log(JSON.stringify(o));"""
o = json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True).stdout); F = np.array([20, 50, 100, 200, 400, 800.])
ok(abs(o['gm'][0] / special.gamma(3.5) - 1) < 1e-12 and abs(o['gm'][1] - 24) < 1e-9, 'gama')
r = np.array(o['rms']) / np.sqrt(np.pi / 2 * F * 10 * G); ok(np.all(np.abs(r - 1) < .06), 'SDOF RMS / Miles ' + str(r.round(3)))
for b_ in (2, 4, 6): q = np.array(o[f'D{b_}']) / np.array(o[f'P{b_}']); ok(np.all(np.abs(q[1:] - 1) < (.12, .2, .35)[b_ // 2 - 1]), f'FDS zaman / PSD kuramı b={b_} ' + str(q.round(2))); ok(np.all(np.abs(np.array(o[f'G{b_}']) / G - 1) < .06), f'eşdeğer PSD b={b_} ' + str((np.array(o[f"G{b_}"]) / G).round(3)))
# sinüs: kararlı genlik Q (rezonans), 1000 çevrim
ok(abs(o['sin'][0] / (1000 * 10 ** 4) - 1) < .03 and abs(o['sin'][1] / 1000 - 1) < .02, 'sinüs hasarı ' + str(o['sin']))
f = np.array(o['ef']); y = np.array(o['ey']); m = f > 5; pk = f[m][np.argmax(y[m])]; ok(abs(pk - 87.3) < .5 and abs(o['k']['f'] - 3000) < 900, f"zarf tepe {pk} Hz, bant {o['k']['f']:.0f}±{o['k']['bw'] / 2:.0f}")
ok(abs(o['am'][0] - 20) < .3 and abs(o['am'][1] - .5) < .03 and abs(o['am'][2] - 1) < .01, 'AM zarfı ' + str(o['am']))
sf = np.array(o['sf']); H = np.array(o['sa'][1]) / np.array(o['sa'][0]); w, Ht = signal.freqz(b, a, worN=sf, fs=fs); e = np.abs(H / np.abs(Ht) - 1); dp = (np.array(o['sp'][1]) - np.array(o['sp'][0]) - np.degrees(np.angle(Ht)) + 180) % 360 - 180
far = (sf < 140) | ((sf > 300) & (sf < 600))   # rezonansta tarama hızı kadar gerçek gecikme, 600 Hz üstünde eklenen gürültü baskın
ok(len(sf) > 300 and np.median(e) < .01 and np.max(e[far]) < .05 and np.max(np.abs(dp[far])) < 3 and np.max(e[sf > 15]) < .15, f'tarama geçirgenliği ortanca {np.median(e):.4f} en çok {np.max(e[sf > 15]):.3f} faz {np.max(np.abs(dp[sf > 15])):.2f}° n={len(sf)}'); ok(abs(sf[np.argmax(H)] / f0 - 1) < .02, 'rezonans')
ok(abs(o['g'][0] - stats.skew(x)) < 1e-9 and abs(o['g'][1] - stats.kurtosis(x, fisher=False)) < 1e-9 and abs(o['g'][3] - .0027) < 3e-4 and abs(o['g'][4] - 1) < 1e-9, 'dağılım ' + str(o['g']))
print('HATA' if fail else 't_ana2 OK'); sys.exit(1 if fail else 0)
