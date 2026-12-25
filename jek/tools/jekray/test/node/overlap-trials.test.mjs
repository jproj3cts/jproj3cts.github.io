/* A study leaves out every trial that puts one solid into another, however little: the tracer reads two lenses a
   thousandth of a millimetre into each other as one body, and gave a spot of 490 um in a run of a few um (SP-221). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();
const V = await import('../../src/ui/overlaps.js'), O = await import('../../src/ui/optimise.js');
const by = id => E.ST.project.elements.find(e => e.id === id);
const lens = (id, x, R1, R2, t, o = {}) => ({ type: 'lens', id, name: id, x, y: 0, angle: 0, gaps: [t], diameter: 25.4, surfaces: [{ R: R1 }, { R: R2 }], materials: [{ glass: 'N-BK7' }], ...o });
const open = els => openBench({ format: 'jekray', version: 1, light: { rays: true, envelope: false, field: false }, elements: els });
const meets = async els => { await open(els); return V.overlapping().length; };

test('lenses laid in contact do not overlap; 0.01 um further in, they do, wherever they touch', async () => {
  // two of 4 mm, vertex to vertex; the second turned by a: a sphere of radius 60 touching the first's face of 60, centre to centre 120
  const turned = (d, a) => { const c = 2 - 60, g = 60 + 60 - d, k = a * Math.PI / 180;           // the first's back centre at x = c; the second's front centre g on
    return lens('B', c + g - (60 - 2) * Math.cos(k), 60, -60, 4, { y: -(60 - 2) * Math.sin(k), angle: a }); };
  for (const a of [0, 0.7, 4]) {
    assert.equal(await meets([lens('A', 0, 60, -60, 4), turned(0, a)]), 0, 'in contact, turned ' + a);
    assert.equal(await meets([lens('A', 0, 60, -60, 4), turned(1e-5, a)]), 1, 'overlapping, turned ' + a);
  }
  // one higher than the other: their spheres' centres are hypot(120, 3) apart
  const up = d => lens('B', 4 - 120 + Math.sqrt((120 - d) ** 2 - 9), 60, -60, 4, { z: 78 });
  assert.equal(await meets([lens('A', 0, 60, -60, 4), up(0)]), 0); assert.equal(await meets([lens('A', 0, 60, -60, 4), up(1e-5)]), 1);
  // a bulge in a hollow of the same curve, a cube against a flat face
  assert.equal(await meets([lens('A', 0, 60, -60, 4), lens('B', 4, -60, 60, 4)]), 0);
  assert.equal(await meets([lens('A', 0, 60, -60, 4), lens('B', 4 - 1e-5, -60, 60, 4)]), 1);
  const cube = x => ({ type: 'cube', id: 'C', name: 'C', x, y: 0, angle: 0, size: 12.7 });
  assert.equal(await meets([lens('A', 0, 60, null, 4), cube(2 + 6.35)]), 0);
  assert.equal(await meets([lens('A', 0, 60, null, 4), cube(2 + 6.35 - 1e-5)]), 1);
  assert.equal(await meets([cube(0), { ...cube(0), id: 'D' }]), 1, 'two in one place');
});

test('two lenses in contact, one placed to 0.1 mm: about half the trials are left out, and no spot is another bench’s', async () => {
  await open([{ type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 587.6, rays: 11, width: 10, power: 1 },
    lens('A', 0, 60, -60, 4), lens('B', 4, 60, -60, 4, { sweeps: { x: { min: 3.9, max: 4.1, tol: 0.1 }, z: { min: 74.9, max: 75.1, tol: 0.1 } } }),
    { type: 'screen', id: 'E', name: 'E', x: 29.5, y: 0, angle: 180, length: 25 }]);
  const spot = x => { E.PRM.setParam(by('B'), 'x', x); E.TRACE.setLastTraceKey(null); E.TRACE.traceScene(); return O.metricRaw(by('E'), 'rms'); };
  const all = Array.from({ length: 21 }, (_, i) => spot(4 + i * 0.005)), hi = Math.max(...all), lo = Math.min(...all); spot(4);
  const g = O.monteCarloGen([[by('B'), 'x'], [by('B'), 'z']], by('E'), 'rms', 400, 'uniform'); let r = g.next();
  while (!r.done) { if (r.value && r.value.wait) await r.value.wait; r = g.next(); }
  const { samples, met } = r.value;
  assert.ok(Math.abs(met / 400 - 0.5) < 0.07, 'left out: ' + met);
  assert.equal(met + samples.length, 400);
  const span = hi - lo;
  assert.ok(samples.at(-1) < hi + 0.2 * span && samples[0] > lo - 0.2 * span, `spots ${samples[0]} to ${samples.at(-1)}, by hand ${lo} to ${hi}`);
});
