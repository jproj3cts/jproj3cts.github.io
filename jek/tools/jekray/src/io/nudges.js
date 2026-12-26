import { cloud } from '../core/constants.js';
import { phoneSheet } from '../ui/panel.js';
import { h } from '../../../shared/ui/dom.js';
import { saveFile, toast } from '../ui/actions.js';
import { cloudLink, cloudMenuShown, cloudPush, saver } from './cloud.js';
import { menuIcons } from './packs.js';
import { autosaveNow, scheduleSave } from './autosave.js';
import { goal, track } from '../../../shared/io/usage.js';
import { leftDue, nudgeCapOk, offerDue, quietNow, returnDue } from '../core/nudge.js';
import { V, extraSel, project, selectedId } from '../state/project.js';
import { getEl } from '../state/elements.js';
import { onTab } from '../state/tabs.js';
import { halfSize, sx, sy } from '../ui/render.js';
import { V3D } from '../ui/view3d.js';
import { hooks } from '../core/hooks.js';
import { drag } from '../ui/pointer.js';
import {
  FREE_GIVES, UNI_LINE, account, accountKnown, accountsOn, showEmailSignIn, showSubscribe, signIn, signInRow
} from '../../../shared/io/account.js';
import { EMBED } from '../../../shared/core/runtime.js';
import { keepHere } from '../../../shared/ui/pro.js';

/* ==========================================================================
   JEKray's own sign-in prompts, on the bench; the account itself is io/account.js, shared with JEKion and JEKsuite,
   whose hooks JEKray installs here (wireNudges): its work kept before the page leaves to sign in or pay, its cloud
   bench sent up once the account or a plan is there, the account menu put in the bar's menu.
   ========================================================================== */
/* ---------- Sign-in, offered where it helps ----------
   Signed out, at the moments an account would have helped. Each says first what a free account gives, then
   JEKrayPro, then the university line. Share asks in a dialog, as a short link is kept with an account and it cannot
   go on without one; so does an export (ui/pro.js accountGate), as exporting needs an account. Save has already saved the
   file, so it only offers, in a note. A bench restored on a later visit, and a shared bench kept, offer the file and
   an account. One cap for the notes and the share dialog: once a week (core/nudge.js), which the export dialog
   counts against but is not held back by. Each is counted as 'prompt' <where>.<answer>: shown, the way in chosen, file, no. */
const NUDGE_KEY = 'jek-nudge-save';
const nudgeAllowed = () => { try { return nudgeCapOk(localStorage.getItem(NUDGE_KEY), Date.now()); } catch (err) { return false; } };
const nudgeTaken = () => { try { localStorage.setItem(NUDGE_KEY, String(Date.now())); } catch (err) { /* may show again: fine */ } };
const freeLead = (lead, more) => h('p', null, h('b', null, lead), ' ' + FREE_GIVES + (more ? ' ' + more : ''));
const uniNote = () => h('p', { class: 'note rt-uni' }, UNI_LINE);
function promptDialog(id) {
  let dlg = document.getElementById(id);
  if (!dlg) { dlg = h('dialog', { class: 'rt-dialog', id, 'aria-labelledby': id + 'Title' }); document.body.append(dlg); }
  return dlg;
}
export function shareSignIn() {
  track('prompt', 'share.shown');
  nudgeTaken();
  const dlg = promptDialog('shareSignIn'), close = () => dlg.close();
  dlg.replaceChildren(h('h2', { id: 'shareSignInTitle' }, 'Share this bench as a link'),
    h('p', null, 'A short link opens this bench as it is now, for anyone, with your panels open and its sweeps ready to play.'),
    freeLead('Create a free account or sign in.', 'It keeps three share links at a time; JEKrayPro keeps any number, and saves your benches to the cloud as you work. Your bench stays here while you sign in.'),
    uniNote(),
    h('div', { class: 'rt-actions rt-signrow' }, ...signInRow('share', close)),
    h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => { track('prompt', 'share.no'); close(); } }, 'Not now')));
  dlg.showModal();
}
/* an export, or the .jekray file, asked for signed out: what is needed and the ways in */
export function exportSignIn(what) {
  track('prompt', 'export.shown');
  nudgeTaken();
  const dlg = promptDialog('exportSignIn'), close = () => dlg.close();
  dlg.replaceChildren(h('h2', { id: 'exportSignInTitle' }, /^keep/.test(what) ? 'Keeping your work needs a free account' : /^save the bench/.test(what) ? 'Saving the file needs a free account' : /^(export|save a picture|save plots|save a plot|make a part pack)/.test(what) ? 'Exporting needs a free account' : 'A free account is needed'),
    h('p', null, 'Sign in to ' + what + '. The bench is kept in this browser meanwhile.'),
    freeLead('Create a free account or sign in.', 'Your bench stays here while you sign in.'),
    uniNote(),
    h('div', { class: 'rt-actions rt-signrow' }, ...signInRow('export', close)),
    h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => { track('prompt', 'export.no'); close(); } }, 'Not now')));
  dlg.showModal();
}
/* something that needs more than being signed out, asked for signed out: a JEKrayPro feature (the optimiser, scripts,
   the cloud, My parts…) or the experimental features (a free account is enough). In place of a toast and the account
   menu, what it needs and the ways in, as for an export; counted as 'prompt' pro.<answer>, acct.<answer> (an account is enough: My benches) or exp.<answer>. */
export function gateSignIn(kind, what) {
  if (!accountsOn()) { toast('Accounts are not available here', true); return; }
  const exp = kind === 'exp', acct = kind === 'acct', where = exp ? 'exp' : acct ? 'acct' : 'pro';
  track('prompt', where + '.shown');
  nudgeTaken();
  const dlg = promptDialog('gateSignIn'), close = () => dlg.close();
  dlg.replaceChildren(h('h2', { id: 'gateSignInTitle' }, exp ? 'Experimental features need a free account' : acct ? 'Sign in first' : 'This needs JEKrayPro'),
    h('p', null, exp ? 'Sign in to try the experimental features: a free account is enough.'
      : acct ? 'Sign in to ' + (what || 'use that') + ': a free account is enough.'
      : (what ? 'To ' + what + ', JEKrayPro is needed' : 'That is part of JEKrayPro') + '. A free account does not include it. Choose a plan and pay, and your account is made from the address you pay with.'),
    exp || acct ? freeLead('Create a free account or sign in.', 'Your bench stays here while you sign in.')
      : h('p', null, h('b', null, 'Already have JEKrayPro?'), ' Sign in: your own plan, a team’s or your university’s comes with your account. Your bench stays here meanwhile.'),
    uniNote(),
    h('div', { class: 'rt-actions rt-signrow' }, ...signInRow(where, close)),
    h('div', { class: 'rt-actions' },
      exp || acct ? null : h('button', { class: 'rt-btn primary', type: 'button', onclick: () => { track('prompt', 'pro.plans'); close(); showSubscribe(); } }, 'See plans and prices'),
      h('button', { class: 'rt-btn', type: 'button', onclick: () => { track('prompt', where + '.no'); close(); } }, 'Not now')));
  dlg.showModal();
}
/* a note on the bench, in the welcome note's style, with its × in the corner (counted as Not now) */
function nudgeCard(id, where, title, body, acts) {
  const card = h('div', { class: 'rt-welcome rt-nudge', id, role: 'status' });
  const close = () => card.remove(), no = () => { track('prompt', where + '.no'); close(); };
  card.append(h('button', { class: 'rt-wx', type: 'button', title: 'Close', 'aria-label': 'Close this note', onclick: no }, '\u00d7'),
    h('h3', null, title), ...body,
    h('div', { class: 'rt-actions' }, ...signInRow(where, close), ...acts(close),
      h('button', { class: 'rt-btn', type: 'button', onclick: no }, 'Not now')));
  track('prompt', where + '.shown');
  document.getElementById('stage').append(card);
}
const nudgeUp = () => ['saveNudge', 'returnNudge', 'workNudge', 'welcome', 'coach'].some(id => document.getElementById(id));
export function saveNudge() {
  if (!accountsOn() || account !== null || !accountKnown || nudgeUp() || !nudgeAllowed()) return;     // signed out, once that is known
  nudgeTaken();
  nudgeCard('saveNudge', 'save', 'Saved to your downloads', [h('p', null, 'That file keeps the bench on this computer.'),
    freeLead('Create a free account or sign in.', 'With JEKrayPro your benches also save to the cloud as you work, with their history, and open on any computer.'), uniNote()], () => []);
}
/* a bench restored from this browser on a later visit, signed out: kept here alone, so a file or an account.
   again: this session had the page open before (a reload); arrived: the address the visit came by */
export function returnNudge(again, arrived) {
  let last = 0, invite = false;
  try { last = localStorage.getItem(NUDGE_KEY); invite = !!sessionStorage.getItem('jekinvite'); } catch (err) { return; }
  if (!returnDue({ on: accountsOn(), restored: true, again, signedOut: account === null && accountKnown, parts: project ? project.elements.length : 0,
    busy: invite || nudgeUp() || !!document.querySelector('dialog[open]'), arrived, last, now: Date.now() })) return;
  nudgeTaken();
  nudgeCard('returnNudge', 'return', 'Restored from this browser only', [
    h('p', null, 'This bench is kept in this browser alone: clearing its data loses it, and your other devices do not have it.'),
    freeLead('Create a free account to save it as a file.', 'With JEKrayPro, or a university licence, your benches save to the cloud and open anywhere.'), uniNote()],
  () => []);
}
/* ---------- A free account offered in a note ----------
   The first-visit welcome note (where 'welcome') offers a free account, one click each way, to anyone signed out: a
   first visit may only look, and never edit enough to be asked after its work. Its place is kept empty until the
   account is known, which may be after the note is up. Counted as 'prompt' <where>.<answer>. */
let offerWaits = null;                       // { box, where }: an offer whose account is still being looked up
export function accountOffer(where) {
  if (!accountsOn()) return null;
  offerWaits = { box: h('div', { class: 'rt-landacct', hidden: '' }), where };
  const box = offerWaits.box;
  offerShown();
  return box;
}
function offerShown() {
  if (!offerWaits || !offerDue({ on: accountsOn(), known: accountKnown, signedIn: !!account })) return;
  const { box, where } = offerWaits;
  offerWaits = null;
  if (box.parentNode && !box.isConnected) return;        // its note was closed before the answer came
  track('prompt', where + '.shown');
  box.hidden = false;
  box.append(
    h('p', null, h('b', null, 'Free account, one click:'), ' save files, export images, part packs and the experimental features. Your bench stays as it is.'),
    h('div', { class: 'rt-actions' }, ...signInRow(where, () => {})));
}
/* ---------- A bench worked on, then another opened over it, signed out ----------
   Nothing is asked of someone while they build. Save, an export and the rest ask when they are pressed (exportSignIn).
   Opening a file, an example or a link over a bench with changes not saved shows one note, once a session: that bench is
   kept in this browser, and a free account saves it as a file (core/nudge.js leftDue). Leaving the page shows nothing: a
   page has no card of its own to show then. Counted as 'prompt' work.<answer>, and against where the visit came from:
   the first edit ('goal' edit), the note shown (ask) and a way in chosen (ask-yes). */
const WORK_KEY = 'jek-work-ask';             // in this tab's store: 'shown' once asked, 'signin' while signing in from it
const WORK_AGAIN = 500;                       // looked at again so long after, while something else is up
const work = { n: 0, timer: 0, left: null };  // left: the bench left { parts, unsaved, kept, t0, changed }
const workState = () => { try { return sessionStorage.getItem(WORK_KEY) || ''; } catch (err) { return 'shown'; } };
const setWork = v => { try { if (v) sessionStorage.setItem(WORK_KEY, v); else sessionStorage.removeItem(WORK_KEY); } catch (err) { /* asked again next visit: fine */ } };
// on a phone, the settings sheet over the bench's lower half, where the note would go
const sheetUp = () => phoneSheet() && document.getElementById('panel').style.display !== 'none';
/* What is held down */
const hand = new Set();
function watchHand() {
  const on = (types, f) => { for (const t of types) window.addEventListener(t, f, { capture: true, passive: true }); };
  on(['pointerdown'], e => hand.add(e.pointerId));
  on(['pointerup', 'pointercancel'], e => hand.delete(e.pointerId));
  // (a part dragged off the palette is the browser's own drag, which ends the pointer's)
  on(['dragstart'], () => hand.add('drag'));
  on(['dragend', 'drop'], () => hand.delete('drag'));
  window.addEventListener('blur', () => hand.clear());
}
const shownAny = sel => [...document.querySelectorAll(sel)].some(e => e.getClientRects().length > 0);
function listOpen() {
  if (document.querySelector('dialog[open]') || shownAny('.rt-menu, .rt-picker, [role="menu"], [role="listbox"]')) return true;
  try { return !!document.querySelector('select:open'); } catch (err) { return false; }                // (a browser without :open)
}
const typing = () => { const a = document.activeElement; return !!a && (a.tagName === 'TEXTAREA' || a.isContentEditable || a.tagName === 'INPUT' && !/^(checkbox|radio|range|button|color|file)$/.test(a.type)); };
/* a selected part under a note put at R (its rectangle on the page) */
function underNote(R) {
  const S = document.getElementById('stage').getBoundingClientRect(), in3d = V3D.active();
  return [selectedId, ...extraSel].map(getEl).some(el => {
    if (!el || !onTab(el)) return false;
    const q = in3d ? V3D.api.screenOf(el.name) : { x: sx(el.x), y: sy(el.y) };
    if (!q) return false;
    const x = S.left + q.x, y = S.top + q.y, r = (in3d ? 40 : halfSize(el) * V().scale) + 12;
    return x + r > R.left && x - r < R.right && y + r > R.top && y - r < R.bottom;
  });
}
const quiet = R => quietNow({ held: !!drag || hand.size > 0, open: listOpen(), typing: typing(), under: !!R && underNote(R) });
/* an edit of the bench (tabs.js checkpoint): counted. Building has begun, so a note still waiting is let go of */
export function benchEdited() {
  if (!work.n++) goal('edit');
  if (work.left) work.left.changed = true;
}
/* another bench has taken the place of one with changes not saved (io/open.js): parts, how many it had */
export function workLeft(parts) {
  work.left = { parts, unsaved: true, kept: keepHere(), t0: Date.now(), changed: false };
  clearTimeout(work.timer);
  work.timer = setTimeout(workNudge, WORK_AGAIN);
}
function workNudge() {
  work.timer = 0;
  const L = work.left, notes = ['welcome'].map(id => document.getElementById(id)).filter(Boolean);
  // not over a dialog, a tour or another prompt: looked at again shortly (the welcome note gives way)
  const due = leftDue({ ...L, on: accountsOn(), signedOut: account === null && accountKnown, asked: !!workState(), since: Date.now() - L.t0,
    busy: !quiet() || ['saveNudge', 'returnNudge', 'coach'].some(id => document.getElementById(id)) || sheetUp() });
  if (due === 'later') { work.timer = setTimeout(workNudge, WORK_AGAIN); return; }
  work.left = due ? L : null;
  if (due !== 'now') return;
  const card = h('div', { class: 'rt-welcome rt-nudge', id: 'workNudge', role: 'status' });
  const close = () => card.remove(), no = () => { track('prompt', 'work.no'); close(); };
  const yes = (p, fn) => () => { track('prompt', 'work.' + p); goal('ask-yes'); setWork('signin'); close(); fn(); };
  card.append(h('button', { class: 'rt-wx', type: 'button', title: 'Close', 'aria-label': 'Close this note', onclick: no }, '\u00d7'),
    h('h3', null, 'Save the bench you had as a file?'),
    h('p', null, 'It is kept in this browser: File \u203a Versions kept in this browser.'),
    h('p', null, 'With a free account you can open it from there and save it as a file. What is on the bench now stays as it is while you sign in.'),
    uniNote(),
    h('div', { class: 'rt-actions' },
      h('button', { class: 'rt-btn primary', type: 'button', onclick: yes('google', () => signIn('google')) }, 'Continue with Google'),
      h('button', { class: 'rt-btn', type: 'button', onclick: yes('microsoft', () => signIn('microsoft')) }, 'Microsoft'),
      h('button', { class: 'rt-btn', type: 'button', onclick: yes('email', () => showEmailSignIn(false)) }, 'Email'),
      h('button', { class: 'rt-btn', type: 'button', onclick: no }, 'Not now')));
  // (put there out of sight first: not over a part that is selected, which waits as something else up does)
  card.style.visibility = 'hidden';
  document.getElementById('stage').append(card);
  if (!quiet(card.getBoundingClientRect())) { card.remove(); work.timer = setTimeout(workNudge, WORK_AGAIN); return; }
  card.style.visibility = '';
  for (const n of notes) n.remove();
  work.left = null; setWork('shown'); nudgeTaken(); goal('ask'); track('prompt', 'work.shown');
}
/* back from a sign-in begun at that note: where the bench they had is, to be saved */
function workSignedIn() {
  if (workState() !== 'signin' || !accountKnown) return;
  setWork('shown');
  if (!account) return;                               // cancelled, or it failed: nothing more
  setTimeout(() => toast('Signed in. The bench you had is in File \u203a Versions kept in this browser: open it there and press Save.'), 900);
}
/* Save a copy, from a shared bench's bar, without a plan to save it to the cloud: signed out, an account and the
   file; signed in on the free plan, the file, and where cloud saving comes from */
export function sharedCopyPrompt() {
  track('prompt', 'shared.shown');
  const dlg = promptDialog('sharedCopy'), close = () => dlg.close();
  const file = (primary) => h('button', { class: 'rt-btn' + (primary ? ' primary' : ''), type: 'button', onclick: () => { track('prompt', 'shared.file'); close(); saveFile(); } }, 'Save as a file');
  const no = h('button', { class: 'rt-btn', type: 'button', onclick: () => { track('prompt', 'shared.no'); close(); } }, 'Not now');
  const cloudLine = 'Saving to the cloud comes with JEKrayPro or a university licence: the copy is then yours in My benches, on any computer.';
  dlg.replaceChildren(h('h2', { id: 'sharedCopyTitle' }, 'Save a copy of this bench'), ...(account
    ? [h('p', null, cloudLine + ' For now, save it as a .jekray file.'),
      h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => { track('prompt', 'shared.pro'); close(); showSubscribe(); } }, 'JEKrayPro and licences\u2026'), no, file(true))]
    : [freeLead('Create a free account or sign in.', cloudLine), uniNote(),
      h('div', { class: 'rt-actions rt-signrow' }, ...signInRow('shared', close)),
      h('p', { class: 'note' }, 'A free account also saves it on this computer as a .jekray file.'),
      h('div', { class: 'rt-actions' }, no)]));
  dlg.showModal();
}

/* JEKray's part in the shared account (io/account.js): its hooks, installed before the account is first looked at */
export function wireNudges() {
  watchHand();
  Object.assign(hooks, {
    appName: 'JEKray',
    // the bench kept in the autosave before the page leaves to sign in or pay
    keepWork: () => { if (!EMBED) autosaveNow(true); },
    // a cloud bench with unsaved edits goes up once a plan, or the account, is there (edits made offline, or before a reload)
    planActive: () => { if (cloud && cloud.dirty) cloudPush({ quiet: true }); },
    accountLoadedHere: () => { if (account && cloud && !saver.lease.held) saver.leaseStart(); if (account && cloud && cloud.dirty) cloudPush({ quiet: true }); offerShown(); workSignedIn(); },
    accountChanged: () => cloudMenuShown(),
    // what was changed while the account was still being looked up, kept once it is known to be signed in
    keepNow: () => { if (!cloud) scheduleSave(); },
    // the menu in the bar (#acctMenu), its icons drawn; signed out, a line on what JEKrayPro gives
    accountMenu: rows => { const menu = document.getElementById('acctMenu'); if (!menu) return; menu.replaceChildren(...rows); menuIcons(menu); },
    accountMenuExtra: signedIn => (signedIn ? [] : [h('span', { class: 'rt-menunote' }, 'JEKrayPro, cloud saving for JEKray (open beta): your benches saved to the cloud as you work, with their history, on any computer. Sign in, then Subscribe.')]),
    openAccountMenu: () => { const btn = document.getElementById('btnAcct'), m = document.getElementById('acctMenu'); if (btn && m && m.hidden) btn.click(); },
    // said only to someone whose bench here saves to the cloud; anyone else just sees Sign in
    sayUnreachable: () => !!cloud,
    accountDeleted: () => { if (cloud) cloudLink(null); },           // the bench here stays, in this browser only
    exportSignIn,
  });
}
