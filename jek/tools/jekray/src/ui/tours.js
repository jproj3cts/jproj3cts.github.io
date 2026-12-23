import { BEAM_Z, EMBED, IN_WORKER, DESIGNER, LOCKED, TEST_MODE, clamp, cloud } from '../core/constants.js';
import { makeAssembly } from './assembly.js';
import { designInFilm } from '../io/film-coats.js';
import { newOpticDesign, newRfdDesign, openDesign, opticShow } from '../io/designs.js';
import { asmOfSelection } from '../core/assembly.js';
import { V, normMat, project, selectOne, setFuture, setHistory, typeLabel } from '../state/project.js';
import { getEl, lightMode, selected } from '../state/elements.js';
import { curBench, ensureBenches, onTab } from '../state/tabs.js';
import { lastTrace, setZ, zOf } from '../engines/trace.js';
import { W, requestRender, selection, stage } from './render.js';
import { snapVal } from './pointer.js';
import { allSweeps, paramLabel, pauseAll, playAll, syncPhases } from './sweeps.js';
import { V3D } from './view3d.js';
import {
  GOAL_LABEL, METRIC_FAMS, drawConvergence, drawHistogram, drawScan, measurable, metricByKey,
  metricKind, metricRaw, metricText, metricsFor, monteCarlo, optimiseGen, runStudy, scanSteps, sensitivitySteps, setStudy, studyJob
} from './optimise.js';
import { SW_FILL, SW_GATE, openSweeps } from './sweeps-window.js';
import { getPath, setParam } from '../state/params.js';
import { renderPanel, setPanelClosed, showAboutPart, sideTab } from './panel.js';
import { h } from './dom.js';
import { designPro } from './pro.js';
import { showNotes, showRayLook, wireBenchSettings, showUsingBench } from './panel-cavity.js';
import { materialWanted, parseNK, plotSaveRow, setMaterialWanted } from './plots.js';
import { screenStats } from '../engines/screen-stats.js';
import { keepStudy } from '../engines/data-export.js';
import { changed, fitView, saveFile, toast, updateUndoButtons } from './actions.js';
import { addBench, checkpoint, redo, renderBenchTabs, undo } from './tabs.js';
import { exportLayout } from '../io/layout.js';
import { openJekray, openProjectData } from '../io/open.js';
import { IMPORT_AS } from '../io/zmx-import.js';
import { exportZmx, importZmx } from '../io/zmx-export.js';
import { importObjectFromCloud, zmxFromCloud } from '../io/cloud-files.js';
import { assignPalette, expMenuShown, importStl, palette } from './experimental.js';
import { importStep } from '../io/step.js';
import { layoutPalette } from './rail.js';
import { packInstallText } from '../io/packs.js';
import { cloudLink } from '../io/cloud.js';
import { keepSnapshot, scheduleSave } from '../io/autosave.js';
import { hideWelcome } from './news.js';
import { track } from '../io/usage.js';
import { account, accountsOn, signInRow } from '../io/account.js';
import { noteRecent } from '../io/recent.js';

/* ---------- Guided tours ----------
   A tour builds a small bench step by step on a tab of its own, so the user's own work is
   untouched. Each step says what to do, points at the button it needs, and moves on by
   itself once the bench shows it done (read from the last trace). */
const tourEls = type => project.elements.filter(e => onTab(e) && e.type === type);
const tourLit = el => !!(lastTrace && ((lastTrace.screens && (lastTrace.screens[el.id] || []).length) || (lastTrace.beams || []).some(b => b.endEl === el.id)));
// light that meets el and goes straight back the way it came
const tourRetro = el => !!(lastTrace && (lastTrace.beams || []).some(b => {
  const p = b.parent >= 0 ? lastTrace.beams[b.parent] : null;
  return p && p.endEl === el.id && p.dx * b.dx + p.dy * b.dy < -0.95;
}));
export const TOURS = {
  focus: { title: 'Focus a laser beam', tab: 'Tour: focus', steps: [
    { text: 'Add a light source: click <b>+ Add part</b> (or press A) and choose <b>Source</b>. It sends a collimated beam to the right.', target: 'source', done: () => tourEls('source').length, after: () => tourPlace('source', -90, 0) },
    { text: 'Add a lens with <b>Lens</b>.', target: 'lens', done: () => tourEls('lens').length, after: () => tourPlace('lens', -20, -35) },
    { text: 'Drag the lens up into the beam. The rays bend towards a focus about 50 mm past it.', done: () => tourEls('lens').some(tourLit) },
    { text: 'Add a <b>Screen</b> (+ Add part, or type \u201cscreen\u201d in its search) and drag it past the lens into the rays.', target: 'screen', done: () => tourEls('screen').some(tourLit) },
    { text: 'Click the screen. The panel on the right shows what arrives: the spot, its size, and the beam’s profile.', done: () => { const e = selected(); return e && e.type === 'screen'; } },
    { text: 'Drag the screen along the beam until the spot is smallest. The <b>RMS spot</b> in the panel falls as you reach the focus.', done: () => tourEls('screen').some(e => { const st = screenStats(e); return st && st.rms < 0.05; }) },
    { text: 'That’s the focus. Click the lens to change its curvatures or glass and watch the focus move, or turn it round with a right-click. Try the Michelson tour next, or open an example.', final: true }] },
  michelson: { title: 'Build a Michelson interferometer', tab: 'Tour: Michelson', steps: [
    { text: 'Add a light source: <b>+ Add part</b> (or A), then <b>Source</b>.', target: 'source', done: () => tourEls('source').length, after: () => tourPlace('source', -90, 0) },
    { text: 'Add a <b>Beam splitter</b> and drag it into the beam. Half the light goes on, half is turned through 90°.', target: 'cube', done: () => tourEls('cube').some(tourLit), before: () => tourPlace('cube', -20, -35) },
    { text: 'Add a <b>Mirror</b> and drag it into the straight-through beam. Then turn it to face the splitter: click it and set its <b>Angle</b> to 180 in the panel (the way it faces), or drag its round handle.', target: 'mirror', done: () => tourEls('mirror').some(tourRetro) },
    { text: 'Add a second <b>Mirror</b> in the beam the splitter turned, and turn it to face the splitter too (Angle 90 or −90, whichever points back at it).', target: 'mirror', done: () => tourEls('mirror').filter(tourRetro).length >= 2 },
    { text: 'Light from both arms now meets again at the splitter. Add a <b>Screen</b> on the splitter’s fourth side, the output port, and turn it to face the splitter (its Angle is the way it faces).', target: 'screen',
      // (both arms: in Rays, more rays than one arm sends; with beams, two beams)
      done: () => { const n = lightMode() === 'rays' ? 1.5 * Math.max(1, ...tourEls('source').map(e => e.rays || 1)) : 2; return tourEls('screen').some(e => { const st = screenStats(e); return st && st.count >= n; }); } },
    { text: 'Click the screen: its plot shows the two beams interfering. Now nudge one mirror with the arrow keys, or give its position a sweep and press Play, and watch the output rise and fall.', final: true }] },
  periscope: { title: 'Build a periscope in 3D', tab: 'Tour: periscope', steps: [
    { text: 'Add a light source: <b>+ Add part</b> (or A), then <b>Source</b>. It sends its beam to the right, 75 mm above the breadboard.', target: 'source', done: () => tourEls('source').length, after: () => tourPlace('source', -90, 0) },
    { text: 'Click <b>3D</b> at the bench\u2019s bottom right to see the bench in three dimensions (a bench opens in 2D, the view from above; 3D, beside it, stays for the visit once chosen). Right-drag to turn the view, scroll to zoom.', done: () => V3D.active() },
    { text: 'Add a <b>Mirror</b>. It lands in the beam, facing the source.', target: 'mirror', done: () => tourEls('mirror').some(tourLit), before: () => tourSet('mirror', 90, 0, { angle: 180 }) },
    { text: 'Click the mirror, then click it again: its arrows give way to three rings. Drag the <b>green</b> ring up to tip the mirror 45\u00b0 (hold Shift for 15\u00b0 steps), or type 45 in its <b>Tip</b>. The beam now goes straight up.', done: () => tourEls('mirror').some(e => Math.abs((e.tip || 0) - 45) < 0.5) },
    { text: 'Add a second <b>Mirror</b>. It goes straight over the first, 100 mm higher, where the beam meets it (its <b>blue arrow</b> raises and lowers it, or type its <b>z</b>).', target: 'mirror', done: () => tourEls('mirror').length >= 2, before: () => tourSet('mirror', 90, 0, { angle: 0, z: BEAM_Z + 100 }) },
    { text: 'Click the upper mirror twice for its rings and tip it down 45\u00b0 with the green ring, or type \u221245 in its Tip. The light leaves level again, 100 mm higher: a periscope.', done: () => tourEls('mirror').some(e => zOf(e) > BEAM_Z + 50 && Math.abs((e.tip || 0) + 45) < 0.5) },
    { text: 'Add a <b>Screen</b> to catch the raised beam. It goes in the beam\u2019s way, at its new height.', target: 'screen', done: () => tourEls('screen').some(tourLit), before: () => tourSet('screen', 170, 0, { angle: 180, z: BEAM_Z + 100 }) },
    { text: 'That\u2019s a periscope. Turn the upper mirror\u2019s facing with its <b>blue</b> ring and the beam turns too, its polarisation and image turned with it, as on a real bench. Roll a part with its <b>orange</b> ring, and click a part once more for its arrows.', final: true }] },
};
/* the newest part of a type put where the tour wants it, dx, dy from the tour's source (the
   view moves about in 3D), and set as it needs */
function tourSet(type, dx, dy, props) {
  const list = tourEls(type), el = list[list.length - 1], s0 = tourEls('source')[0];
  if (!el) return;
  el.x = snapVal((s0 ? s0.x : V().cx) + dx); el.y = snapVal((s0 ? s0.y : V().cy) + dy);
  if (props.angle !== undefined) el.angle = props.angle;
  if (props.z !== undefined) setZ(el, props.z);
  changed(true);
}
export let tour = null;
/* put the newest element of a type where the tour wants it, relative to the middle of the view
   (y up the bench); done once per step */
function tourPlace(type, dx, dy) {
  const list = tourEls(type), el = list[list.length - 1];
  if (!el) return;
  el.x = snapVal(V().cx + dx); el.y = snapVal(V().cy + dy);
  changed(true);
}
export function startTour(name) {
  const T = TOURS[name];
  if (!T) return;
  track('tour', name);
  endTour();
  hideWelcome();
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  if (palette !== 'free') { assignPalette('free'); layoutPalette(); }
  addBench();
  const b = curBench();
  b.name = T.tab; b.view.cx = 60; b.view.cy = 0; b.view.scale = Math.max(2, Math.min(6, (W || 800) / 230));
  project.view = b.view;
  renderBenchTabs(); changed(true);
  tour = { name, T, i: 0, bench: b.id, timer: setInterval(tourTick, 300) };
  tourShow();
}
export function endTour() {
  if (!tour) return;
  clearInterval(tour.timer);
  tour = null;
  const c = document.getElementById('coach');
  if (c) c.remove();
  for (const e of document.querySelectorAll('.rt-pulse')) e.classList.remove('rt-pulse');
}
function tourTarget(kind) {
  const all = [...document.querySelectorAll('[data-add="' + kind + '"]')];
  return all.find(e => e.offsetParent !== null) || document.getElementById('btnAddPart');
}
function tourShow() {
  if (!tour) return;
  const { T, i } = tour, st = T.steps[i];
  let c = document.getElementById('coach');
  if (!c) { c = h('div', { class: 'rt-welcome rt-coach', id: 'coach', role: 'status', 'aria-live': 'polite' }); document.getElementById('stage').append(c); }
  const p = h('p'); p.innerHTML = st.text;
  const out = st.final && accountsOn() && account === null;      // signed out: the end counted as a prompt to keep the bench
  const acts = st.final
    ? [tour.name === 'focus' ? h('button', { class: 'rt-btn', type: 'button', onclick: () => startTour('michelson') }, 'Michelson tour')
        : tour.name === 'michelson' ? h('button', { class: 'rt-btn', type: 'button', onclick: () => startTour('periscope') }, 'Periscope tour, in 3D') : null,
       h('button', { class: 'rt-btn', type: 'button', onclick: () => { endTour(); openGallery(); } }, 'Examples'),
       // the bench made, kept as a file; signed out, the save note may follow (once a week at most)
       h('button', { class: 'rt-btn', type: 'button', onclick: () => { if (out) track('prompt', 'tour.file'); endTour(); saveFile(); } }, 'Save this bench'),
       h('button', { class: 'rt-btn primary', type: 'button', onclick: endTour }, 'Done')]
    : [h('button', { class: 'rt-btn', type: 'button', onclick: endTour }, 'End tour'),
       i > 0 ? h('button', { class: 'rt-btn', type: 'button', onclick: () => { tour.i--; tourShow(); } }, 'Back') : null,
       h('button', { class: 'rt-btn', type: 'button', onclick: () => { tour.i++; tourShow(); } }, 'Skip step')];
  if (out) track('prompt', 'tour.shown');
  // signed out, the end of a tour offers a free account too, one click each way (counted as 'prompt' tour.<way>)
  const join = out ? h('div', { class: 'rt-landacct' }, h('p', null, h('b', null, 'Keep going with a free account:'), ' save files, export images, part packs and the experimental features. One click.'),
    h('div', { class: 'rt-actions' }, ...signInRow('tour', endTour))) : null;
  c.replaceChildren(h('button', { class: 'rt-wx', type: 'button', title: 'End the tour', 'aria-label': 'End the tour', onclick: endTour }, '\u00d7'),
    h('div', { class: 'rt-coachhead' }, h('h3', null, T.title), h('span', null, st.final ? 'Done' : 'Step ' + (i + 1) + ' of ' + (T.steps.length - 1))),
    p, join, h('div', { class: 'rt-actions' }, ...acts.filter(Boolean)));
  for (const e of document.querySelectorAll('.rt-pulse')) e.classList.remove('rt-pulse');
  const tg = st.target && tourTarget(st.target);
  if (tg) tg.classList.add('rt-pulse');
}
export function tourTick() {
  if (!tour) return;
  // the tour's tab gone (closed, or a file opened over it): the tour ends with it
  if (!project.benches.some(b => b.id === tour.bench)) { endTour(); return; }
  if (project.tab !== tour.bench) return;
  const st = tour.T.steps[tour.i];
  if (st.final) { for (const e of document.querySelectorAll('.rt-pulse')) e.classList.remove('rt-pulse'); return; }
  const tg = st.target && tourTarget(st.target);           // the palette may have moved it into More
  if (tg && !tg.classList.contains('rt-pulse')) { for (const e of document.querySelectorAll('.rt-pulse')) e.classList.remove('rt-pulse'); tg.classList.add('rt-pulse'); }
  // a part the step asks for, just added: put where the step can use it
  if (st.before && !tour.placed && tourEls(st.target).length) { tour.placed = true; st.before(); }
  let ok = false;
  try { ok = !!st.done(); } catch (err) { ok = false; }
  if (ok && st.after) st.after();
  if (ok) { tour.placed = false; tour.i++; tourShow(); const c = document.getElementById('coach'); if (c) { c.classList.remove('rt-flash'); void c.offsetWidth; c.classList.add('rt-flash'); } }
}
/* An empty tab: what to do first */
export function updateEmpty() {
  // (not while a bench is being opened: its loading bar is there instead, ui/opening.js)
  const empty = !TEST_MODE && !EMBED && !tour && !project.elements.some(onTab) && !document.getElementById('welcome') && !document.getElementById('benchOpening');
  let c = document.getElementById('emptyHint');
  if (!empty) { if (c) c.remove(); return; }
  if (c) return;
  const pk = document.getElementById('picker');
  document.getElementById('stage').append(h('div', { class: 'rt-empty', id: 'emptyHint', hidden: !!(pk && !pk.hidden) },
    h('p', null, h('b', null, 'This bench is empty.'), ' Add a part with Add, at the top of the parts rail on the left (or press A), or:'),
    h('div', { class: 'rt-actions' },
      h('button', { class: 'rt-btn primary', type: 'button', onclick: () => startTour('focus') }, 'Take the 2-minute tour'),
      h('button', { class: 'rt-btn', type: 'button', onclick: () => openGallery() }, 'Browse examples'))));
}
// the dialog: a lens, mirror or prism file onto the bench (File > Import an element)
export function openZmx() {
  document.getElementById('zmxDesign').checked = false;
  document.getElementById('zmxError').hidden = true;
  document.getElementById('zmxDialog').showModal();
}
/* Open one of the example benches in demos/, by its file name. The product page links
   here with #demo=<name>, so the examples live there rather than on the tool. */
export async function openDemo(name, undoable) {
  try {
    if (!/^[a-z0-9-]+$/.test(name)) throw new Error('there is no example by that name');
    const built = window.JEK_DEMOS && window.JEK_DEMOS[name];
    let data = built ? JSON.parse(JSON.stringify(built)) : null;
    if (!data) {
      const res = await fetch('demos/' + name + '.jekray');
      if (!res.ok) throw new Error('that example could not be fetched');
      data = await res.json();
    }
    openProjectData(data, data.name || name); track('example', name);
    noteRecent({ kind: 'example', id: name, label: data.name || name });
    if (!undoable) { setHistory([]); setFuture([]); updateUndoButtons(); }
    if (!data.keepView) fitView();          // an example set up on a detail opens on it
  } catch (err) {
    toast('Could not open that example (' + err.message + ').', true);
  }
}

/* Fill a "measured on" list (what was picked kept, if it is still there) and keep its metric and goal lists in step */
function fillTargets(sel) {
  const was = sel.value;
  sel.replaceChildren();
  for (const el of measurable()) sel.append(h('option', { value: el.id }, el.name + ' (' + typeLabel(el).toLowerCase() + ')'));
  if ([...sel.options].some(o => o.value === was)) sel.value = was;
}
/* "Measured with": a choice of each kind of measurement the chosen element offers; the metric list shows that kind
   only, the metric picked kept where the kind still offers it. The kind is remembered across openings and other parts
   measured on. Picking another kind fills the metric list again and tells it (its change event). */
function fillMetrics(targetSel, metricSel, famSel) {
  const el = getEl(targetSel.value), had = metricSel.value;
  metricSel.replaceChildren();
  famSel.replaceChildren();
  famSel.onchange = () => { famSel.dataset.fam = famSel.value; fillMetrics(targetSel, metricSel, famSel); metricSel.dispatchEvent(new Event('change')); };
  if (!el) return;
  const all = metricsFor(metricKind(el));
  const fams = METRIC_FAMS.filter(([f]) => all.some(m => m.fam === f));
  if (!fams.some(([f]) => f === famSel.dataset.fam)) famSel.dataset.fam = fams.length ? fams[0][0] : '';
  for (const [f, label] of fams) famSel.append(h('option', { value: f }, label));
  famSel.value = famSel.dataset.fam;
  for (const m of all) if (m.fam === famSel.dataset.fam) metricSel.append(h('option', { value: m.key }, m.label));
  if ([...metricSel.options].some(o => o.value === had)) metricSel.value = had;
}

/* a new bench, from JEKsuite's New (#new): what was on the bench kept in Earlier versions, unlinked from the cloud */
export function startNewBench() { if (project.elements.length) keepSnapshot('Before New', true); if (cloud) cloudLink(null); newProject(); if (DESIGNER) opticShow(); }
export function newProject() {
  pauseAll();
  checkpoint();
  project.elements = []; project.fibres = []; project.suppressed = []; project.parked = []; project.boxes = [];
  project.benches = [{ id: 'b1', name: 'Bench 1', view: project.view }]; project.tab = 'b1';
  ensureBenches(project); renderBenchTabs();
  project.name = 'Untitled bench';
  document.getElementById('projName').value = project.name;
  selectOne(null);
  changed(true);
}
const newDlg = document.getElementById('newDialog');
export const nameInput = document.getElementById('projName');
/* the name's box is as wide as the name (within limits), so as much of it as the bar has room
   for can be read: sized on every change, however the value is set (on the page only: the
   field worker runs this code too, with no page) */

/* Drag and drop files onto the bench */

/* the page's wiring for this module: done once, from boot.js, after every module is loaded */
export function wireTours() {
  document.getElementById('btnOpen').addEventListener('click', () => document.getElementById('fileJekray').click());

  document.getElementById('fileJekray').addEventListener('change', e => { const f = e.target.files[0]; if (f) openJekray(f); e.target.value = ''; });

  document.getElementById('btnImport').addEventListener('click', () => openZmx());
  document.getElementById('btnNewLens').addEventListener('click', () => newOpticDesign());
  document.getElementById('btnNewRf').addEventListener('click', () => newRfdDesign());
  // the selection as a design: its assembly if it is one, else the parts made one (lenses and stops on one axis); an RF
  // system needs RF parts among them, and opens in the RF designer (openLensDesign routes an RF assembly there)
  const ofSelection = rf => {
    const list = selection().filter(e => e.type !== 'source' && e.type !== 'screen' && e.type !== 'detector');
    if (!list.length) { toast(rf ? 'Select the RF lenses and mirrors to design as a system first (their horns follow)' : 'Select the lenses and stops to design first', true); return; }
    if (rf && !list.every(e => e.mmw)) { toast('Not an RF system: every part selected must be an RF part', true); return; }
    const a = asmOfSelection(list) || makeAssembly(list);
    if (a) openDesign(a, rf ? {} : { optical: true });
  };
  document.getElementById('btnLensOfSel').addEventListener('click', () => ofSelection(false));
  document.getElementById('btnRfOfSel').addEventListener('click', () => ofSelection(true));
  document.getElementById('btnCoatDesign').addEventListener('click', () => designInFilm(null));

  document.getElementById('btnExportZmx').addEventListener('click', exportZmx);

  document.getElementById('btnShowPanel').addEventListener('click', () => { setPanelClosed(false); renderPanel(); requestRender(); });
  document.getElementById('btnRayLook').addEventListener('click', showRayLook);
  wireBenchSettings();
  expMenuShown();
  document.getElementById('btnUsing').addEventListener('click', showUsingBench);
  document.getElementById('btnNotes').addEventListener('click', showNotes);
  document.getElementById('btnAboutPart').addEventListener('click', showAboutPart);
  for (const id of ['infoClose', 'rayClose']) document.getElementById(id).addEventListener('click', e => e.target.closest('dialog').close());

  document.getElementById('btnSideTab').addEventListener('click', () => { sideTab(); requestRender(); });

  document.getElementById('btnImportStl').addEventListener('click', () => document.getElementById('fileStl').click());
  document.getElementById('btnImportCloud').addEventListener('click', () => importObjectFromCloud());

  document.getElementById('fileStl').addEventListener('change', e => { const f = e.target.files[0]; if (f) (/\.(step|stp)$/i.test(f.name) ? importStep(f) : importStl(f)); e.target.value = ''; });

  {
    const sel = document.getElementById('zmxAs');
    for (const [v, t] of Object.entries(IMPORT_AS)) sel.append(h('option', { value: v }, t));
  }

  document.getElementById('zmxCancel').addEventListener('click', () => document.getElementById('zmxDialog').close());

  document.getElementById('zmxChoose').addEventListener('click', () => document.getElementById('fileZmx').click());
  document.getElementById('zmxCloud').addEventListener('click', () => zmxFromCloud(fs => importZmx(fs)));

  document.getElementById('fileZmx').addEventListener('change', e => { const fs = [...e.target.files]; if (fs.length) importZmx(fs); e.target.value = ''; });


  {
    const dlg = document.getElementById('matDialog');
    const paste = document.getElementById('matPaste'), nameIn = document.getElementById('matName');
    const note = document.getElementById('matNote');
    document.getElementById('matCancel').addEventListener('click', () => { setMaterialWanted(null); dlg.close(); });
    document.getElementById('matFile').addEventListener('click', () => document.getElementById('fileMat').click());
    document.getElementById('fileMat').addEventListener('change', e => {
      const f = e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        paste.value = r.result;
        if (!nameIn.value) nameIn.value = f.name.replace(/\.[a-z]+$/i, '').slice(0, 40);
        note.textContent = 'Loaded ' + f.name + '. Check the name, then add it.';
      };
      r.readAsText(f);
      e.target.value = '';
    });
    document.getElementById('matAdd').addEventListener('click', () => {
      try {
        const table = parseNK(paste.value);
        const name = (nameIn.value || 'Imported material').trim().slice(0, 40);
        const mat = normMat({ glass: name, table });
        project.library = project.library || [];
        if (!project.library.some(m => m.glass === name)) project.library.push(mat);
        checkpoint();
        if (materialWanted) materialWanted(normMat(mat));
        setMaterialWanted(null);
        dlg.close();
        paste.value = ''; nameIn.value = '';
        const um = table.wl;
        toast('Added ' + name + ', covering ' + (+um[0].toPrecision(3)) + ' to ' + (+um[um.length - 1].toPrecision(3)) + ' \u00b5m');
      } catch (err) {
        note.textContent = err.message;
      }
    });
  }

  document.querySelectorAll('[data-demo]:not([role=menuitem])').forEach(btn => btn.addEventListener('click', () => openDemo(btn.dataset.demo, true)));

  document.getElementById('btnUndo').addEventListener('click', undo);

  document.getElementById('btnRedo').addEventListener('click', redo);

  document.getElementById('btnFit').addEventListener('click', fitView);

  document.getElementById('fileMenu').addEventListener('click', e => { const b = e.target.closest('[data-export]'); if (b) exportLayout(b.dataset.export, !!b.dataset.view); });

  document.getElementById('btnPlayAll').addEventListener('click', playAll);

  document.getElementById('btnPauseAll').addEventListener('click', pauseAll);

  document.getElementById('btnSync').addEventListener('click', syncPhases);

  {
    const dlg = document.getElementById('sweepsDock');
    const varsBox = document.getElementById('tolVars');
    const targetSel = document.getElementById('tolTarget'), metricSel = document.getElementById('tolMetric');
    const result = document.getElementById('tolResult'), hist = document.getElementById('tolHist');
    hist.after(plotSaveRow(hist, true));
    const sens = document.getElementById('tolSens');
    let running = false;
    const pickedVars = () => {
      const out = [];
      for (const cb of varsBox.querySelectorAll('input:checked')) {
        const [id, path] = cb.dataset.k.split('|');
        const el = getEl(id);
        if (el && el.sweeps[path]) out.push([el, path]);
      }
      return out;
    };
    const famBox = document.getElementById('tolFam');
    targetSel.addEventListener('change', () => fillMetrics(targetSel, metricSel, famBox));
    // each swept setting: ticked, and its spread, ± about where it is (blank: its From–To range)
    SW_GATE.tol = () => designPro('tolerance the bench');
    SW_FILL.tol = keep => {
      // (the ticks kept as they were for the settings still swept; a new one ticked)
      const off = new Set([...varsBox.querySelectorAll('input[type=checkbox]:not(:checked)')].map(cb => cb.dataset.k));
      varsBox.replaceChildren();
      for (const [el, path] of allSweeps()) {
        const cb = h('input', { type: 'checkbox', checked: !off.has(el.id + '|' + path), 'data-k': el.id + '|' + path });
        const sw = el.sweeps[path], name = el.name + ': ' + paramLabel(path);
        const pm = h('input', { type: 'text', inputmode: 'decimal', class: 'rt-tolpm', 'aria-label': name + ': spread, ±', placeholder: (+sw.min.toPrecision(5)) + ' to ' + (+sw.max.toPrecision(5)),
          value: sw.tol > 0 ? String(sw.tol) : '', title: 'The spread: ± about the setting\u2019s value. Blank: its From\u2013To range' });
        pm.addEventListener('change', () => {
          const v = Number(pm.value.trim());
          checkpoint();
          if (pm.value.trim() && v > 0 && isFinite(v)) sw.tol = v; else { delete sw.tol; pm.value = ''; }
          changed(false);
        });
        varsBox.append(h('label', null, cb, name, h('span', { class: 'r' }, '\u00b1 ', pm)));
      }
      fillTargets(targetSel);
      fillMetrics(targetSel, metricSel, famBox);
      if (keep) return;
      result.textContent = '';
      hist.style.display = 'none';
      sens.replaceChildren();
    };
    document.getElementById('btnTol').addEventListener('click', () => openSweeps('tol'));
    dlg.addEventListener('close', () => { running = false; });
    const senBtn = document.getElementById('tolSensRun'), mcBtn = document.getElementById('tolRun');
    senBtn.addEventListener('click', () => {
      if (!designPro('tolerance the bench')) return;
      if (running) return;
      const vars = pickedVars();
      const target = getEl(targetSel.value), key = metricSel.value;
      if (!vars.length || !target) { result.textContent = 'Pick at least one parameter and something to measure.'; return; }
      hist.style.display = 'none';
      checkpoint();
      running = true; senBtn.disabled = mcBtn.disabled = true;
      result.textContent = '';
      runStudy(sensitivitySteps(vars, target, key), 'Sensitivity', vars.length, (S, stopped) => {
      running = false; senBtn.disabled = mcBtn.disabled = false;
      changed(true);
      if (stopped) { result.textContent = 'Stopped: the bench is as it was.'; return; }
      keepStudy('sensitivity', { target: target.name, metric: (metricByKey(key) || {}).label || key, base: S.base, rss: S.rss,
        rows: S.rows.map(r => ({ part: r.el.name, path: r.path, lo: r.lo, hi: r.hi, dLo: r.dLo, dHi: r.dHi, worst: r.worst })) });
      const head = h('tr', null, h('th', null, 'Parameter'), h('th', null, 'At the low end'),
        h('th', null, 'At the high end'), h('th', null, 'Worst swing'), h('th', null, ''));
      const table = h('table', { class: 'rt-sens' }, head);
      const top = S.rows.length ? S.rows[0].worst : 0;
      for (const r of S.rows) {
        const d = v => v === null ? 'no reading' : (v > 0 ? '+' : '') + metricText(key, v);
        table.append(h('tr', null,
          h('td', null, r.el.name + ': ' + paramLabel(r.path)),
          h('td', { class: 'n' }, d(r.dLo)),
          h('td', { class: 'n' }, d(r.dHi)),
          h('td', { class: 'n' }, metricText(key, r.worst)),
          h('td', { style: 'width:28%' }, h('span', { class: 'bar', style: 'width:' + (top ? Math.max(2, 100 * r.worst / top) : 2) + '%' }))));
      }
      sens.replaceChildren(table);
      result.textContent = 'Nominal ' + metricText(key, S.base) + '. Worst case if every tolerance went the wrong way at once: ' +
        metricText(key, S.rows.reduce((a, r) => a + r.worst, 0)) + ' of change; ' + metricText(key, S.rss) +
        ' added in quadrature, which is the realistic figure.';
      }).tab = 'tol';
    });
    mcBtn.addEventListener('click', () => {
      if (!designPro('tolerance the bench')) return;
      if (running) return;
      const vars = pickedVars();
      const target = getEl(targetSel.value);
      const key = metricSel.value;
      const trials = Math.round(clamp(Number(document.getElementById('tolN').value) || 200, 10, 5000));
      const dist = document.getElementById('tolDist').value;
      if (!vars.length || !target) { result.textContent = 'Pick at least one parameter and something to measure.'; return; }
      running = true; senBtn.disabled = mcBtn.disabled = true;
      result.textContent = '';
      monteCarlo(vars, target, key, trials, dist,
        () => {},
        (samples, nominal, stopped) => {
          running = false; senBtn.disabled = mcBtn.disabled = false;
          if (stopped) { result.textContent = 'Stopped: the bench is as it was.'; return; }
          if (!samples.length) { result.textContent = 'No trial produced a reading there.'; return; }
          keepStudy('tolerance', { target: target.name, metric: (metricByKey(key) || {}).label || key, nominal, dist: dist === 'uniform' ? 'uniform across each spread' : 'Gaussian, each spread 3 sigma', samples: samples.slice() });
          const n = samples.length;
          const mean = samples.reduce((a, b) => a + b, 0) / n;
          const sd = Math.sqrt(samples.reduce((a, b) => a + (b - mean) * (b - mean), 0) / n);
          const pick = q => samples[Math.min(n - 1, Math.floor(q * n))];
          sens.replaceChildren();
          hist.style.display = 'block';
          drawHistogram(hist, samples, key);
          result.textContent = n + ' trials of ' + metricByKey(key).label.toLowerCase() + '. Nominal ' + metricText(key, nominal) +
            '; mean ' + metricText(key, mean) + ', sigma ' + metricText(key, sd) +
            '; median ' + metricText(key, pick(0.5)) + ', 90% within ' + metricText(key, pick(0.9)) +
            ', worst ' + metricText(key, samples[n - 1]) + '.';
        },
        () => running && !dlg.hidden);
      if (studyJob) studyJob.tab = 'tol';
    });
  }

  {
    const dlg = document.getElementById('sweepsDock');
    const varsBox = document.getElementById('optVars'), termsBox = document.getElementById('optTerms');
    const result = document.getElementById('optResult'), scanCv = document.getElementById('optScan'), table = document.getElementById('optTable');
    const runBtn = document.getElementById('optRun');
    scanCv.after(plotSaveRow(scanCv, true));
    let job = null;
    // one goal: what it is measured on, with what, which way, and its weight among several
    const termRow = k => {
      const targetSel = h('select', { 'aria-label': 'Measured on' }), metricSel = h('select', { 'aria-label': 'Metric' }), goalSel = h('select', { 'aria-label': 'Looking for' });
      const famBox = h('select', { 'aria-label': 'Measured with' });
      const tVal = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'target' }), wVal = h('input', { type: 'text', inputmode: 'decimal', value: '1' });
      const tWrap = h('div', { class: 'rt-f', hidden: '' }, h('label', null, 'Target'), tVal), wWrap = h('div', { class: 'rt-f' }, h('label', null, 'Weight'), wVal);
      const del = h('button', { class: 'rt-btn', type: 'button', title: 'Remove this goal', onclick: () => { row.remove(); relabel(); } }, 'Remove');
      const row = h('div', { class: 'rt-opt-term' },
        h('div', { class: 'rt-rows' },
          h('div', { class: 'rt-f' }, h('label', null, 'Measured on'), targetSel),
          h('div', { class: 'rt-f' }, h('label', null, 'Measured with'), famBox),
          h('div', { class: 'rt-f' }, h('label', null, 'Metric'), metricSel),
          h('div', { class: 'rt-f' }, h('label', null, 'Looking for'), goalSel), tWrap, wWrap),
        h('div', { class: 'rt-opt-del' }, del));
      const showTarget = () => {
        const match = goalSel.value === 'match';
        tWrap.hidden = !match;
        if (match && !tVal.value) {
          const now = metricRaw(getEl(targetSel.value), metricSel.value), m = metricByKey(metricSel.value);
          tVal.value = now !== null ? String(+now.toPrecision(5)) : (m && m.absolute ? '0' : '');
        }
      };
      const fillGoals = keepGoal => {
        const m = metricByKey(metricSel.value), was = goalSel.value;
        goalSel.replaceChildren();
        if (m) for (const g of m.goals) goalSel.append(h('option', { value: g }, GOAL_LABEL[g]));
        if (keepGoal && m && m.goals.includes(was)) goalSel.value = was;
        showTarget();
      };
      targetSel.addEventListener('change', () => { fillMetrics(targetSel, metricSel, famBox); tVal.value = ''; fillGoals(); });
      metricSel.addEventListener('change', () => { tVal.value = ''; fillGoals(); });
      goalSel.addEventListener('change', showTarget);
      fillTargets(targetSel);
      if (k > 0 && targetSel.options.length) targetSel.selectedIndex = Math.min(k, targetSel.options.length - 1);     // a new goal: the next thing to measure
      fillMetrics(targetSel, metricSel, famBox); fillGoals();
      // its lists filled again for the bench as it is now, what was picked kept where it still can be
      row._refresh = () => {
        const tWas = targetSel.value, mWas = metricSel.value;
        fillTargets(targetSel); fillMetrics(targetSel, metricSel, famBox);
        if (targetSel.value !== tWas || metricSel.value !== mWas) tVal.value = '';
        fillGoals(true);
      };
      row._read = () => ({ target: getEl(targetSel.value), key: metricSel.value, goal: goalSel.value, targetVal: Number(tVal.value), weight: Number(wVal.value) });
      return row;
    };
    // weights and Remove only mean something with more than one goal
    const relabel = () => { const rows = [...termsBox.children]; rows.forEach(r => { r.querySelector('.rt-opt-del').hidden = rows.length < 2; r.querySelectorAll('.rt-f')[5].hidden = rows.length < 2; }); };
    document.getElementById('optAddTerm').addEventListener('click', () => { termsBox.append(termRow(termsBox.children.length)); relabel(); });
    SW_GATE.opt = () => designPro('optimise the bench');
    document.getElementById('btnOptimise').addEventListener('click', () => openSweeps('opt'));
    SW_FILL.opt = keep => {
      // (kept: the ticks as they were, and the goals; else the first setting ticked and one goal)
      const on = keep && varsBox.children.length ? new Set([...varsBox.querySelectorAll('input:checked')].map(cb => cb.dataset.k)) : null;
      varsBox.replaceChildren();
      allSweeps().forEach(([el, path], i) => {
        const cb = h('input', { type: 'checkbox', 'data-k': el.id + '|' + path });
        cb.checked = on ? on.has(el.id + '|' + path) : i === 0;
        const sw = el.sweeps[path];
        varsBox.append(h('label', null, cb, el.name + ': ' + paramLabel(path), h('span', { class: 'r' }, (+sw.min.toPrecision(5)) + ' to ' + (+sw.max.toPrecision(5)))));
      });
      if (keep && termsBox.children.length) { for (const r of termsBox.children) r._refresh(); return; }
      termsBox.replaceChildren(termRow(0)); relabel();
      result.textContent = ''; table.hidden = true; scanCv.style.display = 'none';
    };
    const stop = () => { if (job) job.stop = true; };
    dlg.addEventListener('close', stop);
    const f = v => +(+v).toPrecision(6);
    runBtn.addEventListener('click', () => {
      if (!designPro('optimise the bench')) return;
      if (job) return;
      const vars = [...varsBox.querySelectorAll('input:checked')].map(cb => { const [id, path] = cb.dataset.k.split('|'); return [getEl(id), path]; }).filter(([el, path]) => el && el.sweeps[path]);
      const terms = [...termsBox.children].map(r => r._read());
      if (!vars.length) { result.textContent = 'Tick at least one parameter to vary.'; return; }
      if (terms.some(q => !q.target || !q.key)) { result.textContent = 'Every goal needs something to measure.'; return; }
      if (terms.some(q => q.goal === 'match' && !isFinite(q.targetVal))) { result.textContent = 'Give each Match goal a target value.'; return; }
      checkpoint();
      const me = job = { stop: false };
      const gen = optimiseGen(vars, terms, { stop: () => me.stop });
      runBtn.disabled = true; table.hidden = true;
      // (the dock's bar says how far it has got, its Stop ends the search with the best found so far)
      const study = { what: 'Optimising', tab: 'opt', i: 0, n: 0, unit: 'traces', t0: performance.now(), stop: () => { me.stop = true; } };
      setStudy(study);
      const finish = r => {
        job = null; runBtn.disabled = false;
        if (studyJob === study) setStudy(null);
        changed(true);
        keepStudy('optimiser', { evals: r.evals, stopped: !!r.stopped, improved: !!r.improved, startMerit: r.startMerit, bestMerit: r.bestMerit,
          vars: vars.map(([el, path], i) => ({ part: el.name, path, start: r.start[i], best: r.improved ? r.best[i] : r.start[i] })),
          terms: terms.map((q, i) => ({ target: q.target.name, metric: (metricByKey(q.key) || {}).label || q.key, goal: q.goal === 'match' ? 'match ' + q.targetVal : q.goal, start: r.raw0[i], best: r.improved ? r.rawBest[i] : r.raw0[i] })),
          history: r.history.slice(), scan: r.scan.map(q => ({ v: q.v, raw: q.raw })) });
        scanCv.style.display = 'block';
        if (vars.length === 1 && terms.length === 1 && r.scan.length && !r.stopped) drawScan(scanCv, r.scan, terms[0].key, r.improved ? r.best[0] : r.start[0]);
        else drawConvergence(scanCv, r.history);
        result.textContent = (r.improved ? 'Better' : 'Nothing beat the starting settings; they are kept') + ' (' + r.evals + ' traces' + (r.stopped ? ', stopped early' : '') + ').';
        const rows = vars.map(([el, path], i) => [el.name + ': ' + paramLabel(path), f(r.start[i]) + (r.improved ? ' \u2192 ' + f(r.best[i]) : '')]);
        terms.forEach((q, i) => rows.push([q.target.name + ', ' + (metricByKey(q.key) || {}).label + (q.goal === 'match' ? ' (target ' + q.targetVal + ')' : ''),
          metricText(q.key, r.raw0[i]) + (r.improved ? ' \u2192 ' + metricText(q.key, r.rawBest[i]) : '')]));
        if (terms.length > 1) rows.push(['Merit (1 each at the start, weighted)', f(r.startMerit) + (r.improved ? ' \u2192 ' + f(r.bestMerit) : '')]);
        table.replaceChildren(h('dl', null, ...rows.flatMap(([a, b]) => [h('dt', null, a), h('dd', null, b)])));
        table.hidden = false;
      };
      const step = () => {
        const until = performance.now() + 60;
        let r;
        do r = gen.next(); while (!r.done && performance.now() < until);
        if (r.done) return finish(r.value);
        study.i = r.value.evals; study.n = Math.max(r.value.evals, r.value.budget);
        result.textContent = 'Best merit so far ' + f(r.value.best) + '.';
        setTimeout(step, 0);
      };
      result.textContent = '';
      setTimeout(step, 20);
    });
  }

  // Scan: one swept setting stepped through its From–To range, a reading plotted against it as it goes (kept for
  // File › Export › Data), and buttons that set it where the reading was best
  {
    const varSel = document.getElementById('scanVar'), targetSel = document.getElementById('scanTarget'), metricSel = document.getElementById('scanMetric');
    const famBox = document.getElementById('scanFam'), cv = document.getElementById('scanPlot'), result = document.getElementById('scanResult');
    const setBox = document.getElementById('scanSet');
    cv.after(plotSaveRow(cv, true));
    targetSel.addEventListener('change', () => fillMetrics(targetSel, metricSel, famBox));
    const clearScan = () => { result.textContent = ''; cv.style.display = 'none'; setBox.replaceChildren(); setBox.hidden = true; };
    SW_FILL.scan = keep => {
      const was = varSel.value;
      varSel.replaceChildren(...allSweeps().map(([el, path]) => h('option', { value: el.id + '|' + path }, el.name + ': ' + paramLabel(path))));
      if ([...varSel.options].some(o => o.value === was)) varSel.value = was;
      fillTargets(targetSel);
      fillMetrics(targetSel, metricSel, famBox);
      if (!keep) clearScan();
    };
    /* where the reading was best, as the metric's goals have it: its first goal if that is the smallest or the largest
       (the smallest of its size for a reading that counts either way of 0, as the optimiser does); a metric first
       matched to a target offers each of the two it also allows */
    const bestOf = (key, good) => {
      const m = metricByKey(key) || { goals: ['min'] }, abs = !!m.absolute;
      const ways = m.goals[0] === 'match' ? m.goals.filter(g => g !== 'match') : [m.goals[0]];
      return ways.map(g => ({ g, abs, q: good.reduce((a, q) => (g === 'max' ? q.raw > a.raw : (abs ? Math.abs(q.raw) < Math.abs(a.raw) : q.raw < a.raw)) ? q : a) }));
    };
    const runBtn = document.getElementById('scanRun');
    runBtn.addEventListener('click', () => {
      const [id, path] = (varSel.value || '|').split('|'), el = getEl(id), target = getEl(targetSel.value), key = metricSel.value;
      if (!el || !el.sweeps[path]) { clearScan(); result.textContent = 'Sweep a setting first: the \u223f beside it in its part\u2019s panel.'; return; }
      if (!target || !key) { clearScan(); result.textContent = 'Pick something to measure.'; return; }
      const n = Math.round(clamp(Number(document.getElementById('scanN').value) || 41, 2, 1001));
      if (studyJob) return;
      const start = getPath(el, path), sw = el.sweeps[path], range = [sw.min, sw.max];
      const m = metricByKey(key) || {}, name = el.name + ': ' + paramLabel(path);
      runBtn.disabled = true; clearScan();
      // (drawn after each slice with the points so far, over the whole range, so its shape shows early)
      const pts = [], draw = mark => { cv.style.display = 'block'; drawScan(cv, pts.slice(), key, mark, { name: 'scan', x: name, range }); };
      // a value to as many figures as its step needs (a mirror stepped by nanometres at 50 mm)
      const span = Math.abs(range[1] - range[0]) / (n - 1) || 1, at = v => String(+v.toPrecision(clamp(Math.ceil(Math.log10(Math.max(Math.abs(v), span) / span)) + 2, 3, 15)));
      const offerSets = good => {
        const best = bestOf(key, good), word = { min: 'smallest', max: 'largest' };
        setBox.replaceChildren(...best.map(({ g, abs, q }) => h('button', { class: 'rt-btn', type: 'button',
          title: 'Where ' + (m.label || key).toLowerCase() + ' on ' + target.name + ' was ' + (g === 'min' && abs ? 'nearest 0' : word[g]) + ' (' + metricText(key, q.raw) + '). One Undo step',
          onclick: () => {
            if (getEl(el.id) !== el || !el.sweeps[path]) { toast('That setting is no longer swept.', true); return; }
            pauseAll(); checkpoint(); setParam(el, path, q.v); changed(true);
            draw(q.v);
            result.textContent = result.textContent.replace(/ ?The dashed line[^.]*\.$/, '') + ' The dashed line is where it is set now.';
          } }, 'Set ' + name + ' to ' + at(q.v) + (best.length > 1 ? ' (' + word[g] + ')' : ''))));
        setBox.hidden = false;
      };
      runStudy(scanSteps(el, path, target, key, n, pts), 'Scanning ' + name, n, (out, stopped) => {
      runBtn.disabled = false;
      changed(true);
      const good = pts.filter(q => q.raw !== null);
      if (stopped) {
        // (what it got through kept on the plot; the setting is back where it was)
        if (pts.length) draw(start);
        result.textContent = 'Stopped after ' + pts.length + ' of ' + n + ' steps: ' + name + ' is back where it was.';
        if (good.length) offerSets(good);
        return;
      }
      keepStudy('scan', { part: el.name, path, setting: name, target: target.name, metric: m.label || key, start, points: pts.map(q => ({ v: q.v, raw: q.raw })) });
      draw(start);
      if (!good.length) { result.textContent = 'Nothing read there at any step.'; return; }
      const lo = good.reduce((a, q) => q.raw < a.raw ? q : a), hi = good.reduce((a, q) => q.raw > a.raw ? q : a);
      result.textContent = n + ' steps of ' + name + '. ' + (m.label || key) + ' on ' + target.name + ' from ' + metricText(key, lo.raw) + ' (at ' + at(lo.v) + ') to ' +
        metricText(key, hi.raw) + ' (at ' + at(hi.v) + ')' + (good.length < pts.length ? '; ' + (pts.length - good.length) + ' steps read nothing' : '') + '. The dashed line is where it is set now.';
      offerSets(good);
      }, () => draw(start)).tab = 'scan';
    });
  }

  document.getElementById('btnNew').addEventListener('click', () => {
    if (project.elements.length) newDlg.showModal(); else newProject();
  });

  document.getElementById('newCancel').addEventListener('click', () => newDlg.close());

  document.getElementById('newConfirm').addEventListener('click', () => { newDlg.close(); startNewBench(); });

  if (!IN_WORKER) {
    const cv = document.createElement('canvas').getContext('2d');
    const fit = () => {
      const cs = getComputedStyle(nameInput);
      cv.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      const w = cv.measureText(nameInput.value || nameInput.placeholder || '').width;
      const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth);
      nameInput.style.setProperty('--name-w', Math.ceil(w + pad + 6) + 'px');
      centreName();
    };
    /* the bench's name centred on the page (not just in the gap between the bar's two sides, which differ in
       width), wherever it then clears both sides; else back in the gap */
    const centreName = () => {
      const file = nameInput.closest('.rt-file'), bar = file && file.parentElement;
      if (!bar || window.innerWidth <= 960) { if (file) file.classList.remove('rt-centred', 'rt-squeezed'); return; }
      file.classList.remove('rt-centred');
      const B = bar.getBoundingClientRect(), F = file.getBoundingClientRect();
      const before = [...bar.children].slice(0, [...bar.children].indexOf(file)).filter(n => n.getClientRects().length);
      const leftEnd = Math.max(B.left, ...before.map(n => n.getBoundingClientRect().right));
      const right = bar.querySelector('.rt-right'), rightStart = right ? right.getBoundingClientRect().left : B.right;
      const l = B.left + B.width / 2 - F.width / 2;
      if (l > leftEnd + 12 && l + F.width < rightStart - 12) file.classList.add('rt-centred');
      // too little room between the two sides to read it (a stub of the name helps no one): hidden till there is
      file.classList.toggle('rt-squeezed', !file.classList.contains('rt-centred') && rightStart - leftEnd < 112 + 24);
    };
    // (worked out again when the bar or either side of it changes: Get Pro shown, the 3D view's icons)
    const ro = new ResizeObserver(centreName);
    ro.observe(document.querySelector('.rt-bar'));
    for (const n of document.querySelectorAll('.rt-bar .rt-right, .rt-bar .rt-quick')) ro.observe(n);
    const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    Object.defineProperty(nameInput, 'value', { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); fit(); } });
    nameInput.addEventListener('input', fit);
    if (document.fonts) document.fonts.ready.then(fit);
    fit();
  }

  nameInput.addEventListener('input', () => { project.name = nameInput.value; scheduleSave(); });

  nameInput.addEventListener('change', () => { if (!nameInput.value.trim()) { project.name = 'Untitled bench'; nameInput.value = project.name; scheduleSave(); } });

  ['dragenter', 'dragover'].forEach(t => stage.addEventListener(t, e => { e.preventDefault(); stage.classList.add('drop'); }));

  ['dragleave', 'drop'].forEach(t => stage.addEventListener(t, e => { e.preventDefault(); if (t === 'dragleave' && stage.contains(e.relatedTarget)) return; stage.classList.remove('drop'); }));

  stage.addEventListener('drop', e => {
    const f = e.dataTransfer.files[0];
    if (!f || LOCKED) return;
    if (/\.zmx$/i.test(f.name)) importZmx(f);
    else if (/\.stl$/i.test(f.name)) importStl(f, [e.clientX, e.clientY]);
    else if (/\.(step|stp)$/i.test(f.name)) importStep(f, [e.clientX, e.clientY]);
    else if (/\.jekpack$/i.test(f.name)) f.text().then(t => packInstallText(t, f.name));   // a part pack: shown, then installed if wanted
    else if (/\.(jekray|json)$/i.test(f.name)) openJekray(f);
    else toast(f.name + ' isn\u2019t a .zmx, .stl, .step, .jekray or .jekpack file.', true);
  });

}
