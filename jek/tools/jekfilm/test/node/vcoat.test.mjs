/* The V-coat preset (shared/core/film.js vCoat), of the published films, against a stack calculation of the tests' own
   (fixed/own-stack.mjs), square on or at an angle, s and p, with the substrates' indices typed in here. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filmPreset, filmSpec, normFilm, PRESET_TARGET, FILM_PRESETS, vCoatFor } from '../../../shared/core/film.js';
import { coatPreset, layerN, withFilms } from '../../../shared/core/coatings.js';
import { ownR } from './fixed/own-stack.mjs';

const R = ownR;
const spec = o => filmSpec(normFilm({ spec: { lo: o.design - 10, hi: o.design + 10, ...o } }));

test('the V-coat reflects nothing at λ₀ on each substrate that two layers can do it on, at the angle and polarisation judged', () => {
  const at45 = pol => ({ angles: 'band', theta0: 45, theta: 45, pol });
  for (const [ns, design, o] of [[1.5168, 550, {}], [1.4496, 1064, {}], [1.7786, 633, {}], [4.0, 10600, {}], [3.48, 1550, {}], [1.56, 193, {}], [1.45, 1064, at45('s')], [1.45, 1064, at45('p')], [1.6, 800, { angles: 'band', theta0: 30, theta: 40, pol: 's' }], [1.62, 550, { n0: 1.33 }]]) {
    const V = vCoatFor(spec({ sub: { n: ns }, design, ...o })), deg = o.theta0 ? (o.theta0 + o.theta) / 2 : 0;
    assert.equal(V.deg, deg); assert.deepEqual(V.layers.map(L => L.mat).sort(), ['SiO2', 'Ta2O5']);
    const r = R(V.layers, o.n0 || 1, ns, deg, design, o.pol || 'avg'); assert.ok(r < 1e-9, ns + ' at ' + design + ': R ' + r);
    assert.ok(V.layers.every(L => L.d > 1 && L.d < design / 2), 'layers that can be made');
  }
});
test('where no two layers can, the V-coat is the least they reach: nothing on a fine grid of both orders is lower', () => {
  const s = spec({ sub: { n: 1.45 }, design: 1064, angles: 'band', theta0: 45, theta: 45 }), V = vCoatFor(s), mine = R(V.layers, 1, 1.45, 45, 1064, 'avg');
  assert.ok(Math.abs(mine - V.R) < 1e-9 && V.R > 1e-3, 'R ' + V.R);
  let least = 1; for (const [a, b] of [['SiO2', 'Ta2O5'], ['Ta2O5', 'SiO2']]) for (let i = 1; i <= 160; i++) for (let j = 1; j <= 160; j++) least = Math.min(least, R([{ mat: a, d: 430 * i / 160 }, { mat: b, d: 430 * j / 160 }], 1, 1.45, 45, 1064, 'avg'));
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
  // past every table (radio), and without a coating to work it out for, of the list's fixed indices, as every preset is
  assert.ok(vCoatFor(spec({ sub: { n: 1.5 }, design: 1000 })).layers.every(L => L.mat)); assert.deepEqual(filmPreset('vcoat', 550).map(L => [L.n, L.mat]), [[1.46, undefined], [2.1, undefined]]);
  for (const [k] of FILM_PRESETS) for (const L of withFilms(filmPreset(k, 1064, s), 1064)) assert.ok(L.metal || (L.mat && L.n === +layerN(L, 1064).toPrecision(10)), k + ': a new coating’s are published films');
  assert.deepEqual(filmPreset('vcoat', 550, spec({ sub: { glass: 'Germanium' }, design: 550 })).map(L => +(L.n * L.d).toFixed(6)), [137.5, 137.5]);
  assert.deepEqual(FILM_PRESETS.map(([k]) => PRESET_TARGET[k]).join(), 'ar,ar,ar,split,hr,hr,hr,hr,hr');
  assert.deepEqual(coatPreset('vcoat', 550), [{ n: 1.38, d: 550 / 5.52 }, { n: 1.7, d: 550 / 6.8 }]);
});
