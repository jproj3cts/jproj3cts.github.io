# JEKcad's ledger

What the simulated users (`README.md`, `SYLLABUS.md`) and the lead found, and what became of it. A row is **reported** until
someone who did not find it has made it happen again; then **confirmed** (with the cause), **not a bug** (why) or **can't
reproduce**. Fixed rows give the commit. "Owner" waits for the owner's decision.

## Found by the lead while scoping, 24 Dec 2026, at fc13a9d
| | What happens | State |
|---|---|---|
| CB-1 | A hole "Through all" at a point drawn on the plane a block stands on goes 1 mm deep and is reported fine (block 40 × 20 × 10, Ø5: 7,980.4 mm³, 7,803.7 right). It drills away from the block (`engines/kernel.js:788`); nothing says so and nothing turns it round | reported |
| CB-2 | The Sketch dialog shows the word "null" under its box | reported |
| CB-3 | After a first sketch and Extrude the view stays flat on Top: the depth cannot be seen | reported |
| CB-4 | The Fillet dialog covers the message that says a whole face was chosen | reported |
| CB-5 | Help › Mouse and keys opens scrolled to its end (1366 × 768) | reported |
| CB-6 | The Select list falls onto a second row of the feature bar at 1366 wide | reported |
| CB-7 | Drawing: Overall sizes pushes the right view's name onto the title block | reported |
| CB-8 | `files.md` says modelling needs nothing, and that changing a part needs a free account (the code asks for one); the README too | reported |
| CB-9 | From reading: a rebuild cannot be stopped; if the kernel's worker fails once, the kernel runs on the page until a reload, and freezes it (`page/kernel.js`, `kwFail`) | reported |

## Pilot, 24 Dec 2026 (A1N C1S D1S, and J3E at half speed), at 465c943
All four read volumes that agree with the sums. Seen again: CB-2 (C1S D1S J3E), CB-5 (A1N).

| | Reported | By |
|---|---|---|
| CB-10 | Signed out, the page says "Start with Sketch", and Sketch then asks for an account; none of the feature buttons is marked as needing one, though the File menu's options are; no example to look at. Owner: what is free | A1N |
| CB-11 | Help › About JEKcad and the like replace the program with a web page in the same tab, unsaid | A1N |
| CB-12 | New Part Studio on an empty document changes nothing to be seen but Undo and Save's dot | A1N |
| CB-13 | The tips say "Extrude sketch regions": the word explained by itself | A1N |
| CB-14 | Right-drag turns the view so that the upright direction leans over | A1N |
| CB-15 | The Hole dialog wants a sketch with points and offers no way to begin one, nor takes a click on a face | C1S J3E |
| CB-16 | A disc's round edge is drawn as a polygon with straight pieces one can see | C1S |
| CB-17 | A dimension's box opens at the second click; a third, to place it as other programs have it, accepts the measured value | C1S |
| CB-18 | Nothing says that a part's volume is found by clicking its name; its ⋯ menu does not have it | C1S J3E |
| CB-19 | A sketch used by a Hole stays drawn over the part; one used by an Extrude is hidden | C1S |
| CB-20 | The Sketch dialog's box reads "Top plane" before anything was chosen, while asking for a plane | C1S D1S |
| CB-21 | Linear pattern has one direction, and a pattern cannot be patterned; the advice ("pattern the part instead") does not help for a grid of holes | J3E |
| CB-22 | The sketch's Linear pattern: a click on a point does not take it, unsaid; a box drawn round it does | J3E |
| CB-23 | A box that joins the sketch bar wraps it: Finish goes to a second row and Cancel takes its place. Cancel then threw ten points away without a question, and they cannot be brought back | J3E |
| CB-24 | A plate with 100 holes: 4 s a change at half speed, the plate shown with no holes meanwhile, "Parts (0)", and no sign of how far it is | J3E |
| CB-25 | Right-drag turns the part about the origin and not its middle, so it swings out of sight | J3E |
| CB-26 | A part cannot be renamed by double-clicking its name, as the docs say, nor from its ⋯; a right click on it opens the browser's own menu | D1S |
| CB-27 | Each Part Studio's first part is "Part 1": alike in Insert, the parts list, the mates and the bill of materials | D1S |
| CB-28 | A part dragged along its mate's axis lags behind the pointer (33 pixels for 50) | D1S |
| CB-29 | A mate's row shows neither its limits nor where it stands; "Turn about Z" is at the foot of a scrolled panel | D1S |
| CB-30 | The title at the top stays "Part Studio 1" in every tab | D1S |
