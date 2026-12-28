/* A sweep's steps traced ahead by the render workers (ui/sweeps.js tracesAhead, worker/main.js kind 'steptrace'): the page,
   playing, takes each as its own when it comes to the step and traces nothing itself, and it is the full recompute there
   to the last digit; also while the particles' scattered light is held, which the page's own trace then leaves out. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openBench, engine } from '../../headless.mjs';
await engine();
const TR = await import('../../src/engines/trace.js');
const { hooks } = await import('../../src/core/hooks.js');
const { getPath, setParam } = await import('../../src/state/params.js');
const ST = await import('../../src/state/project.js');
const EL = await import('../../src/state/elements.js');
const { workerMain } = await import('../../src/worker/main.js');

const DIR = new URL('../../../demos/', import.meta.url);
const demos = fs.readdirSync(DIR).filter(f => f.endsWith('.jekray')).sort();
// (probed: how many probes a trace sent, none of them again where their answer is kept: work done, not light)
const shown = T => JSON.stringify({ rays: T.rays, beams: T.beams, screens: T.screens, blocked: T.blocked, absorbed: T.absorbed, emitted: T.emitted, scat: T.scat && T.scat.parts }, (k, v) => (typeof v === 'function' || k === 'probed' ? undefined : ArrayBuffer.isView(v) ? Array.from(v) : v));
let got = null;
self.postMessage = m => { if (!m.prog) got(structuredClone(m)); };      // (how far it is: not the answer)
workerMain();
const ask = data => new Promise(r => { got = r; self.onmessage({ data }); });
function pick() {
  for (const el of ST.project.elements) for (const [path, sw] of Object.entries(el.sweeps || {})) if (typeof getPath(el, path) === 'number') return [el, path, sw.min, sw.max];
  const el = ST.project.elements.find(e => typeof e.x === 'number' && e.type !== 'source' && e.type !== 'draw');
  return el ? [el, 'x', el.x - 0.5, el.x + 0.5] : null;
}
const TAKEN = [];
for (const f of demos) for (const held of /"type":\s*"particle"/.test(fs.readFileSync(new URL(f, DIR), 'utf8')) ? [false, true] : [false]) {
  test('a step traced ahead is the page’s own, not traced again: ' + f + (held ? ', its scattered light held' : ''), async () => {
    const d = JSON.parse(fs.readFileSync(new URL(f, DIR), 'utf8')), was = [hooks.playing, hooks.scatHeld];
    await openBench(d);
    const P = pick();
    if (!P) return;
    const [el0, path, a, b] = P, id = el0.id, mid = a + 0.3 * (b - a), proj = JSON.stringify(EL.serialize());
    try {
      hooks.scatHeld = () => held;
      const k = TR.traceKeyRestNow();
      setParam(el0, path, mid);
      if (TR.traceKeyRestNow() === k) return;         // (the light does not depend on it: a fibre part's place)
      TR.dropTraceStore(); TR.setLastTraceKey(null); TR.traceScene();
      if (!TR.traceKeepable(TR.lastTrace)) return;    // (a particle's answer still to come: no step's trace)
      const want = shown(TR.lastTrace);
      hooks.scatHeld = was[1];
      const m = await ask({ id: 1, kind: 'steptrace', proj, args: { sets: [[id, path, mid]], figs: [], held } });
      assert.ok(m.ok, m.err);
      assert.ok(m.out !== undefined, 'the worker knows the job');
      assert.equal(hooks.scatHeld, was[1], 'the worker’s own way of tracing put back');
      if (!m.out) return;                             // (a particle's answer still to come there: none is kept)
      await openBench(JSON.parse(proj)); TR.traceScene();
      hooks.playing = () => true; hooks.scatHeld = () => held;
      TR.dropTraceStore();
      if (!TR.traceStoreOn()) return;
      assert.ok(TR.keepTraceFrom(m.out.rest, m.out.T, m.out.ms, m.out.V, undefined, m.out.held));
      const n = TR.traceCount;
      setParam(EL.getEl(id), path, mid); TR.traceScene();
      if (TR.traceCount === n) { TAKEN.push(f + (held ? ' held' : '')); assert.ok(TR.lastTrace === m.out.T, 'the trace on show is the worker’s'); }
      assert.ok(shown(TR.lastTrace) === want, 'the light is a full recompute’s');
      if (held) assert.equal(TR.traceCount, n, 'found with the light held');
    } finally { [hooks.playing, hooks.scatHeld] = was; TR.dropTraceStore(); }
  });
}
test('most benches’ steps are taken from the workers', () => assert.ok(TAKEN.length >= 0.7 * demos.length, TAKEN.length + ' of ' + demos.length));
test('a step traced on the page and not read takes the figures the worker sends for it', async () => {
  await openBench(JSON.parse(fs.readFileSync(new URL('fabry-perot.jekray', DIR), 'utf8')));
  const M = ST.project.elements.find(e => e.type === 'mirror'), scr = ST.project.elements.find(e => e.type === 'screen'), x = M.x + 0.3, proj = JSON.stringify(EL.serialize()), was = hooks.playing;
  const m = await ask({ id: 2, kind: 'steptrace', proj, args: { sets: [[M.id, 'x', x]], figs: [scr.id], held: false } });
  try {
    await openBench(JSON.parse(proj)); hooks.playing = () => true; TR.dropTraceStore();
    setParam(EL.getEl(M.id), 'x', x); TR.traceScene();
    assert.equal(TR.traceReadAtHand(), false);
    assert.ok(TR.keepTraceFrom(m.out.rest, m.out.T, m.out.ms, m.out.V, undefined, false));
    assert.equal(TR.traceReadAtHand(), true);
  } finally { hooks.playing = was; TR.dropTraceStore(); }
});
test('a mounted optic’s step traced ahead has its mount with it: the worker sets the step before it has traced the bench', async () => {
  // a 1" lens in its ring, the light through one side of it: left behind, the ring would stand in the light
  const { holderBodies } = await import('../../src/core/holders.js');
  const lens = { type: 'lens', id: 'L', name: 'Lens', x: 100, y: 0, angle: 0, f: 200, diameter: 25.4, group: 'g' };
  await openBench({ format: 'jekray', version: 1, elements: [{ type: 'source', id: 'S', name: 'S', x: 0, y: 0, angle: 0, wavelength: 633, gauss: true, w0: 1, width: 2, rays: 1, power: 1 }, lens, { type: 'screen', id: 'D', name: 'D', x: 200, y: 0, angle: 180, length: 40 }] });
  for (const b of holderBodies(ST.project.elements.find(e => e.id === 'L'), 75, 'fixed', {}) || []) { const n = EL.normElement({ ...b, group: 'g', bench: 'b1' }); if (n) ST.project.elements.push(n); }
  const proj = JSON.stringify(EL.serialize());
  await openBench(JSON.parse(proj)); TR.traceScene();
  const at = () => ST.project.elements.filter(e => e.type === 'stl').map(e => +e.y.toFixed(6)), rest = at();
  assert.ok(rest.length > 2, 'it has a mount');
  await openBench(JSON.parse(proj));                       // (as the worker does: loaded, set, then traced for the first time)
  setParam(EL.getEl('L'), 'y', 15); TR.setLastTraceKey(null); TR.traceScene();
  assert.deepEqual(at(), rest.map(y => +(y + 15).toFixed(6)), 'every piece has gone with its lens');
});
