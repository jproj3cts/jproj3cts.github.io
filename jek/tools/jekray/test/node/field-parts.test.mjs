/* A large field run goes to the page in lots (worker/main.js fwPackParts, page/workers.js fwReply): what is put back
   together is the run that was worked out, to the last sample, and the worker keeps its own whole; a small one goes in one */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { fwPackParts, fwPackRun } = await import('../../src/worker/main.js');

const run = (n, len) => ({ notes: [], ms: 1, segs: Array.from({ length: n }, (_, i) => ({ i, src: { id: 'L' }, eng: '2d', F0: { n: 1, ax: { z: i, zR: 2 }, re: new Float64Array(len).fill(i + 0.25), im: new Float64Array(len).fill(-i) } })) });
const bytes = lot => lot.reduce((q, [, F]) => q + F.re.byteLength + F.im.byteLength, 0);

test('a large run is sent in lots and comes back whole', () => {
  const R = run(90, 65536), want = structuredClone(R.segs.map(s => s.F0)), P = fwPackRun(R, [], true), lots = fwPackParts(P);
  assert.ok(lots.length >= 5, 'in ' + lots.length + ' lots');
  for (const lot of lots) assert.ok(bytes(lot) <= 16e6, 'a lot of ' + bytes(lot));
  assert.ok(P.segs.every(s => s.F0 === null), 'nothing of them left for the last message');
  assert.ok(R.segs.every((s, i) => s.F0 && s.F0.re[0] === i + 0.25), 'the worker keeps its run');
  const sent = structuredClone(lots), last = structuredClone(P);
  for (const lot of sent) for (const [i, F0] of lot) last.segs[i].F0 = F0;
  assert.deepEqual(last.segs.map(s => s.F0), want);
});
test('one field larger than a lot goes alone, and legs with no samples stay where they are', () => {
  const R = run(3, 2 ** 21); R.segs.splice(1, 0, { i: 9, src: { id: 'L' }, eng: '2d', F0: { n: 1, slim: true } });
  const P = fwPackRun(R, [], true), lots = fwPackParts(P);
  assert.deepEqual(lots.map(l => l.map(([i]) => i)), [[0], [2], [3]]);
  assert.equal(P.segs[1].F0.slim, true);
});
test('a small run goes in one message', () => { const P = fwPackRun(run(4, 4096), [], true); assert.deepEqual(fwPackParts(P), []); assert.ok(P.segs.every(s => s.F0.re.length === 4096)); });
