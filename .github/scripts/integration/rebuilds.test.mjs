// Compare production bytes in a throwaway copy. An edit must reach exactly its consumers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test('private edits stay local and shared edits reach exactly their consumers', async t => {
  const apps = ['jekray', 'jekfilm', 'jekion', 'jekcad', 'jeksuite'];
  const source = resolve(import.meta.dirname, '../../../jek/tools');
  const root = mkdtempSync(join(tmpdir(), 'jek-rebuilds-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const copy = f => cpSync(join(source, f), join(root, f), { recursive: true });
  for (const f of ['shared/base.css', 'shared/build.mjs', 'shared/lint.mjs', 'shared/vendor', 'jekray/news.mjs']) copy(f);
  const builds = new Map();
  for (const app of apps) {
    for (const f of ['order.json', 'style.css', 'page.html', 'build.mjs']) copy(join(app, f));
    const { order, build } = await import(pathToFileURL(join(root, app, 'build.mjs')));
    for (const f of order()) copy(join(app, 'src', f));
    builds.set(app, build);
  }
  const pages = new Map(apps.map(app => [app, readFileSync(join(source, app + '.html'), 'utf8')]));
  const changed = () => apps.filter(app => builds.get(app)() !== pages.get(app));
  assert.deepEqual(changed(), [], 'unmodified builds');
  function check(file, before, after, expected) {
    const path = join(root, file), text = readFileSync(path, 'utf8');
    assert.ok(text.includes(before), file + ' needs a new example edit');
    writeFileSync(path, text.replace(before, after));
    assert.deepEqual(changed(), expected, file);
    writeFileSync(path, text);
  }
  check('jekray/style.css', '.rt-video {', '.rt-video { ', ['jekray']);
  check('jekray/src/io/usage-clicks.js', "['video', 'dialog']", "['video', 'dialog-open']", ['jekray']);
  check('jekfilm/src/io/usage-clicks.js', "['save', 'file']", "['save', 'coating']", ['jekfilm']);
  check('jekion/src/io/usage-clicks.js', "['save', 'file']", "['save', 'ion']", ['jekion']);
  check('jekcad/src/io/usage-clicks.js', "['save', 'file']", "['save', 'studio']", ['jekcad']);
  check('jeksuite/src/ui/boot.js', "usageStart('space')", "usageStart('space-test')", ['jeksuite']);
  check('shared/core/step.js', 'function stepText(', 'function stepText (', ['jekray', 'jekion']);
  check('shared/io/my-files.js', 'function fileKind(', 'function fileKind (', ['jekray', 'jekcad', 'jeksuite']);
  check('shared/core/coatings.js', 'function stackAmp(', 'function stackAmp (', ['jekray', 'jekfilm']);
});
