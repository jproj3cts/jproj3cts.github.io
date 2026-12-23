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

## US-8: Sign-up note about exporting images appears when no export was asked for
- Status: open
- Kind: usability, low
- Area: src/io/nudges.js:139-160 (benchEdited, workNudge, title at line 160); src/core/nudge.js (workDue)
- Found: visits C3E, A1N, A5S, C1S, J2D, E1N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: closing a panel does not trigger it. Signed out, it is due after 3 edits, or 60 s after the first edit, once the bench has been still for 2 s. It appeared 1.8 s after a third edit of Screen X with nothing closed. Four selections with no edit did not bring it. With View > Display open it waits, then appeared 0.6 s after the dialog closed (it looks again every 5 s), so it seems tied to the closing. Adding a sweep with the wave button is an edit. The title asks "Export this bench's images?" whatever the person was doing. The card is 384 x 287 px at the lower left of the bench. Once a session.
- Expected: a note offered after some work, with a title about keeping that work.
- Reproduce: signed out, close the welcome card, click Screen, set X to 26, 27, 28, wait 2 s.
- Proposed: change the title to fit the trigger. The timing and what the prompt offers are the owner's decision (the code comment says it is meant).

## US-9: Welcome card offers a free account to someone signed in
- Status: open
- Kind: bug, low
- Area: src/io/nudges.js:119 (accountOffer), src/io/account.js:774 (account set to null before /v1/me answers), src/ui/boot.js:213 (card built 400 ms after boot)
- Found: visits F1S, D1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: with /v1/me answering at once, no offer. With it answering after 1.5 s, the card shows "Free account, one click" and keeps it after the avatar SV appears.
- Expected: no offer while the account is unknown; removed or never added once signed in.
- Reproduce: signed in, first visit, on a connection where /v1/me takes more than about 0.4 s.
- Proposed: add the offer only when accountKnown && !account; add it from accountLoadedHere if the card is still up.

## US-10: Menu bar moves while the page loads, so a click lands on the next menu
- Status: open
- Kind: usability, low
- Area: jek/assets/css/jek.css:4-11 (font-display: swap). Not the account: the visit's screen 001 is in the fallback font.
- Found: visits D1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: at 1920 wide, with the fonts held back 3 s, File moves from x 221 to 207, Edit 265 to 248, View 311 to 292, Help 569 to 525. A click near the right of where File was opens Edit.
- Expected: the menus stay put.
- Reproduce: throttle the .woff2 requests, note File's place, let them arrive.
- Proposed: preload the two Source Sans weights the bar uses, or give the fallback face matching metrics (size-adjust).

## US-11: Bench is blank for a while after load
- Status: open
- Kind: usability, low (the several seconds seen on the visits did not happen here at normal speed)
- Area: likely the single built script of jek/tools/jekray.html: the bar paints before the script has run
- Found: visits D1S, F1S, A1N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: here the bar painted at 0.16 s, the bench at 0.64 s, the welcome card at 0.78 s. With the processor slowed 4x: 0.27, 2.2, 2.3 s; 6x: 0.22, 3.4, 3.6 s. Nothing on the empty area says it is loading. The visits ran on a loaded machine (their own logs show the page held for 1.5 to 2.6 s at step 0). The welcome card comes late by the same amount.
- Expected: a loading mark, or the bench sooner.
- Reproduce: DevTools, CPU 6x slowdown, reload.
- Proposed: a "Loading" line in page.html's stage, removed at the first frame.

## US-12: Tour card shows the word "null"
- Status: open
- Kind: bug, low
- Area: src/ui/tours.js:152 (replaceChildren is passed join, which is null on every step but the last when signed out, and on every step when signed in)
- Found: visits A1N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: "null" on its own line between the instructions and the buttons, steps 1 and 2 checked.
- Expected: no such word.
- Reproduce: Take the tour.
- Proposed: put join in the filtered list, e.g. ...[p, join].filter(Boolean).

## US-13: Tour names buttons that are not on screen
- Status: open
- Kind: usability, medium
- Area: src/ui/tours.js:58-75 (the words), :129 (highlight falls back to Add)
- Found: visits A1N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: steps say "+ Add part"; the button reads "+ Add". Step 2 says "Add a lens with Lens"; no button reads Lens. The lens is inside the rail's unlabelled "Free space: Lenses" icon, or Add's panel. The highlight is not absent: the Add button gets the pulse class at steps 1 and 2, which does not say that Lens is under it.
- Expected: "Add, then Lens", with the Lenses icon or Add highlighted.
- Reproduce: Take the tour, add the source.
- Proposed: reword the three tours; point tourTarget at the group icon holding the part.

## US-14: Tour puts the source outside the view
- Status: open
- Kind: bug, medium
- Area: src/ui/tours.js:105 (tourPlace 90 mm left of the view's middle), :113 (scale chosen for the width with no right panel)
- Found: visits A1N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: at 1400x900, adding the source opens its panel; the bench narrows from 1070 to 740 px, about 80 mm each side of its middle. The source is put 90 mm left of the middle (x = -65 mm), so it is off the left edge and shows only in the minimap.
- Expected: the source in view.
- Reproduce: 1400x900, Take the tour, Add, Source.
- Proposed: place from the visible width, or fit the view after placing.

## US-15: Undo after opening an example leaves the example's name, light model and view
- Status: open
- Kind: bug, medium
- Area: src/ui/tabs.js:141-160 (snapshot and restore leave out name, light, views); jek/tools/jekray/page.html:469 promises "Undo brings your bench back"
- Found: visits F1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: before: "Untitled bench", Gaussian beams, 4 parts, centre (-23.0, 7.0), 7.71 px/mm. Michelson example: its name, diffracted field, 6 parts, (-15, 2.8), 6.76. After Undo: 4 parts, but name "Michelson interferometer", diffracted field, (-15, 2.8), 6.76. From the code, ghosts, snap and the bounce limit are not restored either, and the same holds after File > Open.
- Expected: the bench as it was.
- Reproduce: first visit, File > Open an example, Michelson, Undo.
- Proposed: for the step taken when another bench replaces this one (checkpoint(true)), keep the whole project's settings, name and views.

## US-16: "New bench" clears every tab but says "the current bench"
- Status: open
- Kind: bug, low (Undo restores both tabs)
- Area: jek/tools/jekray/page.html:630-636; src/ui/tours.js:240 (newProject)
- Found: visits G2E, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: two tabs, 5 parts. Dialog titled "Start a new project?" says "The current bench will be cleared". After "Clear the bench": one tab, 0 parts. Undo: both tabs, 5 parts.
- Expected: words that say all benches go, or only the current tab cleared.
- Reproduce: add a tab, put a part on it, File > New bench.
- Proposed: "Every tab of this bench will be cleared", with one word for bench/project. Which of the two behaviours is meant is the owner's call.

## US-17: Hints and docs point to places that have moved
- Status: open
- Kind: usability, low
- Area: list below
- Found: visits C3E, A1N, C1S, G2E (US-1), 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: shown in the program:
  - src/ui/readouts.js:231 "light model (View)": it is under Settings > Light (seen on screen with a detector in Rays).
  - src/ui/tours.js:184 empty bench: "parts rail on the left": it runs across the top.
  - src/ui/news.js:144 touch welcome: "drag one from the rail at the bench's left": across the top on phone and tablet; its group icons cannot be dragged either.
  - src/ui/tours.js:58, 61, 66, 75 and src/io/packs.js:231, 235 "+ Add part": the button reads "+ Add".
  Docs:
  - jek/docs/jekray/getting-started.md:14 "the top button of the parts rail on the bench's left".
  - jek/docs/jekray/getting-started.md:28 "File > Export data": it is File > Export > Data.
  - jek/docs/jekray/faq.md:45 "2D / 3D switch at the bench's top right": bottom right.
  - jek/docs/jekion/getting-started.md:37 the same for JEKion: bottom right.
  - jek/docs/jekray/part-packs.md:15, modules.md:30, jek/tools/jekray-ai-guide.md:132 (from src/io/guide.js:179) "+ Add part > Packs": the button reads "Add".
  Comments only: src/ui/experimental.js:81 and style.css:1541 (rail down the left), src/ui/actions.js:498.
  The other "Menu > Item" paths for JEKray's own menus match the live menus. The designers' and JEKfilm's own menus were not checked.
- Expected: as the screen is.
- Reproduce: 
- Proposed: correct the words; rebuild and regenerate the guide.

## US-18: Dragging a group icon from the rail on to the bench does nothing
- Status: open
- Kind: usability, low
- Area: src/ui/rail.js (.rt-rgroup is not draggable; tiles in its list are, src/ui/experimental.js:189)
- Found: visits C1S, G2E, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: press on the Lenses icon, move to the bench, release: parts 4 before and after, no list, no message. A click opens the list. The shortcuts list says "Drag a part from the list or the rail" (page.html:457).
- Expected: the list opens, or a word says to pick from it.
- Reproduce: as above.
- Proposed: open the group's list when a drag starts on its icon; correct the shortcuts line.

## US-19: Bench's name disappears from the bar after the first change
- Status: open
- Kind: bug, medium (cannot rename there, nor see which bench is open)
- Area: src/ui/tours.js:648 (rt-squeezed hides the name when the gap is under 136 px), style.css:1345
- Found: visits A5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: signed out, 1272x630 (A5S's window): gap 150 px and the name shows; after one edit Save gains its dot, gap 130 px, name hidden. Hidden at widths 1100 to 1262; visible from 1280 (gap 138) up, 1366 and 1920 included. At 1280 one more wide item in the bar would hide it.
- Expected: the name always stays (the comment in style.css says so).
- Reproduce: window 1272 wide, change any value.
- Proposed: keep the name with an ellipsis at a small minimum width and drop an icon or "Share" instead. Which item gives way is a layout decision.

## US-20: No way to hide parts' names in 2D
- Status: open
- Kind: usability, low
- Area: src/ui/menus.js:35-50 (Display has Larger, Smaller, A fixed size); only View > In 3D > Names in 3D exists
- Found: visits A5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Display offers no show or hide.
- Expected: a "Names" tick.
- Reproduce: View > Display.
- Proposed: a tick kept like the other display choices.

## US-21: Measure gives no hint that the ruler is dragged
- Status: open
- Kind: usability, low
- Area: src/ui/actions.js:350-380 (setMeasure, measureDown/Up); page.html measure bar
- Found: visits A5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: M shows "Ruler Angle Clear Done" and a changed pointer. Clicking the lens then the mirror: 0 measurements, nothing drawn. A drag between them: 1. Only the shortcuts list says "drag a ruler".
- Expected: a line in the bar, "Drag from one point to another" (angle: "Click the corner, then each arm").
- Reproduce: M, click two parts.
- Proposed: the line, or also accept two clicks.

## US-22: Shortcuts window opens scrolled to its end
- Status: open
- Kind: bug, low
- Area: src/ui/news.js:299-303 (showModal focuses the first focusable thing, the guide's download link at the foot; page.html:455-459)
- Found: visits A5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: at 1400x900 it opens at scrollTop 275 of a 1135 px content in an 860 px window, the very end. Same by the ? key.
- Expected: opens at the top.
- Reproduce: Help > Keyboard and mouse shortcuts.
- Proposed: autofocus on the heading or set scrollTop = 0 after showModal.

## US-23: "Leave site?" on closing although the bench is autosaved
- Status: by design; the wording or the choice is the owner’s
- Kind: usability, low
- Area: src/ui/actions.js:644-649
- Found: visits D1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: after edits, closing raises the browser's question; its words cannot be changed by the page. The code comment: "leaving the page with changes not saved to a file (or the cloud): the browser asks first. This browser keeps the bench anyway [...] so the question is only a reminder".
- Expected: (usability) "may not be saved" contradicts "Autosaved in this browser".
- Reproduce: change a value, close the tab.
- Proposed: owner's call whether to ask at all when the autosave has succeeded.

## US-24: A part's panel hides the part just selected
- Status: open
- Kind: usability, medium
- Area: src/ui/render.js:61-75 (resize keeps everything where it was on screen when a panel opens)
- Found: visits A5S, E1N, F7S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: at 1400x900 the panel takes the right 330 px. Selecting Fold mirror (at x 1235 px before) leaves it, and the screen, outside the bench, which now ends at 1070; only the minimap shows them.
- Expected: the selected part stays in view.
- Reproduce: first visit, click Fold mirror in the Bench list or on the bench.
- Proposed: if the selected part falls under the panel, pan by the least that shows it. The comment shows the stillness is meant, so the owner should choose.

## US-25: Z is not marked as height in the Position rows
- Status: open
- Kind: usability, medium (two users swept Z to move a lens along the beam)
- Area: src/ui/panel.js:836
- Found: visits E1N, F7S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: rows read "X mm, Y mm, Z mm". Z's hover text says "Its height above the breadboard: its optical centre. The beam is at 75 mm [...]". X and Y have none. Optics courses often use z for the beam axis.
- Expected: the row says height without hovering.
- Reproduce: click the lens, read Position.
- Proposed: name the row "Height (Z)". Owner's call, as the name is also in sweeps and scripts.

## US-26: Names that state a value keep it when the value changes
- Status: by design; the wording or the choice is the owner’s
- Kind: usability, low
- Area: the opening bench's and examples' saved names
- Found: visits A5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: wavelength set to 532 nm: still "HeNe 633 nm". Focal length set to 30 mm: still "f = 50 mm biconvex", with "f 30 mm" under it in the panel. Parts added by hand are named "Source 1" and so on, so only preset benches carry values.
- Expected: (usability) the opening bench's names should not go wrong on the first change.
- Reproduce: as above.
- Proposed: call them "Laser" and "Lens" on the opening bench, or drop a value from a name once it is edited. Owner's call.

## US-27: Minimap draws the light red whatever its colour
- Status: open
- Kind: bug, low
- Area: src/ui/actions.js:326 (fixed rgba(255,120,80) / rgba(225,85,40))
- Found: visits A5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: source at 532 nm (colour #65ff00, green on the bench): the minimap's beam stays red-orange.
- Expected: the beam's colour.
- Reproduce: set the laser to 532 nm and select a part so the minimap shows.
- Proposed: stroke each beam with its own colour, as the bench does.

## US-28: A comma or a sum in a part's number box keeps only the start of what was typed
- Status: fixed in c08aaea7 (an entry with a comma is refused, not read: what a comma means is not guessed)
- Kind: bug, high (wrong number, nothing said)
- Area: ui/panel.js:127-135 (numInput: each keystroke that parses is taken; leaving the box writes that back)
- Found: visits J2D, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: source X "-12,5" stored -12; Beam width "5+5+2" stored 5; wavelength "500,5" stored 500; wavelength "12,5" stored 100 (12, then clamped); screen Y "26,2" (was 26.2) stored 26. "abc" is ignored and the old value returns. No message in any case. The Sweeps boxes (commit mode, ui/panel.js:116-118) read the whole text and refuse "36,9" and "5+5", also without a message.
- Expected: the whole entry is read, or the whole entry is refused and the box says so.
- Reproduce: click the laser, triple-click X, type -12,5, Enter.
- Proposed: in numInput, when the final text does not parse, put back the value from before the edit and say why. Reading "," as a decimal point is the owner's choice (thousands separators).

## US-29: Double-click in a box holding a negative number leaves the minus sign, and the new number is dropped
- Status: fixed in d9efde5c
- Kind: usability, medium
- Area: ui/panel.js:111-139 (no select-all on focus or double-click; unreadable text is ignored)
- Found: visits D1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: X = -23, double-click selects "23". Typing -100 makes "--100"; the bench stays at -23; Enter puts "-23" back with no message.
- Expected: the whole number is selected, or the refusal is said.
- Reproduce: set the laser's X to -23, double-click it, type -100, Enter.
- Proposed: select the whole value on double-click (or focus) in number boxes, and say when an entry is refused.

## US-30: Values are clamped or refused with no message
- Status: fixed in f2a8b5b2
- Kind: usability, medium
- Area: state/params.js:37-134 (clamps); ui/sweeps-window.js (steps at least 2 and at most 600, Hz over 0 and at most 50); ui/tours.js:599 (scan steps 2 to 1001, not written back to #scanN)
- Found: visits J2D, D1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: wavelength -5 gives 100 nm; lens Diameter 0 gives 0.1 mm; screen Width -5 gives 0.1 mm; Power -5 gives 0; Rays 1e9 gives 501; Reflectance 1e9 gives 100; emptied Power returns 1; Hz -5, 0 or 1e9 returns 0.5; sweep Steps 1e9 gives 600 and Steps 1 is ignored; scan Steps 2001 runs 1001, the caption says 1001 and the box still says 2001. The one message is for a wavelength above 1 mm. The release notes state the 600.
- Expected: a short line by the box giving the allowed range; the box shows the value used.
- Reproduce: laser wavelength -5, Enter. Scan tab, Steps 2001, Scan.
- Proposed: one shared way of saying "limited to ..." from setParam and the Sweeps boxes; write the clamped count back to #scanN.

## US-31: A lens face radius smaller than half the diameter is accepted
- Status: fixed in 8fd736a1 for a radius typed on a lens's face, a mirror or a curved screen, and for a focal length typed that would need such faces. Left for the owner: a file, a script, a sweep and the optimiser can still set one, and so can a wider Diameter, Width or Clear radius, or another Conic, typed after the radius; the Optics designer's own radius boxes are not checked either
- Kind: bug, medium
- Area: state/params.js:34 (a surface's R is only nulled at 0, never checked against the clear radius)
- Found: visits J2D, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: R1 = 1e-9 mm on a 25.4 mm lens. A sphere of that radius spans 2e-9 mm, not 25.4 mm. The lens is drawn with a cone for a face, the header reads "f 0.001989 nm, BFL -2.4339 mm" (the formula R/(n-1) gives 1.94e-9 mm), and the system focal length, back focal distance, f/number and NA rows vanish without a reason.
- Expected: refused with a reason, or the clear radius of that face cut to |R| and shown so.
- Reproduce: click the starting lens, Faces, Radius 1: 1e-9, Enter.
- Proposed: check |R| against the face's clear radius (with its conic constant). Refuse or trim is a modelling choice for the owner.

## US-32: Lengths have no upper limit
- Status: open; the limits are the owner's choice
- Kind: usability, low
- Area: state/params.js:43-45, 118 (lower limits only)
- Found: visits J2D, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: thickness 1e9 mm is taken (header f = -15.15 nm, which agrees with the thick-lens formula for that glass and those radii); mirror Width 123456789012345678901234567890 is stored as 1.2345679e+29 mm and drawn as lines across the view. Nothing is said.
- Expected: refused beyond a stated size, or a warning.
- Reproduce: 
- Proposed: the limits are the owner's choice.

## US-33: Number boxes cut values short
- Status: fixed in 98a7f35c (the Sweeps list's From and To: US-4)
- Kind: bug, medium
- Area: jek/tools/jekray/style.css:542-545 (panel boxes, ellipsis when not focused), 2249 and 2262 (Sweeps table boxes)
- Found: visits C3E, J2D, F7S; Sweeps From/To is US-4 in USERSIM-BUGS.md, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: with a panel scrollbar the box has 73 px: mirror X 100.000158 shows "100.000…" (needs 76 px); focal length 1.98867e-9 shows "1.98867…", which reads as 1.99 mm; 0.000018656 needs 92 px. Without a scrollbar 100.00016 just fits (79 px). Sweeps at 1400x900 with a panel open: From 100.0001 and To 100.0002 both show "100.0(" (45 px, need 67); the waveform shows "Triang" (60 px, need 74); the Tolerance placeholder shows "From–Tc".
- Expected: the value can be read; an exponent is never hidden.
- Reproduce: window with visible scrollbars, mirror X 100.000158, Enter. Sweeps: From 100.0001, To 100.0002.
- Proposed: size the value column to its content (or smaller type when too long), keep the exponent visible, widen the Sweeps cells. Layout choice.

## US-34: A refused focal length adds an undo step that undoes nothing
- Status: fixed in be138c80
- Kind: bug, low
- Area: ui/panel.js:132 (beginEdit before the value is accepted); ui/parts/lens.js:127-128
- Found: visits J2D, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Focal length 0 then -5: both refused with "That focal length cannot be reached by scaling its faces", history goes from 0 to 1 to 2 steps, the Undo arrow lights, the lens is unchanged.
- Expected: no step.
- Reproduce: starting bench, lens, Focal length 0, Enter; look at Undo.
- Proposed: let onValue return false and drop the step.

## US-35: Ctrl+Z just after Enter does not undo the bench, and Escape does not leave the box
- Status: fixed in 00965f2b
- Kind: usability, medium
- Area: ui/pointer.js:502 (bench keys ignored while a box has focus); ui/panel.js:237-242 (Enter moves to the next box)
- Found: visits J2D (C3E had one Ctrl+Z that changed nothing), 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: after Enter the next box has focus, so Ctrl+Z goes to the browser's text undo. If the value was clamped (wavelength -5 to 100), nothing visible happens, though a further history step is counted. If it was not clamped (500), focus jumps back to Wavelength, the old 632.8 returns as a new edit (2 steps, not 0) and further Ctrl+Z does nothing. Escape leaves focus where it is. The toolbar arrow works; so does Ctrl+Z after clicking the bench.
- Expected: Ctrl+Z undoes the change just made, or Escape leaves the box.
- Reproduce: laser wavelength -5, Enter, Ctrl+Z.
- Proposed: with nothing typed in the focused box, let Ctrl+Z undo the bench; Escape blurs. Low priority: most users use a mouse.

## US-36: Tab from a number box goes to the sweep button, and Return then adds a sweep
- Status: fixed in 0e6c936c (Shift+Enter in the box sweeps it; it is in the shortcuts list)
- Kind: usability, medium
- Area: ui/panel.js:154-160 (paramBits: the sweep button is in the tab order between the boxes)
- Found: visits C3E, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Tab from X lands on "Sweep X over a range" (likewise Y, Reflectance). Return adds a sweep (X = 30 gives 20 to 40, saved on the bench), opens the Sweeps panel and puts focus in From. It does not start playing.
- Expected: Tab goes to the next number.
- Reproduce: click a mirror, click X, type 30, Tab, Return.
- Proposed: take the sweep buttons out of the Tab order (the owner to decide, as keyboard users then need another way to them). Low priority for mouse users.

## US-37: Closing and reopening Sweeps drops the scan plot and caption but leaves its PNG and CSV buttons
- Status: open
- Kind: bug, low
- Area: ui/tours.js:585-594 (SW_FILL.scan hides the canvas and caption, not the canvas's save row); the same shape in SW_FILL.tol, ui/tours.js:387-406 (likely)
- Found: visits F7S, G2E, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: scan, close with ×, reopen, Scan tab: no plot, no caption, PNG and CSV in the empty area. The scan's numbers are still held for File > Export > Data. Changing tabs alone keeps the plot.
- Expected: the plot kept, or plot and buttons gone together.
- Reproduce: any sweep, Scan, ×, open Sweeps again, Scan tab.
- Proposed: keep the last scan and redraw it, or hide the save row with the canvas.

## US-38: The scan's "where it is set now" line does not move with the setting, and is missing if the setting was outside the range
- Status: open
- Kind: bug, medium (the caption says something untrue)
- Area: ui/tours.js:600-615 (draws the line at the value held when Scan was pressed, never again); ui/optimise.js drawScan (no handling of a value outside From to To)
- Found: visits E6S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: screen Y 26.2, scan 15 to 40, then type Y = 30: the line stays at 26.2. Scan 30 to 40 with Y = 26.2: no line, and the caption still says "The dashed line is where it is set now".
- Expected: the line follows the setting; outside the range the caption says so.
- Reproduce: as above.
- Proposed: redraw from the current value on bench changes; drop or change the sentence when outside.

## US-39: The scan's Steps and plot are not kept over a reload
- Status: open
- Kind: usability, low
- Area: ui/tours.js:599 (#scanN is a page field, not saved; the scan is held in memory only)
- Found: visits D1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Steps 201, reload: the sweep is kept, Steps reads 41, the plot is gone. The docs say "41 steps unless set" and nothing about keeping them.
- Expected: Steps kept with the sweep.
- Reproduce: 
- Proposed: keep the scan's step count in the bench or the browser. Owner's choice whether results are kept.

## US-40: A tolerance ± typed on the Play tab does not show on the Tolerance tab
- Status: open
- Kind: bug, medium (the box is empty while the study uses the value)
- Area: ui/tours.js:387-406 (tab filled once; its boxes not bound to the sweep); ui/sweeps-window.js swShow (swFilled)
- Found: visits F7S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: with the Tolerance tab opened once, then 0.3 typed in Play: the Tolerance box stays empty with placeholder "16.2 to 36.2" after the ± sign, while the sweep holds tol 0.3, which tolSpread uses. The other direction works (0.7 typed on Tolerance shows on Play). Checked with a Pro account.
- Expected: both tabs show the same value.
- Reproduce: Pro, sweep a setting, open Tolerance, go to Play, type 0.3 in Tolerance ±, go back.
- Proposed: bindSync the .rt-tolpm boxes, or refill the tab when shown.

## US-41: Export data keeps the scan of a bench that New bench has cleared
- Status: open
- Kind: bug, high (another bench's numbers go out in a file)
- Area: engines/data-export.js:29-30 (STUDIES is never cleared); ui/tours.js:240 newProject (likely the same on opening a file, not tried)
- Found: visits G1S (label), G2E, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: scan, File > New bench, Export data: every kind reads (0) except "Sweep results (1)". The zip holds scan.csv with the old bench's "Screen: y, RMS spot" rows under the new bench's name. Sensitivity, Monte Carlo and optimiser results are held the same way (by the code).
- Expected: (0).
- Reproduce: Pro, sweep, Scan, New bench, File > Export > Data, tick Sweep results, Export.
- Proposed: clear STUDIES whenever the project is replaced.

## US-42: The Export data window does not say what Sweep results holds or that its counts cover every tab
- Status: open
- Kind: usability, low
- Area: io/data-export.js:137 and fill(); engines/data-export.js:278-285 (dataCounts)
- Found: visits G1S, G2E, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: one sweep plus one scan reads "Sweep results (2)" with the hint "the sweeps set, RF frequency sweeps and the bench's studies". With an empty Bench 2 in front, the window says "The numbers behind this bench" and counts Bench 1's parts (Readouts 1, Screen data 1, Beams 8, The bench 4). The files have a tab column.
- Expected: the scan named, and "all tabs" said.
- Reproduce: scan, open the window; add a tab and open it again.
- Proposed: list the studies by name in the hint; say "every tab" when there is more than one.

## US-43: Rows in Export data move 11 px when nothing is ticked
- Status: open
- Kind: usability, low
- Area: io/data-export.js say() (the note under the formats shrinks from two lines to one and the centred dialog re-centres)
- Found: visits G2E, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: at 1400x900 the first row goes from y 347 to 358.
- Expected: rows stay put.
- Reproduce: open Export data, untick the ticked kind.
- Proposed: give #dataNote a fixed minimum height.

## US-44: A paused sweep leaves the setting where it stopped, and nothing on screen says how to get back
- Status: by design; the wording or the choice is the owner’s
- Kind: usability, low
- Area: ui/sweeps.js:189-198 (playNow takes a checkpoint at the first play), 303-309 (pause)
- Found: visits E1N (F7S noted it), 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Z 75, play and pause: 82.07; one Undo gives 75 again. After two play and pause rounds one Undo gives the first pause (82.07) and a second gives 75. Removing with × leaves the value (84.66), and Undo restores the sweep. The × tooltip says the setting stays; Pause says nothing and the slider has no mark for the starting value.
- Expected: a visible way to put it back.
- Reproduce: 
- Proposed: a "back to where it was" control or a mark on the slider. Whether Pause should restore is the owner's choice.
