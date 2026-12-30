# JEKcad source

From the site root, run `node .github/scripts/test-isolated.mjs jekcad` to build and test without sibling apps. See CONTRIBUTING.md for prerequisites.

JEKcad, the JEK Part Studio (parametric CAD), is served as one page, `jek/tools/jekcad.html`, built from what is here
and committed alongside it, as JEKion and JEKfilm are. `order.json` lists each module by its path from `src/`:
either a local module or a shared module such as `../../shared/core/src-tag.js`.
The build uses the parser and lint in `../shared/`. Top-level names must be unique and imports must come from the
module that declares each name. Only `ui/boot.js` may run code at load. The `core`, `engines` and `worker`
layers never import from `ui`, `io` or `page`.

The build inlines `../shared/base.css` followed by JEKcad’s `style.css`.

The geometry kernel is OpenCascade, the vendored `replicad-opencascadejs` 1.2.1 build
(`jek/assets/vendor/replicad-opencascadejs/1.2.1/`, LGPL-2.1, 22.9 MB of wasm, 7.2 MB gzipped; its README says why
this build). It is loaded on first use, from the site, in the kernel worker: the page's own script run in a worker
behind `../shared/worker/shim.js` (`page/kernel.js`), or on the dev page the modules as a module worker (`src/worker/entry.js`).

- `src/core/`: numbers with units and expressions, and the Variables table (`units.js`); the sketch solver, copied
  from JEKray's old Model mode and owned here (`sketch.js`: constraints, dimensions, Levenberg–Marquardt solve,
  fully-defined analysis, regions); the letters of a sketch's text (`font-data.js`: the outlines of six fonts, made by `scripts/fonts.py` from the site's Source Sans 3 and IBM Plex Mono and from Liberation Serif, all OFL 1.1); the sketch tools (`sketch-tools.js`: outlines, regions for features, trim,
  fillet, offset, mirror, rectangles, slots, polygons, arcs); the document (`doc.js`: the .jekcad format, every
  feature's fields and defaults in `FEATURE_KINDS`, `normDoc` so old files load, `prepareDoc` which evaluates
  dimensions and re-solves sketches, reordering rules, materials). A Part Studio with `palette: 2` has the parts' default
  colours of 24 Dec 2026; one without it, saved before, keeps the older ones (`partLook`).
- `src/engines/kernel.js`: `makeKernel(oc)`, the feature list regenerated on OpenCascade. Each feature runs in its
  own try, so a failure is reported on it and the rest carry on; states are cached by the list up to each feature.
  Faces carry names given by the feature that made them and carried by OCCT's history (Modified, Generated,
  IsDeleted); refs are a face's names and a point on it, or an edge's two faces and its midpoint. A cut takes in the
  model's holes that lie in what it takes where the parts are empty there (`withEmptyHoles`), chosen or not: left
  out, its side lies on the hole's own wall and the two leave slivers. Also meshes with
  face and edge groups, measure, STEP and STL out, projecting edges into a sketch.
- `src/worker/main.js` the worker's side; `src/page/kernel.js` the page's client (the last regeneration wins).
  A regeneration that comes back while a newer one is on its way is not told to those waiting (`regenDone`,
  `regenTold` in `ui/app.js`: `regenPending` is a timer running or a request with the kernel); the browser checks wait
  on `JEKcad.regenIdle()` (`settled` in `test/browser.mjs`), not on the next regeneration to finish.
- `src/ui/`: state, undo, menus and icons (`app.js`); the three.js view, picking, view cube, modes and section
  (`view3d.js`); the sketcher and the overlay of planes and sketches (`sketcher.js`); the feature dialogs and the
  Variables table (`dialog.js`); where a Hole goes (`holes.js`: a face clicked puts a point in a sketch kept with the panel,
  `app.editing.made`, until OK puts both in the list; the kernel previews the Hole on it, `preview.made`, and with
  `preview.seek` says which way the part is, kept as the Hole's optional `flip`); the feature list, rollback bar, parts list and measure box (`panel.js`); the pointer
  and keys (`pointer.js`); `news.js`; `boot.js`, which also sets `window.JEKcad` for the tests.
  The sketcher infers from the model too (`modelGeom`, `refEnt` in `sketcher.js`): a point snapped to an edge brings
  the edge in as a fixed construction shape with `src`, the kernel's ref for the edge; `followRefs` in the kernel
  finds each such edge again on every regeneration, moves the shape, solves the sketch and sends it back
  (`info.ents`), and `regenNow` writes it into the document. Chosen regions follow their shapes (`carryPt`,
  `carryRegions` in `core/sketch-tools.js`). Dimensions drawn on the model, and typed there, are `modelDims` and
  `modelDimEdit`; fly mode is `flyStart` in `view3d.js` (a perspective camera of its own).
- `src/io/`: files and autosave, STEP import, exports (`files.js`); the sketch or panel left open, kept beside the
  autosave, and what the page knows of the document that is not in it: unsaved, a copy (`unfinished.js`); the account's hooks (`cad-account.js`: the
  account itself is in `../shared/io/account.js`); cloud part studios (`cloud.js`, as JEKion's; the first save, Make a copy and Open from Files ask in `../shared/ui/folder-window.js`). Import STEP and a sketch's DXF and
  Picture take a file through `chooseFile` in `../shared/io/my-files.js` (signed in: the cloud folders or this computer); an
  Import feature from the folders keeps `src { id, v, name }` and its dialog offers a newer upload (`fileRow` in
  `ui/dialog.js`). My parts is gone (migration 0023 made each kept part its Part Studio, a document in a My parts
  folder); a tab marked `mine` from before still opens.

The link to the current cloud document lives in `src/io/cloud.js`.
The runtime, callbacks, gates, DOM helper and reporting live under `../shared/`. Button definitions are in `src/io/usage-clicks.js`.
Saving, the Share window's links and Earlier versions are `../shared/io/cloud-save.js`, `share-links.js` and `earlier.js`.

Gates: opening a .jekcad file or a shared link, looking, measuring and saving the file need nothing; changing a Part Studio
(a STEP brought in too) needs a free account (`editGate` in `src/ui/app.js`), and so do STEP and STL exports
(`accountGate`); the cloud needs JEKrayPro (`designPro`). A cloud document's tool is `jekcad` (the API reads it from
the content's `format`).

## Working on it

```
node build.mjs            # writes ../jekcad.html, ../jekcad-dev.html, src/main.js, src/worker-main.js
node build.mjs --check    # says whether the page is current
node --test test/node/*.test.mjs    # the solver, the model, and the kernel on the vendored OpenCascade in Node
node test/run.mjs         # the build, the Node tests and the browser suite (test/browser.mjs, a new drawing's layout and a new mate's way round in test/browser-tidy.mjs, the sketcher's in test/sketching.mjs, the dialogs' and lists' in test/browser-studio.mjs, picking, files and warnings in test/browser-model.mjs, a file's optional fields in test/browser-fields.mjs, the feature panels in test/browser-panels.mjs, holes and parts in test/browser-holes.mjs, clicks, drags and the right button in a sketch in test/browser-picks.mjs, what a sketch does with what is drawn, trimmed, tied and refused in test/browser-sketch2.mjs, the bars, the panels' places, the hint line, what is marked signed out, the document's name and the view after Finish in test/browser-layout.mjs, what is kept and said of it in test/browser-saving.mjs, the view, its cube and section, the menus and a drawing's holds in test/browser-views.mjs, what is said of a step and of work not kept, a double-click's second press, the list of materials and parts that run into each other in test/browser-steps.mjs) in Playwright
node test/run.mjs --shots <folder>  # and keep pictures of the steps
```

The example is `jek/tools/demos/lens-mount-plate.jekcad`; the documentation `jek/docs/jekcad/` with its contents in
`_data/jekcad_docs.yml`; the product page `jek/products/design-software/jekcad/`.

## Tabs and assemblies

A document is tabs (`normFile` in `core/doc.js`): Part Studios and Assemblies. `app.file` is the whole document,
`app.doc` the Part Studio in hand and `app.asm` the Assembly that is open (`setFile`, `bindTab`, `fileText` in
`ui/app.js`). One Part Studio alone is written as the version 1 file it always was (`fileData`); anything more is
version 2 with `tabs`. Undo keeps whole documents.

`core/assembly.js` is pure: an instance's place and turn (a quaternion), a connector found on a face of a part's mesh
(`faceConnector`: a flat face's middle and normal, a round face's axis), the five mates as equations and their solving
(`solveMates`; a new mate starts the way round that turns its part least, `waysRound`; Levenberg and Marquardt's method over each free instance's six numbers; a drag is a soft pull, after
which the mates are solved alone). `ui/assembly.js` has the tab bar, the assembly's bar and lists, Insert, the mate
panel, dragging, and `asmRegen`: each Part Studio the assembly uses is regenerated by the kernel when it has changed
and its meshes kept, and an instance is drawn as its part's mesh moved (`bake`), so picking and highlighting work as
in a Part Studio. Docs `jek/docs/jekcad/assemblies.md`; tests `test/node/assembly.test.mjs` and the browser suite.

The kernel keeps what each Part Studio made by the studio's tab id (`caches` in `regen`), so a tab opened again, and
an assembly of several studios, cost nothing to show. An assembly's own requests (`asmExport`, `asmMeasure`,
`asmClash`) make each studio they need, move each part by its instance's place (`trsfOf`), and leave the studio the
page last regenerated as the one picks are about. Mates also take an offset and limits (`limitPin`: a limit holds
nothing until it is passed, then holds the part at it), and connectors on edges and corners (`edgeConnector`,
`vertexConnector`). The handle on a part is `triad` in `ui/assembly.js`, drawn on the overlay through `hooks.cadOverlay`.

An instance is of a Part Studio's part (`studio`, `part`) or of another Assembly tab (`asm`): a sub-assembly, moved and
mated as one. `asmLeaves` (core) gives every part an assembly shows through its sub-assemblies, by its path of
instance ids (`outer/inner`), which is the id the view, picking, measuring, exports and drawings use; the instance at
the top of the path is what moves (`topOf`, `selInst`). A connector on a part inside a sub-assembly is kept in the
sub-assembly's frame with `leaf`, its path, and found again on that part (`connFrame`). `asmHolds` keeps an assembly
out of one it holds; `normFile` takes such a loop out of a file. The bill of materials (`bomOf` in `ui/assembly.js`,
`bomRows` and `bomCsv` in `core/drawing.js`) counts parts through the sub-assemblies by Part Studio and part.

## Drawings

A Drawing is a third kind of tab (`normDrawing` in `core/drawing.js`): what it is of (a Part Studio, one of its
parts, or an Assembly), its sheet and scale, its views, its dimensions and its title block. The kernel projects each
view with OpenCascade's hidden-line removal (`drawingViews`: runs of points that show and that are hidden), and finds
what a dimension holds to (`drawLocate`: a corner or a round edge by the kernel's reference, so it follows the model).
An end of a length can also be a place on an edge, by the optional `at` beside its `ref` (`normEnd`): `centre`, a round
edge's centre, or `cut`, where the plane of the section the view shows crosses the edge, with `side` (a direction in the
part's own frame) telling two crossings of one edge apart; an angle's end can also be `rim`, the end of a round edge seen from the side,
where a cone's outline ends. A diameter or radius on a Hole feature has the optional `firm` in its `ref` instead: the same
edge by its faces' firm names (`holeRef`, `holeEdge`), used before `faces`; one saved without it is found as before. Such a ref names a Hole feature's faces by the sketch point the
hole stands on (`firmOf` in the kernel: `h1.@p0.w`), because the names the kernel gives them are a count by position and
change hands when a hole moves past another; `cutCorners` offers no corner whose edge has no such firm name.
`core/drawing.js` is pure: the layout (third angle, the largest usual scale that fits), each dimension's lines
(`dimGeom`), the whole sheet drawn through a pen (`drawSheet`), and the PDF written with no library (`pdfOfSheet`,
Helvetica, lines as lines). `ui/drawing.js` draws the sheet on the overlay canvas (`hooks.cadSheet`), and has the
dimension tool, dragging of views and dimensions, and the side panel. The PDF is an export behind `accountGate`
(`exportPdf` in `io/files.js`).

A drawing has `sheets` (each its paper, scale, views, dimensions, `notes`, `balloons` and `bom`) and `at`, the one
open. A sheet made since 24 Dec 2026 is `tidy`: laid out by `tidyLayout` (room for sizes and names, clear of the title block
and the list, views kept in line unless `free`); one without the mark is laid out as it always was, which
`test/node/tidy.test.mjs` holds it to. A tidy sheet also leaves out the hidden lines that lie on others (`hiddenAlone`) and
draws one centre mark a centre (`marksOf`); `test/node/steps.test.mjs` holds an older one's PDF and DXF to what they were. The open sheet's fields are read and written through the drawing itself (`sheetAccess`: accessors that are not
kept, so a file holds only `sheets`), so the code that works on one sheet works on the drawing; `sheetOf(D, k)` is the
drawing with another sheet open, for writing it. A dimension can carry `tol` (`sym`, `dev`, `lim`, `fit`) and text
before and after it (`tolText`). The PDF has a page per sheet (`pdfOfSheets`), the DXF the sheets side by side
(`dxfOfSheets`); `drwPages` in `ui/drawing.js` makes each sheet's views for them.

The kernel's worker keeps a Part Studio that took more than 250 ms in IndexedDB (`jekcad-steps`, in
`worker/main.js`): the last step's state from `snapshot()` (parts and tools as OpenCascade's BRep text with their faces'
names; planes, sketches and threads as data) by its key, the hash of the variables and features up to it (`stepKeys`).
Before a regeneration it reads back the furthest step it holds that the kernel does not (`restore`), and `regen` takes
up from there. Only when the page's request says `keep` (`keepHere()` in `ui/pro.js`). Docs `jek/docs/jekcad/drawings.md`; tests `test/node/drawing.test.mjs` and the browser suite.

Threads (`core/threads.js`: ISO metric sizes, tap drills, clearance holes) are cosmetic. A tapped Hole is drilled at the
tap size and the kernel keeps a note of it (`S.threads`, by the hole's name and its radius, so patterns and mirrors of
it are tapped too); the Thread feature notes a thread on faces by name. `threadsOf` gives each part's threads with its
mesh (where each starts, which way it runs, how far), which the measure readout and drawings read. A drawing's
section views are cut by the kernel (`drawingViews`: the half of space on the eye's side taken away, the faces left on
the plane returned to be hatched), details are drawn from their parent's lines (`withDetails`), and the sheet is
written as a DXF as well as a PDF (`dxfOfSheet`, AutoCAD R12). A helical thread swept along a helix is valid but
booleans with it fail in this OpenCascade build; lofted through its profile at 72 places a turn
(`BRepOffsetAPI_ThruSections`, `threadCutter` in the kernel) it cuts cleanly, within a few per cent of its depth, and
that is how an optic bore's retaining-ring thread is modelled when asked (`modelThread`).

The thread table also has inch screws (UNC/UNF, `family: 'inch'`) and the threads optics are held by (SM series,
SM30, C-mount, RMS; `family: 'optics'`, no clearance hole, the bore at the minor diameter); `SCREWS` is the rest.
A Hole of kind `optic` (`opticBore` in the kernel) revolves a profile of the optic's seat, the lip and the clear
aperture; a retaining ring's thread or radial set screws (tapped holes through the wall) hold it. A Hole's `layout`
(`holeLayout`) puts its holes round each point: a cage's square (`CAGE_SIZES`), a circle or a grid. Both sets of
fields are a Hole's only when chosen (`HOLE_OPTIC`, `HOLE_LAYOUT`, `holeDefaults` in `core/doc.js`), so a Hole saved
before them gains none. Tests `test/node/optics.test.mjs` and `test/browser-optics.mjs`.

