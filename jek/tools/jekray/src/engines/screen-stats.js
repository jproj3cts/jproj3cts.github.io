import { momentTag } from './travel.js';
import { refIndex } from '../core/glass.js';
import { C_SI, HPL, KB } from '../core/cells.js';
import { EPS0, HBAR, TRAP_ATOMS, gasDamping, particleOf, sphereMass, swingHz, waterDamping } from '../core/traps.js';
import { cohGamma, lagOf, splitRoot } from '../core/coherence.js';
import { beamAt, isHigherMode, m2Env, modeM2 } from '../core/beams-hom.js';
import { getEl, lightMode } from '../state/elements.js';
import { gaussScreen, ofMoment, readingKept } from './fibre-face.js';
import { steadyFig } from './steady.js';
import { cancels } from '../core/maths.js';
import { lastTrace, lastTraceMs, loadGen, traceIsBench, traceStoreOn, sourceMw } from './trace.js';
import { pctOfSources, statsCache } from './pd-cavity.js';



/* The field across the screen, in bins.
   Rays of one source, one wavelength and one path form a beam, and a beam is a sampled
   wavefront: with interpolation on, each beam is laid onto the bin centres before the
   fields are added, which is what stops the fringes aliasing against the ray spacing.
   Wavelengths and separate sources add as intensities, never as fields. */
export const binCache = new Map();

/* the key carries the binning settings, so a change shows up at once */
export const binKey = el => el.id + '|' + el.binWidth + '|' + (el.binInterp !== false) + momentTag();

export function binnedField(el) {
  return screenFigKept(binCache, 'B|' + binKey(el), binKey(el), () => binnedFieldRaw(el));
}
/* A screen's figures and its light in bins, worked out once for a trace. They are kept for the trace on show (cache, let
   go when another is taken up) and, while a sweep's traces are kept, with the trace (its figs, by name), so a step played
   again reads them and works nothing out: only what was read of the bench the trace is of (traceIsBench). The workers
   that trace for the page send them with the trace (figsFor). figMs: the time they took, which a drag or a sweep
   weighs with the trace's own (page/workers.js). */
let figMsOf = { gen: -1, ms: 0 };         // (the last trace's that was read, and the bench it was of: lightMs)
function screenFigKept(cache, name, key, work) {
  const mean = steadyFig(name);                 // (driven light: its mean, engines/steady.js)
  if (mean !== undefined) return mean;
  if (cache.has(key)) return cache.get(key);
  const T = lastTrace;
  if (T.figs && T.figs.has(name)) return T.figs.get(name);
  const t0 = performance.now(), out = work(), ms = performance.now() - t0;
  if (name[0] === 'S') { T.figMs = (T.figMs || 0) + ms; figMsOf = { gen: loadGen, ms: T.figMs }; }
  if (traceStoreOn() && traceIsBench()) (T.figs || (T.figs = new Map())).set(name, out);
  else cache.set(key, out);
  return out;
}
/* how long the bench's light takes, traced and read at its screens (ms): what is weighed for whether a worker does it */
// (a trace not read yet is taken to be as slow to read as the one before it, on the same bench)
export function lightMs() {
  if (lastTrace.figMs !== undefined) figMsOf = { gen: loadGen, ms: lastTrace.figMs };
  return lastTraceMs + (figMsOf.gen === loadGen ? figMsOf.ms : 0);
}
/* how much there is to read on a screen or a photodiode: the beams that land on it, each summed over its face (some 5 ms
   each in a cavity with hundreds of passes); none once its figures are kept */
const beamsLanding = new WeakMap();
export function figWork(el) {
  const B = lastTrace.beams;
  if (!B || lightMode() === 'rays') return 0;
  if (el.type === 'detector' ? lightMode() !== 'gauss' || el.mmw || readingKept(el) : statsCache.has(binKey(el)) || lastTrace.figs && lastTrace.figs.has('S|' + binKey(el))) return 0;
  let by = beamsLanding.get(B);
  if (!by) { beamsLanding.set(B, by = new Map()); for (const b of B) if (!b.fan) by.set(b.endEl, (by.get(b.endEl) || 0) + 1); }
  return by.get(el.id) || 0;
}
/* a screen's figures from a worker (figsFor there), kept with the trace they are of */
export function figsKeep(T, figs, ms) {
  if (!T.figs) T.figs = new Map();
  for (const [k, v] of figs) T.figs.set(k, v);
  T.figMs = (T.figMs || 0) + ms;
}
/* the figures of the screens asked for (ids), worked out in a worker for the trace it has just made, to go with it */
export function figsFor(ids) {
  const T = lastTrace;
  for (const id of ids || []) {
    const el = getEl(id);
    if (!el || el.type !== 'screen') continue;
    const st = screenStats(el);
    (T.figs || (T.figs = new Map())).set('S|' + binKey(el), st);
    if (lightMode() !== 'rays') T.figs.set('B|' + binKey(el), binnedField(el));      // (the same sum: no work of its own)
  }
}

function binnedFieldRaw(el) {
  // (in the Gaussian model, from the beams on its face: gaussScreen)
  if (lightMode() !== 'rays') {
    const g = gaussOf(el);
    if (!g || g.empty) return null;
    return { lo: g.lo, hi: g.hi, width: g.width, n: g.n, interp: true, coh: g.coh, inc: g.inc, max: g.max, incMax: g.incMax, visibility: g.visibility, interference: g.interference, total: g.power };
  }
  const all = (lastTrace.screens[el.id] || []).filter(t => !t.chief);
  if (!all.length) return null;
  let lo = Infinity, hi = -Infinity;
  for (const t of all) { if (t.y < lo) lo = t.y; if (t.y > hi) hi = t.y; }
  let span = hi - lo;
  if (!(span > 0)) { lo -= 0.005; hi += 0.005; span = hi - lo; }

  const n = el.binWidth > 0 ? Math.min(4000, Math.max(1, Math.round(span / el.binWidth))) : 96;
  const width = span / n;
  const interp = el.binInterp !== false;
  const { coh, inc, cross } = rayBins(all, lo, width, n, interp);

  let cMax = 0, iMax = 0, sumC = 0, sumI = 0;
  for (let b = 0; b < n; b++) {
    sumC += coh[b]; sumI += inc[b];
    if (coh[b] > cMax) cMax = coh[b];
    if (inc[b] > iMax) iMax = inc[b];
  }
  // fringe visibility, 2|cross terms| over the powers' sum at its deepest where the light is (5% of the peak and up): it needs
  // light that meets itself by two paths, so separate lasers overlapping, or one beam's own profile, show none
  let vis = null;
  if (cMax > 0.05 * iMax) {
    let vMax = 0;
    for (let b = 0; b < n; b++) if (inc[b] >= 0.05 * iMax) vMax = Math.max(vMax, Math.min(1, cross[b] / inc[b]));
    if (vMax > 1e-6) vis = vMax;
  }
  if (cancels(sumC, sumI)) { coh.fill(0); sumC = cMax = 0; }          // (dark by interference: no curve of the sum's rounding)
  return { lo, hi, width, n, interp, coh, inc, max: cMax, incMax: iMax,
    visibility: vis, interference: sumI > 0 ? sumC / sumI : null,
    total: all.reduce((a, t) => a + t.w, 0) };
}

/* rays binned across a screen (n bins of width from lo): coh, the paths of one launch added as fields; inc, the powers;
   cross, the size of their cross terms (ray weights). See binnedField. */
export function rayBins(all, lo, width, n, interp) {
  const coh = new Float64Array(n), inc = new Float64Array(n);
  // the size of the cross terms between the paths of one launch in each bin, so how deep its fringes run there
  const cross = new Float64Array(n);
  const byNm = new Map();
  for (const t of all) { if (!byNm.has(t.nm)) byNm.set(t.nm, []); byNm.get(t.nm).push(t); }

  for (const [nm, list] of byNm) {
    const lam = nm * 1e-6;
    // Rays are binned per path family (one source's rays down one branch), each with its mean
    // optical path in each bin. Families of one launch (one laser, split or not) add as
    // fields, each pair weighted by gamma of their path difference; launches add as powers.
    const fams = new Map();
    for (const t of list) {
      const key = t.id.split(':')[0] + '|' + t.fam + '|' + t.path;
      if (!fams.has(key)) fams.set(key, []);
      fams.get(key).push(t);
    }
    const own = [];
    let acc = null, Lw = null;
    const deposit = (b, sr, si, pr, pi, opl, gp) => {
      const ph = 2 * Math.PI * (opl / lam);
      const c = Math.cos(ph), s2 = Math.sin(ph);
      acc[b * 4] += sr * c - si * s2; acc[b * 4 + 1] += sr * s2 + si * c;
      acc[b * 4 + 2] += pr * c - pi * s2; acc[b * 4 + 3] += pr * s2 + pi * c;
      const w = sr * sr + si * si + pr * pr + pi * pi;
      inc[b] += w;
      Lw[b * 2] += w * (gp === undefined ? opl : gp); Lw[b * 2 + 1] += w;
    };
    for (const fam of fams.values()) {
      const src = getEl(fam[0].id.split(':')[0]);
      acc = new Float64Array(n * 4); Lw = new Float64Array(n * 2);
      own.push({ acc, Lw, fam: fam[0].fam, lag: lagOf(src), g: src ? cohGamma(splitRoot(src)) : null });
      if (!interp || fam.length < 2) {
        for (const t of fam) deposit(Math.min(n - 1, Math.floor((t.y - lo) / width)), t.sr, t.si, t.pr, t.pi, t.opl, t.gpl);
        continue;
      }
      fam.sort((a, b) => a.y - b.y);
      let j = 0;
      for (let b = 0; b < n; b++) {
        const yb = lo + width * (b + 0.5);
        if (yb < fam[0].y || yb > fam[fam.length - 1].y) continue;
        while (j < fam.length - 2 && fam[j + 1].y < yb) j++;
        const a = fam[j], c2 = fam[j + 1];
        const dy0 = c2.y - a.y;
        const u = dy0 === 0 ? 0 : (yb - a.y) / dy0;
        const L = (p0, p1) => p0 + (p1 - p0) * u;
        deposit(b, L(a.sr, c2.sr), L(a.si, c2.si), L(a.pr, c2.pr), L(a.pi, c2.pi), L(a.opl, c2.opl), L(a.gpl, c2.gpl));
      }
    }
    const launches = new Map();
    for (const F of own) { if (!launches.has(F.fam)) launches.set(F.fam, []); launches.get(F.fam).push(F); }
    const turns = new Map();
    for (const [fam, Fs] of launches) for (let b = 0; b < n; b++) {
      const on = Fs.filter(F => F.Lw[b * 2 + 1] > 0), o = b * 4;
      let xr = 0, xi = 0;
      for (let i = 0; i < on.length; i++) for (let j = i; j < on.length; j++) {
        const A = on[i], B = on[j];
        const d = A.acc[o] * B.acc[o] + A.acc[o + 1] * B.acc[o + 1] + A.acc[o + 2] * B.acc[o + 2] + A.acc[o + 3] * B.acc[o + 3];
        const g = i === j || !A.g ? 1 : A.g(A.Lw[b * 2] / A.Lw[b * 2 + 1] + A.lag - B.Lw[b * 2] / B.Lw[b * 2 + 1] - B.lag);
        coh[b] += (i === j ? 1 : 2 * g) * d;
        if (i !== j) { xr += g * d; xi += g * (A.acc[o + 1] * B.acc[o] - A.acc[o] * B.acc[o + 1] + A.acc[o + 3] * B.acc[o + 2] - A.acc[o + 2] * B.acc[o + 3]); }
      }
      const one = typeof fam === 'string' ? ofMoment(fam) : null;
      if (one === null) { cross[b] += 2 * Math.hypot(xr, xi); continue; }
      if (!turns.has(one)) turns.set(one, new Float64Array(2 * n));
      const X = turns.get(one); X[2 * b] += xr; X[2 * b + 1] += xi;
    }
    for (const X of turns.values()) for (let b = 0; b < n; b++) cross[b] += 2 * Math.hypot(X[2 * b], X[2 * b + 1]);
  }

  return { coh, inc, cross };
}
export function screenStats(el) {
  const key = el.type === 'screen' ? binKey(el) : el.id;
  return screenFigKept(statsCache, 'S|' + key, key, () => screenStatsRaw(el));
}

/* how many rays arrived: an unpolarised source's s and p halves, on the same line at the same path, are one ray */
export function rayCount(hits) {
  const by = new Map();
  for (const t of hits) {
    const k = t.id + '|' + t.path + '|' + t.y.toPrecision(12) + '|' + t.opl.toPrecision(12);
    if (!by.has(k)) by.set(k, new Map());
    const f = by.get(k); f.set(t.fam, (f.get(t.fam) || 0) + 1);
  }
  let n = 0;
  for (const f of by.values()) n += Math.max(...f.values());
  return n;
}
/* a spot read from a few rays is a rough one, and says how many: under ten */
export const fewRays = st => { const n = !st ? 0 : lightMode() === 'rays' ? st.count : st.beams ? 0 : st.rays; return n > 0 && n < 10 ? ' from ' + n + (n === 1 ? ' ray' : ' rays') : ''; };
/* what a screen's figures (screenStats) are read from: the rays, or in the other light models the Gaussian beams; rays
   too where a source with no beam (a lamp) lands with them, or alone. (Its diffracted field is read by diffraction().) */
export const screenReadFrom = st => (lightMode() === 'rays' || st && st.rays && !st.beams ? ['rays'] : ['Gaussian beams', ...(st && st.rays ? ['rays'] : [])]);
/* its width's name: read from the rays, the distance between the outermost two; from beams, which have no edge, the 1/e²
   width, four times the RMS across the screen (ISO 11146's D4σ: 2w for a Gaussian beam, and as well defined for fringes) */
export const widthName = st => (screenReadFrom(st)[0] === 'rays' ? 'Full width' : 'Width (1/e\u00b2)');
function screenStatsRaw(el) {
  const all = (lastTrace.screens && lastTrace.screens[el.id]) || [];
  const hits = all.filter(t => !t.chief);
  // (the strongest beam to arrive: a splitter's ghost may be traced to it first)
  const chiefs = all.filter(t => t.chief), chiefHit = chiefs.reduce((a, t) => (!a || t.mw > a.mw * (1 + 1e-9) ? t : a), undefined);
  const chiefSrc = chiefHit ? getEl(chiefHit.id.split(':')[0]) : null;
  const beam = chiefHit ? beamAt(chiefHit.qr, chiefHit.qi, chiefHit.n, chiefHit.nm, m2Env(chiefSrc)) : null;
  if (beam && new Set(chiefs.map(t => t.id.split(':')[0] + '|' + t.path)).size > 1) beam.strongest = true;
  // a Hermite-Gauss mode wider one way than the other: its size out of the plane too (for optics
  // that treat both directions alike; the diffracted field has the rest)
  if (beam && isHigherMode(chiefSrc)) { const [mx, my] = modeM2(chiefSrc); if (mx !== my) beam.wy = beam.w * Math.sqrt(my / mx); }
  if (lightMode() !== 'rays') return gaussStats(el, beam);
  if (!hits.length) return beam ? { count: 0, power: 0, beam, empty: true } : null;
  let W0 = 0, m = 0, mv = 0, lo = Infinity, hi = -Infinity;
  let S0 = 0, S1 = 0, S2 = 0, S3 = 0;
  for (const t of hits) {
    W0 += t.w; m += t.y * t.w; mv += (t.z || 0) * t.w;
    if (t.y < lo) lo = t.y;
    if (t.y > hi) hi = t.y;
    const Is = t.sr * t.sr + t.si * t.si, Ip = t.pr * t.pr + t.pi * t.pi;
    S0 += Is + Ip; S1 += Ip - Is;
    S2 += 2 * (t.pr * t.sr + t.pi * t.si);      // Re(Ep conj(Es))
    S3 += 2 * (t.pi * t.sr - t.pr * t.si);      // Im(Ep conj(Es)): positive is right-handed
  }
  m /= W0;
  let v2 = 0;
  for (const t of hits) v2 += t.w * (t.y - m) * (t.y - m);

  // optical path, in the largest group of one wavelength: its mean over every arrival, by power (both arms of an
  // interferometer, as gaussStats has it); its spread, the wavefront's, over each ray's first arrival
  const byNm = new Map();
  for (const t of hits) { if (!byNm.has(t.nm)) byNm.set(t.nm, []); byNm.get(t.nm).push(t); }
  let set = [], nm = 0;
  for (const [k, v] of byNm) if (v.length > set.length) { set = v; nm = k; }
  const firstOf = new Map();
  for (const t of set) if (!firstOf.has(t.id) || t.opl < firstOf.get(t.id).opl) firstOf.set(t.id, t);
  const front = [...firstOf.values()];
  let pw = 0, pmean = 0;
  const pathOf = t => t.opl + t.n * (m - t.y) * t.dly;    // to a reference point at the centroid
  const paths = front.map(t => { const L = pathOf(t); pw += t.w; pmean += L * t.w; return { L, w: t.w }; });
  pmean /= pw;
  let aw = 0, oplMean = 0;
  for (const t of set) { aw += t.w; oplMean += pathOf(t) * t.w; }
  oplMean /= aw;
  let plo = Infinity, phi = -Infinity, pv2 = 0;
  for (const q of paths) { if (q.L < plo) plo = q.L; if (q.L > phi) phi = q.L; pv2 += q.w * (q.L - pmean) * (q.L - pmean); }

  // a cavity's round trip: the same ray arriving again and again, each time one round trip
  // further on, so the steps between its arrivals sorted by path (the order they are stored
  // in is not the order the light took), and the middle one of all of them
  const trips = [], seen = new Map();
  for (const t of set) { if (!seen.has(t.id)) seen.set(t.id, []); seen.get(t.id).push(t.opl); }
  for (const L of seen.values()) { L.sort((a, b) => a - b); for (let i = 1; i < L.length; i++) if (L[i] - L[i - 1] > 1e-6) trips.push(L[i] - L[i - 1]); }
  trips.sort((a, b) => a - b);

  // per-wavelength spot, so chromatic focal shift and lateral colour are visible
  const perNm = [...byNm.entries()].map(([k, v]) => {
    let w0 = 0, c = 0;
    for (const t of v) { w0 += t.w; c += t.y * t.w; }
    c /= w0;
    let q = 0;
    for (const t of v) q += t.w * (t.y - c) * (t.y - c);
    return { nm: k, centroid: c, rms: Math.sqrt(q / w0), count: v.length };
  }).sort((a, b) => a.nm - b.nm);

  const field = binnedField(el);
  const profile = field ? { lo: field.lo, hi: field.hi, binC: field.coh, binI: field.inc, nb: field.n, max: field.max } : null;
  const vis = field ? field.visibility : null;
  const interference = field ? field.interference : null;

  // which way the light goes as it arrives: each ray's direction on the bench (degrees, as parts' angles) from its
  // slope across the screen, the screen facing the light; their mean as a vector, weighted by power; and its angle off
  // the screen's normal (+ towards the screen's own +y)
  let dX = 0, dY = 0, tilt = 0;
  for (const t of hits) {
    const sy = Math.max(-1, Math.min(1, t.dly || 0)), th = el.angle * Math.PI / 180 + Math.atan2(sy, -Math.sqrt(1 - sy * sy));
    dX += t.w * Math.cos(th); dY += t.w * Math.sin(th); tilt += t.w * Math.asin(sy);
  }
  const dirDeg = W0 > 0 ? Math.atan2(dY, dX) * 180 / Math.PI : null, tiltDeg = W0 > 0 ? tilt / W0 * 180 / Math.PI : null;
  return {
    count: rayCount(hits),
    power: W0, mw: lampRays(el).reduce((a, t) => a + t.w, 0),
    dirDeg, tiltDeg,
    stokes: { S0, S1, S2, S3 },
    profile,
    visibility: vis,
    interference,
    beam,
    perNm,
    // of the light the sources that reach this screen send out, not every source on the bench
    powerPct: pctOfSources(W0, new Set(hits.map(t => t.sid))), srcs: [...new Set(hits.map(t => t.sid))],
    centroid: m, centroidV: mv / W0,        // (centroidV: up the screen, mm from its centre)
    rms: Math.sqrt(v2 / W0),
    full: hi - lo,
    nm, oplMean,
    wfPV: front.length > 1 ? phi - plo : null,
    wfRMS: front.length > 1 ? Math.sqrt(pv2 / pw) : null,
    roundTrip: trips.length ? trips[trips.length >> 1] : null,
    mixed: byNm.size > 1,
  };
}

/* a screen's figures in the Gaussian model (and, until the field gives them, the field's): from the beams on its face
   (gaussScreen), as the rays give them (screenStatsRaw). A beam has no ray fan across it, so no wavefront's spread
   (wfPV, wfRMS); its optical path is its axis's. */
/* the rays on a screen of sources with no beam, in mW (lastTrace.raySc: what a ray of weight 1 carries), for gaussScreen and
   the plot of each ray's power */
export function lampRays(el) {
  const sc = lastTrace.raySc || {};
  return ((lastTrace.screens && lastTrace.screens[el.id]) || []).filter(t => !t.chief).map(t => ({ y: t.y, z: t.z, w: t.w * (sc[t.sid] || sc[t.id.split(':')[0]] || 0), sr: t.sr, si: t.si, pr: t.pr, pi: t.pi, nm: t.nm, sid: t.sid || t.id.split(':')[0], dly: t.dly, opl: t.opl }));
}
/* those rays binned as the Rays model bins them, each source's apart (separate launches add as powers), in mW */
const lampBins = el => (lo, width, n) => {
  const sc = lastTrace.raySc || {}, hits = ((lastTrace.screens && lastTrace.screens[el.id]) || []).filter(t => !t.chief), by = new Map();
  for (const t of hits) { const k = t.sid || t.id.split(':')[0]; if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
  const out = { coh: new Float64Array(n), inc: new Float64Array(n), cross: new Float64Array(n) };
  for (const [k, list] of by) {
    const B = rayBins(list, lo, width, n, el.binInterp !== false), f = sc[k] || 0;
    // (each bin's ray weights to mW: the rays' own power in the bin, by the power they carry)
    let wr = 0, br = 0; for (const t of list) wr += t.w; for (let b = 0; b < n; b++) br += B.inc[b];
    const g = br > 0 ? f * wr / br : 0;
    for (let b = 0; b < n; b++) { out.coh[b] += B.coh[b] * g; out.inc[b] += B.inc[b] * g; out.cross[b] += B.cross[b] * g; }
  }
  return out;
};
/* what a source drawn as rays sends in all, mW: every ray of every line of it, by what a ray carries (a particle's scattered
   light by the power its cone carries) */
const raysMw = id => ((lastTrace.emittedBy || {})[id] || 0) * ((lastTrace.raySc || {})[id] || 0) || (lastTrace.srcMw || {})[id] || 0;
/* what an arrival's source sends in all, mW: its power, shared among every line it has whether or not that line gets here
   (b.lmw is one line's); a copy split from a laser has its own share as its power. A tip's or a harmonic's is one line */
const sentMw = a => a.src.virtual ? a.b.lmw : Math.max(0, sourceMw(a.src) || 0);
/* the beams on a screen summed (gaussScreen): its figures and its light in bins are both read from the one sum, the last kept */
let gaussLast = { T: null };
function gaussOf(el) {
  const k = binKey(el);
  if (gaussLast.T === lastTrace && gaussLast.k === k && traceIsBench()) return gaussLast.g;
  const g = gaussScreen(el, el.binWidth > 0 ? Math.min(4000, Math.max(1, Math.round(el.length / el.binWidth))) : 96, lampRays(el), lampBins(el));
  gaussLast = traceIsBench() ? { T: lastTrace, k, g } : { T: null };
  return g;
}
function gaussStats(el, beam) {
  const LR = lampRays(el), g = gaussOf(el);
  if (!g || g.empty || !(g.power > 0 || g.dark)) return beam ? { count: 0, power: 0, beam, empty: true, model: 'gauss' } : null;
  const A = g.arr;
  let dX = 0, dY = 0, tilt = 0, pw = 0, pm = 0;
  const wOf = a => a.J.reduce((s, v) => s + v * v, 0) * a.b.lmw;
  for (const a of A) {
    const w = wOf(a), th = Math.atan2(a.b.dy, a.b.dx);
    dX += w * Math.cos(th); dY += w * Math.sin(th);
    let t = el.angle * Math.PI / 180 + Math.PI - th; t = Math.atan2(Math.sin(t), Math.cos(t)); tilt += w * t;
    pw += w; pm += w * a.opl;
  }
  // (and the rays, each its slope across the screen, as screenStatsRaw takes them)
  for (const t of LR) {
    const sy = Math.max(-1, Math.min(1, t.dly || 0)), th = el.angle * Math.PI / 180 + Math.atan2(sy, -Math.sqrt(1 - sy * sy));
    dX += t.w * Math.cos(th); dY += t.w * Math.sin(th); tilt += t.w * Math.asin(sy); pw += t.w; pm += t.w * t.opl;
  }
  const nmMain = g.perNm.length ? g.perNm.reduce((x, y) => (y.count > x.count ? y : x)).nm : null;
  const trips = [], seen = new Map();
  for (const a of A) { const k = a.src.id + '|' + a.nm; if (!seen.has(k)) seen.set(k, []); seen.get(k).push(a.opl); }
  for (const t of LR) { if (!seen.has(t.sid)) seen.set(t.sid, []); seen.get(t.sid).push(t.opl); }
  for (const L of seen.values()) { L.sort((x, y) => x - y); for (let i = 1; i < L.length; i++) if (L[i] - L[i - 1] > 1e-6) trips.push(L[i] - L[i - 1]); }
  trips.sort((x, y) => x - y);
  const profile = { lo: g.lo, hi: g.hi, binC: g.coh, binI: g.inc, nb: g.n, max: g.max }, nLR = LR.length ? rayCount(((lastTrace.screens || {})[el.id] || []).filter(t => !t.chief)) : 0;
  return {
    model: 'gauss', ...(g.dark ? { dark: true, incMw: g.incPower } : {}),       // (dark: beams arrive, and cancel; incMw, what they would give added as powers)
    count: new Set(A.map(a => a.b)).size + nLR,
    beams: new Set(A.map(a => a.b)).size, rays: nLR,
    power: g.power, mw: g.power,
    dirDeg: pw > 0 ? Math.atan2(dY, dX) * 180 / Math.PI : null, tiltDeg: pw > 0 ? tilt / pw * 180 / Math.PI : null,
    stokes: g.stokes,
    profile,
    visibility: g.visibility,
    interference: g.interference,
    beam,
    perNm: g.perNm,
    // (of what the sources whose beams reach it send out, mW against mW)
    powerPct: (() => { const by = new Map(A.map(a => [a.src.id, sentMw(a)])); for (const t of LR) if (!by.has(t.sid)) by.set(t.sid, raysMw(t.sid)); const E = [...by.values()].reduce((x, y) => x + y, 0); return E > 0 ? 100 * g.power / E : 0; })(),
    srcs: [...new Set([...A.map(a => a.src.id), ...LR.map(t => t.sid)])],
    centroid: g.centroid, centroidV: g.centroidV,
    rms: g.rms,
    full: g.dark ? null : A.length ? 4 * g.rms : g.hi - g.lo,      // (see widthName)
    nm: nmMain, oplMean: pw > 0 ? pm / pw : null,
    wfPV: null, wfRMS: null,
    roundTrip: trips.length ? trips[trips.length >> 1] : null,
    mixed: g.perNm.length > 1,
  };
}
/* What a trap solution means for its particle: intensity, depth, frequencies, scattering. A particle's density and, but in
   air, its temperature change none of its light: a solution is kept whatever they are (engines/scatter.js), and its mass
   and frequencies are the part's as it is now */
export function trapReport(el, T) {
  if (!T || T.error) return T || null;
  // the light it is in: where the trap holds it, and with no trap where it is (the search's end is not a place it sits)
  if (!T.isAtom && el.trapRho > 0) { const mass = sphereMass(el.trapRho, particleOf(el).rEq); if (mass !== T.mass) { const f = (T.k || []).map(k => swingHz(k, mass)); T = Object.assign({}, T, { mass }, T.k ? { fx: f[0], fy: f[1], fz: f[2] } : null); } }
  const E2 = T.trap || !(T.E2at >= 0) ? T.E2 : T.E2at, I = 0.5 * T.nMed * EPS0 * C_SI * E2;     // W/m^2
  const out = { I, dx: T.x, dy: T.y, dz: T.z, fx: T.fx, fy: T.fy, fz: T.fz, k: T.k, U: T.U, depthK: -T.U / KB, depthHz: -T.U / HPL,
    trap: T.trap, tilted: !!T.tilted, converged: T.converged, nMed: T.nMed, nBench: T.nBench, beams: T.beams, launches: T.launches, lasers: T.lasers, skipped: T.skipped, mass: T.mass, away: T.away };
  if (T.isAtom) {
    const nm = el.trap && (T.nm || lastTraceNm(el));
    out.sc = T.alpha[1] * E2 / (2 * HBAR);                            // photons/s
    const k = 2 * Math.PI / (nm * 1e-9), Erec = HBAR * HBAR * k * k / (2 * T.mass);
    out.heat = (2 * Erec / KB) * out.sc / 3;
    const A = TRAP_ATOMS[el.trap];
    out.near = Math.min(...['D1', 'D2'].map(q => Math.abs(C_SI / (nm * 1e-9) - A[q][0]))) < 1e12;
  } else {
    const S = T.sphere;
    out.kT = -T.U / (KB * el.trapT);
    // by Mie theory, as the Scattering tab has them (core/traps.js spherePush): W scattered, and N, one beam's worth
    out.Psc = S.mie.Csca * I;
    out.Fscat = T.nMed * S.mie.Cpr * I / C_SI;
    // how far the particle is from the trap (mm)
    if (T.here) out.apart = Math.hypot(T.x - T.here[0], T.y - T.here[1], T.z - T.here[2]);
    out.np = S.np; out.kap = S.kap || 0; out.m = S.m; out.ka = S.ka;
    const rEq = particleOf(el).rEq;
    // damping by the medium, and each direction's quality factor
    const water = Math.abs(T.nMed - refIndex({ glass: 'Water' }, T.nm || lastTraceNm(el))) < 0.01;
    if (el.trapMed === 'air') { const g = gasDamping(rEq, T.mass, el.trapP, el.trapT); out.G = g.G; out.mfp = g.l; out.Kn = g.Kn; out.dampBy = 'air'; }
    else if ((el.trapMed === 'bench' || el.trapMed === 'water') && water) { out.G = waterDamping(rEq, T.mass, el.trapT); out.dampBy = 'water'; }
    else { out.G = 0; out.dampBy = el.trapMed === 'vacuum' ? 'vacuum' : 'none'; }
    out.Q = [T.fx, T.fy, T.fz].map(f => f && out.G > 0 ? 2 * Math.PI * f / out.G : null);
  }
  // no trap where the light pulls (radiation pressure wins, or the force does not settle): the search stopped where it gave
  // up, at the edge of the region it looked in, and a depth, stiffnesses and frequencies there would describe that edge, not
  // the particle. None are given (the Trap tab never showed them); a barrier (the particle repelled) keeps its height
  if (!T.trap && !(out.depthK < 0)) { out.fx = out.fy = out.fz = out.k = out.U = out.depthK = out.depthHz = null; if ('kT' in out) out.kT = null; if (out.Q) out.Q = [null, null, null]; }
  return out;
}

const lastTraceNm = el => { const all = (lastTrace.screens && lastTrace.screens[el.id]) || []; const c = all.find(t => t.chief); return c ? c.nm : 1064; };
