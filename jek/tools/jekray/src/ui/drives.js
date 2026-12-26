import { TEST_MODE } from '../../../shared/core/runtime.js';
import { h } from '../../../shared/ui/dom.js';
import { ELEC } from '../engines/elec.js';
import { fmtHz } from '../core/format.js';
import { lastTraceMs, traceScene } from '../engines/trace.js';
import { CLOCK, clockShown, clockT, driveRuns, setClockT } from '../state/clock.js';
import { getEl } from '../state/elements.js';
import { popState } from '../engines/beam-tree.js';
import { requestRender } from './render.js';
import { studyJob, updateSweepButtons } from './optimise.js';
import { recHolds } from '../io/video.js';
import { bindSync, syncPanel } from './panel.js';
import { FIELD_FRAMES, clockIdle, commonPeriod, fieldFrames, fieldWanted, keepFrame, playing, renderedPeriod, sampleShown, sweepBenchEdited, sweepHolding, sweepJob } from './sweeps.js';

/* Drives on the page: a part driven slowly enough to watch (engines/elec.js SLOW_HZ: a laser, a modulator, a stretcher, a
   mirror, a chopper) stands at its drive's mean until Play is pressed, in its panel, its generator's or the Sweeps dock,
   and then moves along the bench's clock (state/clock.js), the one the sweeps play on. Pause leaves it where it is.
   With rays and beams the bench is traced again as often as its trace allows (never more than a third of the time). Where
   the diffracted field is on show the drives go through their cycle in FIELD_FRAMES steps, as a sweep does: each is shown
   until its field is, the clock held for it, and the field kept, so the next time round it is there. (Moved on at every
   moment the field was let go for the next place, and never came.) While sweeps play over a field rendered ahead, their
   steps have the drives at the step's time (ui/optimise.js tick). A quicker drive is not drawn: the part stands at its
   mean and the photodiodes follow it. */
const DRIVE_WAIT_MS = 30000;            // the longest a step waits for its field (one that never comes does not stop the drives)
let driving = false, driveNext = 0, driveStep = null, driveSince = 0;
const driveDraw = () => { traceScene(); requestRender(); };
function driveTick() {
  if (studyJob || (typeof document !== 'undefined' && document.hidden)) return;       // (a study: every step of it at the one instant)
  if (!(CLOCK.on && CLOCK.on.size) || !ELEC.drivesMoving()) {
    if (driving) { driving = false; CLOCK.at = driveStep = null; driveDraw(); }
    return;
  }
  driving = true;
  // (a recording, or a sweep's field being rendered, puts the bench at its own steps)
  if (recHolds() || sweepHolding() || (sweepJob && !sweepJob.layered) || (playing.size && renderedPeriod())) { driveStep = null; return; }
  clockIdle();
  const now = performance.now(), P = !playing.size && fieldWanted() ? commonPeriod(ELEC.driveRates().map(freq => ({ freq }))) : null;
  if (P) { driveFieldStep(now, P, FIELD_FRAMES); return; }
  driveStep = null;
  if (now < driveNext) return;
  CLOCK.at = null;
  driveDraw();
  driveNext = now + Math.max(40, 3 * (lastTraceMs || 0));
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
/* a drive played, paused where it is, or put back to its mean */
function driveSet(ids, how) {
  for (const id of ids) {
    if (how === 'play') {
      const held = CLOCK.on.get(id);
      // (the first to run: the clock is taken up where it was paused)
      if (typeof held === 'number' && !playing.size && ![...CLOCK.on.values()].includes(null)) setClockT(held);
      CLOCK.on.set(id, null);
    } else if (how === 'pause') { if (driveRuns(id)) CLOCK.on.set(id, clockShown()); } else CLOCK.on.delete(id);
  }
  if (!ELEC.drivesMoving() && !playing.size) { driving = false; CLOCK.at = driveStep = null; }
  driveDraw(); sweepBenchEdited(); syncPanel(); updateSweepButtons();
}
export const drivePlay = id => driveSet([id], 'play');
export const drivePause = id => driveSet([id], 'pause');
export const driveBack = id => driveSet([id], 'back');
export const drivesPlayAll = () => { const G = ELEC.driveGroups(); if (G.length) driveSet(G.map(g => g.id), 'play'); };
/* what drives what, in words: "Signal generator, 1 Hz" and "EOM (mod), AOM (rf)" */
export const driveFrom = g => g.from.map(id => (getEl(id) || {}).name || id).join(', ') + ', ' + fmtHz(g.f);
export const driveTo = g => g.to.map(d => (d.port ? d.el.name + ' (' + d.port + ')' : d.el.name)).join(', ');
/* a drive's Play, and the way back to its mean once it has been moved; kept up to date (icon: a list's row) */
export function driveButtons(g, icon) {
  const btn = h('button', { class: 'rt-play' + (icon ? ' rt-play-icon' : ''), type: 'button', onclick: () => (driveRuns(g.id) ? drivePause(g.id) : drivePlay(g.id)) });
  const back = h('button', { class: 'rt-link', type: 'button', title: 'What it drives stands at the drive’s average again', onclick: () => driveBack(g.id) }, 'Back to its average');
  const say = h('span');
  bindSync(btn, () => {
    const on = driveRuns(g.id), held = CLOCK.on.has(g.id) && !on;
    btn.textContent = icon ? (on ? '\u275a\u275a' : '\u25b6') : on ? 'Pause' : 'Play';
    btn.title = on ? 'Pause' : 'Play';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', (on ? 'Pause ' : 'Play ') + driveFrom(g));
    say.textContent = on ? 'Playing' : held ? 'Paused' : 'At its average';
    back.hidden = !held;
  });
  return { btn, say, back };
}
/* the line in a part's panel: the drives it is moved by, or that it makes, each with its Play */
export function driveSection(el) {
  const G = ELEC.driveGroups().filter(g => g.from.includes(el.id) || g.to.some(d => d.el === el));
  return G.map(g => {
    const B = driveButtons(g), own = g.from.includes(el.id);
    return h('div', { class: 'rt-driveline' }, B.btn, h('span', null, own && el.type !== 'chopper' ? 'Moves ' + driveTo(g) + ': ' : own ? 'Its blade: ' : 'Driven by ' + driveFrom(g) + ': ', B.say, ' ', B.back));
  });
}
export function wireDrives() { CLOCK.on = new Map(); setInterval(driveTick, 40); }
