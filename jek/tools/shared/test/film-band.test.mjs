/* The figures of a coating (core/film-band.js, core/stack-read.js): over every wavelength of the band and every angle, against a calculation
   written another way here (the reflectance built up from the substrate, face by face) on far finer grids. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filmCurves, filmSpec, normFilm, thickFringes } from '../core/film.js';
import { coatNs, stackR } from '../core/coatdesign.js';
import { allLimits, surfaceT } from '../core/film-make.js';
import { bandGrid, bandMean, bandWorst, filmMerit, judgedWorst, readCoat } from '../core/film-band.js';
import { filmTolerance } from '../core/film-tol.js';
import { sinCos, stackReader } from '../core/stack-read.js';
import { METAL_NK } from '../core/metals.js';
import { seededRng } from '../core/numeric.js';
// (every limit there would be, given or suggested: the figures are the same)
const limitsOf = (f, s, make, reading) => allLimits(f, s, make, reading).filter(r => r.used);

const hr = (pairs, l, H = 2.1, L = 1.46) => Array.from({ length: 2 * pairs + 1 }, (_, i) => { const n = i % 2 ? L : H; return { n, d: +(l / 4 / n).toFixed(3) }; });
const BK7 = [1.03961212, 0.231792344, 1.01046945, 0.00600069867, 0.0200179144, 103.560653], SIO2 = [0.6961663, 0.4079426, 0.8974794, 0.0684043 ** 2, 0.1162414 ** 2, 9.896161 ** 2];
const glass = (sub, nm) => { if (sub.n) return sub.n; const c = sub.glass === 'N-BK7' ? BK7 : SIO2, x = (nm / 1000) ** 2; return Math.sqrt(1 + [0, 1, 2].reduce((a, i) => a + c[i] * x / (x - c[i + 3]), 0)); };
/* R (0 to 1) of layers that absorb nothing, by r = (a + b e^{2iδ}) / (1 + a b e^{2iδ}) from the last face to the first; one past a critical angle in any layer
   or in the substrate has an imaginary cosine, +i|c| */
function R(f, nm, deg) {
  const { n0, sub, pol } = f.spec, N = [n0, ...f.layers.map(L => L.n), glass(sub, nm)], k = n0 * Math.sin(deg * Math.PI / 180); let sum = 0;
  const cs = N.map(n => { const q = 1 - (k / n) ** 2; return q >= 0 ? [Math.sqrt(q), 0] : [0, Math.sqrt(-q)]; });
  for (const p of pol === 'avg' ? 'sp' : pol) {
    const y = cs.map(([a, b], j) => { if (p === 's') return [N[j] * a, N[j] * b]; const d = a * a + b * b || 1e-30; return [N[j] * a / d, -N[j] * b / d]; }); let r = 0, i = 0;
    for (let j = N.length - 2; j >= 0; j--) {
      const [a, b] = y[j], [c, d] = y[j + 1], sr = a + c, si = b + d, m = sr * sr + si * si, fr = ((a - c) * sr + (b - d) * si) / m, fi = ((b - d) * sr - (a - c) * si) / m;
      if (j + 1 < N.length - 1) { const ph = 4 * Math.PI * N[j + 1] * f.layers[j].d / nm, e = Math.exp(-ph * cs[j + 1][1]), t = ph * cs[j + 1][0], x = e * Math.cos(t), z = e * Math.sin(t); [r, i] = [r * x - i * z, r * z + i * x]; }
      const u = fr + r, v = fi + i, w = 1 + fr * r - fi * i, q = fr * i + fi * r, g = w * w + q * q; r = (u * w + v * q) / g; i = (v * w - u * q) / g;
    }
    sum += r * r + i * i;
  }
  return pol === 'avg' ? sum / 2 : sum;
}
const simpson = (n, i) => (n ? (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) / (3 * n) : 1);
/* its mean over [lo, hi] at the angle where that is largest (s 1) or smallest (−1): a fine row of angles, the best closed in on. In %, with the angle */
function worstMean(f, [lo, hi], s, NW = 1200, NA = 180) {
  const { theta0: a, theta: b } = f.spec, m = d => { let t = 0; for (let i = 0; i <= NW; i++) t += simpson(NW, i) * R(f, lo + (hi - lo) * i / NW, d); return t; }; if (!(b > a)) return { v: 100 * m(a), deg: a };
  let deg = a, v = -Infinity; const go = d => { const x = s * m(d); if (x > v) { v = x; deg = d; } }; for (let j = 0; j <= NA; j++) go(a + (b - a) * j / NA);
  for (let h = (b - a) / NA / 2; h > 1e-4; h /= 2) { const d = deg; go(Math.max(a, d - h)); go(Math.min(b, d + h)); }
  return { v: 100 * s * v, deg };
}
/* the mean, the largest and the smallest of it over [lo, hi] nm and every angle: a fine grid, and the best tops of it walked up to their own */
function right(f, [lo, hi], NW, NA) {
  const { theta0: a, theta: b } = f.spec, nm = i => lo + (hi - lo) * i / NW, deg = j => a + (b - a) * (NA ? j / NA : 0), v = []; let mean = 0;
  for (let j = 0; j <= NA; j++) { const V = new Float64Array(NW + 1); for (let i = 0; i <= NW; i++) { V[i] = R(f, nm(i), deg(j)); mean += simpson(NW, i) * simpson(NA, j) * V[i]; } v.push(V); }
  const top = s => {
    let best = -Infinity; const tops = []; for (const V of v) for (const x of V) best = Math.max(best, s * x);
    v.forEach((V, j) => V.forEach((x, i) => { if (s * x < best - 0.03) return; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const y = v[j + q] && v[j + q][i + p]; if (y !== undefined && s * y > s * x) return; } tops.push([s * x, i, j]); }));
    for (const [x0, i0, j0] of tops.sort((p, q) => q[0] - p[0]).slice(0, 30)) { let x = x0, i = i0, j = j0; for (let h = 0.5; h > 1e-3;) { let on = false; for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const k = Math.max(0, Math.min(NW, i + p * h)), l = Math.max(0, Math.min(NA, j + q * h)), y = s * R(f, nm(k), deg(l)); if (y > x) { x = y; i = k; j = l; on = true; } } if (!on) h /= 2; } best = Math.max(best, x); }
    return s * best;
  };
  return { mean: 100 * mean, most: 100 * top(1), least: 100 * top(-1) };
}

test('a stack read many times over is the bench’s own model to twelve figures: s, p and their mean, metals, films, and past the critical angle', () => {
  const rnd = seededRng(3); let tir = 0;
  for (let k = 0; k < 1500; k++) {
    const metal = k % 5 === 0, layers = Array.from({ length: Math.floor(25 * rnd()) }, () => (metal && rnd() < 0.2 ? { n: 1, metal: ['Ag', 'Al', 'Au'][Math.floor(3 * rnd())], d: 30 * rnd() } : { n: [1.38, 1.46, 2.1, 1 + 2 * rnd()][Math.floor(4 * rnd())], d: 300 * rnd(), ...(k % 7 === 0 && rnd() < 0.6 ? { mat: ['TiO2', 'SiO2', 'MgF2', 'Ta2O5'][Math.floor(4 * rnd())] } : {}) }));
    const spec = { n0: [1, 1, 1.52, 2.4][k % 4], ns: 1 + 2.5 * rnd(), pol: ['s', 'p', 'avg'][k % 3] }, at = stackReader(layers, spec, () => spec.ns);
    for (let q = 0; q < 4; q++) { const nm = 300 + 900 * rnd(), ci = Math.cos(1.55 * rnd()), r = at(nm, ci); assert.ok(Math.abs(r - stackR(layers, spec.n0, spec.ns, ci, nm, spec.pol)) < 1e-12); assert.ok(Math.abs(at.T - surfaceT(layers, spec, ci, nm)) < 1e-9, at.T + ' ' + surfaceT(layers, spec, ci, nm)); if (at.T < 1e-12) tir++; }
  }
  assert.ok(tir > 100); assert.ok(Number.isNaN(stackReader([], { n0: 1, pol: 's' }, () => NaN)(500, 1)));
});
test('the sine and the cosine worked out together are the built-in ones', () => {
  const rnd = seededRng(5), o = [0, 0];
  for (let k = 0; k < 20000; k++) { const x = (rnd() - 0.3) * [3, 100, 9e4, 1e7][k % 4]; sinCos(x, o); assert.ok(Math.abs(o[0] - Math.sin(x)) < 3e-16 && Math.abs(o[1] - Math.cos(x)) < 3e-16, String(x)); }
  sinCos(0, o); assert.deepEqual(o, [0, 1]);
});
test('24 random stacks: the means, the largest and the smallest over the band and the angles, and no limit met that is not (FB-101, FB-104)', () => {
  const rnd = seededRng(29), pick = a => a[Math.floor(a.length * rnd())]; let n = 0, inside = 0;
  for (let k = 0; k < 24; k++) {
    const l0 = pick([550, 850]), kind = ['ar', 'hr', 'hr', 'edge', 'split', 'cavity'][k % 6], off = pick([0, 0.05, 0.4]), q = (m, i) => ({ n: i % 2 ? 1.46 : pick([2.1, 2.1, 2.35]), d: 0 }), of = m => Array.from({ length: m }, (_, i) => { const L = q(m, i); L.d = +(l0 / 4 / L.n * (1 + off * (2 * rnd() - 1))).toFixed(3); return L; });
    const layers = kind === 'cavity' ? [...of(7), { n: 1.46, d: l0 / 1.46 }, ...of(7)] : of(kind === 'split' ? 3 : 5 + Math.floor(20 * rnd())), lo = Math.round(l0 * (0.6 + 0.3 * rnd())), hi = Math.round(l0 * (1.05 + 0.5 * rnd())), [theta0, theta] = pick([[0, 0], [0, 30], [0, 45], [0, 60], [40, 50]]);
    const f = normFilm({ spec: { target: kind === 'cavity' ? 'hr' : kind, sub: pick([{ glass: 'N-BK7' }, { glass: 'Fused silica' }, { n: 1.7 }]), lo, hi, design: l0, edge: Math.round((lo + hi) / 2), passBelow: rnd() < 0.5, angles: theta0 ? 'band' : 'upto', theta0, theta, pol: pick(['avg', 's', 'p']) }, layers }), s = filmSpec(f), said = kind + ' ' + layers.length + ' ' + JSON.stringify(f.spec), seen = {};
    for (const r of limitsOf(f, s, f.make)) {
      const w = seen[r.on] || (seen[r.on] = right(f, r.on, 1200, theta > theta0 ? 60 : 0)), v = (r.op === 'le') === (r.q === 'R') ? w.most : w.least, x = r.q === 'T' ? 100 - v : v; n++;
      if (/mean/.test(r.key)) continue;           // (the test after this one)
      assert.ok(Math.abs(x - r.design) < 0.05, said + ' ' + r.label + ': ' + r.design + ', right ' + x);
      assert.equal(r.ok, r.op === 'le' ? x <= r.value + 1e-9 : x >= r.value - 1e-9, said + ' ' + r.label + ' ' + r.value);
    }
    const w = judgedWorst(f.layers, s); if (theta > theta0 && w.deg > theta0 && w.deg < theta) inside++;
    // (where it is said to be, it is)
    assert.ok(Math.abs(R(f, w.nm, w.deg) - w.v) < 1e-9, said);
  }
  assert.ok(n > 50 && inside > 2, n + ' ' + inside);
});
test('a limit on a mean is of the mean over its wavelengths at the worst of the angles, found between them too: 200 random stacks, a quarter of them across a critical angle (FB-122)', () => {
  const rnd = seededRng(122), pick = a => a[Math.floor(a.length * rnd())]; let inside = 0, over = 0;
  for (let k = 0; k < 200; k++) {
    const l0 = pick([550, 850, 1064]), tir = k % 4 === 3, H = pick([2.1, 2.35]), layers = Array.from({ length: 1 + Math.floor(14 * rnd()) }, (_, i) => { const n = i % 2 ? 1.46 : H; return { n, d: +(l0 / 4 / n * (0.6 + 0.8 * rnd())).toFixed(3) }; }), [theta0, theta] = pick(tir ? [[35, 50], [0, 60], [40, 45]] : [[0, 30], [0, 45], [0, 60], [30, 50], [45, 45]]), lo = Math.round(l0 * (0.75 + 0.15 * rnd()));
    const f = normFilm({ spec: { target: pick(['ar', 'hr']), n0: tir ? 1.52 : 1, sub: tir ? { n: 1 } : pick([{ glass: 'N-BK7' }, { n: 1.7 }]), lo, hi: Math.round(l0 * (1.05 + 0.3 * rnd())), design: l0, angles: 'band', theta0, theta, pol: pick(['avg', 's', 'p']) }, layers, make: rnd() < 0.3 ? { bands: { mean: [lo + 20, lo + 90] } } : {} }), s = filmSpec(f), tol = filmTolerance(f.layers, s, { sigma: 0, runs: 10 }).rows.find(r => r.key === 'mean');
    for (const r of limitsOf(f, s, f.make).filter(r => /mean/.test(r.key))) {
      const w = worstMean(f, r.on, (r.op === 'le') === (r.q === 'R') ? 1 : -1, 600, 90), x = r.q === 'T' ? 100 - w.v : w.v, said = r.label + ' ' + r.design + ' at ' + r.at.deg + ', right ' + x + ' at ' + w.deg + ' ' + JSON.stringify(f);
      assert.ok(Math.abs(x - r.design) < (tir ? 0.02 : 0.002), said); if (w.deg > theta0 && w.deg < theta) inside++;
      assert.ok(Math.abs(100 * bandMean(readCoat(f.layers, { ...s, theta0: r.at.deg, theta: r.at.deg }).over(r.on)) - (r.q === 'T' ? 100 - r.design : r.design)) < (tir ? 0.01 : 1e-3), 'and it is that at the angle said: ' + said);
      if (!r.own && r.q === 'R') assert.ok(Math.abs(100 * tol.nominal - r.design) < 1e-9, 'the tolerance run’s: ' + said);
      if (theta > theta0 && Math.abs(100 * bandMean(readCoat(f.layers, s).over(r.on)) - (r.q === 'T' ? 100 - r.design : r.design)) > 0.05) over++;
    }
  }
  assert.ok(inside > 10 && over > 100, inside + ' between the ends, ' + over + ' away from the mean over the angles');
});
test('the ledger’s stacks: a dip by the band’s end, an angle between five, the critical angle, a line a hundredth of a nanometre wide (figures from a third calculation, in Python)', () => {
  const at = (spec, layers) => { const f = normFilm({ spec: { sub: { glass: 'N-BK7' }, ...spec }, layers }), s = filmSpec(f), L = Object.fromEntries(limitsOf(f, s, f.make).map(r => [r.key, r])); return { f, s, L, merit: filmMerit(f.layers, s) }; }, near = (a, b, tol, said) => assert.ok(Math.abs(a - b) < tol, said + ': ' + a + ', right ' + b);
  const wide = at({ target: 'hr', lo: 700, hi: 1500, design: 1064, sub: { glass: 'Fused silica' } }, hr(10, 1064)); near(wide.L.min.design, 0.62743, 1e-4, 'R min'); assert.equal(wide.L.min.value, 0.4); near(wide.L.mean.design, 48.1866, 1e-3, 'its mean');
  const angles = at({ target: 'hr', lo: 560, hi: 660, design: 633, theta: 60 }, hr(12, 660)); const over = x => 100 * bandMean(readCoat(x.f.layers, x.s).parts[0].band), least = x => worstMean(x.f, [x.s.lo, x.s.hi], -1).v; near(over(angles), 92.7395, 0.02, 'a mirror’s mean to 60°, over the angles'); near(angles.L.mean.design, least(angles), 1e-3, 'and at the worst of them'); near(angles.merit, 0.03809, 2e-4, 'its merit');
  const tir = at({ target: 'hr', n0: 1.52, sub: { n: 1 }, lo: 450, hi: 650, design: 550, theta0: 35, theta: 50, angles: 'band' }, [{ n: 1.38, d: 100 }, { n: 2.1, d: 65 }]); near(over(tir), 74.6676, 1e-3, 'across the critical angle, over the angles'); near(tir.L.mean.design, least(tir), 1e-3, 'and at the worst of them'); near(tir.merit, 0.16039, 1e-5, 'its merit'); near(tir.L.min.design, 28.675, 1e-3, 'its R min');
  // a hundred layers, light through in lines: found, and said to be narrower than the band is read
  const deep = at({ target: 'hr', lo: 450, hi: 1000, design: 633, angles: 'band', theta0: 40, theta: 50, pol: 's' }, Array.from({ length: 100 }, (_, i) => ({ n: i % 2 ? 1.46 : 2.35, d: 60 + 0.9 * i })));
  assert.ok(deep.L.min.design < 0.7, 'R min ' + deep.L.min.design); near(R(deep.f, judgedWorst(deep.f.layers, deep.s).nm, judgedWorst(deep.f.layers, deep.s).deg), deep.L.min.design / 100, 1e-3, 'and is there'); assert.match(thickFringes(deep.f, deep.s), /in a line 0\.0\d+ nm wide, .*can be missed/);
  assert.equal(thickFringes(wide.f, wide.s), '');
});
test('a tolerance run with no error is the design in every figure, whatever the angles; and the runs are read where it is', () => {
  for (const [spec, layers] of [[{ target: 'hr', lo: 560, hi: 660, theta: 60 }, hr(12, 660)], [{ target: 'edge', lo: 450, hi: 750, edge: 600, passBelow: false, theta: 30 }, hr(8, 520)], [{ target: 'hr', lo: 450, hi: 900, theta: 45 }, [{ n: 1.46, d: 200 }, { n: 1, d: 150, metal: 'Ag' }]]]) {
    const f = normFilm({ spec: { design: 600, ...spec }, layers }), s = filmSpec(f), T = filmTolerance(f.layers, s, { sigma: 0, runs: 10 }), g = bandGrid(f.layers, s), r = readCoat(f.layers, s);
    for (const x of T.rows) assert.ok(x.nominal === x.median && x.nominal === x.nine, JSON.stringify(x)); assert.equal(T.rows[0].nominal, filmMerit(f.layers, s));
    assert.deepEqual([r.N, r.A], [g.N, g.A]); assert.ok(bandMean(r.parts[0].band) > 0);
    assert.ok(METAL_NK.Ag && isFinite(coatNs(s, 600)));
  }
});
test('the curves as they are drawn have the largest and the smallest of the table in them, however narrow; one wavelength is one point', () => {
  const cavity = normFilm({ spec: { target: 'hr', lo: 400, hi: 1000, design: 633, theta: 20 }, layers: [...hr(8, 633), { n: 1.46, d: 216.78 }, ...hr(8, 633)] }), s = filmSpec(cavity), C = filmCurves(cavity, 'R'), r = readCoat(cavity.layers, s);
  assert.ok(C.nms.every((nm, i) => !i || nm > C.nms[i - 1]) && C.R0.length === C.nms.length && C.want.length === C.nms.length);
  for (const [d, V] of [[0, C.R0], [20, C.Rt]]) { const l = bandWorst(r.at(d), 'ge').v, m = bandWorst(r.at(d), 'le').v; assert.ok([l, m].every(x => V.some(v => Math.abs(v - x) < 1e-12))); assert.ok(Math.min(...V) > l - 1e-6 && Math.max(...V) < m + 1e-6); }
  assert.ok(Math.min(...filmCurves(cavity).R0) > Math.min(...C.R0)); assert.equal(filmCurves(cavity).nms.length % 60, 1, 'and evenly spaced without');
  const line = filmCurves(normFilm({ spec: { lo: 633, hi: 633, theta: 45 }, layers: [{ n: 1.38, d: 115 }] }), 'R'); assert.deepEqual([line.nms, line.R0.length, line.Rt.length], [[633], 1, 1]);
});
test('lines of stacks that absorb, and lines that move with the angle, one of s across one of p and one out of the band: the smallest R (FB-108; the stacks of its finding, the figures from a fourth calculation that finds each line and follows it)', () => {
  const FILMS = JSON.parse(readFileSync(new URL('./fixed/film-lines.json', import.meta.url), 'utf8'));
  for (const { said, spec, layers, right } of FILMS) {
    const f = normFilm({ spec, make: { use: { lamlo: true } }, layers: layers.split(', ').map(t => { const [m, d] = t.split(' '); return { ...(isFinite(m) ? { n: +m } : { n: 1, mat: m }), d: +d }; }) }), rows = limitsOf(f, filmSpec(f), f.make);
    for (const [key, v] of Object.entries(right)) { const r = rows.find(q => q.key === key); assert.ok(Math.abs(r.design - v) < 1e-3, said + ', ' + key + ': ' + r.design + ', right ' + v); }
  }
});
test('the words for lines too narrow come up for no ordinary mirror, with a cavity in it or without (nor for the examples: jekfilm’s own tests); and they do where a line was lost', () => {
  const rnd = seededRng(41), pick = a => a[Math.floor(a.length * rnd())];
  const mirrors = Array.from({ length: 40 }, (_, k) => { const p = pick([6, 8, 10, 12]), n = k % 2 ? 2 * p + 1 : 4 * Math.ceil(p / 2) + 3, l = pick([532, 1064]), w = pick([0.05, 0.1, 0.2]);
    return normFilm({ spec: { target: 'hr', lo: l * (1 - w / 2), hi: l * (1 + w / 2), design: l, theta: pick([0, 20, 45]) }, layers: Array.from({ length: n }, (_, i) => ({ n: 1, mat: i % 2 ? 'SiO2' : 'Ta2O5', d: (1 + 0.02 * (rnd() - 0.5)) * (k % 2 === 0 && i === (n - 1) / 2 ? 2 : 1) * l / 4 / (i % 2 ? 1.46 : 2.1) })) }); });
  for (const f of mirrors) assert.equal(thickFringes(f, filmSpec(f)), '', f.name + ' ' + JSON.stringify(f.spec));
  const f = mirrors[0], s = filmSpec(f); readCoat(f.layers, s).parts[0].band.lost = true; assert.match(thickFringes(f, s), /^R falls to [\d.]+% at [\d.]+ nm\. .* lines narrower than that, and there can be a deeper one\.$/);
});
test('what R and T are made of (at.a): r = n / d and T = τ / |d|² for s and p, in plain stacks, films, metals and past the critical angle, square on too', () => {
  const rnd = seededRng(8);
  for (let k = 0; k < 600; k++) {
    const layers = Array.from({ length: Math.floor(8 * rnd()) }, () => ({ n: 1.3 + rnd(), d: 200 * rnd(), ...(k % 3 === 0 && rnd() < 0.3 ? { n: 1, metal: 'Ag', d: 30 } : k % 3 === 1 ? { mat: ['TiO2', 'SiO2', 'HfO2'][Math.floor(3 * rnd())] } : {}) }));
    const spec = { n0: [1, 1.7][k % 2], ns: 1.2 + rnd(), pol: 'avg' }, at = stackReader(layers, spec, () => spec.ns); at(300 + 500 * rnd(), k % 5 ? Math.cos(1.5 * rnd()) : 1);
    let T = 0; for (const [o, R] of [[0, at.s], [4, at.p]]) { const [a, b, c, d] = at.a.slice(o), D = c * c + d * d; T += at.a[8] / D / 2; assert.ok(Math.abs((a * a + b * b) / D - R) < 1e-12); }
    assert.ok(Math.abs(T - at.T) < 1e-9, T + ' ' + at.T);
  }
});
