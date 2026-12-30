/* When the 3D view is taken from Fine to Fast (core/turn-rate.js): the middle of the last forty frames past 36 ms. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TURN_N, turnsSlowly } from '../../src/core/turn-rate.js';
const run = (ms, n = TURN_N) => Array(n).fill(ms);

test('a slow computer is told by forty frames, not by a hitch, a short turn or a screen kept at 30 a second', () => {
  assert.equal(turnsSlowly(run(50)), true); assert.equal(turnsSlowly(run(16.7)), false);
  assert.equal(turnsSlowly(run(50, TURN_N - 1)), false, 'too few'); assert.equal(turnsSlowly(run(300, 12)), true, 'a dozen, of 3 s'); assert.equal(turnsSlowly(run(700, 8)), false);
  assert.equal(turnsSlowly([...run(900, 5), ...run(16.7, 9)]), false, 'a slow start');
  assert.equal(turnsSlowly(run(33.4)), false, 'a screen at 30 a second');
  assert.equal(turnsSlowly([...run(16.7, 25), ...run(400, 15)]), false, 'hitches');
  assert.equal(turnsSlowly([...run(16.7, 60), ...run(45)]), true, 'only the last count'); assert.equal(turnsSlowly([...run(45, 60), ...run(16.7)]), false);
});
