/* A source's body (RB-48): a laser module, a chip or none, kept in the file; only a module stands in a V-clamp */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { normElement, srcBody } = await import('../../src/state/elements.js');
const { holderKind } = await import('../../src/core/holders.js');

test('a source\u2019s body: a module by default, a chip or none when set, the light the same', () => {
  const base = { type: 'source', x: 0, y: 0, angle: 0, wavelength: 850, width: 0 };
  const mod = normElement(base), chip = normElement({ ...base, body: 'chip' }), none = normElement({ ...base, body: 'none' }), odd = normElement({ ...base, body: 'tube' });
  assert.equal(mod.body, undefined); assert.equal(odd.body, undefined); assert.equal(chip.body, 'chip'); assert.equal(none.body, 'none');
  assert.equal(srcBody(mod).L, 60); assert.equal(srcBody(mod).hw, 5.5); assert.equal(srcBody({ ...mod, width: 20 }).hw, 11.5); assert.ok(srcBody(chip).L <= 1); assert.ok(srcBody(none).none);
  const strip = e => { const o = { ...e }; delete o.body; delete o.id; delete o.name; return JSON.stringify(o); };
  assert.equal(strip(chip), strip(mod), 'nothing else changes');
  assert.equal(holderKind(mod), 'vee'); assert.equal(holderKind(chip), null); assert.equal(holderKind(none), null);
});
