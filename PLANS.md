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

- **The `shared/` restructure** (Qiongyuan). Branch `shared-restructure`, moving shared modules to `jek/tools/shared/`.
  Restore point `pre-shared-restructure` (see CLAUDE.md). Waiting on Qiongyuan before deciding how it lands.

- **The user simulator** (owner, 23 Dec 2026). Branch `claude/intelligent-brahmagupta-h1s4f4`, `jek/tools/jekray/test/usersim/`
  (`README.md` there): a Claude with only a mouse, a keyboard and the screen builds a bench from nothing, and what goes
  wrong is reproduced and kept in the ledger `USERSIM-BUGS.md` beside it. First visit made (a Michelson: US-1 to US-7). Next: three to
  five visits started by hand; scheduled daily only if most of what they find is real.
- **The QA campaign** (owner, 23 Dec 2026). Branch `qa-campaign`: some 90 simulated visits, 274 entries in the ledger
  `usersim/USERSIM-BUGS.md`, each reproduced before it was logged; most fixed there, for the owner to review before
  anything goes to main. Tasks and rules in `usersim/SYLLABUS.md`. Entries whose Status says so wait on the owner, each
  with a proposal. It contains main as of `fed990af`. Reset point: the branch `pre-qa-campaign`; never push to it, merge
  into it or delete it.
  - Left out on purpose: `jek-api/`. The ledger has proposals for it under US-199 on (keep a replaced version on the
    server, a lease for each tab, the name written on fork and rename, the picture on restore).

## Decided, not started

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
- **Overhauls 3 to 5** (owner, noted after overhauls 1 and 2):
  - 3: a screen's readout tabs follow the bench's light model.
  - 4: a source's kind chosen first (laser beam, ray fan, lamp or LED), its settings following.
  - 5: saving and keeping routes.
  Each needs its own plan agreed with the owner before building.

### QA campaign: the owner's decisions (23 Dec 2026)
Asked one by one from the ledger (`USERSIM-BUGS.md`, the US numbers). All of it goes in one release with the campaign's
fixes, on `qa-campaign`; nothing goes live before the owner's review, the Fork fix included. An item is deleted here when it is built.

**Saving and the page**
- Save in the bar (US-206): with JEKrayPro it saves to the cloud (a name asked the first time), the download in File; everyone else gets the file.
- "Leave site?" (US-23) only when the autosave has failed or is behind the last edit.
- The account note (US-8, US-274): after about 10 edits or 5 minutes, at a quiet moment, in a corner.
- Share (US-100): opens with the links there are and a "Make a link" button; none is made on opening.
- The Pro prompt says a free account is not enough (US-139).
- API (US-199 on), in this release, deployed by the owner: the replaced version kept by the server, a lease a tab with the bench's name, the name written on fork and rename, the picture on restore.

**Bench and panels**
- A switch Rays | Gaussian beams | Diffracted field beside 2D / 3D, small on narrow windows (US-83).
- A part dropped on a beam turns to it: screens, detectors and lenses square, mirrors at 45° (US-111).
- A name the program gave follows its value; a typed one never changes (US-26).
- Snap follows the zoom (1, 0.1, 0.01 mm) and never moves a part against the drag (US-112).
- F fits the 2D view (US-294); names can be hidden (US-20); a beam's radius and waist on hover in Gaussian beams (US-244); parts that overlap are said so (US-187).
- The first click in a number selects it (US-264); one ticked item in View for the panels (US-107); the rows that followed are highlighted (US-90).
- Add: a diverging lens and negative focal lengths (US-143), a half-wave plate (US-196), a fibre by its mode field diameter (US-132). The two "Fibre tip" and "Collimator" keep their names.
- "Use on a bench" (US-263): where its place is taken, the nearest clear space (the owner's own answer, not a new tab).

**Sweeps and video**
- The video window starts at the sweep's rate (US-191); Sensitivity and Monte Carlo stay in view, a sweep's row names its bench tab (US-196); Stop asks whether to keep the clip or discard it. Not: scanning in a measure's own light (US-81).

**Designers**
- Start from a cemented doublet (US-261); a free way to put a coating on its face (US-265); ENPD from the design (US-182); a cemented lens's STL as a body a glass; a radius too small for its diameter refused everywhere it can be set (US-31). No upper limits on lengths or sizes (US-32).

**Physics**
- Less than 1% of a Gaussian beam on a lens or mirror: the figures stay, the part says that most of the beam misses it (US-53).
- "Width (1/e²)", 4 × RMS, in Gaussian light in place of Full width, in Scan, Optimise and the export too (US-55).
- An opaque solid cuts the beam along its depth (US-219). A Faraday rotator has a housing, its outer diameter a setting (US-231).
- An evenly lit aperture's share stays a count of rays and says so (US-230).
- Glass absorbs by the makers' transmission tables; outside them no value, and said so (US-61).
- A screen's back stops light too, and says light reaches it (US-127).
- The beam's shading follows its power more (US-92); after an iris it is drawn as now (US-96).
- A filter's gain and phase from its input (US-241); s and p of one source one pulse (US-136); a dark bench says where the light ends (US-120). The power floor stays 0.1% (US-233).

**After the release**
- Broadband light traced in several colours (US-135): in the docs' Assumptions now.
- Prisms, gratings, corner cubes and lenses at steep angles in Gaussian beams (US-198), one at a time; the docs say it now.
- A plan for the field's own readouts (US-54, overhaul 3), for the owner to agree before it is built.
- Left as they are: US-91, 171, 172, 223, 248.

## Later (agreed as the proper model, not scheduled)

- **Coherent ray sums in Rays.** Rays carry no phase today, so in Rays a detector reached by one laser's light by two
  paths refuses its reading. The proper model: each ray carries an amplitude and its optical path, added as fields.
- **Mixing of unrelated tones in the electronics.** Two tones with no common period (1 kHz and 1.1 kHz) through a
  nonlinear block make no mixing products: the electronics work period by period. Needs a solve in time (the servo
  branch's time solve may be the base). Named in the electronics docs' limits.
- **The vapour cell's density matrix.** After the sublevel rate equations above: coherences, so crossed linear pump and
  probe, EIT and a cell in a magnetic field with optical pumping.

## Known problems

- The browser check “What a sweep keeps for its steps…” failed once on GitHub (run 51302212392, at 52452181) and passed in the next run and here; the cause is not known. It now logs what differed when it fails (“sweep store: audit”).
- The diffracted field is wrong for a beam sent in off a curved cavity's axis (0.807 in one case where the exact answer, and Gaussian beams, give 0.386).
- Gaussian beams that interfere after different curved optics, with no cavity, lack the Gouy phase between them.
- A mirror's own light inside a lasing cavity takes about 13 s a reading: each of some 700 passes is evaluated at every point of the face.
- “Fringe visibility” and “Interference vs incoherent” inside a cavity are not checked since its passes are weighted (US-251).
- **The gallery check cannot fail in the suites' own runs**: "The examples gallery lists every example file" reads the
  demos folder's listing, which `test/run.mjs`'s server does not give. Served by one that does, it names
  `whole-experiment`, which has no card in the gallery (nor a picture). Either give it a card or say in the check why not.
- **Gaussian mode's fibre coupling efficiency behind an aperture**: the light "arriving" is counted before the cut, so
  a fibre behind an iris reads, for example, 54% where the diffracted field reads 75% of what actually arrives. The
  power into the fibre agrees; only the percentage is off.
- **The diffracted field against the Gaussian beams on two benches**: on the gain-sheet and solid-shadow benches a
  detector read from the field is about 1% off the Gaussian figure (before the single light model too; those tests
  run with Gaussian beams). A steering-mirror drive bench reads 1.7% below the ray trace in the field. Both look like
  the field engine's own accuracy; not looked into further.
- **JEKray's reel bug ledger** is `REEL-BUGS.md` on the branch `claude/reel-bug-ledger`: left alone until the owner
  says to work on it (CLAUDE.md).
- **Flaky browser checks** (passed on rerun, never reproduced locally):
  - 'A rendered sweep plays with a screen open' failed once on CI (437da450, 23 Dec 2026), passed five times here, twice on one
    core; it now logs at which stage a screen's field was worked out on the spot.
  - "Orbiting the 3D view while a rod's tilt sweep plays…" (Smoothness), two ways: a long task over its 200 ms limit
    on a loaded CI runner (227 ms on main 7c67b9fa, 204 ms on the servo branch), and one GPU geometry more after the
    counted orbit than before it (`gpu: [0,0,1]`). The orbit now goes round one closed loop, the warm-up and the counted
    orbit alike (so not a view the warm-up missed), and it still failed once that way: the geometries' count goes down
    as well as up between runs (64, 65), so something is likely freed and made again during the orbit. Next: log each
    geometry made and freed, on CI. The log names the five longest tasks and when they began.
    (23 Dec 2026: the warm-up now goes round until an orbit adds nothing, and the limit is 300 ms: with nothing built again,
    CI's software-drawn orbit still had tasks of 211 to 225 ms.)
  - "Dragging a part, typing a value and playing a sweep keep the page free" (Smoothness): a drag's press did not land
    (`moved: false`), seen on `claude/accuracy` and `claude/servo-loop`.
  - "A held sweep keeps the bench at its true shape when the bench changes size" (Fibre extras): once in a full run.

## Ideas, undecided

(none written down yet)
