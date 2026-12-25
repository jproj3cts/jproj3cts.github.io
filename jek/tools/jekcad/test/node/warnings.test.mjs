/* What a feature says when it did not do what it looks like it did: a tool that comes out empty is an error; a hole
   that is no hole, or a revolve of no volume, a warning, the part left as it is. And how the parts are drawn. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { circleSketch, errorsOf, kernel, newDoc, newFeature, okAll, pointsSketch, rectSketch } from './helpers.mjs';
import { edgeConnector, faceConnector, onEdge } from '../../src/core/assembly.js';
import { rectEnts } from '../../src/core/sketch-tools.js';

const K = await kernel();
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, (what || '') + ' ' + a + ' is not ' + b);
/* a block w × h × t standing on the top plane, and the plane at its top face */
function block(w = 40, h = 20, t = 10) {
  const d = newDoc(), s = rectSketch(d, w, h);
  d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], depth: String(t) }));
  const top = newFeature(d, 'plane', { offset: String(t) }); d.features.push(top);
  return { d, s, top: { feature: top.id } };
}
const holeOn = (d, pts, plane, more) => { const s = pointsSketch(d, pts, plane); d.features.push(s, newFeature(d, 'hole', Object.assign({ sketch: s.id, dia: '5' }, more))); return K.regen(d); };
const said = out => (out.features[out.features.length - 1].info || {}).warn || '';

test('an extrude up to a face it already stands at makes nothing, and says so', () => {
  const { d } = block(30, 30, 30), out0 = K.regen(d), p = out0.parts[0], face = p.faceGroups.length / 2;
  let ref = null; for (let i = 0; i < face; i++) { const c = faceConnector(p, i); if (c && c.z[2] > 0.99) ref = K.refs([{ part: p.id, kind: 'face', index: i }])[0]; }
  const pl = newFeature(d, 'plane', { offset: '45' }), s = rectSketch(d, 10, 10, { feature: pl.id }), f = newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], end: 'upto', upto: ref, op: 'add' });
  d.features.push(pl, s, f);
  const out = K.regen(d);
  assert.match(errorsOf(out).join(), /makes nothing/);
  near(out.parts[0].volume, 27000, 1e-3);
  // the other way there is something to make
  f.flip = true;
  assert.ok(okAll(K.regen(d)));
});
test('an intersect with nothing keeps nothing of the part, as in parts saved before, and is warned of', () => {
  const { d } = block(30, 30, 30), out0 = K.regen(d), p = out0.parts[0];
  let ref = null; for (let i = 0; i < p.faceGroups.length / 2; i++) { const c = faceConnector(p, i); if (c && c.z[2] > 0.99) ref = K.refs([{ part: p.id, kind: 'face', index: i }])[0]; }
  const pl = newFeature(d, 'plane', { offset: '45' }), s = rectSketch(d, 10, 10, { feature: pl.id });
  d.features.push(pl, s, newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], end: 'upto', upto: ref, op: 'intersect' }));
  const out = K.regen(d);
  assert.ok(okAll(out)); assert.equal(out.parts.length, 0); assert.match(said(out), /keeps nothing/);
});
test('a hole that goes away from the part is warned of, and the part left as it was made', () => {
  const { d, top } = block();
  const out = holeOn(d, [[20, 10]], { std: 'top' });
  assert.ok(okAll(out));
  assert.match(said(out), /^The hole removes next to nothing/);
  near(out.parts[0].volume, 8000 - Math.PI * 6.25, 1e-3, 'the same shape as ever');
  // on the top face it goes through, with nothing to say
  const b = block(), good = holeOn(b.d, [[20, 10]], b.top);
  near(good.parts[0].volume, 8000 - Math.PI * 62.5, 1e-3); assert.equal(said(good), '');
  const c = block(), some = holeOn(c.d, [[20, 10], [30, 10], [80, 10]], c.top);
  assert.match(said(some), /^1 of the 3 holes removes next to nothing/);
  void top;
});
test('a through hole with part of the model above its sketch is warned of; one beside a wall is not', () => {
  const { d } = block(), pl = newFeature(d, 'plane', { offset: '6' }); d.features.push(pl);
  assert.match(said(holeOn(d, [[20, 10]], { feature: pl.id })), /^The hole does not go all the way through/);
  // blind on purpose
  const b = block(); assert.equal(said(holeOn(b.d, [[20, 10]], b.top, { end: 'blind', depth: '4' })), '');
  for (const kind of [{ kind: 'cbore', cbDia: '9', cbDepth: '3' }, { kind: 'csink', csDia: '10', csAngle: '90' }]) {
    const c = block(); assert.equal(said(holeOn(c.d, [[20, 10]], c.top, kind)), '', kind.kind);
    const e = block(); assert.match(said(holeOn(e.d, [[20, 10]], { std: 'top' }, kind)), /next to nothing/, kind.kind);
  }
  // a step standing on the block, the hole's edge just under it
  const w = block(), s2 = rectSketch(w.d, 10, 20, w.top); w.d.features.push(s2, newFeature(w.d, 'extrude', { sketch: s2.id, regions: [[1, 1]], depth: '10' }));
  const step = holeOn(w.d, [[12, 10]], w.top); assert.ok(okAll(step)); assert.equal(said(step), '');
});
test('a revolve about a line through the middle of its shape is warned of', () => {
  const d = newDoc(), r = rectEnts([0, 0], [10, 5], true), s = newFeature(d, 'sketch', { plane: { std: 'front' }, ents: r.ents, cons: r.cons }), dia = r.ents.find(e => e.k);
  const f = newFeature(d, 'revolve', { sketch: s.id, regions: [[1, 1]], axis: { e: dia.id } }); d.features.push(s, f);
  const out = K.regen(d); assert.ok(okAll(out)); assert.match(said(out), /makes no volume/); assert.equal(out.parts.length, 1);
  f.axis = { e: r.ents[0].id }; const good = K.regen(d); assert.equal(said(good), ''); near(good.parts[0].volume, Math.PI * 100 * 20, 1e-2);
});
test('a feature whose sketch or plane was deleted says so; one after the rollback bar, or failed, says that', () => {
  const { d, s } = block(); d.features = d.features.filter(f => f !== s);
  assert.match(errorsOf(K.regen(d)).join(), /its sketch was deleted: choose another/);
  const b = block(), sk = rectSketch(b.d, 5, 5, { feature: 'nothere' }); b.d.features.push(sk);
  assert.match(errorsOf(K.regen(b.d)).join(), /its plane was deleted/);
  const c = block(); c.d.features.reverse();
  assert.match(errorsOf(K.regen(c.d)).join(), /it failed, or is after the rollback bar/);
});
test('the largest fillet that fits is given to three figures', () => {
  const { d } = block(50, 30, 20), p = K.regen(d).parts[0], js = [];
  p.edgeKinds.forEach((k, j) => { const c = edgeConnector(p, j); if (c && Math.abs(c.z[2]) > 0.99) js.push(j); });
  const refs = K.refs(js.slice(0, 3).map(index => ({ part: p.id, kind: 'edge', index }))), f = newFeature(d, 'fillet', { edges: refs, radius: '40' }); d.features.push(f);
  const m = /Up to about ([\d.]+) mm/.exec(errorsOf(K.regen(d)).join());
  assert.ok(m, errorsOf(K.regen(d)).join());
  assert.ok(+m[1] >= 14.8 && +m[1] <= 15, m[1]);
  f.radius = m[1]; assert.ok(okAll(K.regen(d)), 'and it fits');
});
test('round edges are drawn in a hundred steps, their flat faces filled to the same points, and the numbers unmoved', () => {
  const d = newDoc(), c = circleSketch(d, [0, 0], 25), f = newFeature(d, 'extrude', { sketch: c.id, regions: [[0, 0]], depth: '10' }); d.features.push(c, f);
  const p = K.regen(d).parts[0];
  p.edgeKinds.forEach((k, j) => { if (k === 'circle') assert.ok(p.edgeGroups[2 * j + 1] >= 90, p.edgeGroups[2 * j + 1] + ' steps'); });
  for (let k = 0; k < p.seg.length; k += 6) assert.ok(Math.hypot(p.seg[k] - p.seg[k + 3], p.seg[k + 1] - p.seg[k + 4], p.seg[k + 2] - p.seg[k + 5]) > 1e-6, 'no step of no length');
  let vol = 0; const V = i => [p.pos[3 * i], p.pos[3 * i + 1], p.pos[3 * i + 2]];
  const rims = new Set(); for (let k = 0; k < p.seg.length; k += 3) rims.add([p.seg[k], p.seg[k + 1], p.seg[k + 2]].map(v => v.toFixed(4)).join());
  p.faceKinds.forEach((kd, i) => {
    for (let k = p.faceGroups[2 * i]; k < p.faceGroups[2 * i] + p.faceGroups[2 * i + 1]; k += 3) {
      const [a, b, e] = [V(p.idx[k]), V(p.idx[k + 1]), V(p.idx[k + 2])];
      vol += (a[0] * (b[1] * e[2] - b[2] * e[1]) + a[1] * (b[2] * e[0] - b[0] * e[2]) + a[2] * (b[0] * e[1] - b[1] * e[0])) / 6;
      if (kd === 'plane') for (const q of [a, b, e]) assert.ok(rims.has(q.map(v => v.toFixed(4)).join()), 'a corner on the edge as drawn');
    }
  });
  near(vol, Math.PI * 625 * 10, 25, 'the mesh closed, every face outwards');
});
test('every flat face is drawn outwards, a chamfer’s on either side among them', () => {
  const { d } = block(), p = K.regen(d).parts[0];
  d.features.push(newFeature(d, 'chamfer', { edges: K.refs(p.edgeKinds.map((k, index) => ({ part: p.id, kind: 'edge', index }))), distance: '2' }));
  const q = K.regen(d).parts[0], mid = [20, 10, 5];
  assert.equal(q.faceKinds.length, 26);
  q.faceKinds.forEach((k, i) => { const c = faceConnector(q, i); assert.ok(c.z.reduce((s, z, j) => s + z * (c.o[j] - mid[j]), 0) > 0, 'face ' + i + ' faces out'); });
});
test('the pieces of one smooth surface are marked, so no line is drawn between them; a corner is not', () => {
  const d = newDoc(), el = { id: 'el', t: 'ellipse', c: [0, 0], rx: 20, ry: 9, rot: 20 }, s = newFeature(d, 'sketch', { plane: { std: 'top' }, ents: [el], cons: [], dims: [] }), f = newFeature(d, 'extrude', { sketch: s.id, regions: [[0, 0]], depth: '10' }); d.features.push(s, f);
  const p = K.regen(d).parts[0], sides = p.faceKinds.filter(k => k === 'surface').length;
  assert.ok(sides > 4); assert.equal(p.edgeSoft.reduce((a, b) => a + b, 0), sides);
  // cut in half: the two sharp corners at the cut stay
  el.id = 'el'; const L = { id: 'ln', t: 'line', a: [-30, 0], b: [30, 0] }; s.ents = [el, L]; f.regions = [[0, 3]];
  const h = K.regen(d).parts[0];
  h.edgeFaces.forEach((fs, j) => { if (fs.some(i => h.faceKinds[i] === 'plane')) assert.equal(h.edgeSoft[j], 0); });
  assert.ok(h.edgeSoft.some(x => x));
  // a mate made anywhere along a smooth edge keeps its place; one off the edge does not
  const j = p.edgeKinds.findIndex((k, i) => k === 'curve' && !p.edgeSoft[i]), a = 6 * (p.edgeGroups[2 * j] + 1), o = [0, 1, 2].map(i => p.seg[a + i] * 0.7 + p.seg[a + 3 + i] * 0.3), z = [0, 1, 2].map(i => p.seg[a + 3 + i] - p.seg[a + i]), l = Math.hypot(...z);
  assert.ok(onEdge(p, j, o, z.map(v => v / l))); assert.ok(!onEdge(p, j, [o[0], o[1], o[2] + 0.2], z.map(v => v / l))); assert.ok(!onEdge(p, j, o, [0, 0, 1]));
});
test('points in one spot are named as such, not blamed on the plane (CB-137)', () => {
  const b = block();
  assert.equal(said(holeOn(b.d, [[10, 10], [10, 10], [30, 10], [30, 10]], b.top)), '2 of the 4 points are in the same spot as another, and make no holes of their own: delete them from the sketch');
  const c = block(), away = said(holeOn(c.d, [[10, 10], [10, 10], [80, 10]], c.top));
  assert.match(away, /^1 of the 3 points is in the same spot.*\. 1 of the 2 holes removes next to nothing/);
});
test('a hole where an earlier Hole has drilled says so (CB-144)', () => {
  const b = block(); holeOn(b.d, [[10, 10], [30, 10]], b.top);
  const s = b.d.features.find(f => f.type === 'sketch' && f.ents[0].t === 'point');
  const f = newFeature(b.d, 'hole', { sketch: s.id }); b.d.features.push(f);
  for (const dia of ['5', '4']) { f.dia = dia; assert.match(said(K.regen(b.d)), /^All 2 holes are already drilled by Hole 1\. /, dia); }
  // the same place by another sketch, and one place that is new
  const c = block(); holeOn(c.d, [[10, 10]], c.top);
  assert.match(said(holeOn(c.d, [[10, 10], [30, 10]], c.top)), /^1 of the 2 holes is already drilled by Hole 1\. /);
  // a wider one there takes something away
  const e = block(); holeOn(e.d, [[10, 10]], e.top); assert.equal(said(holeOn(e.d, [[10, 10]], e.top, { dia: '8' })), '');
});
test('a feature that leaves nothing of a part says which part, and makes what it made (CB-139)', () => {
  const nothing = (out, re) => { assert.ok(okAll(out), errorsOf(out).join()); assert.equal(out.parts.length, 0); assert.match(said(out), re || /^It leaves nothing of Part 1$/); };
  const b = block(); nothing(holeOn(b.d, [[20, 10]], b.top, { dia: '60' }));
  const c = block(), s = circleSketch(c.d, [20, 10], 40), cut = newFeature(c.d, 'extrude', { sketch: s.id, regions: [[20, 10]], op: 'remove', end: 'through', flip: true });
  c.d.parts[K.regen(c.d).parts[0].id] = { name: 'Base' }; c.d.features.push(s, cut);
  nothing(K.regen(c.d), /^It leaves nothing of Base$/);
  // an intersect beside the part, and a Boolean
  const e = block(), t = circleSketch(e.d, [100, 5], 3), f = newFeature(e.d, 'extrude', { sketch: t.id, regions: [[100, 5]], op: 'intersect' }); e.d.features.push(t, f); nothing(K.regen(e.d));
  f.op = 'new'; const two = K.regen(e.d).parts.map(p => p.id); e.d.features.push(newFeature(e.d, 'boolean', { op: 'intersect', targets: [two[0]], tools: [two[1]] })); nothing(K.regen(e.d));
  // and a pattern of a cut, whose copy takes the other part
  const g = block(10, 10, 10), s2 = circleSketch(g.d, [30, 5], 4), n = newFeature(g.d, 'extrude', { sketch: s2.id, regions: [[30, 5]], op: 'new' }), s3 = circleSketch(g.d, [5, 5], 9), big = newFeature(g.d, 'extrude', { sketch: s3.id, regions: [[5, 5]], op: 'remove', end: 'through', flip: true });
  g.d.features.push(s2, n, s3, big); const one = K.regen(g.d); assert.equal(one.parts.length, 1); assert.match(said(one), /^It leaves nothing of Part 1$/);
  g.d.features.push(newFeature(g.d, 'lpattern', { items: [big.id], count: '2', spacing: '25' })); nothing(K.regen(g.d));
});
test('a saved extrude with a draft past 90° still builds as it did (CB-139)', () => {
  const { d } = block(), ex = d.features.find(f => f.type === 'extrude'); ex.draft = '1000000000 deg'; const out = K.regen(d);
  assert.ok(okAll(out), errorsOf(out).join()); assert.equal(out.parts.length, 1);
});
test('a feature whose sketch or plane is suppressed names it and says so (CB-147)', () => {
  const { d, s } = block(); s.suppressed = true;
  assert.match(errorsOf(K.regen(d)).join(), /its sketch “Sketch 1” is suppressed: unsuppress it, or choose another/);
  const b = block(), pl = b.d.features.find(f => f.type === 'plane'); pl.suppressed = true; b.d.features.push(rectSketch(b.d, 5, 5, { feature: pl.id }));
  assert.match(errorsOf(K.regen(b.d)).join(), /its plane “Plane 1” is suppressed/);
});
test('a fillet far too big for the part is told the largest that fits (CB-147)', () => {
  const { d } = block(40, 30, 10), p = K.regen(d).parts[0], index = p.edgeKinds.findIndex((k, j) => { const c = edgeConnector(p, j); return c && Math.abs(c.z[2]) > 0.99; });
  const f = newFeature(d, 'fillet', { edges: K.refs([{ part: p.id, kind: 'edge', index }]), radius: '1000000000' }); d.features.push(f);
  const m = /too big for these edges\. Up to about ([\d.]+) mm fits/.exec(errorsOf(K.regen(d)).join());
  assert.ok(m, errorsOf(K.regen(d)).join()); f.radius = m[1]; assert.ok(okAll(K.regen(d)), 'and it fits');
});
