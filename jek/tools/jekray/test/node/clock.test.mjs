/* The bench's one clock (state/clock.js): a steering mirror on a slow drive stands where the clock has it, on the page, at
   a sweep's step and in a worker told the time alike, so what a worker works out is of the bench the page shows. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const { ELEC, elecExtra } = await import('../../src/engines/elec.js');
const { portsOf } = await import('../../src/engines/fibre.js');
const { CLOCK, CLOCK_ID, clockShown, setClockT } = await import('../../src/state/clock.js');
const { setStep, stepKeyOf } = await import('../../src/engines/sweep-store.js');

const B = (f, wave = 'sine') => ({ format: 'jekray', version: 1, name: 'clock', elements: [
  { type: 'source', id: 'S', name: 'S', x: -100, y: 0, angle: 0, model: 'gaussian', wavelength: 633, power: 1, waist: 0.5 },
  { type: 'mirror', id: 'M', name: 'M', x: 0, y: 0, angle: 135, length: 25, steer: true, steerK: 1 },
  { type: 'elec', kind: 'sig', id: 'G', name: 'G', x: -60, y: 40, angle: 0, f, amp: 0.3, offset: 0.1, wave }] });
function bench(f, wave) {
  loadProject(B(f, wave));
  const at = portsOf(getEl('M')).length - elecExtra(getEl('M')).length;
  loadProject({ ...B(f, wave), fibres: [{ a: ['G', 0], b: ['M', at], wire: true }] });
}
const reset = () => { CLOCK.live = false; CLOCK.at = null; setClockT(0); };

test('a step\u2019s time puts the mirror where the clock would, whatever the clock says meanwhile', () => {
  bench(1); CLOCK.live = true;
  for (const t of [0, 0.125, 0.4, 0.75]) {
    CLOCK.at = null; setClockT(t);
    const by = ELEC.steerPose(getEl('M'))[0], key = TRACE.traceKeyNow();
    setClockT(7.3); setStep([['S', 'power', 1], [CLOCK_ID, '', t]]);
    assert.equal(clockShown(), t);
    assert.ok(Math.abs(ELEC.steerPose(getEl('M'))[0] - by) < 1e-12 && Math.abs(by - (0.1 + 0.3 * Math.sin(2 * Math.PI * t))) < 1e-9, 'at ' + t + ' s: ' + by);
    assert.equal(TRACE.traceKeyNow(), key, 'the very bench, by its key');
  }
  TRACE.traceScene(); assert.equal(TRACE.lastTraceKey, TRACE.traceKeyNow());
  reset();
});

test('a step\u2019s key is its swept values alone, and the slow drives say their rates, a quick one none', () => {
  assert.equal(stepKeyOf([['S', 'power', 2], [CLOCK_ID, '', 0.25]]), stepKeyOf([['S', 'power', 2]]));
  bench(1, 'square'); assert.deepEqual(ELEC.driveRates(), [1], 'a square repeats at its lowest');
  bench(1); assert.deepEqual(ELEC.driveRates(), [1]);
  bench(1000); assert.deepEqual(ELEC.driveRates(), []);
});
