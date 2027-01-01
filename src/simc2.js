/* ---------- C kodunda float / tamsayı, referans çalıştırma ve karşılaştırma testi ----------
   Referans: üretilen C ile aynı sırada, aynı sabit adımla çalışan JS. float: her işlem 32 bite yuvarlanır (C'de float ile aynı sonuç). */
(() => {
  const {err, lit} = SIM, FM = 3.4028234663852886e38, FMIN = 1.1754943508222875e-38, f32 = v => { if (v !== v || !isFinite(v) || !v) return v; const a = Math.abs(v); return a > FM ? Math.sign(v) * FM : a < FMIN ? Math.sign(v) * FMIN : Math.fround(v); };
  const MF = new Set('sin cos tan asin acos atan atan2 sinh cosh tanh asinh acosh atanh exp log log10 sqrt pow floor ceil fabs fmod'.split(' ')), TOK = /\s+|\/\*[\s\S]*?\*\/|"(?:[^"\\]|\\.)*"|(\d+\.\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|\d+[eE][+-]?\d+)|(\d+(?:ULL)?)|([A-Za-z_]\w*)|(\+\+|--|[-+*\/]=|&&|\|\||==|!=|<=|>=|<<|>>|->|[-+*\/%<>=!?:;,.(){}[\]&|])/y;
  const short = v => { const s = String(Math.fround(v)); for (let p = 6; p < 12; p++) { const q = Number(Math.fround(v).toPrecision(p)); if (Math.fround(q) === Math.fround(v)) return String(q); } return s; };   // float'a aynı yuvarlanan en kısa yazım
  const flit = v => { const q = f32(v), s = short(q); return (/[.e]/.test(s) ? s : s + '.0') + 'f'; };
  // C metnini float'a çevirir: tür, sabitler, math.h işlevleri; açıklama ve metinlere dokunmaz
  SIM.cFloat = s => s.replace(/(\u0001[^\u0001]*\u0001|\/\*[\s\S]*?\*\/|"(?:[^"\\]|\\.)*"|^#include.*$)|\bdouble\b|\b([a-z]\w*)(?=\()|(?<![\w.])(\d+\.\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|\d+[eE][+-]?\d+)(?![\w.])/gm, (z, c, fn, n) => c != null ? c : fn != null ? (MF.has(fn) ? fn + 'f' : z) : n != null ? flit(Number(n)) : 'float').replace(/\u0001/g, '');   // \u0001…\u0001: çevrilmeyen bölüm
  /* --- üretilen deyimleri float işlemlerine çevirme --- */
  const lex = s => { const o = []; let i = 0; while (i < s.length) { TOK.lastIndex = i; const m = TOK.exec(s); if (!m) throw new Error('float çevirisi: ' + s.slice(i, i + 30)); i = TOK.lastIndex; if (m[1]) o.push({k: 'f', v: m[1]}); else if (m[2]) o.push({k: 'i', v: m[2]}); else if (m[3]) o.push({k: 'id', v: m[3]}); else if (m[4]) o.push({k: 'op', v: m[4]}); } return o; };
  const PR = {'||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '>': 4, '<=': 4, '>=': 4, '<<': 4.5, '>>': 4.5, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6};
  // dönen {s, i}: i → tamsayı ifade (dizin); yuvarlama gerekmez
  function jsFloat(src) {
    const t = lex(src), o = [], IV = new Set(['major']); let p = 0; const v = () => t[p] && t[p].v, eat = x => { if (v() !== x) throw new Error(`float çevirisi: "${x}" bekleniyordu, "${v()}" bulundu`); p++; }, F = a => a.i ? a.s : `F(${a.s})`;
    const expr = () => { const a = cond(); if (/^([-+*\/]?=)$/.test(v() || '')) { const op = t[p++].v, b = expr(); return op === '=' ? {s: `${a.s} = ${b.s}`} : {s: `${a.s} = F(${a.s} ${op[0]} ${b.s})`}; } return a; };
    const cond = () => { const a = bin(1); if (v() !== '?') return a; p++; const b = expr(); eat(':'); const c = cond(); return {s: `(${a.s} ? ${b.s} : ${c.s})`, i: b.i && c.i}; };
    const bin = m => { let a = un(); for (;;) { const q = PR[v()]; if (!q || t[p].k !== 'op' || q < m) return a; const op = t[p++].v, b = bin(q + .5); a = q < 4.9 ? {s: `(${a.s} ${op} ${b.s})`, i: true} : {s: a.i && b.i && op !== '/' ? `(${a.s} ${op} ${b.s})` : `F(${a.s} ${op} ${b.s})`, i: a.i && b.i && op !== '/'}; } };
    const un = () => { if (v() === '-' || v() === '+' || v() === '!') { const op = t[p++].v, a = un(); return {s: `(${op}${a.s})`, i: a.i || op === '!'}; } let a; const q = t[p++]; if (!q) throw new Error('float çevirisi: eksik ifade'); if (q.k === 'f') a = {s: String(f32(Number(q.v)))}; else if (q.k === 'i') a = {s: q.v, i: true}; else if (q.v === '(') { if (v() === 'INT' && t[p + 1].v === ')') { p += 2; const b = un(); return {s: `(${b.s} | 0)`, i: true}; } a = expr(); eat(')'); a = {s: `(${a.s})`, i: a.i}; } else if (q.k === 'id') { a = {s: q.v, i: IV.has(q.v)}; } else throw new Error('float çevirisi: beklenmeyen ' + q.v + ' — ' + t.slice(Math.max(0, p - 12), p + 6).map(z => z.v).join(' ')); for (;;) { if (v() === '[') { p++; const b = expr(); eat(']'); a = {s: `${a.s}[${b.s}]`}; } else if (v() === '(') { p++; const L = []; while (v() !== ')') { L.push(expr()); if (v() === ',') p++; } p++; const fn = a.s; a = {s: `${fn}(${L.map(z => z.s).join(', ')})`, i: fn === 'idx_' || fn === 'alg_next'}; if (MF.has(fn)) a = {s: `F(${a.s})`}; } else if (v() === '++' || v() === '--') a = {s: a.s + t[p++].v, i: true}; else return a; } };
    while (p < t.length) { const q = t[p]; if (q.v === '{' || q.v === '}' || q.v === ';') { o.push(q.v === '}' ? '}\n' : q.v); p++; continue; } if (q.v === 'else') { o.push('else '); p++; continue; } if (q.v === 'if' || q.v === 'while') { p++; eat('('); o.push(`${q.v} (${expr().s}) `); eat(')'); continue; }
      const decl = () => { const ty = t[p++].v, L = []; do { if (v() === ',') p++; const n = t[p++].v; if (ty === 'INT') IV.add(n); else IV.delete(n); if (v() === '=') { p++; L.push(`${n} = ${expr().s}`); } else L.push(n); } while (v() === ','); return `let ${L.join(', ')}`; };
      if (q.v === 'for') { p++; eat('('); let a = '', b = '', c = ''; if (v() !== ';') a = /^(DBL|INT)$/.test(v()) ? decl() : expr().s; eat(';'); if (v() !== ';') b = expr().s; eat(';'); if (v() !== ')') c = expr().s; eat(')'); o.push(`for (${a}; ${b}; ${c}) `); continue; }
      if (q.v === 'DBL' || q.v === 'INT') { o.push(decl()); eat(';'); o.push(';\n'); continue; } if (q.v === 'ARR') { o.push(`let ${t[p + 1].v} = new Float32Array(${t[p + 2].v});\n`); p += 4; continue; } if (q.v === 'FNBEG') { o.push(`${t[p + 1].v}: {\n`); p += 3; continue; } if (q.v === 'FNEND') { o.push('}\n'); p += 3; continue; } if (q.v === 'FNRET') { o.push(`break ${t[p + 1].v};\n`); p += 3; continue; } if (q.v === 'ALGFAIL') { o.push('ALG = 1;\n'); p += 3; continue; } if (q.v === 'break' || q.v === 'continue') { o.push(q.v + ';\n'); p += 2; continue; }
      o.push(expr().s); eat(';'); o.push(';\n'); } return o.join('');
  }
  SIM.jsFloat = jsFloat;
  const TB = {ode1: {a: [], c: [], w: [1]}, ode2: {a: [[1]], c: [1], w: [.5, .5]}, ode3: {a: [[.5], [0, .75]], c: [.5, .75], w: [2 / 9, 1 / 3, 4 / 9]}, ode4: {a: [[.5], [0, .5], [0, 0, 1]], c: [.5, .5, 1], w: [1 / 6, 1 / 3, 1 / 3, 1 / 6]}, ode5: {a: [[1 / 5], [3 / 40, 9 / 40], [44 / 45, -56 / 15, 32 / 9], [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729], [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656]], c: [1 / 5, 3 / 10, 4 / 5, 8 / 9, 1], w: [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84]}};
  /* C kodunun adım adım aynısı. cc: forC ile derlenmiş model; u(k, U): k. adımın girişlerini yazar. Dönen {t, Y: [çıkış elemanı → dizi], n} */
  SIM.cRun = (cc, o) => {
    o = o || {}; const fl = !!o.float, R = fl ? f32 : v => v, A = fl ? Float32Array : Float64Array, sv = cc.solver, solver = TB[sv] ? sv : 'ode4', q = TB[solver], c1 = Object.assign(Object.create(Object.getPrototypeOf(cc)), cc, {variable: false, keepRaw: fl}), J = SIM.toJS(c1); let code = J.code, teps = cc.dt * (fl ? 1e-3 : 1e-6);
    if (fl) { const raw = J.raw; for (const k of ['init', 'outputs', 'update', 'deriv']) { const a = raw.js[k]; if (a && !code.includes(a)) throw new Error('float çevirisi kurulamadı'); code = code.replace(a, () => jsFloat(raw.src[k])); } code = code.replace(/new Float64Array/g, 'new Float32Array').replace(/TEPS = [^;]+;/, `TEPS = ${f32(teps)}, F = Math.fround; let ALG = 0;`).replace(/T0 = [^,]+,/, `T0 = ${f32(cc.t0)},`).replace('return b > a ? u + (v - u) * (t - a) / (b - a) : v;', 'return b > a ? F(u + F(F(F(v - u) * F(t - a)) / F(b - a))) : v;').replace('t < T0 - TEPS', 't < F(T0 - TEPS)').replace(/const idx_ = [^\n]+/, 'const idx_ = (e, n) => { const i = Math.floor(F(e + 0.5)) - 1; return i < 0 ? 0 : i >= n ? n - 1 : i; };'); }
    if (fl) code = code.replace(/1e-12/g, '1e-6').replace(/1e-7/g, '1e-3');
    const P = A.from(J.P, R), I = {x: A.from(J.I.x, R), d: A.from(J.I.d, R), b: A.from(J.I.b, R)}, m = new Function('P', 'I', 'HOST', code)(P, I, []), {X, DX, B, HIT, U, Y} = m, n = cc.nX, N = o.n != null ? o.n : Math.floor((cc.t1 - cc.t0) / cc.dt + 1e-6) + 1, S = q.w.length, dt = R(cc.dt), a = q.a.map(r => r.map(R)), c = q.c.map(R), w = q.w.map(R), K = Array.from({length: S}, () => new A(n)), x0 = new A(n), T = new Float64Array(N), out = Array.from({length: cc.nY}, () => new Float64Array(N)), t0 = cc.t0; m.init(); let k = 0;
    for (; k < N; k++) { const t = R(t0 + k * cc.dt); if (o.u) o.u(k, U); T[k] = t0 + k * cc.dt; cc.rates.forEach((r, i) => { HIT[i] = k >= r.o && (k - r.o) % r.n === 0 ? 1 : 0; }); m.outputs(t, 1); for (let i = 0; i < cc.nY; i++) out[i][k] = Y[i]; if (m.stop()) { k++; break; } m.update(t); if (!n) { if (o.tick && (k & 1023) === 1023) o.tick(k / N); continue; }
      x0.set(X); m.deriv(t); K[0].set(DX); for (let s = 1; s < S; s++) { const ts = R(t + R(c[s - 1] * dt)); for (let i = 0; i < n; i++) { let v = 0; for (let j = 0; j < s; j++) v = R(v + R((a[s - 1][j] || 0) * K[j][i])); X[i] = R(x0[i] + R(dt * v)); } m.outputs(ts, 0); m.deriv(ts); K[s].set(DX); } for (let i = 0; i < n; i++) { let v = 0; for (let j = 0; j < S; j++) v = R(v + R(w[j] * K[j][i])); X[i] = R(x0[i] + R(dt * v)); } if (o.tick && (k & 1023) === 1023) o.tick(k / N); }
    return {t: T.subarray(0, k), Y: out.map(y => y.subarray(0, k)), n: k};
  };
  /* --- tamsayı / mantıksal sinyaller --- yalnız değeri kesin tamsayı olan sinyaller kendi türünde saklanır; hesap yine gerçek sayıyla yapılır */
  const CT = {boolean: 'uint8_t', int8: 'int8_t', uint8: 'uint8_t', int16: 'int16_t', uint16: 'uint16_t', int32: 'int32_t', uint32: 'uint32_t'}, BL = /^(RelationalOperator|CompareToConstant|CompareToZero|Logic|IntervalTest|DetectChange|DetectIncrease|DetectDecrease|DetectRise|DetectFall|HitCross)$/, PASS = /^(SignalConversion|RateTransition|ZeroOrderHold|UnitDelay|Memory|Delay|Selector|Reshape|InitialCondition|SignalSpecification)$/;
  SIM.cTypes = cc => { const M = new Map(), ty = (c, k, d) => { const key = c.idx + ':' + k; if (M.has(key)) return M.get(key); M.set(key, null); if (d > 300) return null; let r = null; const t = c.b.type, src = i => c.src[i] ? ty(c.src[i].c, c.src[i].k, d + 1) : null, icOk = n => { if (c.b.p[n] == null) return true; try { return c.P(n).every(v => Number.isInteger(v) && Math.abs(v) < 128 && v >= 0); } catch (_) { return false; } }; if (BL.test(t)) r = 'boolean'; else if (t === 'DataTypeConversion' || t === 'Inport') r = CT[c.S('OutDataTypeStr')] ? c.S('OutDataTypeStr') : null; else if (c.chart) { const q = c.b.chart.data.find(z => z.scope === 'out' && z.n === c.chart.outs[k]); r = q && CT[q.type] ? q.type : null; } else if (PASS.test(t)) r = icOk('InitialCondition') ? src(0) : null; else if (t === 'Switch' || t === 'ManualSwitch') { const a = src(0), b = src(t === 'Switch' ? 2 : 1); r = a && a === b ? a : null; } else if (t === '_Hold') r = src(0); M.set(key, r); return r; }; for (const c of cc.F) c.w.out.forEach((_, k) => ty(c, k, 0)); return {of: (c, k) => M.get(c.idx + ':' + k) || null, src: c => c.src[0] ? M.get(c.src[0].c.idx + ':' + c.src[0].k) || null : null, CT}; };
  // alan erişimleri: okurken gerçek sayıya, yazarken saklanan türe çevrilir. names: 'B.ad' → C türü
  SIM.cTyped = (s, names, real) => { const ks = Object.keys(names); if (!ks.length) return s; const re = new RegExp(`(&)?m->(${ks.map(k => k.replace('.', '\\.')).join('|')})\\b((?:\\[[^\\]]*\\])?)(\\s*=(?!=)\\s*)?`, 'g'); let o = '', i = 0, m; while ((m = re.exec(s))) { o += s.slice(i, m.index); i = re.lastIndex; const ref = `m->${m[2]}${m[3]}`; if (m[1]) { o += m[0]; continue; } if (m[4]) { const e = s.indexOf(';', i), rhs = SIM.cTyped(s.slice(i, e), names, real); o += `${ref} = (${names[m[2]]})(${rhs})`; i = e; re.lastIndex = e; } else o += `(${real})${ref}`; } return o + s.slice(i); };
  /* --- karşılaştırma testi: MATView'deki referans değerler ve sınırlarla derlenip çalıştırılan program --- */
  SIM.cTest = (nm, head, g) => { const num = v => v !== v ? 'NAN' : !isFinite(v) ? (v > 0 ? 'INFINITY' : '-INFINITY') : String(v).replace(/^(-?\d+)$/, '$1.0'), arr = (A, w) => { const o = []; for (let i = 0; i < A.length; i += w) o.push('    ' + Array.from(A.slice(i, i + w), num).join(', ')); return o.join(',\n'); }, {at, ref, tol, names, acc, N, inp, inW, inAcc} = g, ny = names.length;
    return `${head}
/* Karşılaştırma testi: modeli çalıştırır, çıkışları MATView'in referans değerleriyle karşılaştırır.
 * Derleme: gcc -std=c99 -O2 test_main.c ${nm}.c -lm -o ${nm}_test   (gömülü derleyicide de aynı dosya kullanılır)
 * Dönüş değeri: 0 → bütün çıkışlar sınırın içinde. */
#include <stdio.h>
#include <math.h>
#include "${nm}.h"

#define N_STEP ${N}L   /* çalıştırılacak adım */
#define N_CHK  ${at.length}   /* karşılaştırılan adım sayısı */
#define N_OUT  ${ny}

static const long chk[N_CHK] = {\n${arr(at, 16).replace(/\.0/g, '')}\n};
static const double ref[N_CHK][N_OUT] = {\n${Array.from(at, (_, i) => '    {' + ref.slice(i * ny, i * ny + ny).map(num).join(', ') + '}').join(',\n')}\n};
static const double tol[N_OUT] = {${tol.map(v => Number(v.toPrecision(3))).map(num).join(', ')}};   /* izin verilen en büyük fark */
static const char *const name[N_OUT] = {${names.map(n => '"' + n.replace(/[\\"\n]/g, '_') + '"').join(', ')}};
${inp ? `static const double in[N_STEP][${inW}] = {\n${Array.from({length: N}, (_, i) => '    {' + Array.from(inp.subarray(i * inW, i * inW + inW), num).join(', ') + '}').join(',\n')}\n};\n` : ''}
static ${nm}_t m;

int main(void)
{
    double worst[N_OUT] = {0.0}, at_t[N_OUT] = {0.0};
    long i;
    int k = 0, j, bad = 0;
    ${nm}_init(&m);
    for (i = 0; i < N_STEP; i++) {
${(inAcc || []).map((a, j) => `        m.U.${a[0]} = (${a[1]})in[i][${j}];`).join('\n')}${inp ? '\n' : ''}        ${nm}_step(&m);
        if (k < N_CHK && chk[k] == i) {
            const double y[N_OUT] = {${acc.map(a => `(double)m.Y.${a}`).join(', ')}};
            for (j = 0; j < N_OUT; j++) {
                const double d = fabs(y[j] - ref[k][j]);
                if (!(d <= worst[j]) && !(y[j] != y[j] && ref[k][j] != ref[k][j])) { worst[j] = (d == d) ? d : INFINITY; at_t[j] = (double)m.t; }
            }
            k++;
        }
    }
    for (j = 0; j < N_OUT; j++) {
        const int ok = worst[j] <= tol[j];
        printf("%-5s %-24s en buyuk fark %.3g  (sinir %.3g, t = %.6g s)\\n", ok ? "GECTI" : "KALDI", name[j], worst[j], tol[j], at_t[j]);
        if (!ok) bad = 1;
    }
    printf(bad ? "SONUC: KALDI\\n" : "SONUC: GECTI\\n");
    return bad;
}
`; };
  /* C kodu + (istenirse) karşılaştırma testi + float farkı. mk: forC derlemesi yapan işlev; chan(ad) → {r, v: [zaman…, değer…]} */
  SIM.genC = (mk, opt, chan, tick) => {
    opt = opt || {}; const C = SIM.toC(mk(), opt), fl = opt.real === 'float'; if (!opt.test && !fl) return C; const cc = mk(), inp = cc.F.filter(c => c.b.type === 'Inport'), src = inp.map(c => c.b.chan != null && chan ? chan(c.b.chan) : null), nu = cc.nU, full = Math.floor((cc.t1 - cc.t0) / cc.dt + 1e-6) + 1, hasIn = src.some(Boolean), at1 = (q, t) => { const n = q.r, v = q.v; if (t <= v[0]) return v[n]; if (t >= v[n - 1]) return v[2 * n - 1]; let l = 0, h = n - 1; while (h - l > 1) { const m = (l + h) >> 1; if (v[m] <= t) l = m; else h = m; } return v[n + l] + (v[n + h] - v[n + l]) * (t - v[l]) / (v[h] - v[l] || 1); };
    const val = (c, i, k) => { const q = src[i]; if (!q) return 0; const v = at1(q, cc.t0 + k * cc.dt + (c.b.chT0 || 0)), ty = C.inAcc[c.uo] && C.inAcc[c.uo][1]; return ty && /int/.test(ty) ? Math.trunc(v) : v; }, u = nu ? (k, U) => inp.forEach((c, i) => { for (let j = 0; j < c.w.out[0]; j++) U[c.uo + j] = val(c, i, k); }) : null;
    const A = SIM.cRun(cc, {u, tick: tick && (p => tick(p * (fl ? .5 : 1)))}), names = C.outputs, scale = A.Y.map(y => { let m = 0; for (const v of y) if (Math.abs(v) > m && isFinite(v)) m = Math.abs(v); return m; }); let dif = null; if (fl) { const B = SIM.cRun(mk(), {float: true, u, tick: tick && (p => tick(.5 + .5 * p))}); dif = A.Y.map((y, i) => { let m = 0, a = 0; const n = Math.min(y.length, B.Y[i].length); for (let k = 0; k < n; k++) { const d = Math.abs(y[k] - B.Y[i][k]); if (!(d <= m) && !(y[k] !== y[k] && B.Y[i][k] !== B.Y[i][k])) { m = d === d ? d : Infinity; a = A.t[k]; } } if (y.length !== B.Y[i].length) m = Infinity; return {m, t: a}; }); C.cmp = names.map((n, i) => ({name: n, max: dif[i].m, t: dif[i].t, scale: scale[i]})); }
    if (opt.test) { if (!names.length) { C.testMsg = 'Karşılaştırma için modelde en az bir çıkış (Outport) bloğu olmalı; test dosyası eklenmedi.'; return C; } const lim = hasIn ? Math.max(200, Math.floor(1.5e5 / Math.max(1, nu))) : 5e6, N = Math.min(A.n, lim), nc = Math.min(N, Math.max(20, Math.floor(4000 / names.length))), at = [...new Set(Array.from({length: nc}, (_, i) => Math.round(i * (N - 1) / Math.max(1, nc - 1))))], ref = []; for (const k of at) for (const y of A.Y) ref.push(y[k]); const ins = hasIn ? new Float64Array(N * nu) : null; if (ins) for (let k = 0; k < N; k++) u(k, ins.subarray(k * nu, k * nu + nu)); const tol = scale.map((q, i) => fl ? 5 * (isFinite(dif[i].m) ? dif[i].m : 0) + 1e-5 * (q || 1) : 1e-7 * (q || 1)); C.files['test_main.c'] = SIM.cTest(C.name, C.head, {at, ref, tol, names, acc: C.acc, N, inp: ins, inW: nu, inAcc: hasIn ? C.inAcc : []}); C.testN = N; C.testAll = N === full || N === A.n; } return C;
  };
})();
