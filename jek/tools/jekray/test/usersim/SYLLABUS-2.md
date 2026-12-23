# Second campaign: JEKray on an older laptop

Agreed with the owner, 23 Dec 2026. The question is whether JEKray runs smoothly, without lag or freezes, for a student with
a laptop about six years old. JEKray only (its Optics designer included). The testers are simulated users as in
`SYLLABUS.md`: a mouse, a keyboard and the screen.

## Decided by the owner
- The slowest machine JEKray must feel right on: an older student laptop (8 GB, built-in graphics), window 1366 × 768. The
  reference is a ThinkPad T14 Gen 1 (i5-10310U, Intel UHD) running Chrome.
- Full detail always: no fix thins rays, coarsens the field or simplifies 3D. Readings match those from before the fix.
- When the light cannot keep up with a drag, the part stays under the mouse and the light catches up.
- After the first measurements the targets are gone over with the owner before anything is fixed.

## Targets, agreed after the first measurements (23 Dec 2026)
| | The laptop | A weaker machine (the page's processor three times slower) |
|---|---|---|
| Dragging, zooming, panning, sweeps, 3D | 30 frames a second | 20 |
| Answer to a click | 0.2 s | 0.4 s |
| Longest freeze | 0.5 s | 1 s |
| Usable after opening, the download aside | 5 s | 8 s |
| The light right after letting go | 0.5 s | 1 s |

A heavy diffracted field may take longer at full detail: then the page never freezes, says how far it is within 1 s, and can be
worked on or stopped. After an hour nothing is slower than at the start. The server the visits run on is about as fast as the
laptop (the same arithmetic in 0.66 s against 0.57 s), so visits there run at normal speed, and about 15 at a third of it.

## Order
1. `speed.mjs` on the laptop and here, as JEKray is now; the targets agreed.
2. Visits in batches. An agent that did not make the visit reproduces each finding; another fixes it, with times before and after.
3. `speed.mjs` again on both, some of it in Firefox; report to the owner.

Work goes on `qa-campaign-2`; the reset point is `pre-qa-campaign-2`. Anything that changes the physics, the overall layout
or what is free or Pro waits for the owner.

## Visits (80, and 14 more on heavy benches on the laptop, asked for by the owner; the tasks are in `tasks2.mjs`)
| Part | Visits | Tasks |
|---|---|---|
| A. First visit | 6 | A21 to A23 |
| B. Handling benches of 3, 15 and 40 parts | 10 | B21 to B25 |
| C. Light types and the field | 8 | C21 to C24 |
| D. Sweeps and studies | 10 | D21 to D25 |
| E. 3D | 8 | E21 to E24 |
| F. Heavy features | 8 | F21 to F27 |
| G. Whole jobs from the first campaign, 1366 × 768 | 10 | D1S D2S D3E D4E D5S D6E D7S D13S D15S D16E |
| H. Hour-long sessions | 3 | H21 to H23 |
| I. Impatient users | 5 | I21 to I24 |
| J. Heavy benches in 2D and 3D, on the laptop | 14 | J21 to J28 |
| Repeats from the first campaign at normal speed | 12 | A1N A5S B3D B5S C1N C3E C9D E4S E5E E11D J3D J4E |

On the laptop, one at a time: all of E and J, B22, B23E, B23D, C22E, C24S and F27S. A third of the speed: A21N A23N B21S B24D B25S
C21N C24D D21N D22S D25S F21E F22E I21E I22D I23N. Tasks that need an account run on the server, which has the accounts.
