import { appHooks } from '../core/app-hooks.js';
import { savedWords } from './cloud-save.js';
import { h } from '../ui/dom.js';
import { keepHere } from '../ui/pro.js';

/* ==========================================================================
   Whether the work is saved, in words, beside the document's name in every app's bar. The words are savedWords'
   (io/cloud-save.js), from the saver's own state and the account, and are said alike by the File menu's line (#status) and
   Save's dot. The line has one width whatever it says, so nothing in the bar moves as it changes; where the bar has no room
   for it beside the name it is a word or two, and where there is none for those a mark, with the words in its title.
   ========================================================================== */
const SAVED_MARKS = {
  saved: 'M4.5 12.5h7a2.5 2.5 0 0 0 .3-5A4 4 0 0 0 4.2 7a2.8 2.8 0 0 0 .3 5.5zM5.8 9l1.6 1.6L10.4 7.4',
  saving: 'M4.5 12.5h7a2.5 2.5 0 0 0 .3-5A4 4 0 0 0 4.2 7a2.8 2.8 0 0 0 .3 5.5zM8 11V7.2M6.4 8.7L8 7.1l1.6 1.6',
  dirty: 'M4.5 12.5h7a2.5 2.5 0 0 0 .3-5A4 4 0 0 0 4.2 7a2.8 2.8 0 0 0 .3 5.5zM6 9.6h.01M8 9.6h.01M10 9.6h.01',
  offline: 'M4.5 12.5h7a2.5 2.5 0 0 0 .3-5A4 4 0 0 0 4.2 7a2.8 2.8 0 0 0 .3 5.5zM2.5 2.5l11 11',
  here: 'M2.5 3.5h11v7.5h-11zM5.5 13.5h5M8 11v2.5',
  view: 'M1.8 8S4 4 8 4s6.2 4 6.2 4S12 12 8 12 1.8 8 1.8 8zM8 6.3a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4z',
  other: 'M8 3a2.4 2.4 0 1 0 0 4.8A2.4 2.4 0 0 0 8 3zM3.2 13c.4-2.4 2.4-3.6 4.8-3.6s4.4 1.2 4.8 3.6',
};
const savedLine = { el: null, words: null, mark: null, app: null, key: '', full: null, name: null };
/* app: { saver, viewer(link) (io/account.js viewsOnly), name(), room() (false while the browser would not take the last autosave), toCloud() (whether Save goes to
   the cloud), dotInTip (JEKcad's), title: the app's name, after the document's in the browser's tab (or none: the app writes its own) } */
export function wireSavedLine(app) {
  savedLine.app = app;
  savedLine.el = document.getElementById('savedLine');
  if (!savedLine.el) return;
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16'); svg.setAttribute('aria-hidden', 'true'); svg.append(path);
  savedLine.mark = path; savedLine.words = h('span', { class: 'w' });
  savedLine.el.replaceChildren(svg, savedLine.words);
  savedShown();
  // (the account, the connection and other people's leases change without a word to anyone)
  setInterval(() => { if (document.visibilityState !== 'hidden') savedShown(); }, 1000);
  for (const t of ['online', 'offline', 'focus']) window.addEventListener(t, savedShown);
  if (typeof ResizeObserver === 'function') { const bar = savedBar(), ro = new ResizeObserver(savedFit); if (bar) for (const n of [bar, ...bar.children, ...bar.querySelectorAll('input[type="text"]')]) if (!n.contains(savedLine.el) || n === bar) ro.observe(n); }      // (the name too: a longer one in the same frame, before the bar is drawn)
  window.addEventListener('resize', savedFit);
}
/* what is said now */
export function savedNow() {
  const A = savedLine.app, s = A.saver.state();
  if (appHooks.account().away) s.offline = true;            // (the account cannot be reached: nothing is sent until it is, io/account.js)
  return savedWords(Object.assign(s, { name: A.name(), viewer: A.viewer(s.link), unkept: !keepHere() && appHooks.account().on ? 'out' : A.room() ? '' : 'room' }));
}
export function savedShown() {
  const L = savedLine;
  if (!L.app || !L.el) return;
  const w = savedNow(), dot = document.getElementById('saveDot'), menu = document.getElementById('status');
  if (L.key !== w.key) { L.key = w.key; L.el.dataset.saved = w.key; L.mark.setAttribute('d', SAVED_MARKS[w.key] || SAVED_MARKS.offline); }
  if (L.words.textContent !== w.text) L.words.textContent = w.text;
  if (L.el.dataset.brief !== w.brief) L.el.dataset.brief = w.brief;
  if (L.el.title !== w.tip) L.el.title = w.tip;
  if (menu && menu.textContent !== w.tip) menu.textContent = w.tip;
  const tip = L.app.toCloud() || (L.app.saver.state().link) ? w.tip : 'Changed since it was opened or saved as a file. ' + w.tip;
  if (dot && dot.title !== tip) dot.title = tip;
  // (an app whose Save says in its own tip what its dot means)
  const save = L.app.dotInTip && document.getElementById('btnSave');
  if (save) { const base = save.dataset.needTitle || (save.dataset.needTitle = save.title), t = base + (dot && !dot.hidden ? '. The dot: ' + tip[0].toLowerCase() + tip.slice(1) : ''); if (save.title !== t) save.title = t; }
  if (L.app.title) { const t = (L.app.name() || 'Untitled') + ' | ' + L.app.title; if (document.title !== t) document.title = t; }
  const name = L.app.name();
  if (L.full !== L.el.parentNode || L.name !== name) { L.name = name; savedFit(); }                                    // (a designer's head, made again)
}
const savedBar = () => savedLine.el.closest('.rt-bar, .rt-lhead');
/* the words, where they cost the bar nothing: no other row, nothing pushed out of it, the name as wide as without them */
export function savedFit() {
  const el = savedLine.el, bar = el && savedBar();
  if (!bar) return;
  savedLine.full = el.parentNode;
  const name = bar.querySelector('input[type="text"]'), at = () => [bar.offsetHeight, name ? name.offsetWidth : 0, bar.scrollWidth - bar.clientWidth, name ? name.offsetTop : 0];
  el.classList.remove('mid'); el.classList.add('short'); const a = at();
  const right = el.parentNode.nextElementSibling && el.closest('.rt-file') ? el.parentNode.nextElementSibling.getBoundingClientRect().left : Infinity;
  const costs = () => { const b = at(); return b[0] > a[0] || b[1] < a[1] || b[2] > a[2] || b[3] !== a[3] || el.getBoundingClientRect().right > right - 6; };
  el.classList.remove('short');
  if (!costs()) return;
  el.classList.add('mid');
  if (costs()) { el.classList.remove('mid'); el.classList.add('short'); }
}
