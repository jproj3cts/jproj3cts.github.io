---
layout: docs
title: Beam sampler
permalink: /jek/docs/jekray/free-space/beam-sampler/
description: The JEKray beam sampler, a wedged window with a bare front face and an anti-reflection coated back, for taking a few percent of a beam to a monitor.
element: { palette: Free space, type: prism }
---

<p class="dx-lead">A wedged window. Its front face is bare glass and takes off a few percent of a beam. Its back face is anti-reflection coated, and turned by the wedge so that the little it does reflect goes another way.</p>

It is in the Splitting and polarisation group. It is a [prism](/jek/docs/jekray/free-space/prism/) part of the Window shape, and any window can be given the same settings.

## The model

Light meets both faces and the glass between them, as it does any prism's. What the front face takes off is its Fresnel reflection, which depends on the angle and the polarisation. For fused silica at 633 nm and 45° that is 8.2 % of s and 0.7 % of p, so turn the polarisation and the sample changes.

The wedge $$w$$ turns the back face about its middle. With $$\theta_t$$ the angle inside the glass, what the back face reflects leaves the front one at

$$
\sin\theta = n\sin(\theta_t \pm 2w),
$$

and the light that passes is turned a little too, about $$(n-1)w$$ near square on.

A window's weak reflections are followed only when the bench's Ghosts setting is on. A sampler's front reflection is always followed; its back one is a ghost, so turn Ghosts on to see it.

## Settings

The window's height, thickness and glass, and:

- **Wedge**: the angle between its faces. 0.5° on a new sampler.
- **Weak front reflection**: always followed, on a sampler.
- **Front coating** and **Back coating**: each face its own. *Coat both faces alike* goes back to one coating for both.

## Assumptions

<div class="dx-warn" markdown="1">
- A new sampler's back coating reflects 0.5 % at every wavelength and angle. Choose a layer stack or a coating from JEKfilm for a real one.
- The wedge lies in the plane of the bench.
</div>

## Related

- [Pellicle](/jek/docs/jekray/free-space/pellicle/), a membrane with no ghost and no shift.
