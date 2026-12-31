/* The field along the bench is drawn in slices, each against its own brightest point. A stray reflection brought to a
   focus in a wide beam is far brighter than the beam there, with a thousandth of its light: drawn against that, the
   whole beam went dark at that place. A slice is drawn against the light that carries it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();
// (the picture itself is not looked at here, only what it is made from)
globalThis.ImageData ||= class { constructor(w, h) { this.data = new Uint8ClampedArray(4 * w * h); this.width = w; this.height = h; } };
const { popGroupCut, popGroups, popRun, popSources, POP_ROWS } = await import('../../src/engines/beam-tree.js');
const { popSlices } = await import('../../src/engines/volume.js');

/* a plano-convex lens of bare glass, or coated to reflect R% at each face: the light reflected twice inside it leaves with
   the beam, and comes to a focus some 14 mm on, where the beam is still a millimetre wide */
async function drawn(coat) {
  await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, minPower: 1e-6, ghosts: true, maxBounces: 6, elements: [
    { type: 'source', id: 'S', name: 'S', x: -30, y: 0, angle: 0, wavelength: 633, gauss: true, w0: 1, width: 2, rays: 3, power: 1, pol: 'p' },
    { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 25, surfaces: [{ R: null, coat }, { R: -50, coat }], gaps: [3], materials: [{ glass: 'custom', n: 1.5 }] },
    { type: 'screen', id: 'T', name: 'T', x: 41.5, y: 0, angle: 180, length: 25, absorb: true }] });
  E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
  const G = popGroups(popRun(E.TRACE.lastTrace.beams, popSources()).segs).filter(g => g.lead.b.endEl === 'T');
  return G.reduce((a, g) => (g.members.length > a.members.length ? g : a));
}
/* how bright the picture is y off the axis, t along it, of the slice's full scale */
function at(item, t, y) {
  const D = item.lead.draw, c = D.ts.reduce((b, v, i) => (Math.abs(v - t) < Math.abs(D.ts[b] - t) ? i : b), 0), Y = D.Ys[c], Yi = D.Yi[c];
  const ua = y <= Yi ? 0.5 * y / Yi : 0.5 + 0.5 * (y - Yi) / (Y - Yi), row = Math.min(POP_ROWS - 1, Math.floor((ua + 1) / 2 * POP_ROWS));
  return D.lin[c * POP_ROWS + row];
}

test('a wide beam stays as bright where a stray reflection of it comes to a focus', async () => {
  const g = await drawn({ mode: 'custom', R: 4 });
  assert.ok(g.members.length > 1, 'the beam and its reflection drawn as one');
  const len = g.lead.b.len, brightest = t => { const C = popGroupCut(g, t); return Math.max(...C.I) / C.top; };
  let t0 = 0; for (let t = 1; t < len - 1; t += 0.05) if (brightest(t) > brightest(t0)) t0 = t;
  assert.ok(brightest(t0) > 5, 'the stray focus is far the brightest at ' + t0 + ': ' + brightest(t0));
  popSlices([g]);
  const ts = g.lead.draw.ts;
  for (const t of ts.filter(t => Math.abs(t - t0) < 5)) { const w = g.lead.leg.cutC(t).w, v = at(g, t, 0.5 * w); assert.ok(Math.abs(v - Math.exp(-0.5)) < 0.05, `at ${t} mm, half a beam radius off the axis: ${v}, not ${Math.exp(-0.5)}`); }
  assert.ok(Math.max(...g.lead.draw.lin) <= 1);
});
test('a reflection that carries real power sets the brightness of the slice as it did', async () => {
  const g = await drawn({ mode: 'custom', R: 50 }), C = popGroupCut(g, 14);
  assert.ok(g.members.length > 1);
  assert.equal(C.top, Math.max(...C.I));
});
test('light the tracer gives a real share, most of it lost past a small lens\u2019s rim, counts by what is left of it', async () => {
  // (a beam of 5 mm split in two and brought together again, a lens 0.6 mm across in one arm: its reference ray carries that
  // arm's half of the light through, and the field on it is cut to the 0.7% the lens catches)
  const cube = (id, x, y) => ({ type: 'cube', id, name: id, x, y, angle: 0, size: 25.4 }), mirror = (id, x, y, angle) => ({ type: 'mirror', id, name: id, x, y, angle, diameter: 50 });
  await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, elements: [
    { type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 633, gauss: true, w0: 5, width: 15, rays: 9, power: 1, pol: 's' },
    cube('A', 0, 0), mirror('M1', 0, 60, -45), mirror('M2', 60, 0, 135), cube('B', 60, 60),
    { type: 'lens', id: 'T', name: 'T', x: 30, y: 60, angle: 0, diameter: 0.6, surfaces: [{ R: 25 }, { R: null }], gaps: [0.1], materials: [{ glass: 'custom', n: 1.5 }] },
    { type: 'screen', id: 'D', name: 'D', x: 160, y: 60, angle: 180, length: 30, absorb: true }] });
  E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
  const g = popGroups(popRun(E.TRACE.lastTrace.beams, popSources()).segs).find(g => g.members.length > 1 && g.lead.b.endEl === 'D');
  const small = g.members.find(m => m !== g.lead); assert.ok(small.b.w > 0.1, 'a real share by the tracer: ' + small.b.w);
  const on = t => popGroupCut(g, t), bright = t => Math.max(...on(t).I);
  let t0 = 0; for (let t = 0; t < 60; t += 0.5) if (bright(t) > bright(t0)) t0 = t;
  const T = [t0, t0 + 25, t0 + 50].map(on);
  assert.ok(bright(t0) > 10 * bright(t0 + 50), 'its focus, at ' + t0 + ': ' + T.map(C => Math.max(...C.I)));
  assert.ok(Math.abs(T[0].top / T[2].top - 1) < 0.02 && Math.abs(T[1].top / T[2].top - 1) < 0.02, 'drawn against: ' + T.map(C => C.top));
});
