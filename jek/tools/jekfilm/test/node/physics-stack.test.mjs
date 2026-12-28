/* R and T of any stack against a second calculation written another way: the interfaces' Fresnel coefficients and the
   layers' phases as 2x2 matrices, Snell's law complex throughout (the app's own is characteristic matrices of admittances). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../../../shared/core/film.js';
import { coatAngles, coatCurve, coatMerit, coatOptimise, coatSpec, coatSummary, stackR } from '../../../shared/core/coatdesign.js';
import { filmMerit } from '../../../shared/core/film-band.js';
import { allLimits, suggestedLimits, surfaceT, takeLimits } from '../../../shared/core/film-make.js';
import { METAL_NK, metalNK } from '../../../shared/core/metals.js';
import { seededRng } from '../../../shared/core/numeric.js';
// (every limit there would be, given or suggested: the figures are the same)
const limitsOf = (f, s, make, reading) => allLimits(f, s, make, reading).filter(r => r.used);

const C = (re, im = 0) => ({ re, im }), add = (a, b) => C(a.re + b.re, a.im + b.im), sub = (a, b) => C(a.re - b.re, a.im - b.im),
  mul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re), abs2 = a => a.re * a.re + a.im * a.im,
  div = (a, b) => { const d = abs2(b); return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); },
  exp = a => C(Math.exp(a.re) * Math.cos(a.im), Math.exp(a.re) * Math.sin(a.im));
// the root whose wave dies away as it goes on (e^{+ikz}): its imaginary part not below nothing
const root = a => { const r = Math.sqrt(abs2(a)), re = Math.sqrt(Math.max(0, (r + a.re) / 2)), im = Math.sqrt(Math.max(0, (r - a.re) / 2)); return a.im < 0 ? C(-re, im) : C(re, im); };
/* { R, T } of layers [{ N (complex), d }] between n0 and ns, at deg and nm, for 's' or 'p' */
function other(n0, ns, layers, nm, deg, pol) {
  const kx = n0 * Math.sin(deg * Math.PI / 180), N = [C(n0), ...layers.map(L => L.N), C(ns)];
  const kz = N.map(n => root(sub(mul(n, n), C(kx * kx)))), q = kz.map((k, j) => (pol === 's' ? k : div(k, mul(N[j], N[j]))));
  let M = [C(1), C(0), C(0), C(1)];
  const times = ([a, b, c, d]) => { M = [add(mul(M[0], a), mul(M[1], c)), add(mul(M[0], b), mul(M[1], d)), add(mul(M[2], a), mul(M[3], c)), add(mul(M[2], b), mul(M[3], d))]; };
  for (let j = 0; j + 1 < N.length; j++) {
    const s = add(q[j], q[j + 1]), r = div(sub(q[j], q[j + 1]), s), t = div(mul(C(2), q[j]), s), o = div(C(1), t), rt = div(r, t);
    times([o, rt, rt, o]);
    if (j < layers.length) { const p = mul(C(0, 2 * Math.PI * layers[j].d / nm), kz[j + 1]); times([exp(C(-p.re, -p.im)), C(0), C(0), exp(p)]); }
  }
  return { R: abs2(div(M[2], M[0])), T: q[q.length - 1].re / q[0].re / abs2(M[0]) };
}
// the glasses' published Sellmeier coefficients, typed in here
const GLASS = { 'N-BK7': [1.03961212, 0.231792344, 1.01046945, 0.00600069867, 0.0200179144, 103.560653], 'N-SF11': [1.73759695, 0.313747346, 1.89878101, 0.013188707, 0.0623068142, 155.23629],
  'Fused silica': [0.6961663, 0.4079426, 0.8974794, 0.0684043 ** 2, 0.1162414 ** 2, 9.896161 ** 2] };
const glassN = (g, nm) => { const c = GLASS[g], x = (nm / 1000) ** 2; return Math.sqrt(1 + [0, 1, 2].reduce((a, i) => a + c[i] * x / (x - c[i + 3]), 0)); };
const pick = (rnd, a) => a[Math.floor(rnd() * a.length)];
/* a stack from the generator: up to eight layers, some of them metal, in an incident medium above or below the substrate */
function aStack(rnd, sub) {
  const layers = Array.from({ length: Math.floor(rnd() * 9) }, () => (rnd() < 0.15 ? { n: 1, metal: pick(rnd, ['Ag', 'Al', 'Au']), d: 2 + 25 * rnd() } : { n: 1.3 + 1.2 * rnd(), d: 5 + 250 * rnd() }));
  return F.normFilm({ spec: { target: 'ar', sub, n0: pick(rnd, [1, 1, 1.33, 1.52, 1.7, 2.4]), lo: 420, hi: 1100, design: 550 + 200 * rnd(), theta: 88, pol: pick(rnd, ['s', 'p', 'avg']) }, layers });
}
const seen = (f, nm) => f.layers.map(L => ({ d: L.d, N: L.metal ? C(...metalNK(L.metal, nm)) : C(L.n) }));

test('R and T of 400 random stacks are the second calculation’s: dielectrics and metals, s, p and their mean, any angle, light into a denser medium or out of one', () => {
  const rnd = seededRng(11), met = { above: 0, below: 0, tir: 0, metal: 0 };
  for (let i = 0; i < 400; i++) {
    const f = aStack(rnd, { n: pick(rnd, [1, 1.33, 1.46, 1.52, 1.78, 3.5]) }), s = F.filmSpec(f), nm = 420 + 680 * rnd(), deg = 88 * rnd(), ci = Math.cos(deg * Math.PI / 180);
    const w = (s.pol === 'avg' ? ['s', 'p'] : [s.pol]).map(p => other(s.n0, s.ns, seen(f, nm), nm, deg, p)), R = w.reduce((a, x) => a + x.R, 0) / w.length, T = w.reduce((a, x) => a + x.T, 0) / w.length;
    const gR = stackR(f.layers, s.n0, s.ns, ci, nm, s.pol), gT = surfaceT(f.layers, s, ci, nm), said = JSON.stringify({ n0: s.n0, ns: s.ns, nm, deg, pol: s.pol, layers: f.layers });
    assert.ok(Math.abs(gR - R) < 1e-8, 'R ' + gR + ' against ' + R + ' ' + said);
    assert.ok(Math.abs(gT - T) < 1e-8, 'T ' + gT + ' against ' + T + ' ' + said);
    const metal = f.layers.some(L => L.metal);
    if (metal) assert.ok(gR + gT < 1 + 1e-9, 'R + T is no more than all of it'); else assert.ok(Math.abs(gR + gT - 1) < 1e-8, 'no metal: R + T = 1');
    met[s.n0 > s.ns ? 'above' : 'below']++; if (metal) met.metal++; if (T === 0) met.tir++;
  }
  assert.ok(Object.values(met).every(n => n > 20), 'every kind met: ' + JSON.stringify(met));
});
test('light leaving glass: 1.38, 100 nm then 2.10, 65 nm between 1.52 and air passes the 68.9% it does not reflect at 550 nm', () => {
  const f = F.normFilm({ spec: { sub: { n: 1 }, n0: 1.52, design: 550 }, layers: [{ n: 1.38, d: 100 }, { n: 2.1, d: 65 }] }), s = F.filmSpec(f);
  assert.ok(Math.abs(100 * stackR(f.layers, 1.52, 1, 1, 550, 'avg') - 31.08) < 0.01);
  assert.ok(Math.abs(100 * surfaceT(f.layers, s, 1, 550) - 68.92) < 0.01, String(100 * surfaceT(f.layers, s, 1, 550)));
});
/* the second calculation over a band: R and T (0 to 1) at N wavelengths and the angles given, the glass's index at each */
function band(f, degs, N = 121) {
  const { lo, hi, n0, pol, sub } = f.spec, R = [], T = [];
  for (let i = 0; i < N; i++) for (const deg of degs) {
    const nm = lo + (hi - lo) * i / (N - 1), w = (pol === 'avg' ? ['s', 'p'] : [pol]).map(p => other(n0, glassN(sub.glass, nm), seen(f, nm), nm, deg, p));
    R.push(w.reduce((a, x) => a + x.R, 0) / w.length); T.push(w.reduce((a, x) => a + x.T, 0) / w.length);
  }
  return { R, T };
}
// Gauss's rule of n points on 0 to 1, by Newton's method on Legendre's polynomial: [x, weight]
const gauss = n => Array.from({ length: n }, (_, i) => {
  let x = Math.cos(Math.PI * (i + 0.75) / (n + 0.5)), dp = 0;
  for (let k = 0; k < 60; k++) { let a = 1, b = x; for (let j = 2; j <= n; j++) [a, b] = [b, ((2 * j - 1) * x * b - (j - 1) * a) / j]; dp = n * (x * b - a) / (x * x - 1); x -= b / dp; }
  return [(1 + x) / 2, 1 / ((1 - x * x) * dp * dp)];
});
/* the mean over the band and every angle judged (first: at the smallest alone) of what is made of the second calculation's R and T. Where
   the substrate's critical angle is among the angles the two sides of it are taken apart, the angles going to it as a square, since R goes up to it as a root;
   and a metal's index is a table joined by straight lines, so the band is taken in pieces from one of its wavelengths to the next */
const NM = gauss(80), BIT = gauss(5), ANG = gauss(80);
function overAll(f, first) {
  const { lo, hi, n0, pol, sub, theta0: a = 0, theta: b } = f.spec, got = [];
  const ends = [lo, ...new Set(f.layers.flatMap(L => (L.metal ? METAL_NK[L.metal].nm : [])).filter(x => x > lo && x < hi)), hi].sort((x, y) => x - y);
  const nms = ends.length === 2 ? NM.map(([x, w]) => [lo + (hi - lo) * x, w]) : ends.slice(1).flatMap((z, i) => BIT.map(([x, w]) => [ends[i] + (z - ends[i]) * x, w * (z - ends[i]) / (hi - lo)]));
  for (const [nm, w] of nms) {
    const ns = glassN(sub.glass, nm), R = deg => (pol === 'avg' ? ['s', 'p'] : [pol]).map(p => other(n0, ns, seen(f, nm), nm, deg, p)), add2 = (deg, w) => { const r = R(deg); got.push([w, r.reduce((s, q) => s + q.R, 0) / r.length, r.reduce((s, q) => s + q.T, 0) / r.length]); };
    if (first || !(b > a)) { add2(a, w); continue; }
    const c = ns < n0 ? Math.asin(ns / n0) * 180 / Math.PI : 90, e = Math.min(b, c);
    if (ns >= n0 || c > b + 25) for (const [t, v] of ANG) add2(a + (b - a) * t, w * v);
    else { const u = Math.sqrt(c - a), z = Math.sqrt(c - e); for (const [t, v] of ANG) { const q = z + (u - z) * t; add2(c - q * q, w * v * 2 * q * (u - z) / (b - a)); if (b > c) add2(c + (b - c) * t * t, w * v * 2 * t * (b - c) / (b - a)); } }
  }
  return of => got.reduce((s, [w, R, T]) => s + w * of(R, T), 0);
}
/* the largest of the second calculation's R over the band and every angle judged: a grid, then finer ones about its highest */
function highest(f) {
  const { lo, hi, n0, pol, sub, theta0: a = 0, theta: b } = f.spec, R = (nm, deg) => { const w = (pol === 'avg' ? ['s', 'p'] : [pol]).map(p => other(n0, glassN(sub.glass, nm), seen(f, nm), nm, deg, p).R); return w.reduce((x, y) => x + y, 0) / w.length; };
  let best = [-1, 0, 0], from = [lo, hi, a, b], n = 160, m = b > a ? 30 : 0;
  for (let k = 0; k < 4; k++) {
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const nm = from[0] + (from[1] - from[0]) * i / n, deg = from[2] + (from[3] - from[2]) * (m ? j / m : 0), v = R(nm, deg); if (v > best[0]) best = [v, nm, deg]; }
    const dx = (from[1] - from[0]) / n, dy = (from[3] - from[2]) / (m || 1); from = [Math.max(lo, best[1] - dx), Math.min(hi, best[1] + dx), Math.max(a, best[2] - dy), Math.min(b, best[2] + dy)]; n = 12; m = m && 6;
  }
  return best[0];
}
const plain = a => a.reduce((x, y) => x + y, 0) / a.length, near = (a, b, tol, said) => assert.ok(Math.abs(a - b) < tol, said + ': ' + a + ' against ' + b);

test('on a glass, the curves, the merit and the limits take its index at each wavelength: 60 random stacks against the second calculation', async () => {
  const { filmTolerance } = await import('../../../shared/core/film-tol.js');
  const rnd = seededRng(5);
  for (let i = 0; i < 60; i++) {
    const f = aStack(rnd, { glass: pick(rnd, Object.keys(GLASS)) });
    f.spec.theta = pick(rnd, [0, 30, 60]);
    const s = F.filmSpec(f), C = F.filmCurves(f), said = JSON.stringify(f.spec) + JSON.stringify(f.layers), at0 = band(f, [0]);
    C.R0.forEach((r, k) => near(r, at0.R[k], 1e-6, 'R square on at ' + C.nms[k] + ' ' + said));
    C.nms.forEach((nm, k) => near(surfaceT(f.layers, s, 1, nm), at0.T[k], 1e-6, 'T square on at ' + nm + ' ' + said));
    if (C.Rt) { const w = band(f, [f.spec.theta]).R; C.Rt.forEach((r, k) => near(r, w[k], 1e-6, 'R at the largest angle ' + said)); }
    // the angles at λ₀, the merit and the limits (over the whole band and every angle; coatMerit, the RF designer's, at 41 and five)
    const degs = f.spec.theta ? [0, 1, 2, 3, 4].map(k => f.spec.theta * k / 4) : [0], all = band(f, degs), whole = overAll(f), close = f.layers.some(L => L.metal) ? 1.5e-5 : 1e-6, n = glassN(f.spec.sub.glass, s.design), A = coatAngles(f.layers, s);
    near(A.p[60], other(s.n0, n, seen(f, s.design), s.design, A.degs[60], 'p').R, 1e-6, 'R p at an angle ' + said);
    near(filmMerit(f.layers, s), whole((R, T) => R * R), close, 'the merit ' + said);
    near(coatMerit(f.layers, s), plain(band(f, degs, 41).R.map(r => r * r)), 1e-6, 'JEKray’s ' + said);
    const rows = Object.fromEntries(limitsOf(f, s, f.make).map(r => [r.key, r])), L = { max: rows.max.design };
    // (a mean is at the worst of the angles, FB-122: what it is there, and no worse at any of 16)
    for (const [r, of] of [[rows.mean, R => R], [rows.tmean, (R, T) => T]]) {
      const at = deg => 100 * overAll({ ...f, spec: { ...f.spec, theta0: deg, theta: deg } }, true)(of), way = r.op === 'le' ? 1 : -1; near(r.design, at(r.at.deg), 100 * close, 'Make it, ' + r.label + ' ' + said);
      if (f.spec.theta) for (let k = 0; k <= 15; k++) assert.ok(way * at(f.spec.theta * k / 15) < way * r.design + 100 * close, 'no worse at ' + f.spec.theta * k / 15 + '°: ' + r.label + ' ' + said);
    }
     const top = 100 * Math.max(...all.R), fine = 100 * highest(f); assert.ok(L.max >= top - 1e-6 && L.max >= fine - 1e-4 && L.max < fine + 0.01, 'Make it, R max: ' + L.max + ' against ' + fine + ' ' + said);
    near(filmTolerance(f.layers, s, { runs: 10 }).mean.nominal, overAll(f, true)(R => R), 1.5e-5, 'the tolerance run, R mean ' + said);
    near(coatSummary(f.layers, s).mean, plain(at0.R), 1e-6, 'the summary ' + said);
  }
});
test('bare N-SF11 reflects 8.113% over 400 to 700 nm and a quarter wave of MgF2 on N-BK7 1.357% over 450 to 650; the optimiser and the field see the same glass', async () => {
  const { stackField } = await import('../../src/core/film-field.js');
  const bare = F.normFilm({ spec: { sub: { glass: 'N-SF11' }, lo: 400, hi: 700, design: 550 } }), one = F.normFilm({ ...F.newFilm(), layers: F.filmPreset('mgf2', 550) }), film = F.newFilm();
  near(100 * coatSummary([], F.filmSpec(bare)).mean, 8.113, 1e-3, 'bare N-SF11');
  near(100 * coatSummary(one.layers, F.filmSpec(one)).mean, 1.357, 1e-3, 'MgF2 on N-BK7');
  near(100 * coatSummary(film.layers, F.filmSpec(film)).mean, 1.422, 1e-3, 'the published film, its n from 1.3871 at 450 nm to 1.3816 at 650');
  const f = F.normFilm({ spec: { sub: { glass: 'N-SF11' }, lo: 400, hi: 700 }, layers: F.filmPreset('vcoat', 550) }), s = F.filmSpec(f), o = coatOptimise(f.layers, s);
  near(o.before, plain(band(f, [0], 41).R.map(r => r * r)), 1e-9, 'the optimiser’s merit before');
  near(o.after, plain(band({ ...f, layers: o.layers }, [0], 41).R.map(r => r * r)), 1e-9, 'and after');
  // the field that reaches the substrate, n |E|², is what is not reflected, at 400 nm as at λ₀
  const E = stackField(f.layers, 1, s.nsAt(400), 1, 400, 's').E2; near(glassN('N-SF11', 400) * E[E.length - 1], 1 - band({ ...f, spec: { ...f.spec, hi: 400 } }, [0], 2).R[0], 1e-9, 'the field at 400 nm');
  const src = (await import('node:fs')).readFileSync(new URL('../../src/ui/designer.js', import.meta.url), 'utf8');
  assert.match(src, /stackField\(f\.layers, spec\.n0, coatNs\(spec, nm\),/, 'and the page asks for it there');
});
test('each wavelength’s index is worked out once; a plain ns (the RF designer’s) is one index throughout, as it was', () => {
  const s = F.filmSpec(F.newFilm()), a = s.nsAt(612.5);
  assert.equal(a, F.subIndex({ glass: 'N-BK7' }, 612.5)); assert.equal(s.nsAt(s.design), s.ns);
  assert.equal(F.filmSpec(F.normFilm({ spec: { sub: { n: 1.62 } } })).nsAt, undefined, 'an index of one’s own is a plain ns');
  const rf = coatSpec({ target: 'rf', ns: 1.59, lo: 11.5e6, hi: 13.5e6 });
  assert.ok(!('nsAt' in rf));
  const L = [{ n: 1.26, d: 2.5e6 }]; coatCurve(L, rf, 20).R.forEach((r, i) => assert.equal(r, stackR(L, 1, 1.59, Math.cos(20 * Math.PI / 180), coatCurve(L, rf, 20).nms[i], 'avg')));
});
test('where a glass has no index, no figure: germanium below 0.4 µm and by its resonance at 1.18 µm, a catalogue glass far past its formula', async () => {
  const { drawingNote } = await import('../../../shared/core/film-make.js');
  const ge = F.normFilm({ spec: { sub: { glass: 'Germanium' }, lo: 380, hi: 2500, design: 390 }, layers: [{ n: 1.38, d: 100 }] }), s = F.filmSpec(ge);
  assert.ok(Number.isNaN(s.ns) && !F.specKnown(s) && Number.isNaN(coatMerit(ge.layers, s)));
  const C = F.filmCurves(ge); assert.ok(Number.isNaN(C.R0[0]) && isFinite(C.R0[120]), 'the curve is there where the glass has an index');
  for (const r of limitsOf(ge, s, ge.make)) assert.ok(Number.isNaN(r.value) && Number.isNaN(r.design) && !r.ok, r.label + ' ' + r.value);
  assert.equal(drawingNote(ge, s, ge.make)[1], 'no limits ordered on ρ(λ) or τ(λ)'); const Ge = F.normFilm(JSON.parse(F.filmText(ge))); takeLimits(Ge.make, suggestedLimits(Ge, s, Ge.make)); assert.deepEqual(Ge.make.limits, {}, 'and there is nothing to take');
  assert.ok(!F.specKnown(F.filmSpec(F.normFilm({ spec: { sub: { glass: 'Germanium' }, lo: 1100, hi: 1300 } }))));
  assert.ok(F.specKnown(F.filmSpec(F.normFilm({ spec: { sub: { glass: 'Germanium' }, lo: 8000, hi: 12000 } }))));
  assert.ok(F.specKnown(F.filmSpec(F.normFilm({ spec: { sub: { glass: 'S-LAH64' }, lo: 400, hi: 700 } }))));
});
test('an opaque substrate has no figures either, at λ₀ or anywhere in the band: no limit met, no merit, no run on the pages; a catalogue glass past its fitted range keeps its own', async () => {
  const { filmSpecRecs } = await import('../../../shared/io/film-pages.js'), { filmTolerance } = await import('../../../shared/core/film-tol.js');
  class Page { constructor() { this.t = []; } fillText(t) { this.t.push(t); } moveTo() {} lineTo() {} setLineDash() {} fillRect() {} beginPath() {} stroke() {} }
  const at = (glass, lo, hi, design, target = 'ar', limits = {}) => F.normFilm({ spec: { target, sub: { glass }, lo, hi, design, edge: 1500 }, layers: [{ n: 2.2, d: 62.5 }], make: { limits } });
  for (const [f, why] of [[at('Germanium', 450, 650, 550), /^Germanium is not transparent at 550 nm \(it is over 1800–23000 nm\)$/], [at('Germanium', 8000, 12000, 550), /not transparent at 550 nm/], [at('Germanium', 1500, 3000, 2500), /^Germanium is transparent over 1800–23000 nm only, and the band runs 1500–3000 nm$/],
    [at('ZnSe', 500, 700, 600), /^ZnSe is transparent/], [at('Silicon', 1000, 2000, 1600, 'edge', { pass: 100, refl: 0, tpass: 0 }), /^Silicon is transparent/], [at('Germanium', 450, 650, 550, 'ar', { mean: 100, max: 100, tmean: 0 }), /not transparent/]]) {
    const s = F.filmSpec(f), said = JSON.stringify(f.spec), rows = limitsOf(f, s, f.make);
    assert.ok(!F.specKnown(s), said); assert.match(F.noFigures(f, s), why);
    assert.ok(rows.length && rows.every(r => !r.ok && Number.isNaN(r.design)), said + JSON.stringify(rows));
    const t = filmSpecRecs(Page, f, { tol: filmTolerance(f.layers, s, { runs: 10 }) }).flatMap(p => p.t);
    assert.ok(t.some(x => x.startsWith(F.noFigures(f, s).slice(0, 40))) && !t.includes('met') && !t.includes('Tolerance') && !t.some(x => /NaN/.test(x)), said);
  }
  for (const f of [at('Germanium', 1800, 23000, 10600), at('N-BK7', 400, 3000, 550), at('S-LAH64', 250, 700, 550)]) { const s = F.filmSpec(f); assert.ok(F.specKnown(s) && F.noFigures(f, s) === '' && limitsOf(f, s, f.make).every(r => r.ok && isFinite(r.design)), JSON.stringify(f.spec)); }
});
