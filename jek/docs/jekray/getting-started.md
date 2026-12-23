---
layout: docs
title: Getting started
permalink: /jek/docs/jekray/getting-started/
redirect_from: /jek/docs/jekray2d/getting-started/
description: Your first bench in JEKray, the parts of the window, the 3D view, sweeps, and saving and sharing your work.
---

<p class="dx-lead">A first bench (a laser, a lens and a screen), then a tour of the window, the 3D view, sweeps, and how to keep and share what you make.</p>

## A first bench

1. Open [JEKray](/jek/tools/jekray.html). A new bench is empty; if it isn't, choose **File › New bench** (which clears the parts and the notes and puts the settings under **Settings › Bench settings…** back to a new bench's, but for the snap; the light model stays as you have it).
2. Click **+ Add**, the first button of the parts rail across the top of the bench (or press **A**), choose **Source**, and click the bench to place it. A fan of rays leaves it to the right.
3. Add a **Lens** about 50 mm to the right of the source, and a **Screen** beyond it, facing back towards the light.
4. Drag the screen along the beam. Its panel on the right shows the spot it records, smallest at the lens's focus.

<div class="dx-tip" markdown="1">
Every bench in the **Examples** gallery works. Open one, change it, and press **Ctrl+Z** to undo. Your own bench comes back with Undo after an example has replaced it.
</div>

## The window

**The bench** is the large area under the bar: warm paper in the Light theme, the dark anodised breadboard in Dark, where the whole page, its menus, panels, plots and designers, goes dark too (**View › Display… › Theme**, which also has *As the computer is set*; it is yours, kept in this browser, so a bench opens in your theme whoever made it). Drag a part to move it, drag its round handle to turn it, and scroll to zoom. A part dragged near another lines up with it, across or up, or with a beam's line, a faint guide showing it (hold Shift to drag freely). Drag on empty bench to select several parts with a box: their panel arranges them, and **Set them all** sets a shared setting (the height, the facing, a diameter, a wavelength) on every one. Right-click for a menu of what you can do with what is under the pointer.

**Panning in 2D and 3D.** With no part selected, press the arrow keys to move the camera left, right, up or down on screen. Hold a key to keep moving. With parts selected, the arrows nudge them. Hold **Space** while pressing an arrow to pan without moving the parts.

**Names and colours.** Right-click a part for **Edit name**, **Move its name** (then drag the name; **Put the name back** undoes it) and **Colours…**, which opens the part's line and fill colours in its panel.

**Suppressing a part.** Right-click a part (or several selected) and choose **Suppress** to take it out of the bench until you want it back, as a CAD program suppresses a feature: it is not drawn, in 2D or 3D, a click does not pick it, and nothing on the bench meets it. The light passes where it stood, and the fibres and wires plugged into it are left as they are but count as unplugged at its end, so the network and the circuits work as if it were not there. Every readout, sweep, the optimiser and File › Export › Data leave it out. The Bench panel's list keeps it, its name struck through: click it to see its panel, or right-click it and choose **Unsuppress**, and it is back with its fibres and settings as they were. Each Suppress and Unsuppress is one step for **Undo**, and the file and share links keep it suppressed. The eye beside a part in the same list only hides it: the light still meets a hidden part. In a script, `J.suppress('Mirror')` and `J.suppress('Mirror', false)` do the same, as does `J.set('Mirror', { suppressed: true })`.

**The parts rail** runs across the top of the bench, from its left. Its first button, **+ Add**, opens every part with a search (or press **A**): by name or by what it does (*focus*, *split*, *measure power*, *frequency doubling*). Then every palette's groups of parts, as small icons, a line between palettes and each in its palette's colour: **Free space** (sources and detectors, mirrors, lenses, and so on), **Fibre**, **Circuits** (sources, amplifiers, filters, scopes) and **RF** (millimetre-wave horns, lenses and mesh filters); click one for its parts. The switcher after **+ Add** changes the bar's mode: **Parts**, **Draw** in 2D (drawing tools for figures: lines, arrows, shapes, text; right-click empty bench to add a note or an arrow there) or **Model** in 3D; **+ Add**'s **Recent** tab has the parts you added lately. The bench's tabs are at its bottom left, **+** making another.

**The panel** on the right shows whatever is selected. With nothing selected it shows the whole bench: its parts, notes and settings. A panel's sections fold under their headings, and the longer explanations sit under **About this part** at the foot. The pin at its top keeps it open while you select other things; **×** closes it (**View › Side panel** brings it back).

**A part's colours.** Every part's panel has a **Colours** section, folded until you open it: a **Line colour** and a **Fill colour**. The line colour draws every line of the part, and the words in its body (a fibre component's "1550 nm"); the fill colour draws its body, as see-through as it was, so glass stays clear. **Default** takes a colour away and the part is drawn as before. With several parts selected the same two rows set them all. The colours are kept in the file and come out in every export of the bench (the layout and [Export figure](/jek/docs/jekray/figures/)). They do not change the part's name, its ports, the outline of a selected part or the light. In the 3D view the parts' bodies keep the tool's colours. A fibre or a wire has a **Line colour** of its own as well: click the fibre and it is in its panel, under how it is routed. The light inside a fibre keeps its own colour.

**The bar** along the top holds the menus: **File** (opening, saving, importing and exporting), **Edit**, **View** (how you look at the bench; **Display…** holds the names, the theme, the grid holes and the rail), **Settings** (the light model, the accuracy and the bench's settings, all kept with the bench), **Tools** (measuring, the Optics and Coating designers, Scripts and part packs), **Sweeps** and **Help**, then icons for Undo, Redo, Fit view, Measure and Search (in 3D, and Fly, the mouse's way and a picture of the view), the bench's name in the middle (centred on the page when the bar is wide enough), and **Share**, **Save**, Examples, the quote cart and your account at the right. **Save** shows a dot when the bench has changed since it was opened or saved. **Ctrl+K** (or the magnifier) searches every command in the menus by its words, and the parts by their names and what they do: type *export*, *3D* or *measure power* and press Enter. The menus answer the keyboard too: Down opens one, Up and Down walk it, Left and Right move to the next menu. **File › Open recent** lists the files, examples and cloud benches opened lately. On a phone the bar is one row: the name, **+**, **Save** and **⋯**, a menu holding the rest.

**The light model** is set for the whole bench in **Settings › Bench settings**, and in the **Settings** menu: **Rays**, **Gaussian beams** or **Diffracted field (slower)**, one at a time. The one chosen is what is drawn and what every part reads (see [the light model](/jek/docs/jekray/free-space/#the-light-model)). Bench settings also holds the snap while dragging, metric or imperial hardware, and how far each ray is followed. The Bench panel (the tab half way up the bench's left edge) lists the parts and counts the rays. The field's intensity scale is linear, or logarithmic over 30 or 60 dB. **Fade weak rays and beams** (on for every bench) draws each ray and each Gaussian beam's envelope as bright as the power it carries, against the brightest source on the bench, on a log scale over four decades: a sixteenth of that power is still plain, a five-thousandth has all but gone, and below a ten-thousandth nothing is drawn. So light fades as a splitter, a filter, a polariser or a fibre's coupling takes it, and light made inside a part (a crystal's second harmonic, an amplifier's output) brightens and dims with the power the part makes. It does not change the diffracted field or a particle's glow. Untick it to draw every ray and beam at full strength, each source's against its own brightest ray, for figures of the geometry alone. **View › Display… › How the rays look…** has the rest; it is with the experimental features for now (**Experimental features…** in JEKsuite’s account menu), and a bench that has those settings keeps them either way. **Fading trails** leaves where the rays were, fading a third with each change, while the light changes (a sweep playing, a part dragged): for recordings. Where rays of different colours cross, their colours add, as light does on the dark bench (red and green make yellow); on the light bench they are drawn over one another.

**Ray width** (Bench › Light) draws the rays 2, 3 or 4 pixels wide instead of the fine 1.2, at any zoom, and **Rays glow** gives each a soft halo: for recordings and for phones, and they make the faint ghost reflections easy to see.

**A group can turn.** Select a group (Ctrl+G groups what is selected) and, under **Turn the group**, choose the part it turns about: its **Spin** (°) turns the rest of the group round that part's centre, their angles with them. Give Spin a sweep from 0 to 360 and play it: a lighthouse's lenses round their lamp, a polygon scanner's mirrors, a disco ball.

**Names on the bench** grow and shrink with the zoom, as parts do, and stay a gap apart along a row. **View › Display… › A fixed size on screen** keeps them one size however far you zoom (the size is kept with the bench); a figure's export still sizes them for the figure.

## The 3D view

For a first go, take the tour under **Help › Tours and exercises › Build a periscope in 3D**: it builds a periscope step by step, tipping two mirrors with their rings. **Help › Tours and exercises › Exercises** has eleven short exercises on ready-made benches, from aiming a mirror to fixing a fibre's polarisation: each says what to reach, reads it as you go, has two hints, and lets you change only the settings it is about until you leave it. Under them, **Challenges** lists the puzzles from our Instagram reels, newest first (“Can you hit the pinhole?”): the same checks and hints, but no lesson, and kept apart so they do not get in the course's way.

A bench opens in **2D**, the bench from above; the **2D / 3D** switch at the bench's bottom right (or **View › 3D view**) changes between it and **3D**, for each tab, and a tab stays in the view chosen for the visit. A share link made in 3D opens in 3D. Every part sits at the beam height, 75 mm above a breadboard, and is built from its own numbers: a lens from its surfaces, a mirror from its curvature. The light is drawn as the trace has it: rays as lines, Gaussian beams as tubes as wide as the beam, in the bench plane and out of it. The diffracted field glows along each beam, each point showing the irradiance summed along that line of sight against the key at the bottom left; point at it to read the value. A tight focus is far brighter than its beam, so choose 60 dB to see both. On a slow computer, untick the field.

| Mouse (the default) | Trackpad |
|---|---|
| Right-drag: turn | Drag: turn |
| Middle-drag, or Ctrl+right-drag: pan | Shift-drag, right-drag or two-finger scroll: pan |
| Scroll: zoom about the pointer | Pinch, or Ctrl+scroll: zoom |
| Click: select (Shift adds); again: its rings; again: no handles | Click: select (Shift adds); again: its rings; again: no handles |
| Drag a part: move it | Drag a part: move it |
| Drag an arrow or a ring: move or turn it | Drag an arrow or a ring: move or turn it |
| Right-click: the bench's menu | Right-click: the bench's menu |

Choose between them with the mouse icon in the bar (in 3D), pressed for a trackpad. On a touch screen one finger turns, two pan and pinch to zoom. **F** fits the view, **Z** zooms to the selection, and **Shift+1** to **Shift+7** give the front, back, left, right, top, bottom and isometric views, as does clicking a face, edge or corner of the view cube. The camera icon saves the view as a picture, and **View › In 3D › Names in 3D** shows or hides the parts' names. The eye beside each part in the Bench panel's list hides it in 3D, to see past a housing; the light still meets it.

**Arranging parts.** Drag a part to slide it across the table, snapped to the grid as in 2D; a selection moves together. The right-click menu is the same as in 2D. A part added from **+ Add** lands where the view is looking, one dragged from the rail where it is dropped. Mounts, posts and housings come in as .stl or STEP files: **File › Import › An object (.stl, .step)…**, or drop the file on the bench. Each is an opaque [STL object](/jek/docs/jekray/free-space/stl/) that stops the light.

**Moving a part along x, y and up.** Click a part and three double-ended arrows appear: orange along the bench's x, green along its y, blue straight up. Drag an arrow to move the part along it alone, snapped to the grid (up in 0.5 mm steps, Shift for 0.1 mm), or type **X**, **Y** and **z** in its panel, each sweepable. The light follows a part's height: a part above or below the beam is missed, and a lens or curved mirror met off its centre turns the beam up or down (see [Heights](/jek/docs/jekray/free-space/#heights)). On the 2D bench a part not at beam height shows by how much under its name.

**Turning a part about its three axes.** Click the part again for three rings, each the colour of the axis it turns about (each is drawn as the arc of its circle that faces you, with a dot to take hold of; a third click puts the handles away, so nothing lies over the part, and a fourth brings the arrows back):

- the blue ring, flat round the part, turns it to face another way (its **Angle**);
- the green ring tips it up or down about its own across axis, as a kinematic mount's vertical knob does (**Tip**);
- the orange ring rolls it about its own axis, right-handed (**Roll**): a cylindrical lens at 45°, a Dove prism, a waveplate's axis.

Drag a ring by its dot or anywhere on it; Shift turns in 15° steps and Alt a tenth as fast. Click the part a third time for its arrows again. Two mirrors tipped 45°, one over the other, make a periscope; a tipped source sends its light up at that angle. A tipped or rolled part shows by how much under its name in 2D.

The 3D view is a view of the same bench: select a part and its panel opens as usual, and anything changed there shows at once. Free-space parts are drawn at their height. Fibre components, circuit parts and chips stand on the table, each a box with its symbol from the bench on its top, except those drawn as the thing they are: a polarisation controller as a base with three paddles turned to its settings, a coupler, splitter or WDM as a fused coupler's steel tube with its pigtails, the circuit filters and attenuators as steel barrels with a connector at each end, a node as a BNC tee, and the instruments (oscilloscope, spectrum analyser, lock-in, signal generator, DC and noise sources, DAQ, fibre laser, OSA) as benchtop cases with a front panel, a screen where they have one, and knobs; a fibre 10 m or longer is wound on a spool at its real size; fibre components and instruments are drawn at a typical real size for their kind, on the bench too (see [Fibre](/jek/docs/jekray/fibre/)), a ferrule out of each fibre port and a pin out of each electrical one; their fibres (in their jacket's colour, yellow for single-mode, orange for multimode and blue for polarisation-maintaining, or a fibre's own line colour, the same on the 2D bench; the light in a fibre is not drawn, its readouts give what it carries), wires (gold on the bench, black coax in 3D, with a connector and boot over each pin; a fibre leaves each part through a black strain-relief boot, and one with PC, APC or flat-cleaved connectors has a connector body and a boot at each end, green for APC and blue for PC, as connectors are coded; a cable runs straight out of each end for 10 mm and bends no tighter than 15 mm, as a real one does, which is drawn only and does not change the light (a fibre's bend loss is its own Bend setting)) and waveguides (green) follow their routes on the bench, lying on the table and rising to each port. Such a part moves across the table as any part does, but does not lift or tip. Drawings show in 2D only. The parts' names are off to start with: **View › In 3D › Names in 3D** shows them. The diffracted field is drawn there by its brightness alone, in one ramp of colours; **View › In 3D › True colour field in 3D** draws it in the light's own colours instead, each wavelength's field in its colour and added where they overlap, so white light through a prism fans out from red to blue. It is kept with the bench.

**What parts look like in 3D** follows from what they are made of, by the same figures the light is traced with.

| Part | What is drawn | From |
|---|---|---|
| Grating | The room's light spread into colours across its face, changing as the view turns | Its lines per mm: the grating equation for each of the view's lights |
| A face with a layer stack or a band coating (lens, beam splitter cube) | The colour the coating reflects, which moves towards the blue as the face is seen at a steeper angle | The coating's reflectance across the visible, at the angle it is seen at |
| A mirror-coated lens face | Gold, silver or aluminium | The metal's reflectance by wavelength |
| Filter, dichroic mirror | Glass the colour of what it passes; a dichroic's faces the colour of what it sends back | Its transmission |
| Silicon and germanium optics | Grey mirrors (they pass only the infrared) | The material |
| Zinc selenide, calcium fluoride | Clear yellow-orange; water-clear | The material |
| Photodetector | A silicon diode's blue-violet face; any other dark grey | Its material |
| Vapour cell | A glow along each beam through it, in the line's colour, brightest where a beam enters a thick vapour | The share of that beam the atoms absorb |
| Nonlinear crystal | The harmonic's colour coming up along the crystal and joining the beam that leaves | The harmonic made by the crystal up to each depth |
| Gain medium | The crystal's colour (Nd:YAG, Ti:sapphire, Yb:YAG); a glow where its line reaches the visible (none for Nd:YAG's 1064 nm), brighter with more gain | Its crystal, its line and its small-signal gain |
| Stock holders | Black anodised mounts and bases, ground steel posts, adjusters and screws | |

The colours of the room's light are those of the 3D view's own lamps, so they are a guide to the eye and no measurement: read a coating's reflectance in its panel, and a cell's absorption from a detector.

**A part's settings are a table.** Each setting is a row: its name, its value, its unit and its sweep button. A value reads as plain text until you point at it or click it, when it becomes a box to type in; Enter and the up and down arrows move from row to row. A setting still at a new part's value is dimmed, so what you have changed stands out. A choice shows what is chosen, with its list behind it, and a setting that is on or off has its tick at the right. Hold the pointer over a name for what it means.

Some rows are in italics and cannot be typed: they are figures worked out from the settings above them, such as a curved mirror's focal length, a grating's groove spacing or a fibre's acceptance angle. Figures that depend on the light reaching the part are under **Readout**, in the same rows.

A part with readings of the light has tabs under its place on the bench (a screen's Rays, Aberrations, Diffraction and Pulse). The first tab holds its settings; each of the others starts with its own plot, with **PNG**, **CSV** and **All screen data (CSV)** beside it to save the picture, the plot's numbers, or everything the part records. At the foot of every panel are **Duplicate** and **Delete**, and **Design…** for a lens, mirror or window that can be opened in the Optics designer.

## Settings and sweeps

Every number in a panel can be typed or dragged. Beside most is the sweep button, **∿**: it moves the value back and forth over a range, and the bench follows as it plays. A number typed reaches the bench once you pause typing (about a seventh of a second) or press Enter, so typing never waits on a slow bench. An entry that does not read as a whole number, such as `12,5` or `5+5`, is refused: the old value stays and a line at the box says why (use a point for decimals). A number past what a setting can take is brought to its limit, and the box says what that is. Escape leaves a box, and Ctrl+Z in one you have not typed in undoes the last change to the bench. Pressing ∿ sweeps the number and opens the **Sweeps** panel along the bottom of the bench at its row, where its range, steps, waveform, rate and phase are set and it is played; ∿ stays lit while the number is swept, and pressing it again takes you back to its row. That is the quickest way to see how a system depends on one thing. A sweep plays the bench as it is set up: with the diffracted field shown, it plays at once while the field is worked out for its steps under a progress bar, and adds the field to every step at once when it is ready; a Particle's scattered light is added the same way ([Sweeps](/jek/docs/jekray/concepts/#sweeps)). The **Sweeps** menu plays and pauses every sweep, and holds **Optimise the bench…** and **Tolerance the bench…**, an optimiser and a Monte Carlo study over the swept values.

**Every sweep on the bench is listed in the Bench panel**, under the parts: the part and the value, the range and the rate. The triangle beside one plays it and the bars pause it; **Play all** and **Zero phases** are in the list's heading (and in the **Sweeps** menu). Click a sweep's name to open it in its part's panel, and the cross at the end of its row to remove it.

## Saving and sharing

- **Autosave.** Your bench is kept in this browser as you work, signed in or not, so closing the tab loses nothing. **File › Open recent › Earlier versions** has the copies kept along the way.
- **File › Save** (or **Save** on the bar) saves a file you can open again anywhere. It needs a free account.
- **Share** (on the bar, or **File › Copy a share link**) makes a short link to the bench as it is now, and an embed code for a web page. A free account keeps three links at once; JEKrayPro any number. Anyone who opens the link sees your bench, with no account needed. The link is a snapshot: changing the bench afterwards does not change what it opens, so share again for a new one (sharing again with only the zoom or the selection changed gives the same link). A copy is kept with your account until you delete the link, from the same dialog or from **My links** on [JEKsuite](/jek/docs/jekray/jeksuite/), where your links are listed with how often each has been opened.
- **File › Export › Figure…** makes a [figure](/jek/docs/jekray/figures/) for a journal (85 or 174 mm, line art, set point sizes), a technical drawing (dimensions, callouts, parts list, title block) or a slide. **File › Export › Picture of the bench** saves a PNG, SVG or PDF of the whole bench, or of what is on the screen now (its name then ends “- view”; in 3D it is the 3D view, as a PNG). Exports (these, the 3D view's picture, plots' PNG and CSV, a screen's data, .zmx and CAD files) need a free account; saving the bench as a .jekray file does not.
- With JEKrayPro, benches can be saved to your account, with version history, forks and team workspaces. They are all on [JEKsuite](/jek/docs/jekray/jeksuite/), with the benches of the other JEK apps, your account and your teams. The JEKsuite mark at the far left of the bar opens it in its own tab.

## Where to go next

- [Concepts](/jek/docs/jekray/concepts/): coordinates, units and the ideas the rest of these pages use.
- [Free-space optics](/jek/docs/jekray/free-space/): how rays, beams and fields are worked out.
- [RF and millimetre waves](/jek/docs/jekray/rf/): the same bench from 1 GHz to 3 THz, with horns and RF lenses.
- [Optics designer](/jek/docs/jekray/lens-design/) and [Coating designer](/jek/docs/jekray/jekfilm/): JEKray's designers, each in a tab of its own; RF is [JEKrf](/jek/docs/jekray/rf/)'s.
- The [FAQ](/jek/docs/jekray/faq/), for common questions.
