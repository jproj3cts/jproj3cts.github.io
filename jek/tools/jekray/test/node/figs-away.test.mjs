/* What a screen or a photodiode reads of a laser's many passes is worked out in a worker (page/workers.js figWaits): its
   panel says so meanwhile, the answer is what the page would read, and one asked for is given up when the bench changes. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
await engine();
const TR = await import('../../src/engines/trace.js'), ST = await import('../../src/state/project.js');
const { FW, FW2, figWaits, fw2Ok, traceLater } = await import('../../src/page/workers.js');
const { screenStats } = await import('../../src/engines/screen-stats.js'), { detectorReading } = await import('../../src/engines/fibre-face.js');
const { activityNow } = await import('../../src/ui/sweeps.js'), { workerMain } = await import('../../src/worker/main.js');
let got = null;
self.postMessage = m => got(structuredClone(m));
workerMain();
const L = fw2Ok() ? FW2 : FW;
let sent = [], ended = 0;
const start = () => { sent = []; L.busy = null; L.w = { postMessage: m => sent.push(structuredClone(m)), terminate() { ended++; } }; };
/* one engine here for page and worker: the page's bench and light are put back as they were */
async function work() {
  const { project } = ST, G = TR.loadGen, T = TR.lastTrace, K = TR.lastTraceKey, w = L.w;
  const m = await new Promise(r => { got = r; self.onmessage({ data: sent.shift() }); });
  ST.setProject(project); TR.setLoadGen(G); TR.setLastTrace(T); TR.setLastTraceKey(K); L.w = w;
  return m;
}
/* the page's own reply (fwReply), as the lane takes it */
const reply = async m => { const job = L.busy; L.busy = null; job.resolve(m.out); await new Promise(r => setTimeout(r, 0)); };
const laser = face => ({ format: 'jekray', version: 1, name: 't', snap: 0, maxBounces: 60, minPower: 0.1, light: { rays: false, envelope: true, field: false }, elements: [
  { type: 'mirror', id: 'a', name: 'HR', x: -38, y: 0, angle: 0, R: 200, reflect: 100 }, { type: 'gain', id: 'g', name: 'Gain', x: 0, y: 0, angle: 0, g0: 1.3, isat: 2.9, centre: 1064, fwhm: 0.6 },
  { type: 'mirror', id: 'm', name: 'OC', x: 50, y: 0, angle: 180, reflect: 90, transmit: 10 }, { type: 'source', id: 's', name: 'Seed', x: 60, y: 0, angle: 180, wavelength: 1064, power: 1, gauss: true, w0: 2, z0: 0, width: 4 },
  { type: face, id: 'f', name: 'F', x: 80, y: 0, angle: 180, length: 25.4 }] });
const part = id => ST.project.elements.find(e => e.id === id);

for (const [face, read] of [['screen', screenStats], ['detector', detectorReading]]) test('a ' + face + ' lit by many passes is read away from the page, and given up when the bench changes', async () => {
  await openBench(laser(face));
  start(); TR.setLastTraceKey(null); TR.traceScene();
  assert.equal(figWaits(part('f')), true, 'waited for');
  assert.equal(figWaits(part('f')), true); assert.equal(sent.length, 1, 'asked for once');
  assert.match(activityNow().text, /the light on the screens/);
  // the bench changes: the worker at it is stopped, and asked for the new bench's
  const was = ended;
  part('s').power = 2; traceLater();
  assert.equal(ended, was + 1, 'given up'); assert.equal(L.busy, null);
  start(); TR.traceScene();
  assert.equal(figWaits(part('f')), true); assert.equal(sent.length, 1);
  const m = await work();
  assert.ok(m.ok, m.err);
  await reply(m);
  assert.equal(figWaits(part('f')), false, 'there');
  const away = read(part('f')).mw;
  TR.dropTraceStore(); TR.setLastTraceKey(null); TR.traceScene();
  const here = read(part('f')).mw;
  assert.ok(here > 0.01 && Math.abs(away - here) <= 1e-9 * here, away + ' for ' + here);
});
test('one that no worker can read is read on the page', async () => {
  await openBench(laser('screen'));
  start(); L.w = null; TR.setLastTraceKey(null); TR.traceScene();
  assert.equal(figWaits(part('f')), false);
});
