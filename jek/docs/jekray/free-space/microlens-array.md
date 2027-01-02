---
layout: docs
title: Microlens array
permalink: /jek/docs/jekray/free-space/microlens-array/
description: The JEKray microlens array, a plate whose front face is small lenses side by side on square cells, each making its own spot.
element: { palette: Free space, type: prism }
---

<p class="dx-lead">A plate whose front face is the same small lens over and over, on square cells with no gap between them. Each lenslet focuses the light that falls on it to its own spot.</p>

It is in the Filters and dispersion group. It is a [prism](/jek/docs/jekray/free-space/prism/) part of the Window shape, with lenslets on the face towards its angle.

## The model

One lenslet sits on the middle of the face. Each has the height of a conic of radius $$R$$ about its own middle, so neighbours meet at the same height along the edge they share, in a crease. Rays refract at the lenslet they land on, by its own slope there. In the diffracted field the light takes the path the glass gives it at every point, so spots have the size a square lenslet diffracts them to, and neighbours' light interferes.

A lenslet's focal length is $$f = R/(n-1)$$. Light tilted by $$\theta$$ moves every spot by $$f\tan\theta$$.

## Settings

- **Pitch**: from one lenslet to the next.
- **Radius** and **Conic**: each lenslet's. A radius under 0 is a dimple, which spreads the light.
- **Focal length**, **Focal ratio** and **Lenslets across** are worked out from these.

## Assumptions

<div class="dx-warn" markdown="1">
- With Gaussian beams, a beam wider than a lenslet stays one beam: it takes the mean tilt of the face under it, and no spots form. Use rays or the diffracted field to see them.
- In the diffracted field, a fine pitch across a wide beam needs a fine grid. At a grid of 512, a beam of 0.8 mm radius on lenslets 0.3 mm apart keeps 99.4 % of its power past the array.
- The creases are perfectly sharp, and there is no gap between lenslets.
</div>

## Related

- [Wavefront sensor](/jek/docs/jekray/free-space/wavefront-sensor/), a microlens array over a camera's pixels.
