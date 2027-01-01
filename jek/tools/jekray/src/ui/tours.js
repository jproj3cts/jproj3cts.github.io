import { BEAM_Z, DESIGNER, OPTIC, cloud } from '../core/constants.js';
import { fmtNum } from '../core/format.js';
import { designInFilm } from '../io/film-coats.js';
import { designParts, newOpticDesign, newRfdDesign, opticShow } from '../io/designs.js';
import { V, allParts, normMat, project, selectOne, typeLabel } from '../state/project.js';
import { getEl, lightMode, selected } from '../state/elements.js';
import { newBenchSettings } from '../state/slim.js';
import { curBench, ensureBenches, onTab } from '../state/tabs.js';
import { lastTrace, setZ, traceScene, zOf } from '../engines/trace.js';
import { H, W, openedFit, requestRender, resize, selection, stage, sx, sy } from './render.js';
import { drag, snapVal } from './pointer.js';
import { drivesRest } from '../state/clock.js';
import { pauseBench, playBench } from './drives.js';
import { allSweeps, benchToSave, isPlaying, pauseAll, playing, stopAll, sweepEdited, sweepLimit, syncPhases } from './sweeps.js';
import { V3D } from './view3d.js';
import {
  GOAL_LABEL, metricFams, drawConvergence, drawHistogram, drawScan, measurable, metricByKey, metricName, metricWhy,
  closedKey, closedName, scanBench, metricBare, metricRaw, metricRead, metricText, metricTexts, metricsOf, monteCarloGen, plotGone, optimiseGen, optimiseSaid, runStudy, scanGen, scanPeaks,
  scanValue, sensitivityGen, studyJob, trialsWorst, worstCaseGen
} from './optimise.js';
import { SW_AIM, SW_FILL, SW_GATE, SW_SYNC, openSweeps, settingName, sweptPart, swUnit, sweepsPref } from './sweeps-window.js';
import { getPath, setParam } from '../state/params.js';
import { benchBox, boxNote, enterStays, limitText, mainPanel, naming, numInput, panelsAsked, panelsToggle, phoneSheet, readEntry, refusalText, renderPanel, showAboutPart, sideTab, withRefs } from './panel.js';
import { h } from '../../../shared/ui/dom.js';
import { designPro } from '../../../shared/ui/pro.js';
import { showNotes, showRayLook, wireBenchSettings, showUsingBench } from './panel-cavity.js';
import { materialWanted, parseNK, plotSaveRow, setMaterialWanted } from './plots.js';
import { screenStats } from '../engines/screen-stats.js';
import { loopClosedHere } from '../engines/loop.js';
import { STUDIES, keepStudy, studiesNew, studiesOf } from '../engines/data-export.js';
import { changed, fitView, suppressEls, toast, markUnsaved, unsaved } from './actions.js';
import { addBench, checkpoint, redo, renderBenchTabs, undo } from './tabs.js';
import { exportLayout } from '../io/layout.js';
import { openJekray, opening, openProjectData } from '../io/open.js';
import { IMPORT_AS } from '../io/zmx-import.js';
import { exportZmx, importZmx } from '../io/zmx-export.js';
import { importObjectFromCloud, zmxFromCloud } from '../io/cloud-files.js';
import { assignPalette, expMenuShown, importStl, palette } from './experimental.js';
import { importStep } from '../io/step.js';
import { layoutPalette } from './rail.js';
import { packInstallText } from '../io/packs.js';
import { saveBench, saver } from '../io/cloud.js';
import { keepSnapshot, scheduleSave } from '../io/autosave.js';
import { hideWelcome, welcomeGone } from './welcome.js';
import { track } from '../../../shared/io/usage.js';
import { account, accountsOn, signInRow } from '../../../shared/io/account.js';
import { noteRecent } from '../io/recent.js';
import { EMBED, IN_WORKER, LOCKED, TEST_MODE } from '../../../shared/core/runtime.js';
import { clamp } from '../../../shared/core/limits.js';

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
    { text: 'Add a light source: click the highlighted button in the parts bar, at the top of the bench, then <b>Laser source</b>. It sends a collimated beam to the right. (<b>Add</b>, at the bar\u2019s left, lists every part.)', target: 'source', done: () => tourEls('source').length, after: () => tourPlace('source', -90, 0) },
    { text: 'Add a lens: click the highlighted button in the parts bar, then <b>Lens</b>.', target: 'lens', done: () => tourEls('lens').length, after: () => tourPlace('lens', -20, -35) },
    { text: 'Drag the lens up into the beam. The rays bend towards a focus about 50 mm past it.', done: () => tourEls('lens').some(tourLit) },
    { text: 'Add a <b>Screen</b>, from the highlighted button, and drag it past the lens into the rays.', target: 'screen', done: () => tourEls('screen').some(tourLit) },
    { text: 'Click the screen. The line at the top of its panel gives the spot’s RMS radius and how much of the light reaches the screen.',
      ready: 'The screen is selected. The line at the top of its panel gives the spot’s RMS radius and how much of the light reaches the screen.', done: () => { const e = selected(); return e && e.type === 'screen'; } },
    { text: 'Drag the screen along the beam until the spot is smallest. The <b>Spot</b> at the top of the panel gets smaller as you reach the focus.', 
      // (as near as a drag gets, on the grid it snaps to: its nearest stop to the focus)
      done: () => tourEls('screen').some(e => { const d = tourOffFocus(e); return d !== null && d <= 0.51 * Math.max(1, project.snap || 0); }) },
    { text: 'That’s the focus. Click the lens to change its curvatures or glass and watch the focus move, or turn it round with a right-click. Try the Michelson tour next, or open an example.', final: true }] },
  michelson: { title: 'Build a Michelson interferometer', tab: 'Tour: Michelson', steps: [
    { text: 'Add a light source: click the highlighted button in the parts bar, at the top of the bench, then <b>Laser source</b>.', target: 'source', done: () => tourEls('source').length, after: () => tourPlace('source', -90, 0) },
    { text: 'Add a <b>Beam splitter</b>, from the highlighted button, and drag it into the beam. Half the light goes on, half is turned through 90°.', target: 'cube', done: () => tourEls('cube').some(tourLit), before: () => tourPlace('cube', -20, -35) },
    { text: 'Add a <b>Mirror</b>, from the highlighted button, and drag it into the straight-through beam. Then turn it to face the splitter: click it and set its <b>Angle</b> to 180 in the panel (the way it faces), or drag its round handle.', target: 'mirror', done: () => tourEls('mirror').some(tourRetro) },
    { text: 'Add a second <b>Mirror</b> in the beam the splitter turned (up the screen, as the splitter is added), and turn it to face the splitter too (Angle 90 or −90, whichever points back at it).', target: 'mirror', ahead: 40, 
      // (each in light straight from the splitter: at the output port the second would send back only the first one's)
      done: () => tourEls('mirror').filter(m => tourRetro(m) && tourMirrors(m).direct).length >= 2 },
    { text: 'Light from both arms now meets again at the splitter. Add a <b>Screen</b> on the splitter’s fourth side, the output port, and turn it to face the splitter (its Angle is the way it faces).', target: 'screen', ahead: -40,
      // (both arms' light, and none that has not been to a mirror: not a screen standing in one arm, or before the splitter)
      done: () => tourEls('screen').some(e => { const L = tourMirrors(e); return L.from.size >= 2 && !L.direct; }) },
    { text: 'The light from the two mirrors interferes on the screen. Click the mirror in the straight-through beam and press the <b>\u223f</b> beside its <b>X</b> in the panel, to sweep it.', done: () => tourSwept().length > 0 },
    { text: 'Press <b>\u25b6</b> at its row in the Sweeps panel, then click the screen and watch <b>Interference</b> in its Readout. The mirror moves by one wavelength, and the screen goes bright and dark twice. Pause it when you have seen enough.',
      done: () => { const on = tourSwept().some(([e, p]) => isPlaying(e, p)); if (on) tour.played = true; return !on && !!tour.played; } },
    { text: 'That\u2019s a Michelson interferometer. Try it with another wavelength (click the source), or sweep the other mirror along its own beam.', final: true }] },
  periscope: { title: 'Build a periscope in 3D', tab: 'Tour: periscope', steps: [
    { text: 'Add a light source: click the highlighted button in the parts bar, at the top of the bench, then <b>Laser source</b>. It sends its beam to the right, 75 mm above the breadboard.', target: 'source', done: () => tourEls('source').length, after: () => tourPlace('source', -90, 0) },
    { text: 'Click <b>3D</b> at the bench\u2019s bottom right to see the bench in three dimensions (a bench opens in 2D, the view from above; 3D, beside it, stays for the visit once chosen). Right-drag to turn the view, scroll to zoom.', bare: true, done: () => V3D.active() },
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
/* put the newest element of a type where the tour wants it, relative to the middle of the view the source went into, 90 mm
   on from it (y up the bench); done once per step */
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
  // (the others from the source: the view may have moved since)
  const s0 = type !== 'source' && tourEls('source')[0];
  el.x = snapVal((s0 ? s0.x + 90 : V().cx) + dx); el.y = snapVal(s0 ? s0.y + dy : V().cy + dy - (tour && tour.low || 0));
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
  if (panelsAsked()) renderPanel();                      // (a step may ask for a setting in one)
  let c = document.getElementById('coach');
  if (!c) { c = h('div', { class: 'rt-welcome rt-coach', id: 'coach', role: 'status', 'aria-live': 'polite' }); document.getElementById('stage').append(c); }
  // bare: what it asks for is at the bench's foot, under a phone's sheet: the sheet put away (and at the end, to show the bench made)
  if ((st.bare || st.final) && phoneSheet() && selected()) { selectOne(null); changed(true); }
  // already done as it appears (the screen just dropped is selected; Back to a step done): it waits to be read, for Next
  try { tour.ready = !st.final && !!st.done(); } catch (err) { tour.ready = false; }
  tour.placed = tour.ready;
  const p = h('p'); p.innerHTML = tour.ready && st.ready || st.text;
  const out = st.final && accountsOn() && account === null;      // signed out: the end counted as a prompt to keep the bench
  const acts = st.final
    ? [tour.name === 'focus' ? h('button', { class: 'rt-btn', type: 'button', onclick: () => startTour('michelson') }, 'Michelson tour')
        : tour.name === 'michelson' ? h('button', { class: 'rt-btn', type: 'button', onclick: () => startTour('periscope') }, 'Periscope tour, in 3D') : null,
       h('button', { class: 'rt-btn', type: 'button', onclick: () => { endTour(); openGallery(); } }, 'Examples'),
       // the bench made, kept (in the cloud with JEKrayPro, else as a file); signed out, the save note may follow (once a week at most)
       h('button', { class: 'rt-btn', type: 'button', onclick: () => { if (out) track('prompt', 'tour.file'); endTour(); saveBench(); } }, 'Save this bench'),
       h('button', { class: 'rt-btn primary', type: 'button', onclick: endTour }, 'Done')]
    : [h('button', { class: 'rt-btn', type: 'button', onclick: endTour }, 'End tour'),
       i > 0 ? h('button', { class: 'rt-btn', type: 'button', onclick: () => { tour.i--; tourShow(); } }, 'Back') : null,
       h('button', { class: tour.ready ? 'rt-btn primary' : 'rt-btn', type: 'button', onclick: () => { tour.i++; tourShow(); } }, tour.ready ? 'Next' : 'Skip step')];
  if (out) track('prompt', 'tour.shown');
  // signed out, the end of a tour offers a free account too, one click each way (counted as 'prompt' tour.<way>)
  const join = out ? h('div', { class: 'rt-landacct' }, h('p', null, h('b', null, 'Keep going with a free account:'), ' save files, export images, part packs and the experimental features. One click.'),
    h('div', { class: 'rt-actions' }, ...signInRow('tour', endTour))) : null;
  c.replaceChildren(h('button', { class: 'rt-wx', type: 'button', title: 'End the tour', 'aria-label': 'End the tour', onclick: endTour }, '\u00d7'),
    h('div', { class: 'rt-coachhead' }, h('h3', null, T.title), h('span', null, st.final ? 'Done' : 'Step ' + (i + 1) + ' of ' + (T.steps.length - 1))),
    ...[p, join].filter(Boolean), h('div', { class: 'rt-actions' }, ...acts.filter(Boolean)));
  for (const e of document.querySelectorAll('.rt-pulse')) e.classList.remove('rt-pulse');
  const tg = st.target && tourTarget(st.target);
  if (tg && !tour.ready) tg.classList.add('rt-pulse');
  tourCardPlace(c);
}
/* The card in the bench's top left corner, or, where it would lie over a part of the tour's bench or leave one out of
   sight, in the first corner where it does neither (the one it is in, while that will do). None will do on a small window,
   with a tall card or with the Sweeps panel under the bench: the place that leaves the bench most room, the corners, across
   the foot of the bench or over the foot of the Bench panel, and the view moved so that the parts are in that room. On a
   phone the card stays under the parts bar and the view keeps the parts between it and the sheet */
const COACH_AT = ['', 'rt-coach-tr', 'rt-coach-bl', 'rt-coach-br', 'rt-coach-wide', 'rt-coach-side'];
const tourSheetTop = () => phoneSheet() && mainPanel.style.display !== 'none' ? mainPanel.getBoundingClientRect().top : Infinity;
const tourKey = () => [W, H, Math.round(tourSheetTop()), benchBox.style.display, project.elements.filter(onTab).length, V3D.active()].join();
function tourCardPlace(c) {
  if (!c) return;
  tour.key = tourKey();
  const was = COACH_AT.find(k => k && c.classList.contains(k)) || '', put = k => { c.classList.remove(...COACH_AT.slice(1)); if (k) c.classList.add(k); };
  const parts = project.elements.filter(onTab).map(e => [e.x, e.y, zOf(e)]), s0 = tourEls('source')[0], in3d = V3D.active();
  if (!parts.length) { put(''); return; }
  // (and the beam as far as the parts still to come go; ahead: mm above or below the splitter for the next)
  const st = tour.T.steps[tour.i], bs = tourEls('cube')[0];
  if (s0 && !st.final) parts.push([s0.x + 120, s0.y, zOf(s0)]);
  if (bs && st.ahead) parts.push([bs.x, bs.y + st.ahead, zOf(bs)]);
  // where they are on the stage, px, and how far a part reaches about its middle
  const at = () => parts.map(p => { const q = in3d ? V3D.api.pointOnScreen(p) : { x: sx(p[0]), y: sy(p[1]) }; return [q.x, q.y]; });
  const EDGE = 14, reach = () => EDGE * (in3d ? V3D.pxPerMm() : V().scale), PAD = phoneSheet() || in3d ? reach() : 20;
  const S = stage.getBoundingClientRect(), top = parseFloat(getComputedStyle(stage).getPropertyValue('--rt-top')) || 0, foot = Math.min(H - 36, tourSheetTop() - S.top);      // (above the bench's tabs)
  let P = at();
  const box = () => { const r = c.getBoundingClientRect(); return { l: r.left - S.left, r: r.right - S.left, t: r.top - S.top, b: r.bottom - S.top }; };
  const over = r => P.some(([x, y]) => x > r.l - PAD && x < r.r + PAD && y > r.t - PAD && y < r.b + PAD);
  const places = COACH_AT.filter(k => phoneSheet() ? !k : k !== 'rt-coach-side' || benchBox.style.display !== 'none');
  if (P.every(([x, y]) => x > 0 && x < W && y > top && y < foot - PAD))
    for (const k of new Set([was, ...places.slice(0, 4)])) { put(k); if (places.includes(k) && !over(box())) return; }
  if (in3d) { V3D.fit(null, false); P = at(); }
  const e = reach(), xs = P.map(p => p[0]), ys = P.map(p => p[1]), x0 = Math.min(...xs) - e, x1 = Math.max(...xs) + e, y0 = Math.min(...ys) - e, y1 = Math.max(...ys) + e;
  let best = null;                                                       // k: the view's scale times this
  for (const p of places) {
    put(p);
    const { l, r, t, b } = box();
    for (const [a0, a1, b0, b1] of p === 'rt-coach-side' ? [[0, W, top, foot]] : [[0, W, b + 8, foot], [0, W, top, t - 8], [0, l - 8, top, foot], [r + 8, W, top, foot]]) {
      const k = Math.min(in3d ? 1 : tour.scale / V().scale, (a1 - a0) / (x1 - x0), (b1 - b0) / (y1 - y0));
      if (!best || k > best.k * 1.001) best = { k, p, x: (a0 + a1) / 2, y: (b0 + b1) / 2 };
    }
  }
  put(best.p);
  const k = best.k;
  if (k < 0.1) return;                                                   // (no room to speak of: the view left alone)
  // the view scaled about its middle, then slid so that the middle of the parts is in the middle of the room
  const dx = best.x - W / 2 - k * ((x0 + x1) / 2 - W / 2), dy = best.y - H / 2 - k * ((y0 + y1) / 2 - H / 2);
  if (in3d) {
    const { p, t, up } = V3D.api.camera(), mm = V3D.pxPerMm() * k, d = p.map((v, i) => (v - t[i]) / k), L = Math.hypot(...d);
    const right = [0, 1, 2].map(i => (up[(i + 1) % 3] * d[(i + 2) % 3] - up[(i + 2) % 3] * d[(i + 1) % 3]) / L), T = t.map((v, i) => v + (up[i] * dy - right[i] * dx) / mm);
    V3D.api.look(T.map((v, i) => v + d[i]), T);
  } else { const v = V(); v.scale *= k; v.cx -= dx / v.scale; v.cy += dy / v.scale; }
  requestRender();
}
export function tourTick() {
  if (!tour) return;
  // the tour's tab gone (closed, or a file opened over it): the tour ends with it
  if (!project.benches.some(b => b.id === tour.bench)) { endTour(); return; }
  if (project.tab !== tour.bench) return;
  const st = tour.T.steps[tour.i];
  if (tour.key !== tourKey() && !drag) tourCardPlace(document.getElementById('coach'));       // (a panel opened beside the bench or under it, or a part added)
  if (st.final || tour.ready) { for (const e of document.querySelectorAll('.rt-pulse')) e.classList.remove('rt-pulse'); return; }
  const tg = st.target && tourTarget(st.target);           // the palette may have moved it into More
  if (tg && !tg.classList.contains('rt-pulse')) { for (const e of document.querySelectorAll('.rt-pulse')) e.classList.remove('rt-pulse'); tg.classList.add('rt-pulse'); }
  // a part the step asks for, just added: put where the step can use it
  // (nth: the second of its kind the tour asks for; the first stays where it is)
  if (st.before && !tour.placed && tourEls(st.target).length >= (st.nth || 1)) { tour.placed = true; st.before(); traceScene(); }
  let ok = false;
  try { ok = !!st.done(); } catch (err) { ok = false; }
  // (not while a part is being dragged past the place: where it is let go)
  if (ok && drag) ok = false;
  if (ok && st.after) { st.after(); traceScene(); }              // (the next step asks at once whether it is done already)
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
export async function openDemo(name) {
  try {
    if (!/^[a-z0-9-]+$/.test(name)) throw new Error('there is no example by that name');
    const built = window.JEK_DEMOS && window.JEK_DEMOS[name];
    let data = built ? JSON.parse(JSON.stringify(built)) : null;
    if (!data) {
      const res = await fetch('demos/' + name + '.jekray');
      if (!res.ok) throw new Error('that example could not be fetched');
      data = await res.json();
    }
    await new Promise(r => opening(data.name || name, r));
    openProjectData(data, data.name || name); track('example', name);
    noteRecent({ kind: 'example', id: name, label: data.name || name });
    // (an example set up on a detail opens on it; the bench measured first, as one that opens on a part has its panel beside it now)
    if (!data.keepView) { resize(); openedFit(); }
  } catch (err) {
    toast('Could not open that example (' + err.message + ').', true);
  }
}

/* Fill a "measured on" list (what was picked kept, if it is still there) and keep its metric and goal lists in step. With
   nothing picked yet, the first that reads light which has met a swept part (or is one), where there is one: each beam that
   ends on it is followed back. (A mirror is not one: it stands on the way to what reads, dark as that may be now.) In Scan,
   the part of the setting to be scanned */
function fillTargets(sel) {
  const was = sel.value, of = sel.id === 'scanTarget' && document.getElementById('scanVar').value.split('|')[0], swept = new Set(of ? [of] : allSweeps().map(([el]) => el.id));
  const beams = (lastTrace && lastTrace.beams) || [], met = b => { for (let p = b; p; p = beams[p.parent]) if (swept.has(p.endEl) || swept.has(p.src)) return true; return false; };
  sel.replaceChildren();
  for (const el of measurable()) sel.append(h('option', { value: el.id }, el.name + (el.name.toLowerCase().includes(typeLabel(el).toLowerCase()) ? '' : ' (' + typeLabel(el).toLowerCase() + ')')));      // (its kind, where its name does not say it)
  // (an empty list says why)
  if (!sel.options.length) sel.append(h('option', { value: '', disabled: '', selected: '' }, 'none: no screen or detector'));
  sel.title = sel.options[0].value ? '' : NOTHING_READS;
  if ([...sel.options].some(o => o.value === was)) { sel.value = was; return; }
  const lit = swept.size && measurable().find(e => e.type !== 'lens' && e.type !== 'mirror' && beams.some(b => b.endEl === e.id && met(b)));
  if (lit) sel.value = lit.id;
}
/* lists whose choice is too long for their box, on two lines (a closed box cuts what does not fit) */
let fitPen = null;
function fitSelects(lists) {
  fitPen = fitPen || document.createElement('canvas').getContext('2d');
  for (const s of lists) {
    const o = s.selectedOptions[0]; if (!s.clientWidth || !o) continue;
    const cs = getComputedStyle(s); fitPen.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    s.classList.toggle('rt-two', fitPen.measureText(o.textContent).width > s.clientWidth - 30);      // (30: its arrow and padding)
  }
}
const NOTHING_READS = 'Nothing on the bench can be measured: add a screen, a detector, a camera or a fibre photodetector.';
/* "Measured with": a choice of each kind of measurement the chosen element offers; the metric list shows that kind
   only, the metric picked kept where the kind still offers it. The kind is remembered across openings and other parts
   measured on. Picking another kind fills the metric list again and tells it (its change event). What the bench's light
   model does not give is greyed in both lists, with the model to choose. */
function fillMetrics(targetSel, metricSel, famSel) {
  const el = getEl(targetSel.value), had = metricSel.value, mode = lightMode();
  metricSel.replaceChildren();
  famSel.replaceChildren();
  famSel.onchange = () => { famSel.dataset.fam = famSel.value; fillMetrics(targetSel, metricSel, famSel); metricSel.dispatchEvent(new Event('change')); };
  // the light model changed while this is shown: the lists again, and what follows the metric with them if it had to change
  famSel._again = () => {
    if (lightMode() === mode) return;
    const k = metricSel.value, was = famSel.dataset.picked; fillMetrics(targetSel, metricSel, famSel);
    if (metricSel.value !== k) { metricSel.dispatchEvent(new Event('change')); if (was) famSel.dataset.picked = was; else delete famSel.dataset.picked; }
  };
  metricSel.onchange = () => { famSel.dataset.picked = '1'; };
  if (!el) { for (const s of [famSel, metricSel]) s.append(h('option', { value: '', disabled: '', selected: '' }, 'none')); return; }
  const all = metricsOf(el);
  // (opened on another light model than it was last filled in, with nothing picked by hand: that model's own)
  if (famSel.dataset.light && famSel.dataset.light !== mode && !famSel.dataset.picked) famSel.dataset.fam = '';
  famSel.dataset.light = mode;
  const fams = metricFams(el).filter(([f]) => all.some(m => m.fam === f));
  const option = (value, label, no) => h('option', { value, disabled: no ? '' : undefined, title: no || undefined }, label + (no ? ' (' + no.replace(/^.*: choose /, 'choose ') + ')' : ''));
  const why = new Map(fams.map(([f]) => { const w = all.filter(m => m.fam === f).map(m => metricWhy(el, m)); return [f, w.every(x => x) ? w[0] : '']; }));
  if (!fams.some(([f]) => f === famSel.dataset.fam && !why.get(f))) famSel.dataset.fam = (fams.find(([f]) => !why.get(f)) || fams[0] || [''])[0];
  for (const [f, label] of fams) famSel.append(option(f, label, why.get(f)));
  famSel.value = famSel.dataset.fam;
  for (const m of all) if (m.fam === famSel.dataset.fam) metricSel.append(option(m.key, metricName(m.key, el), metricWhy(el, m)));
  const left = [...metricSel.options].filter(o => !o.disabled);
  metricSel.value = left.some(o => o.value === had) ? had : left.length ? left[0].value : '';
}

/* a new bench, from JEKsuite's New (#new): what was on the bench kept in Earlier versions, unlinked from the cloud */
export function startNewBench() { if (project.elements.length) keepSnapshot('Before New'); newProject(); if (DESIGNER) { opticShow(); toast('A new design, started from the ready-made one: type your own values over it.'); } }
/* which light a study's figures were read from, said after them (metricRead, kept with the study) */
const readSaid = S => S.read ? ' R' + S.read.slice(1) : '';
export function newProject() {
  welcomeGone();
  const text = cloud ? JSON.stringify(benchToSave()) : '', name = project.name;     // (the bench that leaves, for its own cloud copy)
  // (the step kept before the sweeps stop: a setting a sweep is moving is kept as it was before it, as opening a bench has it)
  checkpoint(true);
  panelsAsked();
  stopAll(); drivesRest();
  studiesNew();
  project.elements = []; project.fibres = []; project.suppressed = []; project.parked = []; project.boxes = [];
  newBenchSettings(project);
  project.benches = [{ id: 'b1', name: 'Bench 1', view: project.view }]; project.tab = 'b1';
  ensureBenches(project); renderBenchTabs();
  project.name = 'Untitled bench';
  document.getElementById('projName').value = project.name;
  selectOne(null);
  saver.leave(text, name);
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
  // Ctrl+O is the menu's Open, wherever the focus is: left to the browser, the file chosen takes the page's place as raw text
  window.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || String(e.key).toLowerCase() !== 'o') return;
    e.preventDefault(); e.stopPropagation();
    if (!EMBED && !e.repeat && !document.querySelector('dialog[open]')) document.getElementById('btnOpen').click();
  }, { capture: true });

  document.getElementById('fileJekray').addEventListener('change', e => { const f = e.target.files[0]; if (f) openJekray(f); e.target.value = ''; });

  document.getElementById('btnImport').addEventListener('click', () => (OPTIC ? document.getElementById('fileZmx').click() : openZmx()));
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

  document.getElementById('btnShowPanel').addEventListener('click', panelsToggle);
  // (gone once pressed: the keyboard goes on from the bench)
  document.getElementById('btnPanelsBack').addEventListener('click', () => { panelsToggle(); (V3D.active() ? document.querySelector('.rt-v3d') : document.getElementById('bench')).focus({ preventScroll: true }); });
  document.getElementById('btnRayLook').addEventListener('click', showRayLook);
  wireBenchSettings();
  expMenuShown();
  document.getElementById('btnUsing').addEventListener('click', showUsingBench);
  document.getElementById('btnNotes').addEventListener('click', showNotes);
  document.getElementById('btnAboutPart').addEventListener('click', showAboutPart);
  for (const id of ['infoClose', 'rayClose']) document.getElementById(id).addEventListener('click', e => e.target.closest('dialog').close());

  document.getElementById('btnSideTab').addEventListener('click', () => { sideTab(); requestRender(); });

  document.getElementById('btnImportStl').addEventListener('click', () => document.getElementById('fileStl').click());
  document.getElementById('btnImportCloud').addEventListener('click', () => (OPTIC ? zmxFromCloud(fs => importZmx(fs)) : importObjectFromCloud()));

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
        if (materialWanted) naming(() => materialWanted(normMat(mat)));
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

  document.querySelectorAll('[data-demo]:not([role=menuitem])').forEach(btn => btn.addEventListener('click', () => openDemo(btn.dataset.demo)));

  document.getElementById('btnUndo').addEventListener('click', undo);

  document.getElementById('btnRedo').addEventListener('click', redo);

  document.getElementById('btnFit').addEventListener('click', () => { if (!V3D.active()) fitView(); });      // (in 3D it is the camera's: ui/view3d.js)

  document.getElementById('fileMenu').addEventListener('click', e => { const b = e.target.closest('[data-export]'); if (b) exportLayout(b.dataset.export, !!b.dataset.view); });

  document.getElementById('btnPlayAll').addEventListener('click', playBench);

  document.getElementById('btnPauseAll').addEventListener('click', pauseBench);

  document.getElementById('btnSync').addEventListener('click', syncPhases);

  {
    const dlg = document.getElementById('sweepsDock');
    const varsBox = document.getElementById('tolVars');
    const targetSel = document.getElementById('tolTarget'), metricSel = document.getElementById('tolMetric');
    const result = document.getElementById('tolResult'), hist = document.getElementById('tolHist');
    hist.after(plotSaveRow(hist, true));
    const sens = document.getElementById('tolSens');
    // what is on show: the last sensitivities or trials found with the settings swept now (kept by keepStudy)
    let shown = null;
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
    SW_SYNC.tol = () => {
      if (famBox._again) famBox._again();
      for (const pm of varsBox.querySelectorAll('.rt-tolpm')) pm._show();
      if (studyJob || !shown || playing.size) return;
      const old = oldSays(shown);
      if (old !== shownOld) showTol(true);
    };
    // what a study is made with, to tell a result of anything else by: the bench and each setting's spread, and what is chosen here
    const distSel = document.getElementById('tolDist'), trialsIn = document.getElementById('tolN');
    const trialsNow = () => Math.round(clamp(Number(trialsIn.value) || 200, 10, 5000));
    const madeWith = vars => {
      const [el, path] = vars[0] || [];
      return { of: JSON.stringify([el ? scanBench(el, path, getPath(el, path)) : '', vars.map(([e, p]) => [e.id, p, spreadSaid(e, p)])]), chosen: [targetSel.value, metricSel.value].join('|') };
    };
    let shownOld = '';
    const oldSays = S => {
      const m = madeWith(pickedVars());
      return m.of !== S.of ? 'Out of date: the bench, the settings ticked or their spreads have changed since. Run it again. '
        : m.chosen !== S.chosen || S === STUDIES.tolerance && (S.shape !== distSel.value || S.asked !== trialsNow()) ? 'Out of date: made with what was chosen before. Run it again for what is chosen now. ' : '';
    };
    const spreadSaid = (el, path) => {
      const sw = el.sweeps[path], u = swUnit(el, path), unit = u === '\u00b0' ? u : u ? ' ' + u : '';
      return settingName(el, path) + (sw.tol > 0 ? ' \u00b1' + fmtNum(sw.tol) : ' ' + fmtNum(sw.min) + ' to ' + fmtNum(sw.max)) + unit;
    };
    const overSaid = vars => vars.slice(0, 6).map(([el, path]) => sweptPart(el) + ': ' + spreadSaid(el, path)).join('; ') + (vars.length > 6 ? '; and ' + (vars.length - 6) + ' more' : '');
    for (const s of [targetSel, famBox, metricSel, distSel, trialsIn, varsBox]) s.addEventListener('change', () => SW_SYNC.tol());      // (after their own)
    SW_GATE.tol = () => designPro('tolerance the bench');
    SW_FILL.tol = keep => {
      // (the ticks kept as they were for the settings still swept; a new one ticked)
      const off = new Set([...varsBox.querySelectorAll('input[type=checkbox]:not(:checked)')].map(cb => cb.dataset.k));
      varsBox.replaceChildren();
      for (const [el, path] of allSweeps()) {
        const cb = h('input', { type: 'checkbox', checked: !off.has(el.id + '|' + path), 'data-k': el.id + '|' + path });
        const sw = el.sweeps[path], name = sweptPart(el) + ': ' + settingName(el, path);
        const pm = h('input', { type: 'text', inputmode: 'decimal', class: 'rt-tolpm', 'aria-label': name + ': spread, ±', title: 'The spread: ± about the setting\u2019s value. Blank: its From\u2013To range' });
        pm.addEventListener('change', () => {
          const v = Number(pm.value.trim());
          if (pm.value.trim() && !(v > 0 && isFinite(v))) { pm.value = sw.tol > 0 ? String(sw.tol) : ''; boxNote(pm, 'Must be over 0'); return; }
          checkpoint();
          if (pm.value.trim()) sw.tol = v; else delete sw.tol;
          changed(false);
        });
        // (its range changed on Play, or put back by Undo: the same here; ± only before a spread that is about the value)
        const word = h('span');
        pm._show = () => { word.textContent = sw.tol > 0 ? 'spread \u00b1' : 'spread'; if (document.activeElement === pm) return; pm.value = sw.tol > 0 ? String(sw.tol) : ''; pm.placeholder = (+sw.min.toPrecision(5)) + ' to ' + (+sw.max.toPrecision(5)); };
        pm._show();
        varsBox.append(h('label', null, cb, name, h('span', { class: 'r' }, word, ' ', pm, h('span', { class: 'u' }, swUnit(el, path)))));
      }
      fillTargets(targetSel);
      fillMetrics(targetSel, metricSel, famBox);
      showTol(keep);
    };
    // what was last found with these settings, the sensitivities or the trials: as it ends, and again when the tab is filled
    const showTol = keep => {
      if (!keep || ![STUDIES.sensitivity, STUDIES.tolerance, STUDIES.worst].includes(shown)) shown = null;
      shownOld = shown ? oldSays(shown) : '';
      hist.style.opacity = sens.style.opacity = shownOld ? '0.55' : '';
      if (!shown) { result.textContent = ''; plotGone(hist); sens.replaceChildren(); return; }
      if (shown === STUDIES.sensitivity) showSens(); else if (shown === STUDIES.worst) showWorst(); else showTrials();
      result.textContent = shownOld + result.textContent;
    };
    const showSens = () => {
      const S = STUDIES.sensitivity, key = S.key;
      plotGone(hist);
      const head = h('tr', null, h('th', null, 'Parameter'), h('th', null, 'At the low end'),
        h('th', null, 'At the high end'), h('th', null, 'Worst swing'), h('th', null, ''));
      const table = h('table', { class: 'rt-sens' }, head);
      const top = S.rows.length ? S.rows[0].worst : 0;
      for (const r of S.rows) {
        const none = 1e-9 * Math.max(Math.abs(S.base) || 0, top), zero = v => (Math.abs(v) <= none ? 0 : v);
        const d = (v, meet) => meet ? 'the parts meet' : v === null ? 'no reading' : (zero(v) > 0 ? '+' : '') + metricText(key, zero(v)), end = (v, meet) => h('td', Object.assign({ class: 'n' }, meet ? { title: meet } : null), d(v, meet));
        table.append(h('tr', null,
          h('td', null, r.part + ': ' + r.name),
          end(r.dLo, r.meetLo),
          end(r.dHi, r.meetHi),
          h('td', { class: 'n' }, r.meetLo && r.meetHi ? '' : metricText(key, zero(r.worst))),
          h('td', { style: 'width:28%' }, r.meetLo && r.meetHi || !zero(r.worst) ? '' : h('span', { class: 'bar', style: 'width:' + (top ? Math.max(2, 100 * r.worst / top) : 2) + '%' }))));
      }
      sens.replaceChildren(table);
      const [base, all, rss] = metricTexts(key, [S.base, S.rows.reduce((a, r) => a + r.worst, 0), S.rss]);
      result.textContent = 'Nominal ' + base + '. The worst swings added up: ' + all + '; in quadrature, which is the realistic figure: ' + rss +
        '.' + (S.rows.length > 1 ? ' Each was changed alone: two settings that act on the same thing can do more together, which Worst case traces.' : '') + (S.rows.some(r => r.meetLo || r.meetHi) ? ' An end where the parts meet cannot be built, and is left out.' : '') + ' Moved: ' + S.over + '.' + readSaid(S);
    };
    const showWorst = () => {
      const S = STUDIES.worst, key = S.key, all = S.tried === S.combinations;
      plotGone(hist);
      sens.replaceChildren(h('table', { class: 'rt-sens' }, h('tr', null, h('th', null, 'Parameter'), h('th', null, 'At the worst'), h('th', null, '')),
        ...S.rows.map(r => h('tr', null, h('td', null, r.part + ': ' + r.name), h('td', { class: 'n' }, fmtNum(r.at) + (r.unit === '\u00b0' ? '' : ' ') + r.unit), h('td', null, r.hi ? 'high end' : 'low end')))));
      const [base, worst, off, lo, hi] = metricTexts(key, [S.base, S.worst, S.base === null ? null : S.worst - S.base, S.samples[0], S.samples[S.samples.length - 1]]);
      result.textContent = 'Worst case ' + worst + (S.base === null ? '' : ', ' + (S.worst > S.base ? '+' : '') + off + ' from the nominal ' + base) + ', with every setting at an end of its spread at once. ' +
        (all ? (S.combinations > 2 ? 'All ' + S.combinations + ' combinations of ends' : 'Both ends') + ' were traced' : 'There are ' + S.combinations.toLocaleString('en-GB') + ' combinations of ends; ' + S.tried + ' were traced, from the ends worst alone and from their opposites, turning one setting at a time while the reading got worse. Another could be worse still') +
        '. They read from ' + lo + ' to ' + hi + '.' + (S.none ? ' At ' + S.none + ' of them nothing read.' : '') + (S.met ? ' At ' + S.met + ' of them the parts meet, which cannot be built.' : '') +
        ' Places between the ends are not tried: Monte Carlo tries those. Moved: ' + S.over + '.' + readSaid(S);
    };
    const showTrials = () => {
      const { samples, nominal, key } = STUDIES.tolerance, S = STUDIES.tolerance;
      const n = samples.length;
      const mean = samples.reduce((a, b) => a + b, 0) / n;
      const sd = Math.sqrt(samples.reduce((a, b) => a + (b - mean) * (b - mean), 0) / n);
      const bad = trialsWorst(samples, nominal, metricByKey(key));
      const pick = q => samples[Math.min(n - 1, Math.floor(q * n))];
      sens.replaceChildren();
      hist.style.display = 'block';
      drawHistogram(hist, samples, key);
      const t = metricTexts(key, [nominal, mean, sd, pick(0.5), bad.most, bad.worst]);
      result.textContent = (S.asked > S.done ? 'Stopped after ' + S.done + ' of ' + S.asked + '. ' : '') + n + ' trials of ' + metricBare(key, S.metric || metricName(key)).toLowerCase() + ', ' + S.dist + '. Nominal ' + t[0] + '; mean ' + t[1] + ', sigma ' + t[2] + '; median ' + t[3] + bad.says + t[4] + ', worst ' + t[5] + '.' + (S.met ? ' The parts met in ' + S.met + ' more trial' + (S.met > 1 ? 's' : '') + ', which cannot be built and ' + (S.met > 1 ? 'are' : 'is') + ' left out.' : '') + ' Moved: ' + S.over + '.' + readSaid(S);
    };
    document.getElementById('btnTol').addEventListener('click', () => openSweeps('tol'));
    const senBtn = document.getElementById('tolSensRun'), mcBtn = document.getElementById('tolRun'), worstBtn = document.getElementById('tolWorstRun');
    // either study run on the page (runStudy), and its answer kept and shown; what was found before stays until then.
    // part: what a study stopped has to show for itself, of its last slice (Monte Carlo's trials so far), if anything
    const run = (gen, what, n, unit, keep, part = () => null) => {
      const of = studiesOf();
      let had = null;
      senBtn.disabled = mcBtn.disabled = worstBtn.disabled = true;
      runStudy(gen, what, n, (r, stopped) => {
        senBtn.disabled = mcBtn.disabled = worstBtn.disabled = false;
        changed(false);
        const got = r || stopped && had && part(had), other = studiesOf() !== of;
        if (got && !other) { keep(got); return; }
        if (other) shown = null;
        showTol(true);
        result.textContent = other ? 'Stopped, as another bench was opened.'
          : (stopped ? 'Stopped: the bench is as it was.' : 'Stopped, as the bench was changed: run it again.') + (shown ? ' The study before it: ' + result.textContent : '');
      }, { tab: 'tol', unit, slice: q => { had = q; } });
    };
    senBtn.addEventListener('click', () => {
      if (!designPro('tolerance the bench')) return;
      if (studyJob) return;
      const vars = pickedVars();
      const target = getEl(targetSel.value), key = metricSel.value;
      if (!vars.length || !target || !key) { result.textContent = 'Pick at least one parameter and something to measure.'; return; }
      const read = metricRead([[target, key]]), made = { ...madeWith(vars), over: overSaid(vars) };
      run(sensitivityGen(vars, target, key, true), 'Sensitivity', vars.length, '', S => {
        keepStudy('sensitivity', { target: target.name, metric: metricName(key, target) || key, base: S.base, rss: S.rss, key, read, ...made,
          rows: S.rows.map(r => ({ part: r.el.name, path: r.path, name: settingName(r.el, r.path), lo: r.lo, hi: r.hi, dLo: r.dLo, dHi: r.dHi, worst: r.worst, meetLo: r.meetLo, meetHi: r.meetHi })) });
        shown = STUDIES.sensitivity; showTol(true);
      });
    });
    worstBtn.addEventListener('click', () => {
      if (!designPro('tolerance the bench')) return;
      if (studyJob) return;
      const vars = pickedVars(), target = getEl(targetSel.value), key = metricSel.value;
      if (!vars.length || !target || !key) { result.textContent = 'Pick at least one parameter and something to measure.'; return; }
      const read = metricRead([[target, key]]), made = { ...madeWith(vars), over: overSaid(vars) };
      run(worstCaseGen(vars, target, key), 'Worst case', 0, 'traces', W => {
        if (!W.samples.length) { shown = null; showTol(); result.textContent = 'No combination of the settings\u2019 ends gave a reading' + (W.met ? ': the parts met in ' + (W.met === W.tried ? 'every one' : W.met + ' of ' + W.tried) : '') + '.'; return; }
        keepStudy('worst', { target: target.name, metric: metricName(key, target) || key, base: W.nominal, worst: W.worst, samples: W.samples, tried: W.tried, combinations: W.of, met: W.met, none: W.none, key, read, ...made,
          rows: vars.map(([el, path], i) => ({ part: el.name, path, name: settingName(el, path), unit: swUnit(el, path), at: W.at[i].v, hi: W.at[i].hi })) });
        shown = STUDIES.worst; showTol(true);
      });
    });
    mcBtn.addEventListener('click', () => {
      if (!designPro('tolerance the bench')) return;
      if (studyJob) return;
      const vars = pickedVars();
      const target = getEl(targetSel.value);
      const key = metricSel.value;
      const trials = trialsNow(), dist = distSel.value;
      if (!vars.length || !target || !key) { result.textContent = 'Pick at least one parameter and something to measure.'; return; }
      const read = metricRead([[target, key]]), made = { ...madeWith(vars), over: overSaid(vars), shape: dist };
      run(monteCarloGen(vars, target, key, trials, dist), 'Tolerance study', trials, 'trials', ({ samples, nominal, met, done }) => {
        if (!samples.length) { shown = null; showTol(); result.textContent = met ? 'No trial could be built: the parts met in ' + (met === trials ? 'every one.' : met + ' of ' + trials + ', and the rest gave no reading.') : 'No trial produced a reading there.'; return; }
        keepStudy('tolerance', { target: target.name, metric: metricName(key, target) || key, nominal, dist: dist === 'uniform' ? 'uniform across each spread' : 'Gaussian, each spread 3 sigma and a draw past it held at its edge', key, read, ...made, samples: samples.slice(), met, done, asked: trials });
        shown = STUDIES.tolerance; showTol(true);
      }, q => (q.samples && q.samples.length > 1 ? { samples: q.samples.slice().sort((a, b) => a - b), nominal: q.nominal, met: q.met, done: q.i } : null));
    });
  }

  {
    const varsBox = document.getElementById('optVars'), termsBox = document.getElementById('optTerms');
    const result = document.getElementById('optResult'), scanCv = document.getElementById('optScan'), table = document.getElementById('optTable');
    const runBtn = document.getElementById('optRun');
    scanCv.after(plotSaveRow(scanCv, true));
    // one goal: what it is measured on, with what, which way, and its weight among several
    const termRow = was => {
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
        if (opts(targetSel).includes(was.target)) { targetSel.value = was.target; famBox.dataset.fam = was.fam; famBox.dataset.light = was.light; if (was.picked) famBox.dataset.picked = was.picked; }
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
      row._keep = () => ({ target: targetSel.value, fam: famBox.dataset.fam, light: famBox.dataset.light, picked: famBox.dataset.picked, key: metricSel.value, goal: goalSel.value, tVal: tVal.value, wVal: wVal.value });
      row._read = () => ({ target: getEl(targetSel.value), key: metricSel.value, goal: goalSel.value, targetVal: Number(tVal.value), weight: Number(wVal.value) });
      return row;
    };
    // weights and Remove only mean something with more than one goal
    const relabel = () => { const rows = [...termsBox.children]; rows.forEach(r => { r.querySelector('.rt-opt-del').hidden = rows.length < 2; r.querySelectorAll('.rt-f')[5].hidden = rows.length < 2; }); };
    const fitGoals = () => fitSelects(termsBox.querySelectorAll('select'));
    termsBox.addEventListener('change', fitGoals);
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => requestAnimationFrame(fitGoals)).observe(termsBox);
    document.getElementById('optAddTerm').addEventListener('click', () => { termsBox.append(termRow()); relabel(); });
    SW_GATE.opt = () => designPro('optimise the bench');
    document.getElementById('btnOptimise').addEventListener('click', () => openSweeps('opt'));
    SW_SYNC.opt = () => { for (const b of termsBox.querySelectorAll('select')) if (b._again) b._again(); for (const r of varsBox.querySelectorAll('.r')) r._show(); };
    // (filled again for a list changed, by Undo say, or the dock opened again: what was set up on this bench stays, and what
    // the last search found with it while the same settings are swept)
    let filledFor = null, ticks = new Map();
    SW_FILL.opt = keep => {
      const same = filledFor === studiesOf(), was = same ? [...termsBox.children].map(r => r._keep()) : [];
      if (!same) ticks = new Map();
      for (const cb of same ? varsBox.querySelectorAll('input') : []) ticks.set(cb.dataset.k, cb.checked);
      filledFor = studiesOf();
      varsBox.replaceChildren();
      for (const [el, path] of allSweeps()) {
        const cb = h('input', { type: 'checkbox', 'data-k': el.id + '|' + path });
        cb.checked = ticks.get(el.id + '|' + path) !== false;                    // (a new one ticked, as on Tolerance)
        const sw = el.sweeps[path], unit = swUnit(el, path), range = h('span', { class: 'r' });
        // (its range as Play has it now)
        range._show = () => { range.textContent = (+sw.min.toPrecision(5)) + ' to ' + (+sw.max.toPrecision(5)) + (unit && unit !== '\u00b0' ? ' ' : '') + unit; };
        range._show();
        varsBox.append(h('label', null, cb, sweptPart(el) + ': ' + settingName(el, path), range));
      }
      termsBox.replaceChildren();
      for (const q of was.length ? was : [null]) termsBox.append(termRow(q));
      relabel();
      if (same && keep) return;
      result.textContent = ''; table.hidden = true; plotGone(scanCv);
    };
    const f = v => +(+v).toPrecision(6);
    runBtn.addEventListener('click', () => {
      if (!designPro('optimise the bench')) return;
      if (studyJob) return;
      const vars = [...varsBox.querySelectorAll('input:checked')].map(cb => { const [id, path] = cb.dataset.k.split('|'); return [getEl(id), path]; }).filter(([el, path]) => el && el.sweeps[path]);
      const terms = [...termsBox.children].map(r => r._read());
      if (!vars.length) { result.textContent = 'Tick at least one parameter to vary.'; return; }
      if (terms.some(q => !q.target || !q.key)) { result.textContent = 'Every goal needs something to measure.'; return; }
      if (terms.some(q => q.goal === 'match' && !isFinite(q.targetVal))) { result.textContent = 'Give each Match goal a target value.'; return; }
      const of = studiesOf(), read = metricRead(terms.map(q => [q.target, q.key]));
      const gen = optimiseGen(vars, terms, { wait: true, stop: () => me.stopped || studiesOf() !== of, beforeApply: checkpoint });       // (a step of Undo only when it changes the bench)
      runBtn.disabled = true; table.hidden = true; plotGone(scanCv);
      const finish = r => {
        runBtn.disabled = false;
        changed(true);
        if (studiesOf() !== of) { result.textContent = 'Stopped, as another bench was opened.'; return; }
        if (!r) { result.textContent = 'Stopped: the bench is as it was.'; return; }
        if (r.moved) { result.textContent = 'Stopped after ' + r.evals + ' traces, as the bench was changed: its settings are as they were left. Run it again.'; return; }
        keepStudy('optimiser', { evals: r.evals, stopped: !!r.stopped, settled: r.settled, improved: !!r.improved, startMerit: r.startMerit, bestMerit: r.bestMerit,
          vars: vars.map(([el, path], i) => ({ part: el.name, path, start: r.start[i], best: r.improved ? r.best[i] : r.start[i] })),
          terms: terms.map((q, i) => ({ target: q.target.name, metric: metricName(q.key, q.target) || q.key, goal: q.goal === 'match' ? 'match ' + q.targetVal : q.goal, start: r.raw0[i], best: r.improved ? r.rawBest[i] : r.raw0[i] })),
          history: r.history.slice(), reads: r.reads && r.reads.slice(), scan: r.scan.map(q => ({ v: q.v, raw: q.raw })) });
        scanCv.style.display = 'block';
        if (vars.length === 1 && terms.length === 1 && r.scan.length && !r.stopped) drawScan(scanCv, r.scan, terms[0].key, r.improved ? r.best[0] : r.start[0], { measure: metricName(terms[0].key, terms[0].target) });
        else if (r.reads) drawConvergence(scanCv, r.reads, { key: terms[0].key, measure: metricName(terms[0].key, terms[0].target), on: terms[0].target.name });
        else drawConvergence(scanCv, r.history);
        result.textContent = optimiseSaid(r, vars.map(([el, path]) => el.name + ': ' + settingName(el, path))) + readSaid({ read });
        const rows = vars.map(([el, path], i) => [el.name + ': ' + settingName(el, path), f(r.start[i]) + (r.improved ? ' \u2192 ' + f(r.best[i]) : '')]);
        terms.forEach((q, i) => rows.push([q.target.name + ', ' + metricName(q.key, q.target) + (q.goal === 'match' ? ' (target ' + q.targetVal + ')' : ''),
          (r.improved ? metricTexts(q.key, [r.raw0[i], r.rawBest[i]]) : [metricText(q.key, r.raw0[i])]).join(' \u2192 ')]));
        if (terms.length > 1) rows.push(['Merit (1 each at the start, weighted)', f(r.startMerit) + (r.improved ? ' \u2192 ' + f(r.bestMerit) : '')]);
        table.replaceChildren(h('dl', null, ...rows.flatMap(([a, b]) => [h('dt', null, a), h('dd', null, b)])));
        table.hidden = false;
      };
      // (Stop ends the search with the best found so far)
      const me = runStudy(gen, 'Optimising', 0, finish, { tab: 'opt', unit: 'traces', keeps: true, slice: q => { if (isFinite(q.best)) result.textContent = q.read !== null ? 'Best so far: ' + metricBare(terms[0].key, metricName(terms[0].key, terms[0].target)) + ' ' + metricText(terms[0].key, q.read) + '.' : 'Best merit so far ' + f(q.best) + '.'; } });
      result.textContent = '';
    });
  }

  // Scan: one swept setting stepped through its From–To range, a reading plotted against it as it goes (kept for
  // File › Export › Data), and buttons that set it where the reading was best
  {
    const varSel = document.getElementById('scanVar'), targetSel = document.getElementById('scanTarget'), metricSel = document.getElementById('scanMetric');
    const famBox = document.getElementById('scanFam'), cv = document.getElementById('scanPlot'), result = document.getElementById('scanResult');
    const runBtn = document.getElementById('scanRun'), setBox = document.getElementById('scanSet');
    cv.after(plotSaveRow(cv, true, h('button', { class: 'rt-zb', type: 'button', id: 'scanMore', title: 'Export data…: this scan as JSON, Excel, NumPy or MATLAB, with the rest of the bench’s numbers if wanted',
      onclick: () => document.getElementById('btnExportData').click() }, 'More formats…')));
    // what it measures (the tab of measures and the one picked in it), kept in the browser as its Steps are: found again
    // wherever the part measured offers it
    const inField = () => (lightMode() === 'field' ? 'Field' : '');
    const measure = () => {
      // (the diffracted field's own apart from the beams': a choice made in one light model is not brought into the other)
      famBox.dataset.fam = sweepsPref('scanFam' + inField()) || '';
      delete famBox.dataset.light;
      fillMetrics(targetSel, metricSel, famBox);
      const mode = lightMode();
      famBox._again = () => { if (lightMode() === mode) return; const k = metricSel.value; measure(); if (metricSel.value !== k) metricSel.dispatchEvent(new Event('change')); };
      const key = sweepsPref('scanMetric' + inField()); if ([...metricSel.options].some(o => o.value === key)) metricSel.value = key;
      fitWords();
    };
    // a choice too long for its box's line on two (a closed box cuts what does not fit): asked again as it changes, and as
    // the box does
    const lists = [varSel, targetSel, famBox, metricSel], fitWords = () => fitSelects(lists);
    for (const s of lists) s.addEventListener('change', fitWords);
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => requestAnimationFrame(fitWords)).observe(varSel.closest('.rt-rows'));
    metricSel.addEventListener('change', () => { sweepsPref('scanFam' + inField(), famBox.dataset.fam); sweepsPref('scanMetric' + inField(), metricSel.value); });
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
    // Scan this on a part's Readout: that part, and the measure its panel leads with
    SW_AIM.scan = (id, key) => {
      if (![...targetSel.options].some(o => o.value === id)) return;
      targetSel.value = id; famBox.dataset.fam = metricByKey(key).fam;
      fillMetrics(targetSel, metricSel, famBox); metricSel.value = key;
      metricSel.dispatchEvent(new Event('change'));
      measure(); SW_SYNC.scan();
    };
    SW_FILL.scan = keep => {
      const was = varSel.value, had = varTab; varTab = project.tab;
      varSel.replaceChildren(...allSweeps().map(([el, path]) => h('option', { value: el.id + '|' + path }, settingName(el, path) + ' of ' + sweptPart(el))));      // (the setting first: a closed box too narrow for both cuts the part's name)
      if (!varSel.options.length) varSel.append(h('option', { value: '', disabled: '', selected: '' }, 'none: press \u223f beside a setting'));
      // (the one picked, or with another of the bench's tabs on show since, or none yet, one of the tab on show)
      const has = [...varSel.options].map(o => o.value), here = allSweeps().find(([el]) => onTab(el));
      if (has.includes(was) && (had === project.tab || !here)) varSel.value = was; else if (here) varSel.value = here[0].id + '|' + here[1];
      nameVar();
      fillTargets(targetSel);
      if (varSel.value !== was) targetHere();
      measure(); loopSays();
      if (studyJob && studyJob.tab === 'scan') return;       // (one under way: its plot, till it ends)
      if (keep && shown && shown === STUDIES.scan) showScan(); else clearScan();
    };
    // the scan on show and the state it was last drawn in: where its setting was, and whether the bench had changed since
    let shown = null, shownAt = null, shownOld = false, shownOther = false;
    // (another setting, detector or metric chosen since: the plot is not of what stands beside it)
    const other = S => varSel.value !== S.id + '|' + S.path || targetSel.value !== S.targetId || metricSel.value !== S.pick || closed() !== S.closed;
    // a servo's loop on the bench: closed at each step unless that is turned off. (One of the loop's own measures has it closed
    // whatever is chosen)
    const loopBox = document.getElementById('scanLoop'), loopRow = document.getElementById('scanLoopRow'), ownLoop = () => (metricByKey(metricSel.value) || {}).fam === 'servo';
    const closed = () => loopClosedHere() && (loopBox.checked || ownLoop());
    const loopSays = () => { loopRow.hidden = !loopClosedHere(); loopBox.disabled = ownLoop(); };
    const nameVar = () => { const o = varSel.selectedOptions[0]; varSel.title = o && o.value ? o.textContent : ''; nameRange(); };
    // its From and To: the sweep's own, as on the Play tab, and changed there or here
    const varNow = () => { const [id, path] = varSel.value.split('|'), el = path ? getEl(id) : null, sw = el && el.sweeps && el.sweeps[path]; return sw ? { el, path, sw } : null; };
    const range = document.getElementById('scanRange'), unitOf = h('span'), ends = [];
    withRefs(() => { for (const [key, name] of [['min', 'from'], ['max', 'to']]) {
      const box = numInput(key === 'min' ? 'scanFrom' : 'scanTo', () => { const q = varNow(); return q ? q.sw[key] : undefined; }, v => {
        const q = varNow(); if (!q) return false;
        q.sw[key] = sweepLimit(q.el, q.path, v) ?? v; sweepEdited(q.el, q.path, key);
      }, { commit: true });
      box.setAttribute('aria-label', 'Scan ' + name); ends.push(box);
    } });
    range.append(ends[0], ' to ', ends[1], ' ', unitOf);
    for (const box of ends) box.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); enterStays(box); } });
    const nameRange = () => {
      const q = varNow();
      range.parentElement.hidden = !q;
      if (!q) return;
      for (const box of ends) if (document.activeElement !== box) box.reread();
      unitOf.textContent = swUnit(q.el, q.path); for (const box of ends) box.dataset.unit = unitOf.textContent;
    };
    /* what is measured is on the tab of the setting scanned, where that tab has something to measure: light stays on its tab */
    let varTab = null;
    const targetHere = () => {
      const el = getEl(varSel.value.split('|')[0]), T = getEl(targetSel.value);
      if (!el || !T || T.bench === el.bench) return;
      const to = measurable().find(e => e.bench === el.bench); if (to) targetSel.value = to.id;
    };
    varSel.addEventListener('change', () => { nameVar(); targetHere(); measure(); });
    const clearScan = () => { shown = null; result.textContent = ''; plotGone(cv); cv.style.opacity = ''; setBox.replaceChildren(); setBox.hidden = true; };
    /* where the reading was best, as the metric's goals have it: its first goal if that is the smallest or the largest
       (the smallest of its size for a reading that counts either way of 0, as the optimiser does); a metric first
       matched to a target offers each of the two it also allows */
    const bestOf = (key, good) => {
      const m = metricByKey(key) || { goals: ['min'] }, abs = !!m.absolute;
      const ways = m.goals[0] === 'match' ? m.goals.filter(g => g !== 'match') : [m.goals[0]];
      return ways.map(g => ({ g, abs, q: good.reduce((a, q) => (g === 'max' ? q.raw > a.raw : (abs ? Math.abs(q.raw) < Math.abs(a.raw) : q.raw < a.raw)) ? q : a) }));
    };
    const offerSets = (S, good) => {
      if (!good.length || !getEl(S.id)) { setBox.replaceChildren(); setBox.hidden = true; return; }
      const best = bestOf(S.key, good), word = { min: 'smallest', max: 'largest' };
      setBox.replaceChildren(...best.map(({ g, abs, q }) => h('button', { class: 'rt-btn', type: 'button',
        title: 'Set ' + S.setting + ' to ' + scanValue(q.v, S.points) + (S.unit ? ' ' + S.unit : '') + ', where ' + metricBare(S.key, S.metric).toLowerCase() + ' on ' + S.target + ' was ' + (g === 'min' && abs ? 'nearest 0' : word[g]) + ' (' + metricText(S.key, q.raw, Math.max(...good.map(p => Math.abs(p.raw)))) + '). One Undo step',
        onclick: () => {
          const el = getEl(S.id);
          if (!el || !el.sweeps || !el.sweeps[S.path]) { toast('That setting is no longer swept.', true); return; }
          pauseAll(); checkpoint(); setParam(el, S.path, q.v); changed(true);
        } }, 'Set to ' + scanValue(q.v, S.points) + ' (' + (g === 'min' && abs ? 'nearest 0' : word[g]) + ')')));
      setBox.hidden = false;
    };
    // the last scan, its plot and what it says: as it ends, and again when the dock is next opened
    const showScan = () => {
      const S = STUDIES.scan;
      // (where the setting is now: null with its part gone)
      const el = getEl(S.id), v = el && getPath(el, S.path), now = typeof v === 'number' ? v : null;
      const fresh = shown !== S, { points: pts, key, n, range } = S, good = pts.filter(q => q.raw !== null), cut = pts.length < n;
      shown = S; shownAt = now; shownOld = behind(S); shownOther = other(S);
      // (a scan stopped early has not seen the whole range, and one of another bench not this one: no best place to go to)
      if (cut || S.moved || shownOld || shownOther) { setBox.replaceChildren(); setBox.hidden = true; } else if (fresh || setBox.hidden) offerSets(S, good);
      if (pts.length) { cv.style.display = 'block'; drawScan(cv, pts, key, now, { name: 'scan', x: S.setting, xShort: S.short, unit: S.unit, range, measure: S.metric, on: S.target }); } else plotGone(cv);
      cv.style.opacity = shownOld || shownOther ? '0.55' : '';
      const old = shownOld && !S.moved ? 'Of the bench as it was before it was changed: scan again to read it as it is. ' : shownOther ? 'Of what was chosen before: scan again for what is chosen now. ' : '';
      const did = (cut ? 'Stopped after ' + pts.length + ' of ' : '') + n + ' steps of ' + S.setting + (S.moved ? ', as the bench was changed' : cut ? ', which is back where it was' : '') + '. ';
      // the steps the part cannot be at, and why (from the first such step to the last)
      const no = [...new Set(pts.map(q => q.why).filter(Boolean))].map(why => { const on = pts.filter(q => q.why === why), a = on[0].v, b = on[on.length - 1].v;
        return ' At ' + scanValue(a, pts) + (on.length > 1 ? ' to ' + scanValue(b, pts) : '') + ', ' + why + '.'; }).join('');
      // (and the steps that read nothing because the light on its way there fell below the power floor)
      const low = pts.filter(q => q.under), lowSays = low.length ? ' ' + (low.length > 1 ? 'Between ' + scanValue(low[0].v, pts) + ' and ' + scanValue(low[low.length - 1].v, pts) + ', at ' + low.length + ' steps, its light is' : 'At ' + scanValue(low[0].v, pts) + ' its light is') +
        ' below the power floor (' + low[0].under + '% of its source) and is not followed: Settings \u203a Accuracy \u203a Custom\u2026 \u203a Power floor.' : '';
      // (and by way of a cavity, the steps whose reading leaves out light still going round it)
      const left = pts.filter(q => q.left).length, leftSays = left ? ' At ' + left + (left > 1 ? ' steps' : ' step') + ' light still going round a cavity when the power floor or the interaction limit stopped the trace is left out.' : '';
      if (!good.length) { result.textContent = old + (cut ? did : '') + 'Nothing read there at any step.' + no + lowSays; return; }
      const lo = good.reduce((a, q) => q.raw < a.raw ? q : a), hi = good.reduce((a, q) => q.raw > a.raw ? q : a);
      const at = v => scanValue(v, pts), [loTxt, hiTxt] = metricTexts(key, [lo.raw, hi.raw]);
      result.textContent = old + did + metricBare(key, S.metric) + ' on ' + S.target + ' from ' + loTxt + ' (at ' + at(lo.v) + ') to ' +
        hiTxt + ' (at ' + at(hi.v) + ')' + (good.length < pts.length ? '; ' + (pts.length - good.length) + ' steps read nothing' : '') + '.' + readSaid(S) + (S.peaks ? ' ' + S.peaks : '') + no + lowSays + leftSays +
        (now === null ? '' : Math.min(...range) <= now && now <= Math.max(...range) ? ' The dashed line is where it is set now.' : ' It is set at ' + at(now) + ' now, off this plot.');
    };
    // the bench changed since, by anything but the setting scanned (undone, it is the scan's again)
    const behind = S => { const el = getEl(S.id); return !el || !getEl(S.targetId) || scanBench(el, S.path, S.start) !== S.of; };
    // the line follows the setting, by hand or as a sweep plays
    SW_SYNC.scan = () => {
      if (studyJob) return;
      if (famBox._again) famBox._again();
      nameRange(); loopSays();
      if (!shown || STUDIES.scan !== shown) return;
      const el = getEl(shown.id), v = el && getPath(el, shown.path);
      if ((typeof v === 'number' ? v : null) !== shownAt || behind(shown) !== shownOld || other(shown) !== shownOther) showScan();
    };
    for (const s of [...lists, loopBox]) s.addEventListener('change', () => SW_SYNC.scan());        // (after their own: the lists as they end up)
    runBtn.addEventListener('click', () => {
      const [id, path] = (varSel.value || '|').split('|'), el = getEl(id), target = getEl(targetSel.value), key = metricSel.value;
      if (!el || !el.sweeps[path]) { clearScan(); result.textContent = 'Sweep a setting first: the \u223f beside it in its part\u2019s panel.'; return; }
      if (!target || !key) { clearScan(); result.textContent = measurable().length ? 'Pick something to measure.' : NOTHING_READS; return; }
      const n = scanSteps();
      if (studyJob) return;
      const start = getPath(el, path), sw = el.sweeps[path], range = [sw.min, sw.max], shut = closed(), read = metricRead([[target, key]], shut), used = shut ? closedKey(target, key) : key, measured = (shut ? closedName : (t, k) => metricName(k, t))(target, key);
      const m = metricByKey(key) || {}, name = el.name + ': ' + settingName(el, path);
      const own = studiesOf(), of = scanBench(el, path, start), unit = swUnit(el, path);
      runBtn.disabled = true; clearScan();
      let had = [], drawn = 0;
      runStudy(scanGen(el, path, target, key, n, 50, shut), 'Scanning ' + name, n, r => {
        const { pts, moved, ends } = r || { pts: had };                        // (stopped: what it had read)
        runBtn.disabled = false;
        changed(false);
        if (studiesOf() !== own) { clearScan(); result.textContent = 'Stopped, as another bench was opened.'; return; }
        keepStudy('scan', { id, part: el.name, path, setting: name, short: settingName(el, path), unit, of, range, target: target.name, targetId: target.id, key: used, pick: key, closed: shut, read, metric: measured || used, start, n, moved, peaks: ends ? scanPeaks(ends, n, range, unit) : '', points: pts.map(q => ({ ...q })) });
        showScan();
        // (drawn after each slice with the points so far, over the whole range, so its shape shows early)
      }, { tab: 'scan', slice: q => { had = q.pts; if (had.length === drawn) return; drawn = had.length; cv.style.display = 'block'; drawScan(cv, had.slice(), used, start, { name: 'scan', x: name, xShort: settingName(el, path), unit, range, measure: measured, on: target.name }); } });
    });
  }

  document.getElementById('btnNew').addEventListener('click', () => {
    if (!project.elements.length) { startNewBench(); return; }
    // (as Save's dot has it: a bench just saved is not asked to be saved. A designer's own words have no such line)
    const ask = document.getElementById('newSave'), kept = document.getElementById('newSaved');
    if (ask && kept) { ask.hidden = !unsaved; kept.hidden = unsaved; }
    newDlg.showModal();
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
      if (bar) bar.classList.remove('rt-short', 'rt-shorter', 'rt-shortest', 'rt-tight1', 'rt-least');
      if (!bar || window.innerWidth <= 960) { if (file) file.classList.remove('rt-centred'); return; }
      file.classList.remove('rt-centred');
      const before = [...bar.children].slice(0, [...bar.children].indexOf(file)), right = bar.querySelector('.rt-right');
      const ends = () => {
        const B = bar.getBoundingClientRect(), rights = before.filter(n => n.getClientRects().length).map(n => n.getBoundingClientRect().right);
        return [Math.max(B.left, ...rights), right ? right.getBoundingClientRect().left : B.right];
      };
      // too little room between the two sides to read it: the bar's own words and icons give way, one lot at a time
      const give = (room, ...words) => { for (const c of words) { const [a, b] = ends(); if (b - a >= room) return true; bar.classList.add(c); } const [a, b] = ends(); return b - a >= room; };
      // (first for the name with a word or two on whether it is saved, where Share's word and two icons are enough for that)
      if (!give(112 + 24 + 96, 'rt-short', 'rt-shorter')) { bar.classList.remove('rt-short', 'rt-shorter'); give(112 + 24, 'rt-short', 'rt-shorter', 'rt-shortest', 'rt-tight1'); }
      // (and where even the least of the name does not fit, the bar's end would be off the window)
      if (bar.classList.contains('rt-tight1')) give(56 + 40, 'rt-least');
      const B = bar.getBoundingClientRect(), F = file.getBoundingClientRect(), [leftEnd, rightStart] = ends();
      const l = B.left + B.width / 2 - F.width / 2;
      if (l > leftEnd + 12 && l + F.width < rightStart - 12) file.classList.add('rt-centred');
    };
    // (worked out again when the bar or either side of it changes: Get Pro shown, the 3D view's icons)
    const ro = new ResizeObserver(centreName);
    ro.observe(document.querySelector('.rt-bar'));
    if (nameInput.closest('.rt-file')) ro.observe(nameInput.closest('.rt-file'));          // (and when the line beside the name becomes a mark: io/saved-line.js)
    for (const n of document.querySelectorAll('.rt-bar .rt-right, .rt-bar .rt-quick')) ro.observe(n);
    const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    Object.defineProperty(nameInput, 'value', { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); fit(); } });
    nameInput.addEventListener('input', fit);
    if (document.fonts) document.fonts.ready.then(fit);
    fit();
  }

  nameInput.addEventListener('input', () => { project.name = nameInput.value; markUnsaved(true); scheduleSave(); });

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
