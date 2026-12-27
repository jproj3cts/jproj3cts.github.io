import { EMBED, TEST_MODE } from '../../../shared/core/runtime.js';
import { appHooks } from '../../../shared/core/app-hooks.js';
import { accountGate, designPro, keepHere, workChanged } from '../../../shared/ui/pro.js';
import { goal, track } from '../../../shared/io/usage.js';
import { coatedAt, dsFix, FILM_FORMAT, FILM_STORE_KEY, FILM_TARGETS, filmCurves, filmSpec, filmText, indexNotes, layerMaterial, newFilm, normFilm, subLabelOf } from '../../../shared/core/film.js';
import { makeLimits, suggestedLimits, mediumText, specNum } from '../../../shared/core/film-make.js';
import { enterTyped, film, filmWithTyped, setFilm } from '../ui/designer.js';
import { toast } from '../ui/bar.js';
import { savedShown } from '../../../shared/io/saved-line.js';
import { h } from '../../../shared/ui/dom.js';
import { stayNote, stayNoteOff } from '../../../shared/ui/stay-note.js';
import { filmMerit } from '../../../shared/core/film-band.js';
import { benchKeeper, earlierDialog, earlierWhen, linkKept, wireKeeper } from '../../../shared/io/earlier.js';

/* ==========================================================================
   Files: the coating kept in this browser as it changes (the autosave, which needs no account), a .jekfilm file
   saved (a free account's) and opened (open to all), a new coating, a file dropped on the page, and the
   curves exported as CSV (a free account's, as JEKray's exports are).
   ========================================================================== */
/* the coating with what is half typed in it, while the page is hidden and may not come back: kept, and entered nowhere */
const typedToo = () => (document.visibilityState === 'hidden' ? filmWithTyped() : null);
let typedKept = false, filmSaveTimer = null;
function keepTyped() {
  if (document.visibilityState !== 'hidden') { if (typedKept) { typedKept = false; filmKeepNow(); } return; }
  if (typedToo()) { typedKept = true; filmKeepNow(); }
}
export const keeper = benchKeeper({
  store: FILM_STORE_KEY, snaps: 'jek-film-snapshots', bench: () => JSON.parse(filmText(typedToo() || film)),
  link: () => { const l = appHooks.filmLink ? appHooks.filmLink() : null; return l && typedToo() ? { ...l, dirty: true } : l; },
  may: () => !TEST_MODE && !EMBED && keepHere(), parts: d => (d.layers || []).length,
});
export function filmAutosave() {
  if (TEST_MODE || EMBED) return;
  clearTimeout(filmSaveTimer);
  filmSaveTimer = setTimeout(filmKeepNow, 350);
}
export function filmKeepNow(handed) {
  if (TEST_MODE || EMBED) return;
  clearTimeout(filmSaveTimer); filmSaveTimer = null;
  // (ui/pro.js keepHere: kept signed in or not, unless its switch says otherwise; the coating handed to a sign-in always)
  if (handed !== true && !keepHere()) { workChanged(); savedShown(); return; }
  try { keeper.write(handed); }
  catch (err) { /* said in the bar */ }
  savedShown();
}
let restoredLink = null;
export const savedLink = () => restoredLink;
export function filmRestore() {
  if (TEST_MODE || EMBED) return null;
  try { const d = JSON.parse(keeper.begin((location.hash.match(/^#cloud=([A-Za-z0-9_-]+)(?::\w+)?$/) || [])[1]) || 'null'); if (d && d.format === FILM_FORMAT) { restoredLink = linkKept(d, JSON.parse(localStorage.getItem('jek-film-cloud-link') || 'null')); return normFilm(d); } } catch (err) { /* nothing kept */ }
  return null;
}
/* another coating put in place of this one (Undo brings it back): a copy of this one kept, and, unless it is the same
   coating come from the cloud, this one's last changes sent to its own cloud copy and the link let go */
export function replaceFilm(d, why) {
  enterTyped();
  for (const n of ['cut', 'link']) stayNoteOff(n);
  const text = filmText(film), name = film.name;
  keeper.keep(why);
  setFilm(d);
  appHooks.filmPlaced(text, name);
}
/* one of them told from the next: what it is for, its band, its thickness and its merit */
export function filmInWords(json) {
  const f = normFilm(JSON.parse(json)), s = filmSpec(f);
  return FILM_TARGETS[f.spec.target] + ', ' + specNum(s.lo) + '\u2013' + specNum(s.hi) + ' nm, ' + f.layers.reduce((a, L) => a + L.d, 0).toFixed(0) + ' nm thick, merit ' + dsFix(filmMerit(f.layers, s), 3);
}
export function earlierVersions() {
  earlierDialog(keeper, { word: ['layer', 'layers'], thing: 'the coating', now: () => filmText(film), differs: filmInWords, open: (d, when) => {
    const was = appHooks.filmLink ? appHooks.filmLink() : null;
    if (!openFilmData(d)) return;
    filmAutosave(); toast('Opened the version from ' + when + '. Undo brings the last one back.');
    // (it is no longer the cloud's: said until it is put away, with the way back)
    if (was) stayNote('cut', 'This is the version from ' + when + ', in this browser only: changes to it do not reach the cloud. \u201c' + was.name + '\u201d is in the cloud as you left it.', [{ label: 'Open the one in the cloud', fn: () => { location.hash = '#cloud=' + was.id; } }]);
  } });
}
export const filmFileName = (name, ext) => (String(name || 'coating').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'coating') + '.' + ext;
export function downloadBlob(name, blob) {
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/* the coating as a .coat file: a free account's (ui/pro.js freeWork) */
export function saveFilmFile() {
  if (!designPro('save a coating file')) return false;
  // a .coat (one saved before the rename is a .jekfilm, and opens as one)
  const name = filmFileName(film.name, 'coat');
  downloadBlob(name, new Blob([filmText(film)], { type: 'application/json' }));
  toast('Downloaded to this computer as \u201c' + name + '\u201d. If there is one of that name already, your browser adds a number'); track('save', 'film-file'); goal('save');
  return true;
}
/* a coating's data put here (undoable): from a file, the cloud or an example */
export function openFilmData(d, name) {
  if (!d || typeof d !== 'object') { toast('That is not a coating file', true); return false; }
  if (d.format !== FILM_FORMAT) {
    toast(d.format === 'jekion' ? 'That is a JEKion bench: open it in JEKion' : d.format ? 'That is a JEKray bench: open it in JEKray' : 'That is not a coating file', true);
    return false;
  }
  if (name && !d.name) d = Object.assign({}, d, { name: String(name).replace(/\.(coat|jekfilm)$/i, '') });
  replaceFilm(d, 'Before opening ' + (d.name || 'a coating'));
  return true;
}
export function openFilmFile(file) {
  const rd = new FileReader();
  rd.onload = () => {
    let d = null;
    try { d = JSON.parse(rd.result); }
    catch (err) { toast(/"format"\s*:\s*"jekfilm"/.test(rd.result) ? file.name + ' is a coating file that has been cut short or damaged, and cannot be read. Look for another copy of it' : 'Could not read ' + file.name + ': it is not a coating file', true); return; }
    if (openFilmData(d, file.name)) { filmAutosave(); toast('Opened ' + file.name + (file.lastModified ? ', last saved ' + earlierWhen(file.lastModified).replace(/^T/, 't').replace(/:\d\d$/, '') : '')); track('import', 'film-file'); }
  };
  rd.readAsText(file);
}
export function newFilmHere() {
  replaceFilm(newFilm(), 'Before New');
  filmAutosave();
  toast('A new coating. Undo brings the last one back.');
}
/* the curves as CSV, one heading row with units: wavelength against R, and angle against R(s), R(p); then what they are of, and the limits of Make it, or, with none given, what the design gives */
export function filmCsv(f) {
  // (where the substrate has no index there is no reflectance: an empty field)
  const pc = v => (isFinite(v) ? +(100 * v).toPrecision(6) : ''), C = filmCurves(f, 'R'), rows = [['wavelength (nm)', C.spec.theta0 ? 'R at ' + C.spec.theta0 + ' deg (%)' : 'R square on (%)', ...(C.Rt ? ['R at ' + C.spec.theta + ' deg (%)'] : []), 'target R (%)']];
  C.nms.forEach((nm, i) => rows.push([+nm.toFixed(3), pc(C.R0[i]), ...(C.Rt ? [pc(C.Rt[i])] : []), pc(C.want[i])]));
  rows.push([], ['angle (deg)', 'R s at ' + C.spec.design + ' nm (%)', 'R p at ' + C.spec.design + ' nm (%)']);
  C.A.degs.forEach((d, i) => rows.push([+d.toFixed(3), pc(C.A.s[i]), pc(C.A.p[i])]));
  rows.push([], ['incident medium', mediumText(C.spec.n0)], ['substrate', subLabelOf(f.spec.sub)], ...f.layers.map((L, i) => ['layer ' + (i + 1), layerMaterial(L, 'index of my own, '), L.d + ' nm']));
  const lims = makeLimits(f, C.spec, f.make), X = indexNotes(f.layers, coatedAt(C.spec, undefined, lims));
  rows.push(...[...X.sources, X.fixed, ...X.beyond].filter(Boolean).map(t => ['index', t]));
  const gives = r => [isFinite(r.design) ? +r.design.toPrecision(6) : '', r.at ? +r.at.deg.toFixed(3) : ''], info = lims.length ? [] : suggestedLimits(f, C.spec, f.make);
  if (lims.length) rows.push([], ['limit', 'wavelengths', 'at least or at most (%)', 'the design gives (%)', 'at the angle (deg)'], ...lims.map(r => [r.label, r.where, (r.op === 'le' ? '≤ ' : '≥ ') + (isFinite(r.value) ? r.value : ''), ...(r.why ? ['cannot be judged: ' + r.why, ''] : gives(r))]));
  else if (info.length) rows.push([], ['no limits are given: what the design gives', 'wavelengths', 'the design gives (%)', 'at the angle (deg)'], ...info.map(r => [r.label, r.where, ...gives(r)]));
  return '﻿' + rows.map(r => r.map(v => (/[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v)).join(',')).join('\r\n') + '\r\n';
}
export function exportCurves() {
  if (!accountGate('export the curves')) return;
  const name = filmFileName(film.name + ' reflectance', 'csv');
  downloadBlob(name, new Blob([filmCsv(film)], { type: 'text/csv' }));
  toast('Saved ' + name); track('export', 'film-csv');
}
/* the examples, jek/tools/demos/<slug>.jekfilm: each opened as a new coating here, linked to nothing */
export const FILM_EXAMPLES = [
  ['vcoat-1064', 'V-coat, 1064 nm', 'Two layers on fused silica: SiO2 over Ta2O5, for one laser line: 0.003% reflected across 1054–1074 nm.'],
  ['bbar-visible', 'Broadband AR, 420–680 nm', 'Five layers on N-BK7 from a needle search: mean R 0.12% at 0° and 0.20% at 30°, against 4.2% bare.'],
  ['hr-1064', 'HR mirror, 1064 nm', 'Twenty-one quarter waves of Ta2O5 and SiO2: 99.8% reflected over 1030–1100 nm.'],
  ['longpass-600', 'Long-pass edge, 600 nm', 'Seventeen layers on N-BK7: blue and green reflected, red passed.'],
  ['splitter-45', 'Plate beam splitter, 45°', 'Three layers on fused silica for s light: 45–55% reflected from 40° to 50° over 1030–1100 nm.'],
  ['protected-silver', 'Protected silver', 'Silver under a half-wave of SiO2: 98.9% mean reflected from 450 to 1100 nm, out to 45°.'],
];
export async function openFilmExample(slug) {
  try {
    if (!FILM_EXAMPLES.some(e => e[0] === slug)) throw new Error('there is no example by that name');
    const res = await fetch('demos/' + slug + '.jekfilm');
    if (!res.ok) throw new Error('that example could not be fetched');
    const d = await res.json();
    if (!openFilmData(d)) return false;
    filmAutosave(); track('example', 'film-' + slug);
    toast('Opened the example “' + d.name + '”. Undo brings yours back.');
    return true;
  } catch (err) { toast('Could not open the example: ' + err.message, true); return false; }
}
function examplesDialog() {
  let dlg = document.getElementById('filmExamples');
  if (!dlg) { dlg = h('dialog', { class: 'rt-dialog rt-wide', id: 'filmExamples', 'aria-labelledby': 'filmExamplesTitle' }); document.body.append(dlg); }
  dlg.replaceChildren(h('h2', { id: 'filmExamplesTitle' }, 'Examples'),
    h('div', { class: 'film-exgrid' }, ...FILM_EXAMPLES.map(([slug, name, line]) => h('button', { type: 'button', class: 'film-ex', 'data-ex': slug, onclick: () => { dlg.close(); openFilmExample(slug); } }, h('b', null, name), h('small', null, line)))),
    h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => dlg.close() }, 'Close')));
  dlg.showModal();
}
export function wireFiles() {
  document.getElementById('btnFilmExamples').addEventListener('click', examplesDialog);
  const fi = document.getElementById('fileFilm');
  document.getElementById('btnOpen').addEventListener('click', () => fi.click());
  fi.addEventListener('change', () => { if (fi.files[0]) openFilmFile(fi.files[0]); fi.value = ''; });
  document.getElementById('btnSaveFile').addEventListener('click', saveFilmFile);
  document.getElementById('btnNew').addEventListener('click', newFilmHere);
  document.getElementById('btnExportCsv').addEventListener('click', exportCurves);
  // a file dropped on the page
  document.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
  document.addEventListener('drop', e => {
    const f = e.dataTransfer && e.dataTransfer.files[0];
    if (!f) return;
    e.preventDefault();
    if (/\.(coat|jekfilm|json)$/i.test(f.name)) openFilmFile(f);
    else toast(/\.jekray$/i.test(f.name) ? f.name + ' is a JEKray bench: open it in JEKray' : 'Drop a .coat or .jekfilm file here', true);
  });
  document.addEventListener('visibilitychange', keepTyped);
  wireKeeper(keeper, () => { const on = !!filmSaveTimer; clearTimeout(filmSaveTimer); filmSaveTimer = null; return on; });
  document.getElementById('btnSnaps').addEventListener('click', earlierVersions);
}
