import { deg } from './maths.js';
import { DOVE_RATIO } from '../state/project.js';
import { rollFrame } from '../engines/trace.js';
import { ffGrad, ffList, ffSag } from './freeform.js';
import { dpOn, normOrder } from './diffractive.js';
import { sagR2, sameRing, stackOrder } from './sag.js';
import { tileCurv, tileDepth, tileGrad, tileOf, tileSag } from './lenslets.js';
import { lensZones } from './rf.js';


/* ==========================================================================
   Geometry
   Every element has a local frame: origin at (x, y), local +x along `angle`.
   Surfaces are sag curves x = z + sag(y) in that frame, |y| ≤ semi.
   ========================================================================== */

export function sagFn(s, y) {
  if (s.tile) return tileSag(s.tile, y, 0);                                    // a face of lenslets (core/lenslets.js)
  // a freeform's terms in the plane (x = 0), about the parent surface's vertex as the rest
  const f = s.FL ? ffSag(s.FL, 0, y + (s.y0 || 0)) - (s.y0 ? ffSag(s.FL, 0, s.y0) : 0) : 0;
  if (s.y0) return rawSag(s, y + s.y0) - s.sag0 + f;
  return rawSag(s, y) + f;
}
export function dsagFn(s, y) { return s.tile ? tileGrad(s.tile, y, 0)[0] : rawDsag(s, y + (s.y0 || 0)) + (s.FL ? ffGrad(s.FL, 0, y + (s.y0 || 0))[1] : 0); }

/* the sag; a zoned RF lens's cut face (s.zone, from lensSurfaces) is the smooth face stepped back by the whole layers
   taken out at that radius, each step a sheer wall (its slope, rawDsag, is the smooth face's between the walls) */
export const rawSag = (s, y) => sagR2(s.c, s.k, s.a2, s.A, s.odd, y * y, true) + (s.zone ? (s.zone.off ? s.zone.off(Math.abs(y)) : s.zone.sg * s.zone.k(Math.abs(y)) * s.zone.dz) : 0);
/* A Fresnel face (a surface's fresnel: its pitch, mm): the curved face cut into rings that wide, each keeping the
   slope of the whole face where it is but brought back to the face's vertex plane, a sheer wall (a riser) between
   one ring and the next: the sawtooth a moulded Fresnel lens has. As a zone (rawSag adds off(r); zoneHit meets the
   risers, where the light is lost to the beam, as on a real one). Null for a flat face or no pitch. */
export function fresnelZone(sd, c, semi) {
  const p = sd.fresnel;
  if (!(p > 0) || (!c && !sd.a2 && !(sd.A && sd.A.some(v => v)) && !(sd.odd && sd.odd.some(v => v)))) return null;
  const base = r => sagR2(c, sd.k || 0, sd.a2 || 0, sd.A || [], sd.odd, r * r, true), steps = [];
  for (let r = p; r < semi - 1e-9 && steps.length < 2000; r += p) steps.push(r);
  if (!steps.length) return null;
  const ring = r => Math.min(steps.length, Math.floor(r / p + 1e-12));
  return { fresnel: p, steps, off: r => -base(ring(r) * p), k: ring, dz: 0, sg: 1 };
}
/* A ray meeting a zoned face, in the face's own frame (x along the axis from the vertex, y across, z up): the ray
   (px, py, pz) + t (dx, dy, dz) over t in [t0, t1]. Where it first meets the face, { t, wall }: wall true where it
   runs into a step's wall (the face jumps across its path there), where the light is lost to the beam. The sag's
   jumps split the search: a root is found on a continuous stretch, a wall where the sign changes across a jump.
   Null when the ray misses. */
export function zoneHit(s, px, py, pz, dx, dy, dz, t0, t1) {
  const g = t => px + t * dx - rawSag(s, Math.hypot(py + t * dy, pz + t * dz));
  const N = 64, step = (t1 - t0) / N, eps = 1e-9 * (1 + Math.abs(t1));
  let ta = t0, fa = g(ta);
  for (let i = 1; i <= N; i++) {
    const tb = t0 + i * step, fb = g(tb);
    if (fa === 0) return { t: ta, wall: false };
    if (fa * fb <= 0) {
      // the steps' walls crossed within the bracket, in order along the ray
      const cuts = [], a2 = dy * dy + dz * dz, b2 = 2 * (py * dy + pz * dz);
      if (a2 > 1e-30) for (const rs of s.zone.steps) {
        const c2 = py * py + pz * pz - rs * rs, disc = b2 * b2 - 4 * a2 * c2;
        if (disc < 0) continue;
        const sq = Math.sqrt(disc);
        for (const t of [(-b2 - sq) / (2 * a2), (-b2 + sq) / (2 * a2)]) if (t > ta + eps && t < tb - eps) cuts.push(t);
      }
      cuts.sort((u, v) => u - v);
      let lo = ta, flo = fa;
      for (const u of [...cuts, tb]) {
        const hi = u === tb ? tb : u - eps, fhi = u === tb ? fb : g(hi);
        if (flo * fhi <= 0) {
          let a = lo, b = hi, fA = flo;
          for (let it = 0; it < 60; it++) { const m = (a + b) / 2, fm = g(m); if ((fm < 0) === (fA < 0)) { a = m; fA = fm; } else b = m; if (b - a < 1e-12) break; }
          return { t: (a + b) / 2, wall: false };
        }
        if (u === tb) break;
        const fj = g(u + eps);
        if (fhi * fj < 0) return { t: u, wall: true };
        lo = u + eps; flo = fj;
      }
    }
    ta = tb; fa = fb;
  }
  return null;
}
export function rawDsag(s, y) {
  const y2 = y * y;
  let v = 0;
  if (s.c !== 0) {
    const arg = 1 - (1 + s.k) * s.c * s.c * y2;
    v = s.c * y / Math.sqrt(Math.max(1e-12, arg));
  }
  v += 2 * s.a2 * y;
  let p = y2 * y;
  for (let j = 0; j < s.A.length; j++) { v += (4 + 2*j) * s.A[j] * p; p *= y2; }
  if (s.odd) {
    // a ray on the tip itself sees the two sides of the cone equally, so no slope: it goes straight
    const r = Math.abs(y), sg = y < -1e-12 ? -1 : y > 1e-12 ? 1 : 0;
    let q = 1;
    for (let j = 0; j < s.odd.length; j++) { v += (j + 1) * s.odd[j] * q * sg; q *= r; }
  }
  return v;
}

/* Local curvature of a sag surface at height y: what a Gaussian beam sees there */
function curvAt(s, y) {
  // an axicon's cone (the odd r^1 term) has no curvature away from its tip; the tip's kink
  // is not a lens the beam's pilot should take
  if (s.odd && s.odd[0]) s = Object.assign({}, s, { odd: [0, ...s.odd.slice(1)] });
  const h = Math.max(1e-4, s.semi * 1e-3);
  const d1 = dsagFn(s, y);
  const d2 = (dsagFn(s, y + h) - dsagFn(s, y - h)) / (2 * h);
  return d2 / Math.pow(1 + d1 * d1, 1.5);
}

/* A mask's amplitude and delay at (u across, v up) in the bench's frame: a mask rolled about its
   axis has its pattern turned with it */
export function maskOf(s) {
  if (!s.maskFn || !(s.tilt && s.roll)) return s.maskFn;
  if (!s._mf) Object.defineProperty(s, '_mf', { value: (u, v, l) => s.maskFn(...rollFrame(s, u, v), l), enumerable: false });
  return s._mf;
}
/* A surface's curvature in the bench plane, for the beam's pilot in it: a cylinder rolled about
   its axis keeps cos^2 of its power there (one curved out of the plane, sin^2) */
export function kapIn(s, y) {
  if (s.tile) return tileCurv(s.tile, y);
  // any term that curves the face (not the conic alone: a2, the even and odd terms, a freeform's) gives it power; an
  // axicon's cone alone none (curvAt leaves its r term out)
  const curved = s.c || s.a2 || (s.A && s.A.some(v => v)) || (s.odd && s.odd.some((v, j) => j && v)) || s.FL;
  let k = curved ? curvAt(s, y) : 0;
  if (s.tilt && s.roll) {
    const c2 = Math.cos(s.roll) ** 2;
    if (s.cylS) k = (s.cylS.c || 0) * (1 - c2) + 2 * (s.cylS.a2 || 0) * (1 - c2);
    else if (s.cyl === 'plane') k *= c2;
  }
  return k;
}
/* The tightest radius a face of conic k can have and still reach out to semi (y0: its middle's offset along the parent
   curve): a sphere's half its width across; a paraboloid or hyperboloid (k of -1 or less) reaches any width */
export const tightestRadius = (semi, k, y0) => (1 + (k || 0) > 0 ? (semi + Math.abs(y0 || 0)) * Math.sqrt(1 + (k || 0)) : 0);
/* A part's curved faces (a lens's, a mirror's, a curved screen's), each { i, R, k, y0, semi } with the clear radius it has to
   reach, and how much too tight each is: 1 a face that just reaches its edge (a ball), more one that cannot be made */
export function curvedFaces(el) {
  if (el.type === 'lens') return el.surfaces.map((s, i) => ({ i, R: s.R, k: s.k || 0, y0: 0, semi: s.semi || el.diameter / 2 }));
  if (el.type === 'mirror' && !el.retro) return [{ i: 0, R: el.R, k: el.k || 0, y0: Math.abs(el.offset || 0), semi: el.length / 2 }];
  return el.type === 'screen' ? [{ i: 0, R: el.R, k: 0, y0: 0, semi: el.length / 2 }] : [];
}
export const faceTight = f => (f.R ? tightestRadius(f.semi, f.k, f.y0) / Math.abs(f.R) : 0);
const REACH_PATH = { lens: /^(diameter|surfaces\.\d+\.(R|k|semi))$/, mirror: /^(length|R|k|offset)$/, screen: /^(length|R)$/ };
/* what a setting asked to be v is held to so that no face is left too tight to reach its own edge ({ v, face }), or null where v
   may be had: a radius no tighter, a conic, a width, a clear radius and an offset no more than the face reaches. A face too
   tight already (from a file) may be brought nearer, never made worse */
export function reachHeld(el, path, v) {
  if (!REACH_PATH[el.type] || !REACH_PATH[el.type].test(path)) return null;
  const at = path.split('.'), q = at[at.length - 1], was = curvedFaces(el);
  const next = was.map(f => {
    if (at.length === 3 && +at[1] !== f.i) return f;
    if (q === 'R') return Object.assign({}, f, { R: v });
    if (q === 'k') return Object.assign({}, f, { k: v || 0 });
    if (q === 'offset') return Object.assign({}, f, { y0: Math.abs(v || 0) });
    return Object.assign({}, f, { semi: q === 'semi' ? v || el.diameter / 2 : v / 2 });       // (a new diameter is every face's)
  });
  let held = null, face = null;
  next.forEach((f, j) => {
    const t = faceTight(f);
    if (t <= 1 + 1e-9 || t <= faceTight(was[j]) * (1 + 1e-9)) return;
    const reach = f.k > -1 ? Math.abs(f.R) / Math.sqrt(1 + f.k) : Infinity, o = was[j];
    const to = q === 'R' ? Math.sign(v) * tightestRadius(f.semi, f.k, f.y0) : q === 'k' ? Math.max(o.k, (f.R / (f.semi + f.y0)) ** 2 - 1)
      : q === 'offset' ? Math.sign(v) * Math.max(o.y0, reach - f.semi) : (q === 'semi' ? 1 : 2) * Math.max(o.semi, reach - f.y0);
    if (held === null || Math.abs(to) < Math.abs(held)) { held = to; face = f; }
  });
  return held === null ? null : { v: held, face };
}
/* why a setting cannot be v (reachHeld), in words, or '' */
const mm5 = v => String(+v.toPrecision(5));
export function reachRefused(el, path, v) {
  const h = reachHeld(el, path, v);
  if (!h) return '';
  const q = path.split('.').pop(), f = h.face, which = 'a face of radius ' + mm5(Math.abs(f.R)) + ' mm' + (f.k && q !== 'k' ? ' and conic ' + mm5(f.k) : '');
  if (q === 'R') return 'A radius under ' + mm5(Math.abs(h.v)) + ' mm does not reach the edge of this face';
  if (q === 'k') return 'With a conic over ' + mm5(h.v) + ', ' + which + ' does not reach its edge';
  return (q === 'offset' ? 'Offset more than ' : q === 'semi' ? 'Past a clear radius of ' : 'Wider than ') + mm5(Math.abs(h.v)) + ' mm, ' + which + ' does not reach its edge';
}
/* a part's faces after a change that made one too tight, in words, or '' (several settings at once: a script's, the designer's) */
export const faceMadeTight = (was, next) => { const W = was ? curvedFaces(was) : [], bad = curvedFaces(next).findIndex((f, j) => faceTight(f) > Math.max(1, W[j] ? faceTight(W[j]) : 0) * (1 + 1e-9)); return bad < 0 ? '' : tightWords(next, curvedFaces(next)[bad]); };
/* the faces a part has that cannot be made, in words (a file may hold them: it is opened, and its part says so) */
export const tightFaces = el => curvedFaces(el).filter(f => faceTight(f) > 1 + 1e-6).map(f => tightWords(el, f) + ' Light further out than the face reaches misses it.');
const tightWords = (el, f) => (el.type === 'lens' ? 'Face ' + (f.i + 1) : 'Its face') + ' has a radius of ' + mm5(Math.abs(f.R))
  + ' mm, which does not reach its edge, ' + mm5(f.semi) + ' mm from its middle' + (f.y0 ? ' (offset ' + mm5(f.y0) + ' mm)' : '') + ': it takes ' + mm5(tightestRadius(f.semi, f.k, f.y0)) + ' mm or more' + (f.k ? ' with its conic' : '') + '.';
/* Build a traced surface description in an element's local frame */
export function makeSurf(el, z, c, k, a2, A, semi, extra) {
  const s = Object.assign({ el, z, c, k, a2, A, semi, y0: 0 }, extra);
  if (c !== 0 && (1 + k) > 0) {
    const lim = 0.99999 / (Math.abs(c) * Math.sqrt(1 + k)) - Math.abs(s.y0);
    if (semi > lim) semi = Math.max(1e-6, lim);
  }
  s.semi = semi;
  s.sag0 = s.y0 ? rawSag(s, s.y0) : 0;
  const plain = A.every(v => v === 0) && !(s.odd && s.odd.some(v => v !== 0)) && !s.FL && !s.zone && !s.tile;
  s.flat = (c === 0 && a2 === 0 && plain && !s.y0);
  s.conicOnly = !s.flat && a2 === 0 && plain && !s.y0;
  let lo = 0, hi = 0;
  if (!s.flat) {
    const M = s.zone ? 512 : 64;
    for (let i = 0; i <= M; i++) {
      const v = sagFn(s, semi * (2 * i / M - 1));
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    // a freeform's sag up and down out of the plane too, over its round aperture
    if (s.FL) for (let i = -16; i <= 16; i++) for (let j = -16; j <= 16; j++) {
      const y = semi * i / 16, h = semi * j / 16;
      if (y * y + h * h > semi * semi) continue;
      const v = rawSag(s, Math.hypot(y + s.y0, h)) - s.sag0 + ffSag(s.FL, h, y + s.y0) - (s.y0 ? ffSag(s.FL, 0, s.y0) : 0);
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (s.tile) { lo = Math.min(0, tileDepth(s.tile)); hi = Math.max(0, tileDepth(s.tile)); }
  s.xmin = z + lo - 1e-9; s.xmax = z + hi + 1e-9;
  return s;
}

export function lensSurfaces(el) {
  const T = el.gaps.reduce((a, b) => a + b, 0);
  let z = -T / 2;
  const out = [];
  // surfaces a gap of 0 apart share a vertex (a stack): the glass before the stack is before each of them, the glass after it after
  const first = new Array(el.surfaces.length), last = new Array(el.surfaces.length);
  for (let i = 0; i < el.surfaces.length; i++) first[i] = i > 0 && el.gaps[i - 1] === 0 ? first[i - 1] : i;
  for (let i = el.surfaces.length - 1; i >= 0; i--) last[i] = i < el.surfaces.length - 1 && el.gaps[i] === 0 ? last[i + 1] : i;
  // a zoned RF lens (core/rf.js lensZones): its curved face cut back where whole layers come out, as it is made
  const Z = !el.cyl && el.zoned ? lensZones(el) : null, zone = Z && Z.steps.length ? { k: Z.k, dz: Z.dz, steps: Z.steps, sg: Z.face === 0 ? 1 : -1 } : null;
  for (let i = 0; i < el.surfaces.length; i++) {
    const sd = el.surfaces[i];
    const c = sd.R === null ? 0 : 1 / sd.R;
    // a cylinder curved out of the bench plane is flat to the rays in it; its profile rides
    // along for the field and the cavity matrices, which trace out of the plane
    const out2 = el.cyl === 'out';
    const s = makeSurf(el, z, out2 ? 0 : c, out2 ? 0 : sd.k, out2 ? 0 : sd.a2, out2 ? [] : sd.A,
      sd.semi || el.diameter / 2, {
        odd: out2 ? undefined : sd.odd, FL: out2 ? null : ffList(sd.F),
        cyl: el.cyl, cylS: out2 ? { c, k: sd.k, a2: sd.a2, A: sd.A, odd: sd.odd } : undefined,
        kind: 'refract', coat: sd.coat, zone: zone && i === Z.face ? zone : out2 ? undefined : fresnelZone(sd, c, sd.semi || el.diameter / 2) || undefined,
        // a hole about the axis: no surface inside it; a mirror coating: silvered, for the drawing
        hole: sd.hole > 0 && sd.hole < (sd.semi || el.diameter / 2) - 1e-9 ? sd.hole : 0, silver: !!(sd.coat && sd.coat.mode === 'mirror'), stack: first[i],
        // a diffractive lens's phase on this face, in its order (core/diffractive.js)
        ph: el.diffractive && !el.cyl && dpOn(sd.ph) ? sd.ph : null, dm: normOrder(el.diffOrder),
        front: first[i] === 0 ? { glass: 'AIR' } : el.materials[first[i] - 1],
        back: last[i] === el.surfaces.length - 1 ? { glass: 'AIR' } : el.materials[last[i]],
      });
    s.si = i;
    out.push(s);
    z += el.gaps[i] || 0;
  }
  // a stack's members know each other: a ray meets a member only where it is the surface there (stackOrder)
  for (const s of out) { const g = out.filter(q => q.stack === s.stack); if (g.length > 1) s.peers = g; }
  // members over the same ring are layers (sameRing), met one after another: each has the glass between it and the next layer
  // on its own sides (the stack's before the first, and after the last)
  for (const s of out) {
    if (!s.peers || s.layers) continue;
    const L = s.peers.filter(q => sameRing(q, s));
    if (L.length < 2) continue;
    L.forEach((q, k) => {
      q.layers = L;
      if (k > 0) q.front = el.materials[L[k - 1].si];
      if (k < L.length - 1) q.back = el.materials[q.si];
    });
  }
  return out;
}

/* a lens's surfaces (lensSurfaces) in their stacks: those sharing a vertex. Each: its members, their vertex z, the widest clear
   radius, the index of its first and last member, and its sag across: the member whose annulus (hole to clear radius) holds the
   height, else the widest. The drawings take a face from this; the tracer meets each member on its own. */
export function lensStacks(ss) {
  const out = [];
  ss.forEach((s, i) => {
    let st = out[out.length - 1];
    if (!st || st.first !== s.stack) { st = { z: s.z, members: [], semi: 0, first: s.stack, last: i }; out.push(st); }
    st.members.push(s); st.last = i; st.semi = Math.max(st.semi, s.semi);
  });
  for (const st of out) {
    const wide = st.members.reduce((a, b) => (b.semi > a.semi ? b : a));
    // the member whose annulus (hole to clear radius) holds the height, as stackOrder picks between two that do; else the widest
    st.at = y => { const r = Math.abs(y); return st.members.filter(q => r >= (q.hole || 0) - 1e-9 && r <= q.semi + 1e-9).sort(stackOrder)[0] || wide; };
    st.sag = y => sagFn(st.at(y), y);
    // the heights the drawing samples: across the stack, with a point either side of each member's edge and hole
    st.edges = [...new Set(st.members.flatMap(q => [q.semi, q.hole || 0].filter(r => r > 0 && r < st.semi)))];
  }
  return out;
}
/* A polygon walked round from its first corner: each side's length (times the size) and the turn after it (degrees,
   to the left); the light's way in is through the first side, from -x */
function walkPoly(W, size) {
  let x = 0, y = 0, a = 90 * deg;                                // the first side up the left, its outside to -x
  const out = [];
  for (const [len, turn] of W) { out.push([x, y]); x += len * size * Math.cos(a); y += len * size * Math.sin(a); a += turn * deg; }
  return out.map(([px, py]) => [px, -py]);                      // turned over: counter-clockwise, as the other shapes, its faces in the order walked
}
// the outline about its middle (the mean of its corners), so it turns about where it is
function centred(P) {
  const cx = P.reduce((t, p) => t + p[0], 0) / P.length, cy = P.reduce((t, p) => t + p[1], 0) / P.length;
  return P.map(p => [p[0] - cx, p[1] - cy]);
}
/* A pentaprism: the face the light comes in by and the face it leaves by at 90°, the other corners 112.5°; between
   them two faces that each reflect it (silvered: at 22.5° the light would not be totally reflected) and a short top.
   Light in along +x leaves along +y, turned 90° whatever the prism's small tilt. Sides: in a, mirror 1.082a, top
   0.586a, mirror 1.082a, out a */
const PENTA = [[1, -67.5], [1.0824, -67.5], [0.5858, -67.5], [1.0824, -67.5], [1, -90]];
/* A Pellin–Broca prism: corners of 90°, 75°, 135° and 60°; light at one wavelength leaves turned 90° (reflected inside
   off its long face), and turning the prism picks the wavelength */
const PELLIN = [[1, -90], [0.7673, -105], [0.6822, -45], [0.6822, -120]];
/* which of a prism's faces are silvered: its own list (mirrored, face indices), or the pentaprism's two */
export const prismMirrored = el => Array.isArray(el.mirrored) ? el.mirrored : el.shape === 'penta' ? [1, 3] : [];
/* Outline of a glass block in the element's local frame, counter-clockwise */
export function polyVerts(el) {
  const a = el.size / 2;
  if (el.type === 'cube') return [[-a, -a], [a, -a], [a, a], [-a, a]];
  if (el.shape === 'window') { const t = el.thickness / 2;
    // (a wedge turns its back face, x = -t, about its middle; never so far that the faces meet)
    const d = el.wedge ? Math.max(-1.8 * t, Math.min(1.8 * t, a * Math.tan(el.wedge * Math.PI / 180))) : 0;
    return [[-t + d, -a], [t, -a], [t, a], [-t - d, a]];
  }
  if (el.shape === 'dove') {
    // a Dove prism: its long face (the base) below, its ends cut at 45°; light along it enters one
    // end, is turned back up by total reflection off the base and leaves the other, upside down
    const L = el.size * DOVE_RATIO / 2;
    return [[-L, -a], [L, -a], [L - el.size, a], [-L + el.size, a]];
  }
  if (el.shape === 'equilateral') {
    const hgt = el.size * Math.sqrt(3) / 2;
    return [[-hgt / 3, -a], [2 * hgt / 3, 0], [-hgt / 3, a]];     // apex points along +x
  }
  if (el.shape === 'penta' || el.shape === 'pellin') return centred(walkPoly(el.shape === 'penta' ? PENTA : PELLIN, el.size));
  if (el.shape === 'polygon') return centred(el.verts && el.verts.length >= 3 ? el.verts.map(p => [p[0], p[1]]) : [[-a, -a], [a, -a], [0, a]]);
  return [[-a, -a], [a, -a], [-a, a]];                              // right angle at (−a, −a)
}
export function polySurfaces(el) {
  const V = polyVerts(el), out = [], mir = el.type === 'prism' ? prismMirrored(el) : [];
  for (let i = 0; i < V.length; i++) {
    const [x1, y1] = V[i], [x2, y2] = V[(i + 1) % V.length];
    const len = Math.hypot(x2 - x1, y2 - y1);
    const nx = (y2 - y1) / len, ny = -(x2 - x1) / len;           // outward normal
    // face frame: local +x along the outward normal, so glass is "front" and air "back"
    out.push(makeSurf(el, 0, 0, 0, 0, [], len / 2, {
      kind: 'refract', coat: mir.includes(i) ? { mode: 'mirror', R: 100, metal: 'Ag' } : i === 3 && el.coatBack || el.coat, front: el.material, back: { glass: 'AIR' },
      lf: { x: (x1 + x2) / 2, y: (y1 + y2) / 2, a: Math.atan2(ny, nx) },
      ...(el.sampler && i === 1 ? { keep: true } : {}),
      ...(el.lenslets && i === 1 ? { tile: tileOf(el.lenslets, -1) } : {}),
    }));
  }
  if (el.type === 'cube') {
    // coated hypotenuse from (−a, −a) to (a, a)
    out.push(makeSurf(el, 0, 0, 0, 0, [], el.size / Math.SQRT2 * 0.99999, {
      kind: 'split',
      Rs: (el.mode === 'pbs' ? el.reflectS : el.reflect) / 100,
      Rp: (el.mode === 'pbs' ? el.reflectP : el.reflect) / 100,
      front: el.material, back: el.material,
      lf: { x: 0, y: 0, a: 135 * deg },
    }));
  }
  return out;
}

/* One flat face between two regions of an element: (x1, y1) to (x2, y2) in its local frame,
   (nx, ny) the normal from the front region into the back one */
export function faceSurf(el, x1, y1, x2, y2, nx, ny, front, back) {
  return makeSurf(el, 0, 0, 0, 0, [], Math.hypot(x2 - x1, y2 - y1) / 2, {
    kind: 'refract', coat: { mode: 'bare' }, front, back,
    lf: { x: (x1 + x2) / 2, y: (y1 + y2) / 2, a: Math.atan2(ny, nx) } });
}
