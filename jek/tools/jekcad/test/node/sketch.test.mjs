// The sketch solver and tools (core/sketch.js, core/sketch-tools.js), the numbers people type (core/units.js), and
// the document model (core/doc.js): pure, no kernel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addCons, addsNothing, dimDir, definedEnts, definedKnown, dragSketch, sketchGroups, solveDim, solveSketch, solveNear, dimMeasure, sketchId, normCons, normDims, curvePts, splineEnd } from '../../src/core/sketch.js';
import * as SK from '../../src/core/sketch.js';
import { rectEnts, regionsOf, defaultRegionPts, trimEnt, filletCorner, offsetEnts, mirrorEnts, slotEnts, polygonEnts, arc3, tangentArc, entCross, carryPt, carryRegions, alignedRectEnts, centreArc, chamferCorner, dropEnts, extendEnt, splitEnt, linearPattern, circularPattern, transformEnts, dxfEnts, normEnts, distToEnt } from '../../src/core/sketch-tools.js';
import { evalExpr, evalVars, typedExpr } from '../../src/core/units.js';
import { normDoc, newDoc, newFeature, prepareDoc, canMove, CAD_FORMAT } from '../../src/core/doc.js';

const near = (a, b, t = 1e-6) => assert.ok(Math.abs(a - b) <= t, a + ' is not ' + b);
const dimRect = () => {
  const r = rectEnts([1, 1], [9, 6]), [l0, l1] = r.ents;
  r.cons.push({ id: 'o', t: 'coincident', r: [{ e: l0.id, k: 'a' }, { e: 'origin' }] });
  const dims = [{ id: 'd1', t: 'len', r: [{ e: l0.id }], v: 40 }, { id: 'd2', t: 'len', r: [{ e: l1.id }], v: 20 }];
  return { ents: r.ents, cons: r.cons, dims };
};

test('a rectangle, pinned at the origin and dimensioned, solves to 40 × 20 and is fully defined', () => {
  const s = dimRect();
  assert.ok(!definedEnts(s.ents, s.cons, []).size, 'undimensioned: free');
  const r = solveSketch(s.ents, s.cons, s.dims);
  assert.ok(r.ok, 'solved, err ' + r.err);
  near(s.ents[0].b[0], 40); near(s.ents[1].b[1], 20); near(s.ents[2].b[0], 0);
  assert.equal(definedEnts(s.ents, s.cons, s.dims).size, 4, 'every side defined');
  // a dimension changed: the rectangle follows
  s.dims[0].v = 55; solveSketch(s.ents, s.cons, s.dims);
  near(dimMeasure(s.ents, { t: 'len', r: [{ e: s.ents[2].id }] }), 55);
});

test('drag-solve: a corner dragged moves an under-defined rectangle, its constraints kept', () => {
  const r = rectEnts([0, 0], [10, 5]);
  const extra = [{ r: { e: r.ents[1].id, k: 'b' }, to: [14, 8] }];
  solveSketch(r.ents, r.cons, [], extra);
  near(r.ents[1].b[0], 14, 1e-5); near(r.ents[1].b[1], 8, 1e-5);
  near(r.ents[0].a[1], r.ents[0].b[1]); near(r.ents[1].a[0], r.ents[1].b[0]);
});

test('constraints: tangent, perpendicular, equal, concentric, symmetric and midpoint hold once solved', () => {
  const ents = [{ id: 'l1', t: 'line', a: [0, 0], b: [10, 1] }, { id: 'l2', t: 'line', a: [10, 1], b: [11, 8] }, { id: 'c1', t: 'circle', c: [5, 6], r: 2 }, { id: 'c2', t: 'circle', c: [5.5, 6.2], r: 3 }, { id: 'p', t: 'point', c: [4, 4] }, { id: 'q', t: 'point', c: [7, 3] }];
  const cons = [{ id: 'a', t: 'perpendicular', r: [{ e: 'l1' }, { e: 'l2' }] }, { id: 'b', t: 'tangent', r: [{ e: 'l1' }, { e: 'c1' }] }, { id: 'c', t: 'concentric', r: [{ e: 'c1' }, { e: 'c2' }] },
    { id: 'd', t: 'symmetric', r: [{ e: 'p', k: 'c' }, { e: 'q', k: 'c' }, { e: 'l2' }] }, { id: 'e', t: 'horizontal', r: [{ e: 'l1' }] }, { id: 'f', t: 'equal', r: [{ e: 'l1' }, { e: 'l2' }] }];
  const r = solveSketch(ents, cons, []);
  assert.ok(r.ok, 'err ' + r.err);
  const [l1, l2, c1, c2] = ents;
  near((l1.b[0] - l1.a[0]) * (l2.b[0] - l2.a[0]) + (l1.b[1] - l1.a[1]) * (l2.b[1] - l2.a[1]), 0, 1e-6);
  near(Math.abs(c1.c[1] - l1.a[1]), c1.r, 1e-6);
  near(c1.c[0], c2.c[0]); near(Math.hypot(l1.b[0] - l1.a[0], l1.b[1] - l1.a[1]), Math.hypot(l2.b[0] - l2.a[0], l2.b[1] - l2.a[1]));
});

test('regions: a ring is one region and its hole another; the default takes the ring alone', () => {
  const r = rectEnts([0, 0], [40, 20]);
  const ents = r.ents.concat([{ id: 'c', t: 'circle', c: [20, 10], r: 3 }]);
  const R = regionsOf(ents);
  assert.equal(R.length, 2);
  const pts = defaultRegionPts(ents);
  assert.equal(pts.length, 1);
  near(R.find(x => x.holes.length).area, 800 - Math.PI * 9, 0.05);
  // construction shapes make no region
  assert.equal(regionsOf(ents.map(e => Object.assign({}, e, { k: true }))).length, 0);
});

test('trim, fillet, offset and mirror', () => {
  // two crossing lines: trimming one end of the first leaves the part past the crossing
  const sk = { ents: [{ id: 'a', t: 'line', a: [0, 0], b: [10, 0] }, { id: 'b', t: 'line', a: [5, -5], b: [5, 5] }], cons: [], dims: [] };
  assert.ok(trimEnt(sk, 'a', [8, 0]));
  const a = sk.ents.find(e => e.id === 'a');
  near(a.b[0], 5); near(a.a[0], 0);
  // a circle cut by a line becomes an arc
  const sk2 = { ents: [{ id: 'c', t: 'circle', c: [0, 0], r: 5 }, { id: 'l', t: 'line', a: [-10, 3], b: [10, 3] }], cons: [], dims: [] };
  trimEnt(sk2, 'c', [0, 5]);
  assert.equal(sk2.ents.find(e => e.id === 'c').t, 'arc');
  // a corner rounded: the lines shortened by r, the arc tangent, its radius dimensioned
  const r = rectEnts([0, 0], [20, 10]);
  const sk3 = { ents: r.ents, cons: r.cons, dims: [] };
  const arc = filletCorner(sk3, [20, 10], 2);
  assert.ok(arc);
  near(arc.r, 2); near(arc.c[0], 18); near(arc.c[1], 8);
  assert.ok(solveSketch(sk3.ents, sk3.cons, sk3.dims).ok);
  assert.equal(regionsOf(sk3.ents).length, 1);
  near(regionsOf(sk3.ents)[0].area, 200 - (4 - Math.PI), 0.02);
  // offset a rectangle's sides out by 1 (a closed outline goes outwards for a distance above 0, as a circle does):
  // the copies meet at the corners
  const r2 = rectEnts([0, 0], [10, 10]);
  const sk4 = { ents: r2.ents, cons: r2.cons, dims: [] };
  offsetEnts(sk4, r2.ents.map(e => e.id), 1);
  const R = regionsOf(sk4.ents);
  assert.ok(R.some(x => Math.abs(Math.abs(x.area) - 144 + 100) < 1e-6) || R.some(x => Math.abs(x.area - 44) < 1e-6), JSON.stringify(R.map(x => x.area)));
  // mirror a circle in a vertical line
  const sk5 = { ents: [{ id: 'm', t: 'line', a: [0, -5], b: [0, 5], k: true }, { id: 'k', t: 'circle', c: [3, 1], r: 1 }], cons: [], dims: [] };
  const [mc] = mirrorEnts(sk5, ['k'], 'm');
  near(mc.c[0], -3); near(mc.c[1], 1);
  assert.ok(solveSketch(sk5.ents, sk5.cons, []).ok);
});

/* offset: a closed outline outwards for a distance above 0 whichever way its lines were drawn, a slot's arcs with its
   lines, each copy meeting the next; the distance held, one dimension moving every copy, and the copies following
   their shapes */
test('offset goes one way round an outline, joins lines and arcs, and keeps its distance', () => {
  const box = es => { const xs = [], ys = []; for (const e of es) { if (e.t === 'line') { xs.push(e.a[0], e.b[0]); ys.push(e.a[1], e.b[1]); } else { xs.push(e.c[0] - e.r, e.c[0] + e.r); ys.push(e.c[1] - e.r, e.c[1] + e.r); } } return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  const same = (a, b) => a.forEach((v, i) => near(v, b[i], 1e-6));
  // a rectangle with one side drawn the other way: out by 2 all round, in by 2 for −2
  for (const [d, want] of [[2, [-2, -2, 12, 12]], [-2, [2, 2, 8, 8]]]) {
    const R = rectEnts([0, 0], [10, 10]), L = R.ents[1];
    [L.a, L.b] = [L.b, L.a];
    const cons = R.cons.map(c => ({ ...c, r: c.r.map(r => (r.e === L.id && (r.k === 'a' || r.k === 'b') ? { e: L.id, k: r.k === 'a' ? 'b' : 'a' } : r)) })), sk = { ents: R.ents, cons, dims: [] };
    const made = offsetEnts(sk, R.ents.map(e => e.id), d);
    assert.ok(solveSketch(sk.ents, sk.cons, sk.dims).ok); same(box(made), want);
    assert.equal(regionsOf(made).length, 1, 'the copies close');
  }
  // a slot's outline (its lines and arcs, not its centre line): out by 1, the arcs' copies joined to the lines'
  const Sl = slotEnts([0, 0], [20, 0], 3), out = Sl.ents.filter(e => !e.k), sk = { ents: Sl.ents, cons: Sl.cons, dims: [] };
  const made = offsetEnts(sk, out.map(e => e.id), 1);
  assert.ok(solveSketch(sk.ents, sk.cons, sk.dims).ok); same(box(made), [-4, -4, 24, 4]);
  assert.equal(regionsOf(made).length, 1, 'a closed slot');
  near(Math.abs(regionsOf(made)[0].area), 20 * 8 + Math.PI * 16, 0.05);
  // a corner (two lines, drawn either way round): pushed out by 1 for 1, pulled in for −1
  for (const [d, rev, want] of [[1, false, [0, -1, 11, 10]], [1, true, [0, -1, 11, 10]], [-1, false, [0, 1, 9, 10]]]) {
    const L1 = { id: 'l1', t: 'line', a: [0, 0], b: [10, 0] }, L2 = { id: 'l2', t: 'line', a: [10, 0], b: [10, 10] };
    if (rev) { [L1.a, L1.b] = [L1.b, L1.a]; [L2.a, L2.b] = [L2.b, L2.a]; }
    const c = { ents: [L1, L2], cons: [], dims: [] }, m = offsetEnts(c, ['l1', 'l2'], d);
    assert.ok(solveSketch(c.ents, c.cons, c.dims).ok); same(box(m), want);
  }
  // a circle grows or shrinks
  for (const [d, r] of [[2, 7], [-2, 3]]) { const c = { ents: [{ id: 'c', t: 'circle', c: [0, 0], r: 5 }], cons: [], dims: [] }; near(offsetEnts(c, ['c'], d)[0].r, r); }
  // the distance held: the rectangle made 20 wide, its copy follows 2 outside; the offset's dimension made 3, all move
  const R = rectEnts([0, 0], [10, 10]), s2 = { ents: R.ents, cons: R.cons.concat({ id: 'fx', t: 'fix', r: [{ e: R.ents[0].id, k: 'a' }], at: [0, 0] }), dims: [{ id: 'w', t: 'len', r: [{ e: R.ents[0].id }], v: 10 }, { id: 'h', t: 'len', r: [{ e: R.ents[1].id }], v: 10 }] };
  const m2 = offsetEnts(s2, R.ents.map(e => e.id), 2), od = s2.dims.find(x => x.t === 'pl');
  assert.ok(od && od.v === 2, 'one dimension for the offset');
  s2.dims.find(x => x.id === 'w').v = 20; od.v = 3;
  assert.ok(solveSketch(s2.ents, s2.cons, s2.dims).ok); same(box(m2), [-3, -3, 23, 13]);
});

test('the drawing tools’ shapes: slot, polygon, three-point and tangent arcs', () => {
  const s = slotEnts([0, 0], [20, 0], 3);
  assert.ok(solveSketch(s.ents, s.cons, []).ok);
  near(regionsOf(s.ents)[0].area, 20 * 6 + Math.PI * 9, 0.05);
  const p = polygonEnts([0, 0], [10, 0], 6);
  assert.ok(solveSketch(p.ents, p.cons, []).ok);
  near(regionsOf(p.ents)[0].area, 3 * Math.sqrt(3) / 2 * 100, 0.05);
  const a = arc3([10, 0], [-10, 0], [0, 10]);
  near(a.r, 10); near(a.c[0], 0); near(a.c[1], 0);
  const t = tangentArc([0, 0], [1, 0], [10, 10]);
  near(t.r, 10); near(t.c[1], 10);
  assert.equal(entCross({ t: 'circle', c: [0, 0], r: 5 }, { t: 'line', a: [-9, 0], b: [9, 0] }).length, 2);
});

test('numbers with units and expressions; the Variables table', () => {
  near(evalExpr('12', {}, 'len'), 12);
  near(evalExpr('0.5 in', {}, 'len'), 12.7);
  near(evalExpr('2 cm + 3 mm', {}, 'len'), 23);
  near(evalExpr('(1 + 2) * 3 ^ 2', {}, 'num'), 27);
  near(evalExpr('#w / 2 + 1', { w: 10 }, 'len'), 6);
  near(evalExpr('1 rad', {}, 'ang'), 180 / Math.PI);
  near(evalExpr('sqrt(2) * cos(60)', {}, 'num'), Math.SQRT2 / 2);
  assert.throws(() => evalExpr('#nope', {}, 'len'), /no variable/);
  assert.throws(() => evalExpr('3 +', {}, 'len'), /unfinished/);
  const v = evalVars([{ name: 'a', expr: '10 mm' }, { name: 'b', expr: '#a * 2' }, { name: 'c', expr: '#z' }]);
  near(v.values.b, 20); assert.ok(v.errors.c);
});

test('the document: defaults for what an old file lacks, prepared dimensions, reordering rules', () => {
  const d = normDoc({ features: [{ type: 'sketch', ents: [{ t: 'line', a: [0, 0], b: [5, 0] }, { t: 'bogus' }] }, { type: 'extrude', depth: 7 }, { type: 'nonsense' }] });
  assert.equal(d.format, CAD_FORMAT);
  assert.equal(d.features.length, 2);
  assert.equal(d.features[0].ents.length, 1);
  assert.equal(d.features[1].op, 'new'); assert.equal(d.features[1].depth, '7'); assert.equal(d.features[1].end, 'blind');
  assert.equal(d.rollback, null);
  // a dimension's expression, from a variable, solved into the sketch
  const doc = newDoc(), r = rectEnts([0, 0], [5, 5]);
  const sk = newFeature(doc, 'sketch', { ents: r.ents, cons: r.cons, dims: [{ id: sketchId('d'), t: 'len', r: [{ e: r.ents[0].id }], v: 5, x: '#len * 3' }] });
  doc.variables.push({ name: 'len', expr: '4', kind: 'len' });
  doc.features.push(sk);
  prepareDoc(doc);
  near(Math.hypot(sk.ents[0].b[0] - sk.ents[0].a[0], sk.ents[0].b[1] - sk.ents[0].a[1]), 12, 1e-6);
  // an extrude cannot move above its sketch
  doc.features.push(newFeature(doc, 'extrude', { sketch: sk.id }));
  assert.equal(canMove(doc, 1, 0), false);
  assert.equal(canMove(doc, 0, 1), false);
});

test('a region’s point is carried with its shapes: beside the line or circle it was nearest to', () => {
  const was = [{ id: 'c1', t: 'circle', c: [30, 15], r: 3 }, { id: 'l1', t: 'line', a: [0, 0], b: [40, 0] }, { id: 'l2', t: 'line', a: [40, 0], b: [40, 20] }, { id: 'l3', t: 'line', a: [40, 20], b: [0, 20] }, { id: 'l4', t: 'line', a: [0, 20], b: [0, 0] }];
  const now = JSON.parse(JSON.stringify(was));
  now[0].c = [50, 15]; now[1].b = [60, 0]; now[2].a = [60, 0]; now[2].b = [60, 20]; now[3].a = [60, 20];
  // the hole's own point goes with the hole; a point in the plate keeps its place along and off its nearest line
  const h = carryPt(was, now, [30, 15]);
  near(h[0], 50, 1e-9); near(h[1], 15, 1e-9);
  const q = carryPt(was, now, [20, 2]);
  near(q[0], 30, 1e-9); near(q[1], 2, 1e-9);
  // and a feature's chosen regions with them
  const doc = { features: [{ id: 'sk', type: 'sketch', ents: was }, { id: 'ex', type: 'extrude', sketch: 'sk', regions: [[30, 15]] }] };
  carryRegions(doc, 'sk', was, now);
  near(doc.features[1].regions[0][0], 50, 1e-6);
});

test('an angle dimension with rev measures inside the corner two chained lines make', () => {
  // a base to the right, then a side back up to the left: the lines' directions are 148° apart, the corner 32°
  const ents = [{ id: 'l1', t: 'line', a: [0, 0], b: [40, 0] }, { id: 'l2', t: 'line', a: [40, 0], b: [0, 25] }];
  near(Math.abs(dimMeasure(ents, { t: 'ang', r: [{ e: 'l1' }, { e: 'l2' }] })), 147.9946, 1e-3);
  const d = { id: 'd', t: 'ang', r: [{ e: 'l1' }, { e: 'l2' }], rev: true };
  const m = dimMeasure(ents, d);
  near(Math.abs(m), 32.0054, 1e-3);
  d.s = m < 0 ? -1 : 1; d.v = 30;
  const cons = [{ id: 'c1', t: 'coincident', r: [{ e: 'l1', k: 'a' }, { e: 'origin' }] }, { id: 'c2', t: 'horizontal', r: [{ e: 'l1' }] }, { id: 'c3', t: 'coincident', r: [{ e: 'l1', k: 'b' }, { e: 'l2', k: 'a' }] }];
  const r = solveSketch(ents, cons, [d, { id: 'd2', t: 'len', r: [{ e: 'l1' }], v: 40 }], null, { iters: 100 });
  assert.ok(r.ok);
  near(Math.atan2(ents[1].b[1] - ents[1].a[1], ents[1].a[0] - ents[1].b[0]) * 180 / Math.PI, 30, 1e-4);
  assert.equal(normDims([d], ents)[0].rev, true);
});

test('a dimension typed moves the shape it measures, and a loose shape it touches stays where it is', () => {
  // a loose rectangle (nothing holds it to the origin), and a line from its corner; the line's length set to 30
  const r = rectEnts([-30, 13], [30, 27]), line = { id: 'ln', t: 'line', a: [-30, 13], b: [10, -10] };
  const ents = [...r.ents, line], cons = [...r.cons, { id: 'cj', t: 'coincident', r: [{ e: 'ln', k: 'a' }, { e: r.ents[0].id, k: 'a' }] }];
  const before = JSON.stringify(r.ents.map(e => [e.a, e.b]));
  const out = solveNear(ents, cons, [{ id: 'd', t: 'len', r: [{ e: 'ln' }], v: 30 }], ['ln'], { iters: 100 });
  assert.ok(out.ok);
  near(Math.hypot(line.b[0] - line.a[0], line.b[1] - line.a[1]), 30, 1e-6);
  const after = r.ents.map(e => [e.a, e.b]).flat(2), was = JSON.parse(before).flat(2);
  assert.ok(Math.max(...after.map((v, i) => Math.abs(v - was[i]))) < 1e-6, 'the rectangle has not moved');
  near(line.a[0], -30, 1e-6); near(line.a[1], 13, 1e-6);
});

test('more sketch shapes: an aligned rectangle, a centre-point arc, a circumscribed polygon, an ellipse and splines', () => {
  const r = alignedRectEnts([0, 0], [10, 10], [0, 10]);
  near(regionsOf(r.ents)[0].area, 100, 1e-6);
  assert.deepEqual(r.cons.slice(-3).map(c => c.t), ['perpendicular', 'parallel', 'parallel']);
  const a = centreArc([0, 0], [10, 0], [0, 7]), b = centreArc([0, 0], [10, 0], [0, 7], true);
  near(a.r, 10); near(a.a0, 0); near(a.a1, 90); near(b.a0, 90); near(b.a1, 0);
  // a hexagon by the middle of a side: the circle through that point touches every side
  const pg = polygonEnts([0, 0], [8, 0], 6, true), circ = pg.ents[6];
  near(circ.r, 8 / Math.cos(Math.PI / 6), 1e-9);
  near((pg.ents[5].a[0] + pg.ents[5].b[0]) / 2, 8, 1e-9);
  // an ellipse: its area, its points, and its size set by a dimension to the end of a half-width
  const el = { id: 'e', t: 'ellipse', c: [0, 0], rx: 10, ry: 5, rot: 30 };
  near(regionsOf([el])[0].area, Math.PI * 50, 0.1);
  const out = solveSketch([el], [{ id: 'c1', t: 'coincident', r: [{ e: 'e', k: 'c' }, { e: 'origin' }] }, { id: 'c2', t: 'horizontal', r: [{ e: 'e', k: 'c' }, { e: 'e', k: 'pa' }] }], [{ id: 'd1', t: 'dist', r: [{ e: 'e', k: 'c' }, { e: 'e', k: 'pa' }], v: 14 }], null, { iters: 100 });
  assert.ok(out.ok); near(el.rx, 14, 1e-6); near(Math.sin(el.rot * Math.PI / 180), 0, 1e-6);
  // a spline through its points; a Bézier curve from its first to its last; kept by normEnts, dropped when too short
  const sp = { id: 's', t: 'spline', pts: [[0, 0], [5, 6], [12, 7], [20, 0]] }, P = curvePts(sp, 3);
  for (const q of sp.pts) assert.ok(distToEnt(sp, q) < 1e-9, 'the spline goes through its points');
  near(P[0][0], 0); near(P[P.length - 1][0], 20);
  const bz = { id: 'b', t: 'spline', cv: true, pts: [[0, 0], [5, 12], [15, 12], [20, 0]] };
  near(regionsOf([bz, { id: 'l', t: 'line', a: [20, 0], b: [0, 0] }])[0].area, 126, 0.05);      // a cubic's area: 3/20 of the control polygon's cross products
  assert.equal(normEnts([el, sp, bz, { id: 'x', t: 'spline', pts: [[0, 0]] }]).length, 3);
});

test('sketch edits: chamfer, extend, split, patterns, transform; a line normal to a circle; a DXF read', () => {
  const sk = { ents: rectEnts([0, 0], [20, 10]).ents, cons: rectEnts([0, 0], [20, 10]).cons.slice(0, 0), dims: [] };
  assert.ok(chamferCorner(sk, [20, 10], 3));
  near(regionsOf(sk.ents)[0].area, 200 - 4.5, 1e-6);
  const s2 = { ents: [{ id: 'a', t: 'line', a: [0, 0], b: [5, 0] }, { id: 'b', t: 'line', a: [10, -5], b: [10, 5] }, { id: 'c', t: 'arc', c: [0, 20], r: 5, a0: 0, a1: 180 }], cons: [], dims: [] };
  assert.ok(extendEnt(s2, 'a', [5, 0])); near(s2.ents[0].b[0], 10); assert.equal(s2.cons[0].t, 'oncurve');
  assert.ok(splitEnt(s2, 'b', [10, 1])); assert.ok(splitEnt(s2, 'c', [0, 25]));
  assert.equal(s2.ents.length, 5); near(s2.ents[2].a1, 90, 1e-9); near(s2.ents[4].a0, 90, 1e-9);
  assert.equal(extendEnt(s2, 'c', [5, 20]), false);
  const s3 = { ents: [{ id: 'c', t: 'circle', c: [10, 0], r: 2 }], cons: [], dims: [{ id: 'd', t: 'dia', r: [{ e: 'c' }], v: 4, x: '4' }] };
  assert.equal(circularPattern(s3, ['c'], [0, 0], 6, 360).length, 5);
  near(s3.ents[3].c[0], -10, 1e-9); assert.equal(s3.dims.length, 6, 'each copy keeps the diameter');
  assert.equal(linearPattern(s3, ['c'], [0, 30], 3).length, 2); near(s3.ents[7].c[1], 60, 1e-9);
  transformEnts(s3, ['c'], { dx: 1, rot: 90, scale: 2, about: [0, 0] });
  near(s3.ents[0].c[0], 1, 1e-9); near(s3.ents[0].c[1], 20, 1e-9); near(s3.ents[0].r, 4); assert.equal(s3.dims.some(d => d.r[0].e === 'c'), false, 'sized: its old diameter is let go');
  // normal: the line turned to point at the circle's centre
  const ln = { id: 'l', t: 'line', a: [0, 12], b: [6, 9] }, ci = { id: 'k', t: 'circle', c: [10, 0], r: 6 };
  const r = solveSketch([ln, ci], [{ id: 'n', t: 'normal', r: [{ e: 'l' }, { e: 'k' }] }], [], null, { iters: 100 });
  assert.ok(r.ok);
  near(((ci.c[0] - ln.a[0]) * (ln.b[1] - ln.a[1]) - (ci.c[1] - ln.a[1]) * (ln.b[0] - ln.a[0])), 0, 1e-6);
  // a DXF: a line, a circle, and a closed polyline of two bulges that is a circle of radius 5
  const dxf = ['0', 'SECTION', '2', 'ENTITIES', '0', 'LINE', '10', '0', '20', '0', '11', '10', '21', '0', '0', 'CIRCLE', '10', '5', '20', '5', '40', '2', '0', 'LWPOLYLINE', '90', '2', '70', '1', '10', '0', '20', '0', '42', '1', '10', '10', '20', '0', '42', '1', '0', 'ENDSEC', '0', 'EOF'].join('\r\n');
  const d = dxfEnts(dxf);
  assert.equal(d.map(e => e.t).join(), 'line,circle,arc,arc');
  near(regionsOf(d.slice(2))[0].area, Math.PI * 25, 0.05);
});

test('constraints on curves: a point held on an ellipse and on a spline, a line touching an ellipse, a spline’s end leaving along a line and bending as an arc does; a conic', () => {
  const fix = (e, k, at) => ({ id: sketchId('c'), t: 'fix', r: [{ e, k }], at });
  // a point on an ellipse (20 × 10 about the origin)
  let ents = [{ id: 'e', t: 'ellipse', c: [0, 0], rx: 20, ry: 10, rot: 0 }, { id: 'p', t: 'point', c: [15, 9] }];
  let cons = [fix('e', 'c', [0, 0]), fix('e', 'pa', [20, 0]), fix('e', 'pb', [0, 10]), { id: 'c1', t: 'oncurve', r: [{ e: 'p', k: 'c' }, { e: 'e' }] }];
  let r = solveSketch(ents, cons, []);
  assert.ok(r.ok, 'on an ellipse'); let p = ents[1].c;
  assert.ok(Math.abs((p[0] / 20) ** 2 + (p[1] / 10) ** 2 - 1) < 1e-6, 'on the ellipse: ' + p);
  // a horizontal line touching it: at y = ±10
  ents = [{ id: 'e', t: 'ellipse', c: [0, 0], rx: 20, ry: 10, rot: 0 }, { id: 'l', t: 'line', a: [-5, 12.5], b: [8, 12.5] }];
  cons = [fix('e', 'c', [0, 0]), fix('e', 'pa', [20, 0]), fix('e', 'pb', [0, 10]), { id: 'h', t: 'horizontal', r: [{ e: 'l' }] }, { id: 't', t: 'tangent', r: [{ e: 'l' }, { e: 'e' }] }];
  r = solveSketch(ents, cons, []);
  assert.ok(r.ok && Math.abs(ents[1].a[1] - 10) < 1e-6 && Math.abs(ents[1].b[1] - 10) < 1e-6, 'touching: ' + JSON.stringify(ents[1]));
  // a point on a spline
  const sp = () => ({ id: 's', t: 'spline', pts: [[0, 0], [10, 8], [20, 3], [30, 10]] });
  ents = [sp(), { id: 'p', t: 'point', c: [14, 9] }];
  cons = [0, 1, 2, 3].map(i => fix('s', 'q' + i, ents[0].pts[i].slice())).concat({ id: 'c1', t: 'oncurve', r: [{ e: 'p', k: 'c' }, { e: 's' }] });
  r = solveSketch(ents, cons, []);
  const dmin = Math.min(...curvePts(ents[0], 1).map(q => Math.hypot(q[0] - ents[1].c[0], q[1] - ents[1].c[1])));
  assert.ok(r.ok && dmin < 0.05, 'on the spline: ' + dmin);
  // a spline's first end leaving along a line that ends there
  ents = [sp(), { id: 'l', t: 'line', a: [-10, -10], b: [0, 0] }];
  cons = [fix('l', 'a', [-10, -10]), fix('l', 'b', [0, 0]), fix('s', 'q0', [0, 0]), fix('s', 'q3', [30, 10]), { id: 't', t: 'tangent', r: [{ e: 's', k: 'q0' }, { e: 'l' }] }];
  r = solveSketch(ents, cons, []);
  let A = splineEnd(ents[0], true);
  assert.ok(r.ok && Math.abs(A.t[0] - A.t[1]) < 1e-6, 'leaves at 45°: ' + A.t);
  // a Bézier curve's last end running into an arc of radius 10: leaving the same way, bending the same
  ents = [{ id: 'b', t: 'spline', cv: true, pts: [[-30, 5], [-20, 12], [-8, 14], [0, 10]] }, { id: 'a', t: 'arc', c: [0, 0], r: 10, a0: 0, a1: 90 }];
  cons = [fix('a', 'c', [0, 0]), fix('a', 'p0', [10, 0]), fix('a', 'p1', [0, 10]), fix('b', 'q0', [-30, 5]), fix('b', 'q3', [0, 10]), { id: 't', t: 'tangent', r: [{ e: 'b', k: 'q3' }, { e: 'a' }] }, { id: 'k', t: 'curvature', r: [{ e: 'b', k: 'q3' }, { e: 'a' }] }];
  r = solveSketch(ents, cons, [], null, { iters: 200 });
  A = splineEnd(ents[0], false);
  assert.ok(r.ok, 'curvature solves');
  assert.ok(Math.abs(A.t[1]) < 1e-5 && Math.abs(Math.abs(A.k) - 0.1) < 1e-5, 'arrives level, bending 1/10: ' + JSON.stringify(A));
  // the curve bends towards the arc's centre (downwards as it travels +x): to the right, so negative
  assert.ok(A.k < 0, 'the same way as the arc');
  // a conic with rho 0.5 is a parabola: its middle is half way from the chord to the steering point
  const cn = normEnts([{ id: 'c', t: 'spline', pts: [[0, 0], [10, 12], [20, 0]], cn: 0.5 }])[0], Q = curvePts(cn, 1), mid = Q[(Q.length - 1) / 2];
  assert.ok(Math.abs(mid[0] - 10) < 1e-9 && Math.abs(mid[1] - 6) < 1e-9, 'parabola: ' + mid);
  // and rho 0.75 comes three quarters of the way
  const c2 = normEnts([{ id: 'c', t: 'spline', pts: [[0, 0], [10, 12], [20, 0]], cn: 0.75 }])[0], Q2 = curvePts(c2, 1), m2 = Q2[(Q2.length - 1) / 2];
  assert.ok(Math.abs(m2[1] - 9) < 1e-9, 'rho 0.75: ' + m2);
  // its ends leave towards the steering point
  const e0 = splineEnd(cn, true); assert.ok(Math.abs(e0.t[0] * 12 - e0.t[1] * 10) < 1e-9);
});

test('trim on an ellipse and a spline leaves the same curve with a range along it, its constraints kept; offset makes a spline', () => {
  // an ellipse 20 × 10 cut by a vertical line at x = 5: the right-hand part clicked away
  const fx = (e, k, at) => ({ id: sketchId('c'), t: 'fix', r: [{ e, k }], at });
  const sk = { ents: [{ id: 'e', t: 'ellipse', c: [0, 0], rx: 20, ry: 10, rot: 0 }, { id: 'l', t: 'line', a: [5, -30], b: [5, 30] }], cons: [fx('e', 'c', [0, 0])], dims: [] };
  assert.ok(trimEnt(sk, 'e', [20, 0]));
  const s = sk.ents.find(x => x.t === 'ellipse');
  assert.ok(s && s.id === 'e' && s.u0 !== undefined && s.u1 > s.u0, 'still the ellipse, with a range: ' + JSON.stringify(s));
  assert.equal(sk.cons.length, 1, 'what held it still holds it');
  const Q = curvePts(s, 1), y5 = 10 * Math.sqrt(1 - 25 / 400);
  for (const p of [Q[0], Q[Q.length - 1]]) assert.ok(Math.abs(p[0] - 5) < 0.02 && Math.abs(Math.abs(p[1]) - y5) < 0.02, 'ends on the line: ' + p);
  for (const p of Q) { assert.ok(Math.abs(Math.hypot(p[0] / 20, p[1] / 10) - 1) < 1e-12, 'exactly on the ellipse'); assert.ok(p[0] < 5.02); }
  assert.ok(normEnts(sk.ents).find(x => x.t === 'ellipse').u1 === s.u1, 'the range is kept in a file');
  // the region between it and the line: the ellipse's area left of x = 5
  const R = regionsOf(sk.ents);
  const whole = Math.PI * 200, right = 200 * (Math.acos(0.25) - 0.25 * Math.sqrt(1 - 0.0625));
  assert.equal(R.length, 1); assert.ok(Math.abs(Math.abs(R[0].area) - (whole - right)) < 0.6, 'area ' + R[0].area + ' for ' + (whole - right));
  // an open spline cut by a line: the end beyond it goes; cut in the middle, it is two with their points held together
  const s2 = { ents: [{ id: 's', t: 'spline', pts: [[0, 0], [10, 8], [20, 3], [30, 10]] }, { id: 'l', t: 'line', a: [15, -10], b: [15, 20] }], cons: [], dims: [] };
  assert.ok(trimEnt(s2, 's', [28, 9]));
  const k = s2.ents.filter(x => x.t === 'spline'); assert.equal(k.length, 1); assert.equal(k[0].pts.length, 4);
  const Q2 = curvePts(k[0], 1);
  assert.ok(Math.abs(Q2[0][0]) < 1e-9 && Math.abs(Q2[Q2.length - 1][0] - 15) < 0.02, JSON.stringify(Q2.slice(-1)));
  const s3 = { ents: [{ id: 's', t: 'spline', pts: [[0, 0], [10, 8], [20, 3], [30, 10]] }, { id: 'l1', t: 'line', a: [12, -10], b: [12, 20] }, { id: 'l2', t: 'line', a: [18, -10], b: [18, 20] }], cons: [], dims: [] };
  assert.ok(trimEnt(s3, 's', [15, 6]));
  const two = s3.ents.filter(x => x.t === 'spline'); assert.equal(two.length, 2);
  assert.equal(s3.cons.filter(c => c.t === 'coincident').length, 4, 'the second piece’s points are held on the first’s');
  assert.ok(Math.abs(curvePts(two[0], 1).slice(-1)[0][0] - 12) < 0.02 && Math.abs(curvePts(two[1], 1)[0][0] - 18) < 0.02);
  // offsets: an ellipse 2 out is everywhere 2 from it; a spline's offset 2 to its left
  const o = { ents: [{ id: 'e', t: 'ellipse', c: [0, 0], rx: 20, ry: 10, rot: 0 }, { id: 's', t: 'spline', pts: [[0, 30], [10, 38], [20, 33], [30, 40]] }], cons: [], dims: [] };
  const made = offsetEnts(o, ['e', 's'], 2);
  assert.equal(made.length, 2); assert.ok(made[0].closed && !made[1].closed);
  for (const m of made) { const base = o.ents.find(x => x.id === (m.closed ? 'e' : 's')); for (const p of m.pts) assert.ok(Math.abs(distToEnt(base, p) - 2) < 0.05, 'off by 2: ' + distToEnt(base, p)); }
  assert.ok(made[0].pts.every(p => Math.hypot(p[0] / 20, p[1] / 10) > 1), 'outwards');
  // each stays an offset of its curve: the ellipse made 30 × 10, its offset is 2 off the new ellipse; and it has
  // no numbers of its own (dragging the offset is dragging nothing), and is kept so in a file
  assert.deepEqual(made[0].of, { e: 'e', d: 2 });
  o.ents[0].rx = 30;
  solveSketch(o.ents, o.cons, o.dims);
  for (const p of made[0].pts) assert.ok(Math.abs(distToEnt(o.ents[0], p) - 2) < 0.05, 'follows: ' + distToEnt(o.ents[0], p));
  assert.ok(Math.max(...made[0].pts.map(p => p[0])) > 31.9);
  const kept = normEnts(o.ents).find(x => x.id === made[0].id);
  assert.deepEqual(kept.of, { e: 'e', d: 2 });
  // its curve deleted: a spline of its own, where it was
  assert.equal(normEnts(o.ents.filter(x => x.id !== 'e')).find(x => x.id === made[0].id).of, undefined);
  // the distance changed: it moves
  const y0 = made[1].pts[0][1];
  made[1].of.d = -1; solveSketch(o.ents, o.cons, o.dims);
  for (const p of made[1].pts) assert.ok(Math.abs(distToEnt(o.ents[1], p) - 1) < 0.05, 'the other side, 1 off: ' + distToEnt(o.ents[1], p));
  assert.ok(Math.abs(made[1].pts[0][1] - y0) > 1, 'it moved across the curve');
});

test('DXF: a spline by its fit points and by its control points and knots, an old POLYLINE, part of an ellipse, a drawing in inches', () => {
  const dxf = rows => rows.flat().join('\n');
  const head = unit => ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', String(unit), '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'];
  // a quarter circle of radius 10 as a rational quadratic (control points (10,0), (10,10), (0,10); the middle weight √½)
  const nurbs = ['0', 'SPLINE', '70', '4', '71', '2', '40', '0', '40', '0', '40', '0', '40', '1', '40', '1', '40', '1', '41', '1', '41', String(Math.SQRT1_2), '41', '1', '10', '10', '20', '0', '10', '10', '20', '10', '10', '0', '20', '10'];
  const fit = ['0', 'SPLINE', '70', '0', '71', '3', '11', '0', '21', '0', '11', '5', '21', '4', '11', '10', '21', '0'];
  const poly = ['0', 'POLYLINE', '70', '1', '0', 'VERTEX', '10', '0', '20', '0', '0', 'VERTEX', '10', '4', '20', '0', '0', 'VERTEX', '10', '4', '20', '3', '0', 'SEQEND'];
  const ell = ['0', 'ELLIPSE', '10', '0', '20', '0', '11', '20', '21', '0', '40', '0.5', '41', '0', '42', String(Math.PI)];
  const es = dxfEnts(dxf([head(4), nurbs, fit, poly, ell, ['0', 'ENDSEC', '0', 'EOF']]));
  const sp = es.filter(e => e.t === 'spline');
  assert.equal(sp.length, 3);
  for (const q of sp[0].pts) assert.ok(Math.abs(Math.hypot(q[0], q[1]) - 10) < 1e-9, 'on the circle: ' + q);
  assert.deepEqual(sp[1].pts, [[0, 0], [5, 4], [10, 0]]);
  assert.equal(es.filter(e => e.t === 'line').length, 3, 'the closed polyline’s three sides');
  for (const q of sp[2].pts) assert.ok(Math.abs((q[0] / 20) ** 2 + (q[1] / 10) ** 2 - 1) < 1e-9 && q[1] > -1e-9, 'the upper half of the ellipse');
  // inches
  const inch = dxfEnts(dxf([head(1), ['0', 'CIRCLE', '10', '1', '20', '2', '40', '0.5', '0', 'ENDSEC', '0', 'EOF']]));
  assert.ok(Math.abs(inch[0].c[0] - 25.4) < 1e-9 && Math.abs(inch[0].c[1] - 50.8) < 1e-9 && Math.abs(inch[0].r - 12.7) < 1e-9);
});

test('a circle touching an ellipse, a line and a circle touching a spline part-way along it, and a text mirrored', () => {
  const fix = (e, k, at) => ({ id: sketchId('c'), t: 'fix', r: [{ e, k }], at });
  // a circle of radius 5 whose centre is held on the x axis, outside a 20 × 10 ellipse: it comes to x = 25
  let ents = [{ id: 'e', t: 'ellipse', c: [0, 0], rx: 20, ry: 10, rot: 0 }, { id: 'c', t: 'circle', c: [31, 0], r: 5 }];
  let cons = [fix('e', 'c', [0, 0]), fix('e', 'pa', [20, 0]), fix('e', 'pb', [0, 10]), { id: 'h', t: 'horizontal', r: [{ e: 'c', k: 'c' }, { e: 'origin' }] }, { id: 't', t: 'tangent', r: [{ e: 'e' }, { e: 'c' }], s: 1 }];
  let dims = [{ id: 'd', t: 'dia', r: [{ e: 'c' }], v: 10, x: '10' }];
  let r = solveSketch(ents, cons, dims);
  assert.ok(r.ok && Math.abs(ents[1].c[0] - 25) < 1e-6 && Math.abs(ents[1].c[1]) < 1e-6, 'outside: ' + JSON.stringify(ents[1]));
  // the ellipse inside a circle about (2, 0), touching it from within: the far end of the ellipse is 22 away
  ents = [{ id: 'e', t: 'ellipse', c: [0, 0], rx: 20, ry: 10, rot: 0 }, { id: 'c', t: 'circle', c: [2, 0], r: 30 }];
  cons = [fix('e', 'c', [0, 0]), fix('e', 'pa', [20, 0]), fix('e', 'pb', [0, 10]), fix('c', 'c', [2, 0]), { id: 't', t: 'tangent', r: [{ e: 'e' }, { e: 'c' }], s: -1 }];
  r = solveSketch(ents, cons, []);
  assert.ok(r.ok && Math.abs(ents[1].r - 22) < 1e-6, 'round it: ' + ents[1].r);
  // a horizontal line above a spline's hump comes down onto the top of the hump
  const hump = () => ({ id: 's', t: 'spline', pts: [[0, 0], [10, 8], [20, 0]] });
  ents = [hump(), { id: 'l', t: 'line', a: [-5, 14], b: [25, 14] }];
  cons = [0, 1, 2].map(i => fix('s', 'q' + i, ents[0].pts[i].slice())).concat({ id: 'h', t: 'horizontal', r: [{ e: 'l' }] }, { id: 't', t: 'tangent', r: [{ e: 's' }, { e: 'l' }] });
  r = solveSketch(ents, cons, []);
  const top = Math.max(...curvePts(hump(), 0.5).map(q => q[1]));
  assert.ok(r.ok && Math.abs(ents[1].a[1] - top) < 2e-3, 'on the hump’s top: ' + ents[1].a[1] + ' for ' + top);
  // a circle of radius 3 held above the hump at x = 10 sits on it
  ents = [hump(), { id: 'c', t: 'circle', c: [10, 15], r: 3 }];
  cons = [0, 1, 2].map(i => fix('s', 'q' + i, ents[0].pts[i].slice())).concat({ id: 'v', t: 'vertical', r: [{ e: 'c', k: 'c' }, { e: 's', k: 'q1' }] }, { id: 't', t: 'tangent', r: [{ e: 's' }, { e: 'c' }], s: 1 });
  r = solveSketch(ents, cons, [{ id: 'd', t: 'dia', r: [{ e: 'c' }], v: 6, x: '6' }]);
  assert.ok(r.ok && Math.abs(ents[1].c[1] - (top + 3)) < 5e-3, 'sat on the hump: ' + ents[1].c[1]);
  // a text mirrored in the y axis: placed at its reflection, turned and flipped, its letters the mirror images
  const sk = { ents: [{ id: 't', t: 'text', c: [5, 2], s: 'F', h: 10, rot: 0 }, { id: 'm', t: 'line', a: [0, -10], b: [0, 30] }], cons: [], dims: [] };
  mirrorEnts(sk, ['t'], 'm');
  const mt = sk.ents.find(e => e.t === 'text' && e.id !== 't');
  assert.ok(mt && mt.my && Math.abs(mt.c[0] + 5) < 1e-9 && Math.abs(mt.c[1] - 2) < 1e-9, JSON.stringify(mt));
  const R0 = regionsOf([sk.ents[0]]), R1 = regionsOf([mt]);
  assert.equal(R1.length, R0.length);
  assert.ok(Math.abs(Math.abs(R0[0].area) - Math.abs(R1[0].area)) < 1e-9 && Math.abs(R0[0].pt[0] + R1[0].pt[0]) < 1e-6 && Math.abs(R0[0].pt[1] - R1[0].pt[1]) < 1e-6, 'the mirror image');
  assert.ok(normEnts([mt])[0].my, 'kept in a file');
});

test('DXF: text, a block put in twice (moved, turned and scaled), and a hatch’s outlines', () => {
  const dxf = rows => rows.flat().join('\n');
  const blocks = ['0', 'SECTION', '2', 'BLOCKS', '0', 'BLOCK', '2', 'HOLE', '10', '0', '20', '0', '0', 'CIRCLE', '10', '0', '20', '0', '40', '2', '0', 'LINE', '10', '0', '20', '0', '11', '2', '21', '0', '0', 'ENDBLK', '0', 'ENDSEC'];
  const ents = ['0', 'SECTION', '2', 'ENTITIES',
    '0', 'TEXT', '10', '5', '20', '6', '40', '3', '1', 'JEK 42', '50', '90',
    '0', 'MTEXT', '10', '0', '20', '20', '40', '2', '1', '{\\fArial|b0;Two\\Plines}',
    '0', 'INSERT', '2', 'HOLE', '10', '10', '20', '0',
    '0', 'INSERT', '2', 'HOLE', '10', '30', '20', '0', '41', '2', '42', '2', '50', '90',
    // a hatch of two outlines: a closed polyline (a 10 × 5 box), and edges (a line and a half circle, drawn clockwise)
    '0', 'HATCH', '2', 'SOLID', '91', '2',
    '92', '2', '72', '0', '73', '1', '93', '4', '10', '0', '20', '0', '10', '10', '20', '0', '10', '10', '20', '5', '10', '0', '20', '5', '97', '0',
    '92', '1', '93', '2', '72', '1', '10', '20', '20', '0', '11', '30', '21', '0', '72', '2', '10', '25', '20', '0', '40', '5', '50', '180', '51', '360', '73', '0', '97', '0',
    '0', 'ENDSEC', '0', 'EOF'];
  const es = dxfEnts(dxf([blocks, ents]));
  const tx = es.filter(e => e.t === 'text');
  assert.deepEqual(tx.map(e => [e.s, e.h, e.rot, e.c]), [['JEK 42', 3, 90, [5, 6]], ['Two lines', 2, 0, [0, 20]]]);
  const cs = es.filter(e => e.t === 'circle');
  assert.deepEqual(cs.map(e => [e.c.map(v => +v.toFixed(6)), e.r]), [[[10, 0], 2], [[30, 0], 4]]);
  // the second block's line, turned a quarter turn and doubled: from (30, 0) up to (30, 4)
  const bl = es.filter(e => e.t === 'line' && Math.abs(e.a[0] - 30) < 1e-9 && Math.abs(e.b[0] - 30) < 1e-9);
  assert.ok(bl.some(e => Math.abs(e.b[1] - 4) < 1e-9 && Math.abs(e.a[1]) < 1e-9), 'the block’s line turned: ' + JSON.stringify(bl));
  // the hatch: the box's four sides; the line and the arc over y ≥ 0 (clockwise from 180° to 360° is the upper half)
  const R = regionsOf(es.filter(e => e.t !== 'text' && e.t !== 'circle' && !(Math.abs((e.a || [0])[0] - 30) < 1e-9 && Math.abs((e.b || [1])[0] - 30) < 1e-9) && !(e.t === 'line' && e.a[0] === 10 && e.b[0] === 12)));
  const areas = R.map(r => Math.abs(r.area)).sort((x, y) => x - y);
  assert.ok(areas.some(a => Math.abs(a - 50) < 1e-6), 'the box: ' + areas);
  assert.ok(areas.some(a => Math.abs(a - Math.PI * 25 / 2) < 0.05), 'the half disc: ' + areas);
  const arc = es.find(e => e.t === 'arc');
  assert.ok(arc && Math.abs(arc.a0) < 1e-9 && Math.abs(arc.a1 - 180) < 1e-9, 'the arc, anticlockwise: ' + JSON.stringify(arc));
});

test('a constraint added by hand: refused, nothing changed, when it is there already, contradicts another or shrinks a line to nothing', () => {
  const line = () => ({ ents: [{ id: 'l', t: 'line', a: [0, 0], b: [20, 3] }, { id: 'm', t: 'line', a: [20, 3], b: [25, 18] }], cons: [{ id: 'j', t: 'coincident', r: [{ e: 'l', k: 'b' }, { e: 'm', k: 'a' }] }], dims: [] });
  const s = line(), con = (t, ...r) => ({ id: t + r.length, t, r });
  assert.deepEqual(addCons(s, [con('horizontal', { e: 'l' })]), { ok: true });
  near(s.ents[0].a[1], s.ents[0].b[1]);
  const was = JSON.stringify(s), no = (made, why) => { assert.deepEqual(addCons(s, made), { ok: false, why }); assert.equal(JSON.stringify(s), was, why + ': the sketch as it was'); };
  no([con('vertical', { e: 'l' })], 'collapse');
  no([con('horizontal', { e: 'l' })], 'already');
  no([con('coincident', { e: 'm', k: 'a' }, { e: 'l', k: 'b' })], 'already');
  no([con('coincident', { e: 'l', k: 'a' }, { e: 'l', k: 'b' })], 'collapse');
  // of two asked for, the one not there yet is added
  assert.ok(addCons(s, [con('horizontal', { e: 'l' }), con('perpendicular', { e: 'l' }, { e: 'm' })]).ok);
  assert.equal(s.cons.filter(c => c.t === 'horizontal').length, 1);
  near(s.ents[1].a[0], s.ents[1].b[0], 1e-5);
  // two sizes that say otherwise
  const q = line(); q.dims = [{ id: 'd1', t: 'len', r: [{ e: 'l' }], v: 20 }, { id: 'd2', t: 'len', r: [{ e: 'm' }], v: 10 }]; solveSketch(q.ents, q.cons, q.dims);
  assert.equal(addCons(q, [con('equal', { e: 'l' }, { e: 'm' })]).ok, false);
});

test('curvature between an arc and a spline: the arc keeps its size and place, the spline bends where it is, or it is refused', () => {
  const a = arc3([-12, 0], [0, 5], [-7, 6]), end = { e: 'a', k: a.rev ? 'p0' : 'p1' };
  const kappa = e => splineEnd(e, true).k;
  for (const cv of [false, true]) for (const pts of [[[0, 5], [8, 9], [16, 2], [22, 6]], [[0, 5], [10, -4], [20, 3]]]) {
    const s = { ents: [{ id: 'a', t: 'arc', c: a.c, r: a.r, a0: a.a0, a1: a.a1 }, Object.assign({ id: 's', t: 'spline', pts }, cv ? { cv } : {})], cons: [{ id: 'j', t: 'coincident', r: [{ e: 's', k: 'q0' }, end] }], dims: [] };
    s.ents = JSON.parse(JSON.stringify(s.ents));
    const r = addCons(s, [{ id: 't', t: 'tangent', r: [{ e: 's', k: 'q0' }, { e: 'a' }] }, { id: 'k', t: 'curvature', r: [{ e: 's', k: 'q0' }, { e: 'a' }] }]);
    assert.ok(r.ok, r.why);
    near(s.ents[0].r, a.r, 0.3);
    near(Math.abs(kappa(s.ents[1])), 1 / s.ents[0].r, 1e-6);
    assert.ok(curvePts(s.ents[1], 6).every(q => q[0] > -5 && q[0] < 30 && Math.abs(q[1]) < 15), 'no spike: ' + JSON.stringify(s.ents[1].pts));
  }
  // through two points a spline is straight: it cannot bend as the arc does, and nothing is changed
  const s = { ents: [{ id: 'a', t: 'arc', c: a.c, r: a.r, a0: a.a0, a1: a.a1 }, { id: 's', t: 'spline', pts: [[0, 5], [10, -4]] }], cons: [{ id: 'j', t: 'coincident', r: [{ e: 's', k: 'q0' }, end] }], dims: [] }, was = JSON.stringify(s);
  assert.equal(addCons(s, [{ id: 'k', t: 'curvature', r: [{ e: 's', k: 'q0' }, { e: 'a' }] }]).ok, false);
  assert.equal(JSON.stringify(s), was);
});

test('a dimension that adds nothing is known from one that fixes something', () => {
  const s = dimRect(); solveSketch(s.ents, s.cons, s.dims);
  assert.ok(addsNothing(s.ents, s.cons, s.dims, { id: 'x', t: 'len', r: [{ e: s.ents[2].id }], v: 40 }), 'the side opposite');
  assert.ok(addsNothing(s.ents, s.cons, s.dims, { id: 'x', t: 'dist', r: [{ e: s.ents[0].id, k: 'a' }, { e: s.ents[2].id, k: 'a' }], v: Math.hypot(40, 20) }), 'the diagonal');
  assert.ok(!addsNothing(s.ents, s.cons, s.dims.slice(0, 1), s.dims[1]), 'the height, not given yet');
  assert.ok(!addsNothing(s.ents, s.cons, s.dims, s.dims[1]), 'one of them, against the others');
});

test('an offset of a curve is as fixed as its curve', () => {
  const s = { ents: [{ id: 'e', t: 'ellipse', c: [0, 0], rx: 10, ry: 5, rot: 0 }], cons: [], dims: [] };
  offsetEnts(s, ['e'], 2);
  assert.equal(definedEnts(s.ents, s.cons, s.dims).size, 0);
  for (const k of ['c', 'pa', 'pb']) s.cons.push({ id: 'f' + k, t: 'fix', r: [{ e: 'e', k }], at: k === 'c' ? [0, 0] : k === 'pa' ? [10, 0] : [0, 5] });
  assert.equal(definedEnts(s.ents, s.cons, s.dims).size, 2);
});

test('a dimension typed throws no shape far off (CB-134): two points held upright to each other, one 15 from an edge of the model', () => {
  for (const x of [44, 44.82, 45.7]) {
    const ents = [{ id: 'p1', t: 'point', c: [x, -10.2] }, { id: 'p2', t: 'point', c: [x, -30] }, { id: 'l', t: 'line', a: [60, 0], b: [60, -40], ref: true, k: true }];
    const cons = [{ id: 'v', t: 'vertical', r: [{ e: 'p2', k: 'c' }, { e: 'p1', k: 'c' }] }, { id: 'f1', t: 'fix', r: [{ e: 'l', k: 'a' }], at: [60, 0] }, { id: 'f2', t: 'fix', r: [{ e: 'l', k: 'b' }], at: [60, -40] }];
    const d = { id: 'd', t: 'pl', r: [{ e: 'p1', k: 'c' }, { e: 'l' }] }; d.s = dimMeasure(ents, d) < 0 ? -1 : 1; d.v = 15;
    const near2 = JSON.parse(JSON.stringify(ents)); solveNear(near2, cons, [d], ['p1'], { iters: 100 });
    near(near2[0].c[1], -10.2, 0.05);
    assert.ok(solveDim(ents, cons, [d], d, ['p1'], { iters: 100 }).ok);
    near(ents[0].c[0], 45); near(ents[1].c[0], 45); near(ents[0].c[1], -10.2, 0.05); near(ents[1].c[1], -30, 0.05);
  }
});

test('a dimension that would throw a shape far away is refused and all put back; a big size asked for is made; shapes not tied to it are left', () => {
  // a point on two lines a hair from parallel: their distance apart at one end sets how far off they cross
  const mk = () => ({ ents: [{ id: 'a', t: 'line', a: [0, 0], b: [100, 0] }, { id: 'b', t: 'line', a: [0, 10], b: [100, 0] }, { id: 'p', t: 'point', c: [100, 0] }],
    cons: [{ id: 'f1', t: 'fix', r: [{ e: 'a', k: 'a' }], at: [0, 0] }, { id: 'f2', t: 'fix', r: [{ e: 'a', k: 'b' }], at: [100, 0] }, { id: 'f3', t: 'fix', r: [{ e: 'b', k: 'a' }], at: [0, 10] }, { id: 'v', t: 'oncurve', r: [{ e: 'p', k: 'c' }, { e: 'a' }] }, { id: 'w', t: 'oncurve', r: [{ e: 'p', k: 'c' }, { e: 'b' }] }, { id: 'x', t: 'vertical', r: [{ e: 'b', k: 'b' }, { e: 'a', k: 'b' }] }] });
  const s = mk(), d = { id: 'd', t: 'dist', dir: 'v', s: 1, r: [{ e: 'a', k: 'b' }, { e: 'b', k: 'b' }], v: 9 }, was = JSON.stringify(s.ents);
  const r = solveDim(s.ents, s.cons, [d], d, ['b'], { iters: 100 });
  assert.equal(r.why, 'jump'); assert.equal(JSON.stringify(s.ents), was, 'all as it was');
  const big = { ents: [{ id: 'l', t: 'line', a: [0, 0], b: [10, 0] }, { id: 'far', t: 'line', a: [50, 50], b: [60, 51] }], d: { id: 'd', t: 'len', r: [{ e: 'l' }], v: 5000 } }, far = JSON.stringify(big.ents[1]);
  assert.ok(solveDim(big.ents, [], [big.d], big.d, ['l'], { iters: 100 }).ok);
  near(Math.hypot(big.ents[0].b[0] - big.ents[0].a[0], big.ents[0].b[1] - big.ents[0].a[1]), 5000, 1e-5);
  assert.equal(JSON.stringify(big.ents[1]), far, 'a shape not tied to it has not moved at all');
});

test('a sketch is worked out by its groups of joined shapes: a drag solves the one pulled, one change works out one group again (CB-119, CB-162)', () => {
  // 120 rectangles, 480 lines: far past what one sum could take
  const ents = [], cons = [], dims = [];
  for (let i = 0; i < 120; i++) { const x = (i % 12) * 14, y = Math.floor(i / 12) * 14, r = rectEnts([x, y], [x + 10, y + 10]); ents.push(...r.ents); cons.push(...r.cons); dims.push({ id: 'w' + i, t: 'len', r: [{ e: r.ents[0].id }], v: 10 }, { id: 'h' + i, t: 'len', r: [{ e: r.ents[1].id }], v: 10 }); }
  cons.push({ id: 'o', t: 'coincident', r: [{ e: ents[0].id, k: 'a' }, { e: 'origin' }] });
  assert.equal(sketchGroups(ents, cons, dims).length, 120);
  assert.ok(definedKnown(ents, cons, dims));
  assert.equal(definedEnts(ents, cons, dims).size, 4, 'the one on the origin');
  const ran = definedEnts.ran, rest = JSON.stringify(ents.slice(8)), l = ents[4];
  // the corner of the second pulled: the 118 others are not touched, and only its group is worked out again
  const far = ents[400], q = far.a; let read = 0; Object.defineProperty(far, 'a', { configurable: true, enumerable: true, get: () => { read++; return q; }, set() { read++; } });
  dragSketch(ents, cons, dims, [{ r: { e: l.id, k: 'a' }, to: [l.a[0] + 1, l.a[1] + 1], w: 0.3 }]);
  Object.defineProperty(far, 'a', { value: q, writable: true, enumerable: true, configurable: true }); assert.equal(read, 0, 'one not joined to it is not even read');
  assert.notEqual(l.a[0], 14); near(Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]), 10, 1e-5);
  assert.equal(JSON.stringify(ents.slice(8)), rest);
  definedEnts(ents, cons, dims);
  assert.equal(definedEnts.ran - ran, 1, 'one group worked out again');
  // two joined by a constraint are one group; the origin joins nothing
  assert.equal(sketchGroups(ents, [...cons, { id: 'j', t: 'parallel', r: [{ e: ents[0].id }, { e: ents[4].id }] }], dims).length, 119);
  assert.equal(sketchGroups(ents, [...cons, { id: 'j', t: 'coincident', r: [{ e: ents[4].id, k: 'a' }, { e: 'origin' }] }], dims).length, 120);
});

test('a comma typed for a point is refused with what to write; what a file says still reads as it did (CB-142)', () => {
  assert.throws(() => typedExpr('12,5', {}, 'len'), /use a point: 12\.5$/);
  // the feature panels and the Variables table say the same; what they read, they read as before (CB-181)
  assert.throws(() => evalExpr('12,5', {}, 'len'), /^Error: use a point: 12\.5$/);
  assert.equal(evalVars([{ name: 'w', expr: '2 * 12,5', kind: 'len' }]).errors.w, 'use a point: 12.5');
  assert.equal(evalExpr('12,500', {}, 'len'), 12500);
  assert.equal(evalExpr('max(1,2)', {}, 'len'), 2);
  assert.throws(() => evalExpr('1,000 / 0', {}, 'len'), /not a finite number/);
  assert.throws(() => typedExpr('12,500', {}, 'len'), /use a point: 12\.500 \(or 12500, without a comma\)/);
  assert.throws(() => typedExpr('2 * (3,25 + 1)', {}, 'len'), /use a point: 3\.25$/);
  assert.throws(() => typedExpr('1,234,567', {}, 'len'), /write 1234567, without a comma/);
  near(typedExpr('max(12,5)', {}, 'len'), 12); near(typedExpr('12.5', {}, 'len'), 12.5); near(typedExpr('#w/2', { w: 9 }, 'len'), evalExpr('#w/2', { w: 9 }, 'len'));
  near(evalExpr('12,500', {}, 'len'), 12500);
});

test('a line or an arc split: the Tangent goes with the half that touches (CB-160)', () => {
  // a line with an arc on its far end
  const sk = { ents: [{ id: 'l', t: 'line', a: [0, 0], b: [40, 0] }, { id: 'a', t: 'arc', c: [40, 10], r: 10, a0: 270, a1: 360 }], cons: [{ id: 'j', t: 'coincident', r: [{ e: 'l', k: 'b' }, { e: 'a', k: 'p0' }] }, { id: 't', t: 'tangent', r: [{ e: 'l' }, { e: 'a' }], at: 'p0' }], dims: [] };
  const same = JSON.parse(JSON.stringify(sk));
  assert.ok(splitEnt(sk, 'l', [15, 0]));
  const half = sk.ents.find(e => e.t === 'line' && e.id !== 'l'), t = sk.cons.find(c => c.t === 'tangent');
  assert.deepEqual(t.r.map(r => r.e), [half.id, 'a']); near(half.b[0], 40);
  // the arc split: its first half has the end the line is on, so the tangent stays; a line on its other end goes over
  assert.ok(splitEnt(same, 'a', [40 + 10 * Math.SQRT1_2, 10 - 10 * Math.SQRT1_2]));
  assert.deepEqual(same.cons.find(c => c.t === 'tangent').r.map(r => r.e), ['l', 'a']);
  const end = { ents: [{ id: 'a', t: 'arc', c: [0, 0], r: 10, a0: 0, a1: 90 }, { id: 'l', t: 'line', a: [0, 10], b: [-20, 10] }], cons: [{ id: 't', t: 'tangent', r: [{ e: 'a' }, { e: 'l' }], at: 'p1' }], dims: [] };
  assert.ok(splitEnt(end, 'a', [Math.SQRT1_2 * 10, Math.SQRT1_2 * 10]));
  assert.notEqual(end.cons.find(c => c.t === 'tangent').r[0].e, 'a');
  // a circle that touches a line part-way: by where it touches
  for (const [x, first] of [[10, true], [30, false]]) {
    const c = { ents: [{ id: 'l', t: 'line', a: [0, 0], b: [40, 0] }, { id: 'c', t: 'circle', c: [x, 5], r: 5 }], cons: [{ id: 't', t: 'tangent', r: [{ e: 'l' }, { e: 'c' }] }], dims: [] };
    assert.ok(splitEnt(c, 'l', [20, 0]));
    assert.equal(c.cons.find(z => z.t === 'tangent').r[0].e === 'l', first);
  }
});

/* ---------- a cut corner keeps the sizes of its lines ---------- */
const sizes = s => s.dims.map(d => d.t + ' ' + +Math.abs(dimMeasure(s.ents, d)).toFixed(6)).sort().join();
const cutRect = () => { const s = dimRect(); assert.ok(solveSketch(s.ents, s.cons, s.dims).ok); return s; };
const corners = s => s.ents.filter(e => e.cut);

test('a sketch fillet keeps the sizes and the constraints of the lines it cuts, at every corner of a rectangle', () => {
  const s = cutRect(), l0 = s.ents[0];
  for (const q of [[0, 0], [40, 0], [40, 20], [0, 20]]) assert.ok(filletCorner(s, q, 3), 'cut at ' + q);
  assert.ok(solveSketch(s.ents, s.cons, s.dims).ok);
  // the 40 and the 20 are still there, now between the corners that were (the same dimensions, not new ones)
  assert.equal(sizes(s), 'dist 20,dist 40,rad 3,rad 3,rad 3,rad 3');
  assert.deepEqual(s.dims.slice(0, 2).map(d => [d.id, d.v]), [['d1', 40], ['d2', 20]]);
  near(l0.b[0] - l0.a[0], 34);
  // nothing left free, and one outline: the points left are no shape of it
  assert.equal(definedEnts(s.ents, s.cons, s.dims).size, s.ents.length, 'fully defined');
  assert.equal(regionsOf(s.ents).length, 1); near(regionsOf(s.ents)[0].area, 800 - 4 * (9 - Math.PI * 9 / 4), 0.05);
  // a size changed afterwards: 60 across, the corner that was on the origin there still
  const d = s.dims[0]; d.v = 60;
  assert.ok(solveDim(s.ents, s.cons, s.dims, d, [l0.id]).ok);
  const xs = s.ents.filter(e => e.t === 'line').flatMap(e => [e.a[0], e.b[0]]), ys = s.ents.filter(e => e.t === 'line').flatMap(e => [e.a[1], e.b[1]]);
  near(Math.min(...xs), 0); near(Math.max(...xs), 60); near(Math.min(...ys), 0); near(Math.max(...ys), 20);
  // saved and opened again as it was
  const back = normEnts(JSON.parse(JSON.stringify(s.ents)));
  assert.deepEqual(back, s.ents); assert.deepEqual(normCons(JSON.parse(JSON.stringify(s.cons)), back), s.cons);
});

test('a fillet where nothing measures or holds the corner leaves no point there', () => {
  const s = cutRect();
  filletCorner(s, [0, 20], 3);
  assert.equal(corners(s).length, 0);
  assert.equal(definedEnts(s.ents, s.cons, s.dims).size, s.ents.length);
});

test('a chamfer is sized by its setback as typed, the same along both lines, and keeps the lines\u2019 sizes', () => {
  const s = cutRect(), ln = chamferCorner(s, [40, 0], 2, 1e-6, '#c');
  assert.ok(ln);
  assert.equal(sizes(s), 'dist 2,dist 20,dist 40');
  assert.equal(s.dims[2].x, '#c');
  assert.equal(definedEnts(s.ents, s.cons, s.dims).size, s.ents.length);
  s.dims[2].v = 5;
  assert.ok(solveSketch(s.ents, s.cons, s.dims).ok);
  near(Math.hypot(ln.b[0] - ln.a[0], ln.b[1] - ln.a[1]), 5 * Math.SQRT2);
  near(regionsOf(s.ents)[0].area, 800 - 12.5, 1e-6);
});

test('"Equal" and "Midpoint" of a line go on holding the whole of it when a corner is cut', () => {
  const s = dimRect(), [l0, l1] = s.ents;
  s.dims = s.dims.slice(0, 1);
  s.cons.push({ id: 'eq', t: 'equal', r: [{ e: l0.id }, { e: l1.id }] });
  s.ents.push({ id: 'm', t: 'point', c: [20, 0] }); s.cons.push({ id: 'mid', t: 'midpoint', r: [{ e: 'm', k: 'c' }, { e: l0.id }] });
  assert.ok(solveSketch(s.ents, s.cons, s.dims).ok);
  filletCorner(s, [40, 40], 4); filletCorner(s, [40, 0], 6);
  assert.ok(s.cons.some(c => c.id === 'eq') && s.cons.some(c => c.id === 'mid'));
  s.dims[0].v = 50;
  assert.ok(solveSketch(s.ents, s.cons, s.dims).ok);
  assert.equal(definedEnts(s.ents, s.cons, s.dims).size, s.ents.length);
  near(s.ents[2].a[1], 50); near(s.ents.find(e => e.id === 'm').c[0], 25);
});

test('a fillet or a chamfer deleted: its setback goes, the sizes of the lines stay; a line deleted takes its corner', () => {
  const s = cutRect(), ln = chamferCorner(s, [40, 0], 2);
  dropEnts(s, new Set([ln.id]));
  assert.equal(sizes(s), 'dist 20,dist 40'); assert.equal(corners(s).length, 1);
  dropEnts(s, new Set([s.ents[0].id, s.ents[1].id]));
  assert.equal(corners(s).length, 0); assert.equal(s.dims.length, 0);
  // the sides of a triangle beside a cut corner are not setbacks
  const L = (id, a, b) => ({ id, t: 'line', a, b }), J = (e, k, e2, k2) => ({ id: e + k, t: 'coincident', r: [{ e, k }, { e: e2, k: k2 }] });
  const t = { ents: [L('p', [0, 0], [30, 0]), L('q', [30, 0], [0, 40]), L('r', [0, 40], [0, 0])], cons: [J('p', 'b', 'q', 'a'), J('q', 'b', 'r', 'a'), J('r', 'b', 'p', 'a')], dims: [{ id: 'dp', t: 'len', r: [{ e: 'p' }], v: 30 }] };
  filletCorner(t, [0, 0], 2); dropEnts(t, new Set(['q']));
  assert.equal(sizes(t), 'dist 30,rad 2');
});

test('lines with a cut corner copied or moved take its point, and their sizes, with them', () => {
  const s = cutRect(); chamferCorner(s, [40, 0], 2); s.cons = s.cons.filter(c => c.id !== 'o');
  const ids = s.ents.filter(e => e.t === 'line').map(e => e.id);
  linearPattern(s, ids, [100, 0], 2);
  assert.equal(corners(s).length, 2); assert.equal(sizes(s), 'dist 2,dist 2,dist 20,dist 20,dist 40,dist 40');
  assert.ok(s.ents.some(e => e.id === corners(s)[1].cut && !ids.includes(e.id)), 'the copy names its own chamfer');
  assert.ok(solveSketch(s.ents, s.cons, s.dims).ok);
  transformEnts(s, ids, { dx: 0, dy: 50 });
  assert.equal(s.dims.length, 6);
});

test('a sketch saved before with a chamfer sized by its slant and a fillet opens and solves as it was', () => {
  const L = (id, a, b) => ({ id, t: 'line', a, b }), old = { ents: [L('l1', [0, 0], [38, 0]), L('l2', [40, 2], [40, 20]), L('l3', [38, 0], [40, 2]), { id: 'v', t: 'point', c: [0, 0], k: true }],
    cons: [{ id: 'c1', t: 'coincident', r: [{ e: 'l3', k: 'a' }, { e: 'l1', k: 'b' }] }, { id: 'c2', t: 'coincident', r: [{ e: 'l3', k: 'b' }, { e: 'l2', k: 'a' }] }], dims: [{ id: 'd1', t: 'len', r: [{ e: 'l3' }], v: Math.hypot(2, 2), x: '2.828427' }] };
  const f = normDoc({ format: CAD_FORMAT, features: [{ id: 's', type: 'sketch', plane: { std: 'top' }, ...JSON.parse(JSON.stringify(old)) }] }).features[0];
  assert.deepEqual([f.ents, f.cons, f.dims], [old.ents, old.cons, old.dims]);
  solveSketch(f.ents, f.cons, f.dims);
  assert.deepEqual(f.ents, old.ents);
});

test('a dimension between two points is level, upright or straight by where its value is put (CB-146)', () => {
  const p = [10, 5], q = [40, 25], px = 0.1;
  for (const [at, want] of [[[25, 45], 'h'], [[12, -9], 'h'], [[65, 15], 'v'], [[-8, 6], 'v'], [[25, 15], null], [[25, 26], null], [[70, 60], null]]) { assert.equal(dimDir(p, q, at, px), want, at.join()); assert.equal(dimDir(q, p, at, px), want); }
  // in line on the screen: only the one that is not nothing, wherever the pointer is
  assert.equal(dimDir([0, 0], [30, 0.2], [60, 0], px), 'h'); assert.equal(dimDir([0, 0], [0.2, 30], [0, 60], px), 'v');
});

/* ---------- a change to a sketch leaves alone what it does not touch ---------- */
const line = (id, a, b) => ({ id, t: 'line', a, b }), ring = (id, c, r) => ({ id, t: 'circle', c, r }), held = (id, t, ...r) => ({ id, t, r });
const settledAs = sk => { const was = JSON.parse(JSON.stringify(sk.ents)); solveSketch(sk.ents, sk.cons, sk.dims); return Math.max(...sk.ents.flatMap((e, i) => ['a', 'b', 'c'].filter(k => e[k]).map(k => Math.hypot(e[k][0] - was[i][k][0], e[k][1] - was[i][k][1])))); };
test('trim, extend and split: a line’s midpoint and equal go, as its length has changed, so nothing moves when the sketch is solved (CB-220)', () => {
  const made = () => ({ ents: [line('l', [-40, 0], [0, 0]), line('m', [-40, 20], [0, 20]), line('x', [-10, -8], [-10, 8]), line('y', [12, -8], [12, 8]), ring('c', [-20, 0], 3)], cons: [held('q', 'equal', { e: 'l' }, { e: 'm' }), held('p', 'midpoint', { e: 'c', k: 'c' }, { e: 'l' }), held('h', 'horizontal', { e: 'l' })], dims: [] });
  for (const [what, act] of [['trim', sk => trimEnt(sk, 'l', [-5, 0])], ['extend', sk => extendEnt(sk, 'l', [-1, 0])], ['split', sk => splitEnt(sk, 'l', [-15, 0])]]) {
    const sk = made(); assert.ok(act(sk), what);
    assert.ok(settledAs(sk) < 1e-6, what + ': nothing moves');
    assert.ok(sk.cons.some(c => c.id === 'h') && !sk.cons.some(c => c.id === 'q' || c.id === 'p'), what + ': what still fits stays');
  }
});
test('trim: an arc held tangent at the end that is cut away touches still, and nothing moves (CB-220)', () => {
  const sk = { ents: [line('l', [-30, 0], [0, 0]), { id: 'a', t: 'arc', c: [0, 10], r: 10, a0: -90, a1: 60 }, line('x', [5, 5], [15, 5])], cons: [Object.assign(held('t', 'tangent', { e: 'l' }, { e: 'a' }), { at: 'p0' })], dims: [] };
  assert.ok(trimEnt(sk, 'a', [10 * Math.sin(0.4), 10 - 10 * Math.cos(0.4)]));
  assert.ok(sk.ents.find(e => e.id === 'a').a0 > -89, 'its start is cut away');
  assert.ok(settledAs(sk) < 1e-6, 'nothing moves'); assert.ok(sk.cons.some(c => c.t === 'tangent'), 'still tangent');
});
test('tangent added by hand: a circle nothing sizes keeps its size, and gives way only where it must (CB-207)', () => {
  const sk = { ents: [line('l', [-40, -20], [40, -20]), ring('c', [0, 20], 10)], cons: [], dims: [] };
  assert.ok(addCons(sk, [held('t', 'tangent', { e: 'l' }, { e: 'c' })]).ok); near(sk.ents[1].r, 10); assert.equal(sk.dims.length, 0);
  const at = (id, e, k, p) => Object.assign(held(id, 'fix', { e, k }), { at: p }), tied = { ents: [line('l', [-40, -20], [40, -20]), ring('c', [0, 0], 10)], cons: [at('1', 'l', 'a', [-40, -20]), at('2', 'l', 'b', [40, -20]), at('3', 'c', 'c', [0, 0])], dims: [] };
  assert.ok(addCons(tied, [held('t', 'tangent', { e: 'l' }, { e: 'c' })]).ok); near(tied.ents[1].r, 20, 1e-5);
});
test('curvature that would make a spline cross itself is met another way where there is one, and it is said where there is not and how far its points went (CB-207)', () => {
  const crosses = P => P.some((p, i) => P.some((q, j) => { if (j < i + 2 || !P[i + 1] || !P[j + 1]) return false; const s = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])); return s(p, P[i + 1], q) * s(p, P[i + 1], P[j + 1]) < 0 && s(q, P[j + 1], p) * s(q, P[j + 1], P[i + 1]) < 0; }));
  for (const far of [[8, 18], [2, 25], [14, 10], [-2, 14]]) {
    const pts = [[-10, 0], far, [26, -6], [42, 12]], sk = { ents: [{ id: 'a', t: 'arc', c: [-25, 0], r: 15, a0: 0, a1: 180 }, { id: 's', t: 'spline', pts: pts.map(p => p.slice()) }], cons: [held('j', 'coincident', { e: 's', k: 'q0' }, { e: 'a', k: 'p0' })], dims: [] };
    assert.ok(!crosses(curvePts(sk.ents[1], 3)));
    const r = addCons(sk, [Object.assign(held('t', 'tangent', { e: 's', k: 'q0' }, { e: 'a' }), { end: 'p0' }), held('k', 'curvature', { e: 's', k: 'q0' }, { e: 'a' })]), P = sk.ents[1].pts, moved = Math.max(...P.map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])));
    assert.equal(crosses(curvePts(sk.ents[1], 3)), !!r.loop, 'a loop is said, from ' + far); if (far[1] === 18) assert.ok(r.ok && !r.loop, 'the one reported');
    if (r.ok) near(r.bent || 0, moved, 1e-9, 'said'); else assert.ok(moved === 0 && /jump/.test(r.why), r.why);
  }
});
test('a constraint that clashes: which of the others are in its way; two loose lines square to each other can be made parallel (CB-208)', () => {
  const sk = { ents: [line('l', [-40, 0], [0, 0]), line('m', [-40, 10], [0, 10]), line('n', [20, -20], [20, 20]), line('o', [30, 0], [50, 0])], cons: [held('h', 'horizontal', { e: 'l' }), held('p', 'parallel', { e: 'l' }, { e: 'm' }), held('v', 'vertical', { e: 'n' }), held('z', 'horizontal', { e: 'o' })], dims: [] }, x = [held('x', 'parallel', { e: 'm' }, { e: 'n' })];
  assert.equal(addCons(sk, x).why, 'clash');
  assert.deepEqual(SK.clashWith(sk, x, 5000).map(c => c.id).sort(), ['h', 'p', 'v']);
  const free = { ents: [line('l', [-40, 0], [0, 0]), line('n', [20, -20], [20, 20])], cons: [], dims: [] };
  assert.ok(addCons(free, [held('x', 'parallel', { e: 'l' }, { e: 'n' })]).ok); near(free.ents[1].a[1], free.ents[1].b[1]);
  near(Math.hypot(free.ents[1].b[0] - free.ents[1].a[0], free.ents[1].b[1] - free.ents[1].a[1]), 40);
});
test('a constraint is worked out among the shapes it is tied to alone: one refused in a sketch of 240 lines does not hold the page up', () => {
  const sk = { ents: [], cons: [], dims: [] };
  for (let i = 0; i < 60; i++) { const r = rectEnts([i * 12, 0], [i * 12 + 10, 8]); sk.ents.push(...r.ents); sk.cons.push(...r.cons); }
  const t = Date.now(), r = addCons(sk, [held('x', 'parallel', { e: sk.ents[0].id }, { e: sk.ents[1].id })]);
  assert.ok(!r.ok); assert.ok(Date.now() - t < 500, (Date.now() - t) + ' ms');
});
