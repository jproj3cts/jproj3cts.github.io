import { h } from '../../../shared/ui/dom.js';
import { appHooks } from '../../../shared/core/app-hooks.js';
import { proMark } from '../../../shared/ui/pro.js';
import { FILM_TARGETS, FILM_WITHIN, filmSpec, noFigures, subLabelOf, subNoIndex } from '../../../shared/core/film.js';
import { allLimits, dropLimit, MAKE_DURABILITY, drawingNote, limText, mediumText, noSide, runsShare, setLimit, setLimitBand, specNum, SPLIT_WITHIN, splitPols, suggestWords, takeLimits, unjudgedWords, wantSplit } from '../../../shared/core/film-make.js';
import { edit, film, filmYieldResult, render, useThese } from './designer.js';
import { endMoved, numBox } from './num-box.js';
import { saveFilmSpec } from '../io/film-spec.js';

/* ==========================================================================
   Make it: what a coater needs, kept with the coating (make): the coating and the substrate it is on (nothing else of
   the part: that is the part's drawing's); the performance it is accepted against, reflectance and transmittance, each
   limit given beside what the design gives (one the design misses shows), and under them, quieter, those suggested, to take or not; durability and how it is checked; the note for
   the part's drawing; then the coating specification (PDF, JEKrayPro's) and the design data.
   ========================================================================== */
const mkSec = (title, ...kids) => h('section', { class: 'film-sec rt-lcard', 'aria-label': title }, h('h2', null, title), ...kids);
/* a part of the one Make it box, under its own small heading */
const mkPart = (title, ...kids) => h('div', { class: 'film-part', role: 'group', 'aria-label': title }, h('h3', null, title), ...kids);
const mkRow = (label, value, unit) => h('tr', null, h('th', { scope: 'row' }, label), h('td', null, value), h('td', { class: 'unit' }, unit || ''));
/* a percentage kept with the coating (get(make), set(make, v)); its box emptied: set(make, undefined), as it is when it is not set */
const mkNum = (value, get, set, label, o) => numBox({ within: FILM_WITHIN.pct, ...o, value, cls: 'film-mkin num', label, name: label.replace(/ \(%\)$/, ''), unit: '%', now: () => get(film.make), refused: render,
  take: v => edit(f => set(f.make, v)), empty: () => edit(f => set(f.make, undefined)) });
function mkSelect(options, value, set, label) {
  const s = h('select', { 'aria-label': label }, ...Object.entries(options).map(([v, t]) => h('option', { value: v, selected: v === value ? '' : null }, t)));
  s.addEventListener('change', () => edit(f => set(f.make, s.value)));
  return s;
}
/* a limit's wavelengths, from and to: its own once either is typed over, the band's again once one is emptied; at λ₀ alone, that */
function limitNms(r) {
  if (r.fixed) return h('span', { class: 'mono' }, r.where);
  const box = i => numBox({ value: specNum(r.on[i]), cls: 'rt-lnum film-nm', label: r.label + (i ? ' to (nm)' : ' from (nm)'), name: r.label + (i ? ', to' : ', from'), unit: 'nm', within: FILM_WITHIN.nm,
    now: () => nowOf(r.key).on[i], emptied: () => 'the band’s wavelengths again, ' + nowOf(r.key).where, refused: render, empty: () => edit(f => setLimitBand(f.make, r.key, null)),
    also: [{ name: r.label + (i ? ', from' : ', to'), now: () => nowOf(r.key).on[1 - i] }],
    take: v => edit(f => { const to = endMoved(nowOf(r.key).on, i, v, FILM_WITHIN.nm); setLimitBand(f.make, r.key, to.join() === r.base.join() ? null : to); }) });
  return h('span', { class: 'film-nms' }, box(0), '\u2013', box(1), ' nm');
}
const nowOf = key => allLimits(film, filmSpec(film), film.make).find(r => r.key === key);
export function makeCards(spec) {
  const M = film.make;
  const sub = h('table', { class: 'film-props film-mk' }, h('tbody', null,
    mkRow('Coating', h('span', null, FILM_TARGETS[spec.target] + ', ' + film.layers.length + (film.layers.length === 1 ? ' layer' : ' layers'))),
    mkRow('Substrate', h('span', null, subLabelOf(film.spec.sub) + (isFinite(spec.ns) ? ', n = ' + spec.ns.toFixed(4) + ' at ' + spec.design + ' nm' : ', ' + subNoIndex(film.spec.sub, spec.design)))),
    mkRow('Incident medium', h('span', { id: 'filmMedium' }, mediumText(spec.n0).replace(/^a/, 'A')))));
  const all = allLimits(film, spec, M), rows = all.filter(r => !r.auto), offers = all.filter(r => r.auto && r.used), left = all.filter(r => !r.used);
  // (as made, by the tolerance run there is for it: beside what the design does)
  const Y = filmYieldResult(), asMade = r => { const y = Y && Y.rows.find(q => q.key === r.key); return y ? (r.ok ? ' in ' : ', met in ') + runsShare(y.pass, Y.runs) + '% of runs' : ''; };
  // a limit given; or one suggested, its value in the box in grey: typed over, or taken as it is, it is given
  const row = r => h('tr', { class: r.auto || r.ok ? null : r.why ? 'film-unjudged' : 'film-miss' }, h('th', { scope: 'row', class: 'lbl' }, r.label), h('td', { class: 'film-band' }, limitNms(r)),
    h('td', { class: 'n film-lim' }, h('span', { class: 'film-op' }, r.op === 'le' ? '≤' : '≥'), mkNum(r.auto ? '' : r.value, m => m.limits[r.key], (m, v) => setLimit(m, r.key, v), r.label + ' limit (%)', { placeholder: isFinite(r.value) ? String(r.value) : null, none: 'not given', emptied: () => 'given no more, and a suggestion again' })),
    h('td', { class: 'n mono' }, r.why && !r.auto ? '' : limText(r.design, r.op, r.auto ? undefined : r.value), r.at && r.at.nm === undefined && spec.theta > spec.theta0 ? h('span', { class: 'film-at', title: 'The mean over its wavelengths at the worst of the angles' }, 'at ' + specNum(+r.at.deg.toFixed(2)) + '°') : null),
    h('td', { class: 'film-met' }, r.auto ? '' : r.why ? 'cannot be judged' : r.ok ? 'met' : 'not met', !r.auto && !r.why ? h('span', { class: 'film-asmade' }, asMade(r)) : null),
    h('td', { class: 'acts' }, r.auto ? isFinite(r.value) ? h('button', { class: 'film-tbtn', type: 'button', title: 'Take this limit as your own', 'aria-label': 'Use ' + r.label, onclick: () => edit(f => takeLimits(f.make, [r])) }, 'Use') : null
      : h('button', { class: 'film-tbtn', type: 'button', title: 'Leave out this limit', 'aria-label': 'Leave out ' + r.label, onclick: () => edit(f => dropLimit(f.make, r.key)) }, '✕')));
  const none = noFigures(film, spec), unjudged = none ? '' : unjudgedWords(rows);      // (with no figures at all, Files for the maker says why)
  const words = suggestWords(offers, spec, M), lim = h('table', { class: 'film-results film-limits', id: 'filmLimits' },
    h('thead', null, h('tr', null, ...['Quantity', 'Wavelengths', 'Limit (%)', 'Design gives (%)', '', ''].map((t, k) => h('th', { scope: 'col', class: k >= 2 ? 'n' : k ? 'film-band' : null, title: [, 'Type others for a limit of its own; empty one of the two to go back', 'Type one to give it; empty the box to give it no more', 'Over all the angles judged, rounded to the worse side'][k] || null }, t)))),
    h('tbody', null, ...(rows.length ? rows.map(row) : [h('tr', null, h('td', { colspan: '6', class: 'film-empty', id: 'filmNoLimits' }, 'No limits are given.'))])),
    offers.length ? h('tbody', { class: 'film-suggest', id: 'filmSuggested' }, h('tr', { class: 'film-suggesthead' }, h('td', { colspan: '6' }, h('span', { id: 'filmSuggestWords' }, 'Suggested: ' + words + '. Not part of the order until used. '), offers.some(r => isFinite(r.value)) ? useThese(offers) : null)), ...offers.map(row)) : null);
  const add = h('select', { 'aria-label': 'Add a limit' }, h('option', { value: '' }, 'Add a limit…'), ...left.map(r => h('option', { value: r.key }, r.label)));
  add.addEventListener('change', () => { const r = left.find(q => q.key === add.value); if (r) edit(f => takeLimits(f.make, [r])); });
  const angles = spec.theta > spec.theta0 ? spec.theta0 + '–' + spec.theta + '°' : spec.theta0 + '°';
  const perf = mkPart('Performance', h('p', { class: 'rt-lsub' }, 'One coated surface at ' + angles + ', ' + ({ avg: 'mean of s and p', s: 's', p: 'p' }[spec.pol]) + '. T is into the substrate.' + (spec.theta > spec.theta0 && all.some(r => (!r.auto || r.used) && /mean/.test(r.key)) ? ' A mean is over the wavelengths, at the worst angle.' : '')), h('div', { class: 'film-twrap' }, lim), unjudged ? h('p', { class: 'film-warn', id: 'filmUnjudged' }, unjudged + '.') : null, splitPols(film, spec) ? h('p', { class: 'rt-lsub', id: 'filmSplitPols' }, 'The limits are on the mean of s and p. The design reflects ' + splitPols(film, spec) + '.') : null, noSide(spec) ? h('p', { class: 'rt-lsub', id: 'filmNoSide' }, noSide(spec)) : null,
    spec.target === 'split' ? h('p', { class: 'rt-lsub' }, 'Splitter tolerance ± ', numBox({ value: M.splitTol, within: SPLIT_WITHIN, cls: 'film-mkin num', label: 'Splitter tolerance (%)', name: 'Splitter tolerance', unit: '%', now: () => film.make.splitTol, refused: render, take: v => edit(f => wantSplit(f, f.spec.R, v)), empty: () => edit(f => wantSplit(f, f.spec.R, 3)), emptied: () => 'back to 3%' }), ' %') : null,
    left.length ? h('div', { class: 'film-tools' }, add) : null);
  const dur = h('table', { class: 'film-props film-mk' }, h('tbody', null,
    mkRow('Durability', mkSelect(MAKE_DURABILITY, M.durability, (m, v) => { m.durability = v; }, 'Durability')),
    mkRow('Witness sample', h('label', { class: 'film-chk' }, h('input', { type: 'checkbox', checked: M.witness ? '' : null, onchange: e => edit(f => { f.make.witness = e.target.checked; }) }), ' measure it and send the curve'))));
  const pdf = proMark(h('button', { class: 'rt-btn primary', type: 'button', id: 'filmSpecPdf', title: 'The order and the design behind it, as a PDF to send to the maker' }, 'Coating specification (PDF)'), 'make a coating specification');
  pdf.addEventListener('click', () => saveFilmSpec());
  const misses = rows.filter(r => !r.ok && !r.why).length;
  const out = mkPart('Files for the maker',
    h('p', { class: 'rt-lsub' }, 'The specification is the order, and the design behind it. The data has the design’s curves, to compare the maker’s with.'),
    none ? h('p', { class: 'film-warn', id: 'filmNoSpec' }, none + ': the design has no figures to judge the limits by, so there is no specification to send.') : null,
    !none && !rows.length ? h('p', { id: 'filmNoneOrdered' }, 'No limits are given, so the specification will order none.') : null,
    misses ? h('p', { class: 'film-warn' }, misses === 1 ? 'The design misses one of the limits: change the design, or the limit, before sending it.' : 'The design misses ' + misses + ' of the limits: change the design, or the limits, before sending it.') : null,
    h('div', { class: 'film-tools' }, pdf, h('button', { class: 'rt-btn', type: 'button', onclick: () => document.getElementById('btnExportData').click() }, 'Design data…')));
  // the note for the part's optical drawing (ISO 10110-9's way of marking a coating), to copy
  const note = drawingNote(film, spec, M), pre = h('pre', { class: 'film-note', id: 'filmDrawingNote' }, note.join('\n'));
  const copy = h('button', { class: 'film-tbtn', type: 'button', id: 'filmNoteCopy', onclick: () => { navigator.clipboard.writeText(drawingNote(film, filmSpec(film), film.make).join('\n')).then(() => { document.getElementById('filmNoteCopy').textContent = 'Copied'; }, () => {}); } }, 'Copy');
  const draw = mkPart('Drawing note', h('p', { class: 'rt-lsub' }, 'The coating as the part’s optical drawing carries it, in the manner of ISO 10110-9. Check the layout against the standard itself before relying on it.'), pre, copy);
  return [mkSec('Make it', mkPart('Coating and substrate', sub), perf, mkPart('Durability and checks', dur), draw, out)];
}
export function wireMake() { appHooks.filmMakeCards = makeCards; }
