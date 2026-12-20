/* Physics the Instagram reel runs found wrong (the ledger's RB numbers): a polygon prism drawn clockwise, and a Gaussian
   beam through an iris smaller than itself, a ray's line where its power changes, a fibre tip's light drawn by what the
   fibre carries, a part inside another part's glass. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const ST = await import('../../src/state/project.js');
const TRACE = await import('../../src/engines/trace.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');
const { refIndex } = await import('../../src/core/glass.js');

const load = (elements, more) => { loadProject({ format: 'jekray', version: 1, name: 'reel bugs', elements, minPower: 1e-4, ...more }); TRACE.setLastTraceKey(null); TRACE.traceScene(); return TRACE.lastTrace; };
const byId = id => ST.project.elements.find(e => e.id === id);

test('RB-8: a polygon prism refracts the same whichever way round its corners were given', () => {
  const tri = [[-10, -10], [10, -10], [0, 12]];
  const out = verts => { const T = load([{ type: 'source', id: 'S', name: 'S', x: -60, y: -3, angle: 0, wavelength: 633, width: 0, rays: 1, gauss: false, pol: 'p' },
    { type: 'prism', id: 'P', name: 'P', x: 0, y: 0, angle: 0, shape: 'polygon', verts, material: { glass: 'N-BK7' } }]);
    const big = T.rays.filter(r => r.w > 0.5).pop(), p = big.pts, n = p.length;
    return { a: Math.atan2(p[n - 1] - p[n - 3], p[n - 2] - p[n - 4]) * 180 / Math.PI, w: big.w }; };
  const ccw = out(tri), cw = out(tri.slice().reverse());
  assert.ok(ccw.a < -10, `the prism bends the ray towards its base: ${ccw.a.toFixed(2)}°`);
  assert.ok(Math.abs(cw.a - ccw.a) < 1e-6, `clockwise ${cw.a.toFixed(3)}° vs counter-clockwise ${ccw.a.toFixed(3)}°`);
  assert.ok(Math.abs(cw.w - ccw.w) < 1e-9 && ccw.w > 0.85, `and transmits the same: ${cw.w.toFixed(4)} vs ${ccw.w.toFixed(4)}`);
});

test('RB-12: a Gaussian beam through an iris arrives with the share the opening lets by', () => {
  const read = ap => { load([{ type: 'source', id: 'S', name: 'S', x: -80, y: 0, angle: 0, wavelength: 633, width: 4, rays: 41, gauss: true, w0: 1, power: 1 },
    { type: 'stop', id: 'I', name: 'I', x: 0, y: 0, angle: 0, shape: 'round', aperture: ap, outer: 25 },
    { type: 'detector', id: 'D', name: 'D', x: 80, y: 0, angle: 180, length: 20 }]);
    return detectorReading(byId('D')).mw; };
  const share = ap => 1 - Math.exp(-2 * (ap / 2) ** 2);            // of a beam of 1 mm waist radius, through a hole ap wide
  for (const ap of [20, 2, 0.5]) { const mw = read(ap); assert.ok(Math.abs(mw - share(ap)) < 0.02 * share(ap) + 1e-4, `${ap} mm iris: ${mw.toFixed(4)} mW vs ${share(ap).toFixed(4)}`); }
});

test('RB-10: a particle’s scattered power and trap depth follow the laser’s power', async () => {
  const { readFileSync } = await import('node:fs');
  const { scatterCached, scatterNow, particleTrapNow } = await import('../../src/engines/scatter.js');
  const d = JSON.parse(readFileSync(new URL('../../../demos/levitated-nanoparticle.jekray', import.meta.url), 'utf8'));
  loadProject(d);
  const part = ST.project.elements.find(e => e.type === 'particle'), laser = ST.project.elements.find(e => e.type === 'source');
  const read = () => { TRACE.setLastTraceKey(null); TRACE.traceScene(); const S = scatterCached(part) || scatterNow(part), T = S.trapRaw || particleTrapNow(part); return { P: S.Psca, U: T.depth ?? T.U0 ?? T.U }; };
  const a = read(); laser.power *= 2; const b = read();
  assert.ok(a.P > 0 && Math.abs(b.P / a.P - 2) < 1e-6, `twice the light scatters twice as much: ${a.P} then ${b.P}`);
  if (a.U) assert.ok(Math.abs(b.U / a.U - 2) < 1e-3, `and the trap is twice as deep: ${a.U} then ${b.U}`);
});

test('RB-20: a ray is kept as a new line where a part changes its power, each line with the power it had', () => {
  const T = load([{ type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 635, width: 0, rays: 1, gauss: false, pol: 's' },
    { type: 'polariser', id: 'P', name: 'P', x: 0, y: 0, angle: 0, axis: 45 },
    { type: 'mirror', id: 'M', name: 'M', x: 40, y: 0, angle: 180, length: 20 }]);
  const leg = (x0, x1) => T.rays.filter(r => Math.abs(r.pts[0] - x0) < 1e-6 && Math.abs(r.pts[2] - x1) < 1e-6);
  const inn = leg(-60, 0), out = leg(0, 40);
  assert.equal(inn.length, 1, 'the way in, to the polariser, is its own line');
  assert.ok(Math.abs(inn[0].w - 1) < 1e-9, `at the power it left the laser with: ${inn[0].w}`);
  assert.ok(out.length === 1 && Math.abs(out[0].w - 0.5) < 1e-6, `the leg out to the mirror at the half the polariser passes: ${out.map(r => r.w)}`);
  // (back through the polariser, along its axis now, nothing more is lost: the same line goes on past it)
  const p = out[0].pts;
  assert.ok(p[p.length - 2] < -60, `and it comes back along the way in, the same half: ends at x ${p[p.length - 2]}`);
});

test('RB-22: a fibre tip’s light is drawn by the power its fibre carries, not its laser’s whole launch', () => {
  const bench = angle => load([
    { type: 'source', id: 's', name: 'Laser', x: -60, y: 0, angle, wavelength: 635, gauss: true, w0: 1.8, power: 1, rays: 31 },
    { type: 'lens', id: 'l', name: 'L', x: -20, y: 0, angle: 0, f: 20, diameter: 12 },
    { type: 'fibre', id: 'f', name: 'In', x: 0, y: 0, angle: 180, na: 0.12, core: 4.4 },
    { type: 'fibre', id: 'o', name: 'Out', x: 0, y: 40, angle: 0, coll: 10, emitRays: 9 },
    { type: 'detector', id: 'd', name: 'Det', x: 80, y: 40, angle: 180, length: 20, material: 'custom', resp: 1 }], { fibres: [{ a: ['f', 0], b: ['o', 0] }] });
  const T = bench(0), tips = Object.keys(T.srcMw).filter(k => k !== 's'), mw = detectorReading(byId('d')).mw;
  assert.ok(tips.length > 0 && mw > 0 && mw < 0.5, `the fibre carries a part of the laser’s 1 mW: ${mw} mW`);
  const sum = tips.reduce((a, k) => a + T.srcMw[k], 0);
  assert.equal(T.srcMw.s, 1, 'the laser is the bench’s brightest');
  assert.ok(Math.abs(sum - mw) < 0.05 * mw, `the tip’s sources are as strong as the light that arrives from them: ${sum} against ${mw} mW`);
  const T2 = bench(10);
  assert.equal(Object.keys(T2.srcMw).filter(k => k !== 's').length, 0, 'and a fibre that takes nothing in sends nothing out');
});

test('RB-24: a lens inside another part’s glass meets that glass as its surroundings', () => {
  // a ball in a tank of water, as two parts, against the same glass in sequence as one lens
  const width = (n, seq, w) => {
    const ball = { type: 'lens', id: 'b', name: 'Ball', x: 0, y: 0, angle: 0, diameter: 24, surfaces: [{ R: 12 }, { R: -12 }], gaps: [24], materials: [{ glass: 'custom', n }] };
    const tank = { type: 'prism', id: 't', name: 'Tank', x: 0, y: 0, angle: 0, shape: 'window', material: { glass: 'Water' }, size: 70, thickness: 84 };
    const one = { type: 'lens', id: 'b', name: 'One', x: 0, y: 0, angle: 0, diameter: 24, surfaces: [{ R: null }, { R: 12 }, { R: -12 }, { R: null }], gaps: [30, 24, 30], materials: [{ glass: 'Water' }, { glass: 'custom', n }, { glass: 'Water' }] };
    const T = load([{ type: 'source', id: 's', name: 'S', x: -80, y: 0, angle: 0, wavelength: 532, width: w, rays: 21 },
      ...(seq === 'none' ? [tank] : seq ? [one] : [tank, ball]), { type: 'screen', id: 'sc', name: 'Sc', x: 159, y: 0, angle: 180, length: 4000 }]);
    const ys = (T.screens.sc || []).filter(h => h.w > 0.2).map(h => h.y);
    return Math.max(...ys) - Math.min(...ys);
  };
  for (const n of [1.0, 1.2, 1.5]) {
    const two = width(n, false, 4), one = width(n, true, 4);
    assert.ok(Math.abs(two - one) < 1e-6 * one && Math.abs(two - 4) > 1, `n ${n}: the beam 159 mm on is ${two.toFixed(3)} mm wide, as the one lens gives (${one.toFixed(3)})`);
  }
  // a ball of the water's own index is not there at all
  const water = refIndex({ glass: 'Water' }, 532), same = width(water, false, 16), none = width(water, 'none', 16);
  assert.ok(Math.abs(none - 16) < 1e-6, 'the tank alone leaves the beam 16 mm');
  assert.ok(Math.abs(same - 16) < 1e-6, `a ball of the water’s own index (${water.toFixed(4)}) bends nothing: ${same.toFixed(4)} mm`);
  // an air bubble spreads the light; the same ball in air would focus it
  assert.ok(width(1.0, false, 4) > 40, 'a bubble of air in the water spreads the beam');
});

test('a worker is told the mods’ count has moved on even when no pack is in use', async () => {
  // (a bench's mod parts are kept under that count, in use or not: a worker left at 0 made a field no key of the page's
  // matched, and after five of those the page took every field back from it: the stress run's mod-vortex case)
  const { modDelta } = await import('../../src/engines/mods.js');
  const { MODS } = await import('../../src/core/modulators.js');
  const packs0 = MODS.packs, rev0 = MODS.rev, w = {};
  try {
    MODS.packs = new Map(); MODS.rev = 0;
    assert.equal(modDelta(w), undefined, 'nothing to tell at the start');
    MODS.rev = 1;
    const d = modDelta(w);
    assert.ok(d && d.rev === 1 && d.packs.length === 0, 'the count is sent with no pack');
    assert.equal(modDelta(w), undefined, 'and once only');
    MODS.rev = 2;
    assert.equal(modDelta(w).rev, 2, 'again when it moves');
  } finally { MODS.packs = packs0; MODS.rev = rev0; }
});
