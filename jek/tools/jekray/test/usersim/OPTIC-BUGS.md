# Optics designer: the campaign's ledger

One entry a fault: steps, file, expected, happened, severity (high: a wrong answer or lost work; medium: a job stopped or
misled; low: a nuisance), status. "Confirmed" means made to happen again on purpose. A fix names its check, seen to fail without it.
Numbers of the structures are `optics/structures.mjs`'s. Tested from `4ec5558`.

Known before the campaign: US-84, 97, 151, 182, 188, 261 to 264 (fixed); JEKfilm's `FOR-JEKRAY-QA.md`: FJ-3 and FJ-4 are taken here, FJ-15 is not.

## The script pass (30 Dec 2026)
60 structures. Against Optiland, the rays of the 53 it can trace agree within 1e-9 mm and the focal lengths to rounding.
Focal lengths, colour correction, coma, telecentricity and nil aberrations agree with theory; .optic reopens exactly; the bench sends the light where the design does.

## OD-1: A .zmx with more than one mirror, or mirrors and lenses, comes in with surfaces missing and no word of it
- Severity: high. Status: fixed: files with mirrors, tilts and decentres are read by `src/io/zmx-fold.js`; all 60 structures now come back but the four whose limits are said. Check: `test/node/lens-qa.test.mjs`. Confirmed.
- File: any of M4 to M8, M10, K1 to K4 exported as .zmx.
- Steps: File, Import, An element (.zmx).
- Expected: the telescope; or a plain statement that it cannot be read.
- Happened: a Cassegrain comes in as its primary alone, without its hole; a Schmidt camera as its plate; a Mangin mirror as a bare lens. No warning.
- Cause: `zmxToElement` (`src/io/zmx-import.js`) takes the first mirror or the first run of glass; `zmxAssembly` handles lenses only.

## OD-2: A lens folded by a flat mirror comes back from .zmx as a beam splitter cube
- Severity: medium (it says so). Status: fixed with OD-1. Check: `test/node/lens-qa.test.mjs`. Confirmed. File: X7.

## OD-3: An off-axis paraboloid focuses a parallel beam to a 3.6 mm blur
- Severity: high. Status: fixed. Check: `test/node/lens-qa.test.mjs`. Confirmed. File: M9.
- Steps: a mirror with an offset as a design, light from infinity.
- Expected: a point (theory), or a refusal: the docs say off-axis segments are not taken in an assembly.
- Happened: accepted; the light is sent along the direction that suits a source at the focus (`firstDir`, `src/core/assembly.js`).

## OD-4: Rays beyond about 35 degrees are not found in a fisheye, and its spot is given as no number
- Severity: high. Status: fixed: the field is walked out from the axis; 0 to 85 degrees found, as Optiland has it. Check: `test/node/lens-qa.test.mjs`. Confirmed. File: C9 (Laikin p. 114, 85 degrees).
- Expected: rays that get through the stop are found; a scan by hand finds them at 40 and 50 degrees.
- Happened: `aimRay` (`src/engines/lens-engine.js`) gives up; the spot analysis says NaN.
- To settle: beyond 60 degrees, whether the book's design passes light as entered.

## OD-5: A Schwarzschild objective passes no light in the designer, though it does on the bench
- Severity: high. Status: fixed. Check: `test/node/lens-qa.test.mjs`. Confirmed. File: M8. A mirror with a hole is taken as a solid disc when the light passes it from behind.

## OD-6: Light's order misread: a three-mirror telescope, and a Newtonian with lenses in its side tube
- Severity: medium. Status: K5 and the side-tube lens fixed (the light comes in by the widest end). Left: M10 gathered from a bench without its light is read from its third mirror, which does stand first in the way; given a source it is right. Check: `test/node/lens-qa.test.mjs`. Confirmed. Files: M10, K5.
- Happened: M10 is read from its third mirror; K5 is refused with "faces away from the light along the axis: it must face the light it reflects".
- Also: a lens after a fold is accepted or refused by which way round it stands; a lens near a prime focus is refused.

# From the visits (30 Dec 2026)
Each made to happen again before it was entered. The check is `test/node/lens-qa.test.mjs` unless another is named; "browser" is the check
"The Optics designer's table and Undo" in `jekray-tests.html`.

| No. | Severity | What happened | Seen by | Status |
|---|---|---|---|---|
| OD-7 | high | A design could not lose its ready-made lens, even with a mirror in it: no mirror telescope could be made without a lens left over | M43S | fixed |
| OD-8 | medium | An off-axis section's clear radius and footprint were taken about its parent's vertex | script | fixed |
| OD-9 | high | Undo after File, New design put back a fresh singlet every time: the work was lost | M43S | fixed; browser |
| OD-10 | high | A radius pasted with a typeset minus (or any word) became Flat with no word of it; 1,234.5 was read as 1.234; 12 cm as 12 mm | script | fixed |
| OD-11 | medium | The spot diagram's largest radius left out the pupil's edge (9.93 for 11.4 um) | X41E | fixed |
| OD-12 | high | A kept design kept its radii but not its glasses: Use after a glass substitution gave the radii with the wrong glass; and it was still called the design now | F41E | fixed |
| OD-13 | low | Glass half a nanometre under its least thickness was called a broken boundary | F41E | fixed |
| OD-14 | medium | A beam wider than the lenses: the spot was worked out from the few rays that got through, with nothing said | D42E, M41N | fixed: the share blocked and where |
| OD-15 | medium | The table jumped up and back along its columns after every entry; the conditions' card moved under the mouse | S41S, M43S, F49E, M41N | fixed; browser |
| OD-16 | medium | Each entry made two Undo steps, the first doing nothing | M43S | fixed; browser |
| OD-17 | low | The name read as a "New design" button, was cut off as it was typed, and Return did not finish it; New said nothing | nearly all | fixed: "Untitled design", a line under it; browser |
| OD-18 | low | 656 nm drawn green, 588 nm orange | S41S, C41D | fixed |
| OD-19 | low | "Take the glass out by choosing AIR", which was then refused | M43S | fixed |
| OD-20 | low | A margin of -8.5e-14 mm in red; an RMS of 1e-10 um | M43S | fixed |
| OD-21 | low | Values under the pointer had no unit; the focal shift curve was dark on dark | D41E | fixed |
| OD-22 | low | Marking a glass V turned it into a model glass and changed the figures without a word | F41E | fixed: said, with the way back |
| OD-23 | low | One optimising method's results stood under another's name | F41E | fixed |
| OD-24 | low | Split lenses' rows: "Cemented doublet 1 1" | R41S, X41E | fixed: ", face 1" |
| OD-25 | low | File, Import was an empty box; a .zmx in Open said "No JSON object found" | F45S | box removed, message fixed; see decisions |
| OD-26 | low | Picking a glass from the list raised a page error | D42E | fixed |
| OD-27 | low | A cylinder's EFL and BFL did not say they are for one plane; field plots with only an on-axis field were empty | X41E | fixed |
| OD-28 | high | Mirrors could not be put in in the light's order. A fold put before the reference lens threw the visitor out to the bench ("Stop is off the axis"); a mirror ahead of two lenses came out behind one of them, turned round, with a focal length shown as if all were well; a third mirror went in before the stop; a thickness typed after a mirror moved the stop | K45S, M50E | fixed: a mirror's face was read the wrong way round when walked to from a lens after it, and the design now keeps its own order (`seq`) |
| OD-29 | medium | "There is no room for a mirror there" after a lens that spreads the light, or in a short gap; mirrors came in too small for the beam | K45S, K43D, X47S, M50E | fixed |
| OD-30 | medium | A secondary's shadow was put down to "the stop" or the primary; total reflection was called blocked; nothing by the table said rays were lost, that a mirror without a hole stood in the way, or that a glass was used outside its measured range | M47S, M50E, K42E, R49E, X45E, C44E, K43D | fixed: named, and said under the figures on every tab |
| OD-31 | high | A GRIN rod put in from the menu had no index ("n = undefined"); choosing its glass dropped its gradient without a word; an index alone (1.608) was refused | X44S, K43D | fixed |
| OD-32 | medium | An edit the light could not be followed through closed the designer and left the visitor on a bench | K45S | fixed: not kept, and why |
| OD-33 | medium | Tab after an entry lost the place: the next Tab went to the top of the page | C48E | fixed at the second try (commit f162b38 says fixed, and was not: it had not been tried with a real key); `test/optic-hand.mjs` |
| OD-34 | low | A stop typed to 0 came back as -2.220446 (e-16 out of sight) | X45E, R47D | fixed |
| OD-35 | low | The MTF's sentence gave the nearest sample's value: 0.532 at 10 cycles/mm where the curve has 0.42 | X47S | fixed |
| OD-36 | low | "Opened, with 1 change" on the designer's own file: a stop on its mirror | M47S, M50E | fixed |
| OD-37 | low | The Airy circle was under the dots; a negative NA; a spot's box "— um" with no focus; F2 far down the glass list | F41E, X45E, R42E, X44S, C44E | fixed |
| OD-38 | low | Nothing said where a part put in had gone, or that a typed gap had been shared out | K43D, C44E, T44E | fixed: said, with how to move it |
| OD-40 | high | A silvered lens (a Mangin mirror) after a stop: its focal length 131 mm where it is 196.1. The light's way back out used the first row of the table for the lens's front | K44E | fixed |
| OD-41 | high | Remove on a silvered lens took nothing out and quietly changed a gap or its thickness | K44E | fixed |
| OD-42 | high | A click in the table put a GRIN rod into the design: as the solve box closed, the Insert menu opened under a pointer that had not moved | S46S, K43D | fixed: it opens for a pointer that rests on it; `test/optic-hand.mjs` |
| OD-43 | medium | Taking away a wavelength before the primary made another one primary, and moved the focal length | K44E | fixed; browser |
| OD-44 | low | A full ball lens was drawn as a spool with spikes; the solve box changed sides as a kind was chosen | S46S, K43D | fixed |
| OD-45 | high | The image height was always that at the paraxial focus: 191 940 mm for a telescope whose image plane stood 50 mm behind its eyepiece | T42S | fixed: at the image plane |
| OD-46 | medium | Footprints said 5.56% of the rays were stopped where the beam was 0.01 mm over the rim: the rays aimed at the very edge were counted | M42S | fixed |
| OD-47 | low | A perfect mirror's ray fan was filled with rounding (1e-8 nm); a phase of -6 was rewritten -6e+0, with no unit; "faces 1 and 2" for surfaces 6 and 7 | M42S, X43E, C43S | fixed |
| OD-48 | medium | The table still jumped up to 200 px as a value was typed, when the layout above grew shorter and the page was at its end | M42S, M46E, K44E | fixed; `test/optic-hand.mjs` |
| OD-49 | high | No mirror could be given a hole: the box went back to 0 without a word while the page asked for one | M45E, M44S | fixed |
| OD-50 | high | Tilting the mirror a design is read from (a mirror telescope's first) closed the designer: the light was taken to come in square to the mirror whichever way it was turned | M49E | fixed: the angle is kept with the design (`turn`) |
| OD-51 | low | A long name pushed the account to a second line and the page down; the red "afocal" stayed after it was cured; the spot's caption ran two sentences together, 8% there and 9% above; nothing said why the largest ray was far outside the RMS; Remove told a visitor to "split the assembly", which the designer has not; nothing said that the gaps either side of a part taken out are joined | R43D, M46E, M44S, C45D, T43S, S48E | fixed |
| OD-52 | medium | The merit's table gave a field of no weight a spot of "0 µm", as if perfect | K41E | fixed |
| OD-53 | high | An entry was taken twice: the box's own change began an Undo step, which took the same entry again from inside it. A lens's tilt went in twice over, and an entry that should have been refused closed the designer. And a tilt or decentre typed for the lens a design is read from, or its first, went back to 0 and moved the others instead | found by `optics/awkward.mjs` | fixed; `test/optic-hand.mjs` 5. The same double entry is in the other tables of the page (the listener in `ui/panel.js` is shared): see decisions |
| OD-54 | low | A ray fan stopped a whole step short of the last ray that gets through (0.95 where it is 0.999) | F54S | fixed |
| OD-55 | low | The Huygens PSF said the spot was wider than its window when all of it was in it | F54S | fixed |
| OD-56 | high | The PSF of a design with no focus blanked the page: no tabs, no table; the MTF and the through-focus MTF threw errors | found by `optics/awkward.mjs` | fixed: said; and one view that fails leaves the rest |
| OD-57 | medium | A lens thickness typed as 0 stacked its two faces and its box went away | found by `optics/awkward.mjs` | fixed: refused, with why |
| OD-58 | high | Clear radii made smaller took the "faces cross" warning away while the glass, its drawing, its CAD and Make the part kept the old diameter and a -1.03 mm edge; the drawing said "nothing thick at its edge", Make the part said to make the chamfers narrower | F47S, F48E | the warnings are fixed; where to set a diameter: see decisions |
| OD-59 | medium | The report's spots fell out of their boxes; a field was one colour on the layout and another in the report, the MTF and the thermal plot | F47S, F54S | fixed: one colour a field everywhere |
| OD-60 | medium | Make a copy left the old name in the name box; a rename undone stayed in the browser's tab; a drawing kept the old name until something else changed | F51D, F52D, F53N | fixed; `test/optic-hand.mjs` 6 |
| OD-61 | low | Undo and Redo looked live with nothing to do; "nominal" and "90%" were black on black in the tolerance histogram; Monte Carlo's result was out of sight with only "Done", and "Stopped" did not say at how many; the retardance of bare glass was a map of rounding; a glass with no thermal data was said only behind an (i); a long name ran over the next box on a drawing; changing tab moved the row of tabs; an inserted lens did not say its faces are flat; nothing said a smaller merit is better | F44E, F47S, F51D, F53N, F54S | fixed |
| OD-62 | high | A mirror coating on the lens a design is read from left the lenses behind it in the design, "-12 mm" back through the mirror | F55E | fixed: refused, with why |
| OD-63 | high | The keyboard lost its place at every Return, Undo and tab chosen (44 Tabs back to the table); Ctrl+Z and Ctrl+Y died until something was clicked; Escape did not give an entry up | F56E | fixed; `test/optic-hand.mjs` 8 |
| OD-64 | medium | Two lenses in the same place were given figures without a word; a hole typed in one face of a plain lens was kept and did nothing | F58D, F55E | fixed: said; refused |
| OD-65 | low | A least above the greatest changed the other limit; a value outside its limits was "at its limit"; "at most 0" where 0 is no limit; "lengths are in mm" for an angle or a wavelength; a field of 90° went back to 89 without a word; a merit made of broken boundaries did not say so; rows of terms opened stayed after Undo; Insert and Stack a surface did not say what they had done | F43E, F55E, F58D, F59S | fixed |
| OD-66 | **high** | An analysis already opened stayed as it was when a freeform term or a tilt alone was changed (the key it was kept under left them out): the spot, fans, MTF and the rest showed the design before. On `main` since before the campaign | M49E | fixed: kept under the whole prescription; `test/optic-hand.mjs` 9 |
| OD-67 | medium | The share of the light blocked was counted from the spot's few hundred rays (6% where the area is 4.6%, 11% for 10.2%), and only the worst field was named though the axis lost as much | M43S, M44S, F58D, K44E | fixed: counted finely; every field named |
| OD-68 | low | The lens put in after "Singlet" was "Singlet 1" | R48E, F51D | fixed: Singlet 2 |
| OD-69 | medium | The keyboard's place was lost on pressing a V and on closing a solve's panel; Return in that panel did nothing; a refused entry was not ready to type over; "Taken out…" stayed up after Undo | F56E, F51D | fixed; `test/optic-hand.mjs` 8 |
| OD-70 | medium | On the bench, not in the designer: a beam cut by a stop reads an RMS spot of 1.24 µm and a width of 4.96 µm at its focus beside a waist radius of 2.992 µm: a cut beam's focus is wider, not narrower | F49E | open: the bench's readouts, the other branch's area |
| OD-71 | low | The report's tolerance page says irregularity is off while its lens sheets ask for 3/3(1); a sheet does not print that a chamfer cuts into the clear aperture | F47S | open |
| OD-72 | medium | A global search pushed a design kept by hand off the list; it said it carries on until stopped, and ended at 200 trials | F41E | fixed: kept until taken off by hand; the end is said |
| OD-73 | low | Light lost through a mirror's hole was laid to its edge, with advice to widen it | F55E | fixed |
| OD-74 | low | Messages with the wrong cause: a lens "off the axis" for a mirror coating on the one before it; "the parts have not moved" where a solve had moved them; a decentre never touched read -6.883 (e-15); a pickup's P did not say from where | F55E | fixed |
| OD-75 | low | The tabs were eight stops of Tab; the Tilts and decentres button, greyed beside a mirror, did not say why; nothing said that the EFL, the focus and the Airy radius leave a tilt out | F56E, M49E | fixed |
| OD-76 | medium | Made by this campaign and caught by the full suite before landing: a radius at its limit was called "outside its limits" (its curvature compared with millimetres); the footprints' count of stopped rays left out those at the edge | full suite | fixed: `pastLimits`; `stopped` as it was, the area apart as `share` |
| OD-39 | medium | The FFT PSF, the Airy radius and the "working" F-number of a very fast lens (f/1) are paraxial: 23% out against the rays' own cone; Huygens is right | R49E | fixed: the working F-number is the real edge rays', and the Airy radius, FFT PSF and MTF cutoff with it |
| FJ-3, FJ-4 | medium | Make the part's false 0% yield; the drawing's note left out what the light comes from | JEKfilm's QA | fixed |

# For the owner to decide (kept here until the report)
1. (built: agreed by the owner, 30 Dec 2026) Best focus: a "smallest spot" choice beside "Paraxial focus" (asked for by S41S, M41N, S43E and others).
2. (built: agreed by the owner, 30 Dec 2026) A mirror or an empty table to start from.
3. (built: agreed by the owner, 30 Dec 2026) .zmx import and export in the designer's own File menu.
4. New designs weight the middle wavelength 2; books give none, and the RMS spot moves by 2 to 13%.
5. (built: agreed by the owner, 30 Dec 2026) Clear radii that follow the beam until set by hand.
6. (built: agreed by the owner, 30 Dec 2026) A telescope's own figures when light leaves parallel: "afocal", angular magnification, exit pupil.
7. Cemented doublet, and a lens of a given focal length, under Insert an element.
8. A cylinder's direction on its row, and a roll about the axis.
9. A second light-order rule for three-mirror telescopes gathered from a bench without a source (OD-6).
10. (built: yes, the owner, 30 Dec 2026) OD-39: what "working F-number" means (the paraxial ratio, or the marginal ray's own angle as other programs have it).
11. "In this browser only" stays beside the name after the design is saved as a file (shared by all five apps; seen by seven visitors).
12. The Insert menus still open on resting the pointer (a quarter of a second) and cover the table: keep that, or open them by a click alone.
13. (built: agreed by the owner, 30 Dec 2026) A right-click menu on a surface's row (insert before or after, remove): looked for by eight visitors.
14. Taking a mirror or the stop out by Remove; making a mirror the stop.
15. (built: agreed by the owner, 30 Dec 2026) The Optimise button says it is Pro only at the last step, after the variables and merit are set up.
16. Names follow the order parts were put in, not the light's ("Singlet 5" first).
17. A lens's diameter cannot be set in the designer, only in its panel on the bench (F47S, F48E): a Diameter box beside the drawing, under Make the part.
18. Undoing a global search also throws away the designs it kept (F42E): keep the list.
19. For all apps (shared code, not touched): a table's entry taken twice (OD-53's cause, `ui/panel.js`'s listener; the RF and coating tables too); earlier versions compared in raw data ("surfaces: [{"R":102.7,…", "gaps [3.6] (now [3.6000000000000005])"); the dot on Save gone after opening an earlier version of a design never saved.
20. (built: agreed by the owner, 30 Dec 2026) Use on a bench puts the design among the starter bench's laser and lens, whose focal length then heads the readout (F48E, F53N): an empty bench instead.
21. The bench's own ways to the designer have three names: "Design as an assembly…", "Design…", "Optics designer…" (F50E).
22. Kept designs of a search shown with a sketch and their figures (F42E); one press to make every radius a variable (F42E).
23. Substituting glasses compares with the model glasses it started from, not the real ones before them (5.1% lower where it is 1.6%), and does not say how much is left to try (F43E).
24. (Ctrl+O built for JEKray's page, the designers with it; the other apps' and Ctrl+S's second copies left) Ctrl+O opens the browser's own dialog, in every app, and the file chosen there replaces the page with its text; Ctrl+S on a file downloads another copy each time (F56E).
25. (built: agreed by the owner, 30 Dec 2026) File › Export in the designer offers a picture and a video of the bench behind it, which has no light on it: export the layout instead, and leave the video out. Its File menu has no Share, and no CAD (both are on the bench) (F48E, F60S).
26. (built: agreed by the owner, 30 Dec 2026) A design changed in its designer moves on the bench, but the screen "Image of …" and the sources put there with it stay where they were (F49E): move them with it while they have not been moved by hand?
27. (taken: said under the figures, OD-75)
28. "Visible (F, d, C)" weighs the three alike where a new design weighs d twice (K44E): give the link the same weights?
29. (built: agreed by the owner, 30 Dec 2026) Damped least squares creeps for thousands of cycles without saying that it has all but stopped (F43E, F41E): end it when the merit has fallen by less than, say, 0.1% in 200 cycles, with that said?
30. The global search's ten best can all be one form (F41E): keep the best of each form apart?
