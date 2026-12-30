import { polyVerts } from '../../core/geometry.js';
import { tileOf, tileSag } from '../../core/lenslets.js';
import { V } from '../../state/project.js';
import { frame } from '../../core/mask.js';
import { ctx, getCss, metal, pathLocal, selInk } from '../render.js';
import { hitBlock } from './hits.js';
import { panel, param, selectField } from '../panel.js';
import { h } from '../../../../shared/ui/dom.js';
import { blockNote, coatingRows, materialRows, readoutBox } from '../panels.js';

/* Beam splitter cube on the page: drawn on the bench, picked by the pointer, edited in its panel. What it is: parts/cube.js */

/* the creases between lenslets on a face at x, as short lines into the glass, while they are far enough apart to tell */
export function lensletTicks(f, p, a, x) {
  if (p * V().scale < 4) return;
  const k = 3 / V().scale;
  ctx.lineWidth = 1;
  for (let i = -Math.ceil(a / p); i <= Math.ceil(a / p); i++) { const y = (i + 0.5) * p; if (Math.abs(y) < a) { pathLocal(f, [[x - k, y], [x, y]]); ctx.stroke(); } }
}
export function drawBlock(el, sel) {
  const f = frame(el);
  let P = polyVerts(el);
  // (a face of lenslets: its own shape, once a lenslet is wide enough on the page to see)
  if (el.lenslets && el.lenslets.pitch * V().scale >= 5) {
    const T = tileOf(el.lenslets, -1), a = el.size / 2, x = P[1][0], n = Math.round(a / T.p) + 1, E = [];
    for (let i = -n; i <= n; i++) for (let q = -4; q < 4; q++) { const y = (i + q / 8) * T.p; if (y > -a && y < a) E.push([x + tileSag(T, y, 0), y]); }
    P = [P[0], [x + tileSag(T, a, 0), -a], ...E, [x + tileSag(T, a, 0), a], P[3]];
  }
  pathLocal(f, P, true);
  ctx.fillStyle = 'rgba(115,185,202,0.16)';
  ctx.fill();
  ctx.strokeStyle = sel ? selInk() : getCss('--rt-glass');
  ctx.lineWidth = sel ? 2 : 1.4;
  ctx.stroke();
  if (el.lenslets) lensletTicks(f, el.lenslets.pitch, el.size / 2, P[1][0]);
  if (el.type === 'cube') {
    const a = el.size / 2;
    pathLocal(f, [[-a, -a], [a, a]]);
    ctx.strokeStyle = metal(0.35 + 0.6 * el.reflect / 100);
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function cubePanel(el) {
  panel.append(h('h3', null, 'Beam splitter cube'));
  const rows = h('div', { class: 'rt-rows' },
    selectField('Type', [['npbs', 'Non-polarising'], ['pbs', 'Polarising']], () => el.mode, v => el.mode = v, { wide: true }));
  if (el.mode === 'pbs') {
    rows.append(param('s reflected (%)', el, 'reflectS'), param('p reflected (%)', el, 'reflectP'));
  } else rows.append(param('Reflected (%)', el, 'reflect', { wide: true }));
  rows.append(param('Size (mm)', el, 'size', { wide: true }));
  panel.append(rows);
  panel.append(materialRows(el));
  panel.append(coatingRows(el, el, 'Face coating'));
  panel.append(h('p', { style: 'margin-top:0.6rem' }, el.mode === 'pbs'
    ? 'A polarising cube passes p and reflects s. The defaults leave a little leakage in each arm, which is what an extinction ratio really means.'
    : 'The coated diagonal reflects this share of each ray and transmits the rest. Ray brightness shows the power left in each branch.'));
  panel.append(readoutBox('cube'));
  panel.append(blockNote(el));
}

export const CUBE_UI = {
  draw: drawBlock, hit: hitBlock, panel: cubePanel, rank: 3,
};
