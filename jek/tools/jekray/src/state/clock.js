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
   of the step the bench stands at, null when it goes by the clock itself */
export const CLOCK = { live: false, at: null };
export const clockShown = () => (CLOCK.at === null ? clockT : CLOCK.at);
/* the time as one of a step's values, beside the swept settings a worker is sent ([part id, path, value], sent by
   ui/sweeps.js stepSets, set by engines/sweep-store.js setStep) */
export const CLOCK_ID = 'clock';
