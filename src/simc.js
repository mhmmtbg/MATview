/* ---------- C kodu üretimi ----------
   Çıktı: <ad>.h, <ad>.c (C99, yalnız math.h / string.h; dinamik bellek yok, yeniden girişli: bütün durum yapının içinde) ve örnek main.c.
   Kullanım: <ad>_init(&m); her dt saniyede girişleri m.U'ya yaz, <ad>_step(&m), çıkışları m.Y'den oku. */
(() => {
  const {lit, err} = SIM, KW = new Set('auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while main t major m sin cos tan exp log pow floor ceil fabs sqrt y0 y1 yn j0 j1 jn gamma index'.split(' '));
  const TR = {ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'C', Ğ: 'G', İ: 'I', Ö: 'O', Ş: 'S', Ü: 'U'};
  const ident = s => { let q = String(s).replace(/[çğıöşüÇĞİÖŞÜ]/g, c => TR[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, ''); if (!q || /^\d/.test(q)) q = 'b' + (q ? '_' + q : ''); if (KW.has(q)) q += '_'; return q.slice(0, 48); };
  const cm = s => String(s).replace(/\*\//g, '* /').replace(/[\r\n]+/g, ' ');
  function toC(cc, opt) {
    opt = opt || {}; const real = opt.real === 'float' ? 'float' : 'double', fl = real === 'float', TY = opt.types ? SIM.cTypes(cc) : null, TN = {}; const nm = ident(opt.name || cc.model.name || 'model'), used = new Set(), uniq = s => { let q = ident(s), k = 2; const b = q; while (used.has(q.toLowerCase())) q = b + '_' + k++; used.add(q.toLowerCase()); return q; }, id = new Map(); for (const c of cc.F) id.set(c.idx, uniq(c.path.replace(/#\w+/g, '')));
    const solver = /^ode[1-5]$/.test(cc.solver) ? cc.solver : 'ode4', PV = [], pm = new Map(), parOf = (c, p) => { const k = c.idx + ':' + p; let o = pm.get(k); if (!o) { const v = c.M(p).v; o = {n: id.get(c.idx) + '_' + ident(p === 'Data' ? 'veri' : p), v: Array.from(v), c, p}; pm.set(k, o); PV.push(o); } return o; };
    const un = {B: new Set(), X: new Set(), D: new Set()}, bn = (c, k) => id.get(c.idx) + (c.w.out.length > 1 ? '_' + (k + 1) : ''), el = (n, w, i) => w > 1 ? `${n}[${i}]` : n;
    const N = {B: (c, k, i) => 'm->B.' + el(bn(c, k), c.w.out[k], i), X: (c, i) => `m->X.${el(id.get(c.idx), c.nx, i)}`, DX: (c, i) => `dx->${el(id.get(c.idx), c.nx, i)}`, D: (c, i) => 'm->D.' + el(id.get(c.idx), c.nd, i), DA: (c, e) => `m->D.${id.get(c.idx)}[${e}]`, P: (c, p, i) => { const o = parOf(c, p); return 'm->P.' + el(o.n, o.v.length, i); }, PA: (c, p, e) => { const o = parOf(c, p); return o.v.length > 1 ? `m->P.${o.n}[${e}]` : `m->P.${o.n}`; }, U: (c, i) => 'm->U.' + el(id.get(c.idx), c.w.out[0], i), Y: (c, i) => 'm->Y.' + el(id.get(c.idx), c.w.in[0], i), TD: k => `&m->td${k}`, HIT: r => `hit[${r}]`, AL: k => `m->al${k}`, HOST: c => err('yorumlayıcı bloğu C koduna çevrilemez', c.b), DT: 'MODEL_DT', note: (c, g) => { if (c !== N.last) g.w(`/* ${cm(c.path)} (${c.b.type.replace(/^_/, '')}) */`); N.last = c; }};
    N.last = null; const s = SIM.writer(cc, N), I = SIM.inits(cc), up = nm.toUpperCase();
    let fn = false; const fix = q => q.replace(/\bARR (\w+) (\d+);/g, 'double $1[$2] = {0.0};').replace(/\bFNBEG (\w+);/g, '{').replace(/\bFNEND (\w+);/g, '} $1: ;').replace(/\bFNRET (\w+);/g, 'goto $1;').replace(/\bDBL\b/g, 'double').replace(/\bINT\b/g, 'int').replace(/\bRESET = 1;/g, '').replace(/\bSTOP = 1;/g, 'm->stop = 1;').replace(/\bALGFAIL \d+;/g, 'm->alg_error = 1;').replace(/\bT0\b/g, up + '_T0').replace(/\bTEPS\b/g, up + '_TEPS').replace(/\bMODEL_DT\b/g, up + '_DT');
    // etiketi kullanılmayan işlev sonu uyarı vermesin
    const lab = q => q.replace(/\} (fn\d+_): ;/g, (z, l) => new RegExp('goto ' + l + ';').test(q) ? z : '}'); const S = {}; for (const k of ['init', 'outputs', 'update', 'deriv']) S[k] = lab(fix(s[k])).replace(/^ +/gm, z => z + z); const all = Object.values(S).join('\n');
    const T = nm + '_t', dim = w => w > 1 ? `[${w}]` : '', fld = (n, w, c, ty) => `    ${ty || 'double'} ${n}${dim(w)};${c ? ` /* ${cm(c)} */` : ''}`, strc = (name, L, note) => L.length ? `/* ${note} */\ntypedef struct {\n${L.join('\n')}\n} ${nm}_${name}_t;\n` : '';
    const inp = cc.F.filter(c => c.b.type === 'Inport'), outp = cc.F.filter(c => c.b.type === 'Outport'), num = v => { const q = lit(v); return q === 'NAN' ? 'NAN' : q; }, arrI = v => { const o = []; for (let i = 0; i < v.length; i += 8) o.push('        ' + v.slice(i, i + 8).map(num).join(', ')); return '{\n' + o.join(',\n') + '\n    }'; };
    const Bf = cc.F.flatMap(c => c.w.out.map((w, k) => [c, k, w])).filter(([c, k]) => !(c.t.sink) && new RegExp('m->B\\.' + bn(c, k) + '\\b').test(all)), Xf = cc.F.filter(c => c.nx), Df = cc.F.filter(c => c.nd), hasX = Xf.length > 0, unit = c => c.path, tyOf = (S1, n, t) => { if (!TY || !t) return ''; return TN[S1 + '.' + n] = TY.CT[t]; }, shp = q => q ? ` — ${q[0]}×${q[1]} matris, sütun öncelikli` : '';
    const parts = [strc('P', PV.map(p => fld(p.n, p.v.length, `${p.c.path}: ${p.p}${typeof p.c.b.p[p.p] === 'string' && p.v.length < 50 && isNaN(p.c.b.p[p.p]) ? ' = ' + p.c.b.p[p.p] : ''}`)), 'Parametreler (init varsayılanları yazar; çalışırken değiştirilebilir)'), strc('U', inp.map(c => fld(id.get(c.idx), c.w.out[0], unit(c) + shp(c.sh.out[0]), tyOf('U', id.get(c.idx), TY && TY.of(c, 0)))), 'Girişler'), strc('Y', outp.map(c => fld(id.get(c.idx), c.w.in[0], unit(c) + shp(c.sh.in[0]), tyOf('Y', id.get(c.idx), TY && TY.src(c)))), 'Çıkışlar'), strc('B', Bf.map(([c, k, w]) => fld(bn(c, k), w, c.path, tyOf('B', bn(c, k), TY && TY.of(c, k)))), 'Blok çıkış sinyalleri'), strc('X', Xf.map(c => fld(id.get(c.idx), c.nx, c.path)), 'Sürekli durumlar'), strc('D', Df.map(c => fld(id.get(c.idx), c.nd, c.path)), 'Ayrık durumlar')];
    const tdT = cc.td.length ? `/* Saf gecikme tamponu */\ntypedef struct { double *b; int n; int w; int h; int c; } ${nm}_td_t;\n` : '';
    const head = `/* Üretici: MATView ${opt.ver || ''} — model: ${cm(cc.model.name || nm)}\n * ${opt.date || ''}\n * Adım: ${cc.dt} s, sürekli durumlar: ${hasX ? solver : 'yok'}. ${Object.keys(TN).length ? `Sinyaller ${real}; tamsayı ve mantıksal sinyaller kendi türünde` : `Bütün sinyaller ${real}`}. */`; if (Object.keys(TN).length) for (const k in S) S[k] = SIM.cTyped(S[k], TN, 'double');
    const H = `${head}
#ifndef ${up}_H
#define ${up}_H
${Object.keys(TN).length ? '\n#include <stdint.h>\n' : ''}
#ifdef __cplusplus
extern "C" {
#endif

#define ${up}_DT ${lit(cc.dt)}   /* temel adım (s) */
#define ${up}_T0 ${lit(cc.t0)}   /* başlangıç zamanı (s) */

${parts.filter(Boolean).join('\n')}${tdT ? '\n' + tdT : ''}
typedef struct {
${[PV.length && `    ${nm}_P_t P;`, inp.length && `    ${nm}_U_t U;`, outp.length && `    ${nm}_Y_t Y;`, Bf.length && `    ${nm}_B_t B;`, hasX && `    ${nm}_X_t X;`, Df.length && `    ${nm}_D_t D;`, ...cc.td.map((q, k) => `    ${nm}_td_t td${k}; double td${k}_b[${q.n * q.w}];`), ...cc.loops.map((L, k) => `    double al${k}[${4 + L.n * (6 + L.n)}];   /* cebirsel döngü: ${cm(L.names.slice(0, 4).join(', '))} */`)].filter(Boolean).join('\n')}
    unsigned long long k;   /* adım sayacı */
    double t;               /* son hesaplanan adımın zamanı (s) */
    int stop;               /* Stop Simulation bloğu 1 yapar */${cc.loops.length ? '\n    int alg_error;          /* cebirsel döngü çözülemezse 1 olur */' : ''}
} ${T};

/* Durumları ve parametreleri başlangıç değerlerine getirir. */
void ${nm}_init(${T} *m);
/* Bir adım (${up}_DT saniye): m->U okunur, m->Y yazılır. Sabit aralıkla çağırın. */
void ${nm}_step(${T} *m);

#ifdef __cplusplus
}
#endif
#endif
`;
    const need = r => new RegExp(r).test(all), asg = (st, list, w, v) => list.flatMap(c => Array.from({length: w(c)}, (_, i) => [c, i])).filter(([c, i]) => v(c, i) !== 0).map(([c, i]) => `    m->${st}.${el(id.get(c.idx), w(c), i)} = ${num(v(c, i))};`);
    const big = PV.filter(p => p.v.length > 1), small = PV.filter(p => p.v.length === 1), b0 = cc.F.filter(c => c.t.b0 && c.w.out.length).flatMap(c => Array.from(c.t.b0(c), (v, i) => [c, i, v])).filter(q => q[2] !== 0 && Bf.some(z => z[0] === q[0])).map(([c, i, v]) => `    ${N.B(c, 0, i)} = ${TN['B.' + bn(c, 0)] ? '(' + TN['B.' + bn(c, 0)] + ')' : ''}${num(v)};`);
    // aynı değerli uzun durum dizileri döngüyle
    const dI = Df.flatMap(c => { const v = Array.from(I.d.subarray(c.do, c.do + c.nd)); if (c.nd > 16) { const u = new Set(v.slice(0, -1)); if (u.size === 1) return [...(v[0] ? [`    for (i = 0; i < ${c.nd - 1}; i++) m->D.${id.get(c.idx)}[i] = ${num(v[0])};`] : []), ...(v[c.nd - 1] ? [`    m->D.${id.get(c.idx)}[${c.nd - 1}] = ${num(v[c.nd - 1])};`] : [])]; } return asg('D', [c], q => q.nd, (q, i) => I.d[q.do + i]); }), loopI = dI.some(q => /for \(i/.test(q));
    const TB = {ode1: {a: [], c: [], w: [1]}, ode2: {a: [[1]], c: [1], w: [.5, .5]}, ode3: {a: [[.5], [0, .75]], c: [.5, .75], w: [2 / 9, 1 / 3, 4 / 9]}, ode4: {a: [[.5], [0, .5], [0, 0, 1]], c: [.5, .5, 1], w: [1 / 6, 1 / 3, 1 / 3, 1 / 6]}, ode5: {a: [[1 / 5], [3 / 40, 9 / 40], [44 / 45, -56 / 15, 32 / 9], [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729], [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656]], c: [1 / 5, 3 / 10, 4 / 5, 8 / 9, 1], w: [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84]}}[solver], ns = TB.w.length, nx = cc.nX;
    const ode = hasX ? `
/* Sürekli durumları bir adım ilerletir (${solver}). */
static void integrate(${T} *m, const int *hit)
{
    static const double A[${Math.max(1, ns - 1)}][${Math.max(1, ns - 1)}] = {${(TB.a.length ? TB.a : [[0]]).map(r => '{' + r.map(num).join(', ') + '}').join(', ')}};
    static const double C[${Math.max(1, ns - 1)}] = {${(TB.c.length ? TB.c : [0]).map(num).join(', ')}};
    static const double W[${ns}] = {${TB.w.map(num).join(', ')}};
    ${nm}_X_t k[${ns}], x0 = m->X;
    double *x = (double *)&m->X;
    const double *x_0 = (const double *)&x0;
    int s, i, j;
    derivatives(m, m->t, &k[0]);
    for (s = 1; s < ${ns}; s++) {
        const double ts = m->t + C[s - 1] * ${up}_DT;
        for (i = 0; i < ${nx}; i++) {
            double v = 0.0;
            for (j = 0; j < s; j++) v += A[s - 1][j] * ((const double *)&k[j])[i];
            x[i] = x_0[i] + ${up}_DT * v;
        }
        outputs(m, ts, 0, hit);
        derivatives(m, ts, &k[s]);
    }
    for (i = 0; i < ${nx}; i++) {
        double v = 0.0;
        for (j = 0; j < ${ns}; j++) v += W[j] * ((const double *)&k[j])[i];
        x[i] = x_0[i] + ${up}_DT * v;
    }
}
` : '';
    const useHit = cc.rates.length > 0, C = `${head}
#include "${nm}.h"
#include <math.h>
#include <string.h>

#define ${up}_TEPS ${lit(cc.dt * (fl ? 1e-3 : 1e-6))}
${need('idx_\\(') ? `\n/* MATLAB indisi (1 tabanlı) → dizi indisi; sınır dışı değer sınıra çekilir */\nstatic int idx_(double e, int n)\n{\n    int i = (int)floor(e + 0.5) - 1;\n    return (i < 0) ? 0 : (i >= n) ? n - 1 : i;\n}\n` : ''}${cc.loops.length ? (fl ? SIM.HELP.calg.replace(/1e-12/g, '1e-6').replace(/1e-7/g, '1e-3') : SIM.HELP.calg) : ''}${need('mat_inv\\(') ? SIM.HELP.cinv : ''}${cc.td.length ? `
static void td_put(${nm}_td_t *q, double t)
{
    q->h = (q->h + 1) % q->n;
    if (q->c < q->n) q->c++;
    q->b[q->h * q->w] = t;
}
static void td_set(${nm}_td_t *q, int i, double v) { q->b[q->h * q->w + 1 + i] = v; }
static double td_get(const ${nm}_td_t *q, double t, int i, double ic)
{
    int k = q->h, c = q->c;
    if (!q->c || t < ${up}_T0 - ${up}_TEPS) return ic;
    if (t >= q->b[k * q->w]) return q->b[k * q->w + 1 + i];
    while (c > 1) {
        const int j = (k + q->n - 1) % q->n;
        const double a = q->b[j * q->w];
        if (t >= a) {
            const double b = q->b[k * q->w], u = q->b[j * q->w + 1 + i], v = q->b[k * q->w + 1 + i];
            return (b > a) ? u + (v - u) * (t - a) / (b - a) : v;
        }
        k = j;
        c--;
    }
    return q->b[k * q->w + 1 + i];
}
` : ''}
/* Blok çıkışları. major = 0: çözücünün ara adımı (ayrık bloklar değerini korur). */
static void outputs(${T} *m, double t, int major, const int *hit)
{
    (void)m; (void)t; (void)major; (void)hit;
${S.outputs}
}

/* Ayrık durumların güncellenmesi. */
static void update(${T} *m, double t, const int *hit)
{
    const int major = 1;
    (void)m; (void)t; (void)major; (void)hit;
${S.update}
}
${hasX ? `
/* Sürekli durumların türevleri. */
static void derivatives(${T} *m, double t, ${nm}_X_t *dx)
{
    (void)m; (void)t;
${S.deriv}
}
` : ''}${ode}
void ${nm}_init(${T} *m)
{
${big.map(p => `    static const double p_${p.n}[${p.v.length}] = ${arrI(p.v)};`).join('\n')}${big.length ? '\n' : ''}    const double t = ${up}_T0;
    const int major = 1;
${loopI ? '    int i;\n' : ''}    memset(m, 0, sizeof(*m));
${small.map(p => `    m->P.${p.n} = ${num(p.v[0])};`).concat(big.map(p => `    memcpy(m->P.${p.n}, p_${p.n}, sizeof(p_${p.n}));`), asg('X', Xf, c => c.nx, (c, i) => I.x[c.xo + i]), dI, b0, cc.td.map((q, k) => `    m->td${k}.b = m->td${k}_b; m->td${k}.n = ${q.n}; m->td${k}.w = ${q.w}; m->td${k}.h = -1;`)).join('\n')}
    m->t = t;
    (void)major;
${S.init}
}

void ${nm}_step(${T} *m)
{
${useHit ? `    int hit[${cc.rates.length}];` : '    const int *hit = 0;'}
    m->t = ${fl ? `\u0001(float)(${lit(cc.t0)} + (double)m->k * ${lit(cc.dt)})\u0001` : `${up}_T0 + (double)m->k * ${up}_DT`};
${cc.rates.map((r, i) => `    hit[${i}] = ${r.o ? `m->k >= ${r.o}ULL && (m->k - ${r.o}ULL)` : 'm->k'} % ${r.n}ULL == 0ULL;   /* ${r.ts} s */`).join('\n')}${useHit ? '\n' : ''}    outputs(m, m->t, 1, hit);
    update(m, m->t, hit);
${hasX ? '    integrate(m, hit);\n' : ''}    m->k++;
}
`.replace(/\n{3,}/g, '\n\n');
    const nm1 = c => c.w.in.length ? c.w.in[0] : c.w.out[0], cols = [...outp].flatMap(c => Array.from({length: nm1(c)}, (_, i) => ['m.Y.' + el(id.get(c.idx), nm1(c), i), c.b.name + (nm1(c) > 1 ? `(${i + 1})` : '')])), nS = Math.floor((cc.t1 - cc.t0) / cc.dt + 1e-6) + 1;
    const main = `${head}
/* Örnek ana program: modeli çalıştırır, çıkışları CSV olarak yazar.
 * Derleme: gcc -std=c99 -O2 main.c ${nm}.c -lm -o ${nm} */
#include <stdio.h>
#include "${nm}.h"

static ${T} m;

int main(void)
{
    long i;
    ${nm}_init(&m);
    printf("t${cols.map(q => ',' + q[1].replace(/[",\\%\n]/g, '_')).join('')}\\n");
    for (i = 0; i < ${nS}L && !m.stop; i++) {
${inp.map(c => `        /* m.U.${el(id.get(c.idx), c.w.out[0], 0)} = ...;   ${cm(c.path)} girişini burada verin */`).join('\n')}${inp.length ? '\n' : ''}        ${nm}_step(&m);
        printf("%.17g${cols.map(() => ',%.17g').join('')}\\n", (double)m.t${cols.map(q => ', (double)' + q[0]).join('')});
    }
    return 0;
}
`;
    const cv = x => fl ? SIM.cFloat(x) : x, acc = [...outp].flatMap(c => Array.from({length: nm1(c)}, (_, i) => el(id.get(c.idx), nm1(c), i))), inAcc = inp.flatMap(c => Array.from({length: c.w.out[0]}, (_, i) => [el(id.get(c.idx), c.w.out[0], i), TN['U.' + id.get(c.idx)] || real]));
    return {name: nm, head, acc, inAcc, real, typed: Object.keys(TN).length, files: {[nm + '.h']: cv(H), [nm + '.c']: cv(C), 'main.c': main}, solver, inputs: inp.map(c => ({n: id.get(c.idx), w: c.w.out[0]})), outputs: cols.map(q => q[1])};
  }
  Object.assign(SIM, {toC, ident});
})();
