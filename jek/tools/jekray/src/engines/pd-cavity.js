import { facesOf } from '../core/det-pair.js';
import { pdArea } from '../core/pd-model.js';
import { TEST_MODE } from '../../../shared/core/runtime.js';
import { hooks } from '../core/hooks.js';
import { STUDY, studyAnswer } from '../core/study.js';
import { cdotc, deg } from '../core/maths.js';
import { C_MM } from '../core/modulators.js';
import { cohGamma, lagOf, splitRoot } from '../core/coherence.js';
import { project } from '../state/project.js';
import { beamOn, getEl, lightMode, mountsHeld } from '../state/elements.js';
import { frame, toLocal } from '../core/mask.js';
import { lastTrace, sourceLines, traceScene, sourceMw } from './trace.js';
import { arrival3, cellShare, deviceCache, faceCells, faceSets, qpdAdd, qpdOut } from './fibre-face.js';
import { popStats, qdht } from './field.js';
import { cavLoops, cavSolved, findCavities } from './cavity.js';
import { field2Between, field2I, popStats2 } from './field2d.js';
import { runLeftOut, popRun, popRunGen, segW } from './beam-tree.js';
import { diffFns, popDiffraction, popScreenPrep, popStrehlFill, popStrehlIdeal, popStrehlSet, popTrapOf, popTrapSet, pairOnFace, segFieldAt } from './diffraction.js';
import { cavLoadKey } from './scatter-cavity.js';
import { stepStore } from './sweep-store.js';

/* ---------- A photodiode behind a cavity ----------
   The tracer follows a cavity's light round only as many times as its interaction limit
   allows, which for a good cavity is far short of its steady state. A diode that light
   reaches by way of a cavity is read from the field engine instead, which solves every
   round trip at once (and each sideband's own, at its own detuning): the fields arriving
   are summed over the diode as a screen sums them, and beat against each other. */
const cavReach = new WeakMap();
export function viaCavity(el) {
  // (a cavity's solved field is the Field model's; in the Gaussian model its beams' passes are added as fields)
  return lightMode() === 'field' && throughCavity(el);
}
/* does light reach this part by way of a cavity on the bench, whatever the light model (its beams' paths)? */
export const throughCavity = el => facesOf(el).some(f => cavsTo().has(f.id));
/* ...and which: part -> the cavities' ids */
function cavsTo() {
  let m = cavReach.get(lastTrace);
  if (!m) {
    const B = lastTrace.beams || [], inLoop = new Map();
    for (const L of cavLoops(B)) for (let j = L.s; j < L.path.length; j++) inLoop.set(L.path[j], L.canon);
    m = new Map();
    if (inLoop.size) B.forEach((b, i) => { if (!b.endEl) return; for (let j = i; j >= 0; j = B[j].parent) if (inLoop.has(j)) { if (!m.has(b.endEl)) m.set(b.endEl, new Set()); m.get(b.endEl).add(inLoop.get(j)); } });
    cavReach.set(lastTrace, m);
  }
  return m;
}
/* how far (Hz) the laser stands from the strongest resonance of each cavity this part's light comes by, with the bench as it
   is traced now, and that cavity's linewidth: from their steady states where they are solved, nothing worked out for it */
export function cavitiesOff(el) {
  const ids = cavsTo().get(el.id);
  return !ids ? [] : findCavities().filter(c => ids.has(c.id) && c.seen.linewidth > 0).flatMap(c => {
    const S = cavSolved.get(c.id);
    if (!S || !S.res || S.trace !== lastTrace) return [];
    const f = -S.res.dLock / (2 * Math.PI);
    return [{ id: c.id, name: c.name, off: (f - Math.round(f)) * c.fsr, linewidth: c.seen.linewidth }];
  });
}
/* Where a field's light is packed closer than its widths say. Cut light brought to a focus is a bright core among faint rings
   that reach far, and the rings set the widths (they are moments); the core's own radius is that of a Gaussian of its power
   and brightest irradiance. So the windows a grid needs over it: four of the core's radii about its brightest point, then
   four times as wide, and again, to the whole. As [[x, y, half across, half up]], on the field's own axes; none where the
   widths are the core's */
function fieldCores(G, st, two) {
  const wx = st.wx || st.w, wy = st.wy || st.w, k = Math.sqrt(2 * st.power / (Math.PI * Math.max(st.peak, st.axis || 0)) / (wx * wy));
  if (!(k < 0.5)) return [];
  let x = 0, y = 0;
  if (two) { let m = 0; for (let i = 1; i < G.N * G.N; i++) if (field2I(G, i) > field2I(G, m)) m = i; x = (m % G.N - G.N / 2) * G.ax.d; y = (Math.floor(m / G.N) - G.N / 2) * G.ay.d; }
  const out = [];
  for (let s = 4 * k; s < 3; s *= 4) out.push([x, y, s * wx, s * wy]);
  return out;
}
/* An arrival's power on the active area (F: pdArea, a disc or a rectangle), of its own field of unit Jones vector, from the field's own samples: a clipped
   beam's rings can be as fine as the samples, and a grid that reads the field between them loses part of the light. A round
   field: how much of it lies within each radius (each sample its own ring's), taken along each direction from where the
   beam lands as far as the disc reaches. A field on a square grid: its cells, those the rim crosses by their share */
function fieldOnDisc(h2, F, cz) {
  const { a, b: hb, rect } = F;
  const vs = h2.vs || 0, hx = 1 / Math.sqrt(1 + vs * vs), ez = vs * hx, p = h2.p || 1, L = h2.ldy3 || cz;
  // (behind a slit, on samples between the field's own as far as the disc reaches)
  const s = a + Math.abs(h2.ly), G = h2.sg.eng === '2d' ? field2Between(h2.G, s * Math.abs(p), hb + Math.abs(h2.lz || 0) + Math.abs(vs) * s, 1024) : h2.G;
  // a step (x across, y up) of the beam's cross-section on the face (segFieldAt's, the other way round)
  const du = (x, y) => x / p, dv = (x, y) => (y + ez * L * x / p) / hx, u0 = h2.ly, v0 = h2.lz || 0;
  if (h2.sg.eng === '2d') {
    const N = G.N, dx = G.ax.d, dy = G.ay.d, hu = Math.abs(dx / p) / 2, hv = dy / hx / 2, rim = Math.hypot(hu, hv), in2 = (u, v) => rect ? Math.abs(u) <= a && Math.abs(v) <= hb : u * u + v * v <= a * a;
    let P = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i - N / 2) * dx, y = (j - N / 2) * dy, u = u0 + du(x, y), v = v0 + dv(x, y), r = rect ? Math.max(Math.abs(u) - a, Math.abs(v) - hb) + a : Math.hypot(u, v);
      if (r < a + rim) P += field2I(G, j * N + i) * (r < a - rim ? 1 : cellShare(in2, u, v, hu, hv));
    }
    return P * dx * dy;
  }
  const Q = qdht(G.re.length), V = Q.S / (2 * Math.PI * G.R), n = Q.N, r2 = new Float64Array(n), C = new Float64Array(n);
  let A = 0, S = 0;
  for (let i = 0; i < n; i++) { const w = Q.inv[i] / (Math.PI * V * V); A += w; S += w * (G.re[i] ** 2 + G.im[i] ** 2); r2[i] = A / Math.PI; C[i] = S; }
  const within = r => {
    const q = r * r;
    if (q >= r2[n - 1]) return S;
    let lo = -1, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (r2[m] <= q) lo = m; else hi = m; }
    const q0 = lo < 0 ? 0 : r2[lo], c0 = lo < 0 ? 0 : C[lo];
    return c0 + (C[hi] - c0) * (q - q0) / (r2[hi] - q0);
  };
  const M = 720;
  let P = 0;
  for (let m = 0; m < M; m++) {
    const th = 2 * Math.PI * (m + 0.5) / M, x = Math.cos(th), y = Math.sin(th), e = du(x, y), f = dv(x, y);
    if (rect) {
      // (between where this direction goes in through the rectangle's sides and where it comes out)
      let r0 = 0, r1 = Infinity;
      for (const [o, d, h] of [[u0, e, a], [v0, f, hb]]) {
        if (Math.abs(d) < 1e-12) { if (Math.abs(o) > h) r1 = -1; continue; }
        const s = (-h - o) / d, t = (h - o) / d;
        r0 = Math.max(r0, Math.min(s, t)); r1 = Math.min(r1, Math.max(s, t));
      }
      if (r1 > r0) P += within(r1) - within(r0);
      continue;
    }
    const k = e * e + f * f, b = u0 * e + v0 * f, D = b * b - k * (u0 * u0 + v0 * v0 - a * a);
    if (!(D > 0)) continue;
    const s = Math.sqrt(D), r1 = (-b + s) / k;
    if (r1 > 0) P += within(r1) - within(Math.max(0, (-b - s) / k));
  }
  return P / M;
}
export const DET_FIELDS = { n: 0 };        // (how many were read, for the tests)
export function detectorField(el, R) {
  DET_FIELDS.n++;
  const f = frame(el), a0 = el.angle * deg, sYx = -Math.sin(a0), sYy = Math.cos(a0), nX = Math.cos(a0), nY = Math.sin(a0);
  const arr = R.segs.filter(sg => sg.b.endEl === el.id && sg.b.dx * nX + sg.b.dy * nY < 0);
  const out = { mw: 0, tones: [], byNm: [], cut: runLeftOut(R) };
  if (!arr.length) return out;
  const hits = arr.map(sg => {
    const G = sg.leg.at(sg.b.len), st = sg.eng === '2d' ? popStats2(G) : popStats(G);
    const [, ly] = toLocal(f, sg.b.x0 + sg.b.dx * sg.b.len, sg.b.y0 + sg.b.dy * sg.b.len);
    return Object.assign({ sg, G, st, ly, p: sYx * -sg.b.dy + sYy * sg.b.dx }, arrival3(el, sg.b));
  });
  // a grid over the light, on the diode (round where each lands, above or below its centre too)
  const AR = pdArea(el), { a, b: hb, rect } = AR;
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  const wins = hits.map(h2 => {
    const wx = (h2.st.wx || h2.st.w) / (Math.abs(h2.p) || 1), wy = h2.st.wy || h2.st.w, c = h2.lz || 0;
    u0 = Math.min(u0, h2.ly - 3 * wx); u1 = Math.max(u1, h2.ly + 3 * wx); v0 = Math.min(v0, c - 3 * wy); v1 = Math.max(v1, c + 3 * wy);
    return [Math.max(h2.ly - 3 * wx, -a), Math.min(h2.ly + 3 * wx, a), Math.max(c - 3 * wy, -hb), Math.min(c + 3 * wy, hb)];
  });
  u0 = Math.max(u0, -a); u1 = Math.min(u1, a); v0 = Math.max(v0, -hb); v1 = Math.min(v1, hb);
  if (!(u1 > u0) || !(v1 > v0)) return out;
  // (arrivals that reach one another together, their grid as fine as the smallest of them needs where it lands)
  const N = 96, inSet = hits.map(() => null), E = hits.map(() => null);
  for (const set of faceSets(wins)) {
    const cores = set.flatMap(i => { const h2 = hits[i], p = h2.p || 1; return fieldCores(h2.G, h2.st, h2.sg.eng === '2d').map(([x, y, a1, b1]) => [h2.ly + x / p - a1 / Math.abs(p), h2.ly + x / p + a1 / Math.abs(p), (h2.lz || 0) + y - b1, (h2.lz || 0) + y + b1]); });
    const W = set.map(i => wins[i]).concat(cores), pts = [];
    const U = faceCells(u0, u1, N, W.map(w => w.slice(0, 2)), N), V = faceCells(v0, v1, N, W.map(w => w.slice(2)), N);
    for (const { x: u, d: du } of U) for (const { x: v, d: dv } of V) if (rect || u * u + v * v <= a * a) pts.push([u, v, du, dv]);
    const S = { dA: pts.map(p => p[2] * p[3]), q: el.qpd ? pts.map(([u, v, du, dv]) => { const q = [0, 0, 0, 0]; qpdAdd(q, u, v, 1, el.gap, du, dv); return q; }) : null };
    for (const i of set) { const fn = segFieldAt(hits[i], sYx, sYy); inSet[i] = S; E[i] = pts.map(([u, v]) => fn(u, v) || [0, 0, 0, 0]); }
  }
  const L = h2 => (h2.sg.b.gpl || 0) + (h2.sg.b.ng || h2.sg.b.n) * h2.sg.b.len + lagOf(h2.sg.src), root = h2 => splitRoot(h2.sg.src);
  const base = h2 => h2.sg.coh.replace(/@[^#]*/, ''), fo = h2 => h2.sg.b.fo || 0;
  // each pair's overlap over the diode, in the beam's own cross-section; wt: each point's weight in what is read (none: 1
  // over the disc; a QPD's quarter, or its X or Y output, from the share of the point's cell each quarter takes, as qpdAdd and
  // qpdOut give it, the gap none)
  // (each arrival's power on the disc is its own samples', fieldOnDisc; the grid gives how alike two of them are there)
  const own = hits.map(() => 1), ov = (i, j, wt) => {
    const S = inSet[i];
    if (!S || S !== inSet[j]) return [0, 0];
    let re = 0, im = 0;
    for (let k = 0; k < S.dA.length; k++) { const w = wt ? wt(S.q[k]) * S.dA[k] : S.dA[k]; if (!w) continue; const c = cdotc(E[i][k], E[j][k]); re += w * c[0]; im += w * c[1]; }
    const hxOf = h2 => h2.vs ? 1 / Math.sqrt(1 + h2.vs * h2.vs) : 1;      // a beam met sloped up the face lights more of it, less brightly
    const w = Math.sqrt(Math.abs(hits[i].p * hits[j].p) * hxOf(hits[i]) * hxOf(hits[j])) / Math.sqrt(hits[i].sg.repr * hits[j].sg.repr) * own[i] * own[j];
    return [re * w, im * w];
  };
  // (two parts of one beam that come to it on the same samples: from those. A cell its rim or a quarter's edge crosses by its share)
  const onDisc = rect ? (u, v) => Math.abs(u) <= a && Math.abs(v) <= hb : (u, v) => u * u + v * v <= a * a, q1 = [0, 0, 0, 0];
  const together = (i, j, wt) => pairOnFace(hits[i], hits[j], sYx * hits[i].sg.b.dx + sYy * hits[i].sg.b.dy, (u, v, hu, hv) => {
    const rim = Math.hypot(hu, hv), r = rect ? Math.max(Math.abs(u) - a, Math.abs(v) - hb) + a : Math.hypot(u, v), c = r >= a + rim ? 0 : r < a - rim ? 1 : cellShare(onDisc, u, v, hu, hv);
    if (!c || !wt) return c;
    q1.fill(0); qpdAdd(q1, u, v, 1, el.gap, 2 * hu, 2 * hv);
    return c * wt(q1);
  });
  hits.forEach((h2, i) => {
    const g = ov(i, i)[0], P = g > 0 ? fieldOnDisc(h2, AR, sYx * h2.sg.b.dx + sYy * h2.sg.b.dy) * segW(h2.sg) / h2.sg.repr : 0;
    if (P > 0) own[i] = Math.sqrt(P / g);
  });
  // (each colour's light and beat notes apart, byNm and the tones' nm: a photodiode's responsivity is not the same for each)
  const read = wt => {
    let mw = 0;
    const by = new Map(), tones = new Map(), add = (fq, re, im, incoh, nm) => { const k = (incoh ? 'x' : '') + Math.round(fq) + '|' + nm, t = tones.get(k) || { f: fq, re: 0, im: 0, incoh, nm }; t.re += re; t.im += im; tones.set(k, t); };
    for (let i = 0; i < hits.length; i++) for (let j = i; j < hits.length; j++) {
      const A = hits[i], B = hits[j], rA = root(A), rB = root(B);
      if (A.sg.coh === B.sg.coh) {                      // one launch at one frequency: its DC
        const same = i === j ? null : together(i, j, wt), c = same === null ? ov(i, j, wt) : [same, 0], g = cohGamma(rA), gam = i === j || !g ? 1 : g(L(A) - L(B));
        const p = (i === j ? 1 : 2) * gam * c[0] * (A.sg.b.lmw || 0);
        mw += p; by.set(A.sg.b.nm, (by.get(A.sg.b.nm) || 0) + p);
      } else if (base(A) === base(B) && fo(A) !== fo(B)) {
        // ov(i, j) is <E_i conj(E_j)>; the beat's phase is that of conj(E_X) E_Y, X the lower
        let c = ov(i, j, wt), X = A, Y = B;
        if (fo(A) > fo(B)) { X = B; Y = A; } else c = [c[0], -c[1]];
        const g = cohGamma(rA), w = 2 * (g ? g(L(X) - L(Y)) : 1) * (A.sg.b.lmw || 0);
        add(fo(Y) - fo(X), w * c[0], w * c[1], false, A.sg.b.nm);
      } else if (rA !== rB) {
        const df = Math.abs(C_MM / (B.sg.b.nm * 1e-6) + fo(B) - C_MM / (A.sg.b.nm * 1e-6) - fo(A));
        if (df < 1e12) { const c = ov(i, j, wt); add(df, 2 * Math.sqrt((A.sg.b.lmw || 0) * (B.sg.b.lmw || 0)) * Math.hypot(c[0], c[1]), 0, true, A.sg.b.nm); }
      }
    }
    return { mw, byNm: [...by], tones: [...tones.values()].map(t => ({ f: t.f, amp: Math.hypot(t.re, t.im), ph: Math.atan2(t.im, t.re), incoh: t.incoh, nm: t.nm })).filter(t => t.amp > 1e-12).sort((x, y) => x.f - y.f) };
  };
  Object.assign(out, read(null));
  // a QPD: its quarters' light, and the beat notes on its X and Y outputs, each output's own weights
  if (el.qpd) {
    const Q = [0, 1, 2, 3].map(n => read(q => q[n]));
    out.q4 = Q.map(r => r.mw); out.q4Nm = Q.map(r => r.byNm);
    out.qtones = { x: read(q => qpdOut(q, 'x')).tones, y: read(q => qpdOut(q, 'y')).tones };
  }
  out.nm = hits[0].sg.b.nm;
  return out;
}
/* Answers asked of the field worker for a part, a few kept by their keys. The electronics trace the bench at each level of
   a slow drive (a square wave's two, a sine's several: engines/elec.js), each sending its own light to a photodiode or a
   fibre tip. With one answer kept, the levels took turns to replace it, each answer asked for the other's again, and the
   worker never stopped (a modulator on a 1 Hz square wave, a reading or a tip's coupling asked for without end). Up to
   ANSWERS_KEPT are kept, and while a sweep plays one for each of its steps and more while they are small (a sweep of 24
   steps on 16 answers would ask for every one of them again each cycle). One is asked for at a time.
   Until the answer for the bench as it stands is in, the latest one is given marked old: it is another bench's, and what
   is read from it is pending, never kept as this one's own (deviceMemo). answersLate counts the times that happened,
   answersGen the answers come back, whatever they were. */
const ANSWERS_KEPT = 16, ANSWERS_BYTES = 96e6;
export let answersLate = 0, answersGen = 0;
// (worked out on the spot in the tests and in the worker; a test of the waiting itself asks the stand-in for one)
let answersHere = TEST_MODE;
export function setAnswersHere(on) { answersHere = on; }
function workerAnswer(cache, el, key, kind, now, took) {
  // (a study's step: its own answer, never the last one shown nor one kept for the page; the electronics and the network read it again)
  if (STUDY.step) {
    const r = studyAnswer(kind + '|' + el.id + '|' + key, () => { took(); return now(); },
      () => hooks.fwRequest(kind, kind + ':' + el.id, { id: el.id }).then(o => { took(); return o && o.key === key ? o.r : undefined; }));
    if (r === undefined) answersLate++;
    return r === undefined ? null : r;
  }
  let c = cache.get(el.id);
  if (c && c.got.has(key)) return c.got.get(key);
  if (answersHere || !hooks.fieldWorker()) { const r = now(); keepAnswer(cache, el.id, key, r); return r; }
  if (!c) cache.set(el.id, c = { got: new Map(), last: null, old: null, asked: null });
  // while the bench keeps changing, the answer being worked out is finished and shown (the last one meanwhile), then the
  // next is asked for
  if (!c.asked) {
    c.asked = key;
    hooks.fwRequest(kind, kind + ':' + el.id, { id: el.id }).then(o => {
      if (cache.get(el.id) !== c) return;
      c.asked = null; answersGen++;
      if (o && o.key === key) { keepAnswer(cache, el.id, key, o.r); took(); }
      deviceCache.delete(lastTrace); hooks.answered();
    }).catch(err => { hooks.fwGiveUp(err); cache.delete(el.id); answersGen++; hooks.answered(); });
  }
  answersLate++;
  if (c.last && !c.old) c.old = Object.assign(Array.isArray(c.last) ? c.last.slice() : Object.assign({}, c.last), { old: true });
  return c.last && c.old;
}
/* the numbers an answer holds, in bytes: a face's legs bring their fields' samples */
const answerBytes = r => Array.isArray(r) ? r.reduce((a, h2) => a + Object.values(h2.G || {}).reduce((b, v) => b + (ArrayBuffer.isView(v) ? v.byteLength : 0), 0), 0) : 0;
function keepAnswer(cache, id, key, r) {
  let c = cache.get(id);
  if (!c) cache.set(id, c = { got: new Map(), last: null, old: null, asked: null });
  c.got.delete(key); c.got.set(key, r); c.last = r; c.old = null;
  const steps = stepStore.run ? stepStore.run.keys.size : 0;
  let bytes = 0; for (const v of c.got.values()) bytes += answerBytes(v);
  while (c.got.size > Math.max(ANSWERS_KEPT, steps) && (bytes > ANSWERS_BYTES || c.got.size > 4096 || !steps)) { const [k, v] = c.got.entries().next().value; bytes -= answerBytes(v); c.got.delete(k); }
}
/* what a detector's field answer is kept under, here and in the worker that makes it */
// (its face, and a quadrant photodiode's gap)
export const detFieldKey = (J, el) => J.key + '|' + el.length + 'x' + (el.areaH || '') + (el.qpd ? 'q' + el.gap : '') + cavLoadKey();
/* its reading: at once in the tests and the worker, from the worker on the page (the tracer's
   meanwhile) */
const detFieldCache = new Map();
/* a detector's field as worked out here on the trace in hand, if it has been: with it the cavities on its way were solved for
   this very trace (cavitiesOff), which one kept from another trace of the same light would not say */
const detFieldOf = new WeakMap();
export const detFieldKept = (el, key) => { const q = detFieldOf.get(lastTrace)?.get(el.id); return q && q.key === key ? q.r : null; };
export let detFieldGen = 0;                   // readings come in from the worker: a new one counts up
export function detectorFieldResult(el) {
  const J = popScreenPrep(el);
  if (!J) return { mw: 0, tones: [] };
  const key = detFieldKey(J, el);
  return workerAnswer(detFieldCache, el, key, 'detector', () => {
    const r = detectorField(el, popRun(J.beams, J.srcs, { keep: J.keep }));
    if (!detFieldOf.has(lastTrace)) detFieldOf.set(lastTrace, new Map());
    detFieldOf.get(lastTrace).set(el.id, { key, r });
    return r;
  }, () => { detFieldGen++; });   // (the electronics read it again)
}

/* ---------- The diffracted field on a fibre tip, a receiving horn or a spectrometer's entrance ----------
   What arrives on the face, leg by leg: each leg's field where it ends (its samples and how they are laid out, as
   segFieldAt reads them), where it lands and how it meets the face, its launch, wavelength, power and path. Plain data,
   so the field worker can send it to the page; fibre-face.js makes arrivals of it that answer arrivalField as a Gaussian
   beam's do, so a tip's mode overlap, a horn's and a spectrometer's slit are the same sums in either model. */
const plainOf = o => Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v !== 'function'));
const LEG_B = ['dx', 'dy', 'par', 'J', 'nm', 'lmw', 'gpl', 'ng', 'n', 'len', 'fo', 'x0', 'y0', 'src'];
export function faceFieldLegs(el, R) {
  const f = frame(el), a0 = el.angle * deg, sYx = -Math.sin(a0), sYy = Math.cos(a0), nX = Math.cos(a0), nY = Math.sin(a0), cut = runLeftOut(R);
  return R.segs.filter(sg => sg.b.endEl === el.id && sg.b.dx * nX + sg.b.dy * nY < 0).map(sg => {
    const G = sg.leg.at(sg.b.len), st = sg.eng === '2d' ? popStats2(G) : popStats(G);
    const [, ly] = toLocal(f, sg.b.x0 + sg.b.dx * sg.b.len, sg.b.y0 + sg.b.dy * sg.b.len);
    const b = {}; for (const k of LEG_B) if (sg.b[k] !== undefined) b[k] = sg.b[k];
    return Object.assign({ G: plainOf(G), sg: { i: sg.i, eng: sg.eng, b, coh: sg.coh, src: sg.src.id, repr: sg.repr }, ly, p: sYx * -sg.b.dy + sYy * sg.b.dx,
      st: { power: st.power, w: st.w, wx: st.wx, wy: st.wy }, lag: lagOf(sg.src), ...(cut ? { cut } : {}) }, arrival3(el, sg.b));
  });
}
const faceKey = (el, J) => J.key + '|face' + JSON.stringify([el.x, el.y, el.angle, el.length]) + cavLoadKey();
/* its legs now: at once in the tests and the worker, from the worker on the page (null while they are worked out; meanwhile
   the legs of the bench as it was, marked old, as a detector's reading is) */
const faceFieldCache = new Map();
export let faceFieldGen = 0;
export function faceFieldResult(el) {
  const J = popScreenPrep(el);
  if (!J) return [];
  return workerAnswer(faceFieldCache, el, faceKey(el, J), 'face', () => faceFieldLegs(el, popRun(J.beams, J.srcs, { keep: J.keep })), () => { faceFieldGen++; });
}
/* the light at a fibre tip, a horn or a slit asked of the worker and not yet back: the page's trace has the light out of
   the fibre network as it was without it, while the worker traces with it worked out on the spot (the light a bench
   couples back into a fibre and sends out of another, through a circulator), so their traces differ until it comes;
   with faceFieldGen, what tells such a difference from a fault (fwMismatch) */
export const faceAsked = () => [...faceFieldCache.values()].some(c => c.asked);
/* the parts whose field is being worked out for a reading, each a run of its own: fibre tips, horns, slits, detectors (ids) */
export const fieldAsked = () => [faceFieldCache, detFieldCache].flatMap(C => [...C].filter(([, c]) => c.asked).map(([id]) => id));
/* What the field read at a part leaves out: its sources that reached the cap on their beam segments, [source id, share of its
   light] (runLeftOut), from the answer on show; null where all of it is there */
export function fieldLeftOut(el) {
  const last = c => (c && c.last && !c.last.old ? c.last : null), F = last(detFieldCache.get(el.id)), legs = last(faceFieldCache.get(el.id)), S = popScreenCache.get(el.id);
  return (F && F.cut) || (legs && legs[0] && legs[0].cut) || (S && S.D && S.D.cut) || null;
}
/* the worker's answer for a face, its key with it */
export function faceFieldJob(el) {
  const J = popScreenPrep(el);
  return J ? { key: faceKey(el, J), r: faceFieldLegs(el, popRun(J.beams, J.srcs, { keep: J.keep })) } : null;
}

/* The screen's answer, now: for the optimiser, the tests and the export */
export const popScreenCache = new Map();
export let liveScreens = 0;                   // screen fields worked out on the spot (for the tests)
export function diffraction(el) {
  const job = popScreenPrep(el);
  if (!job) return null;
  const c = popScreenCache.get(el.id);
  if (c && c.key === job.key) return c.D;
  const F = hooks.frames();          // (none without a page: the script worker, Node)
  if (F && F.screens.has(job.key)) return F.screens.get(job.key);
  // (a study's step: asked of the field worker where the study can wait, and without the Strehl ratio, whose ideal is a
  // field run as long as the real one: strehlOf asks for that where it is what is measured)
  if (STUDY.step) {
    const D = studyAnswer('screen|' + el.id + '|' + job.key, () => { liveScreens++; return popDiffraction(el, popRun(job.beams, job.srcs, { keep: job.keep }), { noStrehl: true }); },
      () => hooks.fwRequest('screen', 'screen:' + el.id, { id: el.id, noStrehl: true }).then(o => (o && o.key === job.key && o.D ? diffFns(o.D) : undefined)));
    return D || null;
  }
  liveScreens++;
  const D = popDiffraction(el, popRun(job.beams, job.srcs, { keep: job.keep }));
  popScreenCache.set(el.id, { key: job.key, D });
  return D;
}
/* A screen's Strehl ratio. A sweep's steps are rendered ahead without it (its ideal is the whole field run over again:
   popDiffraction's noStrehl), their figures marked strehlLeft. Whatever needs the ratio there and then (the optimiser's
   goal, a module's reading, the data export) asks here, and it is worked out on the spot and kept in the figures. */
export function strehlOf(el) {
  const D = diffraction(el);
  if (STUDY.step) {
    // (the ideal asked for beside the figures: the second field worker's)
    const job = (!D || D.strehlLeft) && popScreenPrep(el);
    const I = job && studyAnswer('strehl|' + el.id + '|' + job.key, () => popStrehlIdeal(el, popRun(job.beams, job.srcs, { keep: job.keep })),
      () => hooks.fwRequest('strehl', 'strehl:' + el.id, { id: el.id }).then(o => (o && o.key === job.key ? o.I : undefined)));
    if (D && D.strehlLeft && I !== undefined) popStrehlSet(D, I);
    return D && !D.strehlLeft ? D.strehl : null;
  }
  if (!D) return null;
  if (D.strehlLeft) { const job = popScreenPrep(el); popStrehlFill(el, popRun(job.beams, job.srcs, { keep: job.keep }), D); }
  return D.strehl;
}
/* A screen's trap, the same way: a sweep's steps leave it out unless the screen's Trap tab is open (trapLeft). */
export function trapOf(el) {
  const D = diffraction(el);
  if (!D) return null;
  if (D.trapLeft) { const job = popScreenPrep(el); popTrapSet(D, popTrapOf(el, popRun(job.beams, job.srcs, { keep: job.keep }))); }
  return D.trap || null;
}
function screenTrapLater(el, key, D) {
  if (!D || !D.trapLeft || D.trapAsked || hooks.playing() || hooks.sweepJob()) return;
  if (TEST_MODE || !hooks.fieldWorker()) { trapOf(el); return; }
  Object.defineProperty(D, 'trapAsked', { value: true, configurable: true });
  hooks.fwRequest('screentrap', 'screentrap:' + el.id, { id: el.id }).then(o => {
    if (o && o.key === key) popTrapSet(D, o.T); else delete D.trapAsked;
    hooks.answered();
  }).catch(err => { hooks.fwGiveUp(err); delete D.trapAsked; hooks.answered(); });
}
/* The same for a panel on show, once nothing is playing: asked of the field worker, the figures filled in when it
   answers (the panel says so meanwhile). Asked once for each set of figures. */
function strehlLater(el, key, D) {
  if (!D || !D.strehlLeft || D.strehlAsked || hooks.playing() || hooks.sweepJob()) return;
  if (TEST_MODE || !hooks.fieldWorker()) { strehlOf(el); return; }
  Object.defineProperty(D, 'strehlAsked', { value: true, configurable: true });       // (not one of its figures: not kept, not compared)
  // (asked for already, beside the figures: see strehlAhead)
  const A = strehlAsk.get(el.id), ask = A && A.key === key ? A.p : hooks.fwRequest('strehl', 'strehl:' + el.id, { id: el.id });
  ask.then(o => {
    if (strehlAsk.get(el.id) === A) strehlAsk.delete(el.id);
    if (o && o.key === key) popStrehlSet(D, o.I); else delete D.strehlAsked;
    hooks.answered();
  }).catch(err => { hooks.fwGiveUp(err); if (strehlAsk.get(el.id) === A) strehlAsk.delete(el.id); delete D.strehlAsked; });
}
/* A still bench's screen: its figures are asked of the field worker without the Strehl ratio, and the ratio's ideal
   (a field run of its own, as long as the real one) of the second field worker at the same moment, so the two go on
   side by side; the figures show as soon as they are in and the ratio is filled in when its ideal is (strehlLater takes
   the answer asked for here). */
const strehlAsk = new Map();                    // screen id -> { key, p: the ideal, asked for }
function strehlAhead(el, key) {
  const A = { key, p: hooks.fwRequest('strehl', 'strehl:' + el.id, { id: el.id }) };
  A.p.catch(() => {});
  strehlAsk.set(el.id, A);
}
/* The same for the panels, computed a slice at a time; the last answer stands meanwhile.
   Each open screen has its own job, taken in turn, so pinned screens do not starve each other. */
export const popScreenState = { jobs: new Map(), timer: null };
/* (figs: the main figures alone are read (a panel's line, its Readout's first rows): no Strehl ratio or trap is asked for,
   and nothing new while the bench is moved by hand or a sweep plays without this part's steps rendered: held) */
export function diffractionLater(el, figs) {
  const job = popScreenPrep(el);
  if (!job) return { D: null, busy: false };
  // (a sweep plays while its field still renders: no screen shows any of it until every step's is there)
  if (hooks.fieldHeld()) return { D: null, busy: true };
  const c = popScreenCache.get(el.id);
  const F = hooks.frames(), fr = F && F.screens.get(job.key);
  // (figures kept without their trap give way to the same step's rendered since with it)
  if (c && c.key === job.key && !(c.D && c.D.trapLeft && fr && !fr.trapLeft)) { if (figs) return { D: c.D, busy: false }; strehlLater(el, job.key, c.D); screenTrapLater(el, job.key, c.D); return { D: c.D, busy: false }; }
  if (fr) { popScreenCache.set(el.id, { key: job.key, D: fr }); if (figs) return { D: fr, busy: false }; strehlLater(el, job.key, fr); screenTrapLater(el, job.key, fr); return { D: fr, busy: false }; }
  if (TEST_MODE) return { D: diffraction(el), busy: false };
  if (hooks.sweepJob()) return { D: c ? c.D : null, busy: true };     // the sweep's renderer is on it
  if (figs && (hooks.playing() || hooks.byHand())) return { D: null, busy: true, held: true };
  const S = popScreenState, J0 = S.jobs.get(el.id);
  if (hooks.fieldWorker()) {
    // One field at a time per screen: while the bench keeps changing (a sweep playing, a
    // value being typed), the one being worked out is finished and shown, and the next is
    // asked for the bench as it is then. Starting afresh at every change would never finish.
    if (!J0) {
      const J = { key: job.key, el, worker: true, face0: faceAsked() ? -1 : faceFieldGen };
      S.jobs.set(el.id, J);
      if (!figs) strehlAhead(el, job.key);
      hooks.fwRequest('screen', 'screen:' + el.id, { id: el.id, noStrehl: true }).then(o => {
        if (S.jobs.get(el.id) !== J) return;
        S.jobs.delete(el.id);
        if (o) hooks.fwMismatch(o.key === J.key || J.face0 !== faceFieldGen);
        if (o && o.key === J.key) popScreenCache.set(el.id, { key: J.key, D: diffFns(o.D) });
        hooks.answered();
      }).catch(err => { hooks.fwGiveUp(err); if (S.jobs.get(el.id) === J) S.jobs.delete(el.id); hooks.answered(); });
    }
    return { D: c ? c.D : null, busy: true };
  }
  if (!J0 || J0.key !== job.key) {
    S.jobs.set(el.id, { key: job.key, el, gen: popRunGen(job.beams, job.srcs, { keep: job.keep }) });
    hooks.showActivityNow();                 // a slice can run long: up before the first one
  }
  if (!S.timer) S.timer = setTimeout(function step() {
    const first = S.jobs.entries().next();
    if (first.done) { S.timer = null; return; }
    const [id, J] = first.value;
    const until = performance.now() + 30;
    let r;
    do r = J.gen.next(); while (!r.done && performance.now() < until);
    if (r.done) {
      // the last step (the figures, a vector focus) runs in one go and can take seconds, so
      // put the activity bar up now and give it a frame to show before the page is busy
      J.finishing = true;
      hooks.showActivityNow();
      S.timer = setTimeout(() => {
        popScreenCache.set(id, { key: J.key, D: popDiffraction(J.el, r.value) });
        if (S.jobs.get(id) === J) S.jobs.delete(id);
        hooks.syncPanel();
        S.timer = setTimeout(step, 0);
      }, 40);
      return;
    }
    S.timer = setTimeout(step, 0);
  }, 40);
  return { D: c ? c.D : null, busy: true };
}

/* Everything a screen can tell us about the rays that reached it.
   Shared by the readout panel and the optimiser's merit function. */
export const statsCache = new Map();
/* Aberrations at a screen, from a sweep across the field. The chosen fan source is traced
   again at each field: a collimated one turned by a field angle, a diverging one (a point
   object) moved across by an object height and aimed back at the same point. That point, the
   pivot, is where its axis first meets an element that bends or cuts the light; and where an
   aperture stop lies further along (behind a lens), each field's chief ray is aimed through
   the stop's centre, so the pupil stays filled whichever way the light meets it.
   At each field the rays of one wavelength down the main path give, on this screen: the chief
   ray (the middle of the fan) and so the distortion; the spot about it; the best focus along
   the screen's normal (the tangential field curve); and the wavefront, the optical path of
   each ray carried back to a sphere about where the chief ray lands, through the last element
   (the exit pupil, near enough). That is fitted with Zernike's polynomials along the meridian,
   and across the fields with Seidel's terms. The bench is 2D, so this is the tangential
   (meridional) section only: astigmatism shows as a focus that moves with the field. */
export const aberCache = { key: '', out: null };
export function aberSource(el) {
  const hits = ((lastTrace.screens && lastTrace.screens[el.id]) || []).filter(t => !t.chief);
  const ids = [...new Set(hits.map(t => t.sid))].map(getEl).filter(e => e && e.type === 'source' && !e.virtual);
  const pick = ids.find(e => e.id === el.abSrc);
  return { list: ids, src: pick || ids[0] || null };
}
export function aberrations(el) {
  const { src } = aberSource(el);
  if (!src) return null;
  const key = JSON.stringify(project.elements) + '|' + src.id;
  if (aberCache.key === key) return aberCache.out;
  const out = mountsHeld(() => aberSweep(el, src));
  aberCache.key = key; aberCache.out = out;
  return out;
}
function aberSweep(el, src) {
  const point = Math.abs(src.divergence) > 1e-9, max = point ? el.abH : el.abAng, nF = el.abN;
  // the pivot: where the source's axis first meets an element that bends or cuts the light
  const BEND = new Set(['lens', 'asphere', 'axicon', 'cylinder', 'mirror', 'stop', 'mask', 'prism', 'grating', 'cube']);
  let b = lastTrace.beams.findIndex(q => q.src === src.id && q.parent === -1), hit = null;
  for (let guard = 0; b >= 0 && guard < 64; guard++) {
    const q = lastTrace.beams[b], e = q.endEl && getEl(q.endEl);
    if (e && BEND.has(e.type)) { hit = q; break; }
    b = lastTrace.beams.findIndex(c => c.parent === b);
  }
  const a0 = src.angle * deg, u0 = [Math.cos(a0), Math.sin(a0)], v0 = [-u0[1], u0[0]];
  const pivot = hit ? [hit.x0 + hit.dx * hit.len, hit.y0 + hit.dy * hit.len] : [src.x + 100 * u0[0], src.y + 100 * u0[1]];
  const nm0 = sourceLines(src)[0];
  // the sweep's own rays: a line of them across the beam in the bench plane, numbered from one edge to the other, whatever
  // pattern, roll or angular size the source draws its own with (the fan's middle is its middle number)
  const FAN = { traceRays: true, pattern: 'line', roll: 0, angularSize: 0 };
  const save = {}; for (const k of ['x', 'y', 'angle', 'rays', ...Object.keys(FAN)]) save[k] = src[k];
  const nR = Math.max(11, el.abRays | 1);
  const fieldAt = f => {
    if (point) {
      // an object height: moved across, the fan's middle aimed back through the pivot
      const x = save.x + v0[0] * f, y = save.y + v0[1] * f;
      return { x, y, angle: Math.atan2(pivot[1] - y, pivot[0] - x) / deg };
    }
    // a field angle: turned about the pivot
    const c = Math.cos(f * deg), sn = Math.sin(f * deg), rx = save.x - pivot[0], ry = save.y - pivot[1];
    return { x: pivot[0] + c * rx - sn * ry, y: pivot[1] + sn * rx + c * ry, angle: save.angle + f };
  };
  // Ray aiming: with an aperture stop anywhere along the way (behind a lens, say), each field's
  // chief ray is steered through the stop's centre: moved across for a collimated source, turned
  // for a point object, by the secant method on where it crosses the stop
  let stopEl = null;
  for (let i = lastTrace.beams.findIndex(q => q.src === src.id && q.parent === -1), guard = 0; i >= 0 && guard < 64; guard++) {
    const q = lastTrace.beams[i], e = q.endEl && getEl(q.endEl);
    if (e && e.type === 'stop') { stopEl = e; break; }
    i = lastTrace.beams.findIndex(c => c.parent === i && !(c.ev && c.ev.bypass));
  }
  const missAt = P => {
    Object.assign(src, P, FAN, { rays: 3 });
    traceScene();
    const q = lastTrace.beams.find(b2 => b2.src === src.id && b2.endEl === stopEl.id && !(b2.ev && b2.ev.bypass));
    if (!q) return NaN;
    return toLocal(frame(stopEl), q.x0 + q.dx * q.len, q.y0 + q.dy * q.len)[1] - (stopEl.offset || 0);
  };
  const aimed = new Map();
  const aim = f => {
    if (aimed.has(f)) return aimed.get(f);
    const P0 = fieldAt(f);
    let out = P0;
    if (stopEl) {
      const a = P0.angle * deg, vx = -Math.sin(a), vy = Math.cos(a);
      const at = d => point ? Object.assign({}, P0, { angle: P0.angle + d }) : Object.assign({}, P0, { x: P0.x + vx * d, y: P0.y + vy * d });
      let d0 = 0, e0 = missAt(at(0)), d1 = point ? 0.01 : 0.1, e1 = missAt(at(d1));
      for (let it = 0; it < 8 && isFinite(e0) && isFinite(e1) && Math.abs(e1) > 1e-7 && e1 !== e0; it++) {
        const d2 = d1 - e1 * (d1 - d0) / (e1 - e0);
        d0 = d1; e0 = e1; d1 = d2; e1 = missAt(at(d1));
      }
      if (isFinite(e1) && Math.abs(e1) < 1e-4) out = at(d1);
    }
    aimed.set(f, out);
    return out;
  };
  const grab = f => {
    Object.assign(src, aim(f), FAN, { rays: nR });
    traceScene();
    const hits = (lastTrace.screens[el.id] || []).filter(t => !t.chief && t.sid === src.id && t.nm === nm0);
    // the main path: the one most rays take
    const byPath = new Map();
    for (const t of hits) { if (!byPath.has(t.path)) byPath.set(t.path, []); byPath.get(t.path).push(t); }
    let best = [];
    for (const L of byPath.values()) if (L.length > best.length) best = L;
    // one ray of each (an unpolarised fan traces each ray once per polarisation)
    const seen = new Set();
    return best.filter(t => !seen.has(t.k) && seen.add(t.k)).sort((a, b) => a.k - b.k);
  };
  const fields = [];
  let par = null;
  try {
    // the paraxial image height: a field a thousandth of the largest
    const eps = (max || 1) * 1e-3, g0 = grab(0), g1 = grab(eps);
    const chiefY = g => {
      const m = (nR - 1) / 2, lo = g.filter(t => t.k <= m).pop(), hi = g.find(t => t.k >= m);
      if (!lo || !hi) return NaN;
      return lo.k === hi.k ? lo.y : lo.y + (hi.y - lo.y) * (m - lo.k) / (hi.k - lo.k);
    };
    const y0 = chiefY(g0), m1 = (chiefY(g1) - y0) / (point ? eps : Math.tan(eps * deg));
    par = { y0, m: m1 };
    for (let j = 0; j < nF; j++) {
      const H = nF === 1 ? 0 : -1 + 2 * j / (nF - 1), f = H * max;
      const g = grab(f);
      fields.push(aberField(g, H, f, nR, chiefY(g), par, point));
    }
  } finally {
    for (const k in save) if (save[k] === undefined) delete src[k]; else src[k] = save[k];
    traceScene();
  }
  return aberFit({ src: src.id, srcName: src.name, point, max, nm: nm0, fields, par, rays: nR });
}
/* One field's numbers from its rays on the screen, sorted along the fan */
function aberField(g, H, f, nR, yc, par, point) {
  const out = { H, f, n: g.length, yc, ok: g.length >= 5 && isFinite(yc) };
  if (!out.ok) return out;
  const lam = g[0].nm * 1e-6, n = g[0].n;
  // distortion: the chief ray's height against the paraxial one
  const ideal = par.y0 + par.m * (point ? f : Math.tan(f * deg));
  out.ideal = ideal; out.distMm = yc - ideal;
  out.distPct = Math.abs(ideal - par.y0) > 1e-12 ? 100 * (yc - ideal) / (ideal - par.y0) : 0;
  // the spot, about the chief ray and about its centroid
  const ys = g.map(t => t.y), mean = ys.reduce((a, b) => a + b, 0) / ys.length;
  out.spot = ys.map(y => y - yc);
  out.centroid = mean - yc;
  out.rms = Math.sqrt(ys.reduce((a, y) => a + (y - mean) ** 2, 0) / ys.length);
  out.width = Math.max(...ys) - Math.min(...ys);
  // best focus along the normal: the screen moved by dz towards the light (T the ray's slope)
  const T = g.map(t => t.dly / Math.sqrt(Math.max(1e-12, 1 - t.dly * t.dly)));
  const mT = T.reduce((a, b) => a + b, 0) / T.length;
  let cov = 0, vT = 0;
  for (let i = 0; i < g.length; i++) { cov += (ys[i] - mean) * (T[i] - mT); vT += (T[i] - mT) ** 2; }
  out.dz = vT > 1e-18 ? cov / vT : NaN;
  out.rmsBest = NaN;
  if (isFinite(out.dz)) { const yb = ys.map((y, i) => y - out.dz * T[i]), mb = yb.reduce((a, b) => a + b, 0) / yb.length; out.rmsBest = Math.sqrt(yb.reduce((a, y) => a + (y - mb) ** 2, 0) / yb.length); }
  // the wavefront: each ray carried back from the screen to a sphere of radius R about the
  // chief ray's landing point, R the distance back to the last element the light met
  const backs = g.map(t => t.back).filter(v => v > 0).sort((a, b) => a - b), R = backs.length ? backs[backs.length >> 1] : 100;
  const pts = [];
  let uc = null;
  for (const t of g) {
    const dl = t.dly, dx = -Math.sqrt(Math.max(0, 1 - dl * dl)), a = t.y - yc;       // the ray heads along (dx, dl), dx < 0
    const s = a * dl + Math.sqrt(Math.max(0, a * a * dl * dl - a * a + R * R));
    const P = [-s * dx, a - s * dl];                                                  // on the sphere, from the landing point
    pts.push({ P, L: t.opl - t.n * s, k: t.k });
  }
  // the pupil coordinate: across the chief ray's direction, where the middle of the fan is
  const mid = pts.reduce((b, q) => Math.abs(q.k - (nR - 1) / 2) < Math.abs(b.k - (nR - 1) / 2) ? q : b);
  const cl = Math.hypot(mid.P[0], mid.P[1]); uc = [mid.P[0] / cl, mid.P[1] / cl];
  const acr = pts.map(q => q.P[1] * uc[0] - q.P[0] * uc[1]);
  const rp = Math.max(...acr.map(Math.abs));
  const Lc = mid.L;
  // W is how far each part of the wave is ahead of the sphere, in waves (a lens or mirror too
  // strong at its edge, under-corrected, has W040 above zero); a ray lands -(R/n rp) dW/drho out
  // rho runs the way the image moves as the field grows (as the field H does), so coma and
  // distortion have their usual signs whichever way the screen faces
  const sgn = par.m < 0 ? -1 : 1;
  out.rho = acr.map(v => sgn * v / rp); out.W = pts.map(q => (Lc - q.L) / lam);
  out.R = R; out.rp = rp; out.nImg = n;
  out.na = n * rp / Math.hypot(rp, R);
  // Zernike's polynomials along the meridian (fringe numbering, the y ones): piston, tilt,
  // defocus, coma, spherical, then their fifth-order partners
  const Z = [[1, 'Z1', 'piston', r => 1], [3, 'Z3', 'tilt', r => r], [4, 'Z4', 'defocus', r => 2 * r * r - 1], [8, 'Z8', 'coma', r => 3 * r ** 3 - 2 * r],
    [9, 'Z9', 'spherical', r => 6 * r ** 4 - 6 * r * r + 1], [15, 'Z15', 'fifth-order coma', r => 10 * r ** 5 - 12 * r ** 3 + 3 * r], [16, 'Z16', 'fifth-order spherical', r => 20 * r ** 6 - 30 * r ** 4 + 12 * r * r - 1]];
  const c = lsq(out.rho.map(r => Z.map(z => z[3](r))), out.W);
  out.zern = Z.map((z, i) => ({ j: z[0], name: z[1], what: z[2], c: c ? c[i] : NaN }));
  // the power series too, for Seidel's terms: W = a0 + a1 r + a2 r^2 + a3 r^3 + a4 r^4
  out.poly = lsq(out.rho.map(r => [1, r, r * r, r ** 3, r ** 4]), out.W);
  // rms wavefront error: about piston and tilt, and with the defocus taken out as well
  const rmsAbout = cols => { const q = lsq(out.rho.map(r => cols.map(fn => fn(r))), out.W); if (!q) return NaN;
    let s2 = 0; out.rho.forEach((r, i) => { const v = out.W[i] - cols.reduce((a, fn, k) => a + q[k] * fn(r), 0); s2 += v * v; }); return Math.sqrt(s2 / out.rho.length); };
  out.rmsW = rmsAbout([r => 1, r => r]);
  out.rmsWbest = rmsAbout([r => 1, r => r, r => r * r]);
  out.strehl = Math.exp(-((2 * Math.PI * out.rmsWbest) ** 2));
  return out;
}
/* Least squares: the coefficients that best fit y from rows of basis values, or null */
function lsq(rows, y) {
  const m = rows[0] ? rows[0].length : 0;
  if (!m || rows.length < m) return null;
  const A = Array.from({ length: m }, () => new Float64Array(m + 1));
  rows.forEach((r, i) => { for (let a = 0; a < m; a++) { for (let b = 0; b < m; b++) A[a][b] += r[a] * r[b]; A[a][m] += r[a] * y[i]; } });
  for (let c = 0; c < m; c++) {
    let p = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-300) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < m; r++) if (r !== c) { const k = A[r][c] / A[c][c]; for (let q = c; q <= m; q++) A[r][q] -= k * A[c][q]; }
  }
  return Array.from({ length: m }, (_, c) => A[c][m] / A[c][c]);
}
/* Seidel's terms from the fields' power series: W040 the spherical (the same at every field),
   W131 the coma (growing as H), W020 the focus on axis and W22T the tangential field
   curvature and astigmatism together (as H^2), W311 the distortion (as H^3, from the chief ray) */
function aberFit(A) {
  const ok = A.fields.filter(f => f.ok && f.poly);
  A.seidel = null;
  if (ok.length < 3) return A;
  const fitH = (vals, pows) => lsq(ok.map(f => pows.map(p => f.H ** p)), ok.map(vals));
  const s040 = fitH(f => f.poly[4], [0, 2]), s131 = fitH(f => f.poly[3], [1, 3]), s2 = fitH(f => f.poly[2], [0, 2, 4]);
  const d = fitH(f => f.distMm, [1, 3, 5]);
  const f0 = ok.reduce((b, f) => Math.abs(f.H) < Math.abs(b.H) ? f : b);
  // distortion as a wavefront term: the chief ray off by -(R/(n rp)) dW/drho, W311 H^3 rho
  const W311 = d ? -Math.sign(A.par.m || 1) * d[1] * f0.nImg * f0.rp / f0.R / (A.nm * 1e-6) : NaN;
  A.seidel = { W040: s040 ? s040[0] : NaN, W131: s131 ? s131[0] : NaN, W020: s2 ? s2[0] : NaN, W22T: s2 ? s2[1] : NaN, W311,
    distPct: ok.reduce((b, f) => Math.abs(f.H) > Math.abs(b.H) ? f : b).distPct };
  A.dz0 = f0.dz;
  for (const f of A.fields) f.curv = f.ok ? f.dz - f0.dz : NaN;
  return A;
}
/* Ray power w as a percentage of what the given sources send out (all of them when none are
   given), a split source counted by its share of its laser */
export function pctOfSources(w, ids) {
  const by = lastTrace.emittedBy || {}, list = ids ? [...ids] : Object.keys(by);
  const E = list.reduce((a, id) => a + (by[id] || 0), 0);
  return E > 0 ? 100 * w / E : 100 * w / Math.max(1, lastTrace.emitted);
}
/* what a stop stops, as a percentage of what the sources whose light reaches it send out, in mW: from the rays, or, in
   Gaussian beams and the field, from the beams, each by the share of it that lands off the opening. Null where no light
   reaches it. */
export function blockedPct(el) {
  const ids = (lastTrace.blockedSrc || {})[el.id];
  if (!ids) return null;
  let sent = 0;
  for (const id of ids) {
    const rays = ((lastTrace.emittedBy || {})[id] || 0) * ((lastTrace.raySc || {})[id] || 0), src = getEl(id);
    sent += rays || (src ? Math.max(0, sourceMw(src) || 0) : (lastTrace.srcMw || {})[id] || 0);
  }
  return sent > 0 ? 100 * ((lastTrace.blockedMw || {})[el.id] || 0) / sent : null;
}
/* how many rays the share a stop stops is counted from: 0 where it is worked out from beams alone */
export const blockedRays = el => [...((lastTrace.blockedSrc || {})[el.id] || [])].reduce((n, id) => n + ((lastTrace.emittedBy || {})[id] > 0 ? (lastTrace.rayN || {})[id] || 0 : 0), 0);
/* how many rays a screen's or a detector's reading is counted from: those sent by the sources whose rays land on it, where
   some of them miss it (all of them there: their whole power, no count), and 0 where it is read from beams or the field */
export function countedRays(el) {
  const ids = facesOf(el).map(f => f.id);
  const mode = lightMode(), sent = new Map(), here = new Set(), n = lastTrace.rayN || {};
  const asField = id => mode === 'field' && el.type !== 'screen' && (lastTrace.beams || []).some(b => ids.includes(b.endEl) && b.src === id);
  for (const t of ids.flatMap(id => (lastTrace.screens || {})[id] || [])) {
    const sid = t.sid || t.id.split(':')[0];
    if (t.chief || !(n[sid] > 0) || mode !== 'rays' && beamOn(getEl(t.id.split(':')[0])) || asField(sid)) continue;
    sent.set(sid, n[sid]); here.add(t.id + '|' + t.nm);
  }
  const all = [...sent.values()].reduce((a, v) => a + v, 0);
  return here.size < all ? all : 0;
}
/* the words for it, as a stop's share has them */
export const countedFrom = n => (n ? ', counted from ' + n + (n === 1 ? ' ray' : ' rays') : '');
/* which light that is: rays, Gaussian beams (a source that sent no rays) or both */
export function blockedFrom(el) {
  const rays = ((lastTrace.blockedSrc || {})[el.id] ? [...lastTrace.blockedSrc[el.id]] : []).map(id => (lastTrace.emittedBy || {})[id] > 0);
  return [...(rays.includes(false) ? ['Gaussian beams'] : []), ...(rays.includes(true) ? ['rays'] : [])];
}

