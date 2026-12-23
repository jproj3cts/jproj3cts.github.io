import { EMBED, STORE_KEY, TEST_MODE, cloud, appStoreKey } from '../core/constants.js';
import { allParts, project } from '../state/project.js';
import { benchToSave } from '../ui/sweeps.js';
import { setStatus } from '../ui/actions.js';
import { cloudChanged, cloudNote, cloudOn } from './cloud.js';
import { keepHere, workChanged } from '../ui/pro.js';
import { opticChanged } from './designs.js';

/* ==========================================================================
   Autosave in this browser, and the earlier versions kept alongside it.
   ========================================================================== */
/* Earlier versions: a copy of the project every few minutes while it changes, and one just
   before something replaces it, the newest first, kept in this browser */
const SNAP_KEY = appStoreKey('jek-raytracer-snapshots'), SNAP_MAX = 12, SNAP_EVERY = 5 * 60e3;
export function readSnaps() {
  try { const v = JSON.parse(localStorage.getItem(SNAP_KEY)); return Array.isArray(v) ? v : []; } catch (err) { return []; }
}
export function keepSnapshot(why, now) {
  if (TEST_MODE || EMBED || !project || !allParts().length || !keepHere()) return;
  const list = readSnaps(), json = JSON.stringify(benchToSave());
  if (list.length && list[0].json === json) return;
  if (!now && list.length && Date.now() - list[0].t < SNAP_EVERY) return;
  list.unshift({ t: Date.now(), why, name: project.name, n: project.elements.length, json });
  list.length = Math.min(list.length, SNAP_MAX);
  // a full store: give up the oldest until it fits
  for (;;) { try { localStorage.setItem(SNAP_KEY, JSON.stringify(list)); return; } catch (err) { if (list.length <= 1) return; list.pop(); } }
}

/* Autosave in this browser. Every tab of the page writes the one autosave, and the cloud link beside it (io/cloud.js
   CLOUD_KEY): so the autosave names, first, the cloud bench it is a copy of (null: none), written in the same
   write as the bench, and a reload links the bench it restores only to that one. The two keys alone could come from two
   tabs, and a crash's reload then saved one tab's bench over the other's cloud bench. */
export const autosaveText = () => JSON.stringify(Object.assign({ cloudOf: cloud ? cloud.id : null }, benchToSave()));
/* the cloud bench an autosave is a copy of, read from its start: an id, null for none, undefined for an autosave from
   before it said (or none at all) */
export function autosaveCloudOf(text) {
  const m = typeof text === 'string' && /^\{"cloudOf":(null|"(?:[^"\\]|\\.)*")[,}]/.exec(text.slice(0, 400));
  return m ? JSON.parse(m[1]) : undefined;
}
/* written now, as it stands with the link it has now (the link has just changed) */
export function autosaveNow() {
  if (TEST_MODE || EMBED || !project || !keepHere()) return;
  clearTimeout(saveTimer);
  try { localStorage.setItem(STORE_KEY, autosaveText()); } catch (err) { /* the next autosave tries again */ }
}
export let saveTimer = null;
export function scheduleSave() {
  if (TEST_MODE || EMBED) return;
  if (cloud) cloudChanged();
  opticChanged();                // the Optics designer: the benches using this design follow it
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    // (ui/pro.js keepHere: kept signed in or not, unless its switch says otherwise; then the sign beside Save says so)
    if (!keepHere()) { workChanged(); setStatus('Not saved: a free account keeps your work'); return; }
    try {
      localStorage.setItem(STORE_KEY, autosaveText());
      setStatus(cloud ? (cloud.dirty && cloudOn() ? 'Saving to the cloud shortly' : cloudNote || 'Linked to the cloud') : 'Autosaved in this browser');
      keepSnapshot('Autosave');
    } catch (err) {
      setStatus('This browser is blocking autosave. Use Save to keep your work as a file.');
    }
  }, 350);
}

