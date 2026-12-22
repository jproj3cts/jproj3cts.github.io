// Check each build and its development worker before running the full isolated app suites.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix, resolve } from 'node:path';

const tools = resolve(import.meta.dirname, '../../jek/tools');
const read = f => readFileSync(join(tools, f), 'utf8');
for (const app of ['jekray', 'jekion', 'jekcad', 'jekfilm', 'jeksuite']) {
  test(app + ' builds with only its own builder, shared tools and declared source files', t => {
    const root = mkdtempSync(join(tmpdir(), 'jek-build-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const copy = f => cpSync(join(tools, f), join(root, f), { recursive: true });
    for (const f of ['build.mjs', 'page.html', 'style.css', 'order.json', 'package.json']) copy(join(app, f));
    for (const f of ['shared/base.css', 'shared/build.mjs', 'shared/lint.mjs', 'shared/vendor', 'shared/package.json']) copy(f);
    if (app === 'jekray') {
      copy('jekray/news.mjs');
      copy('jekray/src/state/shared.md');
    }
    const order = JSON.parse(read(app + '/order.json'));
    for (const f of order) {
      const file = posix.join(app, 'src', f);
      assert.ok(file.startsWith(app + '/src/') || file.startsWith('shared/'), file);
      copy(file);
    }
    const cwd = join(root, app);
    execFileSync(process.execPath, ['build.mjs'], { cwd });
    execFileSync(process.execPath, ['build.mjs', '--check'], { cwd });
    const outputs = [app + '.html', app + '-dev.html', app + '/src/main.js'];
    if (order.includes('worker/main.js')) {
      outputs.push(app + '/src/worker-main.js');
      // The hand-written dev entry loads the shim before the generated imports.
      // Give each worker its own globals and only the files declared above.
      copy(join(app, 'src/worker/entry.js'));
      execFileSync(process.execPath, ['--input-type=module', '-e', `
        import assert from 'node:assert/strict';
        globalThis.self = globalThis;
        globalThis.WorkerGlobalScope = Object;
        globalThis.location = new URL('http://localhost/');
        await import('./src/worker/entry.js');
        const queue = self.onmessage;
        assert.equal(typeof queue, 'function', 'worker has no startup queue');
        await import('./src/worker-main.js');
        assert.equal(self.window, self);
        assert.equal(typeof self.onmessage, 'function');
        assert.notEqual(self.onmessage, queue, 'worker never took over from the startup queue');
      `], { cwd });
    }
    for (const f of outputs) assert.ok(readFileSync(join(root, f), 'utf8') === read(f), f + ' differs from the full checkout');

    if (app === 'jekray') {
      // Exercise the CLI and the coating and lens models without any sibling app.
      for (const f of ['jekray/headless.mjs', 'jekray/cli.mjs', 'demos/rf-24ghz-grin-lens.jekray']) copy(f);
      for (const name of ['coatdesign', 'film-pages']) copy('shared/test/' + name + '.test.mjs');
      for (const name of ['build', 'headless', 'coatdesign', 'lens-drawing', 'lens-make']) copy('jekray/test/node/' + name + '.test.mjs');
    } else if (app === 'jekfilm' || app === 'jekion') {
      // Limit each suite to its own examples. The film suite uses the shared glass catalogues.
      copy(join(app, 'test/node'));
      if (app === 'jekfilm') copy('shared/test/film.test.mjs');
      for (const f of readdirSync(join(tools, 'demos'))) if (f.endsWith('.' + app)) copy(join('demos', f));
    } else return;

    const tests = readdirSync(join(cwd, 'test/node')).filter(f => f.endsWith('.test.mjs'));
    const required = { jekray: 'headless', jekfilm: 'film', jekion: 'parts' };
    assert.ok(tests.includes(required[app] + '.test.mjs'));
    // Start a separate runner. Node skips nested --test runs if it inherits this flag.
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...tests.map(f => join('test/node', f))],
      { cwd, env, encoding: 'utf8' });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const pass = result.stdout.match(/^# pass ([1-9]\d*)$/m);
    assert.ok(pass, 'the isolated Node suite must run');
    t.diagnostic(app + ' passed ' + pass[1] + ' Node tests with its declared inputs');
  });
}
