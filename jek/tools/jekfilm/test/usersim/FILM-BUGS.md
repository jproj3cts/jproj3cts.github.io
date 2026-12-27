# The Coating designer's bug ledger

What was met (`SYLLABUS.md`). A **note** is what one visit said, not yet reproduced; a **bug** has been made to happen again by someone who
did not find it. JEKray's own faults are in `FOR-JEKRAY-QA.md`. Kinds: **number** (fixed as soon as confirmed), **lost**, **use**, **slow**.

## Found while scoping, on the page or its modules at d7c616f5 (27 Dec 2026)

- **FB-1** number. T is wrong when the incident medium's index is above the substrate's (light leaving glass): `surfaceT` (`shared/core/film-make.js`) asks
  `faceAmps`, which turns the layers round for light from the glass side, while R takes them as listed. n₀ 1.52, substrate 1, 1.38 100 nm
  then 2.10 65 nm, 550 nm: R 31.1%, T 95.7%. Absorbed, T mean/min in Make it, the yield, the note and the PDF follow it. Right: T 68.9%.
- **FB-2** number. The PDF's second page runs off the paper: with 40 layers the plots are cut off; the 21-layer mirror example with a tolerance run
  prints its yield over the footer (`shared/io/film-pages.js`, always two pages).
- **FB-3** number. The tolerance table's "90th percentile" (page, PDF, docs: "the run nine in ten do better than") is the best tenth for a quantity that
  should be high: a mirror's R mean. "R max" says nothing of a mirror either (its R min does).
- **FB-4** slow. Optimise holds the page: 3.2 s at 40 layers square on, about 6.6 s at 41 judged to 45°; a needle round 2.4 s. No way to stop.
- **FB-5** number. Limits are written with rounding noise: the V-coat example's R mean limit is 0.0024999999999999996 (`up`, `film-make.js`).
- **FB-6** number (agreed with the owner to change). The substrate's index is its value at λ₀ across the whole band. Bare N-SF11, 400–700 nm: R mean
  8.034%, with its index at each wavelength 8.113%; up to 0.79 points out at one wavelength. MgF2 on N-BK7, 450–650: 1.359 and 1.357%.
- **FB-7** use. A number typed with a comma (`183,5`) is thrown away without a word; -20 nm becomes 0.01 unsaid.
- **FB-8** use. The docs and the README disagree with the page on what needs Pro: tolerancing and Export data (docs: a free account, further down Pro), making
  a share link (docs: Pro; the page: a free account has three), the .coat file (README: Pro).
- **FB-9** use. "Export data…" carries no badge in the File menu though every format in it is Pro.
- **FB-10** use. The unit "% in 10 mm" stands on four lines in the Design table at 1366 wide.

Checked by another agent, 27 Dec 2026: FB-1, 2, 3, 5, 6 and 7 **reproduced** on the page (Chromium) or through its modules. More on them:
FB-1 makes a T limit no coating can meet and calls it met. FB-2: the footer is reached at 28 layers, 21 with a tolerance run; the paper's end at 31
and 24. FB-5: the V-coat's figure shows in Node only; in Chromium a bare N-BK7 gives R max ≤ 5.6000000000000005, in the box, the PDF and the note.
FB-7: `183.5 nm` and `1 000` go too; λ₀ -5 becomes 100, an angle of 95 becomes 89, σ -1 becomes 0. Met on the way, reproduced:

- **FB-11** number. A default limit can be over 100%: a silver stack gets "R mean ≤ 110" (`up`).
- **FB-12** number. The PDF's reflectance plot draws the T limits as if they were R's: the V-coat's plot runs 0 to 100% with a dashed line at 99.4 and
  its curve flat on the axis.
- **FB-13** number. Emptying a limit's box in Make it sets the limit to 0 rather than back to the design's.
- **FB-14** number. The help says a coating "behaves the same on a JEKray bench": with FB-6 that is not exact, as the bench takes the glass's index at each wavelength.

## Notes from visits, to be reproduced

Pilot, 27 Dec 2026, at d7c616f5: A2P B1S B10E E1E. FB-1 met by B10E (at 38° p: R + T = 110%, Absorbed 0), FB-6 by A2P and B1S, FB-9 by A2P, FB-10 by B1S,
FB-12 and FB-13 by E1E, all unprompted. Every R read agrees with `judge.py`.
- **FB-15** lost. Opened or reloaded on Make it, the page's right side is blank until another tab is clicked and Make it again: the coating looks lost. (A2P,
  twice in two; likely `setFilm` draws in `boot.js` before `wireMake` has put the cards in.)
- **FB-16** use. λ₀ changed leaves the layers' nm as they were, so a quarter wave no longer is one (a V-coat fell to 0.517 QWOT and R rose to 6.5%), and nothing near the
  figures says so. (B1S, E1E)
- **FB-17** use. The V-coat preset's second layer is "Mid index (1.70)", which no coater can load; not at zero either (0.052% at 1064 nm). (A2P, E1E)
- **FB-18** use, perhaps number. The films' indices are one constant each at every wavelength (SiO2 1.46 beside a silica substrate of 1.4496 at 1064 nm), said nowhere on the
  page; the PDF heads them "n at 1064 nm". (A2P, E1E) The constants themselves: a decision for the owner.
- **FB-19** use. A limit cannot be left out, and the automatic R mean limit (0.004%) goes to the coater as if asked for. (E1E)
- **FB-20** use. No T min for an anti-reflection coating, only T mean. (E1E)
- **FB-21** use. No limit at λ₀ itself: a laser-line coating is accepted on the band's mean and largest only. (A2P)
- **FB-22** use. The PDF: "rho(lambda) <= " where the page has ρ(λ) ≤; 7.74e-3 beside 0.2; T mean 100.00 where it is 99.997; the drawing note is "to ISO 9211" with MIL-C-48497A under it;
  no word on how T is checked; "n = 1", not air; nothing of which surfaces, or whether the layers bind the coater. (E1E)
- **FB-23** use. "Substrate absorbs at λ₀: not held" is not understood. (A2P)
- **FB-24** use. "In this browser" does not say that the work is kept, and has no tip. (A2P; JEKsuite's branch changes this line)
- **FB-25** use. No air in the substrate list, and no way to turn the stack round. (B10E)
- **FB-26** use. Total internal reflection is not said where it happens. (B10E)

Left by the first fixer, from its reading:
- **FB-27** number. The tolerance table's merit: nominal is sampled more finely than the runs, so the two differ a little even at σ 0.
- **FB-28** use. The PDF's reflectance plot draws an edge's limits across the whole band, not on their own side of the edge.

## Repaired

Each with a test that fails without it; waiting for a check by another agent.
FB-1 81d5a68 · FB-2, FB-12 12d283e · FB-3 a0578a7 · FB-5, FB-11, FB-13 7f7d55c · FB-6, FB-14 4ddab3d · FB-15 ebaecb8 · FB-22 (its figures only) c4c1d10
