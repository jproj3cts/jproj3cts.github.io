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

Parts A and B, 27 Dec 2026, at d7c616f5 (15 visits, all did the job; every figure they ended with is right). The notes below were **reproduced** by another agent
on 12d283e's page, but for FB-49. Marks, of 7: start 5.9, find 5.3, clear 4.1, trust 4.3, again 5.3. Met again: FB-6 eight times, FB-18 nine.
- **FB-29** number. The "Three-layer broadband AR" preset's middle layer is an eighth of a wave (32.74 nm), not a half wave (130.95): `qwot / 2` in `filmPreset`. On N-BK7, 450-650 nm:
  R mean 1.42%, max 3.26%, worse than one layer of MgF2. Right: 0.094% and 0.270%. (A3S)
- **FB-30** number. A substrate that is opaque there still gets figures, limits "met" and a PDF: germanium at 550 nm. (B6P, B5S) Right: none, as where a glass has no index.
- **FB-31** number. The plot's readout puts the pointer's x beside the nearest sample's values: at 60.045° Rs 18.5, right 18.27. (A4D, B5S)
- **FB-32** number. A splitter's default limits disagree: 50 ± 5% gives R ≤ 55 with T ≥ 47.9. (B3E)
- **FB-33** number. The drawing note and Make it do not name the incident medium, nor the PDF's witness that the curves are in it: a good part for water, measured in air, fails. (B7E)
- **FB-34** number. Axis marks repeat above 10 000 nm: 1.1e+4 twice. (B6P)  **FB-35** number. Angles are shown to three figures: 56.602° and 56.604° both 56.6°. (B5S)
- **FB-36** lost. A button clicked straight after typing in a box does nothing: the box's change draws the page again under the click (σ then Run; a thickness then Add layer). (A5E)
- **FB-37** use. No insert, move or repeat of layers; Add layer always puts MgF2 against the glass; the HR preset is six pairs, fixed; Undo does not name its step. (B2P, B4P, B9D: 13 edits)
- **FB-38** number. "Bare substrate" is always square on: at 45° s 4.25% beside a coating judged at 45°, where it is 9.66%. (B3E, B4P, B11P)
- **FB-39** use. Design does not say that T is through one face into the glass. (six visits)
- **FB-40** use. A high reflector cannot be read from the plot: the axis is 0-100%, the readout "99.9%". (A1S, A1E, B2P)
- **FB-41** use. Make it's green "met" says nothing of the yield: the V-coat example yields 12.5% at 1%. (A5E)
- **FB-42** use. The HR and metal presets leave the target at anti-reflection, with limits such as R ≤ 98% "met". (A3S, B8S)
- **FB-43** use. λ₀ outside the band is not mentioned. (B6P, B7E)
- **FB-44** use. The worst R over the band and the angles is only in Make it. (B11P, A5E)
- **FB-45** use. No list of wavelengths to read or aim at; λ₀ is moved to read a second line. (B4P; with FB-21)
- **FB-46** use. Optimise does not say that it may be a local best: R max 0.65% from one start, 0.215% from another. (B11P)
- **FB-47** use. Choose materials rebuilds the whole stack without a word before. (B2P)
- **FB-48** use. Words: "0.13% mean square on"; the merit's help does not say that lower is better; one angle needs a band of 45 to 45; QWOT looks editable; a metal chosen sets 100 nm
  unsaid. (A1, A3S, B4P, B8S)
- **FB-49** use, not reproduced: a glass suggestion clicked in the search leaves the old glass until Return. (B12S)
- FB-18 also: SiO2 is offered at 10.6 µm, where it absorbs, with no word of it. (B6P)

Parts C, D and E, 27 Dec 2026, at d7c616f5 (19 visits besides the pilot's: 13 done, 6 partly). All but FB-62 **reproduced** by another agent on 12d283e's page. Marks: start 5.9, find
5.0, clear 4.1, trust 4.3, again 5.1. Every export reads back right (R to 0.0002 points). Met again: FB-37 and FB-48 eight times each, FB-36 six, FB-47 four.
FB-4 timed, longest hold of the page: Optimise at 40 layers to 45° 10.0 s, needle on an edge 13.1 s, Choose materials 10.6 s (over 100 s in all).
- **FB-54** lost. A search puts its result over whatever is open when it ends: Choose materials on 21 layers, the V-coat example opened meanwhile, and the V-coat becomes 21 layers under its
  own name. Edits made meanwhile go too. (C4D)
- **FB-55** use. A redraw during a search makes its buttons live again, so a second can be started; no Stop. (C4D)
- **FB-56** number. An edge's limits are judged at sample points inside their range, not to its ends: the long-pass example's R min 450-588 nm reads 71.64, right 70.70. (E3E)
- **FB-57** number. A limit set by hand changes its meaning with the target: R mean ≤ 0.3 becomes ≥ 0.3 for a reflector, in the drawing note too. (E6D)
- **FB-58** number. Needle and Choose materials tell of a merit from coarser samples than the page's. (C2E, C3S, C4D, C5E, C6P)
- **FB-59** number. Exported layers lose their material ("n 1.46", not SiO2); "JEKray version 1" is the file format's. (E5P)  **FB-60** number. A yield under 1% reads "3.50×10⁻¹ %". (D1P)
- **FB-61** use. A limit's wavelengths cannot be set, nor the gap round an edge: 460-570 and 630-750 wanted, 460-588 and 612-750 ordered. (E3E, C6P)
- **FB-62** use. The PDF draws the limit on R mean as a line across the band, so a mirror that passes looks as if it failed. (E8P; from the visit's PDF and the code)
- **FB-63** use. With FB-22: the note does not say that T is into the substrate, nor the abrasion class; page 1 does not name the materials; no witness wanted is not said; only R is to be measured
  though T is a limit. (E3E, E7E, E8P)
- **FB-64** use. A tilted splitter judged on the mean says nothing of s against p (67/33) in Make it, the note or the PDF; no s and p curves against wavelength. (C5E)
- **FB-65** use. "As good as a needle can make it" is said of one layer at 1.4%, where two more by hand do far better; layers of 2 to 5 nm go in unsaid. (C2E, C5E)
- **FB-66** use. The yield does not say that its limits are automatic ones. (C1P, C3S, D1P, D3S)
- **FB-67** use. Tolerance: σ is not explained; over 2000 runs is cut unsaid; the draw is fixed and no uncertainty given (84.5% of 200 runs, 89.1% of 2000); the plot has the 5th and 95th
  percentiles, the table nine in ten; the plot's axis never goes below 0.5%. (D1P, D2E, D3S, D5E)
- **FB-68** use. The field is under Tolerance; a peak on a boundary is put down to one of its layers alone; the other interfaces are not listed. (D4P)
- **FB-69** use. A material changed keeps the nm, so a quarter wave is lost; touching layers of one material are not said to be one. (C1P, C3S, C4D, E2P)
- **FB-70** use. Small: Band from above Band to moves it unsaid; R mean in Make it is over the angles too, unsaid; automatic limits loosen as the design worsens; the Durability box is cut off;
  exports leave out the medium, and CSV comes as a zip; no picture of a plot. (C2E, C4D, E4S, E5P, E6D, E7E)

Parts F and G, 27 Dec 2026, at 69086c89 with JEKsuite's campaign merged in, against the API without its changes (12 visits, all did the job). Every "saved", "kept" and "shared" was true but for FB-77, 83 and
84. The designer, the bench and separate figures agree on a plate, a mirror from the front and behind, silver, s and p; not where FOR-JEKRAY-QA.md says. **Reproduced** by another agent on
c30cd33's page. Marks: start 5.9, find 4.9, clear 4.4, trust 5.0, again 5.4.
- **FB-74** lost. Design… for a second face replaces the open design unsaid; Undo brings the first back, but the banner still names the second face, and Put it on the face puts the first's
  coating there. (G4D, G6E)
- **FB-75** use. After Put it on the face the banner reads as before; the one sign fades in 3 s. (G1P, G2E)
- **FB-76** use. "No bench with that face is open" of a bench that is open but was loaded again (FJ-8), after 2.5 s of nothing. (G4D)
- **FB-77** use. A second save says "X.coat" when the browser wrote "X (1).coat"; both open under one name, with no time saved. (F1S)
- **FB-78** use. Put it on the face says nothing of another glass: 2.3×10⁻⁷% on silica is 0.902% on N-SF11. (G6E)
- **FB-79** use. A .coat cut short is "not a coating file"; the menu says .coat only, though .jekfilm opens. (F3E)
- **FB-80** use. R mean reads 0.100 in Make it beside Design's 0.099 (rounded the worse way), unexplained. (F3E)
- **FB-81** use. A dead link's message fades, leaving one's own last coating as if it were the shared one. (F4P)
- **FB-82** use. The save window speaks of "benches" and "faces"; nothing else says how a coating reaches a bench. (F2D, F6D, G5P)
In code shared with JEKsuite:
- **FB-83** number. Shared links counts an opening twice when the link is followed through JEKray (`/s/…`). (F4P)
- **FB-84** number. That page says links need JEKrayPro to a free account that has just made one; "My links" and `/f/…` in one place, "Shared links" and `/s/…` in the other. (F4P)
- **FB-85** use. Opening an earlier version cuts the coating off from the cloud; only the header changes. (F2D)
- **FB-86** use. A Restore in Files empties the open tab's Undo, unsaid. (F2D)
- **FB-87** use. "Saved to the cloud" does not say that no version is kept; Earlier versions cannot be told apart. (F2D, F4P, F5S)

Part H, 27 Dec 2026, on c30cd33's page (6 visits: 3 done, 3 partly). **Reproduced** by another agent. Marks: start 5.8, find 5.2, clear 3.7, trust 4.5, again 5.2. Met again: FB-7 nine times (every odd
input is changed or refused unsaid but an unknown glass), FB-47 five, FB-70 five.
- **FB-88** number. The PDF's witness instruction leaves out the polarisation: a mirror ordered at s ≥ 99.5% is 96.1% for p, so a good part measured unpolarised fails. (H1P, H5E)
- **FB-89** number. The merit is taken at 41 wavelengths, the table beside it at 121, both with the band's ends at full weight: a ten-layer mirror's merit 0.115, right 0.104. (H5E)
- **FB-90** number. Default limits can have the mean looser than the largest: R mean ≤ 6.4 with R max ≤ 5.7 (as in FB-73). (H3S)
- **FB-91** number. λ₀ outside the glass's range is told as "the band runs 100–650 nm" when the band is 450-650. (H3S)
- **FB-92** number. A layer 1 mm thick gets three decimals though its fringes fall between the points. (H3S)
- **FB-93** use. At 1024 × 700 the layers' λ/4 and ✕, the last columns of three tables; at 1366 the ⓘ (17 × 12 px, contrast 3.6), plot numbers of 9.3 px, the witness tick 13 px. (H4D)
- **FB-94** use. The plots: "nm 550:"; blue and orange are angles on the left, s and p on the right; the key leaves out the polarisation; the bare surface is not drawn. (H5E, H6S)
- **FB-95** use. The reflectance needed cannot be given with the target; Make it filled in 99.4 where 99.5 was wanted. (H1P)

Met by the agent that checked the first repairs:
- **FB-50** number. From 28 layers the PDF's page 1 sends the maker to page 2 for the curves, which are on page 3 or later.
- **FB-51** number. Where the glass has no index Make it says that the design misses 3 limits, and the PDF is made as an order reading "<= —".
- **FB-52** number. R min limit 99.9995, the design 99.99999996: the row reads "≥ 99.9995 | 99.999 | met". Near 100% more figures are needed.
- **FB-53** use. The PDF: a name of 119 characters, a band with six decimals or a long limit runs off the paper's right side. A noisy limit already in a file still prints in full.

Met by the agent that checked the second repairs (all there before them too, or nearly):
- **FB-71** lost. Text half typed in a layer's box when the layers change under it (a search ends) goes onto another layer: 5 typed for SiO2 becomes the thickness of the n 2.1 layer now third.
- **FB-72** lost. What is typed and not yet entered is not in a file saved with Ctrl+S, nor kept over a reload or a closed tab.
- **FB-73** number, small. The last axis mark can be cut off (10600 to 10600.5 ends "10600."); an edge 2% from the band's end has a passed side of "450–450 nm", or none, unsaid; the PDF says 1.33333
  in its table and 1.333333 in its text; default limits can contradict (R mean ≤ 22, R max ≤ 21).

Left by the first fixer, from its reading:
- **FB-27** number. The tolerance table's merit: nominal is sampled more finely than the runs, so the two differ even at σ 0: the median is 24% above
  the nominal for the broadband and splitter examples, 48% in B11P's.
- **FB-28** use. The PDF's reflectance plot draws an edge's limits across the whole band, not on their own side of the edge.

## Repaired

Each with a test that fails without it; checked by another agent on 12d283e's page (19 coatings against `judge.py` and its own runs; PDFs of up to 200 layers
looked at): all hold, but for FB-50. A JEKray bench reads the same before and after (72 cases, difference 0).
FB-1 81d5a68 · FB-2, FB-12 12d283e · FB-3 a0578a7 · FB-5, FB-11, FB-13 7f7d55c · FB-6, FB-14 4ddab3d · FB-15 ebaecb8 · FB-22 (its figures only) c4c1d10

Second round, checked by another agent on c30cd33's page (every kind of box and button by mouse and keyboard; 38 coatings against `judge.py`): all hold but for FB-73:
FB-27 9f97be6 · FB-28 abbff70 · FB-29 bffe5e8 · FB-30, FB-51 e6a438d · FB-31 c55add0 · FB-32 211b113 · FB-33 8a5d2d1 · FB-34, FB-35 51e6d40 · FB-36 c30cd33 ·
FB-38 908bbb6 · FB-50 2f051db · FB-52 d5e7186 · FB-53 0b757d1. A cost: the tolerance's merit is sampled as finely as the nominal's now, so 2000 runs of 40 layers hold the page 3.3 s (1.7 before):
with FB-4.

Third round, checked by another agent on 52a545d's page (24 runs the same to the digit as before, 14 things done during each of the four, 20 edges): all hold but for FB-98 and 99:
FB-4, FB-54, FB-55 c549585 · FB-56 05f97a7 · FB-57 f116fcd · FB-58 559c66d · FB-59 83aa163 · FB-60 0e3ddab · FB-62 9767b2d · FB-71, FB-72 1dc1190 · FB-73, FB-90 52a545d.
FB-4 now: the page is never held over 0.1 s (40 layers to 45°: Optimise 11.6 s in all, tolerance of 2000 runs 11.1 s, Choose materials over 400 s, each with Stop).
- **FB-96** number. Choose materials' last step compares a merit of few points with one of many when it decides whether to keep the settled thicknesses. (the third fixer, from reading)
- **FB-97** lost, made by c30cd33 (FB-36), caught by GitHub's run (`jekray/test/cloud-apps.mjs`, scene g; reproduced here). A box keeps the caret after Enter, and `handsFull` (`shared/io/cloud-save.js`) takes a
  caret in a box as someone typing: a newer version from another tab waits until the box is left, and Undo then goes back behind it. Run `node test/cloud-apps.mjs --app=jekfilm` in `jekray/` after any change
  to the designer's drawing or saving.
Met by that agent:
- **FB-98** number, made by 1dc1190 (FB-72). Hidden (another browser tab looked at) or a search ended while a number is half typed: the part is entered and written anew, and the rest joins it. σ `0.` then `5` is
  5; λ₀ `10` then `64` is 10640; a limit `1.0` then `5` is 15; the name `My ` then `coating` is "Mycoating".
- **FB-99** lost. A search started on one coating lands on another opened meanwhile if its layers and spec are the same (A.coat, Optimise, B.coat): B is changed, and its copy in the cloud.
- **FB-100** use. Stop held down as the search ends: letting go starts another.
- **FB-101** number. Limits over a wide band miss narrow dips between the 121 points: 40 layers over 400-1400 nm, edge 603.7: R min reads 14.40, right 11.30, and "met" at 13.3. At most 0.06 over 450-750 nm.
- **FB-102** use. Choose materials counts its changes, not the layers changed: "5 layers of another material" of 3.

Fourth round, checked by another agent on 89389c3's page (46 stacks against its own matrix code, 288 entries in 16 boxes, 88 searches, 12 faces in JEKray): all hold but FB-101 in part, and FB-98 (its new words, FB-105):
FB-97 b611423 · FB-98 f7f0328 · FB-102 2e9bc53 · FB-99, FB-100 997d5fe · FB-89, FB-96 92bd616 · FB-101 9ead0f3 · FB-7, FB-70 (typed values), FB-91, FB-92 92eeb87 · FB-22 (the rest), FB-41, FB-63, FB-64,
FB-80, FB-88 ede8939 · FB-10, FB-23, FB-39, FB-44, FB-48, FB-67, FB-68 f387dde · FB-74, FB-75, FB-76, FB-78 0f1b774 · FB-84 (its words) f8c9983 · FB-8, FB-9, FB-43, FB-77, FB-79, FB-81, FB-82, FB-85,
FB-86 (said, not cured), FB-87 7c19dfe.
The merit is now a mean by Simpson's rule at the table's points, so every merit shown changes a little (long-pass 4.73e-3 to 3.96e-3, broadband 3.12e-6 to 2.48e-6).
Left: FB-83 and FB-84's two addresses, which need the API's list of links to say each link's app.
Met by that agent:
- **FB-101** again. Only four dips are refined, and none between the band's end and the next point: 21 quarter waves at 1064 on fused silica, high reflector, 700-1500 nm: R min 1.091% and "met" at 0.8; right 0.627.
  A 27-layer edge 5.44%, right 2.70, "met" at 4.4. Of 240 random stacks 3 default limits were wrongly met (26 before).
- **FB-103** lost, old, in shared code. A cloud coating edited, then another opened from File, Open from Files... within 5 s: the edit is not sent though the page says it is on its way. It is only in this
  browser (Undo, Earlier versions).
- **FB-104** number, old. The angles are read at five only: a 31-layer edge at 0-45 degrees reads R max 46.5% on the passed side, right 49.3 at 30 degrees; a mirror's mean over 0-60 is 92.995, right 92.738, "met" at
  92.8, and its yield 30 of 60 runs, right 21; the mean across total reflection 72.99, right 74.64, the merit there 0.175, right 0.161.
- **FB-105** use, made by f7f0328. "Done: it goes in once what you are typing is entered", but any value entered that changes the coating throws the result away. Escape does not put a box back.
- **FB-106** number, small. Two cells pasted into a thickness (100 and 131) are 100131 nm.
- **FB-107** small. A band of one wavelength has an empty plot in the PDF; a 100-layer mirror's curve is flat at 100% where its table says 37.454% (right 5.4); "9 runs in 10" and Design's table and foot round the
  last digit differently (1.355, 1.356).

Fifth round, merged: FB-103 b4b45023 (JEKion and JEKcad had it too) · FB-101, FB-104 7c0cc0be · FB-105 536aa74f · FB-106 9b872cca · FB-107 58485ffb.
The owner's eight decisions, merged: the films' published n and k (3a8c7f43 to b7ce0aba); FB-37, FB-69 2235c900 · FB-16 9150463e · FB-17, FB-42 bbe7f884 · FB-47 a43c5f7d · FB-46 a9d6a3f3 ·
FB-19, FB-20, FB-21, FB-61, FB-66, FB-95 1b5eb7ed · FB-40, FB-49, FB-93, FB-94 208842fd. Both to be checked by agents who built none of it.
Known and said on the page: a 100-layer mirror can have lines too narrow to find, so its R min can be wrong.

Fifth round and the decisions, checked for their numbers by an agent that built none of it, on 531c7474's page (film tables against their files; 60 stacks, R, T, field and phase to 5e-9; 600 random coatings; 246
old files the same; 480 cases on JEKray's faces; 113 old JEKray benches the same to the last bit; 750 V-coats): all hold but:
- **FB-108** number. In strong stacks with half-wave cavities the smallest R can still be too high, unwarned: 12 of 4,497 limits over 1,400 stacks made to be hard; 1 of 620 ordinary mirrors by more than 0.02
  (94.195, right 93.975). The worst: 61 layers square on, 9.178, right 0.006, "met". Two causes: a film's absorption (1/(1 - R) is taken to have no narrow lines, false once there is a k) and dips that move with
  the angle.
- **FB-109** number, old. The field in the stack for p at an angle is the part along the surface only, called |E|²: hr-1064 at 45 degrees p peaks at 2.11 where the whole is 1.06; silver's surface 0, right 1.98.

The same, its controls, saving and PDFs, checked by another agent (mouse and keyboard; five PDFs looked at; every way of leaving a document within 5 s in four apps): the rest holds but:
- **FB-110** number. A pasted film table with decimal commas (`400,2,15`) is taken as n 2, k 15; a line that cannot be read (`450,oops`) is dropped unsaid.
- **FB-111** number. Silver beyond its data (1940 nm) has no warning, as a film's has.
- **FB-112** lost. A preset replaces a splitter's R and drops the limits, unsaid; after a reload they are gone.
- **FB-113** lost, old, in shared code. Loaded while the API cannot be reached, the page stays signed out once it can: a further edit does not go up until the app is opened again.
- **FB-114** number. A splitter's automatic limits are said to be what the design does with a margin; they are the R wanted ± the tolerance (page, yield, PDF).
- **FB-115** number. A limit over its own wavelengths outside the band: Design says "not met" without naming them, the widened plot has no curve there, and the PDF asks to measure where it gives no curve.
- **FB-116** number. The worst angle is written 0.0610485053°.
- **FB-117** use. After "Leave them" or a reload the next move of λ₀ says that the layers were made for a λ₀ they never were.
- **FB-118** use. Delete takes the layer clicked, not the one the arrow keys went to; after a drag, and after a move to the top, the focus is not on the layer moved.
- **FB-119** use. The PDF: no source of a metal's index, no values of one's own film; "9 runs in 10" is at 0° and the yield over every angle, unsaid. Blue is both 0° and s.
- **FB-120** use. The line under the plot puts "not met" last and smallest; four search buttons with no hint which comes first; each film twice in a list of 20; "R needed" is "R max" elsewhere; Make it's paragraph explains
  five things at once.
- **FB-121** small. Add layer at 200 does nothing, unsaid; "2.6 is too small: 3 was taken"; a layer of 0.65 nm left by the search from several starts; a mirror's T flat at zero; at 1024 the Durability choice cut, rows
  seen round the layers' buttons; "X is closed" stays after New; "Failed to fetch".

Sixth round, merged: FB-108 420060c2 (0 unwarned misses in 8,783 limits on 3,400 fresh stacks; 17 before) · FB-109 b6faa49c.
Seventh round, merged (2a4cff39): FB-110 to FB-121. Left: the PDF can ask for T to be measured but draws only R; a splitter's limits given in Make it get no verdict on Design; a `#cloud=` link opened while the
service is down has to be opened again.

## The ten repeat visits, 27 Dec 2026, on 89e171f2's page

B9D, B11P, C2E, D1P, D4P, E3E, F6D, H1P, H3S, H4D, the same people and tasks as at first: nine did the job whole, one in part (no actions left). Nothing lost; the figures checked in six of them agree with
`judge.py`. Marks, first visit and now: start 6.0, 6.1; find 4.6, 5.4; clear 4.1, 5.2; trust 4.4, 5.6; again 4.9, 5.9. What they still met (from the visits; not yet reproduced):
- **FB-122** number. R mean and T mean in a limit are averaged over the angles too, unsaid: 0.109% at 0-30 degrees with an automatic limit of 0.17, where the design is 0.177 at 30: a perfect part measured at 30 degrees
  fails. (C2E)
- **FB-123** use. Automatic limits count in the headline yield (78.0% with them, 87.0% for the one limit given) and go into the order as conditions. (H1P, H4D, C2E)
- **FB-124** use. The searches do not aim at the limits given (their wavelengths, T min), nor say so. (E3E)
- **FB-125** use. T limits: no verdict on Design, no T curve in the PDF; a splitter's limits given in Make it have no verdict on Design. (E3E)
- **FB-126** use. An impossible number is replaced by the nearest possible one, said for 5 s: -99 nm becomes 0.01 nm, R max 500 becomes 100 and goes to the maker, σ -2 becomes 0. A band can come to no width. (H3S)
- **FB-127** use. A preset that changes the target does not say so when no limit is touched; the wording of a layer too thin to make fades in 3 s; the yield does not say when the design itself misses, and advises more
  runs at the most there can be. (H4D, D1P)
- **FB-128** use. No choice of one angle; "Largest R" does not say it looked at every angle; wavelengths in Make it look like plain text; Undo on another tab shows nothing; boxes move when the λ₀ line comes. (H1P, B11P,
  E3E, H3S)
- **FB-129** small. The field's plot: last tick 395.955 on top of 300, no materials or substrate marked; "Untitled coating coating specification.pdf"; R mean 99.820 or 99.821 for one thing; "d" for a thickness in
  JEKsuite's Compare. (H4D, D4P, H1P, F6D)

Eighth round, merged: FB-122 to FB-129, the first three as the owner decided. Add layers goes on longer than before while a limit is missed (the long-pass 2.4 s, 0.3 before).
Checked by another agent on 4224d418's page (974 extremes, 630 means, 10,140 field points, 306 searches, 276 bad entries, saving with the API down and back): all hold but:
- **FB-130** number. A search says "with the limit met" of a limit where the glass has no index (R max over 9000-12000 nm on N-BK7); Design says "at NaN nm and NaN°", and the PDF orders it.
- **FB-131** use. A search can break a limit that was met, to lessen a worse miss (11 of 226), and says only "0 of 2 met".
- **FB-132** small. Add layers can leave a layer under 1 nm; a splitter's tolerance table leaves out T min; one mean of 630 read 0.0026 too good (3.4683, right 3.4657 at 9.6°); "5.00×10⁻¹" nm; "≤" alone on a line;
  the PDF explains means when none is ordered.

Ninth round: FB-130 to FB-132 repaired. In 280 searches with limits none breaks one that was met (7 of them did before) and none ends further from its limits; 900 fresh means are within 0.0002 of the finder's own calculation.
Ninth round, merged: FB-130 d3a2e504 · FB-131 0ecfe666 (280 searches, none breaks a met limit) · FB-132 766a6207. Left: past 10.2 µm N-BK7's formula gives an index again, a meaningless one, and limits are
judged by it (the page says that it is extrapolated).
