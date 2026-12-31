import { diodesOf, isPair } from '../core/det-pair.js';
import { pdLimit } from '../core/pd-model.js';
import { fmtTime } from '../core/format.js';
import { hooks } from '../core/hooks.js';
import { STUDY, studyAnswer } from '../core/study.js';
import { cdiv, cmul } from '../../../shared/core/numeric.js';
import { ATOM_ISO } from '../core/cells.js';
import { project } from '../state/project.js';
import { CLOCK, LOCK_ID, viewTime } from '../state/clock.js';
import { getEl, lightMode } from '../state/elements.js';
import { holdTrace, inOrder, offerTrace, traceScene } from './trace.js';
import { findCavities } from './cavity.js';
import { throughCavity, viaCavity } from './pd-cavity.js';
import { QPD_CH, detectorReading } from './fibre-face.js';
import { pkey, portsOf } from './fibre.js';
import { ELEC, ELEC_IN, ELEC_KINDS, actFactors, factorsH, isDet, isLaser, solve } from './elec.js';
import { mostIn } from '../core/waveform.js';
import { manyColours } from '../core/rf.js';
import { num } from '../core/maths.js';
import { clamp } from '../../../shared/core/limits.js';
import { TEST_MODE } from '../../../shared/core/runtime.js';

/* ---------- Feedback loops: a servo round the light ----------
   A servo (ELEC_KINDS.servo) whose input comes, by way of the electronics, from a photodiode and whose output, by way of
   the electronics, drives a part on the bench (a laser's frequency or power, an AOM, an EOM, a steering mirror, a mirror
   on a piezo) closes a loop through the light. The loop is solved in time: nothing is set to where it should end up, and
   the drive ends wherever the loop puts it.
   - The light at each moment is the bench's steady state with the drives where they stand then (the light crosses the
     bench in nanoseconds), traced on demand where the loop takes the drives (the optics map, below), except that the
     light a cavity stores follows the drive through the cavity's own decay time: one pole at its half-linewidth.
   - The electronics are stepped in time, each block by its own dynamics (its poles, worked out exactly over each step),
     the actuators by their own response (ACT_RESP), the photodiodes by their amplifiers' bandwidth. Tones far quicker
     than the loop (a PDH modulation, a lock-in's reference) are carried as tones whose amplitudes the loop moves, so a
     mixer brings them down as it does on the bench; slower tones and the noise are signals in time.
   - Where the loop ends, it is linearised: its loop gain, margins, and the noise each source leaves on the error and on
     the drives, closed loop, from 0.01 Hz to 10 GHz. Several servos on one bench are one system, solved together.
   - The bench's other drives move the light the loop reads: those slow enough for the loop's steps are followed (a
     modulator the loop levels out), one too quick for them is written on the light as sidebands where it can be, and
     stands at its mean where it cannot.
   What it returns is the servo's output, a signal as any other: where it ends, its swing where the loop oscillates, what
   it does as the other drives go through their cycle, and its noise. The network carries it to what it drives (solve,
   loopSeeds), and the bench stands, is averaged and is seen moving by it as by any other drive. */

/* ---------- the loops: the wiring from a servo to the light and back ---------- */
const nInOf = el => ELEC_KINDS[el.kind].ins.length;
function lpOutKeys(el) {
  if (el.kind === 'node' || el.kind === 'thru') return [pkey(el.id, 0)];
  const K = ELEC_KINDS[el.kind], n = K.ins.length, o = K.outs.map((_, j) => pkey(el.id, n + j));
  for (const q of K.late || []) if (q[1] === 'out') o.push(pkey(el.id, ELEC_IN.lateIx(K, q[0])));
  return o;
}
function lpInIdx(el) {
  if (el.kind === 'node' || el.kind === 'thru') return [0];
  const K = ELEC_KINDS[el.kind], o = K.ins.map((_, i) => i);
  for (const q of K.late || []) if (q[1] === 'in') o.push(ELEC_IN.lateIx(K, q[0]));
  return o;
}
let sysMemo = { key: null, S: null };
/* The servos round loops through the light, with every block, photodiode and drive in them: null when there are none */
export function loopSystem() {
  const wires = (project.fibres || []).filter(F => F.wire), servos = project.elements.filter(e => e.type === 'elec' && e.kind === 'servo');
  if (!servos.length) return null;
  const key = JSON.stringify([wires.map(F => [F.a, F.b]), servos.map(e => e.id), project.elements.filter(e => e.type === 'elec').map(e => e.id + e.kind)]);
  // (kept while the parts it holds are still the bench's own: a bench loaded afresh has new ones under the same ids)
  if (sysMemo.key === key && (!sysMemo.S || [...sysMemo.S.blocks, ...sysMemo.S.acts.map(a => a.el), ...sysMemo.S.dets.map(d => d.el)].every(e => getEl(e.id) === e))) return sysMemo.S;
  const feed = new Map(wires.map(F => [pkey(...F.b), F.a])), fan = new Map();
  for (const F of wires) { const k = pkey(...F.a); if (!fan.has(k)) fan.set(k, []); fan.get(k).push(F.b); }
  const loops = [];
  for (const S of servos) {
    // forward: from its output to the drives
    const acts = [], fwd = new Set(), seen = new Set();
    const go = k => { for (const b of fan.get(k) || []) { const bk = pkey(...b); if (seen.has(bk)) continue; seen.add(bk); const E = getEl(b[0]); if (!E) continue;
      if (E.type === 'elec') { if (!ELEC_KINDS[E.kind] || E.kind === 'scope' || E.kind === 'spec') continue; fwd.add(E); for (const o of lpOutKeys(E)) go(o); continue; }
      const X = ELEC.extra(E), base = portsOf(E).length - X.length, P = X[b[1] - base];
      if (P && P.elec === 'in' && E.type !== 'chopper') acts.push({ el: E, port: P.name, idx: b[1] }); } };
    go(pkey(S.id, nInOf(S)));
    // back: from its input to the photodiodes
    const dets = [], back = new Set(), res = new Map();
    const up = ik => {
      const src = feed.get(ik); if (!src) return false;
      const E = getEl(src[0]); if (!E) return false;
      if (E.type !== 'elec') {
        if (!isDet(E) || !ELEC.extra(E).length) return false;
        const n = portsOf(E).length, ch = E.qpd ? QPD_CH[src[1] - (n - QPD_CH.length)] : null;
        // (a balanced detector's monitors: each diode on its own)
        const mon = isPair(E) ? diodesOf(E)[src[1] - (n - 3)] : null, el = mon || E;
        if (!dets.some(d => d.el.id === el.id && d.ch === ch)) dets.push({ el, ch, idx: src[1] });
        return true;
      }
      if (E === S || !ELEC_KINDS[E.kind]) return false;
      if (res.has(E.id)) return res.get(E.id);
      res.set(E.id, false);
      let any = false;
      for (const i of lpInIdx(E)) if (up(pkey(E.id, i))) any = true;
      res.set(E.id, any); if (any) back.add(E);
      return any;
    };
    up(pkey(S.id, 0));
    if (acts.length && dets.length) loops.push({ servo: S, acts, dets, blocks: new Set([...fwd, ...back]) });
  }
  if (!loops.length) { sysMemo = { key, S: null }; return null; }
  // one system of them all: its servos, drives, photodiodes and blocks, the blocks in the order a step works them out
  const acts = [], dets = [], blocks = new Set();
  for (const L of loops) {
    for (const a of L.acts) if (!acts.some(q => q.el === a.el && q.port === a.port)) acts.push(a);
    for (const d of L.dets) if (!dets.some(q => q.el === d.el && q.ch === d.ch)) dets.push(d);
    blocks.add(L.servo); for (const b of L.blocks) blocks.add(b);
  }
  const order = [], mark = new Map();
  const visit = E => {
    if (mark.get(E.id) === 2) return;
    if (mark.get(E.id) === 1) return;              // (a loop in the electronics alone: the steady solve says so)
    mark.set(E.id, 1);
    for (const i of lpInIdx(E)) { const src = feed.get(pkey(E.id, i)), F = src && getEl(src[0]); if (F && blocks.has(F)) visit(F); }
    mark.set(E.id, 2); order.push(E);
  };
  for (const b of blocks) visit(b);
  const S = { loops, servos: loops.map(L => L.servo), acts, dets, blocks, order, feed };
  sysMemo = { key, S };
  return S;
}
/* the port an input of a system block takes its signal from: a block's output, a photodiode's, or one from outside */
const lpSrc = (Sys, el, i) => Sys.feed.get(pkey(el.id, i)) || null;

/* ---------- linear factors ----------
   Every block's dynamics as a product of first-order factors d + r / (s - lambda), complex: worked out exactly over a
   step for a signal held through it, and read at any frequency for a tone */
const fac = (d, lam, r) => ({ d, lam, r });
const lpW = f => 2 * Math.PI * f;
const butterPoles = n => Array.from({ length: n }, (_, k) => { const a = Math.PI * (2 * (k + 1) + n - 1) / (2 * n); return [Math.cos(a), Math.sin(a)]; });
function filterFactors(el) {
  const n = Math.max(1, Math.round(el.order || 1)), P = butterPoles(n);
  if (el.kind === 'lpf') { const w = lpW(el.fc); return P.map(p => fac([0, 0], [w * p[0], w * p[1]], [-w * p[0], -w * p[1]])); }
  if (el.kind === 'hpf') { const w = lpW(el.fc); return P.map(p => { const q = [p[0], -p[1]]; return fac([1, 0], [w * q[0], w * q[1]], [w * q[0], w * q[1]]); }); }
  // band-pass: each prototype pole p two factors, x/(x - x1) and (-p b)/(x - x2), x = s / w0, x1 x2 the roots of x^2 - p b x + 1
  const w0 = lpW(el.f0), b = el.bw / el.f0, F = [];
  for (const p of P) {
    const pb = [p[0] * b, p[1] * b], disc = [pb[0] * pb[0] - pb[1] * pb[1] - 4, 2 * pb[0] * pb[1]], sq = csqrt(disc);
    const x1 = [(pb[0] + sq[0]) / 2, (pb[1] + sq[1]) / 2], x2 = [(pb[0] - sq[0]) / 2, (pb[1] - sq[1]) / 2];
    F.push(fac([1, 0], [w0 * x1[0], w0 * x1[1]], [w0 * x1[0], w0 * x1[1]]), fac([0, 0], [w0 * x2[0], w0 * x2[1]], [-pb[0] * w0, -pb[1] * w0]));
  }
  return F;
}
const csqrt = a => { const r = Math.hypot(a[0], a[1]), t = Math.atan2(a[1], a[0]) / 2, s = Math.sqrt(r); return [s * Math.cos(t), s * Math.sin(t)]; };
const poleFac = (G, B) => fac([0, 0], [-lpW(B), 0], [G * lpW(B), 0]);
/* a chain of factors run in time: its states, its step's coefficients, and its response.
   Over a step its input goes in a straight line from where it stood to where it will stand, and each factor is worked out
   exactly for that. What comes out at the step's end is then a straight line in the input there: at(u) gives it with
   nothing moved, so that a loop's step can be tried until light and drives agree (timeRun), and keep() takes the last u tried */
function chain(F, dt0) {
  const n = F.length, arr = () => new Float64Array(n);
  const yr = arr(), yi = arr(), pr = arr(), pi = arr(), er = arr(), ei = arr(), ar = arr(), ai = arr(), br = arr(), bi = arr(), gr = arr(), gi = arr();
  let base = 0, slope = 1, last = 0;
  // (er: e^z; ar and br: what the input at the step's start and at its end each add; gr: what goes straight through at its end)
  const set = dt => {
    slope = 1; let si = 0;
    F.forEach((q, k) => {
      const zr = q.lam[0] * dt, zi = q.lam[1] * dt, ex = Math.exp(zr);
      er[k] = ex * Math.cos(zi); ei[k] = ex * Math.sin(zi);
      // y' = lambda y + r u: phi1 = (e^z - 1) / z, phi2 = (e^z - 1 - z) / z^2
      let p1, p2;
      if (Math.hypot(zr, zi) < 0.05) { p1 = [1, 0]; p2 = [0.5, 0]; let t = [1, 0], f = 1; for (let m = 1; m < 9; m++) { t = cmul(t, [zr, zi]); f *= m + 1; p1 = [p1[0] + t[0] / f, p1[1] + t[1] / f]; p2 = [p2[0] + t[0] / f / (m + 2), p2[1] + t[1] / f / (m + 2)]; } }
      else { p1 = cdiv([er[k] - 1, ei[k]], [zr, zi]); p2 = cdiv([p1[0] - 1, p1[1]], [zr, zi]); }
      const b = cmul([q.r[0] * dt, q.r[1] * dt], p2), a = cmul([q.r[0] * dt, q.r[1] * dt], [p1[0] - p2[0], p1[1] - p2[1]]);
      ar[k] = a[0]; ai[k] = a[1]; br[k] = b[0]; bi[k] = b[1]; gr[k] = b[0] + q.d[0]; gi[k] = b[1] + q.d[1];
      const s = slope * gr[k] - si * gi[k]; si = slope * gi[k] + si * gr[k]; slope = s;
    });
    open();
  };
  // (what would come out at the next step's end for nothing in: the straight line's foot)
  const open = () => {
    let or = 0, oi = 0;
    for (let k = 0; k < n; k++) {
      const r = er[k] * yr[k] - ei[k] * yi[k] + ar[k] * pr[k] - ai[k] * pi[k] + gr[k] * or - gi[k] * oi;
      oi = er[k] * yi[k] + ei[k] * yr[k] + ar[k] * pi[k] + ai[k] * pr[k] + gr[k] * oi + gi[k] * or; or = r;
    }
    base = or;
  };
  const C = {
    F, set,
    at(u) { last = u; return n ? base + slope * u : u; },
    keep() {
      let ur = last, ui = 0;
      for (let k = 0; k < n; k++) {
        const q = F[k], a = yr[k], b = yi[k];
        yr[k] = er[k] * a - ei[k] * b + ar[k] * pr[k] - ai[k] * pi[k] + br[k] * ur - bi[k] * ui;
        yi[k] = er[k] * b + ei[k] * a + ar[k] * pi[k] + ai[k] * pr[k] + br[k] * ui + bi[k] * ur;
        pr[k] = ur; pi[k] = ui;
        const o = yr[k] + q.d[0] * ur - q.d[1] * ui; ui = yi[k] + q.d[0] * ui + q.d[1] * ur; ur = o;
      }
      if (n) open();
      return ur;
    },
    // its input jumped to u at this very moment: its states as they were, and what comes out now
    jump(u) {
      let ur = u, ui = 0;
      for (let k = 0; k < n; k++) { const q = F[k]; pr[k] = ur; pi[k] = ui; const o = yr[k] + q.d[0] * ur - q.d[1] * ui; ui = yi[k] + q.d[0] * ui + q.d[1] * ur; ur = o; }
      if (n) open();
      last = u;
      return ur;
    },
    // where it would stand for a value held in for ever (its state set to that)
    hold(u) {
      let ur = u, ui = 0;
      for (let k = 0; k < n; k++) {
        const q = F[k], den = [-q.lam[0], -q.lam[1]];
        const y = Math.hypot(den[0], den[1]) > 0 ? cdiv(cmul(q.r, [ur, ui]), den) : [0, 0];
        yr[k] = y[0]; yi[k] = y[1]; pr[k] = ur; pi[k] = ui;
        const o = [y[0] + q.d[0] * ur - q.d[1] * ui, y[1] + q.d[0] * ui + q.d[1] * ur]; ur = o[0]; ui = o[1];
      }
      if (n) open();
      last = u;
      return ur;
    },
    H(f) { let h = hc.get(f); if (!h) { h = factorsH(F, f); hc.set(f, h); } return h; },
  };
  const hc = new Map();
  set(dt0);
  return C;
}

/* ---------- noise in time ----------
   A one-sided density S(f) as a series of n steps of dt: random phases and Gaussian amplitudes on the grid of an FFT */
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const seedOf = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
function fftIn(re, im, inv) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (inv ? 2 : -2) * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const p = i + k, q = p + len / 2, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr;
        re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
function noiseSeries(S, n, dt, seed) {
  let N = 1; while (N < n) N <<= 1;
  const re = new Float64Array(N), im = new Float64Array(N), df = 1 / (N * dt), r = rng(seed);
  const g = () => { const u = Math.max(1e-300, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  let any = false;
  for (let k = 1; k < N / 2; k++) {
    const s = S(k * df);
    if (!(s > 0)) continue;
    any = true;
    // (each bin and its mirror a cosine of variance s df: Re X has variance a^2, the pair gives (2/N)^2 a^2)
    const a = N / 2 * Math.sqrt(s * df);
    re[k] = a * g(); im[k] = a * g(); re[N - k] = re[k]; im[N - k] = -im[k];
  }
  if (!any) return null;
  fftIn(re, im, true);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = re[i] / N;
  return out;
}
const psdFn = psd => f => { if (!psd) return 0; const x = (Math.log10(Math.max(f, 1e-300)) + 2) * 20; if (x <= 0) return psd[0]; if (x >= ELEC_IN.NF - 1) return psd[ELEC_IN.NF - 1]; const i = Math.floor(x), t = x - i; return psd[i] * (1 - t) + psd[i + 1] * t; };

/* ---------- the optics map ----------
   Each photodiode's output (its amplifier's, as the steady solve gives it: DC, beat notes, noise) with the drives set to
   volts x, traced on demand on a grid fine enough for the narrowest thing the light goes through (a cavity's line, an
   atom's natural width, a fringe), and read between its points as a straight line */
const LOOP_EVALS = 400;
// how near what a photodiode is read as where a loop settles is to the light traced there, of its output
const LOOP_NEAR = 4e-6;
function featureWidth(a) {
  const el = a.el, port = a.port, W0 = [];
  const cavs = findCavities().filter(c => c.seen.linewidth > 0);
  if (isLaser(el) && port === 'fm') {
    const k = ELEC_IN.fmk(el) * 1e9;
    for (const c of cavs) W0.push(c.seen.linewidth / Math.abs(k));
    for (const e of project.elements) if (e.type === 'cell') for (const I of Object.values(ATOM_ISO)) W0.push(1 / (2 * Math.PI * I.D2.tau * 1e-9) / Math.abs(k));
  }
  if (el.type === 'mirror' && port === 'piezo') {
    const K = ELEC_IN.piezoK(el) * 1e-6;                     // mm a volt
    for (const c of cavs) if (c.surfaces && c.surfaces.includes(el.id) && c.fsr > 0) W0.push(c.lam0 * 1e-6 / 2 * (c.seen.linewidth / c.fsr) / Math.abs(K));
    const lam = (project.elements.find(isLaser) || {}).wavelength || 1000;
    W0.push(lam * 1e-6 / 4 / Math.abs(K));                   // a fringe as the arm moves: lambda/2 of path a quarter wave of travel
  }
  if (el.type === 'waveplate') W0.push(0.25 / Math.max(1e-9, Math.abs(num(el.retK, 0.1))));       // from half the light to all of it, between polarisers
  if (port === 'mod' && (el.type === 'eom' || el.kind === 'eom') || el.kind === 'ps') W0.push(Math.max(1e-6, num(el.vpi, 5)) / 2);
  return W0.length ? Math.min(...W0) : Infinity;
}
/* the bench as its photodiodes read it at each level of its drives so far, for one bench at rest (its key has every part of it
   but the circuit blocks): a servo's gain changed, or a run again in finer steps, asks for most of the same levels again */
const LEVELS = { key: '', kept: new Map() }, LEVELS_MOST = 2000;
function lightLevels() { const k = ELEC_IN.restKey(); if (LEVELS.key !== k) { LEVELS.key = k; LEVELS.kept = new Map(); } return LEVELS.kept; }
/* others: the bench's other drives, [{ el, port, v (its level), F (its quick part, as sidebands) }]; move(L): those the loop
   follows, each a coordinate more after the loop's own drives (x given without them: each at its v) */
function makeMap(Sys, others, quick) {
  const A = Sys.acts.map((a, k) => ({ ...a, F: quick[k] })), cache = new Map(), moved = [], whole = x => (x.length < A.length ? [...x, ...moved.slice(x.length - Sys.acts.length).map(o => o.v)] : x);
  let evals = 0, over = false, cell = null, settled = null, finer = false;
  // (a photodiode the bench's light model does not read, or whose output is not worked out, refuses the loop: it is
  // never closed on a reading of nothing)
  const levels = lightLevels(), at = (o, v) => [(o.all || [o]).map(b => [b.el.id, b.port]), v, o.F || 0];
  const exact = xv => {
    const k = JSON.stringify([Sys.dets.map(D => [D.el.id, D.ch || 0]), others.filter(o => !moved.includes(o)).map(o => at(o, o.v)), A.map((a, i) => at(a, xv[i]))]);
    let v = levels.get(k);
    if (!v) { v = traced(xv); if (!v.refused) { if (levels.size >= LEVELS_MOST) levels.clear(); levels.set(k, v); } }
    return v;
  };
  const traced = xv => ELEC_IN.withOptics(() => {
    for (const o of others) if (!moved.includes(o)) for (const b of o.all) ELEC_IN.applyDrive(b.el, o.v, b.port, o.F);
    A.forEach((a, k) => { for (const b of a.all || [a]) ELEC_IN.applyDrive(b.el, xv[k], b.port, a.F); });
  }, () => {
    const out = [];
    out.cavs = [];
    for (const D of Sys.dets) {
      const why = D.el.type === 'detector' ? detectorReading(D.el).refused : '';
      if (why) return { refused: D.el.name + ' reads nothing in the bench\u2019s light model (' + why + ')' };
      const P = ELEC_IN.zero('W'); P.dc = ELEC_IN.readDet(D);
      if (manyColours(D.el)) { P.I = ELEC_IN.zero('W'); P.I.dc = ELEC_IN.readMa(D); }
      if (!Number.isFinite(P.dc)) return { refused: D.el.name + '\u2019s light is not worked out' };
      out.cavs.push(viaCavity(D.el) ? ELEC_IN.levelCavs() : []);
      const S = ELEC_IN.detOutput(D.el, P, () => {}, D.ch);
      if (S.refused) return { refused: D.el.name + '\u2019s output is not worked out (' + S.refused + ')' };
      out.push({ dc: S.dc, mw: P.dc, T: S.tones.map(t => ({ f: t.f, re: t.re, im: t.im })), psd: S.psd });
    }
    return out;
  });
  const refuse = v => { if (v && v.refused) { if (!M.refused) M.refused = v.refused; return null; } return v; };
  // a cell of the grid is split in two along each drive (to a 256th of the grid at most) where the light at its middle
  // is not the mean of its corners, and only along the drives it is bent along (a laser going dark is a kink in its own
  // drive, whatever the others do): the light's own kinks and curves (a line's peak) are met
  // (splits: which are, for the run and, finer, for a cycle after it)
  const DEEP = 8, splits = [new Map(), new Map()], tones = (d, f) => { const T = d.T.find(t => Math.abs(t.f - f) <= 1e-9 * f); return T || { re: 0, im: 0 }; };
  // the cell volts x lie in, split as far as the light there is bent: each photodiode's corners, tone by tone
  const cellAt = xv => {
    const n = A.length;
    for (const l = A.map(() => 0); ;) {
      const h = M.h.map((v, a) => v / 2 ** l[a]), i0 = h.map((v, a) => Math.floor((xv[a] - M.x0[a]) / v)), C = [];
      for (let c = 0; c < (1 << n); c++) { const v = M.at(i0.map((i, a) => i + ((c >> a) & 1)), l); if (!v) return null; C.push(v); }
      if (l.every((q, a) => q < DEEP || A[a].two)) {
        const ck = l.join() + ':' + i0.join(',');
        const split = splits[+finer];
        let sp = split.get(ck);
        if (sp === undefined) { sp = M.bent(l, i0, C); if (!over) split.set(ck, sp); }
        if (sp) { for (const a of sp) l[a]++; continue; }
      }
      const dets = Sys.dets.map((D, j) => {
        const T = [];
        C.forEach((v, c) => { for (const q of v[j].T) {
          let t = T.find(p => Math.abs(p.f - q.f) <= 1e-9 * p.f);
          if (!t) T.push(t = { f: q.f, re: C.map(() => 0), im: C.map(() => 0) });
          t.re[c] += q.re; t.im[c] += q.im;
        } });
        return { dc: C.map(v => v[j].dc), mw: C.map(v => v[j].mw), T };
      });
      const Q = { h, i0, dets, w: new Array(C.length) };
      if (!over) cell = Q;
      return Q;
    }
  };
  const M = {
    x0: null, h: null, refused: '', get evals() { return evals; }, get most() { return LOOP_EVALS * (1 + moved.length); }, get over() { return over; },
    move(L) { for (const o of L) { moved.push(o); A.push(o); M.x0.push(o.v); M.h.push(o.h); } cell = null; for (const q of splits) q.clear(); },
    // on: for a cycle that goes on for ever, of which the loop leaves far less on the light than there is without it, cells
    // are split to a tenth of what does for the run that settles, as long as there are traces to spare; not in the
    // diffracted field, where a trace may be a second's work. Where the drives settled stays the light as traced there
    finer(on) {
      if (lightMode() === 'field' || on === finer) return;
      finer = on; cell = null;
      if (settled) { const { x, ex } = settled; settled = null; M.settle(x, ex); }
    },
    exact(xv) { evals++; M.say(); return refuse(exact(whole(xv))); },
    // (for the bar: the traces so far, had before this run of finer steps among them, and how far through what: the run (again:
    // a second or a finer one), a round of the cycle after it, or, the time all gone through, its loop gain where it ends)
    at0: 0, of: 0, had: 0, stage: {}, say() { hooks.jobSaid({ traces: M.had + evals, t: M.at0, of: M.of, ...M.stage }); },
    at(idx, l = []) {
      if (idx.length < A.length) idx = A.map((_, a) => idx[a] || 0);
      const k = idx.map((i, a) => i * 2 ** (DEEP - (l[a] || 0))).join(',').replace(/(,0)+$/, '');
      let v = cache.get(k);
      if (!v) { if (evals >= LOOP_EVALS * (1 + moved.length)) { over = true; return null; } evals++; v = exact(idx.map((i, a) => M.x0[a] + i * M.h[a] / 2 ** (l[a] || 0))); cache.set(k, v); M.say(); }
      return refuse(v);
    },
    // the drives a cell is to be split along, null where its middle is the mean of its corners: those with a side of the cell
    // whose own middle is off the mean of its ends, or all of them where none has (l: how far it is split along each already)
    bent(l, i0, C) {
      const free = A.flatMap((a, k) => (a.two ? [] : [k])), at = k => l.map((q, a) => q + (k === null ? +free.includes(a) : +(a === k))), tol1 = finer && evals < LOOP_EVALS * (1 + moved.length) * 0.75 ? 1e-3 : 1e-2;
      // (a chopper is open or shut, with nothing between)
      const low = C.map((_, c) => c).filter(c => A.every((a, k) => !a.two || !((c >> k) & 1)));
      const off = (mid, L, all) => {
        let dev = 0, scale = 0;
        mid.forEach((d, j) => {
          let m = 0; for (const c of L) m += c[j].dc / L.length;
          dev = Math.max(dev, Math.abs(d.dc - m)); scale = Math.max(scale, Math.abs(d.dc), ...all.map(c => Math.abs(c[j].dc)));
          for (const t of d.T) {
            let mr = 0, mi = 0; for (const c of L) { const q = tones(c[j], t.f); mr += q.re / L.length; mi += q.im / L.length; }
            dev = Math.max(dev, Math.hypot(t.re - mr, t.im - mi)); scale = Math.max(scale, Math.hypot(t.re, t.im), ...all.map(c => { const q = tones(c[j], t.f); return Math.hypot(q.re, q.im); }));
          }
        });
        return dev > tol1 * scale;
      };
      const all = low.map(c => C[c]), mid = M.at(i0.map((i, a) => (A[a].two ? i : 2 * i + 1)), at(null));
      if (!mid || !off(mid, all, all)) return null;
      if (free.length < 2) return free;
      const along = free.filter(k => low.some(c => {
        if ((c >> k) & 1) return false;
        const q = M.at(i0.map((i, a) => (a === k ? 2 * i + 1 : i + ((c >> a) & 1))), at(k));
        return !!q && off(q, [C[c], C[c | (1 << k)]], all);
      }));
      return along.length ? along : free;
    },
    // the photodiodes at volts x, between the grid's points (the cell last read in is kept: a settling drive stays in it)
    read(xv) {
      xv = whole(xv);
      const n = A.length, fr = new Array(n);
      let C = cell;
      for (let a = 0; C && a < n; a++) { fr[a] = (xv[a] - M.x0[a]) / C.h[a] - C.i0[a]; if (!(fr[a] >= 0 && fr[a] < 1)) C = null; }
      if (!C) { C = cellAt(xv); if (!C) return null; for (let a = 0; a < n; a++) fr[a] = (xv[a] - M.x0[a]) / C.h[a] - C.i0[a]; }
      const w = C.w;
      for (let c = 0; c < w.length; c++) { w[c] = 1; for (let a = 0; a < n; a++) w[c] *= (c >> a) & 1 ? fr[a] : 1 - fr[a]; }
      const sum = v => { let q = 0; for (let c = 0; c < w.length; c++) q += w[c] * v[c]; return q; };
      const out = C.dets.map(d => ({ dc: sum(d.dc), mw: sum(d.mw), T: d.T.map(t => ({ f: t.f, re: sum(t.re), im: sum(t.im) })) }));
      // (about where the loop settled: what the straight line is off the light traced there, whole at that place and gone
      // smoothly half a cell away)
      if (settled) {
        let k = 1; for (let a = 0; a < n; a++) k *= Math.max(0, 1 - ((xv[a] - settled.x[a]) / settled.h[a]) ** 2) ** 2;
        if (k > 0) settled.off.forEach((d, j) => { out[j].dc += k * d.dc; out[j].mw += k * d.mw; for (const t of d.T) addT(out[j].T, t.f, k * t.re, k * t.im); });
      }
      return out;
    },
    // The drives settled at x, where the light traced is ex: read as that there from now on. False: it was, to LOOP_NEAR
    settle(x, ex) {
      const R = M.read(x);
      if (!R || !ex || over) return false;
      const less = (R, j) => {
        const d = R[j], T = d.T.map(t => ({ f: t.f, re: -t.re, im: -t.im }));
        for (const t of ex[j].T) addT(T, t.f, t.re, t.im);
        return { dc: ex[j].dc - d.dc, mw: ex[j].mw - d.mw, T };
      };
      const far = R.some((_, j) => { const q = less(R, j), size = t => Math.hypot(t.re, t.im); return mostIn(q.T, size, Math.abs(q.dc)) > LOOP_NEAR * mostIn(ex[j].T, size, Math.abs(ex[j].dc)); });
      if (!far) return false;
      // (what is put right is what the straight lines alone are off, without what was put right before)
      settled = null;
      const bare = M.read(x), off = bare.map((_, j) => less(bare, j));
      settled = { ex, x: whole(x).slice(), h: cell.h.map(h => h / 2), off };
      return true;
    },
  };
  return M;
}
const addT = (T, f, re, im) => { for (const t of T) if (Math.abs(t.f - f) <= 1e-9 * f) { t.re += re; t.im += im; return; } T.push({ f, re, im }); };

/* ---------- each block in time ----------
   A signal is a slow value s and the tones too quick for the step, T ([{ f, re, im }]); a block hands on both */
function lockinRef(el, Ref) {
  // its reference as lockin() takes it: the lowest tone within a tenth of the strongest, at the harmonic asked for
  const pk = mostIn(Ref.tones, t => Math.hypot(t.re, t.im), 0);
  const fund = Ref.tones.filter(t => Math.hypot(t.re, t.im) >= 0.1 * pk).sort((a, b) => a.f - b.f)[0];
  if (!fund) return null;
  const h = Math.max(1, Math.round(el.harm)), fd = h * fund.f, th = h * (Math.atan2(fund.im, fund.re) + Math.PI / 2) - Math.PI / 2 + el.phase * Math.PI / 180;
  return { fd, th };
}
// (the tones a run has put into its values in time that no signal of the bench's brought there as a drive's or a wire's: a
// modulator's own drive as its light beats on a photodiode, two lasers' beat, what a mixer brings down. By frequency, how
// large each has been beside the value it is on: its cycle is theirs too, its steps are to follow the quickest of them, and
// at none of them is a swing the loop's own)
let runTones = new Map();
const inTime = (f, a, s) => { const k = Math.abs(f), v = a > 0 ? a / (a + Math.abs(s)) : 0; if (v > (runTones.get(k) || 0)) runTones.set(k, v); };
function mixT(A, B, k, fFast, t) {
  const o = { s: k * A.s * B.s, T: [] };
  for (const a of A.T) addT(o.T, a.f, k * a.re * B.s, k * a.im * B.s);
  for (const b of B.T) addT(o.T, b.f, k * b.re * A.s, k * b.im * A.s);
  for (const a of A.T) for (const b of B.T) {
    addT(o.T, a.f + b.f, 0.5 * k * (a.re * b.re - a.im * b.im), 0.5 * k * (a.re * b.im + a.im * b.re));
    const cr = 0.5 * k * (a.re * b.re + a.im * b.im), ci = 0.5 * k * (a.im * b.re - a.re * b.im), d = a.f - b.f;
    if (Math.abs(d) <= 1e-9 * Math.max(a.f, b.f)) o.s += cr;
    else if (Math.abs(d) <= fFast) { const w = lpW(d) * t; inTime(d, Math.hypot(cr, ci), o.s); o.s += cr * Math.cos(w) - ci * Math.sin(w); }
    else if (d > 0) addT(o.T, d, cr, ci); else addT(o.T, -d, cr, -ci);
  }
  return o;
}
const scaleT = (T, H) => T.map(q => { const h = H(q.f); return { f: q.f, re: q.re * h[0] - q.im * h[1], im: q.re * h[1] + q.im * h[0] }; });
/* a block's output held to +-lim at a step, as the steady solve holds it: the slow value alone, clamped; with quick tones
   on it that would reach the limit, the waveform they make about the slow value over their common period held there
   (clipSig), its tones read back, those slow enough for the step put into its value at t. Tones too far apart to follow
   so: refused (why is told, and the slow value clamped meanwhile) */
function clipT(s, T, lim, fFast, t, what, why) {
  if (!T.length) return { s: clamp(s, -lim, lim), T };
  let A = 0;
  for (const q of T) A += Math.hypot(q.re, q.im);
  if (Math.abs(s) + A <= lim) return { s, T };
  const S = ELEC_IN.zero();
  S.dc = s; S.tones = T.map(q => ({ f: q.f, re: q.re, im: q.im }));
  const C = ELEC_IN.clipSig(S, -lim, lim, what, () => {});
  if (C.refused) { why(what + ' clips, and its quick tones are too far apart in frequency to follow through one period'); return { s: clamp(s, -lim, lim), T }; }
  let v = C.dc;
  const out = [];
  for (const q of C.tones) { if (q.f <= fFast) { const w = lpW(q.f) * t; inTime(q.f, Math.hypot(q.re, q.im), v); v += q.re * Math.cos(w) - q.im * Math.sin(w); } else out.push({ f: q.f, re: q.re, im: q.im }); }
  return { s: v, T: out };
}
/* the signal from outside the loop at an input, in time: its DC, its slow tones as they stand at t, its quick ones as tones,
   and its noise (a series) */
function extIn(S, fFast) {
  const slow = S.tones.filter(q => q.f <= fFast), fast = S.tones.filter(q => q.f > fFast).map(q => ({ f: q.f, re: q.re, im: q.im }));
  return { dc: S.dc, slow, fast, psd: S.psd };
}

/* ---------- the solve ---------- */
// (landed: the last answer that came, { Sys, R }: what a servo's loop is shown as while the bench has moved on from it, as a
// sweep plays, and the next is worked out)
const LS = { busy: 0, cache: new Map(), asked: null, gen: 0, last: null, landed: null, told: null, ms: Infinity, at: 0, n: 0 }, LOOP_KEEP = 256;
const landed = Sys => LS.landed && LS.landed.Sys === Sys ? LS.landed.R : null;
const canHere = () => TEST_MODE || !hooks.fieldWorker();
/* what changes when a loop's answer comes or is let go */
export const loopLast = () => LS.last;
export const loopGen = () => LS.busy + '.' + LS.gen + '.' + LS.n;
/* where the loop's solve stands, for the steady solve's key */
export function loopState(lkey) {
  if (LS.busy) return '|open';
  if (!lkey || !loopSystem()) return '';
  return LS.cache.has(lkey) ? '|loop' : '|loopwait' + LS.gen;
}
const flat = (v, unit) => { const S = ELEC_IN.zero(unit || 'V'); S.dc = v; return S; };
const offOf = el => clamp(el.voff, el.vmin, el.vmax);
/* each servo's output, for the steady solve: at its offset in the open bench, else where its loop left it */
/* a loop still at work for a bench that has none (another was opened, or its servo unwired) is dropped: no one waits for it */
export function loopLeft() { if (LS.asked && !LS.busy && !STUDY.step && !loopSystem()) { LS.asked = null; hooks.fwDrop('loop'); } }
export function loopSeeds(lkey) {
  const M = new Map(), Sys = lkey ? loopSystem() : null;
  if (!Sys) { if (!LS.busy) LS.last = null; loopLeft(); return M; }
  if (LS.told && !LS.busy && LS.told.key === lkey) return seedsOf(Sys, LS.told.R);
  if (!LS.busy) LS.last = lkey;
  if (LS.busy) { for (const S of Sys.servos) M.set(S.id, { S: flat(offOf(S)), notes: [] }); return M; }
  let R = LS.cache.get(lkey);
  if (!R && STUDY.step && !LS.busy) R = studyAnswer('loop|' + lkey, () => { const o = loopRun(); keepLoop(lkey, o); return o; }, () => hooks.fwRequest('loop', 'loop', {}).then(o => { if (!o || !o.R) return undefined; keepLoop(lkey, o.R); LS.gen++; return o.R; })) || null;
  else if (!R && canHere()) { R = loopRun(); keepLoop(lkey, R); }
  if (!R && !STUDY.step) askLoop(lkey);
  if (R && !STUDY.step) LS.landed = { Sys, R };
  // (one still at work for a bench since moved on from, its answer here already: dropped)
  if (R && !STUDY.step && LS.asked && LS.asked !== lkey && !hooks.playing()) { LS.asked = null; hooks.fwDrop('loop'); }
  return seedsOf(Sys, R, R || STUDY.step ? null : landed(Sys));
}
/* the servos' outputs from an answer (or the last one that came, old); acts: the noise each of the loop's drives has with
   the loop closed, by part and input */
function seedsOf(Sys, R, old) {
  const M = new Map(), use = R || old;
  M.acts = new Map((use && use.acts || []).filter(a => a.psd && !(use.servos && Object.values(use.servos).some(q => q.osc))).map(a => [pkey(a.id, a.port), a]));
  for (const S of Sys.servos) {
    const Q = R && R.servos[S.id], was = old && old.servos[S.id];
    // (an oscillating loop's noise is of the unstable place it swings about: left out)
    const held = q => { const o = flat(q.u); if (q.tones) o.tones = q.tones.map(t => ({ ...t })); if (q.psdU && !q.osc) o.psd = Float64Array.from(q.psdU); return o; };
    // (a loop that could not be solved: its output is not worked out, and nor is anything it drives)
    if (Q && Q.refused) M.set(S.id, { S: ELEC_IN.refusedSig('V', Q.refused, 'the servo\u2019s loop is not solved'), notes: Q.notes || [] });
    else if (Q) M.set(S.id, { S: held(Q), notes: Q.notes || [], osc: !!Q.osc });
    // (still being worked out: where the last answer left it, else at its offset)
    else M.set(S.id, { S: was && !was.refused ? held(was) : flat(offOf(S)), notes: [R ? 'Not in a loop through the light' : 'Working out the loop\u2026'], osc: !!(was && was.osc) });
  }
  return M;
}
/* Where a servo's drives stand on the bench: where its loop leaves them, on the page and in every worker; at rest while a
   study reads the bench (a scan, the optimiser: it reads the loop closed only where that is asked for, loopEnded) */
export const loopAtRest = () => !LS.busy && !!(STUDY.step || LS.told && LS.told.rest);
/* The lock as it can be played in Slow motion (ui/drives.js): the run the loop was solved over, from its beginning to where it
   ends; null with none solved. And the run at the moment on show while it is: { R, T }, a worker's { now } the levels it was
   told; null while sweeps play, each step of which is shown where its own loop ends */
export function lockRun() {
  const Sys = loopSystem();
  if (!Sys || loopAtRest() || Sys.servos.every(S => S.lock === 'off')) return null;
  const R = LS.last && LS.cache.get(LS.last) || landed(Sys);
  return R && R.t && R.t.length > 1 && R.acts.length ? { id: LOCK_ID, lock: true, run: R.t[R.t.length - 1], f: 1 / R.t[R.t.length - 1], from: Sys.servos.map(S => S.id), to: [] } : null;
}
export function lockNow() {
  if (LS.busy) return null;
  if (LS.told) return LS.told.now ? LS.told : null;
  const T = viewTime();
  if (!(CLOCK.run > 0) || T === null || loopAtRest() || hooks.playing()) return null;
  const R = LS.last && LS.cache.get(LS.last);
  return R && R.t && R.t.length > 1 && R.acts.length ? { R, T } : null;
}
/* a series of the run at time T */
function runAt(t, v, T) {
  const n = t.length - 1, x = clamp((T - t[0]) / ((t[n] - t[0]) || 1), 0, 1) * n, i = Math.min(n - 1, Math.floor(x));
  return v[i] + (v[i + 1] - v[i]) * (x - i);
}
/* where one of the loop's drives stands at that moment, null for a drive that is not the loop's */
export function lockLevel(L, id, port) {
  if (L.now) { const q = L.now.find(a => a[0] === id && a[1] === port); return q ? q[2] : null; }
  const a = L.R.acts.find(q => q.id === id && q.port === port);
  return a ? runAt(L.R.t, a.x, L.T) : null;
}
/* a port's own voltage through the run, for a scope wired to it: { t, v }, null where the run did not go through it */
export function lockPort(L, k) { const v = L.R && L.R.ports && L.R.ports.get(k); return v && v.length === L.R.t.length ? { t: L.R.t, v } : null; }
export const lockSample = runAt;

/* what the page's bench stands by, sent with it to a worker (page/workers.js fwProject); and a worker's side of it, once the
   bench is loaded: the answer is that bench's (key), and any other bench's, a sweep's step, is worked out there */
export function loopSent() {
  const Sys = loopSystem();
  if (!Sys) return null;
  if (loopAtRest()) return { rest: true };
  const R = LS.cache.get(ELEC_IN.loopKey()) || landed(Sys);
  if (!R) return { R: null, old: true };
  const L = lockNow(), now = L && L.R.acts.map(a => [a.id, a.port, lockLevel(L, a.id, a.port)]);
  return { ...(now ? { now } : {}), old: R !== LS.cache.get(ELEC_IN.loopKey()), R: { servos: Object.fromEntries(Object.entries(R.servos).map(([id, q]) => [id, q.refused ? { refused: q.refused } : { u: q.u, tones: q.tones, osc: q.osc ? 1 : 0, psdU: Array.from(q.psdU || []) }])), acts: R.acts.map(a => ({ id: a.id, port: a.port, still: a.still, psd: a.psd ? Array.from(a.psd) : null })) } };
}
/* The answer a worker had for the bench it traced (a sweep's step), for the page to keep as its own: by the bench without the
   counts the page and a worker each keep of their own (elec.js restSaid) */
const ownCounts = () => ELEC_IN.restKey().slice(0, -ELEC_IN.restSaid().length || undefined);
export function loopGive() {
  if (LS.busy || loopAtRest() || !loopSystem()) return null;
  const k = ELEC_IN.loopKey(), R = LS.cache.get(k);
  return R ? { said: k.slice(ownCounts().length), R: Object.assign({}, R, { ports: null }) } : null;
}
export function loopTake(o) { if (o) keepLoop(ownCounts() + o.said, o.R); }
/* (a step is not shown by an answer of another bench, as the page shows its own bench meanwhile: worked out there) */
export function loopStep() { if (LS.told && LS.told.old) LS.told = null; }
export function loopTold(q) { LS.told = q ? Object.assign({ key: q.rest ? '' : ELEC_IN.loopKey() }, q) : null; }
/* what read makes of the bench's light with the answer just worked out here standing on its drives, whatever answer the page
   said it was showing as it asked (told); the light and that put back after */
export function loopLit(R, read) {
  const told = LS.told, back = holdTrace();
  LS.told = null; keepLoop(ELEC_IN.loopKey(), R);
  try { traceScene(); return read(); } finally { LS.told = told; LS.n++; back(); }
}
function keepLoop(lkey, R) { LS.n++; LS.cache.set(lkey, R); if (LS.cache.size > LOOP_KEEP) LS.cache.delete(LS.cache.keys().next().value); }
/* A new request for the loop drops the one being solved for the bench as it was: right for an edit, but a sweep playing
   changes the bench quicker than a loop is solved, and none would ever be finished. So while one plays, or where the last
   took under LOOP_WAIT, the one at work is let finish, and the next asked for as its answer comes (the panel then reads
   the loop again). For LOOP_WAIT at most: the last may have been another bench's, or this one's before a change that made
   it slow */
const LOOP_WAIT = 3000;
function askLoop(lkey) {
  if (LS.asked === lkey) return;
  if (LS.asked && (hooks.playing() || LS.ms < LOOP_WAIT && performance.now() - LS.at < LOOP_WAIT)) {
    if (!hooks.playing() && !LS.timer) LS.timer = setTimeout(() => { LS.timer = 0; if (LS.asked) hooks.answered(); }, Math.max(0, LOOP_WAIT - (performance.now() - LS.at)) + 1);
    return;
  }
  LS.asked = lkey; LS.at = performance.now();
  const Sys = loopSystem();
  hooks.fwRequest('loop', 'loop', {}).then(o => {
    if (LS.asked === lkey) LS.asked = null;
    if (!o || !o.R) return;
    keepLoop(lkey, o.R); LS.gen++; LS.ms = o.R.ms;
    // (the answer the readouts show meanwhile, though the bench may be past it: a sweep's playing leaves each behind)
    if (loopSystem() === Sys) LS.landed = { Sys, R: o.R };
    // (the drives have moved: the bench is traced with them there, by the worker as it solved them)
    if (!hooks.playing()) { if (o.trace) offerTrace(o.trace.rest, o.trace.T, o.trace.ms, o.trace.V); traceScene(); }
    hooks.answered();
  }).catch(err => { hooks.fwGiveUp(err); if (LS.asked === lkey) LS.asked = null; });
}
/* A sweep's step as it is set: is its loop still to be solved? It is asked for if so. The step waits for it (ui/optimise.js
   loopStepped), so a servo's figures, its drives and the light are always of the setting on show, and never of one the
   sweep has gone on from */
export function loopWaits() {
  if (canHere() || LS.busy || STUDY.step || LS.told || !loopClosedHere()) return false;
  const k = ELEC_IN.loopKey();
  if (!k || LS.cache.has(k)) return false;
  askLoop(k);
  return true;
}
/* the loop's answer for a servo as the bench stands, for its panel; while that is worked out, the last answer that came
   (old: true), of the bench a moment before; null before there is one */
export function loopOf(el) {
  solve();
  const now = LS.last && LS.cache.get(LS.last), R = now || LS.last && landed(loopSystem());
  return R && R.servos && R.servos[el.id] ? Object.assign({ ...(now ? {} : { old: true }), evals: R.evals, ms: R.ms, t: R.t, acts: R.acts, f: R.f, dt: R.dt, N: R.N, loopNotes: R.notes }, R.servos[el.id]) : null;
}
/* The bench's servo loops as its figures stand: null with no loop through the light, or with every servo's lock off; else
   { servos, refused (not solved, so the drives are at rest), R: the answer for the bench as it is, or null while it is
   worked out, old: the last one that came } */
export function loopStand() {
  const Sys = loopSystem();
  if (!Sys || Sys.servos.every(S => S.lock === 'off')) return null;
  solve();
  const R = (LS.last && LS.cache.get(LS.last)) || null, old = R ? null : landed(Sys), Q = R || old;
  return { servos: Sys.servos, dets: Sys.dets, R, old, refused: !!Q && Sys.servos.every(S => (Q.servos[S.id] || {}).refused) };
}
/* a photodiode the loops of the answer R read, none of which is known to hold: { ok: false, or null where it is not known, why }
   (null where one does, and where the answer has nothing to say of it) */
export function notHeld(R, el) {
  const Sys = loopSystem(), Q = Sys && R ? Sys.loops.filter(L => L.servo.lock !== 'off' && L.dets.some(d => d.el === el)).map(L => (R.servos[L.servo.id] || {}).hold) : [];
  return Q.length && Q.every(h => h && !h.ok) ? Q.find(h => h.ok === false) || Q[0] : null;
}
/* whether a loop is closed on the bench at all, solved or not (cheap: asked at every look at the Scan tab) */
export const loopClosedHere = () => { const Sys = loopSystem(); return !!Sys && Sys.servos.some(S => S.lock !== 'off'); };
/* read() with the bench as the loops leave it: every drive where the loop ends and the other drives at their mean, the
   bench traced there and put back. { v }, v null while the loop is being worked out; { refused } where it cannot be.
   (What read() needs of a worker is worked out here and now: a worker is given the bench with its drives at rest) */
export function loopEnded(read) {
  const L = loopStand(), S = STUDY.step, waits = S && S.waits;
  if (!L || L.refused || !L.R) return { v: null, refused: !!L && L.refused };
  if (S) S.waits = false;
  try { return { v: ELEC_IN.withOptics(() => { for (const d of L.R.drives) { const el = getEl(d.id); if (el) ELEC_IN.applyDrive(el, d.v, d.port, d.F); } }, read) }; } finally { if (S) S.waits = waits; }
}
function lpBenchKey() {
  const els = project.elements.filter(e => e.type === 'elec' && ELEC_KINDS[e.kind]);
  return ELEC_IN.restKey() + '|' + JSON.stringify([els.map(e => { const { x, y, angle, name, bench, sweeps, ...rest } = inOrder(e); return rest; }), (project.fibres || []).filter(F => F.wire).map(F => [F.a, F.b])]);
}

/* the actuator's drive in the units it moves: a laser's frequency, a piezo's travel, a mirror's turn */
export function actUnit(el, port) {
  if (isLaser(el) && port === 'fm') return { k: ELEC_IN.fmk(el) * 1e9, unit: 'Hz', what: 'frequency' };
  if (isLaser(el) && port === 'mod') return { k: ELEC_IN.modk(el), unit: '%', what: 'power' };
  if (el.type === 'mirror' && port === 'piezo') return { k: ELEC_IN.piezoK(el), unit: 'nm', what: 'position' };
  if (el.type === 'mirror' && (port === 'turn' || port === 'tip')) return { k: num(el.steerK, 1), unit: '°', what: port === 'turn' ? 'turn' : 'tip' };
  if (el.type === 'waveplate') return { k: num(el.retK, 0.1), unit: 'waves', what: 'retardance' };
  return { k: 1, unit: 'V', what: 'drive' };
}

/* The whole solve: the open bench, the map, the time run, the linear analysis where it ends. Plain data back. */
export function loopRun() {
  // (asked for by the bench's own key, with none to solve it but the page: the light on show is left as it was)
  LS.busy++;
  const back = holdTrace();
  try { return loopRun0(); } finally { back(); LS.busy--; }
}
function loopRun0(finer, had = 0) {
  const t0 = Date.now(), Sys = loopSystem();
  if (!Sys) return { key: null, servos: {}, acts: [], notes: [] };
  const key = lpBenchKey(), notes = [], servoNotes = new Map(Sys.servos.map(S => [S.id, []]));
  const noteAll = m => { for (const S of Sys.servos) servoNotes.get(S.id).push(m); };
  // (a loop that cannot be solved is refused, as a block is: its output is not worked out, never left at its offset as
  // if that were where the loop ends)
  const fail = (m, evals = 0) => { noteAll(m); return { key, servos: Object.fromEntries(Sys.servos.map(S => [S.id, { u: offOf(S), refused: 'its loop is not solved', notes: servoNotes.get(S.id) }])), acts: [], notes, evals, ms: Date.now() - t0 }; };
  traceScene();
  // a cavity's storage, its lag and its line are solved only in the diffracted field: in the other models a loop through
  // one is not closed (in Rays, too, its light reaches a photodiode by many paths, which rays do not read)
  const viaCav = lightMode() !== 'field' && Sys.dets.find(D => throughCavity(D.el));
  if (viaCav) return fail(viaCav.el.name + ' reads light that has come through a cavity, whose storage, lag and line are solved only in the diffracted field: the loop is not solved in ' + (lightMode() === 'gauss' ? 'Gaussian beams' : 'Rays') + '. Settings \u203a Diffracted field solves it');
  // the bench open: what reaches every input from outside the loops, with each servo at its offset
  const R0 = solve();
  const sigAt = src => (src && R0.out.get(pkey(...src))) || null;
  traceScene();
  // a cavity held on resonance by the tracer (its "lock" setting, the default) has nothing to lock to: its light is
  // always where the resonance is. It must stand as built.
  const cavs = findCavities();
  if (Sys.dets.some(D => viaCavity(D.el)) && cavs.some(c => ((project.cavityLock || {})[c.id] || 'lock') === 'lock'))
    return fail('Its photodiode reads the light through a cavity held on resonance (the cavity\u2019s Resonance setting is \u201cLocked\u201d): set it to \u201cAs built\u201d, so the light meets the cavity as the lengths and the wavelength have it');
  // a signal into the loop that is not worked out (clipped upstream past what can be followed, or a photodiode the light
  // model does not read): the loop is not closed on it
  for (const D of Sys.dets) {
    const S = R0.out.get(pkey(D.el.pairOf || D.el.id, D.idx)), why = D.el.type === 'detector' ? detectorReading(D.el).refused : '';
    if (why) return fail(D.el.name + ' reads nothing in the bench\u2019s light model (' + why + '): the loop is not closed on it, and is not solved');
    if (S && S.refused) return fail(D.el.name + '\u2019s output is not worked out (' + S.refused + '): the loop is not closed on it, and is not solved');
  }
  for (const E of Sys.order) for (const i of lpInIdx(E)) {
    const s = lpSrc(Sys, E, i), F = s ? getEl(s[0]) : null;
    if (!s || (F && (Sys.blocks.has(F) || isDet(F)))) continue;
    const S = R0.out.get(pkey(...s));
    if (S && S.refused) return fail('The signal into ' + E.name + ' from ' + (F ? F.name : 'outside the loop') + ' is not worked out (' + S.refused + '): the loop is not solved');
  }
  // every drive on the bench, through its part's own response; what of each is too quick for the light's way across the
  // bench is written on the light as sidebands, as in every other trace (engines/elec.js fastPlan)
  const all = [], through = (S, el, port) => { const Fa = actFactors(el, port); return Fa.length ? ELEC_IN.through(S, f => factorsH(Fa, f), S.unit) : S; };
  for (const E of project.elements) {
    if (E.type === 'elec') continue;
    if (E.type === 'chopper') { all.push({ el: E, port: null, S: ELEC_IN.chopKept(E), src: E.id }); continue; }
    const X = ELEC.extra(E), base = portsOf(E).length - X.length;
    X.forEach((P, k) => {
      if (P.elec !== 'in') return;
      const src = Sys.feed.get(pkey(E.id, base + k)), S = sigAt(src);
      if (S && !S.refused) all.push({ el: E, port: P.name, S: through(S, E, P.name), src: pkey(...src), act: Sys.acts.findIndex(a => a.el === E && a.port === P.name) });
    });
  }
  const quick = ELEC_IN.quickPlan(all.filter(d => d.port)), of = d => (quick && quick.get(d)) || null;
  // the ones that are not the loop's: each at its mean, those on one output together
  const others = [];
  for (const d of all) if (!(d.act >= 0)) {
    const q = of(d), S = q ? q.slow : d.S, was = !q && others.find(o => o.src === d.src && !o.F && !o.two && d.port && JSON.stringify([o.S.dc, o.S.tones]) === JSON.stringify([S.dc, S.tones]));
    if (was) was.all.push(d); else others.push({ el: d.el, port: d.port, src: d.src, all: [d], S, v: d.port ? S.dc : 1, F: q ? q.F : undefined, two: !d.port });
  }
  // where the drives start: as the open bench has them
  const A = Sys.acts, x0 = A.map(a => { const S = sigAt(Sys.feed.get(pkey(a.el.id, a.idx))); return S ? S.dc : 0; });
  const Map0 = makeMap(Sys, others, Sys.acts.map((_, k) => { const q = of(all.find(d => d.act === k)); return q ? q.F : undefined; }));
  // the drives' range: each servo's output from its lowest to its highest, through the blocks between
  const range = A.map(() => [Infinity, -Infinity]);
  for (const ends of [Sys.servos.map(S => S.vmin), Sys.servos.map(S => S.vmax)]) {
    const P = staticPorts(Sys, R0, ends, null);
    A.forEach((a, k) => { const S = P.get(srcKey(Sys, a.el, a.idx)); const v = S ? S.dc : x0[k]; range[k][0] = Math.min(range[k][0], v, x0[k]); range[k][1] = Math.max(range[k][1], v, x0[k]); });
  }
  Map0.x0 = x0; Map0.had = had; if (finer) Map0.stage = { again: 'finer' };
  Map0.h = A.map((a, k) => { const span = Math.max(1e-9, range[k][1] - range[k][0]); return Math.max(span * 1e-9, Math.min(featureWidth(a) / 8, span / 32)); });
  // the electronics' own signals at the start, and the step
  const Sv = Sys.servos, tsim = Math.max(...Sv.map(S => Math.max(1e-9, S.tsim))), tOn = Sv.map(S => Math.max(0, S.ton));
  const corners = [];
  for (const E of Sys.order) {
    if (E.kind === 'amp' || E.kind === 'tia') corners.push(E.bw);
    if (E.kind === 'lpf' || E.kind === 'hpf') corners.push(E.fc);
    if (E.kind === 'bpf') corners.push(E.f0 + E.bw);
    if (E.kind === 'servo') { corners.push(E.bw); if (E.ki && E.kp) corners.push(Math.abs(E.ki / E.kp) / (2 * Math.PI)); if (E.kd) corners.push(E.fd); }
    if (E.kind === 'lockin') corners.push(1 / (2 * Math.PI * Math.max(1e-9, E.tau)));
  }
  for (const a of A) for (const q of actFactors(a.el, a.port)) corners.push(Math.hypot(q.lam[0], q.lam[1]) / (2 * Math.PI));
  for (const D of Sys.dets) corners.push(D.el.bandwidth || 0);
  const cavPole = D => viaCavity(D.el) ? cavs.filter(c => c.seen.linewidth > 0).map(c => c.seen.linewidth / 2) : [];
  for (const D of Sys.dets) corners.push(...cavPole(D));
  // the start's loop gain, for how quickly the loop itself moves
  const lin0 = linear(Sys, R0, Map0, x0, Sv.map(offOf), cavPole, true);
  // the step: twenty to the quickest thing that matters, a corner up to thirty times the loop's own frequencies (where it
  // settles, where its phase turns through 180 degrees); a pole far past them is still met exactly over a step, its lag kept.
  // Where it settles is its unity gain, but with a large phase margin the closed loop's own corner, 1 + L turned by 45
  // degrees: a proportional gain of about 1 stays near unity far past anything that moves
  let fLoop = 0, fUnity = 0;                       // (fUnity: where it settles)
  const dtMin = tsim / 1e6, dtMax = tsim / 2e4, seen = f => f > 0 && isFinite(f) && 1 / (20 * f) >= dtMin;
  if (lin0) {
    const own = lin0.servos.flatMap(q => (q.fu > 0 && !(q.pm > 100) ? [q.fu] : [])).concat(lin0.servos.some(q => q.pm > 100) ? lin0.turns : []).filter(seen);
    corners.push(...own);
    fUnity = Math.max(0, ...own); fLoop = Math.max(fUnity, ...lin0.servos.map(q => q.f180).filter(seen));
  }
  const fine = corners.filter(f => seen(f) && !(fLoop > 0 && f > 30 * fLoop)).map(f => 1 / (20 * f));
  const dtSet = Math.min(...Sv.map(S => S.dt > 0 ? S.dt : Infinity));
  const dt = finer || (isFinite(dtSet) ? Math.max(dtMin, dtSet) : Math.max(dtMin, Math.min(dtMax, ...fine)));
  const N = Math.max(10, Math.ceil(tsim / dt)), fFast = 1 / (10 * dt);
  // (what the bench has on the light, or brings into the loop by a wire, quicker than that: the strongest tones of each signal
  // as far as thirty times where the loop settles, past which a loop leaves the light as it is to a thousandth. At its mean
  // through the run, and followed in finer steps in the cycle after it. beats: the light's own, a modulator's own drive)
  const sizeT = t => Math.hypot(t.re, t.im), strong = T => { const pk = mostIn(T, sizeT, 0); return T.filter(t => sizeT(t) > 0.1 * pk); };
  const beats = (Map0.at(A.map(() => 0)) || []).map(d => d.T.filter(t => sizeT(t) > 1e-6 * Math.abs(d.dc)));
  const wired = Sys.order.flatMap(E => lpInIdx(E).map(i => { const s = lpSrc(Sys, E, i), F = s && getEl(s[0]), S = s && !(F && (Sys.blocks.has(F) || isDet(F))) && R0.out.get(pkey(...s)); return S ? S.tones : []; }));
  const fQuick = Math.max(fFast, ...[...others.map(o => o.S.tones), ...wired, ...beats].flatMap(strong).map(t => t.f).filter(f => f <= 30 * fUnity));
  const follow = others.filter(o => o.S.tones.some(q => q.f > 0 && q.f <= fQuick && Math.hypot(q.re, q.im) > 0));
  for (const o of follow) { const w = 2 * o.S.tones.reduce((a, q) => a + Math.hypot(q.re, q.im), 0); o.h = o.two ? 1 : Math.max(w * 1e-9, Math.min(featureWidth(o) / 8, w / 16)); }
  Map0.move(follow);
  for (const o of others) if (!follow.includes(o) && o.S.tones.length) notes.push(o.el.name + '\u2019s drive is quicker than the loop\u2019s steps (' + fmtTime(dt) + ') can follow: the loop has it at its mean');
  // (and those written on the light as sidebands, which no step of the loop meets: said for each, by its strongest tone past what
  // the cycle follows. Not where the loop reads the light at such a tone itself, through a mixer or a lock-in, as a PDH's does)
  const mixes = Sys.order.some(E => E.kind === 'mixer' || E.kind === 'lockin'), said = new Set();
  if (!mixes) for (const d of all) if (!(d.act >= 0) && of(d) && !said.has(d.el.id)) {
    const past = d.S.tones.filter(t => t.f > fQuick);
    if (!past.length) continue;
    said.add(d.el.id);
    notes.push(d.el.name + '\u2019s drive at ' + ELEC.fmtHz(past.reduce((a, t) => (sizeT(t) > sizeT(a) ? t : a)).f) + ' does not go through the loop: it is quicker than the loop\u2019s steps (' + fmtTime(dt) + ') can follow, and stays on the light as with no servo');
  }
  // the run
  // (the noise's seed is the bench's alone, not the counts the page and each worker keep of their own: one bench, one run)
  const how = { x0, range, dt, N, fFast, fQuick, fUnity, tOn, cavPole, follow, seed: seedOf(key.slice(ownCounts().length)), noise: new Map() };
  let run = timeRun(Sys, R0, Map0, how), end = null;
  const ran = () => !Map0.refused && !run.refused;
  if (ran()) end = Map0.exact(run.xEnd);
  // (the straight lines between traces are a little off the light, and the loop settles that far off its set point: run
  // again with the light as traced where it settled, so its error is nothing on the bench too)
  // (and again, up to three times: a run so put right settles a little way from where the last did, on straight lines still)
  for (let i = 0; i < 3 && ran() && !run.osc.some(Boolean) && !run.rings.some(Boolean) && !run.moving.some(Boolean) && Map0.settle(run.xEnd, end); i++) {
    Map0.stage = { again: ['second', 'third', 'fourth'][i] };
    run = timeRun(Sys, R0, Map0, how);
    if (ran()) end = Map0.exact(run.xEnd);
  }
  if (Map0.refused || run.refused) return fail((Map0.refused || run.refused) + ': the loop is not solved', Map0.evals);
  if (Map0.over) notes.push('The drive went further than ' + LOOP_EVALS + ' traces of the bench reach: the loop is solved to ' + fmtTime(run.tEnd) + ', where the traces ran out');
  if (run.left.length) notes.push('What the light has on it at ' + run.left.slice(0, 3).map(ELEC.fmtHz).join(', ') + ' is quicker than the loop\u2019s steps (' + fmtTime(dt) + ') can follow: the loop has it at its mean');
  if (run.apart) notes.push('The bench\u2019s other slow signals share no cycle: the loop has them as they stand as its run ends');
  // where it ends: the drives' and the outputs' mean over its last tenth
  const xEnd = run.xEnd, uEnd = run.uEnd;
  Map0.stage = { part: 'ends' }; Map0.at0 = Map0.of;
  const lin = linear(Sys, R0, Map0, xEnd, uEnd, cavPole, false, run.limits, end);
  // (a loop that would swing there quicker than the steps can show, which the steps then hold where it does not stay: run
  // again in steps that follow it, or, where that is more of them than a run has, not solved)
  if (lin && lin.swings > 0 && !run.osc.some(Boolean) && 1 / (10 * lin.swings) < dt) {
    const want = 1 / (20 * lin.swings);
    if (want >= dtMin && !isFinite(dtSet)) return loopRun0(want, had + Map0.evals);
    return fail('Past its gain margin where it ends, it would oscillate at about ' + ELEC.fmtHz(lin.swings) + ', quicker than its steps (' + fmtTime(dt) + ') can follow: the loop is not solved. ' + (isFinite(dtSet) ? 'A Time step of ' + fmtTime(want) + ' or less' : '\u201cLoop solved for\u201d ' + fmtTime(want * 1e6) + ' or less') + ' follows it', Map0.evals);
  }
  const out = { key, t: run.t, ports: new Map([...run.ports].map(([k, v]) => [k, Float32Array.from(v)])), f: Array.from(ELEC_IN.FG), dt, N: run.n, evals: had + Map0.evals, ms: 0, servos: {}, acts: [], notes,
    // (every drive as the loop leaves it: loopEnded)
    drives: [...others.flatMap(o => o.all.map(d => ({ id: d.el.id, port: d.port, v: o.v, F: o.F }))), ...A.map((a, k) => ({ id: a.el.id, port: a.port, v: xEnd[k] }))],
    // (what each photodiode in the loop reads there, for the readouts, and with something still going on, the loop's swing or
    // another drive's cycle, its mean over that, which is not its light with each drive at its mean: engines/elec.js loopReading)
    dets: Object.fromEntries(Sys.dets.map((D, j) => [D.el.id, D.ch ? null : run.reads ? run.reads[j] : end ? { V: end[j].dc, mw: end[j].mw } : null]).filter(q => q[1])) };
  Sv.forEach((S, i) => {
    const q = lin ? lin.servos[i] : null, nts = servoNotes.get(S.id);
    if (lin && lin.servos[i].limit) nts.push('Its integrator stands at its limit (' + fmtV(S.ilim) + ')');
    const atRail = Math.abs(uEnd[i] - S.vmin) < 1e-9 * Math.max(1, Math.abs(S.vmin)) || Math.abs(uEnd[i] - S.vmax) < 1e-9 * Math.max(1, Math.abs(S.vmax));
    if (atRail) nts.push('Its output ends at the end of its range');
    // (held at its rail, its loop passes nothing on where it ends: whether its sign is wrong is read where it started)
    if ((q && q.wrongSign) || (atRail && lin0 && lin0.servos[i].wrongSign)) nts.push('Round the loop its gain is negative at low frequencies: it pushes the drive away from where its error is zero (change its Sign)');
    else if (run.rings[i]) nts.push('Not settled: its output still rings at ' + ELEC.fmtHz(run.rings[i].f) + ' at the end of the run, dying away (half of it is left after ' + fmtTime(run.rings[i].half) + '). Raise \u201cLoop solved for\u201d to see where it ends');
    else if (run.moving[i]) nts.push('Not settled: its output is still moving at the end of the run (by ' + fmtV(run.moving[i].by) + ' over ' + (run.tones[i].length ? 'the cycle of the bench\u2019s other signals' : 'its last tenth') + '), so its figures are of that moment and not of where it settles. Raise \u201cLoop solved for\u201d');
    const hold = !q || S.lock === 'off' ? null : holdOf(S, q, run.moving[i], run.osc[i], run.rings[i], run.cycle[i], run.short, run.tips[i]);
    if (hold && hold.kind === 'none') nts.push(...lin.why);
    // (how far off the cavities its own photodiodes see the laser ends, for its panel)
    const cavs = new Map(); if (end) for (const L of Sys.loops) if (L.servo === S) for (const d of L.dets) for (const c of end.cavs[Sys.dets.findIndex(q => q.el === d.el && q.ch === d.ch)]) cavs.set(c.id, c);
    out.servos[S.id] = Object.assign({ cavs: [...cavs.values()], u: uEnd[i], e: run.eEnd[i], eRms: run.eRmsEnd[i], cycle: run.cycle[i], series: { e: run.e[i], u: run.u[i] }, osc: run.osc[i], ring: run.rings[i], tones: run.tones[i], hold, notes: nts.concat(notes) },
      q ? { slope: q.slope, Lre: q.Lre, Lim: q.Lim, fu: q.fu, pm: q.pm, f180: q.f180, gm: q.gm,
        // (none for a loop that swings: it is worked out for one that stands where it ends)
        ...(run.osc[i] || run.tips[i] ? {} : { psdE: q.psdE, psdU: q.psdU }) } : {});
  });
  A.forEach((a, k) => { const U = actUnit(a.el, a.port); out.acts.push({ id: a.el.id, name: a.el.name, port: a.port, x: run.x[k], xEnd: xEnd[k], unit: U.unit, k: U.k, what: U.what, psd: lin && !run.tips.some(Boolean) ? lin.psdX[k] : null,
    // (noise far finer than anything the light has to show along the drive moves no mean: the bench is not averaged over it)
    still: !lin || rmsOf(lin.psdX[k]) < LOOP_STILL * Math.min(featureWidth(a), 32 * Map0.h[k]) }); });
  out.ms = Date.now() - t0;
  return out;
}
const LOOP_STILL = 0.01, rmsOf = p => ELEC_IN.noiseRms({ psd: p, tones: [] }, 0.01, 1e10);
const fmtV = v => ELEC.fmtSig(v, 'V');
const srcKey = (Sys, el, i) => { const s = lpSrc(Sys, el, i); return s ? pkey(...s) : null; };

/* ---------- the static solve: every port of the system as a steady signal, the photodiodes at x, the servos at u ---------- */
function blockStatic(el, In, note) {
  const I = ELEC_IN, z = I.zero();
  switch (el.kind) {
    // (held to their range as the steady solve holds them)
    case 'amp': return I.clipSig(I.through(In[0], I.pole(el.gain, el.bw), 'V', () => (el.en * 1e-9) ** 2), -el.vmax, el.vmax, 'Its output', note);
    case 'tia': return I.clipSig(I.through(In[0], I.pole(el.gain, el.bw), 'V', () => (el.inoise * 1e-12) ** 2 + (el.gain > 0 ? 4 * I.KT / el.gain : 0)), -el.vmax, el.vmax, 'Its output', note);
    case 'lpf': case 'hpf': case 'bpf': return I.through(In[0], I.ELEC_FILTER[el.kind](el), In[0].unit);
    case 'mixer': return I.mixer(In[0], In[1], el.k);
    case 'att': { const g = Math.pow(10, -Math.max(0, el.db) / 20); return I.through(In[0], () => [g, 0], In[0].unit); }
    case 'biastee': return I.biasTee(el, In[0], In[1]);
    case 'comp': return I.comparator(el, In[0], note);
    case 'custom': return I.customDcSignal(el.customDC, In[0], true, note) || z;
    case 'daq': return I.daq(el, In[0], note).out;
    case 'sum': return I.sum(In[0], In[1], el.ga, el.gb);
    case 'node': return In[0];
    case 'lockin': { const L = I.lockin(el, In[0], el.refsrc === 'int' ? null : In[1], el.input === 'amb' ? In[ELEC_IN.lateIx(ELEC_KINDS.lockin, 'b')] || I.zero() : null); return [L.outX, L.outY]; }
    default: note('A ' + (ELEC_KINDS[el.kind] || {}).label + ' in a loop is not solved: it reads nothing'); return z;
  }
}
function staticPorts(Sys, R0, u, dets) {
  const P = new Map();
  if (dets) Sys.dets.forEach((D, j) => P.set(pkey(D.el.pairOf || D.el.id, D.idx), dets[j]));
  Sys.servos.forEach((S, i) => P.set(pkey(S.id, nInOf(S)), flat(u[i])));
  for (const E of Sys.order) {
    if (E.kind === 'servo') continue;
    const In = [];
    for (const i of lpInIdx(E)) { const s = lpSrc(Sys, E, i); In[i] = s ? (P.get(pkey(...s)) || R0.out.get(pkey(...s)) || ELEC_IN.zero()) : ELEC_IN.zero(); }
    const o = blockStatic(E, In, () => {}), outs = lpOutKeys(E);
    if (Array.isArray(o)) o.forEach((S, j) => P.set(outs[j], S)); else P.set(outs[0], o);
  }
  return P;
}

/* ---------- the linear analysis ----------
   About drives x and outputs u: each servo's output and each source of noise stirred by a tone at f, carried round the
   loop (opened at the servos' outputs) to every servo's input and every drive, and the loops closed: (I + L)^-1 */
function linear(Sys, R0, M, x, u, cavPole, quick, limits, end) {
  const A = Sys.acts, I = ELEC_IN, nA = A.length;
  // (at the start, where the grid's points are, from the grid: its first points are the run's own)
  const E0 = quick ? M.at(A.map(() => 0)) : end;
  if (!E0) return null;
  const sig = d => { const S = I.zero(); S.dc = d.dc; S.tones = d.T.map(t => ({ f: t.f, re: t.re, im: t.im })); if (d.psd) S.psd = d.psd; return S; };
  const P0 = staticPorts(Sys, R0, u, E0.map(sig));
  // each drive's slope: the photodiodes a little either side
  const dS = A.map((a, k) => {
    const h = M.h[k] / (quick ? 1 : 4), xp = x.slice(), xm = x.slice(); xp[k] += h; xm[k] -= h;
    const Ep = quick ? M.read(xp) : M.exact(xp), Em = quick ? M.read(xm) : M.exact(xm);
    if (!Ep || !Em) return Sys.dets.map(() => ({ dc: 0, T: [] }));
    return Ep.map((p, j) => { const m = Em[j], T = []; for (const t of p.T) addT(T, t.f, t.re / (2 * h), t.im / (2 * h)); for (const t of m.T) addT(T, t.f, -t.re / (2 * h), -t.im / (2 * h)); return { dc: (p.dc - m.dc) / (2 * h), T }; });
  });
  const actF = A.map(a => actFactors(a.el, a.port));
  // a servo whose integrator stands at its limit integrates nothing more about here
  const limit = Sys.servos.map((S, i) => !!(limits && limits[i]));
  // and one whose output ends held at the end of its range passes nothing on about there: its loop is open
  const railed = Sys.servos.map((S, i) => !quick && [S.vmin, S.vmax].some(v => Math.abs(u[i] - v) < 1e-9 * Math.max(1, Math.abs(v))));
  // (and one with its Loop on Open passes nothing on at all: its gain and margins are what they would be closed, the noise is
  // the bench's as it is)
  const shut = Sys.servos.map(S => S.lock !== 'off');
  const servoC = Sys.servos.map((S, i) => railed[i] ? () => [0, 0] : I.servoH(S, !limit[i]));
  const noiseSrc = [];
  // the photodiodes' own noise (shot, the amplifier's), at their outputs
  Sys.dets.forEach((D, j) => { if (E0[j].psd) noiseSrc.push({ key: pkey(D.el.pairOf || D.el.id, D.idx), psd: E0[j].psd }); });
  // the blocks' own noise, at their outputs; and what comes in from outside the loops, at the inputs it reaches
  for (const E of Sys.order) {
    if (E.kind === 'amp') noiseSrc.push({ key: lpOutKeys(E)[0], psd: Float64Array.from(I.FG, f => { const h = I.pole(E.gain, E.bw)(f); return (E.en * 1e-9) ** 2 * (h[0] ** 2 + h[1] ** 2); }) });
    if (E.kind === 'tia') noiseSrc.push({ key: lpOutKeys(E)[0], psd: Float64Array.from(I.FG, f => { const h = I.pole(E.gain, E.bw)(f); return ((E.inoise * 1e-12) ** 2 + (E.gain > 0 ? 4 * I.KT / E.gain : 0)) * (h[0] ** 2 + h[1] ** 2); }) });
    for (const i of lpInIdx(E)) {
      const s = lpSrc(Sys, E, i); if (!s) continue;
      const F = getEl(s[0]); if (F && (Sys.blocks.has(F) || isDet(F))) continue;
      const S = R0.out.get(pkey(...s)); if (S && S.psd.some(p => p > 0)) noiseSrc.push({ key: 'in:' + pkey(E.id, i), psd: S.psd });
    }
  }
  const FG = I.FG, nS = Sys.servos.length;
  // one tone at f put in at a port (or an input, 'in:' key), carried round with the loop open at the servos
  const carry = (f, inj) => {
    const D = new Map();
    for (const [k, v] of inj) if (!k.startsWith('in:')) D.set(k, v);
    const tone = (c) => { const S = I.zero(); if (c[0] || c[1]) S.tones.push({ f, re: c[0], im: c[1] }); return S; };
    // (a tone brought down from beside a fast one, 20 MHz + f less 20 MHz, lands at f only to the rounding of the fast
    // one's frequency, some nanohertz: matched within a micro-hertz, far inside the grid's spacing)
    const at = (S) => { if (!S) return [0, 0]; let re = 0, im = 0; for (const t of S.tones) if (Math.abs(t.f - f) <= 1e-9 * f + 1e-6) { re += t.re; im += t.im; } return [re, im]; };
    const ret = [], ein = [];
    const blocks = last => { for (const E of Sys.order) {
      const In = [], d = [];
      for (const i of lpInIdx(E)) {
        const s = lpSrc(Sys, E, i), k = s ? pkey(...s) : null;
        In[i] = k ? (P0.get(k) || R0.out.get(k) || I.zero()) : I.zero();
        let q = k && D.has(k) ? D.get(k) : null;
        const ik = 'in:' + pkey(E.id, i);
        if (inj.has(ik)) q = q ? I.sum(q, inj.get(ik), 1, 1) : inj.get(ik);
        d[i] = q;
      }
      if (E.kind === 'servo') {
        if (!last) continue;
        const si = Sys.servos.indexOf(E), e = I.sum(d[0] || I.zero(), d[1] || I.zero(), 1, -1);
        ein[si] = cmul(at(e), [E.sign, 0]);
        ret[si] = cmul(at(e), servoC[si](f));
        continue;
      }
      if (!d.some(Boolean)) continue;
      const lin = linBlock(E, In, d.map(q => q || I.zero()));
      const outs = lpOutKeys(E);
      // (with what is put in at an output itself: a block's own noise)
      const put = (k, S) => D.set(k, inj.has(k) ? I.sum(S, inj.get(k), 1, 1) : S);
      if (Array.isArray(lin)) lin.forEach((S, j) => put(outs[j], S)); else if (lin) put(outs[0], lin);
    } };
    // the drives, through their own response
    let dx = null;
    const optics = () => {
    dx = A.map((a, k) => { const s = srcKey(Sys, a.el, a.idx), c = at(s ? D.get(s) : null), h = factorsH(actF[k], f); return cmul(c, h); });
    // the photodiodes, by the drives' slopes (through the cavity's storage, and their amplifier's own bandwidth)
    Sys.dets.forEach((Dt, j) => {
      const key = pkey(Dt.el.pairOf || Dt.el.id, Dt.idx);
      if (inj.has(key)) return;
      const S = I.zero(), B = Dt.el.bandwidth || 1e15, amp = g => cdiv([1, 0], [1, g / B]);
      const cav = cavPole(Dt).reduce((h, fc) => cmul(h, cdiv([1, 0], [1, f / fc])), [1, 0]);
      A.forEach((a, k) => {
        const d = cmul(dx[k], cav);
        if (!d[0] && !d[1]) return;
        const g = dS[k][j], a0 = amp(f);
        const c = cmul([g.dc * d[0], g.dc * d[1]], a0);
        if (c[0] || c[1]) I.addTone(S.tones, f, c[0], c[1]);
        for (const t of g.T) {
          const r = amp(t.f), up = cdiv(amp(t.f + f), r), dn = cdiv(amp(Math.abs(t.f - f)), r);
          const cu = cmul(cmul([t.re, t.im], d), [0.5 * up[0], 0.5 * up[1]]), cd = cmul(cmul([t.re, t.im], [d[0], -d[1]]), [0.5 * dn[0], 0.5 * dn[1]]);
          I.sideTone(S, t.f, f, cu[0], cu[1]); I.sideTone(S, t.f, -f, cd[0], cd[1]);
        }
      });
      D.set(key, S);
    });
    };
    // the blocks from the servos to the drives, the drives and the light, then every block again with the light's answer
    blocks(false); optics(); blocks(true);
    return { ret: ret.map(c => c || [0, 0]), ein: ein.map(c => c || [0, 0]), dx, tone };
  };
  const servoKey = S => pkey(S.id, nInOf(S));
  const res = { servos: Sys.servos.map(() => ({ Lre: new Float64Array(FG.length), Lim: new Float64Array(FG.length), psdE: new Float64Array(FG.length), psdU: new Float64Array(FG.length), slope: 0, noise: 0 })), psdX: A.map(() => new Float64Array(FG.length)), turns: [], swings: 0 };
  const Dt = [], [open, own] = [0, 1].map(() => Sys.servos.map(() => new Float64Array(FG.length)));      // det(1 + L), all the loops together; each error's noise with the loops open, and how it answers its own output
  // (the tones as they are, a small offset beside a fast one kept apart from it: exactTones in elec.js)
  I.exactTones(true);
  try { FG.forEach((f, fi) => {
    // the loop: each servo's output stirred alone
    const Lm = [], Xu = [], Eu = [];
    for (let k = 0; k < nS; k++) {
      const one = I.zero(); one.tones.push({ f, re: 1, im: 0 });
      const C = carry(f, new Map([[servoKey(Sys.servos[k]), one]]));
      Lm.push(C.ret.map(c => [-c[0], -c[1]])); Xu.push(C.dx); Eu.push(C.ein);
    }
    // (Lm[k][i]: servo i's return for servo k stirred: L_ik = -return)
    for (let i = 0; i < nS; i++) { res.servos[i].Lre[fi] = Lm[i][i][0]; res.servos[i].Lim[fi] = Lm[i][i][1]; own[i][fi] = Math.hypot(...Eu[i][i]); }
    // (I + L)^-1, small and complex
    const IL = Array.from({ length: nS }, (_, i) => Array.from({ length: nS }, (_, k) => (shut[i] ? [(i === k ? 1 : 0) + Lm[k][i][0], Lm[k][i][1]] : [+(i === k), 0])));
    Dt.push(cdet(IL));
    if (quick) return;
    const inv = cinv(IL);
    for (const ns of noiseSrc) {
      const p = psdFn(ns.psd)(f);
      if (!(p > 0)) continue;
      const one = I.zero(); one.tones.push({ f, re: 1, im: 0 });
      const C = carry(f, new Map([[ns.key, one]]));
      C.ret = C.ret.map((c, k) => (shut[k] ? c : [0, 0]));
      // u = (I + L)^-1 (return); then each drive and each error from the open loop's parts
      const uu = inv ? inv.map(row => row.reduce((a, c, k) => { const m = cmul(c, C.ret[k]); return [a[0] + m[0], a[1] + m[1]]; }, [0, 0])) : C.ret.map(() => [0, 0]);
      for (let i = 0; i < nS; i++) {
        let e = C.ein[i]; for (let k = 0; k < nS; k++) { const m = cmul(Eu[k][i], uu[k]); e = [e[0] + m[0], e[1] + m[1]]; }
        res.servos[i].psdE[fi] += p * (e[0] ** 2 + e[1] ** 2);
        open[i][fi] += p * (C.ein[i][0] ** 2 + C.ein[i][1] ** 2);
        res.servos[i].psdU[fi] += p * (uu[i][0] ** 2 + uu[i][1] ** 2);
      }
      for (let m = 0; m < nA; m++) { let xv = C.dx[m]; for (let k = 0; k < nS; k++) { const q = cmul(Xu[k][m], uu[k]); xv = [xv[0] + q[0], xv[1] + q[1]]; } res.psdX[m][fi] += p * (xv[0] ** 2 + xv[1] ** 2); }
    }
  }); } finally { I.exactTones(false); }
  // where 1 + L turns through 45 degrees, and whether it goes round nothing (Nyquist): from where it starts (-180 degrees at
  // most, two integrators) to 1 at high frequencies without going round, or the loops together swing of themselves, at the
  // highest frequency where L passes -1 on its far side
  let turn = Math.atan2(Dt[0][1], Dt[0][0]), cross = 0; if (turn > 0.75 * Math.PI) turn -= 2 * Math.PI;
  for (let j = 1; j < Dt.length; j++) {
    const [a, b] = Dt[j - 1], [c, d] = Dt[j], g = (Math.abs(b) - Math.abs(a)) , q = (Math.abs(d) - Math.abs(c));
    turn += Math.atan2(a * d - b * c, a * c + b * d);
    const at = t => FG[j - 1] * Math.pow(FG[j] / FG[j - 1], t);
    if ((g > 0) !== (q > 0)) res.turns.push(at(g / (g - q)));
    if ((b > 0) !== (d > 0) && a + (c - a) * b / (b - d) < 0) cross = at(b / (b - d));
  }
  if (Math.abs(turn) > Math.PI) res.swings = cross;
  // each loop's margins, with the others open
  res.servos.forEach((q, i) => {
    q.limit = limit[i]; q.railed = railed[i];
    const L = Array.from(FG, (_, j) => [q.Lre[j], q.Lim[j]]), mag = L.map(c => Math.hypot(c[0], c[1]));
    // the phase unwrapped up from the lowest frequency
    const ph = []; let prev = null;
    for (const c of L) { let a = Math.atan2(c[1], c[0]) * 180 / Math.PI; if (prev !== null) { while (a - prev > 180) a -= 360; while (a - prev < -180) a += 360; } ph.push(a); prev = a; }
    const j0 = mag.findIndex(m => m > 0);
    // (the wrong sign: at the lowest frequency, a gain turned over (proportional, -1 where +1 should be) or an integrator's
    // -90 degrees turned to +90)
    q.wrongSign = j0 >= 0 && mag[j0] > 1 && (Math.abs(q.Lim[j0]) < Math.abs(q.Lre[j0]) ? q.Lre[j0] < 0 : q.Lim[j0] > 0);
    // the unity-gain crossing: the highest frequency where |L| falls through 1
    q.fu = 0; q.pm = null;
    for (let j = FG.length - 1; j > 0; j--) if (mag[j - 1] >= 1 && mag[j] < 1) { const t = Math.log(mag[j - 1]) / (Math.log(mag[j - 1]) - Math.log(mag[j])); q.fu = FG[j - 1] * Math.pow(FG[j] / FG[j - 1], t); q.pm = 180 + ph[j - 1] + t * (ph[j] - ph[j - 1]); break; }
    // the phase crossing: where it first reaches -180 (about the lowest frequency's own phase, an integrator's -90 or not)
    q.f180 = 0; q.gm = null;
    const base = Math.round(ph[0] / 360) * 360;
    for (let j = 1; j < FG.length; j++) if (ph[j - 1] - base > -180 && ph[j] - base <= -180) { const t = (ph[j - 1] - base + 180) / (ph[j - 1] - ph[j]); q.f180 = FG[j - 1] * Math.pow(FG[j] / FG[j - 1], t); const m = Math.exp(Math.log(mag[j - 1]) + t * (Math.log(mag[j]) - Math.log(mag[j - 1]))); q.gm = m > 0 ? 1 / m : null; break; }
    // what its hold is judged by (holdOf): the most its loop gain comes to, and as far up as the loop acts how its error
    // answers its output and the noise on it with nothing done about it; and what its input stands at
    q.most = mostIn(mag, m => m, 0);
    const S = Sys.servos[i], fTop = Math.max(q.fu, 1 / S.tsim), In = [0, 1].map(k => { const p = lpSrc(Sys, S, k); return p ? Math.abs((P0.get(pkey(...p)) || R0.out.get(pkey(...p)) || { dc: 0 }).dc) : 0; });
    q.level = In[0] + In[1] + Math.abs(S.sp);
    if (!quick) q.noise = ELEC_IN.noiseRms({ psd: open[i], tones: [] }, FG[0], fTop);
    own[i].forEach((g, j) => { if (FG[j] <= fTop) q.slope = Math.max(q.slope, g); });
  });
  if (!quick) res.why = noSignal(Sys, R0, P0, E0, dS);
  return res;
}
/* A swing's size through the run, by its own turns: u, with cross where it goes up through its mean (in steps). How far it goes
   either way at the end and how much of it is lost a turn, as natural logs, where it is dying away; null where it keeps going,
   grows, or comes down to a swing that stays. Three stretches of it, the first and the last apart by the most turns there are,
   have a rate of loss between each two. A loop whose gain hangs on how far it swings (a fringe's bend) loses at a rate that goes as
   the square of the swing: carried on to no swing at all, it still loses where the swing dies, and gains where one stays */
function dying(u, cross) {
  const at = (k, s) => { const a = s * u[k - 1], b = s * u[k], c = s * u[k + 1], q = a - 2 * b + c; return q < 0 ? b - (a - c) ** 2 / (8 * q) : b; };      // (a turn's top, between the steps)
  const A = cross.slice(1).map((c, i) => {
    let hi = Math.max(1, Math.ceil(cross[i])), lo = hi;
    for (let k = hi; k < Math.min(c, u.length - 1); k++) { if (u[k] > u[hi]) hi = k; if (u[k] < u[lo]) lo = k; }
    return (at(hi, 1) + at(lo, -1)) / 2;
  });
  if (A.length < 3 || A.some(a => !(a > 0))) return null;
  const n = A.length, w = Math.ceil(n / 3), L = A.map(Math.log), mean = (V, i) => V.slice(i, i + w).reduce((a, b) => a + b, 0) / w, mid = (n - w) >> 1;
  const [a, b, c] = [0, mid, n - w].map(i => mean(L, i)), r1 = (a - b) / mid, r2 = (b - c) / (n - w - mid);
  if (!(r1 > 0 && r2 > 0)) return null;
  // (noise that keeps a swing up makes it wander: what it falls by is to stand clear of what it strays by about its fall)
  const kn = (n - 1) / 2, m = L.reduce((p, q) => p + q, 0) / n, sl = L.reduce((p, q, k) => p + (k - kn) * (q - m), 0) / (n * (n * n - 1) / 12);
  if (n > 3 && a - c < 4 * Math.sqrt(L.reduce((p, q, k) => p + (q - m - sl * (k - kn)) ** 2, 0) / n)) return null;
  const s1 = Math.exp(a + b), s2 = Math.exp(b + c), r0 = r2 - (r1 - r2) * s2 / (s1 - s2);
  return r0 > 0 ? { amp: A[n - 1], loss: r2, r0 } : null;
}
/* Whether a servo holds what it is there to hold, by its loop's slope where the run ends: how far a small move of its own
   output moves its error (linear: slope, V/V), whatever the loop is made of. { ok: true }, or { ok: false, kind, why } (ok: null where the run stopped short and it is not known): its gains are
   nothing; moving its output does nothing to its input, or less over its whole range than the noise there; it stands at the
   end of its range or its integrator's, or does for a part of the cycle the bench's other drives take it round (strays), or its
   error is there as large as what it is held to, or past the signal's turn; round the loop its gain
   comes to less than 1; it swings, or would for the least push (tips), or is still on its way. An error of nothing is no lock where the error cannot
   be anything else: a laser left where it happened to be, its error signal gone, reads just so */
export const tipsSaid = q => 'the least disturbance ' + (q.f > 0 ? 'sets it ringing at ' + ELEC.fmtHz(+q.f.toPrecision(2)) : 'sends it off');
export const shareSaid = v => (v < 0.01 ? 'under 1%' : Math.round(100 * v) + '%');
const HOLD_NONE = 1e-7;                          // (of what stands at its input: over its whole range, no more than the light's own rounding)
function holdOf(S, q, moving, osc, ring, cycle, short, tips) {
  const no = (kind, why, share) => ({ ok: false, kind, why: why + (share ? ' for ' + shareSaid(share) + ' of the cycle' : ''), ...(share ? { share } : {}) }), C = cycle && !cycle.own ? cycle : {}, reach = q.slope * (S.vmax - S.vmin);
  if (!S.kp && !S.ki && !S.kd) return no('gain', 'its gains are all 0');
  // (first: a loop that swings may stand, on average, where its slope is nothing or at the end of its range)
  if (osc) return no('osc', 'it oscillates');
  if (tips) return { ...no('unstable', 'it is not stable, and ' + tipsSaid(tips)), f: tips.f };
  // (stopped before its end: whether it holds is not known, unless what there is of a cycle already shows that it does not)
  if (short && !(C.rail || C.swing || C.turned || C.limit)) return { ok: null, kind: 'short', why: 'its loop is not worked out to its end: the bench was traced as often as it may be' };
  if (!(reach > HOLD_NONE * q.level)) return no('none', 'there is no error signal where it stands: moving its output does nothing to its input');
  if (q.railed) return no('rail', 'its output stands at the end of its range');
  // (as another drive takes it round: held only if it is held all the way)
  if (C.rail) return no('rail', 'its output is at the end of its range', C.rail);
  if (C.swing) return no('swing', 'its error is as large as what it is held to', C.swing);
  if (C.turned) return no('slip', 'it slips: the light is past the turn of its error signal', C.turned);
  if (C.limit) return no('limit', 'its integrator is at its limit', C.limit);
  if (q.limit && !(q.most >= 1)) return no('limit', 'its integrator stands at its limit');
  if (reach < q.noise) return no('noise', 'its error signal is below its noise: ' + fmtV(reach) + ' for the whole range of its output, against ' + fmtV(q.noise) + ' rms');
  if (!(q.most >= 1)) return no('weak', 'its loop gain is at most ' + (+q.most.toPrecision(2)) + ', and it takes more than 1 to hold');
  if (ring) return no('ring', 'it still rings at the end of the run, dying away');
  if (moving) return no('moving', 'it is still moving at the end of the run');
  return { ok: true };
}
/* why a loop's light says nothing of its drives, where the bench shows it: a photodiode in the dark, a mixer or a lock-in with
   nothing at one side or given two frequencies that are not one another's, a drive that does nothing to the light */
function noSignal(Sys, R0, P0, E0, dS) {
  const says = [], big = T => { const pk = mostIn(T, t => Math.hypot(t.re, t.im), 0); return T.filter(t => t.f > 0 && Math.hypot(t.re, t.im) > 0.1 * pk).sort((a, b) => a.f - b.f)[0]; }, F = f => ELEC.fmtHz(f);
  Sys.dets.forEach((D, j) => {
    if (!(E0[j].mw > 1e-12) && !(isPair(D.el) && diodesOf(D.el).some(d => detectorReading(d).mw > 1e-12))) says.push('No light reaches ' + D.el.name);
    else if (dS.every(q => !q[j].dc && !q[j].T.length)) says.push('The light on ' + D.el.name + ' does not change as ' + Sys.acts.map(a => a.el.name + '\u2019s ' + a.port).join(' and ') + ' input moves');
  });
  if (says.length) return says;
  // (what an input carries: the steady tones, and, where it comes from the light, those that move with the drives)
  const from = (E, i, seen = new Set()) => { const s = lpSrc(Sys, E, i), G = s && getEl(s[0]); if (!G || seen.has(G)) return []; seen.add(G); const j = Sys.dets.findIndex(D => (D.el.pairOf || D.el.id) === G.id && D.idx === s[1]); return j >= 0 ? [j] : Sys.blocks.has(G) && G.kind !== 'servo' ? lpInIdx(G).flatMap(k => from(G, k, seen)) : []; };
  for (const E of Sys.order) {
    if (E.kind !== 'mixer' && E.kind !== 'lockin') continue;
    const side = i => {
      const s = lpSrc(Sys, E, i), S = s && (P0.get(pkey(...s)) || R0.out.get(pkey(...s))), js = from(E, i), T = [...(S ? S.tones : [])];
      const lit = big(js.flatMap(j => dS.flatMap(q => q[j].T))) || big(T), G = s && getEl(s[0]);
      return { f: js.length ? lit && lit.f : (big(T) || {}).f, all: [...T, ...js.flatMap(j => dS.flatMap(q => q[j].T))].map(t => t.f), dc: S ? S.dc : 0, name: G ? G.name : '', light: js.length > 0, wired: !!s };
    };
    const own = E.kind === 'lockin' && E.refsrc === 'int', B = own ? { f: (big(ELEC_IN.lockinSine(E).tones) || {}).f, name: 'its own oscillator', dc: 0 } : side(1), A = side(0);
    if (E.kind === 'lockin' && B.f) B.f *= Math.max(1, Math.round(E.harm));
    const [L, O] = A.light || !B.light ? [A, B] : [B, A], o = O.f;
    if (!o && !O.dc) says.push('Nothing reaches ' + E.name + (E.kind === 'lockin' ? '\u2019s reference' : '\u2019s other input') + (O.wired ? ' from ' + O.name : ': it is not wired'));
    else if (o && !L.f) says.push('What ' + E.name + ' has from the light carries nothing at ' + F(o) + ', the frequency of ' + O.name);
    else if (o && !(L.all || []).some(f => Math.abs(f - o) <= 1e-9 * o)) {
      const M = project.elements.find(e => (e.type === 'eom' || e.type === 'fcomp' && e.kind === 'eom') && Math.abs(num(e.fm, 0) * 1e6 - L.f) <= 1e-6 * L.f);
      says.push('What ' + E.name + ' has from the light is at ' + F(L.f) + (M ? ', the drive of ' + M.name : '') + ', and ' + O.name + ' is at ' + F(o) + ': what it brings down goes round at ' + F(Math.abs(L.f - o)) + ' and is no steady error. Set the two to one frequency');
    }
  }
  return says;
}
function cdet(M) {
  const n = M.length, A = M.map(r => r.map(c => c.slice()));
  let D = [1, 0];
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.hypot(...A[r][c]) > Math.hypot(...A[p][c])) p = r;
    if (p !== c) { [A[c], A[p]] = [A[p], A[c]]; D = [-D[0], -D[1]]; }
    D = cmul(D, A[c][c]);
    if (!(Math.hypot(...A[c][c]) > 1e-300)) return [0, 0];
    for (let r = c + 1; r < n; r++) { const m = cdiv(A[r][c], A[c][c]); for (let k = c; k < n; k++) { const q = cmul(m, A[c][k]); A[r][k] = [A[r][k][0] - q[0], A[r][k][1] - q[1]]; } }
  }
  return D;
}
function cinv(M) {
  const n = M.length, A = M.map((r, i) => r.map(c => c.slice()).concat(Array.from({ length: n }, (_, k) => [i === k ? 1 : 0, 0])));
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.hypot(...A[r][c]) > Math.hypot(...A[p][c])) p = r;
    if (!(Math.hypot(...A[p][c]) > 1e-300)) return null;
    [A[c], A[p]] = [A[p], A[c]];
    const piv = A[c][c];
    for (let k = 0; k < 2 * n; k++) A[c][k] = cdiv(A[c][k], piv);
    for (let r = 0; r < n; r++) if (r !== c) { const m = A[r][c]; for (let k = 0; k < 2 * n; k++) { const q = cmul(m, A[c][k]); A[r][k] = [A[r][k][0] - q[0], A[r][k][1] - q[1]]; } }
  }
  return A.map(r => r.slice(n));
}
/* a block's response to small changes d on its inputs, about its steady inputs In */
function linBlock(E, In, d) {
  const I = ELEC_IN;
  switch (E.kind) {
    // (an amplifier whose output stands held at the end of its range passes no small change on)
    case 'amp': case 'tia': return !In[0].tones.length && Math.abs(E.gain * In[0].dc) >= E.vmax ? I.zero() : I.through(d[0], I.pole(E.gain, E.bw), 'V');
    case 'lpf': case 'hpf': case 'bpf': return I.through(d[0], I.ELEC_FILTER[E.kind](E), d[0].unit);
    case 'mixer': return I.sum(I.mixer(d[0], In[1], E.k), I.mixer(In[0], d[1], E.k), 1, 1);
    case 'att': { const g = Math.pow(10, -Math.max(0, E.db) / 20); return I.through(d[0], () => [g, 0], d[0].unit); }
    case 'biastee': return I.biasTee(E, d[0], d[1]);
    case 'sum': return I.sum(d[0], d[1], E.ga, E.gb);
    case 'node': return d[0];
    case 'custom': {
      const x0 = In[0].dc, hh = 1e-6 * Math.max(1e-12, Math.abs(x0)), f = x => I.customDcValue(E.customDC, x);
      let g = 0; try { g = (f(x0 + hh) - f(x0 - hh)) / (2 * hh); } catch (err) { g = 0; }
      return I.through(d[0], () => [g, 0], E.customDC.output || 'V');
    }
    case 'daq': return d[0];
    case 'lockin': {
      const Ref = E.refsrc === 'int' ? null : In[1], bi = I.lateIx(ELEC_KINDS.lockin, 'b');
      const L = I.lockin(E, d[0], Ref, E.input === 'amb' ? d[bi] || I.zero() : null);
      // (its reference stirred is not its signal: the reference's tone comes from outside the loop)
      return [L.outX, L.outY];
    }
    default: return null;
  }
}

/* ---------- the time run ---------- */
function timeRun(Sys, R0, M, o) {
  const { dt, tOn, cavPole } = o, A = Sys.acts, I = ELEC_IN, nA = A.length, Sv = Sys.servos, O = o.follow, axes = [...A, ...O];
  let N = o.N, fFast = o.fFast;                    // (fFast: what is quicker is a tone at a step, not a value in time)
  const val = new Map();                          // port -> { s, T } this step
  let refused = '', said = '';                    // (why the run stopped: a block's output that could not be followed; said: at the place being tried)
  const refuse = m => { if (!said) said = m; };
  const noise = new Map();                        // a port's (or input's) series of noise
  let seedN = o.seed;
  const series = psd => { const k = seedN++; if (!o.noise.has(k)) o.noise.set(k, noiseSeries(psdFn(psd), N, dt, k)); return o.noise.get(k); };
  // the photodiodes: a cavity's storage on each drive, their amplifier's own bandwidth, their own noise
  const dets = Sys.dets.map(D => {
    const fcs = cavPole(D), lag = axes.map(() => chain(fcs.map(fc => poleFac(1, fc)), dt)), amp = chain(D.el.bandwidth > 0 ? [poleFac(1, D.el.bandwidth)] : [], dt);
    return { D, key: pkey(D.el.pairOf || D.el.id, D.idx), lag, amp, nz: null, V: 0, mw: 0, lim: !D.ch && D.el.diode ? 0 : num(pdLimit(D.el), 0) };
  });
  const E0 = M.read(o.x0);
  if (!E0) return { t: [0], n: 0, tEnd: 0, xEnd: o.x0, uEnd: Sv.map(offOf), eEnd: Sv.map(() => 0), eRmsEnd: Sv.map(() => 0), e: Sv.map(() => []), u: Sv.map(() => []), x: A.map(() => []), osc: Sv.map(() => null), rings: Sv.map(() => null), tones: Sv.map(() => []), cycle: Sv.map(() => null), moving: Sv.map(() => null), limits: Sv.map(() => false), left: [] };
  const X0 = M.at(A.map(() => 0)) || E0;         // (the light traced at the start itself, with its noise)
  dets.forEach((d, j) => { const ex = X0[j]; d.nz = ex.psd ? series(ex.psd) : null; d.lag.forEach((c, k) => c.hold(k < nA ? o.x0[k] : O[k - nA].v)); d.amp.hold(E0[j].dc); });
  // the drives' own response
  const act = A.map((a, k) => { const c = chain(actFactors(a.el, a.port), dt); c.hold(o.x0[k]); return c; });
  // the blocks
  const run = [];
  for (const E of Sys.order) {
    const ins = lpInIdx(E).map(i => {
      const s = lpSrc(Sys, E, i), k = s ? pkey(...s) : null, F = s ? getEl(s[0]) : null, inside = F && (Sys.blocks.has(F) || isDet(F));
      if (inside) return { k };
      const S = k ? R0.out.get(k) : null;
      if (!S) return { ext: { dc: 0, slow: [], fast: [] } };
      const X = extIn(S, fFast);
      if (S.psd.some(p => p > 0)) X.nz = series(S.psd);
      return { ext: X, S };
    });
    run.push({ E, ins, st: makeRun(E, dt, () => fFast, series, refuse) });
  }
  // the light's and the electronics' own slow signals at a moment of their own (td: what goes by for them, apart from the
  // loop's steps where the loop is only held at one moment after another of a slow cycle), and the other drives at it
  const slowAt = (dc, T, t) => { let s = dc; for (const q of T) { const w = lpW(q.f) * t; s += q.re * Math.cos(w) - q.im * Math.sin(w); } return s; };
  let seen = O.map(q => q.S.tones.filter(t => t.f <= fFast));
  const follows = f => { fFast = f; seen = O.map(q => q.S.tones.filter(t => t.f <= f)); for (const B of run) for (const q of B.ins) if (q.S) Object.assign(q.ext, extIn(q.S, f), { nz: q.ext.nz }); };
  const others = t => O.map((q, k) => { const v = slowAt(q.S.dc, seen[k], t); return q.two ? +(v > 0.5) : v; });
  const read = (q, n, t) => {
    if (q.k) return val.get(q.k) || { s: 0, T: [] };
    const X = q.ext; let s = slowAt(X.dc, X.slow, t);
    if (X.nz) s += X.nz[n] || 0;
    return { s, T: X.fast };
  };
  // the servos: their states
  const sv = Sv.map(S => ({ on: false, fresh: false, I: 0, next: 0, e: 0, d: S.kd ? chain([fac([S.kd * lpW(S.fd), 0], [-lpW(S.fd), 0], [-S.kd * lpW(S.fd) ** 2, 0])], dt) : null, out: chain([poleFac(1, S.bw)], dt) }));
  sv.forEach((q, i) => q.out.hold(offOf(Sv[i])));
  // what is kept: about 4000 points of each
  const every = Math.max(1, Math.floor(N / 4000)), keepT = [], keepE = Sv.map(() => []), keepU = Sv.map(() => []), keepX = A.map(() => []);
  const tail = Math.max(1, Math.floor(N / 10)), sumX = new Float64Array(nA), sumU = new Float64Array(Sv.length), sumE = new Float64Array(Sv.length), sumE2 = new Float64Array(Sv.length);
  const thirds = Sv.map(() => [0, 0, 0]);          // (each output summed over the run's last three tenths: is it still on its way?)
  const half = Math.floor(N / 2), uHalf = Sv.map(() => []), half2 = [];
  let x = o.x0.slice(), was = null, n = 0, tEnd = 0, t = 0, td = 0;
  const uNow = Sv.map(offOf), eNow = Sv.map(() => 0), refNow = Sv.map(() => 0), ports = new Map();     // (ports: every port's own series, for a scope on it)
  const xKey = A.map(a => srcKey(Sys, a.el, a.idx)), chains = [...act, ...dets.flatMap(d => [...d.lag, d.amp]), ...sv.map(q => q.out)];
  M.of = N * dt; const whole = M.stage;
  /* Once round the loop at the time t, with the drives at g: the light there (each photodiode seeing them through its
     cavity's storage), the electronics in order, and where that puts the drives; null where the light could not be had.
     how: 'at', the end of a step from where everything last stood, nothing moved; 'jump', the run's first moment */
  let xo = [], h = dt, late = false, nudge = null;
  const round = (g, how) => {
    said = '';
    for (let j = 0; j < dets.length; j++) {
      const d = dets[j], R = M.read(d.lag.map((c, k) => c[how](k < nA ? g[k] : xo[k - nA])));
      if (!R) return null;
      const r = R[j], T = [];
      let s = d.amp[how](r.dc);
      d.mw = r.mw;
      for (const q of r.T) { if (q.f <= fFast) { const w = lpW(q.f) * t; inTime(q.f, Math.hypot(q.re, q.im), s); s += q.re * Math.cos(w) - q.im * Math.sin(w); } else T.push(q); }
      if (d.nz) s += d.nz[n] || 0;
      // (its amplifier's output held to its range, as the steady solve holds it; a bare diode's current is not)
      val.set(d.key, d.lim > 0 ? clipT(s, T, d.lim, fFast, t, d.D.el.name + '\u2019s output', refuse) : { s, T });
      d.V = val.get(d.key).s;
    }
    for (const B of run) {
      const ins = B.ins.map(q => read(q, n, td));
      if (B.E.kind === 'servo') {
        const i = Sv.indexOf(B.E), S = B.E, q = sv[i], ref = S.sp + (ins[1] ? ins[1].s : 0), e = S.sign * (ins[0].s - ref);
        let raw = S.voff;
        // (its integral over the step: the error in a straight line; where a slow cycle is gone through in long steps, late,
        // the error at the step's end, which settles whatever the loop's gain over a step; and so over the first step after it
        // is engaged, at whose beginning the light jumps)
        if (q.on) { q.next = how === 'jump' ? q.I : clamp(q.I + S.ki * h * (late || q.fresh ? e : (q.e + e) / 2), -Math.max(0, S.ilim), Math.max(0, S.ilim)); raw += S.kp * e + q.next + (q.d ? q.d[how](e) : 0); }
        if (nudge && q.on) raw += nudge[i];
        const u = q.out[how](clamp(raw, S.vmin, S.vmax));
        val.set(pkey(S.id, nInOf(S)), { s: u, T: [] });
        uNow[i] = u; eNow[i] = e; refNow[i] = ref;
        continue;
      }
      const outs = B.st[how](ins, t, n), keys = lpOutKeys(B.E);
      outs.forEach((v, j) => val.set(keys[j], v));
    }
    return A.map((_, k) => { const s = xKey[k]; return act[k][how](s && val.has(s) ? val.get(s).s : (s ? (R0.out.get(s) || { dc: 0 }).dc : 0)); });
  };
  /* The step's end, where the light with the drives there puts them there: light and drives are of one moment, however quick
     the electronics are against a step (read a step late, a loop of a gain of 1 or more would swing at the steps' own
     rate). Newton's method, J (how the drives answer the drives within a step) kept from step to step. Where that answer
     would push a drive away from the balance (a gain of over 1 of the wrong sign), and where there is none (a block that
     jumps from one level to another), the drives go where the light last there puts them */
  let J = null, lo = A.map((_, k) => Math.min(o.range[k][0], x[k])), hi = A.map((_, k) => Math.max(o.range[k][1], x[k]));
  const tol = A.map((_, k) => 1e-9 * M.h[k]), far = r => Math.max(...r.map((v, k) => Math.abs(v) / tol[k])), held = g => g.map((v, k) => clamp(v, lo[k], hi[k])), goes = F => { for (let k = 0; k < nA; k++) { lo[k] = Math.min(lo[k], F[k]); hi[k] = Math.max(hi[k], F[k]); } return F; };
  const slopes = (g, F) => {
    const D = A.map(() => new Float64Array(nA));
    for (let k = 0; k < nA; k++) {
      const q = g.slice(), d = 1e-4 * M.h[k] * (g[k] > (lo[k] + hi[k]) / 2 ? -1 : 1); q[k] += d;
      const G = round(q, 'at'); if (!G) return null;
      for (let i = 0; i < nA; i++) D[i][k] = (G[i] - F[i]) / d;
    }
    return D;
  };
  // (I - J)^-1 r; null where the balance is one the drives run away from
  const newton = r => {
    if (nA === 1) return J[0][0] < 1 ? [r[0] / (1 - J[0][0])] : null;
    const m = A.map((_, i) => [...A.map((_, k) => (i === k ? 1 : 0) - J[i][k]), r[i]]); let det = 1;
    for (let c = 0; c < nA; c++) {
      let p = c; for (let i = c + 1; i < nA; i++) if (Math.abs(m[i][c]) > Math.abs(m[p][c])) p = i;
      if (p !== c) { [m[c], m[p]] = [m[p], m[c]]; det = -det; }
      det *= m[c][c]; if (!(Math.abs(det) > 1e-300)) return null;
      for (let i = 0; i < nA; i++) if (i !== c) { const f = m[i][c] / m[c][c]; for (let k = c; k <= nA; k++) m[i][k] -= f * m[c][k]; }
    }
    return det > 0 ? m.map((q, i) => q[nA] / q[i]) : null;
  };
  const balance = () => {
    let g = held(was ? x.map((v, k) => 2 * v - was[k]) : x), F = round(g, 'at'), up = null, dn = null;
    if (!F) return null;
    let r = goes(F).map((v, k) => v - g[k]), e = far(r);
    for (let it = 0; it < 40 && e > 1; it++) {
      if (!J && !(J = slopes(g, F))) return null;
      const d = newton(r);
      if (!d) break;
      let to = held(g.map((v, k) => v + d[k]));
      // (one drive: the balance lies between a place it is pushed up from and one it is pushed down from)
      if (nA === 1) { if (r[0] > 0) up = g[0]; else dn = g[0]; if (it > 3 && up !== null && dn !== null && !(to[0] > Math.min(up, dn) && to[0] < Math.max(up, dn) && it % 3)) to = [(up + dn) / 2]; if (up !== null && dn !== null && Math.abs(up - dn) < tol[0]) break; }
      else if (it > 12) break;
      const G = round(to, 'at'); if (!G) return null;
      const s = goes(G).map((v, k) => v - to[k]), es = far(s);
      if (es > 1 && es > 1e-3 * e) {
        // (the slopes off, over a bend of the light: put right by what this move showed, or taken again)
        const m = to.map((v, k) => v - g[k]), mm = m.reduce((a, v) => a + v * v, 0);
        if (it % 4 === 3) J = null;
        else if (mm > 0) for (let i = 0; i < nA; i++) { const miss = G[i] - F[i] - m.reduce((a, v, k) => a + J[i][k] * v, 0); for (let k = 0; k < nA; k++) J[i][k] += miss * m[k] / mm; }
      }
      g = to; F = G; r = s; e = es;
    }
    if (e > 1) { J = null; F = round(x, 'at'); }
    return F;
  };
  // one step to t, the loop's time, with the other signals at td; false where the light could not be had
  const step = (t1, td1, kept) => {
    M.at0 = t1 - (M.stage.from || 0); if (n % 1024 === 0) M.say();           // (for the bar: how many traces, and how far through its time)
    t = t1; td = td1; xo = others(td);
    const first = !kept ? false : n === 0, to = first ? round(x, 'jump') : balance();
    if (said) refused = said;
    if (!to || refused) return false;
    if (!first) { for (const c of chains) c.keep(); for (const B of run) if (B.st) B.st.keep(); }
    was = first ? null : x; x = to;
    goes(x);
    Sv.forEach((S, i) => {
      const q = sv[i];
      if (q.on) { q.fresh = false; q.I = q.next; if (q.d && !first) q.d.keep(); }
      // (engaged at this moment: its output's pole has the jump before it)
      else if (S.lock !== 'off' && t >= tOn[i]) { q.on = q.fresh = true; J = null; was = null; q.out.jump(clamp(S.voff + S.kp * eNow[i] + q.I + (q.d ? q.d.jump(eNow[i]) : 0), S.vmin, S.vmax)); }
      q.e = eNow[i];
    });
    if (!kept) return true;
    const some = n % every === 0;
    for (let i = 0; i < Sv.length; i++) {
      const u = uNow[i], e = eNow[i];
      if (some) { keepE[i].push(e); keepU[i].push(u); }
      if (n >= N - tail) { sumU[i] += u; sumE[i] += e; sumE2[i] += e * e; }
      if (n >= N - 3 * tail) thirds[i][2 - Math.floor((N - 1 - n) / tail)] += u;
      if (n >= half) uHalf[i].push(u);
    }
    if (n >= half) half2.push(...dets.flatMap(d => [d.V, d.mw]), ...eNow);
    for (let k = 0; k < nA; k++) { if (some) keepX[k].push(x[k]); if (n >= N - tail) sumX[k] += x[k]; }
    if (some) { keepT.push(t); for (const [k, v] of val) { let q = ports.get(k); if (!q) ports.set(k, q = []); q.push(v.s); } }
    tEnd = t;
    return true;
  };
  runTones = new Map();
  for (n = 0; n < N; n++) if (!step(n * dt, n * dt, true)) break;
  const nRun = n, done = Math.max(1, n), ntail = Math.max(1, Math.min(tail, done));
  const got = n >= N;
  const xEnd = got ? Array.from(sumX, v => v / ntail) : x.slice();
  const uEnd = got ? Array.from(sumU, v => v / ntail) : Sv.map((S, i) => keepU[i].length ? keepU[i][keepU[i].length - 1] : offOf(S));
  const eEnd = got ? Array.from(sumE, v => v / ntail) : Sv.map((S, i) => keepE[i].length ? keepE[i][keepE[i].length - 1] : 0);
  const eRmsEnd = got ? Array.from(sumE2, (v, i) => Math.sqrt(Math.max(0, v / ntail - eEnd[i] ** 2))) : Sv.map(() => 0);
  // a swing that keeps going: over the second half, the output crossing its mean, and how far it goes
  // (at the frequency of another signal that moves the light or comes into the electronics it is no swing of the loop's own)
  const known = () => [...seen.flat(), ...run.flatMap(B => B.ins.flatMap(q => (q.ext ? q.ext.slow : []))), ...[...runTones].filter(q => q[1] > 1e-6 && q[0] <= fFast).map(q => ({ f: q[0] }))].filter(q => q.f > 0);
  // (with the quicker ones that the cycle after the run is to follow, where all of them share one: once round the loop where
  // it stands shows what of the light's own there is)
  let slow = known(), quick = false, left = [];
  if (got && !refused && o.fQuick > o.fFast && Sv.some(S => S.lock !== 'off')) {
    const u0 = uNow.slice(), e0 = eNow.slice();
    follows(o.fQuick); round(x, 'at');
    u0.forEach((u, i) => { uNow[i] = u; eNow[i] = e0[i]; });
    const all = said ? [] : known(), fast = all.filter(q => q.f > o.fFast);
    if (fast.length && ELEC_IN.commonF0(all, 1024) > 0) { slow = all; quick = true; } else { left = [...new Set(fast.map(q => q.f))]; follows(o.fFast); }
  }
  const forced = f => slow.some(q => [1, 2, 3].some(k => Math.abs(f / (k * q.f) - 1) < 0.01));
  const rings = Sv.map(() => null), osc = uHalf.map((U, i) => {
    if (U.length < 20) return null;
    const m = U.reduce((a, b) => a + b, 0) / U.length;
    let lo = Infinity, hi = -Infinity, cross = [];
    for (let k = 1; k < U.length; k++) { lo = Math.min(lo, U[k]); hi = Math.max(hi, U[k]); if (U[k - 1] < m && U[k] >= m) cross.push(k - 1 + (m - U[k - 1]) / (U[k] - U[k - 1])); }
    const S = Sv[i], amp = (hi - lo) / 2;
    if (cross.length < 4 || !(amp > 0.002 * Math.max(1e-12, S.vmax - S.vmin))) return null;
    // a swing, not noise: its crossings evenly spaced
    const gaps = cross.slice(1).map((c, k) => c - cross[k]), gm = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    if (Math.sqrt(gaps.reduce((a, g) => a + (g - gm) ** 2, 0) / gaps.length) > 0.1 * gm) return null;
    const f = (cross.length - 1) / ((cross[cross.length - 1] - cross[0]) * dt);
    if (forced(f)) return null;
    // (one that dies away is no oscillation, however slowly: the loop is on its way to where it holds. One with no more
    // left at the end than a 500th of the way the output came has died, as what still moves has stopped, below)
    const d = dying(U, cross);
    if (d && d.amp > (Math.max(...keepU[i]) - Math.min(...keepU[i])) / 500) rings[i] = { f, amp: d.amp, half: Math.LN2 / (d.loss * f) };
    return d ? null : { f, amp };
  });
  // still on its way at the end: its mean over the last tenth on past the one before as that was past its own, by more
  // than it strays within a tenth (noise), and what is left, at the rate the steps shrink, over a 500th of the way it came
  const moving = thirds.map((T, i) => {
    if (!got || osc[i] || rings[i] || N < 100) return null;
    const [a, b, c] = T.map(v => v / tail), d1 = b - a, d2 = c - b, r = d2 / d1, U = uHalf[i].slice(-tail);
    if (!(d1 * d2 > 0)) return null;
    const sd = Math.sqrt(U.reduce((s, u) => s + (u - c) ** 2, 0) / U.length), way = Math.max(...keepU[i], c) - Math.min(...keepU[i], c);
    const left = r < 0.98 ? Math.abs(d2) * r / (1 - r) : Infinity;
    return Math.abs(d2) > sd && left > way / 500 ? { by: d2 } : null;
  });
  const limits = sv.map((q, i) => Sv[i].ki !== 0 && Math.abs(q.I) >= 0.999 * Math.max(0, Sv[i].ilim));
  // what each output does over and over once the lock is made: its swing where the loop oscillates
  let tones = Sv.map(() => []), apart = false;
  let reads = null;                                // (each photodiode's mean over what goes on for ever)
  let short = !got;                                 // (the light could not be had to the end of the run, or of the cycle after it)
  const cycle = Sv.map(() => null), low = L => L.reduce((a, v) => Math.min(a, v), Infinity), peak = L => L.reduce((a, v) => Math.max(a, v), -Infinity);
  const O1 = osc.find(Boolean);
  if (O1 && quick) { left = [...new Set(slow.map(q => q.f).filter(f => f > o.fFast))]; follows(o.fFast); }
  if (got && O1) uHalf.forEach((U, i) => {
    const M = Math.min(U.length, Math.round(Math.floor(U.length * dt * O1.f) / (dt * O1.f))), top = Math.min(15, Math.floor(1 / (4 * dt * O1.f)));
    const W = harmonics(Array.from({ length: M }, (_, k) => [(half + U.length - M + k) * dt, U[U.length - M + k]]), O1.f, top, 0);
    uEnd[i] = W.dc; tones[i] = W.tones;
    // (the error and the photodiodes over the same whole swings)
    const w = 2 * dets.length + Sv.length, from = U.length - M, over = c => { let a = 0, lo = Infinity, hi = -Infinity; for (let k = from; k < U.length; k++) { const v = half2[k * w + c]; a += v; lo = Math.min(lo, v); hi = Math.max(hi, v); } return { mean: a / M, lo, hi }; };
    const E = over(2 * dets.length + i), Us = U.slice(from);
    eEnd[i] = E.mean; cycle[i] = { P: 1 / O1.f, own: true, e: [E.lo, E.hi], u: [low(Us), peak(Us)] };
    reads = dets.map((_, j) => ({ V: over(2 * j).mean, mw: over(2 * j + 1).mean }));
  });
  // or how it goes with the other drives' cycle: the run carried on through one, without the noise, in steps that follow
  // those drives (and any tone in the loop's own values), CYCLE_STEPS of them at least: what of the loop is quicker than
  // that settles within a step. Again, up to four times, until a cycle ends as it began
  else if (got && !refused && slow.length && Sv.some(S => S.lock !== 'off')) {
    const f0 = ELEC_IN.commonF0(slow, 1024), P = 1 / f0, T0 = N * dt;
    apart = !(f0 > 0);
    if (f0 > 0) {
      // (a tenth of the run, or, in the finer steps that quick ones need, twenty of the loop's own periods: it is settled but for them)
      const span = quick ? Math.min(T0 / 10, 20 / o.fUnity) : T0 / 10, m = Math.max(1, Math.ceil(span / P)), fTop = Math.max(...slow.map(q => q.f)), fit = 1 / (64 * fTop);
      const Np0 = Math.min(2 ** 20, Math.max(64 * m, Math.round(m * P / (quick ? Math.min(dt, fit) : Math.max(dt, Math.min(P / CYCLE_STEPS, fit))))));
      // (looked at CYCLE_STEPS times over all of it; where that is under 128 times a cycle, so many cycles go by, at every
      // step of its last ones instead)
      const each = Math.max(1, Math.floor(Np0 / CYCLE_STEPS)), last = each > 1 && Np0 / each < 128 * m, every1 = last ? 1 : each;
      const Np = last ? Math.ceil(Np0 / m) * m : Math.ceil(Np0 / every1) * every1, ms = last ? Math.min(m, Math.ceil(CYCLE_STEPS * m / Np)) : m, from = Np - Np / m * ms;
      h = m * P / Np; late = h > 1.5 * dt;
      for (const c of [...chains, ...sv.map(q => q.d), ...run.map(B => B.st)]) if (c) c.set(h);
      J = null; was = null; M.finer(true);
      let trail = [];                                // (some moments of the settled cycle)
      for (let go = 0, t1 = (N - 1) * dt; go < 4 && !refused; go++, t1 += m * P) {
        const S = [], u0 = uNow.slice();
        M.stage = { ...whole, part: 'cycle', round: go + 1, from: t1 }; M.of = m * P;
        let ok = true;
        for (let k = 1; k <= Np && ok; k++, n++) { ok = step(t1 + k * h, t1 + k * h, false); if (ok && k > from && k % every1 === 0) S.push([t1 + k * h, uNow.slice(), x.slice(), eNow.slice(), dets.map(d => d.V), dets.map(d => d.mw), refNow.slice(), sv.map(q => q.I)]); }
        if (!ok) { short = true; break; }
        trail = S.filter((_, k) => k % Math.max(1, Math.floor(S.length / 256)) === 0);
        const top = Math.min(1024, Math.max(64, 4 * Math.round(fTop / f0)), Math.floor(S.length / (2 * ms)) - 1), mean = (j, i) => S.reduce((a, q) => a + q[j][i], 0) / S.length;
        // (settled: at the end of the cycle where it was at its beginning)
        let still = true;
        Sv.forEach((_, i) => {
          const U = S.map(q => q[1][i]), by = uNow[i] - u0[i], way = Math.max(...keepU[i]) - Math.min(...keepU[i]), all = Math.max(way, peak(U) - low(U));
          const W = harmonics(S.map(q => [q[0], q[1][i]]), f0, top, 1e-8 * Math.max(1e-12, Sv[i].vmax - Sv[i].vmin)), E = S.map(q => q[3][i]);
          uEnd[i] = W.dc; tones[i] = W.tones; eEnd[i] = mean(3, i);
          cycle[i] = { P, e: [low(E), peak(E)], u: [low(U), peak(U)], ...strays(Sv[i], S.map(q => [q[1][i], q[3][i], q[6][i], q[7][i]])) };
          moving[i] = Math.abs(by) > all / 500 ? { by } : null; if (!moving[i]) rings[i] = null; still = still && Math.abs(by) <= all * 1e-5;
        });
        A.forEach((_, k) => { xEnd[k] = mean(2, k); });
        reads = dets.map((_, j) => ({ V: mean(4, j), mw: mean(5, j) }));
        if (still) break;
      }
      // (is the light past the turn of the error signal, a fringe's top or a resonance's edge, at some of the cycle? There a small
      // move of the drive moves the error the other way, and the servo pushes it on to the next. One servo on one drive, with no
      // tone in the loop slower than its steps, whose moment would be in it)
      if (!refused && !M.over && Sv.length === 1 && nA === 1 && trail.length && ![...runTones].some(q => q[1] > 1e-6 && q[0] <= fFast)) {
        const u0 = uNow.slice(), e0 = eNow.slice(), d = 1e-3 * M.h[0], still = (g, at) => {
          const L = [g, ...others(at)], R = M.read(L); if (!R) return null;
          dets.forEach((q, j) => { q.lag.forEach((c, k) => c.hold(L[k])); q.amp.hold(R[j].dc); });
          t = td = at; xo = L.slice(1);
          return round([g], 'jump') && eNow[0];
        };
        const way = trail.map(q => { const a = still(q[2][0] - d, q[0]), b = still(q[2][0] + d, q[0]); return a === null || b === null ? 0 : b - a; }), up = way.filter(v => v > 0).length, down = way.filter(v => v < 0).length;
        if (cycle[0]) cycle[0].turned = Math.min(up, down) / way.length;
        uNow[0] = u0[0]; eNow[0] = e0[0];
      }
    }
  }
  rings.forEach((r, i) => { if (r) moving[i] = null; });      // (said as what it is)
  // where it stands still, is that a balance it keeps? A loop past its gain margin that began where it balances has nothing to set
  // it swinging. Each output is pushed for one step by next to nothing, and the same loop goes on for half its run again, the
  // bench's other drives standing as they last were and no noise: what the push left dies away, or grows
  const tips = Sv.map(() => null), said0 = said;
  if (got && !refused && !M.over && M.evals < M.most * 0.9 && !osc.some(Boolean) && !rings.some(Boolean) && !moving.some(Boolean) && ![...runTones].some(q => q[1] > 1e-6 && q[0] <= fFast)) {
    const u0 = uNow.slice(), e0 = eNow.slice(), K = 8, W = Math.floor(N / 2 / K), V = Sv.map(() => []), t0 = t, at = td, set = v => { for (const c of [...chains, ...sv.map(q => q.d), ...run.map(B => B.st)]) if (c) c.set(v); };
    if (h !== dt) { h = dt; late = false; set(dt); J = null; was = null; }
    let ok = W > 1;
    M.stage = { ...whole, part: 'ends', from: t0 }; M.of = K * W * dt;
    for (let k = 1; k <= K * W && ok; k++, n++) {
      const u1 = uNow.slice();
      nudge = k === 1 ? Sv.map((S, i) => (1 + i / 3) * 1e-6 * (S.vmax - S.vmin) * (uNow[i] > (S.vmin + S.vmax) / 2 ? -1 : 1)) : null;
      ok = step(t0 + k * dt, at, false);
      if (ok) uNow.forEach((u, i) => V[i].push(u - u1[i]));
    }
    nudge = null;
    // (by how far it moves a step, so that where it balances need not be known: the most in each eighth of it)
    if (ok) Sv.forEach((S, i) => {
      if (S.lock === 'off') return;
      const v = V[i], top = Array.from({ length: K }, (_, w) => { let a = 0; for (let k = w * W; k < (w + 1) * W; k++) a = Math.max(a, Math.abs(v[k])); return a; }), kick = top[0];
      const grows = top[K - 1] > 10 * kick || top[K - 1] > 1e-3 * kick && top[K - 1] > 1.001 * top[K / 2] && top.slice(K / 2 + 1).every((a, w) => a > top[K / 2 + w]);
      if (!grows) return;
      const up = []; for (let k = (K / 2) * W + 1; k < v.length; k++) if (v[k - 1] < 0 && v[k] >= 0) up.push(k - v[k] / (v[k] - v[k - 1]));
      tips[i] = { f: up.length > 2 ? (up.length - 1) / ((up[up.length - 1] - up[0]) * dt) : 0 };
    });
    uNow.splice(0, u0.length, ...u0); eNow.splice(0, e0.length, ...e0); said = said0; refused = '';
  }
  M.finer(false); M.stage = whole; M.of = N * dt; M.at0 = refused ? tEnd : M.of;
  return { t: keepT, n: nRun, tEnd, xEnd, uEnd, eEnd, eRmsEnd, e: keepE, u: keepU, x: keepX, osc, rings, tones, apart, cycle, reads, ports, moving, limits, left, refused, short, tips };
}
const CYCLE_STEPS = 8192;
/* What a servo does through a settled cycle, from its samples [output, error, what it is held to, integral]: the shares of it
   that its output stands at an end of its range (rail), that its integrator stands at its limit (limit), and that a signal
   which keeps to one side of nothing, as a photodiode's does, is off what it is held to by all of that (swing: dark, or
   twice as bright) */
function strays(S, L) {
  const near = 1e-3 * (S.vmax - S.vmin), top = Math.max(0, S.ilim), side = Math.sign(L[0][2]), of = f => L.filter(f).length / L.length;
  const lit = side !== 0 && L.every(([, e, ref]) => Math.sign(ref) === side && side * (S.sign * e + ref) >= -1e-3 * Math.abs(ref));
  return { rail: of(q => q[0] >= S.vmax - near || q[0] <= S.vmin + near), limit: S.ki && top > 0 ? of(q => Math.abs(q[3]) >= 0.999 * top) : 0, swing: lit ? of(q => Math.abs(q[1]) >= 0.999 * Math.abs(q[2])) : 0 };
}
/* evenly spaced samples [[t, v], …] over whole periods of f: their mean, and the harmonics of f in them up to top (those
   over a millionth of the strongest, none where that is under least, 64 at most) */
function harmonics(L, f, top, least) {
  const n = L.length, dc = L.reduce((a, q) => a + q[1], 0) / n, all = [];
  for (let h = 1; h <= top; h++) {
    let re = 0, im = 0;
    for (const [t, v] of L) { const w = lpW(h * f) * t; re += (v - dc) * Math.cos(w); im -= (v - dc) * Math.sin(w); }
    all.push({ f: h * f, re: 2 * re / n, im: 2 * im / n });
  }
  const size = q => Math.hypot(q.re, q.im), most = mostIn(all, size, 0);
  return { dc, tones: most > least ? all.filter(q => size(q) > 1e-6 * most).sort((a, b) => size(b) - size(a)).slice(0, 64).sort((a, b) => a.f - b.f) : [] };
}
/* a block in time: at(inputs, t, n) its outputs at the end of a step, each { s, T }, with nothing moved; keep() takes the
   inputs last tried; jump(inputs, t, n) the same at the run's first moment, where its states are set; set(dt) its steps */
function makeRun(E, dt, fast, series, why) {
  const I = ELEC_IN, chains = [], ch = F => { const c = chain(F, dt); chains.push(c); return c; };
  const B = of => ({ at: (ins, t, n) => of(ins, t, n, 'at'), jump: (ins, t, n) => of(ins, t, n, 'jump'), keep() { for (const c of chains) c.keep(); }, set(h) { for (const c of chains) c.set(h); } });
  const linear1 = (F, nzPsd, clip) => {
    const c = ch(F), nz = nzPsd ? series(nzPsd) : null;
    return B((ins, t, n, how) => {
      const a = ins[0];
      if (how === 'jump') c.hold(a.s);
      const s = c[how](a.s + (nz ? nz[n] || 0 : 0)), T = scaleT(a.T, c.H);
      return [clip ? clipT(s, T, clip, fast(), t, E.name + '\u2019s output', why) : { s, T }];
    });
  };
  const white = v => Float64Array.from(I.FG, () => v);
  switch (E.kind) {
    case 'amp': return linear1([poleFac(E.gain, E.bw)], white((E.en * 1e-9) ** 2), E.vmax);
    case 'tia': return linear1([poleFac(E.gain, E.bw)], white((E.inoise * 1e-12) ** 2 + (E.gain > 0 ? 4 * I.KT / E.gain : 0)), E.vmax);
    case 'lpf': case 'hpf': case 'bpf': return linear1(filterFactors(E), null, 0);
    case 'att': { const g = Math.pow(10, -Math.max(0, E.db) / 20); return B(ins => [{ s: g * ins[0].s, T: ins[0].T.map(q => ({ f: q.f, re: g * q.re, im: g * q.im })) }]); }
    case 'node': return B(ins => [ins[0]]);
    case 'sum': return B(ins => { const T = []; for (const q of ins[0].T) addT(T, q.f, E.ga * q.re, E.ga * q.im); for (const q of ins[1].T) addT(T, q.f, E.gb * q.re, E.gb * q.im); return [{ s: E.ga * ins[0].s + E.gb * ins[1].s, T }]; });
    case 'mixer': return B((ins, t) => [mixT(ins[0], ins[1], E.k, fast(), t)]);
    case 'biastee': {
      const hp = ch([fac([1, 0], [-lpW(Math.max(1e-6, E.fc)), 0], [-lpW(Math.max(1e-6, E.fc)), 0])]), lp = ch([poleFac(1, Math.max(1e-6, E.fc))]);
      return B((ins, t, n, how) => [{ s: hp[how](ins[0].s) + lp[how](ins[1].s), T: scaleT(ins[0].T, hp.H).concat(scaleT(ins[1].T, lp.H)) }]);
    }
    case 'comp': return B(ins => [{ s: ins[0].s > E.thr ? E.vhi : E.vlo, T: [] }]);
    case 'custom': return B(ins => { let s = 0; try { s = I.customDcValue(E.customDC, ins[0].s); } catch (err) { s = 0; } return [{ s, T: [] }]; });
    case 'daq': {
      // (a sample is of what stood at its input as it was taken, and is held till the next: a delay of its own in the loop)
      const fs = Math.max(1e-3, E.rate), lsb = 2 * Math.max(1e-9, E.range) / 2 ** Math.round(clamp(E.bits, 1, 32)), take = v => clamp(Math.round(v / lsb) * lsb, -E.range, E.range);
      let held = 0, next = 0, last = 0, now = 0, step = dt;
      const due = () => { if (now >= next) { held = take(last); next = (Math.floor(now * fs * (1 + 1e-12)) + 1) / fs; } };
      return {
        jump(ins, t) { last = ins[0].s; now = t; due(); return [{ s: held, T: [] }]; },
        // (where the steps are longer than its samples are apart, it follows its input)
        at(ins, t) { last = ins[0].s; now = t; return [{ s: step * fs > 1 ? take(last) : held, T: [] }]; },
        keep: due, set(h) { step = h; },
      };
    }
    case 'lockin': {
      // its input stage (current, AC coupling), then its two mixers against its reference, each through n poles
      const Ii = I.LOCKIN_I[E.input], pre = [];
      if (Ii) pre.push(poleFac(1, Ii.bw));
      if (E.couple === 'ac') pre.push(fac([1, 0], [-lpW(I.LOCKIN_AC_FC), 0], [-lpW(I.LOCKIN_AC_FC), 0]));
      const pc = ch(pre), nP = Math.round(clamp(E.slope, 1, 4)), tau = Math.max(1e-9, E.tau), lpX = ch(Array.from({ length: nP }, () => poleFac(1, 1 / (2 * Math.PI * tau)))), lpY = ch(Array.from({ length: nP }, () => poleFac(1, 1 / (2 * Math.PI * tau))));
      const k = E.sens > 0 ? I.LOCKIN_OUT_FS / E.sens : 1, nz = Ii ? series(white(Ii.in * Ii.in)) : null;
      let ref = null, refOk = false;
      return B((ins, t, n, how) => {
        let a = ins[0];
        if (E.input === 'amb') { const b = ins[ins.length - 1]; a = { s: a.s - b.s, T: a.T.concat(b.T.map(q => ({ f: q.f, re: -q.re, im: -q.im }))) }; }
        if (!refOk) {
          refOk = true;
          const Rs = E.refsrc === 'int' ? I.lockinSine(E) : (() => { const r = ins[1]; const S = I.zero(); S.dc = 0; S.tones = r.T.map(q => ({ f: q.f, re: q.re, im: q.im })); return S; })();
          ref = lockinRef(E, Rs);
        }
        const s0 = pc.F.length ? pc[how](a.s + (nz ? nz[n] || 0 : 0)) : a.s;
        const T0 = pc.F.length ? scaleT(a.T, pc.H) : a.T, Sg = { s: s0, T: T0 };
        if (!ref) return [{ s: 0, T: [] }, { s: 0, T: [] }];
        if (ref.fd <= fast()) inTime(ref.fd, 1, 0);
        const R = th => ref.fd > fast() ? { s: 0, T: [{ f: ref.fd, re: Math.SQRT2 * Math.cos(th), im: Math.SQRT2 * Math.sin(th) }] } : { s: Math.SQRT2 * Math.cos(lpW(ref.fd) * t + th), T: [] };
        const mx = mixT(Sg, R(ref.th), 1, fast(), t), my = mixT(Sg, R(ref.th + Math.PI / 2), 1, fast(), t);
        // (its outputs held to their full scale, as the steady solve holds them)
        return [{ s: clamp(k * lpX[how](mx.s), -I.LOCKIN_OUT_FS, I.LOCKIN_OUT_FS), T: [] }, { s: clamp(k * lpY[how](my.s), -I.LOCKIN_OUT_FS, I.LOCKIN_OUT_FS), T: [] }];
      });
    }
    default: return B(() => lpOutKeys(E).map(() => ({ s: 0, T: [] })));
  }
}
