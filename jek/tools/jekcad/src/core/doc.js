import { evalExpr, evalVars, VAR_NAME } from './units.js';
import { normCons, normDims, sketchId, solveSketch } from './sketch.js';
import { normEnts } from './sketch-tools.js';
import { normAsm } from './assembly.js';
import { normDrawing } from './drawing.js';

/* ==========================================================================
   A Part Studio as a file (.jekcad, JSON): its Variables table, its feature list in order, the rollback bar, and its
   parts' names, colours and materials. There are no format migrations: every field has its default here (normDoc),
   so a file from an older JEKcad opens. The features hold what the person chose, never the geometry made from it:
   that is regenerated (engines/kernel.js) every time.
   ========================================================================== */
export const CAD_FORMAT = 'jekcad', CAD_VERSION = 1;
export const CAD_STORE_KEY = 'jek-cad-session-v1';
/* the kernel's files, served with the site (jek/assets/vendor/…/README.txt): the build JEKcad loads on first use */
export const KERNEL_DIR = '/jek/assets/vendor/replicad-opencascadejs/1.2.1/';
/* the three standard planes, as Onshape's and every CAD program's: z up; each its origin, x and y in the plane, and normal */
export const STD_PLANES = {
  top: { name: 'Top', o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] },
  front: { name: 'Front', o: [0, 0, 0], x: [1, 0, 0], y: [0, 0, 1], n: [0, -1, 0] },
  right: { name: 'Right', o: [0, 0, 0], x: [0, 1, 0], y: [0, 0, 1], n: [1, 0, 0] },
};
/* materials and their densities, g/cm³ (in the list a part's is chosen from: the metals, the plastics, then the glasses) */
export const MATERIALS = [
  ['Aluminium 6061', 2.70], ['Aluminium 7075', 2.81], ['Steel, mild', 7.85], ['Stainless steel 304', 8.00], ['Stainless steel 316', 8.00],
  ['Brass', 8.50], ['Copper', 8.96], ['Titanium Ti-6Al-4V', 4.43], ['Invar 36', 8.05], ['ABS', 1.04], ['PLA', 1.24], ['Nylon (PA12)', 1.01],
  ['PEEK', 1.32], ['Acetal (POM)', 1.41], ['Acrylic (PMMA)', 1.18], ['N-BK7 glass', 2.51], ['Fused silica', 2.20], ['Macor', 2.52],
];
export const MATERIAL_GROUPS = [['Metals', 0, 9], ['Plastics', 9, 15], ['Glass and ceramic', 15, 18]];
export const PART_COLOURS = ['#9aa7b4', '#e0892e', '#5b8fd1', '#6aa56a', '#c75a5a', '#b48ad0', '#d6b44a', '#4fb3b0'];
/* those of a Part Studio begun since 24 Dec 2026 (palette: 2 in it): none is near the orange of what is selected. One
   without the mark keeps the colours it always had */
export const PART_COLOURS2 = ['#9aa7b4', '#5b8fd1', '#6aa56a', '#c75a5a', '#b48ad0', '#b5c96a', '#4fb3b0', '#a8587f'];
/* the features, as the feature list names them, and each one's settings and their defaults */
export const FEATURE_KINDS = {
  sketch: { label: 'Sketch', defaults: { plane: { std: 'top' }, ents: [], cons: [], dims: [] } },
  plane: { label: 'Plane', defaults: { ref: { std: 'top' }, offset: '10 mm', flip: false } },
  extrude: { label: 'Extrude', defaults: { sketch: null, regions: [], split: false, faces: [], op: 'add', end: 'blind', depth: '10 mm', flip: false, upto: null, second: false, end2: 'blind', depth2: '10 mm', upto2: null, draft: '0 deg', targets: [] } },
  revolve: { label: 'Revolve', defaults: { sketch: null, regions: [], split: false, axis: null, op: 'new', kind: 'full', angle: '360 deg', flip: false, targets: [] } },
  sweep: { label: 'Sweep', defaults: { sketch: null, regions: [], split: false, path: null, op: 'new', targets: [] } },
  loft: { label: 'Loft', defaults: { sections: [], split: false, op: 'new', ruled: false, targets: [] } },
  fillet: { label: 'Fillet', defaults: { edges: [], radius: '2 mm' } },
  chamfer: { label: 'Chamfer', defaults: { edges: [], distance: '1 mm' } },
  shell: { label: 'Shell', defaults: { faces: [], thickness: '1 mm', outward: false } },
  hole: { label: 'Hole', defaults: { sketch: null, kind: 'simple', size: 'M6', fit: 'normal', threadDepth: '12 mm', dia: '5 mm', end: 'through', depth: '10 mm', tip: true, cbDia: '9 mm', cbDepth: '3 mm', csDia: '10 mm', csAngle: '90 deg', targets: [] } },
  lpattern: { label: 'Linear pattern', defaults: { of: 'features', items: [], dir: 'x', dirRef: null, flip: false, count: '3', spacing: '20 mm' } },
  cpattern: { label: 'Circular pattern', defaults: { of: 'features', items: [], axis: 'z', axisRef: null, count: '6', angle: '360 deg' } },
  mirror: { label: 'Mirror', defaults: { of: 'features', items: [], plane: { std: 'right' } } },
  boolean: { label: 'Boolean', defaults: { op: 'union', targets: [], tools: [], keep: false } },
  // whole parts taken away (a feature like any other: undone, suppressed, rolled before, edited)
  delete: { label: 'Delete part', defaults: { targets: [] } },
  thread: { label: 'Thread', defaults: { faces: [], size: 'M6', full: true, length: '10 mm' } },
  import: { label: 'Import', defaults: { file: '', format: 'step', data: '' } },
};
/* a Linear pattern's second direction: fields it has only while that is switched on (two), so a pattern of one row is
   written as it always was */
export const SECOND_DIR = { two: true, dir2: 'y', dirRef2: null, flip2: false, count2: '3', spacing2: '20 mm' };
export const featureLabel = t => (FEATURE_KINDS[t] ? FEATURE_KINDS[t].label : t);
const isStr = (v, n) => typeof v === 'string' && v.length <= (n || 200);
const exprOr = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? String(v) : isStr(v, 400) ? v : d);
const refOk = r => r && typeof r === 'object' && (isStr(r.part, 60) || r.kind === 'part' || r.std);
/* a ref as it is kept. out (a face's, from refOf in the kernel): its plane faces out of the part; a ref from before has none */
const cleanRef1 = r => { const o = JSON.parse(JSON.stringify(r)); if ('out' in o && !(o.out === true && o.kind === 'face')) delete o.out; return o; };
const cleanRefs = (a, n) => (Array.isArray(a) ? a.filter(refOk).slice(0, n || 2000).map(cleanRef1) : []);
const ptsOk = a => (Array.isArray(a) ? a.filter(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)).slice(0, 400) : []);
/* a plane reference: a standard plane, a planar face, or a Plane feature */
const normPlaneRef = (p, d) => (p && typeof p === 'object' ? (STD_PLANES[p.std] ? { std: p.std } : isStr(p.feature, 40) ? { feature: p.feature } : refOk(p) && p.kind === 'face' ? cleanRef1(p) : d) : d);
/* one feature, every field checked and defaulted */
export function normFeature(f, i) {
  if (!f || !FEATURE_KINDS[f.type]) return null;
  // (an extrude from a file that does not say: a new part, as it was before Add became what a new extrude starts as)
  if (f.type === 'extrude' && typeof f.op !== 'string') f = Object.assign({}, f, { op: 'new' });
  // (a Hole's optic bore and its layout round each point have their fields only when chosen, as a pattern's second
  // direction: a Hole saved before them gains none)
  const D = f.type === 'lpattern' && f.two === true ? Object.assign({}, FEATURE_KINDS.lpattern.defaults, SECOND_DIR)
    : f.type === 'hole' && (f.kind === 'optic' || (f.layout && f.layout !== 'points')) ? holeDefaults(f) : FEATURE_KINDS[f.type].defaults, o = { id: isStr(f.id, 40) && f.id ? f.id : sketchId('f'), type: f.type, name: isStr(f.name, 80) && f.name.trim() ? f.name : featureLabel(f.type) + ' ' + (i + 1) };
  if (f.suppressed) o.suppressed = true;
  if (f.hide) o.hide = true;              // a sketch or plane not drawn
  for (const [k, dv] of Object.entries(D)) {
    const v = f[k];
    if (k === 'dir2') o[k] = /^[xyz]$/.test(v) ? v : dv;
    else if (typeof dv === 'boolean') o[k] = typeof v === 'boolean' ? v : dv;
    else if (typeof dv === 'string' && /^(op|end|end2|kind|of|dir|axis|format|size|fit|optic|retain|ring|setSize|layout|cage)$/.test(k)) o[k] = isStr(v, 40) ? v : dv;
    else if (typeof dv === 'string' && (k === 'file' || k === 'data')) o[k] = typeof v === 'string' ? v : dv;
    else if (typeof dv === 'string') o[k] = exprOr(v, dv);
    else if (k === 'regions') o[k] = ptsOk(v);
    else if (k === 'plane' || k === 'ref') o[k] = normPlaneRef(v, dv);
    else if (k === 'sketch' || k === 'path') o[k] = isStr(v, 40) ? v : null;
    else if (k === 'axis') o[k] = isStr(v, 40) || (v && typeof v === 'object') ? JSON.parse(JSON.stringify(v)) : null;
    else if (k === 'upto' || k === 'upto2' || k === 'dirRef' || k === 'dirRef2' || k === 'axisRef') o[k] = refOk(v) ? cleanRef1(v) : null;
    else if (k === 'items') o[k] = Array.isArray(v) ? v.filter(x => isStr(x, 60)).slice(0, 200) : [];
    else if (k === 'targets' || k === 'tools') o[k] = Array.isArray(v) ? v.filter(x => isStr(x, 60)).slice(0, 200) : [];
    else if (k === 'sections') o[k] = Array.isArray(v) ? v.filter(s => s && isStr(s.sketch, 40)).slice(0, 20).map(s => ({ sketch: s.sketch, regions: ptsOk(s.regions) })) : [];
    else if (k === 'edges' || k === 'faces') o[k] = cleanRefs(v);
    else if (k === 'ents') o[k] = normEnts(v);
    else if (k === 'cons') o[k] = normCons(v, normEnts(f.ents));
    else if (k === 'dims') o[k] = normDims(v, normEnts(f.ents));
    else o[k] = v === undefined ? JSON.parse(JSON.stringify(dv)) : v;
  }
  if (f.type === 'sketch') { o.cons = normCons(f.cons, o.ents); o.dims = normDims(f.dims, o.ents); }
  if (f.type === 'axis' && o.axis === undefined) o.axis = null;
  // (a hole drilled up from its sketch's plane; one that goes down, as every hole did before, does not say)
  if (f.type === 'hole' && f.flip === true) o.flip = true;
  // an imported file from the person's cloud folders: which file, and the version taken (jekray io/my-files.js)
  if (f.type === 'import' && f.src && isStr(f.src.id, 40) && /^[0-9a-f]{32}$/.test(f.src.id)) o.src = { id: f.src.id, v: Math.max(1, Math.floor(Number(f.src.v) || 1)), name: isStr(f.src.name, 200) ? f.src.name : '' };
  return o;
}
/* the whole document, checked: anything not understood is left out, anything missing given its default */
export function normDoc(d) {
  d = d && typeof d === 'object' ? d : {};
  const feats = (Array.isArray(d.features) ? d.features : []).slice(0, 1000).map((f, i) => normFeature(f, i)).filter(Boolean);
  const ids = new Set();
  for (const f of feats) { while (ids.has(f.id)) f.id = sketchId('f'); ids.add(f.id); }
  const vars = (Array.isArray(d.variables) ? d.variables : []).filter(v => v && VAR_NAME.test(v.name || '')).slice(0, 500)
    .map(v => ({ name: v.name, expr: exprOr(v.expr, '0'), kind: ['len', 'ang', 'num'].includes(v.kind) ? v.kind : 'len', ...(isStr(v.note, 200) && v.note ? { note: v.note } : {}) }));
  const parts = {};
  if (d.parts && typeof d.parts === 'object') for (const [k, p] of Object.entries(d.parts)) {
    if (!isStr(k, 60) || !p || typeof p !== 'object') continue;
    parts[k] = { ...(isStr(p.name, 80) && p.name ? { name: p.name } : {}), ...(/^#[0-9a-f]{6}$/i.test(p.colour || '') ? { colour: p.colour } : {}),
      ...(isStr(p.material, 80) ? { material: p.material } : {}), ...(Number.isFinite(p.density) && p.density > 0 ? { density: p.density } : {}), ...(p.hidden ? { hidden: true } : {}) };
  }
  // what of the origin and the three planes is not drawn (hidePlanes: all three planes, from before each had its own)
  const hide = {};
  for (const k of ['origin', 'top', 'front', 'right']) if ((d.hide && typeof d.hide === 'object' && d.hide[k]) || (d.hidePlanes && k !== 'origin')) hide[k] = true;
  const rb = Number.isInteger(d.rollback) && d.rollback >= 0 && d.rollback < feats.length ? d.rollback : null;
  // (an empty one has no parts whose colours could change)
  const palette = d.palette === 2 || !feats.length ? { palette: 2 } : {};
  return Object.assign({ format: CAD_FORMAT, version: CAD_VERSION, name: docNameOf(d), units: 'mm', variables: vars, features: feats, rollback: rb, parts, hide }, palette);
}
export const newDoc = () => normDoc({});
/* ---------- the document's name: its own, and not a tab's ----------
   A new one is Untitled until it is named. A file that says nothing of its name is called what it always was */
export const UNTITLED = 'Untitled';
const docNameOf = d => (isStr(d.name, 120) && d.name.trim() ? d.name : d.format || d.tabs || d.features ? 'Part Studio 1' : UNTITLED);
export const untitled = name => !name || name === UNTITLED;
/* a name to offer for a document without one, from what is in it: a drawing's title, the file imported, the name given to
   a part or to a tab, or the day */
export function nameIdea(file, date) {
  const named = [...file.tabs.map(t => t.title && t.title.title), ...file.tabs.flatMap(t => (t.features || []).filter(f => f.type === 'import' && f.file).map(f => f.file.replace(/\.\w+$/, ''))),
    ...file.tabs.flatMap(t => Object.values(t.kind === 'studio' ? t.parts : {}).map(p => p.name)), ...file.tabs.map(t => (/^(Part Studio|Assembly|Drawing) \d+$/.test(t.name) ? '' : t.name))];
  return (named.map(x => String(x || '').trim()).find(Boolean) || 'Part, ' + date).slice(0, 120);
}
/* the name of a file exported: the document's, then the tab's where there are others of its kind (and always an
   assembly's), then the part's if it is of one part. A document not named yet lends no name */
export function exportName(file, tab, part) {
  const doc = untitled(file.name) ? '' : file.name.trim(), many = !part && (tab.kind !== 'studio' || !doc || file.tabs.filter(t => t.kind === 'studio').length > 1);
  return [doc, many ? tab.name : '', part].map(x => String(x || '').trim()).filter((x, i, a) => x && a.indexOf(x) === i).join(' - ') || tab.name;
}
/* ---------- the whole document: tabs, each a Part Studio or an Assembly ----------
   A .jekcad file with one Part Studio and nothing else is written as that Part Studio (as every file was before
   there were tabs, so those open as they did); with more, as { version: 2, name, tabs, active }. */
export const FILE_VERSION = 2;
export function normFile(d) {
  d = d && typeof d === 'object' ? d : {};
  const tabs = [], ids = new Set(), tid = t => { let id = isStr(t.id, 40) && t.id ? t.id : sketchId('t'); while (ids.has(id)) id = sketchId('t'); ids.add(id); return id; };
  if (Array.isArray(d.tabs)) {
    for (const t of d.tabs.slice(0, 60)) {
      if (!t || typeof t !== 'object') continue;
      if (t.kind === 'drawing') tabs.push(Object.assign(normDrawing(t, tabs.filter(x => x.kind === 'drawing').length + 1), { id: tid(t) }));
      else if (t.kind === 'assembly') tabs.push(Object.assign(normAsm(t, tabs.filter(x => x.kind === 'assembly').length + 1), { id: tid(t) }));
      else {
        const s = normDoc(t);
        // (a Part Studio brought in from My parts: which part of the library, and its version then)
        const mine = t.mine && isStr(t.mine.id, 60) && t.mine.id && Number.isFinite(t.mine.at) ? { mine: { id: t.mine.id, at: t.mine.at } } : {};
        tabs.push(Object.assign(s, { id: tid(t), kind: 'studio', name: isStr(t.name, 120) && t.name.trim() ? t.name : 'Part Studio ' + (tabs.filter(x => x.kind === 'studio').length + 1) }, mine));
      }
    }
  } else { const s = normDoc(d); tabs.push(Object.assign(s, { id: tid({}), kind: 'studio', name: 'Part Studio 1' })); }
  if (!tabs.some(t => t.kind === 'studio')) tabs.unshift(Object.assign(normDoc({}), { id: tid({}), kind: 'studio', name: 'Part Studio 1' }));
  // an assembly's instances are of parts of studios that are there
  const studios = new Set(tabs.filter(t => t.kind === 'studio').map(t => t.id));
  // (and a sub-assembly is another Assembly tab that is there and does not hold this one, at any depth)
  const asms = new Map(tabs.filter(t => t.kind === 'assembly').map(t => [t.id, t]));
  const holds = (A, id, d) => !!A && d < 9 && (A.id === id || A.instances.some(I => I.asm && (I.asm === id || holds(asms.get(I.asm), id, d + 1))));
  for (const t of tabs) if (t.kind === 'assembly') t.instances = t.instances.filter(I => (I.asm ? asms.has(I.asm) && I.asm !== t.id : studios.has(I.studio)));
  for (const t of tabs) if (t.kind === 'assembly') { t.instances = t.instances.filter(I => !I.asm || !holds(asms.get(I.asm), t.id, 0)); const live = new Set(t.instances.map(I => I.id)); t.mates = t.mates.filter(m => live.has(m.a.inst) && live.has(m.b.inst)); }
  // a drawing is of a Part Studio or an Assembly that is there (else of the first Part Studio)
  for (const t of tabs) if (t.kind === 'drawing' && !tabs.some(x => x.id === t.of && x.kind !== 'drawing')) { t.of = tabs.find(x => x.kind === 'studio').id; t.part = null; t.dims = t.dims.filter(m => m.t === 'ext'); }
  return { format: CAD_FORMAT, version: FILE_VERSION, name: docNameOf(d), tabs, active: tabs.some(t => t.id === d.active) ? d.active : tabs[0].id };
}
/* the document as it is written: one Part Studio alone as that Part Studio, anything more as it is */
export function fileData(file) {
  if (file.tabs.length === 1 && file.tabs[0].kind === 'studio') { const { id, kind, ...s } = file.tabs[0]; void id; void kind; return Object.assign({}, s, { name: file.name, version: CAD_VERSION }); }
  return file;
}
/* what a step back (or on again) changed, when it is on a tab other than the one open (id): '' if the open one shows it.
   verb: 'Undid' or 'Redid'; was, now: the document before and after, both put through normFile first, as a change made on
   the page may have its fields in another order than the same thing opened */
const STEP_WORDS = { features: 'features', variables: 'variables', parts: 'parts', mates: 'mates', instances: 'parts', sheets: 'sheets', views: 'views', dims: 'dimensions', notes: 'notes', balloons: 'balloons', bom: 'bill of materials', sheet: 'paper', scale: 'scale', hidden: 'hidden lines', marks: 'centre marks', title: 'title block', name: 'name' };
export function stepSays(verb, was, now, id) {
  was = normFile(was); now = normFile(now);
  const text = t => JSON.stringify(t, (k, v) => (k === 'at' && Number.isInteger(v) ? undefined : v)), inOf = (F, t) => F.tabs.find(x => x.id === t.id);   // (at: the sheet a drawing is open on)
  const a = was.tabs.find(t => t.id === id), b = now.tabs.find(t => t.id === id);
  // (tabs come as well as gone: another document, which the page shows for itself)
  if (a && !b) return now.tabs.some(t => !inOf(was, t)) ? '' : verb + ': “' + a.name + '” is gone from the document again.';
  if (!a || !b || text(a) !== text(b)) return '';
  const q = ts => ts.map(t => '“' + t.name + '”').join(', '), back = now.tabs.filter(t => !inOf(was, t)), gone = was.tabs.filter(t => !inOf(now, t));
  const diff = now.tabs.filter(t => inOf(was, t) && text(inOf(was, t)) !== text(t)), out = [];
  if (back.length) out.push(q(back) + (back.length > 1 ? ' are' : ' is') + ' in the document again');
  if (gone.length) out.push(q(gone) + (gone.length > 1 ? ' are' : ' is') + ' gone from the document again');
  for (const t of diff.slice(0, 2)) {
    const o = inOf(was, t), words = new Set(), keys = (x, y) => { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (STEP_WORDS[k] && text(x[k]) !== text(y[k])) { if (k === 'sheets' && x[k].length === y[k].length) x[k].forEach((s, i) => keys(s, y[k][i])); else words.add(STEP_WORDS[k]); } };
    keys(o, t);
    out.push('a change to ' + (words.size ? 'the ' + [...words].slice(0, 2).join(' and ') + ' of ' : '') + '“' + t.name + '”');
  }
  return out.length ? verb + ': ' + out.join('; ') + '.' + (back.length || diff.length ? ' It is on another tab.' : '') : '';
}
/* what one step did, in the words of a menu ("delete Hole 1", "change Sketch 1"), from the document before and after it;
   '' where they are alike. called(id): a part's name, where it was given none. On a tab other than the one open (id), the
   tab is named too */
export function stepDid(was, now, id, called) {
  was = normFile(was); now = normFile(now);
  const text = x => JSON.stringify(x), one = (x, y) => text(x) !== text(y), q = t => '“' + t.name + '”', by = (list, k) => list.find(x => x.id === k);
  const added = now.tabs.filter(t => !by(was.tabs, t.id)), gone = was.tabs.filter(t => !by(now.tabs, t.id));
  if (added.length && gone.length) return 'open another document';
  if (added.length) return 'add ' + added.map(q).join(', ');
  if (gone.length) return 'delete ' + gone.map(q).join(', ');
  const t = now.tabs.find(x => one(x, by(was.tabs, x.id)));
  if (!t) return was.name !== now.name ? 'rename the document' : now.tabs.some((x, i) => x.id !== was.tabs[i].id) ? 'move a tab' : '';
  const o = by(was.tabs, t.id), did = o.name !== t.name ? 'rename “' + o.name + '” to ' + q(t) : (t.kind === 'studio' ? studioDid : t.kind === 'assembly' ? asmDid : drawingDid)(o, t, one, called || (() => ''));
  return did + (t.id === id || o.name !== t.name ? '' : ', on ' + q(t));
}
/* things in a list (each { id }): added, taken away, moved or changed. name: what one is called; many: what several are;
   how: what a change to one was, where it can be told */
function listDid(a, b, one, name, many, how) {
  const more = b.filter(x => !a.some(y => y.id === x.id)), less = a.filter(x => !b.some(y => y.id === x.id)), say = l => (l.length > 1 ? l.length + ' ' + many : name(l[0]));
  if (more.length) return 'add ' + say(more);
  if (less.length) return 'delete ' + say(less);
  const diff = b.filter(x => one(x, a.find(y => y.id === x.id)));
  if (!diff.length) { const k = b.findIndex((x, i) => x.id !== a[i].id); if (k < 0) return ''; return 'move ' + name(a[k + 1] && a[k + 1].id === b[k].id ? a[k] : b[k]); }
  const y = a.find(x => x.id === diff[0].id), only = k => diff.length === 1 && !one(Object.assign({}, y, { [k]: 0 }), Object.assign({}, diff[0], { [k]: 0 }));
  if (only('name') && y.name && diff[0].name) return 'rename ' + y.name + ' to ' + diff[0].name;
  return (diff.length === 1 && how && how(y, diff[0])) || 'change ' + say(diff);
}
const switched = (k, off, on) => (y, x) => { const was = Object.assign({}, y), now = Object.assign({}, x); delete was[k]; delete now[k]; return !!y[k] !== !!x[k] && JSON.stringify(was) === JSON.stringify(now) ? (x[k] ? off : on) : ''; };
function studioDid(o, t, one, called) {
  const how = (y, x) => { const sup = switched('suppressed', 'suppress ', 'unsuppress ')(y, x) || switched('hide', 'hide ', 'show ')(y, x); return sup && sup + x.name; };
  const f = listDid(o.features, t.features, one, x => x.name, 'features', how);
  if (f) return f;
  if (one(o.variables, t.variables)) { const n = l => l.map(v => ({ id: v.name, v })); return listDid(n(o.variables), n(t.variables), one, x => '#' + x.id, 'variables') || 'change the variables'; }
  const ids = [...new Set([...Object.keys(o.parts), ...Object.keys(t.parts)])].filter(k => one(o.parts[k] || {}, t.parts[k] || {}));
  if (ids.length) {
    const a = o.parts[ids[0]] || {}, b = t.parts[ids[0]] || {}, nm = b.name || a.name || called(ids[0]) || 'a part', what = ids.length > 1 ? ids.length + ' parts' : nm, is = k => a[k] !== b[k];
    if (is('name')) return ids.length > 1 ? 'rename ' + what : 'rename ' + (a.name || called(ids[0]) || 'a part') + (b.name ? ' to ' + b.name : '');
    return is('hidden') ? (b.hidden ? 'hide ' : 'show ') + what : is('colour') ? 'the colour of ' + what : is('material') || is('density') ? 'the material of ' + what : 'change ' + what;
  }
  return one(o.rollback, t.rollback) ? 'move the rollback bar' : one(o.hide, t.hide) ? 'show or hide the planes' : 'change “' + t.name + '”';
}
function asmDid(o, t, one) {
  const inst = I => I.name || (I.asm ? 'a sub-assembly' : 'a part');
  const mates = listDid(o.mates, t.mates, one, m => m.name, 'mates', (y, x) => { const s = switched('suppressed', 'suppress ', 'unsuppress ')(y, x) || switched('flip', 'flip ', 'flip ')(y, x); return s && s + x.name; });
  // (a part taken away takes its mates with it, and a mate moves the parts it joins)
  const parts = listDid(o.instances, t.instances, one, inst, 'parts', (y, x) => { const s = switched('hidden', 'hide ', 'show ')(y, x) || switched('fixed', 'fix ', 'let go of ')(y, x) || (one([y.p, y.q], [x.p, x.q]) ? 'move ' : ''); return s && s + inst(x); });
  return o.instances.length !== t.instances.length ? parts : mates || parts || 'change “' + t.name + '”';
}
function drawingDid(o, t, one) {
  if (o.sheets.length !== t.sheets.length) return listDid(o.sheets, t.sheets, one, x => x.name, 'sheets');
  const b = t.sheets.find((s, i) => one(s, o.sheets[i])), a = b && (o.sheets.find(s => s.id === b.id) || o.sheets[t.sheets.indexOf(b)]);
  if (b) {
    if (a.name !== b.name) return 'rename ' + a.name + ' to ' + b.name;
    const of = (k, word) => listDid(a[k], b[k], one, () => 'a ' + word, word + 's');
    const named = v => (v.label ? (v.dir === 'detail' ? 'Detail ' : 'Section ') + v.label : 'the ' + v.dir.replace('iso', 'isometric') + ' view');
    // (a view taken away takes what was on it)
    const views = listDid(a.views, b.views, one, named, 'views', (y, x) => (one([y.at, y.free], [x.at, x.free]) ? 'move ' + named(x) : ''));
    return views || of('dims', 'dimension') || of('notes', 'note') || of('balloons', 'balloon') || 'change the ' + (Object.keys(b).filter(k => STEP_WORDS[k] && one(a[k], b[k])).map(k => STEP_WORDS[k])[0] || 'sheet');
  }
  const k = Object.keys(t).find(x => x !== 'at' && one(o[x], t[x]) && STEP_WORDS[x]);
  return k ? 'change the ' + STEP_WORDS[k] : one(o.at, t.at) ? 'open another sheet' : 'change “' + t.name + '”';
}
/* a new feature of a kind, with its defaults, named in sequence */
export function newFeature(doc, type, over) {
  const n = doc.features.filter(f => f.type === type).length + 1;
  return normFeature(Object.assign({ type, name: featureLabel(type) + ' ' + n }, JSON.parse(JSON.stringify(FEATURE_KINDS[type].defaults)), over || {}), 0);
}
/* how many features are applied: everything before the rollback bar */
export const appliedCount = doc => (doc.rollback === null ? doc.features.length : doc.rollback);
/* the values in every field: the Variables table evaluated; a dimension's expression into its value; every sketch
   solved again (so a changed variable moves the sketches it reaches). Changes doc in place; { vars, errors } */
export function prepareDoc(doc) {
  const { values, errors: verr } = evalVars(doc.variables), errors = [];
  for (const [n, e] of Object.entries(verr)) errors.push({ variable: n, error: e });
  for (const f of doc.features) {
    if (f.type !== 'sketch') continue;
    let changed = false;
    for (const d of f.dims) {
      if (typeof d.x !== 'string' || !d.x.trim()) continue;
      try { const v = evalExpr(d.x, values, d.t === 'ang' ? 'ang' : 'len'); if (Math.abs(v - d.v) > 1e-12) { d.v = d.t === 'ang' ? v : Math.abs(v); changed = true; } delete d.err; }
      catch (err) { d.err = err.message; errors.push({ feature: f.id, error: 'Dimension: ' + err.message }); }
    }
    if (changed) solveSketch(f.ents, f.cons, f.dims, null, { iters: 80 });
  }
  return { vars: values, errors };
}
/* a field's value: its expression evaluated with the variables (kind 'len', 'ang' or 'num') */
export function fieldValue(f, key, vars, kind) {
  try { return evalExpr(f[key], vars, kind); }
  catch (err) { throw new Error((FIELD_NAMES[key] || key) + ': ' + err.message); }
}
export const FIELD_NAMES = { depth: 'Depth', depth2: 'Second depth', draft: 'Draft angle', angle: 'Angle', radius: 'Radius', distance: 'Distance', thickness: 'Thickness', dia: 'Diameter', cbDia: 'Counterbore diameter', cbDepth: 'Counterbore depth', csDia: 'Countersink diameter', csAngle: 'Countersink angle', count: 'Instances', spacing: 'Spacing', count2: 'Second instances', spacing2: 'Second spacing', offset: 'Offset' };
/* the features that make or change solids from a tool body, and so can be patterned or mirrored as features */
/* an optic bore's settings, and a layout's, which a Hole has only when they are chosen */
export const HOLE_OPTIC = { optic: '1in', opticDia: '25.4 mm', opticThick: '6 mm', lip: '1.5 mm', retain: 'ring', ring: 'SM1', ringSpace: '3 mm', modelThread: false, clearance: '0.1 mm', recess: '0 mm', setSize: '4-40', setCount: '2', setAngle: '0 deg' };
export const HOLE_LAYOUT = { layout: 'points', cage: '30mm', cageSize: '30 mm', boltCount: '4', boltDia: '30 mm', boltAngle: '45 deg', gridX: '3', gridY: '3', gridSpacing: '25 mm' };
export const holeDefaults = f => Object.assign({}, FEATURE_KINDS.hole.defaults, f.kind === 'optic' ? HOLE_OPTIC : {}, f.layout && f.layout !== 'points' ? HOLE_LAYOUT : {});
export const TOOL_FEATURES = ['extrude', 'revolve', 'sweep', 'loft', 'hole'];
/* what each feature reads of the ones before it: the ids it names (for reordering: a feature cannot move above what it uses) */
export function featureUses(f) {
  const out = new Set();
  const addRefs = rs => { for (const r of rs || []) if (r && r.part) out.add('part:' + r.part); };
  if (f.sketch) out.add(f.sketch);
  if (f.path) out.add(f.path);
  for (const s of f.sections || []) out.add(s.sketch);
  if (f.items) for (const x of f.items) out.add(x);
  if (f.plane && f.plane.feature) out.add(f.plane.feature);
  if (f.ref && f.ref.feature) out.add(f.ref.feature);
  if (f.plane && f.plane.part) addRefs([f.plane]);
  if (f.ref && f.ref.part) addRefs([f.ref]);
  addRefs(f.edges); addRefs(f.faces); addRefs([f.upto, f.upto2, f.dirRef, f.dirRef2, f.axisRef].filter(Boolean));
  for (const t of (f.targets || []).concat(f.tools || [])) out.add('part:' + t);
  return out;
}
/* what a variable is used by: the variables, and the features (a sketch by its dimensions), whose expressions name it */
export function varUses(doc, name) {
  const re = new RegExp('#' + name + '(?![A-Za-z0-9_])'), has = x => typeof x === 'string' && re.test(x), out = [];
  for (const v of doc.variables) if (v.name !== name && has(v.expr)) out.push('#' + v.name);
  for (const f of doc.features) if (f.type === 'sketch' ? f.dims.some(d => has(d.x)) : Object.entries(f).some(([k, x]) => k !== 'name' && k !== 'data' && has(x))) out.push(f.name);
  return out;
}
/* the parts a feature makes: their ids start with its own */
export const partOwner = (doc, partId) => doc.features.find(f => partId === f.id || partId.startsWith(f.id + '.'));
/* can feature i move to place j? Not above anything it uses, nor below anything that uses it */
export function canMove(doc, i, j) {
  if (i === j || j < 0 || j >= doc.features.length) return false;
  const f = doc.features[i], usesOf = g => featureUses(g), owns = (g, use) => use === g.id || (use.startsWith('part:') && (use.slice(5) === g.id || use.slice(5).startsWith(g.id + '.')));
  if (j < i) { for (let k = j; k < i; k++) for (const u of usesOf(f)) if (owns(doc.features[k], u)) return false; }
  else { for (let k = i + 1; k <= j; k++) for (const u of usesOf(doc.features[k])) if (owns(f, u)) return false; }
  return true;
}
/* a part's name, colour and density as the parts list shows them: its own, or the defaults by its place */
export function partLook(doc, id, i) {
  const p = doc.parts[id] || {}, mat = MATERIALS.find(m => m[0] === p.material), cs = doc.palette === 2 ? PART_COLOURS2 : PART_COLOURS;
  return { name: p.name || 'Part ' + (i + 1), colour: p.colour || cs[i % cs.length], material: p.material || '', density: p.density || (mat ? mat[1] : 0), hidden: !!p.hidden };
}
