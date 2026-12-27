import { h } from '../../../shared/ui/dom.js';
import { MAT_ROWS, readMatText } from '../../../shared/core/film-index.js';

/* A film of one's own: its n and k against wavelength, pasted or read from a CSV (core/film-index.js readMatText), given to
   done(mat) for a layer. The table is kept in the coating's own file, on each layer of it */
export function ownFilm(done) {
  let dlg = document.getElementById('filmOwn');
  if (!dlg) { dlg = h('dialog', { class: 'rt-dialog', id: 'filmOwn', 'aria-labelledby': 'filmOwnTitle' }); document.body.append(dlg); }
  const name = h('input', { type: 'text', id: 'filmOwnName', maxlength: '40', value: 'My film' }), why = h('p', { class: 'film-warn', id: 'filmOwnWhy', role: 'alert' });
  const text = h('textarea', { id: 'filmOwnText', rows: '9', spellcheck: 'false', placeholder: '400, 2.21, 0.0002\n500, 2.14, 0\n600, 2.11, 0' });
  const file = h('input', { type: 'file', id: 'filmOwnFile', accept: '.csv,.txt,.tsv,text/csv,text/plain', 'aria-label': 'A CSV file' });
  file.addEventListener('change', async () => { const f = file.files[0]; if (!f) return; text.value = await f.text(); if (name.value === 'My film') name.value = f.name.replace(/\.\w+$/, '').slice(0, 40); });
  const use = () => { const r = readMatText(text.value, name.value.trim()); if (!r.mat) { why.textContent = r.why + '.'; return; } dlg.close(); done(r.mat); };
  dlg.replaceChildren(h('h2', { id: 'filmOwnTitle' }, 'A film’s n(λ) of your own'),
    h('p', null, 'A line for each wavelength in nm: the wavelength, n and, if you have it, k. Up to ' + MAT_ROWS + ' lines. Between them the index runs straight, and beyond them it keeps its end value.'),
    h('p', null, h('label', { for: 'filmOwnName' }, 'Name '), name), text, h('p', null, 'Or read a CSV: ', file), why,
    h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => dlg.close() }, 'Cancel'), h('button', { class: 'rt-btn primary', type: 'button', id: 'filmOwnUse', onclick: use }, 'Use it')));
  dlg.showModal();
  text.focus();
}
