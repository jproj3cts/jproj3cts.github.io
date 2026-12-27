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

## Verdicts on CB-1 to CB-69 (24 Dec 2026, by an agent that did not find them, on the frozen copy of 465c943)

[MARK] is a fix that touches something kept for the owner. R is reproduced.

## JEKcad reproduction verdicts, CB-1 to CB-69
Frozen page /tmp/site, 1366x768 unless said, accounts API blocked, real mouse and keys. Paths are under jek/tools/jekcad/src.
R = reproduced. [MARK: ...] = the fix changes something the owner reserves. "read" = from the code only.

### Wrong shape or lost work (fix first)
- CB-1 R. Block 40x20x10 on Top, sketch on Top with a point at 20,10, Hole, Through all, 5: "Ready", 7980.365 mm3 (should be 7803.65). Cause engines/kernel.js:787-788 (always drills along -n; the depth is measured from there). The dialog has no flip either (ui/dialog.js:38-43). Fix: Through all cuts both ways from the point's plane or toward the part; refuse a hole that takes nothing. [MARK: saved shape]
- CB-31 R. First sketch, typed rectangle: undo arrow grey; Edit > Undo looks live, does nothing. Ctrl+Z and Ctrl+Y do work. In a second sketch the arrow undoes, but Redo (arrow and menu) does nothing. Cause ui/boot.js:58,91 (redo never calls sketchRedo; state follows app.history only), ui/sketcher.js:101 (keep() announces nothing). Fix: button states from the sketch's own stacks while sketching; Redo calls sketchRedo.
- CB-32 R. Slot, ellipse, polygon: typing opens no box; "30" with an ellipse draft turned the view (key 3); Enter then closes the sketch with 0 shapes, unsaid. "#width" while drawing runs letter shortcuts (ends in tangent arc, draft lost), for a centre rectangle too. Cause ui/sketcher.js:650 (TYPED), 704 (digits and dot only), 722, 727; ui/pointer.js view keys. Fix: while a draft exists take digits, '#' and Enter; add sizes for these tools.
- CB-33 R. Reopen a sketch: tool is Line; double-click on a dimension does not open it, and two careless clicks draw a line. With Select it opens. Cause ui/sketcher.js:40, 632. Fix: start in Select when the sketch has shapes; look for a dimension before the drawing tool.
- CB-34 R. #width 80 to 100: solid 100 x 62.5, but the reopened sketch shows 80 and 50; still so after Finish (the solid stays right). Cause: only the kernel's copy is solved (core/doc.js:159-175); ui/app.js:111-118 copies back only sketches with info.ents, kernel.js:654-661 sends those only for model references. Fix: solve the page's copy when variables change or the sketch opens.
- CB-35 R. Cube 30, plane at 45, 10x10 sketch, Extrude, Add, Up to the top face: "Ready", OK gives made:[] and ok, volume unchanged at 27000, row not marked. Cause engines/kernel.js:958-966 (the trimmed tool is empty, unchecked). Fix: an empty tool is an error saying "the face is on the other side"; or go toward the face. [MARK: saved shape if it turns round by itself; the error alone changes no shape]. Not run: ticking Opposite direction afterwards.
- CB-36 R. Rectangle 60x40 off the origin, Fillet a corner: both 60 and 40 gone, only the radius left, unsaid. Chamfer 10: the 40 gone, 14.142 left on the slant. Cause core/sketch-tools.js:404, 568, 571. Fix: carry the lengths to a construction corner point; dimension the chamfer by its setbacks. [MARK: automatically added constraints and dimensions]
- CB-40 R. H then V on one line: length goes to zero, no message; V again adds a duplicate. Cause ui/sketcher.js:827-831 (only asks if the solver converged). Fix: refuse a collapse, a contradiction or a duplicate.
- CB-42 R. Arc through -12,0 / 0,5 / -7,6 (radius 7.6), spline from its end, box-select, Curvature: arc radius 44.6, spline a spike to y = -47. A larger arc hardly changed (18.1 to 17.1), though its spline swung. Cause core/sketch.js:259 on, 385, and ui/sketcher.js:831 (any converged answer accepted; arc and spline equally free). Fix: solve with the arc held first, free it only if that fails; refuse a big jump.
- CB-45 R. Outer 80, inner 20 and 30 from the left: 25 on the right is refused, but a redundant 30 is accepted as driving, unsaid. Cause ui/sketcher.js:901-916. Fix: test whether it removes a freedom; if not, say so and offer it as a reference.
- CB-23 R at 1280 wide, not at 1366. With Select, Fillet or Polygon the option box wraps the bar: Finish goes from (1192,42) to (12,75), Cancel slides right to 1203 into Finish's old place, and the drawing moves by 2,19 px. At 1366 nothing moves. Cancel throws the sketch away unasked at any width; Undo and Redo are both grey after. Cause ui/sketcher.js:1484-1515 (1509), 85. Fix: fixed Finish and Cancel; Cancel keeps an undo step or asks when shapes changed. [MARK: layout]
- CB-51 R. Centre rectangle on Front: Revolve takes its dashed diagonal, "Makes 1 part"; if accepted the part has volume 0. A click on the z axis is ignored, unsaid. Cause ui/dialog.js:154 (the only construction line); the axis pick takes sketch lines only, though kernel.js:708 accepts x, y, z. Fix: leave out rectangle diagonals; offer the x, y, z axes; name the line; refuse an axis through the region. [MARK: a refusal would turn saved zero-volume revolves into errors]

### Sketching
- CB-37 R. Fillet and Chamfer at the corner on the origin: "Click a corner where two lines meet"; other corners work. Cause ui/sketcher.js:568, 577 with the origin first in the snap list (215). Fix: prefer a line end over the origin for these tools.
- CB-38 R. A second plain click replaces the first; Shift+click adds. Help says each click adds; the refusal does not name Shift. Cause ui/sketcher.js:590-595, page.html help. Fix: words in help, refusal and hint. [MARK: default mouse controls, only if clicks are made to add]
- CB-39 R for Coincident and Midpoint (Symmetric same code, not run). A box takes a sketch point as a shape and never a line's end. Cause ui/sketcher.js:699-710, 771. Fix: a box or whole point shape counts as a point.
- CB-41 R. Right click on a sketch line: no menu; no Delete button anywhere; the Delete key works. Cause ui/sketcher.js:642. Fix: a small menu (Delete, Construction). [MARK: default mouse controls if right click in Select changes]
- CB-43 R. A line's end was tied level with a point 580 px away. Cause ui/sketcher.js:263-277 (no distance limit). Fix: limit the distance or need a hover first. [MARK: automatic constraints]
- CB-44 R. A line's end dragged onto the origin sits on 0,0 with no constraint. Cause ui/sketcher.js:699-710. Fix: add coincident on a snapped drop. [MARK: automatic constraints]
- CB-46 R. No words for "fully defined"; hint and bar silent; a finished sketch is drawn all blue. Cause ui/sketcher.js:1005; overlay colour in ui/view3d.js. Fix: a status word beside Finish. Docs' "ink" not checked.
- CB-47 R. Placed at (487,394), the label landed at (629,422) on the line's fixed offset; two 60s drawn on one spot. Cause ui/sketcher.js:1396-1418 (all 24 px off), 835-878 (the click's place is unused). Fix: keep an offset per dimension from the click. [MARK: file format, a new optional field]
- CB-17 R. Line: box at the 2nd click; circle: at the 1st, and the 2nd click, meant to place it, accepts the measured value. Cause ui/sketcher.js:835-878. Fix: with an untouched box, the next empty click places the label. [MARK: default mouse controls]
- CB-22 R. Sketch Linear pattern: a click on a point is ignored, unsaid; a box takes it. Cause ui/sketcher.js:581-587 (takes 'ent' only). Fix: a point shape's 'pt' counts as its shape.
- CB-67 R. Only the length is shown while drawing. Cause ui/sketcher.js:1319-1328. Fix: add the angle.
- CB-69 NOT A FAULT. Line A fixed, B perpendicular: dragging B's middle keeps its length (25.13); dragging B's end lengthens it, its length being free. Dragging the fixed line changed B by 0.004 mm. I did not get the report's 101 to 140 px growth from dragging the fixed line's END (I dragged its body): worth one check in solveNear.

### Features and dialogs
- CB-2 R. "null" printed in the Sketch dialog. ui/dialog.js:318, 321. Fix: leave null out of replaceChildren.
- CB-20 R. The box reads "Top plane" and is active before any choice. core/doc.js newFeature default, ui/dialog.js:88. Fix: show "Click a plane" until picked.
- CB-3 R. View still flat on Top through Extrude and after OK. Fix: turn to Iso on the first extrude of an untouched view. [MARK: view behaviour, taste]
- CB-4, CB-62 (message) R. The whole-face toast runs x 546-1093, the dialog to 594: its first 48 px are covered. Cause: toast below the dialog and centred on the page. Fix: centre it on the free part of the stage. [MARK: jek/tools/shared if the shared toast is changed; do it in JEKcad's style.css]
- CB-62 (limit) R. 50x30x20, three vertical edges, radius 40: "Up to about 14 mm"; 14.9 is Ready, 15 leaves one edge square. Cause engines/kernel.js:1032-1040, nice() rounds down to 2 figures. Fix: 3 figures.
- CB-15 R. Hole with no sketch: "no sketch chosen"; a click on a face does nothing, unsaid. ui/dialog.js:38-43. Fix: a face click starts a point sketch there, or say what to do.
- CB-18 R. The part's menu has Export STEP, Export STL, Delete part only. ui/panel.js:207. Fix: a Volume and mass row, or a line under Parts.
- CB-19 R. After Hole its sketch stays shown; after Extrude hidden. A sweep's path the same by reading. ui/dialog.js:336. Fix: add hole and f.path. New features only.
- CB-21 R. "only extrudes, revolves, sweeps, lofts and holes ... pattern the part instead". engines/kernel.js:1091-1093. Fix: a second direction and count in Linear pattern. [MARK: file format, optional fields]
- CB-48 R. Mirror's plane box stays "Right plane" and Sketch does not open when Plane 1's row is clicked. ui/panel.js:146 (feature rows only answer 'features'; standard planes go through 130). Fix: a plane feature's row gives fieldPick.
- CB-49 R. No preview of the offset plane; a first face click is selected in the view but the box stays "Top plane"; after a click on the box it is taken. ui/dialog.js:103 (first box active only if empty), kernel.js:1199-1207 (plane left out). Fix: activate the first box; send the plane's frame as preview.
- CB-50 R. After End = Up to face the active box is still the regions; the next face click is added to the profile. ui/dialog.js:313. Fix: activate fs-upto.
- CB-58 R for focus. Tab from the name puts focus on the body, the size typed is lost (expression stays 10 mm); Add leaves focus on the body. ui/dialog.js:347-367. Fix: redraw without dropping focus; focus the new name. "What a variable drives" is not shown (read).
- CB-60 R. The Thread list reads "M6" with no pitch (only fine ones have it) and no drill size. ui/dialog.js:38-43. Fix: "M6 x 1, drill 5.0".
- CB-61 R. Symmetric's label is "Depth (below 0: the other way)"; 10 gives -5 to 5, so it is the whole. ui/dialog.js:26. Fix: "Depth, half each side".
- CB-63 R. Delete the sketch: the Extrude row says "its sketch is not there (it failed, or is after the rollback bar)". engines/kernel.js:415. The toast itself is clear. Fix: say "was deleted" when the id is in no feature. The leftover tip did not show in my run.
- CB-13 R (wording): "Extrude sketch regions". page.html. Fix: "Give a closed sketch shape a depth".

### View and lists
- CB-5 R. Help > Mouse and keys opens at scrollTop 410 of 410. Close, at the foot, takes focus. ui/boot.js:89. Fix: scrollTop = 0 after showModal, or focus the heading.
- CB-6 R. Select sits on a second row, y 73-92. [MARK: layout] Fix: shorten labels, or put it in the hint row.
- CB-7 Partly. 40x20x10 on A4: "RIGHT" ends just above the title block's line, not over it; the same with the demo plate. Cause core/drawing.js:437 (name pushed from 6 to 17 below, the layout apparently not told). Fix: count it in the layout. [MARK: layout of saved drawings]
- CB-14 R. Right-drag 250 left, 150 up: upright leans 19 degrees. ui/view3d.js:335-341, deliberate ("as Onshape"). Fix: a turntable option. [MARK: default mouse controls]
- CB-16 R. A 50 mm disc from above is plainly a polygon, about 25 sides. engines/kernel.js:1219-1230 (0.25 rad for faces and edges). Fix: finer angle for edges only, or for round faces on small meshes; a finer face angle makes CB-24 worse (0.1 rad: face mesh 0.42 to about 1.5 s).
- CB-24 R. See "100 holes" below.
- CB-25 Partly. With the part shown it turns about its middle (0 px shift). With a feature's dialog open or during a rebuild the view holds no part ("Parts (0)") and the pivot is only the sketches: the middle moved 11, -6 px on a 60x40x10. J3E's larger swing not reproduced. ui/view3d.js:335-339, 312-316. Fix: keep the last part's bounds as pivot.
- CB-26 R. Double-click on a part's name opens no box though its tip says so: the first click redraws the row (ui/panel.js:192-212, 202). Not in the menu either (207). Right click on a part, a plane or a feature bar button is left to the browser (contextmenu not prevented). Fix: do not redraw on select; add Rename; handle contextmenu.
- CB-52 R for the colour: green set on a selected part leaves it orange (183,112,40) until unselected (13,208,13). ui/view3d.js:217-219. The likeness of the second part's colour is by reading (core/doc.js PART_COLOURS; selection 0xe0892e). Fix: show selection by outline and a light tint. [MARK: default colours of saved parts if the palette changes]
- CB-53 R. 20x15 extruded to 80 with the dialog open, Iso: preview top at y = -1870. A plane at 200 after F: y = -3404. ui/view3d.js:312-316. Fix: include preview and shown planes.
- CB-54 R. The cut face is right, but hidden edges show through it; the hint runs through the bar (bar y 703-736, hint 716-733); no close button. ui/view3d.js:159-162, ui/boot.js:97-119. Fix: clip or hide edges behind the cut face; raise the hint; a close button.
- CB-55 R. Feature rows have an eye (opacity 0 until hover when visible), part rows a dot. ui/panel.js:206. Fix: the eye for both.
- CB-56 R. Extrude's menu: Edit, Rename, Suppress, Roll to here, Move up, Move down, Delete. ui/panel.js:65-72. Fix: "Edit its sketch".
- CB-57 R. Return saves the name but focus stays in the box. io/files.js:175-177. Fix: blur on Enter.
- CB-59 R. On an empty page Edit's Undo and Redo are enabled while both arrows are disabled. ui/boot.js:91. Sketch dimensions' picture instead of a tick: page.html, read. Fix: set both from one place.
- CB-64 R for the ellipse: 16 side faces with a line between each. engines/kernel.js:268 (ellipse, spline and text as pieces). Letters by the same line, not run. Fix: hide edges between smooth neighbours in the drawing only; true curves are better. [MARK: saved shape and face names if the curve is changed]
- CB-65 R. The part's box gives volume, area, mass, centre; no overall size. The bounds are already in the mesh. Fix: add x, y, z size.
- CB-66 Not run for the hidden text (the Point button's arrow holds Text and Use model edges, as said); the letter icons are as described (K, N, M).
- CB-68 NOT A FAULT as reported. The upper wall is the inner wall of Boss's own ring (face e2.c1), so Boss lights; the lower wall is Bore's (e3.c1) and lights "Bore, 1 inch". The two faces of one cylinder are not merged. Fix if wanted: in the demo, make Boss from both regions. [MARK: saved part's faces if merging is changed]

### Files, account, tabs
- CB-8 R (read). docs/jekcad/files.md:57 (the table) says "Model; save and open .jekcad files; import STEP: Nothing", line 19 of the same page says changing needs a free account; the README, line 57, also says nothing is needed. The code asks: ui/app.js:29. Fix: both lines.
- CB-9 R (read, not run). No way to stop a job; page/kernel.js:58 kwFail sets KW.failed for good, so the kernel runs on the page until a reload. Fix: restart the worker once; a Stop that ends and restarts it.
- CB-10 R (read). ui/app.js:29: every change asks; page.html marks only shares and exports data-need="account". [MARK: what is free] Fix: chips on the bar, an example to open.
- CB-11 R. About JEKcad, JEKray, JEKion and the website links have no target. page.html. Fix: _blank.
- CB-12 R. New on an empty document: no message, Undo and Save's dot come on. Fix: do nothing, or say "New Part Studio".
- CB-27 R. Insert lists "Part 1" twice, under Part Studio 1 and 2. core/doc.js:211-214. Fix: show the studio with the name in mates and the bill. [MARK: shown names of saved parts if the default name changes]
- CB-28 R exactly. Slider along z, Iso, 50 px down: the part moves 33.3 px, twice. ui/assembly.js:600 moves in the plane of the screen and the solver projects that onto the axis (0.816 squared). Fix: for a part free along one axis, move by the screen projection, as the arrow handle does (:581-586).
- CB-29 R for the row: "Slider 1 - Part 1 to Part 1", limits only as the word "limited" in the tip, no position. ui/assembly.js:475. "Turn about Z" at the foot not looked at.
- CB-30 R. Title still "Part Studio 1" with Assembly 1 and Drawing 1 open. It is the document's name, first set from the tab. io/files.js:58. Fix: first name "Untitled". [MARK: default document name]

### 100 holes (CB-24)
grid10.json, 100 points and one Hole, unthrottled four-core box. In the page: 0.6 to 1.2 s a change; editing the plate's depth 0.7 s. Kernel alone in Node, warm, about 0.8 s:
- face mesh (ReplicadMeshExtractor, kernel.js:1221) 0.40-0.42 s, about half
- cutting the 100 tools from the plate 0.14-0.17 s; joining the 100 tools first 0.03 s
- validity checks 0.04-0.05 s; volume and area 0.04-0.05 s; edge mesh under 0.01 s; the rest is making tools, naming and copies
As J3E built it (ten holes, then a pattern of ten): 1.1 s, because each copy is cut one after another. J3E's 4 s was at half speed on a shared box, which I did not time.
During an edit of Extrude 1 the page showed no part and "Parts (0)" for the whole rebuild (0.95 s).
Fixes: fuse a pattern's copies and cut once (kernel.js, pattern) [MARK: could change face order or names]; mesh angle 0.5 rad cut the face mesh to 0.14 s but coarsens curves (against CB-16), so mesh flat faces coarse and round ones fine if the extractor allows; keep the last part drawn, dimmed, until the new one arrives; show the step's name.

### Other faults I saw
1. Revolve accepts a zero-volume result as "Makes 1 part" (CB-51's case): no feature checks for an empty or zero solid (also CB-1, CB-35). One general check would cover all three.
2. Hole has no Opposite direction.
3. View keys 1-7 act while a shape is being drawn.
4. The File menu puts "Ctrl+S" beside "Save as .jekcad" (read: page.html).
5. Over 240 solver variables nothing is shown as defined, unsaid (read: core/sketch.js:420-446).

### Not reached or only read
Read only: CB-8, 9, 10. Not run: CB-66's hidden text, CB-39 Symmetric, CB-64 letters, CB-35 with Opposite direction, CB-19 sweep path, CB-29 panel, CB-63's leftover tip, CB-24 at half speed.

### Kept for the owner (nothing of these is changed until they answer)

CB-1 (which way a new hole goes), CB-3, CB-6, CB-7, CB-10, CB-14, CB-17, CB-21, CB-23 (where the bar's boxes and buttons stand), CB-30, CB-36 (keeping the sizes at a corner that is cut), CB-38 and CB-41 (clicks that add, a menu on the right button), CB-43, CB-44, CB-47, CB-52, and cutting a pattern in one go (CB-24).

## Fixed, 24 Dec 2026 (each with a test; the commits carry the numbers)
In full: CB-2, 4, 5, 8, 9, 11, 12, 13, 15, 16, 18, 19, 20, 22, 25, 26, 27, 28, 29, 31, 32, 33, 34, 35, 37, 39, 40, 42, 45, 46, 48 to 51, 53 to 65,
67, and CB-24 (100 holes: 0.78 s to 0.55 s a change, the last part kept on screen meanwhile).
In part, the rest being the owner's: CB-1 (a hole that misses or stops short is warned of; which way it goes is as it was), CB-23 (a
cancelled sketch can be brought back; the bar still wraps), CB-36 (the sizes taken away are named; they are still taken away), CB-38
(the words say Shift+click), CB-41 (Edit › Delete). Not faults: CB-68, CB-69. Open: CB-66.

Still to look at: a feature on some chamfered faces may go the wrong way (`faceFrame` gives a reversed normal: read, not
reproduced). CB-28 covers a part on one line; planar mates and longer chains lag as before.

For the owner, besides the list above: the Delete key now deletes the feature picked in the list, as Edit › Delete does (Undo brings it back);
a mate's point on a free-form face (an ellipse's side) can stand up to 0.12 mm from where it was, the mesh being finer.

## Batch 2, 24 Dec 2026 (18 visits, parts D to F, and B3E B7D C8E C7S again), at 23b24b4
No page errors; every figure that could be worked out by hand agreed. E3N finished in part. On the repeats the fixes to CB-1, 31, 32, 35, 40,
41, 45, 46 and 18 held. Seen again, all kept for the owner: CB-3, CB-14, CB-17, CB-21's kin, CB-23 (the bar wraps: B3E F4S), CB-30 (six
people), CB-38, CB-43, CB-47, CB-52.

| | Reported | By |
|---|---|---|
| CB-70 | **Drawing: a hole's centre mark cannot be dimensioned to**; no word of it. A click near it takes the rim (19 for 15) or a corner's R6 | E1S E1E E3N E4D |
| CB-71 | **Drawing: a fillet's arc is picked as a whole unseen circle**, which passes by other holes and wins over them | E1S E1E |
| CB-72 | **Drawing's title block: leaving a changed box loses the box clicked next**, and the typing in it, unsaid; Tab too | E1S E1E E3N |
| CB-73 | Drawing: corners of a section that can be seen are not taken, unsaid; points that are not drawn are | E1S E1E |
| CB-74 | A Section across the view needs Shift held, said only after a click that missed; no button for it; one click cuts | E1S E1E E2E |
| CB-75 | A drawing's tool shows neither that it is on nor what to click | E1E E2E E5S |
| CB-76 | Big circles in a drawing are polygons of about 32 sides | E2E E6E |
| CB-77 | Balloon: nothing in the isometric view is taken, unsaid | E5S |
| CB-78 | A dimension's After it and Tolerance: Return does nothing, words not applied are lost; 0.1 with Tolerance at None is dropped, unsaid | E1E E2E |
| CB-79 | A leader strikes through a diameter that has words after it | E1E |
| CB-80 | Undo in a drawing puts the zoom back to fit | E1S E4D |
| CB-81 | A drawing's files are named "Drawing 1", not by the title or the document; the title block's material is empty though the part has one | E1S E1E E2E E3N E6E |
| CB-82 | A note is typed in the browser's own box, "\n starts a new line" | E2E E3N |
| CB-83 | Bill of materials on the sheet is laid over a view | E5S |
| CB-84 | Section A-A stands 2 mm out of line with its view | E2E |
| CB-85 | Adding a sheet moves Rename's button to where the bin then is; a letter T for Rename | E6E |
| CB-86 | **A sketch or a click on a face took a plane hidden behind it** (the Top plane behind a solid's face; Front at the word "Top") | D2N E5S |
| CB-87 | Names in the bill of materials carry the studio's name though they differ already (from the fix of CB-27) | D3E D6E E5S |
| CB-88 | Interference: the row is cut off before its volume, with no tip, and the panel cannot be made wider | D3E |
| CB-89 | A mate shows nothing until Mate is pressed; Flip is a guess; Slider does not say which way or from where | D3E D4S D6E |
| CB-90 | The browser's menu on rows of an assembly; nothing on a part in the view | D2N D3E D7N |
| CB-91 | A mate's flip arrows are lit when it is not flipped, and gone when it is | D5D |
| CB-92 | Bill of materials: "Mass" is the line's total, unsaid | D6E |
| CB-93 | A part's place is typed at the foot of a scrolled panel, not saying of which point | D7N D6E |
| CB-94 | Sketch: a drag that moves nothing makes an Undo step and throws Redo away | B7D |
| CB-95 | Sketch: the warning of a dimension stays after the dimension is undone | B7D |
| CB-96 | Curvature between an arc and a spline: the spline now doubles back in a cusp | B3E |
| CB-97 | A box round line ends chooses none of them | B3E |
| CB-98 | The dimension tool does not say what to click | E3N B7D C7S |
| CB-99 | A face picked while its part is selected is added to it, and "Minimum distance 0 mm" leads | F1E D6E |
| CB-100 | A refused import leaves a failed feature; "STEP file" over an STL; .txt told it is not a STEP file | F3D |
| CB-101 | An imported part is "Part 1", not the file's name; an export's name cannot be given | F2N F5E |
| CB-102 | Import opens "My benches" first (a shared dialog: jek/tools/shared) | F1E F2N F3D F5E |
| CB-103 | A cut shows neither its depth nor its way before OK | F5E |
| CB-104 | A picture put in a sketch is mostly off the screen | F4S |
| CB-105 | Nothing in the File menu says a DXF goes in through a sketch | F4S |
| CB-106 | Undo from a Part Studio takes back a drawing's step on another tab, unsaid | E4D |
| CB-107 | New asks by the browser's own box, with no Save in it | F1E |
| CB-108 | While a pattern is edited, the volume is of the part before it, unsaid | C7S |
| CB-109 | "Up to face": the way could be worked out from the face (new features only) | C8E |

## Verdicts on CB-70 to CB-109 (24 Dec 2026, by an agent that did not find them, on 23b24b4)

JEKcad QA, batch 2 (CB-70 to CB-109): what I saw myself. Playwright, 1366x768, real mouse and keys, frozen copy /tmp/site.
All 40 were looked at. Nothing in the repo was changed. Paths are under jek/tools/jekcad/src.
Demo = lens-mount-plate. [MARK: ...] = the fix changes something the owner must agree to. Fixes are suggestions, none was tried.

COUNT: 37 reproduced; 3 partly (CB-86, 96, 104: true, but not quite as claimed); 0 dismissed.
Weaker basis: CB-101 (name field) and the "from where" of CB-89 (Slider) rest on reading the code; CB-90 is from contextmenu events, since the browser's own menu cannot be seen in Playwright.

== BOLD ONES ==
CB-70 REPRODUCED. Demo drawing, Dimension, click a hole's centre mark: R6 of the corner fillet is added; zoomed in: nothing. With a first corner picked, a click on the centre does nothing, unsaid. Plate 60x40, hole at 15,25: a click 2 px right of the centre takes the rim's seam point, 19 for 15.
  Cause: ui/drawing.js drwSnap (~186-206) has no centre snap and takes seam vertices; drwUp returns silently if the snap is not a vertex.
  Fix: a 'centre' snap usable as an end of a length; leave out seam vertices of full circles; say so when a click is refused. [MARK: file format, a length dimension whose end is a round edge's centre]
CB-71 REPRODUCED. Click where the undrawn rest of an R6 fillet's circle would be: R6 added, winning over a hole centre 1.5 mm away.
  Cause: drawing.js ~203 measures to the whole circle; mark() highlights the whole circle as well. Fix: measure to, and highlight, the drawn arc only.
CB-72 REPRODUCED, worse than claimed. Type in Title, click Drawn by (or Tab): focus falls to the page and the typing is lost. The lost letters then act as shortcuts: "mild steel" switched on Dimension by its d. (By reading: Delete/Backspace would delete a chosen dimension.)
  Cause: drawing.js renderDrw rebuilds the panel (replaceChildren) on every change. Fix: keep focus, caret and scroll across renderDrw, or do not rebuild for title-block changes.
CB-86 PARTLY. A click truly on a face always took the face (shaded with edges, shaded, hidden, edges).
  a) E5S replayed: the click was about 1.7 px OUTSIDE the disc's rim (64.3 px from its centre, rim at 62.6), and within 8 px of the hidden Top plane's border, so Top was taken. Rule: a plane is taken only when the pointer is off every face AND inside a plane's square or within 8 px of its border; borders hidden behind the solid count, and nothing says which was taken. Cause: ui/sketcher.js:1136-1147 via ui/pointer.js:28.
     Fix: just off a face (6-8 px) take the face; ignore plane borders hidden by a solid; say which plane or face was taken.
  b) D2N REPRODUCED: Sketch, click the word "Top": the sketch goes on Front (the label overlaps Front's sheet and nearest-the-eye wins, sketcher.js:1141-1146, label drawn at 1183). Fix: hit-test the labels first.

== faceFrame (code claim): REPRODUCED, the most serious thing here ==
40x20x10 block, chamfer each of the 12 edges in turn: 11 of 12 chamfer faces get a reversed normal. A mirrored extrude's end face is reversed too. Demo plate (no chamfers): 0 of 11.
By hand: chamfer the edge at (40,y,10) by 6 mm, click the chamfer face, Sketch: the view looks at it from behind. Circle 4 mm, Extrude Add 3: volume stays 7640 (should be +37.7); Remove 3: stays 7640 (should be -37.7); status "Ready", no warning. The chamfer face itself, Extrude Add 3: 7640 (expected +509.1).
  By reading, N (look straight at), the measured angle, holes and planes on such a face are affected too.
  Cause: engines/kernel.js:226-233 takes Plane().Position().Direction() and ignores a left-handed placement; faceNormalMid (137) does it right.
  Fix: take n from faceNormalMid. [MARK: saved parts' shape. Existing sketches, extrudes, holes and planes on such faces would flip, normal and x axis: use it for new references only, by a flag, or by the owner's decision]

== DRAWINGS ==
CB-73 REPRODUCED. Section through x=-30 of the demo: none of the cut's corners is taken; undrawn seam and fillet points are. Cause: drawing.js drwRegen ~80-98, snaps only from the uncut part's vertices. Fix: snap only to ends of drawn lines, and say a cut's corner cannot be held to; or give it a reference. [MARK: file format, if a reference]
CB-74 REPRODUCED. Shift is said only in the tooltip and in the toast after a click that missed; one click cuts. Fix: say it on choosing the tool; an Across toggle. [MARK: layout, if a button]
CB-75 REPRODUCED. Class 'on' is set but style.css:12-14 has no rule for .cad-fbtn.on; #hint is hidden in a drawing (style.css:36). Fix: that style, aria-pressed, a hint per tool.
CB-76 REPRODUCED. Every curved edge is 32 segments, in the PDF and DXF too: 0.087 mm flat at R18, visible at 2:1. Cause: kernel.js:1512 (section rings 24, ~1487). Fix: number of segments by size (sagitta 0.01 mm or less). Saved drawings only get smoother.
CB-77 REPRODUCED. drwSnap skips v.dir === 'iso'; the toast still says "in a view". Fix: take corners in the isometric for balloons and notes, or say it cannot.
CB-78 REPRODUCED. THRU + Enter: nothing, and lost at the next change; 0.1 with Tolerance None + Apply: dropped, unsaid. Cause: drawing.js tolBox/setTol. Fix: Enter and leaving the box apply; a value typed under None makes it +/-.
CB-79 REPRODUCED. "Ø25.4 THRU" placed left: the line runs through THRU. Cause: core/drawing.js dimGeom places by the bare number's width, drawSheet centres the longer text. Fix: shift by the extra width. [MARK: moves text in saved drawings]
CB-80 REPRODUCED. Ctrl+Z or Redo puts the zoom back to fit, and drops the chosen tool. Cause: ui/app.js:79 emits 'tab', drawing.js:539 resets the camera. Fix: reset only if the active tab or sheet changed.
CB-81 REPRODUCED. Titled "Lens mount plate", files are Drawing 1.pdf/.dxf; Material blank though the part is Aluminium 6061. Cause: io/files.js exportPdf/exportDxf; core/drawing.js drawSheet. Fix: name by title, else document + drawing; material from the one part. [MARK: material would change saved title blocks: new drawings only, or a placeholder]
CB-82 REPRODUCED. Browser prompt() with "\n starts a new line" (drwUp note, editNote). Fix: our own small text area.
CB-83 REPRODUCED. 40x20x10 block, A4, parts list on: it lies on the RIGHT view's label (the view itself just clears it). Cause: core/drawing.js layoutOf does not keep the list's height from the main views. [MARK: layout of saved drawings]
CB-84 REPRODUCED. Section at sheet y 87, its Top view at 89. Cause: layoutOf's 3 mm grid with no lining-up. Fix: line it up with its parent when free. [MARK: layout of saved drawings]
CB-85 REPRODUCED. After adding a sheet, Delete stands exactly where Rename was; Rename has Note's T. Fix: always show the bin (greyed with one sheet), a pencil for Rename. [MARK: app layout, small]
CB-106 REPRODUCED. Overall sizes in a drawing, go to the Part Studio, Ctrl+Z: the drawing's 4 dimensions go, tab stays, no word. Cause: ui/app.js stepTo. Fix: say "Undid a step in Drawing 1", or go to that tab.

== ASSEMBLIES (two studios, Block and Pin) ==
CB-87 REPRODUCED. "Block (Part Studio 1)", "Pin (Part Studio 2)" in list, bill and mates. Cause: ui/assembly.js:77 'many' and studioOf (68) add it whenever there are 2 studios. Fix: only where two names are equal. [MARK: the same bomOf fills the bill on saved drawings and the CSV, so their wording changes]
CB-88 REPRODUCED. Row needs 360 px, has 249, cut by an ellipsis before the volume, no title. Cause: style.css:66, assembly.js:514. Fix: let the row wrap (as mates do, style.css:43) or put the volume first; add a title.
CB-89 REPRODUCED. Both faces chosen: the part does not move until Mate is pressed; Flip says only "the other way round". Slider's text is "Leaves the part sliding along the axis" (read in assembly.js:432, not tried). Fix: preview with both picks made; draw the axis with an arrow.
CB-90 REPRODUCED. Right-click on a part's row or the bill: default not prevented, so the browser's menu; on a part in the view: prevented, nothing shown. Only mates have a menu. Fix: the row's menu (rename, fix, hide, delete) in both places.
CB-91 REPRODUCED. Not flipped: orange, always shown; flipped: grey and invisible until hover. Cause: assembly.js:491 passes !m.flip as 'off', which style.css:81,85 draws orange. The pin (fix in place) is inverted the same way. Fix: pass m.flip, with an 'on' class for these.
CB-92 REPRODUCED. 2 pins: 12.723 g under "Mass" (one is 6.362). Cause: assembly.js:525. Fix: head it "Total mass", or show each and total. [MARK: the CSV's heading, if changed too]
CB-93 REPRODUCED. "Place of Pin" is the last section, under the bill and mates; it does not say the figures are of the part's own origin. Cause: assembly.js:506. Fix: say "of its studio's origin"; put it under the parts list. [MARK: app layout, if moved]

== SKETCH ==
CB-94 REPRODUCED. Fully defined rectangle, one step in Redo; drag its fixed corner: undo/redo 1/1 becomes 2/0, corner where it was; the next Ctrl+Z visibly does nothing. Cause: ui/sketcher.js:689 keep() at the first move, 831 never checks. Fix: on release, unkeep() if stateNow() is the same.
CB-95 REPRODUCED. A second 40 on the opposite side, Ctrl+Z: dimension goes, the "adds nothing" toast stays. Cause: sketcher.js:1071 toast, sketchStep (144) does not clear it. Fix: hide the toast on undo.
CB-96 PARTLY: it doubles back, but it is not from the curvature. Arc, then a spline from its end drawn up and away: K leaves the spline starting at (0.087, 0.996), the arc running out at (-0.088, -0.996), dot product -1: exactly reversed, a cusp. Tangent alone does the same. Spline first drawn the arc's way (dot +0.91): dot +1, smooth. So it takes whichever way is nearer as drawn; "now" (a regression) I did not check.
  Cause: core/sketch.js, 'tangent' between a spline's end and an arc uses a dot product with the radius only, so both ways satisfy it. Curvature takes its sign from that way.
  Fix: for a spline's end at an arc's own end, also ask that it leaves the way the arc runs out. [MARK: saved sketches' shape and file format: a flag on new constraints only. Not an automatic constraint]
CB-97 REPRODUCED. A box round one end of each of two lines chooses nothing, dragged either way; round whole lines it takes both. Cause: sketcher.js:837 whole shapes only. Fix: take points inside the box whose shape is not wholly in it. [MARK: changes what a box selects; owner's call]
CB-98 REPRODUCED. Hint with Dimension on: "Not fully defined: blue can still move · Right-click or Esc: back to Select · Double-click a dimension to change it". Cause: sketcher.js:137. Fix: "Click a line, a circle, or two things, then where the size goes".

== 3D AND FILES ==
CB-99 REPRODUCED. Click Part 1 in the list, then its top face: both chosen, "Minimum distance 0 mm" leads. Cause: ui/pointer.js:44-49 always adds; core/measure.js:72. Fix: a face, edge or corner picked on a part chosen whole replaces that part. [MARK: default mouse behaviour, narrowly]
CB-100 REPRODUCED. broken.stl, open.stl, empty.step, notes.txt: each leaves a failed feature (4 in a row); open.stl's box is headed "STEP file"; notes.txt is told "not a STEP file". Cause: io/files.js importStep (from 100) puts the feature in before reading it; ui/dialog.js:59 label. Fix: on failure take the feature and its undo step back; label "File"; "JEKcad reads STEP and STL files".
CB-101 REPRODUCED. cube.stl, block.step: features "Import cube", "Import block", parts "Part 1", "Part 2"; export is "Part 1.stl", no name asked. Fix: name a new import's one part by the file (renaming a part already names its export). [New imports only]
CB-102 REPRODUCED (signed in, against a made-up local account). Opens "Import a STEP or STL file / My benches / Nothing of these kinds here..." with "From this computer..." at the foot. Signed out: the computer's own dialog at once. Cause: jek/tools/shared/io/my-files.js:143. [MARK: jek/tools/shared, all apps] Fix: make "From this computer" first and prominent.
CB-103 REPRODUCED. Sketch on a block's top, Extrude, Remove, 4 mm, iso view: only the flat circle is tinted, nothing shows depth or way. Cause: ui/view3d.js previewShown (217-231): the red tool is drawn but depth-tested, so hidden inside the solid. Fix: draw a cut's edges with depthTest off, and an arrow.
CB-104 PARTLY. New document: nearly all of the picture shows (23 px off the top, 6 px off the right). With a 10x10 block in the view first: it reaches x 5799, y -3063 in a 1094x691 view, so most is off. Cause: sketcher.js:1352, always 100 mm, no fit. Fix: fit the view to it once it is in.
CB-105 REPRODUCED. File says "Import STEP or STL..."; its tooltip does not mention DXF; a DXF forced into it is told "not a STEP file". Fix: a tooltip line, and that message, "a DXF goes into a sketch: Sketch, Insert a DXF drawing".
CB-107 REPRODUCED. Browser confirm(), OK/Cancel only (io/files.js:68). Also on deleting a sheet (drawing.js:530) and a tab (assembly.js:183). Fix: our own dialog with Save, Start new, Cancel.
CB-108 REPRODUCED. 3 blocks of 500 patterned; edit the pattern: Parts (1), 500 mm³, no word. Cause: ui/app.js:94-99 regenOpts stops before the feature being edited. Fix: a line in the measure box, "Before Linear pattern 1".
CB-109 REPRODUCED. Plane 25 mm above the base, circle on it, Extrude, Up to face, the block's top (z 10): "it makes nothing... or the opposite direction"; OK still makes a failed feature. (Now said; C8E's first visit had "Ready".) Cause: kernel.js:684, the way comes from flip alone. Fix: in the dialog, when the face is picked for a new feature, set flip by the side it is on. Set there, saved parts do not change.

== FURTHER FAULTS SEEN ==
A. A region of a shown sketch hidden BEHIND a solid beats the visible face: block with a shown circle sketch on Top, click the block's top over it: the sketch region is selected. Cause: pointer.js:37 (23 for Extrude). Fix: the region wins only if in front of, or on, the face.
B. Drawing, Dimension on the end of a fillet: the fillet's edge wins over the corner at a tie, R6 instead of a corner. Cause: drwSnap's edge test. Fix: prefer the corner at a tie.
C. Assembly: the pin icon is inverted as flip is (see CB-91).
D. OK on an extrude that says "it makes nothing" is accepted and leaves a failed feature (see CB-109).

NOT DONE: no fix tried; no check of whether CB-96 is new since an earlier build; Slider's direction not tried by hand; no window size but 1366x768, except the E5S replay.
Scripts and screenshots: /tmp/claude-0/s/936684491393/scratchpad/repro2 (shots/).

### Numbered from the verdicts

CB-110: **on most chamfered faces (11 of the 12 edges of a block tried), and a mirrored extrude's end, a sketch looks from behind and an
extrude goes the wrong way**, "Ready", changing nothing. CB-111: a shown sketch's region hidden behind a solid wins over the visible face.
CB-112: a drawing's Dimension at the end of a fillet takes the R and not the corner. CB-113: an assembly's pin is lit the wrong way round, as
CB-91. CB-114: OK is taken on an extrude that says it makes nothing.

### Kept for the owner

CB-110 (saved parts would turn; until then an extrude that changes nothing is warned of), CB-70 and CB-73 (a drawing's dimension held to a
hole's centre or a cut's corner: an addition to the file format), CB-74's button, CB-79, 83, 84 (drawings already saved would move), CB-85, CB-93's place,
CB-96 (a flag on new constraints), CB-97, CB-99, CB-102 (shared), and the material in CB-81.

**Decided by the owner, 24 Dec 2026:** fixes may add optional fields to the .jekcad format, files saved before opening exactly as they did.
That frees CB-21 (a second direction), CB-47 (where a dimension stands), CB-70 and CB-73 (a drawing's dimension held to a centre or a cut's
corner), CB-96 and CB-110 (new constraints and new sketches only, by a flag; saved parts do not turn).

## Fixed from batch 2, 24 Dec 2026 (each with a test)
In full: CB-71, 72, 75 to 78, 80, 82, 86 to 92, 94, 95, 98, 100, 103 to 106, 107 to 109, 111 to 114.
In part: CB-70 and CB-73 (refused with a word; the rest in hand), CB-74 (said on choosing the tool; no button), CB-81 (file names; not the
material), CB-93 (words), CB-101 (new imports; no name asked at export), CB-110 (a feature that changes nothing is warned of).
CB-96 is older than the campaign: the same cusp at 465c943.
In hand since the owner's word on optional fields: CB-21, 47, 70, 73, 96, 110.

CB-115: the sketch's Picture panel stays when the sketch is cancelled and can cover a dialog. CB-116: a second click of a double-click on a
note in a drawing's panel misses, the row having moved. Both found by fixers, open.
For the owner: Return in the Save / Start new / Cancel dialog goes on, as the browser's box did; the "Total mass" heading is on the
screen, the CSV's still "Mass".

CB-70 and CB-73 are done in full with the new optional fields, but for cut corners the program cannot tell apart for certain (on a bevel round
a hole, sweeps, lofts and drafts, a 118° countersink), which are refused as before.
**CB-117** (found by a fixer, open): a drawing's Ø or R on a Hole feature is held to the hole by its place in the list, so moving one hole past
another, or deleting one, moves it to a different hole, unsaid. New ones could be held by the hole's sketch point, as centres are now;
saved ones cannot be told apart. CB-118: a countersink's sloping line cannot be chosen for an angle.

## Speed, 24 Dec 2026, at 0b18e20 (`node speed.mjs`; another job was at work on the machine, so to be measured again when it is quiet)
Opening 0.6 s (local copy). Dragging: 17 ms a frame up to 240 shapes, the longest freeze 77 ms at 60 shapes, 185 ms at 120.
One size changed: the lens mount plate 0.21 s, a plate with 100 holes 0.53 s, with 400 holes 3.2 s (over 2 s, but it says
what it is doing and can be stopped).
**CB-119** (measured, open): dragging one shape in a sketch of 240 freezes the page once for 1.4 s (target 0.5 s).

Fixed since, 24 Dec 2026, merged at 5faf8d7 or just after, with tests: CB-21, CB-47, CB-96 and CB-110 in full (CB-96 and CB-110 for what is
new; a saved sketch on such a face turns when its face is chosen again), CB-115. The three saved files compared open as they did.
For the owner: an offer on old sketches of inward chamfers to turn them outwards? And the release notes, not yet written.

## Batch 3, first five of 24 (G1S to G5N), 24 Dec 2026, at 5faf8d7
Stopped at 70% of the five-hour allowance; still to run: G6D G7D H1S H2E H3S H4E H5N H6D I1S I1E I2E I3N I4D I5S J1D J2S J4E J5S J6E, then 6 repeats.
No page errors; every figure agreed; files, versions, forks and links gave back what went in. Seen again: CB-10 (G5N), CB-99 (G5N).

| | Reported | By |
|---|---|---|
| CB-120 | **A page left or loaded again in the middle of a sketch loses the sketch**, with no question before and no word after | G2D |
| CB-121 | The dot at Save: there on a file just opened and on an empty document; gone after a reload though nothing was saved; its tip does not say what it means | G1S G2D G4S G5N |
| CB-122 | Work brought back after a reload is not said to have been | G2D |
| CB-123 | "Earlier versions" and "History of this Part Studio": the same clock, the difference unsaid; versions told apart only by time | G2D G3S |
| CB-124 | Save as .jekcad does not ask a name; New asks to save what has just been saved | G1S |
| CB-125 | A document changed in the cloud showed the dot for over 13 s with no word (shared: cloud-save) | G3S |
| CB-126 | Fork: the word, and the browser's own box to name it (shared, perhaps) | G3S |
| CB-127 | A double-click on a document in the cloud list opens it, and the second click falls on the part, which goes into editing (JEKsuite) | G3S |
| CB-128 | A shared link: nothing lasting says it is a copy, nor plainly that later changes do not show; its Delete comes under the pointer as Make a link is pressed | G4S |
| CB-129 | Signed out: "Editing Plate" is said while the account box refuses it; the part menu's exports and Import have no mark; Share's box is headed "Exporting needs…"; Pro is not explained | G5N |
| CB-130 | The measure box stays after the selection is cleared | G5N D5D |
| CB-131 | A part being renamed pushes the row's buttons on to another line; colour is not in the part's menu | G1S |
| CB-132 | The hint wraps over the part in a sketch and is hard to read | G2D |
| CB-133 | JEKsuite's "Sign in" is cut at both sides at 1366 wide (JEKsuite: for its owner) | G5N |

## Batch 3, the other 19, 24 Dec 2026, at 5faf8d7
All 70 visits are done. No page errors; every volume, area and size agreed with the arithmetic. Seen again: CB-10 (H5N), CB-99, CB-121 (H5N G6D),
CB-123 (H1S H5N), CB-124 (H1S), CB-125 (G6D), CB-126 (H1S), CB-129 (H5N), CB-131 (G7D H4E), CB-132 (I4D J5S), CB-133 (H3S H5N), CB-38/41 (H4E J6E J2S).

| | Reported | By |
|---|---|---|
| CB-134 | **A point dimensioned to an edge brought in from the model is thrown metres away along the edge** (typed 15, a 1 mm move wanted) and is lost from sight | I1S I1E |
| CB-135 | **Holes dimensioned from the part's free end stay behind when the part is made longer**: the copy of that edge stays at the old place, the other two follow; the sketch still says fully defined | I1S |
| CB-136 | **Compare says "No difference" between versions 9600 and 30000 mm³** (JEKsuite, with JEKcad's comparison) | G6D |
| CB-137 | **A double-click on OK goes through to the part behind and opens another feature for editing**; on "Sketch on this face" it places a point; two points can lie in one spot unseen, and the hole warning then blames the plane | J6E |
| CB-138 | An empty undo step: after a feature opened and closed with OK unchanged, and between a depth and a rename | G7D J6E |
| CB-139 | **A hole wider than the part leaves no part: "Ready" before, no word after**. A draft of 1e9° and a depth of 1e9 say "Makes 1 part" | J1D |
| CB-140 | OK is taken with a value the panel is refusing (depth 0, a pattern of nothing): a failed feature is left | J1D J6E |
| CB-141 | Offset by 0 lays a second line on the first | J1D |
| CB-142 | A red message stays after the value is put right; 12,5 is refused without saying to write 12.5; 1e9 for a side is taken without a sign | J1D |
| CB-143 | Clearing a panel's box leaves it deaf; a sketch cannot be chosen from the list in Hole or Extrude, nor a feature on a pattern opened again, and nothing says so | I1E J2S I2E J6E |
| CB-144 | A second Hole takes the sketch already drilled, forgets the type and size, and gives the wrong reason in its warning | I1E |
| CB-145 | Hole wants a sketch with points and its panel offers no way to make one (seven visits of eleven that drilled) | G7D I1S I1E I5S J1D J5S J6E |
| CB-146 | A sketch dimension's box opens before it is placed: the placing click accepts the measured value; sideways or upright cannot be chosen first | I1S I3N I4D I5S |
| CB-147 | Suppressed sketch: "it failed, or is after the rollback bar"; the fillet's refusal at 1e9 blames the edges | H4E J1D |
| CB-148 | "Deleted … Undo brings it back" stays after Undo; "Open the newest" goes on a timer | H3S H4E G6D |
| CB-149 | Edges only: black on near-black in the dark theme | H2E |
| CB-150 | Section view opens exactly on a face and cuts nothing (speckled); its offset cannot be typed; two parts' cut faces look like one | H2E I2E |
| CB-151 | The browser's own menu on the view cube and the + beside the tabs | H2E H4E |
| CB-152 | The view cube: dragging does not turn the view; a narrow face reads "ight"; the welcome covers two arrows on a small screen | H2E J5S |
| CB-153 | View: "Sketch dimensions" shows its state unlike the others; Normal to with nothing chosen says nothing | H2E |
| CB-154 | An edge lying in a face reads Angle 90° | H3S |
| CB-155 | Mouse and keys says the filter is top right; it is Select, top left | H3S |
| CB-156 | Move up and Move down greyed without a reason; History greyed without one | H4E H1S H5N |
| CB-157 | Cancel of a sketch leaves the view turned | H4E |
| CB-158 | A tab's menu has no Rename; a plane made by hand has no "Sketch on it" | H4E |
| CB-159 | Sketch bar: an arrow stays dark after its menu closes; the centre line goes on into a next one; the first point of the 3-point circle goes from sight | H6D |
| CB-160 | Splitting a line leaves the tangent mark on the half that no longer touches the arc | H6D |
| CB-161 | "Use" on a round part's edge seen side on: 16 pieces on one line | H6D |
| CB-162 | **Sketches of 77 to 95 shapes: dragging trails and stands still up to 0.3 s; "Too many shapes to work out whether the sketch is fully defined"**; a circular pattern 1 s with no sign | J4E H6D |
| CB-163 | Extrude of three nested outlines: "3 regions" leaves the ring out and makes two parts | I2E |
| CB-164 | A corner tied to the solid wears the same anchor as Fix | I2E I4D |
| CB-165 | Export as STL… / STEP… from the menu asks nothing, says nothing of units | H4E I2E I3N |
| CB-166 | A new drawing "To fit" is far smaller than fits (1:5 where 1:2 does); Overall sizes gives one width twice, pushes a label on to the title block; a side view dragged goes out of line; the sheet is not fitted again as the side panel goes and comes | I1S I4D J5S |
| CB-167 | Small screens: a feature's panel is taller than the view, OK cut along its edge, and covers the part to be picked | J5S |
| CB-168 | A rectangle's first size box has no name | G3S H1S J1D |
| CB-169 | Picking a sketch tool changes the bar from two rows to one and moves the drawing under the pointer | I1S |
| CB-170 | A cloud picture made while the part is selected is orange; undo is cleared without a word as a newer version is taken | G6D |
| CB-171 | A second Return finishes the sketch without a word; the page's words are selected by a double-click on the list or bar | J6E |
| CB-172 | A sideways drag of the right button rolls the part over, not round its upright axis | I5S J5S |
| CB-173 | A bad variable name's reason appears behind the window's grey | J1D |
| CB-174 | A fillet opened does not light its edge if it is at the back | J2S |
| CB-175 | Chamfer asked at 2 is dimensioned 2.828 | H6D |
| CB-176 | Account window: a hint cut off, initials off centre, team and plan words speak of JEKray (shared: for the owner) | H3S H5N |

## Verdicts on batch 3, by a different agent (first half: sketches, panels, engine)

```
JEKcad QA, batch 3a: what I saw myself. Playwright, 1366x768 unless said, real mouse and keys, frozen copy /tmp/site.
All 24 were looked at, and CB-136 as an extra. Nothing in the repo was changed. Paths are under jek/tools/jekcad/src.
Block = a rectangle sketch on Top, extruded. [MARK: ...] = waits for the owner. Fixes are suggestions; only those that say "tried" were tried (in a copy, in Node).

COUNT: 23 reproduced; 1 partly (CB-163); 0 not reproduced; 0 dismissed. Extra: CB-136 reproduced.

== BOLD ==
CB-134 REPRODUCED. Block 60x40x6, sketch on its top, two points at x 44 one above the other (the second is held Vertical to the first by itself), dimension the first to the right edge (reads 16), type 15: the point goes to [45, 1532]. Points not aligned: correct.
  Cause: core/sketch.js:448 solveNear. Its first pass holds every other point but not the dimensioned one. Point 2 held at x 44 and tied by Vertical fights the 15, and the first point's free height is tied to nothing but rounding noise, so the solver runs along it by metres. solveSketch alone gives the right answer. addCons checks for such jumps (solveHarm); dimensions do not.
  Fix (tried, 3 cases right): hold the dimensioned shape's own points too, weakly (weight about 0.003); and refuse a result that jumps, as addCons does.
  Also: a dimension typed on the model (ui/sketcher.js:1341 modelDimEdit) uses the same solveNear, so by reading it can throw a hole in a finished part. Not tried by hand.
CB-135 REPRODUCED, and it takes an Undo. Same block: dimension a point 15 to the right edge, Ctrl+Z, dimension it again, finish, change 60 to 75. The sketch's copy of the edge stays at 60, the point at 45 (30 from the end); all green, "fully defined". Without the Undo the point goes to 60, correct.
  The reference: the copy of the edge (ref: true), which is named by its two faces in `src`. ui/sketcher.js:1026 dimClick brings it in (refEnt, 282) BEFORE makeDim's keep() (1071), and `src` comes later from the kernel (291). So the undo state holds the edge without `src`; after Undo refEnt finds that same edge and uses it without asking again. engines/kernel.js:585 followRefs skips it, silently.
  A saved file IS affected: the edge is saved without `src` and never follows again (same after a reload).
  Fix: keep() before refEnt; refEnt asks again when the edge it finds has no `src`; a warning on the sketch when an edge is lost. [MARK: mending such edges in files already saved would change saved parts]
CB-137 REPRODUCED. Double-click OK on Extrude: "Editing Extrude 1 (it made this face)" opens. Same on Fillet. Double-click "Sketch on this face": a stray point off the part. Double-click with Point: two points in one spot; Hole then says "2 of the 4 holes remove next to nothing... Put the sketch on the face to drill", a wrong reason.
  Cause: the panel goes on the first click and the second lands on the view: ui/pointer.js pointerdown and dblclick have no guard; ui/dialog.js:463. Wording: engines/kernel.js:1023.
  Fix: ignore a press or double-click on the view when the press before it (about 400 ms) was on a panel or bar; Point on an existing point adds nothing; name coincident points in the warning.
CB-139 REPRODUCED. Block 40x20x10, hole of 60 or 1e9: "Ready", OK, no parts, no warning. Draft 1e9 and depth 1e9: "Makes 1 part" (draft 100: refused).
  Cause: engines/kernel.js:857: when a part vanishes (parts.length < before) the warning is deliberately ''. No limit on the draft.
  Fix: there, "this leaves nothing of Part 1"; refuse a draft of 90 or more.
CB-162 REPRODUCED. J4E's sketch rebuilt from the report (not its file), dragging the hole's centre, 30 moves, each measured twice, ms a move (worst):
    33 shapes 26, 25 (42) | 53: 69, 68 (110) | 77: 79, 72 (128) | 95: 151, 149 (235)
  Where it goes (of total, run 1 / run 2): regions for the shading, 53: 1381 of 1592 / 1376 of 1571; 95: 3201 of 3910 / 3285 of 3920. Solver, 95: 822 / 753. So it is NOT mainly the solver.
  Cause: ui/sketcher.js:1487 drawSketch works out regionsOf(f.ents) at every redraw, uncached (regionsCached is at 1131); core/sketch.js:590 tests every piece with every other. Splines and ellipses are cut fine, so are far worse: 24 shapes, 8 of them splines and 8 ellipses: 0.6 to 0.7 s just to move the mouse, 1.0 to 1.4 s a click.
  Circular pattern (that sketch, 2 shapes x 6): page stands still 2.9 + 0.8 s, then 2.3 + 1.1 s, no sign. The pattern itself is 0.2 ms; the rest is the shading.
  "Too many shapes": core/sketch.js definedKnown, 240 numbers (a line is 4), passed at 77 shapes. Worked out by separate groups (shapes joined by constraints): 1.9 ms at 77 and 95; at 33 and 53, where the whole can be done, the same answer.
  Fix: cache the regions for a redraw that changes nothing; leave the shading out, or as it was, while dragging; definedEnts group by group, the limit on each group.
CB-119 REPRODUCED. Test's 60 rectangles (240 shapes): longest freeze 1262, then 1223 ms; 807 and 784 ms a move. 120 shapes: 210, 212 ms; 138 and 133 a move.
  Where: solver, 23.2 of 23.4 s and 22.7 of 22.9 s (solveCore's own loops 20.8, 20.4 s; shading under 0.2 s). core/sketch.js:413 forms the full matrix over all 960 numbers although one rectangle moves.
  Fix (tried in Node): solve only the group tied to what is dragged: 1240 and 1263 ms become 0.7 and 0.8 ms, positions equal to 2e-15. No help where all 240 shapes are tied together: that needs a sparse matrix.

== PANELS ==
CB-138 REPRODUCED. OK on an unchanged feature: 1 step (Cancel: none). Finish on an unchanged sketch: 1. Rename with Enter: 2 steps; by clicking away: 1. That is the empty step "between a depth and a rename".
  Cause: ui/dialog.js:463 okDialog and ui/sketcher.js:83 finishSketch always checkpoint(). Rename: ui/panel.js:60: checkpoint() redraws the list, which removes the box, whose blur runs done() again before the name is set.
  Fix: no step if nothing differs; a done-once flag, as renamePart has.
CB-140 REPRODUCED. Depth 0, OK: panel closes, red Extrude 1, no part. Linear pattern, OK with nothing chosen: a failed feature. Cause: dialog.js:463 stops only "it makes nothing". Fix: keep a new feature's panel open while its status is an error.
CB-142 REPRODUCED. Dimension box: 1/0, Enter: red toast; 40, Enter: taken, the red toast still there 3.8 s later. Same with the size box. "12,5": "“,” is out of place". A side of 1e9 is taken without a word.
  Cause: ui/sketcher.js:1095 and 784 never take the toast down (bad ones stay 6 s, ui/app.js:169). Fix: toastOff on success; "use a point: 12.5".
  Also: "12,500" is read as 12500 in silence (core/units.js evalExpr), which a user who writes a decimal comma will not expect.
CB-143 REPRODUCED. Hole, clear its sketch: the box is empty and not active; clicking the sketch in the list or its point in the view does nothing. With the box active the view works, the list still does not (nor for Extrude). A reopened pattern's box is inactive too. No message in any of these.
  Cause: ui/dialog.js:394 (clear does not activate), 124 (editFeature activates only regions), ui/panel.js:149 (the list passes on only features and planes). Fix: activate in both; pass sketches too.
CB-144 REPRODUCED. Two point sketches, Hole on the second, then Hole again: it opens on the same, already drilled sketch, Simple 5 mm, and says "the part is not there. Put the sketch on the face to drill".
  Cause: ui/dialog.js:149 prefill does not leave out sketches already used (regions do); kernel.js:1023 wording. Fix: take the last unused one; say "already drilled by Hole 1". [MARK: default controls, for remembering type and size]
CB-145 REPRODUCED. Block, Hole: status only "no sketch chosen", nothing says how to get one; OK leaves a failed Hole 1. (Clicking a face does give a message with a "Sketch on this face" link, dialog.js:358.) Fix: say in the status "click a face to put a sketch with points on it". [MARK: layout, if a button is added]
CB-147 REPRODUCED. Suppress the sketch: "its sketch is not there (it failed, or is after the rollback bar)". Cause: engines/kernel.js:424 (planes: 250). Fix: name it and say suppressed. Fillet 1e9: "cannot be rounded at 1000000000 mm or any size down to 7810000 mm. Choose other edges" while 1600 gets "up to about 25.3 mm". Cause: kernel.js:1101 edgeOpFit halves only 7 times. Fix: start from the part's size.

== SKETCH ==
CB-141 REPRODUCED. A line, Offset 0: a second line on top of it, "Offset by 0 mm". Cause: ui/sketcher.js:390 setTool, core/sketch-tools.js:412. Fix: refuse 0.
CB-146 REPRODUCED. Point at (20, 12), Dimension, point, origin: the box opens at once with 23.3238; the click meant to place it accepts that. No way to a level or upright one except when the two are within 4 px of level. Cause: ui/sketcher.js:1026, 1071; the press commits (1095). Fix: let the mouse place it first, its side choosing level, upright or slant; until then at least do not accept on a click. [MARK: default behaviour of the tool]
CB-159 REPRODUCED, all three. (a) Open the arrows of rectangle, circle and arc in turn, click the view: all three stay black (aria-expanded still true); Esc too. Cause: ui/sketcher.js:1756 hides the other menus without resetting their arrows, and ui/app.js:207 closes by aria-controls, which the arrows lack. Fix: aria-controls on the arrow, and closeMenus there. (b) After two clicks the centre line starts a next one, while the hint says "Click the two ends". It is the Line tool's chain. Fix: end it after two. [MARK: tool behaviour] (c) 3-point circle: after the second click the first point is no longer drawn; the 3-point arc I did not judge. Cause: ui/sketcher.js:522 and drawSketch mark only the last. Fix: draw every clicked point.
CB-160 REPRODUCED. Line with a tangent arc at its end, split the line: "tangent" still names the half away from the arc. The half that touches is held only through "parallel"; delete the first half and the arc's tangent is gone. Cause: core/sketch-tools.js:590 splitEnt. Fix: move it to the half that has the joined end. [MARK: automatic constraints]
CB-161 REPRODUCED. Cylinder of 40, sketch on Front, Use on its top edge: "Used 16 edges", 16 lines on one straight line, overlapping (the edge goes there and back). Cause: engines/kernel.js:1866 edgeShapes, 16 steps for any circle not square to the plane. Fix: a circle seen edge on gives one line; one at a slant an ellipse. [For new uses only; edges brought in already stay]
CB-163 PARTLY. Three nested rectangles, Extrude: the middle ring is left out and it "Makes 2 parts", as said. But mine says "2 regions", not 3; clicking the ring gives 3 regions and 1 part. By design: even-odd, as a plate with a hole and a boss in it. Cause: core/sketch-tools.js:210. Fix: status "1 region left out: click it to add it". [MARK: default regions, if the rule itself is changed]
CB-164 REPRODUCED. A line ended on the block's corner shows the same anchor as Fix. Cause: ui/sketcher.js:1514: the fix on the brought-in corner is drawn like any other. Hovering it gives no tip. Fix: none, or another mark, on `ref` shapes.
CB-168 REPRODUCED. Rectangle, type 4: the box has "Width" only as placeholder and tooltip, hidden by the digit that opened it. Cause: ui/sketcher.js:784 typeSize. Fix: a visible label. (Three users.)
CB-169 REPRODUCED, but not at 1366 and up. At 1280 wide: Select has two rows (74 px), Line, Dimension, Trim one (41): the drawing moves 16 px on the page. Cause: ui/sketcher.js:1735 sketchBar, the Offset, sides and radius boxes. Fix: keep the row's height. [MARK: layout]
CB-171 REPRODUCED. Return takes the last size, a second Return finishes the sketch; no message. Double-click on Finish selects the word "Variables" beneath; on Top, "Front". Cause: ui/sketcher.js:895; no user-select in jekcad/style.css. Fix: toast "Sketch 1 finished"; user-select: none on the bars and lists.
CB-175 REPRODUCED. Chamfer 2 on a 40x30 corner: the cut is right (2 along each line), the dimension shown is the slant, 2.828427. Cause: core/sketch-tools.js:571. Fix: dimension the cut along a line instead. [MARK: automatic dimension]

== EXTRA ==
CB-136 REPRODUCED (Node, not in the page): two files with depth 25 and 8 compare as 0 differences. jek/tools/shared/io/merge.js knows only JEKray's lists.
  Worse: merging a fork of a .jekcad or .jekion gives 0 conflicts and the target unchanged, and by reading, jeksuite/src/ui/home.js:214-270 then says "Merged": the fork's changes are lost without a word. Fix in shared/. [MARK: jek/tools/shared]

NOT DONE: no fix tried in the page; H6D's and J4E's own files are not in their visits, so those sketches are rebuilt; the profiler was on during the timings; the other agent may have been running too.
Scripts and screenshots: /tmp/claude-0/s/936684491393/scratchpad/repro3a (shots/).
```

## Verdicts on batch 3, by a different agent (second half: saving, cloud, views, drawings)

```
JEKcad QA, batch 3 (my 37: CB-66, 116-118, 120-133, 136, 148-158, 165-167, 170, 172-174): what I saw myself. Playwright, 1366x768 unless said, real mouse and keys, frozen copy /tmp/site (its jekcad/src, shared and jeksuite are the same as the branch's), local copy of the accounts API.
Nothing in the repo was changed. Paths are under jek/tools/jekcad/src unless they begin with shared/, jeksuite/, page.html or style.css. [MARK: ...] = the fix waits for the owner. Fixes are suggestions; none was tried.

COUNT: 35 reproduced; 1 partly (CB-132); 1 not a fault (CB-172, by design); 0 not reproduced.
Weaker basis: CB-127 simulated (the second click given to JEKcad's page, not two real windows). CB-151 from contextmenu events. Read, not run: JEKion's comparison (CB-136), CB-124 signed out, "two parts' cut faces look like one" (CB-150).

== BOLD ONES ==
CB-136 REPRODUCED, far worse than claimed. JEKsuite, a document's History, Compare v1 with v5: "No difference" (12000 / 30000 / 9600 mm3; name, colour and a variable changed too).
  Whose: SHARED code. shared/io/merge.js:73 diffProject, shown by shared/ui/diff.js:6, called by jeksuite/src/ui/home.js:203. Its lists (merge.js:11-12 KEYED, SETTINGS) are JEKray's and JEKion's; JEKfilm has its own branch (:19, :76); JEKcad has none.
  How far wrong: I found NO JEKcad change that it sees. Count 0 for a feature's value, a feature deleted, all features deleted, a variable, a part's look, the name, the units, v1 to v2 with tabs.
  WORSE, work is left out: a fork with a depth of 77 mm, "Merge this fork into it..." says "0 changes go in. Nothing clashes."; Merge makes a new version of the target without the 77 mm. By reading, JEKion's own keys (electrodes, ions, detectors) are missed the same way (not run).
  Fix: at once, for a format it does not know, say "cannot be compared" and do not offer Merge; then a jekcad branch (features, variables, parts, tabs by id). [MARK: shared/, JEKsuite]
CB-120 REPRODUCED. Sketch on Top, draw, reload: gone, no question, no word.
  What is kept of an open sketch: NOTHING, at any time (not after 1.5 s, not as the page is hidden, not in Earlier versions, not in the cloud) until Finish. Editing an old sketch: the old one comes back, the changes are gone. A value typed in an open feature panel (33 mm) is lost too. Changing or adding a tab is refused with a word (good).
  Cause: the sketch lives in app.sketch.f and reaches the document only in ui/sketcher.js:83 finishSketch; autosave, pagehide and cloud write app.file. No beforeunload.
  Same cause: (a) File > New with a sketch open says "Undo brings it back": Undo brings the features, not the sketch; in the very first sketch New asks nothing and all is gone (io/files.js:56, 68). (b) The same cloud document in two tabs: sketch open in one, the other saves; on return the newer version is taken, the sketch is gone, Undo is empty. io/cloud.js:46 gives cloudSaver no atWork (JEKray does).
  Fix: keep the open sketch beside the autosave under a key of its own and offer it back; at least a beforeunload. New counts an open sketch as work. atWork: () => !!(app.sketch || app.editing).

== CLOUD, SAVING, ACCOUNT ==
CB-121 REPRODUCED. Dot after File > New and after opening a file; none after a reload though nothing was saved. Cause: openDocData (io/files.js:51) goes through changed(), which sets app.unsaved (ui/app.js:83); restoreSaved (files.js:42) leaves it false. The words are on the dot's own span only (page.html:114). Fix: unsaved=false after open or New; keep the flag with the autosave; put the words in the button's tip.
CB-122 REPRODUCED. Reload: work back, no toast, status empty, Undo empty. Cause: files.js:42. Fix: one line, "Your work from <time> is back".
CB-123 REPRODUCED. page.html:33 and :40 have the same icon. The rows do differ by time, number of features and why. Fix: another icon for one, and "in this browser" / "in the cloud" in the names.
CB-124 REPRODUCED (Pro and free). Ctrl+S downloads at once under the document's name, dot gone; New still asks "Save, then start new". Cause: files.js:68 looks at features.length, not app.unsaved. Fix: do not ask when nothing is unsaved (after CB-121 is put right).
CB-125 REPRODUCED. Dot for 29.6 s after a change, by design (shared/io/cloud-save.js:36, 30 s from the first change); the status line went on saying "Saved to the cloud". Fix: "Changed, saving shortly" from JEKcad's own cloudSay. [MARK: shared/, only if the interval changes]
CB-126 REPRODUCED. prompt() in io/cloud.js:151, the File menu still open behind. JEKcad's own, not shared. Fix: a dialog like JEKsuite's askName; close the menu first.
CB-127 REPRODUCED by simulation. Document opened, then a dblclick's second click on the view at 0, 60, 150, 300 ms: "Editing Extrude 1" each time. Cause: ui/pointer.js:137 takes any dblclick. Fix: only when the first press was on the view too. [MARK only if JEKsuite's cards change instead]
CB-128 REPRODUCED. The friend's page has a toast of about 3.5 s, nothing after; the maker's note does say "as it is now, as a copy of their own". After Make a link, Delete lies under the button's right-hand part (the middle misses it by 6 px) and asks nothing. Cause: io/share.js:80, 95; shared/io/share-links.js:25. Fix: "copy" beside the name on a shared document; Delete asks, or the row goes elsewhere. [MARK: shared/, layout]
CB-129 REPRODUCED, all four. The toast comes before the gate at pointer.js:157; part menu exports, Import and My part studios carry no mark (ui/panel.js:207); Share's box is headed "Exporting needs a free account" (io/cad-account.js:30); JEKrayPro has no explanation or price. Fix: gate first, then the toast; marks with acctMark; a 'share' kind of box.
CB-133 REPRODUCED at 1920, 1366 and 1024 wide, so at any width. Cause: jeksuite/style.css:352 makes #btnAcct 34 px wide with overflow hidden, signed in or not. Fix: that width for .in only. [MARK: JEKsuite]
CB-148 REPRODUCED. Delete, Undo: "Deleted..." stays about 4 s more. "Open the newest" goes after 12 s (ui/app.js:177). Fix: toastOff in stepTo (app.js:67); no timer on that one.
CB-170 REPRODUCED, both. io/cloud.js:165 copies the canvas with the selection's colour; shared/io/cloud-save.js:303 forget() clears Undo and the toast does not say so. Fix: draw once without selection for the picture; say "Undo starts again from here". [MARK: shared/ for the words]

== THE VIEW ==
CB-130 REPRODUCED, 20 of 20: click a face, 0.3 s later click empty space: the box stays with nothing chosen. (Escape right after the click: 8 of 20.) Cause: ui/panel.js:243 returns before ++measureSeq (:244), so a measurement still on its way shows the box again. Fix: raise measureSeq first.
CB-149 REPRODUCED. View > Edges only, dark: lines barely seen. Cause: ui/view3d.js:69, edge 0x0c0d10 on 0x1c1f24. Fix: a light edge colour in that mode in dark.
CB-150 REPRODUCED. Block with a corner on the origin, Section: Front at 0.0 mm lies on the face, speckled orange, nothing cut; the offset is text only. The slider does cut well at -15. Cause: ui/boot.js:105-118 starts at 0; view3d.js:164 gives every cut the one colour. Fix: start at the part's middle; a number box; a shade a part. [MARK: default, the start]
CB-151 REPRODUCED. The cube and the tabs' + leave the browser's menu; so do the feature bar, the list's empty part, the hint and the measure box. Cause: only #over (pointer.js:77) and the tabs' buttons (ui/assembly.js:264) stop it. Fix: stop it on the cube and #tabAdd.
CB-152 REPRODUCED, all three. Drag off the cube: nothing; a drag let go on it counts as a click there. Front, then a step right: "ight". 1024x612 with the Sketch panel open: the welcome lies over the left and turn-left arrows. (Clicks go through it.) Cause: view3d.js:450 wireCube has no drag; :481 writes a label if vis > 0.25, unclipped, and the nearer face is painted over it; style.css:119. Fix: orbit on a cube drag; label only when it fits its face; keep the toast clear of the cube.
CB-153 REPRODUCED. Sketch dimensions has a dimension icon (page.html:80) where the others have a tick, on or off alike to the eye; Normal to with nothing chosen (or a round face) does nothing. Cause: pointer.js:184, 188. Fix: the tick; a toast "Choose a flat face, a plane or a sketch first".
CB-154 REPRODUCED, worse than claimed. EVERY angle between a flat face and a straight edge is 90 deg minus the true one: 0 is said as 90, 90 as 0 (then left out), 45 as 45. An upright edge on the top face shows no angle at all. Cause: engines/kernel.js:1440 gives the angle to the face's NORMAL; core/measure.js:49 takes it as it is, so its right formula (:53) never runs. Fix: 90 minus it in the kernel for a face and an edge. Both paths need a test at 30 deg.
CB-155 REPRODUCED. page.html:227 "the filter, top right". Fix: "Select, top left" (it is on the right when the bar wraps, at 1024 wide: say "Select, in the bar").
CB-156 REPRODUCED. Move up, Move down, Roll to here: disabled, no title (panel.js:22 rowMenu); History of this Part Studio keeps its ordinary tip (io/cloud.js:256). Fix: a reason as title.
CB-157 REPRODUCED. Iso view, double-click a sketch, Cancel: still flat from the top and at another zoom. Finish leaves it flat too. Cause: ui/sketcher.js:51 normalTo, never put back (:98). Fix: keep view and zoom at startSketch, put them back on Cancel. [MARK: default, if Finish changes too]
CB-158 REPRODUCED. Tab menu: Duplicate, Delete (a double-click does rename, said only in the tab's tip): assembly.js:264. A plane feature's menu: no "Sketch on it": panel.js:65 (the standard planes have it). Fix: add both rows.
CB-167 REPRODUCED at 1024x600 of page (about what J5S had): Extrude's panel is 466 px in 446, OK cut at its foot, 40% of the view's width covered. At 1024x700 and 1366x768 it fits but still covers the part. Cause: style.css:154. Fix: head and OK row fixed, only the middle scrolls; the view fitted to the free part. [MARK: layout]
CB-172 NOT A FAULT, though just as reported. From iso, four sideways drags of 100 px tilt the upright axis 27, 35, 26, 2 deg and end looking from below. By design: view3d.js:385-387 turns about the screen's axes "as Onshape turns a part". Fix if wanted: a choice "keep upright" in View. [MARK: default controls]

== SKETCH, FEATURES, PANELS ==
CB-66 REPRODUCED. Text is only under Point's arrow (tip "More points and text"); H V T M N K are letters or signs with tips only. Cause: the sketch bar's groups. Fix: a Text button; real icons. [MARK: layout]
CB-131 REPRODUCED. Rename a part: the row grows 52 to 73 px and "..." drops a line; a feature's row 30 to 50. No Colour in the part's menu (the swatch does it). Cause: style.css:67 wraps, :96 .cad-rename has no min-width: 0; panel.js:205. Fix: min-width: 0; a Colour... row.
CB-132 PARTLY. At 1024 wide the hint takes two lines; at 1366 the Select hint in a sketch was one line (635 px), clear of my part. It has no background and is 60% white, so over a part it is hard to read (by the CSS). Cause: style.css:112. Fix: the plate the drawing's hint already has; shorter words.
CB-165 REPRODUCED. "Export as STL..." and "STEP..." download at once, "Exported Part 1.stl", no units. Cause: panel.js:207, io/files.js:151. Fix: drop the "..." and say "in mm" in the toast, or a small box.
CB-173 REPRODUCED. Variables, name "0": the reason shows dimmed behind the grey and the name goes back to v1. Cause: ui/dialog.js:504 uses toast() under a modal. Fix: say it in the dialog, under the row.
CB-174 REPRODUCED, and wider than claimed. Opening a fillet lights ALL the part's edges orange (the preview), never its own edge, front or back; from the back nothing of it shows. Cause: dialog.js: opened refs are not drawn, only the preview and the hover. Fix: draw the feature's own edges, thicker, through the part.

== DRAWINGS ==
CB-116 REPRODUCED, in one case: with a dimension chosen, double-click a note's row: the row moves up 215 px at the first click and the second misses, no box. With none chosen it opens. Cause: ui/drawing.js:573 onclick calls renderDrw, which takes away the dimension's tolerance box above. Fix: mark the row picked without redrawing until the double-click time is over, or the tolerance box below the lists.
CB-117 REPRODUCED. Three holes in one Hole, diameter on the middle one (x=40). First hole moved to x=50: the diameter jumps to it. First hole deleted: it jumps to x=65. Its own hole deleted: also x=65. Never a word. Cause: the ref is "h1.m4", a place in the order (engines/kernel.js; the firm names of :1513 are used only for centres and cuts). Fix: new ones also carry the sketch point's firm name; old ones as they are. [MARK: saved drawings, an optional field]
CB-118 REPRODUCED. Section through a countersink, Angle, click either sloping line: "That line does not end at corners of the model: choose one that does". Cause: drawing.js:271, 403 need a corner at both ends; a cone's outline ends on circles. Fix: hold such a line by its cone's face, as a cut's corner is held by its faces. [MARK: saved drawings, an optional field]
CB-166 REPRODUCED, all parts.
  a) To fit: a 120x60x150 box gets 1:5; 1:2 fits with 18 mm between views and clear of the title block. (80x50x30, 60x40x45, 60x20x60, 40x40x100: right as they are.) Cause: core/drawing.js:263-265 takes the gaps off, then 0.86 and 0.92 again, and the scales jump from 1:2 to 1:5. Fix: try each scale with the real layout.
  b) Overall sizes on 60x40x45: 40 on the top view and on the right view (ui/drawing.js:520). Fix: leave out the right view's when the top shows it.
  c) The same drawing: the label RIGHT lands on the title block's border. Fix: leave room for the dimension under a view.
  d) The right view dragged goes from y 123.5 to 102.5, the front stays (ui/drawing.js:322 drwMove). Fix: hold it in line, Shift to let go.
  e) Panel off, F, panel on: the sheet's right side is out of sight (boot.js:88 never calls fitSheet, ui/drawing.js:128). Fix: fit again if it was fitted.
  [MARK: a, b, c: layout of drawings saved with "To fit"; d: default controls]
```

Fixed on 24 Dec 2026, sketches, merged from qa-fix-sketch3 with tests: CB-119, 134, 135 (new work; a saved edge come loose is warned of), 138 (Finish),
141, 142 (in sketches; panels and Variables still take 12,500), 146 (a click with nothing typed places the box), 159 a and c, 160, 161, 162, 164, 168, 171.
Dragging in 240 shapes: longest freeze 965 ms, now none; 120 shapes 180 ms, now none. The regions found are the same as before in 400 random sketches.

Fixed on 24 Dec 2026, panels and saving, with tests: CB-120, 121, 122, 123, 124, 125 (its words), 126, 127, 128 (its words and the "copy" mark), 129,
136 (JEKsuite declines to compare or merge JEKcad, JEKion and Box files; a true comparison needs shared/), 137, 138, 139, 140, 143, 144 (not the type
and size), 145 (its words), 147, 148, 163 (said when something chosen lies inside what was left out), 170 (the picture).
For the owner: shared/: Delete under the pointer after Make a link; no word that Undo is cleared by a newer version; compare and merge for JEKcad, JEKion
and Boxes (they also miss a JEKray bench's boxes and a coating's tol); CB-133; Hole remembering its type and size.

Fixed on 24 Dec 2026, views, measuring and drawings, with tests: CB-116, 117 (new diameters; an old one is put on again), 118, 130, 131, 132, 149, 150 (not
where it starts), 151, 152, 153, 154, 155, 156, 157 (Cancel), 158, 165, 166 e, 173, 174. Full run of everything together: Node 129, browser 328.
For the owner: section starting at the part's middle (150); Finish putting the view back as Cancel does (157); CB-66, 166 a to d, 167, 172.

## The last six repeats, 24 Dec 2026, at 7c9d88b: 80 of 80 visits
No page errors; every figure agreed. Seen to hold in use: holes stay with the end of a part made longer (I1S); a double-click on OK, Finish or "Sketch on
this face" does no harm (J6E); a sketch comes back after a reload (G2D); 154 shapes dragged without standing still (J4E); a comma, 0 and too big a fillet
answered (J1D). Seen again, the owner's: CB-7 or its like (bill of materials over a view), 66, 144/145, 166 a and d, 169, hint over the drawing (132).
Seen again: CB-123 (versions alike), 142 (1e9 for a side taken).

| | Reported | By |
|---|---|---|
| CB-177 | **With a pattern's panel open, a double-click on a feature in the list drops the new pattern and opens that feature** | J6E |
| CB-178 | **A double-click on the sketch's Cancel opens Variables**, whose button comes under the pointer | J6E |
| CB-179 | Undo with a new feature's panel open takes finished steps away behind it, unsaid | J6E |
| CB-180 | "Fillet cannot be made yet" stays in red after the edges are chosen and the panel says Ready; the same with a value put right in a panel | J6E J1D |
| CB-181 | 12,5 in a feature panel or Variables: only "“,” is out of place"; the sketch says "use a point: 12.5" | J1D |
| CB-182 | A refused variable name moves the window: the click into the next box does not take, and what is typed is lost | J1D |
| CB-183 | 1/0 in the sketch bar's Offset box is said to be wrong only when the tool is used | J1D |
| CB-184 | An earlier version kept while a sketch was open opens without it, unsaid | G2D |
| CB-185 | Undo after a reload in a sketch takes all that was drawn in one step; "work is back" does not say Undo starts again | G2D |
| CB-186 | The numbers panel keeps the distance from before a mate's preview moved the part | E5S |
| CB-187 | A sketch's dimensions measured to the part's edges are not shown on the model once it is finished | I1S |

CI, 24 Dec 2026: JEKcad's browser suite had stopped half way there since the afternoon (a test's picture was not among the files CI copies), and the signed-out
box could print "null" (from CB-129's fix). Both put right.

**Tried by a different agent, at 7c9d88b:** CB-177 to 183 and 185 to 187 reproduced; CB-184 partly (a copy kept with a sketch open does reopen with it and says so; not after
Undo, Finish and then the "Before opening" row). CB-178 at 1366 and 1400 px wide; CB-179 from the bar's button alone, and OK then lost the undone steps; CB-182 the first time only.

**Fixed (each with a test that fails without it):** CB-177 (the second click of a double-click neither opens the feature nor takes it out again), CB-178, CB-179 (Undo and Redo grey
while a panel is open, their tip says why), CB-180, CB-181 (the same words everywhere; what was read before is read the same), CB-182, CB-183 (the fillet's and the chamfer's boxes
in the bar too), CB-185 (a sketch's steps are kept with it, up to 300 kB; Undo's tip says where older copies are after a reload), CB-186.
**Left:** CB-184 (what was finished is in the document and Undo brings it back). **The owner's:** CB-187 (left out on purpose now; I would show them).

**Speed at e12c48b, the machine quiet:** 15 of 16 targets met (open 0.5 s; 240 shapes dragged with no freeze; 100 holes 0.45 s). Over: a plate with 400 holes, 2.57 s against 2 s.
**More visits, on the owner's word (up to 80% of the week):** 12, tasks done before by someone else: I2S I5E C9N H6S D5S E4S I3D C5S G7S J5N@1024x612 D4N F5D, at e12c48b.

## The twelve more, 24 Dec 2026, at e12c48b: 92 of 92 visits
11 of 12 done, H6S partly; no page errors; every figure agreed (box, lid and gap, clamp, knob, flange holes, rail, undo and redo of 12 steps, a STEP file out and in).
Seen again, the owner's: CB-145 and its like (Hole: I5E C5S G7S E4S J5N), 144, 23 (H6S), 30 (I2S D5S), 66, 166 a (E4S), 167 and 169 (J5N), 172 (I5E F5D), 132 (hint over a drawing or
an origin: I2S I5E J5N F5D); "Blind", "Draft angle", "Suppress", "Roll to here" not understood by newcomers (C9N J5N D4N).

| | Reported | By |
|---|---|---|
| CB-188 | **A slider made edge to edge shows the part 28 m away before Mate is pressed** (limits brought it back, sunk in the rail) | D4N |
| CB-189 | **In a section view a click takes an edge on the half cut away, unseen: a gap of 0.2 read as 45.8** | I2S |
| CB-190 | Turning a part about its revolute mate by hand, it lags far behind the pointer | D5S |
| CB-191 | Intersection of an extruded ellipse with a plane through it brings in 34 shapes where 4 lines are expected | H6S |
| CB-192 | Pierce on an oval's top edge: "does not go through the sketch's plane", though it does | H6S |
| CB-193 | A mate's Suppress has the eye that means Hide on the rows above | D5S |
| CB-194 | A drawing's dimensions that lost what they measured vanish unsaid; the heading counts them still; which was which is not told | E4S |
| CB-195 | A STEP export loses the part's name: it comes back named after the file | F5D |
| CB-196 | A chamfer dragged above the step that makes its edge: "a chosen edge is no longer there", not that it is made later | C9N |
| CB-197 | Undo clears the part chosen, and its volume panel goes | I3D |
| CB-198 | The sketch bar's arrow menus: only the tool in use has a picture | H6S |
| CB-199 | On a small screen the View menu runs off the page, which then scrolls as a whole | J5N |
| CB-200 | A part chosen turns the orange the next part has by itself: both look chosen | D4N |
| CB-201 | A dimension between a point and another opens on the slanted distance; no way seen to have it level or upright | I5E |
| CB-202 | The extrude panel says only "Ready" when Add would join the new block to a part it touches | D4N |
| CB-203 | A hole tapped shows as a plain hole, "Hole 1", nothing of its thread in the list or the view | C5S |

**Tried by a different agent, at e12c48b:** all 16 reproduced, ten driven and six read from the code and the visits' pictures. CB-188: Mate keeps the part as far away (a free coordinate thrown by
noise as the solver's damping fades). CB-190: an error that stays, not slowness: 90° of the pointer turned the part 38°, 0° or 38° backwards.

**Fixed (each with a test that fails without it):** CB-193 (a sign of its own), CB-194 (told of once as they go, named by what they read, counted apart), CB-195 (each part's name goes out in the
STEP file; one thing in a file comes in under its own name), CB-196 (names the feature to move it below), CB-197 (parts chosen whole stay chosen), CB-198, CB-199, CB-202 ("Ready: joined to
Rail"), CB-203 ("M6 tapped" beside the hole in the list; no mark in the view).
**The owner's:** CB-200 (the second part's colour is the orange of a selection; changing it recolours saved parts nobody coloured), CB-201 (with CB-146).

**Fixed, by another agent (each with tests that fail without it):** CB-188 (the mates' slopes worked out exactly, a part put where its mate has it by the least turn and move: a free slide or turn
stays; assemblies whose mates hold open as they were), CB-190 (the point held follows the pointer, along chains too), CB-189 (clicks, hover, box and highlights keep to the half that is kept),
CB-191, CB-192.
**The owner's, from CB-188:** two edges mated run head on, which turns the part over, into the other one, until Flip: I would preset Flip to the way that turns the part least, for new mates only.

Full suite on the merged code: Node 136, browser 351, none failed. Speed: 15 of 16 targets, 400 holes 2.81 s against 2 s. Report: `REPORT.md`.
**Not tried:** an edge behind the cut face of a section may still be picked through it.

## The owner's decisions, built 24 Dec 2026
Numbers as in `REPORT.md`; yes to all but 5 (the view goes on turning freely: CB-14 and CB-172 are left as they are, on purpose).
Merged as 06b3f76 (sketching), 2331463 (holes and parts), dbbf6e5 (drawings and mates) and a21257f (layout, names and accounts).

| Decision | Settles | Checked by |
|---|---|---|
| 1 Hole by a click on a face, 2 new holes into the part | CB-145, 144, 15, 1 | `browser-holes`, `holes.test` |
| 3 level, upright or straight dimensions, 6 mouse habits, 15 fewer ties | CB-146, 201, 17, 38, 41, 97, 43, 44 | `browser-picks` |
| 4 sizes kept at a rounded or cut corner | CB-36, 175 | `browser-picks`, Node |
| 7 bars held still, 8 small windows | CB-23, 169, 6, 66, 167, 132 | `browser-layout` |
| 9 a new drawing's layout | CB-7, 83, 84, 166, 79 | `browser-tidy`, `tidy.test` |
| 10 the second part's colour, 16 every size shown, 17 section in the middle, 19 nested outlines | CB-200, 52, 187, 150, 163 | `browser-holes` |
| 11 what needs an account, 12 the document's own name, 13 the view after Finish | CB-10, 30, 81, 3, 157 | `browser-layout`, `names.test` |
| 14 a new mate's way round | CB-188's other half | `browser-tidy` |
| 18 small things | CB-99, 74, 85, 93 and the words | `browser-holes`, `browser-tidy`, `browser-layout` |

**Known and left:** one Hole drills from one face; a hole's place snapped to an edge is not tied to it; Loft does not ask about nested
outlines; deleting a sketch's fillet leaves its lines cut short (Undo restores them); 240 circles nested in one another freeze the
page about 1 s; a plate of 400 holes takes over 2 s.

## Visits after the decisions, 24 Dec 2026, at 1ae348c (0.13.0)
First eight: C5S J5N@1024x612 A1N D4N G7S E4S B3E I5E. Seven built what was asked and A1N, signed out, looked round the example;
every volume read agrees with the sums. No page errors and nothing stood still for over 0.72 s.

| | Reported | By | State |
|---|---|---|---|
| CB-204 | Undo from a Part Studio takes back things on a drawing with no word (four presses that look dead, then the drawing's tab is gone); from the drawing every step gets the same words; the button's tip and the Edit menu do not name the step | E4S G7S | fixed, 8db2cd3 |
| CB-205 | A sketch made longer (50 to 70 mm) and finished: the part runs off the bottom of the view | E4S | fixed, 8db2cd3 |
| CB-206 | Right after a constraint is added the next click begins a new selection, while the hint says clicks add and let go | B3E | fixed, fd488a4 |
| CB-207 | Curvature between a spline and an arc throws the spline's middle points far off and leaves a small loop, unsaid; Tangent makes a loose circle much larger where it could have slid | B3E | fixed, fd488a4 |
| CB-208 | "Cannot hold with the others (over-constrained)" does not say or show which others | B3E | fixed, fd488a4 |
| CB-209 | Dragging the shared centre of two concentric circles to an empty place says "Joined to that point" and adds a coincident | B3E | fixed, fd488a4 |
| CB-210 | A hole's "Set its exact place…": the banner leaves out the click that places the size | C5S | fixed, fd488a4 |
| CB-211 | A counterbored hole has no words beside it in the list, where tapped and clearance holes have | C5S | fixed, 8db2cd3 |
| CB-212 | A hole snapped to "The middle of the face" does not stay in the middle when the plate grows, unsaid | G7S | fixed, fd488a4 |
| CB-213 | Undoing with a part picked changes its highlight from filled to edges only | G7S | fixed, 8db2cd3 |
| CB-214 | Signed out: a material can be chosen from the list before the account is asked for, with no mark; a tool's tip says what it needs before what it does; nothing says how to let go of picked edges | A1N | fixed, 8db2cd3 |
| CB-215 | A drawing zoomed out keeps its words at one size, so they pile up in the title block | J5N | fixed, 8db2cd3 |
| CB-216 | Hidden lines shown: dashes are drawn over solid outlines | J5N | fixed, 8db2cd3 |
| CB-217 | Hole: picking the face adds a button that pushes the lists down under the pointer (and End out of sight at 1024 x 612) | I5E J5N | fixed, 8db2cd3 |
| CB-218 | Extrude on a square with a circle and a slit that cross chooses all five regions, holes filled in | I5E | fixed, fd488a4 |
| CB-219 | Slider: the box speaks of "the axis" before anything says which way the part will slide | D4N | fixed, 8db2cd3 |

Seen again and left on purpose: the view's free turning (I5E J5N), making a part needs an account (A1N).

Second eight, at fd3d0a9: G1S D3E H6D E5S B2S D2N J6E C10N. Seven built what was asked; H6D went through 32 of 36 sketch tools before its
actions ran out. Every volume read agrees with the sums. No page errors.

| | Reported | By | State |
|---|---|---|---|
| CB-220 | Trim on a line drawn with Midpoint line through a circle's centre moves the circle about 3 mm and leaves the line sticking out, unsaid | H6D | fixed, fd488a4 |
| CB-221 | Silhouette refuses the side of an extruded ellipse and calls it a flat face | H6D | fixed, fd488a4 |
| CB-222 | Finish double-clicked: the second click opens the Select list that takes its place | J6E | fixed, 8db2cd3 |
| CB-223 | A Fillet that says Ready is dropped without a word when another tool is pressed | J6E | fixed, 8db2cd3 |
| CB-224 | Double-clicking an edge for a fillet picks it and takes it out again; double-clicking a circle's centre leaves a circle of no size | J6E | fixed, fd488a4, 8db2cd3 |
| CB-225 | Save double-clicked: the name box opens without the keyboard, and what is typed is lost | J6E | fixed, 8db2cd3 |
| CB-226 | A drawing or constraint button pressed with a drawing tool on: the words say to click lines, and the click draws | B2S | fixed, fd488a4 |
| CB-227 | A slot drawn level, its length typed: the level tie shown is not kept, and nothing says what is still free | B2S | fixed, 25 Dec 2026 (the owner's yes) |
| CB-228 | An outline closed with an upright edge: the edge is not tied upright, and tips when another size is set | C10N | fixed, 25 Dec 2026 (the owner's yes) |
| CB-229 | Upright sizes of a sketch are drawn flat to the screen in a turned view and float away from the shape | C10N | fixed, fd488a4 |
| CB-230 | The first extrude of a second Part Studio is not fitted: the part is tiny, the plane names on top of each other | E5S D2N | fixed, 8db2cd3 |
| CB-231 | A mate whose preview buries one part in the other says nothing of it | E5S | fixed, 8db2cd3 |
| CB-232 | Interference colours both parts whole and does not show the shared piece; parts from two studios are both "Part 1" in the Mate box and the measurements | D3E D2N | fixed, 8db2cd3 |
| CB-233 | A drawing's top view of a pin in a hole: centre marks drawn over one another, thick and broken | E5S | fixed, 8db2cd3 |
| CB-234 | A part's colour being picked shows on the swatch but not on the part until the picker is closed | G1S | fixed, 8db2cd3 |
| CB-235 | File › New Part Studio does not say whether it starts a document or adds a tab | G1S | fixed, 8db2cd3 |
| CB-236 | A constraint's mark lies partly under a size's number | G1S | fixed, fd488a4 |
| CB-237 | The active tool's button loses its colour under the pointer; Centre circle and 3-point circle have one picture, as have Centre line and Construction | H6D | fixed, fd488a4 |
| CB-238 | A centre line goes on after its two ends, where its words say "Click the two ends" | H6D | fixed, fd488a4 |
| CB-239 | An arc's end snapped level with the origin moves the centre and start already placed | H6D | fixed, fd488a4 |
| CB-240 | Mirror's panel (sketch): the boxes jump up 17 px after the first pick | H6D | fixed, fd488a4 |
| CB-241 | Nothing in an assembly's bars or menus says how to measure | D2N | fixed, 8db2cd3 |
| CB-242 | A first save does not say before the click that it downloads a file | E5S | fixed, 8db2cd3 |
| CB-243 | The material list set the line under the one aimed at (maybe the visitor's slip) | E5S | fixed, 8db2cd3 |
| CB-244 | One step stood still for 2.5 s: G1S step 42, C10N step 62 | log | not a bug |

Seen again and left on purpose: the view's free turning (C10N).

### Reproduced by someone else, 24 Dec 2026: the sketching half (all 19 real; causes)
- CB-206: `SK.selDone` starts the choice afresh; the hint does not say so. CB-208: `addCons` returns only 'clash'. CB-226: `addConstraint` leaves the tool on.
- CB-207: points held as pass-through points must move about that far for the curvature asked (searched: 34.0 mm at best against 36.8), so it is to be said or refused, not solved better. Tangent: the radius is as free to move as the place.
- CB-209: `dropPoint` does not follow `concentric`. CB-220: `trimEnt` keeps `midpoint` and `equal` on a line cut short (`equal` was not reported: it is wrong too).
- CB-221: an ellipse's side is 16 faces drawn as one, and only the one clicked is asked.
- CB-224: no test for a click on the last click; a rectangle leaves four lines of no length. CB-238: the centre line is the line tool, chaining.
- CB-229: `dimPlace` sets the size off square to the line on the screen, not in the sketch. CB-236: numbers drawn over marks. CB-237: `base.css` hover beats the tool's colour.
- CB-239: the tie to the origin is solved over the whole arc. CB-240: two lines of words become one.
- CB-210 in part: typing straight after the edge works; the words leave the click out. CB-212 works as built: the words promise more. CB-218: the slit opens the circle to the outside, so nothing is inside anything.
- **The owner's:** a hole that stays in the middle (212); nothing chosen where outlines cross (218); typed sizes keeping the level tie shown (227); an outline
  closed nearly upright tied upright (228: the end is 0.01 mm off, the edge then leans 2° with "Fully defined" said); an end handle on splines (207); silhouettes of a turned ellipse as lines (221).

### Reproduced by someone else, 24 Dec 2026: the other half (22 real, one not a bug)
- CB-204: `stepSays` compares the open tab as text, whose key order an undo changes, so it says nothing. CB-223: `openFeature`, `editFeature` and `switchTab` close a panel without a word. CB-231: a mate's preview is never checked for overlap.
- CB-205: `viewBack` fits new sketches only. CB-230: the view is fitted once for a page. CB-213: undo sets off the look meant for a colour just chosen.
- CB-222, 225: a list or a dialog that comes under the second press of a double click takes it. CB-224 (edges): each click of the two is a pick.
- CB-215: words no smaller than 5 px. CB-216: hidden lines that lie on visible ones are drawn (under them). CB-233: a cross for each circle at one centre, hidden ones too.
- CB-243: not a slip. Chromium scrolls a long list a row as the pointer crosses its half-hidden last line: 24 of 24 took the wrong material.
- CB-244 not a bug: both were downloads, and the late change was the message going.
- **The owner's (shared code):** what a tool does said before what it needs (214, `shared/ui/pro.js`).

### Fixed, 25 Dec 2026 (tests: `browser-sketch2.mjs`, `browser-steps.mjs`, `sketch.test`, `steps.test`)
- In part: CB-207 (a spline's points still go about as far as they must; how far is said, and a crossing where there is no other way), 212 and 218
  (words; see the owner's list), 214 (the tip's order is shared code), 221 (a turned ellipse gives splines, not lines).
- 216 froze the page on a sheet with about 900 holes drawn (found in the speed check after the merge): the search is now some five times faster and very
  heavy sheets have it done in the worker (longest freeze 0.27 s, 0.48 s before the campaign's change).
- 216 and 233 are for new sheets; saved drawings, their PDF and DXF are as they were (checked against digests from the old code).
- Found on the way and fixed: Extend and Split kept Midpoint and Equal as Trim did; two loose lines square to each other were refused Parallel;
  a refused constraint among 240 separate lines took 4.3 s (6 ms now).
- **Left:** a refusal inside one group of about 80 shapes tied together takes about 2.4 s; Interference on six overlapping plates of 150
  counterbored holes takes 10.7 s, 7.0 before, about 2 s of it to draw what they share; a press fit gets the "run into each other" words too.
- **CB-245** (found by GitHub's slower machine, 25 Dec 2026; fixed): a size box takes the keyboard a moment after it opens, and Enter or a digit pressed before
  that was lost. They go to the box now (`dimInputKey` in `ui/sketcher.js`; test in `browser-picks.mjs`).
- **CB-246** (found by GitHub's slower machine, 25 Dec 2026; fixed): choosing a picture, a file to import or a file to open now and then did nothing. The
  input asked for the file was held by nothing, so the browser could clear it away before its window opened. It is held now (`chooseFile` in
  `shared/io/my-files.js`, `openFile` in `io/files.js`; test in `browser-fields.mjs`). JEKsuite's Upload makes its input the same way: not changed.
- **The checks' own fault on a slow machine** (25 Dec 2026; fixed): the fillet check and the edge-to-edge slider (CB-188) each failed once on GitHub. A panel slides the
  model aside as it opens, and the check read an edge's place before that was drawn. Every place read from the view now waits for it to come to rest.
