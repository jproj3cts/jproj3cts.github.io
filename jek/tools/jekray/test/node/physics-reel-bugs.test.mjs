/* Physics the Instagram reel runs found wrong (the ledger's RB numbers): a polygon prism drawn clockwise, and a Gaussian
   beam through an iris smaller than itself. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../src/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const ST = await import('../../src/state/project.js');
const TRACE = await import('../../src/engines/trace.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');

const load = elements => { loadProject({ format: 'jekray', version: 1, name: 'reel bugs', elements, minPower: 1e-4 }); TRACE.setLastTraceKey(null); TRACE.traceScene(); return TRACE.lastTrace; };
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
