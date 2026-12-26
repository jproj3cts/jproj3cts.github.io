# JEKsuite

From the site root, run `node .github/scripts/test-isolated.mjs jeksuite` to build and test without sibling apps. See CONTRIBUTING.md for prerequisites.

The JEK hub: the apps (JEKray and JEKion) and every bench kept in the cloud, of every app, with the account, plans,
billing and teams. Served as `jek/tools/jeksuite.html`, built from the sources here as JEKion is built.

- `node build.mjs` writes `../jeksuite.html`, `../jeksuite-dev.html` and `src/main.js` (commit them); `--check` says
  whether they are current. The modules in `order.json` are joined into one scope, with the lint in `../shared/`: unique
  top-level names, imports from where a name is declared, nothing run at load but `ui/boot.js`.
- All five apps use `../shared/core/src-tag.js` to read the source of a visit.
- JEKsuite uses `core/exp-list.js`, `ui/exp-window.js`, `io/merge.js` and `io/my-files.js` under `../shared/`.
  The runtime, callbacks, DOM helper and reporting live under `../shared/`. The hub counts its opening
  as `open` `space` and supplies no editor button list. It uses `../shared/io/account.js`, the account all the apps share (sign-in, plans, billing, the account dialog, teams, a
  university's licence, deleting the account), whose hooks are installed in `src/ui/boot.js`: the hub's name and
  toasts, its pop-up account menu made as it opens (`openAccountMenu` in `src/ui/home.js`, with the theme in it).
  The page loads `../shared/base.css` first. The project browser and app colours live in `style.css` here.
- `src/ui/dom.js`: elements, icons, menus, the theme (JEKray's `jekray-theme`), and `APPS`, the apps it lists and
  opens, each in its own named tab (`jekray`, `jekion`).
  `src/ui/home.js`: the benches, from what was JEKray's My benches page (folders, history, compare, merge, fork,
  copy, move, rename, bin, My links; files beside the benches: tagged by kind, downloaded, uploaded from the bar or
  dropped in, uploaded again over, through `../shared/io/my-files.js`), New (what can be started: a JEKray or JEKion bench, or one of JEKray's designers), the
  apps under the sign-in panel when signed out, and each app's launch page (`#app=<id>`, `showApp`: the app's
  description and starts, its benches alone through the same `fillHome` path, the bench picked shown in `#appPreview`).
  The file system: the rail has the workspace's folders as a tree (open folders kept in `jek-home-view`), a list has
  a chip for each app with benches in it (`cloudPlace.only`, for the visit), cards or a table whose headings sort it,
  benches and folders picked together (`picked`, `pickedF`: ticks, Ctrl and Shift, a bar to move, copy or bin them;
  changes to many go through `runJobs`, which waits out the API's limit a minute, and `doJobs`, whose note has an Undo), the arrow keys from card to card (`arrowTo`), benches and folders
  dragged onto a folder (its card, the tree, the breadcrumbs) or the bin (`dragFrom`, `dropOn`), benches onto another
  workspace in the rail or chosen in Move to… (`moveToWs`: the API's `PATCH /v1/benches/:b {workspace_id}`, out of a
  team for its owner and admins alone), and names typed in
  place (`nameInput`: F2, the menu's Rename, New folder, a part) or asked for in a dialog (`askName`: a fork, a copy;
  never the browser's `prompt`). The chip pressed is kept in `jek-home-view` (`only`, for the place `onlyAt`). On an app's page a click, or the
  keyboard, shows a bench beside the list, and a double-click or Enter opens it; a folder with none of the app's benches is hidden
  (`decorate`, once every bench of the workspace is read). The bar's `#homeTheme` turns the page dark or light.
  `src/core/files.js`: the arithmetic of that with no page in it (the tree, what a folder holds, where a folder may
  go, the orders, a Shift-click's run), checked by `test/node/files.test.mjs`.
  The place shown is in the address (`placeAddress`, `readAddress`: `#folder=`, `#ws=`, `#app=`, `#recent`, `#bin`,
  `#links`, `#versions=<id>`), written as it is drawn; an app's `#history=<id>` becomes `#versions=<id>`, so that asking again
  is a change of address. A list that cannot be read stays as it was (`sayOff`, `homeAgain`).
  The apps' colours (`--app`, `--app-on`, `--app-ink` in `style.css`) are JEKsuite's alone.
  `src/core/kept.js` reads what each app keeps in this browser (its autosave; never written here) for "In this browser
  only" and for a card's "Changes waiting in this browser"; `KEPT_KEYS` are the apps' own keys, checked by
  `test/node/kept.test.mjs`. "Make a copy" is the API's fork. What a list's answer says with `purges` (deleting for good) is
  offered only then: the page works with the API from before.
- Compare and merge (`../shared/io/merge.js`) name a part's settings and fill in what a file leaves out from
  `../shared/core/part-words.js`, written by JEKray's `docs.mjs`: run that after changing a part's panel or `norm`.
- What it sends the apps: `#cloud=<id>` (and `@<version>` for a copy of one; `:lens`, `:rf`, `:coat` into one of
  JEKray's designers), `#new` (and `#new=lens|rf|coat`) when there is nowhere in the cloud to make the bench, and
  JEKray's `#s=<id>` for a share link. The apps' My benches open this page in the tab named `jeksuite`; an older page's
  Manage My parts opens it at `#parts` (now the top, where the My parts folder is).
- Tests: `node test/run.mjs` (the build and lint, `test/node/`, then `test/browser.mjs`, and the faults of the visits in
  `test/browser-faults.mjs`, in Playwright against the
  stand-in API in `test/fake-api.mjs`); `--shots <folder>` keeps pictures of the page signed in;
  `--only <words>` runs only the visits of `browser-faults.mjs` so named.
