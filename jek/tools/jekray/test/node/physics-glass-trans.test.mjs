/* What a glass absorbs: the makers' internal transmission tables (core/glass-trans.js) read back against figures the
   makers print, at the thickness they print them for and, by Beer and Lambert's law, at another; what is held between two
   wavelengths and not past the ends; and that loss met in rays, Gaussian beams and the diffracted field, in each part of glass. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();
const { CATALOG } = await import('../../../shared/core/glass-catalog.js');
const { TRANS } = await import('../../../shared/core/glass-trans.js');
const { glassAlpha, transRange } = await import('../../../shared/core/glass-cat.js');
const { absorbAt, absorbFrom, absorbRange, refIndex } = await import('../../src/core/glass.js');
const { particleIndex } = await import('../../src/core/traps.js');
const { printedT, readTrans, THICK } = await import('../../glasses.mjs');
const { absorbRows } = await import('../../src/ui/readouts.js');
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);

test('the makers’ printed internal transmittances come back from the tables, at the thickness printed', () => {
  // Schott's N-BK7 through 25 mm, and Ohara's S-LAH64 through 10 mm, as their own Zemax catalogues list them
  for (const [k, d, rows] of [
    ['N-BK7', 25, [[300, 0.05], [320, 0.52], [350, 0.92], [400, 0.992], [546, 0.996], [700, 0.996], [1060, 0.997], [1530, 0.98], [1970, 0.84], [2325, 0.56], [2500, 0.36]]],
    ['S-LAH64', 10, [[320, 0.13], [350, 0.77], [400, 0.972], [500, 0.996], [800, 0.999], [1600, 0.993], [2400, 0.68]]]])
    for (const [nm, T] of rows) near(Math.exp(-absorbAt({ glass: k }, nm) * d), T, 1e-6, `${k} at ${nm} nm, ${d} mm`);
});
test('Beer and Lambert: the same coefficient at any thickness', () => {
  // N-BK7 at 400 nm: 0.992 in 25 mm is 0.9968 in 10 mm
  near(Math.exp(-10 * glassAlpha('N-BK7', 400)), 0.992 ** (10 / 25), 1e-9, '10 mm');
  near(Math.exp(-50 * glassAlpha('N-BK7', 400)), 0.992 ** 2, 1e-9, '50 mm');
});
test('between two wavelengths ln(alpha) runs straight; past the ends, and for a glass with no table, nothing is held', () => {
  near(glassAlpha('N-BK7', 305), Math.sqrt(glassAlpha('N-BK7', 300) * glassAlpha('N-BK7', 310)), 1e-12, 'half way');
  assert.deepEqual(transRange('N-BK7'), [300, 2500]);
  for (const nm of [100, 299, 2501, 1e6]) { assert.equal(glassAlpha('N-BK7', nm), null); assert.equal(absorbAt({ glass: 'N-BK7' }, nm), 0); assert.equal(absorbFrom({ glass: 'N-BK7' }, nm), 'past'); }
  assert.equal(absorbFrom({ glass: 'BK7' }, 633), 'maker');                    // an alias
  // a name for many makers' and grades' material, a glass the source has no table for, and one whose table is not filled in
  for (const g of ['Fused silica', 'CaF2', 'PMMA', 'ZERODUR', 'LAH51', 'Unobtainium']) { assert.equal(absorbRange({ glass: g }), null, g); assert.equal(absorbFrom({ glass: g }, 633), 'none', g); assert.equal(absorbAt({ glass: g }, 633), 0); }
  for (const m of [{ glass: 'AIR' }, { glass: 'custom', n: 1.5 }]) assert.equal(absorbFrom(m, 633), null);
  // a moulding glass by the glass it is moulded from
  assert.equal(absorbAt({ glass: 'D-ZK3M' }, 405), glassAlpha('D-ZK3', 405));
});
test('a number set by hand, and a measured table’s k, come before the maker’s', () => {
  assert.equal(absorbAt({ glass: 'N-BK7', abs: 0.1 }, 633), 0.1);
  assert.equal(absorbFrom({ glass: 'N-BK7', abs: 0.1 }, 633), 'set');
  const t = { wl: [0.4, 0.8], n: [1.5, 1.5], k: [1e-6, 1e-6] };
  near(absorbAt({ glass: 'N-BK7', table: t }, 633), 4 * Math.PI * 1e-6 / 633e-6, 1e-12, 'measured');
  assert.equal(absorbAt({ glass: 'N-BK7', table: { ...t, k: [] } }, 633), 0);
  assert.equal(absorbFrom({ glass: 'N-BK7', table: { ...t, k: [] } }, 633), 'none');
});
test('every table is a catalogue glass’s, its wavelengths in order, its loss a finite share', () => {
  for (const k of Object.keys(TRANS)) {
    assert.ok(CATALOG[k], k);
    const [lo, hi] = transRange(k); let some = false;
    for (let i = 0; i <= 40; i++) { const a = glassAlpha(k, lo + (hi - lo) * i / 40); assert.ok(a >= 0 && a < 10, k + ' ' + a); some = some || a > 0; }
    assert.ok(some, k + ' absorbs somewhere');
  }
  assert.ok(Object.keys(TRANS).length > 1400);
});
test('the glasses script reads a table as the maker printed it, and takes no table that is not filled in', () => {
  const yml = rows => 'DATA:\n  - type: formula 2\n    wavelength_range: 0.3 2.5\n    coefficients: 0 1 1\n  - type: tabulated k\n    data: |\n' + rows.map(r => '        ' + r).join('\n') + '\nCONDITIONS:\n    temperature: 293\n';
  assert.deepEqual(readTrans(yml(['0.300 2.8607E-06', '0.400 1.0227E-08', '0.400 1.0227E-08'])), [['0.300', '2.8607E-06'], ['0.400', '1.0227E-08']]);
  assert.equal(readTrans(yml(['0.300 -0.0000E+00', '0.400 -0.0000E+00', '0.700 -3.7457E-06'])), null);
  const [j, lost] = printedT(0.3, 2.8607e-6, 1);
  assert.deepEqual([THICK[j], lost], [25, 950]);
});

test('the panels say what a glass takes, and where nothing is held for it', () => {
  const pct = a => Number(a.match(/^([\d.e-]+)%/)[1]) / 100;
  // a doublet along its axis, 6 mm of N-SF11 and 2 mm of N-BK7; a block over 10 mm
  const two = absorbRows([{ glass: 'N-SF11' }, { glass: 'N-BK7' }], [380], [6, 2]);
  assert.equal(two.length, 1); assert.equal(two[0][0], 'Absorbed at 380 nm'); assert.match(two[0][1], /along its axis$/);
  near(pct(two[0][1]), 1 - Math.exp(-6 * glassAlpha('N-SF11', 380) - 2 * glassAlpha('N-BK7', 380)), 1e-3, 'the doublet');
  near(pct(absorbRows([{ glass: 'N-SF11' }], [380])[0][1]), 1 - Math.exp(-10 * glassAlpha('N-SF11', 380)), 1e-3, 'the block');
  assert.deepEqual(absorbRows([{ glass: 'N-BK7' }], [100]).map(r => r[0]), ['N-BK7\u2019s absorption']);
  assert.match(absorbRows([{ glass: 'N-BK7' }], [100])[0][1], /^100 nm: none held .*300\u20132500 nm.*clear$/);
  assert.match(absorbRows([{ glass: 'CaF2' }], [633])[0][1], /^no table held/);
  assert.deepEqual(absorbRows([{ glass: 'custom', n: 1.5 }, { glass: 'AIR' }], [633], [3, 1]), []);
});

/* ---------- On the bench ---------- */
const nm = 380, clear = { glass: 'custom', n: refIndex({ glass: 'N-SF11' }, nm) }, sf11 = { glass: 'N-SF11' }, al = glassAlpha('N-SF11', nm), none = { mode: 'custom', R: 0 };
const light = m => ({ rays: m === 'rays', envelope: m === 'gauss', field: m === 'field' });
// what arrives behind a part, of a material, in each light model (a collimator's face takes it in, or a screen counts the rays)
async function through(model, part) {
  const src = { type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: nm, gauss: model !== 'rays', w0: 0.5, z0: 60, rays: 1, width: 1, power: 1, pol: 's' };
  const end = model === 'rays' ? { type: 'screen', id: 'E', name: 'E', x: 60, y: 0, angle: 180, length: 40 } : { type: 'fibre', id: 'E', name: 'E', x: 60, y: 0, angle: 180, coll: 11, length: 20 };
  const B = await openBench({ format: 'jekray', version: 1, light: light(model), settings: { minPower: 1e-6 }, elements: [src, part, end] });
  E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
  if (model === 'rays') return E.TRACE.lastTrace.screens.E.filter(r => !r.chief).reduce((a, r) => a + r.w, 0);
  return E.FF.fibreCoupling(E.ST.project.elements.find(e => e.id === 'E')).inMw;
}
const flat = { R: null, coat: none };
const parts = {
  'a plate (a lens with flat faces) 5 mm thick': [m => ({ type: 'lens', id: 'P', name: 'P', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [flat, flat], gaps: [5], materials: [m] }), 5],
  'a window prism 8 mm thick': [m => ({ type: 'prism', id: 'P', name: 'P', x: 0, y: 0, angle: 0, shape: 'window', size: 20, thickness: 8, material: m, coat: none }), 8],
  'a cube 12.7 mm across, all of it passed': [m => ({ type: 'cube', id: 'P', name: 'P', x: 0, y: 0, angle: 0, size: 12.7, mode: 'npbs', reflect: 0, material: m, coat: none }), 12.7],
};
for (const [name, [make, d]] of Object.entries(parts)) test(name + ' takes exp(-alpha d) in rays, Gaussian beams and the diffracted field', async () => {
  for (const model of ['rays', 'gauss', 'field']) near(await through(model, make(sf11)) / await through(model, make(clear)), Math.exp(-al * d), 1e-3, model);
});
test('a particle of glass absorbs by its maker’s table: kappa = alpha lambda / 4 pi', () => {
  near(particleIndex('N-SF11', nm)[1], al * nm * 1e-6 / (4 * Math.PI), 1e-15, 'kappa');
  assert.equal(particleIndex('Fused silica', nm)[1], 0);
});
