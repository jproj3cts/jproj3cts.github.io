/* A lens's spot in the diffracted field against a ray trace and a diffraction integral of its own, written here from Snell's
   law and Sellmeier's formula alone; the light within a radius against a Gaussian's closed form; and the system's focal
   length against f1 f2 / (f1 + f2 - d). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';
const E = await engine();                                       // first: the page's stand-ins, then the modules in order
const PC = await import('../../src/engines/pd-cavity.js');
const { besselJ0 } = await import('../../src/core/special.js');

const near = (got, want, rel, msg) => assert.ok(Math.abs(got - want) <= rel * Math.abs(want), msg + ': ' + got + ', ' + want + ' expected');
function open(model, elements) {
  E.EL.loadProject(JSON.parse(JSON.stringify({ format: 'jekray', version: 1, light: { rays: model === 'rays', envelope: model === 'gauss', field: model === 'field' }, elements })));
  E.TRACE.setLastTraceKey(null); E.TRACE.traceScene(); PC.popScreenCache.clear();
  return { el: id => E.ST.project.elements.find(e => e.id === id), T: E.TRACE.lastTrace };
}
const laser = o => ({ type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 632.8, width: 10, gauss: true, w0: 5, popN: 256, popSet: true, pol: 'p', pattern: 'hex', rays: 11, power: 1, ...o });
const singlet = { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] };
const screen = o => ({ type: 'screen', id: 'C', name: 'C', x: 51.2, y: 0, angle: 180, length: 25.4, ...o });

/* The spot on the axis of the opening bench's lens, R 51.5 / -51.5 mm, 3.6 mm of N-BK7, 51.2 mm on from its middle. Rays at
   heights h, bent by Snell's law; each one's path to the sphere about the point on the screen; and the light at a radius from
   the integral of A exp(ikW) J0(k r sin u) sin u du, A set by the energy between neighbouring rays. */
function spot(w) {
  const lam = 632.8e-6, k = 2 * Math.PI / lam, L2 = 0.6328 ** 2, R = 51.5, t = 3.6, zs = 51.2, Rf = zs - t / 2, N = 12000, dh = 12 / N;
  const n = Math.sqrt(1 + 1.03961212 * L2 / (L2 - 0.00600069867) + 0.231792344 * L2 / (L2 - 0.0200179144) + 1.01046945 * L2 / (L2 - 103.560653));
  const H = [], W = [], si = [];
  for (let i = 0; i <= N; i++) {
    const h = 1e-6 + i * dh, z1 = -t / 2 + R - Math.sqrt(R * R - h * h), a = Math.asin(h / R), th = a - Math.asin(Math.sin(a) / n);
    const dz = Math.cos(th), dy = -Math.sin(th), c = t / 2 - R, b = (z1 - c) * dz + h * dy, s = -b + Math.sqrt(b * b - (z1 - c) ** 2 - h * h + R * R);
    const z2 = z1 + s * dz, y2 = h + s * dy, nz = (z2 - c) / R, ny = y2 / R, ci = dz * nz + dy * ny, g = Math.sqrt(1 - n * n * (1 - ci * ci)) - n * ci;
    const ez = n * dz + g * nz, ey = n * dy + g * ny, b2 = (z2 - zs) * ez + y2 * ey, r1 = -b2 - Math.sqrt(b2 * b2 - (z2 - zs) ** 2 - y2 * y2 + Rf * Rf);
    H.push(h); W.push(z1 + t / 2 + n * s + r1); si.push(Math.abs(y2 + r1 * ey) / Rf);
  }
  const at = r => {
    let re = 0, im = 0;
    for (let i = 1; i < N; i++) {
      const ds = (si[i + 1] - si[i - 1]) / 2, A = Math.sqrt(Math.exp(-2 * H[i] ** 2 / (w * w)) * H[i] * dh / (si[i] * ds) / Math.sqrt(1 - si[i] ** 2)) * si[i] * ds, p = k * (W[i] - W[0]), J = besselJ0(k * r * si[i]);
      re += A * J * Math.cos(p); im += A * J * Math.sin(p);
    }
    return (re * re + im * im) * (k * k) / (2 * Math.PI * w * w / 4);
  };
  return { at, glass: (1 - ((n - 1) / (n + 1)) ** 2) ** 2 };
}
const within = (D, r) => { const i = D.rho.findIndex(v => v > r), u = (r - D.rho[i - 1]) / (D.rho[i] - D.rho[i - 1]); return D.ee[i - 1] + u * (D.ee[i] - D.ee[i - 1]); };

test('a wide beam through a simple lens lands with the lens\'s own aberration in the field', () => {
  for (const w of [2, 5]) {
    const S = spot(w), peak = S.at(0) * S.glass;
    let half = 0; while (S.at(half) > S.at(0) / 2) half += 5e-5;
    const share = r => { let s = 0; const m = 200; for (let i = 0; i < m; i++) { const q = (i + 0.5) / m * r; s += S.at(q) * 2 * Math.PI * q * r / m; } return s; };
    for (const N of w === 5 ? [128, 256, 1024] : [256]) {
      const D = PC.diffraction(open('field', [laser({ w0: w, width: 2 * w, popN: N }), singlet, screen()]).el('C'));
      assert.equal(D.engine, 'round');
      assert.deepEqual(D.steep, [], 'no note that its aberration is left out');
      near(D.peak, peak, 0.015, 'w ' + w + ' at ' + N + ': the peak');
      near(D.fwhm, 2 * half, 0.05, 'the half width');
      for (const r of [0.005, 0.01, 0.02]) near(within(D, r), share(r), 0.02, 'w ' + w + ' at ' + N + ': the light within ' + 1e3 * r + ' um');
    }
  }
});

test('a glass rod with a round end, its beam followed past where 1024 points stop: the light leaves it where rays take it', async () => {
  // R 20 mm, 90 mm of N-BK7, w 4 mm: a focus inside with 10 mm of spherical aberration. Rays by Snell's law alone, each the
  // Gaussian's power at its height, counted in rings on the flat end
  const F = await import('../../src/engines/field.js'), BT = await import('../../src/engines/beam-tree.js'), w = 4, L2 = 0.6328 ** 2, M = 200000, dh = 12.6 / M;
  const n = Math.sqrt(1 + 1.03961212 * L2 / (L2 - 0.00600069867) + 0.231792344 * L2 / (L2 - 0.0200179144) + 1.01046945 * L2 / (L2 - 103.560653)), ends = [0, 0.2, 0.7, 1.5, 3], want = [0, 0, 0, 0];
  for (let i = 0; i < M; i++) {
    const h = (i + 0.5) * dh, a = Math.asin(h / 20), y = Math.abs(h - (90 - 20 + Math.sqrt(400 - h * h)) * Math.tan(a - Math.asin(h / 20 / n))), k = ends.findIndex(e => y < e) - 1;
    if (k >= 0) want[k] += 4 * h * dh / (w * w) * Math.exp(-2 * h * h / (w * w));
  }
  const { T } = open('field', [laser({ x: -100, w0: w, width: 2 * w, popN: 128 }), { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 25.4, gaps: [90], materials: [{ glass: 'N-BK7' }], surfaces: [{ R: 20 }, { R: null }] }]);
  const r = BT.popRun(T.beams, BT.popSources()), I = F.popIntensityAt(r.segs[r.segs.length - 1].F0);
  assert.deepEqual([...r.notes.steep], [], 'the grid follows it');
  want.forEach((v, k) => { let s = 0; const m = 1500, d = (ends[k + 1] - ends[k]) / m; for (let i = 0; i < m; i++) { const q = ends[k] + (i + 0.5) * d; s += I(q) * 2 * Math.PI * q * d; } near(s, v, 0.01, 'between ' + ends[k] + ' and ' + ends[k + 1] + ' mm'); });
});

test('where no grid can follow the lens, the field says which part it left out', () => {
  const ball = { type: 'lens', id: 'L', name: 'Ball', x: 0, y: 0, angle: 0, diameter: 25.4, gaps: [90], materials: [{ glass: 'N-BK7' }], surfaces: [{ R: 20 }, { R: null }] };
  assert.deepEqual(PC.diffraction(open('field', [laser({ x: -100, w0: 6, width: 12 }), ball, screen({ x: 100 })]).el('C')).steep, ['L']);
});

test('the radius that holds a share of a Gaussian beam is the closed form\'s, on any grid, round or not', () => {
  // 1 - exp(-2 r^2 / w^2) = f: 0.8971 w holds 80 %, 0.5887 w holds half
  const want = f => Math.sqrt(-Math.log(1 - f) / 2);
  for (const popModel of ['auto', '2d']) for (const popN of [128, 256, 512]) for (const x of [500, 60000]) {
    const D = PC.diffraction(open('field', [laser({ x: 0, w0: 0.5, width: 1, popN, popModel }), screen({ x, length: 400 })]).el('C')), w = D.wx, what = D.engine + ' at ' + popN + ', ' + x + ' mm: ';
    near(D.ee80 / w, want(0.8), 0.006, what + '80 %');
    near(D.ee50 / w, want(0.5), 0.012, what + '50 %');
    near(within(D, 0.1 * w), 1 - Math.exp(-0.02), 0.08, what + 'a tenth of w');
  }
});

test('a system\'s focal length has the closed form\'s sign: a relay, a folded one, a diverging lens, a mirror; and none without optics', () => {
  const S = laser({ x: 0, width: 1, w0: 1, pattern: 'line', rays: 3 }), sys = (...els) => { const { T } = open('rays', [S, ...els]); return T.systems[E.ST.project.tab]; };
  // an ideal thin lens, as a mask's delay
  const thin = (id, x, f, o) => ({ type: 'mask', id, name: id, x, y: 0, angle: 0, length: 25.4, amp: '1', delay: (f > 0 ? '-' : '') + '(sqrt(r^2+' + f * f + ')-' + Math.abs(f) + ')/lambda', ...o });
  const mirror = (id, x, y, angle, o) => ({ type: 'mirror', id, name: id, x, y, angle, length: 25.4, ...o });
  const A = thin('A', 100, 100), two = d => 100 * 200 / (300 - d), back = d => 200 * (d - 100) / (d - 300);
  for (const d of [50, 150, 280, 350]) {
    const F = sys(A, thin('B', 100 + d, 200));
    near(F.efl, two(d), 1e-4, d + ' mm apart'); near(F.bfd, back(d), 1e-4, d + ' mm apart: back focal distance');
  }
  near(sys(thin('A', 100, -100)).efl, -100, 1e-5, 'a diverging lens');
  near(sys(A, mirror('F', 250, 0, 135)).efl, 100, 1e-5, 'a lens, its focus, then a fold mirror');
  near(sys(A, mirror('F', 230, 0, 135), thin('B', 230, 200, { y: 20, angle: 90 })).efl, two(150), 1e-4, 'the relay folded once');
  near(sys(A, mirror('F', 230, 0, 135), mirror('G', 230, 10, -45), thin('B', 240, 200, { y: 10 })).efl, two(150), 1e-4, 'and twice');
  // a mirror of radius 200 mm met at 10 degrees: R/2 cos 10 in the plane, converging and diverging
  for (const s of [1, -1]) near(sys(mirror('M', 100, 0, 170, { R: s * 200 })).efl, s * 100 * Math.cos(Math.PI / 18), 1e-4, 'a curved mirror');
  assert.equal(sys(screen({ x: 30 })), null, 'a source and a screen: no system');
  assert.equal(sys({ type: 'stop', id: 'I', name: 'I', x: 30, y: 0, angle: 0, aperture: 5, outer: 25.4 }), null, 'nor behind a stop');
});

test('past a splitter the figures say which arm they are of; a housed detector at an arm\'s end does not take them away', async () => {
  const { benchReadout } = await import('../../src/ui/readouts.js');
  const S = laser({ x: 0, width: 1, w0: 1, pattern: 'line', rays: 3 }), f = { x: 100, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [4], materials: [{ glass: 'N-BK7' }] };
  const L = { type: 'lens', id: 'L', name: 'L', ...f }, cube = (reflect, o) => ({ type: 'cube', id: 'B', name: 'Beam splitter 1', x: 130, y: 0, angle: 0, size: 12.7, reflect, ...o });
  const read = (...els) => { const { T } = open('rays', [S, ...els]), rows = new Map(benchReadout()[0].map(r => [r[0].split(',')[0], r[1]])); return { s: T.systems[E.ST.project.tab], efl: rows.get('System focal length'), bfd: rows.get('Back focal distance') }; };
  const alone = read(L), half = read(L, cube(50)), less = read(L, cube(30));
  assert.match(alone.efl, /mm$/);
  // (no arm named without a splitter; the reflected one of two alike, else the stronger; the focal length is the lens's in either)
  for (const [r, way] of [[half, 'reflects'], [less, 'passes']]) { near(r.s.efl, alone.s.efl, 1e-9, way); for (const k of ['efl', 'bfd']) assert.match(r[k], new RegExp('mm, by the arm Beam splitter 1 ' + way + '$')); }
  assert.match(read(L, cube(50), { type: 'mirror', id: 'M', name: 'Half mirror', x: 130, y: 60, angle: -135, length: 25.4, reflect: 50 }).efl, /by the arm Beam splitter 1 reflects and Half mirror reflects$/);
  // SP-175: with an amplified photodetector at the end of the arm there were no figures at all: the first-order rays, through
  // its face, stopped at the housing behind it
  const D = { type: 'detector', id: 'D', name: 'D', x: 180, y: 0, angle: 180, length: 3.6 }, bare = read(L, { ...D, diode: true }), boxed = read(L, D);
  assert.ok(boxed.s, 'figures with a housed detector'); near(boxed.s.efl, alone.s.efl, 1e-12); near(boxed.s.bfd, bare.s.bfd, 1e-12);
  // off its face the housing does stop the axis, and the row names the detector
  const off = read(L, { ...D, y: 8 }); assert.equal(off.s, null); assert.equal(off.efl, 'none: D stops the light along the source\u2019s axis');
});

const firstOf = (S, ...els) => { const { T } = open('rays', [S, ...els]); return T.systems[E.ST.project.tab]; };
test('off a lens\'s middle the back focal distance is where the light round the beam\'s middle ray meets it, the same either side', () => {
  // SP-32: 44.607 and 44.577 mm at +8 and -8 mm. The place, in the plane of the bench, is Coddington's: at each face
  // n' cos^2 I' / t' = n cos^2 I / t + (n' cos I' - n cos I) / R along the middle ray, bent here by Snell's law alone
  const R = 51.5, T = 3.6, L2 = 0.633 ** 2, n = Math.sqrt(1 + 1.03961212 * L2 / (L2 - 0.00600069867) + 0.231792344 * L2 / (L2 - 0.0200179144) + 1.01046945 * L2 / (L2 - 103.560653));
  const back = h => {
    const s1 = Math.asin(h / R), r1 = Math.asin(Math.sin(s1) / n), u = r1 - s1, x1 = R - Math.sqrt(R * R - h * h);    // u: its slope in the glass
    const t1 = n * Math.cos(r1) ** 2 / ((n * Math.cos(r1) - Math.cos(s1)) / R);
    // the second face, centre at T - R: along the ray from (x1, h) to it
    const c = T - R, bx = x1 - c, b = bx * Math.cos(u) + h * Math.sin(u), D = -b + Math.sqrt(b * b - bx * bx - h * h + R * R), y2 = h + D * Math.sin(u);
    const i2 = u - Math.asin(y2 / R), r2 = Math.asin(n * Math.sin(i2)), g = (Math.cos(r2) - n * Math.cos(i2)) / -R;
    return Math.cos(r2) ** 2 / (n * Math.cos(i2) ** 2 / (t1 - D) + g);
  };
  const lens = y => ({ type: 'lens', id: 'L', name: 'L', x: 0, y, angle: 0, diameter: 25.4, surfaces: [{ R }, { R: -R }], gaps: [T], materials: [{ glass: 'N-BK7' }] });
  for (const y of [0, 1, 3, 5, 8]) {
    const [a, b] = [y, -y].map(v => firstOf(laser({ x: -60, wavelength: 633, width: 1, w0: 1, pattern: 'line', rays: 3 }), lens(v)).bfd);
    near(a, back(y), 1e-7, 'at ' + y); near(b, a, 1e-9, 'at -' + y);
  }
});
test('light on the edge of a prism has no focal length: the flat faces it leaves by only part it', () => {
  // (US-308: −34.64 µm, f/0.00866; ±0.1 mm of light either side of the edge)
  const S = laser({ x: -75, width: 4, pattern: 'line', rays: 3 }), prism = y => ({ type: 'prism', id: 'P', name: 'P', shape: 'equilateral', x: 0, y, angle: 0, size: 20, material: { glass: 'N-BK7' } });
  assert.equal(firstOf(S, prism(0)), null);
  for (const y of [0.5, -3]) assert.equal(firstOf(S, prism(y)).collimated, true, 'on one face, at ' + y);
});
test('the working f/number is of the light the tightest opening on the way lets through', () => {
  // (US-310) a thin lens of f 200 mm; 4 mm of light, an iris before it, behind it, off the axis, turned, and none
  const S = laser({ x: -75, width: 4, pattern: 'line', rays: 3 }), lens = o => ({ type: 'mask', id: 'A', name: 'A', x: 0, y: 0, angle: 0, length: 25.4, amp: '1', delay: '-(sqrt(r^2+40000)-200)/lambda', ...o });
  const iris = (x, aperture, o) => ({ type: 'stop', id: 'I' + x, name: 'I', x, y: 0, angle: 0, outer: 25.4, aperture, ...o }), f = (...els) => firstOf(S, ...els);
  near(f(lens()).fnum, 50, 1e-3, 'the source\'s own width');
  const F = f(iris(-20, 1), lens());
  near(F.fnum, 200, 1e-3, 'a 1 mm iris'); near(F.na, 0.0025, 1e-3); near(F.efl, 200, 1e-5);
  near(f(iris(-20, 10), lens()).fnum, 50, 1e-3, 'an iris wider than the light');
  near(f(iris(-20, 3), iris(-10, 1), lens()).fnum, 200, 1e-3, 'the tighter of two');
  // halfway to the focus the light is half as wide: 1 mm there lets 2 mm through
  near(f(lens(), iris(100, 1)).fnum, 100, 1e-3, 'halfway to the focus');
  near(f(iris(-20, 2, { offset: 0.7 }), lens()).fnum, 100, 1e-3, 'off the axis, inside the light');
  near(f(iris(-20, 3, { offset: 1.2 }), lens()).fnum, 200 / 2.3, 1e-3, 'off the axis, part of it outside the light');
  near(f(iris(-20, 1, { angle: 60 }), lens()).fnum, 400, 1e-3, 'turned 60°');
  near(f(iris(-20, 1, { tip: 5 }), lens()).fnum, 200, 1e-3, 'tipped 5°');
  near(f(lens({ length: 2 })).fnum, 100, 1e-3, 'the lens\'s own rim');
  near(f({ type: 'mirror', id: 'M', name: 'M', x: -30, y: 0, angle: 135, length: 2 }, lens({ x: -30, y: 40, angle: 90 })).fnum, 200 / Math.SQRT2, 1e-3, 'a small fold mirror at 45°');
});

test('the Strehl ratio of a Gaussian beam short of its focus and past it is the closed form\'s, on any grid, round or not', () => {
  // SP-30. A beam of radius w leaves a thin lens of focal length f; L on, it is w' wide, w'^2 = w^2 ((1 - L / f)^2 + (lam L / pi w^2)^2), and
  // its middle is 2 / (pi w'^2) of its power bright. All of it in step would be (Int |E| dA / lam L)^2 = 2 pi w^2 / (lam L)^2. The ratio is
  // (lam L / (pi w w'))^2. A beam with no lens (f far off) goes the same way: 5.26e-7 for w 5 mm, 90 mm on
  const lam = 632.8e-6, want = (w, f, L) => (lam * L) ** 2 / (Math.PI ** 2 * w ** 4 * ((1 - L / f) ** 2 + (lam * L / (Math.PI * w * w)) ** 2));
  const thin = f => ({ type: 'mask', id: 'A', name: 'A', x: 0, y: 0, angle: 0, length: 40, amp: '1', delay: '-(sqrt(r^2+' + f + '^2)-' + f + ')/lambda' });
  near(want(2, 55, 35), 2.3491e-5, 1e-4, 'the closed form'); near(want(5, 1e9, 90), 5.2582e-7, 1e-4, 'the closed form');
  for (const [w, f, Ls] of [[2, 55, [20, 35, 45, 50, 53, 54.8, 55, 57, 70]], [5, 1e9, [90]]]) for (const popModel of ['auto', '2d']) for (const popN of [128, 256, 512]) for (const x of Ls) {
    if (popModel === '2d' && popN === 512 && x !== 35) continue;                  // (a second each)
    const D = PC.diffraction(open('field', [laser({ x: -10, w0: w, width: 4 * w, popModel, popN }), thin(f), screen({ x })]).el('C'));
    near(D.strehl, want(w, f, x), 0.005, D.engine + ' at ' + popN + ', ' + x + ' mm on from f ' + f);
  }
});
test('the Strehl ratio well short of a real lens\'s focus is a ray trace and an integral\'s', () => {
  // SP-30, the bench it was seen on: 0.0256 was read. Rays by Snell's law to the plane of the last vertex, the light between two of them kept,
  // and the sum of i U exp(ikr) z / (lam r^2) there to the point on the axis, against every part of it in step
  const lam = 633e-6, k = 2 * Math.PI / lam, L2 = 0.633 ** 2, R = 56.7, t = 4, w = 2, L = 35 - t / 2, N = 40000, dh = 9 / N;
  const n = Math.sqrt(1 + 1.03961212 * L2 / (L2 - 0.00600069867) + 0.231792344 * L2 / (L2 - 0.0200179144) + 1.01046945 * L2 / (L2 - 103.560653));
  const ray = h => {
    const z1 = R - Math.sqrt(R * R - h * h), a = Math.asin(h / R), th = a - Math.asin(Math.sin(a) / n), dz = Math.cos(th), dy = -Math.sin(th);
    const c = t - R, b = (z1 - c) * dz + h * dy, s = -b + Math.sqrt(b * b - (z1 - c) ** 2 - h * h + R * R), z2 = z1 + s * dz, y2 = h + s * dy;
    const nz = (z2 - c) / R, ny = y2 / R, ci = dz * nz + dy * ny, g = Math.sqrt(1 - n * n * (1 - ci * ci)) - n * ci, ez = n * dz + g * nz, ey = n * dy + g * ny, q = (t - z2) / ez;
    return [y2 + q * ey, z1 + n * s + q];
  };
  let re = 0, im = 0, all = 0;
  for (let i = 0; i < N; i++) {
    const h = (i + 0.5) * dh, [y, W] = ray(h), dy = ray(h + dh / 2)[0] - ray(h - dh / 2)[0], A = Math.sqrt(Math.exp(-2 * h * h / (w * w)) * h * dh / (y * dy)) * 2 * Math.PI * y * dy, r = Math.hypot(y, L);
    re += A * L / (r * r) * Math.cos(k * (W + r)); im += A * L / (r * r) * Math.sin(k * (W + r)); all += A / L;
  }
  const want = (re * re + im * im) / (all * all);
  const lens = { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R }, { R: -R }], gaps: [t], materials: [{ glass: 'N-BK7' }] };
  for (const popN of [128, 256, 512]) near(PC.diffraction(open('field', [laser({ wavelength: 633, w0: w, width: 8, popN }), lens, screen({ x: 35 })]).el('C')).strehl, want, 0.01, 'at ' + popN);
});

/* A 5 mm waist through a 12.7 mm cube: the rim's faint fringes are steeper than any grid, and nothing about the flat faces
   turns the wavefront; it was called an aberration the figures leave out, at any number of points (SP-224). The light that
   gets through is the Gaussian's share within the faces: at least the square of erf(6.35 sqrt 2 / 5), and less than all. */
test('a clipped beam past flat faces is not said to be aberrated; one through a lens the 2D grid cannot follow still is', () => {
  const cube = { type: 'cube', id: 'B', name: 'B', x: 0, y: 0, angle: 0, size: 12.7, reflect: 50, coat: { mode: 'custom', R: 0 } }, mirror = { type: 'mirror', id: 'M', name: 'M', x: 50, y: 0, angle: 180, length: 25, reflect: 100 };
  const pass = (() => { let s = 0; const n = 4000; for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * 6.35; s += Math.exp(-2 * x * x / 25) * 6.35 / n; } return (s * 2 / (5 * Math.sqrt(Math.PI / 2))) ** 2; })();
  for (const popN of [128, 256]) {
    const { el } = open('field', [laser({ popN, popModel: '2d' }), cube, screen({ x: 60 })]), D = PC.diffraction(el('C'));
    assert.deepEqual(D.steep, [], 'no steep wavefront on ' + popN);
    assert.ok(D.power > 0.5 * pass && D.power < 0.55, 'the power: ' + D.power + ', half of ' + pass);
    // a Michelson, there and back through the cube and off its mirrors
    assert.deepEqual(PC.diffraction(open('field', [laser({ popN, popModel: '2d' }), cube, mirror, { ...mirror, id: 'F', name: 'F', x: 0, y: 50, angle: -90 }, screen({ x: 0, y: -45, angle: 90 })]).el('C')).steep, [], 'nor after its mirrors');
  }
  assert.deepEqual(PC.diffraction(open('field', [laser({ popN: 128, popModel: '2d' }), singlet, screen()]).el('C')).steep, ['L']);
});
