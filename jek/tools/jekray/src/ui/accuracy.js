import { POP_N_MAX } from '../engines/field.js';
import { ACCURACIES, accuracy, autoPop, autoRays, countSet, popFollows, raysFollow } from '../state/accuracy.js';

/* A part's rays and field grid in its panel: each follows the bench's accuracy (the row dimmed, its title saying so)
   until it is set by hand; a grid set by hand goes back to the bench's by choosing "Bench". */
export const ACC_NAMES = { draft: 'Draft', normal: 'Normal', fine: 'Fine', custom: 'Custom' };
export const ACC_CHOICES = ACCURACIES.map(a => [a, ACC_NAMES[a]]);
const followTitle = what => 'Follows the bench\u2019s accuracy (' + ACC_NAMES[accuracy()] + ') until ' + what + ' is set by hand: Settings \u203a Accuracy';
/* a row spec for propTable: a part's ray count */
export function raysRow(el, name, path = 'rays') {
  return { name, path, title: followTitle('the count'), auto: () => raysFollow(el),
    // (emptied, it goes back to the bench's figure; a fibre tip's 0 is no fan at all)
    opts: el.type === 'fibre' ? {} : { placeholder: String(autoRays(el, accuracy())), blank: 0 },
    onEdit: () => { if (el.type !== 'fibre' && !(el[path] > 0)) { el[path] = autoRays(el, accuracy()); delete el.raysSet; } else countSet(el, 'rays'); } };
}
/* a row spec for propTable: a part's field grid, the bench's or its own */
export function gridRow(el) {
  return { name: 'Grid points', title: followTitle('the grid'),
    choose: [['bench', 'Bench (' + autoPop(accuracy()) + ')'], ...[128, 256, 512, 1024].map(v => [String(v), String(v)])],
    get: () => popFollows(el) ? 'bench' : String(el.popN),
    set: v => { if (v === 'bench') { delete el.popSet; el.popN = autoPop(accuracy()); } else { el.popN = +v; countSet(el, 'pop'); } } };
}
const GRID_MOST = 1024, atMost = e => (popFollows(e) ? autoPop(accuracy()) : e.popN) >= GRID_MOST;
/* what a note asking for a finer field says: the bench's Fine accuracy, while the sources it is about follow the
   bench and it is not Fine already; otherwise their own grid points */
export function finerHint(els, own) {
  const list = (els || []).filter(Boolean);
  if (list.length && list.every(atMost)) return 'the grid has the most points there are already (' + GRID_MOST + ')';
  if (!list.length || !list.every(e => popFollows(e))) return own;
  if (accuracy() === 'custom') return autoPop(accuracy()) < 1024 ? 'raise the field grid in Settings \u203a Custom accuracy' : own;
  return accuracy() !== 'fine' ? 'choose Settings \u203a Fine accuracy' : own;
}
/* what helps where a surface turns the wavefront faster than the field's grid can follow: a round field has already gone
   to its finest grid by itself (popSurface), so more points asked for change nothing there */
export function steepHint(round, els, own) {
  if (round) return 'The grid is already at its finest (' + POP_N_MAX + ' points): narrow the beam there, or read the spot in Rays';
  const s = finerHint(els, own), list = (els || []).filter(Boolean);
  if (list.length && list.every(atMost)) return s[0].toUpperCase() + s.slice(1) + ': narrow the beam there';
  return s[0].toUpperCase() + s.slice(1) + ', or narrow the beam there';
}
