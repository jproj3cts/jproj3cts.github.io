import { filmAdmit, filmLayer, filmLayerC, layerK, layerN } from '../../../shared/core/coatings.js';

/* ==========================================================================
   The field inside the stack: |E|² against depth, from the outer surface through each layer to the substrate,
   relative to the incoming wave's (1 is the incident field's strength). The characteristic matrices carry [E, H] along
   the surface, each layer's over a part of its thickness from the layer's inner side outwards; the substrate side starts at
   [1, η_s], and the incident wave is (η₀ B + C) / 2η₀. For s that E is all of it. For p there is the part across the
   surface too, H n₀ sin θ₀ / N² with the layer's own N (complex where it absorbs), and the incoming wave's E along the surface is cos θ₀ of
   it. N² times the part across is the same on both sides of a boundary, so that part jumps there and |E|² has two values, a
   side each. Laser damage starts where it peaks, so this is for reading where the peaks sit.
   ========================================================================== */
const cm = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const ca = (a, b) => [a[0] + b[0], a[1] + b[1]];
/* a layer's matrix over thickness d, as four complex numbers, at nm: real where it does not absorb */
function layerM(L, d, sin0, nm, pol) {
  const n = layerN(L, nm), k = layerK(L, nm);
  if (L.metal || k > 0) return filmLayerC([n, -k], d, sin0, nm, pol);
  const [c, x, y] = filmLayer(n, d, sin0, nm, pol);
  return [[c, 0], [0, x], [0, y], [c, 0]];
}
const apply = (M, v) => [ca(cm(M[0], v[0]), cm(M[1], v[1])), ca(cm(M[2], v[0]), cm(M[3], v[1]))];
/* the field through the stack: { z (nm from the outer surface), E2, bounds (each interface's depth), sides (at each, [the outer side, the
   inner]), at (where in z and E2 each layer's points begin, steps + 1 of them) }; steps a layer. For p at an angle the first point is just outside */
export function stackField(layers, n0, ns, ci, nm, pol, steps = 40) {
  const sin0 = Math.sqrt(Math.max(0, 1 - ci * ci)) * n0, across = pol === 'p' && sin0 > 0, es = filmAdmit(ns, sin0, pol), e0 = filmAdmit(n0, sin0, pol)[0];
  // from the substrate outwards: the field at each layer's inner side, then across it
  // (|E|² where [E, H] along the surface is v, in an index of n − ik)
  const whole = (v, n, k) => { const E = v[0], H = v[1], e = E[0] * E[0] + E[1] * E[1]; return across ? ci * ci * (e + sin0 * sin0 * (H[0] * H[0] + H[1] * H[1]) / (n * n + k * k) ** 2) : e; };
  const per = [];
  let v = [[1, 0], [es[0], es[1]]];
  for (let j = layers.length - 1; j >= 0; j--) {
    const L = layers[j], pts = [], n = layerN(L, nm), k0 = layerK(L, nm);
    for (let k = steps; k >= 0; k--) { const u = L.d * k / steps; pts.push(whole(apply(layerM(L, u, sin0, nm, pol), v), n, k0)); }   // u from the inner side
    per[j] = pts; v = apply(layerM(L, L.d, sin0, nm, pol), v);
  }
  // the incident wave, from the field and its H at the outer surface
  const Ep = [(e0 * v[0][0] + v[1][0]) / (2 * e0), (e0 * v[0][1] + v[1][1]) / (2 * e0)], inc = Ep[0] * Ep[0] + Ep[1] * Ep[1] || 1e-300;
  const z = [], E2 = [], bounds = [0], at = [], front = whole(v, n0, 0) / inc, last = whole([[1, 0], [es[0], es[1]]], ns, 0) / inc;
  let top = 0;
  if (across || !layers.length) { z.push(0); E2.push(front); }
  layers.forEach((L, j) => {
    at.push(z.length);
    per[j].forEach((e, k) => { z.push(top + L.d * k / steps); E2.push(e / inc); });
    top += L.d; bounds.push(top);
  });
  // into the substrate a little: the field there runs on at the inner side's strength (a transmitted wave)
  z.push(top, top + Math.max(20, top * 0.08)); E2.push(last, last);
  return { z, E2, bounds, at, sides: bounds.map((b, j) => [j ? E2[at[j - 1] + steps] : front, j < layers.length ? E2[at[j]] : last]) };
}
