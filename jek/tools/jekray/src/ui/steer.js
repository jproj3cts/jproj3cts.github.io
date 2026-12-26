import { TEST_MODE } from '../../../shared/core/runtime.js';
import { ELEC } from '../engines/elec.js';
import { lastTraceMs, traceScene } from '../engines/trace.js';
import { CLOCK, clockT, setClockT } from '../state/clock.js';
import { popState } from '../engines/beam-tree.js';
import { requestRender } from './render.js';
import { studyJob } from './optimise.js';
import { recHolds } from '../io/video.js';
import { FIELD_FRAMES, clockIdle, commonPeriod, fieldFrames, fieldWanted, keepFrame, playing, renderedPeriod, sampleShown, sweepHolding, sweepJob } from './sweeps.js';

/* Steering mirrors on the page: a mirror whose drive has a slow tone (up to STEER_SLOW_HZ) is shown moving, along the
   bench's clock (state/clock.js), the one the sweeps play on. With rays and beams the bench is traced again as often as
   its trace allows (never more than a third of the time). Where the diffracted field is on show the mirror goes through its
   drives' cycle in FIELD_FRAMES steps, as a sweep does: each is shown until its field is, the clock held for it, and the
   field kept, so the next time round it is there. (Moved on at every moment the field was let go for the next place, and
   never came.) While sweeps play over a field rendered ahead, their steps have the mirror at the step's time
   (ui/optimise.js tick). With no slow drive it is left at the drives' mean. A quicker drive is not drawn: the mirror
   stands at its mean and the photodiodes follow it (engines/elec.js). */
const STEER_WAIT_MS = 30000;            // the longest a step waits for its field (one that never comes does not stop the mirror)
let steerPlaying = false, steerNext = 0, steerStep = null, steerSince = 0;
const steerDraw = () => { traceScene(); requestRender(); };
function steerTick() {
  if (studyJob || (typeof document !== 'undefined' && document.hidden)) return;       // (a study: every step of it at the one instant)
  if (!ELEC.steerMoving()) {
    if (steerPlaying) { steerPlaying = CLOCK.live = false; CLOCK.at = steerStep = null; steerDraw(); }
    return;
  }
  steerPlaying = CLOCK.live = true;
  // (a recording, or a sweep's field being rendered, puts the bench at its own steps)
  if (recHolds() || sweepHolding() || (sweepJob && !sweepJob.layered) || (playing.size && renderedPeriod())) { steerStep = null; return; }
  clockIdle();
  const now = performance.now(), P = !playing.size && fieldWanted() ? commonPeriod(ELEC.steerRates().map(freq => ({ freq }))) : null;
  if (P) { steerFieldStep(now, P, FIELD_FRAMES); return; }
  steerStep = null;
  if (now < steerNext) return;
  CLOCK.at = null;
  steerDraw();
  steerNext = now + Math.max(40, 3 * (lastTraceMs || 0));
}
/* the mirror at step n of its drives' cycle, P seconds long, its field waited for and kept */
function steerFieldStep(now, P, n) {
  const want = Math.round(clockT * n / P), shown = steerStep !== null && (TEST_MODE || sampleShown());       // (the tests' page works no field out live: none to wait for)
  if (shown && popState.key && popState.result && !fieldFrames.bench.has(popState.key)) keepFrame(fieldFrames.bench, popState.key, popState.result);
  if (steerStep !== null && want !== steerStep && !shown && now - steerSince < STEER_WAIT_MS) { setClockT((steerStep + 0.49) * P / n); return; }
  if (want === steerStep) return;
  steerStep = want; steerSince = now;
  CLOCK.at = ((want % n) + n) % n * P / n;
  steerDraw();
}
export const steerIsPlaying = () => steerPlaying;
export function wireSteer() { setInterval(steerTick, 40); }
