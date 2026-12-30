# JEKray bugs found while making the Instagram reels

A ledger kept by the @jeksystems reel runs (the private jek-insta repo drives JEKray headlessly in Playwright to record
reels). Each entry is something in the app itself that behaved wrongly or drew misleadingly while a reel was being
made. The owner asked (26 Nov 2026) for these to be logged, not worked around, so a weekly session in this repo can fix
them. Fix sessions: fix what you can, then mark the entry's status (fixed in <commit>, or "not a bug: <why>", or
"can't reproduce") and leave the entry in place; reel runs only add new entries at the end.

How the reels drive the app: a 540x960 css viewport (the phone layout) or 780 wide, deviceScaleFactor 1–2, swiftshader
WebGL, `window.JEKray` (serialize/load/byName/trace/metric/detector/elScreen/setView/select/view3d …), the page served
from `jek/` by `python3 -m http.server`. "Seen in" names the reel's recorder in jek-insta (vid/<name>.cjs) where useful.

Entry format: `## RB-<n>: <title>` then Status, Area, Found, What happens, Expected, Reproduce. "Confirmed" means
reproduced again on purpose; "reported" means seen once during a reel run and written up there, not re-checked.

---

## RB-1: J.select(null) does not clear the selection
- Status: fixed in b391dc7. Confirmed 25 Nov 2026.
- Fix session, 28 Nov 2026: `J.select(null)` (and `J.select()`) clears the selection, as Escape does, and answers true; a name no part has still answers false. Browser check 'RB-1' in the group 'Bugs the reels found'.
- Area: scripting API (`window.JEKray.select`), bench UI.
- What happens: after a part is dropped from the parts bar it is selected; `JEKray.select(null)` leaves it selected
  and its settings sheet open. Pressing Escape does clear it.
- Expected: `select(null)` deselects (as the API reads), like Escape.
- Reproduce: 540-wide page, empty bench, drop any part from the parts bar, run `JEKray.select(null)`: still selected.

## RB-2: J.load re-fits the view, ignoring the view in the bench
- Status: can't reproduce. Confirmed 25 Nov 2026.
- Fix session, 28 Nov 2026: on the current page `J.load` keeps the view the bench carries (tried at 540 and 780 px wide, deviceScaleFactor 1 and 2). If it comes back, add the bench's JSON here.
- Area: project load / view.
- What happens: `d = JEKray.serialize(); d.view = {cx:-2, cy:-18.6, scale:4.4}; d.benches[0].view = same; JEKray.load(d)`
  on a bench with parts: afterwards `serialize().view` is a fitted view (e.g. cx -63.7, cy 0), not the one given. With
  no parts the given view holds at first, but a moment later the empty bench is re-fitted too (cx 95.71, cy -95.71).
- Expected: a bench loaded with a view opens at that view (a saved file's view should survive save → open).
- Reproduce: as above; `JEKray.setView(v)` after the load does hold.

## RB-3: At 540 px, a part dropped on the bench lands ~50 mm from the drop point, and the bench then pans
- Status: fixed in b391dc7. Confirmed 25 Nov 2026.
- Fix session, 28 Nov 2026: the phone layout's sheet panned the bench when the new part was selected, before the drop point had been read; the point is now read first, the view put back, and the sheet then makes room without moving the part from under the pointer. Browser check 'RB-3'.
- Area: bench drop handling (phone layout), pointer → world mapping.
- What happens: a drop at a page point P (from `#bench`'s rect, view and scale, the same mapping `elScreen` uses) puts
  the part about 52 mm (≈ 228 px at scale 4.4) above where `elScreen` says P is; then the new part is selected, its
  sheet covers the lower half of the bench, and the view's cy shifts by ~52 mm. Each later drop shifts it again.
- Expected: the part lands under the pointer; opening the sheet shouldn't move parts already placed.
- Reproduce: 540x960 page, empty bench, view {cx:-2, cy:-18.6, scale:4.4}; dispatch a `drop` (dataTransfer
  'application/x-jekray-part' = 'source') at the page point of world (-54, 0); the new part's y is ≈ -52.

## RB-4: A mouse press on the parts bar's first group opens the bar's mode menu (Parts / Draw)
- Status: can't reproduce. Confirmed 25 Nov 2026.
- Fix session, 28 Nov 2026: a mouse press on the parts bar's first group opened that group at 540 and 780 px, deviceScaleFactor 1 and 2; the mode menu opened only from its own switcher. If it comes back, note the pointer type and the exact x, y pressed.
- Area: the parts bar (src/ui/rail.js), phone layout.
- What happens: at 540 px the mode switch (#palSwitch, "Parts ▾") overlaps the first group button ("Free space:
  Sources and detectors"); a real press near that button's centre opens the Parts/Draw menu (.rt-palmenu), which stays
  open over the bench while the group's flyout is used.
- Expected: no overlap; a press on a group opens only its flyout.
- Reproduce: 540x960, 2D, press the first group button at its centre with the mouse.

## RB-5: The light inside a lasing cavity is not drawn
- Status: fixed in 6708cb7 (the lasing cavity's light is traced as its own source, so it is drawn by its power in 2D and 3D). Fixed 20 Dec 2026.
- Fix session, 28 Nov 2026: the cavity work is paused by the owner, so nothing in the cavity's drawing was touched. Left for when that work resumes.
- Area: cavity rendering, 2D and 3D.
- What happens: in a lasing cavity (laser-threshold example's parts) only the thin output beam is drawn; the
  circulating beam inside the cavity is not, in 3D or 2D; on the light theme nothing inside the cavity is drawn at all.
- Expected: the intracavity beam drawn by its power, like any other beam.

## RB-6: A dead laser's microwatt seed draws at full brightness
- Status: fixed in a9db846c (the owner, 30 Dec 2026: drawn faint, against 1 mW at the least). Reported 12 and 16 Nov 2026 (vid/rleak.cjs, halve-the-pump).
- Checked, 29 Dec 2026 (main d9a7edbb): Laser threshold example, gain 0.2 (below threshold): 1.5e-7 mW out, the seed still drawn at full strength (1).
- Fix session, 28 Nov 2026: this is how the scale is built, and changing it is a design choice. Light is drawn against the bench's brightest source (`powerTop` in `ui/render.js`), so a bench whose only light is a dead laser's seed draws the seed as the brightest thing there. An absolute scale needs a reference power chosen somewhere (a bench setting); not changed without the owner's word.
- Area: drawing light by power.
- What happens: light is drawn relative to the brightest beam on the bench, so a laser below threshold (only its µW
  seed) draws the cavity as bright as a lasing one; the dead laser looks the brightest thing on the bench.
- Expected: brightness on an absolute scale, or a floor, so a dead laser looks dark.

## RB-7: The cavity's reading lags the change by a varying time
- Status: fixed in cd7dae2 (the wait); the path dependence can't be reproduced. Reported 12 and 22 Nov 2026.
- Fix session, 28 Nov 2026: the cavity is solved off the main thread, so the reading straight after a change is the last answer until the new one arrives. `await JEKray.settled()` (new) resolves when the trace is current, nothing is being worked out behind it and the readouts have been drawn; read after it. With it the laser-threshold example's coupler at 90% reads 1.19 mW by three paths (98, 95, 80, 60 then 90; straight to 90 on a fresh page; 60 then 90). The 1.0 mW from a fresh page was a reading taken before the solve had finished (1.03 straight after the change on that path). The cavity's own code was not touched (its work is paused).
- Area: cavity solve (off the main thread) and `J.detector`.
- What happens: after a mirror's reflectivity or a window's coating changes, `J.detector(...).mw` keeps the old value
  for one trace, on one bench for about 1.1 s; a cold start and a path through other settings give different numbers
  for the same setting (90% coupler: 2.2 mW after a sweep, 1.0 mW from a fresh page).
- Expected: the reading for the current settings, and the same reading whatever the path.

## RB-8: A polygon prism with clockwise corners traces inside out
- Status: fixed in 3046df7. Reported 22 Nov 2026 (vid/rachro.cjs).
- Fix session, 28 Nov 2026: a polygon prism's corners are put counter-clockwise when the part is read, so either order gives the same glass. Node test `physics-reel-bugs.test.mjs` 'RB-8'.
- Area: prism (shape polygon) tracing.
- What happens: a polygon prism whose corners run clockwise draws correctly but traces as if inside out (the beam
  bends toward the apex).
- Expected: either orientation traces correctly (normalise the winding), or the panel rejects/fixes it.

## RB-9: With the diffracted field on, rays or the envelope draw full light past a crossed polariser
- Status: can't reproduce. Reported 24 Nov 2026 (the Faraday-filter reel).
- Fix session, 28 Nov 2026: with two crossed polarisers and the diffracted field on, the rays and the envelope are extinguished past the second polariser as they are with the field off. The reel's bench had the vapour cell between them, which may be the cause: add that bench's JSON here to take it further.
- Area: drawing (rays/envelope with light.field on), polarisers.
- What happens: crossed polarisers with the field on: the photodiode reads 0, but the rays and the envelope still draw
  full light past the second polariser. The field drawing follows the reading.
- Expected: rays and envelope dimmed by what the polariser passes.

## RB-10: The Trap reading is cached and ignores the laser's power
- Status: fixed in 3394499. Reported 23 Nov 2026 (smaller-bead reel).
- Fix session, 28 Nov 2026: the key a particle's scattering run and its trap were kept under did not hold the light's power, so an answer worked out at one power was taken again at another. The power is in the key now (a screen's trap too). `J.scatter` and `J.trap` follow the laser at once and are linear in it (the levitated-nanoparticle example at 200, 400, 440 … mW). Node test 'RB-10'.
- Area: particle / optical trap (`J.scatter`).
- What happens: after the laser's power changes, `J.scatter` returns the trap depth for the old power (a 60 nm-radius
  bead at 200 mW gave 67.1, the 100 mW value); during a power ramp it returned 0. A fresh page gives the right value.
- Expected: the trap depth for the current power (linear in power).

## RB-11: The Particle's scattered fan is drawn the same brightness at every wavelength
- Status: fixed in a9db846c (the owner, 30 Dec 2026: kept visible, its strength following its colour by Mie scattering); the rest can't be reproduced. Reported 26 Nov 2026 (vid/rsky.cjs).
- Checked, 29 Dec 2026 (main d9a7edbb): `scatLevel` in `ui/render.js` is unchanged (read in the code, no pictures compared).
- Fix session, 28 Nov 2026: the scattered fan is drawn at the faintest steps that show whatever its power (`scatLevel` in `ui/render.js`), on purpose: it is many decades below the beam that drives it, and by power it would not be drawn at all. Drawing it by its own power needs a scale chosen for scattered light, which is a design choice; not changed without the owner's word. A side detector behind an N-BK7 lens read the light the lens passes, more than with no lens, at 532 and 400 nm; a Gaussian source's extra lines were traced and scattered (beams at 532, 400 and 700 nm). The reading one trace late is the page's worker catching up: `await JEKray.settled()` (cd7dae2), then read.
- Area: particle scattering, drawing.
- What happens: the scattered fan is normalised (lin or log), so blue and red look equally bright although
  `J.scatter` gives Psca(400 nm)/Psca(700 nm) = 9.7 (λ⁻⁴). Also: a real N-BK7 lens in front of the side detector made it
  read 0, and its reading lagged one trace; a source's white-light "lines" were ignored with a Gaussian source.
- Expected: scattered light drawn by its power; the detector reading the light the lens passes; lines honoured or
  the option disabled for Gaussian sources.

## RB-12: With a Gaussian beam, a stop blocks the drawn rays but the detector reads full power
- Status: fixed in 3046df7. Reported 12 Nov 2026 (chal/irisclip.cjs).
- Fix session, 28 Nov 2026: a Gaussian beam's power is now cut by the share the stop's opening lets by, in the beam the readings use as well as in the rays. A 1 mm waist-radius beam through a 0.5 mm iris reads 0.1175 mW of 1 mW on a plain photodiode (1 - exp(-2 a²/w²)), as the field gave already. Node test 'RB-12'; three example benches' snapshots moved with it (lens-aberrations, poissons-spot, youngs-double-slit: the beam after their stop now carries what gets through).
- Area: stops with gauss sources, detectors.
- What happens: a stop narrower than the beam blocks the drawn rays, but the detector after it still reads the full
  power (it needs the diffracted field to see the clipping).
- Expected: the detector's reading and the drawing agree (clip the Gaussian power, or say on the detector that it
  ignores apertures without the field).

## RB-13: Rays and the Gaussian beam disagree after a lens close to an RF horn
- Status: not a bug. Reported 12 Nov 2026 (vid/rfocus.cjs).
- Fix session, 28 Nov 2026: the two are different models and both are right for what they are. Rays are geometric optics: with the lens near the horn they come to the geometric image of its phase centre (1 mm across at the target with the rf-10ghz-pla-lens example's lens at 60 mm). The Gaussian beam diffracts, and at a 30 mm wavelength that is what the wave does: 169 mm radius at the same place. Show the beam's envelope (Light) beside the rays in a recording, and the picture agrees with the number.
- Area: rays vs Gaussian beam (RF lens antennas).
- What happens: with the lens too close to the horn the rays draw a tight bundle on the target, while the Gaussian
  beam the readout uses (`J.metric('bw')`) is 0.7 m wide.
- Expected: the drawing and the number from the same model, or both shown so they don't contradict.

## RB-14: On the dark theme the 3D view adds overlapping rays' colours (green and red wash to yellow)
- Status: fixed in cd7dae2 (dark theme); the light theme is unchanged. Reported 13 Nov 2026 (vid/rband.cjs).
- Fix session, 28 Nov 2026: on the dark theme light adds, and a colour's own overlapping rays filled its strongest channel and went on filling the others, so green and red both ended yellow. A colour's rays are now drawn once where they overlap (the brightest of them); different colours still add. Checked by eye at 532 and 633 nm, 41 rays; no automated check (the suite runs on the light theme). On the light theme overlapping colours are laid one over another, the last drawn on top, as on the 2D bench; a mix there would need a different way of drawing and was not attempted.
- Area: 3D rendering, dark theme.
- What happens: 41 overlapping rays of a 532 nm green or 633 nm red laser add up to yellow on the dark theme; on the
  light theme overlapping colours draw as a red band (a rainbow reads as pink).
- Expected: a beam keeps its hue where its rays overlap.

## RB-15: The field engine fails above about a 1° axicon base angle
- Status: not a bug (a limit, and it is said); the block's shadow can't be reproduced. Reported 22 Nov 2026 (chal/bessheal.cjs).
- Fix session, 28 Nov 2026: the round field engine holds the whole beam on at most 1024 points, so the steepest cone it can carry depends on the beam's width: for a 1 mm waist radius, about a 6° base angle (a steep surface is refined to 1024 points by itself, whatever the source's setting), and less for a wider beam: 5° was carried and 7° was not. Past that the screen's Diffraction tab says the wavefront turns faster than the grid can follow; the note now also says the field is carried on without what the surface does beyond focusing, and to raise the grid points or narrow the beam (239f894). Up to the limit the core is right: first dark ring at 30.35 µm against 30.36 for 1°. A 0.3 mm block in the Bessel zone of the bessel-beam example gives a shadow with Poisson's spot 1 mm behind it and the core back (first dark ring 31 µm) at 60 mm, at a screen. On the bench at the reel's scale a 0.3 mm shadow is under a pixel; add the reel's bench here if it is something else.
- Area: diffracted field (axicon / Bessel beams).
- What happens: with an axicon of base angle above ~1° the field engine fails; and neither the 3D field volume nor the
  2D bench shows the shadow of a block in a Bessel beam's core.
- Expected: the field for steeper axicons, or a clear message of the limit.

## RB-16: A "bare" lens coat loses 8.3% whatever its R
- Status: not a bug. Reported 12 Nov 2026.
- Fix session, 28 Nov 2026: a face whose coating is `bare` is uncoated glass, and its loss is Fresnel's for the glass: 4.2% a face for N-BK7 at normal incidence, 8.3% for the two. The R setting belongs to the `custom` and `ar` coatings and is not read for `bare`.
- Area: coatings on lenses.
- What happens: coat {mode: 'bare'} loses 8.3% through a lens regardless of the R given; {mode: 'ar', R: 0} is lossless.
- Expected: R honoured, or R hidden for bare.

## RB-17: The cavity doesn't pick out the p polarisation at Brewster's angle
- Status: fixed in 6708cb7 (the cavity picks the round trip's least-loss polarisation, so Brewster windows pick out p). Fixed 20 Dec 2026.
- Fix session, 28 Nov 2026: the cavity work is paused by the owner. Left for when that work resumes.
- Area: cavity solve with tilted windows.
- What happens: a bare N-BK7 window in a lasing cavity stops it at any tilt, even 56.6° (Brewster), where a real
  laser lases in p polarisation.
- Expected: the cavity's mode takes the polarisation with the least loss.

## RB-18: Recorded frames can show stale readouts (STILL sheets)
- Status: fixed in cd7dae2. Reported 22 Nov 2026.
- Fix session, 28 Nov 2026: `await JEKray.settled()` resolves once the trace is the bench's own, nothing is being worked out behind it (rays, field, a cavity, a particle's scattering) and the bench and the readouts have been drawn since; it answers false if 30 s (or the ms given) pass first. `J.trace()` and `J.redraw()` stay as they were (a redraw is the next frame). Browser check 'RB-18'; documented in the scripting docs.
- Area: readouts after programmatic changes.
- What happens: after setting a value and redrawing, a screenshot taken straight away can show the previous value's
  readout (about 1 s late on cavity benches; one trace on others).
- Expected: `J.trace()` + `J.redraw()` leave readouts current, or a promise/flag says when they are.

## RB-19: JEKcad's top bar at phone width: "Lens" overlaps the Save button
- Status: fixed in 40c8ad1 (6 Dec 2026): at phone width JEKcad's bar wraps, the name on the first row and Save and Sign in on the second. Was open. Confirmed 29 Nov 2026 (vid/rcadbuild.cjs in jek-insta).
  Re-checked 6 Dec 2026 on main a0796ae3: still there (the label now reads "Par…" over the Save button at 540 px).
- Area: JEKcad (jek/tools/jekcad), the bar at narrow widths.
- What happens: at a 540x960 css viewport, a "Lens" label with a small dot is drawn over the left of the Save button
  in the top bar ("L●ens Save"), so neither reads cleanly.
- Expected: the bar's items don't overlap at phone width (wrap, shorten or move one into the menu).
- Reproduce: open jek/tools/jekcad.html at 540x960, any document; look at the right of the top bar.

## RB-20: Behind an isolator, the outgoing beam isn't drawn when its faint return retraces it
- Status: fixed in 40c8ad1 (6 Dec 2026): a ray's line is begun again wherever a part changes its power by more than a quarter, so each stretch is drawn at its own power. Was open. Found 26 Nov 2026 (21:00 run, vid/riso.cjs, the "light that only goes one way" remake).
  Re-checked 6 Dec 2026 on main a0796ae3: still there, and in 2D too: Examples › Optical isolator, the outgoing beam
  between the cube and the mirror is a faint hairline beside the bright input, though half the power goes out.
- Area: ray drawing with the Isolator part (light drawn by power).
- What happens: a 10 mW, 5 mm, 15-ray 633 nm laser → 50:50 cube (npbs) at x 0 → Isolator (40 dB, angle 0) at x 30 →
  flat mirror at x 60 tilted 0–0.5° from 180 (the return nearly retraces the beam). Between the cube and the mirror
  nothing is drawn, though the mirror's return reads right (Back detector 2.5e-4 mW = 5 mW out × 1e-4 × 0.5), so
  5 mW does go out. Tilt the mirror ~4° (the return separates) and the outgoing beam is drawn again; take the
  isolator out and it is drawn at any tilt. The app's own Examples › Optical isolator bench (mirror at exactly 180)
  is the same geometry.
- Expected: the outgoing 5 mW beam is drawn whatever faint beam overlaps it on the way back.
- Reproduce: `STILL=2,2.1,2.2 NOBUILD=1 DARK=1 node vid/riso.cjs risoz` in jek-insta (row B, the lower row; row A
  without an isolator draws fine), or load the Optical isolator example and look between the isolator and the mirror.

## RB-21: Any graded-index (GRIN) lens on the bench dims every beam drawn, even beams that never meet it
- Status: fixed in 40c8ad1 (6 Dec 2026): how faint many rays are drawn now counts a ray's straight legs, not the short steps of a curved path in graded glass. Was open. Found 27 Nov 2026 (11:00 run, chal/grod.cjs, a "flat glass that focuses?" GRIN rod reel, dropped).
- Area: ray drawing with the Lens part's graded glass (GRIN rod lens), light drawn by power.
- What happens: two 532 nm ray sources (41 rays, 9 mm wide, 1 mW each) at y ±12, each into its own flat-faced rod
  12 mm across (Lens part, surfaces R null/null, gap L, custom n 1.608), a 1 mm detector on each back face. With both
  rods plain glass, everything draws bright. Make the lower rod graded (graded: true, grad [-0.00124]; even
  [-0.0002], which bends nothing the detector can see) and BOTH rows, including the upper plain-glass row and both
  beams before the rods, are drawn about 3× dimmer, while the readings are unchanged (upper detector 0.109 mW in
  every case). A short rod (L 4) still draws bright; L 20–120 dims. light.byPower true or false makes no difference.
  A curved (R 20) plain lens in the same place draws bright.
- Expected: a beam's drawn brightness follows its own power, whatever graded part sits elsewhere on the bench.
- Reproduce: in jek-insta, `DARK=1 STILL=5 node vid/rgrod.cjs rgrods` (dim), and compare chal/grod.cjs's bench with
  g2 0 on the GRIN rod (bright).

## RB-22: A fibre collimator's output beam is drawn at full brightness whatever reaches the fibre
- Status: fixed in 40c8ad1 (6 Dec 2026): a fibre tip's light is drawn by the power its fibre carries. Was open. Found 29 Nov 2026 (11:00 run, vid/rfacc.cjs, the "Why fibres are picky about angles" remake).
- Area: drawing light by power, fibre tips (a free-space fibre tip feeding a second tip with coll 10, a collimator).
- What happens: a 635 nm laser (gauss, w0 1.8, 1 mW, 31 rays) → f ~20 mm N-BK7 lens → fibre tip (NA 0.12, core 4.4) at
  the focus, its fibre linked to a second tip with coll 10 aimed at a Si detector. With the lens out of the beam the
  fibre couples 0.0007% (detector 6.5e-6 mW); aligned it couples 97.6% (0.976 mW); tilted 10°, 1.7% (0.017 mW). In
  all three the collimator's output beam is drawn identically, at full strength, while the laser's own beam (1 mW,
  the brightest on the bench, so not RB-6) is drawn by power as expected. A viewer sees light arriving that the
  detector says is not there.
- Expected: the collimator's beam is drawn by the power the fibre actually carries (faint at 1.7%, invisible at 0%).
- Reproduce: in jek-insta, the bench in vid/rfacc.cjs before 29 Nov 11:00 (git history: the 'Fibre out' and
  'Detector' parts, fibres [{a:['f',0], b:['o',0]}]); `STILL=0,2,20 node vid/rfacc.cjs s` and compare the output beam
  in the three stills against J.detector('Detector').mw (6.5e-6, 0.976, 0.017).

## RB-23: On the light theme, white light past a clear coated part is drawn in one strong colour, and its reflection stays grey
- Status: fixed in 40c8ad1 (6 Dec 2026): a colour whose line runs on through a face where the others' end is cut there too, so the light past the film is grey. The reflection was still drawn grey; fixed in 8f27d75 (17 Dec 2026): on paper, white light whose colours run together is tinted by the shares its colours keep of the source's (runColour), so the reflection off a soap film shows its colour. Was open. Found 30 Nov 2026 (11:00 run, chal/film.cjs and vid/rfilm.cjs, a soap-film reel; recorded instead with one colour).
- Area: ray drawing of white light (a source with lines) on paper (whiteRuns in ui/render.js), thin-film stack coatings.
- What happens: a ray source, 16 mm, 31 rays, wavelength 440 with lines 470…650 (8 colours, 30 nm apart), onto a flat
  part (Lens, R null/null, 0.5 mm, custom n 1.0) tilted 20°, its front face coat {mode 'stack', design 550, layers
  [{n 1.33, d}]} (a soap film), ghosts on. For d 558 nm every colour is transmitted 93–99%, yet the beam past the
  film is drawn saturated blue (d 382: green; d 250: red), the colour of whichever line is strongest; before the film
  it is grey as white light should be. The reflected beam, whose colours really differ (0–7.7% per line), is drawn
  grey at every thickness.
- Expected: per the whiteRuns comment, colours running together are drawn grey (the transmitted beam nearly white);
  if anything is tinted, it is the reflection, by its own spectrum. Dark theme not checked.
- Reproduce: in jek-insta, vid/rfilm.cjs's bench with its 'Laser' given wavelength 440 and lines [470, 500, 530, 560,
  590, 620, 650] (the first version of the script did this); take stills at d 558, 382, 250 nm and compare with the
  Through/Eye readings (chal/film.cjs prints the per-colour reflection).

## RB-24: A lens inside a block of water traces as if it were in air
- Status: fixed in 40c8ad1 (6 Dec 2026): a part wholly inside another part's glass has that glass as its surroundings (the ball in water matches the one-part lens for n 1.0, 1.2 and 1.5). A part only partly inside, or tipped, was still traced as in air; fixed in 8f27d75 (17 Dec 2026): such a part takes the glass where the light meets its face (mixGlass, mixedFace), checked against the same glasses as one sequential lens. Was open. Found 1 Dec 2026 (11:00 run, chal/bubble.cjs, a "can air be a lens?" bubble-in-water reel, dropped).
  Re-checked 6 Dec 2026 on main a0796ae3: still there (`node chal/bubble.cjs`: n 1.333 still spreads the beam to 322 mm
  at 159 mm; n 1.0 unchanged).
- Area: ray tracing, one part inside another part's glass (a Lens part inside a Prism window).
- What happens: a 532 nm, 20 mm, 41-ray source along +x into a Prism (shape window, Water, size 70, thickness 84) at
  (0, 0), with a ball lens inside it at (0, 0) (Lens part, surfaces R +12 / -12, gap 24, diameter 24, custom n). The
  beam's width 159 mm on is 20 mm (unchanged) for n 1.0, 322 mm for n 1.333 and 771 mm for n 1.5: the ball bends the
  light as if air were round it (n 1.0 does nothing; n 1.333, the water's own index, still focuses hard). The same
  tank and ball as ONE sequential Lens part (materials Water, custom n, Water) gives the physical answer: n 1.333
  leaves the beam 20.6 mm (the ball vanishes), n 1.0 spreads it to 287 mm.
- Expected: a part inside another part's glass meets that glass's index as its surroundings (or the app says it
  doesn't model nesting).
- Reproduce: in jek-insta, `node chal/bubble.cjs` (the window + ball bench; `seq: true` in bench() gives the one-part
  version). Note: the one-part version draws the tank as a bow tie (its flat faces joined to the ball's small edge), so
  it can't stand in for a tank on camera either.

## RB-25: `J.detector(name)` throws a TypeError for a name that isn't on the bench
- Status: fixed in 40c8ad1 (6 Dec 2026): J.detector gives null for a name that is no detector. Was open. Found 2 Dec 2026 (18:00 run, chal/mains.cjs, probing the lockin-absorption example).
  Re-checked 6 Dec 2026 on main a0796ae3: still there (`JEKray.detector('Detector')` on #demo=lockin-absorption throws
  "Cannot read properties of undefined (reading 'id')").
- Area: scripting API, `J.detector`.
- What happens: on the lockin-absorption example (whose sample detector is not called "Detector"),
  `window.JEKray.detector('Detector')` throws `TypeError: Cannot read properties of undefined (reading 'id')` from
  deviceMemo (via detectorReading), instead of returning null.
- Expected: null (or a clear "no part named …" error), like `J.byName` for a missing name, so scripts can try names.
- Reproduce: open `#demo=lockin-absorption`, run `JEKray.trace(); JEKray.detector('Detector')` in the console.

## RB-26: No source a CCD reads ray by ray can aim its rays into a lens: lamps spread at most 501 rays over 360°
- Status: fixed in 6708cb7 (a lamp in a housing: its opening across and tipped up let out a cone, the rays spread over the cone only). Fixed 20 Dec 2026.
- Area: CCD sensor reading (parts/ccd.js) and sources (parts/source.js `rays` clamp 1–501).
- What happens: to image a scene through a lens and two side-by-side separator lenses onto a line CCD, each scene
  point must send a cone of rays into the lens. A fan source (divergence a few degrees) does, but the CCD reads it as a
  diffracted field from its pilot beam, so the two separator lenses' images are not formed ray by ray. A Lamp is read
  ray by ray, but a circular (flat) lamp spreads its rays evenly over 360° and is capped at 501, so an f/2 lens 19 cm
  away catches about 13 of them; the rest light the whole bench. The reel needed 56 point lamps (bars of lights) and a
  box of four Stops round them to get a usable line-sensor trace.
- Expected: either a lamp whose rays can be limited to a cone toward a part (an aim and spread, as a fan has), or the
  CCD reading a fan source's rays as rays (or a choice between the two).
- Reproduce: in jek-insta, `node chal/afpat.mjs` (the 56-lamp bench and its line-sensor halves vs lens position);
  chal/afocus.cjs builds the bench.

## RB-27: A lock-in on its own oscillator reads nothing when the scope or a BNC tee is listed before it
- Status: fixed in 8f27d75 (17 Dec 2026): a lock-in's internal oscillator and a scope's calibrator read nothing, so their outputs are set before any part is visited; the order of parts no longer matters. Was open. Found 17 Dec 2026 (21:00 run, jek-insta chal/afm.cjs, an AFM optical-lever reel).
- Area: electronics solver (`solve()` in engines/elec.js), lock-in amplifier with `refsrc: 'int'` driving a steering mirror.
- What happens: the lock-in's SINE OUT drives a steering mirror's tip input; the light off that mirror falls on a
  photodiode, whose output goes to a BNC tee and from the tee to the scope's CH1 and the lock-in's signal input. With the
  elements in the order scope, tee, lock-in (or tee before lock-in), `J.elec.lockin(...)` gives X = 0, sigma = 0 and the
  note "The signal has nothing at 2 Hz", although `J.elec.signal('Photodetector', 0)` carries a 2 Hz tone. It looks as if
  visiting the scope or tee first starts the photodiode's optics, which asks for the lock-in's SINE OUT while the tee is
  still being visited, so the tee is taken for part of a loop and reads zero. Listed with the lock-in first, the same
  bench reads correctly (X 94 mV for a 1 mrad nod).
- Expected: the answer does not depend on the order of the parts in the file (the internal oscillator is known before
  anything it reads, as the code's comment says).
- Reproduce: in jek-insta, `node chal/afmprobe.cjs` with chal/afm.cjs's elements reordered so the Oscilloscope and BNC tee
  come before the Lock-in amplifier.

## RB-28: A stop's roll does not turn its knife edge or slit, so no edge can stand level
- Status: fixed in 8f27d75 (17 Dec 2026): a stop tipped or rolled meets the Gaussian beam on its turned face (beamShare), so a knife edge rolled level cuts a beam above or below it, as the rays already did. Was open. Found 17 Dec 2026 (21:00 run, jek-insta chal/afm.cjs).
- Area: stop part (`shape: 'knife'`, also slits), ray and beam clipping in engines/trace.js.
- What happens: a knife-edge stop clips only across the bench plane (its edge always runs up out of the plane). Setting
  `roll` to 90° turns its 3D model but the light is clipped exactly as at roll 0, so a beam moving up and down over the
  edge is never cut. An optical lever whose beam swings vertically (an AFM's, a tilt sensor's) cannot be read with it.
- Expected: the clipping follows the stop's roll, as its model does.
- Reproduce: a level beam through a knife stop with `offset` 0; tip the source a little up and down: the detector reads
  the same at roll 0 and roll 90.

## RB-29: Request: the split and quadrant photodiodes' differences as electrical outputs
- Status: fixed in 8239765 (19 Dec 2026): a QPD part of its own, X, Y and sum as electrical outputs from four amplified quarters with a gap; the Photodetector no longer splits in four. Was open (request). Found 17 Dec 2026 (21:00 run, jek-insta, an AFM optical-lever reel).
- Area: detector part (split / quadrant), electronics ports.
- What happens: a split or quadrant photodiode shows right-less-left and top-less-bottom in its readout only; it has no
  port carrying them, so a lock-in, scope or feedback loop cannot read a beam's position. The real AFM reads its
  cantilever with a quadrant diode's top-less-bottom; the reel had to use a knife edge and a plain photodiode instead.
- Expected: X and Y difference (and sum) outputs on the split and quadrant diodes, with the noise of each half.
- Reproduce: place a quadrant detector and a scope; no port carries the differences.

## RB-30: Request: a picture to look at: no object a CCD can image, so a kaleidoscope's copies cannot be shown
- Status: open (request). Found 20 Dec 2026 (pitch for the 8:00 CAD-slot reel "I 3D-printed a kaleidoscope").
- Checked, 29 Dec 2026 (main d9a7edbb): no picture source (read in the code).
- Area: sources (parts/source.js), CCD sensor reading (parts/ccd.js, engines/ccd.js); related to RB-26.
- What happens: the mirrors themselves work: a mirror tipped out of the plane reflects in 3D (a beam grazing a mirror
  facing +y with `tip` 0, 30, 60 lands on a screen 80 mm on at -1.3, +0.8, +5.2 mm, `dirDeg` 3, 1.5, -1.5), so two
  tipped mirrors can make a kaleidoscope's V. But there is nothing to look at through it: no source is a picture (a
  printed pattern, a few coloured beads, a photo) whose every point sends a cone of rays, and a CCD behind a lens reads
  fan sources as a field and lamps only ray by ray at 501 rays over 360° (RB-26). So the reel's story, the copies of the
  picture going 4 → 6 → broken seams at 50° → 12, cannot be recorded honestly; the 3D view would show the beam paths, not
  what the eye sees.
- Expected: a picture/object source (an image or a set of coloured points, each emitting into a chosen cone) that a CCD
  forms an image of through lenses and mirrors, ray by ray, in 3D; then a camera view of a kaleidoscope (or any scene a
  lens images) is possible.
- Reproduce: a source at (-60, 0) angle -3°, width 1; a mirror at (0, -3), angle 90, length 120, `tip` 0/30/60; a screen at
  (80, 0) angle 180: the spot moves with the tip (3D reflection works). Then try to put a pattern between two such
  mirrors and see its copies on a CCD behind a lens: no source makes one.

## RB-31: Request: smooth curves for glass shapes: a polygon prism has at most 16 corners, so a bend is faceted
- Status: open in part (request). Found 20 Dec 2026 (pitch for the 8:00 CAD-slot reel "I 3D-printed a light pipe").
- Checked, 29 Dec 2026 (main d9a7edbb): an imported clear solid refracts now, so a pipe from JEKcad can be glass; a polygon prism still stops at 16 corners (`.slice(0, 16)`).
- Area: prism part (parts/prism.js `polyCorners`, `.slice(0, 16)`), core/geometry.js.
- What happens: a bent acrylic light pipe (4 mm wide, 90° bend) can only be drawn as a polygon of 16 corners, so each
  side of the bend has 7 flat facets about 13° apart. The facets are where light leaks in a tight bend, so the leak
  is partly the drawing's (throughput relative to a 30 mm bend: 8 mm 105%, 4 mm 75%, 2 mm 59%).
- Expected: a curved glass shape (an arc face, or a bent-slab/light-pipe shape with a bend radius), or many more
  polygon corners; the JEKcad sweep that makes the printed pipe could also come across as glass.
- Reproduce: a polygon prism of PMMA traced as a quarter annulus (inner radius r, width 4 mm, 8 corners a side), a
  50° fan into one end, a screen across the other: the throughput steps as r shrinks.

## RB-32: A solid (STL, STEP or a JEKcad part) cannot be made of a refractive material: it is always an opaque block
- Status: fixed in 6708cb7 (an imported solid can be made of a glass or plastic and refracts at its faces). Fixed 20 Dec 2026.
- Area: STL part (parts/stl.js: "every ray that meets it stopped where it lands, as a beam block"), JEKcad parts sent
  to the bench, engines/trace.js.
- What happens: a part designed in JEKcad or brought in from .stl/.step can only stop light. There is no material
  (glass, PMMA, polycarbonate, resin) to choose, so a printed clear part (a light pipe, a lens, a prism, a lightguide,
  a window in a housing) cannot refract, reflect inside (TIR) or pass light. The only glass shapes are the prism part's
  built-in shapes and a polygon of at most 16 corners in the bench plane (RB-31).
- Expected: a material on a solid (opaque as now, or a glass from the catalogue with its index), traced as glass: rays
  refract at its triangles, reflect inside by TIR and lose to absorption, in 3D.
- Reproduce: send any JEKcad part (e.g. the lens-mount-plate demo) or an STL to the bench and look for a material
  choice in its panel or `guide.fields`: there is none; a ray meeting it stops.
- Also seen 20 Dec 2026 (reel "How do quantum computers hold single atoms?"): a glass vacuum cell drawn in JEKcad stops the
  beams it should let through, so its four faces the light crosses are JEKray windows and only its top, floor and neck are the
  JEKcad part.

## RB-33: Request: a matte (diffuse) surface: paper, card or a wall cannot scatter light back, so a barcode cannot be read by its scattered light
- Status: open (request). Found 20 Dec 2026 (hand-made reel "How does the checkout read a barcode?", chal/barcode.cjs in the reel repo).
- Checked, 29 Dec 2026 (main d9a7edbb): no matte surface (read in the code).
- Area: mirror part (parts/mirror.js), stop and STL parts; engines/trace.js. The particle part scatters, but it is one point.
- What happens: every surface on the bench either reflects like a mirror (one direction), passes, or absorbs (stop, STL,
  a black wall: mirror reflect 0, transmit 0). Nothing scatters light into all directions as white paper does. A barcode
  scanner reads the light the paper's white gaps scatter back toward it (a few % of what it sends), so its real signal
  cannot be modelled: the reel stands each white module in for a small corner-cube retroreflector (it sends ALL the light
  straight back), aimed at the scanner, and says so in its caption.
- Expected: a matte/diffuse finish on a mirror, stop or solid (Lambertian, with a reflectance, and a colour), traced as
  a cone or a spray of rays, so that a photodiode behind a lens catches its share; then printed patterns, white
  screens seen from the side, and the light a room sends back can be put on the bench.
- Reproduce: a laser at (-110, 10.6) along +x, a flat mirror tilted to send it to +y, a white card 170 mm away (there is
  no part for one: the nearest is a mirror, which sends the light off at the mirror angle, or a black wall); a lens and
  photodiode beside the laser looking at the card's spot: the photodiode reads 0 whatever the card is made of.

## RB-34: Request: a spinning polygon mirror, and a scope that shows what a moving beam did over time
- Status: open in part (request). Found 20 Dec 2026 (hand-made reel "How does the checkout read a barcode?", vid/rbar.cjs in the reel repo).
- Checked, 29 Dec 2026 (main d9a7edbb): the scope's part is better: a slow drive is followed at 17 levels to start and up to 257 where the light needs them. There is still no polygon mirror.
- Area: mirror part (no polygon/spinning kind), engines/elec.js (opticalSignals, the quasi-static drive table), the
  oscilloscope (engines/elec.js scope, its 3D screen in ui/view3d.js).
- What happens: a laser scanner's spinning polygon mirror (a checkout's barcode scanner, a laser printer, lidar) has no
  part: the reel builds it from 8 flat mirrors and turns them from a script, frame by frame. The light sensor's reading
  follows the turn (J.detector each step), but the bench's oscilloscope, in Normal or Roll mode, only shows the bench's
  light as it is now: a flat line at today's level, never the train of pulses the scan made. The one built-in way to move
  a beam in time, a steering mirror driven by a signal generator, is worked out quasi-statically at LEVELS − 4 = 17 drive
  levels across its swing with a spline between (opticalSignals, LEVELS 21), so a pattern finer than about 1/17 of the
  sweep (a barcode's 43 bars and gaps across it) is smoothed away on the scope.
- Expected: a polygon scanner part (facets, inscribed radius, motor speed in rpm), or a spinning kind of mirror, whose
  sweep the photodiode signal follows through time at a resolution set by the pattern (or a drive table as fine as the
  sweep needs), so that a scope shows the barcode's pulse train; or a Roll mode that keeps the light's history while
  a bench is changed from a script or animated.
- Reproduce: chal/barcode.cjs's bench (laser at (-120, 10.6) along +x, a 25.4 mm 50/50 plate at (-60, 10.6) angle 45,
  8 facets of 12.2 mm round (10.6, 0), an EAN-8 of 1.2 mm modules 170 mm away, lens + housed photodetector at +y of the
  splitter, BNC to a scope in Roll); turn the facets 8.6° → -8.6° from a script: J.detector('Light sensor').mw traces the
  bars, the scope's screen shows a flat line. Or: a steering mirror's turn input on a signal generator's triangle at
  1 Hz, ±8°: by the source (17 levels) the scope should show a smoothed curve, not the bars (read from elec.js, not
  yet tried on the page).

## RB-35: A photodetector smaller than a Gaussian beam reads too little: the share landing on its face is counted twice
- Status: fixed in f725da9 (a detector behind a cut reads the cut's shadow once, sampled together with its disc). Fixed 20 Dec 2026.
- Area: engines/trace.js (the beam split at a part's rim: `qShare *= fin` / `qShare *= fin / (1 - past)`), engines/fibre-face.js
  (detectorReading: |E|² integrated over the active disc).
- What happens: when a Gaussian beam is wider than a detector's active area, the tracer cuts the beam's amplitude to the share
  that lands on the face (the arrival's J falls below 1), and detectorReading then integrates the arriving Gaussian over the
  same disc again, so the reading is (share on the disc)², not the share. A 1000 mW beam, w0 30 mm at 1070 nm, 1 m from its
  waist, on a detector of length 23 mm reads 131.3 mW; the power inside a 23 mm disc of that beam is 1 − exp(−2·11.5²/30²) =
  25.5%, 254.7 mW; the arrival's J is 0.717 (J² 0.515 = 131.3 / 254.7). w0 2–5 mm (all on the face): 1000 mW, J 1; w0 10: 892 mW
  (J 0.980); w0 15: 531 (0.876); w0 60: 49.4 (0.834); w0 150: 10.80 (0.961, expected 11.69); w0 300: 2.874 (0.989).
- Expected: the share on the face counted once: 254.7 mW for the w0 30 mm case (a detector behind an iris of the same size
  should read the same as one without the iris).
- Reproduce (headless.mjs): a source {gauss: true, w0: 30, width: 60, wavelength: 1070, power: 1000, pattern: 'hex', rays: 15}
  at (0, 0) along +x; a detector {length: 23, angle: 180} at (1000, 0); B.detector('…').mw → 131.3; B.arrivals('…')[0].J[0] → 0.717.

## RB-36: Rays end 20 m from their last surface: a bench longer than 20 m (a laser range, a 1 km link) cannot be traced
- Status: can't reproduce on main cb0af527: a screen 1 km from a mirror reads all 5 mW, as rays and as a Gaussian beam. Checked 23 Dec 2026. Was: open (limit). Found 20 Dec 2026 (hand-made reel "How does a laser shoot down a drone?", chal/dragon-probe.mjs).
- Area: core/constants.js (FAR = 2e4 mm, "how far an escaping ray is drawn"), engines/trace.js (a ray's next hit searched only
  within FAR); also setZ clamps a part's height to 0–2000 mm.
- What happens: a source and a concave mirror focusing on a screen 10 km, 100 m or even 10 m + a little beyond 20 m away: the
  screen records nothing (no arrivals, no beam), though the beam readout would be well defined (Gaussian q). A free-space
  link, a laser rangefinder, a laser weapon's 1 km shot or a lidar can't be built at real size; the reel uses a 10 m scale
  model with the wavelength 100× longer (the same Fresnel number) and says so.
- Expected: FAR to follow the bench (the farthest part plus a margin), or a part's hits found at any distance with only the
  drawing of escaping rays capped; and say so in the docs if a limit stays.
- Reproduce: a Gaussian source {w0: 150, wavelength: 1070} at (0, 0) along +x, a mirror {R: 2e6, length: 300, angle: 180} at
  (3000, 0), a screen {angle: 0, length: 100} at (3000 − 1e6, 0): B.screen() → null. With R 2000 and the screen at (2000, 0):
  a 0.07 mm waist, as expected.

## RB-37: Request: a scattering medium (fog, haze, smoke, milky water) along a beam
- Status: open (request). Found 20 Dec 2026 (hand-made reel "How does a laser shoot down a drone?").
- Checked, 29 Dec 2026 (main d9a7edbb): no scattering medium (read in the code).
- Area: no part for it; engines/trace.js, the field engine.
- What happens: nothing on the bench scatters light out of a beam as it goes (the particle part is one point; no volume or
  sheet scatters). A laser weapon's, a lidar's or a free-space link's real enemy is fog, rain and smoke spreading and dimming
  the beam, so the reel had to leave it out.
- Expected: a medium part (a box or slab, or the bench's air) with a scattering coefficient per km and a phase function
  (or a simple forward-scatter angle), that dims the beam (Beer–Lambert), widens its spot and sends a glow sideways, shown in
  3D as a haze the beam lights up.
- Reproduce: no bench can show it: a laser through any box of air reads the same power and spot as without it.

## RB-38: A wide fan across several mirrors side by side (a segmented telescope mirror) gets no diffracted field: its beam follows only the fan's middle
- Status: open. Found 20 Dec 2026 (hand-made reel "How do 18 mirrors act as one?", chal/webb.cjs, chal/webbprobe.mjs).
- Checked, 29 Dec 2026 (main d9a7edbb): a uniform fan 40 mm wide on two flat mirrors side by side: 374 rays on the screen, diffracted field null. A Gaussian beam across the same two mirrors does get its field, except as in RB-80.
- Area: engines/trace.js (a fan source's beam is one beam along its middle ray), engines/diffraction.js (popScreenPrep takes
  only beams that end on the screen or sensor), engines/ccd.js (with no field, light arrives ray by ray).
- What happens: one uniform fan (gauss false, width 600 mm) shining on a row of four off-axis parabola segments (a Cassegrain:
  the segments -> a convex secondary -> a CCD sensor behind the primary) traces its rays well, but its one beam runs down the
  fan's middle and ends on the back of the secondary. The sensor then gets the light ray by ray: every ray in the one pixel at
  the geometric focus (peak 5.5e6 e-), no diffraction pattern, and moving one segment along its axis by half a wave (a
  piston, what a segmented telescope must control) changes nothing. The same with a fan at prime focus whose middle passes
  through the gap between the segments: the beam ends on the sensor's back and the sensor reads rays only.
- Expected: a fan's field to be followed across every surface its rays meet (each mirror's part of the wave its own beam,
  added coherently where they land), so a segmented mirror, a split aperture or a Cassegrain's annulus shows its real
  diffraction and the segments' pistons show as they do on a real telescope.
- Seen instead (what the reel uses, and says so): one fan per segment, each split from the first (splitFrom), aimed at its
  segment: then the sensor shows each segment's diffraction, and pistons of 250 / 500 / 1000 nm on one of four segments at
  2 µm give 69% / 42% / 100% of the aligned peak, as they should.
- Reproduce (headless.mjs): chal/webb.cjs's bench (jek-insta) with its four 'Starlight' sources replaced by one {x: 1800,
  y: 0, angle: 180, width: 600, rays: 61, gauss: false, wavelength: 2000}: B.trace() gives 1 beam (endEl 'sec');
  B.ccd('Camera sensor').peak = 5.5e6 whatever the segments' pistons.
- Also seen 20 Dec 2026 (hand-made reel "How do quantum computers hold single atoms?", jek-insta chal/qatoms-grid.cjs): one
  Gaussian source (w0 9 mm, 850 nm) onto a 3 x 3 array of plano-aspheric lenses (f 5 mm, 6 mm pitch), a Trap screen (Rb87)
  at each focus: only the middle lens's screen reads a trap (0.14 mK); the eight others read nothing (`J.trap` null), and a
  uniform fan (gauss false) gives "no focused beam" at all nine. The reel uses one source per lens instead and says so.

## RB-39: Request: a mirror with a hexagonal (or polygon) outline, for segmented mirrors
- Status: open (request). Found 20 Dec 2026 (hand-made reel "How do 18 mirrors act as one?").
- Checked, 29 Dec 2026 (main d9a7edbb): round or elliptical only (read in the code).
- Area: parts/mirror.js (length, and height for an ellipse: the outline is round or elliptical), ui/view3d.js, engines/trace.js.
- What happens: a segment of a segmented telescope mirror (Webb, Keck, the ELT) is a hexagon, but a mirror can only be a
  disc or an ellipse. The reel lays a round JEKray mirror 128 mm across on each of the four traced hexagonal segments (JEKcad
  hexagons, 128 mm across the flats), so the hexagon's six corners are not traced and the discs show on the hexagons.
- Expected: an outline option ("hex" with the size across the flats, or a polygon's corners) traced and drawn as cut, so
  segments tile with only their gaps between them.
- Reproduce: any mirror: there is no field for its outline's shape.

## RB-40: A Michelson with Fabry-Perot arms: the dark port stops responding to the end mirrors once an arm has an input mirror
- Status: open. Found 20 Dec 2026 (hand-made reel "How did we hear black holes?", LIGO; jek-insta chal/ligo-probe2.mjs).
- Checked, 29 Dec 2026 (main d9a7edbb): with one input mirror the detector reads 0.55895 at every end-mirror position, 4 nm steps over 320 nm; with two, 0.99389 throughout. The plain Michelson fringes as it should.
- Area: engines/trace.js (the beam tree's coherent sum through a two-mirror cavity), engines/fibre-face.js (detectorReading),
  engines/cavity.js.
- What happens: the michelson demo with its screens taken out and a detector at the output port reads the interference as
  it should (an end mirror moved 0 / 40 / 79.1 nm: 1.0 / 0.49 / 6e-6 mW). Add a 90% mirror 30 mm in front of each end mirror
  (each arm a Fabry-Perot cavity, as in LIGO; maxBounces 400, minPower 1e-9): the detector reads 0.999336 mW whatever the end
  mirrors do (0 to 79.1 nm, both arms moved apart); with an input mirror in one arm only it reads 0.562244 mW for every
  position of that arm's end mirror over a whole wave (0 to 320 nm in 8 nm steps). B.cavities() finds both cavities
  (finesse 59.6), and the trace drops 578 rays.
- Expected: the arm's resonance to show at the output: the reflected field's phase swinging through a resonance as the end
  mirror moves a few nm, so a Fabry-Perot arm makes the Michelson's output far more sensitive to the arm's length (LIGO's
  arms bounce the light about 280 times).
- Seen instead (what the reel does, and says so): a plain Michelson; the caption says the real arms bounce the light
  hundreds of times.
- Reproduce (headless.mjs): node chal/ligo-probe2.mjs 90 400 0 (jek-insta): 0.999336 mW on every line.

## RB-41: The 3D view's rays and beam envelopes ignore interference: a Michelson's dark port is drawn lit
- Status: open. Found 20 Dec 2026 (hand-made reel "How did we hear black holes?", LIGO; jek-insta vid/rligo.cjs).
- Checked, 29 Dec 2026 (main d9a7edbb): Michelson, dark port at 0 mW in the field: Rays and Gaussian beams draw its arm as bright as at the bright port. Diffracted field draws it dark.
- Area: ui/view3d.js (rays and envelopes drawn by each ray's own power, rayPowerShare/powerFade), engines/trace.js.
- What happens: a Michelson with equal arms (a 50% mirror at 45 degrees, two end mirrors 240 mm away, a housed photodetector
  at the output port) reads 1.6e-28 mW at the detector, but with Light: rays and envelope (field off) the 3D view draws the
  beam from the half mirror to the detector as bright as the arms (each returning beam's half, drawn on its own). The field
  view (light.field true, field3d 'colour') gets it right: no light to the detector at equal arms, and a beam that brightens
  as the arms differ.
- Expected: the drawn rays and envelopes to fade with the coherent sum where beams from one source overlap (or a note in the
  view that they are drawn incoherently), so a dark fringe looks dark.
- Seen instead (what the reel does): the field view.
- Reproduce: open the michelson demo in 3D, switch the light to rays and envelope: the output port's beam is drawn at full
  brightness while its screen reads the fringes.

## RB-42: Request: a microscope objective that keeps a sharp focus off its axis (the sine condition), for tweezer arrays
- Status: open (request). Found 20 Dec 2026 (hand-made reel "How do quantum computers hold single atoms?", jek-insta
  chal/qatoms-probe.cjs).
- Checked, 29 Dec 2026 (main d9a7edbb): no such objective (read in the code).
- Area: parts/mask.js (the ideal-lens delay formula), parts/lens.js; engines/diffraction.js (trapSolve).
- What happens: the only high-NA objectives are a mask with the ideal-lens delay -(sqrt(r^2+f^2)-f)/lambda (as in the
  optical-tweezers demo) or one asphere. Both focus perfectly on axis, but a beam tilted into them (how one objective makes a
  grid of tweezers from an AOD or SLM) gets strong coma: 2 mW of 850 nm, w0 5 mm into the mask with f 10 mm (NA about 0.45)
  gives a Rb87 trap of 0.89 mK on axis, but 0.022 mK with the beam tilted 0.5 degrees (a spot 87 um off axis) and 0.009 mK
  at 1 degree. That is the right answer for that phase, but a real objective obeys the sine condition and holds the focus
  over a field of hundreds of microns, so a tweezer array from one objective cannot be shown.
- Expected: an objective (a part, or a mask preset) that is aplanatic: focal length, NA, its field of view, immersion
  medium and cover-glass/window correction, traced as an ideal sine-condition lens, so tilted beams focus off axis with
  little aberration.
- Reproduce: OV='{"mW":2}' and OV='{"mW":2,"ang":0.5,"ysc":0.0873}' in node chal/qatoms-probe.cjs (jek-insta): the two
  depths above.

## RB-43: Request: show the atom an atom trap holds in 3D; an STL marker at the focus stops the light and wrecks the trap
- Status: open (request). Found 20 Dec 2026 (hand-made reel "How do quantum computers hold single atoms?").
- Checked, 29 Dec 2026 (main d9a7edbb): Rb87 trap 1.14 mK (3 mW, 850 nm, w0 2.4 mm); no atom is drawn; with a 0.5 mm STL ball at the focus `J.trap` answers null. An STL body has no display-only setting.
- Area: ui/view3d.js (particle3 draws a Particle part's sign, far larger than life; a screen's atom trap draws nothing),
  parts/stl.js (every STL stops light), engines/diffraction.js (trapBeams).
- What happens: a screen set to an atom (trap Rb87, Cs133, ...) reads its trap in the Trap tab, but nothing in the 3D view
  shows the atom being held. A Particle part draws a sign but can only be a dielectric or metal sphere, not an atom. Putting a
  JEKcad/STL ball at the focus to show the atom stops every ray there (they all cross the focus), and the trap reading drops:
  3 mW of 850 nm through an f 5 mm asphere, w0 2.4 mm: 0.887 mK without the ball, 0.023 mK with a ball 0.5 mm across at the
  focus.
- Expected: a screen's atom trap drawn in 3D the way a particle is (a sign at the trap's position, glowing, never in the
  trace), or an STL option "display only" that the trace ignores.
- Reproduce: the bench above (a source, the asphere {surfaces: [{R: null}, {R: -2.2625, k: -2.1098}], gaps [2.5], fused
  silica}, a screen at x 6.25 with trap 'Rb87'); `J.trap('Trap').depthK`, then `J.stl(ballStlBytes, 'Atom', 6.25, 0)` and read
  it again.

## RB-44: A phosphor screen's glow is scaled to its own brightest point, so a weak spread-out beam glows as bright as a focused one
- Status: open. Found 20 Dec 2026 (hand-made reel "How does a laser shoot down a drone?", vid/rdragon.cjs in the reel repo).
- Checked, 29 Dec 2026 (main d9a7edbb): 100 mW and 0.1 mW over 20 mm glow equally bright in 3D; `engines/phosphor.js` still ends in `peakOne`.
- Area: engines/phosphor.js (phosphorFromRays / phosphorFromMap end in peakOne: the excitation's peak set to 1), ui/phosphor.js,
  the 3D face (ui/view3d.js phosphorMesh).
- What happens: the glow on a phosphor screen's face always peaks at full brightness, whatever power or intensity reaches it.
  A 50 kW beam 300 mm wide on a 200 mm phosphor screen lights the whole face full orange; the same beam focused to a 4.5 mm spot
  (about 4,400 times the intensity) shows a small dot of the same brightness. A viewer reads the wide beam as the stronger one.
  The same for a dim beam against a bright one, or a beam being turned down: the glow does not change.
- Expected: the excitation in absolute terms (W/mm² or a saturation level the user sets, like an IR viewer card's
  sensitivity), so the glow dims with the light and a focused spot glows brighter than the same power spread out; or an option
  for it, with the per-frame normalisation kept as "auto".
- Reproduce: a Gaussian source (w0 150 mm, 50 kW) along +x, a flat mirror at 135° turning it to +y, a phosphor screen 200 mm
  across facing it 10 m away: the face glows full. Make the mirror an off-axis paraboloid (angle 180, R 10 000, k −1, offset
  10 000; the screen's beam readout w 2.3 mm): a small dot of the same peak brightness.

## RB-45: An STL object across some of a CCD's split beams makes its field reading unphysical (the peak 7x higher)
- Status: fixed in f190803 (an opaque object's shadow, its triangles carried along the beam, cuts the beam and its field as a stop's edge does; the beam goes on past it). Fixed 20 Dec 2026.
- Fix session, 20 Dec 2026: cause found. A beam is cut only by parts with a face and an outline; an imported solid meets only the beam's middle ray. A beam whose middle passes the solid goes on whole (no shadow, no struts' diffraction); one whose middle lands on it stops whole, and a uniform fan's surviving rays then reach the camera ray by ray, each a point in one pixel at the focus: the higher peak. Reproduced with three split fans through a lens onto a CCD and a 2 mm bar: light blocked 2.73 -> 2.44 mW, peak 19385 -> 19823 e-. The fix is a solid's silhouette cast on the beam as a cut (as a stop's mask), the rest going on past it: raised with the owner.
- Area: an STL object partly in the light path of a CCD's diffracted field (engines/field2d.js / the CCD's field reading with
  STL beam blocks; trace.js stops the rays that land on an STL).
- What happens: with an imported STL whose thin struts (12 mm round, lofted) cross some of the incoming beams, the CCD's
  `ccd(name, { frame: true })` field reading becomes unphysical. The bench: 18 off-axis parabolic segments, each lit by its own
  round 128 mm beam (pattern hex, split from one source, 2 µm), a Cassegrain secondary, a 400 x 240 CCD (5 µm) at focus.
  Without the struts: aligned peak 2.01e6 e⁻ (sum 1.135e8), and the states read apart 1.8%, stacked 15.3%, half 58.6%,
  close 97.7% of it (matches headless). With the struts STL (and nothing else changed): aligned peak 14.56e6 (7x higher,
  while the struts take light away; sum 1.127e8), apart 27.4%, stacked 66.5%, half 71.7%, close 75.3%. The can alone
  (a 90 mm STL cylinder in front of the secondary, in no beam) changes nothing.
- Expected: the clipped beams' share of the field falls (light blocked), the peak goes down a little, and the struts add
  diffraction spikes; never a higher peak than with no obstruction.
- Reproduce: any bench with several split beams onto a focusing mirror and a CCD; import an STL rod across one or two of the
  beams between source and mirror; compare the CCD's peak with and without it.
- Reel's handling: the struts are drawn in 3D and the camera's picture is computed without them (stated in the caption).

## RB-46: No material absorbs by wavelength: window glass passes 10 µm heat, germanium passes visible light
- Status: open in part. Confirmed 20 Dec 2026 (planned hand-made reel "Why are thermal camera lenses grey like metal?"; probe
  chal/thermtrace in the reel repo's scratch, script below). The reel was not made: its whole story needs this.
- Checked, 29 Dec 2026 (main d9a7edbb): at 10 µm N-BK7 passes 0 and fused silica 0.14, but B270 still 0.92; N-BK7 and silica pass over 0.95 at 4–6 µm; at 550 nm germanium passes 0.23 and silicon 0.42. No long-wave infrared detector material.
- Area: core/glass.js (`absorbAt`: only a measured k table from refractiveindex.info, a fixed `abs`, or an RF loss
  tangent; the built-in GLASS table and the catalogues carry index only), engines/trace.js (uses `absorbAt`), core/looks.js
  (Germanium and Silicon are already drawn as grey metal "pass only the infrared", which the trace does not do), and
  core/rf.js DETECTOR_MATERIALS (si, ingaas, ge only: nothing that sees long-wave infrared).
- What happens: `absorbAt` is 0 for every built-in material at every wavelength. A 25 mm biconvex lens 4 mm thick, a
  16 mm 1 mW beam (21 rays), a 30 mm detector 50 mm behind (absorb on): B270 window glass reads 0.915 mW at 550 nm and
  0.919 mW at 10 µm (real 4 mm of soda-lime glass passes essentially nothing beyond about 5 µm); Germanium reads
  0.228 mW at 550 nm (real germanium is opaque below about 1.8 µm: a 4 mm piece passes nothing visible) and 0.428 mW at
  10 µm (right: only its 36%-per-face reflection loss). ZnSe passes both, which is right. The trace reports absorbed 0 in
  every case. Also no detector material responds at 8–14 µm (a microbolometer or HgCdTe), so a thermal camera's sensor
  can only be a "Fixed responsivity" detector.
- Expected: the built-in IR and optical materials carry their absorption (k, or internal transmittance per mm) over the
  range they are used in: crown/flint/window glass and fused silica opaque in the long-wave IR (beyond ~4.5–5 µm for
  silicates), germanium and silicon opaque in the visible (below ~1.8 µm and ~1.1 µm), ZnSe, CaF2 and sapphire with their
  real windows (CaF2 cut off near 9–10 µm, sapphire near 5–6 µm); and a long-wave IR detector material (microbolometer,
  flat ~8–14 µm). Then "glass blocks body heat, germanium passes it" can be shown with the app's own numbers.
- Reproduce (Node, from jek/tools/jekray): open a bench with `openBench` from headless.mjs holding
  `{type:'source', x:-60, wavelength:<550|10000>, width:16, rays:21, power:1}`, a lens
  `{type:'lens', x:0, diameter:25, surfaces:[{R:50},{R:-50}], gaps:[4], materials:[{glass:'B270'}]}` (and Germanium with
  R 150) and `{type:'detector', x:50, angle:180, length:30, material:'si', absorb:true}`; `B.trace()`, `B.detector(...)`.mw.

## RB-47: Glass indices are evaluated outside their formula's range: N-BK7 at 10 µm gives NaN and its rays vanish silently
- Status: fixed in fc13a9d3, on main (a glass whose formula gives no index is opaque there and its readout says so; the built-in materials have fitted ranges. RB-46, absorption by wavelength, is still open for them). Fixed 23 Dec 2026. Was: open. Confirmed 20 Dec 2026 (same probe as RB-46).
- Area: core/glass.js (`refIndex` → `sellmeier` / `catalogIndex` with no range check; GLASS entries have no valid range,
  the catalogue rows' lo/hi are not used to clamp or warn), engines/trace.js (a NaN index).
- What happens: `refIndex({glass:'N-BK7'}, 10000)` is NaN (λ² passes the 103.56 µm² Sellmeier pole at 10.18 µm, n² < 0);
  `Fused silica` at 10 µm gives 6.749, CaF2 1.300, both outside their fits (silica's real index there is about 2.7 with
  strong absorption: the reststrahlen band). On the bench: the same lens and detector as RB-46 in N-BK7 at 10 µm traces
  42 rays with rayPower null and the detector reads 0 mW, with dropped 0 and absorbed 0: the light disappears with no
  reason given (it looks like absorption, but is a NaN). Germanium's fit (2–12 µm) at 550 nm gives 5.68 (real ~5.0 with
  k ~2: opaque).
- Expected: each material knows the range its formula is good for (the catalogue rows already carry lo/hi); outside it the
  app warns on the part (as it does for other out-of-range settings) and either clamps or treats the material as opaque
  where the material really absorbs (see RB-46); never a NaN in the trace.
- Reproduce: as RB-46 with `materials:[{glass:'N-BK7'}]` and `wavelength: 10000`; also
  `import { refIndex } from './src/core/glass.js'; refIndex({glass:'N-BK7'}, 10000)`.

## RB-48: A source is always drawn in 3D as a 20 mm laser module, so a chip-sized emitter pokes out of the device around it
- Status: fixed in eb4d89d (a source's body: a laser module, a chip or none). Fixed 20 Dec 2026.
- Area: ui/view3d.js (case 'source': `srcBody(el)` from state/elements.js, `{ L: 20, hw: max(width/2, 2) + 1.5 }`, a fixed
  20 mm tube behind the emitting point).
- What happens: a phone's dot projector is a laser chip (a VCSEL) a few mm inside an 8 mm phone. Its Sources (one per
  row of the chip's lasers, each tipped to its row's angle) sit 4 mm behind the phone's front; each is drawn as a 20 mm
  x 7 mm laser tube, so 15 tubes stick 16 mm out of the back of the JEKcad phone (and out of its top edge, tipped). The
  reel hides them behind a stand's clamp block. The same happens for any source inside a small device (an LED in a torch,
  a laser diode in a barcode scanner).
- Expected: a source's body can be sized or left out ("body": "module" | "chip" | "none", or a body length), so a source
  can sit inside a housing modelled around it; or the body follows a "chip" look for a source with width 0.
- Reproduce: a Source at (0, 0, 75) with width 0 and an STL box 8 mm thick around it (or just look from behind): in
  3D the tube runs 20 mm back from the emitting point whatever the source's size.
- Met again (20 Dec 2026, hand-made reel "Why does Santa look bigger in a snow globe?", chal/globe.cjs in the reel repo):
  8 width-0 Sources standing on a 5 cm JEKcad Santa inside a lens-part snow globe were each drawn as a 20 mm tube,
  covering his face and front ("earmuffs", "binoculars"). The fix on main was used: the take was re-recorded on main
  6ed32f88 with `body: 'none'` on every source. The aims re-solved there were unchanged, and so were the retina readings
  (1.2628x full and 1.0000 drained).

## RB-49: Request: a fan-out grating (a dot-projector DOE) that splits a beam into an even N x M grid of orders
- Status: open (request). 20 Dec 2026 (same reel).
- Checked, 29 Dec 2026 (main d9a7edbb): no fan-out grating (read in the code).
- Area: parts/grating.js, core/nlc.js `gratingOrders` (each order's share is `eff * sinc(m - blaze/nm)^2`: a blazed
  grating's envelope, so at most two orders carry most of the light).
- What happens: Face ID's dot projector (and Kinect's, and a LiDAR's) sends a laser chip's pattern through a diffractive
  optical element that copies it into many equal tiles (a Dammann or fan-out grating: a 3 x 3, 5 x 5 ... array of orders,
  each about the same power). With the Grating part the best even split is blaze = half the wavelength: orders 0 and +1
  at 40.5% each, -1 and +2 at 4.5%, and so on. The reel crosses two such gratings (one rolled 90 degrees) to get 2 x 2
  tiles and drops the weak orders with the bench's minPower (2%), losing 35% of the light that a real DOE would put into
  more tiles.
- Expected: a grating option (or a "DOE" part) with an even fan-out: N orders across and M up (one part, crossed in 3D),
  each a set share (an efficiency, e.g. 75–85% in all, the rest in the zero order or lost), so a dot projector's or a
  laser show's pattern is one real part.
- Reproduce: a 940 nm Source (pattern 'line', 15 rays, divergence 13 degrees) through two transmission Gratings 257 lp/mm,
  blaze 470, eff 100 (the second roll 90), onto a screen 300 mm away, minPower 0.01: the screen's hits fall off as
  sinc^2 from the 0/+1 pair outward; there is no setting that gives 3 or more equal orders.

## RB-50: A Cassegrain's camera gets no diffracted field: the beam's middle stops on the back of the secondary
- Status: open. Found 20 Dec 2026 (hand-made reel "Why did Hubble need glasses?", chal/hubble.cjs + chal/hubbleprobe.mjs in
  the reel repo), confirmed on 8239765.
- Checked, 29 Dec 2026 (main d9a7edbb): field on: no field on the camera, both beams end on the secondary, CCD peak 3360.15 for the good mirror (k -1.0023) and the flawed one (k -1.0139) alike.
- Area: engines/diffraction.js `popScreenPrep` (only beams whose `endEl` is the screen count), the beam tree (a source's
  pilot beam follows its middle ray), engines/ccd.js `ccdBands` (falls back to ray counts).
- What happens: Hubble's optics at full size: one round source 2400 mm wide (pattern hex, 31 rays, 550 nm) on the axis,
  the 2.4 m main mirror (R 11040, k -1.0023, a 280 mm hole), the 300 mm convex secondary 4906 mm out (R -1358,
  k -1.4967), a CCD (640 x 384, 5 um) at the focus 1500 mm behind the main mirror. The trace has ONE beam, and its middle
  runs into the back of the secondary, so no beam ends on the CCD: `diffraction(ccd)` is null and the CCD only counts rays.
  Its peak then comes in whole rays: 2578, 5151, 7722, 10310 ... e-; the flawed mirror (k -1.0139) reads 5149 against
  4.12e5 for the good one, and moving the CCD 2 mm off focus drops the good one to 1.0e4: a ray count, not the Airy
  pattern. The same with the secondary's baffle taken away. Every on-axis telescope with a central obstruction
  (Cassegrain, Ritchey-Chretien, Schmidt-Cassegrain, Newtonian) has this.
- Expected: the field reaches the camera through the annulus the obstruction leaves (the obstruction as a dark disc in the
  pupil), so the camera shows the obscured Airy pattern and its aberrations. The lens designer does this already for the
  same parts as an assembly (its PSF and encircled energy treat the secondary as a shade: Strehl 0.9997, 90% in 0.1").
- Reproduce: the bench above (chal/hubble.cjs `els({rays: 31})`), `B.trace()`: beams 1; `B.ccd('Camera sensor', {frame:true})`
  peak in multiples of one ray's electrons; `diffraction(el)` (engines/pd-cavity.js) returns null.
- Reel's handling: every number and the camera's picture come from the lens designer (an assembly of the same mirrors,
  psfAnalysis), not the bench's CCD; the CCD stays as the camera's place in 3D.

## RB-51: A part's height (z) is cut to 2000 mm without a word
- Status: fixed in fc13a9d3, on main (heights go up to 100 m). Fixed 23 Dec 2026. Was: open. Found 20 Dec 2026 (same reel), confirmed on 8239765.
- Area: state/elements.js normElement (`base.z = clamp(+e.z, 0, 2000)`).
- What happens: a full-size telescope (a 4 m tube) needs its axis about 2.2 m up for its body to clear the table. Loaded
  with z 3000, every part comes back at z 2000 (headless `element('M').z` -> 2000), so the optics sit 1 m lower than the
  STL body built round them (placed at 3000 by its own numbers) and the light runs outside the tube, with no warning.
- Expected: either a higher limit (the bench already holds parts 20 m apart), or a note when a height is cut.
- Reproduce: `openBench({ elements: [{ type: 'mirror', name: 'M', z: 3000, ... }] })`, `element('M').z` -> 2000.
- Reel's handling: the axis at 2000 mm and the tube's aft shroud made 3.9 m wide instead of Hubble's 4.3 m.
- Met again 20 Dec 2026 (hand-made reel "Why is there a ring round the Moon?", chal/halo.cjs in the reel repo), on
  8239765: a night-sky scene lifted to z 3000 so the breadboard drops out of the picture came back at z 2000 (the parts
  and their light 1 m below where the camera looked: an empty frame). Reel's handling: everything at z 2000.

## RB-52: A tipped source's converging (or diverging) fan doesn't meet at one point; its "up" rays start along the beam
- Status: fixed in d1650fd (the pattern laid out square to the beam, the divergence turned about its own axis: a tipped fan is the level fan turned). Fixed 20 Dec 2026.
  confirmed on 8239765. (The same reel also met RB-51: a 10 m target chamber can't stand at full size, so it is drawn 1:6.)
- Area: engines/trace.js, the source's launch (`off = { zh: zOf(src) + u * src.width, ... }`, `ev = e0 + u * divergence`,
  `a = angle + t * divergence`).
- What happens: for a source with pattern 'hex' (or 'cross', 'grid') and a tip, a ray's offset up the beam (u) is put
  straight up (z) instead of across the tipped beam, and the divergence is added to the azimuth (t) and the elevation
  (u) as if the beam were level. So a steeply tipped fan neither stays round nor converges to one point. A source
  77 mm wide, tip -66.5 degrees, divergence -5.33 (made to meet 828 mm away), hex, 7 rays: a screen 0.2 mm past where
  they should meet reads them spread over +-5.8 mm (rms 3.7 mm) instead of a few micrometres; the same fan level (tip 0)
  meets as expected. And because the offset is vertical, a ray of a steep beam starts up to half the width along the
  beam: an absorbing screen 25 mm in front of a 60 mm beam tipped 66 degrees lets 8% of it start past it.
- Expected: the pattern laid out in the plane square to the beam (as roll already turns it), and the divergence applied
  about the beam's own axis, so a tipped fan is the level fan turned.
- Reproduce: headless, one source { x: 1974, y: 0, z: 4540 (or 2000 with RB-51), angle: 180, tip: -66.47, width: 77,
  divergence: -5.33, pattern: 'hex', rays: 7, gauss: false } aimed at a point 828 mm away, and a screen (tip 90, length 14)
  0.2 mm past that point: `screen().profile` lo/hi about -5.8 / +5.8.
- Reel's handling: each beam is a parallel source focused by a fused-silica lens in its port (as NIF's final focus
  lenses do), and the shutters stand 55 mm in front of the lasers.
- Met again 21 Dec 2026 (hand-made reel "Spin a bowl of liquid, get a telescope mirror", chal/spin.cjs in the reel repo),
  on 8239765: starlight straight down onto a liquid mirror, a parallel source { z: 1250, angle: 0, tip: -90, width: 290,
  pattern: 'hex', rays: 15 }. The hex collapses into the plane x = 0: every ray's offset up the beam goes along the beam
  (they start at z 1105 to 1395), and the half that start above the source's own plane stop where they cross it (z
  1250.5), so 154 of its 338 rays never leave (headless: `lastTrace.rays` with only 2 points). The 'line' pattern tipped
  the same way is right at any angle. Reel's handling: six 'line' fans at 0, 30, ..., 150 degrees (a spoked cone).

## RB-53: Two windows face to face (a glass wall flush against a block of water) let no light through
- Status: fixed in fc13a9d3, on main (faces lying on each other are one face between the two glasses, as in a cemented lens; a gap is still air). Fixed 23 Dec 2026. Was: confirmed 20 Dec 2026 (hand-made reel "Why does Santa look bigger in a snow globe?", chal/globe.cjs and chal/globe-probe4.mjs in the reel repo), on the latest build (the reel repo's site/ copy, 20 Dec).
- Area: engines/trace.js, two prism parts (shape 'window') whose faces touch (nestGlass / mixGlass: which glass is on
  each side of a face that another part's face lies on).
- What happens: a block of water (prism, shape 'window', 40 mm thick, material Water) with a 3 mm N-BK7 window placed so
  its back face lies exactly on the block's front face (a fish tank's glass wall). A beam from outside, or from a source
  inside the water, never reaches a screen beyond: the trace returns 400 beams and drops 2400 (a runaway), the screen
  reads nothing. Move the glass 0.01 mm away (an air film) and the screen reads 4.4 mW of the 5 mW sent, as expected.
  Either window alone passes the light.
- Expected: two parts whose faces touch act as one cemented face (water to glass: n 1.333 to 1.517, about 0.4%
  reflected), as a lens's own cemented faces do, and the light goes on.
- Reproduce: headless, { source x -50, width 4, divergence 0, rays 5 }, { prism 'window', x 0, size 40, thickness 40,
  Water }, { prism 'window', x 21.5, size 40, thickness 3, N-BK7 }, { screen x 60, angle 180, length 30 }: trace() gives
  beams 400, dropped 2400, screen() null. With the glass at x 21.51: screen power 4.4.
- Reel's handling: the "flat-sided tank" is the water block alone (its glass walls left out: 3 mm of flat glass moves the
  picture under 1 mm and doesn't change its size), said in the caption.

## RB-54: Three filters in one plane (stacked gels, or one per height) lose all the light
- Status: fixed in fc13a9d3, on main (faces in one place are each met once, however many). Fixed 23 Dec 2026. Was: confirmed 20 Dec 2026 (hand-made reel "I'm one fibre in a fibre-optic Christmas tree", chal/ftree.cjs in the reel repo), on 8239765 (the reel repo's site/ copy).
- Area: engines/trace.js, filter parts (kind 'filter', not reflecting) whose surfaces lie in the same plane where a ray
  crosses them (the straight-on pass for a filter, the beam splitting at line 1596).
- What happens: a beam crosses filters that share one plane. One or two pass it as expected (ND od 0.1 each: 3.97 mW,
  then 3.15 mW of 5 mW). With three or more the trace runs away: 400 beams, 10 dropped, and the screen beyond reads
  nothing. It happens whether the filters stand at the same height or at different heights whose round apertures overlap
  where the ray crosses (the reel's case: one colour gel per slice of a tree at z 112, 126, 140, each 60 mm across, all
  at the same x and y: light from every slice met all three, and two thirds of the tips went dark).
- Expected: each filter acts once, in turn (three ND 0.1: 5 × 10^-0.3 = 2.5 mW), as three filters 1 mm apart do.
- Reproduce: headless, { source x 0, z 75, angle 0, wavelength 590, width 2, rays 5 }, k × { filter x 50, z 75, angle 0,
  length 60, ftype 'nd', od 0.1 }, { screen x 100, z 75, angle 180, length 20 }: k = 1 → 3.97, k = 2 → 3.15, k = 3 →
  trace() { beams: 400, dropped: 10 }, screen() null. Filters at x 50, 51, 52: 3.6 (band-pass, tmax 90: 0.9^3 × 5).
- Reel's handling: one gel (a round band-pass filter 70 mm across at the middle slice's height) covers all three slices,
  as one gel over one bulb does in the real tree.

## RB-55: In 3D, faces under a few cm apart flicker when seen from metres away (the camera's near plane is 1 mm)
- Status: fixed in fc13a9d3, on main (the near plane is up to a quarter of the way to the nearest part; a source's glowing face is drawn clear of its module). Fixed 23 Dec 2026. Was: open. Found 20 Dec 2026 (reel "Why did Hubble need glasses?", seen by the user after approval; the same flicker the user saw on the table in the spin reel), on 8239765.
- Area: ui/view3d.js line 242, `new T.PerspectiveCamera(35, 1, 1, 2e5)`: near 1 mm, far 200 m, fixed.
- What happens: with the near plane at 1 mm, a 24-bit depth buffer separates faces about z^2 / (near x 2^24) apart:
  about 1 mm at 4 m and 24 mm at 20 m. Any two faces closer than that fight frame to frame as the camera moves. Seen
  here: a 2400 mm wide source (Hubble's starlight) viewed from about 20 m. Its glowing disc is 0.6 mm thick (0.15 mm with
  body "none") in front of a 20 mm module, and it flickers with dark streaks every frame (frames 30 to 33 of the reel).
  Any large bench seen whole (a telescope, a long table) has the same problem wherever faces touch or sit close.
- Expected: a near plane that follows the view (for example a fraction of the distance to the target, or of the scene's
  size), or a logarithmic depth buffer, so faces a fraction of a millimetre apart stay apart from any distance.
- Reproduce: a source 2400 mm wide, `J.view3d.look([-14000, 16000, 14000], [2200, 0, 2000])`, then nudge the eye a few
  mm a frame: the source's disc flickers with dark streaks.
- Reel's handling: the recorder (vid/rhubble.cjs, NEAR=300) loads the page with the near plane at 300 mm, by replacing
  that one line as the page is served to the recording browser. Nothing else changes, and the closest view is 430 mm away.

## RB-56: In 3D, ambient occlusion comes and goes from one frame to the next when the view moves a little at a time
- Status: fixed in f5aca415, on main (ambient occlusion is gone from the 3D view). Was: open. Found 21 Dec 2026 (hand-made reel "Why does Santa look bigger in a snow globe?", vid/rglobe.cjs in the reel repo), on main 6ed32f88.
- Area: ui/view3d.js `draw()`: `moving = now - R.lastDraw < 180`. A draw within 180 ms of the one before has no occlusion,
  and one 220 ms later puts it back.
- What happens: a recording moves the camera a few mm per frame (`J.view3d.look` then `J.redraw()`, the page's clock
  stepped 33 ms a frame). Whether a frame gets the occlusion depends on how long the last draw was ago, so some frames
  have it and the next does not. Every crevice blinks: where Santa's boots meet his hill, his beard meets his head, the
  trim ring meets the plinth. The picture's mean brightness in a crevice steps by about 2.5 of 255 on those frames. It
  reads as clipping flicker. A person turning the view slowly in the app sees the same pop each time they pause.
- Expected: a view that moves slowly (or any view drawn by `J.redraw()` from a script) keeps its occlusion. Or a
  `J.view3d` option to draw it in every frame, so frame-by-frame output is steady.
- Reproduce: a bench with a part standing on another. In a loop, `J.view3d.look()` the eye 1 mm further each step,
  `J.redraw()`, advance the clock 33 ms and take a screenshot. Compare a crevice's brightness frame by frame: it jumps
  on some frames.
- Reel's handling: the recorder runs the page's clock 400 ms on after each camera move (AO=400) before its shot, so the
  occlusion is in every frame. The app is not changed.
- Seen again 21 Dec (hand-made reel "How does a privacy screen hide your phone?", vid/rpriv.cjs in the reel repo, app on
  the reel server 8766): the workaround does not always hold. Close-ups 140–180 mm from a phone's slatted film, the
  camera moving under 1 mm a frame and nothing else changing: with the clock run 400 ms on after each move, the
  occlusion still comes and goes on every other frame (the phone's rim and the gaps between slats darken and clear:
  A, B, A, B; 19% of the picture's 16 px blocks flip at 10.6–10.9 s, 5% in the view from above). The same frames
  rendered with the occlusion pass off are steady. That reel's handling: the occlusion off in the recorder's copy of
  the page (`NOAO=1`, visual only), as RB-62's.
- Seen again (22 Dec 2026, "How does a car's head-up display put numbers on the road?", jek-insta vid/rhudup.cjs,
  page from the reel server 8766): not only close up. Wide views 5–7 m from a car (JEKcad parts on a road slab), the
  camera moving ~3 mm a frame, clock run 400 ms on after each move: the whole picture's shading jumps on single frames
  (mean grey level ±7.5 of 255, A, B, A), 95 times in 25 s, up to 38% of 16 px blocks flipping at 17.6–18.6 s. With
  the occlusion off the same views are steady. Handling: `NOAO=1` for the whole reel.

## RB-57: In 3D, water and every glass look the same, and a thin glass shell looks as full as a solid ball
- Status: open in part. Found 21 Dec 2026 (hand-made reel "Why does Santa look bigger in a snow globe?", vid/rglobe.cjs and
  chal/globe.cjs in the reel repo), on main 6ed32f88.
- Checked, 29 Dec 2026 (main d9a7edbb): the shell with air in the middle and the same with water now differ by about 22% in brightness (Finest). Water still has no look of its own, nor has any one glass.
- Area: ui/view3d.js `mat.glass` (`0xa9d8e6`, opacity 0.3, both sides drawn) and `mat.of` (core/looks.js
  `BODY_LOOKS`: only Si, Ge, ZnSe and CaF2 have a look of their own; Water and every glass get the same light blue). The
  tint is per face, not by thickness.
- What happens:
  - A snow globe is a lens part: glass R 50/47 mm, an AIR gap, glass. Drained, it is drawn as its two 3 mm shells.
  - Each face carries the same 0.3 tint, so the empty shell looks like a ball of blue water.
  - The water as a part of its own (a 2-surface Water lens inside the shell) adds two more faces of the same blue.
  - Full and drained differ only slightly; a viewer cannot tell a drained globe from a full one.
- Expected:
  - Water drawn as water (a bluer, clearer look in `BODY_LOOKS`).
  - A part's tint growing with the thickness light goes through (or at least a thin shell drawn clearer than a solid), so
    an empty glass vessel looks empty.
- Reproduce: a lens of 4 surfaces R 50, 47, -47, -50 (gaps 3, 94, 3), N-BK7 | AIR | N-BK7, then the same with Water in the
  middle. In 3D from the side, the two pictures differ by under 3% of their brightness.
- Reel's handling: the water is a part of its own, taken off the bench when drained (a 0.05 mm air gap from the glass:
  RB-53). A JEKcad snow STL floats in the water and is swapped for one settled on the hill when drained. A tag reads
  "AIR inside (drained)".

## RB-58: A receiving horn reads 0 mW from any source but a horn: no far-away (plane-wave) radio source
- Status: open in part. Found 21 Dec 2026 (hand-made reel "Why did Arecibo hang a dome over its dish?", chal/areci.cjs in the
  reel repo), on main 6ed32f88.
- Checked, 29 Dec 2026 (main d9a7edbb): a plain Gaussian source gives the horn 0.287 mW now; a wide uniform (fan) source still reads 0, and a plain source stops at 1 mm wavelength (300 GHz).
- Area: the RF parts (a detector set up as a millimetre-wave receiving horn, `mmw`) and the sources: the horn's reading
  is worked out only from a transmitting horn's own beam, not from rays or a field that reach it from a plain source.
- What happens:
  - A radio telescope's signal comes from a star: a plane wave. The bench: a plain source (wide, no divergence, any
    wavelength, the field on or off) pointing at a concave mirror, the receiving horn at the mirror's focus.
  - The rays land on the horn's mouth (the trace shows them there), but the horn reads 0 mW.
  - Swap the plain source for a transmitting horn and the receiving horn reads a power. There is no source that stands
    for a far-away emitter (a plane wave over an aperture) in the RF area.
- Expected: a receiving horn reads the power of whatever reaches its mouth (rays or the field), or the RF area has a
  far-field / plane-wave source, so a dish antenna can be shown receiving from the sky.
- Reproduce: a source 300 mm wide pointing down onto a mirror R 1000 mm facing up; a detector with mmw (a receiving
  horn) at the focus, 500 mm above the mirror, facing down. `J.detector(name).mw` is 0; with a transmitting horn in the
  source's place it is not.
- Reel's handling: the reel is told with the app's ray optics instead (a source of rays standing for the radio signal,
  a bare photodiode as the receiver), labelled "drawn as rays". The app is not changed.

## RB-63: The 3D view always draws a breadboard under the parts, with no way to hide it
- Status: open (a request). Found 21 Dec 2026 (hand-made reel "How do satellites talk by laser across 5,000 km?",
  vid/rsat.cjs and chal/sat.cjs in the reel repo), on main 6ed32f88.
- Checked, 29 Dec 2026 (main d9a7edbb): View has a Background menu for 3D now, but nothing hides the breadboard (read in the code).
- Area: ui/view3d.js `board(box)`: the board is made to cover every part with 75 mm to spare, whatever the bench shows.
- What happens:
  - A bench of two satellites 10 m apart (a scale model of a link in space) is drawn sitting on a 10 m breadboard.
  - The breadboard colour, the holes switch and the theme change its look, but nothing removes it; a scene in space, in
    the sky or under water still sits on an optical table.
- Expected: a view option to hide the breadboard (and its shadow), saved with the bench, as the 2D view can leave out the
  hole grid.
- Reproduce: two parts 10 m apart, open 3D: a 10 m board under them.
- Reel's handling: the recorder hides `R.groups.board` on the page it records (visual only); the light and the readings
  are not touched.

## RB-59: A beam's Gaussian envelope in 3D is too faint to see at metre scale, and has no strength setting
- Status: open (a request). Found 21 Dec 2026 (the same reel), on main 6ed32f88.
- Checked, 29 Dec 2026 (main d9a7edbb): the envelope's opacity is 0.2 on the dark theme (was 0.16); still no strength setting (read in the code).
- Area: ui/view3d.js, the envelope tube (`MeshBasicMaterial`, opacity 0.16 additive in the dark theme, 0.22 otherwise,
  times the power share).
- What happens:
  - The envelope is the only drawing of a beam's diffraction spread (the geometric rays of a Gaussian source stay
    parallel, as they should), so a link where the spread is the story has to show the envelope.
  - A beam 3.9 m wide seen from a few metres away is a pale green haze at 0.16; on a dark background it barely shows.
  - There is no setting for its strength.
- Expected: a strength (opacity) control for the envelope in the light settings, or a tube drawn stronger when the rays
  are off.
- Reproduce: a Gaussian source, w0 0.16 mm, 198,400 nm, a screen 10 m away, rays off, envelope on, 3D dark theme.
- Reel's handling: the beam is three coincident sources, each a third of the power, with colours a hair apart (so they
  are not merged into one envelope); the app's reading of the beam's width is the same as with one.

## RB-60: In 3D, a phosphor screen's glow comes and goes from frame to frame, and vanishes once the still view is drawn
- Status: can't reproduce. Found 21 Dec 2026 (hand-made reel "Your projector has a million tiny mirrors", vid/rdlp.cjs and
  chal/dlp.cjs in the reel repo), on main 6ed32f88.
- Checked, 29 Dec 2026 (main d9a7edbb): a lit phosphor face stayed lit in every shot, at Fast and Finest, decay 0.05 to 30 s, camera moving, standing still 6 s and traced again after. If it comes back, add the bench's JSON here.
- Area: ui/phosphor.js (`phosTick`, `phosphorKick`, `paint`), ui/view3d.js `phosphorMesh` (its CanvasTexture), and the 3D
  view's still-frame pass (ambient occlusion, drawn once the view stands still 180 ms).
- What happens:
  - A projector bench: 64 mirrors image a lamp's light onto a 150 mm phosphor screen (glow white, decay 0.01 to 0.1 s).
    The bench is traced every 1/30 s and the page clock advanced 33 ms between screenshots (Playwright's clock).
  - In the same run, from the same bench, some shots show the glowing picture and some show the face pure black
    (0, 0, 0): not even the unlit phosphor's dark green-grey. The order of the shots changes which ones are black.
  - Whenever the page clock runs on 250 ms or more with the view standing still (the occlusion pass), the glowing
    picture is gone: AO 0 or 100 ms lit, AO 250 ms black, same camera, same bench.
  - With decay under about 1 s and nothing traced again for a second, the glow fades to dark under light that has not
    changed (the kick after a gap decays the glow, and a fresh source list is not taken, so it is not lit again).
- Expected: a phosphor face lit by light that stands still keeps glowing, in every frame, whatever the camera does and
  whether or not the still-frame pass has been drawn.
- Reproduce: a source of 30 mm width, hex 75 rays, onto a phosphor screen (decay 0.1) 400 mm away; in 3D, trace and
  `J.view3d.look()` a few times 33 ms apart from three cameras in turn, then screenshot each; then from one camera run the
  clock 400 ms on and screenshot.
- Reel's handling: the screen is a plain screen part hidden in 3D (hide3d: the light still lands on it); its own
  reading (`J.hitsOn`, binned into the 64 pixels) is painted onto the JEKcad screen board and labelled as an illustration
  of the simulator's reading. The app is not changed.

## RB-61: A mirror can only be round (or an ellipse): no square or rectangular outline
- Status: open. Found 21 Dec 2026 (the same reel).
- Checked, 29 Dec 2026 (main d9a7edbb): round or elliptical only (read in the code).
- Area: parts/mirror.js (`length`, `height`: a disc, or an ellipse "length across, height up"), engines/trace.js mirror
  aperture, ui/view3d.js `case 'mirror'` (sagSolid of a round outline).
- What happens: a DLP chip's micromirrors are squares side by side. As the app's mirror parts they are 64 discs with
  gaps between them (light lands on the chip between the mirrors and is lost; the corners are missing), and they look
  like a grid of coins, not a chip.
- Expected: a mirror outline "round" (as now) or "rect" (length across x height up), traced and drawn as a square or
  rectangle, as real flat mirrors, prism faces and DMD mirrors are.
- Reproduce: a flat mirror with length 2.3; in 3D it is a disc; rays at its corners (1.1, 1.1) from its middle miss.
- Reel's handling: round mirrors, said in the caption ("drawn round: the simulator's mirrors are round"). The app is not
  changed.

## RB-62: In 3D, the ambient occlusion differs from frame to frame while a part is being moved, even with the view held still
- Status: fixed in f5aca415, on main (ambient occlusion is gone from the 3D view). Was: open. Found 21 Dec 2026 (hand-made reel "How do satellites talk by laser across 5,000 km?", vid/rsat.cjs in the reel repo), on main 6ed32f88. Related to RB-56, but the RB-56 workaround (run the page clock on after each camera move) does not cure it.
- Area: ui/view3d.js `draw` / `aoPass` (GTAO, drawn once the view has stood still 180 ms).
- What happens:
  - A part (an imported STL telescope) is moved a little each frame with `J.set(name, { y })` and `J.trace()`.
  - The dark occlusion round a neighbouring part (a terminal's pedestal on a satellite's face) is there on some frames
    and missing on others, so it blinks.
  - Running the page clock 400 ms after each move, waiting 1.2 s in real time for the rebuild first, or running on until
    the last draw had the occlusion pass, all still give the blinking. With the occlusion off, the frames are steady.
- Expected: the occlusion the same on every frame where the scene is still, whatever was rebuilt before it.
- Reproduce: two STL parts touching, one moved 0.4 mm per frame with J.set; screenshot after the clock has run 400 ms each
  time; compare a crevice's brightness frame by frame.
- Reel's handling: the occlusion is turned off for this reel in the recorder's copy of the page (visual only).

## RB-64: In 3D, a thin metal coating looks like smoky tinted glass, not a (part) mirror of its colour
- Status: open. Found 21 Dec 2026 (hand-made reel "Why are astronaut visors gold?", vid/rvisor.cjs and chal/visor.cjs in
  the reel repo), on main 6ed32f88.
- Checked, 29 Dec 2026 (main d9a7edbb): Fast and Finest: 60 nm of gold looks gold-brown, 20 nm still brown-grey.
- Area: ui/view3d.js `COAT_FS` / `coatMat` (a coated face's shell), from core/looks.js `coatLook`.
- What happens:
  - A coated face is drawn as its reflectance colour times a fixed "room" of 0.5 (plus the view lights' small highlights,
    power 30), with opacity 1.3 x its largest reflectance, over whatever is behind it.
  - A 20 nm gold film (a one-layer metal stack: R 29%, 35%, 58% at 450, 550, 650 nm in the app's own trace) is drawn at
    about 0.3 of white in red and 0.15 in blue, three-quarters opaque: on the dark bench a gold visor reads as smoky grey-brown glass.
  - A real gold visor in sunlight looks gold because it mirrors the bright scene round it. Nothing bright is ever
    reflected in the view: not the bench's own sources (the Sun shining on it), not the parts round it.
- Expected: a part-reflecting metal film recognisable as a (dimmer) mirror of its colour, e.g. the reflectance drawn
  against a brighter room term, or lit by the bench's own sources that land on it.
- Reproduce: a lens part (polycarbonate meniscus, R 165 / 163 mm) with surfaces[0].coat = { mode: 'stack', design: 550,
  layers: [{ n: 1, d: 20, metal: 'Au' }] }; 3D view on the dark bench; then d: 60. At 20 nm the face is brown-grey; only
  near 60 nm (R over 70% in red) does it read as gold.
- Reel's handling: no change to the app's colours. The reel's thin film is 30 nm (the app's numbers for it: 22% of the
  light and 4% of the heat reach his face), which the view draws a recognisable bronze-gold, and the close-ups face the
  visor towards the view's main light so its highlight shows.

## RB-65: In 3D, a Gaussian beam's envelope is drawn as straight lines between samples up to 156 mm apart, so a waist near its start looks like a cone
- Status: fixed in 813eba97 (points are added about each waist). Found 21 Dec 2026 (hand-made reel "How do satellites talk by laser across 5,000 km?", vid/rsat.cjs and
  chal/sat.cjs in the reel repo), on main 6ed32f88.
- Checked, 29 Dec 2026 (main d9a7edbb): w0 0.64 mm, 198.4 µm, 10 m leg: at 8 mm drawn 1.028 mm, true 1.016 (it was 1.397).
- Area: ui/view3d.js, the envelope tubes (`steps = Math.max(8, Math.min(64, Math.round((tb - ta) / 4)))`, samples evenly
  spaced along the segment).
- What happens: a 10 m segment is drawn from 64 rings 156 mm apart, joined by straight lines. A beam whose Rayleigh range
  is shorter than one step is drawn as a cone from its start: a Gaussian source with w0 0.64 mm at 198.4 um (zR 6.5 mm)
  is drawn 1.40 mm in radius 8 mm out where the app's own beam reads 1.02 mm (and 1.96 vs 1.52 at 14 mm); the
  hyperbola's near-parallel waist never shows in a close-up.
- Expected: rings spaced by the beam's own scale near a waist (e.g. a few per zR either side of it, then wider), so a
  close-up of a long segment shows the waist's shape.
- Reproduce: chal/sat.cjs's bench (a Gaussian source and a screen 10 m away, envelope on), 3D view close to the source.
- Reel's handling: shown as the app draws it (both beams' starting widths are right; the 8 cm beam's near field is drawn a
  little wider than it is); the reel's close-up keeps within 15 mm of the start, and the numbers shown are the far
  screen's readings.

## RB-66: Light that a polariser stops is not drawn at all, even along its path before the polariser
- Status: can't reproduce on main cb0af527, headless: crossed polarisers give one line to the second at weight 1. The 3D glare case was not tried. Checked 23 Dec 2026. Was: reported (21 Dec 2026), confirmed headless and in the 3D view.
- Area: ray tracing / drawing (engines/trace.js: a ray's entry in `lastTrace.rays` carries one weight `w`, the power it
  has at its END; ui/render.js and ui/view3d.js draw the whole entry at `powerFade(rayPowerShare(r))` from that `w`). A
  polariser is not an event that starts a new entry, so a ray it absorbs keeps one entry from its last split to the
  polariser, with the power left after the polariser.
- Found: 21 Dec 2026, "Why do polarised sunglasses kill the glare off snow?" (jek-insta vid/rsung.cjs, chal/sung.cjs).
- What happens: with "Fade weak rays" on (the default), a beam that a polariser blocks disappears from wherever its entry
  starts (the source, or the last reflection or refraction) up to the polariser, though it carries its full power
  there. The bench's panel counts it under "Dropped below the power floor". Examples:
  - 2D, crossed polarisers: a p-polarised laser (1 mW) → P1 (axis 0) → P2 (axis 90): ONE entry from the laser to P2, w
    3.75e-33, so nothing is drawn between the laser and P2 (P2 at axis 0: the entry runs to the detector with w 1).
  - 3D, glare off ice into a polariser (axis 90): the s-polarised glare, 3.54e-2 mW from the bounce to the polariser,
    is one entry with w 1.3e-34, so no glare is drawn between the ice and the polariser; the incoming beam ends on the
    ice as if nothing bounced. Taking the polariser away draws the glare (w 3.54e-2).
- Expected: light drawn by the power it carries along each leg: the beam at full strength up to the polariser and only
  what passes after it (a weight per leg, or the polariser starting a new entry as a coated face does).
- Reproduce (headless, any bench): `{ source x -100, angle 0, rays 1, power 1, pol 'p', gauss false }`, polarisers at x 0
  (axis 0) and x 100 (axis 90), a detector at x 200; trace and read `lastTrace.rays`: one entry `[x -100→100] w ~4e-33`.
  On the page: the same bench in 2D or 3D shows no beam at all from the laser.
- Reel's handling: the sunglasses' lens is modelled as it is really made, a polarising film behind a clear polycarbonate
  lens (a 'window' prism, uncoated): the lens's front face splits the ray, so the glare up to the lens is drawn at its
  true power. Every number is read with that lens on the bench.

## RB-67: Suppressing a piece of a stock holder makes a duplicate, and the suppressed piece can't be unsuppressed
- Status: fixed in fc13a9d3, on main (a suppressed piece stays the holder's, none is made in its stead, and a saved double goes when the bench is opened). Fixed 23 Dec 2026. Was: reported (23 Dec 2026), confirmed on the page (APP_VERSION 1.1).
- Area: stock holders (state/elements.js, the holder re-seat that makes missing pieces again, `H.add`) with suppress
  (`J.suppress`, the bench's right-click Suppress).
- Found: 23 Dec 2026, scoping a "the bench builds itself" reel (jek-insta /tmp probe sup.cjs, from vid/bldprobe.cjs).
- What happens: on the Michelson example with stock holders on (holders.cjs mountAll), `J.suppress('Fixed mirror post',
  true)` leaves the post drawn: the suppressed post (id ei4ftd0g, `suppressed`) stays in the file and the holder makes
  a NEW post (id ex7nk7y1) at once. `J.suppress('Fixed mirror post', false)` then changes nothing: the name finds the new
  post, and the suppressed one stays suppressed in the file for good. Suppressing every holder piece of one optic lists 14
  "Fixed mirror …" pieces (7 suppressed + 7 new), and the holder is drawn throughout.
- Expected: a suppressed holder piece is hidden until unsuppressed (or Suppress is refused on holder pieces, with a
  message), and never leaves a hidden duplicate in the file.
- Reproduce: Examples › Michelson; give every optic its holder (Holder section); right-click the Fixed mirror's post ›
  Suppress: the post stays; save and look at the file: two "Fixed mirror post" bodies, one suppressed.

## RB-68: A screen's 3D face map draws blank (no fringes, no light) on the newer build
- Status: can't reproduce on fc13a9d3 (built on main cb0af527): the bench as described draws its fringes on the face, in the test page and the live one. Checked 23 Dec 2026. Was: reported (23 Dec 2026), seen on the page; not yet narrowed down.
- Area: 3D view, screen face maps (`ui/view3d.js`, the face-map texture), possibly the opaque-STL shadow change.
- Found: 23 Dec 2026, making the Michelson "bench builds itself" reel (jek-insta vid/rbuild.cjs).
- What happens: on the build of 20 Dec 23:37 (main after "opaque STL object casts its shadow"), the bare Michelson example
  (no holders) with the Output port's `faceMap: true` and the Laser's w0 4 draws the screen's face blank in 3D: no fringes
  and no light. `J.view3d.faceMaps()` lists the screen and `J.diffraction('Output port')` gives visibility 1, so the
  numbers are there; only the drawn map is missing. The same bench on the build of 20 Dec 12:01 draws ~8 straight
  fringes on the face.
- Expected: the face map drawn as on the earlier build.
- Reproduce: Examples › Michelson; Laser w0 4; Moving mirror angle 180.02; Output port › Face map on; open 3D and look at
  the Output port's face. Compare with the 20 Dec 12:01 build.
- Reel's handling: recorded on the earlier build (the F1 copy of main), whose face map draws.

## RB-69: With stock holders on, the Michelson's 8 mm beam reads narrower and weaker at the output on the newer build
- Status: not a bug: the Input port's plate holder and its clamp screw clip the 8 mm beam. Reported 23 Dec 2026.
- Checked, 29 Dec 2026 (main d9a7edbb): power 0.4834 with the mounts, 0.495 without; taking off only the Input port's mounts gives 0.4943. At w0 1 mm there is no difference. The reading names the parts that clip.
- Area: tracing through STL bodies (the opaque-STL shadow change), stock holders.
- Found: 23 Dec 2026, same reel as RB-68.
- What happens: the Michelson with every optic in its stock holder, Laser w0 4, Moving mirror 180.02, Output port face
  map on: `J.diffraction('Output port')` gives wy 2.90 mm and 0.41 mW on the build of 20 Dec 23:37, against wy 3.93 mm
  and 0.497 mW on the build of 20 Dec 12:01. Some holder piece seems to clip the beam vertically; which one is not known.
- Expected: if a piece really is in the 8 mm beam, say which (a clipping note or warning naming it); if not, the earlier
  numbers.
- Reproduce: as RB-68 with holders on (each optic's Holder section), then read `J.diffraction('Output port')` on both
  builds.
- Reel's handling: recorded on the earlier build; numbers on screen are from that build.

## RB-70: A broadband source's fringes ignore the path difference across the screen (tilted beams)
- Status: reported (23 Dec 2026).
- Checked, 29 Dec 2026 (main d9a7edbb): 560 nm, 150 nm wide, end mirror tilted 0.02°: the field agrees with the summed wavelengths at the centre, but 2 mm out its fringe contrast is 0.98 where the sum gives 0.17 (3 mm: 0.98 and 0.29).
- Area: coherence in the diffracted field (`cmode` "broad" / "line" on screens and face maps; `engines/field2d.js`,
  `engines/diffraction.js`).
- Found: 23 Dec 2026, the Michelson build reel's white-light beat (jek-insta vid/wlprobe.cjs, vid/wlcheck.py).
- What happens: Michelson, Laser cmode "broad", centre 560 nm, bw 150 nm (the app gives coh 2.09 µm), Moving mirror tilted
  0.02°, arms equal. The Output port's map shows full-contrast fringes across the whole 8 mm spot, identical to the
  560 nm single-frequency map. The tilt changes the path difference by about ±2.8 µm across the spot, more than the
  coherence length, so the outer fringes should wash out. Summing the app's own single-wavelength maps (400–700 nm,
  10 nm steps, Gaussian weights) differs from its broad map by up to 21 % at equal arms, 27 % at +0.5 µm and 41 % at
  +1 µm. With the mirror square (path difference uniform across the screen) the two agree to within 5.6 %. The
  coherence factor seems to be taken once per pair of beams (from the on-axis path difference), not point by point.
- Expected: the broad map equal to the spectrum-weighted sum of single-wavelength maps, so tilted white-light fringes
  are confined to a few fringes around the zero-path line.
- Reproduce: Examples › Michelson; Moving mirror 180.02; Laser cmode broad, wavelength 560, bw 150; read the Output
  port's map (or `J.diffraction`); compare with the weighted sum of cmode single maps at 400…700 nm.
- Reel's handling: not worked round. The white-light beat waits on the user's call (square mirror, where the app is
  exact, or drop it).

## RB-71: Two holders can be placed overlapping with no warning
- Status: reported (23 Dec 2026).
- Checked, 29 Dec 2026 (main d9a7edbb): Michelson with the laser moved 60 mm onto the Input port: the holders overlap and nothing is said.
- Area: stock holders (STL bodies), placement checks.
- Found: 23 Dec 2026, same reel.
- What happens: in the Michelson with every optic in its stock holder and the Laser at x −60, the Laser's V-clamp, post
  and post holder overlap the Input port's plate holder and clamp screw (mesh bounding boxes from `J.view3d.meshAt` and
  `partSize`: four overlapping pairs). The app draws them through each other and says nothing.
- Expected: a note or warning when two parts' solid bodies intersect, naming them.
- Reproduce: Examples › Michelson; holders on for the Laser and the Input port; Laser at x −60; look in 3D.
- Reel's handling: the Laser moved to x −90 (7 mm clear).

## RB-72: With the mirror square, the screen's 3D face map spreads over the screen's frame
- Status: fixed in fc13a9d3, on main (the map was cut to the face all along: the orange border showed only where a map was smaller than the face. The face is now painted to its edge whatever the map's size). Fixed 23 Dec 2026. Was: reported (23 Dec 2026).
- Area: 3D view, screen face maps (`ui/view3d.js`).
- Found: 23 Dec 2026, same reel.
- What happens: in the Michelson with the Moving mirror at 180.00 (one fringe fills the screen), the Output port's face
  map paints over its orange frame as well as the face.
- Expected: the map drawn only on the screen's face, inside the frame.
- Reproduce: Examples › Michelson; Output port › Face map on; Moving mirror 180.00; look at the Output port in 3D.
- Reel's handling: shown as the app draws it.

## RB-73: In 3D, the field-only beam is hidden by a screen's face where it passes in front of it
- Status: can't reproduce. Reported 23 Dec 2026.
- Checked, 29 Dec 2026 (main d9a7edbb): the entry's own view (azimuth 66°, elevation 34°, 95 mm) and two from the other side: the beam is drawn in front of the face up to where it lands. The change that did it was not found.
- Area: 3D view, draw order of the diffracted-field beam glow against screen faces and face maps (`ui/view3d.js`).
- Found: 23 Dec 2026, the Michelson build reel's payoff (jek-insta vid/fieldonly.cjs; probe in the session scratchpad).
- What happens: light set to field only (rays and envelope off). Looking at the Output port (0, −45, 75) from the beam's
  side and above (target the face centre, azimuth 66°, elevation 34°, 95 mm away), the beam from the cube runs towards
  the face, but its last ~15 mm, which lies in front of the screen (y −44 to −30) and projects onto the face, isn't
  drawn: the glow stops with a hard edge at the face's outline and the face map shows through. With the envelope on,
  the envelope is drawn over the face as expected, so it seems only the field glow is drawn underneath (transparent
  pass order or depth).
- Expected: the beam drawn in front of the face wherever it is nearer the camera, up to where it lands.
- Reproduce: Examples › Michelson; Output port › Face map on; light: rays off, Gaussian off, field on; 3D; look at the
  Output port from the cube's side and above.
- Reel's handling: to be decided by the user (frame the close-ups so the incoming beam isn't in front of the face, or
  show it as the app draws it).

## RB-74: At an interference null, the Gaussian envelope into the dark port is still drawn at full brightness
- Status: reported (23 Dec 2026).
- Checked, 29 Dec 2026 (main d9a7edbb): see RB-41: the envelope into the dark port is as bright as at the bright port.
- Area: 3D (and 2D) beam drawing of the Gaussian envelope (light › envelope), against the diffracted field's
  interference (`ui/view3d.js`, `engines/trace.js` beams).
- Found: 23 Dec 2026, the Michelson build reel's payoff (jek-insta vid/rbuild.cjs, still
  pitches/build-reel/envelope-field-count-nullwide-nullclose.png).
- What happens: Michelson, Moving mirror square and walked λ/4 to the dark fringe; `J.diffraction('Output port')` gives
  P = 8.7e-13 mW and the face map is dark. With light › envelope on, the envelope from the cube to the Output port is
  still drawn as bright orange as at a bright fringe, running into the dark screen. Its brightness seems to come from
  the traced power along each arm, which ignores the interference at the output.
- Expected: the envelope into a port drawn by the power the app itself gives there (dark at the null), or a note that
  the envelope shows each arm's power, not the interfered result.
- Reproduce: Examples › Michelson; Moving mirror 180.00 and moved λ/4 to the dark fringe (Output port reads ~0 mW);
  light: envelope on; look at the cube-to-Output-port beam in 3D.
- Reel's handling: to be decided by the user (shown as drawn, or the envelope off for the null beat).

## RB-75: The frequency-doubling example has two parts with the same name, so name-based calls reach only the first
- Status: fixed in fc13a9d3, on main (also the two cylindrical lenses of vortex-beams; a test checks every example). Fixed 23 Dec 2026. Was: reported (23 Dec 2026).
- Area: example bench `jek/tools/demos/frequency-doubling.jekray`; name lookup (`J.select`, `J.set`, `J.byName`).
- Found: 23 Dec 2026, trying the example for the JEK400 offer stories (jek-insta vid/rbuildfd.cjs).
- What happens: both lenses in the example are named "Lens, f ≈ 100 mm". Anything that works by name picks the first
  one: `JEKray.select('Lens, f ≈ 100 mm')` twice, giving each a holder, only ever reaches the 1560 nm row's lens.
- Expected: unique part names in the examples (e.g. "Lens, f ≈ 100 mm (1064 nm row)"), or a warning when a name is
  ambiguous in a name-based call.
- Reproduce: open Examples › Frequency doubling; in the console list the elements' names; call select/set by that name.
- Reel's handling: the example was dropped for the stories (the user's choice, not because of this).

## RB-76: Tipping the beam out of the bench plane splits the fibre arrival and the coupling drops to ~0 in one step
- Status: the jump was fixed in f6f8a573, on main since 23 Dec 2026 (the served build of 20 Dec bent such a beam twice). The in-plane focus that moved with a tip is fixed in d9840b67 and 0529979f on main since 24 Dec 2026 (8eb9612e): any curved face met out of the bench plane had it wrong, a tipped curved mirror most. Fixed 24 Dec 2026. Was: reported (23 Dec 2026).
- Area: fibre coupling (`engines/fibre-face.js`: `faceArrivals` / `groupsOf` / `arrival3` feeding `fibreCoupling`, behind
  the readout's "Coupling efficiency", `J.metric(name,'couple')` and the optimiser); the out-of-plane beam q.
- Found: 23 Dec 2026, a fibre-launch bench for the JEK400 offer stories (served build of 20 Dec, jek-insta site/).
- What happens: a single-mode launch (633 nm laser w0 1.5 mm; two 1" mirrors; asphere EFL 11.0 mm; SM fibre core 4.3 µm,
  NA 0.11 at best focus): `J.metric('SM fibre','couple')` 79.5 %. Turning a mirror in the plane (`angle`) falls off
  smoothly (±0.003° 57.0 %, ±0.005° 31.5 %, ±0.01° 2.0 %). Tipping it out of the plane (`tip`) does too, until a
  threshold, then drops in one step: M1 tip 0.006° 40.9 %, 0.0065° 36.4 %, 0.007° 0.007 %; Laser tip 0.006° 57.0 %,
  0.0065° 0.011 %. Past the threshold `J.arrivals('SM fibre')` gives two beams: a weak one (J 0.013) with the right
  focused q (≈0.0028 + 0.0108i mm) and a strong one (J 0.937) with q ≈ 6.63 + 0.0026i mm. It happens with a spherical
  lens too, and with no mirrors at all (laser aimed straight at the lens: tip 0.008° 44.0 %, 0.011° 0.006 %; the same
  turn in the plane 0.011° 26.0 %). The split starts at about 1.7e-4 rad of out-of-plane tilt at the lens.
- Also: below the threshold, tipping moves the arriving beam's in-plane focus (laser tip 0.004 → 0.02°: 1.8 → 8.6 µm)
  where the same turn in the plane leaves it at 1.5 → 1.3 µm; a round lens should treat both directions alike.
- Expected: coupling symmetric in tip and turn, one arriving beam, a smooth Gaussian fall-off.
- Reproduce: build the bench above, fibre at best focus; step `J.set('M1', { tip: d })`, `J.trace()`, read
  `J.metric('SM fibre','couple')` and `J.arrivals('SM fibre')`.
- Reel's handling: to be decided by the user (walk the in-plane knobs only, where the numbers are clean, or wait).

## RB-77: The "Three-layer broadband AR" preset has an eighth-wave middle layer where the design is a half-wave
- Status: fixed in bffe5e8c. Reported 26 Dec 2026.
- Checked, 29 Dec 2026 (main d9a7edbb): `core/film.js` has `2 * qwot(2.10, design)` for the middle layer.
- Area: Coating designer presets (`jek/tools/shared/core/film.js`, `filmPreset`, kind `bb3`: `qwot(2.10, design) / 2`).
- Found: 26 Dec 2026, the coating-designer tutorial reel (origin/main 8ca2c255).
- What happens: the preset gives MgF2 1.000 / Ta2O5 0.500 / Al2O3 1.000 QWOT (32.74 nm of Ta2O5 at 550 nm). On N-BK7 over
  420–680 nm, square on, it averages 1.70% (max 4.02%), worse than the single MgF2 layer's 1.42%.
- Expected: the usual quarter–half–quarter broadband design, the middle layer 2.000 QWOT (130.95 nm): with that thickness
  typed in, the same designer reads 0.186% mean, 1.91% max. Probably `* 2`, not `/ 2`.
- Also: from the preset, Optimise thicknesses stops at 0.405%; from the half-wave start it reaches 0.111%.
- Reproduce: Coating designer, λ₀ 550, band 420–680, substrate N-BK7, Preset… › Three-layer broadband AR; then type 130.95
  for layer 2.
- Reel's handling: the preset is not used; the reel adds its own layers.

## RB-78: Past a thin wire (a hair), the diffracted field stops before the first dark gap
- Status: fixed in 831d697d, on main since 30 Dec 2026 (37c0a6fb). A wire's light is sampled as a slit's of its width is: the field reaches past the first gap for beams of 0.1 to 1 mm waist, on 256 points up, and between the gaps it is the wire's own sinc². Was: open in part. Reported 27 Dec 2026.
- Checked, 29 Dec 2026 (main d9a7edbb): w0 0.2 mm: the grid runs to ±38 mm and shows the first gap at 18.78 mm; 0.1 mm: gaps at 18.79 and 38.98. w0 0.5 mm: it stops at ±17.3 mm, just short of the gap, and nothing says so.
- Area: `engines/field2d.js`, the sampling chosen after a mask (`dHold`, `fine`); a slit gets its own finer sampling, a wire does not.
- Found: 27 Dec 2026, probing the reel "How thick is your hair?" (origin/main 60f39885).
- What happens: a 0.07 mm wire in a 0.5 mm waist beam, screen 2 m away. The computed window is about ±8 to ±11 mm wide,
  so the screen shows a streak with no gaps, and nothing says that the pattern was cut short. With a 0.1 or 0.2 mm waist
  the window is about ±20 mm and the light fades out before the gap.
- Expected: dark gaps every λL/d = 18.6 mm either side, as the bench shows for a slit of the same width.
- Reproduce: laser 650 nm, w0 0.5 mm, field on, 1024 points; mask amp `1-rect(x/0.07)`; screen at 2000 mm, 120 mm long;
  Diffraction tab › Whole face. Then a slit stop of 0.07 mm instead.
- Reel's handling (29 Dec 2026): a 0.08 mm hair as an STL object, laser focused on a wall 50 mm away; there the pattern matches an exact sum.

## RB-79: In 3D, the beam past an opaque object is drawn over the object for a stretch
- Status: reported (29 Dec 2026).
- Area: `ui/view3d.js`, the diffracted field drawn as a volume (its depth against parts); cause not traced.
- Found: 29 Dec 2026, recording the hair reel (origin/main fcab108e, 3D graphics Fine).
- What happens: a beam goes through a 6 mm hole in a card (an STL object). Seen from the laser's side at an angle, the beam beyond the card,
  which the card should hide, is drawn over the card for part of its length.
- Expected: hidden by the card from the hole's edge on.
- Reproduce: vid/rhair.cjs in jek-insta, KIND=hair, eye (-75, -95, 120), target (14, 0, 60).
- Reel's handling: a view nearer the beam's axis.

## RB-80: Two mirrors exactly in one plane: the diffracted field counts only one of them
- Status: fixed in 083f9317, on main since 30 Dec 2026 (37c0a6fb). Light that went past one mirror was not looked for on another at the same place (`engines/trace.js`); now 0.7029 mW for 0.7029, and touching mirrors read as one twice as wide. Was: open. Confirmed 29 Dec 2026 (main d9a7edbb).
- Area: not traced; likely where beams that end on a screen are gathered (`engines/diffraction.js`) or split between faces (`engines/trace.js`), two beams alike in every number being taken for one.
- Found: 29 Dec 2026, checking RB-38.
- What happens: one Gaussian beam falls on two flat mirrors side by side in the same plane. The screen's field has the
  light of one mirror only: 0.3522 mW, with 2 arrivals, where each alone gives 0.3522 and the two together should give 0.70. With one
  mirror moved 1 nm along its normal it reads 0.7066, with 4 arrivals. A laser 0.01 mm off centre reads half as well. With the mirrors
  touching and w0 4 mm there is no field at all, though each alone gives 0.22 mW. Nothing says that light is missing.
- Expected: both mirrors' light, added with its phase.
- Reproduce: laser 633 nm, 1 mW, w0 12 mm at (-100, 0); flat mirrors, length 30, angle 135, at (212, 12) and (188, -12);
  screen, length 80, angle -90, at (200, 400); field on. Then move one mirror 1 nm along its normal. Touching: mirrors at
  (210.6066, 10.6066) and (189.3934, -10.6066), w0 4 mm.
