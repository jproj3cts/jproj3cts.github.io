// JEKfilm's page is built from its sources and committed: it must be current, and its modules pass the lint.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEV_PAGE, MAIN, PAGE, WORKER_MAIN, build, devPage, lint, mainModule, order, workerModule } from '../../build.mjs';

const src = f => fs.readFileSync(new URL('../../src/' + f, import.meta.url), 'utf8');
test('the lint passes: unique names, imports from where they are declared, nothing run at load but boot.js', () => {
  const { errors } = lint();
  assert.deepEqual(errors, []);
});
test('jekfilm.html, its dev page, main.js and worker-main.js are current (node build.mjs)', () => {
  assert.equal(fs.readFileSync(PAGE, 'utf8') === build(), true, 'jekfilm.html is out of date');
  assert.equal(fs.readFileSync(DEV_PAGE, 'utf8'), devPage());
  assert.equal(fs.readFileSync(MAIN, 'utf8'), mainModule());
  assert.equal(fs.readFileSync(WORKER_MAIN, 'utf8'), workerModule());
});
test('JEKfilm uses only local and shared modules', () => {
  assert.ok(order().includes('../../shared/core/coatings.js'));
  for (const f of order()) {
    const url = new URL('../../src/' + f, import.meta.url);
    if (url.href.startsWith(new URL('../../src/', import.meta.url).href)) continue;
    if (url.href.startsWith(new URL('../../../shared/', import.meta.url).href)) continue;
    assert.fail('Undeclared module: ' + f);
  }
});
test('saving a file, saving to the cloud and optimising are JEKrayPro’s, each gated first; exporting the curves a free account’s', () => {
  assert.match(src('io/files.js'), /export function saveFilmFile\(\) \{\n {2}if \(!designPro\('save a coating file'\)\) return false;/);
  assert.match(src('io/files.js'), /export function exportCurves\(\) \{\n {2}if \(!accountGate\('export the curves'\)\) return;/);
  assert.match(src('io/cloud.js'), /export async function saveToCloud\(\) \{\n {2}if \(!designPro\('save to the cloud'\)\) return;/);
  assert.match(src('ui/designer.js'), /if \(!designPro\('optimise a coating'\)\) return null;\n {2}return workOn\('optimise'/);
  // every file made on the page goes through one of those: downloadBlob is declared once and called twice
  const all = order().filter(f => !f.startsWith('../')).map(src).join('\n');
  assert.equal((all.match(/downloadBlob\(/g) || []).length, 5);
  assert.match(src('io/film-spec.js'), /export async function saveFilmSpec\(\) \{\n {2}if \(!designPro\('make a coating specification'\)\) return false;/);
  assert.match(src('io/film-data.js'), /export async function filmExportData\(fmt\) \{\n {2}if \(!designPro\(FILM_DATA_PRO\.has\(fmt\) \? 'export data as ' \+ DATA_FORMATS\[fmt\]\.label : 'export data'\)\) return false;/);
  // the optimisers, tolerancing and the data export are JEKrayPro's; the file and the specification a free account's
  for (const [w, free] of [['optimise a coating', false], ['tolerance a coating', false], ['export data', false], ['export data as Excel', false], ['save a coating file', true], ['make a coating specification', true]])
    assert.equal(/const FREE_WORK = \/(.*)\/;/.exec(src('../../shared/ui/pro.js'))[1].split('|').some(t => new RegExp(t).test(w)), free, w);
  // the optimisers and the tolerance run are started from the page in three places, each behind its gate, and nowhere else (gates.test.mjs)
  assert.equal((src('ui/designer.js').match(/return workOn\(|await workOn\(/g) || []).length, 3);
  assert.equal((src('ui/designer.js').match(/searchRun\(/g) || []).length, 1);
  const work = /filmNeedle\(|filmStarts\(|startSteps\(|filmMaterials\(|needleSteps\(|materialSteps\(|coatOptimis(e|ing)\(|filmToleranc(e|ing)\(|filmJob\(|searchRun\(/;
  for (const f of order().filter(f => !f.startsWith('../') && !['core/film-opt.js', 'core/film-starts.js', 'core/film-jobs.js', 'worker/main.js', 'page/film-search.js', 'ui/designer.js'].includes(f))) assert.doesNotMatch(src(f), work, f);
  assert.doesNotMatch(src('ui/designer.js').replace('searchRun(kind,', ''), work);
});
test('a coating from the cloud that is another app’s opens in that app, in its named tab', () => {
  assert.match(src('io/cloud.js'), /jekray: \['\/jek\/tools\/jekray\.html', 'jekray'/);
  assert.match(src('io/cloud.js'), /jekion: \['\/jek\/tools\/jekion\.html', 'jekion'/);
});
