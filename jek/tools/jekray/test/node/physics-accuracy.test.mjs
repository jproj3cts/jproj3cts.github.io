/* The bench's accuracy (state/accuracy.js): Draft, Normal or Fine sets how finely the light is worked out, never what
   it is. Normal is what a bench always had (its file unchanged); a count set by hand stays; a fibre tip's and a new
   part's counts follow; and a finer level gives the same answer, closer to the converged one. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';

const LM = { rays: { rays: true, envelope: false, field: false }, gauss: { rays: false, envelope: true, field: false }, field: { rays: false, envelope: false, field: true } };
const bench = (elements, o = {}) => ({ format: 'jekray', version: 1, minPower: 0.1, light: LM.gauss, ...o, elements });
const src = o => Object.assign({ type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 633, width: 2, rays: 11, gauss: true, w0: 1, z0: 0 }, o);
const screen = o => Object.assign({ type: 'screen', id: 'Sc', name: 'Sc', x: 60, y: 0, angle: 180, length: 20 }, o);

test('Normal is the bench as it always was: a file opened and saved again carries no accuracy, and its counts are its own', async () => {
  const B = await openBench(bench([src(), screen()]));
  const E = await engine();
  assert.equal(B.accuracy(), 'normal');
  const S = E.EL.serialize();
  assert.equal(S.accuracy, undefined);
  assert.equal(S.elements.find(e => e.id === 'S').rays, 11);
  assert.equal(S.elements.find(e => e.id === 'S').popN, 256);
});

test('Fine doubles the rays and the grid of a source that follows the bench, and lowers the power floor; Draft halves them; a count set by hand stays', async () => {
  const B = await openBench(bench([src(), src({ id: 'H', name: 'H', y: 20, rays: 7, popN: 1024 }), src({ id: 'K', name: 'K', y: -20, raysSet: true, popSet: true }),
    { type: 'fibre', id: 'T', name: 'T', x: 0, y: 40, angle: 0, core: 8.2, na: 0.14 }, screen()]));
  B.accuracy('fine');
  const g = n => B.element(n);
  assert.deepEqual([g('S').rays, g('S').popN], [22, 512]);
  assert.deepEqual([g('H').rays, g('H').popN], [7, 1024]);            // set by hand: not the level's own figures
  assert.deepEqual([g('K').rays, g('K').popN], [11, 256]);            // set by hand, at Normal's figures
  assert.deepEqual([g('T').emitRays, g('T').popN], [10, 512]);
  assert.equal((await engine()).ST.project.minPower, 0.01);
  B.accuracy('draft');
  assert.deepEqual([g('S').rays, g('S').popN, g('T').emitRays], [6, 128, 3]);
  assert.equal((await engine()).ST.project.minPower, 1);
  B.accuracy('normal');
  assert.deepEqual([g('S').rays, g('S').popN, g('T').emitRays], [11, 256, 5]);
  assert.equal((await engine()).ST.project.minPower, 0.1);
});

test('A power floor set by hand stays, and a lamp\u2019s rays in all follow', async () => {
  const B = await openBench(bench([{ type: 'source', id: 'L', name: 'L', lamp: true, x: 0, y: 0, wavelength: 580, rays: 500, lampD: 1, elev: 90 }, screen()], { minPower: 0.5 }));
  B.accuracy('fine');
  assert.equal(B.element('L').rays, 1000);
  assert.equal((await engine()).ST.project.minPower, 0.5);
});

test('A bench saved at Fine opens at Fine, its parts still following it', async () => {
  const B0 = await openBench(bench([src(), screen()]));
  B0.accuracy('fine');
  const E = await engine(), S = JSON.parse(JSON.stringify(E.EL.serialize()));
  assert.equal(S.accuracy, 'fine');
  const B = await openBench(S);
  assert.equal(B.accuracy(), 'fine');
  B.accuracy('normal');
  assert.deepEqual([B.element('S').rays, B.element('S').popN], [11, 256]);
});

test('A new part is made at the bench\u2019s accuracy', async () => {
  await openBench(bench([screen()], { accuracy: 'draft' }));
  const E = await engine(), el = E.EL.makeElement('source', 0, 0);
  assert.deepEqual([el.rays, el.popN], [6, 128]);
});

test('A slit\u2019s diffracted light on a far detector: each finer level closer to the last, as a converging answer is', async () => {
  // (a 0.5 mm waist through a 0.6 mm slit, read 200 mm on by a 1 mm detector in the diffracted field)
  const B = await openBench(bench([src({ w0: 0.5, power: 1 }), { type: 'stop', id: 'K', name: 'K', x: 0, y: 0, angle: 0, shape: 'slit', width: 0.6, outer: 25.4 },
    { type: 'detector', id: 'D', name: 'D', x: 200, y: 0, angle: 180, length: 1, material: 'si' }], { light: LM.field }));
  const at = level => { B.accuracy(level); B.trace(); return B.detector('D').mw; };
  const d = at('draft'), n = at('normal'), f = at('fine');
  assert.ok(Math.abs(f - n) < 0.5 * Math.abs(n - d), JSON.stringify({ d, n, f }));
  assert.ok(Math.abs(f - n) < 0.02 * n, JSON.stringify({ d, n, f }));
});

test('Custom: each setting its own, saved with the bench; a follower moves to the custom grid and rays, the engines\u2019 knobs to their factors', async () => {
  const B = await openBench(bench([src(), screen()]));
  const E = await engine(), A = E.ACC;
  A.setAccuracy('custom', { rays: 3, grid: 1024, floor: 0.05, vol: 2, map: 0.5 });
  assert.equal(B.accuracy(), 'custom');
  assert.deepEqual([B.element('S').rays, B.element('S').popN], [33, 1024]);
  assert.equal(E.ST.project.minPower, 0.05);
  assert.equal(A.accN(96, 24, 192, 'vol'), 192);
  assert.equal(A.accN(128, 32, 512, 'map'), 64);
  assert.equal(A.accN(64, 16, 256, 'pupil'), 64);                    // left out: Normal's
  const S = JSON.parse(JSON.stringify(E.EL.serialize()));
  assert.equal(S.accuracy, 'custom');
  assert.deepEqual(S.accCustom, { rays: 3, grid: 1024, floor: 0.05, map: 0.5, vol: 2, pupil: 1, dip: 1, cone: 1, cav: 1 });
  const B2 = await openBench(S);
  assert.equal(B2.accuracy(), 'custom');
  B2.accuracy('normal');
  assert.deepEqual([B2.element('S').rays, B2.element('S').popN, E.ST.project.minPower], [11, 256, 0.1]);
  // (a Custom spec read from a file kept in its ranges)
  assert.deepEqual(A.normAccCustom({ rays: 99, grid: 300, vol: 0 }), { rays: 10, grid: 256, floor: 0.1, map: 1, vol: 1, pupil: 1, dip: 1, cone: 1, cav: 1 });
});
