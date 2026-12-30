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
| FJ-3, FJ-4 | medium | Make the part's false 0% yield; the drawing's note left out what the light comes from | JEKfilm's QA | fixed |

# For the owner to decide (kept here until the report)
1. Best focus: a "smallest spot" choice beside "Paraxial focus" (asked for by S41S, M41N, S43E and others).
2. A mirror or an empty table to start from.
3. .zmx import and export in the designer's own File menu.
4. New designs weight the middle wavelength 2; books give none, and the RMS spot moves by 2 to 13%.
5. Clear radii that follow the beam until set by hand.
6. A telescope's own figures when light leaves parallel: "afocal", angular magnification, exit pupil.
7. Cemented doublet, and a lens of a given focal length, under Insert an element.
8. A cylinder's direction on its row, and a roll about the axis.
9. A second light-order rule for three-mirror telescopes gathered from a bench without a source (OD-6).
