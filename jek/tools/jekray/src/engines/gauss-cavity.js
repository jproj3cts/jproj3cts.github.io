import { cohGamma } from '../core/coherence.js';
import { C_MM } from '../core/modulators.js';
import { cavLine, srcModes } from '../core/beams-hom.js';
import { project } from '../state/project.js';
import { getEl, lightMode } from '../state/elements.js';
import { lastTrace } from './trace.js';
import { beamFrame } from './phase-screen.js';
import { arrivalField, arrivalWindow, beamOnFace } from './fibre-face.js';
import { cavC, cavDot, cavEventKey, cavLin, cavLoops, cavSubInPlace } from './cavity.js';
import { deg } from '../core/maths.js';

/* ---------- A cavity's steady state in Gaussian beams ----------
   The tracer follows a cavity's light round as beams of their own, one a round trip, until a pass falls below the power
   floor: g0 the beam let in, g1 = T g0 the same after one round trip, g2 = T g1... The light in the cavity is the sum of
   every pass there would be, x = g0 + z T g0 + (z T)^2 g0 + ..., the solution of (1 - z T) x = g0 (z = exp(i delta), delta
   the laser's detuning from as built), which is the equation the diffracted field's engine solves (cavity.js cavSteady).
   Here it is solved in the space of the beams traced: each pass is T of the one before, so T is known on all of them
   without a grid being carried round, and what comes out is x as a sum of the beams traced, y0 g0 + y1 g1 + ..., the
   weights y taking the place of the passes never followed. Every branch that leaves the cavity leaves it once a pass,
   and light goes through the bench beyond linearly, so the same weights on what each pass sent on give what the whole
   of it sends on, whatever reads it: a diode, a screen, a camera, a fibre tip (faceArrivals hands them out so weighted).
   The beams are held against each other as fields on a plane across the loop's start, by the very function that reads
   them on a face (arrivalField), so a walking, astigmatic or higher-order beam is taken as it is. */
const MAX_PASSES = 256, MAX_RANK = 24, SAMPLES = 6e5, ROUNDING = 1e-5, SETTLED = 1e-3;
/* the beam a loop's pass k starts on: undefined past the last (the path it is read from goes on out of the loop at its end) */
const passAt = (beams, L, k) => { const i = L.path[L.s + k * L.p]; return k < L.reps || i !== undefined && cavEventKey(beams[i].ev) === cavEventKey(beams[L.path[L.s]].ev) ? i : undefined; };
/* the passes of one loop as fields on a plane square to its first (one mode of the source): as many as SAMPLES points of it
   can tell apart. Two passes that meet it at an angle, or with another curvature, make fringes across it, and points further
   apart than those count them wrong; so the plane reaches round every pass taken and is as fine as their steepest needs */
function passFields(beams, L, mode) {
  const b0 = beams[passAt(beams, L, 0)], F = beamFrame(b0), el = { id: '~pass', type: 'detector', x: F.P0[0], y: F.P0[1], z: F.P0[2], angle: Math.atan2(-F.d[1], -F.d[0]) / deg, length: 1, ...(F.level ? {} : { tip: -Math.asin(F.d[2]) / deg }) };
  const all = [], pw = A => A.J.reduce((a, v) => a + v * v, 0);
  for (let k = 0, i; k < MAX_PASSES && (i = passAt(beams, L, k)) !== undefined; k++) { const A = beamOnFace(i, el); if (!A || !A[mode] || !(Math.abs(A[mode].ldx) > 0.1)) break; if (/#split/.test(A[mode].coh)) break; all.push(A[mode]); }
  if (!all.length) return null;
  // each pass's steepest phase across the plane, radians a mm: its slope, and its curvature at the edge of what it lights
  const wins = all.map(A => arrivalWindow([A], Infinity)), curv = q => Math.abs(q[0]) / (q[0] * q[0] + q[1] * q[1]);
  const steep = all.map((A, k) => { const K = 2 * Math.PI / A.lam0, W = wins[k], h = 0.25 * Math.max(W[1] - W[0], W[3] - W[2]); return K * Math.max(Math.abs(A.ldy) + h * curv(A.qx), Math.abs(A.vs || 0) + h * curv(A.qy)); });
  const order = all[0].comps ? Math.max(...all[0].comps.map(c => c[0] + c[1])) : 0;
  let m = 0, n = 0, W = null;
  for (let k = 0, s1 = 0, s2 = 0, w = Infinity; k < all.length; k++) {
    const Wk = wins[k], V = W ? [Math.min(W[0], Wk[0]), Math.max(W[1], Wk[1]), Math.min(W[2], Wk[2]), Math.max(W[3], Wk[3])] : Wk;
    if (steep[k] > s1) { s2 = s1; s1 = steep[k]; } else if (steep[k] > s2) s2 = steep[k];
    w = Math.min(w, Wk[1] - Wk[0], Wk[3] - Wk[2]);
    // (each pass's own width takes 32 points across, and some more for a higher mode's lobes)
    const need = Math.ceil(Math.max(V[1] - V[0], V[3] - V[2]) * ((32 + 8 * order) / w + (s1 + s2) / (2 * Math.PI)));
    if (need * need * (k + 1) > SAMPLES) break;
    m = k + 1; n = need; W = V;
  }
  if (!m) return null;
  const du = (W[1] - W[0]) / n, dv = (W[3] - W[2]) / n, fields = [];
  for (const A of all.slice(0, m)) {
    const z = () => new Float64Array(n * n), G = { N: n, ax: { d: du }, ay: { d: dv }, re: z(), im: z(), re2: z(), im2: z() };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const E = arrivalField(A, W[0] + (i + 0.5) * du, W[2] + (j + 0.5) * dv), o = j * n + i; G.re[o] = E[0]; G.im[o] = E[1]; G.re2[o] = E[2]; G.im2[o] = E[3]; }
    if (!(Math.abs(cavDot(G, G)[0] / pw(A) - 1) < 1e-3)) break;
    fields.push(G);
  }
  // (what is left after the last pass traced, as a share of the first: what adding them up as they are leaves out)
  return { fields, tail: all.length < L.reps ? 1 : Math.sqrt(pw(all[all.length - 1]) / pw(all[0])) };
}
/* how many passes sent on every branch the first did (each a beam by its event: a branch below the floor is not there) */
function wholePasses(beams, L) {
  const node = k => passAt(beams, L, k), sub = i => new Map((L.kids.get(i) || []).map(c => [cavEventKey(beams[c].ev), c]));
  const like = (i, j, endI, endJ) => {
    if (i === endI) return true;
    const mine = L.kids.get(i) || [];
    if (!mine.length) return true;
    const his = sub(j);
    return mine.every(c => c === endI || (his.has(cavEventKey(beams[c].ev)) && like(c, his.get(cavEventKey(beams[c].ev)), endI, endJ)));
  };
  let k = 1;
  while (node(k) !== undefined && node(k + 1) !== undefined && like(node(0), node(k), node(1), node(k + 1))) k++;
  return k;
}
/* a x = b, complex, a small and square (its rows changed in place), b one column or several */
function linSolve(a, b) {
  const n = a.length;
  for (let j = 0; j < n; j++) {
    let p = j;
    for (let i = j + 1; i < n; i++) if (cavC.abs2(a[i][j]) > cavC.abs2(a[p][j])) p = i;
    if (!(cavC.abs2(a[p][j]) > 0)) return null;
    [a[j], a[p]] = [a[p], a[j]]; [b[j], b[p]] = [b[p], b[j]];
    const d = cavC.abs2(a[j][j]), inv = [a[j][j][0] / d, -a[j][j][1] / d];
    for (let i = j + 1; i < n; i++) {
      const f = cavC.mul(a[i][j], inv);
      if (!f[0] && !f[1]) continue;
      for (let k = j; k < n; k++) { const t = cavC.mul(f, a[j][k]); a[i][k] = [a[i][k][0] - t[0], a[i][k][1] - t[1]]; }
      for (let k = 0; k < b[i].length; k++) { const t = cavC.mul(f, b[j][k]); b[i][k] = [b[i][k][0] - t[0], b[i][k][1] - t[1]]; }
    }
    a[j].inv = inv;
  }
  for (let j = n - 1; j >= 0; j--) b[j] = b[j].map((v, k) => {
    let [r, i] = v;
    for (let q = j + 1; q < n; q++) { const t = cavC.mul(a[j][q], b[q][k]); r -= t[0]; i -= t[1]; }
    return cavC.mul([r, i], a[j].inv);
  });
  return b;
}
/* One loop's weights, one mode of its source: { y: a pass each, rest: the same for the part of a broad line's light that
   coheres with nothing, delta, short }, or null where it is no steady state (a gain above threshold, a beam cut on its way).
   T is known on every pass but the last. The passes are nearly alike, so they span few directions that are not rounding: an
   orthonormal set Q of those (the pass with most left over taken next), T in it as the least-squares fit to every pass and
   the next, and of the ways to make x up of passes the one with the smallest weights, which keeps the rounding of the passes'
   phases (a part in 1e8 after metres of path) out of the sum. */
function solveLoop(beams, L, mode, locked, base, src) {
  const F = passFields(beams, L, mode);
  // (none where the light is cut by a rim or a stop: it is no longer the Gaussian it was, and its passes do not add as fields)
  if (!F) return null;
  const b0 = beams[L.path[L.s]], Lg = L.path.slice(L.s, L.s + L.p).reduce((a, i) => a + (beams[i].ng || beams[i].n) * (beams[i].len3 || beams[i].len), 0);
  const shift = b0.fo ? 2 * Math.PI * b0.fo * Lg / C_MM : 0, G = F.fields.slice(0, wholePasses(beams, L) + 1), N = G.length - 1;
  // the passes added up as they are, for a loop that leaves next to nothing after the last of them, or that cannot be solved
  const asTraced = delta => ({ y: null, z: [Math.cos(delta), Math.sin(delta)], delta, dLock: delta, Lg, short: F.tail });
  if (!locked && F.tail < 1e-4 || N < 1) return asTraced(base - shift);
  const norm = g => Math.sqrt(cavDot(g, g)[0]), top = norm(G[0]), left = G.map(g => cavLin(g, [[[1, 0], g]])), Q = [];
  while (Q.length < Math.min(N, MAX_RANK)) {
    let big = 0, n = -1;
    left.forEach((g, i) => { const v = norm(g); if (v > big) { big = v; n = i; } });
    if (big < ROUNDING * top) break;
    const q = cavLin(left[n], [[[1 / big, 0], left[n]]]);
    for (const o of Q) cavSubInPlace(q, cavDot(o, q), o);
    const u = cavLin(q, [[[1 / norm(q), 0], q]]);
    Q.push(u);
    for (const g of left) cavSubInPlace(g, cavDot(u, g), u);
  }
  // the passes in Q (a column a pass), B0 all but the last and B1 all but the first: T = B1 B0+, B0+ = B0* (B0 B0*)^-1
  const r = Q.length, B = Q.map(q => G.map(g => cavDot(q, g))), sum = (n, f) => { let a = 0, b = 0; for (let k = 0; k < n; k++) { const t = f(k); a += t[0]; b += t[1]; } return [a, b]; };
  const conj = c => [c[0], -c[1]], sq = f => Array.from({ length: r }, (_, i) => Array.from({ length: r }, (_, j) => f(i, j)));
  const gram = () => sq((i, j) => sum(N, k => cavC.mul(B[i][k], conj(B[j][k]))));
  // (T B0B0* = B1B0*, solved on its transpose)
  const Tt = linSolve((g => sq((i, j) => g[j][i]))(gram()), sq((i, j) => sum(N, k => cavC.mul(B[j][k + 1], conj(B[i][k])))));
  if (!Tt) return asTraced(base - shift);
  const solve = z => linSolve(sq((i, j) => { const t = cavC.mul(z, Tt[j][i]); return [(i === j ? 1 : 0) - t[0], -t[1]]; }), B.map(row => [row[0]]));
  const size = x => x.reduce((a, c) => a + cavC.abs2(c[0]), 0), at = d => ({ P: size(solve([Math.cos(d), Math.sin(d)]) || [[[Infinity, 0]]]) });
  const res = { at, scan: null };
  let dLock = 0;
  if (locked === true || src.coh > 0) {
    const nS = 1024, scan = res.scan = new Float64Array(nS);
    let kB = 0;
    for (let i = 0; i < nS; i++) { scan[i] = at(-Math.PI + 2 * Math.PI * i / nS).P; if (scan[i] > scan[kB]) kB = i; }
    let lo = -Math.PI + 2 * Math.PI * (kB - 1) / nS, hi = -Math.PI + 2 * Math.PI * (kB + 1) / nS;
    for (let it = 0; it < 60; it++) { const a = lo + (hi - lo) * 0.382, c = lo + (hi - lo) * 0.618; if (at(a).P > at(c).P) hi = c; else lo = a; }
    dLock = 0.5 * (lo + hi);
  }
  const delta = (locked === true ? dLock : base) - shift, z = [Math.cos(delta), Math.sin(delta)], full = solve(z);
  if (!full || !isFinite(size(full))) return asTraced(delta);
  const spread = x => { const w = linSolve(gram(), x.map(c => c.slice())); return w && Array.from({ length: N }, (_, k) => sum(r, i => cavC.mul(conj(B[i][k]), w[i][0]))); };
  const line = cavLine(res, Lg, src), g1 = line ? cohGamma(src)(Lg) : 1;
  // a laser with a line of its own: its mean field and the rest, as the field engine takes them (beam-tree.js)
  const x = line ? solve([g1 * z[0], g1 * z[1]]) : full, y = spread(x), P = size(full), rest = line ? line.avg(delta) - size(x) : 0, yr = rest > 1e-9 * P ? spread(full) : null;
  if (!y) return asTraced(delta);
  // how far (1 - z T) x is from g0, T x being the same sum of each pass's next: what the passes traced leave unsettled
  const zg = [g1 * z[0], g1 * z[1]], off = cavLin(G[0], [[[-1, 0], G[0]], ...y.map((c, k) => [c, G[k]]), ...y.map((c, k) => { const t = cavC.mul(c, zg); return [[-t[0], -t[1]], G[k + 1]]; })]);
  const short = norm(off) / top;
  if (!(short < Math.max(SETTLED, F.tail))) return Object.assign(asTraced(delta), { dLock });
  return { y, rest: yr && yr.map(c => cavC.mul(c, [Math.sqrt(rest / P), 0])), z, delta, dLock, Lg, short };
}
/* Every loop's weights for a trace's beams: what beam i counts for in its source's mode k, held(i, k): null where it is in no
   solved loop, else [{ w: complex, inc, back }], back the group path of the round trips it has made, for its coherence; way(i), the
   events since beam i left a solved loop, the same for every pass that left it there ('' for one that met none); and the
   loops whose light the passes traced do not settle (short), by the first beam of each */
const kept = new WeakMap();
export function gaussCavities(beams) {
  if (lightMode() !== 'gauss') return null;
  let K = kept.get(beams);
  if (K && K.n === beams.length) return K.v;
  const loops = cavLoops(beams).filter(L => { const b = beams[L.path[0]]; return b && !b.fan && getEl(b.src); }), by = new Map(), short = new Set(), left = new Set(), lockOf = new Map();
  K = { n: beams.length, v: null }; kept.set(beams, K);
  // (light shifted in frequency goes by its own laser's lock, so the lasers' own first)
  loops.sort((a, b) => Math.abs(beams[a.path[a.s]].fo || 0) - Math.abs(beams[b.path[b.s]].fo || 0));
  for (const L of loops) {
    const b0 = beams[L.path[L.s]], src = getEl(b0.src), lk = L.canon + '|' + L.path[0], lock = ((project.cavityLock || {})[L.canon] || 'lock') === 'lock';
    const sols = srcModes(src).map((md, mode) => {
      const S = solveLoop(beams, L, mode, lock && !lockOf.has(lk), lock ? lockOf.get(lk) || 0 : 0, src);
      if (S && lock && !lockOf.has(lk)) lockOf.set(lk, S.dLock);
      return S;
    });
    if (sols.some(S => !S)) { short.add(L.path[L.s]); continue; }
    if (sols.some(S => S.short > SETTLED)) short.add(L.path[L.s]);
    // (where light leaves the loop: beside each beam that stays in it, and beside the one that first came round to its start)
    if (sols.every(S => S.y)) {
      const round = new Set(Array.from({ length: L.p }, (_, j) => cavEventKey(beams[L.path[L.s + j]].ev)));
      for (const q of L.kids.values()) if (q.some(c => round.has(cavEventKey(beams[c].ev)))) for (const c of q) if (!round.has(cavEventKey(beams[c].ev))) left.add(c);
    }
    // each pass and all it sent on, up to the next pass
    for (let k = 0; passAt(beams, L, k) !== undefined; k++) {
      const next = passAt(beams, L, k + 1), stack = [passAt(beams, L, k)];
      while (stack.length) { const i = stack.pop(); if (i === next) continue; if (!by.has(i)) by.set(i, []); by.get(i).push({ sols, k }); for (const c of (L.kids.get(i) || [])) stack.push(c); }
    }
  }
  if (!by.size && !short.size) return null;
  const held = (i, mode) => {
    const on = by.get(i);
    if (!on) return null;
    let out = [{ w: [1, 0], inc: '', back: 0 }];
    on.forEach(({ sols, k }, n) => {
      const S = sols[mode] || sols[0];
      // (added up as traced, at the laser's phase: each keeps its own path for its coherence)
      if (!S.y) { const c = Math.cos((k + 1) * S.delta), d = Math.sin((k + 1) * S.delta); out = out.map(o => Object.assign({}, o, { w: cavC.mul(o.w, [c, d]) })); return; }
      const parts = [[S.y[k], ''], ...(S.rest ? [[S.rest[k], '#i' + n]] : [])].filter(p => p[0] && (p[0][0] || p[0][1]));
      out = out.flatMap(o => parts.map(([y, inc]) => ({ w: cavC.mul(o.w, cavC.mul(y, S.z)), inc: o.inc + inc, back: o.back + k * S.Lg })));
    });
    return out;
  };
  const way = i => { let w = ''; for (let j = i; j >= 0; j = beams[j].parent) { w += '>' + cavEventKey(beams[j].ev); if (left.has(j)) return w; } return ''; };
  return (K.v = { held, short, way });
}
/* light on its way to a part by a cavity whose steady state could not be told from the passes traced: what it reads are those
   passes, without the light still going round when they stop */
export function cavityShort(el) {
  const B = lightMode() === 'gauss' && lastTrace && lastTrace.beams, K = B && gaussCavities(B);
  if (!K || !K.short.size) return false;
  return B.some((b, i) => { if (b.endEl !== el.id) return false; for (let j = i; j >= 0; j = B[j].parent) if (K.short.has(j)) return true; return false; });
}
