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
export function setClockT(v) { return (clockT = v); }
/* live: the drives are shown at the clock's time (off, as in a test or a script, they stand at their mean); at: the time
   of the step the bench stands at, null when it goes by the clock itself; on: which drives play, by the id of what makes
   them (a generator, a chopper), each to null while it runs or to the time it was paused at. A drive not in it stands at
   its mean. On the page it is always such a list, empty until Play is pressed (ui/drives.js); where there is none (null)
   every drive goes by live */
export const CLOCK = { live: false, at: null, on: null };
export const clockShown = () => (CLOCK.at === null ? clockT : CLOCK.at);
/* the time as one of a step's values, beside the swept settings a worker is sent ([part id, path, value], sent by
   ui/sweeps.js stepSets, set by engines/sweep-store.js setStep) */
export const CLOCK_ID = 'clock';
/* the time a drive is shown at, null where it stands at its mean; and is it running */
export function driveTime(id) {
  if (!CLOCK.on) return CLOCK.live ? clockShown() : null;
  if (!CLOCK.on.has(id)) return null;
  const held = CLOCK.on.get(id);
  return held === null ? clockShown() : held;
}
/* every drive that runs paused where it is; or all of them back at their means (another bench) */
export function drivesHold() { if (CLOCK.on) for (const [id, held] of CLOCK.on) if (held === null) CLOCK.on.set(id, clockShown()); }
export function drivesRest() { if (CLOCK.on) CLOCK.on.clear(); }
export const driveRuns = id => (CLOCK.on ? CLOCK.on.get(id) === null : true);
