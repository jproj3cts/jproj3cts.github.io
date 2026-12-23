/* A setting swept past what its part can be: the sweep's From and To come to its limit (US-173), and a scan's step where the
   part cannot be reads nothing and says why. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();                                       // first: the page's stand-ins, then the modules in order
const SW = await import('../../src/ui/sweeps.js'), O = await import('../../src/ui/optimise.js');

const lens = o => ({ type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }], ...o });
const source = { type: 'source', id: 's1', name: 'S', x: -100, y: 0, angle: 0, width: 10, wavelength: 633, rays: 21 };
const open = async L => { await openBench({ format: 'jekray', version: 1, light: { rays: true, envelope: false, field: false }, elements: [source, L, { type: 'screen', id: 'sc', name: 'T', x: 40, y: 0, angle: 180, length: 40 }] }); return id => E.ST.project.elements.find(e => e.id === id); };

test('a value past a setting’s limit is told from one it takes, one it rounds and an angle it brings round', async () => {
  const el = await open(lens()), L = el('L'), S = el('s1'), was = JSON.stringify([L, S]);
  assert.equal(SW.sweepLimit(L, 'gaps.0', -5), 0);
  assert.equal(SW.sweepLimit(L, 'gaps.0', 0), null);
  assert.equal(SW.sweepLimit(L, 'gaps.0', 5.4), null);
  assert.equal(SW.sweepLimit(L, 'diameter', -1), 0.1);
  assert.equal(SW.sweepLimit(S, 'wavelength', 20), 100);
  assert.equal(SW.sweepLimit(S, 'rays', 900), 501);
  assert.equal(SW.sweepLimit(S, 'rays', 12.4), null, 'rounded');
  assert.equal(SW.sweepLimit(S, 'polAngle', -30), null, 'brought round');
  for (const [p, v] of [['x', -500], ['angle', -400], ['surfaces.0.R', -30], ['surfaces.0.R', 0]]) assert.equal(SW.sweepLimit(L, p, v), null, p);
  assert.equal(JSON.stringify([L, S]), was, 'the parts as they were');
});
test('a scan reads nothing where the lens cannot be, and says why', async () => {
  const el = await open(lens()), L = el('L');
  L.sweeps = { 'gaps.0': { min: -5, max: 5.4, freq: 0.5, phase: 0, wave: 'sine' } };
  const pts = O.scanSweep(L, 'gaps.0', el('sc'), 'rms', 53);
  assert.equal(pts.length, 53);
  for (const q of pts) {
    const at = q.v.toFixed(2) + ' mm: ' + q.why;
    if (q.v < 0) { assert.equal(q.raw, null, at); assert.match(q.why, /limited to 0 or more/, at); }
    else { assert.ok(q.raw > 0, at); assert.equal(q.why, undefined, at); }
  }
  assert.equal(L.gaps[0], 3.6, 'put back');
});
