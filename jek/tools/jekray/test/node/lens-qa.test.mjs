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
const rad = Math.PI / 180, close = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a}, expected ${b}`);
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

/* ---------- .zmx files with folds ---------- */
const ZE = await import('../../src/io/zmx-export.js'), ZI = await import('../../src/io/zmx-import.js');
const { readFileSync } = await import('node:fs');
const readZ = (text, name) => { const Z = ZI.parseZmx(text, name), el = ZE.zmxPart(Z, name, 'auto'); return { Z, A: ZE.zmxAssembly(Z, el, 'auto') }; };

test('OD-1: a telescope’s .zmx is read as its mirrors, each where the file puts it', () => {
  const { Z, A: Q } = readZ(readFileSync(new URL('../usersim/files/cassegrain.zmx', import.meta.url), 'utf8'), 'cassegrain.zmx');
  assert.ok(Q, 'read as an assembly');
  assert.deepEqual(Q.els.map(e => e.type), ['mirror', 'mirror']);
  const [p, s] = Q.els;
  // concave primary, convex secondary 440 mm in front of it: the bench's radius is positive for concave
  close(p.R, 1200, 1e-6, 'primary'); close(s.R, -1 / 2.34375e-3, 1e-6, 'secondary'); close(s.x - p.x, -440, 1e-6, 'spacing');
  close(p.length, 200, 1e-9, 'primary width'); close(s.k, -2.777777777777778, 1e-12, 'secondary conic');
  EL.loadProject({ format: 'jekray', version: 1, name: 't', elements: Q.els, assemblies: [Q.asm] });
  const a = ST.project.assemblies[0], F = D.designFigures(a, D.designPrescription(a));
  // two mirrors: 1/f = 1/f1 + 1/f2 - d/(f1 f2)
  const f1 = 600, f2 = -1 / 2.34375e-3 / 2; close(Math.abs(F.efl), 1 / (1 / f1 + 1 / f2 - 440 / (f1 * f2)), 1e-6, 'focal length');
  assert.ok(![...Z.warnings].some(w => /cube|magnitude/.test(w)), [...Z.warnings].join('; '));
});

test('OD-2: a lens and a fold mirror come back from .zmx as a lens and a mirror', () => {
  EL.loadProject({ format: 'jekray', version: 1, name: 't', elements: [
    { id: 'L', type: 'lens', x: 0, y: 0, angle: 0, diameter: 25, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }], group: 'g' },
    { id: 'M', type: 'mirror', x: 25, y: 0, angle: 135, length: 30, R: null, group: 'g' }],
  assemblies: [{ id: 'g', name: 'Folded', ref: 'L', rev: false, cond: { aperture: { kind: 'epd', v: 10 }, fields: [{ deg: 0 }, { deg: 3 }] } }] });
  const { A } = readZ(ZE.zmxExport(ST.project.elements.slice(), [587.56]).text, 'folded.zmx');
  assert.deepEqual(A.els.map(e => e.type).filter(t => t !== 'stop'), ['lens', 'mirror']);
  const [l, m] = A.els.filter(e => e.type !== 'stop'), a = ((m.angle - l.angle) % 360 + 360) % 360;
  close(m.x - l.x, 25, 1e-6, 'spacing'); close(a, 135, 1e-6, 'fold');
});

test('OD-6: a Newtonian’s light comes in by its primary, whichever way its corrector lens stands', () => {
  const C = A, parts = turn => [
    { id: 'P', type: 'mirror', x: 0, y: 0, angle: 180, length: 200, R: 2400, k: -1, bench: 'b' },
    { id: 'D', type: 'mirror', x: -950, y: 0, angle: 45, length: 75, R: null, bench: 'b' },
    { id: 'L', type: 'lens', x: -950, y: 150, angle: turn ? 270 : 90, diameter: 40, surfaces: [{ R: -90 }, { R: -120 }], gaps: [3], materials: [{ glass: 'N-BK7' }], bench: 'b' }];
  for (const turn of [false, true]) {
    EL.loadProject({ format: 'jekray', version: 1, name: 't', elements: parts(turn) });
    const Q = C.asmCheck(ST.project.elements.slice(), {});
    assert.ok(Q.ok, Q.why); assert.deepEqual(Q.order, ['P', 'D', 'L'], 'lens turned: ' + turn);
  }
});

/* ---------- Words and figures the designer shows ---------- */
const FILM = await import('../../../shared/core/film.js'), FM = await import('../../../shared/core/film-make.js');
test('FJ-3: a coating with no figures over its band has no yield on its sheet', async () => {
  const LM = await import('../../src/ui/lens-make.js');
  const doc = (sub, lo, hi, design) => FILM.normFilm({ name: 'c', spec: { target: 'ar', sub: { glass: sub }, lo, hi, design }, layers: [{ n: 2.2, d: 227 }], make: { limits: { max: 1 } } });
  const none = LM.coatFigures(doc('Germanium', 350, 3000, 2000));
  assert.equal(none.tol, null); assert.equal(none.yld, null);
  assert.ok(LM.coatFigures(doc('N-BK7', 450, 650, 550)).tol, 'one with figures keeps its tolerance');
});
test('FJ-4: a face coated for light from water says so on its drawing; one in air reads as before', async () => {
  const LD = await import('../../src/ui/lens-drawing.js');
  const note = n0 => { const doc = FILM.normFilm({ name: 'c', spec: { target: 'ar', sub: { glass: 'N-BK7' }, n0, lo: 450, hi: 650 }, layers: [] }); return LD.coatNoteLine({ surface: 2, doc, note: FM.drawingNote(doc, FILM.filmSpec(doc), doc.make) }); };
  assert.match(note(1.33), /light from a medium of n = 1\.33/); assert.doesNotMatch(note(1), /light from/);
});
test('a spot diagram says what share of the rays are blocked, and at which surface', () => {
  const lens = { id: 'L', type: 'lens', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] };
  const at = epd => { const a = load([lens], star(epd)); return LA.spotDiagram(LA.anaSystems(a, D.designPrescription(a)), 0, 41); };
  assert.equal(at(10).blocked, 0);
  // a 60 mm beam on a 25.4 mm lens: all but (25.4/60)² of it lands outside the glass
  const s = at(60); close(s.blocked, 1 - (25.4 / 60) ** 2, 0.02, 'blocked'); assert.equal(s.blockedAt, 0);
});
test('a .zmx chosen in Open is said to be one, with the way in for it', async () => {
  const O = await import('../../src/io/open.js');
  const z = readFileSync(new URL('../usersim/files/cassegrain.zmx', import.meta.url), 'utf8');
  assert.match(O.lensFileSaid(z), /\.zmx lens file/); assert.match(O.lensFileSaid([...z].join('\0')), /\.zmx lens file/); assert.equal(O.lensFileSaid('{"format":"jekray"}'), '');
});
test('the design’s wavelengths are coloured in the order of their colours, however they are listed', async () => {
  const AN = await import('../../src/ui/lens-analyses.js');
  const a = AN.waveInks([{ nm: 486 }, { nm: 588 }, { nm: 656 }]), b = AN.waveInks([{ nm: 588 }, { nm: 656 }, { nm: 486 }]);
  assert.deepEqual([b[2], b[0], b[1]], a); assert.equal(new Set(a).size, 3); assert.equal(a[2], '#e34948');
});
test('OD-10: a number typed or pasted: a typeset minus, commas between thousands and a unit are read; words and other units are refused, not read as flat', async () => {
  const { typedNumber: n } = await import('../../src/core/format.js');
  for (const [t, v] of [['−51.5', -51.5], ['–51.5', -51.5], ['1,234.5', 1234.5], ['51,5', 51.5], ['80 mm', 80], ['5e1', 50], ['+.5', 0.5], ['587.56 nm', 587.56], ['abc', null], ['12 cm', null], ['1e', null], ['', null], ['1.2.3', null]]) assert.equal(n(t), v, t);
});
test('OD-11: the largest radius of a spot is the pupil edge’s, as the ray fan has it', () => {
  const a = load([{ id: 'L', type: 'lens', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] }], star(10));
  const X = LA.anaSystems(a, D.designPrescription(a)), fan = Math.max(...LA.rayFans(X, 0, 41).waves[0].tan.map(Math.abs));
  close(LA.spotDiagram(X, 0, 21).geo / fan, 1, 1e-9, 'largest over the fan’s end');
});

/* ---------- Designs kept, and the boundaries ---------- */
const O = await import('../../src/engines/lens-opt.js');
const triplet = () => load([{ id: 'L', type: 'lens', x: 0, y: 0, angle: 0, diameter: 20, surfaces: [{ R: 60 }, { R: -45 }, { R: -130 }], gaps: [6, 2], materials: [{ glass: 'N-BK7' }, { glass: 'N-SF5' }] }], star(10));
test('OD-12: a kept design comes back with its own glasses, and is not taken for the design now once they are changed', () => {
  const a = triplet(); D.designOf(a).vars = ['R:L.0'];
  const P = D.designPrescription(a), pr = O.optProblem(a, P), V = O.optVars(pr);
  const f = { vars: V.map(v => ({ k: v.k, part: null, cfg: null })), x: O.optValues(pr), merit: 1, glasses: O.foundGlasses(P, V) };
  const [back] = A.normFound([JSON.parse(JSON.stringify(f))]);
  assert.deepEqual(back.glasses.map(g => g.m.glass), ['N-BK7', 'N-SF5'], 'kept in the file');
  assert.ok(O.foundHere(P, pr, back));
  const Q = D.designPrescription(a); Q.materials[1] = { glass: 'N-F2' };
  assert.ok(!O.foundHere(Q, O.optProblem(a, Q), back), 'other glasses, another design');
  O.foundApply(Q, O.optProblem(a, Q), back, D.designOf(a));
  assert.equal(Q.materials[1].glass, 'N-SF5');
});
test('OD-13: glass standing on its least thickness is kept to it; a micrometre short is broken', () => {
  const at = t => { const a = triplet(), P = D.designPrescription(a); P.gaps[1] = t; return O.meritReport(O.optProblem(a, P)).bounds.broken.filter(b => /after surface 2 is thinner than 1 mm$/.test(b.what)).length; };
  assert.equal(at(0.9999995), 0); assert.equal(at(0.999), 1);
});

/* ---------- Mirrors put in one after another, in the light's order ---------- */
const stopAt = (id, x, ap = 10) => ({ id, name: id, type: 'stop', shape: 'round', x, y: 0, angle: 0, aperture: ap });
const lensAt = (id, x, R1, R2) => ({ id, name: id, type: 'lens', x, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: R1 }, { R: R2 }], gaps: [3], materials: [{ glass: 'N-BK7' }] });
const rowsOf = asm => { const P = D.designPrescription(asm); return P.surfaces.map(s => (s.mirror ? 'mirror' : s.from.id)).join(' '); };
test('OD-28: a mirror put into a design goes after the row chosen, and every row after it stays in order the way round it was, whichever part is the reference', () => {
  for (const ref of ['S', 'L']) for (const kind of ['fold', 'back']) {
    const a = load([stopAt('S', 0), lensAt('L', 1600, -90, -120), lensAt('M', 1607, 90, 100)], star(10), ref), f0 = look(a).F.efl;
    assert.equal(typeof D.insertMirror(a, D.designPrescription(a), 0, kind), 'object');
    assert.ok(A.asmCheck(A.asmMembers(a), { ref: a.ref, rev: a.rev, seq: a.seq }).ok, `${kind}, reference ${ref}: still an assembly`);
    assert.equal(rowsOf(a), 'S mirror L L M M', `${kind}, reference ${ref}`);
    const { P, F } = look(a);
    assert.deepEqual(P.surfaces.slice(2).map(s => s.R), [-90, -120, 90, 100]); close(P.gaps[3], 4, 1e-9, 'the gap between the lenses');
    close(F.efl, f0, 1e-6 * Math.abs(f0), 'a flat mirror leaves the focal length');
  }
});
test('OD-28: three mirrors typed in one after another keep their order, through the file too, and a stop may stand on the first', () => {
  const a = load([stopAt('S', 0, 250), lensAt('L', 5, 51.5, -51.5)], star(250));
  D.insertMirror(a, D.designPrescription(a), 0, 'back');
  let P = D.designPrescription(a); D.removeSurface(a, P, 2);
  P = D.designPrescription(a); P.surfaces[1].R = -2000; P.gaps[0] = 0; D.commitDesign(a, P);
  for (const [R, t] of [[-700, 750], [-1100, 950]]) { D.insertMirror(a, D.designPrescription(a), undefined, 'back'); P = D.designPrescription(a); P.surfaces.at(-1).R = R; P.gaps[P.gaps.length - 1] = t; D.commitDesign(a, P); }
  P = D.designPrescription(a);
  assert.deepEqual(P.surfaces.map(s => s.R), [null, -2000, -700, -1100]); assert.deepEqual(P.gaps.map(g => +g.toFixed(9)), [0, 750, 950]);
  const [r] = A.normAssemblies([JSON.parse(JSON.stringify(a))], A.asmMembers(a));
  assert.deepEqual(r.seq, a.seq);
});
test('OD-29: a mirror is put in as wide as the light there, and after a lens that spreads the light', () => {
  const a = load([stopAt('S', 0, 80), { ...lensAt('L', 5, -200, 200), diameter: 90 }], star(80));
  const el = D.insertMirror(a, D.designPrescription(a), undefined, 'back');
  assert.equal(typeof el, 'object', String(el));
  const P = D.designPrescription(a), S = D.designSystem(a, P), q = E.rayPath(S, 0, 0, 1);
  const y = Math.abs(q.pts[P.surfaces.length][0]);
  assert.ok(el.length / 2 > 40 && el.length / 2 < 1.4 * Math.max(y, 40), `half-width ${el.length / 2}, the light ${y}`);
});
test('OD-30: what stops the light is named: a secondary’s shadow, not the stop behind it', () => {
  const a = load([stopAt('S', 0, 120), { id: 'P', name: 'P', type: 'mirror', x: 0, y: 0, angle: 180, length: 124, R: 1000, k: -1 }, { id: 'Q', name: 'Q', type: 'mirror', x: -400, y: 0, angle: 0, length: 30, R: -250 }], star(120), 'P');
  const s = LA.spotDiagram(LA.anaSystems(a, D.designPrescription(a)), 0, 41);
  assert.equal(s.blockedHow, 'shade'); assert.equal(s.shadeId, 'Q'); close(s.blocked, (15 / 60) ** 2, 0.01, 'the share, by area');
  assert.deepEqual(D.designPrescription(a).solid.map(q => q.id), ['P'], 'and the primary without a hole is told of');
});
test('OD-31: a GRIN rod put in a design keeps its index', () => {
  const a = load([stopAt('S', 0), lensAt('L', 50, 51.5, -51.5)], star(1)), el = D.insertSinglet(a, D.designPrescription(a), undefined, 'grinrod');
  const m = D.designPrescription(a).materials.at(-1);
  assert.ok(m.glass !== 'custom' || m.n > 1.3, JSON.stringify(m)); assert.ok(m.grad && m.grad[0] < 0); assert.ok(el.id);
});
test('OD-40: a silvered lens after a stop: the light’s way back through it is by its own front, 196.1 mm for this Mangin, wherever the stop is', () => {
  const mangin = { ...lensAt('L', 30, -200, -300), gaps: [6], x: 33 };
  mangin.surfaces = [{ R: -200 }, { R: -300, coat: { mode: 'mirror', metal: 'ideal' } }];
  for (const els of [[mangin], [stopAt('S', 0), mangin], [stopAt('S', 0), lensAt('W', 10, null, null), mangin]]) {
    const { P, F } = look(load(els, star(10), 'L')), n = 1 + (E.lensSystem(P, 550, {}).n[P.surfaces.findIndex(s => s.from.id === 'L') + 1] - 1);
    // by hand: in through the front, off the back, out through the front
    let y = 1, u = 0; const cf = -1 / 200, cb = -1 / 300;
    u = (u - (n - 1) * cf * y) / n; y += 6 * u; u += 2 * cb * y * 1; y += 6 * u; u = n * u - (1 - n) * -cf * y;
    close(F.efl, -1 / u, 1e-6 * Math.abs(F.efl), els.length + ' parts');
  }
});
test('OD-41: a silvered lens is taken out whole', () => {
  const a = load([stopAt('S', 0), lensAt('W', 20, 51.5, -51.5), { ...lensAt('L', 60, -200, -300), surfaces: [{ R: -200 }, { R: -300, coat: { mode: 'mirror', metal: 'ideal' } }] }], star(5), 'W');
  const P = D.designPrescription(a), i = P.surfaces.findIndex(s => s.from.id === 'L');
  assert.equal(P.surfaces.filter(s => s.from.id === 'L').length, 3);
  assert.equal(D.removeSurface(a, P, i), true); assert.equal(rowsOf(a), 'S W W');
});
test('OD-45: the image height is where the chief ray meets the image plane: an afocal pair’s, 50 mm on, is millimetres, and at the paraxial focus it is f tan θ or the magnification', () => {
  const c = star(10, [0, 5]), a = load([lensAt('L', 0, 51.5, -51.5)], c, 'L'), P = D.designPrescription(a), F = D.designFigures(a, P);
  P.image = F.bfl; close(D.designFigures(a, P).imgH, F.efl * Math.tan(5 * Math.PI / 180), 1e-9, 'f tan θ');
  for (const dz of [-20, 30]) {
    P.image = F.bfl + dz; const r = E.rayPath(E.lensSystem(P, 550, {}), 1e-4 * 5 * Math.PI / 180, 0, 0);
    // the same plane met by a real ray close to the axis, scaled up
    const S = D.designSystem(a, P), q = E.rayAt(S, 1e-4, 0, 0, new Float64Array(8)), at = q[1] + (S.z[S.N - 1] + P.image - q[2]) * q[4] / q[5];
    close(D.designFigures(a, P).imgH, at / 1e-4 * Math.tan(5 * Math.PI / 180), 1e-4, 'image plane ' + dz); assert.ok(r);
  }
  const f = A.normCond({ object: { kind: 'finite', d: 150 }, aperture: { kind: 'epd', v: 5 }, fields: [{ deg: 0, w: 1 }, { deg: 4, w: 1 }], waves: [{ nm: 587.56, w: 1 }] });
  const b = load([lensAt('L', 0, 51.5, -51.5)], f, 'L'), Q = D.designPrescription(b), G = D.designFigures(b, Q);
  Q.image = G.imgDist; close(D.designFigures(b, Q).imgH, G.mag * 4, 1e-9, 'magnification');
});
test('OD-46: the share of rays stopped at a surface is of the light: rays aimed at the very rim are not counted', () => {
  const foot = d => { const a = load([stopAt('S', 0, 24), { ...lensAt('L', 5, 200, -200), diameter: d }], star(24, [0, 5])); return LA.footprints(LA.anaSystems(a, D.designPrescription(a)), 15).surfaces[1]; };
  const beam = foot(40).beam, u = foot(2 * beam - 0.01);
  assert.ok(u.stopped > 0, 'the rim’s own rays are cut'); assert.equal(u.share, 0, 'but no part of its area');
});
test('OD-49: a hole typed for a mirror is made, on the part too, and the light goes back through it', () => {
  const a = load([stopAt('S', 0, 120), { id: 'P', name: 'P', type: 'mirror', x: 0, y: 0, angle: 180, length: 124, R: 1000, k: -1 }, { id: 'Q', name: 'Q', type: 'mirror', x: -400, y: 0, angle: 0, length: 30, R: -250 }], star(120), 'P');
  let P = D.designPrescription(a); const i = P.surfaces.findIndex(s => s.from.id === 'P');
  assert.equal(P.solid.length, 1);
  D.setV(P, { q: 'h', i }, 20); D.commitDesign(a, P); P = D.designPrescription(a);
  assert.equal(P.surfaces[i].hole, 20); assert.equal(ST.project.elements.find(e => e.id === 'P').hole, 40); assert.equal((P.solid || []).length, 0);
});
test('OD-50: a mirror the design is read from can be tilted: the light still comes the way it came, and the axis folds by twice the tilt', () => {
  const a = load([stopAt('S', 0, 10), { id: 'P', name: 'P', type: 'mirror', x: 46, y: 0, angle: 180, length: 12, R: 400 }], star(10), 'P');
  for (const t of [16.7, -10, 0]) {
    let P = D.designPrescription(a); D.setV(P, { q: 'T', i: 1 }, t);
    D.commitDesign(a, P); D.commitDesign(a, D.designPrescription(a));             // (read back and written again: the same)
    [a.turn] = A.normAssemblies([JSON.parse(JSON.stringify(a))], A.asmMembers(a)).map(r => r.turn);
    P = D.designPrescription(a); close(P.gaps[0], 46, 1e-9, 'the gap'); close(P.dir[0], 1, 1e-12, 'the light in'); close(D.getV(P, { q: 'T', i: 1 }), t, 1e-9, 'the tilt');
    const d = A.asmAxisAt(P, 60).d; close(Math.abs(Math.atan2(d[1], -d[0])) * 180 / Math.PI, 2 * Math.abs(t), 1e-9, 'the fold');
    const M = ST.project.elements; assert.equal(M[0].x, 0); close(Math.abs((M[1].angle - 180)), Math.abs(t), 1e-9, 'the part');
  }
});
test('OD-52: a field of no weight has its own spot in the merit’s table, and no share of the merit', () => {
  const c = star(10, [0, 5]), b = load([lensAt('L', 0, 51.5, -51.5)], c, 'L'), rep = w => { b.cond.fields[1].w = w; return O.meritReport(O.optProblem(b, D.designPrescription(b))); };
  const one = rep(1).fields[1], none = rep(0).fields[1];
  assert.ok(one.rms > 0.01); close(none.rms, one.rms, 1e-9, 'its spot'); assert.equal(none.share, 0);
});
test('OD-53: the lens a design is read from, or its first, keeps the tilt and decentre typed for it, the others keep theirs', () => {
  const at = s => { const P = D.designPrescription(s), n = P.surfaces.length; return [0, 1, 2, 3, 4].filter(i => i < n && D.editable(P, 'T', i)).map(i => [D.getV(P, { q: 'T', i }), D.getV(P, { q: 'D', i })]); };
  for (const [ref, stop] of [['A', 0], ['B', 0], ['A', 1], ['B', 1]]) for (const rev of [false, true]) {
    const lens = (id, x, a, b) => Object.assign(lensAt(id, rev ? -x : x, a, b), rev ? { angle: 180 } : {});
    const a = load([...(stop ? [stopAt('S', rev ? 5 : -5, 10)] : []), lens('A', 0, 80, -80), lens('B', 40, 120, -60)], star(10), ref), k = stop;
    const F0 = look(a).F.efl;
    for (const [i, q, v, want] of [[k, 'T', 4, [[4, 0], [0, 0]]], [k, 'D', 0.5, [[4, 0.5], [0, 0]]], [k + 2, 'T', -3, [[4, 0.5], [-3, 0]]], [k + 2, 'D', -0.2, [[4, 0.5], [-3, -0.2]]], [k, 'T', 0, [[0, 0.5], [-3, -0.2]]]]) {
      const P = D.designPrescription(a); D.setV(P, { q, i }, v); D.commitDesign(a, P); D.commitDesign(a, D.designPrescription(a));
      const got = at(a), what = `${ref} ${stop} ${rev} ${q}${i}`;
      got.forEach((g, j) => g.forEach((x, m) => close(x, want[j][m], 1e-9, what + ' part ' + j)));
      const Q = D.designPrescription(a); close(Math.abs(Q.dir[1]), 0, 1e-9, what + ' the axis'); close(Q.origin[1], 0, 1e-9, what + ' its place'); close(look(a).F.efl, F0, 1e-9, what + ' the focal length');
      const [b] = A.normAssemblies([JSON.parse(JSON.stringify(a))], A.asmMembers(a)); assert.deepEqual([b.turn, b.off], [a.turn, a.off]);
    }
  }
});
test('OD-54: a ray fan runs to the last height that gets through, where a rim cuts it a little inside the pupil', () => {
  const a = load([lensAt('L', 0, 103, -103), stopAt('S', 20, 7.9)], star(10), 'L'), P = D.designPrescription(a), S = LA.anaSystems(a, P);
  const F = LA.rayFans(S, 0), t = F.waves[0].tan, last = F.p[t.reduce((m, v, i) => v !== null ? i : m, -1)];
  let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, r = E.rayAt(S.S[0], 0, 0, m, new Float64Array(8)); if (r && r[7] === 0) lo = m; else hi = m; }
  assert.ok(lo > 0.5 && lo < 1); close(last, lo, 2e-4, 'the last ray'); assert.equal(LA.opdFans(S, 0).p.length, F.p.length);
});
test('OD-55: a Huygens PSF whose window holds the whole spot does not say it is cut off', () => {
  const seen = new Set();
  for (const epd of [5, 8, 9, 10, 11, 12, 14, 20]) {
    const a = load([lensAt('L', 0, 103, -103)], star(epd), 'L'), S = LA.anaSystems(a, D.designPrescription(a)), H = LA.huygensPlan(S, 0, 0), sp = LA.spotDiagram(S, 0, 15), cut = 2 * sp.geo > H.window;
    assert.equal(!!H.clipped, cut, `${epd} mm: a spot ${2 * sp.geo} mm across in ${H.window}`); seen.add(cut);
  }
  assert.equal(seen.size, 2);
});
test('OD-62: a mirror coating on the lens a design is read from turns the light back: parts beyond it are not reached, parts before it are', () => {
  const back = x => { const a = load([lensAt('A', 0, 80, -80), lensAt('B', x, 50, -50)], star(8), 'A'); ST.project.elements[0].surfaces[1].coat = { mode: 'mirror', metal: 'Al' }; a.seq = ['A', 'B']; return a; };
  const no = back(20); assert.ok(!A.asmCheck(A.asmMembers(no), A.asmWay(no)).ok, 'a lens behind the mirror');
  const yes = back(-20), C = A.asmCheck(A.asmMembers(yes), A.asmWay(yes)); assert.deepEqual([C.ok, C.order], [true, ['A', 'B']]);
  const P = D.designPrescription(yes); assert.ok(P.gaps.every(g => g > 0), P.gaps.join()); close(P.gaps[2], 17, 1e-9, 'the way back to it');
});
test('OD-67: the share of the light blocked is read by area, not from the spot’s few hundred rays', () => {
  for (const r of [12.9, 20, 32]) {
    const a = load([stopAt('S', 0, 150), { id: 'P', name: 'P', type: 'mirror', x: 0, y: 0, angle: 180, length: 156, R: 2400, k: -1, hole: 20 }, { id: 'Q', name: 'Q', type: 'mirror', x: -1100, y: 0, angle: 0, length: 2 * r, R: -200 }], star(150), 'P');
    close(LA.spotDiagram(LA.anaSystems(a, D.designPrescription(a)), 0, 21).blocked, (r / 75) ** 2, 0.003, r + ' mm of 75');
  }
});
test('OD-68: a second singlet beside one called Singlet is Singlet 2', () => {
  const a = load([stopAt('S', 0, 10), { ...lensAt('L', 5, 50, -50), name: 'Singlet' }], star(10));
  const names = () => ST.project.elements.filter(e => e.type === 'lens').map(e => e.name);
  D.insertSinglet(a, D.designPrescription(a), 2, 'singlet'); D.insertSinglet(a, D.designPrescription(a), 2, 'singlet');
  assert.deepEqual(names().sort(), ['Singlet', 'Singlet 2', 'Singlet 3']);
});
test('OD-72: a design kept by hand is not pushed out by the global search’s', () => {
  const L = []; O.keepFound(L, { x: [99, 0], merit: 50, by: 'hand' });
  for (let k = 0; k < 20; k++) O.keepFound(L, { x: [k, 0], merit: 10 - k / 4 });
  assert.equal(L.filter(f => f.by !== 'hand').length, O.FOUND_MAX); assert.equal(L.filter(f => f.by === 'hand').length, 1);
  O.keepFound(L, { x: [99, 0], merit: 1 }); assert.deepEqual([L[0].by, L[0].merit], ['hand', 1], 'found again, better: still kept');
});
test('OD-73: light lost through a mirror’s hole is said to be, not laid to its edge', () => {
  const a = load([stopAt('S', 0, 20), { id: 'M', name: 'M', type: 'mirror', x: 40, y: 0, angle: 180, length: 30, R: 400, hole: 8 }], star(20), 'S');
  const s = LA.spotDiagram(LA.anaSystems(a, D.designPrescription(a)), 0, 21);
  assert.equal(s.blockedHow, 'hole'); close(s.blocked, 0.16, 0.003, 'its area');
});
test('OD-74: a mirror coating that hides a lens behind it is named as the cause', () => {
  const a = load([stopAt('S', 0, 10), lensAt('L', 5, 50, -50), lensAt('B', 25, 80, -80)], star(10));
  ST.project.elements[1].surfaces[0].coat = { mode: 'mirror', metal: 'ideal' };
  const C = A.asmCheck(ST.project.elements, A.asmWay(a)); assert.equal(C.ok, false); assert.match(C.why, /mirror coating/);
});
test('OD-39: a fast mirror’s working F-number, Airy radius and FFT pixel are its real edge ray’s: a paraboloid at f/1, sin = t / (1 + t²/4) with t = 1/2, and the FFT PSF’s core as wide as Huygens’', () => {
  const a = load([stopAt('S', 0, 100), { id: 'M', name: 'M', type: 'mirror', x: 150, y: 0, angle: 180, length: 130, R: 200, k: -1 }], star(100), 'S');
  const { P, F } = look(a), L = LA.anaSystems(a, P), sin = 0.5 / (1 + 0.25 / 4);
  close(Math.abs(F.fno), 1, 1e-6, 'paraxial'); close(F.wfno, 1 / (2 * sin), 1e-6, 'working'); close(L.na, sin, 1e-6, 'NA');
  close(LA.spotDiagram(L, 0, 11).airy, 1.22 * 550e-6 / (2 * sin), 1e-9, 'Airy radius');
  const T = LA.psfAnalysis(L, 0, 0, 64, 8), H = LA.huygensPsf(L, 0, 0);
  // the half-width at half the peak, along the row through it, between pixels
  const half = Q => {
    let k = 0; for (let i = 0; i < Q.I.length; i++) if (Q.I[i] > Q.I[k]) k = i;
    let x = 0; while (Q.I[k + x + 1] > Q.I[k] / 2) x++;
    const p = Q.I[k + x], q = Q.I[k + x + 1];
    return (x + (p - Q.I[k] / 2) / (p - q)) * Q.dx;
  };
  assert.ok(Math.abs(half(T) / half(H) - 1) < 0.025, half(T) + ' against ' + half(H));
});
test('OD-39: a slow lens’s two F-numbers agree, and light that leaves parallel has neither', () => {
  const a = load([stopAt('S', 0, 5), lensAt('L', 5, 200, -200)], star(5)); const { F } = look(a);
  close(F.wfno / Math.abs(F.fno), 1, 1e-3, 'f/40');
  const b = load([stopAt('S', 0, 50), { id: 'A', name: 'A', type: 'mirror', x: 300, y: 0, angle: 180, length: 60, R: 400, k: -1 }, { id: 'B', name: 'B', type: 'mirror', x: 150, y: 0, angle: 0, length: 20, R: -100, k: -1 }], star(50), 'S');
  const v = look(b).F; if (!isFinite(v.fno)) assert.equal(v.wfno, Infinity); else assert.ok(v.wfno > 1e3, 'f/' + v.wfno);
});
test('decision 1: the smallest-spot solve puts the image where the weighted RMS spot over the fields and colours is least, and keeps it there; third-order theory for one thin-ish lens on the axis', () => {
  const a = load([stopAt('S', 0, 20), lensAt('L', 5, 100, -100)], { aperture: { kind: 'epd', v: 20 }, fields: [{ deg: 0, w: 1 }, { deg: 5, w: 2 }], waves: [{ nm: 486.1, w: 1 }, { nm: 587.6, w: 2 }, { nm: 656.3, w: 1 }], primary: 1 });
  a.design.solves = { 't:image': { kind: 'spot' } };
  const sq = P => { const L = LA.anaSystems(a, P); return a.cond.fields.reduce((s, f) => s + f.w * LA.spotDiagram(L, f.deg, 41).rms ** 2, 0); };
  let P = D.designPrescription(a); D.commitDesign(a, P); P = D.designPrescription(a);
  const at = P.image, bfl = D.designFigures(a, P).bfl; assert.ok(at < bfl - 0.5, 'inside the paraxial focus: ' + at + ', ' + bfl);
  const v = dz => { P.image = at + dz; return sq(P); }, d = 0.2, [m, z, p] = [v(-d), v(0), v(d)];
  close(d * (m - p) / (2 * (m - 2 * z + p)), 0, 0.01, 'the least of the spots measured about it');
  // it follows a change
  P = D.designPrescription(a); P.surfaces[1].R = 80; D.commitDesign(a, P); const P2 = D.designPrescription(a); assert.ok(Math.abs(P2.image - at) > 5);
  close(P2.image, D.imageSolved(P2, a.cond, { kind: 'spot' }), 1e-9, 'solved again');
  // on the axis with third-order spherical aberration alone, the least RMS is 2/3 of the way from the paraxial to the marginal focus
  const b = load([stopAt('S', 0, 4), lensAt('L', 5, 100, -100)], { aperture: { kind: 'epd', v: 4 }, fields: [{ deg: 0 }], waves: [{ nm: 587.6 }] }), Q = D.designPrescription(b), L = LA.anaSystems(b, Q), r = E.rayAt(L.Sp, 0, 0, 1, new Float64Array(8));
  const lsa = -r[1] * r[5] / r[4]; close((D.imageSolved(Q, b.cond, { kind: 'spot' }) - Q.image) / lsa, 2 / 3, 0.003, 'of the longitudinal aberration');
  assert.deepEqual(A.normDesign({ solves: { 't:image': { kind: 'spot' }, 'R:L.0': { kind: 'spot' } } }).solves, { 't:image': { kind: 'spot' } });
});
test('decision 2: a design started empty (its stop alone) or from a concave mirror: known for what it is, kept through a file, and lenses go into the empty one', () => {
  const a = load([stopAt('S', 0, 10), lensAt('L', 8, 51.5, -51.5)], star(10, [0, 2])), G = () => ST.project.elements.filter(e => e.group === 'g');
  D.startAs(a, 'mirror'); assert.equal(D.startOf(a), 'mirror'); let { F } = look(a);
  close(F.efl, 100, 1e-6, 'its focal length'); close(LA.spotDiagram(LA.anaSystems(a, D.designPrescription(a)), 0, 21).rms, 0, 1e-9, 'a star on its axis');
  D.startAs(a, 'empty'); assert.equal(D.startOf(a), 'empty'); assert.deepEqual(G().map(e => e.type), ['stop']); assert.deepEqual(a.cond.fields.map(f => f.deg), [0, 2]);
  assert.ok(A.asmCheck(G(), A.asmWay(a)).ok); assert.equal(look(a).F.efl, Infinity);
  EL.loadProject(JSON.parse(JSON.stringify(EL.serialize()))); const b = ST.project.assemblies[0]; assert.ok(b, 'kept'); assert.equal(D.startOf(b), 'empty');
  assert.notEqual(typeof D.insertSinglet(b, D.designPrescription(b), 0, 'singlet'), 'string'); const P = D.designPrescription(b); assert.equal(P.surfaces.length, 3); P.surfaces[1].R = 50; D.commitDesign(b, P);
  close(look(b).F.efl, 50 / (EL && look(b).F.S.n[1 + 1] - 1), 1e-6, 'and work'); assert.equal(D.startOf(b), null);
  // a stop alone is no assembly to make on a bench
  assert.equal(A.asmCheck([ST.project.elements.find(e => e.type === 'stop')], {}).ok, false);
  for (const k of Object.keys(D.LENS_STARTS)) { D.startAs(b, k); assert.equal(D.startOf(b), k); }
});
test('decision 5: a clear radius that follows the beam, in a lens and in a mirror, and one typed left alone', () => {
  const a = load([stopAt('S', 0, 10), lensAt('L', 8, 51.5, -51.5)], star(10, [0, 5])), el = () => ST.project.elements.find(e => e.id === 'L'), again = () => D.commitDesign(a, D.designPrescription(a));
  const was = el().diameter; again(); assert.equal(el().diameter, was, 'not unless it is asked');
  D.followNew(a, 'L');
  // the beam's own edge, traced here apart: the outermost of the two fields' edge rays on each face
  const reach = () => { const { P, F } = look(a); let out = P.surfaces.map(() => 0); for (const f of [0, 5]) for (const y of [-1, 1]) E.rayPath(Object.assign({}, F.S, { semi: F.S.semi.map(() => Infinity) }), f * Math.PI / 180, 0, y).pts.slice(1, -1).forEach((q, i) => { out[i] = Math.max(out[i], Math.abs(q[0])); }); return { P, out }; };
  let { P, out } = reach(); for (const i of [1, 2]) close(P.surfaces[i].semi, 1.05 * out[i], 1e-9, 'face ' + i); close(el().diameter, 2.1 * Math.max(out[1], out[2]), 1e-9, 'the lens');
  a.cond = A.normCond(star(20, [0, 5])); again(); assert.ok(el().diameter > 20 && el().diameter < 24, 'wider with the beam');
  const A0 = LA.anaSystems(a, D.designPrescription(a)); assert.equal(LA.spotDiagram(A0, 5, 21).vig || 0, 0, 'none of the light blocked');
  // one face let go of and typed: it stays, the other follows on; and the file keeps which
  P = D.designPrescription(a); D.setFollow(D.designOf(a), ['c:L.0'], false); P.surfaces[1].semi = 14; D.commitDesign(a, P); assert.equal(D.designPrescription(a).surfaces[1].semi, 14);
  a.cond = A.normCond(star(8, [0, 5])); again(); P = D.designPrescription(a); assert.equal(P.surfaces[1].semi, 14); assert.ok(P.surfaces[2].semi < 6);
  EL.loadProject(JSON.parse(JSON.stringify(EL.serialize()))); assert.deepEqual(ST.project.assemblies[0].design.follow, ['c:L.1']);
  // a surface put in before it, and it is still that face that follows
  const b = ST.project.assemblies[0]; D.insertSinglet(b, D.designPrescription(b), 'front', 'singlet'); assert.deepEqual(D.designOf(b).follow, ['c:L.1']);
});
test('decision 7: a telescope says its angular magnification and exit pupil, as its real rays have them; a lens that focuses says neither', () => {
  // Kepler: f 100 and f 25, thin enough, the light left parallel by setting the space between from the first's own focus
  const a = load([stopAt('S', -5, 20, 30), lensAt('A', 0, 100, -100), lensAt('B', 125, 25, -25)], star(20, [0, 0.5]));
  const spaced = () => { let P = D.designPrescription(a), lo = 60, hi = 200; for (let k = 0; k < 80; k++) { const g = (lo + hi) / 2; P.gaps[2] = g; if (E.lensSystem(P, 550, { epd: 20 }).par.uEp < 0) lo = g; else hi = g; } P = D.designPrescription(a); P.gaps[2] = lo; D.commitDesign(a, P); };
  D.designOf(a).solves = {}; spaced();
  const { P, F } = look(a), T = F.scope; assert.ok(T, 'known for a telescope');
  const n = F.S.n[2], f = R => 1 / ((n - 1) * (2 / R - (n - 1) * 3 / (n * R * R)));
  close(T.mag, -f(100) / f(25), 1e-6, 'the two focal lengths over one another'); close(T.xpd, 20 / Math.abs(T.mag), 1e-9, 'the beam squeezed by as much');
  // its real rays: the chief ray of a small field leaves at that many times the angle, and crosses the axis at the exit pupil
  const R = E.chiefRay(F.S, 1e-4), i = F.S.N - 1; close(R[4] / R[5] / Math.tan(1e-4), T.mag, 1e-4, 'a real chief ray');
  close(R[2] - R[1] * R[5] / R[4] - F.S.z[i], T.xpz, 1e-3, 'and where it crosses the axis');
  // set by hand to a tenth of a millimetre it still is one; a single lens, long or short, is not
  const P2 = D.designPrescription(a); P2.gaps[2] += 0.05; D.commitDesign(a, P2); assert.ok(look(a).F.scope);
  for (const r of [50, 1000]) assert.equal(look(load([stopAt('S', -5, 5), lensAt('L', 0, r, -r)], star(5, [0, 1]))).F.scope, null);
});
test('decision 9: a run of damped least squares that has all but stopped is known for it, and one still gaining is not', async () => {
  const O = await import('../../src/engines/lens-opt.js'), trail = f => Array.from({ length: 80 }, (_, i) => [4 * i, f(4 * i)]);
  assert.equal(O.optStalled(trail(n => 1 - 1e-6 * n)), true, '0.02% in 200 cycles'); assert.equal(O.optStalled(trail(n => 1 - 1e-5 * n)), false, '0.2% in 200');
  assert.equal(O.optStalled(trail(() => 1).slice(0, 50)), false, 'not before 200 cycles'); assert.equal(O.optStalled(trail(() => 1).slice(0, 51)), true); assert.equal(O.optStalled(trail(n => (n < 200 ? 2 : 1))), false, 'a gain within the last 200');
});
