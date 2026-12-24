import { EMBED, TEST_MODE } from '../../../shared/core/runtime.js';
import { appHooks } from '../../../shared/core/app-hooks.js';
import { designPro, designWhy, needsShown } from '../../../shared/ui/pro.js';
import { track } from '../../../shared/io/usage.js';
import { h } from '../../../shared/ui/dom.js';
import { app, closeMenus, emit, fileText, setStatus, toast, toastOffStaying } from '../ui/app.js';
import { copyHere } from './unfinished.js';
import { plainView } from '../ui/view3d.js';
import { keepWorkNow, openDocData, saveFile, savedLink, scheduleSave } from './files.js';
import { API_BASE, account, accountKnown, accountLoaded, accountsOn, api, fillAccount, setAccount } from '../../../shared/io/account.js';
import { cadSignIn } from './cad-account.js';
import { placeNow } from '../../../shared/core/bench-place.js';
import { askOpen, barSave, cloudSaver, hereSays, openedOld, savePlace, saveShown, versionName } from '../../../shared/io/cloud-save.js';

export let cloud = null, cloudOpening = false;       // the cloud document this one is linked to, and while one is being opened
const setCloud = v => { cloud = v; }, setCloudOpening = v => { cloudOpening = v; };

/* ==========================================================================
   Cloud documents, as JEKion's benches: the same accounts, workspaces and API, so a person's JEKsuite holds every
   app's work, each marked with its app (the API keeps a bench's tool from its content: a .jekcad is JEKcad's for good).
   A bench opened from, or saved to, the cloud stays linked to it: `cloud` holds its id, workspace and the version
   this copy is based on. Edits save themselves at most every 30 seconds and when the page is hidden; Save to cloud
   also keeps a version in its history. When and how it is saved, what happens when the cloud has moved on, and the
   editing lease are io/cloud-save.js, the same for every app (JEKray's folder). Offline, it stays
   in this browser's autosave and goes up when the connection returns: the link is kept with the autosave.
   ========================================================================== */
const CLOUD_KEY = 'jek-cad-cloud-link';
const OTHER_APPS = { jekray: ['/jek/tools/jekray.html', 'JEKray'], jekion: ['/jek/tools/jekion.html', 'JEKion'], jekfilm: ['/jek/tools/jekfilm.html', 'the Coating designer'] };
const jsonBody = body => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export const cloudOn = () => accountsOn() && !!account;
/* the Part Studio and its link kept together, in the autosave (io/earlier.js); the link beside it too, for a page from before */
function cloudKeep() {
  if (TEST_MODE || EMBED) return;
  keepWorkNow();
  try { if (cloud) localStorage.setItem(CLOUD_KEY, JSON.stringify(cloud)); else localStorage.removeItem(CLOUD_KEY); } catch (err) { /* no store */ }
  // JEKsuite is told, in the store the apps share, that this one is a part studio: an API from before JEKcad marks it
  // JEKray's, and JEKsuite goes by this note (as it goes by a bench's content) where the mark is behind
  try { if (cloud && cloud.id) { const k = 'jeksuite-tools', m = JSON.parse(localStorage.getItem(k)) || {}; if (m[cloud.id] !== 'jekcad') { m[cloud.id] = 'jekcad'; localStorage.setItem(k, JSON.stringify(m)); } } } catch (err) { /* no store */ }
}
/* the link the autosave carries. (One from before it did is not known to be this Part Studio's: every tab kept its own there) */
export function cloudRestore() {
  if (TEST_MODE || EMBED) return;
  const l = savedLink();
  if (l && l.id) { delete l.newer; setCloud(l); }
}
function setName(name) { app.file.name = name; document.getElementById('docName').value = name; }
const cloudContent = () => fileText();
export const saver = cloudSaver({
  thing: 'Part Studio', api, link: () => cloud, on: () => cloudOn() && !TEST_MODE, me: () => (account && account.user ? account.user.id : null),
  setLink: link => { setCloud(link); cloudKeep(); cloudSay(link ? link.dirty ? 'Saving to the cloud shortly' : 'Saved to the cloud' : ''); cloudGates(); },
  content: cloudContent, name: () => app.file.name, setName, keep: cloudKeep, say: text => cloudSay(text), toast,
  open: (id, still) => cloudOpen(id, undefined, still), stay: () => stayAsSeen(), forget: () => undoFromHere(),
  atWork: () => !!(app.sketch || app.editing),       // (a sketch or a panel that is open is not in the document yet)
  unlink: () => { toast('That Part Studio is no longer in the cloud (it may be in the bin). This copy is kept in this browser.', true); cloudLink(null); },
  ask: (head, words, answers) => cloudConflict(words, answers),
  unask: () => document.getElementById('cloudConflict').close(),
  lease: (was, take) => { if (lease.editing && !lease.held && !was && !take) lockAsk(); },
  askLock: () => lockAsk(),
  saved: (link, opts) => { if (!link.dirty) markSaved(); if (opts.keepalive) link.thumbOld = true; else if (!opts.same) cloudThumb(link, opts.checkpoint); }, picture: link => cloudThumb(link, true),
  kept: (link, v) => toast('Saved. The one it was saved over is version ' + v + ' in this Part Studio\u2019s history', false, { label: 'Open that version', fn: () => openCloudBench(link.id, v) }),
  refused: (err, opts) => { if (!opts.quiet) toast('Saving to the cloud needs JEKrayPro: subscribe from the account menu. This Part Studio is still kept in this browser.', true); },
  signedOut: () => { setAccount(null); fillAccount(); },
  release: (link, tab) => { fetch(API_BASE + '/v1/benches/' + link.id + '/lease?tab=' + tab, { method: 'DELETE', credentials: 'include', keepalive: true }).catch(() => {}); },
});
const lease = saver.lease, markSaved = () => { app.unsaved = false; emit('saved'); };
export const cloudPush = opts => saver.push(opts);
export const cloudChanged = () => {
  if (cloudOpening) return;
  saver.edited();
  // (the line went on saying "Saved to the cloud" until the save, up to half a minute on)
  if (cloud && savesToCloud() && !cloud.newer && !(lease.editing && !lease.held) && navigator.onLine !== false) cloudSay('Changed, saving shortly');
};          // (opening replaces the Part Studio: not an edit of the old link)
export function cloudLink(link) {
  if (cloud && (!link || link.id !== cloud.id)) saver.leaseStop(cloud);
  saver.relink(link ? saver.linked(link) : null);
  if (link) { copyHere(false); markSaved(); }                            // (as it is in the cloud: the first save, a copy, a fork)
}
function cloudSay(text) { setStatus(cloud ? text : hereSays(app.file.name)); }
/* someone else is editing the bench just opened: look, take over, or work on a copy */
function lockAsk() {
  const dlg = document.getElementById('cloudLockDialog'), e = lease.editing, link = cloud;
  if (!dlg || !e || dlg.open) return;
  document.getElementById('cloudLockText').textContent = e.name + ' has “' + link.name + '” open to edit. You can look at it (changes you make stay in this browser), take over (what you have here is saved over theirs, which stays in its history), or carry on in a copy of your own.';
  const done = () => dlg.close();
  document.getElementById('clLook').onclick = done;
  document.getElementById('clTake').onclick = () => { done(); saver.takeOver(); };
  document.getElementById('clCopy').onclick = async () => { done(); await keepAsCopy(link, ' (my copy)'); };
  dlg.showModal();
}
/* ---------- saving ---------- */
export const personalWs = () => account && (account.workspaces.find(w => w.kind === 'personal') || account.workspaces[0]);
const placeName = w => (w.kind === 'personal' ? 'My benches' : w.name);
/* the workspaces a bench can be saved to: the person's own, and a team they edit in with a plan */
const newPlaces = () => (account ? account.workspaces : []).filter(w => w.kind === 'personal' || (w.kind !== 'institution' && w.active && ['owner', 'admin', 'editor'].includes(w.role || 'owner')));
/* Save to cloud: a new cloud bench, or a kept version of the linked one */
async function cloudSave() {
  if (!cloudOn()) { cadSignIn('cloud', 'save this Part Studio to the cloud'); return; }
  if (!designPro('save to the cloud')) return;
  if (cloud) { if ((await cloudPush({ checkpoint: true })) === true) toast('Saved to the cloud, and kept in its history'); return; }
  newCloudBench(savePlace(newPlaces()));
}
/* the bar's Save and Ctrl+S: to the cloud with JEKrayPro, else a file (io/cloud-save.js barSave) */
export const savesToCloud = () => cloudOn() && !designWhy('save to the cloud');
export const saveBench = () => barSave({ settled: accountsOn() && !accountKnown ? accountLoaded : null, toCloud: savesToCloud, cloud: cloudSave, file: saveFile });
/* the bench put in the cloud, in My benches or in a team: asked where it goes and its name */
export function newCloudBench(ws) {
  if (!cloudOn()) return;
  const places = newPlaces();
  if (!places.length) return;
  let dlg = document.getElementById('cloudNewDialog');
  if (dlg) dlg.remove();
  const name = h('input', { type: 'text', id: 'cloudNewName', value: app.file.name || 'Part Studio 1', spellcheck: 'false', maxlength: '120' });
  const where = h('select', { id: 'cloudNewWhere' }, ...places.map(w => h('option', { value: w.id }, placeName(w))));
  where.value = places.some(w => w.id === ws) ? ws : places[0].id;
  const note = h('p', { class: 'rt-subsmall' });
  const sayWhere = () => { const w = places.find(x => x.id === where.value); note.textContent = (w.kind === 'personal' ? 'Yours alone, in My benches on JEKsuite' : 'Shared with everyone in ' + w.name + ', who can open and edit it as their role allows') + '. It then saves there as you work, and JEKsuite lists it too, marked JEKcad.'; };
  where.addEventListener('change', sayWhere); sayWhere();
  const go = h('button', { class: 'rt-btn primary', type: 'button', id: 'cloudNewMake' }, 'Save');
  dlg = h('dialog', { class: 'rt-dialog', id: 'cloudNewDialog', 'aria-labelledby': 'cloudNewTitle' },
    h('h2', { id: 'cloudNewTitle' }, 'Save to the cloud'),
    h('div', { class: 'rt-rows' }, h('div', { class: 'rt-f wide' }, h('label', { for: 'cloudNewName' }, 'Name'), name), h('div', { class: 'rt-f wide' }, h('label', { for: 'cloudNewWhere' }, 'In'), where)),
    note,
    h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => dlg.close() }, 'Cancel'), go));
  document.body.append(dlg);
  go.addEventListener('click', async () => {
    const wsId = where.value, nm = name.value.trim() || 'Part Studio 1';
    go.disabled = true;
    try {
      setName(nm); scheduleSave();
      const b = await api('/v1/workspaces/' + wsId + '/benches', Object.assign({ method: 'POST' }, jsonBody({ name: nm, content: cloudContent() })));
      dlg.close();
      const w = places.find(x => x.id === wsId);
      cloudLink({ id: b.id, ws: b.workspace_id, version: b.version, name: b.name, dirty: false });
      cloudThumb(cloud, true);
      track('save', 'cad-cloud');
      toast('Saved to the cloud: “' + b.name + '” is in ' + placeName(w) + ', and saves there as you work');
    } catch (err) {
      go.disabled = false;
      toast(err.status === 402 ? (places.find(x => x.id === wsId).kind === 'personal' ? 'Documents in the cloud need JEKrayPro.' : 'That team has no active plan.') : 'Could not save the Part Studio: ' + err.message, true);
    }
  });
  dlg.showModal();
  name.select();
}
/* this Part Studio kept as a copy of its own in the same workspace (a conflict, or someone else's lease) */
async function keepAsCopy(link, suffix) {
  try {
    const b = await api('/v1/workspaces/' + link.ws + '/benches', Object.assign({ method: 'POST' }, jsonBody({ name: app.file.name + suffix, content: cloudContent() })));
    setName(b.name);
    cloudLink({ id: b.id, ws: b.workspace_id, version: b.version, name: b.name, dirty: false });
    cloudThumb(cloud, true);
    toast('Kept yours as “' + b.name + '”');
  } catch (err) { toast(err.message, true); }
}
/* the fork's name, asked in a dialog of the page: the name given, or '' */
function askFork(value) {
  closeMenus();
  return new Promise(res => {
    const old = document.getElementById('cloudForkDialog'); if (old) old.close();
    let out = '';
    const inp = h('input', { type: 'text', id: 'cloudForkName', value, spellcheck: 'false', maxlength: '120' });
    const dlg = h('dialog', { class: 'rt-dialog', id: 'cloudForkDialog', 'aria-labelledby': 'cloudForkTitle' }, h('h2', { id: 'cloudForkTitle' }, 'Fork this Part Studio'),
      h('p', null, 'A fork is a copy of its own in the cloud. You carry on in the copy, and this one stays as it is.'),
      h('form', { method: 'dialog', onsubmit: e => { e.preventDefault(); out = inp.value.trim(); if (out) dlg.close(); } },
        h('div', { class: 'rt-rows' }, h('div', { class: 'rt-f wide' }, h('label', { for: 'cloudForkName' }, 'Name of the fork'), inp)),
        h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => dlg.close() }, 'Cancel'), h('button', { class: 'rt-btn primary', type: 'submit', id: 'cloudForkMake' }, 'Fork'))));
    dlg.addEventListener('close', () => { dlg.remove(); res(out); });
    document.body.append(dlg); dlg.showModal(); inp.select();
  });
}
/* Fork this Part Studio: a new cloud bench from the linked one as it is now, which this page carries on in */
async function cloudFork() {
  if (!cloud || !cloudOn()) return;
  if (!designPro('fork a Part Studio')) return;
  const link = cloud, name = await askFork((cloud.name || app.file.name) + ' (fork)');
  if (!name || cloud !== link) return;
  try {
    if (cloud.dirty && !(await cloudPush({ quiet: true }))) return;            // (not saved: the fork would be of an older one; what is wrong has been said)
    const f = await api('/v1/benches/' + cloud.id + '/fork', Object.assign({ method: 'POST' }, jsonBody({ name })));
    setName(f.name); scheduleSave();
    cloudLink({ id: f.id, ws: f.workspace_id, version: f.version, name: f.name, dirty: false });
    track('save', 'cad-fork');
    cloudThumb(cloud, true);
    toast('Forked: you are now working on “' + f.name + '”');
  } catch (err) { toast('Could not fork: ' + err.message, true); }
}
/* ---------- the picture ---------- */
const THUMB_W = 320, THUMB_H = 200, THUMB_EVERY = 2 * 60 * 1000;
function benchThumb() {
  return new Promise(resolve => {
    try {
      const canvas = document.getElementById('view');
      if (!canvas || !canvas.width || !canvas.height) return resolve(null);
      const cv = document.createElement('canvas'); cv.width = THUMB_W; cv.height = THUMB_H;
      const c = cv.getContext('2d'), sw = canvas.width, sh = canvas.height;
      // the middle of the view, cut to 8:5
      let w = sw, hh = sw * THUMB_H / THUMB_W; if (hh > sh) { hh = sh; w = sh * THUMB_W / THUMB_H; }
      c.imageSmoothingQuality = 'high';
      plainView(() => c.drawImage(canvas, (sw - w) / 2, (sh - hh) / 2, w, hh, 0, 0, THUMB_W, THUMB_H));
      cv.toBlob(b => { if (b && b.size <= 120000) return resolve(b); cv.toBlob(j => resolve(j && j.size <= 120000 ? j : null), 'image/jpeg', 0.75); }, 'image/webp', 0.8);
    } catch (err) { resolve(null); }
  });
}
async function cloudThumb(link, force) {
  if (!link || TEST_MODE) return;
  link.thumbOld = true;                    // (until this one is there: sent as the page is looked away from, io/cloud-save.js)
  if (!force && Date.now() - (link.thumbAt || 0) < THUMB_EVERY) return;
  link.thumbAt = Date.now();
  const blob = await benchThumb();
  if (!blob || cloud !== link) return;
  try { await api('/v1/benches/' + link.id + '/thumb', { method: 'PUT', headers: { 'Content-Type': blob.type }, body: blob }); link.thumbOld = false; }
  catch (err) { link.thumbAt = 0; }
}
/* ---------- opening ---------- */
/* still: asked once it has come, before it takes the place of the one here (io/cloud-save.js). True when it did */
async function cloudOpen(id, version, still) {
  const b = await api('/v1/benches/' + id + (version ? '/versions/' + version : ''));
  if (still && !still()) return false;
  const meta = version ? await api('/v1/benches/' + id) : b;
  // its content decides: a part studio saved by an API from before JEKcad is marked JEKray's, and opens here all the same;
  // anything else goes to its app (a coating by its content too)
  let fmt = null;
  try { fmt = JSON.parse(b.content).format; } catch (err) { /* not JSON: another app's */ }
  if (fmt !== 'jekcad') {
    const tool = fmt === 'jekfilm' || fmt === 'jekion' ? fmt : OTHER_APPS[meta.tool] ? meta.tool : 'jekray', [url, nm] = OTHER_APPS[tool], w = window.open(url + '#cloud=' + id + (version ? '@' + version : ''), tool);
    if (w) w.focus(); toast('“' + meta.name + '” is a ' + nm + ' ' + (tool === 'jekfilm' ? 'coating' : 'bench') + ': opened in ' + nm); return;
  }
  // (its name is the cloud's, whatever the content was called when it was saved: renamed or forked in JEKsuite since)
  if (!version) setCloudOpening(true);
  try { if (!openDocData(Object.assign(JSON.parse(b.content), meta.name ? { name: version ? versionName(meta.name, version) : meta.name } : {}), '“' + (meta.name || 'bench') + '”' + (version ? ', version ' + version : '') + ' from the cloud', { stay: !!still })) return; }
  finally { setCloudOpening(false); }
  // an old version opens as a copy: Save to cloud makes it a new bench
  if (version) { cloudLink(null); toast(openedOld(meta.name, version, 'Part Studio'), false, { label: 'Open the newest', stays: true, fn: () => openCloudBench(meta.id) }); }
  else { cloudLink({ id: meta.id, ws: meta.workspace_id, version: meta.version, name: meta.name, dirty: false }); }
  return true;
}
/* a newer version taken up: what is selected stays (the view and the tab: openDocData), and nothing is left to undo behind it */
function stayAsSeen() { const sel = app.sel, picked = app.picked; return () => { app.sel = sel; app.picked = picked && app.doc.features.some(f => f.id === picked) ? picked : null; emit('sel'); }; }
function undoFromHere() { app.history.length = 0; app.future.length = 0; emit('history'); }
/* a cloud bench by its id (#cloud=<id>, or #cloud=<id>@<version> for a copy of a version) */
export async function openCloudBench(id, version) {
  if (!accountsOn()) return;
  // that very one is here, with changes not in the cloud yet: they go up (or the person is asked), and it stays
  if (!version && cloud && cloud.id === id && cloud.dirty) { cloudPush({ checkpoint: true, quiet: true }); return; }
  // (nor from under a sketch or a panel that is open: it is shown once that is done with, io/cloud-save.js)
  if (!version && cloud && cloud.id === id && (app.sketch || app.editing)) { toast('“' + app.file.name + '” is open here, with “' + (app.sketch || app.editing).f.name + '” not finished'); return; }
  const again = !version && !!cloud && cloud.id === id;
  try { await cloudOpen(id, version); if (again) undoFromHere(); }
  catch (err) { toast(err.status === 401 ? 'Sign in, top right, to open that bench' : err.status === 404 ? 'That Part Studio is not available to you' : err.message, true); }
}
/* the conflict: saved elsewhere since this copy was opened, and changed here too. One question; whichever is not chosen is
   kept. Closed without an answer, it stays in this browser and is saved nowhere until Save to cloud asks again */
function cloudConflict(words, answers) {
  const dlg = document.getElementById('cloudConflict'), link = cloud, done = () => dlg.close();
  document.getElementById('cloudConflictText').textContent = words;
  document.getElementById('ccTheirs').onclick = () => { done(); answers.theirs(); };
  document.getElementById('ccCopy').onclick = async () => { done(); await keepAsCopy(link, ' (my copy)'); };
  document.getElementById('ccMine').onclick = () => { done(); answers.mine(); };
  dlg.oncancel = () => toast('Your changes stay in this browser, and are not saved to the cloud until you choose: Save to cloud asks again.', true);
  askOpen(dlg);
}
/* ---------- My benches ----------
   The home of every app's cloud work is JEKsuite (jek/tools/jeksuite.html), the JEK hub: places and
   folders down the side, the benches as cards with their pictures, each one's history and forks, the bin, parts and
   links, the account and teams. It opens in its own tab (each app's and the hub's tab named, so they hand benches to
   each other without multiplying tabs), and a JEKion bench chosen there opens back here (#cloud=<id>). */
const SPACE_URL = '/jek/tools/jeksuite.html';
export function openCloudList() {
  if (!accountsOn()) { toast('Accounts are not available here', true); return; }
  track('view', 'cad-benches');
  const w = window.open(SPACE_URL + '#app=jekcad', 'jeksuite'); if (w) w.focus();
}
/* ---------- the gates and the wiring ---------- */
export function cloudGates() {
  saveShown(savesToCloud(), { cloud: 'Save the Part Studio to the cloud, and a version in its history', file: 'Save the Part Studio as a .jekcad file' });
  emit('saved');                     // (the dot, and what the button's tip says of it)
  const show = accountsOn();
  for (const id of ['btnCloudList', 'btnCloudSave', 'btnCloudFork', 'btnCloudHist']) { const el = document.getElementById(id); if (el) el.hidden = !show; }
  if (!show) return;
  needsShown();
  const fork = document.getElementById('btnCloudFork');
  fork.disabled = !cloud; fork.title = cloud ? 'Carry on in a new cloud document, leaving this one as it is' : 'This Part Studio is not in the cloud yet: Save to cloud first';
  const hist = document.getElementById('btnCloudHist');
  hist.disabled = !cloud; hist.title = cloud ? 'The versions the cloud keeps, on JEKsuite: open or restore one, on any computer (it opens in its own tab)' : 'This Part Studio is not in the cloud yet: Save to cloud first';
}
export function wireCloud() {
  appHooks.cadBack = (at, text, name) => { if (at !== placeNow()) { toastOffStaying(); saver.sendLeft(cloud, text, name); } saver.backTo(at); document.getElementById('docName').value = app.file.name; };
  appHooks.cadCloudChanged = cloudChanged; appHooks.cadCloudLinked = () => !!cloud;
  appHooks.cadAccountChanged = () => { cloudGates(); saver.leaseStart(); if (cloud && cloud.dirty) cloudPush({ quiet: true }); };
  if (!accountsOn()) { cloudGates(); return; }
  cloudRestore();
  cloudGates();
  document.getElementById('btnCloudList').addEventListener('click', openCloudList);
  document.getElementById('btnCloudSave').addEventListener('click', cloudSave);
  document.getElementById('btnCloudFork').addEventListener('click', cloudFork);
  // its history, on JEKsuite, with the last changes made here in it
  document.getElementById('btnCloudHist').addEventListener('click', () => { if (!cloud) return; if (cloud.dirty) cloudPush({ quiet: true }); const w = window.open(SPACE_URL + '#history=' + cloud.id, 'jeksuite'); if (w) w.focus(); });
  saver.wire();                      // (the page hidden or closed, the browser's other tabs: io/cloud-save.js)
  window.addEventListener('online', () => { if (cloud && cloud.dirty) cloudPush({ quiet: true }); });
  if (cloud) cloudSay(cloud.dirty ? 'Not yet saved to the cloud' : 'Saved to the cloud');
}
