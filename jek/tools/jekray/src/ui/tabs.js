import { meshMark } from '../core/stl.js';
import { hooks } from '../core/hooks.js';
import { LOCKED, clamp, cloud } from '../core/constants.js';
import { placeNow } from '../core/bench-place.js';
import { saver } from '../io/cloud.js';
import { allFibres, allParts, dropParts, extraSel, future, history, partitionParts, project, selectOne, selectedId, setFuture } from '../state/project.js';
import { getEl, loadProject, selected } from '../state/elements.js';
import { normMates } from '../core/mates.js';
import { benchName, curBench, ensureBenches, onTab } from '../state/tabs.js';
import { requestRender } from './render.js';
import { benchToSave, pauseAll, restParts, sweepsCarry } from './sweeps.js';
import { stopSweepsFor } from './optimise.js';
import { renderPanel } from './panel.js';
import { h } from './dom.js';
import { nameInput } from './tours.js';
import { changed, markUnsaved, updateUndoButtons } from './actions.js';
import { keepSnapshot, scheduleSave } from '../io/autosave.js';
import { benchEdited } from '../io/nudges.js';
import { studiesFor, studiesOf } from '../engines/data-export.js';

/* ==========================================================================
   Bench tabs: switching, adding and removing benches, the tab row, and the undo history.
   ========================================================================== */

export function switchTab(id) {
  if (!project.benches.some(b => b.id === id)) return;
  project.tab = id;
  project.view = curBench().view;
  const sel = selected();
  if (sel && !onTab(sel)) selectOne(null);
  renderBenchTabs(); renderPanel(); scheduleSave(); requestRender();
}

/* select an element, going to its tab first */
export function selectEl(el) {
  if (!el) return;
  extraSel.clear();
  if (!onTab(el)) switchTab(el.bench);
  selectOne(el.id); renderPanel(); requestRender();
}

export function addBench() {
  checkpoint();
  let n = project.benches.length + 1;
  while (project.benches.some(b => b.name === 'Bench ' + n)) n++;
  let k = n; while (project.benches.some(b => b.id === 'b' + k)) k++;
  project.benches.push({ id: 'b' + k, name: 'Bench ' + n, view: { cx: 0, cy: 0, scale: 4 } });
  switchTab('b' + k);
  changed(true);
}

function removeBench(id) {
  if (project.benches.length < 2) return;
  const els = allParts().filter(e => e.bench === id);
  if (els.length && !confirm('Delete ' + benchName(id) + ' and the ' + els.length + ' element' + (els.length === 1 ? '' : 's') + ' on it?')) return;
  checkpoint();
  for (const e of els) stopSweepsFor(e);
  dropParts(new Set(els.map(e => e.id)));
  project.benches = project.benches.filter(b => b.id !== id);
  if (project.tab === id) switchTab(project.benches[0].id);
  changed(true);
}

/* Dragging a tab along the strip: it follows the pointer, the others step aside to show
   where it will go, and it is put there when let go. A press that barely moves is a click. */
function tabDragStart(e, btn, b) {
  if (e.button !== 0 || e.target.classList.contains('x')) return;
  const box = document.getElementById('benchTabs'), tabs = [...box.querySelectorAll('button[role="tab"]')];
  const from = tabs.indexOf(btn), rects = tabs.map(t => t.getBoundingClientRect()), x0 = e.clientX;
  let started = false, to = from;
  btn.setPointerCapture(e.pointerId);
  const move = ev => {
    const dx = ev.clientX - x0;
    if (!started) { if (Math.abs(dx) < 5) return; started = true; btn.classList.add('dragging'); }
    const lo = rects[0].left - rects[from].left, hi = rects[rects.length - 1].right - rects[from].right;
    const d = clamp(dx, lo, hi), mid = rects[from].left + rects[from].width / 2 + d, w = rects[from].width;
    btn.style.transform = 'translateX(' + d + 'px)';
    to = 0;
    tabs.forEach((t, k) => { if (k !== from && rects[k].left + rects[k].width / 2 < mid) to++; });
    tabs.forEach((t, k) => {
      if (k === from) return;
      const shift = from < to && k > from && k <= to ? -w : to < from && k >= to && k < from ? w : 0;
      t.style.transform = shift ? 'translateX(' + shift + 'px)' : '';
    });
  };
  const up = () => {
    btn.removeEventListener('pointermove', move); btn.removeEventListener('pointerup', up); btn.removeEventListener('pointercancel', up);
    if (!started) return;
    btn._dragged = true;
    tabs.forEach(t => { t.style.transform = ''; t.classList.remove('dragging'); });
    if (to !== from) {
      checkpoint();
      const [m] = project.benches.splice(from, 1);
      project.benches.splice(to, 0, m);
      changed(true);
    }
    renderBenchTabs();
  };
  btn.addEventListener('pointermove', move); btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up);
}

export function renderBenchTabs() {
  const box = document.getElementById('benchTabs');
  if (!box) return;
  box.replaceChildren();
  for (const b of project.benches) {
    const btn = h('button', { type: 'button', role: 'tab', class: b.id === project.tab ? 'on' : '', 'aria-selected': b.id === project.tab ? 'true' : 'false',
      title: (b.id === project.tab ? 'Double-click to rename. ' : 'Show ' + b.name + '. ') + 'Drag to reorder.' }, b.name);
    btn.addEventListener('click', e => { if (e.target.classList.contains('x') || btn._dragged) { btn._dragged = false; return; } if (b.id !== project.tab) switchTab(b.id); });
    if (LOCKED) { box.append(btn); continue; }                        // a locked embed: tabs switch, nothing more
    btn.addEventListener('pointerdown', e => tabDragStart(e, btn, b));
    btn.addEventListener('dblclick', () => {
      const inp = h('input', { type: 'text', value: b.name, 'aria-label': 'Tab name' });
      let over = false;                    // Enter, then the blur as the field goes: once only
      const done = ok => {
        if (over) return;
        over = true;
        const v = inp.value.trim().slice(0, 40);
        if (ok && v && v !== b.name) { checkpoint(); b.name = v; changed(true); }
        renderBenchTabs();
      };
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); e.stopPropagation(); });
      inp.addEventListener('blur', () => done(true));
      btn.replaceWith(inp); inp.focus(); inp.select();
    });
    if (b.id === project.tab && project.benches.length > 1) {
      const x = h('span', { class: 'x', title: 'Delete this tab', 'aria-label': 'Delete ' + b.name }, '\u00d7');
      x.addEventListener('click', () => removeBench(b.id));
      btn.append(x);
    }
    box.append(btn);
  }
  if (LOCKED) return;
  const add = h('button', { type: 'button', class: 'add', title: 'A new tab: a bench of its own, joined to the others by link planes' }, '+');
  add.addEventListener('click', addBench);
  box.append(add);
}

/* History */
/* An imported body's triangles are a megabyte of text, the same at every step: a step keeps their mark (core/stl.js
   meshMark) and the text is held once, here, for as long as there are steps to go back to. (150 steps of a bench with
   four housings were 200 MB, and of a machine's twenty, a gigabyte: the page ran out of memory.) */
const MESH_POOL = new Map(), MESH_REF = '\u0001';
const meshOut = (k, v) => { if (k !== 'mesh' || !v || typeof v.data !== 'string' || v.data.length < 512) return v; const mark = meshMark(v); MESH_POOL.set(mark, v.data); return Object.assign({}, v, { data: MESH_REF + mark }); };
/* what else a bench has besides its parts: its name, its settings, the tab on show and each tab's view. Kept (first in the
   step) by the step before another bench takes this one's place, so Undo brings back the bench whole; an ordinary step
   leaves them out, and Undo of it leaves them as they are. */
const WHOLE = ['name', 'uid', 'snap', 'maxBounces', 'ghosts', 'light', 'library', 'cavityLock', 'notes', 'labelMm', 'labelFixed', 'labelPx', 'style', 'mods'];
const wholeOf = () => ({ at: placeNow(), set: Object.fromEntries(WHOLE.filter(k => project[k] !== undefined).map(k => [k, project[k]])), tab: project.tab, views: project.benches.map(b => [b.id, b.view]) });
const isWhole = step => step.startsWith('{"whole":');
/* (a setting a sweep is moving is kept as it was before the sweep began; now: as it stands at this step, for what is
   worked out from the bench on show) */
export const snapshot = (whole, now) => {
  if (!history.length && !future.length) MESH_POOL.clear();          // (nothing to go back to: only this bench's own are wanted)
  return JSON.stringify({ ...(whole === true ? { whole: wholeOf() } : {}), g: studiesOf(), boxes: project.boxes || [], e: now ? allParts() : restParts(allParts()), b: project.benches.map(b => ({ id: b.id, name: b.name })), f: allFibres(), m: project.measures || [], a: project.assemblies || [], j: project.mates || [], acc: [project.accuracy || 'normal', project.minPower, !!project.floorSet, project.accCustom || null], ...(project.hardware === 'imperial' ? { h: 1 } : {}) }, meshOut);     // (h: its holders' hardware, which their posts' lengths follow)
};

function restore(str) {
  const S = JSON.parse(str), views = new Map(S.whole ? S.whole.views : project.benches.map(b => [b.id, b.view]));
  for (const e of S.e) if (e.mesh && typeof e.mesh.data === 'string' && e.mesh.data[0] === MESH_REF) { const d = MESH_POOL.get(e.mesh.data.slice(1)); if (d !== undefined) e.mesh.data = d; }
  if (S.g !== undefined) studiesFor(S.g);        // (back over New or Open: what was found on the other bench goes with it)
  const was = S.whole ? [] : project.elements;
  project.boxes = S.boxes || [];
  project.elements = S.e;
  project.fibres = S.f || [];
  partitionParts(project);                 // the suppressed parts kept apart again (state/project.js)
  sweepsCarry(was);
  project.measures = S.m || [];
  project.assemblies = S.a || [];
  project.mates = S.j || [];
  project.hardware = S.h ? 'imperial' : 'metric';
  // (the bench's accuracy and the power floor it sets: a step taken back with the parts' counts that followed it)
  if (S.acc) { project.accuracy = S.acc[0]; project.minPower = S.acc[1]; if (S.acc[2]) project.floorSet = true; else delete project.floorSet; if (S.acc[3]) project.accCustom = S.acc[3]; else delete project.accCustom; }
  project.benches = S.b.map(b => ({ id: b.id, name: b.name, view: views.get(b.id) || { cx: 0, cy: 0, scale: 4 } }));
  if (S.whole) {
    for (const k of WHOLE) if (S.whole.set[k] !== undefined) project[k] = S.whole.set[k]; else delete project[k];
    project.tab = S.whole.tab;
    nameInput.value = project.name;
    hooks.benchStyleShown();
  }
  ensureBenches(project);
  renderBenchTabs();
}

/* A bench a script worked on in its worker (page/script-worker.js), taken up as one change that Undo puts back:
   its parts, fibres, measures, assemblies and tabs, with this page's views of its tabs and the selection kept
   where they still apply; or, when the script loaded a bench of its own (whole), that bench as loaded */
export function adoptBench(data, whole) {
  checkpoint(false, whole);
  if (whole) { keepSnapshot('Before a script\u2019s bench'); const text = JSON.stringify(benchToSave()), name = project.name; loadProject(data); selectOne(null); saver.leave(text, name); }
  else restore(JSON.stringify({ e: data.elements, b: data.benches, f: data.fibres, m: data.measures, a: data.assemblies || [], j: normMates(data.mates, data.elements || []) }));
  if (selectedId && !getEl(selectedId)) selectOne(null);
  for (const id of [...extraSel]) if (!getEl(id)) extraSel.delete(id);
  renderBenchTabs();
  changed(true);
}

/* What an Undo or a Redo would do, in a few words ("move Laser", "delete 3 parts"), worked out when it is
   asked for by comparing the step kept with the bench as it is (so no change needs to name itself) */
const POSE_KEYS = new Set(['x', 'y', 'z', 'tip', 'roll']);
function stepWords(beforeStr, afterStr) {
  let A, B;
  try { A = JSON.parse(beforeStr); B = JSON.parse(afterStr); } catch (err) { return ''; }
  const a = new Map((A.e || []).map(e => [e.id, e])), b = new Map((B.e || []).map(e => [e.id, e]));
  const added = [...b.keys()].filter(id => !a.has(id)), gone = [...a.keys()].filter(id => !b.has(id));
  let moved = [], turned = [], edited = [], sup = [], grp = [];
  for (const [id, e] of b) {
    const o = a.get(id);
    if (!o || JSON.stringify(o) === JSON.stringify(e)) continue;
    const keys = new Set([...Object.keys(o), ...Object.keys(e)].filter(k => JSON.stringify(o[k]) !== JSON.stringify(e[k])));
    if (keys.size === 1 && keys.has('suppressed')) sup.push(id);
    else if (keys.size === 1 && keys.has('group')) grp.push(id);
    else if ([...keys].every(k => POSE_KEYS.has(k))) moved.push(id);
    else if ([...keys].every(k => k === 'angle' || POSE_KEYS.has(k))) turned.push(id);
    else edited.push(id);
  }
  const who = (ids, from) => ids.length === 1 ? (from.get(ids[0]).name || 'a part') : ids.length + ' parts';
  if (A.whole || B.whole) return 'change to another bench';
  if (added.length && !gone.length && !moved.length && !turned.length && !edited.length) return 'add ' + who(added, b);
  if (gone.length && !added.length && !moved.length && !turned.length && !edited.length) return 'delete ' + who(gone, a);
  if (added.length || gone.length) return 'changes to the parts';
  if (sup.length && !edited.length && !moved.length && !turned.length) return (b.get(sup[0]).suppressed ? 'suppress ' : 'unsuppress ') + who(sup, b);
  if (grp.length && !sup.length && !edited.length && !moved.length && !turned.length) return (b.get(grp[0]).group ? 'group ' : 'ungroup ') + who(grp, b);
  edited = edited.concat(sup, grp);
  if (edited.length) return edited.length + moved.length + turned.length === 1 ? 'change ' + who(edited, b) : 'change ' + (edited.length + moved.length + turned.length) + ' parts';
  if (turned.length) return 'turn ' + who(turned.concat(moved), b);
  if (moved.length) return 'move ' + who(moved, b);
  if (JSON.stringify(A.f || []) !== JSON.stringify(B.f || [])) return 'change a fibre';
  if (JSON.stringify(A.m || []) !== JSON.stringify(B.m || [])) return 'change the measurements';
  if (JSON.stringify(A.b || []) !== JSON.stringify(B.b || [])) return 'change the tabs';
  if (JSON.stringify(A.a || []) !== JSON.stringify(B.a || [])) return 'change an assembly';
  return '';
}
export const undoWords = () => history.length ? stepWords(history[history.length - 1], snapshot()) : '';
export const redoWords = () => future.length ? stepWords(snapshot(), future[future.length - 1]) : '';

/* opening: the step before another bench is opened over this one, which is no edit of it; whole: another bench takes this
   one's place, so its name, settings and views are kept too (WHOLE) */
export function checkpoint(opening, whole = opening) {
  history.push(snapshot(!!whole));
  if (history.length > 150) history.shift();
  setFuture([]);
  updateUndoButtons();
  markUnsaved(true);
  if (!opening) { benchEdited(); hooks.exerciseStep(); }
}

/* a change already made, from the bench as it was before it (a snapshot), kept as one step that Undo takes back */
export function checkpointWith(before) {
  history.push(before);
  if (history.length > 150) history.shift();
  setFuture([]);
  updateUndoButtons();
  markUnsaved(true);
  benchEdited(); hooks.exerciseStep();
}

/* an entry refused after part of it was on the bench (a number box, ui/panel.js): the step it opened taken off again,
   what could be redone before it kept (ahead), and the bench put back if anything of the entry is left on it (true: it was) */
export function dropStep(before, ahead) {
  if (history.length && history[history.length - 1] === before) { history.pop(); if (ahead) setFuture(ahead); updateUndoButtons(); }
  if (snapshot() === before) return false;
  restore(before);
  if (selectedId && !getEl(selectedId)) selectOne(null);
  return true;
}

/* the bench as a step has it. When the step is another bench's (one opened over this, undone), it comes back with its own
   cloud link, and the last changes to this one go up to its own copy (core/bench-place.js) */
function goBack(step) {
  const whole = isWhole(step) ? JSON.parse(step).whole : null, was = whole && cloud, text = was && whole.at !== placeNow() ? JSON.stringify(benchToSave()) : '', name = project.name;
  if (text) keepSnapshot('Before Undo');
  pauseAll();
  restore(step);
  if (text) saver.sendLeft(was, text, name);
  if (whole) saver.backTo(whole.at);
}
export function undo() {
  if (!history.length) return;
  const step = history.pop();
  future.push(snapshot(isWhole(step)));          // (before the sweeps stop: what they move, as it was before them)
  goBack(step);
  if (selectedId && !getEl(selectedId)) selectOne(null);
  changed(true);
}

export function redo() {
  if (!future.length) return;
  const step = future.pop();
  history.push(snapshot(isWhole(step)));
  goBack(step);
  if (selectedId && !getEl(selectedId)) selectOne(null);
  changed(true);
}
