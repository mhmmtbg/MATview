// v3.13: matris sinyaller, uçuş blokları, cebirsel döngü, If / Switch Case / Merge / Data Store, .m S-Function — analitik değer + derlenmiş C ile karşılaştırma
const {MLAB, SIM, B, M, sim, cmp, ok, near, last, done} = require('./t_sim.js'), fs = require('fs');
const chain = (nm, blk, srcs, cfg, tol) => { const S = srcs.map((q, i) => Array.isArray(q) ? B(q[0], 'g' + i, q[1]) : B('Constant', 'g' + i, {Value: q})), b = B(blk[0], 'blok', blk[1], blk[2]), n = SIM.ports(b).out, O = Array.from({length: n}, (_, i) => B('Outport', 'o' + (i + 1), {Port: String(i + 1)})); return cmp(nm, M([...S, b, ...O], [...S.map((s, i) => [s, 1, b, i + 1]), ...O.map((o, i) => [b, i + 1, o, 1])], Object.assign({solver: 'ode4', dt: 0.1, t1: 1}, cfg)), tol); };
const vec = (r, k) => r.out.filter(q => q.port === 0 && q.type === 'Outport' && (k == null || q.blk === 'o' + k)).map(q => q.y[q.y.length - 1]), same = (r, k, e, nm, tol) => { if (!r) return; const v = vec(r, k); ok(v.length === e.length && v.every((x, i) => Math.abs(x - e[i]) <= (tol || 1e-12) * Math.max(1, Math.abs(e[i]))), `${nm}: ${v.map(x => +x.toPrecision(8))} ≠ ${e}`); };
// --- matris ---
same(chain('matris × matris', ['Product', {Inputs: '**', Multiplication: 'Matrix(*)'}], ['[1 2; 3 4]', '[5 6; 7 8]']), 1, [19, 43, 22, 50], 'matris çarpımı'); same(chain('matris × vektör', ['Product', {Inputs: '**', Multiplication: 'Matrix(*)'}], ['[1 2; 3 4; 5 6]', '[1 -1]']), 1, [-1, -1, -1], 'matris vektör'); same(chain('A/B', ['Product', {Inputs: '*/', Multiplication: 'Matrix(*)'}], ['[1 2; 3 4]', '[2 0; 0 4]']), 1, [.5, 1.5, .5, 1], 'matris bölme');
{ const A = '[4 1 0 2 1; 1 5 1 0 0; 0 1 6 1 2; 2 0 1 7 1; 1 0 2 1 8]', r = chain('5×5 ters', ['Product', {Inputs: '/*', Multiplication: 'Matrix(*)'}], [A, A]); same(r, 1, Array.from({length: 25}, (_, i) => i % 6 ? 0 : 1), '5×5 ters', 1e-12); }
same(chain('devrik', ['Math', {Operator: 'transpose'}], ['[1 2 3; 4 5 6]']), 1, [1, 2, 3, 4, 5, 6], 'devrik'); same(chain('K*u matris', ['Gain', {Gain: '[1 2; 3 4]', Multiplication: 'Matrix(K*u)'}], ['[1 0 2; 0 1 3]']), 1, [1, 3, 2, 4, 8, 18], 'K*u'); same(chain('u*K', ['Gain', {Gain: '[1 2; 3 4]', Multiplication: 'Matrix(u*K)'}], ['[1 1]']), 1, [4, 6], 'u*K'); same(chain('birleştir yatay', ['Concatenate', {NumInputs: '2', Mode: 'Multidimensional array', ConcatenateDimension: '1'}], ['[1 2; 3 4]', '[5 6]']), 1, null || [1, 3, 5, 2, 4, 6], 'dikey birleştirme'.replace('dikey', 'alt alta')) ;
same(chain('seçici 2B', ['Selector', {NumberOfDimensions: '2', Indices: '[2 1]', Indices2: ':'}], ['[1 2 3; 4 5 6]']), 1, [4, 1, 5, 2, 6, 3], 'seçici 2B'); same(chain('atama', ['Assignment', {NumberOfDimensions: '2', Indices: '[1]', Indices2: '[1 2]'}], ['[1 2; 3 4]', '[9 8]']), 1, [9, 3, 8, 4], 'atama'); same(chain('sütun toplamı', ['Sum', {Inputs: '+', CollapseMode: 'Specified dimension', CollapseDim: '1'}], ['[1 2; 3 4]']), 1, [4, 6], 'sütun toplamı'); same(chain('satır toplamı', ['Sum', {Inputs: '+', CollapseMode: 'Specified dimension', CollapseDim: '2'}], ['[1 2; 3 4]']), 1, [3, 7], 'satır toplamı');
same(chain('MATLAB Function matris', ['MATLABFunction', {Script: "function [y, n, d] = f(A, b)\ny = A\\b(:); [m, i] = max(b); n = [size(A, 1) i trace(A)]; d = A';\nend"}], ['[4 1 0 0; 1 3 1 0; 0 1 5 2; 0 0 2 6]', '[1 2 9 4]'])  , 2, [4, 3, 18], 'max iki çıktı, trace');
{ const c = B('Constant', 'A', {Value: '[0 1; -4 -0.4]'}), I = B('Integrator', 'X', {InitialCondition: '[1 0; 0 1]'}), p = B('Product', 'P', {Inputs: '**', Multiplication: 'Matrix(*)'}), o = B('Outport', 'o1'), r = cmp('matris diferansiyel denklem', M([c, I, p, o], [[c, 1, p, 1], [I, 1, p, 2], [p, 1, I, 1], [I, 1, o, 1]], {dt: 0.005, t1: 1})); const w = Math.sqrt(4 - .04), e = Math.exp(-.2); if (r) { same(r, 1, [e * (Math.cos(w) + .2 / w * Math.sin(w)), -4 * e * Math.sin(w) / w, e * Math.sin(w) / w, e * (Math.cos(w) - .2 / w * Math.sin(w))], 'durum geçiş matrisi', 1e-8); ok(r.out[0].name === 'o1(1,1)' && r.out[2].name === 'o1(1,2)', 'matris eleman adları ' + r.out.map(q => q.name)); } }
{ const bad = (m, re, nm) => { try { sim(m); ok(false, nm + ' hata vermeli'); } catch (e) { ok(re.test(e.message), nm + ': ' + e.message); } }, a = B('Constant', 'a', {Value: '[1 2 3; 4 5 6]'}), b = B('Constant', 'b', {Value: '[1 2; 3 4; 5 6]'}), s = B('Sum', 's'); bad(M([a, b, s], [[a, 1, s, 1], [b, 1, s, 2]]), /boyutları uyuşmuyor: 2×3 ve 3×2/, '2×3 + 3×2'); const p = B('Product', 'p', {Inputs: '**', Multiplication: 'Matrix(*)'}); bad(M([a, p], [[a, 1, p, 1], [a, 1, p, 2]]), /2×3 ve 2×3/, '2×3 * 2×3'); }
// --- cebirsel döngü ---
{ const c = B('Constant', 'c', {Value: '3'}), s = B('Sum', 'S', {Inputs: '+-'}), g = B('Gain', 'G', {Gain: '2'}), o = B('Outport', 'o1'); same(cmp('doğrusal döngü', M([c, s, g, o], [[c, 1, s, 1], [g, 1, s, 2], [s, 1, g, 1], [s, 1, o, 1]], {dt: .1, t1: 1})), 1, [1], 'doğrusal döngü', 1e-10); }
{ const r = B('Ramp', 'r', {Slope: '1'}), s = B('Sum', 'S', {Inputs: '+-'}), f = B('Fcn', 'f', {Expr: 'u^3'}), o = B('Outport', 'o1'), q = cmp('doğrusal olmayan döngü x + x³ = t', M([r, s, f, o], [[r, 1, s, 1], [f, 1, s, 2], [s, 1, f, 1], [s, 1, o, 1]], {dt: .1, t1: 4}), 1e-8); if (q) for (const i of [7, 40]) { const x = q.out[0].y[i], t = q.t[i]; near(x + x ** 3, t, 1e-9, 'kök'); } }
{ // vektör döngü + sürekli durum: M(x)·a = F − k·x, iki bağlı denklem; ode45 ile de
  const mk = sv => { const F = B('Constant', 'F', {Value: '[1; 2]'}), s = B('Sum', 'S', {Inputs: '+--'}), g = B('Gain', 'K', {Gain: '[0.2 0.5; -0.3 0.1]', Multiplication: 'Matrix(K*u)'}), i = B('Integrator', 'v'), o = B('Outport', 'o1'); return M([F, s, g, i, o], [[F, 1, s, 1], [g, 1, s, 2], [i, 1, s, 3], [s, 1, g, 1], [s, 1, i, 1], [i, 1, o, 1]], {solver: sv, dt: .01, t1: 2, rtol: 1e-8}); }, r = cmp('vektör döngü', mk('ode4'), 1e-8), q = sim(mk('ode45')); near(last(r), last(q), 1e-6, 'ode4 / ode45'); ok(r.cc.warn.some(w => /yinelemeyle/.test(w)), 'döngü uyarısı'); }
{ const c = B('Constant', 'c', {Value: '5'}), s = B('Sum', 'S', {Inputs: '+-'}), g = B('Gain', 'G', {Gain: '4'}), l = B('Saturate', 'L', {UpperLimit: '2', LowerLimit: '-2'}), o = B('Outport', 'o1'); same(cmp('doyumlu döngü', M([c, s, g, l, o], [[c, 1, s, 1], [l, 1, s, 2], [s, 1, g, 1], [g, 1, l, 1], [s, 1, o, 1]], {dt: .5, t1: 1})), 1, [3], 'doyumlu döngü', 1e-9); }
{ // iki ayrı döngü ve döngüde röle (durum anlık görüntüsü bozulmaz)
  const t = B('Sin', 't', {Amplitude: '3', Frequency: '2'}), s = B('Sum', 'S', {Inputs: '++'}), r = B('Relay', 'R', {OnSwitchValue: '1', OffSwitchValue: '-1', OnOutputValue: '0.2', OffOutputValue: '-0.2'}), o = B('Outport', 'o1'), q = cmp('döngüde röle', M([t, s, r, o], [[t, 1, s, 1], [r, 1, s, 2], [s, 1, r, 1], [s, 1, o, 1]], {dt: .05, t1: 6}), 1e-9); if (q) { let st = -.2, e = 0; q.t.forEach((tt, i) => { const u = 3 * Math.sin(2 * tt); let y = u + st; const n = y >= 1 ? .2 : y <= -1 ? -.2 : st; y = u + n; st = n; e = Math.max(e, Math.abs(y - q.out[0].y[i])); }); ok(e < 1e-9, 'röle döngüsü ' + e); } }
// --- If / Switch Case / Merge / Data Store ---
const act = (nm, gain, x) => { const i = B('Inport', 'u', {Port: '1'}), a = B('ActionPort', 'Action', (x && x.p) || {}), g = B('Gain', 'K', {Gain: gain}), o = B('Outport', 'y', Object.assign({Port: '1'}, x && x.o)); return B('SubSystem', nm, {}, {sub: M([i, a, g, o], [[i, 1, g, 1], [g, 1, o, 1]])}); };
{ const u = B('Sin', 'u', {Amplitude: '2', Frequency: '3'}), f = B('If', 'If', {NumInputs: '1', IfExpression: 'u1 > 1', ElseIfExpressions: 'u1 < -1', ShowElse: 'on'}), A = act('A', '10'), C = act('C', '-5'), D = act('D', '1'), m = B('Merge', 'M', {Inputs: '3'}), o = B('Outport', 'o1'), r = cmp('If + Merge', M([u, f, A, C, D, m, o], [[u, 1, f, 1], [f, 1, A, 'action'], [f, 2, C, 'action'], [f, 3, D, 'action'], [u, 1, A, 1], [u, 1, C, 1], [u, 1, D, 1], [A, 1, m, 1], [C, 1, m, 2], [D, 1, m, 3], [m, 1, o, 1]], {dt: .01, t1: 3})); if (r) { let e = 0; r.t.forEach((t, i) => { const v = 2 * Math.sin(3 * t), w = v > 1 ? 10 * v : v < -1 ? -5 * v : v; e = Math.max(e, Math.abs(w - r.out[0].y[i])); }); ok(e < 1e-12, 'If dalları ' + e); } }
{ const u = B('RepeatingSequence', 'u', {Times: '[0 1 1.0001 2 2.0001 3]', Values: '[1 1 2 2 7 7]'}), f = B('SwitchCase', 'SC', {CaseConditions: '{1,[2 3]}'}), A = act('A', '10'), C = act('C', '-5', {o: {OutputWhenDisabled: 'reset', InitialOutput: '-1'}}), D = act('D', '1'), o1 = B('Outport', 'o1', {Port: '1'}), o2 = B('Outport', 'o2', {Port: '2'}), o3 = B('Outport', 'o3', {Port: '3'}), r = cmp('Switch Case', M([u, f, A, C, D, o1, o2, o3], [[u, 1, f, 1], [f, 1, A, 'action'], [f, 2, C, 'action'], [f, 3, D, 'action'], [u, 1, A, 1], [u, 1, C, 1], [u, 1, D, 1], [A, 1, o1, 1], [C, 1, o2, 1], [D, 1, o3, 1]], {dt: .1, t1: 2.9})); if (r) { const at = (k, i) => r.out[k].y[i]; ok(at(0, 5) === 10 && at(1, 5) === -1 && at(1, 15) === -10 && at(0, 15) === 10 && at(1, 25) === -1 && at(2, 25) === 7, 'Switch Case ' + [at(0, 5), at(1, 5), at(1, 15), at(0, 15), at(1, 25), at(2, 25)]); } }
{ const m = B('DataStoreMemory', 'mem', {DataStoreName: 'S', InitialValue: '5'}), rd = B('DataStoreRead', 'oku', {DataStoreName: 'S'}), b = B('Bias', 'art', {Bias: '1'}), w = B('DataStoreWrite', 'yaz', {DataStoreName: 'S'}), o = B('Outport', 'o1'); same(cmp('Data Store sayaç', M([m, rd, b, w, o], [[rd, 1, b, 1], [b, 1, w, 1], [rd, 1, o, 1]], {dt: .1, t1: 1})), 1, [15], 'Data Store'); }
{ const a = B('Constant', 'a', {Value: '1'}), b = B('Constant', 'b', {Value: '[2 3]'}), c = B('BusCreator', 'c'), x = B('Constant', 'x', {Value: '[8 9]'}), s = B('BusAssignment', 's', {AssignedSignals: 'iki'}), o = B('Outport', 'o1'); same(cmp('BusAssignment', M([a, b, c, x, s, o], [[a, 1, c, 1, 'bir'], [b, 1, c, 2, 'iki'], [c, 1, s, 1], [x, 1, s, 2], [s, 1, o, 1]], {dt: 1, t1: 1})), 1, [1, 8, 9], 'BusAssignment'); }
// --- uçuş ---
{ const r = chain('COESA', ['COESAAtmosphere'], ['[0 5000 15000 40000]']); if (r) { same(r, 1, [288.15, 255.676, 216.65, 250.35], 'T', 1e-5); same(r, 3, [101325, 54048, 12112, 287.14], 'P', 2e-4); same(r, 4, [1.2250, 0.73643, 0.19476, 3.9957e-3], 'rho', 2e-4); same(r, 2, [340.294, 320.545, 295.07, 317.19], 'a', 2e-5); } const q = chain('ISA', ['ISAAtmosphere'], ['11000']); same(q, 1, [216.65], 'ISA T'); same(q, 3, [22632.06], 'ISA P', 1e-6); }
{ const a = [.3, -.2, 1.1], r = chain('açı → DCM', ['AnglesToDCM'], ['[1.1 -0.2 0.3]']), [p, th, ps] = a, c = Math.cos, s = Math.sin, R = [c(th) * c(ps), s(p) * s(th) * c(ps) - c(p) * s(ps), c(p) * s(th) * c(ps) + s(p) * s(ps), c(th) * s(ps), s(p) * s(th) * s(ps) + c(p) * c(ps), c(p) * s(th) * s(ps) - s(p) * c(ps), -s(th), s(p) * c(th), c(p) * c(th)]; same(r, 1, R, 'DCM');
  const e = B('Constant', 'e', {Value: '[0.3; -0.2; 1.1]'}), q = B('EulerToQuat', 'q'), d = B('QuatToDCM', 'd'), z = B('DCMToQuat', 'z'), w = B('QuatToEuler', 'w'), y = B('DCMToAngles', 'y'), v = B('Constant', 'v', {Value: '[1; 2; 3]'}), rt = B('QuatRotate', 'rt'), cj = B('QuatConj', 'cj'), mu = B('QuatMultiply', 'mu'), O = [1, 2, 3, 4, 5].map(i => B('Outport', 'o' + i, {Port: String(i)})), g = cmp('kuaterniyon zinciri', M([e, q, d, z, w, y, v, rt, cj, mu, ...O], [[e, 1, q, 1], [q, 1, d, 1], [d, 1, z, 1], [z, 1, w, 1], [d, 1, y, 1], [q, 1, rt, 1], [v, 1, rt, 2], [q, 1, cj, 1], [q, 1, mu, 1], [cj, 1, mu, 2], [d, 1, O[0], 1], [w, 1, O[1], 1], [y, 1, O[2], 1], [rt, 1, O[3], 1], [mu, 1, O[4], 1]], {dt: 1, t1: 1})); same(g, 1, R, 'kuaterniyon DCM'); same(g, 2, a, 'geri dönüş'); same(g, 3, [1.1, -.2, .3], 'açılar'); same(g, 4, [0, 1, 2].map(i => R[i] + 2 * R[3 + i] + 3 * R[6 + i]), 'döndürme'); same(g, 5, [1, 0, 0, 0], 'q·q*'); }
for (const ty of ['SixDOFEuler', 'SixDOFQuat']) { // serbest dönen cisim: açısal momentum (yer eksenlerinde) ve enerji korunur; eğik atış
  const p = {mass: '2', inertia: '[1 0.1 0; 0.1 2 0.05; 0 0.05 3]', xme_0: '[0 0 -100]', Vm_0: '[30 1 0]', eul_0: '[0.1 0.3 -0.4]', pm_0: '[0.5 2 0.1]'}, b = B(ty, 'cisim', p), dm = B('Constant', 'g', {Value: '[0; 0; 2*9.81]'}), pr = B('Product', 'agirlik', {Inputs: '**', Multiplication: 'Matrix(*)'}), M0 = B('Constant', 'M0', {Value: '[0;0;0]'}), O = [1, 2, 3, 4, 5, 6, 7, 8].map(i => B('Outport', 'o' + i, {Port: String(i)})), r = cmp(ty, M([b, dm, pr, M0, ...O], [[b, 4, pr, 1], [dm, 1, pr, 2], [pr, 1, b, 1], [M0, 1, b, 2], ...O.map((o, i) => [b, i + 1, o, 1])], {dt: .002, t1: 3}), 1e-8); if (!r) continue;
  const at = (k, i) => r.out.filter(q => q.blk === 'o' + k).map(q => q.y[i]), n = r.t.length - 1, I = [[1, .1, 0], [.1, 2, .05], [0, .05, 3]], H = i => { const w = at(6, i), R = at(4, i), h = I.map(q => q[0] * w[0] + q[1] * w[1] + q[2] * w[2]); return [0, 1, 2].map(j => R[j * 3] * h[0] + R[j * 3 + 1] * h[1] + R[j * 3 + 2] * h[2]); }, h0 = H(0), h1 = H(n); ok(h0.every((q, i) => Math.abs(q - h1[i]) < 1e-7), ty + ' açısal momentum ' + h0 + ' / ' + h1); const V0 = at(1, 0), X = at(2, n); [V0[0] * 3, V0[1] * 3, -100 + V0[2] * 3 + .5 * 9.81 * 9].forEach((q, i) => near(X[i], q, 1e-6, ty + ' konum ' + i)); near(at(3, 0)[1], .3, 1e-12, ty + ' başlangıç açısı'); }
{ const b = B('ThreeDOF', 'c', {v_0: '50', theta_0: '0.5', mass: '3'}), z = B('Constant', 'z', {Value: '0'}), O = [1, 2, 3, 4, 5, 6].map(i => B('Outport', 'o' + i, {Port: String(i)})), r = cmp('3 serbestlik', M([b, z, ...O], [[z, 1, b, 1], [z, 1, b, 2], [z, 1, b, 3], ...O.map((o, i) => [b, i + 1, o, 1])], {dt: .01, t1: 4})); same(r, 4, [50 * Math.cos(.5) * 4, -50 * Math.sin(.5) * 4 + .5 * 9.81 * 16], '3 serbestlik konum', 1e-9); }
// küçük standart bloklar
{ const u = B('Ramp', 'u', {Slope: '1'}), L = [['Difference', {ICPrevInput: '0'}], ['FirstOrderDiscrete', {PoleZ: '0.5', ICPrevOutput: '1'}], ['HitCross', {HitCrossingOffset: '0.45', HitCrossingDirection: 'rising'}], ['WrapToZero', {Threshold: '0.75'}], ['InitialCondition', {Value: '9'}]], bl = L.map((q, i) => B(q[0], 'b' + i, q[1])), ct = [B('CounterLimited', 'cl', {uplimit: '2', SampleTime: '0.2'}), B('RepeatingSequenceStair', 'rs', {OutValues: '[5 6 7]', SampleTime: '0.1'}), B('CounterFreeRunning', 'cf', {NumBits: '2', SampleTime: '0.1'})], O = [...bl, ...ct].map((b, i) => B('Outport', 'o' + (i + 1), {Port: String(i + 1)})), r = cmp('küçük bloklar', M([u, ...bl, ...ct, ...O], [...bl.map(b => [u, 1, b, 1]), ...[...bl, ...ct].map((b, i) => [b, 1, O[i], 1])], {dt: .1, t1: 1})); if (r) { const Y = k => r.out[k - 1].y.map(v => +v.toFixed(9)); ok(Y(1)[0] === 0 && Y(1)[5] === .1, 'fark'); let p = 1, e = 0; r.t.forEach((t, i) => { p = .5 * p + .5 * t; e = Math.max(e, Math.abs(p - r.out[1].y[i])); }); ok(e < 1e-12, 'birinci derece'); ok(Y(3).join('') === '00000100000', 'eşik geçişi ' + Y(3)); ok(Y(4)[7] === .7 && Y(4)[8] === 0, 'eşik üstü sıfır'); ok(Y(5)[0] === 9 && Y(5)[3] === .3, 'başlangıç değeri'); ok(Y(6).join('') === '00112200112', 'sayaç ' + Y(6)); ok(Y(7).join('') === '56756756756', 'dizi ' + Y(7)); ok(Y(8).join('') === '01230123012', 'serbest sayaç ' + Y(8)); } }
same(chain('WGS84', ['WGS84Gravity'], ['0', '45']), 1, [9.8061977], 'WGS84 45°', 1e-8); same(chain('düz yer → LLA', ['FlatToLLA', {LL0: '[40 33]', psi: '0'}], ['[1000; 2000; -500]', '100']), 2, [400], 'yükseklik'); { const r = chain('düz yer → LLA açı', ['FlatToLLA', {LL0: '[40 33]', psi: '20'}], ['[1000; 2000; -500]', '0']), v = r && vec(r, 1); if (v) { const q = chain('LLA → düz yer', ['LLAToFlat', {LL0: '[40 33]', psi: '20'}], [`[${v.join(';')}]`, '500', '0']); same(q, 1, [1000, 2000, -500], 'gidiş dönüş', 1e-8); near(v[0], 40 + (1000 * Math.cos(20 * Math.PI / 180) - 2000 * Math.sin(20 * Math.PI / 180)) / 111035, 3e-5, 'enlem'); } }
// --- S-Function ---
const L1 = `function [sys,x0,str,ts] = sf1(t,x,u,flag,A,b0)
%SF1 ornek
switch flag,
 case 0
  [sys,x0,str,ts]=mdlInitializeSizes(b0);
 case 1
  sys=mdlDerivatives(t,x,u,A);
 case 3
  sys=mdlOutputs(t,x,u);
 case { 2, 4, 9 }
  sys=[];
 otherwise
  error(['Unhandled flag = ',num2str(flag)]);
end
function [sys,x0,str,ts]=mdlInitializeSizes(b0)
sizes = simsizes;
sizes.NumContStates  = 2; sizes.NumDiscStates  = 0; sizes.NumOutputs = 2; sizes.NumInputs = 1; sizes.DirFeedthrough = 1; sizes.NumSampleTimes = 1;
sys = simsizes(sizes);
x0  = [b0; 0]; str = []; ts  = [0 0];
function sys=mdlDerivatives(t,x,u,A)
sys = A*x + [0; 1]*u(1);
function sys=mdlOutputs(t,x,u)
sys = [x(1); x(2) + 0.5*u];
`, L1d = `function [sys,x0,str,ts] = sfd(t,x,u,flag)
if flag == 0
  sys = [0 2 -1 -1 0 0 1]; x0 = [1 0]; str = []; ts = [0.1 0];
elseif flag == 2
  sys = [x(1) + u; x(1)];
elseif flag == 3
  sys = x(2);
else
  sys = [];
end
`, L2 = `function msf(block)
setup(block);
end
function setup(block)
block.NumDialogPrms = 1;
block.NumInputPorts = 1; block.NumOutputPorts = 1;
block.SetPreCompInpPortInfoToDynamic; block.SetPreCompOutPortInfoToDynamic;
block.InputPort(1).Dimensions = 1; block.InputPort(1).DirectFeedthrough = false; block.OutputPort(1).Dimensions = 2;
block.NumContStates = 1; block.SampleTimes = [0 0];
block.RegBlockMethod('PostPropagationSetup', @Post);
block.RegBlockMethod('InitializeConditions', @Init);
block.RegBlockMethod('Outputs', @Out);
block.RegBlockMethod('Update', @Upd);
block.RegBlockMethod('Derivatives', @Der);
end
function Post(block)
block.NumDworks = 1; block.Dwork(1).Name = 'say'; block.Dwork(1).Dimensions = 1;
end
function Init(block)
block.ContStates.Data = block.DialogPrm(1).Data; block.Dwork(1).Data = 0;
end
function Out(block)
block.OutputPort(1).Data = [block.ContStates.Data(1); block.Dwork(1).Data];
end
function Upd(block)
block.Dwork(1).Data = block.Dwork(1).Data + 1;
end
function Der(block)
block.Derivatives.Data = -2*block.ContStates.Data + block.InputPort(1).Data;
end
`;
{ const E = o => ({ev: SIM.mkEv(MLAB, {init: 'A = [0 1; -4 -0.8];', files: o})}); const run = (nm, src, fn, pr, nI, tweak) => { const u = B('Step', 'u', {Time: '0.5'}), s = B('SFunction', 'S', {FunctionName: fn, Parameters: pr}, {nin: 1, nout: 1}), o = B('Outport', 'o1'), m = M([u, s, o], [[u, 1, s, 1], [s, 1, o, 1]], {dt: .01, t1: 3}); m.files = {[fn + '.m']: tweak ? tweak(src) : src}; const ev = SIM.mkEv(MLAB, {init: 'A = [0 1; -4 -0.8];', files: {}}); let c; try { c = SIM.compile(m, {ev}); const r = Object.assign(SIM.run(SIM.toJS(c)), {cc: c}); return {r, m, ev}; } catch (e) { ok(false, nm + ': ' + e.message + (e instanceof SIM.SimError ? '' : e.stack)); return null; } };
  const {execFileSync} = require('child_process'), T = require('./t_sim.js').tmp, cc = (q, nm) => { try { const c = SIM.toC(SIM.compile(q.m, {ev: q.ev, forC: true}), {ver: 't'}), d = require('path').join(T, 'sf_' + nm); fs.mkdirSync(d); for (const f in c.files) fs.writeFileSync(d + '/' + f, c.files[f]); execFileSync('gcc', ['-std=c99', '-ffp-contract=off', '-Wall', '-Wextra', '-Werror', '-Wno-unused-label', 'main.c', c.name + '.c', '-lm', '-o', 'a.out'], {cwd: d, stdio: 'pipe'}); const L = execFileSync(d + '/a.out').toString().trim().split('\n').slice(1).map(l => l.split(',').map(Number)); let e = 0; L.forEach((l, i) => q.r.out.forEach((z, j) => { e = Math.max(e, Math.abs(z.y[i] - l[j + 1])); })); ok(L.length === q.r.t.length && e < 1e-12, nm + ' C ile fark ' + e); } catch (e) { ok(false, nm + ' C: ' + e.message.slice(0, 600) + String(e.stderr || '').slice(0, 600)); } };
  const a = run('Level-1', L1, 'sf1', 'A, 0.5'), ref = (() => { const u = B('Step', 'u', {Time: '0.5'}), s = B('StateSpace', 'S', {A: '[0 1; -4 -0.8]', B: '[0;1]', C: '[1 0; 0 1]', D: '[0; 0.5]', X0: '[0.5; 0]'}), o = B('Outport', 'o1'); return sim(M([u, s, o], [[u, 1, s, 1], [s, 1, o, 1]], {dt: .01, t1: 3})); })(), dif = (x, y) => Math.max(...x.out.map((q, j) => Math.max(...q.y.map((v, i) => Math.abs(v - y.out[j].y[i]))))); if (a) { ok(dif(a.r, ref) < 1e-12, 'Level-1 ≡ StateSpace ' + dif(a.r, ref)); ok(!a.r.cc.hosts.length, 'Level-1 doğrudan çevrildi ' + a.r.cc.warn); cc(a, 'level1'); }
  const h = run('Level-1 yorumlayıcı', L1, 'sf1', 'A, 0.5', 1, s => s.replace("sys = [x(1); x(2) + 0.5*u];", "q = {x(1), x(2) + 0.5*u}; sys = [q{1}; q{2}];")); if (h) { ok(h.r.cc.hosts.length === 1 && dif(h.r, ref) < 1e-12, 'Level-1 yorumlayıcı aynı ' + dif(h.r, ref)); let e = ''; try { SIM.compile(h.m, {ev: h.ev, forC: true}); } catch (x) { e = x.message; } ok(/C koduna çevrilemedi/.test(e), 'C hatası ' + e); }
  const d = run('ayrık', L1d, 'sfd', ''); if (d) { ok(d.r.out[0].y[0] === 0 && d.r.out[0].y[10] === 1 && d.r.out[0].y[100] === 1 + (90 - 50) / 10, 'ayrık S-Function ' + [d.r.out[0].y[10], d.r.out[0].y[100]]); cc(d, 'ayrik'); }
  const g = run('Level-2', L2, 'msf', '3'), exp = t => 3 * Math.exp(-2 * t) + (t > .5 ? .5 * (1 - Math.exp(-2 * (t - .5))) : 0); if (g) { near(g.r.out[0].y[300], exp(3), 3e-5, 'Level-2 durum'); ok(g.r.out[1].y[300] === 300 && !g.r.cc.hosts.length, 'Level-2 Dwork ' + g.r.out[1].y[300] + g.r.cc.warn); cc(g, 'level2'); }
  const g2 = run('Level-2 yorumlayıcı', L2, 'msf', '3', 1, s => s.replace("[block.ContStates.Data(1); block.Dwork(1).Data];", "yardim(block);") + "function y = yardim(b)\ny = [b.ContStates.Data(1); b.Dwork(1).Data];\nend\n"); if (g2) ok(g2.r.cc.hosts.length === 1 && dif(g2.r, g.r) < 1e-12, 'Level-2 yorumlayıcı aynı ' + dif(g2.r, g.r) + g2.r.cc.warn);
  { const s = B('SFunction', 'S', {FunctionName: 'yok'}, {nin: 1, nout: 1}), m = M([s], []); let e = ''; try { SIM.compile(m, {ev: SIM.mkEv(MLAB, {files: {}})}); } catch (x) { e = x.message; } ok(/yok\.m/.test(e), 'kaynak yok ' + e); }
  // çevrilemeyen MATLAB Function yorumlayıcıya düşer
  const u = B('Sin', 'u'), f = B('MATLABFunction', 'f', {Script: "function y = f(u)\npersistent k\nif isempty(k), k = {0}; end\nk{1} = k{1} + 1;\ny = [u; k{1}];\nend"}), o = B('Outport', 'o1'), m = M([u, f, o], [[u, 1, f, 1], [f, 1, o, 1]], {dt: .1, t1: 1}), ev = SIM.mkEv(MLAB, {files: {}}), r = (() => { try { return SIM.run(SIM.toJS(SIM.compile(m, {ev}))); } catch (e) { ok(false, 'yorumlayıcı işlev ' + e.stack); } })(); if (r) ok(r.out[1].y[10] === 11 && Math.abs(r.out[0].y[10] - Math.sin(1)) < 1e-15, 'yorumlayıcı MATLAB Function ' + r.out[1].y[10]); }
fs.rmSync(require('./t_sim.js').tmp, {recursive: true, force: true}); done();
