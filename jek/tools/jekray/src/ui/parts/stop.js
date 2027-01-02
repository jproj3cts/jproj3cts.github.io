import { fmtNum } from '../../core/format.js';
import { V } from '../../state/project.js';
import { frame, stopBlades, stopName, stopReach, stopSlitLike } from '../../core/mask.js';
import { ctx, pathLocal, selInk, PLATE_HALF } from '../render.js';
import { panel, propTable } from '../panel.js';
import { h } from '../../../../shared/ui/dom.js';

/* Stop on the page: drawn on the bench, picked by the pointer, edited in its panel. What it is: parts/stop.js */

function drawStop(el, sel) {
  // its blades as the solid plates they are, at least a few pixels thick; the opening is the gap between them
  const f = frame(el), blades = stopBlades(el), t = Math.max(0.75, PLATE_HALF / V().scale);
  for (const [lo, hi] of blades) {
    pathLocal(f, [[-t, lo], [t, lo], [t, hi], [-t, hi]], true);
    ctx.fillStyle = '#3a4147'; ctx.fill();
    ctx.strokeStyle = sel ? selInk() : '#9aa4ab'; ctx.lineWidth = sel ? 2.2 : 1.1; ctx.stroke();
  }
}

const STOP_SAYS = {
  round: 'A round opening.',
  pinhole: 'A small round hole. At the focus of a lens it passes the middle of the spot and stops what scatters round it: a spatial filter.',
  slit: 'One slit, upright across the bench plane.',
  double: 'Two slits the same width.',
  comb: 'Evenly spaced slits the same width.',
  knife: 'A straight edge that covers one side.',
  disc: 'An opaque disc, open all round it.',
};
function stopPanel(el) {
  const s = el.shape, slits = stopSlitLike(el);
  panel.append(h('h3', null, stopName(el)), propTable(el, [
    s === 'knife' ? null : { name: s === 'disc' ? 'Disc diameter' : slits ? 'Slit width' : el.pinhole ? 'Hole diameter' : 'Opening diameter', path: 'aperture', unit: 'mm' },
    s === 'double' ? { name: 'Separation', path: 'sep', unit: 'mm', title: 'Centre to centre' } : null,
    s === 'comb' ? { name: 'Pitch', path: 'pitch', unit: 'mm', title: 'Centre to centre' } : null,
    s === 'comb' ? { name: 'Number of slits', path: 'count' } : null,
    slits ? { name: 'Height', path: 'height', unit: 'mm', opts: { blank: 0, placeholder: 'unlimited', fmt: v => (v ? fmtNum(v) : '') }, title: 'Its length out of the bench plane; empty: unlimited' } : null,
    { name: s === 'knife' ? 'Edge position' : 'Offset', path: 'offset', unit: 'mm', dflt: 0, title: 'Along the part, from its middle' },
    s === 'knife' ? { name: 'Covers', choose: [['1', 'Above the edge'], ['-1', 'Below the edge']], get: () => String(el.side), set: v => { el.side = +v; } } : null,
    // (a disc has no plate round it)
    s === 'disc' ? null : { name: 'Outer size', path: 'outer', unit: 'mm' },
    // what it leaves open: a round hole, or a slit of a set height
    { name: 'Open area', unit: 'mm\u00b2', title: 'The area light can pass: a round hole, or a slit\u2019s width times its height where it has one.',
      read: () => (s === 'round' ? String(+(Math.PI * el.aperture * el.aperture / 4).toPrecision(4)) : s === 'slit' && el.height > 0 ? String(+(el.aperture * el.height).toPrecision(4)) : null) }]));
  panel.append(h('p', { style: 'margin-top:0.6rem' }, STOP_SAYS[el.pinhole ? 'pinhole' : s] + ' Light that meets the ' + (s === 'disc' ? 'disc' : s === 'knife' ? 'blade' : 'plate') + ' stops there; the rest carries on, and spreads from the edge in the diffracted field.'));
  panel.append(h('div', { class: 'rt-readout', 'data-readout': 'stop' }));
}

const hitStop = (el, lx, ly, tol) => Math.abs(lx) <= tol + 0.2 && Math.abs(ly) <= stopReach(el) + tol;

export const STOP_UI = {
  draw: drawStop, hit: hitStop, panel: stopPanel, rank: 1,
};
