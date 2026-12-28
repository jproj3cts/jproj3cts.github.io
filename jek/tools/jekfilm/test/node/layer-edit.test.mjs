/* The stack changed by hand (src/core/layer-edit.js), on layers that carry a material's name as well as an index. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexOf, ownR } from './fixed/own-stack.mjs';
import { insertLayer, isQuarter, moveLayers, ofMaterial, quarterOf, repeatLayers, rescaled } from '../../src/core/layer-edit.js';
import { sameFilm } from '../../../shared/core/film-index.js';
import { normFilm } from '../../../shared/core/film.js';

const nAt = (mat, nm) => +indexOf({ mat }, nm).re.toPrecision(10), H = d => ({ n: nAt('Ta2O5', 550), d, mat: 'Ta2O5' }), Lo = d => ({ n: nAt('SiO2', 550), d, mat: 'SiO2' }), Ag = { n: 1, d: 150, metal: 'Ag' };
const ds = r => r.layers.map(L => L.d).join();
test('layers moved go whole, any of them to any place, and are where it says they are', () => {
  const S = [H(1), Lo(2), Ag, H(4), Lo(5)];
  for (let a = 0; a < 5; a++) for (let b = a; b < 5; b++) for (let to = 0; to <= 5; to++) {
    const r = moveLayers(S, a, b, to), some = S.slice(a, b + 1);
    assert.deepEqual(r.layers.slice(r.a, r.b + 1), some, [a, b, to].join());
    assert.deepEqual(r.layers.filter(L => !some.includes(L)), S.filter(L => !some.includes(L)), 'the rest in their order');
    // what stood just before the place it was to go still does, unless that was itself moved
    const before = S.slice(0, to).filter(L => !some.includes(L)).length; assert.equal(r.a, before);
  }
});
test('a pair repeated stands so many times in all, each a copy of its own with its material', () => {
  const r = repeatLayers([Ag, H(65), Lo(94), H(70)], 1, 2, 6);
  assert.equal(ds(r), '150' + ',65,94'.repeat(6) + ',70');
  assert.ok(r.layers.slice(1, 13).every((L, i) => L.mat === (i % 2 ? 'SiO2' : 'Ta2O5'))); assert.equal(new Set(r.layers).size, 14, 'no two are one');
});
test('a layer put in is a quarter wave of what neither neighbour is, the stack’s own materials first, the material’s name kept', () => {
  const S = [H(65), Lo(94), H(65)];
  for (let at = 0; at <= 3; at++) {
    const r = insertLayer(S, at, 550), L = r.layers[at];
    assert.equal(r.layers.length, 4); assert.equal(r.a, at); assert.ok(Math.abs(L.n * L.d - 137.5) < 1e-7);
    assert.ok(![r.layers[at - 1], r.layers[at + 1]].filter(Boolean).some(x => sameFilm(x, L)));
  }
  assert.equal(insertLayer(S, 0, 550).layers[0].mat, 'SiO2'); assert.equal(insertLayer(S, 1, 550).layers[1].mat, 'MgF2'); assert.equal(insertLayer([], 0, 550).layers[0].mat, 'SiO2');
  // in a coating of fixed indices, fixed ones
  assert.deepEqual([0, 1].map(at => { const L = insertLayer([{ n: 2.1, d: 65 }, { n: 1.46, d: 94 }], at, 550).layers[at]; return [L.n, L.mat]; }), [[1.46, undefined], [1.38, undefined]]);
  assert.ok(!sameFilm({ n: 1.46 }, { n: 1.46, mat: 'SiO2' }) && sameFilm(Ag, { n: 2, d: 3, metal: 'Ag' }), 'one material only if index, name and metal are all the same');
});
test('a quarter wave stays one when its material is changed; any other thickness keeps its nanometres; a metal is 100 nm', () => {
  const quarter = (mat, nm) => nm / 4 / indexOf({ mat }, nm).re, m = { n: nAt('MgF2', 550), mat: 'MgF2' };
  const q = ofMaterial(H(quarter('Ta2O5', 550)), m, 550); assert.equal(q.mat, 'MgF2'); assert.ok(Math.abs(q.d - quarter('MgF2', 550)) < 1e-9); assert.equal(+q.d.toFixed(1), 99.4);
  // (as it reads in the table, to three decimals: one kept in a file to two is a quarter wave too; and by the film's index at that wavelength, not the n beside it)
  assert.ok(isQuarter(H(+quarter('Ta2O5', 550).toFixed(2)), 550) && !isQuarter(H(quarter('Ta2O5', 550) + 0.1), 550) && !isQuarter(Ag, 550)); assert.ok(isQuarter(H(quarter('Ta2O5', 400)), 400));
  assert.deepEqual(ofMaterial(H(70), { n: 1.38 }, 550), { n: 1.38, d: 70 }); assert.equal(ofMaterial(H(2 * quarter('Ta2O5', 550)), { n: 1.38 }, 550).d, 2 * quarter('Ta2O5', 550), 'a half wave is not a quarter wave');
  assert.ok(Math.abs(ofMaterial({ n: 2.1, d: 550 / 8.4 }, { n: 1.38 }, 550).d - 550 / 5.52) < 1e-9, 'fixed indices too');
  assert.deepEqual(ofMaterial(H(70), { metal: 'Al' }, 550), { n: H(1).n, d: 100, metal: 'Al' }); assert.equal(ofMaterial(Ag, { metal: 'Al' }, 550).d, 150); assert.equal(ofMaterial(Ag, m, 550).d, quarterOf(m, 550));
});
test('rescaled to another λ₀ every layer is as many waves of its own index there; one of fixed indices reflects there what it did; metals stay', () => {
  const S = [H(37), Lo(121), H(88), { n: 1.7, d: 50 }], waves = (T, nm) => T.map(L => indexOf(L, nm).re * L.d / nm), T = rescaled(S, 550, 1064);
  waves(S, 550).forEach((w, i) => assert.ok(Math.abs(w - waves(T, 1064)[i]) < 1e-12, 'layer ' + i)); assert.deepEqual(T.map(L => L.mat), S.map(L => L.mat)); assert.ok(Math.abs(T[0].d / S[0].d - 1064 / 550) > 0.01, 'not by the wavelengths alone');
  const f = S.map(({ mat, ...L }) => L), g = rescaled(f, 550, 1064), R = (L, nm) => ownR(L, 1, 1.45, 0, nm, 's'); assert.ok(Math.abs(R(f, 550) - R(g, 1064)) < 1e-12 && Math.abs(R(f, 1064) - R(g, 1064)) > 1e-3);
  // on the coating itself: λ₀ moved, then rescaled, n in the file the index at the new λ₀
  const a = normFilm({ spec: { design: 550 }, layers: S }), b = normFilm({ ...a, spec: { ...a.spec, design: 1064 } }), done = normFilm({ ...b, layers: rescaled(b.layers, 550, 1064) });
  waves(done.layers, 1064).forEach((w, i) => assert.ok(Math.abs(w - waves(S, 550)[i]) < 1e-12)); assert.equal(done.layers[0].n, nAt('Ta2O5', 1064)); assert.deepEqual(rescaled([Ag], 550, 1064), [Ag]);
});
