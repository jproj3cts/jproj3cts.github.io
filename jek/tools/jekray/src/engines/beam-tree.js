import { meshMark } from '../core/stl.js';
import { accuracyKey } from '../state/accuracy.js';
import { fanEdge } from '../core/fan-edge.js';
import { clamp } from '../../../shared/core/limits.js';
import { JONES_TYPES, MODS } from '../core/modulators.js';
import { cohGamma, cohModes, lagOf, splitRoot } from '../core/coherence.js';
import { m2Of } from '../core/pulses.js';
import { cavLine, isHigherMode, srcModes } from '../core/beams-hom.js';
import { project } from '../state/project.js';
import { tabsJoined } from '../state/tabs.js';
import { allSources, beamOn, getEl, lightOf } from '../state/elements.js';
import { popMaskRound } from '../core/mask.js';
import { sinCosTo } from '../core/special.js';
import { fieldWasm } from './field-wasm.js';
import { fieldGpu, fieldGpuMaxN, gpuBegin, gpuCuts, gpuEnd, gpuFillAsk, gpuFree, gpuLaunch, gpuReads, gpuUp, gpuWaited } from './field-gpu.js';
import { cosmeticMark, lastTrace, traceCount, traceIsBench, traceStoreHits, zOf } from './trace.js';
import { popGaussian, popLeg, popStats, popSurface, popW } from './field.js';
import { cavNone, cavDot, cavLS, cavLin, cavLoops, cavMiss, cavRunCache, cavSolved, cavSteady, cavWeights } from './cavity.js';
import { shadowClear, FILL_FULL, cardPre, field2Fill, fillFrom, field2Vector, popGaussAxes, popGaussian2, popLeg2, popStats2, popSurface2Gen } from './field2d.js';
import { popSliceDraw, popSlices, popSlicesAhead, popSlicesMean } from './volume.js';
import { digest } from '../core/digest.js';
import { momentOf, tracedOf, turnAt, wholeBeams } from './travel.js';
import { keptTo } from './diffraction.js';
import { fanShape, popFan2, popFanRound } from './diffraction.js';

/* ---------- The beam tree as diffracted fields ----------
   The beam-parameter ray leaves a tree of segments: each starts at a surface (or the
   source) and knows its parent, so splitters and cavity round trips give branches.
   Each branch carries its own field; where branches of one launch meet they add as fields. */
export const POP_ROWS = 192;              // rows across a drawn slice: enough to show edge fringes
export const POP_SLICES = 1800;           // slices drawn over the whole scene
/* Slices drawn along each segment, from a count of the segments the sources' light will make: the scene's budget shared
   out, so a bench of many beams is not drawn with many times the slices of a bench of few. Whoever draws a run passes
   this as opts.per (the page, a sweep, the workers): a run drawn without it takes the most for every segment. */
export function popPerFor(beams, srcs) {
  const ids = new Set(srcs.map(e => e.id));
  let n = 0;
  for (const b of beams) if (ids.has(b.src)) n++;
  return clamp(Math.floor(POP_SLICES / Math.max(1, n)), 6, 48);
}
export const POP_MAX_SEGS = 300;
/* A 2D leg's starting field without its samples: its grid, pilot beams, index and wavelength alone. What a sweep keeps
   of each leg at each step (the samples were nine tenths of a step, and nothing on the page reads them: the slices are
   drawn already, screens and the 3D view's volume are kept on their own, a close-up is a worker's). Whoever does want a
   leg's light at a kept step works the run out again (ui/sweeps.js benchWhole). */
export const fieldSlim = F => { const o = {}; for (const k in F) if (!ArrayBuffer.isView(F[k])) o[k] = F[k]; o.slim = true; return o; };
/* a run's 2D legs made slim, in place (round fields are a line of samples each: kept) */
export function runSlim(R) {
  for (const sg of R.segs) if (sg.eng === '2d' && sg.F0 && !sg.F0.slim) { sg.F0 = fieldSlim(sg.F0); sg.leg = null; R.slim = true; }
  return R;
}
export const popState = { key: '', result: null, timer: null, job: null, of: null };      // (of: what the result is of, ui/heavy.js popHeld)

/* The sources of the field on the tab on show: its own, and any whose beams reach it from another (over a link plane; a fibre
   tip's light is a source of the tab the tip is on). One whose light stays on another tab is no part of it: a sweep there
   would have it worked out again at every step, never finished, and a heavy source there held up every change here. */
let popTab = { beams: null, tab: null, ids: null };
function reachesTab(id) {
  const beams = lastTrace && lastTrace.beams;
  if (!beams) return false;
  if (popTab.beams !== beams || popTab.tab !== project.tab) popTab = { beams, tab: project.tab, ids: new Set(beams.filter(b => b.bench === project.tab).map(b => b.src)) };
  return popTab.ids.has(id);
}
export const popSources = () => lightOf().field ? allSources().filter(e => beamOn(e) && (e.bench === project.tab || reachesTab(e.id))) : [];
/* those whose light could come to reach it as a sweep plays: of every tab joined to it (state/tabs.js) */
export function popSourcesJoined() {
  if (!lightOf().field) return [];
  const on = tabsJoined();
  return allSources().filter(e => beamOn(e) && on.has(e.bench));
}
/* The element a beam's surface belongs to, for the keys that say whether a field must be
   worked out again: the tracer's description of the surface leaves out what only the field
   sees (a mask's formula, a coating), so the element's own settings go in with it */
const evElement = ev => ev && ev.el ? getEl(ev.el) || null : null;
/* (the field's intensity scale is not in the key: it is how the field is drawn, at drawing time, so a frame worked out
   at one scale is drawn at another) */
/* the element as the field sees it: how it is swept (or whether the 3D view draws it) is not part of it, so a sweep's rate or range can change and the field worked out for it still holds */
// (nor how a screen's pattern is drawn, on its face in 3D or to which scale: ticking one worked the field out again at every step of a sweep)
const evElementKey = ev => { const e = evElement(ev); if (!e || !(e.sweeps || e.hide3d || e.mod || e.faceMap || e.mapScale || e.mesh)) return e; const { sweeps, hide3d, faceMap, mapScale, ...rest } = e; if (e.mesh) rest.mesh = meshMark(e.mesh); return e.mod ? Object.assign(rest, { modRev: MODS.rev }) : rest; };   // a mod's part: as its results stand
/* The key's parts written with each object's settings in one order, by name. A part's settings stand in the order they
   were given: one left out while it is nothing (a tip or roll of 0, norm) and set later (a sweep's step) comes last,
   and comes where norm puts it on a bench loaded with it set. The page and a worker loaded at another step of the
   sweep then wrote the same light as two keys, and half a rendered sweep's fields were kept under keys the page never
   asked for: it worked those steps out again as it played. */
const keySorted = v => {
  if (!v || typeof v !== 'object' || ArrayBuffer.isView(v)) return v;
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) if (v[i] && typeof v[i] === 'object') return v.map(keySorted); return v; }
  const o = {}; for (const q of Object.keys(v).sort()) o[q] = keySorted(v[q]); return o;
};
// (what a run reads of a source, a beam or the bench belongs in here: test/node/field-keys.test.mjs changes each setting in
// turn and looks for a field that moves while this stays)
// asked for several times a frame, and of each of a sweep's steps again as it comes round: the beams part once per trace
// (popKeyKept: by the beams, so kept while their trace is; for the parts named and written on as they were, cosmeticMark)
// (kept with its trace, the whole of it as traced; the rest, a screen's share and the drives' mean, for the last trace alone)
// (written long, as five thousand beams are at some megabytes, it is told by its digest (core/digest.js):
// each step of a sweep or a drive's cycle keeps its key, and a cycle of them so written took more memory than their traces)
const KEY_LONG = 100000;
let popBodies = { of: null, mark: '', by: new Map() };
let popKeyMemo = { beams: null, cfg: '', turn: -1, key: '' };
const popKeyKept = new WeakMap();
export let popKeysWritten = 0;             // how many times beams have been written out so (the tests count them)
// (the beams themselves written out are most of a megabyte a thousand, and a bench with a cavity on it has five thousand: kept
// apart from cfg, once a trace, whether they are asked for as the trace has them or marked as seen at their drives' mean.
// sub: of some of its beams, a screen's, which: their places in it, joined)
export function popKeyOf(beams, srcs, all = beams, sub) {
  if (!beams) return 'untraced';          // (a page drawn before its first trace is back from the worker: no light yet, and no field is this key's)
  const ids = new Set(srcs.map(e => e.id));
  const cfg = (all.mean || '') + accuracyKey() + JSON.stringify(srcs.map(e => [e.id, e.popN, e.popModel, e.coh, e.lineshape, m2Of(e), splitRoot(e).id, lagOf(e), isHigherMode(e) ? [e.tem, e.hm, e.hn, e.lp, e.ll] : 0, e.gauss ? 0 : fanEdge(e)])) + JSON.stringify(project.cavityLock || {});
  // (the last one asked for, until another trace is taken up: this one's, come round again, is read from what was kept)
  const turn = traceCount + traceStoreHits;
  if (popKeyMemo.beams === beams && popKeyMemo.cfg === cfg && popKeyMemo.turn === turn) return popKeyMemo.key;
  const now = momentOf(all), of = now ? lastTrace.beams : tracedOf(all), mark = cosmeticMark(), old = popKeyKept.get(of), had = old && old.mark === mark ? old : { mark, by: new Map() };
  if (had !== old) popKeyKept.set(of, had);
  const whose = now + [...ids].join() + '|' + (beams === all ? '' : sub), last = popBodies.of === of && popBodies.mark === mark ? popBodies.by : null, told = (beams === all || sub !== undefined) && (had.by.get(whose) || last && last.get(whose));
  if (told) { popKeyMemo = { beams, cfg, turn, key: '[' + cfg + ',' + told }; return popKeyMemo.key; }
  // (a beam's parent by its place among these beams, not the whole trace's (all, of which beams may be a part): the same
  // light keeps its key when other sources' beams come before it)
  const mine = beams.filter(b => ids.has(b.src)), at = new Map(mine.map((b, i) => [b, i]));
  popKeysWritten++;
  let body = JSON.stringify(mine.map(b =>
    [b.parent >= 0 && all[b.parent] ? (at.has(all[b.parent]) ? at.get(all[b.parent]) : -2) : b.parent, b.x0, b.y0, b.dx, b.dy, b.len, b.qr, b.qi, b.n, b.nm, b.w, b.colour, keySorted(b.ev), keySorted(b.J), keySorted(b.coh), keySorted(evElementKey(b.ev)), b.z0, b.uz, b.len3, b.d3, b.par, b.fo, !!b.fan, b.cutQ, b.gpl, b.ng])) + ']';
  if (body.length > KEY_LONG) body = digest(body) + ']';
  popKeyMemo = { beams, cfg, turn, key: '[' + cfg + ',' + body }; if ((beams === all || sub !== undefined) && of === lastTrace.beams && traceIsBench()) {
    if (beams === of || now && beams === all) had.by.set(whose, body);
    else { if (!last) popBodies = { of, mark, by: new Map() }; popBodies.by.set(whose, body); }
  }
  return popKeyMemo.key;
}

/* How far from where the reference ray meets a surface the light it takes can reach, seen along the beam, so a tilted face
   offers its projection: to the far side of its rim. (Not to the near side: a beam whose middle lands by the rim, a hair
   inside it or out, has its light on the part all to one side, and a grid or a step sized by the hair would hold none of it.) */
export const popClear = ev => {
  if (ev && ev.mask) {
    const M = ev.mask;
    if (M.shape === 'knife' || M.shape === 'disc') return Infinity;
    return M.a * ev.cth;                               // the opening's own size sets the sampling
  }
  return (ev && ev.semi > 0) ? (ev.semi + (Math.abs(ev.ly) || 0)) * ev.cth : Infinity;
};
/* and how far off the rim itself passes: an edge nearer than the beam is wide cuts it */
export const popRimOff = ev => ev && ev.semi > 0 ? Math.abs(ev.semi - (Math.abs(ev.ly) || 0)) * ev.cth : Infinity;

/* ---------- The openings light has come through ----------
   The light on a screen that came through an opening is that opening's field carried on by one quadratic step, so the
   irradiance's spectrum is the field against itself slid across by lambda B nu (B: what a unit angle at the opening
   becomes in millimetres on the screen). Nothing overlaps once that is the opening's own width: past 2a / (lambda B)
   the irradiance has no detail at all, whatever light filled the opening. A segment keeps every opening on its way
   (opens): its half width each way across, and the A, B, C, D from just behind it to the segment's start, each way. */
/* is a beam a ray fan's light? In Rays every beam is traced as one; a laser's is its Gaussian still, for what is solved of it
   there (the Cavity card), as in the other light models */
const fanned = (b, src) => !!b.fan && !src.gauss;
/* A fan's own edge as an opening: its disc where it starts, or, from a point, the disc its cone fills far out (a
   kilometre on: only there has the cone an edge) */
function fanOpening(b, src) {
  if (!fanned(b, src)) return [];
  const far = src.width > 0 ? 0 : 1e6, h = far ? far * Math.tan(Math.min(85, src.divergence / 2) * Math.PI / 180) : src.width / 2, M = () => [1, -far, 0, 1];
  return h > 0 ? [{ launch: true, n: b.n, hx: h, hy: h, x: M(), y: M() }] : [];
}
function openOf(ev, half) {
  if (!ev) return null;
  const tilt = ev.surf && ev.surf.tilt;
  if (ev.mask) {
    const M = ev.mask;
    // (a knife edge and a disc bound nothing; nor does a plate the light also goes round)
    if (M.shape === 'knife' || M.shape === 'disc' || (M.b > 0 && 2 * half > M.b)) return null;
    const hx = (M.slits ? M.ext : M.a) * (tilt ? 1 : ev.cth), hy = M.slits ? (M.h > 0 ? M.h : Infinity) : M.a;
    return tilt && M.slits ? [Math.hypot(hx, hy), Math.hypot(hx, hy)] : [hx, hy];
  }
  if (!(ev.semi > 0) || !isFinite(ev.semi) || !ev.surf || ev.surf.maskMargin) return null;
  return [ev.semi * (tilt ? 1 : ev.cth), ev.semi];
}
/* The openings behind a surface: those before it carried over the leg (len) and through the surface (its A, C, D each
   way), and its own */
function opensOn(opens, len, ab, own, n2) {
  const on = (M, S) => { const a = M[0] + len * M[2], b = M[1] + len * M[3]; return [S[0] * a, S[0] * b, S[1] * a + S[2] * M[2], S[1] * b + S[2] * M[3]]; };
  const out = opens.map(o => (ab.swapped ? { ...o, hx: o.hy, hy: o.hx, x: on(o.y, ab.x), y: on(o.x, ab.y) } : { ...o, x: on(o.x, ab.x), y: on(o.y, ab.y) }));
  if (own) out.push({ n: n2, hx: own[0] * Math.abs(ab.x[0]), hy: own[1] * Math.abs(ab.y[0]), x: [1, 0, 0, 1], y: [1, 0, 0, 1] });
  return out;
}
/* The highest spatial frequency there can be in the irradiance at the end of a segment (cycles a millimetre across the
   beam, in the plane and out of it), from the tightest opening on the light's way, and whether that is a part's (a
   stop, a rim) and not a ray fan's own width */
export function openCutoff(sg) {
  const len = sg.b.len3 || sg.b.len, lam0 = sg.b.nm * 1e-6;
  const at = (h, M, n) => { const B = Math.abs(M[1] + len * M[3]); return h < Infinity && B > 0 ? 2 * h * n / (lam0 * B) : Infinity; };
  let x = Infinity, y = Infinity, px = false, py = false;
  for (const o of sg.opens || []) {
    const a = at(o.hx, o.x, o.n), b = at(o.hy, o.y, o.n);
    if (a < x) { x = a; px = !o.launch; }
    if (b < y) { y = b; py = !o.launch; }
  }
  return { x, y, px, py };
}

/* Does the beam stay round through this surface? Centred on it, square to it where it is
   curved, no anamorphic stretch, and not an off-axis segment of a larger surface. */
const slantOf = ev => ev.bypass && ev.surf && ev.surf.f && ev.dIn ? Math.abs(ev.dIn[0] * ev.surf.f.c + ev.dIn[1] * ev.surf.f.s) : ev.cth;
export function popRoundEv(ev, nm) {
  if (!ev) return true;
  // off the plane: a part met above or below its centre, tipped or rolled, or a beam that rises
  if (ev.surf && ev.surf.tilt) return false;
  if (ev.surf && ev.surf.tile) return false;                // a face of lenslets on square cells
  if (ev.surf && ev.surf.shadowOf) return false;            // an object's shadow is no round opening
  if (ev.surf && ev.surf.onFace && ev.cut < 1 - 1e-4) return false;            // nor is a face that takes a share of the beam
  // a face at a slant offers the beam an ellipse, which a rim that cuts the light shows (and the light that goes on past it)
  if (slantOf(ev) < 1 - 1e-9 && (ev.bypass || ev.cut < 1 - 1e-3)) return false;
  if (ev.hz !== undefined && ev.surf && ev.surf.el && Math.abs(ev.hz - zOf(ev.surf.el)) > 1e-9) return false;
  if ((ev.din3 && ev.din3[2]) || (ev.dout3 && ev.dout3[2])) return false;
  // a link plane is no surface: where on it the beam crosses changes nothing about the beam
  if (ev.kind === 'link') return true;
  if (ev.mask) {
    const M = ev.mask;
    if (M.shape !== 'round' && M.shape !== 'disc') return false;
    if (Math.abs(ev.ly - M.o) > 1e-9 * Math.max(1, M.a) || M.ov) return false;
    return Math.abs(ev.cth - 1) < 1e-9;
  }
  if (ev.surf && ev.surf.maskFn && !popMaskRound(ev, nm * 1e-6)) return false;
  if (Math.abs(ev.A - 1) > 1e-9) return false;
  if (Math.abs(ev.ly) > 1e-9 * Math.max(1, ev.semi)) return false;
  const s = ev.surf;
  if (s && s.y0) return false;
  if (s && s.cyl) return false;                 // a cylinder focuses one way only
  if (s && s.zr) return false;                  // an elliptical rim: the beam it cuts is not round
  if (s && !s.flat && ev.mode !== 'P' && Math.abs(ev.cth - 1) > 1e-9) return false;
  return true;
}
export const POP_MAX_SEGS_2D = 60;
// ... and all its shifts in frequency together, each a field of its own to hold: about a gigabyte of them at 256 samples a side
export const POP_MAX_LIT_2D = 480;
let RUN_HOLD = 2 ** 30;                                      // bytes of 2D fields a run drawn for the bench holds at once (half of it on the card)
/* (tests) the same set to n bytes; what it was */
export function setRunHold(n) { const was = RUN_HOLD; RUN_HOLD = n; return was; }

/* The field run, as a generator so the page can do it a slice at a time between frames */
/* ---------- Steps kept between runs ----------
   A field run is a tree of pure steps: a segment's field carried to its end, then through
   the next surface. Each is kept, keyed by everything on the path to it (the source and its
   launch, then each segment and surface as the tracer describes them), so after an edit the
   steps before the change are taken from here and only those after it are worked out again.
   Least recently used go first past a memory budget. A cavity's steady state has its own
   store, per trace; what comes after one is worked out each time. */
const POP_STEP_BUDGET = 128 * 2 ** 20;                       // bytes of field arrays
/* A sweep's first pass (ui/sweeps.js renderOnPool): the 2D field worked out on a coarser grid, for a picture to play
   while the full one is rendered. setPopCoarse(n) holds every 2D source finer than n to n until it is put back (0);
   popCoarseHit() the finest grid so held since (0: nothing was). A field launched so is kept under a key of its own, so
   nothing of it is taken for the full field's. */
let popCoarseN = 0, popCoarseWas = 0;
export function setPopCoarse(n) { popCoarseN = n > 0 ? n : 0; popCoarseWas = 0; }
export const popCoarseHit = () => popCoarseWas;
export const popCoarseNow = () => popCoarseN;
function popGridOf(src, eng) {
  if (eng !== '2d' || !popCoarseN || !(src.popN > popCoarseN)) return src.popN;
  popCoarseWas = Math.max(popCoarseWas, src.popN);
  return popCoarseN;
}
/* the finest grid among these sources' 2D fields */
export const popGridMax = srcs => srcs.reduce((a, s) => Math.max(a, popGridOf(s, '2d') || 0), 0);
export const popStepCache = { map: new Map(), bytes: 0, hits: 0, misses: 0 };
const fieldBytes = F => F ? ['re', 'im', 're2', 'im2'].reduce((a, k) => a + (F[k] ? F[k].byteLength : 0), 0) : 0;
function stepGet(k) {
  const m = popStepCache.map, e = m.get(k);
  if (!e) { popStepCache.misses++; return undefined; }
  m.delete(k); m.set(k, e); popStepCache.hits++;
  return e.v;
}
function stepSet(k, v, F) {
  const b = fieldBytes(F), C = popStepCache;
  if (b > POP_STEP_BUDGET / 4) return;
  const old = C.map.get(k);
  if (old) { C.bytes -= old.b; C.map.delete(k); }
  C.map.set(k, { v, b }); C.bytes += b;
  for (const [k2, e] of C.map) { if (C.bytes <= POP_STEP_BUDGET) break; C.map.delete(k2); C.bytes -= e.b; }
}
/* ---------- Slices kept between runs ----------
   What is drawn of the field along the bench is slices through each group of branches that run together (popSlices):
   every member's field cut at each slice and added. They are kept by the group's members, each by its field's own key
   above (which holds everything on its path, its own segment included) and what else of it the sum takes, so a run
   that leaves a group's light alone draws it from here: at a sweep's step, only the groups the swept part's light
   reaches are sliced again. Kept as copies (a worker hands the drawn ones to the page). A member with no key (a
   cavity's steady state, solved each run) leaves its group unkept. The intensity scale and the colour are how the
   slices are drawn, not what they are, and are not in the key. */
const POP_SLICE_BUDGET = 48 * 2 ** 20;
export const popSliceCache = { map: new Map(), bytes: 0, hits: 0, misses: 0 };
function sliceKey(item, per) {
  let k = 'sl|' + (per || 0) + '|' + item.members.indexOf(item.lead);
  for (const m of item.members) {
    if (!m.fk) return null;
    k += '|' + m.fk + ',' + (m.b.gpl || 0) + ',' + (m.b.ng || 0) + ',' + (m.boost || 1) + ',' + m.coh + (m.b.turns ? ',' + m.b.turns + ',' + m.b.J + ',' + !!m.b.endEl : '');
  }
  return k;
}
function sliceGet(k) {
  const C = popSliceCache, e = C.map.get(k);
  if (!e) { C.misses++; return undefined; }
  C.map.delete(k); C.map.set(k, e); C.hits++;
  return e.v;
}
function sliceSet(k, v) {
  const C = popSliceCache, b = v.lin.byteLength + 2 * v.gs.byteLength + 16 * v.ts.length + k.length * 2;
  const old = C.map.get(k);
  if (old) { C.bytes -= old.b; C.map.delete(k); }
  C.map.set(k, { v, b }); C.bytes += b;
  for (const [k2, e] of C.map) { if (C.bytes <= POP_SLICE_BUDGET) break; C.map.delete(k2); C.bytes -= e.b; }
}
/* a short key for a long description: two 32-bit hashes of it */
function stepHash(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36) + '.' + (h1 >>> 0).toString(36) + '.' + str.length.toString(36);
}
/* a beam as far as its field's steps depend on it */
/* whether the tracer's amplitudes turn a branch's phase by more than its surface's own coefficients do: light shifted in
   frequency, by its way, and the orders a modulator writes, by theirs (popSurface2Gen, pol.turn) */
export const turnedAt = (b, c) => { const e = c.fo || b.fo ? null : c.ev && c.ev.el && getEl(c.ev.el); return !!(c.fo || b.fo || (e && (e.type === 'eom' || e.type === 'aom'))); };
const stepDesc = b => [b.x0, b.y0, b.dx, b.dy, b.len, b.qr, b.qi, b.n, b.nm, b.w, b.ev, evElement(b.ev), b.J, b.coh, b.par, b.fo, !!b.fan, b.len3, b.d3, b.z0, b.uz];
const stepJSON = v => { try { return JSON.stringify(v); } catch (err) { return null; } };

/* A leg of the field, its positions taken along the bench (t to the segment's len) but its light
   carried along the ray in 3D (to len3): a leg that rises is longer than its run across the bench,
   and one straight up (a periscope's) has no run at all, its end its whole length */
export function legAlong(leg, b) {
  if (!(b.len3 > 0) || b.len3 === b.len) return leg;
  const map = b.len > 1e-12 ? t => t * b.len3 / b.len : t => (t > 0 ? b.len3 : 0), w = Object.create(leg);
  w.at = t => leg.at(map(t)); w.cutC = t => leg.cutC(map(t));
  if (leg.cutAhead) w.cutAhead = ts => leg.cutAhead(ts.map(map));
  return w;
}
export function popRun(beams, srcs, opts = {}) {
  const at = {}, g = popRunGen(beams, srcs, Object.assign({}, opts, { at }));
  let r = g.next();
  while (!r.done) { runTold.said(at); r = g.next(); }
  runTold.done();
  return r.value;
}
/* How far a run is, for whoever waits on it (worker/main.js sends it to the page): asked at each segment worked out and
   each group of them drawn. at: { done, of } the beam segments worked out and those to do (as many as the tree has that
   are followed: a few may prove dark, and are not), then { drawn, draw } */
export const runTold = { said: () => {}, done: () => {} };
/* the share of a run done, its segments and then their drawing, each half of the work: what a bar shows */
export const runShare = at => (at && at.of && at.done !== undefined ? Math.min(1, at.done / at.of) * 0.5 + (at.draw ? 0.5 * at.drawn / at.draw : 0) : 0);
/* The same with the 2D fields on the graphics card (field-gpu.js), where the run is one the card can take (see
   popRunGen): a promise. Its legs come back without their samples (slim), as a sweep's steps do. */
export async function popRunCard(beams, srcs, opts = {}) {
  const at = {}, g = popRunGen(beams, srcs, Object.assign({}, opts, { card: true, at }));
  try {
    let r = g.next();
    while (!r.done) { runTold.said(at); r = g.next(r.value && typeof r.value.then === 'function' ? await r.value : undefined); }
    runTold.done();
    return r.value;
  } finally { gpuEnd(); }
}
/* A run that can be given up on the way (the field worker's, for the bench: worker/main.js), on the card or not: stop, a
   promise asked every few tens of milliseconds between two segments, says so; null where it was. The steps it had worked
   out are kept (stepGet), so the run asked for in its place begins with them */
const RUN_SLICE_MS = 40;
export async function popRunStop(beams, srcs, opts, stop) {
  const at = {}, g = popRunGen(beams, srcs, Object.assign({}, opts, { at }));
  try {
    let r = g.next(), t0 = performance.now();
    while (!r.done) {
      runTold.said(at);
      const got = r.value && typeof r.value.then === 'function' ? await r.value : undefined;
      if (performance.now() - t0 > RUN_SLICE_MS) { if (await stop()) { g.return(); return null; } t0 = performance.now(); }
      r = g.next(got);
    }
    runTold.done();
    return r.value;
  } finally { if (opts.card) gpuEnd(); }
}
/* Generators run side by side, for the graphics card: each goes on until it waits for a read, the reads all of them
   asked for are made together (see readAsk in field-gpu.js) and each is handed its own; their values, in order */
function* together(gens) {
  const val = new Array(gens.length), live = gens.map((g, k) => ({ g, k, v: undefined, w: null }));
  while (live.length) {
    const parked = [];
    for (let i = 0; i < live.length; i++) {
      const R = live[i];
      let r = R.g.next(R.v);
      R.v = undefined;
      while (!r.done && !(r.value && typeof r.value.then === 'function')) r = R.g.next();
      if (r.done) { val[R.k] = r.value; live.splice(i--, 1); } else { R.w = r.value; parked.push(R); }
    }
    if (parked.length) { const got = yield Promise.all(parked.map(R => R.w)); parked.forEach((R, n) => { R.v = got[n]; }); }
  }
  return val;
}
/* light just cut by a slit's edges, or a row of slits' (field2Fill weighs it its own way) */
const slitCut = ev => !!(ev && ev.mask && ev.mask.slits);
/* What a source's panel says of a run (popNote in ui/heavy.js): its notes, how long it took and how many segments each
   source had. Kept with the 3D view's volume, whose run is the only one while the bench is not drawn */
export const runSaid = R => { const n = new Map(); for (const sg of R.segs) if (sg.src) n.set(sg.src.id, (n.get(sg.src.id) || 0) + 1); return { notes: R.notes, ms: R.ms, segsOf: n }; };
/* What a run left out where a source reached its cap: [source id, share of that source's light], the weakest branches (as
   the tracer weighs them); null where nothing was. For a reader's run (opts.keep) the light that would have come to it,
   which goes with the reading; for the bench's, the light followed no further from where it was left */
export const runLeftOut = R => (R.notes.cut && R.notes.cut.size ? [...R.notes.cut].map(([id, v]) => [id, Math.min(1, v)]) : null);
/* A run of the field: of the light as it is, or, where a drive is seen at its mean, of every moment's light, a run each and
   their segments together. beams: what its segments' places are among. keep.of: the part the beams kept are on their way to */
export function* popRunGen(beams, srcs, opts = {}) {
  const L = wholeBeams(beams);
  // (the beams stay with the run, out of sight of what copies it: its figures are worked out later, when the bench may have been traced again)
  if (!L.parts) return Object.defineProperty(yield* popRunOne(beams, srcs, opts), 'beams', { value: beams, enumerable: false, writable: true, configurable: true });
  const keep = opts.keep && opts.keep.of ? keptTo(getEl(opts.keep.of), L) : opts.keep;
  let R = null;
  for (const part of L.parts) {
    const Q = yield* popRunOne(L, srcs, Object.assign({}, opts, { keep, part }));
    if (!R) { R = Q; R.beams = L; continue; }
    R.segs.push(...Q.segs); R.ms += Q.ms; if (Q.slim) R.slim = true;
    for (const k of ['clipped', 'steep', 'coarse', 'full']) for (const id of Q.notes[k]) R.notes[k].add(id);
    if (Q.notes.polErr) R.notes.polErr = Math.max(R.notes.polErr || 0, Q.notes.polErr);
  }
  if (opts.draw) R.segs = meanSlices(R.segs);
  return R;
}
/* segments drawn in one place at several moments are drawn once, their light added as powers, column by column */
function meanSlices(segs) {
  const at = new Map();
  for (const sg of segs) {
    const D = sg.draw, b = sg.b;
    if (!D) continue;
    const k = [b.src, b.nm, b.bench, b.pol, ...[b.x0, b.y0, b.z0 || 0, b.dx, b.dy, b.len].map(v => +v.toFixed(5) || 0), D.ts.length, D.members].join('|');
    if (!at.has(k)) at.set(k, []);
    at.get(k).push(sg);
  }
  for (const G of at.values()) if (G.length > 1) popSlicesMean(G);
  return segs;
}
function* popRunOne(beams, srcs, opts = {}) {
  let busy = 0, t0 = performance.now();
  const tRun = t0;
  const bySrc = new Map(srcs.map(e => [e.id, e]));
  const kids = new Map();
  const why = new Map();                     // source id -> elements that make its beam not round
  beams.forEach((b, i) => {
    if (!bySrc.has(b.src) || (opts.keep && !opts.keep.has(i)) || opts.part && !(i >= opts.part[0] && i < opts.part[1])) return;
    if (!kids.has(b.parent)) kids.set(b.parent, []);
    kids.get(b.parent).push(i);
    if (!popRoundEv(b.ev, b.nm)) { if (!why.has(b.src)) why.set(b.src, new Set()); why.get(b.src).add(b.ev.el); }
  });
  // a beam of M^2 above 1 is a sum of Hermite-Gauss modes, which are not round; so is a higher-order mode
  // and a loop whose pilot misses itself (a mirror tilted or tipped off its axis) walks the light off it
  if (!opts.noCavity) for (const L of cavLoops(beams)) {
    const B0 = beams[L.path[L.s]], m = cavMiss(B0, beams[L.path[L.s + L.p]]);
    if (B0 && bySrc.has(B0.src) && m && m.size > 1e-9) { if (!why.has(B0.src)) why.set(B0.src, new Set()); why.get(B0.src).add(B0.ev && B0.ev.el); }
  }
  const engine = new Map(srcs.map(e => [e.id, (e.popModel === '2d' || why.has(e.id) || m2Of(e) > 1 || isHigherMode(e)) ? '2d' : 'round']));
  const segs = [], notes = { clipped: new Set(), steep: new Set(), coarse: new Set(), full: new Set(), why, engine };
  // one root per launch, or per mode of a launch for a beam of M^2 above 1: the modes add as
  // powers, so each runs through the tree on its own and counts as a launch of its own
  // (the strongest mode is taken first, so a cavity's lock is its to set)
  // how far light goes on from the start of beam i before it next meets something: where it is shared out at once (a face of
  // a part of several, then the faces behind it), as far as the longest of its shares go
  const shared = i => [i, ...(kids.get(i) || [])].some(k => { const s = beams[k].ev && beams[k].ev.surf; return s && s.onFace; });
  const onFrom = i => beams[i].len > 1e-3 || !shared(i) ? beams[i].len : Math.max(beams[i].len, ...(kids.get(i) || []).map(onFrom));
  const todo = (kids.get(-1) || []).flatMap(i => srcModes(bySrc.get(beams[i].src)).map((md, k) =>
    ({ i, F: null, root: beams[i].w || 1, repr: 1, mode: k, mn: md })).reverse());
  const lockOf = new Map();
  // Each source has a cap of its own on its segments (each mode of its beam its own again: a beam of M^2 above 1 runs the
  // same tree once per mode, as fieldCost counts it; and light of each shift in frequency its own, or the weak arrivals of a
  // modulator's sidebands would be left out where their beats with the rest are what is read). cut: what a source's cap leaves out, source id -> how much of the
  // source's light those branches carry, said on the bench and beside what is read of it (runLeftOut)
  const count = {}, cut = notes.cut = new Map(), capOf = src => (engine.get(src) === '2d' ? POP_MAX_SEGS_2D : POP_MAX_SEGS);
  const allOf = src => (engine.get(src) === '2d' ? POP_MAX_LIT_2D : Infinity), allKey = job => beams[job.i].src + '|all|m' + (job.mode || 0);
  const nBeams = new Map();
  const litBy = b => b.src + (b.fo ? '|f' + b.fo : '');
  for (const b of beams) if (bySrc.has(b.src)) nBeams.set(litBy(b), (nBeams.get(litBy(b)) || 0) + 1);
  // (a reader's run, opts.keep: only what comes to it counts, best the strongest arrival at the end of a branch and all of them)
  const comes = opts.keep ? new Map() : null;
  const comesTo = i => {
    let c = comes.get(i);
    if (!c) {
      const at = (kids.get(i) || []).filter(k => !repeats.has(k)).map(comesTo);
      comes.set(i, c = at.length ? { best: Math.max(...at.map(q => q.best)), all: at.reduce((a, q) => a + q.all, 0) } : { best: beams[i].w, all: beams[i].w });
    }
    return c;
  };
  const leaveOut = job => { const b = beams[job.i]; cut.set(b.src, (cut.get(b.src) || 0) + Math.min(1, (comes ? comesTo(job.i).all : b.w) * (job.boost || 1) / rootW.get(b.src)) * (job.mn ? job.mn.w : 1)); };
  const rootW = new Map();
  for (const i of kids.get(-1) || []) rootW.set(beams[i].src, (rootW.get(beams[i].src) || 0) + (beams[i].w || 1));
  // Cavities: each loop's first pass carries its steady state; the tracer's unrolled
  // repeats of it (and all that branches from them) are already in that sum, so are skipped
  const loops = opts.noCavity ? [] : cavLoops(beams).filter(L => bySrc.has(beams[L.path[0]].src) && (!opts.part || L.path[0] >= opts.part[0] && L.path[0] < opts.part[1]));
  const loopAt = new Map(), repeats = new Set(), entries = new Set();
  for (const L of loops) {
    loopAt.set(L.path[L.s], L);
    // the light entering a loop leaves it too, a little, on its first pass: those branches
    // add to the built-up leaks as fields, so they are kept however weak one pass makes them
    if (L.s >= 1) entries.add(L.path[L.s - 1]);
    // and what leaks out of the loop's own segments joins them, however little that is
    for (let j = 0; j < L.p; j++) entries.add(L.path[L.s + j]);
    const stack = [L.path[L.s + L.p]];
    while (stack.length) { const i = stack.pop(); if (i === undefined || repeats.has(i)) continue; repeats.add(i); for (const c of (L.kids.get(i) || [])) stack.push(c); }
  }
  notes.cavities = [];
  // a particle solved in a loop (engines/scatter-cavity.js): the loop's light taken by the factors its solve gives, at the loop's
  // start and at each leg's end, conjugated to the field engine's convention; never in the particle's own run (bare), which
  // needs the empty cavity's light
  const loads = !opts.bare && !opts.paraxial && lastTrace && lastTrace.cavLoad, legLoad = new Map();
  // On the graphics card (opts.card, by popRunCard alone: its reads are waited for): a run drawn for the bench, with
  // no cavity in it. A cavity's solve works on whole fields in arrays, and a screen's figures read them.
  const card = !!opts.card && !!opts.draw && !opts.paraxial && !opts.keep && !loops.length && !loads && !!fieldGpu();
  if (card) gpuBegin();
  // the branches of beam i that are followed (below, where they are sent on): boost what a cavity builds up on the way
  const polEl = c => { const e = beams[c].ev; return e && e.mode === 'P' && e.surf && e.surf.el && (JONES_TYPES.has(e.surf.el.type) || !!e.jm); };
  // (light shifted in frequency beats with the rest by its amplitude: it is judged by that, as the tracer judges it)
  const faintOf = (eng, b) => { const k = eng === '2d' ? 1e-3 : 1e-4; return b.fo ? k * k : k; };
  const follows = (i, eng, root, boost) => (kids.get(i) || []).filter(c => entries.has(i) || beams[c].w * boost >= faintOf(eng, beams[c]) * root * (beams[c].cutQ ?? 1) || (eng === '2d' && polEl(c)));
  // how far the run is (opts.at, runTold): its segments counted ahead by the same rule, each source's to its cap
  const at = Object.assign(opts.at || {}, { done: 0, of: 0, drawn: 0, draw: 0 });
  { const n = new Map(), stack = todo.map(job => [job.i, '|m' + job.mode, job.root]);
    while (stack.length) {
      const [i, m, root] = stack.pop(), src = beams[i].src, k = litBy(beams[i]) + m;
      if (repeats.has(i) || (n.get(k) || 0) >= capOf(src)) continue;
      n.set(k, (n.get(k) || 0) + 1); at.of++;
      for (const c of follows(i, engine.get(src), root, 1)) stack.push([c, m, root]);
    } }
  const capKey = job => litBy(beams[job.i]) + '|m' + (job.mode || 0);
  // One launch's or branch's segment and the surfaces after it; the branches it sends on go in sent
  const runJob = function* (job, sent) {
    if (repeats.has(job.i)) return;
    const b = beams[job.i], src = bySrc.get(b.src), eng = engine.get(b.src);
    const ck = capKey(job);
    const ca = allKey(job);
    if ((count[ck] || 0) >= capOf(b.src) || (count[ca] || 0) >= allOf(b.src)) { leaveOut(job); return; }
    count[ck] = (count[ck] || 0) + 1; count[ca] = (count[ca] || 0) + 1;
    const lam0 = b.nm * 1e-6, q = [b.qr, b.qi];
    let F0 = job.F;
    const gridN = popGridOf(src, eng);
    // this field's key for the steps kept between runs: from its launch, or handed down
    if (!job.F) {
      const d = stepJSON([eng, src, stepDesc(b), job.mode || 0, job.mn || null, project.library || null]);
      job.fk = d === null ? null : stepHash('root|' + d + (gridN !== src.popN ? '|grid' + gridN : ''));
    }
    // (the launched field is a step like the rest, kept by that key: a sweep's every step, and each screen's run
    // within one, launches the same light)
    const lk = !job.F && job.fk ? 'launch|' + job.fk : null, kept = lk ? stepGet(lk) : undefined;
    // (on the card a beam is made there from its axes: nothing of the size of the grid is made here or sent)
    if (card && eng === '2d' && !F0 && !fanned(b, src) && gridN <= fieldGpuMaxN()) {
      const L = popGaussAxes(gridN, q, q, b.n, lam0, job.mn ? job.mn.w : 1, job.mn ? job.mn.c : null, b.J);
      F0 = { N: L.N, ax: L.ax, ay: L.ay, n: L.n, lam0: L.lam0, g: gpuLaunch(gridN, L) };
      job.fk = null;
    } else if (kept) F0 = kept;
    else {
      if (!F0 && fanned(b, src)) {
        const shape = fanShape(src, b.nm);
        F0 = eng === '2d' ? popFan2(gridN, q, b.n, lam0, 1, shape) : popFanRound(src.popN, q, b.n, lam0, 1, shape);
      } else if (!F0) F0 = eng === '2d' ? popGaussian2(gridN, q, q, b.n, lam0, job.mn ? job.mn.w : 1, job.mn ? job.mn.c : null) : popGaussian(src.popN, q, b.n, lam0, 1);
      // on the 2D engine the field carries its polarisation at every point from the start
      if (!job.F && eng === '2d') F0 = field2Vector(F0, b.J);
      if (lk) stepSet(lk, F0, F0);
    }
    // (a launched field goes onto the card; nothing after it is kept between runs, the card's buffers being the run's)
    if (card && eng === '2d' && !F0.g && F0.re2 && F0.N <= fieldGpuMaxN()) { F0 = gpuUp(F0); job.fk = null; }
    if (job.F && loopAt.has(job.i) && job.decision) {
      const L = loopAt.get(job.i), key = L.canon + '|' + L.path[0] + '|' + (opts.paraxial ? 'p' : '') + '|' + eng + (job.mode ? '|m' + job.mode : '') + (b.fo ? '|f' + b.fo : '');
      let store = cavRunCache.get(lastTrace); if (!store) { store = new Map(); cavRunCache.set(lastTrace, store); }
      let got = store.get(key);
      // The twin behind a Strehl ratio needs the cavity's build-up, not its every detail: the
      // real solve's complex factor on the injected field, <b, X> / <b, b>, serves it
      const real = opts.paraxial ? store.get(L.canon + '|' + L.path[0] + '||' + eng) : null;
      if (!got && real && real.bRef) {
        const w = cavWeights(real.bRef), A0 = cavDot(real.bRef, real.X, w), bb = cavDot(real.bRef, real.bRef, w)[0];
        got = { X: cavLin(F0, [[[A0[0] / bb, A0[1] / bb], F0]]), res: null, delta: real.delta, mode: real.mode };
        store.set(key, got);
      }
      if (!got) {
        const res = yield* cavSteady(L, beams, F0, job.decision, eng);
        const mode = (project.cavityLock && project.cavityLock[L.canon]) || 'lock';
        // one laser, one frequency: the higher modes of a beam of M^2 above 1 keep its lock
        const lk = L.canon + '|' + eng + '|' + (opts.paraxial ? 'p' : '');
        // (light shifted by f from the laser, a modulator's sideband, is 2 pi f Lg / c further round in each round trip than the
        // laser itself, locked or not: its beams' amplitudes carry that along their way, so the solve has it)
        const own = lk + '|' + L.path[0], had = lockOf.has(own) ? own : lk;      // (its own launch's, where that has been solved)
        const base = mode === 'lock' && res ? ((job.mode || b.fo) && lockOf.has(had) ? lockOf.get(had) : res.dLock) : 0;
        const delta = base;
        if (!job.mode && !b.fo) { lockOf.set(lk, delta); lockOf.set(own, delta); }
        let X = F0, Xinc = null;
        if (res) {
          const y = cavLS(res.H, res.m, res.beta, [Math.cos(delta), Math.sin(delta)]);
          X = cavLin(F0, y.map((c, k) => [c, res.Q[k]]));
          // A laser with a line of its own. Round trip n is n Lopt longer than the light let in,
          // so it adds to the rest weighted by gamma(n Lopt) = gamma(Lopt)^n (exact for a
          // Lorentzian line, right to first order for a Gaussian): the mean field is the solve
          // with the round trip damped by gamma(Lopt). It carries on as the launch itself,
          // interfering with the prompt reflection; what the line's average power holds beyond
          // it carries on as light of its own that interferes with nothing. (Lopt here the group
          // path, the delay a line's coherence goes by.)
          const Lopt = L.path.slice(L.s, L.s + L.p).reduce((a, i) => a + (beams[i].ng || beams[i].n) * beams[i].len, 0);
          const line = cavLine(res, Lopt, src), P = res.at(delta).P;
          if (line && P > 0) {
            const g1 = cohGamma(src)(Lopt), pw = F => (eng === '2d' ? popStats2(F) : popStats(F)).power;
            const ym = cavLS(res.H, res.m, res.beta, [g1 * Math.cos(delta), g1 * Math.sin(delta)]);
            const Xm = cavLin(F0, ym.map((c, k) => [c, res.Q[k]]));
            const rest = line.avg(delta) - P * pw(Xm) / Math.max(1e-300, pw(X));
            Xinc = rest > 1e-9 * P ? cavLin(X, [[[Math.sqrt(rest / P), 0], X]]) : null;
            X = Xm;
          }
        }
        got = { X, Xinc, res, delta, mode, bRef: F0 };
        store.set(key, got);
        // (at: which launch and which of its modes this is, and what its field's unit of power is of the source: the round
        // engine's profile holds unit power, its Jones vector the amplitude)
        const at = { launch: L.path[0], mode: job.mode || 0, scale: eng === '2d' ? 1 : b.J.reduce((a, v) => a + v * v, 0) };
        if (!opts.paraxial && !job.mode && !b.fo) {
          // (unpolarised light is two launches, its s and p halves, each half the power: the other half's solve is kept with this one's)
          const S = cavSolved.get(L.canon), B0 = beams[L.path[0]], P0 = S && S.trace === lastTrace && beams[S.launch];
          const half = P0 && S.eng === eng && S.launch !== L.path[0] && P0.src === B0.src && P0.nm === B0.nm && P0.coh !== B0.coh;
          cavSolved.set(L.canon, Object.assign({ eng, trace: lastTrace, others: half ? [{ res: S.res, delta: S.delta, launch: S.launch, mode: 0, scale: S.scale }, ...S.others] : [] }, got, { launch: at.launch, scale: at.scale }));
        }
        else if (b.fo) { /* a sideband's solve: not the laser's own, so not for the card */ }
        else if (!opts.paraxial && res) {         // the other modes' solves, for the readouts
          const S = cavSolved.get(L.canon);
          if (S && S.trace === lastTrace) S.others.push({ res, delta, ...at });
        }
      }
      // what the steady state holds against the injected light: a branch leaking out of the
      // loop is judged by that built-up power, not by one pass's
      const pw = F => (eng === '2d' ? popStats2(F) : popStats(F)).power;
      job.boost = (job.boost || 1) * Math.max(1, pw(got.X) / Math.max(1e-300, pw(F0)));
      F0 = got.X;
      const ld = loads && loads[L.canon];
      if (ld) {
        F0 = cavLin(F0, [[[ld.start[0], -ld.start[1]], F0]]);
        ld.ends.forEach((f, j) => { if (f) legLoad.set(L.path[L.s + j], [f[0], -f[1]]); });
      }
      // The detuning is a hair's change of length, carried by this leg: light crossing it
      // gains delta each round trip, the leak back through the input coupler included, so
      // the prompt reflection and the leak meet with the right phase
      job.cavPhase = got.delta;
      job.fk = null;                                         // a cavity's solve is not kept here
      // the part of a broad laser line's build-up that coheres with nothing: on its own
      if (got.Xinc && !opts.paraxial) sent.push(Object.assign({}, job, { F: got.Xinc, decision: null, tag: (job.tag || '') + '#i' }));
      notes.cavities.push(L.canon);
    }
    const leg = legAlong(eng === '2d' ? popLeg2(F0) : popLeg(F0), b);
    const repr = job.F ? job.repr : (F0.repr || 1);
    const sg = { i: job.i, b, src, eng, F0, leg, fk: job.fk || null, root: job.root, clipped: !!job.clipped, repr, boost: job.boost || 1, opens: job.opens || fanOpening(b, src), edged: fanned(b, src) || !!job.edged,
      mode: job.mode || 0, coh: b.coh + (job.mode ? '#m' + job.mode : '') + (job.tag || '') };
    segs.push(sg); sg.key = job.key;
    at.done = segs.length; at.of = Math.max(at.of, at.done);
    busy += performance.now() - t0; yield; t0 = performance.now();
    // the strongest is sent on last: the stack is last in, first out
    // Branches the tracer says carry nothing are dropped, except, on the 2D engine, after a
    // waveplate or polariser: the tracer's Jones vector speaks for the beam's centre only, and a
    // vector field can carry light off-centre that the centre lacks (a lens between crossed
    // polarisers leaks at its edges). Those are judged by their field instead, below.
    // (against what the stops and masks on its way let through, cutQ: behind a pinhole all the light there is may be
    // a thousandth of the launch, and it is what the bench is about)
    const ch = follows(job.i, eng, job.root, job.boost || 1)
      .sort((a, c) => beams[a].w - beams[c].w);
    if (!ch.length) return;
    const endKey = job.fk ? stepHash(job.fk + '|end|' + b.len + '|' + (b.len3 || '')) : null;
    let Fend = endKey ? stepGet(endKey) : undefined;
    if (!Fend) { Fend = leg.at(b.len); if (endKey) stepSet(endKey, Fend, Fend); }
    // light that has spread to fill its grid by the leg's end (see field2Fill), put down to the part that sent it on
    if (eng === '2d' && !opts.paraxial && b.ev && b.ev.el && !notes.full.has(b.ev.el)) {
      // (on the card: worked out there, and read with the cuts at the run's end)
      const el = b.ev.el, slit = slitCut(b.ev);
      if (Fend.g) gpuFillAsk(Fend.g, Fend.N, ms => { if (fillFrom(ms, slit) > FILL_FULL) notes.full.add(el); });
      else {
        if (Fend.fill === undefined) Object.defineProperty(Fend, 'fill', { value: field2Fill(Fend, slit), enumerable: false });
        if (Fend.fill > FILL_FULL) notes.full.add(el);
      }
    }
    if (job.cavPhase) Fend = cavLin(Fend, [[[Math.cos(job.cavPhase), Math.sin(job.cavPhase)], Fend]]);
    if (legLoad.has(job.i)) Fend = cavLin(Fend, [[legLoad.get(job.i), Fend]]);
    // each branch on through its surface: on the card side by side, their reads made together (together); sent on in
    // the order the processor sends them
    const onward = function* (c) {
      const cb = beams[c], ev = cb.ev || { A: 1, C: 0, D: 1, n2: b.n };
      const gain = 1;          // the field keeps unit power; each segment's Jones vector carries its amplitude
      const sd = endKey ? stepJSON([stepDesc(cb), opts.paraxial ? 1 : 0, b.J, b.par, eng, onFrom(c)]) : null;
      const outKey = sd === null ? null : stepHash(endKey + '|surf|' + sd);
      let out = outKey ? stepGet(outKey) : undefined;
      if (!out) {
        if (eng === '2d') out = cb.ev && !shadowClear(Fend, cb.ev) ? yield* popSurface2Gen(Fend, cb.ev, gain, opts.paraxial, onFrom(c), { Jin: b.J, Jout: cb.J, parIn: b.par, parOut: cb.par, compiled: true, turn: turnedAt(b, cb) }) : { field: Fend, clipped: false };
        else out = popSurface(Fend, [Fend.z, Fend.zR], { A: ev.A, C: ev.C, D: ev.D, n2: ev.n2, a: popClear(cb.ev), gain, raw: cb.ev, paraxial: opts.paraxial, tNext: onFrom(c),
          disc: cb.ev && cb.ev.mask && cb.ev.mask.shape === 'disc' ? cb.ev.mask.a : cb.ev && cb.ev.surf && cb.ev.surf.ringIn > 0 ? cb.ev.surf.ringIn : null });
        if (eng === '2d' && cb.ev && !opts.paraxial) {
          if (!out.field.g) out.fill = field2Fill(out.field, slitCut(cb.ev));
          else if (ev.el) { const o = out, el = ev.el; gpuFillAsk(o.field.g, o.field.N, ms => { o.fill = fillFrom(ms, slitCut(cb.ev)); if (o.fill > FILL_FULL) notes.full.add(el); }); }
        }
        if (outKey) stepSet(outKey, out, out.field);
      }
      if (out.fill > FILL_FULL && ev.el) notes.full.add(ev.el);
      if (out.clipped && ev.el) notes.clipped.add(ev.el);
      if (out.steep && ev.el) notes.steep.add(ev.el);
      if (out.coarse && ev.el) notes.coarse.add(ev.el);
      if (out.polErr) notes.polErr = Math.max(notes.polErr || 0, out.polErr);
      if (eng === '2d' && polEl(c) && beams[c].w < 1e-3 * job.root * (beams[c].cutQ ?? 1) && (out.field.g ? (yield* cardPre(out.field)).S : popStats2(out.field)).power < 1e-12 * job.root) return null;
      const ab = out.abcd || { x: [ev.A, ev.C, ev.D], y: [ev.A, ev.C, ev.D] }, wEnd = Fend.ax ? Math.max(popW(Fend.ax.z, Fend.ax.zR, Fend.lam0 / Fend.n), popW(Fend.ay.z, Fend.ay.zR, Fend.lam0 / Fend.n)) : popW(Fend.z, Fend.zR, Fend.lam0 / Fend.n);
      return ({ i: c, F: out.field, opens: opensOn(sg.opens, b.len3 || b.len, ab, openOf(cb.ev, wEnd), ev.n2), edged: sg.edged || (out.clipped && !(cb.ev && cb.ev.surf && cb.ev.surf.maskFn)), fk: outKey, root: job.root, clipped: out.clipped, repr: sg.repr, decision: out.decision, boost: job.boost, mode: job.mode, mn: job.mn, tag: job.tag });
    };
    const outs = card ? yield* together(ch.map(onward)) : [];
    if (!card) for (const c of ch) outs.push(yield* onward(c));
    for (const o of outs) if (o) sent.push(o);
  };
  // On the card the tree's branches go on side by side, and whatever they ask to read is read together: each waits for
  // the card once a surface whatever the number of branches. Their segments are put back in the order the processor
  // makes them (depth first, the strongest branch first).
  // A source whose tree may outgrow its cap goes one branch at a time, on the processor and on the card alike, the
  // strongest there is next, so that what the cap leaves out is its weakest light: for a screen or a detector, the weakest
  // that comes to it (by the branches' own strength the cap could be spent before any got there). (Its loops may send light on twice:
  // a broad line's part that coheres with nothing.)
  const looped = new Set(loops.map(L => beams[L.path[0]].src));
  const mayCut = src => {
    const n = [...nBeams].filter(([k]) => k === src || k.startsWith(src + '|f')).map(([, v]) => v), twice = looped.has(src) ? 2 : 1;
    return Math.max(0, ...n) * twice > capOf(src) || n.reduce((a, v) => a + v, 0) * twice > allOf(src);
  };
  const byStrongest = function* (jobs) {
    const w = job => (comes ? comesTo(job.i).best : beams[job.i].w) * (job.boost || 1), first = (a, b) => w(b) - w(a) || before(a.key, b.key);
    const open = jobs.slice();
    while (open.length) {
      open.sort(first);
      // (no more are kept waiting than the cap has room for: each holds a field)
      const kept = new Map(), room = Math.max(1, allOf(beams[open[0].i].src) - (count[allKey(open[0])] || 0));
      for (let n = 0; n < open.length; n++) {
        const k = capKey(open[n]), had = kept.get(k) || 0;
        if (n < room && had < Math.max(1, capOf(beams[open[n].i].src) - (count[k] || 0))) kept.set(k, had + 1); else leaveOut(open.splice(n--, 1)[0]);
      }
      const job = open.shift(), sent = [];
      yield* runJob(job, sent);
      sent.reverse().forEach((c, n) => { c.key = job.key.concat(n); if (!repeats.has(c.i)) open.push(c); });
    }
  };
  const before = (a, b) => { for (let k = 0; k < Math.min(a.length, b.length); k++) if (a[k] !== b[k]) return a[k] - b[k]; return a.length - b.length; };
  todo.reverse().forEach((job, r) => { job.key = [r]; });
  // Many sources' trees hold their fields at once, each as many as its cap: past RUN_HOLD they are worked out some sources at
  // a time, each lot drawn and its fields let go before the next. Only where the drawing is all that is wanted of the run
  // (opts.light, and on the card, whose buffers no one reads after)
  const holds = src => (engine.get(src) === '2d' ? [...nBeams].filter(([k]) => k === src || k.startsWith(src + '|f')).reduce((a, [, n]) => a + Math.min(n, capOf(src)), 0) * srcModes(bySrc.get(src)).length * 32 * popGridOf(bySrc.get(src), '2d') ** 2 : 0);
  const lots = [];
  { const at = new Map(); let lot = null, held = 0;
    for (const job of todo) {
      const src = beams[job.i].src;
      // (light of one launch out of two fibre tips, two sources here, is drawn together where it meets: one lot)
      const to = at.get(src) || at.get(beams[job.i].coh);
      if (!to) { const h = holds(src); if (!lot || (opts.draw && (card || opts.light) && held + h > RUN_HOLD)) { lots.push(lot = []); held = 0; } held += h; }
      at.set(src, to || lot); at.set(beams[job.i].coh, to || lot);
      (to || lot).push(job);
    } }
  const runTrees = function* (roots) {
    const small = roots.filter(job => !mayCut(beams[job.i].src)), big = new Map();
    for (const job of roots) if (mayCut(beams[job.i].src)) { const k = beams[job.i].src + '|m' + (job.mode || 0); if (!big.has(k)) big.set(k, []); big.get(k).push(job); }
    if (card) {
      const running = [], go = job => { const sent = []; running.push({ g: runJob(job, sent), job, sent, val: undefined, wait: null }); };
      small.forEach(go);
      while (running.length) {
        const parked = [];
        for (let k = 0; k < running.length; k++) {
          const R = running[k];
          let r = R.g.next(R.val);
          R.val = undefined;
          while (!r.done && !(r.value && typeof r.value.then === 'function')) r = R.g.next();
          if (!r.done) { R.wait = r.value; parked.push(R); continue; }
          running.splice(k--, 1);
          // (the branch pushed last is the one the processor takes first)
          R.sent.slice().reverse().forEach((c, n) => { c.key = R.job.key.concat(n); go(c); });
        }
        if (parked.length) { const got = yield Promise.all(parked.map(R => R.wait)); parked.forEach((R, n) => { R.val = got[n]; }); }
      }
      // (the time is the run's so far, the waits for the card in it, as one branch at a time counts it)
      busy = performance.now() - tRun; t0 = performance.now();
    } else {
      const stack = small.reverse();
      while (stack.length) {
        const job = stack.pop(), sent = [];
        yield* runJob(job, sent);
        sent.forEach((c, n) => { c.key = job.key.concat(sent.length - 1 - n); });
        stack.push(...sent);
      }
    }
    for (const jobs of big.values()) yield* byStrongest(jobs);
  };
  const drawLot = function* (segs) {
    // branches that run together add as fields, so they are drawn as one
    const items = popGroups(segs);
    at.draw += items.length;
    // (on the card: every group's cuts asked for, and read back together)
    // (and, with them, the power of each beam that meets others: what a slice is drawn against, popGroupCut)
    if (card) {
      for (const item of items) popSlicesAhead([item], opts.per);
      yield* together([...items.flatMap(g => (g.members.length > 1 ? g.members.filter(m => m.F0.g).map(m => cardPre(m.F0)) : [])), (function* () { yield gpuCuts(); })()]);
    }
    for (const item of items) {
      // (slices kept from a run of the same light are drawn as they are: see popSliceCache)
      const sk = sliceKey(item, opts.per), kept = sk ? sliceGet(sk) : undefined;
      if (kept) popSliceDraw(item, kept.ts.slice(), kept.Ys.slice(), kept.lin.slice(), kept.gs.slice(), kept.Yi.slice(), kept.top, kept.pw.slice());
      else {
        popSlices([item], opts.per);
        const D = item.lead.draw;
        if (sk && D) sliceSet(sk, { ts: D.ts.slice(), Ys: D.Ys.slice(), Yi: D.Yi.slice(), lin: D.lin.slice(), gs: D.gs.slice(), pw: D.pw.slice(), top: D.top });
      }
      at.drawn++;
      busy += performance.now() - t0; yield; t0 = performance.now();
    }
  };
  const slimLot = lot => { for (const sg of lot) if (sg.F0 && (sg.F0.g || sg.F0.re2)) { const o = fieldSlim(sg.F0); delete o.g; sg.F0 = o; sg.leg = null; } };
  for (const lot of lots) {
    const from = segs.length;
    yield* runTrees(lot);
    if (!opts.draw) continue;
    const got = segs.slice(from).sort((a, b) => before(a.key, b.key));
    yield* drawLot(got);
    // (the card's buffers are the run's alone: the legs are left without their samples, as a sweep's steps are)
    if (card || lots.length > 1) slimLot(got);
    if (card && lots.length > 1) gpuFree();
  }
  segs.sort((a, b) => before(a.key, b.key));
  // a loop the run never came to: why, for its card (engines/cavity.js cavNone)
  if (!opts.paraxial && !opts.keep) for (const L of loops) if (!notes.cavities.includes(L.canon)) cavNone.set(L.canon, { trace: lastTrace, why: cut.has(beams[L.path[0]].src) ? 'many' : 'faint' });
  busy += performance.now() - t0;
  if (card) return { segs, notes, ms: busy, slim: true, card: { reads: gpuReads(), waited: gpuWaited() } };
  return { segs, notes, ms: busy, ...(opts.draw && lots.length > 1 ? { slim: true } : {}) };
}


/* ---------- Where branches meet: fields that add ----------
   Branches of one beam tree share a source, a wavelength and a polarisation launch, so
   where they overlap their fields add. A branch's field is its spatial profile, which has
   unit power and every propagation phase in it, times its Jones vector from the tracer,
   which carries each reflection and transmission with its phase. The tracer works in
   e^{+ikL} and the field in e^{-ikz}, so the Jones vector enters conjugated. */
export const popJ = b => { const g = b.par ? -1 : 1; return [b.J[0], -b.J[1], g * b.J[2], -g * b.J[3]]; };   // conjugated s and p, p with its parity
const popWJ = b => b.J[0] ** 2 + b.J[1] ** 2 + b.J[2] ** 2 + b.J[3] ** 2;
/* A 2D segment's field already holds its polarisation and amplitude; a round one's holds a
   profile of unit power, and its Jones vector is applied when fields are added */
const segVec = sg => !!(sg && sg.F0 && sg.F0.re2);
export const segW = sg => segVec(sg) ? 1 : popWJ(sg.b);
/* A cut's value at x as [s re, s im, p re, p im] with p's parity sign, from its own two
   components or from its scalar profile and a Jones vector */
export function cutVec(c, x, J, par) {
  const [er, ei] = popCutAt(c, x);
  if (!c.re2) { const [a, b, c2, d] = J; return [er * a - ei * b, er * b + ei * a, er * c2 - ei * d, er * d + ei * c2]; }
  const [pr, pi] = popCutAt({ x: c.x, re: c.re2, im: c.im2, sym: c.sym, b: c.b }, x), g = par ? -1 : 1;
  return [er, ei, g * pr, g * pi];
}
/* The same four numbers written into o, nothing made on the way: a drawn slice asks for them at every row of every
   member, three times over where fringes are weighed. The sums are cutVec's own, in its order (the tests hold the two
   equal to the last bit). */
const cutPair = [0, 0];
function cutAtTo(c, re, im, x) {
  const xs = c.x, n = xs.length, q = c.sym ? Math.abs(x) : x;
  let ur = 0, ui = 0;
  if (q <= xs[0]) { if (c.sym) { ur = re[0]; ui = im[0]; } else { cutPair[0] = 0; cutPair[1] = 0; return; } }
  else if (q < xs[n - 1]) {
    // (the samples either side: where the last reading of this cut found them, if it is still there, as it is from
    // one row to the next and for the readings a hair either side of a row; else looked for, and the same pair found)
    let lo = c.seat | 0, hi = lo + 1;
    if (!(hi < n && xs[lo] <= q && q < xs[hi])) {
      lo = 0; hi = n - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= q) lo = mid; else hi = mid; }
      c.seat = lo;
    }
    const t = (q - xs[lo]) / (xs[hi] - xs[lo]);
    ur = re[lo] + (re[hi] - re[lo]) * t; ui = im[lo] + (im[hi] - im[lo]) * t;
  } else { cutPair[0] = 0; cutPair[1] = 0; return; }
  // (a plane-referenced cut has no phase to put back: the cosine is 1 and the sine 0, and the products are the field)
  if (c.b === 0) { cutPair[0] = ur; cutPair[1] = ui; return; }
  const ph = c.b * x * x, cs = Math.cos(ph), sn = Math.sin(ph);
  cutPair[0] = ur * cs - ui * sn; cutPair[1] = ur * sn + ui * cs;
}
/* A cut's field at x before its sphere's phase is put back, into cutPair: [ur, ui], and whether x is inside the cut.
   cutAtTo's reading, less its last step: a drawn slice puts that phase back together with the member's path to the row,
   one sine and cosine for the two. */
function cutRawTo(c, re, im, x) {
  const xs = c.x, n = xs.length, q = c.sym ? Math.abs(x) : x;
  if (q <= xs[0]) { if (c.sym) { cutPair[0] = re[0]; cutPair[1] = im[0]; return true; } cutPair[0] = 0; cutPair[1] = 0; return false; }
  if (!(q < xs[n - 1])) { cutPair[0] = 0; cutPair[1] = 0; return false; }
  let lo = c.seat | 0, hi = lo + 1;
  if (!(hi < n && xs[lo] <= q && q < xs[hi])) {
    lo = 0; hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= q) lo = mid; else hi = mid; }
    c.seat = lo;
  }
  const t = (q - xs[lo]) / (xs[hi] - xs[lo]);
  cutPair[0] = re[lo] + (re[hi] - re[lo]) * t; cutPair[1] = im[lo] + (im[hi] - im[lo]) * t;
  return true;
}
export function cutVecTo(c, x, J, par, o) {
  cutAtTo(c, c.re, c.im, x);
  const er = cutPair[0], ei = cutPair[1];
  if (!c.re2) { const a = J[0], b = J[1], c2 = J[2], d = J[3]; o[0] = er * a - ei * b; o[1] = er * b + ei * a; o[2] = er * c2 - ei * d; o[3] = er * d + ei * c2; return o; }
  cutAtTo(c, c.re2, c.im2, x);
  const g = par ? -1 : 1;
  o[0] = er; o[1] = ei; o[2] = g * cutPair[0]; o[3] = g * cutPair[1];
  return o;
}
const POP_GROUP_ANGLE = 0.02;                                 // rad: beams closer than this in direction may overlap

/* Branches that run together on the bench: same tree, nearly the same direction, and
   starting close enough, side to side and along, to overlap */
export function popGroups(segs) {
  const n = segs.length, parent = segs.map((_, i) => i);
  const find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
  const wAt = sg => sg.eng === '2d' ? Math.max(popW(sg.F0.ax.z, sg.F0.ax.zR, sg.F0.lam0 / sg.F0.n), popW(sg.F0.ay.z, sg.F0.ay.zR, sg.F0.lam0 / sg.F0.n))
    : popW(sg.F0.z, sg.F0.zR, sg.F0.lam0 / sg.F0.n);
  const w = segs.map(wAt);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = segs[i].b, b = segs[j].b;
    if (segs[i].coh !== segs[j].coh || a.bench !== b.bench) continue;
    if (a.dx * b.dx + a.dy * b.dy < Math.cos(POP_GROUP_ANGLE)) continue;
    const ox = b.x0 - a.x0, oy = b.y0 - a.y0;
    const side = Math.abs(-a.dy * ox + a.dx * oy), along = Math.abs(a.dx * ox + a.dy * oy);
    if (side > 2 * (w[i] + w[j]) + 1e-6) continue;
    // (within a millimetre, or a twentieth of their length; never as far as half the shorter, so short
    // segments end to end, as through a graded glass, stay apart)
    if (along > Math.max(Math.min(1, 0.5 * Math.min(a.len, b.len)), 0.05 * Math.min(a.len, b.len))) continue;
    parent[find(i)] = find(j);
  }
  const groups = new Map();
  segs.forEach((sg, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(sg); });
  return [...groups.values()].map(members => ({
    members, lead: members.reduce((x, y) => popWJ(y.b) > popWJ(x.b) || (popWJ(y.b) === popWJ(x.b) && y.b.len > x.b.len) ? y : x),     // the tracer's power, either engine (of two alike the longer: one may end where it begins, at a mount beside the light)
  }));
}

/* A complex cut's value at x: its residual interpolated, and its reference put back exactly */
function popCutAt(c, x) {
  const xs = c.x, n = xs.length, q = c.sym ? Math.abs(x) : x;
  let ur = 0, ui = 0;
  if (q <= xs[0]) { if (c.sym) { ur = c.re[0]; ui = c.im[0]; } else return [0, 0]; }
  else if (q < xs[n - 1]) {
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= q) lo = mid; else hi = mid; }
    const t = (q - xs[lo]) / (xs[hi] - xs[lo]);
    ur = c.re[lo] + (c.re[hi] - c.re[lo]) * t; ui = c.im[lo] + (c.im[hi] - c.im[lo]) * t;
  } else return [0, 0];
  const ph = c.b * x * x, cs = Math.cos(ph), sn = Math.sin(ph);
  return [ur * cs - ui * sn, ur * sn + ui * cs];
}

/* Half-width of a complex cut that holds 99.5% of its light, about its middle (a round
   field's cut is its radius), found between samples */
function popCutExtent(c) {
  const xs = c.x, n = xs.length, I = i => c.re[i] ** 2 + c.im[i] ** 2 + (c.re2 ? c.re2[i] ** 2 + c.im2[i] ** 2 : 0);
  let tot = 0;
  for (let i = 0; i < n; i++) tot += I(i);
  if (!(tot > 0)) return 0;
  if (c.sym) {
    let acc = 0;
    for (let i = 0; i < n; i++) {
      const v = I(i);
      if (acc + v >= 0.995 * tot) return Math.abs(xs[i - 1 >= 0 ? i - 1 : 0] + (xs[i] - xs[i - 1 >= 0 ? i - 1 : 0]) * (0.995 * tot - acc) / (v || 1));
      acc += v;
    }
    return Math.abs(xs[n - 1]);
  }
  const m0 = n >> 1, dx = n > 1 ? xs[1] - xs[0] : 0;
  let acc = I(m0);
  for (let m = 1; m < m0; m++) {
    const add = I(m0 - m) + (m0 + m < n ? I(m0 + m) : 0);
    if (acc + add >= 0.995 * tot) return (m - 1 + (0.995 * tot - acc) / (add || 1)) * dx;
    acc += add;
  }
  return m0 * dx;
}

/* The cuts popGroupCut will ask of each member for these distances along the lead, told to the members' legs first
   (popLeg2's cutAhead): where along each, as popGroupCut works it out */
export function popGroupAhead(item, ts) {
  const L = item.lead.b;
  for (const m of item.members) {
    if (!m.leg.cutAhead) continue;
    const b = m.b, tms = [];
    for (const t of ts) {
      const Px = L.x0 + L.dx * t, Py = L.y0 + L.dy * t, ox = Px - b.x0, oy = Py - b.y0, tm = ox * b.dx + oy * b.dy;
      if (tm < -1e-9 || tm > b.len + 1e-9) continue;
      tms.push(clamp(tm, 0, b.len));
    }
    if (tms.length) m.leg.cutAhead(tms);
  }
}
/* The cut through a group at distance t along its lead: every member's field, in the
   lead's frame, with its Jones vector, added. gain is the power the sum carries, and top the irradiance its slice is
   drawn against: the brightest of the light that carries real power (REAL_SHARE of the group's). A stray reflection
   brought to a focus among a wide beam is far brighter there than the beam, with a thousandth of its light: drawn
   against that, the whole beam went dark at the stray's focus. It is all still in the sum, its focus drawn as bright as
   the slice goes. */
const REAL_SHARE = 0.05;
/* the power a segment's field carries as it starts, stops and rims on its way counted (the tracer's own figure is of the
   beam's axis, and a ghost wider than its lens has lost most of that); on the card, from the sums read back with its cuts */
const segPowers = new WeakMap();
function segPower(sg) {
  let p = segPowers.get(sg);
  if (p === undefined) {
    const F = sg.F0;
    try { p = (F.g ? F.gpre.S : sg.eng === '2d' ? popStats2(F) : popStats(F)).power * segW(sg); } catch (err) { /* no samples left to add up */ }
    segPowers.set(sg, p = p >= 0 ? p : popWJ(sg.b) * (sg.boost || 1));       // (a cavity's build-up is in the samples)
  }
  return p;
}
export function popGroupCut(item, t) {
  const cuts = new Map(), C = groupCut(item, t, cuts), max = I => I.reduce((a, v) => (v > a ? v : a), 0);
  const all = [...cuts.keys()], wAll = all.reduce((a, m) => a + segPower(m), 0), real = all.filter(m => segPower(m) >= REAL_SHARE * wAll);
  C.top = max(C.I);
  if (!real.length || real.length === all.length) return C;
  const peak = m => { const c = cuts.get(m), v = !!c.re2; let p = 0; for (let i = 0; i < c.re.length; i++) p = Math.max(p, c.re[i] ** 2 + c.im[i] ** 2 + (v ? c.re2[i] ** 2 + c.im2[i] ** 2 : 0)); return v ? p : p * popWJ(m.b); };
  const P = Math.max(...real.map(peak));
  // (only where a weak one is bright enough to matter: its field adds, so a ten-thousandth of the irradiance is 2% of the peak)
  if (all.some(m => !real.includes(m) && peak(m) > 1e-4 * P)) C.top = Math.min(C.top, max(groupCut({ lead: item.lead, members: real }, t, cuts).I) || Infinity);
  return C;
}
export const turnedJ = (J, a) => { const c = Math.cos(a), s = Math.sin(a); return [J[0] * c - J[1] * s, J[0] * s + J[1] * c, J[2] * c - J[3] * s, J[2] * s + J[3] * c]; };
/* a cut whose field holds its own polarisation (segVec), turned; a round one's Jones vector is turned instead */
function turnCut(k, a) {
  if (!k.re2) return k;
  const c = Math.cos(a), s = Math.sin(a), of = (re, im) => [re.map((v, i) => v * c - im[i] * s), re.map((v, i) => v * s + im[i] * c)], [re, im] = of(k.re, k.im), [re2, im2] = of(k.re2, k.im2);
  return Object.assign({}, k, { re, im, re2, im2 });
}
function groupCut(item, t, cuts) {
  const L = item.lead.b, exLx = -L.dy, exLy = L.dx;
  const Px = L.x0 + L.dx * t, Py = L.y0 + L.dy * t;
  const parts = [];
  let Yg = 0, wMax = 0;
  for (const m of item.members) {
    const b = m.b, ox = Px - b.x0, oy = Py - b.y0;
    const tm = ox * b.dx + oy * b.dy;
    if (tm < -1e-9 || tm > b.len + 1e-9) continue;
    const c = cuts.get(m) || m.leg.cutC(clamp(tm, 0, b.len));
    cuts.set(m, c);
    // (an offset seen at a moment, engines/travel.js: its phase is given at the beam's end, and here the light is that much
    // earlier on its way)
    const turns = turnAt(b, tm);
    const x0 = -b.dy * ox + b.dx * oy, cx = exLx * -b.dy + exLy * b.dx, cz = exLx * b.dx + exLy * b.dy;
    const reach = Math.abs(x0) + Math.max(2.5 * c.w, 1.3 * popCutExtent(c));
    parts.push({ c: turns ? turnCut(c, turns) : c, x0, cx, cz, reach, dz: b.dx * L.dx + b.dy * L.dy, J: turns ? turnedJ(popJ(b), turns) : popJ(b), par: b.par, wJ: popWJ(b) * (m.boost || 1), kn: c.k, L: (b.gpl || 0) + (b.ng || b.n) * tm + lagOf(m.src) });
    // as wide as the light really is: after a mask or an edge the pilot is an embedded
    // Gaussian, narrower than the light by its M, and drawing to its width cut the light off
    Yg = Math.max(Yg, reach); wMax = Math.max(wMax, c.w);
  }
  const M = 2 * POP_ROWS, x = new Float64Array(M), I = new Float64Array(M);
  if (!parts.length) return { x, I, sym: false, w: 1, half: 1, gain: 0 };
  Yg = Math.min(Yg, Math.max(...parts.map(p => p.c.half)));
  // Where the samples go across the slice. Evenly, unless a member carrying real power (a twentieth of the group's) is
  // much narrower than the widest: a focus a micron wide beside stray light millimetres wide had two samples on it,
  // and was drawn as one row of the picture, a bar across the bench. Then half the samples go evenly over the
  // narrowest such member's own reach (Yin) and a quarter each side over the rest, and the picture's rows follow them
  // (popSlices). Yin at half of Yg is the even spacing itself.
  const wAll = parts.reduce((a, p) => a + p.wJ, 0);
  let Yin = 0.5 * Yg;
  for (const p of parts) if (p.wJ >= REAL_SHARE * wAll) Yin = Math.min(Yin, p.reach);
  const even = Yin === 0.5 * Yg, dys = even ? null : new Float64Array(M);
  // a laser with a line of its own: the members add as its incoherent parts (cohModes)
  const cm = cohModes(item.lead.src, parts.map(p => p.L)), vs = cm ? parts.map(() => [0, 0, 0, 0]) : null;
  // (the rows in the WebAssembly kernels where they are in: the same steps in the same order, field-wasm.js)
  const WK = fieldWasm(), got = WK && WK.groupRows(parts, M, Yg, Yin, even, cm);
  if (got) return { x: got.x, I: got.I, sym: false, w: wMax, half: Yg, gain: got.sumI > 0 ? got.sumC / got.sumI * wAll : 0, inner: even ? 0 : Yin, dys: got.dys };
  // Two members whose fringes are finer than the drawing resolves add as powers, their average,
  // not as fields: each slice would catch the fringes at a different phase and draw the beam
  // ragged. That is a beam and its return from a mirror (fringes half a wavelength apart along
  // the beam: the close-up shows that standing wave), and light of very different curvature
  // (a returned beam and light that went round a lens: rings a few microns apart). Members
  // whose fringes the rows resolve keep adding as fields, so an interferometer's still show.
  const n = parts.length, along = parts.map(p => p.dz);
  let dyRow = 2 * Yg / M;
  // each member's own phase slope across the rows, from its smooth field a hair either side: the turn from one
  // reading to the other (the angle of one times the other's conjugate) and the turn of the sphere's phase between
  // them, of the stronger polarisation where the member carries two fields
  let hRow = 1e-3 * dyRow;
  const rowSC = [0, 0];
  const slope = (p, y) => {
    const c = p.c, xa = p.x0 + (y - hRow) * p.cx, xb = p.x0 + (y + hRow) * p.cx;
    let ar, ai, br, bi;
    const inA = cutRawTo(c, c.re, c.im, xa); ar = cutPair[0]; ai = cutPair[1];
    const inB = cutRawTo(c, c.re, c.im, xb); br = cutPair[0]; bi = cutPair[1];
    if (c.re2) {
      cutRawTo(c, c.re2, c.im2, xa);
      const pr = cutPair[0], pi = cutPair[1];
      if (pr * pr + pi * pi > ar * ar + ai * ai) { ar = pr; ai = pi; cutRawTo(c, c.re2, c.im2, xb); br = cutPair[0]; bi = cutPair[1]; }
    }
    let d = 0;
    if (inA && inB && (ar !== 0 || ai !== 0) && (br !== 0 || bi !== 0)) {
      d = Math.atan2(bi * ar - br * ai, br * ar + bi * ai) + c.b * (xb - xa) * (xb + xa);
      d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
    }
    return d / (2 * hRow) - p.kn * p.cz;
  };
  const pairV = n > 1 ? new Float64Array(n * n) : null, W = parts.map(() => [0, 0, 0, 0]);
  // which pairs run opposite ways (their fringes never resolved), and so which members' slopes are asked for at all:
  // a beam and its return alone need none
  const opp = pairV ? new Uint8Array(n * n) : null, need = pairV ? new Uint8Array(n) : null, g = pairV ? new Float64Array(n) : null;
  if (pairV) for (let q = 0; q < n; q++) for (let r = q + 1; r < n; r++) {
    const o = along[q] * along[r] < 0.5 && Math.abs(along[q] - along[r]) > 0.5;
    opp[q * n + r] = o ? 1 : 0;
    if (!o) { need[q] = 1; need[r] = 1; }
  }
  // |sum|^2 with each cross term weighted by how well it is resolved
  const field = (k) => {
    let v = 0;
    for (let q = 0; q < n; q++) {
      const a = k ? k[q] : 1, wq = W[q];
      v += a * a * (wq[0] * wq[0] + wq[1] * wq[1] + wq[2] * wq[2] + wq[3] * wq[3]);
      for (let r = q + 1; r < n; r++) {
        const V = pairV ? pairV[q * n + r] : 1;
        if (!V) continue;
        const b = k ? k[r] : 1, wr = W[r];
        v += 2 * a * b * V * (wq[0] * wr[0] + wq[1] * wr[1] + wq[2] * wr[2] + wq[3] * wr[3]);
      }
    }
    return v;
  };
  let sumC = 0, sumI = 0;
  for (let i = 0; i < M; i++) {
    let y = ((i + 0.5) / M * 2 - 1) * Yg;
    if (!even) {
      // (a quarter of the samples from -Yg to -Yin, half from -Yin to Yin, a quarter from Yin to Yg, each at its cell's middle)
      const q4 = M / 4, f = i < q4 ? (i + 0.5) / q4 : i < 3 * q4 ? (i - q4 + 0.5) / (2 * q4) : (i - 3 * q4 + 0.5) / q4;
      y = i < q4 ? -Yg + f * (Yg - Yin) : i < 3 * q4 ? -Yin + f * 2 * Yin : Yin + f * (Yg - Yin);
      dyRow = i < q4 || i >= 3 * q4 ? (Yg - Yin) / q4 : 2 * Yin / (2 * q4);
      hRow = 1e-3 * dyRow; dys[i] = dyRow;
    }
    x[i] = y;
    let inc = 0;
    for (let q = 0; q < n; q++) {
      const p = parts[q];
      // the member's field at this row: its cut read where the row meets it, turned by the cut's own sphere and by the
      // member's path to the row together, then through its Jones vector (or its two fields as they are)
      const c = p.c, xq = p.x0 + y * p.cx, w = W[q];
      const ins = cutRawTo(c, c.re, c.im, xq), ur = cutPair[0], ui = cutPair[1];
      if (!ins) { w[0] = 0; w[1] = 0; w[2] = 0; w[3] = 0; }
      else {
        sinCosTo(c.b * xq * xq - p.kn * y * p.cz, rowSC);
        const sn = rowSC[0], cs = rowSC[1], er = ur * cs - ui * sn, ei = ur * sn + ui * cs;
        if (!c.re2) { const J = p.J; w[0] = er * J[0] - ei * J[1]; w[1] = er * J[1] + ei * J[0]; w[2] = er * J[2] - ei * J[3]; w[3] = er * J[3] + ei * J[2]; }
        else {
          cutRawTo(c, c.re2, c.im2, xq);
          const pr = cutPair[0], pi = cutPair[1], gp = p.par ? -1 : 1;
          w[0] = er; w[1] = ei; w[2] = gp * (pr * cs - pi * sn); w[3] = gp * (pr * sn + pi * cs);
        }
      }
      if (vs) { const u = vs[q]; u[0] = w[0]; u[1] = w[1]; u[2] = w[2]; u[3] = w[3]; }
      inc += w[0] * w[0] + w[1] * w[1] + w[2] * w[2] + w[3] * w[3];
    }
    // how well each pair's fringes are resolved here: 1 down to a quarter turn a row, 0 from a half
    if (pairV) {
      for (let q = 0; q < n; q++) if (need[q]) g[q] = slope(parts[q], y);
      for (let q = 0; q < n; q++) for (let r = q + 1; r < n; r++) {
        if (opp[q * n + r]) { pairV[q * n + r] = 0; continue; }
        const f = Math.abs(g[q] - g[r]) * dyRow;
        pairV[q * n + r] = clamp(2 - f / (Math.PI / 4), 0, 1);
      }
    }
    I[i] = cm ? cm.reduce((s, c) => s + field(c), 0) : field(null);
    sumC += I[i] * (even ? 1 : dyRow); sumI += inc * (even ? 1 : dyRow);
  }
  const wSum = parts.reduce((s, p) => s + p.wJ, 0);
  return { x, I, sym: false, w: wMax, half: Yg, gain: sumI > 0 ? sumC / sumI * wSum : 0, inner: even ? 0 : Yin, dys };
}


