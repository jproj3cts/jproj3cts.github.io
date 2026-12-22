// JEKfilm's page is built from its sources and committed: it must be current, and its modules pass the lint.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEV_PAGE, MAIN, PAGE, build, devPage, lint, mainModule, order } from '../../build.mjs';

const src = f => fs.readFileSync(new URL('../../src/' + f, import.meta.url), 'utf8');
test('the lint passes: unique names, imports from where they are declared, nothing run at load but boot.js', () => {
  const { errors } = lint();
  assert.deepEqual(errors, []);
});
test('jekfilm.html, its dev page and main.js are current (node build.mjs)', () => {
  assert.equal(fs.readFileSync(PAGE, 'utf8') === build(), true, 'jekfilm.html is out of date');
  assert.equal(fs.readFileSync(DEV_PAGE, 'utf8'), devPage());
  assert.equal(fs.readFileSync(MAIN, 'utf8'), mainModule());
});
test('the designer uses the shared coating model and only these external modules', () => {
  const external = order().filter(f => f.startsWith('../')).map(f => f.replace(/^\.\.\/\.\.\/jekray\/src\//, ''));
  assert.deepEqual(external, [
    'core/constants.js', 'core/hooks.js',
    '../../shared/core/numeric.js', '../../shared/core/metals.js', '../../shared/core/coatings.js',
    '../../shared/core/coatdesign.js', '../../shared/core/face-pol.js', '../../shared/core/src-tag.js',
    '../../shared/core/datafiles.js', 'io/pdf.js',
    '../../shared/core/film-tol.js', '../../shared/core/film-make.js',
    '../../shared/core/glass-catalog.js', '../../shared/core/glass-cat.js', '../../shared/core/film.js',
    'io/usage.js', 'ui/dom.js', 'ui/pro.js', 'io/account.js',
    '../../shared/io/film-pages.js',
  ]);
});
test('saving a file, saving to the cloud and optimising are JEKrayPro’s, each gated first; exporting the curves a free account’s', () => {
  assert.match(src('io/files.js'), /export function saveFilmFile\(\) \{\n {2}if \(!designPro\('save a coating file'\)\) return false;/);
  assert.match(src('io/files.js'), /export function exportCurves\(\) \{\n {2}if \(!accountGate\('export the curves'\)\) return;/);
  assert.match(src('io/cloud.js'), /export async function saveToCloud\(\) \{\n {2}if \(!designPro\('save to the cloud'\)\) return;/);
  assert.match(src('ui/designer.js'), /if \(!designPro\('optimise a coating'\)\) return null;\n {2}const o = coatOptimise/);
  // every file made on the page goes through one of those: downloadBlob is declared once and called twice
  const all = order().filter(f => !f.startsWith('../')).map(src).join('\n');
  assert.equal((all.match(/downloadBlob\(/g) || []).length, 5);
  assert.match(src('io/film-spec.js'), /export async function saveFilmSpec\(\) \{\n {2}if \(!designPro\('make a coating specification'\)\) return false;/);
  assert.match(src('io/film-data.js'), /export async function filmExportData\(fmt\) \{\n {2}if \(!designPro\(FILM_DATA_PRO\.has\(fmt\) \? 'export data as ' \+ DATA_FORMATS\[fmt\]\.label : 'export data'\)\) return false;/);
  // the optimisers, tolerancing and the data export are JEKrayPro's; the file and the specification a free account's
  for (const [w, free] of [['optimise a coating', false], ['tolerance a coating', false], ['export data', false], ['export data as Excel', false], ['save a coating file', true], ['make a coating specification', true]])
    assert.equal(/const FREE_WORK = \/(.*)\/;/.exec(src('../../jekray/src/ui/pro.js'))[1].split('|').some(t => new RegExp(t).test(w)), free, w);
  // the optimisers run from the page only behind the gate: the thicknesses (optimiseNow) and the searches (searchNow)
  assert.equal((src('ui/designer.js').match(/coatOptimise\(/g) || []).length, 1);
  assert.match(src('ui/designer.js'), /if \(!designPro\('optimise a coating'\)\) return null;\n {2}filmSearching = true;/);
  assert.match(src('ui/designer.js'), /if \(!designPro\('tolerance a coating'\)\) return null;\n {2}const result = filmTolerance/);
  for (const f of order().filter(f => !f.startsWith('../') && f !== 'core/film-opt.js' && f !== 'ui/designer.js')) assert.doesNotMatch(src(f), /filmNeedle\(|filmMaterials\(|coatOptimise\(/, f);
});
test('a coating from the cloud that is another app’s opens in that app, in its named tab', () => {
  assert.match(src('io/cloud.js'), /jekray: \['\/jek\/tools\/jekray\.html', 'jekray'/);
  assert.match(src('io/cloud.js'), /jekion: \['\/jek\/tools\/jekion\.html', 'jekion'/);
});
