# Contributing

This repository is the jeksys.net site and the JEK apps (JEKray, JEKion, JEKfilm, JEKcad, JEKsuite) with their API.
Changes reach `main`, and so the live site, only through a pull request that the owner (jproj3cts) reviews.

## Getting set up

1. Accept the repository invitation from GitHub (by email, or at github.com/notifications).
2. Connect your GitHub account to Claude at https://claude.ai/connect-github. The Claude GitHub App is already
   installed on this repository.
3. Start a Claude Code session on `jproj3cts/jproj3cts.github.io`. Claude reads `CLAUDE.md`, the working notes,
   and follows them.

## Running the apps on your own computer

You need Git, Node 22 and Python 3. Clone the repository, then from its top folder:

```sh
python3 -m http.server 8000
```

Open one of these in your browser:

| Page | What it is |
|---|---|
| http://localhost:8000/jek/tools/jekray-dev.html | JEKray straight from its source files: edit a file under `jek/tools/jekray/src/`, reload, and see the change, with no build |
| http://localhost:8000/jek/tools/jekray.html | JEKray as it is published (the built page) |
| `jekion-dev.html`, `jekfilm-dev.html`, `jekcad-dev.html`, `jeksuite-dev.html` | The other apps the same way, from their own `src/` folders |

Use the `-dev` page while you work. Before committing, build the page so the published one matches
(`node build.mjs` in that app's folder, for example `jek/tools/jekray`), and run its tests.

Run locally, the apps look for the accounts API on your own computer (`localhost:8787`). It is not running, so
signing in and the cloud do not work, and everything an account would allow is open to you instead: saving, exports,
the optimiser, scripts. Nothing you do locally reaches the live site or anyone's account.

The site's own pages (the `jek/` pages and the docs) are built by Jekyll and show `{% include %}` tags when served
this way; the README's "Previewing" section says how to build them.

## Modules used by several apps

All five apps list `../../shared/core/src-tag.js` in their `order.json`, relative to each app’s `src/`.
It reads the source of a visit. Keep shared code independent of the apps. Give each consuming app an
explicit entry in its manifest and rebuild and test every consumer, including any workers.

From the repository root, run the shared tests and the same dependency check as CI with Node 22.

```sh
node --test jek/tools/shared/test/*.test.mjs
node --test .github/scripts/app-dependencies.test.mjs
node --test .github/scripts/build-inputs.test.mjs
node --test .github/scripts/film-integration.test.mjs
node --test .github/scripts/integration/*.test.mjs
```

The dev pages load `jek/tools/shared/base.css` first and the app’s own `style.css` second. The production
build inlines both in the same order. Keep component rules in their owning app. When changing shared
styles, check all five apps at desktop and phone widths.

Each app keeps its own `build.mjs`. The common builder and lint live in `jek/tools/shared/` with Acorn and
its licences under `vendor/`. The build input test rebuilds each app in a temporary directory using the
source files listed in its manifest. For JEKray, JEKion, JEKcad and JEKfilm it also loads the development worker
entry in Node and checks that the app takes over from the startup queue after `shared/worker/shim.js` runs.

### Testing a standalone app

From the site root, with Node 22, Playwright 1.56.1 and its Chromium installed locally,
run the following checks. JEKray's export tests also use Python with numpy, scipy, openpyxl and pandas.

```sh
node .github/scripts/test-isolated.mjs jekray
node .github/scripts/test-isolated.mjs jekfilm
node .github/scripts/test-isolated.mjs jekion
node .github/scripts/test-isolated.mjs jekcad
node .github/scripts/test-isolated.mjs jeksuite
```

Each command makes a fresh directory, copies the app's manifest inputs, build tools, tests,
fixtures and browser assets, builds and checks the page, compares it byte for byte with
the committed output in the checkout and runs the app suite. Use `--no-browser` for the
Node phase and, for JEKray, `--no-node` for the browser phase. JEKray opens a demo directly
on both pages, adds a mirror and checks that all four modes restore their own work.
JEKfilm opens the designer directly and tests editing, exports and recovery from a refused cloud save with a stand-in API.
JEKion solves a bench and adds a detector. JEKcad models parts and reopens a document.
Both check that a failed save preserves the edit and that retry sends the same content
against the original version. JEKsuite manages projects against its test API.

Check site navigation, public links, API compatibility, coating transfers and handoffs
in the full checkout. The CAD routing check uses the Playwright installation for JEKcad.

```sh
node --test .github/scripts/film-integration.test.mjs .github/scripts/integration/*.test.mjs
node --test .github/scripts/cad-routing.browser.mjs
```

### Keeping changes local

The editors supply button IDs and reporting labels in their own `src/io/usage-clicks.js`.
Keep existing labels stable. The hub has no automatic click definitions. Reporting, opt-out
and batching live in `shared/io/usage.js`. New event types also need the API allowlist and
report labels. Each page installs its own account callbacks through `shared/core/app-hooks.js`.
Keep mode selection, project state and editor behaviour in the app.

`.github/scripts/integration/rebuilds.test.mjs` compares all five generated pages after private
reporting edits in each app, a JEKray style edit and shared edits to coatings, STEP and the file picker.
For the next two comparable product changes, record unrelated apps edited, changed production
pages and required rebuilds separately from one-time migration work. A full CI run can still check unchanged apps.

The dependency check rejects references to sibling source in manifests, imports and literal file paths.
Use a local module or declare a module in `shared/`. Keep cross-app tests in `.github/scripts/`.
[`app-dependencies.txt`](.github/scripts/app-dependencies.txt) records only reviewed computed imports.
Remove an entry when the import goes away. The clean-directory runs also exercise paths built at runtime.

## Making a change

1. Ask Claude for the change. It works on its own branch (`claude/…`), never on `main`.
2. Claude builds the pages it touches, runs the tests, and commits under your name.
3. Ask Claude to open a pull request. The template asks for the test counts and anything the deploy needs.
4. CI runs on the pull request (about 7 minutes). It must pass before the pull request can merge.
5. The owner reviews and merges. Every pull request needs the owner's approval (`.github/CODEOWNERS`), so nothing
   reaches `main` without it.

The API and the shop worker are deployed by the owner by hand. If your change needs a deploy, a migration or a new
secret, say so in the pull request.

## Rules

- Never push to `main`, force-push, or rewrite a branch someone else is working on.
- Commit under your own name and GitHub noreply address.
- Never put API keys, tokens or other secrets in the repository.
- Writing for the site's pages follows the "Site writing" section of `CLAUDE.md`.

## Running the tests yourself

From `jek/tools/jekray`: `node test/run.mjs` (what your change touches) or `node test/run.mjs --full` (everything).
Each other app (`jek/tools/jekion`, `jekfilm`, `jekcad`, `jeksuite`) has its own `node test/run.mjs`, and the API
`npm test` in `jek-api`.
