/* ---------- Model: izlenen sinyaller ve adım adım çalıştırma ---------- */
(() => {
  // izlenen sinyaller: çizgiden seçilen, hiçbir grafiğe bağlı olmayan sinyaller de kaydedilir. L: [{b, port, name}]
  SIM.addProbes = (cc, J, L) => { for (const q of L || []) { const r = cc.sigOf(q); if (!r || r.k < 0) continue; J.logs.push({b: 'p' + q.b + ':' + q.port, blk: q.name, type: 'Probe', port: 0, name: q.name, off: r.c.bo[r.k], w: Math.min(r.c.w.out[r.k], 64), sh: null, names: null}); } return J; };
  /* Adım adım: çözücünün kendisi, her ana adımda duran biçimiyle çalışır (aynı kod, aynı sonuç) */
  let gen = null; const genOf = () => { if (gen) return gen; let s = SIM.run.toString(); const rep = (a, b) => { if (s.split(a).length !== 2) throw new Error('adım adım çalıştırma kurulamadı'); s = s.replace(a, () => b); }; rep('function run(', 'function* run('); rep('log(t); if (m.stop()) break;', 'log(t); yield t; if (m.stop()) break;'); rep('log(t); tEnd = t; if (m.stop()', 'log(t); tEnd = t; yield t; if (m.stop()'); return gen = new Function('return ' + s)(); };
  SIM.Stepper = class {
    constructor(R) { this.R = R; this.start(); }
    start() { const cc = this.cc = this.R.compile([], {}); this.J = SIM.addProbes(cc, SIM.toJS(cc), this.R.model.probes); this.d = {}; this.it = genOf()(this.J, {dbg: this.d}); this.n = 0; this.t = cc.t0; this.done = false; this.res = null; }
    // çizgi kaynaklarının bellek yerleri: 'blok:kapı' → [yer, genişlik]
    map() { const o = {}, go = m => { for (const l of m.lines) { const k = l.s[0] + ':' + l.s[1]; if (k in o) continue; try { const r = this.cc.sigOf({b: l.s[0], port: l.s[1]}); if (r && r.k >= 0) o[k] = [r.c.bo[r.k], r.c.w.out[r.k]]; } catch (_) {} } for (const b of m.blocks) if (b.sub) go(b.sub); }; go(this.R.model); return o; }
    charts() { return this.cc.F.filter(c => c.chart && c.fn.slot).map(c => ({b: c.b.id, L: c.chart.active.map(q => [q.id, c.do + c.fn.slot(q.v), q.k])})); }
    next() { const q = this.it.next(); if (q.done) { this.done = true; this.res = q.value; return false; } this.t = q.value; this.n++; return true; }
    // n: yapılacak adım; until: zaman; conds: [{off, op, v}] kesme noktaları; ms: süre dilimi. Dönen: 'n' | 't' | 'c<k>' | 'end' | 'slice'
    go(o) { const T0 = Date.now(), B = () => this.d.m.B, C = o.conds || []; if (!o.st) o.st = {left: o.n || Infinity, pv: C.map(c => this.d.m ? B()[c.off] : NaN)}; const st = o.st; for (let k = 0; ; k++) { if (!this.next()) return 'end'; st.left--; let h = -1; C.forEach((c, i) => { const v = B()[c.off], p = st.pv[i], f = x => c.op === '>' ? x > c.v : c.op === '<' ? x < c.v : c.op === '==' ? x === c.v : false; if (h < 0 && (c.op === 'chg' ? p === p && v !== p : f(v) && !f(p))) h = i; st.pv[i] = v; }); if (h >= 0) return 'c' + h; if (o.until != null && this.t >= o.until - this.J.teps) return 't'; if (st.left <= 0) return 'n'; if ((k & 63) === 63 && Date.now() - T0 > (o.ms || 1e9)) return 'slice'; } }
    back(n) { const k = Math.max(1, this.n - (n || 1)); this.start(); while (this.n < k && this.next()); }
    state(wantOut) { const m = this.d.m; return {n: this.n, t: this.t, t0: this.cc.t0, t1: this.cc.t1, done: this.done, B: Float64Array.from(m.B), act: this.charts().map(c => ({b: c.b, on: c.L.filter(q => m.D[q[1]] === q[2]).map(q => q[0])})), out: wantOut ? {t: this.d.time(), out: this.d.outs()} : null}; }
  };
})();
