# Optics designer: the campaign's ledger

One entry a fault: steps, file, expected, happened, severity (high: a wrong answer or lost work; medium: a job stopped or
misled; low: a nuisance), status. "Confirmed" means made to happen again on purpose. A fix names its check, seen to fail without it.
Numbers of the structures are `optics/structures.mjs`'s. Tested from `4ec5558`.

Known before the campaign: US-84, 97, 151, 182, 188, 261 to 264 (fixed); JEKfilm's `FOR-JEKRAY-QA.md`: FJ-3 and FJ-4 are taken here, FJ-15 is not.

## The script pass (30 Dec 2026)
60 structures. Against Optiland, the rays of the 53 it can trace agree within 1e-9 mm and the focal lengths to rounding.
Focal lengths, colour correction, coma, telecentricity and nil aberrations agree with theory; .optic reopens exactly; the bench sends the light where the design does.

## OD-1: A .zmx with more than one mirror, or mirrors and lenses, comes in with surfaces missing and no word of it
- Severity: high. Status: open. Confirmed.
- File: any of M4 to M8, M10, K1 to K4 exported as .zmx.
- Steps: File, Import, An element (.zmx).
- Expected: the telescope; or a plain statement that it cannot be read.
- Happened: a Cassegrain comes in as its primary alone, without its hole; a Schmidt camera as its plate; a Mangin mirror as a bare lens. No warning.
- Cause: `zmxToElement` (`src/io/zmx-import.js`) takes the first mirror or the first run of glass; `zmxAssembly` handles lenses only.

## OD-2: A lens folded by a flat mirror comes back from .zmx as a beam splitter cube
- Severity: medium (it says so). Status: open. Confirmed. File: X7.

## OD-3: An off-axis paraboloid focuses a parallel beam to a 3.6 mm blur
- Severity: high. Status: open. Confirmed. File: M9.
- Steps: a mirror with an offset as a design, light from infinity.
- Expected: a point (theory), or a refusal: the docs say off-axis segments are not taken in an assembly.
- Happened: accepted; the light is sent along the direction that suits a source at the focus (`firstDir`, `src/core/assembly.js`).

## OD-4: Rays beyond about 35 degrees are not found in a fisheye, and its spot is given as no number
- Severity: high. Status: open. Confirmed. File: C9 (Laikin p. 114, 85 degrees).
- Expected: rays that get through the stop are found; a scan by hand finds them at 40 and 50 degrees.
- Happened: `aimRay` (`src/engines/lens-engine.js`) gives up; the spot analysis says NaN.
- To settle: beyond 60 degrees, whether the book's design passes light as entered.

## OD-5: A Schwarzschild objective passes no light in the designer, though it does on the bench
- Severity: high. Status: open. Confirmed. File: M8. A mirror with a hole is taken as a solid disc when the light passes it from behind.

## OD-6: Light's order misread: a three-mirror telescope, and a Newtonian with lenses in its side tube
- Severity: medium. Status: open. Confirmed. Files: M10, K5.
- Happened: M10 is read from its third mirror; K5 is refused with "faces away from the light along the axis: it must face the light it reflects".
- Also: a lens after a fold is accepted or refused by which way round it stands; a lens near a prime focus is refused.
