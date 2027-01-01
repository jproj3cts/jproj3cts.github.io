import { filmAmps, isPellicle, pellicleRingParts } from '../core/pellicle.js';
import { withDiodes } from '../core/det-pair.js';
import { beamAxes } from './phase-screen.js';
import { bxDue, bxHoles, bxLightKey, bxWallMargin, bxWallParts, setBxDue } from '../core/boxes.js';
import { cameraHousingParts, detHoused, detHousingParts } from '../core/det-housing.js';
import { laserHoused } from '../core/laser-housing.js';
import { LED_LINES, isLedChip, ledLines } from '../core/led-chip.js';
import { beamBlockParts, isHoused, laserHousingParts, rotatorHousingParts } from '../core/rotator-housing.js';
import { BEAM_Z, EPS, FAR, TRACE_BUDGET, Z_MAX } from '../core/constants.js';
import { hooks } from '../core/hooks.js';
import { absorbAt, refIndex } from '../core/glass.js';
import { bireAxis, birefIndex, filterT, gainAt, gainSat, setGainSat, walkOff } from '../core/crystals.js';
import { C_NM_GHZ, gridCoef, metalR } from '../core/rf.js';
import { C_SI } from '../core/cells.js';
import { cellJones, cellPolar, circShares } from '../core/zeeman.js';
import {
  beamReach, beamShape, cellPlanFor, cellPlanMemo, evalPlan, gratingOrders, nlcConv, nlcConvert, nlcSources,
  setCellPlanMemo, setNlcConv
} from '../core/nlc.js';
import { mHz } from '../core/fastdrive.js';
import { C_MM, MODS, aomOrders, eomSidebands, famAt, jonesAt, laserComb, linesPerMm, orderLines } from '../core/modulators.js';
import { splitOffset, splitRoot } from '../core/coherence.js';
import { gddPath, isLaserLike, m2Of, pulseGrid, pulseOf, syncLine, syncSplit } from '../core/pulses.js';
import { beamAt, isHigherMode, m2Env, srcModes } from '../core/beams-hom.js';
import { wavelengthColour } from '../core/colour.js';
import { PARTS } from '../parts/registry.js';
import { deg } from '../core/maths.js';
import { project } from '../state/project.js';
import { CLOCK } from '../state/clock.js';
import { faceAmps } from '../../../shared/core/face-pol.js';
import { accuracyKey } from '../state/accuracy.js';
import { scatAnswer, scatFind, scatRevNow } from './scatter.js';
import { stepDropLayer, stepKeep, stepMaps, stepNow, stepStore } from './sweep-store.js';
import { placeFromScreen, scatterLaunch } from './scatter-light.js';
import { pmapLaunch, pmapStep } from './scatter-pupil-map.js';
import {
  FREE_3D, VSRC, applyHolders, applySpins, holdOptic, beamOn, getEl, lampBody, lampEmits, lampRaysOf, lightMode,
  raysOn, setVSRC
} from '../state/elements.js';
import { ensureBenches, linkPairs } from '../state/tabs.js';
import { dsagFn, kapIn, makeSurf, maskOf, rawDsag, rawSag, sagFn, zoneHit } from '../core/geometry.js';
import { stackMet, stackOrder } from '../core/sag.js';
import { ffGrad, ffSag } from '../core/freeform.js';
import { dpBend, dpPhase, dpPower, dpSlopeOverR } from '../core/diffractive.js';
import { GR_REACH, grDelta, grH, grSlopeOverR, grStep } from '../core/gradient.js';
import { CLEAR_OF, elementSurfaces, meshClears, meshCuts, meshFace, meshMark, meshRay, meshShadow, shadowOn, meshSize } from '../core/stl.js';
import { ELEC } from './elec.js';
import { reachAlong, reachIndex } from './reach.js';
import {
  endAtCrossing, frame, lensEdges, maskBeamFit, maskMeanSlope, stopExtent, stopMargin, stopSlitLike, toLocal, toLocalDir, toWorld,
  toWorldDir
} from '../core/mask.js';
import { fibreNetCached, tipSources } from './fibre.js';
import { modJonesM } from './mods.js';
import { cavEventABCD, ccInv, QFree, QThroughEvent, cavPolProbes, cavPolStep, cavSolved, findCavities, laserSources, laserState, qThrough, setCavCache } from './cavity.js';
import { erfA } from './fibre-face.js';
import { jonesOf, jonesRoll, rollJones } from './polarisation.js';
import { diffCache } from './diffraction.js';
import { faceFieldGen, statsCache } from './pd-cavity.js';
import { binCache } from './screen-stats.js';
import { lensletAt, tileGrad, tileSag, tileSteep } from '../core/lenslets.js';
import { cabs2, cmul } from '../../../shared/core/numeric.js';
import { coatOpaque, mirrorCoatAmps, mirrorCoated } from '../core/mirror-coat.js';
import {
  wayAxes, facetBody, facetsLean, facetsMet, litShare, regionAt, regionOnFace, regionUpright, shadeAgain, shadeLeg, shadeOn,
  shadeS, shadeWith
} from './beam-cut.js';
import { clamp } from '../../../shared/core/limits.js';
import { IN_WORKER, TEST_MODE } from '../../../shared/core/runtime.js';

/* a hole through a face (s.hole): inside it there is no surface, so the light goes on to the next. Nor is a stacked
   surface there where another of its stack is the surface met (stackOrder: a spot set into a face, a primary round a window).
   Layers over the same ring are all there (stackMet): which of them a ray meets first is the way it comes (layerIn) */
const inHole = (s, y, h) => {
  const r = h === undefined ? Math.abs(y) : Math.hypot(y, h);
  if (s.hole > 0 && r < s.hole - 1e-9) return true;
  if (!s.peers) return false;
  const own = stackMet(s.peers, r);
  return own.length > 0 && !own.some(q => q.si === s.si);
};
/* the layer a ray coming this way along the lens's axis (ldx, in its frame) meets first: the first along it, or the last */
const layerIn = (L, ldx) => (ldx > 0 ? L[0] : L[L.length - 1]);
/* a ray still at the layer it just met (on its face): the layer after it, the way the ray now goes, met where it is; null when it
   was the last that way (s may be a ring's wrap of a layer: its own index says which) */
/* A Gaussian beam through a face is carried by its chief ray, which met the face at one angle. The light across its
   footprint meets a curved face at others: at a steep asphere's edge, 30 degrees where the axis meets it square, and a bare
   face's Fresnel loss grows with the angle. So the beam's own transmission, each polarisation, is its footprint's,
   weighted by the beam's irradiance there (exp(-2 rho^2 / w^2), w its radius at the face), each sample at its own angle to
   the face (its normal there, and the ray's own way through the beam's curvature) and with the beam's s and p shared out
   between that sample's own s and p. The chief's amplitudes are scaled to those powers, their phases kept. Where every
   sample sees the chief's angle (a flat face square to a collimated beam) nothing changes. Faces whose transmission
   depends on more than the angle (a graded coating, a crystal, a zone, a diffractive face, a tipped part) keep the chief's. */
/* the matrices of a part met (cavEventABCD), kept by the event: a leg's are asked for as it sets out and again once it has ended,
   for its q up it and for its whole Q, by when the event is as it will stay. Probe rays through the surface each time else */
const EVENT_MAT = new WeakMap();
function eventMat(ev, lam) {
  if (!ev) return cavEventABCD(ev, lam);
  let k = EVENT_MAT.get(ev);
  if (!k || k.lam !== lam) EVENT_MAT.set(ev, k = { lam, m: cavEventABCD(ev, lam) });
  return k.m;
}
/* A beam's q up it at the end of its leg b (the q it carries, qr and qi, is the one across it, in the plane), as a true
   length: through the parts it has met by their matrices out of the plane, each leg's kept. Null where one has none */
const Q_UP = new WeakMap();
function qUpEnd(B, b) {
  const way = [];
  for (let j = b; j && !Q_UP.has(j); j = j.parent >= 0 ? B[j.parent] : null) way.push(j);
  for (const j of way.reverse()) {
    const up = j.parent >= 0 ? B[j.parent] : null, was = up && Q_UP.get(up), m = was && eventMat(j.ev, j.nm * 1e-6), at = up ? was && m ? qThrough(m.y, was) : null : [j.qr / j.n, j.qi / j.n];
    Q_UP.set(j, at && [at[0] + (j.len3 || j.len) / j.n, at[1]]);
  }
  const q = Q_UP.get(b);
  return q && [q[0] * b.n, q[1] * b.n];
}
/* The same for a beam a part has turned the axes of (a mirror that sends it out of the plane, a rolled cylinder), across and
   up it no longer going each their own way: its whole Q at the end of its leg b (QThroughEvent), from the first such part on.
   Null for a beam that has met none */
const Q_TURNED = new WeakMap();
function qTurnedEnd(B, b) {
  const way = [];
  for (let j = b; j && !Q_TURNED.has(j); j = j.parent >= 0 ? B[j.parent] : null) way.push(j);
  for (const j of way.reverse()) {
    const Q = qTurnedPast(B, j.parent >= 0 ? B[j.parent] : null, j.ev, j.nm * 1e-6);
    Q_TURNED.set(j, Q && QFree(Q, (j.len3 || j.len) / j.n));
  }
  return Q_TURNED.get(b);
}
// that past a part (ev) at the end of the leg b
function qTurnedPast(B, b, ev, lam) {
  if (!b) return null;
  const was = Q_TURNED.get(b) || null, m = ev ? eventMat(ev, lam) : null;
  if (!ev || !m || !was && !m.m4) return was;
  if (was) return QThroughEvent(m, was);
  const q = qUpEnd(B, b);
  return q ? QThroughEvent(m, [[(b.qr + (b.len3 || b.len)) / b.n, b.qi / b.n], [0, 0], [0, 0], [q[0] / b.n, q[1] / b.n]]) : null;
}
// how many times as far up as across it an ellipse of light reaches (Q its whole q)
function tallOfQ(Q) { const P = ccInv(Q), a = -P[0][1], d = -P[3][1]; return a > 0 && d > 0 ? Math.sqrt(a / d) : 1; }
// the footprints met in this trace, by the face (emptied as each trace begins)
let footsMet = new WeakMap();
const NO_FIGS = Object.freeze([]);
function beamFootprintT(s, F, n1, n2, nm, ly, lz, d, tn, qr, qi, n, bire, sLoc, up) {
  if (s.coatAt || s.cyl || s.zone || s.tile || s.ph || s.tilt || bire || s.kind !== 'refract') return F;
  const bw = beamAt(qr, qi, n, nm, 1), w = bw ? bw.w : 0, q2 = qr * qr + qi * qi, invR = q2 > 0 ? qr / q2 : 0;
  if (!(w > 0)) return F;
  // (its width and its curvature up it, where they are not those across it: past a face met at a slant, or a cylinder)
  const qU = up && up(), bU = qU && beamAt(qU[0], qU[1], n, nm, 1), wU = bU && bU.w > 0 ? bU.w : w, invRU = bU && bU.w > 0 ? qU[0] / (qU[0] * qU[0] + qU[1] * qU[1]) : invR;
  const y0 = s.y0 || 0, semi = s.semi || Infinity, N = 13, h = 2.6 * w / ((N - 1) / 2), hU = h * wU / w, sg = Math.sign(tn[0]) || 1;
  const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], un = v => { const l = Math.hypot(v[0], v[1], v[2]); return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : null; };
  // the s the amplitudes are given in: the face's own where the trace has turned them into its plane of incidence (off the
  // plane: sLoc), else the beam's own (polFrame, as near up as it can be; an untipped face's frame shares the world's up)
  const Sc = sLoc || polFrame(d, 1)[0];
  // (a modulator's sidebands meet the face alike, their carrier's way being theirs: its answer for the very same beam)
  const is = [qi, n1, n2, nm, ly, lz, n, qU ? qU[0] : 0, qU ? qU[1] : 0, d[0], d[1], d[2] || 0, tn[0], ...(Sc || NO_FIGS)];
  let at = footsMet.get(s); if (!at) footsMet.set(s, at = new Map());
  let had = at.get(qr); if (!had) at.set(qr, had = []);
  let G = had.find(q => q.is.length === is.length && q.is.every((v, i) => v === is[i]));
  if (!G) had.push(G = Object.assign({ is }, meanOver()));
  const { W, Ts, Tp } = G;
  if (!(W > 0)) return F;
  const s0 = F.ts[0] * F.ts[0] + F.ts[1] * F.ts[1], p0 = F.tp[0] * F.tp[0] + F.tp[1] * F.tp[1];
  const fs = s0 > 0 ? Math.sqrt(Ts / W / s0) : 1, fp = p0 > 0 ? Math.sqrt(Tp / W / p0) : 1;
  if (Math.abs(fs - 1) < 1e-12 && Math.abs(fp - 1) < 1e-12) return F;
  return Object.assign({}, F, { ts: [F.ts[0] * fs, F.ts[1] * fs], tp: [F.tp[0] * fp, F.tp[1] * fp] });
  function meanOver() {
    let W = 0, Ts = 0, Tp = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const u = (i - (N - 1) / 2) * h, v = (j - (N - 1) / 2) * hU, wt = Math.exp(-2 * (u * u / (w * w) + v * v / (wU * wU)));
      if (wt < 1e-6) continue;
      const yy = ly + y0 + u, zz = lz + v, rho = Math.hypot(yy, zz);
      if (rho > semi) continue;
      const Sp = s.flat ? 0 : rawDsag(s, rho), Sy = rho > 0 ? Sp * yy / rho : 0, Sz = rho > 0 ? Sp * zz / rho : 0;
      const nl = Math.hypot(1, Sy, Sz), nv = [sg / nl, -sg * Sy / nl, -sg * Sz / nl];
      const dv = un([d[0], d[1] + u * invR, d[2] + v * invRU]);
      const ci = Math.min(1, Math.abs(dv[0] * nv[0] + dv[1] * nv[1] + dv[2] * nv[2]));
      const Fi = faceAmps(s, n1, n2, ci, nm);
      if (Fi.tir) { W += wt; continue; }
      const ts2 = Fi.ts[0] * Fi.ts[0] + Fi.ts[1] * Fi.ts[1], tp2 = Fi.tp[0] * Fi.tp[0] + Fi.tp[1] * Fi.tp[1];
      const Si = un(cr(nv, dv)), c = Sc && Si ? Sc[0] * Si[0] + Sc[1] * Si[1] + Sc[2] * Si[2] : 1, c2 = c * c;
      W += wt; Ts += wt * (ts2 * c2 + tp2 * (1 - c2)); Tp += wt * (ts2 * (1 - c2) + tp2 * c2);
    }
    return { W, Ts, Tp };
  }
}
function layerNext(s, px, py, zh, dx, dy, anyZ) {
  if (!s || !s.layers || s.tilt) return null;
  const [lx, ly] = toLocal(s.f, px, py), r = anyZ ? Math.hypot(ly, zh - zOf(s.el)) : Math.abs(ly);
  const sg = sagFn(s, r);
  if (!isFinite(sg) || Math.abs(lx - (s.z + sg)) > 1e-6) return null;
  const [ldx] = toLocalDir(s.f, dx, dy), L = s.layers, k = L.findIndex(q => q.si === s.si);
  return L[k + (ldx > 0 ? 1 : -1)] || false;
}

/* ==========================================================================
   Ray tracing
   ========================================================================== */

/* ---------- A beam across an element's edge ----------
   A Gaussian beam wider than the part of an element it meets is split there, in two
   branches of the beam tree: the part that lands on the element goes through it (or off
   it), and the part that misses carries straight on past it. Each branch has its own
   reference ray: the one through meets the element (its surfaces carried on past the rim
   where the beam's own centre misses it, so its reference still refracts or reflects as the
   light near the edge does, while its field is still cut to the real aperture), and the one
   past ignores the element and has its field cut to what misses it. They share the beam's
   power as the Gaussian lands. A split is made only if both parts keep SPLIT_MIN of the beam
   the reference ray set out with. */
const SPLIT_MIN = 0.01;
const SPLIT_KINDS = new Set(['iris', 'link', 'absorb']);          // stops are masks on the field already; link planes are no edge
// a screen that lets the light through (a trap's, a plane that only records) is no edge either:
// splitting at it doubled the beams at every pass, a retroreflected trap's most of all
const splittable = s => s && s.el && !SPLIT_KINDS.has(s.kind) && !(s.el.type === 'screen' && !s.el.absorb) && s.semi > 0 && !s.y0;
/* the share of a beam (1/e^2 radii w in the plane, wv out of it) centred at ly on a surface and
   hz above or below its centre, travelling at cos(theta) = cth to the element's axis, that lands
   inside its aperture; on a part tipped or rolled, the point x across the beam and y up it lands
   at (u, v) = at(x, y) on its face */
function apertureShare(s, ly, cth, w, wv, hz = 0, at = null) {
  const edge = s.maskMargin || ((u, v) => s.semi - Math.hypot(u, v));
  // each sample counted by how far inside it is (the edge function is a distance), which
  // takes the edge between samples smoothly and the share to a fraction of a percent
  const N = 64, c = Math.max(1e-6, cth), h = 2 * 2.6 * Math.max(w / c, wv) / N;
  // a round aperture, the beam's samples mapped to its face in a straight line (affine): when its four
  // corners lie more than half a sample inside the rim, so does every sample (the distance from the
  // centre is convex), each counts in full, and the share is exactly 1 without adding them up
  if (!s.maskMargin && (!at || at.affine)) {
    const X = 2.6 * w * (1 - 1 / N), Y = 2.6 * wv * (1 - 1 / N);
    let far = 0;
    for (const [x, y] of [[-X, -Y], [-X, Y], [X, -Y], [X, Y]]) { const uv = at ? at(x, y) : [ly + x / c, y + hz]; far = Math.max(far, Math.hypot(uv[0], uv[1])); }
    if (s.semi - far >= h / 2) return 1;
  }
  let tot = 0, inn = 0;
  for (let i = 0; i < N; i++) {
    const x = ((i + 0.5) / N * 2 - 1) * 2.6 * w, gx = Math.exp(-2 * x * x / (w * w));
    for (let j = 0; j < N; j++) {
      const y = ((j + 0.5) / N * 2 - 1) * 2.6 * wv, g = gx * Math.exp(-2 * y * y / (wv * wv));
      const uv = at ? at(x, y) : null;
      tot += g; inn += g * clamp(0.5 + (uv ? edge(uv[0], uv[1]) : edge(ly + x / c, y + hz)) / h, 0, 1);
    }
  }
  return tot > 0 ? inn / tot : 1;
}
/* Where a point of a beam's cross-section lands on surface s: the beam's centre at (X, Y) and height Z going
   (dx, dy) and up uz, the point x across it (to the left of its way) and y up; (u, v) across and up the
   part's face, followed along the beam to it, above or below the part's centre as much as to its side, and
   on a part tipped or rolled to its tipped face. up: how many times as tall as it is wide the beam is (past a cylinder, or
   inside glass met at a slant, it is not round), y then being told in its width: the beam is round in (x, y) */
function beamMap(s, X, Y, Z, dx, dy, uz, anyZ, up = 1) {
  if (up !== 1) { const f = beamMap(s, X, Y, Z, dx, dy, uz, anyZ), g = (x, y) => f(x, y * up); g.affine = f.affine; return g; }
  const h0 = anyZ ? Z - zOf(s.el) : 0;
  if (s.tilt) {
    const ext = extendedSurf(s), [edx, edy] = toLocalDir(s.ef, dx, dy);
    return (x, y) => {
      const H = tipFace(ext, ...toLocal(s.ef, X - dy * x, Y + dx * x), h0 + y, edx, edy, uz || 0, -Infinity);
      return H ? [H.y, H.z] : [Infinity, Infinity];
    };
  }
  const [lx0] = toLocal(s.f, X, Y), [ldx, ldy] = toLocalDir(s.f, dx, dy), k = ldy / ((ldx < 0 ? -1 : 1) * Math.max(1e-6, Math.abs(ldx)));
  const at = (x, y) => { const [lx, ly] = toLocal(s.f, X - dy * x, Y + dx * x); return [ly + (lx0 - lx) * k, h0 + y]; };
  at.affine = true;                    // (a straight-line map: apertureShare can bound it by its corners)
  return at;
}
/* The share of a beam of radius w that a stop lets through, and where: [share, x0, x1, y0, y1], the box of its
   cross-section the light through lies in; [0] where none of it gets through. An opening may be far smaller than the
   beam (a 50 um slit in a 2 mm beam), which no fixed grid would meet: the stop's edge function is a distance, so a cell
   whose centre lies further from the edge than its own corners is all open or all dark, and one that may hold an edge
   is split in four, until splitting them again changes neither what gets through nor what is stopped, whichever is the less, by a
   thousandth of it (each counted by how far inside it is, as apertureShare
   counts its samples). c: how steeply the beam meets the plate, its cells longer on it
   by 1/c */
/* The map from a beam's cross-section to a flat plate, told by where three points of it land (q): what a share is kept by.
   The share is then worked out from those alone, so that it is the same to the last digit whichever of two parts met alike,
   elsewhere on the bench, was the first to ask (the page and a worker trace in orders of their own) */
const plateMap = (q, s, at, w) => {
  if (!(at.affine || s.flat) || !q.every(isFinite)) return at;
  const [u0, v0, ua, va, ub, vb] = q, ux = (ua - u0) / w, vx = (va - v0) / w, uy = (ub - u0) / w, vy = (vb - v0) / w;
  return (x, y) => [u0 + ux * x + uy * y, v0 + vx * x + vy * y];
};
const openMemo = new Map(), OPEN_KEEP = 2000;
export let openWorked = 0;                 // how many it has worked out (the tests count them)
export function openShare(s, at, c, w) {
  // (kept by its opening's own settings and where the beam meets it, all there is to it: a trace makes its surfaces anew, and
  // the plates of a box or a housing with them, so by the part itself a photodetector's bore was worked out at every trace)
  const q = [...at(0, 0), ...at(w, 0), ...at(0, w)], edge = s.maskMargin, K = 1 / Math.max(1e-6, c), e = s.el || s, key = [e.shape, e.aperture, e.offset, e.sep, e.pitch, e.count, e.side, e.height, e.outer, JSON.stringify(e.wall), w, c, ...q].join();
  if (openMemo.has(key)) return openMemo.get(key);
  openWorked++;
  at = plateMap(q, s, at, w);
  const L = 2.6 * w, whole = Math.PI / 2 * w * w;
  let half = L / 32, cells = [], sum = 0, was0 = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const took = (x, y, h) => { x0 = Math.min(x0, x - h); x1 = Math.max(x1, x + h); y0 = Math.min(y0, y - h); y1 = Math.max(y1, y + h); };
  for (let i = 0; i < 32; i++) for (let j = 0; j < 32; j++) cells.push(-L + (2 * i + 1) * half, -L + (2 * j + 1) * half);
  for (let lev = 0; ; lev++) {
    const reach = half * Math.hypot(K, 1), area = 4 * half * half, next = [], dist = [];      // (a cell's half-diagonal on the plate)
    let left = 0, part = 0;
    for (let i = 0; i < cells.length; i += 2) {
      const x = cells[i], y = cells[i + 1], uv = at(x, y), d = uv[0] - uv[0] === 0 ? edge(uv[0], uv[1]) : -Infinity;      // (a point the face is not under: nowhere)
      if (d <= -reach) continue;
      // (the Gaussian's mean over the cell, its bend across it counted: its middle alone is out by a thousandth)
      const r2 = (x * x + y * y) / (w * w), p = Math.exp(-2 * r2) * area * (1 + half * half / (w * w) * (8 * r2 - 4) / 3);
      if (d >= reach && lev) { sum += p; took(x, y, half); continue; }
      next.push(x, y); dist.push(d); left += p; part += p * clamp(0.5 + d / (2 * half * K), 0, 1);
    }
    if (!next.length || lev > 1 && (left < 0.3 * (sum + part) && Math.abs(sum + part - was0) < 1e-3 * Math.max(1e-6 * whole, Math.min(sum + part, whole - sum - part)) || next.length > 40000) || lev > 24) {
      for (let i = 0; i < dist.length; i++) if (dist[i] > -half * K) took(next[2 * i], next[2 * i + 1], half);
      sum += part; break;
    }
    was0 = sum + part; half /= 2; cells = [];
    for (let i = 0; i < next.length; i += 2) { const x = next[i], y = next[i + 1]; cells.push(x - half, y - half, x + half, y - half, x - half, y + half, x + half, y + half); }
  }
  // (of the whole beam; the 4e-7 of it outside the square walked is nothing. A shut opening is a point: nothing)
  const share = sum / whole, out = share > 1e-12 ? [share > 1 - 1e-6 ? 1 : share, x0, x1, y0, y1] : [0];
  if (openMemo.size >= OPEN_KEEP) openMemo.delete(openMemo.keys().next().value);
  openMemo.set(key, out);
  return out;
}
/* The share of a beam of radius w that a mask's amplitude lets through: the mean of A^2 over the beam's Gaussian on it,
   and where, as openShare's. Points on Fibonacci lattices: one over the whole beam, whose places across it and up it are
   each evenly spaced, tens of thousands of them (so a slit of microns in it is met by its share of them), and finer ones
   about the mask's own centre, where small openings are drawn. */
const MASK_LAT = [28657, 17711], MASK_LAT_FINE = [10946, 6765], MASK_ZOOM = 6;
const maskMemo = new WeakMap();
export function maskShare(s, at, w, lam) {
  const fn = s.maskFn;
  if (fn.amp && fn.constA != null) return [fn.constA * fn.constA];
  const o = at(0, 0), a = at(w, 0), b = at(0, w), key = [w, lam, ...o, ...a, ...b].join(), was = maskMemo.get(fn);
  if (was && was.key === key) return was.out;
  at = plateMap([...o, ...a, ...b], s, at, w);
  const L = 3 * w, A2 = (x, y) => { const [u, v] = at(x, y); if (!isFinite(u)) return 0; const A = fn.amp ? fn.amp(u, v, lam) : fn(u, v, lam)[0]; return A * A; };
  // where on the beam the mask's centre is
  const m = [(a[0] - o[0]) / w, (b[0] - o[0]) / w, (a[1] - o[1]) / w, (b[1] - o[1]) / w], det = m[0] * m[3] - m[1] * m[2];
  const cx = det ? (-o[0] * m[3] + o[1] * m[1]) / det : Infinity, cy = det ? (-o[1] * m[0] + o[0] * m[2]) / det : Infinity;
  let sum = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  // a square of half-width H about (X, Y), less the square of half-width h about the mask's centre
  const lattice = ([n, G], X, Y, H, h) => {
    const area = 4 * H * H / n, dx = 2 * H / n;
    for (let i = 0; i < n; i++) {
      const x = X + 2 * H * ((i + 0.5) / n - 0.5), y = Y + 2 * H * (((i * G % n) + 0.5) / n - 0.5);
      if (Math.abs(x - cx) < h && Math.abs(y - cy) < h || Math.abs(x) > L || Math.abs(y) > L) continue;
      const p = A2(x, y);
      if (!(p > 0)) continue;
      sum += p * area * Math.exp(-2 * (x * x + y * y) / (w * w));
      if (x - dx < x0) x0 = x - dx; if (x + dx > x1) x1 = x + dx; if (y - dx < y0) y0 = y - dx; if (y + dx > y1) y1 = y + dx;
    }
  };
  const near = Math.abs(cx) < L && Math.abs(cy) < L;
  let H = near ? L / 4 : 0;
  lattice(MASK_LAT, 0, 0, L, H);
  if (near) for (let k = 0; k < MASK_ZOOM; k++, H /= 4) lattice(MASK_LAT_FINE, cx, cy, H, k < MASK_ZOOM - 1 ? H / 4 : 0);
  const out = sum > 0 ? [sum / (Math.PI / 2 * w * w), x0, x1, y0, y1] : [0];
  maskMemo.set(fn, { key, out });
  return out;
}
/* either's share and box for a beam met at (X, Y, Z) on its way (dx, dy), up uz */
export function throughShare(s, X, Y, Z, dx, dy, uz, bw, anyZ, lam, up = 1) {
  const at = beamMap(s, X, Y, Z, dx, dy, uz, anyZ, up);
  if (s.maskFn) return maskShare(s, at, bw, lam);
  // (how long a cell stands on the plate, told by the map itself)
  const o = at(0, 0), q = 0.05 * bw, a = at(q, 0), b = at(0, q), k = Math.max(Math.hypot(a[0] - o[0], a[1] - o[1]), Math.hypot(b[0] - o[0], b[1] - o[1])) / q;
  return openShare(s, at, isFinite(k) && k > 0 ? Math.min(1, 1 / k) : 1, bw);
}
/* the amplitude a mask gives the point (x, y) of a beam's cross-section met there, as beamCut tells what a cut leaves dark */
export function beamAmp(s, X, Y, Z, dx, dy, uz, anyZ, lam, up) {
  const at = beamMap(s, X, Y, Z, dx, dy, uz, anyZ, up), fn = s.maskFn;
  return (x, y) => { const [u, v] = at(x, y); return isFinite(u) ? fn.amp ? fn.amp(u, v, lam) : fn(u, v, lam)[0] : 0; };
}
/* the share of a beam of radius bw (as beamMap places it) that lands on surface s, of the light it still has:
   a branch that went round a part, or through one, is dark where its shade says (see beamCut) */
function beamShare(s, X, Y, Z, dx, dy, uz, bw, anyZ, shade, up = 1) {
  shade = shadeAgain(shade, of => of === cutBy(s), [dx, dy, uz || 0], [X, Y, Z], bw);
  if (shade) { const S = shadeS(shade); return S > 0 ? Math.min(1, litShare(shade, cutLit(beamCut(s, X, Y, Z, dx, dy, uz, anyZ, false, up), bw, dx, dy)) / S) : 0; }
  if (s.outline) return outlineShare(s, beamMap(s, X, Y, Z, dx, dy, uz, anyZ)(0, 0), bw, bw * up);
  const [ldx] = toLocalDir(s.f, dx, dy);
  return apertureShare(s, 0, s.tilt ? 1 : Math.abs(ldx), bw, bw, 0, beamMap(s, X, Y, Z, dx, dy, uz, anyZ, up));
}
// what a cut at surface s is known by: the surface as the bench has it, whatever copy of it was met; a part's outline, by the part
export const cutBy = s => { if (s.shadowOf) return s.shadowOf; for (let p = Object.getPrototypeOf(s); p && p !== Object.prototype; p = Object.getPrototypeOf(s)) s = p; return s; };
/* a plain round edge, its radius and the side lit; null for one of any other shape */
const roundEdge = s => (s.maskMargin ? s.maskMargin.ring || null : { r: s.semi, out: false });
/* the part of a beam's cross-section a cut at s leaves dark: what lands inside the part (for the light that
   went round it), or outside it (for the light that went through) */
export function beamCut(s, X, Y, Z, dx, dy, uz, anyZ, inside, up) {
  const at = beamMap(s, X, Y, Z, dx, dy, uz, anyZ, up), edge = s.maskMargin || ((u, v) => s.semi - Math.hypot(u, v));
  // (edge: how far into the light a point is, in the beam's own mm: the edge's distance on the part, the beam's footprint
  // there longer than it is wide by up to k, so no further than it is)
  const o = at(0, 0), [a, c, b, d] = [at(1e-3, 0), at(0, 1e-3)].flatMap(p => [(p[0] - o[0]) * 1e3, (p[1] - o[1]) * 1e3]), F = a * a + b * b + c * c + d * d, D = a * d - b * c;
  const k = Math.max(1, Math.sqrt((F + Math.sqrt(Math.max(0, F * F - 4 * D * D))) / 2) || 1);
  const dark = (x, y) => { const [u, v] = at(x, y); return (edge(u, v) > 0) === inside; };
  // (told in closed form where the edge is round and the beam falls on it in a straight-line map: from its middle, the point
  // (x, y) is at o + a x + b y)
  const ring = at.affine && roundEdge(s), p1 = ring && at(1, 0), p2 = ring && at(0, 1);
  if (ring) dark.round = { o, a: [p1[0] - o[0], p1[1] - o[1]], b: [p2[0] - o[0], p2[1] - o[1]], r2: ring.r * ring.r, out: !!ring.out !== !!inside };
  if (ring) {
    const { o: [o0, o1], a: [a0, a1], b: [b0, b1] } = dark.round, r = ring.r, g = (dark.round.out ? -1 : 1) / k;
    dark.edge = (x, y) => { const X = o0 + a0 * x + b0 * y, Y = o1 + a1 * x + b1 * y; return (r - Math.sqrt(X * X + Y * Y)) * g; };
  } else dark.edge = (x, y) => { const [u, v] = at(x, y), e = isFinite(u) ? edge(u, v) : -Infinity; return (inside ? -e : e) / k; };
  return dark;
}
/* what a cut leaves lit, for a branch's shade (engines/beam-cut.js): beamCut's, of a beam of radius w, in its radii (beamCut
   takes a beam that rises by its upright cross-section) */
const cutLit = (dark, w, dx, dy) => { const h = Math.hypot(dx, dy), edge = dark.edge; return { lit: (x, y) => edge(x * w / h, y * w / h) * h / w }; };
// a branch's shade with a cut more, made at surface s
function shaded(shade, dark, w, X, Y, Z, dx, dy, uz, par, s) {
  const of = cutBy(s), way = [dx, dy, uz || 0], at = [X, Y, Z];
  return shadeWith(shadeAgain(shade, q => q === of, way, at, w), { ...cutLit(dark, w, dx, dy), of, at }, way, par);
}
/* what stop or mask s, met by a beam of radius bw, does to a branch: [the share of the light it still has that gets through,
   the shade it goes on with]. An opening no smaller than the one before it, and in line with it, takes nothing more */
function cutThrough(s, X, Y, Z, dx, dy, uz, bw, anyZ, lam, shade, par, up) {
  const fn = s.maskFn;
  if (fn && fn.amp && fn.constA != null) return [fn.constA * fn.constA, shade];        // (one amplitude all over: no shape)
  const of = cutBy(s), way = [dx, dy, uz || 0], at = [X, Y, Z], h = Math.hypot(dx, dy), was = shadeAgain(shade, q => q === of, way, at, bw);
  const cut = { ...(fn ? { amp: (f => (x, y) => f(x * bw / h, y * bw / h))(beamAmp(s, X, Y, Z, dx, dy, uz, anyZ, lam, up)) } : cutLit(beamCut(s, X, Y, Z, dx, dy, uz, anyZ, false, up), bw, dx, dy)), of, at };
  if (!was) {
    const through = throughShare(s, X, Y, Z, dx, dy, uz, bw, anyZ, lam, up)[0];
    return [through, through === 1 ? null : shadeWith(null, cut, way, par, fn ? through : null)];
  }
  // where on the beam a mask's middle is, in its radii: small openings are drawn there
  let mid = null;
  if (fn) {
    const m = beamMap(s, X, Y, Z, dx, dy, uz, anyZ, up), o = m(0, 0), a = m(bw, 0), b = m(0, bw), det = (a[0] - o[0]) * (b[1] - o[1]) - (b[0] - o[0]) * (a[1] - o[1]);
    mid = det ? [(-o[0] * (b[1] - o[1]) + o[1] * (b[0] - o[0])) / det * h, (-o[1] * (a[0] - o[0]) + o[0] * (a[1] - o[1])) / det * h] : null;
  }
  const S0 = shadeS(was), S = litShare(was, cut, mid);
  if (!(S0 > 0)) return [0, was];
  return Math.abs(S / S0 - 1) < 1e-9 ? [1, was] : [fn ? S / S0 : Math.min(1, S / S0), shadeWith(was, cut, way, par, S)];
}
/* a face met by the part of a beam that lands on it (R: that part, across and up the face, regionAt), and what goes by all of a
   part's faces, a mask on the upright plane across the beam at P */
function facetSurf(s, R) {
  const F = Object.create(s);
  F.maskMargin = (u, v) => regionAt(R, u, v); F.onFace = true;
  return surfMade(F, s, 'facet', R);
}
function asideSurf(el, P, d3, R) {
  const ir = makeSurf(el, 0, 0, 0, 0, [], 1e9, { kind: 'iris', shadowOf: el.id }), h = Math.hypot(d3[0], d3[1]);
  ir.f = { ox: P[0], oy: P[1], c: d3[0] / h, s: d3[1] / h }; ir.maskMargin = (u, v) => regionAt(R, u, v);
  return surfMade(ir, null, 'aside', el.id, P, d3, R);
}
/* a surface carried on past its rim, for a reference ray that must meet it off the element */
function extendedSurf(s) {
  if (Object.prototype.hasOwnProperty.call(s, '_ext')) return s._ext;      // (its own: a copy made from it keeps its own)
  let semi = s.semi * 3 + 10;
  if (!s.flat && s.c) semi = Math.min(semi, 0.98 / Math.abs(s.c) / Math.sqrt(Math.max(1, 1 + (s.k || 0))));
  const e = Object.create(s);
  e.semi = semi;
  if (!s.flat) {
    let lo = s.xmin, hi = s.xmax;
    for (let i = -20; i <= 20; i++) { const v = s.z + sagFn(s, semi * i / 20); if (isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
    e.xmin = lo - 1e-6; e.xmax = hi + 1e-6;
  }
  Object.defineProperty(s, '_ext', { value: e, enumerable: false });
  return e;
}
/* ---------- A trace's surfaces, sent from one copy of the bench to another ----------
   A beam's event holds the surface it was at (ev.surf), and the beam the one it ended on (endSurf): a face of a part, or
   one made from it for that beam alone (the face carried round its rim, one ring of it, its glass where another part's
   stands against it). They hold functions and the parts themselves, so they are kept out of what is copied and do not
   cross to the page with a trace made in a worker: what reads them (a cavity's loop, which tells a lens's two faces apart by
   them, whether a beam stays round, a mask's or a mirror's effect on it) then read a bare event, and one plain lens was
   found to be a cavity. So a trace is sent with where each came from (surfsNoted), and they are made again on the page from
   its own parts, the same ones, when the trace is taken (surfsBack).
   surfHow: each surface made for one beam, by the one it was made from, how, and with what
   surfGrid: an object's shadow's map, sent as it is (made.grids): working it out again would hold the page up */
const surfHow = new WeakMap(), surfGrid = new WeakMap(), surfsOfTrace = new WeakMap();      // (surfsOfTrace: a trace's beams to the bench's surfaces it met, by bench)
function surfMade(s, from, how, ...a) { surfHow.set(s, [from, how, a]); return s; }
const SURF_MAKE = {
  past: s => bypassSurf(s),
  ring: (s, a, L) => ringSurf(s, stackZones(L, s)[a[0]]),
  zone: (s, a, L) => { const z = stackZones(L, s)[a[0]]; return z.wraps ? z.wraps.get(s) : z.wrap; },
  rim: (s, a) => rimSurf(s, a[0]),
  mix: (s, a) => mixedFace(s, ...a, true),
  mesh: (s, a) => meshSurf(s, a[0], true),
  shadow: (s, a, L, grid) => shadowSurf(s, ...a, grid),
  edge: (s, a) => bodyShadow(getEl(a[0]), a[1], a[2]),      // (made from no face: a lamp's body has none)
  plate: (s, a) => plateSurf(s, ...a),
  facet: (s, a) => facetSurf(s, a[0]),
  aside: (s, a) => asideSurf(getEl(a[0]), a[1], a[2], a[3]),      // (made from no face)
};
/* a trace as it is sent: with where each beam's surfaces came from (made.list, each [bench, which] or [its own source's
   place in the list, how, with what]), and which of its fibre network's lights are parts of the bench. Null where one
   cannot be told (a vapour cell's); or, to be drawn only (some), sent without those, and marked so (made.some) */
export function surfsNoted(T, some) {
  if (!T || !T.beams) return null;
  const by = surfsOfTrace.get(T.beams), at = new Map(), list = [], grids = {}, base = new Map();
  if (!by) return !T.beams.length ? T : some ? Object.assign({}, T, { made: { list: [], ev: [], end: [], roots: null, some: true } }) : null;
  for (const [bn, L] of by) L.forEach((s, i) => base.set(s, [bn, i]));
  let ok = true;
  const ref = s => {
    if (s === undefined) return -2;
    if (s === null) return -1;
    if (at.has(s)) return at.get(s);
    let q = base.get(s);
    if (!q) { const h = surfHow.get(s); if (!h) { ok = false; return -2; } const up = h[0] ? ref(h[0]) : -1; if (up === -2) return -2; q = [up, h[1], h[2]]; }
    list.push(q); at.set(s, list.length - 1);
    if (surfGrid.has(s)) grids[list.length - 1] = surfGrid.get(s);
    return list.length - 1;
  };
  const ev = T.beams.map(b => ref(b.ev ? b.ev.surf : undefined)), end = T.beams.map(b => ref(b.endSurf));
  const roots = T.net && T.net.keys ? T.net.keys.map(K => (K.root && project.elements.includes(K.root) ? K.root.id : null)) : null;
  return ok || some ? Object.assign({}, T, { made: { list, grids, ev, end, roots, ...(ok ? {} : { some: true }) } }) : null;
}
/* a trace sent from elsewhere, taken for the bench as it is now, the one it was made for: its surfaces made again */
export function surfsBack(T) {
  const M = T && T.made;
  if (!M) return T;
  delete T.made; outlines.clear();
  const rest = ELEC.driveOn();
  try {
    const by = benchSurfs().surfsBy, S = [], bench = [];
    M.list.forEach(([a, b, args], i) => {
      if (args === undefined) { bench[i] = by.get(a) || []; S[i] = bench[i][b]; }
      else { bench[i] = bench[a] || []; S[i] = SURF_MAKE[b](S[a], args, bench[i], M.grids && M.grids[i]); }
    });
    const put = (o, k, i) => { if (o && i >= -1) Object.defineProperty(o, k, { value: i < 0 ? null : S[i], enumerable: false, configurable: true }); };
    T.beams.forEach((b, i) => { put(b.ev, 'surf', M.ev[i]); put(b, 'endSurf', M.end[i]); });
    surfsOfTrace.set(T.beams, by);
  } finally { rest(); }
  if (M.roots) M.roots.forEach((id, i) => { const el = id && project.elements.find(e => e.id === id); if (el) T.net.keys[i].root = el; });
  return T;
}
/* the event where a beam's part past an element starts: nothing but a cut to what misses it */
function bypassSurf(s) {
  const edge = s.maskMargin || ((u, v) => s.semi - Math.hypot(u, v));
  const surf = Object.create(s);
  surf.flat = true; surf.cyl = null; surf.maskFn = null; surf.odd = null;
  surf.maskMargin = (u, v) => -edge(u, v);
  const ring = roundEdge(s);
  if (ring) surf.maskMargin.ring = { r: ring.r, out: !ring.out };
  return surfMade(surf, s, 'past');
}
function bypassEvent(s, base) {
  const surf = bypassSurf(s);
  const ev = Object.assign(base, { bypass: true, mask: { shape: 'disc', a: s.semi, o: 0, ext: s.semi } });
  return Object.defineProperty(ev, 'surf', { value: surf, enumerable: false, configurable: true });
}
/* ---------- A beam across a face's rings ----------
   A lens face can be several surfaces stacked on one vertex, or have a hole in it (a solid telescope's front: a mirror
   spot in the middle, glass round it; its back: the primary round a window). A beam meeting such a face is split into a
   branch for each ring, its field cut to that ring (an obscuring disc inside, an opening outside), and the ring's own
   surface met by the branch's reference ray wherever that ray crosses the face: the reference ray is not light, and
   the light of a ring the ray's own height is not in still meets that ring's surface. A ring with no surface (a hole)
   lets its branch on through unbent. Each ring: its surface (null for none), its inner and outer radius. */
function stackZones(surfs, s) {
  if (Object.prototype.hasOwnProperty.call(s, '_zones')) return s._zones;
  const members = surfs.filter(q => q.el === s.el && q.stack === s.stack && q.stack !== undefined);
  let out = null;
  if (members.length > 1 || members.some(q => q.hole > 0)) {
    const outer = Math.max(...members.map(q => q.semi));
    const edges = [...new Set([0, outer, ...members.flatMap(q => [q.semi, q.hole || 0])])].filter(r => r >= 0 && r <= outer).sort((a, b) => a - b);
    const zs = [];
    for (let i = 0; i + 1 < edges.length; i++) {
      const a = edges[i], b = edges[i + 1], mid = (a + b) / 2;
      if (b - a < 1e-9) continue;
      // the surface there: the one whose annulus holds it, stackOrder's pick where two do (as the drawings and the tracer take it)
      const m = members.filter(q => mid >= (q.hole || 0) && mid <= q.semi).sort(stackOrder)[0] || null;
      const L = zs[zs.length - 1];
      if (L && L.m === m) L.rout = b; else zs.push({ m, rin: a, rout: b });
    }
    if (zs.length > 1) out = zs.map((z, k) => {
      const margin = (u, v) => { const r = Math.hypot(u, v); return Math.min(z.rout - r, z.rin > 0 ? r - z.rin : Infinity); };
      // the ring's surface as its branch meets it: carried on over the whole face (its hole closed, its rim past the
      // reference ray), its field cut to the ring
      let wrap = null, ext = null, wraps = null;
      const wrapOf = m => { const w = Object.create(m); w.semi = z.rout; w.hole = 0; w.ringIn = z.rin; w.maskMargin = margin; w.peers = null; return surfMade(w, m, 'zone', k); };
      if (z.m) {
        const open = Object.create(z.m); open.hole = 0; open.peers = null;
        ext = extendedSurf(open);
        wrap = wrapOf(z.m);
        // layers over the ring: the branch meets the first the way it comes, as itself
        if (z.m.layers) wraps = new Map(z.m.layers.map(q => [q, q === z.m ? wrap : wrapOf(q)]));
      }
      return Object.assign(z, { k, margin, wrap, ext, wraps });
    });
  }
  Object.defineProperty(s, '_zones', { value: out, enumerable: false });
  return out;
}
// a face taken over all its rings: its rim the outermost one's
const rimSurf = (s, semi) => surfMade(Object.assign(Object.create(s), { semi, maskMargin: null }), s, 'rim', semi);
/* a surface with its hole closed, to find where a ray through the hole crosses the face */
function holeClosed(s) {
  if (Object.prototype.hasOwnProperty.call(s, '_closed')) return s._closed;
  const e = Object.create(s); e.hole = 0; e.peers = null;
  Object.defineProperty(s, '_closed', { value: e, enumerable: false });
  return e;
}
/* the event where a ring with no surface starts its branch: nothing but a cut to the ring */
function ringSurf(s, z) {
  const surf = Object.create(s);
  surf.flat = true; surf.cyl = null; surf.maskFn = null; surf.odd = null; surf.ph = null; surf.coatAt = null;
  surf.semi = z.rout; surf.hole = 0; surf.ringIn = z.rin; surf.maskMargin = z.margin; surf.peers = null;
  return surfMade(surf, s, 'ring', z.k);
}
function ringEvent(s, z, base) {
  const surf = ringSurf(s, z);
  return Object.defineProperty(Object.assign(base, { semi: z.rout }), 'surf', { value: surf, enumerable: false, configurable: true });
}
/* The first root of f along a ray, t in [t0, t1]: bracketed at 24 samples, then Illinois. Two
   roots within one step (a grazing ray over a bump, a strongly wavy face) show no sign change at
   its ends, so a step whose ends f could still get from and back to, |fa| + |fb| < its length
   times L (a bound on |f'|), is halved, to a bounded depth, for a sign change between; where f
   runs well clear of zero, as it mostly does, nothing more is spent. Null when there is none */
const ROOT_SAMPLES = 24, ROOT_DEPTH = 7;
export function firstRoot(f, t0, t1, L) {
  const step = (t1 - t0) / ROOT_SAMPLES;
  let ta = t0, fa = f(ta);
  for (let i = 1; i <= ROOT_SAMPLES; i++) {
    const tb = t0 + i * step, fb = f(tb);
    if (fa === 0) return ta;
    const br = fa * fb <= 0 ? [ta, fa, tb, fb] : Math.abs(fa) + Math.abs(fb) < step * L ? rootSplit(f, ta, fa, tb, fb, L, ROOT_DEPTH) : null;
    if (br) {
      let [lo, flo, hi, fhi] = br, side = 0, t = hi;
      for (let it = 0; it < 60; it++) {
        t = (lo * fhi - hi * flo) / (fhi - flo);
        const ft = f(t);
        if (Math.abs(ft) < 1e-13 || hi - lo < 1e-13) break;
        if ((ft < 0) === (flo < 0)) { lo = t; flo = ft; if (side === -1) fhi *= 0.5; side = -1; }
        else { hi = t; fhi = ft; if (side === 1) flo *= 0.5; side = 1; }
      }
      return t;
    }
    ta = tb; fa = fb;
  }
  return null;
}
/* the first bracket of a sign change in [a, b], f the same sign (not zero) at both ends: halved,
   each half searched only while f could reach zero in it */
function rootSplit(f, a, fa, b, fb, L, depth) {
  const m = 0.5 * (a + b), fm = f(m), h = 0.5 * (b - a);
  if (fa * fm <= 0) return [a, fa, m, fm];
  if (depth > 1 && Math.abs(fa) + Math.abs(fm) < h * L) { const r = rootSplit(f, a, fa, m, fm, L, depth - 1); if (r) return r; }
  if (fm * fb <= 0) return [m, fm, b, fb];
  return depth > 1 && Math.abs(fm) + Math.abs(fb) < h * L ? rootSplit(f, m, fm, b, fb, L, depth - 1) : null;
}
/* a bound on a face's slope |sag'| (in 3D its gradient's size) over its aperture, for firstRoot:
   the largest of a fine sampling, with a margin for what falls between samples */
function slopeMax(s, three) {
  const key = three ? '_g3' : '_g2';
  if (!Object.prototype.hasOwnProperty.call(s, key)) {
    let g = 0;
    const take = v => { if (v > g && Number.isFinite(v)) g = v; };
    if (s.tile) take(tileSteep(s.tile)); else
    if (three) {
      const M = 16;
      for (let i = -M; i <= M; i++) for (let j = -M; j <= M; j++) {
        if (i * i + j * j > M * M) continue;
        const n = normal3(s, s.semi * i / M, s.semi * j / M);
        take(Math.hypot(n[1], n[2]) / n[0]);
      }
    } else for (let i = -256; i <= 256; i++) take(Math.abs(dsagFn(s, s.semi * i / 256)));
    Object.defineProperty(s, key, { value: 1.5 * g + 1e-6, enumerable: false });
  }
  return s[key];
}
// set by intersectSurf: the hit it last found was a zoned face's step wall, where the light is lost (see zoneHit)
let wallHit = false;
export function intersectSurf(s, px, py, dx, dy, tmin) {
  wallHit = false;
  px -= s.z;
  const xmin = s.xmin - s.z, xmax = s.xmax - s.z;
  let t0 = tmin, t1 = Infinity;
  // slab clip to the surface's bounding box
  if (Math.abs(dx) < 1e-15) { if (px < xmin || px > xmax) return null; }
  else {
    let a = (xmin - px) / dx, b = (xmax - px) / dx;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  if (Math.abs(dy) < 1e-15) { if (py < -s.semi || py > s.semi) return null; }
  else {
    let a = (-s.semi - py) / dy, b = (s.semi - py) / dy;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  if (!(t0 <= t1)) return null;

  if (s.flat) {
    if (Math.abs(dx) < 1e-15) return null;
    const t = -px / dx;
    if (t < tmin) return null;
    const y = py + t * dy;
    return Math.abs(y) <= s.semi && !inHole(s, y) ? t : null;
  }
  if (s.conicOnly) {
    // closed form: c(y² + (1+k)x²) − 2x = 0, keeping the branch through the vertex
    const q = 1 + s.k, c = s.c;
    const A = c * (dy*dy + q*dx*dx);
    const B = 2 * c * (py*dy + q*px*dx) - 2 * dx;
    const C = c * (py*py + q*px*px) - 2 * px;
    let r1, r2;
    if (Math.abs(A) < 1e-14) { if (Math.abs(B) < 1e-15) return null; r1 = r2 = -C / B; }
    else {
      const disc = B*B - 4*A*C;
      if (disc < 0) return null;
      const sq = Math.sqrt(disc);
      const qq = -0.5 * (B + (B >= 0 ? sq : -sq));
      r1 = qq / A; r2 = qq !== 0 ? C / qq : r1;
      if (r1 > r2) [r1, r2] = [r2, r1];
    }
    for (const t of [r1, r2]) {
      if (t < tmin || t < t0 - 1e-9 || t > t1 + 1e-9) continue;
      const y = py + t*dy;
      if (Math.abs(y) > s.semi || inHole(s, y)) continue;
      if (Math.abs(px + t*dx - sagFn(s, y)) < 1e-6 * (1 + Math.abs(px))) return t;
    }
    return null;
  }
  if (s.zone) {
    // a zoned face: its steps' walls split the search (core/geometry.js zoneHit); at a wall the light is lost
    const Z = zoneHit(s, px, py, 0, dx, dy, 0, t0, t1);
    if (!Z || Math.abs(py + Z.t * dy) > s.semi + 1e-9) return null;
    wallHit = Z.wall;
    return Z.t;
  }
  // general asphere: the first root of f(t) = x(t) − sag(y(t)); f' is at most |dx| + |dy| max|sag'|
  const t = firstRoot(t => px + t*dx - sagFn(s, py + t*dy), t0, t1, Math.abs(dx) + Math.abs(dy) * slopeMax(s, false));
  return t !== null && Math.abs(py + t*dy) <= s.semi + 1e-9 && !inHole(s, py + t*dy) ? t : null;
}

function intersectSeg(sg, px, py, dx, dy, tmin) {
  const ex = sg[2] - sg[0], ey = sg[3] - sg[1];
  const den = dx * ey - dy * ex;
  if (Math.abs(den) < 1e-15) return null;
  const qx = sg[0] - px, qy = sg[1] - py;
  const t = (qx * ey - qy * ex) / den;
  const u = (qx * dy - qy * dx) / den;
  return (t >= tmin && u >= 0 && u <= 1) ? t : null;
}

export let exporting = false;
export function setExporting(v) { return (exporting = v); }
export let lastTrace = { rays: [], screens: {} };
/* the trace on show is of the bench in another light model, the one for this still being worked out: nothing is read from
   it, and the beams it has stay drawn until the rays are in; and whether a part's figures (the bench's, for none) wait for it */
export const traceOther = () => !!lastTrace.light && lastTrace.light !== lightMode();
const READS_LIGHT = new Set(['screen', 'detector', 'ccd', 'fibre', 'stop', 'block']);
export const waitsLight = el => (!el || READS_LIGHT.has(el.type)) && traceOther();
export function setLastTrace(v) { return (lastTrace = v); }

export function subFrame(f, lf) {
  const [ox, oy] = toWorld(f, lf.x, lf.y);
  const a = Math.atan2(f.s, f.c) + lf.a;
  return { ox, oy, c: Math.cos(a), s: Math.sin(a) };
}

/* The Jones states a source launches. Rays carry complex s and p amplitudes;
   an unpolarised source is two half-power rays that never interfere. */
export function sourcePol(src) {
  const r2 = Math.SQRT1_2;
  if (src.pol === 's') return [{ as: 1, ap: 0 }];
  if (src.pol === 'p') return [{ as: 0, ap: 1 }];
  if (src.pol === 'linear') {
    const a = src.polAngle * deg;
    return [{ as: Math.sin(a), ap: Math.cos(a) }];
  }
  return [{ as: r2, ap: 0 }, { as: 0, ap: r2 }];
}

/* Pilot beam of a ray fan taken as a uniform pupil, as [Re q, Im q], or null for a single
   ray. A fan with a width is a top-hat of that diameter, curved to its divergence; a
   point source is a uniform cone, whose pilot has the same far-field angle. */
function fanPilot(src, nm) {
  const lam = nm * 1e-6, a = src.width / 2, th = src.divergence / 2 * deg;
  if (src.rays < 2) return null;
  if (a > 0) {
    const iR = Math.tan(th) / a, ii = lam / (Math.PI * a * a), den = iR * iR + ii * ii;
    return [iR / den, ii / den];
  }
  if (Math.abs(th) > 1e-9 && Math.abs(th) < Math.PI / 2) {
    const w0 = lam / (Math.PI * Math.tan(Math.abs(th)));
    return [0, Math.PI * w0 * w0 / lam];
  }
  return null;
}

/* Every wavelength a source emits: its own, plus any extra lines */
export function sourceLines(src) {
  const out = [src.wavelength];
  for (const v of src.lines || []) if (!out.includes(v)) out.push(v);
  return out;
}
/* the wavelengths a source is launched at, each { nm, p }: its lines, or an LED's band (core/led-chip.js); p, the share of its
   power each carries against an equal one */
export const launchLines = src => (isLedChip(src) ? ledLines(src) : sourceLines(src).map(nm => ({ nm, p: 1 })));
/* The mW its laser puts into each of a source's lines: its power shared equally among them, as
   its rays share it (a fibre tip's or a harmonic's light is one line, with what it came with).
   Each beam launched carries it as lmw, so every power read from a beam is that line's own */
/* a source's power in the trace on show, mW: its setting, times what its drive makes of it (a driven laser's setting is
   where it rests). Whatever reads a source's power after the trace asks here */
export const sourceMw = src => { const p = lastTrace && lastTrace.srcPw && !src.virtual ? lastTrace.srcPw[src.id] : undefined; return p === undefined ? src.power : p; };
export function lineMw(src) {
  if (src.virtual) return src.vLp !== undefined ? src.vLp : src.vRoot.power;
  return splitRoot(src).power / (isLedChip(src) ? LED_LINES : sourceLines(src).length);
}

/* ---------- Tracing, and when to do it again ----------
   The trace depends on the bench and nothing else (what it works out for itself, lasing gain
   and the beams in vapour cells, it settles by tracing again). So it is kept until the bench
   changes: panning, zooming and redrawing cost nothing. How long it took is noted: a bench
   slow to trace is traced in a background thread while something is being dragged or a
   sweep plays (see traceLater), so the page keeps up and draws the rays as they come. */
export let lastTraceKey = null, lastTraceMs = 0, loadGen = 0, traceCount = 0;
// (those of them a worker made, taken up here: the rest are the page's own)
export let traceTaken = 0;
export function setTraceTaken(v) { return (traceTaken = v); }
export function setTraceCount(v) { return (traceCount = v); }
export function setLoadGen(v) { return (loadGen = v); }
export function setLastTraceMs(v) { return (lastTraceMs = v); }
export function setLastTraceKey(v) { return (lastTraceKey = v); }
// the electronics (their blocks and wires) carry no light, so moving or changing them does not call for a new trace
/* RF parts met past their model (a grid or mesh with its pitch over the wavelength: a grating), by id, from the last trace */
export const rfNotes = new Set();
// (the bench's light model among it: in Rays a Gaussian source sends rays and no beam, in the others a beam and no rays)
// (a sweep's particles' scattered light held while it is worked out for every step: a trace without it, kept apart)
const heldMark = () => (hooks.scatHeld() ? 'H|' : '');
/* (faceMark: with the diffracted field, the light at a fibre tip comes from the field worker after the trace that wanted it
   (pd-cavity.js faceFieldResult): when it comes the bench is traced again, so the light it couples into the fibre goes
   round the network and out of the tips it reaches, as the worker's own trace, which works it out on the spot, has it) */
const faceMark = () => (lightMode() === 'field' && faceFieldGen ? 'f' + faceFieldGen + '|' : '');
export const traceKeyNow = () => loadGen + '|' + MODS.rev + '|' + scatRevNow() + '|' + heldMark() + faceMark() + traceKeyRest();
/* the bench's key without the particles' answers' count: what a kept trace is filed under (traceStore), whose particles'
   answers are looked up again when it is taken */
const traceKeyBase = () => loadGen + '|' + MODS.rev + '|' + heldMark() + traceKeyRest();
// (a cavity's laser locked or as built among it: what is read from a trace, a detector's reading, a tip's light, is kept with it)
const traceKeyRest = () => (coversOff ? '' : bxLightKey(project)) + '|' + JSON.stringify(project.cavityLock || {}) + '|' + project.maxBounces + '|' + project.minPower + '|' + project.ghosts + '|' + lightMode() + '|' + accuracyKey() + '|' + project.benches.map(b => b.id).join(',') + '|' +
  '[' + project.elements.filter(e => e.type !== 'elec' && e.type !== 'draw').map(keyText) + ']|[' + (project.fibres || []).filter(F => !F.wire).map(keyText) + ']' + ELEC.driveKey();   // (and where their drives put the driven parts)
// what changes nothing in the light: a part's name and where it is written, its import notes, drawings; where a
// fibre component or a chip part sits (their networks are solved by what joins what: a fibre's length is its own
// setting), and the way a fibre or waveguide is drawn across the bench
const COSMETIC = new Set(['hide3d', 'label', 'name', 'assumed', 'design', 'source', 'lineColour', 'fillColour', 'scatScale', 'faceMap', 'mapScale', 'scatField', 'scatShape3d', 'bodyColour', 'bodyText', 'bodyWarn']);   // (scatScale: a particle's plots and pictures; faceMap, mapScale: how a screen's pattern is drawn; scatField, scatShape3d: a particle's pictures, see scatPics)
/* those of them a trace's kept answers may carry (a part's name in a cavity's list, in a field's key), as they stand: an
   answer kept with a trace that comes back after a part was renamed is worked out again */
export const cosmeticMark = () => project.elements.map(e => { let s = ''; for (const k of COSMETIC) if (e[k] !== undefined) s += k + ':' + (typeof e[k] === 'object' ? JSON.stringify(e[k]) : e[k]) + ';'; return s; }).join('|');
// a Particle's density, and out of air its temperature and pressure: its trap's figures are read with them (trapReport), its light is not
// how a mount was made and how its optic is held in it: the light meets its bodies where they stand, which are in the key themselves
const HOLDING = new Set(['stock', 'held']);
const UNLIT = new Set(['trapRho', 'trapT', 'trapP']);
// what a camera makes of its light, and how its frame is read and drawn: the light is met by its face alone (engines/ccd.js keeps its readings by these)
const CCD_READS = new Set(['arr', 'fill', 'sensor', 'qe', 'exposure', 'well', 'read', 'dark', 'gain', 'bits', 'offset', 'noise', 'seed', 'bayer', 'fR', 'fG', 'fB', 'fW', 'fT', 'view']);
const PLACED = new Set(['x', 'y', 'angle']), DRAWN = new Set(['path', 'ta', 'tb', 'route']);
function keyCut(k, v) {
  if (COSMETIC.has(k) || HOLDING.has(k)) return undefined;
  if (UNLIT.has(k) && this && this.type === 'particle' && (k === 'trapRho' || this.trapMed !== 'air')) return undefined;
  if (CCD_READS.has(k) && this && this.type === 'ccd') return undefined;
  if (k === 'mesh' && v && typeof v.data === 'string') return meshMark(v);      // (an imported body: its triangles by their mark, not their megabyte of text)
  if (PLACED.has(k) && this && (this.type === 'fcomp' || this.type === 'pic')) return undefined;
  if (DRAWN.has(k) && this && Array.isArray(this.a) && Array.isArray(this.b)) return undefined;
  return v && typeof v === 'object' && !Array.isArray(v) && !ArrayBuffer.isView(v) ? inOrder(v) : v;
}
/* A part (or a fibre) as the key has it (keyCut). Writing it out setting by setting is slow, and the key is asked for many
   times a picture, so what was written is kept beside the part's plain text, which is quick to make and is all the cut goes
   by: while the plain text is the same the part is, however it came by it (an edit, Undo, a drive's level put on and taken
   off), and nothing has to say that it changed. The last KEY_TEXTS states of a part are kept: at rest, and as its drive has
   it. (An imported body's plain text is megabytes: its cut is written each time, from its mesh's mark.) */
const KEY_TEXTS = 3, keyTexts = new WeakMap();
/* (tests) are the parts written out in the kept words as they would be afresh */
export const keyRight = () => project.elements.every(e => keyText(e) === JSON.stringify(e, keyCut));
export let keyCuts = 0;                    // how many times a part has been written out so (the tests count them)
export function keyText(e) {
  if (e.mesh) return JSON.stringify(e, keyCut);
  const plain = JSON.stringify(e);
  let L = keyTexts.get(e);
  if (!L) keyTexts.set(e, L = []);
  const i = L.findIndex(q => q.plain === plain);
  if (i === 0) return L[0].cut;
  const q = i > 0 ? L.splice(i, 1)[0] : { plain, cut: (keyCuts++, JSON.stringify(e, keyCut)) };
  L.unshift(q); if (L.length > KEY_TEXTS) L.pop();
  return q.cut;
}
/* A part's settings in one order, by name, however they came by them: one filled in as a panel opens (a laser's Frequency
   tuning) comes last on the page and in its place on a bench loaded with it, a worker's, and the two wrote the same bench as
   two keys: each of the worker's answers was thrown away, and after five the worker given up on */
const KEY_ORDER = new WeakMap();
export function inOrder(v) {
  const K = Object.keys(v); let O = KEY_ORDER.get(v), same = !!O && O.K.length === K.length;
  for (let i = 0; same && i < K.length; i++) same = O.K[i] === K[i];
  if (!same) { const S = K.slice().sort(); KEY_ORDER.set(v, O = { K, S: S.every((k, i) => k === K[i]) ? null : S }); }
  if (!O.S) return v;
  const o = {}; for (const k of O.S) { const q = v[k]; if (q !== undefined) o[k] = q; }
  return o;
}
/* A particle's pictures (its scattered field's estimate, scatField; its radiation pattern for the 3D view, scatShape3d)
   are made with the trace but are no part of the light, so they are no part of its key: unticking one while a sweep
   played traced every step again. A trace notes which it was asked for (scat.pics: { part id: [field, pattern] }) and
   keeps what it made on each fan (fieldKept, lobeKept); it serves any bench that wants no more pictures than it has,
   and what the bench shows of them (fan.field, fan.lobe) is set to the bench's ticks whenever a trace is taken up. */
const picsWanted = () => project.elements.filter(e => e.type === 'particle' && (e.scatField || e.scatShape3d));
export const traceHasPics = T => picsWanted().every(e => { const a = T && T.scat && T.scat.pics && T.scat.pics[e.id]; return !!a && (!e.scatField || a[0]) && (!e.scatShape3d || a[1]); }) || !(T && T.scat);
function scatPicsNote(T) {
  if (!T || !T.scat) return;
  T.scat.pics = {};
  for (const e of project.elements) if (e.type === 'particle') T.scat.pics[e.id] = [!!e.scatField, !!e.scatShape3d];
}
export function scatPics(T) {
  for (const F of (T && T.scat && T.scat.fans) || []) {
    if (F.fieldKept === undefined) F.fieldKept = F.field || null;
    if (F.lobeKept === undefined) F.lobeKept = F.lobe || null;
    const el = getEl(F.part);
    F.field = el && el.scatField && F.fieldKept ? F.fieldKept : undefined;
    F.lobe = el && el.scatShape3d && F.lobeKept ? F.lobeKept : undefined;
  }
}
/* The holes in the covers (core/boxes.js): placed for the light as it is with the covers off, when the bench has been
   edited by hand since they were last placed (the page says so) or a covered box has none yet. The bench is traced
   with no walls, and each covered box gets a hole where a beam crosses a wall of it: every ray and beam carrying at
   least a hundredth of its source's strongest (fainter light, a ghost, gets none and ends on the wall), a ray's hole
   round where it crosses, a beam's twice its 1/e² radius there. The trace that follows meets the walls. */
let coversOff = false, openKept = null;
const HOLE_MIN = 0.01;
function placeBoxHoles() {
  if (!project.boxes || !project.boxes.length) return;
  hooks.boxWalls();                              // (on the page: each cover's walls put round its parts as they stand)
  if (!bxDue(project)) return;
  setBxDue(false);
  coversOff = true;
  let T;
  try {
    const key = traceKeyBase();
    if (!openKept || openKept.key !== key) { traceSceneRaw(); openKept = { key, rays: lastTrace.rays || [], beams: lastTrace.beams || [] }; lastTraceKey = null; }
    T = openKept;
  } finally { coversOff = false; }
  const top = new Map(), note = (id, w) => { if (!(top.get(id) >= w)) top.set(id, w); };
  for (const r of T.rays) note('r' + r.src, r.w);
  for (const b of T.beams) note('b' + b.src, b.w);
  const byId = new Map(project.elements.map(e => [e.id, e]));
  for (const b of project.boxes) {
    const W = b.wall, first = b.members.map(id => byId.get(id)).find(Boolean);
    if (!b.collapsed || !W || !first) continue;
    const a = b.angle * deg, c = Math.cos(a), s = Math.sin(a), loc = (x, y) => [c * (x - W.x) + s * (y - W.y), -s * (x - W.x) + c * (y - W.y)], paths = [];
    for (const r of T.rays) {
      if (r.bench !== first.bench || !r.pts || !(r.w >= HOLE_MIN * top.get('r' + r.src))) continue;
      const path = []; for (let i = 0; i + 1 < r.pts.length; i += 2) path.push([...loc(r.pts[i], r.pts[i + 1]), r.zs ? r.zs[i >> 1] : BEAM_Z, 0]);
      paths.push(path);
    }
    for (const g of T.beams) {
      if (g.bench !== first.bench || !(g.len > 0) || !isFinite(g.len) || !(g.w >= HOLE_MIN * top.get('b' + g.src))) continue;
      const M2 = m2Env(byId.get(g.src)), w0 = beamAt(g.qr, g.qi, g.n, g.nm, M2), w1 = beamAt(g.qr + g.len, g.qi, g.n, g.nm, M2), z0 = g.z0 === undefined ? BEAM_Z : g.z0;
      if (!w0 || !w1) continue;
      paths.push([[...loc(g.x0, g.y0), z0, 2 * w0.w], [...loc(g.x0 + g.dx * g.len, g.y0 + g.dy * g.len), z0 + (g.uz || 0) * g.len, 2 * w1.w]]);
    }
    b.holes = bxHoles({ w: W.w, d: W.d, floor: b.floor, top: W.top }, paths);
  }
}
export function traceScene() {
  for (const e of project.elements) if (isLaserLike(e)) syncLine(e);
  applySpins();                                  // a group turned about its pivot by its spin, first
  applyHolders();                                // and a mounted optic's holder brought to where the optic stands
  placeBoxHoles();
  const key = traceKeyNow();
  if (key === lastTraceKey && lastTrace.beams && traceHasPics(lastTrace)) { scatPics(lastTrace); return; }
  // a sweep playing round again: each step's trace kept from the cycle before (with the sources it made: a fibre tip's
  // launches, a particle's cones), taken while its particles' answers are the very ones it was traced with
  const keep = traceStoreOn() && !stepStore.bypass;
  const c = keep ? traceStore.get(traceKeyBase()) : null;
  // (or the one trace offered for the bench as it is now, from where a particle's answer was just worked out: offerTrace)
  const o = traceOffer;
  traceOffer = null;
  const got = c && traceHasPics(c.T) && c.parts.every(([id, k]) => !k || scatFind(id, k, true)) ? c
    : o && !MODS.packs.size && o.key === traceKeyBase() && traceHasPics(o.T) && o.parts.every(([id, k]) => !k || scatFind(id, k, true)) ? o : null;
  if (got) {
    statsCache.clear(); diffCache.clear(); binCache.clear();
    lastTrace = surfsBack(got.T); lastTraceKey = key; lastTraceMs = got.ms; setVSRC(got.V); traceStoreHits++;
    scatPics(lastTrace);
    afterTrace();
    return;
  }
  const t0 = performance.now();
  traceCount++;
  traceSceneRaw();
  // the key as the bench stands after it (a split source takes its laser's settings as it goes)
  lastTraceKey = traceKeyNow();
  lastTraceMs = performance.now() - t0;
  scatPicsNote(lastTrace); scatPics(lastTrace);
  if (keep) keepTrace(traceKeyBase(), lastTrace, lastTraceMs);
}
/* The last trace held, with what the next one starts from (a laser's gain, a crystal's conversion, the beams that burn
   a vapour cell's holes): called, it is all put back, so a study may leave the bench as the page has it between its
   steps and take up again from its own last one (ui/optimise.js scanGen). What was read of it for the bench it is of, a
   screen's figures, comes back with it where the bench is that one again (traceIsBench) */
export function holdTrace() {
  const T = lastTrace, K = lastTraceKey, ms = lastTraceMs, V = VSRC, G = gainSat, N = nlcConv, C = cellPumps, P = cellPlanMemo;
  const read = traceIsBench() ? [statsCache, diffCache, binCache].map(M => [M, [...M]]) : [];
  return () => {
    lastTrace = T; lastTraceKey = K; lastTraceMs = ms; setVSRC(V); setGainSat(G); setNlcConv(N); cellPumps = C; setCellPlanMemo(P);
    statsCache.clear(); diffCache.clear(); binCache.clear();
    if (read.length) applyHolders();              // (a mounted optic put back takes its mount back with it, as before a trace)
    if (read.length && traceIsBench()) for (const [M, kept] of read) for (const [k, v] of kept) M.set(k, v);
  };
}
/* While a sweep plays, the traces of its steps are kept, so the second cycle and after (and a sweep played over steps
   rendered ahead) only draw them. A trace is a function of the bench as its key has it: within one trace the fibre
   network's light round its loops settles from nothing, a particle's scattered light comes from the answer kept for its
   own key. Not where a trace starts from the one before it: a laser's gain settling, a vapour cell's holes burnt
   (TRACE_STATEFUL), nor a mod's results. A trace whose particle had no answer yet for its state (stale, waiting) is not
   kept. Up to a few hundred thousand rays' worth, dropped when the sweeps stop. (The tests can turn it on with
   setTraceStoreTest: it is off in TEST_MODE otherwise.) */
export const traceStore = stepMaps.trace;
export let traceStoreHits = 0;
const TRACE_STORE_RAYS = 400000, TRACE_CYCLES = 200;         // (and for drives alone, a cycle of theirs at its finest: ui/finer.js FINER_MAX)
export const TRACE_STATEFUL = new Set(['gain', 'cell']);
let traceStoreTest = false;
export function setTraceStoreTest(on) { traceStoreTest = !!on; dropTraceStore(); }
/* whether traces may be kept on this bench at all, and whether they are now: while a sweep plays */
export const traceStoreCan = () => (!TEST_MODE || traceStoreTest) && !IN_WORKER && !MODS.packs.size && !project.elements.some(e => TRACE_STATEFUL.has(e.type));
// (or the bench at one of the steps of the sweeps' run, paused: its slider pulled along a sweep already worked out)
// (or the drives stepping through their cycle by themselves, each step waiting for its field: CLOCK.at, ui/drives.js driveFieldStep.
// Moving on from moment to moment, as on rays and beams, they come back to none)
export const traceStoreOn = () => traceStoreCan() && (hooks.playing() || cycleStep() || (!!stepStore.run && stepNow() !== null));
const cycleStep = () => CLOCK.at !== null && !!CLOCK.on && CLOCK.on.size > 0;
/* the particles' answers a trace was made with, [id, key] each, or null when one was still to come for it */
function traceParts(T) {
  const P = (T.scat && T.scat.parts) || {}, parts = [];
  for (const [id, R] of Object.entries(P)) {
    if (R.state === 'ok') parts.push([id, R.key]);
    else if (R.state !== 'dark' && R.state !== 'none' && R.state !== 'held') return null;
  }
  return parts;
}
/* a trace's size, about: its rays' points and its beams (what the budget counts it as) */
function traceBytes(T) {
  let b = 2000 + 600 * (T.beams || []).length;
  for (const r of T.rays || []) b += 120 + 8 * ((r.pts ? r.pts.length : 0) + (r.zs ? r.zs.length : 0));
  return b;
}
/* (kept in the sweeps' one store, engines/sweep-store.js, as its step's trace; one of no step of the run, within
   TRACE_STORE_RAYS of them) */
function keepTrace(key, T, ms, V = VSRC, step) {
  const parts = traceParts(T);
  if (!parts || T.net && T.net.pending) return;      // (an answer still to come, a particle's or a fibre tip's light: this trace is not the step's)
  const n = (T.rays || []).length + 1;
  stepKeep('trace', key, { T, ms, n, V, parts }, { bytes: traceBytes(T), n, step, loose: hooks.playing() ? { n: TRACE_STORE_RAYS } : { n: TRACE_STORE_RAYS, count: TRACE_CYCLES } });
}
export function dropTraceStore() { stepDropLayer('trace'); }
/* whether a trace is one keepTrace would keep: every particle's answer was there for it (none still to come) */
export const traceKeepable = T => !!T && !!traceParts(T);
/* A step's trace done elsewhere (a sweep's render worker traces every step it renders: worker/main.js, ui/sweeps.js), kept
   as the page's own would be, so that playing the step only draws it rather than tracing it again on the page. Filed by
   the bench as the worker had it after the trace (traceKeyRest there, as keepTrace's here), so it is found only when the
   page's bench is that very bench, with the particles' answers it was traced with; the sources a fibre tip made point
   back to the page's own laser, as a trace here leaves them. Taken only while traces are kept (traceStoreOn), and never
   over one the page traced itself. */
export const traceKeyRestNow = () => traceKeyRest();
export function keepTraceFrom(rest, T, ms, list, step, held) {
  // (while a sweep plays, or one's steps are being worked out ahead of it: stepStore.run)
  if (!traceStoreCan() || !(hooks.playing() || cycleStep() || stepStore.run) || !T || typeof rest !== 'string') return false;
  // (held: traced with its particles' light held, as the page has it while their scattering is solved: heldMark)
  const key = loadGen + '|' + MODS.rev + '|' + (held ? 'H|' : '') + rest;
  // (one kept already, not read yet: read there, the very trace, it takes the figures)
  const got = traceStore.get(key);
  if (got) { if (!got.T.figs && T.figs) { got.T.figs = T.figs; got.T.figMs = T.figMs; } return true; }
  keepTrace(key, T, ms, sourcesFrom(list), step);
  return traceStore.has(key);
}
/* the sources a trace made elsewhere, by id, those from a laser on this page pointing back to it */
function sourcesFrom(list) {
  const V = new Map();
  for (const v of list || []) {
    if (v.vRoot && v.vRoot !== v && v.vRoot.id) { const root = project.elements.find(e => e.id === v.vRoot.id); if (root) v.vRoot = root; }
    V.set(v.id, v);
  }
  return V;
}
/* A trace made elsewhere of the bench as it is now, offered for the next trace to take in place of tracing again: a
   particle's answer worked out on the scattering worker comes with the bench traced there with it (ui/scatter.js), which
   the page would otherwise trace again for itself as the answer arrives. Taken under the same conditions as a kept one
   (traceScene): the very bench, with the very answers, nothing traced statefully; one trace at a time, used once. */
let traceOffer = null;
export function offerTrace(rest, T, ms, list) {
  const parts = T && typeof rest === 'string' && !project.elements.some(e => TRACE_STATEFUL.has(e.type)) ? traceParts(T) : null;
  traceOffer = parts ? { key: loadGen + '|' + MODS.rev + '|' + rest, T, ms, V: sourcesFrom(list), parts } : null;
}
/* A full trace of the bench as it is now, done in the trace worker after a change by hand (page/workers.js), taken as the
   page's own so that a bench slow to trace leaves the page free: one with fibres, circuits, imported bodies or particles
   as well as free-space parts. The worker had the bench as the page sent it and the particles' answers the page has
   (traceAnswers), so its trace is the one the page would make. Taken only if it is for the very bench (its key, as an
   offered one's), nothing on it traced statefully and no mod, and each particle's answer in it is the one the page has
   (or, still to come, the page has none either: the page then asks for it as after its own trace). */
/* a trace to hand for the bench as it is (one offered, or kept by a sweep), which traceScene takes without tracing (its
   mounts brought to where their optics are first, as traceScene does) */
export const traceAtHand = () => { applyHolders(); const k = traceKeyBase(); return !!(traceOffer && traceOffer.key === k) || !!traceStore.get(k); };
/* the same, a step's kept trace with its screens' figures too */
export const traceReadAtHand = () => { applyHolders(); const got = traceStore.get(traceKeyBase()); return !!(got && got.T.figs); };
export const traceAdoptable = () => !MODS.packs.size && !project.elements.some(e => TRACE_STATEFUL.has(e.type));
export const traceAnswers = () => project.elements.filter(e => e.type === 'particle').map(e => { const c = scatAnswer(e.id); return c && [e.id, c.key, c.S]; }).filter(Boolean);
export function adoptTraceFrom(rest, T, ms, list, held) {
  if (T) applyHolders();                         // (the mounts where their optics now are, as the worker had them)
  if (!T || typeof rest !== 'string' || T.made && T.made.some || !traceAdoptable() || loadGen + '|' + MODS.rev + '|' + (held ? 'H|' : '') + rest !== traceKeyBase() || !traceHasPics(T)) return false;
  for (const [id, R] of Object.entries((T.scat && T.scat.parts) || {})) {
    const have = R && R.key ? scatFind(id, R.key, true) : null;
    if (R && R.state === 'ok' ? !have : !!have) return false;
  }
  statsCache.clear(); diffCache.clear(); binCache.clear();
  traceCount++; traceTaken++;
  lastTrace = surfsBack(T); lastTraceKey = traceKeyNow(); lastTraceMs = ms; setVSRC(sourcesFrom(list));
  scatPics(lastTrace);
  // (a playing sweep's step: kept for its next cycle, as traceScene keeps one made here)
  if (traceStoreOn() && !stepStore.bypass) keepTrace(traceKeyBase(), lastTrace, ms);
  afterTrace();
  return true;
}
/* A trace of the bench as it stood a moment ago, from the trace worker while a part is dragged (page/workers.js), taken as
   the last trace so that all the light is drawn, and read, from one whole trace until the next comes: each beam, field and
   figure as full as ever, only a moment behind the part. was: the parts as the worker was sent them (benchPose). They are
   put back so for as long as it takes to take the trace up (its surfaces are the parts' own) and to read it (read()), so
   what is read is what the bench read there; then they are where the hand has them again. It is filed under the bench it
   is of, never this one: whatever needs the bench as it is now (traceScene) traces it. True where that trace is the one the
   page would have made there (adoptTraceFrom); one that cannot be told so (a laser's gain settling, a mod's part) is drawn
   under no bench's name, and its readings are not to be trusted */
// (what a holder is set by is its own copy too: seatHolder writes in it, and one shared was turned twice over, once behind and once here)
export const benchPose = () => project.elements.map(e => [e, Object.assign({}, e, e.held && { held: { ...e.held } }, e.stock && { stock: structuredClone(e.stock) })]);
export function traceBehind(rest, T, ms, list, was, read, held) {
  if (!T) return false;
  const now = new Map(benchPose()), put = q => { for (const [e, s] of q) { for (const k of Object.keys(e)) if (!(k in s)) delete e[k]; for (const k of Object.keys(s)) if (e[k] !== s[k]) e[k] = s[k]; } };
  put(was);
  try {
    let sound = adoptTraceFrom(rest, T, ms, list, held);
    if (!sound) {
      statsCache.clear(); diffCache.clear(); binCache.clear();
      lastTrace = surfsBack(T); lastTraceKey = null; setVSRC(sourcesFrom(list)); scatPics(lastTrace);
    }
    if (read) read(sound);
    return sound;
  } finally { put(now); }
}
/* ---------- What is worked out from a trace, kept with it ----------
   A screen's figures (engines/screen-stats.js), a field's key, the cavities found: each is worked out from the last trace
   and the parts as they stand. A sweep's step kept (traceStore) comes round with its trace, and theirs came with it only
   if they were kept by the trace. They were let go at every trace taken up, as what was kept was named by the part alone,
   and one trace's figures would have been read for another's. Kept by the trace itself they cannot be; what is still to
   be kept out is one worked out with the parts elsewhere than the trace has them (a part moved and not traced yet), so
   one is kept only while the bench is the trace's own (traceIsBench). */
// (or the trace is being made: what the tracer itself asks for as it ends, the cavities)
export const traceBeingMade = () => traceDepth > 0;
export const traceIsBench = () => lastTraceKey !== null && lastTraceKey === traceKeyNow();
/* light round loops through free space and the fibres: what the tips send out, carried from
   one pass of the trace to the next, and how many passes it has had */
let tipCarry = null, tipPass = 0, traceDepth = 0;
const TIP_PASSES = 8;
export function traceSceneRaw() {
  const whole = traceDepth === 0;
  if (whole) { tipCarry = null; tipPass = 0; ELEC.quickFrom(0); }
  traceDepth++;
  try {
    traceSceneOnce();
    if (!whole) return;
    // a drive too quick for the light's way across the bench: traced again with the drive written on the light as sidebands
    // (engines/elec.js, fastPlan), and as before where they cannot be held
    const T = ELEC.quickDue();
    if (!T) return;
    tipCarry = null; tipPass = 0; ELEC.quickFrom(T);
    traceSceneOnce();
    if (!quickHeld() || !ELEC.quickHolds()) { tipCarry = null; tipPass = 0; ELEC.quickFrom(0); traceSceneOnce(); return; }
    lastTrace.quick = T;
  } finally { traceDepth--; if (whole) ELEC.quickFrom(null); }
}
/* did the last trace hold every sideband of the bench's quick drives: none given up for their number, and no light
   that met one of those parts more often than it can split (its path marked u) come to where it is read */
let unsplit = 0;
const READS = new Set(['detector', 'screen', 'fibre', 'spectrometer', 'horn']);
export const quickHeld = () => !lastTrace.truncated && !(lastTrace.net && lastTrace.net.truncated) && !unsplit;
/* ---------- Heights: each part's optical centre above the breadboard ----------
   A part may sit higher or lower than the beam height (75 mm, the default). Each ray carries
   its height z and its slope u (dz/ds), and is traced exactly in 3D (see intersect3): a part
   takes only the light that lands inside its aperture, round or square, once its height is
   counted; a curved surface is met where the ray reaches it, and bends the light by its normal
   there in 3D, s and p taken from its own plane of incidence; a mask's delay bends it by its
   gradient both ways, a grating keeps its rise across the grooves. With every part at the beam
   height and every source a line none of this runs, and the bench traces exactly as it did. */
/* A source's rays across its beam: [t across in the bench plane, s up out of it], each from -0.5
   to 0.5 of its width (and of its divergence, for a point source). A line, as ever, n across;
   a cross, n across and n up; a square grid of n by n, trimmed to the round beam; or hexapolar,
   rings of 6, 12, 18... about the middle, as lens design programs trace a pupil. */
export const RAY_PATTERNS = [['line', 'A line across the bench'], ['cross', 'A cross: across and up'], ['grid', 'A grid across the beam'], ['hex', 'Hexapolar rings']];
/* A line of n rays standing for a round beam (a source's round): each ray's power the area of the ring of the beam it
   stands for, from its distance off the middle (half the spacing either side), so an aperture of half the width passes a
   quarter, as a real round beam's would. As a mean of 1: the beam's power is the same. Rays at at(i) across [-1/2, 1/2] */
export function roundWeights(n) {
  if (n <= 1) return [1];
  const dt = 1 / (n - 1), w = [];
  for (let i = 0; i < n; i++) {
    const r = Math.abs(i / (n - 1) - 0.5), r0 = Math.max(0, r - dt / 2), r1 = Math.min(0.5 + dt / 2, r + dt / 2);
    w.push((r1 * r1 - r0 * r0) / (r === 0 ? 1 : 2));          // a ring is shared by the two rays either side of the middle
  }
  const m = w.reduce((a, b) => a + b, 0) / n;
  return w.map(v => v / m);
}
/* how many rays a source launches across its beam, for each of its wavelengths: its pattern's (a hexapolar fan of 11
   across is 91), not its rays setting; each carries that share of the power (a ray's own amplitude carries the rest:
   an angular size's or a lamp's rays from one point share that point's) */
export const raysLaunched = src => Math.max(1, !raysOn(src) ? 0 : lampEmits(src) ? lampRaysOf(src).length : rayPattern(src, src.rays).length);
/* the same for one pass over the rays that land somewhere, each source's share (one over its rays and its wavelengths) worked out once: a
   pattern of tens of thousands of rays was made again for each of them, and a detector in a wide bundle took seconds to read */
export function rayShares() { const per = new Map(); return src => { let v = per.get(src); if (v === undefined) per.set(src, v = 1 / (raysLaunched(src) * (isLedChip(src) ? LED_LINES : sourceLines(src).length))); return v; }; }
export function rayPattern(src, n) {
  const pat = src.pattern || 'line', out = [], at = i => n === 1 ? 0 : i / (n - 1) - 0.5;
  if (pat === 'line' || n <= 1) { for (let i = n - 1; i >= 0; i--) out.push([at(i), 0, i]); return out; }
  if (pat === 'cross') {
    for (let i = n - 1; i >= 0; i--) out.push([at(i), 0, i]);
    for (let j = n - 1; j >= 0; j--) if (Math.abs(at(j)) > 1e-12) out.push([0, at(j), n + j]);
    return out;
  }
  if (pat === 'grid') {
    for (let i = n - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) { const t = at(i), u = at(j); if (t * t + u * u <= 0.25 + 1e-9) out.push([t, u, i * n + j]); }
    return out;
  }
  // hexapolar: as many rings as fit n across the diameter
  const R = Math.max(1, Math.round((n - 1) / 2));
  out.push([0, 0, 0]);
  for (let k = 1; k <= R; k++) for (let m = 0; m < 6 * k; m++) { const r = k / (2 * R), a = 2 * Math.PI * m / (6 * k); out.push([r * Math.cos(a), r * Math.sin(a), out.length]); }
  return out;
}
export const zOf = el => el && el.z !== undefined ? el.z : BEAM_Z;
export function setZ(el, z) { if (!isFinite(z)) return; z = clamp(+z, 0, Z_MAX); if (Math.abs(z - BEAM_Z) < 1e-9) delete el.z; else el.z = +z.toFixed(4); }
const anyHeights = () => (!coversOff && (project.boxes || []).some(b => b.collapsed && b.wall)) || project.elements.some(e => detHoused(e) || isPellicle(e) || isHoused(e) || laserHoused(e) || e.type === 'block' || e.type === 'ccd' || e.type === 'stl' || e.retro || (e.z !== undefined && e.z !== BEAM_Z) || e.tip || e.roll || (e.type === 'source' && ((e.pattern && e.pattern !== 'line') || lampEmits(e))) || (e.type === 'fibre' && e.emitPattern) || (e.type === 'particle' && e.scatLight !== false));
// a mirror tipped out of the plane: degrees, up positive; kept only when not 0
export const tippable = el => FREE_3D.has(el.type) && el.type !== 'draw' && el.type !== 'link';
// rolled about its own axis: degrees, right-handed about the way it faces; kept only when not 0
export function setRoll(el, v) { if (!isFinite(v)) return; v = ((+v + 180) % 360 + 360) % 360 - 180; if (Math.abs(v) < 1e-9) delete el.roll; else el.roll = +v.toFixed(6); holdOptic(el); }
export function setTip(el, v) { if (!isFinite(v)) return; v = clamp(+v, -90, 90); if (Math.abs(v) < 1e-9) delete el.tip; else el.tip = +v.toFixed(6); holdOptic(el); }
// a part's aperture out of the plane: round about its centre (a lens, a mirror, a plate), or a
// square band as tall as it is wide (a screen, a cube, a block): the part says (zSquare, zHalf)
const zSquare = el => { const P = PARTS[el.type], q = P && P.zSquare; return typeof q === 'function' ? q(el) : !!q; };
const zHalf = (el, semi) => { const P = PARTS[el.type]; return P && P.zHalf ? P.zHalf(el) : semi; };
function zInside(s, yy, h) {
  const el = s.el;
  if (!el || !s.semi) return true;
  if (zSquare(el)) return Math.abs(h) <= zHalf(el, s.semi) + 1e-9;
  if (s.zr > 0) return (yy * yy) / (s.semi * s.semi) + (h * h) / (s.zr * s.zr) <= 1 + 1e-12;      // an ellipse: semi across, zr up
  return yy * yy + h * h <= s.semi * s.semi * (1 + 1e-12) + 1e-12;
}
/* Out of the plane the trace is as exact as in it. A ray carries its in-plane direction (unit),
   its height z and its slope u = dz/ds along the bench, so its 3D direction is (dx, dy, u) over
   sqrt(1 + u^2). A surface that is a plane in the bench (a flat, a cube's face, a cylinder
   curved in the plane) stands straight up, so where a ray meets it is found in the plane alone;
   a curved one (a lens's or a mirror's face, turned about its axis, or a cylinder curved out
   of the plane) is met where the ray reaches it in 3D, its normal taken there in 3D, and the
   light bent by Snell's law and the law of reflection as vectors. */
const zCurved = s => !!s.cylS || (!s.flat && s.cyl !== 'plane');
function cylOut(s) {
  if (!s._co) { const S = s.cylS; Object.defineProperty(s, '_co', { value: { c: S.c || 0, k: S.k || 0, a2: S.a2 || 0, A: S.A || [], odd: S.odd }, enumerable: false }); }
  return s._co;
}
/* how far a cylinder curved up and down reaches along its axis, either way from its vertex */
function cylSpan(s) {
  if (!Object.prototype.hasOwnProperty.call(s, '_cx')) {               // (its own: a surface carried on past its rim reaches further)
    let lo = 0, hi = 0;
    for (let i = 0; i <= 64; i++) { const v = rawSag(cylOut(s), s.semi * (i / 32 - 1)); if (v < lo) lo = v; if (v > hi) hi = v; }
    Object.defineProperty(s, '_cx', { value: [lo - 1e-9, hi + 1e-9], enumerable: false });
  }
  return s._cx;
}
// the sag of a surface at y across and h up from its centre: a surface of revolution about its
// axis (an off-axis segment's parent's axis), or a cylinder's profile up and down
export function sag3(s, y, h) {
  if (s.tile) return tileSag(s.tile, y, h);
  if (s.cylS) return rawSag(cylOut(s), h);
  if (s.cyl === 'plane') return sagFn(s, y);
  // a freeform's terms, x up (h) and y across, about the parent surface's vertex
  const f = s.FL ? ffSag(s.FL, h, y + (s.y0 || 0)) - (s.y0 ? ffSag(s.FL, 0, s.y0) : 0) : 0;
  if (s.y0) return rawSag(s, Math.hypot(y + s.y0, h)) - s.sag0 + f;
  return rawSag(s, Math.hypot(y, h)) + f;
}
// its unit normal there, towards local +x
function normal3(s, y, h) {
  let nx = 1, ny = 0, nz = 0;
  if (s.cylS) nz = -rawDsag(cylOut(s), h);
  else if (s.cyl === 'plane') ny = -dsagFn(s, y);
  else if (s.tile) { const [gy, gh] = tileGrad(s.tile, y, h); ny = -gy; nz = -gh; }
  else {
    const Y = y + (s.y0 || 0), r = Math.hypot(Y, h);
    if (r > 1e-12) { const m = rawDsag(s, r) / r; ny = -m * Y; nz = -m * h; }
    if (s.FL) { const [gh, gy] = ffGrad(s.FL, h, Y); ny -= gy; nz -= gh; }
  }
  const l = Math.hypot(nx, ny, nz);
  return [nx / l, ny / l, nz / l];
}
/* How a face curves where a ray meets it, whichever way it stands: two directions along it there (T) and its curvature
   between them (S), from how its normal turns a hair to either side */
function faceShape(s, px, py, h, N) {
  const l = Math.hypot(N[0], N[1]), T1 = [-N[1] / l, N[0] / l, 0], T2 = [N[1] * T1[2] - N[2] * T1[1], N[2] * T1[0] - N[0] * T1[2], N[0] * T1[1] - N[1] * T1[0]];
  const e = 1e-3 * Math.max(1e-2, Math.min(s.semi || 1, 1));
  const turn = T => { const [wx, wy] = toWorldDir(s.f, T[0], T[1]), a = hitNormal(s, px + e * wx, py + e * wy, h + e * T[2]), b = hitNormal(s, px - e * wx, py - e * wy, h - e * T[2]); return a.map((v, i) => (b[i] - v) / (2 * e)); };
  const D1 = turn(T1), D2 = turn(T2), m = (vdot3(T1, D2) + vdot3(T2, D1)) / 2;
  return { T: [T1, T2], S: [vdot3(T1, D1), m, m, vdot3(T2, D2)] };
}
/* A face's ray matrix across a beam that meets it out of the bench plane: [A, C, D] along the beam's own axis in the plane
   as it leaves (beamAxes). v is the step along the face that is one step along that axis; the wave's curvature is matched
   along it: what the face adds is g times its curvature, less a diffractive face's power, and the light it came with is
   spread as v is across the beam on its way in (d1), whichever way that lies there: a flat mirror that turns the beam
   about its axis does nothing to it. In the plane this is the tangential matrix; a mirror tipped back has its sagittal one */
function abcd3(F, d1, d2, g, Pd, n1, n2) {
  const [T1, T2] = F.T, S = F.S, across = d => { const l = Math.hypot(...d), [x, y] = beamAxes(d.map(v => v / l)); return [vdot3(x, T1), vdot3(x, T2), vdot3(y, T1), vdot3(y, T2)]; };
  const P = across(d1), Q = across(d2), dq = Q[0] * Q[3] - Q[1] * Q[2];
  if (Math.abs(dq) < 1e-9) return null;
  const v = [Q[3] / dq, -Q[2] / dq], came = Math.hypot(P[0] * v[0] + P[1] * v[1], P[2] * v[0] + P[3] * v[1]);
  if (!(came > 1e-9)) return null;
  const A = 1 / came, C = A * (g * (S[0] * v[0] * v[0] + (S[1] + S[2]) * v[0] * v[1] + S[3] * v[1] * v[1]) - Pd * (v[0] * v[0] + v[1] * v[1])) / n2;
  return [A, C, n1 / (n2 * A)];
}
// where a ray from (px, py) at h0 up, along (dx, dy) in the plane rising u per unit, first meets
// a curved surface: t along the plane, as intersectSurf gives it
export function intersect3(s, px, py, h0, dx, dy, u, tmin) {
  px -= s.z;
  let xmin = s.xmin - s.z, xmax = s.xmax - s.z;
  if (s.cylS) {
    [xmin, xmax] = cylSpan(s);
  }
  let t0 = tmin, t1 = Infinity;
  const slab = (p, d, lo, hi) => {
    if (Math.abs(d) < 1e-15) return p >= lo && p <= hi;
    let a = (lo - p) / d, b = (hi - p) / d;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    return true;
  };
  if (!slab(px, dx, xmin, xmax) || !slab(py, dy, -s.semi, s.semi) || !slab(h0, u, -s.semi, s.semi) || !(t0 <= t1)) return null;
  if (s.conicOnly && !s.cylS) {
    // closed form: c(y² + h² + (1+k)x²) − 2x = 0, keeping the branch through the vertex (a cylinder curved in the plane: no h)
    const q = 1 + s.k, c = s.c, hw = s.cyl === 'plane' ? 0 : 1;
    const A = c * (dy * dy + hw * u * u + q * dx * dx);
    const B = 2 * c * (py * dy + hw * h0 * u + q * px * dx) - 2 * dx;
    const C = c * (py * py + hw * h0 * h0 + q * px * px) - 2 * px;
    let r1, r2;
    if (Math.abs(A) < 1e-14) { if (Math.abs(B) < 1e-15) return null; r1 = r2 = -C / B; }
    else {
      const disc = B * B - 4 * A * C;
      if (disc < 0) return null;
      const sq = Math.sqrt(disc), qq = -0.5 * (B + (B >= 0 ? sq : -sq));
      r1 = qq / A; r2 = qq !== 0 ? C / qq : r1;
      if (r1 > r2) [r1, r2] = [r2, r1];
    }
    for (const t of [r1, r2]) {
      if (t < tmin || t < t0 - 1e-9 || t > t1 + 1e-9) continue;
      const y = py + t * dy;
      if (Math.abs(y) > s.semi || inHole(s, y, h0 + t * u)) continue;
      if (Math.abs(px + t * dx - sag3(s, y, h0 + t * u)) < 1e-6 * (1 + Math.abs(px))) return t;
    }
    return null;
  }
  if (s.zone) {
    // a zoned face met in 3D: its steps' walls split the search (core/geometry.js zoneHit); at a wall the light is lost
    const Z = zoneHit(s, px, py, h0, dx, dy, u, t0, t1);
    if (!Z || Math.hypot(py + Z.t * dy, h0 + Z.t * u) > s.semi + 1e-9) return null;
    wallHit = Z.wall;
    return Z.t;
  }
  // otherwise the first root of x(t) − sag(y(t), h(t)); f' is at most |dx| + |(dy, u)| max|grad sag|
  const t = firstRoot(t => px + t * dx - sag3(s, py + t * dy, h0 + t * u), t0, t1, Math.abs(dx) + Math.hypot(dy, u) * slopeMax(s, true));
  return t !== null && Math.abs(py + t * dy) <= s.semi + 1e-9 && !inHole(s, py + t * dy, h0 + t * u) ? t : null;
}
/* A part tipped out of the plane by s.tip (radians, about its own across axis, up positive):
   the ray, in the part's frame, is taken into the tipped frame, where the part is as it was,
   and on into a face's own frame (a cube's or prism's face, lf); it is met there in 3D and
   kept only inside the aperture, round or square (see zInside). t is along the ray, as ever */
// how many passes through one modulator, and through one grating or AOM, split a ray: light caught going to and fro through a
// part would branch again on every pass. Counted by the part (a ray carries the ids of those that have split it, one a
// pass), so light through any number of them one after another is split by each
const EOM_PASSES = 2, GRATING_PASSES = 3, NO_SPLITS = Object.freeze([]);
const passesOf = (by, id) => { let n = 0; for (const q of by) if (q === id) n++; return n; };
export function tipFrame(s, x, h) { const c = Math.cos(s.tip), n = Math.sin(s.tip); return [x * c + h * n, -x * n + h * c]; }
// and rolled about its own axis by s.roll (radians, right-handed about it): across and up in the rolled frame
export function rollFrame(s, y, z) { if (!s.roll) return [y, z]; const c = Math.cos(s.roll), n = Math.sin(s.roll); return [y * c + z * n, -y * n + z * c]; }
// a point (or, with no shift, a direction) of the part's tipped frame in a face's own frame
export function faceFrame(s, x, y, shift) {
  const L = s.lf; if (!L) return [x, y];
  const X = shift ? x - L.x : x, Y = shift ? y - L.y : y, c = Math.cos(L.a), n = Math.sin(L.a);
  return [X * c + Y * n, -X * n + Y * c];
}
// where a ray meets a tipped or rolled part's face: t along it and (y, z) across and up the face, its rim not asked
function tipFace(s, px, py, h0, dx, dy, u, tmin) {
  const [qx, qz0] = tipFrame(s, px, h0), [ex, ez0] = tipFrame(s, dx, u);
  const [qy, qz] = rollFrame(s, py, qz0), [ey, ez] = rollFrame(s, dy, ez0);
  const [fx, fy] = faceFrame(s, qx, qy, true), [gx, gy] = faceFrame(s, ex, ey, false);
  let t;
  if (s.flat && !s.cylS) { if (Math.abs(gx) < 1e-15) return null; t = (s.z - fx) / gx; if (t < tmin) return null; }   // (a cylinder curved out of the plane is flat in it, not here)
  else t = intersect3(s, fx, fy, qz, gx, gy, ez, tmin);
  if (t === null) return null;
  return { t, y: fy + gy * t, z: qz + ez * t, gx };
}
// (shut: a plate with openings met as if it had none)
function intersectTip(s, px, py, h0, dx, dy, u, tmin, shut) {
  const H = tipFace(s, px, py, h0, dx, dy, u, tmin);
  if (!H) return null;
  const { t, y, z } = H;
  if (inHole(s, y, z)) return null;
  if (!shut && s.open && s.open(y, z)) return null;                 // a plate with openings (a box's lid): through one, or past its edge
  // a face with an outline of its own (a corner cube's). Where its faces meet, a ray meets two or three of them at one
  // point: each is met in turn from the last with no way between them (see tMin), and a face the ray is already
  // leaving is not met again there
  if (s.clip) return (t > 1e-4 || H.gx < 0) && s.clip(y, z) ? t : null;
  if (s.el && zSquare(s.el)) return Math.abs(y) <= s.semi + 1e-9 && Math.abs(z) <= zHalf(s.el, s.semi) + 1e-9 ? t : null;
  if (s.zr > 0) return (y * y) / (s.semi * s.semi) + (z * z) / (s.zr * s.zr) <= 1 + 1e-12 ? t : null;
  return y * y + z * z <= s.semi * s.semi * (1 + 1e-12) + 1e-12 ? t : null;
}
// its unit normal where a ray at (px, py) in the part's frame, h up, meets it: in the frame of
// the surface's own in-plane axes (s.f), as the trace takes it
/* A diffractive face (s.ph, in order s.dm): at a point of its part's frame (y across, h up), the pull
   m λ/2π ∇φ along it, as a direction of the frame of s.f, and the path m λ φ/2π it adds (mm) */
function dpPull(s, px, py, h, lam) {
  let fy = py, fz = h;
  if (s.tilt) { const [qx, qz0] = tipFrame(s, px, h), [qy, qz] = rollFrame(s, py, qz0); fy = faceFrame(s, qx, qy, true)[1]; fz = qz; }
  const r2 = fy * fy + fz * fz, q = s.dm * lam / (2 * Math.PI), g = q * dpSlopeOverR(s.ph, r2);
  return { G: s.tilt ? faceToLocal(s, 0, g * fy, g * fz) : [0, g * fy, g * fz], path: q * dpPhase(s.ph, r2) };
}
/* A graded glass (core/gradient.js) in a lens: a point of the world (x, y, height) across and up from the
   part's axis (in the face frame of a part tipped or rolled), the index there, and its gradient in the world */
const GR_STEPS = 20000;               // steps a ray may take in one before it is given up (one guided round for ever)
function grLocal(s, X) {
  const [lx, ly] = toLocal(s.tilt ? s.ef : s.f, X[0], X[1]), h = X[2] - zOf(s.el);
  if (!s.tilt) return [ly, h];
  const [qx, qz0] = tipFrame(s, lx, h), [qy, qz] = rollFrame(s, ly, qz0);
  return [faceFrame(s, qx, qy, true)[1], qz];
}
function grN(gr, X) { const [y, z] = grLocal(gr.s, X); return gr.nb + grDelta(gr.G, y * y + z * z); }
/* the ray going into a graded glass through face s (material m, index nb on the axis): its terms, the step it takes
   (the part's, or one short against its width), the slab the field is split into, and, for a graded disc, the power
   it absorbs per mm where the ray is (core/grin.js grinSlab: each density's own loss) */
function grInto(s, m, nb, isQ, nm) {
  const dia = s.el.grin ? s.el.length : s.el.diameter, h = m.gh > 0 ? Math.min(m.gh, grH(dia) * 5) : grH(dia), G = s.grin;
  const slab = G ? Math.max(h, Math.min(dia / 6, G.T / 6)) : Math.max(h, Math.min(0.25, dia / 6));
  const gr = { s, G: m.grad, nb, h, slab, steps: 0, len: 0, done: 0, at: isQ ? true : null, aAt: null, aR2: null };
  gr.aR2 = grLoss(s, nm);
  if (gr.aR2) { gr.aAt = X => { const [y, z] = grLocal(s, X); return gr.aR2(y * y + z * z); }; }
  return gr;
}
// a graded disc's loss (power, per mm) by the square of the radius; null for a glass whose loss does not vary
function grLoss(s, nm) { const G = s.grin, L = nm * 1e-6; return G ? r2 => G.alpha(Math.sqrt(r2), L) : null; }
function grGrad(gr, X) {
  const s = gr.s, [y, z] = grLocal(s, X), g = grSlopeOverR(gr.G, y * y + z * z);
  const L = s.tilt ? faceToLocal(s, 0, g * y, g * z) : [0, g * y, g * z], [wx, wy] = toWorldDir(s.f, L[0], L[1]);
  return [wx, wy, L[2]];
}
function tipNormal(s, px, py, h) {
  const [qx, qz0] = tipFrame(s, px, h), [qy, qz] = rollFrame(s, py, qz0), [, fy] = faceFrame(s, qx, qy, true);
  return faceToLocal(s, ...(s.flat && !s.cylS ? [1, 0, 0] : normal3(s, fy, qz)));
}
// a direction in a tipped or rolled part's face frame, in the frame of the face's in-plane axes (s.f)
function faceToLocal(s, a, b, c) {
  const L = s.lf, la = L ? L.a : 0, cl = Math.cos(la), sl = Math.sin(la);
  [a, b] = [a * cl - b * sl, a * sl + b * cl];                         // into the part's rolled frame
  if (s.roll) { const cr = Math.cos(s.roll), sr = Math.sin(s.roll); [b, c] = [b * cr - c * sr, b * sr + c * cr]; }   // unrolled
  const ct = Math.cos(s.tip), st = Math.sin(s.tip);
  [a, c] = [a * ct - c * st, a * st + c * ct];                         // tipped back up
  return [a * cl + b * sl, -a * sl + b * cl, c];                       // into the face's in-plane axes
}
/* A ray's polarisation frame: s across it as near straight up as it can be, p = ±(d × s), the
   sign turning over at each reflection (the parity convention the trace keeps throughout). In
   the bench plane s is straight up, so nothing below changes there. Off it, a surface's own s
   (along n × d, across its plane of incidence) is turned from the ray's, so the amplitudes are
   turned into the surface's frame for its Fresnel coefficients and back out of it after. */
export function polFrame(d, sig, fx) {
  let sx, sy, sz;
  if (Math.hypot(d[0], d[1]) > 1e-6) { sx = -d[2] * d[0]; sy = -d[2] * d[1]; sz = d[0] * d[0] + d[1] * d[1]; }
  else {
    // straight up or down there is no "up" across it: s is taken along the bench's x instead
    // (fx: that direction in the surface's frame), the same whichever part the ray meets
    const w = fx || [1, 0, 0], k = w[0] * d[0] + w[1] * d[1] + w[2] * d[2];
    sx = w[0] - k * d[0]; sy = w[1] - k * d[1]; sz = w[2] - k * d[2];
  }
  const l = Math.hypot(sx, sy, sz);
  sx /= l; sy /= l; sz /= l;
  return [[sx, sy, sz], [sig * (d[1] * sz - d[2] * sy), sig * (d[2] * sx - d[0] * sz), sig * (d[0] * sy - d[1] * sx)]];
}
export const vdot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// amplitudes [sr, si, pr, pi] in one frame into another about the same ray: c = s.s', n = p.s'
const turnJ = (J, c, n) => [c * J[0] + n * J[2], c * J[1] + n * J[3], -n * J[0] + c * J[2], -n * J[1] + c * J[3]];
// from a surface's s (sLoc) and the ray's direction d with sign sig, into the ray's own frame
function fromSurfFrame(J, sLoc, d, sig, fx) {
  const l = Math.hypot(d[0], d[1], d[2]), u = [d[0] / l, d[1] / l, d[2] / l];
  const [S] = polFrame(u, sig, fx);
  const pl = [sig * (u[1] * sLoc[2] - u[2] * sLoc[1]), sig * (u[2] * sLoc[0] - u[0] * sLoc[2]), sig * (u[0] * sLoc[1] - u[1] * sLoc[0])];
  return turnJ(J, vdot3(sLoc, S), vdot3(pl, S));
}
/* A part inside another part's glass (a ball of air in a tank of water, a lens cemented into a block): the surroundings
   of its faces are that glass, where the faces say air. Worked out from where the parts stand, before a trace: the
   glass at a point is the near side of the first face of the body met from it, looked for along the body's axis both
   ways (or across it both ways: a lens has no faces at its rim), and a part is inside when each of its faces' ends and
   middles is in the one glass. Its faces then refract, reflect and are coated against that glass as any face is against
   its own two media. A part only partly inside, or tipped out of the plane, is settled where the light meets it (mixGlass). */
const isAir = m => !m || m.glass === 'AIR';
function glassAt(B, X, Y) {
  const f = B[0].ef || B[0].f;
  for (const [ax, ay] of [[f.c, f.s], [-f.s, f.c]]) {
    let M = null, both = true;
    for (const sg of [1, -1]) {
      const dx = sg * ax, dy = sg * ay;
      let best = Infinity, m = null;
      for (const q of B) {
        const sf = q.f, rx = X - sf.ox, ry = Y - sf.oy, ldx = dx * sf.c + dy * sf.s, ldy = -dx * sf.s + dy * sf.c;
        const t = intersectSurf(q, rx * sf.c + ry * sf.s, -rx * sf.s + ry * sf.c, ldx, ldy, 1e-9);
        if (t === null || !(t < best)) continue;
        const ly = -rx * sf.s + ry * sf.c + t * ldy;
        best = t; m = (ldx - ldy * dsagFn(q, ly)) > 0 ? q.front : q.back;
      }
      if (isAir(m) || (M && m !== M)) { both = false; break; }
      M = m;
    }
    if (both && M) return M;
  }
  return null;
}
function nestGlass(surfs) {
  const by = new Map(), own = new Map();
  for (const q of surfs) if (q.kind === 'refract' && q.front && q.back && !q.mesh) { let L = by.get(q.el); if (!L) by.set(q.el, L = []); L.push(q); }
  if (by.size < 2) return;
  const flat = L => L.every(q => !q.tilt);
  for (const [el, E] of by) {
    if (!flat(E) || !E.some(q => isAir(q.front) || isAir(q.back))) continue;
    const pts = [];
    for (const q of E) for (const y of [-0.999 * q.semi, 0, 0.999 * q.semi]) pts.push(toWorld(q.f, q.z + sagFn(q, y), y));
    let M = null, size = Infinity;
    for (const [bel, B] of by) {
      if (bel === el || !flat(B) || Math.abs(zOf(bel) - zOf(el)) > 1e-6) continue;
      const m = glassAt(B, pts[0][0], pts[0][1]);
      if (!m || !pts.every(([X, Y]) => glassAt(B, X, Y) === m)) continue;
      const sz = Math.max(...B.map(q => q.semi));          // (one inside another inside a third: the nearest round it)
      if (sz < size) { size = sz; M = m; }
    }
    if (M) for (const q of E) { own.set(q, { front: q.front, back: q.back }); if (isAir(q.front)) { q.front = M; q.nested = true; } if (isAir(q.back)) { q.back = M; q.nested = true; } }
  }
  mixGlass(by, own);
}
/* What the parts' places alone cannot settle (a part only partly in another's glass, or tipped out of the plane) is worked
   out where the light meets a face. The glass a hair off the face on each side is that of the smallest body the point is
   inside, the face's own or another's, else air; a point is inside a body where a line through it meets the body's faces
   from inside both ways, along the body's axis (tipped as it is) or across it. So a ball standing half out of a tank has
   water round the half in it and air round the rest, and the tank's face where it runs through the ball has the ball's
   glass on both sides: no face there at all. Only bodies that may overlap another are asked. */
function mixGlass(by, own) {
  const bodies = [];
  for (const [el, B] of by) {
    const pts = [];
    for (const q of B) for (const y of [-q.semi, 0, q.semi]) pts.push(toWorld(q.f, q.z + sagFn(q, y), y));
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    const size = Math.max(...B.map(q => q.semi));
    bodies.push({ el, B, size, cx, cy, cz: zOf(el), r: Math.max(...pts.map(p => Math.hypot(p[0] - cx, p[1] - cy))) + size });
  }
  for (const A of bodies) {
    const near = bodies.filter(O => O !== A && Math.hypot(O.cx - A.cx, O.cy - A.cy, O.cz - A.cz) < O.r + A.r);
    if (!near.length) continue;
    const mix = { body: A, near, own };
    for (const q of A.B) Object.defineProperty(q, 'mix', { value: mix, enumerable: false, configurable: true });
  }
  for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
    const A = bodies[i], O = bodies[j];
    if (Math.hypot(O.cx - A.cx, O.cy - A.cy, O.cz - A.cz) < O.r + A.r) for (const q of A.B) for (const r of O.B) contactOf(q, r, own);
  }
}
/* Two parts' faces lying on each other (a tank's glass wall flush against its water, a doublet as two parts, two prisms
   made a cube): there is no air between them, so where both are the light meets one face, from the one glass to the
   other, as it does inside a cemented lens. One of the two stands for it (keep: the coated one, or the first) and the
   other is not met there. Faces lie on each other when points over the smaller are all on the larger's surface within
   a nanometre (EPS), each with its glass on its own side: a curved face touching a flat one at its middle is not. Two
   faces that each do something of their own to the light (both coated, or a diffractive one against a coated one) stay two. */
const faceWorld = (q, x, y, h) => {
  if (!q.tilt) return [...toWorld(q.f, x, y), zOf(q.el) + h];
  const L = q.lf;
  if (L) { const c = Math.cos(L.a), n = Math.sin(L.a); [x, y] = [x * c - y * n + L.x, x * n + y * c + L.y]; }
  if (q.roll) { const c = Math.cos(q.roll), n = Math.sin(q.roll); [y, h] = [y * c - h * n, y * n + h * c]; }
  const c = Math.cos(q.tip), n = Math.sin(q.tip);
  [x, h] = [x * c - h * n, x * n + h * c];
  return [...toWorld(q.ef, x, y), zOf(q.el) + h];
};
// how far (X, Y, Z) is off face q, along its axis; null outside its rim
function offFace(q, X, Y, Z) {
  let x, y, h = Z - zOf(q.el);
  if (!q.tilt) [x, y] = toLocal(q.f, X, Y);
  else { [x, y] = toLocal(q.ef, X, Y); [x, h] = tipFrame(q, x, h); [y, h] = rollFrame(q, y, h); [x, y] = faceFrame(q, x, y, true); }
  return Math.abs(y) <= q.semi + 1e-9 && zInside(q, y, h) && !inHole(q, y, h) ? Math.abs(x - q.z - sag3(q, y, h)) : null;
}
function contactOf(q, r, own) {
  const side = f => { const o = own.get(f) || f, a = isAir(o.front), b = isAir(o.back); return a === b ? 0 : a ? -1 : 1; };      // which side of it the air is
  const sq = side(q), sr = side(r), acts = f => !!(f.coat && f.coat.mode && f.coat.mode !== 'bare' || f.coatAt || f.ph);
  if (!sq || !sr || q.clip || r.clip || q.zone || r.zone || (acts(q) && acts(r))) return;
  const out = (f, sg) => { const a = faceWorld(f, 0, 0, 0), b = faceWorld(f, sg, 0, 0); return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; };
  if (!(vdot3(out(q, sq), out(r, sr)) < 0)) return;
  const [s, big] = q.semi <= r.semi ? [q, r] : [r, q];
  let n = 0;
  for (const y of [-0.9, -0.45, 0, 0.45, 0.9]) for (const h of [-0.9, -0.45, 0, 0.45, 0.9]) {
    const Y = y * s.semi, H = h * (zSquare(s.el) ? zHalf(s.el, s.semi) : s.semi);
    if (!zInside(s, Y, H) || inHole(s, Y, H)) continue;
    const P = faceWorld(s, s.z + sag3(s, Y, H), Y, H);
    const d = offFace(big, ...P);
    if (d === null) continue;
    if (!(d < EPS)) return;
    n++;
  }
  if (n < 3) return;
  const keep = acts(r) ? r : q;
  for (const [f, g] of [[q, r], [r, q]]) {
    const o = own.get(g) || g, c = { face: g, glass: isAir(o.front) ? o.back : o.front, keep: f === keep, air: side(f) };
    if (f.touch) f.touch.push(c); else Object.defineProperty(f, 'touch', { value: [c], enumerable: false, configurable: true });
  }
}
// what face s lies on at (X, Y, Z), one of its touch list; undefined where nothing does
const touchAt = (s, X, Y, Z) => s.touch.find(c => { const d = offFace(c.face, X, Y, Z); return d !== null && d < 2 * EPS; });
// a face's unit normal where it is met at (px, py), hS above its part's centre: towards local +x, in its frame (s.f)
function hitNormal(s, px, py, hS) {
  if (s.tilt) return tipNormal(s, ...toLocal(s.ef, px, py), hS);       // a tipped part: its normal in 3D
  const [, ly] = toLocal(s.f, px, py);
  if (hS && zCurved(s)) return normal3(s, ly, hS);
  const ny = -dsagFn(s, ly), nl = Math.hypot(1, ny);
  return [1 / nl, ny / nl, 0];
}
/* A beam that covers several of a face's lenslets (core/lenslets.js) is not bent by the slope its own ray happens to meet, nor
   focused by the one lenslet there: like a mask finer than the beam (maskBeamFit, whose answer this is, the face taken as
   the delay it gives), it takes the mean of their slopes over its footprint and the trend of them across it. What each
   lenslet does to its own piece is the field's to work out, from the face itself. Null where one lenslet holds the beam:
   it is then a lens like any other. N the face's normal so leant, kap its curve, fit(n) the slopes as the delay of a face
   that adds n mm of path per mm of its height, for the field's grid. */
function tileFit(s, px, py, hS, ldx, ldy, ldz, qr, qi, n, nm, src) {
  const bw = beamAt(qr, qi, n, nm, m2Env(src)), lam = nm * 1e-6;
  if (!bw || !(bw.w > 0)) return null;
  if (!s._td) Object.defineProperty(s, '_td', { value: (u, v, l) => [1, tileSag(s.tile, u, v) / l], enumerable: false });
  const [, ly] = toLocal(s.f, px, py), F = maskBeamFit(s._td, ly, hS, bw.w / (Math.abs(ldx) || 1), bw.w, lam);
  if (!F) return null;
  const gy = F.gu * lam, gz = Math.abs(hS) > 1e-12 || ldz ? F.gv * lam : 0, l = Math.hypot(1, gy, gz);
  return { N: [1 / l, -gy / l, -gz / l], kap: F.cu * lam, fit: q => ({ gu: F.gu * q, gv: F.gv * q, cu: F.cu * q, cv: F.cv * q, su: F.su * Math.abs(q), sv: F.sv * Math.abs(q), ku: F.ku, kv: F.kv }) };
}

// whether two faces lie flush where both are at (px, py, Z): their normals there along one line
function flushAt(q, r, px, py, Z) {
  const n = f => { const v = hitNormal(f, px, py, Z - zOf(f.el)); return [...toWorldDir(f.f, v[0], v[1]), v[2]]; };
  return Math.abs(vdot3(n(q), n(r))) > 1 - 1e-9;
}
// where a line from (X, Y, Z) along d first meets face q, and the glass on the side it comes from (null: not met)
function meetSide(q, X, Y, Z, d, own) {
  const [dx, dy, uz] = d, hS = Z - zOf(q.el);
  let t, n;
  if (q.tilt) {
    const [ex, ey] = toLocal(q.ef, X, Y), [edx, edy] = toLocalDir(q.ef, dx, dy);
    t = intersectTip(q, ex, ey, hS, edx, edy, uz, 1e-9);
    if (t === null) return null;
    n = tipNormal(q, ex + edx * t, ey + edy * t, hS + uz * t);
  } else {
    const [lx, ly] = toLocal(q.f, X, Y), [ldx, ldy] = toLocalDir(q.f, dx, dy);
    const curved = zCurved(q) && (hS || uz);
    t = curved ? intersect3(q, lx, ly, hS, ldx, ldy, uz, 1e-9) : intersectSurf(q, lx, ly, ldx, ldy, 1e-9);
    if (t === null) return null;
    const yy = ly + ldy * t, hz = hS + uz * t;
    if (!curved && hz && !zInside(q, yy, hz)) return null;
    if (curved) n = normal3(q, yy, hz); else { const m = -dsagFn(q, yy), l = Math.hypot(1, m); n = [1 / l, m / l, 0]; }
  }
  const [ldx, ldy] = toLocalDir(q.f, dx, dy), m = own.get(q) || q;
  return { t, m: ldx * n[0] + ldy * n[1] + uz * n[2] > 0 ? m.front : m.back };
}
// the glass of body O at (X, Y, Z), or null where the point is outside it, or on its boundary (within MIX_EDGE: the point
// a hair off a face, MIX_HAIR, is then on another's face that lies on this one)
const MIX_HAIR = 1e-5, MIX_EDGE = 1e-4;
function bodyGlassAt(O, X, Y, Z, own) {
  const f = O.B[0].ef || O.B[0].f, tip = O.B.find(q => q.tilt && q.tip), ct = tip ? Math.cos(tip.tip) : 1, st = tip ? Math.sin(tip.tip) : 0;
  let glass = null;
  for (const d of [[ct * f.c, ct * f.s, st], [-f.s, f.c, 0]]) {
    let M = null, both = true;
    for (const sg of [1, -1]) {
      const D = [sg * d[0], sg * d[1], sg * d[2]];
      let best = Infinity, m = null;
      for (const q of O.B) { const H = meetSide(q, X, Y, Z, D, own); if (H && H.t < best) { best = H.t; m = H.m; } }
      if (best < MIX_EDGE) return null;          // on the body's own face, whichever way that is looked for
      if (isAir(m) || (M && m !== M)) both = false;
      else M = m;
    }
    if (both && M) glass = glass || M;
  }
  return glass;
}
// face s met at (X, Y, Z), its normal n (towards its local +x, in its frame): the face with the glass round it on each side
// (note: for a beam, whose surface is told from where it was made, surfHow)
function mixedFace(s, X, Y, Z, n, note) {
  const { body, near, own } = s.mix, o = own.get(s) || s, [wx, wy] = toWorldDir(s.f, n[0], n[1]), e = MIX_HAIR;
  const side = (sg, m0) => {
    let M = isAir(m0) ? null : m0, size = M ? body.size : Infinity;
    const qx = X + sg * e * wx, qy = Y + sg * e * wy, qz = Z + sg * e * n[2];
    for (const O of near) {
      if (!(O.size < size)) continue;
      const m = bodyGlassAt(O, qx, qy, qz, own);
      if (m) { M = m; size = O.size; }
    }
    return M || m0;
  };
  const c = s.touch && touchAt(s, X, Y, Z), mine = isAir(o.front) ? o.back : o.front;       // (lying on another part's face: one face between the two glasses, contactOf)
  const front = c ? (c.air < 0 && c.keep ? c.glass : mine) : side(-1, o.front), back = c ? (c.air > 0 && c.keep ? c.glass : mine) : side(1, o.back);
  if (front === s.front && back === s.back) return s;
  const w = Object.create(s);
  w.front = front; w.back = back; w.mixOf = s;           // (the face itself, so that the ray leaving it knows it: tMin)
  return note ? surfMade(w, s, 'mix', X, Y, Z, n) : w;
}
// the face of a clear imported body met there (s: the body), standing on the bench as the body does
function meshSurf(s, info, note) {
  const F = meshFace(s.el, info, 2 * Math.hypot(...meshSize(s.el)) + 1);
  F.f = subFrame(s.f, F.lf); F.tilt = true; F.tip = F.ownTip; F.roll = 0; F.ef = s.f;
  return note ? surfMade(F, s, 'mesh', { n: info.n, z0: info.z0 }) : F;
}
/* An opaque imported body in a beam's way, at one of the planes it cuts the beam at (meshCuts): on the upright plane through P,
   square to a beam along d3, the shadow of all of it the light has met between two depths along the beam from there (from:
   where the beam set out, upTo), reaching Ls across; null: none. (N: how fine a grid: finest for the edges light is read past, the last and one short of a part) */
function shadowSurf(s, P, d3, Ls, from, upTo, N, grid) {
  const h0 = P[2] - zOf(s.el), margin = grid ? shadowOn(grid) : meshShadow(s.el, P, d3, Ls, from, upTo, N), hD = Math.hypot(d3[0], d3[1]);
  if (!margin) return null;
  const ir = makeSurf(s.el, 0, 0, 0, 0, [], 1e9, { kind: 'iris', shadowOf: s.el.id, solidOf: s.el.id });
  ir.f = { ox: P[0], oy: P[1], c: d3[0] / hD, s: d3[1] / hD }; ir.maskMargin = h0 ? (u, v) => margin(u, v - h0) : margin; surfGrid.set(ir, margin.grid);
  ir.at = (P[0] - s.el.x) * d3[0] + (P[1] - s.el.y) * d3[1] + (P[2] - zOf(s.el)) * d3[2];      // (which of its planes: cavKey)
  return surfMade(ir, s, 'shadow', P, d3, Ls, from, upTo, N);
}
const solidNear = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-7;
/* A beam and a solid ahead of it: { t: how far off the next plane it is cut at is, ir: the solid's shadow there }, or null.
   The solid's planes are worked out for the beam on its line, and again where a part changes the beam (kept in solids, with what the beam has met of it so far and
   the share it has kept), and one is put in where another part stands among them (lim: how far off the next part met is),
   at the deepest of the solid short of it, so what stands beside the solid, or in it, is lit by what has got that far. */
function solidAhead(s, solids, lines, px, py, zh, d3, lim, wAt, lam) {
  if (Math.hypot(d3[0], d3[1]) < 1e-6) return null;
  // (asked of every solid by every leg of a beam, some hundred thousand times on a bench with a cavity: nothing made for one behind the light)
  const el = s.el, tc = (el.x - px) * d3[0] + (el.y - py) * d3[1] + (zOf(el) - zh) * d3[2], z = el.mesh && el.mesh.size, sc = el.scale || 1;
  const R = (z ? Math.hypot(z[0] * sc, z[1] * sc, z[2] * sc) : Math.hypot(...meshSize(el))) / 2;
  if (tc < -R) return null;
  const P = [px + d3[0] * tc, py + d3[1] * tc, zh + d3[2] * tc], near = solidNear;
  const w = e => wAt(tc + e);
  let S = solids.get(s.el.id);
  if (!S || !near(S.P, P) || !near(S.d3, d3) || tc > S.tc + 1e-6) solids.set(s.el.id, S = { P, d3, from: tc > R ? -1e9 : -tc + 1e-6, done: -1e9, kept: 1, cuts: null, ws: null });      // (further off again: it has come round a ring)
  S.tc = tc;
  // (worked out for the beam as it is now: a lens on the way makes another of it on the same line, which meets more of the solid, or less)
  const ws = [w(-R), w(0), w(R)];
  if (!S.ws || S.ws.some((v, i) => Math.abs(v - ws[i]) > 1e-6 * v)) {
    // (a beam remade within the solid's length meets what is ahead of it: what is behind was met by the beam it was)
    if (S.ws && tc < R) S.from = Math.max(S.from, -tc + 1e-6);
    const wM = Math.max(w(Math.max(-R, S.from)), ws[2]);
    S.ws = ws; S.cuts = null;
    if (Math.hypot(P[0] - s.el.x, P[1] - s.el.y, P[2] - zOf(s.el)) <= R + 4 * wM) {
      // (light that sets out this way again from the same place, each pass of a cavity a little wider or narrower, is cut at
      // the same planes, so that its passes are told to be alike: cavLoops)
      // (asked first whether it is clear of the light, as nearly every mount is, unless some line has been cut by it)
      if (lines.has(s.el.id) || !meshClears(s.el, P, d3, CLEAR_OF * wM)) {
        const k = [s.el.id, lam, ...P, ...d3, S.from, tc].map(v => typeof v === 'number' ? +v.toFixed(6) : v).join(), had = lines.get(k);
        S.cuts = had || meshCuts(s.el, P, d3, 4.5 * wM, w, lam, S.from);
        if (!had && S.cuts) lines.set(k, S.cuts).set(s.el.id, true);
      }
    }
  }
  if (!S.cuts) return null;
  let e, ir = null;
  while (!ir) {
    e = S.cuts.ends.find(q => q > S.done + 1e-6);
    if (e === undefined) return null;
    let upTo = 1e-6, N = 128;
    if (tc + e >= lim - 1e-9) { const to = lim - tc - 1e-6; e = S.cuts.before(to, S.done); if (e === null) return null; upTo = to - e; N = 256; }
    if (e >= S.cuts.last) { upTo = S.cuts.on; N = 256; }
    ir = shadowSurf(s, P.map((v, k) => v + d3[k] * e), d3, 4.5 * w(e), S.from === -1e9 ? -1e9 : S.from - e, upTo, N);
    // (a plane the light goes by clear of the solid is done with: past the next lens it would be asked of another beam)
    if (!ir) S.done = e;
  }
  Object.defineProperties(ir, { solid: { value: S, enumerable: false }, depth: { value: e, enumerable: false } });      // (the trace's own notes: no part of the surface)
  return { t: Math.max(0, tc + e), ir };
}
/* ---------- A part met on its edge ----------
   A beam's reference ray may meet a part on its ground rim, or so nearly along its faces that they take next to nothing of
   the beam. What the part takes is then its outline seen along the beam, and the light outside it goes on, its field cut to
   that outline. The outline is of the solid itself: the points of its faces and rims carried along the beam onto the
   upright plane square to it, and the outer boundary of where they land (the glass between two faces of a lens is one
   solid, the air between two of its elements none; a lamp is its body; a curved mirror its face, whose depth hides light). */
// a part's solids, each as points of its surface in the part's own frame [x, y, z]
function bodySolids(el) {
  const out = [], N = 64;
  if (el.type === 'source') {
    const r = el.lampD / 2, P = [];
    if (el.lampShape === 'cylinder') {
      const t = (el.lampTip ?? 90) * deg, a = [Math.cos(t), 0, Math.sin(t)], b = [-Math.sin(t), 0, Math.cos(t)];
      for (const h of [-el.lampL / 2, el.lampL / 2]) for (let i = 0; i < N; i++) { const q = 2 * Math.PI * i / N, c = r * Math.cos(q), e = r * Math.sin(q); P.push([a[0] * h + b[0] * c, e, a[2] * h + b[2] * c]); }
    } else for (let j = 0; j <= N / 2; j++) for (let i = 0; i < N; i++) { const p = Math.PI * (j / (N / 2) - 0.5), q = 2 * Math.PI * i / N; P.push([r * Math.cos(p) * Math.cos(q), r * Math.cos(p) * Math.sin(q), r * Math.sin(p)]); }
    return [P];
  }
  // a face's points: rings of it out to its rim, or lines across it for one as tall as it is wide
  const face = (s, P) => {
    for (const f of [0, 0.25, 0.5, 0.7, 0.85, 1]) {
      const r = f * s.semi;
      if (zSquare(el) || s.cyl) { const h = zHalf(el, s.semi); for (const y of [-r, r]) for (const z of [-h, h]) P.push([s.z + sagFn(s, y), y, z]); }
      else for (let i = 0; i < (f ? N : 1); i++) { const q = 2 * Math.PI * i / N; P.push([s.z + sagFn(s, r), r * Math.cos(q), r * Math.sin(q)]); }
    }
    return P;
  };
  const ss = endAtCrossing(el, elementSurfaces(el));
  if (el.type !== 'lens') return ss.map(s => face(s, []));
  let P = [];
  ss.forEach((s, i) => { face(s, P); if (i === ss.length - 1 || el.materials[i].glass === 'AIR') { out.push(P); P = []; } });
  return out;
}
// the outlines of a part's solids seen along d3, about its centre: each its corners [across, up], anticlockwise (kept for the trace)
const outlines = new Map();
function bodyOutlines(el, d3) {
  const key = el.id + '|' + d3.join();
  if (outlines.has(key)) return outlines.get(key);
  const f = frame(el), hD = Math.hypot(d3[0], d3[1]), nx = d3[0] / hD, ny = d3[1] / hD, out = [], nm9 = q => Math.round(q * 1e9) / 1e9;
  const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (const pts of bodySolids(el)) {
    // (to a picometre, so that points one above the other are told to be)
    const Q = pts.map(([x, y, z]) => { const [X, Y] = toWorld(f, x, y), ex = X - el.x, ey = Y - el.y; return [nm9(ey * nx - ex * ny), nm9(z - (ex * nx + ey * ny) * d3[2] / hD)]; })
      .filter(q => isFinite(q[0]) && isFinite(q[1])).sort((a, b) => a[0] - b[0] || a[1] - b[1]), H = [];
    // (their outer boundary, by the monotone chain)
    for (const L of [Q, Q.slice().reverse()]) { const n = H.length; for (const q of L) { while (H.length >= n + 2 && turn(H[H.length - 2], H[H.length - 1], q) <= 1e-12) H.pop(); H.push(q); } H.pop(); }
    if (H.length > 2) out.push(H);     // (seen exactly along a flat face it has no width: it hides nothing)
  }
  outlines.set(key, out);
  return out;
}
// the light a part leaves of a beam that goes along d3 past P: a mask on the plane through P square to it; null where it hides none
function bodyShadow(el, P, d3) {
  const hD = Math.hypot(d3[0], d3[1]);
  if (hD < 1e-6) return null;
  const nx = d3[0] / hD, ny = d3[1] / hD, px = P[0] - el.x, py = P[1] - el.y, su = py * nx - px * ny, sv = -(px * nx + py * ny) * d3[2] / hD;
  const hulls = bodyOutlines(el, d3).map(H => H.map(([u, v]) => [u - su, v - sv]));
  if (!hulls.length) return null;
  // each side's distance to a point, out of the outline positive
  const sides = hulls.map(H => H.map((a, i) => { const b = H[(i + 1) % H.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-12, nu = (b[1] - a[1]) / l, nv = (a[0] - b[0]) / l; return [nu, nv, -(nu * a[0] + nv * a[1])]; }));
  const ir = makeSurf(el, 0, 0, 0, 0, [], 1e9, { kind: 'iris', shadowOf: el.id, outline: hulls });
  ir.f = { ox: P[0], oy: P[1], c: nx, s: ny };
  ir.maskMargin = (u, v) => { let m = Infinity; for (let k = 0; k < sides.length; k++) { const E = sides[k]; let o = -Infinity; for (let i = 0; i < E.length && o < m; i++) { const e = E[i], q = e[0] * u + e[1] * v + e[2]; if (q > o) o = q; } if (o < m) m = o; } return m; };      // (a solid further off than the nearest so far is passed over)
  return surfMade(ir, null, 'edge', el.id, P, d3);
}
/* the share of a beam of radius w (wv up it), its centre at (u0, v0), that a part's outlines leave: row by row up the beam, what lies
   between an outline's two sides taken out */
function outlineShare(s, [u0, v0], w, wv = w) {
  const N = 128, L = 2.6 * wv, d = 2 * L / N, k = Math.SQRT2 / w;
  let tot = 0, lit = 0;
  for (let j = 0; j < N; j++) {
    const y = (j + 0.5) * d - L, v = v0 + y, g = Math.exp(-2 * y * y / (wv * wv)), cuts = [];
    for (const H of s.outline) {
      let a = Infinity, b = -Infinity;
      for (let i = 0; i < H.length; i++) {
        const p = H[i], q = H[(i + 1) % H.length];
        if ((p[1] <= v) !== (q[1] <= v)) { const u = p[0] + (q[0] - p[0]) * (v - p[1]) / (q[1] - p[1]) - u0; if (u < a) a = u; if (u > b) b = u; }
      }
      if (b > a) cuts.push([a, b]);
    }
    cuts.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < cuts.length; i++) if (cuts[i][0] <= cuts[i - 1][1]) { cuts[i - 1][1] = Math.max(cuts[i - 1][1], cuts[i][1]); cuts.splice(i--, 1); }
    tot += g; lit += g * (1 - cuts.reduce((m, [a, b]) => m + (erfA(k * b) - erfA(k * a)) / 2, 0));
  }
  return tot > 0 ? clamp(lit / tot, 0, 1) : 1;
}
/* the parts on a bench that can be met so: a lens (its rim ground), a lamp's body, a part whose one face is curved */
function edgeBodies(el, ss) {
  if (el.type === 'source') return el.lamp && el.lampD > 0 && !isLedChip(el) ? { el, semi: 0, r: el.lampShape === 'cylinder' ? Math.hypot(el.lampD, el.lampL) / 2 : el.lampD / 2 } : null;
  if (el.tip || el.roll || !ss.length || !(el.type === 'lens' || (ss.length === 1 && !ss[0].flat && ss[0].c && splittable(ss[0]) && !ss[0].lf && !ss[0].mesh))) return null;
  const semi = Math.max(...ss.map(s => s.semi)), z = Math.max(...ss.map(s => Math.max(Math.abs(s.z), Math.abs(s.z + sagFn(s, s.semi)))).filter(isFinite), 0);
  return { el, semi, r: Math.hypot(semi, z, zSquare(el) || ss.some(s => s.cyl) ? zHalf(el, semi) : 0) };
}
// the thin plate that stands for Dz of a graded glass (the material on the side of face s named), at z in the face's frame:
// the path its grading adds, and a disc's loss (at nm) against the beam's own ray's, aC
function plateSurf(s, side, nm, z, Dz, aC) {
  const G = s[side].grad, aR2 = grLoss(s, nm);
  return surfMade(Object.assign(Object.create(s), { kind: 'mask', z, flat: true, c: 0, ph: null, coatAt: null,
    maskFn: (u, v, lam) => [aR2 ? Math.exp(-0.5 * Dz * (aR2(u * u + v * v) - aC)) : 1, Dz * grDelta(G, u * u + v * v) / (lam || nm * 1e-6)] }), s, 'plate', side, nm, z, Dz, aC);
}
/* A trace of some of the light only, or one that notes the way of all of it (engines/drive-reach.js). only: the sources
   traced, by id, '' standing for the light out of the fibre tips. log: each source's legs, by the same names (a beam's
   with its radius at each end). What is not light, a probe, has none */
export const traceWay = { only: null, log: null };
/* the circles a part's surfaces lie inside as it stands now, with the bench it is on */
export const partCircles = el => surfsPlaced(el, frame(el)).map(s => { const [x, y, r] = surfCircle(s, false); return { bn: el.bench, x, y, r }; });
/* The circle on the bench a surface lies inside, however it is tipped and whatever its height (engines/reach.js): [x, y,
   radius]. For a beam's reference ray (beam) the face carried on past its rim, as such a ray meets it (extendedSurf). An
   opaque body is met by a beam by the beam's whole width (solidAhead), not by its ray: anywhere. */
function surfCircle(s, beam) {
  if (s.mesh) return beam && s.kind === 'absorb' ? [0, 0, Infinity] : [s.el.x, s.el.y, Math.hypot(...meshSize(s.el)) / 2];
  const e = beam && !s.facet && splittable(s) ? extendedSurf(s) : s;
  let x = Math.max(Math.abs(e.xmin), Math.abs(e.xmax));
  if (e.cylS) { const [lo, hi] = cylSpan(e); x = Math.max(x, Math.abs(s.z + lo), Math.abs(s.z + hi)); }
  if (!s.tilt) return [s.f.ox, s.f.oy, Math.hypot(x, e.semi)];
  // tipped: its height comes into the plane with it (a corner cube's face reaches back to the cube's corner)
  if (s.clip && !(s.retro > 0)) return [0, 0, Infinity];
  const up = Math.max(e.semi, zHalf(s.el, e.semi), s.zr || 0, s.retro || 0);
  return [s.f.ox, s.f.oy, Math.hypot(x, e.semi, up) + Math.hypot(s.f.ox - s.ef.ox, s.f.oy - s.ef.oy)];
}
const segCircle = ({ f, sg }) => { const [x, y] = toWorld(f, (sg[0] + sg[2]) / 2, (sg[1] + sg[3]) / 2); return [x, y, Math.hypot(sg[2] - sg[0], sg[3] - sg[1]) / 2]; };
/* a part's surfaces where it stands (f its frame). Tipped out of the plane, each is met in its tipped frame (see
   intersectTip); a face with a tilt of its own, a corner cube's, has the part's tip and roll in it already (core/stl.js) */
function surfsPlaced(el, f) {
  const ss = endAtCrossing(el, elementSurfaces(el));
  for (const s of ss) { s.f = s.lf ? subFrame(f, s.lf) : f; if (s.ownTip !== undefined) { s.tilt = true; s.tip = s.ownTip; s.roll = 0; s.ef = f; } else if ((el.tip || el.roll) && !s.mesh) { s.tilt = true; s.tip = (el.tip || 0) * deg; s.roll = (el.roll || 0) * deg; s.ef = f; } }
  return ss;
}
/* every surface light can meet on each bench as its parts now stand, their rims and housings, and where each link plane leads */
function benchSurfs() {
  // each bench's surfaces on their own: a ray meets only those of the bench it is on
  const surfsBy = new Map(), segsBy = new Map(), bodiesBy = new Map(), facetsBy = new Map();
  for (const b of project.benches) { surfsBy.set(b.id, []); segsBy.set(b.id, []); bodiesBy.set(b.id, []); facetsBy.set(b.id, []); }
  // link planes and their partners: the first two sharing a pair name
  const linkTo = new Map(), linkSurf = new Map();
  // (with the bench's parts, the walls and lids of its covered boxes: core/boxes.js)
  // (and each amplified photodetector's housing, and each camera's and wavefront sensor's: core/det-housing.js; each Faraday rotator's and isolator's, a solid: core/rotator-housing.js; each laser's that has one: core/laser-housing.js)
  for (const el of withDiodes(coversOff ? project.elements : project.elements.concat(bxWallParts(project))).concat(detHousingParts(project), cameraHousingParts(project), rotatorHousingParts(project), laserHousingParts(project), beamBlockParts(project), pellicleRingParts(project))) {
    const surfs = surfsBy.get(el.bench), segs = segsBy.get(el.bench);
    if (!surfs) continue;
    const f = frame(el);
    const ss = surfsPlaced(el, f);
    surfs.push(...ss);
    if (el.type === 'link') linkSurf.set(el.id, ss[0]);
    if (el.type === 'lens' && !el.tip && !el.roll) for (const sg of lensEdges(el, ss)) segs.push({ f, sg, el: el.id });
    // a Lamp with a size: its body takes the light that comes back to it (a reflector's, another lamp's)
    if (el.type === 'source' && el.lamp && el.lampD > 0 && !isLedChip(el)) { const B = lampBody(el); B.forEach((p, i) => { const q = B[(i + 1) % B.length]; segs.push({ f, sg: [p[0], p[1], q[0], q[1]], el: el.id, lamp: true }); }); }
    const plates = facetBody(el, ss, zOf(el));
    if (plates) facetsBy.get(el.bench).push(plates);
    const body = edgeBodies(el, ss);
    if (body) bodiesBy.get(el.bench).push(body);
    // The whole plane of a stop, seen only by the beam-parameter ray. That ray is a
    // reference, not light: it passes the blades, and the stop becomes a mask on the field,
    // so a slit or knife edge anywhere across the beam still leaves a field behind it.
    if (el.type === 'stop') {
      const ir = makeSurf(el, 0, 0, 0, 0, [], el.wall ? el.wall.len / 2 : el.outer / 2, { kind: 'iris' });
      ir.f = f; ir.maskMargin = el.wall ? bxWallMargin(el) : stopMargin(el); if (el.tip || el.roll) { ir.tilt = true; ir.tip = (el.tip || 0) * deg; ir.roll = (el.roll || 0) * deg; ir.ef = f; } surfs.push(ir);
    }
  }
  for (const L of surfsBy.values()) nestGlass(L);
  for (const L of linkPairs().values()) if (L.length >= 2) {
    linkTo.set(L[0].id, { el: L[1], s: linkSurf.get(L[1].id) });
    linkTo.set(L[1].id, { el: L[0], s: linkSurf.get(L[0].id) });
  }
  // what of a bench a ray can meet: its surfaces' circles, those as a beam meets them, and the rims' (each made when first asked for)
  const near = new Map(), nearOf = (bn, k) => {
    const id = k + bn;
    if (!near.has(id)) near.set(id, reachIndex(k === 'e' ? (segsBy.get(bn) || []).map(segCircle) : (surfsBy.get(bn) || []).map(s => surfCircle(s, k === 'b'))));
    return near.get(id);
  };
  return { surfsBy, segsBy, bodiesBy, facetsBy, linkTo, nearOf };
}
/* (the driven parts stand where their drives put them for the length of the trace, and at rest again after) */
function traceSceneOnce() { const rest = ELEC.driveOn(); try { return traceSceneAsPosed(); } finally { rest(); } }
function traceSceneAsPosed() {
  ensureBenches(project);
  rfNotes.clear(); outlines.clear();
  const way = traceWay.log, some = traceWay.only;
  if (way) way.clear();
  const NONE = [], { surfsBy, segsBy, bodiesBy, facetsBy, linkTo, nearOf } = benchSurfs();

  statsCache.clear();
  diffCache.clear();
  binCache.clear();
  const rays = [], screens = {}, beams = [], probes = [], pulses = {};
  surfsOfTrace.set(beams, surfsBy);
  // the first source on each tab: the system it sees is measured with thin rays of its own
  const probeSrcs = new Map(), probeAt = new Map();                 // (probeAt: the last thing each probe met, for the one that never came out)
  const probeScr = new Map();                                      // each probe as it was at each screen that ends the light: { el, p }, in the order met
  for (const e of project.elements) if (e.type === 'source' && !probeSrcs.has(e.bench)) probeSrcs.set(e.bench, e);
  let probeLast = null, probeOn = null;                             // (probeOn: the screen or detector face it met last)
  // a probe takes one arm of a splitter: which, for the figures it gives to say (the last part it met, probeLast, is that one)
  const tookArm = (e, refl) => { probeLast = { ...probeLast, arms: [...(probeLast.arms || []), { el: e.id, refl }] }; };
  const maxB = project.maxBounces;
  const minW = project.minPower / 100;
  // Light shifted in frequency (a modulator's sideband, an AOM's order) beats with the rest of
  // its laser's light by its amplitude, not its power: a sideband of power p dropped leaves a
  // beat of about 2 sqrt(p) uncancelled. It is held to the floor by amplitude, so nothing it
  // would have beaten is left above the floor either.
  // It is a share of the light's own launch: an unpolarised source's two are half its power each, a lamp's rays share out
  // what its housing lets by (floorBy, set as each source is launched).
  let floorBy = 1;
  // The sidebands a quick drive writes are one light with what they were written on: its fourth harmonic is a sideband of a
  // ten-millionth of the power beating with all the rest. So each goes as far as that light goes (wroteAt: offset -> its share
  // of it, the least of any written there), and one is let go as it is written only where its beat is nothing.
  const wroteAt = new Map(), WROTE_LEAST = 1e-12;
  footsMet = new WeakMap();
  const shareOf = f => (f && wroteAt.size && wroteAt.get(f)) || 1;
  const wroteAs = (f, share) => { if (f && share >= WROTE_LEAST) wroteAt.set(f, Math.min(share, wroteAt.has(f) ? wroteAt.get(f) : 1)); };
  const floorOf = f => (f ? Math.min(minW * minW, minW * shareOf(f)) : minW) * floorBy;
  const ghosts = project.ghosts;
  const anyZ = anyHeights();
  unsplit = 0;
  let limited = 0, dropped = 0, emitted = 0, absorbed = 0, budget = TRACE_BUDGET, truncated = false;
  // What happened to the light on each tab, for the Bench panel, by where it happened: rays sent out, light stopped at the
  // limit of its interactions, fallen below the power floor, or reflected too weakly to be followed while weak reflections
  // are not (weak: above the floor), and what the glass took (mW). Rays are counted in Rays, and the beams (each by its
  // reference ray) and the rays of what has no beam in the other models; what only measures is not light
  // (ends: a part's id, or its box's, to the light it takes, mW: a stop's blade, a screen, a polariser's other half; gone: what leaves the bench)
  const tally = {}, tallyOf = b => tally[b] || (tally[b] = { emitted: 0, limited: 0, dropped: 0, weak: 0, absorbedMw: 0, ends: {}, past: {}, gone: 0 }), raysOnly = lightMode() === 'rays';
  const isLight = (chief, aside) => !aside && (!chief || !raysOnly);          // (aside: a pulse's sample, a ray fan's own reference ray)
  const countDrop = (b, chief, aside, weak) => { dropped++; if (isLight(chief, aside)) tallyOf(b)[weak ? 'weak' : 'dropped']++; };
  const raySc = {}, srcMw = {};      // srcMw: each source's launch, mW (its strongest line), the scale light is drawn by power against
  const srcPw = {};           // each source's power as traced, mW: as its drive had it (sourceMw)
  const rayN = {};            // source id -> how many rays it was traced with (an unpolarised source's two halves are one ray)
  const emittedBy = {};       // source id -> its rays' launch power, a split source's by its share of its laser
  // stop's or opaque object's id -> the light it stopped, in mW (a ray's own power, or the share of a Gaussian beam's its opening leaves out),
  // and the sources whose light reached it, stopped or not
  const blockedMw = {}, blockedSrc = {};
  const reachedStop = (id, from) => { (blockedSrc[id] || (blockedSrc[id] = new Set())).add(from); };
  const stopTook = (id, from, mw) => { blockedMw[id] = (blockedMw[id] || 0) + (mw || 0); reachedStop(id, from); };
  const blocked = {}, caught = {}, touched = {};          // touched: each part's id to the set of wavelengths (nm) whose light reached it; caught: a lens's or mirror's, where less than SPLIT_MIN of a beam lands on it and it is still sent on whole, that share
  for (const el of withDiodes(project.elements)) if (el.type === 'screen' || el.type === 'fibre' || el.type === 'detector' || el.type === 'spectrometer' || el.type === 'ccd' || el.type === 'mirror') { screens[el.id] = []; pulses[el.id] = []; }
  const cellHits = [], nlcHits = [], scHits = {};
  // splits at element edges, at most this many a trace (each part keeps 1% of its beam or more,
  // which bounds them too; a pile of elements on one spot would otherwise split every branch again)
  let splitsLeft = 200;
  const solidLines = new Map();                  // the planes opaque objects cut each line of light at (solidAhead)
  setCellPlanMemo(new Map());

  for (const src of project.elements) if (src.type === 'source') { syncSplit(src); srcPw[src.id] = src.power; }
  const runSources = list => {
  for (const src of list) {
    if (src.type !== 'source' || some && !src.virtual && !some.has(src.id)) continue;
    // a copy split from a laser launches as part of the laser's launch, with its own share
    // of power and its phase against it
    const root = splitRoot(src), launch = root.id;
    const sAmp = root === src || src.virtual ? 1 : Math.sqrt(Math.max(0, src.power) / Math.max(1e-12, root.power)), sPh = splitOffset(src).ph;
    const cA = sAmp * Math.cos(sPh), sA = sAmp * Math.sin(sPh);
    const lmw = lineMw(src), dark = !src.virtual && !(lmw > 0 && src.power > 0), PG = dark ? null : pulseGrid(src);       // (dark: at 0 mW, no light in any model)
    // (a fibre tip's light is what the fibre carries to it, src.power, not its laser's whole launch: a tip fed 2% of
    // the laser is drawn as 2% of it)
    srcMw[src.id] = Math.max(srcMw[src.id] || 0, src.virtual && !src.vRays && src.vLp !== undefined && src.power >= 0 ? Math.min(lmw, src.power) : lmw);
    const waves = launchLines(src).map(({ nm, p }, wi) => [wi, nm, -1, p]);
    if (PG) for (const q of PG.samples) waves.push(['P' + q.j, q.nm, q.j]);
    for (const [wi, nm, pj, pw] of waves) {
    const colour = src.colourAuto ? wavelengthColour(nm) : src.colour;
    const idx = new Map();
    const nOf = (m, tag, th) => {
      if (m.bire) return birefIndex(m, tag, nm, th);      // a crystal: each polarisation its own index
      const k = m.glass + '|' + m.n + '|' + m.nd + '|' + m.vd + '|' + m.dn; if (!idx.has(k)) idx.set(k, refIndex(m, nm) + (m.dn || 0)); return idx.get(k);
    };
    // the group index, n - lambda dn/dlambda: what sets how far apart two paths can be and still interfere
    const gIdx = new Map();
    const ngOf = (m, tag, th) => {
      const k = (m.bire ? 'b' + tag + (th === undefined ? '' : th) : '') + m.glass + '|' + m.n + '|' + m.nd + '|' + m.vd;
      if (gIdx.has(k)) return gIdx.get(k);
      const at = l => m.bire ? birefIndex(m, tag, l, th) : refIndex(m, l), d = 0.05;
      const v = at(nm) - nm * (at(nm + d) - at(nm - d)) / (2 * d);
      gIdx.set(k, v); return v;
    };
    const stack = [];
    // a fibre tip's source carries its amplitudes as they are, and its launch's own name
    const states = src.virtual ? [{ vs: src.vJ }] : sourcePol(src);
    // a source rolled about its beam turns its polarisation with it (s up, p = d × s; right-handed about d)
    const rc = Math.cos((src.roll || 0) * deg), rs = Math.sin((src.roll || 0) * deg);
    const amp = st => st.vs || (src.roll ? [(st.as * rc - st.ap * rs) * cA, (st.as * rc - st.ap * rs) * sA, (st.as * rs + st.ap * rc) * cA, (st.as * rs + st.ap * rc) * sA]
      : [st.as * cA, st.as * sA, st.ap * cA, st.ap * sA]);
    floorBy = src.vRays ? 1 : src.virtual ? (src.vRoot ? 1 / sourcePol(src.vRoot).length : 1) : sAmp * sAmp / states.length;
    const famOf = (idx, q) => src.virtual ? (q ? src.vKey : src.vKey.replace(':q', ':')) : launch + ':' + wi + ':' + (q ? 'q' : '') + idx;
    // a source tipped out of the plane: the direction its light leaves in, as a 3D unit vector
    const e0 = (src.tip || 0) * deg, ce0 = Math.cos(e0), tipped = src.tip ? { zh: zOf(src), uz: Math.sin(e0) } : null;
    if (pj >= 0) {
      // a pulse's spectral sample: one reference ray down the axis per polarisation state,
      // not light (it carries no power) and no beam; screens keep where and how it arrives
      const a = src.angle * deg;
      states.forEach((st, si0) => stack.push({ px: src.x, py: src.y, dx: Math.cos(a) * ce0, dy: Math.sin(a) * ce0,
        sr: amp(st)[0], si: amp(st)[1], pr: amp(st)[2], pi: amp(st)[3], bounce: 0, last: null, opl: 0, nCur: 1, aCur: 0,
        id: src.id + '::pulse' + pj + ':' + si0, fam: 'pulse', k: 0, path: '', chief: true, qr: 0, qi: 1, bn: src.bench, fo: src.vFo || 0, ...tipped }));
    } else if (src.vRays) {
      // a particle's scattered light (engines/scatter-light.js): each ray as it is given, its direction in 3D and its own
      // amplitudes; drawn by the power the whole cone carries. (vProbe: rays traced one step, to see what each meets.)
      const z0 = zOf(src);
      if (!src.vProbe && !src.vMap && !src.vPol) { raySc[src.id] = lmw; srcMw[src.id] = src.power; }
      const famS = famAt(famOf(0, false), src.vFo || 0);
      for (let i = src.vRays.length - 1; i >= 0; i--) {
        const r = src.vRays[i];
        stack.push({ px: src.x, py: src.y, dx: r.d[0], dy: r.d[1], zh: z0, uz: r.d[2], sr: r.J[0], si: r.J[1], pr: r.J[2], pi: r.J[3],
          bounce: 0, last: null, opl: 0, nCur: 1, aCur: 0, id: src.id + ':' + wi + ':' + i, fam: famS, k: i, path: '', bn: src.bench, fo: src.vFo || 0 });
      }
    } else {
    // the fan is optional: the Gaussian beam and the diffracted field follow their own reference rays
    const n = raysOn(src) && !dark ? src.rays : 0;
    // across the beam as the source's pattern lays them out: a line in the bench plane, or
    // spread up and down it too (each then starting off the beam height, with its slope)
    const pat = rayPattern(src, n);
    // a Lamp (but a flat point): its rays as lampRaysOf lays them, each from its face, each carrying an equal share
    const LR = n && lampEmits(src) ? lampRaysOf(src) : null, nRays = LR ? LR.length : pat.length;
    emitted += nRays;
    tallyOf(src.bench).emitted += nRays;
    emittedBy[src.id] = (emittedBy[src.id] || 0) + nRays * sAmp * sAmp; rayN[src.id] = (rayN[src.id] || 0) + nRays;
    raySc[src.id] = lmw / Math.max(1, nRays);     // mW a ray of w 1 carries, so rays can be drawn by power across sources
    // (a housed lamp's rays carry only the share of its light the opening lets out: an amplitude)
    const gL = (LR && LR.share !== undefined ? Math.sqrt(LR.share) : 1) * (LR ? Math.sqrt(pw) : 1);
    if (LR) LR.forEach(([wx, wy, wz, az, ev], i) => {
      const ce = Math.cos(ev), z0 = zOf(src);
      for (const st of states) {
        stack.push(Object.assign({ px: wx, py: wy, dx: Math.cos(az) * ce, dy: Math.sin(az) * ce,
          sr: amp(st)[0] * gL, si: amp(st)[1] * gL, pr: amp(st)[2] * gL, pi: amp(st)[3] * gL,
          bounce: 0, last: null, opl: 0, nCur: 1, aCur: 0, id: src.id + ':' + wi + ':' + i,
          fam: famAt(famOf(states.indexOf(st), false), src.vFo || 0), k: i, path: '', bn: src.bench, fo: src.vFo || 0 }, ev || Math.abs(wz - z0) > 1e-12 ? { zh: wz, uz: Math.sin(ev) } : null));
      }
    });
    const RW = src.round && (src.pattern || 'line') === 'line' && n > 1 ? roundWeights(n) : null;
    // a lamp all round (360°): n rays 360/n apart, the first and last not on one another
    const ANG = src.angularSize > 0 ? src.angularRays || 5 : 1, angAmp = 1 / Math.sqrt(ANG);
    if (n) floorBy *= LR ? gL * gL : angAmp * angAmp * (src.lamp && src.lampFlat && src.lampCone > 0 ? src.lampCone / 360 : 1);
    const dvAll = Math.abs(src.divergence) >= 360 && n > 1 && (src.pattern || 'line') === 'line' ? src.divergence * (n - 1) / n : src.divergence;
    for (const [t0, u0, i] of LR ? [] : pat) {
      // (a round beam's ring, as an amplitude; a housed circular lamp's fan, the share of its light its opening lets out)
      const g = (RW ? Math.sqrt(RW[i]) : 1) * (src.lamp && src.lampFlat && src.lampCone > 0 ? Math.sqrt(src.lampCone / 360) : 1);
      // and its pattern across the beam with it
      const t = src.roll ? t0 * rc - u0 * rs : t0, u = src.roll ? t0 * rs + u0 * rc : u0;
      // the beam's own frame: d0 along it (tipped by the source's tip), h across it in the bench plane, v = d0 × h up
      // across it; the pattern is laid out in the plane of h and v, and a ray's divergence turns it about the beam's
      // own axis, so a tipped fan is the level fan turned
      const ca = Math.cos(src.angle * deg), sa = Math.sin(src.angle * deg), se0 = Math.sin(e0);
      const d0 = [ca * ce0, sa * ce0, se0], hh = [-sa, ca, 0], vv = [-ca * se0, -sa * se0, ce0];
      const W = src.width, px0 = src.x + (t * hh[0] + u * vv[0]) * W, py0 = src.y + (t * hh[1] + u * vv[1]) * W;
      const z0 = zOf(src) + u * vv[2] * W, eu = u * src.divergence * deg, ceu = Math.cos(eu), seu = Math.sin(eu);
      // a source with an angular size (the sun's half a degree): from each point of the beam, ANG rays across that
      // angle, sharing its power; the light from any one direction is still a parallel beam
      for (let j = 0; j < ANG; j++) {
        const at = (t * dvAll + (ANG > 1 ? (j / (ANG - 1) - 0.5) * src.angularSize : 0)) * deg, gj = g * angAmp;
        const l0 = Math.cos(at) * ceu, l1 = Math.sin(at) * ceu;
        const dx = l0 * d0[0] + l1 * hh[0] + seu * vv[0], dy = l0 * d0[1] + l1 * hh[1] + seu * vv[1], dz = l0 * d0[2] + seu * vv[2];
        const off = u || src.tip ? { zh: z0, uz: dz } : null;
        for (const st of states) {
          stack.push(Object.assign({ px: px0, py: py0, dx, dy,
            sr: amp(st)[0] * gj, si: amp(st)[1] * gj, pr: amp(st)[2] * gj, pi: amp(st)[3] * gj,
            bounce: 0, last: null, opl: 0, nCur: 1, aCur: 0, id: src.id + ':' + wi + ':' + i + (j ? '~' + j : ''),
            fam: famAt(famOf(states.indexOf(st), false), src.vFo || 0), k: i, path: '', bn: src.bench, fo: src.vFo || 0 }, off));
        }
      }
    }
    if (src === probeSrcs.get(src.bench)) {
      // three thin rays parallel to the axis: the middle one defines the outgoing axis,
      // the outer two give the focal length and the working aperture
      const a0 = src.angle * deg, ca0 = Math.cos(a0), sa0 = Math.sin(a0);
      const hh = Math.max(1e-3, (src.width || 1) / 200);
      for (const hgt of [0, hh, -hh]) {
        stack.push({ px: src.x - sa0 * hgt, py: src.y + ca0 * hgt,
          dx: ca0, dy: sa0, sr: 1, si: 0, pr: 0, pi: 0,
          bounce: 0, last: null, opl: 0, nCur: 1, aCur: 0,
          id: src.id + ':probe' + hgt, fam: 'probe', k: 0, path: '',
          probe: true, chief: true, probeH: hgt, qr: 0, qi: 1e9, bn: src.bench });
      }
      // and, of light that sets out as a fan, two thin rays of the fan itself (k 1; its height the share t of the fan it is
      // at, the edges at 1/2): how wide a cone it comes to its focus in
      if (src.divergence && !beamOn(src)) for (const t of [5e-3, -5e-3]) {
        const at = a0 + t * src.divergence * deg, y0 = t * (src.width || 0);
        stack.push({ px: src.x - sa0 * y0, py: src.y + ca0 * y0, dx: Math.cos(at), dy: Math.sin(at), sr: 1, si: 0, pr: 0, pi: 0,
          bounce: 0, last: null, opl: 0, nCur: 1, aCur: 0, id: src.id + ':probef' + t, fam: 'probe', k: 1, path: '',
          probe: true, chief: true, probeH: t, qr: 0, qi: 1e9, bn: src.bench });
      }
    }
    // One extra ray down the axis per polarisation state carries the beam parameter q; it is
    // not drawn. Its branches form the beam tree whose fields add coherently within a state.
    // A ray fan is a uniform pupil: its hidden axis ray carries the pilot the same way.
    const gB = beamOn(src), fanQ = gB || dark ? null : fanPilot(src, nm);
    // a beam of M^2 above 1 is traced as its embedded Gaussian, 1/M the width of the real one
    const q0 = gB ? [-src.z0, Math.PI * src.w0 * src.w0 / (m2Of(src) * nm * 1e-6)] : fanQ;
    if (q0 && !dark) states.forEach((st, si0) => {
      const a = src.angle * deg, fam = famAt(famOf(si0, true), src.vFo || 0);
      stack.push({ px: src.x, py: src.y, dx: Math.cos(a) * ce0, dy: Math.sin(a) * ce0,
        sr: amp(st)[0], si: amp(st)[1], pr: amp(st)[2], pi: amp(st)[3], bounce: 0, last: null, opl: 0, nCur: 1,
        id: src.id + ':' + wi + ':q' + si0, fam, k: 0, path: '', chief: true, aCur: 0, qr: q0[0], qi: q0[1],
        bid: -1, evt: null, fan: !gB, pol: si0, bn: src.bench, fo: src.vFo || 0, ...tipped });
    });
    }
    // a quick drive on the laser's power or frequency: its sidebands leave with it, each light at its own offset
    // (conjugated: the tracer's amplitudes go as e^{-i w t}, their phase growing with the way)
    const wrote = src.virtual ? null : laserComb(root);
    if (wrote) for (const [f, c] of wrote) wroteAs(f, c[0] * c[0] + c[1] * c[1]);
    if (wrote) for (const L of stack.splice(0)) {
      if (L.probe || L.fam === 'pulse') { stack.push(L); continue; }
      wrote.forEach(([f, c], i) => stack.push(Object.assign({}, L, { sr: L.sr * c[0] + L.si * c[1], si: L.si * c[0] - L.sr * c[1], pr: L.pr * c[0] + L.pi * c[1], pi: L.pi * c[0] - L.pr * c[1], fo: f, fam: famAt(L.fam, f), path: 'm' + i + '.' })));
    }
    while (stack.length) {
      if (budget <= 0) { truncated = true; break; }
      let { px, py, dx, dy, sr, si, pr, pi, bounce, last, opl, nCur, aCur, id, chief, qr, qi, fam, k, path, probe, probeH, bid, evt, fan, pol, par, tag, wk, wn, bn, fo, gpl, gCur, skipEl, forceEl, qShare, cutQ, hole, shade, zh, uz, gr, zoneS, facet, splitBy, met0 } = stack.pop();
      hole = hole || 0;                 // a branch that went round an element: the radius of the hole it has in its middle
      // what light ends on a part (null: off the bench), told of light alone and not of a reference ray or a sample beside it: dw
      // of the power this one carries as it stands
      const ended = (e, dw, q = qShare ?? 1) => {
        if (probe || !(dw > 0) || !isLight(chief, pls || fan)) return;
        const T = tallyOf(bn), mw = dw * (chief ? q * Math.max(0, lmw) : raySc[src.id] || 0), id = e && (e.housing || e.box || e.id);
        if (id) T.ends[id] = (T.ends[id] || 0) + mw; else T.gone += mw;
      };
      shade = shade || null;            // and the parts of its cross-section the cuts it was made by left dark (see beamCut)
      splitBy = splitBy || NO_SPLITS;     // the modulators and gratings that have split it, one a pass (see passesOf)
      gr = gr || null;                  // inside a graded glass: its part, terms and own index (see grIn)
      // how many times as tall as it is wide the beam is, t on from here (1: round): by its q up it, from the parts it has met
      // (qUpEnd); and that q, from t before here to here, for the shadows it carries
      let upFor = null, upEv = null, upQ = null, upTurned = null;
      const upHere = () => {
        if (upFor !== bid || upEv !== evt || !upQ) {
          upFor = bid; upEv = evt;
          const b = beams[bid], q = b && qUpEnd(beams, b), m = q && (evt ? eventMat(evt, nm * 1e-6) : null);
          upQ = !b ? [qr / nCur, qi / nCur] : !q || evt && !m ? NO_FIGS : m ? qThrough(m.y, [q[0] / b.n, q[1] / b.n]) : [q[0] / b.n, q[1] / b.n];
          upTurned = b ? (qTurnedEnd(beams, b), qTurnedPast(beams, b, evt, nm * 1e-6)) : null;
          upQ = [upQ[0], upQ[1]]; upQ.at = qr;
        }
        return upQ;
      };
      const tall = t => {
        const q = isQ && !gr && !fan ? upHere() : NO_FIGS;
        if (!(q[1] > 0)) return 1;
        if (upTurned) { const k = tallOfQ(QFree(upTurned, (qr - q.at + t) / nCur)); return Math.abs(k - 1) < 1e-6 || !(k > 0) ? 1 : k; }
        const z = (qr - q.at + t) / nCur, w2 = ((qr + t) ** 2 + qi * qi) / (nCur * nCur) * (nCur / qi), v2 = ((q[0] + z) ** 2 + q[1] * q[1]) / q[1], k = Math.sqrt(v2 / w2);
        return Math.abs(k - 1) < 1e-6 || !(k > 0) ? 1 : k;
      };
      const tallQ = L => { const q = isQ && !gr && !fan ? upHere() : NO_FIGS, z = q[1] > 0 ? q[0] + (qr - q.at) / nCur : 0; return q[1] > 0 && !upTurned ? [z - L / nCur, z, q[1]] : null; };
      let nlcPend = null;               // out of the plane: a doubling crystal's reference ray, until it leaves the crystal (see nlcSources)
      facet = facet || null;            // a face of a part of several the branch is to meet next, wherever its own axis crosses it: { s, cut }
      let cutNow = 1;                   // a beam: the share of it the part just met took in by its rim, told on that part's event (ev.cut)
      qShare = qShare ?? 1;             // a split beam's share of what reached the split, for what its reference ray stands for
      cutQ = cutQ ?? 1;                 // what stops and masks on its way let through of it: a beam behind a slit is judged worth following against the light the slit passed
      fo = fo || 0;                     // its frequency offset from its laser, Hz
      if (probe && !bounce) probeLast = probeOn = null;        // a probe setting out: what the one before it met is not its own
      wk = wk || 0;                     // inside a walk-off crystal: how far the energy leaves the wave normal
      const rayK = k;                   // the ray's number (k is reused for other things further in)
      const vK = src.vRays ? +id.slice(id.lastIndexOf(':') + 1) : 0;       // a scattered ray's number in its source's list, which every branch of it keeps (its id)
      par = par || 0;                   // how many reflections so far, mod 2: the sense of p
      const pls = chief && id.indexOf('::pulse') > 0;     // a pulse's spectral sample
      const isQ = chief && !probe && !pls;      // the beam-parameter ray: its segments form the beam tree
      aCur = aCur || 0;
      gpl = gpl || 0; gCur = gCur || 1;          // the group path, and the medium's group index
      let ws = sr * sr + si * si, wp = pr * pr + pi * pi;
      let w = ws + wp;
      const pts = [px, py];
      // heights (see zOf): where the ray is out of the plane, and its slope there
      if (zh === undefined) { zh = zOf(src); uz = 0; }
      if (anyZ && !(src.vRays && !src.vRays[vK].draw)) {       // (a scattered ray that is never drawn, a probe or a ray that only measures, keeps no heights)
        const hid = (k2, v) => Object.defineProperty(pts, k2, { value: v, writable: true, enumerable: false });
        hid('zs', [zh]); hid('zNext', undefined);
        hid('push', function (x, y) { this.zs[this.length >> 1] = this.zNext !== undefined ? this.zNext : zh; this.zNext = undefined; return Array.prototype.push.call(this, x, y); });
      }
      // (a branch carries on in the medium the ray is in: a graded glass, unless it says otherwise)
      const push = o => { if (anyZ && o.zh === undefined) { o.zh = zh; o.uz = uz; } if (o.gr === undefined) o.gr = gr; if (o.splitBy === undefined) o.splitBy = splitBy; stack.push(o); };
      // a beam segment of length L along the ray, as the beam's models take it: its direction in the
      // plane (a unit vector), its length there and its slope out of it; and, when it rises, its 3D
      // direction and length too (a leg straight up has none in the plane)
      const segDir = L => {
        if (!uz) return { dx, dy, len: L, uz: 0 };
        const l = Math.hypot(dx, dy), up = l < 1e-9;
        return { dx: up ? 1 : dx / l, dy: up ? 0 : dy / l, len: L * l, uz: up ? 0 : uz / l, len3: L, d3: [dx, dy, uz] };
      };
      // The beam in a graded glass, split-step: every slab of the way a segment of plain glass (its index on the
      // axis) ends, and a thin plate with the path the grading adds over it (Δ (n(r) - n₀)) bends the field and
      // the pilot; the field engine carries the beam through these as through any phase plate. Called every
      // slab along the way, at the middle of each slab (so the plate stands for the half slab behind it and the half
      // ahead, second order in the slab), and once more at the face the ray leaves by, for what is left of the way
      const grPlate = Dz => {
        const A0 = gr.at, cx = px - A0.x, cy = py - A0.y, cz = anyZ ? zh - A0.z : 0, l2 = Math.hypot(cx, cy), l3 = Math.hypot(cx, cy, cz) || 1e-12;
        const sd = cz ? { dx: cx / (l2 || 1), dy: cy / (l2 || 1), len: l2, uz: cz / (l2 || 1), len3: l3, d3: [cx, cy, cz] } : { dx: cx / l3, dy: cy / l3, len: l3, uz: 0 };
        beams.push(Object.assign({ x0: A0.x, y0: A0.y, qr: A0.qr, qi: A0.qi, n: gr.nb, nm, colour, src: src.id, lmw, parent: bid, ev: evt, w: w * qShare, fan: !!fan, endEl: gr.s.el.id,
          J: [sr, si, pr, pi], coh: fam, pol: pol || 0, par, opl: A0.opl, gpl, ng: gCur, bench: bn, fo, z0: A0.z, ...(hole > 0 ? { hole } : {}) }, sd));
        bid = beams.length - 1;
        const C = 2 * gr.G[0] * Dz / gr.nb;
        // a disc's loss across the plate against the beam's own ray's, which the ray itself carries
        const aC = gr.aR2 ? gr.aAt([px, py, anyZ ? zh : zOf(gr.s.el)]) : 0;
        const [lxs] = toLocal(gr.s.f, px, py), ms = plateSurf(gr.s, gr.s.front && gr.s.front.grad === gr.G ? 'front' : 'back', nm, lxs, Dz, aC);
        evt = Object.defineProperty({ el: gr.s.el.id, kind: 'mask', semi: gr.s.semi, ly: toLocal(gr.s.f, px, py)[1], cth: 1, A: 1, C, D: 1, n1: gr.nb, n2: gr.nb, mode: 'M',
          hx: px, hy: py, dIn: [dx, dy], dOut: [dx, dy], ...(anyZ ? { din3: [dx, dy, uz || 0], dout3: [dx, dy, uz || 0], hz: zh } : {}) }, 'surf', { value: ms, enumerable: false });
        if (chief) { const dr = C * qr + 1, di = C * qi, den = dr * dr + di * di; [qr, qi] = [(qr * dr + qi * di) / den, (qi * dr - qr * di) / den]; }
        gr.at = { x: px, y: py, z: zh, qr, qi, opl }; gr.done += Dz;
      };
      // the surfaces met where the ray stands: at several parts' faces in one place (a stack of filters, two lenses
      // touching) it goes on through each at no distance at all, but never back to one it has met there
      // (a branch made where its light met a part: what it had met there, and the parts it goes by, whose places it has passed)
      let lastSeen = null, here = met0 ? met0.here.slice() : [], beside = met0 ? met0.beside : null, skips = beside;
      // the part id is gone by here: no face of it is met on this side of the next part, nor of any other gone by at the same place
      const passBy = id => { skipEl = id; beside = skips = [...(beside || []), id]; }, passing = id => ({ skipEl: id, met0: { here: here.slice(), beside: [...(beside || []), id] } });
      const skipped = id => !!skipEl && (id === skipEl || !!skips && skips.includes(id));
      const solids = new Map();         // the opaque objects this beam has met on its way, each with what it has met of them (solidAhead)
      /* A ray is kept as one line with one power, and drawn by it. Where a part changes its power by more than a quarter
         without splitting it (an isolator met from behind, a filter, a polariser, a lossy mirror, a stretch of absorbing
         glass), the line so far is kept with the power it had and a new one begun there: the leg out to a mirror behind
         an isolator is as bright as the light going out, not as faint as what comes back along it. */
      let wLine = w, jLine = [sr, si, pr, pi];
      for (; bounce < maxB; bounce++) {
        if (w < 0.75 * wLine || w > 1.34 * wLine) {
          // (a part that passes the ray straight on, a polariser or a filter, leaves no corner in the line: one is put here)
          const nP = pts.length;
          if (Math.abs(pts[nP - 2] - px) > 1e-9 || Math.abs(pts[nP - 1] - py) > 1e-9) pts.push(px, py);
          if (!chief && !src.vProbe && !(src.vRays && !src.vRays[vK].draw)) rays.push({ pts: pts.slice(), zs: pts.zs && pts.zs.slice(0, pts.length >> 1), colour, w: wLine, src: src.id, bench: bn, rid: id, fam, ev: path, J: jLine, ...(src.vRays ? { sc: src.vRays[vK].draw } : {}) });
          pts.length = 0; pts.push(px, py); wLine = w; jLine = [sr, si, pr, pi];
        }
        if (--budget < 0) { truncated = true; break; }
        // a cavity map's probe ray (engines/scatter-pupil-map.js): its state kept after each reflection, until it leaves
        if (src.vMap && bounce > 0 && pmapStep(src.vMap, vK, bounce, px, py, zh, dx, dy, uz, opl, sr, si, pr, pi, par)) break;
        if (src.vPol && bounce > 0 && cavPolStep(src.vPol, bounce, px, py, zh, dx, dy, sr, si, pr, pi, par)) break;
        if (last !== lastSeen) { lastSeen = last; if (last) here.push(last.mixOf || last); }
        const tMin = s => s === last ? 1e-4 : s.clip && last && last.el === s.el ? -EPS : here.includes(s) || beside && beside.includes(s.el.id) ? 1e-4 : beside || last && last.el && s.el !== last.el ? -EPS : EPS;   // (a corner cube's other faces: met at once where they join)
        let best = Infinity, hit = null, hitSeg = false, opened = null;        // (opened: the openings a probe is about to go through)
        if (shade) shade = shadeOn(shade, [dx, dy, uz || 0], par);       // (what it met last may have turned the beam, or mirrored it)
        const surfs = surfsBy.get(bn) || NONE, segs = segsBy.get(bn) || NONE;
        // a Gaussian beam's reference ray also looks for elements its beam overlaps though it misses them
        const splits = isQ && beamOn(src) && !pls;
        // and, a ray fan's as well as a beam's, the rings of a face it meets (stackZones)
        const zsplits = isQ && !pls;
        let near = null, nearT = Infinity, holeS = null, holeT = Infinity;
        let bulk = null;                       // the opaque objects on a beam's bench
        let thru = null;                       // the stops a ray of light found open on its way, each with how far off it is
        // at a layer just met: the next layer the way the ray now goes is met at once, where it is; past the last, the ray
        // leaves the layers (none of them met again from where it is)
        const atLayer = facet ? null : layerNext(last, px, py, zh, dx, dy, anyZ);
        // the parts made of several faces: where the beam is all on one of them, that is met as any face is; where it is
        // not, how it is shared out among them (facetsMet) says what it meets, and its axis does not (byFacets: those parts)
        let met = null, byFacets = null;
        if (splits && !facet && !atLayer && !gr) {
          const X = wayAxes(dx, dy, uz), P = [px, py, zh];
          for (const B of X ? facetsBy.get(bn) || NONE : NONE) {
            if (skipped(B.el.id)) continue;
            const wAt = t => beamAt(qr + Math.max(0, t), qi, nCur, nm, m2Env(src))?.w ?? 0, from = last && last.facet || null;
            const s0 = (B.C[0] - px) * dx + (B.C[1] - py) * dy + (B.C[2] - zh) * (uz || 0);
            let bw = wAt(s0), M = facetsMet(B, P, X, bw, from, shade, tall(Math.max(0, s0)));
            if (M && Math.abs(wAt(M.t) / bw - 1) > 1e-3) M = facetsMet(B, P, X, bw = wAt(M.t), from, shade, tall(Math.max(0, M.t)));
            if (M && M.whole) continue;
            (byFacets || (byFacets = new Set())).add(B.el);
            if (!M) continue;
            const all = splitsLeft > 0 ? M.faces.filter(a => a.share * qShare > SPLIT_MIN * cutQ) : [], past = M.past * qShare > SPLIT_MIN * cutQ;
            if (!all.length && past) continue;
            // (the few parts in a hundred no branch is followed for go with the largest)
            const top = M.faces.reduce((a, b) => (b.share > a.share ? b : a));
            if (!all.length) all.push(top);
            const sum = all.reduce((a, b) => a + b.share, (past ? M.past : 0) + M.lost), t = from && from.s.el === B.el && !past ? 0 : M.t;
            if (!met || t < met.t) met = { B, X, P, bw, up: M.up, t, shade: M.shade, faces: all, past: past ? M.past / sum : 0, pastR: M.pastR, sum };
          }
        }
        if (facet) { best = (facet.s.facet.O[0] - px) * facet.s.facet.n[0] + (facet.s.facet.O[1] - py) * facet.s.facet.n[1] + (facet.s.facet.O[2] - zh) * facet.s.facet.n[2]; best /= dx * facet.s.facet.n[0] + dy * facet.s.facet.n[1] + (uz || 0) * facet.s.facet.n[2]; hit = facet.s; }
        else if (atLayer) { best = 0; hit = atLayer; }
        // (only the surfaces its line comes near: the rest it cannot meet. All of them to a branch that meets one part's face as
        // if it had no rim)
        else for (let R = forceEl || zoneS ? null : reachAlong(nearOf(bn, isQ ? 'b' : 'r'), px, py, dx, dy), iR = 0, nR = R ? R.count : surfs.length; iR < nR; iR++) {
          const s = surfs[R ? R.out[iR] : iR];
          if (atLayer === false && s.el === last.el && s.stack === last.stack) continue;
          // in a graded glass the ray can meet nothing but its own lens's faces (and steps there many times)
          if (gr && s.el !== gr.s.el) continue;
          if (s.kind === 'iris' && !isQ) continue;
          if (isQ && s.kind === 'absorb' && s.el.type === 'stop') continue;   // the iris stands in for them
          if (skipped(s.el.id)) continue;                          // the part of a beam past an element
          if (byFacets && byFacets.has(s.el)) continue;
          // a ring's branch (stackZones): of the face it was split at, it meets only its ring's surface, over the whole face
          const zb = !!(zoneS && s.el === zoneS.el && s.stack === zoneS.stack);
          if (zb && !(zoneS.base && zoneS.base.layers ? zoneS.base.layers.includes(s) : s === zoneS.base)) continue;   // (a hole's ring: none)
          if (s.mesh && isQ && s.kind === 'absorb') {
            // An opaque object and a beam: its reference ray is no light, and passes it; the object is met as stops are, on
            // the upright planes square to the beam at the depths its surface has there (solidAhead), once the next part is known
            (bulk || (bulk = [])).push(s);
            continue;
          }
          if (s.mesh) {
            // an STL object: met against its triangles, in 3D; a clear one's face met is a surface of its glass (meshFace),
            // which way round as the ray stands in it: in air it goes in, in the glass it comes out (faces wound either way)
            const info = s.kind === 'refract' ? {} : null;
            const tm = meshRay(s.el, [px, py, zh], [dx, dy, uz || 0], last && last.el === s.el ? 1e-6 : tMin(s), info);
            if (tm !== null && tm < best) {
              best = tm; hitSeg = false; hit = s;
              if (info) {
                const n = info.n, c = s.f.c, sn = s.f.s, dIn = (dx * c + dy * sn) * n[0] + (-dx * sn + dy * c) * n[1] + (uz || 0) * n[2];
                const nG = nOf(s.el.material), inG = Math.abs(nCur - nG) < Math.abs(nCur - 1) && Math.abs(nG - 1) > 1e-6;
                if ((dIn > 0) !== inG) { info.n = n.map(v => -v); info.z0 = -info.z0; }
                hit = meshSurf(s, info, isQ);
              }
            }
            continue;
          }
          // (toLocal and toLocalDir written out: this is the trace's innermost loop, every surface for every ray at every step)
          const sf = s.f, rx0 = px - sf.ox, ry0 = py - sf.oy, lx = rx0 * sf.c + ry0 * sf.s, ly = -rx0 * sf.s + ry0 * sf.c;
          const ldx = dx * sf.c + dy * sf.s, ldy = -dx * sf.s + dy * sf.c;
          if (s.layers && s !== layerIn(s.layers, ldx)) continue;        // layers: the first the way it comes
          const forced = !zb && forceEl && s.el.id === forceEl && splittable(s);
          // a ray off a curved part's centre, or sloping, meets it where it reaches it in 3D
          // (its surface carried on past the rim as much as the part itself: a face met where it would be at the beam's
          // height, not at the height of the part's centre, or a beam just out of a face stands the sag short of it and
          // is bent by it a second time)
          const in3 = anyZ && zCurved(s) && (zh - zOf(s.el) !== 0 || !!uz), h3 = in3 ? zh - zOf(s.el) : 0;
          const meet = q => in3 ? intersect3(q, lx, ly, h3, ldx, ldy, uz || 0, tMin(s)) : intersectSurf(q, lx, ly, ldx, ldy, tMin(s));
          wallHit = false;
          let tt = zb ? meet(zoneS.ext)
            : s.tilt ? intersectTip(forced ? extendedSurf(s) : s, ...toLocal(s.ef, px, py), zh - zOf(s.el), ...toLocalDir(s.ef, dx, dy), uz, tMin(s))
            : meet(forced ? extendedSurf(s) : s);
          // out of the plane: light passing above or below the part misses it (a tipped one has been checked)
          if (anyZ && tt !== null && !forced && !zb && s.kind !== 'iris' && !s.tilt) { const hz = zh + uz * tt - zOf(s.el); if (hz !== 0 && !zInside(s, ly + ldy * tt, hz)) tt = null; }
          // a plate with openings anywhere on it (a box's wall): through one, the ray goes on
          if (tt !== null && s.open && !s.tilt && s.open(ly + ldy * tt, zh + (uz || 0) * tt - zOf(s.el))) {
            if (!chief && s.el.type === 'stop' && !s.el.wall) (thru || (thru = [])).push(s.el.id, tt);
            if (probe) (opened || (opened = [])).push([tt, s]);
            tt = null;
          }
          else if (s.tilt && s.open && (!chief || probe) && tt === null && s.el.type === 'stop') {       // (a stop tipped or rolled the same: its plate met, had it no opening)
            const to = intersectTip(s, ...toLocal(s.ef, px, py), zh - zOf(s.el), ...toLocalDir(s.ef, dx, dy), uz, tMin(s), true);
            if (to !== null && probe) (opened || (opened = [])).push([to, s]);
            else if (to !== null) (thru || (thru = [])).push(s.el.id, to);
          }
          // lying on another part's face there, which stands for the two of them (contactOf)
          if (tt !== null && s.touch && tt < best && s.touch.some(c => !c.keep)) { const c = touchAt(s, px + dx * tt, py + dy * tt, zh + (uz || 0) * tt); if (c && !c.keep) continue; }
          // (a part the light is known to be on goes before another met at the same place, in its own plane)
          if (tt !== null && hit && !hitSeg && forceEl && Math.abs(tt - best) < EPS && (hit.el.id === forceEl) !== (s.el.id === forceEl)) { if (hit.el.id === forceEl) continue; best = Infinity; }
          // (light a mirror has turned back meets no other mirror's face lying flush with it there: the light is in front of both)
          if (tt !== null && tt < EPS && last && last.kind === 'mirror' && s.kind === 'mirror' && here.includes(last) && flushAt(last, s, px, py, zh)) continue;
          if (tt !== null && tt < best) { best = tt; hit = zb ? (zoneS.wraps ? zoneS.wraps.get(s) : zoneS.wrap) : s; hitSeg = wallHit; }      // at a step's wall the ray ends, as at a rim
          // a beam's reference ray through a hole in a face: the face's rings still take the beam (stackZones)
          if (zsplits && tt === null && !zb && s.hole > 0 && !s.tilt && s.stack !== undefined) {
            const th = meet(holeClosed(s));
            if (th !== null && th < holeT) { holeT = th; holeS = s; }
          }
          if (splits && tt === null && !forced && !s.facet && splittable(s)) {
            let te = s.tilt ? intersectTip(extendedSurf(s), ...toLocal(s.ef, px, py), zh - zOf(s.el), ...toLocalDir(s.ef, dx, dy), uz, tMin(s))
              : meet(extendedSurf(s));
            // a beam passing well above or below a part does not reach round its edge either
            // (one that overlaps it, above or below as much as to the side, is split as its share says)
            if (anyZ && te !== null && !s.tilt) {
              const hz = Math.abs(zh + uz * te - zOf(s.el)), reach = (zSquare(s.el) ? zHalf(s.el, s.semi) : s.semi) + 2.6 * beamAt(qr + te, qi, nCur, nm, m2Env(src)).w;
              if (hz > reach) te = null;
            }
            if (te !== null && te < nearT) { nearT = te; near = s; }
          }
        }
        if (!atLayer && !facet && segs.length) for (let R = reachAlong(nearOf(bn, 'e'), px, py, dx, dy), iR = 0; iR < R.count; iR++) {
          const g = segs[R.out[iR]];
          if (g.el && (skipped(g.el) || g.el === forceEl)) continue;       // its rim is no rim to these
          if (g.lamp && bounce === 0 && g.el === src.id) continue;            // a lamp's light leaving it (from all its heights) is not taken back by its own outline
          if (gr && g.el !== gr.s.el.id) continue;
          const [lx, ly] = toLocal(g.f, px, py);
          const [ldx, ldy] = toLocalDir(g.f, dx, dy);
          const tt = intersectSeg(g.sg, lx, ly, ldx, ldy, EPS);
          if (tt !== null && tt < best) { best = tt; hit = g; hitSeg = true; }
        }
        // a beam and a part it meets on its edge (see bodyShadow): on its rim, by its reference ray, or anywhere it lies across
        // the beam so nearly edge-on that its faces would take less of it than a branch is followed for. (Light already in
        // the glass that meets the rim from inside ends there.)
        if (zsplits && !atLayer && !facet && !gr) for (const O of bodiesBy.get(bn) || NONE) {
          const el = O.el, own = !!hit && (hitSeg ? hit.el === el.id : hit.el === el);
          if (skipped(el.id) || el.id === forceEl || (last && last.el === el) || (el.type === 'source' && bounce === 0 && el === src)) continue;
          const ex = el.x - px, ey = el.y - py, ez = zOf(el) - zh, tc = ex * dx + ey * dy + ez * (uz || 0);
          if (!own && (!(tc > 1e-6) || tc >= best)) continue;
          const bwE = beamAt(qr + Math.max(0, tc), qi, nCur, nm, m2Env(src)).w;
          if (Math.hypot(ex - dx * tc, ey - dy * tc, ez - (uz || 0) * tc) > O.r + 2.6 * bwE) continue;
          // (the most of a beam a strip as wide as its faces look can hold: its width over the beam's, by sqrt(2 / pi))
          const seen = 2 * O.semi * Math.abs(toLocalDir(frame(el), dx, dy)[0]), narrow = 0.8 * seen < SPLIT_MIN * bwE;
          if (!narrow && !(own && hitSeg && !(near && near.el === el && nearT < best - 1e-9))) continue;
          const t = own ? best : tc, d3 = [dx, dy, uz || 0], P = [px + dx * t, py + dy * t, zh + (uz || 0) * t], ir = bodyShadow(el, P, d3);
          if (!ir || (!own && beamShare(ir, P[0], P[1], P[2], dx, dy, uz, bwE, anyZ, shade, tall(Math.max(0, tc))) > 0.9999)) continue;
          best = t; hit = ir; hitSeg = false; near = null; holeS = null;
        }
        // the share of the beam that lands on the part it seems to meet beside its reference ray, its face carried on past its rim
        // (the rim is seen along the element's axis). A face that takes next to none of the light, or has no ring to give it
        // to, is nothing the beam meets: it hides no solid behind it
        const nearFin = near && nearT < best - 1e-9 ? beamShare(near, px + dx * nearT, py + dy * nearT, zh + (uz || 0) * nearT, dx, dy, uz, beamAt(qr + nearT, qi, nCur, nm, m2Env(src)).w, anyZ, shade, tall(nearT)) : 0;
        const nearTakes = nearFin * qShare > SPLIT_MIN * cutQ && splitsLeft > 0;
        if (bulk && !gr) {
          if (!nearTakes) near = null;
          if (holeS && !(holeT < best - 1e-9 && stackZones(surfs, holeS))) holeS = null;
        }
        // (not on a plane that a slanted face of a cube, a prism or a plate crosses within the beam: before that body or after it)
        let clear = Infinity;
        if (bulk && !gr) {
          const X = wayAxes(dx, dy, uz), P = [px, py, zh];
          if (X) for (const B of facetsBy.get(bn) || NONE) {
            if (skipped(B.el.id)) continue;
            const s = facetsLean(B, P, X, beamAt(qr, qi, nCur, nm, m2Env(src)).w);
            if (s && s[1] > 1e-3 && s[0] < clear) clear = s[0];          // (one just left is behind it)
          }
        }
        if (bulk && !gr && clear > 1e-6) for (const o of bulk) {
          const G = solidAhead(o, solids, solidLines, px, py, zh, [dx, dy, uz || 0], Math.min(best, clear, near ? nearT : Infinity, holeS ? holeT : Infinity), t => beamAt(qr + t, qi, nCur, nm, m2Env(src)).w * Math.max(1, tall(Math.max(0, t))), nm * 1e-6 / nCur);
          if (G) { best = G.t; hit = G.ir; hitSeg = false; near = null; holeS = null; }
        }
        if (thru) for (let i = 0; i < thru.length; i += 2) if (thru[i + 1] < best) reachedStop(thru[i], src.id);
        // the beam overlaps an element its reference ray misses: if enough of it lands on the
        // element, it splits there (the ray itself carries on past, a new one goes through)
        // (nearAhead: the part is still ahead, not one the light has come out of and whose face, carried on, it crosses again)
        let nearShare = null; const nearAhead = !!near && !(last && last.el === near.el) && (near.el.x - px) * dx + (near.el.y - py) * dy + (zOf(near.el) - zh) * (uz || 0) > 0;
        if (holeS && holeT < best - 1e-9 && stackZones(surfs, holeS)) { best = holeT; hit = holeS; hitSeg = false; }
        if (near && nearTakes && nearT < best - 1e-9) { best = nearT; hit = near; hitSeg = false; nearShare = nearFin; splitsLeft--; }
        let onFacets = met && met.t < best ? met : null;
        // (all of it on one face: met as it is, no branch made)
        if (onFacets && met.faces.length === 1 && met.faces[0].share / met.sum > 1 - 1e-9) {
          const a = met.faces[0];
          facet = { s: facetSurf(a.f.s, regionOnFace(a.R, a.f, met.P, met.X, met.bw, met.up)), cut: 1 };
          best = a.t; hit = facet.s; hitSeg = false; nearShare = null; onFacets = null;
        }
        if (onFacets) { best = Math.max(0, Math.min(met.past ? Infinity : met.faces[0].t, ...met.faces.map(a => a.t))); hit = met.faces[0].f.s; hitSeg = false; nearShare = null; }
        // In a graded glass the ray curves: no surface within a step and a half (a step would land on it, or just
        // short), it goes one step along its curve (not counted as a bounce; a ray that never leaves is stopped)
        if (gr && best > GR_REACH * gr.h) {
          if (++gr.steps > GR_STEPS) break;
          const X = [px, py, anyZ ? zh : zOf(gr.s.el)], n0 = grN(gr, X), P = [dx * n0, dy * n0, (uz || 0) * n0];
          opl += grStep(X, P, gr.h, Q => grN(gr, Q), Q => grGrad(gr, Q));
          const aH = gr.aAt ? gr.aAt(X) : aCur;
          if (aH > 0) { const a = Math.exp(-0.5 * aH * gr.h); sr *= a; si *= a; pr *= a; pi *= a; ws = sr * sr + si * si; wp = pr * pr + pi * pi; w = ws + wp; }
          gpl += gCur * gr.h;
          if (fo && !probe) { const a = 2 * Math.PI * fo / C_MM * gCur * gr.h, c = Math.cos(a), q = Math.sin(a); [sr, si, pr, pi] = [sr * c - si * q, sr * q + si * c, pr * c - pi * q, pr * q + pi * c]; }
          [px, py] = X; if (anyZ) zh = X[2];
          const pl = anyZ ? Math.hypot(P[0], P[1], P[2]) : Math.hypot(P[0], P[1]);
          dx = P[0] / pl; dy = P[1] / pl; if (anyZ) uz = P[2] / pl;
          nCur = grN(gr, X);
          if (chief) { qr += gr.h; if (shade) shade = shadeLeg(shade, qr - gr.h, qr, qi); }
          pts.push(px, py);
          // The beam in it, split-step: every GRIN_SLAB of the way a segment of plain glass (its index on the
          // axis) ends, and a thin plate with the path the grading adds over it (Δ (n(r) - n₀)) bends the
          // field and the pilot; the field engine carries the beam through these as through any phase plate
          gr.len += gr.h;
          if (isQ && gr.at && gr.at !== true && gr.len - gr.done >= gr.slab / 2) grPlate(gr.slab);
          bounce--;
          continue;
        }
        if (way && !probe) {
          const id = src.virtual ? '' : src.id, L = Math.min(best, 1e6), wAt = z => { const b = isQ && beamAt(z, qi, nCur, nm, m2Env(src)); return b ? b.w : isQ ? Infinity : 0; };
          if (!way.has(id)) way.set(id, []);
          way.get(id).push({ bn, x: px, y: py, dx, dy, L, w0: wAt(qr), w1: wAt(qr + L) });
        }
        // a particle's probe ray: what it meets first, and how far off; it goes no further
        if (src.vProbe) { src.vProbe[vK] = hit ? { el: hitSeg ? hit.el : hit.el.id, t: best, rim: hitSeg } : null; break; }
        // a cone's ray is for the part the cone is aimed at: one that meets another part first (that part's own cone has its
        // direction) stops here, is not drawn, and is counted for neither
        if (src.vAim && bounce === 0 && path === '' && !(hit && (hitSeg ? hit.el : hit.el.id) === src.vAim)) { const V = src.vRays[vK]; V.off = true; V.draw = 0; break; }
        if (opened) for (const [t, s] of opened.sort((a, b) => a[0] - b[0])) if (t < best) probeLast = metBy(probeLast, s, px + dx * t, py + dy * t, zh + (uz || 0) * t, dx, dy, uz, anyZ, probeH);
        if (!hit) {
          ended(null, w);
          if (probe) probes.push({ src: src.id, k: rayK, h: probeH, x: px, y: py, dx, dy, last: probeLast, par });
          if (isQ) beams.push(Object.assign({ x0: px, y0: py, qr, qi, n: nCur, nm, colour, src: src.id, lmw, parent: bid, ev: evt, w: w * qShare, fan: !!fan, endEl: null,
            J: [sr, si, pr, pi], coh: fam, pol: pol || 0, par, opl, gpl, ng: gCur, bench: bn, fo, z0: zh, ...(hole > 0 ? { hole } : {}) }, segDir(FAR / 20)));
          if (anyZ) pts.zNext = zh + uz * FAR;
          pts.push(px + dx * FAR, py + dy * FAR);
          break;
        }
        // light shifted by fo from its laser gains 2 pi fo / c more phase along its group path than the laser's own, which opl
        // alone gives: put on its amplitudes, which every reader of a beam takes (a segment's then hold it to the segment's end)
        if (fo && !probe) {
          const a = 2 * Math.PI * fo / C_MM * gCur * best, c = Math.cos(a), q = Math.sin(a);
          [sr, si, pr, pi] = [sr * c - si * q, sr * q + si * c, pr * c - pi * q, pr * q + pi * c];
        }
        // the last stretch of a graded glass, to the face the ray leaves by: its plate here, a step short of the face
        // at most, carrying what is left of the way, so the slab's whole grading is counted whatever its thickness
        if (isQ && gr && gr.at && gr.at !== true && hit.el === gr.s.el) grPlate(gr.len + best - gr.done);
        if (isQ) {
          // (a face that reads its light, met beside the beam's middle: the whole beam's leg to it is what it reads, over its own
          // area, so the branch made of the share that lands there is not a second arrival)
          // through a graded glass, one segment from where the beam came into it: the chord of its curve
          const G0 = gr && gr.at, ex = px + dx * best, ey = py + dy * best;
          const sd = G0 ? (() => { const cx = ex - G0.x, cy = ey - G0.y, cz = anyZ ? zh + (uz || 0) * best - G0.z : 0, l2 = Math.hypot(cx, cy), l3 = Math.hypot(cx, cy, cz) || 1e-12;
            return cz ? { dx: cx / (l2 || 1), dy: cy / (l2 || 1), len: l2, uz: cz / (l2 || 1), len3: l3, d3: [cx, cy, cz] } : { dx: cx / l3, dy: cy / l3, len: l3, uz: 0 }; })() : segDir(facet ? Math.max(best, EPS) : best);      // (a face its axis crosses behind it: no way back, its path and beam told there)
          beams.push(Object.defineProperty(Object.assign({ x0: G0 ? G0.x : px, y0: G0 ? G0.y : py, qr: G0 ? G0.qr : qr, qi: G0 ? G0.qi : qi, n: G0 ? gr.nb : nCur, nm, colour, src: src.id, lmw, parent: bid, ev: evt, w: w * qShare,
            fan: !!fan, endEl: hitSeg ? null : forceEl === hit.el.id && hit.kind === 'screen' ? forceEl + ':edge' : hit.el.id, J: [sr, si, pr, pi], coh: fam, pol: pol || 0, par, opl: G0 ? G0.opl : opl, gpl, ng: gCur, bench: bn, fo, z0: G0 ? G0.z : zh, ...(hole > 0 ? { hole } : {}), ...(cutQ !== 1 ? { cutQ } : {}) }, sd),
            'endSurf', { value: hitSeg ? null : hit, enumerable: false }));
          if (G0) gr.at = null;
          if (cutNow !== 1 && beams[beams.length - 1].ev) beams[beams.length - 1].ev.cut = cutNow;
          bid = beams.length - 1; evt = null; cutNow = 1;
        }
        px += dx * best; py += dy * best;
        if (anyZ) zh += uz * best;
        if (best > 1e-4) { here.length = 0; beside = null; }
        // a probe at a photodetector's face, then at the housing behind it: the light's way ends there, and the probe came all of it
        if (probe && hit.kind === 'screen') probeOn = hit.el.id;
        else if (probe && !hitSeg && hit.el.housing && hit.el.housing === probeOn) { probes.push({ src: src.id, k: rayK, h: probeH, x: px, y: py, dx, dy, last: probeLast, par }); break; }
        if (probe && hit.kind !== 'screen') probeLast = { arms: probeLast && probeLast.arms, way: metBy(probeLast, hitSeg ? null : hit, px, py, zh, dx, dy, uz, anyZ, probeH, hit.el).way, px, py, dx, dy, el: hit.el.id, bent: BENDS.has(hit.kind) || !!(probeLast && probeLast.bent), skew: (probeLast && probeLast.skew) || (hitSeg ? null : skewPower(hit.el, dx, dy)) };   // the last optic it met, whether any so far bends light, and the first whose power is not the same in the bench plane and out of it
        if (probe && probeLast && !rayK) probeAt.set(src.id + probeH, { el: hitSeg ? hit.el : hit.el.housing || hit.el.id, bent: probeLast.bent });
        const L3 = best;                       // t is the length along the ray, in 3D
        opl += nCur * L3; gpl += gCur * L3;
        if (aCur > 0) {                       // Beer-Lambert over the path just travelled
          const a = Math.exp(-0.5 * aCur * L3);
          sr *= a; si *= a; pr *= a; pi *= a;
          ws = sr * sr + si * si; wp = pr * pr + pi * pi; w = ws + wp;
          const took = (1 - Math.exp(-aCur * L3)) * (ws + wp) / Math.max(1e-30, Math.exp(-aCur * L3));
          absorbed += took;
          if (!probe && isLight(chief, pls || fan)) tallyOf(bn).absorbedMw += took * (chief ? qShare * lmw : raySc[src.id] || 0);
        }
        if (chief) qr += best;         // free space just adds the distance to q
        if (shade) shade = shadeLeg(shade, qr - best, qr, qi, tallQ(best));
        pts.push(px, py);
        // (light a quick drive ought to have split and did not, come to where it is read: quickHeld)
        if (hit.el && READS.has(hit.el.type) && path.includes('u')) unsplit++;
        if (hit.el) (touched[hit.el.id] || (touched[hit.el.id] = new Set())).add(nm);
        const wAt = w;                 // (what of it arrives, for what a sheet takes)
        if (hitSeg) { ended({ id: hit.el }, w); break; }           // absorbed by a lens rim
        // leaving the element it was split at, a branch is an ordinary ray again
        if (skipEl && hit.el.id !== skipEl) skipEl = null;
        if (forceEl && hit.el.id !== forceEl) forceEl = null;
        // a ring's branch, at its ring: met as that ring's surface; past it, an ordinary ray again
        const zoneHere = !!(zoneS && hit.el === zoneS.el && hit.stack === zoneS.stack);
        zoneS = null;
        // light that went round an element has a hole in its middle: an element that fits inside
        // the hole (a smaller lens than the one it went round) is missed by all of it, and it
        // passes by unchanged, hole and all, rather than being bent as if through the middle
        // (a cut made where the beam is above or below the part's centre is made there: the field's masks are worked out in 3D)
        if (onFacets) {
          // a branch for each face the light lands on, and one for what goes by them all; this ray ends here
          const { B, X, P, bw, up, faces, past, pastR, sum } = met, d3 = [dx, dy, uz || 0], back = 10 * EPS;
          splitsLeft -= faces.length - (past ? 0 : 1);
          const to = (share, R, of, o) => push({ px, py, dx, dy, sr, si, pr, pi, qShare: qShare * share, cutQ, bn, fo, bounce, last, opl, nCur, aCur, gpl, gCur, id, chief, fan, pol, par, qr, qi, bid, fam, k: rayK, tag, wk, wn, hole,
            shade: share < 1 - 1e-9 ? shadeWith(met.shade, { lit: (x, y) => regionAt(R, x, y), of, at: [px, py, zh] }, d3, par) : met.shade, ...o });
          if (past) {
            const lit = asideSurf(B.el, [px, py, zh], d3, regionUpright(pastR, X, bw, up)), ev = { el: B.el.id, kind: 'split', bypass: true, semi: hit.semi, ly: 0, cth: 1, A: 1, C: 0, D: 1, n1: nCur, n2: nCur, mode: 'P', hx: px, hy: py, dIn: [dx, dy], dOut: [dx, dy], ...(anyZ ? { din3: d3, dout3: d3, hz: zh } : {}) };
            to(past, pastR, B.el.id, { bounce: bounce + 1, last: null, ...passing(B.el.id), path: path + 'b' + bounce, evt: Object.defineProperty(ev, 'surf', { value: lit, enumerable: false, configurable: true }) });
          }
          faces.forEach((a, i) => to(a.share / sum, a.R, a.f.s, { px: px - dx * back, py: py - dy * back, ...(anyZ ? { zh: zh - (uz || 0) * back, uz: uz || 0 } : {}), opl: opl - nCur * back, gpl: gpl - gCur * back, qr: qr - back, evt: null,
            facet: { s: facetSurf(a.f.s, regionOnFace(a.R, a.f, P, X, bw, up)), cut: a.share / sum }, path: faces.length > 1 || past ? path + 'f' + i + '.' + bounce : path }));
          ended(B.el, w, qShare * Math.max(0, 1 - past - faces.reduce((q, a) => q + a.share / sum, 0)));      // (what comes to none of the faces)
          pts.length -= 2;
          break;
        }
        const onFacet = facet; facet = null;
        if (onFacet) cutNow = onFacet.cut;
        const by3 = ev => anyZ ? Object.assign(ev, { din3: [dx, dy, uz || 0], dout3: [dx, dy, uz || 0], hz: zh }) : ev;
        const hH = anyZ && hit.el ? zh - zOf(hit.el) : 0;
        if (hole && isQ && !hitSeg && hit.el && hit.kind !== 'iris' && !(splits && hit.facet)) {
          const [, lyP] = toLocal(hit.f, px, py);
          const rEl = hit.el.type === 'lens' && !hit.sharp ? Math.max(hit.semi, (hit.el.diameter || 0) / 2) : hit.semi;
          // (or so nearly fits, a lens a hair off the axis of the one the light went round, that less of the light than
          // makes a branch lands on what sticks out into it: a Gaussian's share between the hole's edge and there)
          const out = rEl + Math.hypot(lyP, hH), bw = beamAt(qr, qi, nCur, nm, m2Env(src)).w;
          if (rEl > 0 && (out <= hole * (1 + 1e-9) + 1e-9 || 1 - Math.exp(-2 * (out * out - hole * hole) / (bw * bw)) < SPLIT_MIN)) {
            evt = bypassEvent(hit, by3({ el: hit.el.id, kind: 'split', semi: hit.semi, ly: lyP, cth: 1, A: 1, C: 0, D: 1, n1: nCur, n2: nCur, mode: 'P', hx: px, hy: py, dIn: [dx, dy], dOut: [dx, dy] }));
            passBy(hit.el.id); last = null; pts.length -= 2;
            continue;
          }
        }
        // (a branch's field keeps the power its cut leaves it, so its reference ray's amplitude
        // stays as it was; its share is noted for what counts power by the reference ray)
        const splitState = (share, extra) => Object.assign({ px, py, dx, dy, sr, si, pr, pi, qShare: qShare * share, cutQ,
          bn, fo, bounce: bounce + 1, last: null, opl, nCur, aCur, gpl, gCur, id, chief, fan, pol, par, qr, qi, bid, fam, k: rayK, probe, probeH, tag, wk, wn }, extra);
        // a lens met at a slant: what goes on past it is what its outline does not hide, its rim and the bulge of its faces with it
        const pastLens = () => hit.el.type === 'lens' && !hit.tilt && Math.abs(toLocalDir(hit.f, dx, dy)[1]) > 1e-6 ? bodyShadow(hit.el, [px, py, anyZ ? zh : zOf(hit.el)], [dx, dy, uz || 0]) : null;
        const pastEv = lit => Object.defineProperty(by3({ el: hit.el.id, kind: 'split', bypass: true, semi: hit.semi, ly: 0, cth: 1, A: 1, C: 0, D: 1, n1: nCur, n2: nCur, mode: 'P', hx: px, hy: py, dIn: [dx, dy], dOut: [dx, dy] }), 'surf', { value: lit, enumerable: false, configurable: true });
        if (nearShare !== null) {
          // this ray goes on past the element, cut to what misses it; a new one goes through
          const lit = nearAhead ? pastLens() : null, pastLit = lit ? beamShare(lit, px, py, zh, dx, dy, uz, beamAt(qr, qi, nCur, nm, m2Env(src)).w, anyZ, shade, tall(0)) : 0;
          if (lit) nearShare = Math.min(nearShare, 1 - pastLit);
          push(splitState(nearShare, { px: px - dx * 10 * EPS, py: py - dy * 10 * EPS, evt: null, forceEl: hit.el.id, met0: { here: here.slice(), beside }, path: path + 'f' + bounce,
            hole, shade: shaded(shade, beamCut(hit, px, py, zh, dx, dy, uz, anyZ, false, tall(0)), beamAt(qr, qi, nCur, nm, m2Env(src)).w, px, py, zh, dx, dy, uz, par, hit) }));
          qShare *= lit ? pastLit : 1 - nearShare;
          if (lit && !(qShare > SPLIT_MIN * cutQ)) { pts.length -= 2; break; }
          shade = shaded(shade, beamCut(lit || hit, px, py, zh, dx, dy, uz, anyZ, !lit, tall(0)), beamAt(qr, qi, nCur, nm, m2Env(src)).w, px, py, zh, dx, dy, uz, par, lit || hit);
          const [, lyH] = toLocal(hit.f, px, py);
          evt = lit ? pastEv(lit) : bypassEvent(hit, by3({ el: hit.el.id, kind: 'split', semi: hit.semi, ly: lyH, cth: 1, A: 1, C: 0, D: 1, n1: nCur, n2: nCur, mode: 'P', hx: px, hy: py, dIn: [dx, dy], dOut: [dx, dy] }));
          passBy(hit.el.id); path += 'b' + bounce;
          pts.length -= 2; last = null;
          continue;
        }
        // the beam meets the element but part of it misses: that part carries on past it. A
        // lens's surface may be smaller than the lens (a mounted asphere's back face): light
        // between the two meets the ground edge, as a ray there does, and goes no further;
        // only what misses the whole lens goes on past it
        // (light already inside the lens, at its far face, cannot go round it, only meet the edge:
        // a stop or mount placed inside the lens's body comes between its faces, so the last
        // surface met is no guide to that)
        const fromGlass = () => {
          if (!hit.front || !hit.back) return false;
          const [, lyF] = toLocal(hit.f, px, py), [ldxF, ldyF] = toLocalDir(hit.f, dx, dy);
          const mF = (ldxF - ldyF * dsagFn(hit, lyF)) > 0 ? hit.front : hit.back;
          return !!mF && mF.glass !== 'AIR';
        };
        const zones = zsplits && !atLayer && !hitSeg && !zoneHere && !hit.tilt && hit.stack !== undefined ? stackZones(surfs, hit) : null;
        if (splits && !hitSeg && !zoneHere && !hit.facet && splittable(hit) && hit.el.id !== forceEl && !(last && last.el === hit.el)) {
          const [, lyH] = toLocal(hit.f, px, py), [ldxH] = toLocalDir(hit.f, dx, dy);
          const cth = Math.abs(ldxH), bw = beamAt(qr, qi, nCur, nm, m2Env(src)).w;       // the rim is seen along the element's axis
          // (a face of rings takes the beam over all of them: its outermost ring's rim is its edge)
          let fin = zones && !shade ? apertureShare({ maskMargin: (u, v) => zones[zones.length - 1].rout - Math.hypot(u, v) }, lyH, cth, bw, bw * tall(0), hH) : beamShare(zones ? rimSurf(hit, zones[zones.length - 1].rout) : hit, px, py, zh, dx, dy, uz, bw, anyZ, shade, tall(0));
          const rOut = hit.el.type === 'lens' && !hit.sharp ? Math.max(hit.semi, (hit.el.diameter || 0) / 2) : hit.semi;
          const lit = !fromGlass() && 1 - fin > 1e-6 ? pastLens() : null;
          const past = fromGlass() ? 0 : lit ? beamShare(lit, px, py, zh, dx, dy, uz, bw, anyZ, shade, tall(0)) : rOut > hit.semi ? 1 - beamShare(Object.assign(Object.create(hit), { semi: rOut, maskMargin: null }), px, py, zh, dx, dy, uz, bw, anyZ, shade, tall(0)) : 1 - fin;
          if (lit) fin = Math.min(fin, 1 - past);        // (a bulging face, or its rim, hides more of it than its disc: no light lands twice)
          if (past * qShare > SPLIT_MIN * cutQ && fin * qShare > SPLIT_MIN * cutQ && splitsLeft > 0) {
            splitsLeft--;
            // (what goes by a photodiode with no housing to stop it: engines/fibre-face.js chipMissed)
            if (hit.el.type === 'detector' && !hit.el.pairOf && !detHoused(hit.el) && isQ && isLight(chief, fan)) { const P = tallyOf(bn).past; P[hit.el.id] = (P[hit.el.id] || 0) + w * qShare * past * Math.max(0, lmw); }
            const ringed = zones ? rimSurf(hit, zones[zones.length - 1].rout) : null;
            const whole = rOut > hit.semi ? Object.assign(Object.create(hit), { semi: rOut, maskMargin: null }) : ringed || hit;
            push(splitState(past, { ...passing(hit.el.id), path: path + 'b' + bounce, hole: Math.max(hole, rOut - Math.hypot(lyH, hH)),
              shade: shaded(shade, beamCut(lit || whole, px, py, zh, dx, dy, uz, anyZ, !lit, tall(0)), bw, px, py, zh, dx, dy, uz, par, lit || whole),
              evt: lit ? pastEv(lit) : bypassEvent(ringed || hit, by3({ el: hit.el.id, kind: 'split', semi: zones ? zones[zones.length - 1].rout : hit.semi, ly: lyH, cth: 1, A: 1, C: 0, D: 1, n1: nCur, n2: nCur, mode: 'P', hx: px, hy: py, dIn: [dx, dy], dOut: [dx, dy] })) }));
            qShare *= fin; if (!zones) cutNow = fin;
            shade = shaded(shade, beamCut(ringed || hit, px, py, zh, dx, dy, uz, anyZ, false, tall(0)), bw, px, py, zh, dx, dy, uz, par, hit);
          } else if (fin * qShare > SPLIT_MIN * cutQ && (1 - past) - fin > SPLIT_MIN) qShare *= fin / (1 - past);   // only the edge took some
          else if (!zones && (hit.kind === 'gain' || (hit.kind === 'filter' && !hit.el.reflect) || (hole > 0 && fin < SPLIT_MIN)) && past * qShare > SPLIT_MIN * cutQ && past > fin) {
            // almost none of it lands on a sheet the light goes straight through (its reference ray just catches the
            // rim): it goes on past, cut to what misses, the little that lands counted with it (as all of it is counted
            // through when almost none misses). (A mirror or lens keeps its reference ray: a cavity of small mirrors
            // keeps its light on them, the field cut to their rims at every pass. But light that has gone past one part
            // already is only what lies outside it, its reference ray in the dark there: it goes past the next it misses too.)
            const whole = rOut > hit.semi ? Object.assign(Object.create(hit), { semi: rOut, maskMargin: null }) : hit;
            evt = bypassEvent(hit, by3({ el: hit.el.id, kind: 'split', semi: hit.semi, ly: lyH, cth: 1, A: 1, C: 0, D: 1, n1: nCur, n2: nCur, mode: 'P', hx: px, hy: py, dIn: [dx, dy], dOut: [dx, dy] }));
            qShare *= Math.min(1, past + fin); hole = Math.max(hole, rOut - Math.hypot(lyH, hH));
            shade = shaded(shade, beamCut(whole, px, py, zh, dx, dy, uz, anyZ, true, tall(0)), bw, px, py, zh, dx, dy, uz, par, hit);
            passBy(hit.el.id); path += 'b' + bounce;
            pts.length -= 2; last = null;
            continue;
          } else if (fin < SPLIT_MIN && past > SPLIT_MIN && !probe && !fan && (hit.el.type === 'lens' || hit.el.type === 'mirror')) {
            // (its share worked out as the beam's intensity there over the part's area: the grid of beamShare may miss one so small)
            const [u, v] = beamMap(hit, px, py, zh, dx, dy, uz, anyZ)(0, 0);
            caught[hit.el.id] = Math.max(caught[hit.el.id] || 0, shade ? fin : 2 * (hit.semi / bw) ** 2 / tall(0) * cth * Math.exp(-2 * ((u * cth) ** 2 + (v / tall(0)) ** 2) / (bw * bw)));
          }
        }
        // the face is rings (stackZones): a branch for each ring the beam lands on, and this ray ends here
        if (zones && splitsLeft > 0) {
          splitsLeft--;
          const [, lyH] = toLocal(hit.f, px, py), [ldxH] = toLocalDir(hit.f, dx, dy);
          const cth = Math.abs(ldxH), bw = beamAt(qr, qi, nCur, nm, m2Env(src)).w;
          const g3ring = ev => anyZ ? Object.assign(ev, { din3: [dx, dy, uz || 0], dout3: [dx, dy, uz || 0], hz: zh }) : ev;
          // (of the light still in the beam; each ring's branch is dark outside its ring)
          const way = [dx, dy, uz || 0], at = [px, py, zh], ringOf = z => 'ring' + z.k + hit.el.id, was = shadeAgain(shade, q => zones.some(z => q === ringOf(z)), way, at, bw);
          const ringCut = z => ({ ...cutLit(beamCut(Object.assign(Object.create(hit), { maskMargin: z.margin }), px, py, zh, dx, dy, uz, anyZ, false, tall(0)), bw, dx, dy), of: ringOf(z), at });
          const tot = zones.reduce((a, z) => a + (z.share = was ? litShare(was, ringCut(z)) : apertureShare({ maskMargin: z.margin }, lyH, cth, bw, bw * tall(0), hH)), 0) || 1;
          for (const z of zones) {
            // each ring's share of what lands on the face
            const sh = z.share / tot;
            if (sh * qShare <= SPLIT_MIN * cutQ) continue;
            const zs = { el: hit.el, stack: hit.stack, base: z.m, ext: z.ext, wrap: z.wrap, wraps: z.wraps };
            if (z.m) push(splitState(sh, { px: px - dx * 10 * EPS, py: py - dy * 10 * EPS, evt: null, zoneS: zs, shade: shadeWith(was, ringCut(z), way, par), path: path + 'z' + z.k + '.' + bounce }));
            else push(splitState(sh, { zoneS: zs, shade: shadeWith(was, ringCut(z), way, par), path: path + 'z' + z.k + '.' + bounce,
              evt: g3ring(ringEvent(hit, z, { el: hit.el.id, kind: 'split', ly: lyH, cth: 1, A: 1, C: 0, D: 1, n1: nCur, n2: nCur, mode: 'P', hx: px, hy: py, dIn: [dx, dy], dOut: [dx, dy] })) }));
          }
          break;
        }

        // (a face of a body partly in another's glass, or tipped: the glass round it where it is met, mixedFace)
        const s = hit.mix && hit.kind === 'refract' ? mixedFace(hit, px, py, anyZ ? zh : zOf(hit.el), hitNormal(hit, px, py, anyZ ? zh - zOf(hit.el) : 0), isQ) : hit;
        // the hole goes with the light that went round: a plane mirror or a stop keeps it, a surface that bends the light does not
        // (nor does a sheet the light goes straight through, a gain sheet or a filter's)
        const straight = s.kind === 'iris' || s.kind === 'gain' || (s.kind === 'filter' && !s.el.reflect) || (s.el && s.el.type === 'screen' && !s.el.absorb);
        if (hole && !straight && s.kind !== 'mirror') hole = 0;
        // leaving a walk-off crystal: its faces refract the wave normal, not the energy
        if (wk) { const c = Math.cos(-wk), sn = Math.sin(-wk); [dx, dy] = [dx * c - dy * sn, dx * sn + dy * c]; wk = 0; }
        if (wn) { [dx, dy, uz] = wn; wn = null; }        // (out of the plane, the wave normal kept on the way in)
        const [lx, ly] = toLocal(s.f, px, py);
        let [ldx, ldy] = toLocalDir(s.f, dx, dy), ldz = 0;
        // the beam's way in and its height here, for the beam's models out of the plane (see popScreen)
        const din3 = [dx, dy, uz || 0], hz3 = zh;
        const g3 = (ev, out3) => {
          if (!ev || !anyZ) return ev;
          ev.din3 = din3; ev.dout3 = out3; ev.hz = hz3;
          const unit = d => { const l = Math.hypot(d[0], d[1]); return l > 1e-9 ? [d[0] / l, d[1] / l] : null; };
          if (din3[2]) ev.dIn = unit(din3) || ev.dIn;
          if (out3[2]) ev.dOut = unit(out3) || ev.dOut;
          return ev;
        };
        // out of the plane: the ray's 3D direction, and where it is against the part's centre
        const hS = anyZ ? zh - zOf(s.el) : 0;
        ldz = uz || 0;                         // (dx, dy, uz) is the ray's direction, a unit vector in 3D
        // surface normal pointing towards local +x (in 3D where the ray is off a curved part's centre)
        // (a beam wider than a face's lenslets: the lean and the curve the whole of it takes from them, see tileFit)
        const lets = isQ && s.tile ? tileFit(s, px, py, hS, ldx, ldy, ldz, qr, qi, nCur, nm, src) : null;
        const [nx, ny, nz] = lets ? lets.N : hitNormal(s, px, py, hS);
        const cosd = ldx * nx + ldy * ny + ldz * nz;
        // (into a glass whose formula gives no index at this wavelength: past one of its resonances, where it absorbs too
        // strongly to have one. It is opaque there, and the light ends on it: ui/readouts.js rangeRows says so)
        const dark = s.kind === 'refract' && !isFinite(nOf(cosd > 0 ? s.back : s.front, tag));
        if (dark || s.kind === 'absorb') { ended(s.el, w); if (!chief) { blocked[s.el.id] = (blocked[s.el.id] || 0) + w; stopTook(s.el.id, src.id, w * raySc[src.id]); } break; }
        const withSurf = ev => Object.defineProperty(ev, 'surf', { value: s, enumerable: false, configurable: true });
        const cutTold = cutNow !== 1 ? { cut: cutNow } : null;
        const passEv = () => g3(withSurf({ el: s.el.id, kind: s.kind, semi: s.semi, ly, cth: Math.abs(cosd) || 1, A: 1, C: 0, D: 1,
          n1: nCur, n2: nCur, mode: 'P', hx: px, hy: py, dIn: [dx, dy], dOut: [dx, dy], sn: [...toWorldDir(s.f, nx, ny), nz], ...cutTold }), din3);
        if (s.kind === 'eom') {
          // each sideband carries on as a branch of its own, n f_m from where it came in
          // (light crossing it at an angle, in the plane or tipped, is modulated over a longer path: beta / cos)
          // A ray caught bouncing through one modulator would branch again on every pass, its sidebands'
          // sidebands growing past counting: past EOM_PASSES passes through it, it goes on unsplit
          const passes = passesOf(splitBy, s.el.id);
          const secE = 1 / Math.max(0.05, Math.abs(cosd)), sb = probe || pls || passes >= EOM_PASSES ? [[0, [1, 0], 0]] : eomSidebands(secE > 1 + 1e-12 ? Object.assign(Object.create(s.el), { beta: s.el.beta * secE }) : s.el, true);
          const whole = s.el._Fmod && !probe && !pls && passes >= EOM_PASSES ? 'u' : '';
          for (const [i, [n, c, df]] of sb.entries()) {
            const nsr = sr * c[0] - si * c[1], nsi = sr * c[1] + si * c[0], npr = pr * c[0] - pi * c[1], npi = pr * c[1] + pi * c[0];
            const f2 = s.el._Fmod ? mHz(fo + df) : fo + df;
            if (sb.length > 1) wroteAs(f2, shareOf(fo) * (c[0] * c[0] + c[1] * c[1]));
            if (!probe && nsr * nsr + nsi * nsi + npr * npr + npi * npi < floorOf(f2)) { countDrop(bn, chief, pls || fan); continue; }
            push({ qShare, cutQ, shade, px, py, dx, dy, sr: nsr, si: nsi, pr: npr, pi: npi, bn, fo: f2, bounce: bounce + 1, last: s, opl, nCur, aCur, gpl, gCur, id, chief, fan, pol, par,
              qr, qi, bid, evt: isQ ? passEv() : null, fam: famAt(fam, f2), k, path: path + whole + 'e' + (s.el._Fmod ? i : n) + '.' + bounce, splitBy: [...splitBy, s.el.id], probe, probeH, tag, wk: 0 });
          }
          break;                                                     // this ray ends here; its sidebands carry on
        }
        if (s.kind === 'link') {
          // A link plane and its partner are one plane seen from two benches: the light leaves
          // the partner where it met this one, in the same direction against it. To the beam
          // it is nothing at all, so its field carries on unchanged.
          const P = linkTo.get(s.el.id);
          if (!P || !P.s) { ended(s.el, w); if (!chief) { blocked[s.el.id] = (blocked[s.el.id] || 0) + w; stopTook(s.el.id, src.id, w * raySc[src.id]); } break; }
          if (!chief && !(src.vRays && !src.vRays[vK].draw)) rays.push({ pts: pts.slice(), zs: pts.zs && pts.zs.slice(0, pts.length >> 1), colour, w, src: src.id, bench: bn, rid: id, fam, ev: path, J: [sr, si, pr, pi], ...(src.vRays ? { sc: src.vRays[vK].draw } : {}) });
          [px, py] = toWorld(P.s.f, lx, ly);
          [dx, dy] = toWorldDir(P.s.f, ldx, ldy);
          bn = P.el.bench;
          if (anyZ) zh += zOf(P.el) - zOf(s.el);              // the same place against the partner, at its height
          pts.length = 0; pts.push(px, py);
          // the field crosses with nothing taken from it: a link plane's length is where it
          // catches the light, not an opening, so the event carries no rim (an event with the
          // plane's half-length cut the field to it, a 100 mm beam through a 25 mm plane to a
          // slit that spread it in a wide fan on the far bench)
          if (isQ) { evt = passEv(); evt.semi = 0; Object.defineProperty(evt, 'surf', { value: null, enumerable: false, configurable: true }); }
          last = P.s;
          continue;
        }
        if (s.kind === 'iris') {
          const m = s.el;
          // a wall's plate the beam passes well clear of, above or below it or past its end (a photodetector's housing, a
          // box's wall, met by the chief ray's line on the bench): nothing of it, so no event, which would cut its field
          if (isQ && m.wall && !(hole > 0)) {
            const bwW = 3 * beamAt(qr, qi, nCur, nm, m2Env(src)).w;
            if (Math.abs(hS) - m.outer / 2 > bwW || Math.abs(ly) - m.wall.len / 2 > bwW) { pts.length -= 2; last = s; continue; }
          }
          const took = isQ && !pls && !fan && (s.shadowOf || m.type === 'stop' && !m.wall) ? past => { stopTook(m.id, src.id, w * (qIn - past) * lmw); took2(past); } : past => took2(past), took2 = past => { if (isQ && qIn > past) ended(m, w, qIn - past); }, qIn = qShare ?? 1;
          // light that went round an element has a hole in its middle: a round stop whose opening
          // lies inside the hole lets none of it through; only what passes outside the stop's
          // outer edge goes on, and if that is next to nothing the branch ends here
          // (told by its shade, below, where it has one)
          if (isQ && hole > 0 && !shade && m.shape === 'round' && !m.slits) {
            const d = Math.abs(ly - (m.offset || 0)), bwS = beamAt(qr, qi, nCur, nm, m2Env(src)).w;
            if (m.aperture / 2 + d <= hole) {
              const out = 1 - apertureShare({ semi: m.outer / 2 }, ly - (m.offset || 0), 1, bwS, bwS);
              if (out * qShare <= SPLIT_MIN * cutQ) { took(0); pts.length -= 2; break; }
              qShare *= out;
            }
          }
          // The beam's power past the stop: the share of its Gaussian that lands where the stop is open (its opening, and
          // past its plate), as a lens's rim takes its share. Its field has the stop as a mask and loses the same there;
          // without this the beam carried all its power on, and a photodiode behind an iris narrower than the beam read
          // the whole of it while the rays drawn stopped at the blades.
          if (isQ && !pls && (s.solid || !(hole > 0 && !shade))) {
            // (a stop tipped or rolled: the beam met on its turned face, so a knife edge rolled level cuts a beam above or below it)
            // of the light still in it: what a stop before this one took is gone, its shadow carried on with the beam
            const bwI = beamAt(qr, qi, nCur, nm, m2Env(src)).w, was = shade, S = s.solid;
            let through;
            if (S) {
              // (a solid met in planes: each one's shadow is all of the solid the light has met so far, and stands for those before it)
              const way = [dx, dy, uz || 0], at = [px, py, zh], of = cutBy(s), again = shade && shade.cuts.some(c => c.solid === S);
              const base = again ? { ...shade, cuts: shade.cuts.filter(c => c.solid !== S), S: null } : shadeAgain(shade, q => q === of, way, at, bwI), S0 = shadeS(again ? shade : base);
              shade = shadeWith(base, { ...cutLit(beamCut(s, px, py, zh, dx, dy, uz, anyZ, false, tall(0)), bwI, dx, dy), of, at, solid: S }, way, par);
              through = S0 > 0 ? Math.min(1, shadeS(shade) / S0) : 1; S.kept *= through;      // (from a beam a mask has left dark already it takes nothing)
            } else if (s.shadowOf) { through = beamShare(s, px, py, zh, dx, dy, uz, bwI, anyZ, shade, tall(0)); if (through < 1 && !s.outline) shade = shaded(shade, beamCut(s, px, py, zh, dx, dy, uz, anyZ, false, tall(0)), bwI, px, py, zh, dx, dy, uz, par, s); }
            else [through, shade] = cutThrough(s, px, py, zh, dx, dy, uz, bwI, anyZ, nm * 1e-6, shade, par, tall(0));
            // (light that went round a part, and next to none of it through here: it ends)
            if (hole > 0 && was && through * qShare <= SPLIT_MIN * cutQ) { took(0); pts.length -= 2; break; }
            qShare *= through; cutQ *= through;          // (however little: a slit's is small, and its light is all the bench has)
            // (shut, the beam ends on the plate, the millionths of it beyond the plate's own rim with it; a plate smaller than
            // the beam still has light round it. An opening the Gaussian misses may yet pass the field's light: that goes on)
            if (m.type === 'stop' && !m.wall && m.shape !== 'knife' && m.shape !== 'disc' && !(m.aperture > 0) && through < 1e-4) { took(0); pts.length -= 2; break; }
            // a box's wall with no hole where the beam lands takes it all: the beam ends there, as its rays do (and an
            // object's shadow over the whole beam)
            if ((m.wall || s.shadowOf) && (S ? S.kept : through) <= SPLIT_MIN) { took(0); pts.length -= 2; break; }
          }
          took(qShare);
          if (s.solid) { if (s.solid.done > -1e9) bounce--; s.solid.done = s.depth; }      // (one solid is one part met, in however many planes)
          // an object's shadow: its mask is told by its edge alone (the distance to it, maskMargin), as a cut's is
          if (s.shadowOf) { if (s.outline) { skipEl = s.shadowOf; shade = shaded(shade, beamCut(s, px, py, zh, dx, dy, uz, anyZ, false, tall(0)), beamAt(qr, qi, nCur, nm, m2Env(src)).w, px, py, zh, dx, dy, uz, par, s); } evt = passEv(); pts.length -= 2; last = s; continue; }
          // (a wall's mask is told as the hole nearest the beam: a round opening there, across the plate (o) and up it
          // (ov, from the plate's centre, where the field's samples are measured from), for the field's sampling)
          const near = m.wall ? m.wall.holes.reduce((b, q) => (!b || Math.hypot(q[0] - ly, q[1] - hS) < Math.hypot(b[0] - ly, b[1] - hS) ? q : b), null) || [ly, hS, 1e-3] : null;
          evt = Object.assign(passEv(), { mask: near ? { shape: 'round', a: near[2], o: near[0], ov: near[1], h: 0, side: 1, b: m.wall.len / 2, ext: near[2], slits: false }
            : { shape: m.shape, a: m.aperture / 2, o: m.offset, h: m.height / 2, side: m.side, b: m.outer / 2, ext: stopExtent(m), slits: stopSlitLike(m) } });
          pts.length -= 2; last = s; continue;
        }
        if (s.kind === 'mask') {
          // An amplitude and phase mask. Rays take its amplitude and its delay, and bend by
          // the delay's slope in the plane, as a grating or a lens would bend them; the
          // beam's pilot takes the lens its curvature makes.
          const lam = nm * 1e-6, hh = 1e-4;
          // a mask rolled about its axis: its pattern turned with it (see maskOf)
          const mf = maskOf(s);
          const f0 = mf(ly, hS, lam), fp = mf(ly + hh, hS, lam), fm = mf(ly - hh, hS, lam);
          // a jump across the tiny step is an edge in the phase (a binary grating's step), a line
          // of no width that bends nothing: only a smooth delay has a slope and a curvature. A
          // jump of whole waves is no jump at all (a blazed grating's or a kinoform's reset, as an
          // SLM writes them), so the differences are taken modulo whole waves.
          const wrap = d => d - Math.round(d), dp = wrap(fp[1] - f0[1]), dm = wrap(f0[1] - fm[1]);
          // smooth where the slope does not jump across the step (a steep lens is smooth; a step is not)
          const smooth = Math.abs(dp) < 0.45 && Math.abs(dm) < 0.45 && Math.abs(dp - dm) < 0.05;
          const A = f0[0];
          let slope = smooth ? (dp + dm) / (2 * hh) * lam : 0;
          // on a vortex's core (a fork hologram's, where the reference ray usually crosses it)
          // the slope is the mean of those just round it: the vortex's cancel, the carrier's stay
          if (!smooth) slope = maskMeanSlope(s.maskFn, ly, lam) * lam;
          // and up and down by its slope that way, off the plane (a smooth delay's only: on a
          // vortex's core the delay either side differs by half a turn whichever way it is
          // crossed, which is no slope, so there it is the mean of those just round it too)
          let slopeV = 0;
          if (anyZ) {
            const fu = mf(ly, hS + hh, lam), fd = mf(ly, hS - hh, lam), du = wrap(fu[1] - f0[1]), dd = wrap(f0[1] - fd[1]);
            if (!smooth) slopeV = maskMeanSlope(mf, ly, lam, hS, true, s.maskFn.cell) * lam;
            else if (Math.abs(du) < 0.45 && Math.abs(dd) < 0.45 && Math.abs(du - dd) < 0.05) slopeV = (du + dd) / (2 * hh) * lam;
          }
          // A beam wider than the mask's detail (a grating's lines, a diffuser's grain) is not bent
          // by the slope its own ray happens to cross, nor focused by the curvature there: it takes
          // the mean slope over its footprint, which is where the light it sends on is centred, and
          // the trend of the slope across it (see maskBeamFit). A lens, where the two agree, is left
          // exactly as it was.
          let curv = smooth ? (dp - dm) / (hh * hh) * lam : 0, fit = null, bwM = 0;
          if (isQ) {
            const bw = beamAt(qr, qi, nCur, nm, m2Env(src));
            bwM = bw ? bw.w : 0;
            fit = bw && bw.w > 0 ? maskBeamFit(mf, ly, hS, bw.w / (Math.abs(cosd) || 1), bw.w, lam) : null;
            if (fit) { slope = fit.gu * lam; if (anyZ) slopeV = fit.gv * lam; curv = fit.cu * lam; }
          }
          if (isQ) {
            // in a medium the delay's curvature bends the light by 1/n of it, as the rays' slope
            // does: a mask inside water or glass focuses at its focal length there
            const cN = curv / nCur;
            evt = Object.assign(passEv(), { C: cN, mode: 'M' });
            if (fit) evt.mfit = fit;
            const dr = cN * qr + 1, di = cN * qi, den = dr * dr + di * di;
            const nr = (qr * dr + qi * di) / den, ni = (qi * dr - qr * di) / den;
            qr = nr; qi = ni;
          }
          // the reference ray is not light: the field takes the mask's amplitude sample by
          // sample, so a mask dark where the reference crosses it (an annulus) still passes a field. The beam it stands
          // for loses what the mask takes out of it: the mean of A^2 over its Gaussian there, as a stop's opening cuts it
          if (isQ) {
            let through;
            [through, shade] = cutThrough(s, px, py, zh, dx, dy, uz, bwM, anyZ, lam, shade, par, tall(0));
            qShare *= through; cutQ *= Math.min(1, through);
            if (s.maskFn.constA === 0) { ended(s.el, w); evt = null; pts.length -= 2; break; }          // black all over: the beam ends on it
          } else { sr *= A; si *= A; pr *= A; pi *= A; }
          ws = sr * sr + si * si; wp = pr * pr + pi * pi; w = ws + wp;
          opl += f0[1] * lam;
          if (w < floorOf(fo) && !chief) { countDrop(bn, chief, pls || fan); break; }
          if (ldz || slopeV) {
            const ty = ldy + slope / nCur, tz = ldz + slopeV / nCur, r = 1 - ty * ty - tz * tz;
            if (r <= 0) break;                             // bent past grazing: it does not propagate
            const tx = (ldx < 0 ? -1 : 1) * Math.sqrt(r);
            [dx, dy] = toWorldDir(s.f, tx, ty); uz = tz;
          } else if (slope !== 0) {
            const ty = ldy + slope / nCur;
            if (Math.abs(ty) >= 1) break;                  // bent past grazing: it does not propagate
            const tx = (ldx < 0 ? -1 : 1) * Math.sqrt(1 - ty * ty);
            [dx, dy] = toWorldDir(s.f, tx, ty);
          } else pts.length -= 2;
          if (isQ) evt.dOut = [dx, dy];
          last = s;
          continue;
        }
        if (s.kind === 'jones' && (s.el.type === 'faraday' || s.el.type === 'isolator' || s.el.mod)) {
          const M = rollJones(s.el.mod ? modJonesM(s.el, nm) : jonesAt(s.el, ldx > 0, par ? -1 : 1), jonesRoll(s.el, ldx, par));
          if (isQ) { evt = passEv(); evt.jm = M; }
          const np = [cmul(M[0][0], [pr, pi]), cmul(M[0][1], [sr, si])], ns = [cmul(M[1][0], [pr, pi]), cmul(M[1][1], [sr, si])];
          pr = np[0][0] + np[1][0]; pi = np[0][1] + np[1][1]; sr = ns[0][0] + ns[1][0]; si = ns[0][1] + ns[1][1];
          ws = sr * sr + si * si; wp = pr * pr + pi * pi; w = ws + wp;
          ended(s.el, wAt - w);
          if (w < floorOf(fo) && !chief) { countDrop(bn, chief, pls || fan); break; }
          pts.length -= 2;
          last = s;
          continue;
        }
        if (s.kind === 'jones') {
          const phiR = jonesRoll(s.el, ldx, par);
          if (isQ) { evt = passEv(); evt.jm = rollJones(jonesOf(s.el), phiR); }
          const el = s.el;
          // a plate rolled about its axis turns its own axis with it
          const th = el.axis * deg + phiR, c = Math.cos(th), sn = Math.sin(th);
          let a11, a12r = 0, a12i = 0, a22r, a22i = 0, a11i = 0;
          if (el.type === 'polariser') {
            // project onto the transmission axis
            const er = pr * c + sr * sn, ei = pi * c + si * sn;
            pr = er * c; pi = ei * c; sr = er * sn; si = ei * sn;
          } else {
            const d = 2 * Math.PI * el.retard;
            const er = Math.cos(d), ei = Math.sin(d);
            const cc = c * c, ss = sn * sn, cs = c * sn;
            const j11r = cc + ss * er, j11i = ss * ei;
            const j22r = ss + cc * er, j22i = cc * ei;
            const j12r = cs * (1 - er), j12i = -cs * ei;
            const npr = j11r * pr - j11i * pi + j12r * sr - j12i * si;
            const npi = j11r * pi + j11i * pr + j12r * si + j12i * sr;
            const nsr = j12r * pr - j12i * pi + j22r * sr - j22i * si;
            const nsi = j12r * pi + j12i * pr + j22r * si + j22i * sr;
            pr = npr; pi = npi; sr = nsr; si = nsi;
          }
          ws = sr * sr + si * si; wp = pr * pr + pi * pi; w = ws + wp;
          ended(s.el, wAt - w);
          if (w < floorOf(fo) && !chief) { countDrop(bn, chief, pls || fan); break; }
          pts.length -= 2;             // no kink in the drawn ray
          last = s;
          continue;
        }
        if (s.kind === 'nlc') {
          // a nonlinear crystal: the beam's reference ray notes the light along the crystal's
          // axis, its beam and where it crosses, for the harmonic launched after the trace; the
          // light along the axis leaves with what the harmonic took from it
          // (rolled about the beam, its axis turns with it: at th from p in the light's frame)
          const ax = s.el.axis === 'p', k = s.el.id + '|' + src.id + '|' + nm + '|' + (pol || 0);
          const phiR = jonesRoll(s.el, ldx, par), th = (ax ? 0 : Math.PI / 2) + phiR, ac = phiR ? Math.cos(th) : +ax, as = phiR ? Math.sin(th) : +!ax;
          const er = pr * ac + sr * as, ei = pi * ac + si * as;          // the field along the axis
          if (isQ && w > 0 && !src.shg) {
            const Pw = w * qShare * Math.max(0, lmw) * 1e-3, share = (er * er + ei * ei) / w;
            nlcHits.push({ id: s.el.id, k, src: src.id, nm, fo, P: Pw * share, Pin: Pw, q: [qr, qi], n: nCur, x: px, y: py, dir: [dx, dy], bench: bn, phiR, cth: Math.abs(cosd) });
            if (anyZ) { nlcHits[nlcHits.length - 1].z = zh; nlcPend = { H: nlcHits[nlcHits.length - 1], el: s.el.id }; }
          }
          const c = src.shg ? 0 : nlcConv.get(k) || 0, f = Math.sqrt(Math.max(0, 1 - c)), g = 1 - f;
          pr -= g * er * ac; pi -= g * ei * ac; sr -= g * er * as; si -= g * ei * as;
          if (isQ) { evt = passEv(); if (c > 0) evt.jm = rollJones(ax ? [[[f, 0], [0, 0]], [[0, 0], [1, 0]]] : [[[1, 0], [0, 0]], [[0, 0], [f, 0]]], phiR); }
          ws = sr * sr + si * si; wp = pr * pr + pi * pi; w = ws + wp;
          if (w < floorOf(fo) && !chief) { countDrop(bn, chief, pls || fan); break; }
          pts.length -= 2;
          last = s;
          continue;
        }
        if (s.kind === 'cell') {
          // an atomic vapour cell: its lines' absorption and index at this light's frequency,
          // slice by slice, saturated by its own beam and by the others crossing it (see
          // cellPlan). A beam's reference ray notes where it crosses, how wide, which way and
          // how intense, for the next pass; it takes the beam's mean transmission and the
          // phase on its axis, and hands the field the rest, point by point, as a mask would.
          const nu = C_SI * 1e9 / nm + (fo || 0), ldir = [ldx, ldy], sec = 1 / Math.max(0.05, Math.abs(cosd));
          let bw = 0, Iw = 0, hit = null;   // (hit: this beam's record, which takes the share it gets through, T, for the 3D view's fluorescence)
          if (isQ && w > 0) {
            // a higher-order mode: the Gaussian it is built on, and its Hermite-Gauss sum for the shape
            const hm = isHigherMode(src), comps = hm ? srcModes(src)[0].c : null;
            bw = beamAt(qr, qi, nCur, nm, hm ? 1 : m2Env(src)).w;
            const Pw = w * qShare * Math.max(0, lmw) * 1e-3;
            if (bw > 0 && Pw > 0) { Iw = 2 * Pw / (Math.PI * (bw * 1e-3) ** 2); cellHits.push({ id: s.el.id, seg: bid, dir: ldir, sec, nu, I: Iw, P: Pw, w: bw, ly, src: src.id, comps, circ: circShares(pr, pi, sr, si, (par ? -1 : 1) * Math.sign(ldx || 1)) }); hit = cellHits[cellHits.length - 1]; }
          }
          if (cellPolar(s.el)) {
            // the two hands of circular light about the field, each through its own lines: the
            // cell turns and sorts polarisation (Faraday rotation, circular dichroism)
            const py = (par ? -1 : 1) * Math.sign(ldx || 1), plans = [1, -1].map(q => cellPlanFor(s.el, nu, ldir, src.id, q, sec));
            const hand = pl => {
              const c0 = evalPlan(pl, ly, 0);
              if (!isQ || !pl.varies) return { c0, T: c0.amp * c0.amp };
              const SR = pl.self || { w: bw, comps: null }, sw = SR.w;
              if (!(sw > 0)) return { c0, T: c0.amp * c0.amp };
              let num = 0, den = 0;
              const K = SR.comps ? 7 : 3, st = SR.comps ? 0.55 * sw * beamReach(SR) * 3 / 7 : 0.55 * sw;
              for (let a = -K; a <= K; a++) for (let b2 = -K; b2 <= K; b2++) { const g = beamShape(SR, a * st, b2 * st), r = evalPlan(pl, ly + a * st, b2 * st); num += g * r.amp * r.amp; den += g; }
              return { c0, T: num / den };
            };
            const [hp, hm] = plans.map(hand);
            if (hit) hit.T = hit.circ ? clamp(hit.circ[0] * hp.T + hit.circ[1] * hm.T, 0, 1) : 0.5 * (hp.T + hm.T);
            const tq = h2 => [Math.sqrt(h2.T) * Math.cos(h2.c0.ph), Math.sqrt(h2.T) * Math.sin(h2.c0.ph)];
            const M = cellJones(tq(hp), tq(hm), py);
            if (isQ) {
              evt = passEv(); evt.jm = M;
              if (plans.some(pl => pl.varies)) {
                // across the beam, what the two hands share: their mean transmission and phase against the centre's
                const T0 = 0.5 * (hp.T + hm.T), ph0 = 0.5 * (hp.c0.ph + hm.c0.ph);
                const sp = Object.create(s);
                sp.maskFn = (u, v) => { const a = evalPlan(plans[0], u, v), b = evalPlan(plans[1], u, v);
                  return [Math.sqrt(0.5 * (a.amp * a.amp + b.amp * b.amp) / Math.max(1e-300, T0)), (0.5 * (a.ph + b.ph) - ph0) / (2 * Math.PI)]; };
                Object.defineProperty(evt, 'surf', { value: sp, enumerable: false, configurable: true });
              }
            }
            const np = [cmul(M[0][0], [pr, pi]), cmul(M[0][1], [sr, si])], ns = [cmul(M[1][0], [pr, pi]), cmul(M[1][1], [sr, si])];
            pr = np[0][0] + np[1][0]; pi = np[0][1] + np[1][1]; sr = ns[0][0] + ns[1][0]; si = ns[0][1] + ns[1][1];
            ws = sr * sr + si * si; wp = pr * pr + pi * pi; w = ws + wp;
            ended(s.el, wAt - w);
            if (w < floorOf(fo) && !chief) { countDrop(bn, chief, pls || fan); break; }
            pts.length -= 2;
            last = s;
            continue;
          }
          const plan = cellPlanFor(s.el, nu, ldir, src.id, undefined, sec);
          let cr, ci;
          if (isQ) {
            const c0 = evalPlan(plan, ly, 0);
            const SR = plan.self || { w: bw, comps: null };
            let Tm = c0.amp * c0.amp, sw = SR.w;
            if (plan.varies && sw > 0) {
              // the power-weighted mean over the beam's profile: a Gaussian's on 7 x 7 points, a
              // higher-order mode's (wider, with nodes) on 15 x 15
              let num = 0, den = 0;
              const K = SR.comps ? 7 : 3, st = SR.comps ? 0.55 * sw * beamReach(SR) * 3 / 7 : 0.55 * sw;
              for (let a = -K; a <= K; a++) for (let b2 = -K; b2 <= K; b2++) {
                const du = a * st, dv = b2 * st, g = beamShape(SR, du, dv);
                const r = evalPlan(plan, ly + du, dv); num += g * r.amp * r.amp; den += g;
              }
              Tm = num / den;
              const sq = Math.sqrt(Tm), ph0 = c0.ph;
              evt = passEv();
              const sp = Object.create(s);
              sp.maskFn = (u, v) => { const r = evalPlan(plan, u, v); return [r.amp / sq, (r.ph - ph0) / (2 * Math.PI)]; };
              Object.defineProperty(evt, 'surf', { value: sp, enumerable: false, configurable: true });
            } else evt = passEv();
            if (hit) hit.T = Tm;
            cr = Math.sqrt(Tm) * Math.cos(c0.ph); ci = Math.sqrt(Tm) * Math.sin(c0.ph);
          } else {
            const r = evalPlan(plan, ly, 0);
            cr = r.amp * Math.cos(r.ph); ci = r.amp * Math.sin(r.ph);
          }
          [sr, si] = [sr * cr - si * ci, sr * ci + si * cr]; [pr, pi] = [pr * cr - pi * ci, pr * ci + pi * cr];
          ws = sr * sr + si * si; wp = pr * pr + pi * pi; w = ws + wp;
          ended(s.el, wAt - w);
          if (w < floorOf(fo) && !chief) { countDrop(bn, chief, pls || fan); break; }
          pts.length -= 2;
          last = s;
          continue;
        }
        if (s.kind === 'gain' || (s.kind === 'filter' && !s.el.reflect)) {
          // a thin sheet that scales the power: the beam's reference ray carries it too, as its
          // Jones vector is the beam's amplitude
          const g = Math.sqrt(s.kind === 'gain' ? (src.vGain && src.vGain.has(s.el.id) ? src.vGain.get(s.el.id) : gainAt(s.el, nm)) : filterT(s.el, nm));   // (a lasing cavity's own light: its saturated gain)
          sr *= g; si *= g; pr *= g; pi *= g;
          ws = sr * sr + si * si; wp = pr * pr + pi * pi; w = ws + wp;
          if (isQ) evt = passEv();
          ended(s.el, wAt - w);
          if (w < floorOf(fo) && !chief) { countDrop(bn, chief, pls || fan); break; }
          pts.length -= 2;
          last = s;
          continue;
        }
        if (s.kind === 'grating') {
          const el = s.el, refl = el.mode === 'reflect', lam = nm * 1e-6;
          if (refl && cosd >= 0) { ended(s.el, w); break; }          // the back of a reflection grating
          // a grating tipped or rolled: its grooves turned with it. The light keeps its part along the
          // grooves, takes m lambda G on its part across them, and the rest along the normal (3D)
          let T3 = null;
          if (s.tilt) {
            const T = faceToLocal(s, 0, 1, 0), N = [nx, ny, nz], Gv = [N[1] * T[2] - N[2] * T[1], N[2] * T[0] - N[0] * T[2], N[0] * T[1] - N[1] * T[0]];
            const d = [ldx, ldy, ldz], [, qz] = tipFrame(s, lx, hS);
            T3 = { T, N, Gv, dt: vdot3(d, T), dg: vdot3(d, Gv), dn: vdot3(d, N), at: rollFrame(s, ly, qz)[0] };
          }
          const dIn = T3 ? T3.dt : ldy;
          const ords = el.type === 'aom' ? aomOrders(el, nm, dIn, nCur) : gratingOrders(el, nm, dIn, nCur);
          // a ray caught going back and forth through a grating or an AOM branches on every pass: past GRATING_PASSES
          // passes through it, it goes on in its strongest order alone
          const passes = passesOf(splitBy, el.id);
          const use = probe || passes >= GRATING_PASSES ? ords.slice().sort((a, b) => b.eff - a.eff).slice(0, 1) : ords;
          const sx0 = ldx < 0 ? -1 : 1, cIn = T3 ? Math.abs(T3.dn) : Math.abs(ldx);
          const whole = el._Frf && !probe && !pls && passes >= GRATING_PASSES ? 'u' : '';
          for (const [i, o] of use.entries()) {
            // an order too weak to matter is dropped, the beam's reference ray included, as a
            // weak reflection is: orders bouncing between a grating and a mirror multiply fast
            if (o.c || shareOf(fo) < 1) wroteAs(o.c ? mHz(fo + o.df) : fo + (o.df || 0), shareOf(fo) * o.eff);
            if (!probe && w * o.eff < floorOf(o.c ? mHz(fo + o.df) : fo + (o.df || 0))) { countDrop(bn, chief, pls || fan); continue; }
            // each order leaves along the grating equation, n sin(out) = n sin(in) + m lambda G,
            // reflected back across the normal or carried on through it
            // off the plane the light keeps its rise across the grooves (conical diffraction)
            const r = T3 ? 1 - o.ty * o.ty - T3.dg * T3.dg : 1 - o.ty * o.ty - ldz * ldz;
            if (r <= 0) continue;
            let tx = (refl ? -sx0 : sx0) * Math.sqrt(r), lo = 1, oz = ldz;
            let [odx, ody] = toWorldDir(s.f, tx / lo, o.ty / lo);
            if (T3) {
              const dn = (refl ? -1 : 1) * Math.sign(T3.dn || 1) * Math.sqrt(r), { T, N, Gv } = T3;
              const e = [0, 1, 2].map(k => o.ty * T[k] + T3.dg * Gv[k] + dn * N[k]);
              [odx, ody] = toWorldDir(s.f, e[0], e[1]); oz = e[2]; tx = dn;
            }
            const a = (refl ? -1 : 1) * Math.sqrt(probe ? 1 : o.eff);
            // the beam is stretched across by cos(out)/cos(in) in the bench plane
            const A = Math.abs(tx) / (cIn || 1);
            const ev = isQ ? withSurf({ el: el.id, kind: 'grating', semi: s.semi, ly, cth: cIn || 1, A, C: 0, D: 1 / A,
              n1: nCur, n2: nCur, mode: refl ? 'R' : 'T', order: o.c ? orderLines(el, o) / linesPerMm(el) : o.m, hx: px, hy: py, dIn: [dx, dy], dOut: [odx, ody], sn: [...toWorldDir(s.f, nx, ny), nz], ...cutTold }) : null;
            g3(ev, [odx, ody, oz / lo]);
            const f2 = o.c ? mHz(fo + o.df) : fo + (o.df || 0), c = o.c ? [o.c[0], -o.c[1]] : [1, 0];
            // the phase across the grooves that makes the order: m waves a line, as a path
            const gph = nm * 1e-6 * orderLines(el, o) * (T3 ? T3.at : ly);
            push({ qShare, cutQ, shade, px, py, dx: odx, dy: ody, sr: (sr * c[0] - si * c[1]) * a, si: (sr * c[1] + si * c[0]) * a, pr: (pr * c[0] - pi * c[1]) * a, pi: (pr * c[1] + pi * c[0]) * a, bn, fo: f2,
              bounce: bounce + 1, last: s, opl: opl + gph, nCur, aCur, gpl, gCur, id, chief, fan, pol, par: refl ? par ^ 1 : par,
              qr: chief ? qr * A * A : qr, qi: chief ? qi * A * A : qi, bid, evt: ev, fam: famAt(fam, f2), k, path: path + whole + 'g' + (o.c ? i : o.m) + '.' + bounce, splitBy: [...splitBy, el.id],
              probe, probeH, tag, wk: 0, ...(anyZ ? { zh, uz: oz / lo } : {}) });
          }
          if (probe) probeLast = { arms: probeLast.arms, way: probeLast.way, px, py, dx, dy, el: el.id, bent: true };
          break;                                                     // this ray ends here; its orders carry on
        }
        if (s.kind === 'screen') {
          // the detecting face points along +x: record rays arriving on it; those from behind pass, or stop on the back of a
          // screen that stops what it records
          if (cosd < 0) {
            if (pls) pulses[s.el.id].push({ y: ly, sr, si, pr, pi, opl, nm, src: id.slice(0, id.indexOf('::pulse')), j: +id.slice(id.indexOf('::pulse') + 7).split(':')[0], pol: +id.split(':').pop(), path, dly: ldy, n: nCur });
            // (scattered light is kept apart from the rays a face records: it is read as a field, with the cone it came in: engines/fibre-face.js)
            else if (src.vRays) (scHits[s.el.id] || (scHits[s.el.id] = [])).push({ k: vK, sid: src.id, x: px, y: py, z: zh, d: [dx, dy, uz || 0], J: [sr, si, pr, pi], opl, par, path });
            else if (!probe && !fan) screens[s.el.id].push({ y: ly, ...(anyZ ? { z: zh - zOf(s.el), dz: uz / Math.max(1e-12, Math.hypot(dx, dy)) } : {}), w, sr, si, pr, pi, opl, gpl, nm, id, sid: src.id, fam, k, path, dly: ldy, n: nCur, chief, qr, qi, back: best, ...(chief ? { mw: w * qShare * lmw } : {}) });
            if (s.el.absorb && !probe) { ended(s.el, w); break; }     // probe rays are not light; they measure the system
          } else if (s.el.type === 'screen' && s.el.absorb && !probe) { ended(s.el, w); break; }
          if (probe && s.el.absorb) { const at = [src.id, rayK, probeH].join('|'); probeScr.set(at, [...(probeScr.get(at) || []), { el: s.el.id, p: { src: src.id, k: rayK, h: probeH, x: px, y: py, dx, dy, last: probeLast, par } }]); }
          if (isQ) evt = passEv();
          pts.length -= 2;           // no kink in the drawn ray
          last = s;
          continue;
        }
        // a mirror notes the light arriving at its reflecting face, as a screen does, for its readouts
        if (s.kind === 'mirror' && cosd < 0 && screens[s.el.id]) {
          if (pls) pulses[s.el.id].push({ y: ly, sr, si, pr, pi, opl, nm, src: id.slice(0, id.indexOf('::pulse')), j: +id.slice(id.indexOf('::pulse') + 7).split(':')[0], pol: +id.split(':').pop(), path, dly: ldy, n: nCur });
          else if (!probe && !fan && !src.vRays) screens[s.el.id].push({ y: ly, ...(anyZ ? { z: zh - zOf(s.el), dz: uz / Math.max(1e-12, Math.hypot(dx, dy)) } : {}), w, sr, si, pr, pi, opl, gpl, nm, id, sid: src.id, fam, k, path, dly: ldy, n: nCur, chief, qr, qi, back: best, ...(chief ? { mw: w * qShare * lmw } : {}) });
        }
        // Off the plane, a surface's plane of incidence is tilted from the ray's frame (see
        // polFrame): the amplitudes are turned into its s and p for what follows, and each ray
        // leaving is turned back into its own frame. A crystal's faces keep the ray's frame.
        let sLoc = null;
        const fxL = [s.f.c, -s.f.s, 0];        // the bench's x in this surface's frame
        if ((ldz || nz) && !probe && (s.kind === 'mirror' || s.kind === 'filter' || s.kind === 'grid' || s.kind === 'refract' || s.kind === 'split')
          && (s.tilt || !(s.front && s.front.bire) && !(s.back && s.back.bire))) {
          const d = [ldx, ldy, ldz], sig = par ? -1 : 1, [S, P] = polFrame(d, sig, fxL);
          let a = [ny * ldz - nz * ldy, nz * ldx - nx * ldz, nx * ldy - ny * ldx];
          const la = Math.hypot(a[0], a[1], a[2]);
          if (la > 1e-12) {
            a = a.map(v => v / la);
            if (vdot3(a, S) < 0) a = a.map(v => -v);
            // (even where the two agree on the way in, the light leaving needs turning into its own frame)
            const c = vdot3(S, a), n = vdot3(P, a);
            sLoc = a;
            [sr, si, pr, pi] = turnJ([sr, si, pr, pi], c, n);
            ws = sr * sr + si * si; wp = pr * pr + pi * pi; w = ws + wp;
          }
        }
        // part of the power leaves on a reflected branch, traced later from the stack
        // Split the field between a reflected branch and what carries on.
        // s is the component out of the plane, p the one in it; in 2D they never mix
        // at a surface, so each keeps its own complex reflection coefficient.
        // a chirped mirror adds its GDD to what it reflects (about its source's centre)
        const reflExtra = s.kind === 'mirror' && s.el.gdd && cosd < 0 ? gddPath(s.el.gdd, nm, (pulseOf(src) || src).wavelength) : 0;
        // T: what the face passes, s and p, with its phase (core/face-pol.js); else √(1 - R), no phase
        const branch = (rsr, rsi, rpr, rpi, T) => {
          const brs = sr * rsr - si * rsi, bsi = sr * rsi + si * rsr;
          const bpr = pr * rpr - pi * rpi, bpi = pr * rpi + pi * rpr;
          const wr = brs * brs + bsi * bsi + bpr * bpr + bpi * bpi;
          const Rs = rsr * rsr + rsi * rsi, Rp = rpr * rpr + rpi * rpi;
          if (chief) { /* the beam follows the reflected branch too */ }
          // (a lasing cavity's light back at its output coupler: its reflection is the next round trip, where it began)
          const loopEnd = src.vLoop === s.el.id && bounce > 0;
          if (wr > 0 && !probe && !loopEnd) {
            if (wr >= floorOf(fo) && (ghosts || s.keep || s.kind !== 'refract' || Rs > 0.2 || Rp > 0.2)) {
              const rx = ldx - 2 * cosd * nx, ry = ldy - 2 * cosd * ny, rz = ldz - 2 * cosd * nz, rl = ldz || nz ? Math.hypot(rx, ry, rz) : 1;
              const [wdx, wdy] = toWorldDir(s.f, rx / rl, ry / rl);
              // off the plane: back out of the surface's polarisation frame into the reflected ray's
              let Jb = [brs, bsi, bpr, bpi];
              if (sLoc) Jb = fromSurfFrame(Jb, sLoc, [rx, ry, rz], par ? 1 : -1, fxL);
              push({ qShare, cutQ, shade, px, py, dx: wdx, dy: wdy, sr: Jb[0], si: Jb[1], pr: Jb[2], pi: Jb[3], bn, fo, ...(anyZ ? { zh, uz: rz / rl } : {}),
                bounce: bounce + 1, last: s, opl: opl + reflExtra, nCur, aCur, gpl, gCur, id, chief, fan, pol, par: par ^ 1,
                qr: qRf ? qRf[0] : qr, qi: qRf ? qRf[1] : qi, bid,
                // a weak reflection, followed only because ghosts are on: marked, for the field's cost
                evt: evR ? g3(Object.assign(evR, { dOut: [wdx, wdy] }, s.kind === 'refract' && !s.keep && Rs <= 0.2 && Rp <= 0.2 ? { ghost: true } : null), [wdx, wdy, ldz || nz ? rz / rl : 0]) : evR,
                fam, k, path: path + 'r' + bounce, tag, wk: 0,
                // light that went round an element keeps its hole off a plane mirror
                hole: s.kind === 'mirror' && !s.el.R ? hole : 0 });
            } else countDrop(bn, chief, pls || fan, wr >= floorOf(fo));
            if (!chief && wr > 0.005 * w) {   // brightness changes: start a new drawn segment
              // (a particle's scattered ray keeps its mark on each piece, as its last piece has it: drawn as scattered light, or not at all)
              if (!(src.vRays && !src.vRays[vK].draw)) rays.push({ pts: pts.slice(), zs: pts.zs && pts.zs.slice(0, pts.length >> 1), colour, w, src: src.id, bench: bn, rid: id, fam, ev: path, J: [sr, si, pr, pi], ...(src.vRays ? { sc: src.vRays[vK].draw } : {}) });
              pts.length = 0; pts.push(px, py);
            }
          }
          // what continues keeps the remaining energy, with no extra phase
          if (wr > 0) path += 't' + bounce;
          if (T) {
            const [tsr, tsi] = T.ts, [tpr, tpi] = T.tp;
            [sr, si, pr, pi] = [sr * tsr - si * tsi, sr * tsi + si * tsr, pr * tpr - pi * tpi, pr * tpi + pi * tpr];
          } else {
            const ts = Math.sqrt(Math.max(0, 1 - Rs)), tp = Math.sqrt(Math.max(0, 1 - Rp));
            sr *= ts; si *= ts; pr *= tp; pi *= tp;
          }
          ws = sr * sr + si * si; wp = pr * pr + pi * pi; w = ws + wp;
        };
        // tangential ABCD for this surface, q = (A q + B) / (C q + D): one for the light that
        // carries on through it and one for the light it reflects, so a partly reflecting
        // face sends each branch on with its own beam
        let qT = null, qRf = null, evT = null, evR = null, wentR = false;
        if (chief) {
          const abcd = (A, C, D, n2, mode, n1) => {
            const dr = C * qr + D, di = C * qi, nr = A * qr, ni = A * qi, den = dr * dr + di * di;
            const q = den > 0 ? [(nr * dr + ni * di) / den, (ni * dr - nr * di) / den] : [qr, qi];
            return { q, ev: Object.defineProperty({ el: s.el.id, kind: s.kind, semi: s.semi, ly, cth: Math.abs(cosd) || 1, A, C, D, back: (s.kind === 'mirror' || s.kind === 'filter' || s.kind === 'grid') && cosd >= 0,
              n1: n1 === undefined ? nCur : n1, n2, mode, hx: px, hy: py, dIn: [dx, dy], sn: [...toWorldDir(s.f, nx, ny), nz], ...cutTold }, 'surf', { value: s, enumerable: false }) };
          };
          const kap = lets ? lets.kap : kapIn(s, ly);
          const cth = Math.abs(cosd) || 1;
          // a face met out of the plane (tipped, off its middle's height, or by light that rises): see abcd3
          const F3 = (Math.abs(ldz) > 1e-12 || Math.abs(nz) > 1e-12) && !(s.odd && s.odd[0]) && !lets ? faceShape(s, px, py, hS, [nx, ny, nz]) : null;
          const back3 = cosd < 0 ? 1 : -1, r3 = F3 && abcd3(F3, [ldx, ldy, ldz], [ldx - 2 * cosd * nx, ldy - 2 * cosd * ny, ldz - 2 * cosd * nz], -2 * cth * back3, 0, 1, 1);
          const rf = r3 ? abcd(...r3, nCur, 'R') : abcd(1, -2 * (cosd < 0 ? kap : -kap) / cth, 1, nCur, 'R');   // a concave face focuses what it reflects
          let tr = abcd(1, 0, 1, nCur, 'T');
          if (s.kind === 'refract') {
            const goingBack0 = cosd > 0;
            const n1 = nOf(goingBack0 ? s.front : s.back, tag);
            const n2 = nOf(goingBack0 ? s.back : s.front, tag);
            const ci0 = Math.abs(cosd);
            const k0 = 1 - (n1 / n2) * (n1 / n2) * (1 - ci0 * ci0);
            if (k0 > 0) {
              const ct0 = Math.sqrt(k0);
              const kp = kap * (goingBack0 ? 1 : -1);
              // a diffractive face's own power on top, as its phase's curvature gives it
              const Pd = s.ph ? dpPower(s.ph, s.dm, nm * 1e-6) : 0;
              const mu = n1 / n2, kN = goingBack0 ? ct0 - mu * ci0 : mu * ci0 - ct0;
              const t3 = F3 && abcd3(F3, [ldx, ldy, ldz], [mu * ldx + kN * nx, mu * ldy + kN * ny, mu * ldz + kN * nz], (n1 * ci0 - n2 * ct0) * (goingBack0 ? 1 : -1), Pd, n1, n2);
              tr = t3 ? abcd(...t3, n2, 'T', n1) : abcd(ct0 / ci0, ((n1 * ci0 - n2 * ct0) * kp - Pd) / (n2 * ci0 * ct0), n1 * ci0 / (n2 * ct0), n2, 'T', n1);
            }
            // both media, so the field can work out each sample's own Fresnel coefficients
            rf.ev.nIn = tr.ev.nIn = n1; rf.ev.nOut = tr.ev.nOut = n2;
          }
          if (lets) { const sg = cosd > 0 ? 1 : -1; tr.ev.mfit = lets.fit(sg * (nCur - tr.ev.n2)); rf.ev.mfit = lets.fit(sg * 2 * nCur); }
          qT = tr.q; evT = tr.ev; qRf = rf.q; evR = rf.ev;
        }
        // what a reflecting sheet sends back, s and p: a mirror's reflectance (a metal one's by its
        // surface resistance), a filter's rejection, a film's two faces interfering, a wire grid's
        // pitch and wires (the field along its wires reflected, the other leaked a little)
        let Rms = 0, Rmp = 0, metalA = 1, mF = null;
        if (s.kind === 'filter') Rms = Rmp = 1 - filterT(s.el, nm);
        else if (s.kind === 'grid') { const G = gridCoef(s.el.grid, nm, cosd, Math.abs(((s.el.axis % 180) + 180) % 180 - 90) < 45); if (G.grating) rfNotes.add(s.el.id); const up = Math.abs(((s.el.axis % 180) + 180) % 180 - 90) >= 45; Rms = up ? G.Rpar : G.Rperp; Rmp = up ? G.Rperp : G.Rpar; }
        else if (s.kind === 'mirror' && s.el.film) { mF = filmAmps(s.el.film, Math.min(1, Math.abs(cosd)) || 1, nm); Rms = cabs2(mF.rs); Rmp = cabs2(mF.rp); }
        // a coated mirror: its layers' own amplitudes, s and p, at this angle and wavelength (core/mirror-coat.js)
        else if (s.kind === 'mirror' && mirrorCoated(s.el)) { mF = mirrorCoatAmps(s.el.coat, Math.min(1, Math.abs(cosd)) || 1, nm, cosd >= 0); Rms = cabs2(mF.rs); Rmp = cabs2(mF.rp); }
        else if (s.kind === 'mirror') { Rms = Rmp = s.el.reflect / 100; if (s.el.metal) metalA = Math.sqrt(metalR(s.el.metal, C_NM_GHZ / nm)); }
        const Rm = (Rms + Rmp) / 2;
        if ((s.kind === 'mirror' || s.kind === 'filter' || s.kind === 'grid') && probe) {
          // a probe is a measuring ray, not light: it follows whichever arm is stronger (said, where the other has a tenth of it or more)
          if (Rm >= 0.1 && Rm <= 0.9) tookArm(s.el, Rm >= 0.5);
          if (Rm >= 0.5) {
            if (cosd >= 0) break;
            ldx -= 2 * cosd * nx; ldy -= 2 * cosd * ny; ldz -= 2 * cosd * nz;
            wentR = true;
          }
        } else if (s.kind === 'mirror' || s.kind === 'filter' || s.kind === 'grid') {
          // a reflective filter (a dichroic) is a partial mirror whose reflectance is what it rejects
          // A mirror turns the field over from its coated face: half a wave. From behind, a
          // partial mirror reflects the other way up, as a lossless one must (Stokes: t t' - r r'
          // = 1). With the same sign both ways a cavity would not conserve energy, and its
          // reflected light would not cancel on resonance.
          const sg = cosd >= 0 ? 1 : -1, as = sg * Math.sqrt(Rms) * metalA, ap = sg * Math.sqrt(Rmp) * metalA;
          if (mF) {
            // its coating's own reflection and transmission; an opaque metal film passes nothing worth following, and from behind
            // the light is stopped at its ground back
            if (cosd >= 0 && coatOpaque(s.el.coat, nm)) { ended(s.el, w); break; }
            branch(mF.rs[0], mF.rs[1], mF.rp[0], mF.rp[1], { ts: mF.ts, tp: mF.tp });
            if (coatOpaque(s.el.coat, nm)) break;
          } else if (Rms >= 1 && Rmp >= 1) {
            if (cosd >= 0 && s.kind === 'mirror' && !s.el.film) { ended(s.el, w); break; }           // back of a full mirror absorbs
            ldx -= 2 * cosd * nx; ldy -= 2 * cosd * ny; ldz -= 2 * cosd * nz;
            wentR = true;
            opl += reflExtra;
            sr = -sr * metalA; si = -si * metalA; pr = -pr * metalA; pi = -pi * metalA;
            if (metalA !== 1) { ws = sr * sr + si * si; wp = pr * pr + pi * pi; w = ws + wp; }
          } else if (Rms > 0 || Rmp > 0 || (s.kind === 'mirror' && s.el.transmit != null)) {
            // a mirror that absorbs: what it passes set apart from what it reflects, the rest lost
            const tA = s.kind === 'mirror' && s.el.transmit != null && !s.el.film ? Math.sqrt(s.el.transmit / 100) : null;
            branch(as, 0, ap, 0, tA === null ? undefined : { ts: [tA, 0], tp: [tA, 0] });
          }
        } else {
          const goingBack = cosd > 0;
          // Entering a crystal: its two polarisations go their own ways from here, so the ray
          // splits. The p part starts again a hair before this face and meets it as p alone;
          // this one carries on as s alone. The beam tree splits the same way.
          const mInto = goingBack ? s.back : s.front, mFrom = goingBack ? s.front : s.back;
          // A crystal tipped or rolled out of the plane: its optic axis turned with it (in this
          // face's frame), and the light split along its own two polarisations, not s and p: the
          // ordinary one across the axis and the wave normal, the extraordinary one at right angles.
          const tc = s.tilt && (mInto.bire || mFrom.bire);
          const axisL = m => { const c = bireAxis(m), [a, b] = faceFrame(s, c[0], c[1], false); return faceToLocal(s, a, b, c[2]); };
          const angTo = (m, d) => { const c = axisL(m), l = Math.hypot(d[0], d[1], d[2]); return Math.acos(clamp(vdot3(c, d) / l, -1, 1)); };
          if (tc && mInto.bire && !tag && !probe) {
            const d = [ldx, ldy, ldz], sig = par ? -1 : 1, c = axisL(mInto);
            const [S, P] = sLoc ? [sLoc, [sig * (d[1] * sLoc[2] - d[2] * sLoc[1]), sig * (d[2] * sLoc[0] - d[0] * sLoc[2]), sig * (d[0] * sLoc[1] - d[1] * sLoc[0])]] : polFrame(d, sig, fxL);
            let o = [d[1] * c[2] - d[2] * c[1], d[2] * c[0] - d[0] * c[2], d[0] * c[1] - d[1] * c[0]];
            const lo = Math.hypot(...o);
            if (lo < 1e-9) tag = mInto.ePol === 's' ? 'p' : 's';          // along the axis: all of it ordinary
            else {
              o = o.map(v => v / lo);
              const e = [d[1] * o[2] - d[2] * o[1], d[2] * o[0] - d[0] * o[2], d[0] * o[1] - d[1] * o[0]];
              // each part's amplitude along its own polarisation, and that as s and p of the frame here
              const part = u => { const a = vdot3(S, u), b = vdot3(P, u), re = sr * a + pr * b, im = si * a + pi * b; return [re * a, im * a, re * b, im * b, re * re + im * im]; };
              const Jo = part(o), Je = part(e), oTag = mInto.ePol === 's' ? 'p' : 's';
              if (Jo[4] > 1e-12 * w && Je[4] > 1e-12 * w) {
                const back = 1e-5, Jb = sLoc ? fromSurfFrame(Je.slice(0, 4), sLoc, d, sig, fxL) : Je;
                push({ qShare, cutQ, shade, facet: onFacet && { s: onFacet.s, cut: 1 }, px: px - dx * back, py: py - dy * back, dx, dy, sr: Jb[0], si: Jb[1], pr: Jb[2], pi: Jb[3], bounce, last: null, bn, fo,
                  opl: opl - nCur * back, nCur, aCur, gpl: gpl - gCur * back, gCur, id, chief, fan, pol, par, qr: chief ? qr - back : qr, qi, bid,
                  evt: isQ ? passEv() : evt, fam, k: rayK, path: path + 'e', tag: mInto.ePol, wk: 0 });
                [sr, si, pr, pi] = Jo; tag = oTag;
              } else if (Je[4] > Jo[4]) { [sr, si, pr, pi] = Je; tag = mInto.ePol; }
              else { [sr, si, pr, pi] = Jo; tag = oTag; }
              ws = sr * sr + si * si; wp = pr * pr + pi * pi; w = ws + wp;
            }
          } else if (mInto.bire && !tag && !probe && ws > 1e-12 * w && wp > 1e-12 * w) {
            const back = 1e-5;
            push({ qShare, cutQ, shade, facet: onFacet && { s: onFacet.s, cut: 1 }, px: px - dx * back, py: py - dy * back, dx, dy, sr: 0, si: 0, pr, pi, bounce, last: null, bn, fo,
              opl: opl - nCur * back, nCur, aCur, gpl: gpl - gCur * back, gCur, id, chief, fan, pol, par, qr: chief ? qr - back : qr, qi, bid,
              evt: isQ ? passEv() : evt, fam, k: rayK, path: path + 'e', tag: 'p', wk: 0 });
            pr = 0; pi = 0; wp = 0; w = ws;
            tag = 's';
          } else if (mInto.bire && !tag) {
            tag = wp > ws ? 'p' : 's';          // already one polarisation: it goes that one's way
          }
          if (tag && chief && qT && mInto.bire && !(goingBack ? s.front : s.back).bire) {
            // the reference ray's matrices above were worked out before it knew its polarisation
            const n1t = nOf(goingBack ? s.front : s.back, tag), n2t = nOf(mInto, tag), ci0 = Math.abs(cosd);
            const k0 = 1 - (n1t / n2t) ** 2 * (1 - ci0 * ci0);
            if (k0 > 0) {
              const ct0 = Math.sqrt(k0), kp = kapIn(s, ly) * (goingBack ? 1 : -1);
              const A = ct0 / ci0, C = (n1t * ci0 - n2t * ct0) * kp / (n2t * ci0 * ct0), D = n1t * ci0 / (n2t * ct0);
              const dr = C * qr + D, di = C * qi, den = dr * dr + di * di;
              qT = [(A * qr * dr + A * qi * di) / den, (A * qi * dr - A * qr * di) / den];
              Object.assign(evT, { A, C, D, n2: n2t, nIn: n1t, nOut: n2t });
            }
          }
          const tnx = goingBack ? nx : -nx, tny = goingBack ? ny : -ny, tnz = goingBack ? nz : -nz;   // normal along the ray
          const ci = ldx * tnx + ldy * tny + ldz * tnz;
          // in a turned crystal, the extraordinary index at the wave normal's own angle to the axis:
          // on the way in, that of the light refracted (found by going round twice)
          const thFrom = tc && mFrom.bire && tag === mFrom.ePol ? angTo(mFrom, [ldx, ldy, ldz]) : undefined;
          // a face of a graded glass: its index where the ray meets the face
          // a coating that varies across the face (s.coatAt, a graded slab's matching layer): the one at this radius
          const grF = s.el && (s.el.graded || s.el.grin) && (mFrom.grad || mInto.grad), grR2 = grF || s.coatAt ? (L => L[0] * L[0] + L[1] * L[1])(grLocal(s, [px, py, anyZ ? zh : zOf(s.el)])) : 0;
          const n1 = nOf(mFrom, tag, thFrom) + (grF && mFrom.grad ? grDelta(mFrom.grad, grR2) : 0);
          let thInto;
          if (tc && mInto.bire && tag === mInto.ePol) for (let it = 0, nn = nOf(mInto, tag, Math.PI / 2); it < 3; it++) {
            const e = n1 / nn, kk = 1 - e * e * (1 - ci * ci); if (kk < 0) break;
            const q = e * ci - Math.sqrt(kk);
            thInto = angTo(mInto, [e * ldx - q * tnx, e * ldy - q * tny, e * ldz - q * tnz]); nn = nOf(mInto, tag, thInto);
          }
          const n2 = nOf(mInto, tag, thInto) + (grF && mInto.grad ? grDelta(mInto.grad, grR2) : 0);
          const eta = n1 / n2;
          const k = 1 - eta * eta * (1 - ci * ci);
          // the face's own amplitudes, reflected and passed (core/face-pol.js: the same numbers the field, the lens
          // designer and the RF designer take)
          let F = faceAmps(s.coatAt ? { coat: s.coatAt(Math.sqrt(grR2)) } : s, n1, n2, ci, nm);
          const total = F.tir;
          // a Gaussian beam (the chief ray carries it) passes what its whole footprint passes, each polarisation its own share
          if (chief && !total && !probe) F = beamFootprintT(s, F, n1, n2, nm, ly, anyZ ? zh - zOf(s.el) : 0, [ldx, ldy, ldz], [tnx, tny, tnz], qr, qi, nCur, tc || mFrom.bire || mInto.bire, sLoc, isQ && beams[bid] ? () => qUpEnd(beams, beams[bid]) : null);
          const rsr = F.rs[0], rsi = F.rs[1], rpr = F.rp[0], rpi = F.rp[1];
          if (probe && s.kind === 'split') tookArm(s.el, (s.Rs + s.Rp) / 2 >= 0.5);
          if (probe && s.kind === 'split' && (s.Rs + s.Rp) / 2 >= 0.5) {
            ldx -= 2 * cosd * nx; ldy -= 2 * cosd * ny; ldz -= 2 * cosd * nz;      // the probe takes the stronger arm
            wentR = true;
          } else if (total) {
            ldx -= 2 * ci * tnx; ldy -= 2 * ci * tny; ldz -= 2 * ci * tnz;
            wentR = true;
            const nsr = sr * rsr - si * rsi, nsi = sr * rsi + si * rsr;
            const npr = pr * rpr - pi * rpi, npi = pr * rpi + pi * rpr;
            sr = nsr; si = nsi; pr = npr; pi = npi;
          } else {
            branch(rsr, rsi, rpr, rpi, F);
            if (s.ph) {
              // a diffractive face: Snell's law with its phase's pull along it, and its path
              const D = dpPull(s, ...(s.tilt ? toLocal(s.ef, px, py) : [lx, ly]), hS, nm * 1e-6), o = [0, 0, 0];
              if (!dpBend([ldx, ldy, ldz], [tnx, tny, tnz], n1, n2, D.G, o)) { countDrop(bn, chief, pls || fan); break; }
              [ldx, ldy, ldz] = o; opl += D.path;
            } else {
              const q = eta * ci - Math.sqrt(k);
              ldx = eta * ldx - q * tnx; ldy = eta * ldy - q * tny; ldz = eta * ldz - q * tnz;
            }
            nCur = n2;               // the ray is now travelling in the second medium
            // into a graded glass, the ray curves from here (see grStep); out of one, no longer
            gr = grF && mInto.grad ? grInto(s, mInto, nOf(mInto, tag), isQ, nm) : null;
            gCur = ngOf(goingBack ? s.back : s.front, tag, thInto);
            aCur = gr && gr.aAt ? gr.aAt([px, py, anyZ ? zh : zOf(s.el)]) : absorbAt(goingBack ? s.back : s.front, nm);
            const mNow = goingBack ? s.back : s.front;
            if (!mNow.bire) tag = undefined;                     // out of the crystal
            else if (tc && tag === mNow.ePol) {
              // the energy leaves the wave normal in the plane of it and the axis (see walkOff)
              const l0 = Math.hypot(ldx, ldy, ldz), kv = [ldx / l0, ldy / l0, ldz / l0], c = axisL(mNow), ck = vdot3(c, kv);
              let u = [c[0] - ck * kv[0], c[1] - ck * kv[1], c[2] - ck * kv[2]];
              const lu = Math.hypot(...u), rho = lu > 1e-9 ? walkOff(mNow, nm, Math.acos(clamp(ck, -1, 1))) : 0;
              if (Math.abs(rho) > 1e-15) {
                u = u.map(v => v / lu);
                const [wx, wy] = toWorldDir(s.f, kv[0], kv[1]);
                wn = [wx, wy, kv[2]];
                [ldx, ldy, ldz] = kv.map((v, i) => Math.cos(rho) * v + Math.sin(rho) * u[i]);
              }
            } else if (mNow.walk && tag === mNow.ePol) {
              // the extraordinary ray's energy leaves its wave normal by the walk-off angle
              wk = walkOff(mNow, nm);
              const l0 = ldz ? Math.hypot(ldx, ldy, ldz) : Math.hypot(ldx, ldy), c = Math.cos(wk), sn = Math.sin(wk);
              [ldx, ldy] = [(ldx * c - ldy * sn) / l0, (ldx * sn + ldy * c) / l0]; ldz /= l0;
            }
          }
        }
        if (chief) { [qr, qi] = wentR ? qRf : qT; evt = wentR ? evR : evT; }
        // where the beam came into a graded glass, and its pilot there: its segment runs from here to where it leaves
        if (gr && gr.at === true) gr.at = { x: px, y: py, z: zh, qr, qi, opl };
        if (wentR) par ^= 1;
        if (w < floorOf(fo) && !chief) { countDrop(bn, chief, pls || fan); break; }
        if (sLoc) [sr, si, pr, pi] = fromSurfFrame([sr, si, pr, pi], sLoc, [ldx, ldy, ldz], par ? -1 : 1, fxL);
        if (ldz) { const l = Math.hypot(ldx, ldy, ldz); [dx, dy] = toWorldDir(s.f, ldx / l, ldy / l); uz = ldz / l; }
        else { const l = Math.hypot(ldx, ldy); [dx, dy] = toWorldDir(s.f, ldx / l, ldy / l); if (anyZ) uz = 0; }
        if (isQ && evt && evt.mode !== 'P') { evt.dOut = [dx, dy]; g3(evt, [dx, dy, uz || 0]); }
        // a doubling crystal's reference ray out into the air: where and which way, for its harmonic
        if (nlcPend && s.el && s.el.id === nlcPend.el && nCur < 1.01) { nlcPend.H.exit = { x: px, y: py, z: zh, d3: [dx, dy, uz || 0] }; nlcPend = null; }
        last = s;
      }
      if (bounce >= maxB) { limited++; if (!probe && isLight(chief, pls || fan)) tallyOf(bn).limited++; }
      if (probe && bounce >= maxB) probes.push({ src: src.id, k, h: probeH, x: px, y: py, dx, dy, last: probeLast, par });
      // (of a particle's scattered light: not its probes, nor the rays that only carry a figure, nor a ray stopped short of its part; sc 1 a ray of the
      // cone's cut by the bench plane, drawn in 2D too, sc 2 the rest of the cone, in 3D)
      // (one that ends on what takes its light, a mask's dark part or a crossed polariser, came there with the power its line set out with)
      const kept = w >= 0.75 * wLine;
      if (!chief && !src.vProbe && !(src.vRays && !src.vRays[vK].draw)) rays.push({ pts, zs: pts.zs && pts.zs.slice(0, pts.length >> 1), colour, ...(kept ? { w, J: [sr, si, pr, pi] } : { w: wLine, J: jLine }), src: src.id, bench: bn, rid: id, fam, ev: path, ...(src.vRays ? { sc: src.vRays[vK].draw } : {}) });
    }
    }
  }
  };
  runSources(project.elements);
  // The fibre network, from what reached its tips, and the light it sends back out of them
  lastTrace = { light: lightMode(), raySc, srcMw, srcPw, rays, screens, beams, blocked, touched, limited, truncated, dropped, emitted, emittedBy, blockedMw, blockedSrc, caught, rayN, absorbed, tally, systems: {}, pulses };
  let net = fibreNetCached();
  // on a second pass, what the tips sent out last pass, which already includes the light
  // that came back into them
  const vs = some && !some.has('') ? [] : tipCarry || tipSources(net);
  setVSRC(new Map(vs.map(v => [v.id, v])));
  if (vs.length) runSources(vs);
  // Behind a screen that ends the light there is none to measure, only what stands there: a probe stopped after one (by a
  // block, a wall) is taken as it was at the screen, and the others with it (a lamp's cone, k, too), so all have met the same parts
  for (const [, e] of probeSrcs) {
    const all = [...probeScr.values()].filter(L => L[0].p.src === e.id), out = q => probes.some(p => p.src === e.id && p.k === q.k && Math.sign(p.h) === Math.sign(q.h));
    const cut = all.find(L => !out(L[0].p)), scr = cut && cut[cut.length - 1].el, at = scr ? all.flatMap(L => L.filter(q => q.el === scr).slice(-1).map(q => q.p)) : [];
    if (at.filter(p => !p.k).length === 3) { for (let i = probes.length - 1; i >= 0; i--) if (probes[i].src === e.id) probes.splice(i, 1); probes.push(...at); }
  }
  // a probe stopped on its way leaves the tab without its first-order figures: the part that stopped it, for the Bench panel
  for (const [b, e] of probeSrcs) for (const hgt of [0, 1, -1]) {
    if (probes.some(p => p.src === e.id && !p.k && Math.sign(p.h) === hgt)) continue;
    const at = [...probeAt].find(([k, p]) => p.bent && k.startsWith(e.id) && Math.sign(+k.slice(e.id.length)) === hgt);
    if (at) { tallyOf(b).axisStop = at[1].el; break; }
  }
  lastTrace = { light: lightMode(), raySc, srcMw, srcPw, rays, screens, beams, blocked, touched, limited, truncated, dropped, emitted, emittedBy, blockedMw, blockedSrc, caught, rayN, absorbed,
    tally, systems: Object.fromEntries([...probeSrcs].map(([b, e]) => [b, firstOrder(probes.filter(p => p.src === e.id), e, beams)])), net, pulses };
  // Light the tips sent out may come back into a fibre (off a mirror into the same tip, or
  // across to another): the network again with it, so it reaches the photodiodes. If that
  // changes what the tips send out (light round a loop through free space), the bench is
  // traced again with the new launches, until they settle
  if (vs.length) {
    const net2 = fibreNetCached(), vs2 = tipSources(net2);
    const sig = L => L.map(v => v.id + ':' + v.power.toPrecision(6) + ':' + v.vJ.map(x => x.toFixed(6)).join(',')).join(';');
    if (sig(vs2) !== sig(vs) && tipPass < TIP_PASSES) {
      tipPass++; tipCarry = vs2;
      traceSceneRaw();
      return;
    }
    net = net2;
    lastTrace.net = net2;
  }
  // Lasers: a cavity with gain above threshold saturates it until the round trip is one. The
  // gain that holds is found from this trace; if it differs from what the trace used, the
  // bench is traced once more with it. Then each lasing cavity's output leaves as a beam.
  // Vapour cells likewise: the beams crossing each one, which burn holes for the beams going
  // the other way, are known after the trace; if they changed, trace once more with them.
  lastTrace.cells = cellHits;
  const hasGain = project.elements.some(e => e.type === 'gain'), hasCell = project.elements.some(e => e.type === 'cell');
  // Nonlinear crystals: each beam's harmonic from the light that reached it; what that takes
  // from the fundamental is only known now, so if it changed, trace again with it
  const nlcDone = nlcHits.map(H => Object.assign(H, { r: nlcConvert(getEl(H.id), H.P, H.nm, H.q, H.n, H.cth) }));
  lastTrace.nlc = nlcDone;
  if (!gainSatBusy && (hasGain || hasCell || gainSat.size || cellPumps.size || nlcHits.length || nlcConv.size)) {
    let again = false;
    const conv = new Map(nlcDone.map(H => [H.k, H.r.conv]));
    if (!(conv.size === nlcConv.size && [...conv].every(([k, v]) => nlcConv.has(k) && Math.abs(nlcConv.get(k) - v) <= 1e-9 + 1e-7 * v))) { setNlcConv(conv); again = true; }
    // (each cavity with gain: the polarisation it would lase in, from two probe rays round it)
    if (hasGain) { const PP = cavPolProbes(); if (PP) { for (const v of PP.srcs) VSRC.set(v.id, v); runSources(PP.srcs); for (const v of PP.srcs) VSRC.delete(v.id); PP.done(); } }
    const next = new Map();
    if (hasGain) for (const c of findCavities()) { const L = laserState(c); if (L && L.clamp) for (const [id, s] of L.clamp) next.set(id, s); }
    if (!(next.size === gainSat.size && [...next].every(([k, v]) => gainSat.has(k) && Math.abs(gainSat.get(k) - v) < 1e-6 * Math.abs(v)))) { setGainSat(next); again = true; }
    const pumps = new Map();
    for (const hh of cellHits) { if (!pumps.has(hh.id)) pumps.set(hh.id, []); pumps.get(hh.id).push({ dir: hh.dir, nu: hh.nu, I: hh.I, w: hh.w, ly: hh.ly, src: hh.src, comps: hh.comps, circ: hh.circ }); }
    const sig = m => [...m].map(([k, v]) => k + ':' + v.map(P => P.dir.map(q => q.toFixed(6)) + '/' + P.nu.toPrecision(12) + '/' + P.I.toPrecision(4) + '/' + P.w.toPrecision(4) + '/' + P.ly.toFixed(4) + '/' + P.src + (P.comps ? '/' + JSON.stringify(P.comps) : '') + (P.circ ? '/' + P.circ[0].toFixed(4) : '')).join(',')).join(';');
    if (sig(pumps) !== sig(cellPumps)) { cellPumps = pumps; setCellPlanMemo(new Map()); again = true; }
    if (again) { gainSatBusy = true; try { traceSceneRaw(); } finally { gainSatBusy = false; } return; }
  }
  // the harmonics, launched from their crystals
  if (nlcDone.some(H => H.r.P2 > 0)) {
    const shg = nlcSources(nlcDone);
    for (const v of shg) VSRC.set(v.id, v);
    runSources(shg);
    lastTrace = { light: lightMode(), raySc, srcMw, srcPw, rays, screens, beams, blocked, touched, limited, truncated, dropped, emitted, emittedBy, blockedMw, blockedSrc, caught, rayN, absorbed, tally, systems: lastTrace.systems, net: lastTrace.net, pulses, cells: cellHits, nlc: nlcDone };
  }
  if (hasGain) {
    // the tabs with a cavity whose gain is under threshold: its light is a seed's, drawn as one (ui/render.js powerTop)
    const cold = [...new Set(findCavities().filter(c => { const L = laserState(c); return L && !L.above; }).map(c => (getEl(c.surfaces[0]) || {}).bench))];
    const las = laserSources();
    if (las.length) {
      for (const v of las) VSRC.set(v.id, v);
      runSources(las);
      lastTrace = { light: lightMode(), raySc, srcMw, srcPw, rays, screens, beams, blocked, touched, limited, truncated, dropped, emitted, emittedBy, blockedMw, blockedSrc, caught, rayN, absorbed, tally, systems: lastTrace.systems, net, pulses, cells: cellHits, nlc: lastTrace.nlc };
      setCavCache(null);
    }
    lastTrace.cold = cold;
  }
  // Particles: the light each scatters, sent to the parts that catch it. A fan of probe rays one step out from each
  // particle says what the light meets first; then a cone to each of those parts is traced as rays of the driving laser
  {
    placeFromScreen();
    // a particle in a two-mirror cavity: the cavity's one-pass map, traced here (engines/scatter-pupil-map.js), for its
    // solve; no light of it is on the bench
    const PM = pmapLaunch();
    if (PM) { for (const v of PM.srcs) VSRC.set(v.id, v); runSources(PM.srcs); for (const v of PM.srcs) VSRC.delete(v.id); PM.done(); }
    const t0 = performance.now(), SL = scatterLaunch(surfsBy);
    if (SL) {
      // (ms: where the time went, for the tests and the report)
      const t1 = performance.now(), probe = list => { for (const v of list) VSRC.set(v.id, v); runSources(list); for (const v of list) VSRC.delete(v.id); };
      probe(SL.probes);
      const t2 = performance.now(), cones = SL.cones(), t3 = performance.now();
      for (const v of cones) VSRC.set(v.id, v);
      runSources(cones.filter(v => !v.scat.wave));
      const t4 = performance.now();
      runSources(cones.filter(v => v.scat.wave));
      lastTrace.scat = SL.report(scHits);
      if (lastTrace.scat.loads) lastTrace.cavLoad = lastTrace.scat.loads;
      lastTrace.scat.ms = { prep: t1 - t0, probe: t2 - t1, build: t3 - t2, cones: t4 - t3, waves: performance.now() - t4 };
    }
  }
  afterTrace();
}
export function afterTrace() {
  if (traceWay.only) return;                   // (some of the light only, for a reading: not the bench as anyone sees it)
  // when the set of cavities changes, the panels that show them are rebuilt
  if (!TEST_MODE && !IN_WORKER && typeof findCavities === 'function') {
    const sig = findCavities().map(c => c.id).join('/');
    if (sig !== cavPanelSig) { cavPanelSig = sig; setTimeout(() => hooks.renderPanelsRound(), 0); }
    // a bench with cavities keeps their steady states current
    if (sig) setTimeout(() => { if (findCavities().some(c => { const S = cavSolved.get(c.id); return !S || S.trace !== lastTrace; })) hooks.cavityLater(); }, 0);
    // and one with none any more has no use for one still being worked out
    else hooks.cavityLater();
  }
}
let cavPanelSig = '';
let gainSatBusy = false;
export let cellPumps = new Map();           // cell id -> the beams crossing it last trace: { dir, nu, I }

/* The system a source sees, from three probe rays sent in parallel to it (each tab's first source). None where they met
   nothing that bends light. */
const BENDS = new Set(['refract', 'mirror', 'grating', 'mask']);
/* a part that focuses the bench plane and the plane across it at different lengths: a cylinder, or a lens or curved mirror
   the light meets off its axis (2° or more: the two then part by about 0.1%). Its id, or null */
function skewPower(el, dx, dy) {
  if (el.type !== 'lens' && !((el.type === 'mirror' || el.type === 'grating') && el.R)) return null;
  return el.cyl || Math.abs(toLocalDir(frame(el), dx, dy)[0]) < Math.cos(2 * deg) ? el.id : null;
}
/* what a probe has met so far (p: probeLast) and surface s (null: a part's plain side, el) now, where it met it, or the
   opening of it that it went through: the surface, the place, across the probe there and, for the middle probe, openAcross */
function metBy(p, s, X, Y, Z, dx, dy, uz, anyZ, h, el) {
  const face = s && s.open && s.el.type === 'stop' ? Object.assign(Object.create(s), { maskMargin: s.el.wall ? bxWallMargin(s.el) : stopMargin(s.el) }) : s;
  let open = h || !s || s.mesh ? null : openAcross(face, X, Y, Z, dx, dy, uz, anyZ);
  // (a face of lenslets: the light one lens of it takes is that of its own cell)
  if (open && s.tile) {
    const T = s.tile, y = toLocal(s.f, X, Y)[1], u = y - T.p * lensletAt(T, y), k = toLocalDir(s.f, -dy, dx)[1], [a, b] = [(-T.p / 2 - u) / k, (T.p / 2 - u) / k];
    open = [Math.max(open[0], Math.min(a, b)), Math.min(open[1], Math.max(a, b))];
  }
  return { ...p, way: [...(p && p.way || []), { of: s ? cutBy(s) : el, at: [X, Y], L: [-dy, dx], open }] };
}
/* how far a surface lets light through on either side of a ray that meets it, across the ray in the bench plane: [to its
   right, to its left] in mm, null where it lets none of it through there */
function openAcross(s, X, Y, Z, dx, dy, uz, anyZ) {
  const { edge } = beamCut(s, X, Y, Z, dx, dy, uz, anyZ, false), out = [];
  if (!(edge(0, 0) > 0)) return null;
  for (const side of [-1, 1]) {
    let x = 0;
    for (let i = 0; i < 60 && x < 1e4; i++) { const e = edge(side * x, 0); if (!(e > 1e-7)) break; x += Math.min(e, 1e4); }
    out.push(side * x);
  }
  return out;
}
/* the width of a source's light, across it in the bench plane, that every opening on its way lets through: how far apart the
   probes are at each says how wide the light is there */
function openWidth(axis, up, D) {
  let lo = -D / 2, hi = D / 2;
  axis.last.way.forEach((a, k) => {
    const b = up.last.way[k], m = ((b.at[0] - a.at[0]) * a.L[0] + (b.at[1] - a.at[1]) * a.L[1]) / up.h;
    if (!a.open || Math.abs(m) < 1e-9) return;
    const [p, q] = a.open.map(x => x / m);
    lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q));
  });
  return Math.max(0, hi - lo);
}
/* the cone a source's own fan of light comes to its focus in, from the two thin rays of it: the tangent of its half angle,
   as far as the openings on its way let the fan through. null where it comes to none past the last part (it leaves
   spreading, or parallel to within a two-thousandth) */
function fanCone(axis, fan, ang, alike) {
  const up = fan.find(p => p.h > 0), dn = fan.find(p => p.h < 0);
  if (!up || !dn || !alike(up) || !alike(dn)) return null;
  const across = p => (p.last.px - axis.last.px) * -axis.dy + (p.last.py - axis.last.py) * axis.dx;
  const slope = (ang(up) - ang(dn)) / (up.h - dn.h), high = (across(up) - across(dn)) / (up.h - dn.h);       // per unit of the fan
  const t = Math.abs(slope) * openWidth(axis, up, 1) / 2;
  return slope * high < 0 && t > 5e-4 ? t : null;
}
/* the same of a Gaussian beam that has spread on its way to the first part it meets (by a tenth or more: a small waist, whose
   light fills the lens and not the source's width): the tangent of its half angle past the last part, less what the openings
   on its way keep. null where it comes to no focus there, undefined for a beam as wide there as it left */
function beamCone(axis, up, src, beams) {
  const of = beams.filter(b => b.src === src.id && !b.fan), b0 = of.find(b => b.parent < 0 && b.endEl);
  if (!b0) return undefined;
  const lam = b0.nm * 1e-6 * (src.m2 > 1 ? src.m2 : 1), w = z => Math.sqrt(lam * (z * z + b0.qi * b0.qi) / (Math.PI * b0.qi)), w1 = w(b0.qr + b0.len);
  if (!(w1 > 1.1 * w(b0.qr))) return undefined;
  const out = of.filter(b => b.parent >= 0 && beams[b.parent].endEl === axis.last.el && b.endEl !== axis.last.el && b.dx * axis.dx + b.dy * axis.dy > 0.99).sort((a, b) => b.w - a.w)[0];
  return out && out.qr < 0 && out.qi > 0 ? Math.sqrt(lam / (Math.PI * out.qi)) * openWidth(axis, up, 2 * w1) / (2 * w1) : null;
}
function firstOrder(all, src, beams) {
  const probes = all.filter(p => !p.k);
  if (!src || probes.length < 3) return null;
  const axis = probes.find(p => p.h === 0);
  const up = probes.find(p => p.h > 0), dn = probes.find(p => p.h < 0);
  if (!axis || !up || !dn || !axis.last || !axis.last.bent) return null;
  const cross = (ax, ay, bx, by) => ax * by - ay * bx;
  // angle each outer ray makes with the outgoing axis
  const ang = p => Math.asin(clamp(cross(axis.dx, axis.dy, p.dx, p.dy), -1, 1));
  const u = (ang(up) - ang(dn)) / 2;                 // slope per unit height, averaged
  const h = up.h;
  if (Math.abs(u) < 1e-9) return { efl: Infinity, bfd: Infinity, collimated: true, arms: axis.last.arms || [] };
  const alike = p => p.last && p.last.way.length === axis.last.way.length && p.last.way.every((m, k) => m.of === axis.last.way[k].of);
  // (on either side of a prism's edge the three leave by different faces: they are bent apart, and no focal length says how)
  if (![up, dn].every(alike)) return null;
  // measure from the last optic each ray met, not from wherever it happened to stop
  const org = p => (p.last ? [p.last.px, p.last.py] : [p.x, p.y]);
  const [ax0, ay0] = org(axis);
  // where the outer rays cross the axis, measured from the last optic it touched: the mean of the two, as the slope is.
  // Off a lens's middle one side crosses sooner than the other by an amount in proportion to its height, which the mean is rid of
  const ts = [up, dn].map(p => {
    const [px, py] = org(p), den = cross(p.dx, p.dy, axis.dx, axis.dy);
    return Math.abs(den) > 1e-12 ? cross(px - ax0, py - ay0, p.dx, p.dy) / cross(axis.dx, axis.dy, p.dx, p.dy) : null;
  }).filter(t => t !== null);
  let bfd = null, focus = null;
  if (ts.length) {
    const t = ts.reduce((a, v) => a + v, 0) / ts.length;
    focus = [ax0 + axis.dx * t, ay0 + axis.dy * t];
    bfd = (focus[0] - axis.last.px) * axis.dx + (focus[1] - axis.last.py) * axis.dy;
  }
  // f = -h / tan u: positive where light that came in on one side of the axis leaves bent towards that side's axis, whether
  // it crosses ahead or has crossed on the way (a relay's inner focus turns the light over, and the figure with it). Each
  // mirror swaps the axis's left for its right, and the slope's sign with it
  const efl = (axis.par ? 1 : -1) * h / Math.tan(u);
  const D = openWidth(axis, up, src.width || 0), own = beamOn(src) ? beamCone(axis, up, src, beams || []) : src.divergence ? fanCone(axis, all.filter(p => p.k), ang, alike) : undefined;
  return {
    efl, bfd, focus, skew: axis.last.skew || null, last: axis.last.el,       // (the part whose face the back focal distance is from)
    fan: own !== undefined,
    fnum: own !== undefined ? own && 1 / (2 * own) : D > 0 ? Math.abs(efl) / D : null,
    na: own !== undefined ? own && Math.sin(Math.atan(own)) : D > 0 ? Math.abs(Math.sin(Math.atan(D / 2 / Math.abs(efl)))) : null,
    beam: D, arms: axis.last.arms || [],               // (which way it went at each splitter: { el, refl })
    collimated: false,
  };
}

/* Paraxial EFL / BFL of a lens at one wavelength */
export function paraxial(el, nm) {
  let y = 1, u = 0, n1 = 1;
  const N = el.surfaces.length;
  for (let i = 0; i < N; i++) {
    const sd = el.surfaces[i];
    // the paraxial curvature: the sphere's, and twice the r² terms (a2 and the odd one; an axicon's r term is no power)
    const c = (sd.R === null ? 0 : 1 / sd.R) + 2 * sd.a2 + 2 * (sd.odd && sd.odd[1] || 0);
    const n2 = i === N - 1 ? 1 : refIndex(el.materials[i], nm);
    u = (n1 * u - (n2 - n1) * c * y) / n2;
    n1 = n2;
    if (i < N - 1) y += el.gaps[i] * u;
  }
  if (Math.abs(u) < 1e-14) return { efl: Infinity, bfl: Infinity };
  return { efl: -1 / u, bfl: -y / u };
}

/* A bench whose trace can be done wholly in the worker: one with nothing that carries state
   from trace to trace on this page (fibre networks, lasers, vapour cells, crystals) */
export const TW_FREE = new Set(['source', 'lens', 'mirror', 'screen', 'stop', 'block', 'mask', 'prism', 'cube', 'crystal', 'waveplate', 'polariser', 'grating',
  'filter', 'faraday', 'isolator', 'detector', 'ccd', 'aom', 'eom', 'link', 'draw']);
