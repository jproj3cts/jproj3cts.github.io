import { STORE_KEY, cloud, appStoreKey } from '../core/constants.js';
import { history, project } from '../state/project.js';
import { benchToSave, sweepsBegan } from '../ui/sweeps.js';
import { unsaved } from '../ui/actions.js';
import { cloudChanged } from './cloud.js';
import { keepHere, workChanged } from '../../../shared/ui/pro.js';
import { opticChanged } from './designs.js';
import { benchKeeper } from '../../../shared/io/earlier.js';
import { savedShown } from '../../../shared/io/saved-line.js';
import { benchIsOpening } from '../ui/opening.js';
import { EMBED, TEST_MODE } from '../../../shared/core/runtime.js';

/* ==========================================================================
   Autosave in this browser, and the earlier versions kept alongside it (io/earlier.js: what is kept, and when).
   ========================================================================== */
// Keep the teaching scene out of the user's autosave and snapshot history.
let lessonBenchActive = false;
export function useLessonBench(on) {
  if (on && !lessonBenchActive) { autosaveNow(); clearTimeout(saveTimer); }
  lessonBenchActive = on;
}
export const keeper = benchKeeper({
  store: STORE_KEY, snaps: appStoreKey('jek-raytracer-snapshots'), bench: () => benchToSave(), link: () => cloud,
  may: () => !lessonBenchActive && !TEST_MODE && !EMBED && !!project && keepHere(), parts: d => (d.elements || []).length, unsaved: () => unsaved, swept: () => sweepsBegan(),
});
/* a copy of the bench just before something replaces it */
export const keepSnapshot = why => (project && project === nobodys && !history.length && !unsaved ? undefined : keeper.keep(why));
/* the first visit's bench is nobody's work: not kept while nothing on it has been changed (ui/welcome.js) */
let nobodys = null;
export function benchNobodys() { nobodys = project; }
/* the bench as the autosave has it, with the cloud link it has now */
export const autosaveText = () => keeper.text();
/* the cloud bench an autosave is a copy of, read from its start: an id, null for none, undefined for an autosave from
   before it said (or none at all) */
export function autosaveCloudOf(text) {
  const m = typeof text === 'string' && /^\{"cloudOf":(null|"(?:[^"\\]|\\.)*")[,}]/.exec(text.slice(0, 400));
  return m ? JSON.parse(m[1]) : undefined;
}
/* written now, as it stands with the link it has now */
export function autosaveNow(handed) {
  clearTimeout(saveTimer); saveTimer = null;
  try { keeper.write(handed); return true; } catch (err) { return false; }        // (the next autosave tries again)
}
export let saveTimer = null;
export function scheduleSave() {
  if (lessonBenchActive) return;
  if (TEST_MODE || EMBED) return;
  if (cloud) cloudChanged();
  opticChanged();                // the Optics designer: the benches using this design follow it
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    // (ui/pro.js keepHere: kept signed in or not, unless its switch says otherwise; then the sign beside Save says so)
    if (!keepHere()) { workChanged(); savedShown(); return; }
    try {
      keeper.write();
    } catch (err) { /* (said in the bar: io/saved-line.js) */ }
    savedShown();
  }, 350);
}
/* the page's wiring for this module: done once, from boot.js. What is still waiting is written as the page is hidden, and
   the bench as it stands is an earlier version once the page closes or reloads */
export function wireAutosave() {
  if (TEST_MODE || EMBED) return;
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && saveTimer && keepHere()) autosaveNow(); });
  window.addEventListener('pagehide', () => { const waiting = !!saveTimer; clearTimeout(saveTimer); saveTimer = null; if (!lessonBenchActive && !benchIsOpening()) keeper.closing(waiting); });
}
