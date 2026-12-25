# JEKsuite's bug ledger: files and saving

What the simulated users met (`SYLLABUS.md`). A **note** is what one visit said, not yet reproduced; a **bug** has been made to happen
again by someone who did not make the visit. Nothing is fixed until the visits are done (owner, 25 Dec 2026).

## Reproduced while scoping (at 8ca2c255)

- **SU-1** Deleting 150 benches at once stops at 120 (the API's limit of writes a minute): the note says only "Too many requests
  just now", not that 120 are in the bin, and gives no Undo. (`binItems`, `ui/home.js`; `moveItems` has the same loop.)
- **SU-2** A search made while in Recent covers only the 24 most recent results: 24 found, where My benches finds 41. (`ui/home.js`, the
  cut to 24 is made on `P.view === 'recent'`, search or not.)
- **SU-3** Signed out at 1366 wide, "Sign in" at the top right is cut off at both sides.

## Notes from visits, to be reproduced

Pilot, 25 Dec 2026, at 74af228c. No work was lost in any of the four.
- **SU-4** (G4D) A Save that fails (the API answering 500) and is retried by itself goes up as a plain save: the version asked for is not in
  the history, though Save promises one, and nothing says that the retry worked.
- **SU-5** (G4D) After a failed save the red message goes in seconds; only the small dot is left, the same as for any change.
- **SU-6** (D1S) JEKsuite's picture of a bench is behind what was saved, also after a reload; it made the person doubt the save.
- **SU-7** (D1S) On JEKray's page the only sign of saving is an unexplained dot; "Saved to the cloud 19:46" is at the foot of the File menu.
- **SU-8** (A2N) Free account: New part studio in JEKsuite, closed untouched, takes the place of the part that was there: Open JEKcad then
  gives a blank document, unsaid, with Undo grey. The part is only in Earlier versions in this browser.
- **SU-9** (A2N) Free account: Recent ("Nothing yet.") and search do not say that work is kept in the browser or in files; "0 B of 1.00 GB used"
  shows room the account cannot use. Save to cloud says "stays here while you sign in" to someone signed in.
- **SU-10** (C1S) Ticking the first row in the table brings up a bar that pushes the rows down, leaving the pointer on another row's tick.
- **SU-11** (C1S) A move has no Undo, and is made as soon as a folder is chosen in the list; the note goes in about 3 s.
- **SU-12** (C1S) With an app's chip pressed the folders stay in the table, so the heading's tick would pick them too (not tried).
- **SU-13** (G4D) Compare names what the person never set ("named: none to on", "beamView: field to none", "coh: none to 0") and counts 11
  changes where one was made: likely defaults written into an older file. "1 change" is said where three were made.
- **SU-14** (G4D) Reloading JEKsuite on a history page goes to My benches.
