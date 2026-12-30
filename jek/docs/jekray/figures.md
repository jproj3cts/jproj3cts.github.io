---
layout: docs
title: Figures for papers, drawings and slides
permalink: /jek/docs/jekray/figures/
description: "File › Export › Figure: the bench as a journal figure (85 or 174 mm wide, white, line art in the parts' colours or black and white, names in Helvetica at a size in points, lines at least 0.5 pt, a scale bar; PDF, SVG or 600 dpi PNG), a technical drawing on an A4 or A3 sheet (to a standard scale, the parts' centres dimensioned, numbered callouts, a parts list and a title block), or a 16:9 or 4:3 slide. And the Draw palette's lines, arrows, shapes and notes for marking a figure up."
---

<p class="dx-lead"><strong>File › Export › Figure…</strong> makes the bench into a figure for where it is going: a column of a journal, a drawing to build from, or a slide. Each kind is drawn afresh for its page, not shrunk from the screen, so its words and lines come out at the sizes asked for. A preview beside the choices shows the figure as it will come down: <strong>Whole</strong>, at <strong>Full width</strong>, or at <strong>2×</strong> to read its small type. A figure is the bench seen from above, and is the same one when the 3D view is up.</p>

## Journal

White, with no breadboard holes, the parts as line art and the light in its own colour or in black (**Light**). **Parts** chooses how the parts are drawn: **In their colours** (the tool's, or the line and fill colour a part was given under **Colours** in its panel) or **Black and white**, where every part, port, fibre, wire and waveguide has black lines and white fills whatever colours it was given. Glass keeps its transparency, the light in free space keeps its colour unless **Light** is Black too, and drawings keep the colours they were made with. A fibre is a black line whether or not light is in it, and a ruler or an angle measured on the bench is black too (dark amber when the parts are in their colours). It is cut to the parts, and made the width of a column: **Single column, 85 mm** or **Double column, 174 mm** (a figure taller than 230 mm is made narrower to fit a page). The parts' names are in Helvetica at the size chosen (6 to 10 pt, 8 pt as most journals ask) whatever the bench's size, and no line is thinner than 0.5 pt, so nothing vanishes in print. Every name is that one size, even one made larger or smaller on the bench. Each is set beside its part where it is clear of the other parts and the other names: under it, over it or at either side, and further out on a crowded bench, joined to its part by a thin line. The ports' names (in, out, 1, 2) are left out unless **Port names** is set to **Shown**. A port is a small dot, and the value a fibre part shows beside its symbol on the bench (a laser's wavelength, an amplifier's gain, a modulator's frequency) is given with its name: "SOA 1 (25 dB)". **Light** can also be **Left out**, for a figure of the parts alone, and a beam that leaves the bench with nothing to meet is drawn a short way and stops.

On a crowded bench the names do not all fit beside their parts at a size that can be read. **Names** chooses what happens: **Beside the parts, numbered if crowded** (the default) switches to a number beside each part and a key under the figure when a name would lie on something or more than a fifth of them would have to be led out; **Beside the parts** and **Numbered, with a key** fix it either way; **None** leaves them out. A **scale bar** goes under it, a round length in mm.

The numbers follow the light: the source is 1, then each part in the order the light reaches it, along the rays as traced and the fibres between parts. Parts no light reaches come after, from left to right. A number is set clear of the beams and the fibres as well as the parts, with a thin line to its part when it had to go further out. In the key, parts of one name share a line ("3, 5, 8 Mirror"), and the columns are as wide as most of the names need: a longer name runs on to a second line. On a bench much taller than it is wide the key stands beside the bench when that draws the bench no smaller.

A [mounted optic](/jek/docs/jekray/free-space/stl/) is one part with one name or number: its holder's bodies are drawn and never named. Other imported bodies (a breadboard, an enclosure) are drawn and left unnamed unless **Hardware** is set to **Named, after the parts**, which numbers them last.

The light is drawn as on the bench: by default as bright as the power it carries, so a weak ghost or a stray reflection is faint and light below a ten-thousandth of the brightest source is left out. For a figure of the paths alone, untick **Fade weak rays and beams** (in the **Display** menu) first: each source's light is then drawn against its own power, not the brightest source's, so a weak source's shows as a strong one's does, and nothing is left out. A beam still dims as it is split, so on a bench whose sources are equally strong the two look the same but for the faintest reflections.

It comes down as **PDF** or **SVG**, vector (the lines stay lines at any zoom; a diffracted field, a picture on the bench, stays a picture in it), or as a **PNG at 600 dpi**. A name that sits badly can be moved on the bench first (drag it with the select tool), and the figure keeps it there when that place is clear at the figure's size. A name placed by hand gives its place up only when it stands beside another part whose name would otherwise have to be led out on a line.

## Technical drawing

An **A4** or **A3** sheet, landscape, framed, with the bench drawn to a standard scale (1:1, 1:2, 1:2.5, 1:5, 1:10 and so on: the largest the sheet holds), and:

- **Dimensions** between the parts' centres: a chain below the drawing along the bench and one at its right across it, each step in mm.
- **Callouts**: a numbered balloon for each part, led to its centre, numbered along the light as a journal figure's key is; and a **parts list** beside the drawing, each part's number, name, kind, position (x, y in mm) and angle. Without callouts the parts carry their names instead. A holder's bodies are not listed; other imported bodies are when **Hardware** is set to **Listed, after the parts**.
- A **title block**: the title (the bench's name unless you give one), the tab, the scale, the units, the sheet, the date, who drew it (optional) and that it was drawn with JEKray.

The light is drawn in grey (or in its colour: **Light**), and the parts in their colours or in black and white (**Parts**, as for a journal figure). PDF, SVG, or PNG at 300 dpi.

## Presentation

The bench as it looks on screen, in your theme, its holes and all, on a **16:9 (1920 × 1080)** or **4:3 (1600 × 1200)** slide: framed to fit, the names a size that reads from the back of a room, and a small credit line in the corner. PNG, SVG or PDF.

Exports need a free account, as the layout's do; **File › Export › Picture of the bench** still saves the bench just as it is on screen.

## Marking a figure up

**Draw** (from the switcher on the parts bar, in 2D) holds the drawing tools: Select, Node, Rectangle, Ellipse, **Line** (L), **Arrow** (W), Text (T) and the Pen. Drag with Line or Arrow for a straight line; hold Ctrl for steps of 15°. A line or any open path can end in an **arrowhead**, a **dot** or a **bar** at either end: its panel's Start and End. Right-click on empty bench for **Add a note here** (a text, ready to type) and **Add an arrow here**. Drawings are for figures: the light passes through them, and they come out in every export, figures included.
