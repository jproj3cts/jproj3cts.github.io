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
