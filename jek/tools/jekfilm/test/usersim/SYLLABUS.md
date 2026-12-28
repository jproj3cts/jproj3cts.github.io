# The Coating designer's test syllabus

Agreed with the owner, 27 Dec 2026. The designer is JEKfilm in the code. Reset point `pre-qa-jekfilm` (main at d7c616f5: never push to it,
merge into it or delete it); work on `claude/qa-jekfilm`; nothing goes to `main` without the owner's word each time.

Questions, in this order. Are its numbers right, and do they mean what they seem to mean? (A coating may be ordered from them.) Does
anyone lose work? Could an optics student or a laser physicist do the job without help? Does it run without freezes?

## The people
S an optics student; P a laser physicist who buys coatings; E an optical engineer used to other thin-film programs, in a hurry; D a
technician who undoes and redoes. All work with the mouse. Signed out, a free account or Pro, as the task says. Windows: half 1366 × 768,
the rest 1920 × 1080 and 1280 × 720, one 1024 × 700.

## Visits: 56, then about 10 repeats after fixes
| Part | Jobs | Visits |
|---|---|---|
| A. Arriving | what it is for, the examples, an empty stack | 6 |
| B. Designing | anti-reflection, mirror, splitter, edge, angles, infrared, metals, own index, Undo | 12 |
| C. Optimising | the three searches: do they improve, stop and say what they did? | 7 |
| D. Tolerance, yield, field | is it read correctly? | 5 |
| E. Make it and export | limits, drawing note, the PDF read as a coater would, every data format | 8 |
| F. Files and the cloud | .coat and .jekfilm, earlier versions, autosave, links | 6 |
| G. To and from JEKray | design for a face, put it on, updates, the same reflectance on both | 6 |
| H. Whole jobs | mistakes, many layers, a small window | 6 |

Order: a pilot (A2P B1S B10E E1E), then A to E. **F, G and H wait until JEKsuite's campaign is on main**, as it changes how files are kept.
Every answer is judged by `judge.py`, which shares no code with the app.

## Speed targets
A click answered in 0.2 s; no freeze over 0.5 s; anything over 1 s shows progress and can be stopped.

## Rules
- One agent finds, a different one reproduces, another fixes. Each fix has a test that fails without it.
- **Wrong numbers are fixed as soon as they are confirmed**; the rest after the visits (owner, 27 Dec 2026).
- **JEKray's side is only logged**, in `FOR-JEKRAY-QA.md`, and handed to JEKray's QA (owner, 27 Dec 2026).
- Agreed: the substrate's index follows the wavelength (FB-6). The layers' own fixed indices come back to the owner as a decision.
- **Waits for the owner**: layout; what is free, needs an account or is Pro; the file format; the API; anything that changes what a JEKray
  bench reads; any large change in `shared/`.
- After a change in `shared/`, all five apps are rebuilt and tested.
- Left out: RF matching layers, phones, the owner's old laptop, payment, real sign-in, Firefox and Safari.
