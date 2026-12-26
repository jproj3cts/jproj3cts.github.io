import { EMBED, TEST_MODE } from '../../../shared/core/runtime.js';
import { appHooks } from '../../../shared/core/app-hooks.js';
import { designPro, designWhy, proMark } from '../../../shared/ui/pro.js';
import { track } from '../../../shared/io/usage.js';
import { API_BASE, account, accountKnown, accountLoaded, accountsOn, cloudStanding, lookAgain, api, fillAccount, setAccount } from '../../../shared/io/account.js';
import { h } from '../../../shared/ui/dom.js';
import { filmCurves, filmText } from '../../../shared/core/film.js';
import { film, forgetUndo, render } from '../ui/designer.js';
import { setStatus, toast } from '../ui/bar.js';
import { filmAutosave, filmKeepNow, openFilmData, saveFilmFile, savedLink } from './files.js';
import { placeNew, placeNow } from '../../../shared/core/bench-place.js';
import { askOpen, barSave, cloudSaver, openedOld, saveShown, versionName } from '../../../shared/io/cloud-save.js';
import { cloudCopier } from '../../../shared/io/cloud-copy.js';

/* ==========================================================================
   Coatings in the cloud: the same accounts, workspaces, folders and API as every JEK app's benches, so a coating sits
   in a folder beside the benches that use it, with its history, forks and the bin, all on JEKsuite. The API keeps a
   coating's tool from its content (format 'jekfilm'): it opens here, and no other app's file saves over it. Keeping a
   coating in the cloud is JEKrayPro's (the API refuses it otherwise, 402). A coating opened from, or saved to, the
   cloud stays linked to it (filmLink: its id, workspace, the version this copy is based on): changes save themselves
   after 30 seconds and when the page is hidden, Save to cloud keeps a version in its history. When and how, and what
   happens when the cloud has moved on, is io/cloud-save.js, the same for every app.
   ========================================================================== */
const FILM_LINK_KEY = 'jek-film-cloud-link';
export const SPACE_URL = '/jek/tools/jeksuite.html';
export let filmLink = null;
/* the JEKray face this coating is designed for (#design=…): { face, label, ws, folder }, until it goes back */
export let filmFor = null;
export function setFilmFor(v) { filmFor = v; forShown(); }
function forShown() {
  const bar = document.getElementById('filmFor');
  if (!bar) return;
  bar.hidden = !filmFor;
  // put on the face from here, a copy; with a plan, the cloud's way too, which keeps it linked
  const put = proMark(h('button', { class: 'rt-btn', type: 'button', id: 'filmPut', title: 'A copy of this coating on that face, on the bench open in JEKray', onclick: () => putOnFace() }, 'Put it on the face'), 'put the coating on its face');
  const words = designWhy('save to the cloud') ? 'It takes the bench open in JEKray. Closed since? Save it (File › Save as .coat) and choose A coating from a file (.coat)… in that face’s Coating list. With JEKrayPro, Save to cloud… puts it on the face and keeps it linked.'
    : 'Or save it to the cloud (File › Save to cloud…) and it goes onto that face linked to this coating.';
  if (filmFor) bar.replaceChildren(h('b', null, 'For JEKray: ' + filmFor.label + '. '), put, words,
    h('button', { class: 'rt-link', type: 'button', onclick: () => setFilmFor(null) }, 'Not for that face'));
}
/* the coating as it stands onto the JEKray face it is for: a copy, sent to the page with that bench open, which answers.
   No answer in PUT_WAIT ms: the bench is not open (one that wakes later leaves it), and a .coat file is the way */
const PUT_WAIT = 2500;
export async function putOnFace() {
  if (!filmFor) return false;
  if (!designPro('put the coating on its face')) return false;
  const to = filmFor, put = 'p' + Math.random().toString(36).slice(2, 10);
  const said = typeof BroadcastChannel !== 'function' ? null : await new Promise(res => {
    const ch = new BroadcastChannel('jek-film'), end = m => { ch.close(); clearTimeout(t); res(m); }, t = setTimeout(() => end(null), PUT_WAIT);
    ch.onmessage = e => { if (e.data && e.data.put === put && !e.data.coat) end(e.data); };
    ch.postMessage({ face: to.face, put, by: Date.now() + PUT_WAIT, coat: JSON.parse(filmText(film)), name: film.name });
  });
  if (said && said.ok) { toast('On ' + to.label + ' in JEKray, as a copy. Change it here and put it on again'); track('designer', 'film-put'); return true; }
  toast((said ? to.label + ' is no longer on the bench open in JEKray.' : 'No bench with that face is open in JEKray.') + ' Save it (File › Save as .coat), then choose A coating from a file (.coat)… in the face’s Coating list', true);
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
let filmOpening = false;
const filmStatus = text => setStatus(text && text[0].toLowerCase() + text.slice(1));
export const saver = cloudSaver({
  keptIn: 'File \u203a Earlier versions', historyIn: 'File \u203a History of this coating',
  openMine: (text, name) => openFilmData(JSON.parse(text), name),
  standing: link => cloudStanding(link), lookAgain, signIn: () => appHooks.openAccountMenu(),
  thing: 'coating', api, link: () => filmLink, on: () => filmCloudOn() && !TEST_MODE, me: () => (account && account.user ? account.user.id : null),
  setLink: link => { filmLink = link; linkKeep(); cloudShown(); },
  content: () => filmText(film), name: () => film.name, setName: name => { film.name = name; render(); }, keep: linkKeep,
  say: filmStatus, toast,
  open: (id, still) => filmCloudOpen(id, undefined, still), forget: () => forgetUndo(),
  unlink: () => { toast('That coating is no longer in the cloud (it may be in the bin). This copy is kept in this browser.', true); setFilmLink(null); },
  ask: (head, words, answers) => filmConflict(words, answers),
  unask: () => { const d = document.getElementById('filmConflict'); if (d) d.close(); },
  lease: (was, take) => { if (filmLease.editing && !filmLease.held && !was && !take) filmLockAsk(); cloudShown(); },
  askLock: () => filmLockAsk(),
  saved: (link, opts) => {
    cloudShown();
    if (opts.same) return;
    if (opts.checkpoint && !opts.over) toast('Saved to the cloud, as version ' + link.version);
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
const newPlaces = () => (account.workspaces || []).filter(w => w.kind !== 'institution' && w.active && ['owner', 'admin', 'editor'].includes(w.role || 'owner')), placeName = w => (w.kind === 'personal' ? 'My benches' : w.name);
/* the coating as it is here, as a new cloud coating (io/cloud-copy.js) */
const copier = cloudCopier({
  api, saver, link: () => filmLink, relink: link => setFilmLink(link), places: newPlaces, placeName, toast,
  name: () => film.name, setName: name => { film.name = name; render(); }, content: name => filmText(Object.assign({}, film, { name: name || film.name })),
  copied: link => filmThumb(link, true),
});
/* where the coating is, in the bar: its place in the cloud, or this browser */
export function cloudShown() {
  const halted = filmLink && saver.stand();
  forShown();
  const on = accountsOn();
  saveShown(savesToCloud(), { cloud: 'Save the coating to the cloud, and a version in its history', file: 'Save the coating as a .coat file' });
  for (const id of ['btnCloudSave', 'btnCloudHist', 'cloudSep']) { const el = document.getElementById(id); if (el) el.hidden = !on; }
  const where = document.getElementById('filmWhere');
  if (where) where.textContent = filmLink ? 'In the cloud' + (halted === 'out' ? ', signed out' : filmLease.editing && !filmLease.held ? ', ' + filmLease.editing.name + ' is editing' : filmLink.dirty ? ', not saved yet' : '') : /\(version \d+\)$/.test(film.name) ? 'A copy, in this browser: not in the cloud' : 'In this browser';
  const hist = document.getElementById('btnCloudHist');
  if (hist) hist.disabled = !filmLink;
  const b = document.getElementById('btnCloudSave');
  if (b) b.querySelector('.lbl').textContent = filmLink ? 'Save to cloud' : 'Save to cloud…';
}
/* ---------- saving ---------- */
export function filmCloudChanged() { if (filmLink) { saver.edited(); cloudShown(); } }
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
  const places = newPlaces();
  if (!places.length) { designPro('save to the cloud'); return; }
  let dlg = document.getElementById('filmCloudNew');
  if (dlg) dlg.remove();
  const name = h('input', { type: 'text', id: 'filmCloudName', value: film.name, spellcheck: 'false', maxlength: '120' });
  const where = h('select', { id: 'filmCloudWhere' }, ...places.map(w => h('option', { value: w.id }, w.kind === 'personal' ? 'My benches' : w.name)));
  const wantFolder = filmFor && places.some(w => w.id === filmFor.ws) ? filmFor.folder : null;
  if (filmFor && places.some(w => w.id === filmFor.ws)) where.value = filmFor.ws;
  // the workspace's folders, each by its path, to put the coating beside the benches it is for
  const folder = h('select', { id: 'filmCloudFolder' }, h('option', { value: '' }, 'The top folder'));
  const fillFolders = async () => {
    folder.replaceChildren(h('option', { value: '' }, 'The top folder'));
    try {
      const fs = (await api('/v1/workspaces/' + where.value + '/folders')).folders || [], byId = new Map(fs.map(f => [f.id, f]));
      const path = f => { const out = []; for (let x = f, i = 0; x && i < 20; x = byId.get(x.parent_id), i++) out.unshift(x.name); return out.join(' › '); };
      for (const [id, p] of fs.map(f => [f.id, path(f)]).sort((x, y) => x[1].localeCompare(y[1]))) folder.append(h('option', { value: id }, p));
      if (wantFolder && where.value === filmFor.ws && fs.some(f => f.id === wantFolder)) folder.value = wantFolder;
    } catch (err) { /* the top folder only */ }
  };
  where.addEventListener('change', fillFolders); fillFolders();
  const go = h('button', { class: 'rt-btn primary', type: 'button', id: 'filmCloudMake' }, 'Save');
  dlg = h('dialog', { class: 'rt-dialog', id: 'filmCloudNew', 'aria-labelledby': 'filmCloudNewTitle' },
    h('h2', { id: 'filmCloudNewTitle' }, 'Save to cloud'),
    h('div', { class: 'rt-rows' }, h('div', { class: 'rt-f wide' }, h('label', { for: 'filmCloudName' }, 'Name'), name), h('div', { class: 'rt-f wide' }, h('label', { for: 'filmCloudWhere' }, 'In'), where),
      h('div', { class: 'rt-f wide' }, h('label', { for: 'filmCloudFolder' }, 'Folder'), folder)),
    h('p', { class: 'rt-subsmall' }, filmFor ? 'The bench’s own folder is chosen, so its faces’ Coating lists offer it. It saves as you work, with its history on JEKsuite.' : 'Keep it in the folder of the benches it is for. It saves as you work, with its history on JEKsuite.'),
    h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => dlg.close() }, 'Cancel'), go));
  document.body.append(dlg);
  go.addEventListener('click', async () => {
    go.disabled = true;
    const nm = name.value.trim() || 'Untitled coating';
    try {
      film.name = nm;
      const b = await api('/v1/workspaces/' + where.value + '/benches', Object.assign({ method: 'POST' }, filmJson({ name: nm, folder_id: folder.value || null, content: filmText(film) })));
      dlg.close();
      setFilmLink({ id: b.id, ws: b.workspace_id || where.value, folder: folder.value || null, version: b.version || 1, name: b.name || nm, dirty: false });
      filmThumb(filmLink, true); filmTell(filmLink);
      render(); filmAutosave();
      setStatus('saved'); toast('Saved to the cloud: it is on JEKsuite with your benches'); track('cloud', 'film-new');
    } catch (err) {
      go.disabled = false;
      toast(err.status === 402 ? 'Coatings in the cloud need JEKrayPro.' : 'Could not save it: ' + err.message, true);
    }
  });
  dlg.showModal(); name.select();
}
/* the bar's Save and Ctrl+S: to the cloud with JEKrayPro, else a file (io/cloud-save.js barSave) */
const savesToCloud = () => filmCloudOn() && !designWhy('save to the cloud');
export const saveCoating = () => barSave({ out: saver.outAtSave, settled: accountsOn() && !accountKnown ? accountLoaded : null, toCloud: savesToCloud, cloud: saveToCloud, file: saveFilmFile });
/* a coating saved: JEKray's tabs hear of it (io/film-coats.js), to offer its benches' faces the new version, or to
   list a new coating in their folder */
function filmTell(link) {
  if (typeof BroadcastChannel !== 'function' || !link) return;
  try {
    const ch = new BroadcastChannel('jek-film');
    ch.postMessage({ id: link.id, version: link.version, name: link.name, ws: link.ws, folder: link.folder || null, face: filmFor ? filmFor.face : null }); ch.close();
    if (filmFor) { toast('Saved, and on ' + filmFor.label + ' in JEKray'); setFilmFor(null); }
  } catch (err) { /* no channel: JEKray finds out when the bench is next opened */ }
}
/* ---------- the picture JEKsuite shows: the stack, and its reflectance across the band ---------- */
const FILM_THUMB_EVERY = 5 * 60000;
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
  const px = 150, pw = W - px - 20, pt = 30, ph = H - 70, top100 = Math.min(1, Math.max(0.005, 1.15 * Math.max(...C.R0, ...C.want)));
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
  if (!force && Date.now() - (link.thumbAt || 0) < FILM_THUMB_EVERY) return;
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
  filmOpening = !version;
  try { if (!openFilmData(Object.assign(d, { name: version ? versionName(meta.name, version) : meta.name }))) return; } finally { filmOpening = false; }
  // an old version opens as a copy: Save to the cloud makes it a coating of its own
  if (version) { setFilmLink(null); toast(openedOld(meta.name, version, 'coating'), false, { label: 'Open the newest', fn: () => openCloudFilm(meta.id) }); }
  else { setFilmLink({ id: meta.id, ws: meta.workspace_id, folder: meta.folder_id || null, version: meta.version, name: meta.name, dirty: false }); setStatus(''); }
  filmAutosave(); track('cloud', 'film-open');
  return true;
}
/* a cloud coating by its id (#cloud=<id>, or #cloud=<id>@<version> for a copy of a version) */
export async function openCloudFilm(id, version) {
  if (!accountsOn()) return;
  // that very one is here, with changes not in the cloud yet: they go up (or the person is asked), and it stays
  if (!version && filmLink && filmLink.id === id && filmLink.dirty) { filmPush({ checkpoint: true, quiet: true }); return; }
  const again = !version && !!filmLink && filmLink.id === id;
  try { await filmCloudOpen(id, version); if (again) forgetUndo(); }
  catch (err) { toast(err.status === 401 ? 'Sign in, top right, to open that coating' : err.status === 404 ? 'That coating is not available to you' : err.message, true); }
}
/* JEKsuite, in its own tab, at JEKfilm's page: every coating, in its folders */
export function openSpace(at = 'app=jekfilm') {
  track('view', 'film-space');
  const w = window.open(SPACE_URL + '#' + at, 'jeksuite'); if (w) w.focus();
}
export function wireCloud() {
  linkRestore();
  Object.assign(appHooks, { signedOutOf: () => saver.sayOut(), filmLinked: () => !!filmLink, filmLink: () => filmLink, filmPlaced: (text, name) => { if (filmOpening) placeNew(filmLink); else saver.leave(text, name); },
    filmBack: (at, text, name) => { if (at !== placeNow()) saver.sendLeft(filmLink, text, name); saver.backTo(at); }, filmCloudShown: cloudShown });
  document.getElementById('btnCloudSave').addEventListener('click', saveToCloud);
  document.getElementById('btnSave').addEventListener('click', saveCoating);
  // its history, on JEKsuite, with the last changes made here in it
  document.getElementById('btnCloudHist').addEventListener('click', () => { if (!filmLink) return; if (filmLink.dirty) filmPush({ quiet: true }); openSpace('history=' + filmLink.id); });
  document.getElementById('btnSpace').addEventListener('click', e => { if (accountsOn()) { e.preventDefault(); openSpace(); } });
  saver.wire();                      // (the page hidden or closed, the browser's other tabs: io/cloud-save.js)
  window.addEventListener('online', () => { if (filmLink && filmLink.dirty) filmPush({ quiet: true }); });
  // a coating restored with the page takes its lease once the account is known
  Promise.resolve().then(() => { if (accountLoaded) accountLoaded.then(() => { if (filmLink && !filmLease.held && !filmLease.timer) saver.leaseStart(); if (filmLink && filmLink.dirty) filmPush({ quiet: true }); }); });
  cloudShown();
}
