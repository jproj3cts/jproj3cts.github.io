# JEKray bugs found by the user simulator

A ledger kept by the user simulator's visits (`README.md` here): someone who has only a mouse, a keyboard and the screen
builds a bench from nothing. Each entry was reproduced by the session that went through the visit before it was written
down. Visits only add entries at the end; whoever fixes one marks its status (fixed in <commit>; not a bug, with why; or
can't reproduce) and leaves it in place.

Entry format: `## US-<n>: <title>` then Status, Kind (bug or usability), Area, Found (date, brief, person, screen size, commit),
What happens, Expected, Reproduce. "Confirmed" means made to happen again on purpose; "reported" means seen once and not
yet made to happen again. Seen again in a later visit: a "Seen again" line with the date and brief.

---

US-1 to US-7 were found on 23 Dec 2026: michelson, student, 1400x900, at 2a80ea02. The visit built the bench and read
633 nm off it, as set; none of the program's numbers disagreed with the physics.

## US-1: The empty bench's hint points to a parts rail on the left; the rail is along the top
- Status: open. Confirmed 23 Dec 2026.
- Kind: usability (the words are out of date).
- Area: the empty bench's card, `src/ui/tours.js:183`.
- What happens: "Add a part with Add, at the top of the parts rail on the left (or press A)". The rail runs across the
  top of the bench; what is on the left is the Bench panel. The welcome card has it right ("across the top").
- Expected: the hint says where Add is.
- Reproduce: File › New bench, close the welcome card.

## US-2: Escape does not close a parts group's list on the rail
- Status: open. Confirmed 23 Dec 2026.
- Kind: bug.
- Area: `src/ui/rail.js` (the `rt-flyout`: closed by a click elsewhere only, no key).
- What happens: with a group's list open (Sources, Lenses), Escape does nothing. Add's panel and the palette switcher
  both close on it. The user, taking it as closed, pressed the group's button again, which closed the list, and then
  dragged on the empty bench.
- Expected: Escape closes the list, as it does Add's panel.
- Reproduce: click the rail's lens button, press Escape: the list is still open.

## US-3: The Bench panel counts no rays while light is on the bench, and does not say why
- Status: open. Confirmed 23 Dec 2026.
- Kind: usability.
- Area: the Bench panel's figures, `src/ui/readouts.js:113`.
- What happens: "Rays from sources 0" and "Ray segments drawn 0" with a beam drawn and 0.96938 mW on a detector, and
  "Dropped below the power floor 18" under them. The light is worked out as Gaussian beams, so there are no rays to
  count, but the panel reads as if no light were launched. The bench a new visitor meets shows it too (0, 0, 0, 4).
- Expected: figures for the light as it is being worked out, or none for rays when there are none.
- Reproduce: open JEKray for the first time and read the Bench panel.

## US-4: A sweep's From and To boxes cut a long value short, so two different values look the same
- Status: open. Confirmed 23 Dec 2026.
- Kind: bug (display; the value kept is right).
- Area: the Sweeps window's Play table, `.rt-swtable td input` in `style.css` (3.3rem at the least).
- What happens: From 100 and To 100.001 (a mirror moved by 1 µm): To shows "100.0", with no sign that there is more.
  With 100.0001 to 100.0002 both boxes read "100.0". The Scan tab does not show the range.
- Expected: the value can be read, or is seen to be cut. Moves of a wavelength on a part tens of mm away are what an
  interferometer's sweep is for.
- Reproduce: at 1400x900, a mirror's ∿ beside X, type 100.0001 and 100.0002 in From and To, Tab.

## US-5: The scan's plot gives no value under the pointer
- Status: open. Confirmed 23 Dec 2026.
- Kind: usability (something missing).
- Area: the Scan tab's plot (`src/ui/tours.js`, about line 600; `src/ui/optimise.js`).
- What happens: resting the pointer on the curve shows nothing. The caption gives only the one lowest and the one
  highest point, and the CSV needs an account. To read two neighbouring dark fringes the user ran two more scans, each
  narrowed by hand round one fringe.
- Expected: position and reading at the pointer.
- Reproduce: scan any setting, rest the pointer on the curve.

## US-6: A scan holds the whole page until it is done
- Status: open. Confirmed 23 Dec 2026 (4.1 s in the visit, 3.7 s when replayed). Not noted by the user; from the page's
  own record.
- Kind: bug.
- Area: `scanSweep`, `src/ui/optimise.js:409`: every step is set and traced in one loop on the page.
- What happens: 201 steps on a five-part Michelson: the page answers nothing for about 4 s, about 20 ms a step. The
  Steps box takes up to 1001, so about 20 s at the same rate. (Timed on a 4-core container while it was being filmed;
  a person's computer should be quicker.)
- Expected: the page stays free, with progress and a way to stop.
- Reproduce: a Michelson, Sweeps › Scan, Steps 201, Scan; try to use the page meanwhile.

## US-7: Signed out, the "Free account" badge covers a sweep's remove button
- Status: open. Confirmed 23 Dec 2026. Not noted by the user; seen while going through US-4's screens.
- Kind: bug (display).
- Area: the last cell of the Sweeps window's Play table (`rt-swacts`, `src/ui/sweeps-window.js`).
- What happens: at 1400 wide with a part's panel open, the badge beside the record button lies over the × that removes
  the sweep, and is itself cut off by the window's edge. A click on the badge's middle lands on Remove (its tooltip
  shows), so someone going for the free account would take their sweep away.
- Expected: badge and button side by side.
- Reproduce: signed out, 1400x900, the starting bench: select Fold mirror, the ∿ beside X; look at the row's right end.
