/* Every part offered has words it is found by (ui/part-uses.js PART_USES), and a tip that says what it does: its own long
   name, or a plain sentence under it (PART_DOES); none is left over from a part that is gone. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { PALETTE_PARTS } = await import('../../src/parts/registry.js');
const { PART_DOES, PART_USES, partTip } = await import('../../src/ui/part-uses.js');
const rows = pal => PALETTE_PARTS[pal].flatMap(P => P.picker || []), all = Object.keys(PALETTE_PARTS).flatMap(rows);

test('every part has the words it is found by', () => { for (const p of all) assert.ok(PART_USES[p.key], p.key); });

test('every free-space, fibre and circuit part’s tip says more than its name', () => {
  for (const p of [...rows('free'), ...rows('fibre'), ...rows('elec')]) {
    const long = p.long || p.short, says = PART_DOES[p.key];
    assert.ok(says || /[(:].{8,}/.test(long), p.key + ': ' + long);
    if (says) { assert.match(says, /^[A-Z].{10,}\.$/, p.key); assert.ok(says.length < 125, p.key + ' is long'); }
    assert.equal(partTip({ key: p.key, long }), says ? long + '\n' + says : long);
  }
  const keys = new Set(all.map(p => p.key));
  for (const k of Object.keys(PART_DOES)) assert.ok(keys.has(k), k + ' is no part');
});
