---
layout: docs
title: STL object
permalink: /jek/docs/jekray/free-space/stl/
redirect_from: /jek/docs/jekray2d/free-space/stl/
description: An opaque object brought into JEKray from a .stl or STEP file (a mount, a housing, a baffle), placed and turned in 3D, that stops the light that meets it.
element: { palette: Free space, type: stl }
---

<p class="dx-lead">An STL object is any shape brought in from CAD as a .stl or STEP file: a mount, a post, a housing, a baffle. It is opaque, every ray that meets it stopping there as on a beam block, unless it is made of a glass or plastic: then it is clear, and its faces refract.</p>

## Bringing one in

Choose **File › Import › An object (.stl, .step)…**, or drop the .stl, .step or .stp file onto the bench (in 2D or 3D). To fasten objects together, or place one against another, see [Mates and groups in 3D](/jek/docs/jekray/free-space/mates/). The object lands where it was dropped, or in the middle of the view, resting on the breadboard. Binary and text .stl files are both read, up to 200,000 triangles.

An STL file carries no units. JEKray takes them as millimetres, as most CAD exports are; set **Units of the file** to centimetres, metres, inches or any scale if yours are not. The object is centred on its bounding box, and placed and turned as any part: by its **X**, **Y** and **Z** (the height of its centre), and its **Angle**, **Tip** and **Roll**, or with its arrows and rings in the 3D view. **Replace its shape** loads another file into the same place.

## From a STEP file

A STEP file (.step or .stp, ISO 10303-21, as every CAD program and most makers' download pages offer) describes its solids exactly, by their faces, and is turned into triangles as it comes in. The reading is done by [OpenCascade](https://github.com/Open-Cascade-SAS/OCCT), through [occt-import-js](https://github.com/kovacsv/occt-import-js): a 7.6 MB program fetched the first time you bring in a STEP file (the message says how far its download has come) and kept by your browser after that, run in the background so the bench never waits on it. It needs a connection the first time; offline, the import says so.

**Units.** A STEP file says what unit it is in, and JEKray reads it in that unit: millimetres, centimetres, metres or inches (a file in feet is read in inches), set as the object's **Units of the file**, so nothing needs setting. A file that declares none is read in millimetres.

**Several parts.** An assembly (a mount and its screws, a post and its holder) holds several solids. JEKray asks how to bring them in:

- **Separate parts**: an object for each solid, named from the file's parts ("bolt", "nut (2)"; "*file* part 3" where the file names none), coloured as the file colours them, placed where the file has them and grouped, so they are picked and moved as one; Ctrl+click picks one of them, and **Ungroup** in their panel lets them go.
- **One object**: every solid merged into a single object.

The choice you make is kept as the default for the next file. A file of one solid comes in as one object without asking.

**How finely.** Each solid is tessellated to a chord of a thousandth of the model's size (0.1 mm on a 100 mm mount) and at most 20° a facet round a curve, which brings a typical mount in at a few thousand triangles. A model that comes to more than 30,000 triangles is tessellated again, more coarsely, up to three times; only if it is still over 40,000 is it simplified as an STL file is (below). The separate parts share those 40,000 between them by size.

## Kept with the bench

The triangles are kept with the bench, so a saved bench, a cloud bench or a share link carries the object. They are kept compactly: corners shared by triangles once, and each coordinate as one of 65 536 steps across the object (1.5 µm on a 100 mm part). A mesh of more than 40 000 triangles is simplified as it comes in, by merging the corners that fall in each cell of a grid just coarse enough, so that a bench with a CAD part in it still fits the cloud's 10 MB. The panel says when it was, and to what detail; since the object only stops light, its outline is what matters.

## From your cloud files

An .stl or .step file kept in your cloud folders comes in the same way: **File › Import › An object from my files…**, or **From my files…** in the object's panel for a new shape. The dialog opens on the bench's own folder; **From this computer…** in it takes a file from your computer instead, and keeps a copy in the folder too while **Keep it in this folder too** is ticked (that needs JEKrayPro).

The bench keeps its own copy of the shape, as always. The panel also says which file it came from and which version. When the file has been uploaded again since, the panel offers the new version (**Version 3 is there now: update its shape**); the bench never changes by itself. A STEP file's object is made again as it came in: the whole file as one object, or the same one of its parts.

## The model

A ray is taken into the object's own frame (its facing, then its tip, then its roll, as the 3D view draws it) and met against its triangles exactly (Möller and Trumbore's test), through a bounding-volume tree that keeps a mesh of many thousand triangles quick to trace. The nearest triangle it meets is where it stops.

## Its shadow on a beam

A Gaussian beam, and the field of a uniform fan, meet an opaque object as they meet a stop. The object's own triangles are carried along the beam onto a plane square to it, and at each point of the plane the light meets the object at the depth the nearest triangle has there. The beam is cut on a few such planes, from the first point of the object it meets to the last, each time to the outline of what the light has reached by then. A block square to the beam takes its light at its front face, on one plane. A wedge or a ball takes it on several, at most eight, spaced so that each takes an equal share of what the object stops; two planes closer together than the light needs to spread by a fiftieth of the beam's radius are one. A part standing beside the object or inside it is lit by what the object has not reached yet, so a screen inside a block reads nothing, as in Rays.

At each plane the beam keeps the share of its light that lands outside the shadow, its field is cut to the shadow's outline there and diffracts from it, and a detector, a fibre or a camera behind it reads the light that is left. So a strut across a telescope's beam takes its share of the light and throws its diffraction spikes, a bar across a beam's middle leaves the beam going on round it, and a solid's edge across a beam cuts it as a knife edge does (the two agree on a camera behind them to about a percent). A beam the object covers entirely ends there.

The last plane's shadow is worked out on a grid 512 points across, nine of the beam's radii, and kept as the distance to its edge on a grid of 256, so its edge is placed to about a hundredth of the beam's radius. The planes before it are on grids half as fine. In the diffracted field each plane is a step of the field's propagation, so a wedge in the beam takes a few times as long to work out as a block.

On the 2D bench the object is drawn as a drawing of it seen from above, tipped and rolled as it is: the area it covers is filled, with any hole through it left open, and its outline and sharp edges are drawn over that. An edge is a line where a face turns away from the eye, or where two faces meet at more than 28°, so a round wall or a fillet carries no lines down it. Whatever lies under a higher part of the same object is left out. Faces that point towards the eye are filled a little lighter and faces that slope steeply away a little darker, so a round bar shows a band along its top. The lines are dark on a light object and light on a dark one. They keep their width as the bench is zoomed, the inner ones fade as the object gets small, and the layout export (SVG, PDF) carries them as lines.

The drawing is made from the triangles the bench keeps, on a grid of 1024 cells along the object's longer side, so a line's end where it passes under something is good to a thousandth of the object's size. Objects are drawn lowest first, by their highest point, each with a solid fill, so an object lying over another covers the lines of the one beneath, and every object is drawn under the optics. Two objects that pass through one another (each higher than the other somewhere) are drawn as if the taller were on top throughout. The pointer picks the object by its convex hull, so a click in a hole still selects it.

## A body as an optic's holder

Group an optic with the bodies that hold it (its mount, its post, its base): pick them together and press **Ctrl+G**. A group that is one optic and one or more imported bodies is a **mounted optic**, and from then on it is one part.

- Clicking any of it picks all of it, and the panel is the optic's own, with a **Holder** section at the end that lists the bodies.
- It has one row in the parts list and one name on the bench, the optic's.
- Moving it, typing its position or angle, mating it or sweeping its angle carries the holder with it. Each body keeps its place and angle in the optic's own frame.
- **Open** beside a body (or Ctrl+click on the bench) picks that body alone, to seat the optic in it or change it. Where you leave it is where it stays against the optic.
- **Take out of its holder** makes them separate parts again.
- In a [part pack](/jek/docs/jekray/part-packs/) a mounted optic is one part, named for its optic and placed by it, so it lands where the light is to meet it.

The holder follows the optic's position and angle on the bench, and its height: lift the optic and its bodies rise with it. A body lifted on its own keeps its new height against the optic. Imported bodies do not follow the optic's tip or roll, because a file does not say which of its pieces move.

## A stock holder

An optic stands bare until you give it a holder. In its panel, **Holder › Stock holder** puts one under it without importing a file.

| Optic | Stock holders | What the holder lets it do |
|---|---|---|
| Mirror, corner cube, film mirror | **Kinematic mount** (two L-shaped plates, two knurled adjusters behind) or **Fixed mount** | Kinematic: tip and tilt, up to 4° either way each (3° for an optic over 38 mm), an adjuster for each. Fixed: level |
| Lens (round), filter, mask, gain medium | **Fixed mount** (a ring on a foot, the optic held by a threaded ring) or **Kinematic mount** | Fixed: level. Kinematic: tip and tilt, up to 4° either way each |
| Waveplate, polariser | **Rotation mount** (a round body with a locking screw, and the ring that turns in it, a mark every 2° and a number every 20° round the ring) | Roll freely, the ring turning with the optic's axis and roll; no tip |
| Cylinder lens | **Rotation mount** with a square bore | Roll freely, the ring turning with it; no tip |
| Fibre port | **Kinematic mount** or **Fixed mount**, the port through a connector adapter across the mount's bore | Kinematic: tip and tilt, up to 4° either way each. Fixed: level |
| Beam splitter cube, prism, crystal, grating, nonlinear crystal | **Clamping platform** (a platform under it, an arm over its top from a post at one corner) or **Tilt platform** (that platform on a second plate, with two adjusters) | Clamping: level. Tilt: tip and roll, up to 4° either way each |
| Acousto-optic and electro-optic modulator | **Tilt platform** or **Clamping platform** | Tilt: tip and roll, up to 4° either way each. Clamping: level |
| Laser module | **V-clamp** or **Kinematic V-mount** (the V-clamp on a second plate, with two adjusters) | V-clamp: level. Kinematic: tip and roll, up to 4° either way each |
| Faraday rotator, isolator | **V-clamp** (a V-block under the round body, an arm over its top) | Roll freely; no tip |
| Vapour cell | **V-clamp** | Level |
| Screen | **Plate holder** (the screen's foot between two jaws, closed by a screw) | Level |
| Lamp | **Post and base**, the lamp in a socket on a thin stem | Level |
| Camera, spectrometer, beam block | **Post and base** under the housing | Level |
| Iris | **Post and base** (the post goes into the part's own thread) | Level |
| Pinhole | **Fixed mount** or **Kinematic mount**, its disc held as a lens is | Fixed: level. Kinematic: tip and tilt, up to 4° either way each |
| Slit, double slit, multiple slits | **Fixed mount** or **Rotation mount** | Fixed: level. Rotation: roll freely, to set the slits' angle |
| Knife edge | **Blade clamp** (two jaws on the blade's back, the post beyond it, clear of the edge) | Level |
| Opaque disc | **Stem** (a 1 mm rod under the disc, so the light goes on round it; the rod stops what meets it) | Level |
| Any stop but an iris | **Post and base** too: a plain post under the part, as stops in older benches stand | Level |
| LED | **Heat sink**, 30.5 across, in a ring mount, all of it behind the chip | Level |
| Detector | **Post and base**: a Photodetector's or QPD's post into the middle of its housing's base; a bare Photodiode screwed into a fixed lens mount on the post, through an SM05-to-SM1 adapter ring when its housing is the smaller thread | Level |
| Chopper, steering mirror | **Post and base** under the motor's bracket | Level |

Every post stands in a post holder, gripped by its thumbscrew, on a slotted base held to the table by a cap screw and washer through the slot. A detector stands on this post and base even without a holder chosen for it.

A steering mirror's holder stays where it is while the mirror turns and tips on its drive.

A holder limits its optic as the hardware does, and an optic in a stock holder is set the way the hardware is. The **Holder** section of its panel has a row for each thing you can turn or slide:

| Row | What it is |
|---|---|
| **Post** | The post turned in its post holder. The mount and the optic go round the post's axis, and the base stays where it lies. On a kinematic mount the post is not under the optic's middle, so the optic's middle moves in an arc as on the bench |
| **Tilt** | A kinematic mount's tilt adjuster: the optic turned about the ball, as far as the adjuster goes |
| **Base** | The way the base lies on the table, about the post. Turning the post does not change it |
| **Post length**, **Post holder** | The lengths of the post and of the post holder it slides in |
| **Keep these lengths** | On: the optic's Z stops at the end of what this post and holder reach. Off, as a new holder is: another post and holder are chosen when Z goes beyond it |
| **Height reach** | How low and how high the optic's Z goes on that post in that holder |

The optic's Angle is Post + Tilt. Post, Tilt and Base can each be swept, and a swept one is a variable for the optimiser. In a fixed mount the optic's tip and roll are held at 0.

- **Turning it by its handle.** The turn handle on the bench, and the blue ring in 3D, turn the post. No adjuster moves and the base stays.
- **Turning the base.** With the optic picked, the bench shows a second handle: a square on a wider dashed ring about the post, out along the base. Drag it and the base turns about the post, with the optic still. Shift turns it in 15° steps. In 3D it is a second blue ring, wider, about the post and down at the base. The base picked on its own (**Open** beside it, or Ctrl+click) turns by its handle the same way.
- **Typing its Angle, or setting it from a script or a mate.** On a kinematic mount a change within the tilt adjuster's reach is the Tilt. A larger change, or any change on another holder, puts the holder down again facing the new way with the optic where it is. The base keeps the way it lies.
- **Its height.** The post slides in its holder. Its foot goes no lower than the holder's floor and no higher than the thumbscrew that grips it, and the mount's foot no lower than the holder's top. Set a Z beyond that and the optic is given another post and post holder that reach it, of the lengths Thorlabs make, so its height is not held back. Tick **Keep these lengths** and Z stops at the end of the reach instead. Within the reach nothing is made again: the post slides. When the optic changes size and the lengths it has no longer reach its height, lengths that do are chosen again.

### What the holder lets it do

An adjustable holder moves as the hardware does. Its moving plate rests on three points of the plate that stays still: a ball at one corner and the tips of two adjuster screws, each along one side from the ball. Driving a screw in pushes its side of the plate out, so the plate turns about the line through the ball and the other screw.

- **Kinematic mount.** The plates stand upright. The adjuster over the ball tips the optic; the one beside the ball tilts it left or right. The optic's Tip is the first and its Tilt the second: the front plate and that knob move, and the back plate, post and base stay where they are.
- **A sweep.** Sweep Post or Tilt from its row in the Holder section. A sweep of the Angle itself, as an older bench may have, is taken on the tilt adjuster if it is narrower than the adjuster's whole reach (the holder first seated facing the sweep's middle if it starts out of reach), and otherwise turns the holder with the optic.
- **Tilt platform, kinematic V-mount.** The plates lie flat, so the two adjusters tip the part and roll it, up to 4° either way each. Neither turns it on the bench: its Angle is its Post.
- **Rotation mount.** The ring turns in the body with the optic's roll, and with a waveplate's or polariser's axis. Its marks and numbers turn with it, and the body carries the line they are read against.

Each adjuster drives one axis, so only its knob turns. A screw is a 1/4"-80 thread, 0.3175 mm a turn, and stands 37.8 mm from the ball in a mount for a 25.4 mm optic, so one turn of a knob moves the optic 8.4 mrad (Thorlabs give 8 mrad for the KM100) and 4° takes 8.3 turns. A mount for an optic over 38 mm is the larger one: its screws stand 62.23 mm from the ball, so a turn is 5.1 mrad (Thorlabs give 5 mrad for the KM200), and it goes 3° either way. The knob moves along its screw as it turns. A knob has no mark on it, as the real one has none, so seen from above its turn does not show: the **Holder** section of the optic's panel gives each adjuster's turns from its middle. With both axes set, the tip screw is driven further by 1/cos(tilt), 0.2% at 4°, because its tip meets the tilted plate a little further out.

The plate turns about the ball, which is 18.9 mm across and 18.9 mm down from the optic's middle, in the corner of the mount's L, so the optic's middle swings as it tips and tilts: about 1 mm along the beam at 3° of tip, and the beam walks across it as on the real mount. The Position in the optic's panel is where its middle is now. An optic with no holder, or in a fixed or rotation mount, tips and turns about its own middle.

Each stands on a post, in a post holder with a knurled steel thumbscrew, on a slotted base. A new holder's base runs out across the optic's axis from the post. Its post and post holder are the pair that stands at the optic's height with the most travel up and down from there.

The posts and post holders are metric or imperial, as the bench's **Hardware** says (in the **Settings** menu). A new bench is metric. Change it and every stock holder on the bench is given a post and post holder of the other kind that reach its optic, with the optic where it was. A bench saved before the setting that stands on inch posts opens as imperial.

| Piece | Size, mm | Measured from |
|---|---|---|
| Post, metric | 12.7 across; 20, 30, 40, 50, 75, 100, 150, 200, 250 or 300 long (TR20/M to TR300/M) | Thorlabs TR series: width measured, lengths from the catalogue |
| Post, imperial | 12.7 across; 19.05, 25.4, 38.1, 50.8, 76.2, 101.6, 152.4, 203.2, 254 or 304.8 long (TR075 to TR12) | TR series, as above |
| Post holder, metric | 25.0 across; 20, 30, 40, 50, 75, 100 or 150 long (PH20/M to PH150/M) | PH series: width measured, lengths from the catalogue |
| Post holder, imperial | 25.0 across; 25.4, 38.1, 50.8, 76.2, 101.6 or 152.4 long (PH1 to PH6) | PH series, as above |
| Thumbscrew | head 14.4 across, 12.7 below the holder's top | TS25H |
| Base | 58.42 by 25.4 by 9.53, one slot | BA1S |
| Fixed mount | 30.48 wide, 10.16 thick, foot 22.1 below the optic's middle | LMR1 |
| Kinematic mount | front plate 48.64 on a side, 8.38 thick; back plate 49.91 on a side, 10.16 thick; 2.53 apart; knobs 14.7 across, 11.43 long, a 5/64" hex socket in each; screws 1/4"-80, 37.8 from the ball | KM100 |
| Kinematic mount, optics over 38 mm | front plate 74.93 on a side, 11.43 thick; back plate 76.45 on a side, 10.16 thick; 3.49 apart; screws 62.23 from the ball | KM200 |
| Rotation mount | 56.39 across, 15.49 thick; ring 49.5 across, marked every 2° and numbered every 20°; locking screw 4.17 across in the body's top | RSP1 |
| Clamping platform | platform 48.64 square, 6.35 thick; arm 12.7 wide, 9.91 deep, on a 6 mm post | KM100B, PM4 |
| Tilt platform | two plates 6.35 thick, one on the other, as the platform; under them a plate 10.16 thick, 2.53 apart, on a kinematic mount's two adjusters | KM100B, KM100 |
| V-clamp | block 19.05 along the beam, 30.48 wide, 17.27 high, a 90° V | VC1 |
| Plate holder | body 37.59 long, 22.86 wide, 20.83 high; screw 4.8 across, knob 10.4 across and 10.9 long | FP01 |
| Fibre adapter | a disc 2.54 thick across the mount's bore | SM1FC2 |

The sizes were measured from the models Thorlabs publish for those parts, for 25.4 mm optics (and the KM200 for 50.8 mm). For an optic of another size the nearer of the two is scaled with it; its bore is the optic's own diameter. The shapes are simplified: no screw holes, no counterbores, and no engraving but the rotation mount's marks and numbers. Three things are not measured: the base's slot (27.9 long from Thorlabs' table, 6.6 wide by eye), where the post holder sits on the base, and how far a mirror's face stands from its plate (1 mm). For the exact part, import the maker's file.

- The pieces are bodies, as imported ones are. Light that meets a mount, the post or the base stops there, and a beam through the optic's own aperture is not touched.
- They are made to the optic. Change its diameter or its thickness and the pieces are made again to fit.
- It is a mounted optic like any other: one part to pick, move, turn, copy and delete. **Open** beside a piece picks it alone, for its colour.
- **None** takes the stock pieces away again.

An optic too low for a post (its mount within 13.53 mm of the breadboard) gets the mount alone. One too low for the shortest post holder gets a post and holder cut to fit, made again at each height. So does one at a height between two pairs' reaches: with metric lengths a Ø25.4 mm mirror in a kinematic mount has such a gap from 61.8 to 64.5 mm.

### Assumptions

- The ball's middle and the two screws' tips lie in one plane, the back of the moving plate. The real mount seats them in a cone, a groove and a flat: the ball in the cone, the first adjuster in a groove that points at the ball, the second on the flat. The pose here is the one those seats give (the groove's line still meets its adjuster at every setting), but the seats and the springs that hold the plates together are not drawn.
- An adjuster follows its setting at once and has no backlash or play.
- A tilt platform's three plates are the KM100B's, which lie flat one over the other as drawn. Its adjusters and their places are the KM100's.
- A rotation mount's ring turns freely, locked or not. Its locking screw stands flush with the body's top (the real one is sunk 1.6 mm).
- A long body in a V-clamp has one block under its middle, lengthened with it, where two short clamps would be used.
- A steering mirror's bracket, a chopper's and the plate holder's jaws are plain blocks of about the right size, measured from no model.
- Metric and imperial hardware differ here only in the lengths of the post and post holder. The thumbscrew, the base and the mounts are drawn from the imperial parts for both.
- A post holder's bore runs down to the base's top, and the post is gripped as long as its foot is at or below the thumbscrew (12.7 mm below the holder's top). Those two set the height reach; they are not measured from a model.
- The base slides freely across the table with the optic. Its slot, its bolt and the breadboard's holes do not hold it.
- The post holder, thumbscrew and base always stand under the post. A mount or post moved by hand across the bench keeps its move when the holder is made again, and its height is always the one the holder gives it. The pieces that move with the optic (a front plate, a ring, the adjusters) always stand where the mount puts them.

## A clear object

Set **Made of** to **Glass or plastic** and choose its material (PMMA to start with, or any glass of the catalogue, with its absorption) and the object is a solid of it: a printed light pipe, a moulded lens, a cast prism, the window of a housing. A ray meets its triangles as an opaque object's do, and the triangle it meets is, there, a flat face of the glass: the ray refracts by Snell's law in 3D, each polarisation losing its Fresnel share, reflects totally inside past the critical angle and is absorbed along its way through as the material sets. A Gaussian beam goes through it as through any glass part, and the face it meets is a tipped flat face to the beam's models as well. Which side is the glass is told by the ray itself, coming from the air or from inside, so a file whose faces are wound inwards traces the same.

A clear block, an equilateral prism and a right-angle prism made as triangles bend a ray, lose its light and turn it back exactly as the same shapes made as JEKray's own parts do.

A flat face is exact. A curved one is not: a sphere of radius $$R$$ drawn with facets of width $$a$$ misses its true sag by about $$a^2/8R$$, and its normal jumps by about $$a/R$$ from one facet to the next. A light pipe or a lightguide, its light bouncing between flat walls, is as good as the file. A lens is as good as its facets: for imaging a surface must be right to a fraction of a wavelength and its slope to well under a milliradian, which for a 25 mm lens of radius 50 mm needs facets of about 0.15 mm, some 30,000 triangles a surface, far finer than a CAD export's usual chord of 0.01 to 0.1 mm. So a lens from CAD focuses as a faceted lens does, its rays scattered by the facets' steps; for an imaging lens, use JEKray's own lenses or import its prescription from a .zmx file.

## Settings

{% include jekray_params.html group="free" key="stl" %}

## Assumptions

<div class="dx-warn" markdown="1">
- Opaque and black, unless made of a glass or plastic: it neither reflects nor scatters what it stops.
- A clear object's faces are its triangles, flat and smooth, uncoated; a curved face is as true as its facets. The object must be closed (a solid, not a single sheet).
- An opaque object cuts a beam as thin screens at the depths its surface has, at most eight of them. Light that bends round its front edge into its shadow goes on as if the object ended there: the sides along its length take no more of it. No light is turned back. Its rays meet its real faces.
- An STL file's units are taken as millimetres unless set otherwise; a STEP file's are its own.
- A STEP file's solids are kept as triangles: their exact faces are not, and its curved faces are flat facets to the chord above.
</div>

## Related

- [Stops](/jek/docs/jekray/free-space/stop/), for an iris, a slit, a knife edge or an opaque disc that cuts the field too.
- [Getting started: the 3D view](/jek/docs/jekray/getting-started/#the-3d-view), for placing it.
