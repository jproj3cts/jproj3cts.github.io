import { num } from '../core/maths.js';
import { clamp } from '../../../shared/core/limits.js';
import { normGrad } from '../core/gradient.js';
import { CRYSTAL_SHAPES, FILTER_TYPES } from '../core/crystals.js';
import { stopName } from '../core/mask.js';
import { DRAW_SHAPES } from './drawings.js';
import { TYPE_LABEL } from '../parts/registry.js';
import { lensKind } from './elements.js';
import { FC } from '../engines/fibre.js';
import { PIC } from '../engines/pic.js';
import { ELEC } from '../engines/elec.js';
import { modName } from '../engines/mods.js';
import { METAL_NK } from '../../../shared/core/metals.js';
import { normLayerMat } from '../../../shared/core/coatings.js';

/* ==========================================================================
   Project state
   ========================================================================== */

export let project = null;
export function setProject(v) { return (project = v); }
export let selectedId = null;
export function setSelectedId(v) { return (selectedId = v); }
// several selected: the one the panel shows is selectedId, the rest are here
export let extraSel = new Set();
export function setExtraSel(v) { return (extraSel = v); }
export const selectOne = id => { selectedId = id; extraSel.clear(); };
export let history = [], future = [];
export function setHistory(v) { return (history = v); }
export function setFuture(v) { return (future = v); }
export const uid = () => 'e' + Math.random().toString(36).slice(2, 9);

export const PRISM_SHAPES = { right: 'Right-angle prism', equilateral: 'Equilateral prism', window: 'Window', dove: 'Dove prism', penta: 'Pentaprism', amici: 'Amici roof prism', pellin: 'Pellin\u2013Broca prism', polygon: 'Polygon (its corners)' };
export const DOVE_RATIO = 4.224;              // a Dove prism's length over its height, for N-BK7 (as catalogue ones are)
/* a lens whose every face is flat and carries nothing that bends light: a window, a plate beam splitter */
export const flatPlate = el => !el.graded && !el.mmw && el.surfaces.every(s => s.R === null && !s.k && !s.a2 && !s.F && !s.fresnel && !(s.A || []).some(v => v) && !(s.ph || []).some(v => v));
/* a source's pulse is its own, or that of the laser it is split from (tau, engines: core/pulses.js) */
export function pulsedSource(el) { for (let n = 0; el && n < 20; n++) { const up = el.splitFrom && project.elements.find(e => e.id === el.splitFrom && e.type === 'source'); if (!up) return el.type === 'source' && el.tau > 0; el = up; } return false; }
/* what a source is called: an LED or a lamp; a laser, pulsed or CW; else (even illumination, a fan of rays) a source */
const sourceLabel = el => (el.lamp ? (el.lampShape === 'chip' ? 'LED' : 'Lamp') : el.mmw ? '' : pulsedSource(el) ? 'Pulsed laser' : el.gauss ? 'CW laser' : '');
export const typeLabel = el => el.mod ? modName(el) : el.type === 'source' && sourceLabel(el) ? sourceLabel(el) : el.type === 'stop' ? stopName(el) : el.type === 'mirror' && el.retro ? 'Retroreflector' : el.type === 'mirror' && el.film && el.film.um ? 'Pellicle' : el.type === 'prism' && el.sampler ? 'Beam sampler' : el.type === 'prism' && el.lenslets ? 'Microlens array' : el.type === 'ccd' && el.arr ? 'Wavefront sensor' : el.type === 'lens' && el.mmw ? 'RF lens' : el.type === 'lens' && flatPlate(el) ? (el.surfaces.some(s => s.coat && s.coat.film && s.coat.film.spec && s.coat.film.spec.target === 'split') ? 'Plate beam splitter' : 'Flat plate') : el.grin ? 'GRIN lens' : el.mmw && !el.mmw.part ? (el.type === 'source' ? 'Feed horn' : 'Receiving horn') : el.type === 'draw' ? DRAW_SHAPES[el.shape] : el.type === 'chopper' ? 'Optical chopper' : el.type === 'fcomp' ? (el.kind === 'pd' && el.balanced ? 'Balanced photodetector' : el.kind === 'pd' && el.diode ? 'Fibre photodiode' : el.led ? 'Fibre-coupled LED' : el.kind === 'amp' && el.soa ? 'Semiconductor optical amplifier' : el.kind === 'split' ? (el.combine ? 'Combiner, ' + el.ways + '\u00d71' : 'Splitter, 1\u00d7' + el.ways) : FC[el.kind].label) : el.type === 'detector' && el.diode ? 'Photodiode' : el.type === 'pic' ? PIC.label(el) : el.type === 'elec' ? ELEC.label(el) : el.type === 'lens' ? lensKind(el) : el.type === 'prism' ? PRISM_SHAPES[el.shape]
  : el.type === 'crystal' ? CRYSTAL_SHAPES[el.shape] : el.type === 'filter' ? (el.ftype === 'mesh' ? 'Metal mesh filter' : FILTER_TYPES[el.ftype] + ' filter') : TYPE_LABEL[el.type];

/* ---------- Suppressed parts ----------
   A part suppressed, as a CAD feature is, is out of the bench until it is unsuppressed: not drawn, in 2D or 3D, not
   picked, and nothing meets it, the light, the fibres, the circuits or any engine. It is kept apart for that:
   project.elements holds the parts in play, project.suppressed the suppressed ones (each with suppressed: true), and
   the fibres, wires and waveguides plugged into one wait in project.parked as they were (so the port it leaves is
   open). Everything that traces, draws, picks or reads the bench (every engine, the workers, the readouts, the 3D
   view) reads project.elements and project.fibres as ever and never sees them. What keeps the bench whole (the file,
   share links, Undo, the parts list, names) reads allParts() and allFibres(), which give them back in their places:
   _at, never saved, is where each stood among all the parts. */
const atOf = e => (typeof e._at === 'number' ? e._at : 1e9);
const placeAt = (e, i) => Object.defineProperty(e, '_at', { value: i, writable: true, configurable: true, enumerable: false });
function mergeAt(live, apart) {
  if (!apart || !apart.length) return live;
  const out = live.slice();
  for (const e of apart.slice().sort((a, b) => atOf(a) - atOf(b))) out.splice(Math.min(atOf(e), out.length), 0, e);
  return out;
}
export const allParts = (p = project) => (p ? mergeAt(p.elements, p.suppressed) : []);
export const allFibres = (p = project) => mergeAt(p.fibres || [], p.parked);
export const suppressedPart = id => (id && project && project.suppressed && project.suppressed.find(e => e.id === id)) || null;
/* a bench whose p.elements and p.fibres hold all of its parts and fibres, split as above. Of the fibres that were
   waiting (waited), one whose part is gone goes, and so does one whose port was taken while it waited (a fibre plugged
   in there since keeps it); the rest are as they were */
export function partitionParts(p = project, waited = null) {
  const all = p.elements || [], live = [], sup = [];
  all.forEach((e, i) => {
    if (e.suppressed === true) { placeAt(e, i); sup.push(e); }
    else { if ('suppressed' in e) delete e.suppressed; live.push(e); }
  });
  p.elements = live; p.suppressed = sup;
  const F = p.fibres || [];
  if (!sup.length && !(waited && waited.size)) { p.parked = []; return p; }
  const off = new Set(sup.map(e => e.id)), ids = new Set(all.map(e => e.id)), used = new Set(), park = [], back = new Set();
  const port = q => q[0] + ':' + q[1], ends = f => (f.wire ? [port(f.b)] : [port(f.a), port(f.b)]);
  const ok = f => f && Array.isArray(f.a) && Array.isArray(f.b);
  // the ports held by the fibres that stayed plugged in first, then those that come back, in their order
  for (const f of F) if (ok(f) && !(waited && waited.has(f)) && !off.has(f.a[0]) && !off.has(f.b[0])) for (const k of ends(f)) used.add(k);
  for (const f of F) {
    if (!ok(f) || !(waited && waited.has(f))) continue;
    if (!ids.has(f.a[0]) || !ids.has(f.b[0])) continue;                     // its part is gone
    if (off.has(f.a[0]) || off.has(f.b[0])) continue;                       // still waiting (below)
    if (ends(f).some(k => used.has(k))) continue;                           // its port taken
    for (const k of ends(f)) used.add(k);
    back.add(f);
  }
  const keep = [];
  F.forEach((f, i) => {
    if (!ok(f)) return;
    const w = waited && waited.has(f);
    if (off.has(f.a[0]) || off.has(f.b[0])) { if (ids.has(f.a[0]) && ids.has(f.b[0])) park.push(placeAt(f, i)); return; }
    if (w && !back.has(f)) return;
    keep.push(f);
  });
  p.fibres = keep; p.parked = park;
  return p;
}
/* parts suppressed (on) or unsuppressed, the fibres plugged into them parked or plugged in again; with none given, the
   bench split again after a part's suppressed was set directly (a script's J.set) */
export function setSuppressed(list, on, p = project) {
  const all = allParts(p), F = allFibres(p), waited = new Set(p.parked || []);
  for (const e of list || []) { if (on) e.suppressed = true; else delete e.suppressed; }
  p.elements = all === p.elements ? all.slice() : all; p.fibres = F === p.fibres ? F.slice() : F; p.suppressed = []; p.parked = [];
  return partitionParts(p, waited);
}
/* parts deleted, suppressed or not, and the fibres plugged into them */
export function dropParts(ids) {
  project.elements = project.elements.filter(e => !ids.has(e.id));
  if (project.suppressed) project.suppressed = project.suppressed.filter(e => !ids.has(e.id));
  project.fibres = (project.fibres || []).filter(F => !ids.has(F.a[0]) && !ids.has(F.b[0]));
  if (project.parked) project.parked = project.parked.filter(F => !ids.has(F.a[0]) && !ids.has(F.b[0]));
}

export function nextName(prefix) {
  const used = new Set(allParts().map(e => e.name));
  let i = 1;
  while (used.has(prefix + ' ' + i)) i++;
  return prefix + ' ' + i;
}

export function normMat(m) {
  if (!m || typeof m !== 'object') return { glass: 'N-BK7', abs: 0 };
  const out = { glass: String(m.glass || 'N-BK7'), abs: Math.max(0, num(m.abs, 0)) };
  if (out.glass === 'PP (printed)') out.glass = 'PP';                 // its first name, briefly
  if (m.table && Array.isArray(m.table.wl) && m.table.wl.length > 1) {
    out.table = {
      wl: m.table.wl.map(Number),
      n: (m.table.n || []).map(Number),
      k: (m.table.k || []).map(Number),
    };
  }
  if (out.glass === 'custom') out.n = num(m.n, 1.5);
  if (isFinite(m.nd)) out.nd = +m.nd;
  if (isFinite(m.vd)) out.vd = +m.vd;
  // a dispersion formula from a lens file's own catalogue (see glass.js, agfIndex)
  if (m.agf && Array.isArray(m.agf.c) && m.agf.c.length) out.agf = { f: Math.max(1, Math.min(13, Math.round(num(m.agf.f, 2)))), c: m.agf.c.slice(0, 10).map(v => num(v, 0)) };
  // a graded glass's terms (core/gradient.js; a graded lens's glass only is traced so)
  const G = normGrad(m.grad); if (G) out.grad = G;
  return out;
}
/* the most layers a face's stack keeps: JEKfilm's own limit (jekfilm/src/core/film.js normFilm), so a coating from it is never cut */
export const FACE_LAYERS_MAX = 200;
export function normCoat(c) {
  c = c || {};
  const mode = ['bare', 'ar', 'custom', 'stack', 'band', 'mirror'].includes(c.mode) ? c.mode : 'bare';
  const out = { mode, R: clamp(num(c.R, mode === 'ar' ? 0.5 : mode === 'mirror' ? 100 : 4), 0, 100) };
  // a mirror coating: the face reflects all it can and passes nothing, an ideal mirror or a metal with its own reflectance by wavelength (core/coatings.js mirrorR)
  if (mode === 'mirror') out.metal = ['ideal', 'Al', 'Ag', 'Au'].includes(c.metal) ? c.metal : 'ideal';
  if (mode === 'band') {
    out.lo = clamp(num(c.lo, 350), 100, 20000);
    out.hi = clamp(num(c.hi, 700), 100, 20000);
    if (c.label) out.label = String(c.label).slice(0, 40);
  }
  if (mode === 'stack') {
    // up to a metre: an RF lens's matching layer is designed at millimetres (panels.js matchLayer)
    out.design = clamp(num(c.design, 550), 100, 1e9);
    if (c.label) out.label = String(c.label).slice(0, 120);       // a JEKfilm coating's whole name (JEKfilm allows 120)
    // a JEKfilm coating in the cloud this stack came from, and its version (io/film-coats.js): the stack is a copy, kept here
    if (c.src && typeof c.src === 'object' && /^[A-Za-z0-9_-]{1,40}$/.test(String(c.src.id))) out.src = { id: String(c.src.id), v: Math.max(1, Math.round(num(c.src.v, 1))) };
    // the substrate the JEKfilm coating was designed on (its name and index at the design wavelength): the face's note
    // says so when this face's glass differs (ui/panels.js filmNote)
    if (c.sub && typeof c.sub === 'object' && isFinite(+c.sub.n) && +c.sub.n >= 1) out.sub = { name: String(c.sub.name || '').slice(0, 40), n: clamp(+c.sub.n, 1, 10), ...(isFinite(+c.sub.from) && +c.sub.from > 1 ? { from: clamp(+c.sub.from, 1, 10) } : {}) };
    // designed for light leaving the denser side: its layers, listed there from that side, are turned round here, where a face lists them from the thinner
    if (c.turned === true) out.turned = true;
    // what a JEKfilm coating was designed to (its spec, make limits and tolerance settings, not its layers: those are the
    // face's own copy), so the part's drawing and Make the part give its coating specification; kept as given, bounded
    if (c.film && typeof c.film === 'object' && !Array.isArray(c.film)) {
      const keep = {};
      for (const k of ['spec', 'make', 'tol']) if (c.film[k] && typeof c.film[k] === 'object') keep[k] = c.film[k];
      const txt = JSON.stringify(keep);
      if (txt.length > 2 && txt.length < 20000) out.film = JSON.parse(txt);
    }
    // up to 200 layers, as JEKfilm allows (an edge filter or a broadband HR can need over a hundred)
    out.layers = (Array.isArray(c.layers) ? c.layers : []).slice(0, FACE_LAYERS_MAX).map(L => normLayerMat({
      n: Math.max(1, num(L && L.n, 1.38)),
      d: Math.max(0, num(L && L.d, 100)),
      // a metal layer (core/metals.js): absorbing, its index from the metal's table at each wavelength
      ...(L && METAL_NK[L.metal] ? { metal: L.metal } : {}),
      // and the film it is of, if it says (core/film-index.js): its index then from that film's table at each wavelength
    }, L, out.design));
  }
  return out;
}

/* Thorlabs name their coatings by band, and the part number carries the suffix.
   Outside its band a coating is not a coating, so the surface falls back to bare glass. */
const COATING_BANDS = {
  'A':   { lo: 350, hi: 700, R: 0.5, label: 'AR band A' },
  'AB':  { lo: 400, hi: 1100, R: 0.75, label: 'AR band AB' },
  'B':   { lo: 650, hi: 1050, R: 0.5, label: 'AR band B' },
  'C':   { lo: 1050, hi: 1700, R: 0.5, label: 'AR band C' },
  'D':   { lo: 1650, hi: 3000, R: 1.0, label: 'AR band D' },
  'E':   { lo: 2000, hi: 5000, R: 1.5, label: 'AR band E' },
  'UV':  { lo: 245, hi: 400, R: 1.0, label: 'AR band UV' },
};
const MIRROR_COATINGS = {
  'E02': { lo: 400, hi: 750, R: 99, label: 'E02 dielectric' },
  'E03': { lo: 750, hi: 1100, R: 99, label: 'E03 dielectric' },
  'E04': { lo: 1280, hi: 1600, R: 99, label: 'E04 dielectric' },
  'F01': { lo: 250, hi: 450, R: 89, label: 'F01 UV aluminium' },
  'G01': { lo: 450, hi: 20000, R: 96, label: 'G01 protected aluminium' },
  'P01': { lo: 450, hi: 20000, R: 97.5, label: 'P01 protected silver' },
  'M01': { lo: 800, hi: 20000, R: 96, label: 'M01 protected gold' },
};
/* The trailing letters of a part number, e.g. C350TMD-C or PF10-03-P01 */
export function coatingFromPart(name) {
  const m = String(name).toUpperCase().match(/-([A-Z]{1,2}\d{0,2})(?:\.[A-Z]+)?$/);
  if (!m) return null;
  const tag = m[1];
  if (MIRROR_COATINGS[tag]) return { kind: 'mirror', tag, spec: MIRROR_COATINGS[tag] };
  if (COATING_BANDS[tag]) return { kind: 'ar', tag, spec: COATING_BANDS[tag] };
  return null;
}
export function bandCoat(spec, tag) {
  return normCoat({ mode: 'band', R: spec.R, lo: spec.lo, hi: spec.hi, label: spec.label + ' (-' + tag + ')' });
}

export const V = () => project.view;
