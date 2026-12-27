/* The search from several starts (src/core/film-starts.js), its answers judged by a calculation of the test's own. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filmSpec, normFilm } from '../../../shared/core/film.js';
import { filmMerit } from '../../../shared/core/film-band.js';
import { coatOptimise } from '../../../shared/core/coatdesign.js';
import { withFilms } from '../../../shared/core/coatings.js';
import { ownR } from './fixed/own-stack.mjs';
import { FILM_SEARCH } from '../../src/core/film-aim.js';
import { filmMaterials } from '../../src/core/film-opt.js';
import { filmStarts, startSteps, startsOf } from '../../src/core/film-starts.js';

/* the mean square of R − want square on over the band, by the admittance carried from the substrate and the trapezoid's rule at 2001 points */
function plain(S, ns, lo, hi, want) {
  let sum = 0;
  for (let i = 0; i <= 2000; i++) {
    const nm = lo + (hi - lo) * i / 2000; let E = [1, 0], H = [ns, 0];
    for (const L of S.slice().reverse()) { const d = 2 * Math.PI * L.n * L.d / nm, c = Math.cos(d), s = Math.sin(d); [E, H] = [[E[0] * c - H[1] * s / L.n, E[1] * c + H[0] * s / L.n], [H[0] * c - E[1] * s * L.n, H[1] * c + E[0] * s * L.n]]; }
    const R = ((E[0] - H[0]) ** 2 + (E[1] - H[1]) ** 2) / ((E[0] + H[0]) ** 2 + (E[1] + H[1]) ** 2); sum += (i % 2000 ? 1 : 0.5) * (R - want(nm)) ** 2;
  }
  return sum / 2000;
}
const quarters = (ns, nm = 550) => ns.map(n => ({ n, d: nm / 4 / n }));
test('from several starts a stack comes to a far better place than Optimise finds from quarter waves, by another calculation too', () => {
  const f = normFilm({ spec: { sub: { n: 1.52 }, lo: 450, hi: 650, design: 550 }, layers: quarters([1.38, 2.3, 1.38, 2.3]) }), s = filmSpec(f);
  const one = coatOptimise(f.layers, s, FILM_SEARCH), many = filmStarts(f.layers, s), P = S => plain(S, 1.52, 450, 650, () => 0);
  assert.ok(P(many.layers) < P(one.layers) / 20, P(one.layers) + ' to ' + P(many.layers)); assert.ok(many.from > 1);
  assert.ok(Math.abs(P(many.layers) - many.after) < 1e-3 * many.after && many.before === filmMerit(f.layers, s) && many.after === filmMerit(many.layers, s), 'and it tells the page’s merit');
});
test('never worse than the start, nor than Optimise; the same answer each time; metals and materials’ names kept', () => {
  for (const [spec, layers] of [[{ target: 'hr', lo: 500, hi: 600 }, quarters([2.1, 1.46, 2.1, 1.46, 2.1])], [{ target: 'edge', edge: 550, lo: 450, hi: 650, theta: 20 }, quarters([2.1, 1.46, 2.1, 1.46])],
    [{ target: 'hr', lo: 450, hi: 700 }, [{ n: 1.46, d: 90, mat: 'SiO2' }, { n: 1, d: 60, metal: 'Ag' }]], [{ lo: 300, hi: 2000 }, [{ n: 1.38, d: 300, mat: 'MgF2' }]]]) {
    const f = normFilm({ spec, layers }), s = filmSpec(f), a = filmStarts(layers, s), b = filmStarts(layers, s), o = coatOptimise(layers, s, FILM_SEARCH);
    assert.deepEqual(a, b); assert.ok(a.after <= a.before && a.after <= o.after, JSON.stringify([spec, a.before, a.after, o.after]));
    assert.deepEqual(a.layers.map(L => [L.metal, L.metal ? 0 : L.n]), layers.map(L => [L.metal, L.metal ? 0 : L.n]));
    // the best there is already: nothing better, so the very same layers back
    const again = filmStarts(a.layers, s); if (again.after === again.before) assert.equal(again.layers, a.layers);
  }
});
test('of published films it goes by their own indices: judged by the tests’ own calculation, better than Optimise', () => {
  const f = normFilm({ spec: { sub: { n: 1.52 }, lo: 420, hi: 680, design: 550 }, layers: withFilms(quarters([1.38, 2.3, 1.38, 2.3]), 550) }), s = filmSpec(f), one = coatOptimise(f.layers, s, FILM_SEARCH), many = filmStarts(f.layers, s);
  const P = S => { let t = 0; for (let i = 0; i <= 1000; i++) t += (i % 1000 ? 1 : 0.5) * ownR(S, 1, 1.52, 0, 420 + 0.26 * i, 's') ** 2; return t / 1000; };
  assert.ok(f.layers.every(L => L.mat) && P(many.layers) < P(one.layers) / 5, P(one.layers) + ' to ' + P(many.layers)); assert.ok(Math.abs(P(many.layers) - many.after) < 0.01 * many.after); assert.deepEqual(many.layers.map(L => L.mat), f.layers.map(L => L.mat));
});
test('no layer too thin to make is left where the rest does as well without it (FB-121)', () => {
  for (const [spec, ns] of [[{ lo: 420, hi: 680, design: 550 }, [2.1, 1.46, 2.1, 1.46, 2.1]], [{ lo: 420, hi: 680, design: 550 }, [1.38, 2.1, 1.38, 1.63]]]) {
    const f = normFilm({ spec, layers: quarters(ns) }), s = filmSpec(f), o = filmStarts(f.layers, s);
    assert.ok(o.layers.every(L => L.d >= 1) && o.layers.length === ns.length - 1, o.layers.map(L => L.d).join()); assert.ok(o.after === filmMerit(o.layers, s) && o.after <= coatOptimise(f.layers, s, FILM_SEARCH).after);
  }
});
test('each start is told of in turn, and the merit told of never rises', () => {
  const f = normFilm({ layers: quarters([1.38, 2.1, 1.63]) }), steps = startSteps(f.layers, filmSpec(f)), seen = []; let q, m = Infinity;
  while (!(q = steps.next()).done) { seen.push(q.value.start); assert.ok(q.value.merit <= m && q.value.part >= 0 && q.value.part <= 1); m = q.value.merit; }
  assert.deepEqual([...new Set(seen)], Array.from({ length: startsOf(f.layers) }, (_, i) => i + 1)); assert.equal(q.value.after <= m, true);
});
test('Choose materials uses what it is given and nothing else, but for a layer it leaves as it was', () => {
  const f = normFilm({ spec: { lo: 450, hi: 650 }, layers: [{ n: 1.52, d: 94 }, { n: 1.52, d: 65 }, { n: 1.52, d: 84 }] }), s = filmSpec(f);
  for (const only of [[1.46, 2.1], [1.38], [2.3, 1.63]]) { const o = filmMaterials(f.layers, s, { materials: only }); assert.ok(o.layers.every(L => [...only, 1.52].includes(L.n)) && o.layers.some(L => only.includes(L.n)), JSON.stringify(o.layers)); }
});
