import { EMBED, TEST_MODE } from '../../../shared/core/runtime.js';
import { placeNow } from '../../../shared/core/bench-place.js';
import { benchMark } from '../../../shared/io/cloud-save.js';
import { earlierWhen, keptHead } from '../../../shared/io/earlier.js';
import { keepHere } from '../../../shared/ui/pro.js';
import { CAD_STORE_KEY, fileData, normFeature, normFile } from '../core/doc.js';
import { app, fileText, on, toast } from '../ui/app.js';
import { reopenFeature } from '../ui/dialog.js';
import { SK, startSketch } from '../ui/sketcher.js';
import { begunFrom, cadParts, keepWorkNow, keeper, savedLink } from './files.js';

/* ==========================================================================
   What this browser keeps beside the autosave, each under a key of its own.
   The sketch being drawn, or the feature whose panel is open: neither is in the document until Finish or OK, so the
   autosave, the cloud and Earlier versions have none of it. It is kept as it changes and as the page closes, with
   what tells which document it is of (the page that wrote the autosave, or the document's mark), and opened again by
   the page that brings that document back. One more document opened in its place leaves it kept: that document, opened
   from Earlier versions, has it open again, and so does Undo.
   And what the page knows of the document that is not in it: whether it has changes saved nowhere (the dot at Save),
   and whether it came from a shared link (the word "copy" beside its name).
   A browser with no room, or no store, changes nothing else: the page says once that the sketch is not kept, and asks
   before it is left.
   ========================================================================== */
const OPEN_KEY = 'jek-cad-open-v1', STATE_KEY = 'jek-cad-state-v1', OPEN_EVERY = 800, OPEN_MAX = 1.5e6, STEPS_MAX = 3e5;
const mayKeep = () => !TEST_MODE && !EMBED && keepHere();
const readKey = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (err) { return null; } };
const autosaveBy = () => { try { return keptHead(localStorage.getItem(CAD_STORE_KEY)).keptBy; } catch (err) { return undefined; } };
let own = '';                                       // this page's mark in the autosaves it writes
const ownMark = () => own || (own = keptHead(keeper.text()).keptBy);
/* ---------- what is open and not in the document yet ----------
   a sketch with something changed in it, or a feature's panel; null when nothing would be lost */
export function openWork() {
  const K = app.sketch, E = app.editing;
  if (K) return K.F && (SK.undo.length || (K.isNew && K.f.ents.length)) ? { kind: 'sketch', f: K.f, at: K.at, isNew: !!K.isNew, orig: K.orig } : null;
  if (!E || E.sketchPlane) return null;
  return E.isNew || E.made || JSON.stringify(E.f) !== JSON.stringify(app.doc.features[E.at]) ? Object.assign({ kind: 'panel', f: E.f, at: E.at, isNew: !!E.isNew, auto: !!E.auto }, E.asks ? { asks: E.asks } : {}, E.ownWay ? { ownWay: true } : {}, E.made ? { made: E.made, madeAt: E.madeAt } : {}) : null;
}
/* a sketch's own undo and redo, kept with it: the latest steps, as many as there is room for */
function sketchSteps(w) {
  if (w.kind !== 'sketch') return null;
  let room = STEPS_MAX;
  const last = list => { let n = list.length; while (n && (room -= list[n - 1].length) >= 0) n--; return list.slice(n); };
  return { undo: last(SK.undo), redo: last(SK.redoStack) };
}
let openTimer = null, mine = false, lastOpen = '', unkept = false;       // mine: what is under the key is of this page's open sketch or panel
let docMark = null;                                                        // (worked out once for each change to the document: it may hold a large import)
const markNow = () => docMark || (docMark = benchMark(fileText()));
function keepOpen() {
  clearTimeout(openTimer); openTimer = null;
  if (!mayKeep()) return;
  const w = openWork();
  if (!w) { unkept = false; if (mine) { mine = false; lastOpen = ''; try { localStorage.removeItem(OPEN_KEY); } catch (err) { /* no store */ } } return; }
  const text = JSON.stringify(w);
  if (text === lastOpen) return;
  // (the document it is of, in this browser with it)
  if (autosaveBy() !== ownMark()) keepWorkNow();
  try {
    if (text.length > OPEN_MAX) throw new Error('too large');
    localStorage.setItem(OPEN_KEY, JSON.stringify(Object.assign({ by: ownMark(), mark: markNow(), t: Date.now(), steps: sketchSteps(w) }, w)));
    mine = true; lastOpen = text; unkept = false;
  } catch (err) {
    if (!unkept) toast('This browser has no room to keep “' + w.f.name + '” until it is finished: finish it, and save the document, before you leave the page', true);
    unkept = true;
  }
}
const stirOpen = () => { if (!openTimer && (app.sketch || app.editing || mine)) openTimer = setTimeout(keepOpen, OPEN_EVERY); };
/* another document is about to take this one's place: what is open stays kept, under the document's mark alone. Gives what
   opens it again once the document is back (Undo), or null */
export function openLeaves() {
  const w = openWork();
  if (!w) return null;
  const left = Object.assign(JSON.parse(JSON.stringify(w)), { by: null, mark: markNow(), t: Date.now() }), steps = w.kind === 'sketch' ? { undo: SK.undo, redo: SK.redoStack } : null;
  if (mayKeep()) try { localStorage.setItem(OPEN_KEY, JSON.stringify(left)); } catch (err) { /* no room: Undo has it */ }
  mine = false; lastOpen = '';
  return () => reopenWork(left, steps);
}
/* what was left open in a document (d: one of the earlier versions), or null */
export function leftOf(d) {
  const left = readKey(OPEN_KEY);
  return left && left.f && left.mark === benchMark(JSON.stringify(fileData(normFile(d)))) ? left : null;
}
/* it opened again in the document it is of, which is on the page now. steps: a sketch's own undo and redo, when they are
   still here (else those kept with it, or one step, back to the sketch as it was opened). False when it no longer fits the document */
export async function reopenWork(left, steps) {
  const f = normFeature(left.f, left.at), F = app.doc.features, there = F[left.at];
  if (!f || app.sketch || app.editing || app.asm || app.drw || (left.isNew ? !(left.at <= F.length) || F.some(x => x.id === f.id) : !there || there.id !== f.id)) return false;
  mine = false; lastOpen = '';
  if (left.kind === 'sketch') {
    const K = left.steps;
    if (!steps && K && Array.isArray(K.undo) && K.undo.length && Array.isArray(K.redo)) steps = { undo: K.undo.slice(), redo: K.redo.slice() };
    if (!steps) { let o = null; try { o = JSON.parse(left.orig); } catch (err) { /* from the sketch as it is */ } o = o || f; steps = { undo: [JSON.stringify({ ents: o.ents, cons: o.cons, dims: o.dims })], redo: [] }; }
    if (!await startSketch(f, left.at, left.isNew, Object.assign({ orig: left.orig || JSON.stringify(f) }, steps))) return false;
  } else await reopenFeature(f, left.at, left.isNew, left);
  mine = true; keepOpen();
  return true;
}
/* ---------- what is known of the document ---------- */
const copies = new Set();                           // the documents of this page (core/bench-place.js) that came from a link
export const isCopy = () => copies.has(placeNow());
export function copyHere(yes) { if (yes) copies.add(placeNow()); else copies.delete(placeNow()); }
/* kept with the autosave it is of: this page's, or the one it began from; another tab's is not this page's to describe */
export function keepState(handed) {
  if (TEST_MODE || EMBED || (handed !== true && !keepHere())) return;
  const by = autosaveBy();
  if (!by || (by !== ownMark() && by !== begunFrom().keptBy)) return;
  try { localStorage.setItem(STATE_KEY, JSON.stringify({ by, unsaved: !!app.unsaved, copy: isCopy() })); } catch (err) { /* it is as unsaved, next time */ }
}
/* as the page opens on what the autosave kept (saved): the state it was in, and what was left open in it, to be opened
   again, or null */
export function restoreState(saved) {
  if (TEST_MODE || EMBED) return null;
  const st = readKey(STATE_KEY), by = begunFrom().keptBy, known = !!st && !!by && st.by === by, link = savedLink(), left = readKey(OPEN_KEY);
  // (one from before this was kept, with something in it: as far as anyone knows it is saved nowhere)
  if (saved) app.unsaved = link ? !!link.dirty : known ? !!st.unsaved : cadParts(saved) > 0;
  if (saved && known && st.copy) copyHere(true);
  return left && left.f && left.by && (left.by === by || left.mark === markNow()) ? left : null;       // (by none: another document was put in its place on purpose)
}
/* when the work brought back was kept, for a line that says so: "today 14:02" */
export const whenKept = t => (t ? earlierWhen(t).replace(/:\d\d$/, '').replace(/^Today/, 'today') : 'your last visit');
export function wireUnfinished() {
  on('doc', () => { docMark = null; });
  on('saved', () => keepState());
  if (TEST_MODE || EMBED) return;
  for (const ev of ['sketch', 'editing', 'history', 'model']) on(ev, stirOpen);
  for (const ev of ['pointerup', 'keyup', 'input', 'change']) window.addEventListener(ev, stirOpen, { capture: true, passive: true });
  // (after io/earlier.js's own, which has then written the document. Written again whatever was last: another tab may have since)
  const closing = () => { keepState(); if (app.sketch || app.editing) { lastOpen = ''; keepOpen(); } };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') closing(); });
  window.addEventListener('pagehide', closing);
  window.addEventListener('beforeunload', e => { if (app.sketch || app.editing) keepOpen(); if (unkept && openWork()) e.preventDefault(); });
}
