---
layout: docs
title: Boxes
permalink: /jek/docs/jekray/boxes/
description: "Put a group of parts in a box: covered, moved and turned as one, on a floor of its own, and kept in your cloud folders to use on other benches."
---

A box is a group of parts with a cover. Its parts are picked, moved, turned and copied as one. Covered, the box is drawn
closed, with the ports of its parts that nothing inside uses on its sides. Its parts are still the bench's own, and the
light, fibres and signals go through them as they did before.

Boxes are an experimental feature: switch **Boxes** on under **Settings › Experimental features**. Making or changing a box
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

## The cover

A covered box is an enclosure: four walls and a lid, standing on the box's floor. The light meets them as it meets any
other part. A ray that lands on a wall ends there. A Gaussian beam loses the part of it that falls on the wall, and the
diffracted field has the hole's edge as its mask, as it has an iris's.

Each wall has a round hole where a beam goes through it. The holes are placed for you:

- When you change the bench by hand, JEKray traces it with the covers off and puts a hole where each beam crosses a
  wall or the lid. A ray's hole is round the rays that cross there, with a 3 mm rim. A Gaussian beam's hole is twice
  its 1/e² radius there, with a 3 mm rim, so the beam it is made for passes whole.
- Light weaker than a hundredth of its source's strongest beam gets no hole. A ghost reflection ends on the wall.
- While a sweep plays or is rendered, and while a script or the optimiser runs, the holes stay where they are. A beam
  that a sweep steers off its hole is clipped by the wall or stopped by it.

A covered box also shows each unconnected port of its parts on the side that port faces, named for its part. Fibres and
wires from outside plug into those. Fibres and wires between two parts of the box are out of sight. In 3D each port is a
connector on the cover.

Selecting a covered box lifts its cover on the screen so its parts can be set. The walls stay in the trace.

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

- **A wall is a thin plate that absorbs all the light that lands on it.** It does not scatter or reflect.
- **A hole is round.** Light that crosses a wall at a slant gets a round hole wide enough for it, not an ellipse.
- **The floor is not traced**, as the table is not: a beam that passes under a raised floor, or through it, is not
  stopped by it.
- **The walls stand where the box's parts were when the bench was last changed by hand.** A sweep that moves a part of
  the box does not move its walls.
- **A box made outside the page** (a script in Node) has no walls until the bench is opened in JEKray, which puts them
  round its parts.
