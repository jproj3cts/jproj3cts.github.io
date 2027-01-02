import { isLedChip } from '../core/led-chip.js';
import { project } from '../state/project.js';
import { diodesOf, facesOf, isPair, pairK } from '../core/det-pair.js';
import { viewTime } from '../state/clock.js';
import { atMoment } from './travel.js';
import { pdArea, pdGain, pdLimit } from '../core/pd-model.js';
import { BEAM_Z } from '../core/constants.js';
import { detHoused } from '../core/det-housing.js';
import { clamp } from '../../../shared/core/limits.js';
import { C_NM_GHZ, responsivity, rfBeam } from '../core/rf.js';
import { HORN_FIELDS } from '../core/horns.js';
import { cohGamma, cohModes, lagOf, splitRoot } from '../core/coherence.js';
import { m2Of } from '../core/pulses.js';
import { beamAt, fanFromGauss, m2Env, srcModes } from '../core/beams-hom.js';
import { beamOn, benchNms, getEl, lightMode } from '../state/elements.js';
import { frame, toLocal, toLocalDir, toWorld } from '../core/mask.js';
import { beamTurn, sameLine } from './beam-cut.js';
import { addField, addWhole, cellsIn, cellsLit, cutBoth, roundCut, roundShare, feetOf, footAdd, footHas, footKept } from './face-sum.js';
import { beamAmp, beamCut, cutBy, lastTrace, polFrame, rayShares, rollFrame, throughShare, tipFrame, traceIsBench, traceStoreOn, traceBeingMade, zOf, sourceMw } from './trace.js';
import { beamFrame } from './phase-screen.js';
import { QEig, QRot, beamQ, beamQM, cavEventABCD, ccInv, mfree, qThrough } from './cavity.js';
import { gaussCavities } from './gauss-cavity.js';
import { STUDY } from '../core/study.js';
import { answersGen, answersLate, detectorFieldResult, faceFieldResult, throughCavity, viaCavity } from './pd-cavity.js';
import { segFieldAt } from './diffraction.js';
import { popJ } from './beam-tree.js';
import { cdft } from './field2d.js';
import { cancels, deg } from '../core/maths.js';

/* ---------- Fibres and photodetectors: the field that reaches their face ----------
   A fibre takes in the overlap of the arriving field with its own mode; a photodiode takes
   all of |E|^2 over its active area. Both are worked out from the Gaussian beams that arrive,
   rebuilt on the face: each branch's q in the bench plane (from the tracer) and out of it
   (carried along its branch by the same matrices the cavities use), where it lands, its
   tilt and its optical path. Branches of one launch add as fields, so a Michelson's output
   diode sees its fringe; separate launches add as powers. Ray fans reaching a detector count
   ray by ray instead. */
/* Marcuse's fit for a step-index fibre's fundamental mode: its 1/e^2 radius from the core
   radius a and V = 2 pi a NA / lambda */
export function fibreMode(coreUm, na, nm) {
  const a = coreUm / 2, V = 2 * Math.PI * a * na / (nm / 1000);
  return { w: 1e-3 * a * (0.65 + 1.619 * Math.pow(V, -1.5) + 2.879 * Math.pow(V, -6)), V };
}
/* the other way round, for a mode field diameter off a datasheet: the NA that gives a core that mode at a wavelength, { na },
   or { least } or { most }, the narrowest or widest it can hold. The core is kept, as with it kept one NA alone does it (the
   mode narrows steadily as the NA grows); with the NA kept two cores would do, or none. V from 0.8, where the fit starts */
export function naForMode(coreUm, mfdUm, nm) {
  const nmV = 2 * Math.PI * (coreUm / 2) / (nm / 1000), mfd = na => 2e3 * fibreMode(coreUm, na, nm).w;
  let lo = Math.max(0.01, 0.8 / nmV), hi = 0.9;
  if (lo >= hi || mfdUm > mfd(lo) * (1 + 1e-9)) return { most: mfd(Math.min(lo, hi)) };
  if (mfdUm < mfd(hi) * (1 - 1e-9)) return { least: mfd(hi) };
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (mfd(m) > mfdUm) lo = m; else hi = m; }
  return { na: +((lo + hi) / 2).toPrecision(7) };
}
/* the mode a single-mode tip sends out and takes in by, its 1/e^2 radius at the face, mm: the fibre's own, or with a collimating
   lens of focal length f, the collimated beam it makes, lambda f / (pi w), its waist taken on the lens (its Rayleigh range is
   metres against the lens's millimetres) */
export const tipModeW = (tip, nm) => { const w = fibreMode(tip.core, tip.na, nm).w; return tip.coll > 0 ? nm * 1e-6 * tip.coll / (Math.PI * w) : w; };
/* a source launched from a fibre: its beam is the fibre's mode, waist on the tip */
export function applyFibre(src) {
  if (!src.fibre) return;
  src.gauss = true; src.w0 = fibreMode(src.fibre.core, src.fibre.na, src.wavelength).w; src.z0 = 0; src.m2 = 1; src.tem = 'gauss';
  fanFromGauss(src); fanFromFibre(src);
}
/* Light leaving a fibre's end starts at the mode's waist, a few microns across, so its rays are
   drawn as they spread in the far field: from the core, out to the beam's 1/e^2 angle,
   lambda/(pi w0) for one mode (times M^2), the NA for a filled multimode core */
export function fanFromFibre(src, na) {
  const th = na ? Math.asin(Math.min(na, 0.99)) : Math.atan(src.wavelength * 1e-6 * m2Of(src) / (Math.PI * src.w0));
  src.divergence = clamp(2 * th / deg, -179, 179);
}
/* the same for the field's readouts: where above or below the centre it lands (lz), its slope up the
   face and its way along it; a tipped or rolled face takes its place and its tilt across from it too */
export function arrival3(el, b) {
  if (!(el.z !== undefined || el.tip || el.roll || b.z0 !== undefined && b.z0 !== BEAM_Z || b.uz || b.d3)) return {};
  const H = faceHit(el, b);
  return Object.assign({ lz: H.v0, vs: H.vs, ldy3: H.ldy }, el.tip || el.roll ? { ly: H.u0, p: H.ldx } : {});
}
/* Where a beam segment lands on a part's face and how it meets it: u0 across the face, v0 up
   it, from its centre; (ldx, ldy) its way in the plane against the face's normal and along it,
   and vs its slope up the face. A face tipped or rolled out of the plane is taken in its own
   frame (see intersectTip) */
function faceHit(el, b) {
  const f = frame(el);
  let [lx, u0] = toLocal(f, b.x0 + b.dx * b.len, b.y0 + b.dy * b.len);
  let v0 = b.z0 !== undefined ? b.z0 + (b.d3 ? b.d3[2] * b.len3 : (b.uz || 0) * b.len) - zOf(el) : 0, vs = b.uz || 0;
  let [ldx, ldy] = toLocalDir(f, b.dx, b.dy);
  if (el.tip || el.roll) {
    const F = { tip: (el.tip || 0) * deg, roll: (el.roll || 0) * deg };
    const D = b.d3 ? [...toLocalDir(f, b.d3[0], b.d3[1]), b.d3[2]] : [ldx, ldy, vs], dl = Math.hypot(D[0], D[1], D[2]);
    const [, qz0] = tipFrame(F, lx, v0), [ex, ez0] = tipFrame(F, D[0] / dl, D[2] / dl);
    [u0, v0] = rollFrame(F, u0, qz0);
    const [ey, ez] = rollFrame(F, D[1] / dl, ez0), hx = Math.hypot(ex, ey);
    ldx = ex / hx; ldy = ey / hx; vs = ez / hx;
  }
  return { u0, v0, ldx, ldy, vs };
}
/* (Kept for the trace it was read from and the face as it stands: a network asks for a tip's arrivals to tell
   whether it must be solved again, then again to solve it, and each readout asks once more; with a spectrum in
   slices and a beam of modes that was the larger part of a trace.) */
const FACE_ARRIVALS = new WeakMap();
/* a face's arrivals set by hand, for what is read of it meanwhile (engines/steady.js: those of every moment of its drives'
   cycle); hands back what lets go of them */
let handArrivals = null;
/* what ends the family of a beam's or a ray's light with the moment it is of, where light of several moments is read at once.
   Moments add as powers; how deep the fringes run is of them all together: the cross terms added as they turn (MOMENT) */
export const MOMENT = '\u0001t', ofMoment = k => { const i = k.lastIndexOf(MOMENT); return i < 0 ? null : k.slice(0, i); };
export function arrivalsAre(el, arr) { const was = handArrivals; handArrivals = arr && { id: el.id, arr }; return () => { handArrivals = was; }; }
export function faceArrivals(el) {
  if (handArrivals && handArrivals.id === el.id) return handArrivals.arr;
  if (lightMode() === 'field' && readsFaceField(el)) return fieldArrivals(el) || [];
  const B = lastTrace.beams;
  if (!B) return faceArrivalsOf(el);
  let M = FACE_ARRIVALS.get(B);
  if (!M) FACE_ARRIVALS.set(B, M = new Map());
  const k = el.id + '|' + B.length + '|' + JSON.stringify([el.x, el.y, el.z, el.angle, el.tip, el.roll, el.length, el.core, el.na, el.mm, el.coll, el.type]);
  if (M.has(k)) return M.get(k);
  const out = faceArrivalsOf(el);
  // (a trace that may come round again, a sweep's: only what is read with the parts where it has them, traceIsBench; the
  // stops on the way are the parts' own)
  if (!traceStoreOn() || traceBeingMade() || traceIsBench()) M.set(k, out);
  return out;
}
function faceArrivalsOf(el) {
  const B = lastTrace.beams || [], out = [], f = frame(el);
  B.forEach((b, i) => {
    if (b.endEl !== el.id || b.fan || b.dx * f.c + b.dy * f.s >= 0) return;
    const n = out.length;
    beamArrivals(el, B, i, b, out);
    out.splice(n, Infinity, ...out.slice(n).map(gouyRun));
    heldArrivals(B, i, out, n);
  });
  return out;
}
/* an arrival with its Gouy phase as it built up along its way, what arg(q) jumped by at the parts it passed taken out (gj):
   a pass of a cavity has met the cavity's curved mirrors once more than the pass before, so passes do not share those
   jumps, and it is the Gouy phase that puts a cavity's modes where they are; nor do an interferometer's two arms, a lens
   in one of them */
export function gouyRun(A) {
  if (!A.gj) return A;
  const turn = (v, p) => { const c = Math.cos(p), s = Math.sin(p); return v.flatMap((_, q) => (q % 2 ? [] : [v[q] * c + v[q + 1] * s, v[q + 1] * c - v[q] * s])); }, gy = A.gj - A.gx, o = Object.assign({}, A, { J: turn(A.J, A.gj / 2), gj: 0, gx: 0 });
  // (a higher mode's part m, n has m and n times them too, unless its own frame's sum has them already: beamQM)
  if (A.comps && !A.QM) o.comps = A.comps.map(([m, n, a, b]) => { const p = m * A.gx + n * gy, c = Math.cos(p), s = Math.sin(p); return [m, n, a * c - b * s, b * c + a * s]; });
  return o;
}
/* Light that came by way of a cavity: each pass the tracer followed counts for what the steady state makes of it
   (engines/gauss-cavity.js), its amplitude weighted, for the arrivals of out from n on (beam i's, one a mode of its source) */
function heldArrivals(B, i, out, n) {
  const K = gaussCavities(B), got = K && out.length > n ? out.splice(n).map((A, k) => [A, K.held(i, k)]) : null;
  if (!got) return;
  const pass = K.cutPass(i);
  for (const [A, H] of got) {
    // (a cavity whose light is cut on its way has no steady state here: its passes, no longer the Gaussian they were, stand
    // for their powers. Passes cut alike after they left a solved loop are one light still, and add as fields)
    if (pass && A.clip) A.coh += pass;
    if (!H) { out.push(A); continue; }
    // (the face's field takes J conjugated: arrivalField)
    for (const h of H) out.push(Object.assign({}, A, { J: [0, 2].flatMap(q => [A.J[q] * h.w[0] + A.J[q + 1] * h.w[1], A.J[q + 1] * h.w[0] - A.J[q] * h.w[1]]), coh: A.coh + h.inc, gpl: A.gpl - h.back }));
  }
}
/* beam i of the trace as it lands on a face: b is the beam itself, or the beam cut short where a face that is not
   a part stands in it (beamFieldAt) */
function beamArrivals(el, B, i, b, out) {
  {
    const src = getEl(b.src);
    if (!src || !beamOn(src)) return;
    const lam0 = b.nm * 1e-6;
    const chain = [];
    for (let j = i; j >= 0; j = B[j].parent) chain.push(j);
    chain.reverse();
    const r0 = B[chain[0]];
    let qy = [r0.qr / r0.n, r0.qi / r0.n];
    // gj: what arg(q) jumps by at the parts the beam has passed, across and up, added up along its way. A beam's Gouy
    // phase builds up only as it travels; the field below writes it as arg(q) at the face, which holds these jumps too (a lens
    // changes q at once and the phase not at all). A face is given its light with them taken out (gouyRun), for what reaches
    // it by two ways may not have passed the same parts; light that leaves the beam part way (a particle's scattered light)
    // is set against the beam by its own (scatOnDisc)
    let gj = 0, gx = 0, qyOk = true;
    const arg = q => Math.atan2(q[1], q[0]), ups = [];
    for (let c = 0; c < chain.length; c++) {
      const bb = c === chain.length - 1 ? b : B[chain[c]];
      if (c > 0) {
        const pb = B[chain[c - 1]], jx = arg([bb.qr / bb.n, bb.qi / bb.n]) - arg([(pb.qr + (pb.len3 || pb.len)) / pb.n, pb.qi / pb.n]);
        let jy = jx;
        if (qy) { const m = cavEventABCD(bb.ev, lam0), q2 = m ? qThrough(m.y, qy) : null; if (q2 && qyOk) jy = arg(q2) - arg(qy); qy = q2; }
        if (!qy) qyOk = false;
        gj += jx + jy; gx += jx;
      }
      const up = qy;
      if (qy) qy = qThrough(mfree(bb.len3 || bb.len, bb.n), qy);
      ups.push(qy && [up, qy]);              // (its parameter up the beam at the start and the end of each leg, for beamCuts)
    }
    const bL = b.len3 || b.len;                    // along the beam: in 3D, for a leg that rises
    const qx = [(b.qr + bL) / b.n, b.qi / b.n];
    const { u0, v0, ldx, ldy, vs } = faceHit(el, b);
    // a branch of a beam split at an element's edge: a Gaussian here can only stand for its share
    // of the power, and the parts do not add as whole Gaussians (the diffracted field has their shapes): the parts of one
    // split are told apart by what sent each its way (cutName). Light that comes by two ways cut alike, or cut on one and
    // not on the other, is one light still, and adds as fields: round a loop both ways, past the same rims
    const jj = b.J.reduce((a2, v) => a2 + v * v, 0), share = jj > 0 ? b.w / jj : 1;
    const split = share < 0.999;
    // the cuts it took on its straight way here, each an iris, a housing's bore or the edge of a part it went past: kept
    // as masks on its field, the cut's shadow carried along the beam (the face's point is where the beam's own width
    // scales it to at the cut), and their shares taken back out of its power, so the light that lands is cut once, to the
    // cut's shape, and not also spread over the whole Gaussian (a detector behind an iris of its own size reading the
    // share through it twice). Not on a tipped face
    const cuts = split ? beamCuts(el, B, chain, b, lam0, ups) : null;
    // a beam whose axes were turned on its way: its whole Q (see beamQ), and its own jumps; a higher-order one's Gouy phases
    // are gathered as they build up already (beamQM)
    const QG = beamQ(B, i, lam0);
    const A = { b, src, lam0, qx, qy: qy || qx, ...(QG ? { Q: QG } : {}), u0, v0, vs, ldx, ldy, gj: QG ? QG.gj : gj, gx, J: split ? b.J.map(v => v * Math.sqrt(share)) : b.J, ...(cuts ? { cut: cuts.open } : {}), coh: split ? b.coh + cutName(B, chain) : b.coh, ...(split ? { clip: true } : {}), opl: (b.opl || 0) + b.n * bL, gpl: (b.gpl || 0) + (b.ng || b.n) * bL, lag: lagOf(src), nm: b.nm, fo: b.fo || 0 };
    // cut to its shadows, its power is what it had before them (less what else it lost on the way): the cuts' shares put
    // back, the shadows taking them out again where it lands; and where it can land, the shadows' extent, so a face's
    // grid is spent on the light and not on the dark round a small hole's
    if (cuts) {
      A.J = b.J.map(v => v * Math.sqrt(Math.min(1, share / cuts.kept)));
      const W = cuts.box ? cuts.box : cutBox(A);
      if (!W) return;
      A.cutBox = W; A.cutPx = Math.min(W[1] - W[0], W[3] - W[2]) / 128;
      A.kept = Math.min(1, cuts.kept);
      if (cuts.amp) A.amp = cuts.amp;
    }
    // a beam of M^2 above 1: its Hermite-Gauss modes, each a launch of its own; a higher-order
    // mode, its coherent sum of them
    const modes = srcModes(src);
    // the modes' amplitudes are given on the launch plane (as the field engine takes them); here
    // each mode's Gouy phase is counted from the waist, so the launch plane's is put in first
    const g0 = Math.atan2(r0.qi, r0.qr), launch = c => c.map(([m, n, a2, b2]) => { const p = (m + n) * g0, cs = Math.cos(p), sn = Math.sin(p); return [m, n, a2 * cs - b2 * sn, a2 * sn + b2 * cs]; });
    // a higher-order beam through parts that turn or treat its axes apart: its modes along its way (see beamQM)
    const withModes = (A2, c0) => { const c = launch(c0), QM = beamQM(B, i, lam0, c, (src.roll || 0) * deg); return QM ? Object.assign(A2, { comps: QM.comps, QM, gj: 0, gx: 0 }) : Object.assign(A2, { comps: c, gj, gx }); };
    if (modes.length === 1) out.push(modes[0].c.length === 1 && !modes[0].c[0][0] && !modes[0].c[0][1] && !src.roll ? A : withModes(A, modes[0].c));
    else modes.forEach(({ w, c }, k) => out.push(withModes(Object.assign({}, A, { J: b.J.map(v => v * Math.sqrt(w)), coh: b.coh + '#m' + k }), c)));
  }
}
/* the share of a beam that got past the part between two of its segments, where that part cuts it: a rim, a stop, an
   edge or a mask of any shape (graded) */
function cutShare(seg, prev) {
  const ev = seg.ev, s = ev && ev.surf, fn = ev && ev.kind === 'mask' && s ? s.maskFn : null, graded = !!fn && !(fn.amp && fn.constA != null);      // (one amplitude all over is no shape)
  return { graded, sh: ev && ev.cut !== undefined ? ev.cut : ev && (ev.kind === 'iris' || ev.bypass || graded) && prev.w > 0 ? seg.w / prev.w : 1 };
}
/* what tells a branch of a split beam from the others of the same split: the parts it went past, and the face of a body or
   the ring of a face it came by, whatever the order it met them in; '' for the light that went through them all, the beam
   itself less what the edges took. The larger part of a beam that meets two faces of a body is the beam itself: only what
   another face took of it is named by that face */
function cutName(B, chain) {
  const on = new Set(), r = v => (+v).toFixed(6);
  for (let c = 1; c < chain.length; c++) {
    const ev = B[chain[c]].ev, s = ev && ev.surf;
    if (!ev) continue;
    if (ev.bypass) on.add('past ' + ev.el);
    else if (s && s.onFace && ev.cut <= 0.5) on.add('face ' + ev.el + ' ' + [s.f.ox, s.f.oy, s.f.c, s.f.s].map(r));
    else if (s && s.ringIn !== undefined) on.add('ring ' + ev.el + ' ' + r(s.ringIn));
  }
  return on.size ? '#split ' + [...on].sort().join('|') : '';
}
/* was a Gaussian beam that reaches a part cut by a hundredth or more anywhere on its way? It is carried on without the
   spread the cut gives it, which is in the diffracted field alone */
export function beamWasCut(el) {
  const B = lastTrace.beams || [];
  return B.some(b => {
    if (b.endEl !== el.id || b.fan) return false;
    for (let s = b; s.parent >= 0; s = B[s.parent]) if (cutShare(s, B[s.parent]).sh < 0.99) return true;
    return false;
  });
}
/* the cuts a beam took on its way to a face (see beamArrivals): back along it, each part whose rim or face took a share of
   it (ev.cut, told by the tracer), each stop that did (an iris, a housing's bore: its share is what the beam lost there)
   and each edge it went past (the part that missed it). Each is a mask where it was met (the tracer's own beamCut, on a
   tipped face too), its shadow carried to the face along the beam as the tracer carries it to the parts on the way
   (engines/beam-cut.js): turned and mirrored with the beam at each part (M), scaled by the beam's width there against its
   width here, turned over where the beam has gone through a focus since: the geometric shadow, as the beam's own Gaussian
   is carried without the cut's diffraction. A mask is such a cut too, its amplitude carried the same way (amp), dark where
   that is 0. Come round a loop to the same cut, the beam has filled out again: that one and those before it are let go
   (shadeAgain). Null when there is none */
function beamCuts(el, B, chain, b, lam0, ups) {
  if (el.tip || el.roll) return null;
  const dir = q => { const D = q.d3 || [q.dx, q.dy, q.uz || 0], l = Math.hypot(D[0], D[1], D[2]); return [D[0] / l, D[1] / l, D[2] / l]; };
  // the beam's parameter across it and up it at a leg's start and its end (as beamArrivals has them), its radii at the end
  // and the Gouy phase each builds up along it
  const legOf = c => { const q = c === chain.length - 1 ? b : B[chain[c]], x = [[q.qr / q.n, q.qi / q.n], [(q.qr + (q.len3 || q.len)) / q.n, q.qi / q.n]]; return [x, ups[c] || x]; };
  const wide = X => X.map(q => qW(q[1], lam0)), gouy = X => X.map(([q, p]) => Math.atan(p[0] / p[1]) - Math.atan(q[0] / q[1]));
  const L = [], end = legOf(chain.length - 1), [wF, vF] = wide(end);
  let M = [1, 0, 0, 1], g = gouy(end), turns = 0;
  for (let c = chain.length - 1; c > 0; c--) {
    const seg = c === chain.length - 1 ? b : B[chain[c]], prev = B[chain[c - 1]], ev = seg.ev, s = ev && ev.surf, d = dir(prev), e = dir(seg), leg = legOf(c - 1);
    // (from a point of the beam behind the part to the same point before it)
    if (seg.par !== prev.par || d.some((v, k) => Math.abs(v - e[k]) > 1e-12)) {
      const T = beamTurn(d, e, seg.par !== prev.par);
      if (!T) break;
      turns++;
      M = [T[0] * M[0] + T[1] * M[2], T[0] * M[1] + T[1] * M[3], T[2] * M[0] + T[3] * M[2], T[2] * M[1] + T[3] * M[3]];
    }
    const { sh, graded } = cutShare(seg, prev);
    // (a solid the beam is cut at in several planes: the last holds all the others')
    const solid = s && s.solidOf && L.find(q => q.solidOf === s.solidOf && q.turns === turns);
    if (solid) solid.sh *= sh;
    else if (Math.abs(sh - 1) > 1e-9 && (sh < 1 || graded)) {
      if (!s || !s.f || !(sh > 0)) break;
      const at = [seg.x0, seg.y0, seg.z0 !== undefined ? seg.z0 : zOf(s.el)], of = cutBy(s);
      const [w, wUp] = wide(leg), h = Math.hypot(d[0], d[1]), amp = graded ? beamAmp(s, at[0], at[1], at[2], d[0], d[1], d[2], true, lam0) : null;
      if (L.some(q => q.of === of && sameLine(q.d, q.at, d, at, w))) break;
      // (where the light it let through lies: a stop's or a mask's, as the tracer's share of it found)
      const bx = graded || ev.kind === 'iris' && !s.shadowOf ? throughShare(s, at[0], at[1], at[2], d[0], d[1], d[2], beamAt(seg.qr, seg.qi, seg.n, b.nm, m2Env(getEl(b.src))).w, true, lam0, wUp / w) : null;
      // (a point of the beam at the face, in its radii there, as beamCut and beamAmp take a point where the cut was made: they
      // tell a beam that rises by its upright cross-section)
      const sg = g.map(v => (Math.cos(v) < 0 ? -1 : 1)), T = [M[0] * sg[0] * w / h, M[1] * sg[1] * w / h, M[2] * sg[0] * wUp / h, M[3] * sg[1] * wUp / h];
      const dark = amp ? (x, y) => amp(x, y) === 0 : beamCut(s, at[0], at[1], at[2], d[0], d[1], d[2], true, false), round = dark.round, on = f => (x, y) => f(T[0] * x + T[1] * y, T[2] * x + T[3] * y);
      L.push({ amp: amp && on(amp), box: bx && bx.length > 1 ? [bx[1], bx[2], bx[3] * wUp / w, bx[4] * wUp / w] : null, dark: on(dark), round, T, sh, of, d, at, solidOf: s.solidOf, turns });
    }
    g = gouy(leg).map((v, k) => v + g[k]);
  }
  if (!L.length) return null;
  const f = frame(el), bL = b.len3 || b.len, l = Math.hypot(b.dx, b.dy) || 1, hF = dir(b), Lx = -b.dy / l, Ly = b.dx / l;
  const zF = b.z0 !== undefined ? b.z0 + (b.d3 ? b.d3[2] * bL : (b.uz || 0) * b.len) : zOf(el), z0 = zOf(el);
  const Cx = b.x0 + b.dx * b.len, Cy = b.y0 + b.dy * b.len;
  // a point of the face against the beam's centre there, in its radii: x across it, a straight line in u; y up it, in v
  const across = u => { const [wx, wy] = toWorld(f, 0, u); return ((wx - Cx) * Lx + (wy - Cy) * Ly) / wF; }, xc = across(0), kx = across(1) - xc, ky = Math.hypot(hF[0], hF[1]) / vF, yc = (z0 - zF) * ky;
  // the box of the face the light through every cut lands in, a hundredth of it to spare
  let box = null;
  if (L.every(q => q.box) && Math.abs(kx) > 1e-9) {
    const X = [-Infinity, Infinity, -Infinity, Infinity];
    for (const { T, box: [a, c, e, g] } of L) {
      const det = T[0] * T[3] - T[1] * T[2], P = [[a, e], [a, g], [c, e], [c, g]].map(([x, y]) => [((T[3] * x - T[1] * y) / det - xc) / kx, ((T[0] * y - T[2] * x) / det - yc) / ky]);
      X[0] = Math.max(X[0], Math.min(...P.map(p => p[0]))); X[1] = Math.min(X[1], Math.max(...P.map(p => p[0]))); X[2] = Math.max(X[2], Math.min(...P.map(p => p[1]))); X[3] = Math.min(X[3], Math.max(...P.map(p => p[1])));
    }
    if (X[1] <= X[0] || X[3] <= X[2]) return { kept: 1, box: null, open: () => false };
    const pu = 0.01 * (X[1] - X[0]), pv = 0.01 * (X[3] - X[2]);
    box = [X[0] - pu, X[1] + pu, X[2] - pv, X[3] + pv];
  }
  const amps = L.filter(q => q.amp);
  // (every cut a round edge: the face's point against each, straight from u and v)
  const rounds = L.every(q => q.round) && L.map(({ T, round: { o, a, b, r2, out } }) => {
    const x0 = T[0] * xc + T[1] * yc, y0 = T[2] * xc + T[3] * yc, way = i => [o[i] + a[i] * x0 + b[i] * y0, (a[i] * T[0] + b[i] * T[2]) * kx, (a[i] * T[1] + b[i] * T[3]) * ky];
    return { p: way(0), q: way(1), r2, out };
  });
  return {
    kept: L.reduce((a, q) => a * q.sh, 1), box,
    amp: amps.length ? (u, v) => { const x = xc + kx * u, y = yc + ky * v; return amps.reduce((a, q) => a * q.amp(x, y), 1); } : null,
    // whether the face's point (u across it, v up it) lies in the light every cut let through
    open: rounds ? roundCut(rounds) : (u, v) => {
      const x = xc + kx * u, y = yc + ky * v;
      return !L.some(q => q.dark(x, y));
    },
  };
}
/* where an arrival's cuts let its light land on the face: the box round the shadows' opening within four widths of its
   centre, a cell wider each way; null where they let none of it */
function cutBox(A) {
  const wx = qW(A.qx, A.lam0) / (Math.abs(A.ldx) || 1), wy = qW(A.qy, A.lam0), hx = A.vs ? Math.sqrt(1 + A.vs * A.vs) : 1;
  const Lu = 4 * wx, Lv = 4 * wy * hx, N = 128, du = 2 * Lu / N, dv = 2 * Lv / N;
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const u = A.u0 - Lu + (i + 0.5) * du, v = (A.v0 || 0) - Lv + (j + 0.5) * dv;
    if (!A.cut(u, v)) continue;
    if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
  }
  return u1 >= u0 ? [u0 - du, u1 + du, v0 - dv, v1 + dv] : null;
}
/* beam i of the trace carried to a face that is no part (el: where it stands and how it is turned), as it lands there: its
   arrivals, one a mode of its source, each pass of a cavity as it was traced */
export function beamOnFace(i, el) {
  const B = lastTrace.beams || [], b = B[i], F = beamFrame(b), rise = !F.level, a = el.angle * deg, tp = (el.tip || 0) * deg, out = [];
  const n = [Math.cos(a) * Math.cos(tp), Math.sin(a) * Math.cos(tp), Math.sin(tp)], den = F.d[0] * n[0] + F.d[1] * n[1] + F.d[2] * n[2];
  if (Math.abs(den) < 1e-3) return null;
  const t = ((el.x - F.P0[0]) * n[0] + (el.y - F.P0[1]) * n[1] + (el.z - F.P0[2]) * n[2]) / den;
  beamArrivals(el, B, i, Object.assign({}, b, rise ? { len: t * b.len / F.L, len3: t } : { len: t }), out);
  return out.map(gouyRun);
}
/* One Gaussian beam's field at a point of the bench it passes (Z the height above the breadboard), exactly as a
   face standing there square to the beam would read it: [s re, s im, p re, p im] in the faces' convention
   (arrivalField's), per root of area, with the arrival it was read from. Null for a beam that is several modes
   adding as powers (M^2 above 1): it has no one phase. A particle's scattered light takes its phase from this, so
   it adds to the same beam on a detector as a field (engines/scatter-light.js). */
export function beamFieldAt(i, X, Y, Z) {
  const B = lastTrace.beams || [], b = B[i];
  if (!b || b.fan) return null;
  // a face square to the beam where the point is: level, or tipped to meet a beam that rises (t along it in 3D)
  const F = beamFrame(b), rise = !F.level, t = rise ? (X - F.P0[0]) * F.d[0] + (Y - F.P0[1]) * F.d[1] + (Z - F.P0[2]) * F.d[2] : (X - b.x0) * b.dx + (Y - b.y0) * b.dy, out = [];
  const el = Object.assign({ id: '~point', type: 'detector', x: X, y: Y, z: Z, angle: Math.atan2(-b.dy, -b.dx) / deg, length: 1 }, rise ? { tip: -Math.asin(F.d[2]) / deg } : {});
  beamArrivals(el, B, i, Object.assign({}, b, rise ? { len: t * b.len / F.L, len3: t } : { len: t }), out);
  if (out.length !== 1) return null;
  return { A: out[0], E: arrivalField(out[0], 0, 0) };
}
export const qW = (q, lam0) => Math.sqrt(-lam0 / (Math.PI * (-q[1] / (q[0] * q[0] + q[1] * q[1]))));
/* Where a face's arrivals are worth sampling: four beam radii round each, across (u) and up (v),
   cut to a disc of radius a (or a rectangle 2a by 2b). A beam may land above or below the centre (see faceArrivals) */
export function arrivalWindow(arr, a, b = a) {
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const A of arr) {
    if (A.win) { u0 = Math.min(u0, A.win[0]); u1 = Math.max(u1, A.win[1]); v0 = Math.min(v0, A.win[2]); v1 = Math.max(v1, A.win[3]); continue; }
    let wx = qW(A.qx, A.lam0) / (Math.abs(A.ldx) || 1), wy = qW(A.qy, A.lam0), c = A.v0 || 0;
    if (A.Q) { const P = ccInv(A.Q), a = -P[0][1], d = -P[3][1], D = a * d - P[1][1] * P[1][1]; if (D > 0) { wx = Math.sqrt(A.lam0 / Math.PI * d / D) / (Math.abs(A.ldx) || 1); wy = Math.sqrt(A.lam0 / Math.PI * a / D); } }      // (how far its ellipse, turned, reaches each way)
    const W = A.cutBox;                                            // (cut: only where its cuts let it land)
    u0 = Math.min(u0, W ? Math.max(W[0], A.u0 - 4 * wx) : A.u0 - 4 * wx); u1 = Math.max(u1, W ? Math.min(W[1], A.u0 + 4 * wx) : A.u0 + 4 * wx);
    v0 = Math.min(v0, W ? Math.max(W[2], c - 4 * wy) : c - 4 * wy); v1 = Math.max(v1, W ? Math.min(W[3], c + 4 * wy) : c + 4 * wy);
  }
  return [Math.max(u0, -a), Math.min(u1, a), Math.max(v0, -b), Math.min(v1, b)];
}
/* Light of very different sizes on one face (a focus 2 µm across among the millimetres that went round the lens): a grid
   over all of it steps over the small, whose light is then lost from what the face adds up. So a face's grid has two parts.
   faceSets: the windows ([u0, u1, v0, v1], one an arrival) that reach one another, as lists of their numbers: light that
   lands apart does not add to itself, and each set has a grid of its own. A window with nothing on the face is in none.
   faceCells: the cells of one set along one way of the face: those of the grid over the whole light (n from lo to hi) where
   the set is, split at the edges of each window the grid is too coarse for (its own N cells less than half one of the
   grid's) and as fine as that window needs inside it. Each: { x its middle, d its width, b the grid's cell it is in } */
export function faceSets(wins) {
  const on = wins.map((w, i) => i).filter(i => wins[i][1] > wins[i][0] && wins[i][3] > wins[i][2]), sets = [];
  for (const i of on) {
    const W = wins[i], hit = s => s.some(j => { const Q = wins[j]; return W[0] < Q[1] && Q[0] < W[1] && W[2] < Q[3] && Q[2] < W[3]; });
    const join = [i];
    for (let s = sets.length - 1; s >= 0; s--) if (hit(sets[s])) join.push(...sets.splice(s, 1)[0]);
    sets.push(join.sort((a, b) => a - b));
  }
  return sets;
}
export function faceCells(lo, hi, n, wins, N) {
  const W = (hi - lo) / n, out = [], a = Math.min(...wins.map(w => w[0])), z = Math.max(...wins.map(w => w[1]));
  const fine = wins.filter(w => (w[1] - w[0]) / N < W / 2), cuts = [...new Set(fine.flat())].sort((x, y) => x - y);
  for (let b = 0; b < n; b++) {
    const p = lo + b * W, q = p + W;
    if (q <= a || p >= z) continue;
    const E = cuts.filter(c => c > p && c < q);
    if (!E.length && !fine.some(w => w[0] <= p && w[1] >= q)) { out.push({ x: lo + (b + 0.5) * W, d: W, b }); continue; }
    E.unshift(p); E.push(q);
    for (let i = 0; i + 1 < E.length; i++) {
      const s = E[i], e = E[i + 1], m = (s + e) / 2;
      let h = W;
      for (const w of fine) if (w[0] <= m && w[1] >= m) h = Math.min(h, (w[1] - w[0]) / N);
      const k = Math.max(1, Math.ceil((e - s) / h - 1e-6)), d = (e - s) / k;
      for (let j = 0; j < k; j++) out.push({ x: s + (j + 0.5) * d, d, b });
    }
  }
  return out;
}
/* The arrivals given on a face of radius a, a set at a time (faceSets), each with its cells across (U) and up (V): the grid
   over box ([u0, u1, v0, v1], nu by nv) made finer where a set's smallest needs it; and the window each lands in (W) */
export function faceGrids(arr, a, box, nu, nv, b = a) {
  const wins = arr.map(A => arrivalWindow([A], a, b)), own = n => Math.max(64, Math.min(n, 128));      // (a window's own cells, whatever a screen's bins)
  return faceSets(wins).map(set => ({ G: set.map(i => arr[i]), W: set.map(i => wins[i]), U: faceCells(box[0], box[1], nu, set.map(i => wins[i].slice(0, 2)), own(nu)), V: faceCells(box[2], box[3], nv, set.map(i => wins[i].slice(2)), own(nv)) }));
}
/* One arrival's s and p field at a point (u along the face, v out of the plane), in power
   per unit face area, in the field's e^{-ikz} convention */
const QM_FACE = new WeakMap();
/* an arrival's own: 1/q and the widths both ways, their Gouy phases and the amplitude's two factors that do not change
   across the face, each worked out exactly as at every point before (so the field is the same to the last digit), kept
   while the arrival's q's, wavelength and slope are the ones they were worked out from */
const ARR_CONSTS = new WeakMap();
/* the Hermite polynomials H_0 to H_n at u, into the table given, by the very recurrence core/pulses.js hermite takes for each
   (so each is the same to the last digit), in one pass rather than one for every mode; and a mode list's highest order
   across (0) or up (1) */
const HX = { a: new Float64Array(16) }, HY = { a: new Float64Array(16) };
export function hermites(T, n, u) {
  if (T.a.length <= n) T.a = new Float64Array(2 * n + 2);
  const H = T.a;
  H[0] = 1;
  if (n >= 1) H[1] = 2 * u;
  for (let k = 1; k < n; k++) H[k + 1] = 2 * u * H[k] - 2 * k * H[k - 1];
  return H;
}
const ORDERS = new WeakMap();
function maxOrder(comps, j) {
  let o = ORDERS.get(comps);
  if (!o) { o = [0, 0]; for (const c of comps) { o[0] = Math.max(o[0], c[0]); o[1] = Math.max(o[1], c[1]); } ORDERS.set(comps, o); }
  return o[j];
}
function arrivalConsts(A, cT) {
  const C0 = ARR_CONSTS.get(A);
  if (C0 && C0.qx === A.qx && C0.qy === A.qy && C0.q0 === A.qx[0] && C0.q1 === A.qx[1] && C0.q2 === A.qy[0] && C0.q3 === A.qy[1] && C0.lam0 === A.lam0 && C0.cT === cT && C0.comps === A.comps) return C0;
  const iq = q => { const d = q[0] * q[0] + q[1] * q[1]; return [q[0] / d, -q[1] / d]; };
  const wx = qW(A.qx, A.lam0), wy = qW(A.qy, A.lam0), nrm = [];
  const C = { qx: A.qx, qy: A.qy, q0: A.qx[0], q1: A.qx[1], q2: A.qy[0], q3: A.qy[1], lam0: A.lam0, cT, comps: A.comps,
    ix: iq(A.qx), iy: iq(A.qy), wx, wy, gx: Math.atan2(A.qx[1], A.qx[0]), gy: Math.atan2(A.qy[1], A.qy[0]),
    sa: Math.sqrt(2 / (Math.PI * wx * wy)), sc: Math.sqrt(cT),
    // a Hermite-Gauss mode's norm, sqrt(2^(m+n) m! n!)
    norm: (ci, mx, my) => { if (nrm[ci] === undefined) { let f = 1; for (let i = 2; i <= mx; i++) f *= i; for (let i = 2; i <= my; i++) f *= i; nrm[ci] = Math.sqrt(Math.pow(2, mx + my) * f); } return nrm[ci]; } };
  ARR_CONSTS.set(A, C);
  return C;
}
const AMP_OFF = new WeakMap();                       // an arrival without its masks' amplitude
const NO_FIELD = Object.freeze([0, 0, 0, 0]);
/* The share of a cell (centre u, v; half its width hu across and hv up) where inside(u, v) holds, worked out from where
   its edge crosses the cell's sides (found by bisection) and taken as straight between them: so the share moves
   smoothly as the edge moves across the cell, where counting points would move it in steps. A cell whose corners all
   agree is all in or all out; one the edge crosses more than twice (a corner of a slit, two edges) is split in four and
   each quarter taken so, to four splits (the last taken straight between its crossings). */
export function cellShare(inside, u, v, hu, hv, depth = 0) {
  const quarters = () => {
    const h2 = hu / 2, v2 = hv / 2;
    return (cellShare(inside, u - h2, v - v2, h2, v2, depth + 1) + cellShare(inside, u + h2, v - v2, h2, v2, depth + 1) +
      cellShare(inside, u - h2, v + v2, h2, v2, depth + 1) + cellShare(inside, u + h2, v + v2, h2, v2, depth + 1)) / 4;
  };
  if (inside.rounds) { const s = roundShare(inside, u, v, hu, hv); if (s >= 0) return s; if (depth < 4) return quarters(); }
  const P = [[u - hu, v - hv], [u + hu, v - hv], [u + hu, v + hv], [u - hu, v + hv]], c = P.map(([x, y]) => !!inside(x, y));
  const n = c.filter(Boolean).length;
  if (n === 0 || n === 4) return n / 4;
  const poly = [], cross = [];
  for (let i = 0; i < 4; i++) {
    const p = P[i], q = P[(i + 1) % 4];
    if (c[i]) poly.push(p);
    if (c[i] === c[(i + 1) % 4]) continue;
    // where the edge crosses this side: bisection to a millionth of it
    let a = 0, b = 1;
    for (let k = 0; k < 20; k++) { const m = (a + b) / 2; if (!!inside(p[0] + (q[0] - p[0]) * m, p[1] + (q[1] - p[1]) * m) === c[i]) a = m; else b = m; }
    const t = (a + b) / 2, X = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    poly.push(X); cross.push(X);
  }
  // (straight between its two crossings only if the light changes across the chord's middle: a corner, or an edge that
  // bends more than a thousandth of the cell there, splits the cell instead)
  let straight = cross.length === 2;
  if (straight) {
    const [X, Y] = cross, mx = (X[0] + Y[0]) / 2, my = (X[1] + Y[1]) / 2, nx = -(Y[1] - X[1]), ny = Y[0] - X[0], L = Math.hypot(nx, ny) || 1, e = 1e-3 * Math.max(hu, hv);
    straight = !!inside(mx + nx / L * e, my + ny / L * e) !== !!inside(mx - nx / L * e, my - ny / L * e);
  }
  if (!straight && (depth < 4 || cross.length !== 2)) {
    return depth >= 4 ? n / 4 : quarters();
  }
  let ar = 0;
  for (let i = 0; i < poly.length; i++) { const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length]; ar += x1 * y2 - x2 * y1; }
  return Math.min(1, Math.abs(ar) / 2 / (4 * hu * hv));
}
export function arrivalField(A, u, v0, raw) {
  // the diffracted field's own arrival (fieldArrivals): its leg's field at the point, scaled as its J has been (groupsOf)
  if (A.fieldAt) {
    const E = A.fieldAt(u, v0);
    if (!E) return NO_FIELD;
    const g = A.Jn > 0 ? Math.hypot(A.J[0], A.J[1], A.J[2], A.J[3]) / A.Jn : 1;
    return g === 1 ? E : [E[0] * g, E[1] * g, E[2] * g, E[3] * g];
  }
  // in the shadow of a cut it took (beamCuts)
  // (by the share of a hair's cell round the point that it lets through (cellShare), so a point on a cut's very edge, as a
  // grid's points along a slanted edge through the beam's centre all are, is lit by half and not all lit or all dark, and
  // the light moves smoothly as the edge does)
  if (A.amp) {
    // (a mask it went through: its amplitude there)
    const g = A.amp(u, v0);
    if (!g) return NO_FIELD;
    let B = AMP_OFF.get(A);
    if (!B) AMP_OFF.set(A, B = Object.assign(Object.create(A), { amp: null }));
    const E = arrivalField(B, u, v0, raw);
    return [E[0] * g, E[1] * g, E[2] * g, E[3] * g];
  }
  if (A.cut && !raw) {
    const h = A.cutPx / 4, c = cellShare(A.cut, u, v0, h, h);
    if (!c) return NO_FIELD;
    if (c < 1) { const E = arrivalField(Object.assign(Object.create(A), { cut: null }), u, v0), g = Math.sqrt(c); return [E[0] * g, E[1] * g, E[2] * g, E[3] * g]; }
  }
  // the face's point against the beam's own cross-section: across it level (x), and up it square
  // to that (y); a beam arriving sloped out of the plane has its footprint stretched up the face
  const k = 2 * Math.PI / A.lam0, hx = A.vs ? 1 / Math.sqrt(1 + A.vs * A.vs) : 1, ez = (A.vs || 0) * hx;
  const du = u - A.u0, dv = v0 - (A.v0 || 0), xb = du * A.ldx, v = A.vs ? hx * dv - ez * A.ldy * du : dv, cT = (Math.abs(A.ldx) || 1) * hx;
  if (A.QM) {
    // a higher-order beam in its own frame: x1, y1 along its axes, each with its q and gathered Gouy phase
    const M = A.QM, c0 = Math.cos(M.th), s0 = Math.sin(M.th), x1 = xb * c0 + v * s0, y1 = -xb * s0 + v * c0;
    // the beam's own q's, widths and mode norms: the same at every point of the face, worked out once an arrival
    let F = QM_FACE.get(M);
    if (!F) {
      const Qf = QRot(M.Q, M.th), qa = Qf[0], qb = Qf[3];
      F = { ia: [qa[0] / (qa[0] ** 2 + qa[1] ** 2), -qa[1] / (qa[0] ** 2 + qa[1] ** 2)], ib: [qb[0] / (qb[0] ** 2 + qb[1] ** 2), -qb[1] / (qb[0] ** 2 + qb[1] ** 2)], wa: qW(qa, A.lam0), wb: qW(qb, A.lam0),
        norm: M.comps.map(([mx, my]) => { let f = 1; for (let i = 2; i <= mx; i++) f *= i; for (let i = 2; i <= my; i++) f *= i; return 1 / Math.sqrt(Math.pow(2, mx + my) * f); }) };
      QM_FACE.set(M, F);
    }
    const { ia, ib, wa, wb } = F;
    const re = 0.5 * k * (ia[1] * x1 * x1 + ib[1] * y1 * y1);
    const ph = -0.5 * k * (ia[0] * x1 * x1 + ib[0] * y1 * y1) - k * (A.opl + du * A.ldy * hx + (A.vs ? dv * ez : 0)) - 0.5 * M.psi[0] - 0.5 * M.psi[1];
    const amp0 = Math.sqrt(2 / (Math.PI * wa * wb)) * Math.exp(re) * Math.sqrt(cT);
    let c = 0, sn = 0;
    const hX = hermites(HX, maxOrder(M.comps, 0), Math.SQRT2 * x1 / wa), hY = hermites(HY, maxOrder(M.comps, 1), Math.SQRT2 * y1 / wb);
    for (let ci = 0; ci < M.comps.length; ci++) {
      const [mx, my, ar, ai] = M.comps[ci];
      const a = amp0 * hX[mx] * hY[my] * F.norm[ci];
      const p2 = ph - mx * M.psi[0] - my * M.psi[1], er = a * Math.cos(p2), ei = a * Math.sin(p2);
      c += er * ar - ei * ai; sn += er * ai + ei * ar;
    }
    const J = A.J;
    return [c * J[0] + sn * J[1], sn * J[0] - c * J[1], c * J[2] + sn * J[3], sn * J[2] - c * J[3]];
  }
  if (A.Q && !A.comps) {
    // a beam with its axes turned (see beamQ): exp(-i k r.P.r / 2), P = Q^-1, normalised over the face
    const P = ccInv(A.Q), a = P[0][0] * xb * xb + 2 * P[1][0] * xb * v + P[3][0] * v * v, bI = P[0][1] * xb * xb + 2 * P[1][1] * xb * v + P[3][1] * v * v;
    const dI = P[0][1] * P[3][1] - P[1][1] * P[1][1], [l1, l2] = QEig(A.Q);
    const ph = -0.5 * k * a - k * (A.opl + du * A.ldy * hx + (A.vs ? dv * ez : 0)) - 0.5 * (Math.atan2(l1[1], l1[0]) + Math.atan2(l2[1], l2[0]));
    const amp0 = Math.sqrt(k / Math.PI) * Math.pow(Math.max(0, dI), 0.25) * Math.exp(0.5 * k * bI) * Math.sqrt(cT);
    const c = amp0 * Math.cos(ph), sn = amp0 * Math.sin(ph), J = A.J;
    return [c * J[0] + sn * J[1], sn * J[0] - c * J[1], c * J[2] + sn * J[3], sn * J[2] - c * J[3]];
  }
  // (what is the same at every point of the face, worked out once an arrival: an overlap samples thousands of points)
  const C = arrivalConsts(A, cT);
  const { ix, iy, wx, wy, gx, gy } = C;
  // exp(-i k x^2 / 2q): the real part of 1/q curves it, the imaginary part is the envelope
  const re = -0.5 * k * (-ix[1] * xb * xb - iy[1] * v * v);
  // and its phase, by how far along the beam the point is (a tilted arrival's fringes)
  const ph = -0.5 * k * (ix[0] * xb * xb + iy[0] * v * v) - k * (A.opl + du * A.ldy * hx + (A.vs ? dv * ez : 0)) - 0.5 * gx - 0.5 * gy;
  const amp0 = C.sa * Math.exp(re) * C.sc;
  let c, sn;
  if (!A.comps) { c = amp0 * Math.cos(ph); sn = amp0 * Math.sin(ph); }
  else {
    // the Hermite-Gauss modes, each with its own Gouy phase, added with their amplitudes
    c = 0; sn = 0;
    const hX = hermites(HX, maxOrder(A.comps, 0), Math.SQRT2 * xb / wx), hY = hermites(HY, maxOrder(A.comps, 1), Math.SQRT2 * v / wy);
    for (let ci = 0; ci < A.comps.length; ci++) {
      const [mx, my, ar, ai] = A.comps[ci];
      const a = amp0 * hX[mx] * hY[my] / C.norm(ci, mx, my);
      const p2 = ph - mx * gx - my * gy, er = a * Math.cos(p2), ei = a * Math.sin(p2);
      c += er * ar - ei * ai; sn += er * ai + ei * ar;
    }
  }
  const J = A.J;
  // the tracer's Jones vector, conjugated into this convention
  return [c * J[0] + sn * J[1], sn * J[0] - c * J[1], c * J[2] + sn * J[3], sn * J[2] - c * J[3]];
}
/* An arrival's field at the cells U[i0..i1) by V[j0..j1), a column of V at a time: row(i, o, F), F its s re, s im, p re and p im at each,
   o the column's first place in lit (V's running fastest; a cell dark there is not worked out, its F stale): arrivalField's own, without its cuts. A plain Gaussian met level is a factor across the
   face times one up it, so each is worked out once a row and once a column; any other, point by point */
export function arrivalOn(A, U, V, [i0, i1], [j0, j1], lit, row) {
  const nv = j1 - j0, F = [0, 1, 2, 3].map(() => new Float64Array(nv)), [F0, F1, F2, F3] = F;
  if (A.fieldAt || A.amp || A.QM || A.Q || A.comps || A.vs && A.ldy) {
    for (let i = i0, o = 0; i < i1; i++, o += nv) {
      for (let j = 0; j < nv; j++) if (lit[o + j]) { const E = arrivalField(A, U[i].x, V[j0 + j].x, true); F0[j] = E[0]; F1[j] = E[1]; F2[j] = E[2]; F3[j] = E[3]; }
      row(i, o, F);
    }
    return;
  }
  const k = 2 * Math.PI / A.lam0, hx = A.vs ? 1 / Math.sqrt(1 + A.vs * A.vs) : 1, ez = (A.vs || 0) * hx, J = A.J;
  const { ix, iy, gx, gy, sa, sc } = arrivalConsts(A, (Math.abs(A.ldx) || 1) * hx), Yr = new Float64Array(nv), Yi = new Float64Array(nv);
  for (let j = 0; j < nv; j++) { const dv = V[j0 + j].x - (A.v0 || 0), v = hx * dv, g = Math.exp(0.5 * k * iy[1] * v * v), p = -0.5 * k * iy[0] * v * v - k * dv * ez; Yr[j] = g * Math.cos(p); Yi[j] = g * Math.sin(p); }
  for (let i = i0, o = 0; i < i1; i++, o += nv) {
    const du = U[i].x - A.u0, xb = du * A.ldx, g = sa * sc * Math.exp(0.5 * k * ix[1] * xb * xb), p = -0.5 * k * ix[0] * xb * xb - k * (A.opl + du * A.ldy * hx) - 0.5 * gx - 0.5 * gy, c = g * Math.cos(p), s = g * Math.sin(p);
    // (with the tracer's Jones vector, conjugated into this convention)
    const ar = c * J[0] + s * J[1], ai = s * J[0] - c * J[1], br = c * J[2] + s * J[3], bi = s * J[2] - c * J[3];
    for (let j = 0; j < nv; j++) { const yr = Yr[j], yi = Yi[j]; F0[j] = ar * yr - ai * yi; F1[j] = ar * yi + ai * yr; F2[j] = br * yr - bi * yi; F3[j] = br * yi + bi * yr; }
    row(i, o, F);
  }
}
/* ---------- A particle's scattered light on a face ----------
   The cones the trace launched from a Particle part (engines/scatter-light.js) arrive as rays, kept apart from the
   rays a face records (lastTrace.scat.hits). A cone's rays are a grid, rings by spokes about its axis, and each ray
   knows its place in it. How the landing points change from ring to ring and from spoke to spoke gives the area dA
   a ray's tube has on the face (coneDeriv), so the ray's power p is a field of amplitude sqrt(p / dA) there, with the
   ray's own polarisation and the phase of its optical path. An integral over the face of that field against
   anything smooth is then a sum over the rays, f(u_i, v_i) sqrt(p_i dA_i): so it adds to the Gaussian beams of its
   own coherence family as a field, on a photodiode (and each half of one) and in a fibre's mode. Between its rays
   the field is the nearest ray's, with the phase carried on to second order from the ray's own direction and how
   the directions change across the face (bundleAt): so two cones of one family that land on one face add as fields
   too. Geometric: right where the cone is wide on the face against a wavelength, as it is after a collimating lens
   or straight from the particle, and not at a focus (a fibre's mode is taken a little way back from the tip for
   that: scatModeAmp).
   Gives the bundles on a face, one for each cone and each way it came by: [{ src, coh, lmw (mW a ray of unit power
   carries), nm, gpl0, lag, rays: [{ u, v (on the face, mm), gu, gv (the ray's direction along the face: the slope of
   its optical path there), pw, dA (0 where its neighbours did not land), E (the field's vector on the bench's
   axes, 6 numbers, in the faces' convention, |E|^2 = pw), opl, d (its way), h (its hit, in a list), ri, sj (its ring and spoke) }] }] */
const facePoint = (el, f, x, y, z) => {
  let [lx, u] = toLocal(f, x, y), v = z - zOf(el);
  if (el.tip || el.roll) { const F = { tip: (el.tip || 0) * deg, roll: (el.roll || 0) * deg }, [, qz0] = tipFrame(F, lx, v); [u, v] = rollFrame(F, u, qz0); }
  return [u, v];
};
// a direction's parts along the face (u, v)
const faceDir = (el, f, d) => {
  let [lx, u] = toLocalDir(f, d[0], d[1]), v = d[2];
  if (el.tip || el.roll) { const F = { tip: (el.tip || 0) * deg, roll: (el.roll || 0) * deg }, [, qz0] = tipFrame(F, lx, v); [u, v] = rollFrame(F, u, qz0); }
  return [u, v];
};
// the weights that give a derivative at xs[i] from values at the points xs (Lagrange's polynomial through them all)
function lagrangeD(xs, i) {
  const n = xs.length, w = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    if (k === i) { for (let m = 0; m < n; m++) if (m !== i) w[i] += 1 / (xs[i] - xs[m]); continue; }
    let num = 1, den = 1;
    for (let m = 0; m < n; m++) { if (m !== i && m !== k) num *= xs[i] - xs[m]; if (m !== k) den *= xs[k] - xs[m]; }
    w[k] = num / den;
  }
  return w;
}
// the weights of a periodic function's derivative from its n even samples (its Fourier series differentiated): by offset
const FOURIER_D = new Map();
function fourierD(n) {
  let w = FOURIER_D.get(n);
  if (!w) { w = new Float64Array(n); for (let q = 0; q < n; q++) for (let m = 1; m < n / 2; m++) w[q] -= 2 * m / n * Math.sin(2 * Math.PI * m * q / n); FOURIER_D.set(n, w); }
  return w;
}
/* How a quantity of two numbers a ray (get(ray): where it lands, say) changes over a cone's grid: for each ray
   [d/dtheta of both, d/dphi of both], or null where too few neighbours landed. Along a spoke, the polynomial through
   every ray of it that landed (the rings are Gauss-Legendre nodes: with all eight it is as good as the map is
   smooth). Round a ring, its Fourier series when the whole ring landed, else the polynomial through the neighbours
   within two spokes. */
export function coneDeriv(B, get) {
  const G = B.grid, nT = G.th.length, nP = G.nP, at = new Array(nT * nP).fill(null), out = new Map();
  for (const r of B.rays) at[r.ri * nP + r.sj] = r;
  const val = new Map();
  for (const r of B.rays) val.set(r, get(r));
  const dT = new Map(), dP = new Map();
  for (let j = 0; j < nP; j++) {
    const idx = []; for (let i = 0; i < nT; i++) if (at[i * nP + j]) idx.push(i);
    if (idx.length < 2) continue;
    const xs = idx.map(i => G.th[i]);
    idx.forEach((i, q) => {
      const w = lagrangeD(xs, q); let a = 0, b = 0;
      idx.forEach((i2, k) => { const v = val.get(at[i2 * nP + j]); a += w[k] * v[0]; b += w[k] * v[1]; });
      dT.set(at[i * nP + j], [a, b]);
    });
  }
  for (let i = 0; i < nT; i++) {
    const row = []; let all = true;
    for (let j = 0; j < nP; j++) { const r = at[i * nP + j]; row.push(r); if (!r) all = false; }
    if (all) {
      // the ring's Fourier series, term by term (the Nyquist term has no derivative): as one sum over the ring a ray,
      // d v / d phi at spoke j = sum over spokes q of FD[(q - j) mod nP] v_q
      const FD = fourierD(nP);
      for (let j = 0; j < nP; j++) {
        let a = 0, b = 0;
        for (let q = 0; q < nP; q++) { const w = FD[((q - j) % nP + nP) % nP], v = val.get(row[q]); a += w * v[0]; b += w * v[1]; }
        dP.set(row[j], [a, b]);
      }
    } else for (let j = 0; j < nP; j++) {
      if (!row[j]) continue;
      const ks = []; for (let q = -2; q <= 2; q++) if (row[((j + q) % nP + nP) % nP]) ks.push(q);
      if (ks.length < 2) continue;
      const xs = ks.map(q => 2 * Math.PI * q / nP), w = lagrangeD(xs, ks.indexOf(0)); let a = 0, b = 0;
      ks.forEach((q, k) => { const v = val.get(row[((j + q) % nP + nP) % nP]); a += w[k] * v[0]; b += w[k] * v[1]; });
      dP.set(row[j], [a, b]);
    }
  }
  for (const r of B.rays) { const t = dT.get(r), p = dP.get(r); out.set(r, t && p ? [t[0], t[1], p[0], p[1]] : null); }
  return out;
}
/* each ray's tube area where get(ray) puts it: |d(x)/d(theta) x d(x)/d(phi)| / sin(theta) for each steradian it stands for;
   with edges, each ray's tube as the parallelogram of its two sides there (r.e1 across its ring, r.e2 round it) */
function tubeAreas(B, get, edges) {
  const D = coneDeriv(B, get), out = new Map(), dPh = 2 * Math.PI / B.grid.nP;
  for (const r of B.rays) {
    const d = D.get(r), s = Math.sin(B.grid.th[r.ri]);
    out.set(r, d && s > 0 ? Math.abs(d[0] * d[3] - d[1] * d[2]) / s * r.sa : 0);
    if (edges) { const wT = d && s > 0 ? r.sa / (s * dPh) : 0; r.e1 = d ? [d[0] * wT, d[1] * wT] : null; r.e2 = d ? [d[2] * dPh, d[3] * dPh] : null; }
  }
  return out;
}
// sin(x) / x
const tubeSinc = x => (Math.abs(x) < 1e-6 ? 1 - x * x / 6 : Math.sin(x) / x);
/* The foci a bundle passed on its way, and their phase. A ray's own path has no Gouy phase: a bundle that goes through a
   line focus lags a quarter wave more than its path says, and through a point focus (two line foci at once) half a
   wave. That is nothing to the bundle's own power, and nothing against light that went through the same focus (the beam
   it was scattered from, after a retro-reflector), but it is the sign of its interference with light that did not
   (the same particle's light seen directly, or a beam that was never focused there). How the bundle's spread across its
   rays, on the face and taken in each ray's own s and p (which a mirror turns over as it turns the light), compares with
   its spread as it left the particle says it: each way the spread has turned over is a focus passed. (From the two ends
   alone: two foci one after the other along the same way look like none, which holds for a round bundle, two point
   foci being a whole wave, and not for two line foci of the same way, which are half a wave.) */
function causticTurns(B, el, f) {
  const V = B.src.vRays, Dx = coneDeriv(B, r => [r.u, r.v]);
  const Da = coneDeriv(B, r => { const d = V[r.h[0].k].d; return [d[0], d[1]]; }), Db = coneDeriv(B, r => [V[r.h[0].k].d[2], 0]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const count = new Map(), tally = [0, 0, 0];
  for (const r of B.rays) {
    const x = Dx.get(r), a = Da.get(r), b = Db.get(r);
    if (!x || !a || !b) continue;
    // as it left: the spread of its way over the grid, on its s and p there
    const [S0, P0] = polFrame(V[r.h[0].k].d, 1), dT = [a[0], a[1], b[0]], dP = [a[2], a[3], b[2]];
    const X0 = [dot(S0, dT), dot(S0, dP), dot(P0, dT), dot(P0, dP)], det0 = X0[0] * X0[3] - X0[1] * X0[2];
    if (!(Math.abs(det0) > 0)) continue;
    // on the face: its spread there on its own s and p
    const [S, P] = polFrame(r.d, r.h[0].par ? -1 : 1), su = faceDir(el, f, S), pu = faceDir(el, f, P);
    const X = [su[0] * x[0] + su[1] * x[1], su[0] * x[2] + su[1] * x[3], pu[0] * x[0] + pu[1] * x[1], pu[0] * x[2] + pu[1] * x[3]];
    // M = X X0^-1: each of its eigenvalues below zero is a way the spread has turned over
    const M = [(X[0] * X0[3] - X[1] * X0[2]) / det0, (X[1] * X0[0] - X[0] * X0[1]) / det0, (X[2] * X0[3] - X[3] * X0[2]) / det0, (X[3] * X0[0] - X[2] * X0[1]) / det0];
    const tr = M[0] + M[3], dt = M[0] * M[3] - M[1] * M[2], disc = tr * tr / 4 - dt;
    let n;
    if (disc < 0) n = tr < 0 ? 2 : 0;
    else { const s = Math.sqrt(disc); n = (tr / 2 + s < 0 ? 1 : 0) + (tr / 2 - s < 0 ? 1 : 0); }
    count.set(r, n); tally[n]++;
  }
  // a ray whose neighbours did not all land takes the bundle's own count
  const most = tally.indexOf(Math.max(...tally));
  for (const r of B.rays) {
    const n = count.has(r) ? count.get(r) : most;
    if (!n) continue;
    // the lag of n quarter waves, in the faces' convention (conjugated): E times exp(+i n pi / 2)
    const c = Math.cos(n * Math.PI / 2), s = Math.sin(n * Math.PI / 2), E = r.E;
    for (let q = 0; q < 6; q += 2) { const re = E[q], im = E[q + 1]; E[q] = re * c - im * s; E[q + 1] = re * s + im * c; }
    r.foci = n;
  }
}
export function scatFace(el) {
  const SC = lastTrace.scat, H = SC && SC.hits && SC.hits[el.id];
  if (!H || !H.length) return [];
  return deviceMemo(el, () => {
    const f = frame(el), by = new Map();
    for (const h of H) { const k = h.sid + '|' + h.path; let L = by.get(k); if (!L) by.set(k, L = []); L.push(h); }
    const out = [];
    for (const L of by.values()) {
      const src = getEl(L[0].sid), sc = src && src.scat;
      if (!sc) continue;
      if (sc.wave) {
        // a focus's own waves: each ray's place on the face and the share of its power that reached it
        const rays = L.map(h => { const [u, v] = facePoint(el, f, h.x, h.y, h.z), J = h.J; return { u, v, k: h.k, T: J[0] * J[0] + J[1] * J[1] + J[2] * J[2] + J[3] * J[3] }; });
        out.push({ src, wave: true, coh: sc.coh, part: sc.part, launch: sc.launch, p: sc.p, nm: src.wavelength, rays });
        continue;
      }
      const k0 = 2 * Math.PI / (src.wavelength * 1e-6), rays = [];
      for (const h of L) {
        const V = src.vRays[h.k], [u, v] = facePoint(el, f, h.x, h.y, h.z), [gu, gv] = faceDir(el, f, h.d), J = h.J, pw = J[0] * J[0] + J[1] * J[1] + J[2] * J[2] + J[3] * J[3];
        // conj(J e^{i k opl}) on the ray's own s and p, as a vector
        const ph = k0 * h.opl, c = Math.cos(ph), sn = Math.sin(ph), [S, P] = polFrame(h.d, h.par ? -1 : 1);
        const sR = J[0] * c - J[1] * sn, sI = -(J[0] * sn + J[1] * c), pR = J[2] * c - J[3] * sn, pI = -(J[2] * sn + J[3] * c);
        rays.push({ u, v, gu, gv, pw, dA: 0, opl: h.opl, d: h.d, h: [h], ri: V.ri, sj: V.sj, sa: V.sa, E: [sR * S[0] + pR * P[0], sI * S[0] + pI * P[0], sR * S[1] + pR * P[1], sI * S[1] + pI * P[1], sR * S[2] + pR * P[2], sI * S[2] + pI * P[2]] });
      }
      if (!rays.length) continue;
      const B = { src, coh: sc.coh, lmw: src.vLp, nm: src.wavelength, k0, gpl0: sc.gpl0, lag: sc.lag, gj0: sc.gj0, part: sc.part, launch: sc.launch, grid: sc.grid, rays };
      const A = tubeAreas(B, r => [r.u, r.v], true);
      for (const r of rays) r.dA = A.get(r);
      causticTurns(B, el, f);
      out.push(B);
    }
    return out;
  }, 'scat');
}
/* A bundle's field at a point of the face (6 numbers, as a ray's E, per root of area), or null where the bundle does
   not reach. The nearest ray's field, with its phase carried to the point: the ray's direction along the face is the
   slope of its optical path there, and how that direction changes from ray to ray (H, from the grid) its curvature. */
function bundleAt(B, u, v) {
  if (!B.near) {
    // each ray's H = d(gu, gv)/d(u, v), once
    const Dg = coneDeriv(B, r => [r.gu, r.gv]), Dx = coneDeriv(B, r => [r.u, r.v]);
    for (const r of B.rays) {
      const g = Dg.get(r), x = Dx.get(r); r.H = null;
      if (!g || !x) continue;
      const det = x[0] * x[3] - x[1] * x[2];
      if (!(Math.abs(det) > 0)) continue;
      // [g_theta g_phi] [x_theta x_phi]^-1
      r.H = [(g[0] * x[3] - g[2] * x[1]) / det, (g[2] * x[0] - g[0] * x[2]) / det, (g[1] * x[3] - g[3] * x[1]) / det, (g[3] * x[0] - g[1] * x[2]) / det];
    }
    B.near = B.rays.filter(r => r.dA > 0);
  }
  let best = null, bd = Infinity;
  for (const r of B.near) { const d = (r.u - u) * (r.u - u) + (r.v - v) * (r.v - v); if (d < bd) { bd = d; best = r; } }
  if (!best || bd > 4 * best.dA) return null;                     // beyond its neighbours' reach: outside the cone's footprint
  const du = u - best.u, dv = v - best.v, H = best.H;
  const ph = -B.k0 * (best.gu * du + best.gv * dv + (H ? 0.5 * (H[0] * du * du + (H[1] + H[2]) * du * dv + H[3] * dv * dv) : 0));
  const c = Math.cos(ph), s = Math.sin(ph), a = 1 / Math.sqrt(best.dA), E = best.E;
  return [a * (E[0] * c - E[1] * s), a * (E[0] * s + E[1] * c), a * (E[2] * c - E[3] * s), a * (E[2] * s + E[3] * c), a * (E[4] * c - E[5] * s), a * (E[4] * s + E[5] * c), best.opl];
}
/* a Gaussian arrival's field at a point of the face as a vector on the bench's axes (6 numbers, the faces' convention) */
export function arrivalVec(A, u, v) {
  const E = arrivalField(A, u, v), b = A.b, [S, P] = polFrame(b.d3 ? b.d3 : [b.dx, b.dy, b.uz || 0], b.par ? -1 : 1);
  return [E[0] * S[0] + E[2] * P[0], E[1] * S[0] + E[3] * P[0], E[0] * S[1] + E[2] * P[1], E[1] * S[1] + E[3] * P[1], E[0] * S[2] + E[2] * P[2], E[1] * S[2] + E[3] * P[2]];
}
/* A Gaussian arrival's phase at a point of the face, less what arrivalField gives it: arrivalField writes the wavefront as
   the parabola x^2/2R, and a beam far from its waist has a sphere's, R (sqrt(1 + x^2/R^2) - 1). The difference, x^4/8R^3,
   is nothing to the Gaussian beams themselves, which all carry it alike, but a ray from a particle has its exact path,
   so the beam it is added to is given its sphere (each way across by its own radius; a beam with its axes turned or of
   higher modes is left as it is). As the phase to turn conj(E_beam) E by: +k times the difference. */
function frontFix(A, u, v0) {
  if (A.Q || A.QM || A.comps) return 0;
  const k = 2 * Math.PI / A.lam0, hx = A.vs ? 1 / Math.sqrt(1 + A.vs * A.vs) : 1, ez = (A.vs || 0) * hx;
  const du = u - A.u0, dv = v0 - (A.v0 || 0), xb = du * A.ldx, v = A.vs ? hx * dv - ez * A.ldy * du : dv;
  const iR = q => q[0] / (q[0] * q[0] + q[1] * q[1]), cx = iR(A.qx), cy = iR(A.qy);
  const sag = (c, r2) => (Math.abs(c) < 1e-12 ? 0 : (Math.sqrt(1 + c * c * r2) - 1) / c - 0.5 * c * r2);
  // one sphere when the beam is round, else each way on its own
  return k * (Math.abs(cx - cy) <= 1e-6 * Math.max(Math.abs(cx), Math.abs(cy)) ? sag(cx, xb * xb + v * v) : sag(cx, xb * xb) + sag(cy, v * v));
}
/* A quadrant photodiode (a QPD, parts/detector.js) is four photodiodes, the quarters of one disc, a gap g (mm) between
   them, insensitive. How much of a strip d wide about x lies on the plus side of the gap and how much on the minus side
   (d 0: a point; one exactly on the middle line, a ray of the bench plane, half each way) */
export function qpdSide(x, g, d) {
  if (d > 0) return [clamp((x - g / 2) / d + 0.5, 0, 1), clamp((-x - g / 2) / d + 0.5, 0, 1)];
  return x === 0 ? [0.5, 0.5] : Math.abs(x) <= g / 2 ? [0, 0] : x > 0 ? [1, 0] : [0, 1];
}
// what lands at (u across, v up; a cell du by dv about it) added to the quarters [right top, left top, left bottom, right bottom]
export function qpdAdd(q4, u, v, w, g, du = 0, dv = 0) {
  const [r, l] = qpdSide(u, g, du), [t, b] = qpdSide(v, g, dv);
  q4[0] += w * r * t; q4[1] += w * l * t; q4[2] += w * l * b; q4[3] += w * r * b;
}
// a QPD's outputs from its quarters: x right less left, y top less bottom, sum all four
export const qpdOut = (q4, ch) => ch === 'x' ? q4[0] + q4[3] - q4[1] - q4[2] : ch === 'y' ? q4[0] + q4[1] - q4[2] - q4[3] : q4[0] + q4[1] + q4[2] + q4[3];
export const QPD_CH = ['x', 'y', 'sum'];
/* A QPD's reading from its quarters' light (mW) and photocurrents (mA): each quarter into its own transimpedance amplifier
   (gain V/A, as the part's), their outputs added and taken from each other at unity gain into the X, Y and sum outputs.
   Each output's noise is all four quarters': shot noise on their photocurrents and dark currents, each amplifier's
   feedback resistor and input noise, over the noise bandwidth (pi/2 times the bandwidth: a single pole). q4 null: the sum
   is the whole disc's (P mW, I mA), X and Y none */
function qpdReading(el, q4, qI, P, I) {
  const q = 1.602176634e-19, kT = 1.380649e-23 * 295, B = Math.PI / 2 * el.bandwidth;
  const Isum = (qI ? qpdOut(qI, 'sum') : I) * 1e-3;
  const i2 = 2 * q * (Isum + 4 * el.dark * 1e-9) * B + 4 * ((el.gain > 0 ? 4 * kT * B / el.gain : 0) + (el.ampNoise * 1e-12) ** 2 * B);
  const noiseV = Math.sqrt(i2) * el.gain, out = { q4, qI, noiseV, noiseI: Math.sqrt(i2), split: !!q4 };
  for (const ch of QPD_CH) {
    const mw = q4 ? qpdOut(q4, ch) : ch === 'sum' ? P : 0, mA = qI ? qpdOut(qI, ch) : ch === 'sum' ? I : 0, V = mA * 1e-3 * el.gain;
    out[ch] = { mw, mA, V: clamp(V, -el.vmax, el.vmax), sat: Math.abs(V) > el.vmax };
  }
  return out;
}
/* Scattered light on a face (F: pdArea, a disc or a rectangle): its own power, what it adds by interfering with the Gaussian beams of
   its family that land there, and what two bundles of one family add by interfering with each other; each also in a
   quadrant photodiode's four quarters, g (mm) the gap between them (q4, as qpdAdd). In mW:
   { mw, cross (with the beams), mutual (between bundles), q4, byNm: [[nm, mW]], cones }. */
/* a particle's scattered light on a detector (mW; a QPD's output ch, or the whole disc), as detectorReading adds it */
export function scatOnDet(el, ch) { return scatLight(el, ch)[0]; }
// and with its photocurrent: [mW, mA], each colour at its own responsivity (a QPD's quarters at their colours' together)
export function scatLight(el, ch) {
  if (el.type !== 'detector' || viaCavity(el)) return [0, 0];
  const S = scatOnDisc(el, pdArea(el), el.qpd ? el.gap : 0), mA = S.byNm.reduce((s, [nm, mw]) => s + mw * responsivity(el, nm), 0), mw = ch && S.q4 ? qpdOut(S.q4, ch) : S.mw;
  return [mw, S.mw ? mA * mw / S.mw : 0];
}
export function scatOnDisc(el, F, g = 0) {
  const { a, b, rect } = F, onFace = r => rect ? Math.abs(r.u) <= a && Math.abs(r.v) <= b : r.u * r.u + r.v * r.v <= a * a, area = rect ? 4 * a * b : Math.PI * a * a;
  const cones = scatFace(el), out = { mw: 0, cross: 0, mutual: 0, q4: [0, 0, 0, 0], byNm: [], cones: cones.filter(C => !C.wave).length };
  if (!cones.length) return out;
  const arr = faceArrivals(el), fr = frame(el);
  // a launch whose light at the particle is a focus's plane waves: its interference with the unscattered beam is those waves'
  // (each where its ray landed), and is not taken from the Gaussian beam again
  const byWave = new Set();
  for (const C of cones) {
    if (!C.wave) continue;
    byWave.add(C.part + '|' + C.launch);
    let cross = 0;
    for (const r of C.rays) { if (!onFace(r)) continue; const t = C.p[r.k] * r.T * 1e3; cross += t; qpdAdd(out.q4, r.u, r.v, t, g); }
    out.mw += cross; out.cross += cross; out.byNm.push([C.nm, cross]);
  }
  const bundles = cones.filter(C => !C.wave);
  for (const C of bundles) {
    const inD = C.inD = C.rays.filter(onFace);
    let p = 0;
    const q4 = [0, 0, 0, 0];
    // (whole: every ray the cone was sent with landed on the face)
    const whole = inD.length === C.src.vRays.reduce((n, r) => n + (r.off ? 0 : 1), 0);
    if (whole || !C.rays.some(r => r.dA > 0)) for (const r of inD) { p += r.pw; qpdAdd(q4, r.u, r.v, r.pw, g); }
    else {
      // a bundle wider than the face: counting the rays that land on it would cut the face along the bundle's rings, so its
      // power per area (the nearest ray's, p / dA) is added up over the face itself
      const nr = 20, np = 48;
      for (let i = 0; i < nr; i++) for (let j = 0; j < np; j++) {
        const rr = a * Math.sqrt((i + 0.5) / nr), ph = 2 * Math.PI * (j + 0.5) / np, u = rect ? a * (2 * (i + 0.5) / nr - 1) : rr * Math.cos(ph), v = rect ? b * (2 * (j + 0.5) / np - 1) : rr * Math.sin(ph), E = bundleAt(C, u, v);
        if (!E) continue;
        const w = (E[0] * E[0] + E[1] * E[1] + E[2] * E[2] + E[3] * E[3] + E[4] * E[4] + E[5] * E[5]) * area / (nr * np);
        p += w; qpdAdd(q4, u, v, w, g);
      }
    }
    const mw = p * C.lmw;
    for (let k = 0; k < 4; k++) out.q4[k] += q4[k] * C.lmw;
    let cross = 0;
    if (C.coh && !byWave.has(C.part + '|' + C.launch)) for (const A of arr) {
      if (A.b.coh !== C.coh || A.coh.indexOf('#m') >= 0) continue;
      const g = cohGamma(splitRoot(A.src)), sc = Math.sqrt(Math.max(0, A.b.lmw) * C.lmw);
      // the beam's way along the face, and how it turns across it (its wavefront's curvature): a ray's tube meets the beam's
      // fringes against it, and the sum over a tube is its area times sinc of the phase each side runs through. Where
      // the two come in together that is 1; where they meet at an angle the fringes are far finer than the rays, and
      // the sum over them is nothing (a sum of the rays' values alone would be a few of those fringes picked at random)
      const ga = faceDir(el, fr, A.b.d3 ? A.b.d3 : [A.b.dx, A.b.dy, A.b.uz || 0]), la = Math.hypot(...(A.b.d3 || [A.b.dx, A.b.dy, A.b.uz || 0]));
      const cRx = A.Q || A.comps ? 0 : A.qx[0] / (A.qx[0] * A.qx[0] + A.qx[1] * A.qx[1]), cRy = A.Q || A.comps ? 0 : A.qy[0] / (A.qy[0] * A.qy[0] + A.qy[1] * A.qy[1]);
      // (the beam's Gouy phase from the particle to here, as it builds up, not as arg(q) writes it: see gj)
      const dg = 0.5 * ((C.gj0 || 0) - (A.gj || 0));
      for (const r of inD) {
        if (!(r.dA > 0)) continue;
        const Eg = arrivalVec(A, r.u, r.v);
        // conj(E_beam) . E_scattered
        let re = 0, im = 0; for (let q = 0; q < 6; q += 2) { re += Eg[q] * r.E[q] + Eg[q + 1] * r.E[q + 1]; im += Eg[q] * r.E[q + 1] - Eg[q + 1] * r.E[q]; }
        // (the beam's wavefront as the sphere it is, where the field above writes its parabola: the rays' own paths are exact)
        const fx = frontFix(A, r.u, r.v), cf = Math.cos(dg + fx), sf = Math.sin(dg + fx);
        let tube = 1;
        if (r.e1 && r.e2) {
          const ku = C.k0 * (r.gu - ga[0] / la - (r.u - A.u0) * cRx), kv = C.k0 * (r.gv - ga[1] / la - (r.v - (A.v0 || 0)) * cRy);
          tube = tubeSinc(0.5 * (ku * r.e1[0] + kv * r.e1[1])) * tubeSinc(0.5 * (ku * r.e2[0] + kv * r.e2[1]));
        }
        const t = 2 * (re * cf - im * sf) * Math.sqrt(r.dA) * tube * (g ? g(A.gpl + A.lag - (C.gpl0 + r.opl + C.lag)) : 1) * sc;
        cross += t; qpdAdd(out.q4, r.u, r.v, t, g);
      }
    }
    out.mw += mw + cross; out.cross += cross; out.byNm.push([C.nm, mw + cross]);
  }
  // Two bundles of one family (a cone that came two ways, two cones of one particle, cones of two particles in one laser's
  // light): 2 Re Int conj(E_Q) . E_P over the face, as the sum over P's rays of Q's field at each. P is the one with more rays
  // on the face: its tubes tile the face best
  for (let i = 0; i < bundles.length; i++) for (let j = i + 1; j < bundles.length; j++) {
    if (!bundles[i].coh || bundles[i].coh !== bundles[j].coh) continue;
    const n = B => B.inD.reduce((a, r) => a + (r.dA > 0 ? 1 : 0), 0);
    const [P, Q] = n(bundles[i]) >= n(bundles[j]) ? [bundles[i], bundles[j]] : [bundles[j], bundles[i]];
    const g = cohGamma(splitRoot(P.src)), sc = Math.sqrt(P.lmw * Q.lmw);
    // (each cone's phase is held against the beam's at its own particle: the beam's Gouy phase between two particles, as it builds up)
    const dg = 0.5 * ((P.gj0 || 0) - (Q.gj0 || 0)), cg = Math.cos(dg), sg = Math.sin(dg);
    let m = 0;
    for (const r of P.inD) {
      if (!(r.dA > 0)) continue;
      const Eq = bundleAt(Q, r.u, r.v);
      if (!Eq) continue;
      let re = 0, im = 0; for (let q = 0; q < 6; q += 2) { re += Eq[q] * r.E[q] + Eq[q + 1] * r.E[q + 1]; im += Eq[q] * r.E[q + 1] - Eq[q + 1] * r.E[q]; }
      const t = 2 * (re * cg - im * sg) * Math.sqrt(r.dA) * (g ? g(Q.gpl0 + Eq[6] + Q.lag - P.gpl0 - r.opl - P.lag) : 1) * sc;
      m += t; qpdAdd(out.q4, r.u, r.v, t, g);
    }
    out.mw += m; out.mutual += m; out.byNm.push([P.nm, m]);
  }
  return out;
}
/* A cone's overlap with a single-mode fibre's mode (1/e^2 radius wf at the tip), as amplitudes on s (up) and p
   (along the face): [s re, s im, p re, p im], whose squares add to the share of a unit ray's power taken in. Where
   the cone comes to a focus on the tip its rays' tubes have no area there, so the overlap is taken on a plane 30
   Rayleigh ranges of the mode back from the tip, where the mode is a wide converging beam and the rays are apart
   (free space is assumed that far back; a tip tipped out of the plane is taken level). */
function scatModeAmp(el, C, wf) {
  const f = frame(el), lam0 = C.nm * 1e-6, k = 2 * Math.PI / lam0, zR = Math.PI * wf * wf / lam0, n = C.rays.length;
  let ru = 0; for (const r of C.rays) ru += r.u * r.u + r.v * r.v;
  const back = Math.sqrt(ru / Math.max(1, n)) < 3 * wf ? 30 * zR : 0;
  const A = { lam0, qx: [-back, zR], qy: [-back, zR], u0: 0, v0: 0, vs: 0, ldx: 1, ldy: 0, J: [1, 0, 0, 0], opl: -back };
  const o = [0, 0, 0, 0], at = r => {
    const h = r.h[0], [u, v] = facePoint(el, f, h.x, h.y, h.z), [ldx, ldy] = toLocalDir(f, h.d[0], h.d[1]), s = back / Math.max(1e-9, Math.abs(ldx));
    return [u - ldy * s, v - h.d[2] * s, s];
  };
  const areas = tubeAreas(C, r => at(r));
  for (const r of C.rays) {
    const dA = areas.get(r);
    if (!(dA > 0)) continue;
    const [u, v, s] = at(r);
    // the mode there, real and positive at the tip itself: arrivalField's Gaussian turned by a quarter wave
    const m = arrivalField(A, u, v), Mr = -m[1], Mi = m[0];
    // the ray's field carried back that far: e^{+iks} on the faces' convention
    const c = Math.cos(k * s), sn = Math.sin(k * s), g = Math.sqrt(dA);
    const comp = (er, ei) => { const br = er * c - ei * sn, bi = er * sn + ei * c; return [g * (Mr * br + Mi * bi), g * (Mr * bi - Mi * br)]; };
    const es = comp(r.E[4], r.E[5]), ep = comp(-r.E[0] * f.s + r.E[2] * f.c, -r.E[1] * f.s + r.E[3] * f.c);
    o[0] += es[0]; o[1] += es[1]; o[2] += ep[0]; o[3] += ep[1];
  }
  return o;
}
export function groupsOf(arr) {
  const g = new Map(), out = [];
  for (const A of arr) { if (!g.has(A.coh)) g.set(A.coh, []); g.get(A.coh).push(A); }
  // a laser with a line of its own: each launch as its incoherent parts, the weights on J
  for (const G of g.values()) {
    const cm = cohModes(G[0].src, G.map(A => A.gpl + A.lag));
    if (!cm) { out.push(G); continue; }
    for (const c of cm) out.push(G.map((A, i) => Object.assign({}, A, { J: A.J.map(v => v * c[i]) })));
  }
  return out;
}
export const deviceCache = new WeakMap();
export const READINGS = { n: 0 };           // (how many readings were worked out, for the tests)
export function deviceMemo(el, fn, tag = '') {
  let M = deviceCache.get(lastTrace);
  if (!M) { M = new Map(); deviceCache.set(lastTrace, M); }
  const key = tag + readingKey(el);
  // (a reading taken while the diffracted field on a face was still being worked out is not this trace's own, and a
  // sweep keeps its steps' traces: it stands only until an answer comes, answersGen, and is then taken again)
  const c = M.get(key);
  if (c && (!c.late || !STUDY.step && c.gen === answersGen)) return c.v;
  READINGS.n++;
  const late = answersLate, v = fn();
  M.set(key, { v, late: answersLate !== late, gen: answersGen });
  return v;
}
/* What a fibre takes in: per launch, |<E, mode>|^2 for each polarisation */
/* The error function (Abramowitz and Stegun 7.1.26, to 1.5e-7) */
export function erfA(x) {
  const s = Math.sign(x), a = Math.abs(x), t = 1 / (1 + 0.3275911 * a);
  return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a));
}
/* A multimode fibre takes in what lands on its core (radius a) inside its acceptance cone:
   the share of each beam's power on the core, times the share of its angular spectrum
   (Gaussian, the beam's far-field half-angle, tilted by its angle to the axis) inside +-NA
   in each plane. A product of the two, where the real acceptance is a phase-space overlap:
   good for a fibre the light fills or under-fills, rougher near its edges. */
/* A many-mode arrival's power at a point of the face, to a constant: arrivalField's own sum for a beam of modes
   (A.QM), with everything that is the same at every point taken out of the point's work. The modes' Gouy phases
   and amplitudes are one complex number a mode; the phase all the modes share drops out of the power; and the
   Hermite polynomials are run up once by their recurrence in place of once a mode. Many times faster where a
   multimode fibre's own light comes back to it in tens of modes, and the same number. */
function modePower(A) {
  const M = A.QM, c0 = Math.cos(M.th), s0 = Math.sin(M.th), k = 2 * Math.PI / A.lam0, hx = A.vs ? 1 / Math.sqrt(1 + A.vs * A.vs) : 1, ez = (A.vs || 0) * hx;
  const Qf = QRot(M.Q, M.th), qa = Qf[0], qb = Qf[3], iaI = -qa[1] / (qa[0] ** 2 + qa[1] ** 2), ibI = -qb[1] / (qb[0] ** 2 + qb[1] ** 2);
  const sa = Math.SQRT2 / qW(qa, A.lam0), sb = Math.SQRT2 / qW(qb, A.lam0), n = M.comps.length;
  const mxs = new Int32Array(n), mys = new Int32Array(n), Cr = new Float64Array(n), Ci = new Float64Array(n);
  let NX = 0, NY = 0;
  M.comps.forEach(([mx, my, ar, ai], c) => {
    let f = 1; for (let i = 2; i <= mx; i++) f *= i; for (let i = 2; i <= my; i++) f *= i;
    const nrm = 1 / Math.sqrt(Math.pow(2, mx + my) * f), g = -mx * M.psi[0] - my * M.psi[1], cg = Math.cos(g), sg = Math.sin(g);
    mxs[c] = mx; mys[c] = my; Cr[c] = nrm * (cg * ar - sg * ai); Ci[c] = nrm * (cg * ai + sg * ar);
    NX = Math.max(NX, mx); NY = Math.max(NY, my);
  });
  const HX = new Float64Array(NX + 1), HY = new Float64Array(NY + 1);
  const fill = (H, N, x) => { H[0] = 1; if (N > 0) H[1] = 2 * x; for (let i = 1; i < N; i++) H[i + 1] = 2 * x * H[i] - 2 * i * H[i - 1]; };
  const u0 = A.u0, v0 = A.v0 || 0, ldx = A.ldx, ldy = A.ldy, sloped = !!A.vs;
  const at = (u, v) => {
    const du = u - u0, dv = v - v0, xb = du * ldx, vv = sloped ? hx * dv - ez * ldy * du : dv, x1 = xb * c0 + vv * s0, y1 = -xb * s0 + vv * c0;
    fill(HX, NX, sa * x1); fill(HY, NY, sb * y1);
    let sr = 0, si = 0;
    for (let c = 0; c < n; c++) { const hh = HX[mxs[c]] * HY[mys[c]]; sr += hh * Cr[c]; si += hh * Ci[c]; }
    return Math.exp(k * (iaI * x1 * x1 + ibI * y1 * y1)) * (sr * sr + si * si);
  };
  // a single mode, level, its axes the face's own: x1 is the place along the face alone, y1 the height alone
  if (n === 1 && !sloped && Math.abs(s0) < 1e-12) {
    const mx = mxs[0], my = mys[0], cc = Cr[0] * Cr[0] + Ci[0] * Ci[0];
    at.split = [u => { const x1 = (u - u0) * ldx * c0; fill(HX, NX, sa * x1); return Math.exp(k * iaI * x1 * x1) * HX[mx] * HX[mx] * cc; },
      v => { const y1 = (v - v0) * c0; fill(HY, NY, sb * y1); return Math.exp(k * ibI * y1 * y1) * HY[my] * HY[my]; }];
  }
  return at;
}
/* (Kept by what it depends on: the core, the acceptance and the arrival's shape and place on the face, not its
   strength, polarisation or phase. A fibre network is solved in passes and a spectrum arrives slice by slice, so the
   same arrival is asked for many times in one trace, and again on every trace that leaves that beam where it was.) */
const MM_SHARES = new Map();
export function mmShare(el, A) {
  if (A.fieldAt) return fieldMmShare(el, A);
  if (A.cut) return mmShareOf(el, A);                      // (its cuts are not in the key)
  const M = A.QM, key = JSON.stringify([el.core, el.na, A.lam0, A.u0, A.v0 || 0, A.vs || 0, A.ldx, A.ldy, A.qx, A.qy, A.Q || 0, A.comps || 0, M ? [M.th, M.Q, M.psi, M.comps] : 0]);
  let sh = MM_SHARES.get(key);
  if (sh === undefined) { if (MM_SHARES.size > 30000) MM_SHARES.clear(); sh = mmShareOf(el, A); MM_SHARES.set(key, sh); }
  return sh;
}
function mmShareOf(el, A) {
  const a = el.core / 2 * 1e-3, NA = el.na;
  // a higher-order mode reaches sqrt(2N + 1) times as far, and spreads that much faster
  const fM = A.comps ? Math.sqrt(Math.max(...A.comps.map(c => 2 * (c[0] + c[1]) + 1))) : 1;
  const wx = qW(A.qx, A.lam0), wy = qW(A.qy, A.lam0), L = Math.max(a, 3 * fM * Math.max(wx, wy)), N = 64, d = 2 * L / N;
  let on = 0, all = 0;
  const pAt = A.QM ? modePower(A) : (u, v) => { const E = arrivalField(A, u, v); return E[0] ** 2 + E[1] ** 2 + E[2] ** 2 + E[3] ** 2; };
  if (pAt.split) {
    // one mode with its axes along the face's: its power is one factor along the face times one up it, a row of each
    const fu = new Float64Array(N), fv = new Float64Array(N), a2 = a * a;
    for (let i = 0; i < N; i++) { const t = -L + (i + 0.5) * d; fu[i] = pAt.split[0](t); fv[i] = pAt.split[1](t); }
    for (let i = 0; i < N; i++) { const u = -L + (i + 0.5) * d, lim = a2 - u * u; for (let j = 0; j < N; j++) { const v = -L + (j + 0.5) * d, p = fu[i] * fv[j]; all += p; if (v * v <= lim) on += p; } }
  } else for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const u = -L + (i + 0.5) * d, v = -L + (j + 0.5) * d, p = pAt(u, v);
    all += p; if (u * u + v * v <= a * a) on += p;
  }
  const th = q => fM * A.lam0 / (Math.PI * Math.sqrt(A.lam0 * q[1] / Math.PI));     // far-field half-angle from q's waist
  // its tilt to the fibre's axis across, and up (a beam arriving sloped, or a tip tipped)
  const tilt = Math.atan2(Math.abs(A.ldy), Math.abs(A.ldx)), tiltV = Math.atan(Math.abs(A.vs || 0));
  const ang = (t0, t) => 0.5 * (erfA(Math.SQRT2 * (NA - t) / t0) + erfA(Math.SQRT2 * (NA + t) / t0));
  return (all > 0 ? on / all : 0) * ang(th(A.qx), tilt) * ang(th(A.qy), tiltV);
}
/* ---------- The diffracted field on a face ----------
   A fibre tip, a receiving horn and a spectrometer's entrance read the diffracted field where it arrives (pd-cavity.js
   faceFieldResult): each leg ending on the face is an arrival whose field at a point of the face is the leg's own
   (segFieldAt: its samples, with the phase of its path, its slope across the face and its curvature), in power per unit
   face area like a Gaussian arrival's. So the mode overlaps and the slit's sum below are the same sums in both models, and
   what clips, aberrates or diffracts the light before the face counts as it does to the light. */
export const readsFaceField = el => !!el && (el.type === 'fibre' || el.type === 'spectrometer' || !!el.arr || (!!el.mmw && !el.mmw.part && el.type === 'detector'));
const FIELD_ARR = new WeakMap();
let fieldLegsN = 0;
export function fieldArrivals(el) {
  const legs = faceFieldResult(el);
  if (!legs) return null;
  let M = FIELD_ARR.get(legs);
  if (!M) { M = new Map(); M.n = ++fieldLegsN; FIELD_ARR.set(legs, M); }
  const k = JSON.stringify([el.x, el.y, el.z, el.angle, el.tip, el.roll, el.length]);
  if (!M.has(k)) M.set(k, Object.assign(fieldArrivalsOf(el, legs, M.n), legs.old ? { old: true } : {}));
  return M.get(k);
}
function fieldArrivalsOf(el, legs, n) {
  const f = frame(el), a0 = el.angle * deg, sYx = -Math.sin(a0), sYy = Math.cos(a0), half = Math.max(el.length || 0, 1e-3) / 2 + (el.arr ? 2.5 * el.arr.pitch : 0);        // (a plate of lenslets goes on past the pixels, wfsField)
  return legs.map((h2, i) => {
    const b = h2.sg.b, src = getEl(h2.sg.src);
    if (!src) return null;
    const fn = segFieldAt(h2, sYx, sYy, el.type !== 'fibre' ? half * Math.SQRT2 : el.mm ? el.core / 2 * 1e-3 : 3.5 * tipModeW(el, b.nm)), hx = h2.vs ? 1 / Math.sqrt(1 + h2.vs * h2.vs) : 1;
    // power per unit area of the face: |E|^2 over the beam's representative power, the beam's cross-section met at a slant
    const sc = Math.sqrt(Math.abs(h2.p) * hx / (h2.sg.repr || 1));
    const fieldAt = (u, v) => { const E = fn(u, v); return E ? [E[0] * sc, E[1] * sc, E[2] * sc, E[3] * sc] : null; };
    // where it lands: four widths round it, across (stretched by its slant) and up
    const wx = (h2.st.wx || h2.st.w) / (Math.abs(h2.p) || 1), wy = h2.st.wy || h2.st.w, c = h2.lz || 0;
    const win = [h2.ly - 4 * wx, h2.ly + 4 * wx, c - 4 * wy, c + 4 * wy];
    // its power on the whole of it, from the field's own samples (the face's share of it is the reader's to take)
    // (a polarised field on the 2D engine carries its Jones vector itself; any other is its profile's, times the beam's)
    const Jb = popJ(b), jn = Math.hypot(Jb[0], Jb[1], Jb[2], Jb[3]) || 1, Jn = Math.sqrt(h2.st.power / (h2.sg.repr || 1)) * (h2.G.re2 ? 1 : jn);
    const [ldx, ldy] = toLocalDir(f, b.dx, b.dy), lam0 = b.nm * 1e-6;
    return { fieldAt, win: [Math.max(win[0], -half), Math.min(win[1], half), Math.max(win[2], -half), Math.min(win[3], half)],
      J: Jb.map(v => v / jn * Jn), Jn, nm: b.nm, lam0, coh: h2.sg.coh, src, b: (lastTrace.beams || [])[h2.sg.i] || b,
      gpl: (b.gpl || 0) + (b.ng || b.n || 1) * b.len, lag: h2.lag || 0, u0: h2.ly, v0: c, vs: h2.vs || 0, ldx, ldy, opl: 0,
      // (what a network's memo compares: the field's own, leg by leg; n, which answer it is)
      qx: 'field' + n + ':' + i, qy: null };
  }).filter(Boolean);
}
/* is a face's field still being worked out (on the page, by the field worker)? What is read meanwhile, if anything, is
   from the field as it last was */
export const facePending = el => { if (lightMode() !== 'field' || !readsFaceField(el)) return false; const A = fieldArrivals(el); return !A || !!A.old; };
/* A multimode fibre from the field: the light on its core whose plane waves come within its NA. The field on the core is
   taken to its angular spectrum (a 2D Fourier transform of the core's field, zero-padded round it), and the share of that
   spectrum within sin(theta) <= NA kept: the guided modes' phase space, the core by the cone, as the field fills it. */
const MM_FIELD = new WeakMap();
function fieldMmShare(el, A) {
  let M = MM_FIELD.get(A);
  if (!M) { M = new Map(); MM_FIELD.set(A, M); }
  const key = el.core + '|' + el.na;
  if (M.has(key)) return M.get(key);
  const a = el.core / 2 * 1e-3, NA = Math.min(1, el.na), lam = A.lam0;
  // samples across the core fine enough for the cone (the transform's edge at 2 NA, and at least 64 across), padded four times
  let n = 64; while (n < 256 && 2 * a / n > lam / (4 * Math.max(NA, 0.05))) n *= 2;
  const d = 2 * a / n, P = 4 * n, re = new Float64Array(P * P), im = new Float64Array(P * P), re2 = new Float64Array(P * P), im2 = new Float64Array(P * P);
  let onCore = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const u = -a + (i + 0.5) * d, v = -a + (j + 0.5) * d;
    if (u * u + v * v > a * a) continue;
    const E = arrivalField(A, u, v), o = (j + (P - n) / 2) * P + i + (P - n) / 2;
    re[o] = E[0]; im[o] = E[1]; re2[o] = E[2]; im2[o] = E[3];
    onCore += E[0] ** 2 + E[1] ** 2 + E[2] ** 2 + E[3] ** 2;
  }
  onCore *= d * d;
  const pin = A.Jn * A.Jn;
  let share = 0;
  if (onCore > 0 && pin > 0) {
    fft2c(re, im, P); fft2c(re2, im2, P);
    // spatial frequency of bin m: (m - P/2) / (P d); its sine (m - P/2) lam / (P d)
    const s = lam / (P * d);
    let all = 0, inCone = 0;
    for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) {
      const o = j * P + i, w = re[o] ** 2 + im[o] ** 2 + re2[o] ** 2 + im2[o] ** 2, sx = (i - P / 2) * s, sy = (j - P / 2) * s;
      all += w; if (sx * sx + sy * sy <= NA * NA) inCone += w;
    }
    share = all > 0 ? (inCone / all) * Math.min(1, onCore / pin) : 0;
  }
  M.set(key, share);
  return share;
}
/* a centred 2D transform of a P by P grid, in place (rows, then columns) */
function fft2c(re, im, P) {
  const r = new Float64Array(P), m = new Float64Array(P);
  for (let j = 0; j < P; j++) { for (let i = 0; i < P; i++) { r[i] = re[j * P + i]; m[i] = im[j * P + i]; } cdft(r, m, -1); for (let i = 0; i < P; i++) { re[j * P + i] = r[i]; im[j * P + i] = m[i]; } }
  for (let i = 0; i < P; i++) { for (let j = 0; j < P; j++) { r[j] = re[j * P + i]; m[j] = im[j * P + i]; } cdft(r, m, -1); for (let j = 0; j < P; j++) { re[j * P + i] = r[j]; im[j * P + i] = m[j]; } }
}
/* What a part does not read in the bench's light model, and why ('' when it reads it). A fibre tip's or a horn's mode
   takes a beam's field, which rays do not carry, and is not yet taken from the diffracted field; nor are a spectrometer's
   lasers. Each such part reads nothing then, and says so, rather than another model's figure. */
export function notRead(el) {
  const mode = lightMode();
  if (el && el.type === 'particle' && mode !== 'field') return 'A particle\u2019s forces and the light it scatters are worked out in the diffracted field: Settings \u203a Diffracted field';
  if (!el) return '';
  // (an LED is read from its rays in every light model)
  if ((el.type === 'detector' || el.type === 'ccd') && !el.mmw) return (mode === 'rays' && twoPaths(el)) || ledPaths(el);
  if (mode === 'gauss') return '';
  const tip = el.type === 'fibre' || !!el.mmw;
  if (tip && mode === 'rays') return (el.mmw ? 'A horn' : 'A fibre') + '\u2019s mode takes a beam\u2019s field, which rays do not carry: read it with Gaussian beams or the diffracted field';
  return '';
}
/* the light an arrival brings, of its laser's: a beam cut on its way (beamCuts) has the amplitude it had before its cuts, which
   its shadows take out again where it lands, so what arrives is what they let through of it */
const arrivedOf = A => (A.J[0] ** 2 + A.J[1] ** 2 + A.J[2] ** 2 + A.J[3] ** 2) * (A.kept ?? 1);
export function fibreCoupling(el) {
  if (notRead(el)) return null;
  if (el.mm) return deviceMemo(el, () => {
    const arr = faceArrivals(el);
    if (!arr.length && !scatFace(el).length) return null;
    let inMw = 0, coupledMw = 0, pinS = 0, gotS = 0;
    for (const A of arr) {
      const pin = arrivedOf(A), got = (A.J[0] ** 2 + A.J[1] ** 2 + A.J[2] ** 2 + A.J[3] ** 2) * mmShare(el, A), P = A.b.lmw;
      pinS += pin; gotS += got; inMw += pin * P; coupledMw += got * P;
    }
    // a particle's scattered light: its rays that land on the core within the acceptance angle
    const f = frame(el), aC = el.core / 2 * 1e-3, thA = Math.asin(Math.min(1, el.na));
    for (const C of scatFace(el)) if (!C.wave) for (const r of C.rays) {
      const [ldx] = toLocalDir(f, r.d[0], r.d[1]), ok = r.u * r.u + r.v * r.v <= aC * aC && Math.acos(Math.min(1, Math.abs(ldx))) <= thA;
      inMw += r.pw * C.lmw; if (ok) coupledMw += r.pw * C.lmw;
    }
    return { eff: inMw > 0 && pinS === 0 ? coupledMw / inMw : pinS > 0 ? gotS / pinS : 0, mw: coupledMw, inMw, mode: null, share: gotS, mm: true };
  });
  return deviceMemo(el, () => {
    const arr = faceArrivals(el), cones = scatFace(el).filter(C => !C.wave), used = new Set();
    if (!arr.length && !cones.length) return null;
    const N = 96;
    let inMw = 0, coupledMw = 0, arrivingShare = 0, coupledShare = 0, mode = null;
    // a particle's scattered light with no beam of its laser here: what its mode overlap takes in, a cone at a time
    const modeAt = nm => { let m = fibreMode(el.core, el.na, nm); if (el.coll > 0) m = Object.assign({}, m, { w: tipModeW(el, nm) }); return m; };
    for (const G of groupsOf(arr)) {
      const nm = G[0].nm;
      mode = fibreMode(el.core, el.na, nm); if (el.coll > 0) mode = Object.assign({}, mode, { w: tipModeW(el, nm) });
      const wf = mode.w, L = 3.5 * wf, d = 2 * L / N;
      let cs = [0, 0], cp = [0, 0], pin = 0;
      for (const A of G) pin += arrivedOf(A);
      const mAmp = Math.sqrt(2 / (Math.PI * wf * wf));
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const u = -L + (i + 0.5) * d, v = -L + (j + 0.5) * d;
        const M = mAmp * Math.exp(-(u * u + v * v) / (wf * wf));
        for (const A of G) {
          const E = arrivalField(A, u, v);
          cs[0] += E[0] * M; cs[1] += E[1] * M; cp[0] += E[2] * M; cp[1] += E[3] * M;
        }
      }
      const P = G[0].b.lmw;           // amplitudes are against the laser's own source, this line's share of it
      // scattered light of the same laser adds to the overlap as a field (its amplitudes against this line's)
      for (const C of cones) {
        if (!C.coh || C.coh !== G[0].b.coh || G[0].coh.indexOf('#m') >= 0 || used.has(C) || !(P > 0)) continue;
        used.add(C);
        const o = scatModeAmp(el, C, wf), k = Math.sqrt(C.lmw / P) / (d * d), dg = 0.5 * ((C.gj0 || 0) - (G[0].gj || 0)), c = Math.cos(dg), sn = Math.sin(dg);
        cs[0] += k * (o[0] * c - o[1] * sn); cs[1] += k * (o[0] * sn + o[1] * c); cp[0] += k * (o[2] * c - o[3] * sn); cp[1] += k * (o[2] * sn + o[3] * c);
        for (const r of C.rays) pin += r.pw * C.lmw / P;
      }
      const got = (cs[0] ** 2 + cs[1] ** 2 + cp[0] ** 2 + cp[1] ** 2) * d * d * d * d;
      arrivingShare += pin; coupledShare += got;
      inMw += pin * P; coupledMw += got * P;
    }
    let scMw = 0;
    for (const C of cones) {
      if (used.has(C)) continue;
      mode = modeAt(C.nm);
      const o = scatModeAmp(el, C, mode.w), got = o[0] ** 2 + o[1] ** 2 + o[2] ** 2 + o[3] ** 2;
      let pin = 0; for (const r of C.rays) pin += r.pw;
      inMw += pin * C.lmw; coupledMw += got * C.lmw; scMw += got * C.lmw;
      if (arrivingShare === 0) { arrivingShare = pin; coupledShare = got; }
    }
    return { eff: inMw > 0 && cones.length ? coupledMw / inMw : arrivingShare > 0 ? coupledShare / arrivingShare : 0, mw: coupledMw, inMw, mode, share: coupledShare, ...(cones.length ? { scat: cones.length } : {}) };
  });
}
/* A receiving horn takes in the overlap of the arriving field with its own aperture mode: the
   field its horn would launch (horns.js), on a phase front converging on the horn's apex, the
   slant length L behind the aperture. The mode is of one polarisation (pol: s, out of the bench
   plane, or p), with its cross-polar part across it; a horn set to take both polarisations
   (a dual-polarisation horn, or one feeding a bolometer) takes each by the co-polar field.
   Fields of one launch add; separate launches add as powers. In mW, and the share; and by
   source (lines), for a mixer behind it. */
const HORN_GRIDS = new Map();
function hornGrid(H, kind, a, N, L, d, wa) {
  const key = [kind, a, N, L, d, H.field ? '' : wa].join('|');
  let G = HORN_GRIDS.get(key);
  if (G && G.H === H) { HORN_GRIDS.delete(key); HORN_GRIDS.set(key, G); return G; }
  const mc = new Float64Array(N * N), mx = new Float64Array(N * N), rr = new Float64Array(N * N);
  let pm = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const u = -L + (i + 0.5) * d, v = -L + (j + 0.5) * d, o = i * N + j;
    const F = H.field ? H.field(u / a, v / a) : [Math.exp(-(u * u + v * v) / (wa * wa)), 0];
    mc[o] = F[0]; mx[o] = F[1]; rr[o] = u * u + v * v; pm += F[0] * F[0] + F[1] * F[1];
  }
  G = { H, mc, mx, rr, pm };
  HORN_GRIDS.set(key, G);
  while (HORN_GRIDS.size > 8) HORN_GRIDS.delete(HORN_GRIDS.keys().next().value);
  return G;
}
export function rfCoupling(el) {
  if (notRead(el)) return null;
  return deviceMemo(el, () => {
    const arr = faceArrivals(el);
    if (!arr.length) return null;
    // the grid over the whole aperture (a diagonal horn's reaches sqrt2 a out), at about the same spacing
    const rf = el.mmw, H = HORN_FIELDS[rf.kind] || HORN_FIELDS.corrugated, a = rf.a, ext = H.field ? H.ext || 1 : 1, N = Math.ceil(96 * ext);
    let inMw = 0, coupledMw = 0, inS = 0, gotS = 0, beam = null;
    const lines = new Map();
    for (const G of groupsOf(arr)) {
      const nm = G[0].nm, B = rfBeam(rf, C_NM_GHZ / nm), wa = B.wa, k = 2 * Math.PI / B.lam, L = H.field ? 1.02 * ext * a : 3.5 * wa, d = 2 * L / N;
      beam = B;
      // the mode on the grid, [co, cross] at each point, of unit power (the same for the same horn and grid: kept, as it
      // is asked for again at every trace while a part is dragged or a sweep plays)
      const { mc, mx, rr, pm } = hornGrid(H, rf.kind, a, N, L, d, wa);
      const mAmp = 1 / Math.sqrt(pm * d * d);
      let cr = 0, ci = 0, pin = 0;
      let c2r = 0, c2i = 0;                                 // the other polarisation, when the horn takes both
      for (const A of G) pin += arrivedOf(A);
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const o = i * N + j;
        if (!mc[o] && !mx[o]) continue;
        const u = -L + (i + 0.5) * d, v = -L + (j + 0.5) * d;
        // the mode, M = |M| e^{+i k r^2 / 2L} (the field going as e^{-ikz}): conj(M) multiplies the field
        const ph = k * rr[o] / (2 * B.R), cs = Math.cos(ph), sn = Math.sin(ph);
        const co = mAmp * mc[o], cx = mAmp * mx[o];
        // the mode's two components: along s and p
        const Ms = rf.pol === 'p' ? cx : co, Mp = rf.pol === 's' ? cx : co;
        for (const A of G) {
          const E = arrivalField(A, u, v);
          if (rf.pol === 'both') {
            cr += (E[0] * cs + E[1] * sn) * co; ci += (E[1] * cs - E[0] * sn) * co;
            c2r += (E[2] * cs + E[3] * sn) * co; c2i += (E[3] * cs - E[2] * sn) * co;
          } else {
            cr += (E[0] * cs + E[1] * sn) * Ms + (E[2] * cs + E[3] * sn) * Mp;
            ci += (E[1] * cs - E[0] * sn) * Ms + (E[3] * cs - E[2] * sn) * Mp;
          }
        }
      }
      const got = (cr * cr + ci * ci + c2r * c2r + c2i * c2i) * d * d * d * d;
      const root = splitRoot(G[0].src), P = G[0].b.lmw;
      inS += pin; gotS += got; inMw += pin * P; coupledMw += got * P;
      const key = root.id, ln = lines.get(key) || { id: key, ghz: C_NM_GHZ / nm, mw: 0, inMw: 0, got: 0, ph: 0, top: -1 };
      ln.mw += got * P; ln.inMw += pin * P; ln.got += got;
      const [pr, pi] = cr * cr + ci * ci >= c2r * c2r + c2i * c2i ? [cr, ci] : [c2r, c2i];   // the phase of the stronger polarisation
      if (got > ln.top) { ln.top = got; ln.ph = Math.atan2(pi, pr); }
      lines.set(key, ln);
    }
    return { eff: inS > 0 ? gotS / inS : 0, mw: coupledMw, inMw, beam, lines: [...lines.values()] };
  }, 'rf');
}
/* whether a beam reaches a face twisted: a higher-order one whose axes parts at odd angles to each other turned apart */
export const facesTwisted = el => deviceMemo(el, () => facesOf(el).flatMap(faceArrivals).some(A => A.QM && A.QM.twisted), 'twisted');
/* A photodiode's reading as a worker gives it, for the trace the page has (page/workers.js figWaits): what it is kept
   under, whether it is there, and putting it there */
export const readingKey = el => el.id + JSON.stringify(el);
export const readingKept = el => { const M = deviceCache.get(lastTrace); return !!(M && M.has(readingKey(el))); };
export function readingKeep(T, key, { r, twisted }) {
  let M = deviceCache.get(T);
  if (!M) deviceCache.set(T, M = new Map());
  M.set(key, { v: r, late: false, gen: answersGen }); M.set('twisted' + key, { v: twisted, late: false, gen: answersGen });
}
/* What the shapes on a photodiode (face-sum.js feetOf) make there, each with itself and with each other: the integral over its
   active area of one's field times the other's conjugate, as the sum over cells of detectorReading, a set of those that
   reach one another at a time: [{ on: which shapes, M: x n + y -> [re, im, and on a QPD the same for its quarters] }], y from x on */
function footPairs(feet, { a, b, rect }, g, qpd) {
  const in2 = roundCut([{ p: [0, 1, 0], q: [0, 0, 1], r2: a * a }]);
  return faceGrids(feet, a, arrivalWindow(feet, a, b), 128, 128, b).map(({ G, W, U, V }) => {
    const n = G.length, nv = V.length, size = U.length * nv, M = new Map();
    const S = G.map((A, q) => {
      const I = cellsIn(U, W[q][0], W[q][1]), J = cellsIn(V, W[q][2], W[q][3]), lit = cellsLit(A.cut, U, V, I, J), re = new Float64Array(size), im = new Float64Array(size), on = new Uint8Array(size);
      arrivalOn(A, U, V, I, J, lit, (i, n0, F) => { for (let j = 0, o = i * nv + J[0]; j < J[1] - J[0]; j++, o++) if (lit[n0 + j]) { on[o] = lit[n0 + j]; re[o] = F[0][j]; im[o] = F[1][j]; } });
      return { re, im, on, cut: A.cut };
    });
    for (let x = 0; x < n; x++) for (let y = x; y < n; y++) M.set(x * n + y, { re: 0, im: 0, qr: qpd ? [0, 0, 0, 0] : null, qi: qpd ? [0, 0, 0, 0] : null });
    for (let i = 0, o = 0; i < U.length; i++) for (let j = 0; j < nv; j++, o++) {
      const { x: u, d: du } = U[i], { x: v, d: dv } = V[j], r = Math.sqrt(u * u + v * v), rimBand = Math.sqrt(du * du + dv * dv);
      if (!rect && r > a + rimBand) continue;
      const nearRim = !rect && Math.abs(r - a) < rimBand, share = (f, h) => cellShare(cutBoth(nearRim && in2, f, h), u, v, du / 2, dv / 2);
      let all = nearRim ? -1 : 1;
      for (let x = 0; x < n; x++) {
        const A = S[x];
        if (!A.on[o]) continue;
        const f = A.on[o] === 2 ? A.cut : null, own = f ? share(f) : all < 0 ? (all = share()) : all;
        for (let y = x; y < n; y++) {
          const B = S[y];
          if (!B.on[o]) continue;
          const h = B.on[o] === 2 ? B.cut : null, w = (y === x || h === f || !h ? own : !f ? share(h) : share(f, h)) * du * dv;
          if (!w) continue;
          const t = M.get(x * n + y), re = w * (A.re[o] * B.re[o] + A.im[o] * B.im[o]), im = y === x ? 0 : w * (A.im[o] * B.re[o] - A.re[o] * B.im[o]);
          t.re += re; t.im += im;
          if (qpd) { qpdAdd(t.qr, u, v, re, g, du, dv); if (im) qpdAdd(t.qi, u, v, im, g, du, dv); }
        }
      }
    }
    return { on: G.map(A => feet.indexOf(A)), M };
  });
}
/* The light of each launch on a photodiode (groupsOf's lists), by the shapes it comes in: [{ G, pw, q4 }] a list, as shares of its
   laser's power; null for one to be added up as fields, cell by cell: with no such shapes, with more than are worth their
   pairs, or so nearly dark that what is left of the pairs is their rounding */
function launchesByFeet(lists, AR, g, qpd) {
  const ways = lists.map(L => { const F = feetOf(L); return F && { F, key: ['P', AR.a, AR.b, !!AR.rect, qpd ? g : '', ...F.keys].join('|') }; }), times = new Map();
  ways.forEach((w, i) => w && times.set(w.key, (times.get(w.key) || 0) + lists[i].length));
  return ways.map((w, i) => {
    const n = w && w.F.feet.length;
    if (!w || !footHas(w.key) && n * (n + 1) / 2 > Math.max(10, times.get(w.key))) return null;
    const c = footAdd(w.F, lists[i].keys()), q4 = qpd ? [0, 0, 0, 0] : null;
    let pw = 0, most = 0;
    for (const { on, M } of footKept(w.key, () => footPairs(w.F.feet, AR, g, qpd))) for (let x = 0; x < on.length; x++) for (let y = x; y < on.length; y++) {
      const C = c.get(on[x]), D = c.get(on[y]), m = M.get(x * on.length + y), two = y === x ? 1 : 2;
      const cr = two * (C[0] * D[0] + C[1] * D[1] + C[2] * D[2] + C[3] * D[3]), ci = y === x ? 0 : two * (C[1] * D[0] - C[0] * D[1] + C[3] * D[2] - C[2] * D[3]);
      pw += cr * m.re - ci * m.im;
      if (y === x) most += cr * m.re;
      if (q4) for (let q = 0; q < 4; q++) q4[q] += cr * m.qr[q] - ci * m.qi[q];
    }
    return n > 1 && pw < 1e-9 * most ? null : { G: lists[i], pw, q4 };
  });
}
/* A balanced detector (core/det-pair.js): each of its two photodiodes read as any is, and what its one amplifier makes of the
   first's photocurrent less the second's. The shot noise is of all the light on both, whatever the difference comes to; of the
   difference, nothing is left where the two are alike but for the arithmetic's rounding, which is no light. pair: the two's own */
function pairReading(el) {
  const [a, b] = diodesOf(el).map(d => detectorReading(d)), refused = a.refused || b.refused, pending = a.pending || b.pending, k = pairK(el);
  const less = (p, q) => (Math.abs(p - q) <= 1e-12 * (Math.abs(p) + Math.abs(q)) ? 0 : p - q), P = less(a.mw, b.mw), I = less(a.mA, k * b.mA);
  if (refused) return { mw: 0, mA: 0, V: 0, sat: false, noiseV: 0, noiseI: 0, pending: false, field: false, refused, pair: [a, b], snr: null };
  const q = 1.602176634e-19, kT = 1.380649e-23 * 295, B = Math.PI / 2 * el.bandwidth;
  const i2 = 2 * q * (a.mA + b.mA + 2e-6 * el.dark) * 1e-3 * B + (el.gain > 0 ? 4 * kT * B / el.gain : 0) + (el.ampNoise * 1e-12) ** 2 * B;
  const noiseI = Math.sqrt(i2), V = I * 1e-3 * el.gain, sat = Math.abs(V) > el.vmax;
  return { mw: P, mA: I, V: Math.max(-el.vmax, Math.min(el.vmax, V)), sat, noiseV: noiseI * el.gain, noiseI, pending, field: a.field, pair: [a, b], snr: I && !sat ? 20 * Math.log10(Math.abs(I) * 1e-3 / noiseI) : null };
}
/* What a photodiode sees, and what its amplifier makes of it */
const NO_LIGHT = 1e-20;
export function detectorReading(el, apart) {
  return deviceMemo(el, () => {
    if (isPair(el)) return pairReading(el);
    if (el.mmw) {
      // a receiving horn: what its mode takes in, read by its front end (see elec.js for the two)
      const C = rfCoupling(el), P = C ? C.mw : 0, rf = el.mmw, kB = 1.380649e-23;
      if (rf.rx === 'mixer') {
        // the noise in the IF band, referred to the input, mW: k Tsys over the IF filter's noise bandwidth, its single
        // pole's (pi/2) ifbw (as elec.js filters it); a DSB mixer (T_rx quoted DSB) takes it in from both sidebands, twice
        const g = Math.pow(10, -rf.cl / 10), Tsys = rf.tant + rf.trx, ns = rf.sideband === 'dsb' ? 2 : 1, Bn = Math.PI / 2 * rf.ifbw * 1e6, Pn = ns * kB * Tsys * Bn * 1e3;
        const V = Math.sqrt(2 * 50 * P * 1e-3 * g);                                       // the IF tone's peak volts
        return { mw: P, ifMw: P * g, V, sat: false, noiseV: Math.sqrt(50 * Pn * 1e-3 * g), pending: facePending(el), field: true, rf: C, mixer: true, tsys: Tsys, mds: Pn, bn: Bn,   // noiseV rms
          floor: 10 * Math.log10(ns * kB * Tsys * 1e3), snr: P > 0 ? 10 * Math.log10(P / Pn) : null, lines: C ? C.lines.map(ln => Object.assign({ fif: Math.abs(ln.ghz - rf.lo) * 1e9 }, ln)) : [] };
      }
      // the NEP over the video bandwidth's noise bandwidth: a single pole at vbw (as elec.js filters it), (pi/2) vbw
      const V = P * 1e-3 * rf.rv, Bn = Math.PI / 2 * rf.vbw * 1e6, noiseV = rf.rv * rf.nep * 1e-12 * Math.sqrt(Bn);
      return { mw: P, V: Math.min(V, el.vmax), sat: V > el.vmax, noiseV, pending: facePending(el), field: true, rf: C, mds: rf.nep * 1e-12 * Math.sqrt(Bn) * 1e3, bn: Bn,
        snr: V > 0 && V <= el.vmax ? 20 * Math.log10(V / noiseV) : null };
    }
    const AR = pdArea(el), { a, b, rect } = AR, mode = apart ? 'gauss' : lightMode();      // (apart: chipMissed's)
    let I = 0, P = 0, pending = false;
    // (the light model decides what it reads: in the diffracted field, the field on its disc, being worked out meanwhile;
    // in Rays, one laser's light by two paths has a fringe rays cannot give)
    const no = notRead(el);
    if (no) return { mw: 0, mA: 0, V: 0, sat: false, noiseV: 0, noiseI: 0, pending: false, field: false, refused: no, ...(el.qpd ? { qpd: qpdReading(el, [0, 0, 0, 0], [0, 0, 0, 0], 0, 0) } : {}), snr: null };
    const F = mode === 'field' ? detectorFieldResult(el) : null;
    if (mode === 'field' && (!F || F.old)) pending = true;    // being worked out (F.old: read from the field as it last was)
    // Gaussian launches: |E|^2 over the active disc, fields added within each launch
    // (a QPD's quarters too, Q4 in mW and QI in mA: a cell of the grid its gap runs through goes to each side by how much of
    // it lies there, the rest to the gap)
    const qpd = !!el.qpd, g = qpd ? el.gap : 0, Q4 = qpd ? [0, 0, 0, 0] : null, QI = qpd ? [0, 0, 0, 0] : null;
    if (F) {
      const mA = L => (L || []).reduce((s, [nm, mw]) => s + mw * responsivity(el, nm), 0);
      P = F.mw; I = mA(F.byNm);
      if (qpd) for (let n = 0; n < 4; n++) { Q4[n] = (F.q4 ? F.q4[n] : 0); QI[n] = F.q4Nm ? mA(F.q4Nm[n]) : 0; }
    }
    let SCA = null;
    // (each launch's arrivals that reach one another, on a grid as fine as the smallest of them needs where it lands)
    const lists = mode === 'gauss' ? groupsOf(apart ? faceArrivals(el).map((A, i) => Object.assign({}, A, { coh: 'apart' + i })) : faceArrivals(el)) : [], byFeet = launchesByFeet(lists, AR, g, qpd);
    for (const { G, W, U, V, pw: pw0, q4: q40 } of lists.flatMap((L, i) => (byFeet[i] ? [byFeet[i]] : faceGrids(L, a, arrivalWindow(L, a, b), 128, 128, b)))) {
      let pw = pw0 || 0;
      const q4 = q40 || (qpd ? [0, 0, 0, 0] : null);
      if (pw0 === undefined) {
        // (light cut on its way is lit by its share of each cell across a cut's edge (arrivalField): the disc's own rim then
        // likewise, so a cut the size of the disc, its housing's bore, is the disc's rim and not a ring of half-lit cells)
        // each cell by the share of it the light reaches: inside the disc's rim and through each arrival's cuts (cellShare,
        // smooth as an edge moves). Two cuts overlap only where both let light through, so their fields interfere over that
        // share alone. A cut whose edge is the disc's rim (its housing's bore) is that rim, once
        // (a rectangle's edges are its grid's own, so no cell of it is crossed by them)
        // So: what lights a whole cell adds up there (E), and a cell an edge crosses has besides a list of the arrivals cut
        // in it (part), each with its field
        const in2 = roundCut([{ p: [0, 1, 0], q: [0, 0, 1], r2: a * a }]), nv = V.length, E = Array.from({ length: 4 }, () => new Float64Array(U.length * nv)), part = new Map();
        G.forEach((A, q) => {
          const I = cellsIn(U, W[q][0], W[q][1]), J = cellsIn(V, W[q][2], W[q][3]), lit = cellsLit(A.cut, U, V, I, J);
          arrivalOn(A, U, V, I, J, lit, (i, n0, F) => {
            const o = i * nv + J[0], nj = J[1] - J[0];
            if (A.fieldAt || A.J[0] || A.J[1]) addWhole(F[0], F[1], lit, n0, nj, E[0], E[1], o);
            if (A.fieldAt || A.J[2] || A.J[3]) addWhole(F[2], F[3], lit, n0, nj, E[2], E[3], o);
            for (let q = 0; q < nj; q++) if (lit[n0 + q] === 2) { let L = part.get(o + q); if (!L) part.set(o + q, L = []); L.push({ f: A.cut, e: [F[0][q], F[1][q], F[2][q], F[3][q]] }); }
          });
        });
        for (let i = 0, o = 0; i < U.length; i++) for (let j = 0; j < nv; j++, o++) {
          const { x: u, d: du } = U[i], { x: v, d: dv } = V[j], r = Math.sqrt(u * u + v * v), rimBand = Math.sqrt(du * du + dv * dv), L = part.get(o);
          if (!rect && r > a + rimBand || !L && !E[0][o] && !E[1][o] && !E[2][o] && !E[3][o]) continue;
          const nearRim = !rect && Math.abs(r - a) < rimBand, share = (f, h) => cellShare(cutBoth(nearRim && in2, f, h), u, v, du / 2, dv / 2);
          const e0 = E[0][o], e1 = E[1][o], e2 = E[2][o], e3 = E[3][o], whole = e0 * e0 + e1 * e1 + e2 * e2 + e3 * e3;
          let c = whole && (nearRim ? share() : 1) * whole;
          if (L) for (let x = 0; x < L.length; x++) {
            const { f, e } = L[x], own = share(f);
            if (!own) continue;
            c += own * (e[0] * e[0] + e[1] * e[1] + e[2] * e[2] + e[3] * e[3] + 2 * (e[0] * e0 + e[1] * e1 + e[2] * e2 + e[3] * e3));
            for (let y = x + 1; y < L.length; y++) { const h = L[y].e; c += 2 * (L[y].f === f ? own : share(f, L[y].f)) * (e[0] * h[0] + e[1] * h[1] + e[2] * h[2] + e[3] * h[3]); }
          }
          if (!c) continue;
          c *= du * dv;
          pw += c;
          if (q4) qpdAdd(q4, u, v, c, g, du, dv);
        }
      }
      const k = G[0].b.lmw, mw = pw * k, R = responsivity(el, G[0].nm);
      P += mw; I += mw * R;
      if (q4) for (let n = 0; n < 4; n++) { Q4[n] += q4[n] * k; QI[n] += q4[n] * k * R; }
    }
    // a particle's scattered light: its own power, and its interference with the beams of its laser that land here
    if (!viaCavity(el)) {
      SCA = scatOnDisc(el, AR, g);
      P += SCA.mw;
      let Is = 0;
      for (const [nm, mw] of SCA.byNm) Is += mw * responsivity(el, nm);
      I += Is;
      // (its quarters at the scattered light's own responsivity, its colours together)
      if (qpd) { const R = SCA.mw ? Is / SCA.mw : responsivity(el, benchNms()[0]); for (let n = 0; n < 4; n++) { Q4[n] += SCA.q4[n]; QI[n] += SCA.q4[n] * R; } }
    }
    // ray fans, ray by ray: each launched ray carries its share of its source's power
    const hits = (lastTrace.screens[el.id] || []).filter(t => !t.chief);
    // (rays of a source with no beam; in the diffracted field, only of one whose light has no field here, a lamp: an even
    // illumination's fan arrives as its field)
    const asField = new Set(mode === 'field' ? (lastTrace.beams || []).filter(b => b.endEl === el.id).map(b => b.src) : []);
    const share = rayShares();
    for (const t of hits) {
      const src = getEl(t.id.split(':')[0]);
      if (!src || beamOn(src) || asField.has(src.id)) continue;
      const mw = t.w * sourceMw(splitRoot(src)) * share(src), R = responsivity(el, t.nm);
      P += mw; I += mw * R;
      if (qpd) { const q4 = [0, 0, 0, 0]; qpdAdd(q4, t.y, t.z || 0, mw, g); for (let n = 0; n < 4; n++) { Q4[n] += q4[n]; QI[n] += q4[n] * R; } }
    }
    // (behind crossed polarisers what is left is the rounding of the sums, some 1e-30 of the laser: no light)
    if (P < NO_LIGHT * Math.max(0, ...Object.values(lastTrace.srcMw || {}))) { P = I = 0; if (qpd) { Q4.fill(0); QI.fill(0); } }
    // noise: shot noise on the photocurrent and dark current, the feedback resistor's
    // Johnson noise, and the amplifier's own input current noise, all over the noise bandwidth: the
    // bandwidth is a single pole's 3 dB corner (as elec.js filters it), so white noise through it counts (pi/2) B
    const q = 1.602176634e-19, kT = 1.380649e-23 * 295, B = Math.PI / 2 * el.bandwidth, Ia = I * 1e-3;
    const i2 = 2 * q * (Ia + el.dark * 1e-9) * B + (el.gain > 0 ? 4 * kT * B / el.gain : 0) + (el.ampNoise * 1e-12) ** 2 * B;
    const noiseI = Math.sqrt(i2), V = Ia * pdGain(el), most = pdLimit(el);
    return { mw: P, mA: I, V: Math.min(V, most), sat: V > most, noiseV: noiseI * pdGain(el), noiseI, pending, field: !!F, ...(F && F.cut ? { cut: F.cut } : {}), ...(SCA && SCA.cones ? { scat: { mw: SCA.mw, cross: SCA.cross, mutual: SCA.mutual, cones: SCA.cones } } : {}),
      ...(qpd ? { qpd: qpdReading(el, Q4, QI, P, I) } : {}),
      // (none at the output's limit: what comes out there is the limit, not the light. A bare photodiode has none)
      snr: Ia > 0 && (el.diode || V <= most) ? 20 * Math.log10(Ia / noiseI) : null };
  }, apart ? 'apart|' : '');
}
/* What share of the light arriving at a free-space photodetector misses its chip (a balanced one's two): of all that ends on it, on
   the chip or on its housing, and for a bare photodiode of what goes by it too (the trace's tally), what the chip does not read.
   Beams that interfere on the chip are each read apart, as Gaussian beams: how much light a fringe leaves there is no measure of
   what missed it. null where it is not known: no light, light still on its way, light by way of a
   cavity (its power is its steady state's, not the sum of the passes traced), rays beside a bare photodiode, a particle's light */
export function chipMissed(el) {
  const t = lastTrace && lastTrace.tally && lastTrace.tally[el.bench], faces = facesOf(el), mode = lightMode();
  if (!t || el.mmw || notRead(el) || throughCavity(el) || mode === 'rays' && !detHoused(el)) return null;
  const all = [...new Set([el, ...faces])].reduce((a, f) => a + (t.ends[f.id] || 0) + (t.past[f.id] || 0), 0);
  let on = 0;
  for (const f of faces) {
    const coh = mode === 'rays' ? [] : faceArrivals(f).map(A => A.coh), r = coh.length > 400 ? null : detectorReading(f, new Set(coh).size < coh.length);
    if (!r || r.pending || r.refused || r.scat) return null;
    on += r.mw;
  }
  return all > NO_LIGHT ? Math.max(0, Math.min(1, 1 - on / all)) : null;
}

/* An LED's light by two paths adds as power where they differ by more than its coherence length, wavelength\u00b2 over its
   band (at which a fringe has under 3 % of its contrast left); nearer than that they interfere, which its rays do not work out,
   and this says so. Two paths are the same ray launched, come by different ways, with a polarisation in common. */
export function ledPaths(el) {
  if (!project.elements.some(isLedChip)) return '';
  const by = new Map(), led = new Map();
  for (const t of (lastTrace.screens[el.id] || [])) {
    if (t.chief) continue;
    const id = t.sid || t.id.split(':')[0];
    if (!led.has(id)) { const s = getEl(id); led.set(id, isLedChip(s) ? s : null); }
    const src = led.get(id); if (!src) continue;
    const k = t.id + '|' + t.nm + '|' + String(t.fam).replace(/@.*$/, ''), had = by.get(k) || [];
    for (const q of had) {
      if (q.path === t.path || !(Math.abs(q.opl - t.opl) < src.wavelength * src.wavelength * 1e-6 / src.bw)) continue;
      const re = q.sr * t.sr + q.si * t.si + q.pr * t.pr + q.pi * t.pi, im = q.sr * t.si - q.si * t.sr + q.pr * t.pi - q.pi * t.pr;
      if (re * re + im * im > 1e-6 * q.w * t.w) return 'Light of ' + src.name + ' reaches it by two paths nearly the same length, within its coherence length (' + +(src.wavelength * src.wavelength * 1e-3 / src.bw).toPrecision(2) + ' \u00b5m): they interfere there, and an LED\u2019s rays do not work that out. Make the paths differ by more and they add as powers';
    }
    had.push(t); by.set(k, had);
  }
  return '';
}
/* In the Rays model: a laser's light reaching a detector by two paths (a beam split and brought together again) has a
   fringe there that depends on their phases, which rays do not carry to a detector or a camera: it is not read, and this says why.
   A lamp's light by two paths adds as power, as it does. '' when nothing stands in the way. */
export function twoPaths(el) {
  const by = new Map();
  for (const t of (lastTrace.screens[el.id] || [])) {
    if (t.chief) continue;
    const src = getEl(t.sid || t.id.split(':')[0]);
    if (!src || src.lamp) continue;
    // (an unpolarised source is two launches, its s and p halves, which never interfere: each is asked by how many paths it comes)
    const root = splitRoot(src), k = root.id + '|' + t.nm + '|' + String(t.fam).replace(/@.*$/, '');
    if (!by.has(k)) by.set(k, { name: root.name, paths: new Set() });
    by.get(k).paths.add(t.id.split(':')[0] + '|' + t.fam + '|' + t.path);
  }
  for (const v of by.values()) if (v.paths.size > 1) return 'Light of ' + v.name + ' reaches it by ' + v.paths.size + ' paths: rays carry no phase to it, so the fringe between them is not worked out in Rays. Read it with Gaussian beams or the diffracted field';
  return '';
}
/* A screen in the Gaussian model: what lands on its face from the beams, each launch's beams added as fields
   (groupsOf), launches as powers, as a detector reads them, and the rays of sources with no beam (a lamp, an LED) added
   as powers (rays: [{ y, w (mW), sr, si, pr, pi (their field, of power w), nm }]; bins(lo, width, n): their profile in
   the same bins, coh, inc, cross in mW, each such source's rays binned as the Rays model bins them). Its power, polarisation, centroid and
   width from a grid over the light on its face (cut to its square), and its profile across it in nb bins, the light in
   each across the whole face's height: coh, the fields added; inc, the powers added; cross, how deep the fringes between
   one launch's beams run there. The same figures a screen's rays give (screenStats, binnedField), mW. */
export function gaussScreen(el, nb, rays, bins) {
  const arr = atMoment(faceArrivals(el), viewTime()), R = rays || [];
  if (!arr.length && !R.length) return null;
  const a = el.length / 2, G = groupsOf(arr), NV = 128, n = nb || 96;
  let lo = Infinity, hi = -Infinity, vlo = Infinity, vhi = -Infinity;
  for (const g of G) { const W = arrivalWindow(g, a); if (W[1] > W[0]) { lo = Math.min(lo, W[0]); hi = Math.max(hi, W[1]); vlo = Math.min(vlo, W[2]); vhi = Math.max(vhi, W[3]); } }
  for (const t of R) { lo = Math.min(lo, t.y); hi = Math.max(hi, t.y); }
  if (!(hi >= lo)) return { arr, power: 0, empty: true };
  if (!(hi > lo)) { lo -= 0.005; hi += 0.005; }
  const width = (hi - lo) / n, dv = vhi > vlo ? (vhi - vlo) / NV : 0;
  const coh = new Float64Array(n), inc = new Float64Array(n), cross = new Float64Array(n);
  let W0 = 0, I0 = 0, m1 = 0, mv = 0, m2 = 0, S0 = 0, S1 = 0, S2 = 0, S3 = 0;       // (I0: W0 were nothing to interfere)
  const perNm = new Map(), nmAdd = (nm, w, u, c, i = w) => { const P = perNm.get(nm) || { w: 0, i: 0, m: 0, q: 0, count: 0 }; P.w += w; P.i += i; I0 += i; P.m += w * u; P.q += w * u * u; P.count += c; perNm.set(nm, P); };
  const turns = new Map(), nth = new Map();
  if (dv > 0) for (const L of G) {
    const nm = L[0].nm || L[0].b.nm, one = ofMoment(L[0].coh), nt = nth.get(L[0].coh) || 0;
    nth.set(L[0].coh, nt + 1); let ns = 0;
    nmAdd(nm, 0, 0, L.length);
    const N = perNm.get(nm);
    // (those of its arrivals that reach one another, on a grid as fine as the smallest of them needs where it lands)
    for (const { G: g, W, U, V } of faceGrids(L, a, [lo, hi, vlo, vhi], n, NV)) {
      // the field summed at each cell, a pass at a time where it lands: the sum (s, p), each pass against the sum of those
      // before it (x: every pair once), and their powers added (ii)
      const nv = V.length, [sr, si, pr, pi, xr, xi, ii] = Array.from({ length: 7 }, () => new Float64Array(U.length * nv));
      g.forEach((A, q) => {
        const I = cellsIn(U, W[q][0], W[q][1]), J = cellsIn(V, W[q][2], W[q][3]), lit = cellsLit(A.cut, U, V, I, J), c = new Float64Array(J[1] - J[0]);
        arrivalOn(A, U, V, I, J, lit, (i, n0, [F0, F1, F2, F3]) => {
          // (light cut on its way: the share of the cell its cuts let it reach, as a detector counts it)
          for (let j = J[0], q = 0; j < J[1]; j++, q++) { const l = lit[n0 + q]; c[q] = l === 2 ? Math.sqrt(cellShare(A.cut, U[i].x, V[j].x, U[i].d / 2, V[j].d / 2)) : l; }
          if (A.fieldAt || A.J[0] || A.J[1]) addField(F0, F1, c, sr, si, xr, xi, ii, i * nv + J[0]);
          if (A.fieldAt || A.J[2] || A.J[3]) addField(F2, F3, c, pr, pi, xr, xi, ii, i * nv + J[0]);
        });
      });
      let X = null;
      if (one !== null) {
        const key = [one, nt, ns++, U.length, nv, U[0].x, U[U.length - 1].x, V[0].x, V[nv - 1].x].join('|');
        X = turns.get(key);
        if (!X) turns.set(key, X = { re: new Float64Array(U.length * nv), im: new Float64Array(U.length * nv), U, nv });
      }
      for (let i = 0, o = 0; i < U.length; i++) for (let j = 0; j < nv; j++, o++) {
        if (!ii[o]) continue;
        const { x: u, d: du, b } = U[i], { x: v, d: dw } = V[j], k = g[0].b.lmw * du * dw, r0 = sr[o], r1 = si[o], q0 = pr[o], q1 = pi[o];
        const Is = r0 * r0 + r1 * r1, Ip = q0 * q0 + q1 * q1, w = (Is + Ip) * k;
        coh[b] += w; inc[b] += ii[o] * k; if (X) { X.re[o] += xr[o] * k; X.im[o] += xi[o] * k; } else cross[b] += 2 * Math.hypot(xr[o], xi[o]) * k;
        W0 += w; m1 += w * u; mv += w * v; m2 += w * u * u; N.w += w; N.i += ii[o] * k; I0 += ii[o] * k; N.m += w * u; N.q += w * u * u;
        S0 += w; S1 += (Ip - Is) * k; S2 += 2 * (q0 * r0 + q1 * r1) * k; S3 -= 2 * (q1 * r0 - q0 * r1) * k;   // (the field's e^{-ikz} against the rays' convention: Im(Ep conj(Es)) the other way round)
      }
    }
  }
  for (const X of turns.values()) for (let i = 0, o = 0; i < X.U.length; i++) for (let j = 0; j < X.nv; j++, o++) cross[X.U[i].b] += 2 * Math.hypot(X.re[o], X.im[o]);
  // the rays of sources with no beam: their power where they land
  const RB = R.length && bins ? bins(lo, width, n) : null;
  if (RB) for (let b = 0; b < n; b++) { coh[b] += RB.coh[b]; inc[b] += RB.inc[b]; cross[b] += RB.cross[b]; }
  for (const t of R) {
    const b = Math.min(n - 1, Math.max(0, Math.floor((t.y - lo) / width))), Is = t.sr * t.sr + t.si * t.si, Ip = t.pr * t.pr + t.pi * t.pi, f = Is + Ip > 0 ? t.w / (Is + Ip) : 0;
    if (!RB) { coh[b] += t.w; inc[b] += t.w; }
    W0 += t.w; m1 += t.w * t.y; mv += t.w * (t.z || 0); m2 += t.w * t.y * t.y; nmAdd(t.nm, t.w, t.y, 1);
    S0 += t.w; S1 += (Ip - Is) * f; S2 += 2 * (t.pr * t.sr + t.pi * t.si) * f; S3 += 2 * (t.pi * t.sr - t.pr * t.si) * f;
  }
  // beams that cancel over the whole face: no light, and so no spot nor any place for it, not those of the sum's rounding
  const dark = cancels(W0, I0);
  if (dark) { W0 = S0 = S1 = S2 = S3 = 0; coh.fill(0); }
  const centroid = dark ? null : W0 > 0 ? m1 / W0 : 0, rms = dark ? null : W0 > 0 ? Math.sqrt(Math.max(0, m2 / W0 - centroid * centroid)) : 0;
  let cMax = 0, iMax = 0, sumC = 0, sumI = 0;
  for (let b = 0; b < n; b++) { sumC += coh[b]; sumI += inc[b]; cMax = Math.max(cMax, coh[b]); iMax = Math.max(iMax, inc[b]); }
  let vis = null;
  if (cMax > 0.05 * iMax) { let v = 0; for (let b = 0; b < n; b++) if (inc[b] >= 0.05 * iMax) v = Math.max(v, Math.min(1, cross[b] / inc[b])); if (v > 1e-6) vis = v; }
  return { arr, ...(dark ? { dark } : {}), power: W0, incPower: I0, centroid, centroidV: !dark && W0 > 0 ? mv / W0 : 0, rms, stokes: { S0, S1, S2, S3 }, lo, hi, width, n, coh, inc, max: cMax, incMax: iMax,
    visibility: vis, interference: sumI > 0 ? sumC / sumI : null,
    perNm: [...perNm.entries()].map(([nm, P]) => cancels(P.w, P.i) ? { nm, centroid: null, rms: null, count: P.count, dark: true } : ({ nm, centroid: P.w > 0 ? P.m / P.w : 0, rms: P.w > 0 ? Math.sqrt(Math.max(0, P.q / P.w - (P.m / P.w) ** 2)) : 0, count: P.count })).sort((x, y) => x.nm - y.nm) };
}
