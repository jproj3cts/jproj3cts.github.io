import { EXPERIMENTAL, expRead } from '../core/exp-list.js';
import { h } from '../../../shared/ui/dom.js';

/* ==========================================================================
   The Experimental features window, the same in JEKsuite and in an app
   A window of two panes, as a module selector is: every feature a row of a list (its tick, its name, where it is),
   found by the search box or the filters above it, and the row picked described in full beside the list. JEKsuite's
   (its account menu) lists every app's; an app's own (JEKray's Help menu) only that app's (only: 'JEKray'), with a
   button to JEKsuite's for the rest. The switch and the ticks are the one store's either way (core/exp-list.js).
   expWindow({ id, only, signedIn, changed(S), toast, more }): changed keeps what was set (S: { on, picks }).
   ========================================================================== */
const expGroup = f => f.app ? 'Apps' : f.in || 'JEKray';
export function expWindow({ id = 'exp', only = null, signedIn = true, changed, toast, more = null }) {
  let dlg = document.getElementById(id + 'Dialog');
  if (dlg) dlg.remove();
  const S = expRead();
  const save = () => changed(S);
  const ticked = f => S.picks[f.key] !== false;
  const all = [...EXPERIMENTAL.filter(f => f.app), ...EXPERIMENTAL.filter(f => !f.app)].filter(f => !only || expGroup(f) === only);
  const groups = only ? [] : [...new Set(all.map(expGroup))];
  let show = 'All', picked = all[0] ? all[0].key : null;
  const master = h('input', { type: 'checkbox', id: id + 'On' });
  master.checked = S.on; master.disabled = !signedIn;
  const find = h('input', { type: 'search', id: id + 'Find', placeholder: 'Search the features', 'aria-label': 'Search the features', spellcheck: 'false', autocomplete: 'off' });
  const count = h('span', { class: 'rt-expcount', id: id + 'Count' });
  const list = h('ul', { class: 'rt-explist', id: id + 'List', role: 'listbox', 'aria-label': 'Experimental features' });
  const about = h('div', { class: 'rt-expabout', id: id + 'About' });
  const none = h('p', { class: 'rt-expnone' }, 'No feature matches.');
  const filters = h('div', { class: 'rt-expfilters', role: 'group', 'aria-label': 'Show' });
  const say = f => f.what.charAt(0).toUpperCase() + f.what.slice(1);
  const rows = new Map();
  const describe = () => {
    const f = all.find(x => x.key === picked);
    for (const [k, li] of rows) { li.classList.toggle('sel', k === picked); li.querySelector('.rt-exprow').setAttribute('aria-selected', k === picked ? 'true' : 'false'); }
    if (!f || rows.get(picked).hidden) { about.replaceChildren(h('p', { class: 'rt-expnone' }, 'Pick a feature to read about it.')); return; }
    const t = h('input', { type: 'checkbox', id: id + 'AboutOn' });
    t.checked = ticked(f);
    t.addEventListener('change', () => { rows.get(f.key).querySelector('input').checked = t.checked; S.picks[f.key] = t.checked; save(); counts(); });
    about.replaceChildren(only ? '' : h('span', { class: 'rt-expwhere' }, f.app ? 'App' : 'In ' + expGroup(f)), h('h3', null, f.name), h('p', null, say(f)),
      h('label', { class: 'rt-exppick' }, t, 'Use ' + f.name));
  };
  const counts = () => {
    const n = all.filter(ticked).length;
    count.textContent = !S.on ? 'All off' : n + ' of ' + all.length + ' on';
  };
  const filter = () => {
    const q = find.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let seen = 0, first = null;
    for (const f of all) {
      const text = (f.name + ' ' + f.what + ' ' + expGroup(f)).toLowerCase();
      const ok = (show === 'All' || (show === 'On' ? ticked(f) : expGroup(f) === show)) && q.every(w => text.includes(w));
      rows.get(f.key).hidden = !ok;
      if (ok) { seen++; if (!first) first = f.key; }
    }
    none.hidden = seen > 0;
    if (first && (!picked || rows.get(picked).hidden)) picked = first;
    for (const b of filters.children) b.setAttribute('aria-pressed', b.dataset.show === show ? 'true' : 'false');
    describe();
  };
  for (const f of all) {
    const t = h('input', { type: 'checkbox', 'data-exp': f.key, 'aria-label': 'Use ' + f.name });
    t.checked = ticked(f);
    t.addEventListener('change', () => { S.picks[f.key] = t.checked; save(); counts(); if (show === 'On') filter(); else describe(); });
    const li = h('li', { 'data-key': f.key }, t,
      h('button', { type: 'button', class: 'rt-exprow', role: 'option', onclick: () => { picked = f.key; describe(); } },
        h('b', null, f.name), h('span', { class: 'rt-expsum' }, say(f)), only ? null : h('span', { class: 'rt-expwhere' }, f.app ? 'App' : expGroup(f))));
    rows.set(f.key, li); list.append(li);
  }
  for (const g of ['All', ...groups, 'On']) filters.append(h('button', { type: 'button', class: 'rt-expfilter', 'data-show': g, onclick: () => { show = g; filter(); } }, g));
  find.addEventListener('input', filter);
  // (the arrow keys walk the rows shown, from the search box or a row)
  const walk = e => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const shown = all.filter(f => !rows.get(f.key).hidden);
    if (!shown.length) return;
    e.preventDefault();
    const i = shown.findIndex(f => f.key === picked), j = Math.max(0, Math.min(shown.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
    picked = shown[j].key; describe();
    const row = rows.get(picked).querySelector('.rt-exprow');
    if (document.activeElement !== find) row.focus();
    row.scrollIntoView({ block: 'nearest' });
  };
  find.addEventListener('keydown', walk); list.addEventListener('keydown', walk);
  const body = h('div', { class: 'rt-expbody' + (S.on ? '' : ' off') }, h('div', { class: 'rt-exppane' }, list, none), about);
  master.addEventListener('change', () => { S.on = master.checked; body.classList.toggle('off', !S.on); save(); counts(); toast(S.on ? 'Experimental features on, in every app' : 'Experimental features off'); });
  dlg = h('dialog', { class: 'rt-dialog rt-expdialog', id: id + 'Dialog', 'aria-labelledby': id + 'Title' },
    h('h2', { id: id + 'Title' }, only ? 'Experimental features in ' + only : 'Experimental features'),
    h('p', null, (only ? 'Features of ' + only + ' still being built and checked.' : 'Apps and features still being built and checked.') + ' They may change, or give wrong answers: nothing made with them is validated yet. The switch turns the ticked ones on or off together, in every app, in this browser.'),
    signedIn ? null : h('p', { class: 'rt-exppro' }, h('b', null, 'For signed-in accounts. '), 'Sign in: a free account is enough.'),
    h('div', { class: 'rt-expbar' }, h('label', { class: 'rt-expmaster' + (signedIn ? '' : ' rt-off') }, master, 'Turn on experimental features'), count),
    h('div', { class: 'rt-expbar' }, find, filters),
    body,
    h('div', { class: 'rt-actions' }, more ? h('button', { type: 'button', class: 'rt-btn', id: id + 'More', onclick: () => { dlg.close(); more.go(); } }, more.label) : null, h('button', { type: 'button', class: 'rt-btn primary', onclick: () => dlg.close() }, 'Done')));
  document.body.append(dlg);
  counts(); filter();
  dlg.showModal();
}
