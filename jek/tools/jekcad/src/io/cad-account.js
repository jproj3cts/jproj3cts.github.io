import { EMBED } from '../../../shared/core/runtime.js';
import { appHooks } from '../../../shared/core/app-hooks.js';
import { track } from '../../../shared/io/usage.js';
import { account, accountShown, accountsOn, authOutcome, showSubscribe, signInRow, wireAccount } from '../../../shared/io/account.js';
import { h } from '../../../shared/ui/dom.js';
import { needsShown } from '../../../shared/ui/pro.js';
import { keepWorkNow } from './files.js';
import { cadIcons, emit, toast } from '../ui/app.js';

/* ==========================================================================
   JEKcad's part in the account. The account is common to the apps (shared/io/account.js: the same
   API and the same cookie, so signing in here signs in to every app; sign-in, the plans, billing, teams): here are
   its hooks for JEKcad (the bench kept before the page leaves, the menu in the bar, what the cloud does once the
   account is known), JEKrayPro's reasons for ui/pro.js (shared), and the sign-in an export or a Pro feature asks for.
   ========================================================================== */
export const cadProActive = () => !!(account && (account.workspaces || []).some(w => w.active && w.kind !== 'institution'));
/* why JEKrayPro's work is not open now ('' when it is): the words ui/pro.js reads */
export const cadProWhy = () => (!account ? 'Sign in, top right, to use JEKrayPro features' : cadProActive() ? '' : 'Needs JEKrayPro: subscribe from the account menu, or join a team with a plan');
function cadPrompt(id) {
  let dlg = document.getElementById(id);
  if (!dlg) { dlg = h('dialog', { class: 'rt-dialog', id, 'aria-labelledby': id + 'Title' }); document.body.append(dlg); }
  return dlg;
}
/* an export asked for signed out, a Pro feature, or the cloud: what it needs and the ways in */
export function cadSignIn(kind, what) {
  if (!accountsOn()) { toast('Accounts are not available here', true); return; }
  track('prompt', (kind === 'export' || kind === 'edit' ? 'export' : kind === 'share' ? 'share' : kind === 'cloud' ? 'cloud' : 'pro') + '.shown');
  const dlg = cadPrompt('cadSignIn'), close = () => dlg.close(), where = kind === 'edit' ? 'export' : kind;      // (counted with the export prompt)
  const pro = kind === 'pro' && account;
  dlg.replaceChildren(h('h2', { id: 'cadSignInTitle' }, kind === 'edit' ? 'Changing a Part Studio needs a free account' : kind === 'export' ? 'Exporting needs a free account' : kind === 'share' ? 'Sharing a link needs a free account' : kind === 'cloud' ? 'The cloud needs an account' : 'This needs JEKrayPro'),
    h('p', null, kind === 'edit' ? 'Sign in to sketch, add features and change dimensions. Looking at a Part Studio, opening a .jekcad file or a shared link, and measuring need no account.' : kind === 'export' ? 'Sign in to ' + what + '. Saving the Part Studio as a .jekcad file needs no account.' : kind === 'share' ? 'Sign in to ' + what + ': it is kept with your account, for you to delete. Whoever opens it needs no account.' : kind === 'cloud' ? 'Sign in to ' + what + '. A free account opens your cloud documents; saving there needs JEKrayPro. The .jekcad file on your computer needs no account.' : pro ? 'To ' + what + ', JEKrayPro is needed, or a place in a team with a plan. A free account does not include it.' : 'To ' + what + ', JEKrayPro is needed: a free account does not include it. Sign in if you have JEKrayPro already, through your own plan, a team or your university, or sign in to choose a plan.'),
    ...(kind === 'pro' || kind === 'cloud' ? [h('p', null, h('b', null, 'JEKrayPro'), ' is the paid plan for every JEK app. In JEKcad it keeps your documents in the cloud, with their history, and gives you more share links. Everything else here needs a free account at most.')] : []),
    h('p', null, h('b', null, 'One account for every JEK app.'), ' Your Part Studio stays here while you sign in.'),
    ...(pro ? [] : [h('div', { class: 'rt-actions rt-signrow' }, ...signInRow(where, close))]),
    h('div', { class: 'rt-actions' }, pro || kind === 'pro' || kind === 'cloud' ? h('button', { class: 'rt-btn' + (pro ? ' primary' : ''), type: 'button', id: 'cadSeePlans', onclick: () => { track('prompt', kind + '.pro'); close(); showSubscribe(); } }, 'See the plans and prices') : null,
      h('button', { class: 'rt-btn', type: 'button', onclick: () => { track('prompt', where + '.no'); close(); } }, 'Not now')));
  dlg.showModal();
}
/* JEKcad's appHooks for the account, and the account wired and looked up */
export function wireCadAccount() {
  Object.assign(appHooks, {
    appName: 'JEKcad',
    exportSignIn: what => cadSignIn(/share a link/.test(what) ? 'share' : 'export', what),
    cadEditSignIn: () => cadSignIn('edit', 'change a Part Studio'),
    proWhy: () => (accountsOn() ? cadProWhy() : ''),
    proFix: what => cadSignIn('pro', what),
    usageTier: () => (!account ? 'anon' : cadProActive() ? 'pro' : 'free'),
    tasterLeft: () => null, tasterUse: () => false,
    // the bench kept in this browser before the page leaves to sign in or pay
    keepWork: () => { if (!EMBED) keepWorkNow(true); },
    // the menu in the bar, its icons drawn (JEKcad's set); the More menu's line names it
    accountMenu: rows => { const menu = document.getElementById('acctMenu'); if (!menu) return; menu.replaceChildren(...rows); cadIcons(menu); },
    // signed out, the way to the plans (JEKcad has no Get Pro in its bar)
    accountMenuExtra: signedIn => (signedIn ? [] : [h('button', { type: 'button', role: 'menuitem', 'data-icon': 'star', onclick: () => showSubscribe() }, 'JEKrayPro: plans and prices\u2026')]),
    openAccountMenu: () => { const btn = document.getElementById('btnAcct'), m = document.getElementById('acctMenu'); if (btn && m && m.hidden) btn.click(); },
    accountChanged: () => {
      const mi = document.getElementById('moreAcct'); if (mi) mi.querySelector('.lbl').textContent = account ? 'Your account…' : 'Sign in…';
      needsShown(); if (appHooks.cadAccountChanged) appHooks.cadAccountChanged(); emit('account');
    },
  });
  wireAccount();
  // the account callbacks (the API, the tier) are set by wireAccount: JEKcad's tier stands
  appHooks.usageTier = () => (!account ? 'anon' : cadProActive() ? 'pro' : 'free');
  if (!accountsOn()) { const a = document.getElementById('acct'); if (a) a.hidden = true; return; }
  authOutcome();
  accountShown();
}
