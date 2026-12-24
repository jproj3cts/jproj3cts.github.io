/* The fields a .jekcad file may have since 24 Dec 2026, and may be without: a face reference that looks out of its part (CB-110),
   a Linear pattern's second direction (CB-21), where a dimension's value stands (CB-47), the end a spline runs on from (CB-96).
   A file from before opens as it did and is written as it was. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { circleSketch, errorsOf, kernel, newDoc, newFeature, okAll, pointsSketch, rectSketch } from './helpers.mjs';
import { openedAs } from './old-file.mjs';
import { edgeConnector, faceConnector } from '../../src/core/assembly.js';
import { featureUses, normDoc, normFeature } from '../../src/core/doc.js';
import { addCons, dragSketch, endNear, normCons, normDims, solveSketch, splineEnd } from '../../src/core/sketch.js';

const K = await kernel();
const near = (a, b, tol, say) => assert.ok(Math.abs(a - b) <= tol, (say || '') + ' ' + a + ' is not ' + b);
const volume = out => out.parts.reduce((s, p) => s + p.volume, 0);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const block = (w = 40, h = 20, t = 10) => { const d = newDoc(), s = rectSketch(d, w, h), b = newFeature(d, 'extrude', { sketch: s.id, regions: [[w / 2, h / 2]], depth: String(t), op: 'new' }); d.features.push(s, b); return d; };
const faceRef = (p, i) => K.refs([{ part: p.id, kind: 'face', index: i }])[0];
/* a point given in space, on a plane's own axes */
const onFrame = (F, p) => [F.x, F.y].map(a => dot([p[0] - F.o[0], p[1] - F.o[1], p[2] - F.o[2]], a));

test('a file from before opens to the same parts, faces’ names, planes and sketches, and is written as it was', () => {
  const was = JSON.parse(readFileSync(new URL('./fixtures/before-fields.json', import.meta.url), 'utf8'));
  for (const [f, u] of [['lens-holder.jekcad', './fixtures/lens-holder.jekcad'], ['before-fields.jekcad', './fixtures/before-fields.jekcad'], ['lens-mount-plate.jekcad', '../../../demos/lens-mount-plate.jekcad']])
    assert.deepEqual(openedAs(K, readFileSync(new URL(u, import.meta.url), 'utf8')), was[f], f);
});

/* ---------- a face looks out of its part (CB-110) ---------- */
/* a sketch, an extrude of the face, a hole and a plane on a flat face, each checked against the way out of the part there */
function facesOut(d, p, i, say) {
  const c = faceConnector(p, i), ref = faceRef(p, i), v0 = p.volume, A = p.area && faceArea(p, i), n = d.features.length;
  assert.equal(ref.out, true, say);
  const pl = newFeature(d, 'plane', { ref, offset: '2' });
  d.features.push(pl);
  let out = K.regen(d); assert.ok(okAll(out), say + errorsOf(out));
  const F = out.frames[pl.id];
  near(dot(F.n, c.z), 1, 1e-6, say + ': the plane’s way');
  near(dot([F.o[0] - c.o[0], F.o[1] - c.o[1], F.o[2] - c.o[2]], c.z), 2, 1e-6, say + ': 2 out from the face');
  // right-handed, so nothing drawn on it is mirrored
  near(dot([F.x[1] * F.y[2] - F.x[2] * F.y[1], F.x[2] * F.y[0] - F.x[0] * F.y[2], F.x[0] * F.y[1] - F.x[1] * F.y[0]], F.n), 1, 1e-9, say + ': right-handed');
  const uv = onFrame(F, c.o);
  d.features.length = n;
  // a round boss of radius 1 standing 3 out of the face: pi × 1 × 3 more
  const s = circleSketch(d, uv, 1, ref);
  d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [uv], depth: '3', op: 'add' }));
  out = K.regen(d); assert.ok(okAll(out)); near(volume(out) - v0, 3 * Math.PI, 1e-3, say + ': a boss');
  d.features.length = n;
  // the face itself carried 2 out, as a part of its own
  d.features.push(newFeature(d, 'extrude', { faces: [ref], depth: '2', op: 'new' }));
  out = K.regen(d); assert.ok(okAll(out)); near(volume(out) - v0, 2 * A, 1e-3, say + ': the face extruded');
  assert.ok(dot(centre(out.parts[out.parts.length - 1]).map((x, k) => x - c.o[k]), c.z) > 0.5, say + ': outwards');
  d.features.length = n;
  // a hole of 2, 1 deep with a flat end: pi × 1 × 1 less
  const h = pointsSketch(d, [uv], ref);
  d.features.push(h, newFeature(d, 'hole', { sketch: h.id, dia: '2', end: 'blind', depth: '1', tip: false }));
  out = K.regen(d); assert.ok(okAll(out)); near(volume(out) - v0, -Math.PI, 1e-3, say + ': a hole');
  d.features.length = n;
}
const faceArea = (p, i) => { let a = 0; for (let k = p.faceGroups[2 * i]; k < p.faceGroups[2 * i] + p.faceGroups[2 * i + 1]; k += 3) { const v = [0, 1, 2].map(j => [0, 1, 2].map(m => p.pos[3 * p.idx[k + j] + m])), e = [1, 2].map(j => v[j].map((x, m) => x - v[0][m])); a += Math.hypot(e[0][1] * e[1][2] - e[0][2] * e[1][1], e[0][2] * e[1][0] - e[0][0] * e[1][2], e[0][0] * e[1][1] - e[0][1] * e[1][0]) / 2; } return a; };
const centre = p => [0, 1, 2].map(k => (p.bbox[0][k] + p.bbox[1][k]) / 2);

test('all 12 chamfered edges of a block: a sketch, an extrude, a hole and a plane on the chamfer go out of the part (CB-110)', () => {
  const edges = K.regen(block()).parts[0].edgeKinds.length;
  assert.equal(edges, 12);
  let inward = 0;
  for (let e = 0; e < 12; e++) {
    const d = block(); let p = K.regen(d).parts[0];
    d.features.push(newFeature(d, 'chamfer', { edges: K.refs([{ part: p.id, kind: 'edge', index: e }]), distance: '5' }));
    p = K.regen(d).parts[0];
    const i = p.faceKinds.findIndex((k, n) => { const c = faceConnector(p, n); return c && c.z.filter(x => Math.abs(x) > 0.1).length === 2; });
    assert.ok(i >= 0, 'a chamfer at edge ' + e);
    facesOut(d, p, i, 'edge ' + e);
    // the same reference as an older file has it goes the way it always did
    const ref = faceRef(p, i), c = faceConnector(p, i); delete ref.out;
    const pl = newFeature(d, 'plane', { ref }); d.features.push(pl);
    if (dot(K.regen(d).frames[pl.id].n, c.z) < 0) inward++;
  }
  assert.ok(inward > 0, 'some of them look in without it');
});

test('a mirrored part’s faces look out of the part too (CB-110)', () => {
  const d = newDoc(), s = rectSketch(d, 12, 8, { std: 'top' }, [30, 0]), b = newFeature(d, 'extrude', { sketch: s.id, regions: [[36, 4]], depth: '7', op: 'new' });
  const m = newFeature(d, 'mirror', { of: 'parts', items: [b.id], plane: { std: 'right' } });
  d.features.push(s, b, m);
  const out = K.regen(d), P = out.parts.find(p => p.id.includes('~'));
  let mirroredIn = 0;
  for (let i = 0; i < P.faceKinds.length; i++) {
    const c = faceConnector(P, i), ref = faceRef(P, i), one = (r, id) => { const f = newFeature(d, 'plane', { id, ref: r }); d.features.push(f); const F = K.regen(d).frames[id]; d.features.pop(); K.regen(d); return F; };
    near(dot(one(ref, 'pa' + i).n, c.z), 1, 1e-6, 'face ' + i);
    const old = Object.assign({}, ref); delete old.out;
    if (dot(one(old, 'pb' + i).n, c.z) < 0) mirroredIn++;
  }
  assert.ok(mirroredIn > 0, 'a mirrored face looks in without it');
  // the end, 12 × 8, extruded 5 as a part of its own: 480, beyond the end
  const end = [...P.faceKinds.keys()].find(i => faceConnector(P, i).z[2] > 0.99);
  d.features.push(newFeature(d, 'extrude', { faces: [faceRef(P, end)], op: 'new', depth: '5' }));
  const q = K.regen(d).parts.pop(); near(q.volume, 480, 1e-6); near(q.bbox[0][2], 7, 1e-6); near(q.bbox[1][2], 12, 1e-6);
});

test('what is measured of a face is the way out of the part, and the side a face is on is asked the way its sketch goes (CB-110)', () => {
  let d = block(), p = K.regen(d).parts[0];
  const e = p.edgeKinds.findIndex((k, i) => { const c = edgeConnector(p, i); return Math.abs(c.z[1]) > 0.99 && Math.abs(c.o[0] - 40) < 1e-6 && Math.abs(c.o[2] - 10) < 1e-6; });
  d.features.push(newFeature(d, 'chamfer', { edges: K.refs([{ part: p.id, kind: 'edge', index: e }]), distance: '5' }));
  p = K.regen(d).parts[0];
  for (let i = 0; i < p.faceKinds.length; i++) near(dot(K.measure([{ part: p.id, kind: 'face', index: i }]).items[0].normal, faceConnector(p, i).z), 1, 1e-6, 'face ' + i);
  // a block with a corner off is convex: every other face is behind each
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) if (i !== j) assert.ok(K.sideOf(faceRef(p, i), faceRef(p, j)) < 0, i + ' ' + j);
});

test('out is kept only on a face and only as true; a reference from before gains none (CB-110)', () => {
  const ref = { kind: 'face', part: 'p', names: ['a.end'], pt: [0, 0, 0], type: 'plane' }, of = out => Object.assign({}, ref, out === undefined ? {} : { out });
  for (const [v, kept] of [[undefined, false], [true, true], [false, false], ['true', false], [1, false], [null, false], [{}, false]]) {
    const r = [normFeature({ type: 'sketch', plane: of(v) }, 0).plane, normFeature({ type: 'plane', ref: of(v) }, 0).ref, normFeature({ type: 'extrude', upto: of(v), faces: [of(v)] }, 0)];
    for (const x of [r[0], r[1], r[2].upto, r[2].faces[0]]) assert.deepEqual(x, kept ? of(true) : ref);
  }
  assert.equal('out' in normFeature({ type: 'fillet', edges: [{ kind: 'edge', part: 'p', faces: ['a', 'b'], names: ['a'], pt: [0, 0, 0], out: true }] }, 0).edges[0], false);
});

/* ---------- a Linear pattern's second direction (CB-21) ---------- */
function grid(more) {
  const d = block(100, 100, 5), up = newFeature(d, 'plane', { offset: '5' }), s = pointsSketch(d, [[5, 5]], { feature: up.id }), h = newFeature(d, 'hole', { sketch: s.id, dia: '4', end: 'through' });
  const f = newFeature(d, 'lpattern', Object.assign({ items: [h.id], count: '10', spacing: '10' }, more));
  d.features.push(up, s, h, f);
  return { d, f, h };
}
const hole = 4 * Math.PI * 5;
test('a 10 × 10 grid of holes is one Linear pattern (CB-21)', () => {
  const out = K.regen(grid({ two: true, dir2: 'y', count2: '10', spacing2: '10' }).d);
  assert.ok(okAll(out), JSON.stringify(errorsOf(out)));
  assert.equal(out.parts.length, 1); near(volume(out), 50000 - 100 * hole, 1e-2);
  assert.equal(out.parts[0].faceNames.length, 106, 'six sides and a hundred holes');
});
test('the first direction’s copies keep their names when the second is switched on, and each other copy its own when a count changes (CB-21)', () => {
  const { d: g, f: lp } = grid({ count: '3' }), names = m => new Set(K.regen(Object.assign({}, g, { features: g.features.map(x => (x === lp ? Object.assign({}, lp, m) : x)) })).parts[0].faceNames.flat());
  const one = names({}), two = names({ two: true, count2: '2', spacing2: '10' }), more = names({ two: true, count: '5', count2: '4', spacing2: '10' });
  for (const n of one) assert.ok(two.has(n), n);
  for (const n of two) assert.ok(more.has(n), n);
  assert.equal(two.size, one.size + 3); assert.equal(more.size, one.size - 3 + 20);
  // parts as well: the first's 1, 2; then 0x1, 1x1, 2x1
  const d = block(4, 4, 4), b = d.features[1], f = newFeature(d, 'lpattern', { of: 'parts', items: [b.id], count: '3', spacing: '10', two: true, dir2: 'z', count2: '2', spacing2: '10' });
  d.features.push(f);
  const P = K.regen(d).parts; assert.deepEqual(P.map(p => p.id.replace(b.id, 'B').replace(f.id, 'L')), ['B', 'B~L.1', 'B~L.2', 'B~L.0x1', 'B~L.1x1', 'B~L.2x1']);
  near(volume({ parts: P }), 6 * 64, 1e-6); assert.deepEqual(P[5].bbox.map(q => q.map(x => Math.round(x * 1e6) / 1e6 + 0)), [[20, 0, 10], [24, 4, 14]]);
});
test('the second direction: the other way, along an edge, both ways along one line; what is said when it cannot be (CB-21)', () => {
  // two ways along x from the middle: 3 one way and 3 the other are 5 in all, none twice
  const d = block(4, 4, 4), b = d.features[1], f = newFeature(d, 'lpattern', { of: 'parts', items: [b.id], count: '3', spacing: '10', two: true, dir2: 'x', flip2: true, count2: '3', spacing2: '10' });
  d.features.push(f);
  let P = K.regen(d).parts; assert.deepEqual(P.map(p => Math.round(p.bbox[0][0]) + 0).sort((x, y) => x - y), [-20, -10, 0, 10, 20]);
  // along an edge of the block that runs up
  const p0 = K.regen(Object.assign({}, d, { features: d.features.slice(0, 2) })).parts[0], up = p0.edgeKinds.findIndex((k, i) => Math.abs(edgeConnector(p0, i).z[2]) > 0.99), ref = K.refs([{ part: p0.id, kind: 'edge', index: up }])[0];
  Object.assign(f, { dirRef2: ref, flip2: false, count: '2', count2: '2' });
  P = K.regen(d).parts; assert.equal(P.length, 4); assert.deepEqual([...new Set(P.map(p => Math.abs(Math.round(p.bbox[0][2]))))], [0, 10]);
  assert.ok(featureUses(f).has ? featureUses(f).has(b.id) : [...featureUses(f)].includes(b.id));
  const says = m => errorsOf(K.regen(grid(m).d)).join();
  assert.match(says({ two: true, count: '30', spacing: '1', count2: '30', spacing2: '1' }), /500 or fewer in all: these are 900/);
  assert.match(says({ two: true, count2: '0' }), /the second instances must be from 1 to 500/);
  assert.match(says({ count: '0' }), /the instances must be from 1 to 500/);
  assert.match(says({ two: true, spacing2: 'wide' }), /Second spacing/);
});
test('a pattern of one row gains no field; a second direction’s broken values are put right (CB-21)', () => {
  const one = normFeature({ id: 'f', type: 'lpattern', name: 'L', items: ['a'] }, 0), keys = ['id', 'type', 'name', 'of', 'items', 'dir', 'dirRef', 'flip', 'count', 'spacing'];
  assert.deepEqual(Object.keys(one), keys);
  for (const two of [undefined, false, 'yes', 1, null]) assert.deepEqual(normFeature(Object.assign({}, one, { two, dir2: 'z', count2: '9' }), 0), one);
  assert.deepEqual(normFeature(Object.assign({}, one, { two: true, dir2: 'w', dirRef2: 'x', flip2: 'no', count2: {}, spacing2: null }), 0), Object.assign({}, one, { two: true, dir2: 'y', dirRef2: null, flip2: false, count2: '3', spacing2: '20 mm' }));
  assert.equal('two' in normFeature({ type: 'cpattern', two: true }, 0), false);
  const { d } = grid({ two: true, dir2: 'z', count2: '4', spacing2: '7 mm' }), back = normDoc(JSON.parse(JSON.stringify(normDoc(d))));
  assert.deepEqual(back.features[5], normDoc(d).features[5]); assert.equal(back.features[5].spacing2, '7 mm');
});

/* ---------- where a dimension's value stands (CB-47) ---------- */
test('a dimension’s place is kept when it has one, and none is made for one without (CB-47)', () => {
  const ents = [{ id: 'l', t: 'line', a: [0, 0], b: [10, 0] }], dim = o => normDims([Object.assign({ id: 'd', t: 'len', r: [{ e: 'l' }], v: 10, x: '10' }, o)], ents)[0];
  assert.equal('off' in dim({}), false); assert.deepEqual(dim({ off: [3, -4] }).off, [3, -4]);
  for (const off of [[1], null, {}, 5]) assert.equal('off' in dim({ off }), false, JSON.stringify(off));
  assert.deepEqual(dim({ off: ['a', 2] }).off, [0, 2]);
});

/* ---------- a spline runs on from an end (CB-96) ---------- */
const A1 = () => ({ id: 'a', t: 'arc', c: [0, 0], r: 10, a0: 0, a1: 90 }), L1 = () => ({ id: 'l', t: 'line', a: [-20, 0], b: [0, 0] });
/* the way a spline leaves its end, on the way the shape it starts from runs out there: 1 straight on, -1 doubled back */
const on = (sp, first, w) => { const A = splineEnd(sp, first), s = first ? 1 : -1, L = Math.hypot(...A.t) * Math.hypot(...w); return s * (A.t[0] * w[0] + A.t[1] * w[1]) / L; };
test('a new Tangent or Curvature from an arc’s or a line’s own end leaves straight on, however it was drawn (CB-96)', () => {
  // [the shape, its end, where that is, the way it runs out there]
  const cases = [[A1, 'p1', [0, 10], [-1, 0]], [A1, 'p0', [10, 0], [0, -1]], [L1, 'b', [0, 0], [1, 0]], [L1, 'a', [-20, 0], [-1, 0]]];
  let cusps = 0, loops = 0;
  for (const [shape, end, p, w] of cases) for (const t of ['tangent', 'curvature']) for (const cv of [false, true]) for (const first of [true, false]) for (const deg of [180, 170, 120, 60, 0, -60, -120, -170]) {
    const o = shape(), c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180), u = [w[0] * c - w[1] * s, w[0] * s + w[1] * c], n = [-u[1], u[0]];
    const pts = [[0, 0], [8, 1], [16, -2], [26, 3]].map(q => [p[0] + u[0] * q[0] + n[0] * q[1], p[1] + u[1] * q[0] + n[1] * q[1]]);
    if (!first) pts.reverse();
    const make = flag => {
      const sp = Object.assign({ id: 's', t: 'spline', pts: pts.map(q => q.slice()) }, cv ? { cv: true } : {}), k = first ? 'q0' : 'q3', r = () => [{ e: 's', k }, { e: o.id }], x = flag ? { end } : {};
      const sk = { ents: [shape(), sp], cons: [{ id: 'j', t: 'coincident', r: [{ e: 's', k }, { e: o.id, k: end }] }, { id: 'fx', t: 'fix', r: [{ e: o.id, k: end }], at: p.slice() }], dims: [] };
      const got = addCons(sk, [Object.assign({ id: 'c1', t: 'tangent', r: r() }, x)].concat(t === 'curvature' ? [{ id: 'c2', t: 'curvature', r: r() }] : []));
      const arc = sk.ents[0], E = splineEnd(sk.ents[1], first), way = arc.t === 'arc' ? (end === 'p1' ? [-(E.p[1] - arc.c[1]), E.p[0] - arc.c[0]] : [E.p[1] - arc.c[1], -(E.p[0] - arc.c[0])]) : (end === 'b' ? [arc.b[0] - arc.a[0], arc.b[1] - arc.a[1]] : [arc.a[0] - arc.b[0], arc.a[1] - arc.b[1]]);
      return { got, sk, d: on(sk.ents[1], first, way) };
    }, say = [o.t, end, t, cv, first, deg].join(' ');
    assert.equal(endNear(o, p, 0.01), end);
    const r = make(true);
    // (one drawn well back over the shape that could only run straight on by crossing itself is refused, and left as it was: CB-207)
    if (r.got.why === 'loop') { loops++; assert.ok(Math.abs(deg) >= 120, say); assert.deepEqual(r.sk.ents[1].pts, pts, say); assert.equal(r.sk.cons.length, 2, say); continue; }
    assert.ok(r.got.ok, say + JSON.stringify(r.got)); near(r.d, 1, 1e-6, say);
    if (make(false).d < 0) cusps++;
  }
  assert.ok(cusps > 0, 'without it some double back'); assert.ok(loops <= 12, loops + ' of 256 refused');
});
test('a Curvature added over a Tangent from before turns the spline the right way; dragged about, it stays so (CB-96)', () => {
  const r = [{ e: 's', k: 'q0' }, { e: 'a' }], sk = { ents: [A1(), { id: 's', t: 'spline', pts: [[0, 10], [9, 10.4], [14, 18], [25, 20]] }], cons: [{ id: 'j', t: 'coincident', r: [{ e: 's', k: 'q0' }, { e: 'a', k: 'p1' }] }], dims: [] };
  assert.ok(addCons(sk, [{ id: 't', t: 'tangent', r }]).ok); assert.ok(on(sk.ents[1], true, [-1, 0]) < 0, 'doubled back');
  assert.ok(addCons(sk, [{ id: 'k', t: 'curvature', r, end: 'p1' }]).ok);
  const way = () => { const E = splineEnd(sk.ents[1], true), c = sk.ents[0].c; return on(sk.ents[1], true, [-(E.p[1] - c[1]), E.p[0] - c[0]]); };
  near(way(), 1, 1e-6);
  // its next point dragged right round the arc's end and back, a step at a time
  let waited = 0;
  for (const only of [false, true]) {
    if (only) sk.cons = sk.cons.filter(c => c.t !== 'curvature').map(c => (c.t === 'tangent' ? Object.assign({}, c, { end: 'p1' }) : c));
    let at = sk.ents[1].pts[1].slice();
    for (const q of [[-14, 2], [4, 3], [12, 14], [3, 25], [-9, 12], [-14, 16]]) {
      for (let k = 1; k <= 20; k++) if (!dragSketch(sk.ents, sk.cons, sk.dims, [{ r: { e: 's', k: 'q1' }, to: [0, 1].map(i => at[i] + (q[i] - at[i]) * k / 20) }])) waited++;
      at = q;
      near(way(), 1, 1e-6, String(q)); assert.ok(solveSketch(JSON.parse(JSON.stringify(sk.ents)), sk.cons, sk.dims).err < 1e-6); assert.ok(sk.ents[0].r > 0.5 && Math.hypot(...[0, 1].map(i => sk.ents[1].pts[1][i] - sk.ents[1].pts[0][i])) > 0.01, 'nothing shrunk away at ' + q);
    }
    near(sk.ents[1].pts[1][0], -14, 0.5, 'it follows the pointer again');
  }
  assert.ok(waited > 0, 'some of it could not be followed');
});
test('end is kept only where it means something; a constraint from before has none (CB-96)', () => {
  const ents = [A1(), L1(), { id: 's', t: 'spline', pts: [[0, 10], [5, 12], [9, 9]] }, { id: 'c', t: 'circle', c: [0, 0], r: 3 }], c = (t, o, end, k = 'q0') => normCons([Object.assign({ id: 'x', t, r: [{ e: 's', k }, { e: o }] }, end === undefined ? {} : { end })], ents)[0];
  for (const t of ['tangent', 'curvature']) {
    assert.equal(c(t, 'a', 'p1').end, 'p1'); assert.equal(c(t, 'l', 'a').end, 'a'); assert.equal('end' in c(t, 'a'), false);
    for (const [o, e] of [['a', 'a'], ['l', 'p0'], ['a', 5], ['a', null], ['c', 'p0']]) { const n = c(t, o, e); assert.ok(!n || !('end' in n), t + o + e); }
  }
  const n = normCons([{ id: 'x', t: 'tangent', r: [{ e: 'l' }, { e: 'a' }], end: 'p0' }, { id: 'y', t: 'horizontal', r: [{ e: 'l' }], end: 'a' }], ents); assert.ok(n.every(x => !('end' in x)));
});
