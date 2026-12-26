import { appHooks } from '../core/app-hooks.js';

/* ==========================================================================
   What is JEKrayPro's, and what a free account does
   JEKrayPro is what lives on JEK's servers (benches saved to the cloud with their history, forks, teams) and, of the
   work done in the browser, the bench's and the designers' optimisers (with the global search and glass substitution) and tolerancing,
   scripts and File › Export › Data, in every app. The rest of the designers' work is a free account's (freeWork):
   design reports, drawings and exporting a design, JEKfilm's file, its coating put on the face it is for, and its specification, making a part. Each goes
   through designPro(what) / proMark, which ask for the account alone when the work is free. Share links are kept on the server but a free account has a few
   (jek-api FREE_LINKS): signed out they ask for an account; signed in the API says when they are used up (JEKray
   counts them on the badge, io/tasters.js). The tests, and a build without accounts, are not gated.
   ========================================================================== */
const FREE_WORK = /design report|drawings|export a design|save a coating file|put the coating on its face|coating specification|make the part/;
export const freeWork = what => FREE_WORK.test(String(what || ''));
const shareWork = what => /share a link|QR code/.test(String(what || ''));
/* why the work named is not open now, from the account's own reason (cloud.js proWhy: not signed in, or no plan): '' when it is */
export function designWhyOf(why, what) {
  if (!why) return '';
  return /^Sign in/.test(why) ? 'Sign in with JEKrayPro, top right, to ' + what : 'JEKrayPro is needed to ' + what + ': subscribe from the account menu, or join a team with a plan';
}
export function designWhy(what) {
  const a = appHooks.account();
  if (!a.on) return '';
  if (freeWork(what) || (shareWork(what) && !a.signedIn)) return acctWhy(what);
  if (!appHooks.proWhy) return '';
  const why = designWhyOf(appHooks.proWhy(), what);
  // a free account's share links, where the app keeps no count of them: the API says when they are used up
  return why && shareWork(what) && a.signedIn && appHooks.tasterLeft(what) === null ? '' : why;
}
/* before the work is done: true when it may be; otherwise it says why and offers the way (sign in, or subscribe) */
export function designPro(what) {
  if (freeWork(what) || (shareWork(what) && !appHooks.account().signedIn)) return accountGate(what);
  const why = designWhy(what);
  if (!why) return true;
  if (/^Sign in/.test(why) && appHooks.signedOutOf()) return false;
  // a free account's share links, while it has any left (io/tasters.js)
  if (!/^Sign in/.test(why) && appHooks.tasterUse(what)) return true;
  // signed out, the sign-in card says what is needed (cloud.js proFix); signed in, why, and the plans (or the card for share links all in use)
  if (!/^Sign in/.test(why) && !(appHooks.tasterLeft(what) === 0)) appHooks.toast(why, true);
  if (appHooks.proFix) appHooks.proFix(what);
  return false;
}

/* ==========================================================================
   Exports as an account's
   Exporting images and data (the layout, the 3D view, plots, a screen's numbers, an element's .zmx, CAD files)
   needs an account, a free one being enough. Saving the bench as a .jekray file needs none. Only someone signed
   out for sure is asked: while the account is not known yet, or the API is out of reach, exports stay open (an
   outage is not the person's fault). The tests, and a build without accounts, are not gated. The account comes
   through appHooks (io/account.js installs them), so what exports does not load the account's modules.
   ========================================================================== */
/* why the export named is not open now: on (accounts here), signedIn, known (the API has said): '' when it is */
export function acctWhyOf(on, signedIn, known, what) {
  return on && !signedIn && known ? 'Needs a free account: sign in, top right, to ' + what : '';
}
export const acctWhy = what => { const a = appHooks.account(); return acctWhyOf(a.on, a.signedIn, a.known, what); };
/* before the export is done: true when it may be; otherwise the sign-in prompt, saying why */
export function accountGate(what) {
  if (!acctWhy(what)) return true;
  if (appHooks.signedOutOf()) return false;
  appHooks.exportSignIn(what);
  return false;
}

/* ---- the badges: Pro, or Free account, on what needs it, shown only while it is needed ----
   el.dataset.need is 'pro' or 'account', el.dataset.what the work; needsShown() redoes them all as the account changes */
function needShow(el) {
  // (work marked Pro that a free account does, and a share link asked for signed out, carry the Free account badge)
  const what = el.dataset.what, pro = el.dataset.need === 'pro' && !freeWork(what) && !(shareWork(what) && !appHooks.account().signedIn), why = el.dataset.out ? '' : el.dataset.need === 'pro' ? designWhy(what) : acctWhy(what);        // (out: Save, signed out with a cloud document here: io/cloud-save.js saveShown)
  el.classList.toggle('rt-proneed', pro && !!why); el.classList.toggle('rt-acctneed', !pro && !!why);
  // a free account's share links left, on the badge ("3 free"; none left: Pro again)
  const left = pro && why && !/^Sign in/.test(why) ? appHooks.tasterLeft(el.dataset.what) : null;
  if (left > 0) el.dataset.free = String(left); else delete el.dataset.free;
  // the reason in the title: the control's own, or, for a group with one badge, each button's in it
  for (const b of el.matches('button, [role="menuitem"]') ? [el] : [el, ...el.querySelectorAll('button')]) {
    if (b.dataset.needTitle === undefined) b.dataset.needTitle = b.title || '';
    b.title = why ? why + (b.dataset.needTitle ? '. ' + b.dataset.needTitle : '') : b.dataset.needTitle;
  }
}
export function needMark(el, need, what) {
  if (!el) return el;
  el.dataset.need = need; el.dataset.what = what;
  needShow(el);
  return el;
}
export function needsShown() { for (const el of document.querySelectorAll('[data-need]')) needShow(el); keepSign(); if (keepSkipped && keepHere()) { keepSkipped = false; if (appHooks.keepNow) appHooks.keepNow(); } }

/* ---- What this browser keeps ----
   Every app keeps the work in the browser as it goes (its autosave, and in JEKray the earlier versions and Open
   recent), signed in or not: someone showing a bench to someone else, signed out, finds it still there after a
   reload. Saving it as a file and the cloud are what need an account. keepHere() is the one switch each of those
   writes asks (test/node/keep.test.mjs checks that they do): KEEP_SIGNED_OUT false makes a signed-out visit keep
   nothing again, with the sign beside Save (keepSign) saying so and opening the sign-in, as it did from 11 to 18
   Nov 2026. */
const KEEP_SIGNED_OUT = true;
export function keepHere() {
  const a = appHooks.account();
  if (KEEP_SIGNED_OUT || !a.on || a.signedIn) return true;
  return a.known ? false : performance.now() >= 8000;
}
let tryChanged = false, keepSkipped = false;
/* an autosave that was not made (signed out): the sign is redone. It says Not saved where the app's own mark of
   unsaved changes is showing (the dot on Save, #saveDot), or, in an app without one, once an autosave was skipped */
export function workChanged() {
  if (keepHere()) return;
  keepSkipped = true; tryChanged = true;
  keepSign();
}
export function keepSign() {
  const a = appHooks.account(), save = document.getElementById('btnSave'), out = !keepHere() && a.on && a.known && !a.signedIn && save && save.dataset.need;
  let el = document.getElementById('keepSign');
  if (!out) { if (el) el.remove(); tryChanged = false; return; }
  if (!el) {
    el = document.createElement('button');
    el.type = 'button'; el.id = 'keepSign'; el.className = 'rt-btn rt-keepsign';
    el.addEventListener('click', () => appHooks.exportSignIn('keep your work'));
    save.before(el);
  }
  const dot = document.getElementById('saveDot'), changed = dot ? !dot.hidden : tryChanged;
  el.classList.toggle('changed', changed);
  el.title = 'You are signed out, so nothing here is kept: closing or reloading the page loses your changes. A free account keeps your work in this browser and saves it as a file.';
  el.replaceChildren(Object.assign(document.createElement('b'), { textContent: changed ? 'Not saved' : 'Not kept' }), Object.assign(document.createElement('span'), { textContent: ': free account keeps your work' }));
}
/* a button for JEKrayPro's work, marked Pro (and saying why in its title) while it is not open */
export const proMark = (btn, what) => needMark(btn, 'pro', what);
/* a button that exports, marked Free account while signed out */
export const acctMark = (btn, what) => needMark(btn, 'account', what);
