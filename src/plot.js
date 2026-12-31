/* Grafik motoru: Canvas, MATLAB benzeri etkileşim, büyük veri için min/max inceltme */
// birbirinden kolay ayırt edilen 12 renk (açık ve koyu temada okunur); ton aralıkları geniş tutuldu
// ilk yedisi MATLAB'ın varsayılan renk sırası (ColorOrder)
const PAL = ['#0072BD', '#D95319', '#EDB120', '#7E2F8E', '#77AC30', '#4DBEEE', '#A2142F', '#000000', '#E377C2', '#8C564B', '#00A087', '#7F7F7F'];
const DASHES = [[], [7, 4], [2, 3], [9, 3, 2, 3]];
// aynı alt grafikte otomatik renkli izler farklı renk alır; 12 renk bitince kesikli / noktalı çizgi devreye girer
function distinctColors(ax) {
  for (const t of ax.traces) if (!t._sq) t._sq = ++distinctColors.n;
  const used = new Map(); for (const t of ax.traces) if (!t.autoColor) used.set(t.color + '|' + (t.dash || []).join(','), 1);
  let k = 0;
  for (const t of ax.traces.slice().sort((a, b) => a._sq - b._sq)) {   // ekleme sırası: katman sırası değişince renkler değişmez
    if (!t.autoColor) continue;
    let key = t.color + '|' + (t.dash || []).join(',');
    if (used.has(key) || !PAL.includes(t.color)) {
      for (; k < PAL.length * DASHES.length; k++) { const c = PAL[k % PAL.length], d = DASHES[Math.floor(k / PAL.length)], kk = c + '|' + d.join(','); if (!used.has(kk)) { t.color = c; t.dash = d.length ? d : null; key = kk; break; } }
    }
    used.set(key, 1);
  }
}
distinctColors.n = 0;
const THEMES = {
  light: {bg: '#ffffff', fig: '#f0f0f0', fg: '#262626', axis: '#262626', grid: '#dfdfdf', minor: '#efefef', muted: '#5f6368', box: '#ffffff', sel: '#d62728', acc: '#0072BD', del: '#9aa0a6', rst: '#2e7d32', val: '#0072BD', dtb: '#8c8c8c'},
  dark: {bg: '#16191d', fig: '#0f1114', fg: '#e6e8eb', axis: '#aab0b8', grid: '#2c3137', minor: '#22262b', muted: '#8b929b', box: '#1e2227', sel: '#ff6b6b', acc: '#3b9ae1', del: '#6b7280', rst: '#4caf50', val: '#5fb0f0', dtb: '#6b7280'}
};
// lejant / imleç için kısa ad: kanal yolunun son parçası; aynı alt grafikte çakışırsa gerektiği kadar önceki parça, yine çakışırsa dosya adı eklenir
// Ad yolu "/" (telemetri, TDMS, DXD) ya da "." (.mat yapıları: B.obc.sicaklik) ile ayrılır; "3.5" gibi sayı içindeki nokta ayırmaz.
// Spektrum / SRS izi kaynağı olan zaman izinin kanalını kullanır; yinelenen adlara eklenen " · dosya" eki kısaltmada atılır (gerekirse sonda eklenir)
const pathSplit = s => s.split(/\/|\.(?=[^\d\s.])/).filter(Boolean);
// kanal adında son parçanın başladığı yer: özgün yol korunmuşsa onun ardı, değilse grup önekinin ardı
function pathHead(ch) {
  const nm = ch.name, o = ch.origName || nm, r = ch.rest || nm, op = /\s/.test(o) && o.endsWith(r) ? o.length - r.length : o.length - (pathSplit(o).pop() || o).length;
  if (op > 0 && nm.length > op && nm.startsWith(o.slice(0, op))) return op; return nm.endsWith(r) ? nm.length - r.length : 0;
}
function labelParts(t) {
  const ch = t.ch || (t.srcTr && t.srcTr.ch), sfx = !t.ch && t.sfx && t.label.endsWith(t.sfx) ? t.sfx : ''; let s = sfx ? t.label.slice(0, -sfx.length) : t.label;
  if (!ch) return t.unvCh && !/\s/.test(s) ? s.split('/') : [t.label];
  if (ch.name && s.startsWith(ch.name + ' · ')) s = ch.name; let P;
  // adı değiştirilmiş kanal: yazılan ad bölünmez (boşluk, nokta, / içerebilir); yalnız önündeki yol ayrılır
  if (ch.origName && ch.origName !== ch.name && s === ch.name) { const k = pathHead(ch); P = pathSplit(s.slice(0, k)).concat(s.slice(k)); }
  else if (!/\s/.test(s)) P = pathSplit(s);
  else { const r = ch.rest, k = s.length - (r || '').length; P = r && s === ch.name && s.endsWith(r) && k > 1 && /[\/.]/.test(s[k - 1]) ? pathSplit(s.slice(0, k - 1)).concat(r) : [s]; }   // boşluklu ad: yalnız grup öneki ayrılır
  if (!P.length) P = [s]; P[P.length - 1] += sfx; P.src = s + sfx; return P;
}
function shortLabels(traces) {
  const out = new Map(), parts = new Map(), lvl = new Map();
  for (const t of traces) { const sp = labelParts(t); parts.set(t, sp); lvl.set(t, 1); }
  for (let it = 0; it < 8; it++) {
    const cnt = new Map(); for (const t of traces) { const sp = parts.get(t), k = lvl.get(t), v = sp.src ? sp.src.slice(-(sp.slice(-k).reduce((n, q) => n + q.length + 1, -1))) : sp.slice(-k).join('/'); out.set(t, v); cnt.set(v, (cnt.get(v) || 0) + 1); }
    let more = false; for (const t of traces) if (cnt.get(out.get(t)) > 1 && lvl.get(t) < parts.get(t).length && traces.some(q => q !== t && out.get(q) === out.get(t) && parts.get(q).join('/') !== parts.get(t).join('/'))) { lvl.set(t, lvl.get(t) + 1); more = true; }
    if (!more) break;
  }
  const cnt = new Map(); for (const t of traces) cnt.set(out.get(t), (cnt.get(out.get(t)) || 0) + 1);
  for (const t of traces) if (cnt.get(out.get(t)) > 1) { const c = t.ch || (t.srcTr && t.srcTr.ch), f = c && c.file; out.set(t, out.get(t) + ' · ' + (f ? (typeof fileShort === 'function' ? fileShort(f) : f.name || '') : '')); }
  return out;
}
// etiket yeri: adaylardan alt grafik içinde kalan ve lejant / diğer etiketlerle en az örtüşeni (lejant örtüşmesi daha ağır sayılır)
function placeBox(cand, bw, bh, r, lg, others) {
  const ov = (a, q) => q ? Math.max(0, Math.min(a[0] + bw, q.x + q.w) - Math.max(a[0], q.x)) * Math.max(0, Math.min(a[1] + bh, q.y + q.h) - Math.max(a[1], q.y)) : 0;
  let best = null, bs = Infinity;
  for (const a of cand) { const out = a[0] < r.x || a[0] + bw > r.x + r.w || a[1] < r.y || a[1] + bh > r.y + r.h; const sc = (out ? 1e9 : 0) + 3 * ov(a, lg) + others.reduce((t, q) => t + ov(a, q), 0); if (sc < bs) { bs = sc; best = a; } }
  return best;
}
function curTheme() { return document.documentElement.dataset.theme === 'dark' ? THEMES.dark : THEMES.light; }

function niceNum(r, round) {
  const e = Math.floor(Math.log10(r)), f = r / Math.pow(10, e); let n;
  if (round) n = f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10; else n = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return n * Math.pow(10, e);
}
// adım: aralık / en çok etiket sayısından büyük en küçük 1·2·5 × 10ⁿ; görünür aralıkta en az 3 etiket kalana dek küçültülür
// (eskiden aralık önce yukarı yuvarlanıyordu: dar alt grafikte ±40 için adım 50 → yalnız "0" görünüyordu)
function niceTicks(lo, hi, max) {
  if (!(hi > lo)) return {ticks: [lo], step: 1};
  max = Math.max(2, max);
  const raw = (hi - lo) / max, e0 = Math.floor(Math.log10(raw)), M = [1, 2, 5];
  let e = e0, k = M.findIndex(m => m * Math.pow(10, e) >= raw * (1 - 1e-9)); if (k < 0) { k = 0; e++; }
  const stp = () => M[k] * Math.pow(10, e), cnt = st => Math.floor(hi / st + 1e-9) - Math.ceil(lo / st - 1e-9) + 1;
  for (let g = 0; g < 6 && cnt(stp()) < Math.min(3, max); g++) { if (--k < 0) { k = 2; e--; } }
  const step = stp();
  const out = []; const s = Math.ceil(lo / step - 1e-9) * step;
  for (let v = s, k = 0; v <= hi + step * 1e-9 && k < 200; v = s + (++k) * step) out.push(+v.toPrecision(12));
  return {ticks: out, step};
}
function fmtTick(v, step) {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e6 || a < 1e-4) return v.toExponential(1).replace('e+', 'e');
  const dec = Math.min(8, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)));
  return v.toFixed(dec);
}
function fmtNum(v, d = 5) { if (!isFinite(v)) return String(v); const a = Math.abs(v); if (a !== 0 && (a >= 1e7 || a < 1e-4)) return v.toExponential(d - 2); return +v.toPrecision(d) + ''; }
function logTicks(lo, hi) {
  const out = [], minor = []; if (!(lo > 0) || !(hi > lo) || !isFinite(hi) || Math.log10(hi / lo) > 400) return {ticks: out, minor};
  for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) {
    out.push(Math.pow(10, e));
    for (let m = 2; m < 10; m++) minor.push(m * Math.pow(10, e));
  }
  return {ticks: out, minor};
}
function fmtLog(v) { if (v >= 1000 && v < 1e6) return (v / 1000) + 'k'; if (v >= 1e6) return (v / 1e6) + 'M'; return +v.toPrecision(3) + ''; }


/* ---------- Canvas2D -> SVG kaydedici: Plot/SpecView aynı çizim koduyla vektör çıktı üretir ---------- */
class SvgCtx {
  constructor(W, H) {
    this.W = W; this.H = H; this.o = []; this.cid = 0; this._m = document.createElement('canvas').getContext('2d');
    this.fillStyle = '#000'; this.strokeStyle = '#000'; this.lineWidth = 1; this.font = '10px sans-serif'; this.textAlign = 'start'; this.textBaseline = 'alphabetic'; this.globalAlpha = 1; this.lineJoin = 'miter'; this.imageSmoothingEnabled = true;
    this.dash = []; this.tf = [1, 0, 0, 1, 0, 0]; this.stack = []; this.open = 0; this.d = '';
  }
  static esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  _n(v) { return +v.toFixed(2); }
  _p(x, y) { const m = this.tf; return [this._n(m[0] * x + m[2] * y + m[4]), this._n(m[1] * x + m[3] * y + m[5])]; }
  save() { this.stack.push({st: [this.fillStyle, this.strokeStyle, this.lineWidth, this.font, this.textAlign, this.textBaseline, this.globalAlpha, this.lineJoin, this.dash, this.tf.slice()], open: this.open}); this.open = 0; }
  restore() { for (let i = 0; i < this.open; i++) this.o.push('</g>'); const e = this.stack.pop(); if (!e) return; [this.fillStyle, this.strokeStyle, this.lineWidth, this.font, this.textAlign, this.textBaseline, this.globalAlpha, this.lineJoin, this.dash, this.tf] = e.st; this.open = e.open; }
  setTransform(a, b, c, d, e, f) { this.tf = [a, b, c, d, e, f]; }
  _mul(a, b, c, d, e, f) { const m = this.tf; this.tf = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]]; }
  translate(x, y) { this._mul(1, 0, 0, 1, x, y); } scale(x, y) { this._mul(x, 0, 0, y, 0, 0); } rotate(a) { const c = Math.cos(a), s = Math.sin(a); this._mul(c, s, -s, c, 0, 0); }
  setLineDash(a) { this.dash = a || []; }
  beginPath() { this.d = ''; } closePath() { this.d += 'Z'; }
  moveTo(x, y) { const p = this._p(x, y); this.d += 'M' + p[0] + ' ' + p[1]; } lineTo(x, y) { const p = this._p(x, y); this.d += 'L' + p[0] + ' ' + p[1]; }
  rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
  arc(x, y, r, a0, a1) { const p0 = this._p(x - r, y), p1 = this._p(x + r, y), rr = this._n(r * Math.hypot(this.tf[0], this.tf[1])); this.d += `M${p0[0]} ${p0[1]}A${rr} ${rr} 0 1 0 ${p1[0]} ${p1[1]}A${rr} ${rr} 0 1 0 ${p0[0]} ${p0[1]}`; }
  clip() { const id = 'c' + (this.cid++); this.o.push(`<clipPath id="${id}"><path d="${this.d}"/></clipPath><g clip-path="url(#${id})">`); this.open++; }
  _col(c) { return c; }
  _stroke() { let a = `stroke="${this.strokeStyle}" stroke-width="${this._n(this.lineWidth * Math.hypot(this.tf[0], this.tf[1]))}" fill="none" stroke-linejoin="${this.lineJoin === 'round' ? 'round' : 'miter'}"`; if (this.dash.length) a += ` stroke-dasharray="${this.dash.join(' ')}"`; if (this.globalAlpha < 1) a += ` stroke-opacity="${this.globalAlpha}"`; return a; }
  _fill() { let a = `fill="${this.fillStyle}"`; if (this.globalAlpha < 1) a += ` fill-opacity="${this.globalAlpha}"`; return a; }
  stroke() { if (this.d) this.o.push(`<path d="${this.d}" ${this._stroke()}/>`); }
  fill() { if (this.d) this.o.push(`<path d="${this.d}" ${this._fill()} stroke="none"/>`); }
  fillRect(x, y, w, h) { const s = this.d; this.beginPath(); this.rect(x, y, w, h); this.fill(); this.d = s; }
  strokeRect(x, y, w, h) { const s = this.d; this.beginPath(); this.rect(x, y, w, h); this.stroke(); this.d = s; }
  measureText(t) { this._m.font = this.font; return this._m.measureText(t); }
  fillText(t, x, y) {
    const m = this.tf, anchor = {center: 'middle', right: 'end', end: 'end'}[this.textAlign] || 'start', bl = {top: 'hanging', middle: 'central', bottom: 'text-after-edge', hanging: 'hanging'}[this.textBaseline] || 'auto';
    this.o.push(`<text transform="matrix(${m.map(v => +v.toFixed(5)).join(' ')})" x="${this._n(x)}" y="${this._n(y)}" text-anchor="${anchor}" dominant-baseline="${bl}" style="font:${SvgCtx.esc(this.font)}" ${this._fill()}>${SvgCtx.esc(t)}</text>`);
  }
  drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh) {
    const kx = dw / sw, ky = dh / sh, a = this._p(dx - sx * kx, dy - sy * ky), url = img.toDataURL('image/png');
    this.o.push(`<image x="${a[0]}" y="${a[1]}" width="${this._n(img.width * kx)}" height="${this._n(img.height * ky)}" preserveAspectRatio="none" style="image-rendering:pixelated" href="${url}"/>`);
  }
  toString() { const close = '</g>'.repeat(this.open); return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${this.W}" height="${this.H}" viewBox="0 0 ${this.W} ${this.H}">\n${this.o.join('\n')}${close}\n</svg>\n`; }
}

const fmtHz = f => (f >= 1000 ? (f / 1000).toPrecision(4).replace(/\.?0+$/, '') + ' kHz' : (+f.toPrecision(5)) + ' Hz');
/* Grafik yazı boyutları (px; lejant hariç, onun kendi ayarı var): eksen adı, eksen değerleri, başlık, imleç / izleme kutuları ve
   grafik içi notlar. Ekranda ve PNG / SVG / rapor çıktısında aynıdır; kenar boşlukları yazıyla birlikte büyür (varsayılanda eski ölçüler). */
const FZ0 = {lab: 11, tick: 11, title: 12, box: 11, bold: false}, FZ = Object.assign({}, FZ0);
const FF = 'px system-ui,sans-serif', fzLab = () => (FZ.bold ? '600 ' : '') + FZ.lab + FF, fzTick = () => FZ.tick + FF, fzTitle = () => '600 ' + FZ.title + FF, fzBox = b => (b ? '600 ' : '') + FZ.box + FF, fzNote = p => Math.round(p * FZ.box / 11 * 10) / 10 + FF;
const fzM = () => { const t = FZ.tick / 11, l = FZ.lab / 11; return {L: Math.round(7 + 47 * t + 20 * l), LX: Math.round(13 * l), R2: Math.round(7 + 47 * t + 18 * l), RX: Math.round(10 * l), R: Math.max(18, Math.round(18 * t)), T: 10, TT: 14 + FZ.title, B: 18 + FZ.tick + FZ.lab, XL: 10 + FZ.tick, gx: 15 + FZ.tick, gl: 5 + FZ.lab, gt: 4 + FZ.title, dx: 90 * t, dy: 40 * t, e: Math.round(FZ.tick * .55)}; };
class Plot {
  constructor(canvas, opts = {}) {
    this.cv = canvas; this.opts = opts; this.mode = 'pan';
    this.axes = []; this.linkX = true; this.grid = true; this.legend = true; this.grms = {mode: 'off', dc: true};
    this.cursors = []; this.sel = null; this.playhead = null; this.hover = null;
    this.cursorOpt = {snap: 'off', max: 12}; this.crosshair = false; this.xhDir = 'v'; this.xhLab = true; this.xhPinLab = true; this.hoverY = null; this.xpins = []; this.pinLab = new Map(); this.hist = {back: [], fwd: []}; this._lastWheel = 0;
    this.xBounds = null; this.dirty = true; this.dpr = window.devicePixelRatio || 1;
    this.onChange = opts.onChange || (() => {}); this.onSelect = opts.onSelect || (() => {}); this.onHover = opts.onHover || (() => {});
    this.onNeedData = opts.onNeedData || (() => {}); this.onDraw = opts.onDraw || (() => {});
    this.W = 0; this.H = 0;
    this._bind();
    this._ro = new ResizeObserver(() => this.resize()); this._ro.observe(canvas.parentElement);
    this.resize();
  }
  addAxes(o = {}) {
    const ax = Object.assign({traces: [], xlim: [0, 1], ylim: [0, 1], yAuto: true, ylim2: [0, 1], yAuto2: true, ylabel2: '', xlog: false, ylog: false, ylabel: '', xlabel: '', title: '', active: 0}, o);
    if (this.axes.length && this.linkX) ax.xlim = this.axes[0].xlim.slice();
    this.axes.push(ax); this._hn = 0; this.invalidate(); return ax;
  }
  // ---------- çift Y ekseni: tr.yr = true olan izler sağ eksene (ax.ylim2, doğrusal) çizilir ----------
  hasRight(ax) { return ax.traces.some(t => t.yr); }
  _r(ax, fn) {   // sağ eksen bağlamında çalıştır: ylim/ylog geçici olarak sağ eksenin değerleri
    if (!ax.ylim2) ax.ylim2 = [0, 1];
    const yl = ax.ylim, lg = ax.ylog, ya = ax.yAuto; ax.ylim = ax.ylim2; ax.ylog = false; ax.yAuto = ax.yAuto2 !== false;
    try { return fn(); } finally { ax.ylim2 = ax.ylim; ax.yAuto2 = ax.yAuto; ax.ylim = yl; ax.ylog = lg; ax.yAuto = ya; }
  }
  // sol eksen değeri → aynı pikseldeki sağ eksen değeri
  leftToRight(ax, v) { const py = this.yPx(ax, v); return this._r(ax, () => this.pxY(ax, py)); }
  // ---------- görünüm geçmişi (Alt+← / Alt+→) ----------
  viewState() { return {axes: this.axes.slice(), v: this.axes.map(a => ({xl: a.xlim.slice(), yl: a.ylim.slice(), ya: a.yAuto, yl2: (a.ylim2 || [0, 1]).slice(), ya2: a.yAuto2 !== false}))}; }
  _sameView(p, q) { return p && q && p.axes.length === q.axes.length && p.axes.every((a, i) => a === q.axes[i]) && JSON.stringify(p.v) === JSON.stringify(q.v); }
  pushView() {
    if (!this.axes.length) return; const st = this.viewState(), b = this.hist.back;
    if (this._sameView(b[b.length - 1], st)) return;
    b.push(st); if (b.length > 100) b.shift(); this.hist.fwd = [];
  }
  _applyView(st) { st.axes.forEach((a, i) => { if (!this.axes.includes(a)) return; const v = st.v[i]; a.xlim = v.xl.slice(); a.ylim = v.yl.slice(); a.yAuto = v.ya; a.ylim2 = v.yl2.slice(); a.yAuto2 = v.ya2; }); this.invalidate(); this.onChange('view'); }
  viewBack() { const b = this.hist.back; while (b.length && !b[b.length - 1].axes.some(a => this.axes.includes(a))) b.pop(); if (!b.length) return false; const cur = this.viewState(); let st = b.pop(); if (this._sameView(st, cur) && b.length) st = b.pop(); this.hist.fwd.push(cur); this._applyView(st); return true; }
  viewFwd() { const f = this.hist.fwd; if (!f.length) return false; this.hist.back.push(this.viewState()); this._applyView(f.pop()); return true; }
  // Yeniden hesaplamada eksenler silinip yeniden kurulur (Spektrum, Dağılım): yatay çizgiler ve kutu yerleri aynı sıradaki,
  // aynı Y büyüklüğündeki eksene geri verilir. Y birimi / ölçeği değiştiyse değer anlamsız olacağından beklemede kalır
  _pinHold(ax, i) {
    const n = i + (this._hn || 0); this._hn = (this._hn || 0) + 1; if (!(ax.hpins && ax.hpins.length) && !(ax.pins && ax.pins.size)) return;
    this._hold = (this._hold || []).filter(q => q.i !== n || q.yl !== ax.ylabel); this._hold.push({i: n, src: ax.srcAx, yl: ax.ylabel, h: ax.hpins, p: ax.pins});
  }
  _pinTake() {
    this._hn = 0; if (!this._hold || !this._hold.length) return;
    this.axes.forEach((ax, i) => { if (!ax.traces.length || ax.hpins || ax.pins) return; const q = this._hold.find(z => z.yl === ax.ylabel && (z.src && ax.srcAx ? z.src === ax.srcAx : z.i === i)); if (!q) return; ax.hpins = q.h; ax.pins = q.p; this._hold = this._hold.filter(z => z !== q); });
  }
  removeAxes(ax) { const i = this.axes.indexOf(ax); if (i >= 0 && this.keepPins) this._pinHold(ax, i); if (i >= 0) this.axes.splice(i, 1); this.cursors = []; this.sel = null; if (this.active === ax) this.active = null; this.invalidate(); }
  invalidate() { if (this.dirty && this._raf) return; this.dirty = true; if (!this._raf) this._raf = requestAnimationFrame(() => { this._raf = null; this.draw(); }); }
  // Alt grafik sayısı maxVisible'ı aşınca ya da yükseklikler elle büyütülünce tuval görünür alandan uzun olur ve üst öğe kaydırılır.
  resize() {
    const p = this.cv.parentElement, w = p.clientWidth, hv = p.clientHeight;
    if (!w || !hv) return;
    // yuvarlama artığı (birkaç px) kaydırma çubuğu açtırmaz: çubuk açılıp kapanınca genişlik değişir ve görünüm titrer
    this.Hv = hv; const ch = this.contentH(hv, w), h = ch <= hv + 3 ? hv : Math.ceil(ch);
    let dpr = window.devicePixelRatio || 1; while (dpr > 1 && w * h * dpr * dpr > 6e7) dpr = Math.max(1, dpr / 1.5);   // çok uzun tuvalde bellek sınırı
    if (this.W === w && this.H === h && this.dpr === dpr && this.cv.width === Math.round(w * dpr)) { this.invalidate(); return; }
    this.dpr = dpr; this.W = w; this.H = h;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
    if (p.classList) p.classList.toggle('scrolly', h > hv + 1);
    this.invalidate();
  }
  // yerleşim ölçüleri: kenar boşlukları ve alt grafik yükseklikleri (hv: görünür yükseklik)
  // ortak x: "x eksenlerini eşle" açık, birden çok alt grafik ve hepsinde aynı x adı / ölçeği → MATLAB gibi yalnız sütunun en altındaki grafikte x değerleri ve adı
  xLabelOf(ax) { return ax.xlabel || this.opts.xlabel || 'Zaman (s)'; }
  xShared() { const A = this.axes; if (!this.linkX || A.length < 2) return false; const l = this.xLabelOf(A[0]), g = !!A[0].xlog; return A.every(a => this.xLabelOf(a) === l && !!a.xlog === g); }
  xLabelsDiffer() { return new Set(this.axes.map(a => this.xLabelOf(a))).size > 1; }
  margins() { const t = this.axes.some(a => a.title), sh = this.xShared(), m = fzM(), xg = sh ? 8 : m.gx + (this.xLabelsDiffer() ? m.gl : 0); return {L: m.L, R: this.axes.some(a => this.hasRight(a)) ? m.R2 : m.R, T: t ? m.TT : m.T, B: m.B, gap: xg + (t ? m.gt : 0)}; }
  // ---- ızgara: cols = 'auto' | 1..4; cellW / cellH: tüm alt grafiklerin çizim alanı boyutu (px, boş = otomatik) ----
  gridCols(W) {
    const n = this.axes.length; if (!n) return 1; const {L, R} = this.margins(), w = W || this.W || 800;
    let c = this.cols && this.cols !== 'auto' ? +this.cols : (this.cellW ? Math.floor(w / (this.cellW + L + R)) : 1);
    return Math.max(1, Math.min(4, c || 1, n));
  }
  rowsOf(cols) { const r = []; for (let i = 0; i < this.axes.length; i += cols) r.push(this.axes.slice(i, i + cols)); return r; }
  // satır yükseklikleri (hv: görünür yükseklik): görünür alana en çok maxVisible satır sığar, fazlası kaydırılır
  heights(hv, W) {
    const rows = this.rowsOf(this.gridCols(W)), n = rows.length; if (!n) return [];
    const {T, B, gap} = this.margins(), mv = this.maxVisible || 5;
    const rh = rows.map(r => this.cellH ? this.cellH : Math.max(0, ...r.map(a => a.hpx || 0))), rw = rows.map(r => Math.max(...r.map(a => a.hw || 1)));
    const fixed = rh.reduce((a, b) => a + b, 0), nf = rh.filter(v => !v).length; let tw = 0; rw.forEach((w, i) => { if (!rh[i]) tw += w; });
    const slots = Math.min(n, mv), availV = Math.max(60, hv - T - B - gap * (slots - 1) - this.xtraPx()), unit = availV / slots, flex = Math.max(60 * nf, availV - fixed);
    return rows.map((r, i) => rh[i] ? Math.max(50, rh[i]) : Math.max(50, n <= mv ? flex * rw[i] / (tw || 1) : unit * rw[i]));
  }
  contentH(hv, W) { if (!this.axes.length) return hv; const {T, B, gap} = this.margins(), hs = this.heights(hv, W); return T + B + gap * (hs.length - 1) + hs.reduce((a, b) => a + b, 0) + this.xtraPx(); }
  // xtra = {ax, px}: bu alt grafiğin satırının altına (eksen yazılarından sonra) boş şerit — ör. ses oynatma çubuğu
  xtraPx() { return this.xtra && this.axes.includes(this.xtra.ax) ? this.xtra.px : 0; }
  // içerik yüksekliği değiştiyse tuvali yeniden boyutlandır (alt grafik eklendi / kaldırıldı / elle boyutlandı)
  fitContent() { const p = this.cv.parentElement; if (!p || !this.Hv) return false; const ch = this.contentH(p.clientHeight, p.clientWidth), need = ch <= p.clientHeight + 3 ? p.clientHeight : Math.ceil(ch); if (need !== this.H || p.clientWidth !== this.W) { this.resize(); return true; } return false; }
  // ---------- yerleşim ----------
  layout(W, H) {
    const n = this.axes.length; if (!n) return;
    const {L, R, T, gap} = this.margins(), cols = this.gridCols(W), rows = this.rowsOf(cols), hs = this.heights(this.Hv && H === this.H ? this.Hv : H, W);
    let boxW = W / cols; if (this.cellW) boxW = Math.min(boxW, this.cellW + L + R);
    const off = cols > 1 || this.cellW ? Math.max(0, (W - cols * boxW) / 2) : 0;   // ızgara ortalanır
    let y = T;
    rows.forEach((row, ri) => { row.forEach((ax, c) => { const full = Math.max(50, boxW - L - R); ax.rect = {x: off + c * boxW + L, y, w: Math.max(50, full * Math.min(1, Math.max(0.2, ax.wfrac || 1))), h: hs[ri]}; ax.row = ri; ax.col = c; }); y += hs[ri] + gap + (this.xtra && row.includes(this.xtra.ax) ? this.xtra.px : 0); });
    // x değerleri / adı hangi alt grafikte yazılır: ortak x'te yalnız sütunun en altı; ayrı x'te her grafikte değerler, ad farklıysa her grafikte
    const sh = this.xShared(), dl = this.xLabelsDiffer();
    for (const ax of this.axes) { const bot = !this.axes.some(b => b.col === ax.col && b.row > ax.row); ax._xt = !sh || bot; ax._xl = bot || (!sh && dl); }
  }
  bounds() {
    let lo = Infinity, hi = -Infinity;
    for (const ax of this.axes) for (const tr of ax.traces) {
      const b = trBounds(tr); if (!b) continue; if (b[0] < lo) lo = b[0]; if (b[1] > hi) hi = b[1];
    }
    return isFinite(lo) ? [lo, hi] : null;
  }
  // Titreşim izleri için lejant ekini hesapla: " — 1.234 Grms" (DC çıkarılabilir; ölü noktalar ve NaN hariç)
  legendLabel(t, ax) { if (this.lgFull) return t.label; const vis = ax.traces.filter(q => !q.noLegend); if (!vis.includes(t)) return t.label; return shortLabels(vis).get(t) || t.label; }
  legendExtra(t, ax) {
    if (t.fixedExtra) return t.fixedExtra;
    const m = this.grms; if (!m || m.mode === 'off') return '';
    if (t.kind === 'xy') {   // spektrum izi: PSD/RMS/tepe genlik -> Grms (alan integrali)
      if (!t.raw || t.srcKind !== 'vib') return '';
      const f = t.x, y = t.raw, lo = m.mode === 'vis' ? ax.xlim[0] : -Infinity, hi = m.mode === 'vis' ? ax.xlim[1] : Infinity; let s = 0;
      for (let i = 0; i < f.length; i++) { if (m.dc && f[i] === 0) continue; if (f[i] < lo || f[i] > hi) continue; const v = y[i]; if (!isFinite(v)) continue; s += t.scale === 'psd' ? v * t.df : t.scale === 'amp' ? v * v / 2 : v * v; }
      return ' — ' + Math.sqrt(s).toPrecision(4) + ' Grms';
    }
    if (t.kind !== 'ts' || t.ch.kind !== 'vib' || !t.ch.data) return '';
    const ch = t.ch; let a = 0, b = ch.n;
    if (m.mode === 'vis') { a = Math.max(0, Math.floor(ch.timeIdx(ax.xlim[0]))); b = Math.min(ch.n, Math.ceil(ch.timeIdx(ax.xlim[1])) + 1); }
    const key = m.mode + ':' + a + ':' + b + ':' + ch.delCount + ':' + m.dc, c = t._grms;
    if (c && c.key === key) return c.txt;
    if (b - a > 2e5 && c && m.mode === 'vis') {   // etkileşim sırasında eski değeri göster, durulunca yeniden hesapla
      clearTimeout(t._gt); t._gt = setTimeout(() => { t._grms = {key, txt: this._grmsTxt(ch, a, b)}; this.invalidate(); }, 150); return c.txt;
    }
    t._grms = {key, txt: this._grmsTxt(ch, a, b)}; return t._grms.txt;
  }
  _grmsTxt(ch, a, b) {
    const [s, s2, n] = ch.sums(a, b);
    if (!n) return '';
    const mean = s / n, ms = this.grms.dc ? Math.max(0, s2 / n - mean * mean) : s2 / n;
    return ' — ' + Math.sqrt(ms).toPrecision(4) + ' Grms';
  }
  zoomOut(f = 2) {
    this.pushView();
    for (const ax of this.axes) {
      this.zoomX(ax, f, (ax.xlim[0] + ax.xlim[1]) / 2);
      if (!ax.yAuto) this.zoomY(ax, f, (ax.ylim[0] + ax.ylim[1]) / 2);
      if (this.hasRight(ax) && ax.yAuto2 === false) this.zoomY2(ax, f, (ax.ylim2[0] + ax.ylim2[1]) / 2);
    }
    this.invalidate(); this.onChange('view');
  }
  zoomIn() { this.zoomOut(0.5); }
  fitAll(xOnly) {
    this.pushView();
    const b = this.bounds();
    for (const ax of this.axes) {
      if (this.linkX || true) {
        let lo = Infinity, hi = -Infinity;
        const src = this.linkX ? this.axes : [ax];
        for (const a of src) for (const tr of a.traces) { const bb = trBounds(tr, a.xlog); if (!bb) continue; lo = Math.min(lo, bb[0]); hi = Math.max(hi, bb[1]); }
        if (isFinite(lo)) { if (hi <= lo) hi = lo + 1; ax.xlim = [lo, hi]; }
      }
      if (!xOnly) { ax.yAuto = true; ax.yAuto2 = true; }
    }
    this.invalidate(); this.onChange('view');
  }
  // ---------- dönüşümler ----------
  xPx(ax, x) { const r = ax.rect; if (ax.xlog) { const l0 = Math.log10(ax.xlim[0]), l1 = Math.log10(ax.xlim[1]); return r.x + (Math.log10(Math.max(x, 1e-300)) - l0) / (l1 - l0) * r.w; } return r.x + (x - ax.xlim[0]) / (ax.xlim[1] - ax.xlim[0]) * r.w; }
  yPx(ax, y) { const r = ax.rect; if (ax.yrev && !ax.ylog) return r.y + (y - ax.ylim[0]) / (ax.ylim[1] - ax.ylim[0]) * r.h; if (ax.ylog) { const l0 = Math.log10(ax.ylim[0]), l1 = Math.log10(ax.ylim[1]); return r.y + r.h - (Math.log10(Math.max(y, 1e-300)) - l0) / (l1 - l0) * r.h; } return r.y + r.h - (y - ax.ylim[0]) / (ax.ylim[1] - ax.ylim[0]) * r.h; }
  pxX(ax, px) { const r = ax.rect, f = (px - r.x) / r.w; if (ax.xlog) { const l0 = Math.log10(ax.xlim[0]), l1 = Math.log10(ax.xlim[1]); return Math.pow(10, l0 + f * (l1 - l0)); } return ax.xlim[0] + f * (ax.xlim[1] - ax.xlim[0]); }
  pxY(ax, py) { const r = ax.rect, f = ax.yrev && !ax.ylog ? (py - r.y) / r.h : 1 - (py - r.y) / r.h; if (ax.ylog) { const l0 = Math.log10(ax.ylim[0]), l1 = Math.log10(ax.ylim[1]); return Math.pow(10, l0 + f * (l1 - l0)); } return ax.ylim[0] + f * (ax.ylim[1] - ax.ylim[0]); }

  // ---------- çizim ----------
  draw() { if (this.fitContent && this.Hv && this.fitContent()) { /* boyut değişti, aynı karede çiz */ } this.dirty = false; const ctx = this.cv.getContext('2d'); ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); this.render(ctx, this.W, this.H, curTheme(), false); this.onDraw(); }
  render(ctx, W, H, T, forExport) {
    // dışa aktarma ekrandaki lejant kutusu / etiket yerleşimini bozmasın
    if (forExport) { const keep = this.axes.map(a => a._lgBox), kc = this._cbx; try { return this._render(ctx, W, H, T, true); } finally { this.axes.forEach((a, i) => { a._lgBox = keep[i]; }); this._cbx = kc; } }
    return this._render(ctx, W, H, T, false);
  }
  _render(ctx, W, H, T, forExport) {
    this._exp = !!forExport;
    ctx.fillStyle = forExport ? T.bg : (T.fig || T.bg); ctx.fillRect(0, 0, W, H);
    if (!this.axes.length) { ctx.fillStyle = T.muted; ctx.font = '14px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillText(this.opts.emptyText || 'Soldaki listeden bir kanalı çift tıklayın veya buraya sürükleyin', W / 2, H / 2); return; }
    this.layout(W, H);
    for (const ax of this.axes) { this.autoY(ax); this.drawAxes(ctx, ax, T, forExport); }
    // sabitlenen izleme çizgileri: dışa aktarmada da çizilir
    if (this.keepPins) this._pinTake();
    this._cbx = []; if (!forExport) this._pbx = []; for (const xp of this.xpins) this.drawCrosshair(ctx, T, xp, true);
    for (const ax of this.axes) for (const h of ax.hpins || []) this.drawHLine(ctx, T, ax, h, true);
    const hy = this.hoverY, hv = !forExport && this.crosshair && this.xhDir !== 'v' && hy && this.axes.includes(hy.ax) ? hy : null;   // yatay izleme: yalnız imlecin olduğu alt grafikte
    if (!forExport && this.crosshair && this.xhDir === 'h') { /* dikey çizgi yok */ }
    else if (!forExport && this.crosshair && this.hoverX != null && !this.xpins.some(xp => this.axes.some(ax => Math.abs(this.xPx(ax, xp) - this.xPx(ax, this.hoverX)) < 2))) this.drawCrosshair(ctx, T);
    else if (!forExport && this.hoverX != null && this.axes.length > 1 && this.linkX) { ctx.save(); ctx.strokeStyle = T.muted; ctx.setLineDash([2, 3]); for (const ax of this.axes) { const x = this.xPx(ax, this.hoverX), r = ax.rect; if (x >= r.x && x <= r.x + r.w) { ctx.beginPath(); ctx.moveTo(Math.round(x) + .5, r.y); ctx.lineTo(Math.round(x) + .5, r.y + r.h); ctx.stroke(); } } ctx.restore(); }
    if (hv && !(hv.ax.hpins || []).some(h => Math.abs(this._hY(hv.ax, h) - this._hY(hv.ax, hv)) < 2)) this.drawHLine(ctx, T, hv.ax, hv, false);
    this.drawOverlay(ctx, T, forExport);
  }
  autoY(ax) {
    if (this.hasRight(ax) && ax.yAuto2 !== false) this._r(ax, () => this._autoY(ax, true));
    if (ax.yAuto) this._autoY(ax, false);
  }
  _autoY(ax, right) {
    let lo = Infinity, hi = -Infinity;
    for (const tr of ax.traces) {
      if (!tr.visible || !!tr.yr !== right) continue;
      const mm = trYRange(tr, ax); if (!mm) continue;
      if (mm[0] < lo) lo = mm[0]; if (mm[1] > hi) hi = mm[1];
    }
    if (!isFinite(lo)) return;
    if (ax.ylog) { lo = Math.max(lo, 1e-300); if (hi <= lo) hi = lo * 10; const a = Math.log10(lo), b = Math.log10(hi), p = (b - a) * 0.05 || 0.5; ax.ylim = [Math.pow(10, a - p), Math.pow(10, b + p)]; return; }
    if (hi === lo) { const d = Math.abs(lo) * 0.05 || 1; lo -= d; hi += d; }
    const p = (hi - lo) * 0.05; ax.ylim = [lo - p, hi + p];
  }
  drawAxes(ctx, ax, T, forExport) {
    const r = ax.rect, fm = fzM(); ctx.save(); if (forExport || !this.domLegend || !this.legend) ax._lgBox = null;
    ctx.fillStyle = T.bg; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.font = fzTick(); ctx.textBaseline = 'middle';
    // ızgara + eksen etiketleri
    if (ax.eq && !ax.xlog && !ax.ylog) figEqual(ax, r);
    const ct = (v, l) => ({ticks: v, minor: [], step: v.length > 1 ? Math.abs(v[1] - v[0]) || 1 : 1, lab: l});
    const xt = ax.xtv || ax.xtl ? ct(ax.xtv || niceTicks(ax.xlim[0], ax.xlim[1], Math.max(3, Math.floor(r.w / fm.dx))).ticks, ax.xtl) : ax.xlog ? logTicks(ax.xlim[0], ax.xlim[1]) : niceTicks(ax.xlim[0], ax.xlim[1], Math.max(3, Math.floor(r.w / fm.dx)));
    const yt = ax.ytv || ax.ytl ? ct(ax.ytv || niceTicks(ax.ylim[0], ax.ylim[1], Math.max(3, Math.floor(r.h / fm.dy))).ticks, ax.ytl) : ax.ylog ? logTicks(ax.ylim[0], ax.ylim[1]) : niceTicks(ax.ylim[0], ax.ylim[1], Math.max(3, Math.floor(r.h / fm.dy)));
    ctx.lineWidth = 1;
    if (this.grid) {
      if (ax.xlog) { ctx.strokeStyle = T.minor; ctx.beginPath(); for (const v of xt.minor) { if (v < ax.xlim[0] || v > ax.xlim[1]) continue; const x = Math.round(this.xPx(ax, v)) + .5; ctx.moveTo(x, r.y); ctx.lineTo(x, r.y + r.h); } ctx.stroke(); }
      if (ax.ylog) { ctx.strokeStyle = T.minor; ctx.beginPath(); for (const v of yt.minor) { if (v < ax.ylim[0] || v > ax.ylim[1]) continue; const y = Math.round(this.yPx(ax, v)) + .5; ctx.moveTo(r.x, y); ctx.lineTo(r.x + r.w, y); } ctx.stroke(); }
      ctx.strokeStyle = T.grid; ctx.beginPath();
      for (const v of xt.ticks) { if (v < ax.xlim[0] || v > ax.xlim[1]) continue; const x = Math.round(this.xPx(ax, v)) + .5; ctx.moveTo(x, r.y); ctx.lineTo(x, r.y + r.h); }
      for (const v of yt.ticks) { if (v < ax.ylim[0] || v > ax.ylim[1]) continue; const y = Math.round(this.yPx(ax, v)) + .5; ctx.moveTo(r.x, y); ctx.lineTo(r.x + r.w, y); }
      ctx.stroke();
    }
    // izler
    ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    ax._lab = [];
    distinctColors(ax);
    for (const tr of this.zorder(ax)) { if (!tr.visible) continue; ctx.setLineDash(tr.dash || []); if (tr.yr) this._r(ax, () => drawTrace(ctx, tr, ax, this, T)); else drawTrace(ctx, tr, ax, this, T); ctx.setLineDash([]); }
    if (this.showDel) for (const tr of ax.traces) { if (!tr.visible || tr.kind !== 'ts' || !tr.ch || !tr.ch.del || !tr.ch.delCount || !tr.ch.data) continue; if (tr.yr) this._r(ax, () => drawDeleted(ctx, tr, ax, this, T)); else drawDeleted(ctx, tr, ax, this, T); }
    ctx.restore(); ctx.save();
    if (ax.noBox) { if (ax.title) { ctx.font = fzTitle(); ctx.fillStyle = T.fg; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(ax.title, r.x + r.w / 2, r.y - 1); } ctx.restore(); return; }
    // çerçeve ve tikler
    ctx.strokeStyle = T.axis; ctx.strokeRect(r.x + .5, r.y + .5, r.w, r.h);
    if (this.active === ax && this.axes.length > 1 && !forExport) { ctx.strokeStyle = T.acc; ctx.lineWidth = 2; ctx.strokeRect(r.x + 1, r.y + 1.5, r.w - 1, r.h - 1); ctx.lineWidth = 1; }
    ctx.fillStyle = T.fg; ctx.strokeStyle = T.axis; ctx.font = fzTick();
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.beginPath();
    // MATLAB gibi: kutu açık, tikler içe dönük ve dört kenarda
    const tl = Math.max(3, Math.min(6, Math.round(Math.min(r.w, r.h) * 0.012))), rt = this.hasRight(ax);
    for (const v of xt.ticks) { if (v < ax.xlim[0] || v > ax.xlim[1]) continue; const x = Math.round(this.xPx(ax, v)) + .5; ctx.moveTo(x, r.y + r.h); ctx.lineTo(x, r.y + r.h - tl); ctx.moveTo(x, r.y); ctx.lineTo(x, r.y + tl); }
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of yt.ticks) { if (v < ax.ylim[0] || v > ax.ylim[1]) continue; const y = Math.round(this.yPx(ax, v)) + .5; ctx.moveTo(r.x, y); ctx.lineTo(r.x + tl, y); if (!rt) { ctx.moveTo(r.x + r.w, y); ctx.lineTo(r.x + r.w - tl, y); } }
    ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    if (ax._xt !== false) for (const v of xt.ticks) { if (v < ax.xlim[0] || v > ax.xlim[1]) continue; ctx.fillText(xt.lab ? xt.lab[xt.ticks.indexOf(v) % xt.lab.length] : ax.xlog ? fmtLog(v) : fmtTick(v, xt.step), this.xPx(ax, v), r.y + r.h + 6); }
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    // uçtaki etiket kutunun içine kaydırılır: alt alta grafiklerde üsttekinin alt etiketiyle çakışmaz
    for (const v of yt.ticks) { if (v < ax.ylim[0] || v > ax.ylim[1]) continue; ctx.fillText(yt.lab ? yt.lab[yt.ticks.indexOf(v) % yt.lab.length] : ax.ylog ? fmtLog(v) : fmtTick(v, yt.step), r.x - 7, Math.max(r.y + fm.e, Math.min(r.y + r.h - fm.e, this.yPx(ax, v)))); }
    // başlık / eksen adı
    ctx.fillStyle = T.fg; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    if (ax.title) { ctx.font = fzTitle(); ctx.fillText(ax.title, r.x + r.w / 2, r.y - 1); ctx.font = fzTick(); }
    if (this.hasRight(ax)) {   // sağ Y ekseni
      const yt2 = niceTicks(ax.ylim2[0], ax.ylim2[1], Math.max(3, Math.floor(r.h / fm.dy))), Y2 = v => r.y + r.h - (v - ax.ylim2[0]) / (ax.ylim2[1] - ax.ylim2[0]) * r.h;
      ctx.strokeStyle = T.axis; ctx.beginPath();
      for (const v of yt2.ticks) { if (v < ax.ylim2[0] || v > ax.ylim2[1]) continue; const y = Math.round(Y2(v)) + .5; ctx.moveTo(r.x + r.w, y); ctx.lineTo(r.x + r.w + 4, y); }
      ctx.stroke(); ctx.fillStyle = T.fg; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      for (const v of yt2.ticks) { if (v < ax.ylim2[0] || v > ax.ylim2[1]) continue; ctx.fillText(fmtTick(v, yt2.step), r.x + r.w + 7, Math.max(r.y + fm.e, Math.min(r.y + r.h - fm.e, Y2(v)))); }
      const rc = ax.traces.find(t => t.yr && t.visible); if (rc) { ctx.fillStyle = rc.color; ctx.fillRect(r.x + r.w + 1, r.y, 2, r.h); }
      if (ax.ylabel2) { ctx.save(); ctx.fillStyle = T.muted; ctx.font = fzLab(); ctx.translate(r.x + r.w + fm.R2 - fm.RX, r.y + r.h / 2); ctx.rotate(Math.PI / 2); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(ax.ylabel2, 0, 0); ctx.restore(); }
    }
    ctx.fillStyle = T.muted; ctx.textBaseline = 'top'; ctx.font = fzLab();
    const xl = this.xLabelOf(ax);
    if (ax._xl !== false) ctx.fillText(xl, r.x + r.w / 2, r.y + r.h + fm.XL);
    if (ax.ylabel) { ctx.save(); ctx.translate(ax.col ? r.x - fm.L + fm.LX : fm.LX, r.y + r.h / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(ax.ylabel, 0, 0); ctx.restore(); }
    // gösterge
    if (this.legend && !ax.lgMin && (forExport || !this.domLegend)) {
      const vis = ax.traces.filter(t => t.visible && !t.noLegend); if (vis.length) {
        const fsz = {s: 9, m: 11, l: 14}[this.lgSize || 'm'], lh = Math.round(fsz * 1.45); ctx.font = fsz + 'px system-ui,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        const lbl = new Map(vis.map(t => [t, this.legendLabel(t, ax) + (t.yr ? ' (sağ Y)' : '') + this.legendExtra(t, ax)])); let wmax = 0; for (const t of vis) wmax = Math.max(wmax, ctx.measureText(lbl.get(t)).width);
        const cn = this.lgCorner || 'tr', bw = wmax + 42, bh = vis.length * lh + 6, lp = ax.lgPos || {dx: 0, dy: 0}, bx0 = cn[1] === 'l' ? r.x + 6 + lp.dx : r.x + r.w - bw - 6 + lp.dx, by0 = cn[0] === 'b' ? r.y + r.h - bh - 6 + lp.dy : r.y + 6 + lp.dy, bx = Math.max(r.x, Math.min(r.x + r.w - bw, bx0)), by = Math.max(r.y, Math.min(r.y + r.h - bh, by0));
        ax._lgBox = {x: bx, y: by, w: bw, h: bh}; ctx.fillStyle = T.box; ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = T.axis; ctx.strokeRect(bx + .5, by + .5, bw, bh);
        vis.forEach((t, i) => { const y = by + 3 + lh / 2 + i * lh; ctx.strokeStyle = t.color; ctx.lineWidth = 1.5; ctx.setLineDash(t.dash || []); ctx.beginPath(); ctx.moveTo(bx + 6, y); ctx.lineTo(bx + 30, y); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1; ctx.fillStyle = T.fg; ctx.fillText(lbl.get(t), bx + 36, y); });
      }
    }
    ctx.restore();
  }
  // her alt grafikte hoverX'teki tüm görünür izlerin değeri (senkron dikey imleç)
  valueAt(tr, ax, x) {
    if (tr.kind === 'ts') { const ch = tr.ch; if (!ch.data || !ch.n) return null; const i = Math.max(0, Math.min(ch.n - 1, Math.round(ch.timeIdx(x)))); const v = ch.data[i]; if ((ch.del && ch.del[i]) || !isFinite(v)) return null; const tt = ch.t(i); if (ch.n > 1 && Math.abs(tt - x) > 3 * Math.abs(ch.t(Math.min(ch.n - 1, i + 1)) - ch.t(Math.max(0, i - 1)) || 1e-12)) return null; return {x: tt, y: v}; }
    if (tr.bars || !tr.x || !tr.x.length) return null;
    let i = lowerBound(tr.x, x); if (i >= tr.x.length) i = tr.x.length - 1; if (i > 0 && Math.abs(tr.x[i - 1] - x) < Math.abs(tr.x[i] - x)) i--;
    return isFinite(tr.y[i]) ? {x: tr.x[i], y: tr.y[i]} : null;
  }
  // ---- sabit izleme kutuları: her çizginin her alt grafikteki kutusu ayrı taşınır / silinir (ax.pins: x → {dx, fy, off}) ----
  // çizim sırası (arkadan öne). topFront: lejantta üstteki iz önde (Zaman sekmesi ve elle sıralanan alt grafikler); yoksa ekleme sırası
  zorder(ax) { return this.topFront || ax.topFront ? ax.traces.slice().reverse() : ax.traces; }
  pinState(ax, x) { return (ax.pins && ax.pins.get(x)) || null; }
  _pinSet(ax, x, o) { if (!ax.pins) ax.pins = new Map(); ax.pins.set(x, Object.assign({}, ax.pins.get(x), o)); }
  // çizginin etiketi: {t: metin, x: X değeri de yazılsın, v: parametre değerleri de yazılsın}; bir alt grafikte ayrı verilebilir (st.lab)
  pinLabel(ax, x) { const st = this.pinState(ax, x); return (st && st.lab !== undefined ? st.lab : this.pinLab.get(x)) || null; }
  setPinLabel(ax, x, lab, all) {
    const L = lab && lab.t.trim() ? {t: lab.t.trim(), x: !!lab.x, v: !!lab.v} : null;
    if (all) { for (const a of this.axes) { const st = this.pinState(a, x); if (st && st.lab !== undefined) { delete st.lab; } } if (L) this.pinLab.set(x, L); else this.pinLab.delete(x); }
    else this._pinSet(ax, x, {lab: L});
    this.invalidate();
  }
  _pinSnap(x) { return {i: this.xpins.indexOf(x), x, lab: this.pinLab.get(x), st: this.axes.map(a => [a, this.pinState(a, x) && Object.assign({}, this.pinState(a, x))])}; }
  _pinBack(u) { if (!this.xpins.includes(u.x)) this.xpins.splice(u.i, 0, u.x); if (u.lab) this.pinLab.set(u.x, u.lab); else this.pinLab.delete(u.x); for (const [a, st] of u.st) { if (!a.pins) a.pins = new Map(); if (st) a.pins.set(u.x, st); else a.pins.delete(u.x); } this.invalidate(); }
  removePin(x) { const i = this.xpins.indexOf(x); if (i < 0) return; const u = this._pinSnap(x); this.xpins.splice(i, 1); this._pinDrop(x); this.pinUndo = u; this.invalidate(); this.onChange('pinline'); }
  _pinDrop(x) { this.pinLab.delete(x); for (const a of this.axes) if (a.pins) a.pins.delete(x); if (this.pinSel && this.pinSel.xp === x) this.pinSel = null; if (this._pinHot && this._pinHot.xp === x) this._pinHot = null; }
  _inEdit(b, px, py) { return !!b.ed && px >= b.ed[0] && px <= b.ed[0] + b.ed[2] && py >= b.ed[1] && py <= b.ed[1] + b.ed[2]; }
  _inDel(b, px, py) { return !!b.del && px >= b.del[0] && px <= b.del[0] + b.del[2] && py >= b.del[1] && py <= b.del[1] + b.del[2]; }
  _pinAt(px, py) { const L = this._pbx || []; for (let i = L.length - 1; i >= 0; i--) { const b = L[i]; if (this.axes.includes(b.ax) && ((px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) || this._inDel(b, px, py) || this._inEdit(b, px, py))) return b; } return null; }
  // yalnız bu alt grafikteki kutuyu siler; çizgi kalır. Hiçbir alt grafikte kutusu kalmayan çizgi de kalkar
  hidePinBox(ax, x) {
    const i = this.xpins.indexOf(x); if (i < 0 || (this.pinState(ax, x) || {}).off) return; this._pbx = (this._pbx || []).filter(b => b.ax !== ax || b.xp !== x); const undo = this._pinSnap(x);
    this._pinSet(ax, x, {off: true}); this.pinSel = null; this._pinHot = null; let gone = false;
    if (this.axes.every(a => (this.pinState(a, x) || {}).off)) { this.xpins.splice(i, 1); this._pinDrop(x); gone = true; }
    this.pinUndo = undo; this.invalidate(); this.onChange(gone ? 'pinline' : 'pinbox');
  }
  undoPinBox() { const u = this.pinUndo; if (!u) return; this.pinUndo = null; if (u.hp) { if (!u.ax.hpins) u.ax.hpins = []; if (!u.ax.hpins.includes(u.hp)) u.ax.hpins.splice(u.i, 0, u.hp); this.invalidate(); } else this._pinBack(u); this.onChange('pinback'); }
  resetPinBoxes() { for (const a of this.axes) for (const h of a.hpins || []) { delete h.fx; delete h.dy; } for (const a of this.axes) if (a.pins) for (const [x, st] of a.pins) { if (st.lab !== undefined) a.pins.set(x, {lab: st.lab}); else a.pins.delete(x); } this.pinSel = null; this.invalidate(); this.onChange('pinback'); }
  pinBoxesHidden() { return this.xpins.some(x => this.axes.some(a => (this.pinState(a, x) || {}).off)); }
  // kutunun yanındaki ✕ (sil) ve T (etiket yaz) düğmeleri
  _pinBtns(ctx, T, r, b) {
    const k = typeof MVUI !== 'undefined' && MVUI.coarse ? 28 : 17, rt = b.x + b.w + 2 * k <= r.x + r.w, dx = rt ? b.x + b.w : b.x - k, dy = Math.min(b.y, r.y + r.h - k), m = k * .32; b.del = [dx, dy, k];
    ctx.fillStyle = T.box; ctx.fillRect(dx, dy, k, k); ctx.strokeRect(dx + .5, dy + .5, k, k); ctx.strokeStyle = T.fg; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(dx + m, dy + m); ctx.lineTo(dx + k - m, dy + k - m); ctx.moveTo(dx + k - m, dy + m); ctx.lineTo(dx + m, dy + k - m); ctx.stroke(); ctx.lineWidth = 1;
    const ex = rt ? dx + k : dx - k; b.ed = [ex, dy, k]; ctx.fillStyle = T.box; ctx.strokeStyle = T.acc; ctx.fillRect(ex, dy, k, k); ctx.strokeRect(ex + .5, dy + .5, k, k); ctx.font = '600 ' + Math.round(k * .72) + FF; ctx.fillStyle = T.fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('T', ex + k / 2 + .5, dy + k / 2 + 1);
  }
  // ---- yatay izleme: her alt grafiğin kendi Y düzeyi. ax.hpins: [{y, yr (sağ eksen), lab: {t, v} | null, fx, dy}] ----
  _hY(ax, h) { return h.yr && this.hasRight(ax) ? this._r(ax, () => this.yPx(ax, h.y)) : this.yPx(ax, h.y); }
  // tık / imleç yüksekliğindeki değer; sol eksende görünür iz yoksa sağ eksen kullanılır. Değer piksel çözünürlüğüne yuvarlanır
  _hAt(ax, py) {
    const V = ax.traces.filter(t => t.visible && !t.noLegend), yr = this.hasRight(ax) && V.length > 0 && V.every(t => t.yr), at = q => yr ? this._r(ax, () => this.pxY(ax, q)) : this.pxY(ax, q);
    let y = at(py); const d = Math.abs(at(py + 1) - y); if (d > 0 && isFinite(d)) { const k = y ? Math.floor(Math.log10(Math.abs(y))) - Math.floor(Math.log10(d)) + 1 : 0; y = k < 1 ? (ax.ylog ? y : 0) : +y.toPrecision(Math.min(15, k)); } return {y, yr};
  }
  hpinCount() { return this.axes.reduce((n, a) => n + (a.hpins ? a.hpins.length : 0), 0); }
  pinCount() { return this.xpins.length + this.hpinCount(); }
  removeH(ax, h) { const i = (ax.hpins || []).indexOf(h); if (i < 0) return; ax.hpins.splice(i, 1); this._pbx = (this._pbx || []).filter(b => b.hp !== h); this.pinSel = this._pinHot = null; this.pinUndo = {hp: h, ax, i}; this.invalidate(); this.onChange('pinline'); }
  drawHLine(ctx, T, ax, h, pinned) {
    const r = ax.rect, Y = this._hY(ax, h); if (!(Y >= r.y && Y <= r.y + r.h)) return;
    ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    ctx.strokeStyle = pinned ? T.fg : T.muted; ctx.setLineDash(pinned ? [5, 3] : [2, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(r.x, Math.round(Y) + .5); ctx.lineTo(r.x + r.w, Math.round(Y) + .5); ctx.stroke(); ctx.setLineDash([]);
    if ((pinned ? this.xhPinLab : this.xhLab) === false) { ctx.restore(); return; }
    const f0 = fzBox(), f1 = fzBox(true), lh = Math.round(FZ.box * 14 / 11), lab = pinned ? h.lab : null; ctx.font = f1;
    const txt = lab ? wrapText(ctx, lab.t, Math.max(80, Math.min(r.w * .6, FZ.box * 26))) : [], vals = [];
    if (!lab || lab.v) { vals.push(['Y ', fmtNum(h.y, 6)]); if (!h.yr && this.hasRight(ax)) vals.push(['Sağ Y ', fmtNum(this.leftToRight(ax, h.y), 6)]); }
    const wv = vals.map(([a, b]) => { ctx.font = f0; const w = ctx.measureText(a).width; ctx.font = f1; return [w, w + ctx.measureText(b).width]; }); ctx.font = f1;
    const bw = Math.max(0, ...txt.map(q => ctx.measureText(q).width), ...wv.map(q => q[1])) + 12, bh = (txt.length + vals.length) * lh + 6;
    const L = [[r.x + 6, Y - bh - 3], [r.x + 6, Y + 4]], R = [[r.x + r.w - bw - 6, Y - bh - 3], [r.x + r.w - bw - 6, Y + 4]], moved = pinned && h.fx != null;
    let bx, by; if (moved) { bx = r.x + 1 + h.fx * Math.max(0, r.w - bw - 2); by = Math.max(r.y + 1, Math.min(r.y + r.h - bh - 1, Y + h.dy)); } else [bx, by] = placeBox(pinned ? R.concat(L) : L.concat(R), bw, bh, r, ax._lgBox, this._cbx.filter(q => q.ax === ax));
    if (moved && (by > Y + 14 || by + bh < Y - 14)) { ctx.strokeStyle = T.dtb || T.muted; ctx.beginPath(); ctx.moveTo(bx + bw / 2, Y); ctx.lineTo(bx + bw / 2, by > Y ? by : by + bh); ctx.stroke(); }
    const same = p => !!p && p.hp === h, act = pinned && !this._exp && (same(this._pinHot) || same(this.pinSel) || (this.drag && this.drag.kind === 'pinbox' && same(this.drag.b)));
    ctx.globalAlpha = .88; ctx.fillStyle = T.box; ctx.fillRect(bx, by, bw, bh); ctx.globalAlpha = 1; ctx.strokeStyle = act ? T.acc : T.dtb || T.grid; ctx.strokeRect(bx + .5, by + .5, bw, bh); this._cbx.push({ax, x: bx, y: by, w: bw, h: bh});
    if (pinned && !this._exp) { const b = {ax, hp: h, Y, x: bx, y: by, w: bw, h: bh, del: null, ed: null}; this._pbx.push(b); if (act) this._pinBtns(ctx, T, r, b); }
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; let yt = by + 3 + lh / 2; ctx.font = f1; ctx.fillStyle = T.fg; for (const q of txt) { ctx.fillText(q, bx + 6, yt); yt += lh; }
    vals.forEach(([a, b], k) => { ctx.font = f0; ctx.fillStyle = T.fg; ctx.fillText(a, bx + 6, yt); ctx.font = f1; ctx.fillStyle = T.val || T.acc; ctx.fillText(b, bx + 6 + wv[k][0], yt); yt += lh; });
    ctx.restore();
  }
  drawCrosshair(ctx, T, xAt, pinned) {
    const x0 = xAt != null ? xAt : this.hoverX, full = this.dtStyle === 'full';
    for (const ax of this.axes) {
      const r = ax.rect, X = this.xPx(ax, x0); if (!(X >= r.x && X <= r.x + r.w)) continue;
      const st = pinned ? this.pinState(ax, x0) : null;
      ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
      ctx.strokeStyle = pinned ? T.fg : T.muted; ctx.setLineDash(pinned ? [5, 3] : [2, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(Math.round(X) + .5, r.y); ctx.lineTo(Math.round(X) + .5, r.y + r.h); ctx.stroke(); ctx.setLineDash([]);
      if ((st && st.off) || (pinned && this.xhPinLab === false)) { ctx.restore(); continue; }   // bu alt grafikteki kutu silinmiş: yalnız çizgi
      const rows = [], lab = pinned ? this.pinLabel(ax, x0) : null;
      if (!lab || lab.v) for (const tr of ax.traces) {
        if (!tr.visible || tr.noLegend) continue; const v = this.valueAt(tr, ax, x0); if (!v) continue;
        const py = tr.yr ? this._r(ax, () => this.yPx(ax, v.y)) : this.yPx(ax, v.y), px = this.xPx(ax, v.x);
        ctx.fillStyle = tr.color; ctx.beginPath(); ctx.arc(px, py, 3, 0, 6.283); ctx.fill();
        const lb = full ? tr.label : this.legendLabel(tr, ax); rows.push({c: tr.color, n: lb.length > 28 ? lb.slice(0, 27) + '…' : lb, v: fmtNum(v.y, 6)});
      }
      if ((rows.length || lab) && (pinned || this.xhLab !== false)) {   // etiket gizliyse gezinirken yalnız çizgi ve iz üstündeki noktalar
        // MATLAB datatip düzeni: üstte "X değer", altta her iz için renk çizgisi · kısa ad · kalın mavi değer (tek izde yalnız "Y değer")
        const f0 = fzBox(), f1 = fzBox(true), one = rows.length === 1 && !full, lh = Math.round(FZ.box * 14 / 11), hx = !lab || lab.x || lab.v;
        ctx.font = f1; const txt = lab ? wrapText(ctx, lab.t, Math.max(80, Math.min(r.w * .6, FZ.box * 26))) : [], tw = Math.max(0, ...txt.map(s => ctx.measureText(s).width));
        const head = full ? [(this.opts.xName || 't') + ' = ', fmtNum(x0, 7)] : ['X ', fmtNum(x0, 7)];
        ctx.font = f0; const nw = one ? ctx.measureText('Y ').width : Math.max(0, ...rows.map(q => ctx.measureText(q.n + '  ').width)) + 14; ctx.font = f1; const vw = Math.max(0, ...rows.map(q => ctx.measureText(q.v).width));
        ctx.font = f0; const hw = ctx.measureText(head[0]).width; ctx.font = f1; const hw2 = hw + ctx.measureText(head[1]).width;
        const bw = Math.max(tw, hx ? hw2 : 0, rows.length ? nw + vw : 0) + 12, bh = (txt.length + (hx ? 1 : 0) + rows.length) * lh + 6;
        const ty = r.y + Math.min(34, Math.max(6, r.h - bh - 6)), cand = [[X + 10, ty], [X - bw - 10, ty], [X + 10, r.y + r.h - bh - 6], [X - bw - 10, r.y + r.h - bh - 6]];
        let bx, by; const moved = st && st.dx != null;
        // elle taşınan kutu: çizgiye göre yatay, alt grafik yüksekliğine göre dikey yer saklanır (kaydırma / yakınlaştırmada çizgiyle gider)
        if (moved) { bx = Math.max(r.x + 1, Math.min(r.x + r.w - bw - 1, X + st.dx)); by = r.y + 1 + st.fy * Math.max(0, r.h - bh - 2); }
        else [bx, by] = placeBox(cand, bw, bh, r, ax._lgBox, (this._cbx || []).filter(q => q.ax === ax));
        if (moved && (bx > X + 14 || bx + bw < X - 14)) { ctx.strokeStyle = T.dtb || T.muted; ctx.beginPath(); ctx.moveTo(X, by + bh / 2); ctx.lineTo(bx > X ? bx : bx + bw, by + bh / 2); ctx.stroke(); }
        const same = p => !!p && p.ax === ax && p.xp === x0, act = pinned && !this._exp && (same(this._pinHot) || same(this.pinSel) || (this.drag && this.drag.kind === 'pinbox' && same(this.drag.b)));
        ctx.globalAlpha = .88; ctx.fillStyle = T.box; ctx.fillRect(bx, by, bw, bh); ctx.globalAlpha = 1; ctx.strokeStyle = act ? T.acc : T.dtb || T.grid; ctx.strokeRect(bx + .5, by + .5, bw, bh); this._cbx.push({ax, x: bx, y: by, w: bw, h: bh});
        if (pinned && !this._exp) {
          const b = {ax, xp: x0, X, x: bx, y: by, w: bw, h: bh, del: null, ed: null}; this._pbx.push(b);
          if (act) this._pinBtns(ctx, T, r, b);
        }
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        const put = (lab, val, x, y, col) => { ctx.font = f0; ctx.fillStyle = col || T.fg; ctx.fillText(lab, x, y); ctx.font = f1; ctx.fillStyle = T.val || T.acc; ctx.fillText(val, x + ctx.measureText(lab).width + (lab ? 0 : 0), y); };
        let yt = by + 3 + lh / 2; ctx.font = f1; ctx.fillStyle = T.fg; for (const s of txt) { ctx.fillText(s, bx + 6, yt); yt += lh; }
        if (hx) { put(head[0], head[1], bx + 6, yt); yt += lh; }
        rows.forEach((q, i) => { const y = yt + i * lh;
          if (one) { put('Y ', q.v, bx + 6, y); return; }
          ctx.fillStyle = q.c; ctx.fillRect(bx + 6, y - 1, 9, 2); ctx.font = f0; ctx.fillStyle = T.muted; ctx.fillText(q.n, bx + 19, y); ctx.font = f1; ctx.fillStyle = T.val || T.acc; ctx.fillText(q.v, bx + 6 + nw, y); });
      }
      ctx.restore();
    }
  }
  drawOverlay(ctx, T, forExport) {
    // seçim kutusu / kement / yakınlaştırma çerçevesi
    if (!forExport) {
    if (this.drag && this.drag.kind === 'rubber') {
      const d = this.drag; ctx.save(); ctx.strokeStyle = d.mode === 'zoom' ? T.fg : T.sel; ctx.setLineDash([4, 3]); ctx.lineWidth = 1;
      ctx.strokeRect(Math.min(d.x0, d.x1) + .5, Math.min(d.y0, d.y1) + .5, Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0)); ctx.restore();
    }
    if (this.drag && this.drag.kind === 'lasso') {
      ctx.save(); ctx.strokeStyle = T.sel; ctx.setLineDash([4, 3]); ctx.beginPath(); this.drag.pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); ctx.restore();
    }
    const sel = this.sel;
    if (sel && sel.axes && this.axes.includes(sel.axes)) {
      const ax = sel.axes, r = ax.rect; ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
      ctx.strokeStyle = T.sel; ctx.fillStyle = T.sel; ctx.lineWidth = 1;
      if (sel.type === 'box') { const x0 = this.xPx(ax, sel.x0), x1 = this.xPx(ax, sel.x1), y0 = this.yPx(ax, sel.y1), y1 = this.yPx(ax, sel.y0); ctx.setLineDash([4, 3]); ctx.strokeRect(x0 + .5, y0 + .5, x1 - x0, y1 - y0); }
      else if (sel.type === 'lasso') { ctx.setLineDash([4, 3]); ctx.beginPath(); sel.poly.forEach((p, i) => { const x = this.xPx(ax, p[0]), y = this.yPx(ax, p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); ctx.stroke(); }
      ctx.setLineDash([]);
      for (const h of sel.hits || []) {
        const ch = h.tr.ch, idx = h.idx, step = Math.max(1, Math.floor(idx.length / 20000));
        const yp = h.tr.yr ? v => this._r(ax, () => this.yPx(ax, v)) : v => this.yPx(ax, v);
        for (let k = 0; k < idx.length; k += step) { const i = idx[k]; const x = this.xPx(ax, ch.t(i)), y = yp(ch.data[i]); ctx.fillRect(x - 2.5, y - 2.5, 5, 5); }
      }
      ctx.strokeStyle = T.rst || '#2e7d32';   // seçimdeki silinmiş noktalar (geri getirilebilir): içi boş yeşil kare
      for (const h of sel.delHits || []) {
        const ch = h.tr.ch, idx = h.idx, step = Math.max(1, Math.floor(idx.length / 20000));
        const yp = h.tr.yr ? v => this._r(ax, () => this.yPx(ax, v)) : v => this.yPx(ax, v);
        for (let k = 0; k < idx.length; k += step) { const i = idx[k], v = ch.data[i]; if (!isFinite(v)) continue; const x = this.xPx(ax, ch.t(i)), y = yp(v); ctx.strokeRect(x - 2.5, y - 2.5, 5, 5); }
      }
      ctx.restore();
    }
    }
    for (const b of this.bands || []) for (const ax of this.axes) { const r = ax.rect; const x0 = Math.max(r.x, this.xPx(ax, b.x0)), x1 = Math.min(r.x + r.w, this.xPx(ax, b.x1)); if (x1 > x0) { ctx.save(); ctx.globalAlpha = .13; ctx.fillStyle = b.color || '#2aa198'; ctx.fillRect(x0, r.y, x1 - x0, r.h); ctx.restore(); } }
    for (const nt of this.notes || []) this.axes.forEach((ax, ai) => { const r = ax.rect, x0 = this.xPx(ax, nt.t0); if (!(x0 >= r.x - 1 && x0 <= r.x + r.w + 1)) return; ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip(); ctx.strokeStyle = nt.color || '#b45309'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(x0, r.y); ctx.lineTo(x0, r.y + r.h); ctx.stroke(); if (nt.t1 > nt.t0) { const x1 = Math.min(r.x + r.w, this.xPx(ax, nt.t1)); ctx.setLineDash([]); ctx.globalAlpha = .1; ctx.fillStyle = nt.color || '#b45309'; ctx.fillRect(x0, r.y, Math.max(1, x1 - x0), r.h); ctx.globalAlpha = 1; }
      if (ai === 0) { ctx.setLineDash([]); ctx.font = fzNote(10); ctx.fillStyle = nt.color || '#b45309'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(nt.text, x0 + 3, r.y + 2); } ctx.restore(); });
    if (this.harm && this.harm.f0 > 0) for (const ax of this.axes) {   // harmonik ve yan-band imleçleri
      const r = ax.rect, hm = this.harm; ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip(); ctx.font = fzNote(10); ctx.textAlign = 'center';
      for (let k = 1; k <= hm.n; k++) {
        const f = k * hm.f0, x = this.xPx(ax, f); if (f > ax.xlim[1]) break;
        if (f >= ax.xlim[0]) { ctx.strokeStyle = T.acc || '#2b6cb0'; ctx.setLineDash([]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + .5, r.y); ctx.lineTo(x + .5, r.y + r.h); ctx.stroke(); ctx.fillStyle = T.acc || '#2b6cb0'; ctx.save(); ctx.translate(x - 3, r.y + 4); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText(k + '× ' + fmtHz(f), 0, 0); ctx.restore(); }
        if (hm.fm > 0) for (let m = 1; m <= hm.nsb; m++) for (const sg of [-1, 1]) { const fs_ = f + sg * m * hm.fm; if (fs_ <= 0 || fs_ < ax.xlim[0] || fs_ > ax.xlim[1]) continue; const xs = this.xPx(ax, fs_); ctx.strokeStyle = T.muted; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(xs + .5, r.y); ctx.lineTo(xs + .5, r.y + r.h); ctx.stroke(); ctx.save(); ctx.setLineDash([]); ctx.fillStyle = T.muted; ctx.font = fzNote(9); ctx.translate(xs - 2, r.y + 4); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText(fmtHz(fs_), 0, 0); ctx.restore(); }
      }
      ctx.restore();
    }
    // veri imleçleri
    this.cursors.forEach((c, k) => this.drawCursor(ctx, c, k, T));
    if (this.playhead != null) for (const ax of this.axes) { const x = this.xPx(ax, this.playhead), r = ax.rect; if (x >= r.x && x <= r.x + r.w) { ctx.save(); ctx.strokeStyle = T.sel; ctx.beginPath(); ctx.moveTo(x + .5, r.y); ctx.lineTo(x + .5, r.y + r.h); ctx.stroke(); ctx.restore(); } }
  }
  drawCursor(ctx, c, k, T) {
    const ax = c.axes; if (!this.axes.includes(ax) || !ax.rect) return;
    const x = this.xPx(ax, c.x), y = c.tr.yr ? this._r(ax, () => this.yPx(ax, c.y)) : this.yPx(ax, c.y), r = ax.rect;
    if (x < r.x - 1 || x > r.x + r.w + 1) return;
    const full = this.dtStyle === 'full';
    ctx.save(); ctx.beginPath(); ctx.rect(r.x - 1, r.y - 1, r.w + 2, r.h + 2); ctx.clip();
    if (full || this.curLine) { ctx.strokeStyle = full ? c.tr.color : T.muted; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(x + .5, r.y); ctx.lineTo(x + .5, r.y + r.h); ctx.stroke(); ctx.setLineDash([]); }
    // MATLAB datatip: içi dolu nokta + yalnız "X değer / Y değer"; ayrıntılı biçimde eski uzun kutu
    let rows, bw, bh, kz = FZ.box / 11, lh = Math.round(15 * kz);
    ctx.font = fzBox();
    if (full) {
      ctx.strokeStyle = c.tr.color; ctx.fillStyle = T.bg; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 4, 0, 6.283); ctx.fill(); ctx.stroke();
      const xl = this.opts.xName || 't', lines = [(this.cursors.length > 1 || (c.name && !/^C\d+$/.test(c.name)) ? this.cursorName(k) + ' · ' : '') + c.tr.label, `${xl} = ${fmtNum(c.x, 7)}`, `y = ${fmtNum(c.y, 6)}`];
      if (c.i != null && this.cursors.length < 3) lines.push('i = ' + c.i);
      if (c.snap) lines.push(c.snap === 'peak' ? 'tepe' : 'çukur');
      rows = lines.map(l => [null, l]); let w = 0; for (const l of lines) w = Math.max(w, ctx.measureText(l).width); bw = w + 14; bh = lines.length * lh + 8;
    } else {
      ctx.fillStyle = T.fg; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 6.283); ctx.fill(); ctx.strokeStyle = T.bg; ctx.lineWidth = 1; ctx.stroke();
      rows = []; if (c.name && !/^C\d+$/.test(c.name)) rows.push([null, c.name]);
      rows.push(['X', fmtNum(c.x, 7)], ['Y', fmtNum(c.y, 6)]); lh = Math.round(14 * kz);
      let w = 0; for (const [l, v] of rows) { ctx.font = fzBox(); let ww = l ? ctx.measureText(l + ' ').width : 0; ctx.font = fzBox(!!l); ww += ctx.measureText(v).width; w = Math.max(w, ww); }
      bw = w + 12; bh = rows.length * lh + 6;
    }
    // varsayılan yer: sağ üst; lejanta veya önceki imleç etiketlerine çakışıyorsa diğer köşeler denenir
    const lgb = ax._lgBox, cand = [[x + 8, y - bh - 6], [x - bw - 8, y - bh - 6], [x + 8, y + 8], [x - bw - 8, y + 8], [x - bw / 2, y + 10], [x - bw / 2, y - bh - 10]];
    if (lgb) cand.push([x + 8, Math.max(y + 8, lgb.y + lgb.h + 4)], [x - bw - 8, Math.max(y + 8, lgb.y + lgb.h + 4)]);
    cand.push([x + 8, y + 3 * bh], [x - bw - 8, y + 3 * bh]);
    const pick = placeBox(cand, bw, bh, r, ax._lgBox, (this._cbx || []).filter(q => q.ax === ax));
    let bx, by; if (pick && !(pick[0] < r.x || pick[0] + bw > r.x + r.w || pick[1] < r.y || pick[1] + bh > r.y + r.h)) [bx, by] = pick; else { bx = x + 8; by = y - bh - 6; if (bx + bw > r.x + r.w) bx = x - bw - 8; if (by < r.y) by = y + 8; if (by + bh > r.y + r.h) by = r.y + r.h - bh; }
    // açıklama kutusu tutulup taşınabilir (c.lbl: varsayılan yere göre kayma); yarı saydam: alttaki eğri görünür
    const mv = c.lbl && (c.lbl.dx || c.lbl.dy);
    if (!mv) { const ex = Math.max(bx, Math.min(bx + bw, x)), ey = Math.max(by, Math.min(by + bh, y)); if (Math.hypot(ex - x, ey - y) > 14) { ctx.strokeStyle = full ? c.tr.color : T.dtb; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke(); } }
    if (mv) { bx = Math.max(r.x, Math.min(r.x + r.w - bw, bx + c.lbl.dx)); by = Math.max(r.y, Math.min(r.y + r.h - bh, by + c.lbl.dy));
      const ex = Math.max(bx, Math.min(bx + bw, x)), ey = Math.max(by, Math.min(by + bh, y)); ctx.strokeStyle = full ? c.tr.color : T.dtb; ctx.lineWidth = 1; ctx.globalAlpha = .8; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke(); }
    c._box = {ax, x: bx, y: by, w: bw, h: bh}; (this._cbx = this._cbx || []).push(c._box);
    const hot = this._lblHot === c || (this.drag && this.drag.kind === 'curlbl' && this.drag.c === c);
    ctx.globalAlpha = hot ? .92 : (full ? .62 : .8); ctx.fillStyle = T.box; ctx.fillRect(bx, by, bw, bh); ctx.globalAlpha = 1; ctx.lineWidth = 1; ctx.strokeStyle = full ? c.tr.color : (hot ? T.fg : T.dtb); ctx.strokeRect(bx + .5, by + .5, bw, bh);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    rows.forEach(([l, v], i) => { const ty = by + (full ? 4 + lh / 2 + .5 : 3 + lh / 2) + i * lh; let tx = bx + (full ? 7 : 6);
      if (l) { ctx.font = fzBox(); ctx.fillStyle = T.fg; ctx.fillText(l, tx, ty); tx += ctx.measureText(l + ' ').width; ctx.font = fzBox(true); ctx.fillStyle = T.val || T.acc; }
      else { ctx.font = fzBox(); ctx.fillStyle = full ? T.fg : T.muted; }
      ctx.fillText(v, tx, ty); });
    ctx.restore();
  }

  // ---------- etkileşim ----------
  _bind() {
    const cv = this.cv; cv.style.touchAction = 'none'; cv._mvPinch = true;
    cv.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || !this._tDown(e)) this._down(e); });
    cv.addEventListener('pointermove', e => { if (e.pointerType !== 'touch' || !this._tMove(e)) this._move(e); });
    cv.addEventListener('pointerup', e => { if (e.pointerType !== 'touch' || !this._tUp(e)) this._up(e); });
    cv.addEventListener('pointercancel', e => { if (e.pointerType !== 'touch' || !this._tUp(e)) this._up(e); });
    cv.addEventListener('pointerleave', () => { if (this._lblHot || this._pinHot) { this._lblHot = null; this._pinHot = null; this.invalidate(); } this.hover = null; this.onHover(null); if (this.crosshair && (this.hoverX != null || this.hoverY)) { this.hoverX = null; this.hoverY = null; this.invalidate(); } });
    cv.addEventListener('wheel', e => this._wheel(e), {passive: false});
    cv.addEventListener('dblclick', e => { const [px, py] = this.pos(e), lc = this._lblAt(px, py); if (lc) { lc.lbl = null; this.invalidate(); return; } if (performance.now() - (this._pinDelT || -1e9) < 600) return; const pb = this._pinAt(px, py); if (pb) { this.pinSel = {ax: pb.ax, xp: pb.xp, hp: pb.hp}; this.invalidate(); this.onChange('pinedit'); return; } const h = this.hit(e); if (h && this.mode !== 'cursor') this.fitAll(false); });
    cv.addEventListener('contextmenu', e => e.preventDefault());
  }
  // ---- dokunmatik: iki parmak yakınlaştırır / taşır; tek parmak ağırlıklı yöne kilitlenir; basılı tutma imleç koyar ----
  _tDown(e) {
    const T = this._tp = this._tp || new Map(), [px, py] = this.pos(e); T.set(e.pointerId, [px, py]); clearTimeout(this._lp);
    if (T.size === 2) {
      const d = this.drag; if (d && d.kind === 'pan') { d.ax.xlim = d.xl.slice(); }
      this.drag = null; this.cv.setPointerCapture(e.pointerId); const [a, b] = [...T.values()], h = this.hit({clientX: 0, clientY: 0, _p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]}) || (d && d.ax && {ax: d.ax, zone: 'plot'});
      if (!h) return true; if (!d || d.kind !== 'pan') this.pushView();
      const dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]), {ax, zone} = h, ty = zone === 'y' || zone === 'y2';
      this._pz = {ax, x: !ty && (zone === 'x' || dx > dy * .5), y: ty || (zone === 'plot' && dy > dx * .5), dx: Math.max(dx, 24), dy: Math.max(dy, 24), mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2, xl: ax.xlim.slice(), yl: ax.ylim.slice(), yl2: this.hasRight(ax) && ax.ylim2 ? ax.ylim2.slice() : null};
      this.invalidate(); return true;
    }
    if (T.size > 2) return true;
    if (this.mode === 'pan' && !this._lblAt(px, py) && !this._pinAt(px, py)) this._lp = setTimeout(() => {
      const d = this.drag; if (!d || d.moved || d.kind !== 'pan' || d.zone !== 'plot') return;
      let ci = -1, bd = 24; this.cursors.forEach((c, k) => { if (c.axes !== d.ax) return; const q = Math.abs(this.xPx(d.ax, c.x) - d.x0); if (q < bd) { bd = q; ci = k; } });
      if (ci < 0) ci = Math.min(this.cursors.length, (this.cursorOpt.max || 12) - 1);
      d.kind = 'cursor'; d.ci = ci; d.lp = true; this.placeCursor(d.ax, d.x0, d.y0, ci); d.ci = Math.min(ci, this.cursors.length - 1);
    }, 450);
    return false;
  }
  _tMove(e) {
    const T = this._tp; if (!T || !T.has(e.pointerId)) return false; const [px, py] = this.pos(e); T.set(e.pointerId, [px, py]);
    const z = this._pz;
    if (z) {
      if (T.size < 2) return true; const [a, b] = [...T.values()], r = z.ax.rect; if (!r) return true;
      const span = (l, log, inv, p0, p1, o, w, f) => { const L = log ? l.map(Math.log10) : l, d = L[1] - L[0], q = v => inv ? 1 - (v - o) / w : (v - o) / w, c = L[0] + q(p0) * d, n = d * f, lo = c - q(p1) * n; return log ? [Math.pow(10, lo), Math.pow(10, lo + n)] : [lo, lo + n]; };
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, fx = z.x ? z.dx / Math.max(12, Math.abs(a[0] - b[0])) : 1, fy = z.dy / Math.max(12, Math.abs(a[1] - b[1]));
      if (z.x || !z.y) this.setXlim(z.ax, ...span(z.xl, z.ax.xlog, false, z.mx, mx, r.x, r.w, fx));
      if (z.y) { this.setYlim(z.ax, ...span(z.yl, z.ax.ylog, true, z.my, my, r.y, r.h, fy)); if (z.yl2) this.setYlim2(z.ax, ...span(z.yl2, false, true, z.my, my, r.y, r.h, fy)); }
      this.invalidate(); this.onChange('view'); return true;
    }
    const d = this.drag; if (!d) return false;
    if (d.kind === 'pan' && !d.moved) {
      const dx = Math.abs(px - d.x0), dy = Math.abs(py - d.y0); if (dx < 8 && dy < 8) return true;   // parmak titremesi sürükleme sayılmaz
      clearTimeout(this._lp); d.moved = true;
      if (d.zone === 'plot') { const s = this.cv.parentElement; if (dy > dx * 1.4 && this.H > (this.Hv || this.H) + 1 && s) d.scr = [s, s.scrollTop, e.clientY]; else if (dx > dy * 1.4) d.zone = 'x'; else if (dy > dx * 1.4) d.zone = this.hasRight(d.ax) ? 'plot' : 'y'; }
    }
    if (d.scr) { d.scr[0].scrollTop = d.scr[1] - (e.clientY - d.scr[2]); return true; }
    return false;
  }
  _tUp(e) {
    const T = this._tp; clearTimeout(this._lp); if (T) T.delete(e.pointerId);
    if (this._pz) { if (!T.size) { this._pz = null; this.onChange('view'); this.invalidate(); } this.drag = null; return true; }
    const d = this.drag; if (d && d.scr) { this.drag = null; return true; }
    if (e.type === 'pointerup' && d && d.kind === 'pan' && !d.moved && d.zone === 'plot') {   // çift dokunuş: sığdır
      const t = performance.now(), l = this._tap; if (l && t - l[0] < 350 && Math.hypot(l[1] - d.x0, l[2] - d.y0) < 30) { this._tap = null; this.drag = null; this.fitAll(false); return true; } this._tap = [t, d.x0, d.y0];
    }
    return false;
  }
  pos(e) { if (e._p) return e._p; const b = this.cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }
  hit(e) {
    const [px, py] = this.pos(e);
    // önce grafik içleri: üstteki grafiğin X ekseni bandı, aralık dar olunca alttaki grafiğin üstüne taşabilir
    for (const ax of this.axes) { const r = ax.rect; if (r && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return {ax, zone: 'plot', px, py}; }
    for (const ax of this.axes) {
      const r = ax.rect; if (!r) continue;
      if (px < r.x && py >= r.y && py <= r.y + r.h) return {ax, zone: 'y', px, py};
      if (px >= r.x && px <= r.x + r.w && py > r.y + r.h && py < r.y + r.h + fzM().B - 6) return {ax, zone: 'x', px, py};
      if (px > r.x + r.w && px < r.x + r.w + fzM().R2 - 2 && py >= r.y && py <= r.y + r.h && this.hasRight(ax)) return {ax, zone: 'y2', px, py};
    }
    return null;
  }
  setXlim(ax, lo, hi) {
    if (!(hi > lo)) return;
    const b = this.bounds();
    if (b && !ax.xlog && this.opts.clamp !== false) { const span = b[1] - b[0] || 1, m = span * 0.02; const w = hi - lo; if (w > span + 2 * m) { lo = b[0] - m; hi = b[1] + m; } else { if (lo < b[0] - m) { lo = b[0] - m; hi = lo + w; } if (hi > b[1] + m) { hi = b[1] + m; lo = hi - w; } } }
    if (ax.xlog && lo <= 0) return;
    const targets = this.linkX ? this.axes : [ax];
    for (const a of targets) a.xlim = [lo, hi];
  }
  setYlim(ax, lo, hi) { if (!(hi > lo)) return; if (ax.ylog && lo <= 0) return; ax.ylim = [lo, hi]; ax.yAuto = false; }
  setYlim2(ax, lo, hi) { if (!(hi > lo)) return; ax.ylim2 = [lo, hi]; ax.yAuto2 = false; }
  zoomY2(ax, f, cy) { const [a, b] = ax.ylim2; this.setYlim2(ax, cy - (cy - a) * f, cy + (b - cy) * f); }
  zoomX(ax, f, cx) { let [a, b] = ax.xlim; if (ax.xlog) { const l0 = Math.log10(a), l1 = Math.log10(b), c = Math.log10(cx); this.setXlim(ax, Math.pow(10, c - (c - l0) * f), Math.pow(10, c + (l1 - c) * f)); } else this.setXlim(ax, cx - (cx - a) * f, cx + (b - cx) * f); }
  zoomY(ax, f, cy) { let [a, b] = ax.ylim; if (ax.ylog) { const l0 = Math.log10(a), l1 = Math.log10(b), c = Math.log10(cy); this.setYlim(ax, Math.pow(10, c - (c - l0) * f), Math.pow(10, c + (l1 - c) * f)); } else this.setYlim(ax, cy - (cy - a) * f, cy + (b - cy) * f); }
  _wheel(e) {
    // Taşan düzen: eksen kenarında tekerlek hep o ekseni yakınlaştırır; grafiğin içinde wheelScroll seçiliyse sayfa kayar. Alt+tekerlek her yerde kaydırır
    const over = this.H > (this.Hv || this.H) + 1, par = this.cv.parentElement;
    if (over && e.altKey && par) { e.preventDefault(); par.scrollTop += e.deltaY * (e.deltaMode === 1 ? 33 : 1); return; }
    const h = this.hit(e); if (!h) return; const scr = over && this.wheelScroll; if (scr && !e.ctrlKey && !e.shiftKey && (h.zone === 'plot' || (h.zone === 'x' && (!h.ax._xt || performance.now() - (this._scrT || -1e9) < 400)))) { this._scrT = performance.now(); return; }   // kayarken imlecin altından geçen X ekseni yakınlaştırmayı başlatmasın
    e.preventDefault();
    const now = performance.now(); if (now - this._lastWheel > 600) this.pushView(); this._lastWheel = now;
    const f = Math.pow(1.0018, e.deltaY * (e.deltaMode === 1 ? 33 : 1)), {ax} = h;
    const pyc = Math.min(Math.max(h.py, ax.rect.y), ax.rect.y + ax.rect.h), cx = this.pxX(ax, Math.min(Math.max(h.px, ax.rect.x), ax.rect.x + ax.rect.w)), cy = this.pxY(ax, pyc);
    const right = this.hasRight(ax), cy2 = right ? this._r(ax, () => this.pxY(ax, pyc)) : 0;
    if (h.zone === 'y2') this.zoomY2(ax, f, cy2);
    else if (h.zone === 'y' || (h.zone === 'plot' && e.shiftKey)) { this.zoomY(ax, f, cy); if (right && h.zone === 'plot') this.zoomY2(ax, f, cy2); }
    else if (h.zone === 'x' || !e.ctrlKey || scr) this.zoomX(ax, f, cx);
    else { this.zoomX(ax, f, cx); this.zoomY(ax, f, cy); if (right) this.zoomY2(ax, f, cy2); }
    this.invalidate(); this.onChange('view');
  }
  // imleç açıklama kutusu (en üstteki önce)
  _lblAt(px, py) { for (let k = this.cursors.length - 1; k >= 0; k--) { const c = this.cursors[k], b = c._box; if (b && this.axes.includes(b.ax) && px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return c; } return null; }
  _down(e) {
    { const [px0, py0] = this.pos(e), lc = e.button === 0 ? this._lblAt(px0, py0) : null;
      if (lc) { this.cv.setPointerCapture(e.pointerId); const o = lc.lbl || {dx: 0, dy: 0}; this.drag = {kind: 'curlbl', c: lc, ax: lc.axes, x0: px0, y0: py0, ox: o.dx || 0, oy: o.dy || 0, moved: false}; this.invalidate(); return; } }
    { const [px0, py0] = this.pos(e), b = e.button === 0 ? this._pinAt(px0, py0) : null, had = this.pinSel;
      if (b) { this.cv.setPointerCapture(e.pointerId); if (this.active !== b.ax) { this.active = b.ax; this.onChange('active'); } this.drag = {kind: 'pinbox', b, ax: b.ax, x0: px0, y0: py0, bx: b.x, by: b.y, del: this._inDel(b, px0, py0), ed: this._inEdit(b, px0, py0), moved: false}; this.invalidate(); return; }
      if (had) { this.pinSel = null; this.invalidate(); this.onChange('pinsel'); } }
    const h = this.hit(e); if (!h) return; this.cv.setPointerCapture(e.pointerId);
    const {ax, px, py} = h; const rb = e.button === 2; if (this.active !== ax) { this.active = ax; this.onChange('active'); this.invalidate(); }
    this.drag = {ax, zone: h.zone, x0: px, y0: py, x1: px, y1: py, xl: ax.xlim.slice(), yl: ax.ylim.slice(), yl2: (ax.ylim2 || [0, 1]).slice(), moved: false, btn: e.button, shift: e.shiftKey};
    if (h.zone !== 'plot') { this.drag.kind = 'pan'; this.pushView(); return; }
    if (this.mode === 'pan' || e.button === 1) { this.drag.kind = 'pan'; this.cv.style.cursor = 'grabbing'; this.pushView(); }
    else if (this.mode === 'zoom') { this.drag.kind = 'rubber'; this.drag.mode = 'zoom'; this.pushView(); }
    else if (this.mode === 'box') { this.drag.kind = 'rubber'; this.drag.mode = 'box'; }
    else if (this.mode === 'lasso') { this.drag.kind = 'lasso'; this.drag.pts = [[px, py]]; }
    else if (this.mode === 'cursor') {
      this.drag.kind = 'cursor';
      // var olan imlece yakın tık: o imleç sürüklenir; Shift: yeni imleç eklenir; aksi hâlde tek imleç
      let ci = -1, bd = e.pointerType === 'touch' ? 24 : 9;
      this.cursors.forEach((c, k) => { if (c.axes !== ax) return; const d = Math.abs(this.xPx(ax, c.x) - px); if (d < bd) { bd = d; ci = k; } });
      if (ci < 0) ci = (e.shiftKey || this.addCur) && this.cursors.length ? Math.min(this.cursors.length, (this.cursorOpt.max || 12) - 1) : -1;
      this.drag.ci = ci; this._noSnap = e.altKey; this.placeCursor(ax, px, py, ci);
    }
  }
  _move(e) {
    const d = this.drag;
    if (!d) {
      { const [px0, py0] = this.pos(e), lc = this._lblAt(px0, py0); if (lc !== (this._lblHot || null)) { this._lblHot = lc; this.invalidate(); } if (lc) { this.cv.style.cursor = 'move'; this.onHover(null); return; }
        const pb = this._pinAt(px0, py0), ph = this._pinHot; if (pb ? !ph || ph.ax !== pb.ax || ph.xp !== pb.xp || ph.hp !== pb.hp : ph) { this._pinHot = pb ? {ax: pb.ax, xp: pb.xp, hp: pb.hp} : null; this.invalidate(); }
        if (pb) { this.cv.style.cursor = this._inDel(pb, px0, py0) || this._inEdit(pb, px0, py0) ? 'pointer' : 'move'; this.onHover(null); if (this.hoverX != null || this.hoverY) { this.hoverX = null; this.hoverY = null; this.invalidate(); } return; } }
      const h = this.hit(e);
      if (h && h.zone === 'plot') { const x = this.pxX(h.ax, h.px), y = this.pxY(h.ax, h.py); this.onHover({x, y, ax: h.ax}); if (this.crosshair && this.xhDir !== 'v') { this.hoverY = Object.assign({ax: h.ax}, this._hAt(h.ax, h.py)); this.invalidate(); } if (this.crosshair && this.hoverX !== x) { this.hoverX = x; this.invalidate(); } } else { this.onHover(null); if (this.crosshair && (this.hoverX != null || this.hoverY)) { this.hoverX = null; this.hoverY = null; this.invalidate(); } }
      this.cv.style.cursor = !h ? 'default' : h.zone === 'y' || h.zone === 'y2' ? 'ns-resize' : h.zone === 'x' ? 'ew-resize' : ({pan: 'grab', zoom: 'zoom-in', cursor: 'crosshair', box: 'crosshair', lasso: 'crosshair'}[this.mode] || 'default');
      return;
    }
    const [px, py] = this.pos(e); d.x1 = px; d.y1 = py;
    if (Math.abs(px - d.x0) + Math.abs(py - d.y0) > 3) d.moved = true;
    if (d.kind === 'curlbl') { d.c.lbl = {dx: d.ox + px - d.x0, dy: d.oy + py - d.y0}; this.invalidate(); return; }
    if (d.kind === 'pinbox') { if (!d.moved || d.del || d.ed) return; const b = d.b, r = b.ax.rect, bx = Math.max(r.x + 1, Math.min(r.x + r.w - b.w - 1, d.bx + px - d.x0)), by = Math.max(r.y + 1, Math.min(r.y + r.h - b.h - 1, d.by + py - d.y0)), fh = r.h - b.h - 2;
      if (b.hp) { b.hp.fx = r.w - b.w - 2 > 0 ? (bx - r.x - 1) / (r.w - b.w - 2) : 0; b.hp.dy = by - this._hY(b.ax, b.hp); this.invalidate(); return; }
      this._pinSet(b.ax, b.xp, {dx: bx - this.xPx(b.ax, b.xp), fy: fh > 0 ? (by - r.y - 1) / fh : 0}); this.invalidate(); return; }
    const ax = d.ax, r = ax.rect;
    if (d.kind === 'pan') {
      const dx = px - d.x0, dy = py - d.y0;
      if (d.zone === 'y2' || (d.zone === 'plot' && this.hasRight(ax) && (ax.yAuto2 === false || Math.abs(dy) > 2))) { const s2 = dy / r.h * (d.yl2[1] - d.yl2[0]); this.setYlim2(ax, d.yl2[0] + s2, d.yl2[1] + s2); }
      if (d.zone === 'y2') { this.invalidate(); this.onChange('view'); return; }
      if (d.zone !== 'y') {
        let lo, hi;
        if (ax.xlog) { const l0 = Math.log10(d.xl[0]), l1 = Math.log10(d.xl[1]), s = -dx / r.w * (l1 - l0); lo = Math.pow(10, l0 + s); hi = Math.pow(10, l1 + s); }
        else { const s = -dx / r.w * (d.xl[1] - d.xl[0]); lo = d.xl[0] + s; hi = d.xl[1] + s; }
        this.setXlim(ax, lo, hi);
      }
      if (d.zone !== 'x') {
        if (ax.ylog) { const l0 = Math.log10(d.yl[0]), l1 = Math.log10(d.yl[1]), s = dy / r.h * (l1 - l0); this.setYlim(ax, Math.pow(10, l0 + s), Math.pow(10, l1 + s)); }
        else { const s = dy / r.h * (d.yl[1] - d.yl[0]); if (d.zone === 'y' || !ax.yAuto || Math.abs(dy) > 2) this.setYlim(ax, d.yl[0] + s, d.yl[1] + s); }
      }
      this.invalidate(); this.onChange('view');
    } else if (d.kind === 'rubber') { d.x1 = Math.min(Math.max(px, r.x), r.x + r.w); d.y1 = Math.min(Math.max(py, r.y), r.y + r.h); this.invalidate(); }
    else if (d.kind === 'lasso') { d.pts.push([Math.min(Math.max(px, r.x), r.x + r.w), Math.min(Math.max(py, r.y), r.y + r.h)]); this.invalidate(); }
    else if (d.kind === 'cursor') { this._noSnap = e.altKey; this.placeCursor(ax, px, py, d.ci); }
  }
  _up(e) {
    const d = this.drag; if (!d) return; this.drag = null; this.cv.style.cursor = '';
    try { this.cv.releasePointerCapture(e.pointerId); } catch (_) {}
    const ax = d.ax;
    if (d.kind === 'curlbl') { this.invalidate(); return; }
    if (d.kind === 'pinbox') { const [px, py] = this.pos(e); if (e.type === 'pointercancel') { this.invalidate(); return; } if (d.del) { if (this._inDel(d.b, px, py)) { this._pinDelT = performance.now(); if (d.b.hp) this.removeH(d.b.ax, d.b.hp); else this.hidePinBox(d.b.ax, d.b.xp); } return; } this.pinSel = {ax: d.b.ax, xp: d.b.xp, hp: d.b.hp}; this.invalidate(); this.onChange(d.ed && this._inEdit(d.b, px, py) ? 'pinedit' : 'pinsel'); return; }
    if (d.kind === 'rubber') {
      const w = Math.abs(d.x1 - d.x0), h = Math.abs(d.y1 - d.y0);
      if (d.mode === 'zoom') {
        if (w < 6 && h < 6) { const f = d.btn === 2 || d.shift ? 2 : 0.5, cx = this.pxX(ax, d.x0), cy = this.pxY(ax, d.y0); this.zoomX(ax, f, cx); this.zoomY(ax, f, cy); if (this.hasRight(ax)) this.zoomY2(ax, f, this._r(ax, () => this.pxY(ax, d.y0))); }
        else { const xa = this.pxX(ax, Math.min(d.x0, d.x1)), xb = this.pxX(ax, Math.max(d.x0, d.x1)), ya = this.pxY(ax, Math.max(d.y0, d.y1)), yb = this.pxY(ax, Math.min(d.y0, d.y1)); if (w >= 6) this.setXlim(ax, xa, xb); if (h >= 6) { if (this.hasRight(ax)) { const y2a = this._r(ax, () => this.pxY(ax, Math.max(d.y0, d.y1))), y2b = this._r(ax, () => this.pxY(ax, Math.min(d.y0, d.y1))); this.setYlim2(ax, y2a, y2b); } this.setYlim(ax, ya, yb); } }
        this.invalidate(); this.onChange('view');
      } else if (d.mode === 'box') {
        if (w < 3 && h < 3) { this.sel = null; this.onSelect(null); this.invalidate(); return; }
        const xa = this.pxX(ax, Math.min(d.x0, d.x1)), xb = this.pxX(ax, Math.max(d.x0, d.x1)), ya = this.pxY(ax, Math.max(d.y0, d.y1)), yb = this.pxY(ax, Math.min(d.y0, d.y1));
        this.makeSelection({axes: ax, type: 'box', x0: xa, x1: xb, y0: ya, y1: yb});
      }
    } else if (d.kind === 'lasso') {
      if (d.pts.length < 4) { this.sel = null; this.onSelect(null); this.invalidate(); return; }
      this.makeSelection({axes: ax, type: 'lasso', poly: d.pts.map(p => [this.pxX(ax, p[0]), this.pxY(ax, p[1])])});
    } else if (d.kind === 'pan') {
      // İzleme açıkken sürüklemeden tık: o konuma izleme çizgisi sabitlenir (çizginin üstüne tık: kaldırılır)
      if (this.crosshair && !d.moved && d.btn === 0 && d.zone === 'plot') this.togglePin(ax, d.x0, d.y0); else this.onChange('view');
    }
    this.invalidate();
  }
  // py verilirse İzleme yönüne göre yatay çizgi de konur; var olan çizginin üstüne tık o çizgiyi kaldırır
  togglePin(ax, px, py) {
    if (performance.now() - (this._pinDelT || -1e9) < 350) return false;
    if (py == null || this.xhDir === 'v') return this.togglePinX(ax, px);
    const h = (ax.hpins || []).find(q => Math.abs(this._hY(ax, q) - py) <= 5); if (h) { this.removeH(ax, h); return false; }
    if (this.xhDir === 'b' && this.xpins.some(x => Math.abs(this.xPx(ax, x) - px) <= 5)) return this.togglePinX(ax, px);
    if (!ax.hpins) ax.hpins = []; ax.hpins.push(this._hAt(ax, py)); if (ax.hpins.length > 40) ax.hpins.shift();
    if (this.xhDir === 'b') return this.togglePinX(ax, px); this.invalidate(); this.onChange('pin'); return true;
  }
  togglePinX(ax, px) {
    if (performance.now() - (this._pinDelT || -1e9) < 350) return false;   // ✕ üzerinde çift tık yeni çizgi koymasın
    const k = this.xpins.findIndex(x => Math.abs(this.xPx(ax, x) - px) <= 5);
    if (k >= 0) {
      const xk = this.xpins[k];   // kutusu silinmiş alt grafikte çizgiye tık: kutu geri gelir; aksi hâlde çizgi kalkar
      if ((this.pinState(ax, xk) || {}).off) { this._pinSet(ax, xk, {off: false}); this.invalidate(); this.onChange('pinback'); return true; }
      this.removePin(xk); return false;
    }
    else {   // en yakın örneğin zamanına oturtulur (değer kutusundaki konum yuvarlak çıkar)
      let x = this.pxX(ax, px); const tr = ax.traces.find(t => t.visible && !t.noLegend); const v = tr && this.valueAt(tr, ax, x);
      if (v && Math.abs(this.xPx(ax, v.x) - px) <= 4) x = v.x;
      this._pinDrop(x); this.xpins.push(x); if (this.xpins.length > 40) this._pinDrop(this.xpins.shift());
    }
    this.invalidate(); this.onChange('pin');
    return k < 0;
  }
  // en yakın örneği bul ve imleç yerleştir
  // ci: değiştirilecek imleç sırası (-1 → tek imleç; cursors.length → yeni imleç)
  placeCursor(ax, px, py, ci) {
    if (ci === true) ci = this.cursors.length ? Math.min(this.cursors.length, 1) : -1; else if (ci === false || ci == null) ci = -1;
    let best = null;
    for (const tr of ax.traces) {
      if (!tr.visible) continue;
      const c = tr.yr ? this._r(ax, () => nearest(this, ax, tr, px, py)) : nearest(this, ax, tr, px, py); if (c && (!best || c.d < best.d)) best = c;
    }
    if (!best) return;
    const cur = {axes: ax, tr: best.tr, x: best.x, y: best.y, i: best.i};
    const snap = this.cursorOpt.snap; if (snap && snap !== 'off' && !this._noSnap) this.snapCursor(cur, px, py, snap);   // Alt+tık: yakalamasız
    if (ci >= 0 && this.cursors[ci]) cur.name = this.cursors[ci].name;   // taşınan imleç adını korur
    else { const kept = ci < 0 ? [] : this.cursors, used = new Set(kept.map(c => c && c.name)); let k = 1; while (used.has('C' + k)) k++; cur.name = 'C' + k; }   // yeni imleç: boştaki ilk C<n> (sıralayınca adı onunla gider)
    if (ci < 0) this.cursors = [cur]; else this.cursors[ci] = cur;
    this.cursors = this.cursors.filter(Boolean); this.curSel = Math.max(0, Math.min(ci < 0 ? 0 : ci, this.cursors.length - 1));
    this.invalidate(); this.onChange('cursor');
  }
  // imleç adı / sırası / silme (İmleçler paneli)
  cursorName(k) { const c = this.cursors[k]; return (c && c.name) || 'C' + (k + 1); }
  renameCursor(k, nm) { const c = this.cursors[k]; if (!c) return; nm = String(nm || '').trim().slice(0, 40); if (!nm) { const used = new Set(this.cursors.filter(x => x !== c).map(x => x.name)); let j = 1; while (used.has('C' + j)) j++; nm = 'C' + j; } c.name = nm; this.invalidate(); this.onChange('cursor'); }
  moveCursor(k, d) { const j = k + d, cs = this.cursors; if (!cs[k] || j < 0 || j >= cs.length) return; [cs[k], cs[j]] = [cs[j], cs[k]]; this.curSel = j; this.invalidate(); this.onChange('cursor'); }
  deleteCursor(k) { if (!this.cursors[k]) return; this.cursors.splice(k, 1); this.curSel = Math.max(0, Math.min(k, this.cursors.length - 1)); this.invalidate(); this.onChange('cursor'); }
  // ±14 px içindeki yerel tepe / çukur (auto: tıklanan noktaya değer olarak en yakın uç)
  snapCursor(c, px, py, mode) {
    const ax = c.axes, tr = c.tr, w = 14, xa = this.pxX(ax, px - w), xb = this.pxX(ax, px + w);
    let a, b, get, tx;
    if (tr.kind === 'ts') { const ch = tr.ch; if (!ch.data) return; a = Math.max(0, Math.floor(ch.timeIdx(xa))); b = Math.min(ch.n - 1, Math.ceil(ch.timeIdx(xb))); get = i => (ch.del && ch.del[i]) ? NaN : ch.data[i]; tx = i => ch.t(i); }
    else if (tr.x && !tr.bars) { a = Math.max(0, lowerBound(tr.x, xa) - 1); b = Math.min(tr.x.length - 1, lowerBound(tr.x, xb)); get = i => tr.y[i]; tx = i => tr.x[i]; }
    else return;
    // eşit uçlardan tıklanan noktaya en yakını (düz tepe / taban kenara kaymasın)
    const xc = this.pxX(ax, px), closer = (i, j) => Math.abs(tx(i) - xc) < Math.abs(tx(j) - xc);
    let imx = -1, imn = -1;
    for (let i = a; i <= b; i++) { const v = get(i); if (!isFinite(v)) continue;
      if (imx < 0 || v > get(imx) || (v === get(imx) && closer(i, imx))) imx = i; if (imn < 0 || v < get(imn) || (v === get(imn) && closer(i, imn))) imn = i; }
    if (imx < 0) return;
    let i = mode === 'peak' ? imx : mode === 'valley' ? imn : null;
    if (i == null) { const yv = tr.yr ? this._r(ax, () => this.pxY(ax, py)) : this.pxY(ax, py); i = Math.abs(get(imx) - yv) <= Math.abs(get(imn) - yv) ? imx : imn; }
    // yalnız görünür tepe / çukura yakala: tıklanan örnekten en az 3 px yüksek / alçak değilse imleç tıklanan yerde kalır
    const ypx = v => tr.yr ? this._r(ax, () => this.yPx(ax, v)) : this.yPx(ax, v);
    if (Math.abs(ypx(get(i)) - ypx(c.y)) < 3) return;
    c.i = i; c.x = tx(i); c.y = get(i); c.snap = i === imx ? 'peak' : 'valley';
  }
  // imleç ölçümleri: ardışık çiftler için Δ, eğim, alan (yamuk), RMS, ortalama, min/maks; x / x₁ (harmonik oranı)
  cursorStats() {
    const cs = this.cursors, rows = [], pairs = [];
    cs.forEach((c, k) => rows.push({k, name: this.cursorName(k), label: this.axes.includes(c.axes) ? this.legendLabel(c.tr, c.axes) : c.tr.label, full: c.tr.label, x: c.x, y: c.y, ratio: k && cs[0].x ? c.x / cs[0].x : null, snap: c.snap || ''}));
    for (let k = 1; k < cs.length; k++) {
      const p = cs[k - 1], q = cs[k], dx = q.x - p.x, dy = q.y - p.y, o = {a: k - 1, b: k, dx, dy, inv: dx ? 1 / Math.abs(dx) : null, slope: dx ? dy / dx : null};
      if (p.tr === q.tr) {
        const tr = p.tr, lo = Math.min(p.x, q.x), hi = Math.max(p.x, q.x); let s1 = 0, s2 = 0, n = 0, area = 0, mn = Infinity, mx = -Infinity, px_ = null, py_ = null;
        const add = (x, v) => { if (!isFinite(v)) return; s1 += v; s2 += v * v; n++; if (v < mn) mn = v; if (v > mx) mx = v; if (px_ !== null) area += (x - px_) * (v + py_) / 2; px_ = x; py_ = v; };
        if (tr.kind === 'ts' && tr.ch.data) { const ch = tr.ch, i0 = Math.max(0, Math.ceil(ch.timeIdx(lo) - 1e-9)), i1 = Math.min(ch.n - 1, Math.floor(ch.timeIdx(hi) + 1e-9)); for (let i = i0; i <= i1; i++) { if (ch.del && ch.del[i]) continue; add(ch.t(i), ch.data[i]); } }
        else if (tr.x && tr.y) { const i0 = lowerBound(tr.x, lo), i1 = Math.min(tr.x.length - 1, lowerBound(tr.x, hi + 1e-12 * Math.abs(hi)) ); for (let i = i0; i <= i1 && i < tr.x.length; i++) if (tr.x[i] <= hi) add(tr.x[i], tr.y[i]); }
        if (n) Object.assign(o, {n, area, mean: s1 / n, rms: Math.sqrt(s2 / n), min: mn, max: mx, pp: mx - mn});
      }
      pairs.push(o);
    }
    return {rows, pairs};
  }
  makeSelection(sel) {
    // seçim kapsamındaki noktalar (yalnızca zaman izleri)
    const targets = this.selectionTargets ? this.selectionTargets(sel.axes) : sel.axes.traces.filter(t => t.visible);
    sel.hits = []; sel.delHits = [];
    let sel2 = null;
    for (const tr of targets) {
      if (tr.kind !== 'ts' || !tr.ch.data) continue;
      let s = sel;
      if (tr.yr) { if (!sel2) { const ax = sel.axes, cv = v => this.leftToRight(ax, v); sel2 = sel.type === 'box' ? Object.assign({}, sel, {y0: Math.min(cv(sel.y0), cv(sel.y1)), y1: Math.max(cv(sel.y0), cv(sel.y1))}) : Object.assign({}, sel, {poly: sel.poly.map(p => [p[0], cv(p[1])])}); } s = sel2; }
      const idx = pointsIn(tr, s); if (idx.length) sel.hits.push({tr, idx});
      if (tr.ch.del && tr.ch.delCount) { const di = pointsIn(tr, s, true); if (di.length) sel.delHits.push({tr, idx: di}); }
    }
    this.sel = sel; this.onSelect(sel); this.invalidate();
  }
  clearSelection() { this.sel = null; this.onSelect(null); this.invalidate(); }

  toSVG(light = true) { const c = new SvgCtx(this.W, this.H), keep = this.cursors; this.render(c, this.W, this.H, light ? THEMES.light : curTheme(), true); this.cursors = keep; return c.toString(); }
  toPNG(scale = 2, light = true) {
    const w = this.W, h = this.H, c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale;
    const ctx = c.getContext('2d'); ctx.scale(scale, scale);
    const keep = this.cursors; this.render(ctx, w, h, light ? THEMES.light : curTheme(), true);
    this.cursors = keep; return c;
  }
}

// ---- iz yardımcıları ----
function trBounds(tr, xlog) {
  if (tr.kind === 'ts') { const ch = tr.ch; return [ch.t(0), ch.t(ch.n - 1)]; }
  if (tr.kind === 'fig') return tr.bx || null;
  if (tr.marker || tr.bars || tr.segs) { if (!tr._xb) { let lo = Infinity, hi = -Infinity, pl = Infinity; for (let i = 0; i < tr.x.length; i++) { const v = tr.x[i]; if (!isFinite(v)) continue; if (v < lo) lo = v; if (v > hi) hi = v; if (v > 0 && v < pl) pl = v; } const w = tr.bars ? tr.bars / 2 : 0; tr._xb = [lo - w, hi + w, pl]; } return isFinite(tr._xb[0]) ? [xlog ? tr._xb[2] : tr._xb[0], tr._xb[1]] : null; }
  const x = tr.x; if (!x || !x.length) return null;
  let lo = xlog ? Math.max(x[0], 1e-300) : x[0];
  if (xlog) for (let i = 0; i < x.length; i++) if (x[i] > 0) { lo = x[i]; break; }
  return [lo, x[x.length - 1]];
}
function lowerBound(a, v) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < v) lo = m + 1; else hi = m; } return lo; }
// axis equal: x ve y'de birim başına aynı piksel (dar kalan eksen genişletilir)
function figEqual(ax, r) { const ux = (ax.xlim[1] - ax.xlim[0]) / r.w, uy = (ax.ylim[1] - ax.ylim[0]) / r.h; if (Math.abs(ux - uy) < 1e-6 * Math.max(ux, uy)) return; if (ux < uy) { const c = (ax.xlim[0] + ax.xlim[1]) / 2, w = uy * r.w / 2; ax.xlim = [c - w, c + w]; } else { const c = (ax.ylim[0] + ax.ylim[1]) / 2, w = ux * r.h / 2; ax.ylim = [c - w, c + w]; } }
function trYRange(tr, ax) {
  if (tr.kind === 'ts') {
    const ch = tr.ch; if (!ch.data) return null;
    const i0 = Math.max(0, Math.floor(ch.timeIdx(ax.xlim[0]))), i1 = Math.min(ch.n, Math.ceil(ch.timeIdx(ax.xlim[1])) + 1);
    if (i1 <= i0) return null; return ch.minmax(i0, i1) ? [ch._mn, ch._mx] : null;
  }
  if (tr.kind === 'fig') return tr.by || null;
  if (tr.marker || tr.bars || tr.segs) { let lo = tr.bars ? 0 : Infinity, hi = -Infinity; for (let i = 0; i < tr.x.length; i++) { const xv = tr.x[i], v = tr.y[i]; if (!isFinite(v) || xv < ax.xlim[0] || xv > ax.xlim[1]) continue; if (ax.ylog && v <= 0) continue; if (v < lo) lo = v; if (v > hi) hi = v; } return isFinite(hi) && isFinite(lo) ? [lo, hi] : null; }
  const x = tr.x, y = tr.y; let i0 = Math.max(0, lowerBound(x, ax.xlim[0]) - 1), i1 = Math.min(x.length, lowerBound(x, ax.xlim[1]) + 1);
  let lo = Infinity, hi = -Infinity;
  for (let i = i0; i < i1; i++) { const v = y[i]; if (!isFinite(v)) continue; if (ax.ylog && v <= 0) continue; if (v < lo) lo = v; if (v > hi) hi = v; }
  if (tr.area && isFinite(lo) && !ax.ylog) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  return isFinite(lo) ? [lo, hi] : null;
}
// görünen X aralığında aykırı değerleri (ör. astronomik gürültü) dışarıda bırakan Y aralığı: %0,5–%99,5 yüzdelikleri
function robustYRange(ax, right, lo = 0.005, hi = 0.995) {
  const v = [], M = 1e308;
  for (const tr of ax.traces) {
    if (!tr.visible || !!tr.yr !== !!right) continue;
    if (tr.kind === 'ts') { const ch = tr.ch; if (!ch.data) continue; const i0 = Math.max(0, Math.floor(ch.timeIdx(ax.xlim[0]))), i1 = Math.min(ch.n, Math.ceil(ch.timeIdx(ax.xlim[1])) + 1), st = Math.max(1, Math.floor((i1 - i0) / 200000));
      for (let i = i0; i < i1; i += st) { const y = ch.data[i]; if (ch.del && ch.del[i]) continue; if (y >= -M && y <= M && (!ax.ylog || y > 0)) v.push(y); } }
    else if (tr.x && tr.y) { const st = Math.max(1, Math.floor(tr.x.length / 200000)); for (let i = 0; i < tr.x.length; i += st) { const x = tr.x[i], y = tr.y[i]; if (x >= ax.xlim[0] && x <= ax.xlim[1] && y >= -M && y <= M && (!ax.ylog || y > 0)) v.push(y); } }
  }
  if (v.length < 2) return null; const a = Float64Array.from(v).sort(), q = f => a[Math.min(a.length - 1, Math.max(0, Math.round(f * (a.length - 1))))];
  let l = q(lo), h = q(hi); if (!(h > l)) { const d = Math.abs(l) * 0.05 || 1; l -= d; h += d; }
  if (ax.ylog) { const la = Math.log10(l), lb = Math.log10(h), p = (lb - la) * 0.05 || 0.5; return [Math.pow(10, la - p), Math.pow(10, lb + p)]; }
  const p = (h - l) * 0.05; return [l - p, h + p];
}
// Referans aralığı (Ref Min / Ref Max): kesikli kırmızı sınır çizgileri + aralık dışı örneklere kırmızı işaret
// (yoğun görünümde piksel sütunu başına: sütunun en küçüğü / en büyüğü sınırı aşıyorsa o uçta)
function drawRefMarks(ctx, ch, ax, P, i0, i1, x0, x1, xs, Y) {
  const r = ax.rect, [lo, hi] = ch.ref, RED = '#d62728';
  ctx.save(); ctx.strokeStyle = RED; ctx.fillStyle = RED; ctx.globalAlpha = 0.85; ctx.lineWidth = 1; ctx.setLineDash([6, 4]); ctx.font = fzNote(10); ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
  for (const [v, nm] of [[lo, 'ref min'], [hi, 'ref max']]) { if (!isFinite(v) || (ax.ylog && v <= 0)) continue; const y = Math.round(Y(v)) + 0.5; if (y < r.y || y > r.y + r.h) continue; ctx.beginPath(); ctx.moveTo(r.x, y); ctx.lineTo(r.x + r.w, y); ctx.stroke(); ctx.fillText(nm + ' ' + fmtNum(v, 5), r.x + r.w - 4, nm === 'ref max' ? y - 2 : y + 2 + Math.round(FZ.box * 10 / 11)); }
  ctx.setLineDash([]); ctx.globalAlpha = 1;
  const data = ch.data, del = ch.del, out = v => v < lo || v > hi, dot = (x, y) => { if (y >= r.y - 3 && y <= r.y + r.h + 3) { ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 6.283); ctx.fill(); } };
  const count = i1 - i0 + 1, W = Math.floor(r.w);
  if (count <= 2 * W) { for (let i = i0; i <= i1; i++) { const v = data[i]; if ((del && del[i]) || !isFinite(v) || !out(v)) continue; dot(r.x + (ch.t(i) - x0) * xs, Y(v)); } }
  else { const dt = (x1 - x0) / W; for (let c = 0; c < W; c++) { const a = Math.max(0, Math.ceil(ch.timeIdx(x0 + c * dt))), b = Math.min(ch.n, Math.ceil(ch.timeIdx(x0 + (c + 1) * dt))); if (b <= a || !ch.minmax(a, b)) continue; if (ch._mn < lo) dot(r.x + c + 0.5, Y(ch._mn)); if (ch._mx > hi) dot(r.x + c + 0.5, Y(ch._mx)); } }
  ctx.restore();
}
/* Yoğun (gürültülü) çizgilerin ekrana boyanması. Binlerce kez üst üste binen tek parça bir çizgiyi tarayıcı 1'den büyük ekran
   ölçeğinde (%125, %150, telefon) alt grafik başına 100+ ms'de boyar. Ekranda: LinePen çizgiyi dik ve sık yerlerde kısa
   parçalara böler; ColPen piksel sütunlarını dikdörtgen olarak boyar. Dışa aktarma (SVG / PNG) her zaman tek parça çizgidir. */
const fastPen = (ctx, P, tr) => !(ctx instanceof SvgCtx) && !P._exp && !(tr.dash && tr.dash.length) && ctx.globalAlpha === 1;
class LinePen {
  constructor(ctx, on) { this.c = ctx; this.on = on; this.n = 0; this.ink = 0; this.x = this.y = this.px = this.py = 0; }
  moveTo(x, y) { this.c.moveTo(x, y); this.x = x; this.y = y; }
  lineTo(x, y) {
    const c = this.c; c.lineTo(x, y); if (!this.on) return;
    this.ink += Math.abs(y - this.y); this.px = this.x; this.py = this.y; this.x = x; this.y = y;
    if (++this.n >= 16 && this.ink > 400) { c.stroke(); c.beginPath(); c.moveTo(this.px, this.py); c.lineTo(x, y); this.n = 0; this.ink = 0; }
  }
}
// kelime sınırlarından satırlara böler; satır sonları korunur
function wrapText(ctx, s, max) {
  const out = []; for (const ln of String(s).split('\n')) { let c = ''; for (const w of ln.split(' ')) { const n = c ? c + ' ' + w : w; if (c && ctx.measureText(n).width > max) { out.push(c); c = w; } else c = n; } out.push(c); } return out;
}
class ColPen {   // sütunlar soldan sağa: col(px, y uçları); cut(): çizgiyi keser; from / to: görünüm dışındaki komşu örneğe bağlantı
  constructor(ctx, P, tr) { this.c = ctx; this.P = P; this.fast = fastPen(ctx, P, tr); this.a = []; this.last = null; this.ink = 0; this.n = 0; }
  from(x, y) { this.a.push(0, x, y, 0); this.last = y; }
  cut() { this.last = null; }
  col(px, ya, yb) {
    const l = this.last, up = l === null || Math.abs(l - ya) <= Math.abs(l - yb);   // çizgi sütuna yakın ucundan girer
    this.a.push(l === null ? 1 : 2, px, up ? ya : yb, up ? yb : ya); this.ink += Math.abs(ya - yb); this.n++; this.last = up ? yb : ya;
  }
  to(x, y) { this.a.push(4, x, y, 0); }
  end() {
    const a = this.a, c = this.c, N = a.length;
    if (!this.fast || this.ink < 6 * this.n) {
      const p = new LinePen(c, this.fast); c.beginPath();
      for (let i = 0; i < N; i += 4) { const k = a[i], x = a[i + 1], y = a[i + 2], z = a[i + 3]; if (k === 0) p.moveTo(x, y); else if (k === 4) p.lineTo(x, y); else { if (k === 1) p.moveTo(x, y); p.lineTo(x, y); p.lineTo(x, z); } }
      c.stroke(); return;
    }
    const d = this.P.dpr || 1, lw = c.lineWidth, h2 = lw / 2; let ly = null, lx = 0;
    c.beginPath();
    for (let i = 0; i < N; i += 4) {
      const k = a[i], x = a[i + 1], y = a[i + 2], z = a[i + 3];
      if (k === 0) { ly = y; lx = x; continue; }
      if (k === 4) { if (ly !== null) { c.moveTo(lx, ly); c.lineTo(x, y); } continue; }
      if (k === 1) ly = null;
      let t = Math.min(y, z), b = Math.max(y, z);
      if (ly !== null) { if (x - lx > 1.5) { c.moveTo(lx, ly); c.lineTo(x, y); } else { if (ly < t) t = ly; if (ly > b) b = ly; } }   // yan sütuna dikey bağlantı; boş sütunlar çizgiyle geçilir
      if (b - t < lw) { const m = (t + b) / 2; t = m - h2; b = m + h2; }
      const L = Math.round((x - h2) * d), R = Math.max(L + 1, Math.round((x + h2) * d));
      c.fillRect(L / d, t, (R - L) / d, b - t); ly = z; lx = x;
    }
    c.stroke();
  }
}
function drawTrace(ctx, tr, ax, P, T) {
  const r = ax.rect; ctx.lineWidth = tr.width || 1; ctx.strokeStyle = tr.color; ctx.fillStyle = tr.color; ctx.lineJoin = 'round';
  if (tr.paint) { ctx.save(); tr.paint(ctx, ax, P, T); ctx.restore(); return; }
  if (tr.kind === 'ts') {
    const ch = tr.ch;
    if (!ch.data) { ctx.fillStyle = T.muted; ctx.textAlign = 'center'; ctx.font = '12px system-ui'; ctx.fillText('Yükleniyor… ' + (ch._lp > 0 ? pctTxt(ch._lp) + ' · ' : '') + ch.label, r.x + r.w / 2, r.y + r.h / 2); return; }
    const x0 = ax.xlim[0], x1 = ax.xlim[1];
    const f0 = ch.timeIdx(x0), f1 = ch.timeIdx(x1);
    const i0 = Math.max(0, Math.floor(f0) - 1), i1 = Math.min(ch.n - 1, Math.ceil(f1) + 1);
    if (i1 < i0) return;
    const W = r.w, count = i1 - i0 + 1, y0 = ax.ylim[0], y1 = ax.ylim[1], ys = ax.ylog ? 0 : r.h / (y1 - y0);
    const Y = v => ax.ylog ? P.yPx(ax, v) : r.y + r.h - (v - y0) * ys, xs = r.w / (x1 - x0);
    const data = ch.data, del = ch.del;
    if (count <= 2 * W) {
      const lp = new LinePen(ctx, count > 64 && fastPen(ctx, P, tr)); ctx.beginPath(); let pen = false, dRun = 0;   // silinen kısa boşluklar (≤20 örnek) çizgiyle köprülenir; NaN ve uzun silinmiş aralıklar çizgiyi keser
      for (let i = i0; i <= i1; i++) {
        const v = data[i];
        if (del && del[i]) { dRun++; continue; }
        if (!isFinite(v) || (ax.ylog && v <= 0)) { pen = false; dRun = 0; continue; }
        const x = r.x + (ch.t(i) - x0) * xs, y = Y(v);
        if (!pen || dRun > 20) { lp.moveTo(x, y); pen = true; } else lp.lineTo(x, y);
        dRun = 0;
      }
      ctx.stroke();
      if (count < W / 3) { // az örnek: işaretçi
        for (let i = i0; i <= i1; i++) { const v = data[i]; if ((del && del[i]) || !isFinite(v)) continue; const x = r.x + (ch.t(i) - x0) * xs, y = Y(v); ctx.fillRect(x - 2, y - 2, 4, 4); }
      }
    } else {
      // sütun başına min/max. Örneği olmayan sütunlar (seyrek / düzensiz örnekleme, kayıp paket) çizgiyi kesmez:
      // inceltmesiz çizimdeki gibi komşu örnekler birleştirilir; yalnız tümü NaN / silinmiş sütun çizgiyi keser.
      // Görünümün hemen dışındaki komşu örneğe de bağlanılır (kenarlarda çizgi kopmasın).
      const cols = Math.floor(W), dt = (x1 - x0) / cols;
      const ok = i => i >= 0 && i < ch.n && !(del && del[i]) && isFinite(data[i]) && !(ax.ylog && data[i] <= 0);
      const cp = new ColPen(ctx, P, tr); let lastB = -1;
      const a0 = Math.ceil(ch.timeIdx(x0));
      if (a0 > 0 && ok(a0 - 1)) { const px = r.x + (ch.t(a0 - 1) - x0) * xs; cp.from(px, Y(data[a0 - 1])); }
      for (let c = 0; c < cols; c++) {
        const a = Math.ceil(ch.timeIdx(x0 + c * dt)), b = Math.ceil(ch.timeIdx(x0 + (c + 1) * dt));
        const aa = Math.max(0, a), bb = Math.min(ch.n, b); if (bb <= aa) continue;
        lastB = bb;
        if (!ch.minmax(aa, bb) || (ax.ylog && ch._mx <= 0)) { cp.cut(); continue; }
        const px = r.x + c + 0.5, ya = Y(ax.ylog && ch._mn <= 0 ? ch._mx : ch._mn), yb = Y(ch._mx);
        cp.col(px, ya, yb);
      }
      if (cp.last !== null && lastB >= 0 && ok(lastB)) cp.to(r.x + (ch.t(lastB) - x0) * xs, Y(data[lastB]));
      cp.end();
    }
    if (ch.ref && P.refShow !== false) drawRefMarks(ctx, ch, ax, P, i0, i1, x0, x1, xs, Y);
  } else if (tr.bars) { // histogram çubukları
    const x = tr.x, y = tr.y, w = tr.bars; ctx.globalAlpha = tr.alpha || 0.7;
    for (let i = 0; i < x.length; i++) { if (!(y[i] > 0) && (ax.ylog || !y[i])) continue; const a = P.xPx(ax, x[i] - w / 2), b = P.xPx(ax, x[i] + w / 2); if (b < r.x || a > r.x + r.w) continue; const y0 = P.yPx(ax, ax.ylog ? ax.ylim[0] : 0), y1 = P.yPx(ax, y[i]); ctx.fillRect(a + .5, Math.min(y0, y1), Math.max(1, b - a - 1), Math.abs(y0 - y1)); }
    ctx.globalAlpha = 1;
  } else if (tr.segs) { // sırasız çizgi parçaları (NaN ile ayrılmış; ör. hata çubukları)
    const x = tr.x, y = tr.y; ctx.beginPath(); let pen = false;
    for (let i = 0; i < x.length; i++) { const xv = x[i], yv = y[i]; if (!isFinite(xv) || !isFinite(yv) || (ax.ylog && yv <= 0) || (ax.xlog && xv <= 0)) { pen = false; continue; } const px = P.xPx(ax, xv), py = P.yPx(ax, yv); if (!pen) { ctx.moveTo(px, py); pen = true; } else ctx.lineTo(px, py); }
    ctx.stroke();
  } else if (tr.marker) { // dağılım (scatter) işaretçileri
    const x = tr.x, y = tr.y, n = x.length, sz = tr.msize || 4, svg = ctx instanceof SvgCtx, step = Math.max(1, Math.floor(n / (svg ? 15000 : 200000)));
    let lut = null, cv = tr.cval; if (cv) { lut = cmapLUT('viridis'); }
    ctx.globalAlpha = tr.alpha || (n > 20000 ? 0.35 : n > 2000 ? 0.55 : 0.85);
    for (let i = 0; i < n; i += step) {
      const xv = x[i], yv = y[i]; if (!isFinite(xv) || !isFinite(yv) || (ax.ylog && yv <= 0) || (ax.xlog && xv <= 0)) continue; const px = P.xPx(ax, xv), py = P.yPx(ax, yv);
      if (px < r.x - sz || px > r.x + r.w + sz || py < r.y - sz || py > r.y + r.h + sz) continue;
      if (cv) { const q = Math.max(0, Math.min(255, Math.round((cv[i] - tr.cmin) / ((tr.cmax - tr.cmin) || 1) * 255))); ctx.fillStyle = `rgb(${lut[q * 3]},${lut[q * 3 + 1]},${lut[q * 3 + 2]})`; }
      ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
  } else { // xy
    const x = tr.x, y = tr.y, n = x.length; if (!n) return;
    const i0 = Math.max(0, lowerBound(x, ax.xlim[0]) - 1), i1 = Math.min(n - 1, lowerBound(x, ax.xlim[1]) + 1), count = i1 - i0 + 1;
    const W = r.w;
    ctx.beginPath();
    if (tr.area && !ax.ylog) { // alan: çizginin altı sıfıra kadar doldurulur
      const yb = P.yPx(ax, 0); ctx.globalAlpha = 0.3; let run = null; const fillRun = () => { if (run && run.length > 1) { ctx.beginPath(); ctx.moveTo(run[0][0], yb); for (const [px, py] of run) ctx.lineTo(px, py); ctx.lineTo(run[run.length - 1][0], yb); ctx.closePath(); ctx.fill(); } run = null; };
      const st = Math.max(1, Math.floor(count / (2 * W))); for (let i = i0; i <= i1; i += st) { const v = y[i]; if (!isFinite(v) || (ax.xlog && x[i] <= 0)) { fillRun(); continue; } (run || (run = [])).push([P.xPx(ax, x[i]), P.yPx(ax, v)]); } fillRun(); ctx.globalAlpha = 1; ctx.beginPath();
    }
    if (tr.dash) ctx.setLineDash(tr.dash);
    // zaman çizgisiyle aynı kural: piksel başına 2'den çok nokta varsa sütun (en küçük–en büyük), yoksa çizgi. Logaritmik X'te çok
    // noktalı izin seyrek sol kesimi yine çizgi, sıklaşan sağ kesimi sütun olarak çizilir
    let js = count <= 2 * W ? i1 : i0;
    if (ax.xlog && js === i0) { let j = i0, p0 = NaN; for (; j <= i1; j++) { if (!(x[j] > 0)) continue; const p = P.xPx(ax, x[j]); if (p - p0 < .5) { j--; break; } p0 = p; } if (j < i1 && i1 - j > 64) js = j; else if (j > i1) js = i1; }
    if (js > i0) {
      const lp = new LinePen(ctx, js - i0 > 64 && fastPen(ctx, P, tr)); let pen = false;
      for (let i = i0; i <= js; i++) { const v = y[i]; if (!isFinite(v) || (ax.ylog && v <= 0) || (ax.xlog && x[i] <= 0)) { pen = false; continue; } const px = P.xPx(ax, x[i]), py = P.yPx(ax, v); if (!pen) { lp.moveTo(px, py); pen = true; } else lp.lineTo(px, py); }
      ctx.stroke();
      if (tr.pts && count < W / 3) for (let i = i0; i <= i1; i++) { const v = y[i]; if (!isFinite(v) || (ax.ylog && v <= 0) || (ax.xlog && x[i] <= 0)) continue; ctx.fillRect(P.xPx(ax, x[i]) - 2, P.yPx(ax, v) - 2, 4, 4); }   // az nokta: zaman grafiğindeki gibi işaretçi
    }
    if (js < i1) {
      // sütun başına min/max; örneği olmayan sütunlar çizgiyi kesmez (inceltmesiz çizimle aynı), NaN keser (brk).
      // Görünüm dışındaki komşu örneklere de bağlanılır.
      const cols = Math.floor(W), mn = new Float64Array(cols).fill(Infinity), mx = new Float64Array(cols).fill(-Infinity), brk = new Uint8Array(cols);
      let gap = false, left = -1, right = -1, rightGap = false, conn = -1;
      if (js > i0 && isFinite(y[js]) && !(ax.ylog && y[js] <= 0) && P.xPx(ax, x[js]) >= r.x) conn = js;   // çizgi kesimine bağlantı
      for (let i = js; i <= i1; i++) {
        const v = y[i]; if (!isFinite(v) || !isFinite(x[i]) || (ax.ylog && v <= 0) || (ax.xlog && x[i] <= 0)) { gap = true; left = -1; continue; }
        const c = Math.floor(P.xPx(ax, x[i]) - r.x);
        if (c < 0) { left = i; gap = false; continue; }
        if (c >= cols) { if (right < 0) { right = i; rightGap = gap; } continue; }
        if (gap) { brk[c] = 1; gap = false; }
        if (v < mn[c]) mn[c] = v; if (v > mx[c]) mx[c] = v;
      }
      const cp = new ColPen(ctx, P, tr);
      if (conn >= 0) left = conn;
      if (left >= 0) cp.from(P.xPx(ax, x[left]), P.yPx(ax, y[left]));
      for (let c = 0; c < cols; c++) { if (mn[c] === Infinity) continue; const px = r.x + c + .5, ya = P.yPx(ax, mn[c]), yb = P.yPx(ax, mx[c]); if (brk[c]) cp.cut(); cp.col(px, ya, yb); }
      if (cp.last !== null && right >= 0 && !rightGap) cp.to(P.xPx(ax, x[right]), P.yPx(ax, y[right]));
      cp.end();
    }
    ctx.setLineDash([]);
    if (tr.peaks) { ctx.fillStyle = T.fg; ctx.font = fzBox(); ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; for (const p of tr.peaks) { const px = P.xPx(ax, p.x), py = P.yPx(ax, p.y); if (px < r.x || px > r.x + r.w || py < r.y || py > r.y + r.h) continue; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(px, py, 3, 0, 6.283); ctx.stroke(); const txt = fmtNum(p.x, 5) + ' Hz', w = ctx.measureText(txt).width; let ly = py - 7; const box = () => [px - w / 2, ly - 12, px + w / 2, ly + 2]; let b = box(), tries = 0; while (ax._lab.some(o => !(b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3])) && tries++ < 6) { ly -= 13; b = box(); } if (b[1] < r.y) continue; ax._lab.push(b); ctx.fillStyle = tr.color; ctx.fillText(txt, px, ly); } }
  }
}
function nearest(P, ax, tr, px, py) {
  if (tr.marker) { let best = null; const x = tr.x, y = tr.y, step = Math.max(1, Math.floor(x.length / 300000)); for (let i = 0; i < x.length; i += step) { if (!isFinite(x[i]) || !isFinite(y[i])) continue; const d = Math.hypot(P.xPx(ax, x[i]) - px, P.yPx(ax, y[i]) - py); if (!best || d < best.d) best = {tr, d, x: x[i], y: y[i], i}; } return best; }
  if (tr.bars || tr.segs) return null;
  if (tr.kind === 'ts') {
    const ch = tr.ch; if (!ch.data) return null;
    const x = P.pxX(ax, px), fi = ch.timeIdx(x), spp = Math.max(1, (ax.xlim[1] - ax.xlim[0]) / ax.rect.w * (ch.n / Math.max(1e-9, ch.t(ch.n - 1) - ch.t(0)))), w = Math.ceil(spp * 3);
    const a = Math.max(0, Math.floor(fi) - w), b = Math.min(ch.n - 1, Math.ceil(fi) + w); let best = null;
    for (let i = a; i <= b; i++) {
      if ((ch.del && ch.del[i]) || !isFinite(ch.data[i])) continue;
      const X = P.xPx(ax, ch.t(i)), Yp = P.yPx(ax, ch.data[i]), d = Math.hypot(X - px, Yp - py);
      if (!best || d < best.d) best = {tr, d, x: ch.t(i), y: ch.data[i], i};
    }
    return best;
  }
  const x = tr.x, y = tr.y, xv = P.pxX(ax, px); let i = lowerBound(x, xv); let best = null;
  for (let k = Math.max(0, i - 40); k < Math.min(x.length, i + 40); k++) { if (!isFinite(y[k])) continue; const d = Math.hypot(P.xPx(ax, x[k]) - px, P.yPx(ax, y[k]) - py); if (!best || d < best.d) best = {tr, d, x: x[k], y: y[k], i: k}; }
  return best;
}
// Silinen noktalar (Silinenleri göster): görünen aralıkta soluk gri küçük kareler; piksel başına bir işaret (milyonlarca noktada da hızlı)
function drawDeleted(ctx, tr, ax, P, T) {
  const ch = tr.ch, del = ch.del, d = ch.data, r = ax.rect;
  const a = Math.max(0, Math.floor(ch.timeIdx(ax.xlim[0]))), b = Math.min(ch.n, Math.ceil(ch.timeIdx(ax.xlim[1])) + 1);
  const W = Math.ceil(r.w) + 2, H = Math.ceil(r.h) + 2, seen = new Uint8Array(W * H);
  ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip(); ctx.fillStyle = T.del || '#9aa0a6'; ctx.globalAlpha = 0.85;
  for (let i = a; i < b; i++) {
    if (!del[i]) continue; const v = d[i]; if (!isFinite(v) || (ax.ylog && v <= 0)) continue;
    const x = P.xPx(ax, ch.t(i)), y = P.yPx(ax, v), cx = Math.round(x - r.x), cy = Math.round(y - r.y);
    if (cx < 0 || cy < 0 || cx >= W || cy >= H) continue; const k = cy * W + cx; if (seen[k]) continue; seen[k] = 1;
    ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
  }
  ctx.restore();
}
// seçim içindeki noktalar; wantDel: yalnız silinmiş (maskelenmiş) noktalar — geri getirme için
function pointsIn(tr, sel, wantDel) {
  const ch = tr.ch, data = ch.data, del = ch.del; if (wantDel && !del) return new Uint32Array(0);
  let xa, xb, ya, yb;
  if (sel.type === 'box') { xa = sel.x0; xb = sel.x1; ya = sel.y0; yb = sel.y1; }
  else { xa = Infinity; xb = -Infinity; ya = Infinity; yb = -Infinity; for (const p of sel.poly) { xa = Math.min(xa, p[0]); xb = Math.max(xb, p[0]); ya = Math.min(ya, p[1]); yb = Math.max(yb, p[1]); } }
  const i0 = Math.max(0, Math.floor(ch.timeIdx(xa)) - 1), i1 = Math.min(ch.n - 1, Math.ceil(ch.timeIdx(xb)) + 1);
  const out = [];
  for (let i = i0; i <= i1; i++) {
    if (!!(del && del[i]) !== !!wantDel) continue; const v = data[i]; if (!(v >= ya && v <= yb)) continue;
    const t = ch.t(i); if (t < xa || t > xb) continue;
    if (sel.type === 'lasso' && !inPoly(t, v, sel.poly)) continue;
    out.push(i);
  }
  return Uint32Array.from(out);
}
function inPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/* ---------- Spektrogram görünümü ---------- */
const CMAPS = {
  viridis: ['#440154', '#482878', '#3e4a89', '#31688e', '#26828e', '#1f9e89', '#35b779', '#6ece58', '#b5de2b', '#fde725'],
  turbo: ['#30123b', '#4662d7', '#36aaf9', '#1ae4b6', '#72fe5e', '#c7ef34', '#faba39', '#f66b19', '#ca2a04', '#7a0403'],
  inferno: ['#000004', '#1b0c41', '#4a0c6b', '#781c6d', '#a52c60', '#cf4446', '#ed6925', '#fb9b06', '#f7d13d', '#fcffa4'],
  magma: ['#000004', '#180f3d', '#440f76', '#721f81', '#9e2f7f', '#cd4071', '#f1605d', '#fd9668', '#feca8d', '#fcfdbf'],
  jet: ['#00007f', '#0000ff', '#007fff', '#00ffff', '#7fff7f', '#ffff00', '#ff7f00', '#ff0000', '#7f0000'],
  gri: ['#000000', '#ffffff']
};
function cmapLUT(name) {
  const st = (CMAPS[name] || CMAPS.viridis).map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  const lut = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) { const p = i / 255 * (st.length - 1), a = Math.min(st.length - 2, Math.floor(p)), f = p - a; for (let k = 0; k < 3; k++) lut[i * 3 + k] = st[a][k] * (1 - f) + st[a + 1][k] * f; }
  return lut;
}
// Spektrogram: tıklama imleç (t, f) koyar; slices = true iken sağda o andaki spektrum, altta o frekanstaki seviye-zaman kesiti
// çizilir. logF = true: logaritmik frekans ekseni (görüntü log uzayında yeniden örneklenir).
class SpecView {
  constructor(canvas) {
    this.cv = canvas; this.spec = null; this.xlim = [0, 1]; this.ylim = [0, 1]; this.cmap = 'viridis'; this.clim = [-100, 0];
    this.dirty = false; this.onHover = () => {}; this.onCursor = () => {}; this.cur = null; this.slices = false; this.logF = false;
    this.dpr = devicePixelRatio || 1;
    this._ro = new ResizeObserver(() => this.resize()); this._ro.observe(canvas.parentElement);
    canvas.addEventListener('wheel', e => this._wheel(e), {passive: false});
    canvas.addEventListener('pointerdown', e => { const [px, py] = this.pos(e); this.drag = {px, py, xl: this.xlim.slice(), yl: this.ylim.slice(), moved: false}; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => this._move(e));
    canvas.addEventListener('pointerup', e => { const d = this.drag; this.drag = null; if (d && !d.moved && e.button === 0) { const [px, py] = this.pos(e); this.setCursorPx(px, py); } });
    canvas.addEventListener('dblclick', () => this.fit());
    this.resize();
  }
  resize() { const p = this.cv.parentElement; this.W = p.clientWidth; this.H = p.clientHeight; if (!this.W) return; this.dpr = devicePixelRatio || 1; this.cv.width = this.W * this.dpr; this.cv.height = this.H * this.dpr; this.cv.style.width = this.W + 'px'; this.cv.style.height = this.H + 'px'; this.invalidate(); }
  pos(e) { const b = this.cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }
  rect() { const sl = this.slices && this.W > 520 && this.H > 320, m = fzM(), y = 1 + FZ.tick; return {x: m.L, y, w: this.W - m.L - this.mr() - (sl ? 160 : 0), h: this.H - y - m.B - (sl ? 120 : 0)}; }
  mr() { return Math.round(37 + 49 * FZ.tick / 11); }
  fMin() { return this.spec ? this.spec.df : 1; }
  // frekans ↔ eksen koordinatı (u) ↔ piksel
  u(f) { return this.logF ? Math.log10(Math.max(f, this.fMin() * 0.5)) : f; }
  uInv(u) { return this.logF ? Math.pow(10, u) : u; }
  fyl() { const lo = this.logF ? Math.max(this.ylim[0], this.fMin()) : this.ylim[0]; return [this.u(lo), this.u(this.ylim[1])]; }
  fy(f, r) { const [a, b] = this.fyl(); return r.y + r.h - (this.u(f) - a) / ((b - a) || 1) * r.h; }
  pyF(py, r) { const [a, b] = this.fyl(); return this.uInv(a + (1 - (py - r.y) / r.h) * (b - a)); }
  setSpec(s, fs, t0) {
    this.spec = s; this.fs = fs; this.t0 = t0 || 0; this.cur = null;
    // yüzdelik dilimlerle otomatik renk aralığı
    const smp = []; const st = Math.max(1, Math.floor(s.z.length / 20000)); for (let i = 0; i < s.z.length; i += st) smp.push(s.z[i]); smp.sort((a, b) => a - b);
    const hi = smp[Math.floor(smp.length * 0.998)]; this.clim = [Math.max(smp[Math.floor(smp.length * 0.05)], hi - 110), hi];
    this.fit(); this.rebuild();
  }
  setLog(on) { this.logF = !!on; if (this.spec) { this.ylim = [this.logF ? Math.max(this.ylim[0], this.fMin()) : this.ylim[0], this.ylim[1]]; this.rebuild(); } else this.invalidate(); }
  fit() { if (!this.spec) return; const s = this.spec; this.xlim = [this.t0 + s.tStart, this.t0 + s.tStart + (s.nf - 1) * s.dt]; if (this.xlim[1] <= this.xlim[0]) this.xlim[1] = this.xlim[0] + 1; this.ylim = [this.logF ? this.fMin() : 0, this.fs / 2]; this.invalidate(); }
  bin(t, f) { const s = this.spec; return [Math.max(0, Math.min(s.nf - 1, Math.round((t - this.t0 - s.tStart) / s.dt))), Math.max(0, Math.min(s.nb - 1, Math.round(f / s.df)))]; }
  rebuild() {
    const s = this.spec; if (!s) return;
    // görüntü satırları u ekseninde eşit aralıklı: doğrusal → her satır bir bin; log → M satır, en yakın bin
    let M, u0, u1, rowBin;
    if (this.logF) { M = Math.min(1024, Math.max(256, s.nb)); u0 = Math.log10(s.df * 0.5); u1 = Math.log10((s.nb - 0.5) * s.df); rowBin = new Int32Array(M); for (let j = 0; j < M; j++) rowBin[j] = Math.max(0, Math.min(s.nb - 1, Math.round(Math.pow(10, u0 + (j + 0.5) / M * (u1 - u0)) / s.df))); }
    else { M = s.nb; u0 = -s.df / 2; u1 = (s.nb - 0.5) * s.df; rowBin = null; }
    this.imgU = [u0, u1];
    const c = document.createElement('canvas'); c.width = s.nf; c.height = M; const g = c.getContext('2d'), im = g.createImageData(s.nf, M), lut = cmapLUT(this.cmap);
    const [lo, hi] = this.clim, sc = 255 / ((hi - lo) || 1);
    for (let f = 0; f < s.nf; f++) for (let j = 0; j < M; j++) { const k = rowBin ? rowBin[j] : j; const v = Math.max(0, Math.min(255, Math.round((s.z[f * s.nb + k] - lo) * sc))); const o = ((M - 1 - j) * s.nf + f) * 4; im.data[o] = lut[v * 3]; im.data[o + 1] = lut[v * 3 + 1]; im.data[o + 2] = lut[v * 3 + 2]; im.data[o + 3] = 255; }
    g.putImageData(im, 0, 0); this.img = c; this.invalidate();
  }
  invalidate() { if (this._raf) return; this._raf = requestAnimationFrame(() => { this._raf = null; this.draw(); }); }
  draw() { const ctx = this.cv.getContext('2d'); ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); this.render(ctx, this.W, this.H, curTheme()); }
  toPNG(scale = 2, light = true) { const c = document.createElement('canvas'); c.width = this.W * scale; c.height = this.H * scale; const g = c.getContext('2d'); g.scale(scale, scale); this.render(g, this.W, this.H, light ? THEMES.light : curTheme()); return c; }
  toSVG(light = true) { const c = new SvgCtx(this.W, this.H); this.render(c, this.W, this.H, light ? THEMES.light : curTheme()); return c.toString(); }
  // kesitler: o andaki spektrum (dB, bin başına) ve o frekanstaki zaman geçmişi
  sliceT(t) { const s = this.spec, [fi] = this.bin(t, 0), out = new Float64Array(s.nb); for (let k = 0; k < s.nb; k++) out[k] = s.z[fi * s.nb + k]; return out; }
  sliceF(f) { const s = this.spec, [, ki] = this.bin(0, f), out = new Float64Array(s.nf); for (let i = 0; i < s.nf; i++) out[i] = s.z[i * s.nb + ki]; return out; }
  setCursorPx(px, py) {
    const r = this.rect(); if (!this.spec || px < r.x || px > r.x + r.w || py < r.y || py > r.y + r.h) return;
    this.setCursor(this.xlim[0] + (px - r.x) / r.w * (this.xlim[1] - this.xlim[0]), this.pyF(py, r));
  }
  setCursor(t, f) {
    if (!this.spec || t == null) { this.cur = null; this.invalidate(); this.onCursor(null); return; }
    const s = this.spec, [fi, ki] = this.bin(t, f); this.cur = {t: this.t0 + s.tStart + fi * s.dt, f: ki * s.df, v: s.z[fi * s.nb + ki], fi, ki};
    this.invalidate(); this.onCursor(this.cur);
  }
  render(ctx, W, H, T) {
    ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
    if (!this.spec) { ctx.fillStyle = T.muted; ctx.textAlign = 'center'; ctx.font = '14px system-ui'; ctx.fillText('Spektrogram için bir iz seçip "Hesapla"ya basın', W / 2, H / 2); return; }
    const r = this.rect(), s = this.spec, fm = fzM();
    const tx = t => r.x + (t - this.xlim[0]) / (this.xlim[1] - this.xlim[0]) * r.w, fy = f => this.fy(f, r);
    ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    // görüntü koordinatları: x → kare, y → satır (üstte yüksek frekans, satırlar u ekseninde eşit)
    const tA = this.t0 + s.tStart, fA = t => (t - tA) / s.dt, M = this.img.height, [iu0, iu1] = this.imgU, [ua, ub] = this.fyl();
    const rowOf = u => M - (u - iu0) / (iu1 - iu0) * M;   // u → kaynak satır (üst kenar 0)
    const sx0 = fA(this.xlim[0]) + 0.5, sx1 = fA(this.xlim[1]) + 0.5, sy0 = rowOf(ub), sy1 = rowOf(ua);
    ctx.imageSmoothingEnabled = false;
    const cx0 = Math.max(0, sx0), cx1 = Math.min(s.nf, sx1), cy0 = Math.max(0, sy0), cy1 = Math.min(M, sy1);
    if (cx1 > cx0 && cy1 > cy0) {
      const dX0 = r.x + (cx0 - sx0) / (sx1 - sx0) * r.w, dX1 = r.x + (cx1 - sx0) / (sx1 - sx0) * r.w, dY0 = r.y + (cy0 - sy0) / (sy1 - sy0) * r.h, dY1 = r.y + (cy1 - sy0) / (sy1 - sy0) * r.h;
      ctx.drawImage(this.img, cx0, cy0, cx1 - cx0, cy1 - cy0, dX0, dY0, dX1 - dX0, dY1 - dY0);
    }
    const c = this.cur;
    if (c) {   // imleç artı işareti
      const X = Math.round(tx(c.t)) + .5, Y = Math.round(fy(c.f)) + .5;
      ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = .9; ctx.setLineDash([4, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X, r.y); ctx.lineTo(X, r.y + r.h); ctx.moveTo(r.x, Y); ctx.lineTo(r.x + r.w, Y); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      const lab = `t = ${fmtNum(c.t, 6)} s  f = ${fmtNum(c.f, 6)} Hz  ${c.v.toFixed(1)} dB`; ctx.font = fzBox(); const w = ctx.measureText(lab).width + 10, bh = 6 + FZ.box;
      let bx = X + 8, by = Y - 5 - bh; if (bx + w > r.x + r.w) bx = X - w - 8; if (by < r.y) by = Y + 6;
      ctx.globalAlpha = .85; ctx.fillStyle = '#000'; bx = Math.max(r.x + 2, bx); ctx.fillRect(bx, by, w, bh); ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(lab, bx + 5, by + bh / 2 + .5);
    }
    ctx.restore();
    ctx.strokeStyle = T.axis; ctx.strokeRect(r.x + .5, r.y + .5, r.w, r.h); ctx.fillStyle = T.fg; ctx.font = fzTick();
    const xt = niceTicks(this.xlim[0], this.xlim[1], Math.max(3, r.w / fm.dx));
    ctx.textAlign = 'center'; ctx.textBaseline = 'top'; for (const v of xt.ticks) ctx.fillText(fmtTick(v, xt.step), tx(v), r.y + r.h + 6);
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of this.fTicks(r.h)) { const y = fy(v.v); if (y < r.y - 1 || y > r.y + r.h + 1) continue; ctx.fillText(v.t, r.x - 6, y); }
    ctx.fillStyle = T.muted; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.font = fzLab(); ctx.fillText('Zaman (s)', r.x + r.w / 2, r.y + r.h + fm.XL + 1);
    ctx.save(); ctx.translate(fm.LX + 1, r.y + r.h / 2); ctx.rotate(-Math.PI / 2); ctx.textBaseline = 'middle'; ctx.fillText('Frekans (Hz)' + (this.logF ? ' — log' : ''), 0, 0); ctx.restore();
    // renk çubuğu
    ctx.font = fzTick(); const bx = this.W - this.mr() + 18, bw = 14, lut = cmapLUT(this.cmap);
    for (let i = 0; i < r.h; i++) { const v = Math.round((1 - i / r.h) * 255); ctx.fillStyle = `rgb(${lut[v * 3]},${lut[v * 3 + 1]},${lut[v * 3 + 2]})`; ctx.fillRect(bx, r.y + i, bw, 1.5); }
    ctx.strokeStyle = T.axis; ctx.strokeRect(bx + .5, r.y + .5, bw, r.h); ctx.fillStyle = T.fg; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const ct = niceTicks(this.clim[0], this.clim[1], 6); for (const v of ct.ticks) { const y = r.y + r.h - (v - this.clim[0]) / (this.clim[1] - this.clim[0]) * r.h; ctx.fillText(fmtTick(v, ct.step), bx + bw + 5, y); }
    ctx.fillStyle = T.muted; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText('dB', bx, r.y);
    if (this.slices && this.W > 520 && this.H > 320) this.renderSlices(ctx, r, T, tx, fy);
  }
  fTicks(h) {
    if (!this.logF) { const yt = niceTicks(this.ylim[0], this.ylim[1], Math.max(3, h / fzM().dy)); return yt.ticks.map(v => ({v, t: fmtTick(v, yt.step)})); }
    const lo = Math.max(this.ylim[0], this.fMin()), hi = this.ylim[1], out = [];
    for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) for (const m of (hi / lo > 300 ? [1] : [1, 2, 5])) { const v = m * Math.pow(10, e); if (v >= lo * 0.999 && v <= hi * 1.001) out.push({v, t: fmtNum(v, 3)}); }
    return out;
  }
  renderSlices(ctx, r, T, tx, fy) {
    const s = this.spec, c = this.cur, [lo, hi] = this.clim, rng = (hi - lo) || 1;
    // sağ: spektrum kesiti (yatay dB, dikey frekans — ana grafikle aynı frekans ekseni)
    const R = {x: r.x + r.w + 12, y: r.y, w: 140, h: r.h}, B = {x: r.x, y: r.y + r.h + fzM().B, w: r.w, h: 84};
    ctx.strokeStyle = T.axis; ctx.strokeRect(R.x + .5, R.y + .5, R.w, R.h); ctx.strokeRect(B.x + .5, B.y + .5, B.w, B.h);
    ctx.fillStyle = T.muted; ctx.font = fzNote(10); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(`${fmtNum(lo, 3)} … ${fmtNum(hi, 3)} dB`, R.x + R.w / 2, R.y + R.h + 6);
    if (!c) { ctx.fillText('kesit için tıklayın', R.x + R.w / 2, R.y + R.h / 2); ctx.fillText('Kesit: spektrogram üzerine tıklayın', B.x + B.w / 2, B.y + B.h / 2 - 6); return; }
    ctx.fillText(`t = ${fmtNum(c.t, 5)} s`, R.x + R.w / 2, R.y + 3);
    const sp = this.sliceT(c.t), ts = this.sliceF(c.f);
    ctx.save(); ctx.beginPath(); ctx.rect(R.x, R.y, R.w, R.h); ctx.clip(); ctx.strokeStyle = T.fg; ctx.lineWidth = 1.2; ctx.beginPath();
    for (let k = 0; k < s.nb; k++) { const f = k * s.df; if (this.logF && k === 0) continue; const x = R.x + (sp[k] - lo) / rng * R.w, y = fy(f); k === (this.logF ? 1 : 0) ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.stroke(); ctx.strokeStyle = '#e15759'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(R.x, fy(c.f)); ctx.lineTo(R.x + R.w, fy(c.f)); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
    // alt: zaman kesiti (o frekanstaki seviye)
    ctx.save(); ctx.beginPath(); ctx.rect(B.x, B.y, B.w, B.h); ctx.clip(); ctx.strokeStyle = T.fg; ctx.lineWidth = 1.2; ctx.beginPath();
    const tA = this.t0 + s.tStart; for (let i = 0; i < s.nf; i++) { const x = tx(tA + i * s.dt), y = B.y + B.h - (ts[i] - lo) / rng * B.h; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke(); ctx.strokeStyle = '#e15759'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(tx(c.t), B.y); ctx.lineTo(tx(c.t), B.y + B.h); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
    ctx.fillStyle = T.muted; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(`f = ${fmtNum(c.f, 5)} Hz`, B.x + 4, B.y + 3);
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(fmtNum(hi, 3), B.x - 6, B.y + 6); ctx.fillText(fmtNum(lo, 3), B.x - 6, B.y + B.h - 6);
  }
  _wheel(e) {
    e.preventDefault(); const [px, py] = this.pos(e), r = this.rect(), f = Math.pow(1.0018, e.deltaY * (e.deltaMode === 1 ? 33 : 1));
    const cx = this.xlim[0] + (px - r.x) / r.w * (this.xlim[1] - this.xlim[0]);
    if (e.shiftKey || px < r.x) {
      const [a, b] = this.fyl(), cu = a + (1 - (py - r.y) / r.h) * (b - a), umin = this.u(this.logF ? this.fMin() : 0), umax = this.u(this.fs / 2);
      const na = Math.max(umin, cu - (cu - a) * f), nb = Math.min(umax, cu + (b - cu) * f); if (nb > na) this.ylim = [this.uInv(na), this.uInv(nb)];
    } else this.xlim = [cx - (cx - this.xlim[0]) * f, cx + (this.xlim[1] - cx) * f];
    this.invalidate();
  }
  _move(e) {
    const [px, py] = this.pos(e), r = this.rect();
    if (this.drag) {
      const d = this.drag; if (Math.abs(px - d.px) + Math.abs(py - d.py) > 3) d.moved = true;
      if (d.moved) {
        const dx = (px - d.px) / r.w * (d.xl[1] - d.xl[0]); this.xlim = [d.xl[0] - dx, d.xl[1] - dx];
        const ua = this.u(this.logF ? Math.max(d.yl[0], this.fMin()) : d.yl[0]), ub = this.u(d.yl[1]), du = (py - d.py) / r.h * (ub - ua); this.ylim = [this.uInv(ua + du), this.uInv(ub + du)];
        this.invalidate();
      }
    }
    if (this.spec && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
      const t = this.xlim[0] + (px - r.x) / r.w * (this.xlim[1] - this.xlim[0]), f = this.pyF(py, r), s = this.spec;
      const fi = Math.round((t - this.t0 - s.tStart) / s.dt), ki = Math.round(f / s.df); let v = null; if (fi >= 0 && fi < s.nf && ki >= 0 && ki < s.nb) v = s.z[fi * s.nb + ki];
      this.onHover({t, f, v});
    }
  }
}
