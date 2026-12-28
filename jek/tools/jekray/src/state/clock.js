/* ==========================================================================
   The bench's clock
   One time, in seconds, for everything on the bench that moves: a sweep's value is its waveform at this time (ui/sweeps.js),
   a slow drive's volts are its tones at it (engines/elec.js: a steering mirror stands where they put it), and a scope's
   Roll view scrolls along it (ui/instruments.js). So whatever plays together keeps step, a sweep's rendered steps and a
   recording's frames hold the drives where the clock has them, and a worker told the time answers for the bench the page
   shows.
   The page runs it (ui/sweeps.js clockIdle, ui/optimise.js tick) while something is watching it. A step of a cycle is
   shown, traced and rendered at the step's own time, whatever the clock says meanwhile (CLOCK.at).
   ========================================================================== */
export let clockT = 0;                     // seconds; advances while anything plays
/* (on: the clock running on by itself, which leaves the moment on show, CLOCK.step, as it is) */
export function setClockT(v, on) { if (!on) CLOCK.step = null; return (clockT = v); }
/* live: the drives are shown at the clock's time (off, as in a test or a script, they stand at their mean); at: the time
   of the step the bench stands at, null when it goes by the clock itself; on: which drives play, by the id of what makes
   them (a generator, a chopper), each to null while it runs or to the time it was paused at. A drive not in it stands at
   its mean. On the page it is always such a list, empty until Play is pressed (ui/drives.js); where there is none (null)
   every drive goes by live */
/* rate: how much of the drives' own time goes by in a second of the clock: 1, and far less in Slow motion, where a drive too
   quick to see is gone through in CLOCK.cycle seconds (ui/drives.js); follow: which drive that is, null for the quickest. The
   three ways a bench is seen: Steady state (no drive plays), Live and Slow motion. run: seconds, where what is followed is a
   servo's lock (LOCK_ID): the loop's run is played over and over, in LOCK_SHOW seconds with its end held a quarter as long,
   and the drives' time is the run's. kept: the view a bench was seen in when its last drive went, { slow, held }, for one that
   comes (Undo) */
export const CLOCK = { live: false, at: null, on: null, rate: 1, slow: false, follow: null, run: null, kept: null, step: null, swept: 0, hold: new Map(), cycle: 4 };
/* (step: the drives move on moment by moment, each as long as the light takes to be traced for it (ui/drives.js driveTick),
   or with each step of a sweep that plays (swept: when the last was, by performance.now()), and what is drawn between two is of the last. By the clock itself every picture was of a new
   moment, so a zoom or an open menu had the whole bench traced again for each) */
/* (hold: the drives paused by themselves while the rest go on, 'part id|port' -> { id (of the drive), v, S }: there is one time
   for all that moves, so such a drive is no signal stopped part way but a level, v, which the part is held at and every
   reading is worked out with (engines/elec.js heldAt). A new Map at each change, as what is kept goes by it. cycle: how many
   seconds of ours the drive followed takes over its cycle in Slow motion) */
export const LOCK_ID = 'lock', LOCK_SHOW = 8, LOCK_ROUND = 1.25;
const inRun = T => { if (T === null || !(CLOCK.run > 0)) return T; const P = LOCK_ROUND * CLOCK.run; return Math.min(CLOCK.run, ((T % P) + P) % P); };
export const benchView = () => (!CLOCK.on ? (CLOCK.live ? 'live' : 'steady') : !CLOCK.on.size ? 'steady' : CLOCK.slow ? 'slow' : 'live');
export const clockShown = () => (CLOCK.at !== null ? CLOCK.at : CLOCK.step !== null ? CLOCK.step : clockT);
/* the time as one of a step's values, beside the swept settings a worker is sent ([part id, path, value], sent by
   ui/sweeps.js stepSets, set by engines/sweep-store.js setStep) */
export const CLOCK_ID = 'clock';
/* the time a drive is shown at, in its own seconds, null where it stands at its mean; and is it running */
export function driveTime(id) {
  if (!CLOCK.on) return CLOCK.live ? inRun(clockShown() * CLOCK.rate) : null;
  if (!CLOCK.on.has(id)) return null;
  const held = CLOCK.on.get(id);
  return inRun((held === null ? clockShown() : held) * CLOCK.rate);
}
/* every drive that runs paused where it is; or all of them back at their means (another bench) */
export function drivesHold() { if (CLOCK.on) for (const [id, held] of CLOCK.on) if (held === null) CLOCK.on.set(id, clockShown()); }
export function drivesRest() { if (CLOCK.on) CLOCK.on.clear(); CLOCK.step = null; CLOCK.rate = 1; CLOCK.slow = false; CLOCK.follow = CLOCK.run = CLOCK.kept = null; CLOCK.hold = new Map(); }
/* the drives' own time on show, one for all of them; null in the steady state */
export function viewTime() { if (!CLOCK.on) return driveTime(''); const k = CLOCK.on.keys().next(); return k.done ? null : driveTime(k.value); }
export const heldAlone = id => [...CLOCK.hold.values()].some(q => q.id === id);
export const driveRuns = id => (CLOCK.on ? CLOCK.on.get(id) === null && !heldAlone(id) : true);
