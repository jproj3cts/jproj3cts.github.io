/* The field along the bench is drawn in slices, each against its own brightest point. A stray reflection brought to a
   focus in a wide beam is far brighter than the beam there, with a thousandth of its light: drawn against that, the
   whole beam went dark at that place. A slice is drawn against the light that carries it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
test('a reflection the tracer gives a real share, most of it lost past the lens\u2019s rim, counts by what is left of it', async () => {
  // (the levitated trap's first lens, its beam returned along itself: 8% by the axis's figure, 0.13% of the power)
  const d = JSON.parse(readFileSync(new URL('../../../demos/levitated-trap.jekray', import.meta.url), 'utf8'));
  d.elements = d.elements.filter(e => e.type !== 'particle');
  for (const e of d.elements) if (e.sweeps && e.sweeps.y) { e.y = 0.03; delete e.sweeps; }
  d.elements.push({ type: 'screen', id: 'blk', name: 'Blk', x: -30, y: 0, angle: 180, length: 10, absorb: true });
  await openBench(d); E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
  const g = popGroups(popRun(E.TRACE.lastTrace.beams, popSources()).segs).find(g => g.members.length > 1 && g.lead.b.dx < 0 && Math.abs(g.lead.b.x0 + 2.97) < 0.05), T = [2, 2.88, 4].map(t => popGroupCut(g, t));
  assert.ok(Math.max(...T[1].I) > 10 * Math.max(...T[0].I), 'the stray focus: ' + T.map(C => Math.max(...C.I)));
  assert.ok(Math.abs(T[1].top / T[0].top - 1) < 0.02 && Math.abs(T[1].top / T[2].top - 1) < 0.02, 'drawn against: ' + T.map(C => C.top));
});
