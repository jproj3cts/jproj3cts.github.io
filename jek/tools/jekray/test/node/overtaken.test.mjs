/* A job the bench has moved on from is dropped at once (page/workers.js fwRequest; engines/loop.js askLoop in servo-says.test.mjs). 25000000 typed
   into the Pound-Drever-Hall example's oscillator showed the loop solved for 2500000 first, the right one 15 to 25 s after:
   the half-typed number's was under a quarter of a second old as the next came, and was then left to run its half a minute. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';
await engine();
const W = await import('../../src/page/workers.js');
const { loadProject } = await import('../../src/state/elements.js'), TR = await import('../../src/engines/trace.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const bench = v => ({ format: 'jekray', version: 1, name: 't', light: { rays: false, envelope: true, field: false }, elements: [
  { id: 's', type: 'source', name: 'Source', x: -80, y: 0, angle: 0, wavelength: 633, power: 1, gauss: true, w0: 1, z0: 50, width: 2 },
  { id: 'bs', type: 'cube', name: 'BS', x: 0, y: 0, angle: 0, size: 12.7, mode: 'npbs', reflect: 50 },
  { id: 'm1', type: 'mirror', name: 'Mirror 1', x: 25, y: 0, angle: 180, length: 25.4, piezo: true, piezoK: 20 }, { id: 'm2', type: 'mirror', name: 'Mirror 2', x: 0, y: 25, angle: 270, length: 25.4 },
  { id: 'pd', type: 'detector', name: 'PD', x: 0, y: -40, angle: 90, length: 3.6, gain: 10000 }, { id: 'servo', type: 'elec', kind: 'servo', name: 'Servo', x: 150, y: -150, angle: 0, tsim: 0.05 }, { id: 'dc', type: 'elec', kind: 'dc', name: 'DC', x: -150, y: -150, angle: 0, v }],
  fibres: [['pd', 0, 'servo', 0], ['dc', 0, 'servo', 1], ['servo', 2, 'm1', 0]].map(([a, i, b, j]) => ({ a: [a, i], b: [b, j], wire: true })) });

test('a job asked for again while the last is only just begun is stopped as soon as it is not a quick one', async () => {
  loadProject(bench(1.26)); TR.traceScene();
  const sent = []; let stopped = 0;
  for (const L of [W.FW, W.FW2]) Object.defineProperty(L, 'w', { configurable: true, get: () => ({ postMessage: m => sent.push(m), terminate: () => { stopped++; } }), set() {} });
  const got = []; W.fwRequest('loop', 'loop', { n: 1 }).then(o => got.push(['first', o]));
  await wait(60); W.fwRequest('loop', 'loop', { n: 2 }).then(o => got.push(['second', o]));
  assert.equal(sent.length, 1);
  await wait(400);
  assert.deepEqual(got, [['first', null]], 'the half-typed number\u2019s is dropped'); assert.equal(stopped, 1);
  assert.deepEqual(sent.map(m => m.args.n), [1, 2], 'and the next begun');
  // one that is nothing's rival is left alone
  await wait(300); assert.equal(stopped, 1); assert.equal(sent.length, 2);
  W.fwDrop('loop');
});
