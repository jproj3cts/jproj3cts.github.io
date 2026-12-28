---
layout: docs
title: QPD
permalink: /jek/docs/jekray/free-space/qpd/
description: The JEKray quadrant photodiode (QPD), four photodiodes in one disc with a gap between them, reading a beam's position as X, Y and sum outputs.
element: { palette: Free space, type: detector }
---

<p class="dx-lead">A quadrant photodiode: one disc of photodiode in four quarters, a narrow insensitive gap between them, each quarter with its own amplifier. Its three outputs are X (right less left), Y (top less bottom) and the sum, so it reads where a beam lands: an optical lever, a beam-pointing monitor, a trapped particle's place.</p>

It is in the Detectors group beside the Photodetector and the Photodiode. It stands in the same housing as the Photodetector, with its three BNC outputs, X, Y and the sum, in a row across its back and its power socket on its top.

## The model

### Its quarters

Each quarter takes in $$\lvert E\rvert^2$$ over its part of the disc, as a [Photodetector](/jek/docs/jekray/free-space/detector/) takes in the whole: the Gaussian beams that reach it rebuilt on its face as fields, beams of one launch added as fields, ray fans ray by ray, and a particle's scattered light with its interference with the beam. The gap $$g$$ between the quarters, a cross through the middle of the face, takes in nothing. A cell of a beam's field that the gap runs through counts for each side by how much of it lies there.

Right and left are across the face in the bench plane, as you look at the face from the light; top and bottom are up and down. With the quarters' photocurrents $$I_\text{RT}, I_\text{LT}, I_\text{LB}, I_\text{RB}$$, each at the responsivity of the light on it, and each through its own transimpedance amplifier of gain $$G$$:

$$
V_X = G\,(I_\text{RT} + I_\text{RB} - I_\text{LT} - I_\text{LB}), \quad
V_Y = G\,(I_\text{RT} + I_\text{LT} - I_\text{LB} - I_\text{RB}), \quad
V_\Sigma = G\,(I_\text{RT} + I_\text{LT} + I_\text{LB} + I_\text{RB}).
$$

For a Gaussian beam of radius $$w$$ landing a distance $$d$$ right of the middle, the light right of the gap is $$\tfrac12\operatorname{erfc}\!\big(\sqrt2\,(g/2 - d)/w\big)$$ of the beam's and the light left of it $$\tfrac12\operatorname{erfc}\!\big(\sqrt2\,(g/2 + d)/w\big)$$. So $$V_X/V_\Sigma$$ follows the beam's place, nearly in proportion within a fraction of $$w$$ of the middle, and the gap takes a share from the sum.

The readout gives each output in volts and the light it adds in mW, and X and Y as shares of the sum.

### Noise

Each output carries all four quarters' noise: shot noise on their photocurrents and dark currents, and each amplifier's feedback resistor and input current noise, over the noise bandwidth $$B_n = \tfrac{\pi}{2}B$$:

$$
\overline{i_n^2} = 2q\,\big(I_\Sigma + 4 I_\text{dark}\big)B_n + 4\left(\frac{4kTB_n}{G} + i_a^2 B_n\right).
$$

### Electrical outputs

The three outputs are electrical ports, X, Y and Sum, which can be wired to the [electronics](/jek/docs/jekray/electronics/): a lock-in to read a nodding beam, a scope, or a feedback loop. Beat notes on the light reach each output as its quarters add them.

## Settings

{% include jekray_params.html group="free" key="detector" %}

## Assumptions

<div class="dx-warn" markdown="1">
- The quarters' amplifiers are alike, linear up to the output limit, each a single pole in frequency; the outputs are their sum and differences at unity gain.
- The gap is a cross of the width set, insensitive; the quarters have no crosstalk.
- A ray of a fan has no width: one landing exactly on a dividing line (as every ray in the bench plane does on the line between top and bottom) counts half to each side, and one inside the gap counts for neither.
- Behind a cavity, read from the cavity's solved field, the quarters are not taken apart: the sum is the whole disc's, and X and Y read nothing.
- The housing is the Photodetector's.
- A particle's scattered light of several colours counts in each quarter at those colours' responsivity taken together. Beams and rays count at their own.
</div>

## Related

- [Photodetector](/jek/docs/jekray/free-space/detector/), the one-piece diode.
- [Scattering by a particle](/jek/docs/jekray/free-space/scattering/), whose place a QPD reads behind a collection lens.
- [Steering mirror](/jek/docs/jekray/free-space/mirror/), driven from the electronics, which a QPD can watch.
