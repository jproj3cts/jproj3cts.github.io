import { layerAbsorbs, layerN } from './coatings.js';
import { COAT_POINTS, coatNs, coatSides, coatWant, stackR } from './coatdesign.js';
import { stackReader } from './stack-read.js';
import { angleWeights, CHANNELS, worstBy } from './film-worst.js';

/* ==========================================================================
   The figures of a coating over its band and its angles, as the Coating designer gives them everywhere: its merit, its
   means, its largest and smallest, and the points they are read at. (JEKray's RF designer and lens workspace have coatdesign.js's own, as they were.)

   How they are read, and why they can be relied on. Along the wavelengths and the angles a stack's reflectance goes up and
   down no faster than its whole thickness allows (a fringe for each half wave of it), so points a few to a fringe miss no
   turn of it; how many that is, is worked out from the stack (firstGrid). R itself can still have a dip far narrower than a
   fringe, the line of a cavity: but the two sums of waves that it is the ratio of have none, and it is by those that the
   largest and the smallest are looked for between the points (core/film-worst.js). The points of the
   design are then checked by reading it at twice as many, of angles and of wavelengths, until nothing changes (bandGrid);
   its tolerance runs, the same stack a little off, are read at the same.
   ========================================================================== */
/* A mean over a band from points evenly spaced from end to end: every point alike but the first and last five, whose weights are Gregory's
   (the trapezoid rule with its ends put right to the sixth order; fewer than 49 points: Simpson's rule, 1 4 2 4 … 4 1), all coming
   to 1. A plain average counts each end twice, as it stands for the half step inside it alone, and it is at a band's ends that most
   coatings are worst: a mirror of ten layers over 450–650 nm came to 0.115 where the integral is 0.104. Away from the ends points all
   alike are the best there is for a curve of fringes: for 40 layers at 121 points Simpson's rule is 0.05% off, this 0.005 */
const GREGORY = [95 / 288, 317 / 240, 23 / 30, 793 / 720, 157 / 160], evens = new Map();
export function evenWeights(n) {
  let w = evens.get(n);
  if (!w) {
    w = Array.from({ length: n }, (_, i) => { const e = Math.min(i, n - 1 - i); return n === 1 ? 1 : n < 49 ? (e === 0 ? 1 : i % 2 ? 4 : 2) / (3 * (n - 1)) : (e < GREGORY.length ? GREGORY[e] : 1) / (n - 1); });
    evens.set(n, w);
  }
  return w;
}
export function evenMean(vals) { const w = evenWeights(vals.length); let s = 0; for (let i = 0; i < vals.length; i++) s += w[i] * vals[i]; return s; }
/* Over the angles: Clenshaw and Curtis's rule, on n steps (even) from 0 to 1 that crowd towards both ends, the angles where
   a reflectance bends most; for a curve as smooth as this its error falls far faster than Simpson's as steps are added, and
   with two of them it is Simpson's rule. { t, w } */
const curtis = new Map();
function curtisRule(n) {
  let r = curtis.get(n);
  if (!r) {
    const t = [], w = [];
    for (let k = 0; k <= n; k++) {
      t.push(k === n ? 1 : (1 - Math.cos(Math.PI * k / n)) / 2);
      let s = 1;
      for (let j = 1; j <= n / 2; j++) s -= (j === n / 2 ? 1 : 2) * Math.cos(2 * Math.PI * j * k / n) / (4 * j * j - 1);
      w.push(n ? (k && k < n ? 1 : 0.5) * s / (n / 2) : 1);
    }
    const all = w.reduce((a, b) => a + b, 0);
    curtis.set(n, r = { t, w: w.map(x => x / all) });
  }
  return r;
}
/* How many points a curve over the band is drawn at (and written to a file): 121, or up to four times as many steps where its
   fringes ask for it. The closest fringes a stack can have, at the band's short end, are lo² / 2nd apart, nd its whole
   optical thickness; six steps to one of them. The figures are read at the same, or, past 481, at as many as they need up to
   sixteen times 120: a stack too thick for either is said to be (film.js thickFringes) */
export const FRINGE_STEPS = 6, BAND_MOST = 4, READ_MOST = 16;
/* (a film's index falls as the wavelength grows, which brings its fringes closer: they go by n − λ dn/dλ, taken from two readings 1% apart) */
const fringeN = (L, nm) => (L.metal ? 0 : L.mat ? Math.max(1, layerN(L, nm) - 100 * (layerN(L, 1.005 * nm) - layerN(L, 0.995 * nm))) : L.n);
export function fringesAcross(layers, spec) {
  const at = nm => layers.reduce((a, L) => a + fringeN(L, nm) * L.d, 0) / (nm * nm), width = 2 * (spec.hi - spec.lo);
  return width * (layers.some(L => L.mat) ? Math.max(...[0, 0.1, 0.3, 0.6, 1].map(k => at(spec.lo + (spec.hi - spec.lo) * k))) : at(spec.lo));
}
const STEPS = [1, 1.5, 2, 3, 4, 6, 8, 12, READ_MOST].map(k => k * (COAT_POINTS - 1) + 1);
const stepsAcross = (layers, spec, most) => { const need = 1 + fringesAcross(layers, spec) * FRINGE_STEPS, end = 1 + most * (COAT_POINTS - 1); return STEPS.find(n => need <= n && n < end) || end; };
export const coatPoints = (layers, spec) => stepsAcross(layers, spec, BAND_MOST);
const cosDeg = d => Math.cos(d * Math.PI / 180);
/* the optical thickness of a stack along the light in it, for light at an angle: what its fringes follow */
const alongIt = (layers, spec, deg, nm = spec.lo) => layers.reduce((a, L) => { if (L.metal) return a; const n = layerN(L, nm), s = spec.n0 * Math.sin(deg * Math.PI / 180) / n; return a + n * L.d * Math.sqrt(Math.max(0, 1 - s * s)); }, 0);

/* ---------- reading ----------
   A band: { nms, pieces, at(nm, ci), q }, the quantity q ('R', 'T' or 'A') at every point of its pieces. A piece is a range of angles:
   { t, w, deg(k or t, nm), part(nm) (its share of the range), v: [angle][wavelength] }, t from 0 to 1 across it. There is
   one, but where the substrate's critical angle is among the angles, or near: up to it, and past it. The reflectance goes up to that
   angle as a square root does, so the first piece's angles crowd to it as the square, in which nothing is steep any more;
   the critical angle is each wavelength's own. Past it a stack that absorbs nothing reflects everything */
const oneAngle = deg => ({ t: [0], w: [1], deg: () => deg, part: null });
function anglesOf(layers, spec, A, nms) {
  const a = spec.theta0 || 0, b = spec.theta, w = b - a;
  if (!(w > 0) || !A) return [oneAngle(a)];
  const { t, w: W } = curtisRule(A);
  if (!nms.some(nm => coatNs(spec, nm) < spec.n0)) return [{ t, w: W, deg: x => (x === 0 ? a : x === 1 ? b : a + w * x), part: null }];
  // (c: the critical angle, or square across; e: where the first piece ends)
  let last = NaN, c = 90, e = b, u = 1;
  const to = nm => { if (nm === last) return; last = nm; c = Math.asin(Math.min(1, coatNs(spec, nm) / spec.n0)) * 180 / Math.PI; e = Math.max(a, Math.min(b, c)); u = c > a ? 1 - Math.sqrt((c - e) / (c - a)) : 0; };
  const under = { t, w: W, deg: (x, nm) => { to(nm); return x === 0 || !u ? a : x === 1 ? e : c - (c - a) * (1 - u * x) ** 2; }, part: (nm, x) => { to(nm); return u ? 2 * (c - a) * (1 - u * x) * u / w : 0; } };
  if (!nms.some(nm => coatNs(spec, nm) < spec.n0 * Math.sin(b * Math.PI / 180))) return [under];
  const over = layers.some(L => layerAbsorbs(L, nms[0], nms[nms.length - 1])) ? { t, w: W, deg: (x, nm) => { to(nm); return x === 1 ? b : e + (b - e) * x * x; }, part: (nm, x) => { to(nm); return 2 * x * (b - e) / w; } }
    : { ...oneAngle(b), part: nm => { to(nm); return (b - e) / w; } };
  return [under, over];
}
const acrossBand = (spec, N, on) => {
  const [lo, hi] = on || [spec.lo, spec.hi], step = (spec.hi - spec.lo) / (N - 1);
  const n = !(hi > lo) ? 1 : on ? 2 * Math.max(1, Math.ceil((hi - lo) / step / 2 - 1e-6)) + 1 : N;
  return Array.from({ length: n }, (_, i) => (n > 1 ? (i === n - 1 ? hi : lo + (hi - lo) * i / (n - 1)) : lo));
};
/* (of a coating's reader: R; what is let through too where a layer absorbs; and what they are made of, a: its nine numbers (at.a) a wavelength. was: the same read at
   half as many wavelengths or steps of angle, whose points are every other one of these, and are not read again) */
function readAll(at, nms, angles, metal, was) {
  const rows = a => a.t.map(() => new Float64Array(nms.length)), pieces = angles.map(a => ({ ...a, v: rows(a), T: metal ? rows(a) : null, a: at.a ? a.t.map(() => new Float64Array(CHANNELS * nms.length)) : null }));
  const by = was && nms.length > 1 && was.nms.length * 2 - 1 === nms.length ? 2 : was && was.nms.length === nms.length ? 1 : 0;
  for (let i = 0; i < nms.length; i++) for (const P of pieces) for (let k = 0; k < P.t.length; k++) {
    if (by && i % by === 0) {
      const O = was.pieces[pieces.indexOf(P)], of = O && (O.t.length === P.t.length ? 1 : O.t.length * 2 - 1 === P.t.length ? 2 : 0), q = k / of, j = i / by;
      if (of && k % of === 0) { P.v[k][i] = O.v[q][j]; if (metal) P.T[k][i] = O.T[q][j]; const a = O.a[q], to = P.a[k]; for (let c = 0; c < CHANNELS; c++) to[i * CHANNELS + c] = a[j * CHANNELS + c]; continue; }
    }
    P.v[k][i] = at(nms[i], cosDeg(P.deg(P.t[k], nms[i])));
    if (metal) P.T[k][i] = at.T;
    if (P.a) { const a = at.a, to = P.a[k]; for (let c = 0, o = i * CHANNELS; c < CHANNELS; c++) to[o + c] = a[c]; }
  }
  return pieces;
}
/* a quantity, at(nm, cosine), read over the band at one angle, degs[0]. N: the
   points across the whole band; on, a part of it ([from, to] nm), to its very ends in steps no longer than the band's */
export function bandOf(at, spec, degs, N, on) { const nms = acrossBand(spec, N, on); return { nms, at, q: '', pieces: readAll(at, nms, [oneAngle(degs[0])]) }; }
/* it at its smallest angle alone */
export function bandFirst(b) {
  const P = b.pieces[0], one = v => v && v.slice(0, 1);
  return { ...b, most: null, least: null, as: null, meant: null, lost: false, pieces: [{ ...oneAngle(P.deg(0, b.nms[0])), v: one(P.v), T: one(P.T), a: one(P.a) }] };
}
/* its reading at that angle, a value a wavelength */
export const bandRow = b => Array.from(b.pieces[0].v[0]);
/* what is let through, and what is absorbed, in place of what is reflected; one minus R where no layer absorbs (whole: the R it is what is left of) */
export function bandAs(b, q) {
  if (q === 'R') return b;
  const f = q === 'T' ? (R, T) => T : (R, T) => { const a = 1 - R - T; return a < 1e-9 ? 0 : a; }, was = b.at;
  return { ...b, q, most: null, least: null, as: null, meant: null, whole: q === 'T' && !b.pieces[0].T ? b : null, at: (nm, ci) => { const R = was(nm, ci); return f(R, was.T); }, pieces: b.pieces.map(P => ({ ...P, v: P.v.map((V, k) => V.map((r, i) => f(r, P.T ? P.T[k][i] : 1 - r))) })) };
}
/* its mean over the wavelengths and the angles (f: of what is made of each reading) */
export function bandMean(b, f) {
  let sum = 0;
  for (const P of b.pieces) for (let k = 0; k < P.t.length; k++) {
    const V = P.v[k], w = evenWeights(V.length); let s = 0;
    for (let i = 0; i < V.length; i++) s += w[i] * (f ? f(V[i]) : V[i]) * (P.part ? P.part(b.nms[i], P.t[k]) : 1);
    sum += P.w[k] * s;
  }
  return sum;
}

/* Its mean over the wavelengths at the worst of the angles: the largest it is at any of them (op 'le': a mean that is to be at most so much) or the
   smallest ('ge'), the angles read or not, and which: { v, deg }. That is what a limit on a mean is of, as a part is measured at one angle at a time.
   Between the angles read the mean goes as the polynomial through all of them (they are Chebyshev's points); the top of that is then read itself, and where the two are not
   the same (MEAN_NEAR, a ten-thousandth of a per cent) the mean is read at twice the angles, until they are.
   Where the critical angle is among them each wavelength has its own angles, and the mean has a corner: there it is read at angles of its own,
   crowded to either side of the corner, and the best of them closed in on. (Found once for a band.) */
const MEAN_NEAR = 1e-6;
export function bandMeanWorst(b, op) {
  const kept = b.meant || (b.meant = {}); if (kept[op]) return kept[op];
  const P = b.pieces[0], s = op === 'le' ? 1 : -1; let best = null;
  if (b.pieces.length === 1 && P.t.length === 1) return kept[op] = { v: bandMean(b), deg: P.deg(0, b.nms[0]) };
  const take = (v, deg) => { if (!best || s * v > s * best.v) best = { v, deg }; return v; }, meanAt = deg => { const ci = cosDeg(deg); return take(evenMean(b.nms.map(nm => b.at(nm, ci))), deg); };
  // (f from lo to hi, its top inside: golden sections)
  const close = (f, lo, hi, n) => { const g = 0.6180339887498949; let c = hi - g * (hi - lo), d = lo + g * (hi - lo), fc = f(c), fd = f(d); for (let k = 0; k < n; k++) { if (fc > fd) { hi = d; d = c; fd = fc; c = hi - g * (hi - lo); fc = f(c); } else { lo = c; c = d; fc = fd; d = lo + g * (hi - lo); fd = f(d); } } return (lo + hi) / 2; };
  if (b.pieces.length === 1 && !P.part) {
    let t = P.t, V = P.v.map((r, k) => take(evenMean(r), P.deg(t[k])));
    for (let turn = 0; ; turn++) {
      const w = new Float64Array(V.length), f = x => { angleWeights(t, x, w); let v = 0; for (let k = 0; k < V.length; k++) v += w[k] * V[k]; return s * v; };
      const n = 4 * (V.length - 1), T = Array.from({ length: n + 1 }, (_, j) => (1 - Math.cos(Math.PI * j / n)) / 2), F = T.map(f); let j = 0; for (let i = 1; i <= n; i++) if (F[i] > F[j]) j = i;
      const top = close(f, T[Math.max(0, j - 1)], T[Math.min(n, j + 1)], 30), off = Math.abs(f(top) - s * meanAt(P.deg(top)));
      if (off < MEAN_NEAR || turn === 3) break;
      // (the curve is not the mean's there: read at twice the angles, those there are being every other one of them)
      const all = curtisRule(2 * (t.length - 1)).t; V = all.map((x, k) => (k % 2 ? take(evenMean(b.nms.map(nm => b.at(nm, cosDeg(P.deg(x))))), P.deg(x)) : V[k / 2])); t = all;
    }
  } else {
    // from the critical angle of the wavelengths, the least and the most (crit), outwards as a square
    const [a, z] = b.angles, c = b.crit.map(x => Math.min(z, Math.max(a, x))), ends = [...new Set([a, ...c, z])], n = Math.max(16, 2 * P.t.length), at = [];
    ends.slice(1).forEach((hi, i) => { const lo = ends[i], up = c.includes(hi), down = c.includes(lo); for (let k = 0; k <= n; k++) { const x = k / n; at.push(lo + (hi - lo) * (up && down ? x : up ? 1 - (1 - x) ** 2 : x * x)); } });
    const all = [...new Set(at)].sort((x, y) => x - y), F = all.map(d => s * meanAt(d)); let j = 0; F.forEach((v, i) => { if (v > F[j]) j = i; });
    close(d => s * meanAt(d), all[Math.max(0, j - 1)], all[Math.min(all.length - 1, j + 1)], 24);
  }
  return kept[op] = best;
}

/* ---------- the largest and the smallest ----------
   bandWorst(b, op): the largest (op 'le': the one that is to be at most so much) or the smallest ('ge'), and where: { v, nm, deg }, over every
   wavelength of the band and every angle, the points' own or not, by core/film-worst.js. (Found once for a band.) */
export const bandWorst = (b, op) => { const k = op === 'le' ? 'most' : 'least'; return b[k] || (b[k] = worstBy(b, op)); };
/* how wide a line the smallest of a band is in (nm): from half of what is let through at its bottom to half again; not finite when it is no narrower than
   the points of the band are apart */
export function dipWidth(b) {
  const w = bandWorst(b, 'ge'), step = b.nms.length > 1 ? b.nms[1] - b.nms[0] : 0, ci = cosDeg(w.deg), half = (1 - w.v) / 2, lost = d => 1 - b.at(w.nm + d, ci) < half;
  if (!step || !(half > 0)) return Infinity;
  const side = s => { if (!lost(s * step)) return Infinity; let a = 0, c = step; for (let k = 0; k < 24; k++) { const m = (a + c) / 2; if (lost(s * m)) c = m; else a = m; } return c; };
  return side(1) + side(-1);
}
/* ---------- a coating's reading ----------
   What is judged of a stack: { parts: [{ key, on, want, band }], N, A, at(deg) }: the band, or an edge's two sides each to its own ends
   (coatSides), over the angles judged; at(deg), the whole band at one angle; over([from, to]), other wavelengths over the angles judged. grid: { N, A }, how many wavelengths across the
   band and steps of angle; without it the design's own, bandGrid, and the reading is kept, as the page asks for it from several places */
export const reflectAt = (layers, spec) => (nm, ci) => stackR(layers, spec.n0, coatNs(spec, nm), ci, nm, spec.pol);
function readAt(layers, spec, grid, was) {
  const { N, A } = grid;
  const read = stackReader(layers, spec, nm => coatNs(spec, nm)), metal = layers.some(L => layerAbsorbs(L, spec.lo, spec.hi));
  const band = (on, one, old) => { const nms = acrossBand(spec, N, on); const ns = one === undefined && spec.theta > (spec.theta0 || 0) ? nms.map(nm => coatNs(spec, nm)) : [], crit = ns.some(x => x < spec.n0) ? [Math.min(...ns), Math.max(...ns)].map(x => Math.asin(Math.min(1, x / spec.n0)) * 180 / Math.PI) : null;
    return { nms, at: read, read, pol: spec.pol, absorbs: metal, q: 'R', crit, angles: [spec.theta0 || 0, spec.theta], pieces: readAll(read, nms, one === undefined ? anglesOf(layers, spec, A, nms) : [oneAngle(one)], metal, old) }; };
  const sides = spec.target === 'edge' ? coatSides(spec) : null, ones = new Map();
  const parts = !sides ? [{ key: 'band', on: null, want: coatWant(spec, spec.lo), band: band(null, undefined, was && was.parts[0].band) }]
    : [['refl', 1], ['pass', 0]].filter(([k]) => sides[k]).map(([key, want], i) => ({ key, on: sides[key], want, band: band(sides[key], undefined, was && was.parts[i].band) }));
  const over = ([lo, hi]) => { const k = lo + ' ' + hi, own = { ...spec, target: 'split', lo, hi }; let b = ones.get(k); if (!b) ones.set(k, b = (grid.over ? readAt(layers, own, grid.over(own)) : readCoat(layers, own)).parts[0].band); return b; };
  return { parts, N, A, over, at(deg) { let b = ones.get(deg); if (!b) ones.set(deg, b = !sides && deg === (spec.theta0 || 0) ? bandFirst(parts[0].band) : band(null, deg)); return b; } };
}
const readKept = new Map();
export function readCoat(layers, spec, grid) {
  if (grid) return readAt(layers, spec, grid);
  const { nsAt, ...rest } = spec, key = JSON.stringify([rest, nsAt ? [spec.lo, spec.design, (spec.lo + spec.hi) / 2, spec.hi].map(nm => String(nsAt(nm))) : 0, layers]);
  let r = readKept.get(key);
  if (r) readKept.delete(key); else r = readChecked(layers, spec);
  readKept.set(key, r);
  if (readKept.size > 12) readKept.delete(readKept.keys().next().value);
  return r;
}
/* how many points the design is read at, to begin with: along the wavelengths by its fringes, and as many steps of angle as
   keep the fringes from moving by more than a third of one between two */
function firstGrid(layers, spec) {
  const a = spec.theta0 || 0, turn = 4 * Math.PI * (alongIt(layers, spec, a) - alongIt(layers, spec, spec.theta)) / spec.lo;
  return { N: spec.hi > spec.lo ? stepsAcross(layers, spec, READ_MOST) : 1, A: spec.theta > a ? 2 * Math.ceil(Math.max(8, Math.min(200, 0.75 * turn)) / 2) : 0 };
}
/* And as many as it takes. Read at twice the angles, and at twice the wavelengths: whichever changes a mean, the largest or the smallest that is judged,
   or the merit the more, there are to be more of, until neither changes one by 0.00005 (of 100% reflected) or a part in a thousand of it, or, for a
   stack that takes long to read, a mean by 0.01 (at the smallest angle alone, 0.02), a largest or a smallest by 0.002 and the merit by a part in 300;
   or until a page would be kept waiting (READINGS_MOST: layers read, some 40 ms of them), when the closest is what is given */
const LARGE = 4e4, READINGS_MOST = 1e6;
const opsOf = want => (want === 0 ? ['le'] : want === 1 ? ['ge'] : ['le', 'ge']);
/* each figure, and by how much it may be off in a stack that takes long */
const figuresOf = r => {
  const m = readMerit(r), of = (b, ops) => [[bandMean(b), 1e-4], [bandMean(bandFirst(b)), 2e-4], ...ops.map(op => [bandWorst(b, op).v, 2e-5])];
  // (what is let through too, where that is not what is left)
  return [[m, Math.abs(m) / 300], ...r.parts.flatMap(({ band, want }) => [...of(band, opsOf(want)), ...(band.pieces[0].T ? of(bandAs(band, 'T'), want === 1 ? [] : ['ge']) : [])])];
};
const figuresOff = (a, b, large) => Math.max(...a.map(([v, far], i) => Math.abs(v - b[i][0]) / Math.max(1e-10, large ? far : i ? Math.min(5e-7, Math.abs(v) / 1000) : Math.abs(v) / 1000)));
function readChecked(layers, spec) {
  const size = (N, A) => N * (A + 1) * (layers.length + 4), read = new Map(); let spent = 0;
  const at = (N, A, was) => { const k = N + ',' + A; let o = read.get(k); if (!o) { spent += size(N, A) - (was ? size(...was) : 0); const r = readAt(layers, spec, { N, A }, was && at(...was).r); read.set(k, o = { r, f: figuresOf(r) }); } return o; };
  let { N, A } = firstGrid(layers, spec), doneN = 0, doneA = 0;                    // (one that was enough is not tried again for the other's sake)
  for (;;) {
    const now = at(N, A), large = size(N, A) > LARGE;
    if (now.f.some(f => Number.isNaN(f[0]))) return now.r;
    const off = (n, a) => (!read.has(n + ',' + a) && spent + size(n, a) - size(N, A) > READINGS_MOST ? 0 : figuresOff(at(n, a, [N, A]).f, now.f, large)), byA = A && doneA !== A ? off(N, 2 * A) : 0, byN = N > 1 && N < STEPS.at(-1) && doneN !== N ? off(2 * N - 1, A) : 0;
    if (byA <= 1) doneA = A; if (byN <= 1) doneN = N;
    if (!(Math.max(byA, byN) > 1)) return now.r;
    // (a little off: half as many again; more: the twice as many that have been read)
    if (byA <= byN) N = byN < 3 && spent + size(1.5 * N, A) < READINGS_MOST ? 1 + 2 * Math.ceil(0.75 * (N - 1)) : 2 * N - 1; else A = byA < 3 && spent + size(N, 1.5 * A) < READINGS_MOST ? 2 * Math.ceil(0.75 * A) : 2 * A;
  }
}
export function bandGrid(layers, spec) {
  const { N, A } = readCoat(layers, spec), kept = new Map();
  // (over: the same for other wavelengths, which a limit can have)
  return { N, A, over(own) { const k = own.lo + ' ' + own.hi; let g = kept.get(k); if (!g) kept.set(k, g = bandGrid(layers, own)); return g; } };
}
/* the reflectance furthest from what is wanted, over the band and the angles judged, and where: { v, nm, deg, op, what }. op:
   which side of the target it is on ('le': too much) */
export function judgedWorst(layers, spec) {
  let worst = null;
  for (const { want, band } of readCoat(layers, spec).parts)
    for (const op of opsOf(want)) { const w = bandWorst(band, op), off = Math.abs(w.v - want); if (!worst || off > worst.off) worst = { ...w, op, off }; }
  const what = { ar: 'largest R', hr: 'smallest R', split: 'R furthest from ' + spec.R + '%' }[spec.target] || 'R furthest from its target';
  return worst && { ...worst, what };
}
/* The merit the Coating designer judges by and shows: coatMerit's mean square of R − target, over the band and the angles as its means are
   taken. An edge is taken side by side. nW, nA: at so many wavelengths and angles and no more, as a search has it on its way */
export const filmMerit = (layers, spec, nW, nA = 5) => readMerit(nW ? readAt(layers, spec, { N: nW, A: nA - 1 }) : readCoat(layers, spec));
export function readMerit(r) {
  let sum = 0, all = 0;
  for (const { on, want, band } of r.parts) { const width = on ? on[1] - on[0] || 1 : 1; all += width; sum += width * bandMean(band, v => (v - want) ** 2); }
  return all ? sum / all : 0;
}
