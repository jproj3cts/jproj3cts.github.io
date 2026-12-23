# JEKray source

The tool is served as one page, `jek/tools/jekray.html`. That page is built from what is here and committed alongside it.

- `page.html`: the markup, with `{{STYLE}}` and `{{SCRIPT}}` where the style and the script go.
- `../shared/base.css` provides common styles. `style.css` contains the bench, designer and RF styles.
- `../shared/core/src-tag.js` reads the source of a visit. All five apps include it. JEKray also lists it in the worker entry.
- `../shared/core/numeric.js` provides complex and vector arithmetic, linear solvers and seeded sampling for JEKray, JEKion and JEKfilm.
- JEKray and JEKfilm share the makers’ glass catalogues and dispersion formulas (`../shared/core/glass-catalog.js` and `glass-cat.js`). Regenerate the data with `glasses.mjs`.
- JEKray and JEKfilm use the same thin-film and polarisation model in `../shared/core/` (`metals.js`, `coatings.js`, `coatdesign.js`, `face-pol.js`).
- `../shared/core/datafiles.js` writes ZIP, CSV, JSON, Excel, NumPy and MATLAB files for JEKray, JEKion and JEKfilm.
- The Optics designer uses the JEKfilm coating format, tolerances and manufacturing limits in `../shared/core/` (`film.js`, `film-tol.js`, `film-make.js`).
- `../shared/io/film-pages.js` lays out the two coating specification pages for both apps. JEKray supplies its PDF drawing context.
- `../shared/worker/shim.js` supplies page stand-ins for the field and script workers, the headless runner and the docs generator. JEKion and JEKcad use it too.
- The STEP reader in `../shared/io/step-reader.js` uses `../shared/core/step.js` and `limits.js` with JEKion.
- JEKsuite also uses the experimental app settings, merge logic and cloud file picker under `../shared/`. JEKcad uses the picker too.
- `../shared/core/runtime.js` detects workers, embedded pages and tests. Bench modes and project state stay in `src/core/constants.js`.
- `../shared/core/app-hooks.js` holds the account and reporting callbacks. `src/core/hooks.js` adds the bench callbacks.
- `../shared/io/usage.js` reports the buttons listed in `src/io/usage-clicks.js`. Account handling, the PDF writer, DOM helper and gates are in `../shared/io/` and `../shared/ui/`.
- `src/`: the script, as ES modules, in the order `order.json` gives:
  - `core/`: constants, maths, formats, glasses, materials physics, geometry, masks, STL meshes, and `hooks.js`;
  - `state/`: the project, its elements, drawings, benches, parameters, installed packs;
  - `parts/`: one module per part type (`mirror.js`, `lens.js`, ...) and `registry.js`, which gathers them;
  - `engines/`: ray tracing, the diffracted field, cavities, fibre, electronics, photonic circuits, modules' results, screen figures, an RF receiver's frequency sweep and link budget, the bench's numbers gathered as data (`data-export.js`);
  - `ui/`: rendering, drawings, the pointer, panels, readouts, plots, sweeps, tabs, the close-up, the 3D view, wiring, and `ui/parts/`, one module per part (how it is drawn, picked and edited) with its own `registry.js`;
  - `io/`: saving and opening, autosave, share links, .zmx, part packs, modules, the cloud, the AI guide, File › Export › Data (`data-export.js`);
  - `page/`: the page's workers (the field worker's client and the trace worker) and the script worker, where Tools › Scripts runs a script on a copy of the bench (`script-worker.js`, a module worker of the same script, so that Pyodide runs in it and Stop can end it);
  - `worker/`: the field worker's side, and the dev page's worker entry.

The first five of those are layers. `core/`, `state/`, `parts/`, `engines/` and `worker/` know nothing of the page: they import nothing from `ui/`, `io/` or `page/`, and when an engine has something to tell the page (redraw, rebuild a panel, run a mod in its sandbox, ask the field worker) it calls `core/hooks.js`, whose entries do nothing until `ui/boot.js` installs the page's own. The lint refuses an import the other way. The electronics and the photonic circuits are split the same way: their signals and scattering in `engines/elec.js` and `engines/pic.js` (`ELEC`, `PIC`), their symbols, panels and instruments in `ui/elec.js` and `ui/pic.js` (`ELEC_UI`, `PIC_UI`).
- `wasm/`: Rust for the 2D field's array kernels, built by `wasm.mjs` into `src/engines/field-wasm-bin.js` (committed; `wasm/README.md`). The JavaScript in `engines/field2d.js` is the reference and runs wherever the module does not.
- `../shared/build.mjs` and `../shared/lint.mjs` build and check the modules using Acorn and acorn-walk (MIT, in `../shared/vendor/`). The worker selection and release notes stay in JEKray’s own `build.mjs`.
- `test/node/`: tests that run in Node, with no browser. The browser suite is `jek/tools/jekray-tests.html`.

## A part

`parts/<type>.js` says what a part is: its `label`; how the picker lists it (`picker`, and its place in its palette's groups: the registry's `FREE_GROUPS` for a free-space part, the part's own `groups` for the fibre, circuit, RF and photonic palettes; `PALETTE_PARTS` and `PALETTE_GROUPS` gather all five); the keys that make one (`keys`) and what a new one is (`make(x, y, kind)`); what a saved one is taken to be (`norm(e, base)`: every field checked and given its default, so a file from any version loads); its extent out of the bench plane (`zHalf`, `zSquare`); and what the AI guide says of it (`guide`). `registry.js` gathers them into `PARTS` (by type), `PART_BY_KEY` (by picker key), `TYPE_LABEL` and the free-space palette's tables, which `state/elements.js`, the picker, the rail, the trace and the guide read. Its page side is `ui/parts/<type>.js`: `draw(el, sel)` on the bench, `hit(el, lx, ly, tol)` for the pointer (and `rank`, which is picked first where parts overlap), `panel(el)` for its own sections of the panel; `ui/parts/registry.js` gathers those into `PART_UI`, which the renderer, the pointer and the panel read. To add a part: write `parts/<type>.js` and `ui/parts/<type>.js`, list both in `order.json` and their registries, and give it a group. How the light meets it (`engines/trace.js`) and its 3D model (`ui/view3d.js`) are still written by type there. The fibre components, the electronics and the photonic circuits are families: `fcomp.js`, `elec.js` and `pic.js` hand on to their own tables (`FC`, `ELEC`, `PIC`); `rf.js` is the RF palette, whose parts are ordinary ones marked as its own.

## Working on it

Run `node .github/scripts/test-isolated.mjs jekray` from the site root for the complete standalone suite. See CONTRIBUTING.md for dependencies and integration checks.

Edit the modules, then build the page:

```
node build.mjs            # writes ../jekray.html
node build.mjs --check    # says whether the page is current
node --test test/node/*.test.mjs    # the Node tests (the first checks the page is current)
```

`node build.mjs` also writes `src/main.js` (an entry importing every module in order), `src/worker-main.js` (the modules the worker runs) and `../jekray-dev.html`, which loads the modules directly instead of the built script. It runs the tool as the modules say it is; its workers are module workers started from `src/worker/entry.js`, where the built page's start from its own script. The browser suite runs against it with `jekray-tests.html?dev=1`.

`test/node/parts.test.mjs` makes every part the picker offers and checks that normalising it again changes nothing; `test/node/engines.test.mjs` traces the demo benches in Node and checks them against the browser's figures: the engines run with no page at all, the hooks left as no-ops.

A module declares; it does not act as it loads. Listeners, dialogs and anything else that touches the page go in the module's `wire…()` function, which `ui/boot.js` calls in the page's order once every module is loaded (the lint refuses a bare statement at a module's top level). A binding another module assigns is exported with a setter (`project` and `setProject`, `drag` and `setDrag`), since a module cannot assign another's binding.

The build joins the modules into one script in one scope, as the page has always run: it drops each module's import lines and `export` keywords and changes nothing else. A module starts with its imports, then one blank line, then its code. Every name a module takes from another must be imported from the module that declares it; the build's lint refuses otherwise.
