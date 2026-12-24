/* How large a sphere may be for the Trap tab's pull, a small dipole's (core/traps.js smallKa), and what the tab says past it
   (test/usersim/SPEED-BUGS.md, SP-138). The pull is held against the exact force on a sphere in a standing wave, the
   steepest intensity one wavelength of light can have: Mie's coefficients in Gouesbet, Maheu and Grehan's radiation
   pressure for a wave on the sphere's axis (J. Opt. Soc. Am. A 5, 1427 (1988)). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';

await engine();
const { mieCoeffs, mieQ } = await import('../../src/core/mie.js'), T = await import('../../src/core/traps.js'), { trapRough } = await import('../../src/ui/panels.js');
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], cj = a => [a[0], -a[1]];
/* the pressure cross-section over pi a^2 for a wave of partial-wave amplitudes g (electric) and h (magnetic) */
function pressure(M, g, h) {
  const A = n => (n <= M.n ? [M.ar[n], M.ai[n]] : [0, 0]), B = n => (n <= M.n ? [M.br[n], M.bi[n]] : [0, 0]);
  const U = (p, q) => { const t = mul(p, cj(q)); return [p[0] + q[0] - 2 * t[0], p[1] - q[1] - 2 * t[1]]; };
  let s = 0;
  for (let n = 1; n <= M.n; n++) {
    s += n * (n + 2) / (n + 1) * (mul(U(A(n), A(n + 1)), mul(g(n), cj(g(n + 1))))[0] + mul(U(B(n), B(n + 1)), mul(h(n), cj(h(n + 1))))[0]);
    s += (2 * n + 1) / (n * (n + 1)) * mul(U(A(n), B(n)), mul(g(n), cj(h(n))))[0];
  }
  return 2 * s / (M.x * M.x);
}
/* the exact pull on a sphere where a standing wave is steepest, over the small dipole's */
function overDipole(mat, nm, nMed, ka) {
  const [n, k] = T.particleIndex(mat, nm), M = mieCoeffs(ka, n / nMed, k / nMed), a = ka * nm / (2 * Math.PI * nMed);
  const one = () => [1, 0], Q = mieQ(M);
  assert.ok(Math.abs(pressure(M, one, one) / (Q.Qext - Q.g * Q.Qsca) - 1) < 1e-9, 'one wave: Mie theory’s own pressure');
  const c = Math.SQRT1_2, st = s => q => [c + s(q) * c, c - s(q) * c];                  // the wave and the one against it, an eighth of a wavelength on
  const F = pressure(M, st(q => (q % 2 ? 1 : -1)), st(q => (q % 2 ? -1 : 1)));
  const al = T.sphereAlpha(mat, a, nm, nMed).re / (4 * Math.PI * T.EPS0 * nMed * nMed * (a * 1e-9) ** 3);
  return F / (-8 * ka * al);
}

test('the small dipole’s pull is the exact one to 13% up to the size the Trap tab takes it to, for every particle (SP-138)', () => {
  for (const mat of Object.keys(T.SPHERE_DENSITY)) for (const [nm, nMed] of [[1064, 1], [1550, 1], [780, 1], [1064, 1.33]]) {
    if (T.particleIndex(mat, nm)[1] > 0.01 && !['Au', 'Ag', 'Al'].includes(mat)) continue;   // (silicon and germanium where they absorb)
    assert.ok(Math.abs(overDipole(mat, nm, nMed, 0.01) - 1) < 1e-3, mat + ', tiny');
    const at = overDipole(mat, nm, nMed, T.smallKa(mat, T.particleIndex(mat, nm)[0] / nMed));
    assert.ok(Math.abs(at - 1) < 0.135, mat + ' at ' + nm + ' nm in ' + nMed + ': ' + at);
  }
  // and past it, not
  assert.ok(overDipole('Fused silica', 1064, 1, 1) < 0.75); assert.ok(overDipole('Au', 1064, 1, 0.5) > 1.25);
});

test('the Trap tab says its pull is a small particle’s only past that size (SP-138)', () => {
  assert.equal(trapRough('Fused silica', { np: 1.45, nMed: 1, ka: 0.5, trap: true }), '');
  assert.equal(trapRough('Au', { np: 0.26, nMed: 1, ka: 0.15, trap: true }), '');
  assert.match(trapRough('Fused silica', { np: 1.45, nMed: 1, ka: 1.18, trap: true }), /as for a small particle.*where it is held, the depth and the frequencies.*rough/);
  assert.match(trapRough('Au', { np: 0.26, nMed: 1, ka: 0.4, trap: false }), /as for a small particle.*whether it is held.*rough/);
});
