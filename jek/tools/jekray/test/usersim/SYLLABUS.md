# The syllabus

What the simulated users build in a campaign, in order. The answers are worked out here before anyone looks at the
program; a tester is given the task without its answer. Draft of 23 Dec 2026, for the owner to change.

The main question is what JEKray is like to use (owner, 23 Dec 2026). The physics tasks are there to give people real
work to do; whether the answer came out is half of each visit, how it felt to get there is the other half.

Who: N newcomer with little optics, S student, E expert in a hurry, D ditherer (undoes, redoes, changes their mind). Account: – signed out, F free, P Pro
(a stand-in API on this machine; never the real one). Screen sizes go round 1400x900, 1920x1080 and 1280x720.

## What every visit measures

- **Effort**: actions taken against the fewest that would do it; wrong turns, repeated tries, undos, time spent looking.
- **Each stumble as it happens**: what they looked for, where they looked first, what they thought a label or icon meant.
- **At the end**, 1 to 7 with a reason: easy to start, easy to find things, clear what the program was doing, trust in
  the numbers, would use it again. Then the one thing they would change, and the one thing they would keep.
- The scores are a simulated user's: good for comparing tasks, and before with after, and no measure of real people.

## 0. Usability first

| | Task | What it shows | Who | Acct |
|---|---|---|---|---|
| 0.1 | No instructions: "you have heard of JEKray; find out what it is and make something" | the first five minutes | N, S, E | – |
| 0.2 | Find twelve things without searching: turn a part, change the light's colour, read a power, hide the names… | whether things are where people look | N, S, E | – |
| 0.3 | Open an example they did not make; say what it does, then change one thing and predict the result | whether a bench can be read | N, S | – |
| 0.4 | Line up a beam through two mirrors and two irises by hand, no typed numbers | dragging, turning, snapping | S, E | – |
| 0.5 | The same bench built twice in one visit | what is learnt, and what stays slow | S, E | – |
| 0.6 | Make mistakes on purpose: delete the laser, block the beam, turn a mirror away; get back | whether the program says what is wrong | N, D | – |
| 0.7 | A figure for a lecture slide: tidy layout, names, colours, a picture | the finishing work | S | F |
| 0.8 | Build a three-part bench in 3D alone | moving, looking and placing in 3D | S, E | – |

## 1. First hour with the program (the paths everyone takes)

| | Task | Answer | Who | Acct |
|---|---|---|---|---|
| 1.1 | Michelson, measure the wavelength (`michelson`) | λ/2 = 316.5 nm a fringe | D | – |
| 1.2 | Image an object with one f = 100 mm lens, object 150 mm away | image at 300 mm, magnification −2 | S | – |
| 1.3 | 4f relay (`relay-4f`) | magnification −2 | S | – |
| 1.4 | Beam expander (`beam-expander`) | 4×; 5 mm off focuses at 2100 mm | E | – |
| 1.5 | Three polarisers (`three-polarisers`) | 0.25 at 45°, 0.103 at 20°, zero after undo | D | – |
| 1.6 | The tour, then the first three exercises | each can be finished from its own words | S | – |
| 1.7 | A bench using the keyboard for all it can: Add, Ctrl+K, copy, rotate, group, undo | each shortcut does what `?` says | E | – |

## 2. Free-space physics

| | Task | Answer | Who | Acct |
|---|---|---|---|---|
| 2.1 | Focus a 1064 nm beam, 1 mm radius, with f = 100 mm; measure the waist and its range | 33.9 µm, z_R 3.39 mm | E | – |
| 2.2 | Double slit (`double-slit`) | 2.128 mm at 1 m, 1.064 mm at 0.5 m | S | – |
| 2.3 | Airy pattern: 633 nm through a 1 mm hole, f = 200 mm | first dark ring at 154 µm radius | E | – |
| 2.4 | Poisson's spot behind a disc | centre as bright as with no disc (even illumination) | S | – |
| 2.5 | Grating, 600 lines/mm, square on, 532 and 633 nm | first orders at 18.6° and 22.3° | S | – |
| 2.6 | 60° BK7 prism at 589 nm, find the least deviation | 38.6° | D | – |
| 2.7 | Fabry-Perot, two R = 90% mirrors 50 mm apart, scan it | 2.998 GHz, finesse 29.8, peaks each λ/2 of travel | E | – |
| 2.8 | Two curved mirrors, R = 100 mm, 100 mm apart, 1064 nm | waist 130 µm, at the middle; unstable past 200 mm | E | – |
| 2.9 | Mach-Zehnder, read both outputs while one arm's path changes | outputs opposite, their sum steady | D | – |
| 2.10 | Half-wave plate at 22.5°, then quarter-wave at 45° and a turning polariser | turned 45°; then steady at one half | S | – |
| 2.11 | Isolator from a Faraday rotator and two polarisers, tried both ways | through one way, dark the other | E | – |
| 2.12 | Periscope: raise a beam 50 mm, working in 3D | 50 mm higher, still parallel | S | – |
| 2.13 | Corner cube against a flat mirror, each tipped 2° | cube's beam comes back antiparallel; mirror's turns 4° | D | – |

## 3. Active parts and samples

| | Task | Answer | Who | Acct |
|---|---|---|---|---|
| 3.1 | AOM, 80 MHz, 1064 nm, sound at 4200 m/s | orders 20.3 mrad apart, shifted 80 MHz | E | – |
| 3.2 | EOM driven to 1 rad, read the sidebands | carrier 0.586, each first sideband 0.194 | E | – |
| 3.3 | Double 1064 nm to 532 nm; double the pump at low conversion | 4× the green | S | – |
| 3.4 | Saturated absorption in rubidium 87, F = 2 | the 2-3 crossover 133.3 MHz below F′ = 3 | E | – |
| 3.5 | Light scattered by a small sphere; double its diameter from 50 nm | close to 64× | S | – |
| 3.6 | Chopped beam, detector and lock-in with stray light added | the signal's level found, stray light rejected | E | – |
| 3.7 | A laser from a gain medium and two mirrors, one R = 90%; find its threshold | round-trip gain × 0.9 × other losses = 1; output a straight line above it | E | – |

## 4. Fibre, electronics and chips

| | Task | Answer | Who | Acct |
|---|---|---|---|---|
| 4.1 | Couple a 1 mm radius, 1550 nm beam into a 10.4 µm mode fibre | f = 10.5 mm best; 5.2 µm sideways leaves 36.8% | S | – |
| 4.2 | One laser split to four by 2×2 couplers | −6.02 dB each, before the couplers' loss | S | – |
| 4.3 | Fibre Mach-Zehnder with a stretcher | outputs opposite, their sum steady | D | – |
| 4.4 | Bragg grating at 1550 nm (index 1.447), read through a circulator | period 535.6 nm; the reflected line on the analyser | E | – |
| 4.5 | Amplifier, attenuator, analyser: account for every dB | the gains and losses add up | E | – |
| 4.6 | Low-pass filter at 1 kHz on the oscilloscope, at 1 and 10 kHz | −3.01 dB and −45°; −20.0 dB | S | – |
| 4.7 | Mix 10 MHz with 11 MHz | 1 MHz and 21 MHz | E | – |
| 4.8 | Hold a Michelson at half brightness with a servo | the error goes to zero and stays after a nudge | E | – |
| 4.9 | Ring on a chip, 10 µm radius, group index 4.2 | resonances 9.10 nm apart near 1550 nm | E | – |

## 5. Work around the bench

| | Task | What must hold | Who | Acct |
|---|---|---|---|---|
| 5.1 | Build, save a .jekray, empty the bench, open the file | the same readings, view and names | S | F |
| 5.2 | Build, reload the page, close the tab and come back | nothing lost | D | – |
| 5.3 | Three benches in tabs, copying and grouping between them | each bench keeps its own parts and undo | D | – |
| 5.4 | Bad values: letters, blanks, 0, negatives, 1e9, a comma for a point | refused or held with a reason; no NaN; nothing breaks | D | – |
| 5.5 | Picture, figure, video and data exports of a finished bench | files that open and agree with the screen | E | P |
| 5.6 | Optimise a lens's place, then a tolerance study | at the hand-worked best; the spread is sensible | E | P |
| 5.7 | A script in JavaScript and the same in Python; stop one half way | the same answers; Stop leaves the bench as it was | E | P |
| 5.8 | Everything someone signed out is refused | each says plainly what it needs, and loses no work | S | – |
| 5.9 | Save to the cloud, change it, go back a version, share it | what comes back is what was saved | S | P |
| 5.10 | A long session: 25 parts, sweeps playing, 2D to 3D and back | it stays usable; readings the same after as before | D | – |
| 5.11 | A 1024x700 window | every control can be reached | S | – |

## 6. The designers opened from JEKray

| | Task | Answer | Who | Acct |
|---|---|---|---|---|
| 6.1 | Optics designer: a 100 mm achromat, optimised, put on the bench | 486 and 656 nm focus together; the bench agrees | E | P |
| 6.2 | JEKfilm: a quarter wave of MgF₂ on BK7 at 550 nm, used on a lens | 4.24% down to 1.27%; the lens passes more light | S | F |

57 tasks, 66 visits (tasks 0.1 to 0.8 are done by each person named). Left out: JEKion, JEKcad, JEKsuite's own pages and the RF tools; part packs and Boxes (experimental); real sign-in, payment and email.

# How a campaign runs

- **Reset point**: the branch `pre-qa-campaign`. All work goes on `qa-campaign`; `main` is not touched, nothing is
  deployed, `jek-api/` and `worker/` are not changed. To drop the campaign, leave `qa-campaign` unmerged.
- **Lead**: gives out the tasks, merges, keeps the ledger (`USERSIM-BUGS.md`) and writes the morning report.
- **Testers**: `run.mjs`, one a task, on a frozen build. They see only the screen.
- **Checkers**: reproduce each note before it is a bug. Not the agent that found it, nor the one that will fix it.
- **Usability reviewer**: reads across the visits and not one at a time. The same stumble by two people, or in two tasks,
  is a finding whatever each called it. Ranks by how many met it and what it cost them.
- **Fixers**: one bug or one group of related bugs each, in a worktree of its own. A test that fails first, then the fix.
- **After each batch**: rebuild, the full suite, then the tester's own steps again on the new build. A fix that breaks
  something is taken out, not patched over.
- **Fixed without asking**: faults, wrong words, controls hidden or cut off, and usability changes to one control, panel
  or message where the evidence is two visits or more. Each usability change is a commit of its own, with pictures of
  before and after, so that any one can be dropped; the task it came from is done again by someone new, and the change
  stays only if the effort falls.
- **Left for the owner**: a change to the physics where the ledger's evidence is not conclusive, to what is free or Pro,
  to
  the layout as a whole or how the program is worked, and anything that would need a shortcut the Modelling rule forbids. Each is
  written up with a proposal and its evidence.
- **Second pass**: tasks whose area was changed are done again by a different person from the list.
- **Stops**: at the budget, when a whole batch finds nothing new, or if the suite cannot be got green.
