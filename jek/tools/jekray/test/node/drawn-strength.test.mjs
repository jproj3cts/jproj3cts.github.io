/* How strongly light is drawn where its power alone would mislead: a laser under threshold (RB-6) and a particle's scattered
   light by its colour (RB-11), both as the owner chose on 30 Dec 2026. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const TR = await import('../../src/engines/trace.js');
const { beamPowerShare, fanFade, powerFade, powerTop } = await import('../../src/ui/render.js');
const { scatTone } = await import('../../src/engines/scatter.js');
const { mieCoeffs, mieQ } = await import('../../src/core/mie.js');

const demo = (g0, change = () => {}) => {
  const d = JSON.parse(fs.readFileSync(new URL('../../../demos/laser-threshold.jekray', import.meta.url)));
  Object.assign(d.elements.find(e => e.type === 'gain'), { g0, sweeps: {} }); change(d);
  loadProject(d); TR.setLastTraceKey(null); TR.traceScene();
  const T = TR.lastTrace, tab = d.elements[0].bench, top = powerTop(T, tab), of = id => Math.max(0, ...T.beams.filter(b => b.src === id && b.bench === tab).map(b => powerFade(beamPowerShare(b, T, top))));
  const seed = d.elements.find(e => e.type === 'source').id;
  return { cold: T.cold, seed: of(seed), all: Math.max(...T.beams.map(b => of(b.src))) };
};

test('a laser under threshold has its seed drawn faint, and once it lases its own light is at full strength', () => {
  const off = demo(1.02), on = demo(1.06);
  assert.equal(off.cold.length, 1); assert.ok(off.seed > 0.1 && off.seed < 0.3, 'the seed, not lasing: ' + off.seed); assert.equal(off.all, off.seed);
  assert.deepEqual(on.cold, []); assert.ok(on.all > 0.99, 'the laser: ' + on.all); assert.ok(on.seed < off.seed, 'the seed beside it: ' + on.seed);
});

test('a probe of a milliwatt through the same cavity is drawn as any light is, and the weakest seed still shows', () => {
  assert.ok(demo(1.02, d => { d.elements.find(e => e.type === 'source').power = 1; }).seed > 0.99);
  const least = demo(1.02, d => { d.elements.find(e => e.type === 'source').power = 1e-9; }).seed;
  assert.ok(least > 0.1, 'a picowatt seed: ' + least);
  // no gain in it: a cavity of its own, a microwatt the brightest light there is
  assert.ok(demo(1.02, d => { d.elements = d.elements.filter(e => e.type !== 'gain'); }).seed > 0.99);
});

test('a particle\u2019s scattered light is drawn by its colour: Rayleigh\u2019s fourth power for a small sphere, level for a large one, never gone', () => {
  const t = nm => scatTone('Fused silica', 30, 1, nm);
  assert.equal(t(400), 1.6);
  // (the cube root of (4/7)^4, and a little for the glass's dispersion)
  assert.ok(Math.abs(t(700) / t(400) - Math.pow(4 / 7, 4 / 3)) < 0.015, '700 nm: ' + t(700));
  assert.ok(t(400) > t(532) && t(532) > t(633) && t(633) > t(700));
  assert.equal(t(1550), 0.7);
  const big = [400, 500, 600, 700].map(nm => scatTone('Fused silica', 5000, 1, nm)); assert.ok(Math.min(...big) > 1.3, 'a 10 \u00b5m sphere: ' + big);
  // (against Mie's own cross-section)
  const Q = l => mieQ(mieCoeffs(2 * Math.PI * 30 / l, 1.46)).Qsca; assert.ok(Math.abs((t(550) / 1.6) ** 3 - Q(550) / Q(400)) < 0.02);
  assert.equal(fanFade({ tone: 0.5 }), 0.5); assert.equal(fanFade({}), 1);
});
