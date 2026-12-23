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

## Targets (`TARGET` in `speed.mjs`)
A click answered within 0.2 s; 30 frames a second or more while dragging, zooming, panning and turning 3D; no freeze over
0.5 s; the light right within 0.5 s of letting go; usable within 5 s of opening, the download aside; work over 1 s shows its
progress and can be stopped; after an hour no slower than at the start.

## Order
1. `speed.mjs` on the laptop and here, as JEKray is now; the targets agreed.
2. Visits in batches. An agent that did not make the visit reproduces each finding; another fixes it, with times before and after.
3. `speed.mjs` again on both, some of it in Firefox; report to the owner.

Work goes on `qa-campaign-2`; the reset point is `pre-qa-campaign-2`. Anything that changes the physics, the overall layout
or what is free or Pro waits for the owner.

## Visits (80; the tasks are in `tasks2.mjs`)
| Part | Visits | Tasks |
|---|---|---|
| A. First visit | 6 | A21 to A23 |
| B. Handling benches of 3, 15 and 40 parts | 10 | B21 to B25 |
| C. Light types and the field | 8 | C21 to C24 |
| D. Sweeps and studies | 10 | D21 to D25 |
| E. 3D | 8 | E21 to E24 |
| F. Heavy features | 8 | F21 to F27 |
| G. Whole jobs from the first campaign, 1366 × 768, slowed | 10 | D1S D2S D3E D4E D5S D6E D7S D13S D15S D16E |
| H. Hour-long sessions | 3 | H21 to H23 |
| I. Impatient users | 5 | I21 to I24 |
| Repeats from the first campaign at normal speed | 12 | A1N A5S B3D B5S C1N C3E C9D E4S E5E E11D J3D J4E |

About 20 run on the laptop: all of E, and some of B, C and G. The rest run on a server slowed to match it (`USERSIM_SLOW`).
