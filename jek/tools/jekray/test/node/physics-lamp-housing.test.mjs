/* A lamp in a housing: every ray through its opening, each carrying its share of the light that gets out (the cone's
   solid angle over the directions the lamp shines in), so what a detector reads is what it read without the housing */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const STATE = await import('../../src/state/project.js');
const { loadProject, lampRaysOf } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');

const byId = id => STATE.project.elements.find(e => e.id === id);
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' ' + a + ' vs ' + b);
function run(elements) { loadProject({ format: 'jekray', version: 1, elements, fibres: [] }); TRACE.setLastTraceKey(null); TRACE.traceScene(); return TRACE.lastTrace; }
const lamp = o => Object.assign({ type: 'lamp', id: 'L', name: 'Bulb', x: 0, y: 0, angle: 0, lampFlat: false, lampD: 0, wavelength: 580, power: 10, rays: 501, elev: 90 }, o);

test('a housing\u2019s share of the light is its cone\u2019s solid angle over the sphere (or the band the lamp shines in)', () => {
  for (const cone of [10, 60, 120, 200]) {
    run([lamp({ lampCone: cone })]);
    const th = cone / 2 * Math.PI / 180, L = lampRaysOf(byId('L'));
    near(L.share, (1 - Math.cos(th)) / 2, 1e-12, 'cone ' + cone);
    assert.equal(L.length, 501, 'every ray goes through the opening');
  }
  // a band to 20° up and down, and a cone tipped up past it: only the part inside the band, its share of the band
  run([lamp({ lampCone: 60, lampConeUp: 25, elev: 20 })]);
  const L = lampRaysOf(byId('L'));
  assert.ok(L.length > 50 && L.length < 501, 'part of the cone lies outside the band: ' + L.length);
  near(L.share, (1 - Math.cos(Math.PI / 6)) * 2 * Math.PI * (L.length / 501) / (4 * Math.PI * Math.sin(20 * Math.PI / 180)), 1e-12);
});

test('a detector behind a lamp reads the same with the housing on, from many more rays', () => {
  // a point lamp, a detector 20 mm across 100 mm off along its direction: 2.5 % of a circle's light, (1 - cos 5.7°)/2 of a sphere's
  const det = { type: 'detector', id: 'D', name: 'D', x: 100, y: 0, angle: 180, length: 20 };
  const read = o => { run([lamp(Object.assign({ rays: 501 }, o)), det]); return detectorReading(byId('D')).mw || 0; };
  const want = 10 * (1 - Math.cos(Math.atan(10 / 100))) / 2;      // a round detector's share of the sphere
  const open = read({ rays: 501 }), housed = read({ lampCone: 20 });
  assert.ok(housed > 0, 'light through the opening reaches it');
  near(housed, want, 0.12 * want, 'housed reads the detector\u2019s share of the sphere');
  near(open, want, 0.6 * want, 'and so does the open lamp, roughly, from its few rays');
});

test('a circular lamp in a housing shines across its opening, each ray carrying the opening over 360° of its light', () => {
  const det = { type: 'detector', id: 'D', name: 'D', x: 100, y: 0, angle: 180, length: 20 };
  const read = o => { run([{ type: 'lamp2d', id: 'L', name: 'Ring', x: 0, y: 0, angle: 0, wavelength: 580, power: 10, ...o }, det]); return detectorReading(byId('D')).mw || 0; };
  const open = read({ rays: 501 }), housed = read({ rays: 360, lampCone: 36 });
  const want = 10 * 2 * Math.atan(10 / 100) / (2 * Math.PI);
  near(open, want, 0.08 * want, 'the open ring: the angle the detector spans over 360°, to a ray of its 501');
  near(housed, want, 0.03 * want, 'the housed ring reads it closer, from its rays spent across the opening');
  assert.equal(byId('L').divergence, 36, 'its fan is the opening');
});
