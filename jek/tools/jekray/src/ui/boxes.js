import { bxAttach, bxCapture, bxClone, bxId, bxMembers, bxOuterPorts, bxOverrides, bxOwner, bxPlace, bxRefresh, bxRotation, bxSync } from '../core/boxes.js';
import { frame, toWorld } from '../core/mask.js';
import { mateSpread } from '../core/mates.js';
import { hooks } from '../core/hooks.js';
import { V, project, selectOne, setHistory, setFuture } from '../state/project.js';
import { loadProject, serialize } from '../state/elements.js';
import { portsOf, portWorld, portName } from '../engines/fibre.js';
import { bxCanUse, bxRequire, bxWorkspaces, bxList, bxGet, bxCreate, bxUpdate, bxDelete, bxPreview } from '../io/boxes-store.js';
import { account } from '../io/account.js';
import { cloudLink, cloudPush } from '../io/cloud.js';
import { cloud, PAGE_MODE } from '../core/constants.js';
import { changed, fitView, rotateEls, toast } from './actions.js';
import { checkpoint, renderBenchTabs } from './tabs.js';
import { panelInto, renderPanel } from './panel.js';
import { bodyOutline, selection, setSelection, sx, sy, worldBox, symbolCanvas } from './render.js';
import { h } from './dom.js';
import { nameInput } from './tours.js';

/* Cloud box UI. The templates and the individual experiments have separate identities. */
let boxDraft = null, boxPartChoice = null, boxNestedPanel = false, boxPollTimer = null;
let boxApplying = false, boxChannel = null, boxToolbar = null, boxLoadedTimer = null;
const boxTask = fn => Promise.resolve().then(fn).catch(err => { console.error('[Box]', err); toast(err.message || String(err)); });
const boxButton = (text, fn, id) => h('button', { type: 'button', class: 'rt-btn', id, onclick: () => boxTask(fn) }, text);
const boxPorts = e => portsOf(e).map(p => ({ elec: p.elec || '', chip: !!p.chip }));
const boxActive = () => project ? (project.boxes || []).filter(b => bxMembers(project, b).length) : [];
const boxOf = el => !boxDraft && project && el ? bxOwner(project, el) : null;
const boxCovered = b => !!b.collapsed && !selection().some(e => Object.values(b.map).includes(e.id));
function boxSetCover(b) { checkpoint(); b.collapsed = !b.collapsed; changed(true); }
function boxRotate(b, value) {
  bxRequire();
  const target = Number(value); if (!Number.isFinite(target)) throw new Error('Enter a valid rotation in degrees.');
  const members = bxMembers(project, b); setSelection(members.filter(e => !e.suppressed));
  rotateEls(members, target - bxRotation(project, b));
}
function boxAskRotation(b) { const value = prompt('Box rotation (degrees)', String(+bxRotation(project, b).toFixed(3))); if (value !== null && value.trim()) boxRotate(b, value); }
// One selected box gets a fixed-size grip outside its frame, in either Cover or Uncover mode.
function boxTurnGrip() {
  if (!bxCanUse()) return null;
  const picked = selection(), b = picked[0] && boxOf(picked[0]);
  if (!b || picked.some(e => boxOf(e) !== b) || !picked.some(e => e.bench === project.tab)) return null;
  const members = bxMembers(project, b), body = mateSpread(members);
  if (body.some(e => e.locked)) return null;
  const r = boxFrame(b), top = r.world((r.x0+r.x1)/2, r.y1), grip = r.world((r.x0+r.x1)/2, r.y1+32/V().scale);
  const cx = sx(body.reduce((n,e)=>n+e.x,0)/body.length), cy = sy(body.reduce((n,e)=>n+e.y,0)/body.length);
  return { b, members, cx, cy, x: sx(grip.x), y: sy(grip.y), ax: sx(top.x), ay: sy(top.y) };
}
function boxTurnDraw(ctx) {
  const g = boxTurnGrip(); if (!g) return;
  ctx.save(); ctx.strokeStyle = '#1688bd'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(g.ax,g.ay); ctx.lineTo(g.x,g.y); ctx.stroke();
  ctx.beginPath(); ctx.arc(g.x,g.y,11,0,Math.PI*2); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(g.x,g.y,6,0.4,Math.PI*1.85); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(g.x+6,g.y-5); ctx.lineTo(g.x+7,g.y+1); ctx.lineTo(g.x+1,g.y-1); ctx.stroke();
  ctx.fillStyle = '#1688bd'; ctx.font = '11px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('Rotate Box',g.x,g.y-18); ctx.restore();
}
function boxTurnAt(px,py) {
  const g = boxTurnGrip(); if (!g || Math.hypot(px-g.x,py-g.y)>14) return null;
  return { begin() {
    setSelection(g.members.filter(e=>!e.suppressed));
    const start = Math.atan2(g.cy-py,px-g.cx)*180/Math.PI, initial = bxRotation(project,g.b);
    let previous = start, accumulated = 0;
    return { move(x,y,shift) {
      if (Math.hypot(x-g.cx,y-g.cy)<4) return; // At the pivot the mouse has no well-defined angle.
      const next = Math.atan2(g.cy-y,x-g.cx)*180/Math.PI;
      accumulated += ((next-previous+540)%360)-180; previous = next;
      const target = shift ? Math.round((initial+accumulated)/15)*15 : Math.round((initial+accumulated)*10)/10;
      const delta = ((target-bxRotation(project,g.b)+540)%360+360)%360-180;
      if (Math.abs(delta)>1e-8) rotateEls(g.members,delta,false);
    } };
  } };
}
// Bounds in the box's rotating frame, so its cover and exposed ports turn with its real components.
function boxFrame(b) {
  const a = bxRotation(project, b), c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180);
  const local = (x, y) => [c * x + s * y, -s * x + c * y], world = (u, v) => ({ x: c * u - s * v, y: s * u + c * v });
  const points = bxMembers(project, b).flatMap(e => {
    const f = frame(e), outline = bodyOutline(e).map(p => toWorld(f, ...p));
    return outline.concat(portsOf(e).map((_, i) => { const p = portWorld(e, i); return [p.x, p.y]; })).map(p => local(...p));
  }).filter(p => p.every(Number.isFinite));
  const x0 = Math.min(...points.map(p => p[0])) - 7, x1 = Math.max(...points.map(p => p[0])) + 7;
  const y0 = Math.min(...points.map(p => p[1])) - 7, y1 = Math.max(...points.map(p => p[1])) + 13;
  return { a, c, s, x0, x1, y0, y1, local, world, corners: [[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(p => world(...p)) };
}
function boxBounds(b) {
  const rects = bxMembers(project, b).map(worldBox);
  return { x0: Math.min(...rects.map(r => r.x0)) - 7, x1: Math.max(...rects.map(r => r.x1)) + 7,
    y0: Math.min(...rects.map(r => r.y0)) - 7, y1: Math.max(...rects.map(r => r.y1)) + 13 };
}
function boxPortMap(b) {
  const r = boxFrame(b), ps = bxOuterPorts(project, b, portsOf), left = [], right = [];
  for (const p of ps) { const w = portWorld(p.element, p.port); (r.c * w.dx + r.s * w.dy < 0 ? left : right).push(p); }
  return [left, right].flatMap((side, k) => side.map((p, i) => ({ ...p, ...r.world(k ? r.x1 : r.x0,
    r.y1 - 10 - (i + 1) * (r.y1 - r.y0 - 10) / (side.length + 1)), dx: (k ? 1 : -1) * r.c, dy: (k ? 1 : -1) * r.s, side: k })));
}
function boxPortProxy(e, i) { const b = boxOf(e); return b && boxCovered(b) ? boxPortMap(b).find(p => p.element.id === e.id && p.port === i) || null : null; }
function boxInternalWire(f) { const a = boxOf(f.a[0]), b = boxOf(f.b[0]); return a && a === b && boxCovered(a); }
function boxDraw(ctx) {
  if (boxDraft) return;
  for (const b of boxActive()) {
    const members = bxMembers(project, b).filter(e => !e.suppressed); if (!members.some(e => e.bench === project.tab)) continue;
    const r = boxFrame(b), covered = boxCovered(b), selected = selection().some(e => members.includes(e));
    ctx.save(); ctx.fillStyle = '#000000'; ctx.strokeStyle = selected ? '#1688bd' : '#777777'; ctx.lineWidth = 1.5;
    ctx.beginPath(); r.corners.forEach((p, i) => i ? ctx.lineTo(sx(p.x), sy(p.y)) : ctx.moveTo(sx(p.x), sy(p.y))); ctx.closePath();
    if (covered) ctx.fill(); ctx.stroke();
    const title = r.world(r.x0, r.y1); ctx.save(); ctx.translate(sx(title.x), sy(title.y)); ctx.rotate(-r.a * Math.PI / 180);
    const text = b.name + '  ·  v' + b.revision + '  ·  ' + members.length + ' components'; ctx.font = '12px system-ui';
    ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, Math.min((r.x1-r.x0)*V().scale, ctx.measureText(text).width+14), 24);
    ctx.fillStyle = '#ffffff'; Object.getPrototypeOf(ctx).fillText.call(ctx, text, 7, 17); ctx.restore();
    if (covered) for (const p of boxPortMap(b)) { ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), 4, 0, Math.PI * 2); ctx.fillStyle = '#69d3fd'; ctx.fill(); ctx.font = '10px system-ui'; ctx.fillStyle = '#ffffff'; ctx.textAlign = p.side ? 'right' : 'left'; Object.getPrototypeOf(ctx).fillText.call(ctx, p.element.name + ': ' + portName(p.element, p.port), sx(p.x) + (p.side ? -8 : 8), sy(p.y) - 6); }
    ctx.restore();
  }
}
function boxHit(x, y) {
  if (boxDraft) return null;
  for (const b of boxActive().slice().reverse()) {
    const members = bxMembers(project, b).filter(e => !e.suppressed); if (!members.some(e => e.bench === project.tab)) continue;
    const r = boxFrame(b), [u, v] = r.local(x, y);
    if (u >= r.x0 && u <= r.x1 && v >= r.y0 && v <= r.y1 && (boxCovered(b) || v > r.y1 - Math.max(7, 24 / V().scale))) return members[0];
  }
  return null;
}
function boxDiagram(b) {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 290 190'); svg.setAttribute('class', 'bx-layout'); svg.setAttribute('aria-label', 'Box component layout');
  const members = bxMembers(project, b), r = boxBounds(b), scale = Math.min(230 / Math.max(1, r.x1 - r.x0), 125 / Math.max(1, r.y1 - r.y0));
  const xy = e => [145 + (e.x - (r.x0 + r.x1) / 2) * scale, 95 - (e.y - (r.y0 + r.y1) / 2) * scale];
  for (const f of project.fibres || []) {
    const a = members.find(e => e.id === f.a[0]), z = members.find(e => e.id === f.b[0]); if (!a || !z) continue;
    const [x1, y1] = xy(a), [x2, y2] = xy(z), line = document.createElementNS(ns, 'line');
    for (const [k, v] of Object.entries({ x1, y1, x2, y2, stroke: '#87b3d4' })) line.setAttribute(k, v); svg.append(line);
  }
  members.forEach((e, i) => {
    const [x, y] = xy(e), g = document.createElementNS(ns, 'g'), rect = document.createElementNS(ns, 'rect'), t = document.createElementNS(ns, 'text');
    g.setAttribute('role', 'button'); g.setAttribute('tabindex', '0'); g.setAttribute('aria-label', 'Edit ' + e.name);
    for (const [k, v] of Object.entries({ x: x - 12, y: y - 12, width: 24, height: 24, rx: 4, fill: e.id === boxPartChoice ? '#146d96' : '#29445d', stroke: '#80c9ee' })) rect.setAttribute(k, v);
    t.setAttribute('x', x); t.setAttribute('y', y + 4); t.setAttribute('text-anchor', 'middle'); t.setAttribute('fill', 'white'); t.setAttribute('font-size', '11'); t.textContent = i + 1;
    const choose = () => { boxPartChoice = e.id; renderPanel(); }; g.addEventListener('click', choose); g.addEventListener('keydown', ev => { if (ev.key === 'Enter') choose(); });
    const title = document.createElementNS(ns, 'title'); title.textContent = e.name + ' (' + e.type + ')';
    const icon = document.createElementNS(ns, 'image'), bounds = worldBox(e), half = Math.max(12, (bounds.x1 - bounds.x0) / 2, (bounds.y1 - bounds.y0) / 2);
    icon.setAttribute('href', symbolCanvas(e, half, half, 3).toDataURL()); icon.setAttribute('x', x - 10); icon.setAttribute('y', y - 10); icon.setAttribute('width', '20'); icon.setAttribute('height', '20');
    t.setAttribute('y', y + 26); t.setAttribute('font-size', '8'); t.setAttribute('pointer-events','none'); t.textContent = (i + 1) + '. ' + e.name.slice(0, 15);
    g.append(rect, icon, t, title); svg.append(g);
  });
  return svg;
}
function boxPanel(root, el) {
  if (boxNestedPanel || boxDraft || !el) return false;
  const b = boxOf(el); if (!b) return false;
  if (!bxCanUse()) { root.append(h('h3', {}, b.name), h('p', {}, 'Cloud box editing needs JEKrayPro. This experiment keeps its existing components.'), boxDiagram(b)); return true; }
  const members = bxMembers(project, b), chosen = members.find(e => e.id === boxPartChoice) || members[0]; boxPartChoice = chosen.id;
  root.append(h('h3', {}, b.name), h('p', { class: 'bx-note' }, 'Box instance · Template v' + b.revision + '. Changes below apply only to this experiment.'),
    h('p', { id: 'boxOverrideStatus', class: 'bx-badge' }, Object.keys(bxOverrides(project, b)).length + ' component(s) with instance overrides'),
    h('div', { class: 'bx-buttons' }, boxButton('Edit Box Template', () => boxStartEdit(b.templateId)),
      boxButton(b.collapsed ? 'Uncover' : 'Cover', () => boxSetCover(b)),
      boxButton('Reset Instance', () => { const data = bxClone(serialize()), record = data.boxes.find(x => x.instanceId === b.instanceId); bxRefresh(data, record, b.template, boxPorts, true); boxReload(data); setSelection(bxMembers(project, project.boxes.find(x => x.instanceId === b.instanceId))); changed(true); }),
      boxButton('Save Instance as New Box', () => boxCreateFrom(members, false)),
      boxButton('Detach from Template', () => { checkpoint(); project.boxes = project.boxes.filter(x => x !== b); changed(true); renderPanel(); })),
    h('p', { class: 'bx-note' }, b.collapsed ? 'Cover on: contents are visible while selected. Uncover keeps them visible.' : 'Uncovered: contents stay visible when deselected.'),
    h('p', { class: 'bx-note' }, 'Drag the blue Rotate Box handle on the canvas. Hold Shift to snap to 15°.'),
    h('label', { class: 'bx-note' }, 'Box rotation (°) ', h('input', { type: 'number', step: '1', value: +bxRotation(project, b).toFixed(3), 'aria-label': 'Box rotation (degrees)', onchange: ev => boxTask(() => boxRotate(b, ev.target.value)) })),
    h('div', { class: 'bx-buttons' }, boxButton('Rotate −90°', () => boxRotate(b, bxRotation(project, b) - 90)), boxButton('Rotate +90°', () => boxRotate(b, bxRotation(project, b) + 90))), boxDiagram(b));
  const menu = h('select', { class: 'bx-component', 'aria-label': 'Box component', onchange: ev => { boxPartChoice = ev.target.value; renderPanel(); } }, ...members.map((e, i) => h('option', { value: e.id, selected: e === chosen }, (i + 1) + '. ' + e.name + ' · ' + e.type)));
  root.append(menu, h('p', { class: 'bx-note' }, 'Component parameters are local overrides. Use Edit Box Template to add or remove components.'));
  const child = h('div', { class: 'bx-component-panel' }); root.append(child);
  boxNestedPanel = true; try { panelInto(child, chosen); } finally { boxNestedPanel = false; }
  for (const btn of child.querySelectorAll('button')) if (/^(delete|remove|duplicate|suppress|ungroup|add holder)/i.test(btn.textContent.trim())) { btn.disabled = true; btn.title = 'Use Edit Box Template for structural changes.'; }
  return true;
}
function boxEmpty(name) { return { format: 'jekray', version: 1, name, elements: [], fibres: [], boxes: [], assemblies: [], mates: [], library: [], mods: [], benches: [{ id: 'b1', name: 'Bench 1', view: { cx: 0, cy: 0, scale: 4 } }], tab: 'b1', view: { cx: 0, cy: 0, scale: 4 } }; }
function boxReload(data) {
  boxApplying = true;
  try { loadProject(bxClone(data)); selectOne(null); setHistory([]); setFuture([]); nameInput.value = project.name; renderBenchTabs(); changed(true); fitView(); }
  finally { boxApplying = false; }
  boxBar();
}
function boxBar() {
  if (!boxToolbar) return;
  boxToolbar.replaceChildren(h('strong', { class: 'bx-test-label' }, boxDraft ? 'EDITING BOX TEMPLATE' : 'BOXES · PRO'));
  if (boxDraft) boxToolbar.append(h('span', {}, boxDraft.name), boxButton('Save Changes', boxSaveDraft, 'boxSaveDraft'), boxButton('Cancel Editing', boxCancelDraft));
  else boxToolbar.append(boxButton('Create Box', boxStartNew), boxButton('Create Box from Selection', () => boxCreateFrom(selection())), boxButton('My Boxes', () => boxLibraryDialog('personal')), boxButton('Team Boxes', () => boxLibraryDialog('team')));
  boxToolbar.append(h('span', { class: 'bx-note' }, 'Cloud templates · Save experiments with Save to cloud'));
}
async function boxKeepCurrent() {
  if (cloud?.dirty && !(await cloudPush({ checkpoint: true }))) throw new Error('Save or resolve this experiment’s cloud changes before editing a template.');
}
function boxChooseWorkspace(take, kind = null) {
  bxRequire();
  const rows = bxWorkspaces().filter(w => (!kind || w.kind === kind) && ['owner', 'admin', 'editor'].includes(w.role));
  if (!rows.length) throw new Error('No writable workspace is available. Join a team with a plan or activate JEKrayPro.');
  boxDialog('Save Box To', h('p', {}, 'Choose My Boxes or a team. Members with access can use a team box.'),
    ...rows.map(w => boxButton(w.kind === 'personal' ? 'My Boxes' : 'Team: ' + w.name, async () => { boxClose(); await take(w.id); })));
}
async function boxCreateFrom(list, attach = true) {
  bxRequire();
  if (!list.length) throw new Error('Select the components to include first.');
  const name = prompt('Box name', 'My Laser Box'); if (!name) return;
  const source = serialize(), ids = list.map(e => e.id), t = bxCapture(source, ids, name);
  boxChooseWorkspace(async ws => {
    if (ids.some(id => !project.elements.some(e => e.id === id))) throw new Error('The selection changed. Select it again.');
    const saved = await bxCreate(ws, t);
    if (attach) { checkpoint(); bxAttach(project, saved); setSelection([]); changed(true); }
    boxBroadcast(); toast('Box saved to the cloud.');
  });
}
function boxClose() { const d = document.getElementById('boxDialog'); if (d) { d.close(); d.remove(); } }
function boxDialog(title, ...nodes) {
  boxClose(); const d = h('dialog', { id: 'boxDialog', class: 'rt-dialog bx-dialog' }, h('h2', {}, title), ...nodes, h('div', { class: 'bx-buttons' }, boxButton('Close', boxClose)));
  document.body.append(d); d.addEventListener('cancel', () => d.remove()); d.showModal(); return d;
}
async function boxAdd(id) {
  const t = await bxGet(id), data = bxClone(serialize()), placed = bxPlace(data, t, { x: V().cx, y: V().cy });
  boxClose(); boxReload(data); const b = project.boxes.find(x => x.instanceId === placed.instanceId);
  b.baseline = bxClone(bxMembers(project, b)); setSelection([]); changed(true); requestAnimationFrame(() => fitView()); return b.instanceId;
}
async function boxLibraryDialog(kind = 'personal', wsId = null) {
  bxRequire();
  const spaces = bxWorkspaces().filter(w => w.kind === kind);
  if (!spaces.length) throw new Error(kind === 'team' ? 'Join a team with an active plan to use Team Boxes.' : 'Activate JEKrayPro to use My Boxes.');
  const ws = spaces.find(w => w.id === wsId) || spaces[0], s = await bxList(ws.id);
  const canEdit = ['owner', 'admin', 'editor'].includes(s.role);
  const picker = h('select', { 'aria-label': 'Box workspace', onchange: ev => boxTask(() => boxLibraryDialog(kind, ev.target.value)) }, ...spaces.map(w => h('option', { value: w.id, selected: w.id === ws.id }, w.kind === 'personal' ? 'My Boxes' : w.name)));
  const rows = s.templates.map(t => h('div', { class: 'bx-library-row' }, h('strong', {}, t.name + ' · v' + t.revision), h('small', {}, t.elements.length + ' components'),
    h('div', { class: 'bx-buttons' }, boxButton('Add to Experiment', () => boxAdd(t.id)), canEdit && boxButton('Edit Template', () => boxStartEdit(t.id)),
      boxButton('Save Copy To…', () => boxChooseWorkspace(async target => { await bxCreate(target, t); toast('Independent box copy saved.'); })),
      canEdit && boxButton('Delete', async () => { if (boxActive().some(b => b.templateId === t.id)) throw new Error('Detach this box from the current experiment first.'); if (!confirm('Delete this box template?')) return; await bxDelete(t.id); await boxLibraryDialog(kind, ws.id); }))));
  boxDialog(kind === 'team' ? 'Team Boxes' : 'My Boxes', picker, h('p', {}, 'Templates are saved in this cloud workspace. A copy has its own identity and updates independently.'), ...rows, !rows.length && h('p', {}, 'No saved boxes yet.'));
}
async function boxStartNew() {
  bxRequire(); await boxKeepCurrent(); const name = prompt('New box name', 'My Laser Box'); if (!name) return;
  boxChooseWorkspace(ws => {
    boxDraft = { name, workspace: ws, backup: bxClone(serialize()), link: cloud && bxClone(cloud), template: null };
    cloudLink(null); boxClose(); boxReload(boxEmpty('Editing ' + name));
  });
}
async function boxStartEdit(id) {
  bxRequire(); await boxKeepCurrent(); const t = await bxGet(id), impact = await bxPreview(id);
  if (impact.revision !== t.revision) throw new Error('The template changed. Open Edit Template again.');
  const extra = !cloud && boxActive().some(b => b.templateId === id);
  boxDialog('Edit Box Template?', h('p', {}, 'Saving in edit mode permanently changes this template and updates every linked cloud experiment. Instance parameter overrides are retained.'),
    h('h3', {}, 'Affected experiments (' + (impact.experiments.length + impact.hidden + (extra ? 1 : 0)) + ')'),
    h('ul', {}, ...impact.experiments.map(e => h('li', {}, e.name + ' (' + e.count + ' instance(s))')), extra && h('li', {}, project.name + ' (current, not saved to cloud)')),
    impact.hidden > 0 && h('p', {}, impact.hidden + ' linked experiment(s) are in workspaces you cannot view. Their names remain private; their box instances will also update.'),
    h('p', {}, 'Unsaved experiments on other computers cannot be listed. They check the latest template when reopened online.'),
    boxButton('Enter Edit Mode', () => {
      boxDraft = { name: t.name, workspace: t.workspaceId, backup: bxClone(serialize()), link: cloud && bxClone(cloud), template: bxClone(t) };
      cloudLink(null); const data = boxEmpty('Editing ' + t.name);
      for (const k of ['elements', 'fibres', 'assemblies', 'mates', 'library', 'mods']) data[k] = bxClone(t[k] || []);
      data.elements.forEach(e => { e.bench = 'b1'; }); boxClose(); boxReload(data);
    }, 'boxEnterEdit'));
}
async function boxSaveDraft() {
  if (!boxDraft) return;
  bxRequire(); const draft = boxDraft, old = draft.template, data = serialize();
  const t = bxCapture(data, data.elements.map(e => e.id), draft.name, old ? old.id : bxId(), old ? old.revision + 1 : 1);
  let impact;
  if (old) {
    impact = await bxPreview(old.id);
    if (impact.revision !== old.revision) throw new Error('Another user updated this template. Cancel and reopen Edit Template.');
    if (!confirm('Save permanent changes to ' + t.name + '?\n\nAffected cloud experiments:\n' + (impact.experiments.map(e => '• ' + e.name).join('\n') || '(none visible)') + (impact.hidden ? '\nPlus ' + impact.hidden + ' private experiment(s).' : '') + '\n\nInstance overrides will be retained.')) return;
  }
  const restored = bxClone(draft.backup), check = bxSync(restored, [t], boxPorts);
  if (check.errors.length) throw new Error(check.errors[0].message);
  const result = old ? await bxUpdate(t, old.revision, impact.token) : { template: await bxCreate(draft.workspace, t), updated: [] };
  if (!old) bxPlace(restored, result.template, { x: 0, y: 0 }, restored.tab);
  else for (const b of restored.boxes || []) if (b.templateId === t.id) b.template.workspaceId = result.template.workspaceId;
  boxDraft = null; boxReload(restored);
  if (draft.link) {
    const applied = result.updated?.find(u => u.id === draft.link.id && u.from === draft.link.version);
    cloudLink({ ...draft.link, version: applied?.version || draft.link.version, dirty: true });
  }
  changed(true); boxBroadcast(); toast('Box template saved to the cloud. Linked experiments updated.');
}
function boxCancelDraft() {
  if (!boxDraft || !confirm('Discard unsaved box template changes?')) return;
  const draft = boxDraft; boxDraft = null; boxReload(draft.backup); cloudLink(draft.link); boxTask(boxCheckUpdates);
}
function boxBroadcast() { if (boxChannel) boxChannel.postMessage({ changed: Date.now() }); }
async function boxCheckUpdates() {
  if (!project || boxDraft || boxApplying || !account || !boxActive().length) return;
  const original = project, ids = [...new Set(boxActive().map(b => b.templateId))];
  const templates = await Promise.all(ids.map(id => bxGet(id)));
  if (project !== original || boxDraft || boxApplying) return;
  const data = bxClone(serialize()), result = bxSync(data, templates, boxPorts);
  if (result.errors.length) throw new Error('Box update requires attention: ' + result.errors[0].message);
  if (result.changes.length) { boxReload(data); toast('Linked box updated from its cloud template.'); }
}
function boxOnChange() {
  if (!project || boxApplying) return;
  project.boxes = boxActive();
  const el = selection()[0], b = boxOf(el), badge = document.getElementById('boxOverrideStatus');
  if (b && badge) badge.textContent = Object.keys(bxOverrides(project, b)).length + ' component(s) with instance overrides';
}
export function wireBoxes() {
  if (PAGE_MODE !== 'ray') return;
  boxToolbar = h('div', { class: 'bx-toolbar', id: 'boxToolbar' }); document.querySelector('.rt-bar').after(boxToolbar); boxBar();
  Object.assign(hooks, {
    boxLoaded: () => { clearTimeout(boxLoadedTimer); boxLoadedTimer = setTimeout(() => boxTask(boxCheckUpdates), 100); }, boxChanged: boxOnChange,
    boxEditing: () => !!boxDraft, boxDraw, boxPanel, boxTurnDraw, boxTurnAt, boxHidden: e => { const b = boxOf(e); return !!(b && boxCovered(b)); }, boxHit,
    boxFrames: () => boxDraft ? [] : boxActive().map(b => { const members = bxMembers(project, b).filter(e => !e.suppressed && e.bench === project.tab); return members.length ? { id: b.instanceId, name: b.name, members, covered: boxCovered(b), ...boxFrame(b) } : null; }).filter(Boolean),
    boxGroup: e => { const b = boxOf(e); return b ? bxMembers(project, b).filter(x => !x.suppressed) : null; },
    boxMenu: list => { const b = list[0] && boxOf(list[0]); return boxDraft ? [] : [{ label: 'Create Box from Selection', fn: () => boxTask(() => boxCreateFrom(list)) }, ...(b ? [
      { label: b.collapsed ? 'Uncover' : 'Cover', fn: () => boxSetCover(b) }, { label: 'Rotate Box…', fn: () => boxTask(() => boxAskRotation(b)) },
      { label: 'Edit Box Template', fn: () => boxTask(() => boxStartEdit(b.templateId)) }] : [])]; },
    boxPort: boxPortProxy, boxPortVisible: (e, i) => { const b = boxOf(e); return !b || !boxCovered(b) || !!boxPortProxy(e, i); }, boxWireHidden: boxInternalWire,
    boxCanRemove: list => { const ids = new Set(list.map(e => e.id)); if (!boxDraft && boxActive().some(b => { const m = bxMembers(project, b); return m.some(e => ids.has(e.id)) && !m.every(e => ids.has(e.id)); })) { toast('Use Edit Box Template to remove individual box components.'); return false; } return true; }
  });
  if ('BroadcastChannel' in window) { boxChannel = new BroadcastChannel('jek-cloud-boxes-v1'); boxChannel.onmessage = () => boxTask(boxCheckUpdates); }
  window.addEventListener('focus', () => boxTask(boxCheckUpdates));
  window.addEventListener('beforeunload', ev => { if (boxDraft) { ev.preventDefault(); ev.returnValue = ''; } });
  boxPollTimer = setInterval(() => { if (!document.hidden && account && boxActive().length) boxCheckUpdates().catch(() => {}); }, 30000);
  setTimeout(() => boxTask(boxCheckUpdates), 150);
}
