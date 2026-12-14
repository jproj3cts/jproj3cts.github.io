import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOX_FLOOR_T, BOX_FORMAT, bxCopyRecords, bxFile, bxFileOk, bxHoles, bxMake, bxMembers, bxNorm, bxOuterPorts, bxOwner, bxPasteRecords, bxSetFloor, bxTurned } from '../../src/core/boxes.js';
import { BEAM_Z } from '../../src/core/constants.js';

/* Boxes (core/boxes.js): what a bench keeps of a box, its floor, the ports and holes its cover shows, copying, and the
   file a box saved by itself is. */
const doc = () => ({ elements: [
  { id: 'A', type: 'lens', x: 0, y: 0, angle: 0, bench: 'b1' }, { id: 'B', type: 'mirror', x: 20, y: 0, angle: 0, bench: 'b1', z: 50 },
  { id: 'C', type: 'fcomp', x: 40, y: 0, angle: 0, bench: 'b1' }, { id: 'D', type: 'fcomp', x: 60, y: 0, angle: 0, bench: 'b1' },
  { id: 'E', type: 'lens', x: 0, y: 0, angle: 0, bench: 'b2' }], suppressed: [], fibres: [{ a: ['C', 1], b: ['D', 0] }], boxes: [] });
const net = e => e.type === 'fcomp';

test('a box is made of parts not in one already, on one tab, covered, with its floor on the table', () => {
  const d = doc(), b = bxMake(d, ['A', 'B', 'E'], 'Front end');
  assert.deepEqual(b.members, ['A', 'B']);
  assert.deepEqual([b.name, b.collapsed, b.angle, b.floor], ['Front end', true, 0, 0]);
  assert.equal(bxOwner(d, 'A'), b);
  assert.equal(bxOwner(d, d.elements[2]), null);
  assert.throws(() => bxMake(d, ['A', 'B'], 'Again'), /not in a box already/);
  assert.deepEqual(bxMake(d, ['B', 'C'], 'Next').members, ['C']);
});
test('what a bench keeps: missing parts dropped, a part in one box only, a box left empty gone, values clamped', () => {
  const d = doc();
  const kept = bxNorm([{ id: 'x', name: 'One', members: ['A', 'gone', 'A', 'C'], angle: 540, floor: -5, collapsed: false },
    { name: 'Two', members: ['C', 'D'], floor: 5000 }, { name: 'Three', members: ['A'] }, { members: 'no' }, null,
    { name: 'Tabs', members: ['B', 'E'] }], d);
  assert.deepEqual(kept.map(b => b.members), [['A', 'C'], ['D'], ['B']]);
  assert.deepEqual([kept[0].id, kept[0].angle, kept[0].floor, kept[0].collapsed], ['x', -180, 0, false]);
  assert.deepEqual([kept[1].floor, kept[1].collapsed], [1000, true]);
  assert.match(kept[1].id, /^bx-/);
  assert.deepEqual(bxNorm(undefined, d), []);
  // where it came from is kept, for its members only
  const src = bxNorm([{ members: ['A', 'B'], src: { id: 'bench_1', v: 3, name: 'Saved', map: { A: 'a0', B: 'b0', Z: 'z0' } } }, { members: ['C'], src: { id: 'bad id!' } }], d);
  assert.deepEqual(src[0].src, { id: 'bench_1', v: 3, name: 'Saved', map: { A: 'a0', B: 'b0' } });
  assert.equal(src[1].src, undefined);
});
test('the floor: free-space parts rise and fall with it, network parts stand on it', () => {
  const d = doc(), b = bxMake(d, ['A', 'B', 'C'], 'Raised');
  assert.equal(BOX_FLOOR_T, 12.7);
  assert.equal(bxSetFloor(d, b, 40, net), 40);
  assert.deepEqual(d.elements.slice(0, 3).map(e => e.z), [BEAM_Z + 40, 90, undefined]);
  assert.equal(bxSetFloor(d, b, 25, net), -15);
  assert.deepEqual([b.floor, d.elements[0].z, d.elements[1].z], [25, BEAM_Z + 25, 75]);
  assert.equal(bxSetFloor(d, b, 25, net), 0);
  bxSetFloor(d, b, 99999, net); assert.equal(b.floor, 1000);
  bxSetFloor(d, b, 0, net); assert.deepEqual([d.elements[0].z, d.elements[1].z], [BEAM_Z, 50]);
});
test('a covered box shows the ports no fibre inside it uses', () => {
  const d = doc(), b = bxMake(d, ['C', 'D'], 'Net'), ports = () => [{}, {}];
  assert.deepEqual(bxOuterPorts(d, b, ports).map(p => p.element.id + p.port), ['C0', 'D1']);
  d.fibres.push({ a: ['D', 1], b: ['A', 0] });                   // to a part outside: still an outer port
  assert.equal(bxOuterPorts(d, b, ports).length, 2);
});
test('copied whole, a box goes with its parts; pasted, it is a box of the copies', () => {
  const d = doc(), b = bxMake(d, ['A', 'B'], 'Pair'); b.floor = 10; bxTurned(b, 200);
  assert.equal(b.angle, -160);
  assert.deepEqual(bxCopyRecords(d, ['A']), []);
  const recs = bxCopyRecords(d, ['A', 'B', 'C']);
  assert.equal(recs.length, 1);
  d.elements.push({ id: 'A2', bench: 'b1' }, { id: 'B2', bench: 'b1' });
  bxPasteRecords(d, recs, new Map([['A', 'A2'], ['B', 'B2']]));
  assert.deepEqual(d.boxes.map(x => x.members), [['A', 'B'], ['A2', 'B2']]);
  assert.notEqual(d.boxes[1].id, b.id);
  assert.deepEqual([d.boxes[1].floor, d.boxes[1].angle], [10, -160]);
  bxPasteRecords(d, recs, new Map([['A', 'A3']]));               // not every part pasted: no box
  assert.equal(d.boxes.length, 2);
});
test('the holes in a cover: where rays cross its walls, crossings close together one hole', () => {
  const f = { x0: -10, x1: 10, y0: -10, y1: 10 };
  const holes = bxHoles(f, [[[-50, 0, 75], [0, 0, 75], [0, 50, 75]], [[-50, 1, 76], [0, 1, 76], [0.5, 50, 76]], [[-50, 30, 75], [50, 30, 75]], [[-5, 0, 75], [5, 0, 75]]]);
  assert.deepEqual(holes.map(q => q.side), [0, 3]);
  assert.ok(Math.abs(holes[0].at - 0.5) < 1e-9 && Math.abs(holes[0].z - 75.5) < 1e-9 && Math.abs(holes[0].r - 3.5) < 1e-9);
  assert.ok(holes[1].at > 0 && holes[1].at < 0.1);
  // two beams well apart on one wall: two holes; a ray that only touches a wall's line outside the box: none
  assert.equal(bxHoles(f, [[[-50, -6, 75], [0, -6, 75]], [[-50, 6, 75], [0, 6, 75]]]).length, 2);
  assert.deepEqual(bxHoles(f, [[[-50, 30, 75], [50, 30, 75]], [[NaN, 0, 0], [0, 0, 0]]]), []);
});
test('a box saved by itself: its parts and what joins them, its record without where it came from', () => {
  const d = doc(), b = bxMake(d, ['C', 'D'], 'Net'); b.src = { id: 'old', v: 2, name: 'Net', map: {} };
  const clip = { format: 'jekray-clip', elements: [d.elements[2], d.elements[3]], fibres: d.fibres, boxes: [b] };
  const file = bxFile(clip, b);
  assert.equal(file.format, BOX_FORMAT);
  assert.deepEqual([file.name, file.elements.length, file.fibres.length, file.boxes.length], ['Net', 2, 1, 1]);
  assert.deepEqual(file.boxes[0].members, ['C', 'D']);
  assert.ok(!('src' in file.boxes[0]));
  assert.notEqual(file.elements[0], d.elements[2]);
  assert.ok(bxFileOk(JSON.parse(JSON.stringify(file))));
  for (const bad of [null, {}, { ...file, format: 'jekray' }, { ...file, elements: [] }, { ...file, boxes: [] }, { ...file, boxes: [b, b] }]) assert.ok(!bxFileOk(bad));
  assert.deepEqual(bxMembers(d, b).map(e => e.id), ['C', 'D']);
});
