// A sweep's spread for a tolerance study (Sweeps › Tolerance): ± about the setting's value, kept in the bench file
// beside From–To; with none, a study moves it through its From–To range, as every bench saved before had it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';

const LM = { rays: true, envelope: false, field: false };
const bench = (sweep, o = {}) => ({ format: 'jekray', version: 1, light: LM, ...o, elements: [
  { type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 633, width: 10, rays: 15 },
  { type: 'lens', id: 'L', name: 'Lens', x: 0, y: 0, angle: 0, diameter: 25, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [4], materials: [{ glass: 'N-BK7' }],
    sweeps: { x: Object.assign({ min: -1, max: 1, freq: 0.25, phase: 0, wave: 'sine' }, sweep) } },
  { type: 'screen', id: 'Sc', name: 'Screen', x: 60, y: 0, angle: 180, length: 20 }] });

test('a sweep keeps its spread through saving and opening; a spread that is not a positive number is dropped', async () => {
  for (const [tol, kept] of [[0.25, 0.25], [3, 3], [0, undefined], [-1, undefined], ['x', undefined], [undefined, undefined]]) {
    const B = await openBench(bench(tol === undefined ? {} : { tol }));
    const saved = B.serialize(), sw = saved.elements.find(e => e.name === 'Lens').sweeps.x;
    assert.equal(sw.tol, kept, 'tol ' + tol);
    const again = await openBench(Object.assign({ format: 'jekray', version: 1 }, saved));
    assert.equal(again.serialize().elements.find(e => e.name === 'Lens').sweeps.x.tol, kept, 'reopened, tol ' + tol);
    assert.deepEqual([sw.min, sw.max], [-1, 1], 'its range as it was');
  }
});

test('Sensitivity (and Monte Carlo, through the same tolSpread) moves a setting through its spread, ± about where it is; with none, through its From–To range as before', async () => {
  await engine();
  const O = await import('../../src/ui/optimise.js');
  const read = async (sweep, at = 0) => {
    const B = await openBench(bench(sweep));
    B.set('Lens', 'x', at);
    const ST = (await engine()).ST, lens = ST.allParts().find(e => e.name === 'Lens'), screen = ST.allParts().find(e => e.name === 'Screen');
    return { lens, screen, spread: O.tolSpread(lens, 'x', at), S: O.sensitivity([[lens, 'x']], screen, 'rms') };
  };
  // none: the range, wherever the setting stands (as benches had it before a sweep kept a spread)
  const old = await read({});
  assert.deepEqual(old.spread, [-1, 1]);
  assert.deepEqual((await read({}, 0.5)).spread, [-1, 1]);
  // ± about the value
  assert.deepEqual((await read({ tol: 0.25 }, 0.5)).spread, [0.25, 0.75]);
  // ±1 about 0 is the old range: the same result to the last digit
  const same = await read({ tol: 1 });
  assert.equal(same.S.rows[0].worst, old.S.rows[0].worst);
  assert.equal(same.S.rows[0].lo, old.S.rows[0].lo);
  assert.equal(same.S.rows[0].hi, old.S.rows[0].hi);
  // a narrower spread moves the spot less, and the study puts the lens back
  const less = await read({ tol: 0.25 });
  assert.ok(less.S.rows[0].worst < 0.6 * old.S.rows[0].worst, less.S.rows[0].worst + ' against ' + old.S.rows[0].worst);
  assert.equal(less.lens.x, 0);
});
