import { shownBeams } from './travel.js';
import { fanEdge, fanEdgeIsAuto } from '../core/fan-edge.js';
import { accN } from '../state/accuracy.js';
import { refIndex } from '../core/glass.js';
import { AMU, C_SI } from '../core/cells.js';
import { EPS0, TRAP_ATOMS, airIndex, particleOf, sphereAlpha, sphereMass, spherePush, swingHz, trapAlpha } from '../core/traps.js';
import { cohModes, lagOf, lasersIn, splitRoot } from '../core/coherence.js';
import { allSources, beamOn, getEl, lightMode } from '../state/elements.js';
import { frame, toLocal } from '../core/mask.js';
import { lastTrace, sourceMw } from './trace.js';
import { MOMENT, arrival3 } from './fibre-face.js';
import {
  field2LineAt, field2LineFine, halfWidthOf, ihankel, interpL, popFieldSeries, popFine, popGuard, popInside, popIntensityAt, popInvR,
  popPower, popRadii, popResidual, popStats, popW, qdht
} from './field.js';
import { VF_NA, polMaps, vfApply, vfAt, vfPupil } from './vector-focus.js';
import { vfFar } from './pupil-sum.js';
import { cdft, cmulPhase, LETS_SUB, field2Between, field2I, field2Piece, field2Line2, fieldComps, interp2, popStats2 } from './field2d.js';
import { runLeftOut, openCutoff, popJ, popKeyOf, popRun, segW } from './beam-tree.js';
import { beamFrame, legRaw } from './phase-screen.js';
import { besselJ0, besselJ01, quadFactors, sinCosTo } from '../core/special.js';
import { fieldWasm } from './field-wasm.js';
import { cancels, deg } from '../core/maths.js';
import { clamp } from '../../../shared/core/limits.js';

/* ---------- Diffraction ----------
   The rays arriving at a screen sample the converging wavefront: each one carries a
   numerical-aperture coordinate u, a wavefront error W against a reference sphere on
   the centroid, and a complex amplitude. Summing those with the right kernel gives the
   point spread function.

   If the wavefront is symmetric about the axis, the pupil is a figure of revolution and
   the proper 2D answer is the Hankel transform (the J0 kernel below), which is the true
   2D PSF and MTF. If it is not, the honest answer is the tangential line spread function
   and the tangential MTF, which is what the 1D kernel gives. */

/* Bessel J0, Abramowitz and Stegun 9.4.1 and 9.4.3 */

export const diffCache = new Map();          // kept for the trace to clear; the field answer is cached by key

/* ---------- A ray fan as a field ----------
   A fan with a width is a uniform top-hat of that diameter, curved to its divergence, its edge
   softened over the source's edge (a Gaussian blur, so the whole of it lies on the grid);
   a point source is a uniform cone of spatial frequencies, which at its waist is the
   jinc 2 J1(x)/x. Both are built from their exact spectra, cut at the grid's bandwidth:
   a hard edge sampled directly puts power the grid cannot hold into frequencies it
   folds back inside, which inflates the core. What lies past the grid is left out and
   remembered (repr, the fraction held), so enclosed energy is against the true total. */
const EVEN = Math.sqrt(8) - 2;
export function fanShape(src, nm) {
  const a = src.width / 2, th = src.divergence / 2 * deg;
  // a soft edge of the source's own: the top-hat blurred by a Gaussian whose 10-90% rise is the edge (sigma = edge / 2.563).
  // The automatic one stands for a hard edge the grid cannot hold, so it must take no light from the disc: a Gaussian blur
  // takes some at the rim (|E|^2 falls sooner than E), and with the power put back all over, the middle came out 7.5% bright
  // on 256 points. Its spectrum is the Gaussian's times 1 + EVEN x^2, for which the integral of E(1 - E) across a straight
  // edge is nothing, x = 2 pi sigma v: power and amplitude are both the disc's, and what the rise leaves out lies just
  // inside the rim (sigma = edge / 1.234)
  if (a > 0) return { a, iR: Math.tan(th) / a, ...(fanEdgeIsAuto(src) ? { sig: fanEdge(src) / 1.234, even: EVEN } : { sig: fanEdge(src) / 2.563 }) };
  return { a: 0, nu: Math.sin(Math.abs(th)) / (nm * 1e-6) };
}
/* Spectrum at spatial frequency v (cycles/mm): of the disc, or of the cone, cell-weighted
   at its edge so it need not fall on a sample */
function fanSpectrum(shape, v, dv) {
  if (shape.a > 0) {
    const x = 2 * Math.PI * shape.a * v, s2 = (2 * Math.PI * (shape.sig || 0) * v) ** 2, soft = Math.exp(-s2 / 2) * (1 + (shape.even || 0) * s2);
    return soft * (x < 1e-8 ? Math.PI * shape.a * shape.a : shape.a * besselJ01(x)[1] / v);
  }
  return Math.min(1, Math.max(0, 0.5 + (shape.nu - v) / dv));
}
export function popFanRound(N, q, n, lam0, power, shape) {
  const k = 2 * Math.PI * n / lam0, lam = lam0 / n;
  const R = popGuard(N) * popW(q[0], q[1], lam), Q = qdht(N), r = popRadii(Q, R);
  const nuStep = 1 / (2 * R);                                  // about one sample in frequency
  const Sr = new Float64Array(N), Si = new Float64Array(N);
  for (let m = 0; m < N; m++) Sr[m] = fanSpectrum(shape, Q.j[m] / (2 * Math.PI * R), nuStep);
  let [re, im] = ihankel(Q, R, Sr, Si);
  for (let i = 0; i < N; i++) {
    const ph = shape.a > 0 ? -0.5 * k * shape.iR * r[i] * r[i] : 0, c = Math.cos(ph), s = Math.sin(ph);
    const x = re[i] * c - im[i] * s; im[i] = re[i] * s + im[i] * c; re[i] = x;
  }
  const sphere = popResidual(re, im, r, q[0], q[1], k);
  const F = { R, re, im, z: q[0], zR: q[1], n, lam0, sphere };
  // scale to the true power: the disc's own for a top-hat (its amplitude is fixed), all of it for the cone
  const held = popPower(F), full = shape.sig > 0 ? held : shape.a > 0 ? Math.PI * shape.a * shape.a : Math.PI * shape.nu * shape.nu;
  const s = Math.sqrt(power / full);
  for (let i = 0; i < N; i++) { re[i] *= s; im[i] *= s; }
  F.repr = Math.min(1, held / full);
  return F;
}
export function popFan2(N, q, n, lam0, power, shape) {
  const k = 2 * Math.PI * n / lam0, lam = lam0 / n, d = Math.sqrt(Math.PI * N) * popW(q[0], q[1], lam) / N;
  const sph = !popInside(q[0], q[1]), df = 1 / (N * d);
  const re = new Float64Array(N * N), im = new Float64Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const fx = (i - N / 2) * df, fy = (j - N / 2) * df;
    re[j * N + i] = fanSpectrum(shape, Math.hypot(fx, fy), df) * df * df;
  }
  // inverse transform, rows then columns
  const lr = new Float64Array(N), li = new Float64Array(N);
  for (const axis of [0, 1]) for (let a = 0; a < N; a++) {
    for (let b = 0; b < N; b++) { const o = axis ? b * N + a : a * N + b; lr[b] = re[o]; li[b] = im[o]; }
    cdft(lr, li, 1);
    for (let b = 0; b < N; b++) { const o = axis ? b * N + a : a * N + b; re[o] = lr[b]; im[o] = li[b]; }
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i - N / 2) * d, y = (j - N / 2) * d, r2 = x * x + y * y, o = j * N + i;
    const ph = (shape.a > 0 ? -0.5 * k * shape.iR * r2 : 0) + (sph ? k * r2 / (2 * q[0]) : 0);
    cmulPhase(re, im, o, ph, 1);
  }
  const st = { d, z: q[0], zR: q[1] };
  const F = { N, re, im, ax: st, ay: Object.assign({}, st), n, lam0 };
  const held = popStats2(F).power, full = shape.sig > 0 ? held : shape.a > 0 ? Math.PI * shape.a * shape.a : Math.PI * shape.nu * shape.nu;
  const s = Math.sqrt(power / full);
  for (let i = 0; i < N * N; i++) { re[i] *= s; im[i] *= s; }
  F.repr = Math.min(1, held / full);
  return F;
}

/* ---------- What a screen sees ----------
   The field that arrives on the screen's front face, from every Gaussian source and every
   ray fan. The irradiance map adds the arrivals; the figures are for the strongest one.
   Strehl is the classic one: the peak against the peak a perfect wave from the same
   amplitude at the last surface would reach on the screen, (Int |E| dA / lam d)^2, so
   defocus against the screen counts, as it always has. */
const MAP_N = 128;
const readFaceAt = el => [el.x, el.y, el.z, el.angle, el.tip, el.roll, el.R, el.vectorFocus];
/* where the faces of these parts that the light ends on stand, by id: what their pictures depend on beside the light (popScreenPrep's key) */
export const litFaces = ids => Object.fromEntries(ids.map(getEl).filter(el => el && (lastTrace.beams || []).some(b => b.endEl === el.id)).map(el => [el.id, readFaceAt(el).join()]));
/* the beams of B on their way to a part, by their places; null where none arrives */
export function keptTo(el, B) {
  const a = el.angle * deg, nX = Math.cos(a), nY = Math.sin(a);
  const arrive = [];
  B.forEach((b, i) => { if (b.endEl === el.id && b.dx * nX + b.dy * nY < 0) arrive.push(i); });
  if (!arrive.length) return null;
  const keep = new Set();
  // a trap takes every beam through the screen's region, whichever way it goes
  if (el.trap && el.trap !== 'none') {
    const H = Math.min(Math.max(el.length / 2, 0.005), 2);
    B.forEach((b, i) => {
      if (b.fan || b.bench !== el.bench) return;
      const rx = el.x - b.x0, ry = el.y - b.y0, t = rx * b.dx + ry * b.dy, x = -rx * b.dy + ry * b.dx;
      if (t >= -H && t <= b.len + H && Math.abs(x) <= H) arrive.push(i);
    });
  }
  for (let i of arrive) while (i >= 0 && !keep.has(i)) { keep.add(i); i = B[i].parent; }
  return keep;
}
export function popScreenPrep(el) {
  // (the diffracted field is the Field model's: in the others nothing is read from it)
  if (lightMode() !== 'field') return null;
  // (a screen shows the moment on show; what reads beats, or gathers light over them, takes each offset's light apart)
  const B = (el.type === 'screen' ? shownBeams() : lastTrace.beams) || [];
  const keep = keptTo(el, B);
  if (!keep) return null;
  if (B.mean) keep.of = el.id;
  const ids = new Set([...keep].map(i => B[i].src));
  const srcs = allSources().filter(e => ids.has(e.id));
  const places = [...keep].sort((x, y) => x - y), kept = places.map(i => B[i]);
  // (where its face is and how it is turned, not only where the light ends: a screen slid along its own face, or turned about
  // where the light lands, reads the same beams elsewhere on it; and each laser's power, which the figures and a sensor's
  // watts are in)
  const key = el.id + '|' + readFaceAt(el) + '|' + popKeyOf(kept, srcs, B, places.join()) + (B.mean ? popKeyOf(B, srcs) : '') + JSON.stringify(srcs.map(e => { const r = splitRoot(e); return [beamOn(e), r.name, sourceMw(r)]; })) + '|mw' + kept.map(b => b.lmw || 0) + (el.trap && el.trap !== 'none' ? '|trap' + JSON.stringify([el.trap, el.trapF, el.trapMat, el.trapR, el.trapRho, el.trapMed, el.trapP, el.trapT, el.trapShape, el.trapLen]) : '');
  return { keep, srcs, key, beams: B };
}

/* A trap's shape from the field itself: along the beam, where the light is brightest (a
   golden-section search within three Rayleigh ranges of the screen) and there, the curvature
   of the intensity across the beam each way and along it, as c = -I''/I (1/mm^2). From the
   field between its samples, so a tight or aberrated focus counts as it is. */
function trapShape(sg, len) {
  const two = sg.eng === '2d';
  const probe = G => {
    if (!two) {
      const Ir = popIntensityAt(G), st = popStats(G), I0 = Ir(0), h = Math.max(1e-7, st.w / 60);
      const c = -2 * (Ir(h) - I0) / (h * h) / I0;
      return { I: I0, cx: c, cy: c };
    }
    const N = G.N;
    let ip = 0; for (let i = 0; i < N * N; i++) if (field2I(G, i) > field2I(G, ip)) ip = i;
    const ix = ip % N, iy = Math.floor(ip / N), lx = field2LineAt(G, 'x', iy), ly = field2LineAt(G, 'y', ix);
    const top = (f, u0) => { let a = u0 - 1, b = u0 + 1; for (let it = 0; it < 30; it++) { const m1 = a + 0.382 * (b - a), m2 = a + 0.618 * (b - a); if (f(m1) > f(m2)) b = m2; else a = m1; } return 0.5 * (a + b); };
    const ux = top(lx, ix), uy = top(ly, iy), h = 0.05;
    const curv = (f, u, d) => -(f(u + h) - 2 * f(u) + f(u - h)) / ((h * d) ** 2) / f(u);
    return { I: Math.max(lx(ux), ly(uy)), cx: curv(lx, ux, G.ax.d), cy: curv(ly, uy, G.ay.d) };
  };
  const leg = legRaw(sg), lam = sg.b.nm * 1e-6 / sg.b.n, P0 = probe(leg.at(len));
  const wOf = c => c > 0 ? 2 / Math.sqrt(c) : Infinity;        // a Gaussian's radius with that curvature
  const zr = c => Math.PI * wOf(c) ** 2 / lam;
  const span = 3 * Math.max(zr(Math.min(P0.cx, P0.cy)), 1e-4);
  const Pt = t => probe(leg.at(t)).I;
  let a = Math.max(1e-6, len - span), b = len + span;
  for (let it = 0; it < 32; it++) { const m1 = a + 0.382 * (b - a), m2 = a + 0.618 * (b - a); if (Pt(m1) > Pt(m2)) b = m2; else a = m1; }
  const t = 0.5 * (a + b), F = probe(leg.at(t));
  const hz = 0.05 * zr(Math.min(F.cx, F.cy));
  const up = Pt(t + hz), dn = t - hz > 0 ? Pt(t - hz) : Pt(t);
  const cz = t - hz > 0 ? -(up - 2 * F.I + dn) / (hz * hz) / F.I : -2 * (up - F.I) / (hz * hz) / F.I;
  const edge = t < Math.max(1e-6, len - span) + 0.02 * span || t > len + 0.98 * span;
  return { dz: t - len, ratio: F.I / P0.I, cx: F.cx, cy: F.cy, cz, edge, src: sg.src.id };
}
/* The trap itself, from every beam of the field run that passes through the screen's region:
   each beam's vector field from its pupil (vfAt, exact at any numerical aperture), the beams
   of one launch added as fields (a standing wave, crossing-beam fringes) and separate launches
   as forces. From the brightest point, Newton's method on the force finds where it is zero;
   the stiffness there, -dF_i/dx_i, gives the trap frequencies. Frame: z along the arriving
   beam, x across it in the bench plane, y out of the plane; offsets from where that beam
   crosses the screen. */
/* A beam's field near a trap from its propagation rather than a pupil: cuts along it on a grid
   a twentieth of a Rayleigh range apart, made as they are needed, each cut's residual
   interpolated across (in the plane and out of it) with its reference sphere put back and
   its polarisation; the smooth envelope interpolated between the four nearest cuts, the fast
   phase exact, as the close-up does. Paraxial: no field along the beam. Returns the same
   [x, y, z] components, re and im, as vfAt. */
export function trapLegPart(sg, P0) {
  // (P0 a world point; its distance along the leg in 3D, which a rising leg's field runs by)
  const b = sg.b, F = beamFrame(b), leg = legRaw(sg), r = [P0[0] - F.P0[0], P0[1] - F.P0[1], (P0.length > 2 ? P0[2] : F.P0[2]) - F.P0[2]];
  const tc = clamp(r[0] * F.d[0] + r[1] * F.d[1] + r[2] * F.d[2], 0, F.L);
  const G0 = leg.at(tc), two = !!G0.ax, lam = G0.lam0 / G0.n, k = 2 * Math.PI / lam;
  const zR = two ? Math.min(G0.ax.zR, G0.ay.zR) : G0.zR;
  // cuts along the beam a fiftieth of its Rayleigh range apart (half a wavelength at least):
  // fine enough for the curvature of a tight focus, coarse enough for a collimated beam's search;
  // a beam clipped by a rim ripples along itself far faster than its Rayleigh range says, so its
  // cuts are no further apart than 20 µm
  const H = Math.max(0.5 * lam, sg.clipped ? Math.min(0.02 * zR, 0.02) : 0.02 * zR);
  return { sg, leg, H, k, two, J: popJ(b), par: b.par, cuts: new Map() };
}
export function trapLegCut(L, i) {
  let c = L.cuts.get(i);
  // before the leg's start, its field carried back through free space: smooth, as the stencil needs
  if (!c) { c = L.leg.at(i * L.H); L.cuts.set(i, c); }
  return c;
}
export function trapLegAt(L, px, py, pz) {
  const acc = [0, 0, 0, 0], u = pz / L.H, i0 = Math.floor(u) - 1;
  for (let j = 0; j < 4; j++) {
    const ij = i0 + j, tj = ij * L.H;
    let l = 1;
    for (let m = 0; m < 4; m++) if (m !== j) l *= (u - (i0 + m)) / (j - m);
    const G = trapLegCut(L, ij), k = L.k;
    let s, p;
    if (L.two) {
      const refX = popInside(G.ax.z, G.ax.zR) ? 0 : -k / (2 * G.ax.z), refY = popInside(G.ay.z, G.ay.zR) ? 0 : -k / (2 * G.ay.z);
      const ph = refX * px * px + refY * py * py, c = Math.cos(ph), sn = Math.sin(ph), rot = v => [v[0] * c - v[1] * sn, v[0] * sn + v[1] * c];
      const a = interpL(G, px, py);
      if (G.re2) { s = rot(a); const q = interpL(G, px, py, G.re2, G.im2); p = rot([(L.par ? -1 : 1) * q[0], (L.par ? -1 : 1) * q[1]]); }
      else { const v = rot(a), J = L.J; s = [v[0] * J[0] - v[1] * J[1], v[0] * J[1] + v[1] * J[0]]; p = [v[0] * J[2] - v[1] * J[3], v[0] * J[3] + v[1] * J[2]]; }
    } else {
      // the round field between its radii exactly, by its Hankel series, and its reference sphere
      const r2 = px * px + py * py, uv = popFieldSeries(G)(Math.sqrt(r2)), bph = (G.sphere ? -k / (2 * G.z) : 0) * r2, cb = Math.cos(bph), sb = Math.sin(bph);
      const v = [uv[0] * cb - uv[1] * sb, uv[0] * sb + uv[1] * cb], J = L.J;
      s = [v[0] * J[0] - v[1] * J[1], v[0] * J[1] + v[1] * J[0]]; p = [v[0] * J[2] - v[1] * J[3], v[0] * J[3] + v[1] * J[2]];
    }
    // the fast phase off at each cut, the envelope interpolated, then back on exactly
    const ph = k * tj, c = Math.cos(ph), sn = Math.sin(ph);
    // (across is to the beam's left, and p, d × s, to its right)
    acc[0] -= l * (p[0] * c - p[1] * sn); acc[1] -= l * (p[0] * sn + p[1] * c);
    acc[2] += l * (s[0] * c - s[1] * sn); acc[3] += l * (s[0] * sn + s[1] * c);
  }
  const ph = -L.k * pz, c = Math.cos(ph), sn = Math.sin(ph);
  return [acc[0] * c - acc[1] * sn, acc[0] * sn + acc[1] * c, acc[2] * c - acc[3] * sn, acc[2] * sn + acc[3] * c, 0, 0];
}
/* The beams through a screen's region, for a particle there (the trap, and the light a particle
   scatters: engines/scatter.js): each as its vector pupil (a steep focus) or its propagated
   field. dom is the screen's strongest arrival and len where it meets the screen. */
export function trapBeams(el, R, dom, len, pup) {
  const sg0 = dom.sg, b0 = sg0.b, F0 = beamFrame(b0);
  // where the strongest beam is len along its way (mm, in 3D: a rising leg's len3), a world point with its height
  const P0 = [0, 1, 2].map(i => F0.P0[i] + F0.d[i] * len);
  const H = Math.min(Math.max(el.length / 2, 0.005), 2);
  // the beams through the region; a beam passing through a screen that lets it by is one beam
  const near = [], passed = new Set();
  for (const sg of R.segs) {
    const b = sg.b;
    if (b.fan || b.bench !== b0.bench) continue;
    const F = beamFrame(b), r = [P0[0] - F.P0[0], P0[1] - F.P0[1], P0[2] - F.P0[2]], dot = v => r[0] * v[0] + r[1] * v[1] + r[2] * v[2];
    const t = dot(F.d), x = dot(F.ex);
    if (t < -H || t > F.L + H || Math.abs(x) > H) continue;
    // (level beams pass at whatever height, as they always have; a rising one must pass near)
    if (!(F.level && F0.level) && Math.abs(dot(F.ey)) > H) continue;
    near.push(sg);
  }
  const inSet = new Set(near.map(sg => sg.i));
  const beams = near.filter(sg => {
    const par = R.beams[sg.b.parent];
    const thru = par && inSet.has(sg.b.parent) && par.endEl && (() => { const e = getEl(par.endEl); return e && e.type === 'screen' && !e.absorb; })();
    if (thru) passed.add(sg.b.parent);
    return !thru;
  });
  const skipped = [];
  const parts = [];
  for (const sg of beams) {
    const force = self.__trapLeg && self.__trapLeg(sg);            // tests: take this beam by its propagated field
    // a steep focus by its vector pupil sum; a gentle one (NA up to VF_NA, as a screen judges it)
    // by the beam's own propagated field, which is the Gaussian beam the source defines there
    // (the pupil sum would take that beam's paraxial far field as exact and lose a few per cent
    // to obliquity at NA 0.1)
    let P = force ? null : vfPupil(sg, R, pup || { reach: 4.2, M: 96 });
    if (P && P.NA <= VF_NA) P = null;
    // a beam not converging on a focus ahead (collimated, or past its focus) has no pupil to sum
    // from: its propagated field is taken instead, cut along the beam as the search needs
    const leg = P ? null : trapLegPart(sg, P0);
    if (!P && !leg) { skipped.push(sg); continue; }
    parts.push({ sg, P, leg, b: sg.b, coh: sg.coh, Pw: Math.max(0, sg.b.lmw) * 1e-3 });
  }
  return { parts, skipped, P0, H };
}
/* the medium a particle at a screen sits in: where the light is, or as set */
export const trapMedium = (el, nBench, nm) => el.trap in TRAP_ATOMS ? 1 : el.trapMed === 'vacuum' ? 1 : el.trapMed === 'air' ? airIndex(el.trapP, el.trapT)
  : el.trapMed === 'water' ? refIndex({ glass: 'Water' }, nm) : nBench;
/* here: where the particle is in the trap frame (mm; the screen's middle on the strongest beam's axis unless given). Where
   nothing holds it the search ends elsewhere, so the light it is in is read there (E2at) */
export function trapSolve(el, R, dom, len, here = [0, 0, 0]) {
  const sg0 = dom.sg, b0 = sg0.b, lam0 = b0.nm * 1e-6, F0 = beamFrame(b0);
  const { parts, skipped, P0, H } = trapBeams(el, R, dom, len);
  if (!parts.length) return { error: 'no focused beam' };
  const isAtom = el.trap in TRAP_ATOMS;
  // the medium: where the light is, or as set
  const nBench = b0.n;
  const nMed = trapMedium(el, nBench, b0.nm);
  // the particle: its polarisability (SI, complex) and mass
  let alpha, mass, sph = null;
  if (isAtom) { const [ar, ai] = trapAlpha(el.trap, b0.nm, el.trapF); alpha = [ar * EPS0, ai * EPS0]; mass = TRAP_ATOMS[el.trap].m * AMU; }
  // (a particle that is not a sphere is, for the trap, the sphere of its volume; the light's pull on it is a dipole's, its push Mie's)
  else { const rEq = particleOf(el).rEq; sph = Object.assign(sphereAlpha(el.trapMat, rEq, b0.nm, nMed), { mie: spherePush(el.trapMat, rEq, b0.nm, nMed) }); alpha = [sph.re, sph.mie.im]; mass = sphereMass(el.trapRho, rEq); }
  // the field in SI (V/m) at a point of the trap frame, per launch, as the physicists write it (conjugated)
  const byL = new Map();
  for (const q of parts) { if (!byL.has(q.coh)) byL.set(q.coh, []); byL.get(q.coh).push(q); }
  const launches = [...byL.values()];
  // the trap frame: x across the strongest beam (in the bench plane when it is level), y up from it, z along it, from P0
  const world = (x, y, z) => [0, 1, 2].map(i => P0[i] + x * F0.ex[i] + y * F0.ey[i] + z * F0.d[i]);
  for (const q of parts) q.F = beamFrame(q.b);
  // the strongest beam itself, when it rises: its own frame is the trap's, so a point's place in it is (x, y, len + z) as it
  // stands. Through world points 80 mm from the origin the rounding (1e-14 mm) is enough, against a gentle beam's radiation
  // pressure, to push the search a few nm off the axis where there is no trap
  const selfL = q => q.b === b0 && !F0.level;
  // (at: how a pupil's field is taken there. Its own samples do near the focus, where the search is; a place that may be far from it asks vfFar)
  const fieldL = (L, x, y, z, at = vfAt) => {
    const W = world(x, y, z), E = [0, 0, 0, 0, 0, 0];                  // world X, Y (bench), Z (up)
    for (const q of L) {
      if (selfL(q)) { const e = q.P ? at(q.P, x, y, len + z) : trapLegAt(q.leg, x, y, len + z), s = Math.sqrt(2 * q.Pw * 1e6 / (nMed * EPS0 * C_SI)), F = q.F;
        for (let m = 0; m < 3; m++) { E[2 * m] += s * (e[0] * F.ex[m] + e[2] * F.ey[m] + e[4] * F.d[m]); E[2 * m + 1] -= s * (e[1] * F.ex[m] + e[3] * F.ey[m] + e[5] * F.d[m]); }
        continue; }
      const F = q.F, r = [W[0] - F.P0[0], W[1] - F.P0[1], W[2] - F.P0[2]];
      // where the point is in this beam's own frame: across, up, along (a level beam's are its run, the height, its x)
      const px = r[0] * F.ex[0] + r[1] * F.ex[1] + r[2] * F.ex[2], py = F.level && F0.level ? y + (P0[2] - F.P0[2]) : r[0] * F.ey[0] + r[1] * F.ey[1] + r[2] * F.ey[2], pz = r[0] * F.d[0] + r[1] * F.d[1] + r[2] * F.d[2];
      const e = q.P ? at(q.P, px, py, pz) : trapLegAt(q.leg, px, py, pz), s = Math.sqrt(2 * q.Pw * 1e6 / (nMed * EPS0 * C_SI));
      // the beam's frame (x across, y up, z along) to the world, the field conjugated as the physicists write it
      for (let m = 0; m < 3; m++) { E[2 * m] += s * (e[0] * F.ex[m] + e[2] * F.ey[m] + e[4] * F.d[m]); E[2 * m + 1] -= s * (e[1] * F.ex[m] + e[3] * F.ey[m] + e[5] * F.d[m]); }
    }
    return E;
  };
  const E2 = E => E[0] * E[0] + E[1] * E[1] + E[2] * E[2] + E[3] * E[3] + E[4] * E[4] + E[5] * E[5];
  const intensity = (x, y, z) => launches.reduce((sI, L) => sI + E2(fieldL(L, x, y, z)), 0);   // |E|^2, (V/m)^2
  const intensityFar = p => launches.reduce((sI, L) => sI + E2(fieldL(L, ...p, vfFar)), 0);
  // the same without interference, every beam on its own: the envelope a standing wave sits in
  const intensityInc = (x, y, z) => parts.reduce((sI, q) => sI + E2(fieldL([q], x, y, z)), 0);
  const hd = lam0 / nMed / 400;                                            // mm, for the phase gradient
  const dirs = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  // each direction's own length scale where the particle is: how far until the light falls by
  // 0.2%. Derivatives are taken over a fraction of it, so a millimetre-long focus and a
  // standing wave's half-wavelength are both resolved without rounding swamping them.
  let scale = [1, 1, 1];
  const scales = p => dirs.map(dv => {
    const I0 = intensity(...p);
    // how much the light changes a step either way (it may rise: at a saddle, a fringe's dark line)
    const drop = st => Math.abs(1 - 0.5 * (intensity(p[0] + dv[0] * st, p[1] + dv[1] * st, p[2] + dv[2] * st) + intensity(p[0] - dv[0] * st, p[1] - dv[1] * st, p[2] - dv[2] * st)) / I0);
    let st = lam0 / nMed / 16;
    if (drop(st) > 0.002) { for (let n = 0; n < 30 && drop(st) > 0.002; n++) st /= 2; }
    else for (let n = 0; n < 40 && drop(2 * st) <= 0.002; n++) st *= 2;
    return st;
  });
  // the force (N): the gradient part from the intensity over each direction's scale, the
  // scattering part from the field's phase gradient, -(Im alpha / 2) Im(sum E dE*)
  const force = (x, y, z) => {
    const F = [0, 0, 0];
    dirs.forEach((dv, i) => {
      const g = scale[i] / 4;
      const dI = (intensity(x + dv[0] * g, y + dv[1] * g, z + dv[2] * g) - intensity(x - dv[0] * g, y - dv[1] * g, z - dv[2] * g)) / (2 * g * 1e-3);
      F[i] += 0.25 * alpha[0] * dI;
    });
    if (alpha[1]) for (const L of launches) {
      const E = fieldL(L, x, y, z);
      dirs.forEach((dv, i) => {
        const Ep = fieldL(L, x + dv[0] * hd, y + dv[1] * hd, z + dv[2] * hd), Em = fieldL(L, x - dv[0] * hd, y - dv[1] * hd, z - dv[2] * hd);
        let im = 0;
        for (let c = 0; c < 3; c++) {
          const er = E[2 * c], ei = E[2 * c + 1], gr = (Ep[2 * c] - Em[2 * c]) / (2 * hd * 1e-3), gi = -(Ep[2 * c + 1] - Em[2 * c + 1]) / (2 * hd * 1e-3);
          im += er * gi + ei * gr;
        }
        F[i] -= 0.5 * alpha[1] * im;
      });
    }
    return F;
  };
  const Uat = (x, y, z) => -0.25 * alpha[0] * intensity(x, y, z);      // J, the gradient part
  // start: the arriving beam's brightest point along it, then its brightest fringe within a wavelength
  let S0 = { dz: 0, cz: NaN };
  try { S0 = trapShape(sg0, len); } catch (err) { /* the scan below finds it */ }
  if (!isFinite(S0.dz)) S0 = { dz: 0, cz: NaN };
  const lamM = lam0 / nMed;
  // the scalar field's estimate can be well off at a steep or aberrated focus: scan the true
  // (vector) intensity along the beam over a couple of Rayleigh ranges, then refine
  // without a usable estimate, the scan reaches as far as the screen's region
  // a gentle beam (collimated, or its focus far off) is looked at near the screen, not wherever
  // its waist is: the start and the scan stay within the screen's region and a Rayleigh range
  const zr0 = S0.cz > 0 && isFinite(S0.cz) ? Math.sqrt(2 / S0.cz) : H / 2.5, reach = H + Math.min(zr0, H);
  const Z = Math.min(2.5 * zr0, reach) + 20 * lamM;
  S0.dz = clamp(S0.dz, -reach, reach);
  let zb = S0.dz, best = -1;
  for (let k = -60; k <= 60; k++) { const z = S0.dz + k * Z / 60, v = intensityInc(0, 0, z); if (v > best) { best = v; zb = z; } }
  { let a = zb - Z / 60, b = zb + Z / 60; for (let it = 0; it < 30; it++) { const m1 = a + 0.382 * (b - a), m2 = a + 0.618 * (b - a); if (intensityInc(0, 0, m1) > intensityInc(0, 0, m2)) b = m2; else a = m1; } zb = 0.5 * (a + b); }
  let r = [0, 0, zb];
  best = -1;
  for (let k = -16; k <= 16; k++) { const z = zb + k * lamM / 32, v = intensity(0, 0, z); if (v > best) { best = v; r = [0, 0, z]; } }
  const out = { nMed, nBench, alpha, mass, sphere: sph, launches: launches.length, beams: parts.length, lasers: lasersIn([...byL.keys()]), skipped: skipped.length, isAtom, tilted: !F0.level, here, E2at: intensityFar(here) };
  if (!(alpha[0] > 0)) {
    // repelled from the light: no trap at the focus, a barrier
    const I2 = intensity(...r);
    return Object.assign(out, { trap: false, x: r[0], y: r[1], z: r[2], E2: I2, U: -0.25 * alpha[0] * I2 });
  }
  // Newton's method on F = 0, the steps limited to a few of each direction's scale
  scale = scales(r);
  const stiff = p => dirs.map((dv, j) => { const hk = scale[j] / 2, Fp = force(p[0] + dv[0] * hk, p[1] + dv[1] * hk, p[2] + dv[2] * hk), Fm = force(p[0] - dv[0] * hk, p[1] - dv[1] * hk, p[2] - dv[2] * hk);
    return [0, 1, 2].map(i => -(Fp[i] - Fm[i]) / (2 * hk * 1e-3)); });            // K[j][i] = -dF_i/dx_j, N/m
  let K = null, ok = false, unstableSteps = 0;
  for (let it = 0; it < 60; it++) {
    const F = force(...r);
    K = stiff(r);
    // solve K dx = F (K symmetric enough); in mm
    const A = [[K[0][0], K[1][0], K[2][0]], [K[0][1], K[1][1], K[2][1]], [K[0][2], K[1][2], K[2][2]]];
    const det = A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
    if (!isFinite(det) || Math.abs(det) < 1e-300) break;
    const inv = [[(A[1][1] * A[2][2] - A[1][2] * A[2][1]) / det, (A[0][2] * A[2][1] - A[0][1] * A[2][2]) / det, (A[0][1] * A[1][2] - A[0][2] * A[1][1]) / det],
      [(A[1][2] * A[2][0] - A[1][0] * A[2][2]) / det, (A[0][0] * A[2][2] - A[0][2] * A[2][0]) / det, (A[0][2] * A[1][0] - A[0][0] * A[1][2]) / det],
      [(A[1][0] * A[2][1] - A[1][1] * A[2][0]) / det, (A[0][1] * A[2][0] - A[0][0] * A[2][1]) / det, (A[0][0] * A[1][1] - A[0][1] * A[1][0]) / det]];
    let dx = [0, 1, 2].map(i => (inv[i][0] * F[0] + inv[i][1] * F[1] + inv[i][2] * F[2]) * 1e3);   // m to mm
    // Newton heads for any zero of the force, a saddle as readily as a trap; where the light
    // does not hold the particle some way (a stiffness not above zero), step with the force
    // instead, downhill, and off a symmetric saddle to one side
    if (!(A[0][0] > 0 && A[1][1] > 0 && A[2][2] > 0 && det > 0 && A[0][0] * A[1][1] - A[0][1] * A[1][0] > 0)) {
      // along each direction that does not hold, jump to the brightest point within half a
      // wavelength (or a few of its scales), where the light's pull there has its minimum
      dx = [0, 1, 2].map(i => {
        if (A[i][i] > 0) return F[i] / A[i][i] * 1e3;
        const span = Math.max(lamM / 2, 2 * scale[i]), dv = dirs[i];
        let bi = 0, bv = -1;
        for (let q = -20; q <= 20; q++) { const t = q / 20 * span, v = intensity(r[0] + dv[0] * t, r[1] + dv[1] * t, r[2] + dv[2] * t); if (v > bv) { bv = v; bi = t; } }
        return bi || 0.5 * scale[i];
      });
      unstableSteps++;
    }
    const cap = scale.map((v, i) => unstableSteps && !(A[i][i] > 0) ? Infinity : 5 * v), stepMax = Math.max(...dx.map((v, i) => Math.abs(v) / cap[i]));
    const f = stepMax > 1 ? 1 / stepMax : 1;
    r = r.map((v, i) => v + dx[i] * f);
    if (unstableSteps) scale = scales(r);            // the scales where it now is
    if (f === 1 && dx.every((v, i) => Math.abs(v) < 1e-4 * scale[i])) { ok = true; scale = scales(r); K = stiff(r); break; }
  }
  const kd = K ? [K[0][0], K[1][1], K[2][2]] : [NaN, NaN, NaN];
  // an equilibrium well away from the screen (a gentle beam's pull back along itself) is not the trap here
  const away = Math.abs(r[2]) > 2 * reach || Math.hypot(r[0], r[1]) > H;
  // (nor one in light that is not there: a copy of the focus that the pupil's samples make far from it)
  const E2v = intensity(...r), stable = ok && !away && kd.every(v => v > 0) && Math.abs(intensityFar(r) - E2v) < 0.1 * E2v;
  const fr = k => swingHz(k, mass);
  return Object.assign(out, { trap: stable, converged: ok, x: r[0], y: r[1], z: r[2], E2: E2v, U: Uat(...r), k: kd, fx: fr(kd[0]), fy: fr(kd[1]), fz: fr(kd[2]),
    zStart: S0.dz, away });
}
/* a screen's strongest arrival in a field run and where it meets the screen, as popDiffraction takes them */
export function screenDom(el, R) {
  const a = el.angle * deg, nX = Math.cos(a), nY = Math.sin(a);
  const arr = R.segs.filter(sg => sg.b.endEl === el.id && sg.b.dx * nX + sg.b.dy * nY < 0);
  if (!arr.length) return null;
  const hits = arr.map(sg => { const G = sg.leg.at(sg.b.len); return { sg, st: sg.eng === '2d' ? popStats2(G) : popStats(G), Pl: Math.max(0, sg.b.lmw || 0) }; });
  const dom = hits.reduce((x, y) => y.st.power * segW(y.sg) * (y.Pl || 1) > x.st.power * segW(x.sg) * (x.Pl || 1) ? y : x);
  return { dom, len: dom.sg.b.len3 || dom.sg.b.len };
}
/* The ideal behind a screen's Strehl ratio, for its strongest arrival sg, len from its last surface: the on-axis
   irradiance the same path would give with every surface's aberration taken out. It is a field run of its own down
   the whole chain (the twin), as long as the real one where the field is 2D: so it is worked out only where the
   ratio is wanted (popDiffraction's opts.noStrehl leaves it out, popStrehlFill puts it in). 0: no focus to compare. */
/* The most a line of samples can add up to on the axis under one curvature: |sum f exp(i b u)|^2 (u the square of the
   distance from the axis; each component's own sum, added as powers), over b about b0. Steps of a third of a radian
   across the light, eight radians either way or on past the best, then the best of them closed in on. Returns [b, the sum]. */
function bestCurve(lines, u, b0) {
  const n = u.length;
  let p = 0, m = 0;
  for (const [re, im] of lines) for (let i = 0; i < n; i++) { const a = re[i] * re[i] + im[i] * im[i]; p += a; m += a * u[i]; }
  if (!(p > 0) || !(m > 0)) return [b0, 0];
  const at = b => {
    let S = 0;
    for (const [re, im] of lines) {
      let a = 0, q = 0;
      for (let i = 0; i < n; i++) { if (re[i] === 0 && im[i] === 0) continue; const c = Math.cos(b * u[i]), s = Math.sin(b * u[i]); a += re[i] * c - im[i] * s; q += re[i] * s + im[i] * c; }
      S += a * a + q * q;
    }
    return S;
  };
  const h = p / m / 3;
  let b = b0, S = at(b0);
  for (let i = 1, end = 24; i <= end; i++) for (const c of [b0 - i * h, b0 + i * h]) { const v = at(c); if (v > S) { S = v; b = c; end = Math.min(200, Math.max(end, i + 8)); } }
  for (let d = h / 2; d > h * 1e-4; d /= 2) for (const c of [b - d, b + d]) { const v = at(c); if (v > S) { S = v; b = c; break; } }
  return [b, S];
}
function strehlIdeal(sg, len, B) {
  // the same path with every surface's aberration taken out, leaving the last surface and brought to its best
  // focus on the screen, so no lens of any power would make the light brighter there. Its on-axis sum is coherent, so the ripples of a band-limited edge cancel as they should
  // rather than adding up.
  const chain = new Set();
  for (let i = sg.i; i >= 0; i = B[i].parent) chain.add(i);
  const twin = popRun(B, [sg.src], { keep: chain, paraxial: true }).segs.find(s2 => s2.i === sg.i) || sg;
  const P0 = twin.F0;
  const kk = 2 * Math.PI * P0.n / P0.lam0, toScreen = -kk / (2 * len);
  // The references are put back and the curvature that brings the light best together on the screen put on, each way
  // across (bestCurve). The pilot's own curvature is where the search starts, not the answer: behind an edge the pilot
  // is refitted to the light's width there, which depends on the grid, and its curvature further on is not the light's.
  let P2 = 0;
  if (twin.eng === '2d') {
    const N = P0.N, ref = st2 => popInside(st2.z, st2.zR) ? 0 : -kk / (2 * st2.z), cur = st2 => 0.5 * kk * popInvR([st2.z, st2.zR]);
    const wgt = P0.ax.d * P0.ay.d, comps = fieldComps(P0), sq = st2 => Float64Array.from({ length: N }, (_, i) => ((i - N / 2) * st2.d) ** 2);
    const ux = sq(P0.ax), uy = sq(P0.ay), rx = ref(P0.ax), ry = ref(P0.ay);
    // the sum over one axis, its factor on: what is left is a line along the other, a component each
    const collapse = (alongX, b) => {
      const [c, sn] = quadFactors(N, b, (alongX ? P0.ax : P0.ay).d);
      return comps.map(([kr, ki]) => {
        const RE = P0[kr], IM = P0[ki], gr = new Float64Array(N), gi = new Float64Array(N);
        for (let j = 0; j < N; j++) for (let i = 0, o = j * N; i < N; i++, o++) {
          const re = RE[o], im = IM[o];
          if (re === 0 && im === 0) continue;
          const q = alongX ? i : j, t = alongX ? j : i;
          gr[t] += re * c[q] - im * sn[q]; gi[t] += re * sn[q] + im * c[q];
        }
        return [gr, gi];
      });
    };
    for (const [x0, y0] of [[cur(P0.ax), cur(P0.ay)], [toScreen, toScreen]]) {
      let bx = rx + x0, by = ry + y0, was = 0, best = 0;
      for (let it = 0; it < 6; it++) {
        [by, best] = bestCurve(collapse(true, bx), uy, by);
        [bx, best] = bestCurve(collapse(false, by), ux, bx);
        if (best <= was * (1 + 1e-6)) break;
        was = best;
      }
      P2 = Math.max(P2, best * wgt * wgt);
    }
  } else {
    const Q = qdht(P0.re.length), r = popRadii(Q, P0.R), V = Q.S / (2 * Math.PI * P0.R), wt = i => Q.inv[i] / (Math.PI * V * V);
    const line = [[Float64Array.from(P0.re, (v, i) => v * wt(i)), Float64Array.from(P0.im, (v, i) => v * wt(i))]], u = Float64Array.from(r, v => v * v);
    const ref = P0.sphere ? -kk / (2 * P0.z) : 0;
    for (const b of [0.5 * kk * popInvR([P0.z, P0.zR]), toScreen]) P2 = Math.max(P2, bestCurve(line, u, ref + b)[1]);
  }
  const lamT = P0.lam0 / P0.n;
  let Iideal = P2 / (lamT * len) ** 2;
  // A field whose parts cancel on the axis (four lobes behind crossed polarisers, a vortex)
  // has no focus to compare against: when its best on-axis sum is nothing beside its total
  // amplitude, the Strehl ratio has no meaning
  {
    let absSum = 0;
    if (twin.eng === '2d') { for (const [kr, ki] of fieldComps(P0)) for (let i = 0; i < P0[kr].length; i++) absSum += Math.hypot(P0[kr][i], P0[ki][i]); absSum *= P0.ax.d * P0.ay.d; }
    else { const Q = qdht(P0.re.length), V = Q.S / (2 * Math.PI * P0.R); for (let i = 0; i < Q.N; i++) absSum += Math.hypot(P0.re[i], P0.im[i]) * Q.inv[i] / (Math.PI * V * V); }
    if (P2 < 1e-6 * absSum * absSum) Iideal = 0;
  }
  return Iideal;
}
/* What a sum of samples times exp(i b u) (u the square of the distance from the axis) cannot follow: the amplitudes, added up,
   of the samples from which the light turns by more than SUM_TURN on the way to the next. The light has a curvature of its
   own, which b may undo (at a focus it does, and nothing turns): found from how far its phase goes from sample to sample.
   popDiffraction holds it against what the whole sum should come to: more than SUM_LOST of that and the sum is not used. */
const SUM_TURN = 1.25 * Math.PI, SUM_LOST = 0.005;
function ownCurve(n, at, u) {
  let a = 0, w = 0;
  for (let i = 0; i + 1 < n; i++) {
    const [x, y] = at(i), [p, q] = at(i + 1), c = p * x + q * y, s = q * x - p * y, m = Math.hypot(c, s), du = u(i + 1) - u(i);
    if (m > 0) { a += m * Math.atan2(s, c) * du; w += m * du * du; }
  }
  return w > 0 ? a / w : 0;
}
function sumLost(re, im, r, b, wt) {
  const n = re.length, u = i => r[i] * r[i], B = Math.abs(b + ownCurve(n, i => [re[i], im[i]], u));
  let S = 0;
  for (let i = 0; i < n; i++) if (B * (i + 1 < n ? u(i + 1) - u(i) : u(i) - u(i - 1)) > SUM_TURN) S += Math.hypot(re[i], im[i]) * wt(i);
  return S;
}
function sumLost2(F, bx, by) {
  const N = F.N, M = N / 2, out = [];
  // each way across, the light's own curvature on the lines through its middle, and how far out the samples keep up with it
  for (const [b, d, o] of [[bx, F.ax.d, i => M * N + i], [by, F.ay.d, i => i * N + M]]) {
    const c = fieldComps(F).map(([kr, ki]) => { let p = 0; for (let i = 0; i < N; i++) p += F[kr][o(i)] ** 2 + F[ki][o(i)] ** 2; return [p, F[kr], F[ki]]; }).sort((x, y) => y[0] - x[0])[0];
    const B = Math.abs(b + ownCurve(N, i => [c[1][o(i)], c[2][o(i)]], i => ((i - M) * d) ** 2));
    out.push(SUM_TURN / (2 * B * d * d));
  }
  let S = 0;
  for (const [kr, ki] of fieldComps(F)) for (let j = 0; j < N; j++) for (let i = 0, q = j * N, far = Math.abs(j - M) > out[1]; i < N; i++, q++) if (far || Math.abs(i - M) > out[0]) S += Math.hypot(F[kr][q], F[ki][q]);
  return S;
}
/* How far a slit's pattern reaches along an axis either side of its middle: nearly to the second dark fringe of a slit's, to
   where it holds 0.9485 of its light (the integral of sinc² from -2 to 2 is 0.9499, and all but level by there). */
const slitReaches = new WeakMap();
function slitReach(F, axis) {
  let K = slitReaches.get(F);
  if (!K) slitReaches.set(F, K = {});
  if (K[axis] !== undefined) return K[axis];
  const N = F.N, d = F[axis === 'x' ? 'ax' : 'ay'].d, m = new Float64Array(N);
  let tot = 0, at = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = field2I(F, j * N + i); m[axis === 'x' ? i : j] += v; }
  for (let i = 0; i < N; i++) { tot += m[i]; at += m[i] * i; }
  if (!(tot > 0)) return K[axis] = N / 2 * d;
  // (each sample's light over its own cell)
  const c = at / tot, within = r => { let s = 0; for (let i = 0; i < N; i++) s += m[i] * Math.max(0, Math.min(i + 0.5, c + r) - Math.max(i - 0.5, c - r)); return s / tot; };
  let a = 0, b = N;
  for (let q = 0; q < 40; q++) { const r = 0.5 * (a + b); if (within(r) < 0.9485) a = r; else b = r; }
  return K[axis] = b * d;
}
const BETWEEN_MAX = 1024;                     // the most samples a side a slit's pattern is put on (field2Between)
export function popDiffraction(el, R, opts) {
  const f = frame(el), a = el.angle * deg, sYx = -Math.sin(a), sYy = Math.cos(a), nX = Math.cos(a), nY = Math.sin(a);
  const arr = R.segs.filter(sg => sg.b.endEl === el.id && sg.b.dx * nX + sg.b.dy * nY < 0);
  if (!arr.length) return null;
  const hits = arr.map(sg => {
    const G = sg.leg.at(sg.b.len), st = sg.eng === '2d' ? popStats2(G) : popStats(G);
    const [, ly] = toLocal(f, sg.b.x0 + sg.b.dx * sg.b.len, sg.b.y0 + sg.b.dy * sg.b.len);
    const p = sYx * -sg.b.dy + sYy * sg.b.dx;           // cosine of the tilt, signed by the in-plane axis
    return Object.assign({ sg, G, st, ly, p }, arrival3(el, sg.b));
  });
  // each arrival's power (mW), its line's share of its laser's: separate lasers and lines weigh in by it, against the
  // strongest arrival's laser
  for (const h2 of hits) h2.Pl = Math.max(0, h2.sg.b.lmw || 0);
  const dom = hits.reduce((x, y) => y.st.power * segW(y.sg) * (y.Pl || 1) > x.st.power * segW(x.sg) * (x.Pl || 1) ? y : x);
  // so the map stays per unit of the strongest arrival's laser power (all its lines), the others scaled to it
  const PL = Math.max(0, sourceMw(splitRoot(dom.sg.src)) || 0);
  for (const h2 of hits) h2.lw = PL > 0 ? Math.sqrt(h2.Pl / PL) : 1;
  const { sg, G, st } = dom;
  const lam = G.lam0 / G.n, len = sg.b.len3 || sg.b.len;
  // the other modes of the dominant arrival's beam, when its M^2 is above 1
  const sibs = hits.filter(h2 => h2 !== dom && h2.sg.b === sg.b && h2.sg.eng === '2d' && sg.eng === '2d');

  // (the ideal behind the Strehl ratio: strehlIdeal, left out where opts.noStrehl says the ratio is not wanted yet)
  const noStrehl = !!(opts && opts.noStrehl);
  const Iideal = noStrehl ? 0 : strehlIdeal(sg, len, R.beams);
  const kk = 2 * Math.PI * sg.F0.n / sg.F0.lam0, lamT = sg.F0.lam0 / sg.F0.n;
  // The actual field's on-axis value by the same direct sum, against what the transforms
  // gave: the ratio calibrates the propagated peak, so both sides share one numerics. Away from a focus the sum's terms
  // turn from one sample to the next, and where they turn by more than a half turn the sum is not the integral: where that
  // much light is past it, the propagated peak stands as it is (sumLost)
  let calib = 1;
  {
    const A0 = sg.F0;
    let lost = 0;
    let Er = 0, Ei = 0, Ew = 0;
    const add = (re, im, ph, wgt) => { const c = Math.cos(ph), s = Math.sin(ph); Er += (re * c - im * s) * wgt; Ei += (re * s + im * c) * wgt; };
    if (sg.eng === '2d') {
      const N = A0.N, ref = st2 => popInside(st2.z, st2.zR) ? 0 : -kk / (2 * st2.z), q2 = -kk / (2 * len);
      const bx = ref(A0.ax) + q2, by = ref(A0.ay) + q2, wgt = A0.ax.d * A0.ay.d;
      // (the phase is an x part and a y part: each sample's factor is the product of its two axes', quadFactors)
      const [cx, sx] = quadFactors(N, bx, A0.ax.d), [cy, sy] = quadFactors(N, by, A0.ay.d);
      for (const [kr, ki] of fieldComps(A0)) {
        Er = 0; Ei = 0;
        const RE = A0[kr], IM = A0[ki];
        for (let j = 0; j < N; j++) {
          const cj = cy[j], sj = sy[j], row = j * N;
          for (let i = 0; i < N; i++) {
            const c = cx[i] * cj - sx[i] * sj, sn = sx[i] * cj + cx[i] * sj, re = RE[row + i], im = IM[row + i];
            Er += (re * c - im * sn) * wgt; Ei += (re * sn + im * c) * wgt;
          }
        }
        Ew += Er * Er + Ei * Ei;
      }
      Er = Math.sqrt(Ew); Ei = 0;
      lost = sumLost2(A0, bx, by) * wgt;
    } else {
      const Q = qdht(A0.re.length), r = popRadii(Q, A0.R), V = Q.S / (2 * Math.PI * A0.R);
      const b = (A0.sphere ? -kk / (2 * A0.z) : 0) - kk / (2 * len);
      for (let i = 0; i < Q.N; i++) add(A0.re[i], A0.im[i], b * r[i] * r[i], Q.inv[i] / (Math.PI * V * V));
      lost = sumLost(A0.re, A0.im, r, b, i => Q.inv[i]) / (Math.PI * V * V);
    }
    const direct = (Er * Er + Ei * Ei) / (lamT * len) ** 2;
    // (the round grid has no sample on the axis: its value there is the field's own sum, not a curve through the first three,
    // which on a coarse grid reads a sharp peak a percent or two low)
    const viaT = sg.eng === '2d' ? st.axis : popIntensityAt(G)(0);
    if (viaT > 0.5 * (st.peak || 1) && direct > 0 && lost < SUM_LOST * Math.sqrt(viaT) * lamT * len) calib = direct / viaT;
  }

  // The highest frequency the light can carry here, set by the tightest opening on its way (openCutoff), each way across.
  // A uniform pupil has a numerical aperture too, from its rays; a Gaussian beam has none. (Where a stop or a rim has cut
  // the fan, its edge falls between two rays, and the opening itself is the better measure.)
  const opened = openCutoff(sg), edged = !!sg.edged;
  let NA = null, byX = false, byY = false;
  if (sg.b.fan) {
    const rays = (lastTrace.screens[el.id] || []).filter(t => !t.chief && t.nm === sg.b.nm && t.id.startsWith(sg.b.src + ':'));
    if (rays.length >= 3) NA = Math.max(...rays.map(t => Math.abs(t.n * t.dly)));
    if (!(NA > 1e-9)) NA = null;
    // (and no further out than the next of the pattern's rings of rays, 1, 6, 12, 18..., would be: the opening's figure is
    // paraxial, and a source with no edge of its own to compare, a lamp's, says nothing of where its light ends)
    const m = Math.max(1, Math.floor((Math.sqrt(12 * rays.length - 3) - 3) / 6)), own = c => c * sg.b.nm * 1e-6 / 2, cut = (p, c) => p && (!NA || own(c) <= NA * (m + 1) / m);
    byX = cut(opened.px, opened.x); byY = cut(opened.py, opened.y);
    if (byX && own(opened.x) > (NA || 0)) NA = own(opened.x);
  }
  const lam0 = G.lam0, airy = NA ? 0.61 * lam0 / NA : null, cuts = [NA ? 2 * NA / lam0 : opened.x, NA && !byY ? 2 * NA / lam0 : opened.y];
  // (behind a slit, whose far fringes reach well past its pattern's middle, more rings the further they go: see slitReach)
  const nR = sg.eng === '2d' && (G.ax.sub || G.ay.sub) && G.ax.sub !== LETS_SUB ? 512 * clamp(Math.ceil(G.N / 2 * Math.min(G.ax.d, G.ay.d) / Math.min(G.ax.sub ? slitReach(G, 'x') : Infinity, G.ay.sub ? slitReach(G, 'y') : Infinity)), 1, 4) : 512, rho = new Float64Array(nR), psf = new Float64Array(nR), ee = new Float64Array(nR);
  let peak, pkX = 0, pkY = 0, px = 0, py = 0, fwhmX, fwhmY, cutX = null, cutY = null, freq, mtf, mtfY, wx = st.wx || st.w, wy = st.wy || st.w;
  const half = (xs, ys) => {                                 // half width at half maximum of a curve from its peak
    let k = 0; for (let i = 1; i < ys.length; i++) if (ys[i] > ys[k]) k = i;
    const h = 0.5 * ys[k];
    const side = dir => {
      for (let i = k; i >= 0 && i < ys.length; i += dir) if (ys[i] <= h) {
        const j = i - dir, t = (ys[j] - h) / ((ys[j] - ys[i]) || 1);
        return Math.abs(xs[j] + t * (xs[i] - xs[j]) - xs[k]);
      }
      return null;
    };
    const l = side(-1), r = side(1);
    return l === null || r === null ? (l ?? r) : 0.5 * (l + r);
  };

  // half the distance between the outermost points either side at 1/e^2 of the peak, samples I (f: the light between them)
  const outer = (I, f, k) => {
    const n = I.length, h = I[k] * Math.exp(-2), side = dir => {
      let i = dir > 0 ? n - 1 : 0;
      while (i !== k && I[i] < h) i -= dir;
      if (i + dir < 0 || i + dir >= n) return i;
      let a = i, b = i + dir;
      for (let q = 0; q < 30; q++) { const m = 0.5 * (a + b); if (f(m) >= h) a = m; else b = m; }
      return 0.5 * (a + b);
    };
    return [side(-1), side(1)];
  };
  // The MTF's curves, each way, from what gives it at a frequency (tfs), as far as there is anything to see: to the
  // cut-off, or, short of it, to where it has fallen to a five-hundredth and stays there (the light of a Gaussian beam
  // no opening cuts has no cut-off). lim: as far as the samples can tell. A frequency past the end reads 0, unless the
  // curve was still up when the samples gave out (mtfOpen: then there is nothing to say).
  const nF = 128;
  let mtfOpen = false, shown = [null, null];
  const curves = (tfs, w, lim) => {
    const c = tfs.length > 1 ? cuts : [cuts[0]], top = Math.min(lim, Math.max(...c));
    let end = NA ? top : Math.min(top, 1.2 / Math.max(1e-12, w)), ys;
    for (let it = 0; ; it++) {
      freq = Float64Array.from({ length: nF }, (_, q) => end * q / (nF - 1));
      ys = tfs.map((tf, a) => Float64Array.from(freq, (nu, q) => (!q ? 1 : nu > c[a] ? 0 : tf(nu))));
      if (end >= top || it > 12 || ys.every(y => y.subarray(3 * nF / 4).every(v => v < 2e-3))) break;
      end = Math.min(top, 2 * end);
    }
    mtfOpen = ys.some((y, a) => c[a] > end * (1 + 1e-9) && y[nF - 1] > 2e-3);
    shown = c.map(v => (v <= end * (1 + 1e-9) || (mtfOpen && v < Infinity) ? v : null));
    mtf = ys[0]; mtfY = ys[1] || ys[0];
    if (ys.length < 2) shown[1] = shown[0];
  };

  if (sg.eng !== '2d') {
    const Q = qdht(G.re.length), r = popRadii(Q, G.R), V = Q.S / (2 * Math.PI * G.R), ar = 1 / (Math.PI * V * V);
    const I = new Float64Array(Q.N);
    for (let i = 0; i < Q.N; i++) I[i] = G.re[i] ** 2 + G.im[i] ** 2;
    const I0 = popIntensityAt(G)(0);
    peak = Math.max(I0, ...I);
    // Behind an edge the light's mean square radius has no limit: an Airy pattern's rings fall as the cube of the radius,
    // and each ring adds as much as the last, so it would be the grid's width that was read. There w is where the
    // irradiance last falls to 1/e^2 of the peak: the same radius for a Gaussian.
    if (edged) {
      const Ir = popIntensityAt(G), k = I.indexOf(Math.max(...I)), h = peak * Math.exp(-2);
      let i = Q.N - 1; while (i > 0 && I[i] < h) i--;
      let a = i ? r[i] : 0, b = r[Math.min(Q.N - 1, i + 1)];
      for (let q = 0; q < 30 && k >= 0; q++) { const m = 0.5 * (a + b); if (Ir(m) >= h) a = m; else b = m; }
      wx = wy = 0.5 * (a + b);
    }
    const rMax = Math.min(r[Q.N - 1], airy ? 16 * airy : (edged ? 12 : 4) * wx);
    // (each sample stands for a ring of the plane as wide as its weight: the light within a radius is that of the rings
    // inside it and the part of the ring it falls in, by area, so the curve does not wait for each sample and jump)
    let j = 0, acc = 0, ci = 0, rr = 0;                      // rr: the square of the radius the rings counted reach to
    const tot = (st.power || 1) / sg.repr;                  // what the grid cannot hold is still light
    for (let i = 0; i < nR; i++) {
      const x = rMax * i / (nR - 1);
      rho[i] = x;
      while (j < Q.N - 2 && r[j + 1] < x) j++;
      psf[i] = x <= r[0] ? I0 + (I[0] - I0) * (x / r[0]) ** 2 : I[j] + (I[j + 1] - I[j]) * Math.min(1, (x - r[j]) / (r[j + 1] - r[j]));
      while (ci < Q.N && rr + Q.inv[ci] * ar / Math.PI <= x * x) { rr += Q.inv[ci] * ar / Math.PI; acc += I[ci] * Q.inv[ci] * ar; ci++; }
      ee[i] = (acc + (ci < Q.N ? I[ci] * Math.PI * (x * x - rr) : 0)) / tot;
    }
    // near the axis, the profile and its half width from the field between its samples
    {
      const Ir = popIntensityAt(G), rIn = Math.min(rMax, r[Math.min(Q.N - 1, 12)]);
      for (let i = 0; i < nR && rho[i] <= rIn; i++) psf[i] = Ir(rho[i]);
      const k0 = psf.indexOf(Math.max(...psf));
      if (k0 === 0) {
        // a peak on the axis: bisection on the exact profile (a ring's half width stays as sampled)
        const h = 0.5 * Ir(0);
        let lo = 0, hi = null;
        for (let i = 1; i < nR; i++) if (psf[i] <= h) { hi = rho[i]; lo = rho[i - 1]; break; }
        if (hi !== null) { for (let it = 0; it < 40; it++) { const m = 0.5 * (lo + hi); if (Ir(m) > h) lo = m; else hi = m; } fwhmX = fwhmY = lo + hi; }
        else fwhmX = fwhmY = 0;
        peak = Math.max(peak, Ir(0));
      } else { fwhmX = fwhmY = 2 * (half(Array.from(rho), Array.from(psf)) || 0); pkX = rho[k0]; }        // (a ring: any of its points)
    }
    let m0 = 0;
    for (let i = 0; i < Q.N; i++) m0 += I[i] * Q.inv[i];
    // (as far as the grid's samples follow the kernel's own turns: V, its band)
    curves([nu => { let s = 0; for (let i = 0; i < Q.N; i++) s += I[i] * Q.inv[i] * besselJ0(2 * Math.PI * nu * r[i]); return Math.abs(s / (m0 || 1)) * sg.repr; }], wx, V);
  } else {
    const N = G.N, dx = G.ax.d, dy = G.ay.d;
    // the light at each sample of g, the strongest arrival's field; a beam of M^2 above 1: its other modes on the same
    // segment, as intensities (each its field, as of gives it)
    const lit = (g, of) => {
      const N = g.N, dx = g.ax.d, dy = g.ay.d, I = new Float64Array(N * N);
      // (samples put between: nothing past where the field's own plane goes on them)
      const [hx, hy] = g.lit || [N / 2, N / 2];
      for (let j = N / 2 - hy; j < N / 2 + hy; j++) for (let i = j * N + N / 2 - hx, e = i + 2 * hx; i < e; i++) I[i] = field2I(g, i);
      for (const h2 of sibs) {
        const F = of(h2.G);
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const x = (i - N / 2) * dx, y = (j - N / 2) * dy, a = interp2(F, x, y);
          let v = a[0] * a[0] + a[1] * a[1];
          if (F.re2) { const b2 = interp2(F, x, y, F.re2, F.im2); v += b2[0] * b2[0] + b2[1] * b2[1]; }
          I[j * N + i] += v;
        }
      }
      return I;
    };
    const top = (I, g) => { const N = g.N, [hx, hy] = g.lit || [N / 2, N / 2]; let m = 0; for (let j = N / 2 - hy; j < N / 2 + hy; j++) for (let i = j * N + N / 2 - hx, e = i + 2 * hx; i < e; i++) if (I[i] > I[m]) m = i; return m; };
    const I = lit(G, F => F);
    let ip = top(I, G);
    if (sibs.length) {                                     // the whole beam's widths, from its moments
      let s0 = 0, sx = 0, sy = 0, sxx = 0, syy = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const v = I[j * N + i], x = (i - N / 2) * dx, y = (j - N / 2) * dy;
        s0 += v; sx += v * x; sy += v * y; sxx += v * x * x; syy += v * y * y;
      }
      if (s0 > 0) { wx = 2 * Math.sqrt(Math.max(0, sxx / s0 - (sx / s0) ** 2)); wy = 2 * Math.sqrt(Math.max(0, syy / s0 - (sy / s0) ** 2)); }
    }
    // Behind a slit the peak and what is read about it are found on samples put between the field's own (field2Between):
    // g, Nf a side, dfx and dfy apart, If its light, over the disc the figures are taken on. The sums over the whole
    // plane (the moments, the power, the line spreads) are the same on the field's own.
    let g = G, If = I;
    if (G.ax.sub || G.ay.sub) {
      const r = N / 2 * Math.min(dx, dy), X = Math.abs(ip % N - N / 2) * dx + r, Y = Math.abs(Math.floor(ip / N) - N / 2) * dy + r, of = F => field2Between(F, X, Y, BETWEEN_MAX);
      g = of(G); If = lit(g, of); ip = top(If, g);
    }
    const Nf = g.N, dfx = g.ax.d, dfy = g.ay.d, kX = dx / dfx, kY = dy / dfy;
    peak = If[ip];
    // centred on the light's centroid: the same as the peak for a spot, and the middle of a
    // pattern of lobes (a Maltese cross, a donut) rather than one of them
    let sI = 0, sx = 0, sy = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = I[j * N + i]; sI += v; sx += v * (i - N / 2); sy += v * (j - N / 2); }
    px = sI > 0 ? sx / sI * dx : 0; py = sI > 0 ? sy / sI * dy : 0;
    const ix = ip % Nf, iy = Math.floor(ip / Nf);        // the profiles and cuts still run through the peak
    pkX = (ix - Nf / 2) * dfx; pkY = (iy - Nf / 2) * dfy;
    const exact = !sibs.length;                    // a sum of modes has no single field to interpolate
    // (a place among g's samples, among the field's own)
    const ownX = u => g === G ? u : (u - Nf / 2) / kX + N / 2, ownY = u => g === G ? u : (u - Nf / 2) / kY + N / 2;
    const line = (axis, idx, own) => { if (!exact) return null; const L = field2LineAt(G, axis, idx); return g === G ? L : u => L(own(u)); };
    const lineX = line('x', ownY(iy), ownX), lineY = line('y', ownX(ix), ownY);
    if (edged) {                                   // (as on the round grid, along each cut through the peak)
      const at = (line, raw) => line || (u => { const i = Math.min(Nf - 2, Math.floor(u)); return raw(i) + (raw(i + 1) - raw(i)) * (u - i); });
      const X = i => If[iy * Nf + i], Y = j => If[j * Nf + ix], of = (raw, line, k, d) => { const [a, b] = outer(Float64Array.from({ length: Nf }, (_, i) => raw(i)), at(line, raw), k); return 0.5 * (b - a) * d; };
      wx = of(X, lineX, ix, dfx); wy = of(Y, lineY, iy, dfy);
    }
    const rMax = Math.min(N / 2 * Math.min(dx, dy), airy ? 16 * airy : (edged ? 12 : 4) * Math.max(wx, wy));
    const sum = new Float64Array(nR), cnt = new Float64Array(nR), pw = new Float64Array(nR);
    let tot = 0;
    // (a sample further along either axis than the last ring, with a ring to spare for rounding, is in none: its
    // distance from the peak is not worked out)
    const outX = new Uint8Array(Nf), far = d => Math.abs(d) / rMax * (nR - 1) >= nR + 1;
    for (let i = 0; i < Nf; i++) outX[i] = far((i - ix) * dfx) ? 1 : 0;
    // (a sample is a cell of the plane, its light spread over the radii the cell covers: in parts no wider than a ring, up
    // to eight a side, each counted from the first radius that holds it)
    const part = d => clamp(Math.ceil(d / rMax * 511), 1, 8), kx = part(dfx), ky = part(dfy);
    // (the squares of each part's place, once along each axis: the root of their sum is all there is to do for a part)
    const at2 = (k, i0, d) => Float64Array.from({ length: Nf * k }, (_, m) => ((Math.floor(m / k) - i0 + (m % k + 0.5) / k - 0.5) * d) ** 2), X2 = at2(kx, ix, dfx), Y2 = at2(ky, iy, dfy), per = kx * ky;
    if (g !== G) {
      // (every part counted in the ring it lies in too, where rings are closer than samples)
      for (let i = 0; i < N * N; i++) tot += I[i] * kX * kY;
      const [hx, hy] = g.lit, f = (nR - 1) / rMax;
      for (let j = Nf / 2 - hy; j < Nf / 2 + hy; j++) for (let i = Nf / 2 - hx, w; !far((j - iy) * dfy) && i < Nf / 2 + hx; i++) {
        if (outX[i]) continue;
        const v = If[j * Nf + i];
        w = v / per;
        for (let p = j * ky; p < (j + 1) * ky; p++) for (let q = i * kx, y2 = Y2[p]; q < (i + 1) * kx; q++) {
          const u = Math.sqrt(X2[q] + y2) * f, b = (u + 0.5) | 0, c = Math.ceil(u);
          if (b < nR) { sum[b] += v; cnt[b]++; }
          if (c < nR) pw[c] += w;
        }
      }
    } else for (let j = 0; j < N; j++) {
      const outY = far((j - iy) * dy);
      for (let i = 0; i < N; i++) {
        const v = I[j * N + i]; tot += v;
        if (outY || outX[i]) continue;
        const r = Math.hypot((i - ix) * dx, (j - iy) * dy), b = Math.round(r / rMax * (nR - 1));
        if (b < nR) { sum[b] += v; cnt[b]++; }
        if (v > 0) for (let p = j * ky, w = v / per; p < (j + 1) * ky; p++) for (let q = i * kx, y2 = Y2[p]; q < (i + 1) * kx; q++) {
          const c = Math.ceil(Math.sqrt(X2[q] + y2) / rMax * (nR - 1));
          if (c < nR) pw[c] += w;
        }
      }
    }
    let acc = 0, last = If[ip];
    tot /= sg.repr;
    for (let b = 0; b < nR; b++) {
      rho[b] = rMax * b / (nR - 1);
      if (cnt[b]) last = sum[b] / cnt[b];
      psf[b] = last;
      acc += pw[b]; ee[b] = acc / (tot || 1);
    }
    // cuts through the peak, in the bench plane and out of it
    // taken from the field between its samples (sixteen points a sample, all the way out: at four, a fringe between two
    // points read up to 4% low), not by joining the intensity
    // samples with straight lines, which misplaces a sharp peak's half height and cuts the tops off fringes a few samples wide
    cutX = { x: [], I: [] }; cutY = { x: [], I: [] };
    const cut = (C, axis, idx, i0, d, raw, k) => {
      const a = Math.max(0, Math.ceil(i0 - rMax / d)), b = Math.min(Nf - 1, Math.floor(i0 + rMax / d)), sub = exact ? 16 : 1;
      let L = exact && g === G ? field2LineFine(G, axis, idx, sub, a, b) : null;
      // (the same of the field's own line, k samples of g to each of its, and nothing past its ends)
      if (exact && !L) { const own = field2LineFine(G, axis, idx, sub * k, 0, N - 1), o = (N * k - Nf) * sub / 2 + a * sub; L = Float64Array.from({ length: (b - a + 1) * sub }, (_, i) => own[o + i] || 0); }
      for (let i = a; i <= b; i++) for (let q = 0; q < sub; q++) { const u = i + q / sub; if (u - i0 > rMax / d) break; C.x.push((u - i0) * d); C.I.push(q ? L[(i - a) * sub + q] : raw(i)); }
    };
    cut(cutX, 'x', ownY(iy), ix, dfx, i => If[iy * Nf + i], kX);
    cut(cutY, 'y', ownX(ix), iy, dfy, j => If[j * Nf + ix], kY);
    if (exact) {
      const hx = halfWidthOf(lineX, ix, 1, rMax / dfx), hy = halfWidthOf(lineY, iy, 1, rMax / dfy);
      fwhmX = hx.hw !== null ? 2 * hx.hw * dfx : 0; fwhmY = hy.hw !== null ? 2 * hy.hw * dfy : 0;
      peak = Math.max(peak, hx.peak, hy.peak);
    } else { fwhmX = 2 * (half(cutX.x, cutX.I) || 0); fwhmY = 2 * (half(cutY.x, cutY.I) || 0); }
    // MTF in each direction from its line spread
    const lx = new Float64Array(N), lyy = new Float64Array(N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { lx[i] += I[j * N + i]; lyy[j] += I[j * N + i]; }
    // (the irradiance holds twice the detail its field does, more than its samples can say, and what they cannot say folds
    // back on what they can: where it could, the line spread is taken on twice as many, the field's own between them,
    // which holds all there is. A sum of modes has no one field to read, and stops at the samples' limit)
    const twice = {}, fine = axis => twice[axis] || (twice[axis] = field2Line2(G, axis));
    const tf = (L, d, nu, axis) => {
      if (nu > (exact ? 1 : 0.5) / d) return 0;            // past here there is nothing in the field, or nothing to go by
      const cut = cuts[axis === 'x' ? 0 : 1];
      if (exact && nu > (cut < Infinity ? 1 / d - cut : 0.25 / d)) { L = fine(axis); d /= 2; }
      const N = L.length;
      let re = 0, im = 0, s = 0;
      for (let i = 0; i < N; i++) { const x = (i - N / 2) * d, ph = -2 * Math.PI * nu * x; re += L[i] * Math.cos(ph); im += L[i] * Math.sin(ph); s += L[i]; }
      return Math.hypot(re, im) / (s || 1);
    };
    curves([nu => tf(lx, dx, nu, 'x') * sg.repr, nu => tf(lyy, dy, nu, 'y') * sg.repr], Math.min(wx, wy), (exact ? 1 : 0.5) / Math.min(dx, dy));
  }
  const fall = ys => {
    for (let j = 1; j < ys.length; j++) if (ys[j] <= 0.5) {
      const t = (0.5 - ys[j - 1]) / ((ys[j] - ys[j - 1]) || 1);
      return freq[j - 1] + t * (freq[j] - freq[j - 1]);
    }
    return null;
  };
  const radiusAt = frac => {
    for (let i = 1; i < nR; i++) if (ee[i] >= frac) {
      const t = (frac - ee[i - 1]) / (ee[i] - ee[i - 1] || 1);
      return rho[i - 1] + t * (rho[i] - rho[i - 1]);
    }
    return rho[nR - 1];
  };

  // The irradiance map on the screen: every arrival where it lands, as a field. Arrivals
  // from one launch add as amplitudes (each with its exact reference phase, its path along
  // the screen past its own hit point, and its Jones vector); separate launches add as
  // intensities. Placed on a finer grid when anything interferes.
  const cU = dom.ly + (sg.eng === '2d' ? px : 0) / (dom.p || 1), cV = py + (dom.lz || 0);
  let H = 0;
  for (const h2 of hits) {
    // each direction reaches as far as its own light and its own grid, the map keeping one scale
    const two = h2.sg.eng === '2d';
    const gx = two ? h2.G.N / 2 * h2.G.ax.d : h2.G.R, gy = two ? h2.G.N / 2 * h2.G.ay.d : h2.G.R;
    // (behind a slit, as far as its reach: the light's mean square radius takes in the tails without end of a slit's pattern)
    const F = h2.G, slit = two && (F.ax.sub || F.ay.sub);
    const ex = slit && F.ax.sub && F.ax.sub !== LETS_SUB ? Math.min(gx, slitReach(F, 'x')) : Math.min(gx, Math.max(2 * (h2.st.wx || h2.st.w), airy ? 6 * airy : 0, 3 * (fwhmX || 0)));
    const ey = slit && F.ay.sub && F.ay.sub !== LETS_SUB ? Math.min(gy, slitReach(F, 'y')) : Math.min(gy, Math.max(2 * (h2.st.wy || h2.st.w), airy ? 6 * airy : 0, 3 * (fwhmY || 0)));
    const cu = h2.ly + (h2.st.cx || 0) / (h2.p || 1), cv = (h2.st.cy || 0) + (h2.lz || 0);
    H = Math.max(H, Math.abs(cu - cU) + ex / Math.abs(h2.p || 1), Math.abs(cv - cV) + ey);
  }
  // (behind a slit, each arrival's field on samples between its own, as far as the map reaches on it: made here, before the
  // map's kernels take their memory)
  for (const h2 of hits) {
    if (h2.sg.eng !== '2d') continue;
    const s = Math.abs(cU - h2.ly) + H, v = Math.abs(cV - (h2.lz || 0)) + H, vs = Math.abs(h2.vs || 0);
    h2.Gm = field2Between(h2.G, s * Math.abs(h2.p), v + vs * s, 600);
  }
  const launches = new Map();
  for (const h2 of hits) { if (!launches.has(h2.sg.coh)) launches.set(h2.sg.coh, []); launches.get(h2.sg.coh).push(h2); }
  const coherent = [...launches.values()].some(L2 => L2.length > 1);
  // (light a drive moves is here at every moment of its cycle that is followed, each a launch of its own (MOMENT): how many
  // moments, and what arrives at one of them, is what is said of it)
  const at1 = new Map(), told = new Set();
  for (const [key, L2] of launches) { const i = String(key).lastIndexOf(MOMENT), m = i < 0 ? '' : String(key).slice(i); at1.set(m, (at1.get(m) || 0) + L2.length); told.add(i < 0 ? key : String(key).slice(0, i)); }
  const still = at1.get('') || 0, moved = [...at1].filter(([m]) => m), moments = moved.length, once = still + Math.max(0, ...moved.map(([, n]) => n));
  // a laser with a line of its own: each launch split into its incoherent parts, each a
  // weighted coherent sum of the launch's arrivals (the weights ride on the array as cs)
  const vLaunches = new Map();
  for (const [key, L2] of launches) {
    const cm = cohModes(L2[0].sg.src, L2.map(h2 => (h2.sg.b.gpl || 0) + (h2.sg.b.ng || h2.sg.b.n) * h2.sg.b.len + lagOf(h2.sg.src)));
    if (!cm) { vLaunches.set(key, L2); continue; }
    cm.forEach((c, k) => { const a = L2.slice(); a.cs = c; vLaunches.set(key + '~' + k, a); });
  }
  // the finest fringes: the steepest angle between two beams of one launch. Where anything interferes the map takes three
  // pixels to its finest fringe, from 256 across up to 1024 (past that a pixel is the mean over its fringes, and the panel says so)
  let pFine = Infinity;
  for (const L2 of launches.values()) for (let i = 0; i < L2.length; i++) for (let j = i + 1; j < L2.length; j++) {
    const a = L2[i].sg.b, b = L2[j].sg.b, ang = Math.acos(Math.min(1, a.dx * b.dx + a.dy * b.dy));
    if (ang > 0) pFine = Math.min(pFine, (a.nm * 1e-6 / L2[i].G.n) / ang);
  }
  // (a size that is not a number, from an extent or fringe that is not, is the usual one: a NaN size made an empty map that
  // the page could not draw)
  // (its size at the bench's accuracy: 128 incoherent at Normal, at least 256 coherent, fringes three pixels apart)
  const MAP_NA = accN(MAP_N, 32, 512, 'map'), MNc = coherent ? Math.max(accN(256, 64, 1024, 'map'), Math.min(1024, Math.ceil(3 * 2 * H / pFine))) : MAP_NA, MN0 = Number.isFinite(MNc) ? MNc : MAP_NA;
  // (past a face of lenslets: spots all over the beam, each far finer than it. A point to each of the field's own samples, or
  // to a sensor's pixel where those are wider)
  const fineD = hits.reduce((a, h2) => (h2.sg.eng === '2d' && h2.G.ax.sub === LETS_SUB ? Math.min(a, h2.G.ax.d, h2.G.ay.d) : a), Infinity);
  const MN = fineD < Infinity ? clamp(Math.ceil(2 * H / Math.max(fineD, el.type === 'ccd' ? el.pitch * 1e-3 : 0)), MN0, Math.max(MN0, 1024)) : MN0;
  // (a field with samples closer than the map's pixels, a small spot or fine rings: nine points a pixel, meant below. Where
  // beams interfere the map has pixels enough already, and its fringes are meant pair by pair)
  const near = h2 => { const F = h2.Gm || h2.G, p = Math.abs(h2.p) || 1; return h2.sg.eng === '2d' ? Math.min(F.ax.d / p, F.ay.d) : F.R / F.re.length; };
  const K = !coherent && MN * 3 <= 512 && hits.some(h2 => near(h2) < 2 * H / MN) ? 3 : 1, MS = MN * K;
  let map = new Float32Array(MS * MS), inc = new Float32Array(MS * MS), pm = polMaps(MS);
  // Stokes parameters over the whole spot, from the fields as they add at each point:
  // S1 = |Ep|^2 - |Es|^2 (in the bench plane against out of it), S2 at 45 degrees, S3 the
  // circular part, positive right-handed as the tracer counts it. Launches add as Stokes.
  const stokes = [0, 0, 0, 0];
  const domL = [...vLaunches.values()].find(L2 => L2.includes(dom));
  // the cross terms between the arrivals of one launch at each point, Σ_{i<j} E_j·E_i*, summed over its incoherent parts, so how
  // deep its fringes run there (2|X| over the powers' sum) whatever phase the map's pixels happen to fall on
  const xr = new Float32Array(MS * MS), xi = new Float32Array(MS * MS);
  let cross = new Float32Array(MS * MS);
  let xKey = null;
  const flush = () => { for (let i = 0; i < MS * MS; i++) { if (xr[i] || xi[i]) cross[i] += Math.hypot(xr[i], xi[i]); xr[i] = 0; xi[i] = 0; } };
  // (the pixels in the WebAssembly kernels where they are in, and there is room for the map: the same steps in the same
  // order, field-wasm.js; its maps are read back between launches, where the cross terms are taken, and at the end)
  const WK = fieldWasm(), WM = WK && WK.screenMap(MS), e4 = [0, 0, 0, 0];
  // the same light a wavelength at a time, where more than one arrives (a sensor answers each by its own efficiency):
  // what each launch added to the map, kept under its wavelength
  const nms = new Set(hits.map(h2 => h2.sg.b.nm)), bands = nms.size > 1 ? new Map() : null;
  const seen = bands ? new Float32Array(MS * MS) : null, now = bands && WM ? new Float32Array(MS * MS) : null;
  const band = L2 => {
    if (!bands) return;
    const nm = L2[0].sg.b.nm, cur = WM ? WM.peek(now) : map;
    if (!bands.has(nm)) bands.set(nm, new Float32Array(MS * MS));
    const to = bands.get(nm);
    for (let i = 0; i < MS * MS; i++) { to[i] += cur[i] - seen[i]; seen[i] = cur[i]; }
  };
  // fringes finer than three of the map's pixels, somewhere two beams of one launch have their light: a point no longer
  // stands for its pixel there, and that launch's pixels are each the mean over their own area
  let fine = false;
  const fineIn = (L2, parts) => {
    if (L2.length < 2) return false;
    const A = [0, 0], B = [0, 0], turns = 2 * Math.PI / 3 / (2 * H / MS);
    for (const h2 of L2) for (const [a, b] of [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) {
      const u = clamp(h2.ly + a * (h2.st.wx || h2.st.w) / (h2.p || 1), cU - H, cU + H), v = clamp((h2.lz || 0) + b * (h2.st.wy || h2.st.w), cV - H, cV + H);
      for (let i = 0; i < parts.length; i++) for (let j = 0; j < i; j++) {
        mapSlopeTo(parts[i].D, u, v, A); mapSlopeTo(parts[j].D, u, v, B);
        if (Math.hypot(A[0] - B[0], A[1] - B[1]) > turns) return true;
      }
    }
    return false;
  };
  for (const [vk, L2] of vLaunches) {
    const base = String(vk).split('~')[0];
    if (xKey !== null && base !== xKey) { if (WM) WM.cross(cross); else flush(); }
    xKey = base;
    const parts = L2.map((h2, i) => ({ D: mapPart(h2, sYx, sYy), c: (L2.cs ? L2.cs[i] : 1) * h2.lw }));
    const mean = fineIn(L2, parts), half = H / MS, es = [], gs = [0, 0];
    fine = fine || mean;
    if (WM) { WM.launch(parts, cU, cV, H, L2 === domL, stokes, mean); band(L2); continue; }
    for (let jv = 0; jv < MS; jv++) {
      const v = cV + ((jv + 0.5) / MS * 2 - 1) * H;
      for (let iu = 0; iu < MS; iu++) {
        const u = cU + ((iu + 0.5) / MS * 2 - 1) * H;
        let sr = 0, si = 0, pr = 0, pi = 0, ii = 0, Xr = 0, Xi = 0;
        es.length = 0;
        for (const P of parts) {
          if (!mapFieldTo(P.D, u, v, e4)) continue;
          const c = P.c, e0 = c * e4[0], e1 = c * e4[1], e2 = c * e4[2], e3 = c * e4[3];
          Xr += e0 * sr + e1 * si + e2 * pr + e3 * pi; Xi += e1 * sr - e0 * si + e3 * pr - e2 * pi;
          sr += e0; si += e1; pr += e2; pi += e3;
          ii += e0 * e0 + e1 * e1 + e2 * e2 + e3 * e3;
          if (mean) { mapSlopeTo(P.D, u, v, gs); es.push([e0, e1, e2, e3, gs[0], gs[1]]); }
        }
        let Is = sr * sr + si * si, Ip = pr * pr + pi * pi, S2 = 2 * (pr * sr + pi * si), S3 = -2 * (pi * sr - pr * si);
        // (each pair's cross term as its mean over the pixel, by how far its phase runs across it)
        for (let i = 1; i < es.length; i++) for (let j = 0; j < i; j++) {
          const a = es[i], b = es[j], w = 2 * (1 - meanCos((a[4] - b[4]) * half) * meanCos((a[5] - b[5]) * half));
          Is -= w * (a[0] * b[0] + a[1] * b[1]); Ip -= w * (a[2] * b[2] + a[3] * b[3]);
          S2 -= w * (a[2] * b[0] + a[3] * b[1] + b[2] * a[0] + b[3] * a[1]); S3 += w * (a[3] * b[0] - a[2] * b[1] + b[3] * a[0] - b[2] * a[1]);
        }
        map[jv * MS + iu] += Is + Ip;
        inc[jv * MS + iu] += ii;
        xr[jv * MS + iu] += Xr; xi[jv * MS + iu] += Xi;
        stokes[0] += Is + Ip; stokes[1] += Ip - Is; stokes[2] += S2; stokes[3] += S3;
        if (es.length) pm.put(jv * MS + iu, Ip - Is, S2, S3, sr, si, pr, pi, L2 === domL);
        else pm.add(jv * MS + iu, sr, si, pr, pi, L2 === domL);
      }
    }
    band(L2);
  }
  if (WM) { WM.cross(cross); WM.end(map, inc, pm); }
  else flush();
  if (K > 1) {
    [map, inc, cross] = [map, inc, cross].map(A => binned(A, MN, K));
    if (bands) for (const [nm, A] of bands) bands.set(nm, binned(A, MN, K));
    pm = pm.binned(K);
  }
  // how much the fields added up to, and how deep the fringes run where the beams are
  let sC = 0, sI = 0, iMax = 0;
  for (let i = 0; i < MN * MN; i++) { sC += map[i]; sI += inc[i]; iMax = Math.max(iMax, inc[i]); }
  // fringe contrast point by point, from the cross terms over the powers' sum: the beams' own profile is not a fringe
  let vMax = 0;
  for (let i = 0; i < MN * MN; i++) if (inc[i] >= 0.05 * iMax) vMax = Math.max(vMax, Math.min(1, 2 * cross[i] / inc[i]));
  const dark = coherent && cancels(sC, sI);              // (beams that cancel all over it: no light, not the rounding of their sum)
  if (dark) { map.fill(0); if (bands) for (const b of bands.values()) b.fill(0); stokes.fill(0); sC = 0; }
  // (the parts of one beam, met on the same samples, from those: finer than the map's pixels, pairOnFace)
  let made = coherent && ![...vLaunches.values()].some(L2 => L2.cs) ? 0 : null;
  if (made !== null) for (const L2 of launches.values()) for (let i = 1; i < L2.length && made !== null; i++) for (let j = 0; j < i && made !== null; j++) {
    const q = pairOnFace(L2[i], L2[j], sYx * L2[i].sg.b.dx + sYy * L2[i].sg.b.dy);
    made = q === null ? null : made + 2 * q * L2[i].lw * L2[j].lw;
  }
  const allIn = made !== null ? hits.reduce((s, h2) => s + h2.st.power * segW(h2.sg) * h2.lw * h2.lw / h2.sg.repr, 0) : 0;
  const interference = coherent && sI > 0 ? (dark ? 0 : allIn > 0 ? Math.max(0, 1 + made / allIn) : sC / sI) : null;
  const visibility = coherent && iMax > 0 ? vMax : null;

  const tilt = Math.acos(Math.min(1, Math.abs(dom.p))) / deg;
  // The peak is all the light's at the brightest point: what arrives added as the map adds it (an unpolarised source's
  // two halves, other lines and lasers as powers, one launch's arrivals as fields). Looked for from each arrival's own
  // brightest point and the map's, and at the strongest arrival's (whose peak is known between its samples, where the
  // fields read here are taken straight from one to the next) counted against that arrival's own there
  let peakAll = peak * segW(sg) * dom.lw * dom.lw;
  if (hits.length > 1 + sibs.length) {
    const groups = [...vLaunches.values()].map(L2 => L2.map((h2, i) => ({ D: mapPart(h2, sYx, sYy), c: (L2.cs ? L2.cs[i] : 1) * h2.lw }))), own = [dom, ...sibs].map(h2 => [{ D: mapPart(h2, sYx, sYy), c: h2.lw }]);
    const at = (gs, u, v) => {
      let I = 0;
      for (const ps of gs) { let a0 = 0, a1 = 0, a2 = 0, a3 = 0; for (const P of ps) if (mapFieldTo(P.D, u, v, e4)) { a0 += P.c * e4[0]; a1 += P.c * e4[1]; a2 += P.c * e4[2]; a3 += P.c * e4[3]; } I += a0 * a0 + a1 * a1 + a2 * a2 + a3 * a3; }
      return I;
    };
    const uD = dom.ly + pkX / (dom.p || 1), vD = (dom.lz || 0) + pkY, I1 = at(own, uD, vD);
    const best = I1 > 0 ? peakAll * at(groups, uD, vD) / I1 : peakAll;
    const starts = hits.map(h2 => {
      if (h2 === dom) return [uD, vD];
      const F = h2.G; if (h2.sg.eng !== '2d') return [h2.ly, h2.lz || 0];
      let m = 0; for (let i = 1; i < F.N * F.N; i++) if (field2I(F, i) > field2I(F, m)) m = i;
      return [h2.ly + (m % F.N - F.N / 2) * F.ax.d / (h2.p || 1), (h2.lz || 0) + (Math.floor(m / F.N) - F.N / 2) * F.ay.d];
    });
    let im = 0; for (let i = 1; i < MN * MN; i++) if (map[i] > map[im]) im = i;
    starts.push([cU + ((im % MN + 0.5) / MN * 2 - 1) * H, cV + ((Math.floor(im / MN) + 0.5) / MN * 2 - 1) * H]);
    // the brightest start (where a pixel is a mean over its fringes, their crest nearest each, looked for across each pair's
    // own fringe), then steps of a map pixel, or of a quarter fringe if finer, halved while none is brighter
    let [u, v] = starts[0], I = at(groups, u, v), step = 2 * H / MN;
    const better = (a1, b1) => { const q = at(groups, a1, b1); if (q > I) { I = q; u = a1; v = b1; } };
    for (const [a1, b1] of starts) {
      better(a1, b1);
      if (fine) for (const ps of groups) for (let i = 1; i < ps.length; i++) for (let j = 0; j < i; j++) {
        const a = [0, 0], b = [0, 0]; mapSlopeTo(ps[i].D, a1, b1, a); mapSlopeTo(ps[j].D, a1, b1, b);
        const gx = a[0] - b[0], gy = a[1] - b[1], g = Math.hypot(gx, gy), P = 2 * Math.PI / g;
        if (!(P < 3 * 2 * H / MN)) continue;
        step = Math.min(step, P / 4);
        for (let k = -8; k <= 8; k++) better(a1 + gx / g * P * k / 16, b1 + gy / g * P * k / 16);
        // (and from crest to crest, by whole fringes, and along them)
        for (let m = Math.max(1, Math.round(H / 8 / P)); m >= 1; m = m > 1 ? m >> 1 : 0) for (let it = 0; it < 20; it++) {
          const was = I, u0 = u, v0 = v, d = m * P / g;
          better(u0 + gx * d, v0 + gy * d); better(u0 - gx * d, v0 - gy * d); better(u0 - gy * d, v0 + gx * d); better(u0 + gy * d, v0 - gx * d);
          if (I === was) break;
        }
      }
    }
    for (let s = step, it = 0; it < 400 && s > 2 * H / MN * 1e-3; it++) {
      let q = I, to = null;
      for (const [a1, b1] of [[s, 0], [-s, 0], [0, s], [0, -s]]) { const w = at(groups, u + a1, v + b1); if (w > q) { q = w; to = [u + a1, v + b1]; } }
      if (to) { [u, v] = to; I = q; } else s /= 2;
    }
    peakAll = Math.max(best, I);
  }
  if (dark) peakAll = 0;
  // one source's light arriving as its two polarisations, each a launch of its own and nothing else with it: its name
  const halves = new Set([...told].map(k => String(k).replace(/:q\d+/, ':q'))), unpol = told.size === 2 && halves.size === 1 && dom.sg.src ? dom.sg.src.name : null;
  // power arriving: each arrival's field power times its Jones power; where they
  // interfere, scaled by what the fields added up to on the map
  const powerInc = hits.reduce((s, h2) => s + h2.st.power * segW(h2.sg) * h2.lw * h2.lw / h2.sg.repr, 0);
  const power = interference === null ? powerInc : powerInc * interference;
  const Dout = {
    symmetric: sg.eng !== '2d', engine: sg.eng, NA, nm: sg.b.nm, airy, cutoff: shown[0], cutoffY: shown[1], mtfOpen, wEdge: edged,
    strehl: sibs.length ? null : strehlRatio(peak * calib, Iideal), ...(noStrehl ? { strehlLeft: true, strehlK: sibs.length ? null : peak * calib } : {}), peak: peakAll, ...(unpol ? { unpol } : {}), power, powerInc, interference, visibility, ...(dark ? { dark } : {}), fine,
    coherent, wx, wy, arrivals: once, launches: told.size, moments, tilt,
    laser: dom.sg.src ? { name: splitRoot(dom.sg.src).name, mW: PL } : null, lasers: new Set(hits.map(h2 => splitRoot(h2.sg.src).id)).size,
    stokes: stokes[0] > 0 ? stokes.map(v => v / stokes[0]) : null,
    dop: stokes[0] > 0 ? Math.hypot(stokes[1], stokes[2], stokes[3]) / stokes[0] : null,
    curved: !!el.R, steep: [...R.notes.steep], coarse: [...R.notes.coarse], full: [...(R.notes.full || [])], clipped: [...R.notes.clipped], cut: runLeftOut(R), fan: !!sg.b.fan,
    rho, psf, ee, freq, mtf, mtfY, cutX, cutY,
    mtf50: fall(mtf), mtf50Y: fall(mtfY),
    fwhm: fwhmX && fwhmY ? Math.sqrt(fwhmX * fwhmY) : null, fwhmX, fwhmY,
    ee50: radiusAt(0.5), ee80: radiusAt(0.8),
    map: { v: map, inc, n: MN, u0: cU - H, u1: cU + H, v0: cV - H, v1: cV + H, ...(bands ? { bands: [...bands].map(([nm, v]) => ({ nm, v })) } : {}) },
  };
  pm.done(Dout.map);
  // (a sweep's step for a screen whose Trap tab is not open: the trap, which only that tab shows, left for later,
  // popTrapOf; the figures marked trapLeft)
  if (el.trap && el.trap !== 'none') { if (opts && opts.noTrap) Dout.trapLeft = true; else Dout.trap = trapTry(el, R, dom, len); }
  vfApply(el, Dout, hits, vLaunches, R, sYx, sYy);
  return diffFns(Dout);
}
/* A screen's Strehl ratio put into figures made without it (opts.noStrehl: a sweep's steps, rendered ahead), from the
   same run or one like it; and from the ideal alone, worked out elsewhere (a worker: popStrehlIdeal there). */
function trapTry(el, R, dom, len) { try { return trapSolve(el, R, dom, len); } catch (err) { return { error: String(err && err.message || err) }; } }
/* A screen's trap put into figures made without it (opts.noTrap), from the same run or one like it */
export function popTrapOf(el, R) { const S = screenDom(el, R); return S ? trapTry(el, R, S.dom, S.len) : null; }
export function popTrapSet(D, T) { if (D && D.trapLeft) { if (T) D.trap = T; delete D.trapLeft; } return D; }
export function popStrehlIdeal(el, R) { const S = screenDom(el, R); return S ? strehlIdeal(S.dom.sg, S.len, R.beams) : 0; }
/* The same from the trace alone, where one beam only arrives at the screen: that beam is the strongest arrival whatever
   its field, so the ideal (a run of its own, the twin) needs no run of the real field first, and a second worker can be
   on it while the first carries the real one. null where several arrive (the real fields say which is strongest), or
   the twin's run does not hold the beam: then popStrehlIdeal, after a run. J: popScreenPrep's. */
export function popStrehlLone(el, J) {
  if (J.beams && J.beams.mean) return null;      // (light seen at its mean: a beam for every moment)
  const B = J.beams, a = el.angle * deg, nX = Math.cos(a), nY = Math.sin(a);
  let lone = -1, n = 0;
  B.forEach((b, i) => { if (b.endEl === el.id && b.dx * nX + b.dy * nY < 0 && J.keep.has(i)) { lone = i; n++; } });
  if (n !== 1) return null;
  const b = B[lone], src = J.srcs.find(e => e.id === b.src);
  if (!src) return null;
  const chain = new Set();
  for (let i = lone; i >= 0; i = B[i].parent) chain.add(i);
  // (the twin must be in its own run, as strehlIdeal would find it there: that run is kept, so asking costs it once)
  if (!popRun(B, [src], { keep: chain, paraxial: true }).segs.some(s2 => s2.i === lone)) return null;
  return strehlIdeal({ i: lone, src }, b.len3 || b.len, B);
}
/* The ratio itself: at most 1 by what it means. The light's peak and the ideal are two sums over the grid, which agree
   to a part in a thousand or so where the light is as good as perfect: that much over is 1; more would be a fault, and
   is left to be seen. */
const strehlRatio = (K, Iideal) => { if (!(Iideal > 0) || K === null || K === undefined) return null; const s = K / Iideal; return s > 1 && s < 1.003 ? 1 : s; };
export function popStrehlSet(D, Iideal) {
  if (!D || !D.strehlLeft) return D;
  D.strehl = strehlRatio(D.strehlK, Iideal);
  delete D.strehlLeft; delete D.strehlK;
  return D;
}
export const popStrehlFill = (el, R, D) => (D && D.strehlLeft ? popStrehlSet(D, popStrehlIdeal(el, R)) : D);
/* A screen's MTF at any frequency, from its sampled curves: nothing past the cut-off or past where the curve has died
   away, and null where the grid could not follow it so far. Kept apart from the figures, so they can come back from
   the field worker as plain data and get these again. */
export function diffFns(D) {
  if (!D) return D;
  const at = (ys, nu, cut) => {
    const freq = D.freq, fmax = freq[freq.length - 1];
    if (nu <= 0) return 1;
    if (cut && nu >= cut) return 0;
    if (nu > fmax) return D.mtfOpen ? null : 0;
    const x = nu / fmax * (freq.length - 1), i = Math.min(freq.length - 2, Math.floor(x));
    return ys[i] + (ys[i + 1] - ys[i]) * (x - i);
  };
  D.mtfAt = nu => at(D.mtf, nu, D.cutoff); D.mtfAtY = nu => at(D.mtfY, nu, D.cutoffY);
  return D;
}

/* What segFieldAt reads of an arrival, laid out for a screen's map, which asks for it at every pixel: the numbers
   segFieldAt keeps in its closure. mapFieldTo is segFieldAt's reading written into o with nothing made on the way, and
   with one sine and cosine (sinCosTo) and a plain root for the radius, so the compiled loop (screen_map) can give the
   same bits; the two readings agree to the last digit or two. */
export function mapPart(h2, sYx, sYy) {
  const G = h2.Gm || h2.G, two = h2.sg.eng === '2d', k = 2 * Math.PI * G.n / G.lam0, b = h2.sg.b, cz = sYx * b.dx + sYy * b.dy;
  const hx = h2.vs ? 1 / Math.sqrt(1 + h2.vs * h2.vs) : 1;
  return { two, k, cz, ...(two ? { x: null, re: G.re, im: G.im } : popFine(G)), re2: two ? G.re2 || null : null, im2: two ? G.im2 || null : null,
    N: two ? G.N : 0, dx: two ? G.ax.d : 1, dy: two ? G.ay.d : 1,
    bR: two ? 0 : (G.sphere ? -k / (2 * G.z) : 0), bx: two ? (popInside(G.ax.z, G.ax.zR) ? 0 : -k / (2 * G.ax.z)) : 0, by: two ? (popInside(G.ay.z, G.ay.zR) ? 0 : -k / (2 * G.ay.z)) : 0,
    J: popJ(b), g: b.par ? -1 : 1, ly: h2.ly, lz: h2.lz || 0, tip: h2.vs ? 1 : 0, hx, ez: (h2.vs || 0) * hx, lcz: h2.ldy3 || cz, p: h2.p };
}
/* a map of n K by n K points as n by n, each the mean of its K by K */
export function binned(A, n, K) {
  const out = new Float32Array(n * n), W = n * K;
  for (let j = 0; j < W; j++) { const q = Math.floor(j / K) * n; for (let i = 0; i < n; i++) for (let k = 0; k < K; k++) out[q + i] += A[j * W + i * K + k]; }
  for (let i = 0; i < out.length; i++) out[i] /= K * K;
  return out;
}
const mapSC = [0, 0];
/* the mean of cos(q + x t) over -1 < t < 1, over cos q (the kernel's own steps) */
const meanCos = x => { if (x < 1e-4 && x > -1e-4) return 1; sinCosTo(x, mapSC); return mapSC[0] / x; };
/* how fast an arrival's phase runs at (u, v) along the screen and up it, radians per mm: the steep part of what mapFieldTo turns by */
export function mapSlopeTo(D, u, v, o) {
  const s = u - D.ly, dv = v - D.lz, x = s * D.p, y = D.tip ? D.hx * dv - D.ez * D.lcz * s : dv, bx = D.two ? D.bx : D.bR, by = D.two ? D.by : D.bR;
  if (D.tip) { o[0] = -D.k * D.cz * D.hx + 2 * bx * x * D.p - 2 * by * y * D.ez * D.lcz; o[1] = -D.k * D.ez + 2 * by * y * D.hx; }
  else { o[0] = -D.k * D.cz + 2 * bx * x * D.p; o[1] = 2 * by * y; }
}
export function mapFieldTo(D, u, v, o) {
  const s = u - D.ly, dv = v - D.lz, x = s * D.p, y = D.tip ? D.hx * dv - D.ez * D.lcz * s : dv;
  let ph = D.tip ? -D.k * (s * D.cz * D.hx + dv * D.ez) : -D.k * s * D.cz;
  const J = D.J;
  if (D.two) {
    const N = D.N, fx = x / D.dx + N / 2, fy = y / D.dy + N / 2, i0 = Math.floor(fx), j0 = Math.floor(fy);
    if (i0 < 0 || j0 < 0 || i0 >= N - 1 || j0 >= N - 1) return false;
    const tx = fx - i0, ty = fy - j0, q = j0 * N + i0;
    const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
    ph += D.bx * x * x + D.by * y * y;
    sinCosTo(ph, mapSC);
    const sn = mapSC[0], c = mapSC[1], RE = D.re, IM = D.im;
    const a = w00 * RE[q] + w10 * RE[q + 1] + w01 * RE[q + N] + w11 * RE[q + N + 1], b = w00 * IM[q] + w10 * IM[q + 1] + w01 * IM[q + N] + w11 * IM[q + N + 1];
    const S0 = a * c - b * sn, S1 = a * sn + b * c;
    if (!D.re2) { o[0] = S0 * J[0] - S1 * J[1]; o[1] = S0 * J[1] + S1 * J[0]; o[2] = S0 * J[2] - S1 * J[3]; o[3] = S0 * J[3] + S1 * J[2]; return true; }
    const R2 = D.re2, I2 = D.im2;
    const a2 = w00 * R2[q] + w10 * R2[q + 1] + w01 * R2[q + N] + w11 * R2[q + N + 1], b2 = w00 * I2[q] + w10 * I2[q + 1] + w01 * I2[q + N] + w11 * I2[q + N + 1];
    o[0] = S0; o[1] = S1; o[2] = D.g * (a2 * c - b2 * sn); o[3] = D.g * (a2 * sn + b2 * c);
    return true;
  }
  const r = D.x, n = r.length, q = Math.sqrt(x * x + y * y);
  let ur = 0, ui = 0;
  if (q <= r[0]) { ur = D.re[0]; ui = D.im[0]; }
  else if (q < r[n - 1]) {
    let lo = D.seat | 0, hi = lo + 1;
    if (!(hi < n && r[lo] <= q && q < r[hi])) {
      lo = 0; hi = n - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (r[mid] <= q) lo = mid; else hi = mid; }
      D.seat = lo;
    }
    const t = (q - r[lo]) / (r[hi] - r[lo]);
    ur = D.re[lo] + (D.re[hi] - D.re[lo]) * t; ui = D.im[lo] + (D.im[hi] - D.im[lo]) * t;
  } else return false;
  ph += D.bR * q * q;
  sinCosTo(ph, mapSC);
  const sn = mapSC[0], c = mapSC[1], er = ur * c - ui * sn, ei = ur * sn + ui * c;
  o[0] = er * J[0] - ei * J[1]; o[1] = er * J[1] + ei * J[0]; o[2] = er * J[2] - ei * J[3]; o[3] = er * J[3] + ei * J[2];
  return true;
}

/* The piece of a 2D arrival a mode of a face reads: near, how far from the face's centre it reaches; where that is no more than
   48 samples across, the field there from its own series (field2Piece). A wider mode has samples enough within it */
const pieces = new WeakMap();
function pieceNear(h2, near) {
  const G = h2.G, hx = near * Math.abs(h2.p), hy = near * Math.sqrt(1 + (h2.vs || 0) ** 2), xc = -h2.ly * h2.p, yc = -(h2.lz || 0);
  const m = Math.max(hx / G.ax.d, hy / G.ay.d);
  if (!(m <= 24)) return null;
  let K = pieces.get(G);
  const key = [xc, yc, hx, hy].join();
  if (!K || K.key !== key) pieces.set(G, K = { key, xc, yc, hx, hy, P: field2Piece(G, xc, yc, 4 * Math.ceil(m) + 12) });
  return K;
}
/* What two arrivals of one launch make with each other over a face, the real part of the sum of conj(E1) . E2, from the
   fields' own samples where the two are on the same ones: the parts of a beam a rim or an edge has divided, gone the same
   way, which come to the face together. Their edges are as fine as the samples, and a grid that reads the fields between them
   finds light where the two cancel. weigh(u, v, half a cell across, half a cell up): how much of a cell counts (none given: all
   of it). Null where they are not on the same samples */
export function pairOnFace(h1, h2, cz, weigh) {
  const A = h1.G, B = h2.G, like = (a, b) => Math.abs((a || 0) - (b || 0)) <= 1e-9 * (Math.abs(a || 0) + Math.abs(b || 0)) + 1e-12;
  if (h1.sg.eng !== '2d' || h2.sg.eng !== '2d' || !A.re2 || !B.re2 || A.N !== B.N || !like(A.ax.d, B.ax.d) || !like(A.ay.d, B.ay.d) || A.ax.sub || A.ay.sub || B.ax.sub || B.ay.sub) return null;
  if (!['ly', 'lz', 'p', 'vs', 'ldy3'].every(k => like(h1[k], h2[k])) || !['dx', 'dy', 'par'].every(k => like(h1.sg.b[k], h2.sg.b[k]))) return null;
  const N = A.N, dx = A.ax.d, dy = A.ay.d, k = 2 * Math.PI * A.n / A.lam0, ref = st => popInside(st.z, st.zR) ? 0 : -k / (2 * st.z);
  const bx = ref(B.ax) - ref(A.ax), by = ref(B.ay) - ref(A.ay), vs = h1.vs || 0, hx = 1 / Math.sqrt(1 + vs * vs), ez = vs * hx, p = h1.p || 1, L = h1.ldy3 || cz, hu = Math.abs(dx / p) / 2, hv = dy / hx / 2;
  let S = 0;
  for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o++) {
    const re = A.re[o] * B.re[o] + A.im[o] * B.im[o] + A.re2[o] * B.re2[o] + A.im2[o] * B.im2[o], im = A.re[o] * B.im[o] - A.im[o] * B.re[o] + A.re2[o] * B.im2[o] - A.im2[o] * B.re2[o];
    if (!re && !im) continue;
    const x = (i - N / 2) * dx, y = (j - N / 2) * dy, ph = bx * x * x + by * y * y, w = weigh ? weigh(h1.ly + x / p, (h1.lz || 0) + (y + ez * L * x / p) / hx, hu, hv) : 1;
    if (w) S += w * (ph ? re * Math.cos(ph) - im * Math.sin(ph) : re);
  }
  return S * dx * dy / Math.sqrt(h1.sg.repr * h2.sg.repr);
}
/* One arrival's complex field at a point on a screen or diode (u along it, v out of the
   plane), as [s re, s im, p re, p im], p with its parity sign: from the field's own
   components on the 2D engine, from the profile and the Jones vector on the round one */
export function segFieldAt(h2, sYx, sYy, near) {
  const G2 = h2.G, two = h2.sg.eng === '2d', k = 2 * Math.PI * G2.n / G2.lam0, b = h2.sg.b;
  const cz = sYx * b.dx + sYy * b.dy;                    // how far along the beam a step along the screen goes
  const S1 = two ? null : popFine(G2), r = S1 && S1.x, P2 = two && near ? pieceNear(h2, near) : null;
  const bR = two ? 0 : (G2.sphere ? -k / (2 * G2.z) : 0);
  const bx = two ? (popInside(G2.ax.z, G2.ax.zR) ? 0 : -k / (2 * G2.ax.z)) : 0;
  const by = two ? (popInside(G2.ay.z, G2.ay.zR) ? 0 : -k / (2 * G2.ay.z)) : 0;
  // as [s re, s im, p re, p im], p with its parity sign: from the field's own components on
  // the 2D engine, from the profile and the Jones vector on the round one
  const J = popJ(b), g = b.par ? -1 : 1;
  return (u, v) => {
    // off the plane: from where it landed up the face, its footprint stretched up a face it meets sloped
    const s = u - h2.ly, dv = v - (h2.lz || 0), hx = h2.vs ? 1 / Math.sqrt(1 + h2.vs * h2.vs) : 1, ez = (h2.vs || 0) * hx;
    const x = s * h2.p, y = h2.vs ? hx * dv - ez * (h2.ldy3 || cz) * s : dv;
    let ur = 0, ui = 0, ph = h2.vs ? -k * (s * cz * hx + dv * ez) : -k * s * cz;
    if (two) {
      const fx = x / G2.ax.d + G2.N / 2, fy = y / G2.ay.d + G2.N / 2, i0 = Math.floor(fx), j0 = Math.floor(fy);
      if (i0 < 0 || j0 < 0 || i0 >= G2.N - 1 || j0 >= G2.N - 1) return null;
      const tx = fx - i0, ty = fy - j0, o = j0 * G2.N + i0, N2 = G2.N;
      const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
      const px = P2 && Math.abs(x - P2.xc) <= P2.hx && Math.abs(y - P2.yc) <= P2.hy ? P2.P : null;
      // (as a mode takes it, by the field's own series; behind a slit, from more samples than the four about it, fieldNear;
      // else by straight lines between the samples, as a screen's map does)
      const bl = near || G2.ax.sub || G2.ay.sub ? (R, I) => px ? interpL(px, x - P2.xc, y - P2.yc, px[R], px[I]) : interpL(G2, x, y, G2[R], G2[I])
        : (R, I) => [R, I].map(k => { const A = G2[k]; return w00 * A[o] + w10 * A[o + 1] + w01 * A[o + N2] + w11 * A[o + N2 + 1]; });
      ph += bx * x * x + by * y * y;
      const c = Math.cos(ph), sn = Math.sin(ph), rot = (a, b2) => [a * c - b2 * sn, a * sn + b2 * c];
      const S = rot(...bl('re', 'im'));
      if (!G2.re2) return [S[0] * J[0] - S[1] * J[1], S[0] * J[1] + S[1] * J[0], S[0] * J[2] - S[1] * J[3], S[0] * J[3] + S[1] * J[2]];
      const P = rot(...bl('re2', 'im2'));
      return [S[0], S[1], g * P[0], g * P[1]];
    } else {
      const q = Math.hypot(x, y);
      if (q <= r[0]) { ur = S1.re[0]; ui = S1.im[0]; }
      else if (q < r[r.length - 1]) {
        let lo = 0, hi = r.length - 1;
        while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (r[mid] <= q) lo = mid; else hi = mid; }
        const t = (q - r[lo]) / (r[hi] - r[lo]);
        ur = S1.re[lo] + (S1.re[hi] - S1.re[lo]) * t; ui = S1.im[lo] + (S1.im[hi] - S1.im[lo]) * t;
      } else return null;
      ph += bR * q * q;
    }
    const c = Math.cos(ph), sn = Math.sin(ph), er = ur * c - ui * sn, ei = ur * sn + ui * c;
    return [er * J[0] - ei * J[1], er * J[1] + ei * J[0], er * J[2] - ei * J[3], er * J[3] + ei * J[2]];
  };
}

