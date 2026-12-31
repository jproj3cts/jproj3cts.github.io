/* What a playing sweep and a scan call things: words worked out from figures. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';

await engine();

test('a sweep drawn at under a step a second says how long a step is, not 1 a second', async () => {
  const { sweepSkipsSaid } = await import('../../src/ui/sweeps-window.js');
  assert.match(sweepSkipsSaid(0.4, 24)[0], /^Playing at about 2\.5 s a step, where it asks for 24 steps a second/); assert.match(sweepSkipsSaid(0.4, 24)[1], /2\.5 s/);
  assert.match(sweepSkipsSaid(0, 24)[0], /under a step a second/);
  assert.match(sweepSkipsSaid(6.2, 24)[0], /^Playing at about 6 of the 24 steps a second/);
});
