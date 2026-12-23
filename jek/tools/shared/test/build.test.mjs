// Exercise the common build with a tiny app. No sibling source or browser is required.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createBuild, standardWorker } from '../build.mjs';

function fixture(t, sources, worker) {
  const root = mkdtempSync(join(tmpdir(), 'app-build-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'sample');
  function put(file, content) {
    const dest = join(dir, file);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, content);
  }
  for (const [file, text] of Object.entries(sources)) put('src/' + file, text);
  put('order.json', JSON.stringify(Object.keys(sources)));
  put('page.html', '<style>\n{{STYLE}}\n</style>\n<script>\n{{SCRIPT}}\n</script>');
  put('../shared/base.css', 'body { color: black; }');
  put('style.css', 'body { color: red; }');
  return createBuild(pathToFileURL(join(dir, 'build.mjs')), { worker });
}

test('both worker entries end at worker/main.js and the page retains manifest order', t => {
  const app = fixture(t, {
    '../../shared/core/value.js': 'export const value = 7;\n',
    'worker/main.js': "import { value } from '../../../shared/core/value.js';\n\nexport function workerMain() { return value; }\n",
    'ui/boot.js': "import { value } from '../../../shared/core/value.js';\n\nconsole.log(value);\n",
  }, standardWorker);
  assert.deepEqual(app.lint().errors, []);
  assert.match(app.workerModule(), /value\.js[\s\S]*worker\/main\.js/);
  assert.doesNotMatch(app.workerModule(), /ui\/boot/);
  assert.match(app.mainModule(), /value\.js[\s\S]*worker\/main\.js[\s\S]*ui\/boot/);
  assert.match(app.build(), /const value = 7;\nfunction workerMain.*\nif \(IN_WORKER\).*return;.*\nconsole\.log\(value\);/);
  assert.match(app.build(), /color: black;.*\n.*color: red;/);
  assert.match(app.devPage(), /shared\/base\.css.*\n.*sample\/style\.css/);
  assert.match(app.devPage(), /sample\/src\/worker\/entry\.js/);
});

test('a missing worker boundary or duplicate module cannot silently change a build', t => {
  assert.throws(() => fixture(t, {}, standardWorker).order(), /worker\/main/);
  assert.throws(() => fixture(t, { 'core/x.js': '', './core/x.js': '' }).order(), /duplicate/);
});

test('shared and local layers, scope and initialisation order are checked together', t => {
  const app = fixture(t, {
    'core/early.js': "import { x } from '../../../shared/ui/panel.js';\n\nexport const early = x;\n",
    '../../shared/ui/panel.js': 'export let x = 1;\n',
    '../../shared/core/bad.js': "import { x } from '../ui/panel.js';\n\nexport function mutate() { x++; }\n",
    'ui/extra.js': 'export const early = 42;\nrun();\n',
  });
  const errors = app.lint().errors.join('\n');
  assert.match(errors, /early.js imports from the page side/);
  assert.match(errors, /bad.js imports from the page side/);
  assert.match(errors, /reads x as it loads/);
  assert.match(errors, /changes x/);
  assert.match(errors, /early is declared in both/);
  assert.match(errors, /runs code as it loads/);
});

test('the builder rejects a manifest that depends on another app', t => {
  const app = fixture(t, { '../../another/src/core/value.js': 'export const value = 7;\n' });
  assert.throws(() => app.order(), /outside app src/);
});

test('an import above the tools directory cannot resolve back into shared by accident', t => {
  const app = fixture(t, {
    '../../shared/core/value.js': 'export const value = 7;\n',
    '../../shared/core/reader.js': "import { value } from '../../../shared/core/value.js';\n\nexport function read() { return value; }\n",
  });
  assert.match(app.lint().errors.join('\n'), /imports value from .*but it is declared in/);
});

test('a name nothing declares, and code left among a module’s imports, are refused', t => {
  const app = fixture(t, { 'ui/boot.js': "import { a } from './a.js';\n\nconsole.log(a, helperGone(a));\n", 'ui/a.js': 'export const a = 1;\n' });
  assert.match(app.lint().errors.join(), /uses helperGone, which nothing declares/);
});
