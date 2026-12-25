// Tabs and assemblies (core/assembly.js, and the document's tabs in core/doc.js): the file with one Part Studio as it
// always was and with more as tabs; a connector found on a flat face and on a hole's wall of a kernel-made part; each
// kind of mate solved, and what it leaves free.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kernel, rectSketch, newDoc, newFeature } from './helpers.mjs';
import { normFile, fileData, normDoc } from '../../src/core/doc.js';
import { normAsm, solveMates, dragPoint, faceConnector, edgeConnector, vertexConnector, pickConnector, placed, turned3, qFromEuler, qToEuler, MATE_KINDS, mateStands, slideAxis } from '../../src/core/assembly.js';
import * as ASM from '../../src/core/assembly.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, (what || '') + ' ' + a + ' is not ' + b);
const near3 = (a, b, tol, what) => a.forEach((v, i) => near(v, b[i], tol, (what || '') + ' [' + i + ']'));

test('the document: one Part Studio is written as it always was; tabs make it a version 2 file that reads back the same', () => {
  const d = newDoc(); d.name = 'Bracket'; d.features.push(rectSketch(d, 40, 20));
  const f = normFile(d);
  assert.equal(f.tabs.length, 1); assert.equal(f.tabs[0].kind, 'studio'); assert.equal(f.name, 'Bracket'); assert.equal(f.active, f.tabs[0].id);
  const out = fileData(f);
  assert.equal(out.tabs, undefined, 'no tabs in the file'); assert.equal(out.version, 1); assert.equal(out.name, 'Bracket'); assert.equal(out.features.length, 1);
  assert.equal(JSON.stringify(fileData(normFile(JSON.parse(JSON.stringify(out))))), JSON.stringify(out), 'and it reads back the same');
  // a second studio and an assembly of a part from each
  f.tabs.push(Object.assign(normDoc({}), { id: 't2', kind: 'studio', name: 'Pins' }));
  f.tabs.push(normAsm({ id: 'a1', name: 'Fit', instances: [{ id: 'i1', studio: f.tabs[0].id, part: 'p1', fixed: true }, { id: 'i2', studio: 't2', part: 'p9', p: [1, 2, 3] }, { id: 'i3', studio: 'gone', part: 'x' }],
    mates: [{ t: 'fastened', a: { inst: 'i2', o: [0, 0, 0], z: [0, 0, 2] }, b: { inst: 'i1', o: [0, 0, 10], z: [0, 0, 1] } }, { t: 'welded', a: { inst: 'i1' }, b: { inst: 'i2' } }, { t: 'planar', a: { inst: 'i1' }, b: { inst: 'i1' } }] }));
  const two = fileData(f);
  assert.equal(two.version, 2); assert.equal(two.tabs.length, 3);
  const back = normFile(JSON.parse(JSON.stringify(two)));
  assert.deepEqual(back.tabs.map(t => t.kind + ':' + t.name), ['studio:Part Studio 1', 'studio:Pins', 'assembly:Fit']);
  const A = back.tabs[2];
  assert.deepEqual(A.instances.map(I => I.id), ['i1', 'i2'], 'an instance of a studio that is not there is dropped');
  assert.equal(A.mates.length, 1, 'a mate of no known kind, or of a part with itself, is dropped');
  near3(A.mates[0].a.z, [0, 0, 1], 1e-12, 'a connector’s z is a unit');
  assert.equal(JSON.stringify(normFile(JSON.parse(JSON.stringify(fileData(back))))), JSON.stringify(back));
  // a studio deleted takes its instances and their mates
  back.tabs.splice(1, 1);
  const less = normFile(JSON.parse(JSON.stringify(back)));
  assert.equal(less.tabs[1].instances.length, 1); assert.equal(less.tabs[1].mates.length, 0);
  // a file of assemblies only is given a Part Studio
  assert.equal(normFile({ tabs: [{ kind: 'assembly', name: 'A' }] }).tabs[0].kind, 'studio');
});

test('each kind of mate holds, and leaves free what it should', () => {
  // A fixed; its connector at (20, 10, 10) looking up. B's connector at (5, 5, 0) looking down (its bottom face)
  const mk = t => normAsm({ instances: [{ id: 'A', studio: 's', part: 'p1', fixed: true }, { id: 'B', studio: 's', part: 'p2', p: [30, 5, 40], q: qFromEuler([20, -35, 60]) }],
    mates: [{ t, a: { inst: 'B', o: [5, 5, 0], z: [0, 0, -1], x: [1, 0, 0] }, b: { inst: 'A', o: [20, 10, 10], z: [0, 0, 1], x: [1, 0, 0] } }] });
  for (const t of MATE_KINDS) {
    const a = mk(t), r = solveMates(a), B = a.instances[1], m = a.mates[0], o = placed(B, m.a.o), z = turned3(B, m.a.z), x = turned3(B, m.a.x);
    assert.ok(r.ok, t + ' solves: ' + r.err);
    near3(z, [0, 0, -1], 1e-7, t + ': the faces meet head on');
    near3(a.instances[0].p, [0, 0, 0], 0, 'the fixed part stays');
    if (t === 'fastened' || t === 'revolute') near3(o, [20, 10, 10], 1e-6, t + ': the points meet');
    if (t === 'fastened' || t === 'slider') near3(x, [1, 0, 0], 1e-7, t + ': no turn about the axis');
    if (t === 'slider' || t === 'cylindrical') { near(o[0], 20, 1e-6, t + ' on the axis'); near(o[1], 10, 1e-6); }
    if (t === 'planar') near(o[2], 10, 1e-6, 'on the plane');
    if (t === 'fastened') near3(qToEuler(B.q).map(v => Math.abs(v) < 1e-6 ? 0 : v), [0, 0, 0], 1e-5, 'not turned at all');
  }
  // flip: the same way round instead (B upside down)
  const f = mk('fastened'); f.mates[0].flip = true;
  assert.ok(solveMates(f).ok); near3(turned3(f.instances[1], f.mates[0].a.z), [0, 0, 1], 1e-7, 'flipped');
  // a pull on a slider's part moves it along the axis only
  const s = mk('slider'); solveMates(s);
  solveMates(s, [{ inst: 'B', p: [50, 50, 80], w: 0.05 }]);
  const o2 = placed(s.instances[1], s.mates[0].a.o);
  near(o2[0], 20, 1e-5); near(o2[1], 10, 1e-5); assert.ok(o2[2] > 50, 'slid up towards the pull: ' + o2[2]);
  // two mates that cannot both hold: not ok
  const bad = mk('fastened'); bad.mates.push(Object.assign({}, JSON.parse(JSON.stringify(bad.mates[0])), { id: 'm2', b: { inst: 'A', o: [0, 0, 10], z: [0, 0, 1], x: [1, 0, 0] } }));
  assert.equal(solveMates(bad).ok, false);
  // three parts in a chain, none fixed: the first mate's second part is held, the others come to it
  const ch = normAsm({ instances: [{ id: 'A', studio: 's', part: 'p' }, { id: 'B', studio: 's', part: 'p', p: [9, 9, 9] }, { id: 'C', studio: 's', part: 'p', p: [-7, 3, 2], q: qFromEuler([0, 0, 90]) }],
    mates: [{ t: 'fastened', a: { inst: 'B', o: [0, 0, 0], z: [0, 0, -1] }, b: { inst: 'A', o: [0, 0, 10], z: [0, 0, 1] } }, { t: 'fastened', a: { inst: 'C', o: [0, 0, 0], z: [0, 0, -1] }, b: { inst: 'B', o: [0, 0, 10], z: [0, 0, 1] } }] });
  assert.ok(solveMates(ch).ok);
  near3(ch.instances[0].p, [0, 0, 0], 0); near3(ch.instances[1].p, [0, 0, 10], 1e-6); near3(ch.instances[2].p, [0, 0, 20], 1e-6);
});

test('connectors on a kernel-made part: a flat face’s middle and normal, a hole’s axis; a pin put in the hole by a revolute mate', async () => {
  const K = await kernel(), doc = newDoc(), sk = rectSketch(doc, 40, 20);
  sk.ents.push({ id: 'hole', t: 'circle', c: [30, 10], r: 4 });
  doc.features.push(sk, newFeature(doc, 'extrude', { sketch: sk.id, regions: [[1, 1]], depth: '10', op: 'new' }));
  const pinSk = newFeature(doc, 'sketch', { plane: { std: 'top' }, ents: [{ id: 'pc', t: 'circle', c: [80, 0], r: 4 }], cons: [], dims: [] });
  doc.features.push(pinSk, newFeature(doc, 'extrude', { sketch: pinSk.id, regions: [[80, 0]], depth: '25', op: 'new' }));
  const out = K.regen(doc);
  assert.equal(out.parts.length, 2);
  const plate = out.parts.find(p => Math.abs(p.volume - (8000 - Math.PI * 160)) < 1), pin = out.parts.find(p => p !== plate);
  // the plate's top: the face whose connector looks up at z = 10
  const tops = plate.faceKinds.map((k, i) => (k === 'plane' ? faceConnector(plate, i) : null)).filter(c => c && c.z[2] > 0.99);
  assert.equal(tops.length, 1); near(tops[0].o[2], 10, 1e-6); assert.ok(!tops[0].round);
  // the hole's wall: its axis through (30, 10), along z, half way up
  const hi = plate.faceKinds.findIndex(k => k !== 'plane'), hc = faceConnector(plate, hi);
  assert.ok(hc.round); near3(hc.o, [30, 10, 5], 1e-3, 'the hole’s axis'); near3(hc.z, [0, 0, 1], 1e-6);
  const pi = pin.faceKinds.findIndex(k => k !== 'plane'), pc = faceConnector(pin, pi);
  assert.ok(pc.round); near3(pc.o, [80, 0, 12.5], 1e-3, 'the pin’s axis'); near3(pc.z, [0, 0, 1], 1e-6);
  // the pin's side to the hole's wall, cylindrical: its axis on the hole's, wherever it started
  const asm = normAsm({ instances: [{ id: 'P', studio: 's', part: plate.id, fixed: true }, { id: 'N', studio: 's', part: pin.id, p: [3, -8, 30], q: qFromEuler([70, 20, 0]) }],
    mates: [{ t: 'cylindrical', a: Object.assign({ inst: 'N' }, pc), b: Object.assign({ inst: 'P' }, hc) }] });
  assert.ok(solveMates(asm).ok);
  const N = asm.instances[1], ax = turned3(N, pc.z), on = placed(N, pc.o);
  near3(ax, [0, 0, 1], 1e-7, 'the axes run the same way'); near(on[0], 30, 1e-6); near(on[1], 10, 1e-6);
});

test('the kernel on an assembly: its parts measured where they are put, exported as one STEP file, and found to run into each other', async () => {
  const K = await kernel(), doc = newDoc(), sk = rectSketch(doc, 40, 20);
  doc.features.push(sk, newFeature(doc, 'extrude', { sketch: sk.id, regions: [[1, 1]], depth: '10', op: 'new' }));
  const studio = Object.assign(doc, { id: 'tA', kind: 'studio' });
  const d2 = newDoc(), s2 = rectSketch(d2, 10, 10);
  d2.features.push(s2, newFeature(d2, 'extrude', { sketch: s2.id, regions: [[1, 1]], depth: '15', op: 'new' }));
  const studio2 = Object.assign(d2, { id: 'tB', kind: 'studio' });
  const big = K.regen(studio).parts[0], small = K.regen(studio2).parts[0];
  // the last studio regenerated is tB: the assembly's requests leave it so
  const item = (st, part, id, p, q) => ({ doc: st, part: part.id, id, p, q: q || [0, 0, 0, 1] });
  const onTop = [item(studio, big, 'i1', [0, 0, 0]), item(studio2, small, 'i2', [100, 0, 10])];
  // the small part's volume where it is, and its distance from the big one: 100 − 40 = 60 along x, 0 in z (it starts at z 10, the big one ends there)
  const m = K.asmMeasure([Object.assign({ kind: 'part' }, onTop[0]), Object.assign({ kind: 'part' }, onTop[1])]);
  near(m.items[0].volume, 8000, 1e-6); near(m.items[1].volume, 1500, 1e-6); near(m.distance, 60, 1e-6, 'apart');
  near3(m.items[1].centroid, [105, 5, 17.5], 1e-6, 'its middle, where it is put');
  assert.equal(K.state().parts[0].id, small.id, 'the studio in hand is still the one last regenerated');
  // turned a quarter turn about z and set into the big part: they share 10 × 10 × 5
  const s = Math.SQRT1_2, clash = K.asmClash([onTop[0], item(studio2, small, 'i2', [20, 5, 5], [0, 0, s, s])]);
  assert.equal(clash.length, 1); assert.deepEqual([clash[0].a, clash[0].b], ['i1', 'i2']); near(clash[0].volume, 500, 1e-6, 'shared');
  assert.equal(K.asmClash(onTop).length, 0, 'apart: none');
  // one STEP file of both, read back: two solids, 9500 mm³, out to x = 110
  const bytes = K.asmExport('step', onTop);
  const d3 = newDoc(); d3.features.push(newFeature(d3, 'import', { file: 'a.step', data: new TextDecoder().decode(bytes) }));
  const back = K.regen(d3);
  assert.equal(back.parts.length, 2); near(back.parts.reduce((t, p) => t + p.volume, 0), 9500, 1e-3);
  near(Math.max(...back.parts.map(p => p.bbox[1][0])), 110, 1e-6);
  assert.ok(K.asmExport('stl', onTop).length > 500);
});

test('a mate’s offset and limits; connectors on an edge and on a corner', async () => {
  const mk = (t, more) => normAsm({ instances: [{ id: 'A', studio: 's', part: 'p1', fixed: true }, { id: 'B', studio: 's', part: 'p2', p: [30, 5, 40], q: qFromEuler([20, -35, 60]) }],
    mates: [Object.assign({ t, a: { inst: 'B', o: [5, 5, 0], z: [0, 0, -1], x: [1, 0, 0] }, b: { inst: 'A', o: [20, 10, 10], z: [0, 0, 1], x: [1, 0, 0] } }, more)] });
  // fastened 3 off: the faces 3 apart, along the second face's normal
  let a = mk('fastened', { off: 3 }); assert.ok(solveMates(a).ok);
  near3(placed(a.instances[1], a.mates[0].a.o), [20, 10, 13], 1e-6, 'a gap of 3');
  a = mk('planar', { off: -2 }); assert.ok(solveMates(a).ok); near(placed(a.instances[1], a.mates[0].a.o)[2], 8, 1e-6, 'sunk 2');
  assert.equal(mk('slider', { off: 3 }).mates[0].off, undefined, 'a slider takes no offset');
  // a slider held between 0 and 12 along the axis: started 30 up, it comes down to 12; pulled below, it stops at 0
  a = mk('slider', { lo: 0, hi: 12 }); assert.ok(solveMates(a).ok);
  near(placed(a.instances[1], a.mates[0].a.o)[2], 22, 1e-5, 'at its upper limit (12 above the face at 10)');
  solveMates(a, [{ inst: 'B', p: [0, 0, -80], w: 0.05 }]);
  near(placed(a.instances[1], a.mates[0].a.o)[2], 10, 1e-4, 'stopped at its lower limit');
  // inside its limits it is left where it is
  a = mk('slider', { lo: 0, hi: 50 }); solveMates(a); near(placed(a.instances[1], a.mates[0].a.o)[2], 40, 1e-5, 'left alone inside');
  // a revolute between −30° and 30°: turned 60° about z to begin with, it comes back to 30°
  a = normAsm({ instances: [{ id: 'A', studio: 's', part: 'p1', fixed: true }, { id: 'B', studio: 's', part: 'p2', p: [20, 10, 10], q: qFromEuler([0, 0, 60]) }],
    mates: [{ t: 'revolute', lo: -30, hi: 30, flip: true, a: { inst: 'B', o: [0, 0, 0], z: [0, 0, 1], x: [1, 0, 0] }, b: { inst: 'A', o: [20, 10, 10], z: [0, 0, 1], x: [1, 0, 0] } }] });
  assert.ok(solveMates(a).ok);
  near(qToEuler(a.instances[1].q)[2], 30, 1e-3, 'turned back to its limit');
  // connectors on a kernel-made plate with a hole: a straight edge's middle and direction, the hole's rim's centre, a corner
  const K = await kernel(), doc = newDoc(), sk = rectSketch(doc, 40, 20);
  sk.ents.push({ id: 'hole', t: 'circle', c: [30, 10], r: 4 });
  doc.features.push(sk, newFeature(doc, 'extrude', { sketch: sk.id, regions: [[1, 1]], depth: '10', op: 'new' }));
  const M = K.regen(doc).parts[0], n = M.edgeGroups.length / 2, cs = [];
  for (let j = 0; j < n; j++) cs.push(edgeConnector(M, j));
  const rims = cs.filter(c => c && c.round);
  assert.equal(rims.length, 2, 'the hole’s two rims');
  for (const c of rims) { near(c.o[0], 30, 1e-3); near(c.o[1], 10, 1e-3); near3(c.z, [0, 0, 1], 1e-6, 'its axis'); assert.ok(Math.abs(c.o[2]) < 1e-6 || Math.abs(c.o[2] - 10) < 1e-6); }
  const long = cs.find(c => c && !c.round && Math.abs(Math.abs(c.z[0]) - 1) < 1e-9 && Math.abs(c.o[1]) < 1e-9 && Math.abs(c.o[2]) < 1e-9);
  assert.ok(long, 'the bottom front edge'); near3(long.o, [20, 0, 0], 1e-6, 'its middle');
  const v = vertexConnector(M, 0); assert.equal(v.on, 'vertex'); assert.ok([0, 40].includes(Math.round(v.o[0])) && [0, 20].includes(Math.round(v.o[1])));
  assert.equal(pickConnector(M, { kind: 'edge', index: 0 }).on, 'edge');
  assert.equal(normAsm({ instances: [{ id: 'A', studio: 's', part: 'p' }, { id: 'B', studio: 's', part: 'p' }], mates: [{ t: 'revolute', a: Object.assign({ inst: 'A' }, rims[0]), b: Object.assign({ inst: 'B' }, long) }] }).mates[0].a.on, 'edge');
});

/* sub-assemblies: an Assembly tab put in another as one instance. Its parts are where it puts them (its place and
   turn on theirs), by paths of instance ids; an assembly that holds another cannot go into it; a file in which two
   hold each other opens with the loop taken out */
test('sub-assemblies: their parts placed through them, and no assembly inside itself', async () => {
  const { asmLeaves, asmHolds, leafInSub, qabout } = await import('../../src/core/assembly.js');
  const { normFile } = await import('../../src/core/doc.js');
  const sub = { id: 'tS', kind: 'assembly', name: 'Sub', instances: [{ id: 'a', studio: 's', part: 'p1', p: [0, 0, 0], q: [0, 0, 0, 1] }, { id: 'b', studio: 's', part: 'p2', p: [10, 0, 0], q: [0, 0, 0, 1] }], mates: [] };
  const turn = qabout([0, 0, 1], Math.PI / 2);
  const main = { id: 'tM', kind: 'assembly', name: 'Main', instances: [{ id: 'u', asm: 'tS', p: [100, 0, 0], q: turn }, { id: 'c', studio: 's', part: 'p1', p: [0, 50, 0], q: [0, 0, 0, 1], hidden: true }], mates: [] };
  const tabs = { tS: sub, tM: main }, tabOf = id => tabs[id];
  const L = asmLeaves(main, tabOf);
  assert.deepEqual(L.map(x => x.id), ['u/a', 'u/b', 'c']);
  assert.deepEqual(L.map(x => x.top), ['u', 'u', 'c']);
  // (b is 10 along x in Sub; Sub is turned a quarter about z and 100 along x: b is at (100, 10, 0))
  const b = L.find(x => x.id === 'u/b');
  assert.ok(Math.hypot(b.p[0] - 100, b.p[1] - 10, b.p[2]) < 1e-9, JSON.stringify(b.p));
  assert.ok(L.find(x => x.id === 'c').hidden && !b.hidden);
  assert.deepEqual(leafInSub(main.instances[0], 'u/b', tabOf).p, [10, 0, 0], 'in the sub-assembly’s own frame');
  assert.ok(asmHolds(main, 'tS', tabOf) && asmHolds(main, 'tM', tabOf) && !asmHolds(sub, 'tM', tabOf));
  // a file where Sub also holds Main: opened, one of the two lets go of the other, and its mates on it go with it
  const loop = JSON.parse(JSON.stringify({ format: 'jekcad', version: 2, name: 'Loop', tabs: [{ id: 's', kind: 'studio', name: 'PS', features: [] }, sub, main] }));
  loop.tabs[1].instances.push({ id: 'x', asm: 'tM', p: [0, 0, 0], q: [0, 0, 0, 1] });
  loop.tabs[1].mates.push({ id: 'm', t: 'fastened', a: { inst: 'x', o: [0, 0, 0], z: [0, 0, 1], x: [1, 0, 0] }, b: { inst: 'a', o: [0, 0, 0], z: [0, 0, 1], x: [1, 0, 0] } });
  const F = normFile(loop), S2 = F.tabs.find(t => t.id === 'tS'), M2 = F.tabs.find(t => t.id === 'tM');
  const holdsEach = S2.instances.some(I => I.asm === 'tM') && M2.instances.some(I => I.asm === 'tS');
  assert.ok(!holdsEach, 'the loop is gone');
  assert.ok(S2.mates.every(m => S2.instances.some(I => I.id === m.a.inst) && S2.instances.some(I => I.id === m.b.inst)));
});

test('a mate says where it stands and its limits; the line a part slides along is known only where its mates leave just that', () => {
  const con = (inst, z, o) => ({ inst, o: o || [0, 0, 0], z, x: [1, 0, 0] }), I = (id, p, more) => Object.assign({ id, studio: 's', part: id, p, q: [0, 0, 0, 1] }, more);
  const A = normAsm({ instances: [I('base', [0, 0, 0], { fixed: true }), I('post', [0, 0, 5]), I('ring', [0, 0, 24.5])], mates: [
    { id: 'm1', t: 'fastened', a: con('post', [0, 0, -1]), b: con('base', [0, 0, 1], [0, 0, 5]) }, { id: 'm2', t: 'slider', a: con('ring', [0, 0, -1]), b: con('post', [0, 0, 1], [0, 0, 0]), lo: 0, hi: 40 }] });
  const [, post, ring] = A.instances, m = A.mates[1];
  assert.equal(mateStands(m, ring, post), 'at 19.5 mm (limits 0 to 40 mm)');
  assert.equal(mateStands(Object.assign({}, m, { lo: undefined }), ring, post), 'at 19.5 mm (at most 40 mm)');
  assert.equal(mateStands(A.mates[0], post, A.instances[0]), '');
  assert.deepEqual(slideAxis(A, 'ring').map(Math.round), [0, 0, 1], 'on a post fastened to what is fixed');
  A.mates[0].suppressed = true; assert.equal(slideAxis(A, 'ring'), null, 'the post is free to go with it');
  A.mates[0].suppressed = false; assert.equal(slideAxis(A, 'post'), null);
});

/* what a mate leaves free stays where the part is (CB-188): the solver once took the rounding of its own small steps
   for a hold on it, and slid a part kilometres along its rail */
const at3 = (inst, o, z, x) => ({ inst, o, z, x: x || (Math.abs(z[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]) });
const inst = (id, p, more) => Object.assign({ id, studio: 's', part: id, p, q: [0, 0, 0, 1] }, more);
test('a slide or a turn left free stays where the part is: two edges head on, faces, a metre off, limits, chains (CB-188)', () => {
  // a carriage's bottom edge (its middle 10 along) to a rail's top edge, both drawn along x: head on, so it turns right over
  for (const p of [[40, 3, 20], [1000, 3, 20], [25, -1000, 700]]) for (const flip of [false, true]) for (const t of ['slider', 'cylindrical']) {
    const a = normAsm({ instances: [inst('rail', [0, 0, 0], { fixed: true }), inst('car', p)], mates: [{ id: 'm', t, flip, a: at3('car', [10, 0, 0], [1, 0, 0]), b: at3('rail', [50, 0, 10], [1, 0, 0]) }] });
    assert.ok(solveMates(a, null, 'm').ok, t);
    near3(placed(a.instances[1], [10, 0, 0]), [p[0] + 10, 0, 10], 1e-6, t + (flip ? ' flipped' : '') + ' from ' + p);
    const b = JSON.stringify(a.instances); solveMates(a); assert.equal(JSON.stringify(a.instances), b, 'solved again, nothing moves');
  }
  // the same solved without its being a mate just made (its parts changed in their studio)
  const s = normAsm({ instances: [inst('rail', [0, 0, 0], { fixed: true }), inst('car', [40, 3, 20])], mates: [{ id: 'm', t: 'slider', a: at3('car', [10, 0, 0], [1, 0, 0]), b: at3('rail', [50, 0, 10], [1, 0, 0]) }] });
  assert.ok(solveMates(s).ok); near(s.instances[1].p[0], 40, 1e-6, 'its origin stays along the rail');
  // faces head on, the part upside down a metre off: planar keeps its place on the face, revolute turns no more than over
  for (const [t, want] of [['planar', [1000, -300, 10]], ['revolute', [5, 6, 10]]]) {
    const a = normAsm({ instances: [inst('base', [0, 0, 0], { fixed: true }), inst('lid', [1000, -300, 90])], mates: [{ id: 'm', t, a: at3('lid', [0, 0, 0], [0, 0, 1], [1, 0, 0]), b: at3('base', [5, 6, 10], [0, 0, 1], [1, 0, 0]) }] });
    assert.ok(solveMates(a, null, 'm').ok, t); near3(a.instances[1].p, want, 1e-6, t); near3(turned3(a.instances[1], [1, 0, 0]), [1, 0, 0], 1e-9, t + ' about its own x');
  }
  // a part turned 25° about its axis already keeps its 25°, wherever it comes from
  const r = normAsm({ instances: [inst('base', [0, 0, 0], { fixed: true }), inst('arm', [700, -400, 90], { q: qFromEuler([0, 0, 25]) })], mates: [{ id: 'm', t: 'revolute', flip: true, a: at3('arm', [30, 0, 0], [0, 0, 1]), b: at3('base', [0, 0, 10], [0, 0, 1]) }] });
  assert.ok(solveMates(r, null, 'm').ok); near(qToEuler(r.instances[1].q)[2], 25, 1e-6, 'its turn');
  // past a limit: at the nearer one, round the circle too
  const lim = (t, more, p, q) => { const a = normAsm({ instances: [inst('base', [0, 0, 0], { fixed: true }), inst('b', p, { q })], mates: [Object.assign({ id: 'm', t, flip: true, a: at3('b', [0, 0, 0], [0, 0, 1]), b: at3('base', [0, 0, 0], [0, 0, 1]) }, more)] }); assert.ok(solveMates(a).ok); return a.instances[1]; };
  near(lim('slider', { lo: 0, hi: 50 }, [3, 4, 900], [0, 0, 0, 1]).p[2], 50, 1e-9); near(lim('slider', { lo: 0, hi: 50 }, [3, 4, 20], [0, 0, 0, 1]).p[2], 20, 1e-9);
  near(qToEuler(lim('revolute', { lo: 0, hi: 90 }, [0, 0, 0], qFromEuler([0, 0, -170])).q)[2], 90, 1e-6, '−170° is nearer 90° than 0°');
  near(qToEuler(lim('revolute', { lo: 100, hi: 260 }, [0, 0, 0], qFromEuler([0, 0, -150])).q)[2], -150, 1e-6, '−150° is 210°, inside 100° to 260°');
  // a chain: a post is turned and moved onto the base, and the ring on its slider goes with it, as far along as it was
  const c = normAsm({ instances: [inst('base', [0, 0, 0], { fixed: true }), inst('post', [200, 50, 5]), inst('ring', [200, 50, 24.5]), inst('knob', [203, 50, 24.5])],
    mates: [{ id: 'm1', t: 'slider', a: at3('ring', [0, 0, 0], [0, 0, 1]), b: at3('post', [0, 0, 0], [0, 0, 1]), flip: true }, { id: 'm2', t: 'fastened', flip: true, a: at3('knob', [0, 0, 0], [0, 0, 1]), b: at3('ring', [3, 0, 0], [0, 0, 1]) }, { id: 'm3', t: 'fastened', flip: true, a: at3('post', [0, 0, 0], [0, 0, 1], [0, 1, 0]), b: at3('base', [0, 0, 0], [1, 0, 0], [0, 1, 0]) }] });
  assert.ok(solveMates(c, null, 'm3').ok); near3(c.instances[2].p, [19.5, 0, 0], 1e-6, 'the ring, 19.5 along the post'); near(Math.hypot(...c.instances[3].p.map((v, i) => v - c.instances[2].p[i])), 3, 1e-6);
  // with nothing fixed the second part stays and the first comes to it
  const f = normAsm({ instances: [inst('a', [0, 0, 0]), inst('b', [40, 0, 0])], mates: [{ id: 'm', t: 'slider', a: at3('a', [0, 0, 0], [0, 0, 1]), b: at3('b', [0, 0, 0], [0, 0, 1]) }] });
  assert.ok(solveMates(f, null, 'm').ok); near3(f.instances[1].p, [40, 0, 0], 0); near3(f.instances[0].p, [40, 0, 0], 1e-9);
});

test('a new mate begins the way round that turns its part least, whichever way its edges run; flat faces always face to face; a saved mate is as it was (CB-188)', () => {
  // the part's turn once the mate is solved, made the first way offered
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], neg = v => v.map(c => -c), edge = (i, z, x) => Object.assign(at3(i, [0, 0, 0], z, x), { on: 'edge' }), round = (i, z, x) => Object.assign(at3(i, [0, 0, 0], z, x), { round: true });
  const turned = (t, a, b, q) => {
    const car = inst('car', [40, 3, 20], { q: q || [0, 0, 0, 1] }), rail = inst('rail', [0, 0, 0], { fixed: true }), w = ASM.waysRound({ id: 'm', t, a, b }, car, rail)[0];
    const asm = normAsm(JSON.parse(JSON.stringify({ instances: [rail, car], mates: [{ id: 'm', t, a: w.a, b, flip: w.flip }] })));
    assert.ok(solveMates(asm, null, 'm').ok);
    const p = car.q, r = asm.instances[1].q; return Math.round(2 * Math.acos(Math.min(1, Math.abs(p.reduce((s, v, i) => s + v * r[i], 0)))) * 180 / Math.PI);
  };
  for (const t of ['slider', 'fastened', 'cylindrical', 'revolute']) {
    assert.equal(turned(t, edge('car', X, Y), edge('rail', X, Y)), 0, t + ': two edges drawn the same way');
    assert.equal(turned(t, edge('car', X, Y), edge('rail', neg(X), neg(Y))), 0, t + ': drawn opposite ways');
    assert.equal(turned(t, at3('car', [0, 0, 0], Z, X), edge('rail', Z, X)), 0, t + ': a face to an edge');
    assert.equal(turned(t, round('car', Z, X), round('rail', Z, X)), 0, t + ': a pin and a hole');
    assert.equal(turned(t, round('car', Z, X), round('rail', Z, X), qFromEuler([170, 0, 0])), 10, t + ': a pin turned upside down stays so');
    // flat faces: face to face, over if need be, and not also about their normal
    assert.equal(turned(t, at3('car', [0, 0, 0], Z, X), at3('rail', [0, 0, 0], Z, X)), 180, t + ': two tops, laid together');
    assert.equal(turned(t, at3('car', [0, 0, 0], neg(X), neg(Y)), at3('rail', [0, 0, 0], X, Y)), 0, t + ': a left side to a right side');
  }
  // the mark is kept in the file, and an old mate gains none
  const m = (a, more) => normAsm({ instances: [inst('rail', [0, 0, 0]), inst('car', [40, 3, 20])], mates: [Object.assign({ id: 'm', t: 'slider', a, b: edge('rail', X, Y) }, more)] }).mates[0];
  assert.equal(m(Object.assign(edge('car', X, neg(Y)), { back: true })).a.back, true);
  const old = m(edge('car', X, Y)); assert.deepEqual([old.flip, 'back' in old.a, 'back' in old.b], [undefined, false, false]);
});

test('mates in a loop close, from a rough start; a saved assembly whose mates hold is left as it is (CB-188)', () => {
  const Z = [0, 0, 1], q = qFromEuler([20, -10, 30]);
  const a = normAsm({ instances: [inst('g', [0, 0, 0], { fixed: true }), inst('l1', [3, 9, -8], { q }), inst('l2', [30, 9, 12]), inst('l3', [60, -9, 2], { q })],
    mates: [['l1', [0, 0, 0], 'g', [0, 0, 0]], ['l2', [0, 0, 0], 'l1', [20, 0, 0]], ['l3', [0, 0, 0], 'l2', [50, 0, 0]], ['l3', [40, 0, 0], 'g', [45, 0, 0]]].map(([x, o, y, o2], i) => ({ id: 'm' + i, t: 'revolute', flip: true, a: at3(x, o, Z), b: at3(y, o2, Z) })) });
  assert.ok(solveMates(a).ok);
  near3(placed(a.instances[3], [40, 0, 0]), [45, 0, 0], 1e-6, 'the last bar’s end on the frame');
  const was = JSON.stringify(a.instances); assert.ok(solveMates(a).ok); assert.equal(JSON.stringify(a.instances), was);
});

/* the point held follows the pointer as the view sees it (CB-190). across: the view's right, up and towards the eye */
test('a part dragged by a point of it: the point goes where the pointer does, as near as the mates let it (CB-190)', () => {
  const TOP = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], u = Math.SQRT1_2, w = Math.sqrt(1 / 3), ISO = [[u, u, 0], [-w * u, w * u, Math.sqrt(2 / 3)], [w, -w, w]];
  const seen = (A, v) => A.slice(0, 2).map(e => e[0] * v[0] + e[1] * v[1] + e[2] * v[2]);
  // a block turning about the axis x = y = 0, its origin at several distances from it, held 12 off the axis and taken round
  for (const A of [TOP, ISO]) for (const org of [[-25, 0, 0], [18, 0, 0], [-3, 1, 0], [0, 0, 0], [-76, 5, 0]]) for (const steps of [3, 90]) {
    const a = normAsm({ instances: [inst('base', [0, 0, 0], { fixed: true }), inst('b', org)], mates: [{ id: 'm', t: 'revolute', flip: true, a: at3('b', org.map(v => -v), [0, 0, 1]), b: at3('base', [0, 0, 0], [0, 0, 1]) }] });
    const at = [12 - org[0], -org[1], 15];
    for (let k = 1; k <= steps; k++) { const t = Math.PI / 2 * k / steps; assert.ok(dragPoint(a, 'b', at, [12 * Math.cos(t), 12 * Math.sin(t), 15], A)); }
    near(qToEuler(a.instances[1].q)[2], 90, 0.05, 'turned with the hand, origin at ' + org + ', ' + steps + ' steps');
    near3(placed(a.instances[1], org.map(v => -v)), [0, 0, 0], 1e-6, 'still on its axis');
    // and pulled far out, it only points that way
    dragPoint(a, 'b', at, [500, 500, 15], A); if (A === TOP) near(qToEuler(a.instances[1].q)[2], 45, 0.1);
  }
  // sliding and turning on a post: both follow, seen at a slant; a slide past its limit stops at it
  const cyl = () => normAsm({ instances: [inst('base', [0, 0, 0], { fixed: true }), inst('b', [0, 0, 5])], mates: [{ id: 'm', t: 'cylindrical', flip: true, lo: 0, hi: 60, a: at3('b', [0, 0, 0], [0, 0, 1]), b: at3('base', [0, 0, 0], [0, 0, 1]) }] });
  let a = cyl(); const to = [12 * Math.cos(0.6), 12 * Math.sin(0.6), 30];
  dragPoint(a, 'b', [12, 0, 0], to, ISO); const o = placed(a.instances[1], [12, 0, 0]);
  seen(ISO, o).forEach((v, i) => near(v, seen(ISO, to)[i], 0.05, 'under the pointer')); near(a.instances[1].p[0], 0, 1e-9);
  a = cyl(); dragPoint(a, 'b', [12, 0, 0], [12, 0, 300], ISO); near(a.instances[1].p[2], 60, 1e-6, 'at its limit');
  // a chain of two arms: the end goes to the pointer, both turning; past their reach they lie straight towards it
  a = normAsm({ instances: [inst('base', [0, 0, 0], { fixed: true }), inst('b', [0, 0, 0]), inst('c', [40, 0, 0], { q: qFromEuler([0, 0, 40]) })], mates: [{ id: 'm', t: 'revolute', flip: true, a: at3('b', [0, 0, 0], [0, 0, 1]), b: at3('base', [0, 0, 0], [0, 0, 1]) }, { id: 'n', t: 'revolute', flip: true, a: at3('c', [0, 0, 0], [0, 0, 1]), b: at3('b', [40, 0, 0], [0, 0, 1]) }] });
  const p0 = placed(a.instances[2], [30, 0, 0]); for (let k = 1; k <= 20; k++) dragPoint(a, 'c', [30, 0, 0], [p0[0] + (10 - p0[0]) * k / 20, p0[1] + (45 - p0[1]) * k / 20, 0], TOP);
  near3(placed(a.instances[2], [30, 0, 0]), [10, 45, 0], 0.05, 'the chain’s end'); near3(placed(a.instances[2], [0, 0, 0]), placed(a.instances[1], [40, 0, 0]), 1e-6, 'its joint');
  for (let k = 0; k < 20; k++) dragPoint(a, 'c', [30, 0, 0], [0, 200, 0], TOP); near3(placed(a.instances[2], [30, 0, 0]), [0, 70, 0], 0.2, 'straight out');
  // a part of no mate is moved across the view and not turned; two joined with nothing fixed: the one held follows, the other is towed
  a = normAsm({ instances: [inst('base', [0, 0, 0], { fixed: true }), inst('b', [5, 6, 7])], mates: [] });
  dragPoint(a, 'b', [1, 1, 1], [26, 17, 8], TOP); assert.deepEqual([a.instances[1].p, a.instances[1].q], [[25, 16, 7], [0, 0, 0, 1]]);
  a = normAsm({ instances: [inst('a', [0, 0, 0]), inst('b', [0, 0, 10])], mates: [{ id: 'm', t: 'slider', flip: true, a: at3('b', [0, 0, 0], [0, 0, 1]), b: at3('a', [0, 0, 0], [0, 0, 1]) }] });
  dragPoint(a, 'b', [1, 1, 1], [31, 1, 11], TOP); near3(a.instances[1].p, [30, 0, 10], 1e-6, 'held'); near3(a.instances[0].p, [30, 0, 0], 1e-6, 'towed'); assert.ok(!a.instances[0].fixed);
});
