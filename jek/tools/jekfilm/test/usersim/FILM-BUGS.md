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
