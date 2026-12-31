/* The aberrations' line on best focus: both edges of the field, each by itself where they differ (NB-59). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { bestFocusSaid } = await import('../../src/ui/panels.js');
const said = L => { const ok = L.map(([f, dz]) => ({ f, H: f / 2, dz, curv: dz - L.find(q => q[0] === 0)[1] })); return bestFocusSaid(ok, ok.find(q => q.f === 0), f => f + '\u00b0'); };

test('a field whose two edges focus apart has each said, and one alike at both is said once', () => {
  const apart = said([[-2, -0.276], [-1, 0], [0, 0.283], [1, 0.7], [2, 1.256]]);
  assert.match(apart, /at -2\u00b0 559\D+further on/); assert.match(apart, /at 2\u00b0 973\D+nearer the optics/);
  const alike = said([[-2, 0.5], [0, 0.283], [2, 0.5]]);
  assert.match(alike, /at the edges of the field 217\D+nearer/); assert.equal(alike.match(/nearer/g).length, 1);
});
