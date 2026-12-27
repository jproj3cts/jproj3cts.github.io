// One set of callbacks per loaded app. Its boot module supplies the implementations.
// Workers and Node tests start with inert defaults and no account.
export const appHooks = {
  toast() {},
  // the cloud: why a saving, forking or keeping action is not possible now ('' when it is), and the way to make it so (sign in, or subscribe)
  proWhy: () => '', proFix(what, kind) {},
  // a free account's tasters of that work (io/tasters.js): how many are left, spend one, and the card once spent
  tasterLeft: () => null, tasterUse: () => false, tasterOut: () => false, tasterRefresh() {},
  // the account as an export asks after it (ui/pro.js): accounts here, signed in, known (the API has said), away (it cannot be
  // reached); and its sign-in prompt
  account: () => ({ on: false, signedIn: false, known: false, away: false }), exportSignIn() {},
  // signed out part way with a cloud document here: said, with the way back in, in place of any other prompt (true when so)
  signedOutOf: () => false,
  // the cloud link of the document on the page (null: not in the cloud), for a window to open on its folder
  docLink: () => null,
  // the usage counts (io/usage.js, all apps): the API's address, and the plan tier the counts are filed under
  apiBase: () => '', usageTier: () => 'anon',
  // the account (io/account.js, all apps): what each app adds to it or does around it
  appName: '',                    // the app, in words ('usage counts of what is used in …')
  keepWork() {},                        // the app's work kept (its autosave) before the page leaves to sign in or to pay
  planActive() {},                      // a plan has just become active, back from paying
  accountLoadedHere() {},               // the account has just been looked at (signed in or not)
  accountChanged() {},                  // signed in or out, or the plan changed: the app's own menus and badges
  accountMenu(rows) {},                 // the account menu's rows, put where the app's menu is
  accountMenuExtra: () => [],           // the app's own rows in that menu (signed in or not), before the usage line
  accountMenuDone() {},                 // an item in it chosen: a pop-up menu closes
  openAccountMenu() {},                 // open that menu (to sign in from the plans)
  sayUnreachable: () => true,           // say so when the API cannot be reached
  accountDeleted() {},                  // the account deleted: what the app keeps of it goes
  // vector pages (io/pdf.js): whether the field's glow layer is drawn light, without the screen blend (ui/render.js lightLayer)
  vecLightLayer: () => false,
};
export function installHooks(h) { return Object.assign(appHooks, h); }
