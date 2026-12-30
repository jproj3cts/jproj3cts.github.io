# The Optics designer's QA campaign

What is tested, how, and what is left out. Agreed with the owner on 30 Dec 2026. Findings: `OPTIC-BUGS.md`.
Tested from `4ec5558` (JEKray 1.1). Branch `claude/cool-faraday-2ux2r8`; restore point `pre-qa-optics` (never push to it,
merge into it or delete it).

## Two passes over the same 60 structures
1. **By script** (`optics/`): `node optics/pass.mjs <out>` builds each of `structures.mjs`, checks theory, every analysis,
   .optic and .zmx there and back, and the bench's trace of it; `python optics/ref.py <out>/pass.json` traces them again
   with Optiland, an independent program.
2. **By hand**: a simulated visitor builds each one with a mouse, a keyboard and the screen (`tasks-optics.mjs`, S41 to X47:
   a structure's number plus 40), and its figures are compared with the script's.

Then 20 feature jobs (F41 to F60) and about 20 repeats by fresh visitors of what went wrong.
`node campaign.mjs --out <folder> --api <copy of jek-api> S41S D41E …`; it starts no visit past 90% of the five-hour or 80% of the week's allowance.

## Coverage (x: a job that must meet it; the visits' own words say how it went)
| Part of the designer | Script | By hand |
|---|---|---|
| New design, Start from singlet / doublet | | S41, D41, F51 |
| Element data: radius, thickness, glass, conic, aspheric terms, clear radius, hole, coating | all | all builds, F55 |
| Insert surface (6 kinds), element (5), mirror (2), stack, duplicate, remove, tilts and decentres | K, M, X | F55, M41 to M50, X41 to X47 |
| Solves, pickups, limits, variables | | F55, F41 |
| Conditions: object far / near, aperture as pupil / F-number, fields, wavelengths, presets | S to R | all builds, R45 |
| Configurations (states, zoom) | | C50 |
| Merit, Optimise: each method, Stop | | F41, D41, K41 |
| Global search; glass substitution | | F42, F43 |
| Tolerancing: sensitivity, Monte Carlo, yield, Stop | | F44 |
| Analyses, every view | all | F54 |
| Stock lenses | | F57 |
| Drawings; Report; Make the part; STEP, STL | | F47, F48 |
| .zmx in and out | all | F45, F46 |
| .optic save, reopen, recent, versions, notes, cloud, history, copy, link | all | F51, F52, F60 |
| Undo, redo, reload | | F51 |
| Design to a bench, change, update; from a bench | all | F49, F50 |
| Signed out, free account, Pro: what each is told | | F53 |
| Keyboard | | F56 |
| Careless input | | F58 |
| Small screen | | F59 |

## Ease of use, scored apart from right and wrong
For each visit: actions taken against the fewest the job needs, missed clicks, screens hunted through, targets too small to
hit, waits; and 1 to 7 for starting, finding, clarity and trust, each with the note it rests on.

## Left out
Part panels, Sweeps, the bench's own optimiser and tolerancing (other work under way), the RF designer, JEKrf, the inside of the
coating designer, the live site and real accounts, phones, new features (listed as ideas).
