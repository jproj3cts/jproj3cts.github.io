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
const SC = await import('../../src/engines/scatter.js');
const CV = await import('../../src/engines/scatter-cavity.js');
const SS = await import('../../src/engines/sweep-store.js');
const { playing } = await import('../../src/ui/sweeps.js');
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

test('word of how far a trace’s servo loop is leaves the trace at work: its answer is still taken', async () => {
  await openBench(bench([]));
  sent.length = 0; TW.busy = false; TW.want = null;
  TR.setLastTraceKey(null); TR.traceScene(); TR.setLastTraceMs(400);
  const L = ST.project.elements.find(e => e.id === 'L');
  L.x = 62; assert.equal(traceLater(), true);
  const job = TW.busy, was = TR.lastTrace;
  traceReply({ id: job.id, prog: { job: { t: 0.3 } } });
  assert.equal(TW.busy, job, 'still at work'); assert.equal(TR.lastTrace, was);
  await answer(400);
  assert.notEqual(TR.lastTrace, was, 'the answer taken');
  assert.equal(TR.lastTraceKey, TR.traceKeyNow());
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

/* (The particles' own cavities, an experimental setting, off: it is in an answer's key, and the worker, not told of it, knew none
   of the answers sent.)
   A playing step traced by the worker had its particles' scattered light from the answers on show, the step before's, though
   the step's own were solved and kept: it was drawn with the wrong light, and its trace, not the page's own, not kept. */
for (const cavx of [true, false]) test('a sweep’s step traced by the worker has the particles’ answers solved for that step' + (cavx ? '' : ', the cavity setting off'), async () => {
  const was = hooks.cavExperimental, mode = SC.scatModeNow();
  hooks.cavExperimental = () => cavx;
  await openBench({ format: 'jekray', version: 1, light: { rays: true, envelope: false, field: true }, elements: [
    ...[['S', 3], ['R', -3]].map(([id, y]) => ({ type: 'source', id, name: id, x: -60, y, wavelength: 1064, power: 100, rays: 7, width: 2, gauss: true, w0: 0.4 })),
    { type: 'lens', id: 'L', name: 'L', x: -20, y: 0, f: 30, length: 20, sweeps: { y: { min: 0, max: 0.2, freq: 0.5, phase: 0, wave: 'ramp', steps: 2 } } },
    ...[['P', 3], ['Q', -3]].map(([id, y]) => ({ type: 'particle', id, name: id, x: -5, y, angle: 90, trapShape: 'sphere', trapMat: 'Fused silica', trapR: 150, scatModel: 'mie', scatLight: true })),
    { type: 'screen', id: 'D', name: 'D', x: 60, y: 0, length: 20 }] });
  const el = id => ST.project.elements.find(e => e.id === id), L = el('L'), at = [0, 0.1];
  SS.stepRunBegin([['L', 'y']], 2, (k, i) => at[i], 'two');
  // each step's answers solved, as the scattering worker has them, and kept as the step's
  const keys = at.map((y, i) => {
    L.y = y; TR.setLastTraceKey(null); TR.traceScene();
    return ['P', 'Q'].map(id => { const S = SC.scatterNow(el(id), { trap: false }), key = SC.scatterPrep(el(id)).key; SC.scatStore(key, S, SS.stepKeyOf([['L', 'y', y]])); return [id, key]; });
  });
  assert.notEqual(keys[0][0][1], keys[1][0][1]);
  // the first step on show, the second just set, its trace the worker's
  L.y = at[0]; TR.dropTraceStore(); TR.setLastTraceKey(null); TR.traceScene(); TR.setLastTraceMs(400);
  playing.set('L|y', { id: 'L', path: 'y' });
  sent.length = 0; TW.busy = false; TW.want = null; TW.sentScat.clear();
  try {
    L.y = at[1];
    assert.equal(traceLater(), true);
    assert.deepEqual(sent[0].args.scat.map(q => q.slice(0, 2)), keys[1]);
    // (a worker has none but those it is sent, and of the settings only what it is told)
    hooks.cavExperimental = was; SC.setScatMode('off');
    SC.scatKept.clear(); SC.scatCache.clear();
    const m = await new Promise(r => { got = r; self.onmessage({ data: sent.shift() }); });
    assert.deepEqual(Object.values(m.out.T.scat.parts).map(p => p.state), ['ok', 'ok']);
  } finally { hooks.cavExperimental = was; CV.setCavExperimental(null); SC.setScatMode(mode); playing.clear(); SS.stepInvalidate('file'); }
});

/* The page took up the worker's trace of a playing step and did not keep it, as it keeps its own: that step was traced
   again at every cycle, its light late each time. */
test('a sweep’s step traced by the worker is kept for the next cycle, as one traced here is', async () => {
  await openBench({ format: 'jekray', version: 1, light: { rays: true, envelope: false, field: false }, elements: [
    { type: 'source', id: 'S', name: 'S', x: 0, y: 0 }, { type: 'lens', id: 'L', name: 'L', x: 60, y: 0 }, { type: 'screen', id: 'C', name: 'C', x: 160, y: 0, angle: 180 }] });
  const L = ST.project.elements.find(e => e.id === 'L'), at = [0, 1, 2], shown = () => JSON.stringify([TR.lastTrace.rays, TR.lastTrace.screens]);
  TR.setTraceStoreTest(true);
  SS.stepRunBegin([['L', 'y']], 3, (k, i) => at[i], 'three');
  playing.set('L|y', { id: 'L', path: 'y' });
  sent.length = 0; TW.busy = false; TW.want = null; TW.proj = null; TW.of = 0;
  try {
    L.y = 0; TR.setLastTraceKey(null); TR.traceScene(); TR.setLastTraceMs(400);
    L.y = 1; assert.equal(traceLater(), true);
    // (its answer comes once the sweep is at the step after)
    L.y = 2;
    { const { project } = ST, G = TR.loadGen, T = TR.lastTrace, K = TR.lastTraceKey, m = await new Promise(r => { got = r; self.onmessage({ data: sent.shift() }); });
      ST.setProject(project); TR.setLoadGen(G); TR.setLastTrace(T); TR.setLastTraceKey(K); traceReply(m); }
    L.y = 1; assert.ok(TR.traceAtHand(), 'to hand when the sweep comes round');
    TR.setLastTraceKey(null); const c = TR.traceCount; TR.traceScene();
    assert.equal(TR.traceCount, c, 'not traced again');
    const kept = shown(); TR.dropTraceStore(); TR.setLastTraceKey(null); TR.traceScene();
    assert.equal(kept, shown(), 'and the light of that step');
  } finally { playing.clear(); TR.setTraceStoreTest(false); SS.stepInvalidate('file'); }
});
