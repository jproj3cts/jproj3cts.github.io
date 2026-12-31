import { CLOCK, viewTime } from '../state/clock.js';
import { shownBeams } from '../engines/travel.js';
import { TEST_MODE } from '../../../shared/core/runtime.js';
import { clamp } from '../../../shared/core/limits.js';
import { accuracy, floorFollows, popFollows } from '../state/accuracy.js';
import { finerHint, steepHint } from './accuracy.js';
import { applyAccuracy } from './panel-cavity.js';
import { m2Of } from '../core/pulses.js';
import { isHigherMode, srcModes } from '../core/beams-hom.js';
import { V, project } from '../state/project.js';
import { fieldDec, getEl, lightMode, lightOf } from '../state/elements.js';
import { popSliceImage } from '../engines/volume.js';
import { exporting, lastTrace, lastTraceKey, traceKeyNow } from '../engines/trace.js';
import { MODS } from '../core/modulators.js';
import { DPR, H, W, clipSegPlanes, ctx, glowA, glowOp, lightLayer, requestRender, segPlanes, sx, sy } from './render.js';
import { benchFrame, fieldFrames, fieldHeld, playing, showActivityNow, sweepJob, sweepVol } from './sweeps.js';
import { syncPanel } from './panel.js';
import { h } from '../../../shared/ui/dom.js';
import {
  POP_MAX_SEGS, POP_MAX_SEGS_2D, POP_ROWS, runLeftOut, popKeyOf, popPerFor, popRoundEv, popRunGen, popSources,
  popState, runSaid
} from '../engines/beam-tree.js';
import { changed, toast } from './actions.js';
import { checkpoint } from './tabs.js';
import { hooks } from '../core/hooks.js';
import { TW, fieldWorker, fw2Ok, fwDrop, fwFieldsDrop, fwGiveUp, fwMismatch, fwProject, fwRequest, fwUnpackRun, midDrag } from '../page/workers.js';
import { faceAsked, faceFieldGen, fieldAsked, popScreenState } from '../engines/pd-cavity.js';
import { popScreenPrep } from '../engines/diffraction.js';
import { fieldCardArg, fieldCardNote } from './field-card.js';
import { setProp } from './say.js';

/* ---------- A heavy field, said before it is worked out ----------
   What a field run will cost, from what the tracer made: the Gaussian segments each source's
   field will carry (as popRunGen counts them), on its grid, round or 2D. The time per segment
   was measured (round about 10 ms + 7.5e-5 N^2, 2D about 40 ms + 1.7e-3 N^2) and is scaled by
   how fast this computer turned out to be on the runs it has finished. Past HEAVY_MS the bench
   says so, and offers what would lighten it. */
export const HEAVY_MS = 8000;
const fieldSpeed = { f: 1 };                    // measured over estimated, on this computer
/* keep: only these of the beams (a part's own run: popScreenPrep) */
export function fieldCost(beams, srcs, keep) {
  const by = new Map(srcs.map(e => [e.id, { el: e, n: 0, ghost: 0, twoD: e.popModel === '2d' || m2Of(e) > 1 || isHigherMode(e), root: 0 }]));
  const ghostAt = new Uint8Array(beams.length);
  beams.forEach((b, i) => {
    const S = by.get(b.src);
    if (!S) return;
    ghostAt[i] = (b.ev && b.ev.ghost) || (b.parent >= 0 && ghostAt[b.parent]) ? 1 : 0;
    if (!popRoundEv(b.ev, b.nm)) S.twoD = true;
    if (b.parent < 0) S.root = Math.max(S.root, b.w || 1);
  });
  beams.forEach((b, i) => {
    const S = by.get(b.src);
    if (!S || (keep && !keep.has(i)) || (b.parent >= 0 && b.w < (S.twoD ? 1e-3 : 1e-4) * (S.root || 1) * (b.cutQ ?? 1))) return;
    S.n++; if (ghostAt[i]) S.ghost++;
  });
  let ms = 0, segs = 0, ghost = 0, worst = null;
  for (const S of by.values()) {
    const N = S.el.popN || 256, n = Math.min(S.n, S.twoD ? POP_MAX_SEGS_2D : POP_MAX_SEGS);
    const per = S.twoD ? 40 + 1.7e-3 * N * N : 10 + 7.5e-5 * N * N;
    S.ms = n * per * Math.max(1, srcModes(S.el).length);
    // the main path is worked out whatever happens; weak reflections fill what the cap leaves
    ms += S.ms; segs += n; ghost += clamp(n - (S.n - S.ghost), 0, S.ghost);
    if (!worst || S.ms > worst.ms) worst = S;
  }
  return { ms: ms * fieldSpeed.f, raw: ms, segs, ghost, worst };
}
/* The whole wait for the bench's field: its own run, and one more for each part whose field is asked for beside it, done
   one after another: a fibre tip, a horn or a detector being read, and each screen open on its field (its Strehl ratio's
   ideal another, where there is no second worker for it). seen: the parts counted already for this field, some of them
   done by now, still part of the wait it was said to be. */
export function fieldWork(beams, srcs, seen) {
  const est = fieldCost(beams, srcs), on = new Set(popScreenState.jobs.keys()), of = new Set([...(seen || []), ...fieldAsked(), ...on]), extra = [];
  let ms = est.ms;
  for (const id of of) {
    const el = getEl(id), J = el && popScreenPrep(el);
    if (!J) continue;
    extra.push(el);
    ms += fieldCost(beams, J.srcs, J.keep).ms * (el.type === 'screen' && !fw2Ok() ? 2 : 1);
  }
  return Object.assign(est, { own: est.ms, ms, extra, of });
}
/* (tests) the last run's time as learnt from */
export const fieldLast = { took: 0, raw: 0 };
function fieldSpeedLearn(took, raw) {
  Object.assign(fieldLast, { took, raw });
  if (!(raw > 500 && took > 0)) return;
  const r = clamp(took / raw, 0.2, 5);
  fieldSpeed.f = clamp(fieldSpeed.f * 0.6 + r * 0.4, 0.2, 5);
}
const heavy = { box: null, key: null, cut: null, go: new Set(), hidden: new Set(), of: null, ofKey: null, about: '' };
const aboutTime = ms => ms < 90000 ? 'about ' + Math.max(10, Math.round(ms / 5000) * 5) + ' s' : 'about ' + Math.round(ms / 60000) + ' min';
const listed = names => names.length > 2 ? names[0] + ' and ' + (names.length - 1) + ' other parts' : names.join(' and ');
/* What the field under way will cost, said if it is over the limit, reckoned again when another part's is asked for with it */
function heavySay(key, beams, srcs) {
  const est = fieldWork(beams, srcs, heavy.ofKey === key ? heavy.of : null);
  heavy.of = est.of; heavy.ofKey = key;
  if (est.ms > HEAVY_MS) heavyShow(key, est, false); else heavyHide();
  return est;
}
/* ... looked at as each frame and the activity bar are drawn: up until the bench's field and those asked for with it are in */
export function heavyLook() {
  // (another light chosen once the drag is over: come back to the field, the outline is drawn until this place's is in, not
  // the field of where the part stood before)
  if (popState.of && lightMode() !== 'field' && !midDrag()) popState.of.held = false;
  if (TEST_MODE) return;
  fieldLeft();
  if (heavy.key && !heavy.cut && popState.key === heavy.key && !popState.job && !popScreenState.jobs.size) heavyHide();
  const J = popState.job;
  if (J && J.key && heavy.ofKey === J.key && [...popScreenState.jobs.keys(), ...fieldAsked()].some(id => !heavy.of.has(id)) && popKeyOf(shownBeams(), popSources()) === J.key) heavySay(J.key, shownBeams(), popSources());
}
/* A field under way that the bench no longer asks for is let go, with what was said of it: another light chosen, its
   sources gone, or the bench put back to where the field on show is (it was said over the rays until the worker was done,
   and the box stayed for good). A drag's own (no key) goes on from place to place. */
function fieldLeft() {
  const J = popState.job, said = heavy.key && !heavy.cut, off = lightMode() !== 'field';
  if (!(J || said || off && popScreenState.jobs.size) || sweepJob || !lastTrace || !lastTrace.beams) return;
  if (off) fwFieldsDrop();
  else {
    const srcs = popSources(), key = srcs.length ? popKeyOf(shownBeams(), srcs) : null;
    if (key && (key !== popState.key || !(J && J.key && J.key !== key || said && heavy.key !== key))) return;
    if (J) fwDrop('bench');
  }
  clearTimeout(popState.timer); popState.timer = popState.job = null;
  if (said) heavyHide();
  requestRender();
}
/* what the box says of the time, for a window over the bench (Custom accuracy): nothing where no field is heavy */
export const heavySaid = () => (heavy.key && !heavy.cut ? heavy.about + ' in all' : '');
// shown while a heavy field is worked out; held: the page has no worker, so it waits to be asked
function heavyShow(key, est, held) {
  if (TEST_MODE) return;
  heavyBox(); heavy.cut = null;
  heavy.key = key;
  const S = est.worst, el = S && S.el, N = el ? el.popN : 0;
  const what = est.segs + ' beam segment' + (est.segs === 1 ? '' : 's') + (el ? ' on a ' + (S.twoD ? N + ' \u00d7 ' + N : N + '-point round') + ' grid' : '') +
    (est.ghost ? ', ' + est.ghost + ' of them from weak reflections' : '') + (est.extra.length ? ', and the field at ' + listed(est.extra.map(e => e.name)) + ' worked out too' : '');
  heavy.about = aboutTime(est.ms);
  const act = (label, fn) => h('button', { type: 'button', class: 'rt-btn', onclick: () => { fn(); } }, label);
  const acts = [];
  if (est.ghost && project.ghosts) acts.push(act('Stop following weak reflections', () => { checkpoint(); project.ghosts = false; changed(true); toast('Weak reflections are no longer followed'); }));
  // (a grid and a floor that follow the bench: the bench's accuracy, a step down; set by hand: the part's own)
  const down = accuracy() === 'fine' ? 'normal' : 'draft';
  if (accuracy() !== 'draft' && (el && popFollows(el) || est.segs > 12 && floorFollows())) acts.push(act(down === 'draft' ? 'Switch to Draft accuracy' : 'Switch to Normal accuracy', () => { applyAccuracy(down); toast('Accuracy: ' + (down === 'draft' ? 'Draft' : 'Normal')); }));
  else if (el && N >= 512) acts.push(act('Use ' + N / 2 + ' points', () => { checkpoint(); el.popN = N / 2; el.popSet = true; changed(true); toast(el.name + ': ' + N / 2 + ' grid points'); }));
  if (est.segs > 12 && project.minPower < 2 && !floorFollows()) {
    const f = +Math.min(2, project.minPower * 10).toPrecision(2);
    acts.push(act('Raise the power floor to ' + f + '%', () => { checkpoint(); project.minPower = f; changed(true); toast('Power floor ' + f + '%'); }));
  }
  if (held) acts.push(act('Work it out anyway', () => { heavy.go.add(key); heavyHide(); schedulePop(); }));
  else acts.push(act('Hide', () => { heavy.hidden.add(key); setProp(heavy.box, 'hidden', true); }));
  heavy.box.replaceChildren(
    h('p', null, h('b', null, (held ? 'This field would take ' : 'This field will take ') + heavy.about), ': ' + what + '.' + (held ? ' The page would be held up while it is worked out.' : '')),
    h('div', { class: 'rt-heavy-acts' }, ...acts));
  setProp(heavy.box, 'hidden', heavy.hidden.has(key));
}
function heavyHide() { if (heavy.box) setProp(heavy.box, 'hidden', true); heavy.key = heavy.cut = null; }
/* What the field on show leaves out where a source reached its cap (runLeftOut): "about 3% of Laser 1's light" for each, the
   most first, two named */
export const pctOut = v => (v < 0.0005 ? 'under 0.1%' : 'about ' + +(100 * v).toPrecision(2) + '%');
export function leftOutWords(cut) {
  const each = cut.slice().sort((a, b) => b[1] - a[1]).map(([id, v]) => pctOut(v) + ' of ' + ((getEl(id) || {}).name || 'a source') + '\u2019s light');
  return each.length > 2 ? each[0] + ', and some of ' + (each.length - 1) + ' other sources\u2019' : each.join(' and ');
}
/* The same said over the bench, where a heavy field is said, while that field is on show (its key and what it leaves out:
   the 3D view's own; none: the bench's field as drawn) */
export function fieldCutShown(key = popState.key, cut = popState.result && popSources().length ? runLeftOut(popState.result) : null) {
  if (TEST_MODE) return;
  heavyLook();
  if (heavy.key && !heavy.cut) return;            // (a field being worked out has the box)
  const on = !!key && !!cut && !playing.size && !heavy.hidden.has('cut|' + key);
  if (!on) { if (heavy.cut) { heavy.cut = null; heavyHide(); } return; }
  if (heavy.cut === key) return;
  const act = (label, fn) => h('button', { type: 'button', class: 'rt-btn', onclick: fn }, label), acts = [];
  if (project.ghosts) acts.push(act('Stop following weak reflections', () => { checkpoint(); project.ghosts = false; changed(true); toast('Weak reflections are no longer followed'); }));
  acts.push(act('Hide', () => { heavy.hidden.add('cut|' + key); fieldCutShown(null); }));
  heavyBox().replaceChildren(
    h('p', null, h('b', null, 'This field is not all the light'), ': ' + leftOutWords(cut) + ' is not followed to its end. Each source\u2019s field stops at ' + POP_MAX_SEGS_2D + ' beam segments (' + POP_MAX_SEGS + ' where it is round), the strongest kept.'),
    h('div', { class: 'rt-heavy-acts' }, ...acts));
  heavy.key = heavy.cut = key; setProp(heavy.box, 'hidden', false);
}
function heavyBox() {
  if (!heavy.box) {
    heavy.box = h('div', { class: 'rt-heavy', role: 'status', 'aria-live': 'polite' });
    document.getElementById('stage').append(heavy.box);
  }
  return heavy.box;
}

/* The field last finished, still drawn while a part is dragged and until the one where it is let go is in: the light does
   not vanish under the hand, it follows. Only on the parts it was worked out for (none put on or taken off since, no other
   bench). The same between the steps of a drive seen moving, each of which waits for its field (ui/drives.js). popState.of: those parts, the beams its slices are along, and whether a drag has begun on it */
export const popHeld = key => {
  const O = popState.of;
  if (!O || O.R !== popState.result || !O.R || playing.size) return false;
  if (key === popState.key) { O.held = midDrag(); return false; }
  if (midDrag() || CLOCK.at !== null && viewTime() !== null) O.held = true;
  return O.held && O.parts.length === project.elements.length && O.parts.every((e, i) => project.elements[i] === e);
};
const popTaken = (R, beams, held) => { popState.of = { R, beams, held, parts: project.elements.slice() }; };
/* The field at a place the drag has passed, worked out in the worker and shown when it is done, and then the next: one
   under way is never let go for the next move, or none would finish. Of the bench as the trace on show has it: the bench
   as it is, or, where the trace is behind (a bench slow to trace), as it was sent to be traced */
function popMidDrag() {
  if (popState.job || !popState.result) return;
  const behind = TW.proj, srcs = popSources(), beams = shownBeams();
  if (!behind && lastTraceKey !== traceKeyNow() || !srcs.length) return;
  const proj = behind || fwProject(), est = fieldCost(beams, srcs), job = { key: null, proj, t0: performance.now(), raw: est.raw };
  popState.job = job;
  const over = () => { if (popState.job === job) popState.job = null; };
  fwRequest('bench', 'bench', { card: fieldCardArg() }, proj).then(o => {
    if (popState.job !== job) return;
    over();
    // (let go where the field on show already is: this one, of a place passed, is not wanted)
    if (!midDrag() && popState.key === popKeyOf(shownBeams(), popSources())) return;
    if (o && o.R.segs.every(g => g.own || beams[g.i])) {
      fieldSpeedLearn(o.took, job.raw);
      popState.result = fwUnpackRun(o.R, beams); popState.key = o.key;
      popTaken(popState.result, beams, true);
      fieldCardNote(o);
      if (!midDrag()) hooks.answered();
    }
    requestRender();
  }).catch(err => { fwGiveUp(err); over(); requestRender(); });
}

/* Runs the field a few tens of milliseconds at a time; a change to the bench restarts it */
export function schedulePop() {
  if (popState.timer || TEST_MODE || sweepJob || fieldHeld()) return;
  if (midDrag() && !playing.size) {
    if (fieldWorker()) popMidDrag();
    return;
  }
  if (fieldWorker()) {
    popState.timer = setTimeout(() => {
      popState.timer = null;
      // (a bench opened since this was asked for, its light not traced yet: asked again once it is)
      if (midDrag() && !playing.size || !lastTrace.beams) { requestRender(); return; }
      // (let go where the field under way is being worked out: that one is waited for)
      if (popState.job && popState.job.proj && popState.job.proj === fwProject()) return;
      const srcs = popSources(), key = popKeyOf(shownBeams(), srcs);
      if (key === popState.key || (popState.job && popState.job.key === key)) return;
      if (!srcs.length) { popState.result = null; popState.key = key; popState.job = null; heavyHide(); requestRender(); return; }
      const est = heavySay(key, shownBeams(), srcs);
      const job = { key, t0: performance.now(), raw: est.raw }, beams = shownBeams(), rev0 = MODS.rev, face0 = faceAsked() ? -1 : faceFieldGen;
      popState.job = job;
      fwRequest('bench', 'bench', { card: fieldCardArg() }).then(o => {
        if (popState.job !== job) return;
        popState.job = null;
        if (!o) { requestRender(); return; }             // abandoned: the next frame asks again if still wanted
        // (a mod's result that came in meanwhile changed the page's trace, not the worker's: no fault of its own; nor is
        // the light at a fibre tip the page was waiting for, or took up meanwhile, which the worker had worked out itself)
        fwMismatch(o.key === key || MODS.rev !== rev0 || face0 !== faceFieldGen);
        if (o.key !== key) { requestRender(); return; }
        fieldSpeedLearn(o.took, job.raw);
        popState.result = fwUnpackRun(o.R, beams); popState.key = key;
        popTaken(popState.result, beams, midDrag());      // (the bench may have moved on to its next step before it is drawn)
        fieldCardNote(o);
        hooks.answered();
      }).catch(err => { fwGiveUp(err); if (popState.job === job) popState.job = null; schedulePop(); });
    }, 60);
    return;
  }
  popState.timer = setTimeout(function step() {
    if (!lastTrace.beams) { popState.timer = null; popState.job = null; requestRender(); return; }
    const srcs = popSources();
    const key = popKeyOf(shownBeams(), srcs);
    // (a job the worker was asked for and gave up on has nothing to run here: started afresh on the page)
    if (!popState.job || !popState.job.gen || popState.job.key !== key) {
      if (key === popState.key) { popState.timer = null; popState.job = null; return; }
      if (!srcs.length) { popState.result = null; popState.key = key; popState.timer = popState.job = null; heavyHide(); requestRender(); return; }
      // on the page a heavy field would hold everything up: it waits to be asked for
      const est = fieldWork(shownBeams(), srcs);
      if (est.ms > HEAVY_MS && !heavy.go.has(key)) { heavyShow(key, est, true); popState.timer = null; return; }
      heavySay(key, shownBeams(), srcs);
      // slices per segment from a rough count of the segments to come
      const at = {};
      popState.job = { key, t0: performance.now(), raw: est.raw, at, gen: popRunGen(shownBeams(), srcs, { draw: true, light: true, per: popPerFor(shownBeams(), srcs), at }) };
      showActivityNow();
      popState.timer = setTimeout(step, 30);    // a frame for the bar to show before the first slice
      return;
    }
    const until = performance.now() + 30;
    let r;
    do r = popState.job.gen.next(); while (!r.done && performance.now() < until);
    if (r.done) {
      fieldSpeedLearn(performance.now() - popState.job.t0, popState.job.raw);
      popState.result = r.value; popState.key = popState.job.key; popState.job = null; popState.timer = null;
      popTaken(popState.result, shownBeams(), midDrag());
      requestRender(); syncPanel();
      return;
    }
    popState.timer = setTimeout(step, 0);
  }, 60);
}

/* The field overlay; returns the sources it drew, so their envelopes are only outlined */
/* (tests) the bench's field as last drawn: its key, or null when none was (outlines only) */
export const popShown = { key: null };
export function drawPop(stale) {
  popShown.key = null;
  const srcs = popSources();
  if (!srcs.length || !lastTrace.beams) return new Set();
  // a sweep playing while its field renders: the outlines show, and the field comes for every step at once
  if (fieldHeld()) return new Set();
  const key = popKeyOf(shownBeams(), srcs);
  if (key !== popState.key && fieldFrames.bench.has(key)) {
    popState.key = key; popState.result = benchFrame(key); popState.job = null;
  }
  const held = popHeld(key);
  if (key !== popState.key) { if (!stale || midDrag()) schedulePop(); if (!held) return new Set(); }
  const R = popState.result;
  if (!R) return new Set();
  const beams = held ? popState.of.beams : shownBeams();
  if (!held && (!popState.of || popState.of.R !== R || popState.of.beams !== beams)) popTaken(R, beams, midDrag());
  const shown = new Set(srcs.map(e => e.id));
  // The field is drawn once for a view, on a layer of its own (thousands of slices). While the
  // view moves (a pan, a zoom) the layer is moved and scaled to match, and drawn afresh once
  // the view has settled, as the rays' layer is: a drag stays smooth however many slices there are.
  const frameKey = [W, H, DPR, project.tab, lightLayer, lightOf().scale].join('|'), key2 = [V().cx, V().cy, V().scale, frameKey].join('|');
  const L = popLayer;
  // (a new trace of the very light the layer shows, a drag's next, cuts its segments where they were: nothing to draw again)
  if (L.R === R && L.T !== beams && L.ends !== null && L.light === popState.key && L.ends === popEnds(beams)) L.T = beams;
  const same = L.R === R && L.T === beams && L.frame === frameKey;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = glowOp();
  ctx.imageSmoothingEnabled = true;
  // (a picture being saved is of its own view, so its light is drawn for that: moved and scaled from the screen's, it was blurred)
  if (same && L.key !== key2 && !L.settled && !exporting) {
    // (where a layer drawn at the view v lies in the window now: its left, top and size there)
    const place = v => { const k = V().scale / v.scale; return [W / 2 * (1 - k) + (v.cx - V().cx) * V().scale, H / 2 * (1 - k) - (v.cy - V().cy) * V().scale, k]; };
    const put = (cv, [x, y, k]) => { ctx.setTransform(DPR * k, 0, 0, DPR * k, DPR * x, DPR * y); ctx.drawImage(cv, 0, 0, W, H); };
    const covers = ([x, y, k]) => x < 0.5 && y < 0.5 && x + W * k > W - 0.5 && y + H * k > H - 0.5;
    const P = place(L.view);
    // Zoomed out or moved past what the layer holds, the light beyond its edge is from a second one, the bench from
    // three times as far, drawn once and again only when the view leaves that: the light ended in a hard square there
    if (!covers(P)) {
      const w = L.wide || (L.wide = { cv: document.createElement('canvas'), view: null });
      if (w.R !== R || w.T !== lastTrace || w.frame !== frameKey || !covers(place(w.view))) {
        const cw = Math.round(W * DPR), ch = Math.round(H * DPR), v = V(), s0 = v.scale;
        if (w.cv.width !== cw || w.cv.height !== ch) { w.cv.width = cw; w.cv.height = ch; }
        const c = w.cv.getContext('2d');
        c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cw, ch);
        try { v.scale = s0 / 3; drawPopOn(c, R); w.view = { cx: v.cx, cy: v.cy, scale: v.scale }; } finally { v.scale = s0; }
        w.R = R; w.T = lastTrace; w.frame = frameKey;
      }
      ctx.save();
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(P[0], P[1], W * P[2], H * P[2]); ctx.clip('evenodd');
      put(w.cv, place(w.view));
      ctx.restore();
    }
    put(L.cv, P);
    ctx.restore();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    clearTimeout(L.timer);
    L.timer = setTimeout(() => { L.settled = true; requestRender(); }, 200);
    popShown.key = popState.key;
    return shown;
  }
  if (!same || L.key !== key2) {
    const cv = L.cv || (L.cv = document.createElement('canvas')), cw = Math.round(W * DPR), ch = Math.round(H * DPR);
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cw, ch);
    drawPopOn(c, R, beams);
    L.R = R; L.T = beams; L.light = popState.key; L.ends = popEnds(beams); L.frame = frameKey; L.key = key2; L.view = { cx: V().cx, cy: V().cy, scale: V().scale }; L.settled = false;
  }
  ctx.drawImage(L.cv, 0, 0);
  ctx.restore();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  popShown.key = popState.key;
  return shown;
}
/* Where these beams end, on parts the field's key says nothing of (a screen, its tilt: segPlanes); null where one is an
   imported body, cut along its surface */
function popEnds(beams) {
  const E = new Set(); for (const b of beams) if (b.endEl) E.add(b.endEl);
  const els = [...E].map(getEl).filter(Boolean);
  return els.some(e => e.type === 'stl') ? null : JSON.stringify(els.map(e => [e.id, e.x, e.y, e.z, e.angle, e.tip, e.roll]));
}
const popLayer = { cv: null, R: null, T: null, light: null, ends: null, frame: '', key: '', view: null, settled: true, timer: null };
/* The bright core of each drawn slice, its span at half its brightest and up: how far off the axis its middle is and how
   wide it is, mm, and its brightest row. Worked out once for a drawing's slices */
function sliceCores(D) {
  const n = D.ts.length, at = new Float64Array(n), wide = new Float64Array(n), row = new Uint8Array(n);
  for (let k = 0; k < n; k++) {
    const o = k * POP_ROWS; let m = 0;
    for (let r = 1; r < POP_ROWS; r++) if (D.lin[o + r] > D.lin[o + m]) m = r;
    const h = 0.5 * D.lin[o + m]; let a = m, b = m;
    if (h > 0) for (let r = 0; r < POP_ROWS; r++) if (D.lin[o + r] >= h) { if (r < a) a = r; b = r; }
    const Y = D.Ys[k], Yi = D.Yi ? D.Yi[k] : 0.5 * Y;
    const y = r => { const u = r / POP_ROWS * 2 - 1, v = Math.abs(u); return Math.sign(u) * (v <= 0.5 ? 2 * v * Yi : Yi + (2 * v - 1) * (Y - Yi)); };
    at[k] = 0.5 * (y(a) + y(b + 1)); wide[k] = y(b + 1) - y(a); row[k] = m;
  }
  return { at, wide, row };
}
/* the field's slices onto a context, at the view as it is now */
function drawPopOn(c, R, beams) {
  const s = V().scale;
  c.save();
  c.globalCompositeOperation = glowOp();
  c.imageSmoothingEnabled = true;
  // each segment cut along the surfaces it runs between (see segPlanes), its end slices drawn on past its ends to meet them
  const TB = beams || [], at = new Map(TB.map((b, i) => [[b.bench, b.x0, b.y0, b.dx, b.dy].join(','), i]));
  const dec = fieldDec(lightOf().scale);
  for (const sg of R.segs) {
    const D = sg.draw, b = sg.b;
    if (!D || b.bench !== project.tab) continue;
    if (D.lin && D.dec !== dec) { D.cv = popSliceImage(D.lin, D.gs, D.rgb, dec, D.pw, D.bright); D.dec = dec; }   // drawn again at the scale now chosen
    const i = at.get([b.bench, b.x0, b.y0, b.dx, b.dy].join(',')), PL = i !== undefined ? segPlanes(TB, i) : { p0: null, p1: null };
    const ts = D.ts, last = ts.length - 1, e0 = PL.p0 ? Math.min(5, PL.p0.tan) * D.Ys[0] : 0, e1 = PL.p1 ? Math.min(5, PL.p1.tan) * D.Ys[last] : 0;
    c.save();
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    clipSegPlanes(PL, (b.len3 || b.len) + 6 * Math.max(...D.Ys), c, true);
    const nx = -b.dy, ny = b.dx;
    c.setTransform(DPR * s * b.dx, -DPR * s * b.dy, DPR * s * nx, -DPR * s * ny, DPR * sx(b.x0), DPR * sy(b.y0));
    const A = glowA(0.95 * (dec ? 1 : D.alpha)), px = 1 / (DPR * s), cores = D.lin ? D.cores || (D.cores = sliceCores(D)) : null;
    c.globalAlpha = A;
    // slices bunch up where the samples do (about a waist): one under two pixels wide is drawn
    // together with the next, as the edges of slices that thin, filtered, show as dark and bright lines
    const minW = 2 / (DPR * s);
    // a slice thinner than a pixel, the light drawn into it faded out as its share of the pixel (a focus, zoomed out: the beam
    // looked as if it ended before it and began again after): no thinner than these pixels, as a line is drawn. Its
    // window is about twice the beam's radius, so light two pixels across or more is drawn as wide as it is
    const minY = 2 / (DPR * s);
    let from = null;
    for (let k = 0; k < ts.length; k++) {
      const tA = from !== null ? from : k ? 0.5 * (ts[k - 1] + ts[k]) : ts[0] - e0;
      const tB = k < last ? 0.5 * (ts[k] + ts[k + 1]) : ts[k] + e1;
      if (tB <= tA) continue;
      if (tB - tA < minW && k < last) { from = tA; continue; }
      from = null;
      const Y0 = D.Ys[k], Y1 = D.Yi ? D.Yi[k] : 0.5 * Y0, even = Math.abs(Y1 - 0.5 * Y0) <= 1e-9 * Y0;
      const Yi = even ? 0.5 * Math.max(Y0, minY) : Math.max(Y1, minY), Y = even ? 2 * Yi : Math.max(Y0, Yi);
      if (even) c.drawImage(D.cv, 3 * k + 1, 0, 1, POP_ROWS, tA, -Y, tB - tA, 2 * Y);
      else {
        // (rows not even across the slice: a quarter of them each side, half over the narrow middle; see popSlices)
        const q = POP_ROWS / 4;
        c.drawImage(D.cv, 3 * k + 1, 0, 1, q, tA, -Y, tB - tA, Y - Yi);
        c.drawImage(D.cv, 3 * k + 1, q, 1, 2 * q, tA, -Yi, tB - tA, 2 * Yi);
        c.drawImage(D.cv, 3 * k + 1, 3 * q, 1, q, tA, Yi, tB - tA, Y - Yi);
      }
      // a core thinner than a pixel is averaged away with the faint light about it, and a tight focus was a gap in the
      // beam: that pixel is drawn as bright as the core is, by as much of the pixel as the core leaves
      if (cores && cores.wide[k] < px) {
        c.globalAlpha = A * (1 - cores.wide[k] / px);
        c.drawImage(D.cv, 3 * k + 1, cores.row[k], 1, 1, tA, cores.at[k] - 0.5 * px, tB - tA, px);
        c.globalAlpha = A;
      }
    }
    c.restore();
  }
  c.restore();
}

/* A line for the source panel on what the field run found */
/* a lens (or window) whose rim clips the Gaussian beam: a note for its panel, with the share of the
   light the tracer carries round it ({ small, text }: small when that is next to none), or null when nothing is clipped there */
export function clipNote(el, R = popState.key && popState.key === popKeyOf(shownBeams(), popSources()) ? popState.result : null) {
  if (!R || !R.notes.clipped.has(el.id)) return null;
  // the light round the rim, as the tracer splits it off: against its siblings through the glass
  // (a rim beam of a rim beam, the light passing the part again on its way back, has no sibling
  // through the glass to count against)
  let rim = 0, thru = 0;
  for (const b of lastTrace.beams) if (b.ev && b.ev.el === el.id && b.ev.kind === 'split' && b.ev.mode === 'P') {
    let t = 0;
    for (const c of lastTrace.beams) if (c !== b && c.parent === b.parent && c.ev && c.ev.el === el.id && c.ev.mode === 'T') t += c.w;
    if (t > 0) { rim += b.w; thru += t; }
  }
  const share = rim + thru > 0 ? Math.round(100 * rim / (rim + thru)) : 0;
  // no beam split off round the rim, though the trace had splits left (200 a source): what passes outside is under its
  // SPLIT_MIN (engines/trace.js), a hundredth of the beam. Said, and not as a fault
  // (in under 90 characters: a longer note is put behind the panel's i)
  if (!rim && lastTrace.beams.filter(b => b.ev && b.ev.kind === 'split').length < 200)
    return { small: true, text: 'Under 1 % of the source\u2019s light misses this part, too little to follow: it is left out.' };
  return { small: false, text: 'The beam is wider than this part: ' + (share > 0 ? 'about ' + share + ' % of its light' : 'some of its light') +
    ' goes round the rim, traced on its own, and the field through it is clipped (its pilot beam refitted after). A larger aperture, or a smaller beam, keeps it whole.' };
}
/* What the field run is unsure of on the light's way to a part, for a part that reads it (a wavefront sensor), in words: the
   parts met by the beams that end there after which the grid could not follow the light (faceDoubt), or only lost what went
   past its edge (faceFull: the rest is as it should be, and more points do not bring it back). '' where neither */
const drawnRun = () => (popState.result && popState.key === popKeyOf(shownBeams(), popSources()) ? runSaid(popState.result) : null);
function metOf(el, R, kinds) {
  if (!R || lightMode() !== 'field') return { at: [], srcs: [] };
  const B = lastTrace.beams || [], met = new Set(), srcs = new Set();
  for (const b of B) if (b.endEl === el.id && !b.fan) for (let q = b, n = 0; q && n < 200; q = B[q.parent], n++) { if (q.ev) met.add(q.ev.el); srcs.add(q.src); }
  const at = [...new Set(kinds.flatMap(k => [...(R.notes[k] || [])]))].filter(id => met.has(id)).map(id => (getEl(String(id).split(':')[0]) || {}).name).filter(Boolean);
  return { at: [...new Set(at)], srcs: [...srcs].map(getEl).filter(Boolean) };
}
export function faceDoubt(el, R = drawnRun()) {
  const { at, srcs } = metOf(el, R, ['steep', 'coarse']);
  return at.length ? 'The field\u2019s grid is too coarse for the light after ' + at.join(', ') + ', so this reading may be off: ' + finerHint(srcs, 'use more points') + '.' : '';
}
export function faceFull(el, R = drawnRun()) {
  const { at } = metOf(el, R, ['full']);
  return at.length ? 'After ' + at.join(', ') + ' the faint edge of the light goes past the field\u2019s grid and is left out. A narrower beam there keeps it whole.' : '';
}
const FIELD_COMES = 'Computing the field\u2026';
/* that note as a panel shows it: while the drives or a sweep play each step's field is worked out anew, and the last one's
   line stands meanwhile, as with the short one in its place all that is under it moved up and down */
export function popLine() {
  let last = '';
  return (t, plays) => { if (t !== FIELD_COMES) last = t; return plays && last ? last : t; };
}
export function popNote(el, run) {
  // (in 3D the bench's own field is not worked out: the volume's run says it)
  const key = run ? null : popKeyOf(shownBeams(), popSources()), R = run || (popState.key === key && popState.result ? runSaid(popState.result) : sweepVol.said(key));
  if (!R) return FIELD_COMES;
  const mine = R.segsOf.get(el.id) || 0;
  if (!mine) return 'No beam to propagate.';
  // (a part's housing and mount stop light under the part's id with their own after it)
  const name = id => { const e = getEl(String(id).split(':')[0]); return e ? e.name : '?'; }, names = s => [...new Set([...s].map(name))].join(', ');
  const two = R.notes.engine.get(el.id) === '2d';
  let t = (two ? '2D field on ' + el.popN + ' \u00d7 ' + el.popN : 'Round field on ' + el.popN + ' radial') + ' points along ' +
    mine + ' segment' + (mine === 1 ? '' : 's') + ' (' + Math.round(R.ms) + ' ms for the scene).';
  const why = R.notes.why.get(el.id);
  if (two) t += (why ? ' Not round because of ' + names(why) + '.' : ' Set to always use 2D.') + ' It carries its polarisation at every point, with each surface\u2019s s and p coefficients taken sample by sample.';
  // (a run's notes are of every source in it: the parts this one's own beams meet)
  const met = new Set(lastTrace.beams.filter(b => b.src === el.id && b.ev).map(b => b.ev.el)), named = s => [...(s || [])].filter(id => met.has(id)).map(name);
  const cl = named(R.notes.clipped);
  if (cl.length) t += ' Clipped at ' + cl.join(', ') + '; the pilot beam is refitted after each.';
  const st = named(R.notes.steep);
  if (st.length) t += ' The wavefront after ' + st.join(', ') + ' turns faster than the grid can follow, so ' + (two ? 'the light from its steepest part lands in the wrong place' : 'its aberration is left out') + '. ' + steepHint(!two, [el], 'Use more points') + '.';
  const co = named(R.notes.coarse);
  if (co.length) t += ' ' + co.join(', ') + (co.length > 1 ? ' have' : ' has') + ' detail finer than three grid samples, so its diffraction is only roughly right: ' + finerHint([el], 'use more points') + '.';
  const fu = named(R.notes.full);
  if (fu.length) t += ' After ' + fu.join(', ') + ' the light fills its grid, and what goes past its edge is missing from the field after it: ' + finerHint([el], 'use more points') + '.';
  const out = R.notes.cut && R.notes.cut.get(el.id);
  if (out !== undefined) t += ' Stopped after ' + (two ? POP_MAX_SEGS_2D : POP_MAX_SEGS) + ' segments; the weakest branches, ' + pctOut(Math.min(1, out)) + ' of its light, are not followed to their end.';
  return t;
}

