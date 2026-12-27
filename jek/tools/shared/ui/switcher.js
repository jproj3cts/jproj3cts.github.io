import { appHooks } from '../core/app-hooks.js';
import { expHas, expRead } from '../core/exp-list.js';
import { h } from './dom.js';

/* ==========================================================================
   JEKsuite's mark at the left of every app's bar, and what it opens: JEKsuite's home and its files, the apps and their
   designers with the one the person is in marked, and the account. Each opens in its own named tab, so that the same one
   comes to the front each time. wireSwitcher(here, { signedIn, place }): here, the id of the app this is ('home' or 'files' in
   JEKsuite); signedIn(), for the experimental apps, which show only to someone signed in who has switched them on; place(id),
   JEKsuite's own, goes to 'home' or 'files' on the page itself. The link the mark is stays one, for a middle click.
   ========================================================================== */
const SUITE = '/jek/tools/jeksuite.html';
export const SUITE_PLACES = [
  { id: 'home', name: 'JEKsuite home', url: SUITE, tab: 'jeksuite', pic: 'M2 7.5L8 2.5L14 7.5 M3.5 6.5V13.5H12.5V6.5 M6.5 13.5V9.5H9.5V13.5' },
  { id: 'files', name: 'Files', url: SUITE + '#files', tab: 'jeksuite', ink: 'var(--jek-cyan)', pic: 'M1.5 3.5H6L7.5 5H14.5V13H1.5Z' },
  { id: 'jekray', name: 'JEKray', url: '/jek/tools/jekray.html', tab: 'jekray', ink: 'var(--jek-amber)', pic: 'M1.5 3.5H14.5V12.5H1.5Z M4 6H4.1 M8 6H8.1 M12 6H12.1 M4 10H4.1 M8 10H8.1 M12 10H12.1' },
  { id: 'jekoptic', name: 'Optics designer', sub: true, url: '/jek/tools/jekray.html?optic', tab: 'jekoptic', ink: 'var(--jek-amber)', pic: 'M8 1.5Q11 8 8 14.5Q5 8 8 1.5Z M1 8H15' },
  { id: 'jekfilm', name: 'Coating designer', sub: true, url: '/jek/tools/jekfilm.html', tab: 'jekfilm', ink: '#9478dc', pic: 'M2 4H14 M2 8H14 M2 12H14' },
  { id: 'jekcad', name: 'JEKcad', url: '/jek/tools/jekcad.html', tab: 'jekcad', ink: 'var(--jek-red)', pic: 'M8 1.5L14 5V11L8 14.5L2 11V5Z M8 8L14 5 M8 8V14.5 M8 8L2 5' },
  { id: 'jekrf', name: 'JEKrf', exp: 'jekrf', url: '/jek/tools/jekray.html?rf', tab: 'jekrf', ink: 'var(--jek-orange)', pic: 'M3 13L8 3L13 13 M5 9H11' },
  { id: 'jekrfd', name: 'RF designer', sub: true, exp: 'jekrf', url: '/jek/tools/jekray.html?rfd', tab: 'jekrfd', ink: 'var(--jek-orange)', pic: 'M8 1.5Q11 8 8 14.5Q5 8 8 1.5Z M1 8H15' },
  { id: 'jekion', name: 'JEKion', exp: 'jekion', url: '/jek/tools/jekion.html', tab: 'jekion', ink: 'var(--jek-sky)', pic: 'M8 1.5A6.5 6.5 0 1 1 7.99 1.5 M5 8H11 M8 5V11' },
];
const ACCOUNT_PIC = 'M6 2.5A2.5 2.5 0 1 1 5.99 2.5 M1.5 13.5A4.5 4.5 0 0 1 10.5 13.5 M10.5 3A2.5 2.5 0 0 1 11 8 M11.5 9.5A4 4 0 0 1 14.5 13.5';
function switchPic(d, ink) {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 16 16'); svg.setAttribute('aria-hidden', 'true'); if (ink) svg.style.color = ink;
  p.setAttribute('d', d); svg.append(p);
  return svg;
}
export function wireSwitcher(here, { signedIn = () => false, place = null } = {}) {
  const btn = document.getElementById('btnSpace'), at = () => (typeof here === 'function' ? here() : here);
  if (!btn) return;
  let menu = null;
  btn.setAttribute('role', 'button'); btn.setAttribute('aria-haspopup', 'menu'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-label', 'JEKsuite: files, apps and account');
  const outside = e => { if (menu && !menu.contains(e.target) && !btn.contains(e.target)) shut(); };
  const shut = back => {
    if (!menu) return;
    menu.remove(); menu = null; btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true); window.removeEventListener('resize', gone);
    if (back) btn.focus();
  };
  const gone = () => shut();
  const open = () => {
    const now = at(), shown = SUITE_PLACES.filter(p => !p.exp || p.id === now || (signedIn() && expHas(expRead(), p.exp)));
    const items = shown.flatMap(p => [p.id === 'jekray' ? h('hr') : null, h('a', { role: 'menuitem', href: p.url, target: p.tab, 'data-place': p.id, class: p.sub ? 'sub' : null, 'aria-current': p.id === now ? 'page' : null, onclick: e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) { shut(); return; }
      e.preventDefault(); shut(true);
      if (p.id === now) return;
      if (place && place(p.id)) return;
      const w = window.open(p.url, p.tab); if (w) w.focus();
    } }, switchPic(p.pic, p.ink), p.name, p.id === now ? h('small', null, 'you are here') : null)]);
    // (this press is still on its way: the app's own menu, which closes at a press outside it, opens after it)
    menu = h('div', { class: 'rt-switchmenu', id: 'suiteMenu', role: 'menu', 'aria-label': 'JEKsuite' }, ...items.filter(Boolean), h('hr'),
      h('button', { type: 'button', role: 'menuitem', 'data-place': 'account', onclick: () => { shut(true); setTimeout(() => appHooks.openAccountMenu()); } }, switchPic(ACCOUNT_PIC), 'Account, plan and teams'));
    document.body.append(menu);
    const r = btn.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8)) + 'px'; menu.style.top = Math.max(8, Math.min(r.bottom + 4, innerHeight - menu.offsetHeight - 8)) + 'px';
    btn.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', outside, true); window.addEventListener('resize', gone);
    // its keys are its own: an app's shortcuts do not hear them
    menu.addEventListener('keydown', e => {
      e.stopPropagation();
      const all = [...menu.querySelectorAll('[role=menuitem]')], i = all.indexOf(document.activeElement);
      const to = { ArrowDown: (i + 1) % all.length, ArrowUp: (i + all.length - 1) % all.length, Home: 0, End: all.length - 1 }[e.key];
      if (to !== undefined) { e.preventDefault(); all[to].focus(); } else if (e.key === 'Escape') { e.preventDefault(); shut(true); } else if (e.key === 'Tab') shut(true); else if (e.key === ' ') { e.preventDefault(); document.activeElement.click(); }
    });
    (menu.querySelector('[aria-current]') || menu.querySelector('[role=menuitem]')).focus({ preventScroll: true });
  };
  btn.addEventListener('click', e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); if (menu) shut(true); else open(); });
  btn.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (!menu) open(); } });
}
