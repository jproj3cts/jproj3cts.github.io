import { h } from '../../../shared/ui/dom.js';
import { severalNumbers, typedAs, typedNumber, withUnit } from '../core/typed.js';
import { toastTyped } from './bar.js';

/* ==========================================================================
   Every box of the designer that takes a number (and the one question that asks for one): what is typed is read by
   core/typed.js, given to take(v), and compared with what the coating then holds (now()). Whatever was refused, or changed
   to fit, is said in the page's message, by the box's name; so is anything else that moved with it (also: [{ name, now }]).
     whole: it is a number of things.
     o = { value (as shown), name (as it is said), label (as it is read out), unit, cls, now(), take(v), refused() (the box
     put back), empty() (or none: emptied, what it does; without it an empty box is refused), also }
   ========================================================================== */
export function takeTyped(text, o) {
  const unit = o.unit || '';
  if (o.empty && String(text).trim() === '') { o.empty(); return true; }
  const t = typedNumber(text, unit), was = (o.also || []).map(a => a.now());
  if (t.why) {
    o.refused();
    const kept = o.now ? o.now() : NaN;
    toastTyped(o.name + ': ' + t.why + (isFinite(kept) ? '. It is still ' + withUnit(kept, unit) : ''));
    return false;
  }
  o.take(t.v);
  const said = [o.now ? typedAs(text, t.v, o.now(), unit, o.whole) : ''], moved = (o.also || []).filter((a, i) => a.now() !== was[i]);
  if (said[0]) said[0] = o.name + ': ' + said[0];
  for (const a of moved) said.push(a.name + ' is now ' + withUnit(a.now(), unit) + ' too, to go with ' + o.name);
  if (said.some(Boolean)) toastTyped(said.filter(Boolean).join('. '));
  return true;
}
/* a box put back as it was */
export function boxBack(i) { i.value = i.defaultValue; i.select(); i.dispatchEvent(new Event('input', { bubbles: true })); }
export function numBox(o) {
  const i = h('input', { type: 'text', inputmode: 'decimal', value: o.value, class: o.cls || 'rt-lnum', 'aria-label': o.label, spellcheck: 'false', placeholder: o.placeholder || null });
  const go = () => takeTyped(i.value, o);
  i.addEventListener('change', go);
  // (Escape: what is typed and not entered goes, and the box says again what the coating holds)
  i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } else if (e.key === 'Escape' && i.value !== i.defaultValue) { e.preventDefault(); boxBack(i); } });
  // (a box drops the line breaks of what is pasted into it, so that two cells of a column would be one number: looked at before it does)
  i.addEventListener('paste', e => { const t = e.clipboardData ? e.clipboardData.getData('text') : ''; if (severalNumbers(t)) { e.preventDefault(); takeTyped(t, { ...o, empty: null, refused() {} }); } });
  return i;
}
