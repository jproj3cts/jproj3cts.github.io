import { project } from '../state/project.js';
import { plainBeam, shownBeams } from '../engines/travel.js';
import { fibreSPMLater } from '../core/pulses.js';
import { VSRC, allSources, getEl, loadProject } from '../state/elements.js';
import { detectorReading, facesTwisted } from '../engines/fibre-face.js';
import { figsFor } from '../engines/screen-stats.js';
import { hooks } from '../core/hooks.js';
import { topView } from '../core/topview.js';
import { lastTrace, lastTraceMs, setLastTraceKey, surfsNoted, traceKeepable, traceKeyRestNow, traceScene } from '../engines/trace.js';
import { CLOCK } from '../state/clock.js';
import { setStep } from '../engines/sweep-store.js';
import { modAbsorb } from '../engines/mods.js';
import { popLeg } from '../engines/field.js';
import { cavNone, cavSolved, findCavities } from '../engines/cavity.js';
import { popLeg2 } from '../engines/field2d.js';
import { runLeftOut, runSaid, fieldSlim, legAlong, popCoarseHit, popKeyOf, popPerFor, popRun, popRunCard, popRunStop, popSources, popSourcesJoined, runShare, runTold, setPopCoarse } from '../engines/beam-tree.js';
import { cardRun, cardSays } from '../engines/field-card.js';
import { closeupImage } from '../engines/closeup.js';
import { volData, volLightBox, volPlan } from '../engines/volume.js';
import { litFaces, popDiffraction, popScreenPrep, popStrehlIdeal, popStrehlLone, popTrapOf } from '../engines/diffraction.js';
import { particleTrapRaw, scatFind, scatKeep, scatterGen, scatterPrep, trapKeep, trapKept, trapKeyOf } from '../engines/scatter.js';
import { detFieldKey, detectorField, faceFieldJob } from '../engines/pd-cavity.js';
import { detLevels, opticalJob } from '../engines/elec.js';
import { STEADY, steadyJob } from '../engines/steady.js';
import { ccdJob } from '../engines/ccd.js';
import { setCavExperimental } from '../engines/scatter-cavity.js';
import { antennaJob } from '../engines/antenna-field.js';
import { optRun } from '../engines/lens-opt.js';
import { tolRun } from '../engines/lens-tol.js';
import { loopGive, loopLit, loopRun, loopStep, loopTake, loopTold } from '../engines/loop.js';

/* the bench the page sent, its slow drives at the page's time (page/workers.js fwProject), or at their mean where it sent none */
function loadBench(proj) {
  STEADY.off = true;
  const d = JSON.parse(proj);
  loadProject(d);
  CLOCK.live = isFinite(d.clock); CLOCK.at = CLOCK.live ? d.clock : null; CLOCK.on = d.drives ? new Map(d.drives) : null; CLOCK.rate = d.rate || 1; CLOCK.hold = new Map(d.held);
  loopTold(d.loops);
}
/* the 3D view's field volume for a step, cut to its board, keyed as the view asks for it (by the board as the light
   meets it: volLightBox) */
function volOut(R, key, vol, transfer) {
  const V = Object.assign(volData(R.segs, vol.tab, vol.bb, null), { cut: runLeftOut(R), said: runSaid(R) });
  for (const v of V.segs) transfer.push(v.I.buffer, v.ts.buffer, v.rmax.buffer, v.pack.buffer);
  return { key, tab: vol.tab, bb: volLightBox(vol.bb, lastTrace.beams, popSources()), V };
}
/* A sweep's step as traced here, for the page to keep for when the step plays (engines/trace.js keepTraceFrom), so that it
   is not traced again there: the bench's key as it stands after the trace, the trace, how long it took and the sources a
   fibre tip made; copied now, before any field run on it, with where its beams' surfaces came from (surfsNoted). None while a particle's answer is still to come here (one the
   page would not keep). */
function stepTrace(ids) {
  const keep = traceKeepable(lastTrace);
  if (keep) figsFor(ids);
  const T = keep ? surfsNoted(lastTrace) : null;
  return T ? structuredClone({ rest: traceKeyRestNow(), T, ms: lastTraceMs, V: [...VSRC.values()], loop: loopGive() }) : null;
}
const TOLD = new Set(['bench', 'step', 'screen']);
export function workerMain() {
  let bench = { key: null, R: null }, wLoad = null, untraced = false;      // (untraced: the bench loaded for a share of the 3D field alone)
  const traceNow = () => { untraced = false; traceScene(); if (wLoad) lastTrace.cavLoad = wLoad; };
  // what a sweep's steps have been sent of the fields from here (kind 'step'), by key: afresh with each bench loaded
  let sent = { bench: null, vol: '', screens: new Map() };
  // the scattering worker's jobs run a slice at a time, so a cancel sent for one (the bench moved on) is heard between
  // slices and the worker, with what it keeps (the answers it can combine), stays for the next
  const cancelled = new Set();
  let lastProj = null, dirty = false;
  // (a job that waits for the graphics card must be done before the next is begun: one at a time, in the order sent)
  let line = Promise.resolve();
  self.onmessage = e => {
    if (e.data && e.data.cancel !== undefined) { cancelled.add(e.data.cancel); return; }
    // (a body's outline from above, from its triangles alone: ui/parts/stl.js)
    if (e.data.kind === 'topview') { const { T, tip, roll } = e.data.args; self.postMessage({ id: e.data.id, view: topView(T, tip, roll) }); return; }
    if (e.data.kind === 'scatter' || e.data.kind === 'trap') { particleJob(e.data); return; }
    line = line.then(() => job(e));
  };
  const job = async e => {
    const { id, kind, proj, args } = e.data;
    lastProj = null;
    // how far the job's field runs are, told as they go (the page's bars: ui/sweeps.js), for the jobs whose askers listen
    // for it (fwReply, swPool; never a trace, whose own runs at a fibre's tip are no one's to wait on): the run at work's segments, and
    // the share of the job done where it is known how many runs it makes (runs: a sweep's step, its bench and its screens)
    let toldAt = performance.now(), nRun = -1;       // (-1: the runs its trace makes for itself, a fibre tip's, not counted)
    const runs = kind === 'bench' ? 1 : kind === 'step' ? 1 + ((args && args.ids) || []).length : 0;
    if (TOLD.has(kind)) runTold.said = at => { const t = performance.now(); if (t - toldAt < 200) return; toldAt = t; self.postMessage({ id, prog: Object.assign({ share: runs && nRun >= 0 ? Math.min(1, (nRun + runShare(at)) / runs) : null }, at) }); };
    runTold.done = () => { if (nRun >= 0) nRun++; };
    // (a loop's traces and how far through its time it is; the levels of its drives)
    // (a new part of its work at once: what comes next may be a trace of seconds)
    let stage = '';
    hooks.jobSaid = at => { const t = performance.now(), now = [at.part, at.round, at.again].join(); if (t - toldAt < 200 && now === stage) return; toldAt = t; stage = now; self.postMessage({ id, prog: { job: at } }); };
    // (a trace for a page whose particles' scattered light is held: held here too; kind 'steptrace' holds its own)
    const heldWas = hooks.scatHeld;
    const volKind = kind === 'volpart' || kind === 'volplan';
    if (args && 'cavx' in args) setCavExperimental(args.cavx);
    if (kind === 'trace' && args && args.held) hooks.scatHeld = () => true;
    try {
      // the page's particles solved in a cavity: what the field runs take the cavity's light by (engines/scatter-cavity.js)
      if (proj) wLoad = JSON.parse(proj).cavLoad || null;
      if (e.data.mods) modAbsorb(e.data.mods);                 // the mods' results the page has (their code never comes here)
      // the particles' answers the page has, for a full trace to be taken as the page's own (page/workers.js)
      const keepScat = () => { if ((kind === 'fullany' || kind === 'trace') && args && args.scat) for (const [sid, k, S] of args.scat) scatKeep(sid, k, S, true); };
      // (a sweep's step to be traced alone: traced once, at the step, not here first as the bench was sent)
      // (nor for a share of the 3D field, whose beams come with it: on a bench slow to trace, six workers tracing it again each
      // took far longer than their shares; traced when a job that needs it comes)
      if (proj) { loadBench(proj); keepScat(); untraced = volKind; if (kind !== 'steptrace' && kind !== 'stepref' && !untraced) traceScene(); bench = { key: null, R: null }; sent = { bench: null, vol: '', screens: new Map() }; }
      else if (e.data.mods && !untraced) { traceScene(); bench = { key: null, R: null }; }   // traced again with them
      if (untraced && !volKind) { if (kind === 'steptrace' || kind === 'stepref') untraced = false; else traceNow(); }
      if ((proj || e.data.mods) && wLoad && !untraced && kind !== 'steptrace' && kind !== 'stepref') lastTrace.cavLoad = wLoad;
      const before = kind === 'cavity' ? null : new Map(cavSolved);
      const transfer = [];
      let out = null;
      if (kind === 'bench') {
        const srcs = popSources(), key = popKeyOf(shownBeams(), srcs), tRun = performance.now();
        nRun = 0;
        // (a slice at a time, a cancel heard between them: a place a drag has passed is let go of as the hand lets go, and
        // this worker, with the steps it keeps, goes straight on to the place where it did)
        const opts = { draw: true, light: !args?.vol, per: popPerFor(shownBeams(), srcs) };
        // (the 3D view's volume wants the fields themselves, which the card's runs do not keep)
        const R = await cardRun(args && !args.vol ? args.card : '', srcs, false, shownBeams(), opts, card => popRunStop(shownBeams(), srcs, { ...opts, card }, async () => { await tick(); return cancelled.delete(id); }));
        if (!R) { self.postMessage({ id, ok: true, out: null, cav: fwPackCavities(before) }); return; }
        const took = performance.now() - tRun;           // (the run alone, not the wait, the trace or a fibre tip's: what the page learns its speed from)
        // (a run on the card, or of many sources a lot at a time, has no fields to give a close-up or the 3D view: those ask for a run of their own)
        if (!R.slim) bench = { key, R };
        out = { key, took, R: fwPackRun(R, transfer, false, !!(args && args.slim) || !!R.card), vol: args && args.vol ? volOut(R, key, args.vol, transfer) : null, card: R.card || null, gpu: args && args.card ? await cardSays() : undefined };
      } else if (kind === 'screen') {
        const el = getEl(args.id), J = el && popScreenPrep(el);
        out = J ? { key: J.key, D: fwPackD(popDiffraction(el, popRun(J.beams, J.srcs, { keep: J.keep }), { noStrehl: !!(args && args.noStrehl) })) } : { key: null, D: null };
      } else if (kind === 'strehl') {
        // the ideal behind a screen's Strehl ratio, for figures made without it
        const el = getEl(args.id), J = el && popScreenPrep(el);
        // (one beam arriving: from the trace alone, with no run of the real field; see popStrehlLone)
        const lone = J ? popStrehlLone(el, J) : null;
        out = J ? { key: J.key, I: lone !== null ? lone : popStrehlIdeal(el, popRun(J.beams, J.srcs, { keep: J.keep })) } : { key: null, I: 0 };
      } else if (kind === 'screentrap') {
        // a screen's trap, for figures made without it
        const el = getEl(args.id), J = el && popScreenPrep(el);
        out = J ? { key: J.key, T: popTrapOf(el, popRun(J.beams, J.srcs, { keep: J.keep })) } : { key: null, T: null };
      } else if (kind === 'detector') {
        const el = getEl(args.id), J = el && popScreenPrep(el);
        out = J ? { key: detFieldKey(J, el), r: detectorField(el, popRun(J.beams, J.srcs, { keep: J.keep })) } : null;
      } else if (kind === 'loop') {
        // a servo round the light, solved in time (engines/loop.js)
        // (with the bench's light where it leaves the drives, which the page would otherwise trace for itself as the answer lands)
        const R = loopRun();
        out = { R, trace: R.acts.length ? loopLit(R, () => stepTrace([])) : null };
      } else if (kind === 'face') {
        // a fibre tip's, a horn's or a spectrometer's arriving field (engines/pd-cavity.js faceFieldResult)
        const el = getEl(args.id);
        out = el ? faceFieldJob(el) : null;
      } else if (kind === 'ccd') {
        // a camera's or a wavefront sensor's exposure, for its panel (engines/ccd.js ccdReadLater)
        const el = getEl(args.id);
        out = el && el.type === 'ccd' ? ccdJob(el) : null;
        if (out) transfer.push(out.C.counts.buffer);
      } else if (kind === 'stepccd') {
        // the same of a sweep's step, for the render pool (ui/finer.js readsAhead)
        loopStep(); setStep(args.sets); loopTake(args.loop);
        traceScene();
        const el = getEl(args.id);
        out = el && el.type === 'ccd' ? ccdJob(el) : null;
        if (out) transfer.push(out.C.counts.buffer);
      } else if (kind === 'detlevels') {
        // field-sampled detectors at each level of the drives the page traced them at (engines/elec.js askLevels)
        out = { mw: detLevels(args.states) };
      } else if (kind === 'optical') {
        // what the photodiodes read with the drives on, the bench traced at every level of each (engines/elec.js)
        out = opticalJob(args);
      } else if (kind === 'steady') {
        // the bench's light in the steady state, its drives gone through (engines/steady.js)
        out = steadyJob(args);
      } else if (kind === 'cavity') {
        popRun(lastTrace.beams, allSources(), {});
        // (done: the cavities it solved come with it, as cav; none may be, and why not for those)
        out = { none: [...cavNone].filter(([, v]) => v.trace === lastTrace).map(([k, v]) => [k, v.why]) };
      } else if (kind === 'step') {
        // a sweep's step for the render pool: the swept values set as the page sets them, then its fields
        loopStep(); setStep(args.sets); loopTake(args.loop);
        traceScene();
        // (asked for on a bench slow to trace: the step's trace too, as it stands before the fields are run on it)
        const tr = args.trace ? stepTrace(args.figs) : null;
        // (A field this worker has sent the page already, the same key and the same board for its volume, is not worked
        // out or sent again: a sweep that moves nothing of the beams, a particle turned, has one field for all its steps,
        // and working it out at every step was most of the render. The page says so if it no longer has it: force.)
        // (args.coarse: the step's first pass, its 2D fields on a grid of that many points, filed under the keys of the
        // full ones, which the page asks for after; what was sent is remembered apart for each. Not where a cavity is:
        // its solve is kept by the trace, and a coarse one would be taken for the full.)
        const coarse = args.coarse && !findCavities().length ? args.coarse : 0, ck = coarse ? '|coarse' + coarse : '';
        setPopCoarse(coarse);
        const tStep = Date.now();
        nRun = 0;
        const srcs = popSources(), key = srcs.length ? popKeyOf(shownBeams(), srcs) : null, vk = (args.vol ? JSON.stringify(args.vol) : '') + ck;
        // (args.have: the keys of the fields the page kept for this step from a render that was stopped, whole and in full:
        // the light still the same, there is nothing to work out)
        const have = args.have || null, haveB = !!have && !!key && have.bench === key, haveS = have ? new Map(have.screens) : null;
        let had = !!have && (!key || haveB);
        const sameB = !!key && !args.force && (haveB || (sent.bench === key && sent.vol === vk));
        let R = null;
        if (key && !sameB) {
          const opts = { draw: true, light: !args?.vol, per: popPerFor(shownBeams(), srcs) };
          R = args.card && !args.vol ? await cardRun(args.card, srcs, true, shownBeams(), opts, card => (card ? popRunCard : popRun)(shownBeams(), srcs, opts)) : popRun(shownBeams(), srcs, opts);
        }
        if (key && !sameB) { sent.bench = key; sent.vol = vk; }
        // (args.close: the page zoomed in to the close-up, its picture for this step; made before the run is packed)
        const cq = key && !haveB && !coarse ? args.close : null, close = cq ? closeupImage((R && !R.slim && !args.vol ? R : popRun(shownBeams(), srcs, {})).segs, cq.view, cq.step, cq.log) : null;
        if (close) transfer.push(close.img.data.buffer);
        // (a sweep's step: its 2D legs without their samples, see fieldSlim)
        out = { bench: sameB ? { key, same: true } : R ? { key, R: fwPackRun(R, transfer, false, true), card: R.card || null } : null, vol: R && args.vol ? volOut(R, key, args.vol, transfer) : null,
          screens: (args.ids || []).map(id => {
            const el = getEl(id), J = el && popScreenPrep(el);
            if (!J) return null;
            // (its trap only where its Trap tab is open, args.traps: nothing else shows it, and it is asked for on a pause)
            const trap = !!(args.traps && args.traps.includes(id)), sk = J.key + (trap ? '|trap' : '') + ck;
            if (have && haveS.get(id) === J.key) return { key: J.key, same: true };
            had = false;
            if (!args.force && sent.screens.get(id) === sk) return { key: J.key, same: true };
            sent.screens.set(id, sk);
            // (a sweep's step, rendered ahead: without the Strehl ratio, whose ideal is the whole field run over again;
            // the page asks for it once the sweep is paused, kind 'strehl')
            return { key: J.key, D: fwPackD(popDiffraction(el, popRun(J.beams, J.srcs, { keep: J.keep }), { noStrehl: true, noTrap: !trap })) };
          }),
          trace: tr, close };
        out.ms = Date.now() - tStep;
        // (what was held coarse: a step whose fields were all sent before ran nothing, and is as its last was)
        out.had = had;
        if (coarse && !had) { if (popCoarseHit()) sent.hit = popCoarseHit(); out.coarse = sent.hit || 0; }
        setPopCoarse(0);
      } else if (kind === 'steptrace') {
        // a sweep's step traced, and nothing else (ui/sweeps.js tracesAhead); held: its particles' light held, as the
        // page has it while their scattering is still being solved
        loopStep(); setStep(args.sets); loopTake(args.loop);
        const was = hooks.scatHeld;
        hooks.scatHeld = () => !!args.held;
        try { traceScene(); out = stepTrace(args.figs); } finally { hooks.scatHeld = was; }
        if (out) out.held = !!args.held;
      } else if (kind === 'stepref') {
        // what a sweep's frames are kept for: its field's key at its first step, of every source whose light could reach
        // the tab, and the 3D view's board as the light meets it (ui/sweeps.js sweepRef)
        loopStep(); setStep(args.sets); loopTake(args.loop);
        traceScene();
        const tr = args.trace ? stepTrace(args.figs) : null;
        out = { trace: tr, light: popKeyOf(shownBeams(), popSourcesJoined()), box: args.box ? args.box.tab + '|' + volLightBox(args.box.bb, lastTrace.beams, popSources()).map(Math.round).join() : '', faces: litFaces(args.ids || []) };
      } else if (kind === 'antenna') {
        // an RF lens as an antenna: its far field, its tolerance or its scan, the bench traced again as they need
        const el = getEl(args.id);
        out = { out: el ? JSON.parse(JSON.stringify(antennaJob(el, args.what), (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v))) : null };
      } else if (kind === 'lensopt') {
        // a lens design's optimisation, a few cycles (or trials) at a time: all it needs comes with it
        out = { out: optRun(args.prob, args.run) };
      } else if (kind === 'lenstol') {
        // a lens design's tolerancing, a batch of tolerances (or trials) at a time
        out = { out: tolRun(args.prob, args.run) };
      } else if (kind === 'spm') {
        out = fibreSPMLater(args.F, args.nm, args.len, args.P, args.Pavg, args.gdd, args.sp);
      } else if (kind === 'figs') {
        // the figures of screens and photodiodes whose light the page has traced and would be long in summing (figWaits)
        const t0 = performance.now();
        figsFor(args.ids);
        const dets = args.dets.map(({ id, key }) => { const el = getEl(id); return { key, reading: { r: detectorReading(el), twisted: facesTwisted(el) } }; });
        out = { beams: (lastTrace.beams || []).length, figs: [...(lastTrace.figs || [])], dets, ms: performance.now() - t0 };
      } else if (kind === 'trace') {
        figsFor(args.figs);
        // (the whole trace, for the page to draw and read until the next one: traceBehind)
        out = { key: args.key, behind: true, rest: traceKeyRestNow(), T: surfsNoted(lastTrace, true), ms: lastTraceMs, V: [...VSRC.values()] };
      } else if (kind === 'full') {
        figsFor(args.figs);
        out = { key: args.key, full: true, rest: traceKeyRestNow(), T: surfsNoted(lastTrace), ms: lastTraceMs, V: [] };
      } else if (kind === 'fullany') {
        if (!proj && args.scat && args.scat.length) { keepScat(); setLastTraceKey(null); traceScene(); }
        figsFor(args.figs);
        out = { key: args.key, any: true, rest: traceKeyRestNow(), T: surfsNoted(lastTrace), ms: lastTraceMs, V: [...VSRC.values()] };
      } else if (kind === 'closeup') {
        const srcs = popSources(), key = popKeyOf(shownBeams(), srcs);
        if (bench.key !== key) bench = { key, R: popRun(shownBeams(), srcs, {}) };
        if (key === args.key) { out = closeupImage(bench.R.segs, args.view, args.step, args.log); transfer.push(out.img.data.buffer); }
        else out = { mismatch: true };      } else if (kind === 'run') {
        // the bench's field run, without the bench's drawing of it (for the 3D view's render workers)
        const srcs = popSources(), key = popKeyOf(shownBeams(), srcs);
        if (bench.key !== key) bench = { key, R: popRun(shownBeams(), srcs, {}) };
        // (never its drawing: a run kept from a 'bench' job has handed its drawn slices to the page already, and sending
        // them again failed the worker, DataCloneError, after which the page did every field itself)
        out = { key, R: fwPackRun(bench.R, transfer, true) };
      } else if (volKind) {
        // a render worker's share of the 3D field: the segments' starting fields as the field worker
        // worked them out, carried on from there, here
        // (each with its beam as the page has it, every moment's where a quick drive is seen at its mean; a source that only the
        // trace makes, light out of a fibre, is not known without it)
        const traced = untraced && args.segs.some(q => !project.elements.some(e => e.id === q.src)); if (traced) traceNow();
        const segs = args.segs.map(q => Object.assign({}, q, { src: getEl(q.src), leg: legAlong(q.eng === '2d' ? popLeg2(q.F0) : popLeg(q.F0), q.b) }));
        if (kind === 'volplan') out = volPlan(segs, args.tab, args.n, args.bb);
        else {
          out = Object.assign(volData(segs, args.tab, args.bb, new Map(args.only)), { traced: traced || !untraced });      // (traced: said for the tests)
          for (const v of out.segs) transfer.push(v.I.buffer, v.ts.buffer, v.rmax.buffer, v.pack.buffer);
        }
      } else if (kind === 'vol3d') {
        const srcs = popSources(), key = popKeyOf(shownBeams(), srcs);
        if (bench.key !== key) bench = { key, R: popRun(shownBeams(), srcs, {}) };
        if (key === args.key) {
          // one share of a pooled job, or all of it
          out = Object.assign(volData(bench.R.segs, args.tab, args.bb, null), { cut: runLeftOut(bench.R), said: runSaid(bench.R) });
          for (const v of out.segs) transfer.push(v.I.buffer, v.ts.buffer, v.rmax.buffer, v.pack.buffer);
        }
        else out = { mismatch: true };
      }
      if (out && out.R && (kind === 'bench' || kind === 'run')) for (const part of fwPackParts(out.R)) self.postMessage({ id, part });
      self.postMessage({ id, ok: true, out, cav: fwPackCavities(before) }, transfer);
    } catch (err) {
      setPopCoarse(0);
      self.postMessage({ id, ok: false, err: String((err && err.stack) || err) });
    } finally { hooks.scatHeld = heldWas; runTold.said = runTold.done = hooks.jobSaid = () => {}; }
  };
  /* A particle's scattering (the Scattering tab's own worker, and a sweep's steps solved ahead): its progress as it goes,
     then the answer; or its trap, asked for apart. args.sets: a sweep's values for the step, set as the page sets them.
     The bench is loaded again only when it is not the one already loaded as it was sent. */
  const tick = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
  async function particleJob(m) {
    const { id, kind, proj, args } = m;
    try {
      if (m.mods) modAbsorb(m.mods);
      if (args && 'cavx' in args) setCavExperimental(args.cavx);
      if (proj && (proj !== lastProj || dirty || m.mods)) { wLoad = JSON.parse(proj).cavLoad || null; loadBench(proj); traceScene(); bench = { key: null, R: null }; lastProj = proj; dirty = false; if (wLoad) lastTrace.cavLoad = wLoad; }
      if (args.sets && args.sets.length) { loopStep(); setStep(args.sets); traceScene(); dirty = true; }
      const el = getEl(args.id), J = el && scatterPrep(el);
      if (!J) { self.postMessage({ id, ok: true, out: { key: null, S: null } }); return; }
      // (a trap this worker has solved before, a step come back to: sent again as it is)
      const tk = trapKeyOf(J.key);
      if (kind === 'trap' && trapKept.has(tk)) { self.postMessage({ id, ok: true, out: { key: J.key, T: trapKept.get(tk) } }); return; }
      // (the light at the particle, seconds of work: only for what is not kept)
      const light = () => popRun(J.beams, J.srcs, { keep: J.keep, bare: true });
      if (kind === 'trap') { const R = light(), T = particleTrapRaw(el, R); trapKeep(tk, T); self.postMessage({ id, ok: true, out: { key: J.key, T } }); return; }
      // (an answer this worker has worked out before, a state come back to: sent again as it is)
      // (a sweep's step solved ahead on a bench slow to trace: the step traced again here with its answer, and sent with it)
      const traced = () => { if (!args.trace) return null; setLastTraceKey(null); traceScene(); return stepTrace(args.figs); };
      const was = scatFind(el.id, J.key, true);
      if (was && (was.S.trapRaw || !args.trap)) { self.postMessage({ id, ok: true, out: { key: J.key, S: was.S, trace: traced() } }); return; }
      const g = scatterGen(el, light(), { trap: !!args.trap });
      // (its progress ten times a second, and each new stage as it starts, however short the one before it was; a slice of
      // about 40 ms at a time, a cancel heard between them. A stage's last word is sent as the next begins, if it has
      // not been: a solve done within a tenth of a second still says where its residual ended.)
      let r = g.next(), t = 0, stage = '', slice = Date.now(), unsent = null;
      while (!r.done) {
        const now = Date.now();
        if (r.value.stage !== stage && unsent) self.postMessage({ id, prog: unsent });
        if (now - t > 100 || r.value.stage !== stage) { t = now; stage = r.value.stage; self.postMessage({ id, prog: r.value }); unsent = null; }
        else unsent = r.value;
        if (now - slice > 40) { await tick(); slice = Date.now(); if (cancelled.has(id)) { cancelled.delete(id); self.postMessage({ id, ok: true, out: { cancelled: true } }); return; } }
        r = g.next();
      }
      cancelled.delete(id);
      if (r.value && !r.value.error) scatKeep(el.id, J.key, r.value, true);
      self.postMessage({ id, ok: true, out: { key: J.key, S: r.value, trace: r.value && !r.value.error ? traced() : null } });
    } catch (err) {
      self.postMessage({ id, ok: false, err: String((err && err.stack) || err) });
    }
  }
}

/* A field run as plain data: each segment by its beam's index and its source's id, with its
   starting field; the drawn slices as images. The page puts the rest back (fwUnpackRun). */
export function fwPackRun(R, transfer, bare, slim) {
  const segs = R.segs.map(sg => {
    let draw = null;
    if (sg.draw && !bare) {
      const bm = sg.draw.cv.transferToImageBitmap();
      transfer.push(bm);
      draw = Object.assign({}, sg.draw, { cv: bm });
      if (sg.draw.lin) transfer.push(sg.draw.lin.buffer, sg.draw.gs.buffer);
    }
    // (of a mean over several moments: its own beam with it, which the page's trace, of one of them, has not)
    const own = R.beams && R.beams.parts ? { at: R.beams.at[sg.i], b: plainBeam(sg.b) } : undefined;
    return { i: sg.i, own, src: sg.src.id, eng: sg.eng, F0: slim && sg.eng === '2d' ? fieldSlim(sg.F0) : sg.F0, root: sg.root, clipped: sg.clipped, repr: sg.repr, boost: sg.boost, mode: sg.mode, coh: sg.coh, draw };
  });
  return { segs, notes: R.notes, ms: R.ms };
}

/* A packed run's starting fields, taken out of it to go ahead of it in lots of about PART_BYTES, [segment, field]: a bench of
   hundreds of 2D legs has most of a gigabyte of them, and the page, which reads a message in one go, stood still for as
   long as that took. Between lots it draws and answers. The page puts them back (page/workers.js fwReply). None for a run
   small enough to go whole */
const PART_BYTES = 16e6;
export function fwPackParts(P) {
  const size = F => { let n = 0; for (const k in F) if (ArrayBuffer.isView(F[k])) n += F[k].byteLength; return n; };
  const all = P.segs.map(sg => size(sg.F0));
  if (all.reduce((q, n) => q + n, 0) <= 2 * PART_BYTES) return [];
  const lots = []; let lot = null, held = 0;
  P.segs.forEach((sg, i) => {
    if (!all[i]) return;
    if (!lot || held + all[i] > PART_BYTES) { lots.push(lot = []); held = 0; }
    lot.push([i, sg.F0]); held += all[i]; sg.F0 = null;
  });
  return lots;
}

/* a screen's figures without their functions (diffFns puts them back) */
export function fwPackD(D) {
  if (!D) return null;
  const o = {};
  for (const k in D) if (typeof D[k] !== 'function') o[k] = D[k];
  return o;
}

/* the cavities a job solved, for the cards; their responses rebuilt from the Krylov space */
export function fwPackCavities(before) {
  const out = [], pr = r => r && { Q: r.Q, H: r.H, m: r.m, beta: r.beta, scan: r.scan, dLock: r.dLock, P0: r.P0, Plock: r.Plock };
  for (const [k, v] of cavSolved) {
    if (v.trace !== lastTrace || (before && before.get(k) === v)) continue;
    out.push({ k, eng: v.eng, delta: v.delta, mode: v.mode, launch: v.launch, scale: v.scale, res: pr(v.res), others: (v.others || []).map(o => ({ delta: o.delta, launch: o.launch, mode: o.mode, scale: o.scale, res: pr(o.res) })) });
  }
  return out;
}
