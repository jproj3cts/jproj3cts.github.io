---
layout: docs
title: Gain medium
permalink: /jek/docs/jekray/free-space/gain/
redirect_from: /jek/docs/jekray2d/free-space/gain/
description: The JEKray gain medium, a thin saturable gain sheet with a Lorentzian line, which makes a cavity a laser.
element: { palette: Free space, type: gain }
---

<p class="dx-lead">A thin sheet of gain with a Lorentzian line. Put it in a cavity: if its gain beats the round-trip loss the cavity lases, and above threshold it settles at the power where the saturated gain balances the loss, and its output leaves each partly transmitting mirror as a beam.</p>

## The model

### Small-signal gain

The sheet amplifies the power of light crossing it by its single-pass gain, $$g_0$$ at the line centre $$\lambda_c$$, falling to 1 off the line with a Lorentzian of width $$\Delta\lambda$$:

$$
G_0(\lambda) = 1 + \frac{g_0 - 1}{1 + u^2}, \qquad u = \frac{2(\lambda - \lambda_c)}{\Delta\lambda}.
$$

The pump sets $$g_0$$. The sheet multiplies each ray's field by $$\sqrt{G}$$.

### In a cavity

The cavity is found from the light's own path (see [Free-space optics: cavities](/jek/docs/jekray/free-space/#cavities)). Its round-trip passive loss is what a pilot beam lost round the loop, less what the gain gave it. The small-signal gain against that loss says whether it lases. A weak seed source at the lasing wavelength, aimed along the cavity, is what lets the cavity be found: with no source on it, the bench's panel says so, and the gain's own readout is at its line centre.

### Saturation

Above threshold, each gain sheet saturates as a homogeneous medium does with every pass at once (Rigrod, 1965). Through it $$I_+ I_-$$ is constant, so every pass sees the same gain $$G$$:

$$
\ln G = \ln G_0 - \frac{(G - 1)\,S}{P_\text{sat}}, \qquad P_\text{sat} = \frac{I_\text{sat}\,\pi w^2}{2},
$$

with $$S$$ the power entering it summed over its passes, and $$w$$ the cavity mode's radius at the sheet. Walking the loop with the mirrors' reflectances gives $$S$$ for a power $$X$$ on the output coupler, and $$X$$ is where the round trip is one. The saturated gain then applies across the whole line, as the log of the small-signal gain scaled down: a homogeneous line.

The cavity lases in the polarisation that loses least. The pilot goes round in the seed's polarisation, so two probes (no power, not drawn) follow its path once round, one s and one p, and where each comes back gives the round trip's Jones matrix; its eigenvector with the larger eigenvalue is the polarisation the laser takes, and that eigenvalue its loss. A window at Brewster's angle costs p nothing, so the cavity lases in p whatever the seed's polarisation. Finesse, line width, build-up and the modes' losses on the Cavity card are the cavity's own, without the gain, and are read in the seed's polarisation. Below threshold the card also gives the round-trip power kept with the gain, and the seed's light built up in it.

The light in the cavity is then traced once round the loop: it leaves the output coupler inwards with the power the steady state has there, as the cavity's own mode, and meets each part as any light does, each gain sheet at its saturated gain, so the round trip comes back to one. It is drawn at the power circulating inside, many times the output. Below threshold there is only the seed's light, and it is drawn faint, against 1 mW or more. What leaves each partly transmitting mirror is the light that comes through it, the power arriving there times its transmission; back at the output coupler, what it reflects is the next round trip, where the trace began.

To see how the laser's power goes with a setting, scan the setting with the reading on one of the cavity's mirrors and **Measured with** at **Laser**: the output through that mirror and the power circulating, in mW, both 0 below threshold. A mirror's *Power received (% of its sources)* counts the light circulating as one of its sources, so it hardly moves above threshold; *Power received (mW)* follows the power.

The saturation intensity is a property of the medium: 2.9 kW/cm² for Nd:YAG, about 10 for Yb:YAG, about 200 for Ti:sapphire. Set it to 0 for gain that does not saturate.

## Settings

{% include jekray_params.html group="free" key="gain" %}

**Crystal** sets the line centre, the line width and the saturation intensity to a laser crystal's own, and gives the part that crystal's colour in the 3D view. A figure changed afterwards is kept.

| Crystal | Line centre (nm) | Width (nm) | Saturation intensity (kW/cm²) | Colour |
|---|---|---|---|---|
| Nd:YAG | 1064 | 0.6 | 2.9 | pale lilac |
| Ti:sapphire | 800 | 180 | 200 | pink-red |
| Yb:YAG | 1030 | 9 | 9.7 | clear |

The saturation intensity is hν/(στ) from the emission cross-section and the upper-state lifetime (Ti:sapphire 41 × 10⁻²⁰ cm² and 3.2 µs; Yb:YAG 2.1 × 10⁻²⁰ cm² and 0.95 ms). Ti:sapphire's gain is far from a Lorentzian of this width in its wings, and Yb:YAG's lower level is partly filled at room temperature, which this part leaves out.

## Assumptions

<div class="dx-warn" markdown="1">
- The gain is a thin sheet: no thermal lens, no gain guiding, and no spatial hole burning along a standing wave.
- The line is homogeneous, so a laser runs on one line. Inhomogeneous broadening and multi-line competition are not modelled.
- The laser's output is its steady state: no relaxation oscillations, Q-switching or mode-locking dynamics from the gain itself, and no semiconductor-laser model (carriers, gain compression, linewidth enhancement).
</div>

## Related

- [Mirror](/jek/docs/jekray/free-space/mirror/), for the cavity's mirrors and output coupler.
- [Free-space optics: gain](/jek/docs/jekray/free-space/#gain).
