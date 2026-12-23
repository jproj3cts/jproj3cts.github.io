/* A telescope's secondary, in the light on its way to the primary: two mirrors on a bench read as an assembly (the
   primary then the secondary, whichever was picked first), the secondary's back standing in the incoming light as the
   opaque disc it is, and a mirror's hole carried into the design and back. Checked against the same design written by
   hand for the engine, and against the closed forms: a paraboloid's perfect axial image, the focus where the fold puts it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const ST = await import('../../src/state/project.js');
const A = await import('../../src/core/assembly.js');
const E = await import('../../src/engines/lens-engine.js');
const LA = await import('../../src/engines/lens-analysis.js');

const star = { type: 'source', id: 'S', name: 'Star', x: 0, y: 0, angle: 0, wavelength: 550, width: 150, rays: 21, gauss: false };
// a 150 mm f/8 Newtonian: the paraboloid at 1300, a 42.4 mm flat at 45°, 1030 mm in front of it
const newt = (extra = {}) => [star, { type: 'mirror', id: 'P', name: 'Primary', x: 1300, y: 0, angle: 180, length: 150, R: 2400, k: -1, ...extra.P },
  { type: 'mirror', id: 'D', name: 'Diagonal', x: 270, y: 0, angle: 45, length: 42.4, ...extra.D }];
const bench = els => { loadProject({ format: 'jekray', version: 1, name: 't', elements: els }); return { mirrors: ST.project.elements.filter(e => e.type === 'mirror'), srcs: ST.project.elements.filter(e => e.type === 'source') }; };
const design = mirrors => { const C = A.asmCheck(mirrors, {}); assert.ok(C.ok, C.why); const asm = { id: 'a', name: 'T', ref: C.ref, rev: C.rev }; return { C, asm, P: A.asmPrescription(asm, mirrors) }; };
const mtf = (P, deg, arcsec, dir) => { const S = E.lensSystem(P, 550, { epd: 150 }); return LA.mtfAt([S], [1], 8, deg, (206265 / 1200) / arcsec, dir || 'T', 128); };

test('a Newtonian on a bench is an assembly: the primary, then the diagonal, the diagonal’s back passed on the way in', () => {
  const { mirrors, srcs } = bench(newt());
  for (const order of [mirrors, mirrors.slice().reverse()]) {
    const C = A.asmCheck(order, { sources: srcs });
    assert.ok(C.ok, C.why);
    assert.deepEqual(C.order, ['P', 'D'], 'in the light’s order, whichever was picked first');
    assert.deepEqual(C.passes, [{ id: 'D', before: 'P' }]);
  }
  const { P } = design(mirrors);
  assert.equal(P.surfaces.length, 2);
  const sh = P.surfaces[0].shade;
  assert.ok(sh && sh.length === 1 && sh[0].id === 'D' && Math.abs(sh[0].back - 1030) < 1e-9 && Math.abs(Math.abs(sh[0].phi) - Math.PI / 4) < 1e-9, JSON.stringify(sh));
  assert.ok(Math.abs(P.gaps[0] - 1030) < 1e-9 && Math.abs(Math.abs(P.surfaces[1].tilt[0]) - Math.PI / 4) < 1e-9);
  const S = E.lensSystem(P, 550, { epd: 150 });
  assert.ok(Math.abs(S.par.efl - 1200) < 1e-9 && Math.abs(S.par.bfl - 170) < 1e-9, S.par.efl + ', ' + S.par.bfl);
  const sp = E.spotOf(S, 0, E.pupilGrid(21));
  assert.ok(sp.rms < 1e-9, 'a paraboloid images a star on its axis to a point: ' + sp.rms);
});

test('the diagonal shades the light as the disc it is: the same contrast as the design written by hand, less than with no diagonal, and following its width', () => {
  const { mirrors } = bench(newt());
  const { P } = design(mirrors);
  const surf = x => ({ R: null, k: 0, a2: 0, A: [], odd: null, ...x });
  const prim = x => surf({ R: -2400, k: -1, semi: 75, mirror: true, stop: true, ...x }), flat = surf({ semi: 21.2, mirror: true, tilt: [-Math.PI / 4, 0], from: { id: 'D', i: 0 } });
  const hand = { surfaces: [prim({ shade: [{ id: 'D', back: 1030, phi: Math.PI / 4, r: 21.2 }] }), flat], gaps: [1030], materials: [{ glass: 'AIR' }], stopIndex: 0 };
  const clear = { surfaces: [prim({}), flat], gaps: [1030], materials: [{ glass: 'AIR' }], stopIndex: 0 };
  for (const as of [3, 2, 1.5]) {
    const b = mtf(P, 0, as), h = mtf(hand, 0, as), c = mtf(clear, 0, as);
    assert.ok(Math.abs(b - h) < 1e-9, as + '": the bench’s ' + b + ' against by hand ' + h);
    assert.ok(b < c - 0.02, as + '": ' + b + ' shaded against ' + c + ' clear');
  }
  // seen along the axis the tilted disc is 15 mm in the plane of the fields and 21.2 mm out of it: detail across the
  // narrow way loses less than a round shadow of 21.2 mm would cost, and more than one of 15 mm
  const round = r => ({ surfaces: [prim({ obs: r }), flat], gaps: [1030], materials: [{ glass: 'AIR' }], stopIndex: 0 });
  const t = mtf(P, 0, 2, 'T');
  assert.ok(t < mtf(round(15), 0, 2) + 1e-6 && t > mtf(round(21.2), 0, 2) - 1e-6, t + ' between ' + mtf(round(21.2), 0, 2) + ' and ' + mtf(round(15), 0, 2));
  // a smaller diagonal, typed as its clear radius in the design: its shadow goes with it (17 mm still takes the whole
  // cone, 15 mm across at 45°; at 12 mm it would cut the cone itself, and the contrast falls again)
  const P2 = JSON.parse(JSON.stringify(P)); P2.surfaces[1].semi = 17;
  assert.ok(mtf(P2, 0, 2) > mtf(P, 0, 2) + 0.01, 'a 34 mm diagonal: ' + mtf(P2, 0, 2) + ' against ' + mtf(P, 0, 2));
  const P3 = JSON.parse(JSON.stringify(P)); P3.surfaces[1].semi = 12;
  assert.ok(mtf(P3, 0, 2) < mtf(P2, 0, 2) - 0.01, 'a 24 mm diagonal cuts the cone: ' + mtf(P3, 0, 2));
  // off the axis the shadow moves across the mirror: not the same as a hole in the primary
  assert.ok(Math.abs(mtf(P, 0.4, 2) - mtf(P, 0, 2)) > 1e-3);
  // the ray up the axis meets the diagonal's back
  const S = E.lensSystem(P, 550, { epd: 150 }), R = E.rayAt(S, 0, 0, 0);
  assert.ok(!R || R[7] !== 0, 'the axial ray is stopped');
});

test('a Cassegrain: the secondary passed, a hole through the primary, the light out through it', () => {
  // primary f = 400 (R 800) at x = 500 facing back along the light, a 40 mm hole; a convex secondary (f = -140) 300 mm in
  // front, 100 mm short of the prime focus, which it sends on to 350 mm behind itself: 50 mm behind the primary
  const { mirrors, srcs } = bench([star, { type: 'mirror', id: 'P', name: 'Primary', x: 500, y: 0, angle: 180, length: 150, R: 800, k: -1, hole: 40 },
    { type: 'mirror', id: 'M2', name: 'Secondary', x: 200, y: 0, angle: 0, length: 44, R: -280, k: -2 }]);
  const C = A.asmCheck(mirrors.slice().reverse(), { sources: srcs });
  assert.ok(C.ok, C.why);
  assert.deepEqual(C.order, ['P', 'M2']); assert.deepEqual(C.passes, [{ id: 'M2', before: 'P' }]);
  const { P, asm } = design(mirrors);
  assert.ok(Math.abs(P.surfaces[0].hole - 20) < 1e-9 && Math.abs(P.surfaces[0].obs - 20) < 1e-9, 'the hole, as a radius');
  assert.ok(Math.abs(P.surfaces[0].shade[0].back - 300) < 1e-9 && Math.abs(Math.sin(P.surfaces[0].shade[0].phi)) < 1e-9, 'the secondary square to the axis, 300 mm before');
  const S = E.lensSystem(P, 550, { epd: 150 });
  assert.ok(Math.abs(S.par.bfl - 350) < 1e-6, 'the focus 50 mm behind the primary: ' + S.par.bfl);
  const sp = E.spotOf(S, 0, E.pupilGrid(21));
  assert.ok(isFinite(sp.rms) && sp.rms < 5, 'light reaches the image: ' + sp.rms);
  // the hole typed in the design goes back to the part, as a diameter; so does a mirror's width
  const P2 = JSON.parse(JSON.stringify(P)); P2.surfaces[0].hole = 25; P2.surfaces[0].obs = 25; P2.surfaces[1].semi = 18;
  A.asmApply(asm, P2, mirrors);
  assert.equal(mirrors.find(e => e.id === 'P').hole, 50); assert.equal(mirrors.find(e => e.id === 'M2').length, 36);
  P2.surfaces[0].hole = 0; delete P2.surfaces[0].obs; A.asmApply(asm, P2, mirrors);
  assert.equal(mirrors.find(e => e.id === 'P').hole, undefined);
});

test('a mirror that never faces the light is still refused, and said to be', () => {
  const { mirrors, srcs } = bench(newt({ P: { angle: 0 } }));           // the primary with its back to the star
  const C = A.asmCheck(mirrors, { sources: srcs, ref: 'P', rev: true });
  assert.ok(!C.ok && /faces away from the light/.test(C.why), JSON.stringify(C));
});

test('a mirror inserted in the design: a primary alone given a fold is a Newtonian, the new part where the fold puts it', async () => {
  const LD = await import('../../src/engines/lens-design.js');
  loadProject({ format: 'jekray', version: 1, name: 't', elements: [star, { type: 'mirror', id: 'P', name: 'Primary', x: 1300, y: 0, angle: 180, length: 150, R: 2400, k: -1, group: 'g1' }],
    assemblies: [{ id: 'g1', name: 'Scope', ref: 'P' }] });
  const asm = ST.project.assemblies[0];
  const P = LD.designPrescription(asm);
  const el = LD.insertMirror(asm, P, undefined, 'fold');
  assert.ok(el && typeof el === 'object', String(el));
  const P2 = LD.designPrescription(asm);
  assert.equal(P2.surfaces.length, 2);
  assert.ok(P2.surfaces[1].mirror && Math.abs(Math.abs(P2.surfaces[1].tilt[0]) - Math.PI / 4) < 1e-9 && Math.abs(P2.gaps[0] - 900) < 1e-6, JSON.stringify([P2.surfaces[1].tilt, P2.gaps]));
  const S = E.lensSystem(P2, 550, { epd: 150 });
  assert.ok(Math.abs(S.par.efl - 1200) < 1e-6 && Math.abs(S.par.bfl - 300) < 1e-6, S.par.efl + ', ' + S.par.bfl);
  // on the bench: 900 mm back along the axis from the primary, turned to send the light across the bench
  const m = ST.project.elements.find(e => e.id === el.id);
  assert.ok(Math.abs(m.x - 400) < 1e-6 && Math.abs(m.y) < 1e-6 && Math.abs(Math.abs(((m.angle % 180) + 180) % 180 - 90) - 45) < 1e-6, m.x + ', ' + m.y + ', ' + m.angle);
  // and it is in the light on the way in: the design knows its shadow
  assert.ok(P2.surfaces[0].shade && P2.surfaces[0].shade[0].id === el.id && Math.abs(P2.surfaces[0].shade[0].back - 900) < 1e-6, JSON.stringify(P2.surfaces[0].shade));
});

test('an elliptical diagonal, root 2 times as wide as it is high, shades a round disc of the light', () => {
  const { mirrors } = bench(newt({ D: { height: 30 } }));            // 42.4 wide across the bench, 30 high
  const { P, asm } = design(mirrors);
  assert.ok(Math.abs(P.surfaces[1].semiX - 15) < 1e-9, 'its half-height in the design');
  const surf = x => ({ R: null, k: 0, a2: 0, A: [], odd: null, ...x });
  const round = { surfaces: [surf({ R: -2400, k: -1, semi: 75, mirror: true, stop: true, obs: 15 }), surf({ semi: 21.2, mirror: true, tilt: [-Math.PI / 4, 0] })], gaps: [1030], materials: [{ glass: 'AIR' }], stopIndex: 0 };
  for (const as of [3, 2, 1.5]) for (const dir of ['T', 'S']) assert.ok(Math.abs(mtf(P, 0, as, dir) - mtf(round, 0, as, dir)) < 2e-3, as + '" ' + dir + ': ' + mtf(P, 0, as, dir) + ' against a round 30 mm shadow’s ' + mtf(round, 0, as, dir));
  // and it still takes the whole cone (10.6 mm across at the diagonal): the image is the paraboloid's
  const S = E.lensSystem(P, 550, { epd: 150 }), sp = E.spotOf(S, 0, E.pupilGrid(21));
  assert.ok(sp.rms < 1e-9);
  // written back, the part keeps its height; made as high as wide in the design, it is a round disc again
  A.asmApply(asm, P, mirrors);
  assert.equal(mirrors.find(e => e.id === 'D').height, 30);
  const P2 = JSON.parse(JSON.stringify(P)); P2.surfaces[1].semiX = P2.surfaces[1].semi; A.asmApply(asm, P2, mirrors);
  assert.equal(mirrors.find(e => e.id === 'D').height, undefined);
});

test('an eyepiece lens put close beside the diagonal, within the incoming beam’s width of the tube’s axis, is on the folded run, not the tube’s', () => {
  const { mirrors, srcs } = bench([...newt({ D: { height: 30 } }), { type: 'lens', id: 'E', name: 'Eyepiece', x: 270, y: 6, angle: 90, diameter: 30, surfaces: [{ R: 40 }, { R: -40 }], gaps: [2], materials: [{ glass: 'N-BK7' }] }]);
  const all = ST.project.elements.filter(e => e.type !== 'source');
  const C = A.asmCheck(all, { sources: srcs, ref: 'P' });
  assert.ok(C.ok, C.why);
  assert.deepEqual(C.order, ['P', 'D', 'E']);
  // turned to face along the tube it is on no run at all, and is refused as facing another way
  all.find(e => e.id === 'E').angle = 0; all.find(e => e.id === 'E').y = 40;
  const C2 = A.asmCheck(all, { sources: srcs, ref: 'P' });
  assert.ok(!C2.ok, JSON.stringify(C2));
});

test('image simulation takes a design folded by a flat mirror: a Newtonian’s picture is the unfolded telescope’s', async () => {
  const IM = await import('../../src/engines/lens-imsim.js');
  const surf = x => ({ R: null, k: 0, a2: 0, A: [], odd: null, ...x }), prim = x => surf({ R: -2400, k: -1, semi: 75, mirror: true, stop: true, ...x });
  const cond = A.normCond({ aperture: { kind: 'epd', v: 150 }, fields: [{ deg: 0 }, { deg: 0.25 }], waves: [{ nm: 550 }] });
  const flat = surf({ semi: 21.2, semiX: 15, mirror: true, tilt: [-Math.PI / 4, 0], fold: -Math.PI / 4, from: { id: 'D', i: 0 } });
  const newtP = { surfaces: [prim({ shade: [{ id: 'D', back: 1030, phi: Math.PI / 4, r: 21.2 }] }), flat], gaps: [1030], materials: [{ glass: 'AIR' }], stopIndex: 0, image: 170 };
  const unfP = { surfaces: [prim({ obs: 15 })], gaps: [], materials: [], stopIndex: 0, image: 1200 };
  assert.ok(IM.imsimTraceable(newtP) && IM.imsimTraceable(unfP));
  // a fold with an error added to it, a curved mirror tilted, a lens decentred: not round about the axis
  assert.ok(!IM.imsimTraceable({ surfaces: [prim({}), Object.assign({}, flat, { dtilt: [0.001, 0] })] }));
  assert.ok(!IM.imsimTraceable({ surfaces: [prim({ tilt: [0.01, 0] })] }));
  assert.ok(!IM.imsimTraceable({ surfaces: [surf({ R: 50, semi: 10, dec: [0, 0.2, 0] })] }));
  // a disc with two bands across it, not the same top and bottom, through each
  const W = 48, ch = [0, 1, 2].map(() => new Float32Array(W * W));
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const x = (i - 23.5) / 20, y = (j - 23.5) / 20, v = x * x + y * y < 1 ? (Math.abs(y - 0.2) < 0.08 || Math.abs(y + 0.3) < 0.08 ? 0.5 : 1) : 0; for (const c of ch) c[j * W + i] = v; }
  const run = P => { const pl = IM.imsimPlan(LA.anaSystems({ cond }, P), { w: W, h: W, ch }, { mode: 'whole' }); for (let n = 0; n < 1e6 && !pl.next(); n++); return pl.result().ch[1]; };
  const a = run(unfP), b = run(newtP);
  let d = 0, top = 0; for (let i = 0; i < a.length; i++) { d = Math.max(d, Math.abs(a[i] - b[i])); top = Math.max(top, a[i]); }
  assert.ok(top > 0.9 && d < 0.03, 'the two pictures differ by up to ' + d);
});
