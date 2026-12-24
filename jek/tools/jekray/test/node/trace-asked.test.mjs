/* A full trace asked of the trace worker (page/workers.js, TW.full: the bar's "Computing the rays") is no longer asked for
   once the bench has its light, however it came by it. In 3D a part dragged on a bench whose light takes about as long as
   the worker is used for (TRACE_FULL_MS) is traced now by the worker, now by the page: the worker's answer for a place
   just passed said the bench was quick, the page traced the last place itself, and the ask before it stood for good, the
   bar sweeping with nothing at work (SP-323). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
await engine();
const TR = await import('../../src/engines/trace.js');
const ST = await import('../../src/state/project.js');
const { hooks } = await import('../../src/core/hooks.js');
const { TW, traceLater, traceReply } = await import('../../src/page/workers.js');
const { activityNow } = await import('../../src/ui/sweeps.js');
const { workerMain } = await import('../../src/worker/main.js');

let got = null;
self.postMessage = m => { got(structuredClone(m)); };
workerMain();
/* the worker, here: what the page sends it is kept, and answered when the test says, told to have taken ms */
const sent = [];
TW.w = { postMessage: m => { sent.push(structuredClone(m)); }, terminate() {} };
async function answer(ms) {
  const lens = ST.project.elements.find(e => e.type === 'lens'), x = lens.x, { project } = ST, G = TR.loadGen, L = TR.lastTrace, K = TR.lastTraceKey;
  const m = await new Promise(r => { got = r; self.onmessage({ data: sent.shift() }); });
  // (one engine here for page and worker: the page's bench and light put back as they were)
  ST.setProject(project); TR.setLoadGen(G); TR.setLastTrace(L); TR.setLastTraceKey(K); lens.x = x;
  if (m.out && ms) m.out.ms = ms;
  traceReply(m);
}
const bench = extra => ({ format: 'jekray', version: 1, light: { rays: true, envelope: false, field: false }, elements: [
  { type: 'source', id: 'S', name: 'S', x: 0, y: 0 }, { type: 'lens', id: 'L', name: 'L', x: 60, y: 0 }, { type: 'screen', id: 'C', name: 'C', x: 160, y: 0, angle: 180 }, ...extra] });

for (const [kind, extra] of [['full', []], ['fullany', [{ type: 'particle', id: 'P', name: 'P', x: 0, y: 80 }]]]) test('the bar goes once the bench has its light: ' + kind, async () => {
  await openBench(bench(extra));
  sent.length = 0; TW.busy = false;
  TR.setLastTraceKey(null); TR.traceScene(); TR.setLastTraceMs(400);
  const L = ST.project.elements.find(e => e.id === 'L');
  // a move, then another before its answer: the worker's trace of the first place says the bench is quick now
  L.x = 62; assert.equal(traceLater(), true); assert.equal(sent[0].kind, kind);
  assert.match(activityNow().text, /the rays/);
  L.x = 64;
  await answer(40);
  assert.equal(traceLater(), false, 'the page traces the last place itself');
  assert.equal(TR.lastTraceKey, TR.traceKeyNow());
  assert.equal(TW.busy || TW.want, false || null, 'nothing at work');
  assert.equal(TW.full, null);
  assert.equal(activityNow(), null, 'and no bar');
});

test('an answer for a place passed leaves the ask for the next as it is: traced once, not twice', async () => {
  await openBench(bench([{ type: 'particle', id: 'P', name: 'P', x: 0, y: 80 }]));
  sent.length = 0; TW.busy = false; TW.want = null;
  TR.setLastTraceKey(null); TR.traceScene(); TR.setLastTraceMs(400);
  const L = ST.project.elements.find(e => e.id === 'L');
  L.x = 62; traceLater(); L.x = 64; traceLater();
  await answer(400);
  assert.equal(sent.length, 1, 'the second place is sent');
  assert.equal(traceLater(), true);
  assert.equal(TW.want, null, 'and not asked for again');
  await answer(400);
  assert.equal(traceLater(), false);
  assert.equal(activityNow(), null);
});
