// A beam's envelope as it is drawn: points enough along a leg to meet its waist (envelopeSteps).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { beamAt, envelopeSteps } = await import('../../src/core/beams-hom.js');

test('a beam\u2019s outline meets a waist far smaller than its steps, and runs within 4% of the beam between its points near it', () => {
  // 0.45 um at 1064 nm, 2 mm down a leg of 1 m
  const zR = Math.PI * 0.45e-3 ** 2 / 1064e-6, qr = -2, w = t => beamAt(qr + t, zR, 1, 1064).w, ts = envelopeSteps(0, 1000, 96, [[qr, zR]]);
  assert.ok(Math.abs(Math.min(...ts.map(w)) - 0.45e-3) < 1e-9, 'the waist itself');
  assert.ok(ts[0] === 0 && ts.at(-1) === 1000 && ts.every((t, i) => !i || t >= ts[i - 1]));
  for (let t = 1.99; t < 2.01; t += 1e-5) { const i = ts.findIndex(v => v > t), a = ts[i - 1], b = ts[i], line = w(a) + (w(b) - w(a)) * (t - a) / (b - a); assert.ok(Math.abs(line / w(t) - 1) < 0.04, 'at ' + t + ': ' + line + ' for ' + w(t)); }
  assert.equal(envelopeSteps(0, 10, 96, [[-5, 100]]).length, 97, 'none added where the steps are fine enough');
});
