/* The makers' glass catalogues: Hikari's glasses read at the d line against the catalogue's own nd and Vd, a glass
   named by any maker found, the range each formula is fitted over flagged when the light lies outside it (never
   clamped), and the glasses script's reading of a database file */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CATALOG } from '../../../shared/core/glass-catalog.js';
import { CATALOG_MAKERS, catalogFind, catalogKey, catalogN, catalogRange } from '../../../shared/core/glass-cat.js';
import { glassInfo, glassKey, glassRange, glassSearch, outOfRange, refIndex } from '../../src/core/glass.js';
import { pyNum, readGlass, MAKERS } from '../../glasses.mjs';

const D = 587.5618, F = 486.1327, C = 656.2725;
const hikari = Object.entries(CATALOG).filter(([, r]) => r[0] === 'Hikari');

test('Hikari’s catalogue is there, about 375 glasses, named in the file’s header', () => {
  assert.equal(hikari.length, 375);
  const src = fs.readFileSync(new URL('../../../shared/core/glass-catalog.js', import.meta.url), 'utf8');
  assert.match(src.slice(0, 1200), /Sumita and Hikari/, 'the header names Hikari');
  assert.match(src, /\/\/ Hikari, 375 glasses/);
  assert.deepEqual(CATALOG_MAKERS, MAKERS.map(m => m[0]), 'the makers are the script’s, in its order');
  assert.ok(CATALOG_MAKERS.every(m => Object.values(CATALOG).some(r => r[0] === m)), 'every maker has glasses');
});

test('each Hikari glass at the d line gives the catalogue’s own nd, and its F and C lines its Vd', () => {
  let n = 0;
  for (const [k, r] of hikari) {
    if (!(r[2] > 0)) continue;
    n++;
    const nd = catalogN(k, D), vd = (nd - 1) / (catalogN(k, F) - catalogN(k, C));
    assert.ok(Math.abs(nd - r[2]) < 1e-5, k + ': nd ' + nd + ' against ' + r[2]);
    assert.ok(Math.abs(vd - r[3]) < 0.01, k + ': Vd ' + vd + ' against ' + r[3]);
    // and the same through the tool's own index, by the glass's name
    assert.ok(Math.abs(refIndex({ glass: k }, D) - r[2]) < 1e-5, k + ' by name');
  }
  assert.ok(n > 360, n + ' Hikari glasses checked');
  // two by name, their nd and Vd as Hikari's catalogue lists them: J-BK7A (1.5168, 64.13), J-LASF016 (1.7725, 49.62)
  for (const [k, nd, vd] of [['J-BK7A', 1.5168, 64.13], ['J-LASF016', 1.7725, 49.62]]) {
    assert.ok(CATALOG[k] && CATALOG[k][0] === 'Hikari', k + ' is Hikari’s');
    assert.ok(Math.abs(catalogN(k, D) - nd) < 2e-5, k + ' nd');
    assert.ok(Math.abs(glassInfo(k).vd - vd) < 0.01, k + ' Vd');
  }
});

test('a name two makers share keeps the first maker’s, the other’s found with its maker in brackets', () => {
  assert.equal(CATALOG.SF2[0], 'Schott');
  assert.equal(CATALOG['SF2 (Hikari)'][0], 'Hikari');
  assert.equal(glassKey('SF2 (Hikari)'), 'SF2 (Hikari)');
  assert.equal(glassKey('j-lasf016'), 'J-LASF016');
  assert.equal(glassKey('J-LASF016_HIKARI'), 'J-LASF016');
  assert.equal(catalogKey('jlasf016'), 'J-LASF016');
  assert.equal(catalogKey('no such glass'), null);
  assert.ok(glassSearch('LASF016').some(([k, m]) => k === 'J-LASF016' && m === 'Hikari'), 'the search finds it, with its maker');
  assert.ok(catalogFind('').length === Object.keys(CATALOG).length);
});

test('a glass’s fitted range, and a wavelength outside it flagged, the index there extrapolated, not clamped', () => {
  assert.deepEqual(catalogRange('N-BK7'), [300, 2500]);
  assert.deepEqual(glassRange({ glass: 'N-BK7' }), [300, 2500]);
  assert.equal(outOfRange({ glass: 'N-BK7' }, 1064), null, 'inside its range');
  assert.equal(outOfRange({ glass: 'N-BK7' }, 2500), null, 'its end is inside');
  assert.deepEqual(outOfRange({ glass: 'N-BK7' }, 3000), [300, 2500], 'past its end');
  assert.deepEqual(outOfRange({ glass: 'N-BK7' }, 250), [300, 2500], 'short of its start');
  // a Hikari glass, by its own range
  const [k, r] = hikari.find(([, row]) => row[5] < 2);
  const hi = r[5] * 1000;
  assert.ok(outOfRange({ glass: k }, hi * 1.2), k + ' past ' + hi + ' nm');
  assert.equal(outOfRange({ glass: k }, D), null);
  // not clamped: the index past the end is the formula carried on, not its value at the end
  const nEnd = refIndex({ glass: 'N-BK7' }, 2500), nPast = refIndex({ glass: 'N-BK7' }, 3000);
  assert.ok(nPast < nEnd - 1e-4, 'the index goes on falling past 2500 nm: ' + nEnd + ' then ' + nPast);
  // a measured table: its range is its first and last wavelength
  const tab = { glass: 'Mine', table: { wl: [0.4, 0.5, 0.8], n: [1.6, 1.59, 1.58] } };
  assert.deepEqual(glassRange(tab), [400, 800]);
  assert.deepEqual(outOfRange(tab, 1000), [400, 800]);
  // nothing to flag: a constant index, air, a glass the tool does not know
  assert.equal(outOfRange({ glass: 'custom', n: 1.5 }, 10000), null);
  assert.equal(outOfRange({ glass: 'AIR' }, 10000), null);
  assert.equal(outOfRange({ glass: 'Unobtainium' }, 10000), null);
});

test('the glasses script reads a database file as the catalogue holds it, numbers written as the database gives them', () => {
  assert.equal(pyNum('1.0'), '1');
  assert.equal(pyNum('3.78046829e-05'), '3.78046829e-05');
  assert.equal(pyNum('0.0001'), '0.0001');
  assert.equal(pyNum('103.560653'), '103.560653');
  const yml = `REFERENCES: "a maker's catalogue"
DATA:
  - type: formula 2
    wavelength_range: 0.3 2.5
    coefficients: 0 1.03961212 0.00600069867 0.231792344 0.0200179144 1.01046945 103.560653
  - type: tabulated k
    data: |
        0.3 1e-6
SPECS:
  temperature: 20 °C
PROPERTIES:
  nd: 1.5168
  Vd: 64.17
`;
  const G = readGlass(yml);
  assert.equal(G.f, 2);
  assert.deepEqual(G.range, ['0.3', '2.5']);
  assert.equal(G.nd, '1.5168'); assert.equal(G.vd, '64.17');
  const row = ['Schott', G.f, ...[G.nd, G.vd, ...G.range, ...G.coef].map(Number)];
  assert.deepEqual(row, CATALOG['N-BK7'], 'the row the catalogue keeps for N-BK7');
  assert.equal(readGlass('DATA:\n  - type: tabulated n\n    data: |\n        0.5 1.5\n'), null, 'a glass given only as a table is left out');
  assert.deepEqual(readGlass(yml.replace(/PROPERTIES:[\s\S]*$/, '')).nd, '0', 'no nd: 0, as an infrared glass');
});
