/* A screen's irradiance map where the light's fringes are finer than its pixels: each pixel the mean over its own area, so
   none show that are not there (test/usersim/SPEED-BUGS.md, SP-31). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';

const E = await engine(), BT = await import('../../src/engines/beam-tree.js'), DIF = await import('../../src/engines/diffraction.js'), FW = await import('../../src/engines/field-wasm.js');
/* a Michelson with one mirror turned: what its screen's map is, and how it was timed */
async function mich(turn, w0 = 3) {
  const B = await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, elements: [
    { type: 'source', id: 'S', name: 'Laser', x: -60, y: 0, angle: 0, wavelength: 584.29, gauss: true, w0, width: 2 * w0, rays: 7 }, { type: 'cube', id: 'B', name: 'Cube', x: 0, y: 0, angle: 0, size: 25.4 },
    { type: 'mirror', id: 'M1', name: 'M1', x: 50, y: 0, angle: 180, length: 25.4 }, { type: 'mirror', id: 'M2', name: 'M2', x: 0, y: 50, angle: -90 + turn, length: 25.4 }, { type: 'screen', id: 'D', name: 'Screen', x: 0, y: -50, angle: 90, length: 25 }] });
  B.trace();
  const el = E.ST.project.elements.find(e => e.id === 'D'), J = DIF.popScreenPrep(el), R = BT.popRun(E.TRACE.lastTrace.beams, J.srcs, { keep: J.keep });
  const D = DIF.popDiffraction(el, R, { noStrehl: true, noTrap: true });
  return { D, again: () => DIF.popDiffraction(el, R, { noStrehl: true, noTrap: true }) };
}
/* how far the map swings about the two beams' own powers added, where their light is */
function swing(M) {
  const top = M.inc.reduce((a, b) => Math.max(a, b), 0); let s = 0;
  for (let i = 0; i < M.v.length; i++) if (M.inc[i] > 0.5 * top) s = Math.max(s, Math.abs(M.v[i] / M.inc[i] - 1));
  return s;
}
const fringe = turn => 584.29e-6 / (2 * turn * Math.PI / 180);

test('fringes finer than the map’s pixels come out as their mean, and not as false ones (SP-31)', async () => {
  for (const turn of [0.776, 1.7, 3.1]) {
    const { D } = await mich(turn), M = D.map, x = Math.PI * (M.u1 - M.u0) / M.n / fringe(turn), left = Math.abs(Math.sin(x) / x);
    assert.ok(D.fine);
    // two equal beams' fringes have a contrast of 1; over a pixel that spans f of a fringe, sinc(f) is left
    assert.ok(swing(M) < left + 0.02, turn + '°: ' + swing(M) + ', of ' + left + ' left; ' + M.n + ' pixels');
    if (turn < 1) assert.ok(D.visibility > 0.98, 'the fringes themselves are as deep as ever: ' + D.visibility);
    // the brightest point is still a fringe's crest: four times one beam's own power there
    if (turn < 1) assert.ok(D.peak > 0.0417, 'peak ' + D.peak);
    assert.ok(Math.abs(D.interference - 1) < 0.01, 'and the power is the beams’ own: ' + D.interference);
  }
  assert.ok(swing((await mich(3.1)).D.map) < 0.25);
});

test('a map that has its fringes shows them as they are', async () => {
  const { D } = await mich(0.02);
  assert.ok(!D.fine); assert.ok(swing(D.map) > 0.98, String(swing(D.map)));
});

test('the means are the same in the page’s own arithmetic and in the module’s', async () => {
  FW.setFieldWasm(false); const a = (await mich(1.7)).D.map; FW.setFieldWasm(true); const { D, again } = await mich(1.7), b = D.map;
  for (const k of ['v', 'inc', 's1', 's2', 's3', 'ph', 'pa']) assert.ok(a[k].every((x, i) => Object.is(x, b[k][i]) || x === b[k][i]), k);
  assert.ok(FW.fieldWasmWays().has('screen map, means over its pixels'));
  const t0 = performance.now(); again(); console.log('a map of ' + b.n + ': ' + (performance.now() - t0).toFixed(0) + ' ms');
});

test('a spot smaller than the map’s pixels gives each its mean, not what its middle happens to hold (SP-31)', async () => {
  // a small round spot 40 mm off a wide one of another laser, on one map: the whole spot's power lies on the map
  const B = await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, elements: [
    { type: 'source', id: 'A', name: 'A', x: -60, y: 0, angle: 0, wavelength: 633, gauss: true, w0: 4, width: 8, rays: 1 },
    { type: 'source', id: 'C', name: 'C', x: -60, y: 5.031, angle: 0, wavelength: 780, gauss: true, w0: 0.1, z0: 60, width: 0.2, rays: 1 },
    { type: 'screen', id: 'D', name: 'Screen', x: 0, y: 0, angle: 180, length: 40 }] });
  B.trace();
  const el = E.ST.project.elements.find(e => e.id === 'D'), J = DIF.popScreenPrep(el), R = BT.popRun(E.TRACE.lastTrace.beams, J.srcs, { keep: J.keep });
  const M = DIF.popDiffraction(el, R, { noStrehl: true, noTrap: true }).map, a = ((M.u1 - M.u0) / M.n) ** 2;
  assert.ok(M.n <= 170 && Math.sqrt(a) > 0.1, 'its pixels: ' + Math.sqrt(a) + ' mm');
  const on = M.bands.map(b => b.v.reduce((s, v) => s + v, 0) * a);
  assert.ok(Math.abs(on[0] / on[1] - 1) < 0.02, 'two lasers of one power, each all on the map: ' + on);
});
