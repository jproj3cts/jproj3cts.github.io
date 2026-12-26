import { installHooks } from '../../../shared/core/app-hooks.js';
import { usageStart, wireUsage } from '../../../shared/io/usage.js';
import { closeMenu, themeApply, toast } from './dom.js';
import { account, accountKnown, accountLoaded, accountShown, authOutcome, wireAccount } from '../../../shared/io/account.js';
import { fillHome, openAccountMenu, placeAddress, showExperimental, spaceAccountExtra, wireHome } from './home.js';
import { EXP_KEY, EXP_PICKS } from '../../../shared/core/exp-list.js';

/* ==========================================================================
   JEKsuite's start: the theme (JEKray's, so the hub and the apps look alike), the account and the home wired, the
   visit counted, and the account looked up; the benches come once it is known. This tab is the hub's: the apps'
   My benches open here (window 'jeksuite') rather than a new tab each time.
   ========================================================================== */
themeApply();
if (typeof matchMedia === 'function') matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeApply);
window.addEventListener('storage', e => { if (e.key === 'jekray-theme') themeApply(); if (e.key === EXP_KEY || e.key === EXP_PICKS) fillHome(); });
if (!window.name) window.name = 'jeksuite';
// the benches, once the account is known (signed in, or signed out for sure)
// the shared account's hooks: the hub's name and toasts, its pop-up account menu (made as it opens) with the theme in it
installHooks({
  appName: 'JEKsuite', toast,
  accountChanged: () => { if (account || accountKnown) fillHome(); },
  accountMenuExtra: spaceAccountExtra, accountMenuDone: closeMenu, openAccountMenu,
});
wireAccount();
document.getElementById('btnAcct').addEventListener('click', openAccountMenu);
authOutcome();
wireHome();
wireUsage();
usageStart('space');
accountShown();
if (accountLoaded) accountLoaded.then(() => fillHome());
// #experimental (JEKray's Settings › Experimental features): the dialog, once the account is known
if (location.hash === '#experimental') { window.history.replaceState(null, '', location.pathname + placeAddress()); Promise.resolve(accountLoaded).then(() => showExperimental()); }
window.addEventListener('hashchange', () => { if (location.hash === '#experimental') { window.history.replaceState(null, '', location.pathname + placeAddress()); showExperimental(); } });
