# v3.12: model bloklarının anlamı — SciPy / NumPy ile bağımsız karşılaştırma (JS ile C aynı kaynaktan üretildiği için bu ayrı denetim gerekir)
import json, os, subprocess, sys
import numpy as np
from scipy import signal
D = os.path.dirname(os.path.abspath(__file__)); fail = 0; dt = 0.01; t = np.arange(0, 5 + dt / 2, dt); rng = np.random.default_rng(3); u = 2 * np.sin(3 * t + .3) + .5 * np.sin(17 * t); v = np.round(np.cos(2 * t) * 3, 2); T = []
def add(nm, typ, p, exp, us=None, tol=1e-9, **cfg): T.append((nm, dict(type=typ, p={k: str(x) for k, x in p.items()}, u=[list(map(float, x)) for x in (us or [u])], t=[round(float(x), 6) for x in t], cfg=dict(solver='ode4', dt=dt, t1=5, **cfg)), exp, tol))
def lsim(s): return signal.lsim(s, u, t, interp=True)[1]
add('TransferFcn', 'TransferFcn', dict(Numerator='[2 1]', Denominator='[1 3 7]'), lsim(([2, 1], [1, 3, 7])), tol=2e-6)
add('TransferFcn doğrudan', 'TransferFcn', dict(Numerator='[2 1 4]', Denominator='[2 3 7]'), lsim(([2, 1, 4], [2, 3, 7])), tol=2e-6)
add('ZeroPole', 'ZeroPole', dict(Zeros='[-1]', Poles='[-2 -3]', Gain='4'), lsim(signal.ZerosPolesGain([-1], [-2, -3], 4)), tol=2e-6)
A = np.array([[0, 1], [-4, -1.]]); Bm = np.array([[0], [1.]]); C = np.array([[1, 0.]]); Dm = np.array([[.5]])
add('StateSpace', 'StateSpace', dict(A='[0 1;-4 -1]', B='[0;1]', C='[1 0]', D='0.5', X0='[1;-2]'), signal.lsim((A, Bm, C, Dm), u, t, X0=[1, -2])[1], tol=2e-6)
cum = np.concatenate([[0], np.cumsum((u[1:] + u[:-1]) / 2 * dt)]); add('Integrator', 'Integrator', dict(InitialCondition='0.7'), cum + .7, tol=1e-9)
S = dict(SampleTime=dt); lf = signal.lfilter
add('DiscreteTransferFcn', 'DiscreteTransferFcn', dict(Numerator='[0.2 0.1]', Denominator='[1 -0.8 0.1]', **S), lf([0, .2, .1], [1, -.8, .1], u))
add('DiscreteFilter', 'DiscreteFilter', dict(Numerator='[1 2 1]', Denominator='[4 -1]', **S), lf([1, 2, 1], [4, -1], u)); add('DiscreteFir', 'DiscreteFir', dict(Coefficients='[0.2 0.3 0.5]', **S), lf([.2, .3, .5], 1, u))
add('DiscreteZeroPole', 'DiscreteZeroPole', dict(Zeros='[0.3]', Poles='[0.5 -0.2]', Gain='2', **S), signal.dlsim((np.array([.3]), np.array([.5, -.2]), 2, 1), u)[1][:, 0])
x = np.zeros(2); y = []; Ad = np.array([[.9, .1], [0, .8]])
for q in u: y.append(x[0]); x = Ad @ x + np.array([0, 1]) * q
add('DiscreteStateSpace', 'DiscreteStateSpace', dict(A='[0.9 0.1;0 0.8]', B='[0;1]', C='[1 0]', D='0', **S), y)
add('UnitDelay', 'UnitDelay', dict(InitialCondition=3, **S), np.r_[3, u[:-1]]); add('Delay', 'Delay', dict(DelayLength=7, InitialCondition=4, **S), np.r_[[4] * 7, u[:-7]]); add('ZOH', 'ZeroOrderHold', dict(SampleTime=.05), u[(np.arange(len(t)) // 5) * 5])
c0 = np.cumsum(u) * dt; add('Dİ ileri', 'DiscreteIntegrator', dict(gainval=2, **S), 2 * np.r_[0, c0[:-1]]); add('Dİ geri', 'DiscreteIntegrator', dict(IntegratorMethod='Integration: Backward Euler', **S), c0); add('Dİ yamuk', 'DiscreteIntegrator', dict(IntegratorMethod='Integration: Trapezoidal', **S), np.cumsum(u) * dt - u * dt / 2); add('Dİ geri Output', 'DiscreteIntegrator', dict(IntegratorMethod='Integration: Backward Euler', InitialConditionSetting='Output', InitialCondition=1, **S), 1 + c0 - u[0] * dt)
add('DiscreteDerivative', 'DiscreteDerivative', dict(gainval=2, **S), 2 * np.diff(np.r_[0, u]) / dt)
P, I_, Dk, N = 2, 3, .5, 20; e1 = e2 = 0; y = []
for q in u: d = N * (Dk * q - e2); y.append(P * q + e1 + d); e1 += I_ * q * dt; e2 += d * dt
add('PID ayrık', 'PIDController', dict(P=P, I=I_, D=Dk, N=N, TimeDomain='Discrete-time', **S), y); add('PID sürekli', 'PIDController', dict(P=P, I=I_, D=Dk, N=N), lsim(signal.lti(np.polyadd(np.polyadd(np.polymul([P], np.polymul([1, 0], [1, N])), np.polymul([I_], [1, N])), np.polymul([Dk * N, 0], [1, 0])), np.polymul([1, 0], [1, N]))), tol=2e-5)
add('Doyum', 'Saturate', dict(UpperLimit=1, LowerLimit=-.4), np.clip(u, -.4, 1)); add('Ölü bölge', 'DeadZone', dict(LowerValue=-.5, UpperValue=.7), np.where(u > .7, u - .7, np.where(u < -.5, u + .5, 0)))
rh = lambda z: np.sign(z) * np.floor(np.abs(z) + .5); add('Nicemleyici', 'Quantizer', dict(QuantizationInterval=.3), .3 * rh(u / .3)); add('round', 'Rounding', dict(Operator='round'), rh(u)); add('fix', 'Rounding', dict(Operator='fix'), np.trunc(u)); add('Coulomb', 'Coulomb', dict(offset=.4, gain=2), np.sign(u) * (2 * np.abs(u) + .4))
s = 0; y = []
for q in u: s = 1 if q >= 1 else 0 if q <= -1 else s; y.append(5 if s else -3)
add('Röle', 'Relay', dict(OnSwitchValue=1, OffSwitchValue=-1, OnOutputValue=5, OffOutputValue=-3), y)
s = 0; y = []
for q in u: s = q - .4 if q > s + .4 else q + .4 if q < s - .4 else s; y.append(s)
add('Boşluk', 'Backlash', dict(BacklashWidth=.8), y)
xp = np.arange(-3, 4.); add('1B tablo', 'Lookup1D', dict(X='-3:3', Table='(-3:3).^2'), np.interp(u, xp, xp ** 2)); w = np.array([3, 1, 2.]); xq = np.array([-1, 0, 1.]); add('1B tablo dış', 'Lookup1D', dict(X='-1:1', Table='[3 1 2]', ExtrapMethod='Linear'), np.where(u < 0, 3 - 2 * (u + 1), 1 + u))
from scipy.interpolate import RegularGridInterpolator as RG
add('2B tablo', 'Lookup2D', dict(X='[-2 0 2]', Y='[-3 1 3]', Table='[1 2 5;3 4 0;9 0 1]'), RG(([-2, 0, 2], [-3, 1, 3]), np.array([[1, 2, 5], [3, 4, 0], [9, 0, 1.]]))(np.c_[np.clip(u, -2, 2), np.clip(v, -3, 3)]), us=[u, v])
z = np.where(v == 0, .25, v); m = np.mod(u, z); add('mod', 'Math', dict(Operator='mod'), m, us=[u, z]); add('rem', 'Math', dict(Operator='rem'), np.fmod(u, z), us=[u, z]); add('atan2', 'Trigonometry', dict(Operator='atan2'), np.arctan2(u, v), us=[u, v]); add('hypot', 'Math', dict(Operator='hypot'), np.hypot(u, v), us=[u, v]); add('polyval', 'Polyval', dict(coefs='[2 -1 3]'), np.polyval([2, -1, 3], u))
add('int8', 'DataTypeConversion', dict(OutDataTypeStr='int8', SaturateOnIntegerOverflow='on'), np.clip(np.floor(u * 80), -128, 127), us=[u * 80]); add('uint8 taşma', 'DataTypeConversion', dict(OutDataTypeStr='uint8'), np.mod(np.floor(u * 200), 256), us=[u * 200])
td = np.interp(t - .235, t, u); td[t < .235 - 1e-9] = 9; add('Gecikme', 'TransportDelay', dict(DelayTime=.235, InitialOutput=9), td, tol=1e-9)
y = [u[0]]
for q in u[1:]: y.append(y[-1] + np.clip(q - y[-1], -3 * dt, 2 * dt))
add('Hız sınırı', 'RateLimiter', dict(RisingSlewLimit=2, FallingSlewLimit=-3), y)
R = json.loads(subprocess.run(['node', D + '/sim_dump.js'], input=json.dumps([q[1] for q in T]), capture_output=True, text=True, check=True).stdout); 
for (nm, q, ex, tol), r in zip(T, R):
    if 'err' in r: print('HATA', nm, r['err']); fail += 1; continue
    y = np.array(r['y'][0], float); ex = np.asarray(ex, float).ravel(); e = np.max(np.abs(y - ex)) if len(y) == len(ex) else np.inf
    if not e <= tol * max(1, np.max(np.abs(ex))): fail += 1; k = int(np.argmax(np.abs(y - ex))) if len(y) == len(ex) else 0; print('HATA', nm, 'fark', e, 'k', k, y[max(0, k - 1):k + 3], ex[max(0, k - 1):k + 3])
print('val_sim', len(T), 'blok,', fail, 'HATA'); sys.exit(1 if fail else 0)
