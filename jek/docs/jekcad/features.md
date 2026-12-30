---
layout: docs
docs: jekcad
title: Features
permalink: /jek/docs/jekcad/features/
description: "JEKcad's features: extrude, revolve, sweep, loft, fillet, chamfer, shell, hole (with optic bores and cage layouts), linear and circular patterns, mirror, boolean and offset plane, and the Variables table."
---

<p class="dx-lead">Each feature has a dialog with its settings and the things it uses. Click a selection box to make it active, then click the regions, faces, edges or parts it takes in the view. A sketch can also be clicked in the feature list. The feature's result is drawn over the model while you edit it: green where it adds material, red where it cuts. A cut's outline shows through the part, and an arrow shows which way an extruded cut goes and how deep.</p>

Every number takes units, expressions and `#variables`, as in a sketch's dimensions. **✓ OK**, or Enter, puts the feature in the list at the rollback bar. **Cancel**, or Esc, leaves the list as it was. A new feature that makes nothing, or cannot be made, is not taken by OK: the dialog stays open and says why. Change what it uses, or cancel it. If you leave a dialog for another tool or tab without OK, a message says it was not kept, with **Bring it back** beside it.

Drag a dialog by its head to put it anywhere in the view. The next one opens in the same place. In a small window its middle scrolls, and its head and buttons stay in sight. As a dialog opens, a part it would cover is moved clear of it; a part you are looking at from close to is left where it is.

While a dialog is open, the parts shown, counted and measured are those before the feature, and the list and the measurement say so ("before Extrude 2").

An extrude, revolve, sweep or loft that adds nothing to the parts it applies to, or removes nothing from them, is made as asked and marked ⚠, in the dialog and in the list. It may be going the wrong way: try a depth below 0, or **Opposite direction**. A feature that leaves nothing at all of a part is marked too, with the part's name.

## Making solids

**Extrude** pushes sketch regions along their plane's normal. It starts as **Add**: the new solid joins the part it touches, and where it touches none it is a new part. A depth below 0 goes the other way, so **Opposite direction** is only offered for Through all and Up to face. It opens with the regions of the last sketch chosen and the regions box active: click a region in the view to take it out, or one that is not chosen to put it in. Where three or more outlines lie one inside another, such as three circles, the sketch does not say which rings are solid. The dialog then takes every other region and asks: it numbers the regions in the view, hatches those left out, and lists each with a tick. Click a region or its tick to change it. OK makes the regions ticked. Revolve and Sweep ask in the same way. Where shapes cross, each piece between them is a region of its own.

The model cuts a sketch's regions, for Extrude, Revolve, Sweep and Loft. A circle drawn half over the edge of a face is two regions: the part on the face and the part that hangs over it. Both start chosen, and a click takes either one out. A hole of the model inside a sketched shape is a region of its own in the same way. A part that passes through the sketch's plane cuts the regions along its outline there.

Extrude also takes flat faces of the model with no sketch. Where a sketch lies hidden behind a face, a click takes the face. Click a face while the dialog's regions field is active, or select faces first and then click **Extrude**. Each face is pushed along its own outward direction, and **Remove** cuts into the part from it. A curved face is refused.

- **New** makes new parts. **Add** joins them to the parts they touch, **Remove** cuts them away, and **Intersect** keeps only what they share. For Add, Remove and Intersect you can name the parts to change; otherwise every part is.
- **End:** Blind (stops at the depth you type), Symmetric (the depth is the whole of it, half on each side), Up to face, or Through all. Remove goes against the sketch's normal unless you choose Opposite direction, so a cut sketched on a part's face goes into the part. When you choose the face for Up to face in a new extrude, Opposite direction is set so that the extrude goes towards it, unless you have set it yourself.
- **Second end position** extrudes the other way as well, with its own end.
- **Draft angle** leans the sides by the angle, so that the shape narrows as it goes. It must be less than 90°.

**Revolve** turns regions about a line of the same sketch: Full, One direction (an angle) or Symmetric. Draw the axis as a construction line, or take the x, y or z axis: click it in the view, or its button under the axis box. The box names the line chosen. A line that runs through the middle of the shape makes a part of no volume, and the feature is marked for it.

**Sweep** carries a profile's regions along a path, which is another sketch whose shapes join end to end.

**Loft** makes a solid through two or more profiles, in the order you click them. Each profile is a region of a different sketch, usually on parallel planes. **Ruled** joins them with straight sides.

## Changing solids

**Fillet** rounds edges and **Chamfer** bevels them. Choosing a face takes all its edges. The rounding follows on along edges that meet tangentially, so a fillet chosen on one edge of a rounded outline runs all the way round.

If the size fits some of the edges and not others, those it fits are done, the rest are left square, and the feature says how many. If it fits none of them, the feature says the largest size that fits them all. If no size does, the trouble is the edges themselves: choose others, or fewer.

Where the radius does not fit every edge chosen, the edges it fits are rounded and the rest are left square. The dialog and the feature's row say how many were left. Click a face to choose every edge round it, which is where this most often happens: a small hole or a thin wall cannot take a large radius. Chamfer does the same.

**Shell** hollows a part. Choose the faces to remove and the wall thickness, inward unless you choose Thicken outward.

**Hole** drills a hole where you click a flat face: Simple, Tapped, Clearance, Counterbore or Countersink, blind or through all. The list says after a hole's name which kind it is, unless it is Simple. A blind hole can end in a 118° drill tip. Near the middle of the face, or the centre of one of its round edges, the hole goes exactly there. If the part changes size later, the hole stays where it is: **Set its exact place…** gives it sizes from the edges, which hold it to them. Click the face again for another hole, and click a hole's point to take it off. If a face is chosen before you click **Hole**, the hole starts where you clicked it.

The holes are the points of a sketch on that face, which goes into the feature list before the Hole. **Set its exact place…** opens that sketch with Dimension ready: click the point, then an edge of the part, and type the distance. One Hole drills from one face; if you click another, the dialog offers to start again there or to finish this Hole and begin a new one. You can also draw the points yourself: Hole starts with the last sketch that has points and has not been used, or takes the one you click. Edit the Hole later to add points or take them off.

A new Hole starts with the type and sizes of the last one in the list. It goes down from the sketch's plane or, where the part is only on the other side, up into the part. **Opposite direction** turns it round. A hole that removes next to nothing or is already drilled by an earlier Hole, a point on top of another, or a through hole that stops short of going through, is marked ⚠ in the list, with the reason in its tip and in the dialog.

A **Tapped** hole takes an ISO metric thread size, from M1.6 to M24 with three common fine pitches, an inch screw size (2-56, 4-40, 6-32, 8-32, 10-32, ¼-20 and the ¼-80 adjuster thread), or one of the threads optics are held by (SM05, SM1, SM2, SM30, C-mount and RMS). The list gives each size's pitch and tapping drill. The hole is drilled at that size (Ø5 for M6) and its wall carries the thread. A blind tapped hole has a thread depth as well as a drill depth; picking a size sets both to usual values. A **Clearance** hole is the hole a screw of the size passes through, with a close or normal fit (ISO 273: Ø6.4 or Ø6.6 for M6).

### Optic bores

**Optic bore** is a Hole for mounting a lens, mirror or window. It cuts a bore the optic sits in, down to a lip that holds it, and the clear aperture through the rest of the part.

| Setting | What it does |
|---|---|
| Optic | Ø½″, Ø1″, Ø2″, Ø12.5, Ø25 or Ø50 mm, or another diameter |
| Optic thickness | The optic's thickness at its edge: the depth of its seat |
| Lip | How far the lip reaches in under the optic. The clear aperture is the optic's diameter less twice this |
| Held by | A retaining ring, set screws, or nothing (an optic glued or pressed in) |

Held by a **retaining ring**, the bore is the ring's thread (SM05, SM1, SM2, SM30, C-mount or RMS) at its minor diameter, with room above the optic for the ring. Choosing the optic picks the ring that fits it: SM1 for Ø1″. An optic bigger than the thread's bore is refused, as Ø1″ is for C-mount. The thread is cosmetic, as other threads are, unless you tick **Model the thread**: then its groove is cut in the wall over the ring's room, for a 3D-printed mount. That takes a second or so to make.

Held by **set screws**, the bore is the optic with a clearance round it (0.1 mm on its diameter to start with), and the screws are tapped holes out through the wall at the middle of the optic's edge: how many, equally round, the size and the first one's angle. Nylon-tipped set screws are usual, so as not to mark the optic. A screw wider than the optic's edge is thick is refused.

### Layouts round each point

**Layout** puts holes round each point of the Hole, for any kind of hole:

- **Cage rods:** four holes on the corners of a square, 16 mm (the SM05 cage), 30 mm (SM1) or 60 mm (SM2), or another size. A plain hole starts at Ø6 mm, the rods' size. Tapped 4-40 holes in the same layout take the cage's mounting screws.
- **Equally round a circle:** how many, the circle's diameter and the first one's angle.
- **A grid:** from the point, across and up along the sketch's x and y, at a spacing: 25 mm or 1 in for a breadboard's holes.

**Thread** puts a thread on round faces that are already there: a hole drilled at a size's tapping drill, or a shaft at its major diameter. The face's size must match the thread chosen, and selecting the face first picks the size for you. A thread runs the whole length of the face, or a length from the face's open end.

Threads are cosmetic, as in most CAD programs. The hole is not cut as a helix. The thread shows in the measure readout when you select its face, as a three-quarter circle and thin lines on drawings, and in a diameter dimension's text (M6×1). Patterns and mirrors of a tapped hole are tapped too.

## Patterns and copies

**Linear pattern** repeats features or parts along x, y, z or an edge. Set the number of instances, the original included, and the spacing. Tick **Second direction** to repeat that row along another direction, with its own instances and spacing: 10 along x and 10 along y make a grid of 100 holes from one. A pattern has up to 500 instances in all.

**Circular pattern** repeats them about x, y, z or an edge, which can be straight or round (its axis). Set the instances and the angle; 360° spaces them equally round.

**Mirror** copies features or parts across a plane or a flat face.

You can pattern or mirror extrudes, revolves, sweeps, lofts and holes as features. Each copy does what the original did (adds, cuts), so a pattern of a hole is a row of holes. A fillet or chamfer cannot be patterned on its own; pattern the part instead.

**Boolean** joins parts (Union), cuts tools from parts (Subtract), or keeps what they share (Intersect). Keep the tools leaves the tool parts in place after a subtract or intersect.

**Plane** makes a plane offset from a standard plane, another Plane or a flat face, for sketches and mirrors.

## The Variables table

**Edit › Variables** lists the variables: each has a name, an expression and a kind (length, angle or number). A variable can use the ones above it. Use one anywhere as `#name`. When you change it, every dimension and field that uses it follows, and the part is rebuilt. **Used by** lists the features and the other variables that name it.

## While the model is made

The parts stay in the view and in the list until the new ones are made. The strip at the top of the view says which feature is being made, and after a moment offers **Stop**: the parts stay as they were, and **Make them now** goes on with the change. A feature whose tool comes out empty, such as an extrude up to a face it already stands at, fails and says so.

## When the model changes

Select a face, an edge, a corner, a part or a sketch's region and the feature that made it is marked in the list, with an orange bar at the row's left. For an edge it is the later of the two features whose faces meet there.

Faces carry names from the feature that made them: an extrude's sides are named after the sketch shapes they came from, and its ends are start and end. The names are carried through every later feature. A fillet's edge is remembered as the two faces it lies between, so edits lower in the list keep the right edges. If a face or edge a feature used is gone, the feature fails and says so. Edit it and choose again.

## Parts

To delete a whole part, use **Delete part** in its **⋯** menu in the parts list, or select parts (the Select list set to Parts, or their rows) and press Delete. A Delete part feature goes into the feature list, so the part comes back if you undo, suppress or delete that feature, or roll the bar above it.

Each solid is a part, listed under the features. Double-click a part's name to rename it, or use Rename in its menu (right-click its row, or **⋯**), which has its colour too. **Volume and mass** in the same menu selects the part and opens its figures. The eye on its row hides it. Its swatch sets its colour, which you see at once even while the part is selected. Its material, chosen from the list under its name, sets its density, from which the measure box gives its mass. A part's **⋯** exports it alone as STEP or STL.
