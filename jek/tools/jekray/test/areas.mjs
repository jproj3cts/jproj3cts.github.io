/* Which tests cover which part of the code, so a change of limited scope can run a smaller batch (test/run.mjs).
   An area names source files by prefix or exact path, the Node test files that exercise them, and the groups of
   the browser suite (jekray-tests.html) that do. A source file may be in several areas; one in none, or in
   "shared", means everything is run. The browser groups are named exactly as the suite's `{ group }` rows. */
const coatingModel = ['../shared/core/coatings.js', '../shared/core/film-mats.js', '../shared/core/film-index.js', '../shared/core/metals.js', '../shared/core/coatdesign.js', '../shared/core/face-pol.js'];
export const AREAS = {
  boxes: {
    what: 'boxes: a group under a cover, its ports, its floor',
    src: ['src/core/boxes.js', 'src/ui/boxes.js', 'src/io/box-files.js'],
    node: ['boxes.test.mjs'], browser: ['Boxes'],
  },
  build: {
    what: 'the build, the module rules and the committed page',
    src: ['build.mjs', 'news.mjs', 'src/ui/news-data.js', 'thumbs.mjs', 'src/main.js', 'src/worker-main.js', 'src/worker/', 'src/page/', '../jekray.html', '../jekray-dev.html', 'package.json', 'docs.mjs'],
    node: ['overtaken.test.mjs', 'page-theme.test.mjs', 'example-search.test.mjs', 'build.test.mjs', 'part-docs.test.mjs'],
    browser: [],
  },
  bench: {
    what: 'the bench tracer and what every part does to a ray: geometry, coatings, glasses, parts and their panels',
    src: ['src/state/accuracy.js', 'src/ui/accuracy.js', 'src/core/ccd.js', 'src/engines/ccd.js', 'src/engines/wfs.js', 'src/parts/ccd.js', 'src/ui/parts/ccd.js', 'src/ui/parts/wfs.js', 'src/engines/trace.js', 'src/engines/reach.js', 'src/engines/beam-cut.js', 'src/engines/face-sum.js', 'src/engines/beam-tree.js', 'src/engines/aberration.js', 'src/engines/screen-stats.js', 'src/engines/dark.js', 'src/engines/part-light.js', 'src/engines/part-names.js', 'src/engines/detector.js', 'src/engines/polarisation.js', 'src/engines/phase-screen.js', 'src/engines/phosphor.js', 'src/ui/phosphor.js',
      'src/core/geometry.js', 'src/core/sag.js', '../shared/core/coatings.js', '../shared/core/film-mats.js', '../shared/core/film-index.js', '../shared/core/metals.js', '../shared/core/coatdesign.js', '../shared/core/face-pol.js', 'src/core/glass.js', '../shared/core/glass-catalog.js', '../shared/core/glass-trans.js', '../shared/core/glass-cat.js', 'glasses.mjs', 'src/core/glass-thermal.js', 'src/core/laser-housing.js',
      'src/core/maths.js', '../shared/core/numeric.js', 'src/core/special.js', 'src/core/format.js', 'src/core/units.js', 'src/core/colour.js', 'src/core/part-colours.js', 'src/core/freeform.js', 'src/core/lenslets.js', 'src/core/diffractive.js', 'src/core/gradient.js', 'src/core/mask.js', 'src/core/traps.js',
      'src/ui/beam-hover.js', 'src/ui/say.js', 'src/ui/when.js', 'src/ui/typed.js', 'src/ui/overlaps.js', 'src/parts/', 'src/ui/parts/', 'src/ui/render.js', 'src/ui/panel.js', 'src/ui/panels.js', 'src/ui/pointer.js', 'src/ui/picker.js', 'src/ui/rail.js', 'src/ui/group-icons.js', 'src/ui/motion.js', 'src/ui/actions.js', 'src/ui/readouts.js',
      'src/ui/light-switch.js', 'src/ui/plots.js', 'src/ui/sweeps.js', 'src/ui/finer.js', 'src/ui/sweep-audit.js', 'src/ui/drives.js', 'src/state/clock.js', 'src/engines/sweep-store.js', 'src/ui/instruments.js', 'src/ui/optimise.js', 'src/ui/heavy.js', 'src/ui/tours.js', 'src/ui/opening.js', 'src/ui/welcome.js', 'src/ui/menus.js', 'src/ui/second-press.js', 'src/ui/sweeps-window.js', 'src/ui/commands.js', 'src/ui/part-uses.js', 'src/io/figure.js', '../shared/io/pdf.js', 'src/io/recent.js', 'src/ui/news.js', 'src/ui/experimental.js', '../shared/ui/exp-window.js', 'src/ui/coat-workspace.js', 'src/io/film-coats.js', 'src/ui/menu-aim.js', 'src/core/study.js'],
<<<<<<< HEAD
    node: ['physics-qa4.test.mjs', 'physics-microlens.test.mjs', 'physics-balanced.test.mjs', 'physics-pellicle.test.mjs', 'typed-units.test.mjs', 'one-play.test.mjs', 'system-focal.test.mjs', 'group-icons.test.mjs', 'read-rows.test.mjs', 'beam-mix.test.mjs', 'sweep-ways.test.mjs', 'pdf-clip.test.mjs', 'beam-outline.test.mjs', 'field-told.test.mjs', 'sweep-ref.test.mjs', 'clock.test.mjs', 'overlap-trials.test.mjs', 'part-names.test.mjs', 'trace-behind.test.mjs', 'trace-asked.test.mjs', 'trace-ahead.test.mjs', 'trace-figs.test.mjs', 'copied-parts.test.mjs', 'fibre-mfd.test.mjs', 'physics-accuracy.test.mjs', 'physics-stops-masks.test.mjs', 'physics-spot.test.mjs', 'run-beams.test.mjs', 'physics-launch.test.mjs', 'dark.test.mjs', 'slice-bright.test.mjs', 'late-readings.test.mjs', 'plot-axes.test.mjs', 'physics-numbers.test.mjs', 'physics-choices.test.mjs', 'sweep-spread.test.mjs', 'sweep-limits.test.mjs', 'sweep-default.test.mjs', 'sweep-clock.test.mjs', 'sweep-eta.test.mjs', 'face-reach.test.mjs', 'physics-ccd.test.mjs', 'physics-ccd-gauss.test.mjs', 'physics-det-housing.test.mjs', 'physics-pdva.test.mjs', 'physics-steady.test.mjs', 'physics-det-cut.test.mjs', 'physics-tipped-fan.test.mjs', 'physics-solid-shadow.test.mjs', 'engines.test.mjs', 'trace-store.test.mjs', 'trace-taken.test.mjs', 'trace-crossing.test.mjs', 'field-keys.test.mjs', 'sweep-store.test.mjs', 'frames-budget.test.mjs', 'part-colours.test.mjs', 'physics-reels.test.mjs', 'physics-lamp-housing.test.mjs', 'physics-stl-glass.test.mjs', 'physics-glass-catalog.test.mjs', 'physics-glass-trans.test.mjs', 'physics-mirror-kinds.test.mjs', 'physics-reel-bugs.test.mjs', 'physics-qpd.test.mjs', 'physics-gain-aperture.test.mjs', 'physics-diffraction.test.mjs', 'physics-even-focus.test.mjs', 'physics-cut-focus.test.mjs', 'physics-edge-on.test.mjs', 'physics-many-faces.test.mjs', 'physics-many-sources.test.mjs', 'physics-cut-carried.test.mjs', 'physics-aberration.test.mjs', 'demos.test.mjs', 'parts.test.mjs', 'source-body.test.mjs', 'numeric.test.mjs', 'face-pol.test.mjs', 'coatdesign.test.mjs', 'coat-faces.test.mjs', 'plate-parts.test.mjs', 'physics-metal-films.test.mjs', 'zoned.test.mjs', 'grin.test.mjs', 'cyl-roll.test.mjs', 'phosphor.test.mjs', 'phosphor-line.test.mjs', 'pro-gate.test.mjs', 'optimise-stress.test.mjs', 'suppress.test.mjs', 'study-own-answer.test.mjs', 'fan-apart.test.mjs', 'figs-away.test.mjs', 'laser-housing.test.mjs'],
||||||| 5da74384
    node: ['physics-microlens.test.mjs', 'physics-balanced.test.mjs', 'physics-pellicle.test.mjs', 'typed-units.test.mjs', 'one-play.test.mjs', 'system-focal.test.mjs', 'group-icons.test.mjs', 'read-rows.test.mjs', 'beam-mix.test.mjs', 'sweep-ways.test.mjs', 'pdf-clip.test.mjs', 'beam-outline.test.mjs', 'field-told.test.mjs', 'sweep-ref.test.mjs', 'clock.test.mjs', 'overlap-trials.test.mjs', 'part-names.test.mjs', 'trace-behind.test.mjs', 'trace-asked.test.mjs', 'trace-ahead.test.mjs', 'trace-figs.test.mjs', 'copied-parts.test.mjs', 'fibre-mfd.test.mjs', 'physics-accuracy.test.mjs', 'physics-stops-masks.test.mjs', 'physics-spot.test.mjs', 'run-beams.test.mjs', 'physics-launch.test.mjs', 'dark.test.mjs', 'slice-bright.test.mjs', 'late-readings.test.mjs', 'plot-axes.test.mjs', 'physics-numbers.test.mjs', 'physics-choices.test.mjs', 'sweep-spread.test.mjs', 'sweep-limits.test.mjs', 'sweep-default.test.mjs', 'sweep-clock.test.mjs', 'sweep-eta.test.mjs', 'face-reach.test.mjs', 'physics-ccd.test.mjs', 'physics-ccd-gauss.test.mjs', 'physics-det-housing.test.mjs', 'physics-pdva.test.mjs', 'physics-steady.test.mjs', 'physics-det-cut.test.mjs', 'physics-tipped-fan.test.mjs', 'physics-solid-shadow.test.mjs', 'engines.test.mjs', 'trace-store.test.mjs', 'trace-taken.test.mjs', 'trace-crossing.test.mjs', 'field-keys.test.mjs', 'sweep-store.test.mjs', 'frames-budget.test.mjs', 'part-colours.test.mjs', 'physics-reels.test.mjs', 'physics-lamp-housing.test.mjs', 'physics-stl-glass.test.mjs', 'physics-glass-catalog.test.mjs', 'physics-glass-trans.test.mjs', 'physics-mirror-kinds.test.mjs', 'physics-reel-bugs.test.mjs', 'physics-qpd.test.mjs', 'physics-gain-aperture.test.mjs', 'physics-diffraction.test.mjs', 'physics-even-focus.test.mjs', 'physics-cut-focus.test.mjs', 'physics-edge-on.test.mjs', 'physics-many-faces.test.mjs', 'physics-many-sources.test.mjs', 'physics-cut-carried.test.mjs', 'physics-aberration.test.mjs', 'demos.test.mjs', 'parts.test.mjs', 'source-body.test.mjs', 'numeric.test.mjs', 'face-pol.test.mjs', 'coatdesign.test.mjs', 'coat-faces.test.mjs', 'plate-parts.test.mjs', 'physics-metal-films.test.mjs', 'zoned.test.mjs', 'grin.test.mjs', 'cyl-roll.test.mjs', 'phosphor.test.mjs', 'phosphor-line.test.mjs', 'pro-gate.test.mjs', 'optimise-stress.test.mjs', 'suppress.test.mjs', 'study-own-answer.test.mjs', 'fan-apart.test.mjs', 'figs-away.test.mjs', 'laser-housing.test.mjs'],
=======
    node: ['physics-microlens.test.mjs', 'physics-balanced.test.mjs', 'physics-pellicle.test.mjs', 'typed-units.test.mjs', 'one-play.test.mjs', 'system-focal.test.mjs', 'group-icons.test.mjs', 'read-rows.test.mjs', 'beam-mix.test.mjs', 'sweep-ways.test.mjs', 'pdf-clip.test.mjs', 'beam-outline.test.mjs', 'field-told.test.mjs', 'sweep-ref.test.mjs', 'clock.test.mjs', 'overlap-trials.test.mjs', 'part-names.test.mjs', 'trace-behind.test.mjs', 'trace-asked.test.mjs', 'trace-ahead.test.mjs', 'trace-figs.test.mjs', 'copied-parts.test.mjs', 'fibre-mfd.test.mjs', 'physics-accuracy.test.mjs', 'physics-stops-masks.test.mjs', 'physics-spot.test.mjs', 'run-beams.test.mjs', 'physics-launch.test.mjs', 'dark.test.mjs', 'slice-bright.test.mjs', 'late-readings.test.mjs', 'plot-axes.test.mjs', 'physics-numbers.test.mjs', 'physics-choices.test.mjs', 'sweep-spread.test.mjs', 'sweep-limits.test.mjs', 'sweep-default.test.mjs', 'sweep-clock.test.mjs', 'jack-names.test.mjs', 'scan-names.test.mjs', 'said.test.mjs', 'sweep-holder.test.mjs', 'sweep-eta.test.mjs', 'face-reach.test.mjs', 'physics-ccd.test.mjs', 'physics-ccd-gauss.test.mjs', 'physics-det-housing.test.mjs', 'physics-pdva.test.mjs', 'physics-steady.test.mjs', 'physics-det-cut.test.mjs', 'physics-tipped-fan.test.mjs', 'physics-solid-shadow.test.mjs', 'engines.test.mjs', 'trace-store.test.mjs', 'trace-taken.test.mjs', 'trace-crossing.test.mjs', 'field-keys.test.mjs', 'sweep-store.test.mjs', 'frames-budget.test.mjs', 'part-colours.test.mjs', 'physics-reels.test.mjs', 'physics-lamp-housing.test.mjs', 'physics-stl-glass.test.mjs', 'physics-glass-catalog.test.mjs', 'physics-glass-trans.test.mjs', 'physics-mirror-kinds.test.mjs', 'physics-reel-bugs.test.mjs', 'physics-qpd.test.mjs', 'physics-gain-aperture.test.mjs', 'physics-diffraction.test.mjs', 'physics-even-focus.test.mjs', 'physics-cut-focus.test.mjs', 'physics-edge-on.test.mjs', 'physics-many-faces.test.mjs', 'physics-many-sources.test.mjs', 'physics-cut-carried.test.mjs', 'physics-aberration.test.mjs', 'demos.test.mjs', 'parts.test.mjs', 'source-body.test.mjs', 'numeric.test.mjs', 'face-pol.test.mjs', 'coatdesign.test.mjs', 'coat-faces.test.mjs', 'plate-parts.test.mjs', 'physics-metal-films.test.mjs', 'zoned.test.mjs', 'grin.test.mjs', 'cyl-roll.test.mjs', 'phosphor.test.mjs', 'phosphor-line.test.mjs', 'pro-gate.test.mjs', 'optimise-stress.test.mjs', 'suppress.test.mjs', 'study-own-answer.test.mjs', 'fan-apart.test.mjs', 'figs-away.test.mjs', 'laser-housing.test.mjs'],
>>>>>>> fix4-use
    demos: true,
    browser: ['Working on the bench', 'Materials and dispersion', 'Paraxial optics', 'Geometric tracing', 'Fresnel, coatings and polarisation', 'Thin-film coatings', 'Optical path and interference', 'Gaussian beams',
      'Stops and masks on the field', 'Measurements and the ray fan', 'Off-axis apertures, near and far', 'Tolerancing', 'System, absorption and screens', 'A beam across an element’s edge',
      'Working with several elements', 'Tracing', 'Aberrations', 'Masks as ideal lenses', 'Optimising several parameters', 'Optimiser stress', 'Heights', 'Surfaces: holes, stacks and mirror coatings', 'JEKfilm coatings on the faces', 'Parts in their own colours', 'Finding the way about', 'Smoothness', 'Sweeps in layers', 'Sweep store', 'What people met on the bench'],
  },
  field: {
    what: 'the diffracted field: propagation, the close-up, vector focusing, coherence and the 3D field volume',
    src: ['src/engines/field.js', 'src/engines/field2d.js', 'src/engines/field-wasm.js', 'src/engines/field-wasm-bin.js', 'src/engines/field-gpu.js', 'src/engines/field-card.js', 'src/engines/field-gpu-wgsl.js', 'src/ui/field-card.js', 'wasm.mjs', 'wasm/', 'src/engines/diffraction.js', 'src/engines/closeup.js', 'src/engines/vector-focus.js', 'src/engines/pupil-sum.js', 'src/engines/volume.js', 'src/engines/phase-screen.js',
      'src/core/beams-hom.js', 'src/core/coherence.js', 'src/ui/closeup.js'],
    node: ['volume-cavity.test.mjs', 'field-fibre-loop.test.mjs', 'volume-power.test.mjs', 'demos.test.mjs', 'field-tabs.test.mjs', 'mean-field-sent.test.mjs', 'physics-slits.test.mjs', 'physics-edges-exact.test.mjs', 'physics-tipped-pol.test.mjs', 'sweep-field.test.mjs', 'field-wasm.test.mjs', 'field-keys.test.mjs', 'frames-budget.test.mjs', 'physics-gain-aperture.test.mjs', 'physics-diffraction.test.mjs', 'physics-even-focus.test.mjs', 'physics-cut-focus.test.mjs', 'physics-edge-on.test.mjs', 'physics-many-faces.test.mjs', 'physics-many-sources.test.mjs', 'physics-cut-carried.test.mjs', 'physics-aberration.test.mjs', 'physics-stops-masks.test.mjs', 'physics-spot.test.mjs', 'physics-launch.test.mjs', 'map-mean.test.mjs', 'trap-small.test.mjs'],
    browser: ['Physical optics propagation', 'Aberrations and the 2D field', 'The 2D field on the graphics card', 'Diffraction and MTF', 'The field on a screen', 'Interference', 'Close-up: standing waves',
      'Double slits, slit combs and hard-edged masks', 'Polarisation across the field', 'Vector focusing at high NA', 'Coherence and beam quality', 'Higher-order beams and phase masks',
      'The close-up', 'Dipole traps', 'The field in 3D', 'Off-axis apertures, near and far', 'Stops and masks on the field'],
  },
  cavity: {
    what: 'cavities: finding them, their modes, the field they build, lasers that settle',
    src: ['src/engines/cavity.js', 'src/engines/gauss-cavity.js', 'src/engines/pd-cavity.js', 'src/ui/panel-cavity.js', 'src/parts/gain.js', 'src/ui/parts/gain.js'],
    node: ['cavity-mode-figures.test.mjs', 'physics-cavity-sidebands.test.mjs', 'ghost-cavity.test.mjs', 'demos.test.mjs', 'physics-particle-cavity.test.mjs', 'physics-laser-loop.test.mjs', 'drawn-strength.test.mjs', 'physics-servo.test.mjs', 'physics-loop-steps.test.mjs', 'physics-loop-sensitivity.test.mjs'],
    browser: ['What is worked out, and what is not', 'Cavities: finding them and their Gaussian mode', 'Cavities: the field they build up', 'Cavities: their own modes (Fox and Li)', 'Lasers that settle', 'Optical path and interference'],
  },
  fibre: {
    what: 'fibre networks and their parts, electronics, modulators, pulses, vapour cells and nonlinear crystals',
    src: ['src/engines/cycle-light.js', 'src/engines/fibre.js', 'src/core/bend.js', 'src/core/fbg.js', 'src/engines/fibre-face.js', 'src/engines/elec.js', 'src/engines/steady.js', 'src/engines/travel.js', 'src/engines/one-look.js', 'src/engines/drive-reach.js', 'src/core/fastdrive.js', 'src/core/waveform.js', 'src/core/many-clocks.js', 'src/core/wave-at.js', 'src/engines/loop.js', 'src/engines/pulse.js', 'src/engines/pic.js', 'src/core/cells.js', 'src/core/crystals.js', 'src/core/nlc.js',
      'src/core/zeeman.js', 'src/core/modulators.js', 'src/core/pulses.js', 'src/ui/elec.js', 'src/ui/pic.js',
      'src/parts/fibre.js', 'src/parts/fcomp.js', 'src/parts/link.js', 'src/parts/elec.js', 'src/parts/aom.js', 'src/parts/eom.js', 'src/parts/cell.js', 'src/parts/crystal.js', 'src/parts/nlc.js', 'src/parts/pic.js', 'src/parts/detector.js', 'src/parts/gain.js',
      'src/ui/parts/fibre.js', 'src/ui/parts/fcomp.js', 'src/ui/parts/link.js', 'src/ui/parts/elec.js', 'src/ui/parts/aom.js', 'src/ui/parts/eom.js', 'src/ui/parts/cell.js', 'src/ui/parts/crystal.js', 'src/ui/parts/nlc.js', 'src/ui/parts/pic.js', 'src/ui/parts/detector.js'],
    node: ['reading-when.test.mjs', 'one-play.test.mjs', 'cycle-light.test.mjs', 'mounts-still.test.mjs', 'turn-rate.test.mjs', 'steady-kept.test.mjs', 'loop-sweep.test.mjs', 'servo-hold.test.mjs', 'loop-light.test.mjs', 'overtaken.test.mjs', 'one-look.test.mjs', 'time-bugs.test.mjs', 'clipped-loop.test.mjs', 'waveform.test.mjs', 'physics-clip-many.test.mjs', 'physics-clip-edges.test.mjs', 'physics-scope-band.test.mjs', 'physics-upconverter.test.mjs', 'scope-view.test.mjs', 'drive-readings.test.mjs', 'physics-two-colours.test.mjs', 'physics-modulators.test.mjs', 'compact-instruments.test.mjs', 'drive-reach.test.mjs', 'face-sum.test.mjs', 'demos.test.mjs', 'cell-plan.test.mjs', 'physics-gain-aperture.test.mjs', 'physics-fbg.test.mjs', 'suppress.test.mjs', 'arrival-field.test.mjs', 'physics-field-readers.test.mjs', 'physics-elec-regimes.test.mjs', 'physics-drive-parity.test.mjs', 'physics-smooth-readings.test.mjs', 'physics-servo.test.mjs', 'physics-loop-steps.test.mjs', 'physics-loop-sensitivity.test.mjs', 'physics-loop-bench.test.mjs', 'servo-says.test.mjs', 'worker-errors.test.mjs', 'net-readings.test.mjs'],
    browser: ['Gratings, fibres, detectors, crystals, filters and gain', 'Fibre networks', 'Fibre extras', 'Modulators and beat notes', 'Sources split from one laser', 'Short pulses',
      'Atomic vapour cells', 'Nonlinear crystals', 'Lasers that settle', 'Custom components', 'Feedback loops'],
  },
  io: {
    what: 'files and links: opening, saving, sharing, lens files, CAD, merging, packs and modules, the AI guide',
    src: ['src/io/', '../shared/core/bench-place.js', '../shared/core/folders.js', '../shared/ui/folder-window.js', '../shared/test/folder', '../shared/io/merge.js', '../shared/core/part-words.js', 'part-words.mjs', 'src/state/slim.js', 'src/core/nudge.js', '../shared/core/src-tag.js', 'src/core/exercise-benches.js', 'src/ui/challenge.js', 'src/core/exercises.js', 'src/io/tasters.js', 'src/core/tasters.js', 'src/core/packsig.js', 'headless.mjs', 'cli.mjs', 'src/engines/mods.js', 'src/state/packs.js', 'src/state/drawings.js', 'src/ui/part-icon.js', 'src/ui/tabs.js', 'src/ui/drawings.js'],
    node: ['share-slim.test.mjs', 'headless.test.mjs', 'merge.test.mjs', 'zmx-cb.test.mjs', 'zmx-nms.test.mjs', 'cad-export.test.mjs', 'lens-stock.test.mjs', 'nudge.test.mjs', 'landing.test.mjs', 'usage.test.mjs', 'usage-funnel.test.mjs', 'exercises.test.mjs', 'pro-gate.test.mjs', 'packsig.test.mjs', 'suppress.test.mjs', 'keep.test.mjs', 'cloud-save.test.mjs'],
    browser: ['Import, files and tools', 'Projects written elsewhere, and the AI guide', 'Share links', 'Tabs and link planes', 'Part packs', 'Modules', 'Exercises', 'Optimiser stress'],
  },
  view3d: {
    what: 'the 3D view, STL objects, mates and the field drawn in 3D',
    src: ['src/ui/view3d.js', 'src/ui/line-art.js', 'src/core/line-edges.js', 'src/core/looks.js', 'src/core/bench-size.js', 'src/core/mirror-coat.js', 'src/core/net-size.js', 'src/core/cable-route.js', 'src/ui/rf-lens3d.js', 'src/core/stl.js', 'src/core/topview.js', 'src/core/part-solids.js', 'src/core/part-docs.js', 'src/core/holders.js', '../shared/core/step.js', '../shared/io/step-reader.js', 'src/io/step.js', 'src/parts/stl.js', 'src/ui/parts/stl.js', '../../assets/vendor/occt-import-js/',
      'src/core/mates.js', 'src/ui/mate3d.js'],
    node: ['bench-size.test.mjs', 'line-edges.test.mjs', 'volume-focus.test.mjs', 'net-size.test.mjs', 'cable-route.test.mjs', 'compact-instruments.test.mjs', 'instrument-power.test.mjs', 'instrument-front.test.mjs', 'instrument-more.test.mjs', 'physics-mirror-coat.test.mjs', 'physics-film-index.test.mjs', 'physics-looks.test.mjs', 'zoned.test.mjs', 'step-import.test.mjs', 'cloud-files.test.mjs', 'pro-gate.test.mjs', 'keep.test.mjs', 'mates.test.mjs', 'model-convert.test.mjs', 'holder.test.mjs'],
    browser: ['The 3D view', 'STL objects', 'The field in 3D', 'Mates and groups in 3D'],   // The 3D view is two groups of that name
  },
  'lens-design': {
    what: 'the Optics designer: its page and .optic files, the benches using them, assemblies, the sequential engine, analyses, optimiser, tolerancing, drawings, report',
    src: ['src/engines/lens-', 'src/core/assembly.js', 'src/io/designs.js', 'src/io/optic-files.js', 'src/ui/lens-', 'src/ui/assembly.js', '../shared/ui/pro.js', 'src/core/part-make.js', '../shared/core/film.js', '../shared/core/film-band.js', '../shared/core/film-worst.js', '../shared/core/stack-read.js', '../shared/core/film-tol.js', '../shared/core/film-make.js', '../shared/io/film-pages.js', '../shared/test/film-pages.test.mjs', '../shared/test/film-band.test.mjs'],
    node: ['lens-', 'face-reach.test.mjs', 'optimise-stress.test.mjs', 'assembly.test.mjs', 'cad-export.test.mjs', 'zmx-cb.test.mjs', 'zmx-nms.test.mjs', 'pro-gate.test.mjs'],
    browser: ['Surfaces: holes, stacks and mirror coatings', 'Import, files and tools', 'The Optics designer', 'The Optics designer and its files', 'The Optics designer and the workspaces'],
  },
  rf: {
    what: 'RF: horns, antennas, metal and dielectric parts, graded and zoned lenses, the RF designer',
    src: [...coatingModel, 'src/core/rf.js', 'src/core/antenna.js', 'src/core/horns.js', 'src/core/grin.js', 'src/engines/rf-design.js', 'src/engines/rf-sweep.js', 'src/engines/antenna-field.js',
      'src/ui/rf-workspace.js', 'src/ui/rf-report.js', 'src/ui/rf-lens3d.js', 'src/parts/rf.js'],
    node: ['rf-antenna.test.mjs', 'rf-design.test.mjs', 'optimise-stress.test.mjs', 'rf-parts.test.mjs', 'rf-print.test.mjs', 'antenna.test.mjs', 'grin.test.mjs', 'zoned.test.mjs'],
    browser: ['RF: millimetre-wave quasi-optics', 'RF parts on the bench', 'The RF designer'],
  },
  scripts: {
    what: 'scripts run against the bench, in JavaScript or Python (Pyodide, vendored), in the script worker or on the page',
    src: ['../shared/core/datafiles.js', 'src/ui/scripts.js', 'src/ui/script-calls.js', 'src/ui/python.js', 'src/page/script-worker.js', '../../assets/vendor/pyodide/'],
    node: ['scripts-python.test.mjs', 'scripts-worker.test.mjs', 'data-export.test.mjs', 'pro-gate.test.mjs'],
    browser: ['Scripts', 'Data export'],
  },
  data: {
    what: 'data export: the file writers (zip, CSV, JSON, Excel, NumPy, MATLAB), the bench’s numbers gathered, File › Export data, a script’s save(); video and GIF (the GIF encoder, the WebM and MP4 writers, the recorder)',
    src: ['../shared/core/datafiles.js', 'src/engines/data-export.js', 'src/io/data-export.js', 'src/core/gif.js', 'src/core/video-file.js', 'src/io/video.js'],
    node: ['datafiles.test.mjs', 'data-export.test.mjs', 'pro-gate.test.mjs', 'headless.test.mjs', 'gif.test.mjs', 'video-file.test.mjs'],
    browser: ['Data export', 'Scripts'],
  },
  scatter: {
    what: 'light scattered by one particle: Lorenz–Mie, the dipole array, a focus as plane waves, the Scattering tab and its worker; the Particle part and its scattered light on the bench',
    src: ['../shared/core/metals.js', 'src/core/mie.js', 'src/core/dda.js', 'src/core/linmemo.js', 'src/core/scatter.js', 'src/engines/scatter.js', 'src/engines/scatter-cavity.js', 'src/engines/scatter-pupil.js', 'src/engines/scatter-light.js', 'src/engines/scatter-field.js', 'src/parts/particle.js', 'src/ui/parts/particle.js', 'src/ui/scatter.js'],
    node: ['trap-play.test.mjs', 'physics-scatter.test.mjs', 'physics-scatter-linear.test.mjs', 'physics-scatter-field.test.mjs', 'physics-particle.test.mjs', 'physics-particle-cavity.test.mjs', 'physics-particle-pupil.test.mjs', 'particle-from-screen.test.mjs', 'physics-rising.test.mjs', 'demos.test.mjs', 'parts.test.mjs', 'pro-gate.test.mjs', 'data-export.test.mjs'],
    browser: ['Scattering by a particle', 'Dipole traps'],
  },
  site: {
    what: 'the site pages (their shared nav and jek.css stamp), the documentation pages and the data they are built from',
    src: ['../../../.github/scripts/release-', '../../assets/js/release-notes.js', '../../assets/css/docs.css',
      '../../docs/', '../../../_data/', '../jekray-ai-guide.md', '../../../_includes/', '../../../_layouts/', '../../../jek/', '../../../index.html', '../../../404.html', '../../../_config.yml', '../../../assets/', '../../../jekray/'],
    node: [],
    browser: ['Projects written elsewhere, and the AI guide'],
  },
  // files everything rests on: a change here runs the whole suite
  shared: {
    what: 'shared foundations: the data model, the project, the page boot, the registry, constants, hooks and the worker shim',
    src: ['src/state/elements.js', 'src/state/project.js', 'src/state/params.js', 'src/state/tabs.js', 'src/parts/registry.js', 'src/ui/parts/registry.js', 'src/ui/boot.js',
      'src/core/constants.js', 'src/core/hooks.js', '../shared/core/runtime.js', '../shared/core/limits.js', '../shared/core/exp-list.js', '../shared/core/app-hooks.js', '../shared/io/account.js',
      '../shared/ui/dom.js', '../shared/io/usage.js', 'style.css', '../shared/core/numeric.js', '../shared/test/numeric.test.mjs', '../shared/worker/shim.js', '../shared/test/worker-shim.test.mjs',
      '../shared/base.css', '../shared/build.mjs', '../shared/lint.mjs', '../shared/vendor/', '../jekray-tests.html', 'test/areas.mjs', 'test/ci-parts.mjs', 'test/weights.json', 'test/direct.mjs', 'test/run.mjs'],
    node: ['*'],
    browser: ['*'],
  },
};

/* files that need no test of their own: notes, ignore rules, pictures, the test runner's own records */
const QUIET = /^test\/usersim\/|(^|\/)(\.gitignore|README\.md|\.runs\.json|[^/]*\.(png|jpg|svg|mp4|pdf|ico))$/;
/* the areas a list of changed files (paths relative to jek/tools/jekray) falls in: { areas, node } with the areas (null
   for "everything") and any Node test files changed themselves (run as they are) */
export function areasOf(files) {
  const out = new Set(), node = new Set();
  for (const f of files) {
    if (QUIET.test(f)) continue;
    if (/^test\/node\/[^/]+\.test\.mjs$/.test(f)) { node.add(f.slice('test/node/'.length)); continue; }
    if (f.startsWith('../demos/')) { out.add('bench'); out.add('io'); continue; }       // the example benches: traced by the demos test, opened by the import tests
    const hit = Object.entries(AREAS).filter(([, a]) => a.src.some(p => f === p || f.startsWith(p)));
    if (!hit.length || hit.some(([k]) => k === 'shared')) return { areas: null, node: [...node], unclaimed: hit.length ? null : f };
    for (const [k] of hit) out.add(k);
  }
  return { areas: [...out], node: [...node] };
}
/* the Node test files and browser groups for a set of areas (all of them for null), plus test files named outright */
export function planFor(areas, nodeFiles, extraNode) {
  if (!areas) return { node: nodeFiles.slice(), browser: null, full: true };
  const node = new Set(['build.test.mjs', 'part-docs.test.mjs', ...(extraNode || [])]), browser = new Set();
  for (const k of areas) {
    const a = AREAS[k]; if (!a) throw new Error('no test area called ' + k + '; the areas are ' + Object.keys(AREAS).join(', '));
    for (const n of a.node) { if (n === '*') return { node: nodeFiles.slice(), browser: null, full: true }; for (const f of nodeFiles) if (f === n || (n.endsWith('-') && f.startsWith(n))) node.add(f); }
    for (const g of a.browser) { if (g === '*') return { node: nodeFiles.slice(), browser: null, full: true }; browser.add(g); }
  }
  return { node: [...node].sort(), browser: [...browser], full: false };
}
