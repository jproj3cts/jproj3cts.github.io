---
layout: docs
title: LED
permalink: /jek/docs/jekray/free-space/led/
description: The JEKray LED, a flat square chip that glows evenly, its light spread over everything in front of it and carried in a band of real wavelengths.
---

<p class="dx-lead">An LED is a small flat chip that glows. Its light goes out over everything in front of it, in a band of wavelengths some tens of nanometres wide. A lens gathers part of it and images the chip; it cannot bring it to a laser's point.</p>

## The model

### Its light

The chip is a flat square, **Chip across** (mm) on a side, facing the part's direction. Every point of it glows alike, and looks as bright from any side (a Lambertian surface). Each ray starts from a point of the chip and carries the same power. The rays are spread in direction by the light a flat face sends each way, which falls as the cosine of the angle $$\theta$$ from straight ahead, so a cone of half-angle $$\theta$$ holds

$$
\frac{P(\theta)}{P} = \sin^2\theta
$$

of its power: a quarter within 30°, half within 45°. Nothing goes out behind it.

What you see follows from those rays. A detector moved round it at one distance reads less towards the sides. A lens images the chip as a patch its size times the magnification, and collimates it no better than the chip's size over the focal length: a 1 mm chip behind a 50 mm lens leaves a beam that spreads by 20 mrad.

### Its band

Its spectrum is a Gaussian about its **Wavelength**, **Bandwidth** (nm) wide at half its height. It is traced as 11 real wavelengths, evenly apart over 2.75 standard deviations each side, each carrying its share of the power and each firing the same rays. So a prism or a grating spreads the light, and a lens brings its colours to different focuses. A [spectrometer](/jek/docs/jekray/free-space/spectrometer/) draws the band smooth, as wide as you set it.

### Its coherence

Its **Coherence length** is $$\lambda^2/\Delta\lambda$$, about 20 µm for 20 nm at 625 nm. Light reaching a detector by two paths that differ by more than that adds as power, with no fringe.

### Its package

The chip sits on the front of a square package 1 mm deep. The package is solid: light sent back to the LED stops there. Its stock holder is a finned heat sink behind it, 30.5 mm across as a mounted LED's is, in a ring on a post.

### In a housing

Give it a **housing** and all its rays are spent where the light gets out. **Opening across** (°) is the full angle of the cone let out, about its direction. Each ray then carries its share of $$\sin^2\theta$$ for the opening's half-angle, which the panel gives as **Light let out**. The housing takes the rest.

An LED is traced as rays in every light model, as a lamp is.

## Settings

- **Wavelength** and **Bandwidth** (nm): the middle and the width (FWHM) of its band.
- **Power** (mW): all the light it gives, over its whole band.
- **Chip across** (mm): the side of its square chip.
- **Rays** (1 to 1001): each carries the whole band, so it launches 11 times this many.
- **Opening across** (°, empty: no housing).

In a bench file an LED is `{"type": "source", "lamp": true, "lampShape": "chip", "lampD": 1, "wavelength": 625, "bw": 20, "power": 10}`, with `"lampCone"` for a housing's opening.

## Assumptions

<div class="dx-warn" markdown="1">
- The chip is evenly bright and unpolarised, with no dome or lens over it. Put a [lens](/jek/docs/jekray/free-space/lens/) in front for one.
- Its band is a Gaussian. It does not move or widen with current or temperature, and the tails past 2.75 standard deviations (0.6 % of the light) are left out.
- Two paths within its coherence length would interfere, and its rays do not work that out. A detector or a CCD sensor met that way gives no reading and says why. To see white-light fringes, use a CW laser set to broadband.
- Its power is steady: unlike a laser's, it is not set by a signal.
- Its housing is an idealised hood: a sharp-edged cone, the same from every point of the chip. Light coming back meets the package, not the hood.
</div>

## Related

- [Lamp](/jek/docs/jekray/free-space/lamp/), which shines every way.
- [Source](/jek/docs/jekray/free-space/source/), the lasers.
