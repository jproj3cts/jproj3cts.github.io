// Optics mounts: the thread table's inch screws and optics threads; the Hole's optic bore (a seat down to a lip, the
// clear aperture past it, held by a retaining ring's thread, set screws or nothing); its modelled thread; and the
// Hole's layouts round each point (cage rods, a circle, a grid).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kernel, rectSketch, pointsSketch, newDoc, newFeature, okAll, errorsOf } from './helpers.mjs';
import { THREADS, SCREWS, threadOf, threadLabel } from '../../src/core/threads.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, (what || '') + ' ' + a + ' is not ' + b);
/* a block w × w × h, a point at its middle on the Top plane, a Hole drilled up into it from there */
function holed(over, w = 40, h = 15, at) {
  const doc = newDoc(), sk = rectSketch(doc, w, w);
  doc.features.push(sk, newFeature(doc, 'extrude', { sketch: sk.id, regions: [[1, 1]], depth: String(h) }));
  const ps = pointsSketch(doc, at || [[w / 2, w / 2]]);
  doc.features.push(ps, newFeature(doc, 'hole', Object.assign({ sketch: ps.id, flip: true }, over)));
  return doc;
}
const vol = o => o.parts.reduce((s, p) => s + p.volume, 0);

test('the thread table: inch screws in millimetres, optics threads with their bores, and their labels', () => {
  const t832 = threadOf('8-32'), sm1 = threadOf('SM1');
  near(t832.major, 0.164 * 25.4, 1e-3, '8-32 major'); near(t832.pitch, 25.4 / 32, 1e-4, '8-32 pitch');
  near(sm1.major, 1.035 * 25.4, 1e-3, 'SM1 major'); near(sm1.tap, sm1.major - 1.0825 * 25.4 / 40, 1e-3, 'SM1 bore');
  assert.equal(threadLabel(sm1), 'SM1 (1.035-40)'); assert.equal(threadLabel(t832, 6), '8-32 UNC ▾6'); assert.equal(threadLabel(threadOf('M6')), 'M6×1');
  assert.ok(SCREWS.every(t => t.family !== 'optics' && t.close > 0 && t.normal >= t.close));
  assert.ok(['SM05', 'SM1', 'SM2', 'SM30', 'C-mount', 'RMS'].every(s => threadOf(s) && threadOf(s).family === 'optics'));
  assert.equal(new Set(THREADS.map(t => t.size)).size, THREADS.length, 'each size once');
});

test('an optic bore: the seat, the lip and the clear aperture, by hand; held by a ring, set screws or nothing', async () => {
  const K = await kernel(), solid = 40 * 40 * 15;
  // Ø1″ optic 6 mm thick, a 1.5 mm lip, an SM1 ring with 3 mm above it: the bore at SM1's minor diameter, 9 mm deep
  let o = K.regen(holed({ kind: 'optic' }));
  assert.ok(okAll(o), errorsOf(o).join('; '));
  const R = threadOf('SM1').tap / 2, a = 25.4 / 2 - 1.5;
  near(solid - vol(o), Math.PI * (R * R * 9 + a * a * 6), 1e-3, 'ring');
  assert.deepEqual(o.parts[0].threads.map(t => t.label), ['SM1 (1.035-40)']);
  // nothing holding it: Ø½″, a 0.1 mm clearance, 1 mm lip
  o = K.regen(holed({ kind: 'optic', optic: '0.5in', retain: 'none', lip: '1 mm' }));
  near(solid - vol(o), Math.PI * (6.4 * 6.4 * 6 + 5.35 * 5.35 * 9), 1e-3, 'none');
  // three 4-40 set screws, each threaded
  o = K.regen(holed({ kind: 'optic', retain: 'screws', setCount: '3' }));
  assert.ok(okAll(o), errorsOf(o).join('; '));
  assert.equal(o.parts[0].threads.filter(t => /4-40/.test(t.label)).length, 3);
  // what it refuses, and says why
  for (const [over, words] of [[{ ring: 'C-mount' }, /does not pass through C-mount/], [{ retain: 'screws', setSize: '1/4-20', opticThick: '3 mm' }, /wider than the optic’s edge/], [{ end: 'blind', depth: '5 mm' }, /stops before the lip/], [{ lip: '13 mm' }, /lip must be/]]) {
    const r = K.regen(holed(Object.assign({ kind: 'optic' }, over)));
    assert.match(errorsOf(r).join(' '), words);
  }
  // a clearance hole is for a screw, not an optics thread
  assert.match(errorsOf(K.regen(holed({ kind: 'clear', size: 'SM1' }))).join(' '), /not for a screw/);
});

test('a retaining ring’s thread modelled: its groove cut over the ring’s room, the part still sound', async () => {
  const K = await kernel(), plain = vol(K.regen(holed({ kind: 'optic' })));
  const o = K.regen(holed({ kind: 'optic', modelThread: true }));
  assert.ok(okAll(o), errorsOf(o).join('; '));
  // a 60° groove from the bore out to the major diameter, about five turns of it in the 3 mm room and its pitch above
  const t = threadOf('SM1'), rIn = t.tap / 2 - 0.05, h = t.major / 2 - rIn, tip = t.major / 2 - t.tap / 2, area = 0.5 * 0.9 * t.pitch * h * (tip / h) ** 2;
  const perTurn = area * 2 * Math.PI * (t.tap / 2 + tip / 3), cut = plain - vol(o);
  assert.ok(cut > 4 * perTurn && cut < 6 * perTurn, 'cut ' + cut + ', a turn ' + perTurn);
});

test('a Hole’s layouts round each point: cage rods on a square, equally round a circle, a grid', async () => {
  const K = await kernel(), one = Math.PI * 9 * 10, solid = 100 * 100 * 10;
  const holes = over => { const o = K.regen(holed(Object.assign({ kind: 'simple', dia: '6 mm' }, over), 100, 10)); assert.ok(okAll(o), errorsOf(o).join('; ')); return (solid - vol(o)) / one; };
  near(holes({ layout: 'cage' }), 4, 1e-6, '30 mm cage'); near(holes({ layout: 'cage', cage: '60mm' }), 4, 1e-6, '60 mm cage');
  near(holes({ layout: 'circle', boltCount: '6', boltDia: '40 mm' }), 6, 1e-6, 'circle');
  // (a grid starts at its point: from (20, 20), three across and two up at 25 mm)
  near((solid - vol(K.regen(holed({ kind: 'simple', dia: '6 mm', layout: 'grid', gridX: '3', gridY: '2', gridSpacing: '25 mm' }, 100, 10, [[20, 20]])))) / one, 6, 1e-6, 'grid');
  // two cage points 30 mm apart share no hole: eight
  near((solid - vol(K.regen(holed({ kind: 'simple', dia: '6 mm', layout: 'cage' }, 100, 10, [[30, 50], [70, 50]])))) / one, 8, 1e-6, 'two cages');
});
