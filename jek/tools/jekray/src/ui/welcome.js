import { project, setFuture, setHistory } from '../state/project.js';
import { loadProject } from '../state/elements.js';
import { h } from '../../../shared/ui/dom.js';
import { API_BASE } from '../../../shared/io/account.js';
import { goal } from '../../../shared/io/usage.js';
import { benchOpened, benchOpening } from './opening.js';
import { nameInput, startNewBench } from './tours.js';
import { panelClosed, phoneSheet, renderPanel, setPanelClosed } from './panel.js';
import { requestRender } from './render.js';
import { benchNobodys } from '../io/autosave.js';
import { motionOn } from './motion.js';
import { playAll } from './sweeps.js';
import { V3D, noCard } from './view3d.js';

/* ==========================================================================
   The first visit: a bench at work, in 3D and moving (the example demos/laser-scanner.jekray), with one line under it in
   place of a box of instructions. It is a bench like any other, traced as it plays, and nobody's work: nothing of it is
   kept until something on it is changed. Closing the line, or going on from it, is what makes the next visit a plain one.
   ========================================================================== */
const WELCOMED = 'jek-raytracer-welcomed';
export function firstVisit() { try { return !localStorage.getItem(WELCOMED); } catch (err) { return false; } }
export function hideWelcome() {
  const w = document.getElementById('welcome');
  if (w) w.remove();
  try { localStorage.setItem(WELCOMED, '1'); } catch (err) { /* shown again next time: fine */ }
}
/* another bench on the page: the line about the first one goes with it (a visit that never had it is not counted as had) */
export function welcomeGone() { if (document.getElementById('welcome')) hideWelcome(); }
/* can the bench be shown in 3D here: with a graphics card to draw it (without one the browser draws it itself, some 10
   pictures a second, and every click waits), and without its download being unwelcome (a browser asked to save data).
   Where not, it plays in 2D, and 3D is a click away as on any bench */
function welcome3d() {
  if (navigator.connection && navigator.connection.saveData) return false;
  try {
    const c = document.createElement('canvas').getContext('webgl2'); if (!c) return false;
    const card = !noCard(c), gone = c.getExtension('WEBGL_lose_context'); if (gone) gone.loseContext();      // (asked, and let go)
    return card;
  } catch (err) { return false; }
}
export async function openWelcome() {
  const was = project;
  benchOpening('Laser scanner', true);
  const blank = project; let live = false;
  try {
    const res = await fetch('demos/laser-scanner.jekray'); if (!res.ok) throw new Error('not fetched');
    const data = await res.json();
    if (project !== blank) return;                         // (another bench opened meanwhile: that one stays)
    loadProject(data); setHistory([]); setFuture([]); nameInput.value = project.name; benchNobodys();
    live = true;
  } catch (err) { /* the bench that was here comes back: the first example, still */ }
  finally { benchOpened(); }
  if (!live && project !== was) return;
  const folded = !phoneSheet() && !panelClosed;
  if (folded) setPanelClosed(true);
  renderPanel(); requestRender();
  welcomeStrip(live);
  if (!live) return;
  // (it moves in 2D at once, while the 3D view is fetched; still for someone whose computer asks for less motion)
  if (motionOn()) playAll();
  if (welcome3d()) await V3D.api.set(true);
}
function welcomeStrip(live) {
  // (the window as it is now, not as it was when the page loaded: one that had no size yet passed for a phone's, and the panel stayed away)
  const own = () => { hideWelcome(); if (!phoneSheet()) setPanelClosed(false); startNewBench(); };
  const phone = phoneSheet(), mail = phone && h('button', { class: 'rt-link', type: 'button', onclick: () => { const f = remindForm(); mail.replaceWith(f); f.querySelector('input').focus(); } }, 'Email me a link for my computer');
  document.getElementById('stage').append(h('div', { class: 'rt-welcome rt-wstrip', id: 'welcome', role: 'note' },
    h('button', { class: 'rt-wx', type: 'button', title: 'Close', 'aria-label': 'Close the welcome note', onclick: hideWelcome }, '\u00d7'),
    h('p', null, h('b', null, live ? 'This laser scanner is live.' : 'This bench is live.'), ' ', h('span', null, 'Drag a part and the light follows.')),
    h('div', { class: 'rt-actions' },
      h('button', { class: 'rt-btn', type: 'button', onclick: () => openGallery() }, 'See more examples'),
      h('button', { class: 'rt-btn primary', type: 'button', onclick: own }, 'Start my own bench')),
    mail || null));
}
/* on a phone: the link emailed, to open on a computer later. The address goes to the API, which sends one fixed
   email and keeps no copy of it (jek-api src/remind.js) */
export function remindForm() {
  const input = h('input', { type: 'email', id: 'remindAddr', autocomplete: 'email', placeholder: 'you@example.com', spellcheck: 'false', 'aria-label': 'Your email address' });
  const btn = h('button', { class: 'rt-btn primary', type: 'submit' }, 'Send');
  const say = h('p', { class: 'rt-wsay', hidden: '', role: 'status' });
  const form = h('form', { class: 'rt-remind' }, h('label', { for: 'remindAddr' }, 'Email me a link for my computer'), h('div', null, input, btn), say);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const v = input.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { say.textContent = 'That does not look like an email address.'; say.hidden = false; input.focus(); return; }
    btn.disabled = true; say.hidden = true;
    try {
      const res = await fetch(API_BASE + '/v1/remind', { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: v }) });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body && body.error && body.error.message || 'It could not be sent just now.');
      goal('remind');
      form.replaceChildren(h('p', { class: 'rt-wsay', role: 'status' }, 'Sent: open it on your computer. We keep no copy of your address.'));
    } catch (err) { say.textContent = err.message; say.hidden = false; btn.disabled = false; }
  });
  return form;
}
