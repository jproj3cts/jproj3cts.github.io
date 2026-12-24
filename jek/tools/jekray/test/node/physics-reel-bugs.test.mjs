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

test('RB-24: a lens partly inside another part’s glass, or tipped in it, meets the glass where it is', () => {
  // a ball half out of the back of a tank (water round its front half, air round the back, the tank's face through it no
  // face at all) against the same in sequence as one lens; a tipped ball (a sphere: tipping it changes nothing) in the tank
  const width = els => {
    const T = load([{ type: 'source', id: 's', name: 'S', x: -80, y: 0, angle: 0, wavelength: 532, width: 4, rays: 21 }, ...els,
      { type: 'screen', id: 'sc', name: 'Sc', x: 159, y: 0, angle: 180, length: 4000 }]);
    const ys = (T.screens.sc || []).filter(h => h.w > 0.2).map(h => h.y);
    return Math.max(...ys) - Math.min(...ys);
  };
  const tank = { type: 'prism', id: 't', name: 'Tank', x: 0, y: 0, angle: 0, shape: 'window', material: { glass: 'Water' }, size: 70, thickness: 84 };
  const ball = (n, x, more) => ({ type: 'lens', id: 'b', name: 'Ball', x, y: 0, angle: 0, diameter: 24, surfaces: [{ R: 12 }, { R: -12 }], gaps: [24], materials: [{ glass: 'custom', n }], ...more });
  for (const n of [1.0, 1.2, 1.5]) {
    const half = width([tank, ball(n, 42)]);
    const one = width([{ type: 'lens', id: 'b', name: 'One', x: 6, y: 0, angle: 0, diameter: 24, surfaces: [{ R: null }, { R: 12 }, { R: -12 }], gaps: [72, 24], materials: [{ glass: 'Water' }, { glass: 'custom', n }] }]);
    assert.ok(Math.abs(half - one) < 1e-6 * one, `n ${n}, half out: ${half.toFixed(4)} mm, as the one lens gives ${one.toFixed(4)}`);
    const tipped = width([tank, ball(n, 0, { tip: 10 })]), level = width([tank, ball(n, 0)]);
    assert.ok(Math.abs(tipped - level) < 1e-6 * level, `n ${n}, tipped 10°: ${tipped.toFixed(4)} mm, as level ${level.toFixed(4)}`);
  }
  // two lenses in contact (a doublet as two parts, their faces on one plane) bend the light at that plane once, as one lens does
  const A = { type: 'lens', id: 'a', name: 'A', x: -2.5, y: 0, angle: 0, diameter: 20, surfaces: [{ R: 20 }, { R: null }], gaps: [5], materials: [{ glass: 'custom', n: 1.5 }] };
  const B = { type: 'lens', id: 'c', name: 'B', x: 2, y: 0, angle: 0, diameter: 20, surfaces: [{ R: null }, { R: -30 }], gaps: [4], materials: [{ glass: 'custom', n: 1.7 }] };
  const AB = { type: 'lens', id: 'a', name: 'AB', x: -0.5, y: 0, angle: 0, diameter: 20, surfaces: [{ R: 20 }, { R: null }, { R: -30 }], gaps: [5, 4], materials: [{ glass: 'custom', n: 1.5 }, { glass: 'custom', n: 1.7 }] };
  const two = width([A, B]), one = width([AB]);
  assert.ok(Math.abs(two - one) < 1e-6 * one, `in contact: ${two.toFixed(4)} mm, as the cemented lens gives ${one.toFixed(4)}`);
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

test('RB-27: a lock-in on its own oscillator reads the light it nods, whatever order the parts are in', async () => {
  // its SINE OUT turns a steering mirror, the beam crosses a knife edge onto a photodiode, and the photodiode goes through
  // a BNC tee to a scope and back into the lock-in: listed with the scope or the tee first, the tee was taken for part of a
  // loop and the lock-in read nothing
  const ELEC = await import('../../src/engines/elec.js');
  const { portsOf } = await import('../../src/engines/fibre.js');
  const wired = (a, i, b, j) => ({ id: 'w' + a + i + b + j, a: [a, i], b: [b, j], wire: true, path: [] });
  const optics = [
    { type: 'source', id: 'S', name: 'Laser', x: -100, y: 0, angle: 0, wavelength: 633, width: 0.5, rays: 5, gauss: true, w0: 0.5, power: 1 },
    { type: 'mirror', id: 'M', name: 'Steer', x: 0, y: 0, angle: 135, steer: true, length: 10, steerK: 0.05 },
    { type: 'stop', id: 'K', name: 'Knife', x: 0, y: 60, angle: 90, shape: 'knife', offset: 0 },
    { type: 'detector', id: 'D', name: 'Photodetector', x: 0, y: 100, angle: 270, length: 10 },
  ];
  const L = { type: 'elec', kind: 'lockin', id: 'L', name: 'Lock-in', x: 300, y: 0, angle: 0, tau: 1, refsrc: 'int', fint: 2, samp: 1 };
  const T = { type: 'elec', kind: 'node', id: 'T', name: 'BNC tee', x: 200, y: 100, angle: 0 };
  const O = { type: 'elec', kind: 'scope', id: 'O', name: 'Oscilloscope', x: 300, y: 300, angle: 0 };
  const read = order => {
    loadProject({ format: 'jekray', version: 1, name: 'RB-27', elements: [...optics, ...order], fibres: [] });
    const mb = portsOf(byId('M')).length - 2, dout = portsOf(byId('D')).length - 1;
    ST.project.fibres = [wired('L', 5, 'M', mb), wired('D', dout, 'T', 0), wired('T', 0, 'O', 0), wired('T', 0, 'L', 0)];
    TRACE.setLastTraceKey(null); TRACE.traceScene();
    const R = ELEC.solve();
    return { X: R.lock.get('L').X, loop: [...R.warn.values()].flat().some(w => /loop/.test(w)) };
  };
  const first = read([L, T, O]);
  assert.ok(Math.abs(first.X) > 0.1 && !first.loop, `the lock-in listed first reads the nod: X ${first.X}`);
  for (const order of [[O, T, L], [T, L, O], [O, L, T], [T, O, L]]) {
    const r = read(order), name = order.map(e => e.id).join('');
    assert.ok(!r.loop, name + ': no loop is reported');
    assert.ok(Math.abs(r.X - first.X) < 1e-12 * Math.abs(first.X), `${name}: X ${r.X} as ${first.X}`);
  }
});

test('RB-28: a knife edge rolled about the beam cuts a beam above or below it, as its model stands', () => {
  // a Gaussian beam tipped a little up or down onto a knife edge 100 mm on: at roll 0 the edge stands up out of the plane
  // and cuts half the beam whatever its height; rolled 90° it lies level, and rolled 45° it slants, and the share past it
  // is the Gaussian's beyond the edge's line: 1/2 erfc(√2 d / w), d the beam's centre from the edge
  const erfc = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x); return x >= 0 ? y : 2 - y; };
  const w0 = 0.5, lam = 633e-6, zR = Math.PI * w0 * w0 / lam, w = w0 * Math.sqrt(1 + (100 / zR) ** 2);
  const read = (roll, tip) => { load([{ type: 'source', id: 'S', name: 'S', x: -100, y: 0, angle: 0, tip, wavelength: 633, width: 2, rays: 41, gauss: true, w0, power: 1 },
    { type: 'stop', id: 'K', name: 'K', x: 0, y: 0, angle: 0, shape: 'knife', offset: 0, side: 1, outer: 25, roll },
    { type: 'detector', id: 'D', name: 'D', x: 100, y: 0, angle: 180, length: 20 }]);
    return detectorReading(byId('D')).mw; };
  for (const roll of [0, 45, 90]) for (const tip of [-0.5, 0, 0.5]) {
    // the beam's centre at the edge: 100 tan(tip) up; across the rolled edge's line, that times sin(roll); the edge
    // covers its +u side, which rolled up (right-handed about the beam) is above it
    const hgt = 100 * Math.tan(tip * Math.PI / 180), d = -hgt * Math.sin(roll * Math.PI / 180), want = 0.5 * erfc(-Math.SQRT2 * d / w);
    const got = read(roll, tip);
    assert.ok(Math.abs(got - want) < 2e-3, `roll ${roll}°, tip ${tip}°: ${got.toFixed(4)} mW past the edge, the Gaussian's ${want.toFixed(4)}`);
  }
});

const SRC = o => ({ type: 'source', id: 's', name: 'S', x: -80, y: 0, angle: 0, wavelength: 633, power: 5, width: 4, divergence: 0, rays: 7, ...o });
const SC = o => ({ type: 'screen', id: 'sc', name: 'Sc', x: 80, y: 0, angle: 180, length: 60, ...o });
const onScreen = (els, o) => { const T = load([SRC(o), ...els, SC()]); return (T.screens.sc || []).reduce((a, h) => a + h.w, 0) * 5 / 7; };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} against ${b}`);
const pane = (x, glass, thickness, more) => ({ type: 'prism', name: glass, x, y: 0, angle: 0, shape: 'window', size: 40, thickness, material: { glass }, ...more });

test('RB-53: two parts face to face meet as one face between their glasses, as a cemented lens does', () => {
  const nW = refIndex({ glass: 'Water' }, 633), nG = refIndex({ glass: 'N-BK7' }, 633), T = (a, b) => 1 - ((a - b) / (a + b)) ** 2;
  const joined = T(1, nW) * T(nW, nG) * T(nG, 1), apart = T(1, nW) ** 2 * T(nG, 1) ** 2;
  // (the glass absorbs a little: a part in a thousand)
  const share = els => onScreen(els) / 5;
  const a20 = 20 * Math.PI / 180, c = Math.cos(a20), s = Math.sin(a20);
  near(share([pane(0, 'Water', 40), pane(21.5, 'N-BK7', 3)]), joined, 1.5e-3, 'the wall behind the water');
  near(share([pane(0, 'Water', 40), pane(-21.5, 'N-BK7', 3)]), joined, 1.5e-3, 'before it');
  near(share([pane(0, 'Water', 40), pane(21.5, 'N-BK7', 3, { angle: 180 })]), joined, 1.5e-3, 'the wall turned round');
  const turned = share([pane(0, 'Water', 40, { angle: 20 }), pane(21.5 * c, 'N-BK7', 3, { angle: 20, y: 21.5 * s })]);
  const tipped = share([pane(0, 'Water', 40, { tip: 20 }), pane(21.5 * c, 'N-BK7', 3, { tip: 20, z: 75 + 21.5 * s })]);
  near(tipped, turned, 1e-5, 'the pair tipped 20 degrees, as the pair turned 20 degrees'); assert.ok(tipped > apart + 0.04, 'and still one face');
  near(share([pane(0, 'Water', 40), pane(21.51, 'N-BK7', 3)]), apart, 1.5e-3, 'a hundredth of a millimetre of air between them: two faces');
  // two lenses on a curved face, against the one cemented lens; and lenses that touch at their middles alone keep the air
  const L = (x, R, gaps, n) => ({ type: 'lens', name: 'L' + x, x, y: 0, angle: 0, diameter: 20, surfaces: R.map(r => ({ R: r })), gaps, materials: n.map(k => ({ glass: 'custom', n: k })) });
  near(share([L(-2.5, [20, -20], [5], [1.5]), L(2, [-20, -60], [4], [1.7])]), share([L(-0.5, [20, -20, -60], [5, 4], [1.5, 1.7])]), 1e-9, 'a doublet as two parts, and as one');
  const touch = share([L(-2.5, [60, -60], [5], [1.5]), L(2.5, [60, -60], [5], [1.5])]), airy = share([L(-2.5, [60, -60], [5], [1.5]), L(2.501, [60, -60], [5], [1.5])]);
  near(touch, airy, 1e-4, 'two convex lenses touching at a point');
  // a Gaussian beam too
  const G = load([SRC({ gauss: true, w0: 1 }), pane(0, 'Water', 40), pane(21.5, 'N-BK7', 3), { type: 'detector', id: 'd', name: 'D', x: 80, y: 0, angle: 180, length: 30, absorb: true }], { minPower: 1e-6 });
  assert.ok(G.beams.length < 40, 'no runaway: ' + G.beams.length);
  near(detectorReading(byId('d')).mw / 5, joined, 2e-3, 'a Gaussian beam');
});

test('RB-54: any number of filters in one plane each act once', () => {
  const nd = x => ({ type: 'filter', name: 'ND' + x, x, y: 0, angle: 0, length: 60, ftype: 'nd', od: 0.1 });
  for (const gauss of [false, true]) for (const k of [1, 2, 3, 5]) {
    const T = load([SRC({ gauss, w0: 1 }), ...Array.from({ length: k }, () => nd(0)), { type: 'detector', id: 'd', name: 'D', x: 80, y: 0, angle: 180, length: 30, absorb: true }]);
    assert.ok(T.beams.length < 60, k + ' in one plane: ' + T.beams.length + ' beams');
    const one = detectorReading(byId('d')).mw;
    load([SRC({ gauss, w0: 1 }), ...Array.from({ length: k }, (_, i) => nd(i)), { type: 'detector', id: 'd', name: 'D', x: 80, y: 0, angle: 180, length: 30, absorb: true }]);
    const far = detectorReading(byId('d')).mw;
    assert.ok(one > 0); near(one / far, 1, 1e-6, k + ' in one plane, as 1 mm apart');
  }
});

test('RB-47: a glass with no index at a wavelength is opaque there, and its readout says so', async () => {
  const { outOfRange } = await import('../../src/core/glass.js');
  assert.ok(Number.isNaN(refIndex({ glass: 'N-BK7' }, 10000)), 'N-BK7 past its resonance');
  const lens = { type: 'lens', id: 'l', name: 'Lens', x: 0, y: 0, angle: 0, diameter: 25, surfaces: [{ R: 50 }, { R: -50 }], gaps: [4], materials: [{ glass: 'N-BK7' }] };
  const T = load([SRC({ wavelength: 10000 }), lens, SC()]);
  assert.ok(!(T.screens.sc || []).length, 'nothing gets through');
  assert.ok(T.rays.every(r => isFinite(r.w) && r.pts.every(isFinite)), 'no ray of no number');
  assert.ok(T.blocked.l > 0, 'the light is counted as stopped by the lens');
  assert.deepEqual(outOfRange({ glass: 'Fused silica' }, 10000), [210, 3710], 'the built-in formulas have their ranges too');
  assert.equal(outOfRange({ glass: 'Germanium' }, 10000), null);
});

test('RB-51: a part may stand far above the table', () => {
  load([{ type: 'mirror', id: 'm', name: 'M', x: 0, y: 0, z: 3000 }]);
  assert.equal(byId('m').z, 3000);
  TRACE.setZ(byId('m'), 12000); assert.equal(byId('m').z, 12000);
});

test('RB-75: no example has two parts of one name', async () => {
  const fs = await import('node:fs'), dir = new URL('../../../demos/', import.meta.url);
  for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.jekray'))) {
    const names = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')).elements.map(e => e.name).filter(Boolean);
    assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), [], f);
  }
});

test('RB-76: a beam tipped out of the bench plane meets a round part as one turned in it does', async () => {
  const { cavEventABCD } = await import('../../src/engines/cavity.js'), { faceArrivals, fibreCoupling } = await import('../../src/engines/fibre-face.js');
  const laser = o => SRC({ id: 's', x: -100, gauss: true, w0: 1.5, width: 3, rays: 1, pol: 's', ...o });
  // a concave mirror met at 20 degrees: it focuses at R cos/2 in the plane of incidence and at R / (2 cos) across it
  const c20 = Math.cos(20 * Math.PI / 180);
  for (const [o, f] of [[{ angle: 200 }, 100 * c20], [{ angle: 180, tip: 20 }, 100 / c20], [{ angle: 180, tip: -20 }, 100 / c20]]) {
    const T = load([laser(), { type: 'mirror', id: 'm', name: 'M', x: 0, y: 0, length: 25, R: -200, ...o }]);
    const b = T.beams.find(q => q.ev && q.ev.mode === 'R');
    near(1 / Math.abs(b.ev.C), f, 1e-3, 'the focal length in the bench plane, ' + JSON.stringify(o));
  }
  // the reported launch: into a single-mode fibre, one beam arriving, its coupling falling alike for a tip and a turn, and its two
  // focuses changing places
  const at = o => {
    load([laser(o), { type: 'lens', name: 'A', x: 0, y: 0, angle: 0, diameter: 7.2, surfaces: [{ R: null }, { R: -5.665 }], gaps: [2.5], materials: [{ glass: 'N-BK7' }] },
      { type: 'fibre', id: 'f', name: 'F', x: 12.25, y: 0, angle: 180, core: 4.3, na: 0.11 }]);
    const A = faceArrivals(byId('f')); assert.equal(A.length, 1, 'one beam arrives'); return { e: fibreCoupling(byId('f')).eff, x: A[0].qx[0], y: A[0].qy[0] };
  };
  const straight = at({}); assert.ok(straight.e > 0.7, 'coupled: ' + straight.e);
  for (const d of [0.004, 0.0065, 0.008, 0.011, 0.02]) {
    const tip = at({ tip: d }), turn = at({ angle: d });
    near(tip.e, turn.e, 2e-4, d + ' degrees, the coupling'); assert.ok(turn.e < straight.e);
    near(tip.x, turn.y, 1e-5, d + ' degrees, the focus across the way it leans'); near(tip.y, turn.x, 1e-5, d + ' degrees, the focus the way it leans');
  }
  // any way a face stands, its matrix in the plane is what rays through the real surface give
  const poses = [{ angle: 15, tip: 20, roll: 30 }, { angle: -12, tip: -18, roll: -70 }, { angle: 0, tip: 25, roll: 0 }];
  for (const o of poses) for (const part of [{ surfaces: [{ R: 60, k: -0.5 }, { R: -70 }] }, { cyl: 'plane', surfaces: [{ R: 60 }, { R: null }] }]) {
    const T = load([laser({ y: 1.5, w0: 0.3, tip: 0.6 }), { type: 'lens', name: 'L', x: 0, y: 0, z: 77, diameter: 25, gaps: [5], materials: [{ glass: 'N-SF11' }], ...part, ...o }]);
    const evs = T.beams.filter(b => b.ev && b.ev.surf && b.ev.mode === 'T').map(b => b.ev); assert.ok(evs.length >= 2);
    for (const ev of evs) {
      // (where the face mixes the beam's axes, along the one in the plane as it leaves: C A^-1, and the light it came with by (A A^T)^-1)
      const m = cavEventABCD(ev, 633e-6), [[a, b], [c, d]] = m.m4 ? m.m4.A : [[m.x[0], 0], [0, m.y[0]]], [[e, f]] = m.m4 ? m.m4.C : [[m.x[2], 0]], det = a * d - b * c;
      const A = Math.abs(det) / Math.hypot(d, c), CA = (e * d - f * c) / det / ev.n2;
      near(ev.A, A, 1e-6, 'A'); near(ev.C / ev.A, CA, 1e-6, 'C');
    }
  }
});
