import { h } from '../../../shared/ui/dom.js';
import { appHooks } from '../../../shared/core/app-hooks.js';
import { proMark } from '../../../shared/ui/pro.js';
import { FILM_TARGETS, filmSpec, noFigures, subLabelOf, subNoIndex } from '../../../shared/core/film.js';
import { MAKE_DURABILITY, drawingNote, limText, makeLimits, mediumText, noSide, runsShare, splitPols } from '../../../shared/core/film-make.js';
import { edit, film, filmYieldResult, render } from './designer.js';
import { numBox } from './num-box.js';
import { saveFilmSpec } from '../io/film-spec.js';

/* ==========================================================================
   Make it: what a coater needs, kept with the coating (make): the coating and the substrate it is on (nothing else of
   the part: that is the part's drawing's); the performance it is accepted against, reflectance and transmittance, each
   limit beside what the design gives (a limit the design misses shows); durability and how it is checked; the note for
   the part's drawing; then the coating specification (PDF, JEKrayPro's) and the design data.
   ========================================================================== */
const mkSec = (title, ...kids) => h('section', { class: 'film-sec rt-lcard', 'aria-label': title }, h('h2', null, title), ...kids);
/* a part of the one Make it box, under its own small heading */
const mkPart = (title, ...kids) => h('div', { class: 'film-part', role: 'group', 'aria-label': title }, h('h3', null, title), ...kids);
const mkRow = (label, value, unit) => h('tr', null, h('th', { scope: 'row' }, label), h('td', null, value), h('td', { class: 'unit' }, unit || ''));
/* a percentage kept with the coating (get(make), set(make, v)); its box emptied: set(make, undefined), back to what it is when it is not set */
const mkNum = (value, get, set, label) => numBox({ value, cls: 'film-mkin num', label, name: label.replace(/ \(%\)$/, ''), unit: '%', now: () => get(film.make), refused: render,
  take: v => edit(f => set(f.make, v)), empty: () => edit(f => set(f.make, undefined)) });
function mkSelect(options, value, set, label) {
  const s = h('select', { 'aria-label': label }, ...Object.entries(options).map(([v, t]) => h('option', { value: v, selected: v === value ? '' : null }, t)));
  s.addEventListener('change', () => edit(f => set(f.make, s.value)));
  return s;
}
export function makeCards(spec) {
  const M = film.make;
  const sub = h('table', { class: 'film-props film-mk' }, h('tbody', null,
    mkRow('Coating', h('span', null, FILM_TARGETS[spec.target] + ', ' + film.layers.length + (film.layers.length === 1 ? ' layer' : ' layers'))),
    mkRow('Substrate', h('span', null, subLabelOf(film.spec.sub) + (isFinite(spec.ns) ? ', n = ' + spec.ns.toFixed(4) + ' at ' + spec.design + ' nm' : ', ' + subNoIndex(film.spec.sub, spec.design)))),
    mkRow('Incident medium', h('span', { id: 'filmMedium' }, mediumText(spec.n0).replace(/^a/, 'A')))));
  const rows = makeLimits(film, spec, M);
  // (as made, by the tolerance run there is for it: beside what the design does)
  const Y = filmYieldResult(), asMade = r => { const y = Y && Y.rows.find(q => q.key === r.key); return y ? (r.ok ? ' in ' : ', met in ') + runsShare(y.pass, Y.runs) + '% of runs' : ''; };
  const lim = h('table', { class: 'film-results film-limits', id: 'filmLimits' },
    h('thead', null, h('tr', null, ...['Quantity', 'Band', 'Limit (%)', 'Design gives (%)', ''].map((t, k) => h('th', { scope: 'col', class: k >= 2 ? 'n' : null }, t)))),
    h('tbody', null, ...rows.map(r => h('tr', { class: r.ok ? null : 'film-miss' }, h('th', { scope: 'row', class: 'lbl' }, r.label), h('td', { class: 'film-band' }, r.where),
      h('td', { class: 'n' }, h('span', { class: 'film-op' }, r.op === 'le' ? '≤' : '≥'), mkNum(isFinite(r.value) ? r.value : '', m => m.limits[r.key], (m, v) => { if (v === undefined) delete m.limits[r.key]; else m.limits[r.key] = Math.min(100, Math.max(0, v)); }, r.label + ' limit (%)')),
      h('td', { class: 'n mono' }, limText(r.design, r.op, r.value)), h('td', { class: 'film-met' }, r.ok ? 'met' : isFinite(r.design) ? 'not met' : '—', r.ok || isFinite(r.design) ? h('span', { class: 'film-asmade' }, asMade(r)) : null)))));
  const angles = spec.theta > spec.theta0 ? spec.theta0 + '–' + spec.theta + '°' : spec.theta0 + '°';
  const perf = mkPart('Performance', h('p', { class: 'rt-lsub' }, 'One coated surface at ' + angles + ', ' + ({ avg: 'mean of s and p', s: 's', p: 'p' }[spec.pol]) + ': its reflectance R, and its transmittance T into the substrate. Each limit is the design’s value with a margin until you set it; empty its box to go back to that. What the design gives is over all the angles judged, rounded to the worse side.'), h('div', { class: 'film-twrap' }, lim), splitPols(film, spec) ? h('p', { class: 'rt-lsub', id: 'filmSplitPols' }, 'The limits are on the mean of s and p. The design reflects ' + splitPols(film, spec) + '.') : null, noSide(spec) ? h('p', { class: 'rt-lsub', id: 'filmNoSide' }, noSide(spec)) : null,
    spec.target === 'split' ? h('p', { class: 'rt-lsub' }, 'Splitter tolerance ± ', mkNum(M.splitTol, m => m.splitTol, (m, v) => { m.splitTol = v; delete m.limits.min; delete m.limits.max; }, 'Splitter tolerance (%)'), ' %') : null,
    h('button', { class: 'film-tbtn', type: 'button', onclick: () => edit(f => { f.make.limits = {}; }) }, 'Limits from the design again'));
  const dur = h('table', { class: 'film-props film-mk' }, h('tbody', null,
    mkRow('Durability', mkSelect(MAKE_DURABILITY, M.durability, (m, v) => { m.durability = v; }, 'Durability')),
    mkRow('Witness sample', h('label', { class: 'film-chk' }, h('input', { type: 'checkbox', checked: M.witness ? '' : null, onchange: e => edit(f => { f.make.witness = e.target.checked; }) }), ' measure it and send the curve'))));
  const pdf = proMark(h('button', { class: 'rt-btn primary', type: 'button', id: 'filmSpecPdf', title: 'The order and the design behind it, as a PDF to send to the maker' }, 'Coating specification (PDF)'), 'make a coating specification');
  pdf.addEventListener('click', () => saveFilmSpec());
  const none = noFigures(film, spec), misses = none ? 0 : rows.filter(r => !r.ok).length;
  const out = mkPart('Files for the maker',
    h('p', { class: 'rt-lsub' }, 'The specification is the coating and its substrate, the performance it is accepted against, durability and how it is checked, with the design (layers, curves, tolerance) from its second page. The data gives the design curves to compare the coater’s measurements with.'),
    none ? h('p', { class: 'film-warn', id: 'filmNoSpec' }, none + ': the design has no figures to judge the limits by, so there is no specification to send.') : null,
    misses ? h('p', { class: 'film-warn' }, misses === 1 ? 'The design misses one of the limits: change the design, or the limit, before sending it.' : 'The design misses ' + misses + ' of the limits: change the design, or the limits, before sending it.') : null,
    h('div', { class: 'film-tools' }, pdf, h('button', { class: 'rt-btn', type: 'button', onclick: () => document.getElementById('btnExportData').click() }, 'Design data…')));
  // the note for the part's optical drawing (ISO 10110-9's way of marking a coating), to copy
  const note = drawingNote(film, spec, M), pre = h('pre', { class: 'film-note', id: 'filmDrawingNote' }, note.join('\n'));
  const copy = h('button', { class: 'film-tbtn', type: 'button', id: 'filmNoteCopy', onclick: () => { navigator.clipboard.writeText(drawingNote(film, filmSpec(film), film.make).join('\n')).then(() => { document.getElementById('filmNoteCopy').textContent = 'Copied'; }, () => {}); } }, 'Copy');
  const draw = mkPart('Drawing note', h('p', { class: 'rt-lsub' }, 'The coating as the part’s optical drawing carries it, in the manner of ISO 10110-9: marked on its surface by λ in a circle, its requirements as ρ(λ) for reflectance and τ(λ) for transmittance. Check the layout against the standard itself before relying on it.'), pre, copy);
  return [mkSec('Make it', mkPart('Coating and substrate', sub), perf, mkPart('Durability and checks', dur), draw, out)];
}
export function wireMake() { appHooks.filmMakeCards = makeCards; }
