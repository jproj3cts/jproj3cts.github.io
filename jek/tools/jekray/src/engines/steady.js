import { TEST_MODE } from '../../../shared/core/runtime.js';
import { hooks } from '../core/hooks.js';
import { STUDY } from '../core/study.js';
import { getEl, lightMode } from '../state/elements.js';
import { viewTime } from '../state/clock.js';
import { project } from '../state/project.js';
import { lastTrace, lastTraceKey, lastTraceMs, loadGen, setLastTrace } from './trace.js';
import { MOMENT, arrivalsAre, faceArrivals, fibreCoupling } from './fibre-face.js';
import { netPower } from './fibre.js';
import { travelling } from './travel.js';
import { ccdRead } from './ccd.js';
import { specLines } from './spectrometer.js';
import { ELEC_IN, keyInLook, steadyDrives, steadyLevels, steadySig } from './elec.js';
import { binCache, binKey, binnedField, screenStats } from './screen-stats.js';
import { statsCache } from './pd-cavity.js';

/* ==========================================================================
   The bench's light in the steady state, where drives move it: its mean over their cycle.
   The bench is traced at a set of moments, each with its share of the time (gaussNodes, steadyMoments), and what is wanted
   is made of them all: each beam and ray by its mean power, one that stands elsewhere at another moment (a steered mirror's)
   drawn in each place at that moment's share; and a screen's figures from every moment's light on it, which adds as power
   from moment to moment, so a fringe that runs to and fro washes out as it does on a camera. Drives written on the light as
   sidebands (core/fastdrive.js) are in every one of those traces already, their means with them.
   The photodiodes' means are engines/elec.js steadyReading: the same cycle, by a finer table.
   ========================================================================== */

/* The moments of a distribution of levels: Gauss's nodes and weights for it, n of them, exact for a light that goes as a
   polynomial of up to 2n - 1 in the level. pts: [[level, weight], …]. (Lanczos's three-term recurrence on the points
   themselves, then the eigenvalues of its matrix by QL) */
export function gaussNodes(pts, n) {
  const W = pts.reduce((a, p) => a + p[1], 0), mid = pts.reduce((a, p) => a + p[0] * p[1], 0) / W, sc = Math.max(...pts.map(p => Math.abs(p[0] - mid)));
  if (!(sc > 0)) return [[mid, 1]];
  const x = pts.map(p => (p[0] - mid) / sc), w = pts.map(p => p[1] / W), a = [], b = [];
  let q0 = new Float64Array(x.length), q = Float64Array.from(w, Math.sqrt), be = 0;
  const Q = [q];
  for (let k = 0; k < n; k++) {
    const r = Float64Array.from(q, (v, i) => x[i] * v - be * q0[i]), al = r.reduce((s, v, i) => s + v * q[i], 0);
    a.push(al);
    for (let i = 0; i < r.length; i++) r[i] -= al * q[i];
    for (const p of Q) { const d = r.reduce((s, v, i) => s + v * p[i], 0); for (let i = 0; i < r.length; i++) r[i] -= d * p[i]; }
    be = Math.sqrt(r.reduce((s, v) => s + v * v, 0));
    if (be < 1e-9 || k === n - 1) break;
    b.push(be); q0 = q; q = r.map(v => v / be); Q.push(q);
  }
  const m = a.length, d = a.slice(), e = [...b.slice(0, m - 1), 0], z = d.map((_, i) => (i ? 0 : 1));
  for (let l = 0; l < m; l++) for (let it = 0; it < 60; it++) {
    let j = l;
    for (; j < m - 1; j++) if (Math.abs(e[j]) <= 1e-16 * (Math.abs(d[j]) + Math.abs(d[j + 1]) + 1e-300)) break;
    if (j === l) break;
    let g = (d[l + 1] - d[l]) / (2 * e[l]), r = Math.hypot(g, 1), s = 1, c = 1, p = 0;
    g = d[j] - d[l] + e[l] / (g + (g < 0 ? -r : r));
    for (let i = j - 1; i >= l; i--) {
      let f = s * e[i]; const h = c * e[i];
      r = Math.hypot(f, g); e[i + 1] = r;
      if (r === 0) { d[i + 1] -= p; e[j] = 0; break; }
      s = f / r; c = g / r; g = d[i + 1] - p; r = (d[i] - g) * s + 2 * c * h; p = s * r; d[i + 1] = g + p; g = c * r - h;
      f = z[i + 1]; z[i + 1] = s * z[i] + c * f; z[i] = c * z[i] - s * f;
    }
    d[l] -= p; e[l] = g; e[j] = 0;
  }
  return d.map((v, i) => [mid + sc * v, z[i] * z[i]]).filter(q2 => q2[1] > 1e-12);
}
/* the bench's moments: [{ wt, at: [each drive's level] }], the weights adding to 1. G: the drives in groups that keep time
   with one another (steadyDrives), each { n, wave(m, M): the levels at moment m of M, pts: its levels' distribution where
   one level sets them all }. Groups that share no time go through each other's every moment; with too many of them, one
   run of moments through them all (a lattice) */
const MOST = 128;
export function steadyMoments(G, n) {
  const own = G.map(g => (g.pts ? gaussNodes(g.pts, n).map(([v, wt]) => ({ wt, at: g.all(v) })) : Array.from({ length: 4 * n }, (_, m) => ({ wt: 1 / (4 * n), at: g.wave((m + 0.5) / (4 * n)) }))));
  if (own.reduce((a, L) => a * L.length, 1) <= MOST || own.length === 1) return own.reduce((A, L) => A.flatMap(p => L.map(q => ({ wt: p.wt * q.wt, at: [...p.at, ...q.at] }))), [{ wt: 1, at: [] }]);
  const N = MOST, step = G.map((_, k) => Math.sqrt([2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37][k % 12] + 4 * Math.floor(k / 12)) % 1);
  return Array.from({ length: N }, (_, m) => ({ wt: 1 / N, at: G.flatMap((g, k) => g.wave((0.5 + m * step[k]) % 1)) }));
}
const nodeR = v => (v === undefined ? '' : Math.abs(v) < 5e-7 ? 0 : +v.toFixed(6));
/* Every moment's beams and rays as one bench's: those that stand in one place at every moment once, at their mean power */
function gather() {
  const beams = [], rays = [], atB = new Map(), atR = new Map();
  return {
    beams, rays,
    add(T, wt) {
      const to = [], nth = new Map(), once = k => { const c = nth.get(k) || 0; nth.set(k, c + 1); return c ? k + '~' + c : k; };
      for (const b of T.beams || []) {
        const p = b.parent >= 0 ? to[b.parent] : -1;
        const k = once([p, b.src, b.nm, b.fo, b.colour, b.pol, b.par, b.fan ? 1 : 0, b.endEl, nodeR(b.x0), nodeR(b.y0), nodeR(b.z0), nodeR(b.dx), nodeR(b.dy), nodeR(b.uz), nodeR(b.len), nodeR(b.qr), nodeR(b.qi), b.bench].join());
        let i = atB.get(k);
        if (i === undefined) { i = beams.length; atB.set(k, i); beams.push(Object.assign({}, b, { parent: p, w: 0 })); }
        to.push(i);
        const B = beams[i];
        // (a laser whose own power moves: its beams' share of it, at the power the drawn beam is said to have)
        if (wt) B.w += wt * (b.w === undefined ? 1 : b.w) * (B.lmw > 0 && b.lmw !== undefined ? b.lmw / B.lmw : 1);
      }
      for (const r of T.rays || []) {
        const k = once([r.src, r.colour, r.bench, r.sc || 0, r.ev, r.pts.map(nodeR).join()].join('|'));
        let R = atR.get(k);
        if (!R) { R = Object.assign({}, r, { w: 0 }); atR.set(k, R); rays.push(R); }
        const m0 = lastTrace.srcMw && lastTrace.srcMw[r.src], m1 = T.srcMw && T.srcMw[r.src];
        if (wt) R.w += wt * r.w * (m0 > 0 && m1 !== undefined ? m1 / m0 : 1);
      }
    },
  };
}
/* The steady light as the page has it, kept for the last few benches. Worked out where it is asked for if that takes no more
   than STEADY.HERE ms, in the field worker if it takes longer, and there and then for a study, a script and the tests.
   off: a worker's side, which sends traces as they are */
export const STEADY = { off: false, kept: new Map(), asked: '', slow: -1, busy: false, until: 0, failed: false, share: null, most: null, HERE: 30 };
const STEADY_LATE = { late: true }, STEADY_KEEP = 24;
// what each part that light lands on makes of it: [[the name its figure is kept by, how it is read]] (a photodiode's: elec.js steadyReading)
const READ = {
  screen: el => [['S|' + binKey(el), () => screenStats(el)], ['B|' + binKey(el), () => binnedField(el)]],
  ccd: el => (lightMode() === 'field' ? [] : [['ccd|' + el.id, () => ccdRead(el)]]),
  spectrometer: el => [['spec|' + el.id, () => specLines(el)]],
  fibre: () => [],
};
const readIds = () => project.elements.filter(e => READ[e.type]).map(e => e.id);
const readSig = id => { const el = getEl(id); return el.type === 'screen' ? binKey(el) : JSON.stringify(el); };
export function steadyRun(ids) {
  const was = STEADY.busy;
  STEADY.busy = true;
  try { return steadyRun0(ids); } finally { STEADY.busy = was; }
}
/* { R: the steady light of the bench as it is, or null while it is being worked out }, or null where nothing moves the light */
export function steadyNow() {
  if (STEADY.off || STEADY.busy || !lastTrace) return null;
  const sig = steadySig();
  if (!sig) return null;
  const ids = readIds(), key = sig + '|' + ids.map(readSig);
  // (each beam's most, of the whole cycle: worked out in Steady state alone)
  const most = R => { if (R && R.most && R.most.size) STEADY.most = { sig, of: R.most }; };
  if (STEADY.kept.has(key)) { const R = STEADY.kept.get(key); most(R); return { R }; }
  // (the last few alone, however they were worked out: seen moving, every moment is a light of its own)
  const keep = (R, T) => { STEADY.kept.set(key, R); if (STEADY.kept.size > STEADY_KEEP) STEADY.kept.delete(STEADY.kept.keys().next().value); most(R); if (R) STEADY.share = { gen: loadGen, of: shares(R, T) }; return { R }; };
  const away = !STUDY.step && !TEST_MODE && !STEADY.failed && !!hooks.fieldWorker();
  if (!away) return keep(steadyRun(ids), lastTrace);
  // (the light on show is of a bench since changed: its own is on the way)
  if (lastTraceKey !== keyInLook()) return { R: null };
  if (STEADY.slow !== loadGen && !ids.some(id => getEl(id).type === 'ccd') && lastTraceMs * 12 <= STEADY.HERE) {
    STEADY.until = performance.now() + STEADY.HERE;
    try { return keep(steadyRun(ids), lastTrace); } catch (err) { if (err !== STEADY_LATE) throw err; STEADY.slow = loadGen; } finally { STEADY.until = 0; }
  }
  if (STEADY.asked !== key && !(STEADY.asked && (hooks.playing() || viewTime() !== null))) {
    STEADY.asked = key;
    const over = () => { if (STEADY.asked === key) STEADY.asked = ''; hooks.answered(); }, base = lastTrace;
    hooks.fwRequest('steady', 'steady', { ids }).then(o => {
      if (o) { keep(o.R, base); if (o.ms < STEADY.HERE / 2) STEADY.slow = -1; }
      over();
    }).catch(() => { STEADY.failed = true; over(); });
  }
  return { R: null };
}
/* the field worker's side: without the surfaces its beams met, which are its own bench's */
export function steadyJob({ ids }) {
  const t0 = performance.now(), R = steadyRun(ids);
  // (and every figure worked out now; a camera's colour picture is made of its counts on the page: engines/ccd.js)
  if (R) { for (const f of R.later.values()) f(); delete R.later; for (const v of R.figs.values()) if (v && v.rgb) v.rgb = null; }
  if (R) { delete R.field; R.beams = R.beams.map(b => { const { endSurf, ...o } = b; if (o.ev) { const { surf, ...ev } = o.ev; o.ev = ev; } return o; }); }
  return { R, ms: performance.now() - t0 };
}
/* what each run of beams (by the parts it has come by) and of rays has of the light at the drives' means, for a bench being
   changed to be drawn by until its own is worked out */
/* (a beam handed on in pieces, a quick drive's wave going down it, is one: engines/travel.js) */
const runName = (B, i, m) => { if (B[i].piece) return runName(B, B[i].parent, m); if (!m.has(i)) { const b = B[i]; m.set(i, (b.parent >= 0 ? runName(B, b.parent, m) : b.src + '|' + b.nm) + '>' + (b.ev ? b.ev.el + (b.ev.mode || '') : '')); } return m.get(i); };
function shares(R, T) {
  const at = new Map(), add = (k, w, j) => { const q = at.get(k) || [0, 0]; q[j] += w; at.set(k, q); };
  [[R, 0], [T, 1]].forEach(([L, j]) => { const m = new Map(); (L.beams || []).forEach((b, i) => add(runName(L.beams, i, m), b.w === undefined ? 1 : b.w, j)); for (const r of L.rays || []) add(r.src + '|' + r.ev, r.w, j); });
  return new Map([...at].filter(([, q]) => q[1] > 0).map(([k, q]) => [k, q[0] / q[1]]));
}
/* Each beam of a list by a name of its own, the same at every moment of the bench: the parts it has come by, and which of
   those that came so it is */
export function beamNames(B) {
  const m = new Map(), nth = new Map(), out = new Array(B.length);
  B.forEach((b, i) => {
    if (b.piece) { out[i] = out[b.parent]; return; }
    const k = runName(B, i, m) + '|' + (b.pol || 0) + (b.par || '') + '|' + (b.fan ? 1 : 0), n = nth.get(k) || 0;
    nth.set(k, n + 1); out[i] = n ? k + '~' + n : k;
  });
  return out;
}
/* a beam's power, and a ray's, mW, in the trace T it is of */
export const beamMw = (b, T) => (b.w === undefined ? 1 : b.w) * (b.lmw !== undefined ? b.lmw : (T.srcMw && T.srcMw[b.src]) || 1);
export const rayMw = (r, T) => r.w * ((T.srcMw && T.srcMw[r.src]) || 1);
export const rayName = r => r.src + '|' + r.ev;
/* the most each beam, and the strongest of each run of rays, comes to at any of the moments the steady light was made of:
   what each is drawn against once the bench is seen moving (engines/cycle-light.js). By the bench at rest */
function mostAt(M, T) {
  const put = (k, p, w) => { const q = M.get(k); if (!q || p > q[0]) M.set(k, [p, w]); }, B = T.beams || [], N = beamNames(B);
  B.forEach((b, i) => put(N[i], beamMw(b, T), b.w));
  for (const r of T.rays || []) put(rayName(r), rayMw(r, T), r.w);
}
export const cycleMost = (rest = ELEC_IN.restKey()) => { const M = STEADY.most; return M && M.sig.startsWith(rest + '|') ? M.of : null; };
let shareMemo = { T: null, of: null, L: null };
/* the bench's light as it is drawn: { beams, rays } */
/* (a quick drive's sidebands summed, at the moment on show while the bench is seen moving, else at their mean: engines/travel.js) */
let shownAt = { L: null, T: null, out: null };
export function shownLight() {
  const L = steadyLight(), T = viewTime();
  if (lightMode() === 'rays') return L;
  if (shownAt.L !== L || shownAt.T !== T) { const beams = travelling(L.beams, lightMode() === 'gauss' ? T : null); shownAt = { L, T, out: beams === L.beams ? L : Object.assign({}, L, { beams }) }; }
  return shownAt.out;
}
function steadyLight() {
  const S = lightMode() === 'field' ? null : steadyNow();
  if (!S || S.R === null && !(STEADY.share && STEADY.share.gen === loadGen)) return lastTrace;
  if (S.R) return S.R;
  const of = STEADY.share.of;
  if (shareMemo.T !== lastTrace || shareMemo.of !== of) {
    const m = new Map(), by = (o, k) => (of.has(k) && of.get(k) !== 1 ? Object.assign({}, o, { w: (o.w === undefined ? 1 : o.w) * of.get(k) }) : o);
    shareMemo = { T: lastTrace, of, L: { beams: (lastTrace.beams || []).map((b, i) => by(b, runName(lastTrace.beams, i, m))), rays: (lastTrace.rays || []).map(r => by(r, r.src + '|' + r.ev)) } };
  }
  return shareMemo.L;
}
/* a screen's figure by its name, from the steady light: undefined where nothing moves it (or it is still to come: steadyWaits) */
export function steadyFig(name) {
  const S = steadyNow(), R = S && S.R;
  if (!R) return undefined;
  if (!R.figs.has(name) && R.later && R.later.has(name)) { STEADY.busy = true; try { R.later.get(name)(); } finally { STEADY.busy = false; } }
  return R.figs.get(name);
}
/* what a fibre tip takes in, likewise */
export const tipReading = el => (lightMode() === 'gauss' && steadyFig('tip|' + el.id)) || fibreCoupling(el);
/* the light in the fibres, likewise */
export const netOnShow = () => { const S = steadyNow(); return S && S.R && S.R.net || lastTrace.net; };
/* what the glass on a tab takes in, mW, likewise: undefined where nothing moves the light, null while it is being worked out */
export const glassTakes = tab => { const S = steadyNow(); return !S ? undefined : S.R ? S.R.glass && S.R.glass[tab] || 0 : null; };
export const steadyWaits = () => { const S = steadyNow(); return !!S && S.R === null && STEADY.asked !== ''; };
/* The steady light: { beams, rays, glass (what each tab's glass takes in, mW), figs (what each part of ids reads, by the names of READ; later: those not worked out yet), net (the light in the fibres), n (the moments), short: the share of the light its moments still moved by when they were given up at MOST };
   null where nothing moves it. The moments are doubled until the light on every part has settled to STEADY_TOL */
const STEADY_TOL = 5e-4;
function steadyRun0(ids) {
  const D = steadyDrives();
  if (!D) return null;
  const S = (ids || []).map(getEl).filter(el => el && READ[el.type]), base = lastTrace, rays = lightMode() === 'rays';
  let had = null, off = 1, seen = 0, field = null;
  for (let n = 6; ; n *= 2) {
    const M = steadyMoments(D.groups, n), U = gather(), net = base.net ? { ...base.net, keys: [], out: new Map(), inn: new Map(), pd: new Map() } : null, on = new Map(), tips = new Map(), hits = {}, arr = new Map(S.map(el => [el.id, []])), glass = {}, most = new Map();
    U.add(base, 0); if (lightMode() === 'field') field = [];
    M.forEach(({ wt, at }, k) => steadyLevels(D, at, () => {
      if (STEADY.until && performance.now() > STEADY.until) throw STEADY_LATE;
      const T = lastTrace, tag = MOMENT + k, a = Math.sqrt(wt);
      for (const [b, t] of Object.entries(T.tally || {})) glass[b] = (glass[b] || 0) + wt * (t.absorbedMw || 0);
      setLastTrace(base); U.add(T, wt); setLastTrace(T); if (viewTime() === null) mostAt(most, T); if (field) field.push({ wt, beams: T.beams || [] });
      for (const b of T.beams || []) if (b.endEl && !b.fan) on.set(b.endEl, (on.get(b.endEl) || 0) + wt * b.w * (b.lmw === undefined ? 1 : b.lmw));
      if (rays) for (const r of T.rays || []) on.set(r.src + r.ev, (on.get(r.src + r.ev) || 0) + wt * r.w);
      if (net && T.net) {
        // (each moment's launches on their own, at its share of their power)
        for (const K of T.net.keys) net.keys.push(Object.assign({}, K, { gk: K.gk + tag, lp: K.lp * wt }));
        for (const m of ['out', 'inn', 'pd']) for (const [p, g] of T.net[m]) { let G = net[m].get(p); if (!G) net[m].set(p, G = new Map()); for (const [gk, ws] of g) G.set(gk + tag, ws); on.set(m + p, (on.get(m + p) || 0) + wt * netPower(g, T.net.keys)); }
      }
      for (const el of S) {
        if (el.type === 'fibre') { const c = fibreCoupling(el); if (c) { const q = tips.get(el.id) || tips.set(el.id, { c, wt: 0, mw: 0, inMw: 0, share: 0, eff: 0 }).get(el.id); q.wt += wt; for (const v of ['mw', 'inMw', 'share', 'eff']) q[v] += wt * (c[v] || 0); } continue; }
        if (!rays) for (const A of faceArrivals(el)) arr.get(el.id).push(Object.assign({}, A, { J: A.J.map(v => v * a), coh: A.coh + tag }, A.fieldAt ? { fieldAt: scaledField(A.fieldAt, a) } : {}));
        for (const t of (T.screens || {})[el.id] || []) if (!t.chief) (hits[el.id] = hits[el.id] || []).push(Object.assign({}, t, { w: t.w * wt, sr: t.sr * a, si: t.si * a, pr: t.pr * a, pi: t.pi * a, fam: t.fam + tag }));
      }
    }));
    if (had) { const top = Math.max(1e-300, ...on.values()); off = 0; for (const k of new Set([...on.keys(), ...had.keys()])) off = Math.max(off, Math.abs((on.get(k) || 0) - (had.get(k) || 0)) / top); }
    had = on;
    // (a beam that moves is drawn in enough places to run into one)
    const grew = seen && U.beams.length + U.rays.length > seen && n < 24; seen = U.beams.length + U.rays.length;
    if ((off > STEADY_TOL || grew) && M.length < MOST && 2 * n <= MOST) continue;
    const figs = new Map(), later = new Map();
    for (const [id, q] of tips) figs.set('tip|' + id, { ...q.c, mw: q.mw, inMw: q.inMw, share: q.share, eff: q.inMw > 0 ? q.mw / q.inMw : q.eff });
    for (const el of S) for (const [name, what] of READ[el.type](el)) later.set(name, () => {
      const was = el.type === 'screen' ? screenStats(el) : null, T = Object.assign({}, base, { figs: null, screens: Object.assign({}, base.screens, { [el.id]: [...((base.screens || {})[el.id] || []).filter(t => t.chief), ...(hits[el.id] || [])] }) });
      const back = arrivalsAre(el, rays ? null : arr.get(el.id));
      const kept = [statsCache, binCache].map(M => [M, [...M]]);
      statsCache.clear(); binCache.clear(); setLastTrace(T);
      try {
        const st = what();
        // (how many beams or rays land, and a cavity's round trip, are of one moment)
        if (st && name[0] === 'S') { st.count = was ? was.count : Math.ceil(st.count / M.length); if (was && 'roundTrip' in was) st.roundTrip = was.roundTrip; }
        figs.set(name, st);
      } finally { setLastTrace(base); back(); for (const [M, L] of kept) { M.clear(); for (const [k, v] of L) M.set(k, v); } }
    });
    return { beams: U.beams, rays: U.rays, net, glass, most, figs, later, n: M.length, short: off > STEADY_TOL ? off : 0, field };
  }
}
/* ---------- the field's mean ----------
   Every moment's light together, for the field engine: each its own launches (MOMENT), at its share of the time, so they add as
   powers on a screen and along the bench, and what each moment's ways do to one another stays within it. A source nothing
   moves is there once. B: what the trace alone has at the moment on show (engines/travel.js shownBeams), sig: what drives it.
   parts: each moment's place in the list, a run of the field engine each */
export function meanBeams(B, sig, turned) {
  const was = STEADY.busy;
  STEADY.busy = true;
  let R; try { R = steadyRun0([]); } finally { STEADY.busy = was; }
  if (!R || !R.field) return null;
  const same = new Map(), told = b => JSON.stringify([b.parent, b.x0, b.y0, b.z0, b.dx, b.dy, b.uz, b.len, b.qr, b.qi, b.J, b.w, b.lmw, b.coh, b.endEl]);
  for (const b of B) if (!same.has(b.src)) same.set(b.src, null);
  // (a source whose light is the same at every moment)
  const by = L => { const m = new Map(), at = new Map(); L.forEach((b, i) => { const Q = m.get(b.src) || m.set(b.src, []).get(b.src); at.set(i, Q.length); Q.push(told(Object.assign({}, b, { parent: b.parent >= 0 ? at.get(b.parent) : -1 }))); }); return m; };
  const L0 = R.field.map(f => by(f.beams));
  for (const src of same.keys()) same.set(src, L0.every(m => (m.get(src) || []).join() === (L0[0].get(src) || []).join()));
  const out = [], parts = [], at = [];      // (at: each beam's place in its own moment's list)
  R.field.forEach(({ wt, beams }, k) => {
    const from = out.length, to = new Array(beams.length).fill(-1);
    turned(beams).forEach((b, i) => {
      if (same.get(b.src) && k) return;
      const a = same.get(b.src) ? 1 : wt, r = Math.sqrt(a);
      to[i] = out.length;
      const q = Object.assign({}, b, { parent: b.parent >= 0 ? to[b.parent] : -1, w: b.w * a, coh: b.coh + (a === 1 ? '' : MOMENT + k) }, b.J ? { J: b.J.map(v => v * r) } : {});
      if (b.endSurf) Object.defineProperty(q, 'endSurf', { value: b.endSurf, enumerable: false });
      out.push(q); at.push(i);
    });
    parts.push([from, out.length]);
  });
  return Object.assign(out, { mean: sig, at, parts: parts.filter(([a, b]) => b > a) });
}
export const steadyBusy = () => STEADY.busy;
const scaledField = (f, a) => (...x) => { const F = f(...x); return F && F.map ? F.map(v => v * a) : F; };
