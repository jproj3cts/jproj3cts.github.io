import { faceMadeTight, tightestRadius } from '../core/geometry.js';
import { DESIGN_KEY, MC_MAX, asmApply, asmAxisAt, asmMembers, asmPrescription, normCond, normDesign, stackRings } from '../core/assembly.js';
import { deg } from '../core/maths.js';
import { nextName, project, uid } from '../state/project.js';
import { normElement } from '../state/elements.js';
import { LENS } from '../parts/lens.js';
import { aimRay, launch, lensSystem, pupilRings, rayAt, seidel, traceRay, workingCone } from './lens-engine.js';
import { sagInPlane } from '../core/sag.js';

/* ==========================================================================
   Lens design: an assembly worked on as a lens designer works on it
   The prescription (core/assembly.js) is the parts read along their axis; the design adds what a
   designer sets around it, kept on the assembly's record as "design":
     image: the distance from the last surface to the image plane (mm);
     vars: what an optimiser may change, each a key (below);
     solves: values worked out from others: the image distance at the paraxial focus ("focus"), a
       radius that gives the system an F-number ("fno", v), a thickness that gives an edge
       thickness ("edge", v);
     pickups: a value that follows another, times a scale plus an offset;
     follow: the surfaces whose clear radius is as wide as the beam there, not typed.
   A key names one value of one surface by where it came from, so it survives surfaces inserted
   or taken out around it: "R:<part id>.<surface>", "k:..." (its conic), "t:..." (the gap after it),
   "g:..." (the glass after it), "a4:..." to "a16:..." (its even aspheric coefficients, A4 to A16),
   "p2:..." to "p8:..." (a diffractive face's phase terms, on ρ² to ρ⁸, radians), "n2:..." to "n6:..." (a graded
   glass's terms on r² to r⁶, the glass after that surface),
   "T:..." and "D:..." on a part's first surface (the part's tilt in degrees and decentre in mm, about
   its first vertex), and "t:image". Solves and pickups are worked out after every change, and the result is written
   back to the parts: the bench is always the design.
   ========================================================================== */
export const designOf = asm => (asm.design = asm.design && asm.design.solves ? asm.design : normDesign(asm.design));
/* ---------- Where a key is in the prescription ---------- */
export const sidOf = s => s.from.id + '.' + s.from.i + (s.from.v ? '~' + s.from.v : '');
export function keyAt(P, q, i) { return q === 't' && i === P.surfaces.length - 1 ? 't:image' : q + ':' + sidOf(P.surfaces[i]); }
export function posOf(P, key) {
  const N = P.surfaces.length;
  if (key === 't:image') return { q: 't', i: N - 1, image: true };
  const m = DESIGN_KEY.exec(key);
  if (!m) return null;
  const i = P.surfaces.findIndex(s => sidOf(s) === m[2]);
  if (i < 0) return null;
  return { q: m[1], i, image: m[1] === 't' && i === N - 1 };
}
/* which part each surface is on: its index in P.parts, its kind, its place among the part's surfaces */
export function surfaceParts(P) {
  const out = [];
  P.parts.forEach((p, pi) => { for (let j = 0; j < p.n; j++) out.push({ pi, kind: p.kind, id: p.id, j, n: p.n }); });
  return out;
}
/* what can be changed: a lens's or a mirror's radii; an asphere's or a mirror's conic and aspheric terms; any gap; a lens's glass (the gaps inside it) */
/* the gap after surface i may be negative: air between parts (the next part behind this one), not glass, and not after a
   mirror, where distances run along the light the mirror turns */
export function gapMayBeNegative(P, i) {
  const m = P.materials[i], s = P.surfaces[i];
  return !!m && m.glass === 'AIR' && !(s && s.mirror) && i < P.surfaces.length - 1;
}
export function editable(P, q, i) {
  const sp = surfaceParts(P)[i], s = P.surfaces[i];
  if (!sp) return false;
  // a face met again copies its first meeting (core/assembly.js lensVisits): edited there
  // the last row's thickness is the image distance, the design's own whatever the row
  if (q === 't' && i === P.surfaces.length - 1) return true;
  if (s && s.link) return false;
  if (q === 't' && s && s.glink !== undefined) return false;
  if (q === 'R') return sp.kind === 'lens' || sp.kind === 'mirror';
  // a conic and aspheric terms: an asphere's (a plain lens's surfaces are spheres) and a mirror's conic
  if (q === 'k') return sp.kind === 'mirror' || sp.kind === 'lens' && !!P.parts[sp.pi].asph;
  if (q[0] === 'a' || q[0] === 'f') return sp.kind === 'mirror' || sp.kind === 'lens' && !!P.parts[sp.pi].asph;
  // a diffractive lens's phase terms
  if (q[0] === 'p') return sp.kind === 'lens' && !!P.parts[sp.pi].diff;
  // a graded lens's glass (the gap after the surface, inside the lens)
  if (q[0] === 'n') return sp.kind === 'lens' && !!P.parts[sp.pi].grin && sp.j < sp.n - 1 && P.materials[i].glass !== 'AIR';
  if (q === 'T') return sp.j === 0 && (sp.kind === 'lens' || sp.kind === 'window' || sp.kind === 'mirror');
  if (q === 'D' || q === 'U' || q === 'X') return sp.j === 0 && (sp.kind === 'lens' || sp.kind === 'window');
  if (q === 'g') return sp.kind !== 'stop' && sp.j < sp.n - 1;
  // a lens surface's clear radius and hole (what light gets through, not how it is bent)
  if (q === 'c') return sp.kind === 'lens';
  if (q === 'h') return sp.kind === 'lens' || sp.kind === 'mirror';
  return true;
}
export function getV(P, at) {
  if (at.q === 'R') return P.surfaces[at.i].R;
  if (at.q === 'k') return P.surfaces[at.i].k;
  if (at.q[0] === 'a') return asphGet(P.surfaces[at.i], +at.q.slice(1));
  if (at.q[0] === 'f') { const F = P.surfaces[at.i].F; return F && F[at.q.slice(1)] || 0; }
  if (at.q[0] === 'p') { const ph = P.surfaces[at.i].ph; return ph && ph[+at.q[1] / 2 - 1] || 0; }
  if (at.q[0] === 'n') { const G = P.materials[at.i] && P.materials[at.i].grad; return G && G[+at.q[1] / 2 - 1] || 0; }
  if (at.q === 'T') { const t = P.surfaces[at.i].tilt; return t ? t[0] / deg : 0; }
  if (at.q === 'D') { const d = P.surfaces[at.i].dec; return d ? d[1] : 0; }
  if (at.q === 'U') { const t = P.surfaces[at.i].tilt; return t ? (t[1] || 0) / deg : 0; }
  if (at.q === 'X') { const d = P.surfaces[at.i].dec; return d ? d[0] || 0 : 0; }
  if (at.q === 'c') { const s = P.surfaces[at.i]; return s.own ? s.own.semi : s.semi; }
  if (at.q === 'h') { const s = P.surfaces[at.i]; return s.own ? s.own.hole : s.obs || s.hole || 0; }
  return at.image ? P.image : P.gaps[at.i];
}
/* a part posed about its first vertex (surface i): tilted t degrees in the plane of the fields and moved
   ov mm across, and tilted u degrees out of it and moved ox mm up (the engine's x), each of its surfaces
   carried round with it as the prescription reads them off the bench */
export function partPose(P, i, t, ov, u, ox) {
  const sps = surfaceParts(P), pi = sps[i].pi, tr = t * deg, tb = (u || 0) * deg, ct = Math.cos(tr), st = Math.sin(tr), cb = Math.cos(tb), sb = Math.sin(tb);
  const g = [sb, st * cb, ct * cb];
  ox = ox || 0;
  let cum = 0;
  for (let k = i; k < P.surfaces.length && sps[k].pi === pi; k++) {
    if (k > i) cum += P.gaps[k - 1];
    const s = P.surfaces[k] = Object.assign({}, P.surfaces[k]);
    if (Math.abs(tr) > 1e-12 || Math.abs(tb) > 1e-12 || Math.abs(ov + cum * g[1]) > 1e-9 || Math.abs(ox + cum * g[0]) > 1e-9) { s.tilt = [tr, tb]; s.dec = [ox + cum * g[0], ov + cum * g[1], cum * (g[2] - 1)]; }
    else { delete s.tilt; delete s.dec; }
  }
}
const TILT_LIM = 29.9;      // a lens's tilt, within what an assembly allows (30°)
/* a surface's even aspheric coefficient of order n (A4 is s.A[0]), and set: the list as long as it needs, no zeros trailing */
export const asphGet = (s, n) => (s.A || [])[(n - 4) / 2] || 0;
export function asphSet(s, n, v) {
  const A = (s.A || []).slice(), j = (n - 4) / 2;
  while (A.length <= j) A.push(0);
  A[j] = isFinite(v) ? v : 0;
  while (A.length && !A[A.length - 1]) A.pop();
  s.A = A;
}
export function setV(P, at, v) {
  if (!editable(P, at.q, at.i)) return;
  if (at.q === 'R') P.surfaces[at.i].R = v === null || !isFinite(v) || Math.abs(v) > 1e9 || v === 0 ? null : v;
  else if (at.q === 'k') P.surfaces[at.i].k = isFinite(v) ? v : 0;
  else if (at.q[0] === 'a') asphSet(P.surfaces[at.i], +at.q.slice(1), v);
  else if (at.q[0] === 'f') { const s = P.surfaces[at.i], F = Object.assign({}, s.F || {}); F[at.q.slice(1)] = isFinite(v) ? v : 0; s.F = F; }
  else if (at.q[0] === 'p') { const s = P.surfaces[at.i], ph = (s.ph || [0, 0, 0, 0]).slice(); ph[+at.q[1] / 2 - 1] = isFinite(v) ? v : 0; s.ph = ph; }
  else if (at.q[0] === 'n') {
    const m = P.materials[at.i] = Object.assign({}, P.materials[at.i]), G = (m.grad || []).slice();
    while (G.length < 3) G.push(0);
    G[+at.q[1] / 2 - 1] = isFinite(v) ? v : 0;
    while (G.length && !G[G.length - 1]) G.pop();
    if (G.length) m.grad = G; else delete m.grad;
  }
  else if (at.q === 'T' || at.q === 'D' || at.q === 'U' || at.q === 'X') {
    const s = P.surfaces[at.i], t0 = s.tilt ? s.tilt[0] / deg : 0, d0 = s.dec ? s.dec[1] : 0, u0 = s.tilt ? (s.tilt[1] || 0) / deg : 0, x0 = s.dec ? s.dec[0] || 0 : 0, mir = !!s.mirror;
    const t = at.q === 'T' && isFinite(v) ? (mir ? Math.max(-80, Math.min(80, v)) : Math.max(-TILT_LIM, Math.min(TILT_LIM, v))) : t0;
    const u = at.q === 'U' && isFinite(v) ? Math.max(-TILT_LIM, Math.min(TILT_LIM, v)) : u0;
    partPose(P, at.i, t, at.q === 'D' && isFinite(v) ? v : d0, u, at.q === 'X' && isFinite(v) ? v : x0);
  }
  else if (at.q === 'c' || at.q === 'h') {
    if (!isFinite(v)) return;
    // the part's own clear radius or hole, at each meeting of the surface; a stack's rings worked out again (stackRings)
    const s0 = P.surfaces[at.i], same = q => q.from && s0.from && q.from.id === s0.from.id && q.from.i === s0.from.i;
    const semi = s0.own ? s0.own.semi : s0.semi, hole = s0.own ? s0.own.hole : s0.obs || s0.hole || 0, max = s0.own && s0.own.max > 0 ? s0.own.max : Infinity;
    for (const s of P.surfaces) {
      if (!same(s)) continue;
      if (at.q === 'c') { const c = Math.min(max, Math.max(hole + 1e-3, v)); if (s.own) s.own = Object.assign({}, s.own, { semi: c }); else s.semi = c; }
      else { const hh = Math.max(0, Math.min(semi - 1e-3, v)); if (s.own) s.own = Object.assign({}, s.own, { hole: hh }); else { s.hole = hh; if (hh > 0) s.obs = hh; else delete s.obs; } }
    }
    stackRings(P);
  }
  else if (at.image) P.image = isFinite(v) ? v : P.image;
  else if (isFinite(v)) P.gaps[at.i] = gapMayBeNegative(P, at.i) ? v : Math.max(0, v);
}
/* how a surface's radius and conic stand to its clear radius: the greatest curvature, and conic, with which it reaches its edge */
const reachOf = s => { const h = s.own ? s.own.semi : s.semi; return h > 0 && isFinite(h) ? h : 0; };
export const curvMost = s => { const h = reachOf(s) && !s.sec ? tightestRadius(reachOf(s), s.k || 0, 0) : 0; return h ? 1 / h : Infinity; };
export const conicMost = s => (reachOf(s) && !s.sec && s.R ? Math.max(-1, (s.R / reachOf(s)) ** 2 - 1) : Infinity);
/* a design's curved faces as its parts have them, before a change; and why the change cannot be kept (a face it made too tight
   to reach its edge), or '' */
export const designFaces = asm => new Map(asmMembers(asm).map(e => [e.id, JSON.parse(JSON.stringify({ type: e.type, diameter: e.diameter, length: e.length, R: e.R, k: e.k, offset: e.offset, retro: e.retro, surfaces: e.surfaces ? e.surfaces.map(s => ({ R: s.R, k: s.k, semi: s.semi })) : [] }))]));
export function facesRefused(asm, was) {
  for (const e of asmMembers(asm)) { const no = faceMadeTight(was.get(e.id), e); if (no) return (e.name || 'A part') + ': ' + no.charAt(0).toLowerCase() + no.slice(1); }
  return '';
}
/* a surface's sag at height h in the plane of the fields (core/sag.js; NaN beyond a sphere's edge) */
export const surfSag = sagInPlane;

/* ---------- Conditions and first order ---------- */
export const primaryNm = c => c.waves[c.primary].nm;
/* the object's distance before the first surface the conditions give (0 for infinity), and the
   options a system is made with for it */
export const objectOf = c => c.object && c.object.kind === 'finite' ? c.object.d : 0;
export const objOpts = (c, o) => Object.assign({}, o, objectOf(c) ? { object: objectOf(c) } : {});
/* the entrance pupil's diameter the conditions give: as set; or for a working F-number in image space,
   from the marginal ray's last angle per unit pupil (the focal length over the F-number, from infinity);
   or for an object-space NA, from the object's distance to the pupil. S0: the system at the primary wavelength */
export function designEpd(c, S0) {
  if (c.aperture.kind === 'epd') return c.aperture.v;
  const u = S0 && S0.par ? Math.abs(S0.par.uEp) : 0;
  if (c.aperture.kind === 'na') { const d = objectOf(c); return d ? 2 * (d + S0.par.epz) * Math.tan(Math.asin(Math.min(0.999, c.aperture.v))) : 10; }
  return u > 0 && isFinite(u) ? 1 / (c.aperture.v * u) : 10;
}
export function designPrescription(asm) {
  const P = asmPrescription(asm), D = designOf(asm);
  P.image = D.image;
  // the image distance is the design's alone: kept at focus, or the image plane held where it is, whatever changed the parts on the bench
  const si = D.solves['t:image'];
  if (si && si.kind === 'hold') P.image = D.image = imageHeld(P, si.v);
  else if (si) { const b = imageSolved(P, asm.cond, si); if (isFinite(b) && !noFocus(asm, P, b)) P.image = D.image = b; else if (farOff(D.image, P)) P.image = D.image = pastTelescope(asm, P); }
  return P;
}
/* the image distance a focus solve gives: the paraxial focus of the primary wavelength ('focus'), or where the rays' mean
   square spot is least ('spot'), over every field and wavelength at the weights the conditions give them, each field about
   its own centroid. Along straight rays that mean square is a parabola in the distance, so its least is had in one step.
   The rays are those that come through (all of them, where none does). Infinite for a system without a focus */
export function imageSolved(P, c, si) {
  const nm0 = primaryNm(c), S0 = lensSystem(P, nm0, objOpts(c)), b = S0.par.back;
  if (si.kind !== 'spot' || !isFinite(b)) return b;
  const o = objOpts(c, { epd: designEpd(c, S0), image: b }), Sw = c.waves.map(w => lensSystem(P, w.nm, o)), pts = pupilRings(4, 12), R = new Float64Array(8);
  const least = all => {
    let num = 0, den = 0;
    for (const f of c.fields) {
      const L = []; let W = 0, x = 0, y = 0, u = 0, v = 0;
      c.waves.forEach((wl, wi) => { for (const p of pts) {
        const r = rayAt(Sw[wi], f.deg * deg, p[0], p[1], R, all); if (!r || r[7] !== 0 || !(Math.abs(r[5]) > 1e-6)) continue;
        const w = wl.w * p[2], q = [w, r[0], r[1], r[3] / r[5], r[4] / r[5]];
        L.push(q); W += w; x += w * q[1]; y += w * q[2]; u += w * q[3]; v += w * q[4];
      } });
      if (!(W > 0)) continue;
      x /= W; y /= W; u /= W; v /= W;
      for (const q of L) { const k = f.w * q[0] / W; num += k * ((q[1] - x) * (q[3] - u) + (q[2] - y) * (q[4] - v)); den += k * ((q[3] - u) ** 2 + (q[4] - v) ** 2); }
    }
    return den > 0 ? b - num / den : NaN;
  };
  const z = least(false), z1 = isFinite(z) ? z : least(true);
  return isFinite(z1) ? z1 : b;
}
/* the image distance that puts the image plane v mm from the first surface along the axis: v less every gap before it */
export const imageHeld = (P, v) => v - P.gaps.reduce((a, b) => a + b, 0);
export const trackOf = P => P.gaps.reduce((a, b) => a + b, 0) + P.image;
export function designSystem(asm, P, nm) {
  const c = asm.cond, S0 = lensSystem(P, primaryNm(c), objOpts(c));
  return lensSystem(P, nm || primaryNm(c), objOpts(c, { epd: designEpd(c, S0), image: P.image }));
}

/* ---------- Solves and pickups ----------
   Pickups first, then each solve, then the pickups again (a solved value may be picked up), twice
   over so a chain settles; then the image distance; then the stop opened to the entrance pupil the
   conditions set. Returns notes on any solve that could not be met. */
function pickupAll(D, P) {
  for (const [k, p] of Object.entries(D.pickups)) {
    const at = posOf(P, k), src = posOf(P, p.from);
    if (!at || !src) continue;
    const v = getV(P, src);
    setV(P, at, v === null ? (at.q === 'R' ? null : 0) : p.scale * v + p.off);
  }
}
/* ---------- Clear radii that follow the beam ----------
   A surface's clear radius is typed, or (its key in the design's follow) worked out: as far from its vertex as the edge
   rays of any field meet it, traced past every blocking, and a twentieth over. A lens is then as wide as the widest of its
   faces. Not for a face the light meets more than once, one stacked on another, or a section of a mirror, whose widths are
   more than the beam's */
export const FOLLOW_OVER = 1.05;
export function mayFollow(P, i) {
  const s = P.surfaces[i], sp = surfaceParts(P)[i];
  return !!s && !!sp && (sp.kind === 'lens' || sp.kind === 'mirror') && !!s.from && !s.from.v && !s.link && !s.own && !s.faceOwn && !s.sec;
}
export const followsBeam = (D, P, i) => !!(D.follow && D.follow.includes('c:' + sidOf(P.surfaces[i]))) && mayFollow(P, i);
/* marks surfaces as following it, or typed (on false) */
export function setFollow(D, keys, on = true) {
  const F = (D.follow || []).filter(k => !keys.includes(k)).concat(on ? keys : []);
  if (F.length) D.follow = F; else delete D.follow;
  if (on) D.vars = D.vars.filter(k => !keys.includes(k));
}
/* a part just put in (or its surfaces, i to j alone), its clear radii following the beam until they are typed; a rod's or a
   cylinder's own width is left as it is made */
export function followNew(asm, id, i, j) {
  const el = project.elements.find(e => e.id === id), P = designPrescription(asm), D = designOf(asm);
  if (!el || el.graded || el.cyl) return;
  const keys = P.surfaces.map((s, k) => (s.from && s.from.id === id && (i === undefined || (k >= i && k <= j)) && mayFollow(P, k) ? 'c:' + sidOf(s) : null)).filter(Boolean);
  if (keys.length) { setFollow(D, keys); commitDesign(asm, P); }
}
/* how far from its vertex the beam meets each surface: 0 where no edge ray gets that far */
export function edgeReach(P, c) {
  const nm = primaryNm(c), S = lensSystem(P, nm, objOpts(c, { epd: designEpd(c, lensSystem(P, nm, objOpts(c))) })), out = new Array(P.surfaces.length).fill(0), R = new Float64Array(8);
  for (const f of c.fields) for (const [px, py] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const ab = aimRay(S, f.deg * deg, px, py);
    if (!ab || !launch(S, f.deg * deg, ab[0], ab[1], R)) continue;
    for (let i = 0; i < S.N; i++) {
      traceRay(S, R, i, i, true);
      if (R[7] !== 0) break;
      const F = S.fr && S.fr[i], d = F ? [R[0] - F.o[0], R[1] - F.o[1], R[2] - F.o[2]] : null, Q = F && F.R;
      const r = F ? Math.hypot(Q[0] * d[0] + Q[3] * d[1] + Q[6] * d[2], Q[1] * d[0] + Q[4] * d[1] + Q[7] * d[2]) : Math.hypot(R[0], R[1]);
      if (r > out[i]) out[i] = r;
    }
  }
  return out;
}
function followBeam(D, c, P) {
  if (!D.follow || !P.surfaces.some((_, i) => followsBeam(D, P, i))) return;
  const reach = edgeReach(P, c);
  P.surfaces.forEach((s, i) => { if (reach[i] > 0 && isFinite(reach[i]) && followsBeam(D, P, i)) { s.semi = Math.max(0.05, (s.hole || 0) + 1e-3, FOLLOW_OVER * reach[i]); delete s.semiX; } });
}
/* a lens with a face that follows, as wide as its faces ask */
function followWidths(asm, P) {
  const D = designOf(asm);
  if (!D.follow) return;
  let i0 = 0;
  for (const p of P.parts) {
    const S = P.surfaces.slice(i0, i0 + p.n), on = S.map((_, j) => followsBeam(D, P, i0 + j)); i0 += p.n;
    if (p.kind !== 'lens' || !on.some(Boolean)) continue;
    const el = project.elements.find(e => e.id === p.id), w = 2 * Math.max(...S.map(s => s.semi));
    if (el && isFinite(w)) el.diameter = on.every(Boolean) ? w : Math.max(w, el.diameter);
  }
}
export function solveDesign(asm, P) {
  const D = designOf(asm), c = asm.cond, nm = primaryNm(c), notes = [];
  const efl = () => lensSystem(P, nm).par.efl;
  for (let pass = 0; pass < 2; pass++) {
    pickupAll(D, P);
    for (const [k, s] of Object.entries(D.solves)) {
      const at = posOf(P, k);
      if (!at || s.kind === 'focus') continue;
      if (s.kind === 'edge') {
        const a = P.surfaces[at.i], b = P.surfaces[at.i + 1];
        const hs = [a.semi, b.semi].filter(v => v > 0 && isFinite(v)), hh = hs.length ? Math.min(...hs) : 0;
        const t = s.v - surfSag(b, hh) + surfSag(a, hh);
        if (isFinite(t) && t >= 0) P.gaps[at.i] = t;
        else if (pass) notes.push('The edge thickness ' + s.v + ' mm can’t be met on surface ' + (at.i + 1) + '.');
      } else if (s.kind === 'fno') {
        if (c.aperture.kind !== 'epd') { if (pass) notes.push('The F-number solve on surface ' + (at.i + 1) + ' needs the aperture given as an entrance pupil diameter.'); continue; }
        // the system's power is affine in this surface's curvature: two traces give it
        const sf = P.surfaces[at.i], c0 = sf.R ? 1 / sf.R : 0, d = 1e-3;
        const p0 = 1 / efl();
        sf.R = 1 / (c0 + d);
        const p1 = 1 / efl(), want = 1 / (s.v * c.aperture.v);
        const c1 = Math.abs(p1 - p0) > 1e-15 ? c0 + (want - p0) * d / (p1 - p0) : c0;
        const most = curvMost(sf), held = Math.abs(c1) > most;         // (no tighter than the face can be and reach its edge)
        sf.R = Math.abs(c1) < 1e-12 ? null : 1 / (held ? Math.sign(c1) * most : c1);
        if (held && pass) notes.push('The F-number solve on surface ' + (at.i + 1) + ' wants a radius of ' + (+(1 / c1).toPrecision(4)) + ' mm, too tight for the face to reach its edge: held at ' + (+sf.R.toPrecision(5)) + ' mm.');
        if (!isFinite(c1) && pass) notes.push('The F-number solve on surface ' + (at.i + 1) + ' has no answer.');
      }
    }
    pickupAll(D, P);
    followBeam(D, c, P);
  }
  const si = D.solves['t:image'];
  if (si && si.kind === 'hold') P.image = imageHeld(P, si.v);
  else if (si) {
    const b = imageSolved(P, c, si);
    if (isFinite(b) && !noFocus(asm, P, b)) P.image = b; else notes.push('The system is afocal: it has no ' + (si.kind === 'spot' ? '' : 'paraxial ') + 'focus.');
  }
  // the stop opens to suit the entrance pupil the conditions set
  if (P.stopIndex >= 0) {
    const S = designSystem(asm, P);
    if (isFinite(S.stopR) && S.stopR > 0) P.surfaces[P.stopIndex].semi = S.stopR;
  }
  D.image = P.image;
  return notes;
}
/* a change made: solved, written to the parts; with configurations, the active one's values kept as
   its own and every other configuration solved again round the change */
export function commitDesign(asm, P) {
  const notes = solveDesign(asm, P), M = mcOf(designOf(asm)), D = designOf(asm);
  // (with configurations, wide enough for the beam in each of them)
  if (M && D.follow) M.configs.forEach((_, ci) => { if (ci !== M.active) cfgSolved(asm, P, ci).surfaces.forEach((s, i) => { if (followsBeam(D, P, i) && s.semi > P.surfaces[i].semi) P.surfaces[i].semi = s.semi; }); });
  followWidths(asm, P);
  asmApply(asm, P);
  mcStore(asm, P);
  mcRefresh(asm, P);
  return notes;
}

/* ---------- Configurations ----------
   The active configuration is the one on the bench: its values are the parts' and its object's
   distance is the conditions'. Each other one keeps its own values for the keys the configurations
   list, and its own object distance; the rest it shares. */
export const mcOf = D => D && D.mc && D.mc.configs && D.mc.configs.length > 1 ? D.mc : null;
/* the conditions configuration ci is designed for: the object moved to its own distance */
export function cfgCond(c, cfg) {
  if (!cfg || !(cfg.obj > 0) || !(c.object && c.object.kind === 'finite')) return c;
  return Object.assign({}, c, { object: { kind: 'finite', d: cfg.obj } });
}
export const mcClone = P => Object.assign({}, P, { surfaces: P.surfaces.map(s => Object.assign({}, s)), gaps: P.gaps.slice(), materials: P.materials.map(m => Object.assign({}, m)) });
/* configuration ci's values put into P (a prescription of the shared values) */
export function cfgApply(P, M, ci) {
  const cfg = M.configs[ci];
  for (const k of M.keys) { const at = posOf(P, k); if (at && k in cfg.v) setV(P, at, cfg.v[k]); }
}
/* configuration ci, solved: P (any configuration's prescription) with its values; D.image is left as it was */
export function cfgSolved(asm, P, ci) {
  const D = designOf(asm), M = mcOf(D), Pc = mcClone(P), img = D.image;
  cfgApply(Pc, M, ci);
  const notes = solveDesign({ cond: cfgCond(asm.cond, M.configs[ci]), design: D }, Pc);
  D.image = img;
  Pc.notes = notes;
  return Pc;
}
/* the active configuration's values (from P, as on the bench) kept as its own */
export function mcStore(asm, P) {
  const M = mcOf(designOf(asm));
  if (!M) return;
  const cfg = M.configs[M.active];
  for (const k of M.keys) { const at = posOf(P, k); if (at) cfg.v[k] = getV(P, at); }
  if (asm.cond.object && asm.cond.object.kind === 'finite') cfg.obj = asm.cond.object.d;
}
/* every other configuration solved again (a solved value it keeps, such as its own focus, follows a change made in another) */
function mcRefresh(asm, P) {
  const M = mcOf(designOf(asm));
  if (!M) return;
  M.configs.forEach((cfg, ci) => {
    if (ci === M.active) return;
    const Pc = cfgSolved(asm, P, ci);
    for (const k of M.keys) { const at = posOf(Pc, k); if (at) cfg.v[k] = getV(Pc, at); }
  });
}
/* another configuration made active: its values onto the bench, its object distance into the conditions */
export function mcSwitch(asm, ci) {
  const D = designOf(asm), M = mcOf(D);
  if (!M || ci === M.active || !M.configs[ci]) return false;
  mcStore(asm, designPrescription(asm));
  M.active = ci;
  const cfg = M.configs[ci];
  if (cfg.obj > 0 && asm.cond.object && asm.cond.object.kind === 'finite') asm.cond = normCond(Object.assign({}, asm.cond, { object: { kind: 'finite', d: cfg.obj } }));
  const P = designPrescription(asm);
  cfgApply(P, M, ci);
  if (M.keys.includes('t:image')) D.image = P.image;
  commitDesign(asm, P);
  return true;
}
/* a configuration added, a copy of the active one (the first time, two: the design as it is, and its copy) */
export function mcAdd(asm) {
  const D = designOf(asm);
  let M = mcOf(D);
  if (!M) {
    const c0 = { name: 'Configuration 1', w: 1, v: {} };
    if (asm.cond.object && asm.cond.object.kind === 'finite') c0.obj = asm.cond.object.d;
    D.mc = M = { keys: [], configs: [c0], active: 0 };
  }
  if (M.configs.length >= MC_MAX) return 'A design has at most ' + MC_MAX + ' configurations.';
  mcStore(asm, designPrescription(asm));
  const a = M.configs[M.active], n = M.configs.length + 1;
  M.configs.push({ name: 'Configuration ' + n, w: a.w, v: Object.assign({}, a.v), ...(a.obj ? { obj: a.obj } : {}) });
  return true;
}
/* configuration ci taken out (the active one hands over to its neighbour); with one left, the design has none */
export function mcRemove(asm, ci) {
  const D = designOf(asm), M = mcOf(D);
  if (!M || !M.configs[ci]) return false;
  if (ci === M.active) mcSwitch(asm, ci ? ci - 1 : 1);
  M.configs.splice(ci, 1);
  if (M.active > ci) M.active--;
  // an operand in that configuration only goes with it; those in later ones follow their configuration
  D.merit.ops = D.merit.ops.filter(o => o.c !== ci).map(o => o.c > ci ? Object.assign({}, o, { c: o.c - 1 }) : o);
  if (M.configs.length < 2) delete D.mc;
  return true;
}
/* a key made to differ between the configurations (each starts from the value it has now), or made shared again (the active one's value kept) */
export function mcKey(asm, P, key, on) {
  const D = designOf(asm), M = mcOf(D);
  if (!M) return false;
  const at = posOf(P, key);
  if (!at || key[0] === 'g') return false;
  if (on) {
    if (M.keys.includes(key)) return false;
    M.keys.push(key);
    const v = getV(P, at);
    for (const cfg of M.configs) cfg.v[key] = v;
  } else {
    M.keys = M.keys.filter(k => k !== key);
    for (const cfg of M.configs) delete cfg.v[key];
  }
  return true;
}
/* one configuration's value of a key (the active one's is the bench's) */
export function mcValue(asm, P, ci, key) {
  const M = mcOf(designOf(asm));
  if (!M || ci === M.active) { const at = posOf(P, key); return at ? getV(P, at) : null; }
  return M.configs[ci].v[key];
}

/* ---------- Surfaces and lenses in and out ----------
   Each edit keeps every other surface where it was along the axis (an inserted lens pushes those
   after it back, by its thickness and a gap), and the design's keys follow their surfaces. */
function reKey(asm, P, edit) {
  const D = designOf(asm), N0 = P.surfaces.length;
  const pos = k => { const at = posOf(P, k); return at ? { q: at.q, i: at.image ? -1 : at.i } : null; };
  const vars = D.vars.map(k => [pos(k)]), solves = Object.entries(D.solves).map(([k, s]) => [pos(k), s]);
  const picks = Object.entries(D.pickups).map(([k, p]) => [pos(k), pos(p.from), p]);
  const mcKeys = mcOf(D) ? D.mc.keys.map(k => [k, pos(k)]) : null, foll = (D.follow || []).map(pos);
  const map = edit();
  if (!map) return false;
  asmApply(asm, P);
  const P2 = asmPrescription(asm);
  P2.image = P.image;
  const back = a => { if (!a) return null; if (a.i === -1) return 't:image'; const j = map(a.i); return j < 0 || j >= P2.surfaces.length ? null : keyAt(P2, a.q, j); };
  const nd = { image: P.image, vars: vars.map(([a]) => back(a)).filter(Boolean), solves: {}, pickups: {}, merit: D.merit, tol: D.tol, follow: foll.map(back).filter(Boolean) };
  for (const [a, s] of solves) { const k = back(a); if (k) nd.solves[k] = s; }
  for (const [a, f, p] of picks) { const k = back(a), kf = back(f); if (k && kf) nd.pickups[k] = Object.assign({}, p, { from: kf }); }
  if (mcKeys) {
    const ks = mcKeys.map(([k, a]) => [k, back(a)]).filter(([, k2]) => k2);
    nd.mc = { active: D.mc.active, keys: ks.map(([, k2]) => k2), configs: D.mc.configs.map(c => Object.assign({}, c, { v: Object.fromEntries(ks.filter(([k]) => k in c.v).map(([k, k2]) => [k2, c.v[k]])) })) };
  }
  void N0;
  asm.design = normDesign(nd);
  commitDesign(asm, P2);
  return true;
}
const zsOf = P => { const z = [0]; for (const g of P.gaps) z.push(z[z.length - 1] + g); return z; };
const gapsFrom = (P, z) => { P.gaps = z.slice(1).map((v, i) => Math.max(0, v - z[i])); };
/* a flat surface after surface i: inside a lens, splitting the glass after it in two (a cemented
   doublet); after a lens's last surface, a new glass 2 mm thick behind it, the rest pushed back */
/* the kinds of surface the element data can insert: each sets the new surface's shape, and marks the part for
   what the surface needs (an asphere's conic, a freeform's terms, a diffractive face's phase, a graded glass) */
export const SURFACE_KINDS = [
  ['flat', 'Flat', 'A plane surface'], ['sphere', 'Spherical', 'A sphere, 100 mm in radius to start'],
  ['conic', 'Conic (asphere)', 'A conic surface: a paraboloid to start, with aspheric terms to add; the part becomes an asphere'],
  ['freeform', 'Freeform', 'An XY polynomial surface, flat to start; the part becomes an asphere'],
  ['diffractive', 'Diffractive', 'A flat face carrying a diffractive phase, nil to start; the part becomes a diffractive lens'],
  ['graded', 'Graded glass', 'A flat surface, the glass after it graded from the axis (its terms nil to start); the part becomes a graded lens'],
  ['same', 'Duplicate surface type', 'A surface of the same kind as the one selected: its radius and conic, with the same kinds of term, nil'],
];
/* ---------- What a new design starts from ----------
   Nothing but its stop; a singlet; a concave mirror; or a cemented doublet: crown (N-BK7) in front, flint (N-SF5) behind, of the same focal length and diameter.
   The doublet's radii are the solution of three conditions, worked out by this engine: f = 50 mm at the d line, no
   primary axial colour between F and C, and no third-order coma with the stop 8 mm in front of its middle; what is left is a
   little spherical aberration and, off the axis, the field's curvature. Its merit has the axial colour as a term. */
export const LENS_STARTS = {
  empty: { label: 'Empty', what: 'A stop alone: put in your own surfaces, lenses and mirrors after it', ops: [] },
  singlet: { label: 'Singlet', what: 'A biconvex N-BK7 lens, f = 50 mm: blue and red light focus 0.77 mm apart', ops: [],
    lens: { diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] } },
  doublet: { label: 'Cemented doublet', what: 'An achromat, f = 50 mm: N-BK7 cemented to N-SF5, blue and red light at one focus, with axial colour in its merit', ops: [{ op: 'CL', target: 0, weight: 100 }],
    lens: { diameter: 25.4, surfaces: [{ R: 29.45 }, { R: -19.67 }, { R: -62 }], gaps: [9, 2.5], materials: [{ glass: 'N-BK7' }, { glass: 'N-SF5' }] } },
  mirror: { label: 'Concave mirror', what: 'A paraboloid, f = 100 mm, with the stop at it: a star on its axis comes to a point', ops: [], mirror: { length: 25.4, R: 200, k: -1 } },
};
/* the part a start has after its stop, made to stand by it at (x, y) with the light running at angle (degrees): a lens's middle 8 mm on, a mirror's face at the stop; null for an empty one */
export function startPart(kind, x, y, angle) {
  const K = LENS_STARTS[kind], copy = o => JSON.parse(JSON.stringify(o));
  if (K.lens) return normElement(Object.assign({ type: 'lens', id: uid(), name: K.label, x: x + 8 * Math.cos(angle * deg), y: y + 8 * Math.sin(angle * deg), angle }, copy(K.lens)));
  if (K.mirror) return normElement(Object.assign({ type: 'mirror', id: uid(), name: K.label, x, y, angle: angle > 0 ? angle - 180 : angle + 180 }, copy(K.mirror)));
  return null;
}
export const startDesign = kind => normDesign({ solves: { 't:image': { kind: 'focus' } }, merit: { ops: LENS_STARTS[kind].ops } });
/* which of them a design still is, nothing changed since: its stop and its lens as made, nothing varied, solved or picked up
   (its conditions may have been set); null once it is a design of its own */
export function startOf(asm) {
  const M = asmMembers(asm), part = M.find(e => e.type !== 'stop'), stop = M.find(e => e.type === 'stop'), D = designOf(asm);
  if (M.length !== (part ? 2 : 1) || !stop || D.vars.length || Object.keys(D.pickups).length || Object.keys(D.solves).join() !== 't:image' || D.solves['t:image'].kind !== 'focus' || D.mc) return null;
  if (part && (part.asphere || part.diffractive || part.graded || part.coat || part.aspheric || part.hole || part.offset)) return null;
  // (its width is the beam's while it follows it)
  const wide = !(D.follow && D.follow.length === (part ? (part.surfaces || [0]).length : 0));
  const bare = JSON.stringify(D.merit), one = e => (e ? JSON.stringify(e.type === 'lens' ? [wide && e.diameter, wide ? e.surfaces : e.surfaces.map(s => Object.assign({}, s, { semi: null })), e.gaps, e.materials] : [e.type, wide && e.length, e.R, e.k]) : '');
  return Object.keys(LENS_STARTS).find(kind => one(part) === one(startPart(kind, 0, 0, 0)) && bare === JSON.stringify(startDesign(kind).merit)) || null;
}
/* one that is still as it started, started from another instead: its stop where it stood, its conditions as set */
export function startAs(asm, kind) {
  const M = asmMembers(asm), stop = M.find(e => e.type === 'stop'), P = asmPrescription(asm), ang = Math.atan2(P.dir[1], P.dir[0]) / deg;
  const gone = new Set(M.filter(e => e !== stop).map(e => e.id)), el = startPart(kind, stop.x, stop.y, ang);
  for (let i = project.elements.length - 1; i >= 0; i--) if (gone.has(project.elements[i].id)) project.elements.splice(i, 1);
  stop.angle = ang;
  if (el) {
    el.group = asm.id; el.bench = asm.bench; if (stop.within) el.within = stop.within; if (stop.z !== undefined) el.z = stop.z;
    project.elements.push(el);
  }
  asm.ref = el ? el.id : stop.id; asm.rev = false; delete asm.seq; delete asm.turn; delete asm.off;
  asm.design = startDesign(kind);
  if (el) followNew(asm, el.id);
}
const LINKED_MSG = 'That row is the light meeting a face again: the face is edited at its first row.';
/* a lens still called what it was made as (Singlet, a number after it or not) called by the glasses in it now: a surface put
   inside a singlet makes a cemented doublet of it, and taken out again a singlet. A name given by hand is left alone */
// (beside one called Singlet, with no number, the next is Singlet 2)
function countedName(name) {
  const m = /^(.+) 1$/.exec(name), has = n => project.elements.some(e => e.name === n);
  if (!m || !has(m[1])) return name;
  let i = 2; while (has(m[1] + ' ' + i)) i++;
  return m[1] + ' ' + i;
}
const MAKEUP = ['', 'Singlet', 'Cemented doublet', 'Cemented triplet'];
function nameByMakeup(id) {
  const el = project.elements.find(e => e.id === id), m = el && el.type === 'lens' && /^(Singlet|Cemented doublet|Cemented triplet|Cemented lens)( \d+)?$/.exec(el.name);
  if (!m || el.materials.some(q => q.glass === 'AIR')) return;
  const is = MAKEUP[el.materials.length] || 'Cemented lens';
  if (is !== m[1]) el.name = project.elements.some(e => e.name === is) ? countedName(nextName(is)) : is;
}
export function insertSurface(asm, P, i, kind = 'flat') {
  if (P.surfaces[i] && P.surfaces[i].link) return LINKED_MSG;
  const sps = surfaceParts(P), sp = sps[i];
  if (!sp || sp.kind !== 'lens') return 'Pick a surface of a lens: a stop or a window takes no more surfaces. Insert an element instead.';
  if (!SURFACE_KINDS.some(k => k[0] === kind)) return 'No such kind of surface.';
  if (pathedRow(P, sps, i)) return insertPathed(asm, P, i, kind);
  const ok = reKey(asm, P, () => {
    const z = zsOf(P), last = sp.j === sp.n - 1, glass = last ? Object.assign({}, P.materials[i - 1] || { glass: 'N-BK7' }) : null;
    const s = { R: null, k: 0, a2: 0, A: [], odd: null, semi: P.surfaces[i].semi, from: { id: sp.id, i: -1 } };
    const el = project.elements.find(e => e.id === sp.id), s0 = P.surfaces[i];
    if (kind === 'sphere') s.R = 100;
    else if (kind === 'conic') { s.R = 100; s.k = -1; if (el) el.asphere = true; }
    else if (kind === 'freeform') { s.F = { 20: 0, '02': 0 }; if (el) el.asphere = true; }
    else if (kind === 'diffractive') { s.ph = [0]; s.dm = (el && el.diffOrder) || 1; if (el) el.diffractive = true; }
    else if (kind === 'same') {
      s.R = s0.R; s.k = s0.k || 0;
      if (s0.A && s0.A.some(a => a)) s.A = s0.A.map(() => 0);
      if (s0.F) { s.F = {}; for (const key of Object.keys(s0.F)) s.F[key] = 0; }
      if (s0.ph) { s.ph = s0.ph.map(() => 0); s.dm = s0.dm || 1; }
      if (s0.cyl) s.cyl = s0.cyl;
    }
    if (kind === 'graded' && el) el.graded = true;
    if (!last) {
      z.splice(i + 1, 0, (z[i] + z[i + 1]) / 2);
      P.materials.splice(i, 0, Object.assign({}, P.materials[i]));
    } else {
      for (let j = i + 1; j < z.length; j++) z[j] += 2;
      z.splice(i + 1, 0, z[i] + 2);
      P.materials.splice(i, 0, glass);
    }
    if (kind === 'graded') P.materials[i + 1] = Object.assign({}, P.materials[i + 1], { grad: (P.materials[i + 1].grad || [0, 0, 0]).slice() });
    P.surfaces.splice(i + 1, 0, s);
    gapsFrom(P, z);
    P.parts[sp.pi].n++;
    return j => j <= i ? j : j + 1;
  });
  if (ok) nameByMakeup(sp.id);
  return ok || 'Nothing was inserted.';
}
/* a surface of the kind chosen after row i of a lens the light is followed through: added to the part itself, after the
   surface the row meets the way the light goes on from it (before it along the part when the light then goes backwards, as off a
   mirror), splitting
   the glass that follows it in two, or at the part's end a new glass 2 mm thick beyond it (the part's other surfaces staying
   where they are). A gap of 0 split is two of 0: the new surface stacked with them, a layer where it reaches as far */
function insertPathed(asm, P, i, kind) {
  const s0 = P.surfaces[i], sp = surfaceParts(P)[i], el = project.elements.find(e => e.id === sp.id);
  if (!el || !el.surfaces || s0.from.i === undefined || s0.from.i < 0) return 'That part cannot take another surface.';
  // the way the light goes on from the row: back the way it came off a mirror
  const fi = s0.from.i, n = el.surfaces.length, along = !s0.fflip !== !!s0.mirror, sg = along ? 1 : -1, t0 = el.surfaces[fi];
  const s = { R: null, k: 0, a2: 0, A: [], semi: t0.semi || null, hole: 0, coat: { mode: 'bare' } };
  if (kind === 'sphere') s.R = 100 * sg;
  else if (kind === 'conic') { s.R = 100 * sg; s.k = -1; el.asphere = true; }
  else if (kind === 'freeform') { s.F = { 20: 0, '02': 0 }; el.asphere = true; }
  else if (kind === 'diffractive') { s.ph = [0]; el.diffractive = true; }
  else if (kind === 'same') {
    s.R = t0.R; s.k = t0.k || 0;
    if (t0.A && t0.A.some(a => a)) s.A = t0.A.map(() => 0);
    if (t0.F) { s.F = {}; for (const key of Object.keys(t0.F)) s.F[key] = 0; }
    if (t0.ph) s.ph = t0.ph.map(() => 0);
  }
  if (kind === 'graded') el.graded = true;
  const cp = m => Object.assign({}, m || { glass: 'N-BK7' });
  let pos;
  if (along && fi < n - 1) { pos = fi + 1; const g = el.gaps[fi]; el.gaps.splice(fi, 1, g / 2, g / 2); el.materials.splice(fi, 0, cp(el.materials[fi])); }
  else if (along) { pos = n; el.gaps.push(2); el.materials.push(cp(el.materials[n - 2])); nudgeAlong(el, 1); }
  else if (fi > 0) { pos = fi; const g = el.gaps[fi - 1]; el.gaps.splice(fi - 1, 1, g / 2, g / 2); el.materials.splice(fi - 1, 0, cp(el.materials[fi - 1])); }
  else { pos = 0; el.gaps.unshift(2); el.materials.unshift(cp(el.materials[0])); nudgeAlong(el, -1); }
  // a graded glass: the glass the light goes on into from the new surface
  if (kind === 'graded') { const gi = along ? Math.min(pos, el.materials.length - 1) : Math.max(pos - 1, 0); el.materials[gi] = Object.assign({}, el.materials[gi], { grad: [0, 0, 0] }); }
  el.surfaces.splice(pos, 0, s);
  partRenumber(asm, P, el, k => (k >= pos ? k + 1 : k));
  nameByMakeup(el.id);
  return true;
}
/* a surface stacked on surface i's: a new surface on the part at the same vertex (a gap of 0 after surface i's), taking
   the centre of the face (its clear radius half way out across the face's annulus), surface i holed to where the new one
   reaches: the two make one face, each applying between its hole and its clear radius. Flat and bare to start; a surface met
   from the far side (a flipped part) stacks the same way, the new one taking the centre of its face. The design's keys on
   the part's later surfaces move along one */
export function stackSurface(asm, P, i) {
  const s = P.surfaces[i];
  if (!s) return 'Select a surface of a lens first: the new one shares its vertex.';
  if (s.link) return LINKED_MSG;
  const sps = surfaceParts(P), sp = sps[i];
  if (!sp || sp.kind !== 'lens' || !s.from || s.from.i === undefined) return 'Pick a surface of a lens: a stop or a window takes no stacked surface.';
  const el = project.elements.find(e => e.id === sp.id);
  if (!el || !el.surfaces || !el.gaps) return 'That part cannot take a stacked surface.';
  const j = s.from.i, t = el.surfaces[j], outer = t.semi || el.diameter / 2, inner = t.hole || 0;
  if (outer - inner < 1e-6) return 'That surface has no face left to share: it is holed to its clear radius.';
  const r = Math.round((inner + (outer - inner) / 2) * 1000) / 1000;
  const n = { R: null, k: 0, a2: 0, A: [], odd: null, semi: r, hole: inner || 0, coat: { mode: 'bare' } };
  t.hole = r;
  // the new one after surface j along the part, stacked on it: the same glass as surface j's gap carries
  el.surfaces.splice(j + 1, 0, n);
  el.gaps.splice(j, 0, 0);
  el.materials.splice(j, 0, Object.assign({}, el.materials[Math.min(j, el.materials.length - 1)] || { glass: 'N-BK7' }));
  partRenumber(asm, P, el, k => (k > j ? k + 1 : k));
  return true;
}
/* after a part's own surfaces changed in number: the design's keys on them (q:id.k, ~v for a later meeting) renumbered by
   to(k) (-1: the key goes, its surface gone), and the design read again from the bench */
function partRenumber(asm, P, el, to) {
  const D = designOf(asm), id = el.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp('^([A-Za-z]+\\d*):' + id + '\\.(\\d+)(~\\d+)?$');
  const re = key => key.replace(rx, (m, q, k, v) => { const k2 = to(+k); return k2 < 0 ? '' : q + ':' + el.id + '.' + k2 + (v || ''); });
  const ok = key => !!re(key);
  const nd = { image: D.image, vars: D.vars.filter(ok).map(re), solves: Object.fromEntries(Object.entries(D.solves).filter(([k]) => ok(k)).map(([k, v]) => [re(k), v])),
    pickups: Object.fromEntries(Object.entries(D.pickups).filter(([k, v]) => ok(k) && ok(v.from)).map(([k, v]) => [re(k), Object.assign({}, v, { from: re(v.from) })])), merit: D.merit, tol: D.tol, follow: (D.follow || []).filter(ok).map(re) };
  if (mcOf(D)) {
    const keys = D.mc.keys.filter(ok);
    nd.mc = { active: D.mc.active, keys: keys.map(re), configs: D.mc.configs.map(c => Object.assign({}, c, { v: Object.fromEntries(Object.entries(c.v).filter(([k]) => ok(k)).map(([k, v]) => [re(k), v])) })) };
  }
  asm.design = normDesign(nd);
  const P2 = asmPrescription(asm); P2.image = P.image;
  commitDesign(asm, P2);
}
/* a lens the light is followed through (stacked faces, mirror coats: its rows are meetings, not its surfaces in turn): whether row i is one */
const pathedRow = (P, sps, i) => !!sps[i] && P.surfaces.some((x, q) => sps[q] && sps[q].id === sps[i].id && x.faceOwn);
/* the part's centre moved along its own axis by d mm (so its other surfaces stay where they are when one is added or taken off an end) */
function nudgeAlong(el, d) { const a = el.angle * deg; el.x += d * Math.cos(a); el.y += d * Math.sin(a); }
/* the kinds of element the element data can insert: a flat singlet, or one of the bench's lens presets (parts/lens.js) */
export const ELEMENT_KINDS = [
  ['singlet', 'Singlet', 'A flat N-BK7 singlet, 2 mm thick, as wide as the design'],
  ['asphere', 'Asphere', 'The bench\u2019s asphere: a conic front face with aspheric terms to add'],
  ['diffractive', 'Diffractive lens', 'The bench\u2019s diffractive lens: a hybrid achromat, its flat face carrying a phase'],
  ['grinrod', 'GRIN rod lens', 'The bench\u2019s graded-index rod lens, a quarter of its pitch long'],
  ['cylinder', 'Cylindrical lens', 'The bench\u2019s cylindrical lens, curved in the plane of the fields'],
];
/* a new element after the part surface i is on, in the gap after it, the rest pushed back if the gap is
   short of room; i 'front': before the first surface. kind: one of ELEMENT_KINDS (a flat singlet unless given) */
export function insertSinglet(asm, P, i, kind = 'singlet') {
  const sps = surfaceParts(P), front = i === 'front';
  i = front ? 0 : i === undefined || i < 0 ? P.surfaces.length - 1 : i;
  const sp = sps[i], after = front ? -1 : i + (sp.n - 1 - sp.j);        // the part's last surface (or before them all)
  if (!ELEMENT_KINDS.some(k => k[0] === kind)) return 'No such kind of element.';
  let el = null;
  const ok = reKey(asm, P, () => {
    const z = zsOf(P);
    const semi = Math.min(25, Math.max(...P.surfaces.filter(s => isFinite(s.semi) && s.semi > 0).map(s => s.semi), 5));
    el = newPart(asm, P, semi, kind);
    const S = partSurfaces(el), M = partMaterials(el), n = S.length, T = el.gaps.reduce((a, b) => a + b, 0);
    const zs = [0]; for (const g of el.gaps) zs.push(zs[zs.length - 1] + g);
    if (front) {
      // before the first surface, 2 mm clear of it: the first vertex moves back, nothing else does
      z.unshift(...zs.map(v => v - T - 2));
      P.surfaces.unshift(...S);
      P.materials.unshift(...M, { glass: 'AIR' });
      P.origin = [P.origin[0] - P.dir[0] * (T + 2), P.origin[1] - P.dir[1] * (T + 2)];
      gapsFrom(P, z.map(v => v - z[0]));
      P.parts.unshift({ id: el.id, kind: 'lens', flip: false, n });
      return j => j + n;
    }
    const wasLast = after === P.surfaces.length - 1;
    const room = !wasLast ? P.gaps[after] : P.image;
    // (after the last surface: a little way on; after a fold mirror half way to the image, clear of the beam the mirror stands in)
    const lead = !wasLast ? Math.max(1, (room - T) / 2) : P.surfaces[after].mirror && P.surfaces[after].tilt ? Math.max(1, (room - T) / 2) : Math.max(1, Math.min(5, room / 4));
    const push = !wasLast ? Math.max(0, lead + T + 1 - room) : 0;
    for (let j = after + 1; j < z.length; j++) z[j] += push;
    const za = z[after] + lead;
    z.splice(after + 1, 0, ...zs.map(v => za + v));
    P.surfaces.splice(after + 1, 0, ...S);
    P.materials.splice(after, 0, { glass: 'AIR' }, ...M);
    gapsFrom(P, z);
    if (wasLast) P.image = Math.max(1, P.image - lead - T);
    P.parts.splice(sp.pi + 1, 0, { id: el.id, kind: 'lens', flip: false, n });
    return j => j <= after ? j : j + n;
  });
  return ok ? el : 'Nothing was inserted.';
}
/* the kinds of mirror the element data can insert: a flat one turned 45° to fold the axis through a right angle (a
   Newtonian's diagonal, a star diagonal), or one square to the axis that sends the light back (flat until given a radius) */
export const MIRROR_KINDS_NEW = [
  ['fold', 'Fold mirror, 45\u00b0', 'A flat mirror turned 45\u00b0 to the axis: the light leaves at a right angle, in the plane of the fields. Its tilt and clear radius are typed in the table'],
  ['back', 'Mirror, facing the light', 'A mirror square to the axis, sending the light back the way it came: flat until given a radius and a conic'],
];
/* how far from the axis the light stands d mm after surface i, all the fields' beams together, to first order (NaN where it cannot be told) */
function beamHalf(asm, P, i, d) {
  const c = asm.cond, fin = objectOf(c), epd = designEpd(c, lensSystem(P, primaryNm(c), objOpts(c)));
  // (the surfaces up to that one alone; a stop further on is left out, its pupil taken at the first surface)
  const Q = Object.assign({}, P, { surfaces: P.surfaces.slice(0, i + 1), gaps: P.gaps.slice(0, i), materials: P.materials.slice(0, i), stopIndex: P.stopIndex <= i ? P.stopIndex : -1 });
  const q = lensSystem(Q, primaryNm(c), objOpts(c)).par, f = Math.max(0, ...c.fields.map(g => Math.abs(g.deg)));
  const marg = fin ? epd / 2 * Math.abs(q.uEp) * Math.abs(d - q.back) : epd / 2 * Math.abs(q.yMarg + d * q.uMarg);
  const chief = fin ? f * Math.abs(q.yChiefF + d * q.uChiefF) : Math.tan(f * deg) * Math.abs(q.yChief + d * q.uChief);
  return marg + chief;
}
/* a new mirror after the part surface i is on (after the last surface with none chosen): three quarters of the way along
   the gap after it, or to the image. The axis folds at it, and what came after it goes round with the fold */
export function insertMirror(asm, P, i, kind = 'fold') {
  if (!MIRROR_KINDS_NEW.some(k => k[0] === kind)) return 'No such kind of mirror.';
  const sps = surfaceParts(P);
  i = i === undefined || i < 0 ? P.surfaces.length - 1 : i;
  const sp = sps[i], after = i + (sp.n - 1 - sp.j);
  const wasLast = after === P.surfaces.length - 1, room = wasLast ? P.image : P.gaps[after], near = P.surfaces[after].semi, wide = isFinite(near) ? near : 10;
  // three quarters of the way along; where there is no room for it (a short gap, or light that comes to no focus ahead),
  // as far on as the part before is wide, and what comes after pushed back
  const lead = room > (wasLast ? 2 : 2 * wide) ? 0.75 * room : wasLast ? Math.max(20, 2 * wide) : Math.max(0.75 * room, wide), push = wasLast || room > 2 * wide ? 0 : 1.5 * lead - room;
  // as wide as the light there needs (a fold's own width is root 2 times what it shows the axis), and a tenth over
  const h = beamHalf(asm, P, after, lead), semi = Math.max(2, isFinite(h) && h > 0 ? +(1.1 * h * (kind === 'fold' ? Math.SQRT2 : 1)).toPrecision(3) : 0.5 * wide);
  let el = null;
  const ok = reKey(asm, P, () => {
    const z = zsOf(P), tilt = kind === 'fold' ? Math.PI / 4 : 0;
    for (let j = after + 1; j < z.length; j++) z[j] += push;
    const ref = project.elements.find(e => e.id === asm.ref) || asmMembers(asm)[0];
    el = normElement({ type: 'mirror', id: uid(), name: nextName(kind === 'fold' ? 'Fold mirror' : 'Mirror'), x: ref.x, y: ref.y, ...(ref.z !== undefined ? { z: ref.z } : {}), angle: 0, length: 2 * semi, group: asm.id, bench: asm.bench });
    project.elements.push(el);
    const za = z[after] + lead;
    z.splice(after + 1, 0, za);
    P.surfaces.splice(after + 1, 0, { R: null, k: 0, a2: 0, A: [], odd: null, semi, mirror: true, from: { id: el.id, i: 0 }, ...(tilt ? { tilt: [tilt, 0], fold: tilt } : {}) });
    P.materials.splice(after, 0, { glass: 'AIR' });
    gapsFrom(P, z);
    if (wasLast) P.image = P.image > 0 ? Math.max(1, P.image - lead) : P.image;
    P.parts.splice(sp.pi + 1, 0, { id: el.id, kind: 'mirror', flip: false, n: 1 });
    return j => j <= after ? j : j + 1;
  });
  return ok ? el : 'There is no room for a mirror there.';
}
/* the new part on the bench, at the assembly's reference and along its axis: a flat singlet as wide as asked,
   or a lens preset as the bench makes it (its own size) */
function newPart(asm, P, semi, kind) {
  const ref = project.elements.find(e => e.id === asm.ref) || asmMembers(asm)[0], ang = Math.atan2(P.dir[1], P.dir[0]) / deg;
  const base = kind === 'singlet' ? { type: 'lens', name: nextName('Singlet'), diameter: 2 * semi, surfaces: [{ R: null }, { R: null }], gaps: [2], materials: [{ glass: 'N-BK7' }] }
    : LENS.make(ref.x, ref.y, kind);
  const el = normElement(Object.assign(base, { id: uid(), x: ref.x, y: ref.y, z: ref.z, angle: ang, group: asm.id, bench: asm.bench }));
  if (ref.z === undefined) delete el.z;
  el.name = countedName(el.name);
  project.elements.push(el);
  return el;
}
/* the part's surfaces and the glasses between them as the prescription holds them (as asmPrescription reads a lens) */
const partSurfaces = el => el.surfaces.map((s, j) => ({ R: s.R, k: s.k || 0, a2: s.a2 || 0, A: (s.A || []).slice(), odd: s.odd ? s.odd.slice() : null, semi: el.diameter / 2, from: { id: el.id, i: j },
  ...(s.F ? { F: Object.assign({}, s.F) } : {}), ...(s.ph ? { ph: s.ph.slice(), dm: el.diffOrder || 1 } : {}), ...(el.cyl ? { cyl: el.cyl } : {}) }));
const partMaterials = el => el.materials.map(m => Object.assign({}, m, m.grad ? { grad: m.grad.slice() } : {}));
/* surface i taken out: a lens of two surfaces goes whole (the gaps either side and its glass
   becoming one gap); a lens's extra surface goes, the glass either side becoming one */
export function removeSurface(asm, P, i) {
  if (P.surfaces[i] && P.surfaces[i].link) return LINKED_MSG;
  const sps = surfaceParts(P), sp = sps[i];
  if (!sp || sp.kind === 'stop') return 'The stop stays: it sets the aperture. Give it a thickness of 0 to put it on the surface after it.';
  if (sp.kind === 'mirror') return 'A mirror is not taken out here: the light\u2019s way turns at it. Undo takes back one just put in.';
  const elP = pathedRow(P, sps, i) && project.elements.find(e => e.id === sp.id);
  if (elP && elP.surfaces.length > 2) {
    // a lens the light is followed through: the surface taken off the part itself, the glass either side of it one
    // (the glass before it kept), or at an end the glass beyond it gone with it, the rest where it was
    const j = P.surfaces[i].from.i, n = elP.surfaces.length;
    (() => {
      elP.surfaces.splice(j, 1);
      if (j === 0) { const g = elP.gaps.shift(); elP.materials.shift(); nudgeAlong(elP, g / 2); }
      else if (j === n - 1) { const g = elP.gaps.pop(); elP.materials.pop(); nudgeAlong(elP, -g / 2); }
      else { elP.gaps.splice(j - 1, 2, elP.gaps[j - 1] + elP.gaps[j]); elP.materials.splice(j, 1); }
    })();
    partRenumber(asm, P, elP, k => (k === j ? -1 : k > j ? k - 1 : k));
    nameByMakeup(elP.id);
    return true;
  }
  if (sp.kind === 'window' || sp.n <= 2 || elP) {
    const lenses = P.parts.filter(p => p.kind === 'lens' || p.kind === 'window').length;
    if (lenses < 2 && !P.parts.some(p => p.kind === 'mirror')) return 'A design keeps at least one lens or mirror: insert the one you want first, then take this out.';
    const a = i - sp.j, b = a + sp.n - 1, id = sp.id;
    // the part the light's way is read from, when that is the one going: another lens, or a mirror the light meets square on
    let ref = null;
    if (asm.ref === id) {
      const at = new Map(); P.surfaces.forEach((s, k) => { if (s.from && !at.has(s.from.id)) at.set(s.from.id, k); });
      const left = P.parts.filter(p => p.id !== id), el = p => project.elements.find(e => e.id === p.id), z0 = zsOf(P);
      const p = left.find(p => p.kind === 'lens' || p.kind === 'window') || left.find(p => p.kind === 'mirror' && Math.abs((P.surfaces[at.get(p.id)].tilt || [0])[0]) < 1e-9);
      if (!p) return 'The mirrors left all stand at an angle to the light, so nothing would say which way it comes: keep a lens, or insert a mirror facing the light first.';
      const d = asmAxisAt(P, z0[at.get(p.id)] - 1e-12).d, g = el(p).angle * Math.PI / 180;
      ref = { id: p.id, rev: p.kind !== 'mirror' && Math.cos(g) * d[0] + Math.sin(g) * d[1] < 0 };
    }
    const ok = reKey(asm, P, () => {
      const z = zsOf(P);
      z.splice(a, b - a + 1);
      P.surfaces.splice(a, b - a + 1);
      // the glass and one of the airs either side
      if (b < P.materials.length) P.materials.splice(a, b - a + 1); else P.materials.splice(a - 1, b - a + 1);
      const z0 = z[0];
      P.origin = [P.origin[0] + P.dir[0] * z0, P.origin[1] + P.dir[1] * z0];
      gapsFrom(P, z.map(v => v - z0));
      P.parts.splice(sp.pi, 1);
      project.elements = project.elements.filter(e => e.id !== id);
      if (ref) { asm.ref = ref.id; asm.rev = ref.rev; }
      return j => j < a ? j : j > b ? j - (b - a + 1) : -1;
    });
    return ok || 'Nothing was taken out.';
  }
  const ok = reKey(asm, P, () => {
    const z = zsOf(P);
    z.splice(i, 1);
    P.surfaces.splice(i, 1);
    if (sp.j === sp.n - 1) P.materials.splice(i - 1, 1); else P.materials.splice(i, 1);
    const z0 = z[0];
    P.origin = [P.origin[0] + P.dir[0] * z0, P.origin[1] + P.dir[1] * z0];
    gapsFrom(P, z.map(v => v - z0));
    P.parts[sp.pi].n--;
    return j => j < i ? j : j > i ? j - 1 : -1;
  });
  if (ok) nameByMakeup(sp.id);
  return ok || 'Nothing was taken out.';
}

/* the height the paraxial chief ray of the largest field lands at on the image plane, wherever that is put: at the paraxial focus,
   the focal length times the tangent (or the magnification times the object) */
function imageHeight(S, fmax, d, image) {
  const p = S.par, s = d ? -fmax / (d + p.epz) : Math.tan(fmax * deg), h = (p.yChief + image * p.uChief) * s;
  return isFinite(h) ? h : d ? p.mag * fmax : p.efl * Math.tan(fmax * deg);
}

/* ---------- What the design gives ----------
   First order at the primary wavelength and the Seidel sums over the largest field */
/* a focus so far from the last surface, against the system's own length, that a telescope has none */
const farOff = (b, P) => !(Math.abs(b) < 1000 * Math.max(1, P.gaps.reduce((a, g) => a + Math.abs(g), 0)));
/* light that leaves parallel, as a telescope's does (none, from an object at infinity, comes to a focus): its angular
   magnification, the angle a field leaves at over the angle it came in at (paraxial; negative upside down, its size alone
   where mirrors turn the light), and the exit pupil, where the eye goes: its width and its distance after the last surface.
   Eyepieces are set by hand, so light within f/100 of parallel counts, unless its field leaves as it came (a weak lens).
   Null for everything else, and for an object close by, whose light has no one angle */
export function telescopeOf(S, P) {
  if (S.obj) return null;
  const u = Math.abs(S.par.uEp) * S.epr, m = P.surfaces.some(s => s.mirror) ? Math.abs(S.par.uChief) : S.par.uChief;
  if (!(u < 1e-9 || (u < 0.005 && Math.abs(Math.abs(m) - 1) > 0.05)) || !P.surfaces.some(s => s.R)) return null;
  return { mag: m, xpd: 2 * S.epr * S.par.xpr, xpz: S.par.xpz - S.z[S.N - 1] };
}
/* a focus b that is no focus: a telescope's, so far off that its image plane there would leave the lenses a dot in the drawing */
const noFocus = (asm, P, b) => farOff(b, P) && !!telescopeOf(designSystem(asm, P), P);
/* where a telescope's image plane stands when it has no place of its own: at the exit pupil, where the eye goes, or if that is
   inside, a tenth of the system's length on */
function pastTelescope(asm, P) {
  const T = telescopeOf(designSystem(asm, P), P), z = T ? T.xpz : NaN;
  return z > 0 && !farOff(z, P) ? z : Math.max(1, 0.1 * P.gaps.reduce((a, g) => a + Math.abs(g), 0));
}
export function designFigures(asm, P) {
  const c = asm.cond, nms = c.waves.map(w => w.nm), S = designSystem(asm, P);
  const lo = Math.min(...nms), hi = Math.max(...nms), o = objOpts(c, { epd: 2 * S.epr, image: P.image });
  const Ss = hi > lo ? lensSystem(P, lo, o) : null, Sl = hi > lo ? lensSystem(P, hi, o) : null;
  const fmax = Math.max(...c.fields.map(f => Math.abs(f.deg)));
  // (a telescope whose radii are typed to a few figures: its light is parallel but for their rounding, and meets nowhere that matters)
  const scope = telescopeOf(S, P), far = scope && farOff(S.par.bfl, P), efl = far ? Infinity : S.par.efl, d = objectOf(c);
  // the F-number, paraxial, from the marginal ray's last angle (from infinity, the focal length over the pupil); the working one, wfno, from the real edge rays'
  const fno = !far && Math.abs(S.par.uEp) > 0 ? 1 / (2 * S.epr * Math.abs(S.par.uEp)) : Infinity;
  return { S, scope, epd: 2 * S.epr, efl, bfl: far ? Infinity : S.par.bfl, fno, wfno: workingCone(S).fw, track: P.gaps.reduce((a, b) => a + b, 0) + P.image,
    epz: S.par.epz, xpz: S.par.xpz - S.z[S.N - 1], imgH: imageHeight(S, fmax, d, P.image), fmax, seidel: seidel(S, fmax, Ss, Sl), lo, hi,
    object: d, mag: d ? S.par.mag : 0, imgDist: S.par.back, na: d ? Math.sin(Math.atan(S.epr / (d + S.par.epz))) : 0 };
}

/* ---------- The light the bench sends it ----------
   From the last trace's rays on its tab: each ray where it crosses a plane just before the first
   surface, going forward and inside its clear radius. Each source gives a field (its rays' mean
   angle to the axis) and its wavelengths; the widest beam, measured square to itself, the
   entrance pupil. Null when no light reaches it. */
export function condFromRays(asm, P, rays, linesOf) {
  const [ox, oy] = P.origin, [dx, dy] = P.dir, s0 = P.surfaces[0];
  const h0 = isFinite(s0.semi) && s0.semi > 0 ? s0.semi : 12.7, sg = surfSag(s0, h0);
  const zp = Math.min(0, isFinite(sg) ? sg : 0) - 0.5;
  const by = new Map();
  for (const r of rays) {
    if (r.bench !== asm.bench) continue;
    const p = r.pts;
    for (let k = 0; k + 3 < p.length; k += 2) {
      const z0 = (p[k] - ox) * dx + (p[k + 1] - oy) * dy, z1 = (p[k + 2] - ox) * dx + (p[k + 3] - oy) * dy;
      if (!(z0 < zp && z1 >= zp)) continue;
      const y0 = -(p[k] - ox) * dy + (p[k + 1] - oy) * dx, y1 = -(p[k + 2] - ox) * dy + (p[k + 3] - oy) * dx;
      const f = (zp - z0) / (z1 - z0), y = y0 + f * (y1 - y0);
      if (Math.abs(y) <= h0 * 1.001) {
        const a = Math.atan2(y1 - y0, z1 - z0);
        if (!by.has(r.src)) by.set(r.src, []);
        by.get(r.src).push({ y, a });
      }
      break;
    }
  }
  if (!by.size) return null;
  const fields = new Set([0]), waves = new Set(), pts = [];
  let epd = 0, na = 0;
  for (const [src, L] of by) {
    const a = L.reduce((s, r) => s + r.a, 0) / L.length;
    fields.add(Math.round(Math.abs(a / deg) * 100) / 100);
    const across = L.map(r => r.y * Math.cos(a));
    epd = Math.max(epd, Math.max(...across) - Math.min(...across));
    for (const nm of linesOf(src)) waves.add(nm);
    // light from a point: its rays' common point, by least squares (each ray the line through (zp, y) at angle a)
    const spread = Math.max(...L.map(r => r.a)) - Math.min(...L.map(r => r.a));
    if (L.length >= 2 && spread > 2e-4) {
      let m11 = 0, m12 = 0, m22 = 0, b1 = 0, b2 = 0;
      for (const r of L) {
        const nz = -Math.sin(r.a), ny = Math.cos(r.a), c = nz * zp + ny * r.y;   // the line: nz z + ny y = c
        m11 += nz * nz; m12 += nz * ny; m22 += ny * ny; b1 += nz * c; b2 += ny * c;
      }
      const det = m11 * m22 - m12 * m12;
      if (Math.abs(det) > 1e-12) {
        const z = (b1 * m22 - b2 * m12) / det, y = (m11 * b2 - m12 * b1) / det;
        if (z < 0) { pts.push({ d: -z, h: y }); na = Math.max(na, Math.sin(spread / 2)); }
      }
    }
  }
  const W = [...waves].filter(nm => nm >= 100 && nm <= 1e7).sort((a, b) => a - b).slice(0, 12);
  const out = { fields: [...fields].sort((a, b) => a - b).slice(0, 12), waves: W, epd, sources: by.size, object: 0 };
  // every source a point at much the same distance: an object there, its fields the points' heights
  if (pts.length === by.size) {
    const d = pts.reduce((s2, q) => s2 + q.d, 0) / pts.length;
    if (pts.every(q => Math.abs(q.d - d) < 0.02 * d + 0.5)) {
      out.object = +d.toPrecision(6); out.na = +na.toPrecision(4);
      out.heights = [...new Set([0, ...pts.map(q => Math.round(Math.abs(q.h) * 1000) / 1000)])].sort((p2, q2) => p2 - q2).slice(0, 12);
    }
  }
  return out;
}
/* conditions to design for from that light: the bench's fields and wavelengths, its beam as the entrance pupil */
export function condFromBench(asm, B) {
  const c = asm.cond;
  if (B.object) return normCond({ object: { kind: 'finite', d: B.object }, aperture: B.na > 0 ? { kind: 'na', v: B.na } : c.aperture,
    fields: B.heights.map(deg => ({ deg, w: 1 })), waves: (B.waves.length ? B.waves : c.waves.map(w => w.nm)).map(nm => ({ nm, w: 1 })),
    primary: B.waves.length ? Math.floor((B.waves.length - 1) / 2) : c.primary });
  return normCond({ aperture: B.epd > 1e-6 ? { kind: 'epd', v: +B.epd.toPrecision(6) } : c.aperture,
    fields: B.fields.map(deg => ({ deg, w: 1 })), waves: (B.waves.length ? B.waves : c.waves.map(w => w.nm)).map(nm => ({ nm, w: 1 })),
    primary: B.waves.length ? Math.floor((B.waves.length - 1) / 2) : c.primary });
}
/* how the bench uses it outside what it is designed for: a list of short sentences, empty when within */
export function condMismatch(asm, B) {
  const c = asm.cond, out = [], d = objectOf(c);
  const fmax = Math.max(...c.fields.map(f => Math.abs(f.deg)));
  if (!d && B.object) out.push('its light comes from a point ' + (+B.object.toPrecision(4)) + ' mm before it, but it is designed for an object at infinity');
  else if (d && !B.object) out.push('its light is parallel, but it is designed for an object ' + (+d.toPrecision(4)) + ' mm before it');
  else if (d) {
    if (Math.abs(B.object - d) > 0.02 * d + 0.5) out.push('its object is ' + (+B.object.toPrecision(4)) + ' mm before it, not the ' + (+d.toPrecision(4)) + ' mm it is designed for');
    const hmax = Math.max(...B.heights);
    if (hmax > fmax * 1.01 + 1e-3) out.push('light from ' + (+hmax.toPrecision(4)) + ' mm off the axis, beyond its fields (to ' + (+fmax.toPrecision(4)) + ' mm)');
  } else {
    const bmax = Math.max(...B.fields);
    if (bmax > fmax + 0.05) out.push('light arrives at ' + (+bmax.toFixed(2)) + '°, beyond its fields (to ' + (+fmax.toFixed(2)) + '°)');
  }
  const nms = c.waves.map(w => w.nm), lo = Math.min(...nms), hi = Math.max(...nms);
  const off = B.waves.filter(nm => nm < lo - 0.5 || nm > hi + 0.5);
  if (off.length) out.push(off.map(nm => +nm.toPrecision(5)).join(', ') + ' nm, outside its wavelengths (' + (lo === hi ? +lo.toPrecision(5) : +lo.toPrecision(5) + ' to ' + (+hi.toPrecision(5))) + ' nm)');
  const epd = designEpd(c, lensSystem(asmPrescription(asm), primaryNm(c), objOpts(c)));
  if (!d && !B.object && B.epd > epd * 1.02 + 1e-3) out.push('a beam ' + (+B.epd.toPrecision(3)) + ' mm across, wider than its entrance pupil (' + (+epd.toPrecision(3)) + ' mm)');
  return out;
}
