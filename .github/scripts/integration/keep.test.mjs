import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const TOOLS = new URL('../../../jek/tools/', import.meta.url);
const src = f => fs.readFileSync(new URL(f, TOOLS), 'utf8');
const fnBody = (text, name) => { const i = text.indexOf('function ' + name + '('); assert.ok(i >= 0, name + ' is there'); return text.slice(i, text.indexOf('\n}', i)); };

test('JEKion, JEKfilm and JEKcad: each autosave asks before it writes; the work handed to a sign-in is still written', () => {
  const ion = src('jekion/src/io/open.js'), ionSave = fnBody(ion, 'scheduleSave');
  assert.ok(ionSave.indexOf('keepHere()') >= 0 && ionSave.indexOf('keepHere()') < ionSave.indexOf('localStorage.setItem('), 'JEKion scheduleSave');
  assert.match(ion, /addEventListener\('beforeunload', \(\) => \{ if \([^)]*keepHere\(\)\)/, 'JEKion on leaving');
  const film = fnBody(src('jekfilm/src/io/files.js'), 'filmKeepNow');
  assert.ok(film.indexOf('keepHere()') >= 0 && film.indexOf('keepHere()') < film.indexOf('localStorage.setItem('), 'JEKfilm filmKeepNow');
  assert.match(src('jekfilm/src/io/film-account.js'), /keepWork: \(\) => filmKeepNow\(true\)/, 'JEKfilm hands over');
  const cad = fnBody(src('jekcad/src/io/files.js'), 'scheduleSave');
  assert.ok(cad.indexOf('keepHere()') >= 0 && cad.indexOf('keepHere()') < cad.indexOf('localStorage.setItem('), 'JEKcad scheduleSave');
  // JEKcad's kernel worker keeps the parts it made (IndexedDB) only when the page's request says keep: keepHere()
  assert.match(fnBody(src('jekcad/src/ui/app.js'), 'regenOpts'), /const keep = keepHere\(\)/, 'JEKcad regenOpts');
  assert.match(src('jekcad/src/ui/assembly.js'), /opts: \{ keep: keepHere\(\) \}/, 'JEKcad studioParts');
  assert.match(fnBody(src('jekcad/src/worker/main.js'), 'workerMain'), /args\.opts && args\.opts\.keep && K\.lastRan\(\) > STEP_SLOW\) stepKeep\(/, 'JEKcad worker keeps only when told');
  for (const [f, key] of [['jekray/src/io/nudges.js', 'STORE_KEY'], ['jekion/src/io/ion-account.js', 'ION_STORE_KEY'], ['jekcad/src/io/cad-account.js', 'CAD_STORE_KEY']])
    assert.match(src(f), new RegExp('keepWork: \\(\\) => \\{ if \\(!EMBED\\) try \\{[^}]*localStorage\\.setItem\\(' + key), f + ' hands over');
});

test('apps needing an account or plan label their Save button', () => {
  for (const f of ['jekray/page.html', 'jekion/page.html', 'jekfilm/page.html']) assert.match(src(f), /id="btnSave"[^>]*data-need="(account|pro)"/, f);
});
