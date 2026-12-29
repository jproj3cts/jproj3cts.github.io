import { SHARED_ICONS } from '../../../shared/ui/icons.js';
import { h } from '../../../shared/ui/dom.js';

/* ==========================================================================
   JEKfilm's bar and what every module shows through it: the toast, the status line, the pop-up menus (a button with
   aria-controls and its role="menu" box, as JEKray's and JEKion's), their icons, and the theme (JEKray's, kept as
   'jekray-theme', so the apps and JEKsuite look alike).
   ========================================================================== */
let barToastTimer = null, typedSaid = '', typedAt = 0;
/* what became of a number typed (ui/num-box.js). Entered by the very press of a button, it is not lost to what that button says */
let typedHush = false;
export const hushTyped = on => { typedHush = on; }, typedHushed = () => typedHush;       // (while a number half typed is only looked at: designer.js filmWithTyped)
export function toastTyped(msg, bad = true) { if (typedHush) return; typedSaid = ''; toast(msg, bad); typedSaid = msg; typedAt = Date.now(); }
/* action: { label, fn }, a button beside the words */
export function toast(msg, bad, action) {
  const t = document.getElementById('filmToast');
  if (!t) return;
  if (typedSaid && Date.now() - typedAt < 600) { msg = typedSaid + '. ' + msg; bad = true; }
  typedSaid = '';
  t.textContent = msg;
  if (action) t.append(' ', h('button', { type: 'button', class: 'rt-link rt-toastact', onclick: () => { t.classList.remove('show', 'act'); action.fn(); } }, action.label));
  if (action && action.stays) t.append(' ', h('button', { type: 'button', class: 'rt-link rt-toastact', 'aria-label': 'Put this away', title: 'Put this away', onclick: () => t.classList.remove('show', 'act') }, '\u00d7'));
  t.classList.toggle('act', !!action);
  t.classList.toggle('bad', !!bad);
  t.classList.add('show');
  clearTimeout(barToastTimer);
  if (!action || !action.stays) barToastTimer = setTimeout(() => t.classList.remove('show', 'act'), action ? 12000 : bad ? 5000 : 2600);
}

/* the menus' icons, by name (data-icon) */
export const FILM_ICONS = {
  ...SHARED_ICONS,
  coat: 'M2 4H14 M2 8H14 M2 12H14',
};
export function filmIcons(root) {
  for (const n of root.querySelectorAll('[data-icon]')) {
    if (n.querySelector(':scope > svg.ic')) continue;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 16 16'); svg.setAttribute('class', 'ic'); svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', FILM_ICONS[n.dataset.icon] || '');
    svg.append(p); n.prepend(svg);
  }
}

/* ---------- the menus: each .rt-more holds a button (aria-controls) and its menu ---------- */
let openBarMenu = null;
export function closeBarMenu() {
  if (!openBarMenu) return;
  const { btn, menu } = openBarMenu; openBarMenu = null;
  menu.hidden = true; btn.setAttribute('aria-expanded', 'false');
}
function barMenuOpen(btn) {
  const menu = document.getElementById(btn.getAttribute('aria-controls'));
  if (!menu) return;
  if (openBarMenu && openBarMenu.btn === btn) { closeBarMenu(); return; }
  closeBarMenu();
  filmIcons(menu);
  menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
  openBarMenu = { btn, menu };
  const first = menu.querySelector('button:not([disabled]), a'); if (first) first.focus();
}
export function wireBar() {
  for (const btn of document.querySelectorAll('.rt-more > button[aria-controls]')) btn.addEventListener('click', e => { e.stopPropagation(); barMenuOpen(btn); });
  // a menu item chosen closes its menu; one standing for a button elsewhere clicks it (data-click)
  document.addEventListener('click', e => {
    const it = e.target.closest('[role="menu"] [role^="menuitem"]');
    if (it && it.dataset.click) { const b = document.getElementById(it.dataset.click); if (b) b.click(); }
    if (openBarMenu && (!openBarMenu.menu.contains(e.target) || it)) closeBarMenu();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && openBarMenu) { const b = openBarMenu.btn; closeBarMenu(); b.focus(); } });
  filmIcons(document);
  themeMenuShown();
}

/* ---------- the theme ---------- */
const FILM_THEME_KEY = 'jekray-theme';
export function filmTheme() { try { const v = localStorage.getItem(FILM_THEME_KEY); return v === 'light' || v === 'system' ? v : 'dark'; } catch (err) { return 'dark'; } }
export function filmThemeApply() {
  const v = filmTheme(), dark = v === 'dark' || (v === 'system' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.rtTheme = dark ? 'dark' : 'light';
  document.dispatchEvent(new Event('rt-theme'));
}
export function setFilmTheme(v) {
  try { if (v === 'dark') localStorage.removeItem(FILM_THEME_KEY); else localStorage.setItem(FILM_THEME_KEY, v); } catch (err) { /* this visit only */ }
  filmThemeApply(); themeMenuShown();
}
function themeMenuShown() {
  const menu = document.getElementById('themeMenu');
  if (!menu) return;
  const v = filmTheme();
  menu.replaceChildren(...[['system', 'Follow the system'], ['light', 'Light'], ['dark', 'Dark']].map(([k, label]) =>
    h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String(v === k), 'data-icon': 'check', onclick: () => setFilmTheme(k) }, label)));
  filmIcons(menu);
}
