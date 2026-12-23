/* The range a sweep starts with, from its setting and what it is set to (ui/sweeps.js sweepDefault) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';
await engine();                                       // first: the page's stand-ins, then the modules in order
const { sweepDefault } = await import('../../src/ui/sweeps.js');
const range = (path, v) => { const s = sweepDefault(path, v); return [s.min, s.max]; };

test('a group’s Spin starts at a whole turn (US-195), wherever it is set', () => {
  assert.deepEqual(range('spin', 0), [0, 360]);
  assert.deepEqual(range('spin', 90), [0, 360]);
  assert.deepEqual(range('angle', 0), [-15, 15]);
});
