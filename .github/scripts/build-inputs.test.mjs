// Build each page from its declared inputs. Legacy sibling modules in order.json
// are still allowed, but a sibling's builder, parser and release notes are absent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const tools = resolve(import.meta.dirname, '../../jek/tools');
const read = f => readFileSync(join(tools, f), 'utf8');
for (const app of ['jekray', 'jekion', 'jekcad', 'jekfilm', 'jeksuite']) {
  test(app + ' builds with only its own builder, shared tools and declared source files', t => {
    const root = mkdtempSync(join(tmpdir(), 'jek-build-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const copy = f => cpSync(join(tools, f), join(root, f), { recursive: true });
    for (const f of ['build.mjs', 'page.html', 'style.css', 'order.json', 'package.json']) copy(join(app, f));
    for (const f of ['shared/build.mjs', 'shared/lint.mjs', 'shared/vendor', 'shared/package.json']) copy(f);
    if (app === 'jekray') {
      copy('jekray/news.mjs');
      copy('jekray/src/state/shared.md');
    } else copy('jekray/style.css');
    const order = JSON.parse(read(app + '/order.json'));
    for (const f of order) copy(join(app, 'src', f));
    const cwd = join(root, app);
    execFileSync(process.execPath, ['build.mjs'], { cwd });
    execFileSync(process.execPath, ['build.mjs', '--check'], { cwd });
    const outputs = [app + '.html', app + '-dev.html', app + '/src/main.js'];
    if (order.includes('worker/main.js')) outputs.push(app + '/src/worker-main.js');
    for (const f of outputs) assert.ok(readFileSync(join(root, f), 'utf8') === read(f), f + ' differs from the full checkout');
  });
}
