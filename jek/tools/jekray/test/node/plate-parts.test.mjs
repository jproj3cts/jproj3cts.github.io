/* The Window and the Plate beam splitter as Add puts them down: flat glass traced by its own faces, the splitter's halves,
   its weak back reflection and the light's sideways shift against closed forms worked out here */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '?test', href: '' };
workerShim();
const { loadProject, makeElement } = await import('../../src/state/elements.js');
const ST = await import('../../src/state/project.js');
const TRACE = await import('../../src/engines/trace.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');
const { refIndex } = await import('../../src/core/glass.js');

const laser = (nm, pol, gauss = true) => ({ type: 'source', name: 'Laser', x: -100, y: 0, angle: 0, wavelength: nm, power: 1, pol, gauss, w0: 0.5, z0: 0, rays: 1, width: 1 });
const meter = (name, x, y, angle) => ({ type: 'detector', name, x, y, angle, length: 10, eta: 1 });
const run = (nm, pol, key, gauss) => {
  loadProject({ format: 'jekray', version: 1, name: 'p', minPower: 1e-9, elements: [laser(nm, pol, gauss)] });
  const el = JSON.parse(JSON.stringify(makeElement(key, 0, 0)));
  loadProject({ format: 'jekray', version: 1, name: 'p', minPower: 1e-9, elements: [laser(nm, pol, gauss), el, meter('On', 100, 0, 180), meter('Up', 0, 100, -90)] });
  TRACE.setLastTraceKey(null); TRACE.traceScene();
  const mw = n => detectorReading(ST.project.elements.find(e => e.name === n)).mw;
  return { el: ST.project.elements[1], on: mw('On'), up: mw('Up') };
};
const N = nm => refIndex({ glass: 'N-BK7' }, nm);

test('a window passes what two bare faces pass, and has no focal length', () => {
  const { el, on } = run(633, 's', 'window'), R = ((N(633) - 1) / (N(633) + 1)) ** 2;
  // (all its internal echoes added as powers would be (1 - R)/(1 + R); as light of one phase, between that and its etalon's ends)
  const T0 = (1 - R) ** 2 / (1 + R) ** 2;
  assert.ok(on > T0 - 1e-3 && on <= 1 + 1e-9, String(on));
  assert.ok(el.name.startsWith('Window')); assert.ok(ST.flatPlate(el)); assert.equal(ST.typeLabel(el), 'Flat plate');
});
test('a plate beam splitter put on level light sends half of it up and half on, at the bench’s own wavelength', () => {
  for (const nm of [400, 633, 1064, 1550]) {
    const s = run(nm, 's', 'platesplit'), p = run(nm, 'p', 'platesplit');
    assert.ok(Math.abs((s.up + p.up) / 2 - 0.5) < 0.03, nm + ' reflects ' + (s.up + p.up) / 2);
    assert.ok(Math.abs((s.on + p.on) / 2 - 0.5) < 0.05, nm + ' passes ' + (s.on + p.on) / 2);
    assert.ok(s.up > p.up, 's reflects more than p'); assert.equal(ST.typeLabel(s.el), 'Plate beam splitter');
    for (const q of [s, p]) assert.ok(q.up + q.on <= 1 + 1e-6 && q.up + q.on > 0.9, 'all but the back face’s share accounted for');
    assert.equal(s.el.surfaces[0].coat.design, nm);
  }
});
test('the light through the plate is moved across by the plate’s closed form', () => {
  run(633, 'p', 'platesplit', false);
  const n = N(633), t = 3, a = Math.PI / 4, want = t * Math.sin(a) * (1 - Math.cos(a) / Math.sqrt(n * n - Math.sin(a) ** 2));
  // (the strongest ray that goes on past the plate: its last point is on the meter at x = 100)
  const on = TRACE.lastTrace.rays.filter(r => Math.abs(r.pts[r.pts.length - 2] - 100) < 0.1).sort((p, q) => q.w - p.w)[0];
  assert.ok(on, 'the light goes on level');
  assert.ok(Math.abs(Math.abs(on.pts[on.pts.length - 1]) - want) < 1e-6, want + ' vs ' + on.pts[on.pts.length - 1]);
});
