# Second campaign's ledger: speed, and what a person is told while they wait

As `USERSIM-BUGS.md`, whose rules hold here too, for the second campaign (`SYLLABUS-2.md`). A finding is "reported" until an agent that
did not make the visit has made it happen again. Then: confirmed (with the cause, file and line); known (its US- number);
not a bug, with why; or can't reproduce. A fix gives times from before and after it.

Batch 1, 23 Dec 2026, the site as on main at cb0af527: B21N C21N B22E D21S D22E A21S A21N C22S C23E D21N B25S E21S, and `speed.mjs`
on the laptop and the server.

## Speed
| | Reported | By |
|---|---|---|
| SP-1 | Gaussian beams, a larger bench (confirmed on forty.jekray: 2655 lit dots before a drag, 38 during it): all light vanishes while a part is dragged, and nothing says so; on a small bench it stays | B22E, C22S, C23E |
| SP-2 | Diffracted field: while a part is dragged the glow gives way to the Gaussian outline (or to nothing, with a wide beam) without a word that it is a preview; figures and Strehl ratio of the old place stay at full brightness, looking current | A21S C21N C22S C23E |
| SP-3 | The first 3D opening: 3 to 4 s of a still flat bench, a small still label far from the 3D button (no graphics chip; time it on one) | A21S A21N E21S |
| SP-4 | The first click on Add: about 0.9 s of nothing | B25S |
| SP-5 | A theme change: 0.5 s of nothing, the box still says the old one | B25S |
| SP-6 | Closing or opening a part's panel: the whole bench is blank for a frame or two | B25S A21N |
| SP-7 | Opening the page: one task of 0.67 s on the laptop, 2.1 s at a third of the speed; with a slowed page it was held up for 2 to 3 s | speed.mjs, page.jsonl |
| SP-8 | Fox-Li: each change holds the page for 1.3 to 2 s; its sweep plays at 3 frames a second | speed.mjs |
| SP-9 | PDH lock: the sweep plays at 2 frames a second with holds of 1.6 s; a drag holds it for 0.7 to 0.9 s | speed.mjs |
| SP-10 | Fabry-Perot: dragging at 17 frames a second, the sweep at 7 | speed.mjs |
| SP-11 | Levitated trap: the sweep at 19 frames a second on the laptop; its field is not at rest after 25 s | speed.mjs |
| SP-12 | Whole experiment: the field takes 6 to 8 s; the sweep at 26 frames a second on the laptop | speed.mjs |
| SP-13 | Polarisation spectroscopy: with the field, not at rest after 25 s (never, or only slow?) | speed.mjs |
| SP-14 | RF lenses at 10 and 24 GHz: dragging at 17 to 20 frames a second | speed.mjs |
| SP-15 | Optical integrator and differentiator: a click or a value answered in 0.25 s | speed.mjs |

## Sweeps
| | Reported | By |
|---|---|---|
| SP-20 | In Rays and Gaussian beams the Steps box is not followed: 96 typed, 24 played; after a field render, the field's thinned count | D22E |
| SP-21 | At the default a sweep moves in visible jumps (24 places a cycle) in Gaussian beams, which could move evenly | D22E D21N |
| SP-22 | While a sweep plays, the light, the readings and the parts are at times a step apart | D22E D21N |
| SP-23 | The irradiance map is black while a sweep plays and bright on pausing: scaled to the whole sweep, unsaid | D21S |
| SP-24 | One render, two or three progress bars that disagree, their words cut off; the count seems to run backwards between passes | D21S D22E D21N |
| SP-25 | The "Rendering" strip pushes the play button from under the mouse | D21S D21N |

## Figures and pictures
| | Reported | By |
|---|---|---|
| SP-30 | Strehl ratio of a spot far from focus: 0.04226 where about 0.00006 is expected (C21N, f = 55 mm lens 35 mm before the screen); 0.0003 changing with the grid for a flat wavefront (C23E, 10 mm beam) | C21N C23E |
| SP-31 | The irradiance map shows bold false fringes, 1.1 mm apart where they are 21.6 µm; the warning is far below | D22E |
| SP-32 | Lens 8 mm above or below the beam: back focal distance 44.607 against 44.577 mm | B21N |
| SP-33 | In Rays the overview map's light stops at the first lens | C21N D21S |
| SP-34 | The diffracted glow stops short of the screen; it fades out at a focus when zoomed out | C21N B22E |
| SP-35 | Switching from Gaussian beams to Rays: for half a second "No light crosses this tab", untrue | B22E |
| SP-36 | Field accuracy Fine: outer fringes still drawn with points 8 µm apart, 3rd and 4th fringe read 0.62 and 0.34 (0.62 and 0.41 expected) | C22S |

## In the way
| | Reported | By |
|---|---|---|
| SP-40 | "Save this bench as a file?" opens by itself over the bench (known: when it opens is the owner's choice, US ledger) | B21N C21N B22E D22E C22S C23E |
| SP-41 | A part's panel opens scrolled to where the last one was: no name or position in sight; C23E typed a position into Width | A21S C23E D21N |
| SP-42 | The part's panel and the overview map cover the mirror, the screen or the very part chosen | D21S A21S A21N C23E B25S D21N |
| SP-43 | The wheel over the diffraction picture zooms it, and it fills the panel, so the panel cannot be scrolled | C21N C22S |
| SP-44 | A menu open: a click on the next menu's name shuts it (hovering had already opened it); a tooltip covers a menu's first line | B25S D21N |
| SP-45 | Custom accuracy opens scrolled part-way down; no progress is seen while it is open | B25S C22S |
| SP-46 | Escape on a menu also unselects the part and shuts its panel | D21N |
| SP-47 | Searching for "laser" puts the fibre laser first | B21N C21N |
| SP-48 | The first return from 3D leaves the flat view 8 px off | E21S |

## Checked, batch 1 (23 Dec 2026, by an agent that made none of the visits)
- **Confirmed**, to be fixed on `qa-campaign-2`: SP-20 (`renderedPeriod`, ui/sweeps.js:572, does not ask whether the field is on show), SP-22 (`tick`,
  ui/optimise.js:838, updates the panel a frame before the bench), SP-23 (the key's words), SP-24, SP-25, SP-31 (the warning goes on the
  map), SP-33 (ui/actions.js:502 thins by pieces, not rays), SP-34 (`drawPopOn`, ui/heavy.js:244: a waist thinner than a pixel), SP-35, SP-36
  (engines/diffraction.js, `cut`: fine points only near the peak), SP-41, SP-44, SP-45, SP-46, SP-47, SP-48.
- **Confirmed, wait for the owner** (they change a figure the program gives): SP-30, the Strehl ratio away from focus (engines/diffraction.js:571-607 sums a phase
  the grid cannot follow: 0.0256 where 1.9e-5 is right); SP-32, the back focal distance off the axis (engines/trace.js:3112, one probe ray
  where the focal length averages two).
- **The owner's choice**: SP-21 (24 places a cycle is meant; about 30 a second would look even), SP-31 (averaging each pixel of the map), SP-42 (US-24, US-214), SP-43 (US-313).
- **Speed, all of SP-1 to SP-15 confirmed**, to be fixed on `qa-campaign-2`; no fix changes a number or thins the light:
  - SP-1: `page/workers.js:275`: where the last full trace took over 30 ms the trace goes to a worker, which sends only rays back, and `ui/render.js:1509` then
    draws no beams for the whole drag. It goes by the trace's time, not the count of parts.
  - SP-2: `ui/heavy.js:171`, `page/workers.js:106` and `:115` hold the field until the part is let go; `ui/plots.js:390` dims the graph and not the figures.
  - SP-8, 9, 10, 14, 15: one cause: the small curve beside each screen (`drawScreen` to `gaussScreen`, engines/fibre-face.js:1423), on the page's thread, and
    worked out again each cycle since engines/trace.js:805 clears it from a kept trace. Kept with the trace: Fabry-Perot's sweep 9 to 60 frames a second.
  - SP-11, SP-12: they settle (9 to 12 s; 7 s); a sweep's first cycle traces on the page what the workers are tracing too (`tick`, ui/optimise.js:837).
  - SP-13: it settles in 30 s; 25 of them the vapour cell's formula (`evalPlan`, core/nlc.js:234), asked 753 000 times for 409 000 points.
  - SP-3: the graphics driver building shaders at the first draw (ui/view3d.js:378). SP-4, SP-5, SP-7: the parts' icons, all drawn at once
    (`partIcon`, ui/experimental.js:108; ui/rail.js:230). SP-6: `resize()` (ui/render.js:154) clears the canvas a frame before it is drawn.
- **Known**: SP-40 (US-8, US-274: the owner chose when it opens).

Fixed, each with a test that failed before: SP-41 a2f64bce, SP-20 242f1d49, SP-22 db6fb1ed, SP-24 and SP-25 992aa6e0 07076086, SP-23 e7f0601d (words), SP-31 c4649f63
(the warning on the map), SP-33 8a3a9ec8, SP-34 dc2335d8, SP-35 7eee2299, SP-36 2b859947, SP-44 5afd60ad, SP-45 986deb8e, SP-46 c5888424, SP-47 91618010, SP-48 6f3b2201.

SP-6 41b2e4ba, SP-7 57d351a1 (longest task on opening about halved; reading the page's 6.9 MB script is what is left), SP-4 4155b624, SP-5 8e21795e, SP-3 1782dac3 (the 2D bench works on
while 3D opens; longest still 4.4 s to 0.4 s here).

# Batch 2, 23 Dec 2026 (reported; not yet checked)
D25D found no bench file: the test machine's fault (its launcher gave all browsers one home), put right in `screen.mjs`; made again.

| | Reported | By |
|---|---|---|
| SP-50 | Edit › "Undo move 8 parts" does nothing, three times of three, and only refits the view; the arrow in the bar does undo it, after 0.4 to 0.8 s of nothing | B23S |
| SP-51 | A laser of the file forty.jekray: changing its wavelength changes its beam width from 2 to 1 mm (the file holds width 2 and waist radius 0.5) | B24E |
| SP-52 | Every lens's focal length is given at the first laser's wavelength, not its own light's, and the wavelength is not said | B24E |
| SP-53 | A bench opened from a file keeps the title "Untitled bench" | B24E B23S |
| SP-54 | "The light ends at Detector 2, 3 and 4" leaves out others where light ends | B23S |
| SP-55 | Several parts chosen: a click on one of them does not choose it alone; Escape on their menu drops them all (as SP-46) | B24E |
| SP-56 | Deleting parts: the whole bench blank for a frame (as SP-6) | B24E |
| SP-57 | A scan stopped or outdated still offers "Set Screen: y to …", a worse or old place; changing the bench ends a scan without warning | D23S |
| SP-58 | Pressing ∿ while on Scan jumps to Play | D23S |
| SP-59 | Optimise says "Better" alike when it settled, ran out of traces or stopped at the end of a range; a start outside the range is kept unsaid | D24E |
| SP-60 | Tolerance: ends that push touching lenses into each other are counted, unsaid, and rank the wrong lens first | D24E |

# The laptop's visits, 23 Dec 2026 (reported; not yet checked)
The whole experiment (`trap-experiment`, its two sweeps), on a ThinkPad T14 with built-in graphics.

| | Reported | By |
|---|---|---|
| SP-61 | A sweep in the diffracted field: the detector reads the value from before the last change (53.68 mW at 1200 mW after the laser was halved; 26.84 mW where 10.7 is right after the splitter was changed) until the scattering pass is done, about 4 minutes, and nothing marks it as old | J22E |
| SP-62 | That sweep holds the page for 1 to 4.8 s at a time, 23 times in one visit; a part turned by its handle moves in jerks and ends seconds after the hand | J22E J26S |
| SP-63 | From the field to Rays or Gaussian beams while a sweep renders: the tab answers after 2 s, the render runs on and holds the page, its bars stay, and the Sweeps panel still says "The bench shows the diffracted field" | J22E J26S |
| SP-64 | Its render: 20 to 30 s at "step 0 of 24, 0%" with the light gone; three passes, only one of them announced; time left 1 min 40 s, then 13 min 40 s, then 6 min; once from step 6 back to 0 with nothing touched | J22E J26S |
| SP-65 | The Trap reading flashes numbers and goes back to "Working out the trap…" at each step, its bar popping up each time: never readable while playing | J22E J26S |
| SP-66 | A dark stripe across the beam 3 mm left of Lens A in the sweep's field, not in the field at rest | J22E |
| SP-67 | Detector at its limit: signal to noise 110.3 dB is that of the unclipped output (75.7 dB for 10 V and 1.646 mV) | J22E |
| SP-68 | 3D: the drag arrows shrink as the pointer reaches them after Zoom to selection, so the press misses and unselects | J26S |
| SP-69 | 3D: the first field in 3D stands still for up to 5.4 s, with a still line of words; the light is missing during the sweep's render | J26S |
| SP-70 | Names in 3D pile up unreadably; "Names on the bench" in Display does nothing in 3D and does not say so | J26S |
| SP-71 | Searching the examples for "experiment" finds none | J22E J26S |
| SP-72 | A box of old values (the browser's autofill) stays over the panel after typing | J22E |

# Batch 2, the rest, 23 Dec 2026 (reported; not yet checked)
Most at a third of the speed. Seen again: SP-1 and SP-2 (B21S C24D), SP-3 (I23N I21E), SP-22 (D22S I23N), SP-24 (I21E I22D D22S), SP-25 (I23N), SP-34 (I21E I23N C24D I22D),
SP-40 (all but F22E F25E), SP-41 (C24D F21E), SP-43 (C24D), SP-44 (I22D), SP-53 (C24D I22D), SP-63 (I21E I23N), SP-6 (F22E).

| | Reported | By |
|---|---|---|
| SP-80 | The Cavity table stays at the old cavity after a mirror is moved or its reflectance changed, until the tab is left and come back to; some rows mix old and new ("21800 MW" from a milliwatt laser) | F22E |
| SP-81 | Light at a particle away from the focus is thousands of times too high (17.31 kW/cm² where about 5.7 W/cm² is expected; 48.87 kW/cm² at 20 µm off a 1 µm spot); "1004 plane waves" whatever the place; no warning | F21E |
| SP-82 | Undo and redo on forty parts: 1.4 to 3 s of a still screen, no sign; quick presses all show together | C24D I22D B23S |
| SP-83 | Opening forty.jekray: up to 2.6 s of the old bench with no sign (at a third of the speed); an example from the gallery 1.6 s | C24D I22D F22E |
| SP-84 | Optics designer, while it optimises: the page snaps back when scrolled; a click on a tab is lost at a redraw; the image simulation starts again for ever; no Stop on the other tabs | F25E |
| SP-85 | The beam ends 2 mm before the lens with a hard edge in the diffracted field (lens at X = -13, mirror at 25), at rest | I21E |
| SP-86 | Pausing a sweep while its field renders throws the finished steps away: from step 16 back to 0 | I23N |
| SP-87 | Stop on a field render in 3D: 6 s before it answers | I22D |
| SP-88 | The second click of a double click goes through a closing menu or panel to what is behind it (Add opened, a part unselected) | I23N |
| SP-89 | 3D zoomed far out, then 2D: the flat view is an empty grid | I23N |
| SP-90 | Zooming in the field: a hard-edged square of glow for about a second | I23N |
| SP-91 | Scan: up to 6 s of nothing after pressing Scan in the field on the Fabry-Perot, then 8 min 50 s for 201 steps; steps wider than the resonance are not remarked on | F22E |
| SP-92 | Trap and Scattering give two scattered powers for one particle (53.2 and 33.4 mW); the Trap stays at the focus when the particle is dragged off it | F21E |
| SP-93 | Changing how light is shown counts as an edit: it wipes Redo, and Undo changes the light back | C24D |
| SP-94 | A sweep's Position slider stands in the middle after its range is changed (633 nm at 575's place) | D22S |
| SP-95 | Export › Figure: 2.1 s of a still screen, then a blank preview; the window shifts and the next click misses | I22D |
| SP-96 | Bench 1 empty for over 10 s under the 3D help, after a second bench was added while 3D was opening | I22D |
| SP-97 | Optics designer: a centre thickness thinner than the edge allows is taken with no word beside the table | F25E |
| SP-98 | The levitated example is titled "in air" and described "in vacuum" | F21E |

Checked, 23 Dec 2026 (by an agent that made none of the visits):
- **Confirmed**, to be fixed: SP-80 (`cavityCard`, ui/panel-cavity.js:88, keeps the cavity it was made with), SP-82 (`bodyViews`, ui/render.js:2360: every part's picture is drawn
  again after an undo), SP-83, SP-84, SP-85 (rounding in `popTimes`, engines/volume.js:491: the last slice lost for 8% of lengths), SP-86, SP-88, SP-89, SP-90, SP-91, SP-94, SP-95,
  SP-96, SP-97, SP-98; SP-87 in part (0.8 s here, the click waits behind the frame being drawn).
- **Confirmed, wait for the owner** (physics): SP-81 (engines/scatter.js:341: a fixed grid of plane waves, so the focus repeats every 14 µm across; right at the
  focus, within 1% to 2 µm across and 2% to 20 µm along; 48.87 kW/cm² where 2.61 W/cm² is right at 20 µm); SP-92 (the Trap's Rayleigh formula for a 500 nm sphere: 53.2 mW where Mie gives 33.7).
  Till then the readings say where they are not to be relied on.
- **Known**: SP-93 (US-209, on purpose).

# The laptop, J23E and J24E, 23 Dec 2026 (reported; not yet checked)
Seen again: SP-80 (J23E, Fabry-Perot and Fox-Li), SP-81 (J24E: 4.641 kW/cm² where about 0.01 is right), SP-82, SP-44, SP-24, SP-63, SP-40, SP-6, SP-98, SP-92, SP-13.

| | Reported | By |
|---|---|---|
| SP-100 | PDH lock: after Undo the page is held for up to 13 s, nothing shows the click was taken; every change there holds it for 4 to 6.6 s; working the lock out took 20 to 50 s with no time left | J23E |
| SP-101 | Fox-Li: finesse 62830, linewidth 6 kHz, build-up 40000 are of the coatings alone, beside a loss of 31.39% a round trip (finesse about 17), unsaid | J23E |
| SP-102 | PDH: "the strongest line" is given to a mode with 0.100% of the light; the one with 99.6% is second | J23E |
| SP-103 | PDH: the servo says "Loop: Solved" with the cavity 262.6 MHz off resonance and not locked | J23E |
| SP-104 | "Steps are skipped and the cycle keeps its time", while the steps play one after another at a tenth of the speed | J23E |
| SP-105 | Levitated nanoparticle in Gaussian beams: the envelope opens straight from the f = 2 mm lens with no waist | J24E |
| SP-106 | A fibre's mode field diameter reads 6.307 µm at 1550 nm (8.2 µm core, NA 0.14: about 9.2 expected); 6.307 is its value at 633 nm | J24E |
| SP-107 | The coupling into Launch B jumps between 70.6 and 90.0% from step to step of the sweep, after the full render too | J24E |
| SP-108 | Time left: 10 min 20 s, 11 min 50 s, 6 min 30 s, 7 min 50 s, 5 min 30 s; "about 10 s" that took 20 | J24E |
| SP-109 | A particle zoomed in to a 5 µm scale does not move with a drag of 1.7 µm, unsaid | J24E |
| SP-110 | The nanorod example's particle is a sphere, unsaid; its close-up's caption lies under the parts rail | J24E |
| SP-111 | A wavelength sweep's Position reads 780.24 all the way from 780.2432 to 780.2443 nm | J24E |

**The owner's decision, 23 Dec 2026**: correct all four wrong figures: SP-30 (Strehl ratio away from focus), SP-32 (back focal distance off the axis), SP-81 (light at a
particle away from the focus) and SP-92 (the Trap's scattered power for a larger sphere), each tested against an independent calculation.

Checked, SP-50 to SP-72, 23 Dec 2026 (by an agent that made none of the visits):
- **Confirmed**, to be fixed: SP-61 (engines/pd-cavity.js:202 gives the last answer unmarked, engines/fibre-face.js:954 keeps it as that step's own for good; fibre tips too),
  SP-50 (Undo works; the mouse on its way to it crosses View, which opens, and Fit view is under the click), SP-52 (`lensNm`, ui/parts/lens.js:130), SP-54, SP-55,
  SP-57, SP-59, SP-60 (`sensitivityGen`, ui/optimise.js:687: never asks whether parts overlap), SP-63, SP-64 (the time left, the count of passes), SP-65,
  SP-66 (engines/volume.js:667: 0.13% of the light, focused, sets the brightness of the whole slice; at rest too), SP-68, SP-71, SP-72 (by its cause), SP-53.
- **Fixed**: SP-61 1a1ec0df, SP-112 aac5ea5d, SP-66 042c0908, SP-52 fa43f081, SP-60 f73a9ed0, SP-59 469f3631, SP-57 2c14a3ec, SP-50 326414e3, SP-64 7207c028, SP-65 ead690cd,
  SP-54 e646d7e6, SP-55 d7e9bd7c, SP-68 3a26ceab, SP-53 b0bf4e77, SP-71 3b4e2056, SP-72 6767722f; forty.jekray 64c5cffc.
- **New, SP-112**: a screen's Diffraction figures are taken over by a stray focus: w 17.8 µm where 99.87% of the light is a beam of 1.40 mm (`vfApply`, engines/vector-focus.js:238).
- **As earlier ones**: SP-62 (SP-1, SP-2, SP-11), SP-69 (SP-3).
- **For the owner**: SP-51 (source files whose width and waist disagree: setting the width on load moves the rays of six examples), SP-58 (what ∿ does on
  Scan), SP-67 ("none: at its limit", or 75.7 dB), SP-70 (names in 3D).

# For the owner, all in the final report (asked for on 23 Dec 2026: no questions before it unless the work is blocked)
SP-21 smoother sweeps in Rays and Gaussian beams (about 30 steps a second); SP-31 the map's pixels averaged; SP-42 the overview map and panels over parts; SP-43 the wheel over the
diffraction picture; SP-51 sources whose width and waist disagree in the examples; SP-58 ∿ on Scan; SP-67 signal to noise at the limit; SP-70 names in 3D. Left as they are till then.

**New, SP-113, found by the suite, fixed**: a box taken off the page while it was typed or slid in left the next typed value without an Undo step (ui/panel.js `editing`).

**Fixed, second lot (branch fix2-next)**: SP-85 90aa6d9b, SP-98 d646ac95, SP-80 5eda8156, SP-94 079a18e0, SP-86 861d5952, SP-87 e0d474e2, SP-63 6c3da7a7, SP-89 16d07d3d, SP-90 952c994f,
SP-91 9cf64fe8 (the bar and the words; a scan's steps still run on the page, one after another), SP-82 b5157c04, SP-95 9f524239, SP-83 5b511469, SP-88 c5307c4d, SP-84 329d949b, SP-97 d256afc3.

# The laptop's second batch, 23 Dec 2026 (J26E J27S J28D J22S, on 33327b4b, before any fix): reported, not checked
| No. | What was seen | Visit, note |
|---|---|---|
| SP-114 | 3D, diffracted field: another example opened shows the last one's light and scale (over 8 s; 798 µW/mm for a bench of 3.85 kW/mm), nothing saying it is old | J28D 8, 17 |
| SP-115 | Gaussian beams go through an opaque block that Rays ends at (block 7, between two mirrors, X 25.2 Y -24.3); an earlier block did stop them | J27S 7, 8 |
| SP-116 | A block behind an absorbing screen takes away the system focal length ("none: block 10 stops the light along the source's axis") | J27S 4 |
| SP-117 | 3D field at a tight focus: "brightest 6.37 MW/cm²" where the panel says 66 MW/cm²; the beam jumps in width at the lens (nanorod trap) | J26E 12 |
| SP-118 | 3D field in the Pound-Drever-Hall cavity: 1.86 MW/cm² and 15.5 kW/mm where 1 mW x 329 on 291 µm allows about 1 kW/cm² | J28D 9 |
| SP-119 | 2D to 3D and back while a field sweep plays: still for 3.3 s and 2.5 s, and the steps start again | J28D 12 |
| SP-120 | First drag in 3D: as the part's panel opens, a flash of empty floor and X jumps to 274 (repeatable); a cube drawn far from the hand for a frame | J28D 4, 5, 16 |
| SP-121 | 3D to 2D moves the 2D view by a few px, or tens after a zoom (perhaps SP-89) | J28D 2, 3 |
| SP-122 | An example opened from 3D: 1.4 s with the old bench and nothing said; opens in 2D (perhaps SP-83) | J28D 7 |
| SP-123 | The "Save this bench as a file?" card in 3D: the light scale is drawn over its buttons; with Sweeps open its heading is cut off | J26E 11, J28D 13, J22S 12 |
| SP-124 | 3D turns about the point pressed, not the middle or the part zoomed to: the bench swings out of view; up and down goes against the hand | J26E 2, 5, J27S 5 |
| SP-125 | 3D: Zoom to selection on a small part makes the move arrows bars across the whole view | J26E 4 |
| SP-126 | The Sweeps panel says "The bench shows the diffracted field" in Rays and Gaussian beams (perhaps SP-63) | J26E 8, J22S 11 |
| SP-127 | A field sweep's count goes back from 1 of 24 to 0; no light while it renders in 3D; the same progress in five places, two of them cut off (perhaps SP-24, SP-64) | J26E 9, 10 |
| SP-128 | A field reading is in ordinary type while the field is worked out again (53.5 then 46.6 mW; 167 then 2.7 mW; 26.84 mW out of the beam) (perhaps SP-6) | J26E 7, J22S 4, 16 |
| SP-129 | The colour scale changes seconds after the progress bar has gone | J26E 6 |
| SP-130 | Sagnac loop (levitated example): Gaussian beams 205.3 mW out of both splitter ports; the field 297.6 and 1.09 mW, unsaid | J22S 14 |
| SP-131 | The same coupling each way differs in the diffracted field, 167.4 and 131.4 mW, where reciprocity has them equal | J22S 15 |
| SP-132 | A detector's Responsivity row at 633 nm on a 1550 nm bench; its rows break and leave a gap | J22S 10 |
| SP-133 | "Close up: the field on each pixel…" lies under the parts rail; the preview's box covers the scattering bar | J22S 2, 8 |
| SP-134 | "Working out the trap…" for 3 minutes with no bar or time in the panel | J22S 18 |
| SP-135 | Closing the Sweeps panel leaves the view pushed up by about 100 px | J22S 13 |
| SP-136 | "experiment" finds no example (perhaps SP-71) | J26E 1, J22S 1 |
| SP-137 | The 2D/3D buttons move about 330 px when a part's panel opens | J28D 15 |
Seen again: SP-70 (J26E 3), SP-67 (J22S 3), SP-106 (J22S 6), SP-1, SP-2 and SP-11 (J27S 3, 6; J22S 5, 17), SP-3 (J28D 1), SP-31.

**The four figures corrected (branch fix2-physics)**, each against an independent calculation: SP-32 b2977386 (back focal distance 44.592 mm either side, was 44.607 and 44.577), SP-30 5c1c020d
(Strehl 1.97e-5 away from focus, was 0.053 for the real lens), SP-92 abe24cb2 (scattered 33.7 mW, was 53.2), SP-81 924a686d (light at a particle 20 µm off the axis 2.61 W/cm², was 48.9 kW/cm²; spheres
wider than about 10 µm too). A 15 µm sphere at the focus now takes 7 s to work out, in the worker.
Left, for the owner: the trap's pull is still a small dipole's, so depth, frequencies and "held" are rough for a large sphere (SP-138); a scan of the diffracted field on the workers, several steps at once (SP-91).
Left, to be looked at: degenerate cavities still read a particle's light by the old samples; above about NA 0.6 its map's corners could show a false copy (SP-139).

# The laptop's batches 3 and 4, 23 Dec 2026 (J23S J24S E24S E24D, E22S E22E E21N E21S, on 33327b4b, before any fix): reported, not checked
| No. | What was seen | Visit, note |
|---|---|---|
| SP-140 | Cavity tab: the list of modes gives the second at -326.7 MHz, the plot above it at about +327 | J23S 4 |
| SP-141 | A click on Servo in the parts list, while the page worked, was lost: nothing for 4 s, the next one worked | J23S 20 |
| SP-142 | At rest after a pause, off resonance and the modes change when another part is clicked, 98.74 to 95.66 MHz (perhaps SP-80) | J23S 7, 16 |
| SP-143 | "Draw an estimate of its scattered field", ticked or not, changes nothing until something moves | J24S 4 |
| SP-144 | The "Every direction" plot's title is cut at both ends; its colours have no scale | J24S 6 |
| SP-145 | Trap: two rows called Damping that seem to contradict; the tweezers' card promises a stiffness and none is given | J24S 11 |
| SP-146 | Y reads 2.0986519e-16 mm on the tweezers example | J24S 12 |
| SP-147 | "38060 kW/cm² where it sits" with the bead 2 mm past the focus (perhaps SP-92) | J24S 13 |
| SP-148 | A sweep of a bead's diameter: "Working out the trap…" all through, though every step is rendered | J24S 15 |
| SP-149 | Scan: choices cut short, the Metric row slides away, the Set button runs off the panel, the plot 60 px high, 80000 nW | J24S 16 |
| SP-150 | "This field will take about 10 s" took over 18; the first time nothing was said; the bar has no count | J24S 17, 18 |
| SP-151 | Opening an example with the Sweeps panel open: parts tiny, labels piled up; or the view on the laser with the focus behind the panel | J23S 17, J24S 2 |
| SP-152 | The spectroscopy card promises a dispersive lock signal; only one diode can be plotted | J24S 21 |
| SP-153 | 3D: the finished diffracted field of a wide beam is nearly black on the dark table | E24S 5, E24D 5 |
| SP-154 | 3D: "Point at the light to read it" answers only once the sweep is paused, unsaid | E24S 6 |
| SP-155 | 3D: zoomed with the wheel, the move arrows are drawn at the old size until pointed at; a press where one is drawn misses it and deselects the part | E22S 5, 6, E22E 5 |
| SP-156 | 3D: after a drag by the orange arrow the green one is lit till the mouse moves | E22S 2 |
| SP-157 | 3D: a part added lands at the table's far corner, not in the middle of the view; the first one flashes the view blank and moves it (perhaps SP-120) | E22S 1, 7, E22E 1 |
| SP-158 | 3D: a pull of 2 px on an arrow does nothing, unsaid (whole millimetres) | E22E 6 |
| SP-159 | 3D: the turning ring's dot goes back to the ring's start on letting go | E22E 2 |
| SP-160 | 3D: once, a turn begun after TOP, zoom, 2D and 3D swung half round within 20 px | E21S 3 |
| SP-161 | 3D: parts float with nothing under them and look as if at the table's far edge | E21N 1, E21S 1 |
| SP-162 | 3D: the help is three dense lines and goes at the first turn; no Fit button in sight; from below the table is not drawn and the parts are lost | E21N 2, E24D 6 |
| SP-163 | 3D: a mirror looks like a lens (pale blue disc) | E21N 5 |
Seen again: SP-80, SP-101, SP-103, SP-104 (twice; a cycle took 20 s for 2), SP-100 (stills of up to 8.7 s), SP-43, SP-42, SP-98, SP-94, SP-63 and SP-126, SP-3, SP-1, SP-2, SP-64 and SP-127, SP-121 (four visits),
SP-122, SP-123 (five visits; people meet the "Save this bench as a file?" card unasked while they build), SP-124 (five visits: up and down goes against the hand), SP-91, SP-31, SP-70, Escape shutting a menu and the panel (SP-46 or SP-48).

Checked, the figures and physics among SP-101 to SP-132, 23 Dec 2026 (by an agent that made none of the visits): all confirmed, SP-110 and SP-132 in part.
- **To be fixed** (words, drawing, a figure read at the wrong wavelength): SP-102 (engines/cavity.js:948 sorts by loss, not by light), SP-103 (engines/elec.js:1980, "Solved" is of the run, not the lock),
  SP-105 (ui/render.js ~628, 96 even steps miss a waist), SP-106 and SP-132 (`benchNms`, state/elements.js:669, knows no fibre laser and falls back to 633 nm), SP-110 and SP-133 (the close-up's caption, ui/closeup.js:55).
- **For the owner, built on the branch `hold2-physics` and not merged** (they change what the engine works out): SP-115 (engines/trace.js:1976: the search for a solid ends at a lens's sphere carried on past its
  rim, so light passes a block; 0.894 on a detector that should read 0), SP-118 (`volPw`, engines/volume.js:76: a cavity's build-up counted twice in 3D, 2.17 MW/cm² for about 262 W/cm² at a crest),
  SP-131 and SP-107 (engines/beam-tree.js:317: 1% of stray light puts a whole launch on the 2D engine; 263 and 335 mW where both are about 365), SP-117 (`volData`, engines/volume.js: a focus of 1 µm on cells of 146 µm),
  SP-116 (engines/trace.js:2952: a block behind an absorbing screen takes the focal length away), SP-130 (clipped beams round a loop never interfere in Gaussian beams), SP-101 (finesse 62 829 by the coatings, 16.7 with the mode's own loss).

Checked, the page, 3D and freezes among SP-100 to SP-157, 23 Dec 2026 (by another such agent, on the branch with most fixes in):
- **To be fixed**: SP-114 (ui/view3d.js:2784, the last volume kept by a tab id that repeats between benches), SP-120 (ui/view3d.js:4112, the panel narrows the canvas and the camera is not resized: the part is thrown),
  SP-157 (ui/view3d.js:3792), SP-143 (page/workers.js:273), SP-100 and SP-141 (engines/loop.js:418: the servo's loop traces the bench at many drive levels on the page, 5 to 8 s on choosing it), SP-104, SP-111,
  SP-123 (the scale over the card's buttons), SP-129, SP-133 (the preview box), SP-134, SP-135 (ui/render.js:112).
- **For the owner**: SP-107 (with SP-131: two faults in the 2D engine, 90.0% where 68.7% is right; built on `hold2-physics`), SP-121 (2D recentred after Fit or a zoom in 3D), SP-123 (when the save card opens), SP-124 (3D turns about the point
  pressed; dragging down lowers the view), SP-137 (the 2D/3D buttons move with the panel).
- **Gone with the fixes**: SP-119 (mostly), SP-122, SP-125, SP-126, SP-127, SP-136, SP-155; likely SP-108, SP-128. **Known**: SP-109 (US-112).

**Fixed (branch fix2-labels)**: SP-140 a78ccb37, SP-106 and SP-132 d8c6f582, SP-103 51e593e3, SP-105 813eba97, SP-110 and SP-133 (the caption) cdc51af2, SP-146 d5f29fdc, SP-144 794c29b1, SP-101 192cab89 (words, till the owner chooses).
**New, SP-177**: on a bench lit only from fibres a new "Dielectric HR" coating, and a mod's waveplate, are designed for 633 nm (`benchNms`, state/elements.js).

# The laptop's batch 5, 23 Dec 2026 (B22S B22E C22E F27S, on 33327b4b, before any fix): reported, not checked
| No. | What was seen | Visit, note |
|---|---|---|
| SP-164 | A double slit 1 to 2 mm apart: the profile's outer fringes zigzag and are uneven, at the finest accuracy a false broad fringe at 120 µm, no warning (perhaps SP-34, SP-35) | C22E 7, 8, 10 |
| SP-165 | Accuracy put back to Normal in the middle of a slow calculation: 8 s before the quick answer, as if the old one ran on | C22E 12 |
| SP-166 | "This field will take about 10 s" took 19 to 22, and is shown behind the Custom accuracy window; with SP-150 | C22E 9, 11 |
| SP-167 | "of the light" on two screens is of both lasers on one and of one laser on the other (13.65% and 28.36% for nearly equal powers), unsaid | B22E 6 |
| SP-168 | An iris says it stops 4.411% where exp(-2 x 2.5²/2²) is 4.394% | B22E 2 |
| SP-169 | From one open menu to the next: the click shuts the one that hovering opened | F27S 3 |
| SP-170 | Going to 3D or back starts a sweep's field render again from step 0, three times over (perhaps SP-86) | F27S 7, 8, 12, 13 |
| SP-171 | A mirror or cube dropped in a beam turns itself, unsaid, away from the way its icon shows | B22E 3 |
| SP-172 | A drag from an icon on the parts rail places nothing: only its list opens | J27S 1, B22E 1, C22E 1 |
| SP-173 | The diffracted field drawn at a focus thinner than a pixel leaves a gap, as if the light stopped | B22S 5 |
| SP-174 | The lock-in example opens, once its box is moved, with "Overloaded", and full scale 0 with no unit | F27S 14 |
| SP-175 | System focal length and back focal distance do not say which arm they follow past a splitter | B22S 1 |
| SP-176 | With a panel pinned, a drag opens a second one over the part being dragged | C22E 4 |
Seen again: SP-1 and SP-2 (B22S 2, B22E 5, C22E 6, F27S 4), SP-52 (B22S 4), SP-100 and SP-141 (F27S 10, 11), SP-64 and SP-127 (F27S 5), SP-121 (twice), SP-123 (all four visits), SP-109, SP-110, SP-133, SP-43.

# The laptop's batch 6, 24 Dec 2026 (J25S J21S J25E J21E, on 9ffb05bd, with about 50 fixes in): reported, not checked
| No. | What was seen | Visit, note |
|---|---|---|
| SP-178 | Edit, Duplicate of all 40 parts holds the page for 18 s with the menu open and nothing said (17 763, 17 783 and 18 296 ms); 16 parts 2.4 s, 8 parts 1 s | J21S 1, 2, J21E 1, 5, J25S 5, 6, J25E 5 |
| SP-179 | 96 parts, diffracted field: Laser 1's line is not drawn, though Detector 1 reads 0.4189 mW from the field; it comes back with Mirror 11 turned and goes again on Undo | J21S 8, 9, J21E 10, 11, 13 |
| SP-180 | A duplicate lands a few mm from the original: overlapping mirrors make cavities nobody meant, worked out for 5 s or more | J25S 5, J21S 3, J25E 6, 7 |
| SP-181 | A drag begun on a selected part of a group over an unselected one takes the unselected one, and the selection is lost | J21S 4, J21E 3, 6 |
| SP-182 | A round turning handle over another part's name label: the label's part is taken instead | J21E 12 |
| SP-183 | The wheel does nothing with the pointer over the overview map, which appears under the pointer on zooming | J21S 6 |
| SP-184 | 3D: a face of the view cube pressed with the view off the bench shows an empty black window | J25E 4 |
| SP-185 | 3D: Fly is only a small bird icon, not in the View menu, and moves by keys alone | J25S 3, J25E 3 |
| SP-186 | 3D: a drag of 16 parts starts 0.5 to 1 s behind the hand | J25S 7 |
| SP-187 | 3D takes 4.7 to 6 s to open on forty.jekray, the 2D page still for up to 1.3 s at a time | J25S 1, J25E 1 |
| SP-188 | Found by a check, not a visit: while the Optics designer optimises, all below the layout jumps 192 px down and back at every redraw, several times a second, and the page's scroll now and then with it (a canvas stood at the browser's own size until the next frame). **Fixed** with the merge of fix2-labels: charts are drawn as their cards go in (`whenLaid`, `drawLaid` in ui/plots.js); the SP-84 check now watches the height at every frame | the SP-84 check, 1 in 2 |
Seen again, before fix2-speed is in: the light gone or stale in a drag (SP-1, SP-2; J21S 5, J21E 7, 9). SP-123 (all four), SP-124, SP-159, SP-163.

# Paused by the owner, 24 Dec 2026, 00:15 UTC, and on again at 01:20: where everything was
- **qa-campaign-2** holds all merged so far. Not yet had: a full run of JEKray's suite, the release notes in news.mjs.
- **fix2-labels**: merged on 24 Dec; SP-102 is fixed there too (f368273f), and the check that failed was a fault of its own, SP-188.
- **fix2-speed** (code done to ea740620, qa-campaign-2 merged in, its tests pass): its before and after timings were being taken; a change to jekray-tests.html is not committed.
- **fix2-view**: SP-100 and SP-141 committed (81d65c38); the rest of its list is under way and not committed.
- **hold2-physics** (for the owner's yes, never merged before it): SP-115, SP-118, SP-116 committed; SP-130 and SP-117 under way and not committed; SP-131 with SP-107, and SP-101, to do.
- **To check**: SP-140 to SP-187 not fixed above. **Visits left**: the laptop's five (E23S E23E B23E B23D C24S, on the final build), and the server's.

# Physics corrections held for the owner: done, 24 Dec 2026 (branch hold2-final, from 9ffb05bd; not merged)
One commit each, so each can be taken or left. SP-118's second needs its first; SP-117 needs both of SP-118.
| Fault | Commit | Example | Was | Now | Worked out apart |
|---|---|---|---|---|---|
| SP-115 light through a block behind a lens | b6eb95fa | detector behind a block | 0.894 mW | 0 | 0 |
| SP-118 build-up counted twice in 3D | 75cd2574 | PDH cavity, peak | 2.17 MW/cm² | 65.9 W/cm² | about 65 |
| SP-118 losses counted twice in 3D | 3a34fe5d | after a 30% splitter | 0.4905 mW | 0.698 mW | 0.6983 mW |
| SP-116 focal length lost to a block behind a screen | b84bac57 | frequency-doubling | none | 102.892 mm | 102.89 mm |
| SP-130 clipped beams add as fields | 746213a9 | levitated trap, back and dark ports | 410.5, 410.5 mW | 821.0, 2e-9 mW | all, 0 |
| SP-131, SP-107 light that passes a lens | aac6312f | levitated trap, into A and B | 262.7, 334.7 mW | 336.5, 334.7 mW | about 336 |
| the same | | 150 GHz link's receiver | 0.604 mW | 0.712 mW | about 0.70 |
| SP-117 a tight focus in 3D | 8b91c474 | power in a focus cut | up to 39 500 times | within 6% | the beam's |
| SP-101 the Cavity card from the solved mode | 40261a29 | Fox-Li finesse, linewidth | 62 830, 6.04 kHz | 16.65, 22.8 MHz | 16.28, 23.3 MHz |

- Many 3D readings in the examples move with SP-118 and SP-117, and horn receivers read 12 to 25% more with SP-131 (only the link's checked apart). SP-117's list was taken before SP-131 went in: to be measured again.
- SP-131 costs time: a diffracted trace takes 409 → 440 ms (levitated trap), about 965 → 1085 (mm-wave link), about 810 → 980 (split-laser). For the owner to weigh.
- Left in SP-115: a near face dismissed can still hide another part's face carried past its rim further on.
- SP-101 will meet the labels' change to panel-cavity.js when merged.
- To look at: the browser check "The branches of a run go on side by side on the card" read 20 for 19, on the page without these changes as well.

# fix2-speed merged, 24 Dec 2026
Fixed: SP-1 81846f52, SP-2 2ccef3a1, SP-8, 9, 10, 14, 15 f736b829, SP-13 79ccb631, SP-11, 12 26b59ed1 cd0c97bd ea740620, SP-178 792875e7.
Single runs on the shared server, before and after:
| | Before | After |
|---|---|---|
| Copy 40 parts, longest hold | 17.1 s | 0.10 s |
| Copy 16, 8 parts, longest hold | 4.3, 2.2 s | 0.08, 0.07 s |
| Copy 40 parts, all done | 35 to 44 s | 32 s (its light at about 20 s) |
| Dragging in forty.jekray, light still drawn | 1% | 95% or more |
| Field drawn anew in a drag, Michelson, Young's slits | 1, 1 | 50, 38 |
| Polarisation spectroscopy's field | 27.4 s | 14.8 s |

Left: dragging runs at 42 to 49 fps where it was 47 to 57 (the light follows now), and Young's slits' field at 34 where it was 58, right 1.8 s after letting go where it was 0.8 (target 0.5); the levitated trap's first cycle still stands still for seconds at a time; a sweep's first step is traced on the page; SP-180 (copies overlap the originals, and the cavities they make are worked out).

# fix2-view merged, 24 Dec 2026
Fixed: SP-100, SP-141 81d65c38; SP-104, 111, 114, 120, 123 (where the card lies), 129, 133 (preview box), 134, 135, 143, 148, 157 in 9048fe5c, their checks 26c8ec02; SP-184 845287a6.
Longest stills with a servo (rough): choosing it 5.3 → 0.9 s, changing a value 4.3 → 1.5 s, Undo 3.4 → 0.7 s.
- For the owner: a servo loop's noise is seeded by how many benches have been opened (engines/loop.js:533), so the same bench at its rail reads 271, 301 or 302 kHz after a reload. Suggested: seeded from the bench alone.
- Left: the servo example's stills are now its screen's picture being drawn.
- To look at: "Custom accuracy opens at its top" failed once in its group and passed since, on the old page as well.
- Found by the first full run of the suite: the stray-reflection fix (042c0908) waited for the graphics card once more a run than before (20 reads for 19, now 19); a page drawn before its first trace threw an error (popKeyOf). The runner now fails on any error on the page.

# Full suite on d9a4bb4c, 24 Dec 2026
Node 1678 passed; browser 1104 of 1106, no errors on the page. "A rendered sweep plays with a screen open" failed once and passed alone; its cause is not known. "The first 3D view is got ready" held the page 968 ms (limit 400) in both full runs, never outside one: opening 3D on a fresh page holds it 0.12 to 0.21 s, where main held it 1.9 to 2.2 s. The checks that time the page now have a browser of their own; whether long use slows 3D's opening is for the last long visits to show.

# Checked on d9a4bb4c, 24 Dec 2026: the page and its figures
- **Gone:** SP-147 (says where the trap holds it), SP-173 (dc2335d8). **Known:** SP-172 (US-18, on purpose). **Not a bug:** SP-171 (US-111: a part turns to the light, drawn so in the drag).
- **To be fixed** (branch fix3-page): SP-181 (`hitTest` never looks at the selection), SP-182 (names are taken before the turning handle), SP-183 (the map listens to the pointer only), SP-167 (the headline's "of the light" does not say whose), SP-145 (`else` after the "air" test, ui/panels.js:203; and a Stiffness row), SP-175 (the arm past a splitter unsaid; the row missing on some benches), SP-169 (a menu opened by hover for a second shuts at the first click), SP-149 (Scan: rows covered, words cut, 80229 nW), SP-174's "0" with no unit, SP-164's rest (four points a sample leave tops 1.5 to 7% low: sixteen).
- **For the owner:** SP-176 (with a panel pinned, open the second one when the mouse is let go; suggested yes), SP-174 (the lock-in example's reference detector gives 1.78 V where 1.414 is the most: gain 5000 on both; suggested yes), SP-152 (a summing junction and a scope to the spectroscopy and DAVLL examples, so the dispersive signal can be seen: A - B runs +17.8 to -19.1 mV; suggested yes), SP-168 (what a hole stops is up to 1% out, 4.411% for 4.394%, as the refining stops by what is let through; other powers move by 2e-4; suggested yes).

# Checked on d9a4bb4c, 24 Dec 2026: 3D
- **Gone:** SP-155. **Not a bug:** SP-161 (parts at their real beam height).
- **To be fixed** (branch fix3-3d): SP-160 (`orbit` reads the tilt with acos, no sign at the pole: 1 upward drag in 8 from TOP swings round, by the arithmetic), SP-156 (`gzHot` set by hovering alone), SP-159 (the dot does not follow the hand at all in a turn), SP-151 (`openDemo` fits to the width before the panel opens: five examples open with parts behind it), SP-158 (its word on steps is hidden in 3D), SP-162 (Fit hidden at laptop widths, the help too long, the table all but gone from below), SP-185 (Fly not in View › In 3D nor found by search).
- **For the owner:** SP-153 (a wide beam with a focus is drawn darker than the table, 8% of the scale; suggested: light only ever adds to the picture, no figure changes), SP-163 (a mirror's back and edge in the lens's pale blue; suggested: a ground grey), SP-151's second half (an example opened with the Sweeps panel open stays small after it is shut; suggested: fit again when it closes), SP-185 (flying by mouse alone, a new feature), SP-161 (a thin line from a bare part down to the table; optional).

# Checked on d9a4bb4c, 24 Dec 2026: speed and sweeps
- **Gone:** SP-142 (5eda8156). 
- **To be fixed** (branch fix3-field): **SP-179, a wrong reading as well**: one cap of 60 segments (300 round) is shared by every laser on the bench (engines/beam-tree.js:376), the last ones taken first, so on 96 parts 9 of 12 lasers have no field; 24 lasers of 1 mW on one detector read 9.174 mW for 22.02, unsaid. Counted per source instead. SP-170 (ui/sweeps.js:843, 1096: steps kept under a key with the 3D board in it), SP-186 (`highlight` makes every outline again at each move: 170 → 14 ms tried), SP-165 (the old accuracy's jobs are not dropped), SP-150 with SP-166 (the estimate leaves out the fibre tips and the screens), SP-154 (the 3D reading is put back to its prompt at each step).
- **For the owner:** SP-180 (Duplicate and Paste land 5 mm off; forty.jekray copied: 5 cavities nobody meant, 5.7 s a trace, 19 s to rest, against 0.7 s with the copy clear. Suggested: the nearest free place, as he chose for "Use on a bench"; built apart to be tried), SP-187 (3D's first opening 3.5 to 6.8 s, mostly the graphics driver; it could be got ready as the pointer nears the button, for a download by people who may not use it; suggested yes, on the pointer only).

# fix3-page merged, 24 Dec 2026
Fixed: SP-181 02f23976, SP-182 dedc1a4e, SP-183 0ff64291, SP-169 dca4d36c, SP-145 3181433b, SP-167 e4441974, SP-175 a5b73b9d (the row went missing as the test rays stopped on a detector's housing), SP-174's label 4e9a9cc8, SP-149 817dd82e, SP-164 ac517ecb (tops within 0.9%; a screen's step 243 → 267 ms).
Seen, not touched: SP-189, the Profiles plot's legend says "Airy radius 0 mm" on a double-slit bench.
"Custom accuracy opens at its top" failed now and then because its field was done before the bar's delay was up, so no bar was seen: it now asks for a field that takes seconds. What it holds the page to is the same.

# fix3-3d merged, 24 Dec 2026
Fixed: SP-160 c9814565, SP-156 3390f66b, SP-159 1cff684f, SP-151 8efdaa6d (six examples opened with parts out of sight, now none), SP-158 d5a6e178, SP-162 685e5e49, SP-185 8d839198; and 2279c18e, a field asked for as another example opens before its light is traced threw an error.

# Visits on the fixed build (87335d59), 24 Dec 2026: D1S D2S D7S D15S D25D H21S A22N A23E
All built, no page errors. To check (note numbers are each report's own):
- SP-190 A sweep playing on one bench keeps another bench's diffracted field from ever finishing (H21S 10).
- SP-191 A scan of the field at 1024 grid points held the page 1.1 to 2.1 s about 30 times (H21S steps 239 to 241).
- SP-192 A heavy source on another bench slows dragging and settling on this one, unsaid (H21S 22).
- SP-193 Undo while sweeps play stops them without a word, and Redo does not restart them (D25D 3).
- SP-194 Pausing and changing the view are undo steps, some undo nothing seen, and the way back to the start is lost (D25D 5, 6).
- SP-195 First Play on forty parts stands still 0.8 s; the field's bar stands at step 1 of 24, 0%, for 5 s (D25D 2, 4).
- SP-196 Double slit: false fringes four times too bright at the usual accuracy, and Fine, which the page advises, does not cure them (H21S 14, 15).
- SP-197 The grid points' words name a lens on another bench (H21S 16).
- SP-198 While a field sweep renders, the profile's axis jumps between steps (H21S 17).
- SP-199 A scan of the PSF width plots a mean of two directions, unsaid (H21S 18).
- SP-200 3D with the field: beam all but black (H21S 5, 19); on the Michelson half the first stretch is missing (H21S 20).
- SP-201 In 3D "Computing the field…" stays under Grid points after it is done (H21S 21).
- SP-202 The drawn field breaks off for 1 mm at a tight focus (H21S 2).
- SP-203 A waist set from 2 mm to 0 gives a beam 200 m wide (D2S 1; SP-51 is near).
- SP-204 The scan plot's readout line is cut off before its value (D1S 2).
- SP-205 Scan: empty setting list, no range in its form, another bench's part and screen kept (D1S 1, D7S 3, H21S 7).
- SP-206 A scan's words give rounding noise as a power, 1.3666e-26 nW, and mix units (D7S 4).
- SP-207 The tour's card covers the tile it says to click, cannot be moved, and step 5 is passed before it can be read (A22N 1 to 5).
- SP-208 Panels switched off come back when a part is dragged; a right click slides the drawing (A23E 1, 2).
- SP-209 A dropped part lands away from the pointer, the view zoomed out tenfold (D15S 1).
- SP-210 Scope: phase sign unsaid and against the filter's; a second volt axis comes and goes unsaid (D15S 2, 4, 5, 6).
- SP-211 Sweeps panel on a laptop with two panels open: boxes cut off (D15S 7); a To of 40.000633 cannot be read (H21S 6).
- SP-212 The page opens light, then turns dark (D15S 8).
- SP-213 Return moves on from some boxes, stays in others and leaves others (H21S 1).
- SP-214 Coming back to a bench from 3D or another tab, its parts lie out of sight (H21S 9).
- SP-215 Pause on a sweep's row put the part back to its start (D2S 5, D7S; US-44 says Pause leaves it).
- SP-216 Rays end at a double slit, or halve at a Michelson's port, with no word that rays do not interfere or that none met a slit (H21S 8, 13); the double slit is hard to find under Add (H21S 11, 12); Strehl given for a collimated beam (H21S 4).
- Known, for the owner: overview map over the picked part (SP-42), wheel over the picture (SP-43), save card unasked (SP-123).

## Checked, 24 Dec 2026
SP-190 to SP-202 and SP-214: all confirmed (SP-194 in part). One cause is behind 190, 192, 197 and part of 200: work on one tab takes the sources of every tab. SP-196 is wrong physics (7th fringe 0.202 of the centre, true 0.047).
SP-203 to SP-213 and SP-216: confirmed, in part or whole. SP-215 is not a bug: about 35 pauses with a real mouse all left the setting where it stood; a sine passes its middle twice a cycle, so a pause can land there.
New from the checkers: SP-217, on windows 641 to 960 px wide the bench is only 178 to 210 px high; SP-218, the focus tour on a phone puts the lens 169 mm below the beam.
For the owner: whether panels switched off stay off when another part is picked (SP-208, recommended); From and To editable on Scan (SP-205, with SP-58).

# fix3-field merged, 24 Dec 2026
Fixed: SP-179 b5008999 (24 lasers of 1 mW on one detector 9.174 -> 22.02 mW; no example moves), SP-170 1e223c81, SP-186 94e2e096, SP-165 fed1a1b8, SP-150 and SP-166 9bac0000, SP-154 fcee8c8f.
SP-180 (a copy at the nearest free place) is 3ec9b669 on hold3-duplicate, for the owner. Left: the field's bar has no true count within one source (SP-150); the estimate runs high until the page has timed one long run.

# Twelve more visits on 87335d59, 24 Dec 2026: D3E D4E D5S D6E D13S D16E D24S I23S I24E C23S (normal), A23N D25S (slowed 3x)
All built, no page errors. The last ones (D25S I23S I24E C23S) shared four cores with six other browsers: their times are to be measured again alone. To check:
- SP-219 The nanorod trap example: Play all holds the page 7.6 s, then steps of over 20 s and a rising estimate; opening held 3.2 s, a new step count held 5.6 and 4.6 s (I24E 1 to 6).
- SP-220 Density or temperature typed in the Trap tab runs the rays and scattering again, 7.5 s (I24E 2).
- SP-221 Monte Carlo counts trials whose lenses overlap a little, with a spot of 490 um; the bench gives the same with no warning (D24S 7, 8).
- SP-222 Mean optical path in Rays does not change when one arm of a Michelson does (C23S 4).
- SP-223 Michelson in the field with a screen's Diffraction tab open: the dragged mirror lagged 1.9 s and settled in 13 to 18 s (C23S 6, 8, 10, 11).
- SP-224 The aberration warning on a collimated beam and flat parts, 5 mm waist (C23S 9).
- SP-225 The field view draws a beam curving and pinched to half its width before a grating; in Gaussian beams the orders start 12 mm before it (D5S 1, 6).
- SP-226 The detector's X box lost focus by itself as the Cavity tab appeared, and typed values were lost unsaid (D4E 2).
- SP-227 Unticking "Steered by signals" hides the piezo's settings, still in use (D16E 1, 2).
- SP-228 A detector locked by a servo reads 0.2 to 0.3 mV off its set point, the servo says 1 uV; the scan of it zigzags by 0.05% (D16E 5, 8). A scan leaves the loop open while the servo says Engaged (D16E 7). A hold of 2.5 s on a nudge (step 139).
- SP-229 Forty parts slowed 3x: Play stands still 2.5 s, a dragged lens lags, holds to 5 s in the field, "about 10 s" for a wait of minutes (D25S 1, 3, 4, 5).
- SP-230 Names land on the next row's parts when fitted small (D25S 2).
- SP-231 Optimise: only the first range ticked; Vary shows the old range after it is changed; Position in Play shows the place before the run; the +/- box shows a range in grey with no unit (D24S 2 to 5).
- SP-232 Monte Carlo stopped at 1460 of 3000 gives nothing, and takes the Sensitivity table with it (D24S 6).
- SP-233 After a reload the dot on Save is gone though nothing was saved, and a scan's curve is lost unsaid (D3E 4, D5S 12, D6E 7, D4E 7, D6E 6, D13S 4; US-39).
- SP-234 A sweep row's Pause takes a double click as pause and play; the one at the top takes it as one (I23S 9). Menus and Add shut on a double click (I23S 4, 5; menus were fixed once).
- SP-235 "This field will take about 20 s" stays after the field is done and in other lights; "Computing" stays 3 s over the rays (I24E 8, I23S 13).
- SP-236 The scan's plot of one detector stands beside the name of another just chosen (D13S 3).
- SP-237 Export data: the dialog shrinks under the pointer; the scan just made is not ticked; the scan's plot offers only PNG and CSV (D4E 4, 5, D6E 4).
- SP-238 Order 0 reads -0.00 deg; 182 rays and 364 rays; Rays 3 and 7; one centroid between two colours; "Set to 628.75" unexplained; the waist's size and place on one line (D5S 2 to 5, 11, C23S 3, D3E 2).
- SP-239 The optimiser's merit is minus the coupling, plotted going down (D6E 3). Readouts (0) with a fibre tip on the bench (D6E 5).
- SP-240 "lens focus" in the example search finds only the axicon (A23N 1). Two parts called Fibre tip (D6E 1). "In 3D" a double click goes past the arrows to the rings (I23S 12).
- SP-241 The particle cannot be moved in the close-up: 0.01 mm steps in a view 10 um across (I24E 7).
- Known or with the owner: panels back after being switched off (SP-208: twice more), save card (SP-123: three more), overview map (SP-42: five more), the panel moving the light and 2D/3D buttons (SP-137), wheel over a picture (SP-43), electronics life-size, a view change as an Undo step (US-209), Return (SP-213), light then dark (SP-212), 2D moved after 3D (SP-214), dark focus (SP-202), Rays without interference (SP-216).

# fix4-field and fix4-page merged, 24 Dec 2026
Field: SP-190, 192, 197 9cb1128c (field in after letting go with a heavy source on another tab 1464 -> 98 ms), SP-200 772a1f6e, SP-196 2ed71b26 (7th fringe 0.202 -> 0.047, as the integral; of the examples only Young's outer fringes move, at Normal), SP-191 40c2f9fe (longest hold in a scan at 1024 points 5.6 -> 0.2 s), SP-199 685f3d42, SP-198 48d68d1f, SP-202 1b572b7b, SP-201 a094535b.
Page: SP-207, 218 390b0171, SP-217 fc3a82fb, SP-212 e6609e57, SP-203 2901920e, SP-206 6897352b, SP-204 1bb2719b, SP-205 6a3fe1fa, SP-209 09bad264, SP-211 286bd99f, SP-213 b477de28, SP-208 (right click) 5a6ce3c1, SP-210 bc62b42f, SP-216 bee8126b.
Left: JEKion and JEKcad set no theme before they are painted either (as SP-212); not this campaign's.

## Checked, 24 Dec 2026: SP-221, 222, 224 to 228 and 230 to 241
All confirmed, in part or whole. Wrong readings: SP-221 (overlapping lenses counted), SP-222 (only the shorter arm counts), SP-228 (0.05% off, numerical); SP-224 is a false warning on sound figures, SP-225 drawing only.
Not a bug: one centroid (SP-238: each wavelength has its own row). Decided before: two parts called Fibre tip (US-132).
For the owner: names on a crowded, small view (SP-230: hide the ones with no room); Scan closing a servo's loop by default (US-277); scan curves kept over a reload (US-39).
SP-219, 220, 223 and 229 are to be measured on a quiet machine.

# fix4-sweeps merged, 24 Dec 2026
Fixed: SP-195 0d53ba69 (first move after Play on forty parts 1.3 to 1.6 -> 0.16 to 0.35 s; the bar counts the steps traced, then stands at step 1 while the first field is worked out), SP-193 65a01f23, SP-194 f32ec697, SP-214 dac328c2.

# fix5-read and fix5-page merged, 24 Dec 2026
Readings: SP-221 2da5ebf9, SP-222 3eb45c4a, SP-224 21910c50, SP-225 feb12c12, SP-226 6dfd2f86, SP-227 ca351f85, SP-241 6b744288, SP-228 038871a9.
Mean optical path in Rays, mm, old -> new: fabry-perot Reflected 70 -> 77.60836, fox-li Leak 70 -> 70.0000079, grating-spectrometer 164.48682 -> 167.67538, pdh-lock Transmitted 436.434 -> 4303.906, rf-10ghz-pla-lens 781.07888 -> 781.11370, rf-24ghz-abs-lens 498.278773 -> 498.279422, rf-24ghz-grin-lens 488.826107 -> 488.825993, rf-24ghz-lens-antenna 743.642825 -> 743.642839. A Michelson with its mirror at 45: 208.08 -> 213.08.
pdh-lock's mean laser offset -752.0 -> -784.0 Hz (-788.8 with the map split 100 times finer).
Page: SP-235 6c043ff9, SP-234 6f97bd9a, SP-231 10f36a0c, SP-232 94b4bbdd, SP-233 f5e4dddb, SP-236 94b57902, SP-237 c311d086, SP-239 6ade2e5d, SP-238 f105e2f1, SP-240 2a46f0e3. SP-242 (found by the fixer): a plot whose readings differ only by rounding hung the page for good, 69654c26.

# Full suite on ed1ecd8d, 24 Dec 2026
Node 1709 of 1709; browser 1154 of 1156, no page errors; "The first 3D view is got ready" passes now. JEKion, JEKfilm, JEKcad and JEKsuite pass.
- SP-243 A slit comb's first order read 6.375 mm: SP-196's finer samples in a slit left the pattern's own samples about twice as far apart. A direct sum puts the top at 6.2575 (the check wanted the textbook spacing 6.33).
- "Going to 3D and back while a sweep's field renders" ran out of steps before it had looked: the check's sweep now has 120 steps for 40.

## The four slow cases, timed alone (one browser on the server, no graphics chip)
- SP-219 confirmed: Play all on the levitated trap holds the page 1.8 s (7.6 s in the visit, on an overloaded machine): renderSweepFrames and sweepRef trace on the page in the click. Then holds of 0.2 to 0.7 s, again traces.
- SP-223 mostly the overloaded machine: 1 mm waist, settled 0.2 s after letting go, no hold over 150 ms, the mirror drawn at least every 150 ms. The 5 mm waist with the Diffraction tab pinned is still to be timed.
- SP-229 confirmed, forty parts at 3x slower: a lens dragged while two sweeps play is first drawn after 3.9 s and then moves 7 times in the whole drag, 84 holds up to 1.2 s. Of 30 s busy, 11 s are screenStats (gaussScreen), worked out for each screen inside drawScreen at every frame, and 11 s the trace on the page. Play all: longest hold 0.64 s.
- SP-220 to be timed with them.
- SP-243 fixed in efe0e57f: past a slit the pattern is read between its samples. The comb's first order at Normal 6.375 -> 6.236 mm (direct sum 6.2575), the profile's worst error 0.044 -> 0.0007 of the brightest (0.076 before SP-196), its pitch 0.375 -> 0.047 mm (0.198 before SP-196). Screen readings take about as long as before SP-196, but two cases about 50 ms longer. Of the examples only Young's moves: the radius holding half the light 1.8071 -> 1.8000 mm (integral 1.7982). Still about a quarter of the brightest out 10 to 20 mm behind a comb at Normal, as it always was: the grid's own limit.
- SP-244 fixed in 9f0fae67: a lens after a slit at Normal. The first figures here (power 0.04% high before SP-196) had been taken against another run of the tool; against a direct sum through the lens the power was up to 5% and the pattern up to 0.28 of the brightest out before SP-196. Now, over 11 lens places shown, power is within 1.9%, the pattern within 0.03 (most under 0.005). Five single figures are a little further from the sum than before SP-196: four by 0.02 to 0.06 of a percent, and a comb's peak at its image -2.10% for -0.92% (-2.05% at 512 points in both). The slices on card and processor agree to 0.11% (were 4.5%: two grids chosen 0.06% apart by rounding). Slit-and-lens fields take 60 to 85 ms longer than before it; no other field changes. Left: a surface that turns the pattern's axes out of the plane still reads by four samples.
- SP-229 fixed in 467ed48c, b4425033: a part dragged while sweeps play leaves the tracing to the worker. Forty parts at 3x slower: the median frame 259-279 -> 74-78 ms, the longest hold 0.82 s -> none over 0.15 s; at full speed 68-72 -> 17-21 ms. Left: about 13 frames a second at 3x (target 20), about half of it the browser's own painting without a graphics chip; to be timed on the laptop.
- SP-219 fixed in ebe84d36, b4425033: Play all on the levitated trap answers in 25-34 ms (1.6-2.3 s, 10.7 s at 3x); longest hold after it 0-0.26 s, 0.55-0.78 s at 3x. The time left no longer climbs. Left: changing Steps while it renders holds up to 1.1 s on a busy machine.
- SP-220 fixed in 1d834f65: density or temperature typed in the Trap tab: figures in 0.10-0.15 s, never blank (2.5-2.9 s blank). In air both change the index, so the light is solved again.
- SP-223 fixed in 25396d7a: the Diffraction map is coloured once for its field; longest gap of a dragged mirror at 3x 0.45-0.57 -> 0.21-0.46 s. Left: the 5 mm waist's light settles 1.2-1.7 s after letting go, all of it the field's own run on the worker.
- SP-150's rest fixed in 8d7fc1db: the field's bar counts beam segments. At 3x on forty parts the count starts about 6 s in; "Tracing the first step" shows within 1 s before it.

# Full suite on c20be28f, 24 Dec 2026
Node 1728 of 1728; browser 1158 of 1161. JEKion, JEKfilm, JEKcad and JEKsuite pass.
- SP-245 A stopped render played again said "step 1 of 24" for a tenth of a second before "step 9" (SP-219's change: the row was drawn before the kept steps were counted; none was lost). Fixed: the count is said in the click's own frame. The two sweep checks that found it pass.
- "A phosphor screen glows…" failed once in the suite and passed 13 of 13 alone, at 1x and 6x slower: it has to catch a moment 0.3 s long. It now logs its readings whenever it fails. Watch it.

# Third batch of visits, on a6e0f284, 24 Dec 2026 (as reported, not yet checked)
- SP-246 (H22E 5, 6; A22S 3) Diffraction tab open in Rays or Gaussian beams: a tall blank plot that looks as if it were working; the reason stands below the panel's foot. The blank takes the wheel, so the plot comes up later zoomed to 0.05 mm of nothing.
- SP-247 (H22E 12) A swept wavelength: a lens's Readout fills with a row for every wavelength gone by (EFL at 629.71, 633 ...), each with a dash.
- SP-248 (H22E 8, 11) The render's strip under the Sweeps bar pushes the 2D/3D buttons up 38 px under the hand; the overview map blinks and the bars jump with it.
- SP-249 (H22E 9) Diffracted field in 3D: 1 mm beams of a crowded bench all but black, the scale set by a focus.
- SP-250 (H22E 2, 3) Forty parts, a sweep playing: 3D took 9 s to open and holds the page 1 to 1.9 s at a click in the panel once there (server, no graphics chip).
- SP-251 (H22E 7) The slow sweep's warning is not seen with the Sweeps panel folded.
- SP-252 (H22E 10) Scan opened after sweeping a lens offers a screen that lens cannot reach.
- SP-253 (H22E 4) Rays hides Name and Position, so the row of tabs jumps from under the hand; tabs with nothing to show look disabled.
- SP-254 (F23S 6) Right click on the selected part, on top, picks the part underneath.
- SP-255 (F23S 7) A second copy of the same part lands exactly on the first (see SP-180, held).
- SP-256 (F23S 3) "Absorbed in glass" does not change when a block stops 95% of the beam before the lens (Gaussian beams).
- SP-257 (F23S 4) A beam met by an opaque block is drawn into the block with a square end.
- SP-258 (F26S 2) File > Export > Figure: the beam runs on into the mirror past its face; on the bench it ends there.
- SP-259 (F23S 2) The 3D ring's handle lies 28 px from the mouse when let go.
- SP-260 (F23S 5) Duplicate from the menu: nothing for 1.0 s, once.
- SP-261 (E11D 6) Reload while a sweep is paused: the part stays where the pause left it and "Back to ..." is gone.
- SP-262 (E11D 7) A sweep playing, New bench, Undo: the lens comes back part way through its sweep.
- SP-263 (E11D 2) An example opened and undone: Save has lost its dot, though the bench was never saved.
- SP-264 (E11D 4) A part dragged out of its sweep steps from the sweep's value (-6.3407417 mm), not to whole steps.
- SP-265 (E11D 5) A value typed for a swept setting stops the sweep without a word; dragging says so.
- SP-266 (E11D 1) After a reload the sweep's row says "x mm" for "X mm".
- SP-267 (E11D 8) Closing a bench tab asks in the browser's own box, says "elements", and does not say that Undo brings it back. The page was held 5.3 s about then.
- SP-268 (F24S 2, 4) The Scripts window grows as lines come, so Stop moves; the last lines are out of sight.
- SP-269 (F24S 3) The Scripts window closed and opened again has lost the last run's output.
- SP-270 (F24S 5) A script ended with its changes not applied: the bench's message does not say so.
- SP-271 (F24S 1) No Python example moves a part with J.set.
- SP-272 (A22S 2) The tour says the panel shows the spot and its profile; the Readout is out of sight below and there is no profile in Gaussian beams.
- SP-273 (A22S 5) A screen that gets 0% of the light still shows a full bell curve and a spot size.
- Seen again: the overview map over parts (SP-42: H22E, E11D); an example closing the open tabs with a passing message (A22S 4); 3D's first opening 4.2 s with its note (F23S). F26S 1: no word left that a video was saved.

Checked (24 Dec): SP-246 to SP-272 confirmed but for these. SP-249 is SP-153 and SP-255 is SP-180, both with the owner. SP-250 is mostly the missing graphics chip (93% of a frame; the page's own script 25 ms). SP-253 works as the owner chose (Name and Position on the first tab only); the grey of tabs with nothing to show could be lighter, his to say. SP-265 in part: "Back to" goes as decided (US-153), the missing word is a fault. SP-267's 5.3 s was the browser's question standing open. SP-273 confirmed. Causes and fixes: the commits that follow.

# Fourth batch of visits, on a6e0f284, 24 Dec 2026 (as reported, not yet checked)
- SP-274 (H23D 8, 7) Fabry-Perot and the laser lock, 3D in the Diffracted field: the light's scale reads about 30 000 times too much (34.3 kW/mm where about 1.08 W/mm is expected), near the panel's "Built up from what gets in 30380x".
- SP-275 (H23D 4) Fox and Li: two modes "take 95.0% and 21.1% of the light let in", 116% together, with no word on why.
- SP-276 (H23D 5) Laser lock: a servo box moved, no light touched: 25 to 30 s of working out again, the bar without a count.
- SP-277 (H23D 3) An example opened after the Fabry-Perot says "Computing the cavity's steady state" on a bench with no cavity.
- SP-278 (H23D 10) Czerny-Turner: "Working f/number f/27620" for a diverging lamp.
- SP-279 (H23D 1) A mirror pressed and dragged goes under the panel that opens on it (see SP-176).
- SP-280 (H23D 9) Undo takes back the change of light, not the last change to the bench, and does not say so.
- SP-281 (C9D 4, 5) Light changed and undone while a sweep plays: rows of the other light stay in the Bench panel and a Readout, with dashes.
- SP-282 (C9D 9) Rays with weak reflections followed: "Fringe visibility 8.366%" under a heading that says rays add without interference.
- SP-283 (C9D 8) Light switched to and fro before a slow field is done: the field of the part's old place is shown.
- SP-284 (C9D 1) From the Diffraction tab to Rays and back: the panel is on the Screen tab.
- SP-285 (C9D 3) A swept lens in the field: the Diffraction map is black at every step (whole face, the sweep's peak as scale).
- SP-286 (C9D 6) Pausing a sweep empties Redo (SP-214 made Pause a step).
- SP-287 (C9D 7) The light is one for all bench tabs, 2D/3D one for each, and nothing says so.
- SP-288 (A1N 6) The list of colours at a screen stops at six of eight with no "and 2 more", and one row is in nm among mm.
- SP-289 (A1N 4, 7) Eight colours in one beam: yellow-green in 2D, white in 3D.
- SP-290 (A1N 2) The tour's "beam's profile" cannot be found (with SP-272).
- SP-291 (A5S 3) The ruler's strip lies under the light buttons with a panel open.
- SP-292 (A5S 1) A click on a mirror slides the bench so that the laser goes out of view.
- SP-293 (A5S 5) File has "History of this bench" and "Earlier versions" with one icon and no word of the difference.
- SP-294 (J3D 2) A part's colour changed: the label still says "default" and Default stays off.
- SP-295 (J3D 4, B3D 6) Edit's words: adding a sweep is "change Source 1", a height set is "move 4 parts", a lock is "change".
- SP-296 (J3D 1, B5S 1) A part added from the rail lands beside the beam.
- SP-297 (B3D 2, B5S 7) "5 mm above beam height" where the source stands as high: measured from the bench's 75 mm.
- SP-298 (B3D 5) Dragging a locked part does nothing and says nothing; an arrow key says it is locked.
- SP-299 (B3D 4) Undo and Redo of a paste leave nothing selected.
- SP-300 (B5S 4) A screen's centroid on the bench has no height.
- SP-301 (B5S 5) A round beam's spot diagram is stretched to an ellipse.
- SP-302 (B5S 6) From 3D to 2D: half the bench out of sight (see SP-121).
- Seen again: the save card unasked (SP-123: J3D, C9D, A1N, H23D, B3D, B5S, six of seven visits).
- SP-303 (J4E 8) Rays on a detector: 0.30576 mW where 81% of a uniform 4 mm beam on a 3.6 mm face gives 0.369 (the other lights 0.366).
- SP-304 (J4E 4, 5) Copies pasted 5 mm off their originals make chance cavities: "Computing the cavity's steady state" for 10 to 20 s, and on after they are moved apart.
- SP-305 (E4S 6) Playing, Diffracted field then Rays before the field is done: for half a second no light, and the Gaussian spot in full brightness under Rays.
- SP-306 (E4S 5) The headline's Gaussian spot 1.129 um RMS where the field's radius is 94 um: the lens's aberration left out is said only far down.
- SP-307 (E5E 4) A screen dragged while a sweep's field renders: the lens then stands still for seconds, "step 3 of 24" goes on with the old map.
- SP-308 (E5E 5) A stopped render, the bench edited: "Play takes it up again" still, then it begins anew without a word.
- SP-309 (E5E 3) At 1024 points the note still says to raise the source's grid points.
- SP-310 (E5E 1, J4E 1) A part dragged from the rail's own icons places nothing; from the flyout it does.
- SP-311 (C3E 3) X = 100.000158 mm typed shows as 100.00016, clicked into as well.
- SP-312 (C3E 4) A detector at a dark fringe: "0.0000040651 mW": units do not scale.
- SP-313 (C3E 1) A photodiode in Rays: "Not read in Rays", the reason far below.
- SP-314 (C3E 7) A value typed in the field: worked out again as the digits go in, 5 s.
- SP-315 (C1N 1) The Add panel has no "Laser", only Source and Lamp.
- SP-316 (C1N 2) A note about wavefront error under a list that has no wavefront error.
- SP-317 (C1N 6) "Its best focus is elsewhere" does not say where.
- SP-318 (C1N 3) The field's tip says every reading is the field's; the Readout reads the Gaussian beams.
- SP-319 (J4E 7) The circular arrow beside a sweep's Pause is Zero phases: it takes the part to From and "Back to ..." is gone.
- Seen again: SP-284 (C1N 5), SP-285 (E4S 4), SP-248 (E4S 2), SP-42 (C3E 6, E4S 1), SP-43 (C1N 4, E4S 3), SP-123 (C3E, E5E, J4E: nine of twelve visits in all), SP-251 (J4E 6).

Fixed on fix8-sweeps: SP-256 3eaf0cfe (0.0830 -> 0.00374% on the visit's bench; no example moves), SP-273 cde2fa89 (Mach-Zehnder output 2 and the Michelson's input port read 0 and dark), SP-262 9b9ce614, SP-261 807b181d, SP-264 2c217beb, SP-265 3777f463, SP-266 064393a1, SP-247 af0d7d35, SP-252 97b130d6, SP-248 and SP-251 73af7246, SP-257 6d8a81d7, SP-258 dd84d61e (the field was too bright in the SVG as well), SP-259 40248d90.

SP-274 to SP-319 checked (24 Dec). Confirmed, to fix: 274 (a field in 3D counts a cavity's build-up twice: a Fabry-Perot 9.25e6 mW for 303.5; and a 2D field's amplitude twice, 0.197 mW for 0.393 past a slit), 278, 316 (wavefront error never shown, colours not in Rays), 288, 306, 305 with 281, 277 with 304's second half, 307, 283, 276 (not the move: the servo panel's first reckoning, no count), 279, 284, 285 (its frame), 286, 294, 298, 299, 289, 291, 301, and the words of 275, 282, 303 (US-230), 280, 290, 295, 297, 300, 308, 309, 311, 312, 313, 317, 318. For the owner: 285's brightness scale, 287, 293, 302 (SP-121), 304's first half (SP-180), 315, 319. Nothing to do: 292 (US-24), 296 (US-272), 310 (US-18), 314 (one trace, after a pause of 140 ms).

Fixed on fix8-page: SP-254 b01bbcff, SP-263 1784e9cd, SP-246 ee80bdd2, SP-260 9c9cb7e9 (the menu gone in 28 ms for 151), SP-268 to SP-271 81d2ae61, SP-272 and SP-290 99915f96, SP-267 a6ff5992.

Fixed on fix9-page: SP-284 fcfff9d4, SP-294 7bf34bfb, SP-298 c47b6e60, SP-299 45dfc07e, SP-301 6fb9153d, SP-291 1f03fda5, SP-295 db95e1e6, SP-280 f4c04b5a, SP-297 and SP-318 0222ef8f, SP-308 6d4cb342 and e09b640d. SP-279 waits with SP-176.

Fixed on fix9-read: SP-274 e1f13b28 (Fabry-Perot in 3D 34.3 kW/mm -> 1.13 W/mm, 1.134 by hand; power inside 9.25e6 -> 303.5 to 304.6 mW, 305.0 by hand), SP-278 cb8b8d57 (f/27620 -> f/7.49; f/7.47 by its real edge rays, the grating narrowing the beam), SP-316 and SP-288 ab1de881, c15180bf, SP-306 and SP-317 3f271441, SP-305 and SP-281 b684bf6c, SP-277 and SP-304's second half a3e00841, SP-307 deb27908 (starts again 0.8 s after a move, not within 18 s before), SP-283 326d00f8, SP-276 85d21876, SP-286 bdd6c1a7, SP-285's frame 4f43ac34, SP-289 02a83744 (dichroic-combiner and frequency-doubling look different in 2D), SP-275, 282, 303, 313, 309, 312, 311, 300 73eab0e4. 65005674: SP-252's change made Scan start on a mirror with a dark detector.

Found by the full browser suite after the last merges, all three from this campaign's own changes: SP-291's raised strip put "Open in JEKray" 4 px over the small map of an embedded bench (the map now stands higher); a tab given way for the light (SP-284) could open on another bench's part of the same id (forgotten when a bench is opened); a check looked for the words SP-297 changed.

# The laptop's last five visits (E23S E23E B23E B23D C24S, on 9ffb05bd, 24 Dec 2026 02:00; read on the evening of the 24th)
No page errors. SP-1's beams gone in a drag, SP-299 and SP-295's Undo, the stale spot in a drag, SP-70, SP-123, SP-124, SP-161 and SP-163 again.
| SP-320 | Display's names choices do nothing in 3D and do not say so | E23S 4 9, E23E 6 | Fixed: in 3D the window has Names in 3D, and the 2D bench's are greyed under a line that says whose they are |
| SP-321 | A drag begun as the card about saving came up marked the page's words red until a reload | B23E 4 6 | Fixed: the card's words are not marked by a drag |
| SP-322 | In 3D the diffracted field of a whole bench is dark at Normal brightness, and thin beams look dashed | E23S 8, E23E 4 8 | For the final check on the laptop |

# The laptop's last measurements and five repeat visits (24 Dec 2026, 17:16 to 18:01, on 6a9cb23a; no page errors)
Speed against 0052b910 (before the campaign): sweeps on the heavy benches far faster (whole-experiment 26 -> 51 fps, levitated-trap 19 -> 55; slowed 3x 3 -> 35 and 3 -> 41). Worse, and being fixed: the first orbit in 3D (longest pause 22-60 -> 130-550 ms; fix10-orbit), drags on forty and whole-experiment slowed 3x (fix10-drag).
| SP-323 | After a drag in 3D the "Computing the rays" bar can run on for 50 to 90 s with nothing left to do | E23E 7 9 11 (two drags of four) | fix10-visits |
| SP-324 | A sweep's Position reads NaN (Angular size, 0 to 1, a source of none) | B23E 5 | fix10-visits |
| SP-325 | In 3D the pointer is an open hand over the empty table, where a left drag draws a selection box | E23S 5, E23E 6 | fix10-visits |
| SP-326 | Fade weak rays and beams off looks the same as on in 3D | E23S 2, E23E 4, and both of the 24 Dec 02:00 visits | fix10-visits |
| SP-327 | A panel's title row, with its pin and close, scrolls away; a click where the cross was met a sweep button | B23E 4, C24S 3 | fix10-visits |
| SP-328 | Undo past the opening of a file swaps the bench; nothing marks the file as it was opened, and Save keeps its dot | B23E 8, B23D 4 | For the owner: stop Undo there, the earlier bench in Open recent |
SP-322 (the field of a whole bench nearly black in 3D) seen by both again: fix10-visits. SP-321's fix came after these visits (B23D 2 3). Also again: SP-70 names in 3D, SP-123 the saving card (all but one), SP-42 the panel over parts, SP-124, SP-185b.

fix10-orbit (6de24f8a): the longer "3D orbit" was the measurement beginning before the view was open: turning costs what it did. The opening moved behind the live 2D bench during the campaign, and `settled()` did not wait for it; it does now, and speed.mjs has a row "open 3D". The opening's shaders and first draws go in smaller pieces: longest hold slowed 3x forty 1069 ms before the campaign, 285, now 151; levitated-trap 1302, 451, 135. whole-experiment still holds 0.5 to 0.7 s (2 s slowed) for its scopes' electronics, as before the campaign. To be confirmed on the laptop.

fix10-visits: SP-323 9156afcb (a flag left when the hand let go during a full trace; met with the threshold lowered, 2 drags of 22, then 0 of 43; to be watched on the laptop), SP-324 a466a6fd, SP-322 ee89de67 (in 3D the light is added to the table as in 2D, and a pixel shows the most light in it; scale and readings unchanged), SP-325 33289b83, SP-327 aa5ba8f4. SP-326 b86af316: no fault: off draws light against its own source, so equal sources look the same; the docs and tip said otherwise.

fix10-drag: 94986282 (letting go traced the whole bench on the page: 670 to 713 ms of script slowed 3x on whole-experiment; now none), 703e1dc9, e4604579, 63da1593 (its lens half is checked; that the palettes' symbols wait for the hand is not proved by the check, though the message says so). Still under the target of 20 fps slowed 3x: drags on forty and whole-experiment, 13 to 16 on the server (19 to 20 before the campaign, when the light went out in a drag). Not done: a drag in 3D is not seen by midDrag(), so each move asks the worker for a full trace.

**The laptop's last run** (661f444f, 24 Dec 2026, one run at each speed, no page errors). Normal speed: every drag 44 to 59 fps with 93 to 105% of its light, turning 3D 59 to 60; over target: whole-experiment's opening of 3D held 696 ms, forty to rays 208 ms, levitated-trap to Gaussian 256, whole-experiment to Gaussian 336. Slowed 3x: 3D 34 to 60 fps, drags 25 to 41 but forty 19 and in the field 17, polarisation-spectroscopy's sweeps 13; holds over 1 s: whole-experiment's opening of 3D 2404 ms, play 1069, levitated-trap's play 1154. whole-experiment dragged: longest gap 680 to 93 ms, in the field 1257 to 85.

**Full suites at 661f444f:** Node 1770 of 1770; JEKion, JEKfilm, JEKcad and JEKsuite pass; the browser suite twice, 1194 and 1196 of 1197. The three of the first run passed in the second and in two runs of their groups. The one of the second was the check's own set-up, a trace of 151 ms by its clock where it wants under 150: it is timed again now until it is about 90.

**The owner's decisions built.** dec-page: SP-123 4c2eb81f, SP-328 c8ede4b2 and 7ab90118, SP-176 7bbb0826, SP-208 5f422382 (with Show panels), SP-151 04b9c827, SP-43 217cff14, SP-42 055fe543 (with Map), SP-293 a45aabc7, SP-315 and SP-319 1e35988a, SP-253 9db2dbc7, SP-287 eade77b9. SP-180 3ec9b669.
dec-3d: SP-70 574b19f2, SP-124 54deac9f, SP-163 4aeb34d3, SP-121 and SP-302 36649a9f, SP-187 2fe085d0, SP-230 456ecf12, SP-153 1f3e3639 (a test: ee89de67 had put the dark theme right). For the owner: in the light theme the field is still laid on like ink, as in 2D, so a faint wide beam is darker than the paper; only adding light there all but hides the beam (pictures SP-153-light-*), so leaving it is suggested. A drag down in 3D still lowers the camera.
SP-124, 24 Dec: the owner chose to turn the way up and down goes: dragged down, the bench comes down with the hand and the camera goes up.
dec-phys: hold2-final merged (758412a3) and SP-168 67c79c98; 7223046f makes the contrast of many passes one sum. SP-118 and SP-274 were one fault, kept once. Also moved by SP-131: heterodyne 0.612 -> 0.688, the grid diplexer 0.265 -> 0.324, the 150 GHz telescope 0.539 -> 0.671; by SP-130, the copied-parts screen 0.35689 -> 0.43608 mW. Left: a mirror or screen read in a laser of 200 passes takes 94 to 117 s of processor time where it took 32 to 39 (60 passes: 10 where 5.7); being put right on dec-phys2.
dec-sweep: SP-21 60308d34, SP-58 and SP-205 9fd83026, US-277 732c32b6, SP-67 d47f80b2, SP-51 0672ef09, SP-138 aaabd888, SP-31 7fb1d5a4, SP-285 71f30a48, SP-177 9e344e03, SP-174 71e4186e (lock-in R 253.8 -> 126.9 and 802.6 -> 401.3 mV), SP-110 5400dd41, SP-152 4ffc9406 (A - B about +17 to -20 mV, DAVLL 56 mV either way). Two browser checks fail now and then, before this too: "With a particle the field is added for every step at once" and "The field ticked on while a sweep plays on rays": being looked at on dec-scan.
Node suite at e82273bb: 1802 passed, 3 failed, each a check written for what the owner has since changed. landing.test.mjs still asked for the saving note on a bench being built (SP-123 took it away; nudge.test.mjs checks what came in its place), and physics-slits.test.mjs held the map's pixels to the integral at their middles, where they are now means over their area (SP-31): it takes the integral's mean over the pixel too, within the same 1%.
dec-phys2 61180af0: a screen or photodiode that many passes land on is read in a worker, each pass summed only where it lands, as a row times a column. The test laser of 200 passes: output mirror 94 to 117 s -> 4.5 s (32 to 39 before SP-130), longest hold on the page 88 to 110 s -> 3 to 8 s, once 13.6; its trace, still on the page's thread, is what is left of it. Figures the same to 1e-8. SP-117's 10.7% over the strongest beam in the levitated trap is a second beam of the same laser running the same way with 8.8% of the power (1.088), the rest the Normal grid (1.084 to 1.091 at Fine).
dec-scan: the two browser checks that failed now and then were the page's faults. c26cefdd: the trace worker was not told whether particles' own cavities are on, so no answer sent to it matched and its traces came back with old scattered light. 124ad9b2: it was sent the particle answer on show, not the playing step's. 6290d20e: a playing step traced by the worker was used and not kept, so it was traced again every cycle.
Found by the full suite at ea01cd0d: a mirror of the Fabry-Perot picked held the page 180 to 275 ms (64 before the decisions): SP-101's finesse of the mode itself is worked out as the panel opens. hessVec in engines/cavity.js solved a Hessenberg matrix as a full one; done as what it is, the vectors are the same to 1e-15 and the hold is 108 to 127 ms.
Found by the full suite at 70a9d227: Undo and Redo could lose what they select (SP-299) in a long session: clearing away the records of steps no longer kept took that of the step being gone back to. Kept now (ui/tabs.js keepPicked).
“A rendered sweep plays with a screen open” failed now and then for the check's own timing: the field counted was that of the lens at rest, worked out once for the panel between the render's end and the first step, before or after the count began. The lens now rests on one of the sweep's own steps, so every place it stands at is rendered, and it is watched over twice as many frames.
Found by CI on main at 8295b30c (the cloud test's scene 23, once): a panel opened on a file before its first drawing did not move the bench aside, and the view was then kept half a panel (165 px) out. A view newly on the page is now moved for a panel opening beside it, drawn yet or not (ui/render.js resize).
