# JEKsuite

From the site root, run `node .github/scripts/test-isolated.mjs jeksuite` to build and test without sibling apps. See CONTRIBUTING.md for prerequisites.

The JEK hub: the apps (JEKray and JEKion) and every bench kept in the cloud, of every app, with the account, plans,
billing and teams. Served as `jek/tools/jeksuite.html`, built from the sources here as JEKion is built.

- `node build.mjs` writes `../jeksuite.html`, `../jeksuite-dev.html` and `src/main.js` (commit them); `--check` says
  whether they are current. The modules in `order.json` are joined into one scope, with the lint in `../shared/`: unique
  top-level names, imports from where a name is declared, nothing run at load but `ui/boot.js`.
- All five apps use `../shared/core/src-tag.js` to read the source of a visit.
- JEKsuite uses `core/folders.js` (the folders' arithmetic, shared with the apps' folder window, `ui/folder-window.js`), `core/exp-list.js`, `ui/exp-window.js`, `io/merge.js` and `io/my-files.js` under `../shared/`.
  The runtime, callbacks, DOM helper and reporting live under `../shared/`. The hub counts its opening
  as `open` `space` and supplies no editor button list. It uses `../shared/io/account.js`, the account all the apps share (sign-in, plans, billing, the account dialog, teams, a
  university's licence, deleting the account), whose hooks are installed in `src/ui/boot.js`: the hub's name and
  toasts, its pop-up account menu made as it opens (`openAccountMenu` in `src/ui/home.js`, with the theme in it).
  The page loads `../shared/base.css` first. The project browser and app colours live in `style.css` here.
- JEKsuite is the parent of the apps, and the files are one place in it, called Files. With nothing in its address the page is its home
  (`drawStart` in `src/ui/home.js`, view `home`: tiles from `APPS`, the last four files of every workspace, `keptList`); `#files`
  is the top of My files, and so are `#benches`, `#parts` and any other hash of an older link. `keepPlace` / `backToPlace` bring a
  person back from signing in or paying (`?jekauth`, `?jekbilling`) to the place they left.
- `../shared/ui/switcher.js` is the mark at the left of every app's bar (`#btnSpace`) and its menu: home, Files, the apps
  (`SUITE_PLACES`, a list of its own as it imports no app: a new app goes there and in `APPS`), the account. `../shared/test/switcher.test.mjs`.
- `src/ui/dom.js`: elements, icons, menus, the theme (JEKray's `jekray-theme`), and `APPS`, the apps it lists and
  opens, each in its own named tab (`jekray`, `jekion`).
  `src/ui/home.js`: the files, like Windows Explorer (the owner, 26 Dec 2026), in a window wider than 700 px:
  - The frame: Back, Forward and Up (`step`, `readStep`: each history entry carries its number in `state.at`; `upTo`), the
    path (`#homeCrumbs`, in `#homeAddr`), the search; the row of commands (`COMMANDS`, made once; `setCommands` gives each
    what it does in the place shown, or `why` it does nothing); the rail (`drawRail`: every workspace a tree, a team's folders
    read when it is opened there, `wsFolders`; what is open kept in `jek-home-view`, `open` and `roots`); the strip (`strip`).
  - The list (`deskCard`, a row or a picture; `homeView.view`): folders first, `kindOf` in the Kind column, one kind alone from
    the heading's menu (`homeView.only`, for the place `onlyAt`). What is selected is `picked` (files) and `pickedF` (folders):
    `pressRow` for clicks, `deskKeys` for the keys, `wireEmpty` for the empty part (its menu, the box dragged). `paintPicked`
    marks it and brings the commands, the strip and the details (`fillSide`, `detailOf`) after it.
  - Cut, Copy and Paste: `clip`, `take`, `paste`. A cut is a move (`moveItems`, `moveToWs`), a copy the API's fork with a name,
    a folder and a workspace; it takes neither folders nor uploaded files, and `noCopy` says so.
  - A search asks the API for the workspace and shows what is in the folder shown (`scope`), or all of it (`cloudPlace.qAll`).
  On a phone it is as it was: cards or two-line rows, chips, ticks and the bar of what is picked, a tap to open (`narrow`).
  In both: history, compare, merge, copies, Shared links, New (what can be started: a folder, or a file of an app), files kept
  beside the benches (`../shared/io/my-files.js`), every file of one app (`#app=<id>`, view `kind`; an app's own page there is gone). Changes to many go through `runJobs`, which waits out the API's limit a minute, and
  `doJobs`, whose note has an Undo. Files and folders are dragged onto a folder (its row, the tree, a part of the path), the bin or another
  workspace (`dragFrom`, `dropOn`; out of a team for its owner and admins alone), and names typed in place (`nameInput`) or asked
  for in a dialog (`askName`; never the browser's `prompt`). The bar's `#homeTheme` turns the page dark or light.
  `src/core/files.js`: the arithmetic of that with no page in it (the tree, what a folder holds, where a folder may
  go, the orders, a Shift-click's run), checked by `test/node/files.test.mjs`.
  The place shown is in the address (`placeAddress`, `readAddress`: `#folder=`, `#ws=`, `#app=`, `#recent`, `#bin`,
  `#links`, `#versions=<id>`, `#files`; nothing for the home), written as it is drawn; an app's `#history=<id>` becomes `#versions=<id>`, so that asking again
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
  JEKray's `#s=<id>` for a share link. The apps' My files open this page in the tab named `jeksuite`; an older page's
  Manage My parts opens it at `#parts` (now the top, where the My parts folder is).
- Tests: `node test/run.mjs` (the build and lint, `test/node/`, then `test/browser.mjs`, and the faults of the visits in
  `test/browser-faults.mjs`, in Playwright against the
  stand-in API in `test/fake-api.mjs`); `--shots <folder>` keeps pictures of the page signed in;
  `--only <words>` runs only the visits of `browser-faults.mjs` so named.
