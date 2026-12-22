// Run the normal app suite with only its declared sources, build tools and test inputs.
// From the site root: node .github/scripts/test-isolated.mjs jekray [--no-browser|--no-node]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, posix, resolve } from 'node:path';

const [app, ...flags] = process.argv.slice(2);
const inputs = {
  jekfilm: { files: [], sharedTests: ['film'], fixtures: [], args: [] },
  jekray: {
    files: ['news.mjs', 'src/state/shared.md', 'headless.mjs', 'cli.mjs', 'glasses.mjs', 'src/worker/entry.js'],
    sharedTests: ['coatdesign', 'datafiles', 'face-pol', 'film-pages', 'numeric', 'physics-metal-films', 'src-tag'],
    fixtures: ['jek/tools/jekray-tests.html', 'jek/tools/jekray-ai-guide.md', 'jek/tools/modules/example.jekpack',
      'jek/tools/demos/thumbs', 'jek/tools/validation/ref', 'jek/docs/jekray/params.json', '_data/jekray_params.json',
      'jek/assets/vendor/pyodide', 'jek/assets/vendor/three', 'jek/assets/vendor/occt-import-js', 'jek/assets/vendor/qrcode'],
    args: ['--full', '--live'],
  },
};
assert.ok(Object.hasOwn(inputs, app), 'No standalone test inputs for ' + app);
assert.ok(app !== 'jekfilm' || !flags.includes('--no-node'), 'JEKfilm runs Node tests before browser checks');
assert.ok(flags.length <= 1 && flags.every(f => ['--no-browser', '--no-node'].includes(f)), 'Choose one test phase or both');
const site = resolve(import.meta.dirname, '../..'), source = join(site, 'jek/tools', app);
const root = mkdtempSync(join(tmpdir(), app + '-isolated-')), cwd = join(root, 'jek/tools', app);
const copy = f => cpSync(join(site, f), join(root, f), { recursive: true });
const tools = f => copy('jek/tools/' + f);
const run = (...args) => execFileSync(process.execPath, args, { cwd, stdio: 'inherit' });
try {
  const { files, sharedTests, fixtures, args } = inputs[app];
  for (const f of ['build.mjs', 'order.json', 'page.html', 'package.json', 'style.css', 'test', ...files]) tools(app + '/' + f);
  for (const f of ['base.css', 'build.mjs', 'lint.mjs', 'package.json', 'vendor']) tools('shared/' + f);
  for (const name of sharedTests) tools('shared/test/' + name + '.test.mjs');
  for (const entry of JSON.parse(readFileSync(join(source, 'order.json'), 'utf8'))) {
    const f = posix.join(app, 'src', entry);
    assert.ok(f.startsWith(app + '/src/') || f.startsWith('shared/'), 'Unexpected source ' + f);
    tools(f);
  }
  for (const f of ['jek/assets/css', 'jek/assets/fonts', 'jek/assets/img', 'jek/assets/js', ...fixtures]) copy(f);
  for (const f of readdirSync(join(site, 'jek/tools/demos'))) if (f.endsWith('.' + app)) tools('demos/' + f);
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
  run('test/run.mjs', ...args, ...flags);
} finally {
  rmSync(root, { recursive: true, force: true });
}
