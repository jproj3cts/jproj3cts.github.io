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
- Status: fixed in e3f64959. Confirmed 23 Dec 2026.
- Kind: usability (the words are out of date).
- Area: the empty bench's card, `src/ui/tours.js:183`.
- What happens: "Add a part with Add, at the top of the parts rail on the left (or press A)". The rail runs across the
  top of the bench; what is on the left is the Bench panel. The welcome card has it right ("across the top").
- Expected: the hint says where Add is.
- Reproduce: File › New bench, close the welcome card.
- Seen again: 23 Dec 2026, C2S, C4E, C5E, D2S, D7S
- Seen again: 23 Dec 2026, B1N, B2S, F8N, H1S, H4S, A2N
- Seen again: 23 Dec 2026, B5E, D3E, J5S, D6E, F2N (fixed; the frozen builds had the old words).

## US-2: Escape does not close a parts group's list on the rail
- Status: fixed in 26c64746. Confirmed 23 Dec 2026.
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
- Seen again: 23 Dec 2026, A2N, B1N, E2S, F4S, F5S, F8N, G6S, H1S, H4S, H5N, J1N. J1N read it as "the bench is already broken"

## US-4: A sweep's From and To boxes cut a long value short, so two different values look the same
- Status: fixed in 31e9d27f. Confirmed 23 Dec 2026.
- Kind: bug (display; the value kept is right).
- Area: the Sweeps window's Play table, `.rt-swtable td input` in `style.css` (3.3rem at the least).
- What happens: From 100 and To 100.001 (a mirror moved by 1 µm): To shows "100.0", with no sign that there is more.
  With 100.0001 to 100.0002 both boxes read "100.0". The Scan tab does not show the range.
- Expected: the value can be read, or is seen to be cut. Moves of a wavelength on a part tens of mm away are what an
  interferometer's sweep is for.
- Reproduce: at 1400x900, a mirror's ∿ beside X, type 100.0001 and 100.0002 in From and To, Tab.
- Seen again: 23 Dec 2026, D4E: typing From = -0.0005 widens its box and moves the To box 34 px to the right (1280x720), so the click meant for To lands in From and overwrites it; five actions to redo. Two columns of a fixed width would stop it. Fixed in e3723eb6 and 7ae34fea.

## US-5: The scan's plot gives no value under the pointer
- Status: fixed in 4e867e1e. Confirmed 23 Dec 2026.
- Kind: usability (something missing).
- Area: the Scan tab's plot (`src/ui/tours.js`, about line 600; `src/ui/optimise.js`).
- What happens: resting the pointer on the curve shows nothing. The caption gives only the one lowest and the one
  highest point, and the CSV needs an account. To read two neighbouring dark fringes the user ran two more scans, each
  narrowed by hand round one fringe.
- Expected: position and reading at the pointer.
- Reproduce: scan any setting, rest the pointer on the curve.
- Seen again: 23 Dec 2026, H5N

## US-6: A scan holds the whole page until it is done
- Status: fixed in 45de9a42. Confirmed 23 Dec 2026 (4.1 s in the visit, 3.7 s when replayed). Not noted by the user; from the page's
  own record.
- Kind: bug.
- Area: `scanSweep`, `src/ui/optimise.js:409`: every step is set and traced in one loop on the page.
- What happens: 201 steps on a five-part Michelson: the page answers nothing for about 4 s, about 20 ms a step. The
  Steps box takes up to 1001, so about 20 s at the same rate. (Timed on a 4-core container while it was being filmed;
  a person's computer should be quicker.)
- Expected: the page stays free, with progress and a way to stop.
- Reproduce: a Michelson, Sweeps › Scan, Steps 201, Scan; try to use the page meanwhile.

## US-7: Signed out, the "Free account" badge covers a sweep's remove button
- Status: fixed in b80ccb96. Confirmed 23 Dec 2026. Not noted by the user; seen while going through US-4's screens.
- Kind: bug (display).
- Area: the last cell of the Sweeps window's Play table (`rt-swacts`, `src/ui/sweeps-window.js`).
- What happens: at 1400 wide with a part's panel open, the badge beside the record button lies over the × that removes
  the sweep, and is itself cut off by the window's edge. A click on the badge's middle lands on Remove (its tooltip
  shows), so someone going for the free account would take their sweep away.
- Expected: badge and button side by side.
- Reproduce: signed out, 1400x900, the starting bench: select Fold mirror, the ∿ beside X; look at the row's right end.
- Seen again: 23 Dec 2026, E2S

## US-8: Sign-up note about exporting images appears when no export was asked for
- Status: fixed in e62dbf3d (the title in c8a6bcfe): after ten edits or five minutes, at a quiet moment, small in the bench's lower left corner
- Kind: usability, low
- Area: src/io/nudges.js:139-160 (benchEdited, workNudge, title at line 160); src/core/nudge.js (workDue)
- Found: visits C3E, A1N, A5S, C1S, J2D, E1N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: closing a panel does not trigger it. Signed out, it is due after 3 edits, or 60 s after the first edit, once the bench has been still for 2 s. It appeared 1.8 s after a third edit of Screen X with nothing closed. Four selections with no edit did not bring it. With View > Display open it waits, then appeared 0.6 s after the dialog closed (it looks again every 5 s), so it seems tied to the closing. Adding a sweep with the wave button is an edit. The title asks "Export this bench's images?" whatever the person was doing. The card is 384 x 287 px at the lower left of the bench. Once a session.
- Expected: a note offered after some work, with a title about keeping that work.
- Reproduce: signed out, close the welcome card, click Screen, set X to 26, 27, 28, wait 2 s.
- Proposed: change the title to fit the trigger. The timing and what the prompt offers are the owner's decision (the code comment says it is meant).
- Seen again: 23 Dec 2026, C4E, C5E, E4S
- Seen again: 23 Dec 2026, A2N, B1N, B2S, E2S, F4S, F8N, H5N, J1N. In F4S it came over the 3D view, in H5N on opening the Sweeps menu
- Seen again: 23 Dec 2026, A3N, B5E, C8D, J5S, E11D.
- Seen again: 23 Dec 2026, E3E 2 (the pop-up after the second part).
- Seen again: 23 Dec 2026, met by people after the fix: E10E, E12D, F9E, F10S still met the card unasked, over a playing sweep or the bench. The title now reads "Save this bench as a file?".
- Seen again: 23 Dec 2026, H2D 2, B6D 2.
- Seen again: 23 Dec 2026, C6S: the “Save this bench as a file?” note a minute in, while parts were being added.

## US-9: Welcome card offers a free account to someone signed in
- Status: fixed in 4ff4633c
- Kind: bug, low
- Area: src/io/nudges.js:119 (accountOffer), src/io/account.js:774 (account set to null before /v1/me answers), src/ui/boot.js:213 (card built 400 ms after boot)
- Found: visits F1S, D1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: with /v1/me answering at once, no offer. With it answering after 1.5 s, the card shows "Free account, one click" and keeps it after the avatar SV appears.
- Expected: no offer while the account is unknown; removed or never added once signed in.
- Reproduce: signed in, first visit, on a connection where /v1/me takes more than about 0.4 s.
- Proposed: add the offer only when accountKnown && !account; add it from accountLoadedHere if the card is still up.
- Seen again: 23 Dec 2026, D2S, D5S
- Seen again: 23 Dec 2026, G6S, H1S
- Seen again: 23 Dec 2026, D3E.

## US-10: Menu bar moves while the page loads, so a click lands on the next menu
- Status: fixed in 479f5215
- Kind: usability, low
- Area: jek/assets/css/jek.css:4-11 (font-display: swap). Not the account: the visit's screen 001 is in the fallback font.
- Found: visits D1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: at 1920 wide, with the fonts held back 3 s, File moves from x 221 to 207, Edit 265 to 248, View 311 to 292, Help 569 to 525. A click near the right of where File was opens Edit.
- Expected: the menus stay put.
- Reproduce: throttle the .woff2 requests, note File's place, let them arrive.
- Proposed: preload the two Source Sans weights the bar uses, or give the fallback face matching metrics (size-adjust).

## US-11: Bench is blank for a while after load
- Status: fixed in c6776e89
- Kind: usability, low (the several seconds seen on the visits did not happen here at normal speed)
- Area: likely the single built script of jek/tools/jekray.html: the bar paints before the script has run
- Found: visits D1S, F1S, A1N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: here the bar painted at 0.16 s, the bench at 0.64 s, the welcome card at 0.78 s. With the processor slowed 4x: 0.27, 2.2, 2.3 s; 6x: 0.22, 3.4, 3.6 s. Nothing on the empty area says it is loading. The visits ran on a loaded machine (their own logs show the page held for 1.5 to 2.6 s at step 0). The welcome card comes late by the same amount.
- Expected: a loading mark, or the bench sooner.
- Reproduce: DevTools, CPU 6x slowdown, reload.
- Proposed: a "Loading" line in page.html's stage, removed at the first frame.
- Seen again: 23 Dec 2026, F2N (blank page about 40 s, loaded machine).

## US-12: Tour card shows the word "null"
- Status: fixed in 9500375d
- Kind: bug, low
- Area: src/ui/tours.js:152 (replaceChildren is passed join, which is null on every step but the last when signed out, and on every step when signed in)
- Found: visits A1N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: "null" on its own line between the instructions and the buttons, steps 1 and 2 checked.
- Expected: no such word.
- Reproduce: Take the tour.
- Proposed: put join in the filtered list, e.g. ...[p, join].filter(Boolean).
- Seen again: 23 Dec 2026, F8N (the Exercises window has the same fault, an entry above)
- Seen again: 23 Dec 2026, A3N (fixed here).

## US-13: Tour names buttons that are not on screen
- Status: fixed in 6e889a38 and 92361947
- Kind: usability, medium
- Area: src/ui/tours.js:58-75 (the words), :129 (highlight falls back to Add)
- Found: visits A1N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: steps say "+ Add part"; the button reads "+ Add". Step 2 says "Add a lens with Lens"; no button reads Lens. The lens is inside the rail's unlabelled "Free space: Lenses" icon, or Add's panel. The highlight is not absent: the Add button gets the pulse class at steps 1 and 2, which does not say that Lens is under it.
- Expected: "Add, then Lens", with the Lenses icon or Add highlighted.
- Reproduce: Take the tour, add the source.
- Proposed: reword the three tours; point tourTarget at the group icon holding the part.
- Seen again: 23 Dec 2026, F8N
- Seen again: 23 Dec 2026, A3N (fixed here).

## US-14: Tour puts the source outside the view
- Status: fixed in 8321477c
- Kind: bug, medium
- Area: src/ui/tours.js:105 (tourPlace 90 mm left of the view's middle), :113 (scale chosen for the width with no right panel)
- Found: visits A1N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: at 1400x900, adding the source opens its panel; the bench narrows from 1070 to 740 px, about 80 mm each side of its middle. The source is put 90 mm left of the middle (x = -65 mm), so it is off the left edge and shows only in the minimap.
- Expected: the source in view.
- Reproduce: 1400x900, Take the tour, Add, Source.
- Proposed: place from the visible width, or fit the view after placing.
- Seen again: 23 Dec 2026, F8N
- Seen again: 23 Dec 2026, A3N (fixed here).

## US-15: Undo after opening an example leaves the example's name, light model and view
- Status: fixed in 73c398b5
- Kind: bug, medium
- Area: src/ui/tabs.js:141-160 (snapshot and restore leave out name, light, views); jek/tools/jekray/page.html:469 promises "Undo brings your bench back"
- Found: visits F1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: before: "Untitled bench", Gaussian beams, 4 parts, centre (-23.0, 7.0), 7.71 px/mm. Michelson example: its name, diffracted field, 6 parts, (-15, 2.8), 6.76. After Undo: 4 parts, but name "Michelson interferometer", diffracted field, (-15, 2.8), 6.76. From the code, ghosts, snap and the bounce limit are not restored either, and the same holds after File > Open.
- Expected: the bench as it was.
- Reproduce: first visit, File > Open an example, Michelson, Undo.
- Proposed: for the step taken when another bench replaces this one (checkpoint(true)), keep the whole project's settings, name and views.
- Seen again: 23 Dec 2026, F8N: after an exercise as well; checked in the current build, Undo there brings back name, light, notes and settings

## US-16: "New bench" clears every tab but says "the current bench"
- Status: fixed in bd8bc7cd (words only; what is cleared is unchanged)
- Kind: bug, low (Undo restores both tabs)
- Area: jek/tools/jekray/page.html:630-636; src/ui/tours.js:240 (newProject)
- Found: visits G2E, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: two tabs, 5 parts. Dialog titled "Start a new project?" says "The current bench will be cleared". After "Clear the bench": one tab, 0 parts. Undo: both tabs, 5 parts.
- Expected: words that say all benches go, or only the current tab cleared.
- Reproduce: add a tab, put a part on it, File > New bench.
- Proposed: "Every tab of this bench will be cleared", with one word for bench/project. Which of the two behaviours is meant is the owner's call.

## US-17: Hints and docs point to places that have moved
- Status: fixed in c633fdad (all but src/ui/tours.js:184 and getting-started.md:14, which are fixed with US-1)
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
- Seen again: 23 Dec 2026, F8N ("+ Add part")

## US-18: Dragging a group icon from the rail on to the bench does nothing
- Status: fixed in a2e34a74
- Kind: usability, low
- Area: src/ui/rail.js (.rt-rgroup is not draggable; tiles in its list are, src/ui/experimental.js:189)
- Found: visits C1S, G2E, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: press on the Lenses icon, move to the bench, release: parts 4 before and after, no list, no message. A click opens the list. The shortcuts list says "Drag a part from the list or the rail" (page.html:457).
- Expected: the list opens, or a word says to pick from it.
- Reproduce: as above.
- Proposed: open the group's list when a drag starts on its icon; correct the shortcuts line.
- Seen again: 23 Dec 2026, C4E, C5E, D7S
- Seen again: 23 Dec 2026, A2N, B1N, H1S, H4S
- Seen again: 23 Dec 2026, B5E.
- Seen again: 23 Dec 2026, met by people after the first fixes: E3E 1, dragging a group icon now opens its list, but a second drag is still needed.
- Seen again: 23 Dec 2026, H2D 1; a second drag still needed.
- Seen again: 23 Dec 2026, D11E, J3D: the list opens; a second drag is still needed.
- Seen again: 23 Dec 2026, D18E: the list opens; the tester still expected the part to drop.

## US-19: Bench's name disappears from the bar after the first change
- Status: fixed in 321a78d9
- Kind: bug, medium (cannot rename there, nor see which bench is open)
- Area: src/ui/tours.js:648 (rt-squeezed hides the name when the gap is under 136 px), style.css:1345
- Found: visits A5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: signed out, 1272x630 (A5S's window): gap 150 px and the name shows; after one edit Save gains its dot, gap 130 px, name hidden. Hidden at widths 1100 to 1262; visible from 1280 (gap 138) up, 1366 and 1920 included. At 1280 one more wide item in the bar would hide it.
- Expected: the name always stays (the comment in style.css says so).
- Reproduce: window 1272 wide, change any value.
- Proposed: keep the name with an ellipsis at a small minimum width and drop an icon or "Share" instead. Which item gives way is a layout decision.

## US-20: No way to hide parts' names in 2D
- Status: fixed in 72dfd08f
- Kind: usability, low
- Area: src/ui/menus.js:35-50 (Display has Larger, Smaller, A fixed size); only View > In 3D > Names in 3D exists
- Found: visits A5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Display offers no show or hide.
- Expected: a "Names" tick.
- Reproduce: View > Display.
- Proposed: a tick kept like the other display choices.

## US-21: Measure gives no hint that the ruler is dragged
- Status: fixed in 5e2931c6 (a line of words)
- Kind: usability, low
- Area: src/ui/actions.js:350-380 (setMeasure, measureDown/Up); page.html measure bar
- Found: visits A5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: M shows "Ruler Angle Clear Done" and a changed pointer. Clicking the lens then the mirror: 0 measurements, nothing drawn. A drag between them: 1. Only the shortcuts list says "drag a ruler".
- Expected: a line in the bar, "Drag from one point to another" (angle: "Click the corner, then each arm").
- Reproduce: M, click two parts.
- Proposed: the line, or also accept two clicks.

## US-22: Shortcuts window opens scrolled to its end
- Status: fixed in 3c36a274
- Kind: bug, low
- Area: src/ui/news.js:299-303 (showModal focuses the first focusable thing, the guide's download link at the foot; page.html:455-459)
- Found: visits A5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: at 1400x900 it opens at scrollTop 275 of a 1135 px content in an 860 px window, the very end. Same by the ? key.
- Expected: opens at the top.
- Reproduce: Help > Keyboard and mouse shortcuts.
- Proposed: autofocus on the heading or set scrollTop = 0 after showModal.
- Seen again: 23 Dec 2026, F8N

## US-23: "Leave site?" on closing although the bench is autosaved
- Status: fixed in 807030a9: asked only when the last edit could not be kept in this browser
- Kind: usability, low
- Area: src/ui/actions.js:644-649
- Found: visits D1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: after edits, closing raises the browser's question; its words cannot be changed by the page. The code comment: "leaving the page with changes not saved to a file (or the cloud): the browser asks first. This browser keeps the bench anyway [...] so the question is only a reminder".
- Expected: (usability) "may not be saved" contradicts "Autosaved in this browser".
- Reproduce: change a value, close the tab.
- Proposed: owner's call whether to ask at all when the autosave has succeeded.
- Seen again: 23 Dec 2026, D2S, D5S, D7S
- Seen again: 23 Dec 2026, H5N (on reload)
- Seen again: 23 Dec 2026, A3N, D3E, D6E.
- Seen again: 23 Dec 2026, H2D 3, B7S 7; the reload warning still shows although the bench is autosaved and came back; both could not tell whether work was safe.
- Seen again: 23 Dec 2026, D8E, D10S, D13S, D15S, D17E: all five said it made them unsure the bench would come back; it did each time.
- Seen again: 23 Dec 2026, D4E, D11E, D14E.
- Seen again: 23 Dec 2026, D9E, D12E, D16E, D18E: four experts, all read it as possible loss of work.

## US-24: A part's panel hides the part just selected
- Status: fixed in 4a45457e (the view moves only when the panel would cover the part)
- Kind: usability, medium
- Area: src/ui/render.js:61-75 (resize keeps everything where it was on screen when a panel opens)
- Found: visits A5S, E1N, F7S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: at 1400x900 the panel takes the right 330 px. Selecting Fold mirror (at x 1235 px before) leaves it, and the screen, outside the bench, which now ends at 1070; only the minimap shows them.
- Expected: the selected part stays in view.
- Reproduce: first visit, click Fold mirror in the Bench list or on the bench.
- Proposed: if the selected part falls under the panel, pan by the least that shows it. The comment shows the stillness is meant, so the owner should choose.
- Seen again: 23 Dec 2026, E4S (lens, mirror and screen hidden with the screen's panel and Sweeps open at 1280 × 720)
- Seen again: 23 Dec 2026, J1N; H1S, H4S and E2S add that the Sweeps panel covers the swept part and the view does not move
- Seen again: 23 Dec 2026, met by people after the first fixes: F3E 1, a selection of several is still covered.
- Seen again: 23 Dec 2026, met by people after the fix: F9E, screen 023. Same on the current build at 1391 x 808: click the lens; its centre stays at x 1036 under no panel (stage ends at 1061), so the view does not move, but its right half and name are against the panel and the fold mirror (x 1227) and screen are wholly hidden. Severity medium. The fix only looks after the selected part.

## US-25: Z is not marked as height in the Position rows
- Status: fixed in bd4268b2 (shown as "Z (height)"; the setting’s name in sweeps, scripts and files is unchanged)
- Kind: usability, medium (two users swept Z to move a lens along the beam)
- Area: src/ui/panel.js:836
- Found: visits E1N, F7S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: rows read "X mm, Y mm, Z mm". Z's hover text says "Its height above the breadboard: its optical centre. The beam is at 75 mm [...]". X and Y have none. Optics courses often use z for the beam axis.
- Expected: the row says height without hovering.
- Reproduce: click the lens, read Position.
- Proposed: name the row "Height (Z)". Owner's call, as the name is also in sweeps and scripts.
- Seen again: 23 Dec 2026, E2S, H5N

## US-26: Names that state a value keep it when the value changes
- Status: fixed in 71961717
- Kind: usability, low
- Area: the opening bench's and examples' saved names
- Found: visits A5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: wavelength set to 532 nm: still "HeNe 633 nm". Focal length set to 30 mm: still "f = 50 mm biconvex", with "f 30 mm" under it in the panel. Parts added by hand are named "Source 1" and so on, so only preset benches carry values.
- Expected: (usability) the opening bench's names should not go wrong on the first change.
- Reproduce: as above.
- Proposed: call them "Laser" and "Lens" on the opening bench, or drop a value from a name once it is edited. Owner's call.
- Seen again: 23 Dec 2026, C8D.
- Seen again: 23 Dec 2026, A4N: “Prism, N-SF11” after the glass is changed to N-BK7.

## US-27: Minimap draws the light red whatever its colour
- Status: fixed in 8ccf91a7
- Kind: bug, low
- Area: src/ui/actions.js:326 (fixed rgba(255,120,80) / rgba(225,85,40))
- Found: visits A5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: source at 532 nm (colour #65ff00, green on the bench): the minimap's beam stays red-orange.
- Expected: the beam's colour.
- Reproduce: set the laser to 532 nm and select a part so the minimap shows.
- Proposed: stroke each beam with its own colour, as the bench does.
- Seen again: 23 Dec 2026, C8D.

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
- Seen again: 23 Dec 2026, C8D (fixed: "Limited to 501 or less").

## US-31: A lens face radius smaller than half the diameter is accepted
- Status: fixed in 8fd736a1 for a radius or focal length typed in a panel, and in 390d1cd6 everywhere else, as the owner chose: a radius, diameter, width, clear radius or conic that would leave a face short of its edge is refused in the panels, the Optics and RF designers and scripts; a sweep and the optimiser are held to the limit; a file with such a face opens, and the part says which face it is. The limit is |R| ≥ h√(1 + k), and none at k ≤ −1
- Kind: bug, medium
- Area: state/params.js:34 (a surface's R is only nulled at 0, never checked against the clear radius)
- Found: visits J2D, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: R1 = 1e-9 mm on a 25.4 mm lens. A sphere of that radius spans 2e-9 mm, not 25.4 mm. The lens is drawn with a cone for a face, the header reads "f 0.001989 nm, BFL -2.4339 mm" (the formula R/(n-1) gives 1.94e-9 mm), and the system focal length, back focal distance, f/number and NA rows vanish without a reason.
- Expected: refused with a reason, or the clear radius of that face cut to |R| and shown so.
- Reproduce: click the starting lens, Faces, Radius 1: 1e-9, Enter.
- Proposed: check |R| against the face's clear radius (with its conic constant). Refuse or trim is a modelling choice for the owner.

## US-32: Lengths have no upper limit
- Status: by design: the owner chose no upper limit on lengths or sizes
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
- Seen again: 23 Dec 2026, H5N (Return went to the Angle box)

## US-37: Closing and reopening Sweeps drops the scan plot and caption but leaves its PNG and CSV buttons
- Status: fixed in 753e395e
- Kind: bug, low
- Area: ui/tours.js:585-594 (SW_FILL.scan hides the canvas and caption, not the canvas's save row); the same shape in SW_FILL.tol, ui/tours.js:387-406 (likely)
- Found: visits F7S, G2E, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: scan, close with ×, reopen, Scan tab: no plot, no caption, PNG and CSV in the empty area. The scan's numbers are still held for File > Export > Data. Changing tabs alone keeps the plot.
- Expected: the plot kept, or plot and buttons gone together.
- Reproduce: any sweep, Scan, ×, open Sweeps again, Scan tab.
- Proposed: keep the last scan and redraw it, or hide the save row with the canvas.

## US-38: The scan's "where it is set now" line does not move with the setting, and is missing if the setting was outside the range
- Status: fixed in 18ea25f6
- Kind: bug, medium (the caption says something untrue)
- Area: ui/tours.js:600-615 (draws the line at the value held when Scan was pressed, never again); ui/optimise.js drawScan (no handling of a value outside From to To)
- Found: visits E6S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: screen Y 26.2, scan 15 to 40, then type Y = 30: the line stays at 26.2. Scan 30 to 40 with Y = 26.2: no line, and the caption still says "The dashed line is where it is set now".
- Expected: the line follows the setting; outside the range the caption says so.
- Reproduce: as above.
- Proposed: redraw from the current value on bench changes; drop or change the sentence when outside.

## US-39: The scan's Steps and plot are not kept over a reload
- Status: fixed in fe0a0619
- Kind: usability, low
- Area: ui/tours.js:599 (#scanN is a page field, not saved; the scan is held in memory only)
- Found: visits D1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Steps 201, reload: the sweep is kept, Steps reads 41, the plot is gone. The docs say "41 steps unless set" and nothing about keeping them.
- Expected: Steps kept with the sweep.
- Reproduce: 
- Proposed: keep the scan's step count in the bench or the browser. Owner's choice whether results are kept.
- Seen again: 23 Dec 2026, D7S (Steps back to 41, plot gone)
- Seen again: 23 Dec 2026, D3E, D6E (plot gone after reload).
- Seen again: 23 Dec 2026, D4E, D11E: Steps and range kept, the scan’s plot not (D4E’s was a five-minute scan).

## US-40: A tolerance ± typed on the Play tab does not show on the Tolerance tab
- Status: fixed in 08661e52
- Kind: bug, medium (the box is empty while the study uses the value)
- Area: ui/tours.js:387-406 (tab filled once; its boxes not bound to the sweep); ui/sweeps-window.js swShow (swFilled)
- Found: visits F7S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: with the Tolerance tab opened once, then 0.3 typed in Play: the Tolerance box stays empty with placeholder "16.2 to 36.2" after the ± sign, while the sweep holds tol 0.3, which tolSpread uses. The other direction works (0.7 typed on Tolerance shows on Play). Checked with a Pro account.
- Expected: both tabs show the same value.
- Reproduce: Pro, sweep a setting, open Tolerance, go to Play, type 0.3 in Tolerance ±, go back.
- Proposed: bindSync the .rt-tolpm boxes, or refill the tab when shown.

## US-41: Export data keeps the scan of a bench that New bench has cleared
- Status: fixed in b17bea1d and 1c487ed4
- Kind: bug, high (another bench's numbers go out in a file)
- Area: engines/data-export.js:29-30 (STUDIES is never cleared); ui/tours.js:240 newProject (likely the same on opening a file, not tried)
- Found: visits G1S (label), G2E, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: scan, File > New bench, Export data: every kind reads (0) except "Sweep results (1)". The zip holds scan.csv with the old bench's "Screen: y, RMS spot" rows under the new bench's name. Sensitivity, Monte Carlo and optimiser results are held the same way (by the code).
- Expected: (0).
- Reproduce: Pro, sweep, Scan, New bench, File > Export > Data, tick Sweep results, Export.
- Proposed: clear STUDIES whenever the project is replaced.

## US-42: The Export data window does not say what Sweep results holds or that its counts cover every tab
- Status: fixed in 27374e33
- Kind: usability, low
- Area: io/data-export.js:137 and fill(); engines/data-export.js:278-285 (dataCounts)
- Found: visits G1S, G2E, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: one sweep plus one scan reads "Sweep results (2)" with the hint "the sweeps set, RF frequency sweeps and the bench's studies". With an empty Bench 2 in front, the window says "The numbers behind this bench" and counts Bench 1's parts (Readouts 1, Screen data 1, Beams 8, The bench 4). The files have a tab column.
- Expected: the scan named, and "all tabs" said.
- Reproduce: scan, open the window; add a tab and open it again.
- Proposed: list the studies by name in the hint; say "every tab" when there is more than one.

## US-43: Rows in Export data move 11 px when nothing is ticked
- Status: fixed in 9717b253
- Kind: usability, low
- Area: io/data-export.js say() (the note under the formats shrinks from two lines to one and the centred dialog re-centres)
- Found: visits G2E, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: at 1400x900 the first row goes from y 347 to 358.
- Expected: rows stay put.
- Reproduce: open Export data, untick the ticked kind.
- Proposed: give #dataNote a fixed minimum height.

## US-44: A paused sweep leaves the setting where it stopped, and nothing on screen says how to get back
- Status: fixed in 46b2f01f (Pause still leaves the setting where it stopped, by design; the row now offers the way back)
- Kind: usability, low
- Area: ui/sweeps.js:189-198 (playNow takes a checkpoint at the first play), 303-309 (pause)
- Found: visits E1N (F7S noted it), 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Z 75, play and pause: 82.07; one Undo gives 75 again. After two play and pause rounds one Undo gives the first pause (82.07) and a second gives 75. Removing with × leaves the value (84.66), and Undo restores the sweep. The × tooltip says the setting stays; Pause says nothing and the slider has no mark for the starting value.
- Expected: a visible way to put it back.
- Reproduce: 
- Proposed: a "back to where it was" control or a mark on the slider. Whether Pause should restore is the owner's choice.
- Seen again: 23 Dec 2026, D7S (left at 153.64°)
- Seen again: 23 Dec 2026, E2S (after removing the sweep)
- Seen again: 23 Dec 2026, met by people after the first fixes: E3E 3, the slider replaces the value (entry above). G4D and others liked the link.
- Seen again: 23 Dec 2026, met by people after the fix: E10E removed the row and lost the "Back to" link; see the entry above.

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
- Seen again: 23 Dec 2026, C5E (also with the iris gone)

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
- Seen again: 23 Dec 2026, C8D (fixed).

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
- Seen again: 23 Dec 2026, C4E (255.4 where 511 is right)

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
- Seen again: 23 Dec 2026, D5S (148.1% where 74.04% is right; two wavelengths)
- Seen again: 23 Dec 2026, C8D (fixed).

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
- Seen again: 23 Dec 2026, C2S, C4E, D5S, D7S (line and Readout apart during a sweep), E4S (line 143.7 µm, Readout 186.7 µm). New: the Rays tab's plot and CSV too, above
- Seen again: 23 Dec 2026, A2N, B1N, H4S
- Seen again: 23 Dec 2026, A3N, B5E, C8D, D3E, D6E, J5S (fixed).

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
- Seen again: 23 Dec 2026, C5E ("(View)" where the choice is in Settings)

## US-53: A beam goes whole through a lens too small to pass 1% of it
- Status: said, in c6956389, as the owner chose: the figures are as they were, and the part says that most of the beam misses it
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
- Status: fixed in cf72b0cf as far as the wording goes: the line and the Screen tab say they are read from the Gaussian beams. Their figures from the field itself are left for overhaul 3 (PLANS.md). The line under the name says it first since 22756c0a
- Kind: bug, medium
- Area: engines/screen-stats.js:156 (`if (lightMode() !== 'rays') return gaussStats(...)`)
- Found: visits G2E, C1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: C1S's bench: line "Spot 2.549 µm RMS", Readout w 5.097 µm; the Diffraction tab w 7.865 µm (RMS would be 3.93 µm). Nothing says the first two are another model's. The
  docs say "it never takes another model's figure".
- Expected: the field's figures, or the model named.
- Reproduce: source, lens, screen at the focus, Diffracted field; compare the Screen tab with the Diffraction tab.
- Proposed: take the RMS, w and power from the field's result once it is in ("being worked out" until then). PLANS.md has this as overhaul 3 ("a screen's readout tabs follow the bench's light
  model"), decided and not started; the owner agrees that plan first. Until then, "Read from the Gaussian beams" as the detector says.
- Seen again: 23 Dec 2026, C2S (100% through a slit mask), C4E, D5S, E4S, G5S. New: "No light reaches it" behind a slit, above
- Seen again: 23 Dec 2026, J1N's bench in the diffracted field: 1.129 µm behind any iris
- Seen again: 23 Dec 2026, G3E: the panel’s line and the Diffraction tab give two sizes
- Seen again: 23 Dec 2026, met by people after the first fixes: G3E 2, 3; E5E 5; G4D. The screen now says "from the Gaussian beams", and all three still looked for one answer or did not expect the headline to ignore a mask (91.79% against 3.7%). G3E detector 0.36774 mW (field) beside screen 0.4212 mW with its own model named. The export says nothing (entry above).
- Seen again: 23 Dec 2026, C7E account.

## US-55: "Full width" in Gaussian light is the width of the calculation's window
- Status: fixed: the count in cf72b0cf, the width in 5cbe8244, as the owner chose (Width (1/e²), 4 × RMS, in Gaussian light)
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
- Seen again: 23 Dec 2026, C4E, D2S
- Seen again: 23 Dec 2026, A2N, B1N. B1N worked out that it is 16 × RMS
- Seen again: 23 Dec 2026, B5E, D3E.
- Seen again: 23 Dec 2026, B7S 1; "Full width 16 mm" under a 4 mm beam, on the slide the tester was making.
- Seen again: 23 Dec 2026, I3E, J4E.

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
- Seen again: 23 Dec 2026, A2N, F8N
- Seen again: 23 Dec 2026, A3N, E11D (fixed).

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
- Seen again: 23 Dec 2026, C4E, D2S, D5S, E4S, G5S
- Seen again: 23 Dec 2026, A2N, B1N, E2S, F4S, F5S, F8N, G6S, H1S, H4S, H5N, J1N. J1N read it as "the bench is already broken"
- Seen again: 23 Dec 2026, A3N, B5E, C8D, J5S, E11D, F2N.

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
- Status: fixed in ebccbdec (the Aberrations tab too); the sentence in the plot’s place, not under it, in bd0ad0fc
- Kind: usability, low
- Area: ui/panels.js:495 (`drawRayPlot`), and `aberReadout` ("No rays of a fan reach this screen.")
- Found: visits J2D, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: opening bench, Gaussian beams, Rays tab: the plot is empty with that sentence, under "Spot 1.129 µm RMS · 91.79% of the light". The tab is grey and its tooltip gives the reason ("Rays are traced in the Rays model: Settings › Rays"), but it can
  be clicked, and the page it opens does not say so. The Diffraction tab does.
- Expected: the tooltip's sentence in the tab's own text.
- Reproduce: click the screen, then Rays.
- Proposed: use the reason the tab already works out (`why.rays`, `why.aber`) as the note. Goes with overhaul 3 in PLANS.md.
- Seen again: 23 Dec 2026, D2S, D5S, G5S. New: the Aberrations tab's Source list is empty with no reason
- Seen again: 23 Dec 2026, C8D.
- Seen again: 23 Dec 2026, met by people after the first fixes: E7E 3 saw a "completely blank" Rays plot. The sentence "Rays are traced in the Rays model" is there, under the empty plot and its export buttons, and an expert missed it. Put it in the plot's place.

## US-60: "2 beams arrive here … from separate launches" with one source
- Status: fixed in 545a6d93. Found on the way and fixed in 54d49ee5: that tab stopped at "Computing the field…" wherever it had a note about the grid to give, the opening bench included; the particle’s Trap and Scattering tabs (D18E) fixed in 805ea03c
- Kind: usability, low
- Area: ui/plots.js:401-403
- Found: visits G2E, C1S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: docs, source.md: "An unpolarised source is two launches, s and p, of half the power each, which add as powers wherever they meet." The note on the screen does not say that the two are one source's halves when they do not interfere; the
  sentence for beams that do interfere does ("an unpolarised beam's other half"). "The figures are for the strongest" is where the halved peak above comes from.
- Expected: the note names the source and its two polarisations.
- Reproduce: Diffracted field, the screen's Diffraction tab, a source left unpolarised.
- Proposed: where the launches are one source's s and p, say so, or leave the note out once the peak counts both.
- Seen again: 23 Dec 2026, C4E
- Seen again: 23 Dec 2026, H1S
- Seen again: 23 Dec 2026, D18E: a particle’s Trap and Scattering tabs say “2 beams, from separate lasers” for one unpolarised source (ui/panels.js:177, ui/scatter.js:432).

## US-61: Glass outside its measured range is flagged only in the lens's own Readout
- Status: fixed: the word in the Bench panel in 02439b9a; absorption by the makers' own transmission tables, as the owner chose, in f3aac81e. Outside a table (N-BK7's runs 300 to 2500 nm, so at 100 nm still) no value is held, the glass is taken as clear and the panels say so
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

## US-62: The Diffraction tab stops with an error when a part has detail finer than the grid
- Status: fixed (the commit that adds this entry)
- Kind: bug, high
- Area: src/ui/plots.js:11 (`gaussSrcs`, written among the imports); build.mjs `split`, which leaves everything above a module's first blank line out of the page
- Found: visits C2S, E4S, G5S, 23 Dec 2026 at 8402c8fa, from the page's own errors ("gaussSrcs is not defined", 31 times in all)
- What happens: whenever the tab has to say that a mask, a steep wavefront or a full grid makes its figures rough, the function that writes the note is missing from the built page. The panel stops drawing half way: the old map stays with "Computing the field…" under it, for good. In E4S a playing sweep also stood still from then on; that part has not been made to happen again.
- Expected: the note, and the map.
- Reproduce: the opening bench with the lens's radii at 14 and -14 mm (or a mask with a slit 0.05 mm wide), Settings › Light › Diffracted field, the screen's Diffraction tab.
- Seen again: 23 Dec 2026, C2S, E4S, G5S (see above)

## US-63: A mask's amplitude does nothing to a Gaussian beam: 100% of the light goes through any mask, a black one included
- Status: fixed in 885648e7
- Kind: bug, high
- Area: engines/trace.js:1849 ("the reference ray is not light: the field takes the mask's amplitude"; the beam's power share `qShare` is left alone). A stop's is cut, at 1770-1777.
- Found: visits C2S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: 532 nm, w 2 mm, screen 1000 mm on, Gaussian beams. Screen's line, by mask amplitude: double slit (2 × 0.05 mm) 100%, `circ(r/0.5)` 100%, `0.5` 100%, `0` 100%, all 1.0011 mm RMS. An iris of 1 mm in the same place: 11.75%, 247.7 µm (closed form 11.75%). The diffracted field with the pinhole mask: 11.72%. Nothing on the mask, the screen or in the docs' mask page says that Gaussian beams leave the amplitude out.
- Expected: 3.98% for the double slit, 11.75% for the pinhole, 25% for amplitude 0.5, 0 for amplitude 0.
- Reproduce: a source, a Mask with preset Pinhole, 1 mm (or amplitude 0), a screen; click the screen.
- Proposed: multiply `qShare` by the mean of A² over the beam's Gaussian on the mask (`maskBeamFit` already walks such a lattice), as the stop does. The width after it is a physics choice for the owner: refit as the stop does, or keep the beam and say on the screen that a mask's diffraction needs the diffracted field.

## US-64: A mask that is not round is worked out as a round one: rings in place of straight fringes, and 0.6% of the light in place of 4%
- Status: fixed in 4715815f
- Kind: bug, high
- Area: core/mask.js:460 `popMaskRound` (tests 12 points on rings at 0.05, 0.2, 0.45 and 0.9 of the mask's half-width only), used in engines/beam-tree.js:109
- Found: visits C2S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: on a 25.4 mm mask those rings are at 0.64, 2.5, 5.7 and 11.4 mm. Anything nearer the axis is missed, every point reads the same, and the round solver runs with x as the radius. Double slit 0.25 / 0.05 mm, w 2 mm: engine "round", power 0.615% at 256, 512 and 1024 points, a disc with rings. The same slits as a Stop: "2d", 3.96% (closed form 3.98%), straight fringes. A square hole `rect(x/0.5)*rect(y/0.5)`: "round", 3.04%, where a square passes 3.90%, and no note at all. The note for the double slit says "only roughly right: choose Fine accuracy"; Fine gives the same rings. With the mask 10 mm or less across the test finds the slits and the pattern is straight. Same on both builds (the frozen one shows no note, US-62).
- Expected: straight fringes 2.13 mm apart, 3.98%.
- Reproduce: source 532 nm, waist radius 2; Mask, amplitude `abs(abs(x)-0.125)<0.025`; screen 1000 mm on; Diffracted field, Diffraction tab.
- Proposed: take a mask as round only if its formula uses r and lambda and no x, y or theta (the parser knows), or for functions without a formula sample the rings over the beam's width as well as the part's, on enough radii to meet the grid. Test: square hole and double slit against the Stop.
- Seen again: 23 Dec 2026, E5E 6 (an x-only Custom mask treated as a ring: 0.4495% against 3.7%).

## US-65: A slit narrower than a grid sample, centred on the beam, gives NaN% and a black map
- Status: fixed in 4715815f
- Kind: bug, high
- Area: engines/field2d.js:1281-1289 (`refitM`: divides by the light's width squared, which is 0 when one column of samples holds all the light; likely)
- Found: visits C2S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: mask `abs(x)<0.025`, `rect(x/0.05)`, or either with a height, w 2 mm: "Power arriving NaN%", "Peak irradiance NaN /mm²", "Beam radius w ∞, ∞", black map, at 256 and 512 points. At 1024: 2.13%. Slit 0.1 mm at 256: 4.01%. The same 0.05 mm slit as a Stop: 1.989% at every grid (closed form 1.995%). At 512 points no note says the slit is too fine; at 256 one does.
- Expected: 1.99%, first dark at 10.6 mm.
- Reproduce: as above with amplitude `abs(x)<0.025`.
- Proposed: never let the refitted width fall below about a sample (a sample's own second moment, d²/12), and carry the slit's known edges as the stop does. A figure that is not finite should read "not resolved" and name the part.

## US-66: Searching Add for "slit" or "double slit" finds only Mask, not Stop, which has both
- Status: fixed in e938c98f
- Kind: usability, medium (it sent C2S into the three faults above)
- Area: ui/part-uses.js:31-32 (`mask: 'aperture slit double slit …'`, `stop:` has no slit)
- Found: visits C2S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Add, "slit": Mask alone. "iris": Stop alone. The Stop's Shape list has Slit, Double slit and Slit comb with width and separation boxes, and gives 3.96% and the right fringes.
- Expected: Stop first.
- Reproduce: Add, type "slit".
- Proposed: add "slit double slit grating comb knife edge" to stop's words and take the slits off mask's.
- Seen again: 23 Dec 2026, E5E 4 (no slit preset), likely.

## US-67: The mask's formula boxes give no units, no list of functions, and cut the formula short
- Status: fixed in 622fc498
- Kind: usability, low
- Area: ui/parts/mask.js (the amplitude and delay rows)
- Found: visits C2S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: the tip reads "Amplitude, A(x, y)". That x is in mm along the mask, y is out of the plane, and `rect`, `circ`, `step` exist is in the docs only.
- Expected: the variables, their unit and an example beside the box.
- Reproduce: Mask, point at the amplitude box.
- Proposed: a line of text under the table with the variables, mm and one slit example. (Not run separately; read from the visit's screen 030 and the docs.)

## US-68: In the diffracted field, a screen behind a slit says "No light reaches it" while its Diffraction tab reads 3.96%
- Status: fixed in 753f7dba (the field's own figure in the line waits for the owner's overhaul)
- Kind: bug, high
- Area: engines/screen-stats.js:156
- Found: visits found while checking C2S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Stop, Double slit 0.25 / 0.05 mm, w 2 mm, screen 1000 mm on. Line: "No light reaches it". Diffraction tab: Power arriving 3.957%. With a single 0.05 mm slit the same (1.989%). With a mask in place of the stop the line says 100%, C2S's "header disagrees with the readout".
- Expected: the field's 3.96%.
- Reproduce: as given.
- Proposed: goes with US-54. Until then, in the field the line should not claim that no light arrives. In Gaussian beams the same bench also reads none of the 3.98%: worth a look with it.

## US-69: In Rays, an iris clips across the bench only, so it passes light as an upright slot
- Status: fixed in 986d958b
- Kind: bug, high
- Area: core/stl.js:412-417 (`stopBlades` as flat strips) and engines/trace.js:761 on (`zInside`: a stop is `zSquare`, as tall as its plate)
- Found: visits C5E (its 53.85% and 97.8%), 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: a new source's rays are Hexapolar, a round beam traced in 3D. Beam 2 mm across, iris 1 mm: 53.85% through (11 rings), 59.56% (41), Grid 60.86%. A uniform disc through a round hole half its width is 25%; through a slot that wide it is 60.9%, which is what comes out. A mask `circ(r/0.5)` in the same place passes 23.55%. The docs' stop page says "a round hole of the clear aperture's diameter" and, under Assumptions, that "rays stay in the plane, so they see only its width"; source.md says every ray is traced in 3D, and that has been a new source's default since.
- Expected: 25%. (Not 39.3%: a fan is a uniform pupil by design, source.md: "The ray fan's rays carry equal power: a fan is a uniform pupil, not a Gaussian one".)
- Reproduce: source w 1 mm, Stop 1 mm, screen, Rays.
- Proposed: test a ray that carries a height against `stopMargin(el)` (it exists, and holds the slit's height too), as `open` does for a box's wall. Update the assumption in stop.md. Lines of rays stay as they are.
- Seen again: 23 Dec 2026, found again by a second checker

## US-70: The iris's "Power stopped" reads 0% in Gaussian beams and in the diffracted field
- Status: fixed in 986d958b
- Kind: bug, high (a false zero)
- Area: ui/readouts.js:296-300, engines/pd-cavity.js:537 (`blocked` counts rays only); the share taken at engines/trace.js:1770-1777 is not kept
- Found: visits C5E, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: 1 mW, w 1 mm. Iris 2 mm: detector 0.8646 mW, "Power stopped 0%", and the line under the name "Stops 0% of the light reaching it". Iris 1 mm: 0.3935 mW, 0%. Knife edge on the axis: 0.5000 mW, 0%. Diffracted field: 0.8634 mW, 0%. The optimiser offers the same figure as a measure (ui/optimise.js:90).
- Expected: 13.5%, 60.7%, 50%.
- Reproduce: opening page, a source, a Stop, click the stop.
- Proposed: in Gaussian beams add w × (1 − through) to `blocked` where `qShare` is cut; in the field, the field's own loss there, or "read in Rays or Gaussian beams".
- Seen again: 23 Dec 2026, B2S, J1N (closed iris, 0% too)

## US-71: Opening bench, diffracted field: the lens's aberration is left out, the spot comes out 7.6 times too bright, and the advice given does not help
- Status: fixed in 656832ea (up to 2048 points; where even that cannot follow a lens, said above the figures)
- Kind: bug, high
- Area: engines/field.js:592-605 (`dropAb`: all of a surface's aberration dropped when the grid cannot follow it out to 2.5 w), ui/plots.js:411 (the note)
- Found: visits G5S (named it: rays 80 µm, field 94% within 10 µm), 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: w 5 mm. Page: peak 34454 /mm² for p light, FWHM 4.43 µm, 80% of the light within 4.6 µm, 94% within 10 µm; the same at 256, 512 and 1024 points. My own ray trace and diffraction integral (N-BK7, 3.1 waves at 5 mm): peak 4510 /mm², FWHM 8.2 µm, 24% within 5 µm, 39% within 10 µm, 77% within 50 µm; rays alone put 39% within 10 µm. Check of my integral: at w 2 mm the page's field has the aberration and we agree (peak 11667 against 11620, FWHM 8.39 against 8.6). So the first bench anyone opens is wrong by a factor of 7.6 in the field.
  On the current build a note says so, last in the panel, below the fold; the frozen copy stopped with an error there (US-62). The note says "choose Settings › Fine accuracy" or "raise the source's grid points". Neither changes a figure: the solver has already gone to 1024 points by itself.
- Expected: the aberrated spot; or no figures.
- Reproduce: open the page, Settings › Light › Diffracted field, click the screen, Diffraction tab.
- Proposed: this is a round field, one line of samples: `POP_N_MAX` 1024 could go to 4096 for it (about 2000 points are needed here). Where it still cannot follow, keep the aberration as far out as the grid can. The note first in the list, near the figures, and without "Fine" when 1024 is already in use. The cost of more points is the owner's choice.
- Seen again: 23 Dec 2026, G4D 4 (Strehl 0.246 round against 0.032 in 2D).

## US-72: "System focal length" has the wrong sign whenever the light comes to a focus inside the system
- Status: fixed in 8d329702
- Kind: bug, high
- Area: engines/trace.js:2521 (`efl = (ahead ? 1 : -1) * |h / tan u|`: the sign is that of the back focal distance)
- Found: visits D2S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: f 100 lens at X 100, f 200 lens moved. X 250: page -132.26 mm, back focal -65.7 mm; f1·f2/(f1+f2-d) = +132.3 mm. X 380: -942.6 mm against +943. X 400 (D2S): -16.43 m against +16.53 m. X 450: +410 mm against -409.9 mm. X 150, no focus inside: 79.6 mm, right. The size is right to under 1%, and the back focal distance's sign is right.
- Expected: +132.3 mm.
- Reproduce: two lenses f 100 and f 200, 150 mm apart, collimated source, read the Bench panel.
- Proposed: the sign from the outgoing slope against the incoming height (the outer ray crossing the axis is what tells them apart), with the handedness turned once for each mirror. Test: a relay and a folded one.
- Seen again: 23 Dec 2026, H5N (one lens and a fold mirror)
- Seen again: 23 Dec 2026, E11D (lens at x -33 on the opening bench: -50.592 mm, still on this build).

## US-73: "Radius holding 80%" and the enclosed energy curve go in steps, a few percent out
- Status: fixed in b47336fd
- Kind: bug, medium
- Area: engines/diffraction.js:596-598 (round field: a ring's whole power is added when the radius reaches the ring's sample)
- Found: visits C4E (0.918, 0.924 and 0.876 of w, where 0.897 is right), 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: a clean Gaussian at a focus, w 33.9 µm. 80% radius over w: 0.918 at 256 points, 0.876 at 512; one Rayleigh range off: 0.883, 0.896, 0.903. 50% radius 0.605 and 0.590. Exact: 0.897 and 0.589. FWHM is right to 0.05%. The CSV holds the steps (share 0 for the first radii). The scan and the optimiser offer the 80% radius, so its best point jumps between rings.
- Expected: 0.897 at any grid.
- Reproduce: source w 1 mm, f 100 lens, screen at the focus, Diffracted field; Normal, then Fine.
- Proposed: spread each ring's power over the radii between its neighbours, or integrate the profile already interpolated (`psf`) and scale it to the total. The same for the 2D branch at 678, which bins by rounding.

## US-74: Phase and Polarisation maps save the irradiance map's numbers, under its name
- Status: fixed in eb122fbf
- Kind: bug, high (the file does not hold the plot's numbers, and nothing says so)
- Area: ui/plots.js:474 (`plotCsv(cv, el.name + ' irradiance map', …)` whichever `view` is open)
- Found: visits G5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: opening bench, Diffracted field. CSV from Irradiance, Phase and Polarisation: byte for byte the same file (885367 bytes, columns along_mm, out_of_plane_mm, irradiance, incoherent). The three PNGs differ and are right, but all are named "Screen irradiance map.png".
- Expected: phase in radians or waves (`P.ph`, `P.pa`); S1, S2, S3 for polarisation; "phase map" and "polarisation map" as names.
- Reproduce: Diffraction tab, Phase, CSV; open the file.
- Proposed: choose name, columns and rows by `view`.

## US-75: After a change of light model the Rays tab keeps the old plot, its caption and its CSV
- Status: fixed in ac192bf9, with US-51: tried again, the tab's line, its reason and its CSV all follow the model
- Kind: bug, medium
- Area: ui/actions.js:36-44, as US-51
- Found: visits E4S (line and tabs), found while checking G5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Rays tab open, Settings › Gaussian beams. Eight seconds later the tab still says "338 rays" under its plot and the line "Spot 33.88 µm RMS" (Gaussian: 1.129 µm), and CSV saves the rays' numbers.
- Expected: the new model's line, and the reason the tab is empty.
- Reproduce: opening bench, Rays, screen's Rays tab, then Settings › Gaussian beams.
- Proposed: with US-51; clear `_csv` when a plot has nothing to draw.

## US-76: Exported plots: names that are not the plot's, and a picture of nothing
- Status: fixed in 63e816a6 (the irradiance, phase and polarisation maps’ export is US-74’s)
- Kind: usability, low
- Area: ui/plots.js:236-258, ui/panels.js:495-546
- Found: visits G5S, D5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Spot diagram saves as "Screen up.csv", Ray fan as "Screen position from centroid.csv" (names taken from the up axis). An empty plot: CSV refuses ("no numbers to save yet"), PNG saves a blank "plot.png". "Data" beside PNG and CSV saves the whole screen's file, not this plot's; two testers expected this plot's numbers or a table.
- Expected: the name in the Plot list; the same refusal for both; "All screen data (CSV)".
- Reproduce: Rays tab, Spot diagram, CSV.
- Proposed: pass the plot's own label as the file name; refuse a PNG when `_csv` is empty; rename Data.

## US-77: "One wavelength only" under a plot that shows two
- Status: fixed in 32c8f8c2
- Kind: bug, low
- Area: ui/panels.js:546 (added for every ray plot but power)
- Found: visits D5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: 633 and 532 nm through a 600 /mm grating, Arrival angle against position: 676 rays, both groups drawn (18.6° and 22.3°), caption "676 rays, one wavelength only". Both in one colour.
- Expected: no such words here; each wavelength in its colour.
- Reproduce: source with a second wavelength, grating, screen, Rays, that plot.
- Proposed: keep the words for the plots that do use one wavelength (phase, wavefront).

## US-78: Profiles with two spots: one is shown, set at 0, and the plot does not say which; its title is printed over
- Status: fixed in 4bb51e53
- Kind: usability, low
- Area: ui/plots.js:560-590
- Found: visits D5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: spots at -3.8 and +3.6 mm. Profiles shows one peak at 0; no wavelength, and 0 is the spot's middle, not the screen's. "of the peak" and "solid: in the plane, dashed: out" run together at the panel's usual width.
- Expected: the wavelength and source named; the words apart.
- Reproduce: as above, Diffracted field, Profiles.
- Proposed: name the arrival in the caption when more than one laser line lands; put the solid/dashed key under the plot.

## US-79: The irradiance, phase and polarisation maps open on the whole face, so a focus is a dot or nothing
- Status: fixed in b6702682 (under a quarter of the face across; kept to the light until the view is changed, and only growing while a sweep plays)
- Kind: usability, medium (the opening bench's map is black)
- Area: ui/plots.js:462-464 (range ±L, the face)
- Found: visits C4E, G5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: opening bench: a 12 mm window, a spot 8 µm across, no visible light. C4E: 34 µm on 25 mm, a single pixel. The map itself is worked out over ±15 µm, so the detail is there.
- Expected: the map framed on the light, or one press to do it.
- Reproduce: opening bench, Diffracted field, Diffraction tab.
- Proposed: open on the map's own rectangle when it is a small part of the face, with "Whole face" beside Reset. The default view is the owner's choice.
- Seen again: 23 Dec 2026, G3E: a 7 µm spot on a 25.4 mm screen
- Seen again: 23 Dec 2026, G3E 1.

## US-80: "null" printed in a polariser's panel
- Status: fixed in 41c82653 (with nine more of the kind, in JEKray, JEKion, JEKfilm and JEKcad; a test refuses it)
- Kind: bug, low
- Area: ui/parts/waveplate.js:66 (`rows.append(…, wp ? readRow(…) : null)`)
- Found: visits D7S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: "null" on a line under Diameter, for every polariser. Not for a waveplate or a filter.
- Expected: no such word.
- Reproduce: add a Polariser, click it.
- Proposed: append the row only for a waveplate. The build could refuse `append(… : null)`; US-12 was the same fault.
- Seen again: 23 Dec 2026, E10E ("null" in the polariser's panel); testers' build predates the fix.

## US-81: A scan of a diffracted-field measure with the bench in another light model says only "Nothing read there at any step"
- Status: fixed in a18e88ad (greyed in Scan, Optimise and Tolerance; scanning in the measure’s own model is still the owner’s choice)
- Kind: usability, medium
- Area: ui/tours.js:645
- Found: visits D2S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Measured with "Diffracted field", Beam radius w: in Rays and in Gaussian beams all 41 steps empty, with that sentence. In Diffracted field: 4.326 µm to 112.6 µm.
- Expected: "The bench is in Rays: choose Settings › Diffracted field", or the family greyed with that tip.
- Reproduce: sweep the screen's Y, Scan, Diffracted field, Scan.
- Proposed: grey the families the light model cannot read, or say it before the scan runs. Scanning in the measure's own model would be better still: the owner's choice.

## US-82: The scan's plot stays, unmarked, after the bench is changed, and its axis has no unit
- Status: fixed in d1150d19
- Kind: usability, low
- Area: ui/tours.js:636-660; ui/optimise.js:410 (`sx = { kind: 'plain', title }`)
- Found: visits D7S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: three polarisers, scan 0 to 0.5 mW. The 45° one deleted: same curve and caption (the bench now goes from 0 at 90° to 1 mW at 0°). Across axis: "P20: axis", no °.
- Expected: "of the bench before the last change"; "axis (°)".
- Reproduce: as given.
- Proposed: keep the bench's undo mark with the scan and say when it is behind; add the setting's unit to the title and the CSV heading.

## US-83: Nothing on the bench shows which light model it is in
- Status: fixed in dfdbaca9
- Kind: usability, medium
- Area: page.html, ui/render.js:490
- Found: visits D2S, G5S, C2S, D5S, C5E, D7S (looked in View, or found it through a grey tab's tip), 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: the model decides every figure (opening bench RMS: 33.88 µm in Rays, 1.129 µm in Gaussian beams), and it is seen only by opening Settings.
- Expected: the model named beside the view, one press from the other two.
- Reproduce: open the page.
- Proposed: a three-way switch left of 2D / 3D and drawn as it is: Rays | Gaussian beams | Diffracted field, the one in use
  marked. A press does what Settings › Light does, as one Undo step, and Settings keeps its three. It takes about 260 px,
  so where the bench is narrower than about 600 px it would show the model in use alone and open the three. It changes the
  layout, so the owner decides.

## US-84: A centroid's sign follows the screen's own axis, opposite to the bench's for a screen as it is added
- Status: fixed in e8608bd5 (the place on the bench, for a flat, upright screen)
- Kind: usability, medium (gives the wrong sign of a magnification)
- Area: parts/screen.js:13-15 (a new screen has angle 180), engines/screen-stats.js
- Found: visits D2S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: light 1 mm above the axis on a new screen reads a negative centroid. D2S's inverted image at -2.0007 mm on the bench read +2.0007 mm. The note under the figures says "along the screen from its centre", not which way.
- Expected: the direction shown.
- Reproduce: source at Y 1, a new screen, read Centroid.
- Proposed: mark + on the drawn screen's end, or add the place on the bench beside it ("at Y -2.0007 mm").

## US-85: Rays that a mask stops are not drawn before the mask either
- Status: fixed in 6e4b8fb7
- Kind: bug, low
- Area: engines/trace.js:1851-1853 (likely: the segment up to the mask is kept with the power left after it)
- Found: visits C2S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: beam 4 mm wide, two slits 0.05 mm: between the source and the mask only the two threads that will pass are drawn; in the visit no ray met a slit and nothing was drawn, from the laser on. The Bench panel says 338 segments drawn.
- Expected: the 4 mm beam up to the mask, as before a Stop.
- Reproduce: the double-slit mask, Rays.
- Proposed: keep the segment before the mask with the power it arrives with.

## US-86: A bench without optics says "System focal length: collimated: the beam leaves parallel"
- Status: fixed in 8d329702
- Kind: usability, low
- Area: ui/readouts.js:109-111, engines/trace.js:2505
- Found: visits D2S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: a lamp alone, or a source and a screen, reads that. A lamp's light does not leave parallel. (System figures that change when the source is moved, -16.4 to -18.6 m at Y 1, are by design: three thin rays about the first source's own ray, on a system within 0.4% of having no power.)
- Expected: no row until something bends the light.
- Reproduce: empty bench, add a Lamp.
- Proposed: `firstOrder` returns null when no probe met a part that refracts or reflects.

## US-87: The grating's Readout gives its orders for the first wavelength only
- Status: fixed in 4c138391
- Kind: usability, low
- Area: ui/readouts.js:256
- Found: visits D5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: 633 and 532 nm: only "At 633 nm". D5S read 532 nm (18.61°) off a plot.
- Expected: both, as a lens gives its focal length at each wavelength.
- Reproduce: a second wavelength on the source, click the grating.
- Proposed: a row or a choice for each wavelength that lands on it.

## US-88: The Examples button looks like "save a picture"
- Status: fixed in 6b25bbe1 (another icon, and the word at 1700 px and wider)
- Kind: usability, low
- Area: page.html:270 (`data-icon="gallery"`, a picture in a frame, beside Save)
- Found: visits D2S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: pressed to export a figure; the Examples window opened.
- Expected: an icon or word for examples.
- Reproduce: look at the bar.
- Proposed: the word "Examples", or another icon.
- Seen again: 23 Dec 2026, G6S, H5N
- Seen again: 23 Dec 2026, F2N

## US-89: Add's window covers the bench it asks to be dragged on to
- Status: fixed in af549ecd (after a drop on the bench it stays closed, as after a click)
- Kind: usability, low
- Area: ui/rail.js (likely)
- Found: visits D5S, C4E, C5E (each lost a first drop), 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: "drag onto the bench to put it there"; a drop on the window itself does nothing and says nothing. From the visits' screens; not run again.
- Expected: the window out of the way during a drag.
- Reproduce: Add, drag Source a short way, let go over the window.
- Proposed: hide or fade it from the drag's start.
- Seen again: 23 Dec 2026, D3E, J5S.
- Seen again: 23 Dec 2026, E7E 1.
- Seen again: 23 Dec 2026, B6D 1; fixed for after a drop, the window still covers the left of the bench while open.

## US-90: Waist radius, Beam width and Divergence change one another without a word
- Status: fixed in 1ac4939d
- Kind: usability, medium as usability
- Area: ui/parts/source.js (the Rays and Field sections)
- Found: visits D2S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: from the visit: waist 0.01 mm, then divergence 2.3°: waist 0.00708 mm at -0.248 mm; waist 0.01 again: divergence 0. It could not have a 10 µm waist and a fan of 2.3°. Not run again.
- Expected: the panel says they are linked.
- Reproduce: 
- Proposed: a line of text in both sections, or a short highlight of the row that followed.
- Seen again: 23 Dec 2026, C8D.

## US-91: The field and the Gaussian beam put a relay's focus in different places
- Status: by design; the wording or the choice is the owner’s
- Kind: usability, low
- Area: 
- Found: visits D2S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: field 15.59 µm at X 601.2, Gaussian 14.17 µm at 602.0. My own ray trace and diffraction integral: w 15.7 µm at 601.2, 15.5 at 601.6, 17.2 at 602; 25.7 at 600 (page 25.9). The field is right: the two spherical lenses' aberration moves the best focus back. The Gaussian beam is paraxial (docs, index.md: "the Gaussian beam's paraxial model and the exact rays can differ, as they should").
- Expected: 
- Reproduce: 
- Proposed: 

## US-92: Gaussian beams hardly dim after a polariser
- Status: fixed in a0af725f, as the owner chose: the shading follows the power more strongly. How a beam is drawn after an iris is as it was
- Kind: usability, low
- Area: 
- Found: visits D7S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: 1, 0.5, 0.25 mW after three polarisers. Brightness over the background: envelope 32, 28, 23; rays 149, 128, 106. The same proportion, on a much fainter drawing.
- Expected: 
- Reproduce: 
- Proposed: 

## US-93: The Sweeps panel, as it opens, covers the parts being swept
- Status: fixed in a3d9e36b (in 2D; the 3D view has its own camera, which is left where it is)
- Kind: usability, medium
- Area: ui/sweeps-window.js, ui/render.js
- Found: visits E4S, H1S, H4S, J5S, D3E, F7S, 23 Dec 2026, at 1024 × 700 to 1920 × 1080
- What happens: the panel takes the lower part of the bench, and a part there, often the one swept, goes under it.
- Expected: the swept part, or the selected one, stays in sight.
- Reproduce: opening bench, sweep the lens's X, Sweeps › All sweeps….
- Proposed: pan by the least that shows it, as US-24 does for a part's panel; zoom out only if the bench left cannot hold it.
- Seen again: 23 Dec 2026, E10E; not reproduced on the current build.

## US-94: A part dragged in from Add or a rail list lights the bench up as if a file were being dropped
- Status: fixed in 8e8e7521
- Kind: usability, medium
- Area: ui/rail.js, ui/tours.js (the file drop's sign)
- Found: visits B5E, D3E, 23 Dec 2026
- What happens: "Drop a .zmx, .stl, .jekray or .jekpack file" over the whole bench, and nothing of where the part will go.
- Expected: the part drawn where it will land, as a part being moved is; the sign for a file alone.
- Reproduce: drag any tile from the Add window or a rail list over the bench.
- Proposed: as expected.
- Seen again: 23 Dec 2026, met by people after the first fixes: E3E 2, E5E 3, E7E 2 saw "Drop a .zmx…" while dragging a part. It did not show on the current build.
- Seen again: 23 Dec 2026, E10E (bench lit as a file drop when dragging a Source tile from the rail); not on the current build.

## US-95: The light through a small iris is wrong, and a closed one lets some through
- Status: fixed in 885648e7
- Kind: bug, high for a pinhole, low for a closed iris
- Area: engines/trace.js:134-159 (`apertureShare`: 64 x 64 samples over ±2.6 w, each counted in part by its distance from the edge). For w 5 mm a cell is 0.41 mm. Likely also line 1752 on, where the share has a floor (closed and 0.1 mm give the same number)
- Found: visits J1N (the closed iris: 0.0001988%), 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: opening bench without lens and mirror; "true" is 1 - exp(-2a²/w²):
  | Aperture | Trace's share (two halves added) | True |
  |---|---|---|
  | 5 mm | 39.43% | 39.35% |
  | 2 mm | 7.66% | 7.69% |
  | 1 mm | 2.157% | 1.980% |
  | 0.5 mm | 0.682% | 0.499% |
  | 0.3 mm | 0.271% | 0.180% |
  | 0.1 mm | 0.0002% | 0.0200% |
  | 0 | 0.0002% | 0 |

  On the opening bench's screen, which should read 91.79% of the true share: 0.626% at 0.5 mm (0.458%), 0.2487% at 0.3 mm (0.165%). A 0.1 mm pinhole passes about 100 times too little. A closed iris reads "Spot 1.129 µm RMS · 0.0001988% of the light".
- Expected: the true share, and "No light reaches it" for a closed iris.
- Reproduce: opening bench, Stop at X -30, aperture 0.5, then 0.
- Proposed: sample the opening rather than the beam when the opening is the smaller (or use `cellShare`, which engines/fibre-face.js already has, or the closed form for a round centred hole). A share of 0 ends the beam.

## US-96: In Gaussian beams, the spot behind an iris stays the size it was without one
- Status: fixed in 4d3b8b67 (the note at the screen and the docs; how the bench draws the beam past a hole is left to the owner)
- Kind: usability, medium
- Area: ui/readouts.js (screen); docs free-space/stop.md, "The field"
- Found: visits J1N (the beam drawn at 10 mm past a 5 mm hole; the spot still 1.129 µm), 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: at 5, 1, 0.5 and 0.3 mm the screen reads 1.129 µm RMS each time. Behind a 1 mm hole at f 50.6 mm the first dark ring has a radius of 1.22 λf/D = 39 µm. In the diffracted field the line under the name gives the same 1.129 µm (US-54). The bench draws the beam past the hole at its full width.
- Expected: a note on a screen that a cut beam reaches: "cut on its way; its spread from the cut is in the diffracted field".
- Reproduce: opening bench, Stop at X -30, 1 mm, click the screen.
- Proposed: that note, a line in the docs, and the envelope drawn no wider than the hole. The owner should decide whether the drawing changes.

## US-97: A laser at 0 mW is still drawn, and in Rays the screen says it gets 91.79% of the light
- Status: fixed in cd8f922f
- Kind: bug, medium
- Area: ui/render.js:492 and 780: `powerTop` is 0, `byPow` is then falsy, and the light is drawn as with fading off (line 545). For the figure in Rays: engines/screen-stats.js:234 (`powerPct` from ray weights, not mW)
- Found: visits J1N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Power 0: the beam is drawn to the screen, one step paler (pixel 67,59,58 against 79,59,54 at 1 mW). Gaussian beams and the field: "No light reaches it". Rays: "Spot 33.88 µm RMS · 91.79% of the light".
- Expected: no light drawn, no reading in any model, and on the source "0 mW: it sends no light".
- Reproduce: opening bench, source, Power 0; then Settings > Rays, click the screen.
- Proposed: tell "no top known" from "top is 0", and do not launch a source of 0 mW, or skip its light in both places.

## US-98: A share link loses the light model, the accuracy, the boxes and how the bench is shown
- Status: fixed in 56918bef
- Kind: bug, high (whoever opens the link reads other numbers)
- Area: io/share.js:77-121 (`shareData` lists what it sends; `serialize()` in state/elements.js:565 has more). The same data makes the QR code, the embed and the old #p= link
- Found: visits none noticed. H4S shared a bench in Gaussian beams, the default, so "light included" passed by luck, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: shared and opened in a fresh browser:
  - light: diffracted field, logarithmic → Gaussian beams, linear
  - accuracy Fine → Normal; hardware Imperial → Metric; the mark of a power floor typed by hand gone
  - boxes: 1 → 0
  - name size (3 mm; fixed size 20 px) → 1.43 mm, not fixed; grid holes off → on
  - from the code, not tried: `mods`, the modules a bench carries

  The opening bench shared in Rays: the sender's screen reads 33.88 µm RMS, the reader's 1.129 µm. The Share box says "Anyone with the link opens this bench as it is now". Kept: parts, sweeps, suppressed parts, notes, view, snap, interactions, power floor, ghosts, the part panel. The current build loses the light and the boxes too.
- Expected: the bench as it is.
- Reproduce: Settings > Rays, Share, open the link in a private window.
- Proposed: start from `serialize()` and leave out what equals the default. Add a test that a bench with every setting changed comes back the same. Links already made cannot be mended.

## US-99: A shared bench with a sweep gives no sign of the sweep
- Status: fixed in 4f2f8dca
- Kind: usability, low
- Area: io/share.js:33 (`uiState`: part panels only, not the Sweeps panel); the words at io/share.js:209
- Found: visits H4S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: H4S shared with the Sweeps panel open and playing; the reader got a still bench with the Sweeps panel shut. In my own run the link's state held the part panels and nothing of the Sweeps panel. The box says "the same panels open … and its sweeps ready to play". The embed has a Play button; the page has none.
- Expected: the Sweeps panel open if it was, or Play in the "A shared bench" bar.
- Reproduce: add a sweep with the panel open, Share, open the link.
- Proposed: put the dock's state and tab in `ui`, or a Play button in `sharedBar`.

## US-100: Opening Share makes and stores a new link each time anything at all differs, a selection or zoom included
- Status: fixed in f8e8a143: the window opens on the links there are, and Make a link makes one (0e5de641: the same bench gives the same link)
- Kind: bug, medium (a free account has three links)
- Area: io/share.js:169-181 (`shortLink` is keyed by the whole data, `ui` and `view` included); 199-203 (made on opening the box)
- Found: visits H4S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Share: 1 link. Share again: still 1. Select another part, Share: 2. Zoom, Share: 3. The list shows three rows alike: name, code, date, "opened 0 times". From `FREE_LINKS = 3`, a free account's would then be used up.
- Expected: a link made when asked for, and rows that can be told apart.
- Reproduce: signed in, Share, Close, click another part, Share.
- Proposed: open the box with the links there are and a "Make a link" button; or reuse the link when only the view or selection differs. Add the time to each row and "a link stays as the bench was when it was made". Making one on opening saves a click, so the owner should choose.

## US-101: Share, signed out: the way out it offers asks for an account again, and it says links need JEKrayPro
- Status: fixed in f217069c (the words, and the way out that did not work signed out)
- Kind: bug, medium
- Area: io/nudges.js:37-48 (`shareSignIn`); ui/actions.js `saveFile` (behind `accountGate`); jek-api/src/links.js:43
- Found: visits H5N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: "Or send it as a file: save it as a .jekray file" opens "Saving the file needs a free account". The box also says "Short links come with JEKrayPro", while the Share button's own tooltip says "a free account keeps three at once; JEKrayPro any number", which is what the API gives, and File > Copy a share link is marked "Free account".
- Expected: only ways out that work; "a free account keeps three links".
- Reproduce: signed out, Share, then "save it as a .jekray file".
- Proposed: take the line out, or let the file be saved from there (what is free is the owner's decision). Correct the sentence about links.
- Seen again: 23 Dec 2026, F2N (share window says Pro where the menu says Free account; the file offered instead needs an account too).

## US-102: The embed's "Open in JEKray" is half under the 2D/3D tabs
- Status: fixed in 1339cf3a
- Kind: bug, medium
- Area: style.css:894 (`.rt-embedbar`, right 0.6rem, bottom 0.6rem) under `.rt-benchtabs`
- Found: visits H4S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: at 1272 x 630 the button runs from x 1148 to 1262 and y 590 to 620; the 2D and 3D tabs cover it from about x 1192 and y 602. It reads "Open i".
- Expected: the whole button.
- Reproduce: the Share box's embed address in a window.
- Proposed: put the bar above the tab strip (bottom: the strip's height + 0.6rem).

## US-103: Opening a file or link with a suppressed part reports it as "left out", though it is there
- Status: fixed in aa31d829
- Kind: bug, medium (it tells the user their file is faulty)
- Area: io/open.js, `checkImport` (lines 74-84): `got` holds the project's elements, not the suppressed ones, which are kept apart
- Found: visits none; found while checking H4S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: "Opened, with 1 change … Spare: type "screen" is not one of source, mirror, lens, screen, stop…: left out." The part is on the bench, struck through in the list. Both by File > Open and by a share link.
- Expected: no report.
- Reproduce: suppress a part, save, open the file.
- Proposed: build `got` from `allParts()`.

## US-104: A power floor just under 50% puts out an unpolarised laser that keeps 96% at each face
- Status: fixed in cb646289
- Kind: bug, low (nobody needs a floor this high; Draft uses 1%)
- Area: engines/trace.js:1169 (`floorOf`) and the tests `w < floorOf(fo)`; an unpolarised source is two launches of half its power
- Found: visits F5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: in Rays, floors 40 and 45%: 91.79% on the screen. 47%: "No light reaches it" (each half carries 0.479 past the first face and 0.459 past the second). 50%: dark after the first face. The same source polarised, floor 50%: 91.79%. In Gaussian beams the floor of 50% stops nothing (91.79%). Nothing says that the floor stopped the light.
- Expected: the floor taken against the ray's own launch.
- Reproduce: Rays, Bench settings, Power floor 50.
- Proposed: compare with the launch's own weight (halve the floor for each half). Say in the Bench panel when light above 1% was dropped.

## US-105: "Ray segments drawn" does not count segments, and "Interactions per ray" does not move it
- Status: fixed in 2e5d759d (the probes were already left out of the count at the limit)
- Kind: bug, low
- Area: ui/readouts.js:129 (`T.rays.length`, pieces of ray kept, not legs)
- Found: visits F5S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: 1014 with the light reaching the screen (338 lines of 4 straight legs: 1352) and 1014 with Interactions 2, where the light ends at the mirror. Stopped at the limit: 343, for 338 lines (three first-order probes and others are counted too). The back focal distance changes from 26.19 to 49.39 mm, since the mirror is no longer reached: right for that setting, but not said.
- Expected: a count of legs, or no row.
- Reproduce: Rays, Bench settings, Interactions per ray 2.
- Proposed: sum the legs (`rayLegs`), leave the probes out of `limited`. Goes with US-57.

## US-106: Zoom to selection in the 3D view moves the hidden 2D view
- Status: fixed in c591e6a2
- Kind: bug, medium
- Area: ui/actions.js:703 (the menu's `zoomToSelection` has no 3D case; the right-click menu's, line 282, has one)
- Found: visits F4S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: lens selected, 3D, View > Zoom to selection: the camera does not move. The 2D view goes from (-44.4, 7.0) at 7.71 px/mm to (0, 0) at 19.42. The Z key in 3D does move the camera.
- Expected: the camera moves; the 2D view stays.
- Reproduce: as above, then back to 2D.
- Proposed: `V3D.active() ? V3D.zoomSel() : …` in the menu's handler (and the same for button in the panel of several parts, ui/panels.js:1150).

## US-107: View › Side panel does nothing when there is nothing closed to bring back
- Status: fixed in 1ac4939d
- Kind: usability, low
- Area: ui/tours.js:295; page.html:133
- Found: visits A2N, F4S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: it only undoes the × of the Bench panel. With a part's panel closed by × (which also drops the selection), or with both panels open, nothing happens. The item has a + icon, is not greyed, and cannot close a panel. "Parts list and readout" beside it does the hiding and showing. Its tooltip: "The panel of the selection, or of the bench, after its × closed it".
- Expected: a tick that shows and hides, or no item.
- Reproduce: click a part, close its panel with ×, View > Side panel.
- Proposed: take it out, or make the two items one. Layout: the owner's choice.

## US-108: The Exercises window ends with "nullnullnull"
- Status: fixed in 1e8451e1
- Kind: bug, low
- Area: ui/challenge.js:272-282 (`replaceChildren` given null for each part of the empty Challenges section, and a fourth for someone signed in)
- Found: visits F8N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: "nullnullnull" signed out, "nullnullnullnull" signed in. Still so in the current build (US-12 fixed the tour's card only).
- Expected: no such words.
- Reproduce: Help > Tours and exercises > Exercises…
- Proposed: `[…].filter(Boolean)`. Look for other `replaceChildren(… : null)`: ui/dom.js could offer one that skips null.

## US-109: An exercise's card covers the part to be turned
- Status: fixed in a82dcb4c
- Kind: usability, medium
- Area: ui/challenge.js:40 (`fitView()` does not know of the card); style.css:2045
- Found: visits F8N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: exercise 1 at 1400 x 900: the card covers y 50 to 193 at the top middle, and most of Mirror 2, the one part that may be changed. Its turning handle may be under it as well. The card also covers the parts rail.
- Expected: the part the exercise names in the open.
- Reproduce: Exercises…, Aim with a mirror.
- Proposed: fit the bench into what the card leaves, or put the card at the foot.
- Seen again: 23 Dec 2026, A3N. New: at 1280x720 and 1400x900 the cards of "focus into a fibre", "close the gap" and "fix the polarisation" also cover Laser, Lens and the fibre; none covered at 1920x1080.

## US-110: New bench keeps the last bench's notes and settings
- Status: fixed in e658b9db
- Kind: bug, medium
- Area: ui/tours.js:263 (`newProject` clears parts, tabs, name; not `notes`, `light`, `accuracy`, `minPower`, `maxBounces`, `ghosts`, `snap`, `hardware`)
- Found: visits H1S (light model and view), 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: before: notes "mine", field light, interactions 2, floor 5%, ghosts on, snap 25 mm, Fine. After Clear the bench: all of them as before. With 2 interactions the new bench stops its light after one lens, and nothing on it says why. The current build keeps the notes ("my notes") too. The docs (stl.md) say "A new bench is metric".
- Expected: a new bench as one opened for the first time; the notes gone.
- Reproduce: File > Notes, write something; Bench settings, Interactions 2; File > New bench.
- Proposed: load the defaults (Undo now brings the whole bench back, US-15). Whether the light model and snap are the person's habit or the bench's is the owner's choice; the notes are not.

## US-111: A new part arrives at a fixed angle; it does not turn to the light
- Status: fixed in e57d1e14 (a dropped part turns to the light; the note about a back or an edge was aa1a7f27)
- Kind: usability, medium
- Area: ui/experimental.js:172 (`addPart`), each part's `make` in parts/
- Found: visits B2S (photodetector back to front), H1S (screen edge-on). A2N and B2S took a mirror's fixed 135° for turning by itself, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: a screen dropped at (25, -11) on the folded line: Angle 180. A mirror always comes at 135, B2S's second one too, where -135 was needed. A photodetector comes at 180; with its back to the beam it says "0 mW on it · 0 V out" and nothing about its back. A screen edge-on says "No light reaches it".
- Expected: a detector or screen dropped on a beam faces it; or a line that says it is edge-on or back to front.
- Reproduce: opening bench, drag a screen between the mirror and the Screen.
- Proposed: on dropping, find the beam under the part and face it. Smaller: "The light meets its back: right-click, Turn round". The owner should choose the first, since it changes where a part lands.

## US-112: A part's drag snaps to 1 mm at any zoom, and nothing says so
- Status: fixed in 9f18d321 (the hint was 92d76982)
- Kind: usability, medium
- Area: ui/pointer.js:116 (`snapVal`)
- Found: visits B1N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: at 150 px/mm the screen at Y 26.2 was dragged up 40 px (0.27 mm): it went to 26, down 0.2 mm, and four more such drags left it there. Shift drags freely; that is only in the shortcuts list for a ruler. B1N had to find the setting.
- Expected: a step that gets finer as the view does, or a hint while dragging ("1 mm steps, Shift: free").
- Reproduce: opening bench, zoom in on the screen, drag it by less than half a millimetre.
- Proposed: the hint is small. A step that follows the zoom changes how parts line up: owner. Also snap the distance moved, not the place, so a part off the grid does not go backwards.

## US-113: A screen can be picked only by its front face, not by its body
- Status: fixed in bc34bfa6
- Kind: bug, medium
- Area: ui/parts/hits.js:12, `hitSurface` (7 px either side of the face); the body drawn behind it is 1.5 mm deep
- Found: visits B1N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: dragging from 2 px in front of the face and 4 px behind it moves the screen. From 10, 20, 40 and 80 px behind it does not, at 7.7, 40 and 150 px/mm. At 150 px/mm the body is 225 px deep, and about 3% of it can be picked.
- Expected: the drawn body picks the part.
- Reproduce: zoom in on the screen, drag its orange body.
- Proposed: test the body's outline as well. Look at the mirror too, which has a drawn body.

## US-114: Sync phases sets every phase to 0
- Status: fixed in 78206b1f: it is called Zero phases, with a tooltip on both buttons
- Kind: usability, low
- Area: ui/sweeps.js:332; page.html:355 (the button in the Sweeps panel has no tooltip)
- Found: visits E2S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: phases 90 and 45 → 0 and 0. Undo brings them back.
- Expected: a button of that name restarts the sweeps together at their phases.
- Reproduce: Sweeps, Phase 90, Sync phases.
- Proposed: name it "Zero phases", or restart the clock and keep the phases. Give it the tooltip.
- Seen again: 23 Dec 2026, met by people after the first fixes: E3E's judging line asks for "Sync phases"; the button is now "Zero phases". The line needs updating, not the page.

## US-115: A sweep's slider shows no value
- Status: fixed in eef5bfef (over the slider)
- Kind: usability, low
- Area: ui/sweeps-window.js (the Position column)
- Found: visits E2S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: the slider has no number beside it; the value is only in the part's own panel.
- Expected: the value beside the slider.
- Reproduce: Sweeps, drag Position with no part selected.
- Proposed: the value in the row. The row is full at 1070 px, so what gives way is a layout choice.

## US-116: Pictures are all named after the bench alone, and in 3D the picture is of the 2D bench
- Status: fixed in 4377d383
- Kind: usability, medium (the 3D part misleads), low (names)
- Area: io/layout.js:61 (`base`); ui/menus.js:50 (`showPicture`)
- Found: visits G6S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: whole bench, current view: both "Untitled bench.png". With the 3D view open, "What is on the screen now" saved a picture of the 2D bench, which was not on the screen; the window does not say so. The 3D view's camera button saves "…-3d.png". The window goes back to whole bench and PNG each time.
- Expected: "- view" in the name; in 3D, the 3D view, or a line naming the camera button.
- Reproduce: 3D, File > Export > Picture of the bench…, What is on the screen now.
- Proposed: in 3D let that choice save the 3D view, or relabel it. Keep the last choices for the visit.

## US-117: With "Fade weak rays and beams" off, the beam is fainter
- Status: fixed in 59e9afbf
- Kind: bug, low
- Area: ui/render.js:545 (off: the square root of the segment's share, 0.5 for each half of an unpolarised source; on: the fade's gentler law)
- Found: visits F4S, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: the beam's fill on the bench: 79,59,54 with fading on, 67,59,58 off (background about 44,52,57).
- Expected: off, no fainter than on.
- Reproduce: View > Display…, untick it.
- Proposed: off, draw against the strongest segment of the same source.

## US-118: A window's rows jump to another layout when a panel is redrawn behind it
- Status: fixed in be8300b5
- Kind: bug, low
- Area: ui/panel.js:549 (`stackLongSelects(document)` in `renderPanel`: it stacks every long list on the page, open windows too, but a window is not stacked when it opens)
- Found: visits F4S (Display, on choosing a theme), F5S (Custom accuracy: a click meant for Power floor landed on a heading), 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: Display's Theme list is 369 px wide beside its name when opened; after the part panel is redrawn it is 785 px, on a line of its own, and the window is taller. Choosing a theme or an accuracy alone did not set it off in my runs.
- Expected: one layout.
- Reproduce: open Display…, then anything that redraws a panel (in the test, `JEKray.select('Screen')`).
- Proposed: run it on the panels only, or also when a window is opened (`infoDialog`).

## US-119: "About the selected part" says nothing for a lens
- Status: fixed in c9460e79
- Kind: usability, low
- Area: ui/panel.js:683
- Found: visits F8N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: "Its panel says all there is to say about it." For the laser it shows the panel's help sentences out of their places.
- Expected: what the part is, and a link to its docs page.
- Reproduce: 
- Proposed: the part's own `guide.what` and its docs page, both of which exist for each part.

## US-120: The dark bench does not say why it is dark
- Status: fixed: the first two cases in aa1a7f27, and in 380e7058 “The light ends at Stop 1”
- Kind: usability, medium
- Area: ui/optimise.js (the line under the name), ui/readouts.js (the Bench panel)
- What happens, from J1N's screens: laser deleted, mirror turned away, power 0: "No light reaches it" each time (the first tried again: the same). The Bench panel's note still speaks of "the first source" with no source on the bench.
- Found: visits J1N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: 
- Expected: "no source on the bench", "every source is at 0 mW", "the light ends at Stop 1".
- Reproduce: 
- Proposed: the first two are cheap. The last needs the trace to say where the light went.

## US-121: Finding an iris, and something to block a beam
- Status: fixed in 1ab086d1
- Kind: usability, low
- Area: parts/stop.js (`picker`: "Stop")
- Found: visits B2S, J1N, 23 Dec 2026 at 8402c8fa; reproduced by a checker
- What happens: "iris" finds a part called "Stop" that does not say it is an iris; "dump" finds only the fibre Terminator, "object" only Lens. "block" does list Stop. J1N took a Mask at amplitude 0, which stops no Gaussian beam (the other checker's entry).
- Expected: "Stop (iris, slit, block)" on the tile.
- Reproduce: 
- Proposed: that label, and "dump, obstacle, card" as search words.

## US-122: A scan, a sensitivity study and the optimiser read a stale field for a fibre in the diffracted field
- Status: fixed in 58c1e8b8
- Kind: bug, high (wrong number)
- Area: engines/pd-cavity.js:220-238 (faceFieldResult gives back the last answer while the worker works out the new one; the study loops in ui/optimise.js scanGen, sensitivity and optimise never wait)
- Found: visits D6E, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: D6E bench at 1550 nm, fibre at x -14.776, diffracted field. Set by hand, y -10, -5, 0, 5, 10 um reads 2.616, 39.93, 98.94, 39.93, 2.616 %. JEKray.scan of the same 9 steps reads 98.94 % at all 9. Starting at y 5 um (39.93 %), sensitivity reports a change of 0 at both ends; optimise "max" returns a best y of -0.0095 mm, leaves y at 0.005 and the reading at 39.93 %. D6E saw the same flat line from the Scan button.
- Expected: the scan equal to the readings by hand.
- Reproduce: single-mode fibre at a lens focus, Settings light = Diffracted field, sweep Y from -0.01 to 0.01, Sweeps > Scan.
- Proposed: inside a study, work the face's field out at once, as diffraction() does for screens. The same path serves spectrometers and millimetre-wave detectors (likely; not run).

## US-123: A setting being swept is saved, and put back by Undo, at wherever the sweep happens to be
- Status: fixed in d169d0f5
- Kind: bug, high (the person's value is lost)
- Area: state/elements.js serialize() and ui/tabs.js checkpoint() take the live value (likely)
- Found: visits E11D, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: lens x = 0 swept from -10 to 10 and playing. (a) Change another setting (screen width), reload: x = 8.66, saved as such, Undo greyed, no "Back to 0" link. (b) Delete the lens, Undo: it returns at x -8.66; a second Undo gives 0. (c) Open the Michelson example, Undo: x -7.07; a second Undo gives 0. A reload with no other action came back at 0.
- Expected: x = 0 (or the value and a way back to it) after reload and after Undo.
- Reproduce: opening bench, click the lens, the sweep button beside X, Play, click the screen, type Width 20, reload.
- Proposed: while a sweep plays, save and checkpoint the value it had when it began. Pause leaving the setting where it stopped (US-44) is a separate matter; what a file saved during play holds is for the owner.

## US-124: The focus tour says "That's the focus" at a spot 17 times the smallest
- Status: fixed in a7d2c467
- Kind: bug, medium (misled)
- Area: ui/tours.js:63 (done when rms < 0.05 mm)
- Found: visits A3N, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: the step passes with the screen at x 28, 43.38 um RMS. Elsewhere: x 29, 23.68 um; x 30, 4.55 um; minimum 2.56 um at x 30.2; x 31, 16.19 um. The other steps can be finished from their words.
- Expected: the step to pass near the smallest spot.
- Reproduce: Help > Tours, focus; drag the screen towards the focus until the card moves on.
- Proposed: threshold about 0.006 mm (a 1 mm drag step gives 4.55 um at best here).

## US-125: The Michelson tour passes with the screen in one straight-through arm, or with no light on it
- Status: fixed in 908bcb86
- Kind: bug, medium (misled)
- Area: ui/tours.js:72 (done when 2 beams reach any screen at any moment)
- Found: visits A3N (A3N's own run can be finished with drags and a typed Angle; the wrong passes are from my runs), 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: screen at (4, -34), angle 180, between the splitter and Mirror 1: "Done", Readout 45.89 % (the beam going out and coming back). Dragging a screen through that arm also passes it, and it stayed "Done" when let go at (-21, -84) reading "No light reaches it".
- Expected: passes only for a screen on the fourth side with light from both mirrors.
- Reproduce: Michelson tour, last placing step, put the screen between the splitter and Mirror 1.
- Proposed: require the two beams to have come by different mirrors, checked when the drag ends.

## US-126: The Michelson tour's last card names a plot that is not there and a sweep too wide to show fringes
- Status: fixed in 63d598b4
- Kind: usability, medium (misled)
- Area: ui/tours.js:73
- Found: visits A3N (card), 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: "its plot shows the two beams interfering": the Screen tab has Readout rows only, and a profile on the screen's face. The sweep button on a mirror's X gives +/-10 mm at 0.5 Hz, about 32,000 wavelengths each way; powers sampled 0.14, 0.66, 0.65, 0.83, 0.73, which is no visible "rise and fall". The card is 428 px tall at 1280x720 and covers Mirror 2.
- Expected: words that match the panel, and a range of a few um.
- Reproduce: finish the tour, follow the last card.
- Proposed: name the Readout's "Interference" row; have the tour set the range.

## US-127: A screen records and stops light on one face only, and nothing says which
- Status: fixed in b91ab228, as the owner chose: the back stops the light where the screen stops what it records, and the panel says so. A bench that catches a reflection on a ticked screen standing in the beam goes dark there until it is unticked
- Kind: usability, medium (held up)
- Area: engines/trace.js:2092 (records and stops only when the light meets the front)
- Found: visits J5S; A3N met "No light" on a turned screen, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: opening bench, Screen angle 90 with "Stop the rays it records" ticked: the light passes straight through and the line reads "No light reaches it". The docs say "a line across the bench ... facing the light it records".
- Expected: stopped, or a line saying the light reaches the back.
- Reproduce: as above.
- Proposed: absorb from the back and say "Light reaches its back". Physics choice for the owner. Not US-113 (that is picking the part).

## US-128: A drag of a part whose setting is being swept is thrown away on release
- Status: fixed in f1c15760
- Kind: usability, low
- Area: ui/sweeps.js (the play overwrites the value each step) (likely)
- Found: visits E11D, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: the part stays on the sweep during the drag (8.66) and goes on sweeping after (-9.66). Nothing says why it did not move.
- Expected: the sweep pauses, or a line says the part is being swept.
- Reproduce: play a sweep on the lens's X, drag the lens.
- Proposed: pause that sweep when its part is dragged; owner's choice.

## US-129: A swept value shows as -1.7763568e-15 in the X box
- Status: fixed in c66f5eab
- Kind: bug, low
- Area: ui/sweeps.js stepValue (not rounded) (likely)
- Found: visits none (seen while checking E11D), 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: lens X sweeping -10 to 10 showed -1.7763568e-15 mm at a zero crossing, and -9.6592583 elsewhere; the saved text held -1.7763568394002505e-15.
- Expected: 0.
- Reproduce: play a sweep on X and watch the box.
- Proposed: round a step's value to the span's resolution.
- Seen again: 23 Dec 2026, G4D 2 (X reads -1.7763568e-15 mm).
- Seen again: 23 Dec 2026, E12D (1.7763568e-15 in the X box); not on the current build, the testers' build predates c66f5eab.

## US-130: The sweep's Play turns the menu title into "Sweeps ▶ 1" and moves the toolbar
- Status: fixed in d229605d and d49b513a
- Kind: usability, low
- Area: the Sweeps menu button (page.html, ui/sweeps.js updateSweepButtons) (likely)
- Found: visits E11D, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: Undo moves from x 580 to 605 at 1280 px wide when a sweep starts. The tabs vanishing and the parts list jumping 42 px did not happen on my bench.
- Expected: buttons stay put.
- Reproduce: play any sweep.
- Proposed: keep room for the count.

## US-131: Return in the Sweeps table does not go on from From to To
- Status: fixed in a33cfb38
- Kind: usability, low
- Area: ui/sweeps-window.js fillPlay (the row-to-row keys are only on .rt-pt-row, ui/panel.js:362)
- Found: visits D6E, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: after From, Return, focus stays in From; D6E typed 0.01 expecting To, which stayed 10. The From and To cells show no unit of their own (the row's name carries "mm").
- Expected: Return goes to To, as in a part's panel.
- Reproduce: Sweeps > Play, type in From, Return.
- Proposed: the same key handler for the table.

## US-132: Two tiles are called "Fibre tip" and a fibre has no mode field diameter to type
- Status: fixed in 7b1ad3b8 (the mode field diameter; the two names stay, by the owner’s decision)
- Kind: usability, low
- Area: parts/fibre.js:8 and parts/fcomp.js:17-18 (same short names); the fibre's panel takes Core and NA only
- Found: visits D6E, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: searching "fibre" lists two "Fibre tip" and two "Collimator", told apart by the group only. MFD (10.42 um for 8.2 um, 0.12 at 1550) is a readout, so a datasheet MFD has to be worked back by hand.
- Expected: names that say which takes a free-space beam; an MFD field or fibre presets.
- Reproduce: Add, type "fibre".
- Proposed: rename the fibre-network ones; presets are the owner's choice.

## US-133: The screen's Readout says "Read from: the Gaussian beams" for a lamp
- Status: fixed in da07d7aa
- Kind: bug, low
- Area: ui/readouts.js:151
- Found: visits C8D, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: the only source is a Lamp (rays only, "Rays hitting 2", 0.1832 %) and the row names the Gaussian beams. With one ray the line still gives "Spot 0 mm RMS, Full width 10 um" with no word that it is one ray.
- Expected: "the rays".
- Reproduce: Lamp and screen, click the screen.
- Proposed: say rays when there are rays and no beams.

## US-134: A number typed over its limit adds an undo step each time
- Status: fixed in 3a5ae9d2
- Kind: bug, low
- Area: ui/panel.js:58 beginEdit and numInput (likely)
- Found: visits C8D, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: Lamp rays at its cap (501, the note says so): each further over-limit entry adds an undo step that changes nothing (1, 2, 3).
- Expected: no step when the value does not change.
- Reproduce: type 9999 in the Lamp's Rays twice, look at Undo.
- Proposed: checkpoint only when the clamped value differs. Possibly the same cause as US-34.

## US-135: A broadband source is not traced as colours, and the Assumptions do not say so
- Status: said in the Assumptions in 0e839a76. Tracing the colours of a broadband source is planned (PLANS.md)
- Kind: usability, medium (a number a user may rely on)
- Area: docs/jekray/free-space/source.md, Assumptions
- Found: visits C8D, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: 40 nm of bandwidth changes no reading at a lens's focus. By my estimate N-BK7 with f 50.6 would move the focus about 0.14 mm from 613 to 653 nm.
- Expected: a line in Assumptions, or the colours traced.
- Reproduce: Source, Broadband 40 nm, screen at the focus.
- Proposed: owner's physics choice.

## US-136: The Pulse tab lists the two polarisation halves as two pulses
- Status: fixed in bfa233a0: one pulse, and one ray each in a count; halves a crystal has parted are named
- Kind: usability, low
- Area: screen's Pulse tab
- Found: visits C8D, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: one unpolarised laser gives "Pulse 1 (45.9 %)" and "Pulse 2 (45.9 %)", both 0 fs after the first, same GDD and TOD. The "Rays hitting" row likewise counts both halves (338 for 169 rays; D3E 182 for 91).
- Expected: one pulse, or "s half" and "p half".
- Reproduce: opening bench, pulsed source, screen's Pulse tab.
- Proposed: join equal s and p, or name them.

## US-137: A File submenu closes when the pointer goes to it diagonally
- Status: fixed in 622a4f51
- Kind: usability, low
- Area: style.css:1448 (.rt-sub open on hover)
- Found: visits F2N (twice in one visit), 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: a straight move from the middle of "Open recent" to "Earlier versions…" crosses the next row and the submenu closes.
- Expected: it stays while the pointer heads for it.
- Reproduce: File, hover Open recent, move down and right.
- Proposed: a short closing delay.
- Seen again: 23 Dec 2026, F1S 1, 5, 7 (three times; also over the footer "Autosaved in this browser" row, which closes the submenu).

## US-138: "An object from my files…" signed out gives a red toast and no way to sign in
- Status: fixed in d3e16d43
- Kind: usability, low
- Area: io/my-files.js:73
- Found: visits F2N, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: "Sign in to use the files in your cloud folders" for a few seconds; the other badged items open the sign-in window.
- Expected: the same window.
- Reproduce: signed out, File > Import > An object from my files…
- Proposed: call the account gate.
- Seen again: 23 Dec 2026, F10S; testers' build predates the fix.

## US-139: The "Sign in first" window for Pro also offers a free account in bold
- Status: fixed in d7a73c00, in every app: “This needs JEKrayPro … A free account does not include it”
- Kind: usability, medium (misled)
- Area: ui/pro.js / io/nudges.js gate window (likely)
- Found: visits F2N, J5S, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: "To save to cloud, JEKrayPro is needed…" then "Create a free account or sign in." with what a free account does. It does not say a free account is not enough.
- Expected: one offer, or "a free account does not include this".
- Reproduce: signed out, File > Save to cloud (also Export > Data).
- Proposed: drop the free-account paragraph from Pro gates, or say it does not cover the thing asked. Layout and wording for the owner.
- Seen again: 23 Dec 2026, F1S 2, likely.
- Seen again: 23 Dec 2026, F10S (Save to cloud window mixes free account and Pro).

## US-140: New bench, signed out, says to save a .jekray file first
- Status: fixed in ffa1ed3b
- Kind: usability, low
- Area: page.html:635
- Found: visits F2N, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: "Save it as a .jekray file first if you want to keep it", and Save then asks for an account.
- Expected: words that fit a signed-out visitor.
- Reproduce: signed out, File > New bench.
- Proposed: add "(needs a free account)" or point to Earlier versions.

## US-141: The numbered steps in the .zmx import window are centred
- Status: fixed in 033edb35
- Kind: bug, low
- Area: style.css:1246 and the dialog's inherited text-align (likely)
- Found: visits F2N, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: "3." stands far to the left of its words; steps 1 and 2 wrap unevenly (f2zmx.png).
- Expected: a left-aligned list.
- Reproduce: File > Import > An element (.zmx).
- Proposed: text-align: left on the list.
- Seen again: 23 Dec 2026, F1S 4.

## US-142: Figure window values are cut off at 1024x700
- Status: fixed in 3a8727cb
- Kind: usability, low
- Area: Figure window styles
- Found: visits J5S, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: "Single column, 8…", "Beside the parts,…".
- Expected: whole values.
- Reproduce: 1024x700, File > Export > Figure.
- Proposed: let the values wrap or widen the column.

## US-143: Add has no diverging lens and a negative focal length is refused
- Status: fixed in 7b1ad3b8
- Kind: usability, low
- Area: parts/lens.js picker (likely)
- Found: visits D3E, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: -25 in Focal length: "That focal length cannot be reached by scaling its faces: 50.5925 kept". Searching "concave" gives the spherical mirror only.
- Expected: a concave lens to add.
- Reproduce: click the lens, type -25.
- Proposed: a concave lens tile, or a negative value flips the shape. Owner's choice.

## US-144: Scan's "Measured with" goes back to Rays after a reload
- Status: fixed in 0979cba2
- Kind: usability, low
- Area: ui/tours.js:234-244 (family kept on the element's dataset only)
- Found: visits D3E, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: Gaussian beam / Beam radius w before, Rays / RMS spot after. The setting and part are kept.
- Expected: kept, as Steps now is (US-39).
- Reproduce: Scan, choose Gaussian beam, reload.
- Proposed: keep it with the sweep.

## US-145: The 3D help bar lies over the parts rail's flyout
- Status: fixed in 3b0054d1
- Kind: usability, low
- Area: the 3D view's help bar against the rail's flyout (z-index)
- Found: visits B5E, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: at 1920x1080 it hides the flyout's heading and the tops of the Source and Lamp tiles (b5a.png).
- Expected: the flyout on top.
- Reproduce: 3D view, open a rail button's list.
- Proposed: stacking order.

## US-146: Names of mirrors at the same x and y print over one another in 2D
- Status: fixed in 67b112f7
- Kind: usability, low
- Area: ui/render.js labels
- Found: visits B5E, 23 Dec 2026, on the build at fc7c3c34; reproduced by a checker
- What happens: "Mirror 2" over Mirror 1's "tipped up 45°" (a periscope).
- Expected: both readable.
- Reproduce: periscope tour, 2D.
- Proposed: offset labels that coincide, or add the height.

## US-147: A lone lens gets a "Cavity" tab with figures for a cavity that is not there
- Status: fixed in c95fb841
- Kind: bug, high
- Area: likely engines/trace.js ~2187 (`ev.surf` is non-enumerable, so it is lost when a trace comes back from the trace worker) and engines/cavity.js:28-44 (`cavKey` falls back to the element id); the tab is ui/panel-cavity.js
- Found: visits F3E 3, 8; E5E 12, 13; G4D 3, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: default bench, one uncoated lens. `JEKray.cavities()` gives a ring "lens -> lens": path 5.4543 mm, FSR 54.19 GHz, finesse 146.6, rho 0.9788 (95.8% kept), and "Steady state: working it out". The same figures F3E saw. Reproduced twice with the processor throttled 40 times; comes and goes. 2025 lens positions without throttling gave none. The tab also moves the parts list down about 42 px.
- Expected: no cavity. The faces reflect 4.2% each, R^2 = 0.18% a round trip, round trip 2nt = 10.91 mm.
- Reproduce: slow machine (CDP CPU throttle 40), default bench, set the lens X to 1 or 2, look at the Bench panel.
- Proposed: carry the surface's identity on `ev` as an ordinary field, or put `surf` back when a worker trace is adopted. Check the other readers of `ev.surf` (engines/beam-tree.js popRoundEv, core/mask.js); I did not show a wrong figure from them.
- Seen again: 23 Dec 2026, F9E; adds that the Bench/Cavity tabs vanish on rotating the lens and come back on grouping.

## US-148: A beam splitter cube in front of a lens gives a Strehl ratio of 1.6
- Status: fixed in 27e31702 (the round field halved its grid at each surface, taking the dark rings of the edge’s fringes for a steep wavefront; Strehl 0.911 with the cube and without)
- Kind: bug, high
- Area: likely engines/diffraction.js ~875-930 (Strehl = peak against the ideal peak); cause not run down
- Found: visits none of the visits; found while checking G3E, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: diffracted field, source with Even illumination, width 4, 633 nm, f = 50.59 lens at x = 0, screen at x = 51 facing back, width 12. Without a cube: Strehl 0.911, FWHM 7.57 um, power 0.918. With a beam splitter cube at x = -50, in the collimated light before the lens: Strehl 1.601, FWHM 4.48 um, power 0.421, RMS unchanged at 2.729 um. The Diffraction tab shows 1.601. Moving the source back by the glass's reduced distance, with no cube, gives 0.910, so it is the cube. With a Gaussian source (w0 = 2) the cube changes nothing (0.797).
- Expected: Strehl at most 1 (docs, screen: "the peak against the peak a perfect wave from the same amplitude at the last surface would reach"), and the same focal pattern with a plane block in collimated light.
- Reproduce: as above.
- Proposed: find why the field after the cube's faces differs; add a test that Strehl <= 1.

## US-149: In Gaussian beams a lens met edge-on stops the whole beam
- Status: fixed in 7227c2d8 (the part’s outline seen along the beam is what it takes; also a curved mirror met on its vertex, a lamp’s body, and what goes past a lens at a slant). Light bent by a lens’s faces at grazing incidence is still followed in Rays only (docs, Limits)
- Kind: bug, high (unusual arrangement)
- Area: likely engines/trace.js ~1650 (a beam is shared out only at a face, `!hitSeg`; when the centre ray meets the edge the whole beam ends there). Not the same as US-53
- Found: visits F3E 4, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: default bench, lens turned 90 degrees. Rays: 65.42% reaches the screen. Gaussian beams: 2 beam segments, "No light reaches it". No word why.
- Expected: the part of the beam outside the lens's 3.6 mm thickness goes on.
- Reproduce: default bench, select the lens, press R, click the screen; compare Settings > Rays.
- Proposed: share the beam at an edge as at a face.
- Seen again: 23 Dec 2026, F10S.

## US-150: Changing a source's Field model leaves the bench's field, and its note, as they were
- Status: fixed in caa8c28a (with a cavity’s lock, and a screen’s own angle, place, Focus model and the laser’s power, which its key left out too)
- Kind: bug, medium
- Area: engines/beam-tree.js:68-71 (`popKeyOf` leaves out `popModel`; the screen's own key, engines/diffraction.js:137, adds it)
- Found: visits G4D 5, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: diffracted field, HeNe, Field model to Always 2D. `popModel` is "2d"; 40 s later the source still says "Round field on 256 radial points along 8 segments (452 ms)". The screen's figures do change (G4D: Strehl 0.246 to 0.032). By the same key the field drawn on the bench is not worked out again either (from the code; I read the note, not the picture).
- Expected: "2D field on N x N points", and the bench redrawn.
- Reproduce: as above.
- Proposed: add `popModel` to `popKeyOf`'s settings.
- Seen again: 23 Dec 2026, C7E 5 (the 45 s of the old note), 6; fixed on the current build.

## US-151: Opening the Optics designer on a lens, only to look, changes the bench
- Status: fixed in 677f5625
- Kind: bug, medium
- Area: io/designs.js ~235 and ~148 (`opticChanged` posts the design 400 ms after it opens; `opticFollow` applies it without asking whether it differs); ~92 sets `lock: true`; ui/assembly.js:32, 154-161
- Found: visits F6E 3; F3E 7, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: select the lens, Tools > Optics designer…, touch nothing, close. The lens is in a locked "Assembly 1" and has moved from second to last in the parts list; this happens while the tab is still open. Undo brings it all back, in three steps: lock and order, then the link to the design, then the assembly.
- Expected: docs/lens-design line 29 says a lone lens "is made an assembly of one and opened in the Optics designer", so the wrapping is meant. The same page says "Leaving the workspace locks its parts", and the panel button's tooltip says "nothing on the bench changes until you change the design", which is not true.
- Reproduce: as above.
- Proposed: ignore a design equal to the assembly's own. Better, make the assembly only at the first change or Use on a bench (owner's choice).

## US-152: Exported readouts do not say which light model each row is from
- Status: fixed in b03074cb
- Kind: usability, medium
- Area: io/data-export.js:26-29 (`dataMeta` has no light model), engines/data-export.js ~46-140
- Found: visits G3E 3; G4D (its "the file says which light"), 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: in field mode the file puts Gaussian RMS 0.0011288 mm and beam radius 0.0022576 mm beside the field's Strehl 0.246 and FWHM 0.00443 mm, with no column or meta saying which. The values themselves match the panels (checked in json, npz, xlsx, mat, csv).
- Expected: each row, or the file, names the model.
- Reproduce: diffracted field, screen at the focus, File > Export > Data, Readouts.
- Proposed: a "read from" column and the bench's light model in `meta`.

## US-153: A sweep's "Back to" value is replaced by wherever its slider was dragged
- Status: fixed in 1fdacb61
- Kind: bug, medium
- Area: ui/sweeps-window.js ~151-156 (the slider does not call `sweepMoved`), ui/sweeps.js:140-163
- Found: visits E3E 3, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: lens X, sweep -10..10. Play, pause: "Back to 0 mm, where the sweep began". Drag the slider to the left end, play, pause: "Back to -10 mm, where the sweep began". The 0 comes back only at the fourth Undo.
- Expected: still 0 mm.
- Reproduce: as above.
- Proposed: the slider keeps `began` as a step of the sweep does. The comment says a value set by hand starts the next play; the owner may want that for a typed value only.

## US-154: Text typed in a note on the bench is near-white on a near-white box
- Status: fixed in 3e7a6f64
- Kind: bug, medium
- Area: ui/drawings.js `placeTextEdit` (colour `#e8edf0` when the text has no fill) over style.css:1666-1667 (background white at 0.94)
- Found: visits F3E 10, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: right-click the empty bench, Add a note here, type: the words cannot be read in the box.
- Expected: dark words while editing.
- Reproduce: as above, dark theme.
- Proposed: keep the box's own dark colour, or give the box a dark background.

## US-155: Signed out, the Draw palette's arrange bar is covered in piled "Free account" badges
- Status: fixed in 4523682f
- Kind: bug, low
- Area: likely the `data-need` badges on the arrange bar's icon buttons (ui/pro.js `needsShown`)
- Found: visits E5E 2, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: at 1920 x 1080, Parts > Draw: a badge on each of about ten small icons, one over another, unreadable, the first icon outside the bar.
- Expected: one mark for the bar, or a small one.
- Reproduce: signed out, Parts > Draw.
- Proposed: no chip on icon-only buttons; say it in the tooltip.
- Seen again: 23 Dec 2026, F9E.

## US-156: Select all opens a panel over the parts selected
- Status: fixed in 7f34a24d
- Kind: usability, low
- Area: ui/render.js (the US-24 pan does not act for a selection of several)
- Found: visits F3E 1 (see US-24), 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: default bench at 1400 x 900, Ctrl+A: the panel covers the lens's edge, the fold mirror and the screen.
- Expected: the selection stays in view.
- Reproduce: as above.
- Proposed: fit the selection's bounds into what is left of the bench.

## US-157: Grouping leaves no lasting sign
- Status: fixed in 4979e644 (in the parts list and Undo; nothing new is drawn on the bench)
- Kind: usability, low
- Area: parts list and bench drawing
- Found: visits F3E 5, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: a toast "Grouped 4" shows (the tester missed it); nothing on the bench or in the list afterwards; Undo reads "change 4 parts".
- Expected: a group shown in the list or outlined when selected.
- Reproduce: Ctrl+A, Ctrl+G.
- Proposed: a mark in the list; name the Undo step "group".
- Seen again: 23 Dec 2026, F9E, F10S; F9E adds that the Group button is not greyed with nothing selected.

## US-158: With every part suppressed the bench says it is empty
- Status: fixed in ad04fe91
- Kind: bug, low
- Area: likely the empty-bench card's test (ui/render.js)
- Found: visits F3E 9, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: "This bench is empty", with a tour and examples, while four struck-through parts are listed; the panel says "No light: the source is suppressed".
- Expected: say the parts are suppressed and how to bring them back.
- Reproduce: Ctrl+A, right-click, Suppress 4 parts.
- Proposed: show the card only when the tab has no parts.

## US-159: The optimiser forgets its goals and ticks on Undo and on reopening
- Status: fixed in ff23ee44
- Kind: usability, low
- Area: ui/tours.js ~650-660 (`SW_FILL.opt` rebuilds with the first sweep ticked and one goal)
- Found: visits E7E 5, 6, 7, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: tick two settings, add a goal, run (210 traces, Better), Undo: one tick, one goal, no results table. The second goal starts on the next part in the list, which the ticked settings may not change (E7E got a lens EFL goal for positions).
- Expected: the set-up stays; Undo puts back positions only.
- Reproduce: as above.
- Proposed: keep ticks and goals by sweep key while the bench is open.

## US-160: "Data…" appears dead while the field is being worked out
- Status: fixed in 5dda1411
- Kind: usability, low
- Area: likely io/data-export.js ~60-100, ~139 (`plotsData` works the diffraction out before the dialog is painted)
- Found: visits G4D 6, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: field mode, 2D source: the page was held 2.7 s between the click and the window, with the field already worked out; a second try took 5 ms. G4D, on 1024 points, saw over 30 s.
- Expected: the window at once, saying it is waiting.
- Reproduce: diffracted field, 2D, File > Export > Data.
- Proposed: paint the dialog, then gather.

## US-161: Pausing while a sweep renders drops the frames without a word
- Status: fixed in 8221a00f (the line says where the render stopped; the steps kept are as they were)
- Kind: usability, low
- Area: ui/sweeps.js `pause` / `cancelJobFor`
- Found: visits E5E 9, 11, 12; (E5E judge "Pause stops at once": it did, 2.5 s in my run at most), 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: pause at step 8 of 24: both progress lines vanish; play again starts the count over (step 5 after 2.5 s). Moving a part during the render also restarts at 0 silently. E5E's two counts that disagreed (3 and 6) did not happen in mine.
- Expected: a line saying the render was dropped, or kept steps.
- Reproduce: diffracted field, lens X sweep, play, pause during "Rendering the field".
- Proposed: say it, or keep the finished steps.

## US-162: A share link just deleted stays in the Share window with "Copied"
- Status: fixed in 028399be
- Kind: bug, low
- Area: io/share.js ~170 and `linksList`
- Found: visits F1S 3, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: Share, delete the link under "Your share links": the list says "(0) None yet", but the address, the embed code and the "Copied" button remain.
- Expected: the box cleared or marked dead.
- Reproduce: free account, Share, Delete.
- Proposed: hide the link and embed boxes when the link shown is deleted.

## US-163: "Back focal distance" is measured from the fold mirror and does not say so
- Status: fixed in a3f7b3c1
- Kind: usability, low
- Area: ui/readouts.js:121
- Found: visits F1S 6 (F3E noted the same figure), 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: Bench panel 26.19 mm; the lens's panel says BFL 49.39 mm. 26.19 is from the mirror; cutting the mirror gives 49.39.
- Expected: "from the last surface (Fold mirror)".
- Reproduce: default bench.
- Proposed: name the surface in the row's title.

## US-164: The clipping warning on a lens gives no figure when the share is under 0.5%
- Status: fixed in c38ff8bf (light under 1 % is left out of the trace, which the note now says)
- Kind: usability, low
- Area: ui/heavy.js:264-276 (`share` rounds to 0, giving "some of its light")
- Found: visits E5E 7, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: red box "The beam is wider than this part" behind two 50 um slits. A rough sinc^2 estimate of what misses the 25.4 mm lens is 0.5%, so the light is there; the wording reads as a fault.
- Expected: "under 1% of its light", and no alarm for that.
- Reproduce: E5E's slits and lens.
- Proposed: word the small case; consider a higher threshold.

## US-165: The second Measure opens in Angle mode and a drag gives no number
- Status: fixed in ddd14cec
- Kind: usability, low
- Area: ui/actions.js (measure mode kept)
- Found: visits F6E 2, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: use Angle, leave, press M, drag: Angle is selected and a bare line is drawn; only the hint says to click a corner and two arms.
- Expected: a drag measures a length, or the tool opens on Ruler.
- Reproduce: as above.
- Proposed: a drag in Angle mode makes a ruler.

## US-166: The angle's label sits against the ruler's
- Status: fixed in 16d5bda9
- Kind: usability, low
- Area: ui/actions.js:461, 469 (`drawMeasures` places each label without regard to others)
- Found: visits F6E 1, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: ruler lens to mirror, then angle at the mirror: "25 mm, at 0.00°" and "90.00°" boxes read as one line.
- Expected: apart.
- Reproduce: as above.
- Proposed: put the angle's label inside its arc's quadrant.

## US-167: JEKfilm: "nm" runs over the Design panel's right border
- Status: fixed in a313da12
- Kind: bug, low
- Area: jek/tools/jekfilm/src style of the Design panel's unit column
- Found: visits F6E 4, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: at 1400 px the three "nm" cross the border.
- Expected: inside.
- Reproduce: open jekfilm.html at 1400 x 900.
- Proposed: narrow the value column.

## US-168: JEKfilm: R mean is 1.359% on Design and 1.360% on Make it
- Status: fixed in 1cd98d1c (121 wavelengths, the tolerance runs too)
- Kind: bug, low
- Area: jekray/src/core/coatdesign.js `coatCurve` (121 wavelengths) against jekfilm/src/core/film-make.js `sampleR` (61)
- Found: visits F6E 5, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: the default coating: 1.359 and 1.360 for the same band and angle.
- Expected: one number.
- Reproduce: open JEKfilm, Design, then Make it.
- Proposed: one set of sample points.

## US-169: JEKsuite's empty list tells a free account to use Save to cloud
- Status: fixed in 5f78b977
- Kind: usability, low
- Area: jek/tools/jeksuite/src/ui/home.js:775, 793 (from the code; not run)
- Found: visits F1S (option "My benches on JEKsuite"), 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: the banner says saving needs Pro; the hint says to use Save to cloud.
- Expected: a hint that fits the plan.
- Reproduce: free account, File > My benches.
- Proposed: change the hint without Pro.

## US-170: The defocused profile is flat along the bottom while a sweep plays
- Status: by design; the axis title fixed in ced8f76c
- Kind: usability, low
- Area: ui/plots.js:343-351 ("While sweeps play, a screen's irradiance keeps the brightest scale it has shown"). Not in the docs
- Found: visits E5E 10, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: the scale is the focus's peak, so other positions look like zero until the sweep stops.
- Expected: as designed; the axis "of the peak" could say "of the sweep's peak".
- Reproduce: E5E's bench.
- Proposed: the axis title.

## US-171: RMS spot is half the marginal radius and 1.5 um is under the Airy radius
- Status: by design; the wording or the choice is the owner’s
- Kind: usability, low
- Area: docs free-space/screen.md:20-23
- Found: visits E7E 8, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: the figure is the RMS along the screen about the centroid (docs give the formula), one axis. For a Gaussian beam that is w/2. The source is Gaussian, so the focus is not an Airy disc.
- Expected: -
- Reproduce: 
- Proposed: none; "RMS radius" in the docs could say "along the screen".

## US-172: The optimiser is under Sweeps; the Bench panel lists no sweeps
- Status: by design; the wording or the choice is the owner’s
- Kind: usability, low
- Area: menu (CLAUDE.md "Sweeps menu"); release notes say the Bench panel no longer holds the list of sweeps
- Found: visits E7E 4; E3E 4, 23 Dec 2026, on the build at d7bcce0e; reproduced by a checker
- What happens: as the notes say.
- Expected: 
- Reproduce: 
- Proposed: none.

## US-173: A scan through values a setting cannot take draws a flat line, with no word
- Status: fixed in c17f585d
- Kind: bug, high
- Area: ui/optimise.js `scanGen` (the setting is set, held at its limit, and read there, but plotted at the value asked for); ui/sweeps-window.js, the From and To boxes
- Found: visit E12D 5, 8, 23 Dec 2026; reproduced by the fixer, on the build of qa-fix-engine
- What happens: a lens's thickness scanned from -5 to 5.4 mm, RMS spot on a screen: a flat 60.45 um from -5 to 0, given as read "at -5". Every step below 0 was held at 0. The sweep's From box keeps -5 without a word, where the lens's own Thickness says "Limited to 0 or more", as Hz and Steps do.
- Expected: From limited, with the reason; a step the part cannot be at reads nothing and says why.
- Reproduce: default lens, sweep its thickness, From -5, then Sweeps > Scan, RMS spot on the screen.
- Proposed: bring From and To to the setting's limit; leave such steps out of a scan, for a range saved before.

## US-174: A lens whose faces cross inside its diameter is scanned as if it were real
- Status: fixed in afa07b7b
- Kind: bug, medium
- Area: ui/optimise.js `scanGen`; ui/parts/lens.js (the panel's warning left out a thickness of 0)
- Found: visit E12D 5, 6, 8, 23 Dec 2026; reproduced by the fixer, on the build of qa-fix-engine
- What happens: a biconvex lens of R 51.5 mm, 25.4 mm across, needs 3.18 mm between its faces. Scanned below that it gives figures: 14.6 um at 1.7 mm, 986 um at 0.1 mm. The panel says the faces cross at 2 mm and says nothing at 0 mm, where the lens is not seen on the bench but still focuses.
- Expected: such a step reads nothing and says why; the panel's warning at 0 mm too.
- Reproduce: as US-173, From 0; then type 2 and 0 as the thickness.
- Proposed: one check for faces that cross, used by the panel and the scan. The bench still traces such a lens, with the panel's warning.

## US-175: A recording that holds the page between frames gives a 110 byte file, says "Saved", and Stop and Cancel do nothing
- Status: fixed in 7eba1985; Stop asks to save the clip so far or discard it, as the owner chose, in c7b5dfa4 (Escape saves it)
- Kind: bug, high
- Area: src/io/video.js:239-244 (recordTime waits only when ahead of time) and :166 (live add() returns without yielding); :230 checks frames asked for, not the file
- Found: visits G8S (GIF and WebM), E9S (110 byte WebM for a set time, possibly), 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: once drawing a frame takes longer than 1/fps, the loop runs in microtasks only. Headless, WebM, set time 5 s, width 1920 at 2x, 60 fps: page frozen 13.6 s, the progress bar never painted, file 110 bytes, "Saved Untitled bench.webm (300 frames)". GIF 960 at 2x, 5 s: page frozen 10.4 s of 13.4 s, no bar, so no Stop; the dialog's close is not painted either, which is why G8S saw it sit there and pressed a dead Cancel (the GIF itself was right: 120 frames).
- Expected: the bar counts, Stop answers at once, the file holds the frames, or an error is shown.
- Reproduce: File > Export > Video or GIF, WebM, width 1920, scale 2x, 60 fps, 5 s, Record. ffprobe the file.
- Proposed: give the browser a turn (await a frame, then a timeout) on every frame, whether behind or not. Check the blob before saving (see the next entry). G8S also wanted a way to discard: Stop keeps the partial clip, which the docs say ("Stop ends the recording and saves the frames recorded so far"), so that is the owner's choice.

## US-176: A sweep or timed recording is saved empty or with a few of its frames, under "Saved (24 frames)"
- Status: fixed in 7eba1985
- Kind: bug, high
- Area: src/io/video.js:158-190 (mediaSink: requestFrame, wait 1/fps, pause, whether or not the frame has been taken), :230-234
- Found: visits E9S (MP4 0 B, WebM 110 B twice), G8S (MP4 of 12 steps holds 11 frames over 1.29 s where 0.5 s was due), 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: headed, E9S's set-up (sweep, width 640, 12 fps): MP4 0 bytes and WebM 110 bytes, twice each, toast "Saved ... (24 frames)"; other runs gave MP4 with 1 frame, a 2 s WebM with 2 or 5 of 24 frames. A 20 s WebM stopped at frame 228 held 14 frames (0.57 s), toast "229 frames, stopped early". Headless the same sweep records gave 24 of 24. So it needs this browser's slow drawing, but the program reports success for an empty file.
- Expected: the file holds the frames counted, or the program says it could not and names a format that works (GIF worked every time).
- Reproduce: headed Chromium with --use-angle=swiftshader on a loaded machine: sweep the fold mirror's angle, record as a frame a step, MP4, 640 px, 12 fps; ffprobe.
- Proposed: at the least, refuse an empty or header-only blob and count the frames in the file. Properly: encode with WebCodecs VideoEncoder and give each frame its own timestamp, so no capture or pause timing is involved (needs a WebM/MP4 muxer: owner's call on a vendored library). Waiting two animation frames before pause() was tried and still gave 14 to 21 of 24 frames with wrong durations, so that is not enough.

## US-177: Journal figure cuts off mirrors at the page's edge
- Status: fixed in a3e75fd7 and ad4dfa76
- Kind: bug, high (the figure is unusable)
- Area: src/ui/render.js:961-980 (bodyOutline gives a mirror, a screen and other flat parts a line, [[0,-r],[0,r]]); used by src/io/figure.js:103 (figBox) and render.js:1084 (names keeping off bodies)
- Found: visits G7E, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: Michelson (source -75,0; cube -25,0; mirrors 25,0 at 180 and -25,25 at 270; screen -25,-25 at 90). Journal defaults, 85 mm: Mirror 2 cut in half at the top. 174 mm, numbered with a key: Mirror 2 cut at the top and Mirror 1 at the right. Same as G7E's PDF. Without the key, Mirror 1's name widens the box and hides the fault.
- Expected: every part whole.
- Reproduce: the bench above, File > Export > Figure, Journal.
- Proposed: give bodyOutline the drawn body's depth for mirrors, screens and the other flat parts.

## US-178: Figure names and dimension figures lie over the parts
- Status: fixed in a3e75fd7 and ad4dfa76 (one cause with US-177)
- Kind: bug, low
- Area: src/ui/render.js:961-1090
- Found: visits G7E, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: technical drawing with "The parts' names": "Screen 1" is printed on the screen; "Mirror 2" and "Mirror 1" sit on the beam against the mirror faces. Presentation: "Screen 1" over the screen. The vertical "25" dimension runs along Mirror 1's body and its figure is printed over the mirror's edge (numbered and names versions alike).
- Expected: names and dimensions clear of the bodies.
- Reproduce: 
- Proposed: the body outline fix; then check the dimension line's offset.
- Seen again: 23 Dec 2026, B7S 8; Journal figure puts a name over mirror M2.

## US-179: Removing a paused sweep's row leaves the swept value and takes away the way back
- Status: fixed on `qa-campaign` (on `main` until that is merged)
- Kind: bug, medium (the bench is changed without a word)
- Area: src/ui/sweeps-window.js:175
- Found: visits E10E, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: laser wavelength sweep, play, pause at 526.73398 nm: the row shows "Back to 632.8, where the sweep began". Press its x: wavelength stays 526.73398 and the link goes. The part is still named "HeNe 633 nm".
- Expected: removing the row puts the setting back to where the sweep began.
- Reproduce: sweep a wavelength, play, pause, x.
- Proposed: restore the sweep's start value before deleting it (Undo would then bring both back). See also "The fixes, met by people".

## US-180: A tolerance study, scan or goal "Measured with: Rays" gives Gaussian-beam figures
- Status: fixed on `qa-campaign` (on `main` until that is merged)
- Kind: bug, medium
- Area: src/ui/optimise.js:46-66 and :123 (the family "Rays" is the screen's statistics in whatever light model is on: engines/screen-stats.js gaussStats)
- Found: visits E8E, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: opening bench (Gaussian beams), Sweeps > Tolerance: tab "Rays" is selected, nominal 1.129 µm, lens and screen swing 24.08 µm, mirror 98.01 nm. These are the Gaussian figures (1.129 µm is half the beam radius 2.258 µm). With Settings > Rays the nominal is 33.88 µm (E8E's figure), 30 times more. Nothing in the study names the model. The wavefront metrics under the same tab say "not in this light model", which reads as if the others were rays.
- Expected: the label says which model the numbers come from.
- Reproduce: opening bench, sweep the lens's X, Sweeps > Tolerance > Sensitivity.
- Proposed: rename the tab to what it is (for example "Spot and power") and print the light model in the result line; or trace rays for it. Which of those is a physics choice for the owner.

## US-181: The Pro window says everything done in the apps needs only a free account
- Status: fixed in eb123c8d (the words; no gate changed)
- Kind: bug, medium
- Area: page.html:589
- Found: visits G9D, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: Get Pro (also from "Export everything"): "... make any number of share links. Everything done in the apps themselves needs only a free account." Data export, scripts, the optimiser and tolerancing are marked Pro and refused without it. The window never mentions them.
- Expected: the window lists them.
- Reproduce: 
- Proposed: correct the paragraph (the wording is the owner's).

## US-182: Exporting a lens to .zmx loses its design wavelength
- Status: fixed in b504041c for the wavelength and in f02df257 for the entrance pupil (ENPD), the design’s own as the owner chose
- Kind: bug, medium (the file differs from the one imported)
- Area: src/state/elements.js:667 (benchNms falls back to 633 with no source); src/io/zmx-export.js:270-275
- Found: visits G10E (not noticed by the tester), 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: import a file with WAVM 0.5876 and ENPD 20 (the lens keeps design 587.6); with no source on the bench, export: WAVM 0.633, ENPD 25.4, image distance 97.698 mm (the panel's BFL at 587.6 is 97.368). Radii, thickness, glass and diameter are kept. The docs say import keeps the primary wavelength as the lens's design wavelength, and export writes "the bench's wavelengths".
- Expected: with no source, the lens's design wavelength.
- Reproduce: 
- Proposed: fall back to el.design before 633. ENPD: the lens keeps no aperture of the file's, so 25.4 follows from the model; keeping it is the owner's choice.

## US-183: File submenus are cut off inside the menu between 601 and 760 px wide
- Status: fixed in 63ffcaba
- Kind: bug, medium
- Area: style.css:2033 (.rt-bar .rt-menu gets overflow-y: auto below 760 px; the submenus are placed beside it, and open in place only below 600 px)
- Found: visits F10S, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: at 640 px the File menu spans 134-409 px and Open recent, Import and Export are placed at 408-664, inside a box that scrolls (scroll width 465-529 against 273): nothing of them shows. At 800 px they show.
- Expected: submenus readable.
- Reproduce: 
- Proposed: use the open-in-place rules (the 600 px block) up to 760 px too, and for coarse pointers up to 960 px.

## US-184: The Sweeps table is wider than its dock when a part panel is open
- Status: fixed on `qa-campaign` (on `main` until that is merged)
- Kind: usability, low
- Area: src/ui/sweeps-window.js (table) and style.css
- Found: visits E10E, E12D, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: 1400 px, Bench panel and a part's panel open: dock 740 px, table 795 px; the Position slider and its value are out of view behind a horizontal scrollbar. E12D's screens show the value cut ("-3.6(").
- Expected: the row whole.
- Reproduce: 
- Proposed: narrow the Tolerance and Steps columns, or drop Tolerance from the Play tab below a width.
- Seen again: 23 Dec 2026, D16E, at 1280 px: the table 626 px wide in a 588 px dock. Fixed in b00f754e.

## US-185: The scan's Setting box cuts the name before the setting
- Status: fixed on `qa-campaign` (on `main` until that is merged)
- Kind: usability, low
- Area: src/ui (Scan tab form)
- Found: visits E12D, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: the closed box reads "f = 50 mm biconv" for both the lens's X and its thickness.
- Expected: 
- Reproduce: 
- Proposed: a wider box, or the setting first.

## US-186: A scan draws its line across steps that read nothing
- Status: fixed on `qa-campaign` (on `main` until that is merged)
- Kind: usability, low
- Area: src/ui/optimise.js:493
- Found: visits E12D, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: lens X 0 to 40, 41 steps: caption "3 steps read nothing", curve drawn straight from x = 23 to 27.
- Expected: a gap.
- Reproduce: 
- Proposed: moveTo after a missing step.

## US-187: A lens moved into the mirror gives no warning and the focal figures vanish
- Status: fixed in 6fe4668b (the Bench panel says what stops the light) and 72dfd08f (parts that overlap are said)
- Kind: usability, low
- Area: Bench panel; no check for overlapping parts
- Found: visits E12D, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: lens X = 25 (the fold mirror's place): beam segments 8 to 6, System focal length, BFD, f/number and NA rows disappear, no message.
- Expected: 
- Reproduce: 
- Proposed: a line saying why there is no first-order figure. A collision warning is the owner's choice.
- Seen again: 23 Dec 2026, on e77cd4d7, found while checking D8E: with a polariser, a rotator and a flat mirror only, the row reads “none: Source 1 stops the light along the source’s axis” (the mirror sends it back). With no lens on the bench no row is wanted. Fixed in 7313759c.

## US-188: An export from an empty bench is saved without a word, and Data asks for a tick that cannot be made
- Status: fixed in 0f99d3bd
- Kind: usability, low
- Area: src/io/data-export.js; picture and figure exports
- Found: visits G9D, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: empty bench: PNG saved (23.7 kB), "Saved Untitled bench.png". Data: every kind (0) and greyed, message "Tick at least one kind of data.", Export everything enabled.
- Expected: 
- Reproduce: 
- Proposed: say "Nothing on the bench to export" in Data.

## US-189: Screen data is counted and ticked when there is neither a ray hit nor a field map
- Status: fixed in 0f99d3bd
- Kind: usability, low
- Area: src/engines/data-export.js (dataCounts)
- Found: visits none (met while checking the data formats), 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: Gaussian beams: "Screen data (1): each screen's ray hits, and its field map"; Export everything in CSV, JSON, Excel, NumPy and MATLAB holds no screen table, and the files do not say why.
- Expected: 
- Reproduce: 
- Proposed: count 0 and say which light model gives them.

## US-190: The SVG picture's signature runs off the right edge
- Status: fixed in 78473dc3
- Kind: bug, low
- Area: src/io/layout.js (text written left-anchored, fonts named and not embedded)
- Found: visits none (met while checking the formats), 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: File > Export > Picture, SVG, opened without Source Sans 3: "Made with JEKray · jeksys.n", cut at the 950 px edge. PDF and PNG are whole.
- Expected: 
- Reproduce: 
- Proposed: write right-aligned text with text-anchor="end".

## US-191: The video window does not say how long a sweep's clip will play
- Status: fixed in 2e2b8a56 (the note says how long the clip plays) and in 6b205aaf (it starts at the sweep’s own rate, as the owner chose)
- Kind: usability, low
- Area: src/io/video.js (vidFill's note)
- Found: visits E9S, G8S, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: 0.5 Hz sweep, 24 steps, 24 fps: a 1 s clip of a 2 s cycle; the note says "24 steps a cycle" only.
- Expected: 
- Reproduce: 
- Proposed: add "plays in 1 s" to the note. Defaulting the frame rate to the sweep's is the owner's choice.

## US-192: Small ones in the export windows
- Status: fixed in 2e2b8a56 (the video window) and be9ba492 (the title, the file name)
- Kind: usability, low
- Area: src/io/video.js (vidFill), src/ui/actions.js (safeFileName), title box
- Found: visits G9D, G8S, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: frame count stays "120 frames" while Length reads 1, until the box loses focus (G9D); Return in the bench's title box leaves the cursor in it (G9D); a long name is cut at 80 characters leaving "somebody .png" (G9D); the Record list has no 3D view until it has been opened, though the window's text offers "The bench or the 3D view" (G8S; docs: "when it is open").
- Expected: 
- Reproduce: 
- Proposed: update on input; blur on Return; trim after cutting; a greyed "3D view (open it first)".

## US-193: Colours rows of a multi-selection print "default" under the Default button
- Status: fixed in be9ba492
- Kind: bug, low
- Area: src/ui/panels.js:1100-1115
- Found: visits E10E, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: two parts selected, 1280 px: "default" and "Default" drawn over each other in Line colour and Fill colour.
- Expected: 
- Reproduce: 
- Proposed: give the state word its own width.

## US-194: The welcome window names palettes the switcher does not have
- Status: fixed in bc603fdf
- Kind: bug, low
- Area: src/ui/news.js:148
- Found: visits F9E, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: "its switcher changes the palette: free space, fibre, circuits, RF or drawing". The switcher offers Parts and Draw; JEKray no longer offers RF.
- Expected: 
- Reproduce: 
- Proposed: reword.

## US-195: A sweep of a group's Spin starts at 0 to 1 degree
- Status: fixed on `qa-campaign` (on `main` until that is merged)
- Kind: usability, low
- Area: src/ui/sweeps.js:70-80 (spin is not in the spans; value 0 gives 0 to 1)
- Found: visits E10E, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: the sweep made is {min 0, max 1}.
- Expected: 
- Reproduce: 
- Proposed: 0 to 360, as the panel's own help line says.

## US-196: Other single-tester notes that do happen
- Status: fixed: degree of polarisation in 6fe4668b; the sweep rows’ bench tab in 774ab3de; Sensitivity and Monte Carlo in view from 3f9dfba1, checked at 1280 × 720; one Panels item in View in 1ac4939d; a half-wave plate in Add in 7b1ad3b8. The focal length is rounding, not a fault
- Kind: usability, low
- Area: as named
- Found: visits E10E, F9E, E8E, G9D, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: degree of polarisation reads 1.667e-14% for an unpolarised source (E10E; round to 0 in the readout); Add, "half" finds only Waveplate, which arrives as a quarter wave (E10E); sweep rows name no bench tab (E10E; src/ui/sweeps-window.js:185); View's Side panel and Parts list items show a plus-like icon and no on/off state (F9E); Sensitivity and Monte Carlo buttons at y 1067 in a 985 px viewport, below the fold, and a tolerance is added only by the part's wave button (E8E); EFL reads "100 mm" beside a Focal length box of 100.005 mm, which is rounding (E8E's batch, G10E).
- Expected: 
- Reproduce: 
- Proposed: one line each.
- Seen again: 23 Dec 2026, B7S result, degree of polarisation 1.983e-14%.
- Seen again: 23 Dec 2026, D10S: a filter reads “3.971e-49 % of 1064 nm gets through”. Fixed in 50462bad (under 1e-10% is said so, and a share that is rounding alone reads 0%); the Diffraction tab’s degree of polarisation, the same fault, in e5e5ef50.

## US-197: Forking a cloud bench fails with "jsonBody is not defined", and nobody is told who else is editing
- Status: fixed on `qa-campaign` (on `main` until that is merged)
- Kind: bug, high
- Area: src/io/cloud.js (leaseRenew, btnCloudFork)
- Found: visit H3S, 23 Dec 2026, on the build at e9b4fa5c; read in the source by the lead
- What happens: `jsonBody` is called and nothing declares it. Fork says "Could not fork: jsonBody is not defined". The editing lease's renewal, each minute, fails without a word: no lease is taken, no "… is editing this bench", and a bench saved from another tab is not followed.
- Expected: the fork is made; the lease is held and renewed.
- Fix: the helper is there again. Every tool's build now refuses a name that nothing declares (`undefinedNames` in `jekray/build.mjs`): with the helper out, the build stops on this line; it found no other in the five tools.
- Seen again: 23 Dec 2026, H3S 6 (fixed on the current build).

## US-198: At steep angles a prism, a grating and a tilted corner cube differ between Gaussian beams and Rays
- Status: open, for after the release, by the owner's choice; the Assumptions say so in 0e839a76
- Kind: bug, medium
- Area: src/engines/trace.js (how each part takes a tilted beam)
- Found: by the fixer of US-149, 23 Dec 2026, not by a visit
- What happens: a prism turned 60 to 85 degrees, a grating or spectrometer near 80 to 85, and a corner cube at an angle pass a share of a Gaussian beam that is not the rays' share. A lens turned 75 degrees or more passes 0.49 against the rays' 0.89: the light enters it and is lost inside.
- Expected: the same share in both, to the hundredth or so that US-149's outline gives.
- Reproduce: a wide Gaussian beam onto the part, the power on a screen behind it, in Gaussian beams and in Rays.
- Proposed: each has a cause of its own; one at a time, as US-149 was.

## US-199: Two tabs of one browser on a cloud bench: the stale tab saves over the other, and the overwritten work is nowhere
- Status: fixed in aa3669fe, in JEKray, JEKion, JEKfilm and JEKcad (`io/cloud-save.js`); kept by the API in one step from 7653c52a and 5efe3584, once it is deployed (migration 0025)
- Kind: bug, high
- Area: jek/tools/jekray/src/io/cloud.js:170-210 (cloudPush conflict path, sentRead/sentWas); jek-api/src/benches.js:353-400 (save)
- Found: visits H6D 3, 4, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: tab B moves the lens to X=-20 and saves (head 2). Tab A, stale, File > Save to cloud: head 3 has lens 0, B's edit gone, toast "Saved to the cloud, and kept in its history"; the history lists version 1 only. With A dirty and B saving -15, A's autosave makes head 5 with lens 0 and no message at all. PUT log: 409 then 200 each time. jek-cloud-sent is shared by the tabs, so A takes B's save for "this browser's own save whose answer never came" and writes over it, with no checkpoint.
- Expected: a warning or a choice before one writes over the other; the overwritten version kept.
- Reproduce: one cloud bench in two tabs; change and save in B; change anything in A and wait 30 s.
- Proposed: keep the "what I sent" mark per tab (sessionStorage or memory, plus the closing save's case), and have the server keep the replaced head whenever a save follows a 409.
- Fix: what a tab last sent is kept in its own link. A save over a version the page has not seen puts that version into the history first ("From another tab or device", or "Saved by" and the person), then saves over it, and does it again if a third save arrives in between. Offline, or as the page closes, nothing is written over.
- Proposed for the API, in the long run: keep the replaced head itself when a save says it goes over another version, so two calls (and the moment between them) become one.

## US-200: A clash between two browsers: "it is in this bench's history" is false, and "Open that version" says "No such version."
- Status: fixed in aa3669fe, by the page; by the API in the save itself from 7653c52a, once it is deployed (migration 0025)
- Kind: bug, high
- Area: jek-api/src/benches.js:397 (a version is cut only for the new content, on checkpoint, label or every 10 minutes); jek/tools/jekray/src/io/cloud.js:200-210
- Found: visits none directly (the lead's reading of H6D 3, 4; confirmed), 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: same account in two separate browsers. The second save says "Saved over a version from another tab or device (it is in this bench's history)". History holds versions 3 and 1; version 2, the one overwritten, is not there, and GET versions/2 is 404. JEKsuite's list is not stale. The same API behaviour sits under the conflict dialog's "Keep mine" and Take over's "their last save stays in its history", and under Keep mine in JEKion, JEKfilm and JEKcad (by code, not run).
- Expected: the version written over is in the history.
- Reproduce: two browsers, one bench, save in one, then in the other within 10 minutes.
- Proposed: in save(), cut the current head as a version before replacing it when the client says it is saving over another's (a flag with the retry, or whenever If-Match was refused just before). The API needs the owner's deploy.
- Proposed for the API: as US-199.

## US-201: The editing lease warns and follows only a tab with nothing unsaved
- Status: fixed in aa3669fe: asked at the lease’s renewal, within the minute, and at once for another tab of the same browser; a lease a tab, with the bench’s name, from 7653c52a and 5efe3584, once the API is deployed (migration 0025)
- Kind: bug, high
- Area: jek/tools/jekray/src/io/cloud.js:53-97 (the lease is per user, not per tab)
- Found: visits H6D 3, 4, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: a clean tab follows the other's save within the minute (51 s measured): "Sam Visitor saved a newer version of this bench: it is shown now.", and its earlier content is kept in that browser's Earlier versions. A tab with unsaved changes gets no warning (the same user holds the lease, so "held" stays true); its 30 s autosave then overwrites, as in the first entry.
- Expected: a tab with unsaved changes is told that the cloud has moved on, before it writes.
- Reproduce: as the first entry.
- Proposed: compare the lease reply's version with this tab's own; if newer and this tab is dirty, hold the autosave and offer the choice.
- Proposed for the API: a lease for each tab, so two tabs of one person can be told apart; the bench’s name in the lease’s reply, so a rename made in another browser shows before the next save.

## US-202: A bench forked or renamed in JEKsuite opens under the old name, and the next autosave renames it back
- Status: fixed in aa3669fe, in every app; the name written into the content by the API from 7653c52a, once it is deployed
- Kind: bug, high
- Area: jek/tools/jekray/src/io/cloud.js:359 (cloudOpen takes the name from the content) and :184 (cloudPush sends project.name); jek-api/src/benches.js:404 (patch) and :544 (fork) leave content.name alone
- Found: visits H3S 7, 8, 9, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: File > Fork now works (title "SV fork from File"), though the fork's content keeps the old name until its first autosave. Fork from JEKsuite's history page, then Open: the right bench opens (the link is the fork's) but the title reads "SV HeNe fold"; after one edit the fork is renamed to "SV HeNe fold", two tiles alike. A JEKsuite rename is undone the same way. H3S 7 ("still the original") is this, not the wrong bench. Originals were not changed.
- Expected: the title and the name are the fork's (or the new one).
- Reproduce: History > Fork > Open on the fork row; change the lens; wait; look at My benches.
- Proposed: cloudOpen and the follow set project.name from the bench's name (meta), in every app.
- Proposed for the API: fork and rename write the name into the content too.

## US-203: Earlier versions holds nothing of new work for five minutes, and after an idle spell keeps the spoiled state
- Status: fixed in aa3669fe
- Kind: bug, high
- Area: jek/tools/jekray/src/io/autosave.js:18-26, 58 (keepSnapshot after the change, throttled by SNAP_EVERY)
- Found: visits H2D 4, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: New bench and build: the list holds only the example ("Before New", "Autosave"); no copy of the new bench for 5 minutes and none on reload or close. After 6 idle minutes (clock moved), deleting the lens makes an "Autosave" copy of the bench without the lens; the good state is in no copy.
- Expected: the state a person would want back, the one before the change, is in the list.
- Reproduce: build three parts within 5 minutes and look; or wait 6 minutes, delete a part, look.
- Proposed: snapshot the state before the first change after the interval, and on pagehide.

## US-204: Two tabs signed out share one autosave, and the last to write wins
- Status: fixed in aa3669fe: the other tab’s bench is kept in Earlier versions before it is written over
- Kind: bug, high
- Area: jek/tools/jekray/src/io/autosave.js:52-58
- Found: visits none (found while checking H2D), 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: tab 1 moved the source to X=-90, tab 2 later to -60; both closed and reopened: -60. Tab 1's bench was not in Earlier versions. No word.
- Expected: both can be had back, or a warning that another tab is editing.
- Reproduce: two tabs of jekray.html, change one then the other, close both, open.
- Proposed: before writing over an autosave another tab wrote, keep it in Earlier versions. The owner may want per-tab sessions instead.

## US-205: Earlier versions rows cannot be told apart
- Status: fixed in aa3669fe and da4d10c2: the seconds, and a line of what differs
- Kind: usability, medium
- Area: jek/tools/jekray/src/ui/news.js ~250-280
- Found: visits H2D 5, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: a row is day and minute, name, part count and reason; no seconds, picture or what changed, so two copies from one minute read alike. (By code and my own list; the identical pair was not remade.)
- Expected: rows that differ when the benches do.
- Reproduce: open an earlier version twice within a minute.
- Proposed: a small picture or a line of what differs.

## US-206: The Save button downloads a file although the person is signed in
- Status: fixed in 25a325a1, in every app: with JEKrayPro Save goes to the cloud; otherwise it downloads the file and says so
- Kind: usability, medium
- Area: jek/tools/jekray/src/ui/actions.js:571 (saveFile)
- Found: visits H3S 1, H6D 1, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: the bar's Save downloads "Untitled bench.jekray"; the toast says "Saved ...". Both testers expected the cloud.
- Expected: signed in, the button saves to the cloud, or says which of the two it did.
- Reproduce: sign in, press Save.
- Proposed: the owner's choice (what the bar's button is). At least the toast should say "Downloaded".

## US-207: Cloud history is hard to find, and "Saved to the cloud" does not say that most saves are not kept
- Status: fixed in da4d10c2
- Kind: usability, low
- Area: jek/tools/jekray/src File menu; jek/tools/jeksuite history page
- Found: visits H3S 2, 3, 5, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: the cloud history is only in a JEKsuite tile's menu; File > Open recent > Earlier versions is this browser's copies. The head reads "Version 3" over a list of one.
- Expected: a way from the open bench to its history.
- Reproduce: save twice within 10 minutes, open History.
- Proposed: "History of this bench" in File; name the gap in the list.

## US-208: Restoring a cloud version keeps the old thumbnail
- Status: fixed on JEKsuite in da4d10c2; by the API from 7653c52a, once it is deployed: a restore drops the picture, and the next save sends one
- Kind: bug, low
- Area: jek-api/src/benches.js:507 (restore's UPDATE leaves thumb_key)
- Found: visits H3S 4, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: through the API, the thumbnail's key is the same before and after restore; the picture stays that of the replaced state until the app next saves one.
- Expected: the restored state's picture, or none.
- Reproduce: save a picture, restore version 1, list the bench.
- Proposed: clear or copy the thumbnail on restore (needs a deploy).
- Proposed for the API: `restore` clears `thumb_key`, or copies the picture of the version restored. Needs the owner’s deploy.

## US-209: Undo after changing Light (or Fade, ray look) is an empty step
- Status: fixed in 67a2acd1: every step keeps the light, and Edit names it
- Kind: bug, medium
- Area: jek/tools/jekray/src/ui/panel-cavity.js:442 (checkpoint before setLightMode); ui/tabs.js snapshot() keeps light only in whole-bench steps
- Found: visits C9D 2, 4, 6, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: Undo after Gaussian > Rays changes nothing (the menu says bare "Undo"); the second press moves the lens. After six switches three presses change nothing. Undo while a sweep renders stops the sweep and leaves Light as it was. Fade and ray-look ticks: same by code, not run.
- Expected: Undo restores the light, or these make no step.
- Reproduce: move a lens, change Light, press Undo.
- Proposed: put light in the step, or drop the checkpoint. Owner's choice which.

## US-210: In Rays the overview map shows no light
- Status: fixed in 9e61f6e8
- Kind: bug, low
- Area: jek/tools/jekray/src/ui/actions.js:331 (the minimap skips fan beams)
- Found: visits C9D 1, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: the map draws the red path in Gaussian beams and only the parts in Rays.
- Expected: light in both.
- Reproduce: Settings > Light > Rays.
- Proposed: draw the rays, thinned.

## US-211: A greyed Diffraction tab stays open and empty after switching to Rays
- Status: fixed in ef335269 and b35f7904
- Kind: bug, low
- Area: likely the screen's readout tabs (ui/panels.js)
- Found: visits C9D 5, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: the tab is greyed but selected, with a hole for the map, its MTF, focus and export controls, and a line about a readout the tab does not have.
- Expected: the panel falls back to the first tab.
- Reproduce: open a screen's Diffraction tab in the diffracted field, choose Rays.
- Proposed: leave a disabled tab when it is disabled.

## US-212: Switching to Rays while a sweep plays leaves the Gaussian rows with dashes
- Status: fixed in ebf793ac
- Kind: bug, low
- Area: likely the Bench panel's readouts not rebuilt during playback (ui/panels.js)
- Found: visits C9D 3, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: "Beams from sources —, Beam segments —" stay above "Rays from sources 169, Ray segments drawn 1352".
- Expected: the rays rows only, as when stopped.
- Reproduce: sweep a lens's X, play, Settings > Light > Rays.
- Proposed: rebuild the rows when the light changes.

## US-213: Undo changes a tab that is not on show, says nothing, and leaves the panel of a part on another tab
- Status: fixed in 67a2acd1: Undo and Redo go to the tab the change is on and say so
- Kind: usability, medium
- Area: jek/tools/jekray/src/ui/tabs.js:156 (restore) and :266 (undo)
- Found: visits B6D 6, 8, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: delete a lens on Focusing, go to Folding, Undo: the lens returns on Focusing, the view stays, no message. After moving a mirror with "On tab" and Undo, the view stays on Folding while the mirror is back on Focusing and its panel stays open and editable.
- Expected: Undo goes to where the change is, or says so; a panel of a part not on show closes.
- Reproduce: as above.
- Proposed: switch to the changed tab, or name it in a toast. Owner's choice.

## US-214: Opening a part's panel pans the view, and it stays panned
- Status: fixed in 97efcd10
- Kind: usability, low
- Area: likely ui/panel.js opening (the stage keeps the selected part clear of the panel)
- Found: visits B6D 5, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: selecting the screen pans the view from cx 0 to -41.2; closing the panel or switching tabs and back does not return it, and the screen at the other end can sit half off the edge.
- Expected: the view returns when the panel closes.
- Reproduce: select a part at the right, close the panel.
- Proposed: undo the automatic pan on close if the person has not panned since.

## US-215: A bench's tab has no right-click menu
- Status: fixed in 67a2acd1: Rename and Close; closing a tab says that Undo brings it back
- Kind: usability, low
- Area: jek/tools/jekray/src/ui/tabs.js
- Found: visits B6D 3, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: the browser's page menu; renaming is by double-click only. B6D's account also says nothing tells that Undo brings back a closed tab (it does).
- Expected: Rename, Close.
- Reproduce: right-click a tab.
- Proposed: a small menu.

## US-216: Draw > Text near the right edge scrolls the bench sideways
- Status: fixed in d3bc04eb
- Kind: bug, medium
- Area: jek/tools/jekray/src/ui/drawings.js:615 (box.focus() without preventScroll)
- Found: visits B7S 6, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: at 1280 x 720, click (975, 560) with Text: #stage scrollLeft becomes 93 and the Add button is cut off; back to 0 on Escape.
- Expected: the bench stays put.
- Reproduce: as above.
- Proposed: focus({ preventScroll: true }) and place the box clear of the panel.

## US-217: Fit view leaves the top part under the parts rail
- Status: fixed in 18f1a0fe
- Kind: bug, low
- Area: jek/tools/jekray/src/ui/actions.js:519 (looks for #partsRail; the rail's id is "rail", and the top margin is a fixed 40 px)
- Found: visits B7S 4, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: with a tall bench and a part panel open (two-row rail, its bottom 74 px down the stage) a mirror at the top is half under the rail.
- Expected: all parts clear of the rail.
- Reproduce: 1280 x 720, parts at y +/- 55, select one, Fit.
- Proposed: measure #rail.

## US-218: An opaque object that stops a Gaussian beam reads "Stops light: none meets it"
- Status: fixed in 6cb6b3a0
- Kind: bug, medium
- Area: jek/tools/jekray/src/ui/readouts.js:310 (counts rays ending on it only, not the beam's shadow)
- Found: visits B8E 2, 3, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: block 30 x 20 x 10 mm in the 633 nm beam, Gaussian beams or diffracted field: nothing passes, and its readout says it meets none. In Rays it says "yes".
- Expected: "yes" in all three.
- Reproduce: import a block, set it in the beam, select it.
- Proposed: count the shadow as meeting it.

## US-219: In Gaussian and field light an opaque block cuts at its middle plane, so a screen inside the solid reads all the power
- Status: fixed in b8155c50, as proposed: up to eight planes from the solid's first point in the beam to its last
- Kind: usability, medium
- Area: jek/tools/jekray/src/engines/trace.js:1748
- Found: visits B8E 2, 3, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: faces at X=-38 and -8, screen at X=-30: "Beams arriving 2", 1 mW, 100%; the beam is drawn to X=-23. Rays stop at X=-38 and the screen gets nothing. Nothing on screen says the two differ.
- Expected: 0 inside an opaque solid.
- Reproduce: as above.
- Proposed: cut at the first face met (or along the depth). The modelling rule makes this the owner's physics choice.
- How it could be done (for the owner to decide; not built): the beam met by the solid along its depth, by the outline work of 7227c2d8. The planes square to the beam from the first point of the solid within the beam's reach to its last are taken as a few cuts (each corner of the mesh where its outline changes, at most eight or so); at each, the mask is the outline of the part of the solid the light has already reached, and the beam keeps the share outside it and has its field cut there. A block face on needs one cut, at its front face, and then agrees with the rays; a wedge or a ball needs several, each edge diffracting from its own depth, where now all of it does from the middle. A screen inside the solid would read 0. It costs a field step a cut where there is one now, and moves the figures of every bench with an opaque object in a beam by the diffraction over half its length.

## US-220: MTF at 50 lp/mm is the last point of the curve for a Gaussian source clipped by an aperture (C7E 1, 2, 4)
- Status: fixed in 797c5ba8 (the cut-off is the tightest opening's own, for a Gaussian beam as for a ray fan; past it the MTF is 0)
- Kind: bug, high
- Area: jek/tools/jekray/src/engines/diffraction.js:620, 717 (no NA for a Gaussian beam, so fmax = 1.2 / w) and :944-951 (past fmax returns the last value)
- Found: visits C7E, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: 633 nm, 2 mm waist, 1 mm stop, f=200. Cutoff D/(lambda f) = 7.9 lp/mm, so MTF(50) = 0. Read on the current build: 0.391 (Normal), 0.592 (Fine), 0.575 (Custom 1024), 0.281 (2D 256), 0.565 (2D 1024). "Drops to 0.5 at" reads 3.275, 2.631, 2.755, 3.268, 2.802 lp/mm; uniform circular pupil theory 0.404 x 7.9 = 3.2.
- Expected: 0, or "beyond the curve"; 3.2 at every accuracy.
- Reproduce: that bench, diffracted field, Screen > Diffraction.
- Proposed: not one of US-147 to 150, 173, 174, and still there with them. Take the cutoff from the clipping aperture, and never extrapolate with the last value.

## US-221: Strehl ratio 1.11 in the 2D field at 1024 points (C7E 5)
- Status: fixed in 797c5ba8 (0.980 on every grid, the closed form's figure; the same fault gave US-148's 1.05)
- Kind: bug, high
- Area: likely engines/diffraction.js (peak calibration against the ideal); cause not run down
- Found: visits C7E, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: the bench above, Always 2D, Custom Fine with 1024: Strehl 1.110. Round field 0.982 to 0.985, 2D at 256 points 0.980. Width at half maximum 131.1 um in all.
- Expected: at most 1, about 0.98.
- Reproduce: as above.
- Proposed: not US-148 (that fix is in this build) and not the others listed; test Strehl <= 1 for a clipped beam in 2D.

## US-222: "Beam radius w" of a clipped beam depends on the accuracy setting (C7E 3)
- Status: fixed in 797c5ba8 (behind a hard edge the radius is where the irradiance last falls to 1/e² of its peak: 104.8 um on every grid)
- Kind: bug, medium
- Area: likely engines/diffraction.js (second moment over the whole window, which grows with the grid)
- Found: visits C7E, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: 299.8 um (Normal), 456.1 (Fine), 435.5 (Custom 1024), 251.3 (2D 256), about 428 (2D 1024); the width at half maximum holds at 131.1 um.
- Expected: one figure, or a word that an Airy pattern's second-moment radius has no limit and depends on the window.
- Reproduce: as above, change Accuracy.
- Proposed: same root as the MTF entry (no aperture known for a Gaussian source); not one of the faults being fixed.

## US-223: The graphics card choice for the field cannot be found signed out (C7E 7)
- Status: by design; the wording or the choice is the owner’s
- Kind: usability, low
- Area: ui/exp-window.js; the feature's description
- Found: visits C7E, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: nothing in Settings or search; the description names "Settings > Field rendering", which is there only once experimental features are on. "A missing card is said plainly" was not tested (no account on the visit, no card here).
- Expected: -
- Reproduce: signed out, Settings > Experimental features.
- Proposed: none needed beyond wording ("appears in Settings once turned on").

## US-224: The Cavity card of a prism with s light can say "working it out..." for ever
- Status: fixed in b9496d16 (light going round inside one bare prism is a ghost, not a cavity; a steady state that will not come says why)
- Kind: bug, medium
- Area: jek/tools/jekray/src/ui/panel-cavity.js:49 (a cavity the worker solved nothing for is kept as null) and :149 (the card shows that as still working)
- Found: visits A1S 2, 3, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: dispersing prism example, More wavelengths "405, 450, 486, 530, 610, 656, 700", State s: a ring "Prism x3" (round trip keeps 2.7%); "Steady state: working it out..." still at 45 s, nothing running. With the example's own two lines it solves within 20 s. On the current build.
- Expected: a result, or "nothing to solve".
- Reproduce: as above.
- Proposed: say so when the answer is empty, and find why it is empty with these lines (not run down). The ring itself is a real closed path (R about 0.3 three times), not US-147's false one; whether it merits a tab, its axis 4.7 mm from the beam, is the owner's choice.

## US-225: "Or a set" still reads "F and C lines" after other wavelengths are typed
- Status: fixed in 4db24958
- Kind: bug, low
- Area: jek/tools/jekray/src/ui/parts/source.js:67 (the panel is not rebuilt after More wavelengths)
- Found: visits A1S 1, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: after typing four lines and Enter the box still reads "F and C lines"; it reads "Typed" once the part is selected again.
- Expected: "Typed" at once.
- Reproduce: a source with F and C lines, type other wavelengths.
- Proposed: redraw the row on change.

## US-226: A damaged object file's message goes after a few seconds and names no file
- Status: fixed in 013d8f94
- Kind: usability, low
- Area: STL import (io/cloud-files.js, parts/stl.js)
- Found: visits B8E 4, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: "This is not an STL file: its triangle count does not match its length.", gone within 8 s.
- Expected: the file's name in it.
- Reproduce: import a 19 byte .stl.
- Proposed: add the name.

## US-227: An imported object's height shows only as a small "down 70 mm"
- Status: fixed in 4d09e73e
- Kind: usability, low
- Area: 2D label of a part off the beam height (ui/render.js)
- Found: visits B8E 1, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: the block arrives at Z=5 with an arrow and "70 mm" under its name; the tester had to guess. Read from the screen, not judged further.
- Expected: words such as "70 mm below the beam".
- Reproduce: import an object.
- Proposed: a tooltip or longer label.

## US-228: Colour and name position are not in a part's right-click menu, and a name moves only in Draw
- Status: fixed in aa7eb4d5
- Kind: usability, low
- Area: ui/actions.js context menu
- Found: visits B7S 2, 3, 5, 23 Dec 2026, on the build at e9b4fa5c; reproduced by a checker
- What happens: dragging a name moves the part; the hint is only in Draw's pop-up. One tester; not run again beyond reading the screens.
- Expected: menu items for both.
- Reproduce: right-click a part.
- Proposed: two menu items.

## US-229: Airy radius, NA and cutoff of an evenly lit aperture come from the outermost traced ray, not the aperture
- Status: fixed (797c5ba8, with US-220)
- Kind: bug, high
- Area: jek/tools/jekray/src/engines/diffraction.js:565-569 (NA is the largest |n dly| among the screen's rays)
- Found: visits C6S 4, 6, 10, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: 633 nm, Even illumination, width 4 mm, 91 rays, 1 mm iris, f 200, diffracted field. Airy radius 193.1 um, NA 0.002 (f/250), cutoff 6.319 lp/mm. The dashed marker on Profiles sits there, past the plotted first minimum at about 154 um. Width 4.9 mm, hole unchanged: 157.6 um, NA 0.00245, 7.741 lp/mm. The outermost ray to pass is at 0.4 mm (0.4/200 = 0.002).
- Expected: NA = 0.5/200 = 0.0025; first zero 1.22 x 0.6328 um x 200 / 1 = 154.4 um; cutoff 1/(lambda f) = 7.9 lp/mm, whatever the beam width.
- Reproduce: Source (Even illumination, width 4), Stop 1 mm, lens f 200, Screen at the focus; Screen > Diffraction.
- Proposed: take the NA from the edge of the clipping aperture (or the lit pupil of the field), not from ray samples. Same place as US-220, which is the Gaussian source with no NA at all; its fixer should be told of this one.

## US-230: An aperture's share of an evenly lit source is a count of rays, and the Stop calls it Gaussian beams
- Status: the label fixed in 69e47e38, and ca7bbb90 says how many rays the share is counted from, as the owner chose
- Kind: bug, medium
- Area: jek/tools/jekray/src/ui/readouts.js:348-349 (label is "the Gaussian beams" for every mode but Rays; blockedFrom in engines/pd-cavity.js:634 is not used); the figure is blockedPct over the ray fan
- Found: visits C6S 2, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: the bench above: "Power stopped 92.31%" (84 of 91 rays), "Read from: the Gaussian beams", with no Gaussian beam on the bench. The screen behind gets the same ray share (7.69% before the lens's faces).
- Expected: 1 - (1/4)^2 = 93.75% stopped; 6.25% passes, so the ray figure passes 1.23 times too much. "the rays".
- Reproduce: Source (Even illumination), Stop 1 mm, click the Stop, Gaussian beams or field.
- Proposed: use blockedFrom for the label. For the figure, weight each ray of an even disc by the area it stands for, or say how many rays it is counted from.
- Seen again: 23 Dec 2026, D11E: a Gaussian source in Rays at 11 rays puts 0.562 of its power on a 3.6 mm detector, 0.681 at 101 rays; the closed form is 0.802. It happens to a Gaussian-weighted source too.

## US-231: In Gaussian beams a rotator's 5 mm aperture lets light past on the way back that went through on the way out
- Status: fixed in 3f62ac25: a black housing, its outer diameter a setting. Light there and back unturned reads 0.913 where 0.956 truly comes back, as a beam's cut shape is not kept past a mirror; and the Isolator, one part with an aperture of its own, still has no housing
- Kind: bug, high
- Area: likely engines/trace.js (the "split" child a clipped thin part makes: each pass takes a fresh share of a whole Gaussian); parts/faraday.js (5 mm, no body round it)
- Found: visits D8E 3, 5, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: source p 1 mW (w 2 mm), 50:50 cube, polariser 0, Faraday rotator 45, polariser 45, mirror, 20 mm detector on the return port. Rays: 0. Gaussian beams: 0.0052 mW on D8E's layout, 0.0035 on mine; on both 0.0844 of the reading at 0 deg (10.7 dB isolation). Rotator Diameter 25 mm: exactly 0. Cube faces make no difference. Nothing says that any light misses the rotator.
- Expected: the share outside radius 2.5 mm is f = exp(-2 x 2.5^2 / 2^2) = 0.044. For a bare crystal that annulus stays outside both ways (Rayleigh range 20 m), is never rotated, and reads f of the 0 deg figure: 0.0027 mW on D8E's layout. JEKray reads 2f(1-f) = 0.084, which is the 4.4% of the already rotated light also "missing" on the way back. A real rotator's magnet blocks it all: 0.
- Reproduce: as above; set the rotation to 45.
- Proposed: the owner's physics choice. Give the rotator a housing that absorbs outside its aperture (as a real one), and/or keep track that light inside an aperture stays inside at the same aperture; meanwhile a clipping line on the part, as a lens has.

## US-232: After a polariser, half of an unpolarised source's light is not drawn at all
- Status: fixed in 0e3a585f. The cause was that the bench never drew the second half of an unpolarised source’s light, past a polariser or off a polarising cube
- Kind: bug, medium (D8E read it as everything blocked)
- Area: jek/tools/jekray/src/ui/render.js:567-571 (drawBeams adds the envelope's key to `done` before the `faint` test; the key has no power in it)
- Found: visits D8E 1, 2, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: unpolarised 1 mW source, polariser axis 0: the beam stops at the polariser on screen, fading on or off, while 0.5 mW goes on to the mirror. Axis 90: drawn. The half that is blocked (w = 0) comes first in the list, claims the outline, is skipped for being too faint, and the lit half is then skipped as a copy.
- Expected: the passing half drawn.
- Reproduce: Source, Polariser (axis 0), anything behind it, Gaussian beams.
- Proposed: add to `done` only what is drawn (move the add below the faint test). (pictures: c4-whole/d8-unpol.png, d8-s.png)

## US-233: Light under the power floor reads exactly 0 on a detector and in a scan, with nothing said there
- Status: fixed in f000b1fd and 8f8a6e03: the line under the name, the Readout and the scan’s caption name the power floor. The default floor is unchanged (the owner’s choice)
- Kind: usability, medium
- Area: Bench settings' power floor (0.1% of the source); ui/readouts.js detector rows; ui/tours.js scan caption
- Found: visits D8E 4, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: isolator at 42 deg: detector "0 mW", scan flat at 0 from about 42 to 48 deg, in Rays and Gaussian beams. With the floor at 0.000001% the reading is right. Only the Bench panel says "Dropped below the power floor".
- Expected: the closed form is cos^2(2 theta)/4 x 1/4 of 1 mW = 0.00068 mW at 42 deg, against a floor of 0.001 mW. A word at the reading and on the plot.
- Reproduce: the bench above, Faraday rotator 25 mm diameter, rotation 42, read the detector.
- Proposed: say "below the power floor" on a detector or screen that lost light to it, and in the scan's caption. A lower default floor is the owner's choice.

## US-234: Fibre and on-chip photodiodes cannot be scanned, optimised or exported as readouts
- Status: fixed in e11fabab
- Kind: bug, medium (two testers gave up on the curve the task asked for)
- Area: jek/tools/jekray/src/ui/optimise.js:173-176 (measurable: screen, detector, ccd, fibre, mirror, stop, lens; not fcomp pd or pic pd); engines/data-export.js:50 (readoutParts, the same gap)
- Found: visits D13S 3, 4; D17E 6, 7, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: fibre laser, couplers, stretcher, two fibre photodetectors reading 0.9884 mW: Scan's "Measured on", "Measured with" and "Metric" are empty lists with no word; the data items for Readouts are none ("Readouts (0)", greyed).
- Expected: the fibre and chip photodiodes in all three, reading what their panels read.
- Reproduce: any fibre laser into a fibre photodetector; sweep a setting; Sweeps > Scan.
- Proposed: add them to measurable and readoutParts with power, current and voltage measures; an empty list should say why. (picture: c4-whole/d13-scan.png)
- Seen again: 23 Dec 2026, D14E: an OSA, or a port’s power, still cannot be scanned.

## US-235: The Bench panel says no light crosses a tab whose light is in fibre or on a chip
- Status: fixed in 7313759c
- Kind: bug, medium
- Area: jek/tools/jekray/src/ui/readouts.js:132 (counts free-space rays and beams only)
- Found: visits D13S 6, D17E 12, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: fibre laser sending 1 mW, photodetectors reading it: "No light crosses this tab: its figures show once a source on it sends some."
- Expected: no such line, or fibre figures.
- Reproduce: fibre laser wired to a fibre photodetector.
- Proposed: leave the line out when the fibre network or a chip on the tab carries light.

## US-236: The chip spectrum's Peaks and Spacing are bumps of the grating envelope, not the ring's dips
- Status: fixed in 285550c6
- Kind: bug, high (wrong number beside the right one)
- Area: jek/tools/jekray/src/engines/pic.js:400-401 (dips or peaks, whichever has the larger total depth in dB), and linesGen's mean spacing
- Found: visits D17E 5, 8, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: laser, grating coupler, all-pass ring 10 um, grating coupler; From GC1 fibre To GC2 fibre. Span 20: "Peaks 1548.58, 1550.25; Spacing (FSR) 1.67 nm". Span 25: 1539.837, 1548.58, 1550.25, 1558.645; 6.269 nm. Span 40: five lines, 6.998 nm. The same panel says Free spectral range 9.104 nm.
- Expected: dips at about 1540.1, 1549.2, 1558.3 nm (ring in to through gives 1540.135, 1549.177, 1558.325); lambda^2/(ng 2 pi R) = 1550^2/(4.2 x 62832) nm = 9.10 nm.
- Reproduce: as above; click the ring.
- Proposed: find lines against the slow envelope (divide out the ports' coupler response, or take the narrow features), and give a spacing only between lines of one kind and like width.

## US-237: The first fibre or circuit part on a bench fills the screen at the free-space zoom
- Status: fixed in 54e8bee3
- Kind: usability, medium
- Area: ui/experimental.js addPart (the view is kept)
- Found: visits D15S 1, D17E 3, D13S 1 (coupler ports 8 px apart once everything fits), 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: empty bench at the opening zoom (7.4 px/mm): adding a Signal generator gives a grey slab wider and taller than the bench area; D17E's fibre laser is about 250 mm on a chip bench and hid the chip parts.
- Expected: the part in view, with room for the next.
- Reproduce: New bench, Add > Signal generator. (picture: c4-whole/d15-first.png)
- Proposed: on a bench with nothing else of its size, zoom out to fit on adding. The parts' drawn sizes are the owner's choice.

## US-238: Circuit ports have no name at the zoom where the instruments fit, and no tooltip
- Status: fixed in 0efdfe99
- Kind: usability, low
- Area: jek/tools/jekray/src/ui/elec.js:411 (names only above 2.2 px/mm)
- Found: visits D15S 2, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: signal generator and scope in one view (0.75 px/mm): identical dots; resting on one shows nothing. The tester wired Ch2's source to Ch1 first.
- Expected: the port's name on hover.
- Reproduce: two instruments 700 mm apart, rest on a port.
- Proposed: a hover label for any port (fibre and chip ports too).

## US-239: The oscilloscope's chosen measurements show nowhere in 2D
- Status: fixed in 5bb414ad
- Kind: usability, medium (D15S opened 3D and zoomed about ten notches to read four numbers)
- Area: engines/elec.js:94-97 ("Measurements: Off / On its screen", a setting apart from Measurement 1-4); ui/elec.js scope panel
- Found: visits D15S 4, 5, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: choosing Measurement 1-4 changes nothing anywhere while "Measurements" is Off; when on, they are only on the 3D model's screen. The panel's Readout stays "What reaches its inputs, in steady state."
- Expected: the chosen numbers under the panel's trace.
- Reproduce: scope, Measurement 1 = Peak to peak Ch1.
- Proposed: list them under Traces; choosing one should switch them on.

## US-240: The scope's second channel is scaled on its own, labelled over the traces, and its zero reads -157.5 nV
- Status: fixed in 56a52c14
- Kind: bug, low
- Area: ui/instruments.js:300 and ui/elec.js:384 on (drawScope)
- Found: visits D15S 7, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: 1 kHz, corner 100 Hz: Ch2 (99.5 mV) is drawn as tall as Ch1 (1 V); its labels 115.4 mV, -157.5 nV, -115.4 mV sit inside the plot; the axis title names only ch1.
- Expected: a middle label of 0, a second axis outside the traces, titled.
- Reproduce: as above. (picture: c4-whole/d15-plot.png)
- Proposed: round the right-hand ticks to their step; give them a margin and a title.

## US-241: A filter's phase is that of a cosine, so -45 degrees of lag reads -135
- Status: fixed in 606c48ef: a filter gives its gain and phase from its input beside the tone's own phase
- Kind: usability, low
- Area: ui/elec.js readout of a tone
- Found: visits D15S 6, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: sine in at 1 kHz, corner 1 kHz: "1 kHz, phase -135 deg"; 100 Hz corner: -174.3. The lags are 45 and 84.3 deg.
- Expected: -
- Reproduce: generator into low-pass, click the filter.
- Proposed: owner's choice; a "gain and phase from input" row on filters and amplifiers would answer the question asked.

## US-242: The crystal reads "Fundamental 0 mW" when the light arrives in the other polarisation
- Status: fixed in e07915c1 and 8f8a6e03
- Kind: usability, medium
- Area: the crystal's readout (ui/readouts.js, nlc)
- Found: visits D10S 2, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: 100 mW p at 1064 nm into the default crystal (converts s, poling period 0): Fundamental 0 mW, Harmonic 0 mW, Converted 0%, no sentence. The only hint is "(s converts)" in a choice.
- Expected: about 100 mW arriving, and "it is polarised p; this crystal converts s".
- Reproduce: Source 1064 nm p, Nonlinear crystal, click it.
- Proposed: show the power arriving and say why none converts, and say "no poling period set" beside the best period it already gives.

## US-243: A fibre stretcher's phase sweep starts at 0 to 1 degree
- Status: fixed in 042ce6b4
- Kind: usability, low
- Area: ui/sweeps.js:72 (spans has no "phase"; the same class as US-195, fixed for spin only)
- Found: visits D13S 2, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: the sweep made is min 0, max 1: a flat line.
- Expected: 0 to 360.
- Reproduce: Fibre stretcher, the sweep button beside Phase.
- Proposed: phase 0 to 360, for every part with a phase in degrees.

## US-244: A beam gives no radius or waist when clicked
- Status: fixed in 72dfd08f
- Kind: usability, low
- Area: ui/pointer.js, the bench's context menu (a beam is not a thing that can be picked)
- Found: visits D10S 3, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: clicking a beam does nothing; right-click gives the empty bench's menu. To read w at a crystal a Screen has to be put there.
- Expected: w, waist size and place at the point clicked.
- Reproduce: opening bench, click the beam between source and lens. (picture: c4-whole/beam.png)
- Proposed: a small reading on hover or click in Gaussian beams. Whether beams are things to click is the owner's choice.

## US-245: A plot's axis title takes the tick labels' row, leaving part of the axis without numbers
- Status: fixed in 6fca08fb
- Kind: usability, low
- Area: ui/plots.js:87-97 (labels that would meet the title are dropped)
- Found: visits D8E 6, C6S 7, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: scan of 0 to 90 deg: no labels past 50 under "Faraday rotator 1: rotation". The irradiance map shows only "-1" across.
- Expected: labels on the whole axis, the title under them.
- Reproduce: scan a rotator 0 to 90; or a screen's irradiance map in the side panel.
- Proposed: a second row for the title.
- Seen again: 23 Dec 2026, in a scan’s caption a zero reads “3.749e-31% (at 90)” (the picture of the fix). Fixed in 50462bad: a share that is only rounding reads 0%.

## US-246: Across + on a radial profile zooms about the middle and loses the peak
- Status: fixed in 8a123929
- Kind: usability, low
- Area: ui/plots.js:312-313 (zoomAxis at 0.5)
- Found: visits C6S 5, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: Profiles, four presses: the axis runs 1.0 to 1.47 mm, a flat zero line.
- Expected: zoom that keeps radius 0 for Profiles and Energy.
- Reproduce: screen > Diffraction > Profiles > Across + four times.
- Proposed: zoom about the left end where the axis starts at 0, as Up does with yFromBase.

## US-247: The logarithmic map says nowhere that it is logarithmic, and 60 dB is another setting elsewhere
- Status: fixed in c011a2d1
- Kind: usability, low
- Area: ui/plots.js:357 (Map scale: Linear, 30 dB) and ui/panel-cavity.js:369 (Field intensity: Linear, 30, 60 dB, the bench's field)
- Found: visits C6S 7, 8, 9, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: no key or label on the map; the two controls differ in name and choices, and the second does not change the map. C6S never found 60 dB doing anything (its black 3D face: a 0.3 mm pattern on a 12 mm face; not run).
- Expected: a key on the map, and the same choices.
- Reproduce: Map scale > 30 dB; Bench settings > Field intensity > 60 dB.
- Proposed: a small colour bar with its dB; add 60 dB to Map scale.

## US-248: Searching Add for a chip part says no part matches, when it is behind an experimental switch
- Status: by design: the owner chose not to name a feature that is switched off
- Kind: usability, medium (about a dozen actions)
- Area: ui/rail.js Add search
- Found: visits D17E 1, 2, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: "grating coupler": No part matches.
- Expected: "in Photonic circuits, an experimental feature", with the way to switch it on.
- Reproduce: experimental features off, Add, type "grating coupler".
- Proposed: the line under an empty search. Whether to name unreleased features is the owner's choice.

## US-249: A grating coupler's spectrum opens from its fibre port to the same port
- Status: fixed in c601b10c
- Kind: bug, low
- Area: jek/tools/jekray/src/ui/pic.js:96 (picTo falls to the first of outs when there is no photodiode on the chip)
- Found: visits D17E 4, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: From and To both "Grating coupler 1 fibre": an empty plot.
- Expected: To = the other coupler.
- Reproduce: two grating couplers round a ring, click the first.
- Proposed: the default To must differ from From.

## US-250: The chip spectrum's span is back to 20 nm after a reload
- Status: fixed in c601b10c
- Kind: usability, low
- Area: ui/pic.js:98-99 (vs(el), kept for the visit only)
- Found: visits D17E 11, 23 Dec 2026, on the build at e77cd4d7; reproduced by a checker
- What happens: 25 typed, reload: 20.
- Expected: kept, as the sweep's range is.
- Reproduce: as above.
- Proposed: keep From, To, Centre and Span with the bench, or in the browser.

## US-251: In Gaussian beams a cavity's transmitted light is cut off at the power floor
- Status: fixed in 62388329
- Kind: bug, high
- Area: engines/trace.js:1467 (`minW`); the passes are summed only as far as they are traced. engines/pd-cavity.js:28 uses the solved cavity in the Diffracted field only.
- Found: visits D4E, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: two 90% mirrors, 1 mW, Gaussian beams (the default), default floor 0.1%. On resonance the detector reads 0.8124 mW; the minimum reads 0.002253 mW. Right: (T/(1-R))^2 = (0.1/0.1)^2 = 1 mW and (T/(1+R))^2 = (0.1/1.9)^2 = 0.00277 mW. A sum of N = 22 round trips gives (1-0.9^22)^2 = 0.813 and 0.002251, which is what is shown: a ray of 0.1 x 0.9^k falls under 0.001 after 44 bounces. Floor 0.001%: 0.980; floor 0.00001%: 0.997. At resonance the peak reads 0.747 mW for 95% mirrors, 0.668 for 97%, 0.607 for 98% and 0.390 for 99% (all should be 1). The Scan gives the same figures. The Cavity card beside it says "Built up from what gets in 99.89x" and that the screens outside see what a real cavity sends them. Nothing says light was dropped.
- Expected: 1 mW in every light model, or a note on the reading.
- Reproduce: source, two mirrors facing each other (Coating by hand, 90%), photodetector behind; Sweeps > Scan the second mirror's X over +-0.0005 mm.
- Proposed: in Gaussian light, sum the beam's round trips in closed form (the cavity engine has the round trip), or read the diode through the solved cavity as the field does. A lower floor alone does not serve a high finesse. The docs' floor paragraph speaks only of a reading of nothing.

## US-252: Changing a cavity's Laser between Locked and As built leaves the detector's reading as it was
- Status: fixed in 4066e3b3
- Kind: bug, high
- Area: engines/trace.js:650 (`traceKeyRest` leaves out `project.cavityLock`), so the trace and what is kept against it stay. ui/panel-cavity.js:85 clears `cavSolved` and `cavRunCache` only.
- Found: visits D4E, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: Diffracted field, mirrors as above. Opened As built the detector reads 0.00318 mW (right: 0.00318 off resonance). Switched to Locked it still reads 0.00318. Moving the detector 0.01 mm gives 0.99943. The other way round it stays 0.99943 mW with "Circulating 0.01432, as built" beside it and a dim beam drawn. JEKray.trace() does not move it; a reload does.
- Expected: the reading follows the choice.
- Reproduce: Settings > Diffracted field; choose As built, then Locked, in the Cavity tab; read the detector.
- Proposed: put `cavityLock` in the trace key.

## US-253: "Locked to its strongest resonance" does nothing to a detector in Gaussian beams
- Status: fixed in 62388329
- Kind: usability, medium
- Area: engines/pd-cavity.js:26-29
- Found: visits D4E, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: the default is Locked. The card says "Circulating 4.497, locked"; the detector reads 0.0038 mW, the value 1.147 GHz off resonance. The Diffracted field reads 0.99943 mW with the same setting.
- Expected: the detector follows the lock, or says that it reads the bench as built.
- Reproduce: as in the first entry, at Mirror 2 X = 0.
- Proposed: goes with the first entry. If Gaussian light stays as built, grey the Laser choice there and say why.

## US-254: "Circulating (x the source)" is half for an unpolarised source
- Status: fixed in 0c690f52
- Kind: bug, medium
- Area: ui/panel-cavity.js:138-144 (`scale` is the sum of J^2 of the first segment, 0.5 for one polarisation half; the other half is not added)
- Found: visits D4E, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: the same cavity reads 8.995 with the source set to p and 4.497 unpolarised (the default). Right for both: T/(1-R)^2 = 10 going forwards, 9 after the second mirror.
- Expected: the same figure for the same power.
- Reproduce: open the Cavity tab; change the source's polarisation from unpolarised to p.
- Proposed: add both halves, or scale by the source's whole power.

## US-255: A broadband source through a fibre grating shows a line a third too wide, and its power moves with the grating's wavelength
- Status: fixed in 42c8c653
- Kind: bug, high
- Area: engines/fibre.js:429-440 (`broadSlices`, `BROAD_MAX = 801`)
- Found: visits D14E, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: LED 40 nm, grating 5 mm, dn 1.8e-4. The grating's readout: 90.11%, FWHM 0.2747 nm, 0.3785 nm between zeros; my coupled-mode sum agrees. The OSA's CSV (0.02 nm resolution): 3 dB width 0.364 nm, minima 1.165 nm apart. The port into the OSA reads 0.5132 uW at 1550, 0.4652 at 1550.03, 0.4083 at 1550.064, 0.4736 at 1549.517. Right: about 0.46 uW at all of them (LED density 2.35e-3 mW/nm x 0.283 nm of reflectance x -1.6 dB). Cause: the cap of 801 slices makes them 0.127 nm apart, each a line 0.19 nm wide, where the docs promise twelve across the filter ("an optical spectrum analyser shows the result").
- Expected: the grating's own spectrum, and power that does not move.
- Reproduce: fibre LED, circulator, grating, OSA on port 3; OSA 1549-1551 at 0.02 nm.
- Proposed: slice finely only across the filters' bands and coarsely elsewhere (uneven weights). A higher cap alone would need about 4500 slices here.

## US-256: The OSA's "Marker on the highest peak" shows nothing on the panel's plot
- Status: fixed in c5d06ba4
- Kind: usability, medium
- Area: ui/instruments.js:453-475 (`osaSection` draws no marker); ui/view3d.js:1128 does
- Found: visits D14E, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: ticked, the Spectrum plot and the Readout are unchanged; no wavelength, level or width anywhere in 2D. D14E judged peak and width by eye and gave up on a figure.
- Expected: the marker and its wavelength and dBm on the panel.
- Reproduce: OSA with light, tick the box.
- Proposed: draw it in `osaSection` and add a readout row. Same family as US-239.

## US-257: A small fibre part cannot be dragged when the view is zoomed out
- Status: fixed in d19fe922
- Kind: usability, medium (about twenty actions)
- Area: ui/render.js:2127-2134 (`portAt` takes anything within 8 px of a port), likely with the pointer handler's order (ports before bodies)
- Found: visits D14E, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: a circulator dragged by its centre moves at 1 and 0.5 px/mm and does not move at 0.2 and 0.15 px/mm (also 4 px either side): its ports cover all of it. D14E, with the bench's parts metres apart, typed X and Y instead.
- Expected: the body moves the part, or zooming is suggested.
- Reproduce: fibre circulator, zoom until the scale bar reads 1 m, drag it.
- Proposed: when a part is drawn smaller than its ports' reach, give its centre to the body.

## US-258: A wavelength's sweep starts hundreds of nanometres wide
- Status: fixed in b5e0d327
- Kind: usability, medium
- Area: ui/sweeps.js `sweepDefault` (wavelength: v+-150; `centre` falls to the general case, about half to one and a half times)
- Found: visits D11E, D14E (J4E played the default), 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: a laser at 780.246 nm gets 630.246 to 930.246; a Bragg wavelength of 1550 gets 775 to 2325, outside the LED and the OSA span. D11E converted GHz to nm by hand. D11E also had Steps 401 on the Play tab and 41 on the Scan tab, two settings with one name.
- Expected: a few nanometres, less for a laser on an atomic line.
- Reproduce: the sweep button beside Wavelength, or beside Bragg wavelength.
- Proposed: a span by what is swept (a filter: a few of its widths; a laser beside a cell: a few GHz). A frequency axis for atomic scans is the owner's choice.

## US-259: After a reload a sweep is named by its field, not its label
- Status: fixed in 45e21567; D12E was on a build before that fix: the list and the panel both say “Gain a pass” now
- Kind: bug, low
- Area: ui/sweeps-window.js:169-171 (`SWEEP_LABELS` is filled only as a panel row is built); ui/sweeps.js:51-68
- Found: visits D14E (J4E's bench shows the lost unit), 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: "Fibre Bragg grating 1 centre" on the Play tab and "centre of Fibre Bragg grating 1" on the Scan tab, even with the panel open; no nm. "Source 1 wavelength" has no unit.
- Expected: "Bragg wavelength (nm)", as before the reload.
- Reproduce: sweep a grating's Bragg wavelength, reload, open Sweeps.
- Proposed: take labels and units from the part's own field list, or keep them with the sweep.
- Seen again: 23 Dec 2026, D12E, with no reload: the gain’s setting is “g0 of Gain medium” in the Scan’s list and “Gain a pass” on the panel.

## US-260: The vapour cell's Readout has four blocks all headed "Source 1"
- Status: fixed in 6ae1e943
- Kind: usability, medium
- Area: ui/readouts.js:348
- Found: visits D11E, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: pump and probe from one laser, each in two polarisation halves: twenty rows, the same five labels four times; 32.2% at 3.17 mW/cm2 and 21.4% at 0.363 mW/cm2 each appear twice. Which is the probe has to be worked out from the intensity.
- Expected: blocks named by where the beam comes from, and equal halves as one.
- Reproduce: a saturated absorption bench, click the cell, open Readout.
- Proposed: merge the halves that agree; head each block with its direction or the last part it left.

## US-261: A cemented doublet cannot be started as one, and is called "Singlet"
- Status: fixed: the name in 25716b34, and in 9863e579 a design starts from a singlet or a cemented doublet, as the owner chose
- Kind: usability, low
- Area: the designer's starting design and element names (ui/lens-workspace.js, likely)
- Found: visits I1E, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: no achromat to start from; "New design" in the bar is the design's name in a box and reads as a menu; after Insert a surface the element and its bench part stay "Singlet", with surfaces "Singlet 1/2/3". I1E also found that the default merit does not correct colour (blue and red about 150 um apart) and added the term.
- Expected: the name follows the number of glasses; perhaps a doublet to start from.
- Reproduce: Tools > Optics designer, insert a surface with F2 behind the singlet.
- Proposed: rename unnamed elements by their make-up. A template is the owner's choice.

## US-262: "Merit now" keeps the last run's figure after the merit is changed
- Status: fixed in c2728173
- Kind: bug, low
- Area: the Optimise panel of the lens workspace (likely ui/lens-workspace.js or the panel that keeps the run's result)
- Found: visits I1E, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: optimised, "Merit now 0.00062436". Axial colour weight 100 changed to 1: the Merit tab reads 0.0035591; back on Optimise it still reads "Merit now 0.00062436 (0.0% lower)" and "Done: no step makes it better".
- Expected: the current merit, or the old run cleared.
- Reproduce: optimise, change a term's weight, return.
- Proposed: clear the run's rows when the merit or the design changes.

## US-263: "Use on a bench" puts the design on top of the parts already there
- Status: fixed in a86d13ed (the nearest clear space, by the owner’s decision, not a new tab)
- Kind: usability, medium (about fifteen actions to clear)
- Area: io/designs.js (the hand-over's placing)
- Found: visits I1E, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: on the starter bench the field sources overlap the HeNe laser and the rays run on through the old lens, mirror and screen. The Bench panel's focal length then covers both lenses: I1E read 38.144 mm for a 100 mm design.
- Expected: clear space, or a new tab.
- Reproduce: from the starter bench, Tools > Optics designer, Use on a bench.
- Proposed: a new bench tab when the current one has parts where the design would go. Owner's choice.

## US-264: One click in a number places a caret, so typing adds to the old value
- Status: fixed in 7fd2556c
- Kind: usability, low
- Area: ui/panel.js `numInput`
- Found: visits I1E, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: click on 632.8, type 486.13, Enter: "632.8486.13 is not a number: 632.8 kept". The refusal now says so (US-28, US-29).
- Expected: the value selected on the first click.
- Reproduce: click a source's Wavelength once and type.
- Proposed: select all on focus; a second click places the caret.

## US-265: "Design a coating..." tells a free account to save to the cloud, which is Pro
- Status: fixed: the words in ea34c4e3, and in 5c563f4a “Put it on the face” for a free account, as the owner chose
- Kind: usability, medium
- Area: jek/tools/jekfilm/src/io/cloud.js:31
- Found: visits I2S, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: the banner reads "Save it to the cloud (File > Save to cloud...) and it goes onto that face". The menu marks that Pro. The banner names no free route (Save as .coat, then the face's "A coating from a file (.coat)...", or "Thin-film stack"). The designer's tab has its design replaced by the face's without a word; Ctrl+Z brings it back (checked), with the banner still up. I2S gave up on the route and found "Thin-film stack" by trying the menu. From Tools > Coating designer nothing says how a coating reaches a part.
- Expected: the banner says Pro and gives the free way.
- Reproduce: free account, a lens face's Coating > Design a coating.
- Proposed: word the banner by plan. A free "put it on the face" button is the owner's choice.

## US-266: Closing the Scripts window leaves a script running with no sign
- Status: fixed in 58e85d6b
- Kind: usability, medium
- Area: ui/scripts.js:459
- Found: visits I3E, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: an endless loop, Close: nothing on the bench says a script runs; reopened it shows Stop and the time still counting.
- Expected: a mark on the bench with Stop, or Close asks.
- Reproduce: Tools > Scripts, run `while (true) {}`, Close.
- Proposed: a "script running, Stop" chip in the activity bar.

## US-267: Small faults in Scripts
- Status: fixed in c7193ce3
- Kind: bug, low
- Area: ui/python.js:83-89 (`set` returns self); ui/python.js:262 with ui/scripts.js `run` ('Starting Python...' is not cleared when the script begins); ui/scripts.js:450 (`lastLang()`); ui/scripts.js:433 (`wrap: 'off'`); ui/scripts.js:41 and 63 (example comment)
- Found: visits I3E, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: a Python script ending in J.set prints "<__main__._Bench object at 0x...>". "Starting Python..." stays under the output for the whole run. New with a JavaScript script selected gives Python if Python was the last language chosen or added. The empty box's hint is one line of 167 characters, cut at the right. The example says "for mW, read a photodetector" above its own output "mw": 0.9179.
- Expected: no object line; the status cleared; New in the language on show; the hint wrapped; the comment true.
- Reproduce: as above.
- Proposed: the line shows nothing for a _Bench value; clear the status at the first run; New takes `langOf()`.

## US-268: A source's colour square in the Bench list stays at the old colour
- Status: fixed in 5763b999
- Kind: bug, low
- Area: the Bench panel's list is not redrawn on a colour change (ui/panels.js, likely)
- Found: visits J3D, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: colour set to #0000ff: the beam is blue, the square beside Source 1 stays rgb(101, 255, 0) until something else redraws the list.
- Expected: blue at once.
- Reproduce: untick Colour from its wavelength, pick a colour, look at the Bench list.
- Proposed: redraw the list with the colour change.

## US-269: Undo of an accuracy change is called "change Source 1"
- Status: fixed in 20e9912a
- Kind: usability, low
- Area: ui/tabs.js:196-231 (`stepWords` names the parts whose counts the accuracy moved)
- Found: visits J3D, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: Rays, Settings > Fine: the tooltip says "Undo change Source 1"; pressing it puts accuracy back to Normal and leaves the source's settings otherwise alone.
- Expected: "Undo accuracy".
- Reproduce: as above with one source.
- Proposed: compare `acc` first in `stepWords`; the same place can name the light model (US-209).

## US-270: A tilted lens's "System focal length" is the in-plane one, and does not say so
- Status: fixed in ec09ef2b (the figure says it is the bench plane’s, and names the part that makes the two differ; an out-of-plane figure would need probe rays sent out of the plane)
- Kind: usability, low
- Area: ui/readouts.js, the Bench panel's first-order rows (three rays in the bench plane)
- Found: visits J3D (not noticed by the tester, who accepted the figure), 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: the lens at 21.5 deg reads 42.13 mm. By Coddington (f = 50.59, n = 1.515, factor (n cos 14.0 - cos 21.5)/(n-1) = 1.048): in the bench plane f cos^2/1.048 = 41.8 mm, out of it f/1.048 = 48.3 mm. No out-of-plane figure and no word of astigmatism (I found none in the docs).
- Expected: both, or "in the bench plane".
- Reproduce: a lens at 21.5 deg, read the Bench panel.
- Proposed: a second row when the two differ.

## US-271: A sweep plays slower than its Hz and nothing says so
- Status: fixed in cb69b61a
- Kind: usability, medium
- Area: ui/optimise.js:717 (`dt` is capped at 0.1 s a frame)
- Found: visits J4E, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: J4E's 35 parts, two sweeps at 0.5 Hz. On my run (load 11 on 4 cores) troughs of the wavelength came 3.7 s apart, not 2 s. A frame that takes more than 0.1 s slows the clock in proportion. J4E estimated 10-20 s a cycle.
- Expected: the achieved rate beside Play when it falls behind.
- Reproduce: a large bench, play a sweep, time a cycle.
- Proposed: show "running at x Hz" when the cap bites. Not measured: the 4 s for the Sweeps menu in 3D (no graphics card here).

## US-272: A new part lands on top of the last one
- Status: fixed in 5d0b6f57; clear of the beam too in 1a86c35e
- Kind: usability, low
- Area: ui/actions.js:49-51 (view centre plus (n % 5) x 4 mm, with no look at what is there)
- Found: visits J4E, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: two 25.4 mm cubes added from the rail overlap. On my run at 1280x720 they stand at (-21, 7) and (-42, 3); on J4E's at (-43, 3) and (-39, -1), where the bench began "Computing the cavity's steady state" and beam segments went from 12 to 88. No warning.
- Expected: the nearest clear spot.
- Reproduce: empty bench, add two beam splitters from the rail without moving either.
- Proposed: step the new part out until its outline is clear.
- Seen again: 23 Dec 2026, B3D, A6S, on the build before its fix: a new part lands across the beam (a screen cutting off the bench, a cube inside the lens), a polariser 8 mm off the beam so that only part of it is polarised.

## US-273: "Or a set" adds to the wavelength, and Power does not say it is the total
- Status: fixed in b8aed4b6
- Kind: usability, low
- Area: ui/parts/source.js:67
- Found: visits J4E, 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: Visible (3) keeps 633 and adds 450, 550, 650. The screen behind reads 0.4585 mW against 0.4589 mW for a single line, so the 1 mW is shared among four. Nothing on the panel says so.
- Expected: "Power (all lines)", and the set named as added ones.
- Reproduce: a source, Or a set > Visible (3).
- Proposed: the label and a title on the row.

## US-274: The account note opens over the part just added
- Status: fixed in f8445a8c and e62dbf3d: a quiet moment, not over a selected part, after ten edits or five minutes, small in the corner
- Kind: usability, low
- Area: io/nudges.js
- Found: visits J4E (screen 015), 23 Dec 2026, on the build at 437da450; reproduced by a checker
- What happens: "Save this bench as a file? Free account" sits over the middle of the bench, where new parts land, on the second part added.
- Expected: -
- Reproduce: signed out, new bench, add two parts.
- Proposed: owner's choice of where it sits.
- Seen again: 23 Dec 2026, A4N, A6S, B3D, B4E: it also opens in the middle of a drag or a measurement, over the parts in use.

## US-275: A lasing cavity's finesse, linewidth, round-trip power, build-up and mode losses are those of an internal clamp
- Status: fixed in d5cacdd4
- Kind: bug, high (wrong numbers)
- Area: jek/tools/jekray/src/engines/cavity.js:1024-1025 (the tracer's gain is solved for a round trip of 0.995); cavity.js:465-467 (`rho` is then the pilot's loss with that gain in it); ui/panel-cavity.js:108-113 and the circulating, build-up and mode rows below; ui/readouts.js:356 (`gainAt`, clamped)
- Found: visits D12E 3, 4, 5, 6, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: HR (R 200), gain 1.2 a pass, flat 90% output mirror, 1064 nm seed. The card reads finesse 1253, linewidth 1.359 MHz, "Round-trip power kept 99.500%", build-up 15960x. With the gain part set to 1.0: 59.63, 90.000%, 37.97x. 99.500% is the clamp itself, and pi sqrt(r)/(1-r) with r = sqrt(0.995) is 1253. "Circulating (x the source)" reads 905.8 (0.9 W from 1 mW) beside "2.489 W circulating"; the mode list says "Loses 0.2757% a round trip". After Settings > Light > Rays the same rows read 1.414, 26.9x and 9.001%, and go back in Gaussian beams or the field. The part's Readout says "x1.051 a pass" (sqrt(0.995/0.9) = 1.0515) beside the card's "Saturated gain x1.054".
- Expected: by the docs the passive readouts "stay those of the light sent in": 90%, r = sqrt(0.9), finesse 59.6, linewidth 1.703 GHz / 59.6 = 28.6 MHz. Steady saturated gain 1/sqrt(0.9) = 1.0541 in both places. The same figures in every light model.
- Reproduce: two mirrors, a gain medium between, a Gaussian source aimed along them; Cavity tab. (triage/c5/d12-cav.png; d12c.js for the light models)
- Proposed: take the passive rows from c.lase's passive loss, and do not show the field solve of the clamped bench as the laser's circulating light; show the unclamped saturated gain on the part.

## US-276: A laser cavity's output cannot be scanned, and "Power received" on its output mirror is flat while it lases
- Status: fixed in a914ad1f (new measures in mW; the old percentage says it is of its sources)
- Kind: bug, high (the scan gives a curve that means nothing for the question; the tester built a detector arm instead)
- Area: jek/tools/jekray/src/engines/screen-stats.js:314 (`powerPct` divides by what the arriving sources send, the laser's own circulating source among them); ui/optimise.js metrics (no cavity output or circulating power)
- Found: visits D12E 7, 8, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: "Power received" on the output mirror: gain 1.0: 99%; 1.04: 263%; 1.053: 429%; 1.06: 114%; 1.2: 111%; 1.3: 111%. The output goes 0, 0, 0, 10.7, 248.9, 402.6 mW. Above threshold the denominator is the light leaving the mirror inwards, so the figure is 1/R = 1.111 whatever the power.
- Expected: output power and circulating power as measures, in watts; a mirror's "Power received" in mW or of the pump-independent sources.
- Reproduce: the bench above; Sweeps > Scan, gain 1.0 to 1.3, Measured on the output mirror, Power received.
- Proposed: add the cavity's output and circulating power to the scan's measures; leave the laser's own source out of that percentage, or give mW.

## US-277: The Scan and Sweeps of a locked bench leave the servo out, and the detector shows open and locked voltages together
- Status: fixed in aa73ea10
- Kind: bug, high (wrong number, nothing says so)
- Area: jek/tools/jekray/src/ui/optimise.js `scanGen` (steps the bench with drives at rest); ui/readouts.js detector rows (open bench) beside ui/elec.js "Out port" (the loop's)
- Found: visits D16E 3, 5, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: Michelson, mirror on a piezo, servo holding the detector at 1.26 V. Scan of the other mirror's y over 25 to 25.0001 mm: 3.278, 3.080, 2.535, 1.773, 0.979 V on my bench (D16E: 2.517 to 0.383 V). The piezo's range (+-200 nm) covers the 100 nm, so the lock would hold 1.26 V. "Measured on" does not list the servo. The detector's panel reads "Output 2.517 V" and, lower, "Out port ... DC 1.26 V" (D16E's screen 078), and its line under the name is the first.
- Expected: the scan solves the loop at each step, or says "with the servo's drives at rest"; the panel says which figure is locked.
- Reproduce: triage/c5/d16b.js; or source, cube, two mirrors (one "On a piezo"), photodetector, servo and DC source; scan the free mirror.
- Proposed: a line in the scan's caption and on the detector at once; solving the loop per step, and offering the servo's output and error as measures, is the owner's choice.

## US-278: Playing a sweep on a servo bench blanks the servo's readout
- Status: fixed in 0beb4915
- Kind: usability, medium (the lock cannot be watched following; the tester typed the end position instead)
- Area: likely ui/elec.js (the loop is asked again for each frame) with engines/loop.js
- Found: visits D16E 6, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: 0.5 Hz sweep of the free mirror, sampled once a second for 16 s: the readout is dashes in 14 samples, "Working out the loop..." on the panel.
- Expected: the last solved values, or the loop solved for the sweep's steps.
- Reproduce: as above, open the servo, press play.
- Proposed: keep the last answer on show while the next is worked out, or solve it per step as the other sweep work is.

## US-279: A loop that has not settled in "Loop solved for" is reported with no word
- Status: fixed in 790233f7
- Kind: usability, medium
- Area: engines/loop.js (the end-of-run figures); ui/elec.js servo readout
- Found: visits D16E 5, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: at the default 10 ms: "Error at the end 44.73 mV, Output at the end 4.476 V", margins given, no note. At 50 ms: error about 0, output 4.548 V (D16E: 43.39 mV, then nV).
- Expected: with an integrator the error goes to zero; a note that the output is still moving at the end of the run.
- Reproduce: the bench above with the servo as added.
- Proposed: compare the last tenth with the one before and say "not yet settled: raise Loop solved for", or lengthen the run by itself.

## US-280: In Rays a loop that is not solved says its signals are "clipped"
- Status: fixed in e2ef189b
- Kind: bug, medium
- Area: engines/elec.js:967-1012, 1884 ("clipped upstream" for every refused signal)
- Found: visits D16E 4, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: the right reason ("rays carry no phase to it") is given in a note, beside "Clipped past what can be followed (its loop is not solved)" and, on D16E's screen, "A drive on the bench (Mirror 1) is clipped upstream". Nothing is clipped.
- Expected: "Not worked out: the loop is not solved".
- Reproduce: the bench above, Settings > Light > Rays, open the servo.
- Proposed: word the refusal from S.refused; keep "clipped" for clipping.

## US-281: A piezo mirror's and a steering mirror's gain have no unit on the panel
- Status: fixed in 1eb041e1
- Kind: bug, low
- Area: ui/panel.js:384 (`UNIT_IN_LABEL` takes no unit with spaces after "per"); ui/elec.js:535, 541 ("Piezo (nm per V)", "Turn (° per V)")
- Found: visits D16E 2, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: the row reads "Piezo 20" with a blank unit column; the unit is in the hover text.
- Expected: unit "nm/V".
- Reproduce: tick "On a piezo" on a mirror.
- Proposed: label them "(nm/V)" and "(°/V)".

## US-282: A circuit block added beside a small interferometer covers the optics
- Status: fixed in 1a86c35e: it lands clear of the optics, the view widened to show it. The size a block is drawn at is the owner’s choice, left as it was
- Kind: usability, low
- Area: the circuit parts' drawn size (by design in mm); family of US-237
- Found: visits D16E 1, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: the servo and DC source are drawn several times the size of the cube and mirrors (25 mm spacing) and lie over them; the tester zoomed out and moved them.
- Expected: a new block in clear space.
- Reproduce: the D16E bench, add a Servo.
- Proposed: place a new block clear of the parts' outlines (with US-272). Its size is the owner's choice.

## US-283: The Trap tab's intensity "where it sits" is that 84 m down the beam
- Status: fixed in 0085f961
- Kind: bug, high (wrong number, 51 times low)
- Area: engines/diffraction.js:391-436 (E2 is taken where the search ended), engines/screen-stats.js:327-340, ui/panels.js:177
- Found: visits D18E 4, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: 1 mW, 1064 nm, w0 2 mm, 200 nm silica at x = -25, diffracted field. Trap: "0.0003107 W/cm2 where it sits", "0.00228 pW scattered", force 7.61e-9 fN, with "the light pulls the particle away along the beam (83.67 m past the part)". Scattering tab: 0.01592 W/cm2 and 117 fW.
- Expected: 2P/(pi w^2) = 2 x 1 mW/(pi 4 mm^2) = 0.01592 W/cm2; 116.9 fW. The Rayleigh range is 11.8 m, and 1 + (83.7/11.8)^2 = 51: the shown figure is the beam at 83.7 m. Force n sigma I/c = 732 nm^2 x 159 W/m^2 / c = 3.9e-7 fN.
- Reproduce: source, particle, diffracted field, Particle > Trap.
- Proposed: when there is no trap (away, or none stable), read intensity, scattering and force at the particle.

## US-284: A particle's diameter cannot be swept, and its scattered power cannot be scanned
- Status: fixed in 90b01ce6
- Kind: usability, medium (the task's scan was given up after about ten actions)
- Area: ui/parts/particle.js:66 (a `numInput` built by hand, so no sweep button); ui/optimise.js `measurable` (no particle)
- Found: visits D18E 3, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: Density and Temperature have the sweep button, Diameter has none; Sweeps > Scan has an empty Setting list and says to press the button beside a setting.
- Expected: Diameter swept (d^6 is the thing to plot), scattered power as a measure.
- Reproduce: a bench with a particle; Sweeps > Scan.
- Proposed: build the row with `param` on a diameter, add the particle to the measures.

## US-285: A laser cavity with no seed source shows nothing and does not say it needs one
- Status: fixed in c3b5fa27
- Kind: usability, medium (where the tester went wrong first)
- Area: ui/readouts.js (the "No light" line); ui/readouts.js:356 (gain rows at `benchNms`, 633 nm with no source)
- Found: visits D12E 1, 2, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: HR, gain medium, output mirror: "No light: there is no source on the bench"; no Cavity tab. The gain's Readout says "633 nm x1 a pass" for a 1064 nm line.
- Expected: "A weak seed source aimed along the cavity lets it be found" (the gain docs say so), and the gain at the line centre.
- Reproduce: those three parts.
- Proposed: add the sentence when a gain medium is on the bench; with no source read the gain at its centre.

## US-286: "Best output coupler R 100% gives 350.1 mW"
- Status: fixed in 7a91758f
- Kind: usability, low
- Area: ui/panel-cavity.js:77 (toPrecision(3) of 99.999%); engines/cavity.js:1030-1041
- Found: visits D12E 3, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: with no loss but the coupler the best is the limit T -> 0: the grid's end, printed as R 100%. The 350.1 mW is right (Psat ln g0 = 1.920 W x 0.1823 = 0.3501 W), but R = 100% gives no output.
- Expected: "as little transmission as you can: up to 350 mW".
- Reproduce: 
- Proposed: say so when the best is at the grid's end.

## US-287: Each value of a scan of a laser cavity takes several seconds
- Status: fixed in 5be43352
- Kind: usability, medium
- Area: the laser's solve per step (engines/cavity.js, 12,257 beam segments on this bench)
- Found: visits D12E 7 (31 to 41 steps, several minutes each; told "about 6 min 20 s"), 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: on my run each new gain took 6.0 to 8.1 s to load and solve, on a loaded machine.
- Expected: seconds for the scan: the steady state is Rigrod's equation.
- Reproduce: scan the gain of the bench above.
- Proposed: scan the cavity's output from `laserState` without tracing the light round at each step.

## US-288: The command search does not know everyday words or the parts on the bench
- Status: fixed in cd8d2712
- Kind: usability, medium
- Area: ui/commands.js
- Found: visits A6S 1-10, 15-17, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: "Nothing matches" for 532, hide names, labels, measure distance, second screen, waves, animate. "2D" finds only a Lamp. "fold mirror" (a part on the bench) offers only Add Mirror; "screen" and "power" only parts to add. "turn" does not find Rotate 90°. "rotate" with nothing selected shows it greyed with no reason. ("history" now finds History of this bench.)
- Expected: parts on the bench listed to select; synonyms for the common verbs.
- Reproduce: Ctrl+K and type those.
- Proposed: add the bench's parts as results, keywords on commands, a reason on greyed rows. A "2D view" entry beside "3D view".

## US-289: The command search shows the Theme entries under "› Theme"
- Status: fixed in e4bacc40, as View › Display › Theme, where it is in the menus
- Kind: bug, low
- Area: ui/commands.js:67 (a path whose first part is empty)
- Found: visits A6S 12, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: "dark" gives "› Theme | Dark".
- Expected: "Settings › Theme".
- Reproduce: Ctrl+K, dark.
- Proposed: drop empty parts of the path, or name the menu.

## US-290: The turned lens's sketch still has the light arriving at its flat face
- Status: fixed in f117ad93
- Kind: bug, low
- Area: ui/parts/lens.js, the sketch (its arrow is fixed left to right, meeting surface 1 first)
- Found: visits A4N 6, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: "Flat side first" set to 180°: on the bench the light meets the curved face; the sketch still shows "R1 flat" on the left with the arrow arriving at it.
- Expected: the arrow from the side the light comes, or no arrow.
- Reproduce: Examples > Plano-convex, lens B Angle 180. (triage/c5/a4-lens.png)
- Proposed: point the arrow by the lens's angle against the light, or label it "face 1 first".

## US-291: The double-slit example promises a fringe spacing and gives none
- Status: fixed in 9710a0d7
- Kind: usability, medium (about fifteen actions)
- Area: demos/youngs-double-slit.jekray; ui/news.js:46 ("the fringe spacing you expect")
- Found: visits A4N 4, 5, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: the bench shows no fringes; they are under Screen > Diffraction, which gives "Width at half maximum 630.2 um" and no spacing or expected figure.
- Expected: the example opens on the fringes and states lambda L/d = 633 nm x 1 m / 0.5 mm = 1.266 mm (the half width 633 um agrees with what is shown).
- Reproduce: 
- Proposed: a note on the bench and the Diffraction tab open; or change the card. Owner's choice.

## US-292: A screen the light misses says it is read from the Gaussian beams
- Status: fixed in 98eea0cd
- Kind: bug, low
- Area: engines/screen-stats.js `screenReadFrom` (no stats: falls to the light model)
- Found: visits A4N 2, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: Dispersing prism (white light, read from the rays). Glass to N-BK7: "Read from: the Gaussian beams, Beams arriving 0", with no Gaussian beam on the bench.
- Expected: "No light reaches it".
- Reproduce: as above.
- Proposed: say that nothing arrives and leave the model out.

## US-293: A locked part moves when its position is typed
- Status: fixed in 57378d26
- Kind: usability, medium
- Area: ui/panel.js (no test of `el.locked`); ui/actions.js:69, 209 refuse the drag, arrows and R
- Found: visits B3D 4, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: Screen 1 "Lock in place", X typed 10: it moves from 44 to 10, still locked, no message; its panel says nothing about the lock.
- Expected: refused with the same words as the arrows, or the Position rows greyed with the reason.
- Reproduce: lock a part, type X.
- Proposed: grey Position when locked. Whether lock covers typing is the owner's choice.

## US-294: F does nothing in 2D
- Status: fixed in 72dfd08f
- Kind: usability, low
- Area: ui/view3d.js:4163 (F handled in 3D only)
- Found: visits B4E 2, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: the view does not move. The shortcuts list gives "F, Z: fit" under 3D only; in 2D Fit is the toolbar icon.
- Expected: (usability) F fits in both.
- Reproduce: 
- Proposed: bind F to fitView in 2D and list it.

## US-295: The ruler gives the optical path only on the beam's centre line
- Status: fixed in 17ace683, in the shortcuts’ words: the ruler itself is as it was
- Kind: usability, low
- Area: the ruler's snap to the beam (ui/actions.js drawMeasures)
- Found: visits B4E 4, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: along the HeNe beam on the axis the label has the optical path; 2 and 4 mm off it, inside the drawn beam, only the length. The list says "On a beam: the ruler gives the optical path too".
- Expected: anywhere inside the drawn beam, or "on its centre line".
- Reproduce: 
- Proposed: word the list, or snap across the drawn width.

## US-296: The ruler's figures are faint on the light theme
- Status: fixed in c2f25841
- Kind: usability, low
- Area: ui/actions.js drawMeasures colours
- Found: visits A6S 13, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: pale yellow line, olive text on cream (triage/c5/a6-light.png).
- Expected: a darker colour on the light theme.
- Reproduce: 
- Proposed: a theme colour for measurements.

## US-297: The photodetector's Signal tab prints 0 mW in Rays where nothing is read
- Status: fixed in 8e3708f0
- Kind: bug, low (the line under the name now says "Not read in Rays")
- Area: ui/plots.js or the Signal tab's DC row (`pdSignal` has `refused`)
- Found: visits D9E 4, 23 Dec 2026, on the build at 8a1019f6; reproduced by a checker
- What happens: two orders recombined on the detector, Rays: a flat spectrum and "DC 0 mW, 0 V".
- Expected: "DC: not read in Rays".
- Reproduce: any two-path detector in Rays, Signal tab. (triage/c5/d9-rays.png)
- Proposed: use S.refused for the DC row and leave the plot out.

## US-298: Undo in a tab that took up a newer cloud version puts the old bench back and saves it over the other tab's change, unasked
- Status: fixed in c3e7b891 (Undo stops at the take-up)
- Kind: bug, medium (the replaced version is kept, so nothing is lost for good)
- Area: jek/tools/jekray/src/io/open.js:219 (following adds an Undo step), ui/tabs.js:230 ("change to another bench"), ui/tabs.js goBack, io/cloud-save.js backTo (sets keepFirst) and push
- What happens (t1.js): tab B moves the lens to -10 and saves (version 2). Tab A follows: "Opened the newer version of ...". Step by step: (1) A's Edit menu reads "Undo change to another bench", though it is the same bench. (2) One Ctrl+Z puts the lens back to 0. No message, and no dot on Save; File says "Saving to the cloud shortly"; the cloud still holds -10. (3) About 30 s later A saves without asking: it first puts version 2 back up as version 3, labelled "From another tab or device" (lens -10), then saves its own as version 4 (lens 0). (4) Tab B follows: "Opened the newer version", lens 0.
- Found: visits H6D 3, 23 Dec 2026, on the build at b00f754e; reproduced by a checker
- What happens: 
- Expected: a plain Undo does not revert work that was not done in this tab, or says so before it saves.
- Reproduce: one cloud bench in two tabs; change and save in B; in A press Ctrl+Z once; wait 30 s.
- Proposed: do not give a follow an Undo step (the earlier bench is already kept in Earlier versions), or ask when Undo reaches it. If the step stays, name it "Undo the newer version from another tab" and toast that the replaced one is in the history. The owner may want to decide which; the code does this on purpose (keepFirst).

## US-299: A newer version taken up while a box is selected closes the panel, and what is then typed goes nowhere; typed mid-way, Enter discards it
- Status: fixed in c3e7b891
- Kind: bug, medium
- Area: io/cloud-save.js follow (nothingNew looks only at the bench) and leaseRenew; io/open.js:228 selectOne(null); io/cloud.js cloudConflict (Open the newer one has the focus)
- What happens (t3.js, t2.js): (a) A's lens X box picked (triple click), B saves: A follows, the panel closes; "-8" Enter typed afterwards changes nothing (lens stays 0). (b) The box applies as one types, so after "-8" A counts as changed; B's save then raises "Saved somewhere else" in the middle of typing, and the Enter meant for the box presses the focused "Open the newer one": the typed -8 is dropped (kept only in Earlier versions, "Before opening the cloud's newer version").
- Found: visits H6D 5, 23 Dec 2026, on the build at b00f754e; reproduced by a checker
- What happens: 
- Expected: following waits while a box is being edited, and keeps the selection and panel; the question does not take an Enter meant for something else.
- Reproduce: as above, two tabs.
- Proposed: in follow, hold while an input has focus, and re-select afterwards; open the dialog with no button focused.

## US-300: A bench saved with a panel open comes back shifted by half the panel's width, and the shift adds up
- Status: fixed in 64a20288
- Kind: bug, medium (parts end up off the window)
- Area: the view's cx is stored as it stands with the narrowed bench (ui/render.js besidePanel and the resize; ui/sweeps.js benchToSave), and loadProject restores it on the full width
- What happens (t25.js, no cloud and one tab): 1280 wide, opening bench. Click the laser, type a value, reload: the laser moves from x 547 to 712 px. Again: 877, then 1042; by the third the screen is at x 1601, off the window. cx goes -20.8, -45.9, -71, -96.1. The same stored view travels to another tab on a follow (H6D's "about 165 px") and is restored with an earlier version (H2D's screen off the right edge).
- Found: visits H6D 2, 4, 5; H2D 3, 23 Dec 2026, on the build at b00f754e; reproduced by a checker
- What happens: 
- Expected: the bench comes back where it was.
- Reproduce: click a part, change a value with the panel open, reload.
- Proposed: store the view as it would be with the panel shut (or store the left edge and the width). Also, on a follow, keep this tab's own views and tab rather than the sender's.

## US-301: "Open that version" after "Save mine over it" leaves a bench of the same name that no longer saves to the cloud
- Status: fixed in 359d1e20
- Kind: usability, medium
- Area: io/cloud.js cloudOpen (`if (version) cloudLink(null)`)
- What happens (t4.js): after Save mine over it, "Open that version": title still "Two tab test", the link is gone, the only word is a 2.5 s toast 'Opened "Two tab test", version 5 from the cloud'. Later edits stay in the browser; Fork and History are greyed "Not in the cloud"; Save to cloud offers the same name, so a second bench of that name.
- Found: visits H6D 10, 23 Dec 2026, on the build at b00f754e; reproduced by a checker
- What happens: 
- Expected: the screen says it is a copy.
- Reproduce: make a clash, Save mine over it, Open that version.
- Proposed: name it "Two tab test (version 5)", and keep a line saying it is not in the cloud. Ctrl+Z does get the linked bench back.

## US-302: The Save button keeps its blue dot after "Keep mine as a copy" (and after a first Save to cloud), and the copy has no picture
- Status: fixed in 359d1e20
- Kind: bug, low
- Area: io/cloud.js ccCopy and newCloudBench: neither calls markUnsaved(false); ccCopy does not call cloudThumb
- Found: visits H6D 9, 23 Dec 2026, on the build at b00f754e; reproduced by a checker
- What happens: "Kept yours as ... (my copy)", File says "Saved to the cloud", dot still there after 36 s; the copy's tile has no thumbnail. A first Save to cloud made after an edit leaves the dot on too (t2.js) until a later autosave.
- Expected: no dot once it is in the cloud; a picture.
- Reproduce: clash, Keep mine as a copy.
- Proposed: markUnsaved(false) and cloudThumb(cloud, true) on those paths (Fork looks the same by code).

## US-303: "Merge the two..." is in one clash dialog and missing from the next, with no word why
- Status: fixed in 359d1e20
- Kind: usability, low
- Area: io/cloud.js cloudConflict (the button shows only if the version this copy came from is in the history)
- Found: visits H6D 7, 23 Dec 2026, on the build at b00f754e; reproduced by a checker
- What happens: base version 1: four buttons. Base an autosaved version 2, which the history does not hold: three (t4.js). H6D's page log has the 404 on versions/14.
- Expected: the choice always there, or a line saying why not.
- Reproduce: let both tabs follow an autosave, then change both.
- Proposed: keep the base's text with the link (or have the API keep it), or say "Merge is not possible: the version you started from was not kept".

## US-304: In a narrow window, File's rows move 94 px when the pointer passes "Open recent"
- Status: fixed in 89421dbc
- Kind: usability, low
- Area: jek/tools/jekray/style.css, the in-place submenu rule up to 760 px (from the US-183 fix, 63ffcaba)
- What happens (t23.js, 680 px wide): pointing at Open recent unfolds it inside the menu; Save to cloud moves from y 215 to 309. H6D clicked Earlier versions meaning Save to cloud.
- Found: visits H6D 6, 8, 23 Dec 2026, on the build at b00f754e; reproduced by a checker
- What happens: 
- Expected: rows stay put under a moving pointer.
- Reproduce: under 760 px, File, move down across Open recent.
- Proposed: where submenus open in place, open on click, not on hover.

## US-305: In Gaussian beams a wide beam goes straight through a prism (adds much to US-198, which should be high)
- Status: fixed in fba09109, 23 Dec 2026: a part of several faces is met as one part, each face taking the light that lands on it, and only what passes its whole outline goes on; a branch keeps the shadow of each cut. Straight on at 71 degrees: none, as Rays
- Kind: bug, high (default light model; the bench and every screen and detector behind are wrong)
- Area: engines/trace.js "the beam overlaps an element its reference ray misses" (near/nearShare, about line 1850-1970) and the split at a face's rim (about line 1990): each prism face is treated as a whole part
- What happens (t13, t15, t19): 4 mm beam (w 2 mm), equilateral N-BK7 prism of side 20 on the beam, screen straight ahead. Angle 71, prism Y 0: Rays "No light reaches it", Gaussian beams 98.66% of the light. Angle 71, Y 4: 96.6%. Angle 60, Y -2, 0, 2: Gaussian 97.84%, 51%, 97.84%; Rays none. Angle 30, Y -4: 91.8% straight on in Gaussian (not comparable there, Rays also reaches that screen). The cause at angle 71 Y 0: the reference ray's line crosses the lower face carried on (x -73.7, in empty space) before it meets the front face; 1.4% of the beam's tail lands on that face, the beam splits there, and the other 98.6% skips the whole prism.
- Found: visits A1N 4 (and likely 3's odd picture), 23 Dec 2026, on the build at b00f754e; reproduced by a checker
- What happens: 
- Expected: as Rays: all of it refracted.
- Reproduce: a source of width 4 at Y 0, a prism at Y 0 turned 71 degrees 40 mm along; Screen straight ahead.
- Proposed: do not take the "near" face when the ray does hit another face of the same part, and judge a rim split against the part's outline, not one face's. I tried only the first on a copy of the page (patched.html): Y 0 falls from 98.7% to 2.8% and Y 4 from 96.6% to 3.8%, but Y 2 stays at 65%, so the second is needed too.

## US-306: A second iris on the same beam takes light again, and past a mirror a detector does too
- Status: fixed in 8ab4e8c3, 23 Dec 2026: a stop, a mask or a detector takes its share of the light that is left, the shadows of the cuts before it carried with the beam through mirrors, lenses and prisms. The second equal iris stops 0.0004%, B2S's detector reads 0.6585 mW. The shadow is carried without the spread the cut gives it, and the stop's readout says so
- Kind: bug, high (wrong power)
- Area: engines/trace.js (the stop's share is of the beam's whole Gaussian each time); engines/fibre-face.js (the shadow is not carried past a mirror)
- Found: visits B2S 4, 5, 23 Dec 2026, on the build at b00f754e; reproduced by a checker
- What happens: 1 mW, w 2 mm, 3 mm iris passes 1 - exp(-1.125) = 67.5%. Straight line, two 3 mm irises in a row: detector 0.67532 mW, the same as with one, but Stop 2 reads "Stops 21.94% of what its sources emit" where it stops nothing (so the figures add to more than the light). B2S's bench (mirror, iris, mirror, iris, 3.6 mm detector): Gaussian beams 0.4445 mW; diffracted field 0.6565 mW; true about 0.66. With one iris only, Gaussian 0.528, field 0.6565.
- Expected: the second iris stops about 0; the detector reads about 0.66.
- Reproduce: two equal irises on one beam, read the second; or iris, mirror, small detector.
- Proposed: carry the cut's shadow with the branch (through plane mirrors at least) and judge later apertures against it. Until then, say on those readouts that the figure is taken from the uncut Gaussian. The model is the owner's call.

## US-307: A sweep set ten times slower runs slower still on a slow machine, and the line under it gives a wrong reason (US-271's figure)
- Status: fixed in c6b25eca
- Kind: bug, medium
- Area: ui/optimise.js:727, `Math.min(0.1, (t - animLast) / 1000)`: any frame over 0.1 s slows the clock, however few steps are due
- What happens (t9.js, CPU slowed 20 times): 0.5 Hz runs at 0.063 Hz; 0.05 Hz runs at 0.02 Hz with 4.1 frames and 0.5 steps a second, when 0.05 Hz needs only 1.2 steps a second. It says "this computer takes longer to work out and draw a step than that allows". E1N had 0.012 for 0.05.
- Found: visits E1N 3, 23 Dec 2026, on the build at b00f754e; reproduced by a checker
- What happens: 
- Expected: 0.05 Hz when the machine can draw its steps.
- Reproduce: opening bench, sweep the lens's X at 0.05 Hz on a throttled processor.
- Proposed: cap the clock's jump by one step of the fastest sweep, not by 0.1 s; and do not trace again while the step has not changed.

## US-308: A prism with the beam on its point gives a focal length of micrometres
- Status: fixed in b53adc10, 23 Dec 2026: no focal figures where the three probes did not meet the same faces in the same order
- Kind: bug, medium
- Area: engines/trace.js firstOrder (about line 2885)
- Found: visits A1N 3, 23 Dec 2026, on the build at b00f754e; reproduced by a checker
- What happens: prism at angle 0 on the beam's axis, so the point is at Y 0: "System focal length -34.64 um", f/0.00866, NA 0.9999 with a 4 mm source; -3.464 um with 0.4 mm. The two probe rays leave by different faces. At Y 0.5 or -3 nothing is shown.
- Expected: no focal figures for flat faces.
- Reproduce: source at Y 0, equilateral prism at Y 0, angle 0.
- Proposed: give none when the three probes did not meet the same faces in the same order.

## US-309: "Power arriving" behind a 1 mm hole is 7.5% high at the default grid
- Status: fixed in 7cb5bf6b, 23 Dec 2026: the automatic soft edge of an even source took light at its rim, and with the power put back all over the middle was 7.5% bright. The edge now keeps the disc's power and amplitude: 5.736% on 256 points. Not a fault: the Strehl ratio of 0.98 is right by its definition (docs, Diffraction); a lens a little stronger images an iris 50 mm before it smaller and lights that screen's middle 2% more
- Kind: bug, medium
- Area: likely engines/field*.js, the stop's mask on the source's grid
- What happens (t21.js): even 4 mm source, 1 mm iris, uncoated lens: true 0.9179 / 16 = 5.737%. Grid 256 (default) 6.169%, 512 5.946%, 1024 5.842%. The line above it, from 91 rays, says 7.061% (US-230). Strehl reads 0.9807 at every grid where f/200 at focus should give about 1; I did not find why.
- Found: visits C6S 5, 23 Dec 2026, on the build at b00f754e; reproduced by a checker
- What happens: 
- Expected: within about 1%.
- Reproduce: C6S's bench, Screen, Diffraction tab.
- Proposed: size the grid to the clipped beam, or take the power from the mask's exact area as Gaussian beams do.

## US-310: The Bench panel's f/number ignores an iris
- Status: fixed in a114aeb7, 23 Dec 2026: the f/number and NA are of the light the tightest opening on the way lets through (stops, rims and mirrors, wherever they stand)
- Kind: bug, low
- Area: engines/trace.js:2911, fnum = |efl| / source width
- Found: visits C6S 6, 23 Dec 2026, on the build at b00f754e; reproduced by a checker
- What happens: 4 mm source, 1 mm iris, f 200: Bench panel "Working f/number f/50, NA 0.01"; the screen's Diffraction tab "0.0025 (f/200)".
- Expected: f/200, or a name that says it is of the source's width.
- Reproduce: as above.
- Proposed: take the width from the tightest opening on the way, as the field does.

## US-311: The default Gaussian figures give no word that a lens's aberration is left out
- Status: fixed in 7cbeb3c3, 23 Dec 2026: where aberration changes w by a tenth or more the screen's Readout has a row "w with Lens 1's aberration" (about 8 um on C1N's bench, 7.845 in the field) and a line under it; the wording can be changed by the owner
- Kind: usability, medium
- Area: the screen's Readout (ui/readouts.js)
- Found: visits B1N 6, C1N 6-9, 23 Dec 2026, on the build at b00f754e; reproduced by a checker
- What happens: f 50.6 lens, 4 mm beam: Gaussian best focus at X 1.19 (w 5.097 um); there the field has w 7.845 um and Strehl 0.54; its best is near 1.04 (0.82). Both testers focused with the default figure first.
- Expected: the screen says the figure ignores aberration when the field or rays differ much.
- Reproduce: C1N's bench.
- Proposed: a line under the Readout; the wording is the owner's.

## US-312: The "Power of each ray" plot shows one number on its axis, in another unit from its caption
- Status: fixed in c17231ea
- Kind: bug, low
- Area: ui/plots.js (screen's Rays tab)
- Found: visits C1N 3, 23 Dec 2026, on the build at b00f754e; reproduced by a checker
- What happens: at the focus, the across axis reads only "0", unit um, caption "power per ray against position (mm), 182 rays"; no unit on the power. (182 rays against 91 in the Bench panel: the two polarisation halves.)
- Expected: numbered ticks, one unit.
- Reproduce: C1N's bench in Rays, Screen, Rays tab.
- Proposed: ticks at the ends at least; the axis's unit in the caption; "(mW)" on the power.

## US-313: Smaller things from one tester each
- Status: fixed in c17231ea (the dashed line) and 359d1e20 (the picture, Earlier versions). The wheel over the map still zooms it
- Kind: usability, low
- Area: 
- Found: visits C6S 3, 4; H2D 4; H3S 4, 23 Dec 2026, on the build at b00f754e; reproduced by a checker
- What happens: the wheel over the diffraction map zooms it and the panel does not scroll (C6S 3, confirmed). The radial profile's dashed line has no label (C6S 4, by eye; hover not tested). Earlier versions sits under Open recent below "Nothing opened yet", beside a "History of this bench" marked Free account (H2D 4). The JEKsuite picture of an autosaved bench lags: a thumbnail is sent at most every 2 minutes (io/cloud.js cloudThumb), so "Version 3, changed just now" shows the older lens place (H3S 4, by code and the request log; not US-208).
- Expected: 
- Reproduce: 
- Proposed: label the line; put "Earlier versions" directly in File; send the picture as the page is hidden.
