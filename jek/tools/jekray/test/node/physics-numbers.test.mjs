/* Figures the user simulator's visits found wrong (test/usersim/USERSIM-BUGS.md), each held against one worked out another
   way: a closed form, the same bench turned about its beam, or another light model known to be right. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const ST = await import('../../src/state/project.js');
const TRACE = await import('../../src/engines/trace.js');
const { refIndex } = await import('../../src/core/glass.js');
const { faceArrivals, detectorReading, notRead } = await import('../../src/engines/fibre-face.js');

const { screenStats } = await import('../../src/engines/screen-stats.js');
const { aberrations, diffraction } = await import('../../src/engines/pd-cavity.js');
const { pdSignal } = await import('../../src/engines/detector.js');

const load = (elements, more) => { loadProject({ format: 'jekray', version: 1, name: 'numbers', elements, ...more }); TRACE.setLastTraceKey(null); TRACE.traceScene(); return TRACE.lastTrace; };
const byId = id => ST.project.elements.find(e => e.id === id);
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b} (within ${tol})`);
// the opening bench without its fold: a beam of 5 mm radius, an f = 50 mm lens, a screen at its focus
const SRC = { type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 632.8, width: 10, rays: 15, pattern: 'hex', gauss: true, w0: 5, z0: 0 };
const LENS = { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] };
const SCREEN = { type: 'screen', id: 'D', name: 'D', x: 51.2, y: 0, angle: 180, length: 12 };
const GAUSS = { light: { rays: false, envelope: true, field: false } }, RAYS = { light: { rays: true, envelope: false, field: false } }, FIELD = { light: { rays: false, envelope: false, field: true } };

/* The bench turned a quarter turn about its beam is the same bench: a part moved up is the part moved across, with the
   polarisation turned too (s, out of the bench plane, for p, in it) and a cylinder's power in the plane for out of it. */
test('a part off the beam’s height bends and splits a beam as the same part moved across it does', () => {
  const parts = {
    'biconvex lens': () => LENS,
    'asphere': () => ({ ...LENS, surfaces: [{ R: 40, k: -1, A: [1e-6] }, { R: -80 }] }),
    'biconcave lens': () => ({ ...LENS, surfaces: [{ R: -60 }, { R: 60 }] }),
    'cylinder': up => ({ ...LENS, cyl: up ? 'out' : 'plane' }),
    'strong lens': () => ({ ...LENS, diameter: 9.8, surfaces: [{ R: 5.2 }, { R: -30 }], gaps: [5] }),
    'concave mirror': () => ({ type: 'mirror', id: 'L', name: 'L', x: 0, y: 0, angle: 180, length: 25.4, R: -80 }),
  };
  for (const [name, make] of Object.entries(parts)) for (const w0 of [0.5, 3]) for (const d of [0.2, 0.5, 2, 4]) {
    const beams = up => {
      const T = load([{ ...SRC, w0, pol: up ? 'p' : 's' }, { ...make(up), y: up ? 0 : d, z: 75 + (up ? d : 0) }, { ...SCREEN, ...(name === 'concave mirror' ? { x: -50, angle: 0 } : null), length: 1000 }], GAUSS);
      return T.beams.map(b => ({ end: b.endEl, w: b.w, at: up ? b.z0 + (b.d3 ? b.d3[2] * b.len3 : (b.uz || 0) * b.len) - 75 : b.y0 + b.dy * b.len }));
    };
    const a = beams(false), b = beams(true), what = `${name}, w ${w0} mm, ${d} mm off`;
    assert.deepEqual(b.map(q => q.end), a.map(q => q.end), what + ': the same beams');
    // (beams that end on nothing are drawn to an arbitrary length)
    a.forEach((q, i) => { near(b[i].w, q.w, 2e-4, what + ', beam ' + i + '’s power'); if (q.end) near(b[i].at, q.at, 1e-4 * (1 + Math.abs(q.at)), what + ', where beam ' + i + ' lands'); });
  }
});

test('a lens a little off the beam’s height still focuses it: its spot moves down with the lens and keeps its light', () => {
  const at = o => { load([SRC, { ...LENS, ...o }, SCREEN], GAUSS); const A = faceArrivals(byId('D')); assert.equal(A.length, 2, 'the source’s two polarisations, once each'); return A[0]; };
  const c = at({}), z = at({ z: 74.5 });
  near(z.v0, -0.5, 2e-3, 'the spot follows the lens');
  near(z.J[0] ** 2 + z.J[2] ** 2, c.J[0] ** 2 + c.J[2] ** 2, 1e-4, 'with the same power');
});

test('a polarised beam off a lens’s middle loses at its face what Fresnel gives, above it as beside it', () => {
  // a thin beam 4 mm off the middle of a face of 5.2 mm radius: it meets it at asin(4 / 5.2)
  const n = refIndex({ glass: 'N-BK7' }, 632.8), i = Math.asin(4 / 5.2), t = Math.asin(Math.sin(i) / n);
  const Ts = 1 - (Math.sin(i - t) / Math.sin(i + t)) ** 2, Tp = 1 - (Math.tan(i - t) / Math.tan(i + t)) ** 2;
  // (s is up, out of the bench: across the plane of incidence of a lens beside the beam, in that of one above it)
  for (const [up, pol, T] of [[false, 's', Ts], [false, 'p', Tp], [true, 's', Tp], [true, 'p', Ts]]) {
    const L = load([{ ...SRC, w0: 0.15, pol }, { ...LENS, diameter: 9.8, surfaces: [{ R: 5.2 }, { R: -30 }], gaps: [5], y: up ? 0 : 4, z: 75 + (up ? 4 : 0) }, SCREEN], GAUSS);
    near(L.beams[1].w, T, 5e-3, `the lens ${up ? 'above' : 'beside'} the beam, polarised ${pol}`);
  }
});

/* ---------- a detector in Rays ---------- */
const DET = { type: 'detector', id: 'D', name: 'D', x: 51.2, y: 0, angle: 180, length: 12 };
test('in Rays a detector reads one unpolarised laser along one path, and refuses only the same light by two', () => {
  // two faces of N-BK7 met nearly square: (1 - R)² of the milliwatt sent
  const n = refIndex({ glass: 'N-BK7' }, 632.8), T = (1 - ((n - 1) / (n + 1)) ** 2) ** 2;
  for (const pol of [undefined, 'p']) {
    load([{ ...SRC, power: 1, pol }, LENS, DET], RAYS);
    const r = detectorReading(byId('D'));
    assert.ok(!r.refused, `polarised ${pol}: ${r.refused}`);
    near(r.mw, T, 1e-3, 'what gets through the lens');
  }
  // a Mach-Zehnder's two arms brought back together: each half of the light by two paths, whatever its polarisation
  const cube = (id, x, y) => ({ type: 'cube', id, name: id, x, y, angle: 0, size: 12.7 });
  const mir = (id, x, y) => ({ type: 'mirror', id, name: id, x, y, angle: id === 'M1' ? 135 : -45, length: 25 });
  for (const pol of [undefined, 'p']) {
    load([{ ...SRC, width: 2, w0: 1, pol }, cube('B1', 0, 0), mir('M1', 50, 0), mir('M2', 0, 50), cube('B2', 50, 50), { ...DET, x: 100, y: 50 }], RAYS);
    const paths = new Set(TRACE.lastTrace.screens.D.map(t => t.path)).size;
    assert.equal(paths, 2, 'both arms land on it');
    assert.match(detectorReading(byId('D')).refused || '', /by 2 paths/);
  }
});

/* ---------- a small spot among wide light ---------- */
/* A Gaussian of radius w sends 1 - exp(-2 r²/w²) of its light within r. A lens narrower than the beam focuses that share
   (less its faces' loss) to a point; the rest goes round, and what of it lands on a disc is the ring from the lens's rim
   to the disc's. */
const within = r => 1 - Math.exp(-2 * r * r / 25);
const FACES = (1 - ((refIndex({ glass: 'N-BK7' }, 632.8) - 1) / (refIndex({ glass: 'N-BK7' }, 632.8) + 1)) ** 2) ** 2;
test('a focus of micrometres is counted whole on a detector and a screen that also catch the light that went round the lens', () => {
  for (const [light, tol, name] of [[GAUSS, 2e-3, 'Gaussian beams'], [FIELD, 0.012, 'the diffracted field']]) for (const D of [10, 15]) for (const L of [0.2, 3.6, 12]) {
    // (the field's edges bend a little of its light past the disc's rim: a hundredth)
    load([SRC, { ...LENS, diameter: D }, { ...DET, length: L }], light);
    near(detectorReading(byId('D')).mw, FACES * within(D / 2) + Math.max(0, within(L / 2) - within(D / 2)), tol + (light === FIELD && L < 1 ? 0.005 : 0), `${name}, a lens ${D} mm across, a detector ${L} mm`);
  }
  // a screen is square: over it all, 12 mm across, erf(√2 6/5)² of the beam, less what the lens took
  const square = 0.9836905 ** 2;       // erf(1.697056)
  for (const D of [10, 15]) {
    load([SRC, { ...LENS, diameter: D }, SCREEN], GAUSS);
    const S = screenStats(byId('D'));
    // (the lens 15 mm across is wider than the screen: what went round it lands in the screen's corners)
    const round = D === 10 ? square - within(5) : cornersPast(7.5);
    near(S.power, FACES * within(D / 2) + round, 2e-3, `the screen’s power, lens ${D} mm`);
    near(S.profile.binC.reduce((a, b) => a + b, 0), S.power, 1e-6, 'and its profile holds it all');
  }
  function cornersPast(r) {
    let s = 0; const N = 600, d = 12 / N;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = -6 + (i + 0.5) * d, y = -6 + (j + 0.5) * d; if (x * x + y * y > r * r) s += Math.exp(-2 * (x * x + y * y) / 25); }
    return s * d * d * 2 / (Math.PI * 25);
  }
});

test('a line’s own spot on a screen is the same whether other colours land there too', () => {
  const spot = nms => { load([{ ...SRC, lines: nms }, LENS, SCREEN], GAUSS); return screenStats(byId('D')).perNm.find(q => Math.abs(q.nm - 632.8) < 1e-9).rms; };
  const alone = spot(undefined);
  near(alone * 1e3, 1.129, 0.002, 'the 632.8 nm spot alone (µm)');
  load([SRC, LENS, { ...SCREEN, binWidth: 6 }], GAUSS);
  near(screenStats(byId('D')).rms / alone, 1, 0.01, 'and however wide the screen’s bins');
  near(spot([450, 486, 530, 580, 610, 656]) / alone, 1, 0.01, 'and among seven');
});

test('two lasers’ beat note counts their focus among the light that went round the lens', () => {
  // two of 1 mW, 7.5 MHz apart, one beam on the other: 2 √(P₁ P₂) of what each puts on the disc
  const P = FACES * within(5) + within(6) - within(5);
  load([{ ...SRC, pol: 'p', power: 1 }, { ...SRC, id: 'S2', name: 'S2', pol: 'p', power: 1, wavelength: 632.80001 }, { ...LENS, diameter: 10 }, DET], GAUSS);
  const t = pdSignal(byId('D')).tones;
  assert.equal(t.length, 1, 'one beat note');
  near(t[0].amp, 2 * P, 6e-3, 'its amplitude (mW)');
});

/* ---------- the peak irradiance in the diffracted field ---------- */
test('the peak irradiance is all the light’s at the brightest point, whatever the source’s polarisation', () => {
  // a weak lens and a beam well inside it: the focus is a Gaussian, 2 P / (π w²) at its middle, w = λ f / (π w₀)
  const S = { ...SRC, w0: 0.5, width: 1, power: 1 }, bench = (src, more = []) => load([src, ...more, { ...LENS, surfaces: [{ R: 515 }, { R: -515 }] }, { ...SCREEN, x: 501 }], FIELD);
  const peak = () => diffraction(byId('D')).peak;
  bench({ ...S, pol: 'p' });
  // (its radius where the screen stands, from the beam the tracer carries there: ABCD, not the field)
  const b = TRACE.lastTrace.beams.find(q => q.endEl === 'D'), zR = b.qi, z = b.qr + b.len, w = Math.sqrt(0.6328e-3 / Math.PI * (zR + z * z / zR)), one = peak();
  near(one / (2 * FACES / (Math.PI * w * w)), 1, 0.01, 'one polarisation against the Gaussian beam’s 2P/πw²');
  bench(S);
  near(peak() / one, 1, 1e-3, 'unpolarised against polarised');
  // the same power in two lines a hair apart, and in two lasers of half as much each: per unit of the light sent
  bench({ ...S, pol: 'p', lines: [632.801] });
  near(peak() / one, 1, 2e-3, 'two lines');
  bench({ ...S, pol: 'p' }, [{ ...S, id: 'S2', name: 'S2', pol: 'p', wavelength: 632.801 }]);
  near(peak() / one, 2, 4e-3, 'a second laser of the same power, per unit of the first’s');
});

test('the diffraction figures know one unpolarised source’s two halves from two beams', () => {
  const D = (...src) => { load([...src, LENS, SCREEN], FIELD); return diffraction(byId('D')); };
  assert.equal(D(SRC).unpol, 'S');
  assert.equal(D({ ...SRC, pol: 'p' }).unpol, undefined);
  assert.equal(D({ ...SRC, pol: 'p' }, { ...SRC, id: 'S2', name: 'S2', pol: 's' }).unpol, undefined, 'two sources are two sources');
});

/* ---------- a screen's share of the light ---------- */
test('a screen’s share of the light is of all its sources send, in every light model', () => {
  const pct = (els, light) => { load(els, light); return light === FIELD ? 100 * diffraction(byId('D')).power : screenStats(byId('D')).powerPct; };
  // seven lines share the laser's power; each loses at the lens's faces what its own index gives
  const nms = [632.8, 450, 486, 530, 580, 610, 656], T = nms.reduce((a, nm) => { const n = refIndex({ glass: 'N-BK7' }, nm); return a + (1 - ((n - 1) / (n + 1)) ** 2) ** 2 / nms.length; }, 0);
  const seven = [{ ...SRC, lines: nms.slice(1) }, LENS, SCREEN];
  for (const [name, light] of Object.entries({ RAYS, GAUSS, FIELD })) near(pct(seven, light), 100 * T, 0.15, name + ', seven lines');
  assert.equal(screenStats(byId('D')).roundTrip, null, 'seven lines’ optical paths are no cavity’s round trips');
  // a line stopped on the way (a filter's) is still light its source sends
  const cut = [{ ...SRC, lines: [450] }, { type: 'filter', id: 'F', name: 'F', x: -20, y: 0, angle: 0, length: 25.4, ftype: 'longpass', edge: 550 }, LENS, SCREEN];
  near(pct(cut, GAUSS), pct(cut, RAYS), 0.3, 'one line of two let through: Gaussian beams against rays');
});

/* ---------- the Aberrations tab ---------- */
/* Seidel's sum for spherical aberration, W040 = -Σ A² h Δ(u/n) / 8, down a paraxial ray (object at infinity), in waves; and
   the lens's effective focal length off the same ray */
const seidel040 = (Rs, gap, n, h, lam) => {
  let u = 0, y = h, S = 0;
  [[Rs[0], 1, n], [Rs[1], n, 1]].forEach(([R, n1, n2], i) => {
    if (i) y += gap * u;
    const A = n1 * (y / R + u), u2 = (n1 * u - y * (n2 - n1) / R) / n2;
    S -= A * A * y * (u2 / n2 - u / n1);
    u = u2;
  });
  return { W: S / 8 / lam, f: -h / u };
};
test('the Aberrations tab gives the same figures whatever the source draws its rays in, and Seidel’s on axis', () => {
  const S = { ...SRC, width: 4 }, n = refIndex({ glass: 'N-BK7' }, 632.8), want = seidel040([51.5, -51.5], 3.6, n, 2, 632.8e-6);
  const screen = { ...SCREEN, x: 51.2, abN: 5, abAng: 1, abRays: 61 };
  const read = more => { load([{ ...S, ...more }, LENS, screen], RAYS); const was = JSON.stringify(byId('S')), A = aberrations(byId('D')); return { A, was, axis: A.fields[2] }; };
  const line = read({ pattern: 'line' });
  near(line.axis.poly[4] / want.W, 1, 0.02, 'W040 on axis (the lens’s third order, by hand)');
  for (const [name, more] of Object.entries({ hexapolar: { pattern: 'hex' }, grid: { pattern: 'grid' }, cross: { pattern: 'cross' }, round: { pattern: 'line', round: true },
    'a rolled source': { pattern: 'line', roll: 90 }, 'a source of an angular size': { pattern: 'line', angularSize: 0.5, angularRays: 5 } })) {
    const q = read(more);
    assert.deepEqual([q.axis.n, q.A.fields.map(f => f.ok)], [61, line.A.fields.map(f => f.ok)], name + ': the rays');
    near(q.axis.na, 2 / want.f, 2e-4, name + ': NA');
    near(q.axis.poly[4], line.axis.poly[4], 1e-6, name + ': W040');
    near(Math.abs(q.axis.poly[3]) + Math.abs(q.axis.poly[1]), 0, 1e-6, name + ': no odd term on axis');
    for (const k of ['W131', 'W020', 'W22T']) near(q.A.seidel[k], line.A.seidel[k], 1e-6, name + ': ' + k);
    assert.equal(JSON.stringify(byId('S')), q.was, name + ': the source is as it was');
  }
});

/* ---------- a detector that is not read ---------- */
test('a detector or a camera that reads nothing in Rays gives no figure, and says so', async () => {
  const { metricRaw, partHeadline } = await import('../../src/ui/optimise.js');
  // two paths of one laser, brought together on what reads them: rays carry no phase to add them with
  const cube = (id, x, y) => ({ type: 'cube', id, name: id, x, y, angle: 0, size: 25.4 }), mirror = (id, x, y, angle) => ({ type: 'mirror', id, name: id, x, y, angle, length: 40 });
  const bench = end => [{ ...SRC, width: 2, w0: 1, pol: 's' }, cube('B1', 0, 0), cube('B2', 100, 100), mirror('M1', 100, 0, 135), mirror('M2', 0, 100, -45), end];
  for (const [end, keys] of [[{ ...DET, x: 200, y: 100, length: 20 }, ['dmw', 'dvolt', 'dsnr']], [{ type: 'ccd', id: 'D', name: 'D', x: 200, y: 100, angle: 180 }, ['cmw', 'cmax', 'cwell', 'csnr']]]) {
    load(bench(end), RAYS);
    assert.match(notRead(byId('D')), /path/, 'not read: ' + end.type);
    for (const k of keys) assert.equal(metricRaw(byId('D'), k), null, end.type + ' ' + k);
    assert.equal(partHeadline(byId('D')), 'Not read in Rays: light of S reaches it by 2 paths, and rays carry no phase');
    load(bench(end), GAUSS);
    assert.ok(metricRaw(byId('D'), keys[0]) > 0, 'read with Gaussian beams');
    assert.match(partHeadline(byId('D')), /mW on i?t/);
  }
});

/* ---------- the Bench panel ---------- */
const { benchReadout } = await import('../../src/ui/readouts.js');
const benchRows = () => Object.fromEntries(benchReadout()[0]);
test('the Bench panel’s figures are the open tab’s: its own first source’s system, none on an empty tab', () => {
  const on = (bench, e) => ({ ...e, id: e.id + bench, name: e.name + bench, bench });
  const L100 = { ...LENS, surfaces: [{ R: 102.5 }, { R: -102.5 }] };
  const more = { ...GAUSS, benches: ['b1', 'b2', 'b3'].map(id => ({ id, name: id, view: { cx: 0, cy: 0, scale: 4 } })) };
  const els = [SRC, LENS, SCREEN].map(e => on('b1', e)).concat([{ ...SRC, pol: 's' }, L100].map(e => on('b2', e)));
  // a lens's focal length by the lensmaker's equation, its thickness in it
  const n = refIndex({ glass: 'N-BK7' }, 632.8), f = (R, t) => 1 / ((n - 1) * (2 / R - (n - 1) * t / (n * R * R)));
  const read = tab => { load(els, { ...more, tab }); return benchRows(); };
  near(parseFloat(read('b1')['System focal length']), f(51.5, 3.6), 0.02, 'the first tab');
  near(parseFloat(read('b2')['System focal length']), f(102.5, 3.6), 0.05, 'the second');
  assert.equal(benchRows()['Beams from sources'], '1');
  assert.deepEqual(read('b3'), {}, 'an empty tab');
  // the trace is one for every tab: opening another asks for no new one
  ST.project.tab = 'b1'; assert.equal(benchRows()['Beams from sources'], '2'); near(parseFloat(benchRows()['System focal length']), f(51.5, 3.6), 0.02, 'opened again');
});

test('a lens the light meets at an angle has its focal length named as the bench plane’s, which is Coddington’s', () => {
  const at = lens => { load([SRC, lens, SCREEN], GAUSS); const R = benchReadout(); return [Object.fromEntries(R[0]), R[1]]; };
  const n = refIndex({ glass: 'N-BK7' }, 632.8), i = 21.5 * Math.PI / 180, r = Math.asin(Math.sin(i) / n), thin = { ...LENS, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [0.6], angle: 21.5 };
  const [rows, note] = at(thin), f = 1 / ((n - 1) * 2 / 51.5), k = (n * Math.cos(r) - Math.cos(i)) / (n - 1);
  near(parseFloat(rows['System focal length, in the bench plane']), f * Math.cos(i) ** 2 / k, 0.3, 'Coddington, in the plane');
  assert.equal(rows['System focal length'], undefined); assert.match(note, new RegExp(LENS.name + ' is met at an angle'));
  // square on it is every plane's; a cylinder's is one plane's
  assert.ok(at(LENS)[0]['System focal length']); assert.doesNotMatch(at(LENS)[1], /bench plane/);
  assert.match(at({ ...LENS, cyl: 'plane' })[1], /is a cylinder/);
});

test('the Bench panel counts beams in Gaussian light, and reflections not followed apart from light below the floor', () => {
  const rows = (light, more) => { load([SRC, LENS, SCREEN], { ...light, ...more }); return benchRows(); };
  // two beams (s and p), each through two faces to the screen; a glass face reflects 4%, far above a floor of 0.1%
  const g = rows(GAUSS);
  assert.deepEqual([g['Beams from sources'], g['Beam segments'], g['Weak reflections not followed'], g['Dropped below the power floor']], ['2', '6', '4', '0']);
  assert.equal(g['Rays from sources'], undefined, 'no rays are traced: none counted');
  const n = TRACE.rayPattern(SRC, SRC.rays).length, r = rows(RAYS);
  assert.deepEqual([r['Rays from sources'], r['Weak reflections not followed'], r['Dropped below the power floor'], r['Beams from sources']], [String(n), String(4 * n), '0', undefined]);
  // followed, there is none left out; and a floor of 5% drops each of them
  assert.equal(rows(GAUSS, { ghosts: true })['Weak reflections not followed'], undefined);
  assert.equal(rows(GAUSS, { minPower: 5 })['Dropped below the power floor'], '4');
});

test('the Bench panel’s share absorbed in glass is Beer and Lambert’s in every light model', () => {
  const k = 1e-6, slab = { ...LENS, surfaces: [{ R: null }, { R: null }], gaps: [5], materials: [{ glass: 'Test', table: { wl: [0.4, 0.8], n: [1, 1], k: [k, k] } }] };
  const want = 100 * (1 - Math.exp(-4 * Math.PI * k / 632.8e-6 * 5));
  for (const [name, light] of Object.entries({ RAYS, GAUSS })) for (const pol of ['s', 'unpolarised']) {
    load([{ ...SRC, w0: 1, width: 2, power: 3, pol, lines: [532] }, slab], light);
    // (two lines, each its own absorption)
    near(parseFloat(benchRows()['Absorbed in glass']), (want + 100 * (1 - Math.exp(-4 * Math.PI * k / 532e-6 * 5))) / 2, 0.01, name + ' ' + pol);
  }
});

/* ---------- a screen's readout ---------- */
test('a screen’s power in mW is what lands on it, in Rays as with Gaussian beams, and its beams are counted as beams', () => {
  for (const pol of ['p', 'unpolarised']) for (const lines of [[], [450, 532]]) {
    const S = { ...SRC, pol, lines, power: 3 };
    const T = [632.8, ...lines].reduce((a, nm, i, L) => { const n = refIndex({ glass: 'N-BK7' }, nm); return a + (1 - ((n - 1) / (n + 1)) ** 2) ** 2 / L.length; }, 0);
    for (const [name, light] of Object.entries({ RAYS, GAUSS })) {
      load([S, LENS, SCREEN], light);
      const s = screenStats(byId('D')), k = lines.length + 1;
      near(s.mw, 3 * T, 0.005, `${name}, ${pol}, ${k} lines (mW)`);
      near(s.mw / 3 * 100, s.powerPct, 1e-6, 'and the share is of the same light');
      if (light === GAUSS) assert.deepEqual([s.beams, s.rays], [(pol === 'p' ? 1 : 2) * k, 0]); else assert.equal(s.beams, undefined);
    }
  }
});

test('the Bench panel names a glass the light meets outside its range, and the parts made of it', () => {
  const row = (nm, more = []) => { load([{ ...SRC, wavelength: nm }, LENS, ...more, SCREEN], GAUSS); return benchRows()['Outside N-BK7\u2019s range']; };
  assert.equal(row(632.8), undefined);
  assert.match(row(100), /^100 nm: its formula is fitted over .*extrapolated \(L\)$/);
  assert.match(row(100, [{ ...LENS, id: 'L2', name: 'L2', x: 20 }]), /\(L, L2\)$/, 'one row for one glass');
  assert.match(benchRows()['N-BK7\u2019s absorption'], /^100 nm: none held \(its maker.s table runs 300.2500 nm\).*\(L, L2\)$/);
  // a lens no light reaches changes no figure
  assert.match(row(100, [{ ...LENS, id: 'L2', name: 'L2', x: 20, y: 200 }]), /\(L\)$/);
});

/* A source narrowed to a point on the way to being a point source: with no divergence yet nothing fixes its waist
   (it became lam/(pi 1e-9), 201 m); then its divergence alone does, w0 = lam/(pi tan(half)). */
test('a beam width of 0 leaves the waist alone until there is a divergence, which then sets it', async () => {
  const { setParam } = await import('../../src/state/params.js');
  load([{ ...SRC, width: 4, w0: 2, divergence: 0 }], GAUSS);
  const s = byId('S');
  setParam(s, 'width', 0);
  near(s.w0, 2, 1e-9, 'the waist at width 0');
  setParam(s, 'divergence', 4);
  near(s.w0, 632.8e-6 / (Math.PI * Math.tan(2 * Math.PI / 180)), 1e-9, 'the waist of 4 degrees');
});

/* Moving one arm of a Michelson left the mean optical path in Rays where it was: only each ray's shortest way was in it
   (SP-222). Worked out: 60 in, twice each arm, 45 out, and 25.4 mm of glass where there was air; the arms bring equal power. */
test('the mean optical path at a Michelson’s port is over both arms, in rays and in Gaussian beams', () => {
  for (const [what, mode] of [['rays', RAYS], ['beams', GAUSS]]) for (const arm of [45, 50, 55, 80]) {
    load([{ ...SRC, width: 2, w0: 1, rays: 3, pattern: 'line' }, { type: 'cube', id: 'B', name: 'B', x: 0, y: 0, angle: 0, size: 12.7, reflect: 50, coat: { mode: 'custom', R: 0 } },
      { type: 'mirror', id: 'M', name: 'M', x: arm, y: 0, angle: 180, length: 25, reflect: 100 }, { type: 'mirror', id: 'F', name: 'F', x: 0, y: 50, angle: -90, length: 25, reflect: 100 },
      { type: 'screen', id: 'D', name: 'D', x: 0, y: -45, angle: 90, length: 20 }], mode);
    const st = screenStats(byId('D'));
    near(st.oplMean, 60 + arm + 50 + 45 + 25.4 * (refIndex({ glass: 'N-BK7' }, 632.8) - 1), 2e-3, what + ', an arm of ' + arm);
    if (mode === RAYS) { near(st.wfPV, 0, 1e-9, 'a flat wavefront'); near(st.wfRMS, 0, 1e-9, 'a flat wavefront'); }
  }
});
