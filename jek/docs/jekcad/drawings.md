---
layout: docs
docs: jekcad
title: Drawings
permalink: /jek/docs/jekcad/drawings/
description: "A Drawing tab in JEKcad: views of a Part Studio or an Assembly on a sheet with hidden lines removed, dimensions that follow the model, a title block, and PDF export."
---

<p class="dx-lead">A Drawing is a tab that shows a Part Studio's parts, or an Assembly, as views on a sheet of paper, with dimensions and a title block.</p>

## Making a drawing

Open the Part Studio or the Assembly to draw, click **+** at the end of the tabs and choose **New Drawing**. The drawing starts with a front, a top, a right and an isometric view on an A4 sheet, at the largest usual scale that fits with room for dimensions.

The views are third angle: the top view sits above the front view and the right view beside it. Hidden lines are taken out. Tick **Show hidden lines, dashed** to draw them. In a new drawing a hidden line that lies under a line you can see is left out.

The panel on the left sets what the drawing is of, which part of a Part Studio it shows, the sheet (A4, A3 or A2), the scale, and which views are on it. Back, left and bottom views can be added there.

| To | Do this |
|---|---|
| Move a view | Drag it on the sheet. A top, side or section view stays in line with the view it is drawn from, and moves with it. |
| Put a view out of line | Hold Shift while you drag it. Drag it again without Shift and it goes back in line. |
| Move about the sheet | Right-drag or middle-drag to pan, and use the wheel to zoom. **F** fits the sheet; it stays fitted as the side panel goes and comes, until you pan or zoom. |
| Change the scale | Pick one in the panel. **To fit** chooses it for you. Changing the scale or the sheet lays the views out again. |

The views are laid out clear of the title block and the parts list. Tick **Bill of materials on this sheet** and they move up to make room, except a view you have put by hand. If the list then lies on that view, a message says so: drag the view clear.

An older drawing, made before views were kept in line, keeps the layout it had, and its views are dragged freely. A sheet added to it is laid out in the new way.

The tool in use is lit in the bar, and the line at the foot of the view says what to click next. Undo and Redo leave the zoom and the tool as they were.

## Sections and details

**Section** cuts a view along a line. Click in the front, top or right view (or any other square-on view) where the cut goes. While the tool is on, **Upright** and **Level** at the top left of the sheet choose which way the cut runs, and a line under the pointer shows it. Hold Shift for the other way. The cut holds to a hole's centre or a corner within a few pixels. The section view appears beside it, seen in the direction of the arrows, with the cut faces hatched. The parent view shows the cut line and its letters.

**Detail** draws part of a view larger. Click the middle of what to enlarge, then click again to set how far round it. The detail view is twice the view's scale to start with; change it in the panel's list of views. The parent view shows the detail's circle and letter.

Each section and detail is listed in the panel under Views. There a section can be flipped to look from the other side, a detail's scale changed, and either taken off the sheet. Taking a view off the sheet takes its sections, details and dimensions with it.

## Dimensions

**Overall sizes** gives the part's width, height and depth, each once on the sheet. A size that is there already is not added again.

**Dimension** (D) adds one by hand:

1. Click a corner of a view, or the centre of a hole.
2. Click a second corner or centre in the same view.
3. Click where the dimension goes. Above or below the two points it measures across. Beside them it measures up. Hold Shift to measure along the line between them.

A centre is taken by its centre mark. Every round edge a view looks straight at has a centre to hold to, a fillet's too, though that one is not drawn: a corner, a round edge or a centre mark near it is taken before it. The point that a click would take lights up.

Click a circle's rim in a view that looks straight at it for its diameter, or an arc's for its radius. A tapped hole's rim gives its thread (M6×1). A click holds to what is drawn, so an arc is picked by the part of it on the sheet, and a corner goes before the arc that ends at it.

**Angle** takes two straight lines of a view, each ending at corners of the model or at corners a section's cut makes, or the sides of a cone or a cylinder (a countersink cut through, a bevelled post), then a click where the arc goes. It measures the angle between them and follows the model.

Drag a dimension to move it. Click it and press Delete to remove it. The panel lists every dimension with a bin beside it.

A dimension holds to the model's own corners, round edges and centres. Change the part in its Part Studio and the drawing's dimensions read the new sizes. A dimension whose corner or hole is no longer on the model is listed as lost. The diameter or radius of a hole made with Hole stays on that hole when the others in its sketch are moved or deleted; one from an older drawing is held by the hole's place in the list, so delete it and put it on again to have this.

In a section view, or a detail of one, a dimension also holds to the corners the cut makes: a counterbore's depth, the thickness of a wall, the distance from one hole's wall to the next. Such a corner is where the section's plane crosses an edge of the part, so it follows the part too. It is lost if the hole moves off the cut.

Some corners of a cut are refused, because after a change to the part there would be no telling which corner was meant. A click on one says so. They are:

- corners on a bevel or a round that runs round the edge of a hole made with Hole;
- corners on faces that a sweep, a loft or a draft makes, on several lone holes copied by one pattern, and on a countersink of 118°, the drill point's own angle;
- corners on a curve that the plane crosses more than twice.

A point that is only the end of an outline, such as the side of a cylinder, cannot be held to either.

Dimensions cannot be put on the isometric view.

With **Centre marks** ticked in the panel (as it is to start with), every hole and round edge seen end on gets a centre mark. In a new drawing round edges about one centre share a mark, as wide as the largest needs. A drawing saved before this came in keeps the marks and hidden lines it had. Threads are drawn as ISO 6410 shows them: a thin three-quarter circle seen down the thread, and thin lines along it from the side, dashed while they are hidden.

## Tolerances

Click a dimension in the panel's list (or on the sheet) and **The dimension chosen** appears under the list. Choose a tolerance:

| Tolerance | Reads |
|---|---|
| ± one value | 40 ±0.1 |
| + and − values | 40 +0.2 -0.05 |
| Limits | 40.2/39.95, worked out from the plus and minus values |
| Fit | Ø6 H7 |

**Before it** and **After it** add text, such as 4× before a hole's diameter. Each is taken up when you press Return or leave its box, and **Apply** does the same. A value typed while the tolerance says None makes it ±, or a fit. A thread's label (M6×1) takes no tolerance.

## Notes and balloons

**Note** puts text on the sheet. Click a corner or a round edge of a view first, then where the text goes, for a note on a leader that follows the model. Or click an empty place for a note with no leader. The text is typed in a box of its own: Return starts a new line, and Ctrl+Return or the button puts it on the sheet. Drag a note to move it, double-click it in the panel to change it, and select it and press Delete to take it off.

**Balloon** takes a corner or a round edge of a part in a view, the isometric one too, and puts a balloon with the part's item number in the bill of materials. The first balloon on a sheet shows the bill of materials above the title block; **Bill of materials on this sheet** in the panel takes it off or puts it back. Drag a balloon to move it.

## Sheets

A drawing can have up to 20 sheets. The **Sheet** list at the top of the panel moves between them. The buttons beside it add a sheet, rename this one and delete it. Delete is grey while there is only one. A new sheet has the front, top, right and isometric views on the same paper as the sheet open. Each sheet has its own paper, scale, views, dimensions, notes and balloons; the title block and what the drawing is of are shared.

## Title block

The title, drawn by, material, drawing number and a note are typed in the panel. The date, the scale and the sheet are filled in.

In a new drawing the material is the one set for the part in its Part Studio, shown grey in its box. Type another to use that instead. If the parts have different materials the box is empty.

## Export

**Export PDF** writes each sheet as a page at its true size, with lines as lines, so it prints to scale. **Export DXF** writes the sheets side by side for other CAD programs: AutoCAD R12, in millimetres, on layers for visible, thin, hidden and centre lines, dimensions and text. Circles and arcs are drawn within a hundredth of a millimetre of true on the sheet. The files are named by the title in the title block, or by the document and the drawing if it has none. Both need a free account, as every export does.

## What a drawing does not do yet

- There are no broken views, auxiliary views or section views along a line that bends.
- A dimension cannot be held to every corner a section's cut makes (see Dimensions).
- There are no ordinate dimensions or GD&T frames (a note can carry the text).
- The sketch's dimensions are not brought onto the sheet for you.
- There is no DWG export.
- Smooth edges, such as where a fillet meets a face, are not drawn.
