/* A servo's loop solved in the worker moves the drives, and the bench is traced with them there. The page did that itself
   as the answer landed (the Pound-Drever-Hall example, its laser with the servo's 39 tones on it: most of a second in
   which nothing on the page answered); the worker's own trace now comes with the answer. The bench here is a Michelson
   interferometer held on the side of its fringe, and the worker is the page's own code run as one. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';
await engine();
const TR = await import('../../src/engines/trace.js'), ST = await import('../../src/state/project.js');
const { getEl, loadProject, serialize } = await import('../../src/state/elements.js');
const { DRV, solve } = await import('../../src/engines/elec.js'), { loopOf, loopSent } = await import('../../src/engines/loop.js');
const { hooks } = await import('../../src/core/hooks.js'), { workerMain } = await import('../../src/worker/main.js');

const mirror = (id, name, x, y, angle, o) => Object.assign({ id, type: 'mirror', name, x, y, angle, length: 25.4 }, o);
const bench = { format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false },
  fibres: [['pd', 0, 'servo', 0], ['dc', 0, 'servo', 1], ['servo', 2, 'm1', 0]].map(([a, i, b, j]) => ({ a: [a, i], b: [b, j], wire: true })), elements: [
    { id: 's', type: 'source', name: 'Source 1', x: -80, y: 0, angle: 0, wavelength: 633, power: 1, gauss: true, w0: 1, z0: 50, width: 2 },
    { id: 'bs', type: 'cube', name: 'BS', x: 0, y: 0, angle: 0, size: 12.7, mode: 'npbs', reflect: 50 },
    mirror('m1', 'Mirror 1', 25, 0, 180, { piezo: true, piezoK: 20 }), mirror('m2', 'Mirror 2', 0, 25, 270),
    { id: 'pd', type: 'detector', name: 'Detector 1', x: 0, y: -40, angle: 90, length: 3.6, gain: 10000 },
    { id: 'servo', type: 'elec', kind: 'servo', name: 'Servo', x: 150, y: -150, angle: 0, tsim: 0.05 },
    { id: 'dc', type: 'elec', kind: 'dc', name: 'DC', x: -150, y: -150, angle: 0, v: 1.26 }] };

let got = null;
self.postMessage = m => { if (!m.prog) got(structuredClone(m)); };
workerMain();
async function worker(kind) {
  const { project } = ST, G = TR.loadGen, L = TR.lastTrace, K = TR.lastTraceKey, was = hooks.fieldWorker; hooks.fieldWorker = () => null;
  try { return await new Promise(r => { got = r; self.onmessage({ data: { id: 1, kind, args: {}, proj: JSON.stringify(Object.assign(serialize(), { loops: loopSent() })) } }); }); }
  finally { hooks.fieldWorker = was; ST.setProject(project); TR.setLoadGen(G); TR.setLastTrace(L); TR.setLastTraceKey(K); }
}
const light = () => JSON.stringify(TR.lastTrace.beams.map(b => [b.x0, b.y0, b.dx, b.dy, b.len, b.opl, b.J, b.w, b.src, b.endEl, b.parent]));

test('a loop\u2019s answer brings the light it leaves the bench in, and the page does not trace it again', async () => {
  const HERE = DRV.HERE, was = { fieldWorker: hooks.fieldWorker, fwRequest: hooks.fwRequest };
  try {
    loadProject(bench); hooks.fieldWorker = () => true; DRV.HERE = Infinity;
    let done; hooks.fwRequest = () => new Promise(r => { done = r; });
    TR.setLastTraceKey(null); TR.traceScene(); solve(); assert.ok(done, 'the loop is asked for'); const rest = light();
    const m = await worker('loop'); assert.ok(m.ok, m.err); assert.ok(m.out.trace, 'the trace comes with it');
    const n = TR.traceCount, hits = TR.traceStoreHits; done(m.out); await new Promise(r => setTimeout(r, 0));
    assert.equal(TR.lastTraceKey, TR.traceKeyNow(), 'the light of the bench as it is now'); assert.equal(TR.traceCount, n, 'traced again on the page'); assert.equal(TR.traceStoreHits, hits + 1);
    assert.ok(loopOf(getEl('servo')).u > 1, 'the mirror driven');
    const sent = light(); assert.notEqual(sent, rest, 'and the light moved with it');
    TR.setLastTraceKey(null); TR.traceScene(); assert.equal(light(), sent, 'the trace the page would make');
  } finally { DRV.HERE = HERE; Object.assign(hooks, was); }
});
