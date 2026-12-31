import { isPdva, pdvaSettle } from '../core/pd-model.js';
import { applyGrin } from '../core/grin.js';
import { normMount, applyRf, normRf } from '../core/rf.js';
import { clamp } from '../../../shared/core/limits.js';
import { hooks } from '../core/hooks.js';
import { applyPulse } from '../core/pulses.js';
import { fanFromGauss } from '../core/beams-hom.js';
import { wavelengthColour } from '../core/colour.js';
import { reachHeld } from '../core/geometry.js';
import { project } from './project.js';
import { holderOf, normElement, selected } from './elements.js';
import { isHoused, rotatorLength, rotatorOD } from '../core/rotator-housing.js';
import { setRoll, setTip, setZ, zOf } from '../engines/trace.js';
import { applyFibre } from '../engines/fibre-face.js';
import { gaussFromFan } from '../engines/cavity.js';

/* ==========================================================================
   Parameters: every numeric setting has a path (e.g. "surfaces.0.R"), so the
   panel and the sweep animator share one way of reading and writing it
   ========================================================================== */

export function getPath(el, path) {
  // a free-space part's place out of the plane: kept only when not the default
  if (path === 'z' || path === 'tip' || path === 'roll') return path === 'z' ? zOf(el) : el[path] || 0;
  if (path === 'trapD') return el.trapR > 0 ? 2 * el.trapR : undefined;      // a particle's diameter, kept as its radius
  if (path === 'tube' && isHoused(el)) return rotatorLength(el);
  if (path === 'outer' && isHoused(el)) return rotatorOD(el);          // (as it stands: round an aperture set wider than it was)
  let o = el;
  for (const k of path.split('.')) { if (o === null || o === undefined) return undefined; o = o[k]; }
  return o === undefined ? absentIs(el, path) : o;
}
/* Settings a part keeps only once they are given, by the parts that have them: what each is while it is not kept. A number
   is what it counts as (a source with no Angular size is a point: 0); null, that it has none (a mirror passes what it does
   not reflect). Read as such, a sweep of one has a place to stand at and to go back to; as nothing at all it read NaN,
   would not play, and was lost with the file */
const ABSENT = { angularSize: [0, 'source'], height: [0, 'mirror'], hole: [0, 'mirror'], transmit: [null, 'mirror'], fresnel: [null, 'lens'], lift: [0, 'fcomp', 'elec', 'pic'],
  modBw: [0, 'source', 'fcomp', 'eom'], fmBw: [0, 'source', 'fcomp'], fmF0: [0, 'source', 'fcomp'], fmQ: [10, 'source', 'fcomp'], rfBw: [0, 'aom', 'fcomp'], retBw: [0, 'waveplate'],
  steerF0: [0, 'mirror'], steerQ: [10, 'mirror'], piezoF0: [0, 'mirror', 'fcomp'], piezoQ: [10, 'mirror', 'fcomp'] };
/* The same for those whose usual figure is shown in the box while it is not kept (an EOM's V\u03c0 of 5 V). A panel never writes
   one into the part as it opens: that is a change to the bench, and the light, the field and a servo's loop of the better
   part of a minute were worked out again for a click that changed nothing */
const USUAL = { modk: [100, 'source', 'fcomp', 'pic'], fmk: [1, 'source', 'fcomp', 'pic'], vsat: [1, 'aom', 'fcomp'], vpi: [5, 'eom', 'fcomp', 'pic'] };
const inTable = (T, el, path) => { const A = T[path.slice(path.lastIndexOf('.') + 1)]; return A && A.includes(el.type, 1) ? A[0] : undefined; };
const absentIs = (el, path) => { const v = inTable(ABSENT, el, path); return v !== undefined ? v : inTable(USUAL, el, path); };
/* whether a setting is one of those and not kept now: its box is blank */
export const notKept = (el, path) => { if (inTable(ABSENT, el, path) === undefined) return false; const keys = path.split('.'), last = keys.pop(); return keys.reduce((o, k) => (o ? o[k] : o), el)?.[last] === undefined; };
/* settings asked for past what the part can have (a face past what it can reach), kept until this run of settings is over: several set one after
   another (a sweep's step, a bench put back) are each had once the others allow it, whatever their order */
let asked = null;
function reachSet(el, path, v) {
  const h = reachHeld(el, path, v), A = asked && asked.get(el);
  if (A) delete A[path];
  if (!h) return v;
  askHeldAgain(el, path, v, h.v);
  return h.v;
}
function askHeldAgain(el, path, v, held) {
  if (!asked) { asked = new Map(); queueMicrotask(() => { asked = null; }); }
  if (!asked.has(el)) asked.set(el, {});
  asked.get(el)[path] = { v, held };
}
/* Parts as they are now, and the fibres: the function given back puts them so again, whatever was set since. A setting can
   change more than itself (a lens's diameter clears its faces' own clear radii, a splitter with fewer outputs loses the
   fibres on them), so a study puts its parts back by this, not by setting each number again. The objects stay the same
   ones; a long list of numbers (a mesh) is never changed by a setting, so it is kept as it is.
   A mounted optic's holder goes back with it: its mount keeps the pose its adjusters give (state/elements.js applyHolders), and
   left at a study's last step it put the optic back about the wrong pose, a third of a millimetre from where it had been. Not
   where a step has had the holder made again of other pieces: it is made again for the optic as it is. */
export function holdSettings(els) {
  const plain = v => v !== null && typeof v === 'object' && (Array.isArray(v) ? !(v.length > 500 && typeof v[0] !== 'object') : Object.getPrototypeOf(v) === Object.prototype);
  const hold = v => plain(v) ? { v, len: v.length, keys: Object.keys(v).map(k => [k, hold(v[k])]) } : { v };
  const back = q => {
    if (!q.keys) return q.v;
    if (Array.isArray(q.v)) q.v.length = q.len;
    else { const had = new Set(q.keys.map(([k]) => k)); for (const k of Object.keys(q.v)) if (!had.has(k)) delete q.v[k]; }
    for (const [k, was] of q.keys) { const x = back(was); if (q.v[k] !== x) q.v[k] = x; }
    return q.v;
  };
  const held = [...new Set(els)].filter(Boolean).map(hold), of = project, fibres = hold(project.fibres);
  const piecesOf = o => { const H = o.group ? holderOf(o) : null; return H && H.optic === o ? H.bodies.filter(b => b.stock) : []; };
  const mounts = held.map(q => q.v).map(o => ({ o, pieces: piecesOf(o) })).filter(m => m.pieces.length).map(m => Object.assign(m, { was: m.pieces.map(hold) }));
  return () => {
    for (const m of mounts) { const now = piecesOf(m.o); if (now.length === m.pieces.length && now.every(b => m.pieces.includes(b))) m.was.forEach(back); }
    held.forEach(back); if (project === of) { const F = back(fibres); if (project.fibres !== F) project.fibres = F; } };
}
/* A part is held to its own norm's ranges as each setting is put (the norm is what a file is read by: what it would
   change on the way back in is changed at once). The other settings a value moves with it (a finer pitch than a
   lenslet's radius allows) are kept as they stood, and go back once the value allows them: a sweep's step is the same
   bench whichever step came before it, and the 1 of a 1.5 typed leaves nothing behind. (sprung: what each stood at, and is held at) */
const sprung = new WeakMap();
const FREE_OF_NORM = new Set(['x', 'y', 'z', 'angle', 'tip', 'roll', 'spin']);           // where a part stands: nothing else of it follows
const NORM_LEAVES = new Set(['id', 'name', 'bench', 'sweeps', 'mesh', 'label', 'held', 'spun', 'was', ...FREE_OF_NORM]);
const objOf = v => v !== null && typeof v === 'object';
function heldTo(o, n, at, out) {
  for (const k in n) {
    if (!at && NORM_LEAVES.has(k)) continue;
    const a = o[k], b = n[k];
    if (a === b || b === undefined) continue;
    if (objOf(a) && objOf(b)) { if (Array.isArray(b) ? a.length === b.length && !(b.length > 500 && !objOf(b[0])) : !Array.isArray(a)) heldTo(a, b, at + k + '.', out); continue; }
    if (objOf(a) || objOf(b) || (a !== a && b !== b)) continue;
    out.push([at + k, k in o, a, b]); o[k] = b;                            // (into the same object: a panel's rows hold on to it)
  }
}
function putAt(el, path, had, v) { const keys = path.split('.'), last = keys.pop(), o = keys.reduce((q, k) => (q ? q[k] : q), el); if (o) { if (had) o[last] = v; else delete o[last]; } }
const rawAt = (el, path) => path.split('.').reduce((q, k) => (q ? q[k] : q), el);
function setHeld(el, path, v) {
  if (FREE_OF_NORM.has(path)) { setOne(el, path, v); return; }
  const own = path === 'trapD' ? 'trapR' : path, S = sprung.get(el);
  if (S) { for (const [k, q] of S) if (k !== own && rawAt(el, k) === q.held) putAt(el, k, q.had, q.v); sprung.delete(el); }
  setOne(el, path, v);
  const N = normElement(Object.assign({}, el, { sweeps: undefined, mesh: undefined })), out = [];
  if (N) {
    heldTo(el, N, '', out);
    // (one the file would leave out: as it is when it is not given, or 0)
    const now = rawAt(el, own), none = absentIs(el, own);
    if (typeof now === 'number' && rawAt(N, own) === undefined && now !== (none === undefined ? 0 : none) && !Array.isArray(rawAt(el, own.replace(/\.[^.]*$/, '')))) { putAt(el, own, none === undefined, 0); out.push([own]); }
  }
  if (!out.length) return;
  const T = new Map();
  for (const [k, had, was, held] of out) if (k !== own) T.set(k, { had, v: was, held }); else if (typeof v === 'number') askHeldAgain(el, path, v, getPath(el, path));
  if (T.size) sprung.set(el, T);
}
export function setParam(el, path, v) {
  setHeld(el, path, v);
  const A = asked && asked.get(el);
  if (A) for (const q of Object.keys(A)) if (q !== path && getPath(el, q) === A[q].held) { const h = reachHeld(el, q, A[q].v); if ((h ? h.v : A[q].v) !== A[q].held) setHeld(el, q, A[q].v); }
}
function setOne(el, path, v) {
  const keys = path.split('.');
  const last = keys.pop();
  let starWas = null;                                      // a star coupler's counts before, to move its fibres
  let o = el;
  for (const k of keys) { o = o[k]; if (!o) return; }
  // (a lenslet always has a radius: 0 is held to the tightest its pitch allows, as any too small)
  if (last === 'R' && (keys[0] === 'lenslets' || keys[0] === 'arr')) { if (v === null || !isFinite(v)) return; v = v || 1e-9; }
  else if (last === 'R') v = (v === null || v === 0 || !isFinite(v)) ? null : v;
  else if (last === 'semi' && (v === null || !(v > 0))) v = null;      // a surface's clear radius: blank is the lens's own
  else if (v === null && absentIs(el, path) === null) { delete o[last]; return; }       // (none again: its box emptied, a sweep's way back)
  else if (v === null || !isFinite(v)) return;
  switch (last) {
    case 'wavelength':
      if (el.mmw) return;                                 // a horn's is its frequency's
      v = clamp(v, 100, el.type === 'source' ? 1e6 : 20000); break;
    case 'rays': v = Math.round(clamp(v, 1, 501)); break;
    case 'width': v = Math.max(0, v); break;
    case 'divergence': v = clamp(v, -179, 179); break;
    case 'length': case 'diameter': v = clamp(v, 0.1, 1e4); break;              // (ten metres: no part is longer)
    case 'hole': v = Math.max(0, v); break;
    case 'n': v = Math.max(1, v); break;
    case 'reflect': v = clamp(v, 0, 100); break;
    case 'aperture': v = Math.max(0, v); break;
    case 'reflectS': case 'reflectP': v = clamp(v, 0, 100); break;
    case 'polAngle': case 'axis': v = ((v % 360) + 360) % 360; break;
    case 'w0': v = Math.max(1e-4, v); break;
    case 'design': case 'lo': case 'hi': v = clamp(v, 100, 20000); break;
    case 'mtfFreq': case 'binWidth': v = Math.max(0, v); break;
    case 'abAng': v = clamp(v, 0, 60); break;
    case 'abH': v = Math.max(0, v); break;
    case 'abN': v = Math.round(clamp(v, 3, 21)); break;
    case 'abRays': v = Math.round(clamp(v, 11, 401)) | 1; break;
    case 'abs': v = Math.max(0, v); break;
    case 'd': v = Math.max(0, v); break;
    case 'retard': break;
    case 'R': if (keys[keys.length - 1] === 'coat' || (o && o.mode)) v = clamp(v, 0, 100); break;
    case 'bodyL': v = clamp(v, 30, 3000); break;
    case 'bodyW': v = clamp(v, 5, 3000); break;
    case 'bodyH': v = clamp(v, 5, 3000); el.bodyB = Math.min(el.bodyB, v); break;
    case 'bodyB': v = clamp(v, 0, el.bodyH); break;
    case 'tube': v = Math.max(4, Math.min(500, v)); break;
    case 'outer': v = Math.max(isHoused(el) ? el.length + 2 : 0.2, v); break;
    case 'lpmm': v = clamp(v, 1, 10000); break;
    case 'eff': case 'tmax': v = clamp(v, 0, 100); break;
    case 'blaze': case 'edge': case 'centre': v = clamp(v, 100, 20000); break;
    case 'core': v = Math.max(0.5, v); break;
    case 'na': v = clamp(v, 0.01, 0.9); break;
    case 'od': v = clamp(v, 0, 10); break;
    case 'slope': case 'fwhm': v = Math.max(0.01, v); break;
    case 'g0': v = clamp(v, 0, 1000); break;
    case 'cellLen': v = Math.max(1, v); break;
    case 'temp': v = clamp(v, el.type === 'nlc' ? -50 : -20, 250); break;
    case 'nlLen': v = clamp(v, 0.1, 200); break;
    case 'period': v = Math.max(0, v); break;
    case 'isat': v = Math.max(0, v); break;
    case 'axisAngle': v = clamp(v, -89, 89); break;
    case 'extinction': v = clamp(v, 0, 80); break;
    case 'gain': if (!(el.type === 'elec' && el.kind === 'amp')) v = Math.max(0, v); break;     // an electrical amplifier may invert
    case 'dark': case 'ampNoise': case 'resp': case 'power': v = Math.max(0, v); break;
    case 'bandwidth': v = Math.max(1, v); break;
    case 'coh': v = Math.max(0, v); break;
    case 'bw': v = Math.max(0.001, v); break;
    case 'db': v = Math.max(0, v); break;
    case 'rate': v = Math.max(1e-3, v); break;
    case 'bits': v = Math.round(clamp(v, 1, 32)); break;
    case 'ways': v = Math.round(clamp(v, 2, 64)); break;
    case 'ins': case 'outs': if (el.type === 'fcomp') { v = Math.round(clamp(v, 1, 32)); starWas = [el.ins, el.outs]; } break;
    case 'pdg': case 'dgd': v = Math.max(0, v); break;
    case 'cmrr': v = Math.max(0, v); break;
    case 'vpi': v = Math.max(1e-3, v); break;
    case 'range': v = Math.max(1e-9, v); break;
    case 'ratio': case 'rmax': v = clamp(v, 0, 100); break;
    case 'att': case 'iso': case 'rl': case 'loss': v = Math.max(0, v); break;
    case 'emitRays': v = Math.round(clamp(v, 0, 51)); break;
    case 'm2': v = clamp(v, 1, 50); break;
    case 'hm': case 'hn': case 'lp': v = Math.round(clamp(v, 0, 10)); break;
    case 'trapR': case 'trapRho': case 'trapLen': v = Math.max(1, v); break;
    // (an angle: past ±180 it comes round again, so a sweep from 0 to 360 turns the rod right round rather than stopping at 180)
    case 'trapTilt': if (v > 180 || v < -180) v = ((v + 180) % 360 + 360) % 360 - 180; break;
    case 'scatDip': v = Math.round(clamp(v, 0, 64)); break;
    case 'scatNA': v = clamp(v, 0.001, 4); break;
    case 'trapP': v = Math.max(1e-12, v); break;
    case 'trapT': v = Math.max(0.001, v); break;
    case 'll': v = Math.round(clamp(v, -10, 10)); break;
    case 'vmax': case 'areaH': v = Math.max(0.01, v); break;
    case 'size': case 'thickness': v = clamp(v, 0.1, 1e4); break;
    case 'tau': v = Math.max(0, v); break;
    case 'rep': v = Math.max(0.001, v); break;
    // PIC hook: the photonic parts' settings
    case 'kappa': case 'kappa1': case 'kappa2': v = clamp(v, 0, 100); break;
    case 'radius': case 'len': v = Math.max(0.01, v); break;
    case 'neff': case 'ng': v = Math.max(1, v); break;
    case 'peak': v = Math.min(0, v); break;
  }
  if (keys[0] === 'gaps') v = Math.max(0, v);
  if (!keys.length && (last === 'z' || last === 'tip' || last === 'roll')) { ({ z: setZ, tip: setTip, roll: setRoll })[last](el, v); return; }
  v = reachSet(el, path, v);                              // a face kept to what can be made
  if (path === 'trapD') { el.trapR = Math.max(1, v / 2); return; }
  o[last] = v;
  if (isPdva(el)) pdvaSettle(el);                         // a PDVA-Si's gain is one of its knob's, its chip and limit its own
  if (keys[0] === 'mount') { el.mount = normMount(el.mount); return; }          // a flange's sizes, kept to what can be made
  if (el.type === 'source' && last === 'wavelength' && el.colourAuto) el.colour = wavelengthColour(v);
  if (el.type === 'source' && el.gauss) {
    if (last === 'width' || last === 'divergence') gaussFromFan(el);
    else if (last === 'w0' || last === 'z0' || last === 'wavelength') fanFromGauss(el);
  }
  if (el.type === 'lens' && last === 'diameter') el.surfaces.forEach(s => s.semi = null);
  if (keys[0] === 'mmw') { el.mmw = normRf(el.mmw, el.type); applyRf(el); }
  if (el.grin && (keys[0] === 'grin' || last === 'length')) applyGrin(el);     // a graded-index lens's design changed: its plate follows
  if (el.type === 'source' && el.fibre && (last === 'wavelength' || keys[0] === 'fibre')) applyFibre(el);
  if (el.type === 'source' && el.gauss && ['m2', 'hm', 'hn', 'lp', 'll'].includes(last)) fanFromGauss(el);
  if ((el.type === 'source' || el.kind === 'laser') && (last === 'tau' || last === 'pshape')) applyPulse(el);
  // a star coupler's inputs or outputs changed: its outputs' fibres move with them, and those on ports gone go
  if (starWas && el.type === 'fcomp' && el.kind === 'star') {
    const [M0, N0] = starWas, M = el.ins, N = el.outs, map = p => p < M0 ? (p < M ? p : -1) : (p - M0 < N ? M + p - M0 : -1);
    project.fibres = (project.fibres || []).filter(F => { for (const q of [F.a, F.b]) if (q[0] === el.id) { const m = map(q[1]); if (m < 0) return false; q[1] = m; } return true; });
    setTimeout(() => { if (selected() === el) hooks.renderPanel(); });
  }
  // fewer branches: the fibres on the ones gone go with them
  if (el.type === 'fcomp' && el.kind === 'split' && last === 'ways') {
    project.fibres = (project.fibres || []).filter(F => ![F.a, F.b].some(q => q[0] === el.id && q[1] > el.ways));
    setTimeout(() => { if (selected() === el) hooks.renderPanel(); });       // its title says how many
  }
}

export const SWEEP_STEPS_MAX = 600;           // a sweep's steps a cycle, at most: enough for 30 a second at a 20 s cycle
