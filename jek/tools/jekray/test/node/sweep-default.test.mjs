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
test('a phase in degrees starts at one turn (US-243), whatever it is set to', () => {
  for (const path of ['phase', 'demodPhase', 'splitPhase']) for (const v of [0, 90, -30]) assert.deepEqual(range(path, v), [0, 360], path);
  assert.deepEqual(range('surfaces.0.ph.0', 0), [0, 1], 'a lens phase term is in radians');
});
