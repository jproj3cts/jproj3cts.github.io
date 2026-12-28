// Run the normal app suite with only its declared sources, build tools and test inputs.
// From the site root: node .github/scripts/test-isolated.mjs jekray [--no-browser|--no-node] [--part=2/4]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, posix, resolve } from 'node:path';

const [app, ...asked] = process.argv.slice(2), flags = asked.filter(f => !f.startsWith('--part=')), part = asked.find(f => f.startsWith('--part='));
const inputs = {
  jekcad: {
    files: ['src/worker/entry.js'], sharedTests: [], args: [],
    fixtures: ['jek/assets/vendor/replicad-opencascadejs', 'jek/assets/vendor/three', 'jek/tools/jekcad/test/usersim/files'],
  },
  jekion: {
    files: ['src/worker/entry.js'], sharedTests: [], args: [],
    fixtures: ['jek/tools/jekion-tests.html', 'jek/assets/vendor/three', 'jek/assets/vendor/occt-import-js'],
  },
  jeksuite: { files: [], sharedTests: ['switcher'], fixtures: ['jek/tools/shared/io/earlier.js'], args: [] },
  jekfilm: { files: ['src/worker/entry.js'], sharedTests: ['film'], fixtures: [], args: [] },
  jekray: {
    files: ['news.mjs', 'src/state/shared.md', 'headless.mjs', 'cli.mjs', 'glasses.mjs', 'src/worker/entry.js'],
    sharedTests: ['coatdesign', 'datafiles', 'face-pol', 'film-pages', 'numeric', 'physics-metal-films', 'src-tag'],
    fixtures: ['jek/tools/jekray-tests.html', 'jek/tools/jekray-ai-guide.md', 'jek/tools/modules/example.jekpack',
      'jek/tools/demos/thumbs', 'jek/tools/jekray/test/usersim/files', 'jek/tools/validation/ref', 'jek/docs/jekray', '_data/jekray_params.json',
      'jek/assets/vendor/pyodide', 'jek/assets/vendor/three', 'jek/assets/vendor/occt-import-js', 'jek/assets/vendor/qrcode'],
    args: ['--full', '--live'],
  },
};
assert.ok(Object.hasOwn(inputs, app), 'No standalone test inputs for ' + app);
assert.ok(app === 'jekray' || !flags.includes('--no-node'), 'Only JEKray supports --no-node');
assert.ok(!part || app === 'jekray', 'Only JEKray supports --part');
assert.ok(flags.length <= 1 && flags.every(f => ['--no-browser', '--no-node'].includes(f)), 'Choose one test phase or both');
const site = resolve(import.meta.dirname, '../..'), source = join(site, 'jek/tools', app);
const root = mkdtempSync(join(tmpdir(), app + '-isolated-')), cwd = join(root, 'jek/tools', app);
const copy = f => cpSync(join(site, f), join(root, f), { recursive: true });
const tools = f => copy('jek/tools/' + f);
const run = (...args) => execFileSync(process.execPath, args, { cwd, stdio: 'inherit' });
try {
  const { files, sharedTests, fixtures, args } = inputs[app];
  for (const f of ['build.mjs', 'order.json', 'page.html', 'package.json', 'style.css', ...files]) tools(app + '/' + f);
  for (const f of readdirSync(join(source, 'test'))) {
    if (f === 'node' || f === 'weights.json' || f.endsWith('.mjs')) tools(app + '/test/' + f);
  }
  for (const f of ['base.css', 'build.mjs', 'lint.mjs', 'package.json', 'vendor']) tools('shared/' + f);
  if (app === 'jekion' || app === 'jekcad') tools('shared/test/cloud.mjs');
  if (app !== 'jeksuite') tools('shared/test/folder-window.mjs');
  for (const name of sharedTests) tools('shared/test/' + name + '.test.mjs');
  for (const entry of JSON.parse(readFileSync(join(source, 'order.json'), 'utf8'))) {
    const f = posix.join(app, 'src', entry);
    assert.ok(f.startsWith(app + '/src/') || f.startsWith('shared/'), 'Unexpected source ' + f);
    tools(f);
  }
  for (const f of ['jek/assets/css', 'jek/assets/fonts', 'jek/assets/img', 'jek/assets/js', ...fixtures]) copy(f);
  const demoDir = 'jek/tools/demos';
  const demos = readdirSync(join(site, demoDir)).filter(f => f.endsWith('.' + app));
  for (const f of demos) copy(join(demoDir, f));
  if (!flags.includes('--no-browser')) {
    const require = createRequire(join(source, 'test/run.mjs'));
    const pw = require.resolve('playwright/package.json');
    for (const pkg of [pw, createRequire(pw).resolve('playwright-core/package.json')]) {
      const name = JSON.parse(readFileSync(pkg, 'utf8')).name;
      cpSync(dirname(pkg), join(root, 'node_modules', name), { recursive: true });
    }
  }
  run('build.mjs');
  run('build.mjs', '--check');
  const output = 'jek/tools/' + app + '.html';
  assert.ok(readFileSync(join(site, output)).equals(readFileSync(join(root, output))), 'Production page differs from full checkout');
  for (const f of demos) {
    const demo = join(demoDir, f);
    assert.ok(readFileSync(join(site, demo)).equals(readFileSync(join(root, demo))), 'Demo differs from checkout: ' + f);
  }
  console.log(app + ': verified the production page and ' + demos.length + ' demo file' + (demos.length === 1 ? '' : 's') + ' in isolation');
  run('test/run.mjs', ...args, ...flags, ...(part ? ['--part', part.slice(7)] : []));
} finally {
  rmSync(root, { recursive: true, force: true });
}
