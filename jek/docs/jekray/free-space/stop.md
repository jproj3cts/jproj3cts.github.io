---
layout: docs
title: Stops
permalink: /jek/docs/jekray/free-space/stop/
redirect_from: /jek/docs/jekray2d/free-space/stop/
description: JEKray's stops, an iris, pinhole, slit, double slit, multiple slits, knife edge and opaque disc, acting on rays and on the diffracted field.
element: { palette: Free space, type: stop }
---

<p class="dx-lead">A stop is an opaque plate with an opening, or the reverse, an opaque disc. Each kind is a part of its own, under Apertures in the parts bar. It cuts the rays and the diffracted field alike, so diffraction from a slit or an edge comes out of the field.</p>

## The model

### The parts

Each is a plate of its outer size, set across the beam (the disc has no plate). A new one starts as in the last column.

| Part | Opening | A new one |
|---|---|---|
| Iris | a round hole of the opening's diameter | 5 mm |
| Pinhole | a small round hole in a foil | 50 µm |
| Slit | a slit of the given width, and optionally a height out of the plane | 0.1 mm wide |
| Double slit | two slits, a separation apart, centre to centre | 0.05 mm wide, 0.25 mm apart |
| Multiple slits | $$N$$ slits a pitch apart | 5, 0.1 mm wide, 0.2 mm apart |
| Knife edge | everything on one side of the edge | its edge on the axis |
| Opaque disc | the disc alone stops light, and it is open round it | 3 mm |

An offset moves the opening, the slits, the edge or the disc along the stop.

A pinhole meets the light exactly as an iris of its diameter does. To clean a beam, put it at the focus of a lens, a little wider than the spot, and read what follows in the diffracted field. Its size can be typed in micrometres: **50 um**.

Each has its own [stock holder](/jek/docs/jekray/free-space/stl/#a-stock-holder), chosen under **Holder** in its panel: an iris screws onto a post, a pinhole or a plate of slits sits in a lens mount, a knife edge is clamped by its back, and an opaque disc stands on a thin stem, which also stops the light that meets it.

A bench saved when these were one part, Stop, opens as it was, each stop named for what it is.

### Rays

A ray through an opening carries on untouched. A ray striking a blade stops there. Each ray meets the opening where it is in 3D: a fan that spreads out of the plane (hexapolar rings, a grid) is cut by an iris's round hole and a slit's height, and a line of rays in the plane by the width alone.

The panel gives the power stopped, as a share of what the sources whose light reaches the stop send out. In Rays it is counted from the rays, and so is an evenly lit source's in Gaussian beams, which has no beam: the panel then says how many (**counted from 91 rays**). A 4 mm disc of 91 even rays on a 1 mm opening reads 92.31% where the areas give 93.75%; more rays across the source bring it closer. In Gaussian beams and in the diffracted field it is worked out from the beams, each by the share of its power that lands off the opening. Light an earlier stop took is gone: the first stop's shadow goes on with the beam, turned and mirrored by the parts on the way and turned over past a focus, and the next stop takes its share of the light that is left. Two equal irises in line stop what the first alone does.

### The field

The diffracted field is multiplied by the stop's transmission, 1 in the opening and 0 on the blades:

$$
E_\text{out}(x, y) = t(x, y)\, E_\text{in}(x, y).
$$

The field after it then diffracts as it propagates, so a slit's far field is the familiar $$\mathrm{sinc}^2$$, a double slit's has its fringes, and a knife edge shows its Fresnel ripples. An iris on a round beam keeps the field round. A slit, a knife edge or anything off-centre needs the 2D field.

Where an edge falls inside a grid sample, the sample takes the mean transmission over its footprint rather than the value at its centre. A hard edge is then anti-aliased, and the grid does not ring.

A Gaussian beam's reference ray is not stopped by a blade: the beam's power is cut as the field is, and a beam that lands half on the stop is split there, the part that passes carrying on (see [Free-space optics: branches](/jek/docs/jekray/free-space/#branches)). It does not spread from the cut, and nor does its shadow: it goes on at the size it had, so a focus behind a small iris reads as small as without one. A screen it reaches says so, and the diffracted field has the spread.

## Settings

{% include jekray_params.html group="free" key="stop" %}

## Assumptions

<div class="dx-warn" markdown="1">
- The plate is infinitely thin and perfectly black: no edge diffraction from its thickness, no reflection from its blades.
- In the diffracted field the power stopped is still the Gaussian beams'. Light that has already spread from an earlier edge lands differently on the stop in the field: a screen behind it gives what the field passes.
</div>

## Related

- [Beam block](/jek/docs/jekray/free-space/block/), to end a beam.
- [Mask](/jek/docs/jekray/free-space/mask/), for any amplitude and phase written as a formula.
- [Screen](/jek/docs/jekray/free-space/screen/), to see the diffraction pattern.
