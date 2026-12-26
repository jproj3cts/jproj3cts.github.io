import { DESIGNER, PAGE_MODE, cloud, cloudOpening, appStoreKey, setCloud, setCloudOpening } from '../core/constants.js';
import { modePage } from './designs.js';
import { hooks } from '../core/hooks.js';
import { V, extraSel, project, setFuture, setHistory } from '../state/project.js';
import { getEl } from '../state/elements.js';
import { switchTab } from '../ui/tabs.js';
import { applyUi, uiState } from './share.js';
import { benchToSave } from '../ui/sweeps.js';
import { onTab } from '../state/tabs.js';
import { setExporting } from '../engines/trace.js';
import { H, W, canvas, halfSize, render, requestRender, resize, setSelection, setThumbing, sx, sy } from '../ui/render.js';
import { h } from '../../../shared/ui/dom.js';
import { wireSwitcher } from '../../../shared/ui/switcher.js';
import { markUnsaved, saveFile, toast, updateUndoButtons } from '../ui/actions.js';
import { openProjectData } from './open.js';
import { panelsAway, panelsPut } from '../ui/panel.js';
import { KIND_WORD, diffProject, merge3, resolve, showValue } from '../../../shared/io/merge.js';
import { diffNodes } from '../../../shared/ui/diff.js';
import { setExpGate } from '../ui/experimental.js';
import { needsShown } from '../../../shared/ui/pro.js';
import { fillRail } from '../ui/rail.js';
import { benchIsOpening, benchOpened, benchOpening, heldLink } from '../ui/opening.js';
import {
  API_BASE, AUTH_OUTCOMES, account, accountKnown, accountLoaded, accountShown, accountsOn, cloudStanding, lookAgain, viewsOnly, api, avatarNode,
  awaitPlan, fillAccount, setAccount, showSubscribe
} from '../../../shared/io/account.js';
import { gateSignIn } from './nudges.js';
import { autosaveCloudOf, autosaveNow, keepSnapshot, keeper, scheduleSave } from './autosave.js';
import { askOpen, barSave, cloudSaver, openedOld, savePlace, saveShown, versionName } from '../../../shared/io/cloud-save.js';
import { savedShown, wireSavedLine } from '../../../shared/io/saved-line.js';
import { benchDiffers } from '../ui/news.js';
import { cloudCopier } from '../../../shared/io/cloud-copy.js';
import { loadTasters } from './tasters.js';
import { newProject } from '../ui/tours.js';
import { newLensDesign } from '../ui/assembly.js';
import { studyJob } from '../ui/optimise.js';
import { lensOptState } from '../ui/lens-workspace.js';
import { newRfDesign, rfOptimising } from '../ui/rf-workspace.js';
import { noteRecent } from './recent.js';
import { EMBED, TEST_MODE } from '../../../shared/core/runtime.js';

/* each program's tab, by its mode (a cloud bench of another program opens there) */
const MODE_TABS = { ray: 'jekray', optic: 'jekoptic', rf: 'jekrf', rfd: 'jekrfd' };
/* ---------- Cloud benches ----------
   A bench opened from, or saved to, the cloud stays linked to it (`cloud`). Edits save themselves a few seconds after the last, and
   at once when the tab is hidden; Save to cloud also keeps a version in its history. Offline, the bench stays in this
   browser's autosave, with its link, and goes up when the connection returns. When and how it is saved, what happens when
   the cloud has moved on, and the editing lease are io/cloud-save.js, the same for every app; here is JEKray's side. */
const jsonBody = body => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const CLOUD_KEY = appStoreKey('jek-cloud-link');
/* the bench and its link kept together: in the autosave (io/earlier.js), and the link beside it for a page from before */
function cloudKeep() {
  if (TEST_MODE || EMBED) return;
  if (!benchIsOpening()) autosaveNow();
  try { if (cloud) localStorage.setItem(CLOUD_KEY, JSON.stringify(cloud)); else localStorage.removeItem(CLOUD_KEY); } catch (err) { /* not kept: fine */ }
}
function setBenchName(name) { project.name = name; document.getElementById('projName').value = name; }
export const saver = cloudSaver({
  keptIn: 'File \u203a Versions kept in this browser', historyIn: 'File \u203a Cloud history',
  openMine: (text, name) => openProjectData(JSON.parse(text), '\u201c' + name + '\u201d as it was here'),
  based: (link, text) => baseKeep(link, text),
  standing: link => cloudStanding(link), lookAgain, signIn: () => hooks.openAccountMenu(),
  keeper: () => keeper, shown: () => savedShown(), changing: () => !!hooks.sweepJob() || !!studyJob || !!(lensOptState() || {}).running || rfOptimising(),
  thing: 'bench', api, link: () => cloud, setLink: link => setLink(link), on: () => cloudOn(), me: () => (account && account.user ? account.user.id : null),
  content: () => JSON.stringify(benchToSave()), name: () => project.name, setName: setBenchName, keep: () => cloudKeep(),
  say: () => {}, toast: (text, bad, action) => toast(text, bad, action),
  open: (id, still) => cloudOpen(id, undefined, still),
  stay: () => stayAsSeen(), forget: () => undoFromHere(), atWork: () => !!hooks.sweepJob(),
  unlink: () => { toast('That bench is no longer in the cloud (it may be in the bin). This copy is kept in this browser.', true); cloudLink(null); },
  ask: (head, words, answers) => cloudConflict(head, words, answers),
  unask: () => document.getElementById('cloudConflict').close(),
  lease: () => lockShow(),
  askLock: () => toast((lease.editing ? lease.editing.name : 'Someone') + ' is editing this bench: your changes stay in this browser. Take over, or work on a copy.', true),
  saved: (link, opts) => { if (!link.dirty) markUnsaved(false); if (opts.keepalive) link.thumbOld = true; else if (!opts.same) cloudThumb(link, opts.checkpoint); }, picture: link => cloudThumb(link, true),
  kept: (link, v) => toast('Saved. The one it was saved over is version ' + v + ' in this bench\u2019s history', false, { label: 'Open that version', fn: () => cloudOpen(link.id, v).catch(err => toast(err.message, true)) }),
  refused: (err, opts) => { if (!opts.quiet) toast('Saving to the cloud needs JEKrayPro: Subscribe from the account menu, top right. This bench is still kept in this browser.', true); },
  signedOut: () => { setAccount(null); fillAccount(); },
  release: (link, tab) => { fetch(API_BASE + '/v1/benches/' + link.id + '/lease?tab=' + tab, { method: 'DELETE', credentials: 'include', keepalive: true }).catch(() => {}); },
});
export const lease = saver.lease;
export const cloudPush = opts => saver.push(opts);
export const cloudChanged = () => { if (!cloudOpening) saver.edited(); };        // (opening replaces the bench: no edit of the old link)
/* the link set, and kept together with the bench here: a reload restores the one with the other */
function setLink(link) {
  setCloud(link);
  cloudKeep();
  cloudGates();
  hooks.cloudLinked(link);
}
export function cloudLink(link) {
  if (cloud && (!link || link.id !== cloud.id)) saver.leaseStop(cloud);
  saver.relink(link ? (link.dirty ? link : saver.linked(link)) : null);
  if (link && !link.dirty) markUnsaved(false);          // (as it is in the cloud: the first save, a copy, a fork)
}
/* who else is editing it: the bench here is theirs to look at, and edits stay in this browser until they are done (it
   follows their saves), or you take over, or you work on a copy */
function lockShow() {
  const bar = document.getElementById('cloudLock');
  const on = !!(cloud && lease.editing && !lease.held);
  bar.hidden = !on;
  if (!on) return;
  const e = lease.editing;
  document.getElementById('cloudLockWho').replaceChildren(avatarNode(e));
  document.getElementById('cloudLockText').textContent = e.name + ' is editing this bench. You are looking at it: changes you make here stay in this browser.';
}
export const cloudOn = () => accountsOn() && !!account;
/* why saving to the cloud, forking and keeping parts are not possible now: not signed in, or no plan anywhere the
   person can save (their own JEKrayPro, or a team with a plan); '' when they are */
export const proWhy = () => (!account ? 'Sign in, top right, to use the cloud' : newPlaces().some(w => w.active) ? '' : 'Needs JEKrayPro: subscribe from the account menu, or join a team with a plan');
/* the way to make it possible: signed out, what it needs and the ways in (gateSignIn; kind 'exp' for the experimental
   features, which an account is enough for); signed in, the subscribe dialog. what: what was asked for, as 'optimise a design' */
export function proFix(what, kind) {
  // after the menu the click came from has closed
  setTimeout(() => { if (!account) gateSignIn(kind === 'exp' || kind === 'acct' ? kind : 'pro', typeof what === 'string' ? what : ''); else if (kind !== 'exp' && kind !== 'acct' && !hooks.tasterOut(what)) showSubscribe(); });
}
/* a menu item present but greyed when it is not possible, saying why: clicked, it explains and offers the fix.
   badge: 'pro' (the Pro badge, the default) or 'account' (Free account) for what is missing, or a word of its own */
export function gateItem(el, why, badge) {
  const off = !!why, chip = !badge || badge === 'pro' || badge === 'account';
  el.hidden = false;
  el.classList.toggle('rt-off', off);
  el.setAttribute('aria-disabled', off ? 'true' : 'false');
  if (el.dataset.title === undefined) el.dataset.title = el.title || '';
  el.title = off ? why : el.dataset.title;
  el.dataset.why = off ? why : '';
  el.classList.toggle('rt-proneed', off && chip && badge !== 'account');
  el.classList.toggle('rt-acctneed', off && badge === 'account');
  let k = el.querySelector('.k.rt-why');
  if (off && !chip) { if (!k) { k = h('span', { class: 'k rt-why' }); el.append(k); } k.textContent = badge; }
  else if (k) k.remove();
}
/* a gated item's click: true when it was off (explained, and the fix offered), so the handler stops */
export function gated(el) {
  if (!el.dataset.why) return false;
  // signed out, the card says it all; signed in, why it is off, and the plans
  if (account) toast(el.dataset.why, true);
  if (el.dataset.why.startsWith('Sign in') || account) proFix(el.dataset.what || (el.textContent || '').replace(/\s*(Pro|Free account)\s*$/, '').replace(/…$/, '').trim().replace(/^My /, 'open your ').toLowerCase(), el.classList.contains('rt-acctneed') ? 'acct' : 'pro');
  else toast(el.dataset.why, true);
  return true;
}
const cloudContent = () => JSON.stringify(benchToSave());
export const personalWs = () => account && (account.workspaces.find(w => w.kind === 'personal') || account.workspaces[0]);
// Save to cloud: a new cloud bench, or a kept version of the linked one.
async function cloudSave() {
  if (!cloudOn()) return;
  if (cloud) { if ((await cloudPush({ checkpoint: true })) === true) toast('Saved to the cloud, and kept in its history'); return; }   // ('said': saved, and what happened already said)
  // not in the cloud yet: asked where it goes (My files or a team) and its name
  newCloudBench(cloudPlace.ws || savePlace(newPlaces()), cloudPlace.folder, true);
}
/* the bar's Save and Ctrl+S: to the cloud with JEKrayPro, else a file (io/cloud-save.js barSave) */
export const savesToCloud = () => cloudOn() && !proWhy();
export const saveBench = () => barSave({ out: saver.outAtSave, settled: accountsOn() && !accountKnown ? accountLoaded : null, toCloud: savesToCloud, cloud: cloudSave, file: saveFile });
/* A bench put in the cloud, in My files or in a team the person can edit in (and in the folder shown,
   when made from My files' page there), then linked and saving there: what is on the bench (Save to
   cloud), or a new, empty one (New bench on My files' page; the bench being worked on is kept in
   Earlier versions first, and nothing is cleared unless the new one is made). A new bench can open
   straight into a workspace (then: 'lens', 'rf' or 'coat'), from My files' Open a workspace. */
export const newPlaces = () => (account ? account.workspaces : []).filter(w => w.kind === 'personal' || (w.kind !== 'institution' && w.active && ['owner', 'admin', 'editor'].includes(w.role || 'owner')));
export function newCloudBench(ws, folder, saveThis, then) {
  if (!cloudOn()) return;
  const places = newPlaces();
  if (!places.length) return;
  let dlg = document.getElementById('cloudNewDialog');
  if (dlg) dlg.remove();
  const name = h('input', { type: 'text', id: 'cloudNewName', value: saveThis ? project.name || 'Untitled bench' : 'Untitled bench', spellcheck: 'false', maxlength: '120' });
  const where = h('select', { id: 'cloudNewWhere' }, ...places.map(w => h('option', { value: w.id }, placeName(w))));
  where.value = places.some(w => w.id === ws) ? ws : places[0].id;
  const note = h('p', { class: 'rt-subsmall' });
  const sayWhere = () => {
    const w = places.find(x => x.id === where.value), inFolder = where.value === ws && folder;
    note.textContent = (w.kind === 'personal' ? 'Yours alone, in My files' : 'Shared with everyone in ' + w.name + ', who can open and edit it as their role allows') + (inFolder ? ', in the folder you are looking at.' : '.') +
      (!saveThis && project.elements.length ? ' What is on the bench now is kept in File \u203a Versions kept in this browser.' : '');
  };
  where.addEventListener('change', sayWhere); sayWhere();
  const go = h('button', { class: 'rt-btn primary', type: 'button', id: 'cloudNewMake' }, saveThis ? 'Save' : 'Make it');
  dlg = h('dialog', { class: 'rt-dialog', id: 'cloudNewDialog', 'aria-labelledby': 'cloudNewTitle' },
    h('h2', { id: 'cloudNewTitle' }, saveThis ? 'Save to the cloud' : then === 'lens' ? 'New optical design' : then === 'rf' ? 'New RF design' : then === 'coat' ? 'New bench, with a coating to design' : 'New cloud bench'),
    h('div', { class: 'rt-rows' },
      h('div', { class: 'rt-f wide' }, h('label', { for: 'cloudNewName' }, 'Name'), name),
      h('div', { class: 'rt-f wide' }, h('label', { for: 'cloudNewWhere' }, 'In'), where)),
    note,
    h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => dlg.close() }, 'Cancel'), go));
  document.body.append(dlg);
  go.addEventListener('click', async () => {
    const wsId = where.value, nm = name.value.trim() || 'Untitled bench', fid = wsId === ws ? folder || null : null;
    go.disabled = true;
    try {
      if (saveThis) { setBenchName(nm); scheduleSave(); }
      const content = saveThis ? cloudContent() : JSON.stringify({ format: 'jekray', version: 1, name: nm, elements: [], fibres: [] });
      const b = await api('/v1/workspaces/' + wsId + '/benches', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: nm, folder_id: fid, content }) });
      dlg.close();
      const w = places.find(x => x.id === wsId);
      if (saveThis) {
        cloudLink({ id: b.id, ws: b.workspace_id, version: b.version, name: b.name, dirty: false });
        cloudThumb(cloud, true);
        toast('Saved to the cloud: “' + b.name + '” is in ' + (w.kind === 'personal' ? 'My files' : w.name) + ', and saves there as you work');
        return;
      }
      if (project.elements.length) keepSnapshot('Before a new cloud bench');
      setCloudOpening(true);
      try { newProject(); setBenchName(b.name); } finally { setCloudOpening(false); }
      cloudLink({ id: b.id, ws: b.workspace_id, version: b.version, name: b.name, dirty: false });
      toast('“' + b.name + '” is made ' + (w.kind === 'personal' ? 'in My files' : 'in ' + w.name) + ', and open on the bench: it saves there as you work');
      // straight into a workspace: a starting design on the new bench, or the coating workspace on its own
      if (then === 'lens') newLensDesign(); else if (then === 'rf') newRfDesign(); else if (then === 'coat') hooks.designInFilm(null);
    } catch (err) {
      go.disabled = false;
      toast(err.status === 402 ? (places.find(x => x.id === wsId).kind === 'personal' ? 'Benches in the cloud need JEKrayPro.' : 'That team has no active plan.') : 'Could not make the bench: ' + err.message, true);
    }
  });
  dlg.showModal();
  name.select();
}
/* My files' picture of a bench: the view as it was last seen, without the handles, cut to
   8:5 and drawn small. Sent after a save at most every two minutes, and always after Save to
   cloud; a failure is no matter (the next save tries again) */
const THUMB_W = 320, THUMB_H = 200, THUMB_EVERY = 2 * 60 * 1000;
function benchThumb() {
  return new Promise(resolve => {
    try {
      if (!W || !H) return resolve(null);
      setExporting(true); setThumbing(true); render(); setExporting(false); setThumbing(false);
      const cv = document.createElement('canvas'); cv.width = THUMB_W; cv.height = THUMB_H;
      const c = cv.getContext('2d'), sw = canvas.width, sh = canvas.height, d = sw / W;
      // the parts as seen, with a margin, cut to 8:5 and kept inside the view
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const e of project.elements.filter(onTab)) {
        const r = halfSize(e) * V().scale;
        x0 = Math.min(x0, sx(e.x) - r); x1 = Math.max(x1, sx(e.x) + r); y0 = Math.min(y0, sy(e.y) - r); y1 = Math.max(y1, sy(e.y) + r);
      }
      x0 = Math.max(0, x0) * d; x1 = Math.min(W, x1) * d; y0 = Math.max(0, y0) * d; y1 = Math.min(H, y1) * d;
      let w = sw, hh = sh, cx = sw / 2, cy = sh / 2;
      if (x1 > x0 && y1 > y0) { w = (x1 - x0) * 1.2; hh = (y1 - y0) * 1.2; cx = (x0 + x1) / 2; cy = (y0 + y1) / 2; }
      // no closer than the thumbnail's own size (a lone part stays a part, not a blur)
      w = Math.max(w, hh * THUMB_W / THUMB_H, THUMB_W * d); hh = w * THUMB_H / THUMB_W;
      if (w > sw) { w = sw; hh = w * THUMB_H / THUMB_W; }
      if (hh > sh) { hh = sh; w = hh * THUMB_W / THUMB_H; }
      const left = Math.min(Math.max(0, cx - w / 2), sw - w), top = Math.min(Math.max(0, cy - hh / 2), sh - hh);
      c.imageSmoothingQuality = 'high';
      c.drawImage(canvas, left, top, w, hh, 0, 0, THUMB_W, THUMB_H);
      requestRender();
      // WebP where the browser writes it (Safari writes PNG instead), JPEG if that is too big
      cv.toBlob(b => {
        if (b && b.size <= 120000) return resolve(b);
        cv.toBlob(j => resolve(j && j.size <= 120000 ? j : null), 'image/jpeg', 0.75);
      }, 'image/webp', 0.8);
    } catch (err) { setExporting(false); setThumbing(false); resolve(null); }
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
/* still: asked once the bench has come, before it takes the place of the one here (io/cloud-save.js). True when it did */
async function cloudOpen(id, version, still) {
  const b = await api('/v1/benches/' + id + (version ? '/versions/' + version : ''));
  if (still && !still()) return false;
  const meta = version ? await api('/v1/benches/' + id) : b;
  if (meta.tool === 'jekion') { openInJekion(meta, version); toast('“' + meta.name + '” is a JEKion bench: opened in JEKion'); return; }
  // a coating, by its mark or by its content (one saved by an API from before JEKfilm is marked JEKray's)
  const fmt = (() => { try { return JSON.parse(b.content).format; } catch (err) { return null; } })();
  if (meta.tool === 'jekfilm' || fmt === 'jekfilm') { openInJekfilm(meta, version); toast('“' + meta.name + '” is a coating: opened in the Coating designer'); return; }
  // a Box saved by itself (io/box-files.js): put on a new bench, as a box
  if (meta.tool === 'jekbox' || fmt === 'jekbox') { if (PAGE_MODE !== 'ray') { window.open(modePage('ray') + '#cloud=' + meta.id, MODE_TABS.ray); return; } hooks.boxOpened(meta, JSON.parse(b.content)); return; }
  // a part studio, by its mark or its content (one saved by an API from before JEKcad is marked JEKray's)
  if (meta.tool === 'jekcad' || fmt === 'jekcad') { openInJekcad(meta, version); toast('“' + meta.name + '” is a JEKcad part studio: opened in JEKcad'); return; }
  // a design opens in its designer, a JEKrf bench in JEKrf, a JEKray bench in JEKray: in that program's tab when it
  // is not this page (an older JEKray bench is JEKrf's to carry on with too, when it is opened there)
  const mode = { jekoptic: 'optic', jekrf: 'rf', jekrfd: 'rfd' }[meta.tool] || { jekoptic: 'optic', jekrf: 'rf', jekrfd: 'rfd' }[fmt] || 'ray';
  if (mode !== PAGE_MODE && !(mode === 'ray' && PAGE_MODE === 'rf')) {
    window.open(modePage(mode) + '#cloud=' + meta.id + (version ? '@' + version : ''), MODE_TABS[mode]);
    toast('“' + meta.name + '” is ' + { ray: 'a JEKray bench: opened in JEKray', optic: 'a design: opened in the Optics designer', rf: 'a JEKrf bench: opened in JEKrf', rfd: 'an RF design: opened in the RF designer' }[mode]);
    return;
  }
  // (its name is the cloud's, whatever the content was called when it was saved: renamed or forked in JEKsuite since)
  const data = Object.assign(JSON.parse(b.content), meta.name ? { name: version ? versionName(meta.name, version) : meta.name } : {});
  if (!version) setCloudOpening(true);
  try { openProjectData(data, '“' + (meta.name || 'bench') + '”' + (version ? ', version ' + version : '') + ' from the cloud'); }
  finally { setCloudOpening(false); }
  // an old version opens as a copy: Save to cloud makes it a new bench
  if (version) { cloudLink(null); toast(openedOld(meta.name || 'bench', version, 'bench', false), false, { label: 'Open the newest', fn: () => openCloudBench(meta.id).catch(err => toast(err.message, true)) }); }
  else { baseKeep(meta, b.content); cloudLink({ id: meta.id, ws: meta.workspace_id, version: meta.version, name: meta.name, dirty: false }); noteRecent({ kind: 'cloud', id: meta.id, label: meta.name || 'Cloud bench' }); }
  return true;
}
/* The newer version of the bench that is here, taken up under someone's eyes: the tab on show, each tab's view, the 3D view,
   what is selected, the panels and where they are scrolled, as they are now, put back on it */
function stayAsSeen() {
  const ui = uiState(), away = panelsAway(), several = [...extraSel], tab = project.tab, views = project.benches.map(b => [b.id, Object.assign({}, b.view)]);
  return () => { setCloudOpening(true); try { put(); } finally { setCloudOpening(false); } };        // (looking is no edit)
  function put() {
    if (project.tab !== tab && project.benches.some(b => b.id === tab)) switchTab(tab);
    for (const [id, v] of views) { const b = project.benches.find(x => x.id === id); if (b) Object.assign(b.view, v); }
    Object.assign(V(), (views.find(([id]) => id === project.tab) || [0, V()])[1]);
    panelsPut(away); applyUi(ui);
    const list = [ui.sel, ...several].map(getEl).filter(Boolean);
    if (several.length && list.length) setSelection(list);
    resize();                                     // (its view is the one on the screen from here on: a panel closed keeps it in its place)
  }
}
/* nothing to undo behind the bench as it is now */
function undoFromHere() { setHistory([]); setFuture([]); updateUndoButtons(); }
// a cloud bench opened by its id (File › Open recent, #cloud=<id>, or #cloud=<id>@<version> for a copy of a version)
// (an empty bench and a loading bar meanwhile, never the bench that was here: ui/opening.js)
export async function openCloudBench(id, version) {
  const again = !version && !!heldLink(cloud) && heldLink(cloud).id === id;
  // that very bench is here, with changes not in the cloud yet: they go up (or the person is asked), and it stays
  const here = !version && heldLink(cloud);
  if (here && here.id === id && here.dirty) { benchOpened(); cloudPush({ checkpoint: true, quiet: true }); return; }
  if (!version && await saver.openUnsent(id)) return;
  benchOpening('Opening the bench\u2026');
  try { await cloudOpen(id, version); } finally { benchOpened(); }
  if (again && cloud && cloud.id === id) undoFromHere();           // (the same bench as it is now: Undo does not go back behind it)
}
/* the version this copy came from, as text, kept in this tab: the other side may have saved it by itself and then over it,
   so that it is in no history, and without it the two cannot be merged */
const BASE_KEY = 'jek-cloud-base';
let baseText = null;
function baseKeep(link, text) {
  baseText = { id: link.id, version: link.version, text };
  try { sessionStorage.setItem(BASE_KEY, JSON.stringify(baseText)); } catch (err) { try { sessionStorage.removeItem(BASE_KEY); } catch (e) { /* no store: in memory */ } }
}
function baseHere(link) {
  let b = baseText;
  if (!b) try { b = JSON.parse(sessionStorage.getItem(BASE_KEY)); } catch (err) { /* none */ }
  return b && b.id === link.id && b.version === link.version ? JSON.parse(b.text) : null;
}
/* a copy of this bench (io/cloud-copy.js) */
const copier = cloudCopier({
  keeper: () => keeper, api, saver, link: () => cloud, relink: link => cloudLink(link), places: () => newPlaces(), placeName: w => placeName(w), toast,
  name: () => project.name, content: () => cloudContent(),
  setName: name => { setCloudOpening(true); try { setBenchName(name); scheduleSave(); } finally { setCloudOpening(false); } },
  copied: link => cloudThumb(link, true),
});
/* the conflict: saved elsewhere since this copy was opened, and changed here too. One question; whichever is not chosen is
   kept. Closed without an answer, the bench stays in this browser and is saved nowhere until Save to cloud asks again */
function cloudConflict(head, words, answers) {
  const dlg = document.getElementById('cloudConflict'), link = cloud;
  document.getElementById('cloudConflictText').textContent = words;
  const done = () => dlg.close();
  document.getElementById('ccTheirs').onclick = () => { done(); keepSnapshot('Before opening the cloud\u2019s newer version'); answers.theirs(); };
  document.getElementById('ccCopy').onclick = async () => {
    done();
    await copier.keep(link);
  };
  document.getElementById('ccMine').onclick = () => { done(); answers.mine(); };
  const later = () => toast('Your changes stay in this browser, and are not saved to the cloud until you choose: Save to cloud asks again.', true);
  dlg.oncancel = later;
  document.getElementById('ccLater').onclick = () => { done(); later(); };
  // merging the two: only when the version this copy came from is still in the history
  const dif = document.getElementById('ccDiffers'); dif.textContent = '';
  try { dif.textContent = benchDiffers(head.content).replace('Against now', 'The newer one, against yours').replace(/ \(now /g, ' (yours '); } catch (err) { /* not said */ }
  dif.hidden = !dif.textContent;
  const mergeBtn = document.getElementById('ccMerge'), why = document.getElementById('ccWhyNot');
  mergeBtn.hidden = why.hidden = true;
  if (link.version) versionContent(link.id, link.version).catch(err => { const b = baseHere(link); if (b) return b; throw err; }).then(base => {
    if (!dlg.open || cloud !== link) return;
    mergeBtn.hidden = false;
    mergeBtn.onclick = () => { done(); conflictMerge(link, base, head.updated_by && account && head.updated_by.id !== account.user.id ? 'by ' + head.updated_by.name : 'from another tab or device'); };
  }).catch(err => {
    if (cloud !== link) return;
    why.hidden = false;
    why.textContent = err.status === 404 ? 'They cannot be merged: version ' + link.version + ', which this copy came from, is no longer in the history, so what each has changed cannot be told apart.'
      : 'Merging the two is not possible just now: the version this copy came from could not be read (' + err.message + ').';
  });
  askOpen(dlg);
}
/* the save conflict resolved as a merge: the cloud's newer version is the target, this copy the
   source, and the version this copy came from is the common base */
function conflictMerge(link, base, who) {
  const ours = JSON.parse(cloudContent());
  mergeDialog({
    title: 'Merge my changes into “' + link.name + '”',
    target: { id: link.id, name: link.name }, source: { name: 'mine' }, baseWord: 'version ' + link.version + ', which this copy came from',
    parts: async () => { const T = await api('/v1/benches/' + link.id); return { base, T, S: { content: JSON.stringify(ours), version: null } }; },
    sourceWord: 'My changes here', keptLabel: 'Before merging my changes', mergedLabel: T => 'Merged with version ' + T.version + (who.startsWith('by ') ? ', saved ' + who : ''),
    openWord: T => '“' + T.name + '” merged with my changes',
    toastWord: 'Merged: look it over. It saves to the cloud as a version of its own; undo takes it back.',
  });
}
/* ---------- My files: JEKsuite ----------
   Every cloud bench, of every app, is on JEKsuite (jek/tools/jeksuite.html), the JEK hub, opened in a tab of its own
   (named, so it is the same tab each time): the bar's cloud button, File › My files, #benches and My parts' Manage
   link open it there. A bench opened from it comes back here as #cloud=<id>. */
export const SPACE_URL = '/jek/tools/jeksuite.html';
export function openSpace(hash) { const w = window.open(SPACE_URL + '#' + (hash || 'files'), 'jeksuite'); if (w) w.focus(); }
// where Save to cloud puts a bench first: the person's own workspace
export const cloudPlace = { ws: null, folder: null };
const whenAgo = t => {
  const d = new Date(t), s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  const hm = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return new Date().toDateString() === d.toDateString() ? 'today ' + hm : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }) + ' ' + hm;
};
/* a JEKion bench (the same workspaces hold both tools' benches) opens in JEKion, in a tab of its own */
const JEKION_URL = '/jek/tools/jekion.html';
const openInJekion = (b, version) => { const w = window.open(JEKION_URL + '#cloud=' + b.id + (version ? '@' + version : ''), 'jekion'); if (w) w.focus(); };    // the one JEKion tab, named
const JEKCAD_URL = '/jek/tools/jekcad.html';
const openInJekcad = (b, version) => { const w = window.open(JEKCAD_URL + '#cloud=' + b.id + (version ? '@' + version : ''), 'jekcad'); if (w) w.focus(); };    // the one JEKcad tab
const JEKFILM_URL = '/jek/tools/jekfilm.html';
const openInJekfilm = (b, version) => { const w = window.open(JEKFILM_URL + '#cloud=' + b.id + (version ? '@' + version : ''), 'jekfilm'); if (w) w.focus(); };    // the one JEKfilm tab
// the workspaces (but one) the person can save a bench to: a copy goes to one of them
export const copyPlaces = (notWs) => (account ? account.workspaces : []).filter(w => w.id !== notWs && w.kind !== 'institution' && w.active && ['owner', 'admin', 'editor'].includes(w.role || 'owner'));
const placeName = w => w.kind === 'personal' ? 'My files' : w.name;
/* ---------- merging a save conflict ----------
   This copy's changes and the cloud's newer version, item by item (shared/io/merge.js), over the version this copy
   came from. The cloud's is kept as a version first ("Before merging"), the merged bench is opened on the bench
   to look at, and its next save is a labelled version. Comparing versions and merging forks are JEKsuite's. */
const versionContent = async (id, v) => JSON.parse((await api('/v1/benches/' + id + '/versions/' + v)).content);
/* the merge dialog: a three-way merge of the target's head and a source over a common base,
   each clash chosen by hand, the gains listed, and the result opened on the bench as a new
   version of the target, the target's head kept first as a version to come back to */
async function mergeDialog(o) {
  const dlg = document.getElementById('mergeDialog'), body = document.getElementById('mergeBody'), go = document.getElementById('mergeGo');
  const target = o.target, source = o.source;
  document.getElementById('mergeTitle').textContent = o.title;
  body.replaceChildren(h('p', null, 'Working out the merge…'));
  go.disabled = true;
  if (!dlg.open) dlg.showModal();
  let m, T, S;
  try {
    const parts = await o.parts(); T = parts.T; S = parts.S;
    m = merge3(parts.base, JSON.parse(T.content), JSON.parse(S.content));
  } catch (err) { body.replaceChildren(h('p', { class: 'rt-error' }, err.message)); return; }
  const brings = diffProject(JSON.parse(T.content), resolve(m));
  const n = m.taken.source + m.taken.both;
  const rows = m.conflicts.map((c, i) => {
    const pick = side => h('label', null, h('input', { type: 'radio', name: 'mc' + i, value: side, checked: side === 'target', onchange: () => { c.choice = side; } }), ' ' + (side === 'target' ? '“' + target.name + '”: ' : (source.id ? '“' + source.name + '”: ' : 'Mine: ')) + (c.key ? showValue(c[side]) : c[side] ? 'keep it' : 'remove it'));
    return h('li', null, h('span', null, KIND_WORD[c.kind] + ' ' + c.label + (c.key && c.kind !== 'settings' ? ', ' + c.key : '')), pick('target'), pick('source'));
  });
  body.replaceChildren(
    h('p', null, o.sourceWord + (S.version ? ' (version ' + S.version + ')' : '') + ', since ' + o.baseWord + ': ' + n + (n === 1 ? ' change goes in' : ' changes go in') + (m.taken.target ? ', beside ' + m.taken.target + ' of “' + target.name + '”’s own' : '') + '. ' +
      (m.conflicts.length ? 'Both changed the same thing in ' + m.conflicts.length + (m.conflicts.length === 1 ? ' place: choose which to keep.' : ' places: choose which to keep.') : 'Nothing clashes.')),
    ...(m.conflicts.length ? [h('h3', null, 'Choose'), h('ul', { class: 'rt-difflist conflicts' }, ...rows)] : []),
    h('h3', null, 'What “' + target.name + '” will gain'), ...diffNodes(brings, 'now', 'merged').slice(1),
    h('p', { class: 'rt-subsmall' }, '“' + target.name + '” as it is now is kept as a version first (“' + o.keptLabel + '”). The merged bench opens on the bench for you to look at and is saved to the cloud as a version of its own; undo on the bench, or restore the version before, takes it back.'));
  // the gains list follows the choices
  body.addEventListener('change', () => { const d = diffProject(JSON.parse(T.content), resolve(m)); const ul = body.querySelectorAll('ul.rt-difflist:not(.conflicts)')[0]; const fresh = diffNodes(d, 'now', 'merged').slice(1)[0]; if (ul && fresh) ul.replaceWith(fresh); });
  go.disabled = false;
  go.onclick = async () => {
    go.disabled = true;
    try {
      // the target as it is now, kept: a version to come back to
      const kept = await api('/v1/benches/' + target.id, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'If-Match': '"' + T.version + '"' },
        body: JSON.stringify({ content: T.content, name: T.name, checkpoint: true, label: o.keptLabel }) });
      const merged = resolve(m); merged.name = T.name;
      setCloudOpening(true);
      try { openProjectData(merged, o.openWord(T), true); } finally { setCloudOpening(false); }
      cloudLink({ id: target.id, ws: T.workspace_id, version: kept.version, name: T.name, dirty: true, label: o.mergedLabel(T, S) });
      cloudChanged();
      dlg.close();
      toast(o.toastWord);
    } catch (err) {
      toast(err.status === 423 ? (err.editing ? err.editing.name : 'Someone') + ' is editing “' + target.name + '”: merge when they are done.' : err.status === 409 ? '“' + target.name + '” changed just now: open the merge again.' : err.message, true);
      go.disabled = false;
    }
  };
}
/* the File menu's cloud items: there with accounts, greyed when not possible (JEKsuite's mark at the bar's left is always there) */
function cloudGates() {
  const show = accountsOn(), why = proWhy(), it = DESIGNER ? 'design' : 'bench';
  saveShown(savesToCloud(), { cloud: 'Save the ' + it + ' to the cloud, and a version in its history', file: 'Save the ' + it + ' as a .' + { ray: 'jekray', optic: 'optic', rf: 'jekrf', rfd: 'rfd' }[PAGE_MODE] + ' file' }, cloudStanding(cloud) === 'out');
  savedShown();
  loadTasters(!!account && !!why);                     // signed in without a plan: this month's free uses
  // the badges (Pro, Free account) on what needs them, Share link among them, shown while it is needed
  needsShown();
  for (const id of ['btnCloudList', 'btnCloudSave', 'btnCloudFork', 'btnCloudHist']) document.getElementById(id).hidden = !show;
  if (!show) return;
  gateItem(document.getElementById('btnCloudList'), account ? '' : why, 'account');
  gateItem(document.getElementById('btnCloudSave'), why);
  gateItem(document.getElementById('btnCloudFork'), why || (cloud ? '' : 'This bench is not in the cloud yet: Save to cloud first'), why ? null : 'Not in the cloud');
  gateItem(document.getElementById('btnCloudHist'), !account ? why : cloud ? '' : 'This bench is not in the cloud yet: Save to cloud first', account ? 'Not in the cloud' : 'account');
}
export function cloudMenuShown() {
  fillRail();
  cloudGates();
}

/* the page's wiring for this module: done once, from boot.js, after every module is loaded */
export function wireCloud() {
  wireSavedLine({ title: { ray: 'JEKray', rf: 'JEKrf', optic: 'Optics designer', rfd: 'RF designer' }[PAGE_MODE], saver, viewer: viewsOnly, name: () => project && project.name, room: () => keeper.room(), toCloud: savesToCloud });
  hooks.signedOutOf = () => saver.sayOut();
  hooks.proWhy = proWhy; hooks.proFix = proFix;
  setExpGate(() => (accountsOn() && !account ? 'Sign in, top right, to use experimental features: a free account is enough' : ''));    // any account: a free one or JEKrayPro
  window.addEventListener('online', async () => {
    const link = cloud;
    if (!link || !link.dirty || !accountsOn()) return;
    if (account) { cloudPush({ quiet: true }); saver.leaseRenew(); return; }
    // A reload while offline restored the edit but could not check the session.
    // Retry only an unreachable account. A confirmed sign-out stays signed out.
    // accountLoadedHere pushes the pending edit once the session is confirmed.
    const pending = accountLoaded;
    await pending;
    if (pending === accountLoaded && !accountKnown && !account && cloud === link && link.dirty) {
      setAccount(undefined);
      accountShown();
    }
  });

  saver.wire();

  {
    // the link kept for a reload: the one the autosave carries, in the same write as the bench, so the two always belong
    // together. (An autosave from before it did: the link kept beside it, when it names the same bench; every tab wrote
    // both, so after a crash they could come from two tabs, and the bench restored would be saved over the other's.)
    try {
      const raw = !TEST_MODE && !EMBED && keeper.begin((location.hash.match(/^#cloud=([A-Za-z0-9_-]+)(?::\w+)?$/) || [])[1]), v = raw && JSON.parse(localStorage.getItem(CLOUD_KEY)), of = autosaveCloudOf(raw);
      const link = raw && /^\{"cloudOf":[^{]*"keptBy"/.test(raw.slice(0, 400)) ? JSON.parse(raw).cloudLink : v && v.id && of === v.id ? v : null;
      if (link && link.id) { delete link.newer; setCloud(link); }
      else if (v && v.id) {
        localStorage.removeItem(CLOUD_KEY);
        setTimeout(() => toast('Restored your last session in this browser. It is not linked to \u201c' + (v.name || 'your cloud bench') + '\u201d in the cloud, as it may have come from another tab: open that bench again from My files to carry on with it.'), 2500);
      }
    } catch (err) { /* none */ }
    document.getElementById('btnCloudSave').addEventListener('click', e => { if (!gated(e.currentTarget)) cloudSave(); });
    document.getElementById('btnCloudList').addEventListener('click', e => { if (!gated(e.currentTarget)) openSpace(); });
    // its history, on JEKsuite, with the last changes made here in it
    document.getElementById('btnCloudHist').addEventListener('click', e => { if (gated(e.currentTarget) || !cloud) return; if (cloud.dirty) cloudPush({ quiet: true }); openSpace('history=' + cloud.id); });
    // JEKsuite's mark at the bar's far left, always there (JEKsuite signs people in itself): its own tab, the same one
    // each time, brought to the front
    wireSwitcher(PAGE_MODE === 'optic' ? 'jekoptic' : PAGE_MODE === 'rf' ? 'jekrf' : PAGE_MODE === 'rfd' ? 'jekrfd' : 'jekray', { signedIn: () => !!account });
    // Make a copy: what is on the bench now becomes a cloud bench of its own, which remembers this one
    document.getElementById('btnCloudFork').addEventListener('click', e => { if (!gated(e.currentTarget) && cloud) copier.make(); });
    document.getElementById('mergeCancel').addEventListener('click', () => document.getElementById('mergeDialog').close());
    document.getElementById('cloudLockTake').addEventListener('click', async () => {
      if (!cloud) return;
      const name = lease.editing ? lease.editing.name : 'them';
      if (!confirm('Take over this bench from ' + name + '? They can no longer save it. Changes you have made here are saved over the cloud\u2019s copy, and their last save stays in its history.')) return;
      saver.takeOver();
    });
    document.getElementById('cloudLockCopy').addEventListener('click', () => document.getElementById('btnCloudFork').click());
    document.getElementById('subClose').addEventListener('click', () => document.getElementById('subDialog').close());
  }

  {
    // the outcome of a sign-in, reported once, and taken out of the address
    const q = new URLSearchParams(location.search), outcome = q.get('jekauth'), code = q.get('jekauthcode');
    if (outcome) {
      q.delete('jekauth'); q.delete('jekauthcode');
      window.history.replaceState(window.history.state, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
      const m = AUTH_OUTCOMES[outcome];
      // the provider's own error code, when it gave one, so the reason can be looked up
      if (m) setTimeout(() => toast(m[0] + (code && /^[\w-]{1,40}$/.test(code) ? ' (Microsoft: ' + code + ')' : ''), m[1]), 600);
    }
    const billing = q.get('jekbilling');
    if (billing) {
      q.delete('jekbilling');
      window.history.replaceState(window.history.state, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
      if (billing === 'cancelled') setTimeout(() => toast('Payment cancelled: nothing was charged'), 600);
      if (billing === 'success' && accountsOn()) setTimeout(() => awaitPlan(), 300);
    }
    accountShown();
  }

}
