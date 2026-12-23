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
- Status: fixed in fec766b2 (as US-57)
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
- Status: open
- Kind: bug, high (wrong number, nothing said)
- Area: ui/panel.js:127-135 (numInput: each keystroke that parses is taken; leaving the box writes that back)
- Found: visits J2D, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: source X "-12,5" stored -12; Beam width "5+5+2" stored 5; wavelength "500,5" stored 500; wavelength "12,5" stored 100 (12, then clamped); screen Y "26,2" (was 26.2) stored 26. "abc" is ignored and the old value returns. No message in any case. The Sweeps boxes (commit mode, ui/panel.js:116-118) read the whole text and refuse "36,9" and "5+5", also without a message.
- Expected: the whole entry is read, or the whole entry is refused and the box says so.
- Reproduce: click the laser, triple-click X, type -12,5, Enter.
- Proposed: in numInput, when the final text does not parse, put back the value from before the edit and say why. Reading "," as a decimal point is the owner's choice (thousands separators).

## US-29: Double-click in a box holding a negative number leaves the minus sign, and the new number is dropped
- Status: open
- Kind: usability, medium
- Area: ui/panel.js:111-139 (no select-all on focus or double-click; unreadable text is ignored)
- Found: visits D1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: X = -23, double-click selects "23". Typing -100 makes "--100"; the bench stays at -23; Enter puts "-23" back with no message.
- Expected: the whole number is selected, or the refusal is said.
- Reproduce: set the laser's X to -23, double-click it, type -100, Enter.
- Proposed: select the whole value on double-click (or focus) in number boxes, and say when an entry is refused.

## US-30: Values are clamped or refused with no message
- Status: open
- Kind: usability, medium
- Area: state/params.js:37-134 (clamps); ui/sweeps-window.js (steps at least 2 and at most 600, Hz over 0 and at most 50); ui/tours.js:599 (scan steps 2 to 1001, not written back to #scanN)
- Found: visits J2D, D1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: wavelength -5 gives 100 nm; lens Diameter 0 gives 0.1 mm; screen Width -5 gives 0.1 mm; Power -5 gives 0; Rays 1e9 gives 501; Reflectance 1e9 gives 100; emptied Power returns 1; Hz -5, 0 or 1e9 returns 0.5; sweep Steps 1e9 gives 600 and Steps 1 is ignored; scan Steps 2001 runs 1001, the caption says 1001 and the box still says 2001. The one message is for a wavelength above 1 mm. The release notes state the 600.
- Expected: a short line by the box giving the allowed range; the box shows the value used.
- Reproduce: laser wavelength -5, Enter. Scan tab, Steps 2001, Scan.
- Proposed: one shared way of saying "limited to ..." from setParam and the Sweeps boxes; write the clamped count back to #scanN.

## US-31: A lens face radius smaller than half the diameter is accepted
- Status: open
- Kind: bug, medium
- Area: state/params.js:34 (a surface's R is only nulled at 0, never checked against the clear radius)
- Found: visits J2D, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: R1 = 1e-9 mm on a 25.4 mm lens. A sphere of that radius spans 2e-9 mm, not 25.4 mm. The lens is drawn with a cone for a face, the header reads "f 0.001989 nm, BFL -2.4339 mm" (the formula R/(n-1) gives 1.94e-9 mm), and the system focal length, back focal distance, f/number and NA rows vanish without a reason.
- Expected: refused with a reason, or the clear radius of that face cut to |R| and shown so.
- Reproduce: click the starting lens, Faces, Radius 1: 1e-9, Enter.
- Proposed: check |R| against the face's clear radius (with its conic constant). Refuse or trim is a modelling choice for the owner.

## US-32: Lengths have no upper limit
- Status: open
- Kind: usability, low
- Area: state/params.js:43-45, 118 (lower limits only)
- Found: visits J2D, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: thickness 1e9 mm is taken (header f = -15.15 nm, which agrees with the thick-lens formula for that glass and those radii); mirror Width 123456789012345678901234567890 is stored as 1.2345679e+29 mm and drawn as lines across the view. Nothing is said.
- Expected: refused beyond a stated size, or a warning.
- Reproduce: 
- Proposed: the limits are the owner's choice.

## US-33: Number boxes cut values short
- Status: open
- Kind: bug, medium
- Area: jek/tools/jekray/style.css:542-545 (panel boxes, ellipsis when not focused), 2249 and 2262 (Sweeps table boxes)
- Found: visits C3E, J2D, F7S; Sweeps From/To is US-4 in USERSIM-BUGS.md, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: with a panel scrollbar the box has 73 px: mirror X 100.000158 shows "100.000…" (needs 76 px); focal length 1.98867e-9 shows "1.98867…", which reads as 1.99 mm; 0.000018656 needs 92 px. Without a scrollbar 100.00016 just fits (79 px). Sweeps at 1400x900 with a panel open: From 100.0001 and To 100.0002 both show "100.0(" (45 px, need 67); the waveform shows "Triang" (60 px, need 74); the Tolerance placeholder shows "From–Tc".
- Expected: the value can be read; an exponent is never hidden.
- Reproduce: window with visible scrollbars, mirror X 100.000158, Enter. Sweeps: From 100.0001, To 100.0002.
- Proposed: size the value column to its content (or smaller type when too long), keep the exponent visible, widen the Sweeps cells. Layout choice.

## US-34: A refused focal length adds an undo step that undoes nothing
- Status: open
- Kind: bug, low
- Area: ui/panel.js:132 (beginEdit before the value is accepted); ui/parts/lens.js:127-128
- Found: visits J2D, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Focal length 0 then -5: both refused with "That focal length cannot be reached by scaling its faces", history goes from 0 to 1 to 2 steps, the Undo arrow lights, the lens is unchanged.
- Expected: no step.
- Reproduce: starting bench, lens, Focal length 0, Enter; look at Undo.
- Proposed: let onValue return false and drop the step.

## US-35: Ctrl+Z just after Enter does not undo the bench, and Escape does not leave the box
- Status: open
- Kind: usability, medium
- Area: ui/pointer.js:502 (bench keys ignored while a box has focus); ui/panel.js:237-242 (Enter moves to the next box)
- Found: visits J2D (C3E had one Ctrl+Z that changed nothing), 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: after Enter the next box has focus, so Ctrl+Z goes to the browser's text undo. If the value was clamped (wavelength -5 to 100), nothing visible happens, though a further history step is counted. If it was not clamped (500), focus jumps back to Wavelength, the old 632.8 returns as a new edit (2 steps, not 0) and further Ctrl+Z does nothing. Escape leaves focus where it is. The toolbar arrow works; so does Ctrl+Z after clicking the bench.
- Expected: Ctrl+Z undoes the change just made, or Escape leaves the box.
- Reproduce: laser wavelength -5, Enter, Ctrl+Z.
- Proposed: with nothing typed in the focused box, let Ctrl+Z undo the bench; Escape blurs. Low priority: most users use a mouse.

## US-36: Tab from a number box goes to the sweep button, and Return then adds a sweep
- Status: open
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

## US-45: A lens 0.2 mm or more off the beam's height bends a Gaussian beam twice, so the spot reads 1.2 mm in place of micrometres
- Status: fixed in f6f8a573. The faces are met in 3D past their rims too, so a face just left is no longer met again, and a real second meeting (a beam going back and forth between two faces) still is. The same commit puts right the s and p losses of a beam above or below a curved face's middle, which were the wrong way round. Left: a beam rising steeply (some 40°) and split at a screen's edge has its footprint there drawn unstretched up the face.
- Kind: bug, high
- Area: engines/trace.js:1480-1489 and 1504 (the "near" test for a beam that overlaps an element its reference ray misses)
- Found: visits F7S (blamed on two faint stray rays; that is not the cause), 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: opening bench, only the lens's Z changed. Screen, Gaussian beams: Z 75 and 74.9: 1.129 and 1.135 µm RMS, 91.79%.
  Z 74.8: 1.2066 mm, 87.93%. Z 74.5: 1.2078 mm, 87.93%. Z 76: 1.212 mm, 87.88%. In Rays the spot is 33.9 µm at Z 75 and 34.5 µm
  at 74.5, 91.79% both. The list of beams at Z 74.5 shows why: the beam leaves the back face 0.002 mm short of that face's
  vertex plane (the sag at 0.5 mm height), is then taken to be about to meet the same face again, and is refracted by it a second time
  (tip -0.01 becomes -0.02, the distance to focus 49.37 becomes 24.56 mm, one more 4% loss). Nearly all the light is in that second
  branch. The mirror plays no part: the same without it. The diffracted field is wrong too, as it follows these beams: screen power 87.70%, Strehl 0.001
  or less. Moving the lens sideways instead (Y 0.5) is right: 1.93 µm. Scan, Sensitivity and Monte Carlo give this wrong figure.
- Expected: about 1.3 µm RMS and 91.79% at 74.5, the spot 0.5 mm lower.
- Reproduce: opening bench, click the lens, Z 74.5, Enter, click the screen, read RMS spot.
- Proposed: in the near test, leave out a face of the element the beam has just left (`last`), or find where it meets the extended face in 3D at the beam's
  height, as the main test does. The first was tried on a served copy of the page (nothing in the repository): Z 74.5 gives 1.339 µm and 91.79%, Z 76 2.26 µm, two beams. The suites were not run on it. Test: a lens off in Z against the same lens off in Y.

## US-46: In Rays, a detector lit by one unpolarised laser along one path refuses to read
- Status: fixed in b68fd58e
- Kind: bug, high (no reading at all, and a wrong reason, with a new source's default polarisation)
- Area: engines/fibre-face.js:1243-1256 (`twoPaths`)
- Found: visits C3E ("4 paths" with two arms: two arms × two polarisations), 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: opening bench with a photodetector in the screen's place, Rays: "Not read: Light of HeNe 633 nm reaches it by 2 paths". The same
  with the lens taken away. With the source's polarisation set to p: 0.9179 mW. An unpolarised source is launched as an s and
  a p half with their own `fam`, and `fam` is part of what `twoPaths` counts as a path. The camera uses the same function.
- Expected: 0.918 mW, as Gaussian beams give. The refusal only where one launch arrives by two routes (docs, free-space/index.md:
  "a laser's light reaching a photodiode or a camera by two paths (a split beam brought back together) is not read").
- Reproduce: a source, a photodetector in front of it, Settings › Rays, click the detector.
- Proposed: count paths apart for each launch (put the polarisation state in the key `k`, not among the paths). Two sources split
  from one laser must still count as two paths.

## US-47: A small spot is lost from the screen's figures when wider light also reaches the screen
- Status: fixed in 5920afc5, with the photodiode's same fault in the diffracted field; the demos' snapshot in e51c9379
- Kind: bug, high
- Area: engines/fibre-face.js:1263-1294 (`gaussScreen`: one grid of 96 × 128 points over a window that holds every arrival). The photodiode in the diffracted
  field shows the same fault (likely the same kind of grid; line not traced)
- Found: visits A1N (part of the 520.7% case); none named it, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Gaussian beams, opening bench, lens Diameter changed. At 10 mm, 86.5% of the beam goes through the lens and 13.5% round
  it. The screen reads 13.16% and 2.36 mm RMS: only what went round. At 15 mm it reads 1.086% (a 12 mm detector there reads 0.918 mW). The
  window is then the whole 12 mm screen, so a point stands for 125 × 94 µm and a focus 2 µm across falls between points. With 7 wavelengths (window
  0.79 mm) the 632.8 nm spot reads 4.113 µm RMS in place of 1.129, and the total is 15% low. In the diffracted field, lens 15 mm: a 12 mm
  detector reads 0.00005 mW and a 3.6 mm one 0.325 mW, against 0.918 and about 0.91.
- Expected: lens 10 mm: about 0.92 mW, 92% of the light. Lens 15 mm: about 92%.
- Reproduce: opening bench, lens Diameter 15, click the screen.
- Proposed: integrate each launch over its own window (or each pair that interferes over theirs) and add the sums; keep the shared grid for the
  drawn profile only. A check: the grid's power against each arrival's own, worked out in closed form.

## US-48: "Peak irradiance" is half what it should be for an unpolarised source
- Status: fixed in 2cd3b88f (the figure Scan, the optimiser and the data export take too)
- Kind: bug, high
- Area: engines/diffraction.js:842 (`peak` from the strongest arrival alone, times its share `segW`)
- Found: visits G2E, C1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: C1S's bench (633 nm, w 2 mm, f 50.593, screen 49.391 mm past the lens): 6083 /mm² per unit power unpolarised, 12166 with p. The
  irradiance map's own highest point is 12085 in both. "Power arriving" is the total (91.79%) in both. My own integral over rays traced through the lens
  gives 12132. This is why G2E found the 80% radius and the peak at odds (9384 shown on that bench, 18767 with p; mine 18666).
  The other figures are right and agree with each other. C1S's bench, page against my integral: Strehl 0.541 / 0.536, FWHM 8.25 / 8.26 µm, 80% radius 6.30 / 6.17 µm.
  G2E's: Strehl 0.810 / 0.806, FWHM 6.62 / 6.64 µm, 80% radius 5.14 / 5.00 µm. A Strehl of 0.81 is right: the beam is a Gaussian of w 2 mm whose
  tails reach past 2 mm, where the lens's spherical aberration is larger. G2E's 0.99 is for light that stops at 2 mm.
- Expected: 12166 /mm² per unit power, whatever the polarisation.
- Reproduce: a source left unpolarised, a lens, a screen at the focus, Diffracted field, the screen's Diffraction tab; then set the source to p.
- Proposed: take the peak from all that adds up at the brightest point (the two halves of one unpolarised source at least). Scan, the optimiser and the data export take the same figure (`fpeak`).

## US-49: A screen reports over 100% of the light from a source with several wavelengths
- Status: fixed in 15749201
- Kind: bug, high
- Area: engines/screen-stats.js:304, `powerPct` in `gaussStats` (`new Map(A.map(a => [a.src.id, a.b.lmw]))` keeps one line's mW a source)
- Found: visits A1N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: the source's power is shared among its lines (`lineMw`, engines/trace.js:453), but the sum that arrives is divided by one line's
  share. Opening bench with 6 more wavelengths: 541.6% in Gaussian beams and in the diffracted field's Screen tab; 91.70% in Rays and in the Diffraction tab; a
  detector reads 0.917 mW of the 1 mW. A1N's 520.7% is 7 × 74.4%, the prism's true share. (541.6 is not 7 × 91.7 = 642 because of the lost spot above.)
- Expected: 91.7%.
- Reproduce: opening bench, source, More wavelengths "450, 486, 530, 580, 610, 656", click the screen.
- Proposed: add up the mW of each source's lines that reach the screen's sources: the key `src.id + nm`, or `lmw × sourceLines(src).length`, as Rays does.

## US-50: The Aberrations tab's figures are wrong unless the source's rays are in a line
- Status: fixed in 937eaa23
- Kind: bug, high
- Area: engines/pd-cavity.js:342-420 (`aberrations`: sets the number of rays but leaves the source's `pattern`), and `aberField` after it
- Found: visits C1S (NA 0.0425 against 0.0395), 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: the tab asks for a fan of 61 rays numbered across the pupil. With Hexapolar (the opening bench's pattern) it gets 2791 rays numbered ring by ring,
  and takes the middle number as the chief ray. C1S's bench, on axis, Line / Hexapolar / Grid: NA 0.0395 / 0.0425 / 0.0787; W040 0.077 / 0.110 / 1.417 waves; coma W131
  -0.102 / -0.169 / -1.067; a coma term Z8 on axis 0 / -0.011 / -0.261, where symmetry makes it 0. Cross gives W040 -0.077, the wrong sign. The Bench
  panel's 0.0395 is right (2 mm / 50.59 mm).
- Expected: NA 0.0395 and W040 0.077 waves with any pattern.
- Reproduce: a source with Hexapolar rays, a lens, a screen at the focus, Rays, Aberrations tab; change the pattern to Line.
- Proposed: set `pattern: 'line'` (and the fan's weights off) while the tab traces, and put it back after with the rest of `save`.

## US-51: The line under a part's name, and the greyed tabs, show the bench before the last change
- Status: fixed in ac192bf9
- Kind: bug, high (a wrong number in the most prominent place)
- Area: ui/panel.js:817-819 (the line), ui/panels.js:262 (the tabs), ui/actions.js:36-44: `changed()` syncs the panel, and only then asks for the drawing that traces the bench
- Found: visits A1N, J2D, E6S, C1S, C3E, D1S, G2E, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: screen Y 26.2 → 26 → 25.5 → 26.2: the line reads 1.129, 1.129, 9.452, 34.12 µm; the Readout 1.129, 9.452, 34.12, 1.129 µm. After Undo: line 1.129, Readout 34.12 µm,
  still so 8 s later. Light changed to Rays: line 1.129, Readout 33.88 µm. A screen placed in the beam: "No light reaches it" and its tabs greyed, above a Readout of 91.79%. Selecting the
  part again puts it right. C1S's "spot differs by which tab is open" is this: 2.549 µm was left over from Gaussian beams, 2.226 µm is the Rays value, and opening a tab draws the panel
  again after the trace.
- Expected: the line equal to the Readout.
- Reproduce: opening bench, click the screen, Y 26, Enter.
- Proposed: run the syncs that read the trace (the line, the tabs' greying) after the trace, with `updateReadouts()` (ui/render.js:1356), including when the diffracted field or a worker's answer arrives.

## US-52: The detector's line says "0 mW on it · 0 V out" where its Readout says "Not read"
- Status: fixed in 5a7bcedf
- Kind: bug, high (a false zero)
- Area: ui/optimise.js:124-127 (`partHeadline` takes `detectorReading(el).mw`, which is 0 when `refused` is set)
- Found: visits C3E, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: in Rays, with the part selected again: line "0 mW on it · 0 V out", Readout "Not read: …". The metrics `dmw` and `dvolt` give 0 as well, so a scan plots zeros (from the code; not run).
  The note under it sends the reader to "(View)"; the choice is in Settings.
- Expected: "Not read in Rays". No value for the metric.
- Reproduce: any detector that refuses (one unpolarised source is enough today), Rays, click away and back.
- Proposed: return no value where `refused`; the line says "Not read". "(View)" to "(Settings)" in ui/readouts.js:231. docs/jekray/free-space/source.md:67 also says View.

## US-53: A beam goes whole through a lens too small to pass 1% of it
- Status: open: the owner's choice, see Proposed
- Kind: bug, medium
- Area: engines/trace.js:1630 (`SPLIT_MIN` 0.01, line 125): when less than 1% lands on the lens the beam is neither split nor cut
- Found: visits J2D, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: opening bench, lens 0.1 mm across, 10 mm beam. Gaussian beams: 1.129 µm RMS and 91.79%, the same as at 25.4 mm. Rays: 2.67 mm RMS, 99.95%, which is
  right (0.02% of the beam meets the lens). Diffracted field: 0.015% arrives, so the light that goes round is missing. At 1 mm (2%) the beam is split and
  about 94% lands on the screen, as it should. The Bench panel's f/5.059 and NA 0.098 stay too: they take the source's width, not the lens's.
- Expected: about 94% in a wide patch; next to nothing focused.
- Reproduce: opening bench, lens Diameter 0 (becomes 0.1), click the screen.
- Proposed: where less than 1% lands on it, send the beam round, as line 1640 on does for a gain sheet or filter. The owner should decide: the comment there keeps the beam on a small mirror
  or lens on purpose, for cavities. A rule by case (the beam goes round unless it comes back from a cavity) is a physics choice.
- Proposed (23 Dec 2026, for the owner to agree): send the light where it goes whatever the share. Below 1% the beam goes round as the main branch, its field cut by the
  part's shadow, as a gain sheet's or a filter's already does (`bypassEvent`, trace.js by `past > fin`), and the little that lands is followed as a branch of its own while it is above the
  power floor. No rule by case is needed for a cavity: one whose mode fits its mirrors has nearly all its light on them, so it never comes to the 1%. What would change is a cavity whose
  mirrors are far smaller than its beam: its light would leave round the mirrors, as it would on a table, and its field runs, which now hold the beam on the mirrors and cut it to their rims at
  each pass, would lose it. To settle first: whether any demo or exercise relies on that, and what the extra branches cost. The Bench panel's f/number should then take the
  narrower of the source's width and the lens's opening. Test: a 0.1 mm lens in a 10 mm beam against the same bench without the lens.


## US-54: In the diffracted field, the line and the Screen tab's Readout give the Gaussian beam's figures
- Status: fixed in cf72b0cf as far as the wording goes: the line and the Screen tab say they are read from the Gaussian beams. Their figures from the field itself are left for overhaul 3 (PLANS.md)
- Kind: bug, medium
- Area: engines/screen-stats.js:156 (`if (lightMode() !== 'rays') return gaussStats(...)`)
- Found: visits G2E, C1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: C1S's bench: line "Spot 2.549 µm RMS", Readout w 5.097 µm; the Diffraction tab w 7.865 µm (RMS would be 3.93 µm). Nothing says the first two are another model's. The
  docs say "it never takes another model's figure".
- Expected: the field's figures, or the model named.
- Reproduce: source, lens, screen at the focus, Diffracted field; compare the Screen tab with the Diffraction tab.
- Proposed: take the RMS, w and power from the field's result once it is in ("being worked out" until then). PLANS.md has this as overhaul 3 ("a screen's readout tabs follow the bench's light
  model"), decided and not started; the owner agrees that plan first. Until then, "Read from the Gaussian beams" as the detector says.

## US-55: "Full width" in Gaussian light is the width of the calculation's window
- Status: the count is fixed in cf72b0cf ("Beams arriving", and in the docs' Screen page). The width is open: the owner's choice, see Proposed
- Kind: bug, medium
- Area: engines/screen-stats.js:307, `full: g.hi - g.lo` in `gaussStats`; the window is ±4w, engines/fibre-face.js:238
- Found: visits G1S, E1N, E6S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: 18.06 µm for w 2.258 µm: 8w, or 16 × RMS, cut at the screen's edges (12 mm on a 12 mm screen). No page of the docs defines it. In Rays it is the distance between the outermost rays, 159.3 µm on
  the same bench, which is a size of the spot. The optimiser and Scan offer it as a measure, and the data export writes it. "Rays hitting 2" beside it is the number of beams (s and p of one source), not rays.
- Expected: a width of the light, defined, or no row.
- Reproduce: opening bench, click the screen.
- Proposed: the owner chooses the definition: the 1/e² width (2w; 4 × RMS for a Gaussian beam) is the usual one for a laser, or leave the row out in Gaussian light. Name the count "Beams arriving" there, and add both to the docs' Screen page.
- Proposed (23 Dec 2026, for the owner to choose): in Gaussian light call the row "Width (1/e²)" and give 4 × RMS, the second-moment width (ISO 11146's D4σ), which is 2w for a Gaussian
  beam and still defined for fringes and several beams; keep "Full width", the distance between the outermost rays, for Rays. Scan, the optimiser and the data export then take the same figure,
  and saved sweeps of Full width in Gaussian light change by the definition (from 8w to 2w).


## US-56: The Bench panel gives the first source's figures on every tab, an empty one included
- Status: fixed in fec766b2 and 622efd50
- Kind: bug, medium
- Area: engines/trace.js:1151 (`probeSrc`: the first source in the whole project), ui/readouts.js:99-117 (shown whichever tab is open)
- Found: visits A1N, G2E, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: opening bench, then "+": an empty tab shows 50.592 mm, 26.19 mm, f/5.059, NA 0.09835 and "Dropped below the power floor 4". It is worse than a leftover: a second tab with
  its own source and a 100.58 mm lens still shows 50.592 mm. The counts are the project's too. A cleared project (File › New bench) shows none of it, as it should.
- Expected: the figures of the open tab's first source; none on an empty tab.
- Reproduce: "+" beside Bench 1.
- Proposed: take `probeSrc` from the open tab (it must then be in the trace's key, or the probes traced for each tab), and count per tab. Light that comes in from another tab through a link plane needs a choice.

## US-57: The Bench panel says 0 rays and "Dropped below the power floor 4" while a beam is drawn
- Status: fixed in fec766b2
- Kind: usability, medium (eight visits noted it; several doubted the program's numbers for it)
- Area: ui/readouts.js:113-114; engines/trace.js:2121 and 2135
- Found: visits A1N, J2D, E6S, D1S, G1S, E1N, F7S, A5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Gaussian beams, the default, trace no fan: 0 and 0. In Rays the same bench has 169 rays and 1014 segments. The 4 are the reflections off the lens's two faces (s and p), about 4% each against a floor
  of 0.1%: they are not below it. They are not followed because "Follow weak reflections" is off, and that is counted under the same name (680 in Rays).
- Expected: in Gaussian light, the beams from sources and the beam segments, or no row. Reflections not followed named as that.
- Reproduce: open the page, read the Bench panel.
- Proposed: rows by light model; two counters in place of one, "Weak reflections not followed" for line 2135 when only `ghosts` stops it.

## US-58: A screen gives its power as a percentage only
- Status: fixed in cf72b0cf
- Kind: usability, low
- Area: ui/readouts.js:124, ui/optimise.js:129
- Found: visits A5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: "91.79% of what its sources emit". With a 1 mW source the reader multiplies. The claim does not hold for a photodetector: it reads "Optical power 0.9179 mW". The docs (scripting.md) say a screen gives a share, and to
  use a photodetector for mW.
- Expected: mW beside the share.
- Reproduce: click the opening bench's screen.
- Proposed: `gaussStats` has the power in mW already (`g.power`); in Rays, the rays' weights times `raySc`. Show both. With several sources of different powers mW is the plainer of the two.

## US-59: The Rays tab says "Nothing has reached this screen" under a line that gives a spot
- Status: fixed in ebccbdec (the Aberrations tab too)
- Kind: usability, low
- Area: ui/panels.js:495 (`drawRayPlot`), and `aberReadout` ("No rays of a fan reach this screen.")
- Found: visits J2D, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: opening bench, Gaussian beams, Rays tab: the plot is empty with that sentence, under "Spot 1.129 µm RMS · 91.79% of the light". The tab is grey and its tooltip gives the reason ("Rays are traced in the Rays model: Settings › Rays"), but it can
  be clicked, and the page it opens does not say so. The Diffraction tab does.
- Expected: the tooltip's sentence in the tab's own text.
- Reproduce: click the screen, then Rays.
- Proposed: use the reason the tab already works out (`why.rays`, `why.aber`) as the note. Goes with overhaul 3 in PLANS.md.

## US-60: "2 beams arrive here … from separate launches" with one source
- Status: fixed in 545a6d93. Found on the way and fixed in 54d49ee5: that tab stopped at "Computing the field…" wherever it had a note about the grid to give, the opening bench included
- Kind: usability, low
- Area: ui/plots.js:401-403
- Found: visits G2E, C1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: docs, source.md: "An unpolarised source is two launches, s and p, of half the power each, which add as powers wherever they meet." The note on the screen does not say that the two are one source's halves when they do not interfere; the
  sentence for beams that do interfere does ("an unpolarised beam's other half"). "The figures are for the strongest" is where the halved peak above comes from.
- Expected: the note names the source and its two polarisations.
- Reproduce: Diffracted field, the screen's Diffraction tab, a source left unpolarised.
- Proposed: where the launches are one source's s and p, say so, or leave the note out once the peak counts both.

## US-61: Glass outside its measured range is flagged only in the lens's own Readout
- Status: the word in the Bench panel is fixed in 02439b9a. Absorption outside the range is open: the owner's choice, see Proposed
- Kind: usability, low
- Area: ui/readouts.js:60-75 (`rangeRows`)
- Found: visits J2D, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: J2D's "no warning" is half right. At 100 nm and at 1 mm the lens's Readout says "Outside N-BK7's range: … its formula is fitted over 300–2500 nm, so its index there is extrapolated". The docs, lens.md: "Light outside that range still gets the
  formula's index, carried on past its end, and the readout of the lens … says which wavelengths are outside the range". Where the wavelength is typed (the source) and in the Bench panel (31.329 mm at 100 nm, 32.231 mm at 1 mm) nothing says so. The glass
  also passes 83% to 84% there; N-BK7 is opaque at 100 nm.
- Expected: a word where the wavelength is set, or beside the system's focal length.
- Reproduce: opening bench, source Wavelength 100, read the Bench panel; then click the lens.
- Proposed: the same row in the Bench panel when any lens on the bench is outside its range. Whether glass should absorb there is the owner's choice (a physics choice: it needs transmission data).
- Proposed (23 Dec 2026, for the owner to choose): give a glass absorption only from data, the makers' internal transmission tables in their catalogues, as the extinction the engine already
  takes from a measured table (`k`, Beer and Lambert's law in the trace); outside the table hold no value and say so in the row there now. No edge put in by hand.
