import { panel, param } from '../panel.js';
import { readoutBox } from '../panels.js';
import { h } from '../../../../shared/ui/dom.js';

/* Beam block on the page: its body is drawn from above (render.js partBody), picked by the pointer, edited in its panel.
   What it is: parts/block.js */
function blockPanel(el) {
  panel.append(h('h3', null, 'Beam block'));
  panel.append(h('div', { class: 'rt-rows' }, param('Width (mm)', el, 'length'), param('Height (mm)', el, 'height'), param('Depth (mm)', el, 'depth')));
  panel.append(h('p', { style: 'margin-top:0.6rem' }, 'Stops all the light that meets it, on any side.'));
  panel.append(readoutBox('stop'));
}
const hitBeamBlock = (el, lx, ly, tol) => Math.abs(lx) <= el.depth / 2 + 1.5 + tol && Math.abs(ly) <= el.length / 2 + 3 + tol;

export const BLOCK_UI = {
  draw() {}, hit: hitBeamBlock, panel: blockPanel, rank: 1,
};
