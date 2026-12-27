# Third campaign: time on the bench

Agreed with the owner, 27 Dec 2026. JEKray only. The question: do people understand how the bench is seen in time (Steady state,
Live, Slow motion), and do the light drawn, the detectors and the scope agree in each? Tested at `c0ddb16b`; the baseline is the
last campaign, `c488b3ae`. Test branch `qa-campaign-3`; reset point `pre-qa-campaign-3` (never push to it, merge into it or
delete it). The testers are simulated users as in `SYLLABUS.md`: a mouse, a keyboard for typing into boxes, and the screen.

Two thirds of them are lab physicists who know modulation: P works at the bench, Q runs the lab and is in a hurry. The rest are
students (S).

| Part | Visits | Tasks (`tasks3.mjs`) |
|---|---|---|
| A. Finding it | 10 | A31 to A35 |
| B. Do the numbers agree? | 14 | B31 to B37 |
| C. Mixed benches | 8 | C31 to C34 |
| D. Changing things while it plays | 8 | D31 to D34 |
| E. Servo locks | 8 | E31 to E34 |
| F. Old benches and refusals | 6 | F31 to F33 |
| G. A slow machine, on the laptop | 6 | G31 to G36 |
| H. Speed | 8 | H31 to H34, with the processor three times slower |

By script: every example's readings before and after the change, and speed, which the owner made a main aim (27 Dec 2026):
- `speed.mjs --scenes driven` and `driven2`: driven benches at rest and moving, locks, and the examples with drives, in every light and time view;
- the last campaign's benches, now and at the last campaign's version (`c488b3ae`), on the same machine;
- the same with the processor three times slower, for a weaker machine;
- `--soak 10`: a bench left moving for ten minutes, its frames, freezes and memory a minute.
Readability by script: `clarity.mjs` reads the screens of driven benches in both looks and the three time views, for faint or small text (also what is drawn on the bench), small buttons, words cut off and very long panels.
The targets are the second campaign's (`SYLLABUS-2.md`). Full detail always: no fix may thin rays, coarsen the field or simplify 3D to gain speed.

Out: saving and folders (the JEKsuite campaign's). Intended, not faults: a part on a slow drive stands still in Steady state
until Play; Loop set to Open shows a bench unlocked; the optimiser and tolerancing read the bench with the servo's drives at rest.
Known, not reported: a Particle is solved with each driven part at its average; rays do not interfere; two unrelated frequencies
do not mix in the electronics; the PDVA-Si's bandwidth and noise are ordinary settings.

## Rules
- A finding is a claim until an agent that did not make the visit has reproduced it. Another agent fixes it.
- Each entry of the ledger (`TIME-BUGS.md`, numbers TB-) gives the bench file, the light model, the time view and the steps.
- Plain faults are fixed on the test branch, each with a test that fails without the fix. Physics, layout, wording and new
  examples go to the owner as numbered decisions. Nothing goes to main without the owner's yes at the time.
- A browser check that fails once is run again before it counts.
