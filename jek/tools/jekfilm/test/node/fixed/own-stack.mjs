/* A stack's R worked out apart from the app, for the tests of what is built on it: the field and its slope carried layer by
   layer through complex indices, the films' tables read here (core/film-mats.js, as data) by straight lines. */
import { FILM_MATS } from '../../../../shared/core/film-mats.js';
const c = (re, im = 0) => ({ re, im }), add = (a, b) => c(a.re + b.re, a.im + b.im), sub = (a, b) => c(a.re - b.re, a.im - b.im), mul = (a, b) => c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const div = (a, b) => { const m = b.re * b.re + b.im * b.im; return c((a.re * b.re + a.im * b.im) / m, (a.im * b.re - a.re * b.im) / m); }, abs2 = a => a.re * a.re + a.im * a.im, exp = a => c(Math.exp(a.re) * Math.cos(a.im), Math.exp(a.re) * Math.sin(a.im));
const sqrt = a => { const r = Math.hypot(a.re, a.im), re = Math.sqrt((r + a.re) / 2); return c(re, re ? a.im / (2 * re) : Math.sqrt(r)); };
/* a layer's n − ik at nm */
export function indexOf(L, nm) {
  const t = typeof L.mat === 'string' ? FILM_MATS[L.mat] : L.mat; if (!t) return c(L.n);
  if (nm <= t.nm[0]) return c(t.n[0], t.k ? -t.k[0] : 0);
  for (let i = 1; i < t.nm.length; i++) if (nm <= t.nm[i]) { const u = (nm - t.nm[i - 1]) / (t.nm[i] - t.nm[i - 1]), at = v => v[i - 1] + u * (v[i] - v[i - 1]); return c(at(t.n), t.k ? -at(t.k) : 0); }
  return c(t.n[t.n.length - 1], t.k ? -t.k[t.k.length - 1] : 0);
}
function R1(layers, n0, ns, deg, nm, pol) {
  const s0 = c(n0 * Math.sin(deg * Math.PI / 180)), tilt = N => { const s = div(s0, N); return sqrt(sub(c(1), mul(s, s))); }, eta = N => (pol === 's' ? mul(N, tilt(N)) : div(N, tilt(N)));
  let E = c(1), H = eta(c(ns));
  for (const L of [...layers].reverse()) {
    // two waves in the layer, one each way, from what is at its inner side
    const N = indexOf(L, nm), e = eta(N), p = mul(c(0, 2 * Math.PI * L.d / nm), mul(N, tilt(N))), on = div(add(E, div(H, e)), c(2)), back = div(sub(E, div(H, e)), c(2)), a = mul(on, exp(p)), b = mul(back, exp(c(-p.re, -p.im)));
    E = add(a, b); H = mul(e, sub(a, b));
  }
  const e0 = eta(c(n0)); return abs2(sub(mul(e0, E), H)) / abs2(add(mul(e0, E), H));
}
export const ownR = (S, n0, ns, deg, nm, pol) => (pol === 'avg' ? (R1(S, n0, ns, deg, nm, 's') + R1(S, n0, ns, deg, nm, 'p')) / 2 : R1(S, n0, ns, deg, nm, pol));
