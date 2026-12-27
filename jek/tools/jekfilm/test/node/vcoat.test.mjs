/* The V-coat preset (shared/core/film.js vCoat) against a stack calculation of the test's own: admittances carried layer by
   layer, square on or at an angle, s and p, with the substrates' indices typed in here. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filmPreset, filmSpec, normFilm, PRESET_TARGET, FILM_PRESETS, vCoatFor } from '../../../shared/core/film.js';
import { coatPreset } from '../../../shared/core/coatings.js';

const cx = { add: (a, b) => [a[0] + b[0], a[1] + b[1]], mul: (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], abs2: a => a[0] * a[0] + a[1] * a[1] };
/* R from air: the admittance looking in at each layer, Y' = (Y cos δ + i η sin δ) / (cos δ + i Y/η sin δ) as a pair [E, H] */
function R1(layers, n0, ns, deg, nm, pol) {
  const s0 = n0 * Math.sin(deg * Math.PI / 180), cos = n => Math.sqrt(1 - (s0 / n) ** 2), eta = n => (pol === 's' ? n * cos(n) : n / cos(n));
  let E = [1, 0], H = [eta(ns), 0];
  for (const L of [...layers].reverse()) { const d = 2 * Math.PI * L.n * L.d * cos(L.n) / nm, e = eta(L.n); [E, H] = [cx.add(cx.mul(E, [Math.cos(d), 0]), cx.mul(H, [0, Math.sin(d) / e])), cx.add(cx.mul(H, [Math.cos(d), 0]), cx.mul(E, [0, e * Math.sin(d)]))]; }
  const e0 = eta(n0); return cx.abs2([e0 * E[0] - H[0], e0 * E[1] - H[1]]) / cx.abs2([e0 * E[0] + H[0], e0 * E[1] + H[1]]);
}
const R = (S, n0, ns, deg, nm, pol) => (pol === 'avg' ? (R1(S, n0, ns, deg, nm, 's') + R1(S, n0, ns, deg, nm, 'p')) / 2 : R1(S, n0, ns, deg, nm, pol));
const spec = o => filmSpec(normFilm({ spec: { lo: o.design - 10, hi: o.design + 10, ...o } }));

test('the V-coat reflects nothing at λ₀ on each substrate that two layers can do it on, at the angle and polarisation judged', () => {
  const at45 = pol => ({ angles: 'band', theta0: 45, theta: 45, pol });
  for (const [ns, design, o] of [[1.5168, 550, {}], [1.4496, 1064, {}], [1.7786, 633, {}], [4.0, 10600, {}], [1.45, 1064, at45('s')], [1.45, 1064, at45('p')], [1.6, 800, { angles: 'band', theta0: 30, theta: 40, pol: 's' }], [1.62, 550, { n0: 1.33 }]]) {
    const V = vCoatFor(spec({ sub: { n: ns }, design, ...o })), deg = o.theta0 ? (o.theta0 + o.theta) / 2 : 0;
    assert.equal(V.deg, deg); assert.deepEqual(V.layers.map(L => L.n).sort(), [1.46, 2.1]);
    const r = R(V.layers, o.n0 || 1, ns, deg, design, o.pol || 'avg'); assert.ok(r < 1e-9, ns + ' at ' + design + ': R ' + r);
    assert.ok(V.layers.every(L => L.d > 1 && L.d < design / 2), 'layers that can be made');
  }
});
test('where no two layers can, the V-coat is the least they reach: nothing on a fine grid of both orders is lower', () => {
  const s = spec({ sub: { n: 1.45 }, design: 1064, angles: 'band', theta0: 45, theta: 45 }), V = vCoatFor(s), mine = R(V.layers, 1, 1.45, 45, 1064, 'avg');
  assert.ok(Math.abs(mine - V.R) < 1e-9 && V.R > 1e-3, 'R ' + V.R);
  let least = 1; for (const [a, b] of [[1.46, 2.1], [2.1, 1.46]]) for (let i = 1; i <= 160; i++) for (let j = 1; j <= 160; j++) least = Math.min(least, R([{ n: a, d: 430 * i / 160 }, { n: b, d: 430 * j / 160 }], 1, 1.45, 45, 1064, 'avg'));
  assert.ok(V.R <= least + 1e-9 && least - V.R < 2e-4, V.R + ' against ' + least);
});
test('of two pairs that reach nothing it is the thinner, whose R stays low over more of the band', () => {
  const V = vCoatFor(spec({ sub: { n: 1.5 }, design: 1000 })), t = V.layers.reduce((a, L) => a + L.d, 0);
  // the other way to nothing of the same order: each layer's own phase taken from a half wave
  const other = V.layers.map(L => ({ ...L, d: 500 / L.n - L.d })); assert.ok(R(other, 1, 1.5, 0, 1000, 's') < 1e-9);
  assert.ok(t < other.reduce((a, L) => a + L.d, 0) && R(V.layers, 1, 1.5, 0, 950, 's') < R(other, 1, 1.5, 0, 950, 's'));
});
test('the preset is that V-coat, for a glass whose index is unknown two quarter waves; every preset has its target; JEKray’s own presets are as they were', () => {
  const s = spec({ sub: { glass: 'Fused silica' }, design: 1064 }); assert.deepEqual(filmPreset('vcoat', 1064, s), vCoatFor(s).layers);
  assert.deepEqual(filmPreset('vcoat', 550, spec({ sub: { glass: 'Germanium' }, design: 550 })).map(L => +(L.n * L.d).toFixed(6)), [137.5, 137.5]);
  assert.deepEqual(FILM_PRESETS.map(([k]) => PRESET_TARGET[k]).join(), 'ar,ar,ar,split,hr,hr,hr,hr,hr');
  assert.deepEqual(coatPreset('vcoat', 550), [{ n: 1.38, d: 550 / 5.52 }, { n: 1.7, d: 550 / 6.8 }]);
});
