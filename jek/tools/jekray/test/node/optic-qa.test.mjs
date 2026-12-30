/* What the Optics designer's QA campaign found (test/usersim/OPTIC-BUGS.md): each fault as it was met, checked against the closed form. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const E = await import('../../src/engines/lens-engine.js'), D = await import('../../src/engines/lens-design.js'), A = await import('../../src/core/assembly.js');
const LA = await import('../../src/engines/lens-analysis.js');
const EL = await import('../../src/state/elements.js'), ST = await import('../../src/state/project.js');
const rad = Math.PI / 180;
const load = (els, cond, ref) => {
  EL.loadProject({ format: 'jekray', version: 1, elements: els.map(e => ({ ...e, group: 'g' })), assemblies: [{ id: 'g', name: 'g', ref: ref || els[0].id, rev: false, cond: A.normCond(cond), design: A.normDesign({ solves: { 't:image': { kind: 'focus' } } }) }] });
  return ST.project.assemblies[0];
};
const look = asm => { const P = D.designPrescription(asm); return { P, F: D.designFigures(asm, P) }; };
const star = (epd, deg = [0]) => ({ aperture: { kind: 'epd', v: epd }, fields: deg.map(d => ({ deg: d })), waves: [{ nm: 550 }] });

test('OD-4: a 170° fisheye (Laikin p. 114): the ray through the stop’s centre is found at every field to 85°, where an independent program has it', () => {
  const k = 25.4, R = [6.0515, 1.2087, -9.4697, 1.0053, 1.6634, -1.6712, 1.1206, 1.3895, 0.5522, -0.8844, -0.8804, -2.1545, null, 1.0354, -0.8443, -0.7386, -1.5285];
  const t = [0.1796, 0.9182, 0.1939, 0.6402, 0.4518, 0.1825, 2.5272, 0.25, 0.6047, 0.0196, 0.08, 0.12, 0.12, 0.483, 0.0546, 0.1076], g = ['N-BK7', 0, 'N-SK5', 0, 'SF1', 'N-LAK9', 0, 'N-LAK9', 'N-PSK3', 0, 'SF1', 0, 0, 'N-PSK3', 0, 'SF1'];
  const P = { surfaces: R.map(r => ({ R: r && r * k, k: 0, a2: 0, A: [], odd: null, semi: 200, stop: r === null })), gaps: t.map(v => v * k), materials: g.map(v => ({ glass: v || 'AIR' })), stopIndex: 12 };
  const S = E.lensSystem(P, 587.56, { epd: 0.2051 * k / 1.8, image: 0.8308 * k });
  for (const f of [0, 20, 40, 50, 60, 70, 80, 85]) for (const [px, py] of [[0, 0], [0, 1], [0, -1], [1, 0]]) assert.ok(E.aimRay(S, f * rad, px, py), `${f}°, pupil ${px}, ${py}: no ray found`);
  // Optiland 0.7.1's chief ray, traced by it to the second surface and the image: heights in mm
  for (const [f, y1, y2, yi] of [[60, -37.87, -25.5393, 4.9189], [85, -51.9602, -28.7195, 6.2556]]) {
    const q = E.rayPath(S, f * rad, 0, 0);
    assert.ok(q && q.lost < 0 && Math.abs(q.pts[1][0] - y1) < 2e-3 && Math.abs(q.pts[2][0] - y2) < 2e-3 && Math.abs(q.pts[18][0] - yi) < 2e-3, f + '°: ' + (q && [q.pts[1][0], q.pts[2][0], q.pts[18][0]]));
  }
});

test('a steep face met far from its vertex: the ray lands on the side the light comes from, where the sphere’s equation has it, and one that passes the sphere is lost', () => {
  const P = { surfaces: [{ R: 10, k: 0, a2: 0, A: [], semi: 20, stop: true }, { R: null, k: 0, a2: 0, A: [], semi: 100 }], gaps: [5], materials: [{ glass: 'N-BK7' }], stopIndex: 0 };
  const S = E.lensSystem(P, 550, { epd: 5 });
  for (const [deg, b] of [[0, 9.9], [60, -4], [75, -2], [85, -0.5]]) {
    // a line along (0, sin, cos), b across from the centre of the sphere, which is at z = 10
    const s = Math.sin(deg * rad), c = Math.cos(deg * rad), R = new Float64Array([0, b * c - 200 * s, 10 - b * s - 200 * c, 0, s, c, 0, 0]), along = -Math.sqrt(100 - b * b);
    E.traceRay(S, R, 0, 0, true);
    const y = b * c + along * s, z = 10 - b * s + along * c;
    assert.ok(R[7] === 0 && Math.abs(R[1] - y) < 1e-9 && Math.abs(R[2] - z) < 1e-9, `${deg}°: ${R[1]}, ${R[2]} for ${y}, ${z}`);
  }
  const M = new Float64Array([0, 10.1, -5, 0, 0, 1, 0, 0]); E.traceRay(S, M, 0, 0, true); assert.ok(M[7] < 0);
});

test('OD-3: an off-axis paraboloid brings light from far away to a point, either way off its axis and whichever way it faces; from a point at its focus the light leaves parallel', () => {
  const f = 100;
  for (const offset of [60, -60, 20]) for (const angle of [180, 37]) {
    const { F, P } = look(load([{ type: 'mirror', id: 'A', name: 'A', x: 0, y: 0, angle, length: 40, R: 2 * f, k: -1, offset }], star(20)));
    const s = E.spotOf(F.S, 0, E.pupilGrid(11)), L = f + offset * offset / (4 * f);      // (from the focus to a paraboloid at that height)
    assert.ok(s.rms < 1e-9 && s.wfeRms < 1e-6 && Math.abs(P.image - L) < 1e-9, `offset ${offset}: spot ${s.rms}, focus ${P.image} for ${L}`);
    // the beam is on the section, and the section's own edge stops it (not its parent's vertex and a circle about that)
    const R = new Float64Array(8), go = h => { R.set([0, h, -50, 0, 0, 1, 0, 0]); E.traceRay(F.S, R, 0, 0); return R[7]; }, mid = E.rayPath(F.S, 0, 0, 0);
    assert.ok(Math.abs(mid.pts[1][0]) < 1e-9 && !go(0) && !go(19) && !go(-19) && go(21) && go(-21), `offset ${offset}: the middle ray at ${mid.pts[1][0]}`);
    const X = LA.footprints(LA.anaSystems(ST.project.assemblies[0], P)).surfaces[0]; assert.ok(!X.stopped && Math.abs(X.beam - 10) < 0.5, 'footprint ' + X.beam + ', stopped ' + X.stopped);
  }
});

test('two off-axis paraboloids sharing a focus: the light leaves the second parallel', () => {
  const m = { type: 'mirror', id: 'A', name: 'A', x: 0, y: 0, angle: 180, length: 40, R: 200, k: -1, offset: 60 };      // (its focus at -91, 60)
  const { F } = look(load([m, { ...m, id: 'B', name: 'B', x: -182, y: 120, angle: 0 }], star(20))), R = new Float64Array(8), at = [];
  for (const h of [-9, 0, 9]) { R.set([0, h, -50, 0, 0, 1, 0, 0]); E.traceRay(F.S, R, 0, F.S.N - 1); assert.equal(R[7], 0); at.push([R[3], R[4], R[5]]); }
  for (const q of at) assert.ok(Math.hypot(q[0] - at[1][0], q[1] - at[1][1], q[2] - at[1][2]) < 1e-12, JSON.stringify(at));
});

test('OD-5: light goes through the hole of a mirror it passes from behind (a Schwarzschild objective), and not through the mirror round it', () => {
  const f = 20, r = Math.sqrt(5), asm = load([
    { type: 'mirror', id: 'A', name: 'small', x: 0, y: 0, angle: 180, length: 16, R: -f * (r - 1), k: 0 },
    { type: 'mirror', id: 'B', name: 'large', x: -2 * f, y: 0, angle: 0, length: 80, R: f * (r + 1), k: 0, hole: 18 }], star(12));
  const { F } = look(asm), R = new Float64Array(8), go = h => { R.set([0, h, -100, 0, 0, 1, 0, 0]); E.traceRay(F.S, R, 0, 0); return R[7]; };
  assert.ok(Math.abs(Math.abs(F.efl) - f) < 1e-9, 'focal length ' + F.efl);
  assert.equal(go(5), 0); assert.ok(go(9.5) > 0, 'the ring round the hole is solid'); assert.ok(E.spotOf(F.S, 0, E.pupilGrid(15)).rms < 0.01);
});

test('OD-7: the ready-made lens can be taken out once there is a mirror, and what is left is the mirror telescope; with nothing else it stays', () => {
  const lens = { type: 'lens', id: 'L', name: 'Singlet', x: 0, y: 0, angle: 0, diameter: 30, surfaces: [{ R: 50 }, { R: -50 }], gaps: [4], materials: [{ glass: 'N-BK7' }] };
  let asm = load([{ type: 'stop', id: 'S', name: 'Stop', x: -10, y: 0, angle: 0, aperture: 20, outer: 60 }, lens, { type: 'mirror', id: 'M', name: 'M', x: 200, y: 0, angle: 180, length: 60, R: 800, k: -1 }], star(20), 'L');
  assert.equal(D.removeSurface(asm, D.designPrescription(asm), 1), true);
  asm = ST.project.assemblies[0];
  const { F, P } = look(asm), s = E.spotOf(F.S, 0, E.pupilGrid(11));
  assert.ok(ST.project.elements.length === 2 && asm.ref === 'M' && Math.abs(Math.abs(F.efl) - 400) < 1e-9 && Math.abs(P.gaps[0] - 210) < 1e-9 && s.rms < 1e-9, `f ${F.efl}, gap ${P.gaps[0]}, spot ${s.rms}`);
  asm = load([lens], star(10)); assert.match(D.removeSurface(asm, D.designPrescription(asm), 0), /insert the one you want first/);
});
