import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { workerShim } from '../worker/shim.js';

test('a built worker can run the shim as source without the page or module scope', () => {
  // The built pages put the function's text in front of their worker script.
  const worker = runInNewContext('globalThis.self = globalThis; (' + workerShim + ')(); self;');
  assert.equal(worker.window, worker);
  assert.equal(worker.localStorage.getItem('project'), null);
  assert.equal(worker.document.querySelector('canvas').getContext('2d').then, undefined);
  assert.equal(worker.getComputedStyle(worker.document.body).getPropertyValue('color'), '');
});
