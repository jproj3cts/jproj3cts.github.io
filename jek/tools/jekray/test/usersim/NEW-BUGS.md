# What the fourth campaign found

The new parts, the designer's late changes, smoothness and use (`SYLLABUS-4.md`). Numbers NB-. A finding is entered once it has been reproduced by
someone who did not make the visit. Each says what happens, how to see it, and what became of it: open, fixed (with its test), or a decision for the owner.

| No. | How bad | What happens | Seen in | State |
|---|---|---|---|---|
| NB-1 | wrong | Diffracted field: past a face tipped out of the bench's plane (a pellicle, a plate, a lens tipped 20°) the power was out by up to 4%, and a glass plate lost 1 to 2% more: its s and p, turned there from the beam's, were scaled as if they were not, and the beam's shear left out of its area | script against the thin sheet's closed form and rays | fixed, `physics-tipped-pol.test.mjs` |
| NB-2 | wrong | Diffracted field: light polarised between s and p was mixed with the wrong sign at such a face (0.814 for 0.795 mW behind a polariser), and pointed the mirror image's way in a vector focus and on a particle | the same | fixed, the same and `physics-particle.test.mjs` |
| NB-3 | wrong | In Rays the wavefront sensor read a tilt 15% low, a tilt where there was none and a radius 2% low: each ray lit one pixel. A ray now brings its lenslet's whole spot | A55S; script | fixed, `physics-microlens.test.mjs` |
| NB-4 | slow | In Rays, a photodetector, camera, wavefront sensor or spectrometer in a wide round bundle took seconds to read (6.8 s for 7,651 rays): the source's pattern was made again for each ray | script, after A55S | fixed (27 ms), the same test |
| NB-5 | wording | The laser's Field line said "Not round because of ?, ?" with a pellicle or photodetector on the bench | A52P | fixed |
| NB-6 | wording | A screen's "Waist at … behind" was read as behind the screen: now "before it" or "further on" | C53P | fixed |
| NB-7 | wording | The wavefront sensor called a laser's own beam "153400 mm, converging": within a twentieth of a wave it now says flat | A55S | fixed |
| NB-8 | finding a part | The Add list's search knew nothing of "clean", "compare", or "voltage" for the waveplate and EOM | E52S | fixed, `parts.test.mjs` |
| NB-9 | wording | A plate beam splitter's panel was headed "Lens", and the list called it "Flat plate" | E52S | fixed, `plate-parts.test.mjs` |
| NB-10 | hidden | A waveplate (and any driven part) says nothing of "Set by a signal" until the bench has electronics on it | A57P, E52S | for the owner |
| NB-11 | unsaid | A new laser (2 mm radius) overfills a new photodetector (2.4 × 2.8 mm): a third of the light misses and nothing says so | A52P, A57P | for the owner |
| NB-12 | wrong | Gaussian beams lost most of their power past a microlens array (0.122 for 0.393 mW): spread out of the plane as by one lenslet; the screen's headline spoke of 47 to 160 mm "with its aberration" | A54S, A54E | fixed, `physics-qa4.test.mjs` |
| NB-13 | wrong | The Bench panel's working f/number took the whole beam for one lenslet's (f/3.8 for f/51) | A54S, A54E | fixed, same file |
| NB-14 | wrong | A screen's beam radius, waist and Rayleigh range were the first beam's to arrive, a ghost's, not the strongest's | A53P | fixed, same file |
| NB-15 | wrong | Behind crossed polarisers a photodetector read 1e-24 pW and -551 dB, the rounding of the sums | A57P, A57E | fixed, same file |
| NB-16 | wrong | A servo's error was not the bench's: "200 nV" with the detector 72 µV off its setpoint | B52P | fixed, same file |
| NB-17 | slow | A servo's gain changed traced the whole bench again (25 to 45 s in the laser lock) | D52P | better by a third: the light is kept (`servo-says.test.mjs`). What is left is the photodiode's 23 levels and the run in time |
| NB-18 | unsaid | "Airy radius 0 mm" on 2D profiles; a second beam of an unpolarised laser left out of the profiles unsaid; "a few percent out" where a fifth of the light was missing | A54S, B54P | fixed |
| NB-19 | wrong | Grouping parts that stand in holders loses the holders: a group is one level deep, so a mounted optic in a group with others is no longer one part (24 names and height notes over each other for 3 parts), and Ungroup takes every holder to pieces | F9E | for the owner: a second level of group, so holders stay whole |
| NB-20 | wrong | The Bench panel's working f/number of a laser with a small waist was its waist over the focal length (f/20063); it is now the beam's own cone past the last part | B53P | fixed, `physics-qa4.test.mjs` |
| NB-21 | wrong | A telescope a hair off afocal, its radii typed to a few figures, had an EFL of 231358000 mm and its image plane 29 km away | C54E | fixed, `lens-design.test.mjs` |
| NB-22 | unsaid | A waveplate's phase delay left out what its signal adds; Electronics now says it with its signal | A57E | fixed, `physics-qa4.test.mjs` |
| NB-23 | missing | A design lit by a laser showed whether the light is within its conditions in Rays alone | C53S | fixed, browser check |
| NB-24 | wrong | "Parts overlapping: Field 0° and Field 5°" for the sources Use on a bench places | C53S | fixed, `physics-qa4.test.mjs` |
| NB-25 | small | 0 mA and 0 V while the field is worked out; the last optimiser run's curve left up in a new one; the scan's line of values under its buttons; the search's "edge" finding the wedged sampler first | A53E, B55E, B51Q, E52N | fixed |
| NB-26 | wrong | A mirror in a holder, its angle swept or turned by hand on a slow bench, ended up to 15 µm off its place: what sets its holder was shared with the copy the worker's light is taken up behind | D54E | fixed, `trace-behind.test.mjs` |
| NB-27 | wrong | Light past one small lens was sent whole through the next one it missed too (0.042 mW beside them for 0.13), and "170% lands on it" | D51S | fixed, `physics-qa4.test.mjs` |
| NB-28 | wrong | Wavefront error on a screen's Rays tab had the opposite sign to the Aberrations tab's; now positive where the light leads, on both | G5S | fixed |
| NB-29 | wrong | A spectrum set to 20 dB a division drew its lines every 50 dB | E53E | fixed, `plot-axes.test.mjs` |
| NB-30 | unsaid | A link to a bench with a sweep, opened by someone new, gave no sign of the sweep: the shared bench's bar, with Play, is now shown to everyone | H4S | fixed. The Sweeps panel is not reopened: for the owner |
| NB-31 | wrong | Blank "Outside N-BK7's range" rows stayed after a wavelength was typed while a sweep played | H4S | fixed |
| NB-32 | wrong | The diffracted field's notice stayed over Gaussian beams in 3D; "Undone: …" named the step before; both Copy buttons read Copied; a field plot's words named the wrong colour | D51S, J3D, F9E, H4S, G5S | fixed |
| NB-33 | unsaid | A part let go of on a slow bench: the wait for the light on its way had no bar | D51S | fixed |
| NB-34 | wrong | A wavefront sensor read 12 nm of spherical aberration from a flat beam wider than itself: the light of the lenslets just past its edge was left out of the outer spots | B53Q, D54D | fixed, `physics-microlens.test.mjs` |
| NB-35 | wrong | With noise on, one faint spot at the edge moved the pupil's middle, and a lens's curve read as 0.23 mrad of tilt | D54D | fixed, `physics-microlens.test.mjs` |
| NB-36 | unsaid | In Gaussian beams a wavefront sensor leaves out the lenses' aberration without a word, and the optimiser on it called a bench flat. The reading now says what it is read from and whose aberration is not in it | B53Q, B55Q | fixed, `physics-microlens.test.mjs` |
| NB-37 | wrong, unsaid | The panel worker's ten: the sensor's panel follows typing; a setting past a part's range is held at once; readings worked out off the page, once a step; a late picture greyed; a frame in the sensor's shape; 0 for rounding; Silvered faces says why; Paste here on the grid; a wire refused says why | A58E, D53E, E54Q and others | fixed, each with its test |
| NB-38 | wrong, unsaid | The use worker's fourteen: holders straight in a save made while a sweep plays; clear radii still followed on a placed design; no false "not saved"; the panel stays when a holder is chosen; port names readable in both themes; a drag marks no text; the scale bar clear of the map; which face comes first when an end lens goes; seconds a step on a slow sweep, and more | several | fixed, each with its test |
| NB-39 | unsaid | A wavefront sensor behind a microlens array read "flat, Strehl 0.940" at Draft from a field the source's own notes called too coarse. Its Readout now says so, with no Strehl ratio and no "flat" then | D53E | fixed, `qa4-light.test.mjs` |
| NB-40 | wrong | The optimiser said "settled" part way along a valley | B55Q | fixed, `qa4-light.test.mjs`: it starts afresh from its best until that gains nothing, and says when it ran out first |
| NB-41 | wrong | Tolerance trials: "90% within" and "worst" looked at one side only, and called the best power the worst | E8E | fixed, `qa4-light.test.mjs` |
| NB-42 | wrong | Unpolarised rays were drawn brighter after a coated plate than before it: their two halves were stroked one over the other | A52S | fixed, `qa4-light.test.mjs`, in 2D and 3D |
| NB-43 | wrong | A menu item that is off showed a tick while the pointer was on it | F4S | fixed, `shared/base.css` |
| NB-44 | rough | The designer's Solve box moved from below its button to above it as a longer kind was chosen; "0 of 0 traces" as a search began; a plot's title lost its unit when cut short; "+0 mm" with a bar in Sensitivity | C55D, B55Q, E54Q, E8E | fixed |
| NB-45 | wrong | A sampler's wedge box kept 20° on a plate too thin for it (drawn and traced at 4°), and emptied it became 0 | A58E, A58D (second round) | fixed, `qa4-light.test.mjs` |
| NB-46 | wrong | A lenslet's radius of 0 was "Limited to 7 or more", 7 being what a new one has; a wavefront sensor's plate could be thinner than its lenslets are deep; sizes of a thousand kilometres were taken | A58D (second round) | fixed, `qa4-light.test.mjs` |
| NB-47 | wrong | What a number was limited to stayed where its box had been when the panel scrolled to the next, beside another setting | A58E, A58D (second round) | fixed: it goes with its box |
| NB-48 | slow | A sensor picked while a cycle played in the diffracted field had its steps' readings asked for one at a time, as each came round: some of 49 were still missing a minute on, and the bar said only "Computing the field" | D53S (second round) | fixed: in turn on the render workers, counted, with the time left; `jekray-tests.html`, Smoothness |
| NB-49 | wrong | An optimiser of two settings that stopped in a narrow valley said "settled" with no word that a better place could lie elsewhere in the ranges | B55P (second round) | the words fixed, `sweep-spread.test.mjs`; the search itself is in PLANS.md, Known problems |
| NB-50 | wrong | Unpolarised rays were still drawn brighter past a pellicle: pieces of no length on its film kept the two halves from being paired (NB-42 mended glass only) | A52E (second round) | fixed, `qa4-light.test.mjs` |
| NB-51 | wrong | A part duplicated or copied as its sweep played was copied from where the sweep had it at that instant | E11S (second round) | fixed, `jekray-tests.html`, Smoothness |
| NB-52 | wrong | On tab moved an optic and left its mount and post behind | E11S (second round) | fixed, the same check |
| NB-53 | wrong | The wavefront sensor called its reading not to be trusted, and asked for more points, where only the light's faint edge ran past the grid: at the most points there was no way out, and the reading was the same to 0.1 nm (NB-39's own fault) | B53E (second round) | fixed: said apart, `qa4-light.test.mjs` |
| NB-54 | wrong | Sensitivity's "worst case if every tolerance went the wrong way at once" was the separate changes added up; two settings that act together did 27% more | E8P (second round) | the words fixed |
| NB-55 | rough | The note about the bench you had stayed up when that bench was opened again; a pellicle's reflectances near nothing ran to eight decimals beside an exponent | E11S, A52E (second round) | fixed |
| NB-56 | wrong | The whole menu bar went red under the pointer in a narrow window or on a bench with a long name: a class it takes on there was the close button's too | E53N, D51N (second round) | fixed, `bar-classes.test.mjs` |
| NB-57 | wrong | A balanced detector past its limit: the Oscilloscope's DC line said -18.64 V where the trace and Figures said -10 V, and a fibre one with the more light on its minus input still gave a signal to noise | E53N (second round) | fixed, `physics-balanced.test.mjs` |
| NB-58 | rough | A sensor's help named a Frame tab, now its Readout; Copy in the Share window shrank to Copied and moved the buttons beside it | E53N, H4E (second round) | fixed |
| NB-59 | wrong | Aberrations' best focus gave one edge of the field's shift as if it were both: 559 um further on, with the other edge 973 um the other way | G5E (second round) | fixed, `best-focus.test.mjs` |
| NB-60 | wrong | Optics designer: a telescope's automatic focus put the image plane 29 km off, the layout lost its lenses, and it read f/23140000 beside "afocal": refused where the design is solved and not where it is read back | C54P (second round) | fixed, `lens-design.test.mjs` |
