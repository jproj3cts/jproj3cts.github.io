/* What the owner chose of the user simulator's findings (test/usersim/USERSIM-BUGS.md): how wide a beam is on a screen, a solid
   in the beam's way, a rotator's housing, a screen's back. Each held against its closed form, or the rays. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../src/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const ST = await import('../../src/state/project.js');
const TRACE = await import('../../src/engines/trace.js');
const { screenStats, widthName } = await import('../../src/engines/screen-stats.js');
const { metricName, metricRaw } = await import('../../src/ui/optimise.js');
const { gatherData } = await import('../../src/engines/data-export.js');

const LIGHT = { rays: { rays: true, envelope: false, field: false }, gauss: { rays: false, envelope: true, field: false }, field: { rays: false, envelope: false, field: true } };
const load = (elements, m = 'gauss', more) => { loadProject({ format: 'jekray', version: 1, name: 'choices', elements, light: LIGHT[m], ...more }); TRACE.setLastTraceKey(null); TRACE.traceScene(); return TRACE.lastTrace; };
const byId = id => ST.project.elements.find(e => e.id === id);
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b} (within ${tol})`);
const SRC = { type: 'source', id: 'S', name: 'S', x: 0, y: 0, angle: 0, wavelength: 633, power: 1, width: 4, rays: 11, pattern: 'line', gauss: true, w0: 1, z0: 0, pol: 'p' };

// US-55: it was the width of the grid the beam was worked out on, 8w
test('a Gaussian beam on a screen is 2w wide (1/e²), and a fan of rays as wide as its outermost rays', async () => {
  const L = 3000, w = Math.hypot(1, L * 633e-6 / Math.PI), scr = { type: 'screen', id: 'D', name: 'D', x: L, y: 0, angle: 180, length: 25 };
  for (const m of ['gauss', 'field']) {
    load([SRC, scr], m);
    const st = screenStats(byId('D'));
    near(st.full, 2 * w, 2e-3 * w, m);
    assert.equal(widthName(st), 'Width (1/e²)');
    assert.equal(metricName('full', byId('D')), 'Width (1/e²)');
    assert.equal(metricRaw(byId('D'), 'full'), st.full);
    const D = JSON.stringify((await gatherData(['readouts'])));
    assert.ok(D.includes('Width (1/e²)') && !D.includes('Full width'), 'the export names it so');
  }
  load([SRC, scr], 'rays');
  near(screenStats(byId('D')).full, 4, 1e-9, 'rays');
  assert.equal(metricName('full', byId('D')), 'Full width');
  // a source with no beam is rays in every light model, and as wide as they are
  load([{ ...SRC, gauss: false }, scr], 'gauss');
  near(screenStats(byId('D')).full, 4, 1e-9, 'rays alone in Gaussian light');
  assert.equal(widthName(screenStats(byId('D'))), 'Full width');
});
