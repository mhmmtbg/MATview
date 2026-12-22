# Kod sekmesi sayısal işlevleri scipy / numpy ile karşılaştırılır (sentetik girdiler)
import json, os, subprocess, sys
import numpy as np
try:
    import scipy, scipy.linalg as la, scipy.signal as sg, scipy.stats as st, scipy.special as sp, scipy.integrate as si
except ImportError: print('mlsci: scipy yok, atlandı'); sys.exit(0)
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../'
A = np.array([[4., 1, 2], [0, 3, 1], [1, 0, 5]]); Am = '[4 1 2;0 3 1;1 0 5]'
rng = np.random.RandomState(0); x = rng.randn(400); y2 = rng.randn(50); X2 = rng.randn(40, 3)
mv = lambda v: '[' + ' '.join(repr(float(q)) for q in v) + ']'
mm = lambda M: '[' + ';'.join(' '.join(repr(float(q)) for q in r) for r in M) + ']'
pre = f'x={mv(x)}; y2={mv(y2)}; X2={mm(X2)}; A={Am};'
C = []
def c(code, exp, tol=1e-8): C.append((code, np.atleast_1d(np.asarray(exp)), tol))
z = np.linspace(-6, 6, 25)
c('erf(linspace(-6,6,25))', sp.erf(z), 1e-14); c('erfc(linspace(-6,6,25))', sp.erfc(z), 1e-12); c('erfinv(-0.99:0.09:0.99)', sp.erfinv(np.arange(23) * .09 - .99), 1e-13); c('gammainc([.1 1 5 20],[.5 2 3 10])', sp.gammainc([.5, 2, 3, 10], [.1, 1, 5, 20]), 1e-12); c('betainc([.1 .5 .9],2,3)', sp.betainc(2, 3, [.1, .5, .9]), 1e-12); c('gammaln([.5 3 100])', sp.gammaln([.5, 3, 100]), 1e-12); c('psi([.5 1 10])', sp.psi([.5, 1, 10]), 1e-12); c('expint([.1 1 5])', sp.exp1([.1, 1, 5]), 1e-12)
c('expm(A)', la.expm(A)); c('logm(A)', la.logm(A)); c('sqrtm(A)', la.sqrtm(A)); c('rcond(A)', 1 / (np.linalg.norm(A, 1) * np.linalg.norm(np.linalg.inv(A), 1))); c('sort(real(eig(A)))', np.sort(np.linalg.eigvals(A).real)); c('sort(imag(eig([0 1;-1 0])))', [-1, 1]); c('[V,D]=eig(A); norm(A*V-V*D)', 0, 1e-9); c('[V,D]=eig([0 1;-2 -3]); norm([0 1;-2 -3]*V-V*D)', 0, 1e-9); c('[V,D]=eig([0 1 0;0 0 1;-5 -4 -3]); norm([0 1 0;0 0 1;-5 -4 -3]*V-V*D)', 0, 1e-8)
Q = np.eye(2); Ac = np.array([[0., 1], [0, 0]]); Bc = np.array([[0.], [1]]); P = la.solve_continuous_are(Ac, Bc, Q, np.eye(1)); c('lqr([0 1;0 0],[0;1],eye(2),1)', Bc.T @ P); Pd = la.solve_discrete_are(np.array([[1, .1], [0, 1]]), np.array([[.005], [.1]]), Q, np.eye(1)); c('dare([1 .1;0 1],[.005;.1],eye(2),1)', Pd, 1e-8); c('lyap([-1 2;0 -3],eye(2))', la.solve_continuous_lyapunov(np.array([[-1., 2], [0, -3]]), -np.eye(2)))
c('null([1 2;2 4])*sign(null([1 2;2 4])(1))' if 0 else 'abs(null([1 2;2 4]))', np.abs(la.null_space(np.array([[1., 2], [2, 4]]))))
for n, a, e in [('cheby1', '4,1,0.3', sg.cheby1(4, 1, .3)), ('cheby1', "5,.5,[.2 .5]", sg.cheby1(5, .5, [.2, .5], 'bandpass')), ('cheby2', "4,30,.4,'high'", sg.cheby2(4, 30, .4, 'high')), ('cheby2', "5,40,.4", sg.cheby2(5, 40, .4)), ('ellip', '4,.5,40,.3', sg.ellip(4, .5, 40, .3)), ('ellip', "5,1,50,[.2 .6],'stop'", sg.ellip(5, 1, 50, [.2, .6], 'bandstop')), ('ellip', "3,1,30,.5,'high'", sg.ellip(3, 1, 30, .5, 'high'))]: c(f'[b,a]={n}({a}); [b;a]', np.array(e), 1e-7)
c('fir1(30,.3)', sg.firwin(31, .3), 1e-10); c('fir1(30,[.2 .5])', sg.firwin(31, [.2, .5], pass_zero=False), 1e-10); c("fir1(30,.4,'high')", sg.firwin(31, .4, pass_zero=False), 1e-10); c('firls(20,[0 .3 .4 1],[1 1 0 0])', sg.firls(21, [0, .3, .4, 1], [1, 1, 0, 0]), 1e-8)
w, h = sg.freqz([1, 2, 3], [1, .5], 64); c('h=freqz([1 2 3],[1 .5],64); abs(h)', np.abs(h)); c('[S,f,t,p]=spectrogram(x,hamming(64),32,64,100); p(:,3)', sg.spectrogram(x, 100, sg.windows.hamming(64), 64, 32, 64, detrend=False)[2][:, 2], 1e-9)
c('[n,w]=buttord(.2,.3,3,40); n', sg.buttord(.2, .3, 3, 40)[0]); c('[n,w]=ellipord(.2,.3,1,40); [n w]', np.hstack(sg.ellipord(.2, .3, 1, 40)), 1e-8); c('[n,w]=cheb1ord([.2 .5],[.1 .6],1,40); n', sg.cheb1ord([.2, .5], [.1, .6], 1, 40)[0])
for n in ['blackmanharris', 'bohman', 'parzen', 'barthann']: c({'blackmanharris': 'blackmanharris', 'bohman': 'bohmanwin', 'parzen': 'parzenwin', 'barthann': 'barthannwin'}[n] + '(16)\'', sg.windows.get_window(n, 16, fftbins=False), 1e-12)
c("chebwin(16,60).'", sg.windows.chebwin(16, 60), 1e-9); c("chebwin(17,60).'", sg.windows.chebwin(17, 60), 1e-9); c('conv2(X2(1:6,:),X2(7:9,:))', sg.convolve2d(X2[:6], X2[6:9]), 1e-12); c("conv2(X2(1:6,:),X2(7:9,:),'same')", sg.convolve2d(X2[:6], X2[6:9], 'same'), 1e-12); c('abs(fft2(X2))', np.abs(np.fft.fft2(X2)), 1e-10); c('medfilt2(X2)', sg.medfilt2d(X2, 3), 1e-12)
for d, a, f in [('norm', '0.3,1,2', st.norm(1, 2)), ('gam', '2,3,2', st.gamma(3, scale=2)), ('chi2', '2.5,4', st.chi2(4)), ('t', '1.3,7', st.t(7)), ('exp', '1.2,2', st.expon(scale=2)), ('wbl', '1.2,2,3', st.weibull_min(3, scale=2)), ('beta', '.3,2,5', st.beta(2, 5)), ('rayl', '1.1,2', st.rayleigh(scale=2)), ('logn', '1.5,.2,.7', st.lognorm(.7, scale=np.exp(.2)))]:
    v = float(a.split(',')[0]); rest = ','.join(a.split(',')[1:]); c(f'{d}pdf({a})', f.pdf(v), 1e-9); c(f'{d}cdf({a})', f.cdf(v), 1e-9)
    if d in ('norm', 'gam', 'chi2', 't', 'exp', 'wbl', 'rayl'): c(f'{d}inv(.93,{rest})', f.ppf(.93), 1e-8)
c('fcdf(2.5,3,10)', st.f(3, 10).cdf(2.5)); c('binopdf(3,10,.3)', st.binom(10, .3).pmf(3)); c('binocdf(3,10,.3)', st.binom(10, .3).cdf(3)); c('poisspdf(4,2.5)', st.poisson(2.5).pmf(4)); c('poisscdf(4,2.5)', st.poisson(2.5).cdf(4)); tt = st.ttest_1samp(y2, .1); c('[h,p]=ttest(y2,.1); p', tt.pvalue); an = st.f_oneway(*X2.T); c("anova1(X2,[],'off')", an.pvalue)
c('[c,s,l]=pca(X2); l.\'', np.sort(np.linalg.eigvalsh(np.cov(X2.T)))[::-1]); c('pdist(X2(1:4,:))', scipy.spatial.distance.pdist(X2[:4]) if hasattr(scipy, 'spatial') else __import__('scipy.spatial', fromlist=['x']).distance.pdist(X2[:4])); c('trimmean(y2,20)', st.trim_mean(y2, .1)); c('geomean([1 2 9])', st.gmean([1, 2, 9])); c('mad(y2)', np.mean(np.abs(y2 - y2.mean())))
f = lambda t, y: [y[1], (1 - y[0] ** 2) * y[1] - y[0]]; r = si.solve_ivp(f, [0, 10], [2, 0], rtol=1e-11, atol=1e-13).y[:, -1]
c("[t,y]=ode45(@(t,y)[y(2);(1-y(1)^2)*y(2)-y(1)],[0 10],[2;0],odeset('RelTol',1e-9,'AbsTol',1e-11)); y(end,:)", r, 1e-6); c("[t,y]=ode23(@(t,y)[y(2);(1-y(1)^2)*y(2)-y(1)],[0 10],[2;0],odeset('RelTol',1e-7,'AbsTol',1e-9)); y(end,:)", r, 1e-4); r = si.solve_ivp(lambda t, y: [y[1], 1000 * (1 - y[0] ** 2) * y[1] - y[0]], [0, 500], [2, 0], 'Radau', rtol=1e-10, atol=1e-12).y[0, -1]; c("[t,y]=ode15s(@(t,y)[y(2);1000*(1-y(1)^2)*y(2)-y(1)],[0 500],[2;0],odeset('RelTol',1e-5)); y(end,1)", r, 1e-3)
c("[t,y,te]=ode45(@(t,y)[y(2);-9.81],[0 5],[10;0],odeset('Events',@evy)); te\nfunction [v,i,d]=evy(t,y)\nv=y(1); i=1; d=-1;\nend", np.sqrt(20 / 9.81), 1e-8)
c('integral2(@(x,y)x.*y.^2,0,1,0,2)', 4 / 3); c('integral2(@(x,y)exp(-x.^2-y.^2),-3,3,@(x)-x-4,@(x)x+4)', si.dblquad(lambda y, x: np.exp(-x * x - y * y), -3, 3, lambda x: -x - 4, lambda x: x + 4)[0], 1e-7); c('integral3(@(x,y,z)x+y.*z,0,1,0,1,0,2)', 2.)
c('ellipke(.5)', sp.ellipk(.5)); c('[a,b,c]=ellipj(.7,.4); [a b c]', sp.ellipj(.7, .4)[:3]); c('legendre(3,[.1 .5])', [[sp.lpmv(m, 3, v) for v in (.1, .5)] for m in range(4)]); c('polyarea([0 1 1 0],[0 0 2 2])', 2); c("inpolygon([.5 2 1],[.5 .5 .5],[0 1 1 0],[0 0 1 1])", [1, 0, 1]); c('fminunc(@(x)(x(1)-1)^2+100*(x(2)-x(1)^2)^2,[-1 2])', [1, 1], 1e-4); c('fmincon(@(x)x(1)^2+x(2)^2,[1 1],[-1 -1],-1)', [.5, .5], 1e-5); c('fmincon(@(x)-x(1)*x(2),[.1 .1],[],[],[1 1],1,[0 0],[.3 1])', [.3, .7], 1e-5); c('linprog([-1 -1],[1 2;3 1],[4 6],[],[],[0 0]).\'', [1.6, 1.2], 1e-9); c('quadprog([2 0;0 2],[-2 -5],[1 2],3,[],[],[0 0]).\'', [.4, 1.3], 1e-5)
G = sg.TransferFunction([1], [1, 1, 1]); T = np.linspace(0, 10, 50); c('step(tf(1,[1 1 1]),linspace(0,10,50).\').\'', sg.step(G, T=T)[1], 1e-7); c('impulse(tf(1,[1 1 1]),linspace(0,10,50).\').\'', sg.impulse(G, T=T)[1], 1e-7); c('lsim(tf(1,[1 1 1]),sin(linspace(0,10,50)),linspace(0,10,50)).\'', sg.lsim(G, np.sin(T), T)[1], 1e-9)
nd = sg.cont2discrete(([1, 2], [1, 3, 5]), .1); c('H=c2d(tf([1 2],[1 3 5]),.1); [H.num H.den]', np.r_[nd[0].ravel()[1:], nd[1]], 1e-10); nd = sg.cont2discrete(([1, 2], [1, 3, 5]), .1, 'bilinear'); c("H=c2d(tf([1 2],[1 3 5]),.1,'tustin'); [H.num H.den]", np.r_[nd[0].ravel(), nd[1]], 1e-10)
c('[gm,pm,wg,wp]=margin(tf(1,[1 3 3 1 0])); [gm wg]', [8 / 9, 1 / np.sqrt(3)], 1e-4); c('[gm,pm]=margin(tf(10,[1 2 0])); pm', 90 - np.degrees(np.arctan(np.sqrt((-4 + np.sqrt(16 + 400)) / 2) / 2)), 1e-3); c("dcgain(feedback(tf(5,[1 1]),1))", 5 / 6)
np.random.seed(42); c('rng(42); rand(1,6)', np.random.RandomState(42).random_sample(6), 1e-15); c("levinson([1 .5 .2],2)", np.r_[1, la.solve_toeplitz([1, .5], [-.5, -.2])], 1e-12); c("abs(czt(x(1:20))).'", np.abs(np.fft.fft(x[:20])), 1e-9); c("[c]=rainflow([-2 1 -3 5 -1 3 -4 4 -2]); sum(c(:,1).*c(:,2))", 23, 1e-9)
sg2 = [('hilb(3)', la.hilbert(3)), ('hadamard(4)', la.hadamard(4)), ('pascal(4)', la.pascal(4)), ('dftmtx(4)*0+1', np.ones((4, 4)))]
for a, b in sg2: c(a, b)
js = '''const ML=require('%stest/ml_load.js')(['mlab1.js','mlab2.js','mlab3.js','mlab4.js','mlab5.js','mlab6.js','mlab7.js','mlab8.js','mlab9.js','mlab10.js','mlab11.js']);const L=JSON.parse(require('fs').readFileSync(0,'utf8'));
const o=L.c.map(s=>{const it=new ML.Interp({out(){},ctx:{}});try{it.run(L.pre);let f='';const i=s.indexOf('\\nfunction');if(i>=0){f=s.slice(i);s=s.slice(0,i);}const k=s.lastIndexOf('; ');it.run((k<0?'':s.slice(0,k+1))+'\\nR__=double('+(k<0?s:s.slice(k+2))+');'+f);const v=it.base.vars.get('R__');const r=[];for(let a=0;a<v.r;a++)for(let b=0;b<v.c;b++)r.push(v.re[a+b*v.r]);return r;}catch(e){return e.message+(e.libfn?' ['+e.libfn+']':'')+(e instanceof ML.MLError?'':e.stack.slice(0,300));}});console.log(JSON.stringify(o));''' % ROOT
out = json.loads(subprocess.run(['node', '-e', js], input=json.dumps({'pre': pre, 'c': [q[0] for q in C]}), capture_output=True, text=True, check=True).stdout)
bad = 0
for (code, e, tol), g in zip(C, out):
    e = np.real(e).ravel().astype(float)
    if isinstance(g, str): print('HATA', code[:90], '→', g[:200]); bad += 1; continue
    g = np.array([np.nan if v is None else v for v in g], float)
    if g.shape != e.shape or not np.all(np.abs(g - e) <= tol * np.maximum(1, np.abs(e))): print('FARK', code[:90], g[:6], e[:6]); bad += 1
print(f'mlsci: {len(C) - bad}/{len(C)}' + (' OK' if not bad else ' HATA')); sys.exit(1 if bad else 0)
