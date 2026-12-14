import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOX_FLOOR_T, BOX_FORMAT, BOX_RIM, bxCopyRecords, bxDue, bxFile, bxFileOk, bxHoles, bxLightKey, bxMake, bxMembers, bxNorm, bxOuterPorts, bxOwner, bxPasteRecords, bxSetFloor, bxTurned, bxWallMargin, bxWallOpen, bxWallParts, setBxDue } from '../../src/core/boxes.js';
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
test('the holes in a cover: where the light crosses a wall or the lid, crossings that overlap one hole', () => {
  const f = { w: 20, d: 20, floor: 0, top: 90 };
  const holes = bxHoles(f, [[[-50, 0, 75], [0, 0, 75], [0, 50, 75]], [[-50, 1, 76], [0, 1, 76], [0.5, 50, 76]], [[-50, 30, 75], [50, 30, 75]], [[-5, 0, 75], [5, 0, 75]]]);
  assert.deepEqual(holes.map(q => q.side), [0, 3]);
  assert.deepEqual([holes[0].at, holes[0].z], [0.5, 75.5]);
  assert.ok(Math.abs(holes[0].r - (Math.hypot(1, 1) / 2 + BOX_RIM)) < 1e-3);
  assert.ok(holes[1].at > 0 && holes[1].at < 0.1);
  // two beams well apart on one wall: two holes; light past the box, over it, or not a number: none
  assert.equal(bxHoles(f, [[[-50, -8, 75], [0, -8, 75]], [[-50, 8, 75], [0, 8, 75]]]).length, 2);
  assert.deepEqual(bxHoles(f, [[[-50, 30, 75], [50, 30, 75]], [[-50, 0, 95], [50, 0, 95]], [[NaN, 0, 0], [0, 0, 0]]]), []);
  // a beam: its hole as wide as the light there (the reach the path carries), and a rim
  const beam = bxHoles(f, [[[-30, 2, 75, 1], [30, 2, 75, 4]]]);
  assert.deepEqual(beam.map(q => [q.side, q.at, q.z]), [[0, 2, 75], [1, 2, 75]]);
  assert.ok(Math.abs(beam[0].r - (2 + BOX_RIM)) < 1e-3 && Math.abs(beam[1].r - (3 + BOX_RIM)) < 1e-3);
  // up through the lid: a hole in it, where the light crosses its height
  assert.deepEqual(bxHoles(f, [[[2, -3, 50], [4, -1, 130]]]).map(q => [q.side, q.at, q.v, q.z]), [[4, 3, -2, 90]]);
});
test('a covered box is an enclosure the trace meets: four walls and a lid, each a stop with its holes as openings', () => {
  const d = doc(), b = bxMake(d, ['A', 'B'], 'Shut');
  assert.deepEqual(bxWallParts(d), []);                          // no walls yet: nothing to meet
  b.wall = { x: 10, y: 0, w: 40, d: 20, top: 90 }; b.holes = [{ side: 0, at: 4, z: 75, r: 5 }, { side: 3, at: -6, z: 60, r: 4 }, { side: 4, at: 2, v: 3, z: 90, r: 4 }];
  const parts = bxWallParts(d), [left, right, near, far, lid] = parts;
  assert.equal(parts.length, 5);
  assert.ok(parts.every(e => e.type === 'stop' && e.bench === 'b1' && e.box === b.id && e.shape === 'wall'));
  assert.deepEqual([left.x, left.y, left.angle, left.z, left.outer, left.wall.len], [-10, 0, 0, 45, 90, 20]);
  assert.deepEqual([right.x, far.y, far.angle, far.wall.len, lid.z, lid.tip, lid.outer, lid.wall.len], [30, 10, 90, 40, 90, 90, 40, 20]);
  assert.deepEqual(left.wall.holes, [[4, 30, 5]]);
  assert.deepEqual(far.wall.holes, [[6, 15, 4]]);                // (a wall's own axis runs against the box's width)
  assert.deepEqual([right.wall.holes, near.wall.holes, lid.wall.holes], [[], [], [[3, -2, 4]]]);
  // a wall takes the light on its plate and lets it through a hole or past its edge
  assert.ok(bxWallOpen(left, 4, 30) && bxWallOpen(left, 8, 30) && !bxWallOpen(left, 9.5, 30) && !bxWallOpen(left, 0, 0));
  assert.ok(bxWallOpen(left, 11, 0) && bxWallOpen(left, 0, 46) && !bxWallOpen(right, 4, 30));
  const m = bxWallMargin(left);
  assert.ok(Math.abs(m(4, 30) - 5) < 1e-12 && Math.abs(m(4, 33) - 2) < 1e-12 && m(0, 0) < 0 && Math.abs(m(12, 0) - 2) < 1e-12);
  // turned with its box, raised with its floor; uncovered, there is no enclosure
  b.angle = 90; b.floor = 20;
  const turned = bxWallParts(d)[0];
  assert.ok(Math.abs(turned.x - 10) < 1e-9 && Math.abs(turned.y + 20) < 1e-9 && turned.angle === 90 && turned.z === 55 && turned.outer === 70);
  const key = bxLightKey(d);
  b.holes[0].r = 6; assert.notEqual(bxLightKey(d), key);
  b.collapsed = false;
  assert.deepEqual(bxWallParts(d), []); assert.equal(bxLightKey(d), '[]');
});
test('the walls and holes are kept with the box; holes are due after a change by hand, or when a cover has none', () => {
  const d = doc();
  const kept = bxNorm([{ members: ['A'], wall: { x: 1, y: 2, w: 30, d: 20, top: 90, junk: 1 }, holes: [{ side: 1, at: 2, z: 75, r: 4, junk: 1 }, { side: 9, at: 0, z: 0, r: 1 }, { side: 4, at: 1, v: 2, z: 90, r: 3 }, { side: 0, at: 0, z: 0, r: -1 }] },
    { members: ['B'], wall: { x: 1, y: 2, w: 0, d: 20, top: 90 } }], d);
  assert.deepEqual(kept[0].wall, { x: 1, y: 2, w: 30, d: 20, top: 90 });
  assert.deepEqual(kept[0].holes, [{ side: 1, at: 2, z: 75, r: 4 }, { side: 4, at: 1, v: 2, z: 90, r: 3 }]);
  assert.ok(!('wall' in kept[1]) && !('holes' in kept[1]));
  d.boxes = kept;
  setBxDue(false); assert.equal(bxDue(d), false);
  setBxDue(true); assert.equal(bxDue(d), true);
  setBxDue(false); delete d.boxes[0].holes; assert.equal(bxDue(d), true);
  d.boxes[0].collapsed = false; assert.equal(bxDue(d), false);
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
