import { KIND_WORD, diffProject, merge3, plainWord, resolve, showChange } from '../../../shared/io/merge.js';
import { diffNodes } from '../../../shared/ui/diff.js';
import { track } from '../../../shared/io/usage.js';
import { expRead, expWrite } from '../../../shared/core/exp-list.js';
import { expWindow } from '../../../shared/ui/exp-window.js';
import { APPS, OTHER_KINDS, appOf, appsShown, shortOf, thingOf, closeMenu, helpLine, iconNode, menuIcons, menuOpenFor, openApp, openMenu, setSpaceTheme, spaceTheme, toast } from './dom.js';
import { h } from '../../../shared/ui/dom.js';
import { wireSwitcher } from '../../../shared/ui/switcher.js';
import { SORTS, countOf, doneSay, folderCounts, folderFits, folderTree, kindMany, manyOf, notCompared, runOf, sortBenches } from '../core/files.js';
import { changedAgo, docKind, folderKids, folderPath, folderStats, nameOrder, sizeWords } from '../../../shared/core/folders.js';
import { EARLIER_KEYS, KEPT_KEYS, earlierHere, keptHere } from '../core/kept.js';
import { API_BASE, account, accountAway, accountKnown, accountMenuRows, api, avatarNode, fillAccount, setAccount, showSubscribe, showTeam } from '../../../shared/io/account.js';
import { FILE_KINDS, MAX_CLOUD_FILE, acceptOf, fileKind, readCloudFile, replaceFile, uploadFile } from '../../../shared/io/my-files.js';

/* ==========================================================================
   JEKsuite's home: every cloud bench of every app, as a CAD system's documents page. Places down the left (the
   apps, each workspace, Recent, its folders, My parts, My links, the bin), the benches as cards with their pictures,
   or as rows, of every app or one. A bench opens in its own app, in that app's tab (#cloud=<id>); a card's ⋯ menu
   also gives its history, forks, renames, moves, copies to another workspace and deletes; a bench's history opens a
   copy of any version, compares two, forks from one, restores one, and merges a fork back. New starts a bench in an
   app, in the cloud when the workspace can save there. Taken from what was JEKray's My files page (io/cloud.js),
   which this page replaces.
   ========================================================================== */
export const cloudPlace = { ws: null, folder: null, q: '', view: 'home', history: null, flash: null, cmp: null, app: null, only: null, qAll: false };
const HOME_KEY = 'jek-home-view';
/* (rows: a phone's list or cards; view: 'pictures' in a wider window, else its list; sort: none chosen yet is by name there, by
   date on a phone) */
const homeView = { sort: null, flip: false, rows: false, view: 'list', details: true, open: [], roots: {} };
/* the benches picked (Ctrl-click, Shift-click, a card's tick): kept while the place shown stays the same */
const picked = new Set(), pickedF = new Set();   // benches, and folders
let pickedAt = '', pickAnchor = null;
/* what was cut or copied, until it is pasted or let go of: { cut, ws, benches, folders }; and what a paste has made or moved,
   to be selected once the list is drawn with it */
let clip = null, pickNext = null;
/* what is being dragged ({ benches, folders }), every bench of the workspace as last read (for what each folder
   holds), and what the keys do in the list shown (Ctrl+A, Delete, F2, Escape) */
let dragItems = null, noDrop = '', noDropT = null, allSeen = null, homeKeys = null;
/* a name asked for in a small dialog (a copy's): the name given, or null when it is cancelled */
function askName(title, label, value, okLabel, note) {
  return new Promise(res => {
    let dlg = document.getElementById('spaceNameDialog'), out = null;
    if (dlg) dlg.remove();
    const inp = h('input', { type: 'text', id: 'spaceNameInput', value, spellcheck: 'false', maxlength: '120' });
    dlg = h('dialog', { class: 'rt-dialog', id: 'spaceNameDialog', 'aria-labelledby': 'spaceNameTitle' }, h('h2', { id: 'spaceNameTitle' }, title),
      h('form', { method: 'dialog', onsubmit: e => { e.preventDefault(); out = inp.value.trim(); dlg.close(); } },
        h('div', { class: 'rt-rows' }, h('div', { class: 'rt-f wide' }, h('label', { for: 'spaceNameInput' }, label), inp)), note ? h('p', { class: 'rt-subsmall' }, note) : null,
        h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => dlg.close() }, 'Cancel'), h('button', { class: 'rt-btn primary', type: 'submit', id: 'spaceNameOk' }, okLabel))));
    dlg.addEventListener('close', () => { dlg.remove(); res(out); });
    document.body.append(dlg); dlg.showModal(); inp.select();
  });
}
/* a question asked in the page's own dialog: true for yes */
function askYes(title, text, okLabel, plain) {
  return new Promise(res => {
    let out = false;
    const dlg = h('dialog', { class: 'rt-dialog', id: 'spaceAskDialog', 'aria-labelledby': 'spaceAskTitle' }, h('h2', { id: 'spaceAskTitle' }, title), h('p', null, text),
      h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => dlg.close() }, 'Cancel'),
        h('button', { class: 'rt-btn primary' + (plain ? '' : ' danger'), type: 'button', id: 'spaceAskOk', onclick: () => { out = true; dlg.close(); } }, okLabel)));
    dlg.addEventListener('close', () => { dlg.remove(); res(out); });
    document.body.append(dlg); dlg.showModal(); document.getElementById('spaceAskOk').focus();
  });
}
/* a name typed in place: Enter or leaving it keeps it, Escape puts things back. A save that answers false was not made:
   the name typed stays in its box, to try again */
function nameInput(value, label, save, cancel) {
  const inp = h('input', { type: 'text', class: 'rt-hrename', value, maxlength: '120', spellcheck: 'false', 'aria-label': label, placeholder: label });
  let done = false;
  const end = keep => { if (done) return; done = true; const v = inp.value.trim(); if (!keep || !v || v === value) { cancel(); return; } Promise.resolve(save(v)).then(ok => { if (ok === false) done = false; }); };
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); end(true); } else if (e.key === 'Escape') { e.preventDefault(); end(false); } });
  inp.addEventListener('blur', () => end(true));
  for (const ev of ['click', 'dblclick', 'pointerdown', 'dragstart']) inp.addEventListener(ev, e => e.stopPropagation());
  return inp;
}
const homeIcon = name => iconNode(name);
const closeHomeMenu = () => closeMenu();
const openHomeMenu = (btn, items) => openMenu(btn, items);
/* a place chosen from a list in a pop-up: every one shown at once ([what it stands for, its name, its icon]) */
function choosePlace(btn, note, options, done, foot) {
  openMenu(btn, [h('div', { class: 'rt-menunote' }, note), ...options.map(([v, t, icon]) => h('button', { type: 'button', role: 'menuitem', 'data-to': v, title: t, onclick: () => { closeMenu(); done(v); } }, iconNode(icon || 'folder'), h('span', null, t))), foot ? h('div', { class: 'rt-menunote rt-hfootnote' }, foot) : null], 'rt-hchoose');
}
const jsonBody = body => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const shortUrl = id => location.origin + '/s/' + id;
let homeSeq = 0, homeRO = null;
/* the folders of the other workspaces, for the rail's tree, as they were last read */
const wsFolders = Object.assign(new Map(), { read: new Set() });
/* ---------- the place, in the address ----------
   What is looked at is in the page's address, so that a reload, Back and a bookmark come to it: nothing for JEKsuite's
   home, #files for the top of the person's own files, #folder=<id>, #ws=<id> (joined by &), #recent, #bin, #links, #app=<id>
   (every file of one app) and #versions=<id>. It
   is written as the place is drawn, and read as the page opens and on Back and Forward. */
export function placeAddress() {
  const P = cloudPlace, mine = personalWs(), bits = [];
  if (P.view === 'history' && P.history) return '#versions=' + P.history.id;
  if (P.view === 'home') return '';
  if (P.view === 'kind') bits.push('app=' + P.app);
  if (P.ws && mine && P.ws !== mine.id) bits.push('ws=' + P.ws);
  if (P.view !== 'folder' && P.view !== 'kind') bits.push(P.view); else if (P.folder) bits.push('folder=' + P.folder);
  return '#' + (bits.join('&') || 'files');
}
/* ---------- on a phone ----------
   700 px or less across (style.css has the same width): the rail is a drawer over the page, opened by the bar's menu
   button; closed by a tap beside it, Escape, Back or a choice in it. While it is open the rest of the page is out of reach
   and the focus stays in it; closed, the focus is the button's again. Being open is an entry in the history, so that Back
   closes it: a place chosen in it takes that entry's place, and anything else that closes it goes back over it. */
const onPhone = () => typeof matchMedia === 'function' && matchMedia('(max-width: 700px)').matches;
/* ---------- Back, Forward and Up ----------
   Each place in the history carries its number (state.at), so that Back and Forward know whether there is a place of this
   page's to go to; the last one is kept for a reload (sessionStorage). A place come to from outside takes the next number. */
const TOP_KEY = 'jeksuite-steps';
let stepAt = 0, stepTop = 0, upTo = null, upWhy = '';
const keepTop = () => { try { sessionStorage.setItem(TOP_KEY, String(stepTop)); } catch (err) { /* this load only */ } };
export function step(how, url) {
  if (how === 'push') { stepTop = ++stepAt; keepTop(); }
  window.history[how + 'State']({ at: stepAt }, '', url);
  sayNav();
}
function readStep() {
  const s = window.history.state;
  if (s && typeof s.at === 'number') { stepAt = s.at; stepTop = Math.max(stepTop, stepAt); } else { stepTop = ++stepAt; window.history.replaceState({ at: stepAt }, ''); }
  keepTop(); sayNav();
}
function sayNav() {
  const set = (id, why, tip) => { const b = document.getElementById(id); b.setAttribute('aria-disabled', String(!!why)); b.title = why || tip; };
  set('homeBack', stepAt > 0 || cloudPlace.q ? '' : 'No place before this one', cloudPlace.q ? 'Back, out of the search' : 'Back (Alt+Left)');
  set('homeFwd', stepAt < stepTop ? '' : 'No place after this one', 'Forward (Alt+Right)');
  set('homeUp', upTo ? '' : upWhy || 'This is the top', 'Up (Backspace or Alt+Up)');
}
function goBack() {
  if (cloudPlace.q) { document.getElementById('homeSearch').value = ''; Object.assign(cloudPlace, { q: '', qAll: false }); fillHome(); } else if (stepAt > 0) window.history.back();
}
function wireNav() {
  const s = window.history.state;
  if (s && typeof s.at === 'number') { stepAt = s.at; try { stepTop = Math.max(stepAt, Number(sessionStorage.getItem(TOP_KEY)) || 0); } catch (err) { stepTop = stepAt; } }
  else window.history.replaceState({ at: 0 }, '');
  for (const [id, icon, fn] of [['homeBack', 'back', goBack], ['homeFwd', 'forward', () => { if (stepAt < stepTop) window.history.forward(); }], ['homeUp', 'up', () => { if (upTo) upTo(); }]]) {
    const b = document.getElementById(id); b.append(iconNode(icon)); b.addEventListener('click', fn);
  }
  sayNav();
}
/* ---------- the commands ----------
   The row under the bar, in a window wider than a phone's: made once, and told by fillHome (setCommands) what each does in
   the place shown, or why it does nothing (its tip then, and a note when it is pressed). */
const COMMANDS = [['cmdUpload', 'upload', 'Upload'], null, ['cmdCut', 'cut', 'Cut', 'Ctrl+X'], ['cmdCopy', 'dup', 'Copy', 'Ctrl+C'], ['cmdPaste', 'paste', 'Paste', 'Ctrl+V'],
  ['cmdRename', 'rename', 'Rename', 'F2'], ['cmdDelete', 'trash', 'Delete', 'Delete'], undefined, ['cmdMembers', 'users', 'Members'], ['cmdSort', 'sort', 'Sort', '', true], ['cmdView', 'list', 'View', '', true], ['cmdDetails', 'side', 'Details']];
let cmdNow = {};
const sideFits = () => typeof matchMedia !== 'function' || matchMedia('(min-width: 1100px)').matches;
function wireCommands() {
  document.getElementById('homeCmd').append(...COMMANDS.map(c => (c === null ? h('span', { class: 'sep' }) : c === undefined ? h('span', { class: 'gap' })
    : h('button', { type: 'button', class: 'rt-btn quiet', id: c[0], 'aria-label': c[2], 'aria-haspopup': c[4] ? 'menu' : null, 'aria-expanded': c[4] ? 'false' : null,
      onclick: e => { const now = cmdNow[c[0]]; if (now && now.why) toast(c[2] + ': ' + now.why); else if (now) now.fn(e.currentTarget); } }, homeIcon(c[1]), h('span', { class: 'w' }, c[2] + (c[4] ? ' ▾' : ''))))));
}
function setCommands(now) {
  cmdNow = now;
  for (const c of COMMANDS) {
    if (!c) continue;
    const b = document.getElementById(c[0]), n = now[c[0]];
    b.hidden = !n; if (!n) continue;
    b.setAttribute('aria-disabled', String(!!n.why));
    b.title = n.why ? c[2] + ': ' + n.why : (n.tip || c[2]) + (c[3] ? ' (' + c[3] + ')' : '');
    if (n.icon) b.querySelector('svg').replaceWith(homeIcon(n.icon));
    if (n.pressed !== undefined) b.setAttribute('aria-pressed', String(n.pressed));
  }
}
/* the path and New are in the bar and the commands; on a phone over the list, with its tools */
function arrange() {
  const phone = onPhone(), crumbs = document.getElementById('homeCrumbs'), nu = document.getElementById('homeNew'), hbar = document.querySelector('.rt-hbar'), addr = document.getElementById('homeAddr'), cmd = document.getElementById('homeCmd');
  if (phone && crumbs.parentNode !== hbar) hbar.prepend(crumbs); else if (!phone && crumbs.parentNode !== addr) addr.append(crumbs);
  if (!phone && nu.parentNode !== cmd) cmd.prepend(nu);
}
/* the strip at the foot: what is shown and picked, the storage, and whether it is all in the cloud */
function sayStrip(count, store, state, bad) {
  const was = document.getElementById('homeStrip');
  was.replaceChildren(...[h('span', { id: 'stripCount', role: 'status' }, count), h('span', { class: 'gap' }), store, state ? h('span', { id: 'stripState', class: bad ? 'bad' : '' }, state) : null].filter(Boolean));
}

let railAt = null, railEntry = false, railBack = false;   // the address it was opened at; its entry left to the place chosen; a step back of its own
function openRail() {
  const rail = document.getElementById('homeRail');
  if (railAt !== null || !onPhone()) return;
  closeMenu();
  railAt = location.hash;
  step('push', location.href);
  rail.classList.add('open'); rail.setAttribute('role', 'dialog'); rail.setAttribute('aria-modal', 'true');
  railRest(true);
  (rail.querySelector('[aria-current=true]') || rail.querySelector('button')).focus();
}
function closeRail(how) {
  if (railAt === null) return;
  const rail = document.getElementById('homeRail');
  railAt = null;
  rail.classList.remove('open'); rail.removeAttribute('role'); rail.removeAttribute('aria-modal');
  railRest(false);
  document.getElementById('homeMenu').focus();
  if (how === 'chosen') railEntry = true; else if (how !== 'back') { railBack = true; window.history.back(); }
}
const railRest = open => {
  document.getElementById('homeShade').hidden = !open;
  document.getElementById('homeMenu').setAttribute('aria-expanded', String(open));
  for (const el of [document.querySelector('.rt-hhead'), document.getElementById('homeMain')]) el.inert = open;
};
/* what the rail holds, put in it: on a phone with a Close at its top; drawn again while it is open (a folder of the tree
   opened, or something changed elsewhere), the focus stays where it was */
function fillRail(items) {
  const rail = document.getElementById('homeRail'), at = railAt === null ? -1 : [...rail.querySelectorAll('button')].indexOf(document.activeElement);
  rail.replaceChildren(...(onPhone() ? [h('button', { type: 'button', class: 'rt-hrailclose', onclick: () => closeRail() }, homeIcon('close'), h('span', null, 'Close'))] : []), ...items);
  if (at >= 0) { const all = rail.querySelectorAll('button'); all[Math.min(at, all.length - 1)].focus(); }
}
function wireRail() {
  const rail = document.getElementById('homeRail'), btn = document.getElementById('homeMenu');
  btn.append(iconNode('menu'));
  btn.addEventListener('click', openRail);
  document.getElementById('homeShade').addEventListener('click', () => closeRail());
  // (before the button's own: what it does then finds the drawer closed. Download everything goes nowhere)
  rail.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.matches('.rt-htwist, .rt-hrailclose')) closeRail(b.id === 'homeExport' ? '' : 'chosen'); }, true);
  rail.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || railAt === null) return;
    const all = [...rail.querySelectorAll('button, input')], end = e.shiftKey ? all[0] : all[all.length - 1];
    if (document.activeElement === end) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0]).focus(); }
  });
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || railAt === null || document.querySelector('.rt-hmenu, dialog[open]') || e.target.matches('input')) return;
    e.stopPropagation(); closeRail();
  }, true);
  matchMedia('(max-width: 700px)').addEventListener('change', () => { closeRail(); fillHome(); });
  matchMedia('(min-width: 1100px)').addEventListener('change', () => fillHome());
}
/* a step in the history that was the drawer's alone: the place is as it was */
function railStep() {
  if (railBack) { railBack = false; return true; }
  const same = railAt === location.hash;
  closeRail('back');
  return same;
}

let addressRead = true;   // the place is the one the address gave: written over it, not after it
function writeAddress() {
  const to = placeAddress(), was = addressRead;
  addressRead = false;
  if (railEntry) {
    railEntry = false;
    if (to !== location.hash) step('replace', location.pathname + location.search + to); else { railBack = true; window.history.back(); }
    return;
  }
  if (to !== location.hash) step(was ? 'replace' : 'push', location.pathname + location.search + to);
}
/* the address read into cloudPlace: true when that is another place than the one shown */
function readAddress() {
  if (takeHistoryHash()) return true;
  if (location.hash === '#experimental') return false;                       // (boot.js: a window, not a place)
  const P = cloudPlace, at = new Map(location.hash.slice(1).split('&').map(x => x.split('='))), mine = personalWs();
  if (location.hash === placeAddress() && !P.q) return false;
  addressRead = true;
  // (an app's page there used to be: every file of that app. #benches, #parts and whatever else older links end in: the files)
  const app = APPS.some(a => a.id === at.get('app')) ? at.get('app') : null;
  Object.assign(P, { app, ws: at.get('ws') || (mine ? mine.id : null), folder: at.get('folder') || null, q: '', cmp: null,
    view: !location.hash || location.hash === '#' ? 'home' : at.has('versions') ? 'history' : ['recent', 'bin', 'links'].find(v => at.has(v)) || (app ? 'kind' : 'folder'), history: at.has('versions') ? { id: at.get('versions'), name: '' } : null });
  document.getElementById('homeSearch').value = '';
  return true;
}
/* #history=<id>: that bench's history (an app's File > History of this bench). Read once, and the address made #versions=<id>:
   asked for again, it is shown again */
function takeHistoryHash() {
  const m = location.hash.match(/^#history=(\w+)$/);
  if (!m) return false;
  Object.assign(cloudPlace, { app: null, view: 'history', folder: null, q: '', history: { id: m[1], name: '' }, cmp: null });
  step('replace', location.pathname + location.search + placeAddress());
  return true;
}
/* what is done to a bench here is told to the apps it is open in, in this browser (io/cloud-save.js: jek-cloud): they ask the
   cloud for it at once. (name: a new one) */
function tellApps(id, name) {
  try { const c = new BroadcastChannel('jek-cloud'); c.postMessage({ page: 'jeksuite', id, name, changed: true }); c.close(); } catch (err) { /* they hear of it within the minute */ }
}
/* A bench restored to an older version, or merged into, keeps the picture of what it was until an app saves it again: that
   picture is remembered here (by its address, which a new one changes) and not shown */
const STALE_KEY = 'jeksuite-oldpics';
const stalePics = () => { try { return JSON.parse(localStorage.getItem(STALE_KEY)) || {}; } catch (err) { return {}; } };
async function picIsOld(id) {
  try {
    const t = (await api('/v1/benches/' + id + '/versions')).bench.thumb, S = stalePics();
    delete S[id]; if (t) S[id] = t;
    localStorage.setItem(STALE_KEY, JSON.stringify(Object.fromEntries(Object.entries(S).slice(-200))));
  } catch (err) { /* the old picture stays */ }
}
const freshPics = list => { const S = stalePics(); for (const b of list) if (b && b.thumb && S[b.id] === b.thumb) b.thumb = null; };
export const personalWs = () => account && (account.workspaces.find(w => w.kind === 'personal') || account.workspaces[0]);
/* why the cloud's work is not open ('' when it is): no plan anywhere the person can save */
const newPlaces = () => (account ? account.workspaces : []).filter(w => w.kind === 'personal' || (w.kind !== 'institution' && w.active && ['owner', 'admin', 'editor'].includes(w.role || 'owner')));
const proWhy = () => (!account ? 'Sign in, top right' : newPlaces().some(w => w.active) ? '' : 'Needs JEKrayPro');
/* an empty list without a plan: where the work is instead */
const NO_CLOUD = 'Keeping work in the cloud needs JEKrayPro. Without it, each app keeps yours in this browser, and saves it as a file from its File menu.';
/* (not: what to say was not done, before the reason: 'The folder was not made'. The list is left as it is then, so that a
   name being typed stays in its box; it answers whether it was done. undo: a function giving the note's Undo) */
const homeSay = (fn, ok, not, undo) => async () => {
  try { const out = await fn(); if (ok) toast(typeof ok === 'function' ? ok(out) : ok, false, undo ? { label: 'Undo', fn: undo } : null); }
  catch (err) { toast((not ? not + ': ' : '') + whyNot(err, !not), true, null, 7000); if (err.status !== 404) return false; }
  fillHome();
  return true;
};
/* ---------- in this browser only ----------
   The work each app keeps in this browser that is no cloud bench's copy: a short list, over the benches in My files and
   in Recent, among what a search finds, and under the sign-in panel. Only read here (core/kept.js); Open opens the app,
   which brings it back. */
const keptNow = () => { try { return keptHere(k => localStorage.getItem(k), Object.keys(localStorage)); } catch (err) { return []; } };
const earlierNow = () => { try { return earlierHere(k => localStorage.getItem(k)); } catch (err) { return []; } };
/* signed out: also a cloud file's changes the cloud has not had */
const keptAlone = () => keptNow().filter(k => !k.id || (!account && k.waiting));
/* found: only what a search found, so no word of the earlier versions */
function keptList(list, found) {
  const before = found ? [] : earlierNow();
  // (nothing but earlier versions: said where the cloud does not have the work)
  if (!list.length && !(before.length && (!account || proWhy()))) return null;
  return h('section', { class: 'rt-hkept', id: 'homeKept', 'aria-labelledby': 'homeKeptTitle' },
    h('h3', { id: 'homeKeptTitle' }, 'In this browser only'),
    !list.length ? null : h('p', { class: 'rt-subsmall' }, 'The last work of each app that is not in the cloud. ' + (!account ? 'It stays when you sign in.' : proWhy() ? 'To keep it elsewhere, open it and save it as a file from the File menu.' : 'To keep it with your files, open it and press Save to cloud in the File menu.')),
    ...list.map(k => h('div', { class: 'rt-hkeptrow', 'data-kept': k.app }, h('span', { class: 'rt-htool ' + k.app }, shortOf(k.app)), h('b', { title: k.name }, k.name),
      h('small', null, (k.id ? 'Changes not in the cloud yet \u00b7 ' : '') + (k.at ? 'Kept ' + changedAgo(k.at) : '')), h('button', { type: 'button', class: 'rt-btn', title: 'Open it in ' + inApp(k.app), onclick: () => { track('cloud', 'app.' + k.app); openApp(k.app, k.id ? 'cloud=' + k.id : undefined); } }, 'Open'))),
    before.length ? h('p', { class: 'rt-hbefore', id: 'homeBefore' }, 'Older work kept in this browser: ', ...before.flatMap((e, i) => [i ? ', ' : '', h('button', { type: 'button', class: 'rt-link', 'data-before': e.app, title: 'The last is \u201c' + e.name + '\u201d, ' + changedAgo(e.at), onclick: () => openApp(e.app, 'versions') }, shortOf(e.app) + ' (' + e.n + ')')])) : null);
}
/* what each role in a team may do (the API's rules: jek-api/src/benches.js, teams.js) */
const MAY = { owner: 'Opens and changes everything, moves files out of the team, invites people and sets their roles, and pays for the team.',
  admin: 'Opens and changes everything, moves files out of the team, and invites people and sets their roles.',
  editor: 'Opens, saves, renames, moves and deletes the team’s files, and brings in files of their own. Cannot move files out of the team.',
  viewer: 'Opens and downloads the team’s files. Cannot change, move or delete them.' };
const ROLE_WORD = { owner: 'the owner', admin: 'an admin', editor: 'an editor', viewer: 'a viewer' };
/* the people of a team, each with their role and what it may do; inviting people and setting roles is in the team's own
   window (shared/io/account.js) */
async function showMembers(ws) {
  let t;
  try { t = await api('/v1/teams/' + ws.id); } catch (err) { toast('The members cannot be shown: ' + whyNot(err), true); return; }
  const manages = t.role === 'owner' || t.role === 'admin', me = account && account.user;
  const dlg = h('dialog', { class: 'rt-dialog', id: 'spaceMembers', 'aria-labelledby': 'spaceMembersTitle' }, h('h2', { id: 'spaceMembersTitle' }, 'Members of ' + t.name),
    h('p', null, 'You are ' + (ROLE_WORD[t.role] || t.role) + ' of this team.'),
    ...['owner', 'admin', 'editor', 'viewer'].filter(r => t.members.some(m => m.role === r)).map(r => h('div', { class: 'rt-hrole' },
      h('h3', null, r[0].toUpperCase() + r.slice(1)), h('p', { class: 'rt-subsmall' }, MAY[r]),
      h('ul', null, ...t.members.filter(m => m.role === r).map(m => h('li', null, avatarNode({ name: m.name, avatar: m.avatar }, 'small'), ' ' + m.name + (me && m.user_id === me.id ? ' (you)' : '')))))),
    h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', id: 'spaceMembersTeam', onclick: () => { dlg.close(); showTeam(t.id); } }, manages ? 'Invite people and set roles…' : 'About the team…'),
      h('button', { class: 'rt-btn primary', type: 'button', onclick: () => dlg.close() }, 'Close')));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg); dlg.showModal();
}
/* what the bin has to do with a full storage: said where something did not fit. Set by each list as it is read (an API that
   can delete for good says so: purges) */
let binPurges = false;
const binCounts = () => 'What is in the Bin counts towards it for its 30 days' + (binPurges ? ': empty the Bin to make room.' : '.');
/* why something was not done, in plain words, to follow a colon (or, start, to stand alone) */
const offLine = err => !err.status;
function whyNot(err, start) {
  const s = offLine(err) ? 'there is no connection. Try again when you are online.' : err.status === 402 ? 'that needs JEKrayPro.' : err.code === 'quota' ? err.message.replace(/^This/, 'this') + ' ' + binCounts()
    : err.status === 404 ? 'it was deleted elsewhere, and may be in the Bin.' : err.status === 429 ? 'too many changes were made just now. Try again in a minute.'
    : err.status >= 500 ? 'the service did not answer. Try again in a minute.' : err.message;
  return start ? s[0].toUpperCase() + s.slice(1) : s;
}
/* many changes made one after another ({ name, run }). The API takes so many a minute (429, with how long to wait): then it
   waits and carries on by itself, saying how far it is. What was deleted elsewhere is passed over; anything else that goes
   wrong stops it (each: is passed over too). It answers what was done, what was passed over, and why it stopped. */
let jobsOn = 0;
async function runJobs(jobs, doing, each) {
  const done = [], missed = [], n = jobs.length;
  let err = null;
  jobsOn++;
  try {
    for (const j of jobs) {
      for (let waits = 0; !err;) {
        try { await j.run(); done.push(j); break; }
        catch (e) {
          if (e.status === 429 && waits++ < 5) {
            toast(doing + ' ' + done.length + ' of ' + n + '… Only so many changes can be made a minute: it carries on by itself.', false, null, true);
            await new Promise(res => setTimeout(res, (e.retry_after || 60) * 1000));
          } else if (each || e.status === 404) { missed.push({ job: j, err: e }); break; } else err = e;
        }
      }
      if (err) break;
      if (n > 20 && done.length % 10 === 0) toast(doing + ' ' + done.length + ' of ' + n + '…', false, null, true);
    }
  } finally { jobsOn--; }
  return { done, missed, err };
}
/* what a run of changes says when it ends: all of it, or how far it got and why, with an Undo of what was done */
function sayJobs(r, n, all, did, undo) {
  const gone = r.missed.length ? (r.missed.length === 1 ? '“' + r.missed[0].job.name + '” was' : r.missed.length + ' were') + ' deleted elsewhere, and may be in the Bin' : '';
  const act = undo && r.done.length ? { label: 'Undo', fn: undo } : null;
  if (r.err) toast((n === 1 ? 'Not ' + did : doneSay(r.done.length, n, did)) + ': ' + whyNot(r.err), true, act, 8000);
  else if (gone) toast((r.done.length ? doneSay(r.done.length, n, did) + '. ' : '') + gone, !r.done.length, act, 8000);
  else toast(all, false, act);
  return !r.err;
}
/* a file in the folders saved to this computer, as it was uploaded */
async function homeDownload(b) {
  try {
    const { bytes } = await readCloudFile(b.id);
    const url = URL.createObjectURL(new Blob([bytes])), a = h('a', { href: url, download: b.name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    track('cloud', 'file.download');
  } catch (err) { toast('Could not download “' + b.name + '”: ' + err.message, true); }
}
/* a project saved to this computer as its app's own file, as it is in the cloud now */
const FILE_EXT = { jekray: 'jekray', jekoptic: 'optic', jekfilm: 'coat', jekrf: 'jekrf', jekrfd: 'rfd', jekion: 'jekion', jekcad: 'jekcad', jekbox: 'jekbox' };
async function homeSaveFile(b) {
  try {
    const { content } = await api('/v1/benches/' + b.id);
    let kind = b.tool; try { kind = TOOL_OF_FORMAT[JSON.parse(content).format] || kind; } catch (err) { /* as marked */ }
    const name = (b.name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '').trim() || 'Untitled') + '.' + (FILE_EXT[kind] || 'jekray');
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' })), a = h('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    track('cloud', 'bench.download');
  } catch (err) { toast('“' + b.name + '” was not downloaded: ' + whyNot(err), true); }
}
/* everything, as a zip the API makes (jek-api/src/export.js): what is in it said first */
async function downloadAll() {
  if (!await askYes('Download everything', 'One zip with what you and your teams keep in the cloud, in its folders: each one as its app’s own file, each uploaded file as it was, the files behind your share links, and your account’s details as text. '
    + 'What is in the Bin is not in it, nor earlier versions. Unzip it first: a file from it opens with File › Open in its app.', 'Download the zip', true)) return;
  const a = h('a', { href: API_BASE + '/v1/me/export', download: '' });
  document.body.append(a); a.click(); a.remove();
}
/* files from this computer kept in a folder: each checked here for its kind and size first, then uploaded */
async function homeUpload(ws, folder, list) {
  const files = [...list], left = [], ok = [];
  for (const f of files) {
    if (!fileKind(f.name)) left.push('“' + f.name + '” (the folders keep .stl, .step, .zmx, .zar, .dxf and pictures)');
    else if (f.size > MAX_CLOUD_FILE) left.push('“' + f.name + '” (over 50 MB)');
    else ok.push(f);
  }
  const r = await runJobs(ok.map(f => ({ name: f.name, run: () => uploadFile(ws, folder, f) })), 'Uploading', true);
  for (const x of r.missed) left.push('“' + x.job.name + '” (' + whyNot(x.err).replace(/\.$/, '') + ')');
  const kept = r.done.map(j => j.name);
  // one note for all of them: what was kept, and what was not and why
  toast([kept.length ? 'Kept ' + (kept.length === 1 ? '“' + kept[0] + '”' : countOf(kept.length, 'file')) + ' in the folder' : null,
    left.length ? 'Not kept: ' + left.slice(0, 4).join(', ') + (left.length > 4 ? ' and ' + (left.length - 4) + ' more' : '') : null].filter(Boolean).join('. '), !kept.length, null, left.length ? 10000 : 0);
  if (kept.length) { track('cloud', 'file.upload'); fillHome(); }
}
/* a cloud bench opened in its app, in that app's tab: a version as a copy (#cloud=<id>@<version>) */
async function homeOpenBench(id, version, b) {
  let tool = b && b.tool;
  if (!tool) { try { const full = await api('/v1/benches/' + id); tool = full.tool; try { tool = TOOL_OF_FORMAT[JSON.parse(full.content).format] || tool; } catch (err) { /* as marked */ } } catch (err) { tool = 'jekray'; } }
  else if (tool === 'jekray' && TOOL_OF_FORMAT[toolMap()[id]]) tool = toolMap()[id];
  track('cloud', 'open.' + (tool || 'jekray'));
  openApp(tool || 'jekray', 'cloud=' + id + (version ? '@' + version : ''));
}
// the workspaces (but one) the person can save a bench to: a copy goes to one of them
export const copyPlaces = (notWs) => (account ? account.workspaces : []).filter(w => w.id !== notWs && w.kind !== 'institution' && w.active && ['owner', 'admin', 'editor'].includes(w.role || 'owner'));
/* A bench's app, where the API's mark is behind what it holds: an API from before an app was made marks that app's
   benches JEKray's. Each bench marked JEKray's is looked at once (its content says its format), what was found is
   kept by its id for the next visit, and the list is drawn again if any turned out to be another app's. */
const TOOL_KEY = 'jeksuite-tools', TOOL_OF_FORMAT = { jekcad: 'jekcad', jekfilm: 'jekfilm', jekion: 'jekion', jekoptic: 'jekoptic', jekrf: 'jekrf', jekrfd: 'jekrfd', jekbox: 'jekbox' };
/* (what was found is kept by the bench's id: 'jekcad' and the like for good, since a bench never changes its app;
   'jekray' with the version it was seen at, as v<n>, so a bench the look failed on, or one saved over since, is
   looked at again. The store is read each time: JEKcad writes to it too, for each part studio it saves or opens.) */
const toolMap = () => { try { return JSON.parse(localStorage.getItem(TOOL_KEY)) || {}; } catch (err) { return {}; } };
let toolBusy = false;
function trueTools(list, again) {
  const M = toolMap(), ask = [];
  for (const b of list || []) { if (!b || (b.tool || 'jekray') !== 'jekray') continue; const k = M[b.id]; if (k && k !== 'jekray' && !/^v\d+$/.test(k)) b.tool = k; else if (k !== 'v' + b.version) ask.push(b); }
  if (!ask.length || toolBusy) return;
  toolBusy = true;
  (async () => {
    let found = false;
    // a few at a time, every one of them (a long list is not left half looked at)
    for (let i = 0; i < ask.length; i += 6) await Promise.all(ask.slice(i, i + 6).map(b => api('/v1/benches/' + b.id).then(full => { let fmt = null; try { fmt = JSON.parse(full.content).format; } catch (err) { /* not JSON: JEKray's */ } const t = TOOL_OF_FORMAT[fmt]; const now = toolMap(); now[b.id] = t || 'v' + (full.version || b.version); try { localStorage.setItem(TOOL_KEY, JSON.stringify(now)); } catch (err) { /* this visit */ } if (t) found = true; }, () => {})));
    toolBusy = false;
    if (found && again) again();
  })();
}
const placeName = w => w.kind === 'personal' ? 'My files' : w.name;
// a copy of a bench, as it is now, into another workspace: a fork there, so it remembers where it came from
function homeCopy(b, btn) {
  const places = copyPlaces(b.workspace_id);
  choosePlace(btn, 'Copy “' + b.name + '” to', places.map(w => [w.id, placeName(w), 'users']), v => {
    const w = places.find(x => x.id === v);
    askName('Copy “' + b.name + '” to ' + placeName(w), 'Name of the copy', b.name, 'Copy').then(name => {
      if (name === null) return;
      homeSay(async () => {
        const f = await api('/v1/benches/' + b.id + '/fork', Object.assign({ method: 'POST' }, jsonBody({ name: name || undefined, workspace_id: w.id })));
        Object.assign(cloudPlace, { ws: w.id, folder: null, view: 'folder', q: '', history: null, flash: f.id });
        return f;
      }, f => 'Copied to ' + placeName(w) + ' as “' + f.name + '”')();
    });
  });
}
// a copy beside it, in the same folder, of the bench as it is now or of one of its versions; named first. It remembers what
// it was made from (the API calls it a fork)
function homeFork(b, version, after) {
  const w = (account ? account.workspaces : []).find(x => x.id === (b.workspace_id || cloudPlace.ws));
  const path = b.folder_id && allSeen && allSeen.ws === (w && w.id) ? folderPath(allSeen.folders, b.folder_id).map(f => f.name).join(' › ') : '';
  const where = path ? 'the folder “' + path + '”' : b.folder_id ? 'the same folder' : w ? placeName(w) : 'the same place', team = w && w.kind !== 'personal' && path ? ' of ' + w.name : '';
  askName('Make a copy of “' + b.name + '”' + (version ? ', version ' + version : ''), 'Name of the copy', b.name + (version ? ' (v' + version + ')' : ' (copy)'), 'Make the copy',
    'It goes in ' + where + team + '. “' + b.name + '” is not changed, and changes made to the copy can be brought into it later.').then(name => {
    if (name === null) return;
    homeSay(async () => {
      const f = await api('/v1/benches/' + b.id + '/fork', Object.assign({ method: 'POST' }, jsonBody(Object.assign({ name: name || b.name + ' (copy)' }, version ? { version } : {}))));
      if (after) after(f); else cloudPlace.flash = f.id;
      return f;
    }, f => 'Made the copy “' + f.name + '” in ' + where + team, 'The copy was not made')();
  });
}
/* ---------- compare and merge ----------
   Compare: two versions of a bench, item by item (shared/io/merge.js). Merge: a fork back into
   the bench it came from, or that bench's changes into the fork, from the version the fork
   left at. The bench it lands in is checkpointed first ("Before merging"), the merged bench
   is opened on the bench to look at, and its next save is a labelled version. */
const versionContent = async (id, v) => JSON.parse((await api('/v1/benches/' + id + '/versions/' + v)).content);
const noCompare = what => h('p', { class: 'rt-nocompare' }, what + ' cannot be compared yet. Open a copy of each version to look at them side by side.');
const noMerge = what => h('p', { class: 'rt-nocompare' }, what + ' cannot be merged yet, so nothing has been changed. Open both, and make the changes you want in one of them.');
/* (known by its app before a second version is chosen) */
function cannotCompare(b, what) {
  document.getElementById('diffTitle').textContent = 'Compare versions of “' + b.name + '”';
  document.getElementById('diffBody').replaceChildren(noCompare(what));
  document.getElementById('diffDialog').showModal();
}
/* (now: the version the bench is at, when that is not kept in its history: its content is the bench's own) */
async function homeCompare(b, va, vb, now) {
  const dlg = document.getElementById('diffDialog'), body = document.getElementById('diffBody');
  const [lo, hi] = va < vb ? [va, vb] : [vb, va];
  document.getElementById('diffTitle').textContent = '“' + b.name + '”: version ' + lo + ' to ' + hi;
  body.replaceChildren(h('p', null, 'Comparing…'));
  if (!dlg.open) dlg.showModal();
  const at = async v => (v === now ? JSON.parse((await api('/v1/benches/' + b.id)).content) : versionContent(b.id, v));
  try {
    const [A, B] = await Promise.all([at(lo), at(hi)]), what = notCompared(A.format) || notCompared(B.format);
    if (what) { body.replaceChildren(noCompare(what)); return; }
    body.replaceChildren(...diffNodes(diffProject(A, B), 'version ' + lo, 'version ' + hi));
  } catch (err) { body.replaceChildren(h('p', { class: 'rt-error' }, err.message)); }
}
function homeMerge(target, source, baseVersion, baseBench) {
  mergeDialog({
    title: 'Bring the changes of “' + source.name + '” into “' + target.name + '”', target, source,
    baseWord: 'version ' + baseVersion + ' of “' + (baseBench === target.id ? target.name : source.name) + '”',
    parts: async () => { const [base, T, S] = await Promise.all([versionContent(baseBench, baseVersion), api('/v1/benches/' + target.id), api('/v1/benches/' + source.id)]); return { base, T, S }; },
    sourceWord: '“' + source.name + '”', keptLabel: 'Before merging “' + source.name + '”', mergedLabel: (T, S) => 'Merged from “' + source.name + '”, version ' + S.version,
    toastWord: 'Merged: “' + target.name + '” has a new version. Open it to look it over; its history keeps the one before.',
  });
}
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
    const tc = JSON.parse(T.content), sc = JSON.parse(S.content), what = notCompared(tc.format) || notCompared(sc.format);
    if (what) { body.replaceChildren(noMerge(what)); return; }
    m = merge3(parts.base, tc, sc);
  } catch (err) { body.replaceChildren(h('p', { class: 'rt-error' }, err.message)); return; }
  const brings = diffProject(JSON.parse(T.content), resolve(m));
  const rows = m.conflicts.map((c, i) => {
    const [mineIs, theirsIs] = c.key ? showChange(c.target, c.source, c.words && c.words[1]) : [c.target, c.source].map(v => (v ? 'keep it' : 'remove it'));
    const pick = side => h('label', null, h('input', { type: 'radio', name: 'mc' + i, value: side, checked: side === 'target', onchange: () => { c.choice = side; } }), ' ' + (side === 'target' ? '“' + target.name + '”: ' : (source.id ? '“' + source.name + '”: ' : 'Mine: ')) + (side === 'target' ? mineIs : theirsIs));
    return h('li', null, h('span', null, KIND_WORD[c.kind] + ' ' + c.label + (c.key && c.kind !== 'settings' ? ', ' + (c.words ? c.words[0] : plainWord(c.key)) : '')), pick('target'), pick('source'));
  });
  // (how many go in is how many are listed under it, and follows the choices)
  const goesIn = d => d.count + (d.count === 1 ? ' change goes in' : ' changes go in'), count = h('span', { id: 'mergeCount' }, goesIn(brings));
  body.replaceChildren(
    h('p', null, o.sourceWord + (S.version ? ' (version ' + S.version + ')' : '') + ', since ' + o.baseWord + ': ', count, '. ' +
      (m.conflicts.length ? 'Both changed the same thing in ' + m.conflicts.length + (m.conflicts.length === 1 ? ' place: choose which to keep.' : ' places: choose which to keep.') : 'Nothing clashes.')),
    ...(m.conflicts.length ? [h('h3', null, 'Choose'), h('ul', { class: 'rt-difflist conflicts' }, ...rows)] : []),
    h('h3', null, 'What “' + target.name + '” will gain'), ...diffNodes(brings, 'now', 'merged').slice(1),
    h('p', { class: 'rt-subsmall' }, '“' + target.name + '” as it is now is kept as a version first (“' + o.keptLabel + '”). The merged file is saved as a version of its own, at the head of “' + target.name + '”’s history; restore the version before to take it back.'));
  // the gains list follows the choices
  body.addEventListener('change', () => { const d = diffProject(JSON.parse(T.content), resolve(m)); const ul = body.querySelectorAll('ul.rt-difflist:not(.conflicts)')[0]; const fresh = diffNodes(d, 'now', 'merged').slice(1)[0]; if (ul && fresh) ul.replaceWith(fresh); count.textContent = goesIn(d); });
  go.disabled = false;
  go.onclick = async () => {
    go.disabled = true;
    try {
      // the target as it is now, kept: a version to come back to; then the merged bench saved over it as a version of its own
      const kept = await api('/v1/benches/' + target.id, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'If-Match': '"' + T.version + '"' },
        body: JSON.stringify({ content: T.content, name: T.name, checkpoint: true, label: o.keptLabel }) });
      const merged = resolve(m); merged.name = T.name;
      await api('/v1/benches/' + target.id, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'If-Match': '"' + kept.version + '"' },
        body: JSON.stringify({ content: JSON.stringify(merged), name: T.name, checkpoint: true, label: o.mergedLabel(T, S) }) });
      dlg.close();
      tellApps(target.id); await picIsOld(target.id);
      toast(o.toastWord);
      fillHome();
    } catch (err) {
      toast(err.status === 423 ? (err.editing ? err.editing.name : 'Someone') + ' is editing “' + target.name + '”: merge when they are done.' : err.status === 409 ? '“' + target.name + '” changed just now: open the merge again.' : err.message, true);
      go.disabled = false;
    }
  };
}
/* what was last drawn: the place, and what it was drawn from (asked for again quietly, nothing new is not drawn again); and
   the place that could not be reached, for Try again */
let drawnPlace = null, drawnFrom = '', offPlace = null;
/* found by the search shown and renamed there: in the list until the next search, though their new names may not match */
const stay = new Map();
/* when and where a folder was opened by a click: the second click of a double-click there is not for what comes up under it */
let wentAt = null;
const sameClick = e => wentAt && e.detail > 0 && e.timeStamp - wentAt.t < 600 && Math.hypot(e.clientX - wentAt.x, e.clientY - wentAt.y) < 8;
let offT = null;
/* a cloud file with changes made in this browser that the cloud has not had: they go up as the app opens it, with a connection */
const waitsMark = tool => h('small', { class: 'rt-hwaits', title: 'Changes made in this browser that are not in the cloud yet. They are sent when ' + inApp(tool) + ' is next open and there is a connection.' }, homeIcon('cloud'), 'Changes waiting in this browser');
/* the list as it last was, with no connection: what has been changed here since is marked on it */
function markWaits() {
  const waiting = keptNow().filter(k => k.id && k.waiting);
  for (const k of waiting) for (const card of document.querySelectorAll('#homeList [data-bench]')) if (card.dataset.bench === k.id && !card.querySelector('.rt-hwaits')) (card.querySelector('.rt-hinfo') || card).append(waitsMark(k.app));
}
function sayOff(err) {
  const note = document.getElementById('homeOff');
  note.hidden = !err;
  clearTimeout(offT);
  if (!err) { offPlace = null; return; }
  // (asked again by itself every few seconds: a connection can be back without the browser saying so)
  offT = setTimeout(homeQuiet, 5000); markWaits();
  const what = offLine(err) ? 'There is no connection' : err.status === 429 ? 'Too many requests were made just now' : 'The service did not answer';
  note.replaceChildren(what + (drawnPlace ? ', so this is the list as it last was. ' : ', so your files cannot be shown. '), h('button', { type: 'button', class: 'rt-link', id: 'homeAgain', onclick: homeAgain }, 'Try again'));
}
export function homeAgain() { if (offPlace) Object.assign(cloudPlace, offPlace); fillHome(); }
/* the list asked for again without being asked to: back in the page, or online. Not while a name is typed, a menu or a
   dialog is open, or something is dragged or pressed */
let pressed = false, quietT = null;
function homeQuiet() {
  clearTimeout(quietT);
  quietT = setTimeout(() => {
    if (!account || document.visibilityState !== 'visible' || jobsOn || dragItems || document.querySelector('dialog[open], .rt-hmenu, .rt-hrename')) return;
    if (pressed) { homeQuiet(); return; }
    if (offPlace) homeAgain(); else if (cloudPlace.view !== 'home') fillHome({ quiet: true });
  }, 250);
}
export async function fillHome({ quiet } = {}) {
  const box = document.getElementById('homeList'), rail = document.getElementById('homeRail');
  const crumbs = document.getElementById('homeCrumbs'), tools = document.getElementById('homeTools'), note = document.getElementById('homeNote');
  // (the list's tools are in the bar by the path, but under an app's head on its page: put back here, moved below)
  { const hbar = document.querySelector('.rt-hbar'); if (hbar && tools.parentNode !== hbar) hbar.append(tools); }
  arrange();
  document.getElementById('home').classList.toggle('at-home', cloudPlace.view === 'home');
  document.title = cloudPlace.view === 'home' ? 'JEKsuite' : 'Files \u00b7 JEKsuite';
  if (cloudPlace.view === 'home') { await drawStart(); return; }
  if (!account) { signedOutView(); return; }
  wentOut = false;
  { const s = document.getElementById('homeSearch'); s.disabled = false; s.title = ''; }
  const places = account.workspaces.filter(w => w.kind !== 'institution');
  if (!cloudPlace.ws || !places.some(w => w.id === cloudPlace.ws)) cloudPlace.ws = (personalWs() || places[0] || {}).id;
  const ws = cloudPlace.ws, wsInfo = places.find(w => w.id === ws), P = cloudPlace;
  const top = wsInfo && wsInfo.kind !== 'personal' ? wsInfo.name : 'My files';
  const seq = ++homeSeq;
  box.setAttribute('aria-busy', 'true');
  let folders = [], data;
  try {
    [{ folders }, data] = await Promise.all([api('/v1/workspaces/' + ws + '/folders'),
      P.view === 'history' ? api('/v1/benches/' + P.history.id + '/versions')
        : P.view === 'links' ? api('/v1/me/links')
        : api('/v1/workspaces/' + ws + '/benches?' + new URLSearchParams(P.view === 'bin' ? { bin: '1' } : P.q ? { q: P.q } : P.view === 'recent' || P.view === 'kind' ? {} : { folder: P.folder || '' }))]);
  } catch (err) {
    if (seq !== homeSeq) return;
    box.removeAttribute('aria-busy');
    if (err.status === 404 && P.view === 'history') { Object.assign(P, { view: 'folder', history: null }); toast('That file is not available to you', true); fillHome(); return; }
    if (err.status === 401) { wentOut = true; setAccount(null); fillAccount(); return; }
    // the list stays as it was, and so does the place it is of; Try again goes to the one asked for
    if (!drawnPlace) box.replaceChildren();
    // (what is done meanwhile in the list still shown does not change where Try again goes)
    const samePlace = drawnPlace && ['ws', 'view', 'folder', 'q', 'app'].every(k => drawnPlace[k] === P[k]);
    if (!offPlace || !samePlace) offPlace = Object.assign({}, P);
    if (drawnPlace) Object.assign(P, drawnPlace);
    sayOff(err);
    { const st = document.getElementById('stripState'), said = offLine(err) ? 'Not connected' : 'Not up to date'; if (st) { st.textContent = said; st.className = 'bad'; } else sayStrip('', null, said, true); }
    return;
  }
  if (seq !== homeSeq) return;
  sayOff(null);
  const kept = keptNow();
  const from = JSON.stringify([P.ws, P.view, P.folder, P.q, P.app, P.history && P.history.id, folders, data, kept]);
  if (quiet && from === drawnFrom) { box.removeAttribute('aria-busy'); return; }
  if (quiet && document.querySelector('.rt-hrename, .rt-hmenu')) { box.removeAttribute('aria-busy'); return; }
  drawnFrom = from;
  freshPics([...(data.benches || []), data.bench, ...(data.forks || [])]);
  if (data && P.view === 'history' && data.bench) P.history.name = data.bench.name;
  if (data && Array.isArray(data.benches)) trueTools(data.benches, () => { if (seq === homeSeq) fillHome(); });
  box.removeAttribute('aria-busy');
  if (Array.isArray(data.benches)) binPurges = data.purges === true;
  const byId = new Map(folders.map(f => [f.id, f]));
  const every = P.view === 'kind' && P.app ? appOf(P.app) : null, everyWord = every ? kindMany(docKind({ tool: every.id })) : '';
  if (P.folder && !byId.has(P.folder)) P.folder = null;
  // share links are the person's own, not a workspace's: shown with their personal workspace
  if (P.view === 'links' && wsInfo && wsInfo.kind !== 'personal') { P.view = 'folder'; fillHome(); return; }
  drawnPlace = Object.assign({}, P, { flash: null });
  writeAddress();
  const go = (view, folder = null) => () => { closeHomeMenu(); Object.assign(P, { view, folder, app: null, q: '', history: null }); document.getElementById('homeSearch').value = ''; fillHome(); document.getElementById('homeMain').scrollTop = 0; };
  const goFolder = (id, e) => { if (e && e.detail && onPhone()) wentAt = { t: e.timeStamp, x: e.clientX, y: e.clientY }; go('folder', id)(); };
  const pathOf = id => { const out = []; for (let f = byId.get(id); f; f = byId.get(f.parent_id)) out.unshift(f); return out; };
  const pathText = id => pathOf(id).map(f => f.name).join(' › ');
  const writer = data.role ? ['owner', 'admin', 'editor'].includes(data.role) : wsInfo ? ['owner', 'admin', 'editor'].includes(wsInfo.role || 'owner') : true;
  const active = data.active !== undefined ? data.active : !!(wsInfo && wsInfo.active);
  const can = writer && active, team = !!wsInfo && wsInfo.kind !== 'personal';
  const keepView = () => { try { localStorage.setItem(HOME_KEY, JSON.stringify(homeView)); } catch (err) { /* this visit only */ } };
  if (!P.q) P.qAll = false;
  const placeKey = [ws, P.view, P.folder, P.q, P.app, P.qAll].join('|');
  if (placeKey !== pickedAt) { picked.clear(); pickedF.clear(); pickAnchor = null; pickedAt = placeKey; P.order = null; stay.clear(); }
  if (pickNext && P.view === 'folder') { picked.clear(); pickedF.clear(); for (const k of pickNext) (k[0] === 'f' ? pickedF : picked).add(k.slice(2)); }
  pickNext = null;
  // the chip pressed is this place's: let go of in another, or in a search
  if (P.view !== 'history' && homeView.onlyAt !== placeKey) homeView.only = null;
  // (Recent and the bin are by date, the newest first, until a heading is pressed there: an order of their own, not kept)
  const own = !P.q && (P.view === 'recent' || P.view === 'bin'), ord = own ? P.order || { sort: 'changed', flip: false } : { sort: homeView.sort || (onPhone() ? 'changed' : 'name'), flip: homeView.flip };
  const setOrder = (sort, flip) => { if (own) P.order = { sort, flip }; else { Object.assign(homeView, { sort, flip }); keepView(); } fillHome(); };
  homeKeys = null;
  // what is dragged goes where it is dropped: benches and folders into a folder (or the top), benches onto the bin
  const sayCount = bs => { const kinds = new Set(bs.map(b => thingOf(b.tool || 'jekray'))); return countOf(bs.length, kinds.size === 1 ? [...kinds][0] : 'item'); };
  const sayItems = (bs, fs) => [bs.length === 1 && !fs.length ? '“' + bs[0].name + '”' : bs.length ? sayCount(bs) : null,
    fs.length === 1 && !bs.length ? 'the folder “' + fs[0].name + '”' : fs.length ? countOf(fs.length, 'folder') : null].filter(Boolean).join(' and ');
  const goesInto = (items, into) => ({ benches: items.benches.filter(b => (b.folder_id || null) !== into),
    folders: items.folders.filter(f => f.id !== into && (f.parent_id || null) !== into && folderFits(folders, f.id, into)) });
  const moveItems = (items, into, then) => {
    const { benches: bs, folders: fs } = goesInto(items, into);
    if (!bs.length && !fs.length) return;
    const put = (kind, x, to) => () => (kind === 'f' ? api('/v1/workspaces/' + ws + '/folders/' + x.id, Object.assign({ method: 'PATCH' }, jsonBody({ parent_id: to })))
      : api('/v1/benches/' + x.id, Object.assign({ method: 'PATCH' }, jsonBody({ folder_id: to }))));
    const jobs = [...bs.map(b => ({ name: b.name, id: b.id, run: put('b', b, into), back: put('b', b, b.folder_id || null) })), ...fs.map(f => ({ name: f.name, id: f.id, run: put('f', f, into), back: put('f', f, f.parent_id || null) }))];
    doJobs(jobs, 'Moving', 'Moved ' + sayItems(bs, fs) + ' to ' + placeSay(into), 'moved', then);
  };
  // where something is, in a note: a folder by its whole path, or the workspace
  const placeSay = id => (id && byId.get(id) ? '“' + pathText(id) + '”' : top);
  // changes made together, each with its way back: the note's Undo puts back those that were made
  const doJobs = async (jobs, doing, all, did, then) => {
    const r = await runJobs(jobs, doing);
    if (then) then(r);
    for (const j of r.done) { picked.delete(j.id); pickedF.delete(j.id); if (did === 'deleted') { stay.delete(j.id); stay.delete('f:' + j.id); } }
    sayJobs(r, jobs.length, all, did, r.done.some(j => j.back) ? () => undoJobs(r.done) : null);
    fillHome();
  };
  const undoJobs = async done => {
    const jobs = done.filter(j => j.back).reverse().map(j => ({ name: j.name, run: j.back })), dirs = done.filter(j => j.back && j.folder).length;
    sayJobs(await runJobs(jobs, 'Putting back'), jobs.length, 'Put back ' + (jobs.length === 1 ? '“' + jobs[0].name + '”' : dirs ? [jobs.length > dirs ? countOf(jobs.length - dirs, 'file') : null, countOf(dirs, 'folder')].filter(Boolean).join(' and ') : 'all ' + jobs.length), 'put back');
    fillHome();
  };
  // files go to the bin, and a folder with all it holds: its files (those in the folders inside it too) to the bin, then the
  // folders, the innermost first. A folder with something in it is asked about once. The note's Undo makes the folders
  // again and puts everything back in its place
  const binItems = async (bs, fs = []) => {
    let inside = [], gone = [];
    if (fs.length) {
      let now, all;
      try { [{ folders: now }, { benches: all }] = await Promise.all([api('/v1/workspaces/' + ws + '/folders'), api('/v1/workspaces/' + ws + '/benches')]); }
      catch (err) { toast('Nothing was deleted: ' + whyNot(err), true, null, 7000); return; }
      gone = [...new Map(fs.flatMap(f => folderTree(now, f.id)).map(f => [f.id, f])).values()];
      const ids = new Set(gone.map(f => f.id));
      inside = all.filter(b => ids.has(b.folder_id) && !bs.some(x => x.id === b.id));
      const more = gone.length - fs.length, one = fs.length === 1;
      if ((inside.length || more > 0) && !await askYes('Delete ' + (one ? '“' + fs[0].name + '”' : countOf(fs.length, 'folder')) + '?',
        (one ? 'It has ' : 'They have ') + [inside.length ? sayCount(inside) : null, more > 0 ? countOf(more, 'folder') : null].filter(Boolean).join(' and ') + ' in ' + (one ? 'it' : 'them') + (more > 0 && inside.length ? ', counting those in the folders inside' : '') + '. '
        + (inside.length ? (inside.length === 1 ? 'The file goes' : 'The files go') + ' to the Bin for 30 days, and the ' : 'The ') + (gone.length === 1 ? 'folder is' : 'folders are') + ' deleted.', 'Delete')) return;
    }
    const made = new Map(), del = path => () => api(path, { method: 'DELETE' }), files = [...bs, ...inside];
    const jobs = [...files.map(b => ({ name: b.name, id: b.id, run: del('/v1/benches/' + b.id), back: async () => {
      try { await api('/v1/benches/' + b.id + '/undelete', { method: 'POST' }); } catch (err) { if (err.status !== 409) throw err; }   // (back already: the step after it is tried again)
      if (made.has(b.folder_id)) await api('/v1/benches/' + b.id, Object.assign({ method: 'PATCH' }, jsonBody({ folder_id: made.get(b.folder_id) })));
    } })),
    ...gone.slice().reverse().map(f => ({ name: f.name, id: f.id, folder: true, run: del('/v1/workspaces/' + ws + '/folders/' + f.id), back: can ? async () => {
      const n = await api('/v1/workspaces/' + ws + '/folders', Object.assign({ method: 'POST' }, jsonBody({ name: f.name, parent_id: made.get(f.parent_id) || f.parent_id || null })));
      made.set(f.id, n.id);
    } : null }))];
    doJobs(jobs, 'Deleting', [files.length ? sayItems(files, []) + ' moved to the bin for 30 days' : null, gone.length ? (gone.length === 1 ? 'The folder “' + gone[0].name + '”' : countOf(gone.length, 'folder')) + ' deleted' : null].filter(Boolean).join('. '), 'deleted');
  };
  // out of the bin: each to the folder it was in, or the top when that has gone; the note says where
  const restoreItems = async bs => {
    const r = await runJobs(bs.map(b => ({ name: b.name, id: b.id, to: b.folder_id && byId.has(b.folder_id) ? b.folder_id : null, run: () => api('/v1/benches/' + b.id + '/undelete', { method: 'POST' }) })), 'Restoring');
    const to = new Map();
    for (const j of r.done) { picked.delete(j.id); to.set(j.to, (to.get(j.to) || 0) + 1); }
    const places = [...to].map(([id, n]) => (to.size > 1 ? n + ' ' : '') + 'to ' + placeSay(id));
    sayJobs(r, bs.length, 'Restored ' + sayItems(bs, []) + (to.size > 3 ? ' to the ' + to.size + ' places they were in' : (to.size > 1 ? ': ' : ' ') + places.join(', ')), 'restored');
    fillHome();
  };
  // out of the bin for good, where the API can (purges): each asked about by name first; or the whole bin, as it was listed
  const purges = writer && data.purges === true;
  const names = bs => bs.slice(0, 5).map(b => '“' + b.name + '”').join(', ') + (bs.length > 5 ? ' and ' + (bs.length - 5) + ' more' : '');
  const GONE = 'Nothing brings it back: its history goes with it' + (team ? ', for everyone in the team.' : '.'), ALL_GONE = GONE.replace('it back: its', 'them back: their').replace('goes with it', 'goes with them');
  const purgeItems = async bs => {
    if (!await askYes('Delete ' + sayItems(bs, []) + ' for good?', (bs.length === 1 ? '' : 'These go: ' + names(bs) + '. ') + (bs.length === 1 ? GONE : ALL_GONE), 'Delete for good')) return;
    doJobs(bs.map(b => ({ name: b.name, id: b.id, run: () => api('/v1/workspaces/' + ws + '/bin/' + b.id, { method: 'DELETE' }) })), 'Deleting', 'Deleted ' + sayItems(bs, []) + ' for good', 'deleted');
  };
  const emptyTheBin = async bs => {
    if (!await askYes('Empty the Bin' + (wsInfo && wsInfo.kind !== 'personal' ? ' of ' + wsInfo.name : '') + '?', (bs.length === 1 ? 'This goes: ' : countOf(bs.length, 'item') + ' go: ') + names(bs) + '. ' + (bs.length === 1 ? GONE : ALL_GONE), 'Empty the Bin')) return;
    // (what was binned by someone else since the list was read stays; the API takes so many at a time)
    const upTo = Math.max(...bs.map(b => b.deleted_at));
    doJobs([{ name: 'The Bin', id: '', run: async () => { while ((await api('/v1/workspaces/' + ws + '/bin?before=' + upTo, { method: 'DELETE' })).left) { /* the next ones */ } } }], 'Emptying the Bin,', 'The Bin is empty', 'emptied');
  };
  const choose = choosePlace;
  const placesFor = fs => [['', top], ...folders.filter(x => fs.every(f => f.id !== x.id && folderFits(folders, f.id, x.id))).map(x => [x.id, pathText(x.id)]).sort((a, b) => nameOrder(a[1], b[1]))];
  // to another workspace: benches only, to one the person can save to; out of a team, its owner and admins alone
  const myRole = data.role || (wsInfo && wsInfo.role) || 'owner';
  const moveOut = can && wsInfo && (wsInfo.kind === 'personal' || myRole === 'owner' || myRole === 'admin') ? copyPlaces(ws) : [];
  // (its Undo, where the person may take one out of that workspace again)
  // (into a team, or out of one, it is said first who will see it then, or who will no longer)
  const moveToWs = async (bs, w, { folder = null, from = wsInfo, then } = {}) => {
    const leaves = from && from.kind !== 'personal';
    const what = sayItems(bs, []), it = bs.length === 1 ? 'it' : 'them', boss = ['owner', 'admin'].includes(w.role || 'owner');
    const says = [w.kind === 'personal' ? null : 'Everyone in ' + w.name + ' will be able to open ' + it + ', and its owner, admins and editors to change ' + it + '.' + (boss ? '' : ' Only its owner and admins can move ' + it + ' out again.'),
      leaves ? 'The team ' + from.name + ' will no longer have ' + it + ': ' + (bs.length === 1 ? 'its history goes with it.' : 'their histories go with them.') : null].filter(Boolean);
    if (says.length && !await askYes('Move ' + what + ' to ' + placeName(w) + '?', says.join(' '), 'Move ' + it, true)) return;
    const send = (b, body) => () => api('/v1/benches/' + b.id, Object.assign({ method: 'PATCH' }, jsonBody(body))), back = w.kind === 'personal' || boss;
    doJobs(bs.map(b => ({ name: b.name, id: b.id, run: send(b, Object.assign({ workspace_id: w.id }, folder ? { folder_id: folder } : {})), back: back ? send(b, { workspace_id: from.id, folder_id: b.folder_id || null }) : null })), 'Moving', 'Moved ' + sayItems(bs, []) + ' to ' + (folder && w.id === ws ? placeSay(folder) : placeName(w)), 'moved', then);
  };
  // what cannot be done here and why: under the places to move to, and when something is dropped where it may not go
  const viewing = team && !writer, keepsIt = team && writer && !['owner', 'admin'].includes(myRole);
  const NOT_OUT = 'Only the owner and admins of ' + top + ' can move files out of the team.' + (copyPlaces(ws).length ? ' Copy to… makes a copy elsewhere.' : ''), VIEW_ONLY = 'View only: you are a viewer of ' + top + '.';
  const moveFoot = fs => (keepsIt ? NOT_OUT : fs.length && moveOut.length ? 'A folder stays in its workspace: move the files in it.' : null);
  const viewNote = () => h('div', { class: 'rt-menunote rt-hfootnote' }, VIEW_ONLY + ' Its owner or an admin can make you an editor.');
  const whyNoDrop = target => (!dragItems || target.ws === wsInfo ? '' : viewing ? VIEW_ONLY : !can ? 'Moving files needs JEKrayPro.' : target.bin ? 'Folders are deleted from their ⋯ menu.'
    : !target.ws ? '' : dragItems.folders.length ? 'A folder stays in its workspace: move the files in it.' : keepsIt ? NOT_OUT
    : target.ws.role === 'viewer' ? 'Nothing was moved: you are a viewer of ' + target.ws.name + '.' : 'Nothing was moved: saving to ' + placeName(target.ws) + ' needs JEKrayPro.');
  const wsChoices = fs => (fs.length ? [] : moveOut.map(w => ['ws:' + w.id, placeName(w) + ' (workspace)', 'users']));
  const moveChosen = (bs, fs) => v => { const w = v.startsWith('ws:') ? moveOut.find(x => 'ws:' + x.id === v) : null; if (w) moveToWs(bs, w); else moveItems({ benches: bs, folders: fs }, v || null); };
  const takes = target => { if (!dragItems || !can) return false; if (target.ws) return moveOut.includes(target.ws) && dragItems.benches.length > 0 && !dragItems.folders.length; if (target.bin) return dragItems.benches.length > 0 && !dragItems.folders.length; const g = goesInto(dragItems, target.folder); return g.benches.length + g.folders.length > 0; };
  const dropOn = (el, target) => {
    el.addEventListener('dragover', e => { if (!takes(target)) { clearTimeout(noDropT); noDrop = whyNoDrop(target); return; } noDrop = ''; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; el.classList.add('drop'); });
    el.addEventListener('dragleave', () => { el.classList.remove('drop'); clearTimeout(noDropT); noDropT = setTimeout(() => { noDrop = ''; }, 150); });
    el.addEventListener('drop', e => { el.classList.remove('drop'); if (!takes(target)) return; e.preventDefault(); const items = dragItems; dragItems = null; if (target.ws) moveToWs(items.benches, target.ws, { folder: target.folder }); else if (target.bin) binItems(items.benches); else moveItems(items, target.folder); });
    return el;
  };
  // what goes with the pointer: a small label beside it, so that the place under it shows, with how many are dragged
  const dragPicture = (e, items) => {
    const n = items.benches.length + items.folders.length, tag = h('div', { class: 'rt-hdrag' }, h('span', null, n === 1 ? (items.benches[0] || items.folders[0]).name : sayItems(items.benches, items.folders)));
    document.getElementById('home').append(tag);
    e.dataTransfer.setDragImage(tag, 0, 0);
    setTimeout(() => tag.remove());
  };
  const dragFrom = (el, items) => {
    el.addEventListener('dragstart', e => { dragItems = items(); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', sayItems(dragItems.benches, dragItems.folders)); dragPicture(e, dragItems); el.classList.add('dragging'); document.getElementById('home').classList.add('dragging'); });
    el.addEventListener('dragend', () => { if (dragItems && noDrop) toast(noDrop, true, null, 7000); noDrop = ''; dragItems = null; el.classList.remove('dragging'); document.getElementById('home').classList.remove('dragging'); for (const d of document.querySelectorAll('.drop')) d.classList.remove('drop'); });
    return el;
  };
  // what each folder holds, on its card and in the rail's tree: from every bench of the workspace, read once it is drawn
  let sortKey = '', paintNow = () => {};
  const decorate = () => {
    const all = allSeen && allSeen.ws === ws ? allSeen.benches : null;
    if (!all) return;
    const every = folderCounts(folders, all);
    for (const n of rail.querySelectorAll('.rt-htnode[data-tree]')) { const c = n.querySelector('.rt-hcount'), k = every.get(n.dataset.tree); if (c) { c.textContent = k ? String(k.n) : ''; c.title = k ? k.n + ', with the folders inside it' : ''; } }
    const stats = onPhone() ? null : folderStats(folders, all);
    for (const c of box.querySelectorAll('.rt-hcard.folder[data-folder]')) {
      const k = every.get(c.dataset.folder) || { n: 0, apps: {} }, cnt = c.querySelector('.rt-hcount'), dots = c.querySelector('.rt-hdots');
      // (the folders in it, then what they and it hold: '2 folders, 3 benches', or items where they are of several kinds)
      const nf = (kids.get(c.dataset.folder) || []).length, words = [...new Set(Object.keys(k.apps).map(thingOf))];
      if (cnt) {
        cnt.textContent = [nf ? countOf(nf, 'folder') : null, k.n ? countOf(k.n, words.length === 1 ? words[0] : 'item') : null].filter(Boolean).join(', ') || 'Empty';
        cnt.title = nf && k.n ? k.n + ', with the folders inside it' : '';
      }
      if (cnt && stats) {
        const st = stats.get(c.dataset.folder), what = [...APPS, ...OTHER_KINDS].filter(a => k.apps[a.id]).map(a => countOf(k.apps[a.id], (a.parent || a.id === 'file' ? '' : a.name + ' ') + thingOf(a.id))).join(', ');
        cnt.title = cnt.textContent === 'Empty' ? '' : cnt.textContent + ', with what is in the folders inside it' + (what ? ': ' + what : ''); cnt.textContent = st && st.items ? countOf(st.items, 'item') : 'Empty';
        const w = c.querySelector('.rt-hc.when'); if (w && st && st.changed) w.textContent = changedAgo(st.changed);
      }
      if (dots) dots.title = [...APPS, ...OTHER_KINDS].filter(a => k.apps[a.id]).map(a => countOf(k.apps[a.id], (a.parent || a.id === 'file' ? '' : a.name + ' ') + thingOf(a.id))).join(', ');
      if (dots) dots.replaceChildren(...[...APPS, ...OTHER_KINDS].filter(a => k.apps[a.id]).map(a => h('i', { class: a.id, title: dots.title })));
    }
    // (the folders by date or size, now that both are known)
    if (stats && (sortKey === 'changed' || sortKey === 'size')) {
      const cs = [...box.querySelectorAll('.rt-hcard.folder[data-folder]')], at = c => stats.get(c.dataset.folder)[sortKey === 'size' ? 'items' : 'changed'];
      const to = cs.slice().sort((a, b) => (at(b) - at(a)) * (ord.flip ? -1 : 1));
      if (to.some((c, i) => c !== cs[i])) { const mark = document.createComment(''); cs[0].before(mark); mark.after(...to); mark.remove(); }
    }
  };
  // a folder's menu, on its card and in the rail: anchor, what Move to… opens from; rename, its name typed in place there
  const folderItems = (f, anchor, rename) => [
    ['Open', 'open', go('folder', f.id)],
    viewing ? viewNote() : null,
    can ? ['Rename', 'rename', () => setTimeout(rename)] : null,
    can && placesFor([f]).length > 1 ? ['Move to…', 'move', () => setTimeout(() => choose(anchor, 'Move the folder “' + f.name + '” to', placesFor([f]).filter(([v]) => v !== (f.parent_id || '')), v => moveItems({ benches: [], folders: [f] }, v || null), moveFoot([f])))] : null,
    writer ? 'sep' : null,
    writer ? ['Delete', 'trash', () => binItems([], [f]), 'danger'] : null];
  const renameFolder = (f, name) => { if (P.q) stay.set('f:' + f.id, { folder: true }); return homeSay(() => api('/v1/workspaces/' + ws + '/folders/' + f.id, Object.assign({ method: 'PATCH' }, jsonBody({ name }))), null, 'The folder was not renamed')(); };
  // the right button opens the same menu, where it is pressed (but not on a name being typed)
  const onMenu = (el, btn, items) => el.addEventListener('contextmenu', e => { if (e.target.closest('input[type=text]')) return; e.preventDefault(); e.stopPropagation(); openMenu(btn, items(), null, { x: e.clientX, y: e.clientY }); });
  // a folder's path, as a link there: cut short from its beginning, so that the last folder stays in sight
  const pathLink = id => {
    const names = pathOf(id).map(f => f.name), last = names.pop(), l = link('', go('folder', id));
    l.classList.add('rt-hpath'); l.title = [...names, last].join(' › ');
    l.append(...(names.length ? [h('span', { class: 'up' }, names.join(' › ')), h('span', null, ' › ')] : []), h('span', { class: 'last' }, last));
    return l;
  };
  // the rail: workspaces, then this one's places and folders
  const here = (view, folder) => !P.q && P.view === view && (view !== 'folder' || P.folder === folder);
  const railBtn = (label, icon, on, fn, cls) => h('button', { type: 'button', class: cls || null, 'aria-current': on ? 'true' : 'false', onclick: fn, title: label }, homeIcon(icon), h('span', null, label));
  // the workspace's folders as a tree under it: a folder with folders in it opens and closes (kept), the way to the
  // folder shown is always open; each is somewhere to drop what is dragged
  const kids = folderKids(folders), wayHere = new Set(pathOf(P.folder).slice(0, -1).map(f => f.id)), openSet = new Set([...(homeView.open || []), ...wayHere]);
  const link = (label, fn) => h('button', { type: 'button', class: 'rt-link', onclick: fn }, label);
  const twister = (name, isOpen, fn) => h('button', { type: 'button', class: 'rt-htwist', 'aria-expanded': String(isOpen), 'aria-label': (isOpen ? 'Close ' : 'Open ') + name, title: isOpen ? 'Close' : 'Open', onclick: fn }, isOpen ? '▾' : '▸');
  // (w: a team not shown, whose folders are read when it is opened there, and go there)
  const treeNodes = (parent, depth, w) => ((w ? w.kids : kids).get(parent) || []).flatMap(f => {
    const has = ((w ? w.kids : kids).get(f.id) || []).length > 0, isOpen = has && openSet.has(f.id);
    const twist = has ? twister(f.name, isOpen, () => { const s = new Set(homeView.open || []); if (isOpen && !wayHere.has(f.id)) s.delete(f.id); else s.add(f.id); homeView.open = [...s].slice(-300); keepView(); fillHome(); }) : h('span', { class: 'rt-htwist' });
    const btn = dropOn(h('button', { type: 'button', class: 'rt-htgo', 'aria-current': !w && here('folder', f.id) ? 'true' : 'false', title: w ? f.name : pathText(f.id), onclick: w ? toWs(w.ws, f.id) : go('folder', f.id) },
      homeIcon('folder'), h('span', null, f.name), w ? null : h('small', { class: 'rt-hcount' })), w ? { ws: w.ws, folder: f.id } : { folder: f.id });
    const node = h('div', { class: 'rt-htnode', 'data-tree': f.id, style: 'padding-left:' + (0.55 + depth * 0.85) + 'rem' }, twist, btn);
    if (!w) onMenu(node, btn, () => folderItems(f, btn, () => {
      const inp = nameInput(f.name, 'Name of the folder', name => renameFolder(f, name), () => inp.replaceWith(btn));
      btn.replaceWith(inp); inp.focus(); inp.select();
    }));
    return [node, ...(isOpen ? treeNodes(f.id, depth + 1, w) : [])];
  });
  const used = data.usage || (P.lastUsage && P.lastUsage.ws === ws ? P.lastUsage : null);
  if (data.usage) P.lastUsage = Object.assign({ ws }, data.usage);
  const toWs = (w, folder) => () => { closeHomeMenu(); Object.assign(P, { ws: w.id, folder, app: null, view: 'folder', q: '', history: null }); document.getElementById('homeSearch').value = ''; fillHome(); };
  const narrow = onPhone(), iconOf = w => (w.kind === 'personal' ? 'home' : 'users');
  const apps = () => appsShown(true).map(a => railBtn(a.name, a.icon, false, () => { track('cloud', 'app.' + a.id); openApp(a.id); }, 'rt-happbtn ' + a.id + (a.parent ? ' rt-hsub' : '')));
  const rootBtn = w => (w.id === ws ? dropOn(railBtn(placeName(w), iconOf(w), here('folder', null), go('folder', null)), { folder: null })
    : dropOn(railBtn(placeName(w), iconOf(w), false, toWs(w, null)), { ws: w }));
  // each workspace opens and closes as a folder does: the person's own and the one shown open until closed (homeView.roots)
  const root = w => {
    const on = w.id === ws, isOpen = Object.hasOwn(homeView.roots, w.id) ? homeView.roots[w.id] : on || w.kind === 'personal';
    if (!on && isOpen && !wsFolders.has(w.id)) {
      wsFolders.set(w.id, []);
      api('/v1/workspaces/' + w.id + '/folders').then(d => { wsFolders.set(w.id, d.folders || []); wsFolders.read.add(w.id); if (seq === homeSeq) drawRail(); }, () => { wsFolders.delete(w.id); });
    }
    const list = on ? folders : wsFolders.get(w.id), none = list && !list.length && (on || wsFolders.read.has(w.id));
    const node = h('div', { class: 'rt-htnode root' }, none ? h('span', { class: 'rt-htwist' }) : twister(placeName(w), isOpen, () => { homeView.roots[w.id] = !isOpen; keepView(); drawRail(); }), rootBtn(w));
    return [node, ...(isOpen ? treeNodes(null, 1, on ? null : { ws: w, kids: folderKids(list || []) }) : [])];
  };
  const foot = () => [used && (active || used.bytes) ? h('span', null, sizeWords(used.bytes) + ' of ' + sizeWords(used.quota) + ' used') : null,
    used && (active || used.bytes) ? h('div', { class: 'rt-hmeter', role: 'progressbar', 'aria-label': 'Cloud storage used', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(100 * used.bytes / used.quota)) },
      h('span', { style: 'width:' + Math.min(100, Math.max(1, 100 * used.bytes / used.quota)).toFixed(1) + '%' })) : null];
  const everything = () => h('button', { type: 'button', class: 'rt-link', id: 'homeExport', onclick: downloadAll }, 'Download everything (.zip)');
  const mine = personalWs(), binBtn = () => dropOn(railBtn('Bin', 'trash', here('bin'), go('bin')), { bin: true });
  wsFolders.set(ws, folders);
  const drawRail = () => fillRail((narrow ? [
    h('h2', null, 'Apps'), ...apps(),
    h('h2', null, 'Benches'), ...places.flatMap(w => [rootBtn(w), ...(w.id === ws ? treeNodes(null, 1) : [])]),
    h('h2', null, 'In ' + top), railBtn('Recent', 'recent', here('recent'), go('recent')),
    team ? null : railBtn('My links', 'link', P.view === 'links', go('links')), binBtn(),
    h('div', { class: 'rt-hfoot' }, ...foot(), everything(), h('span', null, 'Signed in as ' + (account.user.name || account.user.email || 'you')))]
    : [...places.flatMap(root), h('hr'),
      // (Recent and the Bin are the workspace's that is shown; the links are the person's own)
      Object.assign(railBtn('Recent', 'recent', here('recent'), go('recent')), { title: 'Recent in ' + top }),
      railBtn('Shared links', 'link', P.view === 'links', () => { if (mine) P.ws = mine.id; go('links')(); }),
      Object.assign(binBtn(), { title: 'The Bin of ' + top }), h('div', { class: 'rt-hfoot' }, everything())]).filter(Boolean));
  drawRail();
  if (narrow) decorate();
  ((P.view === 'recent' || every) && !P.q && Array.isArray(data.benches) ? Promise.resolve(data) : api('/v1/workspaces/' + ws + '/benches')).then(all => {
    if (seq !== homeSeq) return;
    trueTools(all.benches, () => { if (seq === homeSeq) fillHome(); });
    allSeen = { ws, benches: all.benches || [], folders };
    decorate(); if (P.view !== 'history' && P.view !== 'links' && !narrow) { sayCommands(); if (homeKeys) paintNow(); }
  }, () => { if (seq === homeSeq) for (const c of box.querySelectorAll('.rt-hcard.folder[hidden]')) c.hidden = false; });
  // where we are
  const sep = ' › ';
  const cr = f => dropOn(link(f ? f.name : top, go('folder', f ? f.id : null)), { folder: f ? f.id : null });
  // (the last part: words on a phone, a button like the rest in the bar)
  const last = f => { if (narrow) return f ? f.name : top; const x = cr(f); x.setAttribute('aria-current', 'page'); return x; };
  if (P.view === 'history') {
    const b = data.bench;
    crumbs.replaceChildren(cr(null), ...pathOf(b.folder_id).flatMap(f => [sep, cr(f)]), sep, b.name);
  } else crumbs.replaceChildren(...(P.q ? [cr(null), sep, ...(P.view === 'bin' ? [link('Bin', go('bin')), sep] : []), 'Search: “' + P.q + '”']
    : P.view === 'bin' ? [cr(null), sep, 'Bin'] : P.view === 'recent' ? [cr(null), sep, 'Recent'] : every ? [cr(null), sep, everyWord[0].toUpperCase() + everyWord.slice(1)]
    : pathOf(P.folder).length ? [cr(null), ...pathOf(P.folder).flatMap((f, i, a) => [sep, i === a.length - 1 ? last(f) : cr(f)])] : [last(null)]));
  if (viewing) crumbs.append(' ', h('span', { class: 'rt-hviewonly', title: VIEW_ONLY + ' Its owner or an admin can make you an editor.' }, 'View only'));
  if (!narrow) crumbs.prepend(homeIcon(P.view === 'bin' ? 'trash' : P.view === 'recent' ? 'recent' : P.view === 'links' ? 'link' : every ? every.icon : P.folder || P.view === 'history' ? 'folder' : iconOf(wsInfo || {})));
  // Up: the folder this one is in, then the workspace; from Recent, a history or an app's page, where that is of
  const under = P.folder && byId.get(P.folder);
  upTo = P.view === 'history' ? go('folder', data.bench.folder_id) : under && !P.q ? go('folder', under.parent_id && byId.has(under.parent_id) ? under.parent_id : null) : P.q ? go('folder', P.folder) : P.view !== 'folder' ? go('folder', null) : null;
  upWhy = 'This is the top of ' + top; sayNav();
  document.getElementById('homeSearch').placeholder = narrow ? 'Search by name' : P.view === 'bin' ? 'Search the Bin' : 'Search ' + (under && P.view === 'folder' ? under.name : top);
  note.hidden = active || P.view === 'history';
  note.replaceChildren('Saving, copying and organising need JEKrayPro. Files here can still be opened and downloaded. ', link('Subscribe', () => showSubscribe()));
  // the tools: sort, grid or rows, a new folder
  const listing = P.view !== 'history' && P.view !== 'bin', sortHere = P.view === 'links' ? ['changed', 'name', 'size'] : Object.keys(SORTS);
  // (the benches as a table: its headings sort it, so the list of orders is for the cards)
  const rowsNow = narrow ? homeView.rows : homeView.view !== 'pictures';
  const tbl = rowsNow && !['history', 'links'].includes(P.view), phone = onPhone();
  const showWhere = !!(P.q || P.view === 'recent' || P.view === 'bin' || every);
  // the order in use: the one kept, where it is among those of this list
  sortKey = sortHere.includes(ord.sort) && (ord.sort !== 'folder' || showWhere) ? ord.sort : 'changed';
  // (the same tools in either view: the table's headings sort too, and the menu follows them)
  const sortSel = listing ? h('select', { 'aria-label': 'Sort by', onchange: e => setOrder(e.target.value, false) },
    ...Object.entries(SORTS).filter(([v]) => sortHere.includes(v) && (v !== 'folder' || showWhere)).map(([v, t]) => { const o = h('option', { value: v }, t); o.selected = sortKey === v; return o; })) : null;
  const newFolder = () => {
    if (box.querySelector('.rt-hnewfolder')) { box.querySelector('.rt-hnewfolder input').focus(); return; }
    const row = h('div', { class: 'rt-hnewfolder' }, homeIcon('folder'));
    const inp = nameInput('', 'Name of the new folder', name => homeSay(() => api('/v1/workspaces/' + ws + '/folders', Object.assign({ method: 'POST' }, jsonBody({ name, parent_id: P.folder }))), null, 'The folder “' + name + '” was not made')(), () => row.remove());
    row.append(inp); box.prepend(row); inp.focus();
  };
  const upload = () => { const inp = h('input', { type: 'file', multiple: true, accept: acceptOf(Object.keys(FILE_KINDS)) }); inp.addEventListener('change', () => homeUpload(ws, P.folder, inp.files)); inp.click(); };
  const sideOn = !narrow && P.view !== 'history' && P.view !== 'links';
  const side = document.getElementById('homeDetails');
  side.hidden = !sideOn || !homeView.details;
  const NEEDS = !active ? 'it needs JEKrayPro' : VIEW_ONLY, inPlace = P.view === 'folder' && !P.q, noPlace = !can ? NEEDS : !inPlace ? 'open a folder first' : '';
  // the orders and the views there are, as a menu's items: those of the command row, and of the menu of the empty part of the list
  const downFirst = k => k === 'changed' || k === 'size', sortWord = { app: 'Kind', changed: P.view === 'bin' ? 'Deleted' : 'Changed' };
  const sortItems = () => [...sortHere.filter(k => k !== 'folder' || showWhere).map(k => [sortWord[k] || SORTS[k], '', () => setOrder(k, false), null, { checked: sortKey === k }]), 'sep',
    ['Ascending', '', () => setOrder(sortKey, downFirst(sortKey)), null, { checked: downFirst(sortKey) === !!ord.flip }], ['Descending', '', () => setOrder(sortKey, !downFirst(sortKey)), null, { checked: downFirst(sortKey) !== !!ord.flip }]];
  const setView = view => () => { homeView.view = view; keepView(); fillHome(); };
  const viewItems = () => [['List', 'list', setView('list'), null, { checked: rowsNow }], ['Pictures', 'grid', setView('pictures'), null, { checked: !rowsNow }],
    kindItems ? 'sep' : null, kindItems ? ['Show only', '', null, null, { sub: kindItems }] : null].filter(Boolean);
  let kindItems = null;   // (the kinds there are in the list, once it is worked out)
  newInto = inPlace && can ? newFolder : null;
  // Cut, Copy and Paste. What was cut is moved when it is pasted; what was copied is made again there (the API's fork, which
  // takes neither a folder nor an uploaded file)
  const selected = () => ({ benches: (data.benches || []).concat([...stay.values()].filter(b => b.id && !b.folder)).filter((b, i, a) => picked.has(b.id) && a.findIndex(x => x.id === b.id) === i), folders: folders.filter(f => pickedF.has(f.id)) });
  const nothing = () => (!['folder', 'kind', 'recent', 'bin'].includes(P.view) && !P.q ? 'there are no files to pick here' : picked.size + pickedF.size ? '' : 'nothing is selected');
  const noCut = () => nothing() || (P.view === 'bin' ? 'restore it first' : !can ? NEEDS : '');
  const noCopy = () => {
    const g = selected();
    return nothing() || (P.view === 'bin' ? 'restore it first' : g.folders.length ? 'a folder cannot be copied. Open it and copy the files in it' : g.benches.some(b => b.tool === 'file') ? 'an uploaded file cannot be copied here. Download it and upload it again'
      : !copyPlaces().length ? 'it needs JEKrayPro' : '');
  };
  const noPaste = () => {
    if (!clip) return 'nothing has been cut or copied';
    if (noPlace) return noPlace;
    if (!clip.cut) return '';
    const from = places.find(w => w.id === clip.ws);
    if (clip.ws === ws) {
      const g = goesInto(clip, P.folder);
      return g.benches.length + g.folders.length ? '' : clip.folders.some(f => !folderFits(folders, f.id, P.folder)) ? 'a folder cannot go into itself' : 'what was cut is here already';
    }
    return clip.folders.length ? 'a folder stays in its workspace. Cut the files in it' : !from ? 'the team it was cut from is not yours to open now' : from.kind !== 'personal' && !['owner', 'admin'].includes(from.role) ? 'only the owner and admins of ' + from.name + ' can move files out of the team' : '';
  };
  const take = cut => { clip = Object.assign({ cut, ws }, selected()); paintNow(); toast((cut ? 'Cut ' : 'Copied ') + sayItems(clip.benches, clip.folders) + ': go to a folder and paste'); };
  const paste = async () => {
    const c = clip, into = P.folder, from = places.find(w => w.id === c.ws);
    if (c.cut) {
      // (what could not be moved stays cut)
      const then = r => { const ids = new Set(r.done.map(j => j.id)); clip = r.err ? Object.assign({}, c, { benches: c.benches.filter(b => !ids.has(b.id)), folders: c.folders.filter(f => !ids.has(f.id)) }) : null; pickNext = [...c.folders.filter(f => ids.has(f.id)).map(f => 'f:' + f.id), ...c.benches.filter(b => ids.has(b.id)).map(b => 'b:' + b.id)]; };
      if (c.ws === ws) moveItems(c, into, then); else moveToWs(c.benches, wsInfo, { folder: into, from, then });
      return;
    }
    const n = c.benches.length, it = n === 1 ? 'the copy' : 'the copies', away = c.ws !== ws, out = away && from && from.kind !== 'personal';
    const says = [away && team ? 'Everyone in ' + top + ' will be able to open ' + it + ', and its owner, admins and editors to change ' + it + '.' : null,
      out ? (n === 1 ? 'The copy' : 'The copies') + ' will be outside the team ' + from.name + ', which keeps what it has.' : null].filter(Boolean);
    if (says.length && !await askYes('Copy ' + sayItems(c.benches, []) + ' to ' + placeName(wsInfo) + '?', says.join(' '), 'Copy ' + (n === 1 ? 'it' : 'them'), true)) return;
    // (a name taken there gets '(copy)', then '(copy 2)')
    const taken = new Set((data.benches || []).map(b => b.name)), named = b => { let to = b.name; for (let i = 1; taken.has(to); i++) to = b.name + (i === 1 ? ' (copy)' : ' (copy ' + i + ')'); taken.add(to); return to; };
    const jobs = c.benches.map(b => { const nm = named(b), j = { name: nm, id: b.id, run: async () => { j.made = (await api('/v1/benches/' + b.id + '/fork', Object.assign({ method: 'POST' }, jsonBody({ name: nm, workspace_id: ws, folder_id: into || null })))).id; }, back: () => api('/v1/benches/' + j.made, { method: 'DELETE' }) }; return j; });
    doJobs(jobs, 'Copying', 'Copied ' + sayItems(c.benches, []) + ' to ' + placeSay(into), 'copied', r => { pickNext = r.done.map(j => 'b:' + j.made); });
  };
  const copyTip = 'Copy: paste it in a folder to make a copy there. A folder and an uploaded file cannot be copied here';
  const clipItems = () => [noCut() && (viewing || !can) ? null : ['Cut', 'cut', () => take(true), null, { key: 'Ctrl+X', why: noCut() }], ['Copy', 'dup', () => take(false), null, { key: 'Ctrl+C', why: noCopy() }], 'sep'];
  const sayCommands = () => {
    const n = picked.size + pickedF.size, bin = P.view === 'bin', none = P.view === 'history' || P.view === 'links' ? 'there are no files to pick here' : n ? '' : 'nothing is selected';
    setCommands({
      cmdUpload: { why: noPlace, fn: upload, tip: 'Keep files the apps read in here: .stl, .step, .zmx, .zar, .dxf and pictures' },
      cmdCut: { why: noCut(), fn: () => take(true), tip: 'Cut: paste it in a folder to move it there' },
      cmdCopy: { why: noCopy(), fn: () => take(false), tip: copyTip },
      cmdPaste: { why: noPaste(), fn: paste, tip: clip ? 'Paste ' + sayItems(clip.benches, clip.folders) + ' here' : 'Paste' },
      cmdRename: { why: none || (bin ? 'restore it first' : !can ? NEEDS : n > 1 ? 'select one alone' : ''), fn: () => homeKeys.rename() },
      cmdDelete: { why: none || (!writer ? VIEW_ONLY : bin && !purges ? 'it is in the Bin already' : ''), fn: () => homeKeys.del(), tip: bin ? 'Delete for good' : 'Delete: to the Bin for 30 days' },
      cmdMembers: team ? { fn: () => showMembers(wsInfo), tip: 'Who is in ' + top + ', and what each may do' } : null,
      cmdSort: { why: P.view === 'history' ? 'a history is by date' : '', fn: b => openMenu(b, sortItems()), tip: 'Sort by ' + (sortWord[sortKey] || SORTS[sortKey]).toLowerCase() },
      cmdView: { why: P.view === 'history' ? 'a history has one view' : '', fn: b => openMenu(b, viewItems()), icon: rowsNow ? 'list' : 'grid' },
      cmdDetails: { why: P.view === 'history' || P.view === 'links' ? 'there are none here' : !sideFits() ? 'the window is too narrow for them' : '', pressed: homeView.details && sideOn, tip: homeView.details ? 'Put the details away' : 'Show the details of what is selected', fn: () => { homeView.details = !homeView.details; keepView(); paintNow(); } },
    });
  };
  // the strip: what is here and picked, the storage, and what is not in the cloud when something is not
  const strip = (shown, items) => {
    const size = items ? items.benches.reduce((t, b) => t + b.size_bytes, 0) : 0, n = items ? items.benches.length + items.folders.length : 0;
    const waiting = kept.filter(k => k.waiting), waits = waiting.length;
    sayStrip(P.view === 'history' ? '' : countOf(shown, 'item') + (n ? ' · ' + n + ' selected' + (items.benches.length ? ', ' + sizeWords(size) : '') : ''), foot().some(Boolean) ? h('span', { id: 'stripStore' }, ...foot().reverse()) : null,
      waits ? h('button', { type: 'button', class: 'rt-link', id: 'stripSend', title: 'Open \u201c' + waiting[0].name + '\u201d in ' + inApp(waiting[0].app) + ', which sends them', onclick: () => openApp(waiting[0].app, 'cloud=' + waiting[0].id) }, 'Changes waiting in this browser: open to send') : !active ? 'Saving to the cloud needs JEKrayPro' : 'In the cloud, up to date', waits > 0 || !active);
  };
  if (narrow) tools.replaceChildren(...[team ? h('button', { type: 'button', class: 'rt-btn', id: 'homeMembers', title: 'Who is in ' + top + ', and what each may do', onclick: () => showMembers(wsInfo) }, homeIcon('users'), ' Members') : null, sortSel,
    P.view !== 'history' ? h('button', { type: 'button', class: 'rt-btn', title: homeView.rows ? 'Show as cards' : 'Show as a list', 'aria-label': homeView.rows ? 'Show as cards' : 'Show as a list',
      onclick: () => { homeView.rows = !homeView.rows; keepView(); fillHome(); } }, homeIcon(homeView.rows ? 'grid' : 'list')) : null,
    P.view === 'folder' && !P.q && can ? h('button', { type: 'button', class: 'rt-btn', id: 'homeNewFolder', onclick: newFolder }, homeIcon('folder'), ' New folder') : null,
    P.view === 'folder' && !P.q && can ? h('button', { type: 'button', class: 'rt-btn', id: 'homeUpload', title: 'Keep files the apps read in here: .stl, .step, .zmx, .zar, .dxf and pictures',
      onclick: upload }, homeIcon('upload'), ' Upload files') : null,
    newButton()].filter(Boolean));
  if (narrow) for (const b of tools.querySelectorAll('.rt-btn')) b.style.cssText = 'display:inline-flex;align-items:center;gap:0.3rem';
  else { tools.replaceChildren(); newButton(); }
  sayCommands();
  box.classList.toggle('desk', !narrow); box.classList.toggle('rows', rowsNow && P.view === 'links');
  box.classList.toggle('tbl', tbl);
  box.classList.remove('picking');
  // the history of one bench, as a graph down the side: its versions on one line, newest at
  // the top; each fork branching off from the version it was made from, at the time it was
  // made; and the bench it was itself forked from, at the foot
  if (P.view === 'history') {
    // a fork or an original in another workspace: shown in its own, with its own rights
    if (data.bench.workspace_id !== ws && places.some(w => w.id === data.bench.workspace_id)) { P.ws = data.bench.workspace_id; fillHome(); return; }
    const b = data.bench, mine = false, origin = data.forked_from;
    // (what it is by its content, where the mark is behind: as homeOpenBench)
    const unlike = notCompared((b.tool || 'jekray') === 'jekray' ? TOOL_OF_FORMAT[toolMap()[b.id]] : b.tool), mergeLink = (words, fn) => (unlike ? null : link(words, fn));
    const toHist = (id, name) => () => { Object.assign(P, { view: 'history', history: { id, name }, cmp: null }); fillHome(); document.getElementById('homeMain').scrollTop = 0; };
    const side = h('div', { class: 'rt-hside' },
      b.thumb ? h('img', { src: API_BASE + b.thumb, alt: '' }) : h('span', { class: 'thumb rt-nopic' }, 'Its picture is drawn the next time it is opened and saved'),
      h('p', null, 'Version ' + b.version + ' · changed ' + changedAgo(b.updated_at) + (b.updated_by && wsInfo && wsInfo.kind !== 'personal' ? ' by ' + b.updated_by.name : '') + ' · ' + sizeWords(b.size_bytes) + (mine ? ' · open on the bench' : '')),
      team ? h('p', { class: 'rt-hteamline' }, 'Shared with everyone in ' + top + '. ', link('Members', () => showMembers(wsInfo))) : null,
      h('div', { class: 'rt-actions' },
        h('button', { type: 'button', class: 'rt-btn primary', onclick: () => homeOpenBench(b.id, null, b) }, 'Open in ' + inApp(b.tool)),
        can ? h('button', { type: 'button', class: 'rt-btn', onclick: () => homeFork(b, null, () => {}) }, homeIcon('fork'), ' Make a copy') : null),
      helpLine('Not every save is kept as a version, so the numbers can skip.', ['A version is kept on Save to cloud, about every 10 minutes while it saves itself, when one is saved over another from a different tab or person, before a restore, and wherever a copy was made. The last 50 are kept, then one a day for 90 days, and what every copy was made from for good.'], 'rt-subsmall'));
    // the events, newest first: a fork comes just after the version it was made from
    // the bench as it is now has a row too when it is not kept as a version (yet), so that it can be compared
    const kept = data.versions.some(v => v.version === b.version), states = kept ? data.versions : [{ version: b.version, created_at: b.updated_at, size_bytes: b.size_bytes, created_by: b.updated_by, now: true }, ...data.versions];
    const compare = (x, y) => homeCompare(b, x, y, kept ? null : b.version);
    const restore = v => homeSay(async () => {
      await api('/v1/benches/' + b.id + '/versions/' + v + '/restore', { method: 'POST' });
      tellApps(b.id); await picIsOld(b.id);
    }, 'Restored version ' + v, 'Version ' + v + ' was not restored', homeSay(async () => {
      // (the API keeps what a restore replaces as a version: that one is put back)
      await api('/v1/benches/' + b.id + '/versions/' + b.version + '/restore', { method: 'POST' });
      tellApps(b.id); await picIsOld(b.id);
    }, 'Put back as it was, from version ' + b.version, 'Not put back'));
    const ev = [...states.map(v => ({ kind: 'v', t: v.created_at, v })), ...data.forks.map(f => ({ kind: 'f', t: f.created_at, f }))]
      .sort((x, y) => y.t - x.t || (x.kind === 'f' ? -1 : 1));
    if (origin) ev.push({ kind: 'o' });
    const rowOf = new Map();
    ev.forEach((e, i) => { if (e.kind === 'v') rowOf.set(e.v.version, i); });
    const vRows = ev.map((e, i) => e.kind === 'v' ? i : -1).filter(i => i >= 0);
    // a version merged from a fork: its row joins the fork's lane back to the main line
    const MERGED = /^Merged from “(.+)”, version (\d+)$/;
    ev.forEach((e, i) => {
      if (e.kind !== 'v' || !e.v.label) return;
      const mm = MERGED.exec(e.v.label); if (!mm) return;
      const f = ev.find((x, j) => x.kind === 'f' && j > i && x.f.name === mm[1]);
      if (f) (f.merges = f.merges || []).push(i);
    });
    // each fork's lane: the lowest one free between its earliest merge row and its version's
    const LANES = 5, busy = [];   // per lane, the rows it is taken on, as [top, bottom]
    for (const [i, e] of ev.entries()) {
      if (e.kind !== 'f') continue;
      let at = rowOf.get(e.f.version);
      if (at === undefined || at < i) at = vRows.find(r => r > i && ev[r].v.version <= e.f.version) ?? ev.length - 1;
      const top = e.merges ? Math.min(i, ...e.merges) : i;
      let lane = 1;
      while (lane < LANES && (busy[lane] || []).some(([a, b]) => a <= at && b >= top)) lane++;
      (busy[lane] = busy[lane] || []).push([top, at]);
      e.lane = lane; e.from = at;
    }
    const lanes = Math.max(0, ...ev.map(e => e.lane || 0));
    const X0 = 14, DX = 20, G = X0 + lanes * DX + 16;
    const COLOURS = ['var(--jek-cyan)', 'var(--jek-orange)', '#7a5cc4', 'var(--jek-red)', '#2e8b57'];
    const rows = ev.map(e => {
      if (e.kind === 'v') {
        const v = e.v;
        return h('div', { class: 'rt-hev' + (v.version === b.version ? ' head' : '') + (P.cmp === v.version ? ' cmp' : ''), 'aria-current': P.cmp === v.version ? 'true' : null },
          h('span', { class: 'when' }, changedAgo(v.created_at)),
          h('span', { class: 'what' }, 'Version ' + v.version, ' ', h('small', null, [P.cmp === v.version ? 'to compare' : null, v.now ? 'as it is now, not kept as a version yet' : v.version === b.version ? 'current' : null, v.created_by && v.created_by.name, v.label && v.label.replace(/^Forked from /, 'Copied from '), sizeWords(v.size_bytes)].filter(Boolean).join(' · '))),
          h('span', { class: 'acts' },
            v.now ? link('Open', () => homeOpenBench(b.id, null, b)) : link('Open a copy', () => homeOpenBench(b.id, v.version, b)),
            states.length < 2 ? null : P.cmp === v.version ? link('Cancel compare', () => { P.cmp = null; fillHome(); })
              : P.cmp ? link('Compare with v' + P.cmp, () => { const a = P.cmp; P.cmp = null; fillHome(); compare(a, v.version); })
              : link('Compare…', () => { if (unlike) { cannotCompare(b, unlike); return; } P.cmp = v.version; fillHome(); toast('Now choose the version to compare it with'); }),
            can ? link('Make a copy of it', () => homeFork(b, v.now ? null : v.version, () => {})) : null,
            can && v.version !== b.version ? link('Restore', restore(v.version)) : null));
      }
      if (e.kind === 'f') {
        const f = e.f;
        return h('div', { class: 'rt-hev fork', style: '--lane:' + COLOURS[(e.lane - 1) % COLOURS.length] },
          f.thumb ? h('img', { class: 'thumb', src: API_BASE + f.thumb, alt: '', loading: 'lazy' }) : h('span', { class: 'thumb', 'aria-hidden': 'true' }),
          h('span', { class: 'what' }, homeIcon('fork'), ' ', link(f.name, toHist(f.id, f.name)), ' ',
            h('small', null, ['copied from version ' + f.version, f.created_by, changedAgo(f.created_at), f.forks ? (f.forks === 1 ? '1 copy of its own' : f.forks + ' copies of its own') : null].filter(Boolean).join(' · '))),
          h('span', { class: 'acts' }, link('Open', () => homeOpenBench(f.id, null, { tool: b.tool })), link('History', toHist(f.id, f.name)),
            can ? mergeLink('Bring its changes into this one…', () => homeMerge({ id: b.id, name: b.name }, { id: f.id, name: f.name }, f.version, b.id)) : null));
      }
      return h('div', { class: 'rt-hev origin' },
        h('span', { class: 'what' }, 'Copied from ', link('“' + origin.name + '”', toHist(origin.id, origin.name)), ', version ' + origin.version),
        h('span', { class: 'acts' },
          mergeLink('Bring this copy’s changes into it…', () => homeMerge({ id: origin.id, name: origin.name }, { id: b.id, name: b.name }, origin.version, origin.id)),
          can ? mergeLink('Bring its changes in…', () => homeMerge({ id: b.id, name: b.name }, { id: origin.id, name: origin.name }, origin.version, origin.id)) : null));
    });
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'rt-hlines'); svg.setAttribute('aria-hidden', 'true');
    const list = h('div', { class: 'rt-hevs', style: '--g:' + G + 'px' }, ...rows);
    const graph = h('div', { class: 'rt-hgraph' }, svg, list);
    const draw = () => {
      const H = list.offsetHeight, ys = rows.map(r => r.offsetTop + Math.min(r.offsetHeight / 2, 20));
      svg.setAttribute('width', G); svg.setAttribute('height', H); svg.setAttribute('viewBox', '0 0 ' + G + ' ' + H);
      const NS = 'http://www.w3.org/2000/svg', el = (tag, at) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); svg.append(n); return n; };
      svg.replaceChildren();
      const firstV = ev.findIndex(e => e.kind === 'v'), lastV = ev.length - 1 - [...ev].reverse().findIndex(e => e.kind === 'v');
      if (firstV >= 0) el('path', { d: 'M' + X0 + ' ' + ys[firstV] + 'V' + ys[lastV], class: 'main' });
      if (origin && lastV >= 0) el('path', { d: 'M' + X0 + ' ' + ys[lastV] + 'V' + ys[ev.length - 1], class: 'main from' });
      ev.forEach((e, i) => {
        if (e.kind !== 'f') return;
        const x = X0 + e.lane * DX, y0 = ys[e.from], y1 = ys[i], c = COLOURS[(e.lane - 1) % COLOURS.length];
        const bend = Math.min(14, (y0 - y1) / 2);
        el('path', { d: 'M' + X0 + ' ' + y0 + 'C' + X0 + ' ' + (y0 - bend) + ' ' + x + ' ' + (y0 - bend) + ' ' + x + ' ' + (y0 - 2 * bend) + 'V' + y1, class: 'branch', style: 'stroke:' + c });
        // and back in, to each version merged from it
        for (const r of e.merges || []) {
          const ym = ys[r], mb = Math.min(14, (y1 - ym) / 2);
          el('path', { d: 'M' + x + ' ' + y1 + 'V' + (ym + 2 * mb) + 'C' + x + ' ' + (ym + mb) + ' ' + X0 + ' ' + (ym + mb) + ' ' + X0 + ' ' + ym, class: 'branch merge', style: 'stroke:' + c });
        }
      });
      ev.forEach((e, i) => {
        if (e.kind === 'v') el('circle', { cx: X0, cy: ys[i], r: e.v.version === b.version ? 6 : 4.5, class: e.v.version === b.version ? 'node head' : 'node' });
        else if (e.kind === 'f') el('circle', { cx: X0 + e.lane * DX, cy: ys[i], r: 5, class: 'node fork', style: 'fill:' + COLOURS[(e.lane - 1) % COLOURS.length] });
        else el('circle', { cx: X0, cy: ys[i], r: 5, class: 'node origin' });
      });
    };
    strip(0);
    box.replaceChildren(h('div', { class: 'rt-hhist' }, side, h('div', null,
      h('h3', null, 'Versions and copies'),
      ev.length ? graph : h('p', { class: 'rt-hempty' }, 'No versions kept yet.'))));
    if (homeRO) homeRO.disconnect();
    if (ev.length) { draw(); homeRO = new ResizeObserver(() => requestAnimationFrame(draw)); homeRO.observe(list); }
    return;
  }
  // My links: the share links made, each a snapshot of a bench as it was: open it, copy its link, or delete it
  if (P.view === 'links') {
    const by = { changed: (a, b) => b.created_at - a.created_at, name: (a, b) => nameOrder(a.name, b.name), size: (a, b) => b.size_bytes - a.size_bytes }[sortKey];
    const words = P.q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = data.links.filter(l => words.every(w => (l.name + ' ' + l.id).toLowerCase().includes(w))).sort(by);
    crumbs.replaceChildren(link(top, go('folder', null)), sep, (narrow ? 'My links' : 'Shared links') + (P.q ? ': “' + P.q + '”' : ''));
    if (!narrow) crumbs.prepend(homeIcon('link'));
    strip(list.length);
    const linkNote = !!proWhy();
    note.hidden = !linkNote;
    note.replaceChildren('A free account keeps three share links at once: delete one here to make another. JEKrayPro keeps any number. ', link('Subscribe', () => showSubscribe()));
    const copyLink = (l, btn) => navigator.clipboard.writeText(shortUrl(l.id)).then(() => { toast('Copied ' + shortUrl(l.id)); if (btn) btn.textContent = 'Copied'; }, () => toast(shortUrl(l.id)));
    const open = l => openApp('jekray', 's=' + l.id);
    const del = l => () => {
      if (!confirm('Delete the link to “' + l.name + '”? Anyone who has ' + shortUrl(l.id) + ' will no longer be able to open it. Your files are not changed.')) return;
      homeSay(() => api('/v1/links/' + l.id, { method: 'DELETE' }), 'Deleted: ' + shortUrl(l.id) + ' no longer opens')();
    };
    const cards = list.map(l => {
      const more = h('button', { type: 'button', class: 'rt-hmore', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'More for ' + l.name, title: 'More' }, '⋯');
      more.addEventListener('click', () => openHomeMenu(more, [
        ['Open in JEKray', 'open', () => open(l)],
        ['Copy the link', 'copy', () => copyLink(l)],
        'sep',
        ['Delete…', 'trash', del(l), 'danger']]));
      const copyBtn = h('button', { type: 'button', class: 'rt-link', onclick: e => copyLink(l, e.target) }, 'Copy link');
      return h('div', { class: 'rt-hcard rt-hlink', 'data-link': l.id },
        h('button', { type: 'button', class: 'rt-hopen', title: 'Open “' + l.name + '” as it was shared', onclick: () => open(l) }, homeIcon('link'), h('span', { class: 'mono' }, '/s/' + l.id)),
        h('div', { class: 'rt-hinfo' },
          h('b', { title: l.name }, l.name),
          h('small', null, 'Made ' + changedAgo(l.created_at) + ' · ' + sizeWords(l.size_bytes)),
          h('small', null, l.opens ? 'Opened ' + l.opens + (l.opens === 1 ? ' time' : ' times') + (l.opened_at ? ', last ' + changedAgo(l.opened_at) : '') : 'Not opened yet'),
          h('small', null, copyBtn)),
        more);
    });
    box.replaceChildren(...(cards.length ? [h('div', { class: 'rt-hgrid' }, ...cards)]
      : [h('p', { class: 'rt-hempty' }, P.q ? 'No link matches “' + P.q + '”.'
        : 'No share links yet. In an app, Share makes a short link to the file as it is then: anyone who opens it sees that snapshot, and it is listed here.')]),
      helpLine('Each link opens the file as it was when the link was made.', ['A share link is a snapshot: changing the file afterwards does not change what the link opens. Share again for a new link to the file as it is now. Delete a link here and it stops opening at once, for everyone; the files themselves are not touched. Anyone with a link can open it without an account.'], 'rt-subsmall'));
    return;
  }
  // folders, then benches: as cards, or as the rows of a table
  // (on a phone a row is two lines in place of cells: the name, then the rest. Its ticks show once something is picked, with
  // Select in a ⋯ menu; a tap picks then, and otherwise opens)
  const tapPicks = () => phone && picked.size + pickedF.size > 0;
  const withSelect = (items, fn, more) => (phone ? [items[0], ['Select', 'check', fn], more, ...items.slice(1)] : items);
  const bin = P.view === 'bin';
  // the folders here; in a search, those whose names match it, wherever they are
  // (a search is of the folder shown and all inside it, until all of the workspace is asked for)
  const scope = P.q && P.folder && !P.qAll ? new Set(folderTree(folders, P.folder).map(f => f.id)) : null;
  const foldersHere = P.q ? (P.view === 'links' || bin ? [] : folders.filter(f => (!scope || (scope.has(f.id) && f.id !== P.folder)) && f.name.toLowerCase().includes(P.q.toLowerCase()) || stay.has('f:' + f.id)).sort((a, b) => nameOrder(a.name, b.name)))
    : P.view === 'folder' ? (kids.get(P.folder) || []).slice() : [];
  // in a wider window than a phone's, one maker for a folder's and a file's row or picture. A click selects it (with Ctrl one more,
  // with Shift a run), a double-click opens it, and so does Enter, or a press with no pointer (e.detail 0), on its button
  const deskCard = o => {
    const name = h('b', { class: 'rt-hname', title: o.name }, o.name), size = h('span', { class: 'rt-hc size rt-hcount' }, o.size || ''), pic = tbl ? h('span', { class: 'rt-hkindic ' + (o.app || '') }, homeIcon(o.icon)) : o.pic || h('span', { class: 'thumb rt-nopic rt-happpic ' + (o.app || 'file') }, homeIcon(o.icon));
    const open = h('button', { type: 'button', class: 'rt-hopen', 'aria-pressed': 'false', 'aria-label': [o.name, o.kind, o.when, o.size].filter(Boolean).join(', '), title: o.tip, onclick: e => { if (e.detail === 0) { e.stopPropagation(); o.openIt(e); } } }, pic);
    open.addEventListener('keyup', e => { if (e.key === ' ') e.preventDefault(); });
    const card = h('div', Object.assign({ class: 'rt-hcard desk' + (o.cls || '') + (tbl ? ' rt-hrow' : ''), draggable: o.drag ? 'true' : null }, o.data), open,
      h('div', { class: 'rt-hinfo' }, name, tbl ? null : h('small', { class: 'rt-hkind' }, o.kind), !tbl && o.foot ? h('small', null, o.foot) : null, ...(o.extra || [])),
      ...(tbl ? [h('span', { class: 'rt-hc app rt-hkind' }, o.kind), showWhere ? h('span', { class: 'rt-hc where' }, o.where) : null, h('span', { class: 'rt-hc when', title: o.when || null }, o.when || ''), size] : [h('span', { hidden: true }, size)]),
      o.button || null, o.more);
    const rename = () => {
      if (!o.can) return false;
      const inp = nameInput(o.name, o.label, o.save, () => { name.replaceChildren(o.name); card.draggable = !!o.drag; });
      card.draggable = false; name.replaceChildren(inp); inp.focus(); inp.select();
      return true;
    };
    const aside = e => e.target.closest('.rt-hmore, .rt-link, .rt-hrename, .rt-hrestore, .rt-hmenu'), items = () => (picked.size + pickedF.size > 1 && isPicked(o.key) ? manyItems(o.more) : withClip(o.items(rename)));
    const withClip = list => { if (bin) return list; const i = o.key[0] === 'f' ? -1 : list.indexOf('sep'), at = i < 0 ? 1 : i + 1; return [...list.slice(0, at), ...(i < 0 ? ['sep'] : []), ...clipItems(), ...list.slice(at)]; };
    card.renameHere = rename; card.openHere = o.openIt;
    card.addEventListener('click', e => { if (aside(e)) return; open.focus({ preventScroll: true }); pressRow(o.key, e); });
    card.addEventListener('dblclick', e => { if (!aside(e) && !e.ctrlKey && !e.metaKey && !e.shiftKey) o.openIt(e); });
    o.more.addEventListener('click', () => { if (!isPicked(o.key)) onlyThis(o.key); openHomeMenu(o.more, items()); });
    card.addEventListener('contextmenu', e => { if (e.target.closest('input[type=text]')) return; e.preventDefault(); e.stopPropagation(); if (!isPicked(o.key)) onlyThis(o.key); openMenu(o.more, items(), null, { x: e.clientX, y: e.clientY }); });
    if (o.drag) dragFrom(card, () => { if (!isPicked(o.key)) onlyThis(o.key); return pickedNow(); });
    return card;
  };
  // what is selected: keys 'f:<folder>' and 'b:<file>', in the order they are shown
  const isPicked = key => (key[0] === 'f' ? pickedF : picked).has(key.slice(2)), setPick = (key, on) => { const S = key[0] === 'f' ? pickedF : picked; if (on) S.add(key.slice(2)); else S.delete(key.slice(2)); };
  const cardsShown = () => [...box.querySelectorAll('.rt-hcard[data-bench], .rt-hcard[data-folder]')].filter(c => !c.hidden), keyOf = c => (c.dataset.bench ? 'b:' + c.dataset.bench : 'f:' + c.dataset.folder);
  const noneOf = () => { picked.clear(); pickedF.clear(); };
  const onlyThis = key => { noneOf(); setPick(key, true); pickAnchor = key; paintPicked(); };
  const pressRow = (key, e) => {
    const more = e.ctrlKey || e.metaKey;
    if (e.shiftKey && pickAnchor) { if (!more) noneOf(); for (const k of runOf(cardsShown().map(keyOf), pickAnchor, key)) setPick(k, true); paintPicked(); }
    else if (more) { setPick(key, !isPicked(key)); pickAnchor = key; paintPicked(); }
    else onlyThis(key);
  };
  const moveMany = (x, bs, fs) => choose(x, 'Move ' + sayItems(bs, fs) + ' to', [...placesFor(fs), ...wsChoices(fs)], moveChosen(bs, fs), moveFoot(fs));
  const copyMany = (x, bs) => choose(x, 'Copy ' + sayItems(bs, []) + ' to', copyPlaces(ws).map(w => [w.id, placeName(w), 'users']), v => doJobs(bs.map(b => ({ name: b.name, id: b.id, run: () => api('/v1/benches/' + b.id + '/fork', Object.assign({ method: 'POST' }, jsonBody({ workspace_id: v }))) })), 'Copying',
    'Copied ' + sayItems(bs, []) + ' to ' + placeName(copyPlaces(ws).find(w => w.id === v)), 'copied'));
  // the menu of several selected
  const manyItems = x => {
    const { benches: bs, folders: fs } = pickedNow();
    return bin ? [writer ? ['Restore', 'restore', () => restoreItems(bs)] : viewing ? viewNote() : null, purges ? ['Delete for good…', 'trash', () => purgeItems(bs), 'danger'] : null]
      : [...clipItems(), can ? ['Move to…', 'move', () => setTimeout(() => moveMany(x, bs, fs))] : null, bs.length && !fs.length && copyPlaces(ws).length ? ['Copy to…', 'copy', () => setTimeout(() => copyMany(x, bs))] : null,
        viewing ? viewNote() : null, writer ? ['Delete', 'trash', () => binItems(bs, fs), 'danger'] : null];
  };
  let folderCards = foldersHere.map(f => {
    const more = h('button', { type: 'button', class: 'rt-hmore', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'More for ' + f.name, title: 'More' }, '⋯');
    const tick = can ? h('input', { type: 'checkbox', class: 'rt-hpick', 'aria-label': 'Pick the folder “' + f.name + '”', title: 'Pick it' }) : h('span');
    const pickF = () => { if (pickedF.has(f.id)) pickedF.delete(f.id); else pickedF.add(f.id); paintPicked(); };
    if (can) tick.addEventListener('click', e => { e.stopPropagation(); pickF(); });
    const open = h('button', { type: 'button', class: 'rt-hopen', title: 'Open the folder “' + (P.q ? pathText(f.id) : f.name) + '”', onclick: e => { if (can && (tapPicks() || e.ctrlKey || e.metaKey || e.shiftKey)) { e.preventDefault(); pickF(); } else goFolder(f.id, e); } }, homeIcon('folder'), h('span', null, f.name),
      h('small', { class: 'rt-hdots' }), h('small', { class: 'rt-hcount' }));
    const card = h('div', { class: 'rt-hcard folder' + (tbl ? ' rt-hrow' : ''), 'data-folder': f.id, draggable: 'true' },
      can ? tick : null, open,
      writer ? more : null);
    const rename = () => {
      if (!can) return false;
      const edit = h('div', { class: 'rt-hopen editing' }, homeIcon('folder'));
      const inp = nameInput(f.name, 'Name of the folder', name => renameFolder(f, name), () => { edit.replaceWith(open); card.draggable = true; });
      edit.append(inp); card.draggable = false; open.replaceWith(edit); inp.focus(); inp.select();
      return true;
    };
    card.renameHere = rename;
    if (!narrow) return dropOn(deskCard({ key: 'f:' + f.id, name: f.name, more, icon: 'folder', kind: 'Folder', cls: ' folder', data: { 'data-folder': f.id }, drag: true,
      tip: 'A double-click or Enter opens it', where: f.parent_id && byId.get(f.parent_id) ? pathLink(f.parent_id) : top, openIt: e => goFolder(f.id, e), can: can, save: name => renameFolder(f, name), label: 'Name of the folder', items: ren => folderItems(f, more, ren) }), { folder: f.id });
    const cardItems = () => (can ? withSelect(folderItems(f, more, rename), pickF) : folderItems(f, more, rename));
    more.addEventListener('click', () => openHomeMenu(more, cardItems()));
    dragFrom(card, () => (pickedF.has(f.id) ? pickedNow() : { benches: [], folders: [f] }));
    onMenu(card, more, cardItems);
    return dropOn(card, { folder: f.id });
  });
  if (!narrow && sortKey === 'name' && ord.flip) foldersHere.reverse();
  let benches = data.benches.filter(b => (!scope || scope.has(b.folder_id)) && (!bin || !P.q || P.q.toLowerCase().split(/\s+/).every(w => b.name.toLowerCase().includes(w))));
  const whereText = b => (b.folder_id && byId.get(b.folder_id) ? pathText(b.folder_id) : '');
  // (a search is of everything, wherever it was made from)
  if (P.view === 'recent' && !P.q) benches = sortBenches(benches, 'changed').slice(0, 24);
  if (P.q) for (const b of stay.values()) if (b.id && !b.folder && !benches.some(x => x.id === b.id)) benches.push(b);
  benches = sortBenches(benches, sortKey === 'app' && !narrow ? 'kind' : sortKey, !!ord.flip, whereText, bin ? 'deleted_at' : 'updated_at');
  if (every) benches = benches.filter(b => (b.tool || 'jekray') === every.id);
  const appsHere = {};
  for (const b of benches) appsHere[b.tool || 'jekray'] = (appsHere[b.tool || 'jekray'] || 0) + 1;
  const total = benches.length;
  if (narrow && homeView.only && !APPS.some(a => a.id === homeView.only) && !OTHER_KINDS.some(a => a.id === homeView.only)) homeView.only = null;
  const chip = (id, label, n) => h('button', { type: 'button', class: 'rt-hchip' + (id ? ' ' + id : ''), 'aria-pressed': String((homeView.only || null) === id), title: id === 'file' ? 'Only the files here' : id ? 'Only the ' + label + ' ' + manyOf(thingOf(id)) + ' here' : 'Every app’s files here',
    onclick: () => { homeView.only = homeView.only === id ? null : id; homeView.onlyAt = placeKey; keepView(); fillHome(); } }, id ? h('i', { class: id }) : null, label, h('small', null, String(n)));
  const chips = narrow && !every && (Object.keys(appsHere).length > 1 || homeView.only) ? h('div', { class: 'rt-hchips', id: 'homeChips', role: 'group', 'aria-label': 'The files of one app' },
    chip(null, 'All', total), ...[...APPS, ...OTHER_KINDS].filter(a => appsHere[a.id] || homeView.only === a.id).map(a => chip(a.id, a.id === 'file' ? 'Files' : a.id === 'jekbox' ? 'Boxes' : shortOf(a.id), appsHere[a.id] || 0))) : null;
  if (narrow && !every && homeView.only) benches = benches.filter(b => (b.tool || 'jekray') === homeView.only);
  // the list of one kind alone, from the small menu of the Kind heading (and View's): said over the list, with Show all
  const kinds = new Map([...(foldersHere.length ? [['Folder', foldersHere.length]] : []), ...[...new Set(benches.map(docKind))].sort(nameOrder).map(k => [k, benches.filter(b => docKind(b) === k).length])]);
  const only = !narrow && !every ? homeView.only || null : null, wholeList = benches.length + foldersHere.length;
  const showOnly = k => () => { homeView.only = k; homeView.onlyAt = placeKey; keepView(); fillHome(); };
  if (!narrow && !every && (kinds.size > 1 || only)) kindItems = () => [['Every kind', '', showOnly(null), null, { checked: !only }], 'sep', ...[...kinds].map(([k, n]) => [k, '', showOnly(k), null, { checked: only === k, key: String(n) }])];
  if (only) { benches = benches.filter(b => docKind(b) === only); if (only !== 'Folder') { foldersHere.length = 0; folderCards = []; } }
  // the benches picked: a tick on each, Ctrl-click one more, Shift-click a run; what can be done with them in a bar
  const order = benches.map(b => b.id), benchOf = new Map(benches.map(b => [b.id, b]));
  for (const id of [...picked]) if (!benchOf.has(id)) picked.delete(id);
  for (const id of [...pickedF]) if (!foldersHere.some(f => f.id === id)) pickedF.delete(id);
  const pickedNow = () => ({ benches: order.filter(id => picked.has(id)).map(id => benchOf.get(id)), folders: foldersHere.filter(f => pickedF.has(f.id)) });
  const bar = h('div', { class: 'rt-hpickbar', id: 'homePicked', role: 'toolbar', 'aria-label': 'The files picked', hidden: true });
  // everything here: the benches shown, and the folders while no app's chip is pressed (it is of that app's alone)
  const foldersToo = () => can && !homeView.only, allPicked = () => picked.size + pickedF.size > 0 && order.every(id => picked.has(id)) && (!foldersToo() || foldersHere.every(f => pickedF.has(f.id)));
  const paintPicked = () => {   // (in a wider window the commands and the strip follow it)
    for (const c of box.querySelectorAll('.rt-hcard[data-bench], .rt-hcard[data-folder]')) { const on = c.dataset.bench ? picked.has(c.dataset.bench) : pickedF.has(c.dataset.folder); c.classList.toggle('picked', on); c.classList.toggle('cut', !!clip && clip.cut && (c.dataset.bench ? clip.benches : clip.folders).some(x => x.id === (c.dataset.bench || c.dataset.folder))); const k = c.querySelector('input.rt-hpick'); if (k) k.checked = on; }
    const n = picked.size + pickedF.size, whole = allPicked();
    sayCommands(); strip(cardsShown().length, pickedNow());
    if (!narrow) { for (const c of box.querySelectorAll('.rt-hcard.desk')) c.querySelector('.rt-hopen').setAttribute('aria-pressed', String(c.classList.contains('picked'))); fillSide(); return; }
    box.classList.toggle('picking', n > 0);
    const all = box.querySelector('.rt-hpickall');
    if (all) { all.checked = whole; all.indeterminate = n > 0 && !whole; }
    bar.hidden = !n;
    if (!n) { bar.replaceChildren(); return; }
    const { benches: bs, folders: fs } = pickedNow();
    const act = (label, icon, fn, cls) => { const x = h('button', { type: 'button', class: 'rt-btn' + (cls ? ' ' + cls : '') }, homeIcon(icon), ' ' + label); x.addEventListener('click', () => fn(x)); return x; };
    bar.replaceChildren(...[h('b', null, [bs.length ? sayCount(bs) : null, fs.length ? countOf(fs.length, 'folder') : null].filter(Boolean).join(' and ') + ' picked'),
      !bin && can ? act('Move to…', 'move', x => moveMany(x, bs, fs)) : null,
      viewing ? h('span', { class: 'rt-hviewonly', title: VIEW_ONLY }, 'View only') : null,
      !bin && bs.length && !fs.length && copyPlaces(ws).length ? act('Copy to…', 'copy', x => copyMany(x, bs)) : null,
      !bin && writer ? act('Delete', 'trash', () => binItems(bs, fs), 'danger') : null,
      bin && writer ? act('Restore', 'restore', () => restoreItems(bs)) : null,
      bin && purges ? act('Delete for good', 'trash', () => purgeItems(bs), 'danger') : null,
      whole ? null : h('button', { type: 'button', class: 'rt-link', id: 'homePickAll', title: 'Ctrl+A', onclick: () => homeKeys.all() }, 'Select all'),
      h('button', { type: 'button', class: 'rt-link', title: 'Escape', onclick: () => { picked.clear(); pickedF.clear(); paintPicked(); } }, 'Clear')].filter(Boolean));
  };
  paintNow = paintPicked;
  // the details at the right: of what is selected, or of the place itself. What each can be asked for is in its menu too
  const detailOf = new Map();
  const act = (label, icon, fn, cls) => { const x = h('button', { type: 'button', class: 'rt-btn' + (cls ? ' ' + cls : '') }, icon ? homeIcon(icon) : null, label); x.addEventListener('click', () => fn(x)); return x; };
  const facts = list => h('dl', null, ...list.filter(x => x && x[1]).flatMap(([k, v, cls]) => [h('dt', null, k), h('dd', { class: cls || null }, v)]));
  const face = (pic, name, kind) => [pic, h('h2', null, name), h('p', { class: 'rt-hsidekind' }, kind)];
  const tile = (icon, cls) => h('span', { class: 'thumb rt-nopic rt-happpic ' + cls }, homeIcon(icon));
  const fillSide = () => {
    side.hidden = !sideOn || !homeView.details;
    if (side.hidden) return;
    const { benches: bs, folders: fs } = pickedNow(), stats = allSeen && allSeen.ws === ws ? folderStats(folders, allSeen.benches) : new Map();
    const held = P.folder && inPlace ? byId.get(P.folder) : null, st = f => stats.get(f.id) || {}, holds = f => (st(f).items ? countOf(st(f).items, 'item') : allSeen ? 'Nothing yet' : '');
    const whole = f => (st(f).size ? sizeWords(st(f).size) + ', with the folders inside it' : '');
    let on = '', now;
    if (bs.length + fs.length > 1) {
      const size = bs.reduce((t, b) => t + b.size_bytes, 0) + fs.reduce((t, f) => t + (st(f).size || 0), 0);
      now = [...face(tile('dup', 'file'), bs.length + fs.length + ' selected', [fs.length ? countOf(fs.length, 'folder') : null, bs.length ? countOf(bs.length, 'file') : null].filter(Boolean).join(' and ')),
        facts([['Size', sizeWords(size)], ['Kinds', [...new Set(bs.map(docKind))].join(', ')]]),
        h('div', { class: 'rt-hsideacts' }, bin && writer ? act('Restore', 'restore', () => restoreItems(bs)) : null, bin && purges ? act('Delete for good', 'trash', () => purgeItems(bs), 'danger') : null,
          !bin && can ? act('Cut', 'cut', () => take(true)) : null, !bin && !noCopy() ? act('Copy', 'dup', () => take(false)) : null, !bin && can ? act('Move to…', 'move', x => moveMany(x, bs, fs)) : null, !bin && bs.length && !fs.length && copyPlaces(ws).length ? act('Copy to…', 'copy', x => copyMany(x, bs)) : null, !bin && writer ? act('Delete', 'trash', () => binItems(bs, fs), 'danger') : null)];
    } else if (fs.length) {
      const f = fs[0];
      now = [...face(tile('folder', 'file'), f.name, 'Folder'), facts([['In', f.parent_id && byId.get(f.parent_id) ? pathText(f.parent_id) : top], ['Holds', holds(f)], ['Changed', st(f).changed ? changedAgo(st(f).changed) : ''], ['Size', whole(f)]]),
        act('Open', null, () => goFolder(f.id), 'primary')];
    } else if (bs.length) now = detailOf.get(bs[0].id)();
    else {
      const n = cardsShown().length;
      now = [...face(tile(P.q ? 'open' : bin ? 'trash' : P.view === 'recent' ? 'recent' : every ? every.icon : held ? 'folder' : team ? 'users' : 'home', every ? every.id : 'file'), P.q ? 'Search: “' + P.q + '”' : bin ? 'Bin' : P.view === 'recent' ? 'Recent' : held ? held.name : every ? everyWord[0].toUpperCase() + everyWord.slice(1) : top,
        P.q ? countOf(n, 'item') + ' found' : bin ? 'Kept for 30 days' : P.view === 'recent' ? 'The last changed, in ' + top : held ? 'Folder' : every ? 'In every folder of ' + top : team ? 'Team' : 'Your own files'),
      facts([['Holds', P.q ? '' : countOf(n, 'item')], held ? ['In', held.parent_id && byId.get(held.parent_id) ? pathText(held.parent_id) : top] : null, held ? ['Changed', st(held).changed ? changedAgo(st(held).changed) : ''] : null, held ? ['Size', whole(held)] : null]),
      h('p', { class: 'rt-subsmall' }, 'Select a file to see its picture and what can be done with it here.')];
    }
    side.replaceChildren(...now.filter(Boolean));
  };
  const pick = (id, e) => {
    if (e && e.shiftKey && pickAnchor && pickAnchor !== id) for (const x of runOf(order, pickAnchor, id)) picked.add(x);
    else { if (picked.has(id)) picked.delete(id); else picked.add(id); pickAnchor = id; }
    paintPicked();
  };
  const benchCards = benches.map(b => {
    const app = appOf(b.tool), drag = !bin, file = b.tool === 'file';
    // a file's tag is its kind (STL, ZMX…); a project's its app
    const kindTag = file ? (b.name.slice(b.name.lastIndexOf('.') + 1) || 'file').toUpperCase() : shortOf(app.id), kindTitle = file ? (FILE_KINDS[fileKind(b.name)] || { label: 'File' }).label + ': a file the apps read in' : oneOf(app.id) + ': it opens in ' + inApp(app.id);
    const tag = () => h('span', { class: 'rt-htool ' + app.id, title: kindTitle }, kindTag);
    const more = h('button', { type: 'button', class: 'rt-hmore', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'More for ' + b.name, title: 'More' }, '⋯');
    const moveTo = () => choose(more, 'Move “' + b.name + '” to', [...placesFor([]).filter(([v]) => v !== (b.folder_id || '')), ...wsChoices([])], moveChosen([b], []), moveFoot([]));
    const name = h('b', { class: 'rt-hname', title: b.name, onclick: e => press(e) }, tbl ? null : tag(), b.name);
    const saveName = nm => homeSay(async () => { await api('/v1/benches/' + b.id, Object.assign({ method: 'PATCH' }, jsonBody({ name: nm }))); if (P.q) stay.set(b.id, Object.assign({}, b, { name: nm })); tellApps(b.id, nm); }, null, '“' + b.name + '” was not renamed')();
    let renameNow = () => rename();
    const rename = () => {
      if (!can || bin) return false;
      const old = [...name.childNodes];
      const inp = nameInput(b.name, 'Name of the ' + thingOf(b.tool), saveName, () => { name.replaceChildren(...old); card.draggable = drag; });
      card.draggable = false; name.replaceChildren(inp); inp.focus(); inp.select();
      return true;
    };
    // a file: downloaded, or uploaded again over (the same kind), renamed, moved and deleted as a project is
    const again = () => { const inp = h('input', { type: 'file', accept: acceptOf([fileKind(b.name)].filter(Boolean)) });
      inp.addEventListener('change', () => { const f = inp.files[0]; if (f) homeSay(() => replaceFile(b.id, f, b.version), m => 'Uploaded again: “' + b.name + '” is version ' + m.version + ' now. Projects that took it in are offered the new one.')(); }); inp.click(); };
    const items = () => withSelect(does(), () => pick(b.id), tbl && showWhere && b.folder_id && byId.has(b.folder_id) && !bin ? ['Go to its folder', 'folder', go('folder', b.folder_id)] : null).concat(!narrow && showWhere && b.folder_id && byId.has(b.folder_id) && !bin ? ['sep', ['Go to its folder', 'folder', go('folder', b.folder_id)]] : []);
    const does = () => bin ? [
      writer ? ['Restore', 'restore', () => restoreItems([b])] : viewing ? viewNote() : null,
      file ? null : ['History', 'history', () => { Object.assign(P, { view: 'history', history: { id: b.id, name: b.name } }); fillHome(); }],
      purges ? 'sep' : null,
      purges ? ['Delete for good…', 'trash', () => purgeItems([b]), 'danger'] : null] : file ? [
      ['Download', 'download', () => homeDownload(b)],
      can ? ['Upload a new version…', 'upload', again] : null,
      'sep',
      viewing ? viewNote() : null,
      can ? ['Rename', 'rename', () => setTimeout(() => renameNow())] : null,
      can && (folders.length || moveOut.length || keepsIt) ? ['Move to…', 'move', () => setTimeout(moveTo)] : null,
      writer ? ['Delete', 'trash', () => binItems([b]), 'danger'] : null] : [
      ['Open in ' + app.name, 'open', () => homeOpenBench(b.id, null, b)],
      ['History', 'history', () => { Object.assign(P, { view: 'history', history: { id: b.id, name: b.name } }); fillHome(); }],
      can ? ['Make a copy…', 'fork', () => homeFork(b)] : null,
      b.forked_from && !notCompared(app.id) ? ['Bring its changes into “' + b.forked_from.name + '”…', 'move', () => homeMerge({ id: b.forked_from.id, name: b.forked_from.name }, { id: b.id, name: b.name }, b.forked_from.version, b.forked_from.id)] : null,
      copyPlaces(ws).length ? ['Copy to…', 'copy', () => setTimeout(() => homeCopy(b, more))] : null,
      ['Download', 'download', () => homeSaveFile(b)],
      'sep',
      viewing ? viewNote() : null,
      can ? ['Rename', 'rename', () => setTimeout(() => renameNow())] : null,
      can && (folders.length || moveOut.length || keepsIt) ? ['Move to…', 'move', () => setTimeout(moveTo)] : null,
      writer ? ['Delete', 'trash', () => binItems([b]), 'danger'] : null];
    if (narrow) more.addEventListener('click', () => openHomeMenu(more, items()));
    const asked = card => onMenu(card, more, items);
    // no picture yet: the app's own mark, on its colour
    const pic = file ? (/^(png|jpg|webp)$/.test(fileKind(b.name) || '') ? h('img', { class: 'thumb', src: API_BASE + '/v1/files/' + b.id + '?v=' + b.version, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' })
      : h('span', { class: 'thumb rt-nopic rt-happpic file' }, homeIcon('file'), h('small', null, kindTag)))
      : b.thumb ? h('img', { class: 'thumb', src: API_BASE + b.thumb, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' })
      : h('span', { class: 'thumb rt-nopic rt-happpic ' + app.id, title: 'No picture yet: it is drawn the next time this is saved in ' + app.name }, homeIcon(app.icon || 'bench'));
    // on a phone a tap opens it in its app, or picks it while some are picked
    const press = e => { if (tapPicks() || e.ctrlKey || e.metaKey || e.shiftKey) { e.preventDefault(); pick(b.id, e); } else if (bin) more.click(); else if (file) homeDownload(b); else homeOpenBench(b.id, null, b); };
    const open = h('button', { type: 'button', class: 'rt-hopen', title: bin ? b.name : file ? 'Download “' + b.name + '”' : 'Open “' + b.name + '” in ' + app.name,
      onclick: e => press(e) }, pic);
    const tick = h('input', { type: 'checkbox', class: 'rt-hpick', 'aria-label': 'Pick “' + b.name + '”', title: 'Pick it (Ctrl-click picks one more, Shift-click a run)' });
    tick.addEventListener('click', e => { e.stopPropagation(); pick(b.id, e); });
    const whereLink = b.folder_id && byId.get(b.folder_id) ? pathLink(b.folder_id) : null;
    const daysLeft = bin ? Math.max(0, Math.ceil(30 - (Date.now() - b.deleted_at) / 864e5)) : 0;
    const when = (bin ? (tbl || !narrow ? '' : 'Deleted ') + changedAgo(b.deleted_at) + ' · ' + countOf(daysLeft, 'day') + ' left' : (tbl ? '' : 'Changed ') + changedAgo(b.updated_at)) + (team && b.updated_by ? ' by ' + b.updated_by.name : '');
    const fork = b.forked_from ? h('small', { class: 'rt-hfork', title: 'Copied from “' + b.forked_from.name + '”, version ' + b.forked_from.version }, homeIcon('fork'), 'from “' + b.forked_from.name + '”') : null;
    const who = b.editing && account && b.editing.id !== account.user.id ? h('small', { class: 'rt-hwho', title: b.editing.name + ' has this file open to edit' }, avatarNode(b.editing, 'small'), b.editing.name + ' is editing') : null;
    // changes made in this browser that the cloud has not had yet: they go up when the app next has it open
    const waits = !bin && kept.some(k => k.id === b.id && k.waiting) ? waitsMark(b.tool) : null;
    if (!narrow) detailOf.set(b.id, () => {
      const by = b.updated_by && b.updated_by.name ? (account && b.updated_by.id === account.user.id ? ', by you' : ', by ' + b.updated_by.name) : '', waiting = kept.some(k => k.id === b.id && k.waiting);
      const big = file || !b.thumb ? pic.cloneNode(true) : h('img', { class: 'thumb', src: API_BASE + b.thumb, alt: 'The picture of “' + b.name + '”' });
      return [...face(big, b.name, docKind(b)), facts([['Folder', b.folder_id && byId.get(b.folder_id) ? pathText(b.folder_id) : top], ['Changed', changedAgo(b.updated_at) + by], bin ? ['Deleted', changedAgo(b.deleted_at) + ', ' + countOf(daysLeft, 'day') + ' left'] : null, ['Size', sizeWords(b.size_bytes)],
        ['Kept', bin ? 'In the Bin' : waiting ? 'Changes waiting in this browser' : 'In the cloud' + (b.version ? ', version ' + b.version : ''), bin || waiting ? '' : 'ok']]),
      waiting ? h('p', { class: 'rt-subsmall', id: 'sideWaits' }, 'Opening it in ' + inApp(b.tool) + ' sends them.') : null,
      bin ? (writer ? act('Restore', 'restore', () => restoreItems([b]), 'primary') : null) : file ? act('Download', 'download', () => homeDownload(b), 'primary') : Object.assign(act('Open in ' + inApp(b.tool), null, () => homeOpenBench(b.id, null, b), 'primary'), { id: 'sideOpen' }),
      h('div', { class: 'rt-hsideacts' }, file ? null : act('History', 'history', () => { Object.assign(P, { app: null, view: 'history', history: { id: b.id, name: b.name } }); fillHome(); }), file || bin ? null : act('Download', 'download', () => homeSaveFile(b)),
        bin && purges ? act('Delete for good', 'trash', () => purgeItems([b]), 'danger') : null)];
    });
    if (!narrow) return deskCard({ key: 'b:' + b.id, name: b.name, more, app: app.id, icon: app.icon || 'bench', kind: docKind(b), pic, cls: P.flash === b.id ? ' flash' : '', data: { 'data-bench': b.id }, drag,
      tip: bin ? 'In the Bin: Restore brings it back' : file ? 'A double-click or Enter downloads it' : 'A double-click or Enter opens it in ' + app.name, where: whereLink || top, when, size: sizeWords(b.size_bytes),
      foot: bin ? when : '', extra: [!tbl && showWhere && whereLink ? h('small', { class: 'rt-hwhere' }, 'in ', whereLink) : null, waits, fork, who],
      openIt: () => { if (bin) openHomeMenu(more, items()); else if (file) homeDownload(b); else homeOpenBench(b.id, null, b); }, can: can && !bin, save: saveName, label: 'Name of the ' + thingOf(b.tool),
      items: ren => { renameNow = ren; return items(); }, button: bin && writer ? h('button', { type: 'button', class: 'rt-btn rt-hrestore', onclick: () => restoreItems([b]) }, homeIcon('restore'), ' Restore') : null });
    const card = h('div', { class: 'rt-hcard' + (tbl ? ' rt-hrow' : '') + (P.flash === b.id ? ' flash' : ''), 'data-bench': b.id, draggable: drag ? 'true' : null },
      tick, open,
      ...(tbl ? [h('div', { class: 'rt-hinfo' }, name, h('small', null, tag(), [showWhere ? whereText(b) || top : null, when, sizeWords(b.size_bytes)].filter(Boolean).join(' · ')), waits, fork, who)]
        : [h('div', { class: 'rt-hinfo' }, name,
        h('small', null, [when, sizeWords(b.size_bytes)].join(' · ')),
        showWhere && whereLink ? h('small', { class: 'rt-hwhere' }, 'in ', whereLink) : null, waits, fork, who)]),
      bin && writer ? h('button', { type: 'button', class: 'rt-btn rt-hrestore', onclick: () => restoreItems([b]) }, homeIcon('restore'), ' Restore') : null, more);
    card.renameHere = rename; asked(card);
    if (drag) dragFrom(card, () => (picked.has(b.id) ? pickedNow() : { benches: [b], folders: [] }));
    return card;
  });
  P.flash = null;
  // (the person's own place, or a search; on an app's page that app's alone)
  const words = P.q.toLowerCase().split(/\s+/).filter(Boolean), here0 = P.q ? !bin : wsInfo && wsInfo.kind === 'personal' && !P.folder && !bin;
  const local = here0 ? keptList(kept.filter(k => !k.id && (!every || k.app === every.id) && words.every(w => k.name.toLowerCase().includes(w))), !!P.q) : null;
  const said = [every && !P.q ? h('p', { class: 'rt-hsaid', id: 'homeEvery', role: 'status' }, 'Only ' + everyWord + ' shown, from every folder of ' + top + '. ', link('Show all files', go('folder', null))) : null, only ? h('p', { class: 'rt-hsaid', id: 'homeOnly', role: 'status' }, 'Only ' + kindMany(only) + ' shown: ' + (benches.length + foldersHere.length) + ' of ' + countOf(wholeList, 'item') + '. ', link('Show all', showOnly(null))) : null,
    P.q && P.folder ? h('p', { class: 'rt-hsaid', id: 'homeScope' }, P.qAll ? 'All of ' + top + ' was searched. ' : 'Searched in “' + byId.get(P.folder).name + '” and the folders inside it. ',
      link(P.qAll ? 'Search only “' + byId.get(P.folder).name + '”' : 'Search all of ' + top, () => { P.qAll = !P.qAll; fillHome(); })) : null];
  const out = [...said, local, chips, narrow ? bar : null, bin && benches.length ? h('p', { class: 'rt-subsmall rt-hbinnote' }, 'What is deleted stays here for 30 days, then it is gone for good. Until then it counts towards the storage.' + (data.purges === false && writer ? ' The team’s owner and admins can empty it.' : ''),
    purges ? h('button', { type: 'button', class: 'rt-btn danger', id: 'homeEmptyBin', onclick: () => emptyTheBin(data.benches) }, homeIcon('trash'), ' Empty the Bin') : null) : null];
  if (tbl && (folderCards.length || benchCards.length)) {
    const th = (key, label) => {
      const on = sortKey === key, down = (key === 'changed' || key === 'size') !== !!ord.flip;
      return h('button', { type: 'button', class: 'rt-hsort', 'aria-pressed': String(on), title: on ? 'Turn the order round' : 'Sort by this',
        onclick: () => setOrder(key, on ? !ord.flip : false) }, label || SORTS[key], on ? h('span', { 'aria-hidden': 'true' }, down ? ' ▾' : ' ▴') : null);
    };
    const kindBtn = kindItems ? h('button', { type: 'button', class: 'rt-hfilter' + (only ? ' on' : ''), id: 'homeKinds', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'Show only one kind', title: 'Show only one kind', onclick: e => openMenu(e.currentTarget, kindItems()) }, '▾') : null;
    out.push(h('div', { class: 'rt-htable' + (showWhere ? ' where' : '') + (bin ? ' bin' : ''), role: 'group', 'aria-label': 'Folders and files' },
      phone ? null : h('div', { class: 'rt-hrow rt-hth' }, h('span'), th('name'), h('span', { class: 'rt-hkindhead' }, th('app', 'Kind'), kindBtn), showWhere ? th('folder') : null, th('changed', bin ? 'Deleted' : 'Changed'), th('size'), bin ? h('span') : null, h('span')),
      ...folderCards, ...benchCards));
  } else if (!narrow) {
    if (folderCards.length || benchCards.length) out.push(h('div', { class: 'rt-hpics', role: 'group', 'aria-label': 'Folders and files' }, ...folderCards, ...benchCards));
  } else {
    if (folderCards.length) out.push(benchCards.length ? h('h3', null, 'Folders') : null, h('div', { class: 'rt-hgrid folders' }, ...folderCards));
    if (benchCards.length) out.push(folderCards.length ? h('h3', null, 'Benches') : null, h('div', { class: 'rt-hgrid' }, ...benchCards));
  }
  if (!folderCards.length && !benchCards.length && !(local && P.q)) out.push(h('p', { class: 'rt-hempty' }, bin && P.q ? 'Nothing in the Bin matches “' + P.q + '”.' : bin ? 'The bin is empty. Deleted files stay here for 30 days.'
    : only ? 'None here.' : homeView.only && !every ? 'No ' + filesOf(homeView.only) + ' here.'
    : P.q ? 'Nothing matches “' + P.q + '”.' : P.view === 'recent' ? (proWhy() ? 'Nothing in the cloud yet. ' + NO_CLOUD : 'Nothing yet.') : P.folder ? 'This folder is empty.'
    : every ? 'No ' + everyWord + ' here yet. ' + (proWhy() ? NO_CLOUD : 'Start one, or save one from ' + inApp(every.id) + ' with File › Save to cloud.') : proWhy() ? (local ? 'No files in the cloud yet. ' : 'No files yet. ') + NO_CLOUD : (local ? 'No files in the cloud yet.' : 'No files yet.') + ' Start one with New, or use Save to cloud in an app’s File menu.'));
  homeKeys = {
    clear: () => { noneOf(); paintPicked(); },
    up: () => { if (upTo) upTo(); },
    menu: at => openMenu(document.getElementById('cmdView'), emptyItems(), null, at),
    // the arrows, Home and End: the one gone to is selected; with Shift the run to it; with Ctrl only gone to
    go: (card, e) => { card.querySelector('.rt-hopen').focus({ preventScroll: true }); card.scrollIntoView({ block: 'nearest' }); if (e.shiftKey) pressRow(keyOf(card), { shiftKey: true }); else if (!e.ctrlKey && !e.metaKey) onlyThis(keyOf(card)); },
    toggle: card => { const k = keyOf(card); setPick(k, !isPicked(k)); pickAnchor = k; paintPicked(); },
    cards: cardsShown,
    // a box dragged over the empty part: what it touches, with what was selected before when Ctrl is held
    box: (r, was) => { noneOf(); for (const k of was) setPick(k, true); for (const c of cardsShown()) { const q = c.getBoundingClientRect(); if (q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top) setPick(keyOf(c), true); } paintPicked(); },
    clip: what => { const c = cmdNow[what]; if (!c) return; if (c.why) toast(c.why[0].toUpperCase() + c.why.slice(1) + '.'); else c.fn(); },
    letGo: () => { if (!clip || !clip.cut) return false; clip = null; paintPicked(); return true; },
    keys: () => [...[...pickedF].map(id => 'f:' + id), ...[...picked].map(id => 'b:' + id)],
    all: () => { if (!order.length && !foldersHere.length) return false; for (const id of order) picked.add(id); if (foldersToo()) for (const f of foldersHere) pickedF.add(f.id); paintPicked(); return true; },
    del: () => { const g = pickedNow(); if (writer && g.benches.length + g.folders.length) { if (!bin) binItems(g.benches, g.folders); else if (purges) purgeItems(g.benches); } },
    rename: card => { const c = card || (picked.size + pickedF.size === 1 ? box.querySelector('.rt-hcard.picked') : null); return !!(c && c.renameHere && c.renameHere()); },
  };
  // the menu of the empty part of the list
  const emptyItems = () => [
    newInto ? ['New folder', 'folder', newInto] : null, can && inPlace ? ['New', 'plus', null, null, { sub: () => newKinds() }] : null, can && inPlace ? ['Upload files…', 'upload', upload] : null, viewing ? viewNote() : null, 'sep',
    ['Paste', 'paste', paste, null, { key: 'Ctrl+V', why: noPaste() }], 'sep', ['Select all', '', () => homeKeys.all(), null, { key: 'Ctrl+A', why: cardsShown().length ? '' : 'there is nothing here' }], 'sep',
    ['Sort by', 'sort', null, null, { sub: sortItems }], ['View', rowsNow ? 'list' : 'grid', null, null, { sub: viewItems }]];
  // (the keyboard stays on the one it was on, when the list is drawn again)
  const wasOn = !narrow && document.activeElement && document.activeElement.closest ? document.activeElement.closest('#homeList .rt-hcard.desk') : null, wasKey = wasOn && keyOf(wasOn);
  const refocus = () => { const c = wasKey && cardsShown().find(x => keyOf(x) === wasKey); if (c) c.querySelector('.rt-hopen').focus({ preventScroll: true }); };
  box.replaceChildren(...out.filter(Boolean)); decorate(); paintPicked(); refocus();
}
/* an app's files, as a page or a note says them: JEKray benches, coatings, optical designs */
const oneOf = id => { const t = (appOf(id).parent ? '' : appOf(id).name + ' ') + thingOf(id); return (/^(?:[aeiou]|RF)/i.test(t) ? 'An ' : 'A ') + t; };
const inApp = id => (appOf(id).parent ? 'the ' : '') + appOf(id).name;
const filesOf = id => (appOf(id).parent || id === 'file' ? '' : appOf(id).name + ' ') + manyOf(thingOf(id));
/* ---------- JEKsuite's home ----------
   What the page is with nothing in its address: a tile for the files and each app, with its designers and the ways to start;
   signed in, the last files changed, of the person's own and their teams', and what is kept in this browser alone. */
const EXAMPLES = { jekray: 'demo=michelson', jekcad: 'demo=lens-mount-plate' };   // (jek/tools/demos)
async function drawStart() {
  const seq = ++homeSeq, start = document.getElementById('homeStart'), out = !account, free = !out && !!proWhy();
  homeKeys = null; closeMenu(); writeAddress();
  { const s = document.getElementById('homeSearch'); s.value = ''; cloudPlace.q = ''; }
  const plans = document.getElementById('homePlans'); plans.textContent = out ? 'Plans and prices' : 'Account and plan'; plans.onclick = () => (out ? showSubscribe() : openAccountMenu());
  const btn = (label, fn, main, id) => h('button', { type: 'button', class: 'rt-btn' + (main ? ' primary' : ''), id: id || null, onclick: fn }, label);
  const files = () => { Object.assign(cloudPlace, { view: 'folder', folder: null, app: null, history: null, q: '' }); fillHome(); };
  const run = (a, hash) => () => { track('cloud', 'app.' + a.id); openApp(a.id, hash); };
  const tile = (cls, icon, name, line, more, acts) => h('section', { class: 'rt-htile ' + cls }, h('h2', null, homeIcon(icon), name), h('p', null, line), ...more.filter(Boolean), h('div', { class: 'rt-actions' }, ...acts));
  const all = appsShown(!out), used = h('p', { class: 'rt-htileuse', id: 'startUse' });
  const tiles = [tile('files', 'folder', 'Files', out ? 'Your work from every app, in folders you can open on any computer. Needs JEKrayPro.' : free ? 'Folders for your work from every app need JEKrayPro. Without it, each app keeps your last work in this browser, and you save it as a file from its File menu.' : 'Your folders and your team\u2019s, from every app.', [out ? null : used],
    [btn(out ? 'Sign in to see your files' : 'Open Files', out ? openAccountMenu : files, !out, out ? 'startSignIn' : 'startFiles')]),
  ...[...all.filter(a => !a.parent && !a.exp), ...all.filter(a => !a.parent && a.exp)].map(a => {
    const subs = all.filter(x => x.parent === a.id);
    return tile(a.id, a.icon, a.name, a.does, [out && a.id === 'jekcad' ? h('p', { class: 'rt-htileuse' }, 'Making a part needs a free account.') : null,
      subs.length ? h('div', { class: 'rt-htilesubs' }, ...subs.map(x => h('button', { type: 'button', class: 'rt-htilesub ' + x.id, title: 'Open the ' + x.name, onclick: run(x) }, homeIcon(x.icon), x.name))) : null],
    [btn('Open', run(a), out && a.id === 'jekray'), out && EXAMPLES[a.id] ? btn('Try an example', run(a, EXAMPLES[a.id])) : btn('New ' + (a.id === 'jekcad' ? 'part' : thingOf(a.id)), () => startNew(a.id))]);
  })];
  const carry = h('div', { id: 'startCarry' }), kept = keptList(keptAlone());
  start.replaceChildren(...[h('h1', null, out ? 'Optics, coatings and CAD in your browser' : 'JEKsuite'), h('p', { class: 'rt-hstartline' }, out ? 'Open any app and try it now. A free account lets you save your work as a file.' : 'Optics, coatings and CAD in your browser.'),
    h('div', { class: 'rt-htiles' }, ...tiles), carry, kept].filter(Boolean));
  if (out) return;
  // the last files, of every workspace: one that cannot be read is left out
  const places = account.workspaces.filter(w => w.kind !== 'institution').slice(0, 8), mine = personalWs();
  const got = (await Promise.all(places.map(w => Promise.all([api('/v1/workspaces/' + w.id + '/benches'), api('/v1/workspaces/' + w.id + '/folders')]).then(([d, f]) => ({ w, d, f: f.folders || [] }), () => null)))).filter(Boolean);
  if (seq !== homeSeq) return;
  const own = got.find(g => mine && g.w.id === mine.id);
  for (const g of got) { trueTools(g.d.benches || [], () => {}); freshPics(g.d.benches || []); }
  if (own && !free && own.d.usage) used.textContent = countOf(own.d.benches.length, 'file') + ' \u00b7 ' + sizeWords(own.d.usage.bytes) + ' of ' + sizeWords(own.d.usage.quota) + ' used';
  if (!got.length) { carry.replaceChildren(h('p', { class: 'rt-hempty' }, 'Your files could not be read just now. '), h('button', { type: 'button', class: 'rt-link', onclick: () => fillHome() }, 'Try again')); return; }
  const last = sortBenches(got.flatMap(g => (g.d.benches || []).filter(b => b.tool !== 'file').map(b => Object.assign({ at: g }, b))), 'changed').slice(0, 4);
  if (!last.length) return;
  carry.replaceChildren(h('div', { class: 'rt-hcarryhead' }, h('h2', null, 'Carry on with'), h('button', { type: 'button', class: 'rt-link', id: 'startRecent', onclick: () => { Object.assign(cloudPlace, { ws: mine ? mine.id : null, view: 'recent', folder: null }); fillHome(); } }, 'All recent files')),
    h('div', { class: 'rt-hcarry' }, ...last.map(b => {
      const a = appOf(b.tool), f = b.folder_id && b.at.f.find(x => x.id === b.folder_id);
      return h('button', { type: 'button', class: 'rt-hcarrycard', 'data-carry': b.id, title: 'Open it in ' + inApp(b.tool), onclick: () => homeOpenBench(b.id, null, b) },
        b.thumb ? h('img', { class: 'thumb', src: API_BASE + b.thumb, alt: '' }) : h('span', { class: 'thumb rt-happpic ' + a.id }, homeIcon(a.icon || 'bench')),
        h('b', null, b.name), h('small', null, docKind(b) + ' \u00b7 ' + changedAgo(b.updated_at)), h('small', null, 'in ' + (f ? f.name : placeName(b.at.w))));
    })));
}
/* the page left to sign in or to pay comes back to the place it was at (the way back has no hash of its own) */
const BACK_KEY = 'jeksuite-back';
export const keepPlace = () => { try { sessionStorage.setItem(BACK_KEY, location.hash); } catch (err) { /* its home, then */ } };
function backToPlace() {
  try {
    const to = sessionStorage.getItem(BACK_KEY); sessionStorage.removeItem(BACK_KEY);
    if (to && !location.hash && /[?&]jek(auth|billing)=/.test(cameWith)) step('replace', location.pathname + location.search + to);
  } catch (err) { /* its home, then */ }
}
const cameWith = location.search;   // (read before the outcome of signing in is taken off the address)
/* ---------- the apps ----------
   Opened from New (its Open group) and the rail, each in its own tab; signed out, under the sign-in panel. */
export function appLinks() {
  return h('div', { class: 'rt-happlinks', 'aria-label': 'Apps' }, h('span', null, 'The apps open without an account:'),
    ...appsShown(!!account).map(a => h('button', { type: 'button', class: 'rt-btn', title: a.line, onclick: () => { track('cloud', 'app.' + a.id); openApp(a.id); } }, 'Open ' + a.name)),
    ...appsShown(!!account).filter(a => a.about).map(a => h('a', { href: a.about, target: '_blank', rel: 'noopener', class: 'rt-link' }, 'About ' + a.name)));
}
/* New's menu: what can be started, a bench in each app first (opening an app is on its page, from the rail) */
/* New: at the end of the list's tools, in the same row as Sort, New folder and Upload files */
const newButton = () => { const b = document.getElementById('homeNew'); b.hidden = false; return b; };
/* what New makes a folder with, where one can be made (fillHome) */
let newInto = null;
export function newMenuItems() { return (newInto && !onPhone() ? [['Folder', 'folder', newInto], 'sep'] : []).concat(newKinds()); }
function newKinds() {
  const shown = new Set(appsShown(!!account).map(a => a.id));
  return NEW_KINDS.filter(k => shown.has(k.app)).map(k => [k.label, k.icon, () => startNew(k.app, k.into), k.sub ? 'rt-hsub' : null]);
}
/* What New starts: a bench in an app, or straight into one of JEKray's designers */
export const NEW_KINDS = [
  { app: 'jekray', into: null, label: 'JEKray bench', icon: 'bench' },
  { app: 'jekoptic', into: null, label: 'Optical design', icon: 'lens', sub: true },
  { app: 'jekfilm', into: null, label: 'Coating', icon: 'coat', sub: true },
  { app: 'jekrf', into: null, label: 'JEKrf bench', icon: 'rf' },
  { app: 'jekrfd', into: null, label: 'RF design', icon: 'lens', sub: true },
  { app: 'jekion', into: null, label: 'JEKion bench', icon: 'ion' },
  { app: 'jekcad', into: null, label: 'JEKcad part studio', icon: 'cube' },
];
/* what a new bench of each app holds: an empty one (JEKfilm's a single MgF2 layer on N-BK7, as the app starts one) */
export function newContent(app, name) {
  if (app === 'jekion') return { format: 'jekion', version: 1, name, electrodes: [], ions: [], detectors: [] };
  if (app === 'jekcad') return { format: 'jekcad', version: 1, name, units: 'mm', variables: [], features: [], rollback: null, parts: {} };
  // a design: a uid of its own (what the benches using it are linked by), its parts made in the Optics designer
  // a JEKrf bench, empty; an RF design, its uid of its own (its parts made in the RF designer)
  if (app === 'jekrf') return { format: 'jekrf', version: 1, name, elements: [], fibres: [] };
  if (app === 'jekrfd') return { format: 'jekrfd', version: 1, name, uid: 'o' + Array.from(crypto.getRandomValues(new Uint8Array(10)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 18), elements: [], fibres: [] };
  if (app === 'jekoptic') return { format: 'jekoptic', version: 1, name, uid: 'o' + Array.from(crypto.getRandomValues(new Uint8Array(10)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 18), elements: [], fibres: [] };
  if (app === 'jekfilm') return { format: 'jekfilm', version: 1, name, spec: { target: 'ar', sub: { glass: 'N-BK7' }, lo: 450, hi: 650, design: 550 }, layers: [{ n: 1.383831, d: 99.362, mat: 'MgF2' }] };
  return { format: 'jekray', version: 1, name, elements: [], fibres: [] };
}
/* A new bench: in the cloud, named and placed (the workspace shown, or another the person can save to), then opened
   in its app (#cloud=<id>, and :lens, :rf or :coat into a designer). Signed out, or with nowhere to save, it starts in
   the app itself, in that browser (#new, #new=lens…). */
export function startNew(app, into) {
  track('cloud', 'new.' + app + (into ? '.' + into : ''));
  const places = newPlaces().filter(w => w.active);
  if (!account || !places.length) { openApp(app, 'new' + (into ? '=' + into : '')); if (account) toast('Started in ' + appOf(app).name + ': saving it to the cloud needs JEKrayPro'); return; }
  let dlg = document.getElementById('spaceNewDialog');
  if (dlg) dlg.remove();
  const kind = NEW_KINDS.find(k => k.app === app && k.into === (into || null)) || NEW_KINDS[0];
  const name = h('input', { type: 'text', id: 'spaceNewName', value: 'Untitled ' + thingOf(app), spellcheck: 'false', maxlength: '120' });
  const ws = cloudPlace.ws, folder = cloudPlace.view === 'folder' ? cloudPlace.folder : null;
  const inFolder = folder && allSeen && allSeen.ws === ws ? folderPath(allSeen.folders, folder).map(f => f.name).join(' › ') : '';
  const where = h('select', { id: 'spaceNewWhere' }, ...places.map(w => h('option', { value: w.id }, placeName(w))));
  where.value = places.some(w => w.id === ws) ? ws : places[0].id;
  const note = h('p', { class: 'rt-subsmall' });
  const sayWhere = () => { const w = places.find(x => x.id === where.value); note.textContent = (w.kind === 'personal' ? 'Yours alone, in My files' : 'Shared with everyone in ' + w.name + ', who can open and edit it as their role allows') + (where.value === ws && inFolder ? ', in the folder “' + inFolder + '”.' : '.') + ' It opens in ' + appOf(app).name + ', where it saves as you work.'; };
  where.addEventListener('change', sayWhere); sayWhere();
  const go = h('button', { class: 'rt-btn primary', type: 'button', id: 'spaceNewMake' }, 'Make it');
  dlg = h('dialog', { class: 'rt-dialog', id: 'spaceNewDialog', 'aria-labelledby': 'spaceNewTitle' },
    h('h2', { id: 'spaceNewTitle' }, 'New ' + kind.label),
    h('div', { class: 'rt-rows' }, h('div', { class: 'rt-f wide' }, h('label', { for: 'spaceNewName' }, 'Name'), name), h('div', { class: 'rt-f wide' }, h('label', { for: 'spaceNewWhere' }, 'In'), where)),
    note, h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => dlg.close() }, 'Cancel'), go));
  document.body.append(dlg);
  name.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go.click(); } });
  go.addEventListener('click', async () => {
    const wsId = where.value, nm = name.value.trim() || 'Untitled ' + thingOf(app), fid = wsId === ws ? folder || null : null;
    go.disabled = true;
    try {
      const content = JSON.stringify(newContent(app, nm));
      const b = await api('/v1/workspaces/' + wsId + '/benches', Object.assign({ method: 'POST' }, jsonBody({ name: nm, folder_id: fid, content })));
      dlg.close();
      openApp(app, 'cloud=' + b.id + (into ? ':' + into : ''));
      Object.assign(cloudPlace, { ws: wsId, flash: b.id });
      fillHome();
    } catch (err) {
      go.disabled = false;
      toast('“' + nm + '” was not made: ' + whyNot(err), true, null, 7000);
    }
  });
  dlg.showModal(); name.select();
}

/* Signed out: what the hub is, the ways in, and the apps (which need no account to use) */
export let wentOut = false;              // signed out while the page was open, unasked
function signedOutView() {
  const rail = document.getElementById('homeRail'), box = document.getElementById('homeList');
  { const s = document.getElementById('homeSearch'); s.disabled = true; s.value = ''; s.title = 'Sign in to search your files'; }
  document.getElementById('homeDetails').hidden = true;
  document.getElementById('homeCrumbs').replaceChildren('Files');
  arrange(); newInto = null; upTo = null; upWhy = 'Sign in first';
  if (onPhone()) document.getElementById('homeTools').replaceChildren(newButton()); else newButton();
  { const why = 'sign in, top right'; setCommands({ cmdUpload: { why }, cmdCut: { why }, cmdCopy: { why }, cmdPaste: { why }, cmdRename: { why }, cmdDelete: { why }, cmdSort: { why }, cmdView: { why } }); sayStrip('', null, accountKnown ? 'Signed out' : '', true); sayNav(); }
  document.getElementById('homeNote').hidden = true;
  fillRail([...(onPhone() ? [h('h2', null, 'Apps'), ...appsShown(false).map(a => h('button', { type: 'button', onclick: () => { track('cloud', 'app.' + a.id); openApp(a.id); }, title: a.line, class: 'rt-happbtn ' + a.id + (a.parent ? ' rt-hsub' : '') }, homeIcon(a.icon), h('span', null, a.name)))] : [])]);
  homeKeys = null; clip = null; picked.clear(); pickedF.clear(); drawnPlace = null; drawnFrom = ''; sayOff(null);
  box.classList.remove('rows', 'tbl', 'picking');
  box.replaceChildren(
    h('div', { class: 'rt-hsignin' },
      h('h2', null, wentOut ? 'You have been signed out' : accountAway() ? 'Your files cannot be shown just now' : 'Sign in to see your files'),
      // (nobody is signed out for sure: io/account.js asks again, and the files come once it is answered)
      !wentOut && accountAway() ? h('p', { id: 'homeAway' }, 'The JEK service cannot be reached. It is tried again by itself, and your files are shown as soon as it answers.') : null,
      wentOut ? h('p', { id: 'homeWentOut' }, 'Your files are still in the cloud: sign in again to see them.' + (keptAlone().length ? ' Work that is not there yet is kept in this browser, below.' : '')) : null,
      wentOut || accountAway() ? null : h('p', null, 'JEKsuite holds every file you keep in the cloud, from every JEK app, in your workspace and your teams’: open any of them in its app, see its history, make copies, compare versions and bring changes together, and manage your account, plan and teams. One account signs you in to every app.'),
      h('div', { class: 'rt-actions', style: 'justify-content:flex-start' }, h('button', { type: 'button', class: 'rt-btn primary', id: 'homeSignIn', onclick: openAccountMenu }, wentOut ? 'Sign in again' : 'Sign in or create an account'),
        h('button', { type: 'button', class: 'rt-btn', onclick: () => showSubscribe() }, 'JEKrayPro: plans and prices')),
      homePriceLine()),
    keptList(keptAlone()) || '',
    appLinks());
}
/* JEKrayPro's price, signed out: the monthly and yearly Pro prices as the API (Stripe) has them, the same the plans
   dialog shows; left hidden when they cannot be had, so a price is never shown that is not the one charged */
function homePriceLine() {
  const line = h('p', { class: 'rt-hprice', id: 'homePrice', hidden: '' });
  const gbp = (p) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: (p.currency || 'gbp').toUpperCase(), minimumFractionDigits: p.amount % 100 ? 2 : 0 }).format(p.amount / 100);
  api('/v1/billing/prices').then((prices) => {
    const m = prices && prices.pro_monthly, y = prices && prices.pro_yearly;
    if (!m || !y) return;
    line.replaceChildren(h('b', null, 'JEKrayPro'), ': ' + gbp(m) + ' a month or ' + gbp(y) + ' a year, the founding-member price during the open beta, kept for as long as you stay subscribed. Prices include VAT where it applies.');
    line.hidden = false;
  }, () => { /* not shown */ });
  return line;
}

/* where an arrow key goes from one card: left and right to the one before and after, up and down to the nearest in
   the row above or below, Home and End to the first and last; from nowhere, to the first */
function arrowTo(list, from, key) {
  if (!list.length) return null;
  const i = list.indexOf(from);
  if (i < 0) return list[0];
  if (key === 'Home') return list[0];
  if (key === 'End') return list[list.length - 1];
  if (key === 'ArrowLeft') return list[i - 1] || null;
  if (key === 'ArrowRight') return list[i + 1] || null;
  const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const [x, y] = mid(from), down = key === 'ArrowDown';
  let best = null, score = Infinity;
  for (const el of list) {
    const [ex, ey] = mid(el), dy = down ? ey - y : y - ey;
    if (dy < 4) continue;
    const sc = dy * 4 + Math.abs(ex - x);
    if (sc < score) { score = sc; best = el; }
  }
  return best;
}

/* the list's keys in a window wider than a phone's, as a computer's own folders have them */
let typed = '', typedAt = 0;
function deskKeys(e) {
  const at = document.activeElement, card = at && at.closest ? at.closest('#homeList .rt-hcard') : null, inList = card || !at || at === document.body || at.id === 'homeMain', mod = e.ctrlKey || e.metaKey, n = picked.size + pickedF.size;
  const done = () => e.preventDefault();
  if (e.key === 'Escape') { if (!homeKeys.letGo() && n) homeKeys.clear(); }
  else if (mod && !e.shiftKey && !e.altKey && /^[xcv]$/i.test(e.key)) { if (/[xc]/i.test(e.key) && String(document.getSelection())) return; done(); homeKeys.clip({ x: 'cmdCut', c: 'cmdCopy', v: 'cmdPaste' }[e.key.toLowerCase()]); }
  else if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'a') { if (homeKeys.all()) done(); }
  else if (e.key === 'Delete' && n) homeKeys.del();
  else if (e.key === 'F2') { if (homeKeys.rename(card)) done(); }
  else if ((e.key === 'Backspace' && !mod && !e.altKey) || (e.key === 'ArrowUp' && e.altKey)) { done(); homeKeys.up(); }
  else if (!inList || e.altKey) return;
  else if (/^(Arrow(Up|Down|Left|Right)|Home|End)$/.test(e.key)) {
    const all = homeKeys.cards(), to = arrowTo(all.map(c => c.querySelector('.rt-hopen')), card && card.querySelector('.rt-hopen'), e.key);
    if (to) { done(); homeKeys.go(to.closest('.rt-hcard'), e); }
  } else if (e.key === ' ' && card && at.matches('.rt-hopen') && Date.now() - typedAt > 900) { done(); homeKeys.toggle(card); }
  else if (e.key.length === 1 && !mod) {
    // a name typed: the next one that begins with it (one letter again and again goes through those)
    const now = Date.now(), again = now - typedAt < 900; typed = (again ? typed : '') + e.key.toLowerCase(); typedAt = now;
    const all = homeKeys.cards(), same = /^(.)\1*$/.test(typed), i = all.indexOf(card), from = same ? i + 1 : Math.max(0, i), key = same ? typed[0] : typed;
    const to = [...all.slice(from), ...all.slice(0, from)].find(c => c.querySelector('.rt-hname').textContent.toLowerCase().startsWith(key));
    done(); if (to) homeKeys.go(to, {});
  }
}
/* the empty part of the list: a click there lets go, a box dragged there selects, the right button has a menu of its own */
function wireEmpty() {
  const main = document.getElementById('homeMain'), empty = e => homeKeys && !onPhone() && !e.target.closest('.rt-hcard, button, a, input, select, .rt-hkept, .rt-happhead, .rt-cloudnote, .rt-hsaid, .rt-hbinnote, .rt-hth');
  main.addEventListener('contextmenu', e => { if (!empty(e)) return; e.preventDefault(); homeKeys.clear(); homeKeys.menu({ x: e.clientX, y: e.clientY }); });
  main.addEventListener('pointerdown', e => {
    if (e.button || e.pointerType === 'touch' || !empty(e) || e.offsetX > main.clientWidth && e.target === main) return;
    const was = e.ctrlKey || e.metaKey ? homeKeys.keys() : [], x0 = e.clientX, y0 = e.clientY + main.scrollTop;
    let mark = null;
    const move = m => {
      const x = m.clientX, y = m.clientY, y1 = y0 - main.scrollTop;
      if (!mark && Math.hypot(x - x0, y - y1) < 5) return;
      const f = main.getBoundingClientRect(), r = { left: Math.max(f.left, Math.min(x, x0)), right: Math.min(f.right, Math.max(x, x0)), top: Math.min(y, y1), bottom: Math.max(y, y1) };
      if (!mark) { mark = h('div', { class: 'rt-hband' }); document.getElementById('home').append(mark); }
      if (y > f.bottom - 20) main.scrollTop += 12; else if (y < f.top + 20) main.scrollTop -= 12;
      const t = Math.max(r.top, f.top), b = Math.min(r.bottom, f.bottom);
      Object.assign(mark.style, { left: r.left + 'px', top: t + 'px', width: r.right - r.left + 'px', height: Math.max(0, b - t) + 'px' });
      homeKeys.box(r, was);
    };
    const end = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); if (mark) mark.remove(); else if (!was.length && homeKeys) homeKeys.clear(); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    e.preventDefault();
  });
}
/* ---------- the page's wiring for this module: done once, from boot.js ---------- */
export function wireHome() {
  try { Object.assign(homeView, JSON.parse(localStorage.getItem(HOME_KEY)) || {}); } catch (err) { /* defaults */ }
  delete homeView.app;                         // (an older filter by app, kept in the view: the chips over a list are for this visit)
  if (!Array.isArray(homeView.open)) homeView.open = [];
  if (!homeView.roots || typeof homeView.roots !== 'object') homeView.roots = {};
  // the place in the address: as the page opens, on Back and Forward, and when an app sends this tab somewhere (#parts, an
  // older page's Manage My parts, is the top, where the My parts folder is now)
  wireNav(); wireCommands(); wireEmpty();
  backToPlace();
  readAddress();
  for (const ev of ['popstate', 'hashchange']) window.addEventListener(ev, () => { closeMenu(); if (ev === 'popstate') readStep(); if (railStep()) return; if (readAddress()) { fillHome(); document.getElementById('homeMain').scrollTop = 0; } });
  // (a double-click on a folder: its second click is not for what has come up in its place)
  for (const ev of ['click', 'dblclick']) document.getElementById('homeList').addEventListener(ev, e => { if (sameClick(e)) { e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('pointerdown', e => { const m = document.querySelector('.rt-hmenu'); if (m && !m.contains(e.target) && !e.target.closest('[aria-expanded="true"]')) closeMenu(); }, true);
  // files dragged in from this computer: kept in the folder they are dropped on (a folder's card, or the one shown)
  const homeList = document.getElementById('homeList'), outside = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files') && !dragItems;
  const inFolder = () => account && cloudPlace.view === 'folder' && !cloudPlace.q && !cloudPlace.app;
  homeList.addEventListener('dragover', e => { if (!outside(e) || !inFolder()) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; homeList.classList.add('drop');
    for (const c of homeList.querySelectorAll('.rt-hcard.folder.drop')) c.classList.remove('drop'); const c = e.target.closest('.rt-hcard.folder'); if (c) c.classList.add('drop'); });
  homeList.addEventListener('dragleave', e => { if (!homeList.contains(e.relatedTarget)) { homeList.classList.remove('drop'); for (const c of homeList.querySelectorAll('.drop')) c.classList.remove('drop'); } });
  homeList.addEventListener('drop', e => {
    homeList.classList.remove('drop');
    if (!outside(e) || !inFolder()) return;
    e.preventDefault();
    const c = e.target.closest('.rt-hcard.folder'); if (c) c.classList.remove('drop');
    homeUpload(cloudPlace.ws, c ? c.dataset.folder : cloudPlace.folder, e.dataTransfer.files);
  });
  document.getElementById('diffClose').addEventListener('click', () => document.getElementById('diffDialog').close());
  document.getElementById('mergeCancel').addEventListener('click', () => document.getElementById('mergeDialog').close());
  wireSwitcher(() => (cloudPlace.view === 'home' ? 'home' : 'files'), { signedIn: () => !!account, place: id => {
    if (id !== 'home' && id !== 'files') return false;
    closeRail(); Object.assign(cloudPlace, { view: id === 'home' ? 'home' : 'folder', folder: null, app: null, history: null, q: '' }); document.getElementById('homeSearch').value = ''; fillHome();
    return true;
  } });
  // dark or light, from the bar (System is with them in the account menu)
  wireRail();
  const themeBtn = document.getElementById('homeTheme');
  themeBtn.append(iconNode('theme'));
  themeBtn.addEventListener('click', () => setSpaceTheme(document.documentElement.dataset.rtTheme === 'dark' ? 'light' : 'dark'));
  // New: an app to open, or a bench to start in one (in the workspace and folder shown)
  const newBtn = document.getElementById('homeNew');
  newBtn.prepend(iconNode('plus'), ' ');
  newBtn.addEventListener('click', () => openMenu(newBtn, newMenuItems()));
  const search = document.getElementById('homeSearch');
  let searchT = null;
  search.addEventListener('input', () => {
    clearTimeout(searchT);
    searchT = setTimeout(() => { Object.assign(cloudPlace, { q: search.value.trim(), history: null }); if (['history', 'kind', 'home'].includes(cloudPlace.view)) cloudPlace.view = 'folder'; fillHome(); document.getElementById('homeMain').scrollTop = 0; }, 250);
  });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('.rt-hmenu') && !document.querySelector('dialog[open]')) closeMenu(); });
  // the list's keys: Escape lets go of what is picked, Ctrl+A picks every bench shown, Delete bins the picked, F2
  // renames the bench or folder the keyboard is on (or the one bench picked)
  window.addEventListener('keydown', e => {
    if (!homeKeys || document.querySelector('dialog[open]') || document.querySelector('.rt-hmenu')) return;
    const t = e.target, typing = t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') && t.type !== 'checkbox';
    if (typing) return;
    if (!onPhone()) { deskKeys(e); return; }
    if (e.key === 'Escape' && picked.size + pickedF.size) homeKeys.clear();
    else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'a') { if (homeKeys.all()) e.preventDefault(); }
    else if (e.key === 'Delete' && picked.size + pickedF.size) homeKeys.del();
    else if (/^(Arrow(Up|Down|Left|Right)|Home|End)$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // the arrows go from card to card (row to row in the table), from a card or from nowhere in particular
      const at = document.activeElement, cur = at && at.closest ? at.closest('#homeList .rt-hcard') : null;
      if (!cur && at && at !== document.body) return;
      const to = arrowTo([...document.querySelectorAll('#homeList .rt-hcard > button.rt-hopen')].filter(x => x.offsetParent), cur ? cur.querySelector('button.rt-hopen') : null, e.key);
      if (to) { e.preventDefault(); to.focus(); to.scrollIntoView({ block: 'nearest' }); }
    }
    else if (e.key === 'F2') { const c = document.activeElement && document.activeElement.closest ? document.activeElement.closest('.rt-hcard') : null; if (homeKeys.rename(c)) e.preventDefault(); }
  });
  document.getElementById('home').addEventListener('scroll', e => { if (!e.target.closest || !e.target.closest('.rt-hmenu')) closeMenu(); }, true);
  window.addEventListener('resize', closeMenu);
  // back in the hub from an app: what changed there shows
  document.addEventListener('visibilitychange', homeQuiet);
  window.addEventListener('focus', homeQuiet);
  window.addEventListener('online', homeQuiet);
  // (an app in another tab keeping its work: what is said of it here follows)
  const keptKeys = new Set([...Object.values(KEPT_KEYS).flat(), ...Object.values(EARLIER_KEYS)]);
  window.addEventListener('storage', e => { if (keptKeys.has(e.key) || e.key && e.key.includes(':unsent:')) homeQuiet(); });
  for (const [ev, on] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false], ['dragend', false]]) window.addEventListener(ev, () => { pressed = on; }, true);
  // (leaving while files are being moved would leave the rest where they are: the browser asks)
  window.addEventListener('beforeunload', e => { if (jobsOn) { e.preventDefault(); e.returnValue = ''; } });
  // (its picture comes a moment after the page it is open in is left: io/cloud-save.js)
  if (typeof BroadcastChannel === 'function') try { new BroadcastChannel('jek-cloud').onmessage = e => { if (e.data && e.data.picture && account && document.visibilityState === 'visible' && !document.querySelector('dialog[open]')) fillHome(); }; } catch (err) { /* as it is next looked at */ }
}

/* ---------- the account, in the hub ----------
   The account is the apps' own (shared/io/account.js): its menu here is a pop-up made as it opens from the
   rows it gives, with the theme in it (the hub has no View menu), and the plans for someone signed out */
export function openAccountMenu() {
  const btn = document.getElementById('btnAcct');
  if (menuOpenFor() && menuOpenFor().btn === btn) { closeMenu(); return; }
  openMenu(btn, accountMenuRows(), 'rt-acctmenu');
  if (menuOpenFor()) menuIcons(menuOpenFor().el);
}
export function spaceAccountExtra(signedIn) {
  const cur = spaceTheme(), theme = h('div', { class: 'rt-hthemes', role: 'group', 'aria-label': 'Theme' }, h('span', null, 'Theme'),
    ...[['dark', 'Dark'], ['light', 'Light'], ['system', 'System']].map(([v, t]) => h('button', { type: 'button', class: 'rt-btn', 'aria-pressed': String(cur === v), onclick: () => { setSpaceTheme(v); closeMenu(); } }, t)));
  const plans = h('button', { type: 'button', role: 'menuitem', 'data-icon': 'star', onclick: () => { closeMenu(); showSubscribe(); } }, 'JEKrayPro: plans and prices\u2026');
  const expItem = h('button', { type: 'button', role: 'menuitem', 'data-icon': 'flask', id: 'homeExp', onclick: () => { closeMenu(); showExperimental(); } }, 'Experimental features\u2026', expRead().on ? h('span', { class: 'rt-dot exp' }) : null);
  return signedIn ? [expItem, theme] : [plans, expItem, theme];
}

/* ---------- Experimental features, for every app ----------
   The one place every app's are switched on and off (core/exp-list.js keeps them in this browser, and each app
   follows the store as it changes): the window is the apps' own too (shared/ui/exp-window.js), here listing
   everything. For a signed-in account (a free one is enough), as they always were. */
export function showExperimental() {
  expWindow({ id: 'homeExp', signedIn: !!account, toast, changed: S => { expWrite(S.on, S.picks); track('experimental', S.on ? 'on' : 'off'); fillHome(); } });
}
