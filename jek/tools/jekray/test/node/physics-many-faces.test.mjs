/* Physics regressions: a Gaussian beam at a part made of several faces (US-305). What of it lands on each face, inside and out,
   and what goes by the part, against rays weighed as the beam's light is: the light out in each direction is the same. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();                                       // first: the page's stand-ins, then the modules in order
const { popScreenPrep, popDiffraction } = await import('../../src/engines/diffraction.js');
const { popRun } = await import('../../src/engines/beam-tree.js');

const W = 2, source = { type: 'source', id: 's', name: 'S', x: -40, y: 0, angle: 0, wavelength: 633, pol: 'p', width: 10 };
const beam = { ...source, gauss: true, w0: W, z0: 40 }, fan = { ...source, gauss: false, rays: 61, raysSet: true, pattern: 'hex' };
async function trace(elements, rays) {
  const B = await openBench({ format: 'jekray', version: 1, light: { rays, envelope: !rays, field: false }, minPower: 0.01, elements });
  B.trace();
  return E.TRACE.lastTrace;
}
// the light out of a bench by its direction, to a fifth of a degree: from the beam's branches, and from the fan
const put = (m, dx, dy, dz, w) => { const k = Math.round(((Math.atan2(dy, dx) * 180 / Math.PI + 360.05) % 360) * 5) / 5 + ' ' + (dz / Math.hypot(dx, dy)).toFixed(1); m.set(k, (m.get(k) || 0) + w); };
let G = null;
async function out(part) {
  const g = new Map(), r = new Map(), T = await trace([beam, part], false), on = new Set(T.beams.map(b => b.parent));
  T.beams.forEach((b, i) => { if (!b.endEl && !on.has(i)) put(g, b.dx, b.dy, b.uz || 0, b.w); });
  if (!G) { G = new Map(); let t = 0; for (const q of (await trace([fan, { type: 'screen', id: 'q', x: 60, y: 0, angle: 180, length: 120 }], true)).screens.q) if (!q.chief) { const v = Math.exp(-2 * (q.y * q.y + (q.z || 0) ** 2) / (W * W)) * q.w; G.set(q.id, v); t += v; } G.all = t; }
  for (const q of (await trace([fan, part], true)).rays) {
    const n = q.pts.length, dx = q.pts[n - 2] - q.pts[n - 4], dy = q.pts[n - 1] - q.pts[n - 3], dz = q.zs ? q.zs[n / 2 - 1] - q.zs[n / 2 - 2] : 0;
    if (Math.hypot(dx, dy, dz) > 900) put(r, dx, dy, dz, G.get(q.rid) * q.w / G.all);
  }
  return [g, r];
}
const glass = { type: 'prism', id: 'p', name: 'P', x: 0, material: { glass: 'N-BK7' } }, prism = { ...glass, shape: 'equilateral', size: 20 };
// (within 0.03: the fan's rays are a sixth of a millimetre apart)
async function same(what, part, angles, heights, tol = 0.03) {
  for (const angle of angles) for (const y of heights) {
    const [g, r] = await out({ ...part, angle, y });
    for (const k of new Set([...g.keys(), ...r.keys()])) assert.ok(Math.abs((g.get(k) || 0) - (r.get(k) || 0)) < tol, `${what} turned ${angle}, ${y} mm off, light out at ${k}: ${g.get(k) || 0}, rays ${r.get(k) || 0}`);
  }
}
test('a wide beam meets a prism as rays do, at every angle and height', async () => {
  // (the visit's bench: 98.7% of it went straight on at 71 degrees, where rays send none)
  const [g] = await out({ ...prism, angle: 71, y: 0 });
  assert.ok(!(g.get('0 0.0') > 0.001), 'straight on through the glass: ' + g.get('0 0.0'));
  // (heights a hair off a corner, on which the fan's middle ray would be counted for one side alone)
  await same('an equilateral prism', prism, [0, 60, 71, 75, 105], [0.2, 2.3, -3.1, 6.1, 9.1]);
});
test('so does it a cube, a window, prisms of every shape, a crystal and a corner cube', async () => {
  await same('a right-angle prism', { ...glass, shape: 'right', size: 20 }, [0, 20, 80, 200], [0.2, 9.1]);
  await same('a window', { ...glass, shape: 'window', size: 20, thickness: 5 }, [30, 60, 85], [0.2, 2.3, 9.1]);
  await same('a pentaprism', { ...glass, shape: 'penta', size: 12 }, [0, 10, 120], [0.2, 4.1]);
  await same('a Dove prism', { ...glass, shape: 'dove', size: 8 }, [5, 90], [0.2, 4.1]);
  await same('a notched block', { ...glass, shape: 'polygon', verts: [[-10, -10], [10, -10], [10, 10], [0, 0], [-10, 10]] }, [0, 90, 200], [0.2, 3.1]);
  await same('a cube', { type: 'cube', id: 'p', name: 'P', x: 0, size: 12, reflect: 50, material: { glass: 'N-BK7' } }, [0, 20, 60], [0.2, 5.1, 8.1]);
  await same('a corner cube', { type: 'mirror', id: 'p', name: 'P', x: 0, retro: true, length: 20 }, [190, 210], [5.1, 9.1]);
});
test('and one tipped or rolled out of the plane', async () => {
  await same('a tipped prism', { ...prism, tip: 20 }, [30, 71], [0.2, 4.1]);
  await same('a rolled prism', { ...prism, roll: 30 }, [0, 71], [0.2, 4.1]);
});
test('the diffracted field carries each face\'s share as the beams do', async () => {
  const at = (a, o) => ({ type: 'screen', id: 'sc', x: 80 * Math.cos(a * Math.PI / 180), y: 80 * Math.sin(a * Math.PI / 180), angle: a + 180, length: 60, ...o });
  const read = async (part, a) => {
    const B = await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, minPower: 0.01, elements: [beam, part, at(a)] });
    B.trace();
    const el = E.ST.project.elements.find(e => e.id === 'sc'), job = popScreenPrep(el), T = E.TRACE.lastTrace;
    return [popDiffraction(el, popRun(T.beams, job.srcs, { keep: job.keep })).power, T.beams.filter(b => b.endEl === 'sc').reduce((s, b) => s + b.w, 0)];
  };
  const cube = { type: 'cube', id: 'p', name: 'P', x: 0, y: 6, size: 12, reflect: 50, material: { glass: 'N-BK7' } };
  for (const [part, a] of [[{ ...prism, angle: 71, y: 2.3 }, 44.6], [{ ...prism, angle: 71, y: 2.3 }, 321.6], [{ ...prism, angle: 71, y: 0.2 }, 321.6], [cube, 0], [cube, 90]]) {
    const [f, g] = await read(part, a);
    assert.ok(Math.abs(f - g) < 0.02, `${part.type} at ${part.y} mm, light out at ${a}: ${f} in the field, ${g} in the beams`);
  }
});
