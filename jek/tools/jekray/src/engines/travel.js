import { C_MM } from '../core/modulators.js';
import { viewTime } from '../state/clock.js';
import { lightMode } from '../state/elements.js';
import { slowHz, steadySig } from './elec.js';
import { meanBeams, steadyBusy } from './steady.js';
import { lastTrace, traceStoreOn } from './trace.js';

/* ==========================================================================
   A quick drive's light at one moment. A drive that turns while light crosses the bench is written on it as sidebands
   (core/fastdrive.js), each a beam of the trace at its own offset, with the phase its offset gathers on the way. The light
   at a place and a moment is their sum there: along a beam the power is not one figure but a wave going down it at the
   group velocity, and each beam is handed on as pieces short against that wave, each with the power in it now. Beams of one
   laser that came the same way are added so (a cavity's round trips stay the separate envelopes they are drawn as). A beat
   too quick to be seen (slowHz) is left at its mean, nothing: with none seen, or no moment on show, the beam is one at its mean
   power, so that what is drawn of it is its light and not whichever sideband comes first.
   ========================================================================== */
const PER_WAVE = 16, PIECES = 64;
const groupsKept = new WeakMap();
/* the beams that differ only in their offsets: [{ mem: [index in B], dc, tones: [{ f, re, im }] (the power at the beam's end,
   as a share of its launch like w), mm: its group path }], and which of them each beam is in */
function groupsIn(B) {
  let K = groupsKept.get(B);
  if (K) return K;
  const ids = new Map(), way = new Map(), byWay = new Map(), of = new Array(B.length).fill(-1), G = [];
  const id = k => { let n = ids.get(k); if (n === undefined) ids.set(k, n = ids.size); return n; };
  B.forEach((b, i) => {
    if (b.fan || !b.J) { way.set(i, id('own' + i)); return; }
    const up = b.parent >= 0 && way.has(b.parent) ? way.get(b.parent) : b.src.replace(/~.*$/, '');
    const k = id([up, (b.coh || '').replace(/@[^#]*/, ''), b.bench, b.pol, b.par, b.ev && b.ev.bypass ? 1 : 0, ...[b.x0, b.y0, b.z0 || 0, b.dx, b.dy, b.uz || 0, b.len].map(v => +v.toFixed(5) || 0)].join('|'));
    way.set(i, k);
    if (!byWay.has(k)) { byWay.set(k, G.length); G.push({ mem: [] }); }
    of[i] = byWay.get(k); G[of[i]].mem.push(i);
  });
  for (const g of G) {
    const E = g.mem.map(i => { const b = B[i], j = b.J.reduce((a, v) => a + v * v, 0), s = j > 0 ? Math.sqrt(Math.max(0, b.w) / j) : 0; return { fo: b.fo || 0, J: b.J.map(v => v * s) }; }), at = new Map();
    g.dc = 0;
    E.forEach((a, i) => { for (let j = i; j < E.length; j++) {
      const [p, q] = a.fo <= E[j].fo ? [a, E[j]] : [E[j], a], P = p.J, Q = q.J, f = q.fo - p.fo;
      // (J is the field's conjugate: conj(E_p) E_q, p the lower, is P conj(Q))
      const re = P[0] * Q[0] + P[1] * Q[1] + P[2] * Q[2] + P[3] * Q[3], im = P[1] * Q[0] - P[0] * Q[1] + P[3] * Q[2] - P[2] * Q[3];
      if (i === j) g.dc += re;
      else if (f > 0) { const t = at.get(f) || { f, re: 0, im: 0 }; t.re += 2 * re; t.im += 2 * im; at.set(f, t); }
      // (two of one offset the same way: halves of one light, as powers)
    } });
    g.tones = [...at.values()].filter(t => Math.hypot(t.re, t.im) > 1e-4 * g.dc);
    g.many = new Set(E.map(e => e.fo)).size > 1;
    const b = B[g.mem[0]]; g.mm = (b.ng || b.n || 1) * (b.len3 || b.len); g.lead = b.endEl ? g.mm : 0;
  }
  groupsKept.set(B, K = { G, of });
  return K;
}
/* a wave of so many turns over a length, as its mean over that length */
export const meanTurn = n => (Math.abs(n) < 1e-6 ? 1 : Math.sin(Math.PI * n) / (Math.PI * n));
/* the power in group g, as w counts it, over a piece mm long whose middle is back mm of group path short of where its beams'
   phases are given, at time T */
const powerIn = (g, seen, T, back, mm) => Math.max(0, seen.reduce((a, t) => { const p = 2 * Math.PI * t.f * (T + back / C_MM); return a + meanTurn(t.f * mm / C_MM) * (t.re * Math.cos(p) - t.im * Math.sin(p)); }, g.dc));
/* beams B as they are at time T: B itself where nothing on them beats slowly enough to be seen */
export function travelling(B, T) {
  if (!B || !B.some(b => b.fo)) return B;
  const { G, of } = groupsIn(B), lim = slowHz() * (1 + 1e-9), seen = G.map(g => (T === null ? [] : g.tones.filter(t => t.f <= lim)));
  if (!G.some(g => g.many)) return B;
  const out = [], last = new Array(B.length), done = new Set();
  B.forEach((b, i) => {
    const n = of[i], g = n < 0 ? null : G[n];
    if (g && done.has(n)) return;
    const S = g ? seen[n] : [], own = k => (k >= 0 && last[k] !== undefined ? last[k] : k < 0 || k === undefined ? k : -1);
    if (!g || !g.many) { last[i] = out.length; out.push(own(b.parent) === b.parent ? b : withEnd(Object.assign({}, b, { parent: own(b.parent) }), b)); return; }
    done.add(n);
    const N = Math.max(1, Math.min(PIECES, Math.ceil(PER_WAVE * g.mm * Math.max(0, ...S.map(t => t.f)) / C_MM))), L3 = b.len3 || b.len;
    for (let j = 0; j < N; j++) {
      const s = j / N, q = Object.assign({}, b, { w: powerIn(g, S, T, g.lead - g.mm * (j + 0.5) / N, g.mm / N), fo: 0, parent: j ? out.length - 1 : own(b.parent) });
      if (N > 1) {
        Object.assign(q, { x0: b.x0 + b.dx * b.len * s, y0: b.y0 + b.dy * b.len * s, qr: b.qr + L3 * s, len: b.len / N, opl: (b.opl || 0) + b.n * L3 * s, gpl: (b.gpl || 0) + g.mm * s });
        if (b.len3) q.len3 = b.len3 / N;
        if (b.d3) q.d3 = b.d3.map(v => v / N);
        if (b.z0 !== undefined) q.z0 = b.z0 + (b.uz || 0) * b.len * s;
        if (j) { q.ev = null; q.piece = true; }
        if (j < N - 1) q.endEl = null;
      }
      out.push(j === N - 1 ? withEnd(q, b) : q);
    }
    for (const k of g.mem) last[k] = out.length - 1;
  });
  // (how bright a source's strongest light is, for what is drawn against it: its mean, not the moment's)
  return Object.defineProperty(out, 'base', { value: B });
}
const withEnd = (q, b) => (b.endSurf ? Object.defineProperty(q, 'endSurf', { value: b.endSurf, enumerable: false }) : q);

/* ---------- the same for a field ----------
   A field is not told by its power: where two ways meet, their sidebands add into fringes that run. So the light is handed
   to the field engine, and to a screen's figures, with each offset turned to the moment on show, and offsets whose beats
   can be seen as one light: what adds light of one laser then adds the sidebands too, at that moment, whatever ways they
   came. Offsets too far apart to be seen beating stay lights of their own, which add as powers */
/* which offsets go together at slowHz: offset -> its light's name, '' for the laser's own */
function lightsOf(L) {
  const F = [...new Set(L.map(b => b.fo || 0))].sort((a, b) => a - b);
  if (F.length < 2) return null;
  const lim = slowHz() * (1 + 1e-9), sets = [[F[0]]];
  for (let i = 1; i < F.length; i++) if (F[i] - F[i - 1] <= lim) sets.at(-1).push(F[i]); else sets.push([F[i]]);
  if (sets.length === F.length) return null;
  return new Map(sets.flatMap(S => S.map(f => [f, S.includes(0) ? '' : '@' + S[0]])));
}
/* beams, or arrivals at a face, L as they are at time T, one for one: L itself where no beat is seen. A field's phase goes on
   as e^(i 2 pi fo T), and J is its conjugate. at: how the offset's phase still turns along a drawn beam (groupCut) */
export function atMoment(L, T) {
  const K = L && T !== null && lightsOf(L);
  if (!K) return L;
  return L.map(b => {
    const fo = b.fo || 0;
    if (!fo) return b;
    const a = -2 * Math.PI * ((fo * T) % 1), c = Math.cos(a), s = Math.sin(a), J = b.J;
    const q = Object.assign({}, b, { coh: (b.coh || '').replace(/@[^#]*/, K.get(fo)), turns: fo });
    if (J) q.J = [J[0] * c - J[1] * s, J[0] * s + J[1] * c, J[2] * c - J[3] * s, J[2] * s + J[3] * c];
    return withEnd(q, b);
  });
}
/* How far such an offset's phase has turned t along its beam, from where it is given (its end, or its start where it meets
   nothing); and how far apart the beats of beams running together stand along them, mm (0: none) */
export const turnAt = (b, t) => (b.turns ? 2 * Math.PI * ((b.turns * ((b.endEl ? b.len3 || b.len : 0) - t) * (b.ng || b.n) / C_MM) % 1) : 0);
export function beatMm(L) {
  if (!L.some(b => b.turns)) return 0;
  const F = L.map(b => b.turns || 0), d = Math.max(...F) - Math.min(...F);
  return d > 0 ? C_MM / (d * (L[0].ng || L[0].n)) : 0;
}
/* The bench's beams for its drawn field and its screens; the trace's own but while a quick drive is seen moving. In the
   diffracted field, where a drive is gone through level by level and seen at its mean, they are marked so (mean: what
   drives them), and the engine takes every moment's instead (wholeBeams), which only it need work out: elsewhere
   the mark tells the light's key */
let shownMemo = { B: null, T: null, hz: 0, sig: '', out: null, turned: false }, wholeMemo = { of: null, out: null };
// (marked so and otherwise the trace's own, beam for beam: which trace's, for what is kept by it)
const asTraced = new WeakMap();
export const tracedOf = L => asTraced.get(L) || L;
/* The moments of a cycle that is stepped through round after round, kept with the trace each is of while that is kept (engines/trace.js
   traceStoreOn): the same beams each time round, with what is kept by them (the field's key). Up to so many beams in all */
const MOMENT_BEAMS = 200000;
let moments = { by: new WeakMap(), n: 0 };
export const isShownNow = L => L === shownMemo.out && !!lastTrace && shownMemo.B === lastTrace.beams;
export function shownBeams() {
  const B = lastTrace && lastTrace.beams, T = viewTime();
  if (!B || steadyBusy()) return B;
  const sig = lightMode() === 'field' ? steadySig(true) : '';
  if (T === null && !sig) return B;
  if (shownMemo.B !== B || shownMemo.T !== T || shownMemo.hz !== slowHz() || shownMemo.sig !== sig) {
    const keep = T !== null && traceStoreOn(), at = T + '|' + slowHz() + '|' + sig, had = keep && moments.by.get(B), was = had && had.get(at);
    if (was) { shownMemo = was; return was.out; }
    let out = atMoment(B, T);
    const turned = out !== B;
    if (sig) { out = Object.assign(out.slice(), { mean: sig }); if (!turned) asTraced.set(out, B); }
    shownMemo = { B, T, hz: slowHz(), sig, out, turned };
    if (keep && turned) {
      if (moments.n + out.length > MOMENT_BEAMS) moments = { by: new WeakMap(), n: 0 };
      if (!moments.by.has(B)) moments.by.set(B, new Map());
      moments.by.get(B).set(at, shownMemo); moments.n += out.length;
    }
  }
  return shownMemo.out;
}
export function wholeBeams(L) {
  if (!L.mean || L.parts) return L;
  if (wholeMemo.of !== L) wholeMemo = { of: L, out: meanBeams(L, L.mean, b => atMoment(b, viewTime())) || L.slice() };
  return wholeMemo.out;
}
/* what tells the light of one moment from another's in a key, where the trace alone does not: '' where it does. (Beams only
   marked as a mean are at every moment the same: with the moment in their name, a screen's figure of the steady light was
   looked for by another name than it was kept by, and the light at the drives' means read for it) */
export const momentTag = () => { const B = lastTrace && lastTrace.beams, S = shownBeams(); return S === B || viewTime() === null || !shownMemo.turned ? '' : '|T' + viewTime(); };
