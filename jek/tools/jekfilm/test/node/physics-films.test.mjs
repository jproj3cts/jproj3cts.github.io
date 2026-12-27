/* The published films (core/film-mats.js, film-index.js): their figures against rows of the database's own files, typed in
   here; R, T and A of stacks of them against a second calculation written another way (interface matrices with a complex
   Snell's law, and its own reading of the tables); and what is made of fixed indices as it was, to the last bit. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as F from '../../../shared/core/film.js';
import * as C from '../../../shared/core/coatings.js';
import * as was from './fixed/coatings.mjs';
import { FILM_MATS } from '../../../shared/core/film-mats.js';
import { MAT_ROWS, filmMatRange, normFilmMat } from '../../../shared/core/film-index.js';
import { leftWords, readMatText } from '../../src/core/own-table.js';
import { coatNs, coatFromFilm, coatToStack, stackR } from '../../../shared/core/coatdesign.js';
import { filmMerit } from '../../../shared/core/film-band.js';
import { allLimits, makeLimits, surfaceT } from '../../../shared/core/film-make.js';
import { filmTolerance } from '../../../shared/core/film-tol.js';
import { seededRng } from '../../../shared/core/numeric.js';
import { filmMaterials, filmNeedle, filmsFor, needleMaterials } from '../../src/core/film-opt.js';
import { stackField } from '../../src/core/film-field.js';
import { filmJob } from '../../src/core/film-jobs.js';
import { ownR } from './fixed/own-stack.mjs';
// (every limit there would be, given or suggested: the figures are the same)
const limitsOf = (f, s, make, reading) => allLimits(f, s, make, reading).filter(r => r.used);

// rows as the files of refractiveindex.info-database have them: wavelength (µm), n, k
const ROWS = {
  MgF2: [[0.250265, 1.41167274186, 7.17468279156e-11], [0.35514, 1.39345216423, 1.77514530879e-14], [0.532598, 1.384193307, 9.01723670896e-18], [0.632994, 1.38198899465, 6.76916502731e-19], [1.06512, 1.37773991535, 1.91163636622e-21], [1.55024, 1.37461581821, 4.70772309742e-06], [3.00193, 1.36511751174, 3.49623930915e-12], [10.0092, 1.19356423597, 0.00203380062359]],
  SiO2: [[0.250265, 1.522607745661, 0.0006049650593943], [0.35514, 1.489860871157, 9.013123739052e-05], [0.450194, 1.478891586677, 1.969979886541e-05], [0.532598, 1.473831419784, 6.877084422822e-06], [0.632994, 1.470045966399, 2.493463933876e-06], [1.06512, 1.462539217861, 2.03468003822e-07], [1.55024, 1.457021664143, 5.571573305538e-08], [3.00193, 1.433467990495, 0.0004275089980042], [10.0092, 2.799526146183, 0.6608346167827]],
  Al2O3: [[0.252546, 1.74080799934, 0.000581966993282], [0.35673, 1.68318283265, 2.60096458753e-05], [0.454297, 1.66489454234, 0], [0.634366, 1.65134499126, 0], [1.06498, 1.6408087428, 0], [1.55718, 1.63444877581, 5.0434142077e-317], [10.054, 0.810060252584, 0.191464295891]],
  HfO2: [[0.250374, 2.378580756685, 0.006024582564496], [0.355705, 2.179763682165, 0.00087476939861], [0.450391, 2.12644260696, 9.005288170193e-05], [0.532218, 2.10366368845, 1.152358385618e-26], [1.06498, 2.062402750664, 3.460004213025e-58], [1.55271, 2.051973777723, 8.749026020912e-71], [10.0251, 1.604511299336, 0.0003681717747498]],
  Ta2O5: [[0.252546, 2.96615923199, 0.460787011908], [0.35673, 2.27788405379, 6.92525822776e-06], [0.454297, 2.16680254527, 6.47407876686e-09], [0.533752, 2.12779307525, 1.34081322896e-10], [0.634366, 2.10057009535, 2.62274305044e-225], [1.06498, 2.05964238472, 7.19226415293e-75], [1.55718, 2.0433994493, 3.72839138024e-29], [3.00151, 2.00487666841, 0.00864410125447], [10.054, 1.15498718491, 0.182007587656]],
  TiO2: [[0.252546, 2.419540313277, 1.385949448484], [0.35673, 2.806754592593, 0.03141179465523], [0.454297, 2.443639298508, 1.684315122651e-05], [0.533752, 2.35794739171, 2.840872063284e-07], [0.634366, 2.303931618123, 6.755281700465e-09], [1.06498, 2.230482041734, 3.559120118378e-103], [1.55718, 2.205504463934, 1.259755576633e-44], [10.054, 1.211641654503, 0.1887518937833]],
  Nb2O5: [[0.250246, 2.74272423653, 1.29123728847], [0.355113, 2.72760826754, 0.0143246642593], [0.450159, 2.4513188335, 5.54567746804e-07], [0.532557, 2.3736655456, 9.4822420066e-07], [0.632945, 2.32588642826, 1.62740106006e-06], [1.06504, 2.25889849611, 8.07069501148e-06], [1.55012, 2.23565136719, 2.56209166604e-05], [3.00169, 2.18749690552, 0.000209995256682], [10.0084, 1.14386417379, 0.141142950532]],
};
test('each film’s n and k are the database’s, at rows of its files: n to 2 in 10,000 (1 in 1000 past 2.5 µm), k to 1% or a millionth', () => {
  for (const [m, rows] of Object.entries(ROWS)) for (const [um, n, k] of rows) {
    const L = { n: 1, mat: m }, nm = 1000 * um, gn = C.layerN(L, nm), gk = C.layerK(L, nm);
    assert.ok(Math.abs(gn - n) <= (um < 2.5 ? 1.1e-4 : 1.1e-3), m + ' n at ' + um + ' µm: ' + gn + ' against ' + n);
    assert.ok(Math.abs(gk - k) <= Math.max(1.1e-6, 0.0101 * k), m + ' k at ' + um + ' µm: ' + gk + ' against ' + k);
  }
  // cubic zirconia, by Wood and Nassau's own three-term formula
  const zr = um => Math.sqrt(1 + 1.347091 * um ** 2 / (um ** 2 - 0.062543 ** 2) + 2.117788 * um ** 2 / (um ** 2 - 0.166739 ** 2) + 9.452943 * um ** 2 / (um ** 2 - 24.3205702 ** 2));
  for (const um of [0.4, 0.55, 1.064, 2, 4.5]) assert.ok(Math.abs(C.layerN({ n: 1, mat: 'ZrO2' }, 1000 * um) - zr(um)) < 1.1e-3);
  for (const [m, t] of Object.entries(FILM_MATS)) {
    assert.ok(t.ref && t.doi && t.made && t.nm.length === t.n.length && (!t.k || t.k.length === t.nm.length), m);
    assert.ok(t.nm.every((v, i) => !i || v > t.nm[i - 1]) && t.n.every(v => v > 0) && (!t.k || t.k.every(v => v >= 0)), m);
    // beyond the table: its end value
    const [lo, hi] = filmMatRange(m); assert.equal(C.layerN({ mat: m }, lo / 2), t.n[0]); assert.equal(C.layerN({ mat: m }, 2 * hi), t.n.at(-1)); assert.equal(C.layerK({ mat: m }, 2 * hi), t.k ? t.k.at(-1) : 0);
  }
});

/* ---------- the second calculation ---------- */
const c = (re, im = 0) => ({ re, im }), add = (a, b) => c(a.re + b.re, a.im + b.im), sub = (a, b) => c(a.re - b.re, a.im - b.im), mul = (a, b) => c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re), abs2 = a => a.re * a.re + a.im * a.im,
  div = (a, b) => { const d = abs2(b); return c((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); }, exp = a => c(Math.exp(a.re) * Math.cos(a.im), Math.exp(a.re) * Math.sin(a.im));
const root = a => { const r = Math.sqrt(abs2(a)), re = Math.sqrt(Math.max(0, (r + a.re) / 2)), im = a.re > 0 ? Math.abs(a.im) / (2 * re) : Math.sqrt(Math.max(0, (r - a.re) / 2)); return a.im < 0 ? c(-re, im) : c(re, im); };
/* a table read here: the two points about nm found by going along it, and a straight line */
const line = (t, nm, y) => { if (!y) return 0; const j = t.nm.findIndex(v => v >= nm); return j < 0 ? y.at(-1) : j === 0 ? y[0] : y[j - 1] + (y[j] - y[j - 1]) * (nm - t.nm[j - 1]) / (t.nm[j] - t.nm[j - 1]); };
const NK = (L, nm) => { const t = typeof L.mat === 'string' ? FILM_MATS[L.mat] : L.mat; return t ? c(line(t, nm, t.n), line(t, nm, t.k)) : c(L.n); };
function other(n0, ns, layers, nm, deg, pol) {
  const kx = n0 * Math.sin(deg * Math.PI / 180), N = [c(n0), ...layers.map(L => NK(L, nm)), c(ns)], kz = N.map(n => root(sub(mul(n, n), c(kx * kx)))), q = kz.map((k, j) => (pol === 's' ? k : div(k, mul(N[j], N[j]))));
  let M = [c(1), c(0), c(0), c(1)];
  const times = ([a, b, d, e]) => { M = [add(mul(M[0], a), mul(M[1], d)), add(mul(M[0], b), mul(M[1], e)), add(mul(M[2], a), mul(M[3], d)), add(mul(M[2], b), mul(M[3], e))]; };
  for (let j = 0; j + 1 < N.length; j++) {
    const s = add(q[j], q[j + 1]), r = div(sub(q[j], q[j + 1]), s), t = div(mul(c(2), q[j]), s), o = div(c(1), t), rt = div(r, t);
    times([o, rt, rt, o]);
    if (j < layers.length) { const p = mul(c(0, 2 * Math.PI * layers[j].d / nm), kz[j + 1]); times([exp(c(-p.re, -p.im)), c(0), c(0), exp(p)]); }
  }
  return { R: abs2(div(M[2], M[0])), T: q.at(-1).re / q[0].re / abs2(M[0]) };
}
const OWN = normFilmMat({ name: 'Mine', nm: [400, 500, 700, 1000], n: [2.4, 2.3, 2.2, 2.15], k: [0.02, 0.003, 0, 0.001] });
test('R and T of forty stacks of published films, one’s own and fixed indices, absorbing ones among them, agree with the second calculation from 0 to 70°, s and p; nothing is made', () => {
  const rnd = seededRng(11), names = Object.keys(FILM_MATS), pick = a => a[Math.floor(rnd() * a.length)];
  let absorbing = 0, most = 0;
  for (let i = 0; i < 40; i++) {
    // (the ultraviolet, where the high-index oxides absorb; the visible; the near and the mid infrared, silica's own bands)
    const [lo, hi] = [[230, 360], [400, 700], [900, 1700], [2600, 10000]][i % 4], design = Math.round(lo + (hi - lo) * rnd());
    const f = F.normFilm({ spec: { sub: { n: 1.5 }, n0: pick([1, 1, 1.33]), lo, hi, design }, layers: Array.from({ length: 1 + Math.floor(rnd() * 11) }, () => ({ n: 1.2 + rnd(), d: design / 3 * rnd(), ...(rnd() < 0.8 ? { mat: rnd() < 0.15 ? OWN : pick(names) } : {}) })) }), s = F.filmSpec(f);
    if (!C.hasFilm(f.layers)) f.layers[0] = C.filmLayerOf('TiO2', design, 60);
    for (let k = 0; k < 5; k++) for (const deg of [0, 20, 45, 60, 70]) for (const pol of ['s', 'p']) {
      const nm = lo + (hi - lo) * rnd(), ci = Math.cos(deg * Math.PI / 180), R = stackR(f.layers, s.n0, 1.5, ci, nm, pol), T = surfaceT(f.layers, s, ci, nm, pol), o = other(s.n0, 1.5, f.layers, nm, deg, pol), said = f.layers.map(L => (L.mat && (L.mat.name || L.mat)) || L.n) + ' at ' + nm + ' nm, ' + deg + '°, ' + pol;
      assert.ok(Math.abs(R - o.R) < 1e-10 && Math.abs(T - o.T) < 1e-10, said + ': R ' + R + ' against ' + o.R + ', T ' + T + ' against ' + o.T);
      const A = 1 - R - T, takes = f.layers.some(L => NK(L, nm).im > 0);
      assert.ok(takes ? A > -1e-12 : Math.abs(A) < 1e-11, said + ': A ' + A); if (A > 1e-3) absorbing++; most = Math.max(most, A);
    }
  }
  assert.ok(absorbing > 300 && most > 0.5, absorbing + ' readings with some absorbed, at most ' + most);
});
test('every limit of a coating of films is what the second calculation gives: over its own wavelengths, at λ₀, let through by films that absorb, and past the critical angle', () => {
  const pair = (H, L, n, l, off = 0) => Array.from({ length: n }, (_, i) => { const mat = i % 2 ? L : H; return { mat, d: +(l / 4 / C.layerN({ mat }, l) * (1 + off * Math.sin(3 * i + 1))).toFixed(3) }; }), all = { tmin: true, lam: true, lamlo: true, lamhi: true };
  let n = 0;
  for (const [spec, layers, make] of [
    [{ target: 'ar', lo: 420, hi: 680, design: 550, theta: 30 }, pair('Ta2O5', 'MgF2', 6, 550, 0.4), { bands: { max: [500, 900], tmean: [380, 450] } }],
    [{ target: 'hr', lo: 360, hi: 600, design: 450, theta: 45, pol: 's' }, pair('TiO2', 'SiO2', 11, 450), { bands: { mean: [340, 380] } }],
    [{ target: 'split', lo: 450, hi: 650, design: 520, theta: 50, R: 40 }, [...pair('TiO2', 'SiO2', 3, 550), { mat: OWN, d: 60 }, { mat: 'SiO2', d: 80 }], { bands: { tmin: [380, 480] } }],
    [{ target: 'split', lo: 450, hi: 800, design: 600, n0: 1.9, sub: { n: 1.5 }, angles: 'band', theta0: 40, theta: 65, pol: 'p' }, [{ mat: OWN, d: 90 }, { mat: 'SiO2', d: 60 }, { n: 2.1, d: 50 }], {}],
    [{ target: 'edge', lo: 380, hi: 800, design: 480, edge: 600, passBelow: false, theta: 20 }, pair('Nb2O5', 'SiO2', 13, 480, 0.1), {}]]) {
    const f = F.normFilm({ spec, layers, make: { use: all, ...make } }), s = F.filmSpec(f), by = {};
    for (const r of limitsOf(f, s, f.make)) {
      const [lo, hi] = r.on, NW = hi > lo ? 400 : 0, NA = 40, v = by[r.on] || (by[r.on] = Array.from({ length: NA + 1 }, (_, j) => Array.from({ length: NW + 1 }, (_, i) => { const nm = lo + (hi - lo) * i / (NW || 1), o = (s.pol === 'avg' ? ['s', 'p'] : [s.pol]).map(p => other(s.n0, coatNs(s, nm), f.layers, nm, s.theta0 + (s.theta - s.theta0) * j / NA, p)); return { R: o.reduce((a, x) => a + x.R, 0) / o.length, T: o.reduce((a, x) => a + x.T, 0) / o.length }; })));
      const w = (N, i) => (N ? (i === 0 || i === N ? 1 : i % 2 ? 4 : 2) / (3 * N) : 1), flat = v.flat().map(x => 100 * x[r.q]), said = spec.target + ' ' + r.label + ' ' + r.where; n++;
      if (/mean/.test(r.key)) { const m = v.map(V => V.reduce((b, x, i) => b + w(NW, i) * 100 * x[r.q], 0)), x = r.op === 'le' ? Math.max(...m) : Math.min(...m), past = r.op === 'le' ? r.design - x : x - r.design; assert.ok(past > -2e-3 && past < 0.02, said + ': ' + r.design + ', right at the worst angle ' + x); }
      else { const x = r.op === 'le' ? Math.max(...flat) : Math.min(...flat), past = r.op === 'le' ? r.design - x : x - r.design; assert.ok(past > -1e-6 && past < 0.05, said + ': ' + r.design + ', at the points of a grid ' + x); }
    }
  }
  assert.ok(n >= 19, String(n));
});
test('the field carries what R and T say: into the substrate n |E|² is what neither is reflected nor absorbed', () => {
  const L = [C.filmLayerOf('TiO2', 350, 40), C.filmLayerOf('SiO2', 350, 60), C.filmLayerOf('HfO2', 350, 30)], E = stackField(L, 1, 1.5, 1, 330, 's').E2, o = other(1, 1.5, L, 330, 0, 's');
  assert.ok(Math.abs(1.5 * E.at(-1) - o.T) < 1e-10 && 1 - o.R - o.T > 0.05, E.at(-1) + ' ' + o.T);
});

/* ---------- what is of fixed indices ---------- */
const OLD = JSON.parse(readFileSync(new URL('./fixed/examples.json', import.meta.url), 'utf8'));
test('a stack of fixed indices and metals reads as it did, to the last bit: 3000 of them and the six old examples', () => {
  const rnd = seededRng(5), pick = a => a[Math.floor(rnd() * a.length)], same = (L, n0, ns, ci, nm) => { for (const p of ['s', 'p']) { assert.deepEqual(C.filmBC(L, n0, ns, ci, nm, p), was.filmBC(L, n0, ns, ci, nm, p)); assert.deepEqual(C.stackAmp(L, n0, ns, ci, nm, p), was.stackAmp(L, n0, ns, ci, nm, p)); } };
  for (let i = 0; i < 3000; i++) same(Array.from({ length: 1 + Math.floor(rnd() * 8) }, () => (rnd() < 0.25 ? { n: 1, d: 200 * rnd(), metal: pick(['Ag', 'Al', 'Au']) } : { n: pick([1.38, 1.46, 1.7, 2.1, 2.3, 1.52]), d: 400 * rnd() })), pick([1, 1.33, 1.8]), pick([1, 1.52, 3.4]), rnd() < 0.1 ? 1 : rnd(), 200 + 5000 * rnd());
  for (const [slug, d] of Object.entries(OLD)) {
    const f = F.normFilm(d), s = F.filmSpec(f);
    assert.deepEqual(f.layers, d.layers, slug + ': opened as it was saved'); assert.deepEqual(coatFromFilm(d).layers, d.layers); assert.deepEqual(coatToStack(f.layers, s).layers, d.layers);
    for (const nm of [s.lo, s.design, s.hi]) for (const deg of [0, 30, 60]) same(f.layers, 1, s.nsAt(nm), Math.cos(deg * Math.PI / 180), nm);
  }
  // and its figures: the merits, over every wavelength and angle of what each is judged by (at five angles and by Simpson's rule the broadband AR was 2.483e-6, the long-pass
  // 3.964e-3 and the splitter 3.529e-4; these are a separate calculation's to these figures), and the V-coat's
  const merit = Object.fromEntries(Object.entries(OLD).map(([k, d]) => { const f = F.normFilm(d); return [k, +filmMerit(f.layers, F.filmSpec(f)).toPrecision(4)]; }));
  assert.deepEqual(merit, { 'vcoat-1064': 4.789e-10, 'bbar-visible': 2.471e-6, 'hr-1064': 1.003e-6, 'longpass-600': 3.963e-3, 'splitter-45': 3.528e-4, 'protected-silver': 1.865e-4 });
});
test('an old coating’s searches stay among fixed indices, and one of films among the films whose tables cover its band', () => {
  const f = F.normFilm({ spec: { lo: 400, hi: 800, design: 550 }, layers: F.filmPreset('vcoat', 550) }), g = F.normFilm({ ...f, layers: [C.filmLayerOf('MgF2', 550), C.filmLayerOf('Al2O3', 550)] }), s = F.filmSpec(g);
  assert.ok(filmNeedle(f.layers, F.filmSpec(f)).layers.every(L => !L.mat));
  const a = filmNeedle(g.layers, s); assert.ok(a.after < a.before / 2 && a.layers.length > 2 && a.layers.every(L => ['MgF2', 'Al2O3'].includes(L.mat)), JSON.stringify(a));
  assert.ok(a.layers.every((L, i) => !i || L.mat !== a.layers[i - 1].mat), 'no two neighbours of one film');
  assert.deepEqual(needleMaterials([g.layers[0]], s).map(m => m.mat), ['MgF2', 'SiO2', 'Ta2O5']);
  assert.deepEqual(filmsFor(s).map(m => m.mat), ['MgF2', 'SiO2', 'Al2O3', 'HfO2', 'Ta2O5', 'TiO2', 'Nb2O5'], 'the crystal’s left out');
  assert.deepEqual(filmsFor({ lo: 150, hi: 300, design: 200 }), []);
  const three = F.normFilm({ spec: { lo: 450, hi: 650, design: 550 }, layers: [94, 65, 84].map(d => ({ n: 1.46, d, mat: 'SiO2' })) }), b = filmMaterials(three.layers, F.filmSpec(three));
  assert.ok(b.after < b.before / 10 && b.changed >= 1 && b.layers.every(L => C.layerN(L, 550).toFixed(6) === (+L.n).toFixed(6) && FILM_MATS[L.mat]), JSON.stringify(b));
});

/* ---------- the file and what is made of it ---------- */
test('a layer’s film stays what it is when λ₀ changes, and n in the file is its index there; an unknown film leaves its index', () => {
  const f = F.normFilm({ spec: { lo: 450, hi: 650, design: 550 }, layers: [{ n: 9, d: 80, mat: 'Ta2O5' }, { n: 1.46, d: 90, mat: 'Unobtainium' }, { n: 1.46, d: 90, mat: 'constructor' }, { n: 1, d: 50, metal: 'Ag', mat: 'SiO2' }] }), g = F.normFilm({ ...f, spec: { ...f.spec, design: 1064 } });
  assert.ok(Math.abs(f.layers[0].n - 2.1221) < 2e-4 && Math.abs(g.layers[0].n - 2.0597) < 2e-4 && g.layers[0].d === 80);
  assert.deepEqual(f.layers.slice(1), [{ n: 1.46, d: 90 }, { n: 1.46, d: 90 }, { n: 1, d: 50, metal: 'Ag' }]);
  for (const nm of [450, 550, 1064]) assert.equal(stackR(f.layers, 1, 1.5, 0.8, nm, 'p'), stackR(g.layers, 1, 1.5, 0.8, nm, 'p'));
  assert.deepEqual(F.normFilm(JSON.parse(F.filmText(f))), f);
  assert.deepEqual(coatFromFilm(f).layers, f.layers); assert.deepEqual(F.filmToCoat(f).layers, f.layers);
});
test('a fixed index is made its film only when asked, as thick in waves at λ₀; the list tells the two apart', () => {
  const old = F.filmPreset('bb3', 550), films = C.withFilms(old, 550);
  assert.deepEqual(films.map(L => L.mat), ['MgF2', 'Ta2O5', 'Al2O3']); films.forEach((L, i) => assert.ok(Math.abs(L.d / C.qwot(L.n, 550) - old[i].d / C.qwot(old[i].n, 550)) < 1e-12));
  // neither an index that is no film's, nor zirconia (no film measured), nor any at radio wavelengths
  for (const n of [1.7, 1.52, 2.05]) assert.deepEqual(C.withFilms([{ n, d: 9 }], 550), [{ n, d: 9 }]);
  assert.deepEqual(C.withFilms([{ n: 1.46, d: 2e6 }], 1.2e7), [{ n: 1.46, d: 2e6 }]);
  const words = Object.fromEntries(C.layerChoices({ n: 1.46, d: 9 }, [], 550)); assert.equal(words['mat:SiO2'], 'SiO2, published n(λ)'); assert.equal(words['1.46'], 'SiO2, fixed index 1.46'); 
  // a crystal's table is no film's: not offered, but to a layer of a file that is already of it, which reads as it did
  assert.ok(!('mat:ZrO2' in words) && words['2.05'] === 'ZrO2, fixed index 2.05'); const zr = F.normFilm({ layers: [{ n: 2, d: 70, mat: 'ZrO2' }] }).layers[0]; assert.ok(zr.mat === 'ZrO2' && Math.abs(zr.n - 2.166) < 1e-3); assert.ok(C.layerChoices(zr, [zr], 550).some(o => o[0] === C.layerChoice(zr, [zr])));
  assert.ok(!C.layerChoices({ n: 1.46, d: 9 }, [], 1.2e7).some(o => o[0].startsWith('mat:')));
  const L = [{ n: 1.46, d: 90 }, { n: 2, d: 40, mat: OWN }]; assert.equal(C.layerChoice(L[0], L), '1.46'); assert.equal(C.layerChoice(L[1], L), 'own:0');
  assert.deepEqual(C.chosenLayer(L[0], 'own:0', L, 700), { n: 2.2, d: 90, mat: OWN }); assert.deepEqual(C.chosenLayer(L[1], '1.38', L, 700), { n: 1.38, d: 40 }); assert.ok(Math.abs(C.chosenLayer({ n: 1, d: 100, metal: 'Ag' }, 'mat:MgF2', L, 550).d - 550 / (4 * 1.3837)) < 0.01, 'from a metal, a quarter wave');
});
test('what a film takes is counted: Make it’s T is under 1 − R, in the tolerance run’s yield too, and the job with a film of one’s own reads as asked again', () => {
  const f = F.normFilm({ spec: { lo: 350, hi: 420, design: 380 }, layers: [C.filmLayerOf('TiO2', 380, 40), C.filmLayerOf('SiO2', 380)], tol: { runs: 20 } }), s = F.filmSpec(f), rows = limitsOf(f, s, f.make), pc = k => rows.find(r => r.key === k).design;
  const nms = Array.from({ length: 4801 }, (_, i) => 350 + 70 * i / 4800), T = nms.map(nm => 100 * other(1, s.nsAt(nm), f.layers, nm, 0, 's').T);
  assert.ok(100 - pc('mean') - pc('tmean') > 0.5, 'absorbed ' + (100 - pc('mean') - pc('tmean'))); assert.ok(Math.abs(pc('tmean') - T.reduce((a, v, i) => a + v * (i === 0 || i === 4800 ? 1 : i % 2 ? 4 : 2) / 14400, 0)) < 2e-4, pc('tmean'));
  const mine = F.normFilm({ ...f, layers: [{ n: 1, d: 60, mat: { name: 'Mine', nm: [300, 500], n: [2.6, 2.3], k: [0.1, 0] } }] }), job = structuredClone(mine), steps = filmJob('tolerance', job); let q; while (!(q = steps.next()).done);
  assert.deepEqual(q.value.result.rows, filmTolerance(mine.layers, F.filmSpec(mine), mine.tol).rows);
});
test('a film beyond its table is said by name, whose figures each film’s are, and which indices are fixed', () => {
  const f = F.normFilm({ spec: { lo: 150, hi: 300, design: 190 }, layers: [{ n: 1, d: 30, mat: 'MgF2' }, { n: 1.7, d: 30 }, { n: 1.52, d: 30 }, { n: 1, d: 9, mat: 'ZrO2' }] }), X = F.indexNotes(f.layers, F.coatedAt(F.filmSpec(f)));
  assert.deepEqual(X.beyond, ['MgF2’s index is measured over 180–19971 nm. The band, 150–300 nm, runs beyond it, where its end value is held.', 'ZrO2’s index is measured over 361–5135 nm. λ₀, 190 nm, and the band, 150–300 nm, run beyond it, where its end value is held.']);
  assert.equal(X.fixed, 'Fixed index, the same at every wavelength: Mid index (1.70), n = 1.52.'); assert.match(X.sources[0], /^MgF2: D\. Franta and others, Appl\. Surf\. Sci\. 421, 424 \(2017\)\. The film was evaporated by electron beam/); assert.match(X.sources[1], /This is a bulk crystal.*No measurement of a deposited film is held/);
  // a metal by the same rule and in the same words (FB-111), and a limit's own wavelengths beyond the band too
  const g = F.normFilm({ spec: { target: 'hr', lo: 1800, hi: 2000, design: 1900 }, make: { bands: { min: [2100, 2200] } }, layers: [{ n: 1, d: 90, metal: 'Ag' }, { n: 1, d: 90, metal: 'Al' }] }), s = F.filmSpec(g), Y = F.indexNotes(g.layers, F.coatedAt(s, undefined, limitsOf(g, s, g.make)));
  assert.deepEqual(Y.beyond, ['Silver’s index is measured over 203–1937 nm. The band, 1800–2000 nm, and the limit on R min, 2100–2200 nm, run beyond it, where its end value is held.']);
  assert.deepEqual(Y.sources, ['Silver: P. B. Johnson and R. W. Christy, Phys. Rev. B 6, 4370 (1972). 203–1937 nm.', 'Aluminium: A. D. Rakić, Appl. Opt. 34, 4755 (1995). 207–19075 nm.']); assert.equal(Y.fixed, '');
});
test('a table of one’s own: read from what is pasted, its faults said, kept in the file as it is', () => {
  const t = [[400, 2.4, 0.02], [500, 2.3, 0]];
  for (const text of ['Wavelength (nm), n, k\n400,2.4,0.02\n500,2.3,0\n', '500\t2.3\t0\r\n400\t2.4\t0.02', '0.4 2.4 0.02\n0.5 2.3 0', '400;2,4;0,02\n500;2,3;0']) { const { mat, why } = readMatText(text, 'Mine'); assert.ok(mat, why); assert.deepEqual(mat.nm.map((v, i) => [v, mat.n[i], mat.k[i]]), t, text); }
  for (const [text, why] of [['', /No table/], ['400, 2.4', /No table/], ['400,2.4\n400,2.3', /twice/], ['400,2.4\n500,-2', /is not a wavelength/], [Array.from({ length: MAT_ROWS + 1 }, (_, i) => 400 + i + ',2').join('\n'), /up to 400/]]) assert.match(readMatText(text).why, why);
  const f = F.normFilm({ layers: [{ n: 1, d: 60, mat: OWN }, { n: 1.46, d: 90 }, { n: 1, d: 60, mat: OWN }] }), g = F.normFilm(JSON.parse(F.filmText(f)));
  assert.deepEqual(g, f); assert.equal(g.layers[0].mat, g.layers[2].mat); assert.ok(Math.abs(C.layerN(g.layers[0], 450) - 2.35) < 1e-12); assert.equal(F.layerMaterial(g.layers[0]), 'Mine');
  for (const bad of [{ nm: [400], n: [2] }, { nm: 'x', n: [2, 2] }, { nm: [1, 2], n: [2, 2] }, 7]) assert.equal(normFilmMat(bad), null);
});
test('a pasted table is read as a number box is: decimal commas where the columns are plain, refused where they are not, every line left out said (FB-110)', () => {
  const nk = t => { const r = readMatText(t, 'Mine'); return r.mat ? [r.mat.nm, r.mat.n, r.mat.k || 0].join('|') : r.why; };
  for (const [t, want] of [['400;2,15\n500;2,14', '400,500|2.15,2.14|0'], ['400\t2,15\t0,01\n500\t2,14\t0', '400,500|2.15,2.14|0.01,0'], ['400 2,15\n500 2,14', '400,500|2.15,2.14|0'], ['400;2,145;0,002\n500;2,120;0', '400,500|2.145,2.12|0.002,0'], ['1 064;1,45\n1 550;1,44', '1064,1550|1.45,1.44|0'],
    ['1,064;1.45\n1,550;1.44', '1064,1550|1.45,1.44|0'], ['1,064;1,45\n1,550;1,44', '1064,1550|1.45,1.44|0'], ['0.4 µm; 2,1\n500 nm; 2', '400,500|2.1,2|0'], ['400, 2.15, 0\n500, 2, 0', '400,500|2.15,2|0'], ['400,2\n500,2', '400,500|2,2|0']]) assert.equal(nk(t), want, t);
  for (const [t, line] of [['400,2,15\n500,2,14', 'line 1, “400,2,15”'], ['400, 2,15\n500, 2,14', 'line 1, “400, 2,15”'], ['400,2.15\n500,2,14', 'line 2, “500,2,14”'], ['0,4,2,15\n0,5,2,14', 'line 1']]) { const w = nk(t); assert.ok(w.startsWith('In ' + line) && /a comma could be between two columns or be a decimal comma\. Put a semicolon, a tab or a space between the columns$/.test(w), w); }
  assert.match(nk('1,064;2\n1,550;2'), /“1,064” could be 1064 or 1\.064/); assert.match(nk('400,2.1,0.1,5\n500,2,0,6'), /line 1.* there are 4 numbers/); assert.match(nk('400;2,1\n500;;0,1'), /^No table there.*Line 2 \(“500;;0,1”\) was left out$/);
  const r = readMatText('nm,n\n\n400,2.21\n450,oops\n500,2.14\n', 'Mine'); assert.deepEqual(r.mat.nm, [400, 500]); assert.equal(leftWords(r.left), 'Lines 1 (“nm,n”) and 4 (“450,oops”) were left out'); assert.equal(leftWords([]), '');
  assert.equal(leftWords([1, 2, 3, 4, 5].map(line => ({ line, text: 'x' }))), 'Lines 1 (“x”), 2 (“x”), 3 (“x”) and 2 more were left out');
});
test('the specification and the exports say whose indices the design goes by', async () => {
  const { filmSpecRecs } = await import('../../../shared/io/film-pages.js'), { filmDataSet } = await import('../../src/io/film-data.js'), { filmCsv } = await import('../../src/io/files.js');
  class Page { constructor() { this.t = []; } fillText(t) { this.t.push(t); } moveTo() {} lineTo() {} setLineDash() {} fillRect() {} beginPath() {} stroke() {} }
  const f = F.normFilm({ name: 'X', spec: { lo: 350, hi: 700, design: 550 }, layers: [{ n: 1, d: 60, mat: 'TiO2' }, { n: 1.7, d: 60 }] }), t = filmSpecRecs(Page, f, {})[1].t.join(' ');
  assert.match(t, /TiO2: D\. Franta and others, Proc\. SPIE 9628/); assert.match(t, /Your own films will differ/); assert.match(t, /Fixed index, the same at every wavelength: Mid index \(1\.70\)\./);
  assert.ok(!/as published/.test(filmSpecRecs(Page, F.normFilm(OLD['vcoat-1064']), {})[1].t.join(' ')));
  const items = filmDataSet(f).items, X = items.find(i => i.name === 'indices'); assert.deepEqual(X.cols.map(q => q.name), ['wavelength', 'n TiO2', 'k TiO2']);
  X.cols[0].values.forEach((nm, i) => { const N = NK(f.layers[0], nm); assert.ok(Math.abs(X.cols[1].values[i] - N.re) < 1e-12 && Math.abs(X.cols[2].values[i] - N.im) < 1e-12); });
  assert.match(filmCsv(f), /Franta/); assert.match(filmCsv(f), /the same at every wavelength/); assert.deepEqual(filmDataSet(F.normFilm(OLD['vcoat-1064'])).items.map(i => i.name), ['band', 'angle', 'layers', 'figures']);
});
test('the worst mean over the angles is found where the mean bends between the angles read, by a calculation of the test’s own at every degree (FB-132)', () => {
  // (thick stacks out to 75°: the curve through the angles first read had the least of the first, 3.4657% at 9.7°, at 8.2° and 0.0026% too good)
  const m = (mat, d) => ({ mat, d, n: 2 }), all = [
    [{ target: 'hr', lo: 957.6, hi: 1170.4, design: 1064, theta: 75, pol: 's', n0: 1.33 }, [['MgF2', 141.041], ['TiO2', 231.174], ['Ta2O5', 157.57], ['HfO2', 109.094], ['MgF2', 509], ['Al2O3', 81.123], ['HfO2', 234.946], ['Al2O3', 729.91]], 'mean', 3.46],
  ];
  for (const [spec, S, key, some] of all) {
    const f = F.normFilm({ spec, layers: S.map(([a, d]) => m(a, d)), make: { limits: { mean: 50 } } }), s = F.filmSpec(f), r = makeLimits(f, s, f.make).find(q => q.key === key), way = r.op === 'le' ? 1 : -1;
    // (Simpson's rule)
    const at = deg => { let v = 0; for (let k = 0; k <= 300; k++) { const nm = s.lo + (s.hi - s.lo) * k / 300; v += (k % 300 ? k % 2 ? 4 : 2 : 1) / 900 * ownR(f.layers, s.n0, F.subIndex(f.spec.sub, nm), deg, nm, s.pol); } return 100 * v; };
    let top = -Infinity; for (let d = 0; d <= 75; d += Math.abs(d - r.at.deg) < 3 ? 0.25 : 1) top = Math.max(top, way * at(d));
    assert.ok(Math.abs(r.design - some) < 0.1, 'the case: ' + r.design); assert.ok(Math.abs(way * r.design - top) < 5e-4, r.design + ' at ' + r.at.deg + ', against ' + way * top);
  }
});
