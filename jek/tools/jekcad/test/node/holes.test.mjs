/* Holes made by a click on a face and drilled into the part (CB-145, CB-1), and the default colours of new parts (CB-200):
   what each asks of the kernel and of the document, and that a document from before opens as it did. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { errorsOf, kernel, newDoc, newFeature, okAll, pointsSketch, rectSketch } from './helpers.mjs';
import { faceConnector } from '../../src/core/assembly.js';
import { PART_COLOURS, PART_COLOURS2, fileData, normDoc, normFeature, normFile, partLook } from '../../src/core/doc.js';

const K = await kernel();
const near = (a, b, tol, say) => assert.ok(Math.abs(a - b) <= tol, (say || '') + ' ' + a + ' is not ' + b);
/* a 40 × 20 × 10 block standing on the Top plane */
const block = () => { const d = newDoc(), s = rectSketch(d, 40, 20), b = newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], depth: '10', op: 'new' }); d.features.push(s, b); return d; };
const holed = (d, plane, more) => { const s = pointsSketch(d, [[20, 10]], plane), f = newFeature(d, 'hole', Object.assign({ sketch: s.id, dia: '4' }, more)); return { s, f }; };
/* a Hole's panel's question of the kernel: made (a sketch in hand), seek (which way it goes) */
const ask = (d, f, more) => K.regen(d, { upto: d.features.length, preview: Object.assign({ at: d.features.length, feature: f }, more) }).preview;
const box = m => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < m.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], m.pos[i]); hi[i % 3] = Math.max(hi[i % 3], m.pos[i]); } return [lo, hi]; };

test('a new hole from a point on the plane the block stands on goes up into it, through or to a depth, plain, counterbored or countersunk (CB-1)', () => {
  const cut = { simple: r => Math.PI * 4 * r, cbore: r => Math.PI * 4 * r + Math.PI * (16 - 4) * 3, csink: r => Math.PI * 4 * r + Math.PI * (3 / 3) * (25 + 10 + 4) - Math.PI * 4 * 3 };
  for (const kind of ['simple', 'cbore', 'csink']) for (const end of ['through', 'blind']) {
    const d = block(), { s, f } = holed(d, { std: 'top' }, { kind, end, depth: '6', tip: false, cbDia: '8', cbDepth: '3', csDia: '10', csAngle: '90' }), say = kind + ' ' + end;
    d.features.push(s);
    const p = ask(d, f, { seek: true });
    assert.equal(p.flip, true, say); assert.equal(p.rep.info.warn, undefined, say);
    f.flip = true; d.features.push(f);
    const out = K.regen(d); assert.ok(okAll(out)); assert.equal(out.features[3].info.warn, undefined, say);
    near(out.parts[0].volume, 8000 - cut[kind](end === 'through' ? 10 : 6), 1e-2, say);
    // the wide end is at the plane of the point, below
    const wide = { simple: 2, cbore: 4, csink: 5 }[kind], P = out.parts[0]; let r0 = 0;
    for (let k = 0; k < P.verts.length; k += 3) if (Math.abs(P.verts[k + 2]) < 1e-6) { const r = Math.hypot(P.verts[k] - 20, P.verts[k + 1] - 10); if (r < 9) r0 = Math.max(r0, r); }
    near(r0, wide, 1e-3, say + ': the wide end below');
  }
});
test('a hole with material on both sides goes down, as ever; one with none on either says so and is not flipped (CB-1)', () => {
  const d = block(), mid = newFeature(d, 'plane', { offset: '4' }); d.features.push(mid);
  const { s, f } = holed(d, { feature: mid.id }, { end: 'blind', depth: '2', tip: false }); d.features.push(s);
  let p = ask(d, f, { seek: true }); assert.equal(p.flip, false); near(box(p.tool)[0][2], 2, 1e-6);
  // (ticked by hand, it is as it is ticked)
  f.flip = true; p = ask(d, f, {}); assert.equal('flip' in p, false); near(box(p.tool)[1][2], 6, 1e-6);
  const e = block(), far = pointsSketch(e, [[90, 10]]), g = newFeature(e, 'hole', { sketch: far.id }); e.features.push(far);
  p = ask(e, g, { seek: true }); assert.equal(p.flip, false); assert.match(p.rep.info.warn, /^The part is on neither side of the hole’s point, so nothing is drilled there/);
});
test('a Hole saved before goes the way it did, and gains no field; the way up is kept only as true (CB-1)', () => {
  const old = JSON.parse(JSON.stringify(block())); delete old.palette;
  old.features.push({ id: 'pts', type: 'sketch', name: 'Sketch 2', plane: { std: 'top' }, ents: [{ id: 'p1', t: 'point', c: [20, 10] }], cons: [], dims: [] },
    { id: 'hol', type: 'hole', name: 'Hole 1', sketch: 'pts', kind: 'simple', size: 'M6', fit: 'normal', threadDepth: '12 mm', dia: '4 mm', end: 'through', depth: '10 mm', tip: true, cbDia: '9 mm', cbDepth: '3 mm', csDia: '10 mm', csAngle: '90 deg', targets: [] });
  const d = normDoc(old), out = K.regen(d);
  assert.deepEqual(d.features[3], old.features[3]); assert.match(out.features[3].info.warn, /^The hole removes next to nothing/);
  near(out.parts[0].volume, 8000 - Math.PI * 4 * 0.8, 1e-2, 'the 0.8 mm it always took');
  for (const [flip, kept] of [[true, true], [false, false], ['yes', false], [1, false]]) assert.equal('flip' in normFeature(Object.assign({}, old.features[3], { flip }), 3), kept);
});
test('a Hole is previewed with a sketch on a face that is not in the list yet, and then made the same from the list (CB-145)', () => {
  const d = block(), P = K.regen(d).parts[0], i = [...P.faceKinds.keys()].find(k => faceConnector(P, k).z[2] > 0.99), ref = K.refs([{ part: P.id, kind: 'face', index: i }])[0], F = K.frameOf(ref);
  near(F.n[2], 1, 1e-9); near(F.o[2], 10, 1e-9);
  const { s, f } = holed(d, ref), p = ask(d, f, { made: s, seek: true });
  assert.ok(p.rep.ok, p.rep.error); assert.equal(p.flip, false); assert.deepEqual(p.madeFrame, F); near(box(p.tool)[1][0], 22, 1e-2);
  assert.equal(d.features.length, 2);
  // the sketch in hand is the one used, though the list has it otherwise
  d.features.push(s); const moved = JSON.parse(JSON.stringify(s)); moved.ents[0].c = [30, 10];
  near(box(ask(d, f, { made: moved }).tool)[1][0], 32, 1e-2);
  d.features.push(f); const out = K.regen(d); assert.deepEqual(errorsOf(out), []); near(out.parts[0].volume, 8000 - Math.PI * 40, 1e-2);
  // one whose face has gone says that, not that its sketch is not there
  const lost = JSON.parse(JSON.stringify(s)); lost.plane = Object.assign({}, ref, { part: 'x', names: ['x.y'], pt: [500, 500, 500] });
  const bad = ask(block(), f, { made: lost }).rep; assert.equal(bad.ok, false); assert.equal(bad.id, f.id); assert.doesNotMatch(bad.error, /sketch is not there/);
});
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const far = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
test('no part of a new document starts near the orange of what is chosen, and no two of them alike (CB-200)', () => {
  const d = newDoc(), cs = [...Array(8).keys()].map(i => partLook(d, 'p' + i, i).colour);
  assert.deepEqual(cs, PART_COLOURS2); assert.equal(new Set(cs).size, 8);
  for (const c of cs) assert.ok(far(c, '#e0892e') > 65 && far(c, '#f0b070') > 60, c + ' ' + far(c, '#e0892e') + ' ' + far(c, '#f0b070'));
  for (const a of cs) for (const b of cs) if (a !== b) assert.ok(far(a, b) > 40, a + ' ' + b);
  // the mark lasts: written, read, in tabs
  const back = normFile(JSON.parse(JSON.stringify(fileData(normFile(block()))))); assert.equal(back.tabs[0].palette, 2);
});
test('a document saved before keeps the colours it had, coloured or not (CB-200)', () => {
  const old = JSON.parse(JSON.stringify(block())); delete old.palette; const id = old.features[1].id; old.parts = { x: { colour: '#123456' } };
  const d = normDoc(old); assert.equal('palette' in d, false);
  assert.deepEqual([...Array(9).keys()].map(i => partLook(d, 'p' + i, i).colour), [...PART_COLOURS, PART_COLOURS[0]]); assert.equal(PART_COLOURS[1], '#e0892e');
  assert.equal(partLook(d, 'x', 1).colour, '#123456'); assert.equal(K.regen(d).parts.find(p => p.id === id).look.colour, PART_COLOURS[0]);
  const F = normFile(old); assert.equal('palette' in fileData(F), false); assert.equal('palette' in normFile(JSON.parse(JSON.stringify(F))).tabs[0], false);
});
