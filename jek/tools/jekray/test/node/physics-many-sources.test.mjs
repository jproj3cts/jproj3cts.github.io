/* Physics regressions: the diffracted field of a bench with many sources (SP-179). Each source has the cap on its beam segments to
   itself, so none goes without a field for the others' sake; and what a source's own cap leaves out is its weakest light, told. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
globalThis.ImageData ||= class { constructor(w, h) { this.data = new Uint8ClampedArray(4 * w * h); this.width = w; this.height = h; } };
const E = await engine();                                       // first: the page's stand-ins, then the modules in order
const { POP_MAX_SEGS_2D, runLeftOut, popRun, popSources } = await import('../../src/engines/beam-tree.js');
const { popScreenPrep } = await import('../../src/engines/diffraction.js');

const open = async (elements, field, o = {}) => { const B = await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: !field, field }, ...o, elements }); B.trace(); return B; };
const lasers = n => {
  const els = [];
  for (let k = 0; k < n; k++) {
    const y = -115 + 10 * k;
    els.push({ type: 'source', id: 's' + k, name: 'Laser ' + (k + 1), x: -150, y, angle: 0, wavelength: 633, gauss: true, w0: 0.5, power: 1, popModel: '2d', popN: 128, popSet: true },
      { type: 'lens', id: 'l' + k, name: 'Lens ' + (k + 1), x: -100, y, angle: 0, diameter: 8, surfaces: [{ R: 103 }, { R: -103 }], gaps: [2], materials: [{ glass: 'N-BK7' }] });
  }
  return els.concat({ type: 'detector', id: 'big', name: 'Big', x: 60, y: 0, angle: 180, length: 260 });
};
test('24 lasers on one detector read the same as beams and as fields', async () => {
  const beams = (await open(lasers(24), false)).detector('Big').mw, B = await open(lasers(24), true), field = B.detector('Big').mw;
  assert.ok(Math.abs(beams - 22.02) < 0.05, 'as beams: ' + beams);
  assert.ok(Math.abs(field / beams - 1) < 2e-3, 'as fields ' + field + ' mW, as beams ' + beams);
});
test('every laser of the 24 has its field on the bench, and none is said to be left out', async () => {
  await open(lasers(24), true);
  const R = popRun(E.TRACE.lastTrace.beams, popSources(), {}), n = new Map();
  for (const sg of R.segs) n.set(sg.src.id, (n.get(sg.src.id) || 0) + 1);
  assert.deepEqual([...n.values()], Array(24).fill(6));     // (unpolarised: two launches of three segments each)
  assert.equal(runLeftOut(R), null);
});
test('of many sources a lot at a time, the drawing is the same as of all of them at once', async () => {
  // (24 lasers on 1024 points hold 2.4 GB of fields; here on 128, the lots made by hand of each source alone)
  await open(lasers(4), true);
  const T = E.TRACE.lastTrace.beams, srcs = popSources(), all = popRun(T, srcs, { draw: true, per: 6 });
  const { setRunHold } = await import('../../src/engines/beam-tree.js'), was = setRunHold(1);
  const lots = (() => { try { return popRun(T, srcs, { draw: true, light: true, per: 6 }); } finally { setRunHold(was); } })();
  assert.ok(lots.slim && !all.slim && lots.segs.every(sg => !sg.leg && sg.F0.slim), 'the fields are let go');
  assert.deepEqual(lots.segs.map(sg => sg.i), all.segs.map(sg => sg.i));
  lots.segs.forEach((sg, k) => { assert.equal(!!sg.draw, !!all.segs[k].draw); if (sg.draw) assert.deepEqual(sg.draw.lin, all.segs[k].draw.lin); });
});
// a laser through cubes one after another, each sending its share up and down to mirrors that send it back through them: a
// tree of far more branches than the cap, the strong ones not all down the first path
const comb = () => {
  const els = [{ type: 'source', id: 's', name: 'Laser', x: -100, y: 0, angle: 0, wavelength: 633, gauss: true, w0: 1, power: 10, pol: 'p', popModel: '2d', popN: 64, popSet: true }];
  for (let k = 0; k < 5; k++) els.push({ type: 'cube', id: 'b' + k, name: 'Cube ' + k, x: -70 + 30 * k, y: 0, angle: 0, size: 12, reflect: 30 + 5 * k, material: { glass: 'N-BK7' } },
    { type: 'mirror', id: 'm' + k, name: 'Above ' + k, x: -70 + 30 * k, y: 30 + k, angle: -90, length: 20 }, { type: 'mirror', id: 'n' + k, name: 'Below ' + k, x: -70 + 30 * k, y: -30 - 2 * k, angle: 90, length: 20 });
  return els.concat({ type: 'detector', id: 'd', name: 'End', x: 90, y: 0, angle: 180, length: 20 });
};
test('where a source reaches its cap the strongest branches are kept, and how much is left out is told', async () => {
  await open(comb(), true, { minPower: 0.01 });
  const T = E.TRACE.lastTrace.beams;
  // (the mirrors make cavities of it: followed pass by pass here, as the tree the tracer made)
  const R = popRun(T, popSources(), { noCavity: true });
  assert.ok(T.length > 3 * POP_MAX_SEGS_2D, T.length + ' beams');
  assert.equal(R.segs.length, POP_MAX_SEGS_2D);
  const kept = new Set(R.segs.map(sg => sg.i)), least = Math.min(...R.segs.map(sg => sg.b.w));
  const missed = T.filter((b, i) => !kept.has(i) && kept.has(b.parent) && b.w > least * 1.000001);
  assert.equal(missed.length, 0, missed.length + ' branches stronger than the weakest kept are left out, the strongest carrying ' + Math.max(...missed.map(b => b.w)));
  const cut = runLeftOut(R), out = T.reduce((a, b, i) => a + (!kept.has(i) && kept.has(b.parent) ? b.w : 0), 0);
  assert.equal(cut.length, 1); assert.equal(cut[0][0], 's');
  assert.ok(cut[0][1] > 0 && cut[0][1] <= out + 1e-9 && cut[0][1] > 0.8 * out, 'told ' + cut[0][1] + ', left out ' + out);
});
test('a detector\'s own field keeps the strongest light that comes to it, and says what it leaves out', async () => {
  await open(comb(), true, { minPower: 0.01 });
  const el = E.ST.project.elements.find(e => e.id === 'd'), T = E.TRACE.lastTrace.beams, J = popScreenPrep(el), R = popRun(T, J.srcs, { keep: J.keep, noCavity: true });
  const got = new Set(R.segs.map(sg => sg.i)), come = T.map((b, i) => [b, i]).filter(([b]) => b.endEl === 'd'), best = Math.max(...come.map(([b]) => b.w));
  assert.ok(come.length > 20, come.length + ' arrivals');
  const least = Math.min(...come.filter(([, i]) => got.has(i)).map(([b]) => b.w)), missed = come.filter(([b, i]) => !got.has(i));
  assert.ok(come.some(([b, i]) => b.w === best && got.has(i)), 'the strongest arrival is there');
  assert.equal(missed.filter(([b]) => b.w > least * 1.000001).length, 0);
  const out = missed.reduce((a, [b]) => a + b.w, 0), told = runLeftOut(R)[0][1];
  assert.ok(missed.length > 0 && Math.abs(told / out - 1) < 1e-6, 'told ' + told + ', left out ' + out);
  assert.equal(E.FF.detectorReading(el).cut[0][0], 's');
});
