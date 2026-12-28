# JEKion source

From the site root, run `node .github/scripts/test-isolated.mjs jekion` to build and test without sibling apps. See CONTRIBUTING.md for prerequisites.

JEKion, the charged-particle optics simulator, is served as one page, `jek/tools/jekion.html`, built from what is
here and committed alongside it. Paths in `order.json` are relative to `src/`. They name local modules such
as `core/units.js` and shared modules such as `../../shared/core/numeric.js`.
The build uses the parser and lint in `../shared/`. Top-level names must be unique and imports must come from the
module that declares each name. Only `ui/boot.js` may run code at load. The `core`, `state`, `parts`, `engines` and
`worker` layers never import from `ui`, `io` or `page`. Engines reach the page through `../shared/core/app-hooks.js`.

- `page.html` contains the markup. The build inlines `../shared/base.css` followed by JEKion’s `style.css`.
- `src/core/`: units and constants (`units.js`), the electrode shapes (`geom.js`: inside tests, sections, triangles),
  the grid (`grid.js`), painting shapes and CAD bodies into it (`voxel.js`), the mesh codec and STL reader
  (`mesh.js`), the colour map.
- `src/state/`: the project, selection and undo history; `elements.js` normalises a file and writes one.
- `src/parts/`: what an electrode of each shape, an ion group and a detector are (fields, defaults, guide text).
- `src/engines/`: the multigrid Laplace solver (`solve.js`), the fields from the solved arrays (`fields.js`), the
  tracer (`fly.js`), the trap analysis (`trap.js`), a project's solved array (`session.js`), the data gathered for
  export (`data.js`), and the jobs the page asks for (`jobs.js`), which run in the worker or on the page.
- `src/worker/`, `src/page/`: the worker's side and the page's client of it.
- `src/ui/`: the panel framework, the 2D view, the pointer, the actions and menus, the simulation controller
  (`sim.js`), the panels, plots, the Add menu, the 3D view, scripts, news and examples, and `boot.js`.
- `src/io/`: files and autosave, CAD import (`../shared/io/step-reader.js`), the account's hooks (`io/ion-account.js`: the account itself is in `../shared/io/account.js`) and data export.

JEKion uses the data writers in `../shared/core/datafiles.js` and starts its worker with `../shared/worker/shim.js`.
The shared STEP reader uses `../shared/core/step.js` and `limits.js`. The cloud link belongs to `src/state/project.js`.
The common runtime, gates, DOM helper and reporting live under `../shared/`. Button definitions are in `src/io/usage-clicks.js`.

## Working on it

```
node build.mjs            # writes ../jekion.html, ../jekion-dev.html, src/main.js, src/worker-main.js
node build.mjs --check    # says whether the page is current
node --test test/node/*.test.mjs    # the Node tests (the solver and tracer against closed forms, the files)
node test/run.mjs         # the build, the Node tests and the browser suite (../jekion-tests.html) in Playwright
```

The examples are `jek/tools/demos/*.jekion`; the documentation `jek/docs/jekion/` with its contents in
`_data/jekion_docs.yml`. JEKion has no product page while it is experimental; its old address forwards to the docs.
