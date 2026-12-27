import { h } from './dom.js';

/* A note that stays until it is put away (one of each name at a time): something the person will want to know whenever
   they come back to the page, with what they can do about it. acts: [{ label, fn }] */
export function stayNote(name, text, acts = []) {
  const id = 'stay-' + name, old = document.getElementById(id); if (old) old.remove();
  const el = h('div', { id, class: 'jek-stay', role: 'status' }, h('p', null, text), h('div', { class: 'rt-actions' },
    ...acts.map(a => h('button', { type: 'button', class: 'rt-btn', onclick: () => { el.remove(); a.fn(); } }, a.label)),
    h('button', { type: 'button', class: 'rt-btn', 'data-shut': '', onclick: () => el.remove() }, 'Close')));
  document.body.append(el);
  return el;
}
export function stayNoteOff(name) { const el = document.getElementById('stay-' + name); if (el) el.remove(); }
/* New, from JEKsuite, over work that is nowhere but in this browser: said, with the way back to it */
export const keptNote = (name, where, again) => stayNote('kept', '\u201c' + (name || 'Untitled') + '\u201d was not saved to the cloud or a file. It is kept in this browser, in ' + where + '.', [{ label: 'Open it again', fn: again }]);
