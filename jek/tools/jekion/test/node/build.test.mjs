import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build, lint, PAGE, order, mainModule, workerModule, devPage, MAIN, WORKER_MAIN, DEV_PAGE, isShared } from '../../build.mjs';

test('every module imports what it uses from where it is declared, across local and shared modules', () => {
  const { errors } = lint();
  assert.deepEqual(errors, []);
});
test('the built page is the one committed', () => {
  assert.equal(build(), fs.readFileSync(PAGE, 'utf8'), 'jek/tools/jekion.html is out of date: run node build.mjs');
});
test('the dev page and its entry modules are current', () => {
  assert.equal(fs.readFileSync(MAIN, 'utf8'), mainModule());
  assert.equal(fs.readFileSync(WORKER_MAIN, 'utf8'), workerModule());
  assert.equal(fs.readFileSync(DEV_PAGE, 'utf8'), devPage());
});
test('order.json lists every module once, every module exists, including the shared helpers', () => {
  const files = order();
  assert.equal(new Set(files).size, files.length);
  for (const f of files) assert.ok(fs.existsSync(new URL('../../src/' + f, import.meta.url)), f);
  const shared = files.filter(isShared);
  assert.ok(shared.includes('../../shared/core/src-tag.js'));
  assert.ok(shared.includes('../../shared/core/numeric.js'));
  assert.ok(shared.includes('../../shared/core/datafiles.js'));
  assert.ok(shared.includes('../../shared/worker/shim.js'));
  const local = new URL('../../src/', import.meta.url), common = new URL('../../../shared/', import.meta.url);
  for (const f of order()) {
    const path = new URL(f, local).href;
    assert.ok(path.startsWith(local.href) || path.startsWith(common.href), f);
  }
});
