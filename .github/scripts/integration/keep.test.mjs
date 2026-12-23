import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const TOOLS = new URL('../../../jek/tools/', import.meta.url);
const src = f => fs.readFileSync(new URL(f, TOOLS), 'utf8');
const fnBody = (text, name) => { const i = text.indexOf('function ' + name + '('); assert.ok(i >= 0, name + ' is there'); return text.slice(i, text.indexOf('\n}', i)); };

test('JEKion, JEKfilm and JEKcad: each autosave asks before it writes; the work handed to a sign-in is still written', () => {
  for (const f of ['jekion/src/io/open.js', 'jekfilm/src/io/files.js', 'jekcad/src/io/files.js']) {
    assert.match(src(f), /may: \(\) => [^\n]*keepHere\(\)/, f + ': the keeper asks');
    assert.doesNotMatch(src(f), /localStorage\.setItem\(/, f + ' writes through the keeper alone');
  }
  assert.match(src('jekfilm/src/io/film-account.js'), /keepWork: \(\) => filmKeepNow\(true\)/, 'JEKfilm hands over');
  // JEKcad's kernel worker keeps the parts it made (IndexedDB) only when the page's request says keep: keepHere()
  assert.match(fnBody(src('jekcad/src/ui/app.js'), 'regenOpts'), /const keep = keepHere\(\)/, 'JEKcad regenOpts');
  assert.match(src('jekcad/src/ui/assembly.js'), /opts: \{ keep: keepHere\(\) \}/, 'JEKcad studioParts');
  assert.match(fnBody(src('jekcad/src/worker/main.js'), 'workerMain'), /args\.opts && args\.opts\.keep && K\.lastRan\(\) > STEP_SLOW\) stepKeep\(/, 'JEKcad worker keeps only when told');
  for (const [f, fn] of [['jekray/src/io/nudges.js', 'autosaveNow'], ['jekion/src/io/ion-account.js', 'keepWorkNow'], ['jekcad/src/io/cad-account.js', 'keepWorkNow']])
    assert.match(src(f), new RegExp('keepWork: \\(\\) => \\{ if \\(!EMBED\\) ' + fn + '\\(true\\)'), f + ' hands over');
});

test('apps needing an account or plan label their Save button', () => {
  for (const f of ['jekray/page.html', 'jekion/page.html', 'jekfilm/page.html']) assert.match(src(f), /id="btnSave"[^>]*data-need="(account|pro)"/, f);
});
