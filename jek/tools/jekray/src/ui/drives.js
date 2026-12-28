import { TEST_MODE } from '../../../shared/core/runtime.js';
import { h } from '../../../shared/ui/dom.js';
import { ELEC, SLOW_HZ, elecLeft, readAhead } from '../engines/elec.js';
import { fmtHz, fmtTime } from '../core/format.js';
import { lastTraceMs, traceScene } from '../engines/trace.js';
import { lockRun, loopSystem } from '../engines/loop.js';
import { benchView, CLOCK, clockT, driveRuns, drivesHold, LOCK_ID, LOCK_SHOW, setClockT, SLOW_CYCLE } from '../state/clock.js';
import { getEl, selected } from '../state/elements.js';
import { popState } from '../engines/beam-tree.js';
import { requestRender } from './render.js';
import { viewSwitchShown } from './view-switch.js';
import { studyJob, updateSweepButtons } from './optimise.js';
import { recHolds } from '../io/video.js';
import { bindSync, syncPanel } from './panel.js';
import { FIELD_FRAMES, clockIdle, commonPeriod, fieldFrames, fieldWanted, keepFrame, playing, renderedPeriod, sampleShown, sweepBenchEdited, sweepHolding, sweepJob } from './sweeps.js';
import { sayText } from './say.js';
import { midDrag } from '../page/workers.js';

/* The bench seen in time. Every drive goes by the one clock (state/clock.js), and the bench is seen one of three ways:
   Steady state, what a drive's cycle averages to, which a bench opens in; Live, in real time, a drive up to 5 Hz seen moving
   and a quicker one at its average; and Slow motion, the clock slowed so that the drive followed (the quickest, or the one
   chosen) goes through a cycle in SLOW_CYCLE seconds, quicker ones averaged. Play and Pause run and hold that clock.
   With rays and beams the bench is traced again as often as its trace allows (never more than half of the time, or a third where a trace takes 50 ms). Where
   the diffracted field is on show the drives go through their cycle in FIELD_FRAMES steps, as a sweep does: each is shown
   until its field is, the clock held for it, and the field kept, so the next time round it is there. (Moved on at every
   moment the field was let go for the next place, and never came.) While sweeps play over a field rendered ahead, their
   steps have the drives at the step's time (ui/optimise.js tick). */
const DRIVE_WAIT_MS = 30000;            // the longest a step waits for its field (one that never comes does not stop the drives)
let driving = false, driveNext = 0, driveStep = null, driveSince = 0;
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
function driveTick() {
  if (studyJob || (typeof document !== 'undefined' && document.hidden)) return;       // (a study: every step of it at the one instant)
  keepAll(); elecLeft(); aheadSoon();
  if (!(CLOCK.on && CLOCK.on.size) || !ELEC.drivesMoving()) {
    if (driving) { driving = false; CLOCK.at = CLOCK.step = driveStep = null; driveDraw(); }
    return;
  }
  driving = true;
  // (a recording, or a sweep's field being rendered, puts the bench at its own steps)
  if (recHolds() || sweepHolding() || (sweepJob && !sweepJob.layered) || (playing.size && renderedPeriod())) { CLOCK.step = driveStep = null; return; }
  clockIdle();
  const now = performance.now(), P = !playing.size && fieldWanted() ? commonPeriod(ELEC.driveRates().map(freq => ({ freq }))) : null;
  if (P) { CLOCK.step = null; driveFieldStep(now, P, FIELD_FRAMES); return; }
  driveStep = null;
  if (now < driveNext) return;
  // (a sweep's step has the bench traced with the drives at that moment too: only where a sweep's steps are further
  // apart than the drives' own do the drives move between them)
  const t = lastTraceMs || 0, pace = Math.max(40, (t < 50 ? 2 : 3) * t);
  // (to the nearest of this timer's own turns, 40 ms apart)
  if (playing.size && now - CLOCK.swept < pace - 20) return;
  CLOCK.at = null; CLOCK.step = clockT;
  // (with a sweep stepping quickly, traced as it is drawn: its next step may come first, and stands for both)
  if (playing.size && now - CLOCK.swept < 250) requestRender(); else driveDraw();
  driveNext = now + pace - 20;
}
/* the bench at step n of its drives' cycle, P seconds long, its field waited for and kept */
function driveFieldStep(now, P, n) {
  const want = Math.round(clockT * n / P), shown = driveStep !== null && (TEST_MODE || sampleShown());       // (the tests' page works no field out live: none to wait for)
  if (shown && popState.key && popState.result && !fieldFrames.bench.has(popState.key)) keepFrame(fieldFrames.bench, popState.key, popState.result);
  if (driveStep !== null && want !== driveStep && !shown && now - driveSince < DRIVE_WAIT_MS) { setClockT((driveStep + 0.49) * P / n); return; }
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
const slowRate = () => { const g = driveFollowed(); return !g ? 1 : g.lock ? Math.min(1, g.run / LOCK_SHOW) : Math.min(1, 1 / (SLOW_CYCLE * g.f)); };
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
const viewDone = () => {
  if (!ELEC.drivesMoving() && !playing.size) { driving = false; CLOCK.at = driveStep = null; }
  driveDraw(); sweepBenchEdited(); syncPanel(); updateSweepButtons(); viewSwitchShown();
};
/* the bench's view: 'steady', 'live' or 'slow', and which drive Slow motion follows (left out: as it was). Live and Slow
   motion run from the moment they are picked */
export function setView(view, follow) {
  if (follow !== undefined) { CLOCK.follow = follow; servoPicked = false; }
  // (with a servo selected, its lock first, unless another was chosen)
  else if (view === 'slow' && (CLOCK.follow === null || servoPicked)) { const Sys = loopSystem(), S = selected(); servoPicked = !!Sys && Sys.servos.includes(S) && S.lock !== 'off'; CLOCK.follow = servoPicked ? LOCK_ID : null; }
  if (!CLOCK.on) return;
  CLOCK.on.clear(); CLOCK.kept = CLOCK.step = null; CLOCK.slow = view === 'slow'; setRate(view === 'slow' ? slowRate() : 1); CLOCK.at = driveStep = null; CLOCK.run = runNow();
  if (view !== 'steady') for (const g of driveFollows()) CLOCK.on.set(g.id, null);
  if (CLOCK.run) setClockT(0);        // (from the servo engaging)
  viewDone();
}
/* the drives' clock run (from Steady state: Live), or held where it is; swept: with the bench's sweeps, played beside them
   (a lock alone is left where it ends then: its Slow motion would slow the sweeps with it) */
export function drivesPlayAll(swept) {
  if (benchView() === 'steady') { if (ELEC.driveAll().length) setView('live'); else if (!swept && driveFollows().length) setView('slow'); return; }
  const held = [...CLOCK.on.values()].find(v => typeof v === 'number');
  // (the clock is taken up where it was paused)
  if (held !== undefined && !playing.size) setClockT(held);
  for (const id of CLOCK.on.keys()) CLOCK.on.set(id, null);
  viewDone();
}
export function drivesPause() { drivesHold(); viewDone(); }
export const drivesHeld = () => !!CLOCK.on && CLOCK.on.size > 0 && ![...CLOCK.on.values()].includes(null);
/* "1 s = 250 ns": how much of the bench's time goes by in a second of ours */
export const slowSaid = () => { const r = CLOCK.rate; return '1 s = ' + (r < 0.9995e-9 ? +(r * 1e12).toPrecision(3) + ' ps' : fmtTime(r)); };
/* what drives what, in words: "Signal generator, 1 Hz" and "EOM (mod), AOM (rf)" */
export const driveFrom = g => g.lock ? 'Servo lock, ' + fmtTime(g.run) : g.from.map(id => (getEl(id) || {}).name || id).join(', ') + ', ' + fmtHz(g.f);
export const driveTo = g => g.to.map(d => (d.port ? d.el.name + ' (' + d.port + ')' : d.el.name)).join(', ');
/* a drive as it is now: its frequency may have been changed since its row was made */
const driveNow = g => ELEC.driveAll().find(q => q.id === g.id) || g;
/* Play or Pause, and what a drive is doing, in a list's row (icon) or a part's panel; kept up to date. It is the bench's
   own Play: every drive goes by the one clock */
export function driveButtons(g, icon) {
  const now = () => driveNow(g);
  const runs = () => benchView() !== 'steady' && driveRuns(g.id);
  const btn = h('button', { class: 'rt-play' + (icon ? ' rt-play-icon' : ''), type: 'button', onclick: () => (runs() ? drivesPause() : drivesPlayAll()) });
  const say = h('span');
  bindSync(btn, () => {
    const on = runs(), v = benchView();
    sayText(btn, icon ? (on ? '\u275a\u275a' : '\u25b6') : on ? 'Pause' : 'Play');
    btn.title = (on ? 'Pause' : 'Play') + ' the bench’s drives';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', (on ? 'Pause ' : 'Play ') + driveFrom(now()));
  });
  // (kept up by itself: a button is let be as the light is traced again, ui/panel.js syncTraced)
  bindSync(say, () => {
    const on = runs(), v = benchView();
    const seen = now().f * CLOCK.rate <= SLOW_HZ * (1 + 1e-9);
    sayText(say, v === 'steady' ? 'its average (Steady state)' : !seen ? 'its average (too quick to see' + (v === 'live' ? ': Slow motion shows it)' : ' here)') : (on ? '' : 'paused, ') + (v === 'slow' ? 'in slow motion, ' + slowSaid() : 'live'));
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
