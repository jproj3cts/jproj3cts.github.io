---
layout: docs
title: Boxes
permalink: /jek/docs/jekray/boxes/
description: "Put a group of parts in a box: covered, moved and turned as one, on a floor of its own, and kept in your cloud folders to use on other benches."
---

A box is a group of parts with a cover. Its parts are picked, moved, turned and copied as one. Covered, the box is drawn
closed, with the ports of its parts that nothing inside uses on its sides. Its parts are still the bench's own, and the
light, fibres and signals go through them as they did before.

Boxes are an experimental feature: switch **Boxes** on under **Help › Experimental features**. Making or changing a box
needs JEKrayPro. A bench that has boxes is drawn with them for anyone who opens it.

## Make a box

Select the parts, right-click and choose **Put in a box…**, and give it a name. A part can be in one box, and a box's
parts are on one bench tab. Click the box for its panel.

| Setting | What it does |
|---|---|
| Name | The name on the box. |
| Covered | Covered, the box is drawn closed. Uncovered, a frame is drawn round its parts. |
| Rotation | The box turned about its middle, in degrees. The handle above a selected box turns it too (Shift for 15° steps). |
| Floor | The height of the box's floor above the table, in mm. |
| Part | Which of the box's parts has its own settings below. |

**Unbox** takes the box away and leaves its parts where they are. Right-clicking a box also offers **Cover the box** or
**Uncover the box**.

Selecting a covered box lifts its cover while it is selected, so its parts can be seen and set.

## The cover

A covered box shows each unconnected port of its parts on the side that port faces, named for its part. Fibres and wires
from outside plug into those. Fibres and wires between two parts of the box are out of sight.

Where a beam crosses a wall of the cover, the wall is drawn with a hole. In 3D the cover is four walls and a lid on the
box's floor, with the holes cut in the walls and a connector for each port.

## The floor

A box's floor is a breadboard of its own, 12.7 mm thick, with its top at the height you set. Fibre components, circuit
blocks and chip parts in the box stand on it. The box's free-space parts go up and down by the same amount as the floor
when you change it, so the beam stays where it was on them.

An uncovered box with its floor raised is a second bench above the table. With the floor at 0 the box stands on the
table and no breadboard is drawn.

## Keep a box in your cloud folders

**Save to my files** in the box's panel keeps the box as a Box in your cloud folders: beside the bench's own project if
the bench is in the cloud, otherwise at the top of My benches. JEKsuite lists it with a **Box** tag.

To put a saved Box on a bench, right-click the bench where you want it and choose **Box from my files…**. The bench gets
a copy of the Box's parts, and remembers which Box and version they came from.

**Save again** saves the box over the Box it came from, as its next version. **Save as new** keeps it as a separate Box.

When a Box has been saved again since a bench took its copy, that box's panel says so and offers **Update to version
N**. Nothing changes until you press it. Updating replaces the box's parts with the newer ones, where the box stands,
with its rotation and floor. A part that is still in the Box keeps its fibres and wires to the rest of the bench. A part
that is no longer in the Box is removed, with what was plugged into it. The update is one step of Undo.

Opening a Box from JEKsuite puts it on a new bench in JEKray, where its panel saves it again.

## Assumptions

- **The cover is drawn and is not traced.** It does not block, scatter or absorb light. Light that would hit a real
  enclosure's wall passes through, and the hole drawn there shows where it crosses.
- **The floor is drawn and is not traced.** A raised breadboard does not block a beam that passes under or through it.
- **A hole is sized from the rays that cross the wall**, with a 3 mm rim, and is round in 3D. It is not the beam's
  1/e² diameter.
