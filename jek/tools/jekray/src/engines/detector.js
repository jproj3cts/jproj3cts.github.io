import { diodesOf, isPair, pairK } from '../core/det-pair.js';
import { pdArea, pdGain, pdLimit } from '../core/pd-model.js';
import { cdotc, deg } from '../core/maths.js';
import { C_MM } from '../core/modulators.js';
import { manyColours, pdResp, responsivity } from '../core/rf.js';
import { cohGamma, splitRoot } from '../core/coherence.js';
import { benchNms, lightMode } from '../state/elements.js';
import { lastTrace } from './trace.js';
import { netOnShow } from './steady.js';
import { feetOf, footAdd, footKept } from './face-sum.js';
import { arrivalField, arrivalWindow, detectorReading, deviceMemo, faceArrivals, faceGrids, qpdAdd, qpdOut } from './fibre-face.js';
import { netPower } from './fibre.js';
import { ELEC } from './elec.js';
import { detectorFieldResult, viaCavity } from './pd-cavity.js';

/* ==========================================================================
   What a photodetector reads: the tones that beat on it, its net power, the signal it puts out,
   and an optical spectrum analyser's lines. The instruments that show these: ui/instruments.js.
   ========================================================================== */

/* tones from pairs [{fo, dl, E, root, lp (its line's mW), key, nm}]: same launch pairs at different offsets, and different lasers */
/* broadband light, an amplifier's ASE or a slice of an LED's: it beats with none but its own sidebands (its noise is counted apart) */
const wide = r => !!(r.ase || r.slice);
/* the beat notes on a photodiode, each colour's apart (nm), put together by their frequency: amp (mW) and ph of the light's
   swing, mA and phA of the photocurrent's, each colour's at its own responsivity */
export function toneSum(list, el) {
  const by = new Map(), one = el.type === 'pic' ? el.resp : 0;
  for (const t of list) {
    const k = (t.incoh ? 'x' : '') + Math.round(t.f), r = (one || responsivity(el, t.nm)) * (t.k || 1), c = t.amp * Math.cos(t.ph), s = t.amp * Math.sin(t.ph), q = by.get(k);
    if (q) { q.re += c; q.im += s; q.ra += r * c; q.ia += r * s; q.one = null; } else by.set(k, { f: t.f, incoh: t.incoh, re: c, im: s, ra: r * c, ia: r * s, one: { amp: t.amp, ph: t.ph, mA: r * t.amp, phA: t.ph } });
  }
  return [...by.values()].map(q => Object.assign({ f: q.f, incoh: q.incoh }, q.one || { amp: Math.hypot(q.re, q.im), ph: Math.atan2(q.im, q.re), mA: Math.hypot(q.ra, q.ia), phA: Math.atan2(q.ia, q.ra) }));
}
function beatTones(parts) {
  // (a fully coherent laser's waves at one offset are one field: a comb's many arrive as one each)
  const sums = new Map(), own = [];
  for (const p of parts) {
    if (cohGamma(p.root)) { own.push(p); continue; }
    const k = p.key + '|' + p.fo, q = sums.get(k);
    if (q) p.E.forEach((v, i) => { q.E[i] += v; }); else sums.set(k, Object.assign({}, p, { E: p.E.slice() }));
  }
  parts = [...sums.values(), ...own];
  const tones = new Map(), add = (f, re, im, incoh, nm) => {
    const k = (incoh ? 'x' : '') + Math.round(f) + '|' + nm;
    const t = tones.get(k) || { f, re: 0, im: 0, incoh, nm }; t.re += re; t.im += im; tones.set(k, t);
  };
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    let a = parts[i], b = parts[j];
    if (a.key === b.key) {
      if (a.fo === b.fo) continue;
      if (a.fo > b.fo) [a, b] = [b, a];
      // the fields go as e^{i w t}: the power holds 2 Re[conj(E_a) E_b e^{i (w_b - w_a) t}], so
      // the beat's phase is that of conj(E_a) E_b (cdotc gives E_a conj(E_b))
      const g = cohGamma(a.root), c = cdotc(a.E, b.E), w = 2 * (g ? g(a.dl - b.dl) : 1) * (a.lp || 0);
      add(b.fo - a.fo, w * c[0], -w * c[1], false, a.nm);
    } else if (a.root !== b.root && !wide(a.root) && !wide(b.root)) {
      // two lasers: their difference in frequency, with the offsets
      let df = C_MM / (b.nm * 1e-6) + b.fo - (C_MM / (a.nm * 1e-6) + a.fo);
      if (df < 0) { [a, b] = [b, a]; df = -df; }
      if (df > 1e12) continue;
      const c = cdotc(a.E, b.E), w = 2 * Math.sqrt((a.lp || 0) * (b.lp || 0));
      add(df, w * Math.hypot(c[0], c[1]), 0, true, a.nm);
    }
  }
  return [...tones.values()].map(t => ({ f: t.f, amp: Math.hypot(t.re, t.im), ph: Math.atan2(t.im, t.re), incoh: t.incoh, nm: t.nm })).filter(t => t.amp > 1e-12).sort((x, y) => x.f - y.f);
}

/* the light on a fibre photodetector, mW: a balanced one's second input taken from its first */
export function pdNetMw(el) {
  const net = lastTrace.net;
  if (!net) return 0;
  const p = netPower(net.pd.get(el.id), net.keys);
  return el.balanced ? p - netPower(net.pd.get(el.id + '~'), net.keys) : p;
}

/* and the photocurrent it makes, mA: each wavelength at its own responsivity */
export function pdNetMa(el) {
  const net = lastTrace.net;
  if (!net) return 0;
  if (!manyColours(el)) return (el.type === 'fcomp' ? pdNetMw(el) : netPower(net.pd.get(el.id), net.keys)) * pdResp(el);
  const sum = G => net.keys.reduce((a, K) => a + netPower(G, [K]) * responsivity(el, K.nm), 0);
  return sum(net.pd.get(el.id)) - (el.balanced ? sum(net.pd.get(el.id + '~')) : 0);
}

/* the photodiodes that read a fibre network's light: a fibre photodetector, and an on-chip photodiode */
export const isNetPd = el => (el.type === 'fcomp' || el.type === 'pic') && el.kind === 'pd';
/* what one reads, as its panel gives it: the light on it (mW), the photocurrent (mA), and its output (V, null for a bare
   diode), at its limit or not, with the noise (V rms) and signal to noise (dB) where they are worked out */
export function netPdReading(el) {
  const net = lastTrace.net, mw = el.type === 'fcomp' ? pdNetMw(el) : net ? netPower(net.pd.get(el.id), net.keys) : 0, mA = pdNetMa(el), V = mA * 1e-3 * el.gain;
  const N = pdSignal(el).noise;
  return { mw, mA, V: el.diode ? null : Math.min(V, el.vmax), sat: !el.diode && V > el.vmax, noiseV: N && !el.diode ? N.V : null, snr: N ? N.snr : null };
}

/* a fibre photodiode's light, as parts */
function fibrePdParts(el, minus) {
  const net = lastTrace.net, out = [];
  if (!net) return out;
  const byG = net.pd.get(el.id + (minus ? '~' : ''));
  if (!byG) return out;
  for (const K of net.keys) for (const w of byG.get(K.gk) || []) out.push({ fo: w.fo || 0, dl: w.dl, E: w.E, root: K.root, lp: K.lp, key: K.gk, nm: K.nm });
  return out;
}

/* a free-space photodiode's light: each arriving beam's field summed over the diode against
   each other's, a pair at a time. Its parts' E are then the pair integrals' square roots, so
   they are handled here directly */
function freePdTones(el, coarse, ch) {
  const all = faceArrivals(el);
  if (all.length < 2) return [];
  const { a, b, rect } = pdArea(el), [u0, u1, v0, v1] = arrivalWindow(all, a, b);
  if (!(u1 > u0) || !(v1 > v0)) return [];
  const N = coarse ? 32 : 64;   // (coarse: meanwhile, the cavity's field on its way)
  const key = A => A.coh.replace(/@[^#]*/, ''), root = A => splitRoot(A.src);
  const tones = new Map(), add = (f, re, im, incoh, nm) => {
    const k = (incoh ? 'x' : '') + Math.round(f) + '|' + nm, t = tones.get(k) || { f, re: 0, im: 0, incoh, nm }; t.re += re; t.im += im; tones.set(k, t);
  };
  // (the shapes the light comes in, face-sum.js feetOf, and each arrival's four numbers on its own: a beat is those numbers
  // times what the two shapes make on the diode together)
  const F = feetOf(all), feet = F ? F.feet : all, keyOf = q => ['T', a, b, !!rect, ch ? ch + el.gap : '', N, u0, u1, v0, v1, ...q].join('|');
  // beams that land apart make no beat: those that reach one another are taken together, on a grid as fine as the smallest needs
  for (const { G: set, U, V } of faceGrids(feet, a, [u0, u1, v0, v1], N, N, b)) {
    const here = new Map(set.map(A => [feet.indexOf(A), 0])), nos = [], arr = [];
    all.forEach((A, i) => { if (here.has(F ? F.at[i] : i)) { nos.push(i); arr.push(A); } });
    if (arr.length < 2) continue;
    let pts = null;
    // (each point weighed by its cell; for a QPD's output ch by its share of the quarters that output adds too, + or -, its gap none)
    const wts = [];
    const points = () => {
      if (pts) return pts;
      pts = [];
      for (const { x: u, d: du } of U) for (const { x: v, d: dv } of V) {
        if (!rect && u * u + v * v > a * a) continue;
        let w = du * dv;
        if (ch) { const q4 = [0, 0, 0, 0]; qpdAdd(q4, u, v, 1, el.gap, du, dv); w *= qpdOut(q4, ch); if (!w) continue; }
        wts.push(w); pts.push([u, v]);
      }
      return pts;
    };
    // beams of one fully coherent laser at one offset do not beat with each other, and every pair
    // of them across two offsets is weighted alike: their fields are summed first and the sums
    // paired (a cavity's dozens of round trips become one beam a sideband). A laser of finite
    // coherence weighs each pair by its delay, so its beams stay apart; so do pairs across lasers,
    // each adding its own magnitude
    const groups = new Map();
    arr.forEach((A, i) => {
      const k = cohGamma(root(A)) ? 'i' + i : key(A) + '|' + A.fo;
      const g = groups.get(k);
      if (g) { g.mem.push(i); return; }
      groups.set(k, { A, mem: [i] });
    });
    const G = [...groups.values()];
    // what two lots of arrivals (their places in arr) make together, sum over the diode of E_A conj(E_B)
    let pairInt;
    if (F) {
      const kept = footKept(keyOf([...here.keys()].map(i => F.keys[i])), () => new Map()), fields = new Map(), sums = new Map();
      const place = new Map([...here.keys()].map((i, q) => [i, q])), few = here.size <= Math.max(8, 4 * G.length);
      const field = i => {
        let S = fields.get(i);
        if (!S) { const P = points(); S = { re: new Float64Array(P.length), im: new Float64Array(P.length) }; for (let k = 0; k < P.length; k++) { const E = arrivalField(feet[i], P[k][0], P[k][1]); S.re[k] = E[0]; S.im[k] = E[1]; } fields.set(i, S); }
        return S;
      };
      const both = (i, j) => {
        const swap = place.get(i) > place.get(j), k0 = swap ? place.get(j) * here.size + place.get(i) : place.get(i) * here.size + place.get(j);
        let m = kept.get(k0);
        if (!m) { const A = field(swap ? j : i), B = field(swap ? i : j); let re = 0, im = 0; for (let k = 0; k < wts.length; k++) { re += wts[k] * (A.re[k] * B.re[k] + A.im[k] * B.im[k]); im += wts[k] * (A.im[k] * B.re[k] - A.re[k] * B.im[k]); } kept.set(k0, m = [re, im]); }
        return swap ? [m[0], -m[1]] : m;
      };
      const added = new Map(), sumOf = mem => { let m = added.get(mem); if (!m) added.set(mem, m = footAdd(F, mem.map(i => nos[i]))); return m; };
      const whole = mem => {
        let S = sums.get(mem);
        if (!S) {
          const n = points().length; S = [0, 1, 2, 3].map(() => new Float64Array(n));
          for (const [i, c] of sumOf(mem)) { const E = field(i); for (let k = 0; k < n; k++) for (const q of [0, 2]) { S[q][k] += c[q] * E.re[k] - c[q + 1] * E.im[k]; S[q + 1][k] += c[q] * E.im[k] + c[q + 1] * E.re[k]; } }
          sums.set(mem, S);
        }
        return S;
      };
      pairInt = (ma, mb) => {
        let re = 0, im = 0;
        if (few || ma.length === 1 && mb.length === 1) {
          for (const [i, C] of sumOf(ma)) for (const [j, D] of sumOf(mb)) { const c = cdotc(C, D), m = both(i, j); re += c[0] * m[0] - c[1] * m[1]; im += c[0] * m[1] + c[1] * m[0]; }
          return [re, im];
        }
        const A = whole(ma), B = whole(mb);
        for (let k = 0; k < wts.length; k++) for (const q of [0, 2]) { re += wts[k] * (A[q][k] * B[q][k] + A[q + 1][k] * B[q + 1][k]); im += wts[k] * (A[q + 1][k] * B[q][k] - A[q][k] * B[q + 1][k]); }
        return [re, im];
      };
    } else {
      const P = points(), Fi = arr.map(A => P.map(([u, v]) => arrivalField(A, u, v))), sums = new Map();
      const whole = mem => {
        if (mem.length === 1) return Fi[mem[0]];
        let S = sums.get(mem);
        if (!S) sums.set(mem, S = P.map((_, k) => { const t = [0, 0, 0, 0]; for (const m of mem) for (let c = 0; c < 4; c++) t[c] += Fi[m][k][c]; return t; }));
        return S;
      };
      pairInt = (ma, mb) => { const FA = whole(ma), FB = whole(mb); let re = 0, im = 0; for (let k = 0; k < P.length; k++) { const c = cdotc(FA[k], FB[k]), w = wts[k]; re += w * c[0]; im += w * c[1]; } return [re, im]; };
    }
    const one = arr.map((_, i) => [i]);
    for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) {
      let A = G[i].A, B = G[j].A;
      const same = key(A) === key(B);
      if (same && A.fo === B.fo) continue;
      if (!same && root(A) === root(B)) continue;
      let re, im;
      if (same) {
        [re, im] = pairInt(G[i].mem, G[j].mem);
        if (A.fo > B.fo) { [A, B] = [B, A]; im = -im; }
        // re + i im is now <E_A conj(E_B)>, A the lower: the beat's phase is its conjugate's
        const g = cohGamma(root(A)), w = 2 * (g ? g(A.gpl + A.lag - B.gpl - B.lag) : 1) * (A.b.lmw || 0);
        add(B.fo - A.fo, w * re, -w * im, false, A.nm);
      } else {
        let df = C_MM / (B.nm * 1e-6) + B.fo - (C_MM / (A.nm * 1e-6) + A.fo);
        if (Math.abs(df) > 1e12) continue;
        // two lasers: each pair of their beams on its own, as before
        let m = 0;
        for (const p of G[i].mem) for (const q of G[j].mem) { const [r2, i2] = pairInt(one[p], one[q]); m += Math.hypot(r2, i2); }
        add(Math.abs(df), 2 * Math.sqrt((A.b.lmw || 0) * (B.b.lmw || 0)) * m, 0, true, A.nm);
      }
    }
  }
  return [...tones.values()].map(t => ({ f: t.f, amp: Math.hypot(t.re, t.im), ph: Math.atan2(t.im, t.re), incoh: t.incoh, nm: t.nm })).filter(t => t.amp > 1e-12).sort((x, y) => x.f - y.f);
}

/* a QPD's output ch ('x', 'y' or 'sum'): the beat notes its quarters' light makes, added and taken from each other as the
   output does (as pdSignal's tones: amp in mW of light, ph); behind a cavity, its sum's from the solved field, X and Y none */
export function qpdTones(el, ch) {
  // (in the diffracted field: its outputs' beat notes from the field on its quarters)
  if (lightMode() === 'field') { const Ff = detectorFieldResult(el); return !Ff ? [] : toneSum(ch === 'sum' ? Ff.tones : (Ff.qtones || {})[ch] || [], el); }
  return toneSum(deviceMemo(Object.assign({}, el, { id: el.id + '#tones' }), () => freePdTones(el, false, ch), 'qpd-' + ch), el);
}
/* An optical spectrum analyser's view: each launch reaching it as a line at its wavelength, as
   wide as its own line (lambda^2 / coherence length: a laser's narrow, an LED's or a slice of
   ASE broad), seen through the analyser's resolution: a Gaussian of width sqrt(line^2 + rbw^2)
   holding the line's power, so a line narrower than the resolution peaks at its power and a
   broad one at its power in a resolution bandwidth. */
export function osaLines(el) {
  const net = netOnShow(), out = [];
  if (!net) return out;
  const byG = net.pd.get(el.id);
  for (const K of net.keys) {
    const m = netPower(byG, [K]);
    if (!(m > 1e-15)) continue;
    const w = K.root.coh > 0 ? K.nm * K.nm * 1e-6 / K.root.coh : 0, k = K.nm.toFixed(5) + '|' + w.toPrecision(4);
    const q = out.find(x => x.k === k);
    if (q) q.mw += m; else out.push({ k, nm: K.nm, mw: m, w, name: K.root.name || '' });
  }
  return out.sort((a, b) => a.nm - b.nm);
}

export function osaTrace(el, lines, lo, hi, n) {
  const rbw = Math.max(1e-6, el.rbw), xs = [], ys = [];
  for (let i = 0; i < n; i++) {
    const x = lo + (hi - lo) * i / (n - 1);
    let p = 0;
    for (const L of lines) { const W = Math.hypot(L.w, rbw); p += L.mw * rbw / W * Math.exp(-4 * Math.LN2 * ((x - L.nm) / W) ** 2); }
    xs.push(x); ys.push(p);
  }
  return { xs, ys };
}

/* the highest point of its trace over its span { nm, dbm }, looked for at each line's own centre as well as between
   (a line narrower than a step of the trace peaks between two of its points); null with no light in the span */
export function osaPeak(el, lines, lo, hi) {
  const at = lines.map(L => L.nm).filter(x => x >= lo && x <= hi), T = osaTrace(el, lines, lo, hi, 600);
  let nm = 0, p = 0;
  T.xs.forEach((x, i) => { if (T.ys[i] > p) { nm = x; p = T.ys[i]; } });
  for (const x of at) { const y = osaTrace(el, lines, x, x + 1, 2).ys[0]; if (y >= p) { nm = x; p = y; } }
  return p > 0 ? { nm, dbm: 10 * Math.log10(p) } : null;
}

/* its span: as set, or every line with three of its widths either side (at least 40 resolutions) */
export function osaSpan(el, lines) {
  const rbw = Math.max(1e-6, el.rbw);
  let lo = el.wmin, hi = el.wmax;
  if (lo > 0 && hi > lo) return [lo, hi];
  if (lines.length) { lo = Math.min(...lines.map(L => L.nm - 3 * Math.hypot(L.w, rbw))); hi = Math.max(...lines.map(L => L.nm + 3 * Math.hypot(L.w, rbw))); }
  else { lo = 1500; hi = 1600; }
  const mid = (lo + hi) / 2, half = Math.max((hi - lo) / 2, 20 * rbw);
  return [mid - half, mid + half];
}

/* a balanced detector's tones: the first input's less the second's, as fields at each
   frequency (a beat between unrelated lasers, with no phase to it, adds in power) */
function balancedTones(A, B) {
  const m = new Map();
  for (const [L, sg] of [[A, 1], [B, -1]]) for (const t of L) {
    const k = (t.incoh ? 'x' : '') + Math.round(t.f), q = m.get(k) || { f: t.f, re: 0, im: 0, p: 0, ra: 0, ia: 0, pa: 0, incoh: t.incoh };
    if (t.incoh) { q.p += t.amp * t.amp; q.pa += t.mA * t.mA; } else { q.re += sg * t.amp * Math.cos(t.ph); q.im += sg * t.amp * Math.sin(t.ph); q.ra += sg * t.mA * Math.cos(t.phA); q.ia += sg * t.mA * Math.sin(t.phA); }
    m.set(k, q);
  }
  return [...m.values()].map(q => q.incoh ? { f: q.f, amp: Math.sqrt(q.p), ph: 0, mA: Math.sqrt(q.pa), phA: 0, incoh: true } : { f: q.f, amp: Math.hypot(q.re, q.im), ph: Math.atan2(q.im, q.re), mA: Math.hypot(q.ra, q.ia), phA: Math.atan2(q.ia, q.ra) }).filter(t => t.amp > 1e-15 || t.mA > 1e-15).sort((a, b) => a.f - b.f);
}

/* the signal: DC (mW), tones (mW of optical power swing, and V out), the mixer */
export function pdSignal(el) {
  const fibre = el.type === 'fcomp' || el.type === 'pic';                                     // PIC hook: an on-chip photodiode reads as a fibre one
  const dc = fibre ? (el.type === 'fcomp' ? pdNetMw(el) : lastTrace.net ? netPower(lastTrace.net.pd.get(el.id), lastTrace.net.keys) : 0) : detectorReading(el).mw;
  // (in the diffracted field, its tones are the field's on its disc; in Rays a beam's beat notes are none)
  const Ff = !fibre && !isPair(el) && lightMode() === 'field' ? detectorFieldResult(el) : null;
  // (each at the responsivity of its own light: toneSum)
  const lessK = L => L.map(t => Object.assign({}, t, { mA: t.mA * pairK(el) }));      // (a balanced detector's second diode)
  const tones = isPair(el) ? balancedTones(pdSignal(diodesOf(el)[0]).tones, lessK(pdSignal(diodesOf(el)[1]).tones)) : fibre ? (el.balanced ? balancedTones(toneSum(beatTones(fibrePdParts(el)), el), toneSum(beatTones(fibrePdParts(el, true)), el)) : toneSum(beatTones(fibrePdParts(el)), el)) : Ff ? toneSum(Ff.tones, el) : lightMode() === 'field' ? [] : toneSum(deviceMemo(Object.assign({}, el, { id: el.id + (viaCavity(el) ? '#tones~' : '#tones') }), () => freePdTones(el, viaCavity(el))), el);
  const rd = fibre ? null : detectorReading(el);
  // B, the amplifier's 3 dB corner, a single pole (as elec.js filters it): tones roll off by it; white
  // noise through it integrates to its equivalent noise bandwidth, Bn = (pi/2) B
  const G = el.diode ? 1 : pdGain(el), B = el.bandwidth, Bn = Math.PI / 2 * B, V = mA => mA * 1e-3 * G, Vdc = V(fibre ? pdNetMa(el) : rd.mA);
  for (const t of tones) { const Hm = 1 / Math.sqrt(1 + (t.f / B) ** 2); t.V = V(t.mA) * Hm; t.phV = t.phA - Math.atan(t.f / B); }
  const out = { dc, Vdc, tones, vmax: pdLimit(el), B, Bn, ...(rd && rd.refused ? { refused: rd.refused } : {}), ...((rd ? rd.pending : fibre && lastTrace.net && lastTrace.net.pending) ? { pending: true } : {}) };
  if (fibre && lastTrace.net) {
    // noise: shot noise on all the light, the gain resistor's Johnson noise, and where an
    // amplifier's ASE arrives, the signal beating with the ASE of its own polarisation and
    // the ASE with itself (over the ASE's optical band Bo)
    // each input on its own (a balanced detector has two): its broadband light (an amplifier's
    // ASE, an LED, any source set incoherent), slice by slice with both polarisations together,
    // which beats with itself and with the signal, and the rest, the signal, and its wavelength
    const respAt = nm => (el.type === 'pic' ? el.resp : responsivity(el, nm)), side = byG => {
      const sl = new Map();
      let ase = 0, tot = 0, sigNm = null, sigMw = 0, Is = 0, Ia = 0;               // (Is, Ia: the photocurrents, A, each colour's at its own responsivity)
      for (const K of lastTrace.net.keys) {
        const m = netPower(byG, [K]), r = respAt(K.nm);
        tot += m;
        if (K.root.ase || (K.root.cmode === 'broad' && !(K.root.tau > 0) && K.root.coh > 0)) { ase += m; Ia += r * m * 1e-3; const k = K.nm.toFixed(6), s = sl.get(k) || { nm: K.nm, A: 0, B: K.root.nb || C_MM / K.root.coh }; s.A += r * m * 1e-3; sl.set(k, s); }
        else { Is += r * m * 1e-3; if (m > sigMw) { sigMw = m; sigNm = K.nm; } }
      }
      // the signal beats with the ASE of its own polarisation at its own wavelength (spectral density there)
      let dens = 0;
      if (sigNm !== null && sl.size) { let best = null; for (const s of sl.values()) if (!best || Math.abs(s.nm - sigNm) < Math.abs(best.nm - sigNm)) best = s; dens = best.A / best.B; }
      let aa = 0; for (const s of sl.values()) aa += s.A ** 2 / s.B;
      Is = Math.max(0, Is);
      return { ase, Is, Ia, sigAse: 2 * Is * dens * Bn, aseAse: aa * Bn };
    };
    const sides = [side(lastTrace.net.pd.get(el.id))];
    if (el.balanced) sides.push(side(lastTrace.net.pd.get(el.id + '~')));
    // shot noise on all the light either side; the excess (beat) noise, a balanced detector cancels to its common-mode rejection
    const cm = el.balanced ? Math.pow(10, -(el.cmrr || 0) / 10) : 1, sum = k => sides.reduce((a, x) => a + x[k], 0);
    const q = 1.602176634e-19, kT = 1.380649e-23 * 295, amp = !el.diode && el.type === 'fcomp';
    const parts = { shot: 2 * q * (sum('Is') + sum('Ia') + (el.dark || 0) * 1e-9) * Bn, thermal: !el.diode && G > 0 ? 4 * kT * Bn / G : 0,
      sigAse: cm * sum('sigAse'), aseAse: cm * sum('aseAse'), amp: amp ? ((el.ampNoise || 0) * 1e-12) ** 2 * Bn : 0 };
    const i2 = parts.shot + parts.thermal + parts.sigAse + parts.aseAse + parts.amp, ase = sum('ase');
    const Is = Math.abs(sides[0].Is - (sides[1] ? sides[1].Is : 0));
    // (sat: its output at its limit, where what comes out is the limit and has no signal to noise)
    const sat = !el.diode && Math.abs(Vdc) > pdLimit(el);
    out.noise = { ase, parts, i2, V: Math.sqrt(i2) * G, sat, snr: !sat && Is > 0 && i2 > 0 ? 10 * Math.log10(Is * Is / i2) : null };
  }
  if (el.demodF > 0) {
    const fd = el.demodF * 1e6, pd = el.demodPhase * deg;
    let I = 0; for (const t of tones) if (!t.incoh && Math.abs(t.f - fd) < 1) I += 0.5 * t.V * Math.cos(t.phV - pd);
    out.mixer = I;
  }
  return out;
}

/* the signal with what drives the light on the bench in it (a chopper, a modulated laser, an
   AOM or EOM on a drive: ELEC hook), when anything does; else just its beat notes. Tones as
   pdSignal's: V the output's amplitude, amp the light's swing in mW. */
export function pdSignalAll(el) {
  const S = pdSignal(el), E = ELEC.detSignal(el);
  if (!E) return S;
  if (E.pending) return Object.assign({}, S, { pending: true });      // (still being worked out: its 0 is no reading)
  if (E.refused) return Object.assign({}, S, { notDone: E.cause || E.refused, apart: E.apart });      // (a drive on the bench not worked out: nor is the light)
  const fibre = el.type === 'fcomp' || el.type === 'pic', rd = fibre ? null : detectorReading(el);           // PIC hook: an on-chip photodiode reads as a fibre one
  // (light of several colours: its swings are its own, as the output's are no one number times them)
  const W = manyColours(el) && ELEC.detLight(el), swing = f => { const t = W.tones.find(q => Math.abs(q.f - f) <= 1e-9 * f); return t ? Math.hypot(t.re, t.im) : 0; };
  const R = fibre ? pdResp(el) : rd.mw > 0 ? rd.mA / rd.mw : responsivity(el, benchNms()[0]), k = R * 1e-3 * (el.diode ? 1 : pdGain(el));   // output per mW
  const tones = E.tones.map(t => { const V = Math.hypot(t.re, t.im); return { f: t.f, V, phV: Math.atan2(t.im, t.re), amp: W ? swing(t.f) : k > 0 ? V / k : 0, incoh: false }; })
    .concat(S.tones.filter(t => t.incoh)).sort((a, b) => a.f - b.f);
  return Object.assign({}, S, { Vdc: E.dc, dc: W ? W.dc : k > 0 ? E.dc / k : S.dc, tones, unit: E.unit, driven: true, vmax: el.diode ? Infinity : S.vmax });
}

/* what a photodiode's Signal views show: the signal its electrical output carries (beat notes,
   the bench's drives, its noise), with beats between different lasers as tones of no fixed phase */
export function pdInstSignal(el) {
  const S = ELEC.detSignalFull(el), inc = pdSignal(el).tones.filter(t => t.incoh);
  return inc.length ? Object.assign({}, S, { tones: S.tones.concat(inc.map(t => ({ f: t.f, re: t.V, im: 0, incoh: true }))) }) : S;
}
