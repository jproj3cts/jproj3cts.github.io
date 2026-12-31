/* How far a field run is, for the bar that waits on it (engines/beam-tree.js runTold, sent by worker/main.js): its beam
   segments worked out of those to do, then those drawn. The bar stood at "step 1 of 24, 0%" while a sweep's first field was
   worked out, 6 s on forty parts, and one heavy field had no count at all (SP-150). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openBench, engine } from '../../headless.mjs';
await engine();
const TR = await import('../../src/engines/trace.js'), BT = await import('../../src/engines/beam-tree.js'), EL = await import('../../src/state/elements.js');
const DIR = new URL('../../../demos/', import.meta.url), open = async f => { const d = JSON.parse(fs.readFileSync(new URL(f, DIR), 'utf8')); d.light = Object.assign({}, d.light, { rays: false, envelope: false, field: true }); await openBench(d); TR.traceScene(); return BT.popSources(); };

for (const f of ['michelson.jekray', 'mach-zehnder.jekray', 'fabry-perot.jekray', 'levitated-trap.jekray', '4f-spatial-filter.jekray'].filter(f => fs.existsSync(new URL(f, DIR)))) test('a run tells its segments as they are done, of those it has to do: ' + f, async () => {
  const srcs = await open(f), said = [], was = BT.runTold.said;
  BT.runTold.said = at => { said.push(Object.assign({}, at)); };
  let R; try { R = BT.popRun(TR.lastTrace.beams, srcs, {}); } finally { BT.runTold.said = was; }
  assert.ok(R.segs.length > 0 && said.length > 0);
  assert.equal(said[0].done, 1);
  assert.equal(said.at(-1).done, R.segs.length);
  // (counted ahead by the rule the run follows: the very number, but for a branch found dark on the way, or one a cavity's
  // build-up brings above the floor)
  assert.ok(Math.abs(said[0].of - R.segs.length) <= Math.max(1, 0.1 * R.segs.length), said[0].of + ' said, ' + R.segs.length + ' done');
  for (let i = 1; i < said.length; i++) assert.ok(said[i].done - said[i - 1].done >= 0 && said[i].done - said[i - 1].done <= 1 && BT.runShare(said[i]) >= BT.runShare(said[i - 1]) && BT.runShare(said[i]) <= 1);
});
test('the field worker tells the page how far a heavy field is before it answers', async () => {
  const { workerMain } = await import('../../src/worker/main.js');
  globalThis.ImageData = class { constructor(a, b, c) { if (typeof a === 'number') { this.width = a; this.height = b; this.data = new Uint8ClampedArray(4 * a * b); } else { this.data = a; this.width = b; this.height = c; } } };
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createImageData' ? (w, h) => new ImageData(w, h) : () => ctx), set: () => true });
  globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return ctx; } transferToImageBitmap() { return new ArrayBuffer(8); } };
  const src = { type: 'source', id: 'S', name: 'Laser', x: -60, y: 0, angle: 0, wavelength: 1064, power: 100, gauss: true, w0: 0.4, popModel: '2d', popN: 256 };
  const lens = i => ({ type: 'lens', id: 'L' + i, name: 'Lens ' + i, x: -50 + 10 * i, y: 0, angle: 0, f: 200, length: 20 });
  await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, elements: [src, ...[0, 1, 2, 3, 4, 5].map(lens)] });
  const got = []; let end; const ended = new Promise(r => { end = r; });
  // (a large run's fields go ahead of it in lots: field-parts.test.mjs)
  self.postMessage = m => { if (m.part) return; got.push(m.prog ? { prog: m.prog } : { ok: m.ok, err: m.err }); if (!m.prog) end(); };
  workerMain(); self.onmessage({ data: { id: 5, kind: 'bench', proj: JSON.stringify(EL.serialize()), args: {} } }); await ended;
  assert.equal(got.at(-1).ok, true, got.at(-1).err);
  const P = got.slice(0, -1).map(m => m.prog);
  assert.ok(P.length >= 2, P.length + ' told');
  for (const p of P) assert.ok(p.done >= 1 && p.done <= p.of && p.share > 0 && p.share <= 1);
  assert.ok(P.at(-1).share > P[0].share, 'further on');
  // (a job whose asker takes the first message for its answer, a trace's and the rest, is told nothing on the way, however long its run)
  got.length = 0; const again = new Promise(r => { end = r; }), other = EL.serialize(), t0 = performance.now(); other.elements[0].w0 = 0.41;
  self.onmessage({ data: { id: 6, kind: 'cavity', proj: JSON.stringify(other), args: {} } }); await again;
  assert.ok(performance.now() - t0 > 250, 'long enough to have been told of');
  assert.equal(got.length, 1); assert.equal(got[0].ok, true, got[0].err);
});
test('a field run given up on the way ends within a slice, and the next begins with the steps it had worked out', async () => {
  const src = { type: 'source', id: 'S', name: 'Laser', x: -60, y: 0, angle: 0, wavelength: 1064, power: 100, gauss: true, w0: 0.4, popModel: '2d', popN: 512, popSet: true };
  const lens = i => ({ type: 'lens', id: 'L' + i, name: 'Lens ' + i, x: -50 + 10 * i, y: 0, angle: 0, f: 200, length: 20 });
  await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, elements: [src, ...[0, 1, 2, 3, 4, 5].map(lens)] });
  const proj = JSON.stringify(EL.serialize()), got = []; let end;
  const { workerMain } = await import('../../src/worker/main.js');
  const parts = [];                      // (the run's fields sent ahead of it, put back as the page does)
  self.postMessage = m => { if (m.part) { parts.push(...m.part); return; } got.push(m); if (m.out && m.out.R) for (const [i, F0] of parts.splice(0)) m.out.R.segs[i].F0 = F0; if (!m.prog) end(m); };
  workerMain();
  const answer = () => new Promise(r => { end = r; });
  // (the bench a job is for loads and is traced first; the cancel is there before the run is a slice old)
  const first = answer(); self.onmessage({ data: { id: 11, kind: 'bench', proj, args: {} } }); self.onmessage({ data: { cancel: 11 } });
  const a = await first, C = BT.popStepCache;
  assert.equal(a.ok, true, a.err); assert.equal(a.id, 11); assert.equal(a.out, null, 'given up, no field sent');
  const kept = C.map.size; assert.ok(kept > 0, 'its steps so far are kept');
  C.hits = 0;
  const next = answer(); self.onmessage({ data: { id: 12, kind: 'bench', args: {} } }); const b = await next;
  assert.equal(b.ok, true, b.err); assert.ok(b.out.R.segs.length >= 7 && b.out.R.segs.every(g => g.F0 && g.F0.re.length), 'the next run is whole'); assert.ok(C.hits > 0, 'and takes them up');
});
