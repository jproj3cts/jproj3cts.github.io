/* A bench of a set size (core/bench-size.js): whole holes on the bench's own holes, kept with its tab in a file and in a link */
import test from 'node:test'; import assert from 'node:assert/strict';
import { normTable, tableEdges } from '../../src/core/bench-size.js';
import { openBench, engine } from '../../headless.mjs';

test('a table is whole holes, its edge halfway between two', () => {
  for (const [w, h, cx, cy] of [[600, 450, 0, 0], [612, 440, 33, -71], [300, 300, -37.5, 12.5], [1, 99999, 0, 0]]) {
    const t = normTable({ w, h, cx, cy }), e = tableEdges(t);
    for (const v of [e.x0, e.x1, e.y0, e.y1]) assert.equal(((v - 12.5) % 25 + 25) % 25, 0, 'an edge at ' + v);
    assert.ok(Math.abs(t.cx - cx) <= 12.5 && Math.abs(t.cy - cy) <= 12.5, 'where it was asked for'); assert.deepEqual(normTable(t), t, 'kept as it is, taken again');
  }
  assert.deepEqual([normTable({ w: 612, h: 440 }).w, normTable({ w: 612, h: 440 }).h, normTable({ w: 1, h: 99999 }).w, normTable({ w: 1, h: 99999 }).h], [600, 450, 50, 10000]);
  for (const no of [null, undefined, {}, 'x', { w: 0, h: 10 }, { w: 300 }, { w: NaN, h: 3 }, { w: Infinity, h: 3 }]) assert.equal(normTable(no), null);
});
test('it goes with its tab, in the file and in a link, and a bench without one says nothing of it', async () => {
  const E = await engine(), slim = (await import('../../src/state/slim.js')), T = { cx: 0, cy: 0, w: 625, h: 425 }, el = b => ({ type: 'source', id: 'S' + b, name: 'S' + b, x: 0, y: 0, angle: 0, wavelength: 633, bench: b });
  const save = () => JSON.parse(JSON.stringify(E.EL.serialize())), link = d => JSON.parse(JSON.stringify(slim.slimBench(d)));
  await openBench({ format: 'jekray', version: 1, elements: [el('b1')], table: T });
  let d = save(); assert.deepEqual(d.benches[0].table, T); assert.deepEqual(link(d).table, T); await openBench(link(d)); assert.deepEqual(save().benches[0].table, T);
  const key = slim.linkKey(d); d.benches[0].table = { ...T, w: 675 }; assert.notEqual(slim.linkKey(d), key, 'another size, another link');
  await openBench({ format: 'jekray', version: 1, benches: [{ id: 'b1', name: 'A' }, { id: 'b2', name: 'B', table: T }], tab: 'b1', elements: [el('b1'), el('b2')] });
  d = save(); assert.equal('table' in d.benches[0], false); assert.deepEqual(d.benches[1].table, T); await openBench(link(d)); assert.deepEqual(save().benches[1].table, T);
});
