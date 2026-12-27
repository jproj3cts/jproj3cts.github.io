/* The stack changed by hand (src/core/layer-edit.js), on layers that carry a material's name as well as an index. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { insertLayer, isQuarter, moveLayers, ofMaterial, quarterOf, repeatLayers, rescaled, sameMaterial } from '../../src/core/layer-edit.js';

const H = d => ({ n: 2.1, d, mat: 'Ta2O5' }), Lo = d => ({ n: 1.46, d, mat: 'SiO2' }), Ag = { n: 1, d: 150, metal: 'Ag' };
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
    assert.equal(r.layers.length, 4); assert.equal(r.a, at); assert.ok(Math.abs(L.n * L.d - 137.5) < 1e-9);
    assert.ok(![r.layers[at - 1], r.layers[at + 1]].filter(Boolean).some(x => sameMaterial(x, L)));
  }
  assert.equal(insertLayer(S, 0, 550).layers[0].mat, 'SiO2'); assert.equal(insertLayer([], 0, 550).layers[0].n, 1.46);
  assert.ok(!sameMaterial({ n: 1.46 }, { n: 1.46, mat: 'SiO2' }) && sameMaterial(Ag, { n: 2, d: 3, metal: 'Ag' }), 'one material only if index, name and metal are all the same');
});
test('a quarter wave stays one when its material is changed; any other thickness keeps its nanometres; a metal is 100 nm', () => {
  const q = ofMaterial(H(550 / 8.4), { n: 1.38, mat: 'MgF2' }, 550); assert.deepEqual({ ...q, d: +q.d.toFixed(4) }, { n: 1.38, mat: 'MgF2', d: 99.6377 });
  // (as it reads in the table, to three decimals: one kept in a file to two is a quarter wave too)
  assert.ok(isQuarter(H(65.48), 550) && !isQuarter(H(65.6), 550) && !isQuarter(Ag, 550));
  assert.deepEqual(ofMaterial(H(70), { n: 1.38 }, 550), { n: 1.38, d: 70 }); assert.deepEqual(ofMaterial(H(2 * 550 / 8.4), { n: 1.38 }, 550).d, 2 * 550 / 8.4, 'a half wave is not a quarter wave');
  assert.equal(ofMaterial(H(70), { metal: 'Al' }, 550).d, 100); assert.equal(ofMaterial(Ag, { metal: 'Al' }, 550).d, 150); assert.equal(ofMaterial(Ag, { n: 1.46 }, 550).d, quarterOf({ n: 1.46 }, 550));
});
test('rescaled to another λ₀ a stack reflects there what it did at the old one; its metals and its materials’ names stay', async () => {
  // its own calculation (the characteristic matrix square on), not the app's
  const R = (S, ns, nm) => {
    let a = [1, 0], c = [ns, 0];
    for (const L of S.slice().reverse()) { const p = 2 * Math.PI * L.n * L.d / nm, C = Math.cos(p), s = Math.sin(p); [a, c] = [[a[0] * C - c[1] * s / L.n, a[1] * C + c[0] * s / L.n], [c[0] * C - a[1] * s * L.n, c[1] * C + a[0] * s * L.n]]; }
    const m = (x, y) => (x * x + y * y); return m(a[0] - c[0], a[1] - c[1]) / m(a[0] + c[0], a[1] + c[1]);
  };
  const S = [H(37), Lo(121), H(88)], T = rescaled(S, 550, 1064);
  assert.ok(Math.abs(R(S, 1.45, 550) - R(T, 1.45, 1064)) < 1e-12 && Math.abs(R(S, 1.45, 1064) - R(T, 1.45, 1064)) > 1e-3);
  assert.deepEqual(T.map(L => L.mat), ['Ta2O5', 'SiO2', 'Ta2O5']); assert.deepEqual(rescaled([Ag], 550, 1064), [Ag]);
});
