import { lensletWhy } from '../../core/lenslets.js';
import { PRISM_SHAPES } from '../../state/project.js';
import { hitBlock } from './hits.js';
import { drawBlock } from './cube.js';
import { benchNms } from '../../state/elements.js';
import { refIndex } from '../../core/glass.js';
import { boxNote, panel, param, propTable, refusalText, selectField, readRow } from '../panel.js';
import { h } from '../../../../shared/ui/dom.js';
import { blockNote, coatingRows, materialRows, readoutBox } from '../panels.js';
import { removeSweeps } from '../plots.js';
import { polyVerts, prismMirrored } from '../../core/geometry.js';
import { changed } from '../actions.js';
import { checkpoint } from '../tabs.js';

/* Prism on the page: drawn on the bench, picked by the pointer, edited in its panel. What it is: parts/prism.js */

function prismPanel(el) {
  panel.append(h('h3', null, el.sampler || el.lenslets ? 'Window' : 'Prism'));
  const rows = h('div', { class: 'rt-rows' },
    selectField('Shape', Object.entries(PRISM_SHAPES), () => el.shape, v => { removeSweeps(el, 'thickness'); el.shape = v; }, { wide: true }),
    param(el.shape === 'window' || el.shape === 'dove' ? 'Height (mm)' : el.shape === 'right' || el.shape === 'amici' ? 'Leg length (mm)' : el.shape === 'polygon' ? 'Height (mm)' : el.shape === 'penta' || el.shape === 'pellin' ? 'First face (mm)' : 'Side (mm)', el, 'size', { wide: el.shape !== 'window' }),
  );
  if (el.shape === 'window') rows.append(param('Thickness (mm)', el, 'thickness', el.lenslets ? { limit: v => lensletWhy(el.lenslets, 't', v) } : {}), param('Wedge (\u00b0)', el, 'wedge', el.sampler ? {} : { blank: 0, placeholder: 'none' }));
  if (el.shape === 'window') rows.append(selectField('Weak front reflection', [['', 'as the bench'], ['1', 'always followed']], () => (el.sampler ? '1' : ''), v => { if (v) el.sampler = true; else delete el.sampler; }));
  // (a right-angle prism's long face: its leg times \u221a2)
  if (el.shape === 'right' || el.shape === 'amici') rows.append(readRow({ name: 'Hypotenuse', unit: 'mm', read: () => String(+(el.size * Math.SQRT2).toPrecision(5)), title: 'Its long face: the leg length times \u221a2.' }));
  // a polygon's corners, typed as x, y pairs; any prism's silvered faces, by number
  if (el.shape === 'polygon') {
    const box = h('input', { type: 'text', autocomplete: 'off', value: (el.verts || []).map(p => +p[0].toFixed(3) + ', ' + (+p[1].toFixed(3))).join('; '), 'aria-label': 'Corners' });
    box.addEventListener('change', () => { const P = box.value.split(';').map(t => t.split(',').map(Number)).filter(p => p.length >= 2 && p.every(isFinite)); if (P.length >= 3) { checkpoint(); el.verts = P.map(p => [p[0], p[1]]); changed(); } else box.value = (el.verts || []).map(p => p[0] + ', ' + p[1]).join('; '); });
    rows.append(h('div', { class: 'rt-f wide' }, h('label', null, 'Corners (x, y mm; …)'), box));
  }
  const mir = h('input', { type: 'text', autocomplete: 'off', value: prismMirrored(el).join(', '), placeholder: 'none', 'aria-label': 'Silvered faces' });
  mir.addEventListener('change', () => {
    // (read whole or not at all, as a number box is)
    const was = prismMirrored(el), L = mir.value.split(/[,\s]+/).filter(Boolean), n = polyVerts(el).length, bad = L.find(t => !/^\d+$/.test(t)), past = L.find(t => +t >= n);
    const why = bad !== undefined ? '\u201c' + bad.slice(0, 20) + '\u201d is not a face\u2019s number' : past !== undefined ? 'There is no face ' + past + ': they are 0 to ' + (n - 1) : '';
    if (why) { mir.value = was.join(', '); boxNote(mir, refusalText(why, was.join(', '))); return; }
    const to = [...new Set(L.map(Number))];
    if (to.join() === was.join()) { mir.value = was.join(', '); return; }
    checkpoint(); el.mirrored = to; changed();
  });
  rows.append(h('div', { class: 'rt-f wide' }, h('label', null, 'Silvered faces (numbers, the first face 0)'), mir));
  if (el.shape === 'amici') rows.append(h('p', { class: 'note' }, 'On the bench, a right-angle prism: its roof turns the image over out of the bench\u2019s plane, which the 2D bench does not show.'));
  panel.append(rows);
  if (el.lenslets) {
    const L = el.lenslets, nm = benchNms()[0], f = () => Math.abs(L.R) / (refIndex(el.material, nm) - 1);
    panel.append(h('h3', null, 'Lenslets'), propTable(el, [
      { name: 'Pitch', path: 'lenslets.pitch', unit: 'mm', dflt: 0.3, title: 'From one lenslet to the next, across and up: square cells with no gap between them, on the face towards the light.' },
      { name: 'Radius', path: 'lenslets.R', unit: 'mm', dflt: 7, opts: { limit: v => lensletWhy(el.lenslets, 'R', v) }, title: 'Each lenslet\u2019s radius of curvature. Over 0 a bump, which focuses; under 0 a dimple. No tighter than reaches the cell\u2019s corners.' },
      { name: 'Conic', path: 'lenslets.k', dflt: 0 },
      { name: 'Focal length', unit: 'mm', read: () => (L.R < 0 ? '\u2212' : '') + f().toPrecision(4), title: 'At ' + (+nm.toPrecision(5)) + ' nm.' },
      { name: 'Focal ratio', read: () => 'f/' + (f() / L.pitch).toPrecision(3) },
      { name: 'Lenslets across', read: () => String(Math.floor(el.size / L.pitch + 1e-9)) },
    ]));
  }
  panel.append(materialRows(el));
  if (el.shape === 'window' && el.coatBack) {
    panel.append(coatingRows(el, el, 'Front coating'), coatingRows(el, backFace(el), 'Back coating'));
  } else panel.append(coatingRows(el, el, 'Face coating'));
  if (el.shape === 'window') panel.append(h('button', { class: 'rt-link', type: 'button', onclick: () => {
    checkpoint(); if (el.coatBack) { removeSweeps(el, 'coatBack'); delete el.coatBack; } else el.coatBack = JSON.parse(JSON.stringify(el.coat)); changed(true);
  } }, el.coatBack ? 'Coat both faces alike' : 'Coat each face its own way'));
  panel.append(readoutBox('prism'));
  panel.append(blockNote(el));
}

/* a window's back face as what holds a coating, as a lens's surface is */
const backFace = el => ({ get coat() { return el.coatBack; }, set coat(c) { el.coatBack = c; }, path: 'coatBack' });

export const PRISM_UI = {
  draw: drawBlock, hit: hitBlock, panel: prismPanel, rank: 3,
};
