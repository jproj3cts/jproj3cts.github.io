// Run from the repository root: node --test .github/scripts/app-dependencies.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { check, dependencies } from './check-app-dependencies.mjs';

test('no sibling source references and only reviewed computed imports remain', () => {
  assert.deepEqual(check(), []);
});

test('sibling imports fail even if listed, and stale entries must be removed', () => {
  const allowed = new Set(['jekcad/order.json -> jekray/src/core/hooks.js']);
  const actual = dependencies('jekcad/order.json', '["../../jekray/src/core/hooks.js"]');
  for (const edge of dependencies('jekcad/src/core/new.js', "import '../../../jekray/src/core/hooks.js';")) actual.add(edge);
  assert.deepEqual(check(actual, allowed), ['New dependency: jekcad/order.json -> jekray/src/core/hooks.js',
    'New dependency: jekcad/src/core/new.js -> jekray/src/core/hooks.js']);
  assert.match(check(new Set(), allowed)[0], /Remove obsolete exception/);
});

test('shared cannot reach an app even with a baseline entry', () => {
  const edges = dependencies('shared/core/helper.js', "export { x } from '../../jekray/src/core/x.js';");
  assert.match(check(edges, edges)[0], /Shared code must be independent/);
});

test('a manifest, a worker and a stylesheet cannot silently add dependencies', () => {
  assert.deepEqual([...dependencies('jekfilm/order.json', '["core/m.js", "../../shared/core/x.js", "../../jekion/src/y.js"]')],
    ['jekfilm/order.json -> jekion/src/y.js']);
  assert.deepEqual([...dependencies('jekion/src/worker/entry.js', `
    // import '../../../jekcad/src/ignored.js';
    import './main.js';
    import '../../../shared/core/module.js';
    await import('../../../jekfilm/src/./film.js?dev');
    export * from '/jek/tools/jekray/src/core/a.js';
    await import(prefix + filename);
  `)], [
    'jekion/src/worker/entry.js -> jekfilm/src/film.js',
    'jekion/src/worker/entry.js -> jekray/src/core/a.js',
    'jekion/src/worker/entry.js -> import(prefix + filename)',
  ]);
  assert.deepEqual([...dependencies('jekcad/style.css', '@import url("../jekray/style.css");')],
    ['jekcad/style.css -> jekray/style.css']);
});

test('inline module imports count, public app links and data blocks do not', () => {
  assert.deepEqual([...dependencies('jekcad/page.html', `
    <a href="/jek/tools/jekray.html">Open JEKray</a>
    <script type="application/json">{"example":"jekray/src/unused.js"}</script>
    <script type="module">import '/jek/tools/jekfilm/src/core/film-opt.js';</script>
  `)], ['jekcad/page.html -> jekfilm/src/core/film-opt.js']);
});

test('builders cannot hide a sibling path by splitting it across join or resolve arguments', () => {
  for (const call of [
    "path.join(HERE, '..', 'jekray', 'style.css')",
    "join(HERE, '../jekray/', 'style.css')",
    "resolve(HERE, '..', `jekray`, 'style.css')",
    "path.resolve(HERE, '..', 'jekray/style.css')",
  ]) {
    assert.deepEqual([...dependencies('jekfilm/build.mjs', `readFileSync(${call}, 'utf8')`)],
      ['jekfilm/build.mjs -> jekray/style.css'], call);
  }
  assert.deepEqual([...dependencies('shared/build.mjs', "join(ROOT, 'jekray/src', 'core', 'x.js')")],
    ['shared/build.mjs -> jekray/src/core/x.js']);
  assert.deepEqual([...dependencies('jekfilm/build.mjs', "join(HERE, '..', 'shared', 'base.css')")], []);
});
