import { BEAM_Z, EMBED, IN_WORKER, DESIGNER, LOCKED, TEST_MODE, clamp, cloud } from '../core/constants.js';
import { designInFilm } from '../io/film-coats.js';
import { designParts, newOpticDesign, newRfdDesign, opticShow } from '../io/designs.js';
import { V, allParts, normMat, project, selectOne, setFuture, setHistory, typeLabel } from '../state/project.js';
import { getEl, lightMode, selected } from '../state/elements.js';
import { newBenchSettings } from '../state/slim.js';
import { curBench, ensureBenches, onTab } from '../state/tabs.js';
import { lastTrace, setZ, zOf } from '../engines/trace.js';
import { W, requestRender, selection, stage, sx, sy } from './render.js';
import { drag, snapVal } from './pointer.js';
import { allSweeps, isPlaying, paramLabel, pauseAll, playAll, syncPhases } from './sweeps.js';
import { scatterAheadStop } from './scatter.js';
import { V3D } from './view3d.js';
import {
  GOAL_LABEL, METRIC_FAMS, drawConvergence, drawHistogram, drawScan, measurable, metricByKey, metricWhy, scanBench,
  metricKind, metricRaw, metricText, metricsFor, monteCarlo, plotGone, optimiseGen, scanGen, scanJob, scanValue, sensitivityGen, setScanJob
} from './optimise.js';
import { SW_FILL, SW_GATE, SW_SYNC, openSweeps, swUnit, sweepsPref } from './sweeps-window.js';
import { getPath } from '../state/params.js';
import { boxNote, limitText, mainPanel, phoneSheet, readEntry, refusalText, renderPanel, setPanelClosed, showAboutPart, sideTab } from './panel.js';
import { h } from './dom.js';
import { designPro } from './pro.js';
import { showNotes, showRayLook, wireBenchSettings, showUsingBench } from './panel-cavity.js';
import { materialWanted, parseNK, plotSaveRow, setMaterialWanted } from './plots.js';
import { screenStats } from '../engines/screen-stats.js';
import { STUDIES, keepStudy, studiesNew, studiesOf } from '../engines/data-export.js';
import { changed, fitView, saveFile, suppressEls, toast, updateUndoButtons } from './actions.js';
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
/* how far the screen stands from where the light on it is smallest, along the beam, mm: by its rays, each going on as it
   arrives, or by its beam's waist (null: no light) */
function tourOffFocus(e) {
  const hits = lightMode() === 'rays' ? ((lastTrace.screens && lastTrace.screens[e.id]) || []).filter(t => !t.chief) : [];
  if (hits.length > 1) {
    const s = hits.map(t => t.dly / Math.sqrt(Math.max(1e-9, 1 - t.dly * t.dly))), W = hits.reduce((a, t) => a + t.w, 0);
    const mean = f => hits.reduce((a, t, i) => a + t.w * f(t, i), 0) / W, my = mean(t => t.y), ms = mean((t, i) => s[i]);
    const vs = mean((t, i) => (s[i] - ms) ** 2);
    return vs > 0 ? Math.abs(mean((t, i) => (t.y - my) * (s[i] - ms)) / vs) : null;
  }
  const st = screenStats(e);
  return st && st.beam ? Math.abs(st.beam.waistDist) : null;
}
/* the mirrors whose light reaches a part, and whether light reaches it that has met none: each beam on it followed back
   to the last mirror it came off */
function tourMirrors(e) {
  const beams = (lastTrace && lastTrace.beams) || [], mirrors = new Set(tourEls('mirror').map(m => m.id)), from = new Set();
  let direct = false;
  for (const b of beams) {
    if (b.endEl !== e.id) continue;
    let p = b.parent >= 0 ? beams[b.parent] : null;
    while (p && !mirrors.has(p.endEl)) p = p.parent >= 0 ? beams[p.parent] : null;
    if (p) from.add(p.endEl); else direct = true;
  }
  return { from, direct };
}
/* the tour's mirrors' places being swept: [part, path] */
const tourSwept = () => tourEls('mirror').flatMap(e => ['x', 'y'].filter(p => e.sweeps && e.sweeps[p]).map(p => [e, p]));
export const TOURS = {
  focus: { title: 'Focus a laser beam', tab: 'Tour: focus', steps: [
    { text: 'Add a light source: click the highlighted button in the parts bar, at the top of the bench, then <b>Source</b>. It sends a collimated beam to the right. (<b>Add</b>, at the bar\u2019s left, lists every part.)', target: 'source', done: () => tourEls('source').length, after: () => tourPlace('source', -90, 0) },
    { text: 'Add a lens: click the highlighted button in the parts bar, then <b>Lens</b>.', target: 'lens', done: () => tourEls('lens').length, after: () => tourPlace('lens', -20, -35) },
    { text: 'Drag the lens up into the beam. The rays bend towards a focus about 50 mm past it.', done: () => tourEls('lens').some(tourLit) },
    { text: 'Add a <b>Screen</b>, from the highlighted button, and drag it past the lens into the rays.', target: 'screen', done: () => tourEls('screen').some(tourLit) },
    { text: 'Click the screen. The panel on the right shows what arrives: the spot, its size, and the beam’s profile.', done: () => { const e = selected(); return e && e.type === 'screen'; } },
    { text: 'Drag the screen along the beam until the spot is smallest. The <b>RMS spot</b> in the panel falls as you reach the focus.', 
      // (as near as a drag gets, on the grid it snaps to: its nearest stop to the focus)
      done: () => tourEls('screen').some(e => { const d = tourOffFocus(e); return d !== null && d <= 0.51 * Math.max(1, project.snap || 0); }) },
    { text: 'That’s the focus. Click the lens to change its curvatures or glass and watch the focus move, or turn it round with a right-click. Try the Michelson tour next, or open an example.', final: true }] },
  michelson: { title: 'Build a Michelson interferometer', tab: 'Tour: Michelson', steps: [
    { text: 'Add a light source: click the highlighted button in the parts bar, at the top of the bench, then <b>Source</b>.', target: 'source', done: () => tourEls('source').length, after: () => tourPlace('source', -90, 0) },
    { text: 'Add a <b>Beam splitter</b>, from the highlighted button, and drag it into the beam. Half the light goes on, half is turned through 90°.', target: 'cube', done: () => tourEls('cube').some(tourLit), before: () => tourPlace('cube', -20, -35) },
    { text: 'Add a <b>Mirror</b>, from the highlighted button, and drag it into the straight-through beam. Then turn it to face the splitter: click it and set its <b>Angle</b> to 180 in the panel (the way it faces), or drag its round handle.', target: 'mirror', done: () => tourEls('mirror').some(tourRetro) },
    { text: 'Add a second <b>Mirror</b> in the beam the splitter turned, and turn it to face the splitter too (Angle 90 or −90, whichever points back at it).', target: 'mirror', done: () => tourEls('mirror').filter(tourRetro).length >= 2 },
    { text: 'Light from both arms now meets again at the splitter. Add a <b>Screen</b> on the splitter’s fourth side, the output port, and turn it to face the splitter (its Angle is the way it faces).', target: 'screen',
      // (both arms' light, and none that has not been to a mirror: not a screen standing in one arm, or before the splitter)
      done: () => tourEls('screen').some(e => { const L = tourMirrors(e); return L.from.size >= 2 && !L.direct; }) },
    { text: 'The light from the two mirrors interferes on the screen. Click the mirror in the straight-through beam and press the <b>\u223f</b> beside its <b>X</b> in the panel, to sweep it.', done: () => tourSwept().length > 0 },
    { text: 'Press <b>\u25b6</b> at its row in the Sweeps panel, then click the screen and watch <b>Interference</b> in its Readout. The mirror moves by one wavelength, and the screen goes bright and dark twice. Pause it when you have seen enough.',
      done: () => { const on = tourSwept().some(([e, p]) => isPlaying(e, p)); if (on) tour.played = true; return !on && !!tour.played; } },
    { text: 'That\u2019s a Michelson interferometer. Try it with another wavelength (click the source), or sweep the other mirror along its own beam.', final: true }] },
  periscope: { title: 'Build a periscope in 3D', tab: 'Tour: periscope', steps: [
    { text: 'Add a light source: click the highlighted button in the parts bar, at the top of the bench, then <b>Source</b>. It sends its beam to the right, 75 mm above the breadboard.', target: 'source', done: () => tourEls('source').length, after: () => tourPlace('source', -90, 0) },
    { text: 'Click <b>3D</b> at the bench\u2019s bottom right to see the bench in three dimensions (a bench opens in 2D, the view from above; 3D, beside it, stays for the visit once chosen). Right-drag to turn the view, scroll to zoom.', done: () => V3D.active() },
    { text: 'Add a <b>Mirror</b>, from the highlighted button. It lands in the beam, facing the source.', target: 'mirror', done: () => tourEls('mirror').some(tourLit), before: () => tourSet('mirror', 90, 0, { angle: 180 }) },
    { text: 'Click the mirror, then click it again: its arrows give way to three rings. Drag the <b>green</b> ring up to tip the mirror 45\u00b0 (hold Shift for 15\u00b0 steps), or type 45 in its <b>Tip</b>. The beam now goes straight up.', done: () => tourEls('mirror').some(e => Math.abs((e.tip || 0) - 45) < 0.5) },
    { text: 'Add a second <b>Mirror</b>. It goes straight over the first, 100 mm higher, where the beam meets it (its <b>blue arrow</b> raises and lowers it, or type its <b>z</b>).', target: 'mirror', nth: 2, done: () => tourEls('mirror').length >= 2, before: () => tourSet('mirror', 90, 0, { angle: 0, z: BEAM_Z + 100 }) },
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
/* the sweep a tour has a setting asked for start with, in place of the usual one (ui/sweeps.js sweepDefault): the
   Michelson's mirrors by one wavelength in all, slowly and in steps small enough to see each fringe pass. The usual
   \u00b110 mm goes by thousands of fringes at a step (null: the usual) */
export function tourSweep(el, path) {
  if (!tour || tour.name !== 'michelson' || el.type !== 'mirror' || el.bench !== tour.bench || (path !== 'x' && path !== 'y')) return null;
  const s0 = tourEls('source')[0], half = (s0 ? s0.wavelength : 632.8) * 1e-6 / 2, v = getPath(el, path);
  return { min: +(v - half).toFixed(6), max: +(v + half).toFixed(6), freq: 0.1, steps: 120 };
}
/* put the newest element of a type where the tour wants it, relative to the middle of the view
   (y up the bench); done once per step */
function tourPlace(type, dx, dy) {
  const list = tourEls(type), el = list[list.length - 1];
  if (!el) return;
  // its source, the first part: at the tour's own scale, whatever a narrow bench made of the view as the panel opened
  // (and as far under the tour's card as leaves the same room above the beam as below; on a phone the panel is below)
  if (type === 'source' && tour) {
    V().scale = tour.scale;
    const card = document.getElementById('coach'), under = card && !phoneSheet() ? card.getBoundingClientRect().bottom - stage.getBoundingClientRect().top : 0;
    tour.low = Math.max(0, (under - 40) / 2) / tour.scale;
  }
  el.x = snapVal(V().cx + dx); el.y = snapVal(V().cy + dy - (tour && tour.low || 0));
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
  // room for the tour's bench beside the panel each part opens as it is added (330 px, ui/panel.js; none on a phone)
  const room = (W || 800) - (phoneSheet() || mainPanel.style.display !== 'none' ? 0 : 330);
  addBench();
  const b = curBench();
  b.name = T.tab; b.view.cx = 60; b.view.cy = 0; b.view.scale = Math.max(1.5, Math.min(6, room / 230));
  project.view = b.view;
  renderBenchTabs(); changed(true);
  tour = { name, T, i: 0, bench: b.id, scale: b.view.scale, timer: setInterval(tourTick, 300) };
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
/* where a step's part is found: itself in an open list, else the parts bar's button whose list holds it, else Add */
function tourTarget(kind) {
  const all = [...document.querySelectorAll('[data-add="' + kind + '"]')];
  return [...all, ...document.querySelectorAll('.rt-rgroup[data-parts~="' + kind + '"]')].find(e => e.offsetParent !== null) || document.getElementById('btnAddPart');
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
    ...[p, join].filter(Boolean), h('div', { class: 'rt-actions' }, ...acts.filter(Boolean)));
  for (const e of document.querySelectorAll('.rt-pulse')) e.classList.remove('rt-pulse');
  const tg = st.target && tourTarget(st.target);
  if (tg) tg.classList.add('rt-pulse');
  tourCardPlace(c);
}
/* the card in the bench's top left corner, or, where it would lie over a part of the tour's bench, in the first corner
   where it lies over none. Over some in every corner (the last step's, tall, on a small window): across the foot of the
   bench, and the view moved so that the parts are in the room above it */
function tourCardPlace(c) {
  if (!c) return;
  tour.h = stage.clientHeight;
  const at = ['', 'rt-coach-tr', 'rt-coach-bl', 'rt-coach-br'];
  c.classList.remove(...at.slice(1), 'rt-coach-wide');
  const parts = project.elements.filter(onTab);
  if (phoneSheet() || V3D.active() || !parts.length) return;
  const S = stage.getBoundingClientRect(), PAD = 20;                  // (px: a part's middle is not its edge)
  for (const k of at) {
    if (k) c.classList.add(k);
    const r = c.getBoundingClientRect();
    if (!parts.some(e => { const x = sx(e.x) + S.left, y = sy(e.y) + S.top; return x > r.left - PAD && x < r.right + PAD && y > r.top - PAD && y < r.bottom + PAD; })) return;
    if (k) c.classList.remove(k);
  }
  const top = c.getBoundingClientRect().top - S.top;                  // (at the top left still: under the parts bar)
  c.classList.add('rt-coach-wide');
  const foot = c.getBoundingClientRect().top - S.top, xs = parts.map(e => e.x), ys = parts.map(e => e.y), v = V(), EDGE = 18;      // (mm round their middles)
  const x0 = Math.min(...xs) - EDGE, x1 = Math.max(...xs) + EDGE, y0 = Math.min(...ys) - EDGE, y1 = Math.max(...ys) + EDGE;
  if (foot - top < 80) return;
  v.scale = Math.min(v.scale, W / (x1 - x0), (foot - top) / (y1 - y0));
  v.cx = (x0 + x1) / 2; v.cy = (y0 + y1) / 2 + ((top + foot) / 2 - (sy(v.cy))) / v.scale;
  requestRender();
}
export function tourTick() {
  if (!tour) return;
  // the tour's tab gone (closed, or a file opened over it): the tour ends with it
  if (!project.benches.some(b => b.id === tour.bench)) { endTour(); return; }
  if (project.tab !== tour.bench) return;
  const st = tour.T.steps[tour.i];
  if (tour.h !== stage.clientHeight) tourCardPlace(document.getElementById('coach'));       // (the Sweeps panel opened under the bench)
  if (st.final) { for (const e of document.querySelectorAll('.rt-pulse')) e.classList.remove('rt-pulse'); return; }
  const tg = st.target && tourTarget(st.target);           // the palette may have moved it into More
  if (tg && !tg.classList.contains('rt-pulse')) { for (const e of document.querySelectorAll('.rt-pulse')) e.classList.remove('rt-pulse'); tg.classList.add('rt-pulse'); }
  // a part the step asks for, just added: put where the step can use it
  // (nth: the second of its kind the tour asks for; the first stays where it is)
  if (st.before && !tour.placed && tourEls(st.target).length >= (st.nth || 1)) { tour.placed = true; st.before(); }
  let ok = false;
  try { ok = !!st.done(); } catch (err) { ok = false; }
  // (not while a part is being dragged past the place: where it is let go)
  if (ok && drag) ok = false;
  if (ok && st.after) st.after();
  if (ok) { tour.placed = false; tour.i++; tourShow(); const c = document.getElementById('coach'); if (c) { c.classList.remove('rt-flash'); void c.offsetWidth; c.classList.add('rt-flash'); } }
}
/* An empty tab: what to do first */
export function updateEmpty(testing = !TEST_MODE) {
  // (not while a bench is being opened: its loading bar is there instead, ui/opening.js)
  const empty = testing && !EMBED && !tour && !project.elements.some(onTab) && !document.getElementById('welcome') && !document.getElementById('benchOpening');
  // (its parts all suppressed: that, and how to have them back)
  const off = empty ? allParts().filter(e => e.suppressed && onTab(e)) : [], n = String(off.length);
  let c = document.getElementById('emptyHint');
  if (c && (!empty || c.dataset.off !== n)) { c.remove(); c = null; }
  if (!empty || c) return;
  const pk = document.getElementById('picker');
  document.getElementById('stage').append(h('div', { class: 'rt-empty', id: 'emptyHint', 'data-off': n, hidden: !!(pk && !pk.hidden) }, ...(off.length ? [
    h('p', null, h('b', null, off.length === 1 ? 'The one part here is suppressed.' : 'All ' + n + ' parts here are suppressed.'), off.length === 1 ? ' The parts list keeps it, struck through: right-click it there and choose Unsuppress, or:'
      : ' The parts list keeps them, struck through: right-click one there and choose Unsuppress, or:'),
    h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn primary', type: 'button', onclick: () => suppressEls(off, false) }, off.length === 1 ? 'Unsuppress it' : 'Unsuppress them all'))] : [
    h('p', null, h('b', null, 'This bench is empty.'), ' Add a part with Add, the first button of the parts rail across the top (or press A), or:'),
    h('div', { class: 'rt-actions' },
      h('button', { class: 'rt-btn primary', type: 'button', onclick: () => startTour('focus') }, 'Take the 2-minute tour'),
      h('button', { class: 'rt-btn', type: 'button', onclick: () => openGallery() }, 'Browse examples'))])));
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

/* Fill a "measured on" list and keep its metric and goal lists in step */
function fillTargets(sel) {
  sel.replaceChildren();
  for (const el of measurable()) sel.append(h('option', { value: el.id }, el.name + ' (' + typeLabel(el).toLowerCase() + ')'));
}
/* One tab per kind of measurement the chosen element offers; the metric list shows that
   kind only. The tabs remember their choice across openings. */
function fillMetrics(targetSel, metricSel, famBox) {
  const el = getEl(targetSel.value), was = metricSel.value, mode = lightMode();
  metricSel.replaceChildren();
  famBox.replaceChildren();
  // the light model changed while this is shown: the lists again, and what follows the metric with them if it had to change
  famBox._again = () => { if (lightMode() === mode) return; const k = metricSel.value; fillMetrics(targetSel, metricSel, famBox); if (metricSel.value !== k) metricSel.dispatchEvent(new Event('change')); };
  if (!el) return;
  const all = metricsFor(metricKind(el));
  const fams = METRIC_FAMS.filter(([f]) => all.some(m => m.fam === f));
  // what the light model does not give is greyed, and says why
  const why = new Map(fams.map(([f]) => { const of = all.filter(m => m.fam === f), w = of.map(m => metricWhy(el, m)); return [f, w.every(x => x) ? w[0] : '']; }));
  if (!fams.some(([f]) => f === famBox.dataset.fam && !why.get(f))) famBox.dataset.fam = (fams.find(([f]) => !why.get(f)) || fams[0] || [''])[0];
  for (const [f, label] of fams) {
    const no = why.get(f);
    famBox.append(h('button', { class: 'rt-tab' + (f === famBox.dataset.fam ? ' on' : '') + (no ? ' empty' : ''), type: 'button', title: no || undefined, 'aria-disabled': no ? 'true' : undefined,
      onclick: () => { if (no) { toast(no + '.', true); return; } famBox.dataset.fam = f; fillMetrics(targetSel, metricSel, famBox); metricSel.dispatchEvent(new Event('change')); } }, label));
  }
  for (const m of all) if (m.fam === famBox.dataset.fam) { const no = metricWhy(el, m); metricSel.append(h('option', { value: m.key, disabled: no ? '' : undefined, title: no || undefined }, m.label + (no ? ' (not in this light model)' : ''))); }
  const left = [...metricSel.options].filter(o => !o.disabled);
  metricSel.value = left.some(o => o.value === was) ? was : left.length ? left[0].value : '';
}

/* a new bench, from JEKsuite's New (#new): what was on the bench kept in Earlier versions, unlinked from the cloud */
export function startNewBench() { if (project.elements.length) keepSnapshot('Before New', true); if (cloud) cloudLink(null); newProject(); if (DESIGNER) opticShow(); }
export function newProject() {
  pauseAll();
  checkpoint(false, true);
  studiesNew();
  project.elements = []; project.fibres = []; project.suppressed = []; project.parked = []; project.boxes = [];
  newBenchSettings(project);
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

/* a study under way on the page: stop once it is asked to end, halt a promise of that, so a wait for a worker ends with it */
function studyJob(o) {
  const me = Object.assign(o, { stop: false });
  me.halt = new Promise(r => { me.end = () => { me.stop = true; scatterAheadStop(); r(); }; });
  return me;
}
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
    designParts(list, rf ? {} : { optical: true });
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
    SW_SYNC.tol = () => { if (famBox._again) famBox._again(); for (const pm of varsBox.querySelectorAll('.rt-tolpm')) pm._show(); };
    SW_GATE.tol = () => designPro('tolerance the bench');
    SW_FILL.tol = () => {
      varsBox.replaceChildren();
      for (const [el, path] of allSweeps()) {
        const cb = h('input', { type: 'checkbox', checked: true, 'data-k': el.id + '|' + path });
        const sw = el.sweeps[path], name = el.name + ': ' + paramLabel(path);
        const pm = h('input', { type: 'text', inputmode: 'decimal', class: 'rt-tolpm', 'aria-label': name + ': spread, ±', placeholder: (+sw.min.toPrecision(5)) + ' to ' + (+sw.max.toPrecision(5)),
          value: sw.tol > 0 ? String(sw.tol) : '', title: 'The spread: ± about the setting\u2019s value. Blank: its From\u2013To range' });
        pm.addEventListener('change', () => {
          const v = Number(pm.value.trim());
          checkpoint();
          if (pm.value.trim() && v > 0 && isFinite(v)) sw.tol = v; else { delete sw.tol; pm.value = ''; }
          changed(false);
        });
        // (typed on Play, or its range changed there: the same here)
        pm._show = () => { if (document.activeElement === pm) return; pm.value = sw.tol > 0 ? String(sw.tol) : ''; pm.placeholder = (+sw.min.toPrecision(5)) + ' to ' + (+sw.max.toPrecision(5)); };
        varsBox.append(h('label', null, cb, name, h('span', { class: 'r' }, '\u00b1 ', pm)));
      }
      fillTargets(targetSel);
      fillMetrics(targetSel, metricSel, famBox);
      showTol();
    };
    // what was last found on this bench, the sensitivities or the trials: as it ends, and again when the dock is next opened
    const showTol = () => {
      const a = STUDIES.sensitivity, b = STUDIES.tolerance;
      if (a && !(b && b.when > a.when)) showSens(); else if (b) showTrials();
      else { result.textContent = ''; plotGone(hist); sens.replaceChildren(); }
    };
    const showSens = () => {
      const S = STUDIES.sensitivity, key = S.key;
      plotGone(hist);
      const head = h('tr', null, h('th', null, 'Parameter'), h('th', null, 'At the low end'),
        h('th', null, 'At the high end'), h('th', null, 'Worst swing'), h('th', null, ''));
      const table = h('table', { class: 'rt-sens' }, head);
      const top = S.rows.length ? S.rows[0].worst : 0;
      for (const r of S.rows) {
        const d = v => v === null ? 'no reading' : (v > 0 ? '+' : '') + metricText(key, v);
        table.append(h('tr', null,
          h('td', null, r.part + ': ' + paramLabel(r.path)),
          h('td', { class: 'n' }, d(r.dLo)),
          h('td', { class: 'n' }, d(r.dHi)),
          h('td', { class: 'n' }, metricText(key, r.worst)),
          h('td', { style: 'width:28%' }, h('span', { class: 'bar', style: 'width:' + (top ? Math.max(2, 100 * r.worst / top) : 2) + '%' }))));
      }
      sens.replaceChildren(table);
      result.textContent = 'Nominal ' + metricText(key, S.base) + '. Worst case if every tolerance went the wrong way at once: ' +
        metricText(key, S.rows.reduce((a, r) => a + r.worst, 0)) + ' of change; ' + metricText(key, S.rss) +
        ' added in quadrature, which is the realistic figure.';
    };
    const showTrials = () => {
      const { samples, nominal, key } = STUDIES.tolerance;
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
    };
    document.getElementById('btnTol').addEventListener('click', () => openSweeps('tol'));
    dlg.addEventListener('close', () => { running = false; });
    document.getElementById('tolSensRun').addEventListener('click', () => {
      if (!designPro('tolerance the bench')) return;
      if (running) return;
      const vars = pickedVars();
      const target = getEl(targetSel.value), key = metricSel.value;
      if (!vars.length || !target) { result.textContent = 'Pick at least one parameter and something to measure.'; return; }
      checkpoint();
      running = true;
      const of = studiesOf(), gen = sensitivityGen(vars, target, key, true);
      const step = () => {
        if (dlg.hidden || studiesOf() !== of) running = false;                // (the dock closed, or another bench opened)
        if (!running) return;
        const r = gen.next();
        if (r.done) { running = false; finish(r.value); return; }
        result.textContent = 'Reading ' + (r.value.i + 1) + ' of ' + r.value.n + '\u2026';
        r.value.wait.then(step);
      };
      const finish = S => {
        changed(true);
        if (!S) { result.textContent = 'The bench was changed: run it again.'; return; }
        keepStudy('sensitivity', { target: target.name, metric: (metricByKey(key) || {}).label || key, base: S.base, rss: S.rss, key,
          rows: S.rows.map(r => ({ part: r.el.name, path: r.path, lo: r.lo, hi: r.hi, dLo: r.dLo, dHi: r.dHi, worst: r.worst })) });
        showSens();
      };
      step();
    });
    document.getElementById('tolRun').addEventListener('click', () => {
      if (!designPro('tolerance the bench')) return;
      if (running) return;
      const vars = pickedVars();
      const target = getEl(targetSel.value);
      const key = metricSel.value;
      const trials = Math.round(clamp(Number(document.getElementById('tolN').value) || 200, 10, 5000));
      const dist = document.getElementById('tolDist').value;
      if (!vars.length || !target) { result.textContent = 'Pick at least one parameter and something to measure.'; return; }
      running = true;
      const of = studiesOf();
      result.textContent = 'Running\u2026';
      monteCarlo(vars, target, key, trials, dist,
        (i, n) => { result.textContent = 'Trial ' + i + ' of ' + n + '\u2026'; },
        (samples, nominal) => {
          running = false;
          if (!samples.length) { result.textContent = 'No trial produced a reading there.'; return; }
          keepStudy('tolerance', { target: target.name, metric: (metricByKey(key) || {}).label || key, nominal, dist: dist === 'uniform' ? 'uniform across each spread' : 'Gaussian, each spread 3 sigma', key, samples: samples.slice() });
          showTrials();
        },
        () => { if (studiesOf() !== of) running = false; return running && !dlg.hidden; });       // (another bench opened: it ends, and keeps nothing)
    });
  }

  {
    const dlg = document.getElementById('sweepsDock');
    const varsBox = document.getElementById('optVars'), termsBox = document.getElementById('optTerms');
    const result = document.getElementById('optResult'), scanCv = document.getElementById('optScan'), table = document.getElementById('optTable');
    const runBtn = document.getElementById('optRun'), stopBtn = document.getElementById('optStop');
    scanCv.after(plotSaveRow(scanCv, true));
    let job = null;
    // one goal: what it is measured on, with what, which way, and its weight among several
    const termRow = was => {
      const targetSel = h('select'), metricSel = h('select'), goalSel = h('select'), famBox = h('div', { class: 'rt-tabs', style: 'margin:0' });
      const tVal = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'target' }), wVal = h('input', { type: 'text', inputmode: 'decimal', value: '1' });
      const tWrap = h('div', { class: 'rt-f', hidden: '' }, h('label', null, 'Target'), tVal), wWrap = h('div', { class: 'rt-f' }, h('label', null, 'Weight'), wVal);
      const del = h('button', { class: 'rt-btn', type: 'button', title: 'Remove this goal', onclick: () => { row.remove(); relabel(); } }, 'Remove');
      const row = h('div', { class: 'rt-opt-term' },
        h('div', { class: 'rt-rows' },
          h('div', { class: 'rt-f' }, h('label', null, 'Measured on'), targetSel),
          h('div', { class: 'rt-f wide' }, h('label', null, 'Measured with'), famBox),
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
      const fillGoals = () => {
        const m = metricByKey(metricSel.value);
        goalSel.replaceChildren();
        if (m) for (const g of m.goals) goalSel.append(h('option', { value: g }, GOAL_LABEL[g]));
        showTarget();
      };
      targetSel.addEventListener('change', () => { fillMetrics(targetSel, metricSel, famBox); tVal.value = ''; fillGoals(); });
      metricSel.addEventListener('change', () => { tVal.value = ''; fillGoals(); });
      goalSel.addEventListener('change', showTarget);
      fillTargets(targetSel);
      const opts = s => [...s.options].filter(o => !o.disabled).map(o => o.value);
      if (was) {
        // a goal set up already, the list filled again
        if (opts(targetSel).includes(was.target)) { targetSel.value = was.target; famBox.dataset.fam = was.fam; }
        fillMetrics(targetSel, metricSel, famBox);
        if (opts(metricSel).includes(was.key)) { metricSel.value = was.key; fillGoals(); goalSel.value = was.goal; tVal.value = was.tVal; wVal.value = was.wVal; showTarget(); } else fillGoals();
      } else {
        // a new goal: the next thing to measure where the goal before it is measured, as what is varied changes the light
        // there; the next part when every measure there is taken
        const rows = [...termsBox.children].map(r => r._keep()), prev = rows[rows.length - 1], ids = opts(targetSel);
        const at = prev ? Math.max(0, ids.indexOf(prev.target)) : 0;
        if (prev) famBox.dataset.fam = prev.fam;
        for (const id of [...ids.slice(at), ...ids.slice(0, at)]) {
          targetSel.value = id; fillMetrics(targetSel, metricSel, famBox);
          const free = opts(metricSel).find(key => !rows.some(r => r.target === id && r.key === key));
          if (free) { metricSel.value = free; break; }
        }
        fillGoals();
      }
      row._keep = () => ({ target: targetSel.value, fam: famBox.dataset.fam, key: metricSel.value, goal: goalSel.value, tVal: tVal.value, wVal: wVal.value });
      row._read = () => ({ target: getEl(targetSel.value), key: metricSel.value, goal: goalSel.value, targetVal: Number(tVal.value), weight: Number(wVal.value) });
      return row;
    };
    // weights and Remove only mean something with more than one goal
    const relabel = () => { const rows = [...termsBox.children]; rows.forEach(r => { r.querySelector('.rt-opt-del').hidden = rows.length < 2; r.querySelectorAll('.rt-f')[5].hidden = rows.length < 2; }); };
    document.getElementById('optAddTerm').addEventListener('click', () => { termsBox.append(termRow()); relabel(); });
    SW_GATE.opt = () => designPro('optimise the bench');
    document.getElementById('btnOptimise').addEventListener('click', () => openSweeps('opt'));
    SW_SYNC.opt = () => { for (const b of termsBox.querySelectorAll('.rt-tabs')) if (b._again) b._again(); };
    // (filled again for a list changed, by Undo say, or the dock opened again: what was set up on this bench stays)
    let filledFor = null, ticks = new Map();
    SW_FILL.opt = () => {
      const same = filledFor === studiesOf(), was = same ? [...termsBox.children].map(r => r._keep()) : [];
      if (!same) ticks = new Map();
      for (const cb of same ? varsBox.querySelectorAll('input') : []) ticks.set(cb.dataset.k, cb.checked);
      filledFor = studiesOf();
      const known = allSweeps().some(([el, path]) => ticks.has(el.id + '|' + path));
      varsBox.replaceChildren();
      allSweeps().forEach(([el, path], i) => {
        const cb = h('input', { type: 'checkbox', 'data-k': el.id + '|' + path });
        cb.checked = known ? !!ticks.get(el.id + '|' + path) : i === 0;
        const sw = el.sweeps[path];
        varsBox.append(h('label', null, cb, el.name + ': ' + paramLabel(path), h('span', { class: 'r' }, (+sw.min.toPrecision(5)) + ' to ' + (+sw.max.toPrecision(5)))));
      });
      termsBox.replaceChildren();
      for (const q of was.length ? was : [null]) termsBox.append(termRow(q));
      relabel();
      if (same) return;                                    // (and what the last search here found)
      result.textContent = ''; table.hidden = true; plotGone(scanCv);
    };
    const stop = () => { if (job) job.end(); };
    dlg.addEventListener('close', stop);
    stopBtn.addEventListener('click', stop);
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
      const me = job = studyJob({}), of = studiesOf();
      const gen = optimiseGen(vars, terms, { wait: true, stop: () => me.stop || studiesOf() !== of });
      runBtn.disabled = true; stopBtn.hidden = false; table.hidden = true;
      const finish = r => {
        job = null; runBtn.disabled = false; stopBtn.hidden = true;
        changed(true);
        if (studiesOf() !== of) { result.textContent = ''; return; }            // (another bench was opened meanwhile)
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
        do r = gen.next(); while (!r.done && !r.value.wait && performance.now() < until);
        if (r.done) return finish(r.value);
        result.textContent = 'Searching: ' + r.value.evals + ' of about ' + r.value.budget + ' traces, best merit ' + f(r.value.best) + '\u2026';
        if (r.value.wait) Promise.race([r.value.wait, me.halt]).then(step); else setTimeout(step, 0);
      };
      result.textContent = 'Searching\u2026';
      setTimeout(step, 20);
    });
  }

  // Scan: one swept setting stepped through its From–To range, a reading plotted against it (kept for File › Export › Data)
  {
    const varSel = document.getElementById('scanVar'), targetSel = document.getElementById('scanTarget'), metricSel = document.getElementById('scanMetric');
    const famBox = document.getElementById('scanFam'), cv = document.getElementById('scanPlot'), result = document.getElementById('scanResult');
    const runBtn = document.getElementById('scanRun'), stopBtn = document.getElementById('scanStop');
    // a scan under way: Stop ends it with what it has read; closing the dock, or its list filled afresh, drops it
    const ended = () => { setScanJob(null); runBtn.disabled = false; stopBtn.hidden = true; };
    stopBtn.addEventListener('click', () => { if (scanJob) scanJob.end(); });
    document.getElementById('sweepsDock').addEventListener('close', ended);
    cv.after(plotSaveRow(cv, true));
    // what it measures (the tab of measures and the one picked in it), kept in the browser as its Steps are: found again
    // wherever the part measured offers it
    const measure = () => {
      if (sweepsPref('scanFam')) famBox.dataset.fam = sweepsPref('scanFam');
      fillMetrics(targetSel, metricSel, famBox);
      const key = sweepsPref('scanMetric'); if ([...metricSel.options].some(o => o.value === key)) metricSel.value = key;
    };
    metricSel.addEventListener('change', () => { sweepsPref('scanFam', famBox.dataset.fam); sweepsPref('scanMetric', metricSel.value); });
    targetSel.addEventListener('change', measure);
    // its steps, 2 to 1001, kept in the browser: the box shows the count used
    const nBox = document.getElementById('scanN');
    let nWas = sweepsPref('scanN') > 0 ? Math.round(clamp(sweepsPref('scanN'), 2, 1001)) : 41;
    nBox.value = String(nWas);
    const scanSteps = () => {
      const q = readEntry(nBox.value);
      if (!q.why) nWas = Math.round(clamp(q.v, 2, 1001));
      nBox.value = String(nWas);
      const why = q.why ? refusalText(q.why, nBox.value) : limitText(q.v, nWas);
      if (why) boxNote(nBox, why);
      sweepsPref('scanN', nWas);
      return nWas;
    };
    nBox.addEventListener('change', scanSteps);
    nBox.addEventListener('input', () => boxNote(nBox, ''));
    nBox.addEventListener('dblclick', () => nBox.select());
    SW_FILL.scan = () => {
      ended();
      const was = varSel.value;
      varSel.replaceChildren(...allSweeps().map(([el, path]) => h('option', { value: el.id + '|' + path }, el.name + ': ' + paramLabel(path))));
      if ([...varSel.options].some(o => o.value === was)) varSel.value = was;
      const tw = targetSel.value;
      fillTargets(targetSel);
      if ([...targetSel.options].some(o => o.value === tw)) targetSel.value = tw;
      measure();
      showScan();
    };
    // the last scan of this bench, its plot and what it says: as it ends, and again when the dock is next opened
    const showScan = () => {
      const S = STUDIES.scan;
      if (!S) { result.textContent = ''; plotGone(cv); return; }
      // (where the setting is now: null with its part gone)
      const el = getEl(S.id), v = el && getPath(el, S.path), now = typeof v === 'number' ? v : null;
      shown = S; shownAt = now; shownOld = behind(S);
      const { points: pts, key, n } = S, good = pts.filter(q => q.raw !== null), cut = pts.length < n;
      cv.style.display = 'block';
      drawScan(cv, pts, key, now, { name: 'scan', x: S.setting, unit: S.unit });
      cv.style.opacity = shownOld ? '0.55' : '';
      const old = shownOld && !S.moved ? 'Of the bench as it was before it was changed: scan again to read it as it is. ' : '';
      const did = (cut ? 'Stopped after ' + pts.length + ' of ' : '') + n + ' steps of ' + S.setting + (S.moved ? ', as the bench was changed' : '') + '. ';
      // the steps the part cannot be at, and why (from the first such step to the last)
      const no = [...new Set(pts.map(q => q.why).filter(Boolean))].map(why => { const on = pts.filter(q => q.why === why), a = on[0].v, b = on[on.length - 1].v;
        return ' At ' + scanValue(a, pts) + (on.length > 1 ? ' to ' + scanValue(b, pts) : '') + ', ' + why + '.'; }).join('');
      if (!good.length) { result.textContent = old + (cut ? did : '') + 'Nothing read there at any step.' + no; return; }
      const lo = good.reduce((a, q) => q.raw < a.raw ? q : a), hi = good.reduce((a, q) => q.raw > a.raw ? q : a);
      const at = v => scanValue(v, pts);
      result.textContent = old + did + S.metric + ' on ' + S.target + ' from ' + metricText(key, lo.raw) + ' (at ' + at(lo.v) + ') to ' +
        metricText(key, hi.raw) + ' (at ' + at(hi.v) + ')' + (good.length < pts.length ? '; ' + (pts.length - good.length) + ' steps read nothing' : '') + '.' + no +
        (now === null ? '' : Math.min(good[0].v, good[good.length - 1].v) <= now && now <= Math.max(good[0].v, good[good.length - 1].v) ? ' The dashed line is where it is set now.' : ' It is set at ' + at(now) + ' now, off this plot.');
    };
    // the line follows the setting, by hand or as a sweep plays
    let shown = null, shownAt = null, shownOld = false;
    // the bench changed since, by anything but the setting scanned (undone, it is the scan's again)
    const behind = S => { const el = getEl(S.id); return !el || !getEl(S.targetId) || scanBench(el, S.path, S.start) !== S.of; };
    SW_SYNC.scan = () => {
      if (!scanJob && famBox._again) famBox._again();
      if (scanJob || !shown || STUDIES.scan !== shown) return;
      const el = getEl(shown.id), v = el && getPath(el, shown.path);
      if ((typeof v === 'number' ? v : null) !== shownAt || behind(shown) !== shownOld) showScan();
    };
    runBtn.addEventListener('click', () => {
      const [id, path] = (varSel.value || '|').split('|'), el = getEl(id), target = getEl(targetSel.value), key = metricSel.value;
      if (!el || !el.sweeps[path]) { result.textContent = 'Sweep a setting first: the \u223f beside it in its part\u2019s panel.'; return; }
      if (!target || !key) { result.textContent = 'Pick something to measure.'; return; }
      const n = scanSteps();
      const start = getPath(el, path);
      if (scanJob) return;
      const m = metricByKey(key) || {}, name = el.name + ': ' + paramLabel(path);
      const me = setScanJob(studyJob({ i: 0, n, of: studiesOf() })), of = scanBench(el, path, start), unit = swUnit(el, path), gen = scanGen(el, path, target, key, n, 40);
      runBtn.disabled = true; stopBtn.hidden = false;
      const finish = ({ pts, moved }) => {
        ended();
        changed(false);
        keepStudy('scan', { id, part: el.name, path, setting: name, unit, of, target: target.name, targetId: target.id, key, metric: m.label || key, start, n, moved, points: pts.map(q => ({ ...q })) });
        showScan();
      };
      // (a few steps, then the page's turn: ui/optimise.js scanGen)
      let had = [];
      const step = () => {
        if (scanJob !== me) return;                                            // (the dock closed, or its list another)
        if (studiesOf() !== me.of) { ended(); result.textContent = ''; return; }       // (another bench opened)
        if (me.stop) return finish({ pts: had });
        const r = gen.next();
        if (r.done) return finish(r.value);
        me.i = r.value.i; had = r.value.pts;
        result.textContent = 'Scanning: ' + me.i + ' of ' + n + ' steps\u2026';
        // (a step's answer still being worked out by a worker: waited for)
        if (r.value.wait) Promise.race([r.value.wait, me.halt]).then(step); else setTimeout(step, 0);
      };
      result.textContent = 'Scanning\u2026';
      setTimeout(step, 0);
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
      if (bar) bar.classList.remove('rt-short', 'rt-shorter', 'rt-shortest');
      if (!bar || window.innerWidth <= 960) { if (file) file.classList.remove('rt-centred'); return; }
      file.classList.remove('rt-centred');
      const before = [...bar.children].slice(0, [...bar.children].indexOf(file)), right = bar.querySelector('.rt-right');
      const ends = () => {
        const B = bar.getBoundingClientRect(), rights = before.filter(n => n.getClientRects().length).map(n => n.getBoundingClientRect().right);
        return [Math.max(B.left, ...rights), right ? right.getBoundingClientRect().left : B.right];
      };
      // too little room between the two sides to read it: the bar's own words and icons give way, one lot at a time
      for (const c of ['rt-short', 'rt-shorter', 'rt-shortest']) { const [a, b] = ends(); if (b - a < 112 + 24) bar.classList.add(c); }
      const B = bar.getBoundingClientRect(), F = file.getBoundingClientRect(), [leftEnd, rightStart] = ends();
      const l = B.left + B.width / 2 - F.width / 2;
      if (l > leftEnd + 12 && l + F.width < rightStart - 12) file.classList.add('rt-centred');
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

  ['dragenter', 'dragover'].forEach(t => stage.addEventListener(t, e => { e.preventDefault(); if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) stage.classList.add('drop'); }));     // (a part from its list is not a file)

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
