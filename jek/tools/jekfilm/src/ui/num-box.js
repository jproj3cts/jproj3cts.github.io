import { h } from '../../../shared/ui/dom.js';
import { typedAs, typedNumber, withUnit } from '../core/typed.js';
import { toastTyped } from './bar.js';

/* ==========================================================================
   Every box of the designer that takes a number (and the one question that asks for one): what is typed is read by
   core/typed.js, given to take(v), and compared with what the coating then holds (now()). Whatever was refused, or changed
   to fit, is said in the page's message, by the box's name; so is anything else that moved with it (also: [{ name, now }]).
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
  const said = [o.now ? typedAs(text, t.v, o.now(), unit) : ''], moved = (o.also || []).filter((a, i) => a.now() !== was[i]);
  if (said[0]) said[0] = o.name + ': ' + said[0];
  for (const a of moved) said.push(a.name + ' is now ' + withUnit(a.now(), unit) + ' too, to go with ' + o.name);
  if (said.some(Boolean)) toastTyped(said.filter(Boolean).join('. '));
  return true;
}
export function numBox(o) {
  const i = h('input', { type: 'text', inputmode: 'decimal', value: o.value, class: o.cls || 'rt-lnum', 'aria-label': o.label, spellcheck: 'false', placeholder: o.placeholder || null });
  const go = () => takeTyped(i.value, o);
  i.addEventListener('change', go);
  i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  return i;
}
