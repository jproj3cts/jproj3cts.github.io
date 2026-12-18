// Keep the optical model tests in the bench suite. Project normalisation belongs to JEKray.
import '../../../shared/test/coatdesign.test.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as CD from '../../../shared/core/coatdesign.js';
import { qwot } from '../../../shared/core/coatings.js';

test('a JEKfilm coating on a face: its stack at its design wavelength, named, linked to the cloud coating when it is one; normCoat keeps the link', async () => {
  const { normCoat } = await import('../../src/state/project.js');
  const d = { format: 'jekfilm', version: 1, name: 'V-coat 1064', spec: { target: 'ar', design: 1064, sub: { glass: 'Fused silica' } }, layers: [{ n: 1.38, d: 192.75 }, { n: 1.7, d: 156.47 }, null, { n: 'x' }] };
  const c = CD.coatFromFilm(d, { id: 'c1', v: 4 });
  assert.deepEqual(c, { mode: 'stack', design: 1064, layers: [{ n: 1.38, d: 192.75 }, { n: 1.7, d: 156.47 }], label: 'V-coat 1064', src: { id: 'c1', v: 4 } });
  const n = normCoat(c);
  assert.deepEqual([n.mode, n.design, n.label, n.layers, n.src], ['stack', 1064, 'V-coat 1064', c.layers, { id: 'c1', v: 4 }]);
  assert.equal(CD.coatFromFilm(d).src, undefined, 'from a file: no link');
  assert.equal(normCoat({ mode: 'stack', layers: [], src: { id: '../evil', v: 2 } }).src, undefined, 'an id that is not one is dropped');
  assert.equal(normCoat({ mode: 'ar', src: { id: 'c1', v: 2 } }).src, undefined, 'only a stack is linked');
});
test('a face keeps a JEKfilm coating whole: up to 200 layers, as JEKfilm allows, and its name to 120 characters', async () => {
  const { normCoat, FACE_LAYERS_MAX } = await import('../../src/state/project.js');
  const many = Array.from({ length: 150 }, (_, i) => ({ n: i % 2 ? 1.46 : 2.1, d: 100 + i }));
  const name = 'Long-wave pass edge filter for the 1064 nm channel, 150 layers on fused silica, run 2026-11-10 batch A';
  const c = normCoat(CD.coatFromFilm({ name, spec: { design: 1064 }, layers: many }, { id: 'c9', v: 2 }));
  assert.equal(FACE_LAYERS_MAX, 200);
  assert.equal(c.layers.length, 150, 'every layer kept');
  assert.equal(c.layers[149].d, 249);
  assert.equal(c.label, name, 'the whole name');
  assert.equal(normCoat({ mode: 'stack', layers: Array.from({ length: 260 }, () => ({ n: 1.5, d: 10 })) }).layers.length, 200, 'no more than 200');
});
test('a JEKfilm coating on another glass than it was designed on: the face keeps its design substrate, and the cost is R as designed against R on this glass', async () => {
  const { normCoat } = await import('../../src/state/project.js');
  const L = [{ n: 1.38, d: qwot(1.38, 1064) }, { n: 2.1, d: qwot(2.1, 1064) / 2 }];
  const c = normCoat({ mode: 'stack', design: 1064, layers: L, sub: { name: 'Fused silica', n: 1.44963 } });
  assert.deepEqual(c.sub, { name: 'Fused silica', n: 1.44963 }, 'kept');
  assert.equal(normCoat({ mode: 'stack', layers: L, sub: { name: 'x', n: 'no' } }).sub, undefined, 'an index that is not one is dropped');
  assert.equal(CD.filmSubCost(c, 1.4530), null, 'within 0.005: no note');
  const cost = CD.filmSubCost(c, 1.75449);
  assert.ok(Math.abs(cost.design - CD.stackR(L, 1, 1.44963, 1, 1064, 's')) < 1e-12, 'as designed: the stack on its own glass');
  assert.ok(Math.abs(cost.here - CD.stackR(L, 1, 1.75449, 1, 1064, 's')) < 1e-12, 'here: the same stack on sapphire');
  assert.ok(cost.here !== cost.design);
  assert.equal(CD.filmSubCost({ mode: 'stack', design: 1064, layers: L }, 1.75), null, 'no design substrate known: nothing said');
});
