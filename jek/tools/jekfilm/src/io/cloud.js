import { EMBED, TEST_MODE } from '../../../shared/core/runtime.js';
import { appHooks } from '../../../shared/core/app-hooks.js';
import { designPro, designWhy, proMark } from '../../../shared/ui/pro.js';
import { track } from '../../../shared/io/usage.js';
import { API_BASE, account, accountKnown, accountLoaded, accountsOn, cloudStanding, lookAgain, viewsOnly, api, fillAccount, setAccount } from '../../../shared/io/account.js';
import { h } from '../../../shared/ui/dom.js';
import { stayNoteOff } from '../../../shared/ui/stay-note.js';
import { wireSwitcher } from '../../../shared/ui/switcher.js';
import { stackR } from '../../../shared/core/coatdesign.js';
import { specNum } from '../../../shared/core/film-make.js';
import { dsFix, filmCurves, filmSpec, filmText, normFilm, subLabelOf } from '../../../shared/core/film.js';
import { film, filmWithTyped, forgetUndo, halfTyped, render } from '../ui/designer.js';
import { toast } from '../ui/bar.js';
import { filmAutosave, filmKeepNow, keeper, openFilmData, saveFilmFile, savedLink } from './files.js';
import { placeNow } from '../../../shared/core/bench-place.js';
import { askOpen, barSave, benchMark, cloudSaver, openedOld, saveShown, versionFrom, versionName } from '../../../shared/io/cloud-save.js';
import { savedShown, wireSavedLine } from '../../../shared/io/saved-line.js';
import { cloudCopier } from '../../../shared/io/cloud-copy.js';
import { folderOf, folderWindow, openFromFiles } from '../../../shared/ui/folder-window.js';

/* ==========================================================================
   Coatings in the cloud: the same accounts, workspaces, folders and API as every JEK app's benches, so a coating sits
   in a folder beside the benches that use it, with its history, forks and the bin, all on JEKsuite. The API keeps a
   coating's tool from its content (format 'jekfilm'): it opens here, and no other app's file saves over it. Keeping a
   coating in the cloud is JEKrayPro's (the API refuses it otherwise, 402). A coating opened from, or saved to, the
   cloud stays linked to it (filmLink: its id, workspace, the version this copy is based on): changes save themselves
   a few seconds after the last and when the page is hidden, Save to cloud keeps a version in its history. When and how, and what
   happens when the cloud has moved on, is io/cloud-save.js, the same for every app.
   ========================================================================== */
const FILM_LINK_KEY = 'jek-film-cloud-link';
export const SPACE_URL = '/jek/tools/jeksuite.html';
export let filmLink = null;
/* ---------- the JEKray face a coating is for (#design=…) ----------
   { face (its token), label, ws, folder (the bench's), sub (its glass), came (when), on (what was put on it last: the mark, the
   time and the cloud version of it), why (it could not be put on), asking }. It is the design's own: kept by the design's
   place (core/bench-place.js), so it goes and comes back with it through New, a file, an example, Undo and Redo, and one
   face's coating can never be put on another; and through a reload, for this tab, by the design's mark */
const FACE_KEY = 'jek-film-for', facesFor = new Map();
export const filmFor = () => facesFor.get(placeNow()) || null;
export function setFilmFor(v) {
  if (v) facesFor.set(placeNow(), { came: Date.now(), on: null, why: '', ...v }); else facesFor.delete(placeNow());
  forShown();
}
const markNow = () => benchMark(filmText(film));
function faceKeep() {
  if (TEST_MODE || EMBED) return;
  const to = filmFor();
  try { if (to) sessionStorage.setItem(FACE_KEY, JSON.stringify({ to: { ...to, asking: false }, mark: benchMark(filmText(filmWithTyped() || film)) })); else sessionStorage.removeItem(FACE_KEY); } catch (err) { /* no store: this page only */ }
}
function faceRestore() {
  if (TEST_MODE || EMBED) return;
  try { const k = JSON.parse(sessionStorage.getItem(FACE_KEY) || 'null'); if (k && k.to && k.mark === markNow()) facesFor.set(placeNow(), k.to); } catch (err) { /* none */ }
}
const clock = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
/* what was put on the face last, and whether it is what is here */
export function onFaceWords(on, mark) {
  const v = on.v ? ' (version ' + on.v + ')' : '';
  if (on.off) return 'No longer on the face: it was put on at ' + clock(on.at) + v + ', and JEKray has taken it off or changed it since. ';
  return on.mark === mark ? 'On the face: this coating as it is now' + v + ', put on at ' + clock(on.at) + '. ' : 'On the face: this coating as it was at ' + clock(on.at) + v + '. It has changed here since. ';
}
/* the face's glass is not the one designed on here: what the coating reflects on each, at λ₀ and the smallest angle judged */
export function otherGlass(f, sub) {
  if (!sub) return '';
  const face = normFilm({ ...f, spec: { ...f.spec, sub } }), here = subLabelOf(f.spec.sub), there = subLabelOf(face.spec.sub);
  if (here === there) return '';
  const R = x => { const s = filmSpec(x); return dsFix(100 * stackR(x.layers, s.n0, s.ns, Math.cos(s.theta0 * Math.PI / 180), s.design, s.pol), 3) + '%'; };
  return 'That face is ' + there + ', where this coating reflects ' + R(face) + ' at ' + specNum(f.spec.design) + ' nm; on ' + here + ', as designed here, ' + R(f) + '. ';
}
function forShown() {
  const bar = document.getElementById('filmFor');
  if (!bar) return;
  const to = filmFor();
  bar.hidden = !to;
  if (!to) return;
  // put on the face from here, a copy; with a plan, the cloud's way too, which keeps it linked. (Made once: a button drawn
  // again as a box is left, by the press on that very button, would lose its click)
  if (!bar.firstChild) {
    bar.append(h('b'), ' ', proMark(h('button', { class: 'rt-btn', type: 'button', id: 'filmPut', title: 'A copy of this coating on that face, on the bench open in JEKray', onclick: () => putOnFace() }), 'put the coating on its face'),
      ...['filmOnFace', 'filmOtherGlass', 'filmForWords'].map(id => h('span', { id })), h('button', { class: 'rt-link', type: 'button', onclick: () => setFilmFor(null) }, 'Not for that face'));
  }
  const say = (el, words) => { if (el.textContent !== words) el.textContent = words; }, at = id => document.getElementById(id), put = at('filmPut');
  say(bar.firstChild, 'For JEKray: ' + to.label + '.');
  // (the badge on it is the button's own: its words alone are written)
  if (!put.firstChild || put.firstChild.nodeType !== 3) put.prepend('');
  put.firstChild.data = to.asking ? 'Asking JEKray…' : to.on ? 'Put it on again' : 'Put it on the face';
  put.disabled = !!to.asking;
  say(at('filmOnFace'), to.on ? onFaceWords(to.on, markNow()) : '');
  say(at('filmOtherGlass'), otherGlass(film, to.sub));
  say(at('filmForWords'), to.why || (to.on ? '' : designWhy('save to the cloud') ? 'It takes the bench open in JEKray. Closed since? Open the bench there again, or save this (File › Save as .coat) and choose A coating from a file (.coat)… in that face’s Coating list. With JEKrayPro, Save to cloud… puts it on the face and keeps it linked.'
    : 'Or save it to the cloud (File › Save to cloud…) and it goes onto that face linked to this coating.'));
}
/* whether the JEKray page that sent the face here is still that page: closed, or loaded again since (the face carries its own
   mark on its bench, so it is found again if that bench is the one open). Only when it can be told: that tab opened this one */
function benchTab(came) {
  try { const w = window.opener; return !w ? '' : w.closed || !/jekray/.test(w.location.pathname) ? 'closed' : w.performance.timeOrigin > came ? 'again' : ''; } catch (err) { return ''; }
}
const NOT_THERE = { closed: 'No bench with that face is open in JEKray: its tab has been closed.', again: 'JEKray has been loaded again since, and the bench open in it does not have that face.', '': 'No bench with that face is open in JEKray.' };
/* the coating as it stands onto the JEKray face it is for: a copy, sent to the page with that bench open, which answers.
   No answer in PUT_WAIT ms: the bench is not open (one that wakes later leaves it), and a .coat file is the way */
const PUT_WAIT = 2500;
export async function putOnFace() {
  if (!designPro('put the coating on its face')) return false;
  const to = filmFor();
  if (!to || to.asking) return false;
  const put = 'p' + Math.random().toString(36).slice(2, 10), sent = { mark: markNow(), v: filmLink && !filmLink.dirty ? filmLink.version : 0 };
  to.asking = true; forShown();
  const said = typeof BroadcastChannel !== 'function' ? null : await new Promise(res => {
    const ch = new BroadcastChannel('jek-film'), end = m => { ch.close(); clearTimeout(t); res(m); }, t = setTimeout(() => end(null), PUT_WAIT);
    ch.onmessage = e => { if (e.data && e.data.put === put && !e.data.coat) end(e.data); };
    ch.postMessage({ face: to.face, put, by: Date.now() + PUT_WAIT, coat: JSON.parse(filmText(film)), name: film.name });
  });
  to.asking = false;
  if (said && said.ok) { to.on = { ...sent, at: Date.now() }; to.why = ''; forShown(); toast('On ' + to.label + ' in JEKray, as a copy. Change it here and put it on again'); track('designer', 'film-put'); return true; }
  to.why = (said ? to.label + ' is no longer on the bench open in JEKray.' : NOT_THERE[benchTab(to.came)]) + ' Save it (File › Save as .coat), then choose A coating from a file (.coat)… in the face’s Coating list. ';
  forShown(); toast(to.why.trim().replace(/\.$/, ''), true);
  return false;
}
const filmJson = body => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export const filmCloudOn = () => accountsOn() && !!account;
/* the coating and its link kept together, in the autosave (io/earlier.js); the link beside it too, for a page from before */
function linkKeep() {
  if (TEST_MODE || EMBED) return;
  filmKeepNow();
  try { if (filmLink) localStorage.setItem(FILM_LINK_KEY, JSON.stringify(filmLink)); else localStorage.removeItem(FILM_LINK_KEY); } catch (err) { /* no store */ }
}
/* the link the autosave carries */
export function linkRestore() {
  if (TEST_MODE || EMBED) return;
  filmLink = savedLink();
  if (filmLink) delete filmLink.newer;
}
let filmOpening = null, undoGone = false;
/* (a newer version taken up, a Restore in Files: what comes after it says that Undo has nothing behind it now) */
const cloudToast = (msg, bad, action) => { if (undoGone) msg = msg.replace(/\.?$/, '. Undo starts again from here'); undoGone = false; toast(msg, bad, action); };
export const saver = cloudSaver({
  keptIn: 'File \u203a Earlier versions', historyIn: 'File \u203a History of this coating',
  openMine: (text, name) => openFilmData(JSON.parse(text), name),
  standing: link => cloudStanding(link), lookAgain, signIn: () => appHooks.openAccountMenu(),
  keeper: () => keeper, shown: () => savedShown(),
  thing: 'coating', api, link: () => filmLink, on: () => filmCloudOn() && !TEST_MODE, me: () => (account && account.user ? account.user.id : null),
  setLink: link => { filmLink = link; linkKeep(); cloudShown(); },
  content: () => filmText(film), name: () => film.name, setName: name => { film.name = name; render(); }, keep: linkKeep,
  say: () => {}, toast: cloudToast,
  open: (id, still) => filmCloudOpen(id, undefined, still), forget: () => { undoGone = forgetUndo(); }, typing: halfTyped,
  unlink: () => { toast('That coating is no longer in the cloud (it may be in the bin). This copy is kept in this browser.', true); setFilmLink(null); },
  ask: (head, words, answers) => filmConflict(words, answers),
  unask: () => { const d = document.getElementById('filmConflict'); if (d) d.close(); },
  lease: (was, take) => { if (filmLease.editing && !filmLease.held && !was && !take) filmLockAsk(); cloudShown(); },
  askLock: () => filmLockAsk(),
  saved: (link, opts) => {
    cloudShown();
    if (opts.same) return;
    if (opts.checkpoint && !opts.over) toast('Saved to the cloud, and kept as version ' + link.version + ' in its history');
    filmTell(link);
    if (opts.keepalive) link.thumbOld = true; else filmThumb(link, opts.checkpoint);
  }, picture: link => filmThumb(link, true),
  kept: (link, v) => toast('Saved. The one it was saved over is version ' + v + ' in this coating\u2019s history', false, { label: 'Open that version', fn: () => openCloudFilm(link.id, v) }),
  refused: (err, opts) => { if (!opts.quiet) designPro('save to the cloud'); },
  signedOut: () => { setAccount(null); fillAccount(); },
  release: (link, tab) => { fetch(API_BASE + '/v1/benches/' + link.id + '/lease?tab=' + tab, { method: 'DELETE', credentials: 'include', keepalive: true }).catch(() => {}); },
});
export const filmLease = saver.lease;
export const filmPush = opts => saver.push(opts);
export function setFilmLink(link) {
  if (filmLink && (!link || link.id !== filmLink.id)) saver.leaseStop(filmLink);
  saver.relink(link ? saver.linked(link) : null);
}
/* someone else has the coating open to edit: look, take over, or work on a copy */
function filmLockAsk() {
  const e = filmLease.editing, link = filmLink;
  if (!e || !link) return;
  let dlg = document.getElementById('filmLock');
  if (!dlg) { dlg = h('dialog', { class: 'rt-dialog', id: 'filmLock', 'aria-labelledby': 'filmLockTitle' }); document.body.append(dlg); }
  if (dlg.open) return;
  const done = () => dlg.close();
  dlg.replaceChildren(h('h2', { id: 'filmLockTitle' }, e.name + ' is editing this coating'),
    h('p', null, e.name + ' has “' + link.name + '” open to edit. You can look at it (changes you make stay in this browser), take over (what you have here is saved over theirs, which stays in its history), or carry on in a copy of your own.'),
    h('div', { class: 'rt-actions' },
      h('button', { class: 'rt-btn', type: 'button', id: 'flLook', onclick: done }, 'Look'),
      h('button', { class: 'rt-btn', type: 'button', id: 'flCopy', onclick: async () => { done(); await copier.keep(link); } }, 'Work on a copy'),
      h('button', { class: 'rt-btn primary', type: 'button', id: 'flTake', onclick: () => { done(); saver.takeOver(); } }, 'Take over')));
  dlg.showModal();
}
/* the workspaces a coating can be saved to */
const newPlaces = () => (account.workspaces || []).filter(w => w.kind !== 'institution' && w.active && ['owner', 'admin', 'editor'].includes(w.role || 'owner')), placeName = w => (w.kind === 'personal' ? 'My files' : w.name);
/* the coating as it is here, as a new cloud coating (io/cloud-copy.js) */
const copier = cloudCopier({
  tool: 'jekfilm', keeper: () => keeper, api, saver, link: () => filmLink, relink: link => setFilmLink(link), places: newPlaces, placeName, toast,
  name: () => film.name, setName: name => { film.name = name; render(); }, content: name => filmText(Object.assign({}, film, { name: name || film.name })),
  copied: link => filmThumb(link, true),
});
/* where the coating is, in the bar: its place in the cloud, or this browser */
export function cloudShown() {
  forShown();
  const on = accountsOn();
  saveShown(savesToCloud(), { cloud: 'Save the coating to the cloud, and a version in its history', file: 'Save the coating as a .coat file' }, cloudStanding(filmLink) === 'out');
  savedShown();
  for (const id of ['btnOpenFiles', 'btnCloudSave', 'btnCloudHist', 'cloudSep']) { const el = document.getElementById(id); if (el) el.hidden = !on; }
  const hist = document.getElementById('btnCloudHist');
  if (hist) hist.disabled = !filmLink;
  const b = document.getElementById('btnCloudSave');
  if (b) b.querySelector('.lbl').textContent = filmLink ? 'Save to cloud' : 'Save to cloud…';
}
/* ---------- saving ---------- */
export function filmCloudChanged() { forShown(); if (filmLink) { saver.edited(); cloudShown(); } }
/* saved elsewhere since it was opened here, and changed here too. One question; whichever is not chosen is kept. Closed
   without an answer, it stays in this browser and is saved nowhere until Save to cloud asks again */
function filmConflict(words, answers) {
  const link = filmLink;
  let dlg = document.getElementById('filmConflict');
  if (!dlg) { dlg = h('dialog', { class: 'rt-dialog', id: 'filmConflict', 'aria-labelledby': 'filmConflictTitle' }); document.body.append(dlg); }
  const done = () => dlg.close(), b = (label, fn, id) => h('button', { id, class: 'rt-btn', type: 'button', onclick: () => { done(); fn(); } }, label);
  dlg.replaceChildren(h('h2', { id: 'filmConflictTitle' }, 'Saved somewhere else'), h('p', null, words),
    h('div', { class: 'rt-actions' }, b('Open the newer one', answers.theirs), b('Keep mine as a copy', () => copier.keep(link)), b('Save mine over it', answers.mine, 'fcMine'), b('Decide later', () => later(), 'fcLater')));
  const later = () => toast('Your changes stay in this browser, and are not saved to the cloud until you choose: Save to cloud asks again.', true);
  dlg.oncancel = later;
  askOpen(dlg);
}
/* Save to the cloud: the linked coating saved as a version; one not in the cloud yet put there, named and placed */
export async function saveToCloud() {
  if (!designPro('save to the cloud')) return;
  if (filmLink) { await filmPush({ checkpoint: true }); return; }
  if (!account) return;
  if (!newPlaces().length) { designPro('save to the cloud'); return; }
  const forFace = filmFor(), at0 = placeNow();
  await folderWindow({
    title: 'Save to the cloud', app: 'jekfilm', name: film.name, at: forFace && forFace.ws ? { ws: forFace.ws, folder: forFace.folder } : folderOf(versionFrom.link),
    words: forFace ? 'This is the folder of the JEKray bench it is for. Saved here, it goes onto ' + forFace.label + ' and is in the Coating list of the bench’s other faces.' : 'In the folder of a JEKray bench, it is in the Coating list of that bench’s faces: a lens, a window, a prism. You can move it there later, in JEKsuite.',
    take: async at => {
      film.name = at.name;
      const b = await api('/v1/workspaces/' + at.ws + '/benches', Object.assign({ method: 'POST' }, filmJson({ name: at.name, folder_id: at.folder, content: filmText(film) })));
      // (another coating has come to be here meanwhile, from JEKray: this one is saved, and is not that one)
      if (placeNow() !== at0) { toast('Saved to the cloud: “' + (b.name || at.name) + '” is in ' + at.path); return; }
      setFilmLink({ id: b.id, ws: b.workspace_id || at.ws, folder: at.folder, version: b.version || 1, name: b.name || at.name, dirty: false });
      filmThumb(filmLink, true); filmTell(filmLink);
      render(); filmAutosave();
      toast('Saved to the cloud: “' + (b.name || at.name) + '” is in ' + at.path + ', and saves there as you work. Save keeps a version in its history'); track('cloud', 'film-new');
    },
  });
}
/* the bar's Save and Ctrl+S: to the cloud with JEKrayPro, else a file (io/cloud-save.js barSave) */
const savesToCloud = () => filmCloudOn() && !designWhy('save to the cloud');
export const saveCoating = () => barSave({ out: saver.outAtSave, settled: accountsOn() && !accountKnown ? accountLoaded : null, toCloud: savesToCloud, cloud: saveToCloud, file: saveFilmFile });
/* a coating saved: JEKray's tabs hear of it (io/film-coats.js), to offer its benches' faces the new version, or to
   list a new coating in their folder */
function filmTell(link) {
  if (typeof BroadcastChannel !== 'function' || !link) return;
  const to = filmFor();
  try {
    const ch = new BroadcastChannel('jek-film');
    ch.postMessage({ id: link.id, version: link.version, name: link.name, ws: link.ws, folder: link.folder || null, face: to ? to.face : null }); ch.close();
    if (to) { toast('Saved as version ' + link.version + ', and sent to ' + to.label + ' in JEKray, which keeps it linked'); setFilmFor(null); }
  } catch (err) { /* no channel: JEKray finds out when the bench is next opened */ }
}
/* ---------- the picture JEKsuite shows: the stack, and its reflectance across the band ---------- */
const FILM_THUMB_EVERY = 20000;
let thumbSoon = null;
export function filmThumbCanvas(f) {
  const W = 480, H = 300, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), C = filmCurves(f);
  g.fillStyle = '#1f2529'; g.fillRect(0, 0, W, H);
  // the stack, from the outside in, each layer's band as thick as its optical thickness, shaded by its index; the substrate below
  const sx = 24, sw = 96, top = 30, bot = H - 70, tot = f.layers.reduce((a, L) => a + L.n * L.d, 0) || 1;
  let y = top;
  for (const L of f.layers) { const hh = (bot - top) * L.n * L.d / tot, k = Math.min(1, (L.n - 1.3) / 1.1); g.fillStyle = `rgb(${Math.round(115 + 140 * k)}, ${Math.round(185 - 60 * k)}, ${Math.round(202 - 140 * k)})`; g.fillRect(sx, y, sw, Math.max(1, hh - 1)); y += hh; }
  g.fillStyle = '#d8dee3'; g.fillRect(sx, bot, sw, H - 24 - bot);
  // the curve: R against wavelength, its target dashed
  const px = 150, pw = W - px - 20, pt = 30, ph = H - 70, top100 = Math.min(1, Math.max(0.005, 1.15 * Math.max(...C.R0.filter(isFinite), ...C.want)));
  const X = i => px + pw * i / (C.nms.length - 1), Y = r => pt + ph * (1 - Math.min(1.05, r / top100));
  g.strokeStyle = 'rgba(255,255,255,0.15)'; g.lineWidth = 1; g.strokeRect(px, pt, pw, ph);
  g.setLineDash([6, 5]); g.strokeStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); C.want.forEach((r, i) => (i ? g.lineTo(X(i), Y(r)) : g.moveTo(X(i), Y(r)))); g.stroke(); g.setLineDash([]);
  g.strokeStyle = '#33b5d4'; g.lineWidth = 3; g.beginPath(); C.R0.forEach((r, i) => (i ? g.lineTo(X(i), Y(r)) : g.moveTo(X(i), Y(r)))); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.7)'; g.font = '15px sans-serif';
  g.fillText(Math.round(f.spec.lo) + '–' + Math.round(f.spec.hi) + ' nm', px, H - 22);
  g.fillText(f.layers.length + (f.layers.length === 1 ? ' layer' : ' layers'), sx, H - 6);
  return cv;
}
async function filmThumb(link, force) {
  if (!link || TEST_MODE) return;
  link.thumbOld = true;                    // (until this one is there: sent as the page is looked away from, io/cloud-save.js)
  const wait = FILM_THUMB_EVERY - (Date.now() - (link.thumbAt || 0));
  clearTimeout(thumbSoon);
  if (!force && wait > 0) { thumbSoon = setTimeout(() => { if (filmLink === link) filmThumb(link, true); }, wait); return; }       // (too soon after the last: the last changes' own picture follows)
  link.thumbAt = Date.now();
  const blob = await new Promise(res => filmThumbCanvas(film).toBlob(res, 'image/webp', 0.85));
  if (!blob || filmLink !== link) return;
  try { await api('/v1/benches/' + link.id + '/thumb', { method: 'PUT', headers: { 'Content-Type': blob.type }, body: blob }); link.thumbOld = false; }
  catch (err) { link.thumbAt = 0; }
}
/* ---------- opening ---------- */
const OTHER_APPS = { jekray: ['/jek/tools/jekray.html', 'jekray', 'a JEKray bench', 'JEKray'], jekion: ['/jek/tools/jekion.html', 'jekion', 'a JEKion bench', 'JEKion'], jekcad: ['/jek/tools/jekcad.html', 'jekcad', 'a JEKcad part studio', 'JEKcad'] };
/* still: asked once it has come, before it takes the place of the one here (io/cloud-save.js). True when it did */
async function filmCloudOpen(id, version, still) {
  const b = await api('/v1/benches/' + id + (version ? '/versions/' + version : ''));
  if (still && !still()) return false;
  const meta = version ? await api('/v1/benches/' + id) : b;
  // its content decides: a coating saved by an API from before JEKfilm is marked JEKray's, and opens here all the same
  let fmt = null;
  try { fmt = JSON.parse(b.content).format; } catch (err) { /* not JSON: another app's */ }
  if (meta.tool !== 'jekfilm' && fmt !== 'jekfilm') {
    const a = OTHER_APPS[fmt === 'jekcad' ? 'jekcad' : meta.tool] || OTHER_APPS.jekray, w = window.open(a[0] + '#cloud=' + id + (version ? '@' + version : ''), a[1]);
    if (w) w.focus(); toast('“' + meta.name + '” is ' + a[2] + ': opened in ' + a[3]); return;
  }
  let d = null;
  try { d = JSON.parse(b.content); } catch (err) { toast('That coating could not be read', true); return; }
  const left = saver.tookPlace(), face = !version && filmLink && filmLink.id === id ? filmFor() : null;       // (the same coating, a newer version of it: for the same face)
  filmOpening = version ? null : meta.id;
  try { if (!openFilmData(Object.assign(d, { name: version ? versionName(meta.name, version) : meta.name }))) return; } finally { filmOpening = null; }
  // an old version opens as a copy: Save to the cloud makes it a coating of its own
  if (version) { setFilmLink(null); toast(openedOld(meta.name, version, 'coating'), false, { label: 'Open the newest', fn: () => openCloudFilm(meta.id) }); }
  else { setFilmLink({ id: meta.id, ws: meta.workspace_id, folder: meta.folder_id || null, version: meta.version, name: meta.name, dirty: false }); }
  left(version ? null : meta.id, version ? versionName(meta.name, version) : meta.name);
  if (face) setFilmFor(face);
  filmAutosave(); track('cloud', 'film-open');
  return true;
}
/* a cloud coating by its id (#cloud=<id>, or #cloud=<id>@<version> for a copy of a version) */
export async function openCloudFilm(id, version) {
  if (!accountsOn()) return;
  // that very one is here, with changes not in the cloud yet: they go up (or the person is asked), and it stays
  if (!version && filmLink && filmLink.id === id && filmLink.dirty) { filmPush({ checkpoint: true, quiet: true }); return; }
  if (!version && await saver.openUnsent(id)) return;
  const again = !version && !!filmLink && filmLink.id === id;
  try { await filmCloudOpen(id, version); if (again) forgetUndo(); }
  catch (err) { toast(err.status === 401 ? 'Sign in, top right, to open that coating' : err.status === 404 ? 'That coating is not available to you' : err.message, true); }
}
/* JEKsuite, in its own tab, at the files */
export function openSpace(at = 'files') {
  track('view', 'film-space');
  const w = window.open(SPACE_URL + '#' + at, 'jeksuite'); if (w) w.focus();
}
export function wireCloud() {
  // JEKray says when a coating put on a face is no longer there (an Undo, another chosen), and when it is back
  if (!TEST_MODE && !EMBED && typeof BroadcastChannel === 'function') new BroadcastChannel('jek-film').addEventListener('message', e => {
    const m = e.data || {};
    if (!m.face || typeof m.on !== 'boolean') return;
    for (const to of facesFor.values()) if (to.face === m.face && to.on) { to.on.off = !m.on; forShown(); faceKeep(); }
  });
  wireSavedLine({ saver, viewer: viewsOnly, name: () => film.name, room: () => keeper.room(), toCloud: savesToCloud });
  linkRestore(); faceRestore();
  window.addEventListener('pagehide', faceKeep); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') faceKeep(); });
  Object.assign(appHooks, { signedOutOf: () => saver.sayOut(), filmLinked: () => !!filmLink, filmLink: () => filmLink, filmPlaced: (text, name) => { saver.leave(text, name, filmOpening); forShown(); },
    filmBack: (at, text, name) => { if (at !== placeNow()) saver.sendLeft(filmLink, text, name); saver.backTo(at); stayNoteOff('cut'); forShown(); }, filmCloudShown: cloudShown });
  document.getElementById('btnCloudSave').addEventListener('click', saveToCloud);
  document.getElementById('btnOpenFiles').addEventListener('click', () => openFromFiles({ app: 'jekfilm', tools: ['jekfilm'], link: filmLink, words: 'Your coatings in the cloud, and your teams\u2019.', empty: 'No coatings in this folder.' }));
  document.getElementById('btnSave').addEventListener('click', saveCoating);
  // its history, on JEKsuite, with the last changes made here in it
  document.getElementById('btnCloudHist').addEventListener('click', () => { if (!filmLink) return; if (filmLink.dirty) filmPush({ quiet: true }); openSpace('history=' + filmLink.id); });
  wireSwitcher('jekfilm', { signedIn: () => !!account });
  saver.wire();                      // (the page hidden or closed, the browser's other tabs: io/cloud-save.js)
  window.addEventListener('online', () => { if (filmLink && filmLink.dirty) filmPush({ quiet: true }); });
  // a coating restored with the page takes its lease, and sends what waits, once the account is known: as the page opens, or when
  // the API can be reached again (io/account.js)
  appHooks.accountLoadedHere = () => { if (account && filmLink && !filmLease.held && !filmLease.timer) saver.leaseStart(); if (account && filmLink && filmLink.dirty) filmPush({ quiet: true }); };
  cloudShown();
}
