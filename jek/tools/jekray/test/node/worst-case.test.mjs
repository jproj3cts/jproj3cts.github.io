/* Sweeps › Tolerance › Worst case: every setting at an end of its spread at once, really traced there. A lens and a
   screen moved apart defocus together, more than their swings alone add up to; the result is the largest of the bench
   set by hand at each combination of ends. With more settings than are traced in full, the search finds the same. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';

const sw = tol => ({ min: -5, max: 5, freq: 0.25, phase: 0, wave: 'sine', tol });
const bench = () => ({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false }, elements: [
  { type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 633, gauss: true, w0: 1, sweeps: { y: sw(0.2), angle: sw(0.1), power: { ...sw(0.05), min: 0.5, max: 1.5 } } },
  { type: 'lens', id: 'L', name: 'Lens', x: 0, y: 0, angle: 0, diameter: 25, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [4], materials: [{ glass: 'N-BK7' }], sweeps: { x: sw(0.5), y: sw(0.3), angle: sw(0.4), 'gaps.0': { ...sw(0.05), min: 3, max: 5 } } },
  { type: 'screen', id: 'Sc', name: 'Screen', x: 49.3, y: 0, angle: 180, length: 20, sweeps: { x: { ...sw(0.5), min: 40, max: 60 }, y: sw(0.2), angle: sw(1) } }] });
const finish = g => { let r; do r = g.next(); while (!r.done); return r.value; };

test('two settings at their limits together are traced there: worse than their swings alone added up, and the bench put back', async () => {
  const B = await openBench(bench()), { EL } = await engine(), O = await import('../../src/ui/optimise.js');
  const lens = EL.getEl('L'), screen = EL.getEl('Sc'), vars = [[lens, 'x'], [screen, 'x']];
  // (the screen at the focus: the best of where it stands)
  let at = 49.3, least = Infinity;
  for (let x = 45; x < 55; x += 0.05) { B.set('Screen', 'x', x).trace(); const v = O.metricRaw(screen, 'bw'); if (v < least) { least = v; at = x; } }
  B.set('Screen', 'x', at).trace();
  const byHand = [];
  for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) { B.set('Lens', 'x', a).set('Screen', 'x', at + b).trace(); byHand.push(O.metricRaw(screen, 'bw')); }
  B.set('Lens', 'x', 0).set('Screen', 'x', at).trace();
  const W = finish(O.worstCaseGen(vars, screen, 'bw')), S = O.sensitivity(vars, screen, 'bw');
  assert.deepEqual([W.tried, W.of, W.met, W.none], [4, 4, 0, 0]);
  assert.deepEqual(W.samples, byHand.slice().sort((a, b) => a - b));
  assert.equal(W.worst, Math.max(...byHand));
  assert.equal(W.nominal, S.base);
  assert.notEqual(W.at[0].hi, W.at[1].hi, 'one towards the other, or both away');
  assert.ok(Math.abs(Math.abs(W.at[0].v) - 0.5) < 1e-12 && Math.abs(Math.abs(W.at[1].v - at) - 0.5) < 1e-12);
  const added = S.rows.reduce((a, r) => a + r.worst, 0);
  assert.ok(W.worst - W.nominal > 1.1 * added, (W.worst - W.nominal) + ' against ' + added);
  assert.deepEqual([lens.x, screen.x], [0, at]);
});

test('more settings than are traced in full: the search says how many it traced, and finds what every combination finds', async () => {
  await openBench(bench());
  const { EL } = await engine(), O = await import('../../src/ui/optimise.js');
  const all = ['S', 'L', 'Sc'].flatMap(id => Object.keys(EL.getEl(id).sweeps).map(p => [EL.getEl(id), p])), screen = EL.getEl('Sc');
  assert.equal(all.length, 10);
  const W = finish(O.worstCaseGen(all, screen, 'bw'));
  assert.equal(W.of, 1024);
  assert.ok(W.tried >= 10 && W.tried < 200, String(W.tried));
  // every combination, by the full run over eight with the other two held at each of their ends
  const held = [[EL.getEl('S'), 'power'], [screen, 'y']], rest = all.filter(([e, p]) => !held.some(([a, b]) => a === e && b === p));
  let most = -Infinity;
  for (let m = 0; m < 4; m++) {
    const was = held.map(([e, p]) => e[p]);
    held.forEach(([e, p], i) => { e[p] = was[i] + (m >> i & 1 ? 1 : -1) * e.sweeps[p].tol; });
    const F = finish(O.worstCaseGen(rest, screen, 'bw'));
    assert.equal(F.tried, 256);
    most = Math.max(most, F.worst);
    held.forEach(([e, p], i) => { e[p] = was[i]; });
  }
  assert.ok(W.worst <= most * (1 + 1e-9) && W.worst > most * (1 - 1e-6), W.worst + ' against ' + most);
});
