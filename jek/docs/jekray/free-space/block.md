---
layout: docs
title: Beam block
permalink: /jek/docs/jekray/free-space/block/
description: The JEKray beam block, a stack of blackened blades that stops all the light that meets it.
element: { palette: Free space, type: block }
---

<p class="dx-lead">A beam block stops a beam you have finished with. It is a stack of blackened blades between two black plates, as the ones sold for the optical table are.</p>

## The model

The block is an opaque solid: the blades, the two plates, the rivets and the screw. Rays, Gaussian beams and the diffracted field stop where they meet it, on any side. A beam that overlaps its edge loses that part, and the rest goes on with the shadow in it, spreading as the diffraction makes it.

The panel gives the power stopped, as a share of what the sources whose light reaches it send out.

## Settings

{% include jekray_params.html group="free" key="block" %}

## In 3D

It can stand on a post in a post holder: choose a mount in its panel.

## Assumptions

<div class="dx-warn" markdown="1">
- The block is perfectly black: it reflects and scatters nothing.
- It takes any power without heating.
</div>

## Related

- [Stops](/jek/docs/jekray/free-space/stop/), for an iris, a slit, a knife edge or an opaque disc in the beam.
