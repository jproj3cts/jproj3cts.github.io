import { PAGE_FORMAT, cloud, setCloud } from '../core/constants.js';
import { project, setProject, selectOne } from '../state/project.js';
import { loadProject } from '../state/elements.js';
import { traceScene } from '../engines/trace.js';
import { keepSnapshot } from '../io/autosave.js';
import { cloudLink } from '../io/cloud.js';
import { requestRender } from './render.js';
import { renderPanel } from './panel.js';
import { renderBenchTabs } from './tabs.js';
import { nameInput } from './tours.js';
import { h } from './dom.js';

/* ==========================================================================
   A bench being opened (a cloud bench, a share link) shows an empty bench and a loading bar until it comes, never the
   bench that was here before. That bench is put aside, not changed: kept in Earlier versions first (as opening a file
   keeps it), its cloud link let go of meanwhile so nothing saves the empty bench over it, and both put back when the
   open fails or the bench went to another app's tab instead.
   ========================================================================== */
let held = null;
export const benchIsOpening = () => !!held;
export function benchOpening(label) {
  if (held || !project) return;
  if (project.elements.length) keepSnapshot('Before opening ' + (label || 'a bench'), true);
  held = { project, cloud, name: nameInput.value };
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
    setProject(was.project); setCloud(was.cloud);
    nameInput.value = was.name;
    renderBenchTabs(); renderPanel(); traceScene(); requestRender();
  }
  // another bench came, not linked to the cloud (a share link): the old link let go of properly now (its lease, and the
  // link kept for a reload), as opening a file does
  else if (!cloud && was.cloud) { setCloud(was.cloud); cloudLink(null); }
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
