/* What a part's Readout, the Bench panel and the line under a part's name say of what they read: each figure there is, in
   words that fit it (test/usersim/SPEED-BUGS.md, SP-274 on). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openBench, engine } from '../../headless.mjs';

const E = await engine(), RO = await import('../../src/ui/readouts.js');
const demo = name => JSON.parse(readFileSync(new URL('../../../demos/' + name + '.jekray', import.meta.url)));
const LIGHT = { rays: { rays: true, envelope: false, field: false }, gauss: { rays: false, envelope: true, field: false }, field: { rays: false, envelope: false, field: true } };
const open = async (bench, light) => { const B = await openBench({ format: 'jekray', version: 1, ...bench, ...(light ? { light: LIGHT[light] } : {}) }); B.trace(); return B; };
const by = id => E.ST.project.elements.find(e => e.id === id);
const near = (got, want, tol, what) => assert.ok(Math.abs(got / want - 1) < tol, `${what}: ${got}, by hand ${want}`);
const SRC = { type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 633, width: 4, rays: 9, power: 1, pol: 's' };
const SCREEN = { type: 'screen', id: 'D', name: 'D', x: 60, y: 0, angle: 180, length: 20 };

test('the f/number of a lamp that spreads is that of its own cone where it comes to its focus (SP-278)', async () => {
  await open(demo('czerny-turner'), 'rays');
  const rows = Object.fromEntries(RO.benchReadout()[0]), L = E.TRACE.lastTrace;
  // its green line's rays as they land on the detector: the angle between the outermost two
  const at = L.screens.D.filter(q => Math.abs(q.nm - 546.1) < 0.01).map(q => Math.asin(q.dly)), half = (Math.max(...at) - Math.min(...at)) / 2;
  near(parseFloat(rows['Working f/number'].slice(2)), 1 / (2 * Math.tan(half)), 0.01, 'f/number');
  near(rows['Working NA'], Math.sin(half), 0.01, 'NA');
  // a 5 degree fan at twice a lens's focal length comes back together at the same angle, or at what an iris at the lens lets by
  const relay = more => ({ elements: [{ ...SRC, x: -200, width: 0.1, divergence: 5 }, { type: 'mask', id: 'L', name: 'L', x: 0, y: 0, angle: 0, length: 25.4, ideal: 'lens', amp: '1', delay: '-(sqrt(r^2+100^2)-100)/lambda' }, { ...SCREEN, x: 200 }, ...more] });
  await open(relay([]), 'rays');
  near(E.TRACE.lastTrace.systems[E.ST.project.tab].fnum, 1 / (2 * Math.tan(2.5 * Math.PI / 180)), 0.02, 'one to one');
  await open(relay([{ type: 'stop', id: 'I', name: 'I', x: -5, y: 0, angle: 0, aperture: 4 }]), 'rays');
  near(E.TRACE.lastTrace.systems[E.ST.project.tab].fnum, 200 / (4 * 200 / 195), 0.02, 'through a 4 mm iris');
  // parallel light: as before, the focal length over the beam's width
  await open({ elements: [SRC, { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: null }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] }, SCREEN] }, 'rays');
  const s = E.TRACE.lastTrace.systems[E.ST.project.tab];
  near(s.fnum, s.efl / 4, 1e-6, 'parallel light');
});
