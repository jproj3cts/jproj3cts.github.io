/* A feature that adds nothing to the parts it is for, or takes nothing from them, says so and leaves them as they were (CB-110);
   and which side of a sketch's plane a face is on (CB-109). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { circleSketch, kernel, newDoc, newFeature, okAll, rectSketch } from './helpers.mjs';
import { edgeConnector, faceConnector } from '../../src/core/assembly.js';

const K = await kernel();
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, a + ' is not ' + b);
const said = out => (out.features[out.features.length - 1].info || {}).warn || '';
const volume = out => out.parts.reduce((s, p) => s + p.volume, 0);
/* a block 40 × 20 × 10 on the top plane, and a plane at its top */
function block() {
  const d = newDoc(), s = rectSketch(d, 40, 20), top = newFeature(d, 'plane', { offset: '10' });
  d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], depth: '10' }), top);
  return { d, top: { feature: top.id } };
}
/* a circle on a plane, extruded: what comes out */
function round(plane, more, at = [20, 10]) {
  const { d, top } = block(), c = circleSketch(d, at, 2, plane === 'top' ? top : plane), f = newFeature(d, 'extrude', Object.assign({ sketch: c.id, regions: [at], depth: '3' }, more));
  d.features.push(c, f);
  return { d, f, run: () => K.regen(d) };
}

test('an extrude the wrong way adds or removes nothing, and says which way to try; the other way it does its work', () => {
  const cyl = Math.PI * 4 * 3;
  for (const [plane, op, depth, v, warn] of [[{ std: 'top' }, 'add', '3', 8000, /^It adds nothing.*a depth below 0$/], [{ std: 'top' }, 'add', '-3', 8000 + cyl], ['top', 'add', '3', 8000 + cyl],
    [{ std: 'top' }, 'remove', '3', 8000, /^It removes nothing.*a depth below 0$/], [{ std: 'top' }, 'remove', '-3', 8000 - cyl], ['top', 'remove', '3', 8000 - cyl]]) {
    const out = round(plane, { op, depth }).run();
    assert.ok(okAll(out)); near(volume(out), v, 1e-3);
    if (warn) assert.match(said(out), warn, op + ' ' + depth); else assert.equal(said(out), '', op + ' ' + depth);
  }
  const thr = round({ std: 'top' }, { op: 'remove', end: 'through' });
  assert.match(said(thr.run()), /try Opposite direction$/);
  thr.f.flip = true; const out = thr.run(); assert.equal(said(out), ''); near(volume(out), 8000 - Math.PI * 40, 1e-3);
  assert.match(said(round({ std: 'top' }, { op: 'add', end: 'symmetric', depth: '2' }).run()), /^$/);
  assert.match(said(round('top', { op: 'remove', end: 'symmetric' }, [80, 80]).run()), /It may be in the wrong place/);
});
test('on a chamfer whose face looks into the part, an extrude that changes nothing is warned of', () => {
  const { d } = block(), p = K.regen(d).parts[0], j = p.edgeKinds.findIndex((k, i) => { const c = edgeConnector(p, i); return c && Math.abs(c.z[1]) > 0.99 && Math.abs(c.o[0] - 40) < 1e-6 && Math.abs(c.o[2] - 10) < 1e-6; });
  d.features.push(newFeature(d, 'chamfer', { edges: K.refs([{ part: p.id, kind: 'edge', index: j }]), distance: '6' }));
  const q = K.regen(d).parts[0], i = q.faceKinds.findIndex((k, n) => { const c = faceConnector(q, n); return c && c.z[0] > 0.1 && c.z[2] > 0.1; }), ref = K.refs([{ part: q.id, kind: 'face', index: i }])[0];
  const f = newFeature(d, 'extrude', { faces: [ref], op: 'add', depth: '3' }); d.features.push(f);
  const v0 = q.volume, out = K.regen(d), dv = volume(out) - v0;
  // (which way the kernel has the face look is not asserted: whichever it is, no change without a word)
  assert.ok(okAll(out)); assert.equal(Math.abs(dv) < 1e-6, /^It adds nothing/.test(said(out)), dv + ' ' + said(out));
  f.depth = '-3'; const back = K.regen(d); assert.notEqual(Math.abs(volume(back) - v0) < 1e-6, Math.abs(dv) < 1e-6);
});
test('a revolve, a sweep and a loft that change nothing are warned of; ones that do, and new parts, are not', () => {
  const { d } = block(), c = circleSketch(d, [20, 5], 2, { std: 'front' }), f = newFeature(d, 'revolve', { sketch: c.id, regions: [[20, 5]], axis: 'z', op: 'remove', kind: 'one', angle: '20' });
  d.features.push(c, f);
  assert.equal(said(K.regen(d)), ''); f.flip = true; assert.match(said(K.regen(d)), /^It removes nothing.*Opposite direction$/);
  f.kind = 'full'; f.flip = false; assert.equal(said(K.regen(d)), '');
  const low = newFeature(d, 'plane', { offset: '-20' }), lower = newFeature(d, 'plane', { offset: '-30' }), a = circleSketch(d, [20, 10], 2, { feature: low.id }), b = circleSketch(d, [20, 10], 3, { feature: lower.id });
  d.features.splice(3, 2, low, lower, a, b);
  const loft = newFeature(d, 'loft', { sections: [{ sketch: a.id, regions: [[20, 10]] }, { sketch: b.id, regions: [[20, 10]] }], op: 'remove' }); d.features.push(loft);
  assert.match(said(K.regen(d)), /^It removes nothing.*wrong place/);
  loft.op = 'new'; const out = K.regen(d); assert.equal(said(out), ''); assert.equal(out.parts.length, 2);
  // a sweep down from the top plane, below the block
  const path = newFeature(d, 'sketch', { plane: { std: 'front' }, ents: [{ id: 'pl', t: 'line', a: [20, -20], b: [20, -40] }], cons: [], dims: [] });
  d.features.pop(); d.features.push(path, newFeature(d, 'sweep', { sketch: a.id, regions: [[20, 10]], path: path.id, op: 'remove' }));
  const sw = K.regen(d); assert.ok(okAll(sw), JSON.stringify(sw.features)); assert.match(said(sw), /^It removes nothing/);
});
test('an add inside two parts that touch joins them, and a very small cut is a cut: neither is warned of', () => {
  const { d } = block(), s = rectSketch(d, 10, 20, { std: 'top' }, [40, 0]), n = newFeature(d, 'extrude', { sketch: s.id, regions: [[42, 2]], depth: '10', op: 'new' }); d.features.push(s, n);
  assert.equal(K.regen(d).parts.length, 2);
  const c = circleSketch(d, [40, 10], 2), f = newFeature(d, 'extrude', { sketch: c.id, regions: [[40, 10]], depth: '5', op: 'add' }); d.features.push(c, f);
  const out = K.regen(d); assert.equal(out.parts.length, 1); assert.equal(said(out), '');
  assert.equal(said(round('top', { op: 'remove', depth: '0.001' }).run()), '');
});
test('a cut’s preview says where it starts and which way it goes', () => {
  const { d, f } = round('top', { op: 'remove', depth: '3' }), at = d.features.indexOf(f), w = K.regen(d, { upto: at, preview: { at, feature: f } }).preview.way;
  near(w.o[0], 20, 1e-6); near(w.o[2], 10, 1e-6); assert.deepEqual(w.n.map(Math.round).map(v => v + 0), [0, 0, -1]); assert.equal(w.both, false);
});
test('which side of a sketch a face is on', () => {
  const { d } = block(), pl = newFeature(d, 'plane', { offset: '25' }), c = circleSketch(d, [20, 10], 2, { feature: pl.id }), low = circleSketch(d, [20, 10], 2, { std: 'top' }); d.features.push(pl, c, low);
  const p = K.regen(d).parts[0], ref = K.refs([{ part: p.id, kind: 'face', index: p.faceKinds.findIndex((k, i) => faceConnector(p, i).z[2] > 0.99) }])[0];
  near(K.sideOf(c.id, ref), -15, 1e-6); near(K.sideOf(low.id, ref), 10, 1e-6);
});
