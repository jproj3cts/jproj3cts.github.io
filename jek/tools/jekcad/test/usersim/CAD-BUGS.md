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

## Batch 1, 24 Dec 2026 (24 visits, parts A to C), at 465c943
No page errors. Every volume that could be worked out by hand agreed. Seen again: CB-2 (nearly everyone who pressed Sketch),
CB-5 (A1S B3E), CB-10 (A1S), CB-11 (A1S), CB-14 (A3N C4E), CB-15 (C5E C7S), CB-17 (B7D C5E; a circle's box opens at the first
click, B2S B2E B6E), CB-18 (B4D B5S B6E C2N C3S C7S), CB-19 (C7S; a sweep's path too, C4E), CB-20 (most), CB-23 (choosing the
arrow in a sketch brings up "Offset", wraps the bar, moves Finish and shifts the drawing: A2N B1N B3E C9D; Cancel throws a
finished sketch away unasked: B4D B7D), CB-26 (the browser's own menu on a part or a plane: A1S A3E B2E B6E C4E C5E C8E).

| | Reported | By |
|---|---|---|
| CB-31 | **Undo and Redo do nothing in a first sketch** by the mouse: the arrow is grey, Edit › Undo looks live and does nothing, unsaid. C9D: Undo worked in a second sketch, Redo did not, and the circle was lost | B3E B4D B7D C4E C6D C9D |
| CB-32 | **A size typed while drawing a slot, ellipse or polygon is not taken**: digits turn or zoom the view, letters change tool (#width), and Enter closes the sketch with the shape lost, unsaid. The hint says "type a size as you go (Enter)" | B2S B2E B5S B6E B8S |
| CB-33 | **A reopened sketch has the Line tool on, and a double-click on a dimension then does nothing**, though the hint promises it; a careless click draws | A2N A3E B2S B2E C9D |
| CB-34 | **A sketch reopened after a variable changes shows the old sizes** (80 and 50 with #width at 100 mm); the solid is right | A4S |
| CB-35 | **Extrude "Up to face" with the face on the other side makes nothing**: "Ready" before, no fault in the list after | C8E |
| CB-36 | **A sketch fillet or chamfer drops the dimensions of the lines it cuts**, unsaid, and the shape is loose; the chamfer keeps 14.142 and not the 10 typed | B4D C4E |
| CB-37 | A sketch fillet is refused at a corner on the origin | B4D |
| CB-38 | No way by the mouse to select two sketch points or lines one after the other, nor a word of the key that does it; Help says each click adds | B3E B7D C10N |
| CB-39 | Coincident, Midpoint and Symmetric refuse a point and a line chosen by a box | B3E |
| CB-40 | V on a line that has H is accepted, and the line shrinks to a dot | B3E |
| CB-41 | Nothing for the mouse deletes a sketch line, a dimension or a constraint | B3E B4D B7D |
| CB-42 | Curvature between an arc and a spline makes the arc three times the size | B3E |
| CB-43 | An arc's end was tied level with a point 480 pixels away, unasked. Owner: automatic constraints | B3E |
| CB-44 | A corner dragged onto the origin is not joined to it | B7D |
| CB-45 | A dimension that says nothing new (30 = 80 − 30 − 20) is accepted as a driving one, unsaid | B7D |
| CB-46 | Nothing says in words that a sketch is fully defined or what blue and white mean; the docs say "ink"; a finished sketch is all blue again | A2N A4S B1N B1S C10N |
| CB-47 | Dimensions are put on top of each other, and not where one clicks | B1N B1S B2S B2E B6E B7D |
| CB-48 | A plane one has made cannot be chosen by its row in the list, only in the view; Top, Front and Right can | C4E C8E |
| CB-49 | A new offset plane has no preview, and a face clicked as the dialog opens lights up but is not taken | C4E C8E |
| CB-50 | "Up to face" shows its box but leaves the profile's box the active one | C8E |
| CB-51 | Revolve takes a centre rectangle's own dashed diagonal for its axis, "Makes 1 part", and does not say which line; a click on the z axis is ignored, unsaid | C3S |
| CB-52 | The colour of what is selected is nearly the colour given to a second part; a colour changed on a selected part does not show | A3N B8S C4E |
| CB-53 | Iso with a dialog open fits the sketch and not the preview, which runs off the screen; Fit leaves out planes | C2N C8E |
| CB-54 | Section view: edges behind show through the cut face, the hint runs through the bar, and the bar has no close | A3N A3E |
| CB-55 | Part rows hide with a dot where the others have an eye; eyes show only under the pointer | A2N A3N A3E |
| CB-56 | A feature's menu does not lead to its sketch | A3N A3E |
| CB-57 | Return in the document's name leaves the box open, as if not taken | A3N A3E |
| CB-58 | Variables: Tab from the name goes nowhere and the typing is lost; a new row does not take the cursor; nothing says what a variable drives | B6E A4S |
| CB-59 | Edit's Redo and Undo look live when there is nothing to undo; Sketch dimensions in View has a picture where the others have a tick | B7D A2N |
| CB-60 | Hole: "Tapped M6" does not say the pitch nor the drill | C5E |
| CB-61 | Symmetric's depth reads "below 0: the other way", not whether it is the whole or each side | C7S |
| CB-62 | The fillet's limit is said to be 14 mm where 14.9 works; its message is half under the dialog | C6D |
| CB-63 | "its sketch is not there (it failed, or is after the rollback bar)" of a sketch that was deleted; a tip left over another row covers the error | C9D |
| CB-64 | An ellipse's and a letter's sides are cut into strips by black lines | B8S |
| CB-65 | No overall size of a part anywhere | C10N |
| CB-66 | Text is hidden under the Point button's arrow; icons with single letters (K, N, M) are not understood without the tip | B8S B1N B3E C2N |
| CB-67 | A line's angle is not shown as it is drawn | C10N |
| CB-68 | The hovered bore lights "Boss" in the list and not "Bore" | A3E |
| CB-69 | Dragging beside a line held by Fix, a line perpendicular to it grew by itself (may be right: it was free) | B3E |
