/* The keys the field's answers are filed under (the bench's field, a screen's, the light at a fibre tip) follow the light
   they are worked out from, and nothing else. A bench whose fibre tip takes back the light it sent out and sends it out of
   a second tip through a circulator showed why: the second tip's launches were numbered after the first's, so the first's
   ids, and with them its field's key, changed once the second sent light out, and a beam's parent was its place in the
   whole trace, which other sources' beams moved. The page asks the field worker for a tip's light and traces again once
   it has it; the worker works it out on the spot. With keys that moved, every answer the worker gave was for a different
   bench, the page threw them away, and after five took the worker for broken and worked everything out itself. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
await engine();
const TR = await import('../../src/engines/trace.js');
const { popKeyOf } = await import('../../src/engines/beam-tree.js');
const { popScreenPrep } = await import('../../src/engines/diffraction.js');
const { getEl, allSources } = await import('../../src/state/elements.js');

/* a fibre laser into a circulator: out of its port 1 to tip A, which faces a mirror 40 mm off and takes its light back,
   and whatever comes back goes on out of port 2 to tip B, which lights a screen of its own */
const bench = (withB = true) => ({
  format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true, scale: 'lin', byPower: false }, accuracy: 'draft',
  elements: [
    { type: 'fcomp', id: 'L', name: 'Laser', x: 0, y: -200, angle: 0, kind: 'laser', nm: 1550, power: 10 },
    { type: 'fcomp', id: 'C', name: 'Circulator', x: 100, y: -200, angle: 0, kind: 'circ' },
    { type: 'fibre', id: 'A', name: 'Tip A', x: 0, y: 0, angle: 0, length: 6, core: 4.4, na: 0.12, coll: 11, popN: 128 },
    { type: 'mirror', id: 'M', name: 'Mirror', x: 40, y: 0, angle: 180, length: 25.4 },
    { type: 'fibre', id: 'B', name: 'Tip B', x: 0, y: 100, angle: 0, length: 6, core: 4.4, na: 0.12, coll: 11, popN: 128 },
    { type: 'screen', id: 'S', name: 'Screen', x: 60, y: 100, angle: 180, length: 20 }],
  fibres: [
    { id: 'f1', a: ['L', 0], b: ['C', 0], len: 1 },
    { id: 'f2', a: ['C', 1], b: ['A', 0], len: 1 },
    ...(withB ? [{ id: 'f3', a: ['C', 2], b: ['B', 0], len: 1 }] : [])],
});
const trace = () => { TR.setLastTraceKey(null); TR.traceScene(); return TR.lastTrace; };

test('a fibre tip\u2019s launches are numbered tip by tip: the first tip\u2019s keep their ids when a second sends light out too', async () => {
  await openBench(bench(true)); trace();
  const ids = allSources().filter(e => e.virtual).map(e => e.id);
  assert.ok(ids.some(id => id.startsWith('B~')), 'tip B sends out the light that came back into A: ' + ids);
  for (const t of ['A', 'B']) {
    const own = ids.filter(id => id.startsWith(t + '~')).map(id => +id.split('~')[1]).sort((a, b) => a - b);
    assert.deepEqual(own, own.map((_, i) => i), 'tip ' + t + '\u2019s launches numbered from 0: ' + own);
  }
});

test('the light arriving at tip A has the same key whether or not tip B sends light out, and the bench\u2019s field key follows only the light', async () => {
  await openBench(bench(false)); trace();
  const k0 = popScreenPrep(getEl('A')).key;
  await openBench(bench(true)); const T = trace();
  assert.ok(allSources().some(e => e.virtual && e.id.startsWith('B~')), 'B lit');
  const k1 = popScreenPrep(getEl('A')).key;
  assert.equal(k1, k0, 'tip A\u2019s key is the light at A alone');
  // (a beam's parent by its place among the beams keyed, not the whole trace's: the same beams after others key alike)
  const srcs = allSources().filter(e => e.virtual && e.id.startsWith('A~'));
  const mine = T.beams.filter(b => srcs.some(e => e.id === b.src));
  const shifted = [{ src: 'other', parent: -1 }, { src: 'other', parent: 0 }].concat(T.beams.map(b => ({ ...b, parent: b.parent >= 0 ? b.parent + 2 : b.parent })));
  assert.equal(popKeyOf(shifted.filter(b => srcs.some(e => e.id === b.src)), srcs, shifted), popKeyOf(mine, srcs, T.beams));
});
