---
layout: docs
docs: jekcad
title: Tabs and assemblies
permalink: /jek/docs/jekcad/assemblies/
description: "A JEKcad document's tabs: several Part Studios and Assemblies in one file. Inserting parts into an assembly, moving them, and the five mates."
---

<p class="dx-lead">A document holds tabs at the foot of the view, as a JEKray bench does. Each tab is a Part Studio, where parts are made, an Assembly, where parts are put together, or a [Drawing](/jek/docs/jekcad/drawings/).</p>

## Tabs

Click **+** at the end of the tabs to add a Part Studio or an Assembly. Click a tab to open it and double-click it to rename it in place. Drag a tab along the strip to reorder it. The **×** on the open tab deletes it, and a right-click duplicates or deletes.

A document keeps at least one Part Studio. Deleting a Part Studio takes its parts out of every assembly that used them. Undo brings a deleted tab back. Undo steps back through the whole document: when the step was on another tab, a message says what it changed and where. Point at the undo or redo arrow, or open the **Edit** menu, to read what the next one takes back.

A document with one Part Studio and nothing else is saved as it always was. With more tabs the `.jekcad` file holds them all, and so do a cloud part studio and a share link.

## Putting parts in an assembly

Open an Assembly tab and click **Insert**. The dialog lists the parts of every Part Studio in the document. Click a part to put it in, as many times as you want copies of it.

The first part put in is fixed where its Part Studio has it. The others are set down beside what is there.

Where parts of two Part Studios are called the same, the list, the mates and the bill of materials give the Part Studio's name after the part's, unless the part has a name of its own in the assembly.

| To | Do this |
|---|---|
| Move a part | Drag it in the view. It moves across the screen. |
| Turn a part | Hold Ctrl and drag it. It turns about the line of sight. |
| Slide or turn a part along an axis | Click it and drag its handle. |
| Place a part by numbers | Click it, then type X, Y, Z and the three turns, just under the list of parts. |
| Fix a part, or let it move | Click the pin on its row. |
| Hide a part | Click the eye on its row. |
| Rename a part in the assembly | Double-click its row. |
| Take a part out | Click the bin on its row, or select it and press Delete. |
| Any of these from a menu | Right-click the part in the view, on its row or on its row in the bill of materials. |

The pin is lit on a part that is fixed. The place in the panel is that of the origin of the part's own Part Studio, which need not be the middle of the part.

A part in an assembly is the part in its Part Studio. Change the Part Studio and every assembly that uses the part shows the change.

## Sub-assemblies

An Assembly can go into another as one piece. In the Assembly, click **Insert**: the other Assemblies of the document are listed under Assemblies. Click one to put it in.

A sub-assembly moves as one, by dragging, its handle or the numbers in the panel. Its parts stay where its own tab has them: change it there and every assembly it is in follows. A mate can join a face of any part inside it. The mate holds to that part, and follows it when it moves in the sub-assembly's own tab.

An Assembly that holds another, at any depth, cannot go into it; Insert shows it greyed. Deleting an Assembly tab takes it out of every assembly it is in.

## Bill of materials

The panel lists the assembly's parts under **Bill of materials**: each part once, with how many there are, counted through the sub-assemblies, its material and the total mass of them all. Point at a row for the mass of one. The mass comes from the material set for the part in its Part Studio. **Export CSV** writes the list for a spreadsheet; it needs a free account, as every export does.

A drawing of the assembly can show the list above its title block, with balloons on the parts (see Drawings).

## Parts from another document

An assembly takes the parts of its own document's Part Studios. To use a part made in another document, export it from there (**⋯** on the part's row, **Export as STEP**) and import the file into a Part Studio here (**File › Import STEP…**). With the file kept in your cloud folders, the Import feature says which file and version it came from, and offers the new version when the file is uploaded again.

A part kept in My parts before is now a document of its own in your **My parts** folder: its whole Part Studio, as it was kept.

## Mates

A mate joins a face, an edge or a corner of one part to one of another. Click a mate in the bar, click on the part that should move, then on the part it goes to, and click **✓ Mate**.

With both chosen, the view shows the parts where the mate would put them. Change its kind, flip it or type an offset and the view follows. **✓ Mate** keeps it, and **Cancel** or Esc puts everything back. For a Slider, a Cylindrical or a Revolute the view shows the axis, with arrows where the part slides; distances grow towards the arrow marked +.

A flat face gives a point at its middle and its normal. A round face, such as the wall of a hole or the side of a pin, gives its axis. A straight edge gives its middle and its direction, a round edge its centre and its axis, and a corner gives the corner.

| Mate | What it leaves free |
|---|---|
| Fastened | Nothing |
| Revolute | Turning about the axis |
| Slider | Sliding along the axis |
| Cylindrical | Turning about the axis and sliding along it |
| Planar | Sliding on the face and turning on it |

Two flat faces meet face to face, even if the part has to turn over for it. With an edge or a round face, a new mate starts the way round that turns the part least, so **Flip** may be ticked already. **Flip** turns the part the other way round, and its button on the mate's row is lit while it is on. If the mate would leave the two parts running into each other, the panel says so, and says whether **Flip** clears them. You can still make the mate.

Mates are solved again whenever a part moves, so a dragged part goes only where its mates let it. The place you hold it by follows the pointer: a part on a revolute mate turns with it, and one on a slider keeps level with it along its axis. What a mate leaves free, a slide or a turn, stays as it was when the mate is made. A mate that cannot hold with the others is refused and nothing changes.

Each mate has a row in the list. Point at the row for its buttons: flip, suppress and delete. To delete a mate, click its row and press Delete, right-click the row and choose **Delete**, or double-click it and click **Delete** in its panel. Undo brings it back. A mate remembers its faces: when the part changes in its Part Studio, the mate follows the face.

## Offsets and limits

A Fastened, Revolute or Planar mate takes an **Offset**: a gap between the two connectors, along the second one's axis. A negative offset sinks the part in.

A Slider or Cylindrical mate takes a least and a most distance along the axis. A Revolute mate takes a least and a most turn in degrees. Leave a limit empty for none. A part dragged past a limit stops at it. The mate's row in the list says where it stands and what its limits are.

Double-click a mate's row to open it again and change its kind, its faces, its offset or its limits.

## The handle on a part

Click a part that is not fixed and a handle appears at its middle. Drag an arrow to slide the part along that axis. Drag the dot on an arc to turn the part about the axis of the same colour. Red is X, green is Y and blue is Z.

## Measuring, interference and export

Select one or two parts, faces, edges or corners and the measure panel shows them where the assembly has them, with the distance between two.

**Interference** checks every pair of parts that show. Each pair that shares some volume is listed with that volume, and selected in the view. What each pair shares is drawn in red over the parts. The list and the red clear when the assembly changes.

**File › Export STEP** and **Export STL** write the assembly's parts, where they are placed, as one file. With parts selected only those are written. A hidden part is left out.

## What an assembly does not do yet

- A corner gives a point with no direction of its own, so a mate to a corner lines the part up with the part's own Z.
- There are no gear, rack or screw relations between mates, and no animation of a mate through its limits.
- An exported STEP file holds the parts as separate solids in one file, not as a named assembly tree.
- A sub-assembly moves as one: its own mates are not solved again inside the assembly it is in.
