import { V } from '../../state/project.js';
import { FIBRE_COLOUR, benchNms } from '../../state/elements.js';
import { frame } from '../../core/mask.js';
import { RAY_PATTERNS } from '../../engines/trace.js';
import { bodyFill, ctx, drawPorts, pathLocal, selInk } from '../render.js';
import { bindSync, panel, propTable } from '../panel.js';
import { gridRow, raysRow } from '../accuracy.js';
import { h } from '../../../../shared/ui/dom.js';
import { fibreMode, naForMode } from '../../engines/fibre-face.js';
import { setParam } from '../../state/params.js';
import { fmtNum } from '../../core/format.js';
import { fibreBody, portsOfOptic } from '../../engines/fibre.js';
import { anyPulse, pulseSection, pulseSectionEmpty, readoutBox } from '../panels.js';
import { sayText } from '../say.js';

/* Fibre on the page: drawn on the bench, picked by the pointer, edited in its panel. What it is: parts/fibre.js */

function drawFibre(el, sel) {
  const f = frame(el), L = Math.max(el.length / 2, 0.6), k = 1 / V().scale, body = fibreBody(el);
  pathLocal(f, [[-body, -L], [0, -L], [0, L], [-body, L]], true);
  ctx.fillStyle = bodyFill('#39454c'); ctx.fill();
  ctx.strokeStyle = sel ? selInk() : '#cfd8dc'; ctx.lineWidth = sel ? 2.2 : 1.3; ctx.stroke();
  // a collimator's lens, at its face
  if (el.coll > 0) {
    const pts = []; for (let i = 0; i <= 16; i++) { const v = L * 0.85 * (2 * i / 16 - 1); pts.push([-0.3 * L * (1 - (v / L) ** 2), v]); }
    pathLocal(f, pts); ctx.strokeStyle = '#8fd3e8'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  // the jacketed fibre leaving the back of the ferrule, as far as its port (a fixed length on the bench)
  const port = portsOfOptic(el)[0];
  pathLocal(f, [[-body, 0], [port ? port.x : -body, 0]]);
  ctx.strokeStyle = FIBRE_COLOUR; ctx.lineWidth = 3; ctx.stroke();
  // the core on the face
  pathLocal(f, [[0, -Math.max(el.core * 5e-4, 2 * k)], [0, Math.max(el.core * 5e-4, 2 * k)]]);
  ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 3; ctx.stroke();
  drawPorts(el);
}

/* a fibre's mode field diameter as a row: worked out from its core and NA, and typed off a datasheet it sets the NA, the core kept */
export function mfdRow(name, core, na, setNa, nm) {
  return { name, unit: '\u00b5m', num: () => +(2e3 * fibreMode(core(), na(), nm()).w).toPrecision(5), set: v => {
    if (!(v > 0)) return 'Must be over 0';
    const q = naForMode(core(), v, nm()), um = w => fmtNum(+w.toPrecision(4)) + ' \u00b5m';
    if (q.least) return 'The narrowest mode a ' + um(core()) + ' core holds here is ' + um(q.least) + ': a narrower core first';
    if (q.most) return 'The widest mode a ' + um(core()) + ' core holds here is ' + um(q.most) + ': a wider core first';
    setNa(q.na);
  }, title: 'Its mode\u2019s 1/e\u00b2 diameter at ' + nm() + ' nm. Type a datasheet\u2019s and the NA follows, the core kept (Marcuse\u2019s fit for a step-index fibre).' };
}

function fibrePanel(el) {
  panel.append(h('h3', null, 'Fibre'));
  panel.append(propTable(el, [
    { name: 'Core', path: 'core', unit: '\u00b5m' }, { name: 'NA', path: 'na' },
    el.mm ? null : mfdRow('Mode field diameter', () => el.core, () => el.na, v => setParam(el, 'na', v), () => benchNms()[0]),
    { name: 'Collimating lens f', path: 'coll', unit: 'mm' }, { name: 'Diameter', path: 'length', unit: 'mm' },
    // what follows from its core and NA alone: the cone it takes light in over, and the wavelength above which it
    // guides one mode only (V = \u03c0 d NA / \u03bb below 2.405)
    { name: 'Acceptance half-angle', unit: '\u00b0', read: () => (el.na > 0 && el.na <= 1 ? String(+(Math.asin(el.na) * 180 / Math.PI).toPrecision(4)) : null), title: 'The half-angle of the cone of light it guides, in air: sin \u03b8 = NA.' },
    { name: 'Single-mode above', unit: 'nm', read: () => (el.mm || !(el.core > 0 && el.na > 0) ? null : String(+(Math.PI * el.core * 1000 * el.na / 2.405).toPrecision(4))), title: 'Its cut-off wavelength: above it the fibre guides one mode only (V = \u03c0 d NA / \u03bb below 2.405).' }]));
  if (el.coll > 0 && !el.mm) {
    // the beam it sends out, as the focal length is edited: lambda f / (pi w) at 1550 nm
    const note = h('p', { class: 'note', style: 'margin-top:0.3rem' });
    bindSync(note, () => { sayText(note, 'Collimated beam out: 1/e\u00b2 radius ' + (+(1550e-6 * el.coll / (Math.PI * fibreMode(el.core, el.na, 1550).w)).toPrecision(3)) + ' mm at 1550 nm.'); });
    panel.append(note);
  }
  // the light it sends out, as a source's: its ray fan and its Gaussian beam (both always; the bench's Light turns them off)
  panel.append(h('h3', el.emitPattern || el.raysSet || el.popSet || el.popModel === '2d' ? null : { 'data-shut': '' }, 'Light from the fibre network'));
  panel.append(propTable(el, [raysRow(el, 'Rays', 'emitRays'),
    // across the beam: the line of the 2D bench, or up and down it too (in 3D), as a source's
    { name: 'Rays across', choose: RAY_PATTERNS, get: () => el.emitPattern || 'line', set: v => { if (v === 'line') delete el.emitPattern; else el.emitPattern = v; }, title: 'Rays across the beam: the line of the 2D bench, or up and down it too' },
    // its beam's diffracted field, worked out as a source's is
    { name: 'Field model', choose: [['auto', 'Round if it can'], ['2d', 'Always 2D']], get: () => el.popModel || 'auto', set: v => { el.popModel = v; }, title: 'Round when it can be, or always 2D, with polarisation' },
    gridRow(el)]));
  panel.append(readoutBox('fibre'));
  if (anyPulse()) pulseSection(el); else pulseSectionEmpty();
  panel.append(h('p', { style: 'margin-top:0.6rem' }, 'Takes in the overlap of the light arriving on its face with its own mode, for each polarisation, with the beams of one launch added as fields first. The mode size comes from the core and NA (Marcuse’s formula for the fundamental mode), so offset, tilt, a mismatched waist and a wrong focus all cost what they should. It needs a Gaussian source; a ray fan has no field to overlap.'));
}

function hitFibre(el, lx, ly, tol) {
  const H = Math.max(el.length / 2, 0.6), body = fibreBody(el);
  return lx <= tol && lx >= -body - tol && Math.abs(ly) <= H + tol;
}

export const FIBRE_UI = {
  draw: drawFibre, hit: hitFibre, panel: fibrePanel, rank: 1,
};
