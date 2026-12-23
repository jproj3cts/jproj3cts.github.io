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
