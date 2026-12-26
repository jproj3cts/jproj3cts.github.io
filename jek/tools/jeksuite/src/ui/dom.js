import { h } from '../../../shared/ui/dom.js';
import { expHas, expRead } from '../../../shared/core/exp-list.js';
/* ==========================================================================
   JEKsuite's page helpers: elements, icons, the note at the foot, the pop-up menus, the theme, and the apps it
   opens (each in a tab of its own, named, so a second bench opens in the same tab rather than a new one each time).
   ========================================================================== */

/* the apps, as the hub lists and opens them: their page, their tab's name, what they are. JEKray's designers are
   listed under it, indented (parent): the Optics designer is JEKray's page as a program of its own (?optic), its
   designs .optic files (the cloud's 'jekoptic'); the Coating designer is JEKfilm's page, its files the cloud's
   'jekfilm'. JEKrf (JEKray's page with ?rf, its benches .jekrf) has its RF designer under it (?rfd, designs .rfd);
   both are experimental (exp), as JEKion is. short is the name on a bench's tag and a chip; does, its line on JEKsuite's home. */
export const APPS = [
  { id: 'jekray', name: 'JEKray', url: '/jek/tools/jekray.html', tab: 'jekray', does: 'Build an optical bench: lasers, lenses, fibre and electronics, in 2D and 3D.', icon: 'bench', about: '/jek/products/design-software/jekray/',
    line: 'A bench simulator for optics, fibre and electronics. Light is traced as rays, Gaussian beams and the diffracted field, in 2D and 3D.' },
  { id: 'jekoptic', name: 'Optics designer', short: 'Optics', parent: 'jekray', url: '/jek/tools/jekray.html?optic', tab: 'jekoptic', icon: 'lens', about: '/jek/products/design-software/jekray/#optics-designer', thing: 'optical design',
    line: 'Lenses, mirrors and stops on one axis designed together, surface by surface: conditions, analyses, the optimiser, tolerancing, drawings and a report. Each design is a .optic, used on any bench.' },
  { id: 'jekfilm', name: 'Coating designer', short: 'Coating', parent: 'jekray', url: '/jek/tools/jekfilm.html', tab: 'jekfilm', icon: 'coat', about: '/jek/products/design-software/jekray/#coating-designer', thing: 'coating',
    line: 'Thin-film coatings designed over a band and a range of angles: anti-reflection, high reflectors, beam splitters and dichroic edges.' },
  { id: 'jekrf', name: 'JEKrf', exp: 'jekrf', url: '/jek/tools/jekray.html?rf', tab: 'jekrf', does: 'Put feed horns, RF lenses and mirrors on a bench, traced as rays and Gaussian beams.', icon: 'rf', about: '/jek/docs/jekray/rf/',
    line: 'RF and millimetre-wave quasi-optics: feed horns, RF lenses and mirrors on a bench, traced as rays and Gaussian beams. Each bench is a .jekrf.' },
  { id: 'jekrfd', name: 'RF designer', short: 'RF', parent: 'jekrf', exp: 'jekrf', url: '/jek/tools/jekray.html?rfd', tab: 'jekrfd', icon: 'lens', about: '/jek/docs/jekray/rf/designer/', thing: 'RF design',
    line: 'A feed horn’s beam through RF lenses and mirrors, designed as a whole: conditions, analyses, the optimiser, tolerancing and a lens that can be made. Each design is a .rfd, used on any JEKrf bench.' },
  { id: 'jekion', name: 'JEKion', exp: 'jekion', url: '/jek/tools/jekion.html', tab: 'jekion', does: 'Fly charged particles through electrodes, traps and lenses.', icon: 'ion', about: '/jek/products/design-software/jekion/',
    line: 'Charged-particle optics: electrodes, ion traps, lenses and time of flight, solved and flown live.' },
  { id: 'jekcad', name: 'JEKcad', url: '/jek/tools/jekcad.html', tab: 'jekcad', does: 'Draw parts and assemblies in 3D, and make drawings from them.', icon: 'cube', about: '/jek/products/design-software/jekcad/', thing: 'part studio',
    line: 'Parametric CAD: sketches with constraints and dimensions, a feature list you can roll back, and solids made on OpenCascade, with STEP in and out.' },
];
/* the apps shown: an experimental one (exp) only to someone signed in who has switched it on (core/exp-list.js) */
export const appsShown = signedIn => APPS.filter(a => !a.exp || (signedIn && expHas(expRead(), a.exp)));
/* what an app's files are called: a coating, a part studio, a JEKray or JEKion bench */
export const thingOf = id => appOf(id).thing || 'bench';
/* the name on a bench's tag and a chip: a designer's short one */
export const shortOf = id => appOf(id).short || appOf(id).name;
/* a file in the folders (an .stl, a .zmx…): not an app's, opened by downloading it; listed with the projects */
export const FILE_APP = { id: 'file', name: 'Files', short: 'File', icon: 'file', thing: 'file' };
/* a Box saved from a JEKray bench (a .jekbox, the cloud's 'jekbox'): JEKray's, listed with the projects under its own
   tag; opened, JEKray puts it on a new bench */
export const BOX_APP = { id: 'jekbox', name: 'JEKray', short: 'Box', url: '/jek/tools/jekray.html', tab: 'jekray', icon: 'cube', thing: 'box' };
/* what the folders hold that is not an app's own project */
export const OTHER_KINDS = [BOX_APP, FILE_APP];
export const appOf = id => (id === 'file' ? FILE_APP : id === 'jekbox' ? BOX_APP : APPS.find(a => a.id === id) || APPS[0]);
/* an app opened at a hash (#cloud=<id>, #new…), in its own tab */
export function openApp(id, hash) {
  const a = appOf(id), w = window.open(a.url + (hash ? '#' + hash : a.into ? '#new=' + a.into : ''), a.tab);
  if (w) w.focus();
  return w;
}

/* a short line of help, its fuller explanation folded behind an ⓘ */
export function helpLine(short, long, cls) {
  const more = h('span', { class: 'rt-helpmore', hidden: '' }, ' ', ...(Array.isArray(long) ? long : [long]));
  const btn = h('button', { type: 'button', class: 'rt-helpbtn', 'aria-expanded': 'false', 'aria-label': 'More about this', title: 'More about this',
    onclick: () => { const open = more.hidden; more.hidden = !open; btn.setAttribute('aria-expanded', String(open)); } }, 'ⓘ');
  return h('p', { class: cls || 'rt-lsub' }, short, ' ', btn, more);
}
let toastTimer = null;
/* (action: { label, fn }, a button beside the note for as long as it shows, which is longer: an Undo; stay: how long it
   shows, in ms, or true until the next note) */
export function toast(msg, bad, action, stay) {
  const t = document.getElementById('homeToast');
  t.textContent = msg;
  if (action) t.append(' ', h('button', { type: 'button', class: 'rt-link', onclick: () => { t.classList.remove('show', 'act'); action.fn(); } }, action.label));
  t.classList.toggle('bad', !!bad);
  t.classList.toggle('act', !!action);
  t.classList.add('show');
  clearTimeout(toastTimer);
  if (stay !== true) toastTimer = setTimeout(() => t.classList.remove('show', 'act'), stay || (action ? 8000 : bad ? 5000 : 2500));
}

/* the icons (JEKray's menu icons, those used here) */
export const SPACE_ICONS = {
  cube: 'M8 1.5L14 5V11L8 14.5L2 11V5Z M8 8L14 5 M8 8V14.5 M8 8L2 5',
  folder: 'M1.5 3.5H6L7.5 5H14.5V13H1.5Z', recent: 'M8 1.5A6.5 6.5 0 1 1 7.99 1.5 M8 4.5V8L10.5 9.5',
  fork: 'M4.5 1.5A1.5 1.5 0 1 1 4.49 1.5 M11.5 1.5A1.5 1.5 0 1 1 11.49 1.5 M4.5 11.5A1.5 1.5 0 1 1 4.49 11.5 M4.5 4.5V11.5 M11.5 4.5V6A2 2 0 0 1 9.5 8H6.5A2 2 0 0 0 4.5 10',
  copy: 'M5 2.5H3.5V14.5H12.5V2.5H11 M5.5 1.5H10.5V3.5H5.5Z', list: 'M5.5 4H14 M5.5 8H14 M5.5 12H14 M2 4H2.5 M2 8H2.5 M2 12H2.5',
  grid: 'M2 2H7V7H2Z M9 2H14V7H9Z M2 9H7V14H2Z M9 9H14V14H9Z', trash: 'M2.5 4H13.5 M6 4V2.5H10V4 M3.5 4L4.5 14H11.5L12.5 4 M6.5 6.5V11.5 M9.5 6.5V11.5',
  bench: 'M1.5 3.5H14.5V12.5H1.5Z M4 6H4.1 M8 6H8.1 M12 6H12.1 M4 10H4.1 M8 10H8.1 M12 10H12.1', open: 'M1.5 4.5V13.5H13L14.5 7.5H4L2.5 13 M1.5 4.5V2.5H6L7.5 4H12.5V7.5',
  history: 'M8 2.5A5.5 5.5 0 1 1 2.6 7 M2.5 3V7H6.5 M8 5V8.5L10.5 10', rename: 'M10.5 2.5L13.5 5.5L5.5 13.5H2.5V10.5Z M9 4L12 7',
  move: 'M1.5 3.5H6L7.5 5H14.5V13H1.5Z M6 9H10.5 M8.5 7L10.5 9L8.5 11', restore: 'M3 8A5 5 0 1 0 4.5 4.4 M3 2V5H6',
  star: 'M8 1.5L9.9 5.6L14.3 6L11 9L12 13.5L8 11.2L4 13.5L5 9L1.7 6L6.1 5.6Z', link: 'M6.5 9.5L9.5 6.5 M7 4.5L8.5 3A2.5 2.5 0 0 1 13 6.5L11.5 8 M9 11.5L7.5 13A2.5 2.5 0 0 1 3 9.5L4.5 8',
  apps: 'M2.5 2.5H6.5V6.5H2.5Z M9.5 2.5H13.5V6.5H9.5Z M2.5 9.5H6.5V13.5H2.5Z M9.5 9.5H13.5V13.5H9.5Z', new: 'M4 1.5h5.5L12.5 4.5V14.5H4Z M9.5 1.5V4.5H12.5',
  user: 'M8 2A3 3 0 1 1 7.99 2 M2.5 14.5A5.5 5 0 0 1 13.5 14.5', users: 'M6 2.5A2.5 2.5 0 1 1 5.99 2.5 M1.5 13.5A4.5 4.5 0 0 1 10.5 13.5 M10.5 3A2.5 2.5 0 0 1 11 8 M11.5 9.5A4 4 0 0 1 14.5 13.5',
  signin: 'M9.5 2.5H13.5V13.5H9.5 M2 8H10 M7 5L10 8L7 11', signout: 'M6.5 2.5H2.5V13.5H6.5 M6 8H14 M11 5L14 8L11 11',
  card: 'M1.5 3.5H14.5V12.5H1.5Z M1.5 6.5H14.5 M4 10H7', sync: 'M13 6A5.2 5.2 0 0 0 3.4 4.6 M3 2V5H6 M3 10A5.2 5.2 0 0 0 12.6 11.4 M13 14V11H10',
  home: 'M2 7.5L8 2.5L14 7.5 M3.5 6.5V13.5H12.5V6.5 M6.5 13.5V9.5H9.5V13.5', check: 'M3 8.5L6.5 12L13 4.5',
  theme: 'M8 1.5A6.5 6.5 0 1 1 7.99 1.5 M8 1.5V14.5 M8 4H12.5 M8 7H14 M8 10H13.5', cloud: 'M4.5 12.5H12A2.75 2.75 0 0 0 12.2 7A4 4 0 0 0 4.4 6.6A3 3 0 0 0 4.5 12.5Z',
  menu: 'M2 4H14 M2 8H14 M2 12H14', close: 'M3.5 3.5L12.5 12.5 M12.5 3.5L3.5 12.5',
  file: 'M3.5 1.5H9.5L12.5 4.5V14.5H3.5Z M9.5 1.5V4.5H12.5', upload: 'M8 11V2.5 M4.5 6L8 2.5L11.5 6 M2.5 11V13.5H13.5V11', download: 'M8 2.5V11 M4.5 7.5L8 11L11.5 7.5 M2.5 11V13.5H13.5V11',
  back: 'M10 3L5 8L10 13', forward: 'M6 3L11 8L6 13', up: 'M8 13.5V3 M3.5 7.5L8 3L12.5 7.5', plus: 'M8 2.5V13.5 M2.5 8H13.5',
  cut: 'M4.2 10.2A1.9 1.9 0 1 1 4.19 10.2 M11.8 10.2A1.9 1.9 0 1 1 11.79 10.2 M5.2 10.6L11 1.8 M10.8 10.6L5 1.8', paste: 'M5.5 3H3.5V14.5H12.5V3H10.5 M5.5 1.5H10.5V4.5H5.5Z',
  dup: 'M5.5 5.5H14.5V14.5H5.5Z M10.5 5.5V1.5H1.5V10.5H5.5', sort: 'M4 2.5V13.5 M1.5 11L4 13.5L6.5 11 M8.5 3.5H14.5 M8.5 7.5H12.5 M8.5 11.5H10.5', side: 'M1.5 2.5H14.5V13.5H1.5Z M10 2.5V13.5',
  flask: 'M6 1.5H10 M6.5 1.5V6L2.5 13.5H13.5L9.5 6V1.5 M4.3 10H11.7', lens: 'M8 1.5Q11 8 8 14.5Q5 8 8 1.5Z M1 8H15', rf: 'M3 13L8 3L13 13 M5 9H11', coat: 'M2 4H14 M2 8H14 M2 12H14', ion: 'M8 1.5A6.5 6.5 0 1 1 7.99 1.5 M5 8H11 M8 5V11',
};
export function iconNode(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16'); svg.setAttribute('class', 'ic'); svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', SPACE_ICONS[name] || ''); svg.append(p);
  return svg;
}
/* the icons a menu's items name (data-icon), in front of each */
export function menuIcons(root) {
  for (const n of root.querySelectorAll('[data-icon]')) if (!n.querySelector(':scope > svg.ic')) n.prepend(iconNode(n.dataset.icon));
}

/* ---------- pop-up menus: [label, icon, fn, cls, more] items, 'sep', or an element ----------
   more: { key: 'Ctrl+V', shown at its right; checked: one of a set, and which; sub: () => items, a menu beside it (opened by the
   pointer, a press or the right arrow, closed by the left); why: greyed, and why } */
let popMenu = null;
export function closeMenu() {
  if (!popMenu) return;
  const { el, btn } = popMenu, had = el.contains(document.activeElement); popMenu = null;
  el.remove(); btn.setAttribute('aria-expanded', 'false');
  // (the keyboard is where it was: on the button, or the card the menu was of)
  if (had) { const card = btn.closest('.rt-hcard'); (card && card.querySelector('button.rt-hopen') || btn).focus({ preventScroll: true }); }
}
export const menuOpenFor = () => popMenu;
function menuItem(it) {
  if (it === 'sep') return h('div', { class: 'sep' });
  if (it instanceof Node) return it;
  const m = it[4] || {};
  const x = h('button', { type: 'button', role: m.checked === undefined ? 'menuitem' : 'menuitemradio', class: it[3] || null, 'aria-checked': m.checked === undefined ? null : String(m.checked),
    'aria-disabled': m.why ? 'true' : null, title: m.why || null, 'aria-haspopup': m.sub ? 'menu' : null, 'aria-expanded': m.sub ? 'false' : null,
    onclick: () => { if (m.sub) { openSub(x, m.sub, true); return; } closeMenu(); if (m.why) toast(it[0] + ': ' + m.why); else it[2](); } }, iconNode(m.checked ? 'check' : it[1]), it[0], m.key ? h('kbd', { 'aria-hidden': 'true' }, m.key) : null, m.sub ? h('span', { class: 'arrow', 'aria-hidden': 'true' }, '▸') : null);
  x.addEventListener('pointerenter', e => { if (e.pointerType !== 'mouse') return; if (m.sub) openSub(x, m.sub); else if (!x.closest('.rt-hsubmenu')) shutSub(); });
  x.addEventListener('keydown', e => { if (e.key === 'ArrowRight' && m.sub) { e.preventDefault(); e.stopPropagation(); openSub(x, m.sub, true); } });
  return x;
}
function shutSub() {
  const s = popMenu && popMenu.el.querySelector('.rt-hsubmenu');
  if (s) { s.of.setAttribute('aria-expanded', 'false'); s.remove(); }
}
function openSub(btn, items, go) {
  let el = popMenu.el.querySelector('.rt-hsubmenu');
  if (!el || el.of !== btn) {
    shutSub();
    el = h('div', { class: 'rt-hmenu rt-hsubmenu', role: 'menu' }, ...items().filter(Boolean).map(menuItem));
    el.of = btn; popMenu.el.append(el); btn.setAttribute('aria-expanded', 'true');
    const r = btn.getBoundingClientRect(), w = el.offsetWidth;
    el.style.left = Math.max(8, r.right + 2 + w <= innerWidth - 8 ? r.right + 2 : r.left - 2 - w) + 'px';
    el.style.top = Math.max(8, Math.min(r.top - 5, innerHeight - el.offsetHeight - 8)) + 'px';
  }
  if (go) { const b = el.querySelector('button'); if (b) b.focus(); }
}
/* (at: { x, y }, where it was asked for with the right button, rather than by its button) */
export function openMenu(btn, items, cls, at) {
  if (popMenu && popMenu.btn === btn && !at) { closeMenu(); return; }
  closeMenu();
  const el = h('div', { class: 'rt-hmenu' + (cls ? ' ' + cls : ''), role: 'menu' }, ...items.filter(Boolean).map(menuItem));
  document.getElementById('home').append(el);
  const r = btn.getBoundingClientRect(), w = el.offsetWidth, hh = el.offsetHeight;
  // under its button, or above it; a card's is clear of the whole card, so its name and picture stay in sight: under it,
  // above it, or else beside it
  const card = !at && btn.closest('.rt-hcard'), k = card ? card.getBoundingClientRect() : r, fitX = x => Math.max(8, Math.min(x, innerWidth - w - 8));
  let x = at ? fitX(at.x) : fitX(r.right - w), y = at ? Math.max(8, Math.min(at.y, innerHeight - hh - 8)) : k.bottom + 4;
  if (!at && y + hh > innerHeight - 8) {
    y = k.top - 4 - hh;
    if (y < 8) { y = Math.max(8, innerHeight - hh - 8); if (card) x = k.right + 4 + w <= innerWidth - 8 ? k.right + 4 : fitX(k.left - 4 - w); }
  }
  el.style.left = x + 'px'; el.style.top = y + 'px';
  btn.setAttribute('aria-expanded', 'true');
  popMenu = { el, btn };
  // the arrows go up and down it
  el.addEventListener('keydown', e => {
    const sub = e.target.closest('.rt-hsubmenu');
    if (e.key === 'ArrowLeft' && sub) { e.preventDefault(); const of = sub.of; of.focus(); shutSub(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const all = [...(sub || el).querySelectorAll('button, a')].filter(x => sub || !x.closest('.rt-hsubmenu')), i = all.indexOf(document.activeElement);
    if (all.length) { e.preventDefault(); all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus(); }
  });
  const first = el.querySelector('button, select, a'); if (first) first.focus();
}

/* ---------- the theme: JEKray's (kept as 'jekray-theme', so the hub and the apps look alike) ---------- */
const SPACE_THEME_KEY = 'jekray-theme';
export function spaceTheme() { try { const v = localStorage.getItem(SPACE_THEME_KEY); return v === 'light' || v === 'system' ? v : 'dark'; } catch (err) { return 'dark'; } }
export function themeApply() {
  const v = spaceTheme(), dark = v === 'dark' || (v === 'system' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.rtTheme = dark ? 'dark' : 'light';
}
export function setSpaceTheme(v) {
  try { if (v === 'dark') localStorage.removeItem(SPACE_THEME_KEY); else localStorage.setItem(SPACE_THEME_KEY, v); } catch (err) { /* this visit only */ }
  themeApply();
}
