# JEKray test syllabus

Draft 2, 23 Dec 2026, for the owner to change. **Nothing here runs until the owner says so.**

The question is what JEKray is like to use. Every task is something a person would sit down to do, done with a mouse, a
keyboard and the screen. Four things run through all of it: **changing between the light types, sweeps, every menu
option, and exporting data**. Each has a part of its own, and Part D uses them together on real benches, in the order a
person would.

## The people

| | |
|---|---|
| **N** newcomer | curious, little optics, has seen a post about it |
| **S** student | knows the lectures, has never opened the program, reads the screen |
| **E** expert | has used other optics software, in a hurry, reads nothing |
| **D** ditherer | changes their mind: undoes, redoes, puts things back, checks they went back |

**Everyone works with the mouse** (owner, 23 Dec 2026): no shortcuts and no keys held down, the keyboard only for typing into
boxes. Four tasks are the exception, A6, B3, B4 and F3, as most people never learn a shortcut.

Account: – signed out, F free, P Pro. Window sizes go round 1400×900, 1920×1080 and 1280×720 unless a task names one.

## What every visit records

- **Effort**: actions taken against the fewest that would do; wrong turns, repeated tries, undos.
- **Every stumble when it happens**: what they wanted, where they looked first, what they took a label or icon to mean.
- **Right or wrong**: each number read, against the answer worked out beforehand. The tester is not given the answer.
- **At the end**, 1 to 7 with a reason: easy to start, easy to find things, clear what the program was doing, trust in the
  numbers, would come back. Then the one thing to change and the one thing to keep.

---

## Part A. Arriving

| | Task | What we look for | Who | Acct |
|---|---|---|---|---|
| A1 | "You have heard of JEKray. Find out what it is and make something." | where the first five minutes go; what the welcome card and starting bench do for them | N S E | – |
| A2 | Follow Getting started word for word (its text is handed over) | every step can be done as written, and says where things are | N | – |
| A3 | The three tours, then exercises 1 to 3 | can be finished from their own words; what is left on the bench after | N S | – |
| A4 | Open an example. Say what it does, change one thing, predict what happens | whether someone else's bench can be read | N S | – |
| A5 | Find twelve things, no search box: turn a part, change the colour of the light, read a power, hide the names, see it in 3D, go back a version… | whether things are where people look first | N S E | – |
| A6 | The same twelve with Ctrl+K only | whether the words people type find them | S E | – |

## Part B. Building and handling a bench

| | Task | What must hold | Who | Acct |
|---|---|---|---|---|
| B1 | Laser, lens, screen by dragging alone; find the focus by eye, then by numbers | the part lands where it is dropped; the two agree | N S | – |
| B2 | Line a beam up through two mirrors and two irises, no typed numbers | round handle, guides, snapping, Shift to drag freely | S E | – |
| B3 | Ten parts: box select, Shift-click, arrange, Set them all, copy, duplicate, group, ungroup, spin the group, lock, suppress | each does it to all of them, once; one undo takes one step back | D | – |
| B4 | Everything with the keyboard that can be | each shortcut does what the `?` list says; none fires while typing in a box | E | – |
| B5 | Periscope raising a beam 50 mm, in 3D alone: arrows, rings, view cube, fly | exactly 50 mm up and still parallel; 2D and 3D say the same | S E | – |
| B6 | Two benches in tabs, parts moved and copied between them, one renamed, one closed | each keeps its own parts, view and undo | D | – |
| B7 | Names, colours, notes, arrows, theme and part order, until it looks right for a talk | what is set is kept, on reload and in the export | S | F |
| B8 | Bring in an .stl, a .step and a .zmx | right size and place; the light meets them; a bad file says why | E | F |

## Part C. The light

**Settings › Rays, Gaussian beams, Diffracted field**, as people use them: build, look, switch, compare, switch back.

| | Task | Answer, or what must hold | Who | Acct |
|---|---|---|---|---|
| C1 | One lens focusing a laser. Go round all three light types twice, and say what each shows and when you would use it | after each round every reading is the same as the first time; the names make sense to a newcomer | N S | – |
| C2 | Double slit, 0.25 mm apart, 532 nm, 1 m. Switch between the three | fringes only in the field, 2.128 mm apart; the other two say they cannot show them | S | – |
| C3 | Michelson, reading the detector in each | the same in Gaussian and field; in Rays the detector declines and says why | S E | – |
| C4 | Focus a 1064 nm beam of 1 mm radius with f = 100 mm | rays meet at a point, waist 33.9 µm in the other two; range 3.39 mm | E | – |
| C5 | A round iris the size of the beam's 1/e² radius, then half of it | Gaussian and field pass 86.5%, then 39.3%; rays follow even illumination | E | – |
| C6 | Airy pattern: 633 nm, 1 mm hole, f = 200 mm. Linear, then 30 and 60 dB | first dark ring at 154 µm; the scale says which it is | S | – |
| C7 | Draft, Normal, Fine and Custom accuracy on C6; the field on the processor, the graphics card, whichever is quicker | the reading settles as accuracy goes up; it says what it is doing and how long | E | – |
| C8 | The source itself: wavelength, two and more wavelengths, fan, width, divergence, waist, M², a mode, polarisation, a coherence length, a pulse, a lamp | each changes the light in the way its name says; settings that go together follow | S D | – |
| C9 | Change the light type in the middle of things: straight after a drag, while a sweep plays, in 3D, on another tab; then undo | no stale picture, no lost setting; undo treats it as one step | D | – |

## Part D. Whole jobs, start to finish

Every one of these is: build it from nothing, look at it in **more than one light type**, **sweep** something, read the
answer, **export** the result, close the page and come back to it.

| | The job | Light | Sweep | Export | Answer | Who | Acct |
|---|---|---|---|---|---|---|---|
| D1 | Measure a laser's wavelength with a Michelson | Gaussian, field | a mirror's x, Scan | the scan as CSV | λ/2 = 316.5 nm a fringe | S | F |
| D2 | 4f relay, 100 and 200 mm, for an imaging talk | rays, field | the screen's x, Play | a presentation figure | magnification −2 | S | F |
| D3 | 4× beam expander for a 1064 nm laser | rays, Gaussian | lens spacing, Scan | the beams as Excel | 4×; 5 mm off focuses at 2100 mm | E | P |
| D4 | Fabry-Perot, two R = 90% mirrors 50 mm apart | Gaussian, field | mirror position, Scan | the scan as NumPy | 2.998 GHz, finesse 29.8 | E | P |
| D5 | Grating spectrometer, 600 lines/mm, two colours | rays, field | wavelength, Play | plot PNG and CSV | 18.6° and 22.3° | S | F |
| D6 | Couple a 1550 nm beam into a fibre | Gaussian, field | the fibre sideways, Scan | the scan as MATLAB | best at f = 10.5 mm; 36.8% at 5.2 µm off | E | P |
| D7 | Half-wave, quarter-wave and three polarisers | Gaussian | a polariser's angle, Play then Scan | readouts as CSV | cos² curve; 0.25 with one at 45° | S | F |
| D8 | An isolator, shown working both ways | rays, Gaussian | Faraday angle, Scan | a journal figure | dark one way at 45° | E | F |
| D9 | AOM at 80 MHz, orders apart and beating | Gaussian | drive frequency, Play | a video | 20.3 mrad; 80 MHz | E | F |
| D10 | Double 1064 nm to 532 nm | Gaussian | the pump's power, Scan | the scan as JSON | 4× the green for 2× the pump, at low conversion | S | P |
| D11 | Saturated absorption in rubidium 87 | Gaussian | laser frequency, Scan | plot CSV | 2-3 crossover 133.3 MHz below F′ = 3 | E | F |
| D12 | A laser from a gain medium and two mirrors | Gaussian | the pump, Scan | the scan as Excel | a threshold, then a straight line | E | P |
| D13 | Fibre Mach-Zehnder with a stretcher and two detectors | Gaussian | the stretcher, Scan | readouts as Excel | outputs opposite, their sum steady | S | P |
| D14 | Bragg grating read through a circulator on an analyser | Gaussian | wavelength, Scan | plot PNG and CSV | the line at 1550 nm | E | F |
| D15 | Chopped beam, detector, filter, lock-in, oscilloscope | Gaussian | the filter's corner, Play | scope plot CSV | −3.01 dB and −45° at the corner | S | F |
| D16 | Michelson held at half brightness by a servo | Gaussian | a nudge to one mirror, Play | a GIF | returns to half after the nudge | E | F |
| D17 | Ring on a photonic chip, 10 µm radius | Gaussian | wavelength, Scan | plot CSV | resonances 9.10 nm apart | E | F |
| D18 | Light scattered by a small sphere | rays, field | its diameter, Scan | the scan as CSV | close to 64× for twice the size | E | F |

## Part E. Sweeps

| | Task | What must hold | Who | Acct |
|---|---|---|---|---|
| E1 | "Make the lens slide back and forth and watch the spot." No other help | they find ∿, Play and Pause; they can tell what is moving and how to stop it | N S | – |
| E2 | One sweep, every box in its row: From, To, Tolerance, Steps, waveform, Hz, phase, the slider, ● and × | each does what it says; × leaves the setting where it is | S | – |
| E3 | Two mirrors swept against each other: phases, Zero phases, Play all, Pause all, one paused alone | they keep step; the Bench panel's list and the Sweeps panel agree | E | – |
| E4 | One sweep played in all three light types, the light changed while it plays | the picture belongs to the step on show; readings in step with it | S | – |
| E5 | A sweep of a slow field: the preview, its bars, pausing half way, editing a part meanwhile | it says what is being worked out and that a preview may be wrong; the page stays free; Pause stops at once | E | – |
| E6 | Scan: choose the setting, the part and the reading, 41 then 201 steps, read a value off the curve | the setting is put back; the numbers match the bench set to that value by hand | S | F |
| E7 | Optimise one setting, then three with two goals; stop one half way | reaches the best worked out by hand; Stop leaves something sensible; one undo | E | P |
| E8 | Tolerance: Sensitivity, then Monte Carlo, Gaussian and uniform | the worst setting is the one physics says; the spread is right for the ± given | E | P |
| E9 | Record a sweep as a GIF and as a video | one whole cycle, right speed, plays smoothly | S | F |
| E10 | Sweeps in odd places: angle, wavelength, power, a fibre's length, a filter's corner, a group's spin, a part in another tab, in 3D | each plays and reads right | E | – |
| E11 | Interrupt a playing sweep: delete its part, undo, switch tab, save, reload, open another bench | nothing is lost or left moving; the setting is not saved at a random step | D | – |
| E12 | Bad ranges: From over To, From equal to To, 1 step, 100000 steps, 0 Hz, past what the part allows | refused or held, with a reason | D | – |

## Part F. Every menu option

One visit a menu. For each option the tester first says what they expect from its name, then chooses it, then says what
happened; does it again with nothing selected, then with a part selected; and backs out where it can be backed
out of. (Shortcuts are tried in F3 only.) A greyed option must say why. The checklist at the end is ticked off from the visits' own records.

| | Menu | Who | Acct |
|---|---|---|---|
| F1 | File, with Import and Export | S | F |
| F2 | File again, signed out: every option that needs an account | N | – |
| F3 | Edit, and the right-click menus: a part, several parts, a group, a drawing, empty bench, in 2D and 3D | E | – |
| F4 | View, In 3D and Display… | S | – |
| F5 | Settings: light, field on, accuracy, Bench settings…, Experimental features… | S | F |
| F6 | Tools | E | P |
| F7 | Sweeps, and the four tabs of its panel | S | P |
| F8 | Help, Tours and exercises, and Search commands | N | – |
| F9 | The bar and the rail: every icon, Share, Save, examples, sign in, the palette switcher, every group on the rail | E | – |
| F10 | The bar in a narrow window, where it folds into ⋯ | S | – |

## Part G. Exporting

Every file is opened afterwards by a checker with other software, and its numbers are compared with the screen. The tester says
whether they could tell what they would get before they got it, and find it after.

| | Task | What must hold | Who | Acct |
|---|---|---|---|---|
| G1 | "Get these numbers into a spreadsheet." No other help | which of the several ways they find (plot CSV, Data, Scan) and whether it was the right one | S E | P |
| G2 | Data…: each kind alone (readouts, plots, screen data, beams, sweep results, the bench), as CSV | every number, unit and heading agrees with the panel; kinds the bench lacks are greyed | E | P |
| G3 | Data…: everything, as CSV, JSON, Excel, NumPy and MATLAB | the five hold the same numbers; each opens | E | P |
| G4 | Export after changing the light type; and while a sweep plays or a field is still being worked out | the file is of the bench as shown and says which light; never half finished | D | P |
| G5 | A plot's PNG, CSV and Data; a screen's data; a part's readout tabs | the curve drawn again from the CSV is the curve on the screen | S | F |
| G6 | Picture: whole bench and current view, each as PNG, SVG and PDF; in dark and light; from 3D | what was on the screen, nothing cut off, names readable | S | F |
| G7 | Figure: journal, technical drawing, presentation; each in its sizes and formats | the preview is what comes down; sizes in mm true; dimensions right | E | F |
| G8 | Video and GIF | right length and size; Cancel cancels | S | F |
| G9 | Export with nothing to export, no account, odd names (accents, slashes, a very long one) | a plain reason; a file name that works | D | –, F |
| G10 | An element out as .zmx and back in | the same lens | E | F |

## Part H. Keeping, sharing, coming back

| | Task | What must hold | Who | Acct |
|---|---|---|---|---|
| H1 | Save a .jekray, New bench, open it again | same readings, view, light type, sweeps and names | S | F |
| H2 | Reload, close the tab, come back; Earlier versions | nothing lost; the right version is easy to pick | D | – |
| H3 | Save to the cloud, change it, go back a version, fork it | what comes back is what was saved | S | P |
| H4 | Share a link and open it as someone else; the embed code | they see the bench as it was shared, sweep and light included | S | F |
| H5 | Signed out, try to do everything that needs an account | each says plainly what it needs, and no work is lost | N | – |
| H6 | The same bench open in two windows | a warning before one writes over the other | D | P |

## Part I. Designers and scripts

| | Task | Answer | Who | Acct |
|---|---|---|---|---|
| I1 | A 100 mm achromat in the Optics designer, optimised, used on the bench | 486 and 656 nm focus together; bench and designer agree | E | P |
| I2 | A quarter wave of MgF₂ on BK7 in the Coating designer, used on a lens | 4.24% a face down to 1.27% | S | F |
| I3 | A script in JavaScript, the same in Python, one stopped half way | same answers; Stop leaves the bench as it was | E | P |

## Part J. When it goes wrong

| | Task | What must hold | Who | Acct |
|---|---|---|---|---|
| J1 | The laser deleted, the beam blocked, a mirror turned away: find out why the detector reads nothing | the program gives a clue | N S | – |
| J2 | Letters, blanks, 0, negatives, 1e9, a comma for a point, in every kind of box | refused or held with a reason; never NaN | D | – |
| J3 | Twenty undos and redos across parts, sweeps, light types and tabs | each step is one thing the person did, and comes back exactly | D | – |
| J4 | Forty parts, sweeps playing, 2D to 3D and back, for a long visit | still usable; readings the same at the end | E | – |
| J5 | A 1024×700 window | every control can be reached and read | S | – |

---

# Checklist: every menu option

Each option and the task that must reach it. An option no visit reached is reported as not tested.

| Menu | Options | Task |
|---|---|---|
| File | New bench · Open… · Open an example… · My benches on JEKsuite… · Save as .jekray · Save to cloud · Fork this bench… · Share a link · Bench notes… · Versions kept in this browser… | F1 F2, H1 to H4 |
| File › Import | An element (.zmx)… · An object (.stl, .step)… · An object from my files… | F1, B8 |
| File › Export | Picture of the bench… (whole bench and current view, PNG, SVG, PDF) · Figure… · Video or GIF… · Data… · Element (.zmx) | F1 F2, G1 to G10 |
| Edit | Undo · Redo · Cut · Copy · Paste · Duplicate · Delete · Select all · Rotate 90° anticlockwise · Group · Ungroup · Add a part… | F3, B3 B4 J3 |
| View | Fit view · Zoom to selection · 3D view · Side panel · Parts list and readout | F4 |
| View › In 3D | Names in 3D · True colour field in 3D | F4 |
| View › Display… | theme · Fade weak rays and beams · Larger names · Smaller names · A fixed size on screen · Grid holes on the bench · Parts rail on the bench · How the rays look… | F4, B7 |
| Settings | Rays · Gaussian beams · Diffracted field · The processor · The graphics card · Whichever is quicker · Draft · Normal · Fine · Custom… · Bench settings… · Lay new links square · Experimental features… | F5, Part C |
| Tools | Measure (ruler, angle, clear) · Optics designer… (new, of the selection) · RF designer, new and of the selection · Coating designer… · Scripts… · Part packs and modules… | F6, Part I |
| Sweeps | Play all · Pause all · Zero phases · All sweeps… · Scan… · Optimise… · Tolerance… | F7, Part E |
| Help | Search commands… · Keyboard and mouse shortcuts · About the selected part… · Focus a laser beam · Build a Michelson · Build a periscope in 3D · Exercises… · What's new · Report a bug (not sent) · Using the bench… · Cite JEKray · About JEKray… | F8, A3 A6 |
| Right-click, a part | Duplicate · Copy · Cut · Paste here · Delete · Rotate both ways · Turn round · Group · Ungroup · Make, open and split an assembly · Design as an assembly… · Edit name · Put the name back · Lock in place · Suppress · Move to (tab) · Zoom to selection; a drawing's flips and raising | F3 |
| Right-click, the bench | Paste here · Select all on this tab · Zoom to fit · Measure · Add a note here · Add an arrow here | F3 |
| ⋯ (narrow window) | all of its rows | F10 |

**After the campaign (23 December 2026)**, from what the 103 visits wrote: every option was reached but these, which the
lead then tried by hand with the mouse, and which work: Rotate 90° clockwise, Put the name back, Make an assembly and
Split the assembly from the right-click menu. Not tested: RF designer (new and of the selection), which JEKray hides
unless JEKrf is switched on. The plots' data and a screen's field map and hits, as CSV and Excel, were opened in pandas
and openpyxl.

# How it is run

- **Reset point**: the branch `pre-qa-campaign`. Work goes on `qa-campaign`. `main`, `jek-api/` and `worker/` are not
  touched, and nothing is deployed. To drop it all, leave `qa-campaign` unmerged.
- **Testers** see only the screen, on a copy served on this machine. Nothing reaches the live site or its accounts.
- **Checkers** make each fault happen again before it is a bug. Not the agent that found it, nor the one to fix it.
- **Usability reviewer** reads across the visits: the same stumble by two people, or in two tasks, is a finding whatever
  each called it. Ranked by how many met it and what it cost them.
- **Fixers** take one bug, or a few related ones, each in a copy of its own: a test that fails, then the fix.
- **After each batch**: rebuild, the full suite, then the tester's own steps on the new build. A fix that breaks something
  is taken out.
- **Fixed without asking**: faults, wrong words, controls hidden or cut off, and usability changes to one control, panel or
  message that two visits or more point to. Each usability change is a commit of its own with pictures of before and
  after, tried by someone new, and kept only if the task got easier.
- **Left for the owner, with a proposal**: physics where the evidence is not conclusive, what is free or Pro, the layout as a
  whole, and anything that would need a shortcut the Modelling rule forbids.
- **Not covered**: JEKion, JEKcad, JEKsuite's own pages, designing in JEKrf (its menu entries are), making part packs,
  Boxes, real sign-in, payment and email.
- **Morning report**: what was found, fixed and left; pictures of each usability change; menu options not reached.
