import { EMBED, TEST_MODE, cloud, cloudOpening, setCloud, setCloudOpening } from '../../../jekray/src/core/constants.js';
import { hooks } from '../../../jekray/src/core/hooks.js';
import { designPro, designWhy, needsShown } from '../../../jekray/src/ui/pro.js';
import { track } from '../../../jekray/src/io/usage.js';
import { V, project, selectedId, setFuture, setHistory, setSelectedId } from '../state/project.js';
import { serialize } from '../state/elements.js';
import { h } from '../../../jekray/src/ui/dom.js';
import { markUnsaved, setStatus, toast, updateUndoButtons } from '../ui/actions.js';
import { canvas, requestRender } from '../ui/render.js';
import { renderPanel } from '../ui/panel.js';
import { keepWorkNow, openProjectData, saveFile, savedLink, scheduleSave } from './open.js';
import { API_BASE, account, accountKnown, accountLoaded, accountsOn, api, fillAccount, setAccount } from '../../../jekray/src/io/account.js';
import { showSignIn } from './ion-account.js';
import { askOpen, barSave, cloudSaver, hereSays, openedOld, savePlace, saveShown, versionName } from '../../../jekray/src/io/cloud-save.js';

/* ==========================================================================
   Cloud benches, as JEKray's: the same accounts, workspaces and API, so a person's My benches holds both tools'
   benches, each marked with its tool (the API keeps a bench's tool from its content: a .jekion is JEKion's for good).
   A bench opened from, or saved to, the cloud stays linked to it: `cloud` holds its id, workspace and the version
   this copy is based on. Edits save themselves at most every 30 seconds and when the page is hidden; Save to cloud
   also keeps a version in its history. When and how it is saved, what happens when the cloud has moved on, and the
   editing lease are io/cloud-save.js, the same for every app (JEKray's folder). Offline, it stays
   in this browser's autosave and goes up when the connection returns: the link is kept with the autosave.
   ========================================================================== */
const CLOUD_KEY = 'jek-ion-cloud-link';
const JEKRAY_URL = '/jek/tools/jekray.html';
const jsonBody = body => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export const cloudOn = () => accountsOn() && !!account;
/* the bench and its link kept together, in the autosave (io/earlier.js); the link beside it too, for a page from before */
function cloudKeep() {
  if (TEST_MODE || EMBED) return;
  keepWorkNow();
  try { if (cloud) localStorage.setItem(CLOUD_KEY, JSON.stringify(cloud)); else localStorage.removeItem(CLOUD_KEY); } catch (err) { /* no store */ }
}
/* the link the autosave carries. (One from before it did is not known to be this bench's: every tab kept its own there) */
export function cloudRestore() {
  if (TEST_MODE || EMBED) return;
  const l = savedLink();
  if (l && l.id) { delete l.newer; setCloud(l); }
}
function setName(name) { project.name = name; document.getElementById('projName').value = name; }
const cloudContent = () => JSON.stringify(serialize());
export const saver = cloudSaver({
  thing: 'bench', api, link: () => cloud, on: () => cloudOn() && !TEST_MODE, me: () => (account && account.user ? account.user.id : null),
  setLink: link => { setCloud(link); cloudKeep(); cloudSay(link ? link.dirty ? 'Saving to the cloud shortly' : 'Saved to the cloud' : ''); cloudGates(); },
  content: cloudContent, name: () => project.name, setName, keep: cloudKeep, say: text => cloudSay(text), toast,
  open: (id, still) => cloudOpen(id, undefined, still), stay: () => stayAsSeen(), forget: () => undoFromHere(),
  unlink: () => { toast('That bench is no longer in the cloud (it may be in the bin). This copy is kept in this browser.', true); cloudLink(null); },
  ask: (head, words, answers) => cloudConflict(words, answers),
  unask: () => document.getElementById('cloudConflict').close(),
  lease: (was, take) => { if (lease.editing && !lease.held && !was && !take) lockAsk(); },
  askLock: () => lockAsk(),
  saved: (link, opts) => { if (!link.dirty) markSaved(); if (opts.keepalive) link.thumbOld = true; else if (!opts.same) cloudThumb(link, opts.checkpoint); }, picture: link => cloudThumb(link, true),
  kept: (link, v) => toast('Saved. The one it was saved over is version ' + v + ' in this bench\u2019s history', false, { label: 'Open that version', fn: () => openCloudBench(link.id, v) }),
  refused: (err, opts) => { if (!opts.quiet) toast('Saving to the cloud needs JEKrayPro: subscribe from the account menu. This bench is still kept in this browser.', true); },
  signedOut: () => { setAccount(null); fillAccount(); },
  release: (link, tab) => { fetch(API_BASE + '/v1/benches/' + link.id + '/lease?tab=' + tab, { method: 'DELETE', credentials: 'include', keepalive: true }).catch(() => {}); },
});
const lease = saver.lease, markSaved = () => markUnsaved(false);
export const cloudPush = opts => saver.push(opts);
export const cloudChanged = () => { if (!cloudOpening) saver.edited(); };          // (opening replaces the bench: not an edit of the old link)
export function cloudLink(link) {
  if (cloud && (!link || link.id !== cloud.id)) saver.leaseStop(cloud);
  saver.relink(link ? saver.linked(link) : null);
  if (link) markSaved();                            // (as it is in the cloud: the first save, a copy, a fork)
}
function cloudSay(text) { setStatus(cloud ? text : hereSays(project.name)); }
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
  if (!cloudOn()) { showSignIn('cloud', 'save this bench to the cloud'); return; }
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
  const name = h('input', { type: 'text', id: 'cloudNewName', value: project.name || 'Untitled bench', spellcheck: 'false', maxlength: '120' });
  const where = h('select', { id: 'cloudNewWhere' }, ...places.map(w => h('option', { value: w.id }, placeName(w))));
  where.value = places.some(w => w.id === ws) ? ws : places[0].id;
  const note = h('p', { class: 'rt-subsmall' });
  const sayWhere = () => { const w = places.find(x => x.id === where.value); note.textContent = (w.kind === 'personal' ? 'Yours alone, in My benches' : 'Shared with everyone in ' + w.name + ', who can open and edit it as their role allows') + '. It then saves there as you work, and JEKray’s My benches lists it too, marked JEKion.'; };
  where.addEventListener('change', sayWhere); sayWhere();
  const go = h('button', { class: 'rt-btn primary', type: 'button', id: 'cloudNewMake' }, 'Save');
  dlg = h('dialog', { class: 'rt-dialog', id: 'cloudNewDialog', 'aria-labelledby': 'cloudNewTitle' },
    h('h2', { id: 'cloudNewTitle' }, 'Save to the cloud'),
    h('div', { class: 'rt-rows' }, h('div', { class: 'rt-f wide' }, h('label', { for: 'cloudNewName' }, 'Name'), name), h('div', { class: 'rt-f wide' }, h('label', { for: 'cloudNewWhere' }, 'In'), where)),
    note,
    h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => dlg.close() }, 'Cancel'), go));
  document.body.append(dlg);
  go.addEventListener('click', async () => {
    const wsId = where.value, nm = name.value.trim() || 'Untitled bench';
    go.disabled = true;
    try {
      setName(nm); scheduleSave();
      const b = await api('/v1/workspaces/' + wsId + '/benches', Object.assign({ method: 'POST' }, jsonBody({ name: nm, content: cloudContent() })));
      dlg.close();
      const w = places.find(x => x.id === wsId);
      cloudLink({ id: b.id, ws: b.workspace_id, version: b.version, name: b.name, dirty: false });
      cloudThumb(cloud, true);
      track('save', 'ion-cloud');
      toast('Saved to the cloud: “' + b.name + '” is in ' + placeName(w) + ', and saves there as you work');
    } catch (err) {
      go.disabled = false;
      toast(err.status === 402 ? (places.find(x => x.id === wsId).kind === 'personal' ? 'Benches in the cloud need JEKrayPro.' : 'That team has no active plan.') : 'Could not save the bench: ' + err.message, true);
    }
  });
  dlg.showModal();
  name.select();
}
/* this bench kept as a copy of its own in the same workspace (a conflict, or someone else's lease) */
async function keepAsCopy(link, suffix) {
  try {
    const b = await api('/v1/workspaces/' + link.ws + '/benches', Object.assign({ method: 'POST' }, jsonBody({ name: project.name + suffix, content: cloudContent() })));
    setName(b.name);
    cloudLink({ id: b.id, ws: b.workspace_id, version: b.version, name: b.name, dirty: false });
    cloudThumb(cloud, true);
    toast('Kept yours as “' + b.name + '”');
  } catch (err) { toast(err.message, true); }
}
/* Fork this bench: a new cloud bench from the linked one as it is now, which this page carries on in */
async function cloudFork() {
  if (!cloud || !cloudOn()) return;
  if (!designPro('fork a bench')) return;
  const name = (prompt('Name of the fork', (cloud.name || project.name) + ' (fork)') || '').trim();
  if (!name) return;
  try {
    if (cloud.dirty && !(await cloudPush({ quiet: true }))) return;            // (not saved: the fork would be of an older one; what is wrong has been said)
    const f = await api('/v1/benches/' + cloud.id + '/fork', Object.assign({ method: 'POST' }, jsonBody({ name })));
    setName(f.name); scheduleSave();
    cloudLink({ id: f.id, ws: f.workspace_id, version: f.version, name: f.name, dirty: false });
    track('save', 'ion-fork');
    cloudThumb(cloud, true);
    toast('Forked: you are now working on “' + f.name + '”');
  } catch (err) { toast('Could not fork: ' + err.message, true); }
}
/* ---------- the picture ---------- */
const THUMB_W = 320, THUMB_H = 200, THUMB_EVERY = 2 * 60 * 1000;
function benchThumb() {
  return new Promise(resolve => {
    try {
      if (!canvas || !canvas.width || !canvas.height) return resolve(null);
      const cv = document.createElement('canvas'); cv.width = THUMB_W; cv.height = THUMB_H;
      const c = cv.getContext('2d'), sw = canvas.width, sh = canvas.height;
      // the middle of the view, cut to 8:5
      let w = sw, hh = sw * THUMB_H / THUMB_W; if (hh > sh) { hh = sh; w = sh * THUMB_W / THUMB_H; }
      c.imageSmoothingQuality = 'high';
      c.drawImage(canvas, (sw - w) / 2, (sh - hh) / 2, w, hh, 0, 0, THUMB_W, THUMB_H);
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
  // another app's, by its mark or its content (a coating or part studio saved by an API from before its app is marked JEKray's)
  const fmt = (() => { try { return JSON.parse(b.content).format; } catch (err) { return null; } })();
  const tool = fmt === 'jekfilm' || fmt === 'jekcad' ? fmt : meta.tool;
  if (tool !== 'jekion') {
    const app = tool === 'jekfilm' ? { url: '/jek/tools/jekfilm.html', tab: 'jekfilm', what: 'a coating', name: 'the Coating designer' }
      : tool === 'jekcad' ? { url: '/jek/tools/jekcad.html', tab: 'jekcad', what: 'a JEKcad part studio', name: 'JEKcad' }
      : { url: JEKRAY_URL, tab: 'jekray', what: 'a JEKray bench', name: 'JEKray' };
    const w = window.open(app.url + '#cloud=' + id + (version ? '@' + version : ''), app.tab); if (w) w.focus(); toast('“' + meta.name + '” is ' + app.what + ': opened in ' + app.name); return;
  }
  // (its name is the cloud's, whatever the content was called when it was saved: renamed or forked in JEKsuite since)
  if (!version) setCloudOpening(true);
  try { if (!openProjectData(Object.assign(JSON.parse(b.content), meta.name ? { name: version ? versionName(meta.name, version) : meta.name } : {}), '“' + (meta.name || 'bench') + '”' + (version ? ', version ' + version : '') + ' from the cloud')) return; }
  finally { setCloudOpening(false); }
  // an old version opens as a copy: Save to cloud makes it a new bench
  if (version) { cloudLink(null); toast(openedOld(meta.name, version, 'bench'), false, { label: 'Open the newest', fn: () => openCloudBench(meta.id) }); }
  else { cloudLink({ id: meta.id, ws: meta.workspace_id, version: meta.version, name: meta.name, dirty: false }); }
  return true;
}
/* a newer version taken up: the view and what is selected stay as they are; and nothing is left to undo behind it */
function stayAsSeen() { const view = JSON.parse(JSON.stringify(V())), sel = selectedId; return () => { Object.assign(V(), view); setSelectedId(sel); renderPanel(); requestRender(); }; }
function undoFromHere() { setHistory([]); setFuture([]); updateUndoButtons(); }
/* a cloud bench by its id (#cloud=<id>, or #cloud=<id>@<version> for a copy of a version) */
export async function openCloudBench(id, version) {
  if (!accountsOn()) return;
  // that very one is here, with changes not in the cloud yet: they go up (or the person is asked), and it stays
  if (!version && cloud && cloud.id === id && cloud.dirty) { cloudPush({ checkpoint: true, quiet: true }); return; }
  const again = !version && !!cloud && cloud.id === id;
  try { await cloudOpen(id, version); if (again) undoFromHere(); }
  catch (err) { toast(err.status === 401 ? 'Sign in, top right, to open that bench' : err.status === 404 ? 'That bench is not available to you' : err.message, true); }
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
   The home of every bench, JEKion's with JEKray's, is JEKsuite (jek/tools/jeksuite.html), the JEK hub: places and
   folders down the side, the benches as cards with their pictures, each one's history and forks, the bin, parts and
   links, the account and teams. It opens in its own tab (each app's and the hub's tab named, so they hand benches to
   each other without multiplying tabs), and a JEKion bench chosen there opens back here (#cloud=<id>). */
const SPACE_URL = '/jek/tools/jeksuite.html';
export function openCloudList() {
  if (!accountsOn()) { toast('Accounts are not available here', true); return; }
  track('view', 'ion-benches');
  const w = window.open(SPACE_URL, 'jeksuite'); if (w) w.focus();
}
/* ---------- the gates and the wiring ---------- */
export function cloudGates() {
  saveShown(savesToCloud(), { cloud: 'Save the bench to the cloud, and a version in its history', file: 'Save the bench as a .jekion file' });
  const show = accountsOn();
  for (const id of ['btnCloudList', 'btnCloudSave', 'btnCloudFork', 'btnCloudHist']) { const el = document.getElementById(id); if (el) el.hidden = !show; }
  if (!show) return;
  needsShown();
  const fork = document.getElementById('btnCloudFork');
  fork.disabled = !cloud; fork.title = cloud ? 'Carry on in a new cloud bench, leaving this one as it is' : 'This bench is not in the cloud yet: Save to cloud first';
  document.getElementById('btnCloudHist').disabled = !cloud;
}
export function wireCloud() {
  hooks.ionAccountChanged = () => { cloudGates(); saver.leaseStart(); if (cloud && cloud.dirty) cloudPush({ quiet: true }); };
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
