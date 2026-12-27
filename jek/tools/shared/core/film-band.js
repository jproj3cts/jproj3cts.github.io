import { layerAbsorbs, layerN } from './coatings.js';
import { COAT_POINTS, coatNs, coatSides, coatWant, stackR } from './coatdesign.js';
import { stackReader } from './stack-read.js';

/* ==========================================================================
   The figures of a coating over its band and its angles, as the Coating designer gives them everywhere: its merit, its
   means, its largest and smallest, and the points they are read at. (JEKray's RF designer and lens workspace have coatdesign.js's own, as they were.)

   How they are read, and why they can be relied on. Along the wavelengths and the angles a stack's reflectance goes up and
   down no faster than its whole thickness allows (a fringe for each half wave of it), so points a few to a fringe miss no
   turn of it; how many that is, is worked out from the stack (firstGrid). R itself can still have a dip far narrower than a
   fringe, the line of a cavity: but 1 / (1 − R), one over what is let through, has none, being a sum of so many waves
   and no more, and it is on that curve that the turns between the points are looked for (worstOf). The points of the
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
/* (of a coating's reader: R; what is let through too where a layer absorbs; and s and p each, where their mean is judged. was: the same read at
   half as many wavelengths or steps of angle, whose points are every other one of these, and are not read again) */
function readAll(at, nms, angles, metal, two, was) {
  const rows = a => a.t.map(() => new Float64Array(nms.length)), pieces = angles.map(a => ({ ...a, v: rows(a), T: metal ? rows(a) : null, two: two ? [rows(a), rows(a)] : null, twoT: two && metal ? [rows(a), rows(a)] : null }));
  const by = was && nms.length > 1 && was.nms.length * 2 - 1 === nms.length ? 2 : was && was.nms.length === nms.length ? 1 : 0;
  for (let i = 0; i < nms.length; i++) for (const P of pieces) for (let k = 0; k < P.t.length; k++) {
    if (by && i % by === 0) {
      const O = was.pieces[pieces.indexOf(P)], of = O && (O.t.length === P.t.length ? 1 : O.t.length * 2 - 1 === P.t.length ? 2 : 0), q = k / of, j = i / by;
      if (of && k % of === 0) { P.v[k][i] = O.v[q][j]; if (two) for (const z of [0, 1]) P.two[z][k][i] = O.two[z][q][j]; if (metal) { P.T[k][i] = O.T[q][j]; if (two) for (const z of [0, 1]) P.twoT[z][k][i] = O.twoT[z][q][j]; } continue; }
    }
    P.v[k][i] = at(nms[i], cosDeg(P.deg(P.t[k], nms[i])));
    if (two) { P.two[0][k][i] = at.s; P.two[1][k][i] = at.p; }
    if (metal) { P.T[k][i] = at.T; if (two) { P.twoT[0][k][i] = at.Ts; P.twoT[1][k][i] = at.Tp; } }
  }
  return pieces;
}
/* a quantity, at(nm, cosine), read over the band at one angle, degs[0]. N: the
   points across the whole band; on, a part of it ([from, to] nm), to its very ends in steps no longer than the band's */
export function bandOf(at, spec, degs, N, on) { const nms = acrossBand(spec, N, on); return { nms, at, q: '', pieces: readAll(at, nms, [oneAngle(degs[0])]) }; }
/* it at its smallest angle alone */
export function bandFirst(b) {
  const P = b.pieces[0], one = v => v && v.slice(0, 1), two = v => v && v.map(one);
  return { ...b, most: null, least: null, as: null, pieces: [{ ...oneAngle(P.deg(0, b.nms[0])), v: one(P.v), T: one(P.T), two: two(P.two), twoT: two(P.twoT) }] };
}
/* its reading at that angle, a value a wavelength */
export const bandRow = b => Array.from(b.pieces[0].v[0]);
/* what is let through, and what is absorbed, in place of what is reflected; one minus R where no layer absorbs (whole: the R it is what is left of) */
export function bandAs(b, q) {
  if (q === 'R') return b;
  const f = q === 'T' ? (R, T) => T : (R, T) => { const a = 1 - R - T; return a < 1e-9 ? 0 : a; }, was = b.at;
  return { ...b, q, most: null, least: null, as: null, whole: q === 'T' && !b.pieces[0].T ? b : null, at: (nm, ci) => { const R = was(nm, ci); return f(R, was.T); }, pieces: b.pieces.map(P => ({ ...P, v: P.v.map((V, k) => V.map((r, i) => f(r, P.T ? P.T[k][i] : 1 - r))),
    two: q !== 'T' || !P.two ? null : P.twoT || P.two.map(rows => rows.map(V => V.map(r => 1 - r))) })) };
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

/* ---------- the largest and the smallest ----------
   bandWorst(b, op): the largest (op 'le': the one that is to be at most so much) or the smallest ('ge'), and where: { v, nm, deg }, over every
   wavelength of the band and every angle, the points' own or not. (Found once for a band.) Looked for on the curve that has no narrow
   line in it (see the top): u, or −u for the smallest, and its tops.
     Along the wavelengths of each angle read (rowTops) every top is known from the points round it, and how far that can be off.
     A top at one angle is a ridge across them, moved as the fringes move: the highest it can be between two angles is told
     from its height at three (reach).
     The top that could be highest is read closer, along the wavelengths by points about it a quarter as far apart each time
     (closer), and then from angle to angle (climb); and so on, until none left could be higher than the highest found. There
     is no count of tops at which it gives up. */
export const bandWorst = (b, op) => { const k = op === 'le' ? 'most' : 'least'; return b[k] || (b[k] = worstOf(b, op)); };
const NEAR_ALL = 1e-13, NO_BETTER = 1e-7, CLOSE = 3;
const CURVES = { R: [v => 1 / Math.max(NEAR_ALL, 1 - v), u => 1 - 1 / u], T: [v => -1 / Math.max(NEAR_ALL, v), u => -1 / u] }, AS_READ = [v => v, u => u];
/* where g p + h p² / 2 is highest, for p from a to b */
function topOf(g, h, a, b) {
  if (h < 0) { const p = -g / h; if (p >= a && p <= b) return p; }
  return g * a + h * a * a / 2 > g * b + h * b * b / 2 ? a : b;
}
function worstOf(b, op) {
  const s = op === 'le' ? 1 : -1, [up, down] = CURVES[b.q] || AS_READ, last = b.nms.length - 1, step = last ? (b.nms[last] - b.nms[0]) / last : 0, nmAt = x => b.nms[0] + x * step;
  let best = { v: NaN, nm: NaN, deg: NaN }, high = -Infinity, all = [];
  const take = (v, u, nm, deg) => { if (u > high) { high = u; best = { v, nm, deg }; } };
  for (const P of b.pieces) {
    const rows = [], deep = [];                                                 // (deep: the optical thickness along the light at each angle)
    for (let k = 0; k < P.t.length; k++) {
      const curve = V => { const U = new Float64Array(V.length); for (let i = 0; i < V.length; i++) U[i] = s * up(V[i]); return U; }, V = P.v[k], U = curve(V);
      for (let i = 0; i < V.length; i++) { if (Number.isNaN(V[i])) return { v: NaN, nm: NaN, deg: NaN }; if (U[i] > high) take(V[i], U[i], b.nms[i], P.deg(P.t[k], b.nms[i])); }
      deep[k] = b.along && step ? b.along(P.deg(P.t[k], nmAt(last / 2))) : 0;
      const beat = 2 * deep[k] * step * (b.closer || 1), turn = i => Math.min(1.2, 2 * Math.PI * beat / (nmAt(i) * nmAt(i)));      // (how far the fringes turn in a step)
      let row = [null, null, rowTops(U, turn)];
      // The mean of s and p is on such a curve only for each of the two: a narrow line of the one, where the other passes nothing, is found
      // on its own curve, and what the mean is there is told from both
      if (P.two) {
        const both = P.two.map(R => curve(R[k])), found = [[], [], row[2]];
        both.forEach((Q, q) => { for (const c of rowTops(Q, turn)) {
          const o = curveAt(both[1 - q], c.x, turn), a = c.est, w = 2 / (a + o.est) ** 2, est = a * o.est * w * (a + o.est);
          if (isFinite(est)) found[q].push({ x: c.x, bend: c.bend, est, off: w * (o.est * o.est * c.off + a * a * o.off) + 1e-3 * Math.abs(est) });
        } });
        row = found;
      }
      rows.push(row);
      row.forEach((list, of) => { if (list) for (const c of list) { Object.assign(c, { P, k, of, rows, deep, t: P.t[k], hx: Math.min(0.5, Math.sqrt(Math.abs(c.est / (c.bend || 1e-30)))), n: 0, high: 0, l: null, r: null, sides: false }); all.push(c); } });
    }
  }
  // (at a wavelength, in steps, and an angle)
  const read = (P, x, t) => {
    const nm = x <= 1e-9 ? b.nms[0] : x >= last - 1e-9 ? b.nms[last] : nmAt(x), deg = P.deg(t, nm), v = b.at(nm, cosDeg(deg)), u = s * up(v); take(v, u, nm, deg); return u;
  };
  // (moved: where a fringe at x, seen at the angle t, is at another)
  const S = (P, x, t) => b.along(P.deg(t, nmAt(x))), moved = (P, x, t, to) => { if (!b.along || !step || t === to) return x; const h = S(P, x, t); return h ? x + nmAt(x) * (S(P, x, to) / h - 1) / step : x; };
  const held = x => Math.max(0, Math.min(last, x));
  // (the same ridge at the angle k: the top of the same curve nearest to where the fringe has moved to, within half a fringe; or at the band's end, where it has left it)
  const beside = (c, k) => {
    if (k < 0 || k >= c.rows.length) return null;
    const list = c.rows[k][c.of], nm = nmAt(c.x), here = c.deep[c.k], x = here ? c.x + nm * (c.deep[k] / here - 1) / step : c.x, gone = x < 0 || x > last, far = gone ? 1 : 1.5 + (here ? nm * nm / (4 * here) / step : last);
    let lo = 0, hi = list.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].x < x) lo = m + 1; else hi = m; }
    const a = list[lo - 1], d = list[lo], near = !a ? d : !d || x - a.x < d.x - x ? a : d;
    return near && Math.abs(near.x - (gone ? held(x) : x)) <= far ? near : null;
  };
  // how high a ridge can be about the angle c is at; nothing when it is higher at the angle next to it
  const reach = c => {
    if (!c.sides) { c.sides = true; c.l = beside(c, c.k - 1); c.r = beside(c, c.k + 1); }
    let h = c.est + c.off; const left = c.k && !c.l || c.k < c.rows.length - 1 && !c.r;                  // (left: it has left the band by the next angle, and may climb until then)
    for (const o of [c.l, c.r]) if (o) { if (o.n && o.est - o.off > c.est + c.off) return -Infinity; h += (left ? 1.2 : 0.3) * Math.max(0, c.est + c.off - o.est + o.off); }
    return h;
  };
  for (const c of all) c.high = c.P.t.length > 1 ? reach(c) : c.est + c.off;
  all = all.filter(c => c.high > high);
  for (;;) {
    let c = null;
    for (const o of all) if (!c || o.high > c.high) c = o;
    if (!c || !(c.high > high) || Math.abs(down(s * c.high) - best.v) < Math.min(NO_BETTER, 1e-4 * Math.abs(best.v) + 1e-12)) break;
    if (c.P.t.length < 2) { closer(c, last, read); c.high = ++c.n > 12 ? -Infinity : c.est + c.off; continue; }
    if (c.done) { climb(c, last, read, moved); c.high = ++c.steps > 60 ? -Infinity : c.est + c.off; continue; }
    // (along the wavelengths first, itself and the same ridge at the angles on either side)
    const rough = [c, c.l, c.r].filter(o => o && o.n < 3 * CLOSE && (o.n < 2 || o.off > (o.n < CLOSE ? 1e-9 : 1e-6) * Math.abs(o.est)));
    if (rough.length) {
      // (each one's own standing is looked at again with what is now known of it)
      for (const o of rough) { closer(o, last, read); o.n++; }
      for (const o of rough) if (!o.done) { o.high = reach(o); if (!all.includes(o)) all.push(o); }
      c.high = reach(c); continue;
    }
    c.done = true; c.steps = 0; c.high = Infinity;
  }
  return best;
}
/* A ridge gone along from angle to angle, for the highest it is between the two about the angle c is at (c.three: { t, x, est }, its top at each): the angle where the curve through
   the three is highest, the ridge's top there, and again between the two nearest. Where it leaves the band between two angles its top goes on along
   the band's end, and its height has a corner there, not a curve: the wider side is divided in the golden section until the corner is found */
function climb(c, last, read, moved) {
  const { P } = c, end = p => (p.x < 1e-6 ? -1 : p.x > last - 1e-6 ? 1 : 0), top = (t, x) => {
    const o = { P, t, x: Math.max(0, Math.min(last, x)), est: 0, off: 0, hx: 0.5 };
    for (let k = 0; k < 9; k++) { closer(o, last, read); if (k > 1 && o.off < 1e-9 * Math.abs(o.est)) break; }
    return o;
  };
  if (!c.three) {
    // (where nothing of it is known at the angle beside: looked for; at the last angle there is, a point on the way to the next)
    const side = (o, k) => o || (k < 0 || k >= P.t.length ? null : top(P.t[k], moved(P, c.x, c.t, P.t[k]))), l = side(c.l, c.k - 1), r = side(c.r, c.k + 1), way = o => top((o.t + c.t) / 2, end(o) || end(c) ? moved(P, c.x, c.t, (o.t + c.t) / 2) : (o.x + c.x) / 2);
    const m = { t: c.t, x: c.x, est: c.est };
    c.three = l && r ? [l, m, r] : l ? [l, way(l), m] : [m, way(r), r];
  } else {
    const [l, m, r] = c.three, a = m.t - l.t, d = r.t - m.t; let t;
    if (!(Math.min(a, d) > 1e-9)) { c.est = -Infinity; c.off = 0; return; }                       // (found, to the angle: nothing between them is left)
    if (end(l) === end(m) && end(m) === end(r)) {
      const gl = (m.est - l.est) / a, gr = (r.est - m.est) / d;
      t = m.t + topOf((gl * d + gr * a) / (a + d), 2 * (gr - gl) / (a + d), -a / 2, d / 2);
      if (Math.abs(t - m.t) < 0.03 * (a + d)) t = a > d ? m.t - 0.1 * a : m.t + 0.1 * d;                     // (too near to the last to tell more: into the wider side)
    } else t = a > d ? m.t - 0.382 * a : m.t + 0.382 * d;
    const o = t > m.t ? r : l, u = (t - m.t) / (o.t - m.t), x = !end(o) && !end(m) || end(o) === end(m) ? m.x + (o.x - m.x) * u : end(m) ? moved(P, o.x, o.t, t) : moved(P, m.x, m.t, t);
    let p = top(t, x);
    // (lower than straight across from the one to the other: another top beside it was gone up, as where a line of s and one of p meet. From where those two were, then)
    if (p.est < m.est + (o.est - m.est) * u) for (const q of [m, o]) { const z = top(t, q.x); if (z.est > p.est) p = z; }
    c.three = p.est > m.est ? (t > m.t ? [m, p, r] : [l, p, m]) : t > m.t ? [l, m, p] : [p, m, r];
  }
  const [l, m, r] = c.three, a = m.t - l.t, d = r.t - m.t;
  // (how much higher it can be: by a curve, or by going on as it goes until the corner)
  const best = Math.max(l.est, m.est, r.est), dl = Math.max(0, m.est - l.est), dr = Math.max(0, m.est - r.est);
  c.est = best; c.off = (end(l) === end(m) && end(m) === end(r) ? 0.3 * (dl + dr) : Math.max(dl * d / a, dr * a / d, 0.3 * (dl + dr))) + 1e-12 * Math.abs(best);
}
/* the curve at x by the fourth order through the five points about it (fewer near an end): { est, off } */
function curveAt(V, x, turn) {
  const n = V.length - 1; if (n < 4) return { est: V[Math.round(x)], off: 0 };
  const i = Math.max(2, Math.min(n - 2, Math.round(x))), q = x - i; let est = 0;
  for (let a = -2; a <= 2; a++) { let w = 1; for (let c = -2; c <= 2; c++) if (c !== a) w *= (q - c) / (a - c); est += w * V[i + a]; }
  return { est, off: (0.004 * turn(i) ** 4 + 1e-5) * (Math.abs(V[i - 1] + V[i + 1] - 2 * V[i]) + Math.abs(est) * 1e-6) * (Math.abs(q) > 1 ? 20 : 1) };
}
/* the tops along one angle's wavelengths: { x (its place, in steps), est, off }. turn(i): how far the fringes turn in a step there */
function rowTops(V, turn) {
  const n = V.length - 1, out = [];
  if (n < 2) { let i = 0; for (let k = 1; k <= n; k++) if (V[k] > V[i]) i = k; return [{ x: i, est: V[i], off: 0, bend: 0 }]; }
  for (let i = 0; i <= n; i++) {
    const m = V[i];
    if (i && V[i - 1] > m || i < n && V[i + 1] >= m) continue;
    const x4 = 0.004 * turn(i) ** 4 + 1e-5;                                      // (what the curve of fourth order leaves out, of the bend)
    if (i === 0 || i === n) {
      // (at an end: whether it still climbs as the band begins, by the curves through three and four points)
      const at = k => V[i ? n - k : k], g2 = (-3 * m + 4 * at(1) - at(2)) / 2, h2 = m - 2 * at(1) + at(2), g3 = n > 2 ? (-11 * m + 18 * at(1) - 9 * at(2) + 2 * at(3)) / 6 : g2, h3 = n > 2 ? 2 * m - 5 * at(1) + 4 * at(2) - at(3) : h2;
      const a = topOf(g2, h2, 0, 1), c = topOf(g3, h3, 0, 1), ya = a * (g2 + h2 * a / 2), yc = c * (g3 + h3 * c / 2), y = Math.max(ya, yc, 0), p = y && y === yc ? c : y && y === ya ? a : 0;
      out.push({ x: i ? n - p : p, est: m + y, off: 0.5 * y + Math.abs(Math.max(ya, 0) - Math.max(yc, 0)) + (Math.max(g2, g3) > -0.2 * (m - at(1)) ? 0.1 * (m - at(1)) + 10 * x4 * Math.abs(h2) : 0), bend: h2 });
      continue;
    }
    const l = V[i - 1], r = V[i + 1], g = (r - l) / 2, h = l + r - 2 * m;
    if (!(h < 0)) { out.push({ x: i, est: m, off: 0, bend: 0 }); continue; }
    let p = -g / h, est = m - g * g / (2 * h), off = 0.5 * (est - m) - 10 * x4 * h;
    if (i > 1 && i < n - 1) {
      // (the curve of fourth order through five points, its top by Newton's method from there)
      const L = V[i - 2], R = V[i + 2], d1 = (8 * (r - l) - (R - L)) / 12, d2 = (16 * (r + l) - (R + L) - 30 * m) / 12, d3 = (R - L - 2 * (r - l)) / 2, d4 = R + L - 4 * (r + l) + 6 * m;
      const y = q => m + q * (d1 + q * (d2 / 2 + q * (d3 / 6 + q * d4 / 24)));
      let q = p;
      for (let k = 0; k < 3; k++) { const c = d2 + q * (d3 + q * d4 / 2); if (c < 0) q = Math.max(-1, Math.min(1, q - (d1 + q * (d2 + q * (d3 / 2 + q * d4 / 6))) / c)); }
      const e4 = y(q); if (e4 >= m) { off = 0.2 * Math.abs(e4 - est) - x4 * h; est = e4; p = q; }
    }
    out.push({ x: i + p, est, off, bend: h });
  }
  return out;
}
/* one top read closer: about where it is thought to be, three points along the wavelengths */
function closer(c, last, read) {
  const hx = Math.min(c.hx, last / 2), x = Math.max(hx, Math.min(last - hx, c.x)), l = read(c.P, x - hx, c.t), m = read(c.P, x, c.t), r = read(c.P, x + hx, c.t), g = (r - l) / 2, h = l + r - 2 * m;
  const p = hx ? topOf(g, h, Math.max(-1.5, -x / hx), Math.min(1.5, (last - x) / hx)) : 0, top = Math.max(l, m, r);
  c.x = x + p * hx; c.est = Math.max(m + p * (g + h * p / 2), top); c.off = 0.2 * (c.est - top) + 1e-12 * Math.abs(top); if (Math.abs(p) <= 1) c.hx = hx / 4;
}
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
  const read = stackReader(layers, spec, nm => coatNs(spec, nm)), mid = (spec.lo + spec.hi) / 2, metal = layers.some(L => layerAbsorbs(L, spec.lo, spec.hi)), two = spec.pol === 'avg' && layers.length > 0, along = deg => alongIt(layers, spec, deg, mid);
  // (closer: by how much a film's dispersion brings its fringes closer than its index alone)
  const deep = layers.some(L => L.mat) ? alongIt(layers, spec, 0, mid) : 0, closer = deep ? Math.max(1, layers.reduce((a, L) => a + fringeN(L, mid) * L.d, 0) / deep) : 1;
  const band = (on, one, old) => { const nms = acrossBand(spec, N, on); return { nms, at: read, q: 'R', along, closer, pieces: readAll(read, nms, one === undefined ? anglesOf(layers, spec, A, nms) : [oneAngle(one)], metal, two, old) }; };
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
