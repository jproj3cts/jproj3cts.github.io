import { h } from '../../../shared/ui/dom.js';
import { severalNumbers, typedNumber, typedOutside, withUnit } from '../core/typed.js';
import { toastTyped, typedHushed } from './bar.js';

/* ==========================================================================
   Every box of the designer that takes a number (and the one question that asks for one): what is typed is read by
   core/typed.js and given to take(v), or, where it is no number, or one that cannot be, refused: the box keeps what it had, the page's
   message says why by the box's name, and the box stays marked, whatever is drawn meanwhile, until something good is typed in it or
   Escape is pressed (refusals, by the box's label). What else moved with it is said too (also: [{ name, now }]).
     whole: it is a number of things.
     o = { value (as shown), name (as it is said), label (as it is read out), unit, cls, within: [the least, the most] it can be, now(),
     none (what the box has when now() is no number), take(v), refused() (the box put back), empty() (or none: emptied, what it does; without
     it an empty box is refused), emptied (what is said then), also }
   ========================================================================== */
const refusals = new Map();
/* the boxes are for other things now (another coating, a step of Undo, layers of other numbers): none is marked */
export const refusalsGone = () => refusals.clear();
export function takeTyped(text, o) {
  const unit = o.unit || '', mark = why => { if (typedHushed() || !o.label) return; if (why) refusals.set(o.label, why); else refusals.delete(o.label); };
  if (o.empty && String(text).trim() === '') { mark(''); o.empty(); if (o.emptied) toastTyped(o.name + ': ' + o.emptied(), false); return true; }
  const t = typedNumber(text, unit), was = (o.also || []).map(a => a.now()), why = t.why || typedOutside(text, t.v, o.within, unit, o.whole);
  if (why) {
    const kept = o.now ? o.now() : NaN, said = why + (isFinite(kept) ? '. It is still ' + withUnit(kept, unit) : o.none ? '. It is still ' + o.none : '');
    mark(said); o.refused(); toastTyped(o.name + ': ' + said);
    return false;
  }
  mark(''); o.take(t.v);
  const moved = (o.also || []).filter((a, i) => a.now() !== was[i]);
  if (moved.length) toastTyped(moved.map(a => a.name + ' is now ' + withUnit(a.now(), unit) + ' too, to go with ' + o.name).join('. '));
  return true;
}
/* one end of a range typed: past the other end, the other moves on by as much, so that the range keeps its width, as far as within lets it. i: which end */
export function endMoved(range, i, v, within) {
  const past = i ? v < range[0] : v > range[1], to = Math.min(within[1], Math.max(within[0], +(range[1 - i] + v - range[i]).toPrecision(12))), other = past ? to : range[1 - i];
  return i ? [other, v] : [v, other];
}
/* a box put back as it was */
export function boxBack(i) { i.value = i.defaultValue; i.select(); i.dispatchEvent(new Event('input', { bubbles: true })); }
export function numBox(o) {
  const why = refusals.get(o.label), i = h('input', { type: 'text', inputmode: 'decimal', value: o.value, class: o.cls || 'rt-lnum', 'aria-label': o.label, spellcheck: 'false', placeholder: o.placeholder || null, 'aria-invalid': why ? 'true' : null, title: why || null });
  const go = () => takeTyped(i.value, o);
  i.addEventListener('change', go);
  // (Escape: what is typed and not entered goes, with the mark of what was refused, and the box says again what the coating holds)
  i.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); go(); }
    else if (e.key === 'Escape' && (i.value !== i.defaultValue || i.hasAttribute('aria-invalid'))) { e.preventDefault(); refusals.delete(o.label); i.removeAttribute('aria-invalid'); i.removeAttribute('title'); boxBack(i); }
  });
  // (a box drops the line breaks of what is pasted into it, so that two cells of a column would be one number: looked at before it does)
  i.addEventListener('paste', e => { const t = e.clipboardData ? e.clipboardData.getData('text') : ''; if (severalNumbers(t)) { e.preventDefault(); takeTyped(t, { ...o, empty: null, refused() { i.setAttribute('aria-invalid', 'true'); } }); } });
  return i;
}
