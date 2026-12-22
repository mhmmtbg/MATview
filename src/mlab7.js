/* ===== MATLAB yorumlayıcısı — 7: sınıflar (classdef), string dizileri, N boyutlu indirgeme / birleştirme, arguments blokları,
   MException / inputParser / dictionary / onCleanup / olaylar =====
   Nesne değeri: {uo: true, obj: sınıfAdı, cls, p: özellikler, r: 1, c: 1}; nesne dizisi: {uo, obj, cls, arr: true, r, c, v: [nesne]}.
   String dizisi: {obj: 'string', arr: true, r, c, v: [JS metni | null (missing)]}; TEK string eskisi gibi M (t = 'c', s = true). */
(function (ML) {
  'use strict';
  const B = ML.builtins, {M, MLError, num, zeros, rowv, colv, str, bool, empty, cell, isCell, isSA, isFH, E, toStr, classOf, sizeOf, clone, isTrue, COLON} = ML;
  const S = v => { if (v && v.obj === 'string' && v.v.length === 1) return v.v[0] == null ? '' : v.v[0]; return toStr(v); };
  const isTxt = v => v instanceof M && v.t === 'c', structOf = o => ({sa: true, r: 1, c: 1, v: [Object.assign(Object.create(null), o)]}), cellRow = v => ({cell: true, r: 1, c: v.length, v}), cellCol = v => ({cell: true, r: v.length, c: 1, v});
  const isStrArr = v => !!v && v.obj === 'string', isStrAny = v => isStrArr(v) || (v instanceof M && !!v.s);

  /* ================= diziler: konum matrisi üzerinden genel indeksleme ================= */
  const posM = a => { const m = zeros(a.r, a.c); for (let i = 0; i < m.re.length; i++) m.re[i] = i + 1; return m; };
  const tagS = s => { const o = str(s); o.s = true; return o; };
  const mkStr = (r, c, v) => r === 1 && c === 1 && v[0] != null ? tagS(v[0]) : {obj: 'string', arr: true, r, c, v};
  const mkObj = (cls, r, c, v) => r === 1 && c === 1 ? v[0] : {uo: true, obj: cls.name, cls, arr: true, r, c, v};
  const mkLike = (a, r, c, v) => isStrArr(a) ? mkStr(r, c, v) : mkObj(a.cls, r, c, v);
  const asArr = v => v instanceof M && v.t === 'c' && v.s ? {obj: 'string', arr: true, r: 1, c: 1, v: [toStr(v)]} : v && v.uo && !v.arr ? {uo: true, obj: v.obj, cls: v.cls, arr: true, r: 1, c: 1, v: [v]} : v;
  const viaPos = (a, f) => { a = asArr(a); const m = f(posM(a)); return mkLike(a, m.r, m.c, Array.from(m.re, k => a.v[k - 1])); };
  ML.arrSub = (a, ix, r, c) => mkLike(a, r, c, ix.map(i => a.v[i]));
  ML.arrEl = (a, x) => isStrArr(a) ? (x == null ? mkStr(1, 1, [null]) : tagS(x)) : x;
  const elems = a => { a = asArr(a); return a.v.map(x => ML.arrEl(a, x)); };

  /* ================= string dizileri ================= */
  const numTxt = (x, t) => t === 'l' ? (x ? 'true' : 'false') : x !== x ? null : !Number.isFinite(x) ? (x > 0 ? 'Inf' : '-Inf') : Number.isInteger(x) ? ML.intStr(x, t) : ML.fmtG(x, Math.max(5, Math.floor(Math.log10(Math.abs(x))) + 5));
  const cplxTxt = (m, i) => numTxt(m.re[i], m.t) + (m.im[i] < 0 ? '-' : '+') + numTxt(Math.abs(m.im[i]), m.t) + 'i';
  const origString = B.string;
  function toStrArr(v) {
    if (v === undefined) return {obj: 'string', arr: true, r: 1, c: 1, v: ['']};
    if (isStrArr(v)) return v; if (v instanceof M && v.s) return asArr(v);
    if (isCell(v)) return {obj: 'string', arr: true, r: v.r, c: v.c, v: v.v.map(e => { const q = toStrArr(e); if (q.v.length > 1) E('MATLAB:string:cellToString', 'string: hücre elemanları tek metin / sayı olmalı.'); return q.v.length ? q.v[0] : ''; })};
    if (v instanceof M) { if (v.t === 'c') return {obj: 'string', arr: true, r: Math.max(1, v.r), c: 1, v: v.r <= 1 ? [toStr(v)] : Array.from({length: v.r}, (_, i) => ML.rowStr(v, i))}; return {obj: 'string', arr: true, r: v.r, c: v.c, v: Array.from(v.re, (x, i) => v.im ? cplxTxt(v, i) : numTxt(x, v.t))}; }
    if (v && v.uo) return {obj: 'string', arr: true, r: v.r, c: v.c, v: (v.arr ? v.v : [v]).map(o => enumName(o))};
    if (isFH(v)) return {obj: 'string', arr: true, r: 1, c: 1, v: [ML.fhText(v)]};
    if (v && v.obj) { const q = origString.call(this, [v]); return isCell(q) ? toStrArr(q) : asArr(q); }
    E('MATLAB:string:conversion', `string: ${classOf(v)} dönüştürülemez.`);
  }
  const nS = a => mkStr(a.r, a.c, a.v);
  B.string = a => nS(toStrArr(a[0]));
  B.strings = a => { const d = !a.length ? [1, 1] : a.length === 1 ? (a[0].re.length === 1 ? [a[0].re[0], a[0].re[0]] : Array.from(a[0].re)) : [a[0].re[0], a[1].re[0]]; return mkStr(d[0], d[1], new Array(d[0] * d[1]).fill('')); };
  B.missing = () => mkStr(1, 1, [null]);
  B.isstring = a => bool(isStrAny(a[0])); B.isStringScalar = a => bool(isStrAny(a[0]) && asArr(a[0]).v.length === 1);
  B.ismissing = a => { const v = a[0]; if (isStrAny(v)) { const q = asArr(v), o = zeros(q.r, q.c, 'l'); q.v.forEach((x, i) => { o.re[i] = x == null ? 1 : 0; }); return o; } if (isCell(v)) { const o = zeros(v.r, v.c, 'l'); v.v.forEach((x, i) => { o.re[i] = isTxt(x) && !x.re.length ? 1 : 0; }); return o; } if (isTxt(v)) { const o = zeros(v.r, v.c, 'l'); v.re.forEach((x, i) => { o.re[i] = x === 32 ? 1 : 0; }); return o; } if (v && v.obj === 'table') { const o = zeros(v.r, v.c, 'l'); v.vars.forEach((q, j) => { const m = B.ismissing([q]); for (let i = 0; i < v.r; i++) o.re[i + j * v.r] = m.re[i]; }); return o; } return B.isnan(a); };
  // MATLAB yayınlama kurallarıyla iki string dizisi üzerinde eleman-eleman işlem
  function strZip(a, b, f) {
    const R = a.r === b.r ? a.r : a.r === 1 ? b.r : b.r === 1 ? a.r : -1, C = a.c === b.c ? a.c : a.c === 1 ? b.c : b.c === 1 ? a.c : -1;
    if (R < 0 || C < 0) E('MATLAB:dimagree', `String dizisi boyutları uyuşmuyor (${a.r}×${a.c} ile ${b.r}×${b.c}).`);
    const o = new Array(R * C); for (let j = 0; j < C; j++) for (let i = 0; i < R; i++) o[i + j * R] = f(a.v[(a.r === 1 ? 0 : i) + (a.c === 1 ? 0 : j) * a.r], b.v[(b.r === 1 ? 0 : i) + (b.c === 1 ? 0 : j) * b.r]);
    return {r: R, c: C, v: o};
  }
  const CMPF = {'==': (x, y) => x === y, '~=': (x, y) => x !== y, '<': (x, y) => x < y, '<=': (x, y) => x <= y, '>': (x, y) => x > y, '>=': (x, y) => x >= y};
  const binop6 = ML.binop;
  ML.binop = function (op, a, b, line) {
    if (isStrAny(a) || isStrAny(b)) {
      const other = isStrAny(a) ? b : a;
      if (other && other.obj && !isStrArr(other) && !other.uo) return binop6(op, a, b, line);   // datetime ile metin karşılaştırması
      if (op === '+' || op in CMPF) {
        const r = strZip(toStrArr(a), toStrArr(b), op === '+' ? (x, y) => x == null || y == null ? null : x + y : (x, y) => (x == null || y == null) ? (op === '~=' ? 1 : 0) : CMPF[op](x, y) ? 1 : 0);
        return op === '+' ? mkStr(r.r, r.c, r.v) : new M(r.r, r.c, Float64Array.from(r.v), null, 'l');
      }
      E('MATLAB:undefinedFunction', `'${op}' işleci string için tanımlı değil.`);
    }
    return binop6(op, a, b, line);
  };
  for (const [nm, op] of [['plus', '+'], ['eq', '=='], ['ne', '~='], ['lt', '<'], ['le', '<='], ['gt', '>'], ['ge', '>=']]) B[nm] = a => ML.binop(op, a[0], a[1]);
  ML.strBrace = (it, base, idx) => { const q = asArr(base); if (!isStrArr(q)) E('MATLAB:cellRefFromNonCell', `'{}' ile indisleme ${base.obj} için kullanılamaz.`); const m = ML.readM(posM(q), idx); return Array.from(m.re, k => str(q.v[k - 1] == null ? '' : q.v[k - 1])); };

  /* ---- yerleşik işlevlerin string dizisi desteği: eleman-eleman / konum / hücre üzerinden ---- */
  const STR_EL = new Set(['upper', 'lower', 'strtrim', 'strip', 'strrep', 'replace', 'regexprep', 'reverse', 'deblank', 'pad', 'insertBefore', 'insertAfter', 'erase', 'eraseBetween', 'extractBefore', 'extractAfter', 'str2double', 'strlength', 'startsWith', 'endsWith', 'contains', 'count', 'strncmp', 'strncmpi', 'strcmp', 'strcmpi', 'matches', 'replaceBetween', 'compose_']);
  const STR_POS = new Set(['reshape', 'repmat', 'fliplr', 'flipud', 'flip', 'transpose', 'ctranspose', 'circshift', 'rot90', 'squeeze', 'triu', 'tril', 'diag_', 'head', 'tail', 'colon_']);
  const STR_RAW = new Set(['size', 'numel', 'length', 'isempty', 'ndims', 'class', 'isa', 'isstring', 'isStringScalar', 'iscell', 'ischar', 'isstruct', 'isnumeric', 'islogical', 'isreal', 'isfloat', 'isinteger', 'isvector', 'isscalar', 'isrow', 'iscolumn', 'ismatrix', 'disp', 'display', 'struct', 'setfield', 'deal', 'feval', 'arrayfun', 'cellfun', 'isobject', 'ismissing', 'fprintf', 'sprintf', 'compose', 'string', 'strings', 'char', 'cellstr', 'double', 'horzcat', 'vertcat', 'cat', 'isequal', 'assignin', 'assert', 'num2cell', 'convertStringsToChars', 'convertStringsToCell', 'eq', 'ne', 'plus', 'lt', 'gt', 'le', 'ge', 'dictionary', 'table', 'mat2str', 'join', 'strjoin', 'split', 'strsplit', 'splitlines', 'mustBeMember', 'mustBeText', 'mustBeNonempty', 'nnz_', 'writematrix', 'writelines', 'jsonencode', 'categorical', 'validatestring', 'fillmissing', 'rmmissing', 'cell2struct', 'fieldnames', 'isequaln', 'save', 'cellfun_']);
  const cellOfStr = q => ({cell: true, r: q.r, c: q.c, v: q.v.map(x => str(x == null ? '' : x))});
  ML.strCompat = function (it, name, bf, args, no, sc, stmt) {
    if (STR_RAW.has(name)) return null;
    const call = a => { const r = bf.call(it, a, no, sc, stmt); return r === undefined ? [] : Array.isArray(r) ? r : [r]; };
    if (STR_POS.has(name) && isStrArr(args[0])) return [viaPos(args[0], m => call([m, ...args.slice(1)])[0])];
    const conv = args.map(x => isStrArr(x) ? cellOfStr(x) : x);
    if (STR_EL.has(name) && isStrArr(args[0])) {
      const q = args[0], rest = conv.slice(1), rs = q.v.map(x => x == null ? (name === 'str2double' ? num(NaN) : name === 'strlength' ? num(NaN) : null) : call([tagS(x), ...rest])[0]);
      if (rs.every(x => x === null || isTxt(x))) return [mkStr(q.r, q.c, rs.map(x => x === null ? null : toStr(x)))];
      const o = zeros(q.r, q.c); rs.forEach((x, i) => { o.re[i] = x === null ? 0 : x.re[0]; if (x) o.t = x.t; }); return [o];
    }
    const out = call(conv); if (!isStrArr(args[0]) && !(args[0] instanceof M && args[0].s)) return out;
    return out.map(x => isCell(x) && x.v.length && x.v.every(isTxt) ? nS(toStrArr(x)) : x);
  };
  const el1 = (v, f) => isCell(v) ? {cell: true, r: v.r, c: v.c, v: v.v.map(x => str(f(S(x))))} : isTxt(v) && v.r > 1 ? str(f(S(v))) : v.s ? tagS(f(S(v))) : str(f(S(v)));
  const pats = v => (isCell(v) ? v.v.map(S) : isStrArr(v) ? v.v : [S(v)]);
  B.reverse = a => el1(a[0], s => [...s].reverse().join('')); B.deblank = a => el1(a[0], s => s.replace(/[\s\0]+$/, ''));
  B.replace = a => { const o = pats(a[1]), n = pats(a[2]); return el1(a[0], s => { let r = '', i = 0; while (i < s.length) { let hit = -1; for (let k = 0; k < o.length; k++) if (o[k] && s.startsWith(o[k], i) && (hit < 0 || o[k].length > o[hit].length)) hit = k; if (hit < 0) r += s[i++]; else { r += n[n.length === 1 ? 0 : hit]; i += o[hit].length; } } return r; }); };
  B.erase = a => B.replace([a[0], a[1], str('')]);
  B.insertBefore = a => el1(a[0], s => { if (!isTxt(a[1])) { const p = a[1].re[0] - 1; return s.slice(0, p) + S(a[2]) + s.slice(p); } const q = S(a[1]); return s.split(q).join(S(a[2]) + q); });
  B.insertAfter = a => el1(a[0], s => { if (!isTxt(a[1])) { const p = a[1].re[0]; return s.slice(0, p) + S(a[2]) + s.slice(p); } const q = S(a[1]); return s.split(q).join(q + S(a[2])); });
  B.eraseBetween = a => el1(a[0], s => { if (!isTxt(a[1])) return s.slice(0, a[1].re[0] - 1) + s.slice(a[2].re[0]); const p = S(a[1]), q = S(a[2]); let r = '', i = 0; for (;;) { const k = s.indexOf(p, i), e = k < 0 ? -1 : s.indexOf(q, k + p.length); if (e < 0) return r + s.slice(i); r += s.slice(i, k + p.length) + q; i = e + q.length; } });
  B.pad = a => { const q = toStrArr(a[0]); let n = Math.max(0, ...q.v.map(x => (x || '').length)), side = 'right', ch = ' ', i = 1; if (a[1] && !isTxt(a[1])) { n = a[1].re[0]; i = 2; } for (; i < a.length; i++) { const t = S(a[i]); if (/^(left|right|both)$/.test(t)) side = t; else ch = t; } const f = s => { const k = n - s.length; if (k <= 0) return s; if (side === 'left') return ch.repeat(k) + s; if (side === 'both') { const l = Math.floor(k / 2); return ch.repeat(l) + s + ch.repeat(k - l); } return s + ch.repeat(k); }; return isCell(a[0]) ? el1(a[0], f) : isTxt(a[0]) && !a[0].s ? str(f(S(a[0]))) : mkStr(q.r, q.c, q.v.map(x => x == null ? null : f(x))); };
  STR_RAW.add('pad'); STR_EL.delete('pad');
  B.count = a => { const ps = pats(a[1]), f = s => ps.reduce((n, p) => n + (p ? s.split(p).length - 1 : 0), 0); if (isCell(a[0])) { const o = zeros(a[0].r, a[0].c); a[0].v.forEach((x, i) => { o.re[i] = f(S(x)); }); return o; } return num(f(S(a[0]))); };
  B.matches = a => { const ps = pats(a[1]), ic = a.length > 3 && isTrue(a[3]), lc = s => ic ? s.toLowerCase() : s, set = new Set(ps.map(lc)); if (isCell(a[0])) { const o = zeros(a[0].r, a[0].c, 'l'); a[0].v.forEach((x, i) => { o.re[i] = set.has(lc(S(x))) ? 1 : 0; }); return o; } return bool(set.has(lc(S(a[0])))); };
  B.splitlines = a => { const q = toStrArr(a[0]), p = q.v.flatMap(s => s.split(/\r\n|\n|\r/)); return isStrAny(a[0]) ? mkStr(p.length, 1, p) : cellCol(p.map(str)); };
  B.join = a => { if (a[0] && a[0].obj === 'table') return (B.tablejoin_ || E('MATLAB:join', 'join: tablo birleştirme için innerjoin / outerjoin kullanın.')).call(this, a); const q = toStrArr(a[0]), d = a[1] && isTxt(a[1]) ? S(a[1]) : ' ', dm = a.length > 1 && !isTxt(a[a.length - 1]) ? a[a.length - 1].re[0] : q.c > 1 ? 2 : 1, o = []; if (dm === 2) { for (let i = 0; i < q.r; i++) o.push(Array.from({length: q.c}, (_, j) => q.v[i + j * q.r]).join(d)); return isCell(a[0]) ? (o.length === 1 ? cellCol([str(o[0])]) : cellCol(o.map(str))) : mkStr(o.length, 1, o); } for (let j = 0; j < q.c; j++) o.push(q.v.slice(j * q.r, (j + 1) * q.r).join(d)); return isCell(a[0]) ? cellRow(o.map(str)) : mkStr(1, o.length, o); };
  const strjoin0 = B.strjoin; B.strjoin = function (a, no) { if (isStrAny(a[0])) { const d = a[1] ? ML.escapes(S(a[1])) : ' '; return tagS(asArr(a[0]).v.join(d)); } return strjoin0.call(this, a, no); };
  B.split = a => { const q = toStrArr(a[0]), d = a[1] ? pats(a[1]) : null, re = d ? new RegExp(d.slice().sort((x, y) => y.length - x.length).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')) : /\s+/; const ps = q.v.map(s => s.split(re)), n = ps[0].length; if (ps.some(p => p.length !== n)) E('MATLAB:split', 'split: her metin aynı sayıda parçaya ayrılmalı.'); const o = ps.length === 1 ? {r: n, c: 1, v: ps[0]} : {r: ps.length, c: n, v: Array.from({length: n * ps.length}, (_, k) => ps[k % ps.length][Math.floor(k / ps.length)])}; return isTxt(a[0]) && !a[0].s ? {cell: true, r: o.r, c: o.c, v: o.v.map(str)} : mkStr(o.r, o.c, o.v); };
  const strsplit0 = B.strsplit; B.strsplit = function (a, no) { const r = strsplit0.call(this, a, no); return isStrAny(a[0]) ? (Array.isArray(r) ? [nS(toStrArr(r[0])), ...r.slice(1)] : nS(toStrArr(r))) : r; };
  const cellstr0 = B.cellstr; B.cellstr = function (a, no) { return isStrAny(a[0]) ? cellOfStr(asArr(a[0])) : cellstr0.call(this, a, no); };
  const char7 = B.char; B.char = function (a, no) { if (a.some(x => isStrAny(x) || (x && x.uo))) { const all = a.flatMap(x => isStrAny(x) || (x && x.uo) ? toStrArr(x).v.map(y => str(y == null ? '' : y)) : isCell(x) ? x.v : [x]); return all.length === 1 ? str(S(all[0])) : char7.call(this, [cellCol(all)], no); } return char7.call(this, a, no); };
  const double0 = B.double; B.double = function (a, no) { const v = a[0]; if (isStrAny(v)) { const q = asArr(v), o = zeros(q.r, q.c); q.v.forEach((x, i) => { const y = B.str2double([str(x == null ? '' : x)]); o.re[i] = y.re[0]; }); return o; } if (v && v.uo) return uoNum(v); return double0.call(this, a, no); };
  B.convertStringsToChars = (a, no) => a.slice(0, Math.max(1, no)).map(v => v instanceof M && v.s ? str(toStr(v)) : isStrArr(v) ? cellOfStr(v) : v); B.convertCharsToStrings = (a, no) => a.slice(0, Math.max(1, no)).map(v => isTxt(v) || isCell(v) ? nS(toStrArr(v)) : v);
  B.compose = a => { const F = toStrArr(a[0]), args = a.slice(1); if (!args.length) { const r = F.v.map(ML.escapes); return isStrAny(a[0]) ? mkStr(F.r, F.c, r) : {cell: true, r: F.r, c: F.c, v: r.map(str)}; } const R = Math.max(...args.map(x => x.r)), o = []; for (let i = 0; i < R; i++) o.push(ML.sprintfImpl(F.v[F.v.length === R ? i : 0], args.map(x => { const k = x.r === 1 ? 0 : i; return isCell(x) ? ({cell: true, r: 1, c: x.c, v: Array.from({length: x.c}, (_, j) => x.v[k + j * x.r])}) : isStrArr(x) ? {obj: 'string', arr: true, r: 1, c: x.c, v: Array.from({length: x.c}, (_, j) => x.v[k + j * x.r])} : isTxt(x) ? x : ML.readM(x, [num(k + 1), COLON]); }))); return isStrAny(a[0]) ? mkStr(R, 1, o) : cellCol(o.map(str)); };
  const strText = q => { const c = q.v.map(x => x == null ? '<missing>' : '"' + x + '"'); let s = ''; const w = []; for (let j = 0; j < q.c; j++) w.push(Math.max(0, ...c.slice(j * q.r, (j + 1) * q.r).map(x => x.length))); for (let i = 0; i < q.r; i++) { let l = ''; for (let j = 0; j < q.c; j++) l += '    ' + c[i + j * q.r].padEnd(w[j]); s += l.replace(/\s+$/, '') + '\n'; } return s; };
  const objText6 = ML.objText, objSum6 = ML.objSummary;
  ML.objText = v => isStrArr(v) ? (v.v.length ? `  ${v.r}×${v.c} string array\n\n` + strText(v) : `  ${v.r}×${v.c} empty string array\n`) : v.uo ? uoText(null, v) : objText6(v);
  ML.objSummary = v => isStrArr(v) ? (v.v.length === 1 ? '<missing>' : v.v.length <= 6 ? '[' + v.v.map(x => x == null ? '<missing>' : '"' + x + '"').join(' ') + ']' : `[${v.r}×${v.c} string]`) : v.uo ? (v.arr ? `[${v.r}×${v.c} ${v.obj}]` : v.enumName ? v.enumName : `[1×1 ${v.obj}]`) : objSum6(v);
  const disp6 = B.disp; B.disp = function (a, no, sc) { const v = a[0]; if (isStrArr(v)) { this.out(v.v.length ? strText(v) : ''); return; } if (v && v.uo) { uoDisp(this, v); return; } return disp6.call(this, a, no, sc); };
  B.display = function (a) { const n = this.callNode && this.callNode.args && this.callNode.args[0]; this.display(n && n.t === 'id' ? n.n : 'ans', a[0]); };

  /* ================= N boyutlu indirgeme ve birleştirme ================= */
  const DIMPOS = {sum: 1, prod: 1, mean: 1, median: 1, mode: 1, any: 1, all: 1, cumsum: 1, cumprod: 1, sort: 1, range: 1, rms: 1, max: 2, min: 2, std: 2, var: 2, diff: 2, cummax: 1, cummin: 1, fft: 2, ifft: 2, flip: 1, vecnorm: 2, bounds: 1, movmean: 2, movsum: 2, movmax: 2, movmin: 2, movmedian: 2, movstd: 3, normalize: 1, trapz_: 2, cumtrapz_: 2, circshift: 2};
  const perm = (x, p) => B.permute([x, rowv(p.map(k => k + 1))]);
  for (const nm of Object.keys(DIMPOS)) {
    const orig = B[nm]; if (!orig) continue; const dp = DIMPOS[nm];
    B[nm] = function (a, no, sc, stmt) {
      const x = a[0]; if (!(x instanceof M)) return orig.call(this, a, no, sc, stmt);
      const ai = a.findIndex((v, i) => i > 0 && isTxt(v) && S(v) === 'all'); let dimArg = a[dp];
      if (ai > 0) { a = a.filter((_, i) => i !== ai); a[0] = colFlat(x); if (a[dp] !== undefined && !isTxt(a[dp])) a.splice(dp, 1); return orig.call(this, a, no, sc, stmt); }
      if ((nm === 'max' || nm === 'min') && a.length > 1 && a[1] instanceof M && a[1].re.length && !isTxt(a[1])) return x.nd || a[1].nd ? ndPair(this, orig, a, no) : orig.call(this, a, no, sc, stmt);
      if (dimArg instanceof M && !isTxt(dimArg) && dimArg.re.length > 1) { let r = x; const pre = a.slice(1, dp), post = a.slice(dp + 1); for (const d of dimArg.re) { r = B[nm].call(this, [r, ...pre, num(d), ...post], 1); if (Array.isArray(r)) r = r[0]; } return r; }
      const hasDim = dimArg instanceof M && !isTxt(dimArg) && dimArg.re.length === 1, D = sizeOf(x);
      if (!x.nd && !(hasDim && dimArg.re[0] > 2)) return orig.call(this, a, no, sc, stmt);
      let d = hasDim ? dimArg.re[0] - 1 : D.findIndex(v => v !== 1); if (d < 0) d = 0; while (D.length <= d) D.push(1);
      const p = [d, ...D.map((_, i) => i).filter(i => i !== d)], inv = p.map((_, i) => p.indexOf(i)), px = d === 0 ? x : perm(x, p), rest = p.slice(1).map(i => D[i]);
      const flat = new M(D[d], rest.reduce((q, v) => q * v, 1), px.re.slice(), px.im ? px.im.slice() : null, x.t), args = [flat, ...a.slice(1)]; while (args.length < dp) args.push(empty()); args[dp] = num(1);
      const r = orig.call(this, args, no, sc, stmt), fix = m => { if (!(m instanceof M) || m.c !== flat.c) return m; const q = ML.setDims(new M(1, 1, m.re, m.im, m.t), [m.r, ...rest]); return d === 0 ? q : perm(q, inv); };
      return Array.isArray(r) ? r.map(fix) : fix(r);
    };
  }
  const colFlat = x => new M(x.re.length, 1, x.re.slice(), x.im ? x.im.slice() : null, x.t);
  function ndPair(it, orig, a, no) { let x = a[0], y = a[1]; const dx = sizeOf(x), dy = sizeOf(y), n = Math.max(dx.length, dy.length); while (dx.length < n) dx.push(1); while (dy.length < n) dy.push(1); const D = dx.map((v, i) => Math.max(v, dy[i])); if (x.re.length > 1) x = ML.ndExpand(x, D); if (y.re.length > 1) y = ML.ndExpand(y, D); const f = m => m.re.length === 1 ? m : colFlat(m); let r = orig.call(it, [f(x), f(y), ...a.slice(2)], no); r = Array.isArray(r) ? r[0] : r; return ML.setDims(new M(1, 1, r.re, null, r.t), D); }
  function ndCat(dim, items) {
    items = items.filter(x => !(x.re.length === 0 && !x.nd)); if (!items.length) return empty(); if (items.length === 1) return items[0];
    const n = Math.max(dim, ...items.map(x => sizeOf(x).length)), ds = items.map(x => { const d = sizeOf(x); while (d.length < n) d.push(1); return d; }), D = ds[0].slice();
    ds.forEach(d => d.forEach((v, k) => { if (k !== dim - 1 && v !== D[k]) E('MATLAB:catenate:dimensionMismatch', 'Birleştirilen dizilerin boyutları uyuşmuyor.'); })); D[dim - 1] = ds.reduce((s, d) => s + d[dim - 1], 0);
    const lo = D.slice(0, dim - 1).reduce((p, v) => p * v, 1), hi = D.slice(dim).reduce((p, v) => p * v, 1), tot = D.reduce((p, v) => p * v, 1), re = new Float64Array(tot), anyI = items.some(x => x.im), im = anyI ? new Float64Array(tot) : null; let o = 0, t = items[0].t; for (const x of items) t = ML.catClass(t, x.t);
    for (let h = 0; h < hi; h++) items.forEach((x, k) => { const q = lo * ds[k][dim - 1]; re.set(x.re.subarray(h * q, (h + 1) * q), o); if (im && x.im) im.set(x.im.subarray(h * q, (h + 1) * q), o); o += q; });
    const r = ML.setDims(new M(1, 1, re, im, t), D); return ML.isInt(t) || t === 's' ? ML.fin(r, t) : r;
  }
  const hcat2 = ML.hcat, vcat2 = ML.vcat;
  ML.hcat = items => items.length > 1 && items.some(x => x instanceof M && x.nd) ? ndCat(2, items) : hcat2(items); ML.vcat = items => items.length > 1 && items.some(x => x instanceof M && x.nd) ? ndCat(1, items) : vcat2(items);
  B.horzcat = a => ML.hcat(a); B.vertcat = a => ML.vcat(a);
  B.cat = a => { const d = a[0].re[0], r = a.slice(1); if (d === 1) return ML.vcat(r); if (d === 2) return ML.hcat(r); if (r.every(x => x instanceof M)) return ndCat(d, r); E('MATLAB:cat', 'cat: 3 ve üstü boyutta yalnız sayısal / karakter diziler birleştirilebilir.'); };
  // string / nesne birleştirme ([a b; c]); sayısal ve karakterlerde null döner (eski yol)
  ML.objCat = function (items, horz) {
    if (items.some(isCell) || items.some(x => x && x.obj && !x.uo && !isStrArr(x))) return null;
    let A; if (items.some(x => x && x.uo)) { const use = items.filter(x => !(x instanceof M && !x.re.length)); if (use.some(x => !x.uo)) E('MATLAB:concatenation', 'Nesne ile başka tür birleştirilemez.'); A = use.map(asArr).filter(x => x.v.length); }
    else A = items.filter(x => !(x instanceof M && !x.s && !x.re.length && x.t !== 'c')).map(toStrArr).filter(x => x.v.length);
    if (!A.length) return asArr(items[0]); const P = A.map((x, k) => { const m = posM(x); m.re.forEach((_, i) => { m.re[i] = k * 1e7 + i; }); return m; }), m = (horz ? hcat2 : vcat2)(P), v = Array.from(m.re, q => A[Math.floor(q / 1e7)].v[q % 1e7]);
    return mkLike(A[0], m.r, m.c, v);
  };
  const buildMatrix6 = ML.Interp.prototype.buildMatrix;
  ML.Interp.prototype.buildMatrix = function (node, sc) {
    const rows = node.rows; if (!rows.length) return empty();
    const vals = rows.map(r => { const o = []; for (const e of r) { const vs = this.evalMulti(e, sc, 1); for (let i = 0; i < vs.length; i++) o.push(vs[i]); } return o; });
    if (vals.some(r => r.some(v => v && v.obj && !v.uo && v.obj !== 'string'))) { if (vals.some(r => r.some(v => v && v.obj === 'table'))) { const t = vals.map(r => r.length === 1 ? r[0] : ML.tblHcat(r)); return t.length === 1 ? t[0] : ML.tblVcat(t); } return buildMatrix6.call(this, {rows: vals.map(r => r.map(v => ({t: 'val', v})))}, sc); }
    if (vals.length === 1) { if (vals[0].length === 1) { const v = vals[0][0]; return v; } return ML.hcat(vals[0]); }
    return ML.vcat(vals.map(r => ML.hcat(r)));
  };

  /* ================= sınıflar ================= */
  const NATIVE = ML.nativeClasses = new Map(); let HID = 1;
  const NUMBASE = /^(double|single|logical|char|u?int(8|16|32|64))$/;
  ML.defineClass = function (it, ast, file, fileFns) {
    const c = {name: ast.name, attrs: ast.attrs, superNames: ast.supers, file, line: ast.line, own: new Map(), methods: new Map(), events: ast.events.slice(), enumAst: ast.enums, fileFns};
    if (file) { const m = /((?:\+\w+[\\/])+)[^\\/]*$/.exec(file); if (m) c.name = m[1].split(/[\\/]/).filter(Boolean).map(x => x.slice(1)).join('.') + '.' + ast.name; }
    for (const d of ast.props) c.own.set(d.name, {name: d.name, d, attrs: d.attrs, cls: c});
    for (const f of ast.methods) { if (f.sig && c.methods.has(f.name)) continue; f.cls = c; ML.prepFn(f, file, fileFns, null); c.methods.set(f.name, {name: f.name, fn: f, attrs: f.attrs, cls: c, abstract: !!f.attrs.abstract || f.sig && !!f.attrs.abstract, sig: f.sig}); }
    const old = it.classes.get(c.name); it.classes.set(c.name, c); for (const k of it.classes.values()) k.mro = null; if (old) c.prev = null;
    return c;
  };
  const findCls = (it, n) => it.classes.get(n) || NATIVE.get(n);
  function link(it, c) {
    if (c.mro) return c; if (c.linking) E('MATLAB:class:circular', c.name + ': dairesel kalıtım.'); c.linking = true;
    try {
      const mro = [c]; c.handle = !!c.handle0; c.supers = []; c.numBase = null;
      for (const sn of c.superNames || []) { if (NUMBASE.test(sn)) { c.numBase = sn; continue; } if (/^matlab\.(mixin\.(CustomDisplay|SetGet|SetGetExactNames|Heterogeneous|Scalar.*)|unittest\..*)$/.test(sn)) { if (/SetGet/.test(sn)) c.handle = true; continue; } const s = findCls(it, sn); if (!s) E('MATLAB:class:undefinedSuperclass', `'${c.name}' sınıfının üst sınıfı '${sn}' bulunamadı (${sn}.m dosyasını açın).`); link(it, s); c.supers.push(s); if (s.handle) c.handle = true; for (const k of s.mro) if (!mro.includes(k)) mro.push(k); }
      c.props = new Map(); for (const k of mro) for (const [n, p] of k.own || []) if (!c.props.has(n) || (c.props.get(n).attrs.abstract && !p.attrs.abstract)) c.props.set(n, p);
      c.allEvents = new Set(mro.flatMap(k => k.events || [])); c.mro = mro;
    } finally { c.linking = false; }
    return c;
  }
  const findM = (c, n) => { for (const k of c.mro) { const m = k.methods && k.methods.get(n); if (m && !(m.abstract && k !== c.mro[c.mro.length - 1] && c.mro.some(q => q.methods && q.methods.get(n) && !q.methods.get(n).abstract))) return m; } return null; };
  const curFn = sc => { const h = sc && (sc.home || sc); return h ? h.fn : null; };
  const inClass = (sc, cls) => { const f = curFn(sc); return !!(f && f.cls && (f.cls === cls || (f.cls.mro || []).includes(cls) || (cls.mro || []).includes(f.cls))); };
  const inFn = (sc, fn) => { for (let s = sc && (sc.home || sc); s; s = s.parent) if (s.fn === fn) return true; return false; };
  const accOf = (at, k) => { const v = at[k] !== undefined ? at[k] : at.access; return v === undefined || v === true ? 'public' : String(v).toLowerCase(); };
  const chkAcc = (sc, a, cls, what) => { if (a === 'private') { const f = curFn(sc); if (!(f && f.cls === cls)) E('MATLAB:class:' + (/yöntem/.test(what) ? 'MethodRestricted' : 'GetProhibited'), what + ' özel (private); yalnız sınıfın kendi yöntemlerinden erişilir.'); } else if (a !== 'public' && a !== 'immutable' && !inClass(sc, cls)) E('MATLAB:class:' + (/yöntem/.test(what) ? 'MethodRestricted' : 'GetProhibited'), what + ' korumalı (protected); yalnız sınıf ve alt sınıfların yöntemlerinden erişilir.'); };
  const defFor = (it, pd) => {
    const d = pd.d; if (!d) return empty();
    if (d.def) { if (pd.defVal === undefined) { const s = scopeOf(it, pd.cls); pd.defVal = it.eval(d.def, s); if (d.cls || d.dims || d.valid) pd.defVal = checkDecl(it, d, pd.defVal, null, `${pd.cls.name}.${pd.name}`); } const v = pd.defVal; if (v && typeof v === 'object') v._o = null; return v; }
    if (d.cls) { const dm = d.dims ? d.dims.map(x => x.t === 'num' ? x.v : 0) : [0, 0], n = dm.reduce((a, b) => a * b, 1); if (NUMBASE.test(d.cls)) { const m = zeros(dm[0], dm[1] === undefined ? dm[0] : dm[1]); return d.cls === 'double' ? m : B[d.cls].call(it, [m], 1); } if (d.cls === 'string') return mkStr(dm[0], dm[1], new Array(n).fill('')); if (d.cls === 'cell') return cell(dm[0], dm[1]); if (d.cls === 'struct') return n ? structOf({}) : {sa: true, r: 0, c: 0, v: []}; const c = findCls(it, d.cls); if (c && n === 1 && !c.native) return ML.construct(it, c, []); }
    return empty();
  };
  const scopeOf = (it, cls) => { const s = Object.create(Object.getPrototypeOf(it.base)); Object.assign(s, {vars: new Map(), id: -1 - (HID++), tok: new Map(), fn: {name: cls.name, cls, fileFns: cls.fileFns, nestedMap: null}, nargin: 0, nargout: 0, globals: null, parent: null, shared: null, home: null}); return s; };
  function blank(it, c) {
    const o = {uo: true, obj: c.name, cls: c, p: Object.create(null), r: 1, c: 1}; if (c.handle) { o.id = HID++; o.tok = -o.id; }
    for (const [n, pd] of c.props) if (!pd.attrs.constant && !pd.attrs.dependent) o.p[n] = pd.native ? pd.native() : defFor(it, pd);
    return o;
  }
  ML.construct = function (it, c, args) {
    link(it, c); if (c.construct) return c.construct.call(it, args, c);
    const ab = c.attrs && c.attrs.abstract ? c.name : [...new Set(c.mro.flatMap(k => [...(k.methods || new Map()).values()].filter(m => m.abstract).map(m => m.name)))].filter(n => { const m = findM(c, n); return !m || m.abstract; }).concat([...c.props.values()].filter(p => p.attrs.abstract).map(p => p.name));
    if (ab.length) E('MATLAB:class:abstract', `Soyut '${c.name}' sınıfından nesne oluşturulamaz` + (Array.isArray(ab) ? ` (tanımlanmamış: ${ab.join(', ')}).` : '.'));
    if (c.enumAst && c.enumAst.length) E('MATLAB:class:InvalidEnum', `'${c.name}' bir sıralama (enumeration) sınıfı; ${c.name}.Üye biçiminde kullanın.`);
    return initObj(it, c, blank(it, c), args);
  };
  const hasSuper = f => { if (f._sup === undefined) { const o = new Set(); (function w(n) { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { n.forEach(w); return; } if (n.t === 'super') o.add(n.cls); for (const k in n) if (typeof n[k] === 'object') w(n[k]); })(f.body); f._sup = o; } return f._sup; };
  function initObj(it, c, o, args) {
    const short = c.name.replace(/^.*\./, ''), m = c.methods && c.methods.get(short);
    if (!m) { if (c.numBase && args.length) { o.val = B[c.numBase].call(it, [args[0]], 1); if (Array.isArray(o.val)) o.val = o.val[0]; } else if (args.length && !c.supers.length) E('MATLAB:TooManyInputs', `'${c.name}' yapıcısı (constructor) giriş argümanı almaz.`); c.supers.forEach((s, i) => { o = initObj(it, s, o, i === 0 ? args : []); }); return o; }
    const f = m.fn, sup = hasSuper(f); if (!f.outs.length) E('MATLAB:class:ctorOutput', `'${c.name}' yapıcısı nesneyi çıktı olarak döndürmeli.`);
    for (const s of c.supers) if (!sup.has(s.name) && !s.native) o = initObj(it, s, o, []);
    const r = it.callUser(f, args, 1, null, {[f.outs[0]]: o}); if (!r[0] || !r[0].uo) E('MATLAB:class:ctorOutput', `'${c.name}' yapıcısı bir ${c.name} nesnesi döndürmeli.`); r[0]._o = undefined; return r[0];
  }
  const enumName = o => o.enumName || (o.cls && o.cls.native && o.cls.toText ? o.cls.toText(o) : E('MATLAB:string:conversion', `${o.obj} metne dönüştürülemez.`));
  const uoNum = o => { const a = o.arr ? o.v : [o], r = zeros(o.r, o.c); a.forEach((x, i) => { if (x.val === undefined) E('MATLAB:undefinedFunction', `${o.obj} sayıya dönüştürülemez.`); r.re[i] = x.val.re[0]; }); return r; };
  function enumVals(it, c) { link(it, c); if (!c.enumMap) { c.enumMap = new Map(); const sc = scopeOf(it, c), ea = c.enumAst, sv = c.enumAst; for (const e of ea) { const args = it.evalArgs(e.args, sc); let o = blank(it, c); c.enumAst = null; try { o = initObj(it, c, o, args); } finally { c.enumAst = sv; } o.enumName = e.name; c.enumMap.set(e.name, o); } } return c.enumMap; }
  const constVal = (it, pd) => { if (pd.cVal === undefined) pd.cVal = defFor(it, pd); return pd.cVal; };
  function invoke(it, m, args, nargout, sc) {
    chkAcc(sc, accOf(m.attrs || {}, 'access'), m.cls, `'${m.name}' yöntemi`); if (m.abstract) E('MATLAB:class:abstract', `'${m.name}' soyut (abstract) bir yöntem; alt sınıfta tanımlanmalı.`);
    if (m.native) { const r = m.native.call(it, args, nargout, sc); return r === undefined ? [] : Array.isArray(r) ? r : [r]; }
    return it.callUser(m.fn, args, nargout);
  }
  const alive = o => { if (o.deleted) E('MATLAB:class:InvalidHandle', 'Geçersiz ya da silinmiş nesne.'); };
  // özellik okuma (raw: paylaşım işareti konmaz — hemen indislenecekse)
  function getProp(it, o, name, sc, raw) {
    const pd = o.cls.props.get(name); if (!pd) return undefined; alive(o);
    chkAcc(sc, accOf(pd.attrs, 'getaccess'), pd.cls, `'${name}' özelliği`);
    const g = findM(o.cls, 'get.' + name); if (g && !inFn(sc, g.fn)) { const r = it.callUser(g.fn, [o], 1); return r[0]; }
    if (pd.attrs.constant) return constVal(it, pd); if (pd.get) return pd.get.call(it, o);
    if (pd.attrs.dependent) E('MATLAB:class:noGetMethod', `Bağımlı (Dependent) '${name}' özelliği için get.${name} yöntemi yok.`);
    const v = o.p[name]; if (!raw && o.cls.handle && v && typeof v === 'object') v._o = null; return v;
  }
  const noMember = (o, n) => E('MATLAB:noSuchMethodOrField', `'${o.obj}' sınıfında '${n}' adlı özellik ya da yöntem yok.`);
  ML.uoGet = function (it, b, name, sc, nargout) {
    link(it, b.cls); if (b.arr) { if (b.cls.props.has(name)) return b.v.map(o => getProp(it, o, name, sc)); const m = findM(b.cls, name) || GEN[name] && {native: GEN[name], attrs: {}, name}; if (m) return invoke(it, m, [b], nargout, sc); noMember(b, name); }
    if (b.cls.props.has(name)) return [getProp(it, b, name, sc)]; if (b.dyn && b.dyn.has(name)) return [b.p[name]];
    const m = findM(b.cls, name); if (m) return invoke(it, m, m.attrs && m.attrs.static ? [] : [b], nargout, sc);
    if (b.cls.enumAst && b.cls.enumAst.some(e => e.name === name)) return [enumVals(it, b.cls).get(name)];
    if (GEN[name]) return norm(GEN[name].call(it, [b], nargout, sc)); noMember(b, name);
  };
  const norm = r => r === undefined ? [] : Array.isArray(r) ? r : [r];
  ML.uoCall = function (it, b, name, argNodes, sc, nargout, line) {
    link(it, b.cls); const isP = !b.arr && (b.cls.props.has(name) || (b.dyn && b.dyn.has(name)));
    if (isP) return it.indexValue(b.cls.props.has(name) ? getProp(it, b, name, sc, true) : b.p[name], argNodes, sc, nargout, line);
    const m = findM(b.cls, name) || (GEN[name] && {native: GEN[name], attrs: {}, name}); if (!m) { if (b.arr && b.cls.props.has(name)) { const vs = b.v.map(o => getProp(it, o, name, sc)); return it.indexValue(ML.hcat(vs), argNodes, sc, nargout, line); } noMember(b, name); }
    const args = it.evalArgs(argNodes, sc); it.cur = line; return invoke(it, m, m.attrs && m.attrs.static ? args : [b, ...args], nargout, sc);
  };
  ML.uoInvoke = (it, o, name, args, nargout) => { link(it, o.cls); const v = !o.arr && o.cls.props.has(name) ? o.p[name] : null; if (v && isFH(v)) return it.callFH(v, args, nargout); const m = findM(o.cls, name) || (GEN[name] && {native: GEN[name], attrs: {}, name}); if (!m) noMember(o, name); return invoke(it, m, m.attrs && m.attrs.static ? args : [o, ...args], nargout, m.cls ? {fn: {cls: m.cls}} : null); };
  ML.uoDispatch = function (it, name, args, nargout, sc) {
    const o = args.find(a => a && a.uo); link(it, o.cls); const m = findM(o.cls, name);
    if (m && !(m.attrs && m.attrs.static) && !(m.fn && name === o.cls.name.replace(/^.*\./, ''))) return invoke(it, m, args, nargout, sc);
    if (STR_POS.has(name) && args[0] === o && o.arr) return [viaPos(o, x => { const r = it.builtins[name].call(it, [x, ...args.slice(1)], 1, sc); return Array.isArray(r) ? r[0] : r; })];
    if (GEN[name]) return norm(GEN[name].call(it, args, nargout, sc));
    if (o.val !== undefined && NUMBASE.test(name)) { const r = it.builtins[name].call(it, [uoNum(o)], 1, sc); return norm(r); }
    return null;
  };
  // Sınıf.Üye, Sınıf.statik(…), paket.işlev(…), enumeration üyeleri
  ML.classRef = function (it, node, argNodes, sc, nargout) {
    const names = []; let b = node; while (b.t === 'field' && !b.dyn) { names.unshift(b.name); b = b.a; } if (b.t !== 'id' || it.hasVar(sc, b.n)) return null; names.unshift(b.n);
    const full = names.join('.'), args = () => argNodes ? it.evalArgs(argNodes, sc) : [];
    if (it.builtins[full]) return norm(it.builtins[full].call(it, args(), nargout, sc)); if (it.funcs.has(full)) return it.callUser(it.funcs.get(full), args(), nargout); const c0 = findCls(it, full); if (c0) return [ML.construct(it, c0, args())];
    for (let k = names.length - 1; k >= 1; k--) {
      const c = findCls(it, names.slice(0, k).join('.')); if (!c) continue; link(it, c); const mem = names[k], last = k === names.length - 1; let v;
      if (c.enumAst && c.enumAst.some(e => e.name === mem)) v = enumVals(it, c).get(mem);
      else if (c.props.has(mem) && c.props.get(mem).attrs.constant) { const pd = c.props.get(mem); chkAcc(sc, accOf(pd.attrs, 'getaccess'), pd.cls, `'${mem}' özelliği`); v = constVal(it, pd); }
      else { const m = findM(c, mem); if (m && m.attrs && m.attrs.static) { if (last) return invoke(it, m, args(), nargout, sc); v = invoke(it, m, [], 1, sc)[0]; } else if (mem === 'empty') return [mkObj(c, 0, 0, [])]; else E('MATLAB:subscripting:classHasNoPropertyOrMethod', `'${c.name}' sınıfında '${mem}' adlı sabit, statik yöntem ya da üye yok.`); }
      for (let q = k + 1; q < names.length; q++) { const fin = q === names.length - 1; if (fin && argNodes && v && v.uo) return ML.uoCall(it, v, names[q], argNodes, sc, nargout, node.line); v = it.fieldOf([v], {name: names[q]}, sc, 1)[0]; }
      return argNodes ? it.indexValue(v, argNodes, sc, nargout, node.line) : [v];
    }
    return null;
  };
  const dotCall = function (it, name, args, nargout, sc) { const k = name.lastIndexOf('.'), c = findCls(it, name.slice(0, k)); if (it.builtins[name]) return norm(it.builtins[name].call(it, args, nargout, sc)); if (it.funcs.has(name)) return it.callUser(it.funcs.get(name), args, nargout); const cc = findCls(it, name); if (cc) return [ML.construct(it, cc, args)]; if (c) { link(it, c); const m = findM(c, name.slice(k + 1)); if (m) return invoke(it, m, args, nargout, sc); } return null; };
  const callNamed7 = ML.Interp.prototype.callNamed;
  ML.Interp.prototype.callNamed = function (name, args, nargout, line, sc, stmt) {
    if (name.includes('.')) { const r = dotCall(this, name, args, nargout, sc); if (r) return r; }
    for (let i = 0; i < args.length; i++) if (args[i] && args[i].obj === 'string' && !(sc && (sc.fn || sc.home) && this.resolveLocal(name, sc)) && !this.funcs.has(name)) { const bf = this.builtins[name]; if (bf) { this.cur = line; const r = ML.strCompat(this, name, bf, args, nargout, sc, stmt); if (r) return r; } break; }
    return callNamed7.call(this, name, args, nargout, line, sc, stmt);
  };
  const evalMulti7 = ML.Interp.prototype.evalMulti;
  ML.Interp.prototype.evalMulti = function (node, sc, nargout, stmt) {
    if (node.t === 'val') return [node.v];
    if (node.t === 'fh' && node.name.includes('.')) { const p = node.name.split('.'); if (this.hasVar(sc, p[0])) { let o = this.getVar(sc, p[0]); for (let i = 1; i < p.length - 1; i++) o = this.fieldOf([o], {name: p[i]}, sc, 1)[0]; if (o && o.uo) return [{fh: true, name: node.name, bind: o, meth: p[p.length - 1]}]; } }
    return evalMulti7.call(this, node, sc, nargout, stmt);
  };
  const callFH7 = ML.Interp.prototype.callFH;
  ML.Interp.prototype.callFH = function (fh, args, nargout) { if (fh.bind) return ML.uoInvoke(this, fh.bind, fh.meth, args, nargout); return callFH7.call(this, fh, args, nargout); };
  // obj@Üst(args) (yapıcı) · yöntem@Üst(obj, args) · ?Sınıf
  ML.uoSpecial = function (it, node, argNodes, sc, nargout) {
    const c = findCls(it, node.cls); if (node.t === 'meta') { if (!c) E('MATLAB:class', `Sınıf bulunamadı: ${node.cls}`); return [metaOf(it, c)]; }
    if (node.cls === 'handle' || /^matlab\.mixin\./.test(node.cls)) return it.hasVar(sc, node.n) ? [it.getVar(sc, node.n)] : []; if (!c) E('MATLAB:class:undefinedSuperclass', `Üst sınıf bulunamadı: ${node.cls}`); link(it, c);
    const args = it.evalArgs(argNodes || [], sc);
    if (it.hasVar(sc, node.n) && it.getVar(sc, node.n) && it.getVar(sc, node.n).uo) { let o = it.getVar(sc, node.n); if (c.initNative) { c.initNative.call(it, o, args); return [o]; } o = initObj(it, c, o, args); it.setVar(sc, node.n, o); return [o]; }
    const m = findM(c, node.n) || (GEN[node.n] && {native: GEN[node.n], attrs: {}, name: node.n}); if (!m) E('MATLAB:noSuchMethodOrField', `'${node.cls}' sınıfında '${node.n}' yöntemi yok.`); return invoke(it, m, args, nargout, sc);
  };
  const metaOf = (it, c) => { link(it, c); const at = p => ({Name: str(p.name), Access: str(accOf(p.attrs || {}, 'access'))}); return structOf({Name: str(c.name), HandleCompatible: bool(!!c.handle), Abstract: bool(!!(c.attrs && c.attrs.abstract)), SuperclassList: cellCol(c.supers.map(s => str(s.name))), PropertyList: {sa: true, r: c.props.size, c: 1, v: [...c.props.values()].map(p => Object.assign(Object.create(null), at(p), {Dependent: bool(!!p.attrs.dependent), Constant: bool(!!p.attrs.constant)}))}, MethodList: (l => ({sa: true, r: l.length, c: 1, v: l}))([...methodNames(c)].map(n => Object.assign(Object.create(null), at(findM(c, n)), {Static: bool(!!findM(c, n).attrs.static)})))}); };
  const methodNames = c => new Set(c.mro.flatMap(k => [...(k.methods || new Map()).keys()]).filter(n => !/^[gs]et\./.test(n)));

  /* ---- atama: obj.ad… = x, dizi(i) = x ---- */
  ML.uoSetPath = function (it, cur, name, accs, i, rhs, sc, tok) {
    link(it, cur.cls); const last = i === accs.length - 1; let o = cur;
    if (o.arr) { if (o.v.length !== 1) { if (!last) E('MATLAB:scalarStruct', 'Nesne dizisinde bir eleman seçin: a(i).özellik = …'); E('MATLAB:scalarStruct', 'Özellik atamak için nesne dizisinde bir eleman seçin: a(i).özellik = …'); } o = o.v[0]; }
    alive(o); const c = o.cls; if (!c.handle && o._o !== tok) { o = clone(o); o._o = tok; }
    const pd = c.props.get(name), dyn = o.dyn && o.dyn.has(name); if (!pd && !dyn) { if (c.native && c.set) { c.set.call(it, o, name, rhs); return o; } noMember(o, name); }
    if (pd) { if (pd.attrs.constant) E('MATLAB:class:SetProhibited', `Sabit (Constant) '${name}' özelliği değiştirilemez.`); const ac = accOf(pd.attrs, 'setaccess'); if (ac === 'immutable') { const f = curFn(sc); if (!(f && f.cls === pd.cls && f.name === pd.cls.name.replace(/^.*\./, ''))) E('MATLAB:class:SetProhibited', `'${name}' yalnız yapıcıda atanabilir (immutable).`); } else chkAcc(sc, ac, pd.cls, `'${name}' özelliğine atama`); }
    const ptok = c.handle ? o.tok : tok; let val = rhs;
    if (!last) { let sub = pd ? getProp(it, o, name, sc, true) : o.p[name]; if (sub !== undefined && sub !== null && sub._o !== ptok) sub = clone(sub); if (sub instanceof M && !sub.re.length && sub.t === 'd' && accs[i + 1].k !== 'paren') sub = undefined; val = it.setPath(sub, accs, i + 1, rhs, sc, ptok); val._o = ptok; }
    else if (val) val._o = val._o === undefined ? ptok : null;
    const st = pd && findM(c, 'set.' + name);
    if (st && !inFn(sc, st.fn)) { const r = it.callUser(st.fn, [o, val], c.handle ? 0 : 1); if (!c.handle) { if (!r[0] || !r[0].uo) E('MATLAB:class:setOutput', `set.${name} yöntemi nesneyi döndürmeli.`); o = r[0]; o._o = tok; } fire(it, o, 'PostSet:' + name, name); return cur.arr ? mkObj(c, 1, 1, [o]) : o; }
    if (pd && pd.d && (pd.d.cls || pd.d.dims || pd.d.valid)) { const v2 = checkDecl(it, pd.d, val, null, `${c.name}.${name}`); if (v2 !== val) { val = v2; val._o = ptok; } }
    if (o.lst) fire(it, o, 'PreSet:' + name, name); if (pd && pd.setN) pd.setN.call(it, o, val); else o.p[name] = val; if (o.lst) fire(it, o, 'PostSet:' + name, name); return o;
  };
  ML.arrSetPath = function (it, cur, a, accs, i, rhs, sc, tok) {
    const last = i === accs.length - 1, blankCur = cur === undefined || (cur instanceof M && !cur.s && !cur.re.length);
    if (cur && cur.uo && !cur.arr && cur.cls.setIndex) { const o = clone(cur); o._o = tok; o.cls.setIndex.call(it, o, it.evalIdx(a.args, cur, sc), last ? rhs : it.setPath(clone(o.cls.index.call(it, o, it.evalIdx(a.args, cur, sc))[0]), accs, i + 1, rhs, sc, tok)); return o; }
    const idx = it.evalIdx(a.args, blankCur ? empty() : cur, sc), isStr = blankCur ? !rhs.uo : isStrAny(cur), A = blankCur ? {obj: isStr ? 'string' : rhs.obj, uo: !isStr, cls: rhs.cls, arr: true, r: 0, c: 0, v: []} : asArr(cur), P = posM(A);
    const done = (v0) => mkLike(A, P.r, P.c, Array.from(P.re, k => k === 0 ? (isStr ? null : ML.construct(it, A.cls, [])) : v0[k - 1]));
    if (last && rhs instanceof M && !rhs.s && !rhs.re.length && rhs.t !== 'c') { ML.deleteM(P, idx); return mkArrRaw(A, P, A.v); }
    if (!last) { if (isStr) E('MATLAB:unsupported', 'String dizisinde indisten sonra alan ataması yapılamaz.'); const m = new M(P.r, P.c, P.re.slice()), n0 = A.v.length; ML.assignM(m, idx, num(n0 + 1)); const pos = m.re.indexOf(n0 + 1); let el = pos < P.re.length && P.r === m.r && P.c === m.c ? A.v[P.re[pos] - 1] : ML.construct(it, A.cls, []); el = it.setPath(el, accs, i + 1, rhs, sc, tok); P.r = m.r; P.c = m.c; P.re = m.re; return done(A.v.concat([el])); }
    const q = isStr ? toStrArr(rhs) : rhs && rhs.uo ? asArr(rhs) : E('MATLAB:class:convert', `${classOf(rhs)} değeri ${A.obj} dizisine atanamaz.`), R = posM(q); R.re.forEach((_, k) => { R.re[k] += A.v.length; }); ML.assignM(P, idx, R); return done(A.v.concat(q.v));
  };
  const mkArrRaw = (A, P, v) => mkLike(A, P.r, P.c, Array.from(P.re, k => v[k - 1]));
  ML.uoIndex = function (it, base, argNodes, sc, nargout) {
    if (base.uo && !base.arr && base.cls.index) return base.cls.index.call(it, base, it.evalArgs(argNodes, sc));
    if (!argNodes.length) return [base]; const A = asArr(base), idx = it.evalIdx(argNodes, base, sc), m = ML.readM(posM(A), idx); return [mkArrRaw(A, m, A.v)];
  };

  /* ---- işleçler, eşleşme, gösterim ---- */
  const OPN = {'+': 'plus', '-': 'minus', '.*': 'times', '*': 'mtimes', './': 'rdivide', '/': 'mrdivide', '.\\': 'ldivide', '\\': 'mldivide', '.^': 'power', '^': 'mpower', '==': 'eq', '~=': 'ne', '<': 'lt', '<=': 'le', '>': 'gt', '>=': 'ge', '&': 'and', '|': 'or'};
  const sameObj = (a, b) => a === b || (!!a.enumName && a.enumName === b.enumName && a.obj === b.obj);
  ML.uoBin = function (it, op, a, b) {
    const o = a && a.uo ? a : b, nm = OPN[op]; for (const x of [a, b]) if (x && x.uo) { link(it, x.cls); const m = findM(x.cls, nm); if (m) { const r = invoke(it, m, [a, b], 1, null); if (!r.length) E('MATLAB:needMoreRhsOutputs', `${nm} yöntemi değer döndürmedi.`); return r[0]; } }
    if (op === '==' || op === '~=') {
      const A = a && a.uo ? asArr(a) : a, Bv = b && b.uo ? asArr(b) : b;
      if (o.cls.handle || o.enumName || (o.arr && o.v[0] && (o.v[0].enumName || o.cls.handle))) { const x = A.uo ? A : null, y = Bv.uo ? Bv : null; if (x && y) { const r = strZip(x, y, (p, q) => sameObj(p, q) === (op === '==') ? 1 : 0); return new M(r.r, r.c, Float64Array.from(r.v), null, 'l'); } const en = x || y, t = x ? b : a; if (isTxt(t) || isStrArr(t) || isCell(t)) { const r = strZip(en, toStrArr(t), (p, q) => (p.enumName === q) === (op === '==') ? 1 : 0); return new M(r.r, r.c, Float64Array.from(r.v), null, 'l'); } }
    }
    const n = x => x && x.uo ? (x.arr ? x.v[0] : x).val !== undefined ? uoNum(x) : null : x, x = n(a), y = n(b); if (x && y) return ML.binop(op, x, y);
    E('MATLAB:UndefinedFunction', `'${op}' işleci (${nm}) ${o.obj} sınıfı için tanımlı değil.`);
  };
  ML.uoUn = function (it, op, a) { if (!a.uo) return op === '-' || op === '~' ? E('MATLAB:undefinedFunction', `Tekli '${op}' ${a.obj} için tanımlı değil.`) : viaPos(a, m => ML.transpose(m, false)); link(it, a.cls); const nm = {'-': 'uminus', '~': 'not', "'": 'ctranspose', ".'": 'transpose'}[op], m = findM(a.cls, nm); if (m) return invoke(it, m, [a], 1, null)[0]; if (op === "'" || op === ".'") return a.arr ? viaPos(a, x => ML.transpose(x, false)) : a; if (a.val !== undefined) return op === '-' ? ML.uminus(uoNum(a)) : ML.unot(uoNum(a)); E('MATLAB:UndefinedFunction', `Tekli '${op}' ${a.obj} sınıfı için tanımlı değil.`); };
  ML.uoMatch = (v, c) => c && c.uo ? sameObj(v, c) : isTxt(c) ? v.enumName === S(c) : false;
  const visible = c => [...c.props.values()].filter(p => accOf(p.attrs, 'getaccess') === 'public' && !p.attrs.hidden);
  function uoText(it, v) {
    const c = v.cls, nm = c.name; if (v.arr) { const e = v.v[0]; if (e && e.enumName) { let s = `  ${v.r}×${v.c} ${nm} enumeration array\n\n`; for (let i = 0; i < v.r; i++) s += '    ' + Array.from({length: v.c}, (_, j) => v.v[i + j * v.r].enumName).join('    ') + '\n'; return s; } return `  ${v.r}×${v.c} ${nm} array with properties:\n\n` + (c.mro ? visible(c).map(p => '    ' + p.name + '\n').join('') : ''); }
    if (v.enumName) return `  ${nm} enumeration\n\n    ${v.enumName}\n`; if (v.deleted) return `  handle to deleted ${nm}\n`; if (c.toDisp) return c.toDisp(v);
    const ps = visible(c), w = Math.max(0, ...ps.map(p => p.name.length)); if (!ps.length) return `  ${nm} with no properties.\n`;
    return `  ${nm} with properties:\n\n` + ps.map(p => { let x; try { x = it ? getProp(it, v, p.name, null) : v.p[p.name]; } catch (e) { x = null; } return '    ' + p.name.padStart(w) + ': ' + (x == null ? '' : ML.valText(x)) + '\n'; }).join('');
  }
  ML.valText = x => { if (x instanceof M) { if (x.t === 'c' && x.r <= 1) return x.s ? '"' + toStr(x) + '"' : "'" + toStr(x) + "'"; if (x.re.length === 1) return ML.fmtScalar(x, 0); if (!x.re.length) return x.r || x.c ? `[${x.r}×${x.c} ${classOf(x)}]` : '[]'; if (x.r === 1 && x.re.length <= 10 && !x.nd && x.t !== 'c') return '[' + Array.from(x.re, (_, i) => ML.fmtScalar(x, i)).join(' ') + ']'; return `[${sizeOf(x).join('×')} ${classOf(x)}]`; } if (isCell(x)) return `{${x.r}×${x.c} cell}`; if (isSA(x)) return `[${x.r}×${x.c} struct]`; if (isFH(x)) return ML.fhText(x); if (x && x.map) return '[' + x.m.size + '×1 containers.Map]'; if (x && x.obj) return ML.objSummary(x); return '[' + classOf(x) + ']'; };
  function uoDisp(it, v) { link(it, v.cls); const m = findM(v.cls, 'disp'); if (m) { invoke(it, m, [v], 0, null); return; } it.out(uoText(it, v) + (v.arr || v.enumName ? '' : '\n')); }
  ML.uoDisplay = function (it, name, v) { link(it, v.cls); const d = findM(v.cls, 'display'); if (d) { invoke(it, d, [v], 0, null); return; } it.out(`${name} =\n\n`); uoDisp(it, v); it.out('\n'); };

  /* ---- arguments / özellik doğrulama ---- */
  function checkDecl(it, d, v, sc, what) {
    const bad = (id, m) => E('MATLAB:validation:' + id, `'${what}' için geçersiz değer: ${m}`);
    if (d.cls) { const have = classOf(v); if (have !== d.cls) { const c = findCls(it, d.cls); if (c) { link(it, c); if (!(v && v.uo && link(it, v.cls).mro.includes(c))) { if (c.enumAst && c.enumAst.length && (isTxt(v) || isStrArr(v))) { const e = enumVals(it, c).get(S(v)); if (!e) bad('UnableToConvert', `'${S(v)}' ${d.cls} üyesi değil.`); v = e; } else bad('UnableToConvert', `${d.cls} sınıfından olmalı (${have} verildi).`); } } else if (d.cls === 'function_handle' || d.cls === 'cell' || d.cls === 'struct' || d.cls === 'table' || d.cls === 'containers.Map') bad('UnableToConvert', `${d.cls} olmalı (${have} verildi).`); else if (d.cls === 'datetime' && isTxt(v) || d.cls === 'string' || d.cls === 'char' || NUMBASE.test(d.cls)) { if (NUMBASE.test(d.cls) && d.cls !== 'char' && !(v instanceof M || isStrArr(v) || (v && v.uo))) bad('UnableToConvert', `${d.cls} olmalı (${have} verildi).`); if (d.cls === 'char' && !(isTxt(v) || isStrArr(v) || v instanceof M)) bad('UnableToConvert', `char olmalı (${have} verildi).`); let r = it.builtins[d.cls].call(it, [v], 1); v = Array.isArray(r) ? r[0] : r; } else if (!/^(handle|matlab\.)/.test(d.cls)) bad('UnableToConvert', `${d.cls} olmalı (${have} verildi).`); } }
    if (d.dims) {
      const want = d.dims.map(x => x.t === 'colon' ? -1 : x.t === 'num' ? x.v : it.eval(x, it.base).re[0]); let sz = sizeOf(v); const n = sz.reduce((a, b) => a * b, 1), okD = s => s.length <= want.length && want.every((w, i) => w < 0 || (s[i] === undefined ? 1 : s[i]) === w);
      if (!okD(sz)) { if (want.length === 2 && sz.length === 2 && okD([sz[1], sz[0]]) && (sz[0] === 1 || sz[1] === 1) && (want[0] === 1 || want[1] === 1) && !isTxt(v)) v = v instanceof M ? ML.transpose(v, false) : isCell(v) ? {cell: true, r: v.c, c: v.r, v: v.v} : viaPos(v, m => ML.transpose(m, false)); else if (n === 1 && want.every(w => w > 0) && v instanceof M && !v.s) { const m = zeros(want[0], want[1] || 1, v.t); m.re.fill(v.re[0]); v = m; } else bad('IncompatibleSize', `boyut ${want.map(w => w < 0 ? ':' : w).join('×')} olmalı (${sz.join('×')} verildi).`); }
    }
    if (d.valid) { const s = sc || (() => { const q = scopeOf(it, {name: ''}); q.fn = null; q.vars.set(d.name, v); return q; })(); if (sc && !d.sub) sc.vars.set(d.name, v); for (const n of d.valid) { try { if (n.t === 'id' || n.t === 'fh') it.callNamed(n.n || n.name, [v], 0, d.line, s); else if (n.t === 'call' && n.f.t === 'id') { const args = n.args.map((a, i) => (a.t === 'id' && a.n === d.name) || (d.sub && a.t === 'field') ? v : it.eval(a, s)); it.callNamed(n.f.n, args, 0, d.line, s); } } catch (e) { if (e instanceof MLError) { e.message = `'${what}' için geçersiz değer: ` + e.message; } throw e; } } }
    return v;
  }
  const nvNames = f => { if (!f._nv) { f._nv = new Map(); for (const b of f.argBlocks) if (!b.attrs.output) for (const d of b.items) { if (d.sub) { if (!f._nv.has(d.name)) f._nv.set(d.name, new Map()); f._nv.get(d.name).set(d.sub, d); } else if (d.fromClass) { if (!f._nv.has(d.name)) f._nv.set(d.name, new Map()); f._nv.get(d.name).any = true; } } } return f._nv; };
  ML.argBlockNV = f => nvNames(f).size + (f.argBlocks.some(b => b.attrs.repeating) ? 1 : 0);
  ML.runArgBlocks = function (it, f, sc, args) {
    const nv = nvNames(f), pos = f.ins.filter(n => !nv.has(n) && n !== 'varargin'), decl = new Map(), rep = []; for (const b of f.argBlocks) { if (b.attrs.output) continue; for (const d of b.items) if (!d.sub && !d.fromClass) { if (b.attrs.repeating) rep.push(d); else decl.set(d.name, d); } }
    const isNV = k => { if (!nv.size || !(isTxt(args[k]) || isStrArr(args[k]))) return false; const s = S(args[k]); for (const m of nv.values()) if (m.any || m.has(s) || [...m.keys()].some(q => q.toLowerCase() === s.toLowerCase())) return true; return false; };
    let k = 0; const posN = pos.filter(n => !rep.some(d => d.name === n));
    for (const n of posN) {
      const d = decl.get(n); let v;
      if (k < args.length && !(d && d.def && isNV(k) && (args.length - k) % 2 === 0)) v = args[k++];
      else if (d && d.def) { v = it.eval(d.def, sc); }
      else if (d) E('MATLAB:minrhs', `'${f.name}' işlevi '${n}' argümanını gerektiriyor.`); else { sc.vars.delete(n); continue; }
      if (d) v = checkDecl(it, d, v, sc, n); sc.vars.set(n, v);
    }
    sc.nargin = k; if (rep.length) { const lists = rep.map(() => []); while (k < args.length && !isNV(k)) for (const l of lists) if (k < args.length) l.push(args[k++]); rep.forEach((d, i) => sc.vars.set(d.name, cellRow(lists[i].map(x => checkDecl(it, Object.assign({}, d, {def: null}), x, null, d.name))))); }
    else if (f.ins.includes('varargin')) { sc.vars.set('varargin', cellRow(args.slice(k))); sc.nargin = args.length; k = args.length; }
    if (k < args.length && !nv.size) E('MATLAB:TooManyInputs', `'${f.name}' işlevine çok fazla giriş argümanı verildi.`);
    for (const [n, m] of nv) { const o = Object.create(null); sc.vars.set(n, {sa: true, r: 1, c: 1, v: [o]}); for (const [s, d] of m) if (d.def) o[s] = checkDecl(it, d, it.eval(d.def, sc), sc, s); }
    for (; k < args.length; k += 2) {
      if (!(isTxt(args[k]) || isStrArr(args[k]))) E('MATLAB:TooManyInputs', `'${f.name}': ad-değer çifti bekleniyordu.`); const s = S(args[k]); if (k + 1 >= args.length) E('MATLAB:namedValue', `'${s}' için değer verilmedi.`);
      let hit = false; for (const [n, m] of nv) { const key = m.has(s) ? s : [...m.keys()].find(q => q.toLowerCase() === s.toLowerCase()) || (m.any ? s : null); if (key) { const d = m.get(key); sc.vars.get(n).v[0][key] = d ? checkDecl(it, d, args[k + 1], sc, key) : args[k + 1]; hit = true; break; } }
      if (!hit) E('MATLAB:TooManyInputs', `'${f.name}': bilinmeyen ad-değer argümanı '${s}'. Geçerli: ${[...nv.values()].flatMap(m => [...m.keys()]).join(', ')}.`);
    }
  };
  // mustBe… doğrulayıcıları
  const must = (n, f, msg) => { B[n] = function (a) { if (!f.call(this, a)) E('MATLAB:validators:' + n, typeof msg === 'function' ? msg(a) : msg); }; };
  const allN = f => a => a[0] instanceof M && a[0].re.every(f), numV = a => a[0] instanceof M && a[0].t !== 'c';
  must('mustBePositive', allN(x => x > 0), 'Değer pozitif olmalı.'); must('mustBeNonnegative', allN(x => x >= 0), 'Değer negatif olmamalı.'); must('mustBeNegative', allN(x => x < 0), 'Değer negatif olmalı.'); must('mustBeNonpositive', allN(x => x <= 0), 'Değer pozitif olmamalı.'); must('mustBeNonzero', allN(x => x !== 0), 'Değer sıfır olmamalı.');
  must('mustBeInteger', allN(Number.isInteger), 'Değer tamsayı olmalı.'); must('mustBeFinite', allN(Number.isFinite), 'Değer sonlu olmalı.'); must('mustBeNonNan', allN(x => x === x), 'Değer NaN olmamalı.'); must('mustBeReal', a => a[0] instanceof M && !a[0].im, 'Değer gerçel olmalı.'); must('mustBeNumeric', a => numV(a) && a[0].t !== 'l', 'Değer sayısal olmalı.'); must('mustBeNumericOrLogical', numV, 'Değer sayısal ya da mantıksal olmalı.');
  must('mustBeNonempty', a => ML.numelOf(a[0]) > 0, 'Değer boş olmamalı.'); must('mustBeScalarOrEmpty', a => ML.numelOf(a[0]) <= 1, 'Değer skaler ya da boş olmalı.'); must('mustBeVector', a => { const s = sizeOf(a[0]); return s.length === 2 && (s[0] === 1 || s[1] === 1); }, 'Değer vektör olmalı.'); must('mustBeMatrix', a => sizeOf(a[0]).length === 2, 'Değer matris olmalı.');
  must('mustBeText', a => isTxt(a[0]) || isStrArr(a[0]) || (isCell(a[0]) && a[0].v.every(isTxt)), 'Değer metin olmalı.'); must('mustBeTextScalar', a => isTxt(a[0]) && a[0].r <= 1, 'Değer tek bir metin olmalı.'); must('mustBeNonzeroLengthText', a => isTxt(a[0]) && a[0].re.length > 0, 'Metin boş olmamalı.'); must('mustBeUnderlyingType', a => classOf(a[0]) === S(a[1]), 'Beklenen sınıf farklı.'); must('mustBeA', a => pats(a[1]).some(c => isTrue(B.isa.call(null, [a[0], str(c)]))), a => 'Değer şu sınıflardan olmalı: ' + pats(a[1]).join(', '));
  must('mustBeLessThan', a => a[0].re.every(x => x < a[1].re[0]), a => `Değer ${ML.fmtNumShort(a[1].re[0])} değerinden küçük olmalı.`); must('mustBeLessThanOrEqual', a => a[0].re.every(x => x <= a[1].re[0]), a => `Değer en çok ${ML.fmtNumShort(a[1].re[0])} olmalı.`); must('mustBeGreaterThan', a => a[0].re.every(x => x > a[1].re[0]), a => `Değer ${ML.fmtNumShort(a[1].re[0])} değerinden büyük olmalı.`); must('mustBeGreaterThanOrEqual', a => a[0].re.every(x => x >= a[1].re[0]), a => `Değer en az ${ML.fmtNumShort(a[1].re[0])} olmalı.`);
  must('mustBeInRange', a => { const ex = a.slice(3).map(S), lo = a[1].re[0], hi = a[2].re[0]; return a[0].re.every(x => (ex.includes('exclusive') || ex.includes('exclude-lower') ? x > lo : x >= lo) && (ex.includes('exclusive') || ex.includes('exclude-upper') ? x < hi : x <= hi)); }, a => `Değer ${ML.fmtNumShort(a[1].re[0])} … ${ML.fmtNumShort(a[2].re[0])} aralığında olmalı.`);
  must('mustBeMember', function (a) { const s = isTxt(a[0]) || isStrArr(a[0]) || isCell(a[0]) ? new Set(pats(a[1])) : null; return s ? pats(a[0]).every(x => s.has(x)) : a[0].re.every(x => a[1].re.includes(x)); }, a => 'Değer şunlardan biri olmalı: ' + (a[1] instanceof M && a[1].t !== 'c' ? Array.from(a[1].re, ML.fmtNumShort) : pats(a[1])).join(', ')); must('mustBeFile', () => true, ''); must('mustBeFolder', () => true, ''); must('mustBeValidVariableName', a => /^[A-Za-z]\w{0,62}$/.test(S(a[0])), 'Geçerli bir değişken adı olmalı.');

  /* ================= yerleşik sınıflar ================= */
  const native = (name, o) => { const c = Object.assign({name, native: true, attrs: {}, superNames: [], own: new Map(), methods: new Map(), events: []}, o); for (const [k, f] of Object.entries(o.props || {})) c.own.set(k, {name: k, attrs: o.pa && o.pa[k] || {}, cls: c, native: f}); for (const [k, f] of Object.entries(o.meth || {})) c.methods.set(k, {name: k, native: f, attrs: {}, cls: c}); delete c.props; delete c.meth; NATIVE.set(name, c); return c; };
  const mk = (it, n, p) => { const c = NATIVE.get(n); link(it, c); const o = blank(it, c); Object.assign(o.p, p); return o; };
  native('handle', {handle0: true, construct() { E('MATLAB:class:abstract', "Soyut 'handle' sınıfından nesne oluşturulamaz."); }}); native('matlab.mixin.Copyable', {handle0: true}); native('dynamicprops', {handle0: true, meth: {addprop(a) { const o = a[0]; (o.dyn || (o.dyn = new Set())).add(S(a[1])); o.p[S(a[1])] = empty(); return structOf({Name: a[1]}); }}});
  native('event.EventData', {handle0: true, props: {Source: empty, EventName: empty}, construct() { return mk(this, 'event.EventData', {}); }}); native('event.listener', {handle0: true, props: {Source: empty, EventName: empty, Callback: empty, Enabled: () => bool(true), Recursive: () => bool(false)}});
  // MException
  const errText = o => S(o.p.message);
  const toErr = (o, keep) => { const e = new MLError(errText(o), 0, S(o.p.identifier)); e.cause0 = o.p.cause; if (keep && o.err) { e.mline = o.err.mline; e.mfile = o.err.mfile; e.mfn = o.err.mfn; e.mstack = o.err.mstack; } return e; };
  native('MException', {props: {identifier: () => str(''), message: () => str(''), cause: () => cell(0, 0, []), stack: () => ({sa: true, r: 0, c: 1, v: []}), Correction: empty},
    construct(a) { if (!a.length) E('MATLAB:minrhs', 'MException: tanımlayıcı ve ileti gerekli.'); return mk(this, 'MException', {identifier: str(S(a[0])), message: str(a.length > 1 ? ML.sprintfImpl(S(a[1]), a.slice(2)) : '')}); },
    meth: {throw(a) { throw toErr(a[0]); }, rethrow(a) { throw toErr(a[0], true); }, throwAsCaller(a) { throw toErr(a[0]); }, addCause(a) { const o = clone(a[0]), c = o.p.cause; o.p.cause = cellCol([...(isCell(c) ? c.v : []), a[1]]); return o; }, addCorrection(a) { return a[0]; },
      getReport(a) { const o = a[0], st = isSA(o.p.stack) ? o.p.stack.v : []; let s = st.length ? `Hata: ${S(st[0].name)} (satır ${st[0].line.re[0]})\n` : ''; s += errText(o); if (st.length > 1 && !(a[1] && S(a[1]) === 'basic')) s += '\n' + st.slice(1).map(q => `\n${S(q.name)} (satır ${q.line.re[0]})`).join(''); const c = o.p.cause; if (isCell(c) && c.v.length) s += '\n\nNeden:\n' + c.v.map(x => '    ' + errText(x)).join('\n'); return str(s); }}});
  ML.errObject = (it, e, msg, line) => { const st = e.mstack && e.mstack.length ? e.mstack : [{file: e.mfile || '', name: e.mfn || '', line: e.mline || line || 0}]; const o = mk(it, 'MException', {message: str(msg), identifier: str(e.mid === 'MATLAB:error' ? '' : e.mid || ''), cause: e.cause0 || cell(0, 0, []), stack: {sa: true, r: st.length, c: 1, v: st.map(s => Object.assign(Object.create(null), {file: str(s.file), name: str(s.name), line: num(s.line)}))}}); o.err = e; return o; };
  const thr = (o, keep) => { if (o && o.uo && o.obj === 'MException') throw toErr(o, keep); if (isSA(o)) { const s = o.v[0]; throw new MLError(s.message ? S(s.message) : '', 0, s.identifier && S(s.identifier) ? S(s.identifier) : 'MATLAB:error'); } E('MATLAB:rethrow', 'MException ya da yapı bekleniyordu.'); };
  B.throw = a => thr(a[0]); B.rethrow = a => thr(a[0], true); const err3 = B.error; B.error = function (a, no) { if (a[0] && (a[0].uo || isSA(a[0]))) thr(a[0]); return err3.call(this, a, no); };
  delete B.MException; const lasterr3 = B.lasterr; B.lasterr = function (a, no) { return lasterr3.call(this, a, no); }; B.lasterror = function () { return structOf({message: str(this.lastErr ? this.lastErr.message : ''), identifier: str(this.lastErr ? this.lastErr.identifier : '')}); };
  // onCleanup
  native('onCleanup', {handle0: true, props: {task: empty}, construct(a) { const o = mk(this, 'onCleanup', {task: a[0]}); const sc = this.topScope; if (sc) (sc.cleanup || (sc.cleanup = [])).push(o); return o; }, meth: {delete(a) { const o = a[0]; if (!o.done) { o.done = true; this.callFunctionValue(o.p.task, [], 0); } }, cancel(a) { a[0].done = true; }}});
  ML.runCleanup = function (it, sc) { const outs = sc.fn ? sc.fn.outs : [], keep = []; for (const o of sc.cleanup.reverse()) { if (o.done) continue; if (outs.some(n => sc.vars.get(n) === o)) { keep.push(o); continue; } o.done = true; try { it.callFunctionValue(o.p.task, [], 0); } catch (e) { if (!(e instanceof MLError)) throw e; it.out('Uyarı: onCleanup görevi hata verdi: ' + e.message + '\n', 'warn'); } } if (keep.length && sc.caller) (sc.caller.cleanup || (sc.caller.cleanup = [])).push(...keep); };
  // inputParser
  const ipDef = (o, k, a) => { o.ip.push({k, n: S(a[1]), d: k === 'req' ? undefined : a[2], v: k === 'req' ? a[2] : a[3]}); o.p.Parameters = cellRow(o.ip.map(x => str(x.n))); };
  native('inputParser', {handle0: true, props: {FunctionName: () => str(''), CaseSensitive: () => bool(false), KeepUnmatched: () => bool(false), PartialMatching: () => bool(true), StructExpand: () => bool(true), Parameters: () => cellRow([]), Results: () => structOf({}), Unmatched: () => structOf({}), UsingDefaults: () => cellRow([])},
    construct() { const o = mk(this, 'inputParser', {}); o.ip = []; return o; },
    meth: {addRequired(a) { ipDef(a[0], 'req', a); }, addOptional(a) { ipDef(a[0], 'opt', a); }, addParameter(a) { ipDef(a[0], 'par', a); }, addParamValue(a) { ipDef(a[0], 'par', a); }, addSwitch(a) { ipDef(a[0], 'sw', [a[0], a[1], bool(false)]); },
      parse(a) {
        const o = a[0], args = a.slice(1), R = Object.create(null), U = Object.create(null), used = new Set(), pre = S(o.p.FunctionName) ? S(o.p.FunctionName) + ': ' : ''; let k = 0;
        const val = (d, v) => { if (!d.v || (d.v instanceof M && !d.v.re.length)) return true; let r; try { r = this.callFunctionValue(d.v, [v], 1); } catch (e) { if (e instanceof MLError && e.mid === 'MATLAB:needMoreRhsOutputs') return true; if (!(e instanceof MLError)) throw e; try { r = this.callFunctionValue(d.v, [v], 0); } catch (e2) { return e2.message; } } return !r.length || (r[0] instanceof M && isTrue(r[0])) ? true : `${d.v.fh ? ML.fhText(d.v) : ''} koşulu sağlanmadı.`; };
        const put = (d, v) => { const q = val(d, v); if (q !== true) E('MATLAB:InputParser:ArgumentFailedValidation', `${pre}'${d.n}' değeri geçersiz. ${q}`); R[d.n] = v; used.add(d.n); };
        const cs = isTrue(o.p.CaseSensitive), key = s => cs ? s : s.toLowerCase(), par = s => o.ip.find(d => (d.k === 'par' || d.k === 'sw') && key(d.n) === key(s)) || (isTrue(o.p.PartialMatching) ? o.ip.find(d => d.k === 'par' && key(d.n).startsWith(key(s)) && s) : null);
        for (const d of o.ip.filter(x => x.k === 'req')) { if (k >= args.length) E('MATLAB:InputParser:notEnoughInputs', `${pre}yetersiz giriş argümanı ('${d.n}' gerekli).`); put(d, args[k++]); }
        for (const d of o.ip.filter(x => x.k === 'opt')) { if (k >= args.length) break; if (isTxt(args[k]) && (par(S(args[k])) || val(d, args[k]) !== true)) break; put(d, args[k++]); }
        while (k < args.length) { const x = args[k]; if (isSA(x) && isTrue(o.p.StructExpand)) { for (const n in x.v[0]) { const d = par(n); if (d) put(d, x.v[0][n]); else if (isTrue(o.p.KeepUnmatched)) U[n] = x.v[0][n]; else E('MATLAB:InputParser:UnmatchedParameter', `${pre}'${n}' tanınan bir parametre değil.`); } k++; continue; } if (!isTxt(x)) E('MATLAB:InputParser:ParamMustBeChar', `${pre}parametre adı bekleniyordu (${k + 1}. argüman).`); const n = S(x), d = par(n); if (d && d.k === 'sw') { put(d, bool(true)); k++; continue; } if (k + 1 >= args.length) E('MATLAB:InputParser:ParamMissingValue', `${pre}'${n}' için değer verilmedi.`); if (d) put(d, args[k + 1]); else if (isTrue(o.p.KeepUnmatched)) U[n] = args[k + 1]; else E('MATLAB:InputParser:UnmatchedParameter', `${pre}'${n}' tanınan bir parametre değil.`); k += 2; }
        const def = []; for (const d of o.ip) if (!used.has(d.n)) { R[d.n] = d.d; def.push(d.n); } const srt = q => { const z = Object.create(null); Object.keys(q).sort((x, y) => x.toLowerCase() < y.toLowerCase() ? -1 : 1).forEach(n => { z[n] = q[n]; }); return z; };
        o.p.Results = {sa: true, r: 1, c: 1, v: [srt(R)]}; o.p.Unmatched = {sa: true, r: 1, c: 1, v: [U]}; o.p.UsingDefaults = cellRow(def.map(str));
      }}});
  // dictionary (R2022b)
  const dKey = v => v instanceof M ? (v.t === 'c' ? 's:' + toStr(v) : 'n:' + v.re[0]) : v && v.uo ? 'o:' + (v.id || v.enumName) : isCell(v) ? 'c:' + v.v.map(dKey).join('|') : 's:' + v;
  const dList = v => isCell(v) ? v.v.map(x => x) : isStrAny(v) || (v && v.uo) ? elems(v) : v instanceof M && v.t !== 'c' ? Array.from(v.re, (_, i) => ML.readM(v, [num(i + 1)])) : [v];
  const dKeyV = k => isTxt(k) ? tagS(toStr(k)) : k, dJoin = (l, r, c) => { if (!l.length) return empty(); if (l.every(x => (x instanceof M && x.re.length === 1 && x.t !== 'c') || isStrAny(x) || (x && x.uo))) return c === 1 ? ML.vcat(l) : ML.hcat(l); return {cell: true, r, c, v: l}; };
  const dSet = (o, k, v) => { const ks = dList(k), vs = isCell(v) && ks.length === v.v.length ? v.v : ks.length === 1 ? [v] : dList(v); if (vs.length !== ks.length && vs.length !== 1) E('MATLAB:dictionary:sizeMismatch', 'dictionary: anahtar ve değer sayıları eşit olmalı.'); ks.forEach((q, i) => o.d.set(dKey(q), [dKeyV(q), vs[vs.length === 1 ? 0 : i]])); };
  native('dictionary', {construct(a) { const o = mk(this, 'dictionary', {}); o.d = new Map(); if (a.length === 1) E('MATLAB:minrhs', 'dictionary: anahtar ve değer birlikte verilmeli.'); for (let i = 0; i + 1 < a.length; i += 2) dSet(o, a[i], a[i + 1]); return o; },
    index(o, args) { const ks = dList(args[0]), r = ks.map(k => { const e = o.d.get(dKey(k)); if (!e) E('MATLAB:dictionary:ScalarKeyNotFound', `dictionary: '${isTxt(k) ? S(k) : ML.valText(k)}' anahtarı yok.`); return e[1]; }); return [r.length === 1 ? r[0] : dJoin(r, sizeOf(args[0])[0], sizeOf(args[0])[1])]; },
    setIndex(o, idx, rhs) { o.d = new Map(o.d); if (rhs instanceof M && !rhs.re.length && rhs.t === 'd') { for (const k of dList(idx[0])) o.d.delete(dKey(k)); return; } dSet(o, idx[0], rhs); },
    toDisp: o => `  dictionary with ${o.d.size} entries:\n\n` + [...o.d.values()].map(([k, v]) => '    ' + ML.valText(k) + ' ⟼ ' + ML.valText(v) + '\n').join(''),
    meth: {isKey(a) { const ks = dList(a[1]), r = zeros(sizeOf(a[1])[0], ks.length === 1 ? 1 : sizeOf(a[1])[1], 'l'); if (ks.length === 1) return bool(a[0].d.has(dKey(ks[0]))); ks.forEach((k, i) => { r.re[i] = a[0].d.has(dKey(k)) ? 1 : 0; }); return r; }, keys(a) { return dJoin([...a[0].d.values()].map(e => e[0]), a[0].d.size, 1); }, values(a) { if (a.length > 1) return NATIVE.get('dictionary').index.call(this, a[0], [a[1]]); return dJoin([...a[0].d.values()].map(e => e[1]), a[0].d.size, 1); }, lookup(a) { const e = a[0].d.get(dKey(a[1])); if (e) return e[1]; for (let i = 2; i + 1 < a.length; i += 2) if (/fallbackvalue/i.test(S(a[i]))) return a[i + 1]; E('MATLAB:dictionary:ScalarKeyNotFound', 'dictionary: anahtar yok.'); }, numEntries(a) { return num(a[0].d.size); }, isConfigured(a) { return bool(a[0].d.size > 0); }, insert(a) { const o = clone(a[0]); o.d = new Map(o.d); dSet(o, a[1], a[2]); return o; }, remove(a) { const o = clone(a[0]); o.d = new Map(o.d); for (const k of dList(a[1])) o.d.delete(dKey(k)); return o; }, numel(a) { return num(a[0].d.size); }, length(a) { return num(a[0].d.size); }}});

  /* ---- bütün nesnelerde çalışan genel yöntemler ---- */
  function fire(it, o, ev, name, data) { if (!o.lst) return []; for (const l of o.lst.slice()) { if (l.ev !== ev || l.h.deleted || !isTrue(l.h.p.Enabled) || l.busy) continue; l.busy = true; try { let src = o, d = data; if (/^P(ost|re)Set:/.test(ev)) { src = structOf({Name: str(name), DefiningClass: str(o.obj)}); d = mk(it, 'event.EventData', {Source: src, EventName: str(ev.split(':')[0])}); d.dyn = new Set(['AffectedObject']); d.p.AffectedObject = o; } else if (!d) d = mk(it, 'event.EventData', {Source: o, EventName: str(ev)}); else { d.p.Source = o; d.p.EventName = str(ev); } it.callFunctionValue(l.h.p.Callback, [src, d], 0); } finally { l.busy = false; } } }
  const cls = o => o.cls, objList = o => o.arr ? o.v : [o];
  const GEN = {
    addlistener(a) { const o = a[0]; let ev = S(a[1]), cb = a[2]; if (a.length > 3) { ev = S(a[2]) + ':' + S(a[1]); cb = a[3]; if (!cls(o).props.has(S(a[1]))) noMember(o, S(a[1])); } else if (!cls(o).allEvents.has(ev) && ev !== 'ObjectBeingDestroyed') E('MATLAB:class:InvalidEvent', `'${o.obj}' sınıfında '${ev}' olayı tanımlı değil.`); const h = mk(this, 'event.listener', {Source: o, EventName: str(ev), Callback: cb}); (o.lst || (o.lst = [])).push({ev, h}); return h; },
    notify(a) { const ev = S(a[1]); for (const o of objList(a[0])) { if (!cls(o).allEvents.has(ev)) E('MATLAB:class:InvalidEvent', `'${o.obj}' sınıfında '${ev}' olayı tanımlı değil.`); fire(this, o, ev, null, a[2]); } },
    delete(a) { for (const o of objList(a[0])) { if (!cls(o).handle || o.deleted) continue; if (o.lst) fire(this, o, 'ObjectBeingDestroyed'); o.deleted = true; } }, isvalid(a) { const r = zeros(a[0].r, a[0].c, 'l'); objList(a[0]).forEach((o, i) => { r.re[i] = o.deleted ? 0 : 1; }); return r; },
    copy(a) { const f = o => { if (!cls(o).mro.some(k => k.name === 'matlab.mixin.Copyable')) E('MATLAB:UndefinedFunction', `'copy' için sınıf matlab.mixin.Copyable'dan türemeli.`); const n = Object.assign({}, o, {p: Object.assign(Object.create(null), o.p), id: HID++, lst: null, _o: undefined}); n.tok = -n.id; for (const k in n.p) if (n.p[k]) n.p[k]._o = null; return n; }; return a[0].arr ? Object.assign({}, a[0], {v: a[0].v.map(f)}) : f(a[0]); },
    properties(a, no) { const l = visible(cls(a[0])).map(p => p.name); if (no) return cellCol(l.map(str)); this.out(`\n${a[0].obj} sınıfının özellikleri:\n\n` + l.map(x => '    ' + x + '\n').join('') + '\n'); }, methods(a, no) { const l = [...methodNames(cls(a[0]))].filter(n => accOf(findM(cls(a[0]), n).attrs, 'access') === 'public').sort(); if (no) return cellCol(l.map(str)); this.out(`\n${a[0].obj} sınıfının yöntemleri:\n\n` + l.map(x => '    ' + x + '\n').join('') + '\n'); }, events(a, no) { const l = [...cls(a[0]).allEvents]; if (no) return cellCol(l.map(str)); this.out(l.map(x => '    ' + x + '\n').join('')); },
    isprop(a) { return bool(cls(a[0]).props.has(S(a[1])) || !!(a[0].dyn && a[0].dyn.has(S(a[1])))); }, ismethod(a) { return bool(!!findM(cls(a[0]), S(a[1]))); }, fieldnames(a) { return cellCol(visible(cls(a[0])).map(p => str(p.name))); }, isfield() { return bool(false); }, isobject() { return bool(true); }, isstruct() { return bool(false); }, metaclass(a) { return metaOf(this, cls(a[0])); },
    struct(a) { return {sa: true, r: 1, c: objList(a[0]).length, v: objList(a[0]).map(o => { const q = Object.create(null); for (const k in o.p) { q[k] = o.p[k]; if (q[k]) q[k]._o = null; } return q; })}; }, isequal(a) { const eq = (x, y) => x === y || !!(x && y && x.uo && y.uo && x.obj === y.obj && !x.arr && !y.arr && (x.enumName || y.enumName ? x.enumName === y.enumName : Object.keys(x.p).every(k => x.p[k] === y.p[k] || (x.p[k] && x.p[k].uo ? eq(x.p[k], y.p[k]) : isTrue(B.isequal.call(this, [x.p[k], y.p[k]])))))) || !!(x && y && x.arr && y.arr && x.v.length === y.v.length && x.v.every((q, i) => eq(q, y.v[i]))); return bool(a.slice(1).every(y => eq(a[0], y))); },
    eq(a) { return ML.uoBin(this, '==', a[0], a[1]); }, ne(a) { return ML.uoBin(this, '~=', a[0], a[1]); }, char(a) { const l = objList(a[0]).map(o => str(enumName(o))); return l.length === 1 ? l[0] : B.char.call(this, [cellCol(l)], 1); }, string(a) { return nS(toStrArr(a[0])); }, cellstr(a) { return cellOfStr(toStrArr(a[0])); }, double(a) { return uoNum(a[0]); }, horzcat: a => ML.hcat(a), vertcat: a => ML.vcat(a), cat: a => a[0].re[0] === 1 ? ML.vcat(a.slice(1)) : ML.hcat(a.slice(1)),
    get(a) { if (a.length === 1) return structOf(Object.fromEntries(visible(cls(a[0])).map(p => [p.name, getProp(this, a[0], p.name, null)]))); return getProp(this, a[0], S(a[1]), null) || noMember(a[0], S(a[1])); }, set(a) { let o = a[0]; for (let i = 1; i + 1 < a.length; i += 2) o = ML.uoSetPath(this, o, S(a[i]), [{k: 'field'}], 0, a[i + 1], null, o._o); return o; },
  };
  B.enumeration = function (a, no) { const c = a[0] && a[0].uo ? a[0].cls : findCls(this, S(a[0])); if (!c || !c.enumAst) E('MATLAB:enumeration', 'Sıralama sınıfı bulunamadı.'); const v = [...enumVals(this, c).values()]; if (no) return [mkObj(c, v.length, 1, v), cellCol(v.map(o => str(o.enumName)))]; this.out(`\n${c.name} sınıfının üyeleri:\n\n` + v.map(o => '    ' + o.enumName + '\n').join('') + '\n'); };
  const byName = nm => function (a, no, sc) { const c = isTxt(a[0]) ? findCls(this, S(a[0])) : null; if (!c) { if (nm === 'isprop' || nm === 'ismethod') return bool(false); E('MATLAB:class', `${nm}: sınıf ya da nesne bekleniyordu.`); } link(this, c); return GEN[nm].call(this, [{uo: true, obj: c.name, cls: c, p: {}}, ...a.slice(1)], no, sc); }; for (const n of ['properties', 'methods', 'events', 'ismethod']) B[n] = byName(n); const isprop4 = B.isprop; B.isprop = function (a, no, sc) { return a[0] && a[0].gh && isprop4 ? isprop4.call(this, a, no, sc) : a[0] && a[0].gh ? bool(!!ML.ghGet && (() => { try { return ML.ghGet(this, a[0], S(a[1])) !== undefined; } catch (_) { return false; } })()) : byName('isprop').call(this, a, no, sc); };
  const isa3 = B.isa; B.isa = function (a, no) { const v = a[0], q = S(a[1]); if (v && v.uo) { if (this) link(this, v.cls); return bool(v.obj === q || (v.cls.mro || []).some(k => k.name === q) || (q === 'handle' && !!v.cls.handle) || (v.cls.numBase && isTrue(isa3.call(this, [v.val || zeros(1, 1), a[1]])))); } if (isStrArr(v)) return bool(q === 'string'); return isa3.call(this, a, no); };
  const isobj4 = B.isobject; B.isobject = a => a[0] && a[0].uo ? bool(true) : isobj4(a); B.ishandle_ = null; delete B.ishandle_;
  const exist4 = B.exist; B.exist = function (a, no, sc) { const n = S(a[0]); if (!this.hasVar(sc, n) && (this.classes.has(n) || NATIVE.has(n)) && (a.length < 2 || S(a[1]) === 'class')) return num(8); return exist4.call(this, a, no, sc); };
  const clear4 = B.clear; B.clear = B.clearvars = function (a, no, sc) {
    const w = a.map(S), gone = v => { if (v && v.uo && v.obj === 'onCleanup') { const m = NATIVE.get('onCleanup').methods.get('delete'); m.native.call(this, [v]); } };
    if (!w.length || w[0] === 'all' || w[0] === 'variables' || w[0] === '-all') { const vs = [...sc.vars.values()]; if (w[0] === 'all' || w[0] === '-all') this.persist.clear(); sc.vars.clear(); sc.tok.clear(); vs.forEach(gone); return; }
    if (w[0] === 'classes' || w[0] === 'functions') { this.persist.clear(); if (w[0] === 'classes') { sc.vars.clear(); sc.tok.clear(); } return; } if (w[0] === 'global') { for (const n of w.slice(1).length ? w.slice(1) : [...this.globalVars.keys()]) { this.globalVars.delete(n); if (sc.globals) sc.globals.delete(n); } return; }
    let ex = w.includes('-except'), rx = w.includes('-regexp'); const names = w.filter(x => x[0] !== '-'), re = names.map(n => rx ? new RegExp(n) : new RegExp('^' + n.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$'));
    for (const n of [...sc.vars.keys()]) if (re.some(r => r.test(n)) !== ex) { const v = sc.vars.get(n); sc.vars.delete(n); sc.tok.delete(n); gone(v); } for (const n of names) for (const k of [...this.persist.keys()]) if (k.endsWith('/' + n)) this.persist.delete(k);
  };
  // arrayfun / cellfun: nesne ve string dizileri eleman eleman; diğerleri eski yol
  const arrayfun3 = B.arrayfun; B.arrayfun = function (a, no, sc) { if (a.length < 2) return arrayfun3.call(this, a, no, sc);
    const opt = a.findIndex((x, i) => i > 0 && isTxt(x) && /^(UniformOutput|ErrorHandler)$/.test(S(x))), ins = a.slice(1, opt < 0 ? undefined : opt), rest = opt < 0 ? [] : a.slice(opt); let nd = null;
    const cs = ins.map(x => { if (x instanceof M && !x.s) { if (x.nd) nd = x.nd; return {cell: true, r: x.r, c: x.c, v: Array.from(x.re, (_, i) => new M(1, 1, Float64Array.of(x.re[i]), x.im ? Float64Array.of(x.im[i]) : null, x.t))}; } if (isCell(x)) return {cell: true, r: x.r, c: x.c, v: x.v.map(e => ({cell: true, r: 1, c: 1, v: [e]}))}; if (isSA(x)) return {cell: true, r: x.r, c: x.c, v: x.v.map(e => ({sa: true, r: 1, c: 1, v: [e]}))}; if (x.arr || x.uo || x.s) { const q = asArr(x); return {cell: true, r: q.r, c: q.c, v: elems(q)}; } const n = x.r * x.c; return {cell: true, r: x.r, c: x.c, v: Array.from({length: n}, (_, i) => ML.objIndex(this, x, [num(i + 1)]))}; });
    const r = B.cellfun.call(this, [a[0], ...cs, ...rest], no, sc); if (nd) (Array.isArray(r) ? r : [r]).forEach(m => { if (m instanceof M) ML.setDims(m, nd); }); return r; };
  const cellfun3 = B.cellfun; B.cellfun = function (a, no, sc) {   // UniformOutput: tek eleman string / nesne sonuçları dizi olur
    const ui = a.findIndex((x, i) => i > 0 && isTxt(x) && /^UniformOutput$/i.test(S(x))); if (ui > 0 && !isTrue(a[ui + 1])) return cellfun3.call(this, a, no, sc);
    const r = cellfun3.call(this, [...a.filter((_, i) => i !== ui && i !== ui + 1 || ui < 0), str('UniformOutput'), bool(false)], no, sc); const L = Array.isArray(r) ? r : r === undefined ? [] : [r];
    return L.map(c => { if (!isCell(c)) return c; const v = c.v; if (!v.length) return zeros(c.r, c.c); if (v.every(x => isStrAny(x) && asArr(x).v.length === 1)) return mkStr(c.r, c.c, v.map(x => asArr(x).v[0])); if (v.every(x => x && x.uo && !x.arr)) return mkObj(v[0].cls, c.r, c.c, v); const o = zeros(c.r, c.c); let im = null; v.forEach((x, i) => { if (!(x instanceof M) || x.re.length !== 1) E('MATLAB:cellfun:NotAScalarOutput', `İşlev tek eleman döndürmeli (${i + 1}. eleman: ${x ? sizeOf(x).join('×') + ' ' + classOf(x) : '?'}); 'UniformOutput', false deneyin.`); o.re[i] = x.re[0]; if (x.im) { im = im || new Float64Array(v.length); im[i] = x.im[0]; } o.t = x.t; }); o.im = im; return o; }); };
  B.evalc = function (a, no, sc) { let s = ''; const sv = this.out; this.out = (t, k) => { if (k !== 'clc') s += t; }; try { ML.evalString(this, S(a[0]), sc, 0); } catch (e) { if (a.length < 2 || !(e instanceof MLError)) throw e; ML.evalString(this, S(a[1]), sc, 0); } finally { this.out = sv; } return str(s); };
  B.import = function (a) { this.imports = this.imports || new Set(); for (const x of a) this.imports.add(S(x)); }; B.isStringScalar_ = null; delete B.isStringScalar_;
  B.func2str = a => str(ML.fhText(a[0]).replace(/^@(?!\()/, ''));
  B.functions = a => structOf({function: str(ML.fhText(a[0]).replace(/^@(?!\()/, '')), type: str(a[0].src ? 'anonymous' : a[0].fobj ? (a[0].fscope ? 'nested' : 'scopedfunction') : 'simple'), file: str(''), workspace: cellRow([{sa: true, r: 1, c: 1, v: [Object.assign(Object.create(null), a[0].env ? Object.fromEntries(a[0].env) : {})]}])});
  B.orderfields = (a, no) => { const s = a[0], ks = s.v.length ? Object.keys(s.v[0]) : []; let o; if (a.length === 1) o = ks.slice().sort((x, y) => x.toLowerCase() < y.toLowerCase() ? -1 : 1); else if (isSA(a[1])) o = Object.keys(a[1].v[0]); else if (isCell(a[1])) o = a[1].v.map(S); else o = Array.from(a[1].re, k => ks[k - 1]); const r = {sa: true, r: s.r, c: s.c, v: s.v.map(e => { const q = Object.create(null); for (const k of o) { if (!(k in e)) E('MATLAB:orderfields', `orderfields: '${k}' alanı yok.`); q[k] = e[k]; if (q[k]) q[k]._o = null; } return q; })}; return no > 1 ? [r, colv(o.map(k => ks.indexOf(k) + 1))] : r; };
  const nargErr = (sc, k, lo, hi) => { if (k < lo) E('MATLAB:narginchk:notEnoughInputs', 'Yetersiz giriş argümanı.'); if (k > hi) E('MATLAB:narginchk:tooManyInputs', 'Çok fazla giriş argümanı.'); };
  B.narginchk = (a, no, sc) => nargErr(sc, sc.nargin, a[0].re[0], a[1].re[0]); B.nargoutchk = (a, no, sc) => { if (sc.nargout < a[0].re[0]) E('MATLAB:nargoutchk:notEnoughOutputs', 'Yetersiz çıktı argümanı.'); if (sc.nargout > a[1].re[0]) E('MATLAB:nargoutchk:tooManyOutputs', 'Çok fazla çıktı argümanı.'); };
  const nargin3 = B.nargin; B.nargin = function (a, no, sc) { if (a.length) { const f = isFH(a[0]) ? a[0].fobj || this.funcs.get(a[0].name) : this.funcs.get(S(a[0])); if (isFH(a[0]) && a[0].src) return num(a[0].params.includes('varargin') ? -a[0].params.length : a[0].params.length); if (!f) E('MATLAB:narginout:functionDoesnotExist', 'nargin: işlev bulunamadı.'); return num(f.ins.includes('varargin') ? -f.ins.length : f.ins.length); } return nargin3.call(this, a, no, (() => { let s = sc; while (s && !s.fn && s.home) s = s.home; return s || sc; })()); };
  // yapı dizisi alanına toplu atama: [s.a] = deal(…)
  const expandLhs2 = ML.Interp.prototype.expandLhs;
  ML.Interp.prototype.expandLhs = function (lhs, sc) {
    if (lhs.some(l => l.t === 'field' && !l.dyn && (l.a.t === 'id' || (l.a.t === 'call' && l.a.f.t === 'id')))) {
      const out = []; for (const l of lhs) { const root = l.t === 'field' ? (l.a.t === 'id' ? l.a : l.a.t === 'call' && l.a.f.t === 'id' ? l.a.f : null) : null, v = root && this.hasVar(sc, root.n) ? this.getVar(sc, root.n) : null; if (!v || !(isSA(v) || (v.uo && v.arr)) || (l.a.t === 'id' && v.v.length === 1)) { out.push(l); continue; } let ix; if (l.a.t === 'id') ix = v.v.map((_, i) => i); else { if (l.a.args.length !== 1) { out.push(l); continue; } const idx = this.evalIdx(l.a.args, v, sc)[0]; ix = Array.from(ML.idxList(idx, v.v.length)); if (ix.length === 1) { out.push(l); continue; } } for (const i of ix) out.push({t: 'field', a: {t: 'call', f: root, args: [{t: 'num', v: i + 1}], line: l.line}, name: l.name, line: l.line}); } lhs = out;
    }
    return expandLhs2.call(this, lhs, sc);
  };
  // yapı dizisi büyürken bütün elemanlar aynı alanlara sahip olur (eksikler [])
  const setPath2 = ML.Interp.prototype.setPath;
  ML.Interp.prototype.setPath = function (cur, accs, i, rhs, sc, tok) { const r = setPath2.call(this, cur, accs, i, rhs, sc, tok); if (isSA(r) && r.v.length > 1 && accs[i].k === 'paren') { const f = new Set(); for (const o of r.v) for (const k in o) f.add(k); if (r.v.some(o => Object.keys(o).length !== f.size)) for (let q = 0; q < r.v.length; q++) { const o = r.v[q]; for (const k of f) if (!(k in o)) o[k] = empty(); } } return r; };
  Object.assign(ML, {tagS, mkStr, toStrArr, isStrArr, isStrAny, asArr, elems, structOf, cellRow, cellCol, findCls, linkCls: link, methodNames, visibleProps: visible, findMethod: findM, pats, ndCat, nativeObj: mk, STR_RAW, STR_EL, STR_POS, GEN});
})(MLAB);
