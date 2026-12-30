import { DESIGNER, PAGE_FORMAT, cloud, setCloud, setCloudOpening } from '../core/constants.js';
import { future, history, project, selectOne, setFuture, setHistory, setProject } from '../state/project.js';
import { loadProject } from '../state/elements.js';
import { traceScene } from '../engines/trace.js';
import { cloudLink, saver } from '../io/cloud.js';
import { opticShow } from '../io/designs.js';
import { benchToSave } from './sweeps.js';
import { autosaveNow, keepSnapshot, saveTimer } from '../io/autosave.js';
import { placeBack, placeNew, placeNow } from '../../../shared/core/bench-place.js';
import { renderBenchTabs } from './tabs.js';
import { updateUndoButtons } from './actions.js';
import { requestRender } from './render.js';
import { renderPanel } from './panel.js';
import { nameInput } from './tours.js';
import { h } from '../../../shared/ui/dom.js';

/* ==========================================================================
   A bench being opened (a cloud bench, a share link) shows an empty bench and a loading bar until it comes, never the
   bench that was here before. That bench is put aside, not changed: kept in Earlier versions first (as opening a file
   keeps it), its cloud link let go of meanwhile so nothing saves the empty bench over it, and both put back when the
   open fails or the bench went to another app's tab instead.
   ========================================================================== */
let held = null;
export const benchIsOpening = () => !!held;
/* the link of the bench put aside, or the one given */
export const heldLink = link => (held ? held.cloud : link);
/* nobodys: the bench here is only the one a first visit starts with, so not kept in Earlier versions */
export function benchOpening(label, nobodys) {
  if (held || !project) return;
  if (saveTimer) autosaveNow();
  if (project.elements.length && !nobodys) keepSnapshot('Before opening another bench');
  held = { project, cloud, name: nameInput.value, place: placeNow(), history, future, text: cloud && cloud.dirty ? JSON.stringify(benchToSave()) : null };
  // (Undo has nothing to go back to meanwhile, nor past the bench that comes)
  setHistory([]); setFuture([]); updateUndoButtons();
  placeNew(cloud);
  setCloud(null);                                          // (in memory only: the link kept for a reload stays as it was)
  loadProject({ format: PAGE_FORMAT, version: 1, name: label || 'Opening\u2026', elements: [] });
  held.blank = project;
  selectOne(null);
  nameInput.value = project.name;
  shown(label);
  renderBenchTabs(); renderPanel(); traceScene(); requestRender();
}
export function benchOpened() {
  if (!held) return;
  const was = held; held = null;
  shown(null);
  // nothing came in its place (the open failed, or went to another app): the bench that was here, as it was
  if (project === was.blank) {
    setProject(was.project); setCloud(was.cloud); placeBack(was.place, null);
    setHistory(was.history); setFuture(was.future); updateUndoButtons();
    nameInput.value = was.name;
    renderBenchTabs(); renderPanel(); traceScene(); requestRender();
    // (a designer is open on the empty bench's design: on this one's again, which is no edit of it)
    if (DESIGNER) { setCloudOpening(true); try { opticShow(); } finally { setCloudOpening(false); } }
    // linked again as any bench is: what the page says of its link and who may edit it were worked out without one
    if (was.cloud) saver.relink(was.cloud);
  }
  // another bench came: the last changes to the one that was here go up to its own cloud copy. Not linked itself (a share
  // link), the old link is let go of properly now (its lease, and the link kept for a reload), as opening a file does
  else {
    if (was.text) saver.sendLeft(was.cloud, was.text, was.name);
    if (!cloud && was.cloud) { setCloud(was.cloud); cloudLink(null); }
  }
}
/* the loading bar, over the middle of the empty bench */
function shown(label) {
  const stage = document.getElementById('stage');
  let box = document.getElementById('benchOpening');
  if (!label) { if (box) box.remove(); return; }
  if (!box) {
    box = h('div', { id: 'benchOpening', class: 'rt-opening', role: 'status', 'aria-live': 'polite' },
      h('span', { class: 'rt-opening-t' }), h('div', { class: 'rt-pbar rt-busy rt-indet' }, h('i')));
    stage.append(box);
  }
  box.querySelector('.rt-opening-t').textContent = label;
}
