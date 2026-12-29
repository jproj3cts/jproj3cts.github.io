import { TEST_MODE } from '../../../shared/core/runtime.js';
import { h } from '../../../shared/ui/dom.js';
import { ELEC, ELEC_IN, elecLeft, readAhead } from '../engines/elec.js';
import { fmtHz, fmtTime } from '../core/format.js';
import { dropTraceStore, lastTraceMs, traceScene } from '../engines/trace.js';
import { lockRun, loopSystem } from '../engines/loop.js';
import { benchView, CLOCK, CLOCK_ID, clockT, driveRuns, drivesHold, heldAlone, LOCK_ID, LOCK_SHOW, setClockT, viewTime } from '../state/clock.js';
import { getEl, selected } from '../state/elements.js';
import { popState } from '../engines/beam-tree.js';
import { requestRender } from './render.js';
import { viewSwitchShown } from './view-switch.js';
import { studyJob, updateSweepButtons } from './optimise.js';
import { recHolds } from '../io/video.js';
import { bindSync, syncPanel } from './panel.js';
import { FIELD_FRAMES, allSweeps, clockIdle, commonPeriod, fieldFrames, fieldWanted, keepFrame, pauseAll, playAll, playing, renderedPeriod, sampleShown, setFramesLast, sweepBenchEdited, sweepHolding, sweepJob } from './sweeps.js';
import { FINER, finerAsk } from './finer.js';
import { sayText } from './say.js';
import { midDrag } from '../page/workers.js';

/* The bench seen in time. Every drive goes by the one clock (state/clock.js), and the bench is seen one of three ways:
   Steady state, what a drive's cycle averages to, which a bench opens in; Live, in real time, a drive up to 5 Hz seen moving
   and a quicker one at its average; and Slow motion, the clock slowed so that the drive followed (the quickest, or the one
   chosen) goes through a cycle in 2, 4 or 8 s (CLOCK.cycle), quicker ones averaged. Play and Pause run and hold that clock, and
   the sweeps with it. A drive's own row pauses that drive alone: held as a level (CLOCK.hold), the clock going on for the rest.
   With rays and beams the bench is traced again as often as its trace allows (never more than half of the time, or a third where a trace takes 50 ms). Where
   the diffracted field is on show the drives go through their cycle in FIELD_FRAMES steps, as a sweep does: each is shown
   until its field is, the clock held for it, and the field kept, so the next time round it is there. (Moved on at every
   moment the field was let go for the next place, and never came.) While sweeps play over a field rendered ahead, their
   steps have the drives at the step's time (ui/optimise.js tick). */
const DRIVE_WAIT_MS = 30000;            // the longest a step waits for its field (one that never comes does not stop the drives)
export let stepsTaken = 0;               // (the drives' own steps with rays and beams, counted for the tests' page: J.work)
let driving = false, driveNext = 0, driveStep = null, driveSince = 0;
/* the traces kept for the steps of the drives' cycle let go, as a sweep's are, once the bench is back at rest (paused, they are its) */
const tracesDrop = () => { if (!playing.size && benchView() === 'steady') dropTraceStore(); };
const driveDraw = () => { traceScene(); requestRender(); };
/* the photodiodes read ahead, one at a time while the page has nothing else to do (engines/elec.js readAhead): not with a
   hand on the bench, a sweep playing, or the bench's own light still to come */
let aheadAsked = false, aheadNext = 0;
function aheadSoon() {
  if (aheadAsked || performance.now() < aheadNext || TEST_MODE || typeof window === 'undefined' || typeof window.requestIdleCallback !== 'function') return;
  aheadAsked = true;
  // (in Live a turn waits for the page to be idle no longer than a tick or two: there is always the next moment to draw)
  window.requestIdleCallback(() => { aheadAsked = false; if (!midDrag() && !playing.size && !studyJob && !readAhead()) aheadNext = performance.now() + 1000; }, { timeout: 80 });
}
const drivePace = (t = lastTraceMs || 0) => Math.max(40, (t < 50 ? 2 : 3) * t);
function driveTick() {
  if (studyJob || (typeof document !== 'undefined' && document.hidden)) return;       // (a study: every step of it at the one instant)
  keepAll(); elecLeft(); aheadSoon();
  if (!(CLOCK.on && CLOCK.on.size) || !ELEC.drivesMoving()) {
    if (driving) { driving = false; CLOCK.at = CLOCK.step = driveStep = null; tracesDrop(); driveDraw(); }
    return;
  }
  driving = true;
  // (a recording, or a sweep's field being rendered, puts the bench at its own steps)
  if (recHolds() || sweepHolding() || (sweepJob && !sweepJob.layered) || (playing.size && renderedPeriod())) { CLOCK.step = driveStep = null; return; }
  clockIdle();
  const now = performance.now(), P = !playing.size && fieldWanted() ? commonPeriod(ELEC.driveRates().map(freq => ({ freq }))) : null;
  if (P) { CLOCK.step = null; driveFieldStep(now, P); return; }
  driveStep = null;
  if (now < driveNext) return;
  // (a sweep's step has the bench traced with the drives at that moment too: only where a sweep's steps are further
  // apart than the drives' own do the drives move between them)
  const pace = drivePace();
  // (to the nearest of this timer's own turns, 40 ms apart)
  if (playing.size && now - CLOCK.swept < pace - 20) return;
  CLOCK.at = null; CLOCK.step = clockT; stepsTaken++;
  // (with a sweep stepping quickly, traced as it is drawn: its next step may come first, and stands for both)
  driveNext = now + pace - 20;
  if (playing.size && now - CLOCK.swept < 250) { requestRender(); return; }
  driveDraw();
  // (paced by what this turn's trace took of the page, not by the one before, made at the click on Play: a bench's first takes
  // many times the next, and after one of 1.8 s the picture stood still for 5.4 s with nothing said)
  driveNext = now + drivePace(Math.min(lastTraceMs || 0, performance.now() - now)) - 20;
}
/* the bench at step n of its drives' cycle, P seconds long, its field waited for and kept */
/* the steps the cycle goes through: FIELD_FRAMES, and once each of them has been shown whole (seen) those between as they come in
   (ui/finer.js); FIELD_FRAMES again for another bench, or another cycle */
let ROUND = { n: 0, P: 0, seen: new Set(), edits: 0 };
export const driveSteps = () => ROUND.n;
function driveFieldStep(now, P) {
  if (ROUND.P !== P || ROUND.edits !== FINER.edits) { if (ROUND.n !== FIELD_FRAMES) driveStep = null; ROUND = { n: FIELD_FRAMES, P, seen: new Set(), edits: FINER.edits }; FINER.room = 0; }
  const n = ROUND.n;
  const want = Math.round(clockT * n / P), shown = driveStep !== null && (TEST_MODE || sampleShown());       // (the tests' page works no field out live: none to wait for)
  if (shown && popState.key && popState.result && !fieldFrames.bench.has(popState.key)) keepFrame(fieldFrames.bench, popState.key, popState.result);
  if (driveStep !== null && want !== driveStep && !shown && now - driveSince < DRIVE_WAIT_MS) { setClockT((driveStep + 0.49) * P / n); return; }
  if (shown && driveStep !== null) {
    ROUND.seen.add(((driveStep % n) + n) % n);
    const F = ROUND;
    if (F.seen.size >= n) finerAsk({ base: F, n, P, setsAt: (i, m) => [[CLOCK_ID, '', i * P / m]], live: () => ROUND === F && F.n === n && driving && !playing.size && ELEC.drivesMoving(), ready: setFramesLast, take: m => { ROUND = { n: m, P, seen: new Set(), edits: F.edits }; driveStep = null; requestRender(); } });
  }
  if (want === driveStep) return;
  driveStep = want; driveSince = now;
  CLOCK.at = ((want % n) + n) % n * P / n;
  driveDraw();
}
export const drivesPlaying = () => driving;
/* what Slow motion can follow: the drives, and a servo's lock, its run played from the servo engaging to where the loop ends */
export function driveFollows() { const A = ELEC.driveAll(), L = lockRun(); return L ? [...A, L] : A; }
/* the one it does: { id, from, to, f }, or null with none */
export function driveFollowed() { const A = driveFollows(); return A.find(g => g.id === CLOCK.follow) || A[0] || null; }
const slowRate = () => { const g = driveFollowed(); return !g ? 1 : g.lock ? Math.min(1, g.run / LOCK_SHOW) : Math.min(1, 1 / (CLOCK.cycle * g.f)); };
const runNow = () => { const g = CLOCK.slow ? driveFollowed() : null; return g && g.lock && !playing.size ? g.run : null; };
/* (a drive wired in while the bench is seen moving moves with the rest; one whose speed is changed is followed at its new one) */
export function keepAll() {
  if (!CLOCK.on || !CLOCK.on.size && !CLOCK.kept) return;
  if (!CLOCK.on.size) {
    // (a drive again, on a bench that lost its last: seen as it was)
    const A = driveFollows(), { slow, held } = CLOCK.kept;
    if (!A.length) return;
    CLOCK.slow = slow; CLOCK.kept = null; for (const g of A) CLOCK.on.set(g.id, held);
  } else if (!driveFollows().length) {
    CLOCK.kept = { slow: CLOCK.slow, held: [...CLOCK.on.values()][0] }; CLOCK.on.clear(); CLOCK.slow = false; CLOCK.run = CLOCK.step = null; setRate(1); viewDone();
    return;
  }
  if (CLOCK.hold.size && [...CLOCK.hold].some(([k, q]) => !ELEC.driveAll().some(g => g.id === q.id && g.to.some(d => heldKey(d) === k)))) setHold([]);
  const A = driveFollows(), held = [...CLOCK.on.values()][0], r = CLOCK.slow ? slowRate() : 1;
  if (A.length !== CLOCK.on.size || A.some(g => !CLOCK.on.has(g.id))) { CLOCK.on.clear(); for (const g of A) CLOCK.on.set(g.id, held); }
  // (what says how the drives are seen, in the panels and over the switch, is said again: nothing else on the bench changed)
  const now = r + '|' + A.map(g => g.id + g.f).join();
  setRate(r); CLOCK.run = runNow();
  if (now !== rateSaid) { rateSaid = now; syncPanel(); viewSwitchShown(); requestRender(); }
}
let rateSaid = '', servoPicked = false;       // (servoPicked: what Slow motion follows was taken from the servo selected, not chosen)
/* the clock's rate, the sweeps playing left where they are in their cycles */
function setRate(r) { if (playing.size && r !== CLOCK.rate) setClockT(clockT * CLOCK.rate / r); CLOCK.rate = r; }
/* the lock's run is played while no sweep is (runNow): taken up as the last of them stops, not at the next thing done on the
   bench, or the paused moment would be of one time now and of another then */
export function runKept() {
  const r = CLOCK.on && CLOCK.on.size ? runNow() : CLOCK.run;
  if (r === CLOCK.run) return;
  CLOCK.run = r; viewSwitchShown(); requestRender();
}
const viewDone = () => {
  runKept();
  if (!ELEC.drivesMoving() && !playing.size) { driving = false; CLOCK.at = driveStep = null; }
  tracesDrop();
  driveDraw(); sweepBenchEdited(); syncPanel(); updateSweepButtons(); viewSwitchShown();
};
/* the bench's view: 'steady', 'live' or 'slow', and which drive Slow motion follows (left out: as it was). Live and Slow
   motion run from the moment they are picked */
export function setView(view, follow) {
  if (follow !== undefined) { CLOCK.follow = follow; servoPicked = false; }
  // (with a servo selected, its lock first, unless another was chosen)
  else if (view === 'slow' && (CLOCK.follow === null || servoPicked)) { const Sys = loopSystem(), S = selected(); servoPicked = !!Sys && Sys.servos.includes(S) && S.lock !== 'off'; CLOCK.follow = servoPicked ? LOCK_ID : null; }
  if (!CLOCK.on) return;
  // (a drive held by itself stays so from Live to Slow motion and back. From Steady state the clock begins at nought)
  if (view === 'steady' || drivesHeld()) setHold([]);
  if (benchView() === 'steady' && !playing.size) setClockT(0);
  CLOCK.on.clear(); CLOCK.kept = CLOCK.step = null; CLOCK.slow = view === 'slow'; setRate(view === 'slow' ? slowRate() : 1); CLOCK.at = driveStep = null; CLOCK.run = runNow();
  if (view !== 'steady') for (const g of driveFollows()) CLOCK.on.set(g.id, null);
  if (CLOCK.run) setClockT(0);        // (from the servo engaging)
  viewDone();
}
/* the cycle in Slow motion, so many seconds of ours: what plays goes on from where it is, what is paused stays there */
export function setCycle(s) {
  if (!(s > 0) || s === CLOCK.cycle) return;
  CLOCK.cycle = s;
  if (!CLOCK.slow) return;
  const r = slowRate(), k = CLOCK.rate / r;
  for (const [id, held] of CLOCK.on) if (held !== null) CLOCK.on.set(id, held * k);
  if (!playing.size) setClockT(clockT * k);
  setRate(r); CLOCK.at = CLOCK.step = driveStep = null; viewDone();
}
/* the drives' clock run (from Steady state: Live, or Slow motion where nothing on the bench is slow enough to be seen moving
   in Live), or held where it is; swept: with the bench's sweeps, played beside them, which are seen in Live
   (a lock alone is left where it ends then: its Slow motion would slow the sweeps with it) */
export function drivesPlayAll(swept) {
  setHold([]);
  if (benchView() === 'steady') { if (ELEC.driveAll().length) setView(swept || ELEC.driveGroups().length ? 'live' : 'slow'); else if (!swept && driveFollows().length) setView('slow'); return; }
  const held = [...CLOCK.on.values()].find(v => typeof v === 'number');
  // (the clock is taken up where it was paused)
  if (held !== undefined && !playing.size) setClockT(held);
  for (const id of CLOCK.on.keys()) CLOCK.on.set(id, null);
  viewDone();
}
export function drivesPause() { drivesHold(); viewDone(); }
export const drivesHeld = () => !!CLOCK.on && CLOCK.on.size > 0 && ![...CLOCK.on.keys()].some(driveRuns);
/* the bench's one Play and Pause, for all that moves on it: its drives and its sweeps */
export const benchPlays = () => playing.size > 0 || !!sweepJob || benchView() !== 'steady' && !drivesHeld();
export function playBench() { const swept = allSweeps().length > 0; drivesPlayAll(swept); if (swept) playAll(); }
export function pauseBench() { pauseAll(); viewDone(); }
/* ---------- one drive paused by itself ----------
   There is one clock, and what a photodiode reads is of one moment of it, the drives' beats with one another too: no drive
   can stand at a moment of its own. Paused while others go on it is held at its level of that moment, a steady one, and
   the bench is worked out with it there; let go, it takes up its signal where the clock is by then. With a servo's loop on
   the bench the drives are solved as one run through time, which one held would be another run of: they pause together. */
const heldKey = d => d.el.id + '|' + (d.port || '');
const setHold = L => { if (L.length || CLOCK.hold.size) CLOCK.hold = new Map(L); };
const oneRun = () => { ELEC.driveAll(); return ELEC_IN.drv.looped || !!lockRun(); };
const levelsOf = g => g.to.map(d => [heldKey(d), { id: g.id, v: ELEC.driveLevel(d) }]);
const others = id => ELEC.driveGroups().filter(g => g.id !== id && driveRuns(g.id));
export function drivePauseOne(id) {
  const g = ELEC.driveGroups().find(q => q.id === id);
  if (oneRun() || !g || !others(id).length) { drivesPause(); return; }
  setHold([...CLOCK.hold, ...levelsOf(g)]); viewDone();
}
export function drivePlayOne(id) {
  if (benchView() === 'steady' || oneRun()) { drivesPlayAll(); return; }
  // (the clock itself stood: the rest are held where it did)
  const rest = [...CLOCK.on.values()].includes(null) ? [] : ELEC.driveGroups().filter(g => g.id !== id && !heldAlone(g.id)).flatMap(levelsOf), L = [...CLOCK.hold].filter(([, q]) => q.id !== id).concat(rest);
  if (rest.length || ![...CLOCK.on.values()].includes(null)) { const held = [...CLOCK.on.values()][0]; if (held !== null && !playing.size) setClockT(held); for (const k of CLOCK.on.keys()) CLOCK.on.set(k, null); }
  setHold(L); viewDone();
}
/* "4 × slower: 1 s here is 250 ms on the bench" */
const timeOf = r => (r < 0.9995e-9 ? +(r * 1e12).toPrecision(3) + ' ps' : fmtTime(r));
const timesOf = n => { const [v, w] = n >= 0.9995e12 ? [n / 1e12, ' trillion'] : n >= 0.9995e9 ? [n / 1e9, ' billion'] : n >= 0.9995e6 ? [n / 1e6, ' million'] : [n, '']; return (+v.toPrecision(3)).toLocaleString('en-GB') + w; };
export const slowSaid = () => { const r = CLOCK.rate; return (r > 0.9995 ? 'Not slowed' : timesOf(1 / r) + ' \u00d7 slower') + ': 1 s here is ' + timeOf(r) + ' on the bench'; };
/* the moment a paused bench stands at, in its own time, to a hundredth of a cycle of what is followed, or of the slowest drive
   seen: "0.62 s"; '' where none is */
export function momentSaid() {
  const T = viewTime(), g = driveFollowed(), f = CLOCK.slow && g ? (g.lock ? 1 / g.run : g.f) : ELEC.driveRates()[0] / CLOCK.rate || Math.min(...ELEC.driveGroups().map(q => q.f));
  // (nothing on the bench is slow enough to be seen moving: all of it is at its average, at any moment)
  if (T === null || !(f > 0 && isFinite(f))) return '';
  const P = 1 / f, M = Math.max(T, P) * (1 + 1e-9), [k, u] = M >= 1 ? [1, ' s'] : M >= 1e-3 ? [1e3, ' ms'] : M >= 1e-6 ? [1e6, ' \u00b5s'] : M >= 1e-9 ? [1e9, ' ns'] : [1e12, ' ps'];
  return (T * k).toFixed(Math.max(0, Math.min(9, Math.ceil(-Math.log10(k * P / 100) - 1e-9)))) + u;
}
/* what drives what, in words: "Signal generator, 1 Hz" and "EOM (mod), AOM (rf)" */
export const driveFrom = g => g.lock ? 'Servo lock, ' + fmtTime(g.run) : g.from.map(id => (getEl(id) || {}).name || id).join(', ') + ', ' + fmtHz(g.f);
export const driveTo = g => g.to.map(d => (d.port ? d.el.name + ' (' + d.port + ')' : d.el.name)).join(', ');
/* a drive as it is now: its frequency may have been changed since its row was made */
const driveNow = g => ELEC.driveAll().find(q => q.id === g.id) || g;
/* the level a drive paused by itself is held at: "at 1.3 V", "open" */
const heldSaid = g => { const d = g.to.find(q => CLOCK.hold.has(heldKey(q))); if (!d) return ''; const v = CLOCK.hold.get(heldKey(d)).v; return !d.port ? (v > 0.5 ? 'open' : 'shut') : 'at ' + fmtVolts(v); };
const fmtVolts = v => { const a = Math.abs(v), [k, u] = a >= 0.9995 || a < 1e-9 ? [1, ' V'] : a >= 0.9995e-3 ? [1e3, ' mV'] : [1e6, ' \u00b5V']; return (+(v * k).toPrecision(3)) + u; };
/* Play or Pause, and what a drive is doing, in a list's row (icon) or a part's panel; kept up to date. It is that drive's own
   (drivePauseOne): the bench's Play, by the switch and in the Sweeps menu, is for all of them */
export function driveButtons(g, icon) {
  const now = () => driveNow(g), seen = () => ELEC.driveGroups().some(q => q.id === g.id);
  const runs = () => benchView() !== 'steady' && driveRuns(g.id);
  const btn = h('button', { class: 'rt-play' + (icon ? ' rt-play-icon' : ''), type: 'button', onclick: () => (runs() ? drivePauseOne(g.id) : drivePlayOne(g.id)) });
  const say = h('span');
  bindSync(btn, () => {
    const on = runs(), still = on && !seen();
    sayText(btn, icon ? (on ? '\u275a\u275a' : '\u25b6') : on ? 'Pause' : 'Play');
    // (at its average there is no moment to hold it at)
    btn.disabled = still;
    btn.title = still ? 'Too quick to be seen moving here, so there is nothing to pause' : on ? (oneRun() ? 'Pause the bench’s drives: with a servo’s loop they pause together' : 'Pause this drive: what it moves is held where it is, and the rest goes on') : benchView() === 'steady' ? 'Play the bench’s drives' : 'Play this drive';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', (on ? 'Pause ' : 'Play ') + driveFrom(now()));
  });
  // (kept up by itself: a button is let be as the light is traced again, ui/panel.js syncTraced)
  bindSync(say, () => {
    const v = benchView();
    sayText(say, v === 'steady' ? 'its average (Steady state)' : heldAlone(g.id) ? 'paused, held ' + heldSaid(now()) : !seen() ? 'its average (too quick to see' + (v === 'live' ? ': Slow motion shows it)' : ' here)') : !runs() ? 'paused at ' + momentSaid() : v === 'slow' ? 'in slow motion, ' + slowSaid() : 'live');
  });
  return { btn, say };
}
/* the line in a part's panel: the drives it is moved by, or that it makes, each with its Play */
export function driveSection(el) {
  const G = ELEC.driveAll().filter(g => g.from.includes(el.id) || g.to.some(d => d.el === el));
  return G.map(g => {
    const B = driveButtons(g), own = g.from.includes(el.id);
    const what = h('span');
    bindSync(what, () => { const q = driveNow(g); sayText(what, own && el.type !== 'chopper' ? 'Moves ' + driveTo(q) + ': ' : own ? 'Its blade: ' : 'Driven by ' + driveFrom(q) + ': '); });
    return h('div', { class: 'rt-driveline' }, B.btn, h('span', null, what, B.say));
  });
}
export function wireDrives() { CLOCK.on = new Map(); setInterval(driveTick, 40); }
