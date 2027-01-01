import { meshMark } from '../core/stl.js';
import { hooks } from '../core/hooks.js';
import { cloud } from '../core/constants.js';
import { placeNow } from '../../../shared/core/bench-place.js';
import { saver } from '../io/cloud.js';
import {
  allFibres, allParts, dropParts, extraSel, future, history, partitionParts, project, selectOne, selectedId,
  setFuture, setHistory
} from '../state/project.js';
import { applyHolders, getEl, loadProject, selected } from '../state/elements.js';
import { normMates } from '../core/mates.js';
import { benchName, curBench, ensureBenches, onTab } from '../state/tabs.js';
import { requestRender, setSelection, setSelFibreId, tabView } from './render.js';
import { drivesRest } from '../state/clock.js';
import { takeTyped } from './typed.js';
import { benchToSave, paramLabel, paramNamed, restParts, stopAll, sweepBenchEdited, sweepsBegan, sweepsCarry, sweepsThrough } from './sweeps.js';
import { stopSweepsFor } from './optimise.js';
import { renderPanel } from './panel.js';
import { h } from '../../../shared/ui/dom.js';
import { nameInput } from './tours.js';
import { changed, markUnsaved, showCtxMenu, stepSaid, toast, unsaved, updateUndoButtons } from './actions.js';
import { lightMenuShown } from './panel-cavity.js';
import { keepSnapshot, scheduleSave } from '../io/autosave.js';
import { benchEdited } from '../io/nudges.js';
import { studiesFor, studiesOf } from '../engines/data-export.js';
import { clamp } from '../../../shared/core/limits.js';
import { LOCKED } from '../../../shared/core/runtime.js';

/* ==========================================================================
   Bench tabs: switching, adding and removing benches, the tab row, and the undo history.
   ========================================================================== */

export function switchTab(id) {
  takeTyped();
  if (!project.benches.some(b => b.id === id)) return;
  const from = project.view;
  project.tab = id;
  project.view = curBench().view;
  tabView(from, project.view);
  const sel = selected();
  if (sel && !onTab(sel)) selectOne(null);
  renderBenchTabs(); renderPanel(); scheduleSave(); requestRender();
  sweepBenchEdited();                                   // (a sweep playing or rendering: its field is a tab's)
}

/* select an element, going to its tab first */
export function selectEl(el) {
  if (!el) return;
  extraSel.clear(); setSelFibreId(null);            // (a fibre or wire picked before is not any more)
  if (!onTab(el)) switchTab(el.bench);
  selectOne(el.id); renderPanel(); requestRender();
}

export function addBench() {
  checkpoint();
  freshBench();
  changed(true);
}
/* an empty tab, gone to: called name, or the next Bench n */
export function freshBench(name) {
  let n = project.benches.length + 1;
  while (project.benches.some(b => b.name === 'Bench ' + n)) n++;
  let k = n; while (project.benches.some(b => b.id === 'b' + k)) k++;
  project.benches.push({ id: 'b' + k, name: name ? name.slice(0, 40) : 'Bench ' + n, view: { cx: 0, cy: 0, scale: 4 } });
  switchTab('b' + k);
}

/* a tab with parts on it is asked about first (the page's own question: the browser's box holds everything, the sweeps
   playing too, until it is answered) */
function removeBench(id) {
  if (project.benches.length < 2) return;
  const n = allParts().filter(e => e.bench === id).length;
  if (!n) { closeBench(id); return; }
  const dlg = document.getElementById('closeTabDialog'), parts = n === 1 ? 'part' : n + ' parts';
  document.getElementById('closeTabHead').textContent = 'Close ' + benchName(id) + '?';
  document.getElementById('closeTabWords').textContent = 'The ' + parts + ' on it ' + (n === 1 ? 'goes' : 'go') + ' with it. Undo brings the tab back with ' + (n === 1 ? 'its part.' : 'its parts.');
  document.getElementById('closeTabNo').onclick = () => dlg.close();
  document.getElementById('closeTabYes').onclick = () => { dlg.close(); closeBench(id); };
  if (!dlg.open) dlg.showModal();
}
function closeBench(id) {
  if (project.benches.length < 2 || !project.benches.some(b => b.id === id)) return;
  const els = allParts().filter(e => e.bench === id);
  const name = benchName(id);
  checkpoint();
  for (const e of els) stopSweepsFor(e);
  dropParts(new Set(els.map(e => e.id)));
  project.benches = project.benches.filter(b => b.id !== id);
  if (project.tab === id) switchTab(project.benches[0].id);
  renderBenchTabs();
  changed(true);
  toast('Closed ' + name + '. Undo brings it back.');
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
      title: (b.id === project.tab ? 'Double-click to rename, right-click for more. ' : 'Show ' + b.name + '. ') + 'Drag to reorder.' }, b.name);
    btn.addEventListener('click', e => { if (e.target.classList.contains('x') || btn._dragged) { btn._dragged = false; return; } if (b.id !== project.tab) switchTab(b.id); });
    if (LOCKED) { box.append(btn); continue; }                        // a locked embed: tabs switch, nothing more
    btn.addEventListener('pointerdown', e => tabDragStart(e, btn, b));
    const rename = () => {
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
    };
    btn.addEventListener('dblclick', rename);
    btn.addEventListener('contextmenu', e => {
      e.preventDefault();
      showCtxMenu(e.clientX, e.clientY, [{ label: 'Rename', fn: rename }, { label: 'Close', off: project.benches.length < 2, fn: () => removeBench(b.id) }]);
    });
    if (b.id === project.tab && project.benches.length > 1) {
      const x = h('span', { class: 'x', title: 'Close this tab', 'aria-label': 'Close ' + b.name }, '\u00d7');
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
/* what else a bench has besides its parts: its name, its settings, the tab on show and each tab's view, and whether it had
   changes not saved (Save's dot). Kept (first in the step) by the step before another bench takes this one's place, so Undo
   brings back the bench whole; an ordinary step leaves them out, and Undo of it leaves them as they are. */
const WHOLE = ['name', 'uid', 'snap', 'maxBounces', 'ghosts', 'light', 'library', 'cavityLock', 'notes', 'labelMm', 'labelFixed', 'labelHide', 'labelPx', 'style', 'mods'];
/* the bench's settings of its light and its grid, which every step keeps */
const LIGHT_KEPT = ['light', 'ghosts', 'maxBounces', 'snap'];
const wholeOf = () => ({ at: placeNow(), unsaved, set: Object.fromEntries(WHOLE.filter(k => project[k] !== undefined).map(k => [k, project[k]])), tab: project.tab, views: project.benches.map(b => [b.id, b.view]) });
const isWhole = step => step.startsWith('{"whole":');
/* (a setting a sweep is moving is kept as it was before the sweep began to play, s: where the sweeps away from their start began; now: as it stands at this step, for what is
   worked out from the bench on show) */
export const snapshot = (whole, now) => {
  return JSON.stringify({ ...(whole === true ? { whole: wholeOf() } : {}), g: studiesOf(), boxes: project.boxes || [], e: now ? allParts() : restParts(allParts(), true), s: now ? [] : sweepsBegan(), b: project.benches.map(b => ({ id: b.id, name: b.name, ...(b.table ? { table: b.table } : {}) })), f: allFibres(), m: project.measures || [], a: project.assemblies || [], j: project.mates || [], acc: [project.accuracy || 'normal', project.minPower, !!project.floorSet, project.accCustom || null], ...(project.hardware === 'imperial' ? { h: 1 } : {}), l: Object.fromEntries(LIGHT_KEPT.map(k => [k, project[k]])) }, meshOut);     // (h: its holders' hardware, which their posts' lengths follow; l: the light, as Settings has it)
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
  applyHolders();                          // (each holder met where the step has it, before a sweep still playing moves its optic)
  sweepsCarry(was, S.s);
  project.measures = S.m || [];
  project.assemblies = S.a || [];
  project.mates = S.j || [];
  project.hardware = S.h ? 'imperial' : 'metric';
  // (the bench's accuracy and the power floor it sets: a step taken back with the parts' counts that followed it)
  if (S.acc) { project.accuracy = S.acc[0]; project.minPower = S.acc[1]; if (S.acc[2]) project.floorSet = true; else delete project.floorSet; if (S.acc[3]) project.accCustom = S.acc[3]; else delete project.accCustom; }
  if (S.l) { for (const k of LIGHT_KEPT) if (S.l[k] !== undefined) project[k] = S.l[k]; lightMenuShown(); }
  project.benches = S.b.map(b => ({ id: b.id, name: b.name, view: views.get(b.id) || { cx: 0, cy: 0, scale: 4 }, ...(b.table ? { table: b.table } : {}) }));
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
  checkpoint(whole);
  if (whole) { keepSnapshot('Before a script\u2019s bench'); const text = JSON.stringify(benchToSave()), name = project.name; loadProject(data); selectOne(null); saver.leave(text, name); }
  else restore(JSON.stringify({ e: data.elements, b: data.benches, f: data.fibres, m: data.measures, a: data.assemblies || [], j: normMates(data.mates, data.elements || []) }));
  if (selectedId && !getEl(selectedId)) selectOne(null);
  for (const id of [...extraSel]) if (!getEl(id)) extraSel.delete(id);
  renderBenchTabs();
  changed(true);
}

/* What an Undo or a Redo would do, in a few words ("move Laser", "delete 3 parts"), worked out when it is
   asked for by comparing the step kept with the bench as it is (so no change needs to name itself) */
/* one setting of one part changed, by its name: "change Lens 1: thickness"; '' where more than one did, or it has no name here */
const STEP_NAMED = { fillColour: 'fill colour', lineColour: 'line colour', beamColour: 'beam colour', label: 'label' };
function oneSetting(o, e) {
  const paths = [], walk = (p, q, at) => {
    if (JSON.stringify(p) === JSON.stringify(q)) return;
    const deep = v => v && typeof v === 'object';
    if (deep(p) && deep(q)) for (const k of new Set([...Object.keys(p), ...Object.keys(q)])) walk(p[k], q[k], at.concat(k)); else paths.push(at.join('.'));
  };
  for (const k of new Set([...Object.keys(o), ...Object.keys(e)])) if (k !== 'mesh' && k !== 'named') walk(o[k], e[k], [k]);
  if (paths.length !== 1) return '';
  if (paths[0] === 'name') return 'rename ' + (o.name || 'a part') + ' to ' + e.name;
  const name = STEP_NAMED[paths[0]] || (paramNamed(paths[0]) ? paramLabel(paths[0]) : '');
  return name ? 'change ' + (e.name || 'a part') + ': ' + name : '';
}
const POSE_KEYS = new Set(['x', 'y', 'z', 'tip', 'roll']);
function stepWords(beforeStr, afterStr) {
  let A, B;
  try { A = JSON.parse(beforeStr); B = JSON.parse(afterStr); } catch (err) { return ''; }
  const a = new Map((A.e || []).map(e => [e.id, e])), b = new Map((B.e || []).map(e => [e.id, e]));
  const added = [...b.keys()].filter(id => !a.has(id)), gone = [...a.keys()].filter(id => !b.has(id));
  // (a stock holder's pieces go with their optic: they are named only where nothing else changed)
  const same = id => a.has(id) && JSON.stringify(a.get(id)) === JSON.stringify(b.get(id)), held = e => e.type === 'stl' && !!e.stock;
  const optics = [...b].some(([id, e]) => a.has(id) && !held(e) && !same(id));
  let moved = [], turned = [], edited = [], sup = [], grp = [], swept = [], raised = [], locks = [];
  for (const [id, e] of b) {
    const o = a.get(id);
    if (!o || JSON.stringify(o) === JSON.stringify(e) || optics && held(e)) continue;
    const keys = new Set([...Object.keys(o), ...Object.keys(e)].filter(k => JSON.stringify(o[k]) !== JSON.stringify(e[k])));
    if (keys.size === 1 && keys.has('suppressed')) sup.push(id);
    else if ([...keys].every(k => k === 'group' || k === 'within')) grp.push(id);
    else if (keys.size === 1 && keys.has('sweeps')) swept.push(id);
    else if (keys.size === 1 && keys.has('locked')) locks.push(id);
    else if (keys.size === 1 && keys.has('z')) raised.push(id);
    else if ([...keys].every(k => POSE_KEYS.has(k))) moved.push(id);
    else if ([...keys].every(k => k === 'angle' || POSE_KEYS.has(k))) turned.push(id);
    else edited.push(id);
  }
  const who = (ids, from) => ids.length === 1 ? (from.get(ids[0]).name || 'a part') : ids.length + ' parts';
  if (A.whole || B.whole) return 'change to another bench';
  // (one kind of change alone is named; mixed with others, a height is a move and the rest a change)
  const only = list => list.length && !added.length && !gone.length && [moved, turned, edited, sup, grp, swept, raised, locks].every(l => l === list || !l.length);
  if (only(locks)) return (b.get(locks[0]).locked ? 'lock ' : 'unlock ') + who(locks, b);
  if (only(raised)) return 'change the height of ' + who(raised, b);
  if (only(swept)) {
    const n = (S, id) => Object.keys(S.get(id).sweeps || {}).length, by = swept.reduce((t, id) => t + n(b, id) - n(a, id), 0);
    return (by > 0 ? 'add a sweep to ' : by < 0 ? 'remove a sweep from ' : 'change a sweep of ') + who(swept, b);
  }
  moved = moved.concat(raised); edited = edited.concat(swept, locks);
  // (Settings › accuracy moves the sources' own counts of rays with it: the step is the accuracy's)
  if (A.acc && B.acc && JSON.stringify(A.acc) !== JSON.stringify(B.acc) && !added.length && !gone.length && !moved.length && !turned.length)
    return JSON.stringify([A.acc[0], A.acc[3]]) === JSON.stringify([B.acc[0], B.acc[3]]) && !edited.length ? 'change the power floor' : 'change the accuracy';
  if (added.length && !gone.length && !moved.length && !turned.length && !edited.length) return 'add ' + who(added, b);
  if (gone.length && !added.length && !moved.length && !turned.length && !edited.length) return 'delete ' + who(gone, a);
  if (added.length || gone.length) return 'changes to the parts';
  if (sup.length && !edited.length && !moved.length && !turned.length) return (b.get(sup[0]).suppressed ? 'suppress ' : 'unsuppress ') + who(sup, b);
  if (grp.length && !sup.length && !edited.length && !moved.length && !turned.length) { const deep = e => (e.within ? 2 : 0) + (e.group ? 1 : 0); return (deep(b.get(grp[0])) && deep(b.get(grp[0])) >= deep(a.get(grp[0])) ? 'group ' : 'ungroup ') + who(grp, b); }
  edited = edited.concat(sup, grp);
  if (edited.length) return edited.length + moved.length + turned.length === 1 ? oneSetting(a.get(edited[0]), b.get(edited[0])) || 'change ' + who(edited, b) : 'change ' + (edited.length + moved.length + turned.length) + ' parts';
  if (turned.length) return 'turn ' + who(turned.concat(moved), b);
  if (moved.length) return 'move ' + who(moved, b);
  if (JSON.stringify(A.f || []) !== JSON.stringify(B.f || [])) return 'change a fibre';
  if (JSON.stringify(A.m || []) !== JSON.stringify(B.m || [])) return 'change the measurements';
  if (JSON.stringify(A.b || []) !== JSON.stringify(B.b || [])) return 'change the tabs';
  if (JSON.stringify(A.a || []) !== JSON.stringify(B.a || [])) return 'change an assembly';
  const l = A.l || {}, m = B.l || {};
  if (JSON.stringify(l.light) !== JSON.stringify(m.light) || l.ghosts !== m.ghosts) return 'change the light';
  if (JSON.stringify(A.acc) !== JSON.stringify(B.acc)) return 'change the accuracy';
  if (JSON.stringify(l) !== JSON.stringify(m) || A.h !== B.h) return 'change the bench\u2019s settings';
  return '';
}
export const undoWords = () => history.length ? stepWords(history[history.length - 1], snapshot()) : '';
export const redoWords = () => future.length ? stepWords(snapshot(), future[future.length - 1]) : '';

/* whole: another bench takes this one's place (File > New, a script's own), so its name, settings and views are kept too (WHOLE) */
export function checkpoint(whole) {
  takeTyped();
  // (nothing to go back to: only this bench's own shapes are wanted. Cleared here and nowhere else: an Undo of the only step has taken it off the list while it
  // still wants that step's shapes, and a step is often taken, and compared, before it is put on the list)
  if (!history.length && !future.length && !aside) MESH_POOL.clear();
  history.push(snapshot(whole === true)); keepPicked(history[history.length - 1]);
  if (history.length > 150) history.shift();
  setFuture([]);
  updateUndoButtons();
  markUnsaved(true);
  benchEdited(); hooks.exerciseStep();
}

/* a change already made, from the bench as it was before it (a snapshot), kept as one step that Undo takes back */
export function checkpointWith(before) {
  history.push(before); keepPicked(before);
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

/* the tab a step's change is on, when it is not the one on show ('' when it is, or the change is on no tab): what changed is
   where it is now or, taken away, where it was */
function tabOfStep(beforeStr) {
  const A = JSON.parse(beforeStr), B = JSON.parse(snapshot()), at = new Set();
  const home = S => new Map((S.e || []).map(e => [e.id, e.bench]));
  const from = home(A), to = home(B), ends = (f, on) => [f.a, f.b].map(x => x && on.get(x[0]));
  for (const [k, where] of [['e', (x, on) => [on.get(x.id)]], ['f', ends], ['m', x => [x.bench]]]) {
    const was = new Map((A[k] || []).map((x, i) => [x.id ?? i, x])), is = new Map((B[k] || []).map((x, i) => [x.id ?? i, x]));
    for (const id of new Set([...was.keys(), ...is.keys()])) {
      const a = was.get(id), b = is.get(id);
      if (JSON.stringify(a) !== JSON.stringify(b)) for (const t of b ? where(b, to) : where(a, from)) if (t) at.add(t);
    }
  }
  if (!at.size || at.has(project.tab)) return '';
  return (project.benches.find(b => at.has(b.id)) || { id: '' }).id;
}
/* what was selected as each step was kept (no part of the step, which is compared with the bench): a step that adds parts or
   takes them away selects it again. Undo of a paste is back on the originals, Redo on the copies, a part deleted comes back
   selected */
const picked = new Map();                // a step -> the ids
function keepPicked(step, back) {           // (back: the step being gone back to, off both lists by now and still to be read)
  picked.delete(step); picked.set(step, [selectedId, ...extraSel].filter(Boolean));
  if (picked.size > history.length + future.length + 10) { const kept = new Set([...history, ...future]); for (const k of picked.keys()) if (!kept.has(k) && k !== step && k !== back) picked.delete(k); }
}
function pickAgain(before, step) {
  const ids = s => JSON.parse(s).e.map(e => e.id).sort().join(), list = (picked.get(step) || []).map(getEl).filter(e => e && onTab(e));
  if (!isWhole(before) && list.length && ids(before) !== ids(step)) setSelection(list);
}
/* the changes the bench's parts show nothing of, by their words: an Undo or a Redo of one says what it was */
/* after a step: the view goes to the tab the change is on, and says so, and the panel of a part not on show closes */
function showStep(before, step, word, what) {
  const to = isWhole(before) ? '' : tabOfStep(before);
  if (to) { switchTab(to); toast(word + ' on ' + benchName(to)); }
  else if (what) toast(word + ': ' + what);
  else stepSaid();
  pickAgain(before, step);
  for (const id of [...extraSel]) { const e = getEl(id); if (!e || !onTab(e)) extraSel.delete(id); }
  const sel = selectedId && getEl(selectedId);
  if (selectedId && (!sel || !onTab(sel))) selectOne(null);
}
/* the bench as a step has it. When the step is another bench's (one opened over this, undone), it comes back with its own
   cloud link, and the last changes to this one go up to its own copy (core/bench-place.js) */
function goBack(step) {
  const whole = isWhole(step) ? JSON.parse(step).whole : null, was = whole && cloud, text = was && whole.at !== placeNow() ? JSON.stringify(benchToSave()) : '', name = project.name;
  if (text) keepSnapshot('Before Undo');
  // (another bench's: the sweeps stop. The bench's own: they play on)
  if (whole) { stopAll(); drivesRest(); restore(step); } else sweepsThrough(() => restore(step));
  if (text) saver.sendLeft(was, text, name);
  if (whole) saver.backTo(whole.at);
  // (another bench's: its dot as it was. The bench's own: it is not what was saved any more)
  markUnsaved(!whole || (cloud ? cloud.dirty : whole.unsaved));
}
/* The bench put aside while a shared one is looked at (io/share.js Back to my work): it comes back whole, with what Undo had.
   Undo itself stops at the shared bench */
let aside = null;
export const benchAside = () => (aside = { step: snapshot(true), history, future });
export function asideDrop() { aside = null; }
export function asideBack(A) {
  keepSnapshot('Before going back to your work');
  goBack(A.step); aside = null;
  selectOne(null); setHistory(A.history); setFuture(A.future); updateUndoButtons();
  const dot = unsaved;
  changed(true); markUnsaved(dot);
}
export function undo() {
  takeTyped();
  if (!history.length) return;
  const what = undoWords(), step = history.pop();
  const before = snapshot(isWhole(step));        // (what the sweeps move, as it was before them)
  future.push(before); keepPicked(before, step);
  goBack(step);
  showStep(before, step, 'Undone', what);
  changed(true);
}

export function redo() {
  takeTyped();
  if (!future.length) return;
  const what = redoWords(), step = future.pop();
  const before = snapshot(isWhole(step));
  history.push(before); keepPicked(before, step);
  goBack(step);
  showStep(before, step, 'Redone', what);
  changed(true);
}
