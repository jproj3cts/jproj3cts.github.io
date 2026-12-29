import { FORMAT } from '../core/constants.js';
import { normElement, normFibres, normLight } from './elements.js';

/* A bench as small as it goes without losing anything, for a share link (io/share.js): what serialize() gives, less
   what opening it would put back by itself. serialize() is the one list of what a bench is: a field added there goes
   into a link as it stands unless it is named here, so none can be forgotten (test/node/share-slim.test.mjs). */
/* what a link leaves out on purpose: when it was saved, and a design's uid (a link opens as a copy, not as the design
   that benches are linked to) */
export const LINK_LEAVES = ['saved', 'uid'];
/* what a new bench has: what a link need not say, and what File › New bench goes back to (newBenchSettings) */
export const benchDefaults = () => ({ notes: '', maxBounces: 200, minPower: 0.1, ghosts: false, library: [], cavityLock: {}, fibres: [], measures: [], snap: 1 });
/* a new bench's own settings put on p (File › New bench): its notes and rulers gone, its accuracy, power floor,
   interactions, weak reflections and hardware as a bench starts. The light model, the snap, the names' size and the
   look stay, as the person has them; so do the glasses they added */
export function newBenchSettings(p) {
  const { notes, maxBounces, minPower, ghosts, cavityLock, measures } = benchDefaults();
  Object.assign(p, { notes, maxBounces, minPower, ghosts, cavityLock, measures, hardware: 'metric', accuracy: 'normal' });
  delete p.floorSet; delete p.accCustom;
}
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const plainCopy = x => JSON.parse(JSON.stringify(x));

/* a part, less what its kind starts with. Its norm is asked whether what is left makes the same part again, and what it
   would get wrong is put back: a default may follow from another setting */
function slimPart(e, multi) {
  const o = { type: e.type };
  if (e.kind) o.kind = e.kind;
  const def = normElement(Object.assign({ id: 'x', name: 'x' }, o)) || {};
  Object.assign(o, { id: e.id, name: e.name, x: e.x, y: e.y });
  if (e.angle) o.angle = e.angle;
  if (multi) o.bench = e.bench;
  for (const [k, v] of Object.entries(e)) {
    if (k in o || k === 'bench' || v === undefined) continue;
    if (k === 'colour' && e.colourAuto !== false) continue;          // follows the wavelength
    if (k === 'sweeps') { if (Object.keys(v).length) o.sweeps = v; continue; }
    if (!sameJson(def[k], v)) o[k] = v;
  }
  const back = normElement(plainCopy(o)) || {};
  for (const [k, v] of Object.entries(e)) if (!(k in o) && k !== 'bench' && k !== 'sweeps' && v !== undefined && !sameJson(back[k], v)) o[k] = v;
  return o;
}
/* fibres and waveguides, less what one is laid with; a wire is its ends, and its path or colour if given one */
function slimFibres(list, els) {
  return list.map(F => {
    const must = { id: F.id, a: F.a, b: F.b, ...(F.wire ? {} : { len: F.len }) };
    const def = normFibres([must], els)[0] || {}, o = Object.assign({}, must);
    for (const [k, v] of Object.entries(F)) if (!(k in o) && v !== undefined && !sameJson(def[k], v)) o[k] = v;
    return o;
  });
}
/* d: a bench as serialize() gives it */
export function slimBench(d) {
  const multi = d.benches.length > 1, def = benchDefaults(), out = {};
  for (const [k, v] of Object.entries(d)) {
    if (LINK_LEAVES.includes(k) || v === undefined || sameJson(def[k], v)) continue;
    out[k] = v;
  }
  out.format = FORMAT;
  out.view = { cx: +d.view.cx.toPrecision(8), cy: +d.view.cy.toPrecision(8), scale: +d.view.scale.toPrecision(6) };
  if (multi) out.benches = d.benches.map(b => ({ id: b.id, name: b.name, view: b.view, ...(b.look ? { look: b.look } : {}), ...(b.table ? { table: b.table } : {}) })); else { delete out.benches; delete out.tab; if (d.benches[0] && d.benches[0].look) out.look = d.benches[0].look; if (d.benches[0] && d.benches[0].table) out.table = d.benches[0].table; }
  // (a stock holder's pieces without their shapes, some 20 kB each: they are made to their optic again as a bench opens,
  // state/elements.js seatHolder, told by the key left out. One with no optic beside it, or one hidden from its holder, keeps its own)
  const optics = new Set(d.elements.filter(e => e.type !== 'stl' && e.group && !e.suppressed).map(e => e.group + '|' + e.bench));
  const made = e => e.type === 'stl' && e.stock && e.stock.key && e.group && !e.suppressed && optics.has(e.group + '|' + e.bench);
  out.elements = d.elements.map(e => { const o = slimPart(e, multi); if (made(e)) { delete o.mesh; o.stock = { ...e.stock }; delete o.stock.key; } return o; });
  if (d.fibres.length) out.fibres = slimFibres(d.fibres, d.elements);
  // (the light model: only what differs from the one every bench starts with)
  const L = normLight(null, d.elements), light = Object.fromEntries(Object.entries(d.light).filter(([k, v]) => !sameJson(L[k], v)));
  if (Object.keys(light).length) out.light = light; else delete out.light;
  return out;
}

/* what makes one link's bench another's: the bench less only where it is looked at from (the zoom and pan, the part
   selected, how its panels are scrolled, the 3D camera's place). A link made already is given again while this is the
   same; what is pinned, and 2D or 3D, count */
export function linkKey(d) {
  const { view, tab, ui, ...rest } = d, pins = (ui && ui.pins) || [];
  if (rest.benches) rest.benches = rest.benches.map(b => ({ id: b.id, name: b.name, ...(b.table ? { table: b.table } : {}) }));
  const views = Object.fromEntries(Object.entries((ui && ui.views) || {}).filter(([id]) => pins.includes(id)));
  return JSON.stringify([rest, pins, views, !!(ui && ui.v3d)]);
}
