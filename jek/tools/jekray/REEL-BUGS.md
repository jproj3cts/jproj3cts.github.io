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
- Status: open: not worked on. Reported 22 Nov 2026 (vid/rcav.cjs, vid/rcavwin.cjs).
- Fix session, 28 Nov 2026: the cavity work is paused by the owner, so nothing in the cavity's drawing was touched. Left for when that work resumes.
- Area: cavity rendering, 2D and 3D.
- What happens: in a lasing cavity (laser-threshold example's parts) only the thin output beam is drawn; the
  circulating beam inside the cavity is not, in 3D or 2D; on the light theme nothing inside the cavity is drawn at all.
- Expected: the intracavity beam drawn by its power, like any other beam.

## RB-6: A dead laser's microwatt seed draws at full brightness
- Status: open: the owner's decision. Reported 12 and 16 Nov 2026 (vid/rleak.cjs, halve-the-pump).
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
- Status: open in part: the fan's brightness is the owner's decision; the rest can't be reproduced. Reported 26 Nov 2026 (vid/rsky.cjs).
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
- Status: open: not worked on. Reported 22 Nov 2026 (vid/rcavwin.cjs).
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
- Status: open. Confirmed 29 Nov 2026 (vid/rcadbuild.cjs in jek-insta).
- Area: JEKcad (jek/tools/jekcad), the bar at narrow widths.
- What happens: at a 540x960 css viewport, a "Lens" label with a small dot is drawn over the left of the Save button
  in the top bar ("L●ens Save"), so neither reads cleanly.
- Expected: the bar's items don't overlap at phone width (wrap, shorten or move one into the menu).
- Reproduce: open jek/tools/jekcad.html at 540x960, any document; look at the right of the top bar.
