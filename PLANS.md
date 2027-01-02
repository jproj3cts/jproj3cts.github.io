# Plans and work in progress

What is being worked on, what has been decided but not started, and what is known to be wrong. Every session reads this
before starting work and keeps it current (CLAUDE.md, "Working rules"). It is for the people building the site and the
tools: nothing secret, no customer or account details.

How to keep it:
- **Start of work**: add or update the item under *In progress*, with the branch, whose it is and a one-line state.
- **A decision**: write it under *Decided, not started* with what was settled and why, so a later session does not
  argue it again. A decision the owner made carries their name and the date.
- **Landed**: delete the item. The commit, its pull request and the release notes (`news.mjs`) are the record from
  then on; this file is not a changelog.
- **A bug or flaky test found and not fixed**: one line under *Known problems*, with where it shows.
- Keep each item to a few lines. Detail belongs in the branch, the pull request or the docs.

## In progress

- **JEKcad's sketch Offset** (owner's session, branch `claude/zealous-fermi-6eo6wn`; 2 Jan 2027). Rewritten in `offsetEnts` (`core/sketch-tools.js`): chains of lines and arcs, a closed outline outwards for d above 0 (as a circle), copies joined at every corner, the distance held by a `pl` dimension on the first line's copy and a new `offset` constraint on the rest (`core/sketch.js`). Offset asks for the distance in a box beside the segments chosen (or clicked, with none chosen), with a preview. Decided with the owner: the segments are the ones chosen, never the whole outline picked for you; a chain goes out for d above 0 (away from the side it bends round, so a corner is pushed out), a straight line to its left. To do: suites, the owner's go-ahead, then main.
- **The parts bar: sources, splitters and stops, each kind a part of its own** (owner's session, local branch `parts-join`, to `claude/happy-mayer-l3lfbs`; 1 Jan 2027). Built: CW laser and Pulsed laser
  (one type `source`, told apart by `tau`), the LED (`lampShape: 'chip'`, `core/led-chip.js`), the stop as Iris, Pinhole, Slit, Double slit, Multiple slits, Knife edge and Opaque disc (one type `stop`), and
  the bar's Beam splitters, Polarisation, Apertures and Filters and dispersion tabs. Decided by the owner: no panel offers to turn one kind into another, as nobody swaps one laser for the other; each
  has a mount like the real one's. To do: CI green, the owner's look, then main.
- **Guided Labs, pinned by the owner** (1 Jan 2027; Peiyao's, with edits by the owner's session; on main and live, its API deployed). No work under way. To pick up: try a lab saved and
  shared from a real teacher account on the live site (not yet reported), then a trial with lecturers, teacher accounts given by hand (`node scripts/teachers.mjs add <email>`,
  `jek-api/README.md`). To decide: the paid plan for teachers, perhaps above JEKrayPro. Settled: no `.jeklab` file (a second and worse way to hand out a lab than its link), no toolbar
  button or homepage card for now, students need no account and are asked for no name or number, nothing is handed in and there is no class page, the two built-in labs are open to everyone.
- **The Optics designer after its QA campaign, what is left** (owner's session, branch `claude/cool-faraday-2ux2r8`; restore point `pre-qa-optics`, `4ec5558`: never push to it, merge into it or
  delete it). The fixes and the ten changes the owner agreed on 30 Dec 2026 are on main. Open: the smaller questions in `jek/tools/jekray/test/usersim/OPTIC-BUGS.md`, with OD-70 and OD-71. Decided:
  the aperture, the F-number solve and the merit's FNO and NA terms stay paraxial (old files are unchanged); on the bench the image screen follows its design, the sources do not.
- **The 3D look, what is left** (owner, 28 Dec 2026; the owner's QA session, branch `claude/intelligent-brahmagupta-h1s4f4`: main's four failed checks of 29 Dec first,
  then the campaign, sweeps and freezes first (owner, 29 Dec 2026; `test/usersim/sweep-stalls.mjs` plays every example that moves and lists each stall); hand-over in `QA-3D-LOOK.md` on `claude/happy-mayer-l3lfbs`, never to be merged). The look itself is on main, and since 30 Dec 2026 (4ec5558c)
  so is what the QA session made of it: the examples gone through in 3D in both themes, closer gallery pictures, the icons and JEKcad's view cube, the moving
  first visit (`ui/welcome.js`), a set bench size, the Bench settings window taken into the menu, the thin-crystal holder. Timed on the owner's laptop
  (30 Dec 2026, d74d7690): the laser lock opens in 3D in 8.3 to 8.6 s (live 9.2 to 10.5) and turns at 41 to 42 frames a second at Fast straight after (live 42 to 56),
  with one stop of 0.3 to 0.4 s as its light appears. Left: mounts for the radio examples (the stock ones stop short of 100 to 200 mm optics and
  horns; the owner's to decide, the session's advice being to wait until JEKrf goes on sale). Turned down: true reflections in mirrors, wear and scratches, a beam glow, a blurred background, a photo button,
  a calmer side panel, a studio picture export.
- **Partner programme** (owner, 27 Dec 2026; branch `claude/partners`). People with an audience link to JEKray and are paid a share of
  the subscriptions through their link: `jek-api/src/partners.js`, `jek/partners.html`, `jek/partner-terms.html`. Built and tested
  against a stand-in for Stripe. The API was deployed with it off on 27 Dec 2026; `PARTNERS_ON` is "1" from the branch
  `claude/partners-on`. Settled: the owner approves each partner; no cookie, so credit is
  for the visit or an account made in it; partners see totals only; 30% of each
  subscriber's first 12 months; payouts by the owner's own bank transfer, since Stripe Connect charges for each partner each
  month (it is built, as a setting, for when there are many). No discount for followers; the link opens the plans (owner, 27 Dec 2026).
  Each partner posts about JEKray and tags @jeksystems at least once a calendar month, or may be given 30 days' notice (owner, 29 Dec
  2026; Partner Terms 1.1, branch `claude/partner-monthly-post`; the API needs a deploy for the version and the approval email).
  Still the owner's: deploying that
  branch once the pages are published, then one real purchase through a partner's link, refunded.
- **JEKsuite's QA campaign: files and saving** (branch `claude/qa-jeksuite`; the owner's session, 25 Dec 2026). Syllabus agreed
  (`jek/tools/jeksuite/test/usersim/SYLLABUS.md`), simulator built; the 62 visits come first, all fixing after them. Reset point
  `pre-qa-jeksuite`: never push to it, merge into it or delete it. All visits made (76): findings in
  `SUITE-BUGS.md`, summary and the owner's twelve decisions in `REPORT.md`, beside it. The owner said yes to all twelve
  (26 Dec 2026; phones: pictures first). Built and on the branch: the faults confirmed, and decisions 1 to 6 and 8 to 11 (what is
  repaired: the end of `SUITE-BUGS.md`). 12, phones: the owner said yes to the pictures. 7, a tab for each file: after all the rest (below). The owner also asked (26 Dec 2026) for JEKsuite's files to feel more like a
  folder system: a design with pictures to agree first, before the repeat visits. Settled so far (owner, 26 Dec 2026): like Windows Explorer;
  on a computer a click selects and a double-click opens (one tap on a phone). Built and on the branch: Files as folders, JEKsuite's home page and the switcher on its mark in every app. One
  folder window for Save, Make a copy, files read in and Open from Files in every app; a note, with the way back, when a file takes another's place in an app's one tab. Share
  from Files is not possible yet (JEKsuite has no way to make a link). The twelve repeat visits are made (every mark up) and what they still met is repaired (SU-130 to 137), but that the Bin forgets the folder of a file deleted with it, which needs the API. Main is merged in. The pages went to main on 27 Dec 2026 (59ec5285) and the API was deployed the same day, with migrations to 0026. The help page's words on Delete for good are on the branch. Left: a tab for each file, and the Bin remembering the folder of a file deleted with it (needs a migration: a plan to the owner first). Whether migration 0025 is live is not known, and
  the owner is away from the computer they deploy from: every fix must work with the API before and after it (part F is visited on
  both), and the owner deploys the API just before the push to main (owner, 26 Dec 2026).
- **Modulation: one system for slow and fast** (owner, 24 Dec 2026). Sweeps, generators and the parts' own drives become
  one signal into a part, by one clock and one law a part; the method (the bench retraced at each moment, or sidebands)
  follows from the drive's speed against the light's; the views are Live, Slow motion and Steady state. Steps, each to main
  by itself:
  1. Parity tests and one clock: on main (08849561). `test/node/physics-drive-parity.test.mjs` holds where the three agree
     (any one drive on one modulator, 1 Hz to 1 GHz) and, as `todo`, where they do not.
  2. One drive input a part: on main (26c9596d). `applyDrive` is the one law, and the bench is set by it
     (`driveOn`, `engines/elec.js`); slow drives move on Play (owner, 26 Dec 2026), `ui/drives.js`.
     `test/node/physics-drives-bench.test.mjs` holds the bench's light against the electronics'.
  3. A fast drive on a wire makes sidebands: on main (5a0d8850). `core/fastdrive.js` (a part's law over a drive's
     cycle, taken apart), `fastPlan` in `engines/elec.js` (which drives go on the light, by the light's time across the bench);
     mirrors, choppers, horns, noise and servo loops stay with levels. In free space an EOM's own drive runs half a cycle
     from a generator's (a sign, kept: turning it would turn the lock signals of saved benches).
  4. Several drives at once, and one drive with two unrelated frequencies: on main (500f4ad0; done before 3, owner
     26 Dec 2026). `drivesTogether`, `jointLight` in `engines/elec.js`;
     `test/node/physics-drives-together.test.mjs`. Three unrelated frequencies that all interact are refused.
  5. The three views, one switch beside Play for the whole bench (Steady state, Live, Slow motion): on main. `ui/view-switch.js`,
     `ui/drives.js`, `state/clock.js`; the means `engines/steady.js`, a moment's light `engines/travel.js`;
     `test/node/physics-view.test.mjs`. Left: a Particle is solved with each driven part at its average setting, and
     sidebands do not beat at it (docs, Scattering).
  6. Servo loops on the same laws and clock, their solver their own: in progress on `claude/servo-views` (scope agreed, owner,
     27 Dec 2026). The servo's output is an ordinary drive: where its loop ends, its swing, and its answer to the other drives
     (`engines/loop.js` `timeRun`, `seedsOf`); Slow motion plays the run (`lockRun`, `lockNow`). (Sweeps and servo loops still trace the whole bench at
     each step: `engines/drive-reach.js` is for the drives' levels alone.)
- **The reel bug ledger, in batches** (owner, 23 Dec 2026; paused 24 Dec for the modulation work). The first batch and RB-76
  are on main (fc13a9d3, 8eb9612e). Next the rest of the 3D drawing (RB-41/74, 73, 65, 44/60, 57, 64). After it RB-38, 40, 50
  and 70, each with a plan agreed first. The statuses are on `claude/reel-bug-ledger`.

## Decided, not started
- **Build sheet** (owner, 30 Dec 2026; pinned until the company has more physical products). A bench as what it takes to build it: File › Export ›
  Build sheet, a PDF of the table plan (lettered and numbered holes, each post, base and the hole its screw goes in) and the shopping list, also as a
  CSV. Mocked up on the Michelson from what stock holders already keep (`stock.len`, `stock.hold`, `stock.axis`; `BASE_SLOT` in `core/holders.js`): the
  slot reaches a hole 20 to 41 mm from the post, so there is one for any post, but five of its six bases have to turn 5 to 22° to meet theirs.
  Proposed, not settled: a button that turns the bases so, part numbers for mounts and posts alone ("such as"), no prices, downloads for Pro.
- **New parts** (owner, 30 Dec 2026), a part only where the bench cannot already be built from others: a delay stage and a beam expander were turned
  down for that. The balanced photodetector, the pellicle and the beam sampler are on main since 30 Dec 2026 (a
  coated 45:55 pellicle is not offered). An avalanche photodiode (gain, excess noise) is pinned (owner, 30 Dec 2026).
  A waveplate takes a voltage in (a liquid crystal retarder; no part of its own). So are a microlens array and a wavefront sensor. A deformable mirror is pinned (owner, 30 Dec 2026). When it is taken up, in parts, each to main by itself:
  (a) a mirror's face with a shape of its own, met by the rays, the beam and the field alike (which gives any mirror a real one's surface errors);
  (b) actuators that push it, each with an electrical input; (c) the loop, closed on the wavefront sensor. No etalon (owner, 30 Dec 2026).
- **Noise budget** (owner, 30 Dec 2026; wanted). For a detector or a locked cavity, the shot, electronic, laser and
  vibration noise against frequency on one plot, and which of them sets the limit. Its plan to be agreed first.

- **What JEKray's fourth QA campaign, the new parts, smoothness and use, left** (landed 1 Jan 2027, `a87bb0d3`; restore point
  `pre-qa-campaign-4`: never push to it, merge into it or delete it). Report and decisions `jek/tools/jekray/test/usersim/REPORT-4.md`.
  For the Optics designer's own session (its decision 14): a lens added by focal length, an aperture set by a lens's edge, and the
  Conic column on a small screen. Small: the Share window's list has every app's links and does not say whose, so **Embed code** on a
  link made in another app opens JEKray; `GET /v1/me/links` would have to say the app. The last batch has not been timed on the laptop.
- **What JEKray's third QA campaign, modulation and time, left** (landed 28 Dec 2026; reset point `pre-qa-campaign-3`, main at `c0ddb16b`: never push to it,
  merge into it or delete it). Report and decisions `jek/tools/jekray/test/usersim/REPORT-3.md`, each fault in `TIME-BUGS.md` beside it. The owner said yes
  to its decisions 1 to 16, landed on 28 Dec 2026 too (main was at `b8937b25` before them); what they leave is under "What came of them" in the report. 17 (fewer steps offered on a slow sweep) not now; 18 (the Pound-Drever-Hall loop solved twice as fast) later, a piece
  of work of its own. Speed left: 3D's opening, 0.2 to 0.5 s in the graphics process, to be traced on a real computer; `driven-24` in Live at a third of a laptop's speed.
- **The Coating designer (JEKfilm), left from its QA campaign** (landed 28 Dec 2026; reset point `pre-qa-jekfilm`, main at d7c616f5: never push to it,
  merge into it or delete it). For JEKray's QA: `jek/tools/jekfilm/test/usersim/FOR-JEKRAY-QA.md` (FJ-15, a coating put on the wrong face after Flip, first).
  For the API: its list of links to say each link's app, so that an opening through JEKray is counted once (FB-83, 84). A Restore empties Undo (said on
  the page); a `#cloud=` link opened while the service is down has to be opened again; N-BK7 past 10.2 µm is judged by a formula that means nothing
  there (said to be extrapolated). The report: `REPORT.md` beside that file.
- **What the web site's QA left** (landed 27 Dec 2026; reset point `pre-qa-website`: never push to it, merge into it or delete it; findings in
  `.github/site-visits/LEDGER.md`). Order of importance (owner): custom work, products, JEKray; cuts before additions. RF lenses are off the
  site, and their quotes off in JEKray (`QUOTING` in `src/io/order.js`), until there is the expertise. Waiting for facts from the owner: the
  photodetector's bandwidth and noise, a rough price for custom work, a "from" price for universities, more photos and
  the story for the light source's page (`jek/projects/metasenz.html`: who it was for, a measured result), and `work.html` (unlinked, still with "To fill in").
- **What JEKray's second QA campaign left for later** (owner, 24 and 25 Dec 2026; the numbers are the report's, the details in
  `jek/tools/jekray/test/usersim/SPEED-BUGS.md`). 35: a Scan of the field worked out several steps at once (SP-91). 37:
  degenerate cavities' old samples. 40: scan curves kept over a reload. 44: flying with the mouse. 46: the speed misses left
  on a slow laptop, and a laser of hundreds of passes, whose trace still holds the page 3 to 8 s. Full detail always: no
  fix may thin rays, coarsen the field or simplify 3D to gain speed. Settled as no: 17 (the 2D/3D buttons keep moving with
  the panel) and 45 (no line from a part down to the table). Never push to, merge into or delete `pre-qa-campaign-2`.
- **JEKcad, left from its QA campaign** (landed 25 Dec 2026 as 0.13.0; reset point `pre-qa-jekcad`, never push to it): the faults in
  shared code and the known gaps, in `jek/tools/jekcad/test/usersim/REPORT.md`.
- **The PDVA-Si's bandwidth and noise** (owner, 27 Dec 2026; pinned until the photodetector is built and measured). The part is on
  main with ordinary settings for both; the measured figures, one a gain if they differ, then take their place, in the part and on
  its product page.
- **Vapour cell: rate equations over every Zeeman sublevel** (owner, 22 Dec 2026; pinned, not needed now). Replaces each
  hyperfine line saturating on its own (`cellPlan` / `evalPlan` in `core/nlc.js`) for a cell with no field: populations
  of every m sublevel of the ground and excited levels, Clebsch-Gordan strengths, decay by the branching ratios, and
  relaxation as atoms cross the beam (transit), integrated over the atoms' velocities; no coherences. Reason: it puts
  the crossovers at their right heights (optical pumping between hyperfine levels) and keeps Steck's saturation
  intensity for linear light (2.50 mW/cm² on Rb 87 F=2→3), which the validation "Lamb dips and crossovers of
  rubidium 87" checks the dip widths against to 3%. Lumping the sublevels was rejected: it moves that intensity to about
  4.2 mW/cm² and fails the check. Beams must share a polarisation axis (parallel linear, or circular along the cell);
  crossed linear needs coherences (the density matrix, later) and keeps today's model, the readout saying so. Cost:
  tables over the beams' intensities, worked out in the worker.
- **Overhauls 4 and 5** (owner, noted after overhauls 1 and 2):
  - 4: a source's kind chosen first, its settings following. The CW laser, Pulsed laser, LED and Lamp are parts of their own (branch `sources-split`); what is left is the ray fan, still a CW laser's setting.
  - 5: saving and keeping routes.
  Each needs its own plan agreed with the owner before building.

### After the QA campaign (owner, 23 Dec 2026)
From its ledger (`USERSIM-BUGS.md`, the US numbers). Its reset point is the branch `pre-qa-campaign`: never push to it,
merge into it or delete it. Next: real users on the same tasks, then perhaps a second campaign.
- Broadband light traced in several colours (US-135): in the docs' Assumptions now.
- Prisms, gratings, corner cubes and lenses at steep angles in Gaussian beams (US-198), one at a time; the docs say it now.
- A plan for the field's own readouts (US-54, overhaul 3), for the owner to agree before it is built.
- Left as they are: US-91, 171, 172, 223, 248.

### A tab for each cloud file (owner asked, 26 Dec 2026; not built)
The owner's decision, 26 Dec 2026: to be built after the rest of JEKsuite's campaign, as a piece of its own with its own testing. Until then a file that takes another's place in the
one tab says so, with the way back.
Done first: each cloud document's unsent changes are kept under its own id. The tabs themselves wait on two things that put work at
risk or send people to the wrong tab. A page opened for one file starts from the browser's one autosave, which may be a file still open
and unsaved in another tab, and sends that file's changes as it leaves it. The hand-overs (`#take`, `#place-optic`, `#place-rfd`, `#design`, and a
coating put on a face) and JEKsuite's Open find an app by its one tab name (`jekray`, `jekfilm`…), so with a name for each file they
would open a new tab beside the bench they are meant for.

- **A laser lock's first minute** (JEKray QA, 29 Dec 2026; profiled again 31 Dec): the servo's loop of the `pdh-lock` example
  takes some 30 s before its light moves on a four-core machine (longer on a slower one), with its progress said and nothing
  frozen. All of it is one worker's: 22 levels of the drives traced and read with the loop open (`opticalAt`,
  `engines/elec.js`, some 10 s), about as many again with it closed (`makeMap`, `engines/loop.js`, some 8 s), each a whole
  trace and its field one after another, then the run in time. No repeated work of any size is left to take out (31 Dec:
  the matrices of the parts met kept, the field's key written more directly, together 5%, every example's trace and key the
  same to the last figure).   Tried 31 Dec 2026, not kept: the closed loop's levels shared over helper workers, the same numbers to the last digit, took the
  `green-pdh-lock` example from 25.3 to 24.0 s on four cores (the helpers start late and compete with the page's own field, and
  much of the wait is the run in time). Seen then: after the loop's answer, that example's light averaged over a cycle (`steady`)
  runs on for some 50 s in one worker. Whether that can be shared has not been looked at.

## Later (agreed as the proper model, not scheduled)
- **Coherent ray sums in Rays.** Rays carry no phase today, so in Rays a detector reached by one laser's light by two
  paths refuses its reading. The proper model: each ray carries an amplitude and its optical path, added as fields.
- **Mixing of unrelated tones in the electronics.** Two tones with no common period (1 kHz and 1.1 kHz) through a
  nonlinear block make no mixing products: the electronics work period by period. Needs a solve in time (the servo
  branch's time solve may be the base). Named in the electronics docs' limits.
- **The vapour cell's density matrix.** After the sublevel rate equations above: coherences, so crossed linear pump and
  probe, EIT and a cell in a magnetic field with optical pumping.

## Known problems

- **The bench's optimiser in a narrow valley** (two settings that must move together, as a lens's place and its radius): it can close up part way along and say it settled there, or run out of traces before the
  end (31 Dec 2026, NB-49). Two replacements tried and dropped: a step along the least-curved direction with half the traces came out worse on two test benches over 12 seeds, and fresh
  simplexes laid along the way of the last changed nothing.
- **"Custom accuracy opens at its top, and says inside itself…"** failed once on GitHub (31 Dec 2026, `bar: 0`): the progress bar was not seen in 15 s though the field asked for takes seconds. Two
  runs of its group on a loaded machine passed. Cause not found.
- **"A part dragged while sweeps play on a bench slow to trace"** (Smoothness) can still fail on a loaded machine: the worker makes fewer than the 3 traces the check asks for in the 2.5 s of the
  drag (0.5 to 2.5), the readings right. Not found yet: 24 runs with the worker's jobs timed did not show it. (Its other way, readings a last digit off a full trace's, is mended: an opening's share was
  kept for every part met alike but worked out from where the first of them stood, so the page and the worker, which trace in orders of their own, kept different last digits.)
- **Hand test 10, Ctrl+O** (`test/optic-hand.mjs`, run on GitHub too) can fail now and then: of 240 presses the page stopped the browser's own Open and clicked its file box every time, and headless Chromium
  gave Playwright no file chooser for 4 (30 Dec 2026). Not seen, nor looked for, in a browser with a window.
- **The 2D field on the graphics card**, on for everyone since 30 Dec 2026, has been tried on a software renderer alone since it was given its checks
  (`engines/field-card.js`): to be tried on a real card.
- The browser check 'A polarisation sweep of a Mie particle: two solves…' passes with its group and fails on its own (`kept` 5 of 8 steps): it leans on what the checks
  before it left worked out (30 Dec 2026).
- The levitated trap's sweep takes well over a minute to start on a four-core machine (29 Dec 2026): its field's 24 steps are done in 44 s, then its particles' scattering is
  solved a step at a time on one worker (`SCW` in `ui/scatter.js`), which builds a step's answer from the ones before it. More workers would each need a share of steps that lie together.
- JEKray's browser check 'A field left before it is done is let go…' failed three times on GitHub, three ways (899f24e0: the box “This field will take about…” not up within its fifth look;
  d02bd997, 29 Dec 2026: the light's buttons were not on the framed page, which are made at the bench's first drawing). Opened 200 times here on crowded machines, the page
  always drew. (58fadf98, 29 Dec 2026: its last part alone, the field worker still on something 0.6 s after a quick field's grid was put to 1024 points and back. It would not fail
  here, alone or on a loaded processor; the check now says which job was left and for how much longer.) (7b4cbdd0, 29 Dec 2026: the same in 'A double click on a button that opens and shuts…'; the check's error now says what the page had got to.) The heavy group 'The 2D field on the graphics card' runs beside it there: whether that keeps the frame from drawing is still to be tried.
- The same check, 29 Dec 2026 (448f3dd7): the field worker was still on the field half a second after it was left, and on nothing a moment later. It hears a cancel between two beam segments, and one on 1024 points takes that long on a slow machine. The limit is left as it is.
- jek-api's `links.test.js`, 'a paid seat in a team makes links too…', ran out of vitest's 5 s once on CI (73aa5cb9, 30 Dec 2026), the other 350 passing; nothing in `jek-api/` had changed. Seen once.
- The mounts' plain shapes, timed again on the laptop (99a91868, 29 Dec 2026): the Michelson 2.5 s (live 4.3), the laser lock 4.1 s (live 14.5). Play straight after opening the laser lock showed more pictures on the live page (2.1 a second, ours 0.3): its lock is solved at the same moment on both, so what changes there looks to be its mounts still coming in. Not timed again since.
- JEKray's browser check 'A change of theme shows its colours…' failed once on main (d9a7edbb, run 52428859407): the page it opens in a frame had no Add button after up to 30 s. Not
  met again on crowded machines here; it now says what it found, so the next failure gives the reason.
- **The green cavity lock example on its mounts** (29 Dec 2026) solves its lock in 42 s headless, 20 s bare: on 15 stock holders, its parts spaced so that none run into each other. The crystal's
  platform, skimmed by the light, had made it 187 s (now a pad, `PAD_CLEAR` in `core/holders.js`). Where the other 20 s go is still to be found.
- JEKray's browser check 'A sweep that cannot be played at its Hz says the rate it manages…' failed once on a merge of the third QA campaign (28 Dec 2026, run
  52203651033) and passed on the re-run and eight times alone. Again at 5c423fbe and 9150b2b9 the same day, in two of seven runs, never on another machine; the runner's log now
  keeps what a failed check says of itself, so the next failure gives its reason (`sweep pace`). It waits 6 s for words that need 1.5 s of made-up frames, which a very busy machine may not draw.
- JEKray's browser check 'A photodiode’s Roll view while a sweep plays…' failed once on main (25 Dec 2026, run 51820420615, first try) and passed on the re-run. It may read the plot after only four of the sweep's eight steps on a slow machine: not proved. Again on `claude/qa-jeksuite` at 59ec5285 (27 Dec 2026), where main's own run of the same commit passed. And on `claude/cool-faraday-2ux2r8` at b7461e07 (30 Dec 2026), locally: 3 of 8 steps shown in the 6 s it allows; CI and three runs alone passed.
- JEKray's own merge dialog (`io/cloud.js`) still counts by `m.taken`, and says Fork; JEKsuite counts what it lists (`mergeCount`) and says Make a copy.
- JEKsuite's Upload (`ui/home.js`) makes its file input held by nothing, as JEKcad's was (CB-246): now and then its window may not open.
- A script that puts another bench in place of the one on the page leaves the old bench's name in the box at the top (`adoptBench`, `ui/tabs.js`), until an Undo and Redo.
- A bench with cubes traces more slowly in Gaussian beams since the light is shared between faces (US-305): split-laser about 14 to 46 ms a trace, whole-experiment 14 to 56 ms. A mask behind another cut takes 25 to 40 ms (`litShare`'s lattice, `engines/beam-cut.js`).
- Hikari J-LASF09's published table has 0.43 and 0.39 in 10 mm at 900 and 1000 nm between neighbours of 0.983 and 0.996, probably a misprint; kept as published.
- The browser check “What a sweep keeps for its steps…” failed twice on GitHub (run 51302212392, and at fc13a9d3) and passed when run again. The second time its log showed no kept step wrong, only not every step kept yet; it now waits for them. If it fails again a step is never kept.
- A mirror's own light inside a lasing cavity takes about 13 s a reading: each of some 700 passes is evaluated at every point of the face.
- “Fringe visibility” and “Interference vs incoherent” inside a cavity are not checked since its passes are weighted (US-251).
- A cylindrical lens whose faces cross before its rim still counts light past the crossing as in its glass (a round one ends there since 30 Dec 2026).
- In the diffracted field a cylindrical lens rolled by 10 to 45° loses up to 0.4% of the light, up to 2% of a higher-order mode: its steep phase read between samples.
- A beam sent into a curved cavity off its axis takes about 12 s to read in the diffracted field (headless).
- **The gallery check cannot fail in the suites' own runs**: "The examples gallery lists every example file" reads the
  demos folder's listing, which `test/run.mjs`'s server does not give. Served by one that does, it names
  `whole-experiment`, which has no card in the gallery (nor a picture). Either give it a card or say in the check why not.
- **JEKray's reel bug ledger** is `REEL-BUGS.md` on the branch `claude/reel-bug-ledger`: left alone until the owner
  says to work on it (CLAUDE.md).
- **API tests over their 5 s on a slow CI machine** (28 Dec 2026): `links.test.js` twice, `isolation.test.js` once (main, 9150b2b9), each under 1 s as a rule; they pass
  when run again.
- **A pile of parts with two beam splitters in it freezes the page** (found 30 Dec 2026): about forty parts standing on each other, a cube or a plate splitter twice among them, have light going to and fro
  between the two until the trace's own limit (26,000 stretches of beam): 19 s with a cube and a plate, over a minute with two cubes, most of it in `hardShare` and `regionAt` (`engines/beam-cut.js`).
  Laid out as a bench is, neither takes a tenth of a second. Not looked into: keeping a cut beam's shares as an uncut one's are (`regionShares`), or tracing in the page's worker when an added part makes it long.
- **Flaky browser checks** (passed on rerun, never reproduced locally):
  - "A part dragged in the diffracted field: the field stays drawn and follows…" (Smoothness; found locally, 31 Dec 2026, on a busy machine): it wants two fresh fields within 15 s of dragging
    and saw one. Alone it failed once in two runs on main (b8d17ac1) and passed on the next, so a slow machine most likely; not mended.
  - "A sweep's row says the rate its field plays at when each step holds the clock…" and "On a short bench the scattering's bar stands clear of the low-resolution preview's box" (GitHub, 30 Dec 2026, in one run):
    the second's page drew no frame in 2 s, so most likely a starved machine; not proved.
  - "While the optimiser, a sensitivity run or the trials work…" (GitHub, 27 Dec 2026): it looks at work while it goes on, and a quick machine may be done too
    soon. Not proved: it now logs what it saw. ("The bench’s bar counts a heavy field’s beam segments…" was that, proved by its log on 29 Dec 2026 and mended; again the same evening, as its second try had a finer grid, which a sweep's 128-point preview does not feel: it adds lenses now.)
  - "Going to 3D and back while a sweep’s field renders keeps the steps finished for each view" (Sweep store): once in a full
    local run, 27 Dec 2026; passed alone, in its group and on GitHub.
  - On `claude/qa-jekcad`, which does not change JEKray, its CI browser suite failed on one check, a different one each time (24 Dec 2026):
    "3D turned on as the field arrives keeps the workers" (7c9d88b) and "F fits the 2D bench; …" (393058c).
  - 'A rendered sweep plays with a screen open' failed once on CI (437da450, 23 Dec 2026), passed five times here, twice on one
    core; it now logs at which stage a screen's field was worked out on the spot.
  - The same check on 29 Dec 2026 (its limit now 300 ms): 438, 419 and 307 ms at 98014a2a, 07150cb8 and 86cd8808, 207 and 210 at 2070cecc and d02bd997, with nothing built again or
    traced in any of them. Its orbit is a fixed number of frames, and 43 to 46 steps of the sweep went by in the slow three against 27 and 29. The slow three had 72 geometries and 33
    textures in the scene, the quick two 70 and 32: not the graphics setting (Fine is far slower still on such a machine), nor a slow page (70 here at any speed). The check now lists the scene.
    Settled that day from eight runs' logs: the machine. All of part 2 took 438 to 507 s in the runs where the worst was 173 to 210 ms, and 569 to 785 s where it was 307 to 438. At c55726bc (307 ms)
    the scene, the scenes beside it and the size drawn were the same as a quick run's, so the two geometries more are not drawn. The limit is in milliseconds, on a processor standing in for a
    graphics card. The owner's decision (29 Dec 2026): the worst is held against the same machine
    turning the same view with nothing playing (twice that, or 300 ms if more); what is built again stays counted exactly.
  - "Orbiting the 3D view while a rod's tilt sweep plays…" (Smoothness), two ways: a long task over its 200 ms limit
    on a loaded CI runner (227 ms on main 7c67b9fa, 204 ms on the servo branch), and one GPU geometry more after the
    counted orbit than before it (`gpu: [0,0,1]`). The orbit now goes round one closed loop, the warm-up and the counted
    orbit alike (so not a view the warm-up missed), and it still failed once that way: the geometries' count goes down
    as well as up between runs (64, 65), so something is likely freed and made again during the orbit. Next: log each
    geometry made and freed, on CI. The log names the five longest tasks and when they began.
    (23 Dec 2026: the warm-up now goes round until an orbit adds nothing, and the limit is 300 ms: with nothing built again,
    CI's software-drawn orbit still had tasks of 211 to 225 ms.)
  - "Dragging a part, typing a value and playing a sweep keep the page free" (Smoothness): a drag's press did not land
    (`moved: false`), seen on `claude/accuracy` and `claude/servo-loop`, and on `qa-campaign` (run 51348986081; passed here, its longest task 53 ms).
    And a second way: Michelson's sweep held the page for 220 ms against its 200 (30 Dec 2026, run 52807691259, first try; the re-run passed). Timed six times each on one
    machine, the longest task was up to 195 ms on that build, 190 on main (37c0a6fb) and 180 on the branch before the merge: the first moment of play is always near the limit.
    (31 Dec 2026: the mounts' shadows are no longer worked out in the click, which was most of that moment.)
  - "3D turned on as the field arrives keeps the workers; a screen's face pattern…" (Sweep store) failed once on CI (branch run
    51678351941, 24 Dec 2026: `built:2`, 7 scene updates in 49 frames); the same commit passed on main's run. Likely, not proved: a
    slow runner has not drawn every step's light when the count starts, as `quiet()` waits for traces to stop, not for the light.
  - JEKsuite's "Reading and pressing, dark: ran to its end" (`getComputedStyle` of nothing) and "Emptying the bin: ran to its end"
    (5 s wait) failed together on main's run 52178062385 (27 Dec 2026). The same tree passed on both runs before the merge, and twice here.
  - JEKcad's "A dimension typed on the model that grows the part past the view's edge" failed once in the same run, its double-click
    letting go of the feature. Four runs here passed. Likely the view fitted again just after the label was found; the check now
    waits for the labels to stand still.
  - "A held sweep keeps the bench at its true shape when the bench changes size" (Fibre extras): once in a full run.

## Ideas, undecided

- **More housings like the lasers'** (`core/laser-housing.js`): one for the AOM, and a butterfly package for a source.
