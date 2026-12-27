/* R and T of any stack against a second calculation written another way: the interfaces' Fresnel coefficients and the
   layers' phases as 2x2 matrices, Snell's law complex throughout (the app's own is characteristic matrices of admittances). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../../../shared/core/film.js';
import { stackR } from '../../../shared/core/coatdesign.js';
import { surfaceT } from '../../../shared/core/film-make.js';
import { metalNK } from '../../../shared/core/metals.js';
import { seededRng } from '../../../shared/core/numeric.js';

const C = (re, im = 0) => ({ re, im }), add = (a, b) => C(a.re + b.re, a.im + b.im), sub = (a, b) => C(a.re - b.re, a.im - b.im),
  mul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re), abs2 = a => a.re * a.re + a.im * a.im,
  div = (a, b) => { const d = abs2(b); return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); },
  exp = a => C(Math.exp(a.re) * Math.cos(a.im), Math.exp(a.re) * Math.sin(a.im));
// the root whose wave dies away as it goes on (e^{+ikz}): its imaginary part not below nothing
const root = a => { const r = Math.sqrt(abs2(a)), re = Math.sqrt(Math.max(0, (r + a.re) / 2)), im = Math.sqrt(Math.max(0, (r - a.re) / 2)); return a.im < 0 ? C(-re, im) : C(re, im); };
/* { R, T } of layers [{ N (complex), d }] between n0 and ns, at deg and nm, for 's' or 'p' */
function other(n0, ns, layers, nm, deg, pol) {
  const kx = n0 * Math.sin(deg * Math.PI / 180), N = [C(n0), ...layers.map(L => L.N), C(ns)];
  const kz = N.map(n => root(sub(mul(n, n), C(kx * kx)))), q = kz.map((k, j) => (pol === 's' ? k : div(k, mul(N[j], N[j]))));
  let M = [C(1), C(0), C(0), C(1)];
  const times = ([a, b, c, d]) => { M = [add(mul(M[0], a), mul(M[1], c)), add(mul(M[0], b), mul(M[1], d)), add(mul(M[2], a), mul(M[3], c)), add(mul(M[2], b), mul(M[3], d))]; };
  for (let j = 0; j + 1 < N.length; j++) {
    const s = add(q[j], q[j + 1]), r = div(sub(q[j], q[j + 1]), s), t = div(mul(C(2), q[j]), s), o = div(C(1), t), rt = div(r, t);
    times([o, rt, rt, o]);
    if (j < layers.length) { const p = mul(C(0, 2 * Math.PI * layers[j].d / nm), kz[j + 1]); times([exp(C(-p.re, -p.im)), C(0), C(0), exp(p)]); }
  }
  return { R: abs2(div(M[2], M[0])), T: q[q.length - 1].re / q[0].re / abs2(M[0]) };
}
const pick = (rnd, a) => a[Math.floor(rnd() * a.length)];
/* a stack from the generator: up to eight layers, some of them metal, in an incident medium above or below the substrate */
function aStack(rnd, sub) {
  const layers = Array.from({ length: Math.floor(rnd() * 9) }, () => (rnd() < 0.15 ? { n: 1, metal: pick(rnd, ['Ag', 'Al', 'Au']), d: 2 + 25 * rnd() } : { n: 1.3 + 1.2 * rnd(), d: 5 + 250 * rnd() }));
  return F.normFilm({ spec: { target: 'ar', sub, n0: pick(rnd, [1, 1, 1.33, 1.52, 1.7, 2.4]), lo: 420, hi: 1100, design: 550 + 200 * rnd(), theta: 88, pol: pick(rnd, ['s', 'p', 'avg']) }, layers });
}
const seen = (f, nm) => f.layers.map(L => ({ d: L.d, N: L.metal ? C(...metalNK(L.metal, nm)) : C(L.n) }));

test('R and T of 400 random stacks are the second calculation’s: dielectrics and metals, s, p and their mean, any angle, light into a denser medium or out of one', () => {
  const rnd = seededRng(11), met = { above: 0, below: 0, tir: 0, metal: 0 };
  for (let i = 0; i < 400; i++) {
    const f = aStack(rnd, { n: pick(rnd, [1, 1.33, 1.46, 1.52, 1.78, 3.5]) }), s = F.filmSpec(f), nm = 420 + 680 * rnd(), deg = 88 * rnd(), ci = Math.cos(deg * Math.PI / 180);
    const w = (s.pol === 'avg' ? ['s', 'p'] : [s.pol]).map(p => other(s.n0, s.ns, seen(f, nm), nm, deg, p)), R = w.reduce((a, x) => a + x.R, 0) / w.length, T = w.reduce((a, x) => a + x.T, 0) / w.length;
    const gR = stackR(f.layers, s.n0, s.ns, ci, nm, s.pol), gT = surfaceT(f.layers, s, ci, nm), said = JSON.stringify({ n0: s.n0, ns: s.ns, nm, deg, pol: s.pol, layers: f.layers });
    assert.ok(Math.abs(gR - R) < 1e-8, 'R ' + gR + ' against ' + R + ' ' + said);
    assert.ok(Math.abs(gT - T) < 1e-8, 'T ' + gT + ' against ' + T + ' ' + said);
    const metal = f.layers.some(L => L.metal);
    if (metal) assert.ok(gR + gT < 1 + 1e-9, 'R + T is no more than all of it'); else assert.ok(Math.abs(gR + gT - 1) < 1e-8, 'no metal: R + T = 1');
    met[s.n0 > s.ns ? 'above' : 'below']++; if (metal) met.metal++; if (T === 0) met.tir++;
  }
  assert.ok(Object.values(met).every(n => n > 20), 'every kind met: ' + JSON.stringify(met));
});
test('light leaving glass: 1.38, 100 nm then 2.10, 65 nm between 1.52 and air passes the 68.9% it does not reflect at 550 nm', () => {
  const f = F.normFilm({ spec: { sub: { n: 1 }, n0: 1.52, design: 550 }, layers: [{ n: 1.38, d: 100 }, { n: 2.1, d: 65 }] }), s = F.filmSpec(f);
  assert.ok(Math.abs(100 * stackR(f.layers, 1.52, 1, 1, 550, 'avg') - 31.08) < 0.01);
  assert.ok(Math.abs(100 * surfaceT(f.layers, s, 1, 550) - 68.92) < 0.01, String(100 * surfaceT(f.layers, s, 1, 550)));
});
