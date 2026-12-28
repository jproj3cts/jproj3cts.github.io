---
layout: docs
title: Isolator
permalink: /jek/docs/jekray/free-space/isolator/
redirect_from: /jek/docs/jekray2d/free-space/isolator/
description: The JEKray optical isolator, a polariser, a 45° Faraday rotator and a second polariser, passing light one way only.
element: { palette: Free space, type: isolator }
---

<p class="dx-lead">An optical isolator passes light travelling one way and blocks light travelling back. It is a polariser, a 45° Faraday rotator and a second polariser at 45° to the first, met in the order the light meets them.</p>

## The model

The isolator's angle is its forward direction. With its input polariser at $$\theta$$ from p, its parts are, in the light's frame:

- an input polariser $$P_1$$ along $$\theta$$;
- a Faraday rotator $$R(\pm 45°)$$, non-reciprocal (see [Faraday rotator](/jek/docs/jekray/free-space/faraday/));
- an output polariser $$P_2$$ along $$\theta + 45°$$.

Forwards, light meets them in that order:

$$
J_\text{fwd} = P_2\, R(45°)\, P_1.
$$

Light polarised along the input polariser turns by 45° onto the output polariser's axis, and passes. Backwards, the light meets the parts in the opposite order: $$P_2$$, then the rotator, then $$P_1$$. The rotator turns the light a further 45° the same way in the lab, rather than turning it back, so the light arrives at 90° to the input polariser, which blocks it. In the returning light's own frame, the rotation and the polarisers' angles all change sign, which is how the tracer works it out.

The polarisers are not perfect. Each leaks the field across its axis in amplitude

$$
\epsilon = 10^{-X/20},
$$

for an extinction of $$X$$ dB, so the isolation is finite, as in a real one.

An isolator rolled about its axis by its **Roll** turns both its polarisers with it, as a rolled [polariser](/jek/docs/jekray/free-space/polariser/) does. The rotation in between is the same however it is rolled.

## Its housing

The three stand in a black tube, from the **Aperture** out to the **Outer diameter**, met by the light as the [Faraday rotator's](/jek/docs/jekray/free-space/faraday/#its-housing) is. A new isolator has a 5 mm aperture in a tube 30 mm across and 45 mm long. A beam wider than the aperture loses what falls outside it, both ways, so none of that light gets round to the laser. Light beyond the outer diameter goes past.

## Settings

{% include jekray_params.html group="free" key="isolator" %}

## Assumptions

<div class="dx-warn" markdown="1">
- The rotation is exactly 45° at every wavelength.
- The isolator is polarisation-dependent: unpolarised light loses half its power forwards. A polarisation-independent isolator (with walk-off crystals) is not modelled as one part.
- Its polarisers and its rotator act at one plane, the middle of the housing, and have no loss of their own beyond what the polarisers stop.
- The housing is black: it reflects and scatters nothing.
</div>

## Related

- [Faraday rotator](/jek/docs/jekray/free-space/faraday/).
- The [fibre isolator](/jek/docs/jekray/fibre/isolator/), the same idea in a fibre network.
