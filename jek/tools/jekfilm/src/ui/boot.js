import { appHooks } from '../../../shared/core/app-hooks.js';
import { filmText } from '../../../shared/core/film.js';
import { keptNote } from '../../../shared/ui/stay-note.js';
import { wireVersionsLink } from '../../../shared/io/earlier.js';
import { benchMark } from '../../../shared/io/cloud-save.js';
import { EMBED, TEST_MODE } from '../../../shared/core/runtime.js';
import { installHooks } from '../../../shared/core/app-hooks.js';
import { needsShown } from '../../../shared/ui/pro.js';
import { usageStart, wireUsage } from '../../../shared/io/usage.js';
import { accountLoaded } from '../../../shared/io/account.js';
import { FILM_VERSION, filmSpec, filmToCoat, newFilm, normFilm } from '../../../shared/core/film.js';
import { edit, film, filmField, filmStop, filmWork, filmYieldResult, optimiseNow, searchNow, tolNow, redo, render, setFilm, setFilmTab, typingIn, undo, wireDrawing } from './designer.js';
import { filmThemeApply, toast, wireBar } from './bar.js';
import { filmAutosave, filmCsv, filmRestore, newFilmHere, openFilmData, openFilmExample, replaceFilm, wireFiles } from '../io/files.js';
import { wireFilmAccount } from '../io/film-account.js';
import { filmDataSet, filmExportData, wireFilmData } from '../io/film-data.js';
import { filmSpecPdf } from '../io/film-spec.js';
import { boxBack } from './num-box.js';
import { wireMake } from './make.js';
import { openFilmHash, openFilmShort, shareFilm, wireShare, filmShareHash, readFilmHash } from '../io/share.js';
import { filmCloudChanged, filmFor, filmLink, openCloudFilm, saveCoating, saveToCloud, setFilmFor, wireCloud } from '../io/cloud.js';
import { USAGE_CLICKS } from '../io/usage-clicks.js';

/* ==========================================================================
   JEKfilm put together: the theme, the hooks the shared modules reach the page through, each module's wiring, the
   coating restored from this browser (or a new one), a cloud coating from the address (#cloud=<id>, #new), and
   window.JEKfilm for the tests and the console.
   ========================================================================== */
filmThemeApply();
if (typeof matchMedia === 'function') matchMedia('(prefers-color-scheme: dark)').addEventListener('change', filmThemeApply);
window.addEventListener('storage', e => { if (e.key === 'jekray-theme') filmThemeApply(); });
// this tab is JEKfilm's: JEKsuite and the other apps open a coating here rather than in a new tab each time
if (!TEST_MODE && !EMBED && !window.name) window.name = 'jekfilm';
installHooks({
  toast, needsShown,
  filmChanged: () => { filmAutosave(); filmCloudChanged(); },
  filmLinked: () => false, filmPlaced() {}, filmBack() {}, filmCloudShown() {}, filmMakeCards: () => [],
});
const kept = filmRestore();
wireMake();   // (before the first drawing: the page may open on Make it)
wireDrawing();
setFilm(kept || newFilm(), true);
wireBar(); wireFiles(); wireCloud(); wireFilmAccount(); wireShare(); wireFilmData();
for (const b of document.querySelectorAll('.film-tabs [role=tab]')) b.addEventListener('click', () => setFilmTab(b.dataset.tab)); wireUsage(USAGE_CLICKS);
document.getElementById('btnUndo').addEventListener('click', undo);
document.getElementById('btnRedo').addEventListener('click', redo);
{
  const nm = document.getElementById('filmName');
  nm.addEventListener('change', () => { const v = nm.value.trim(); if (v && v !== film.name) edit(f => { f.name = v; }); else nm.value = film.name; });
  nm.addEventListener('keydown', e => { if (e.key === 'Enter') nm.blur(); else if (e.key === 'Escape' && nm.value !== nm.defaultValue) { e.preventDefault(); boxBack(nm); } });
}
document.addEventListener('keydown', e => {
  const mod = e.ctrlKey || e.metaKey, typing = typingIn(e.target);
  if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveCoating(); }
  else if (mod && !typing && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
  else if (mod && !typing && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
});
document.addEventListener('rt-theme', render);
needsShown();
usageStart(kept ? 'film-restored' : 'film-fresh');
if (!TEST_MODE && !EMBED) wireVersionsLink();
// #cloud=<id> (or <id>@<version>, a copy of that version) opens a cloud coating; #new starts a new one here
const filmHash = async () => {
  if (!location.hash && /[?&]demo=[a-z0-9-]+/.test(location.search)) { const slug = location.search.match(/[?&]demo=([a-z0-9-]+)/)[1]; window.history.replaceState(null, '', location.pathname); openFilmExample(slug); return; }
  const cl = location.hash.match(/^#cloud=([A-Za-z0-9_-]+)(?:@(\d+))?(?::\w+)?$/);
  if (cl) { window.history.replaceState(null, '', location.pathname); await accountLoaded; openCloudFilm(cl[1], cl[2] ? Number(cl[2]) : undefined); }
  else if (/^#s=[A-Za-z2-7]{10}$/.test(location.hash)) { const id = location.hash.slice(3); window.history.replaceState(null, '', location.pathname); openFilmShort(id); }
  else if (/^#p=[fg][A-Za-z0-9_-]+$/.test(location.hash)) { const hash = location.hash.slice(3); window.history.replaceState(null, '', location.pathname); openFilmHash(hash); }
  else if (/^#demo=[a-z0-9-]+$/.test(location.hash)) { const slug = location.hash.slice(6); window.history.replaceState(null, '', location.pathname); openFilmExample(slug); }
  else if (location.hash === '#new') {
    window.history.replaceState(null, '', location.pathname);
    // (a coating that is nowhere but in this browser is said to be kept, with the way back to it)
    const was = !appHooks.filmLinked() && benchMark(filmText(film)) !== benchMark(filmText(newFilm())) ? { text: filmText(film), name: film.name } : null;
    newFilmHere();
    if (was) keptNote(was.name, 'File \u203a Earlier versions', () => { openFilmData(JSON.parse(was.text)); filmAutosave(); });
  }
  else if (/^#design=/.test(location.hash)) {
    // from a JEKray face: its glass, wavelength and stack to start from, and where to send the coating back
    let pass = null;
    try { pass = JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(8).replace(/-/g, '+').replace(/_/g, '/'))))); } catch (err) { /* below */ }
    window.history.replaceState(null, '', location.pathname);
    if (!pass || !pass.seed) { toast('That link to a face could not be read', true); return; }
    // (what was here, if it was more than a new page's: said to have made way)
    const was = benchMark(filmText(film)) !== benchMark(filmText(newFilm())) ? film.name : '', label = String(pass.label || 'a face').slice(0, 80);
    replaceFilm(pass.seed, 'Before a face\u2019s coating'); filmAutosave();
    setFilmFor(pass.face ? { face: String(pass.face), label, ws: pass.ws || null, folder: pass.folder || null, sub: film.spec.sub } : null);
    if (was) toast('\u201c' + was + '\u201d made way for ' + label + '. Undo brings it back');
  }
};
if (!TEST_MODE && !EMBED) { filmHash(); window.addEventListener('hashchange', filmHash); }
// the tests' and the console's handle on the app
window.JEKfilm = {
  version: FILM_VERSION,
  film: () => film, spec: () => filmSpec(film), load(d) { openFilmData(d, d && d.name); return film; }, normFilm,
  optimise: optimiseNow, search: searchNow, working: filmWork, stop: filmStop, undo, redo, csv: () => filmCsv(film), coat: () => filmToCoat(film), saveToCloud, link: () => filmLink, forFace: filmFor, share: shareFilm, example: openFilmExample, dataSet: () => filmDataSet(film), exportData: filmExportData, tab: setFilmTab, field: o => filmField(film, o), tolerance: () => tolNow(), yield: () => filmYieldResult(), specPdf: o => filmSpecPdf(film, o), shareHash: () => filmShareHash(), readHash: readFilmHash, openHash: openFilmHash,
};
