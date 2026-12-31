/* A scan's measure is named for what the part reads. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';

await engine();

test('the power of a balanced detector is named as the difference it is', async () => {
  const { metricName } = await import('../../src/ui/optimise.js'), D = { type: 'detector', id: 'D', name: 'D', length: 5, sep: 30 };
  assert.equal(metricName('dmw', { ...D, balanced: true }), 'Optical power, + less \u2212 (mW)');
  assert.equal(metricName('dmw', D), 'Optical power on the diode (mW)');
});
