# JEKcad QA campaign: report, 24 Dec 2026

92 visits, 203 reports logged, 164 fixed, each with a test. The full JEKcad suite passes on the final code: 136 Node tests and 351 browser tests, none failing.

## Decisions for the owner

**Answered by the owner, 24 Dec 2026: yes to all but 5** (the view goes on turning freely, as Onshape does; no upright default and no
new choice in the View menu). Being built on `claude/qa-jekcad`.

1. **Let a click with Hole make the hole** (CB-145, 144). People press Hole, click the face, and are told to draw a sketch with a point first. Twelve different visits hit this, more than any other fault. A second hole also forgets the type and size, and three kinds of hole need three sketches.
   *Recommended:* Yes. A click puts a point on the face and JEKcad makes the sketch behind it, so it can still be dimensioned. Hole remembers the last type and size.
2. **Send new holes into the part** (CB-1). A hole from a point on the plane a block stands on drills away from the block, 1 mm deep, and is reported as fine.
   *Recommended:* Yes, for new holes only. Holes already saved stay exactly as they are.
3. **Choose a level, upright or straight dimension** (CB-146, 201, 17). The box opens on the slanted distance as soon as two points are clicked. Nothing on the screen gives the level or upright one, and a third click accepts the measured value.
   *Recommended:* Yes. Where the pointer goes decides which it is, and the box opens once the dimension is placed.
4. **Keep sizes when a sketch corner is rounded or cut** (CB-36, 175). A sketch fillet or chamfer drops the dimensions of the lines it touches. A chamfer asked for at 2 mm is then labelled 2.828, the length of its slope.
   *Recommended:* Yes. Keep the sizes to the corner that was there, and label a chamfer by what was typed. New corners only.
5. **Keep parts upright when the view is turned** (CB-14, 172). Dragging sideways rolls the part over instead of spinning it. It was built that way on purpose, to match Onshape, but at least five visits were thrown by it.
   *Recommended:* Make upright the default, and keep today's free turning as a choice in the View menu.
6. **Give sketches the usual mouse habits** (CB-38, 41, 97). Selecting a second thing needs Shift held. Deleting a line, a dimension or a constraint by mouse means going to the Edit menu. A box round line ends picks nothing.
   *Recommended:* Yes. A plain click adds to the selection, a right-click opens a menu with Delete, and a box takes the points inside it.
7. **Hold the toolbars still** (CB-23, 169, 6, 66). Picking the polygon tool adds a box to the bar. Finish drops to a second row and the drawing moves under the pointer. Text is hidden under the Point button, and the letters K, N and M mean nothing to newcomers.
   *Recommended:* Yes. Fix Finish and Cancel at the right, give tool options a place of their own, and give Text its own button.
8. **Make room on small screens** (CB-167, 132). At 1024 pixels wide a panel covers the part, and its OK button is cut off. The hint at the bottom can hide a dimension or the origin.
   *Recommended:* Yes. Keep OK always in sight, let panels be dragged, and let the hint be closed.
9. **Tidy a new drawing** (CB-7, 83, 84, 166, 79, 81). The parts list is laid over a view. “To fit” picks a scale far smaller than fits. The same width is given twice, labels touch the title block, and a dragged side view goes out of line.
   *Recommended:* Yes, for new drawings. Those already saved keep their layout.
10. **Change the second part's colour** (CB-200, 52). The second part is given the orange that also marks what is selected, so two parts look chosen.
   *Recommended:* Yes, in new documents only. Changing it everywhere would recolour saved parts that nobody coloured.
11. **Say what needs an account before the click** (CB-10). Signed out, the page says “Start with Sketch”, and Sketch then asks for an account. Nothing on the buttons says so, and there is no example to look at.
   *Recommended:* Put the Free account mark on those buttons and open an example part. What is free is yours to set.
12. **Name the document apart from its tabs** (CB-30, 81). The title stays “Part Studio 1” whichever tab is open, and files are saved and exported under that name. Six visits or more wondered which studio they were in.
   *Recommended:* Yes. Start as “Untitled”, and ask for a name at the first save.
13. **Turn the view back when a sketch is finished** (CB-3, 157). Finish leaves the view flat, so the first Extrude shows no depth. Cancel already puts the view back.
   *Recommended:* Yes, do the same for Finish.
14. **Start edge-to-edge mates the right way round** (CB-188). Two edges mated together turn the part over, into the other one, until Flip is pressed.
   *Recommended:* Yes, for new mates: start with whichever way turns the part least.
15. **Tie fewer things together unasked** (CB-43, 44). A click nearly level with a point far across the sketch is tied to it. A corner dropped on the origin is not.
   *Recommended:* Tie level and upright only to nearby points, and join a corner dropped on the origin.
16. **Show every size of a finished sketch** (CB-187). Sizes measured to the part's edges are left off the model on purpose. One person thought they had been lost.
   *Recommended:* Yes, show them.
17. **Start a section in the middle of the part** (CB-150). A section opens exactly on a face, so it cuts nothing.
   *Recommended:* Yes.
18. **Settle a few small things together** (CB-99, 74, 85, 93). A picked face is added to a part already chosen, so “Minimum distance 0 mm” leads. A section across the view needs Shift. Adding a sheet puts Delete where Rename was. A part's place is at the foot of a long panel. Newcomers were puzzled by “Blind”, “Suppress” and “Roll to here”.
   *Recommended:* Yes to all: the face replaces the part, the section gets an Across button, Delete keeps its own place, Place moves up the panel, and each of those words gets a plain explanation when pointed at.
19. **Pick the right pieces of nested outlines** (CB-163). Extruding three outlines, one inside another, leaves the ring out and makes two parts.
   *Recommended:* Ask which regions are meant when there are more than two.

## In shared code (left alone: the JEKray campaign is changing the same files)

- **Compare and Merge.** JEKsuite cannot yet compare JEKcad, JEKion or Box files, so it now says so instead of “No difference”. A real comparison needs shared code. It also misses the boxes in a JEKray bench. **Until this branch is live, avoid Merge for those files.**
- **Import.** It opens “My benches” first; five visits expected the computer's own file window. I would put “From this computer” first.
- **Share window and account window.** After Make a link, Delete lands under the pointer. The account window's words speak only of JEKray, and one hint is cut off.
- **JEKsuite.** “Sign in” is cut off at both sides at 1366 pixels wide.

## Known gaps

- A plate with 400 holes takes 2.8 s to rebuild, against a target of 2 s. It shows progress and can be stopped.
- `1,250` is still read as 1250 in a feature's panel. `12,5` is refused, with what to type instead.
- Older versions of JEKcad ignore the new optional fields in a file.
- Old sketches with loose edges are warned about, not mended, since mending would change their shape.
- In one rare sequence an earlier version opens without its unfinished sketch. Undo brings it back.
- An edge behind the cut face of a section may still be picked through it. I have not tried this.
- Saving a changed document to the cloud while another tab is open was only partly tested.
- Not covered, as agreed: phones, Firefox and Safari, 3D frame rates, payment, real sign-in and teams.
