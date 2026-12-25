/* What a render of a sweep's field asks the render workers for beside its steps' fields (worker/main.js): what its frames
   are kept for, the light at its first step (kind 'stepref'), and, zoomed in to the close-up, each step's picture (kind
   'step', close). The page worked both out itself, a still page of 2 s at Play all on the levitated trap and a hold at
   every step (SP-219). Both must be what the page works out there. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openBench, engine } from '../../headless.mjs';
await engine();
const TR = await import('../../src/engines/trace.js');
const { popKeyOf, popRun, popSources, popSourcesJoined } = await import('../../src/engines/beam-tree.js');
const { closeupImage } = await import('../../src/engines/closeup.js');
const { volLightBox } = await import('../../src/engines/volume.js');
const { setParam } = await import('../../src/state/params.js');
const EL = await import('../../src/state/elements.js');
const { workerMain } = await import('../../src/worker/main.js');
// (what a worker draws its slices with, here only so that it runs: the close-up's pixels are numbers of its own)
globalThis.ImageData = class { constructor(a, b, c) { if (typeof a === 'number') { this.width = a; this.height = b; this.data = new Uint8ClampedArray(4 * a * b); } else { this.data = a; this.width = b; this.height = c; } } };
const ctx = new Proxy({}, { get: (_, k) => (k === 'createImageData' ? (w, h) => new ImageData(w, h) : k === 'getImageData' ? (x, y, w, h) => new ImageData(w, h) : () => ctx), set: () => true });
globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return ctx; } transferToImageBitmap() { return new ArrayBuffer(8); } };
let got = null;
self.postMessage = m => { if (!m.prog) got(structuredClone(m.out && m.out.bench ? { ok: m.ok, out: { bench: { key: m.out.bench.key }, close: m.out.close } } : m)); };        // (the drawn slices are the browser's)
workerMain();
const ask = data => new Promise(r => { got = r; self.onmessage({ data }); });
const DIR = new URL('../../../demos/', import.meta.url), open = f => { const d = JSON.parse(fs.readFileSync(new URL(f, DIR), 'utf8')); d.light = Object.assign({}, d.light, { rays: false, envelope: false, field: true }); return d; };

for (const [f, part, at] of [['michelson.jekray', 'mirror', 0.2], ['fabry-perot.jekray', 'mirror', 0.1], ['levitated-trap.jekray', 'mask', 0.01]]) test('the light a sweep’s frames are for is the page’s own, worked out by a worker: ' + f, async () => {
  const d = open(f); await openBench(d); TR.traceScene();
  const el = EL.serialize().elements.find(e => e.type === part), y = el.y + at, sets = [[el.id, 'y', y]], proj = JSON.stringify(EL.serialize()), box = { tab: EL.serialize().tab, bb: [-300, -300, 300, 300] };
  const m = await ask({ id: 1, kind: 'stepref', proj, args: { sets, box } });
  assert.ok(m.ok, m.err);
  await openBench(JSON.parse(proj)); setParam(EL.getEl(el.id), 'y', y); TR.traceScene();
  assert.ok(m.out.light.length > 20);
  assert.equal(m.out.light, popKeyOf(TR.lastTrace.beams, popSourcesJoined()));
  assert.equal(m.out.box, box.tab + '|' + volLightBox(box.bb, TR.lastTrace.beams, popSources()).map(Math.round).join());
});
test('a step rendered in the close-up brings its picture, to the last digit the page’s', async () => {
  const d = open('michelson.jekray'); await openBench(d); TR.traceScene();
  const els = EL.serialize().elements, M = els.find(e => e.type === 'mirror'), x = M.x + 0.0001, proj = JSON.stringify(EL.serialize());
  const close = { view: { cx: -20, cy: 0, s: 40000, W: 120, H: 80, tab: EL.serialize().tab }, step: 2, log: false };
  const m = await ask({ id: 2, kind: 'step', proj, args: { sets: [[M.id, 'x', x]], ids: [], close } });
  assert.ok(m.ok, m.err);
  await openBench(JSON.parse(proj)); setParam(EL.getEl(M.id), 'x', x); TR.traceScene();
  const srcs = popSources(), want = closeupImage(popRun(TR.lastTrace.beams, srcs, {}).segs, close.view, close.step, close.log);
  assert.equal(m.out.bench.key, popKeyOf(TR.lastTrace.beams, srcs));
  assert.ok(want.info.beams >= 1 && want.img.data.some(v => v > 0 && v < 255), 'fringes in the picture');
  assert.deepEqual(m.out.close.info, structuredClone(want.info));
  assert.ok(Buffer.compare(Buffer.from(m.out.close.img.data), Buffer.from(want.img.data)) === 0, 'the same picture');
});
