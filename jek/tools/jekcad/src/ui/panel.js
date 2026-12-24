import { measureReadout } from '../core/measure.js';
import { asmItems, asmShown, shownName } from './assembly.js';
import { MATERIALS, MATERIAL_GROUPS, appliedCount, canMove, featureLabel, newFeature, partLook } from '../core/doc.js';
import { h } from '../../../shared/ui/dom.js';
import { acctMark, acctWhy } from '../../../shared/ui/pro.js';
import { app, changed, checkpoint, editGate, emit, on, tipOff, tipOn, toast } from './app.js';
import { SKETCH_BOXES, editFeature, fieldPick, fieldWants, openFeature, setPartLook } from './dialog.js';
import { kernelAsk } from '../page/kernel.js';
import { tintPart } from './view3d.js';

/* ==========================================================================
   The left panel: the feature list (the origin and the three planes, then each feature in order, the rollback bar
   after the last one applied, which drags), and under it the parts list (each part's name, colour and material).
   Every row has an eye: the origin, a plane and a sketch are shown or hidden by it; a feature that made parts shows
   or hides them; a feature that only changes a part (a fillet, a cut) is suppressed by it, the model shown without
   it. A feature clicked is picked: its sketch's dimensions show on the model, to be double-clicked and changed.
   A feature: double-click to edit; its menu (right-click, or ⋯) to rename, suppress, roll to, move, delete; drag
   it to reorder (where what it uses allows). A failed feature is red, its reason in its row. And the measure box
   in the view's corner: what the selection measures.
   ========================================================================== */
const ICON_OF = { sketch: 'sketch', plane: 'plane', extrude: 'extrude', revolve: 'revolve', sweep: 'sweep', loft: 'loft', fillet: 'fillet', chamfer: 'chamfer', shell: 'shell', hole: 'hole', thread: 'thread', lpattern: 'lpattern', cpattern: 'cpattern', mirror: 'mirror', boolean: 'boolean', import: 'import', delete: 'trash' };
let menuEl = null;
function closeRowMenu() { tipOff(); if (menuEl) { menuEl.remove(); menuEl = null; } }
/* items: [words, what it does, can it (or not), why it cannot, the work an account is needed for (marked while it is),
   what the word means (ui/app.js tipOn)] */
export function rowMenu(x, y, items) {
  closeRowMenu();
  menuEl = h('div', { class: 'rt-menu rt-imenu cad-rowmenu', role: 'menu' }, ...items.filter(Boolean).map(it => { if (it === 'sep') return h('div', { class: 'sep' }); const b = h('button', { type: 'button', role: 'menuitem', disabled: it[2] === false ? true : null, title: it[2] === false && it[3] ? it[3] : null, onclick: () => { closeRowMenu(); it[1](); } }, it[0]); if (it[5] && it[2] !== false) tipOn(b, it[5]); return it[4] ? acctMark(b, it[4]) : b; }));
  document.body.append(menuEl);
  menuEl.style.left = Math.min(x, innerWidth - menuEl.offsetWidth - 8) + 'px'; menuEl.style.top = Math.min(y, innerHeight - menuEl.offsetHeight - 8) + 'px';
  const b = menuEl.querySelector('button'); if (b) b.focus();
}
const statusOf = id => (app.result ? app.result.features.find(r => r.id === id) : null);
export function moveFeature(i, j) {
  if (!editGate()) return false;
  if (!canMove(app.doc, i, j)) { toast('It cannot move there: a feature cannot come before what it uses', true); return false; }
  checkpoint();
  const [f] = app.doc.features.splice(i, 1);
  app.doc.features.splice(j, 0, f);
  changed();
  return true;
}
export function deleteFeature(i) {
  const f = app.doc.features[i];
  if (!f || !editGate()) return;
  checkpoint();
  app.doc.features.splice(i, 1);
  if (app.doc.rollback !== null && i < app.doc.rollback) app.doc.rollback--;
  if (app.doc.rollback !== null && app.doc.rollback >= app.doc.features.length) app.doc.rollback = null;
  changed();
  toast('Deleted “' + f.name + '”. Undo brings it back; features that used it now show why they fail.');
}
export function setRollback(n) {
  if (!editGate()) { renderPanel(); return; }
  checkpoint();
  app.doc.rollback = n >= app.doc.features.length ? null : Math.max(0, n);
  changed();
}
function renameFeature(i) {
  if (!editGate()) return;
  const f = app.doc.features[i], row = document.querySelector('.cad-frow-f[data-i="' + i + '"] .nm');
  if (!row) return;
  const inp = h('input', { type: 'text', value: f.name, class: 'cad-rename', 'aria-label': 'New name' });
  row.replaceWith(inp); inp.focus(); inp.select();
  // (once: the list drawn again takes the box away, which is a blur of it too)
  let over = false;
  const done = ok => { if (over) return; over = true; const v = inp.value.trim(); if (ok && v && v !== f.name) { checkpoint(); f.name = v; changed(); } else renderPanel(); };
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
  inp.addEventListener('blur', () => done(true));
}
function featureMenu(i, x, y) {
  const f = app.doc.features[i], n = appliedCount(app.doc);
  const all = app.doc.features, wants = g => '“' + g.name + '”', on2 = i < n && !f.suppressed;
  const sk = f.type === 'sketch' ? null : [f.sketch, ...(f.sections || []).map(s => s.sketch)].map(id => app.doc.features.findIndex(s => s.id === id && s.type === 'sketch')).find(k => k >= 0);
  rowMenu(x, y, [['Edit…', () => editFeature(i)], sk !== null && sk !== undefined ? ['Edit its sketch', () => editFeature(sk)] : null,
    f.type === 'plane' ? ['Sketch on it', () => { app.sel = []; emit('sel'); openFeature('sketch', { plane: { feature: f.id } }); }, on2, f.suppressed ? 'It is suppressed' : 'The list is rolled back to before it'] : null, ['Rename', () => renameFeature(i)],
    [f.suppressed ? 'Unsuppress' : 'Suppress', () => { if (!editGate()) return; checkpoint(); if (f.suppressed) delete f.suppressed; else f.suppressed = true; changed(); }, true, '', null, f.suppressed ? 'Takes this step up again: the model is made with it.' : 'Leaves this step out of the model for now. It stays in the list, and Unsuppress takes it up again.'],
    f.type === 'sketch' || f.type === 'plane' ? [f.hide ? 'Show' : 'Hide', () => { checkpoint(); if (f.hide) delete f.hide; else f.hide = true; changed(); }] : null,
    'sep', ['Roll to here', () => setRollback(i + 1), i + 1 !== n, 'The model is made up to here already', null, 'Shows the model as it was after this step. The steps below it wait, and come back when the orange bar is dragged down again.'],
    ['Move up', () => moveFeature(i, i - 1), canMove(app.doc, i, i - 1), i ? 'It uses ' + wants(all[i - 1]) + ', above it' : 'It is the first already'],
    ['Move down', () => moveFeature(i, i + 1), canMove(app.doc, i, i + 1), i + 1 < all.length ? wants(all[i + 1]) + ', below it, uses it' : 'It is the last already'],
    'sep', ['Delete', () => deleteFeature(i)]]);
}
/* ---------- the eye on each row ---------- */
const eyeBtn = (off, what, fn) => h('button', { type: 'button', class: 'cad-eye' + (off ? ' off' : ''), 'data-icon': off ? 'eyeoff' : 'eye', 'aria-pressed': String(!off), title: (off ? 'Show ' : 'Hide ') + what, 'aria-label': (off ? 'Show ' : 'Hide ') + what, onclick: e => { e.stopPropagation(); fn(); } });
/* the origin's and the standard planes' own menu */
const stdMenu = (e, k, name) => { e.preventDefault(); if (app.sketch || app.editing) return; const off = (app.doc.hide || {})[k]; rowMenu(e.clientX, e.clientY, [k === 'origin' ? null : ['Sketch on it', () => { app.sel = []; emit('sel'); openFeature('sketch', { plane: { std: k } }); }], [off ? 'Show ' + name : 'Hide ' + name, () => toggleStd(k)]]); };
function toggleStd(k) { checkpoint(); const hd = app.doc.hide || (app.doc.hide = {}); if (hd[k]) delete hd[k]; else hd[k] = true; changed(); }
/* the parts a feature made that are still there (what its eye shows and hides) */
function madeParts(f) { const st = statusOf(f.id), made = st && st.info && st.info.made || [], have = new Set((app.result ? app.result.parts : []).map(p => p.id)); return made.filter(id => have.has(id)); }
const isHidden = f => (f.type === 'sketch' || f.type === 'plane' ? !!f.hide : (() => { const m = madeParts(f); return m.length ? m.every(id => (app.doc.parts[id] || {}).hidden) : !!f.suppressed; })());
export function toggleFeatureShown(i) {
  const f = app.doc.features[i];
  if (!f) return;
  // (showing and hiding is looking; a feature that can only be suppressed is changed by it)
  if (f.type !== 'sketch' && f.type !== 'plane' && !madeParts(f).length && !editGate()) return;
  checkpoint();
  if (f.type === 'sketch' || f.type === 'plane') { if (f.hide) delete f.hide; else f.hide = true; }
  else {
    const m = madeParts(f);
    if (m.length) { const hide = !m.every(id => (app.doc.parts[id] || {}).hidden); for (const id of m) { const p = app.doc.parts[id] || (app.doc.parts[id] = {}); if (hide) p.hidden = true; else delete p.hidden; } }
    else if (f.suppressed) delete f.suppressed; else f.suppressed = true;
  }
  changed();
}
/* ---------- the step that made what is selected ---------- */
/* the feature a face's name comes from (a face is named after the feature that made it: "<feature>.<shape>") */
const featOfName = nm => (nm ? String(nm).split('.')[0] : null);
/* the feature that made a selection: a face's, the later of an edge's two faces' (or a corner's faces'), a part's
   (named after the feature that made it), a plane's or a sketch region's own; null for the standard planes */
export function sourceOf(s) {
  if (!s) return null;
  if (s.kind === 'plane') return s.feature || null;
  if (s.kind === 'region') return s.sketch || null;
  const M = app.result && app.result.parts.find(p => p.id === s.part);
  const have = id => (id && app.doc.features.some(f => f.id === id) ? id : null);
  const latest = ids => { const at = ids.map(id => app.doc.features.findIndex(f => f.id === id)).filter(i => i >= 0); return at.length ? app.doc.features[Math.max(...at)].id : null; };
  if (M && s.kind === 'face') return have(featOfName(M.faceNames && M.faceNames[s.index]));
  if (M && s.kind === 'edge' && M.edgeFaces && M.edgeFaces[s.index]) return latest(M.edgeFaces[s.index].map(i => featOfName(M.faceNames[i])));
  if (M && s.kind === 'vertex' && M.edgeFaces && M.verts) {
    // (a corner: the faces of the edges that end there, found by their meshes' ends)
    const v = [M.verts[3 * s.index], M.verts[3 * s.index + 1], M.verts[3 * s.index + 2]], ids = [];
    for (let j = 0; j < M.edgeGroups.length / 2; j++) { const st = M.edgeGroups[2 * j], c = M.edgeGroups[2 * j + 1]; if (!c) continue; for (const k of [st * 6, (st + c - 1) * 6 + 3]) if (Math.hypot(M.seg[k] - v[0], M.seg[k + 1] - v[1], M.seg[k + 2] - v[2]) < 1e-4) for (const i of M.edgeFaces[j] || []) ids.push(featOfName(M.faceNames[i])); }
    return latest(ids);
  }
  if (s.part) return have(String(s.part).split(/[.']/)[0]);
  return null;
}
/* the rows of the steps that made what is selected marked, and the first of them brought into view */
function markSources() {
  const ids = new Set(app.sketch || app.asm || app.drw ? [] : app.sel.map(sourceOf).filter(Boolean));
  let first = null;
  for (const r of document.querySelectorAll('#featureList .cad-frow-f[data-id]')) { const on = ids.has(r.dataset.id); r.classList.toggle('source', on); if (on && !first) first = r; }
  if (first) first.scrollIntoView({ block: 'nearest' });
}
/* what kind of hole a Hole is, after its name (a plain one says nothing): the words, and its tip */
const HOLE_NOTE = { tapped: f => [f.size + ' tapped', 'Tapped ' + f.size], clear: f => [f.size + ' clearance', 'Clearance for an ' + f.size + ' screw'], cbore: f => ['counterbore', 'Counterbored: ' + f.cbDia + ' across, ' + f.cbDepth + ' deep'], csink: f => ['countersink', 'Countersunk: ' + f.csDia + ' across'] };
/* ---------- the feature list ---------- */
export function renderPanel() {
  const list = document.getElementById('featureList');
  if (!list) return;
  const doc = app.doc, n = app.sketch ? app.sketch.at : appliedCount(doc), rows = [];
  const wantsFeatures = fieldWants() === 'features';
  const hid = doc.hide || {};
  const planeRow = (k, name) => h('li', { class: 'cad-frow-p' + (hid[k] ? ' hid' : '') + (app.sel.some(s => s.kind === 'plane' && s.std === k) ? ' picked' : ''), 'data-plane': k, title: 'Double-click to sketch on it', oncontextmenu: e => stdMenu(e, k, 'the ' + name + ' plane'), ondblclick: e => { if (e.target.closest('button') || app.sketch || app.editing) return; app.sel = []; emit('sel'); openFeature('sketch', { plane: { std: k } }); }, onclick: () => { const p = { kind: 'plane', std: k, name }; if (fieldWants() === 'plane') fieldPick(p); else { app.sel = [p]; emit('sel'); } } }, h('span', { class: 'ic2', 'data-icon': 'plane' }), h('span', { class: 'nm' }, name), eyeBtn(hid[k], 'the ' + name + ' plane', () => toggleStd(k)));
  rows.push(h('li', { class: 'cad-frow-p origin' + (hid.origin ? ' hid' : ''), 'data-plane': 'origin', oncontextmenu: e => stdMenu(e, 'origin', 'the origin') }, h('span', { class: 'ic2', 'data-icon': 'cube' }), h('span', { class: 'nm' }, 'Origin'), eyeBtn(hid.origin, 'the origin', () => toggleStd('origin'))),
    planeRow('top', 'Top'), planeRow('front', 'Front'), planeRow('right', 'Right'));
  const bar = () => h('li', { class: 'cad-rollbar', id: 'rollbar', draggable: 'false', title: 'The rollback bar: drag it to see the model as it was there; new features go in at it', role: 'separator', 'aria-label': 'Rollback bar' });
  doc.features.forEach((f, i) => {
    if (i === n) rows.push(bar());
    const st = statusOf(f.id), err = st && st.ok === false, skip = st && st.ok && st.info && st.info.skipped ? st.info.skipped : 0, warn = (st && st.ok && st.info && st.info.warn) || '', rolled = i >= n, editing = (app.editing && !app.editing.isNew && app.editing.at === i) || (app.sketch && !app.sketch.isNew && app.sketch.at === i);
    const chosen = wantsFeatures && app.editing.f.items.includes(f.id);
    const solid = f.type !== 'sketch' && f.type !== 'plane', off = isHidden(f), parts = solid ? madeParts(f) : [];
    const li = h('li', { class: 'cad-frow-f' + (err ? ' err' : '') + (rolled ? ' rolled' : '') + (f.suppressed ? ' supp' : '') + (editing ? ' editing' : '') + (chosen ? ' chosen' : '') + (off && !f.suppressed ? ' hid' : '') + (app.picked === f.id ? ' picked' : ''), 'data-i': String(i), 'data-id': f.id, draggable: 'true', tabindex: '0',
      title: err ? featureLabel(f.type) + ' failed: ' + st.error : featureLabel(f.type) + (f.suppressed ? ' (suppressed)' : rolled ? ' (after the rollback bar)' : skip ? ': ' + skip + (skip === 1 ? ' edge does' : ' edges do') + ' not fit this size and ' + (skip === 1 ? 'is' : 'are') + ' left square' : warn ? ': ' + warn : '') },
    h('span', { class: 'ic2', 'data-icon': ICON_OF[f.type] || 'cube' }), h('span', { class: 'nm' }, f.name), f.type === 'hole' && HOLE_NOTE[f.kind] ? h('span', { class: 'cad-fthread', title: HOLE_NOTE[f.kind](f)[1] }, HOLE_NOTE[f.kind](f)[0]) : null, skip ? h('span', { class: 'cad-fwarn', 'aria-label': skip + ' edges left square' }, '⚠ ' + skip) : warn ? h('span', { class: 'cad-fwarn', role: 'img', 'aria-label': warn }, '⚠') : null,
    eyeBtn(off, !solid ? f.name : parts.length ? (parts.length === 1 ? 'the part ' : 'the parts ') + f.name + ' made' : f.name + ' (suppress it: the model without it)', () => toggleFeatureShown(i)),
    h('button', { type: 'button', class: 'cad-more', 'aria-label': 'More for ' + f.name, title: 'More', onclick: e => { e.stopPropagation(); const r = e.target.getBoundingClientRect(); featureMenu(i, r.left, r.bottom + 2); } }, '⋯'),
    err ? h('span', { class: 'cad-ferr' }, st.error) : null);
    // (while the open panel is asking for features a click is an answer to it, and the second of a double-click nothing more:
    // it neither takes the feature out again nor opens it in place of the panel)
    li.addEventListener('dblclick', () => { if (fieldWants() !== 'features') editFeature(i); });
    li.addEventListener('click', e => { if (wantsFeatures) { if (e.detail < 2) fieldPick({ kind: 'feature', feature: f.id }); return; } if (f.type === 'sketch' && SKETCH_BOXES.includes(fieldWants()) && !e.target.closest('button, input')) { fieldPick({ kind: 'sketch', sketch: f.id }); return; } if (f.type === 'plane' && fieldWants() === 'plane' && !e.target.closest('button, input')) { if (i < app.editing.at) fieldPick({ kind: 'plane', feature: f.id, name: f.name }); return; } if (e.target.closest('button, input') || app.sketch || app.editing) return; app.picked = app.picked === f.id ? null : f.id; emit('picked'); });
    li.addEventListener('keydown', e => { if (e.key === 'Enter') editFeature(i); if (e.key === 'Delete') deleteFeature(i); });
    li.addEventListener('contextmenu', e => { e.preventDefault(); featureMenu(i, e.clientX, e.clientY); });
    li.addEventListener('dragstart', e => { e.dataTransfer.setData('text/x-jekcad-feature', String(i)); e.dataTransfer.effectAllowed = 'move'; });
    li.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('text/x-jekcad-feature')) { e.preventDefault(); li.classList.add('dropat'); } });
    li.addEventListener('dragleave', () => li.classList.remove('dropat'));
    li.addEventListener('drop', e => { e.preventDefault(); li.classList.remove('dropat'); const from = +e.dataTransfer.getData('text/x-jekcad-feature'); if (Number.isInteger(from) && from !== i) moveFeature(from, i); });
    rows.push(li);
  });
  if (n >= doc.features.length) rows.push(bar());
  if (!doc.features.length) {
    const out = !!acctWhy('make a part');
    rows.push(h('li', { class: 'cad-empty' }, out ? 'Nothing here yet. Making a part needs a free account: sign in, then start with Sketch. Looking at an example needs no account.' : 'No features yet. Start with Sketch: click a plane, draw, dimension, finish; then Extrude.',
      app.editing || app.sketch ? null : h('span', { class: 'cad-emptydo' }, out ? h('button', { type: 'button', class: 'rt-btn', onclick: () => editGate() }, 'Sign in') : null, h('button', { type: 'button', class: 'rt-btn', id: 'emptyExample', onclick: () => emit('example') }, 'Open an example'))));
  }
  list.replaceChildren(...rows);
  markSources();
  wireRollbar(list);
  renderParts();
  emit('icons', list);
}
/* the bar dragged: it settles between the rows it is dropped between */
function wireRollbar(list) {
  const bar = document.getElementById('rollbar');
  if (!bar) return;
  bar.addEventListener('pointerdown', e => {
    e.preventDefault();
    bar.setPointerCapture(e.pointerId); bar.classList.add('drag');
    const rows = [...list.querySelectorAll('.cad-frow-f')];
    const at = y => { let k = 0; for (const r of rows) { const b = r.getBoundingClientRect(); if (y > b.top + b.height / 2) k = +r.dataset.i + 1; } return k; };
    const move = ev => { const k = at(ev.clientY); for (const r of rows) r.classList.toggle('rolled', +r.dataset.i >= k); };
    const up = ev => { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.classList.remove('drag'); const k = at(ev.clientY); if (k !== appliedCount(app.doc)) setRollback(k); else renderPanel(); };
    bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up);
  });
}
/* a whole part taken away: a Delete part feature added where the list ends (the bar), so it can be undone,
   suppressed or rolled before like any other; the part's colour and name are kept in case it comes back */
export function deletePart(id, name) {
  if (!editGate() || app.sketch || app.editing) return false;
  checkpoint();
  const at = appliedCount(app.doc), f = newFeature(app.doc, 'delete', { targets: [id] });
  if (name) f.name = 'Delete ' + name;
  app.doc.features.splice(at, 0, f);
  if (app.doc.rollback !== null) app.doc.rollback = Math.min(app.doc.features.length, app.doc.rollback + 1);
  app.sel = app.sel.filter(s => s.part !== id); emit('sel');
  changed();
  toast('Deleted ' + (name || 'the part') + ': a “' + f.name + '” feature in the list. Undo, or delete that feature, brings it back.');
  return true;
}
/* ---------- the parts list ---------- */
function renamePart(id) {
  const i = app.result.parts.findIndex(p => p.id === id), nm = document.querySelector('.cad-part[data-part="' + id + '"] .nm');
  if (i < 0 || !nm || !editGate()) return;
  const was = partLook(app.doc, id, i).name, inp = h('input', { type: 'text', value: was, class: 'cad-rename', 'aria-label': 'Part name' });
  nm.replaceWith(inp); inp.focus(); inp.select();
  let over = false;
  const done = ok => { if (over) return; over = true; const v = inp.value.trim(); if (ok && v && v !== was) setPartLook(id, 'name', v); else renderParts(); };
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
  inp.addEventListener('blur', () => done(true));
}
function partMenu(p, name, x, y) {
  rowMenu(x, y, [['Rename', () => renamePart(p.id)], ['Colour…', () => { const c = document.querySelector('.cad-part[data-part="' + p.id + '"] input[type="color"]'); if (c) c.click(); }], ['Volume and mass', () => { measureWide = true; app.sel = [{ part: p.id, kind: 'part' }]; emit('sel'); }],
    'sep', ['Export as STEP', () => emit('exportPart', { id: p.id, fmt: 'step' }), true, '', 'export STEP files'], ['Export as STL', () => emit('exportPart', { id: p.id, fmt: 'stl' }), true, '', 'export STL files'], 'sep', ['Delete part', () => deletePart(p.id, name)]]);
}
/* (only the mark changes when the selection does: a row made again under the first click of a double-click would never
   get the double-click, which renames the part) */
function partsMarked() { for (const r of document.querySelectorAll('.cad-part')) r.classList.toggle('sel', app.sel.some(s => s.kind === 'part' && s.part === r.dataset.part)); }
function renderParts() {
  const box = document.getElementById('partsList');
  if (!box) return;
  const parts = app.result ? app.result.parts : [];
  document.getElementById('partsCount').textContent = '(' + parts.length + ')' + beforeWords();
  // (the keyboard on a part's material stays there as the rows are made again)
  const on2 = document.activeElement && document.activeElement.closest('.cad-matbtn') && document.activeElement.closest('.cad-part'), held = on2 && box.contains(on2) ? on2.dataset.part : null;
  box.replaceChildren(...parts.map((p, i) => {
    const look = partLook(app.doc, p.id, i), sel = app.sel.some(s => s.kind === 'part' && s.part === p.id);
    const why = acctWhy('change a Part Studio'), tip = says => says + (why ? '. ' + why : '');
    const colour = h('input', { type: 'color', value: look.colour, 'aria-label': 'Colour of ' + look.name, title: tip('Colour'), onclick: e => { if (!editGate()) e.preventDefault(); }, oninput: e => colourTried(p.id, e.target, look.colour), onchange: e => { colourOver(); setPartLook(p.id, 'colour', e.target.value); } });
    const mat = h('button', { type: 'button', class: 'cad-matbtn', 'aria-haspopup': 'listbox', 'aria-label': 'Material of ' + look.name + ': ' + (look.material || 'none'), title: tip('Material (its density gives the mass)'), onclick: () => { if (editGate()) materialList(p.id, look.material); } }, h('span', { class: 'mt' }, look.material || 'No material'));
    mat.classList.toggle('rt-acctneed', !!why); colour.classList.toggle('need', !!why);
    const name = h('span', { class: 'nm', title: 'Double-click to rename' }, look.name);
    name.addEventListener('dblclick', e => { e.stopPropagation(); renamePart(p.id); });
    const li = h('li', { class: 'cad-part' + (sel ? ' sel' : '') + (look.hidden ? ' hid' : ''), 'data-part': p.id },
      colour, name,
      eyeBtn(look.hidden, look.name, () => setPartLook(p.id, 'hidden', look.hidden ? null : true)),
      h('button', { type: 'button', class: 'cad-more', 'aria-label': 'More for ' + look.name, onclick: e => { e.stopPropagation(); const r = e.target.getBoundingClientRect(); partMenu(p, look.name, r.left, r.bottom + 2); } }, '⋯'),
      h('div', { class: 'cad-partmat' }, mat));
    // (not from its colour, its material list or its buttons: choosing the part redraws the row, which would shut the list)
    li.addEventListener('click', e => { if (e.target.closest('select, input, button')) return; const pk = { part: p.id, kind: 'part' }; if (fieldWants() === 'parts') { fieldPick(pk); return; } if (e.ctrlKey || e.shiftKey || e.metaKey) { const k = app.sel.findIndex(s => s.kind === 'part' && s.part === p.id); if (k >= 0) app.sel.splice(k, 1); else app.sel.push(pk); } else app.sel = [pk]; emit('sel'); });
    li.addEventListener('contextmenu', e => { e.preventDefault(); partMenu(p, look.name, e.clientX, e.clientY); });
    return li;
  }));
  emit('icons', box);
  const back = held && [...box.children].find(r => r.dataset.part === held);
  if (back) back.querySelector('.cad-matbtn').focus();
}
/* a colour being tried in the browser's picker: on the part at once, and in the document only when the picker is closed on
   it. Closed without one, the swatch has the old colour again, and so has the part: looked at when the pointer is back */
let colourLook = null;
function colourOver() { if (colourLook) window.removeEventListener('pointermove', colourLook, true); colourLook = null; }
function colourTried(id, inp, was) {
  tintPart(id, inp.value); colourOver();
  colourLook = () => { tintPart(id, inp.isConnected ? inp.value : partLook(app.doc, id, app.result.parts.findIndex(p => p.id === id)).colour); if (!inp.isConnected || inp.value === was) colourOver(); };
  window.addEventListener('pointermove', colourLook, true);
}
/* the materials, in a list of the page's own: all of them at once in two columns, as a browser's list that is longer than
   the room for it moves under the pointer. The arrows, Home, End and a first letter go about in it; Enter takes one, Escape
   none, and the keyboard goes back to the button */
function materialList(id, now) {
  const btn = () => document.querySelector('.cad-part[data-part="' + id + '"] .cad-matbtn'), at = btn().getBoundingClientRect();
  const over = () => { closeRowMenu(); const b = btn(); if (b) b.focus(); }, take = m => { over(); if (m !== now) { setPartLook(id, 'material', m); const b = btn(); if (b) b.focus(); } };
  const row = (m, d) => h('button', { type: 'button', role: 'option', tabindex: '-1', 'aria-selected': String(m === now), 'data-material': m, onclick: () => take(m) }, h('span', { class: 'nm' }, m || 'No material'), d ? h('span', { class: 'k' }, d.toFixed(2)) : null);
  const group = ([name, a, b]) => h('div', { role: 'group', 'aria-label': name }, h('span', { class: 'cad-mathead' }, name, h('span', { class: 'k' }, 'g/cm³')), ...MATERIALS.slice(a, b).map(([m, d]) => row(m, d)));
  closeRowMenu();
  menuEl = h('div', { class: 'rt-menu rt-imenu cad-rowmenu cad-matlist', role: 'listbox', 'aria-label': 'Material' }, h('div', null, row(''), group(MATERIAL_GROUPS[0])), h('div', null, ...MATERIAL_GROUPS.slice(1).map(group)));
  document.body.append(menuEl);
  menuEl.style.left = Math.max(8, Math.min(at.left, innerWidth - menuEl.offsetWidth - 8)) + 'px';
  menuEl.style.top = Math.max(8, at.bottom + menuEl.offsetHeight + 10 < innerHeight ? at.bottom + 2 : Math.min(at.top - menuEl.offsetHeight - 2, innerHeight - menuEl.offsetHeight - 8)) + 'px';
  const all = [...menuEl.querySelectorAll('[role="option"]')], first = menuEl.firstChild.querySelectorAll('[role="option"]').length;
  menuEl.addEventListener('keydown', e => {
    const i = all.indexOf(document.activeElement), n = all.length, side = i < first, go = { ArrowDown: (i + 1) % n, ArrowUp: (i + n - 1) % n, Home: 0, End: n - 1, ArrowRight: side ? Math.min(n - 1, first + i) : i, ArrowLeft: side ? i : Math.min(first - 1, i - first) }[e.key];
    let to = go;
    if (e.key === 'Escape' || e.key === 'Tab') over(); else if (e.key.length === 1 && /\S/.test(e.key)) { to = [...all.slice(i + 1), ...all.slice(0, i + 1)].map(b => all.indexOf(b)).find(k => all[k].textContent.toLowerCase().startsWith(e.key.toLowerCase())); } else if (go === undefined) return;
    e.preventDefault(); e.stopPropagation();
    if (to !== undefined) all[to].focus();
  });
  (all.find(b => b.dataset.material === now) || all[0]).focus();
}
/* while a feature's dialog is open the model is the one before it: said beside what is counted and measured */
const beforeWords = () => (app.editing && !app.editing.sketchPlane && !app.asm ? ' before ' + app.editing.f.name : '');
/* ---------- measure: what the selection measures, in the view's corner ---------- */
let measureSeq = 0;
async function measureShown() {
  const box = document.getElementById('measure');
  if (!box) return;
  const picks = app.sel.filter(s => s.part && (s.kind === 'part' || s.kind === 'face' || s.kind === 'edge' || s.kind === 'vertex')).slice(0, 40);
  // (first: with nothing chosen any more, a measurement still on its way is not to show the box again)
  const seq = ++measureSeq;
  if (!picks.length || app.sketch) { box.hidden = true; return; }
  let m;
  // (in an assembly each pick is measured where its part is shown: with a mate being made, where that would put it)
  try { m = app.asm ? await kernelAsk('asmMeasure', { picks: picks.map(s => Object.assign({}, asmItems([s.part], false, asmShown())[0], { kind: s.kind, index: s.index, name: shownName(s.part) })) }) : await kernelAsk('measure', { picks, doc: app.doc }); } catch (err) { box.hidden = true; return; }
  if (seq !== measureSeq) return;
  // the readout: a tab at the foot of the view with the one value most likely wanted (between two parallel faces,
  // how far apart), opened to every value; a value clicked is copied
  // (a threaded face says so: its thread from the part's list of them)
  if (!app.asm) m.items.forEach((it, k) => { const s = picks[k]; if (it.kind === 'face' && s && s.kind === 'face') { const part = app.result && app.result.parts.find(x => x.id === s.part), t = part && (part.threads || []).find(x => x.face === s.index); if (t) it.thread = t; } });
  const R = measureReadout(m);
  if (!R) { box.hidden = true; return; }
  const open = measureOpen();
  const copy = (v, el) => { if (v === undefined || v === null || !navigator.clipboard) return; navigator.clipboard.writeText(String(+(+v).toFixed(6))).then(() => { el.classList.add('copied'); setTimeout(() => el.classList.remove('copied'), 700); }, () => {}); };
  const body = h('dl', { id: 'measureRows' }, ...R.rows.flatMap(r => (r.length === 1 ? [h('dt', { class: 'grp' }, r[0]), h('dd', { class: 'grp' })] : [h('dt', null, r[0]), h('dd', Object.assign({ onclick: e => copy(r[2], e.currentTarget) }, r[2] !== undefined && r[2] !== null ? { title: 'Click to copy', class: 'num' } : {}), r[1])])));
  body.hidden = !open;
  const tab = h('button', { type: 'button', class: 'cad-mtab', id: 'measureTab', 'aria-expanded': String(open), 'aria-controls': 'measureRows', title: open ? 'Hide the other measurements' : 'Show every measurement of the selection' },
    h('span', { class: 'k' }, R.head[0] + beforeWords()), h('span', { class: 'v' }, R.head[1]), h('span', { class: 'car', 'aria-hidden': 'true' }, open ? '▾' : '▴'));
  tab.addEventListener('click', () => { try { if (measureOpen()) localStorage.setItem(MEASURE_KEY, 'shut'); else localStorage.removeItem(MEASURE_KEY); } catch (err) { /* this visit */ } measureWide = !open; measureShown(); });
  box.replaceChildren(body, tab);
  box.hidden = false;
}
const MEASURE_KEY = 'jekcad-measure';
let measureWide = null;
const measureOpen = () => { if (measureWide !== null) return measureWide; try { return localStorage.getItem(MEASURE_KEY) !== 'shut'; } catch (err) { return true; } };
export function wirePanel() {
  on('model', renderPanel); on('doc', renderPanel); on('history', renderPanel); on('editing', renderPanel); on('sketch', renderPanel);
  on('sel', () => { partsMarked(); measureShown(); markSources(); for (const r of document.querySelectorAll('.cad-frow-p[data-plane]')) r.classList.toggle('picked', app.sel.some(s => s.kind === 'plane' && s.std === r.dataset.plane)); }); on('model', measureShown);
  // (only the mark changes: the rows are not made again, or the second click of a double-click would land on a new row
  // and the double-click, which edits the feature, would never come)
  on('picked', () => { for (const r of document.querySelectorAll('.cad-frow-f')) r.classList.toggle('picked', r.dataset.id === app.picked); });
  document.addEventListener('pointerdown', e => { if (menuEl && !menuEl.contains(e.target)) closeRowMenu(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeRowMenu(); });
}
