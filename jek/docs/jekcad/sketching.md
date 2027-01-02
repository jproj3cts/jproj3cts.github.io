---
layout: docs
docs: jekcad
title: Sketching
permalink: /jek/docs/jekcad/sketching/
description: "JEKcad's sketcher: the drawing tools, constraints inferred and added, dimensions with units, expressions and variables, fully defined sketches, dragging, trim, fillet, offset, mirror and Use."
---

<p class="dx-lead">A sketch is a set of lines, arcs, circles and points on a plane, held by constraints and dimensions. Its closed regions are what extrudes, revolves, sweeps and lofts turn into solids.</p>

## Where a sketch goes

Click **Sketch**, then a plane or a flat face of a part. If a plane or flat face is already selected, the sketch goes on it straight away. Double-clicking a plane, in the view or in the feature list, starts a sketch on it too. Where a plane and a face lie over one another, a click on the face, or just beside its edge, takes the face; a click on the plane's name takes the plane. JEKcad says which one the sketch is on. On a face, the sketch's plane follows the face when the model changes. It looks out of the part, on a chamfer or a mirrored part too, so an extrude above 0 adds outwards and a hole goes in. A sketch made on a chamfer or a mirrored part before this keeps the way it had until you choose the face again. Round holes of that face that lie wholly inside what you draw are brought into the sketch when you finish it, so an extrude of the shape leaves them open; delete one from the sketch to cover it.

To sketch at a distance from a plane, first make a **Plane** feature offset from it.

## Drawing

The line of text at the foot of the view says what to click for the tool that is on. Line, rectangle, circle and arc each have several kinds. The button shows the kind last used, and the arrow beside it lists the others.

| Key | Tool | How |
|---|---|---|
| L | Line | Click each point. Lines chain end to end. Right-click, Esc or a double-click ends the chain, and clicking the chain's first point closes it. |
| | Centre line | A line drawn as construction: an axis to revolve about or to mirror in. Two clicks each; the tool stays in hand for the next. |
| | Midpoint line | Its middle, then one end. The middle is held where you clicked. |
| R | Corner rectangle | Two opposite corners. |
| | Aligned rectangle | One side (two clicks), then how far across. For a rectangle on a slope. |
| | Centre rectangle | The centre, then a corner. |
| C | Circle | The centre, then a point on it. |
| | 3-point circle | Three points on it. |
| | Ellipse | Its centre, the end of one half-width (which turns it), then a point for the other. Size it with dimensions from its centre to its two end points. |
| A | 3-point arc | Its two ends, then a point on it. |
| T | Tangent arc | Start at the end of a line or arc, then click where it ends. |
| | Centre-point arc | Its centre, where it starts, where it ends. It goes the short way round. An end held level with a point is where the arc's circle is level with it. |
| | Slot | The two centres, then its width. Drawn level or upright, it is held so. |
| G | Polygon | The centre, then a corner. The number of sides is at the right of the bar's second row, where each tool's own size is. |
| | Polygon by a side | The centre, then the middle of a side. |
| | Spline | Click the points it goes through. Right-click, Enter or a double-click ends it; clicking its first point closes it. |
| | Bézier curve | Click its start, the points that steer it, and its end; right-click or Enter ends it. |
| | Conic | Click its two ends, then the point that steers it. Double-click it to set rho: 0.5 is a parabola, less is part of an ellipse, more a hyperbola. |
| | Text | Click where the text starts, then type the words, pick a font, and set the height of a capital and an angle in the panel. Each letter is a region to extrude. Double-click the text to change it. The fonts are Source Sans 3 (semibold, regular, bold and italic), Liberation Serif and IBM Plex Mono. |
| P | Point | A click. Points mark holes. |
| Q | Construction | Turns the selected shapes into construction shapes, or back. With nothing selected, the next shapes drawn are construction. Construction shapes are dashed and make no regions. |

As you draw, JEKcad infers constraints and shows each one as a small mark by the pointer: **●** for coincident with a point, and for the others the picture on the constraint's button (the middle of a line, on a curve, horizontal, vertical). A tangent arc is held tangent where it starts.

The same inference reaches the model. Move the pointer within a few pixels of a corner or an edge of a part and the point snaps to it. It also snaps to the middle of a straight edge (**M**) and the centre of a round one (**◎**). Click, and the point is held there: the edge comes into the sketch as a fixed construction line, circle or arc, and the point is constrained to it. A corner comes in as a fixed point. When the model changes and that edge or corner moves, the sketch moves with it.

The point also locks to where two shapes cross (**✕**): two shapes of the sketch, a shape and an edge of the model, or two edges of the model. It is held on both, so it stays at the crossing when either moves.

A first point placed level with the origin, or straight above or below it, is held level or in line with it (**H** or **V** by the pointer). A line that ends on a point already there, upright or level but for a pixel or two, is made exactly so, by moving what is free to move. A polygon whose first corner is level with its centre is held that way up.

A line drawn to a circle or an arc, nearly touching it, ends where it touches and is held tangent (**T**). A point placed level with another point, or straight above or below one, is held so; a dashed line runs to the point it is level with. Only points near the pointer count (within 150 pixels on the screen), and the origin from anywhere. Hold **Shift** while you draw and nothing is inferred.

While you draw, the size of the shape shows by the pointer: a line's length, a rectangle's width and height, a circle's diameter.

## Constraints

Select shapes or points, then click a constraint in the second row of the sketch bar. Each is a picture of what it does. Its name is beside it in a wide window, and in its tip in any window:

| Constraint | Select |
|---|---|
| Coincident | Two points, or a point and a curve |
| Horizontal, Vertical | Lines, or two points |
| Parallel, Perpendicular | Two lines |
| Tangent | A line or curve and a circle or arc; an ellipse and a line, circle or arc; a spline and another shape. Where the spline's end meets the other shape it leaves along it. From a line's or an arc's own end it runs on the way the line or arc was going, and does not double back over it, however it was drawn or is dragged. Otherwise a line, circle or arc touches the spline part-way along. |
| Curvature | A spline and the line, arc or spline its end meets: the spline's end leaves the same way, running on from a line's or an arc's own end as Tangent does, and bends as much |
| Equal | Lines (their lengths) or circles and arcs (their radii) |
| Midpoint | A point and a line |
| Concentric | Two circles or arcs |
| Symmetric | Two points and the line between them |
| Normal | A line and a circle or arc: the line points at its centre |
| Fix | Points or shapes, held where they are |

A point can be held on an ellipse or a spline with Coincident, as on a line or a circle. Click a point and the curve, then Coincident.

Each constraint shows as a glyph, the picture on its button, beside what it holds. Click a glyph to select it and press Delete to remove it.

With the Select tool (**S**), each click on a shape, a point, a dimension or a glyph adds it to what is chosen. A click on a chosen one lets it go, and a click on nothing lets all go. **Shift+click** does the same. After a constraint is put on, the next click starts a new choice, and the hint line says so.

Drag a box to choose the shapes wholly inside it. The ends and centres inside it of other shapes are chosen as points. Delete takes away the shapes, dimensions and constraints chosen; a point that belongs to a shape stays with it.

**Right-click** a shape, a point, a dimension or a glyph for its menu: delete it, make a shape construction, change a dimension's value, or separate a point from what it is joined to. With several chosen, the menu is for them all. A right-drag still turns the view, and a right-click with a drawing tool on puts the tool down.

A constraint that cannot hold with the others is refused and taken back. The message names the constraints and dimensions in its way, and their marks turn red until the next click: delete one of them to make room. Where no single one is in the way, the marks of what holds those shapes turn red. A constraint that would shrink a line to nothing or throw the shapes far out of place is refused too. One that is there already is not added again. Joining a spline to an arc with Tangent or Curvature bends the spline and leaves the arc as it is, unless only the arc can give way. If the spline's points have to go a long way, the page says how far, and Undo puts them back. It also says so if the spline could only bend by crossing itself. Tangent keeps the size of a circle or an arc, even one with no dimension, unless only its size can give way.

## Dimensions

The quickest dimension is typed as you draw. Click where a line starts, move the pointer the way it should go, type its length and press Enter. The line is made that long and dimensioned, and the next line of the chain starts from its end. A circle takes its diameter the same way. A rectangle takes its width, then Tab or Enter, then its height. While you draw a line, its length and its angle (anticlockwise from straight across) show beside the pointer.

The other shapes take their sizes in the same way, one for each click after the first:

| Shape | Sizes |
|---|---|
| Rectangle at an angle, slot | Its length, then its width |
| Ellipse | Half its width one way, then the other |
| Polygon | The radius of the circle its corners are on, or for the outside one the distance from the centre to a side |
| Arc by its ends | The distance between the ends, then its radius |
| Circle through three points | Its diameter, once two points are down |
| Tangent arc, arc from its centre | Its radius |

A size can be a variable or a sum, such as `#width` or `(4 + 3)`. Enter with a shape half drawn does not finish the sketch: click its next point, or press Esc to give it up.

A number typed straight after a shape is drawn, before the pointer moves, dimensions that shape: a line's length, a circle's diameter, an arc's radius, a rectangle's width and then its height. With the select tool, double-click a line, circle or arc to dimension it.

For everything else press **D**, then click:

- a line, for its length;
- a circle for its diameter, or an arc for its radius;
- two points, for the distance between them;
- a point and a line, for the distance from the line;
- a circle or an arc and something else, for the distance from its centre;
- two lines, for the angle between them (or the distance, if they are parallel). Where the lines meet, it is the angle inside the corner.

The origin counts as a point. So do the corners of the model, and its straight and round edges count as lines and circles, so a hole can be dimensioned 10 mm from the edge of the part it is cut in.

The dimension now follows the pointer. Click an empty place to put it there, and a box opens with its value selected: type the size and press Enter. Between two points, the place decides what is measured: above or below them the level distance, beside them the upright one, and between them the straight one. The word by the value says which before you click. A click on another shape or point measures to that instead.

A size typed straight after the clicks, before the value is placed, is taken too. Esc or a right-click before then lets go of what you clicked. Esc in the box takes back the dimension, and so does choosing another tool with nothing typed. Double-click a dimension to change it, whatever tool you have. With the select tool, drag a dimension's value to move it. Where you put it is saved with the sketch.

A dimension that the others already fix is kept, and JEKcad tells you that it adds nothing. While it is there the others cannot be changed to anything else, so delete it to free them. If its value disagrees with the others it is refused, and the message gives the size they fix.

A new value moves the shape the dimension measures and leaves the rest of the sketch where it is, as far as its constraints allow. Between two shapes it moves the one held by less; if they are held alike, the one clicked second.

A value can be a number (millimetres, or degrees for an angle), a number with a unit (`0.5 in`, `2 cm`, `30 deg`, `1 rad`), an expression (`25.4 / 2 + 1`, `sqrt(2) * 10`), or use the **Variables** table (`#width * 5 / 8`). Write decimals with a point: 12.5, not 12,5. When the value names a variable, the dimension shows both the value and what you typed.

## Fully defined

Shapes that can still move are **blue**. Once their constraints and dimensions fix every number of a shape, it is drawn **white** (black in the light theme). The line at the foot of the view says whether the whole sketch is fully defined. A fully defined sketch changes only when you change a dimension or a variable.

With the Select tool, drag a free point or shape: the sketch is solved as it moves, keeping every constraint and dimension. The drag moves what is under the pointer, whatever else is chosen.

A point dropped on the origin or on another point is joined to it. A ring and **●** show this before you let go. Hold **Shift** to drop it without joining. It is not joined where the sizes and constraints would not allow it.

## Changing shapes

| Key | Tool | How |
|---|---|---|
| M | Trim | Click a piece of a shape between the places other shapes cross it, and the piece goes. A trimmed ellipse or spline is still that ellipse or spline, shown over the stretch that is left, so its points, constraints and dimensions stay. A trimmed line has another length, so a Midpoint or an Equal on it goes, and the page says so. Nothing else moves. |
| | Extend | Click a line near an end: the end carries on to the first shape in its way. |
| | Split | Click a line or an arc where to cut it in two. The halves stay joined. |
| | Sketch chamfer | Click a corner where two lines meet. The distance back from the corner along each line is in the bar, and is the size the chamfer shows. The corner is kept as for a fillet. |
| | Sketch fillet | Click a corner where two lines meet. The radius is in the bar. The lines keep their sizes, which are measured to the corner that was there. It is kept as a construction point, with faint dashed lines to it. Deleting the fillet leaves the two lines cut short, with their sizes; use Undo to have the corner back. |
| O | Offset | Select the segments you want, then Offset, and type the distance in the box beside them; Enter makes the copy, shown dashed as you type. With nothing selected, Offset waits for you to click the segments (click one again to leave it out). A distance above 0 pushes them out, as a circle grows: a whole outline outwards, a corner outwards. Below 0 pulls them in. A single straight line goes to its left. Used edges of the model give ordinary lines, for the outline of a lip inside a face. Each copy meets the next where they cross, lines and arcs alike. The copies keep their distance: one dimension, on the first line's copy, moves them all, and they follow their shapes when those change. An ellipse's or a spline's copy is a spline set that far off it, which follows the curve when it changes. Double-click it to change the distance. |
| | Mirror | Click Mirror: a small panel opens. Click the shapes to mirror (or drag a box round them), click the Mirror line box and then the line, and press Mirror. Each copy's points are held symmetric to the original. A text or a picture is mirrored too, and reads backwards as a reflection does. |
| | Linear pattern | Click the shapes into the panel, type the step across and up and how many in all, then Pattern. Copies keep the constraints and dimensions among the shapes copied. |
| | Circular pattern | The same, about a point (x, y) and over an angle. |
| | Transform | Click the shapes into the panel, then move them across and up, turn them and scale them (about their middle). What would hold them where they were is let go. |
| | Intersection | Click a part: where it cuts the sketch's plane comes in as fixed shapes. |
| | Silhouette | Click a curved face of the model: its outline (that of the whole smooth side, for an ellipse or a spline pushed out), seen square on to the sketch, comes in as lines, circles and splines held where they are. They follow the face when the model changes. |
| | Pierce | Click an edge of the model that goes through the sketch's plane: a point comes in where it does, and follows the edge when the model changes. A smooth rim made of several edges counts as one, and the place nearest the click is taken. |
| | Insert DXF | A DXF file's lines, circles, arcs, ellipses, splines, polylines and text come in where the file puts them, selected, ready to drag or Transform. Blocks are put in where the drawing places them, and a hatch comes in as its outlines. A drawing in inches, feet, centimetres or metres is turned into millimetres. Dimensions and pictures in the file are not read. |
| | Insert a picture | A PNG, JPEG, WebP or GIF under 2 MB is drawn on the sketch's plane to trace over. Set its width and angle in its panel (double-click it to open the panel again; the panel closes with the sketch) and drag it by its corner point. It comes in 100 mm wide, and the view moves back if that does not fit. It makes no regions and is saved in the file. |
| U | Use | Click edges of the model to project them into the sketch, fixed where they are. A straight or round edge follows the model when it changes. A round edge seen from its side comes in as one line, and one seen at a slant as an ellipse. A shape brought in from the model is marked ▣. |

Ctrl+C and Ctrl+V copy and paste shapes, with the constraints between them. Ctrl+Z and Ctrl+Shift+Z undo and redo inside the sketch, as do the arrows at the top and the **Edit** menu. **Edit › Delete** removes what is selected, as the Delete key does.

A sketch opened again starts with the Select tool, with its sizes worked out from the variables as they are now.

Press **Enter**, or click **✓ Finish**, to finish. Finish and Cancel stay at the right of the bar whatever tool is in hand. Both put the view back as it stood before the sketch was opened, except that Finish leaves a view you turned yourself while sketching. The first sketch of a document drawn from a view flat on its plane ends in a view from a corner. **Cancel** leaves the sketch as it was before you opened it. If you had changed it, Undo (Ctrl+Z) straight afterwards opens it again as you left it.

## Regions

The plane is cut by every shape that is not construction. Each closed area this leaves is a region. A circle inside a rectangle makes two regions: the ring, and the disc inside it. Click regions to choose what a feature uses. By default an extrude takes the regions that are not holes in another, so for the ring and disc it takes only the ring. Where shapes cross, no region lies inside another, so all the pieces are taken: the panel says so, and a click on a piece leaves it out. With three or more outlines one inside another it [asks which you want](/jek/docs/jekcad/features/).
