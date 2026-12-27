# JEKfilm

The JEK coating designer: one thin-film coating at a time, kept as a `.jekfilm` file or in the cloud beside the
benches that use it. Served as `jek/tools/jekfilm.html`, built from the sources here as JEKion is.

- `node build.mjs` writes `../jekfilm.html`, `../jekfilm-dev.html`, `src/main.js` and `src/worker-main.js` (commit them); `--check` says
  whether they are current. The modules in `order.json` are joined into one scope with the lint in `../shared/`: unique
  top-level names, imports from where a name is declared, nothing run at load but `ui/boot.js`.
- The build inlines `../shared/base.css` followed by JEKfilm’s `style.css`.
- All five apps use `../shared/core/src-tag.js` to read the source of a visit.
- JEKfilm, JEKion and JEKray use the numerical helpers and data writers in `../shared/core/numeric.js` and `../shared/core/datafiles.js`.
- JEKfilm and JEKray share the stack model, metal tables, polarisation and optimiser in `../shared/core/`
  (`coatings.js`, `metals.js`, `face-pol.js` and `coatdesign.js`). The merit, the means and the extremes the page gives are
  `film-band.js`'s, over the whole band and every angle judged: read at as many wavelengths and angles as the stack needs (`readCoat`,
  checked against twice as many; a page asks for the same reading from several places and has it once), the means by rules exact for
  smooth curves (`evenMean` along the band, `curtisRule` over the angles, split where the substrate reflects everything), the largest and smallest
  (`bandWorst`) sought between the points by `film-worst.js`: from the two sums of waves whose ratio R is, which have no narrow line in them
  whether the stack absorbs or not, each line found as a root of the lower one, followed from angle to angle and then read. `stack-read.js` is the stack model again for many
  readings of one stack, `stackR` to twelve figures, with a sine and cosine quicker than a browser's (`sinCos`). A tolerance run is read where its design is. JEKray's RF designer and lens workspace keep `coatMerit` and
  `coatSummary`, which a shared test holds to their figures.
- The makers’ glass catalogues in `../shared/core/glass-catalog.js`, `glass-trans.js` (their measured transmission) and `glass-cat.js` supply additional substrates. `subOutOfRange` flags wavelengths beyond the fitted range.
- JEKfilm builds and runs its suite without any sibling source. From the site root run
  `node .github/scripts/test-isolated.mjs jekfilm`. The shared runtime, callbacks, controls,
  account gates, reporting, cloud saving, share links and PDF writer live under `../shared/`. The designer supplies the
  account and autosave actions in `src/io/film-account.js` and its button list in `src/io/usage-clicks.js`.
- `../shared/core/film.js`: the file (`normFilm`: any input opens, no migrations), the substrates (JEKray's Sellmeier
  coefficients, copied; `.github/scripts/film-integration.test.mjs` checks them against JEKray), `filmSpec` (what coatdesign.js takes, with the glass's index at each wavelength as `nsAt`),
  `filmToCoat` (what a JEKray face takes: `normCoat` mode `stack`). RF matching layers are not JEKfilm's: they stay
  with the RF designer.
- `../shared/core/film-mats.js` holds the published films' n and k by wavelength (written by `../shared/films.mjs` from the
  refractiveindex.info database) and `film-index.js` reads them: a layer's `mat` names one, or is a table of one's own, and
  `coatings.js` `layerN` / `layerK` give any layer's index at a wavelength. A layer without `mat` has the one index `n`, and reads
  to the last bit as it did before films were held (`test/node/fixed/`). `src/core/own-table.js` reads a pasted table
  (its numbers as `typed.js` reads a box's, an unclear one refused, the lines left out named) and `src/ui/own-film.js` asks for it. Where
  each index is from, a metal's too, and which material the light is beyond, is `film.js` `indexNotes`' to say.
- `../shared/core/film-tol.js` and `film-make.js` calculate tolerances and manufacturing limits. The editor, extra optimisation tools and field plot stay in JEKfilm.
- A limit on a mean is of the mean over its wavelengths at the worst angle judged (`film-band.js` `bandMeanWorst`: the polynomial through the angles read, its top read
  itself; past a critical angle, angles of its own), so `makeLimits`, the tolerance rows, the yield and the exports have one figure. The merit's is over the angles too.
- The limits (`film-make.js`): those a person gave are the coating's (`makeLimits`), for the yield, the verdicts, the specification, the drawing note and the exports. The rest are
  suggestions (`suggestedLimits`, from the design with a margin), asked of nobody until taken (`takeLimits`); `allLimits` gives both. In the file `make.limits` are the
  values given, `make.bands` the wavelengths of those that have their own; `make.use`, from older files, says which are not suggested or are though they would not be.
  The reflectance needed on the Design tab is one of them, by the
  same name (`FILM_NEED`). `suggestWords` says where the suggestions come from. `filmCurves` goes on past the band to a limit's own wavelengths. A tolerance run keeps what each run gives
  for every one there could be, so only their wavelengths call for another.
- `../shared/io/film-pages.js` lays out the coating specification. `src/io/film-spec.js` supplies the drawing context and saves the PDF.
- The work that takes its time (the thicknesses, the needle, the materials, the tolerance run with its yield) goes through
  a worker, one piece at a time. Each is written as steps, a generator that says how far it has come
  (`../shared/core/coatdesign.js` `coatOptimising`, `film-tol.js` `filmTolerancing`, `film-make.js` `yieldValues`,
  `src/core/film-opt.js`, and `src/core/film-starts.js` for the thicknesses from several starts, seeded); `src/core/film-jobs.js` names them, `src/worker/main.js` goes through them, and
  `src/page/film-search.js` asks: the worker is the page's own script behind `../shared/worker/shim.js` (on the dev page
  `src/worker/entry.js`), ended to stop it, and where none can be started the page takes the same steps a few at a time.
  `src/ui/designer.js` (`workOn`) puts the result in only on the coating it was started from. The page's
  Content-Security-Policy has `worker-src 'self' blob:` for it.
- What a search aims at is `src/core/film-aim.js`'s: `FILM_SEARCH`, the merit alone, with no limit given (to the last bit what it was: `test/node/fixed/searches.json`), else
  `filmAim`: 1 and the largest miss in per cent while a limit is missed, by `makeLimits`, and the merit once none is. On the way it is the merit plus a smooth
  norm of the misses at the points read, so that the simplex has a slope to follow; `learn` adds the places the settled stack still misses at.
  A stack that breaks a limit met at the start is worse than any that does not (`AIM_BROKE`), so none is kept; a settling that breaks one is taken back as far as it has to be (`mend`) and done again with those
  limits held (`film-opt.js` `aimOptimising`). A limit the design cannot be judged by (a row's `why`, `film-make.js`: the substrate has no index over its wavelengths) is left out, there and in the yield.
- Every box for a number is `src/ui/num-box.js`'s, which reads it by `src/core/typed.js`. A number outside what the box can hold (`within`: `film.js` `FILM_WITHIN`,
  `film-tol.js` `TOL_WITHIN`, the ranges a file is put right to as well) is refused, never the nearest one taken, and the box stays marked (`refusals`) till something good
  or Escape. `endMoved` keeps a range's width when one end is typed past the other.
  Words half typed are entered only by leaving the box, a button or another coating; `filmWithTyped` keeps them, on a copy,
  while the page is hidden, and a search that has ended waits for the box (`boxLeft`): put back, by Escape say, its result goes in; a
  change entered, and the result is offered beside it (`offerWork`). Several cells pasted into a box are refused by its name.
- The face a coating is for (`#design=…`) goes with the design's place (`filmFor` in `io/cloud.js`), and through a reload in
  the tab's own store.
- `src/core/layer-edit.js` changes a stack by hand (a layer put in, some moved or repeated, one made of another material), carrying
  each layer whole; `madeFor` in the file is the λ₀ the layers were made for while the coating's is another (`changeFilm`, `designer.js`): a layer's index is asked for through `layerN(L, nm)` (`../shared/core/coatings.js`), and two layers are one
  material only when index, name and metal are all the same (`sameMaterial`).
- `src/ui/`: `bar.js` (toast, menus, icons, theme), `plot.js` (SVG line plots, drawn in the page's own pixels and again
  when their size changes; a colour is one thing on every plot, by class: `mean`, `s`, `p`, `median`, `tgt`, `bare`), `designer.js` (the coating, undo, the
  page; `optimiseNow`), `boot.js` (`window.JEKfilm`, `#cloud=<id>[@v]`, `#new`).
- `src/io/`: `files.js` (the autosave, `.jekfilm` save/open, the curves as CSV), `film-account.js` (the shared
  account's hooks, `filmSignIn`), `cloud.js` (open, save, the conflict, Save to the cloud through `../shared/ui/folder-window.js` into a workspace and
  folder, the picture JEKsuite shows).
- Gates: saving to the cloud, optimising, the searches, tolerancing and Export data are JEKrayPro's (`designPro`); saving a
  `.coat` file, the coating specification, putting a coating on its face (`freeWork` in `../shared/ui/pro.js`) and exporting
  the curves (`accountGate`) need a free account, which has three share links at once; opening a file and designing need nothing. The API refuses a cloud save
  without a plan (402) regardless.
- In the cloud a coating is a bench with `tool` `jekfilm` (from its content's `format`; `jek-api/src/benches.js`
  `toolOf`, `TOOLS`): it lists with the benches on JEKsuite, and no other app's file saves over it.
- Tests: `node test/run.mjs` (the build and lint, `test/node/`, then `test/browser.mjs` and `test/browser-design.mjs`
  (the second alone with `--design`) in Playwright against the stand-in API in `test/fake-api.mjs`); `--shots <folder>` keeps pictures. Saving to the cloud with two tabs, offline and
  reloaded: `node test/cloud-apps.mjs --app=jekfilm` in `../jekray` (`--only=g,h` for some scenes, `--port=N`).
