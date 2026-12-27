/* A detector's reading of a Gaussian beam moves smoothly as a cut's edge or the beam moves: each cell of its grid that an
   edge crosses counts by the share of it the light reaches (cellShare), not by points in it. The share against straight
   edges, a corner and a circle worked out by hand; a knife edge stepped across a beam reads the erf it should, with no
   steps between offsets; a beam walked off a detector's rim reads a smooth curve. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const { detectorReading, cellShare } = await import('../../src/engines/fibre-face.js');

test('a cell\u2019s share: a straight edge in proportion to where it crosses, a corner and a circle as their areas', () => {
  for (const t of [-0.49, -0.3, 0, 0.123, 0.4]) assert.ok(Math.abs(cellShare((x) => x < t, 0, 0, 0.5, 0.5) - (t + 0.5)) < 1e-6, 'edge at ' + t);
  // a slanted edge y < x + 0.1 through a unit cell: area below the line
  const sl = cellShare((x, y) => y < x + 0.1, 0, 0, 0.5, 0.5), want = 0.5 + 0.1 - 0.1 * 0.1 / 2;
  assert.ok(Math.abs(sl - want) < 1e-6, 'slanted: ' + sl + ' against ' + want);
  // a corner, x < 0.2 and y < -0.1: (0.7)(0.4)
  assert.ok(Math.abs(cellShare((x, y) => x < 0.2 && y < -0.1, 0, 0, 0.5, 0.5) - 0.28) < 1e-3, 'corner');
  // a circle of radius 1 through a cell at (1, 0) a fifth wide: the segment's share
  const h = 0.1, s = cellShare((x, y) => x * x + y * y <= 1, 1, 0, h, h);
  let A = 0; const n = 20000; for (let i = 0; i < n; i++) { const y = -h + 2 * h * (i + 0.5) / n; A += Math.max(0, Math.min(1 + h, Math.sqrt(1 - y * y)) - (1 - h)) * 2 * h / n; }
  assert.ok(Math.abs(s - A / (4 * h * h)) < 1e-3, 'circle: ' + s + ' against ' + A / (4 * h * h));
});

const erfc = x => { const z = Math.abs(x), t = 1 / (1 + 0.5 * z), r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); return x >= 0 ? r : 2 - r; };
const read = (stop, det) => {
  loadProject({ format: 'jekray', version: 1, name: 's' + Math.random(), elements: [
    { type: 'source', id: 'S', name: 'Laser', x: -100, y: 0, angle: 0, wavelength: 633, width: 0.5, rays: 5, gauss: true, w0: 0.5, power: 1 },
    ...(stop ? [Object.assign({ type: 'stop', id: 'K', name: 'Knife', x: 0, y: 0, angle: 0 }, stop)] : []),
    Object.assign({ type: 'detector', id: 'D', name: 'PD', x: 40, y: 0, angle: 180, length: 10 }, det)], fibres: [] });
  TRACE.setLastTraceKey(null); TRACE.traceScene();
  return detectorReading(getEl('D')).mw;
};

test('a knife edge stepped across a Gaussian beam: the erf, to a part in 10^4, and no steps between offsets 1 \u00b5m apart', () => {
  const P0 = read(null, {}), w = 0.5 * Math.sqrt(1 + (100 / (Math.PI * 0.25 / 633e-6)) ** 2);
  const want = o => 0.5 * erfc(-Math.SQRT2 * o / w);
  let off = 0, step = 0, prev = null;
  for (let i = 0; i <= 100; i++) {
    const o = -0.05 + 0.001 * i, r = read({ shape: 'knife', offset: o }, {}) / P0;
    off = Math.max(off, Math.abs(r - want(o)));
    if (prev !== null) step = Math.max(step, Math.abs((r - prev) - (want(o) - want(o - 0.001))));
    prev = r;
  }
  for (const o of [-0.5, -0.2, 0.2, 0.5]) off = Math.max(off, Math.abs(read({ shape: 'knife', offset: o }, {}) / P0 - want(o)));
  assert.ok(off < 1e-4, 'off the erf by ' + off);
  // (each 1 um step changes the reading by about 1.6e-3: counted by points, it jumped by up to 1e-2)
  assert.ok(step < 1e-4, 'a step between neighbouring offsets off by ' + step);
});

test('a beam walked off a detector\u2019s rim reads a smooth curve', () => {
  // a 2 mm detector moved across the beam in 2 um steps, its rim nearing the beam's centre: second differences far below
  // the first (the beam's centre kept on the face: past it, the housing's share of the beam is another matter)
  const r = [];
  for (let i = 0; i <= 50; i++) r.push(read(null, { length: 2, y: 0.898 + 0.002 * i }));
  let d2 = 0; for (let i = 1; i < r.length - 1; i++) d2 = Math.max(d2, Math.abs(r[i + 1] - 2 * r[i] + r[i - 1]));
  const d1 = Math.max(...r.slice(1).map((v, i) => Math.abs(v - r[i])));
  assert.ok(r[0] > r[r.length - 1] && d1 > 0, 'it reads less as it leaves');
  assert.ok(d2 < 0.02 * d1, 'smooth: second differences ' + d2 + ' against first ' + d1);
});

/* A detector read from the diffracted field, under a steering mirror's drive: each level's field worked out (on the page
   in the worker, all the levels at once: detLevels is the worker's side). Its reading wanders a little from level to
   level, the field's own grain, and the drive's levels follow it to that and no finer. */
const E = await import('../../src/engines/elec.js');
const { portsOf } = await import('../../src/engines/fibre.js');
const ST = await import('../../src/state/project.js');
const { detectorField } = await import('../../src/engines/pd-cavity.js');
const { popRun } = await import('../../src/engines/beam-tree.js');
const { popScreenPrep } = await import('../../src/engines/diffraction.js');
const steerBench = (angle, gen) => {
  loadProject({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, name: 'f' + Math.random(), elements: [
    { type: 'source', id: 'S', name: 'Laser', x: -100, y: 0, angle: 0, wavelength: 633, width: 0.5, rays: 5, gauss: true, w0: 0.5, power: 1 },
    { type: 'mirror', id: 'M', name: 'Steer', x: 0, y: 0, angle, steer: true, length: 10, steerK: 0.05 },
    { type: 'stop', id: 'K', name: 'Knife', x: 0, y: 60, angle: 90, shape: 'knife', offset: 0 },
    { type: 'detector', id: 'D', name: 'PD', x: 0, y: 100, angle: 270, length: 10, fieldSample: true },
    ...(gen ? [{ type: 'elec', kind: 'sig', id: 'G', name: 'Gen', x: -60, y: 60, angle: 0, f: 1000, amp: 1, wave: 'sine' }] : [])], fibres: [] });
  if (gen) ST.project.fibres = [{ id: 'w', a: ['G', 0], b: ['M', portsOf(getEl('M')).length - 2], wire: true, path: [] }];
  TRACE.setLastTraceKey(null); TRACE.traceScene();
};
const fieldMw = () => { const el = getEl('D'), J = popScreenPrep(el); return detectorField(el, popRun(TRACE.lastTrace.beams, J.srcs, { keep: J.keep })).mw; };

test('the field worker\u2019s levels: the bench set as the page had it at each, read from the field as the page reads it', () => {
  const want = [-1, 0.4].map(v => { steerBench(135 + 0.05 * v, false); return fieldMw(); });
  steerBench(135, false);
  const got = E.detLevels([{ sets: [['M', { angle: 135 - 0.05 }, []]], ids: ['D'] }, { sets: [['M', { angle: 135 + 0.02 }, []]], ids: ['D', 'D'] }]);
  assert.equal(got[0][0].sum, want[0]);   // (each a detector: its power, its position outputs, its beats)
  assert.deepEqual(got[1].map(q => q.sum), [want[1], want[1]]);
  assert.equal(getEl('M').angle, 135, 'the bench put back');
});

test('a field-read detector under a sine drive: worked out, its DC and tone as the field read through one cycle', () => {
  steerBench(135, true);
  const R0 = E.solve();
  const S = R0.out.get('D#' + (portsOf(getEl('D')).length - 1));
  assert.ok(!S.refused, 'worked out: ' + S.refused);
  // the same, through 32 phases of the drive, each read from the field
  const N = 32, P = [];
  for (let i = 0; i < N; i++) { steerBench(135 + 0.05 * Math.cos(2 * Math.PI * i / N), false); P.push(fieldMw()); }
  const dc = P.reduce((a, b) => a + b) / N, h1 = 2 / N * Math.hypot(P.reduce((a, p, i) => a + p * Math.cos(2 * Math.PI * i / N), 0), P.reduce((a, p, i) => a + p * Math.sin(2 * Math.PI * i / N), 0));
  const t1 = S.tones.find(t => Math.abs(t.f - 1000) < 1e-6), a1 = Math.hypot(t1.re, t1.im);
  // (volts against milliwatts: the ratio of tone to DC, to the field's grain)
  assert.ok(Math.abs(a1 / S.dc - h1 / dc) < 2e-3 * (h1 / dc) + 2e-3, 'tone/DC ' + a1 / S.dc + ' against ' + h1 / dc);
});
