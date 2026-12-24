/* The system focal length, found by probe rays down the source's axis, with something standing behind a screen that ends the
   light (SP-116): a block there took it away */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
import { meshEncode } from '../../src/core/stl.js';

const E = await engine();
const P = [[-5, -5], [5, -5], [5, 5], [-5, 5]], T = [], tri = (p, q, r) => T.push(...p, ...q, ...r), lo = P.map(p => [...p, -5]), hi = P.map(p => [...p, 5]);
for (let i = 1; i < 3; i++) { tri(lo[0], lo[i + 1], lo[i]); tri(hi[0], hi[i], hi[i + 1]); }
for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tri(lo[i], lo[j], hi[j]); tri(lo[i], hi[j], hi[i]); }
const src = { type: 'source', id: 'S', name: 'S', x: -100, y: 0, angle: 0, wavelength: 587.56, width: 4, rays: 11, power: 1 };
const lens = (id, x) => ({ type: 'lens', id, name: id, x, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] });
const screen = (id, x, absorb = true) => ({ type: 'screen', id, name: id, x, y: 0, angle: 180, length: 60, absorb });
const block = (x, y = 0) => ({ type: 'stl', id: 'B', name: 'B', x, y, angle: 0, mesh: meshEncode(T, 'block'), units: 'mm' });
const run = async (els, from = src) => { const B = await openBench({ format: 'jekray', version: 1, light: { rays: true }, elements: [from, ...els], fibres: [] }); B.trace(); const L = E.TRACE.lastTrace, b = Object.keys(L.systems)[0]; return { S: L.systems[b], stop: L.tally[b] && L.tally[b].axisStop }; };
// a thick lens in air (N-BK7 at the d line, 1.51680): 1/f = (n − 1)(2/R − (n − 1) t / (n R²))
const n = 1.5168, F = 1 / ((n - 1) * (2 / 51.5 - (n - 1) * 3.6 / (n * 51.5 ** 2)));

test('a block behind a screen that ends the light leaves the system focal length as it was', async () => {
  const was = await run([lens('L', 0), screen('D', 49)]);
  assert.ok(Math.abs(was.S.efl - F) < 0.002 * F, was.S.efl + ' vs ' + F);
  for (const y of [0, 5.02, -5.02]) {                 // (over all three probe rays, or an outer one or two alone)
    const now = await run([lens('L', 0), screen('D', 49), block(100, y)]);
    assert.ok(now.S, 'a focal length with the block at y ' + y + ' (stopped by ' + now.stop + ')');
    for (const k of ['efl', 'bfd', 'na']) assert.ok(Math.abs(now.S[k] - was.S[k]) < 1e-9 * Math.abs(was.S[k]), k + ' ' + now.S[k] + ' vs ' + was.S[k]);
  }
});
test('a block in the light still takes it away, and a lens behind the screen counts as before', async () => {
  assert.equal((await run([lens('L', 0), block(30)])).S, null);
  assert.equal((await run([lens('L', 0), block(30)])).stop, 'B');
  assert.equal((await run([lens('L', 0), screen('D', 49, false), block(100)])).S, null, 'a screen the light goes through ends nothing');
  const two = await run([lens('L', 0), screen('D', 49), lens('L2', 60)]), then = await run([lens('L', 0), screen('D', 49), lens('L2', 60), block(200)]);
  assert.ok(Math.abs(two.S.efl - F) > 0.1 * F);
  // (stopped after both: as it was at the screen)
  assert.ok(Math.abs(then.S.efl - F) < 0.002 * F);
});
test('a lamp whose light spreads keeps the f/number of its own cone too', async () => {
  const lamp = { ...src, width: 0.5, divergence: 4, lamp: true };
  for (const on of [[lens('L', 0), screen('D', 200)], [lens('L', 0), screen('D', 200), block(230)], [lens('L', 0), screen('D', 200), block(230, 5.02)]]) {
    const { S } = await run(on, lamp), was = (await run([lens('L', 0), screen('D', 200)], lamp)).S;
    assert.ok(was.fan && was.fnum > 0, 'a cone: ' + JSON.stringify([was.fan, was.fnum]));
    for (const k of ['efl', 'fnum', 'na']) assert.ok(S && Math.abs(S[k] - was[k]) < 1e-9 * Math.abs(was[k]), k + ' ' + (S && S[k]) + ' vs ' + was[k]);
  }
});
