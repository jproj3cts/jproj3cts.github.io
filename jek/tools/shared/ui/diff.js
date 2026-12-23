import { KIND_WORD, showValue } from '../io/merge.js';
import { h } from './dom.js';

/* Version comparisons show the summary and the list. Merge previews use just the list. */
export function diffNodes(d, fromName, toName) {
  if (!d.count) return [h('p', null, 'No difference between ' + fromName + ' and ' + toName + '.')];
  const word = i => KIND_WORD[i.kind] + ' ' + i.label;
  const rows = d.items.map(i => h('li', null, h('span', { class: 'tag ' + i.change }, i.change), word(i),
    i.fields ? h('span', { class: 'fields' }, i.fields.map(f => f.key + ': ' + showValue(f.from) + ' to ' + showValue(f.to)).join(' · ')) : null));
  const sets = d.settings.map(f => h('li', null, h('span', { class: 'tag changed' }, 'setting'), f.key, h('span', { class: 'fields' }, showValue(f.from) + ' to ' + showValue(f.to))));
  return [h('p', null, 'From ' + fromName + ' to ' + toName + ': ' + d.count + (d.count === 1 ? ' change.' : ' changes.')), h('ul', { class: 'rt-difflist' }, ...rows, ...sets)];
}
