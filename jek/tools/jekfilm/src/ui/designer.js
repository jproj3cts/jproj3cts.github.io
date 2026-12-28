import { h } from '../../../shared/ui/dom.js';
import { appHooks } from '../../../shared/core/app-hooks.js';
import { designPro, proMark } from '../../../shared/ui/pro.js';
import { track } from '../../../shared/io/usage.js';
import { COAT_MATERIALS, chosenLayer, coatPreset, filmLayerOf, hasFilm, publishedFor, layerAbsorbs, layerChoice, layerChoices, layerK, layerN, withFilms } from '../../../shared/core/coatings.js';
import { filmMatSource } from '../../../shared/core/film-index.js';
import { METAL_NAMES, metalCovers } from '../../../shared/core/metals.js';
import { coatNs, stackR } from '../../../shared/core/coatdesign.js';
import { bandAs, bandMean, bandWorst, filmMerit, judgedWorst, readCoat, reflectAt } from '../../../shared/core/film-band.js';
import {
  coatedAt, dsFix, indexNotes, layerMaterial, FILM_GLASSES, FILM_PRESETS, FILM_TARGETS, FILM_WITHIN, filmCurvesQ, filmPreset, filmSpec, newFilm, noFigures, normFilm, PRESET_TARGET, specKnown, subAbsorbed,
  subClear, subIndex, subNoIndex, subOutOfRange, subTransRange, thickFringes, V_ZERO, vCoatFor
} from '../../../shared/core/film.js';
import { CATALOG } from '../../../shared/core/glass-catalog.js';
import { catalogFind, catalogKey, catalogRange, rangeWords } from '../../../shared/core/glass-cat.js';
import { linePlotSvg, roundRange } from './plot.js';
import { searchRun } from '../page/film-search.js';
import { allLimits, andList, besideLimit, filmYieldOf, limitMet, makeLimits, rangeText, roundNear, roundWorse, runsKnown, runsShare, setLimit, specNum, suggestedLimits, surfaceT, takeLimits, unjudgedWords, wantSplit } from '../../../shared/core/film-make.js';
import { TOL_WITHIN } from '../../../shared/core/film-tol.js';
import { hushTyped, toast } from './bar.js';
import { endMoved, numBox, refusalsGone, takeTyped } from './num-box.js';
import { ownFilm } from './own-film.js';
import { stackField } from '../core/film-field.js';
import { aimCame, aimStays } from '../core/film-aim.js';
import { FILM_THIN, filmsFor } from '../core/film-opt.js';
import { FILM_LAYERS_MAX, insertLayer, moveLayers, ofMaterial, quarterOf, repeatLayers, rescaled } from '../core/layer-edit.js';
import { placeNow, placeSplit, placeStep } from '../../../shared/core/bench-place.js';

/* ==========================================================================
   The designer: the coating being worked on (film), its undo history, and the page drawn from it. What the stack is
   for, what it sits on and the light it is judged in (the settings card); the figures; the reflectance across the
   band and against the angle; the layers, with the optimiser. Every change goes through edit(fn): a step of undo, the
   page drawn again, and the change told to the files and the cloud (appHooks.filmChanged).
   ========================================================================== */
export let film = newFilm();
const filmPast = [], filmFuture = [];
const FILM_UNDO_MAX = 100;
const snap = () => JSON.stringify(film);
/* The limits set by hand (their values, their wavelengths, which are left out or asked for) are for the target they were set for: another target starts from its own automatic
   ones, and coming back to the first brings its own back. The file keeps those of the target it has; the others are kept
   here while the coating is on the page (limitsFor, by target), and go with the steps of Undo */
let limitsFor = {};
/* λ₀ moved under the layers: the λ₀ they were made for is kept with the coating (film.madeFor, nm: core/film.js) until the layers
   change or λ₀ is back, and told of under the settings with a button to rescale them, until that is pressed or put away
   (madeShown). It goes with the steps of Undo */
let madeShown = false;
const stepNow = () => placeStep(JSON.stringify({ ...film, limitsFor, madeShown }));
/* fn done to the coating, and what follows for the λ₀ its layers were made for */
function changeFilm(fn) {
  const stood = () => JSON.stringify(film.layers.map(L => [L.d, L.metal || L.mat || L.n])), at = film.spec.design, from = film.madeFor || at, was = stood();
  fn(film);
  film = normFilm(film);
  if (stood() !== was) { delete film.madeFor; madeShown = false; }
  else if (film.spec.design !== at) { film = normFilm({ ...film, madeFor: from }); madeShown = !!film.madeFor; }
}
function setTarget(f, target) {
  const { limits, bands, use } = f.make;
  limitsFor = { ...limitsFor, [f.spec.target]: { limits, bands, use } };
  f.make = { ...f.make, bands: undefined, use: undefined, limits: {}, ...limitsFor[target] }; f.spec.target = target;
}
function recordFilmStep(before) {
  filmPast.push(before);
  if (filmPast.length > FILM_UNDO_MAX) filmPast.shift();
  filmFuture.length = 0;
}
/* a coating put in place of the one here: opened, new, restored (fresh: its undo history starts again) */
export function setFilm(f, fresh) {
  enterTyped();
  offerGone();
  if (fresh) { filmPast.length = 0; filmFuture.length = 0; }
  else recordFilmStep(stepNow());
  limitsFor = {}; picked = null; madeShown = false; presetNote = []; refusalsGone();
  film = normFilm(f);
  workStale(true);
  render();
}
/* a change: undoable, drawn, kept */
export function edit(fn, quiet) {
  if (trying) { changeFilm(fn); return; }
  enterTyped();
  const before = snap(), step = stepNow(), n = film.layers.length, was = picked;
  changeFilm(fn);
  if (film.layers.length !== n) { refusalsGone(); if (picked === was) picked = null; }
  if (snap() === before) { render(); return; }
  presetNote = [];
  recordFilmStep(step);
  workStale();
  render();
  if (!quiet) appHooks.filmChanged();
}
/* (what a step brings back may be another coating, with its own cloud link: core/bench-place.js) */
function filmStep(from, onto, word) {
  enterTyped();
  if (!from.length) return;
  const text = snap(), name = film.name, s = placeSplit(from.pop());
  onto.push(stepNow());
  const d = JSON.parse(s.json); limitsFor = d.limitsFor || {}; madeShown = !!d.madeShown; picked = null; presetNote = []; refusalsGone();
  if (s.at !== placeNow()) offerGone();
  film = normFilm(d); workStale(s.at !== placeNow()); render();
  if (s.at === placeNow()) { const what = stepWords(JSON.parse(text), film); if (what) toast(word + ': ' + what); }
  appHooks.filmBack(s.at, text, name); appHooks.filmChanged();
}
/* what a step changed, in a word, where it is not in view: on another tab than the one shown (what is judged, on the left, is on them all) */
function stepWords(was, now) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), n = now.layers.length, out = [];
  if (filmTab !== 'design' && !same(was.layers, now.layers)) {
    const of = L => L.metal || L.mat || L.n, k = now.layers.flatMap((L, i) => (same(L, was.layers[i]) ? [] : [i + 1]));
    out.push(was.layers.length !== n ? n + (n === 1 ? ' layer' : ' layers') + ' now, not ' + was.layers.length : (k.length === 1 ? 'the ' + (same(of(now.layers[k[0] - 1]), of(was.layers[k[0] - 1])) ? 'thickness' : 'material') + ' of layer ' + k[0] : k.length + ' layers'));
  }
  if (filmTab !== 'tolerance' && !same(was.tol, now.tol)) out.push(was.tol.runs !== now.tol.runs ? now.tol.runs + ' runs' : 'σ of the tolerance, ' + specNum(now.tol.sigma) + (now.tol.kind === 'rel' ? '%' : ' nm'));
  if (filmTab !== 'make' && !same(was.make, now.make)) out.push(['limits', 'bands', 'use', 'splitTol'].some(k => !same(was.make[k], now.make[k])) ? 'the limits in Make it' : 'the checks in Make it');
  return out.join(', ');
}
export function undo() { filmStep(filmPast, filmFuture, 'Undone'); }
export function redo() { filmStep(filmFuture, filmPast, 'Redone'); }
/* a newer version from the cloud taken up: nothing to undo behind it */
export function forgetUndo() { const some = filmPast.length > 1; filmPast.length = 0; filmFuture.length = 0; render(); return some; }          // (more than the opening itself)
export const canUndo = () => filmPast.length > 0, canRedo = () => filmFuture.length > 0;

/* ---------- the controls ---------- */
const dsFmt = (v, p) => (isFinite(v) ? String(+(+v).toPrecision(p || 5)) : '—');
/* an angle as it was given (56.602°, not 56.6°), so two that differ are told apart */
const degText = v => dsFmt(v, 9) + '°';
const POL_WORDS = { avg: 'mean of s and p', s: 's', p: 'p' };
/* a number of the coating's: get() reads it, set(v) puts it in; o: unit, name (as it is said, the label's unless given),
   p (figures shown) or dp (decimals), within (what it can be), also (what may move with it: ui/num-box.js) */
function dsNum(get, set, label, o = {}) {
  return numBox({ value: o.dp !== undefined ? (+get()).toFixed(o.dp) : dsFmt(get(), o.p || 6), label, name: o.name || label.replace(/ \([^()]*\)$/, ''), unit: o.unit, within: o.within, now: get, also: o.also,
    take: v => edit(() => set(v)), refused: render });
}
function dsSelect(options, value, set, label) {
  // (an option with options of its own is a heading over them)
  const option = ([v, t]) => (Array.isArray(t) ? h('optgroup', { label: v }, ...t.map(option)) : h('option', { value: v, selected: String(v) === String(value) ? '' : null }, t));
  const s = h('select', { 'aria-label': label }, ...options.map(option));
  s.addEventListener('change', () => set(s.value));
  return s;
}
/* a short line of help, its fuller explanation folded behind an ⓘ */
let helpOpen = false;
function dsHelp(short, long) {
  const more = h('span', { class: 'rt-helpmore', hidden: helpOpen ? null : '' }, ' ', long);
  const btn = h('button', { type: 'button', class: 'rt-helpbtn', 'aria-expanded': String(helpOpen), 'aria-label': 'More about this', title: 'More about this',
    onclick: () => { helpOpen = more.hidden; more.hidden = !helpOpen; btn.setAttribute('aria-expanded', String(helpOpen)); } }, 'ⓘ');
  return h('p', { class: 'rt-lsub' }, short, ' ', btn, more);
}

/* ---------- the page: the design's properties, its results, its curves and its layers, each a table ---------- */
/* (up to some version of Chrome a box taken off the page while it is typed in reports its change there and then, in the
   middle of the page being drawn: what that asks to be drawn waits its turn. Drawn inside the first, it threw, and the
   edit was never kept: it was gone on a reload) */
let drawing = false, drawAgain = false;
export function render() {
  if (trying) return;
  if (drawing) { drawAgain = true; return; }
  if (pressed || leaving) { drawDue = true; return; }
  // (the keyboard's place put back once it is all drawn: a box that had it, drawn away, would report again)
  const keys = {};
  drawing = true; drawDue = false;
  try { do { drawAgain = false; drawPage(keys); } while (drawAgain); if (keys.spot) backTo(keys.body, keys.spot); if (goRow !== null) rowAt(goRow); } finally { drawing = false; goRow = null; }
}
/* When a drawing waits. A box typed in reports its change as it is left: by a press on a button, in the middle of the
   button's click, or by Tab, before the next box has the keyboard. Drawn there and then, the button would be gone before
   the click was made (it did nothing) and the keyboard's place lost. The change itself is made at once; the page is drawn
   when the press is over and its click delivered (pressed: what the mouse is down on), or once the keyboard has moved
   (leaving). A click's handler reads the coating as it is then (film), never what was so when its button was drawn. */
let pressed = null, leaving = false, drawDue = false, settled = null;
const drawIfDue = () => { if (drawDue) render(); };
const textBox = t => !!t && t.tagName === 'INPUT' && !['checkbox', 'radio', 'file'].includes(t.type);
/* words typed in a box of the page and not yet taken up (settled: the box whose words have been) */
export const halfTyped = t => textBox(t) && t !== settled && t.value !== t.defaultValue;
/* What is typed and not entered yet is entered, as it is when the box is left, before anything is made of the coating or
   put in its place: another coating or a change from elsewhere (a search's result, a file, an example), when the box
   would stand for another thing; Ctrl+S and every button pressed (a file, the cloud, the PDF, a link); and the page
   reloaded or closed. The substrate's search only when what it says is a glass. While someone may still be typing (the page
   hidden, a search ending) nothing is entered and no box is written in: filmWithTyped, boxLeft */
const ourBox = t => document.getElementById('filmBody').contains(t) || t.id === 'filmName';
export function enterTyped() {
  const t = document.activeElement;
  if (drawing || !halfTyped(t) || !ourBox(t) || (t.classList.contains('film-subsearch') && !catalogKey(t.value.trim()))) return;
  entered = null;
  t.dispatchEvent(new Event('change', { bubbles: true }));
  entered = { t, v: t.value };
}
/* the coating as it would be with what is half typed entered, for the browser to keep while the page is hidden; null when
   there is nothing half typed that is the coating's. The box's own handler is asked, on a copy */
let trying = false;
export function filmWithTyped() {
  const t = document.activeElement;
  if (drawing || !halfTyped(t) || !ourBox(t) || t.classList.contains('film-subsearch') || t.closest('#filmField')) return null;
  const was = film, text = t.value, sel = [t.selectionStart, t.selectionEnd];
  trying = true; hushTyped(true);
  try { film = JSON.parse(snap()); t.dispatchEvent(new Event('change')); return snap() === JSON.stringify(was) ? null : film; }
  finally { film = was; trying = false; hushTyped(false); if (t.value !== text) { t.value = text; t.setSelectionRange(...sel); } }
}
/* once no box of the coating's is being typed in: its words entered, or put back, and a moment gone by since the last key */
let keyAt = 0;
const typingNow = () => { const t = document.activeElement; return textBox(t) && ourBox(t) && (halfTyped(t) || (t !== settled && Date.now() - keyAt < 800)); };
async function boxLeft(over) { while (typingNow() && !over()) await new Promise(r => setTimeout(r, 60)); }
let entered = null;                                    // the box so entered: the browser's own report of the same words, as the box goes, is one too many
export function wireDrawing() {
  window.addEventListener('pagehide', enterTyped, true);
  const body = document.getElementById('filmBody'), undoBtn = document.getElementById('btnUndo'), let1 = () => { pressed = null; drawIfDue(); };
  window.addEventListener('mousedown', e => { pressed = e.target; }, true);
  // (over: the click's own handlers draw as they like; a list of choices opened by the press stays while it is open)
  window.addEventListener('click', e => { if (e.target !== document.activeElement) enterTyped(); if (!(drawDue && pressed && pressed.closest && pressed.closest('select'))) pressed = null; }, true);
  window.addEventListener('mouseup', () => setTimeout(() => { if (!(drawDue && pressed && pressed.closest && pressed.closest('select'))) let1(); }, 0), true);
  for (const t of ['dragend', 'blur']) window.addEventListener(t, e => { if (e.target === window || t === 'dragend') setTimeout(let1, 0); });
  window.addEventListener('keydown', e => {
    if (e.key === 'Enter' && body.contains(e.target)) settled = e.target;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') enterTyped();
    if (pressed && (e.ctrlKey || e.metaKey || e.key === 'Escape' || e.key === 'Tab')) pressed = null;
  }, true);
  window.addEventListener('input', e => { keyAt = Date.now(); if (settled === e.target) settled = null; if (entered && entered.t === e.target) entered = null; if (ourBox(e.target)) undoBtn.disabled = !canUndo() && !halfTyped(e.target); }, true);   // (there is something to undo: what is being typed)
  window.addEventListener('change', e => {
    if (trying) return;
    if (entered && entered.t === e.target && entered.v === e.target.value) { entered = null; e.stopImmediatePropagation(); return; }
    if (pressed === e.target) pressed = null;
    if (!textBox(e.target)) return;
    settled = e.target; leaving = true;
    setTimeout(() => { leaving = false; if (!pressed) drawIfDue(); }, 0);
  }, true);
  window.addEventListener('focusout', e => { undoBtn.disabled = !canUndo(); if (pressed === e.target && pressed.tagName === 'SELECT') setTimeout(let1, 0); }, true);
}
/* whether Ctrl+Z belongs to what is being typed there, and not to the coating */
export const typingIn = t => /^(INPUT|TEXTAREA|SELECT)$/.test((t || {}).tagName || '') && (!document.getElementById('filmBody').contains(t) || halfTyped(t));
/* the keyboard's place on the page: what has it, by its name and its turn among those of the same name, with the words
   half typed in it; and the same place found again once the page is drawn */
const spotName = n => n.tagName + '|' + (n.id || n.getAttribute('aria-label') || n.title || n.textContent);
const PLACES = 'button, input, select, a[href], [role=button]';
function spotOf(body) {
  const at = document.activeElement;
  if (!at || at === body || !body.contains(at)) return null;
  const name = spotName(at), i = [...body.querySelectorAll(PLACES)].filter(n => spotName(n) === name).indexOf(at);
  return { name, i, half: halfTyped(at) ? at.value : null, sel: textBox(at) ? [at.selectionStart, at.selectionEnd, at.selectionEnd - at.selectionStart >= at.value.length] : null };
}
function backTo(body, place) {
  const n = place && [...body.querySelectorAll(PLACES)].filter(x => spotName(x) === place.name)[place.i];
  if (!n || n.disabled) return;
  n.focus({ preventScroll: true });
  if (!place.sel) return;
  if (place.half !== null) {
    n.value = place.half;
    // (the browser reports no change for words put there by a script: left as they are, they are reported here)
    n.addEventListener('blur', () => { if (!drawing && halfTyped(n)) n.dispatchEvent(new Event('change', { bubbles: true })); }, { once: true });
  }
  if (place.sel[2]) n.select(); else n.setSelectionRange(place.sel[0], place.sel[1]);
}
function drawPage(keys) {
  const body = document.getElementById('filmBody');
  if (!body) return;
  if (!keys.body) { keys.body = body; keys.spot = spotOf(body); }
  const scroll = body.scrollTop, spec = filmSpec(film);
  // the tab shown: the design itself, its tolerancing, or what a maker needs (ui/make.js, through appHooks.filmMakeCards)
  const main = filmTab === 'tolerance' ? [tolCard(), fieldCard(spec)] : filmTab === 'make' ? appHooks.filmMakeCards(spec) : [plotsCard(), layersCard(spec)];
  body.replaceChildren(settingsCard(spec), h('div', { class: 'rt-lmain' }, ...main));
  for (const b of document.querySelectorAll('.film-tabs [role=tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === filmTab));
  body.scrollTop = scroll;
  const nm = document.getElementById('filmName');
  if (nm && !(document.activeElement === nm && halfTyped(nm))) { nm.defaultValue = film.name; if (nm.value !== film.name) nm.value = film.name; }
  for (const [id, can] of [['btnUndo', canUndo()], ['btnRedo', canRedo()]]) { const b = document.getElementById(id); if (b) b.disabled = !can; }
  document.title = film.name + ' | Coating designer';
}
/* a row of a property table: its name, its value (a control or a figure), its unit */
const propRow = (label, value, unit, cls) => h('tr', { class: cls || null }, h('th', { scope: 'row' }, label), h('td', null, value), h('td', { class: 'unit' }, unit || ''));
const section = (title, ...kids) => h('section', { class: 'film-sec rt-lcard', 'aria-label': title }, h('h2', null, title), ...kids);
/* the substrate: the list's glasses, the catalogue glass chosen (with its maker), the search of the makers' catalogues
   (a name typed, the glasses offered with their makers and the range each formula is fitted over), or an index */
let subSearching = false;
function substrateCell(S) {
  if (subSearching) {
    let dl = document.getElementById('filmGlasses');
    if (!dl) {
      dl = h('datalist', { id: 'filmGlasses' });
      for (const [k, maker] of catalogFind('')) { const r = catalogRange(k); dl.append(h('option', { value: k, label: maker + (r ? ', ' + rangeWords(r) : '') })); }
      document.body.append(dl);
    }
    const i = h('input', { type: 'text', list: 'filmGlasses', class: 'film-subsearch', 'aria-label': 'Search the glass catalogues', placeholder: 'A glass, e.g. S-LAH64', spellcheck: 'false', autocomplete: 'off' });
    let gone = false;
    const go = () => {
      if (gone) return;
      gone = true;
      const t = i.value.trim(), k = catalogKey(t);
      subSearching = false;
      if (k) edit(f => { f.spec.sub = { glass: k }; });
      else { if (t) toast('No glass called ' + t + ' in the makers\u2019 catalogues', true); render(); }
    };
    i.addEventListener('change', go);
    // (one of the glasses offered, clicked: the browser puts its whole name in at once, and reports no change until the box is left)
    i.addEventListener('input', e => { if ((!e.inputType || e.inputType === 'insertReplacementText') && catalogKey(i.value.trim())) go(); });
    i.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); subSearching = false; render(); } });
    setTimeout(() => i.focus(), 0);
    return i;
  }
  const cur = S.sub.glass && !FILM_GLASSES[S.sub.glass] && CATALOG[S.sub.glass] ? [['g:' + S.sub.glass, S.sub.glass + ' (' + CATALOG[S.sub.glass][0] + ')']] : [];
  const opts = [...cur, ...Object.keys(FILM_GLASSES).map(g => ['g:' + g, g]), ['search', 'Search the glass catalogues\u2026'], ['n', 'Index of my own']];
  return dsSelect(opts, S.sub.glass ? 'g:' + S.sub.glass : 'n', v => {
    if (v === 'search') { subSearching = true; render(); return; }
    edit(f => { f.spec.sub = v === 'n' ? { n: +subIndex(f.spec.sub, f.spec.design).toFixed(4) } : { glass: v.slice(2) }; });
  }, 'The substrate');
}
/* the reflectance needed, given with the target: the limit of Make it that stands for it, by its name there (shared/core/film-make.js). A
   splitter's is the reflectance wanted and the tolerance on it */
const FILM_NEED = { ar: [['max', 'R max']], hr: [['min', 'R min']], edge: [['refl', 'R min, reflected side'], ['pass', 'R max, passed side']], split: [] };
const needRow = ([key, label]) => propRow(h('span', { title: 'The reflectance needed. It is the limit of this name in Make it, and in the specification' }, ...signsKept(label + (/max/.test(label) ? ' \u2264' : ' \u2265'))), numBox({ value: film.make.limits[key] === undefined ? '' : String(film.make.limits[key]), placeholder: 'none given', label: label + ' needed (%)', name: label, unit: '%', cls: 'rt-lnum film-need', within: FILM_WITHIN.pct, none: 'none given',
  now: () => film.make.limits[key], emptied: () => 'none given now', refused: render, take: v => edit(f => setLimit(f.make, key, v)), empty: () => edit(f => setLimit(f.make, key, undefined)) }), '%');
/* words with each ≤ or ≥ kept on the line of the word before it and the figure after */
const signsKept = t => t.split(/(\S+ [≤≥](?: \S+)?)/).map((x, i) => (i % 2 ? h('span', { class: 'film-nowrap' }, x) : x));
/* an angle a figure is at: as it was given, where it is one of those, else to a hundredth of a degree */
const placeDeg = (d, spec) => { const g = [spec.theta0 || 0, spec.theta].find(x => Math.abs(x - d) < 1e-6); return g === undefined ? specNum(+d.toFixed(2)) + '°' : degText(g); };
/* the angles judged, in words, where there is more than one */
const angleSpan = spec => (spec.theta > (spec.theta0 || 0) ? ' and ' + specNum(spec.theta0 || 0) + '–' + degText(spec.theta) : '');
/* What the design comes to, plainly, under its plot: whether it meets each limit given, of R and of T, over which wavelengths and angles, and what it gives and
   where, those it misses first, then those it cannot be judged by, with why; where none is given, the reflectance furthest from the target. Rounded as Make it has them */
function verdict(spec, lims, q) {
  const at = w => specNum(+w.nm.toFixed(1)) + ' nm' + (spec.theta > (spec.theta0 || 0) ? ' and ' + placeDeg(w.deg, spec) : '');
  const rank = r => (r.ok ? 2 : r.why ? 1 : 0), one = r => ': ' + limitWords(r) + ' over ' + r.where;
  const says = lims.slice().sort((a, b) => rank(a) - rank(b)).map(r => (r.why ? h('p', { class: 'unjudged' }, h('b', null, 'Cannot be judged'), ...signsKept(one(r) + '. ' + r.why + '.')) : h('p', { class: r.ok ? 'ok' : 'miss' }, h('b', null, r.ok ? 'Met' : 'Not met'), ...signsKept(one(r) + angleSpan(spec) + '. The design gives ' + dsLim(r.design, r.op, r.value) + '%' + (r.at.nm === undefined ? spec.theta > (spec.theta0 || 0) ? ', at ' + placeDeg(r.at.deg, spec) + ', the worst angle' : '' : ', at ' + at(r.at)) + '.'))));
  if (!says.length && q === 'R') { const w = judgedWorst(film.layers, spec); if (w) says.push(h('p', null, w.what[0].toUpperCase() + w.what.slice(1) + ' over ' + rangeText([spec.lo, spec.hi]) + angleSpan(spec) + ': ' + dsLim(100 * w.v, w.op, limitOf(lims, 'R', w.op === 'le' ? 'max' : 'min')[1]) + '%, at ' + at(w) + '.')); }
  return says.length ? h('div', { class: 'film-verdict', id: 'filmVerdict' }, ...says) : null;
}
/* one end of the band, or of the angles, typed: keys and names both ends' */
const endBox = (i, keys, names, label, o) => dsNum(() => film.spec[keys[i]], v => { [film.spec[keys[0]], film.spec[keys[1]]] = endMoved(keys.map(k => film.spec[k]), i, v, o.within); }, label, { ...o, name: names[i], also: [{ name: names[1 - i], now: () => film.spec[keys[1 - i]] }] });
/* the angles judged, as the page has them: one ('one', which a file has as a band whose ends are the same), up to one, or a band. One turned
   into a band is its middle */
const anglesHow = s => (s.angles === 'band' ? s.theta > s.theta0 ? 'band' : 'one' : 'upto');
function setAngles(s, how) {
  if (how === 'band' && !(s.theta > 0)) { s.theta0 = 40; s.theta = 50; }
  else if (how === 'band' && anglesHow(s) === 'one') { s.theta0 = Math.max(0, s.theta - 5); s.theta = Math.min(89, s.theta + 5); }
  else if (how === 'one') s.theta0 = s.theta;
  s.angles = how === 'upto' ? 'upto' : 'band';
}
function settingsCard(spec) {
  const S = film.spec, tb = h('tbody'), how = anglesHow(S);
  tb.append(
    propRow('Target', dsSelect(Object.entries(FILM_TARGETS), S.target, v => edit(f => setTarget(f, v)), 'What the coating is for')),
    ...(S.target === 'split' ? [propRow('Reflectance wanted', dsNum(() => film.spec.R, v => wantSplit(film, v, film.make.splitTol), 'Reflectance wanted (%)', { unit: '%', within: FILM_WITHIN.pct }), '%')] : []),
    ...(S.target === 'edge' ? [propRow('Edge', dsNum(() => film.spec.edge, v => { film.spec.edge = v; }, 'Edge wavelength (nm)', { unit: 'nm', within: FILM_WITHIN.nm }), 'nm'),
      propRow('Passes', dsSelect([['below', 'Shorter λ'], ['above', 'Longer λ']], S.passBelow ? 'below' : 'above', v => edit(f => { f.spec.passBelow = v === 'below'; }), 'Which side passes'))] : []),
    ...FILM_NEED[S.target].map(needRow),
    propRow('Reference λ₀', dsNum(() => film.spec.design, v => { film.spec.design = v; }, 'Design wavelength (nm)', { unit: 'nm', within: FILM_WITHIN.nm, name: 'Reference λ₀' }), 'nm'),
    propRow('Band from', endBox(0, ['lo', 'hi'], ['Band from', 'Band to'], 'Band from (nm)', { unit: 'nm', within: FILM_WITHIN.nm }), 'nm'),
    propRow('Band to', endBox(1, ['lo', 'hi'], ['Band from', 'Band to'], 'Band to (nm)', { unit: 'nm', within: FILM_WITHIN.nm }), 'nm'),
    propRow('Angles', dsSelect([['one', 'One angle'], ['upto', 'Up to'], ['band', 'A band']], how, v => edit(f => setAngles(f.spec, v)), 'How the angles are judged')),
    ...(how === 'band' ? [propRow('Angles from', endBox(0, ['theta0', 'theta'], ['Angles from', 'Angles to'], 'Smallest angle of incidence (degrees)', { unit: '°', p: 9, within: FILM_WITHIN.deg }), '°'),
      propRow('Angles to', endBox(1, ['theta0', 'theta'], ['Angles from', 'Angles to'], 'Largest angle of incidence (degrees)', { unit: '°', p: 9, within: FILM_WITHIN.deg }), '°')]
      : [propRow(how === 'one' ? 'Angle' : 'Angles up to', dsNum(() => film.spec.theta, v => { film.spec.theta = v; if (film.spec.angles === 'band') film.spec.theta0 = v; }, how === 'one' ? 'Angle of incidence (degrees)' : 'Largest angle of incidence (degrees)', { unit: '°', p: 9, within: FILM_WITHIN.deg, name: how === 'one' ? 'Angle' : 'Angles up to' }), '°')]),
    propRow('Polarisation', dsSelect([['avg', 'Mean of s and p'], ['s', 's'], ['p', 'p']], S.pol, v => edit(f => { f.spec.pol = v; }), 'Polarisation judged')),
    propRow('Incident medium n', dsNum(() => film.spec.n0, v => { film.spec.n0 = v; }, 'Index of the medium the light comes from', { within: FILM_WITHIN.n, name: 'Incident medium n' }), ''),
    propRow('Substrate', substrateCell(S)),
    S.sub.glass ? propRow('Substrate n at λ₀', h('span', { class: 'mono' }, subClear(S.sub, S.design) ? dsFmt(spec.ns, 5) : '—'), '')
      : propRow('Substrate n', dsNum(() => film.spec.sub.n, v => { film.spec.sub = { n: v }; }, 'Substrate index', { within: FILM_WITHIN.n, name: 'Substrate n' }), ''));
  if (S.sub.glass) {
    const lost = subAbsorbed(S.sub, S.design), r = subTransRange(S.sub), row = propRow('Absorbed in 10 mm at λ₀', h('span', { class: 'mono' }, lost === null ? 'no data' : lost > 0 ? dsFmt(100 * lost, 3) : '0'), lost === null ? '' : '%');
    row.title = (lost !== null ? 'From its maker\u2019s internal transmission table.' : r ? 'Its maker\u2019s transmission table runs ' + rangeWords(r) + ', and λ₀ is outside it.' : 'Its maker\u2019s transmission table is not among the ones here.') + ' The coating\u2019s own figures are its face\u2019s alone, into the substrate, and do not count it.';
    tb.append(row);
  }
  const out = section('Design', h('table', { class: 'film-props' }, tb));
  const madeFor = madeShown && film.madeFor;
  // (no index to go by somewhere in the band or at λ₀: core/film.js specKnown)
  const none = noFigures(film, spec);
  if (none) out.append(h('p', { class: 'film-warn', id: 'filmNoIndex' }, none + (!subClear(S.sub, S.design) ? ': choose a design wavelength where it is, or another substrate.' : ': choose a band it covers, or another substrate.') + ' Until then no figures are given.'));
  const oor = subOutOfRange(S.sub, Math.min(S.lo, S.design), Math.max(S.hi, S.design));
  if (oor) {
    const off = subOutOfRange(S.sub, S.design, S.design) ? ['λ₀, ' + specNum(S.design) + ' nm,'] : [], band = subOutOfRange(S.sub, S.lo, S.hi);
    if (band) off.push('the band, ' + specNum(S.lo) + '\u2013' + specNum(S.hi) + ' nm,');
    out.append(h('p', { class: 'film-warn', id: 'filmBeyond' }, S.sub.glass + '\u2019s formula is fitted over ' + rangeWords(oor) + '. ' + off.join(' and ').replace(/^the/, 'The') + (off.length > 1 ? ' run' : band ? ' runs' : ' is') + ' beyond it, where its index is extrapolated.'));
  }
  const thick = thickFringes(film, spec);
  if (thick) out.append(h('p', { class: 'film-warn', id: 'filmThick' }, thick));
  // (what λ₀ moved has to say stands where the words on the merit do, in a place as tall: the boxes above stay where they are, FB-128)
  const made = madeFor ? h('p', { class: 'film-made', id: 'filmMadeFor' }, 'The layers were made for λ₀ = ' + specNum(madeFor) + ' nm. ',
    h('button', { type: 'button', class: 'rt-btn', title: 'Each thickness times ' + specNum(S.design) + '/' + specNum(madeFor) + ', and by how the layer\u2019s index differs between the two, so that it is as many waves thick as it was. Metals stay as they are',
      onclick: () => { const from = film.madeFor, to = film.spec.design; edit(f => { f.layers = rescaled(f.layers, from, to); }); toast('Each layer is as many waves thick at ' + specNum(to) + ' nm as it was at ' + specNum(from) + ' nm'); } }, 'Rescale them to ' + specNum(S.design) + ' nm'), ' ',
    h('button', { type: 'button', class: 'rt-btn quiet', onclick: () => { madeShown = false; render(); } }, 'Leave them')) : null;
  const off = S.design < S.lo || S.design > S.hi ? h('p', { class: 'rt-lsub', id: 'filmOffBand' }, 'λ₀, ' + specNum(S.design) + ' nm, is outside the band.') : null;
  out.append(h('div', { class: 'film-slot' }, made, off, made || off ? null : dsHelp('Merit: mean square of R against the target over the band and angles. Lower is better.',
    'An edge’s own wavelength ± 2% is left out, as no stack turns in no width. The stack is worked out with the thin-film model JEKray traces with, and the substrate’s index is taken at each wavelength, as the bench takes it: on a face of the same glass, with light from the air, a coating reflects and passes there what it does here.')));
  out.classList.add('rt-lcond');
  return out;
}
/* a reflectance as a percentage to three decimals, so a column's figures line up (very small ones as above) */
const dsR = v => dsFix(100 * v, 3);
/* A percentage as it is written everywhere on the page: a largest rounded up and a smallest down, a mean the way its limit goes (op; none: to the
   nearest), so that no figure reads better than it is, and one figure reads the same in Design, Tolerance, Make it and the specification;
   beside its limit never on the wrong side of it (film-make.js besideLimit) */
const dsLim = (v, op, limit) => { const round = op ? roundWorse : roundNear, b = besideLimit(v, op, limit, round); return dsFix(round(b.v, op, b.dp), b.dp); };
/* the limits of Make it by name, for a figure of that name */
const limitOf = (rows, q, key) => { rows = rows.filter(x => !x.own && !x.fixed); const r = rows.find(x => x.key === (q === 'T' ? 't' + key : key)) || (key === 'mean' ? null : rows.find(x => x.q === q && !/mean/.test(x.key) && x.op === (key === 'max' ? 'le' : 'ge'))); return r ? [r.op, r.value] : []; };
/* a small table under a plot: a heading row, figure rows, and a line of notes under it */
function miniTable(id, label, heads, rows, foot, lbl) {
  return h('div', { class: 'film-twrap film-perf' }, h('table', { class: 'film-results', id, 'aria-label': label },
    h('thead', null, h('tr', null, ...heads.map((t, k) => h('th', { scope: 'col', class: k ? 'n' : null }, t)))),
    h('tbody', null, ...rows.map(r => h('tr', null, h('th', { scope: 'row', class: lbl ? 'lbl' : null }, r[0]), ...r.slice(1).map(v => h('td', { class: 'n mono' }, v))))),
    foot ? h('tfoot', null, h('tr', null, h('td', { colspan: String(heads.length) }, foot))) : null));
}
/* what the plots show: reflectance R, transmittance T into the substrate, or the share absorbed A = 1 − R − T (kept in
   this browser, per viewer, not in the coating) */
const FILM_Q_KEY = 'jek-film-q', FILM_QS = { R: 'Reflectance', T: 'Transmittance', A: 'Absorbed' };
export let filmQ = (() => { try { const q = localStorage.getItem(FILM_Q_KEY); return FILM_QS[q] ? q : 'R'; } catch (err) { return 'R'; } })();
export function setFilmQ(q) {
  filmQ = FILM_QS[q] ? q : 'R';
  try { localStorage.setItem(FILM_Q_KEY, filmQ); } catch (err) { /* this visit only */ }
  render();
}
const cosOf = d => Math.cos(d * Math.PI / 180);
/* a quantity of a stack at nm and a cosine, for the polarisation judged */
function quantityOf(layers, spec, q) {
  const R = reflectAt(layers, spec), T = (nm, ci) => surfaceT(layers, spec, ci, nm);
  return q === 'R' ? R : q === 'T' ? T : (nm, ci) => { const a = 1 - R(nm, ci) - T(nm, ci); return a < 1e-9 ? 0 : a; };
}
/* how the plot over the band is looked at: s and p apart (kept in this browser), and a mirror's from nothing to 100% (until
   the page is left: it opens on the part its curve is in) */
const FILM_SP_KEY = 'jek-film-sp';
let bandSP = (() => { try { return localStorage.getItem(FILM_SP_KEY) === '1'; } catch (err) { return false; } })(), bandWhole = false;
/* the scale of a plot of percentages for the values in it: a curve all of it over 80% on its own part, up to 100 (cut); any
   other from nothing, or for T down from 100, unless it is all under 20, as a mirror's is */
function percentScale(vals, q, whole) {
  const lo = Math.min(100, ...vals), hi = Math.max(0, ...vals), cut = vals.length > 0 && lo >= 80;
  if (cut && whole) return { yr: [0, 100], cut };
  if (cut) return { yr: roundRange(100 - 1.25 * Math.max(0.004, 100 - lo), 100), cut };
  return { yr: q === 'T' && hi > 20 ? roundRange(Math.max(0, lo - 0.15 * (100 - lo)), 100) : roundRange(0, Math.min(100, Math.max(1e-3, 1.1 * hi))), cut };
}
function plotsCard() {
  const q = filmQ, C = filmCurvesQ(film, q), spec = C.spec, a0 = spec.theta0 || 0, deg = degText, Q = FILM_QS[q], known = specKnown(spec), pc = ys => ys.map(v => 100 * v);
  // over the band: at the smallest angle judged and at the largest, a colour for what it is of (s, p, or their mean), dashes for the larger angle
  const apart = bandSP && spec.theta > 0, series = [];
  for (const [d, ys, kind] of [[a0, C.R0], ...(C.Rt ? [[spec.theta, C.Rt, 'long']] : [])]) {
    if (!(d > 0)) series.push({ label: q + ', ' + deg(d), cls: 'mean', kind, xs: C.nms, ys: pc(ys) });
    else if (apart) for (const pol of ['s', 'p']) { const at = quantityOf(film.layers, { ...spec, pol }, q); series.push({ label: q + pol + ', ' + deg(d), cls: pol, kind, xs: C.nms, ys: C.nms.map(nm => 100 * at(nm, cosOf(d))) }); }
    else series.push({ label: spec.pol === 'avg' ? q + ', ' + deg(d) + ' (mean of s and p)' : q + spec.pol + ', ' + deg(d), cls: spec.pol === 'avg' ? 'mean' : spec.pol, kind, xs: C.nms, ys: pc(ys) });
  }
  // (past the band, on the way to the wavelengths of a limit of its own, nothing is judged, and nothing there sets the scale)
  const reading = known ? readCoat(film.layers, spec) : null, lims = known ? makeLimits(film, spec, film.make, reading) : [], judged = C.nms.map(nm => nm >= spec.lo && nm <= spec.hi || lims.some(r => !r.why && nm >= r.on[0] && nm <= r.on[1]));
  const curves = series.flatMap(s => s.ys.filter((y, i) => isFinite(y) && judged[i])), top = Math.max(0, ...curves);
  // the limits given on what is shown; the target where none is given
  const lines = lims.filter(r => r.q === q && !r.why);
  for (const r of lines) series.push({ label: r.label + (r.op === 'le' ? ' ≤ ' : ' ≥ ') + r.value + '%' + (r.own ? ', ' + r.where : ''), cls: 'tgt', kind: 'dash', xs: r.on, ys: [r.value, r.value] });
  if (C.want && !lines.length) series.push({ label: 'target', cls: 'tgt', kind: 'dash', xs: C.nms, ys: pc(C.want) });
  const S = percentScale([...curves, ...lines.map(r => r.value).filter(v => v >= 80 || v <= 5 * top)], q, bandWhole);
  // the bare surface at the smallest angle, where it is within reach of the curves; else said to be off the plot
  let also = null;
  if (q !== 'A' && known && film.layers.length) {
    const at = quantityOf([], spec, q), [from, to] = C.own || [spec.lo, spec.hi], xs = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => from + (to - from) * i / 10), ys = xs.map(nm => 100 * at(nm, cosOf(a0))), lo = Math.min(...ys), hi = Math.max(...ys), name = 'bare surface' + (spec.theta > a0 ? ', ' + deg(a0) : '');
    if (!S.cut && q === 'R' && hi <= 4 * top) S.yr = roundRange(0, Math.min(100, Math.max(S.yr[1], 1.05 * hi)));
    if (lo >= S.yr[0] && hi <= S.yr[1]) series.push({ label: name, cls: 'bare', kind: 'dot', xs, ys });
    else also = name + ': ' + +((lo + hi) / 2).toPrecision(2) + '%, off the plot';
  }
  // (the two plots, what the design comes to, and under it their tables)
  const a = h('div'), b = h('div'), wrap = h('div', { class: 'rt-lpair' }, a, b), fa = h('div'), fb = h('div');
  linePlotSvg(a, { id: 'band', label: Q + ' against wavelength', xTitle: 'Wavelength (nm)', yTitle: q + ' (%)', xName: 'nm', yUnit: '%', yr: S.yr, series, also: [C.own ? 'the band is between the upright dashes' : '', also].filter(Boolean).join('; '), marks: C.own ? [spec.lo, spec.hi] : [] });
  const angVals = pc([...C.A.s, ...C.A.p]).filter(isFinite);
  linePlotSvg(b, { id: 'angle', label: Q + ' against angle at ' + dsFmt(spec.design, 5) + ' nm', xTitle: 'Angle of incidence (°)', yTitle: q + ' (%)', xName: '°', yUnit: '%', xr: [0, 89], yr: q === 'A' ? roundRange(0, Math.min(100, Math.max(0.5, 1.1 * Math.max(0, ...angVals)))) : [0, 100],
    series: [{ label: q + 's', cls: 's', xs: C.A.degs, ys: pc(C.A.s) }, { label: q + 'p', cls: 'p', xs: C.A.degs, ys: pc(C.A.p) }] });
  // under the wavelength plot: the band's mean, largest and smallest at each angle drawn
  // (an edge's limits are each on a side, not on the band; a mean is rounded the way its limit goes whether that is in use or not, so that it reads the same with it and without)
  const own = spec.target === 'edge' ? [] : lims, way = known ? allLimits(film, spec, film.make, reading).find(r => r.key === (q === 'T' ? 'tmean' : 'mean') && r.q === q) : null;
  const stat = d => { if (!known) return [NaN, NaN, NaN].map(dsR); const b = bandAs(reading.at(d), q); return [[bandMean(b), way && way.op, limitOf(own, q, 'mean')[1]], [bandWorst(b, 'le').v, 'le', limitOf(own, q, 'max')[1]], [bandWorst(b, 'ge').v, 'ge', limitOf(own, q, 'min')[1]]].map(([v, op, limit]) => dsLim(100 * v, op, limit)); };
  const bandRows = [[deg(a0), ...stat(a0)], ...(C.Rt ? [[deg(spec.theta), ...stat(spec.theta)]] : [])];
  // the bare substrate as the coating is judged: at each of those angles, in the polarisation asked
  const bareAt = d => { const c = Math.cos(d * Math.PI / 180); return known ? q === 'T' ? surfaceT([], spec, c, spec.design) : stackR([], spec.n0, spec.ns, c, spec.design, spec.pol) : NaN; };
  const bare = [...new Set([a0, spec.theta])].map(d => dsR(bareAt(d)) + ' % at ' + deg(d)).join(', ');
  const comes = known ? verdict(spec, lims, q) : null;
  fa.append(miniTable('filmFigures', Q + ' over the band', ['Angle', q + ' mean (%)', q + ' max (%)', q + ' min (%)'], bandRows,
    'Merit ' + dsFix(known ? filmMerit(film.layers, spec) : NaN, 3) + (known ? ' (lower is better)' : '') + (q === 'T' ? ' · T is through this one face, into the substrate' : '')));
  // under the angle plot: s, p and their mean at λ₀, square on and at the angles judged
  const angs = [...new Set([0, a0, spec.theta])], ci = cosOf;
  const at = (d, pol) => {
    if (!known) return NaN;
    const R = stackR(film.layers, spec.n0, spec.ns, ci(d), spec.design, pol);
    if (q === 'R') return R;
    const T = surfaceT(film.layers, spec, ci(d), spec.design, pol);
    return q === 'T' ? T : 1 - R - T < 1e-9 ? 0 : 1 - R - T;
  };
  fb.append(miniTable('filmAngleFigures', Q + ' at the design wavelength', ['Angle', q + 's (%)', q + 'p (%)', q + ' mean (%)'],
    angs.map(d => [deg(d), dsR(at(d, 's')), dsR(at(d, 'p')), dsR(at(d, 'avg'))]), 'At λ₀ = ' + dsFmt(spec.design, 5) + ' nm' + (q === 'A' ? '' : ' · bare substrate, ' + POL_WORDS[spec.pol] + ': ' + bare)));
  // the switch: which quantity both plots and their tables show
  const sw = h('div', { class: 'film-qsw', role: 'radiogroup', 'aria-label': 'What the plots show' },
    ...Object.entries(FILM_QS).map(([k, t]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(k === q), class: k === q ? 'on' : null, 'data-q': k, onclick: () => setFilmQ(k) }, t)));
  // beside it, how the plot over the band is drawn: only where there is a choice
  const view = (label, title, on, set) => h('label', { class: 'film-chk', title }, h('input', { type: 'checkbox', checked: on ? '' : null, onchange: e => { set(e.target.checked); render(); } }), label);
  const out = section(Q, h('div', { class: 'film-qrow' }, sw,
    spec.theta > 0 ? view('s and p apart', 'Over the band, s and p each at its angle, in place of what is judged', bandSP, on => { bandSP = on; try { localStorage.setItem(FILM_SP_KEY, on ? '1' : '0'); } catch (err) { /* this visit only */ } }) : null,
    S.cut ? view('Whole scale, 0 to 100%', 'The plot over the band from nothing to 100%, not the part its curve is in', bandWhole, on => { bandWhole = on; }) : null), wrap, comes, h('div', { class: 'rt-lpair' }, fa, fb));
  if (q === 'A' && !film.layers.some(L => layerAbsorbs(L, spec.lo, spec.hi) || layerAbsorbs(L, spec.design, spec.design))) out.insertBefore(h('p', { class: 'rt-lsub' }, 'No metal in this stack, and its other layers have no absorption here, so nothing is absorbed.'), wrap);
  return out;
}
/* under the layers: whose indices they are, which are the same at every wavelength, and which films the band is beyond;
   and, where a fixed index is a film's of the list, the published one offered (a coating is never changed by itself) */
function indexLines(spec) {
  const X = indexNotes(film.layers, coatedAt(spec, undefined, makeLimits(film, spec, film.make))), can = film.layers.some(L => publishedFor(L, spec.design));
  return [...X.beyond.map(t => h('p', { class: 'film-warn film-beyond' }, t)),
    X.fixed ? h('p', { class: 'rt-lsub', id: 'filmFixed' }, X.fixed, can ? ' ' : null, can ? h('button', { class: 'film-tbtn', type: 'button', id: 'filmPublished', title: 'Each layer named after a film takes that film’s published n(λ), as thick in waves at λ₀ as it was',
      onclick: () => { edit(f => { f.layers = withFilms(f.layers, f.spec.design); }); toast('The layers have their films’ published n(λ) now, and the figures have changed. Undo brings the fixed indices back'); } }, 'Use the published n(λ)') : null) : null,
    X.sources.length ? dsHelp('Published n(λ) are of films as measured: your coater’s will differ.', X.sources.join(' ')) : null].filter(Boolean);
}
/* ---------- the layers, and the ones chosen in the table by their numbers (picked: { a, b }, the first and the last), which
   the line above it moves, repeats and puts others beside; each of those is one step of Undo ---------- */
let picked = null, repeatTimes = 2;
const pickedWords = p => (p.a === p.b ? 'Layer ' + (p.a + 1) : 'Layers ' + (p.a + 1) + '\u2013' + (p.b + 1));
function pickLayers(i, more) {
  const p = picked;
  picked = more && p ? { from: p.from, a: Math.min(p.from, i), b: Math.max(p.from, i) } : p && p.a === i && p.b === i ? null : { from: i, a: i, b: i };
  render();
}
/* (goRow: the layer whose number is to have the keyboard once the page is drawn) */
let goRow = null;
const rowAt = i => { const n = document.querySelector('#filmLayers [data-row="' + i + '"]'); if (n) n.focus({ preventScroll: true }); };
/* the layers put as made (what a change of core/layer-edit.js gives: { layers, a, b }), those chosen going with them */
function layersPut(made) {
  if (made.layers.length > FILM_LAYERS_MAX) { goRow = null; toast('That would be ' + made.layers.length + ' layers, and a coating holds ' + FILM_LAYERS_MAX, true); return; }
  edit(f => { f.layers = made.layers; picked = { from: made.a, a: made.a, b: made.b }; });
}
/* (the keyboard goes to the layer moved, but stays on the button pressed while that can still be pressed) */
const layersMove = to => { const m = moveLayers(film.layers, picked.a, picked.b, to), at = document.activeElement, way = at && at.closest && at.closest('#filmPick') ? at.textContent : ''; if (!(way === 'Move up' ? m.a > 0 : way === 'Move down' && m.b < film.layers.length - 1)) goRow = m.a; layersPut(m); };
const layersInsert = at => layersPut(insertLayer(film.layers, at, film.spec.design));
const canUp = () => picked && picked.a > 0, canDown = () => picked && picked.b < film.layers.length - 1;
/* the line above the table: what may be done with the layers chosen, or how to choose them */
function pickLine() {
  const line = h('div', { class: 'film-pick', id: 'filmPick', role: 'group', 'aria-label': 'The layers chosen' });
  if (!film.layers.length) return line;
  if (!picked) { line.append(h('span', { class: 'film-pickhow' }, 'Click a layer\u2019s number to move it, repeat it or put another beside it. Shift-click takes several.')); return line; }
  const btn = (label, title, fn, off) => h('button', { type: 'button', class: 'rt-btn', title, disabled: off ? '' : null, onclick: fn }, label);
  const times = numBox({ value: String(repeatTimes), label: 'Times in all', name: 'Times', whole: true, within: [2, FILM_LAYERS_MAX], now: () => repeatTimes, refused: render, take: v => { repeatTimes = v; render(); } });
  line.append(h('b', null, pickedWords(picked)),
    btn('Move up', 'Towards the light (Alt+\u2191)', () => layersMove(picked.a - 1), !canUp()), btn('Move down', 'Towards the substrate (Alt+\u2193)', () => layersMove(picked.b + 2), !canDown()),
    btn('Insert above', 'A quarter wave of a material that its neighbours are not', () => layersInsert(picked.a)), btn('Insert below', 'A quarter wave of a material that its neighbours are not', () => layersInsert(picked.b + 1)),
    h('span', { class: 'film-pickrep' }, btn('Repeat', 'These layers, so many times in all, one after another', () => { const p = picked, n = repeatTimes; layersPut(repeatLayers(film.layers, p.a, p.b, n)); }), '\u00d7', times));
  return line;
}
/* the keyboard, on a layer's number: the arrows go from one to the next, the choice with them (with Shift, taking them in; with Alt, moving the
   layers chosen), Delete takes out the one it is on, or all the chosen it is among, Escape lets them go */
function pickKeys(e) {
  const at = e.target.dataset && e.target.dataset.row;
  if (at === undefined) return;
  const i = +at, way = { ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (e.key === 'Enter' || e.key === ' ') pickLayers(i, e.shiftKey);
  else if (way && e.altKey) {
    if (!picked || i < picked.a || i > picked.b) picked = { from: i, a: i, b: i };
    if (way < 0 ? canUp() : canDown()) { layersMove(way < 0 ? picked.a - 1 : picked.b + 2); rowAt(i + way); goRow = null; } else { render(); rowAt(i); }
  } else if (way) {
    const j = Math.min(film.layers.length - 1, Math.max(0, i + way));
    if (e.shiftKey) { if (!picked) picked = { from: i, a: i, b: i }; pickLayers(j, true); }
    else if (picked) { picked = { from: j, a: j, b: j }; render(); }          // (the layer chosen is the one the arrows are on)
    rowAt(j);
  } else if (e.key === 'Delete') { const { a, b } = picked && i >= picked.a && i <= picked.b ? picked : { a: i, b: i }; edit(f => { f.layers.splice(a, b - a + 1); }); rowAt(Math.min(a, film.layers.length - 1)); }
  else if (e.key === 'Escape' && picked) { picked = null; render(); }
  else return;
  e.preventDefault(); e.stopPropagation();
}
/* a layer's number dragged to another place: a line shows where it will go */
function dragLayers(tb) {
  let on = null, to = -1;
  const mark = (row, cls) => { if (on) on.classList.remove('drop-above', 'drop-below'); on = row; if (row) row.classList.add(cls); };
  tb.addEventListener('dragstart', e => {
    const i = +e.target.dataset.row; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-layer', String(i));
    if (!picked || i < picked.a || i > picked.b) picked = { from: i, a: i, b: i };
  });
  tb.addEventListener('dragover', e => {
    const row = e.target.closest('tr[data-k]');
    if (!row || ![...e.dataTransfer.types].includes('text/x-layer')) return;
    e.preventDefault();
    const r = row.getBoundingClientRect(), below = e.clientY > r.top + r.height / 2;
    to = +row.dataset.k + (below ? 1 : 0); mark(row, below ? 'drop-below' : 'drop-above');
  });
  tb.addEventListener('drop', e => { if (!on || !picked) return; e.preventDefault(); e.stopPropagation(); mark(null); if (to < picked.a || to > picked.b + 1) layersMove(to); else render(); });
  tb.addEventListener('dragend', () => { mark(null); render(); });
}
/* what was given for the target the coating has: the reflectance wanted of a splitter, and the limits with a value or wavelengths of
   their own. In words; '' when nothing was */
function givenWords() {
  const spec = filmSpec(film), M = film.make, out = [];
  if (spec.target === 'split' && (spec.R !== 50 || M.splitTol !== 3)) out.push('the reflectance wanted, ' + specNum(spec.R) + '% ± ' + specNum(M.splitTol) + '%');
  for (const r of allLimits(film, spec, M)) {
    if (!r.auto) out.push(r.label + (r.op === 'le' ? ' ≤ ' : ' ≥ ') + r.value + '%' + (r.own ? ' over ' + r.where : ''));
    else if (r.own) out.push(r.label + ' over ' + r.where);
  }
  return out.join(', ');
}
/* a preset put in: its layers, and the target it is for. A target changed, and what that puts out of use of what was given, is said beside it, until the next
   change; so is a V-coat that cannot reach nothing */
let presetNote = [];
function putPreset(kind) {
  const was = film.spec, target = PRESET_TARGET[kind], given = target === was.target ? '' : givenWords(), notes = [];
  if (target !== was.target && !given) notes.push('This preset sets the target to ' + FILM_TARGETS[target] + '. It was ' + FILM_TARGETS[was.target] + '.');
  if (given) notes.push('This preset sets the target to ' + FILM_TARGETS[target] + ', so what you gave for ' + FILM_TARGETS[was.target] + ' is out of use: ' + given + '. Undo brings it back.');
  if (kind === 'bs5050' && target === was.target && was.R !== 50) notes.push('This preset sets the reflectance wanted to 50%. You had ' + specNum(was.R) + '%, and Undo brings it back.');
  edit(f => {
    if (PRESET_TARGET[kind] !== f.spec.target) setTarget(f, PRESET_TARGET[kind]);
    if (kind === 'bs5050') f.spec.R = 50;
    f.layers = withFilms(filmPreset(kind, f.spec.design, filmSpec(f)), f.spec.design);
  });
  const s = filmSpec(film), V = kind === 'vcoat' ? vCoatFor(s) : null;
  if (V && V.R > V_ZERO) notes.push('No two layers of SiO2 and Ta2O5 bring R to nothing here: at ' + specNum(s.design) + ' nm and ' + degText(V.deg) + (V.deg ? ', ' + POL_WORDS[s.pol] : '') + ', the least they reach is ' + dsFix(100 * V.R, 3) + '%.');
  if (notes.length) { presetNote = notes; render(); }
}
function layersCard(spec) {
  const layers = film.layers, S = film.spec;
  const tbl = h('table', { class: 'film-layers', id: 'filmLayers' }), tb = h('tbody', { onkeydown: pickKeys });
  dragLayers(tb);
  tbl.append(h('thead', null,
    h('tr', null, h('th', { class: 'n' }, 'Layer'), h('th', null, 'Material'), h('th', { class: 'n' }, 'n'), h('th', { class: 'n' }, 'Thickness (nm)'), h('th', { class: 'n' }, 'Quarter waves at λ₀'), h('th', { class: 'acts' }, h('span', { class: 'film-sr' }, 'Actions'))),
    h('tr', { class: 'film-medium' }, h('td', { class: 'n' }, '—'), h('td', null, 'Incident medium'), h('td', { class: 'n mono' }, (+S.n0).toFixed(3)), h('td', { class: 'n' }, '∞'), h('td'), h('td'))));
  let total = 0;
  layers.forEach((L, k) => {
    const nk = [layerN(L, spec.design), layerK(L, spec.design)], on = !!picked && k >= picked.a && k <= picked.b; total += L.d;
    // the material: a published film, a table or an index of one's own, or a metal (absorbing, its index from its measured table)
    const all = layerChoices(L, layers, spec.design), those = (is, cut) => all.filter(([v]) => is.test(v)).map(([v, t]) => [v, t.replace(cut, '')]), films = those(/^mat:/, ', published n(λ)');
    const opts = [...(films.length ? [['Published films, by wavelength', films]] : []), ['My own, by wavelength', [...those(/^own:/, ' n(λ)'), ['table', 'n(λ) table of my own…']]],
      ['Metals', Object.entries(METAL_NAMES).map(([m, nm]) => ['metal:' + m, nm + ' (' + m + ')'])], ['Fixed index, the same at every wavelength', [...those(/^[\d.]/, ''), ['custom', 'Index of my own…']]]];
    // (a quarter wave stays one, of whatever it is made; any other thickness stays as it is)
    const made = m => edit(f => { if (f.layers[k]) f.layers[k] = ofMaterial(f.layers[k], m, f.spec.design); });
    const mat = dsSelect(opts, layerChoice(L, layers), v => {
      if (v === 'custom') {
        const t = prompt('The layer’s index, the same at every wavelength', String(+layerN(L, spec.design).toFixed(4)));
        if (t === null) { render(); return; }
        takeTyped(t, { name: 'Layer ' + (k + 1) + ' index', within: FILM_WITHIN.n, now: () => film.layers[k].n, refused: render, take: n => made({ n }) });
      }
      else if (v === 'table') { render(); ownFilm(mat => made(filmLayerOf(mat, film.spec.design))); }
      else if (v.startsWith('metal:')) { const was = L.metal; made({ metal: v.slice(6) }); if (!was) toast('Layer ' + (k + 1) + ' is 100 nm of ' + METAL_NAMES[v.slice(6)].toLowerCase() + ' now'); }
      else made(chosenLayer(L, v, layers, spec.design));
    }, 'Layer ' + (k + 1) + ' material');
    const nCell = L.metal ? h('span', { title: 'n − ik at λ₀' + (metalCovers(L.metal, spec.design) ? '' : ': beyond its table, its nearest value') }, nk[0].toFixed(3) + ' − ' + nk[1].toFixed(3) + 'i') : h('span', { title: L.mat ? 'n at λ₀' + (nk[1] > 0 ? ', k ' + dsFmt(nk[1], 2) : '') + '. ' + filmMatSource(L.mat) : 'The same at every wavelength' }, nk[0].toFixed(3));
    const num = h('span', { role: 'button', tabindex: '0', class: 'film-num', draggable: 'true', 'data-row': String(k), 'aria-pressed': String(on), 'aria-label': 'Layer ' + (k + 1), title: 'Choose this layer (Shift: up to this one), or drag it to its place', onclick: e => pickLayers(k, e.shiftKey) }, String(k + 1));
    tb.append(h('tr', { class: [L.metal ? 'film-metal' : '', on ? 'on' : ''].join(' ').trim() || null, 'data-k': String(k) }, h('td', { class: 'n mono' }, num), h('td', null, mat), h('td', { class: 'n mono' }, nCell),
      h('td', { class: 'n' }, dsNum(() => film.layers[k].d, v => { film.layers[k].d = v; }, 'Layer ' + (k + 1) + ' thickness (nm)', { unit: 'nm', within: FILM_WITHIN.d, dp: 2 }), tooThin(L) ? h('span', { class: 'film-thin' }, 'too thin to make') : null),
      h('td', { class: 'n mono' }, L.metal ? '—' : dsNum(() => film.layers[k].d / quarterOf(film.layers[k], film.spec.design), v => { film.layers[k].d = v * quarterOf(film.layers[k], film.spec.design); }, 'Layer ' + (k + 1) + ' quarter waves', { within: L.metal ? [] : FILM_WITHIN.d.map(d => d / quarterOf(L, spec.design)), dp: 3 })),
      h('td', { class: 'acts' }, L.metal ? null : h('button', { class: 'film-tbtn', type: 'button', title: 'Make this layer a quarter wave at λ₀', onclick: () => edit(f => { f.layers[k].d = quarterOf(f.layers[k], f.spec.design); }) }, 'λ/4'),
        h('button', { class: 'film-tbtn', type: 'button', title: 'Remove layer ' + (k + 1), 'aria-label': 'Remove layer ' + (k + 1), onclick: () => edit(f => { f.layers.splice(k, 1); }) }, '✕'))));
  });
  if (!layers.length) tb.append(h('tr', null, h('td', { colspan: '6', class: 'film-empty' }, 'No layers: the bare substrate. Add one, or start from a preset.')));
  tbl.append(tb, h('tfoot', null,
    h('tr', { class: 'film-medium' }, h('td', { class: 'n' }, '—'), h('td', null, 'Substrate: ' + (S.sub.glass || 'index of my own')), h('td', { class: 'n mono' }, subClear(S.sub, S.design) ? spec.ns.toFixed(3) : '—'), h('td', { class: 'n' }, '∞'), h('td'), h('td')),
    h('tr', { class: 'film-total' }, h('td'), h('th', { scope: 'row' }, layers.length + (layers.length === 1 ? ' layer' : ' layers')), h('td'), h('td', { class: 'n mono' }, total.toFixed(2)), h('td'), h('td'))));
  const pre = dsSelect([['', 'Preset…'], ...FILM_PRESETS], '', v => { if (v) putPreset(v); }, 'A preset stack');
  // (the first to press, and the others beside it for when it is not enough, each with what it does in a few words)
  const more = (id, name, does, title) => proMark(h('button', { class: 'rt-btn quiet film-more', type: 'button', id, title }, h('b', null, name), h('small', null, does)), 'optimise a coating');
  const opt = proMark(h('button', { class: 'rt-btn primary', type: 'button', id: 'filmOptimise', title: 'Nelder–Mead on the thicknesses, from where they stand, against the target over the band and the angles' }, 'Optimise thicknesses'), 'optimise a coating');
  opt.addEventListener('click', () => pressWork(opt, 'optimise', optimiseNow));
  const starts = more('filmStarts', 'Search from several starts', 'Slower, for a better answer', 'Optimise thicknesses goes to the nearest best. This does the same and then tries again from other thicknesses, and keeps the best of them all. It takes ten times as long, or more');
  starts.addEventListener('click', () => pressWork(starts, 'starts', () => searchNow('starts')));
  const needle = more('filmNeedle', 'Add layers (needle)', 'Where a new layer helps', 'Needle optimisation: thin layers tried at every place in the stack, the best put in and the thicknesses settled, round by round');
  needle.addEventListener('click', () => pressWork(needle, 'needle', () => searchNow('needle')));
  const mats = more('filmMaterials', 'Choose materials\u2026', 'Another film for each layer', 'Asks which materials it may use; then each layer is tried as each of them, keeping its optical thickness, the best kept and the thicknesses settled');
  mats.addEventListener('click', () => pressWork(mats, 'materials', askMaterials));
  return workShown(section('Layers', pickLine(),
    h('div', { class: 'film-twrap' }, tbl),
    // what is done by hand, then the searches
    h('div', { class: 'film-tools' },
      h('button', { class: 'rt-btn', type: 'button', id: 'filmAddLayer', onclick: () => { if (film.layers.length < FILM_LAYERS_MAX) edit(f => { f.layers.push(...withFilms(coatPreset('mgf2', f.spec.design), f.spec.design)); }); else toast('A coating holds ' + FILM_LAYERS_MAX + ' layers, and this one has them all', true); } }, 'Add layer'),
      h('button', { class: 'rt-btn', type: 'button', onclick: () => edit(f => { for (const L of f.layers) if (!L.metal) L.d = quarterOf(L, f.spec.design); }) }, 'All quarter waves'), pre),
    presetNote.length ? h('p', { class: 'film-warn', id: 'filmPresetNote', role: 'status' }, presetNote.join(' ')) : null,
    h('div', { class: 'film-tools film-searches' }, opt, h('div', { class: 'film-mores', role: 'group', 'aria-label': 'Other searches' }, starts, needle, mats), workLine()), aimLine(), ...indexLines(spec)));
}
/* what the searches aim at, in a few words */
function aimLine() {
  // (with no figures at all none of them runs, and the page says why)
  const spec = filmSpec(film), rows = Object.keys(film.make.limits).length ? makeLimits(film, spec, film.make) : [], can = specKnown(spec) ? rows.filter(r => !r.why) : rows, n = can.length, not = n < rows.length ? unjudgedWords(rows) : '';
  return h('p', { class: 'rt-lsub film-aim', id: 'filmAim' }, (n ? 'They aim to meet ' + (n === 1 ? 'the limit' : 'the ' + n + ' limits') + ' you gave' + (not ? ' that can be judged' : '') + ', then for the lowest merit.'
    : 'They aim for the lowest merit, as ' + (not ? rows.length > 1 ? 'none of the limits you gave can be judged.' : 'the limit you gave cannot be judged.' : 'no limits are given.')) + (not ? ' ' + not + '.' : ''));
}
/* ---------- the field in the stack: an optional view, shut until asked for; how it is looked at is this browser's, not
   the coating's (nothing of it is saved in the file) ---------- */
const FIELD_KEY = 'jek-film-field';
const fieldView = (() => { try { return { pol: 's', ...JSON.parse(localStorage.getItem(FIELD_KEY) || '{}'), nm: null, deg: null }; } catch (err) { return { open: false, pol: 's', nm: null, deg: null }; } })();
const keepField = () => { try { localStorage.setItem(FIELD_KEY, JSON.stringify({ open: !!fieldView.open, pol: fieldView.pol })); } catch (err) { /* this visit only */ } };
/* a depth in the stack, in nm: to a tenth, or, nearer the surface than one, to two figures */
const depthText = z => (z && z < 0.1 ? specNum(+z.toPrecision(2)) : z.toFixed(1));
/* the field for the coating here, at the wavelength and angle chosen (λ₀ and the smallest angle judged unless set) */
export function filmField(f, o = {}) {
  const spec = filmSpec(f), nm = o.nm || spec.design, deg = o.deg !== undefined && o.deg !== null ? o.deg : spec.theta0 || 0, pol = o.pol || 's';
  const F = stackField(f.layers, spec.n0, coatNs(spec, nm), Math.cos(deg * Math.PI / 180), nm, pol);
  // each layer's peak, by its own points, and where it sits; the field at each interface, whose two sides (sides: [outer, inner]) differ for p at an
  // angle alone (jumps): the larger, but at the outer surface the layer's own. surface: just outside it
  const jumps = pol === 'p' && deg > 0, n = f.layers.length ? (F.z.length - 2 - F.at[0]) / f.layers.length : 0;
  const peaks = f.layers.map((L, j) => { let best = F.at[j]; for (let i = best; i < F.at[j] + n; i++) if (F.E2[i] > F.E2[best]) best = i; return { layer: j + 1, E2: F.E2[best], z: F.z[best] }; });
  return { ...F, nm, deg, pol, peaks, surface: F.sides[0][0], edges: F.sides.map((s, k) => (!jumps ? s[0] : k ? Math.max(...s) : s[1])), jumps };
}
function fieldCard(spec) {
  const toggle = h('button', { class: 'rt-btn', type: 'button', id: 'filmFieldShow', 'aria-expanded': String(!!fieldView.open),
    onclick: () => { fieldView.open = !fieldView.open; keepField(); render(); } }, fieldView.open ? 'Hide' : 'Show');
  const out = section('Field in the stack', h('div', { class: 'film-tools film-tolset' },
    h('span', { class: 'film-tolline' }, '|E|² through the layers, where laser damage starts'), toggle));
  out.id = 'filmField';
  if (!fieldView.open) return out;
  if (!film.layers.length) { out.append(h('p', { class: 'rt-lsub' }, 'No layers: add one to see the field in it.')); return out; }
  const F = filmField(film, fieldView), num = (key, within, label, unit) => numBox({ within, value: dsFmt(F[key], 5), label, name: label.replace(/ \(.*$/, ''), unit, now: () => (fieldView[key] === null ? F[key] : fieldView[key]), refused: render,
    take: v => { fieldView[key] = v; render(); } });
  out.querySelector('.film-tolline').replaceChildren('At', num('nm', FILM_WITHIN.nm, 'Wavelength for the field (nm)', 'nm'), 'nm,',
    num('deg', FILM_WITHIN.deg, 'Angle of incidence for the field (degrees)', '°'), '°,',
    dsSelect([['s', 's'], ['p', 'p']], F.pol, v => { fieldView.pol = v; keepField(); render(); }, 'Polarisation for the field'));
  if (!isFinite(F.surface)) { out.append(h('p', { class: 'rt-lsub' }, film.spec.sub.glass + ': ' + subNoIndex(film.spec.sub, F.nm) + ', so there is no field to show there.')); return out; }
  const pl = h('div'), top = Math.max(...F.E2);
  const mat = L => (L.metal ? METAL_NAMES[L.metal] || L.metal : layerMaterial(L.mat ? L : { n: +dsFmt(L.n, 4) }));
  // (each layer shaded by what it is of, the higher its index the darker, and named where there is room; the key names them all)
  const mats = [...new Map(film.layers.map(L => [mat(L), L.metal ? 1e3 : layerN(L, F.nm)])).entries()].sort((a, b) => a[1] - b[1]).map(q => q[0]), zone = L => 'z' + Math.min(5, mats.indexOf(mat(L)));
  const zones = [...film.layers.map((L, j) => ({ on: [F.bounds[j], F.bounds[j + 1]], cls: zone(L), label: mat(L) })), { on: [F.bounds[film.layers.length], F.z[F.z.length - 1]], cls: 'sub', label: 'substrate' }];
  linePlotSvg(pl, { id: 'field', H: 190, zones, roundX: true, label: '|E|² against depth at ' + dsFmt(F.nm, 5) + ' nm, ' + degText(F.deg) + ', ' + F.pol + ' (1 = the incident wave)',
    xTitle: 'Depth from the outer surface (nm)', yTitle: '|E|²', xName: 'nm', yUnit: '', yr: roundRange(0, Math.max(0.5, 1.05 * top), 0, Infinity), marks: F.bounds,
    series: [{ label: '|E|², ' + F.pol, cls: F.pol, xs: F.z, ys: F.E2 }] });
  const N = film.layers.length, hi = F.peaks.reduce((a, b) => (b.E2 > a.E2 ? b : a)), onto = F.bounds.findIndex(z => Math.abs(z - hi.z) < 1e-6), edge = F.edges.slice(0, F.jumps ? undefined : -1).reduce((a, v, k) => (v > a.v ? { v, k } : a), { v: -1, k: 0 });
  const layer = j => j + ' (' + mat(film.layers[j - 1]) + ')', between = k => (k === N ? 'layer ' + layer(N) + ' and the substrate' : 'layers ' + layer(k) + ' and ' + layer(k + 1));
  // (a peak on a boundary is in both of the layers that meet there)
  const two = k => (F.jumps ? F.sides[k].map(v => dsFix(v, 3)).join(' | ') : dsFix(F.edges[k], 3));
  const rows = [['Outer surface', two(0), '0.0'],
    ['Highest, ' + (F.jumps || onto < 0 ? 'in layer ' + layer(hi.layer) + (onto < 0 ? '' : onto === hi.layer ? ', at its inner side' : ', at its outer side') : onto ? 'between ' + between(onto) : 'at the outer surface'), dsFix(hi.E2, 3), depthText(hi.z)],
    ['Highest at an interface', dsFix(edge.v, 3), depthText(F.bounds[edge.k])],
    ...F.bounds.slice(1, -1).map((z, i) => ['Between ' + between(i + 1), two(i + 1), depthText(z)]),
    ['Into the substrate', dsFix(F.E2[F.E2.length - 1], 3), depthText(F.bounds[F.bounds.length - 1])]];
  out.append(h('div', { class: 'rt-lpair' }, miniTable('filmFieldTable', 'Field in the stack', ['Where', '|E|²', 'Depth (nm)'], rows, 'Dashed lines on the plot: the interfaces.' + (F.jumps ? ' There |E|² jumps for p at an angle: the outer side | the inner side.' : ''), true), pl));
  out.querySelector('.film-twrap').classList.add('film-long');
  return out;
}
/* ---------- the tabs: Design, Tolerance, Make it (kept in this browser, per viewer) ---------- */
const FILM_TAB_KEY = 'jek-film-tab';
export let filmTab = (() => { try { const t = localStorage.getItem(FILM_TAB_KEY); return ['design', 'tolerance', 'make'].includes(t) ? t : 'design'; } catch (err) { return 'design'; } })();
export function setFilmTab(t) {
  filmTab = ['design', 'tolerance', 'make'].includes(t) ? t : 'design';
  try { localStorage.setItem(FILM_TAB_KEY, filmTab); } catch (err) { /* this visit only */ }
  const body = document.getElementById('filmBody'); if (body) body.scrollTop = 0;
  render();
}
/* ---------- tolerancing: the coating as made, with each layer's thickness off by a normal error ---------- */
let filmTol = null;                                   // { key: the coating it was run on, result, vals: what each run gives for each limit of Make it }
const tolKey = () => JSON.stringify([film.spec, film.layers, film.tol, film.make.bands || null]);      // (each run was judged over the limits' own wavelengths)
const tolBut = () => JSON.stringify([film.spec, film.layers, film.tol]);
/* the tolerance run for the coating as it is now, if there is one */
export const filmTolResult = () => (filmTol && filmTol.key === tolKey() ? filmTol.result : null);
function tolCard() {
  const T = film.tol, res = filmTol && filmTol.key === tolKey() ? filmTol.result : null;
  const run = proMark(h('button', { class: 'rt-btn primary', type: 'button', id: 'filmTolRun', title: 'Monte Carlo: every layer’s thickness off by a normal error of this σ, run after run' }, 'Run'), 'tolerance a coating');
  run.addEventListener('click', () => pressWork(run, 'tolerance', tolNow));
  const out = workShown(section('Tolerance',
    h('div', { class: 'film-tools film-tolset' },
      h('span', { class: 'film-tolline' }, 'Each layer off by σ', dsNum(() => film.tol.sigma, v => { film.tol.sigma = v; }, 'Thickness error σ', { within: TOL_WITHIN.sigma, unit: T.kind === 'rel' ? '%' : 'nm', p: 4 }),
        dsSelect([['rel', '% of its thickness'], ['abs', 'nm']], T.kind, v => edit(f => { f.tol.kind = v; }), 'σ as a share or in nm'),
        'over', dsNum(() => film.tol.runs, v => { film.tol.runs = v; }, 'Runs', { within: TOL_WITHIN.runs, unit: 'runs', p: 4 }), 'runs'), run, workLine())));
  const sigma = 'σ is how far a layer is typically off: about two in three are within it, and one in twenty is off by more than twice as much. A run stands for one coating run, whose parts share its errors. ';
  // (the same coating run, but for its limits' wavelengths)
  if (!res && filmTol && filmTol.but === tolBut()) out.append(h('p', { class: 'film-warn', id: 'filmTolBands' }, 'The wavelengths of a limit have changed since the last run. Run again for the yield.'));
  if (!res) { out.append(h('p', { class: 'rt-lsub' }, sigma + 'Run to see how the coating fares as made: the spread of its reflectance and merit over the runs, and how many runs meet the limits set in Make it.')); return out; }
  // (each beside the limit of the same name in Make it, where there is one)
  const limits = Object.fromEntries(filmYieldResult().rows.filter(r => !r.own).map(r => [r.key, r.value]));
  const rows = res.rows.map(r => (r.key === 'merit' ? [r.label, dsFix(r.nominal, 3), dsFix(r.median, 3), dsFix(r.nine, 3)]
    : [r.label + ' (%)', dsLim(100 * r.nominal, r.op, limits[r.key]), dsLim(100 * r.median, r.op, limits[r.key]), dsLim(100 * r.nine, r.op, limits[r.key])]));
  const tbl = (h('div', { class: 'film-twrap film-perf' }, h('table', { class: 'film-results', id: 'filmTolTable', 'aria-label': 'Tolerance' },
    h('thead', null, h('tr', null, ...['', 'Nominal', 'Median', '9 runs in 10'].map((t, k) => h('th', { scope: 'col', class: k ? 'n' : null }, t)))),
    h('tbody', null, ...rows.map(r => h('tr', null, h('th', { scope: 'row', class: 'lbl' }, r[0]), ...r.slice(1).map(v => h('td', { class: 'n mono' }, v))))))));
  const pl = h('div');
  out.append(h('p', { class: 'rt-lsub' }, sigma + '9 runs in 10 do as well as the last column, or better.' + (filmSpec(film).theta > (filmSpec(film).theta0 || 0) ? ' The table is over all the angles judged, ' + (res.rows.some(r => r.key === 'mean') ? 'R mean at the worst of them, ' : '') + 'as Make it is; the plot is at ' + degText(filmSpec(film).theta0 || 0) + '.' : '')), h('div', { class: 'rt-lpair' }, tbl, pl));
  const a0 = filmSpec(film).theta0 || 0;
  linePlotSvg(pl, { id: 'tol', H: 190, label: 'Reflectance at ' + degText(a0) + ' over ' + res.tol.runs + ' runs, σ ' + res.tol.sigma + (res.tol.kind === 'rel' ? ' %' : ' nm'), xTitle: 'Wavelength (nm)', yTitle: 'R (%)', xName: 'nm', yUnit: '%',
    yr: percentScale([...res.p5, ...res.p95, ...res.line.R].map(v => 100 * v).filter(isFinite), 'R').yr,
    series: [{ label: 'nominal', cls: 'mean', xs: res.line.nms, ys: res.line.R.map(v => 100 * v) }, { label: 'median', cls: 'median', xs: res.nms, ys: res.p50.map(v => 100 * v) },
      { label: '5th and 95th percentiles: 9 runs in 10 are between them at each wavelength', cls: 'tgt', kind: 'dash', xs: res.nms, ys: res.p95.map(v => 100 * v) }, { label: '', cls: 'tgt', kind: 'dash', xs: res.nms, ys: res.p5.map(v => 100 * v) }] });
  const y = yieldPart(); if (y) out.append(y);
  return out;
}
/* the yield of the tolerance run: the runs that meet every limit given (worked out again when the limits change) */
let filmYieldMemo = null;
export function filmYieldResult() {
  const res = filmTolResult();
  if (!res) return null;
  const key = JSON.stringify(film.make);
  if (!filmYieldMemo || filmYieldMemo.res !== res || filmYieldMemo.key !== key) filmYieldMemo = { res, key, y: filmYieldOf(filmTol.vals, film, filmSpec(film), film.make) };
  return filmYieldMemo.y;
}
/* a limit in a few words; and the button that takes the suggested ones as one's own (rows) */
export const limitWords = r => r.label + (r.op === 'le' ? ' ≤ ' : ' ≥ ') + r.value + '%';
export const useThese = rows => h('button', { type: 'button', class: 'rt-btn', title: 'Take them as your own limits', onclick: () => edit(f => takeLimits(f.make, rows)) }, 'Use these limits');
/* the yield, the lower part of the Tolerance box (shown once there is a run) */
function yieldPart() {
  const Y = filmYieldResult();
  if (!Y) return null;
  const out = h('div', { class: 'film-part', role: 'group', 'aria-label': 'Yield', id: 'filmYield' }, h('h3', null, 'Yield'));
  if (!Y.rows.length) {
    const s = suggestedLimits(film, filmSpec(film), film.make);
    out.append(h('p', { class: 'film-yield', id: 'filmYieldNone' }, 'No limits are given, so there is nothing to judge the runs by.'), ...(s.length ? [h('p', { class: 'rt-lsub film-offer' }, ...signsKept('Suggested: ' + s.map(limitWords).join(', ') + '. '), useThese(s))] : []));
    return out;
  }
  const ops = { le: '≤ ', ge: '≥ ' }, can = Y.rows.filter(r => !r.why), missed = can.filter(r => !limitMet(r.nominal, r.op, r.value));
  const not = unjudgedWords(Y.rows), left = not ? h('p', { class: 'film-warn', id: 'filmYieldUnjudged' }, not + '.') : null;
  if (!can.length) { out.append(h('p', { class: 'film-yield', id: 'filmYieldNone' }, 'There is no yield to give: ' + (Y.rows.length > 1 ? 'none of the limits given can be judged.' : 'the limit given cannot be judged.')), left); return out; }
  out.append(...[h('p', { class: 'film-yield', id: 'filmYieldLine' }, h('strong', { class: 'mono' }, runsShare(Y.pass, Y.runs) + ' %'), ' of ' + Y.runs + ' runs meet every limit' + (not ? ' that can be judged' : '') + ' (' + Y.pass + ' of ' + Y.runs + ').'),
    h('p', { class: 'rt-lsub', id: 'filmYieldKnown' }, runsKnown(Y.pass, Y.runs) + (Y.runs < TOL_WITHIN.runs[1] ? ' More runs narrow that.' : '')),
    missed.length ? h('p', { class: 'film-warn', id: 'filmYieldDesign' }, 'The design itself, with no error in it, misses ' + andList(missed.map(r => r.label)) + '.') : null, left,
    h('div', { class: 'film-twrap film-perf' }, h('table', { class: 'film-results', id: 'filmYieldTable', 'aria-label': 'Yield' },
      h('thead', null, h('tr', null, ...['Limit (%)', 'Wavelengths', 'Required', 'Nominal', '9 runs in 10', 'Runs meeting it (%)'].map((t, k) => h('th', { scope: 'col', class: k > 1 ? 'n' : null }, t)))),
      h('tbody', null, ...Y.rows.map(r => h('tr', null, h('th', { scope: 'row', class: 'lbl' }, r.label), h('td', null, r.where),
        ...(r.why ? [ops[r.op] + r.value, '', '', 'cannot be judged'] : [ops[r.op] + r.value, dsLim(r.nominal, r.op, r.value), dsLim(r.p10, r.op, r.value), runsShare(r.pass, Y.runs)]).map(v => h('td', { class: 'n mono' }, v))))),
      h('tfoot', null, h('tr', null, h('td', { colspan: '6' }, 'The limits are those given in Make it.')))))].filter(Boolean));
  return out;
}
/* ---------- the work that takes its time: the three searches and the tolerance run ----------
   Each is gone through off the page's thread (page/film-search.js), one at a time whatever is drawn meanwhile (work). The
   button that started it becomes Stop once it has taken long enough to be seen (WORK_SIGN), with how far it has come
   beside it; the others wait. What it comes to is put in only on the coating it was started from: a change to the layers
   or to what they are judged by, or another coating put in its place (one the same in every layer too), ends it there and then, and the page says so (workNote, until
   the next is started). One that ends while a box is half typed waits for the box, and says what will come of it: put back, by Escape say, and
   the result goes in; a change entered, and the result is offered beside it, for the coating it was found for (offerWork). */
const WORK_SIGN = 400;
const WORKS = {
  optimise: { id: 'filmOptimise', name: 'Optimise thicknesses', tab: 'Design' }, starts: { id: 'filmStarts', name: 'Search from several starts', tab: 'Design' }, needle: { id: 'filmNeedle', name: 'Add layers', tab: 'Design' },
  materials: { id: 'filmMaterials', name: 'Choose materials', tab: 'Design' }, tolerance: { id: 'filmTolRun', name: 'The tolerance run', tab: 'Tolerance' },
};
let work = null, workNote = null;                      // work: { kind, key, run, words, shown, wide }
const workKey = kind => (kind === 'tolerance' ? tolKey() : JSON.stringify([film.spec, film.layers, film.make.limits, film.make.bands || null]));      // (a search aims at the limits given)
export const filmWork = () => (work ? { kind: work.kind, words: work.words, shown: work.shown } : null);
const workLine = () => h('span', { class: 'film-working', id: 'filmWorking' });
/* the buttons and the line beside them, in a card or on the page, as the work stands (drawn over, never the page again: a
   list may be open, or a box half typed) */
function workShown(root) {
  for (const [kind, W] of Object.entries(WORKS)) {
    const b = root.querySelector('#' + W.id), mine = !!work && work.kind === kind;
    if (!b) continue;
    b.disabled = !!work && !mine;
    if (!mine || !work.shown || b.dataset.stop) continue;
    b.dataset.stop = '1'; delete b.dataset.need;
    b.style.minWidth = work.wide + 'px'; b.textContent = 'Stop'; b.title = 'Stop: the coating stays as it is';
  }
  const line = root.querySelector('#filmWorking'), at = root.querySelector('#filmTolRun') ? 'Tolerance' : 'Design';
  if (!line) return root;
  const W = work && WORKS[work.kind];
  line.textContent = W ? (!work.shown ? '' : W.tab === at ? work.words || 'Working\u2026' : W.name + ', on the ' + W.tab + ' tab: ' + (work.words || 'working')) : workNote && workNote.tab === at ? workNote.text : '';
  if (!W && line.textContent && workNote.act) line.append(' ', h('button', { type: 'button', class: 'rt-link', id: 'filmPutResult', onclick: workNote.act.fn }, workNote.act.label));
  line.classList.toggle('film-warn', !W && !(workNote && workNote.act));
  return root;
}
/* its button (b): starts it, or, once it says Stop, stops it (a second press before then is one too many). One that said
   Stop as it was pressed starts nothing, though what it was to stop has ended meanwhile */
function pressWork(b, kind, start) {
  if (!work) { if (!b.dataset.stop) start(); }
  else if (work.kind === kind && work.shown) { filmStop(); toast(kind === 'tolerance' ? 'Stopped: nothing is kept of this run' : 'Stopped: the coating is as it was'); }
}
export function filmStop() {
  if (!work) return;
  const w = work; work = null;
  w.run.stop(); render();
}
/* (another coating is here: a result offered was for the one before) */
function offerGone() { if (workNote && workNote.act) workNote = { tab: workNote.tab, text: workNote.text.replace(/\.$/, ', and was not put in before another coating took its place.') }; }
/* (other: another coating has taken its place. What was started on the one before is not for it, the same layers or not) */
function workStale(other) {
  if (!work || (!other && workKey(work.kind) === work.key)) return;
  const w = work, W = WORKS[w.kind]; work = null;
  if (w.out && !other) { offerWork(w); return; }
  w.run.stop();
  workNote = { tab: W.tab, text: W.name + ' was stopped: the coating was changed while it ran, so nothing of it was put in.' };
  toast(workNote.text, true);
}
/* a result that waited for a box, and the box's change has come first: said, and still to be had. A search's layers go in on the settings they were
   found for, in place of the change, as one step of Undo; a tolerance run is the coating's it was of, there again when that is */
function offerWork(w) {
  const W = WORKS[w.kind], was = JSON.parse(w.of), o = w.out;
  if (w.kind === 'tolerance') { filmTol = { key: w.key, ...o }; workNote = { tab: W.tab, text: 'The tolerance run ended before your change, and is of the coating as it was: Undo brings both back, or run it again.' }; }
  else if (!(o.after < o.before)) workNote = { tab: W.tab, text: W.name + ' ended before your change, and had found nothing better.' };
  else {
    const merits = cameTo(o, was).replace(/^[ML]/, c => c.toLowerCase()) + leftOut(o, was);
    workNote = { tab: W.tab, text: W.name + ' ended before your change, for the coating as it was: ' + merits + '.', act: { label: 'Put it in instead of the change', fn: () => {
      workNote = null; edit(f => { f.spec = was.spec; f.layers = o.layers; f.make = { ...f.make, limits: was.make.limits, bands: was.make.bands }; }); toast(W.name + ' put in: ' + merits + '. Undo brings your change back');
    } } };
  }
  toast(workNote.text + (workNote.act ? ' It can still be put in, beside the buttons' : ''));
}
/* the work done on the coating as it is now, and what it comes to put in (land), if that is still the coating here: gives
   what it came to, or null when it was ended, or failed */
async function workOn(kind, land, opts) {
  const b = document.getElementById(WORKS[kind].id), w = work = { kind, key: workKey(kind), of: snap(), out: null, run: null, words: '', shown: false, wide: b ? b.offsetWidth : 0 };
  workNote = null;
  w.run = searchRun(kind, JSON.parse(snap()), words => { w.words = words; if (work === w && w.shown) workShown(document); }, opts);
  workShown(document);
  setTimeout(() => { if (work === w) { w.shown = true; workShown(document); } }, WORK_SIGN);
  let out = null, why = '';
  try { out = await w.run.result; } catch (err) { why = WORKS[kind].name + ' failed: ' + err.message; }
  // (a box half typed in: what it came to waits until that is entered or put back, and is put in if nothing changed, else offered)
  if (out && typingNow()) { w.out = out; w.words = 'Done: it goes in when you leave the box as it was (Escape). If you enter a change, it is offered beside it'; w.shown = true; workShown(document); await boxLeft(() => work !== w); }
  workStale();
  if (work !== w) return null;
  work = null;
  if (out) land(out); else toast(why, true);
  render();
  return out;
}
/* what a search came to on a coating (f), in words, with how many of its limits are met */
const foundRows = (o, f) => makeLimits({ ...f, layers: o.layers }, filmSpec(f), f.make), cameTo = (o, f) => aimCame(o, foundRows(o, f));
/* which limits it could not go by, for the end of those words; and that it found nothing it could do ('' when it did) */
const leftOut = (o, f) => { const not = unjudgedWords(foundRows(o, f)); return not ? '. ' + not : ''; }, staysAs = (o, f) => aimStays(o, foundRows(o, f));
/* a layer too thin to make, marked in its row; those a search has left are said with what it came to */
const tooThin = L => !L.metal && L.d < FILM_THIN;
const thinWords = layers => { const k = layers.flatMap((L, i) => (tooThin(L) ? [i + 1] : [])); return k.length ? '. Layer' + (k.length > 1 ? 's ' : ' ') + k.join(', ') + (k.length > 1 ? ' are' : ' is') + ' under ' + FILM_THIN + ' nm, too thin to make' : ''; };
/* the tolerance run, JEKrayPro's as tolerancing is in JEKray */
export async function tolNow() {
  if (work) return null;
  if (!film.layers.length) { toast('Add a layer first: there is nothing to tolerance', true); return null; }
  if (!specKnown(filmSpec(film))) { toast(noFigures(film, filmSpec(film)) + ': there is nothing to tolerance', true); return null; }
  if (!designPro('tolerance a coating')) return null;
  const o = await workOn('tolerance', r => { filmTol = { key: tolKey(), but: tolBut(), ...r }; track('tolerance', 'film-run'); });
  return o && o.result;
}
/* the searches beyond Optimise, JEKrayPro's as it is: the thicknesses from several starts, adding layers (needle) or choosing materials;
   what one comes to is one step of Undo */
export async function searchNow(kind, opts) {
  if (work) return null;
  if (!film.layers.some(L => !L.metal)) { toast('Add a dielectric layer first: there is nothing to search', true); return null; }
  if (!specKnown(filmSpec(film))) { toast(noFigures(film, filmSpec(film)) + ': there is nothing to search on', true); return null; }
  if (!designPro('optimise a coating')) return null;
  return workOn(kind, o => {
    if (o.after < o.before) edit(f => { f.layers = o.layers; });
    track('optimise', 'film-' + kind);
    const better = o.after < o.before, came = cameTo(o, film), stays = staysAs(o, film);
    toast((stays || (kind === 'needle' ? (better ? came + ', ' + o.layers.length + ' layers' : 'No layer added helps: this stack is as good as a needle can make it')
      : kind === 'starts' ? (!better ? 'Nothing better from ' + o.starts + ' starts: the coating stays as it was' : came + (o.from > 1 ? ', the best of ' + o.starts + ' starts' : ': of ' + o.starts + ' starts, the best was from where the thicknesses stood'))
        : better ? came + ', ' + (o.changed ? o.changed + (o.changed === 1 ? ' layer' : ' layers') + ' of another material' : 'the thicknesses alone') : 'No other material helps: these are the best of those ticked')) + (better ? thinWords(o.layers) : '') + leftOut(o, film), !better);
  }, opts);
}
/* Choose materials asks first which it may use: the list with ticks, kept in this browser by what is not ticked (so one new
   to the list starts ticked). "Mid index" is no material a coater has, and starts without */
const MATS_KEY = 'jek-film-mats';
const matsOff = () => { try { const v = JSON.parse(localStorage.getItem(MATS_KEY)); return new Set(Array.isArray(v) ? v : ['1.70']); } catch (err) { return new Set(['1.70']); } };
/* the list: the published films measured over all of the band, and the tables of one's own in the stack; for a coating of fixed
   indices, those of the list, as its search has always gone by */
function searchMats() {
  if (!hasFilm(film.layers)) return COAT_MATERIALS.map(([v, t]) => ({ key: v, text: t, m: +v }));
  const nm = film.spec.design, at = m => ' (' + layerN(m, nm).toFixed(2) + ' at λ₀)';
  const own = layerChoices({}, film.layers, nm).filter(([v]) => v.startsWith('own:')).map(([v]) => chosenLayer({ d: 0 }, v, film.layers, nm));
  return [...filmsFor(filmSpec(film)).map(m => ({ key: m.mat, text: m.mat + at(m), m })), ...own.map(m => ({ key: 'own:' + m.mat.name, text: m.mat.name + ', my own' + at(m), m }))];
}
function askMaterials() {
  // (nothing to search, or no plan for it: said before anything is asked)
  if (!film.layers.some(L => !L.metal) || !specKnown(filmSpec(film))) { searchNow('materials'); return; }
  if (!designPro('optimise a coating')) return;
  if (!searchMats().length) { toast('No published film is measured over all of this band: there is nothing to choose from', true); return; }
  let dlg = document.getElementById('filmMats');
  if (!dlg) { dlg = h('dialog', { class: 'rt-dialog', id: 'filmMats', 'aria-labelledby': 'filmMatsTitle' }); document.body.append(dlg); }
  const off = matsOff(), all = searchMats(), go = h('button', { class: 'rt-btn primary', type: 'button', id: 'filmMatsGo' }, 'Choose from these');
  const boxes = all.map(q => h('input', { type: 'checkbox', value: q.key, checked: off.has(q.key) ? null : '' })), any = () => { go.disabled = !boxes.some(b => b.checked); };
  for (const b of boxes) b.addEventListener('change', any);
  any();
  go.addEventListener('click', () => {
    const not = boxes.filter(b => !b.checked).map(b => b.value);
    // (what is not in this list, the fixed indices' or the films', stays as it was)
    try { localStorage.setItem(MATS_KEY, JSON.stringify([...[...off].filter(k => !all.some(q => q.key === k)), ...not])); } catch (err) { /* this visit only */ }
    dlg.close(); searchNow('materials', { materials: all.filter(q => !not.includes(q.key)).map(q => q.m) });
  });
  dlg.replaceChildren(h('h2', { id: 'filmMatsTitle' }, 'Which materials may it use?'),
    h('p', null, 'Each layer is tried as each of those ticked, and any layer may change. One stays as it is where none of them does better.'),
    h('div', { class: 'film-matlist' }, ...all.map((q, i) => h('label', null, boxes[i], ' ' + q.text))),
    h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => dlg.close() }, 'Cancel'), go));
  dlg.showModal();
}
/* the optimiser, JEKrayPro's: the thicknesses searched from where they stand */
export async function optimiseNow() {
  if (work) return null;
  if (!film.layers.length) { toast('Add a layer first: there is nothing to optimise', true); return null; }
  if (!specKnown(filmSpec(film))) { toast(noFigures(film, filmSpec(film)) + ': there is nothing to optimise on', true); return null; }
  if (!designPro('optimise a coating')) return null;
  return workOn('optimise', o => {
    edit(f => { f.layers = o.layers; });
    track('optimise', 'film-thicknesses');
    toast((staysAs(o, film) || cameTo(o, film)) + (Object.keys(film.make.limits).length ? ', in ' : ' in ') + o.evals + ' tries' + thinWords(o.layers) + leftOut(o, film));
  });
}
