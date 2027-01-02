import { LED_BACK, isLedChip, ledHalf } from '../core/led-chip.js';
import { diodeById } from '../core/det-pair.js';
import { normTable } from '../core/bench-size.js';
import { laserHoused, laserModule } from '../core/laser-housing.js';
import { studiesNew } from '../engines/data-export.js';
import { bxClone, bxNorm } from '../core/boxes.js';
import { BEAM_Z, DESIGNER, PAGE_FORMAT, PAGE_FORMATS, VERSION, Z_MAX } from '../core/constants.js';
import { ZOOM_MAX, clamp } from '../../../shared/core/limits.js';
import { keptAssemblies, normAssemblies } from '../core/assembly.js';
import { keptMates, normMates } from '../core/mates.js';
import { hooks } from '../core/hooks.js';
import { normModRef } from '../core/modulators.js';
import { partHex } from '../core/part-colours.js';
import { applyRf, normRf } from '../core/rf.js';
import { applyPulse, isLaserLike, syncLine } from '../core/pulses.js';
import { RF } from '../parts/rf.js';
import { PARTS, PART_BY_KEY, TYPE_LABEL } from '../parts/registry.js';
import { num } from '../core/maths.js';
import { allFibres, allParts, normCoat, normMat, partitionParts, project, selectedId, setProject, uid } from './project.js';
import { ensureBenches } from './tabs.js';
import { ACCURACIES, accuracyNew, normAccCustom } from './accuracy.js';
import { loadGen, setLoadGen, sourceLines, tippable, zOf } from '../engines/trace.js';
import { holderStyleOf, holderAdj, holderBodies, holderHold, holderKey, holderRide, kinLimit, kinShift } from '../core/holders.js';
import { SWEEP_STEPS_MAX, getPath } from './params.js';
import { applyFibre } from '../engines/fibre-face.js';
import { CONNS, FC, fcPortsOf, pkey, portsOf } from '../engines/fibre.js';
import { PIC } from '../engines/pic.js';
import { ELEC } from '../engines/elec.js';
import { modsCarried, normCarried } from '../engines/mods.js';
import { normF } from '../core/freeform.js';
import { normPh } from '../core/diffractive.js';
import { netFull, netSwitched } from '../core/net-size.js';

/* (Before the surface model had holes and stacks, a face carried a "mirror" zone; parts/lens.js converts one on load.)
   A lens face's centre and its mirroring. The face is split at radius r into its centre and its rim. Mirrored:
   "all" (the whole face), "in" (the centre, a spot: a solid telescope's secondary), "out" (the rim, an annulus:
   its primary, the centre a clear hole) or "none". Light meeting a mirrored part reflects wholly, staying in the
   glass it came from; the rest refracts as the coating says. The centre may have a shape of its own (R, k: a
   surface over the face's vertex, flat for R null, with a step where it meets the rim), as a flat ground into a
   lens's middle; without R it follows the face. Nothing is kept for an unmirrored face whose centre is the face's. */
export function normMirror(m) {
  if (!m || typeof m !== 'object') return undefined;
  const zone = m.zone === 'in' || m.zone === 'out' || m.zone === 'none' ? m.zone : 'all';
  if (zone === 'all') return { zone };
  const out = { zone, r: Math.max(0.01, num(m.r, 5)) };
  if (m.R !== undefined || m.k !== undefined) { out.R = (m.R === null || m.R === undefined || m.R === '' || !isFinite(m.R) || +m.R === 0) ? null : +m.R; out.k = num(m.k, 0); }
  return zone === 'none' && out.R === undefined ? undefined : out;
}
const faceToken = t => typeof t === 'string' && /^f[a-z0-9]{4,12}$/.test(t);
export function normSurface(s) {
  s = s || {};
  const R = (s.R === null || s.R === undefined || s.R === '' || !isFinite(s.R) || s.R === 0) ? null : +s.R;
  return {
    R, k: num(s.k, 0), a2: num(s.a2, 0),
    A: Array.isArray(s.A) ? s.A.map(Number).filter(isFinite) : [],
    odd: Array.isArray(s.odd) && s.odd.some(v => +v) ? s.odd.map(Number).filter(isFinite) : undefined,
    F: normF(s.F),                     // freeform terms (an asphere's): core/freeform.js
    ph: normPh(s.ph),                  // diffractive phase terms (a diffractive lens's): core/diffractive.js
    semi: (isFinite(s.semi) && s.semi > 0) ? +s.semi : null,
    hole: isFinite(s.hole) && s.hole > 0 ? +s.hole : 0,     // a hole about the axis, this radius: no surface there, so the light meets the next surface of the stack, or goes on
    coat: normCoat(s.coat),
    ...(faceToken(s.forCoat) ? { forCoat: s.forCoat } : {}),      // sent to the Coating designer (io/film-coats.js): the face it is for, wherever it goes
    // a Fresnel face: the curved face cut into rings this wide (mm), each with the face's slope, brought back to its base
    ...(isFinite(s.fresnel) && +s.fresnel > 0 ? { fresnel: Math.min(100, Math.max(0.05, +s.fresnel)) } : {}),
  };
}
export function normElement(e) {
  if (e && (e.type === 'lamp' || e.type === 'lamp2d')) e = Object.assign({}, e, { type: 'source', lamp: true, lampFlat: e.type === 'lamp2d' || e.lampFlat === true });     // a Lamp (or Circular lamp) written as its own type
  const o = normElementBase(e);
  if (!o) return null;
  if (faceToken(e.forCoat)) o.forCoat = e.forCoat;
  ELEC.normExtra(e, o);                                                                      // ELEC hook: an optical part's electrical settings
  if (o.mmw) applyRf(o);                                  // a horn sets its own beam
  if (o.type === 'source' && o.fibre) applyFibre(o);     // a fibre launch sets its own beam
  if ((o.type === 'source' || (o.type === 'fcomp' && o.kind === 'laser')) && o.tau > 0) applyPulse(o);
  if (isLaserLike(o)) syncLine(o);
  o.sweeps = {};
  if (e.sweeps && typeof e.sweeps === 'object') {
    for (const [k, v] of Object.entries(e.sweeps)) {
      const cur = getPath(o, k);
      if (cur === undefined || (cur !== null && typeof cur !== 'number')) continue;
      if (!v || !isFinite(v.min) || !isFinite(v.max)) continue;
      const freq = isFinite(v.freq) && v.freq > 0 ? +v.freq : 1 / Math.max(0.1, num(v.period, 4));
      o.sweeps[k] = { min: +v.min, max: +v.max, freq: clamp(freq, 0.001, 50), phase: num(v.phase, 0),
        wave: ['sine', 'triangle', 'ramp'].includes(v.wave) ? v.wave : 'sine' };
      if (v.field === true) o.sweeps[k].field = true;
      // steps a cycle: the positions it plays through (and renders, with the field); none, smooth
      if (isFinite(v.steps) && v.steps >= 2) o.sweeps[k].steps = Math.round(clamp(+v.steps, 2, SWEEP_STEPS_MAX));
      // its spread for a tolerance study: ± about the setting's value (none: the From–To range, as benches had it)
      if (isFinite(v.tol) && v.tol > 0) o.sweeps[k].tol = +v.tol;
    }
  }
  return o;
}
export function normElementBase(e) {
  if (e && (e.type === 'lamp' || e.type === 'lamp2d')) e = Object.assign({}, e, { type: 'source', lamp: true, lampFlat: e.type === 'lamp2d' || e.lampFlat === true });     // a Lamp (or Circular lamp) written as its own type     // a Lamp written as its own type
  const base = {
    id: typeof e.id === 'string' ? e.id : uid(),
    type: e.type,
    name: String(e.name || TYPE_LABEL[e.type] || 'Element'),
    x: num(e.x, 0), y: num(e.y, 0), angle: num(e.angle, 0),
    bench: typeof e.bench === 'string' ? e.bench : null,     // the tab it is on (ensureBenches fills it in)
  };
  if (e.named === true) base.named = true;                    // its name typed by someone: it does not follow the part's values (engines/part-names.js)
  if (e.locked === true) base.locked = true;                  // held in place: not moved by dragging or the arrow keys
  if (e.hide3d === true) base.hide3d = true;                  // not drawn on the bench, 2D or 3D (the light still meets it)
  if (e.suppressed === true) base.suppressed = true;          // out of the bench until unsuppressed: not drawn, and nothing meets it (state/project.js allParts)
  // its own colours on the bench and in exported pictures (core/part-colours.js): kept only when set, so a part without them is drawn as ever
  if (e.type !== 'draw') { const lc = partHex(e.lineColour), fc = partHex(e.fillColour); if (lc) base.lineColour = lc; if (fc) base.fillColour = fc; }
  // its height above the breadboard (mm), kept only when not the beam height (see zOf)
  if (isFinite(e.z) && e.z !== null && +e.z !== 75) base.z = clamp(+e.z, 0, Z_MAX);
  // a fibre component's, an instrument's or a chip's base above the table (or its box's floor), mm: kept only when lifted
  // (a free-space part's z is its optical centre; a network part stands on its base)
  if ((e.type === 'fcomp' || e.type === 'elec' || e.type === 'pic') && isFinite(e.lift) && e.lift !== null && +e.lift > 0) base.lift = Math.min(+e.lift, 2000);
  // a benchtop instrument switched off at its POWER switch (kept only when off: every one made is on)
  if (e.off === true && netSwitched(e)) base.off = true;
  // an instrument drawn as a small module (core/net-size.js compact); full size is not written, so a file that does not say is that
  if (e.compact === true && (netFull(e) || {}).compact) base.compact = true;
  // a benchtop laser's or amplifier's interlock: its key turned off, its emission not enabled (engines/fibre.js fcLive)
  if (e.type === 'fcomp' && (e.kind === 'laser' || e.kind === 'amp') && netSwitched(e)) for (const k of ['keyOff', 'disabled']) if (e[k] === true) base[k] = true;
  // a free-space part tipped up (+) or down out of the bench plane, degrees (see setTip)
  if (isFinite(e.tip) && e.tip !== null && +e.tip !== 0 && tippable(base)) base.tip = clamp(+(+e.tip).toFixed(6), -90, 90);
  // and rolled about its own axis (the way it faces, or its optical axis), degrees (see setRoll)
  if (isFinite(e.roll) && e.roll !== null && +e.roll !== 0 && tippable(base)) base.roll = clamp(+(+e.roll).toFixed(6), -180, 180);
  if (typeof e.group === 'string' && e.group) base.group = e.group.slice(0, 40);     // one of a group, picked and moved together
  // ...and one of a group of those: a mounted optic keeps its group, which holds it to its holder, inside the larger one (wholeId)
  if (typeof e.within === 'string' && e.within) base.within = e.within.slice(0, 40);
  // in a stock holder (core/holders.js, seatHolder below): the way its post is turned in its holder, its mount's tilt
  // adjuster and the way its base lies on the table, degrees (each sweepable); was: the post and tilt it is placed at
  if (base.group && e.held && typeof e.held === 'object') {
    const hd = {}; for (const k of ['post', 'tilt', 'base']) if (typeof e.held[k] === 'number' && isFinite(e.held[k])) hd[k] = e.held[k];
    if (e.held.keep === true) hd.keep = true;                  // its post and post holder stay the lengths they are
    if (Array.isArray(e.held.was) && e.held.was.length === 2 && e.held.was.every(v => typeof v === 'number' && isFinite(v))) hd.was = e.held.was.slice();
    if (Object.keys(hd).length) base.held = hd;
  }
  // the part its group turns about: spin (degrees, sweepable) turns the rest of the group about its x, y; spun is the spin
  // they are placed at now (applySpins brings them round to spin)
  if ((base.group || base.within) && e.pivot === true) { base.pivot = true; base.spin = num(e.spin, 0); base.spun = num(e.spun, base.spin); }
  // what its import had to assume (a coating from the part number, a fold it could not follow): shown in red until dismissed
  if (Array.isArray(e.assumed) && e.assumed.length) base.assumed = e.assumed.filter(x => typeof x === 'string' && x).slice(0, 12).map(x => x.slice(0, 400));
  if (e.mmw && typeof e.mmw === 'object') base.mmw = normRf(e.mmw, e.type);              // an RF part: the RF palette's, a horn's settings
  if (e.mod && typeof e.mod === 'object') { const m = normModRef(e.mod, e.type); if (m) base.mod = m; }   // a mod's part: which mod, its settings
  // its name moved off its usual place (mm from the part) or made bigger or smaller
  if (e.label && isFinite(e.label.dx) && isFinite(e.label.dy)) base.label = { dx: +e.label.dx, dy: +e.label.dy, s: clamp(num(e.label.s, 1), 0.4, 8) };
  const P = PARTS[e.type];
  return P ? P.norm(e, base) : null;
}

/* a new part from a picker key, at x, y: the part's own make, normalised */
export function makeElement(kind, x, y) {
  if (kind.startsWith('rf:')) { const spec = RF.make(x, y, kind.slice(3)); return spec ? normElement(spec) : null; }
  if (kind.startsWith('pic:')) return PIC.make(kind.slice(4), x, y);                         // PIC hook
  if (kind.startsWith('elec:')) return ELEC.make(kind.slice(5), x, y);                       // ELEC hook (and the chopper, a free-space part made there)
  const P = PART_BY_KEY[kind];
  // (its rays and field grid at the bench's accuracy)
  return P ? accuracyNew(normElement(P.make(x, y, kind))) : undefined;
}

/* a bench saved before the hardware setting, its stock holders on inch posts or post holders (25.4 mm, 38.1 mm: no
   metric length has a fraction): it stays on imperial hardware, so it opens as it was saved */
function inchHolders(els) {
  return (els || []).some(e => e && e.stock && [e.stock.len, e.stock.hold].some(l => typeof l === 'number' && l > 0 && Math.abs(l - Math.round(l)) > 1e-6));
}

export function demoProject() {
  const p = { name: 'Untitled bench', view: { cx: 5, cy: 8, scale: 6 }, snap: 1, maxBounces: 200, minPower: 0.1, ghosts: false, library: [], elements: [] };
  setProject(p);
  p.elements.push(
    normElement({ type: 'source', name: 'HeNe 633 nm', x: -60, y: 0, angle: 0, wavelength: 632.8, width: 10, divergence: 0, rays: 15, pattern: 'hex', gauss: true, w0: 5, z0: 0 }),
    normElement({ type: 'lens', name: 'f = 50 mm biconvex', x: 0, y: 0, angle: 0, diameter: 25.4,
      surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] }),
    normElement({ type: 'mirror', name: 'Fold mirror', x: 25, y: 0, angle: 135, length: 25.4 }),
    normElement({ type: 'screen', name: 'Screen', x: 25, y: 26.2, angle: -90, length: 12 }),
  );
  return ensureBenches(p);
}

/* The bench's light model, one for every source alike, drawn and read the same: Rays, the Gaussian beams, or their
   diffracted field (lightMode), with the field's intensity scale. It is kept as the three ticks it once was (light.rays,
   .envelope, .field), exactly one of them on; a bench saved with more than one on takes the field over the beams over
   the rays, which is what it read by. (Older benches set this source by source: a bench with any source showing its
   field shows every beam's field.) A source with no beam (a lamp, an LED, even illumination) is traced as rays in every
   model, its light added as power where the others' is a field. */
export const LIGHT_MODES = ['rays', 'gauss', 'field'], LIGHT_NAMES = { rays: 'Rays', gauss: 'Gaussian beams', field: 'Diffracted field' };
export const lightModeOf = L => (L && L.field ? 'field' : L && L.envelope !== false ? 'gauss' : 'rays');
export const lightMode = () => lightModeOf(lightOf());
export function setLightMode(m) { const L = lightOf(); L.rays = m === 'rays'; L.envelope = m === 'gauss'; L.field = m === 'field'; }
/* how many decades a log scale of the field spans: 0 for linear, 3 (30 dB) or 6 (60 dB) */
export const fieldDec = sc => sc === 'log60' ? 6 : sc === 'log' ? 3 : 0;
/* what the bench's light model sends from its sources: a Gaussian source's beam in the Gaussian and Field models, its
   ray fan in Rays; a source has no choice of its own */
export const beamOn = src => !!src && !!src.gauss && lightMode() !== 'rays';
// (a source with no beam, its field from even illumination, carries its light in its rays alone, in every model)
export const raysOn = src => !!src && src.traceRays !== false && (lightMode() === 'rays' || !beamOn(src));
export function normLight(L, els) {
  L = L && typeof L === 'object' ? L : null;
  const any = k => (els || []).some(e => e && (e.beamView === k || e.emitView === k));
  // a bench saved with one choice for its beams (envelope, field or none) takes the same picture
  const was = L && ['envelope', 'field', 'none'].includes(L.beams) ? L.beams : null;
  // (the ticks as saved, then one model from them: see lightModeOf)
  const m = lightModeOf({
    envelope: L && typeof L.envelope === 'boolean' ? L.envelope : was ? was !== 'none' : true,
    field: L && typeof L.field === 'boolean' ? L.field : was ? was === 'field' : any('field') });
  return {
    rays: m === 'rays',
    envelope: m === 'gauss',
    field: m === 'field',
    scale: L && (L.scale === 'log' || L.scale === 'log60' || L.scale === 'lin') ? L.scale : (els || []).some(e => e && e.beamView === 'field' && e.beamScale === 'log') ? 'log' : 'lin',
    // light drawn by the power it carries against the bench's brightest source (rays and envelopes, 2D and 3D): on
    // unless the bench turns it off, so every bench, old or new, has it (ui/render.js powerFade)
    byPower: L ? L.byPower !== false : true,
    // the 3D view's diffracted field in the light's own colours (Display › Field in true colour): kept only when on
    ...(L && L.field3d === 'colour' ? { field3d: 'colour' } : {}),
    // while sweeps play, fading trails of the frames before: kept only when on
    ...(L && L.trail === true ? { trail: true } : {}),
    // the rays drawn wider than 1.2 px on the screen (up to 4), and with a soft glow round them: kept only when set
    ...(L && isFinite(L.rayWidth) && +L.rayWidth > 1.2 ? { rayWidth: Math.min(4, +L.rayWidth) } : {}),
    ...(L && L.glow === true ? { glow: true } : {}),
  };
}
/* The group a part is picked and moved with: the larger one it is in (within), a mounted optic's or an assembly's own group
   kept whole inside it, else its own; '' for a part in none */
export const wholeId = el => (el && (el.within || el.group)) || '';
export const oneGroup = list => list.length > 1 && !!wholeId(list[0]) && list.every(e => wholeId(e) === wholeId(list[0]));
/* A group's spin (a lighthouse's lamp ring, a polygon scanner): each group's pivot part with its spin changed turns the
   rest of the group about its own x, y by the change, their angles too, and the fibres between them; spun then
   says where they are. Done before each trace (engines/trace.js traceScene), so a sweep of spin plays it. */
export function applySpins() {
  for (const p of project.elements) {
    if (!p.pivot || !wholeId(p)) continue;
    const d = (p.spin || 0) - (p.spun || 0);
    if (!d) continue;
    const r = d * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), rot = (x, y) => [p.x + (x - p.x) * c - (y - p.y) * s, p.y + (x - p.x) * s + (y - p.y) * c];
    const mates = project.elements.filter(e => e !== p && wholeId(e) === wholeId(p) && e.bench === p.bench), ids = new Set([p.id, ...mates.map(e => e.id)]);
    for (const e of mates) { [e.x, e.y] = rot(e.x, e.y); e.angle = +((((e.angle + d) % 360) + 540) % 360 - 180).toFixed(9);
      // (an optic in a stock holder is carried round with its holder as it stands: its post and base turned, no adjuster touched)
      const H = e.held;
      if (H) { for (const k of ['post', 'base']) if (typeof H[k] === 'number') H[k] = seat9(seatWrap(H[k] + d)); if (Array.isArray(H.was)) H.was = [seat9(seatWrap(H.was[0] + d)), H.was[1]]; }
    }
    for (const F of project.fibres || []) if (ids.has(F.a[0]) && ids.has(F.b[0])) for (const n of F.path || []) {
      [n.x, n.y] = rot(n.x, n.y);
      for (const k of ['h1', 'h2']) if (Array.isArray(n[k])) n[k] = [n[k][0] * c - n[k][1] * s, n[k][0] * s + n[k][1] * c];
    }
    p.spun = p.spin || 0;
  }
}
/* A mounted optic: a group that is one optical part and the imported bodies that hold it (its mount, its post, its
   base). To the person it is one part: picked, named, listed and placed as the optic. For any of its members,
   { optic, bodies }; null for any other part. */
export function holderOf(el) {
  if (!el || !el.group) return null;
  let optic = null; const bodies = [];
  for (const e of project.elements) {
    if (e.group !== el.group || e.bench !== el.bench) continue;
    if (e.type === 'stl') bodies.push(e); else if (optic || e.type === 'draw') return null; else optic = e;
  }
  return optic && bodies.length ? { optic, bodies } : null;
}
/* the same with the holder's bodies that are suppressed: they are off the bench but still the holder's, so they keep
   their places in it and no other is made in their stead. dupes: suppressed stock pieces the bench has another of (made
   by JEKray up to 1.1, which did not count them), to go */
export function holderAll(el) {
  if (!el || !el.group) return null;
  const mine = e => e.group === el.group && e.bench === el.bench, H = holderOf(project.elements.find(mine));
  const off = (project.suppressed || []).filter(e => mine(e) && e.type === 'stl');
  const optic = H ? H.optic : off.length ? project.elements.filter(mine) : null;
  if (!H && !(optic && optic.length === 1 && optic[0].type !== 'draw' && optic[0].type !== 'stl')) return null;
  const live = H ? H.bodies : [], dupes = off.filter(b => b.stock && live.some(q => q.stock && q.stock.piece === b.stock.piece));
  return { optic: H ? H.optic : optic[0], bodies: live.concat(off.filter(b => !dupes.includes(b))), ...(dupes.length ? { dupes } : {}) };
}
/* a mounted optic suppressed with all of its holder, from any of its parts: still one part to the person. { optic, bodies }; else null */
export function heldOff(el) {
  if (!el || !el.suppressed || !el.group) return null;
  const all = allParts().filter(e => e.group === el.group && e.bench === el.bench), of = all.filter(e => e.type !== 'stl');
  return of.length === 1 && of[0].type !== 'draw' && all.length > 1 && all.every(e => e.suppressed) ? { optic: of[0], bodies: all.filter(e => e.type === 'stl') } : null;
}
/* a selection that is one mounted optic, whole: { optic, bodies }; else null */
export function heldWhole(list) {
  const H = list.length > 1 ? holderOf(list[0]) : null;
  return H && list.length === H.bodies.length + 1 && list.every(e => e.group === list[0].group) ? H : null;
}
/* An optic in a stock holder is held to what the holder lets it do (core/holders.js holderHold), at once: whatever sets
   its tip or roll (a number typed, a ring dragged in 3D, a script) leaves it within the holder's reach, so nothing
   between the setting and the next trace (a worker sent the bench, a picture drawn) meets an angle the hardware
   cannot take. */
export function holdOptic(el) {
  const H = el && el.group ? holderAll(el) : null, b = H && H.optic === el ? H.bodies.find(q => q.stock) : null;
  if (b) holderHold(el, b.stock.style);
}
/* The bodies of a mounted optic stand where the optic puts them: moved or turned (by a drag, a number typed, a sweep, a
   mate), the optic takes its holder with it, each body keeping its place and angle in the holder's own frame. A body
   moved on its own (picked alone, to seat the optic in it) is taken as its new place there. Done before each trace
   (engines/trace.js traceScene), as a group's spin is. What each body keeps is not in the file: it is read from where
   the parts stand when they are first met.

   A holder's frame is its seat: where the optic's middle is, and the way the holder faces, with its adjusters at
   rest. For every holder but a kinematic one that is the optic as it stands. A kinematic holder (core/holders.js) is
   posed: its mount keeps the pose it was last put in (stock.pose: the tilt, tip and roll its adjusters give) and its
   own angle is the way the holder faces, so the seat is the optic's place less what that pose moved it by. The optic's
   tip (and on a plate lying flat, its roll) is the pose's; on a kinematic mount the optic's angle against the
   holder's is its tilt, as far as the adjuster reaches.

   An optic in a stock holder is set as the hardware is (its `held`): post, the way its post is turned in its post
   holder, which swings the mount and the optic round the post's axis; tilt, a kinematic mount's tilt adjuster; base,
   the way the base lies on the table, which the post's turning does not change. Its angle is post + tilt. held.was is
   the post and tilt it is placed at, so a change to either is seen and made about the right axis. Its angle set
   outright is the adjuster's as far as it reaches; beyond that the holder is put down again facing the new way, the
   optic where it is. Its height is the post sliding in its holder, as far as the post reaches (stock.reach). The optic is then put where the pose swings it to about the mount's ball, the moving plate
   with it, and each adjuster driven and turned as far as the pose needs. */
const HELD = new WeakMap(), BASED = new WeakMap();
const seatWay = a => { const w = seat9(seatWrap(a)); return w === -180 ? 180 : w; };        // (one way of writing an angle, so that a mount brought back is as it was, to the last digit)
const seatWrap = a => ((a % 360) + 540) % 360 - 180, seat6 = v => +v.toFixed(6) + 0, seat9 = v => +v.toFixed(9) + 0;      // (+ 0: a hair under nought is nought, not minus it, which a file would not keep)
const seatZ = (e, z) => { if (z === BEAM_Z) delete e.z; else e.z = z; };
const seatTurn = (deg, u, v) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [u * c - v * s, u * s + v * c]; };
/* what an optic in a stock holder is placed at: the way its post is turned, its tilt adjuster, and the pose its mount keeps */
function seatWas(o, stock) {
  const mount = stock.find(b => b.stock.piece === 'mount'), kin = stock[0].stock.style === 'kin' && mount && mount.stock.pivot && mount.stock.at ? mount : null;
  const pose = (kin && kin.stock.pose) || { tilt: 0, tip: 0, roll: 0 }, ring = !!kin && stock[0].stock.kind === 'ring';
  const W = o.held && Array.isArray(o.held.was) ? o.held.was : [kin ? kin.angle || 0 : o.angle || 0, ring ? pose.tilt : 0];
  return { kin, ring, pose, post: W[0], tilt: ring ? W[1] : 0 };
}
/* where the post of an optic's stock holder stands on the bench ({ x, y }): what the optic turns about when its post is
   turned in its holder. null for a part in no stock holder. */
export function holderPost(o) {
  const H = o && o.group ? holderAll(o) : null, stock = H && H.optic === o ? H.bodies.filter(b => b.stock) : [];
  if (!stock.length) return null;
  const w = seatWas(o, stock), D = w.kin ? kinShift(w.kin.stock.pivot, w.pose) : [0, 0, 0], ax = stock[0].stock.axis || [0, 0];
  const [dx, dy] = seatTurn(w.post, ax[0] - D[0], ax[1] - D[1]);
  return { x: o.x + dx, y: o.y + dy };
}
function seatHolder(H) {
  const o = H.optic, stock = H.bodies.filter(b => b.stock);
  if (!stock.length) { if (o.held) delete o.held; return { x: o.x, y: o.y, z: zOf(o), angle: o.angle || 0, pose: null }; }
  const mount = stock.find(b => b.stock.piece === 'mount'), style = H.style = holderStyleOf(o, stock[0].stock.style, !!mount);
  holderHold(o, style);
  const kind = stock[0].stock.kind, poseNow = tilt => ({ tilt, tip: o.tip || 0, roll: kind === 'ring' ? 0 : o.roll || 0 });
  const kinOf = m => (style === 'kin' && m && m.stock.pivot && m.stock.at ? m.stock.pivot : null);
  let P = kinOf(mount);
  // where it is placed now: the post turned to A0, the tilt adjuster at T0, so its seat is its place less what that pose moved it by
  const w = seatWas(o, stock), was = w.pose, A0 = w.post, T0 = w.tilt, D0 = P ? kinShift(P, was) : [0, 0, 0], [dx0, dy0] = seatTurn(A0, D0[0], D0[1]);
  const hd = o.held || (o.held = {}), ax = stock[0].stock.axis || [0, 0], lim = kinLimit(o);
  if (typeof hd.post !== 'number') hd.post = A0;
  if (w.ring && typeof hd.tilt !== 'number') hd.tilt = T0;
  const S0 = [o.x - dx0, o.y - dy0];
  let sx = S0[0], sy = S0[1], A = A0, tilt = T0, put = false;
  const direct = Math.abs(seatWrap((o.angle || 0) - (A0 + T0))) > 1e-9;
  // the post turned in its holder: the mount and the optic swing round the post's axis, the base where it lies
  if (hd.post !== A0) { A = hd.post; const [px, py] = seatTurn(A0, ax[0], ax[1]), [qx, qy] = seatTurn(A, ax[0], ax[1]); sx += px - qx; sy += py - qy; put = true; }
  // the tilt adjuster turned, as far as it goes
  if (w.ring && hd.tilt !== T0) { tilt = Math.max(-lim, Math.min(lim, hd.tilt)); put = true; }
  else if (direct && hd.post === A0) {
    // its angle set outright (typed, a script, a mate, an older sweep): the adjuster's as far as it reaches; beyond
    // that the whole holder is put down again facing the new way, the optic where it is
    if (!w.ring) A = o.angle || 0;
    else {
      tilt = seatWrap((o.angle || 0) - A0);
      const sw = o.sweeps && o.sweeps.angle, span = sw ? Math.abs(sw.max - sw.min) : 0;
      // (a sweep of its angle wider than the adjuster's whole reach turns the holder with it; a narrower one that runs
      // out of reach seats the holder facing the sweep's middle, so the adjuster takes all of it from then on)
      if (span > 2 * lim) { A = o.angle || 0; tilt = 0; }
      else if (Math.abs(tilt) > lim + 1e-9) {
        A = o.angle || 0;
        if (sw) { const mid = (sw.min + sw.max) / 2; if (Math.abs(seatWrap(A - mid)) <= lim + 1e-9) A = mid; }
        tilt = seatWrap((o.angle || 0) - A);
      }
    }
    put = true;
  }
  tilt = seat9(tilt);
  hd.post = A; if (w.ring) hd.tilt = tilt; else delete hd.tilt;
  hd.was = [A, tilt];
  if (Math.abs(seatWrap((o.angle || 0) - (A + tilt))) > 1e-9) o.angle = seat9(seatWrap(A + tilt));
  // the base, flat on the table: as it was put down (an older file: as it was drawn), or as its body was turned by hand
  const basePiece = stock.find(b => b.stock.piece === 'base');
  if (typeof hd.base !== 'number') hd.base = seat9(A0 + ((basePiece && basePiece.stock.turn) || 0));
  if (basePiece && BASED.has(basePiece) && BASED.get(basePiece)[1] === hd.base && (basePiece.angle || 0) !== BASED.get(basePiece)[0]) hd.base = basePiece.angle || 0;
  const S = { x: seat9(sx), y: seat9(sy), z: seat6(zOf(o) - D0[2]), angle: A, pose: P ? poseNow(tilt) : null, shift: D0, was, A0, x0: S0[0], y0: S0[1], put };
  // made again where the optic changed (its size, its height) or the shapes did: the pieces it has now, the optic left where it is
  // (its post and post holder the lengths they are: chosen, or the ones it was first made with)
  const postPiece = stock.find(b => b.stock.piece === 'post'), opts = { post: postPiece && postPiece.stock.len, hold: basePiece && basePiece.stock.hold, pick: stock.some(b => b.stock.pick), imperial: project.hardware === 'imperial' };
  // set higher or lower than its post reaches in its holder: another post and holder that do reach it are chosen
  // (held.keep: these lengths stay, and it stops at the end of their reach)
  const reach0 = (stock.find(b => b.stock.reach) || { stock: {} }).stock.reach, swap = !!reach0 && !opts.pick && !hd.keep && (S.z < reach0[0] - 1e-9 || S.z > reach0[1] + 1e-9);
  if (swap) opts.post = opts.hold = 0;
  const key = opts.pick || swap ? '' : holderKey(o, S.z, style, opts);
  if (stock.some(b => b.stock.key !== key)) {
    const made = holderBodies(Object.assign({}, o, { x: S.x, y: S.y, angle: S.angle, tip: 0, roll: 0 }), S.z, style, opts) || [];
    // a piece moved by hand from where it was made (to clear a neighbour) keeps that move, in the holder's frame
    const moved = new Map();
    for (const b of stock) if (b.stock.at && b.stock.ride === undefined && !b.stock.adj && !b.stock.unit && b.stock.piece !== 'base' && b.stock.piece !== 'screw') {
      const [u, v] = seatTurn(-S.A0, b.x - S.x0, b.y - S.y0), du = u - b.stock.at[0], dv = v - b.stock.at[1];
      if (Math.hypot(du, dv) > 1e-6) moved.set(b, [du, dv]);
    }
    const P2 = kinOf(made.find(q => q.stock.piece === 'mount'));
    if (P2) {
      if (!S.pose) S.pose = poseNow(0);
      const D = kinShift(P2, S.pose), d = [D[0] - S.shift[0], D[1] - S.shift[1], D[2] - S.shift[2]], [dx, dy] = seatTurn(S.angle, d[0], d[1]);
      for (const q of made) { q.x = seat9(q.x - dx); q.y = seat9(q.y - dy); q.z = seat6(q.z - d[2]); }
      S.x = seat9(S.x - dx); S.y = seat9(S.y - dy); S.z = seat6(S.z - d[2]); S.shift = D; S.was = S.pose; S.A0 = S.angle; S.put = false;
    } else S.pose = null;
    for (const b of stock) {
      const n = made.find(q => q.stock.piece === b.stock.piece);
      if (!n) { H.drop = (H.drop || []).concat(b); continue; }
      const mv = moved.get(b), [mx, my] = mv ? seatTurn(S.angle, mv[0], mv[1]) : [0, 0];
      b.mesh = n.mesh; b.x = seat9(n.x + mx); b.y = seat9(n.y + my); b.angle = n.angle; seatZ(b, n.z); delete b.tip; delete b.roll; if (b.stock.key || !b.stock.at) b.colour = n.colour;      // (from a link, without its shape: in the colour it has)
      b.stock = Object.assign({}, n.stock); HELD.delete(b);
    }
    for (const n of made) if (!stock.some(b => b.stock.piece === n.stock.piece)) {
      const b = normElement(Object.assign(n, { bench: o.bench, group: o.group, within: o.within }));
      // (an adapter ring from an older file was kept as a plain body beside the holder: this one stands in its place)
      if (n.stock.piece === 'adapter') { const old = H.bodies.filter(q => !q.stock && / adapter ring$/.test(q.name || '')); if (old.length) H.drop = (H.drop || []).concat(old); }
      H.add = (H.add || []).concat(b); H.bodies.push(b);
    }
    P = P2;
  }
  // as high as its post lets it stand in its holder
  const reach = (H.bodies.find(b => b.stock && b.stock.reach && !(H.drop || []).includes(b)) || { stock: {} }).stock.reach;     // (a piece its new holder has not, about to go, says nothing)
  if (reach) { const z = Math.max(reach[0], Math.min(reach[1], S.z)); if (z !== S.z) { S.z = seat6(z); S.put = true; } }
  // the optic where its seat and its pose put it (swung about the mount's ball); the mount keeps the pose
  const m = P && S.pose ? H.bodies.find(b => b.stock && b.stock.piece === 'mount') : null, D = m ? kinShift(P, S.pose) : [0, 0, 0], q = S.was;
  if (S.put || (m && (!q || q.tilt !== S.pose.tilt || q.tip !== S.pose.tip || q.roll !== S.pose.roll || S.A0 !== S.angle))) {
    const [dx, dy] = seatTurn(S.angle, D[0], D[1]);
    o.x = seat9(S.x + dx); o.y = seat9(S.y + dy); seatZ(o, seat9(S.z + D[2]));
  }
  if (m) m.stock.pose = S.pose;
  S.base = hd.base; S.axis = (H.bodies.find(b => b.stock && b.stock.axis) || { stock: {} }).stock.axis || [0, 0];
  return S;
}
/* the post holder, its thumbscrew and the base stay on the table: round the post's axis, the way the base lies */
function seatUnit(b, S) {
  const [px, py] = seatTurn(S.angle, S.axis[0], S.axis[1]), [ux, uy] = seatTurn(S.base, b.stock.at[0] - S.axis[0], b.stock.at[1] - S.axis[1]);
  b.x = seat9(S.x + px + ux); b.y = seat9(S.y + py + uy); b.angle = S.base; delete b.tip; delete b.roll;
  if (typeof b.stock.zabs === 'number') seatZ(b, b.stock.zabs);
  BASED.set(b, [S.base, S.base]); HELD.delete(b);
}
/* While f runs the mounts stay where they stand, whatever becomes of their optics: a study that tries a laser's light from other
   directions (a field angle: engines/pd-cavity.js aberSweep) and then puts it back moves no laser, and its mount is not to be
   led about after it. (It was, by way of the post it turns on, and did not come back: a little further off at each plot.) */
let mountsStill = 0;
export function mountsHeld(f) { applyHolders(); mountsStill++; try { return f(); } finally { mountsStill--; } }
export function applyHolders() {
  if (mountsStill) return;
  const groups = new Map(), posed = [], stood = new Set();
  let drop = null, add = null;
  const off = project.suppressed || [];
  for (const b of off.length ? project.elements.concat(off) : project.elements) {
    if (b.type !== 'stl' || !b.group) continue;
    const k = b.group + '|' + b.bench;
    if (!groups.has(k)) {
      const H = off.length ? holderAll(b) : holderOf(b);
      if (H) { if (H.dupes) drop = (drop || []).concat(H.dupes); H.seat = seatHolder(H); if (H.optic.held) stood.add(H.optic); if (H.drop) drop = (drop || []).concat(H.drop); if (H.add) add = (add || []).concat(H.add); }
      groups.set(k, H);
    }
    const H = groups.get(k);
    if (!H || (H.drop && H.drop.includes(b)) || (H.dupes && H.dupes.includes(b))) { HELD.delete(b); continue; }
    const S = H.seat, o = H.optic;
    if (b.stock && (b.stock.ride !== undefined || b.stock.adj)) { posed.push([b, H]); continue; }
    if (b.stock && b.stock.unit && b.stock.at) { seatUnit(b, S); continue; }
    if (!b.stock) {
      // an imported body keeps its height against the optic's: lifted, the optic takes its holder up with it (a body
      // lifted on its own, the optic still, is taken as its new height there)
      const m = HELD.get(b), z = zOf(b);
      if (m && m.o === o && m.z !== undefined && m.oz !== S.z && m.bz === z) seatZ(b, seat6(S.z + m.z));
    }
    if (b.stock) {
      // its height is the holder's: a stock piece stands as far under (or over) the optic's seat as it was made to,
      // however the parts were lifted (a lift of the whole holder moves every piece alike, and a post holder made
      // shorter or longer on the way would be left hanging)
      if (typeof b.stock.dz !== 'number') b.stock.dz = seat6(zOf(b) - S.z);
      seatZ(b, seat6(S.z + b.stock.dz));
    }
    if (b.stock) b.angle = seatWay(b.angle || 0);
    const m = HELD.get(b);
    if (!m || m.o !== o || (m.p[0] === S.x && m.p[1] === S.y && m.p[2] === S.angle)) {
      // (where it was put and has not been moved from: its place in the holder is the one it was put there by, not read back
      // from a rounded one, which crept by the last digit each time round a sweep. A stock piece's is the one it was made
      // at, or was moved to by hand, to a nanometre: the same in every copy of the bench)
      const mine = m && m.o === o && m.at && m.at[0] === b.x && m.at[1] === b.y && m.at[2] === (b.angle || 0);
      let [u, v] = seatTurn(-S.angle, b.x - S.x, b.y - S.y), w = (b.angle || 0) - S.angle;
      if (mine) [u, v, w] = m.r;
      else if (b.stock) {
        const at = b.stock.at;
        [u, v] = at && Math.hypot(u - at[0], v - at[1]) < 3e-6 ? at : [seat6(u), seat6(v)]; w = seat6(seatWrap(w));
        const [dx, dy] = seatTurn(S.angle, u, v); b.x = seat9(S.x + dx); b.y = seat9(S.y + dy); b.angle = seatWay(S.angle + w);
      }
      HELD.set(b, { o, p: [S.x, S.y, S.angle], at: [b.x, b.y, b.angle || 0], r: [u, v, w], z: seat6(zOf(b) - S.z), oz: S.z, bz: zOf(b) });
      continue;
    }
    const [dx, dy] = seatTurn(S.angle, m.r[0], m.r[1]);
    b.x = seat9(S.x + dx); b.y = seat9(S.y + dy);
    b.angle = b.stock ? seatWay(S.angle + m.r[2]) : seat9(seatWrap(S.angle + m.r[2]));
    m.p = [S.x, S.y, S.angle]; m.at = [b.x, b.y, b.angle]; m.z = seat6(zOf(b) - S.z); m.oz = S.z; m.bz = zOf(b);
  }
  if (add) for (const b of add) { project.elements.push(b); const H = groups.get(b.group + '|' + b.bench); if (b.stock.ride !== undefined || b.stock.adj) posed.push([b, H]); else if (b.stock.unit && b.stock.at) seatUnit(b, H.seat); }
  // a piece that moves with its optic (a kinematic mount's front plate, a rotation mount's ring) stands where the optic
  // puts it; an adjuster where the pose drives it to, turned as far as that takes
  for (const [b, H] of posed) {
    const o = H.optic, S = H.seat, st = b.stock;
    const q = st.adj ? (S.pose && st.at ? holderAdj(S, st, S.pose) : null)
      : holderRide(st.piece === 'ring' ? Object.assign({}, o, { tip: 0, roll: (o.roll || 0) + (typeof o.axis === 'number' ? o.axis : 0) }) : o, zOf(o), st.ride, st.side || 0, st.rise || 0);
    if (!q) continue;
    b.x = q.x; b.y = q.y; b.angle = q.angle; seatZ(b, q.z);
    if (q.tip) b.tip = q.tip; else delete b.tip;
    if (q.roll) b.roll = seat6(seatWrap(q.roll)); else delete b.roll;
  }
  if (drop) { const gone = new Set(drop); project.elements = project.elements.filter(e => !gone.has(e)); if (off.length) project.suppressed = off.filter(e => !gone.has(e)); }
  // (a part no longer in a stock holder has none of its settings)
  for (const e of project.elements) if (e.held && !stood.has(e)) delete e.held;
}
/* The parts given, some of them copies set otherwise than the bench has them (els; was: copy → the part it is of), with the
   holders of those standing where they would for the copies: as the bench would be had they been set so (ui/sweeps.js
   restParts). A holder's bodies come as copies too, and nothing on the bench itself moves. */
export function holdersFor(els, was) {
  const groups = new Set([...was.keys()].filter(e => e.type !== 'stl' && e.group).map(e => e.group + '|' + e.bench));
  const mine = e => e.group && groups.has(e.group + '|' + e.bench);
  if (!groups.size || !els.some(e => e.type === 'stl' && mine(e))) return els;
  const twin = new Map([...was].map(([c, e]) => [e, c])), live = project;
  const copy = e => { const c = Object.assign({}, e); for (const k of ['stock', 'held']) if (c[k]) c[k] = structuredClone(c[k]); twin.set(e, c); return c; };
  let out = els.map(e => (mine(e) && !was.has(e) ? copy(e) : e));
  // (each body's place in its holder is what the bench has it at, not one read from where the played part and it stand)
  for (const [e, c] of twin) if (e.type === 'stl') {
    const m = HELD.get(e); if (m) HELD.set(c, Object.assign({}, m, { o: twin.get(m.o) || m.o, p: m.p.slice() }));
    if (BASED.has(e)) BASED.set(c, BASED.get(e));
  }
  const of = out.filter(mine);
  setProject(Object.assign({}, live, { elements: of.filter(e => !e.suppressed), suppressed: of.filter(e => e.suppressed) }));
  try {
    applyHolders();
    const now = new Set(project.elements.concat(project.suppressed)), had = new Set(of);
    out = out.filter(e => !had.has(e) || now.has(e)).concat([...now].filter(e => !had.has(e)));
  } finally { setProject(live); }
  return out;
}
/* A Lamp's rays (any but a flat point, which keeps the plain fan of rays 360/N apart: engines/trace.js). Its rays in
   all (rays) are spread evenly over the band of directions it shines in: rings of latitude at k/rings of elev above and
   below the bench plane (one ring, the plane, without elev), each ring given rays in proportion to its share of the
   sphere (its cosine), every other ring turned half a step, so the directions pack as a honeycomb, not a grid. A lamp
   with a size sends each from its face as seen from that direction, in 3D: a point across the outline it shows that
   way (from an even two-dimensional sequence, so neighbouring rays start far apart), then out along the ray to where it
   leaves the lamp. Uniform across the face seen from any direction is how a glowing surface looks (Lambertian), so its
   size shows: the rays a lens collects leave from all over it. A sphere is lampD across; a cylinder lampD across and
   lampL long, its axis along the lamp's direction tipped up by lampTip (90: standing up; 0: lying along its direction).
   [x, y, z, azimuth (rad, on the bench), elevation (rad)], on the bench, z above the breadboard. */
export const lampAxis = el => { const a = (el.angle || 0) * Math.PI / 180, t = (isFinite(el.lampTip) ? el.lampTip : 90) * Math.PI / 180; return [Math.cos(t) * Math.cos(a), Math.cos(t) * Math.sin(a), Math.sin(t)]; };
const lampDot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
/* where a line from q (relative to the lamp's centre) along d leaves the lamp (the far end of its stretch inside), or null */
function lampExit(el, q, d) {
  const r = el.lampD / 2;
  if (el.lampShape !== 'cylinder') {
    const b = lampDot(q, d), c = lampDot(q, q) - r * r, disc = b * b - c;
    return disc < 0 ? null : -b + Math.sqrt(disc);
  }
  const A = lampAxis(el), h = el.lampL / 2, qA = lampDot(q, A), dA = lampDot(d, A);
  const qp = [q[0] - qA * A[0], q[1] - qA * A[1], q[2] - qA * A[2]], dp = [d[0] - dA * A[0], d[1] - dA * A[1], d[2] - dA * A[2]];
  let lo = -Infinity, hi = Infinity;
  const a2 = lampDot(dp, dp), b2 = lampDot(qp, dp), c2 = lampDot(qp, qp) - r * r;
  if (a2 < 1e-12) { if (c2 > 0) return null; }
  else { const disc = b2 * b2 - a2 * c2; if (disc < 0) return null; const sq = Math.sqrt(disc); lo = (-b2 - sq) / a2; hi = (-b2 + sq) / a2; }
  if (Math.abs(dA) < 1e-12) { if (Math.abs(qA) > h) return null; }
  else { const t1 = (-h - qA) / dA, t2 = (h - qA) / dA; lo = Math.max(lo, Math.min(t1, t2)); hi = Math.min(hi, Math.max(t1, t2)); }
  return lo <= hi ? hi : null;
}
/* A housed lamp's directions (lampCone): its rays spread evenly over the cone its opening lets out (a spiral over the
   cap, each the same solid angle), about the lamp's direction tipped up by lampConeUp; those outside its band (elev)
   dropped. share: the part of the lamp's power they carry, the cap's solid angle (as kept) over the band's. */
function lampConeDirs(el, N) {
  const th = Math.min(180, el.lampCone / 2) * Math.PI / 180, c0 = Math.cos(th), a0 = (el.angle || 0) * Math.PI / 180, u = (el.lampConeUp || 0) * Math.PI / 180;
  const A = [Math.cos(u) * Math.cos(a0), Math.cos(u) * Math.sin(a0), Math.sin(u)];
  // two directions square to the axis
  const P = Math.abs(A[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], B1 = [A[1] * P[2] - A[2] * P[1], A[2] * P[0] - A[0] * P[2], A[0] * P[1] - A[1] * P[0]], l1 = Math.hypot(...B1);
  for (let i = 0; i < 3; i++) B1[i] /= l1;
  const B2 = [A[1] * B1[2] - A[2] * B1[1], A[2] * B1[0] - A[0] * B1[2], A[0] * B1[1] - A[1] * B1[0]];
  const eMax = (el.elev >= 90 ? 90 : el.elev) * Math.PI / 180 + 1e-12, dirs = [], GA = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const ct = 1 - (1 - c0) * (i + 0.5) / N, st = Math.sqrt(Math.max(0, 1 - ct * ct)), ph = i * GA, cp = Math.cos(ph) * st, sp = Math.sin(ph) * st;
    const d = [0, 1, 2].map(k => A[k] * ct + B1[k] * cp + B2[k] * sp), e = Math.asin(Math.max(-1, Math.min(1, d[2])));
    if (Math.abs(e) <= eMax) dirs.push([Math.atan2(d[1], d[0]), e]);
  }
  const band = 4 * Math.PI * Math.sin(Math.min(90, el.elev >= 90 ? 90 : el.elev) * Math.PI / 180);
  dirs.share = band > 0 ? Math.min(1, 2 * Math.PI * (1 - c0) * (dirs.length / N) / band) : 0;
  return dirs;
}
/* An LED's rays: light leaving a flat square chip evenly bright from every side (Lambertian). Each ray starts from a point of
   the chip (an even two-dimensional sequence over its square) and goes out in front of it, its direction spread by the
   share of light a flat face sends that way, as the cosine from its normal (an even spiral over the disc of sines), so
   each carries the same power. In a housing, those through its opening, sin\u00b2 of its half-angle being their share. */
function ledRays(el, N, z0) {
  const out = [], half = el.lampD / 2, a = (el.angle || 0) * Math.PI / 180, e = (el.tip || 0) * Math.PI / 180, r = (el.roll || 0) * Math.PI / 180, GA = Math.PI * (3 - Math.sqrt(5));
  const n = [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)], h0 = [-Math.sin(a), Math.cos(a), 0], v0 = [-Math.cos(a) * Math.sin(e), -Math.sin(a) * Math.sin(e), Math.cos(e)];
  const h = h0.map((q, i) => q * Math.cos(r) + v0[i] * Math.sin(r)), v = v0.map((q, i) => q * Math.cos(r) - h0[i] * Math.sin(r));
  const most = el.lampCone > 0 ? Math.sin(Math.min(90, el.lampCone / 2) * Math.PI / 180) : 1;
  if (el.lampCone > 0) out.share = most * most;
  for (let i = 0; i < N; i++) {
    const st = most * Math.sqrt((i + 0.5) / N), ct = Math.sqrt(1 - st * st), ph = i * GA, p = st * Math.cos(ph), q = st * Math.sin(ph);
    const s = (((0.5 + i * 0.7548776662466927) % 1) * 2 - 1) * half, t = (((0.5 + i * 0.5698402909980532) % 1) * 2 - 1) * half;
    const d = [0, 1, 2].map(k => n[k] * ct + h[k] * p + v[k] * q), P = [0, 1, 2].map(k => h[k] * s + v[k] * t + d[k] * 1e-7);
    out.push([el.x + P[0], el.y + P[1], z0 + P[2], Math.atan2(d[1], d[0]), Math.asin(Math.max(-1, Math.min(1, d[2])))]);
  }
  return out;
}
export function lampRaysOf(el) {
  const N = Math.max(1, Math.round(el.rays || 1)), a0 = (el.angle || 0) * Math.PI / 180, z0 = isFinite(el.z) && el.z !== null ? +el.z : BEAM_Z;
  if (isLedChip(el)) return ledRays(el, N, z0);
  if (el.lampCone > 0) return lampRaysAlong(el, lampConeDirs(el, N), z0);
  // rings each way: as set, or (0) as many as space the rays about as far apart up as round: the band's area 4π sin(elev)
  const eR = (el.elev || 0) * Math.PI / 180, R = el.elev > 0 ? (el.rings > 0 ? el.rings : Math.max(1, Math.round(eR / Math.sqrt(4 * Math.PI * Math.sin(eR) / N)))) : 0, lev = [];
  for (let k = -R; k <= R; k++) lev.push([k, R ? k / R * el.elev * Math.PI / 180 : 0]);
  const cs = lev.map(([, e]) => Math.cos(e)), sc = cs.reduce((x, y) => x + y, 0);
  const n = cs.map(c => Math.max(1, Math.round(N * c / sc)));
  n[R] += N - n.reduce((x, y) => x + y, 0);                       // the plane's ring makes up the total
  if (n[R] < 1) n[R] = 1;
  const dirs = [];
  lev.forEach(([k, e], q) => { const m = n[q], off = Math.abs(k) % 2 ? 0.5 : 0; for (let i = 0; i < m; i++) dirs.push([a0 + 2 * Math.PI * (i + off) / m, e]); });
  return lampRaysAlong(el, dirs, z0);
}
/* each direction's ray from across the lamp's face as seen that way (or its centre, a point lamp); share carried over */
function lampRaysAlong(el, dirs, z0) {
  const r = (el.lampD || 0) / 2, out = [];
  if (dirs.share !== undefined) out.share = dirs.share;
  if (!(r > 0)) { for (const [az, e] of dirs) out.push([el.x, el.y, z0, az, e]); return out; }
  const cyl = el.lampShape === 'cylinder', A = cyl ? lampAxis(el) : null, h = cyl ? el.lampL / 2 : 0;
  let seq = 0;
  dirs.forEach(([az, e]) => {
    const ce = Math.cos(e), d = [Math.cos(az) * ce, Math.sin(az) * ce, Math.sin(e)];
    // across the face it shows this way: u level and across the ray, v up it, both square to it
    const u = [-Math.sin(az), Math.cos(az), 0], v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    let hu = r, hv = r;
    if (cyl) { const au = lampDot(A, u), av = lampDot(A, v); hu = Math.abs(au) * h + r * Math.sqrt(Math.max(0, 1 - au * au)); hv = Math.abs(av) * h + r * Math.sqrt(Math.max(0, 1 - av * av)); }
    // the next points of the sequence (R2, the plastic number's) inside the outline: the first that meets the lamp
    let P = null;
    for (let tries = 0; tries < 64 && !P; tries++, seq++) {
      const a = (0.5 + seq * 0.7548776662466927) % 1, b = (0.5 + seq * 0.5698402909980532) % 1;
      let s, t;
      if (!cyl) { const rr = r * Math.sqrt(a), th = 2 * Math.PI * b; s = rr * Math.cos(th); t = rr * Math.sin(th); }
      else { s = (2 * a - 1) * hu; t = (2 * b - 1) * hv; }
      const q = [s * u[0] + t * v[0], s * u[1] + t * v[1], s * u[2] + t * v[2]], tx = lampExit(el, q, d);
      if (tx !== null) P = [q[0] + tx * d[0], q[1] + tx * d[1], q[2] + tx * d[2]];
    }
    if (!P) P = [0, 0, 0];
    out.push([el.x + P[0] + d[0] * 1e-7, el.y + P[1] + d[1] * 1e-7, z0 + P[2] + d[2] * 1e-7, az, e]);
  });
  return out;
}
/* whether a source sends its rays as a Lamp's (lampRaysOf), not as a fan */
export const lampEmits = el => !!(el && el.lamp && !el.lampFlat);
/* a Lamp's outline seen from above, in its own frame (x along its direction): a circle (a sphere, or a cylinder standing
   up), else a cylinder's footprint as it tips, its length L cos(tip) + D sin(tip); which light coming back is taken by */
export function lampFootprint(el) {
  const r = el.lampD / 2;
  if (el.lampShape !== 'cylinder') return { round: true, a: r, b: r };
  const t = (isFinite(el.lampTip) ? el.lampTip : 90) * Math.PI / 180, a = Math.abs(Math.cos(t)) * el.lampL / 2 + Math.abs(Math.sin(t)) * r;
  return a <= r + 1e-9 ? { round: true, a: r, b: r } : { round: false, a, b: r };
}
export function lampBody(el) {
  const F = lampFootprint(el);
  if (!F.round) return [[F.a, -F.b], [F.a, F.b], [-F.a, F.b], [-F.a, -F.b]];
  const out = [];
  for (let i = 0; i < 32; i++) { const t = 2 * Math.PI * i / 32; out.push([F.a * Math.cos(t), F.a * Math.sin(t)]); }
  return out;
}
/* a design's uid (a .optic's): random, letters and digits */
export const isOpticUid = u => typeof u === 'string' && /^[A-Za-z0-9_-]{8,40}$/.test(u);
export function opticUid() {
  const a = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(a); else for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
  return 'o' + Array.from(a, b => b.toString(36).padStart(2, '0')).join('').slice(0, 20);
}
export const lightOf = () => (project && project.light) || (project && (project.light = normLight(null, project.elements))) || { rays: true, envelope: true, field: false, scale: 'lin', byPower: true };
export function serialize() {
  return {
    format: PAGE_FORMAT, version: VERSION,
    name: project.name,
    // (its boxes, when it has any: core/boxes.js)
    ...(project.boxes && project.boxes.length ? { boxes: bxClone(project.boxes) } : {}),
    // a design (.optic, .rfd) carries the uid the benches using it are linked by (io/designs.js)
    ...(DESIGNER ? { uid: project.uid || (project.uid = opticUid()) } : {}),
    saved: new Date().toISOString(),
    view: project.view, snap: project.snap, ...(project.hardware === 'imperial' ? { hardware: 'imperial' } : inchHolders(allParts()) ? { hardware: 'metric' } : {}), maxBounces: project.maxBounces, minPower: project.minPower, ...(project.floorSet ? { floorSet: true } : {}), ghosts: project.ghosts, light: lightOf(),
    ...(project.accuracy && project.accuracy !== 'normal' ? { accuracy: project.accuracy } : {}), ...(project.accuracy === 'custom' ? { accCustom: normAccCustom(project.accCustom) } : {}),
    library: project.library || [],
    cavityLock: project.cavityLock || {},
    benches: project.benches, tab: project.tab,
    elements: allParts(),                              // the suppressed among them, in their places (state/project.js)
    fibres: allFibres(),
    ...(keptAssemblies().length ? { assemblies: keptAssemblies() } : {}),
    ...(keptMates().length ? { mates: keptMates() } : {}),
    measures: project.measures || [],
    notes: project.notes || '',
    ...(project.labelMm > 0 ? { labelMm: project.labelMm } : {}),
    ...(project.labelHide ? { labelHide: true } : {}),
    ...(project.labelFixed ? { labelFixed: true, labelPx: project.labelPx || 12 } : {}),
    ...(allParts().some(e => e.mod) ? { mods: modsCarried() } : {}),
    ...(project.style && (project.style.bg || project.style.holes === false) ? { style: project.style } : {}),
  };
}

/* Rulers and angles left on the bench: points, and for those on a beam its direction there */
export function normMeasures(list, benches) {
  const ids = new Set(benches.map(b => b.id)), out = [];
  for (const m of Array.isArray(list) ? list : []) {
    if (!m || (m.type !== 'ruler' && m.type !== 'angle') || !ids.has(m.bench) || !Array.isArray(m.pts) || m.pts.length !== (m.type === 'ruler' ? 2 : 3)) continue;
    const pts = m.pts.map(q => {
      if (!q || !isFinite(q.x) || !isFinite(q.y)) return null;
      const o = { x: +q.x, y: +q.y };
      if (isFinite(q.dx) && isFinite(q.dy) && q.beam !== undefined) Object.assign(o, { beam: 0, dx: +q.dx, dy: +q.dy });
      return o;
    });
    if (pts.every(Boolean)) out.push({ type: m.type, bench: m.bench, pts });
  }
  return out;
}
/* Fibres: port to port, each port taking one; length in m, loss in dB/km */
export function normFibres(list, els) {
  const byId = new Map(els.map(e => [e.id, e])), used = new Set(), out = [];
  const nPorts = e => (e.type === 'fcomp' ? (FC[e.kind] ? fcPortsOf(e).length : 0) : e.type === 'fibre' ? 1 : e.type === 'pic' ? PIC.ports(e).length : e.type === 'elec' ? (ELEC.KINDS[e.kind] ? ELEC.ports(e).length : 0) : 0) + (e.type !== 'elec' ? ELEC.extra(e).length : 0);
  // ELEC hook: an electrical port's direction, for wires
  const dir = x => { const e = byId.get(x[0]), P = !e ? null : e.type === 'elec' ? (ELEC.KINDS[e.kind] ? ELEC.ports(e)[x[1]] : null) : portsOf(e)[x[1]]; return P && P.elec || null; };
  const end = x => Array.isArray(x) && byId.has(String(x[0])) && (x[1] | 0) >= 0 && (x[1] | 0) < nPorts(byId.get(String(x[0]))) ? [String(x[0]), x[1] | 0] : null;
  for (const F of Array.isArray(list) ? list : []) {
    // (an electrical feedthrough had an in, port 0, and an out, port 1: it has one connector now, port 0, and a wire that
    // left its out leaves that)
    const one = x => { const e = Array.isArray(x) ? byId.get(String(x[0])) : null; return e && e.type === 'elec' && e.kind === 'thru' && (x[1] | 0) === 1 ? [x[0], 0] : x; };
    let a = F && end(one(F.a)), b = F && end(one(F.b));
    // a wire: from an output to an input, one wire to an input, any number from an output
    if (a && b && (dir(a) || dir(b))) {
      if (!dir(a) || !dir(b) || (dir(a) === dir(b) && dir(a) !== 'io')) continue;
      if (dir(a) === 'in' || dir(b) === 'out') [a, b] = [b, a];
      if (used.has(pkey(...b))) continue;
      used.add(pkey(...b));
      const pt = v => Array.isArray(v) && v.length === 2 && v.every(isFinite) ? [+v[0], +v[1]] : [0, 0];
      const path = Array.isArray(F.path) ? F.path.filter(n => n && isFinite(n.x) && isFinite(n.y)).map(n => ({ x: +n.x, y: +n.y, h1: pt(n.h1), h2: pt(n.h2) })) : [];
      out.push(Object.assign({ id: typeof F.id === 'string' ? F.id : uid(), a, b, wire: true, path }, F.route === 'square' ? { route: 'square' } : {}, partHex(F.lineColour) ? { lineColour: partHex(F.lineColour) } : {}));   // its own colour, when given one
      continue;
    }
    if (!a || !b || used.has(pkey(...a)) || used.has(pkey(...b)) || pkey(...a) === pkey(...b)) continue;
    used.add(pkey(...a)); used.add(pkey(...b));
    const pt = v => Array.isArray(v) && v.length === 2 && v.every(isFinite) ? [+v[0], +v[1]] : [0, 0];
    const path = Array.isArray(F.path) ? F.path.filter(n => n && isFinite(n.x) && isFinite(n.y)).map(n => ({ x: +n.x, y: +n.y, h1: pt(n.h1), h2: pt(n.h2) })) : [];
    out.push({ id: typeof F.id === 'string' ? F.id : uid(), a, b, len: Math.max(0, num(F.len, 1)), loss: Math.max(0, num(F.loss, 0.2)),
      disp: F.disp !== null && F.disp !== undefined && isFinite(F.disp) ? +F.disp : null,
      gamma: F.gamma !== null && F.gamma !== undefined && isFinite(F.gamma) && +F.gamma >= 0 ? +F.gamma : null,    // 1/(W km); null: from n2 and the mode area
      // what it does to polarisation: kept (an ideal fibre held still), random (standard fibre as
      // laid: a fixed but unknown birefringence, drifting with wavelength), pm (polarisation
      // maintaining, key at an angle to s, with its beat length and extinction ratio), or mm
      // (multimode: scrambled)
      ftype: ['smf', 'random', 'pm', 'mm'].includes(F.ftype) ? F.ftype : 'smf',
      // its ends: spliced (no reflection), or connectors: PC, APC, or a flat cleave
      conn: CONNS[F.conn] ? F.conn : 'splice',
      key: num(F.key, 0), beat: Math.max(0.1, num(F.beat, 4)), per: clamp(num(F.per, 25), 0, 60), seed: Math.round(num(F.seed, 1)),
      path, ta: isFinite(F.ta) && F.ta !== null ? Math.max(0, +F.ta) : null, tb: isFinite(F.tb) && F.tb !== null ? Math.max(0, +F.tb) : null,
      // its own colour on the bench and in exports, when given one
      ...(partHex(F.lineColour) ? { lineColour: partHex(F.lineColour) } : {}),
      // wound round a radius (mm), turns times: its bend loss (core/bend.js)
      ...(isFinite(F.bendR) && F.bendR > 0 ? { bendR: clamp(+F.bendR, 1, 1000), turns: isFinite(F.turns) && F.turns > 0 ? clamp(+F.turns, 0.01, 1e5) : 1 } : {}),
      wg: F.wg ? PIC.normWg(F.wg) : undefined,                                               // PIC hook: a waveguide on a chip
      route: F.route === 'square' ? 'square' : undefined });                                  // laid square (render.js squarePts)
  }
  return out;
}

export let VSRC = new Map();                  // the sources fibre tips make, by id (see tipSources)
export function setVSRC(v) { return (VSRC = v); }
export const FIBRE_COLOUR = '#e86fa6';        // fibres and fibre ports, rose: yellow is the electronics'
export const getEl = id => project.elements.find(e => e.id === id) || VSRC.get(id) || diodeById(id, project.elements);
/* every source: those on the benches, and those fibre tips make */
export const allSources = () => project.elements.filter(e => e.type === 'source').concat([...VSRC.values()]);
export const selected = () => selectedId ? getEl(selectedId) : null;

/* The wavelengths of the bench's own light, for what depends on wavelength where no light need fall on it (a part's own
   figures, a coating or a mod's plate designed for the bench): its sources', and on a bench lit only from fibres its fibre
   lasers' and LEDs'. None at all: a HeNe's */
export function benchNms() {
  const nms = v => [...new Set(v.map(x => +x.toFixed(2)))], src = nms(project.elements.filter(e => e.type === 'source').flatMap(e => sourceLines(e)));
  const v = src.length ? src : nms(project.elements.filter(e => e.type === 'fcomp' && e.kind === 'laser').map(e => e.wavelength));
  return v.length ? v : [633];
}

export function lensKind(el) {
  if (el.graded) return 'GRIN lens';
  if (el.diffractive) return el.asphere ? 'Diffractive asphere' : 'Diffractive lens';
  if (el.asphere) return 'Asphere';
  return 'Lens';
}

/* the parts the 3D view can show: a bench with others on it cannot go to 3D */
export const FREE_3D = new Set(['source', 'detector', 'spectrometer', 'ccd', 'screen', 'fibre', 'mirror', 'lens', 'cube', 'waveplate', 'polariser', 'crystal', 'faraday', 'isolator',
  'stop', 'block', 'mask', 'filter', 'grating', 'prism', 'gain', 'cell', 'nlc', 'particle', 'aom', 'eom', 'chopper', 'link', 'stl', 'draw']);

/* fibre components, circuit parts and chips: in the 3D view on the table, the fibres, wires and waveguides between
   them laid as tubes (ui/view3d.js); the light of free space does not meet them */
export const NET_3D = new Set(['fcomp', 'elec', 'pic']);

/* where a tab's 3D view opens from, when its bench says: [the way round the camera stands, degrees anticlockwise from +x;
   how high, degrees above the table]. null: the view finds its own (openingDir in ui/view3d.js) */
export const normLook = q => (Array.isArray(q) && q.length === 2 && q.every(v => typeof v === 'number' && isFinite(v)) ? [q[0] % 360, clamp(q[1], 5, 88)] : null);
export function loadProject(data) {
  hooks.view3dReset();        // another project: back to 2D, its views forgotten
  setLoadGen(loadGen + 1);
  if (!data || typeof data !== 'object') throw new Error('The file is not a ray tracer project.');
  if (!PAGE_FORMATS.includes(data.format)) throw new Error('This file is not a .jekray project.');
  if (data.version > VERSION) throw new Error('This project was saved by a newer version of the ray tracer.');
  if (!Array.isArray(data.elements)) throw new Error('The project has no element list.');
  const p = {
    name: String(data.name || 'Untitled bench'),
    view: {
      cx: num(data.view && data.view.cx, 0), cy: num(data.view && data.view.cy, 0),
      scale: Math.min(ZOOM_MAX, Math.max(0.05, num(data.view && data.view.scale, 4))),
    },
    snap: num(data.snap, 1),
    hardware: data.hardware === 'imperial' || (data.hardware === undefined && inchHolders(data.elements)) ? 'imperial' : 'metric',     // the posts and post holders its stock holders stand on: metric (/M) or imperial lengths
    maxBounces: Math.round(Math.min(100000, Math.max(1, num(data.maxBounces, 200)))),
    ghosts: data.ghosts === true,
    light: normLight(data.light, data.elements),
    minPower: Math.min(50, Math.max(1e-6, num(data.minPower, 0.1))),
    ...(data.floorSet === true ? { floorSet: true } : {}),
    // how finely its light is worked out: Draft, Normal or Fine (state/accuracy.js)
    accuracy: ACCURACIES.includes(data.accuracy) ? data.accuracy : 'normal',
    ...(data.accuracy === 'custom' ? { accCustom: normAccCustom(data.accCustom) } : {}),
    library: (Array.isArray(data.library) ? data.library : []).map(normMat).filter(m => m.table),
    cavityLock: data.cavityLock && typeof data.cavityLock === 'object' ? Object.fromEntries(Object.entries(data.cavityLock).filter(([, v]) => v === 'lock' || v === 'built')) : {},
    elements: [],
    mods: normCarried(data.mods),                  // the code of the mods its parts use: kept, never run from here
    ...(isOpticUid(data.uid) ? { uid: data.uid } : {}),       // a design's (.optic, .rfd): what benches using it are linked by
  };
  setProject(p);
  for (const e of data.elements) {
    // a screen's particle (files before 1.1): a Particle part of its own beside the screen, which keeps the rest
    if (e && e.type === 'screen' && e.trap === 'sphere') {
      const sc = normElement(Object.assign({}, e, { trap: 'none' }));
      if (sc) { p.elements.push(sc); const q = normElement(Object.assign(PARTS.particle.fromScreen(Object.assign({}, e, { id: sc.id })), { id: sc.id + '-particle' })); if (q) p.elements.push(q); }
      continue;
    }
    const n = normElement(e); if (n) p.elements.push(n);
  }
  if (Array.isArray(data.benches) && data.benches.length) {
    const vw = v => ({ cx: num(v && v.cx, 0), cy: num(v && v.cy, 0), scale: Math.min(ZOOM_MAX, Math.max(0.05, num(v && v.scale, 4))) });
    p.benches = data.benches.filter(b => b && typeof b.id === 'string').map((b, i) => ({ id: b.id, name: String(b.name || 'Bench ' + (i + 1)).slice(0, 40), view: vw(b.view), ...(normLook(b.look) ? { look: normLook(b.look) } : {}), ...(normTable(b.table) ? { table: normTable(b.table) } : {}) }));
    p.tab = data.tab;
  } else p.benches = [{ id: 'b1', name: 'Bench 1', view: p.view, ...(normLook(data.look) ? { look: normLook(data.look) } : {}), ...(normTable(data.table) ? { table: normTable(data.table) } : {}) }];
  ensureBenches(p);
  p.fibres = normFibres(data.fibres, p.elements);
  p.assemblies = normAssemblies(data.assemblies, p.elements);
  p.mates = normMates(data.mates, p.elements);                 // faces of parts held together (core/mates.js)
  // (a stock holder's pieces kept without their shapes, as the examples have them: made again from what they are)
  if (p.elements.some(e => e.type === 'stl' && e.stock && !e.mesh)) applyHolders();
  partitionParts(p);                                           // the suppressed parts, and the fibres plugged into them, kept apart
  // (what holds an optic is met where the file has it, now: a sweep's step set in a worker before its first trace would
  // otherwise move the optic out of a mount that does not know it yet)
  if (p.elements.some(e => e.type === 'stl' && e.group)) applyHolders();
  p.measures = normMeasures(data.measures, p.benches);
  p.notes = typeof data.notes === 'string' ? data.notes.slice(0, 20000) : '';
  if (isFinite(data.labelMm) && data.labelMm > 0) p.labelMm = clamp(+data.labelMm, 1e-6, 1e4);     // parts' names, mm high
  if (data.labelHide === true) p.labelHide = true;
  if (data.labelFixed === true) { p.labelFixed = true; p.labelPx = isFinite(data.labelPx) ? clamp(Math.round(+data.labelPx), 6, 40) : 12; }   // or px on the screen
  // the bench's colour and its holes (Display › Theme)
  const st = data.style && typeof data.style === 'object' ? data.style : {};
  p.style = {};
  if (typeof st.bg === 'string' && /^#[0-9a-f]{6}$/i.test(st.bg)) p.style.bg = st.bg.toLowerCase();
  if (st.holes === false) p.style.holes = false;
  hooks.benchStyleShown();      // after the page is set up, on first load
  p.boxes = bxNorm(data.boxes, p);
  studiesNew();                 // (read whole: what was found on the bench before is not this one's)
  return p;
}

/* a photodetector as the literature draws it: a semicircle, its flat side the active face towards the light */
export const detR = el => Math.max(el.length / 2 + 1.5, 4);

/* a source's body, in mm on the bench (so it zooms with everything else): its length and its half-width. A laser module
   60 mm long and 11 across (as the common tube modules are), or wide enough for a beam wider than 8; or a chip's die a millimetre deep, none (a point of light in a device), or a housing at its own size (core/laser-housing.js) */
export const srcBody = el => isLedChip(el) ? { L: -LED_BACK, hw: ledHalf(el), chip: true } : laserHoused(el) ? { L: el.bodyL, hw: el.bodyW / 2, housed: true } : el.body === 'none' ? { L: 0.2, hw: Math.max(el.width / 2, 0.3), none: true }
  : el.body === 'chip' ? { L: 1, hw: Math.max(el.width / 2, 0.5) + 0.5, chip: true } : laserModule(el) || { L: 60, hw: Math.max(el.width / 2 + 1.5, 5.5) };
