// This same script also runs as the field worker (see "The field worker" near the end): there
// it has no page, and runs the way the tests do, without timers or drawing
export const IN_WORKER = typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope;
export const IN_PAGE = !IN_WORKER && typeof document !== 'undefined';     // not Node (the engine tests)
export const APP_SRC = IN_PAGE && document.currentScript ? document.currentScript.textContent : null;
// the dev page runs the modules as they are: its workers come from this module script instead
export const DEV_WORKER = IN_PAGE && !APP_SRC && self.JEKRAY_DEV_WORKER || null;
const QUERY = typeof location === 'undefined' ? '' : location.hash + location.search;
export const TEST_MODE = IN_WORKER || !IN_PAGE || /(^|[#?&])test\b/.test(QUERY);
// ?embed: the bench alone, for a web page to show in a frame; it keeps nothing in this browser
export const EMBED = IN_PAGE && !TEST_MODE && /(^|[?&])embed\b/.test(QUERY);
// ?embed=locked: the parts stay where they are; the reader pans, zooms, turns the 3D view and plays the sweeps
export const LOCKED = EMBED && /(^|[?&])embed=locked\b/.test(QUERY);
