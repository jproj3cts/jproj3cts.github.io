import { LED_BACK, LED_FACE, isLedChip, ledHalf } from './led-chip.js';
import { stopBlades, stopSlitLike } from './mask.js';
import { elementSurfaces, meshEncode } from './stl.js';
import { boxTris, discTris, mirrorSolid, mirrorThick, partSolids } from './part-solids.js';
import { detBox, detHoused, diodeBarrel } from './det-housing.js';
import { laserHoused } from './laser-housing.js';
import { ccdBody } from '../parts/ccd.js';

/* A stock holder: the hardware that stands an optic at its height, made to the optic's own size instead of read from
   a file, in the shapes of the common 1/2 inch post hardware. A lens sits in a fixed lens mount (a plate with a bore,
   round above and flat below), a mirror in a kinematic mount (two square plates and their two adjusters), a waveplate
   or polariser in a rotation mount (a round body and the ring that turns in it), a block of glass (a cube, a prism, a
   crystal, a modulator) on a platform under a clamping arm, or on a tilt platform of two plates and
   their adjusters; a round body lying along the beam (a laser, a Faraday rotator, an isolator, a vapour cell) in a V-clamp, a laser's
   on two adjusters if wanted; a
   screen in a plate holder; a fibre port in a kinematic mount by a connector adapter; a corner cube or a film mirror
   in a mirror's mounts, a cylinder lens in a rotation mount with a square bore; a pinhole or a disc of slits in a lens mount,
   the slits in a rotation mount if wanted; a blade clamped by its back; an opaque disc on a thin stem; an LED on its heat sink; an iris, a detector, a chopper and a
   steering mirror, which carry their own thread or bracket, on a post alone. Each stands on a post in a post holder with its thumbscrew, on a slotted
   base. Each piece is an opaque body as an imported one is (parts/stl.js, with `stock` saying what it is a piece of):
   the light that meets it stops there, the bench draws it from above, the 3D view shows it. Nothing of it is in the
   tracer. Sizes in mm. */
const HOLD_LENS = new Set(['lens', 'filter', 'mask', 'gain']), HOLD_TURN = new Set(['waveplate', 'polariser']);
const HOLD_BLOCK = new Set(['cube', 'prism', 'crystal', 'grating', 'nlc', 'aom', 'eom']);
const HOLD_VEE = new Set(['faraday', 'isolator', 'cell', 'source']), HOLD_POST = new Set(['stop', 'block', 'detector', 'ccd', 'chopper', 'spectrometer']);
/* The sizes are measured from Thorlabs' own models of their Ø1/2" post range for Ø1" optics (the STEP files on their
   site, read 6 Dec 2026; the files themselves are not kept here): a TR post Ø12.7; a PH post holder Ø25.0, 25.4 to
   101.6 long, its TS25H thumbscrew's head Ø14.4 reaching 22.9 from the axis, 12.7 below the top; a BA1S base 58.42 by
   25.4 by 9.53; an LMR1 lens mount 30.48 wide, 10.16 thick, round above (R 15.24) with its foot 22.1 below the optic's
   middle; a KM100 kinematic mount's front plate 48.64 square and 8.38 thick, back plate 49.91 square and 10.16 thick,
   2.53 apart, adjusters' knobs Ø14.7 by 11.43 on Ø6.35 screws 18.9 out along the diagonal, the ball they pivot on
   Ø7.93; an RSP1 rotation mount Ø56.39 and 15.49 thick, its turning ring Ø49.5; a PM4 clamping arm 12.7 wide and 9.91
   deep on a Ø6 post, over a platform 48.64 square and 6.35 thick (a KM100B's). For an optic of another size they are
   scaled with it. A VC1 V-clamp's block is 19.05 along the beam, 30.48 wide and 17.27 high, its arm 10.16 wide on a
   Ø4.75 post; an FP01 plate holder's body 37.59 long, 22.86 wide and 20.83 high, its screw Ø4.8 with a Ø10.4 knob
   10.9 long; an SM1FC2 fibre adapter a Ø26.3 disc 2.54 thick. Not measured: the base's slot (27.9 long by Thorlabs' table; 6.6 wide by eye) and where the post
   holder sits on it, and how far a mirror's face stands from its plate. */
/* post holders' and posts' lengths, mm, as Thorlabs make them (thorlabs.com/half-inch-post-holders and
   thorlabs.com/optical-posts-half-inch-and-12-mm, read 6 Dec 2026). Metric: PH20/M to PH150/M ("L=20 mm", 30, 40, 50,
   75, 100, 150) and TR20/M to TR300/M ("L = 20 mm", 30, 40, 50, 75, 100, 150, 200, 250, 300), all "Ø12.7 mm".
   Imperial: PH1 to PH6 ("L = 1"", 1.5", 2", 3", 4", 6") and TR075 to TR12 ("L = 0.75"", 1", 1.5", 2", 3", 4", 6", 8",
   10", 12"). A bench uses one or the other (its hardware setting: opts.imperial). */
const HOLD_MM = [150, 100, 75, 50, 40, 30, 20], POST_MM = [20, 30, 40, 50, 75, 100, 150, 200, 250, 300];
const HOLD_IN = [152.4, 101.6, 76.2, 50.8, 38.1, 25.4], POST_IN = [19.05, 25.4, 38.1, 50.8, 76.2, 101.6, 152.4, 203.2, 254, 304.8];
export const holdLens = imperial => (imperial ? HOLD_IN : HOLD_MM), postLens = imperial => (imperial ? POST_IN : POST_MM);
const POST_R = 6.35, HOLD_R = 12.5, BASE = [25.4, 58.42, 9.53], SLOT = [27.9, 3.3], SCREW_R = 7.22, SCREW_OUT = 22.9, SCREW_DOWN = 12.7;
// where the screw that holds a base down goes through its slot: out from the post's axis across the optic's, and the base's top (above the table)
export const BASE_SLOT = { off: HOLD_R + 4 + SLOT[0] / 2, top: BASE[2] };
const BLACK = '#2b3338', STEEL = '#b9c0c6';

/* the stock holder that suits a part ('ring': a mount about a round optic; 'platform'), or null: none is offered */
export function holderKind(el) {
  if (!el || el.mmw) return null;                          // (RF parts stand on their own hardware)
  if (el.type === 'mirror') return el.steer ? 'post' : 'ring';
  if (HOLD_LENS.has(el.type) || HOLD_TURN.has(el.type) || el.type === 'fibre') return 'ring';
  if (HOLD_BLOCK.has(el.type)) return 'platform';
  if (el.type === 'source' && el.lamp) return 'post';
  if (HOLD_VEE.has(el.type)) return el.type === 'source' && (el.body === 'chip' || el.body === 'none' || laserHoused(el)) ? null : 'vee';   // (a chip or a bare emitter: held by the device round it; a laser in a housing stands on its own posts)
  // (a pinhole and the slits are discs, held as any Ø1" optic is; an iris has a post's thread of its own, a blade is clamped by its
  // back and an opaque disc stands on a thin stem)
  if (el.type === 'stop' && (el.pinhole || stopSlitLike(el))) return 'ring';
  if (HOLD_POST.has(el.type)) return 'post';
  return el.type === 'screen' ? 'plate' : null;
}
/* The stock holders a part can be given, the first the usual one: [style, what it is called in the part's panel].
   'fixed' holds the optic level; 'kin' (kinematic) lets it tip a few degrees on its adjusters; 'turn' (a rotation
   mount) lets it turn about its own axis. */
export const KIN_TIP = 4;
/* A kinematic mount for a round optic of radius r: the KM100's plates and adjusters up to 38 mm across (the Ø1" mount,
   scaled to the optic: ±4°), the KM200's above (the Ø2" mount: "Angular Range: ±3°. Resolution: 5 mrad (0.3°) per
   Revolution via Two 1/4"-80 Adjusters", the same Thorlabs page; on its model the plates are 74.93 and 76.45 square,
   11.43 and 10.16 thick and 3.49 apart, the adjusters 62.23 from the ball, 31.115 either side of the middle, their
   knobs 4.94 behind the back plate). Sizes in mm for the mount's own optic, s the scale to this one. */
const kinSpec = r => (r > 19 ? { hf: 37.465, hb: 38.225, tf: 11.43, tb: 10.16, g: 3.49, k: 31.115, off: 4.94, s: r / 25.4, lim: 3 }
  : { hf: 24.32, hb: 24.95, tf: 8.38, tb: 10.16, g: 2.53, k: 18.9, off: 5.9, s: r / 12.7, lim: KIN_TIP });
/* how far a kinematic holder's adjusters take its optic, degrees either way */
export function kinLimit(el) {
  if (holderKind(el) !== 'ring') return KIN_TIP;
  const d = el.type === 'lens' ? el.diameter : el.length;
  return kinSpec((isFinite(d) && d > 0 ? d : 25.4) / 2).lim;
}
/* a stop but an iris can stand on a plain post too ('post'), as every stop did before each had a mount of its own */
const plainPost = el => el.type === 'stop' && (el.pinhole || el.shape !== 'round');
/* the style a holder on the bench is of: a stop's from before, a 'fixed' one with no mount to it, is its plain post */
export function holderStyleOf(el, style, mounted) {
  const S = holderStyles(el).map(q => q[0]);
  return style === 'fixed' && !mounted && plainPost(el) ? 'post' : S.length && !S.includes(style) ? S[0] : style;
}
export function holderStyles(el) { const S = ownStyles(el); return S.length && plainPost(el) ? [...S, ['post', 'Post and base']] : S; }
function ownStyles(el) {
  const k = holderKind(el);
  if (!k) return [];
  // (a modulator is lined up to its Bragg angle or its crystal's axis: a tilt platform first)
  if (k === 'platform') return el.type === 'aom' || el.type === 'eom' ? [['kin', 'Tilt platform'], ['fixed', 'Clamping platform']] : [['fixed', 'Clamping platform'], ['kin', 'Tilt platform']];
  if (k === 'vee') return el.type === 'source' ? [['fixed', 'V-clamp'], ['kin', 'Kinematic V-mount']] : el.type === 'cell' ? [['fixed', 'V-clamp']] : [['turn', 'V-clamp']];        // (a rotator or isolator is turned in its V to the light's polarisation)
  if (k === 'post') return [['fixed', el.type === 'stop' && el.shape === 'knife' ? 'Blade clamp, post and base' : el.type === 'stop' && el.shape === 'disc' ? 'Stem, post and base' : isLedChip(el) ? 'Heat sink, post and base' : el.type === 'mirror' ? 'Bracket, post and base' : 'Post and base']];
  if (k === 'plate') return [['fixed', 'Plate holder']];
  if (el.type === 'stop' && stopSlitLike(el)) return [['fixed', 'Fixed mount'], ['turn', 'Rotation mount']];      // (slits are set to an angle: a rotation mount too)
  if (HOLD_TURN.has(el.type) || (el.type === 'lens' && el.cyl)) return [['turn', 'Rotation mount']];
  return el.type === 'mirror' || el.type === 'fibre' ? [['kin', 'Kinematic mount'], ['fixed', 'Fixed mount']] : [['fixed', 'Fixed mount'], ['kin', 'Kinematic mount']];
}
/* What its holder lets an optic do: a fixed mount holds it level and unrolled; a kinematic one lets it move as far as
   its two adjusters go (KIN_TIP degrees either way each): a kinematic mount's plate stands upright, so its adjusters
   tip the optic and turn it left and right (its tilt, taken from its angle on the bench: state/elements.js
   applyHolders); a tilt platform's and a kinematic V-mount's plate lies flat, so theirs tip it and roll it; a rotation
   mount lets it roll all the way round. The optic is brought within that. */
export const kinAxes = kind => (kind === 'ring' ? ['tilt', 'tip'] : ['tip', 'roll']);
export function holderHold(el, style) {
  const lim = style === 'kin' ? kinLimit(el) : 0, rlim = style === 'kin' && holderKind(el) !== 'ring' ? lim : 0;
  if (el.tip && Math.abs(el.tip) > lim) { if (lim) el.tip = Math.sign(el.tip) * lim; else delete el.tip; }
  if (style !== 'turn' && el.roll && Math.abs(el.roll) > rlim) { if (rlim) el.roll = Math.sign(el.roll) * rlim; else delete el.roll; }
}
/* How a kinematic holder moves. Its moving plate rests on three points of the plate that stays still: a ball at one
   corner, which it pivots on, and the tips of two adjuster screws, each along one side from the ball. A screw driven
   in pushes its side of the plate out, turning the plate about the line through the ball and the other screw's tip.
   So the plate, and the optic fixed in it, turn about the ball's middle, not about the optic's: the optic's middle
   swings a little as it is tipped or tilted, as on the real mount, and the beam walks with it.
   A pose is { tilt, tip, roll } in degrees: the optic turned left (about the upright), tipped up (about its level
   across axis) and rolled (right-handed about its own axis), in that order, as every part's angle, tip and roll are.
   kinTurn takes a vector of the holder's frame at rest (u the way the optic faces, v across, w up) to where the
   pose puts it; kinShift is how far the optic's middle moves for a ball at `pivot` from it; adjTravel is how far
   an adjuster whose tip rests on the plate at `q` from the ball (at rest) has been driven: the plate's contact
   plane passes through the ball's middle, and the screw's own line (along the beam, or upright with `up`) meets it
   there. The screws are the KM100's: "Angular Range: ±4°. Resolution: 8 mrad (0.5°) per Revolution via Two 1/4"-80
   Adjusters", which "utilize a 5/64" (2.0 mm) hex socket that is accessible with or without knobs removed" (Thorlabs,
   Kinematic Mirror Mounts with Two Adjusters, thorlabs.com/kinematic-mirror-mounts-with-two-adjusters, read 6 Dec
   2026). 80 turns an inch is ADJ_PITCH mm a turn, right-handed; the screws stand 37.8 mm from the ball on Thorlabs'
   model of the mount (the 18.9 either side of the middle above), so a turn tips the plate 0.3175/37.8 = 8.4 mrad,
   their 8. A mount scaled to a larger optic has the same thread on a longer arm. A rotation mount's ring is the
   RSP1's: "360° Continuous Rotation ... Full 360° Engraved Scale Marked in 2° Increments", "labeled every 20°"
   (thorlabs.com/manual-continuous-rotation-mounts, read the same day). */
export const ADJ_PITCH = 25.4 / 80, HEX_AF = 25.4 * 5 / 64;
export function kinTurn(pose, [u, v, w]) {
  const d = Math.PI / 180, a = (pose.tilt || 0) * d, t = (pose.tip || 0) * d, r = (pose.roll || 0) * d;
  const v1 = v * Math.cos(r) - w * Math.sin(r), w1 = v * Math.sin(r) + w * Math.cos(r);
  const u2 = u * Math.cos(t) - w1 * Math.sin(t), w2 = u * Math.sin(t) + w1 * Math.cos(t);
  return [u2 * Math.cos(a) - v1 * Math.sin(a), u2 * Math.sin(a) + v1 * Math.cos(a), w2];
}
export function kinShift(pivot, pose) { const R = kinTurn(pose, pivot); return [pivot[0] - R[0], pivot[1] - R[1], pivot[2] - R[2]]; }
export function adjTravel(q, up, pose) {
  const a = up ? [0, 0, 1] : [1, 0, 0], n = kinTurn(pose, a), k = up ? 2 : 0;
  return -(n[0] * q[0] + n[1] * q[1] + n[2] * q[2]) / n[k];
}
/* the turn of its knob, degrees, right-handed about the way the screw drives */
export const adjTurn = mm => 360 * mm / ADJ_PITCH;
/* the housing an acousto- or electro-optic modulator's crystal is drawn in, and a camera's body behind its chip:
   [x0, x1, y0, y1, z0, z1] in the part's frame, mm; null for any other part */
export function partHousing(el) {
  const L = (el.length || 10) / 2;
  if (el.type === 'aom') return [-11, 11, -(L + 14), L + 7, -Math.max(0.6 * L + 4, 9), Math.max(0.6 * L + 4, 9)];
  if (el.type === 'eom') { const h = Math.max(L * 0.5 + 4, 13), w = Math.max(L + 5, 14); return [-20, 20, -w, w, -h, h]; }
  if (el.type === 'ccd') return ccdBody(el);
  return null;
}
/* the optic's own body (the one the 3D view shows), as lists of triangles in its frame: x the way it faces, y across
   the bench, z up from its middle */
const lampOut = el => { if (isLedChip(el)) return ledHalf(el); const r = el.lampFlat ? 2 : Math.max(0.05, el.lampD / 2), up = el.lampShape === 'cylinder' && !el.lampFlat ? Math.hypot(r, Math.max(0.05, el.lampL) / 2) : r; return el.lampCone > 0 ? up + 1.5 : up; };
function hOpticTris(el) {
  if (el.type === 'mirror') {
    const [s] = elementSurfaces(el); if (!s) return null;
    // (a corner cube: the block its three mirrors are cut into, as the 3D view has it)
    if (s.retro) { const t = s.retro + Math.max(2, 0.15 * (el.length || 10) / 2); return [discTris(t, s.semi, -t / 2)]; }
    return [mirrorSolid(el, s).T];
  }
  // a cylinder lens: a square of glass, as thick as its faces stand apart
  if (el.type === 'lens' && el.cyl) { const ss = elementSurfaces(el); if (!ss.length) return null; const a = Math.max(...ss.map(q => q.semi)), xs = ss.map(q => q.z || 0), m = (Math.min(...xs) + Math.max(...xs)) / 2, t = Math.max(2, Math.max(...xs) - Math.min(...xs)); return [boxTris(m - t / 2, m + t / 2, -a, a, -a, a)]; }
  // a chopper: its wheel across the beam, its middle to one side, and the motor behind it (as the 3D view has it)
  if (el.type === 'chopper') { const L = (el.length || 10) / 2, yc = -(L + 5); return [hShift(discTris(1.5, 2 * L + 5, 0), 0, yc, 0), hShift(discTris(10, 6, -4.5), 0, yc, 0)]; }
  // a lamp: what gives the light, as big as it is (in its can, the can)
  if (isLedChip(el)) { const r = ledHalf(el); return [boxTris(LED_BACK, LED_FACE, -r, r, -r, r)]; }
  if (el.type === 'source' && el.lamp) { const r = lampOut(el); return [boxTris(-r, r, -r, r, -r, r)]; }
  // a modulator's crystal is in a housing, and a camera's chip in the front of its body: what the holder holds
  const box = partHousing(el); if (box) return [boxTris(...box)];
  const P = partSolids(el);
  return P ? P.map(p => p.T) : null;
}
const hJoin = list => { const T = new Float32Array(list.reduce((n, t) => n + t.length, 0)); let o = 0; for (const t of list) { T.set(t, o); o += t.length; } return T; };
const hShift = (T, dx, dy, dz) => { for (let i = 0; i < T.length; i += 3) { T[i] += dx; T[i + 1] += dy; T[i + 2] += dz; } return T; };
/* turned to stand up: what ran along x runs up z (x, y, z -> y, z, x) */
const hUpright = T => { for (let i = 0; i < T.length; i += 3) { const a = T[i]; T[i] = T[i + 1]; T[i + 1] = T[i + 2]; T[i + 2] = a; } return T; };
/* turned about z by a (radians) */
const hTurned = (T, a) => { const c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < T.length; i += 3) { const x = T[i], y = T[i + 1]; T[i] = x * c - y * s; T[i + 1] = x * s + y * c; } return T; };
/* A plate from x = a to b whose outline, and whose hole if it has one, are given by their radius at each angle about
   the x axis (outer(θ), inner(θ); θ from +y towards +z): a ring, a square plate with a bore, a slotted bar. */
function hPlateTris(a, b, outer, inner, n = 96, brk = true) {
  // round its angles evenly, and at each corner of the outline or the hole exactly (`corners` on the function), so a
  // square's corners are square
  const A = []; for (let j = 0; j < n; j++) A.push(2 * Math.PI * j / n);
  for (const f of [outer, inner]) for (const c of (f && f.corners) || []) A.push(((c % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
  A.sort((p, q) => p - q);
  const U = A.filter((t, k) => !k || t - A[k - 1] > 1e-9), m = U.length;
  // its edges broken, as a machined part's are: a small chamfer (e) round each face's outline and hole, where the
  // plate is thick enough and its wall wide enough to take one (not a post, brk false: its mesh is scaled to its
  // length, so its vertices must be fractions of it)
  const wall = U.reduce((w, t) => Math.min(w, outer(t) - (inner ? inner(t) : 0)), Infinity), e = brk && b - a > 2.4 && wall > 2.4 ? H_EDGE : 0;
  const T = [], P = (x, j, f, d = 0) => { const t = U[j % m], r = f ? f(t) + d : 0; return [x, r * Math.cos(t), r * Math.sin(t)]; };
  const quad = (p, q, r, s) => T.push(...p, ...q, ...r, ...p, ...r, ...s);
  for (let j = 0; j < m; j++) {
    quad(P(b, j, inner, e), P(b, j, outer, -e), P(b, j + 1, outer, -e), P(b, j + 1, inner, e));
    quad(P(a, j, inner, e), P(a, j + 1, inner, e), P(a, j + 1, outer, -e), P(a, j, outer, -e));
    quad(P(a + e, j, outer), P(a + e, j + 1, outer), P(b - e, j + 1, outer), P(b - e, j, outer));
    if (inner) quad(P(a + e, j, inner), P(b - e, j, inner), P(b - e, j + 1, inner), P(a + e, j + 1, inner));
    if (e) {
      quad(P(a, j, outer, -e), P(a, j + 1, outer, -e), P(a + e, j + 1, outer), P(a + e, j, outer));
      quad(P(b - e, j, outer), P(b - e, j + 1, outer), P(b, j + 1, outer, -e), P(b, j, outer, -e));
      if (inner) {
        quad(P(a, j, inner, e), P(a + e, j, inner), P(a + e, j + 1, inner), P(a, j + 1, inner, e));
        quad(P(b - e, j, inner), P(b, j, inner, e), P(b, j + 1, inner, e), P(b - e, j + 1, inner));
      }
    }
  }
  return Float32Array.from(T);
}
/* How much a machined holder's edges are broken (mm): a plate's face edges chamfered, a block's edges and corners
   rounded (hBox), an outline's corners rounded (hRect's rr) */
const H_EDGE = 0.4, H_ROUND = 0.8;
/* a block from x0..x1, y0..y1, z0..z1 with its edges and corners rounded to radius rr (less on a thin block): the
   Minkowski sum of a smaller block with a ball, a cube's six faces each a grid bent round over the edges */
export function hBox(x0, x1, y0, y1, z0, z1, rr = H_ROUND) {
  const h = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  rr = Math.min(rr, 0.3 * Math.min(...h));
  if (!(rr > 0.05)) return boxTris(x0, x1, y0, y1, z0, z1);
  const N = 6, k = h.map(v => v - rr), T = [], uk = j => Math.tan(-Math.PI / 4 + j * Math.PI / 2 / N);
  const pt = (ax, sg, u, v) => {
    const d = [0, 0, 0]; d[ax] = sg; d[(ax + 1) % 3] = u; d[(ax + 2) % 3] = v;
    const L = Math.hypot(d[0], d[1], d[2]);
    return d.map((q, i) => c[i] + q / L * rr + Math.sign(Math.abs(q) < 1e-12 ? 0 : q) * k[i]);
  };
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const p = pt(ax, sg, uk(i), uk(j)), q = pt(ax, sg, uk(i + 1), uk(j)), r = pt(ax, sg, uk(i + 1), uk(j + 1)), s = pt(ax, sg, uk(i), uk(j + 1));
    if (sg > 0) T.push(...p, ...q, ...r, ...p, ...r, ...s); else T.push(...p, ...r, ...q, ...p, ...s, ...r);
  }
  return Float32Array.from(T);
}
const hRound = r => () => r;
/* a rectangle about the axis, reaching y0..y1 and z0..z1 (the axis inside it) */
const hRect = (y0, y1, z0, z1, rr = 0) => {
  const sq = t => { const c = Math.cos(t), s = Math.sin(t); return Math.min(c > 1e-9 ? y1 / c : c < -1e-9 ? y0 / c : Infinity, s > 1e-9 ? z1 / s : s < -1e-9 ? z0 / s : Infinity); };
  rr = Math.min(rr, 0.45 * Math.min(y1 - y0, z1 - z0));
  if (!(rr > 0)) return Object.assign(sq, { corners: [[y1, z1], [y0, z1], [y0, z0], [y1, z0]].map(([y, z]) => Math.atan2(z, y)) });
  // (its corners rounded, radius rr: along each direction, out to where the rounded outline is, found by halving)
  const cy = [y0 + rr, y1 - rr], cz = [z0 + rr, z1 - rr];
  const inside = (y, z) => { const dy = Math.max(cy[0] - y, 0, y - cy[1]), dz = Math.max(cz[0] - z, 0, z - cz[1]); return dy * dy + dz * dz <= rr * rr; };
  const f = t => { const c = Math.cos(t), s = Math.sin(t); let lo = 0, hi = sq(t); for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (inside(m * c, m * s)) lo = m; else hi = m; } return lo; };
  const corners = [];
  for (const [y, z, a0] of [[cy[1], cz[1], 0], [cy[0], cz[1], Math.PI / 2], [cy[0], cz[0], Math.PI], [cy[1], cz[0], 3 * Math.PI / 2]])
    for (let i = 0; i <= 6; i++) { const a = a0 + i * Math.PI / 12; corners.push(Math.atan2(z + rr * Math.sin(a), y + rr * Math.cos(a))); }
  return Object.assign(f, { corners });
};
/* an outline by its corners [y, z] in order, seen whole from the axis: how far out it is each way */
const hPoly = pts => Object.assign(t => { const c = Math.cos(t), s = Math.sin(t); let far = 0;
  pts.forEach(([y0, z0], i) => { const [y1, z1] = pts[(i + 1) % pts.length], ey = y1 - y0, ez = z1 - z0, D = c * ez - s * ey; if (Math.abs(D) < 1e-12) return; const u = (y0 * ez - z0 * ey) / D, w = (y0 * s - z0 * c) / D; if (u > 0 && w >= -1e-9 && w <= 1 + 1e-9) far = Math.max(far, u); });
  return far; }, { corners: pts.map(([y, z]) => Math.atan2(z, y)) });
/* an L: its elbow's middle on the axis, arms w either side of it reaching l across (+y) and up (+z), o out past the elbow, its corners cut by c, its inner corner filled by f */
const hEll = (w, o, l, c, f) => hPoly([[o, -o + c], [o, l - c], [o - c, l], [-w + c, l], [-w, l - c], [-w, w + f], [-w - f, w], [-l + c, w], [-l, w - c], [-l, -o + c], [-l + c, -o], [o - c, -o]].map(([y, z]) => [-y, z]));
/* eight-sided, h from the middle to each flat */
const hOct = h => hPoly(Array.from({ length: 8 }, (_, i) => [0, 1].map(j => h / Math.cos(Math.PI / 8) * (j ? Math.sin : Math.cos)((i + 0.5) * Math.PI / 4))));
/* a fixed lens mount's outline: round above, its sides running straight in to a foot f either side, D below the middle */
const hFoot = (R, D) => {
  const f = Math.max(R / 2, Math.min(R, 7.2)), d = Math.hypot(f, D), bt = Math.atan2(f, D), ta = d > R ? Math.acos(R / d) : 0;   // (both from straight down: the foot's corner, and how much further round the side touches the round)
  const corners = [-(bt + ta), -bt, bt, bt + ta].map(a => a - Math.PI / 2);
  return Object.assign(t => { const a = Math.abs(Math.atan2(Math.cos(t), -Math.sin(t))); return a >= bt + ta ? R : a > bt ? R / Math.cos(bt + ta - a) : D / Math.cos(a); }, { corners });
};
/* a slot l long along y, w half across, its ends round */
const hSlot = (l, w) => t => { const c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t)), h = l / 2 - w; if (s * h <= c * w && c > 0) { const q = h * c; return q + Math.sqrt(Math.max(0, q * q - (h * h - w * w))); } return w / s; };
/* a knurled knob standing up (z0 to z1) at x, y: an adjuster's */
/* a number in raised strokes (seven to a figure, each upright stroke h long) on a face at x, its foot z above the
   axis and its middle over it, read from +x */
const SEG7 = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd' };
function hNumber(text, x, z, h) {
  const w = 0.7 * h, t = 0.22 * h, gap = 0.45 * h, W = text.length * w + (text.length - 1) * gap, out = [];
  const seg = { a: [0, w, 2 * h - t, 2 * h], g: [0, w, h - t / 2, h + t / 2], d: [0, w, 0, t], f: [0, t, h, 2 * h], b: [w - t, w, h, 2 * h], e: [0, t, 0, h], c: [w - t, w, 0, h] };
  [...text].forEach((ch, i) => { const y0 = -W / 2 + i * (w + gap); for (const k of SEG7[ch] || '') { const [a, b, c, d] = seg[k]; out.push(boxTris(x, x + 0.25, y0 + a, y0 + b, z + c, z + d)); } });
  return out;
}
/* turned about x (the way a ring mount's ring turns), right-handed */
const hRolled = (T, a) => { const c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < T.length; i += 3) { const y = T[i + 1], z = T[i + 2]; T[i + 1] = y * c - z * s; T[i + 2] = y * s + z * c; } return T; };
/* an adjuster's knob along x from a (its end) to b: knurled, the socket for a hex key in its end (what shows it turn) */
const hHex = af => Object.assign(t => { const w = Math.PI / 3, d = ((t % w) + w) % w - w / 2; return af / 2 / Math.cos(d); }, { corners: [0, 1, 2, 3, 4, 5].map(i => i * Math.PI / 3 + Math.PI / 6) });
const hKnobBody = (a, b, r, q) => { const knurl = t => r * (1 + 0.04 * Math.cos(20 * t)), d = Math.min(3 * q, (b - a) / 3); return [hPlateTris(a, a + d, knurl, hHex(HEX_AF * q), 80), hPlateTris(a + d, b, knurl, null, 80)]; };
/* the front of a rotation mount's body, from x = a to b: the part of the ring between radii r1 and R that is above
   (k 1) or below (k -1) the dial, cut off straight at c either side */
function hRimTris(a, b, R, r1, c, k) {
  const T = [], n = 48, A = t0 => Math.acos(Math.min(1, c / t0)), ao = A(R), ai = A(r1), e = Math.min(H_EDGE, (R - r1) / 4), P = (x, q, i, d) => { const a0 = i ? ai : ao, t = a0 + (Math.PI - 2 * a0) * q / n, rr = (i ? r1 : R) + (d || 0); return [x, rr * Math.cos(t), k * rr * Math.sin(t)]; };
  const quad = (p, q, r, s) => { if (k > 0) T.push(...p, ...q, ...r, ...p, ...r, ...s); else T.push(...p, ...r, ...q, ...p, ...s, ...r); };
  for (let j = 0; j < n; j++) {
    quad(P(b, j, 1), P(b, j, 0, -e), P(b, j + 1, 0, -e), P(b, j + 1, 1)); quad(P(a, j, 1), P(a, j + 1, 1), P(a, j + 1, 0), P(a, j, 0));
    quad(P(a, j, 0), P(a, j + 1, 0), P(b - e, j + 1, 0), P(b - e, j, 0)); quad(P(b - e, j, 0), P(b - e, j + 1, 0), P(b, j + 1, 0, -e), P(b, j, 0, -e));
    quad(P(a, j, 1), P(b, j, 1), P(b, j + 1, 1), P(a, j + 1, 1));
  }
  quad(P(a, 0, 1), P(a, 0, 0), P(b, 0, 0, -e), P(b, 0, 1)); quad(P(a, n, 0), P(a, n, 1), P(b, n, 1), P(b, n, 0, -e));
  return Float32Array.from(T);
}
/* a clamping arm (the PM4's): an arm from a stud at (qx, qy) over (cx, cy) at height zt, wide and round at its ends
   and narrower between, the screws that grip the stud and press the pad showing in it, and the pad under its end */
const hArmTris = (qx, qy, cx, cy, zt, q) => {
  const len = Math.hypot(qx - cx, qy - cy), a = Math.atan2(cy - qy, cx - qx), aw = 6.35 * q, ah = 9.91 * q, z = zt + 3, h = len / 2, N = 12, up = [];
  // (its outline seen from its middle, y along it: one side's waist, then round the end)
  for (let i = -N; i <= N; i++) { const u = i / N; up.push([-u * h, aw * (0.74 + 0.26 * u * u)]); }
  const end = k => Array.from({ length: 11 }, (_, i) => { const b0 = Math.PI / 2 + (i + 1) * Math.PI / 12; return [k * (-h + aw * Math.cos(b0)), k * aw * Math.sin(b0)]; });
  const line = hPoly([...up, ...end(1), ...up.map(([y, w]) => [-y, -w]), ...end(-1)]);
  const at = (T, d) => hShift(hTurned(hShift(T, d, 0, 0), a), qx, qy, 0);
  return [at(hUpright(hPlateTris(z, z + ah, line)), h), at(hUpright(hPlateTris(z + ah, z + ah + 0.5 * q, hRound(2.9 * q), hHex(2.6 * q), 32)), len), hStandTris(cx, cy, 2.1 * q, zt, zt + 3, 32)];
};
/* its stud: ground steel from z0 up through the arm, its top edge broken */
const hStudTris = (qx, qy, z0, zt, q) => { const r = 3 * q, z = zt + 3 + 9.91 * q + 5 * q, e = 0.5 * q; return hLatheTris(qx, qy, [[0, z0], [r, z0], [r, z - e], [r - e, z], [1.3 * q, z], [1.3 * q, z - 3 * q], [0, z - 3 * q]], 48); };
/* a round bar standing up (from z0 to z1), radius r, at x, y */
const hStandTris = (x, y, r, z0, z1, n = 64) => hShift(hUpright(hPlateTris(z0, z1, hRound(r), null, n, false)), x, y, 0);
/* a turned piece standing up at x, y: its outline from the axis at the foot round to the axis at the top, [r, z] in
   order, turned about the vertical (n sides) */
function hLatheTris(x, y, prof, n = 64) {
  const T = [], c = i => Math.cos(2 * Math.PI * i / n), s = i => Math.sin(2 * Math.PI * i / n);
  for (let k = 0; k + 1 < prof.length; k++) {
    const [r0, z0] = prof[k], [r1, z1] = prof[k + 1];
    for (let i = 0; i < n; i++) {
      const a = [x + r0 * c(i), y + r0 * s(i), z0], b = [x + r0 * c(i + 1), y + r0 * s(i + 1), z0], d = [x + r1 * c(i), y + r1 * s(i), z1], e = [x + r1 * c(i + 1), y + r1 * s(i + 1), z1];
      T.push(...a, ...b, ...e, ...a, ...e, ...d);
    }
  }
  return Float32Array.from(T);
}
/* a post holder's barrel, z0 to z1: its top edge chamfered wide at 45° down to the post's bore, as Thorlabs' are */
const HOLD_CHAMFER = 3.2;
const hHolderTris = (x, y, z0, z1) => { const c = Math.min(HOLD_CHAMFER, (z1 - z0) / 3); return hLatheTris(x, y, [[0, z0], [HOLD_R, z0], [HOLD_R, z1 - c], [HOLD_R - c, z1], [POST_R, z1], [0, z1]]); };

/* how far a platform's top stands under the light's axis at the least, mm */
const PAD_CLEAR = 5;
/* The pieces of the stock holder for an optic standing zc above the breadboard: each { piece, name, colour, T } with
   T its triangles in the optic's frame. null when the part takes none, or sits too low for one. */
export function holderPieces(el, zc, style, opts) {
  let kind = holderKind(el); const tris = kind && hOpticTris(el);
  if (kind && !holderStyles(el).some(q => q[0] === style)) style = holderStyles(el)[0][0];
  if (style === 'post') kind = 'post';
  if (!tris) return null;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity, r = 0;
  for (const T of tris) for (let i = 0; i < T.length; i += 3) {
    if (T[i] < x0) x0 = T[i]; if (T[i] > x1) x1 = T[i]; if (T[i + 1] < y0) y0 = T[i + 1]; if (T[i + 1] > y1) y1 = T[i + 1]; if (T[i + 2] < z0) z0 = T[i + 2]; if (T[i + 2] > z1) z1 = T[i + 2];
    r = Math.max(r, Math.hypot(T[i + 1], T[i + 2]));
  }
  if (!(r > 0) || !isFinite(x0)) return null;
  const out = [];
  let px, py = 0, under;                                  // where the post stands, and the height its top reaches (from the optic's middle)
  if (kind === 'ring') {
    // the optic's rim: where its edge begins and ends along x
    let e0 = Infinity, e1 = -Infinity;
    for (const T of tris) for (let i = 0; i < T.length; i += 3) if (Math.hypot(T[i + 1], T[i + 2]) >= 0.97 * r) { if (T[i] < e0) e0 = T[i]; if (T[i] > e1) e1 = T[i]; }
    const mir = el.type === 'mirror';
    // (an off-axis mirror's light leaves over the low side of its face, across the mount: the mirror stands out of its mount as far as that side)
    if (mir && el.offset) e1 = Math.max(x0 + mirrorThick(el.length), e0);
    const m = (e0 + e1) / 2;
    // a fibre port goes in a Ø1" mount by a connector adapter, a disc across the mount's bore with the port through it
    const port = el.type === 'fibre', rf = r;
    if (port) r = Math.max(r + 3, 12.7);
    const q = r / 12.7;                                   // (the mounts are Ø1" ones, scaled to the optic)
    // (a cylinder lens is a square of glass: the bore it sits in is square)
    // (a few hundredths clear of the glass, as it is on the real one, so the two are never drawn in one place)
    const rb = r + (port ? 0 : 0.04), bore = el.type === 'lens' && el.cyl ? hRect(y0 - 0.04, y1 + 0.04, z0 - 0.04, z1 + 0.04) : hRound(rb), adapter = (a, b) => port ? [hPlateTris(Math.max(a, (a + b) / 2 - 1.27), Math.min(b, (a + b) / 2 + 1.27), hRound(r + 0.45 * q), hRound(rf))] : [];
    if (style === 'kin') {
      // two square plates: the front one holds the optic (a mirror's face 1 mm proud of it) and tips with it; the back
      // one, bored for the light that goes through, carries the post and the two adjusters, at opposite corners, the
      // ball the front plate pivots on at a third
      // (the KM100's sizes for an optic up to 38 mm across, scaled to it; above that the KM200's, the Ø2" mount's)
      const K = kinSpec(r), u = K.s, hf = K.hf * u, hb = K.hb * u, f1 = mir ? e1 - 1 : Math.max(e1 + 1, m + K.tf * u / 2), f0 = Math.min(f1 - K.tf * u, (mir ? x0 : e0) - 1), b1 = f0 - K.g * u, b0 = b1 - K.tb * u, k = K.k * u, c = 2.2 * u;
      // (the adjusters: a screw through the back plate and its knob, black and knurled; a piece of their own, as each turns)
      const kr = 7.35 * u, k0 = b0 - K.off * u, k1 = k0 - 11.43 * u;
      const adj = (y, z) => hJoin([hShift(hJoin(hKnobBody(k1, k0, kr, u)), 0, y, z), hShift(hPlateTris(k0, f0, hRound(3.17 * u), null, 32), 0, y, z)]);
      out.push({ piece: 'front', name: 'front plate', colour: BLACK, ride: true, T: hJoin([hPlateTris(f0, f1, hOct(1.32 * r), hRound(rb)), hShift(hPlateTris(f0, f1 - 0.6 * u, hEll(0.27 * k, hf - k, k + hf, c, c)), 0, -k, -k), ...adapter(f0, f1)]) });
      out.push({ piece: 'mount', name: 'mount', colour: BLACK, T: hJoin([hShift(hPlateTris(b0, b1, hEll(0.36 * k, hb - k, k + hb, c, 0.4 * k)), 0, -k, -k), hShift(hPlateTris(b1, f0, hRound(3.96 * u), null, 32), 0, -k, -k)]) });
      // the ball at (k, k), its middle in the plane of the front plate's back; the adjuster beside it turns the plate
      // about the upright line through the ball (tilt), the one under it about the level line (tip)
      out.pivot = [f0, -k, -k];
      out.push({ piece: 'knobs', name: 'tilt adjuster', colour: BLACK, T: adj(k, -k), adj: [0, 2 * k, 0] });
      out.push({ piece: 'knob2', name: 'tip adjuster', colour: BLACK, T: adj(-k, k), adj: [0, 0, 2 * k] });
      px = (b0 + b1) / 2; under = -hb;
    } else if (style === 'turn') {
      // a round body, and in it the ring that turns
      // (a cylinder lens's square goes by its side, not its corners)
      const qr = el.type === 'lens' && el.cyl ? Math.max(q / Math.SQRT2, (r + 9) / 24.74) : q, R1 = Math.max(r + 2, 24.74 * qr), R = R1 * 28.19 / 24.74, t = Math.max(15.49 * qr, e1 - e0 + 4);
      // (the ring carries the scale, as the RSP1's does: a mark each 2 degrees round its face, longer each 10 and longest
      // each 20, where the real one's numbers are; the body the line they are read against, at its top)
      const xf = m + t / 2 - 0.6, marks = [];
      // (the body is cut away either side of the dial for the front of it, `face` deep, so its knurled edge can be turned by hand; the dial is sunk about its bore)
      const face = 0.5 * t, grip = a => R1 * (0.994 + 0.006 * Math.cos(120 * a)), s0 = Math.min(2.2 * qr, xf - e1 - 0.4, face - 1), sunk = s0 > 0.5 && r + 2.6 * qr < R1 - 7.5 * qr ? s0 : 0;
      for (let i = 0; i < 180; i++) { const L = (i % 10 ? i % 5 ? 1 : 1.7 : 2.6) * qr; marks.push(hRolled(boxTris(xf, xf + 0.25, -0.1 * qr, 0.1 * qr, R1 - 0.5 * qr - L, R1 - 0.5 * qr), i * Math.PI / 90)); }
      out.push({ piece: 'mount', name: 'mount', colour: BLACK, T: hJoin([hPlateTris(m - t / 2, m + t / 2 - face, hRound(R), hRound(R1)), ...[1, -1].map(k => hRimTris(m + t / 2 - face, m + t / 2, R, R1, 0.985 * R1, k)), boxTris(m + t / 2, m + t / 2 + 0.25, -0.25 * qr, 0.25 * qr, R1 + 0.4 * qr, R1 + 2.6 * qr)]) });
      // (its numbers each 20 degrees, in strokes raised as the marks are, read from in front; and the body's locking
      // screw, 8-32, in from its top: flush here, where the real one is sunk 1.6 mm in its hole)
      for (let i = 0; i < 18; i++) marks.push(...hNumber(String(i * 20), xf, R1 - 4.6 * qr, 0.62 * qr).map(T => hRolled(T, -i * Math.PI / 9)));
      out.push({ piece: 'ring', name: 'ring', colour: BLACK, turn: true, T: hJoin([hPlateTris(m - t / 2 + 0.3, m + t / 2 - face, hRound(R1), bore), ...(sunk ? [hPlateTris(m + t / 2 - face, xf - sunk, grip, bore, 240), hPlateTris(xf - sunk, xf, grip, hRound(r + 2.6 * qr), 240)] : [hPlateTris(m + t / 2 - face, xf, grip, bore, 240)]), ...marks]) });
      out.push({ piece: 'lock', name: 'locking screw', colour: STEEL, T: hShift(hUpright(hPlateTris(R - 9 * qr, R, hRound(2.085 * qr), hHex(HEX_AF * qr), 32)), m, 0, 0) });
      px = m; under = -R;
    } else {
      // a plate with a bore, round above and straight down to its foot below; a mirror's face 1 mm proud of it
      const R = Math.max(r + 2, 15.24 * q), t = Math.max(10.16 * q, e1 - e0 + 3), a = mir ? Math.min(e1 - 1 - 10.16 * q, x0 - 1) : m - t / 2, b = mir ? e1 - 1 : m + t / 2;
      // (the ring that holds a lens in, screwed into the wider bore in front of it and no smaller inside than the lens: two notches for its spanner)
      const lip = Math.min(1.3, 0.45 * (R - r)), ringed = !mir && !port && b - e1 > 1.6 && lip > 0.4, w = 0.9 / r;
      const notched = Object.assign(t => (Math.abs(Math.sin(t)) < w ? r + 0.75 * lip : rb), { corners: [0, Math.PI].flatMap(c => [c - w, c - w + 1e-4, c + w - 1e-4, c + w]) });
      out.push({ piece: 'mount', name: 'mount', colour: BLACK, T: hJoin(ringed ? [hPlateTris(a, b, hFoot(R, 22.1 * q), hRound(r + lip)), hPlateTris(a + 0.4, e1 + 0.2, hRound(r + lip + 0.1), hRound(rb), 96, false), hPlateTris(e1 + 0.3, Math.min(e1 + 1.9, b - 0.3), hRound(r + lip - 0.05), notched, 64, false)]
        : [hPlateTris(a, b, hFoot(R, 22.1 * q), hRound(rb)), ...adapter(a, b)]) });
      px = (a + b) / 2; under = -22.1 * q;
    }
  } else if (kind === 'platform') {
    // a platform under it, a post at one corner (clear of its faces' middles, where the light goes) and an arm from
    // the post over its top, with the pad that presses on it
    const q = Math.max(0.7, Math.min(1.1, Math.max(x1 - x0, y1 - y0) / 25.4)), t = (style === 'kin' ? 12.7 : 6.35) * q, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hp = Math.max(24.32 * q, (x1 - x0) / 2 + 3, (y1 - y0) / 2 + 3);
    // (a thin part, a crystal a millimetre high say, stands on a pad of its own size, as in an oven: laid on the platform itself
    // the light would skim the platform past the part's ends, half a millimetre over it)
    const zp = Math.min(z0, -PAD_CLEAR);
    const top = hJoin([hBox(cx - hp, cx + hp, cy - hp, cy + hp, zp - t, zp), ...(zp < z0 ? [hBox(x0, x1, y0, y1, zp, z0)] : []), ...hArmTris(x1 + 3 * q + 1, y1 + 3 * q + 1, cx, cy, z1, q)]);
    const stud = { piece: 'stud', name: 'clamp post', colour: STEEL, ...(style === 'kin' ? { ride: true } : {}), T: hStudTris(x1 + 3 * q + 1, y1 + 3 * q + 1, zp - 1, z1, q) };
    px = cx; py = cy; under = zp - t;
    if (style === 'kin') {
      // a tilt platform (the KM100B: its platform bolted to the plate that tips, each 6.35 thick): the plate the part is
      // clamped to tips with it on two adjusters, over a plate that stays level
      // (a kinematic mount's two plates, lying flat), the ball it pivots on at a third corner
      const g = 2.53 * q, tb = 10.16 * q, zb = zp - t - g, k = 18.9 * q * hp / (24.32 * q);
      out.push({ piece: 'front', name: 'top plate', colour: BLACK, ride: true, T: top });
      out.push({ piece: 'mount', name: 'platform', colour: BLACK, T: hJoin([hBox(cx - hp, cx + hp, cy - hp, cy + hp, zb - tb, zb), hStandTris(cx + k, cy + k, 3.96 * q, zb, zp - t, 32)]) });
      // the ball at (k, k), its middle in the plane of the top plate's underside; the adjuster behind it along the beam
      // turns the plate about the level line across (tip), the one beside it about the line along the beam (roll)
      const adjP = (a, b) => hJoin([hStandTris(cx + a, cy + b, 3.17 * q, zb - tb - 5.9 * q, zp - t, 32), hShift(hUpright(hJoin(hKnobBody(zb - tb - 5.9 * q - 11.43 * q, zb - tb - 5.9 * q, 7.35 * q, q))), cx + a, cy + b, 0)]);
      out.pivot = [cx + k, cy + k, zp - t];
      out.push({ piece: 'knobs', name: 'tip adjuster', colour: BLACK, T: adjP(-k, k), adj: [-2 * k, 0, 0], up: true });
      out.push({ piece: 'knob2', name: 'roll adjuster', colour: BLACK, T: adjP(k, -k), adj: [0, -2 * k, 0], up: true });
      under = zb - tb;
    } else out.push({ piece: 'mount', name: 'platform', colour: BLACK, T: top });
    out.push(stud);
  } else if (kind === 'vee') {
    // a V-block under a round body lying along the beam, the body on the V's two faces, and an arm over its top from a
    // stud at one side
    const q = r / 12.7, len = Math.min(Math.max(x1 - x0 - 2, 4), Math.max(19.05 * q, 0.6 * (x1 - x0))), xm = (x0 + x1) / 2, hw = 15.24 * q, apex = -r * Math.SQRT2, zt = apex + hw, zb = zt - 17.27 * q;
    const qy = r + 3 * q + 1, hr = Math.max(hw, qy + 3.4 * q);
    // (seen from a point between the V's bottom and the block's, every corner of it: its edges broken as a plate's are)
    const zm = (apex + zb) / 2, k = 0.9 * q, sec = hPoly([[hr - k, zb], [hr, zb + k], [hr, zt - k], [hr - k, zt], [hw - k * 0.4, zt], [0, apex], [-hw + k * 0.4, zt], [-hw, zt - k], [-hw, zb + k], [-hw + k, zb]].map(([y, z]) => [y, z - zm]));
    const vee = hJoin([hShift(hPlateTris(xm - len / 2, xm + len / 2, sec), 0, 0, zm), ...hArmTris(xm, qy, xm, 0, r, q * 0.8)]);
    const stud = { piece: 'stud', name: 'clamp post', colour: STEEL, ...(style === 'kin' ? { ride: true } : {}), T: hStudTris(xm, qy, zt - 1, r, q * 0.8) };
    px = xm; under = zb;
    if (style === 'kin') {
      // a kinematic V-mount: the V-clamp tips with the body on two adjusters, over a plate that stays level, the ball it
      // pivots on at a third corner (as a tilt platform's two plates)
      const g = 2.53 * q, tb = 10.16 * q, zp = zb - g, hx = Math.max(len / 2, 12 * q), hy = Math.max(hr, 12 * q), cy = (hr - hw) / 2, kx = hx - 5 * q, ky = hy - 5 * q;
      out.push({ piece: 'front', name: 'V-clamp', colour: BLACK, ride: true, T: vee });
      out.push({ piece: 'mount', name: 'plate', colour: BLACK, T: hJoin([hBox(xm - hx, xm + hx, cy - hy, cy + hy, zp - tb, zp), hStandTris(xm + kx, cy + ky, 3.96 * q, zp, zb, 32)]) });
      const adjV = (a, b) => hJoin([hStandTris(xm + a, cy + b, 3.17 * q, zp - tb - 5.9 * q, zb, 32), hShift(hUpright(hJoin(hKnobBody(zp - tb - 5.9 * q - 11.43 * q, zp - tb - 5.9 * q, 7.35 * q, q))), xm + a, cy + b, 0)]);
      out.pivot = [xm + kx, cy + ky, zb];
      out.push({ piece: 'knobs', name: 'tip adjuster', colour: BLACK, T: adjV(-kx, ky), adj: [-2 * kx, 0, 0], up: true });
      out.push({ piece: 'knob2', name: 'roll adjuster', colour: BLACK, T: adjV(kx, -ky), adj: [0, -2 * ky, 0], up: true });
      py = cy; under = zp - tb;
    } else out.push({ piece: 'mount', name: 'V-clamp', colour: BLACK, T: vee });
    out.push(stud);
  } else if (kind === 'plate') {
    // a plate holder: the plate's foot between a fixed jaw and one pushed up to it by a screw, on a block
    const jh = Math.min(8, 0.3 * (z1 - z0)), hy = Math.min(11.43, 0.9 * y1), xf = x1 + 6, xb = xf - 37.59, zs = z0 + jh / 2;
    // (one block: a jaw at each end, their outer top corners cut off; the screw through the far one ends in a foot)
    const cu = 0.3 * jh, jaw = (a, b, out0) => hShift(hTurned(hPlateTris(-hy, hy, hPoly((out0 > 0 ? [[0, 0], [b - a, 0], [b - a, jh + 6 - cu], [b - a - cu, jh + 6], [0, jh + 6]] : [[0, 0], [b - a, 0], [b - a, jh + 6], [cu, jh + 6], [0, jh + 6 - cu]]).map(([u, w]) => [-(u - (b - a) / 2), w - (jh + 6) / 2]))), Math.PI / 2), (a + b) / 2, 0, z0 + jh - (jh + 6) / 2);
    const rf = Math.min(4, jh / 2), sr = Math.min(2.4, jh / 2 - 0.2), foot = [[x0 - 5.5, sr + 0.4], [x0 - 3.2, sr + 0.4], [x0 - 1, rf], [x0, rf]].flatMap(([x, w], i, A) => i ? [hPlateTris(A[i - 1][0], x, hRound((A[i - 1][1] + w) / 2), null, 32)] : []);
    out.push({ piece: 'mount', name: 'plate holder', colour: BLACK, T: hJoin([hBox(xb, xf, -hy, hy, z0 - 12.83, z0), jaw(x1, xf, 1), jaw(xb, xb + 6, -1), ...foot.map(T => hShift(T, 0, 0, zs))]) });
    out.push({ piece: 'knobs', name: 'clamp screw', colour: BLACK, T: hJoin([hShift(hPlateTris(xb - 3, x0 - 5.5, hRound(sr), null, 32), 0, 0, zs), hShift(hPlateTris(xb - 13.92, xb - 3, t => 5.2 * (1 + 0.04 * Math.cos(20 * t)), null, 80), 0, 0, zs)]) });
    px = (xb + xf) / 2; under = z0 - 12.83;
  } else if (el.type === 'chopper') {
    // its motor's own bracket behind the wheel, the post under that: clear of the wheel
    const L = (el.length || 10) / 2, yc = -(L + 5);
    out.push({ piece: 'mount', name: 'bracket', colour: BLACK, T: hBox(-22.5, -9.5, yc - 8, yc + 8, -8, 8) });
    px = -16; py = yc; under = -8;
  } else if (el.type === 'mirror') {
    // a steering mirror: the motor that turns it standing under it, in the block that clamps it
    const mr = Math.max(4, 0.8 * r), ml = 3 * mr, xm = (x0 + x1) / 2;
    out.push({ piece: 'mount', name: 'bracket', colour: BLACK, T: hJoin([hStandTris(xm, 0, mr, z0 - ml, z0, 32), hBox(xm - mr - 4, xm + mr + 4, -mr - 4, mr + 4, z0 - ml, z0 - 0.4 * ml)]) });
    px = xm; under = z0 - ml;
  } else if (isLedChip(el)) {
    // an LED: on the end of a finned heat sink as wide as an SM1 lens tube (30.5: Thorlabs' mounted LEDs'), all of it behind the
    // package, in a ring on a foot with the post under it
    const q = Math.max(1, (ledHalf(el) * Math.SQRT2 + 2) / 15.24), R = 15.24 * q, b = LED_BACK, fins = [];
    for (let i = 0; i < 6; i++) fins.push(hPlateTris(b - (20 + 3 * i) * q, b - (18.5 + 3 * i) * q, hRound(R), null));
    out.push({ piece: 'sink', name: 'heat sink', colour: BLACK, T: hJoin([hPlateTris(b - 16 * q, b, hRound(R), null), hPlateTris(b - 35 * q, b - 16 * q, hRound(0.5 * R), null, 48), ...fins]) });
    out.push({ piece: 'mount', name: 'mount', colour: BLACK, T: hPlateTris(b - 13 * q, b - 3 * q, hFoot(R + 3 * q, 22.1 * q), hRound(R + 0.04)) });
    px = b - 8 * q; under = -22.1 * q;
  } else if (el.type === 'source') {
    // a lamp: its socket under it on a thin stem, so little of its light is in the way
    const r = Math.max(5, Math.min(12, lampOut(el))), zs = z0 - 6;
    out.push({ piece: 'mount', name: 'socket', colour: BLACK, T: hJoin([hStandTris(0, 0, 1.2, zs - 0.5, z0, 24), hStandTris(0, 0, r, zs - 16, zs, 48)]) });
    px = 0; under = zs - 16;
  } else if (el.type === 'detector' && detHoused(el)) {
    // an amplified detector: the post into the tapped hole under its housing (under its middle; a PDVA-Si's own place for it)
    const B = detBox(el);
    px = B.post; under = B.z0;
  } else if (el.type === 'detector') {
    // a bare photodiode in its threaded housing (drawn with the part, core/det-housing.js diodeBarrel) screwed into a
    // fixed Ø1" lens mount (an LMR1's plate, round above and flat to its foot), by an SM05-to-SM1 adapter ring (an
    // SM1A1) where the housing is the smaller thread; a housing too wide for SM1 in a mount scaled to it
    const B = diodeBarrel(el), bore = Math.max(13.14, B.r), R = Math.max(15.24, bore + 2.1), q = R / 15.24, a = -7.5, b = a + 10.16 * q;
    out.push({ piece: 'mount', name: 'lens mount', colour: BLACK, T: hPlateTris(a, b, hFoot(R, 22.1 * q), hRound(bore)) });
    if (B.sm05) {
      // (its two spanner slots cut into its face from the thread outwards, top and bottom: the face's last 0.6 mm
      // with its hole widened there)
      const rs = bore - 0.6, w = 0.9 / ((B.r + rs) / 2), up = Math.PI / 2, dn = 3 * Math.PI / 2;
      const slot = Object.assign(t => (Math.abs(t - up) < w || Math.abs(t - dn) < w ? rs : B.r), { corners: [up - w, up + w, dn - w, dn + w] });
      out.push({ piece: 'adapter', name: 'adapter ring', colour: BLACK, T: hJoin([hPlateTris(a + 0.5, b + 0.4, hRound(bore), hRound(B.r)), hPlateTris(b + 0.4, b + 1, hRound(bore), slot)]) });
    }
    px = (a + b) / 2; under = -22.1 * q;
  } else if (style !== 'post' && el.type === 'stop' && el.shape === 'knife' && stopBlades(el).length) {
    // a blade: gripped by its back between two jaws on a block, the post beyond it on the covered side, clear of the edge
    const [lo, hi] = stopBlades(el)[0], sd = el.side > 0 ? 1 : -1, b = el.outer / 2, q = b / 12.7, bite = Math.min(5 * q, 0.6 * (hi - lo)), h = 8 * q;
    const J = (xa, xb, a, c) => hBox(xa, xb, Math.min(sd * a, sd * c), Math.max(sd * a, sd * c), -h, h);
    out.push({ piece: 'mount', name: 'blade clamp', colour: BLACK, T: hJoin([J(x1 + 0.02, x1 + 4 * q, b - bite, b + 13 * q), J(x0 - 4 * q, x0 - 0.02, b - bite, b + 13 * q), J(x0 - 0.02, x1 + 0.02, b + 0.1, b + 13 * q)]) });
    out.push({ piece: 'knobs', name: 'clamp screw', colour: BLACK, T: hShift(hJoin(hKnobBody(x0 - 4 * q - 6 * q, x0 - 4 * q, 4 * q, 0.6 * q)), 0, sd * (b + 3 * q), 0) });
    px = 0; py = sd * (b + 5 * q); under = -h;
  } else if (style !== 'post' && el.type === 'stop' && el.shape === 'disc') {
    // an opaque disc: on a thin stem, so the light round it goes on, the stem in a collar on the post
    const rs = Math.min(0.5, 0.3 * r), zs = z0 - 20, yc = (y0 + y1) / 2;
    out.push({ piece: 'mount', name: 'stem', colour: BLACK, T: hJoin([hStandTris(0, yc, rs, zs - 0.5, z0 + Math.min(0.2, 0.1 * r), 24), hStandTris(0, yc, POST_R, zs - 8, zs, 48)]) });
    px = 0; py = yc; under = zs - 8;
  } else { px = (x0 + x1) / 2; py = (y0 + y1) / 2; under = z0; }     // an iris: the post into its own thread, under it
  const top = zc + under;                                 // the post's top, above the breadboard
  if (!(top > BASE[2] + 4)) return top >= 0 && out.length ? out : null;
  // The post is a length of its own and slides in its holder: its foot no lower than the holder's floor (the base's
  // top) and no higher than the thumbscrew that grips it, its top (the mount's foot) no lower than the holder's top.
  // That is how far the optic goes up and down in this holder: out.reach, the optic's own height at each end.
  // opts.post and opts.hold: the lengths it has. Without them, the pair that stands at this height with the most
  // travel; where no lengths do (a very low optic), ones cut to fit, made again at each height.
  const grip = SCREW_DOWN, fits = (L, hd) => top - L >= BASE[2] - 1e-9 && top - L <= hd - grip + 1e-9 && top >= hd - 1e-9;
  const POST_LEN = postLens(opts && opts.imperial), HOLD_LEN = holdLens(opts && opts.imperial);
  let len = opts && POST_LEN.includes(opts.post) ? opts.post : 0, hl = opts && HOLD_LEN.includes(opts.hold) ? opts.hold : 0;
  // (lengths that no longer reach this height, the optic having changed size, are chosen again: opts.pick keeps them,
  // for lengths just chosen, and the optic then goes to where they reach)
  if (!len || !hl || (!(opts && opts.pick) && !fits(len, BASE[2] + hl))) {
    len = hl = 0;
    // (of the pairs that stand at this height, the one with the most travel either way from here: the lesser of how
    // far it goes down and up, then the two together)
    let best = -1;
    for (const l of HOLD_LEN) for (const L of POST_LEN) {
      const hd = BASE[2] + l; if (!fits(L, hd)) continue;
      const down = top - Math.max(BASE[2] + L, hd), up = hd - grip + L - top, score = Math.min(down, up) * 1e4 + down + up;
      if (score > best) { best = score; len = L; hl = l; }
    }
  }
  const hold = hl ? BASE[2] + hl : Math.min(top - 2, Math.max(BASE[2] + 6, 0.62 * top));
  out.push({ piece: 'post', name: 'post', colour: STEEL, T: hStandTris(px, py, POST_R, len ? under - len : hold - zc, under), len });
  if (len) out.reach = [Math.max(BASE[2] + len, hold) - under, hold - grip + len - under];
  out.axis = [px, py];
  // the post holder, its thumbscrew out of its side near the top, and the base it stands at one end of: a bar with a
  // slot for the screw that holds it down. They stay on the table: the post turns in the holder, and the base lies
  // whichever way it was put down (state/elements.js applyHolders turns the two about the post's axis). Made here
  // with the base running out across the optic's axis.
  // (hUpright turns x, y, z into y, z, x: the plate's y is the bench's x, its z the bench's y; the plate is made about its slot's middle)
  const sc = HOLD_R + 4 + SLOT[0] / 2, along = t => hSlot(SLOT[0], SLOT[1])(t - Math.PI / 2);
  const bar = hUpright(hPlateTris(-zc, BASE[2] - zc, hRect(-BASE[0] / 2, BASE[0] / 2, -(HOLD_R + sc), BASE[1] - HOLD_R - sc, H_ROUND * 2), along, 160));
  out.push({ piece: 'base', name: 'post holder', colour: BLACK, T: hJoin([hHolderTris(px, py, BASE[2] - zc, hold - zc), hShift(bar, px, py + sc, 0)]), unit: true, hold: hl });
  // (its thumbscrew, black and knurled as a mount's adjusters are: a piece of its own)
  if (hold - BASE[2] > 20) out.push({ piece: 'screw', name: 'thumbscrew', colour: BLACK, unit: true,
    T: hShift(hTurned(hPlateTris(HOLD_R - 1, SCREW_OUT, t => SCREW_R * (1 + 0.04 * Math.cos(20 * t)), null, 80), Math.PI / 2), px, py, hold - zc - SCREW_DOWN) });
  return out;
}
/* What a stock holder was made for: the optic as it stood, but for where and which way (its holder follows those as
   any holder does). A holder whose key no longer matches its optic is made again (state/elements.js applyHolders). */
const KEY_SKIP = new Set(['x', 'y', 'angle', 'name', 'named', 'label', 'sweeps', 'z', 'id', 'group', 'locked', 'bench', 'tip', 'roll', 'lineColour', 'fillColour', 'hide3d', 'coat', 'coats', 'held', 'suppressed']);
// (a laser's clamp is made for its body, whatever its light: a sweep of its wavelength makes it no new one)
const KEY_LIGHT = new Set(['wavelength', 'power', 'pol', 'polAngle', 'gauss', 'w0', 'z0', 'm2', 'phase', 'rays', 'linewidth', 'popN', 'popModel', 'colour']);
export function holderKey(el, zc, style, opts) {
  // (its settings in a fixed order: a part read from a file keeps them in another than one changed on the page)
  const top = {}; for (const k of Object.keys(el).sort()) if (!KEY_SKIP.has(k) && !(el.type === 'source' && !el.lamp && KEY_LIGHT.has(k))) top[k] = el[k];
  // (a holder with a post and a post holder of lengths of their own is the same at any height the post reaches)
  const fixed = opts && opts.post && opts.hold;
  let h = 0x811c9dc5; const s = JSON.stringify(top) + '|' + (fixed ? 'p' + opts.post + 'h' + opts.hold : zc) + '|' + (style || '') + '|7' + (el.type === 'detector' ? 'd' : '') + (opts && opts.imperial ? '' : 'm');   // (the last number: the shapes' own version, so a holder made with older, coarser shapes is made again)
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36) + s.length.toString(36);
}
/* where a piece that moves with its optic (a kinematic mount's front plate, a tilt platform's top, a rotation mount's
   ring; its middle u along the optic's axis, v across and w up from the optic's own) stands for the optic as it
   stands: { x, y, z, angle, tip, roll } */
export function holderRide(el, zc, u, v = 0, w = 0) {
  const a = (el.angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), [f, g, h] = kinTurn({ tip: el.tip, roll: el.roll }, [u, v, w]);
  return { x: +(el.x + f * c - g * s).toFixed(9) + 0, y: +(el.y + f * s + g * c).toFixed(9) + 0, z: +(zc + h).toFixed(6), angle: el.angle || 0, tip: el.tip || 0, roll: el.roll || 0 };
}
/* where an adjuster stands and how it is turned, for the holder's seat (where the optic's middle is with the
   adjusters at rest, and the way the holder faces: { x, y, z, angle }) and its pose: driven along its own line by
   its travel and turned by the turn that drives it (a screw along the beam rolls; an upright one turns in the plane) */
export function holderAdj(seat, st, pose) {
  const d = adjTravel(st.adj, !!st.up, pose), turn = adjTurn(d), a = seat.angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const u = st.at[0] + (st.up ? 0 : d), v = st.at[1], wrap = t => +((((t % 360) + 540) % 360) - 180).toFixed(6);
  return { x: +(seat.x + u * c - v * s).toFixed(9) + 0, y: +(seat.y + u * s + v * c).toFixed(9) + 0, z: +(seat.z + st.dz + (st.up ? d : 0)).toFixed(6),
    angle: st.up ? wrap(seat.angle + turn) : seat.angle, roll: st.up ? 0 : wrap(turn), travel: d, turn };
}
/* A holder's pieces kept once made, each with its mesh written out and its middle (its triangles let go): the same
   shape is asked for by every mount alike on the bench, and again at each step of a sweep of something the holder does
   not depend on (a crystal's temperature). What they depend on is seen, not listed: the settings of the optic that
   were read while they were made, for its type (PIECE_READS, which only grows). Two optics alike in all of those are
   made the same way, so they share the pieces. */
const PIECE_READS = new Map(), PIECES_KEPT = new Map(), PIECES_MAX = 240;
export const piecesMade = { made: 0, kept: 0 };          // (counted, for the tests)
function piecesKept(el, zc, style, opts) {
  let R = PIECE_READS.get(el.type); if (!R) PIECE_READS.set(el.type, R = new Set());
  const sig = () => JSON.stringify([el.type, zc, style || '', opts || null, [...R].sort().map(k => [k, el[k] === undefined ? null : el[k], typeof el[k]])]);
  const was = sig(), hit = PIECES_KEPT.get(was);
  if (hit) { piecesMade.kept++; PIECES_KEPT.delete(was); PIECES_KEPT.set(was, hit); return hit.P; }
  const see = k => { if (typeof k === 'string') R.add(k); };
  const seen = new Proxy(el, { get: (o, k) => { see(k); return o[k]; }, has: (o, k) => { see(k); return k in o; }, ownKeys: o => { for (const k of Reflect.ownKeys(o)) see(k); return Reflect.ownKeys(o); } });
  const P = holderPieces(seen, zc, style, opts); piecesMade.made++;
  if (P) P.forEach((p, i) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], { T, ...rest } = p;
    for (let j = 0; j < T.length; j++) { const k = j % 3; if (T[j] < lo[k]) lo[k] = T[j]; if (T[j] > hi[k]) hi[k] = T[j]; }
    P[i] = Object.assign(rest, { mid: lo.map((v, k) => (v + hi[k]) / 2), mesh: meshEncode(T, 'a stock ' + p.name) });
  });
  PIECES_KEPT.set(sig(), { P });
  if (PIECES_KEPT.size > PIECES_MAX) PIECES_KEPT.delete(PIECES_KEPT.keys().next().value);
  return P;
}
/* The bodies of the stock holder for an optic, as parts to put on the bench (plain objects for normElement): each an
   `stl` with its mesh, where it stands for the optic where it is with its adjusters at rest (the optic level,
   unrolled, facing the way the holder does: applyHolders then poses them), and `stock` { kind, style, piece, key,
   at and dz: its middle in the holder's frame; ride (side, rise) for a piece that moves with the optic; adj (up)
   for an adjuster; pivot, on the mount, for a kinematic holder's ball }. */
export function holderBodies(el, zc, style, opts) {
  let kind = holderKind(el);
  if (kind && !holderStyles(el).some(q => q[0] === style)) style = holderStyles(el)[0][0];
  if (style === 'post') kind = 'post';
  const P = piecesKept(el, zc, style, opts); if (!P) return null;
  const post = P.find(p => p.piece === 'post'), base = P.find(p => p.piece === 'base'), imperial = !!(opts && opts.imperial), lens = post && post.len && base && base.hold ? { post: post.len, hold: base.hold, imperial } : { imperial };
  const key = holderKey(el, zc, style, lens), a = (el.angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), r6 = v => +v.toFixed(6);
  return P.map(p => {
    const m = p.mid.map(r6), ride = p.ride || p.turn ? m : null;
    const stock = Object.assign({ kind, style, piece: p.piece, key, at: [m[0], m[1]], dz: m[2] },
      ride ? Object.assign({ ride: ride[0] }, ride[1] ? { side: ride[1] } : {}, ride[2] ? { rise: ride[2] } : {}) : {},
      p.adj ? Object.assign({ adj: p.adj.map(r6) }, p.up ? { up: true } : {}) : {},
      p.piece === 'mount' && P.pivot ? { pivot: P.pivot.map(r6) } : {},
      P.axis ? { axis: P.axis.map(r6) } : {}, lens.post && P.reach ? { reach: P.reach.map(r6) } : {}, p.len ? { len: p.len } : {}, p.hold ? { hold: p.hold } : {},
      // (the post holder and base stay on the table: their height is their own, not the optic's)
      p.unit ? { unit: true, zabs: r6(zc + m[2]) } : {});
    return { type: 'stl', name: el.name + ' ' + p.name, x: +(el.x + m[0] * c - m[1] * s).toFixed(9) + 0, y: +(el.y + m[0] * s + m[1] * c).toFixed(9) + 0, angle: el.angle || 0,
      z: +(zc + m[2]).toFixed(6), units: 'mm', colour: p.colour, mesh: p.mesh, stock };
  });
}
