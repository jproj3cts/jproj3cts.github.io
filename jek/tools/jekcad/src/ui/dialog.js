import { SCREWS, THREADS, threadOf } from '../core/threads.js';
import { FEATURE_KINDS, MATERIALS, SECOND_DIR, holeDefaults, STD_PLANES, appliedCount, featureLabel, newFeature, normFeature, partLook, varUses } from '../core/doc.js';
import { inside } from '../core/sketch.js';
import { carryRegions, defaultRegionPts, regionAt } from '../core/sketch-tools.js';
import { evalExpr, evalVars, exprIsFormula, fmtNum } from '../core/units.js';
import { h } from '../../../shared/ui/dom.js';
import { chooseFile, newerCloudFile, readCloudFile } from '../../../shared/io/my-files.js';
import { importData, notModel } from '../io/files.js';
import { app, changed, checkpoint, editGate, emit, on, regenNow, regenPending, regenSoon, tipOff, tipOn, toast, toastOff } from './app.js';
import { planeCorners, planeWords, regionsCached, regionsShown, shownPlanes, splitDefaultPts, splitPts, startSketch } from './sketcher.js';
import { V, project, pxToMm } from './view3d.js';
import { switchTab } from './assembly.js';
import { toWorld } from '../engines/kernel.js';
import { kernelAsk } from '../page/kernel.js';
import { holeAsLast, holeAsk, holeClick, holeOnChosen, holeOverlay, holePoints, holeRows } from './holes.js';

/* ==========================================================================
   The feature dialogs, as a CAD program's: a panel over the view with the feature's settings, its selection
   fields (one active at a time: what is clicked in the view goes into it), and a live preview of the result (the
   model is shown as it was before the feature, the feature's tool body over it in green to add or red to cut).
   OK puts the feature in the list at the rollback bar (or back where it was, edited); Cancel leaves the list as it
   was. Every number field takes units and expressions, and the Variables table's #names.
   ========================================================================== */
const OPS = [['new', 'New'], ['add', 'Add'], ['remove', 'Remove'], ['intersect', 'Intersect']];
/* what each end does, said under its list as it is chosen */
const END_SAYS = { blind: 'Stops at the depth you type.', symmetric: 'Goes half the depth to each side of the sketch.', upto: 'Stops at the face you choose.', through: 'Goes right through everything in its way.' };
const DRAFT_SAYS = 'Leans the sides by this angle, so the shape narrows as it goes: 0 keeps them straight. Moulded parts have a degree or two, to come out of the mould.';
const ENDS = [['blind', 'Blind'], ['symmetric', 'Symmetric'], ['upto', 'Up to face'], ['through', 'Through all']];
/* a thread size as the lists name it: its pitch, and the hole drilled for it (tapped, or for the screw to pass) */
function threadWords(t, f) {
  const d = !f ? null : f.kind === 'clear' ? ['hole', f.fit === 'close' ? t.close : t.normal] : [t.family === 'optics' ? 'bore' : 'drill', t.tap];
  return (t.label || t.size.replace(/x.*/, '') + ' × ' + t.pitch + (t.size.includes('x') ? ' fine' : '')) + (d ? ' · ' + d[0] + ' Ø' + d[1] : '');
}
/* an optic bore's settings, shown only for that kind of hole */
const OPTIC = f => f.kind === 'optic';
const OPTIC_ROWS = [
  ['optic', 'Optic', 'select', { options: [['0.5in', 'Ø½″ (12.7 mm)'], ['1in', 'Ø1″ (25.4 mm)'], ['2in', 'Ø2″ (50.8 mm)'], ['12.5mm', 'Ø12.5 mm'], ['25mm', 'Ø25 mm'], ['50mm', 'Ø50 mm'], ['custom', 'Another diameter']], show: OPTIC }],
  ['opticDia', 'Optic diameter', 'expr', { unit: 'len', show: f => OPTIC(f) && f.optic === 'custom' }], ['opticThick', 'Optic thickness (at its edge)', 'expr', { unit: 'len', show: OPTIC }],
  ['lip', 'Lip (how far it reaches in under the optic)', 'expr', { unit: 'len', show: OPTIC }],
  ['retain', 'Held by', 'select', { options: [['ring', 'A retaining ring'], ['screws', 'Set screws'], ['none', 'Nothing (glued or pressed in)']], show: OPTIC }],
  ['ring', 'Ring’s thread', 'select', { options: () => THREADS.filter(t => t.family === 'optics').map(t => [t.size, threadWords(t, { kind: 'tapped' })]), show: f => OPTIC(f) && f.retain === 'ring' }],
  ['ringSpace', 'Room above the optic for the ring', 'expr', { unit: 'len', show: f => OPTIC(f) && f.retain === 'ring' }],
  ['modelThread', 'Model the thread (for a 3D print; slower)', 'check', { show: f => OPTIC(f) && f.retain === 'ring' }],
  ['clearance', 'Clearance round the optic (on its diameter)', 'expr', { unit: 'len', show: f => OPTIC(f) && f.retain !== 'ring' }],
  ['recess', 'Recess above the optic', 'expr', { unit: 'len', show: f => OPTIC(f) && f.retain !== 'ring' }],
  ['setSize', 'Set screws', 'select', { options: () => SCREWS.map(t => [t.size, threadWords(t, { kind: 'tapped' })]), show: f => OPTIC(f) && f.retain === 'screws' }],
  ['setCount', 'How many, equally round', 'expr', { unit: 'num', show: f => OPTIC(f) && f.retain === 'screws' }], ['setAngle', 'The first one’s angle', 'expr', { unit: 'ang', show: f => OPTIC(f) && f.retain === 'screws' }],
];
const SEL_WORDS = { regions: ['region', 'regions'], edges: ['edge or face', 'edges and faces'], faces: ['face', 'faces'], face: ['face', 'a face'], edge: ['edge', 'an edge'], plane: ['plane or flat face', 'a plane or a flat face'], sketchLine: ['line of the sketch', 'a line of the sketch, or the x, y or z axis'], sketch: ['sketch', 'a sketch'], parts: ['part', 'parts'], features: ['feature', 'features'], sections: ['profile', 'profiles'] };
/* each feature's settings: [key, label, kind, more] */
export const FEATURE_FORMS = {
  plane: [['ref', 'Plane or face', 'sel', { pick: 'plane' }], ['offset', 'Offset', 'expr', { unit: 'len' }], ['flip', 'Opposite direction', 'check']],
  extrude: [['op', '', 'seg', { options: OPS }], ['regions', 'Faces and sketch regions to extrude', 'sel', { pick: 'regions' }], ['end', 'End', 'select', { options: ENDS }],
    ['depth', f => (f.end === 'symmetric' ? 'Whole depth, half on each side' : 'Depth (below 0: the other way)'), 'expr', { unit: 'len', show: f => f.end === 'blind' || f.end === 'symmetric' }], ['upto', 'Up to face', 'sel', { pick: 'face', show: f => f.end === 'upto' }], ['flip', 'Opposite direction', 'check', { show: f => f.end === 'through' || f.end === 'upto' }],
    ['draft', 'Draft angle', 'expr', { unit: 'ang' }], ['second', 'Second end position', 'check', { show: f => f.end !== 'symmetric' }],
    ['end2', 'Second end', 'select', { options: ENDS.filter(e => e[0] !== 'symmetric'), show: f => f.second && f.end !== 'symmetric' }], ['depth2', 'Second depth', 'expr', { unit: 'len', show: f => f.second && f.end !== 'symmetric' && f.end2 === 'blind' }],
    ['upto2', 'Second: up to face', 'sel', { pick: 'face', show: f => f.second && f.end2 === 'upto' }], ['targets', 'Parts to change (none: all it meets)', 'sel', { pick: 'parts', show: f => f.op !== 'new' }]],
  revolve: [['op', '', 'seg', { options: OPS }], ['regions', 'Sketch regions to revolve', 'sel', { pick: 'regions' }], ['axis', 'Axis: a line of the sketch, or x, y or z', 'sel', { pick: 'sketchLine' }],
    ['kind', 'Revolve', 'select', { options: [['full', 'Full'], ['one', 'One direction'], ['sym', 'Symmetric']] }], ['angle', 'Angle', 'expr', { unit: 'ang', show: f => f.kind !== 'full' }], ['flip', 'Opposite direction', 'check', { show: f => f.kind === 'one' }],
    ['targets', 'Parts to change (none: all it meets)', 'sel', { pick: 'parts', show: f => f.op !== 'new' }]],
  sweep: [['op', '', 'seg', { options: OPS }], ['regions', 'Profile: sketch regions', 'sel', { pick: 'regions' }], ['path', 'Path: a sketch of joined shapes', 'sel', { pick: 'sketch' }], ['targets', 'Parts to change', 'sel', { pick: 'parts', show: f => f.op !== 'new' }]],
  loft: [['op', '', 'seg', { options: OPS }], ['sections', 'Profiles, in order', 'sel', { pick: 'sections' }], ['ruled', 'Straight between profiles (ruled)', 'check'], ['targets', 'Parts to change', 'sel', { pick: 'parts', show: f => f.op !== 'new' }]],
  fillet: [['edges', 'Edges or faces to round (tangent edges follow)', 'sel', { pick: 'edges' }], ['radius', 'Radius', 'expr', { unit: 'len' }]],
  chamfer: [['edges', 'Edges or faces to bevel (tangent edges follow)', 'sel', { pick: 'edges' }], ['distance', 'Distance', 'expr', { unit: 'len' }]],
  shell: [['faces', 'Faces to remove', 'sel', { pick: 'faces' }], ['thickness', 'Thickness', 'expr', { unit: 'len' }], ['outward', 'Thicken outward', 'check']],
  hole: [['sketch', 'Where the holes go', 'sel', { pick: 'sketch' }], ['kind', 'Hole', 'select', { options: [['simple', 'Simple'], ['tapped', 'Tapped'], ['clear', 'Clearance for a screw'], ['cbore', 'Counterbore'], ['csink', 'Countersink'], ['optic', 'Optic bore (with a lip)']] }],
    ['size', 'Thread', 'select', { options: f => (f.kind === 'clear' ? SCREWS : THREADS).map(t => [t.size, threadWords(t, f)]), show: f => f.kind === 'tapped' || f.kind === 'clear' }], ['fit', 'Fit', 'select', { options: [['close', 'Close'], ['normal', 'Normal']], show: f => f.kind === 'clear' }],
    ['dia', 'Diameter', 'expr', { unit: 'len', show: f => f.kind !== 'tapped' && f.kind !== 'clear' && f.kind !== 'optic' }], ...OPTIC_ROWS,
    ['layout', 'Layout round each point', 'select', { options: [['points', 'One at each point'], ['cage', 'Cage rods (four on a square)'], ['circle', 'Equally round a circle'], ['grid', 'A grid from the point']] }],
    ['cage', 'Cage', 'select', { options: [['16mm', '16 mm (SM05 cage)'], ['30mm', '30 mm (SM1 cage)'], ['60mm', '60 mm (SM2 cage)'], ['custom', 'Another size']], show: f => f.layout === 'cage' }], ['cageSize', 'Square’s side', 'expr', { unit: 'len', show: f => f.layout === 'cage' && f.cage === 'custom' }],
    ['boltCount', 'How many', 'expr', { unit: 'num', show: f => f.layout === 'circle' }], ['boltDia', 'Circle’s diameter', 'expr', { unit: 'len', show: f => f.layout === 'circle' }], ['boltAngle', 'The first one’s angle', 'expr', { unit: 'ang', show: f => f.layout === 'circle' }],
    ['gridX', 'Across (along the sketch’s x)', 'expr', { unit: 'num', show: f => f.layout === 'grid' }], ['gridY', 'Up (along its y)', 'expr', { unit: 'num', show: f => f.layout === 'grid' }], ['gridSpacing', 'Spacing (25 mm, or 1 in)', 'expr', { unit: 'len', show: f => f.layout === 'grid' }],
    ['end', 'End', 'select', { options: [['blind', 'Blind'], ['through', 'Through all']] }], ['depth', 'Depth', 'expr', { unit: 'len', show: f => f.end === 'blind' }], ['threadDepth', 'Thread depth', 'expr', { unit: 'len', show: f => f.kind === 'tapped' && f.end === 'blind' }], ['tip', 'Drill tip (118°)', 'check', { show: f => f.end === 'blind' }], ['flip', 'Opposite direction', 'check'],
    ['cbDia', 'Counterbore diameter', 'expr', { unit: 'len', show: f => f.kind === 'cbore' }], ['cbDepth', 'Counterbore depth', 'expr', { unit: 'len', show: f => f.kind === 'cbore' }],
    ['csDia', 'Countersink diameter', 'expr', { unit: 'len', show: f => f.kind === 'csink' }], ['csAngle', 'Countersink angle', 'expr', { unit: 'ang', show: f => f.kind === 'csink' }], ['targets', 'Parts to cut (none: all)', 'sel', { pick: 'parts' }]],
  lpattern: [['of', 'Pattern', 'seg', { options: [['features', 'Features'], ['parts', 'Parts']] }], ['items', 'What to pattern', 'sel', { pick: f => (f.of === 'parts' ? 'parts' : 'features') }],
    ['dir', 'Direction', 'select', { options: [['x', 'x'], ['y', 'y'], ['z', 'z']], show: f => !f.dirRef }], ['dirRef', 'Or along an edge', 'sel', { pick: 'edge' }], ['flip', 'Opposite direction', 'check'], ['count', 'Instances', 'expr', { unit: 'num' }], ['spacing', 'Spacing', 'expr', { unit: 'len' }],
    ['two', 'Second direction', 'check'], ['dir2', 'Second: direction', 'select', { options: [['x', 'x'], ['y', 'y'], ['z', 'z']], show: f => f.two && !f.dirRef2 }], ['dirRef2', 'Second: or along an edge', 'sel', { pick: 'edge', show: f => f.two }], ['flip2', 'Second: opposite direction', 'check', { show: f => f.two }],
    ['count2', 'Second instances', 'expr', { unit: 'num', show: f => f.two }], ['spacing2', 'Second spacing', 'expr', { unit: 'len', show: f => f.two }]],
  cpattern: [['of', 'Pattern', 'seg', { options: [['features', 'Features'], ['parts', 'Parts']] }], ['items', 'What to pattern', 'sel', { pick: f => (f.of === 'parts' ? 'parts' : 'features') }],
    ['axis', 'Axis', 'select', { options: [['x', 'x'], ['y', 'y'], ['z', 'z']], show: f => !f.axisRef }], ['axisRef', 'Or about an edge (straight or round)', 'sel', { pick: 'edge' }], ['count', 'Instances', 'expr', { unit: 'num' }], ['angle', 'Angle (360°: equally round)', 'expr', { unit: 'ang' }]],
  mirror: [['of', 'Mirror', 'seg', { options: [['features', 'Features'], ['parts', 'Parts']] }], ['items', 'What to mirror', 'sel', { pick: f => (f.of === 'parts' ? 'parts' : 'features') }], ['plane', 'Mirror plane', 'sel', { pick: 'plane' }]],
  thread: [['faces', 'Round faces to thread (a hole at the tap drill, or a shaft)', 'sel', { pick: 'faces' }], ['size', 'Thread', 'select', { options: () => THREADS.map(t => [t.size, threadWords(t)]) }], ['full', 'The whole length of the face', 'check'], ['length', 'Length', 'expr', { unit: 'len', show: f => !f.full }]],
  delete: [['targets', 'Parts to delete', 'sel', { pick: 'parts' }]],
  boolean: [['op', '', 'seg', { options: [['union', 'Union'], ['subtract', 'Subtract'], ['intersect', 'Intersect']] }], ['targets', 'Parts', 'sel', { pick: 'parts' }], ['tools', 'Tools', 'sel', { pick: 'parts', show: f => f.op !== 'union' }], ['keep', 'Keep the tools', 'check', { show: f => f.op !== 'union' }]],
  import: [['file', 'File', 'file']],
};
/* a thread's size from the round face it is put on: the size whose tap drill (a hole) or major diameter (a shaft) it is */
function threadSizeFor(f, picks) {
  const face = picks.find(p => p.kind === 'face');
  if (!face) return;
  kernelAsk('measure', { picks: [face], doc: app.doc }).then(m => {
    const it = m && m.items[0];
    if (!it || !it.radius || !app.editing || app.editing.f !== f) return;
    const d = 2 * it.radius, t = THREADS.find(x => Math.abs(x.major - d) < 0.05) || THREADS.find(x => Math.abs(x.tap - d) < 0.05);
    if (t && t.size !== f.size) { f.size = t.size; showDialog(); regenSoon(0); }
  }).catch(() => {});
}
/* a Linear pattern's second direction switched on: started across the first, its fields as they were if it was on before;
   switched off, its edge box is no longer the one asking */
function secondDir(E) {
  const f = E.f;
  if (f.two && f.count2 === undefined) Object.assign(f, SECOND_DIR, { dir2: f.dir === 'y' && !f.dirRef ? 'x' : 'y' });
  if (!f.two && E.field && E.field.key === 'dirRef2') activate('items');
}
/* a tapped hole's sizes as a thread size is chosen: the thread two diameters deep, the drill a few pitches deeper */
function holeSizeDefaults(f, key) {
  // (an optic chosen: the retaining ring that fits it; a clearance hole is for a screw, not an optics thread)
  // (an optic bore's settings, and a layout's, given their starting values when first chosen)
  for (const [k, v] of Object.entries(holeDefaults(f))) if (f[k] === undefined) f[k] = v;
  // (cage rods are Ø6 mm: a plain hole for one starts at that)
  if (key === 'layout') { if (f.layout === 'cage' && f.kind === 'simple' && f.dia === '5 mm') f.dia = '6 mm'; return; }
  if (key === 'optic') { const ring = { '0.5in': 'SM05', '12.5mm': 'SM05', '1in': 'SM1', '25mm': 'SM1', '2in': 'SM2', '50mm': 'SM2' }[f.optic]; if (ring) f.ring = ring; return; }
  if (f.kind === 'clear' && threadOf(f.size) && !threadOf(f.size).normal) f.size = 'M6';
  const t = threadOf(f.size);
  if (!t || f.kind !== 'tapped') return;
  const mm = v => String(+v.toFixed(2)) + ' mm';
  f.threadDepth = mm(2 * t.major); f.depth = mm(2 * t.major + 4 * t.pitch);
}
const pickOf = (fd, f) => (typeof fd[3].pick === 'function' ? fd[3].pick(f) : fd[3].pick);
/* ---------- opening ---------- */
export function openFeature(type, opts) {
  if (app.asm || app.drw) { toast('Features are made in a Part Studio: open one from the tabs below'); return; }
  if (!editGate()) return;
  if (app.sketch) { toast('Finish the sketch first'); return; }
  leaveDialog();
  const at = appliedCount(app.doc), f = newFeature(app.doc, type);
  const planeSel = app.sel.find(s => s.kind === 'plane' || s.kind === 'face');     // before prefill empties the selection
  // (faces chosen before Extrude is pressed, with no sketch region among them: those faces are what it pushes)
  const faceSel = type === 'extrude' && !app.sel.some(s => s.kind === 'region') ? app.sel.filter(s => s.kind === 'face') : [];
  prefill(f, at);
  if (type === 'sketch') {
    if (planeSel) { refFor(planeSel).then(r => { if (!r) { toast('Choose a plane or a flat face to sketch on', true); return; } f.plane = r; startSketch(f, at, true); }); return; }
    if (opts && opts.plane) { f.plane = opts.plane; startSketch(f, at, true); return; }
    // ask for the plane first
    f.plane = null;
    app.editing = { f, at, isNew: true, field: null, sketchPlane: true };
    showDialog(); activate('plane'); return;
  }
  // (regions it was given by default follow Add or Remove until one is clicked: a cut takes in the model's holes)
  const auto = !!f.autoRegions; delete f.autoRegions;
  if (type === 'hole') holeAsLast(f, at);
  app.editing = { f, at, isNew: true, field: null, auto, autoSk: type === 'hole' && !!f.sketch };
  app.editing.began = asLeft(app.editing);
  showDialog();
  if (faceSel.length) Promise.all(faceSel.map(refFor)).then(rs => {
    rs = rs.filter(r => r && (!r.type || r.type === 'plane'));
    if (!rs.length || !app.editing || app.editing.f !== f) return;
    f.sketch = null; f.regions = []; f.faces = rs; app.editing.auto = false; showDialog(); regenSoon(60);
  });
  const first = (FEATURE_FORMS[type] || []).find(fd => fd[2] === 'sel' && (!fd[3].show || fd[3].show(f)));
  // (an extrude's or a revolve's regions stay ready to be clicked in the view, though they start chosen: one click takes
  // a region out or puts one in)
  // (a Hole's faces stay ready to be clicked too, for another hole)
  // (and a new plane is of the next plane or face clicked, though it starts from the top one)
  if (first && (!hasValue(f[first[0]]) || first[0] === 'regions' || type === 'plane' || type === 'hole')) activate(first[0]);
  if (type === 'hole' && planeSel && planeSel.kind === 'face') holeOnChosen(app.editing, planeSel);
  regenSoon(0);
}
export function editFeature(i) {
  const f = app.doc.features[i];
  if (!f) return;
  if (!editGate()) return;
  if (app.sketch) { toast('Finish the sketch first'); return; }
  leaveDialog();
  if (f.type === 'sketch') { startSketch(f, i, false); return; }
  app.editing = { f: JSON.parse(JSON.stringify(f)), at: i, isNew: false, field: null };
  // an extrude to a depth, ticked Opposite direction (from before a depth could be below 0): the same as a negative depth
  { const g = app.editing.f; if (g.type === 'extrude' && g.flip && (g.end === 'blind' || g.end === 'symmetric')) { g.flip = false; if (g.end === 'blind') g.depth = /^\s*-/.test(g.depth) ? g.depth.replace(/^\s*-\s*/, '') : '-(' + g.depth + ')'; } }
  // one made before regions were cut by the model's edges: its regions as the pieces they are cut into, so any of
  // them can be clicked out (nothing is changed unless OK is pressed, and what it makes is the same until then)
  { const g = app.editing.f, skOf = id => app.doc.features.find(x => x.id === id && x.type === 'sketch');
    if (!g.split && ('regions' in g || 'sections' in g)) {
      if ('regions' in g && g.sketch && skOf(g.sketch) && g.regions.length) g.regions = splitPts(skOf(g.sketch), g.regions, g.type === 'extrude' && g.op === 'remove');
      if (g.sections) for (const s of g.sections) if (skOf(s.sketch) && s.regions && s.regions.length) s.regions = splitPts(skOf(s.sketch), s.regions, false);
      g.split = true;
    } }
  if (app.editing.f.type === 'lpattern') oneRow(app.editing.f);
  app.editing.was = JSON.stringify(app.editing.f);
  showDialog();
  // (a box it needs that is empty asks; else its regions, or what it patterns, ready to be clicked as when it is new)
  const sels = (FEATURE_FORMS[f.type] || []).filter(fd => fd[2] === 'sel' && (!fd[3].show || fd[3].show(app.editing.f)));
  const ask = sels.find(fd => needs(app.editing.f, fd[0])) || sels.find(fd => fd[0] === 'regions' || fd[0] === 'items' || f.type === 'hole');
  if (ask) activate(ask[0]);
  regenSoon(0);
}
/* a panel that was open when the page closed, open again as it was left (io/unfinished.js) */
export function reopenFeature(f, at, isNew, left) {
  app.editing = { f, at, isNew, field: null, auto: left.auto, asks: left.asks || null, ownWay: !!left.ownWay };
  { const made = left.made && normFeature(left.made, at); if (made && f.type === 'hole' && made.id === f.sketch) Object.assign(app.editing, { made, madeAt: left.madeAt < 0 ? -1 : app.doc.features.findIndex(x => x.id === made.id) }); }
  if (!isNew) app.editing.was = JSON.stringify(app.doc.features[at]);
  showDialog();
  if (f.type === 'hole') activate('sketch');
  if ((FEATURE_FORMS[f.type] || []).some(fd => fd[0] === 'regions')) activate('regions');
  return regenNow();
}
/* the settings of a panel as they stand, to tell whether anything was chosen in it (not the way a Hole goes, which the
   kernel finds) */
const asLeft = E => { const f = Object.assign({}, E.f); if (f.type === 'hole' && !E.ownWay) delete f.flip; return JSON.stringify([f, E.made || null]); };
/* the panel closed because something else was opened (another feature, a tab): what was chosen in it is not kept, which is
   said, with a way back to it. Nothing is said of one that was only opened, unless it was about to make something */
export function leaveDialog() {
  const E = app.editing, tab = app.file.active;
  if (!E) return;
  const rep = app.result && app.result.preview && app.result.preview.rep, makes = rep && rep.id === E.f.id && rep.ok && E.f.type !== 'plane';
  const lost = !E.sketchPlane && app.file.tabs.includes(app.doc) && (E.isNew ? makes || asLeft(E) !== E.began : !!E.made || asLeft(E) !== JSON.stringify([Object.assign(JSON.parse(E.was), E.f.type === 'hole' && !E.ownWay ? { flip: undefined } : {}), null]));
  closeDialog();
  if (lost) toast((E.isNew ? E.f.name + ' was not kept: it needed OK.' : 'The change to ' + E.f.name + ' was not kept: it needed OK.'), false, { label: 'Bring it back', fn: () => dialogBack(E, tab) });
}
function dialogBack(E, tab) {
  if (app.sketch) { toast('Finish the sketch first, then open ' + E.f.name + ' again'); return; }
  const t = app.file.tabs.find(x => x.id === tab), at = t && t.features ? t.features.findIndex(x => x.id === E.f.id) : -1;
  if (!t || !t.features || (at < 0) !== !!E.isNew) { toast(E.f.name + ' cannot be opened again: the document has changed since'); return; }
  if (tab !== app.file.active) switchTab(tab); else leaveDialog();
  // (in the list where a new one goes now, under a name no other has taken since)
  E.at = E.isNew ? appliedCount(app.doc) : at; E.okFor = null; E.then = null; E.said = '';
  if (E.isNew && app.doc.features.some(x => x.name === E.f.name)) E.f.name = newFeature(app.doc, E.f.type).name;
  if (E.made && E.madeAt >= 0) E.madeAt = app.doc.features.findIndex(x => x.id === E.made.id);
  app.editing = E; showDialog(); if (E.field) activate(E.field.key);
  regenNow();
}
const hasValue = v => (Array.isArray(v) ? v.length > 0 : !!v);
/* is this box empty, in a feature that cannot be made without it (an edge for a direction, and the parts to change, can be left) */
const needs = (f, key) => !hasValue(f[key]) && !/^(dirRef|dirRef2|axisRef)$/.test(key) && (key !== 'targets' || f.type === 'delete' || f.type === 'boolean') && !(key === 'regions' && hasValue(f.faces));
/* a Linear pattern of one row: written without the second direction's fields */
const oneRow = f => { if (!f.two) for (const k of Object.keys(SECOND_DIR)) delete f[k]; };
/* what is selected when a feature starts goes into it */
function prefill(f, at) {
  const sel = app.sel;
  const regions = sel.filter(s => s.kind === 'region');
  if (('regions' in f) && regions.length) { f.sketch = regions[0].sketch; f.regions = regions.filter(r => r.sketch === f.sketch).map(r => r.pt); }
  // (a new extrude takes the pieces the model's edges cut its sketch's regions into, each for itself)
  if ('regions' in f || 'sections' in f) f.split = true;
  if (f.type === 'loft' && regions.length) { const by = new Map(); for (const r of regions) { if (!by.has(r.sketch)) by.set(r.sketch, []); by.get(r.sketch).push(r.pt); } f.sections = [...by].map(([sketch, regs]) => ({ sketch, regions: regs })); }
  // nothing chosen: the last sketch before the bar, all its regions that are not holes
  if (('regions' in f) && f.type !== 'sweep' && !f.sketch) {
    // (one no feature has used yet: a sketch already extruded is not offered again, with the same regions, to the next)
    const taken = new Set(app.doc.features.flatMap(x => [x.sketch, x.path, ...(x.sections || []).map(s2 => s2.sketch)]));
    const sk = app.doc.features.slice(0, at).reverse().find(x => x.type === 'sketch' && !x.suppressed && !taken.has(x.id) && regionsCached(x).length);
    if (sk) { f.sketch = sk.id; f.regions = splitDefaultPts(sk, f.type === 'extrude' && f.op === 'remove'); f.autoRegions = true; }
  }
  // a loft or a sweep with nothing chosen: the sketches no feature has used yet (a loft's profiles in order; a
  // sweep's profile the last with a region, its path the last without one)
  if ((f.type === 'loft' && !f.sections.length) || (f.type === 'sweep' && !f.sketch)) {
    const used = new Set(app.doc.features.flatMap(x => [x.sketch, x.path, ...(x.sections || []).map(s2 => s2.sketch)]));
    const free = app.doc.features.slice(0, at).filter(x => x.type === 'sketch' && !x.suppressed && !used.has(x.id)), closed = free.filter(x => regionsCached(x).length), open = free.filter(x => !regionsCached(x).length && x.ents.some(e => !e.k && e.t !== 'point'));
    if (f.type === 'loft' && closed.length >= 2) f.sections = closed.map(x => ({ sketch: x.id, regions: splitDefaultPts(x) }));
    if (f.type === 'sweep' && closed.length) { const pr = closed[closed.length - 1]; f.sketch = pr.id; f.regions = splitDefaultPts(pr); if (open.length && !f.path) f.path = open[open.length - 1].id; f.autoRegions = true; }
  }
  // a revolve about the sketch's centre line: its one construction line, if it has just one (one that runs through what
  // is to be turned, as a centre rectangle's diagonal does, is no axis for it)
  if (f.type === 'revolve' && f.sketch && !f.axis) { const sk = app.doc.features.find(x => x.id === f.sketch), ls = sk ? sk.ents.filter(e => e.t === 'line' && e.k && !e.ref && !throughRegions(sk, e)) : []; if (ls.length === 1) f.axis = { e: ls[0].id }; }
  // a hole: the last sketch with points that no feature has used, else the last that no Hole has (one already drilled is
  // not offered again)
  if (f.type === 'hole' && !f.sketch) {
    const free = by => { const used = new Set(by.flatMap(x => [x.sketch, x.path, ...(x.sections || []).map(s2 => s2.sketch)])); return app.doc.features.slice(0, at).reverse().find(x => x.type === 'sketch' && !x.suppressed && !used.has(x.id) && x.ents.some(e => e.t === 'point' && !e.k)); };
    const sk = free(app.doc.features) || free(app.doc.features.filter(x => x.type === 'hole'));
    if (sk) f.sketch = sk.id;
  }
  const parts = sel.filter(s => s.kind === 'part').map(s => s.part);
  if (f.type === 'delete' && parts.length) f.targets = parts.slice();
  if (f.type === 'boolean' && parts.length) { f.targets = parts.slice(0, 1); f.tools = parts.slice(1); }
  if ((f.type === 'lpattern' || f.type === 'cpattern' || f.type === 'mirror') && parts.length) { f.of = 'parts'; f.items = parts; }
  const plane = sel.find(s => s.kind === 'plane');
  if (f.type === 'plane' && plane) f.ref = plane.std ? { std: plane.std } : { feature: plane.feature };
  if (f.type === 'mirror' && plane) f.plane = plane.std ? { std: plane.std } : { feature: plane.feature };
  const model = sel.filter(s => s.kind === 'edge' || s.kind === 'face');
  if (model.length && (f.type === 'fillet' || f.type === 'chamfer' || f.type === 'shell' || f.type === 'thread' || (f.type === 'plane' && !plane))) {
    kernelAsk('refs', { picks: model }).then(rs => {
      if (!app.editing || app.editing.f !== f) return;
      if (f.type === 'shell') f.faces = rs.filter(r => r.kind === 'face');
      else if (f.type === 'thread') { f.faces = rs.filter(r => r.kind === 'face' && r.type === 'cylinder'); threadSizeFor(f, model); }
      else if (f.type === 'plane') { const r = rs.find(x => x.kind === 'face' && x.type === 'plane'); if (r) f.ref = r; }
      else f.edges = rs;
      showDialog(); regenSoon(0);
    }).catch(() => {});
  }
  if (sel.length) { app.sel = []; emit('sel'); }
}
/* does a line of a sketch run through the inside of one of its closed shapes (along an edge of one is not through it) */
function throughRegions(sk, l) {
  const R = regionsCached(sk), d = [l.b[0] - l.a[0], l.b[1] - l.a[1]], n = Math.hypot(...d) || 1, off = 1e-3 * n, sides = [-d[1] / n * off, d[0] / n * off];
  for (let k = 1; k < 24; k++) {
    const q = [l.a[0] + d[0] * k / 24, l.a[1] + d[1] * k / 24], p = regionAt(R, [q[0] + sides[0], q[1] + sides[1]]);
    if (p && p === regionAt(R, [q[0] - sides[0], q[1] - sides[1]])) return true;
  }
  return false;
}
/* the axis a revolve turns about, in words: x, y or z, or the line, by what tells it from the sketch's others */
function axisWords(f) {
  if (typeof f.axis === 'string') return 'The ' + f.axis + ' axis';
  const sk = app.doc.features.find(x => x.id === f.sketch), e = sk && sk.ents.find(x => x.id === f.axis.e);
  if (!e) return 'A line that is not in ' + sketchName(f.sketch);
  const d = [Math.abs(e.b[0] - e.a[0]), Math.abs(e.b[1] - e.a[1])], n = Math.hypot(...d);
  return (e.k ? 'Construction line' : 'Line') + ' of ' + sketchName(f.sketch) + ', ' + (d[1] < 1e-6 * n ? 'horizontal, ' : d[0] < 1e-6 * n ? 'vertical, ' : '') + fmtNum(n, 2) + ' mm long';
}
/* the x, y and z axes while a revolve asks for its axis: drawn right across the view (the origin may be out of it), a
   click anywhere along one chooses it */
const AXIS_PX = 60, AXIS_OF = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const axisLine = k => { const o = project([0, 0, 0]), q = project(AXIS_OF[k].map(v => v * pxToMm(AXIS_PX))); return [o, q]; };
export function axisAt(sx, sy) {
  let best = null, bd = 7;
  for (const k of ['x', 'y', 'z']) {
    const [a, b] = axisLine(k), dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    if (L2 < 100) continue;                                  // (one pointing at the eye)
    const d = Math.abs((sx - a[0]) * dy - (sy - a[1]) * dx) / Math.sqrt(L2);
    if (d < bd) { bd = d; best = { kind: 'axis', axis: k }; }
  }
  return best;
}
/* what an open dialog draws over the view: the plane being made, a revolve's axes and the one chosen */
export function editOverlay(c) {
  const E = app.editing, f = E && E.f;
  // (a plane made is a thing to see: Fit takes it in, and the one being made)
  for (const P of shownPlanes()) if (!P.std) V.overlays.push(...planeCorners(P));
  if (!f) return;
  const pv = app.result && app.result.preview, C = { line: '#e0892e', fill: 'rgba(224,137,46,0.16)' };
  c.save();
  if (f.type === 'plane' && pv && pv.frame && pv.rep.id === f.id) {
    const P = planeCorners({ F: pv.frame }), cs = P.map(project);
    V.overlays.push(...P);
    c.beginPath(); cs.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath();
    c.fillStyle = C.fill; c.fill(); c.strokeStyle = C.line; c.lineWidth = 2; c.stroke();
    c.fillStyle = C.line; c.font = '11px system-ui, sans-serif'; c.fillText(f.name, cs[3][0] + 4, cs[3][1] + 13);
  }
  if (f.type === 'revolve') {
    const wants = E.field && E.field.kind === 'sketchLine', sk = app.doc.features.find(x => x.id === f.sketch), F = sk && app.result && app.result.frames[sk.id];
    c.lineCap = 'round'; c.font = '600 11px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const k of ['x', 'y', 'z']) {
      const on = f.axis === k, hov = wants && app.hover && app.hover.kind === 'axis' && app.hover.axis === k, [a, b] = axisLine(k);
      if (!on && !wants) continue;
      c.strokeStyle = c.fillStyle = on || hov ? C.line : { x: '#d04a3a', y: '#3a9a4a', z: '#3a6fd0' }[k]; c.lineWidth = on || hov ? 3.5 : 2;
      const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy), far = n < 10 ? 0 : (V.w + V.h + Math.hypot(a[0], a[1])) / n;
      c.save(); c.globalAlpha = on || hov ? 0.8 : 0.45; c.lineWidth = on || hov ? 2 : 1; c.beginPath(); c.moveTo(a[0] - dx * far, a[1] - dy * far); c.lineTo(a[0] + dx * far, a[1] + dy * far); c.stroke(); c.restore();
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.fillText(k, a[0] + (b[0] - a[0]) * 1.13, a[1] + (b[1] - a[1]) * 1.13);
    }
    const e = f.axis && f.axis.e && sk && sk.ents.find(x => x.id === f.axis.e);
    if (e && e.t === 'line' && F) { const a = project(toWorld(F, e.a)), b = project(toWorld(F, e.b)); c.strokeStyle = C.line; c.lineWidth = 3.5; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
  }
  if (f.type === 'hole') holeOverlay(c);
  if (E.nest) nestOverlay(c, E);
  if (f.type === 'extrude' && f.op === 'remove' && pv && pv.way && pv.tool && pv.rep.id === f.id) wayArrow(c, pv);
  c.restore();
}
/* the way a cut goes and how deep: an arrow from the sketch to the end of the cut (one through everything: a short way on) */
function wayArrow(c, pv) {
  const { o, n, both, on } = pv.way, p = pv.tool.pos, a = project(o), px = V.h / (2 * V.hh);
  let lo = 0, hi = 0;
  for (let k = 0; k < p.length; k += 3) { const d = (p[k] - o[0]) * n[0] + (p[k + 1] - o[1]) * n[1] + (p[k + 2] - o[2]) * n[2]; lo = Math.min(lo, d); hi = Math.max(hi, d); }
  c.strokeStyle = c.fillStyle = '#d04040'; c.lineWidth = 2.5; c.lineCap = 'round'; c.setLineDash([]);
  for (const d of both ? [hi, lo] : [hi]) {
    const far = on ? Math.sign(d) * Math.min(Math.abs(d), 90 / px) : d, b = project(o.map((v, i) => v + n[i] * far)), dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    if (L < 6) continue;                                     // (looked at along the cut)
    const ux = dx / L, uy = dy / L, w = Math.min(9, L * 0.6);
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0] - ux * w * 0.8, b[1] - uy * w * 0.8); c.stroke();
    c.beginPath(); c.moveTo(b[0], b[1]); c.lineTo(b[0] - ux * w - uy * w * 0.5, b[1] - uy * w + ux * w * 0.5); c.lineTo(b[0] - ux * w + uy * w * 0.5, b[1] - uy * w - ux * w * 0.5); c.closePath(); c.fill();
  }
}
/* a new extrude up to a face goes towards it: Opposite direction set by the side of its start the face is on (a cut goes
   against the normal unless it is ticked), until it is ticked or unticked by hand. True when it changed */
async function faceWay(E) {
  const f = E.f, from = f.sketch || (f.faces && f.faces[0]);
  if (!E.isNew || E.ownWay || f.type !== 'extrude' || f.end !== 'upto' || !f.upto || !from) return false;
  let d;
  try { d = await kernelAsk('side', { from, ref: f.upto }); } catch (err) { return false; }
  const flip = (d < 0) !== (f.op === 'remove');
  if (app.editing !== E || E.ownWay || Math.abs(d) < 1e-6 || flip === !!f.flip) return false;
  f.flip = flip;
  return true;
}
const wayAgain = E => faceWay(E).then(x => { if (x) { showDialog(); regenSoon(0); } });
/* a ref for a pick: planes and regions as they are, model items from the kernel */
export async function refFor(s) {
  if (s.kind === 'plane') return s.std ? { std: s.std } : { feature: s.feature };
  if (s.kind === 'face' || s.kind === 'edge' || s.kind === 'vertex' || s.kind === 'part') { try { const [r] = await kernelAsk('refs', { picks: [s] }); if (s.kind === 'face' && r.type !== 'plane' && app.editing && /plane|sketch/.test(app.editing.field && app.editing.field.kind)) return null; return r; } catch (err) { return null; } }
  return null;
}
/* ---------- picks into the active field ---------- */
export function fieldWants() { const E = app.editing; return E && E.field ? E.field.kind : null; }
/* (again: the second press of a double-click in the view, which would take out again what the first put in) */
export async function fieldPick(p, again) {
  const E = app.editing;
  if (!E || !E.field || !p) return false;
  if (again && E.f.type !== 'hole') return true;
  const f = E.f, k = E.field.key, kind = E.field.kind;
  if (f.type === 'hole' && (p.kind === 'holeAt' || p.kind === 'face') && kind === 'sketch') { await holeClick(p); return true; }
  if (p.kind === 'sketch') { if (!sketchRow(E, p.sketch)) return true; } else if (kind === 'regions') {
    if (p.kind === 'face' && f.type === 'extrude') {
      // a face of the model, pushed as it is: flat ones only; it takes the place of a sketch's regions
      const r = await refFor(p);
      if (!r) return true;
      if (r.type && r.type !== 'plane') { toast('Only a flat face can be extruded', true); return true; }
      E.auto = false; f.sketch = null; f.regions = [];
      const i = f.faces.findIndex(x => Math.hypot(...x.pt.map((v, j) => v - r.pt[j])) < 1e-6);
      if (i >= 0) f.faces.splice(i, 1); else f.faces.push(r);
      await faceWay(E);
      showDialog(); regenSoon(120);
      return true;
    }
    if (p.kind !== 'region') return false;
    E.auto = false; if (f.faces) f.faces = [];
    if (f.sketch !== p.sketch) { f.sketch = p.sketch; f.regions = [p.pt]; }
    else { const R = regionsShown(app.doc.features.find(x => x.id === p.sketch)), mine = regionAt(R, p.pt), i = f.regions.findIndex(q => regionAt(R, q) === mine); if (i >= 0) f.regions.splice(i, 1); else f.regions.push(p.pt); }
    if (f.axis && typeof f.axis === 'object' && f.axis.sketch && f.axis.sketch !== f.sketch) f.axis = null;
  } else if (kind === 'sections') {
    if (p.kind !== 'region') return false;
    const i = f.sections.findIndex(s => s.sketch === p.sketch);
    if (i >= 0) f.sections.splice(i, 1); else f.sections.push({ sketch: p.sketch, regions: [p.pt] });
  } else if (kind === 'sketchLine') {
    if (p.kind === 'axis') { f.axis = p.axis; showDialog(); regenSoon(120); return true; }
    if (p.kind !== 'sketchEnt') return false;
    if (f.sketch && p.sketch !== f.sketch) { toast('The axis must be a line of the same sketch', true); return true; }
    f.axis = { e: p.ent };
  } else if (kind === 'sketch') {
    if (p.kind !== 'sketchEnt' && p.kind !== 'region') return false;
    f[k] = p.sketch; if (f.type === 'hole') noMade(E);
  } else if (kind === 'plane') {
    const r = await refFor(p);
    if (!r) { toast('Choose a plane or a flat face', true); return true; }
    if (E.sketchPlane) { const sf = E.f; app.editing = null; hideDialog(); sf.plane = r; startSketch(sf, E.at, true); return true; }
    f[k] = r;
  } else if (kind === 'parts' || kind === 'features') {
    const id = kind === 'parts' ? p.part : p.feature;
    if (!id || (kind === 'parts' && !p.part) || (kind === 'features' && p.kind !== 'feature')) return false;
    const L = f[k], i = L.indexOf(id);
    if (i >= 0) L.splice(i, 1); else L.push(id);
  } else {
    // model edges and faces
    if (!(p.kind === 'edge' || p.kind === 'face' || p.kind === 'vertex')) return false;
    if ((kind === 'faces' || kind === 'face') && p.kind !== 'face') return false;
    if (kind === 'edge' && p.kind !== 'edge') return false;
    const r = await refFor(p);
    if (!r) return true;
    if (kind === 'face' || kind === 'edge') f[k] = r;
    else {
      const L = f[k], same = x => x.kind === r.kind && Math.hypot(...x.pt.map((v, j) => v - r.pt[j])) < 1e-6, i = L.findIndex(same);
      if (i >= 0) L.splice(i, 1); else { L.push(r); if (kind === 'edges' && r.kind === 'face') toast('The whole face is chosen: every edge round it. Click an edge for just that one (turn the part if it is behind).'); }
    }
  }
  if (k === 'upto' || kind === 'regions') await faceWay(E);
  if (app.editing !== E) return true;
  showDialog(); regenSoon(120);
  return true;
}
/* a sketch clicked in the feature list, into the box that asks for one or for its regions (those a new feature would start
   with). False if nothing came of it */
function sketchRow(E, id) {
  const f = E.f, kind = E.field.kind, sk = app.doc.features.find(x => x.id === id);
  if (!sk) return false;
  if (app.doc.features.indexOf(sk) >= E.at) { toast(sk.name + ' comes after ' + f.name + ' in the list, so it cannot be used here', true); return false; }
  if (kind === 'sketch') { f[E.field.key] = id; if (f.type === 'hole') noMade(E); return true; }
  const i = kind === 'sections' ? f.sections.findIndex(s => s.sketch === id) : -1;
  if (i >= 0) { f.sections.splice(i, 1); return true; }
  // (the one it is of already keeps the regions chosen)
  if (kind === 'regions' && f.sketch === id && f.regions.length) return false;
  const pts = splitDefaultPts(sk, f.type === 'extrude' && f.op === 'remove');
  if (!pts.length) { toast(sk.name + ' has no closed shape in it', true); return false; }
  if (kind === 'sections') { f.sections.push({ sketch: id, regions: pts }); return true; }
  if (f.sketch !== id && f.axis && typeof f.axis === 'object') f.axis = null;
  E.auto = true; if (f.faces) f.faces = [];
  f.sketch = id; f.regions = pts;
  return true;
}
/* another sketch chosen for a Hole, or none: the one made for it goes */
const noMade = E => Object.assign(E, { made: null, frame: null, other: null, autoSk: false });
/* is this pick already in the active field (the view shows it chosen) */
export function fieldHas(p) {
  const E = app.editing;
  if (!E) return false;
  const f = E.f;
  if (p.kind === 'part') return Object.values(f).some(v => Array.isArray(v) && v.includes(p.part));
  return false;
}
function activate(key) {
  const E = app.editing;
  if (!E) return;
  const fd = E.sketchPlane ? ['plane', 'Sketch plane', 'sel', { pick: 'plane' }] : (FEATURE_FORMS[E.f.type] || []).find(x => x[0] === key);
  E.field = fd ? { key, kind: pickOf(fd, E.f) } : null;
  // the filter follows the field: model picks only of the kind it takes
  showDialog(); emit('editing');
}
/* ---------- the panel ---------- */
/* a draft angle no side can have, typed now: refused (one saved so is left, and makes what it made). '' if there is none */
function badDraft(E, v) {
  const f = E.f, old = E.isNew ? null : app.doc.features[E.at];
  if (f.type !== 'extrude' || (old && old.draft === f.draft)) return '';
  if (v === undefined) { try { v = evalExpr(f.draft, app.result ? app.result.vars : {}, 'ang'); } catch (err) { return ''; } }
  return Math.abs(v) >= 90 - 1e-9 ? 'the draft angle must be less than 90°' : '';
}
function exprField(f, key, label, unit) {
  const vars = app.result ? app.result.vars : {}, badAt = v => (key === 'draft' ? badDraft(app.editing, v) : '');
  let val = '', bad = '';
  try { val = evalExpr(f[key], vars, unit); bad = badAt(val); } catch (err) { bad = err.message; }
  const inp = h('input', { type: 'text', value: f[key], spellcheck: 'false', 'data-key': key, id: 'fd-' + key, class: bad ? 'bad' : null, 'aria-invalid': bad ? 'true' : null });
  const note = h('span', { class: 'cad-fval' + (bad ? ' bad' : '') }, bad || (exprIsFormula(f[key]) ? '= ' + fmtNum(val) + (unit === 'len' ? ' mm' : unit === 'ang' ? '°' : '') : ''));
  inp.addEventListener('input', () => { f[key] = inp.value; let b = ''; try { const v = evalExpr(inp.value, vars, unit); note.textContent = exprIsFormula(inp.value) ? '= ' + fmtNum(v) + (unit === 'len' ? ' mm' : unit === 'ang' ? '°' : '') : ''; b = badAt(v); if (b) note.textContent = b; } catch (err) { b = err.message; note.textContent = b; } inp.classList.toggle('bad', !!b); note.classList.toggle('bad', !!b); regenSoon(250); });
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); okDialog(); } });
  const row = h('div', { class: 'cad-frow' }, h('label', { for: 'fd-' + key }, label), inp, note);
  if (key === 'draft') { tipOn(row.firstChild, DRAFT_SAYS); tipOn(inp, DRAFT_SAYS); }
  return row;
}
function selField(E, fd) {
  const [key, label] = fd, f = E.f, kind = pickOf(fd, f), v = f[key], words = SEL_WORDS[kind] || ['item', 'items'];
  let n = Array.isArray(v) ? v.length : v ? 1 : 0, what;
  if (kind === 'regions' && f.faces && f.faces.length) { n = f.faces.length; what = n + ' ' + (n === 1 ? 'face' : 'faces') + ' of the model'; }
  else if (kind === 'regions') { n = f.regions.length; what = n ? n + ' ' + (n === 1 ? 'region' : 'regions') + ' of ' + sketchName(f.sketch) : ''; }
  else if (kind === 'sketch' && f.type === 'hole') { const m = holePoints(E).length; n = v ? 1 : 0; what = v ? m + (m === 1 ? ' hole: the point of ' : ' holes: the points of ') + sketchName(v) : ''; }
  else if (kind === 'sketch') what = v ? sketchName(v) : '';
  else if (kind === 'plane') what = v ? (v.std ? STD_PLANES[v.std].name + ' plane' : v.feature ? sketchName(v.feature) : planeWords(v)) : '';
  else if (kind === 'sketchLine') what = v ? axisWords(f) : '';
  else if (kind === 'sections') what = f.sections.map(s => sketchName(s.sketch)).join(', ');
  else if (kind === 'features') what = v.map(id => sketchName(id)).join(', ');
  else if (kind === 'parts') what = v.map(id => partName(id)).join(', ');
  else what = n ? n + ' ' + (n === 1 ? words[0] : words[1]) : '';
  const on = E.field && E.field.key === key, atHole = kind === 'sketch' && f.type === 'hole';
  const box = h('div', { class: 'cad-selbox' + (on ? ' on' : '') + (n ? '' : ' empty'), role: 'button', tabindex: '0', 'data-key': key, id: 'fs-' + key, 'aria-pressed': String(on),
    title: atHole ? 'Click a flat face in the view where a hole goes, or a sketch with points in the view or the feature list' : (on ? 'Click ' : 'Click here, then ') + words[1] + (kind === 'features' ? ' in the feature list' : ' in the view' + (SKETCH_BOXES.includes(kind) ? ', or a sketch in the feature list' : '')),
    onclick: () => activate(key) }, (what && on && kind === 'regions' ? what + (f.type === 'extrude' ? ' · click a region or a flat face in the view to add it or take it out' : ' · click a region in the view to add it or take it out') : what) || (on ? atHole ? 'Click the face where the hole goes' : 'Click ' + (kind === 'regions' && f.type === 'extrude' ? 'regions of a sketch or flat faces of the model' : words[1]) + (kind === 'features' ? ' in the feature list' : kind === 'sketch' ? ' in the view or the feature list' : ' in the view') : 'Nothing chosen'));
  const clear = n ? h('button', { type: 'button', class: 'cad-selclear', title: 'Clear', 'aria-label': 'Clear ' + label, onclick: e => { e.stopPropagation(); f[key] = Array.isArray(v) ? [] : null; if (key === 'regions') { f.sketch = null; if (f.faces) f.faces = []; } if (atHole) noMade(E); activate(key); regenSoon(0); } }, '×') : null;
  // (the axes by name too: the origin may be out of the view)
  const axes = kind === 'sketchLine' ? h('div', { class: 'cad-axes', role: 'group', 'aria-label': 'Or an axis through the origin' }, ...['x', 'y', 'z'].map(k => h('button', { type: 'button', class: 'rt-btn', 'data-axis': k, 'aria-pressed': String(v === k), onclick: () => { f.axis = k; showDialog(); regenSoon(0); } }, k + ' axis'))) : null;
  return h('div', { class: 'cad-frow sel' }, h('label', null, label), h('div', { class: 'cad-selwrap' }, box, clear), axes || '');
}
/* the boxes a sketch's row in the feature list can be clicked into */
export const SKETCH_BOXES = ['sketch', 'regions', 'sections'];
const sketchName = id => { const f = app.doc.features.find(x => x.id === id) || (app.editing && app.editing.f.id === id ? app.editing.f : app.editing && app.editing.made && app.editing.made.id === id ? app.editing.made : null); return f ? f.name : '—'; };
const partName = id => { const ps = app.result ? app.result.parts : [], i = ps.findIndex(p => p.id === id); return i >= 0 ? partLook(app.doc, id, i).name : id; };
/* an Import feature's file: chosen from this computer or the cloud folders; one from the folders says so, with the
   newer upload when there is one, to take in (never taken in unasked) */
function fileRow(f, label) {
  const take = async (fl, src) => { const no = await notModel(fl); if (no) { toast(no, true); return; } const d = await importData(fl); f.file = fl.name; f.data = d.data; f.format = d.format; f.name = 'Import ' + fl.name.replace(/\.(step|stp|stl)$/i, ''); if (src) f.src = src; else delete f.src; showDialog(); regenSoon(0); };
  const from = f.src ? h('p', { class: 'rt-subsmall' }, 'From “' + f.src.name + '” in your files, version ' + f.src.v + '.') : null;
  if (from) newerCloudFile(f.src).then(v => { if (!v || !from.isConnected) return; from.append(' ', h('button', { type: 'button', class: 'rt-link', onclick: async () => {
    try { const got = await readCloudFile(f.src.id); await take(new File([got.bytes], f.src.name), Object.assign({}, f.src, { v: got.version || v })); } catch (err) { toast('Could not read “' + f.src.name + '”: ' + err.message, true); }
  } }, 'Version ' + v + ' is there now: take it in')); });
  return h('div', { class: 'cad-frow' }, h('label', null, label), h('div', null, f.file || 'No file', ' ',
    h('button', { type: 'button', class: 'rt-btn', onclick: () => chooseFile({ kinds: ['step', 'stl'], title: 'A STEP or STL file to import' }).then(got => { if (got) take(got.file, got.src); }) }, 'Choose…'), from));
}
/* the regions of its sketch a new feature did not take of itself, said while a click would put one in. Only those with
   something chosen inside them, as the ring between two outlines: a plain hole left open is what is wanted */
function leftOut(E) {
  const f = E.f, sk = (E.auto || E.asks) && E.field && E.field.kind === 'regions' && f.regions.length && app.doc.features.find(x => x.id === f.sketch);
  if (!sk) return '';
  const R = regionsShown(sk), took = new Set(f.regions.map(q => regionAt(R, q))), n = R.filter(r => !took.has(r) && f.regions.some(q => inside(r.outer, q))).length;
  return n ? '. ' + n + (n === 1 ? ' region is left out: click it to add it' : ' regions are left out: click one to add it') : '';
}
/* a new feature that took every region of a sketch whose shapes cut one another: no rule says which pieces were meant, so it
   is said that all of them are taken. Two regions cut from one another have a step of their outlines in common */
const CUT_UP = new WeakMap();
function allTaken(E) {
  const f = E.f, sk = E.isNew && E.auto && f.regions.length > 1 && !(f.faces && f.faces.length) && app.doc.features.find(x => x.id === f.sketch);
  if (!sk || E.nest) return null;
  const R = regionsCached(sk);
  if (!CUT_UP.has(R)) { const steps = new Set(), key = (p, q) => p.join() + '>' + q.join(); for (const r of R) r.outer.forEach((p, i) => steps.add(key(p, r.outer[(i + 1) % r.outer.length]))); CUT_UP.set(R, R.some(r => r.outer.some((p, i) => steps.has(key(r.outer[(i + 1) % r.outer.length], p))))); }
  return CUT_UP.get(R) ? h('p', { class: 'cad-fhelp', id: 'allTaken' }, 'The shapes cross, so ' + (f.regions.length === regionsShown(sk).length ? 'all ' : '') + f.regions.length + ' pieces are taken. Click a piece in the view to leave it out.') : null;
}
/* the place in a region furthest from its outlines, for its number (of a few hundred tried: a grid, and the middles between
   its outline and the nearest hole) */
const ROOMY = new WeakMap();
function roomiest(r) {
  if (ROOMY.has(r)) return ROOMY.get(r);
  const rings = [r.outer, ...r.holes], step = Math.max(1, Math.floor(r.outer.length / 24)), xs = r.outer.map(p => p[0]), ys = r.outer.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, t = Math.max(...ys) - y0, tries = [r.pt];
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) tries.push([x0 + w * i / 12, y0 + t * j / 12]);
  const holes = r.holes.flat(); if (holes.length) for (let i = 0; i < r.outer.length; i += step) { const a = r.outer[i], b = holes.reduce((m, q) => (Math.hypot(q[0] - a[0], q[1] - a[1]) < Math.hypot(m[0] - a[0], m[1] - a[1]) ? q : m)); tries.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); }
  // (of places as good, the one furthest right: the panel is on the left)
  tries.sort((a, b) => b[0] - a[0]);
  let best = r.pt, bd = -1;
  for (const q of tries) {
    if (q !== r.pt && regionAt([r], q) !== r) continue;
    let d = Infinity;
    for (const L of rings) for (let i = 0; i < L.length && d > bd; i++) { const a = L[i], b = L[(i + 1) % L.length], u = b[0] - a[0], v = b[1] - a[1], k = Math.max(0, Math.min(1, ((q[0] - a[0]) * u + (q[1] - a[1]) * v) / (u * u + v * v || 1))); d = Math.min(d, Math.hypot(q[0] - a[0] - u * k, q[1] - a[1] - v * k)); }
    if (d > bd * 1.001) { bd = d; best = q; }
  }
  ROOMY.set(r, best);
  return best;
}
/* shapes inside shapes, taken by the usual rule (every other one, from the outermost in) with a ring left out between two
   that are taken: which are meant cannot be told from the sketch, so it is asked. Every region of the sketch, the largest
   first, and whether it is taken; null when there is nothing to ask. Asked once, it stays asked while the panel is open */
function nestOf(E) {
  const f = E.f, sk = E.isNew && Array.isArray(f.regions) && !(f.faces && f.faces.length) && app.doc.features.find(x => x.id === f.sketch);
  if (!sk) return null;
  const R = regionsShown(sk), key = JSON.stringify(f.regions) + E.auto;
  if (E.nest && E.nest.R === R && E.nest.key === key) return E.nest;
  const took = new Set(f.regions.map(q => regionAt(R, q)));
  if (E.auto && f.regions.length) E.asks = R.some(r => !took.has(r) && f.regions.some(q => inside(r.outer, q))) ? sk.id : null;
  if (E.asks !== sk.id) return null;
  const area = L => Math.abs(L.reduce((s, p, i) => { const q = L[(i + 1) % L.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  return { id: sk.id, R, key, rows: R.map(r => ({ r, a: area(r.outer), on: took.has(r), spot: roomiest(r), pt: r.pt.map(v => +v.toFixed(6)) })).sort((x, y) => y.a - x.a) };
}
const NEST_ROWS = 12;
function nestRows(E) {
  const { id, rows } = E.nest, left = rows.filter(x => !x.on).length, lit = x => { app.hover = x ? { kind: 'region', sketch: id, pt: x.pt } : null; emit('hover'); };
  return h('div', { class: 'cad-ask', id: 'nestAsk' }, h('p', null, 'These shapes lie inside one another. Tick the regions you want.'),
    ...rows.slice(0, NEST_ROWS).map((x, i) => h('label', { class: 'cad-frow check', onmouseenter: () => lit(x), onmouseleave: () => lit(null) },
      h('input', { type: 'checkbox', 'data-nest': String(i + 1), checked: x.on ? true : null, onchange: () => { E.field = { key: 'regions', kind: 'regions' }; fieldPick({ kind: 'region', sketch: id, pt: x.pt }); } }), 'Region ' + (i + 1), h('span', { class: 'cad-nest' + (x.on ? '' : ' out') }, x.on ? 'taken' : 'left out'))),
    rows.length > NEST_ROWS ? h('p', null, 'And ' + (rows.length - NEST_ROWS) + ' more, numbered in the view: click one there.') : null, h('p', { class: 'n' }, (rows.length - left) + ' taken, ' + left + ' left out'));
}
/* the same regions told apart in the view: numbered, those left out hatched */
function nestOverlay(c, E) {
  const F = app.result && app.result.frames[E.nest.id];
  if (!F) return;
  const P = uv => project(toWorld(F, uv));
  for (const { r, on: took } of E.nest.rows) if (!took) {
    c.save(); c.beginPath(); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const ring of [r.outer, ...r.holes]) { ring.forEach((p, i) => { const s = P(p); x0 = Math.min(x0, s[0]); x1 = Math.max(x1, s[0]); y0 = Math.min(y0, s[1]); y1 = Math.max(y1, s[1]); if (i) c.lineTo(s[0], s[1]); else c.moveTo(s[0], s[1]); }); c.closePath(); }
    c.clip('evenodd'); x0 = Math.max(x0, 0); y0 = Math.max(y0, 0); x1 = Math.min(x1, V.w); y1 = Math.min(y1, V.h);
    c.strokeStyle = 'rgba(120,128,138,0.75)'; c.lineWidth = 1; c.beginPath();
    for (let x = x0 - (y1 - y0); x < x1; x += 9) { c.moveTo(x, y1); c.lineTo(x + y1 - y0, y0); }
    c.stroke(); c.restore();
  }
  c.font = '600 11px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  E.nest.rows.forEach(({ spot, on: took }, i) => { const q = P(spot); c.beginPath(); c.arc(q[0], q[1], 9, 0, 7); c.fillStyle = took ? '#c2660f' : '#fff'; c.fill(); c.strokeStyle = took ? '#fff' : '#5a626c'; c.lineWidth = 1.5; c.stroke(); c.fillStyle = took ? '#fff' : '#3a4048'; c.fillText(String(i + 1), q[0], q[1] + 0.5); });
}
/* an Add's preview: the parts it joins, which would otherwise go unseen until it is made */
function joins() {
  const P = app.result && app.result.preview, L = (P && P.into) || [];
  return L.length ? ': joined to ' + (L.length > 3 ? L.length + ' parts' : L.join(L.length > 2 ? ', ' : ' and ')) : '';
}
/* what a feature's preview says of it, and how it is shown: [words, class] */
function repWords(rep) {
  const E = app.editing, steep = E && !E.sketchPlane && badDraft(E);
  if (steep) return [steep, ' bad'];
  if (!rep) return ['Working…', ''];
  if (!rep.ok && E && E.f.type === 'hole' && holeAsk(E)) return [holeAsk(E), ' ask'];
  if (!rep.ok) return [rep.error, ' bad'];
  const I = rep.info || {};
  if (I.warn) return ['⚠ ' + I.warn + (I.away && E && (!E.isNew || E.ownWay) ? ', or turn Opposite direction ' + (E.f.flip ? 'off' : 'on') : ''), ' warn'];
  if (I.skipped) return [I.skipped + (I.skipped === 1 ? ' edge does' : ' edges do') + ' not fit this size and ' + (I.skipped === 1 ? 'is' : 'are') + ' left square; ' + I.edges + ' done', ' warn'];
  return [(I.made && I.made.length ? 'Makes ' + I.made.length + ' part' + (I.made.length === 1 ? '' : 's') : 'Ready' + joins()) + (E ? leftOut(E) : ''), ''];
}
export function showDialog() {
  const E = app.editing, box = document.getElementById('featureDialog');
  if (!E) { hideDialog(); return; }
  const f = E.f, rows = [];
  E.nest = E.sketchPlane ? null : nestOf(E);
  if (E.sketchPlane) {
    rows.push(h('p', { class: 'cad-fhelp' }, 'Click a plane, or a flat face of a part, to sketch on.'), selField(E, ['plane', 'Sketch plane', 'sel', { pick: 'plane' }]));
  } else for (const fd of FEATURE_FORMS[f.type] || []) {
    const [key, words, kind, more] = fd, label = typeof words === 'function' ? words(f) : words;
    if (more && more.show && !more.show(f)) continue;
    if (kind === 'expr') rows.push(exprField(f, key, label, more.unit));
    else if (kind === 'sel') { rows.push(selField(E, fd)); if (f.type === 'hole' && key === 'sketch') rows.push(holeRows(E)); if (key === 'regions') { const all = E.nest ? nestRows(E) : allTaken(E); if (all) rows.push(all); } }
    else if (kind === 'check') rows.push(h('label', { class: 'cad-frow check' }, h('input', { type: 'checkbox', 'data-key': key, id: 'fd-' + key, checked: f[key] ? true : null, onchange: e => { f[key] = e.target.checked; if (key === 'flip') E.ownWay = true; if (key === 'two') secondDir(E); showDialog(); regenSoon(0); } }), label));
    else if (kind === 'select') { const s = h('select', { 'data-key': key, id: 'fd-' + key, onchange: e => { f[key] = e.target.value; if (f.type === 'hole' && (key === 'size' || key === 'kind' || key === 'optic' || key === 'layout')) holeSizeDefaults(f, key); if (f[key] === 'upto' && (key === 'end' || key === 'end2')) activate(key === 'end' ? 'upto' : 'upto2'); else if (E.field && /^upto/.test(E.field.key) && f[E.field.key === 'upto' ? 'end' : 'end2'] !== 'upto') activate('regions'); else showDialog(); regenSoon(0); } }, ...(typeof more.options === 'function' ? more.options(f) : more.options).map(([v, t]) => h('option', { value: v, selected: f[key] === v ? true : null }, t))); const means = /^end2?$/.test(key) && END_SAYS[f[key]]; if (means) s.setAttribute('aria-describedby', 'fw-' + key); rows.push(h('div', { class: 'cad-frow' }, h('label', { for: 'fd-' + key }, label), s, means ? h('span', { class: 'cad-means', id: 'fw-' + key }, means) : null)); }
    else if (kind === 'seg') rows.push(h('div', { class: 'cad-seg', role: 'radiogroup', 'aria-label': featureLabel(f.type) + ' kind' }, ...more.options.map(([v, t]) => h('button', { type: 'button', role: 'radio', 'data-key': key, 'data-val': v, 'aria-checked': String(f[key] === v), class: f[key] === v ? 'on' : null, onclick: () => { f[key] = v; if (key === 'of') f.items = []; if (key === 'op' && E.auto) { const sk = app.doc.features.find(x => x.id === f.sketch); if (sk) f.regions = f.split ? splitDefaultPts(sk, f.type === 'extrude' && v === 'remove') : defaultRegionPts(sk.ents, v === 'remove'); } if (E.field) activate(E.field.key); else showDialog(); regenSoon(0); if (key === 'op') wayAgain(E); } }, t))));
    else if (kind === 'file') rows.push(fileRow(f, label));
  }
  const rep = app.result && app.result.preview && app.result.preview.rep;
  const [says, how] = repWords(rep), status = E.sketchPlane ? null : h('p', { class: 'cad-fstatus' + how, id: 'featureStatus', role: 'status' }, says);
  const at = box.querySelector('.cad-fbody'), down = at && !box.hidden ? at.scrollTop : 0;
  tipOff();
  const name = h('input', { type: 'text', class: 'cad-fname', value: f.name, 'aria-label': 'The feature’s name', spellcheck: 'false', onchange: e => { f.name = e.target.value.trim() || f.name; } });
  box.replaceChildren(...[h('div', { class: 'cad-fhead' }, h('span', { class: 'cad-fkind', 'data-icon': f.type }, E.sketchPlane ? 'Sketch' : featureLabel(f.type)), E.sketchPlane ? null : name),
    h('div', { class: 'cad-fbody' }, ...rows), status,
    h('div', { class: 'cad-factions' }, h('button', { type: 'button', class: 'rt-btn', id: 'featureCancel', onclick: () => closeDialog(false) }, 'Cancel'), E.sketchPlane ? null : h('button', { type: 'button', class: 'rt-btn primary', id: 'featureOk', onclick: okDialog }, '✓ OK'))].filter(Boolean));
  box.hidden = false;
  if (down) box.querySelector('.cad-fbody').scrollTop = down;      // (made again as a setting changes: as far down as it was)
  emit('icons', box); emit('editing');
}
function hideDialog() { tipOff(); const box = document.getElementById('featureDialog'); if (box) { box.hidden = true; box.replaceChildren(); } }
export function okDialog() {
  const E = app.editing;
  if (!E || E.sketchPlane) return;
  const f = E.f, rep = app.result && app.result.preview && app.result.preview.rep, steep = badDraft(E);
  E.okFor = null;
  // (what stopped it, said until it is put right: wireDialog)
  const then = E.then, no = words => { E.said = words; E.then = null; toast(words, true); };
  if (steep) { no('OK needs another value: ' + steep + '. Change it, or press Cancel.'); return; }
  // (a new one that cannot be made is not put in the list: the panel stays, saying why. A saved one can be left so. What
  // was typed just before OK is made first, to know: OK goes on by itself when it is)
  if (E.isNew && regenPending()) { E.okFor = JSON.stringify(f); const st = document.getElementById('featureStatus'); if (st) { st.textContent = 'Working…'; st.className = 'cad-fstatus'; } return; }
  if (E.isNew && f.type === 'hole' && holeAsk(E)) { no(holeAsk(E) + ', then press OK.'); return; }
  if (E.isNew && rep && rep.id === f.id && !rep.ok) {
    no(/^it makes nothing/.test(rep.error) ? featureLabel(f.type) + ' makes nothing as it is. Change what it takes or how far it goes, or press Cancel.' : featureLabel(f.type) + ' cannot be made yet: ' + repWords(rep)[0] + '. Change it, or press Cancel.');
    return;
  }
  if (f.type === 'lpattern') oneRow(f);
  if (f.type === 'hole' && !f.flip) delete f.flip;
  // (a Hole's sketch in hand goes into the list with it: a new one just before it, one from the list where it was)
  const made = f.type === 'hole' ? E.made : null, changedMade = !!made && (E.madeAt < 0 || JSON.stringify(made) !== JSON.stringify(app.doc.features[E.madeAt]));
  if (!E.isNew && JSON.stringify(f) === E.was && !changedMade) { closeDialog(); if (then) then(); return; }       // (nothing changed: no step to undo)
  checkpoint();
  if (changedMade && E.madeAt >= 0) { made.hide = app.doc.features[E.madeAt].hide; if (!made.hide) delete made.hide; carryRegions(app.doc, made.id, app.doc.features[E.madeAt].ents, made.ents); app.doc.features[E.madeAt] = made; }
  if (changedMade && E.madeAt < 0) {
    made.hide = true; app.doc.features.splice(E.at, 0, made); E.at++;
    if (app.doc.rollback !== null) app.doc.rollback++;
  }
  if (E.isNew) {
    app.doc.features.splice(E.at, 0, f);
    if (app.doc.rollback !== null) app.doc.rollback = Math.min(app.doc.features.length, app.doc.rollback + 1);
    // the sketches a feature uses are hidden, as what they drew is now the part's: its profiles, a sweep's path, a hole's points
    for (const id of [f.sketch, f.path, ...(f.sections || []).map(s => s.sketch)]) { const sk = app.doc.features.find(x => x.id === id && x.type === 'sketch'); if (sk) sk.hide = true; }
  } else app.doc.features[E.at] = f;
  if (app.doc.rollback !== null && app.doc.rollback >= app.doc.features.length) app.doc.rollback = null;
  app.editing = null; app.kept = true; hideDialog(); emit('editing');
  changed();
  if (then) then();
}
export function closeDialog(regen) {
  app.editing = null; app.kept = false; hideDialog(); emit('editing');
  if (regen !== false || true) regenNow();
}
/* ---------- the Variables table ---------- */
let pressed = false;                                 // a mouse button is down
export function showVariables() {
  if (!editGate()) return;
  const dlg = document.getElementById('varsDialog'), body = document.getElementById('varsBody');
  // a value typed changes only what is worked out from it: the boxes stay as they are, so Tab goes on to the next
  const worked = () => {
    const { values, errors } = evalVars(app.doc.variables);
    app.doc.variables.forEach((v, i) => {
      const val = body.querySelector('[data-val="' + i + '"]'), use = body.querySelector('[data-use="' + i + '"]'), bad = errors[v.name] || '', by = varUses(app.doc, v.name);
      if (!val || !use) return;
      val.textContent = bad || fmtNum(values[v.name]) + (v.kind === 'len' ? ' mm' : v.kind === 'ang' ? '°' : ''); val.classList.toggle('bad', !!bad);
      use.textContent = by.length ? by.join(', ') : 'nothing yet';
    });
  };
  // (said in the dialog, under the row: a note on the page would be behind it)
  // (with the mouse pressed, as when the next box is clicked, only once the clicks are over: the window grows by a line, and
  // the box would move from under them)
  const refused = (row, why) => { if (pressed) { setTimeout(() => refused(row, why), 450); return; } const was = body.querySelector('.cad-varbad'); if (was) was.remove(); if (why) row.after(h('tr', { class: 'cad-varbad', role: 'alert' }, h('td', { colspan: '6' }, why))); };
  const draw = () => {
    const rows = app.doc.variables.map((v, i) => {
      const set = (k, x) => { checkpoint(); v[k] = x; changed(); worked(); };
      return h('tr', null,
        h('td', null, '#', h('input', { type: 'text', value: v.name, size: '10', 'aria-label': 'Name', 'data-var': 'name', onchange: e => { const n = e.target.value.trim().replace(/^#/, ''), row = e.target.closest('tr'); if (!/^[A-Za-z_][A-Za-z0-9_]{0,31}$/.test(n)) { refused(row, (n ? '“' + n + '” cannot be a name' : 'It needs a name') + ', so it is still #' + v.name + '. A name is letters, digits and _, starting with a letter.'); e.target.value = v.name; return; } refused(row, ''); e.target.value = n; if (n !== v.name) set('name', n); } })),
        h('td', null, h('input', { type: 'text', value: v.expr, size: '16', 'aria-label': 'Value', 'data-var': 'expr', onchange: e => set('expr', e.target.value) })),
        h('td', null, h('select', { 'aria-label': 'Kind', onchange: e => set('kind', e.target.value) }, ...[['len', 'Length'], ['ang', 'Angle'], ['num', 'Number']].map(([k, t]) => h('option', { value: k, selected: v.kind === k ? true : null }, t)))),
        h('td', { class: 'n', 'data-val': String(i) }), h('td', { class: 'use', 'data-use': String(i) }),
        h('td', null, h('button', { type: 'button', class: 'rt-btn quiet', 'aria-label': 'Delete #' + v.name, onclick: () => { checkpoint(); app.doc.variables.splice(i, 1); changed(); draw(); } }, '×')));
    });
    body.replaceChildren(h('table', { class: 'cad-table' }, h('thead', null, h('tr', null, h('th', null, 'Name'), h('th', null, 'Expression'), h('th', null, 'Kind'), h('th', null, 'Value'), h('th', null, 'Used by'), h('th', null, ''))), h('tbody', null, ...rows)),
      h('div', { class: 'rt-actions', style: 'justify-content:flex-start' }, h('button', { type: 'button', class: 'rt-btn', id: 'varAdd', onclick: () => { checkpoint(); let n = 1; while (app.doc.variables.some(v => v.name === 'v' + n)) n++; app.doc.variables.push({ name: 'v' + n, expr: '10 mm', kind: 'len' }); changed(); draw(); const all = body.querySelectorAll('[data-var="name"]'), last = all[all.length - 1]; last.focus(); last.select(); } }, 'Add a variable')));
    worked();
  };
  draw();
  if (!dlg.open) dlg.showModal();
}
/* ---------- the parts' looks: name, colour, material ---------- */
export function setPartLook(id, k, v) {
  if (!editGate()) { emit('doc'); return; }
  checkpoint();
  const p = app.doc.parts[id] || (app.doc.parts[id] = {});
  if (v === '' || v === null) delete p[k]; else p[k] = v;
  if (k === 'material') { const m = MATERIALS.find(x => x[0] === v); if (m) p.density = m[1]; }
  changed();
}
export function wireDialog() {
  window.addEventListener('pointerdown', () => { pressed = true; }, true);
  for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, () => { pressed = false; }, true);
  // which way a new Hole goes, as the kernel found it, and the plane of the sketch made for it
  on('model', () => {
    const E = app.editing, pv = app.result && app.result.preview;
    if (!E || !pv || !pv.rep || pv.rep.id !== E.f.id) return;
    if (pv.madeFrame && E.made) E.frame = pv.madeFrame;
    if (pv.flip === undefined || E.ownWay || !!E.f.flip === pv.flip) return;
    const waits = E.okFor === JSON.stringify(E.f), box = document.getElementById('fd-flip');
    E.f.flip = pv.flip; if (box) box.checked = pv.flip;
    if (waits) E.okFor = JSON.stringify(E.f);
  });
  on('model', () => { const E = app.editing, rep = app.result && app.result.preview && app.result.preview.rep; if (E && E.said && rep && rep.ok && !badDraft(E)) { toastOff(E.said); E.said = ''; } });
  on('model', () => { const st = app.editing && document.getElementById('featureStatus'), rep = app.result.preview && app.result.preview.rep; if (st && rep) { const [says, how] = repWords(rep); st.textContent = says; st.className = 'cad-fstatus' + how; } });
  // an OK that waited for the model: gone on with, unless something was changed since, or the model was not made
  on('model', () => { const E = app.editing; if (!E || !E.okFor || regenPending()) return; if (E.okFor === JSON.stringify(E.f)) okDialog(); else { E.okFor = null; E.then = null; } });
  on('busy', () => {
    if (app.editing && !app.busy && app.error) app.editing.okFor = null;
    const st = app.editing && document.getElementById('featureStatus'); if (st && !app.busy && app.error) { st.textContent = app.error === 'stopped' ? 'Stopped: change something to try again' : app.error; st.className = 'cad-fstatus bad'; }
  });
  document.getElementById('varsClose').addEventListener('click', () => document.getElementById('varsDialog').close());
  void FEATURE_KINDS;
}
