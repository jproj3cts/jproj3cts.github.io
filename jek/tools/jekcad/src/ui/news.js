import { h } from '../../../shared/ui/dom.js';
import { APP_VERSION, NEWS } from './news-data.js';

export function wireNews() {
  const v = document.getElementById('appVersion'); if (v) v.textContent = APP_VERSION;
  const btn = document.getElementById('btnNews'), dlg = document.getElementById('newsDialog');
  if (!btn || !dlg) return;
  btn.addEventListener('click', () => {
    document.getElementById('newsBody').replaceChildren(...NEWS.map(n => h('section', null, h('h3', null, 'JEKcad ' + n.v + ' · ' + n.date), h('ul', null, ...n.items.map(t => (() => { const li = h('li'); li.innerHTML = t; return li; })())))));
    dlg.showModal();
  });
  document.getElementById('newsClose').addEventListener('click', () => dlg.close());
}
