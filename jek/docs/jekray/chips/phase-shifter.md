---
layout: docs
title: Phase shifter
permalink: /jek/docs/jekray/chips/phase-shifter/
redirect_from: /jek/docs/jekray2d/chips/phase-shifter/
description: "The JEKray on-chip phase shifter: a length of waveguide with a phase you set, to tune a Mach–Zehnder or a ring."
element: { palette: Photonic, type: pic, kind: ps }
---

<div class="dx-note" markdown="1">
Photonic chips are an experimental feature: sign in to use it (a free account is enough). Switch them on under **Experimental features…** in [JEKsuite](/jek/tools/jeksuite.html)’s account menu (or **Settings › Experimental features (in JEKsuite)…** in JEKray, which opens it).
</div>

<p class="dx-lead">A phase shifter is a section of waveguide with a phase you set, as a heater or an electro-optic section gives. It tunes a Mach–Zehnder between its outputs, or a ring's resonance, and its drive input lets the electronics modulate it, sweep it or lock it.</p>

## Ports

Ports **1** and **2**, one each side, and an electrical input, **drive**.

## The model

The section is a waveguide of its length $$\ell$$, with the phase $$\phi$$ set and $$\pi$$ more for each $$V_\pi$$ volts on its drive $$v$$ added:

$$
S_{12} = S_{21} = 10^{-\alpha\ell/20}\,\exp\!\left(-\frac{i 2\pi\, n_\text{eff}(\lambda)\,\ell}{\lambda}\right) e^{-i\left(\phi + \pi v/V_\pi\right)},
$$

with the waveguide's loss $$\alpha$$ (dB/cm) and its effective index to first order in wavelength (see [Photonic chips: waveguides](/jek/docs/jekray/chips/#waveguides)). The phase is the same at every wavelength. Give it a sweep to swing a Mach–Zehnder through its fringes.

### A drive

Wired to the [electronics](/jek/docs/jekray/electronics/), the drive sets the phase through time: the chip is solved again across a slow drive's swing, and over all the sidebands of a fast one, light that goes round a ring being shifted again each time it passes (see [Electronics: drives](/jek/docs/jekray/electronics/#drives)). A sine about quadrature on a Mach–Zehnder's heater makes its output follow the drive; with the [on-chip photodiode](/jek/docs/jekray/chips/photodiode/) wired back through a [lock-in](/jek/docs/jekray/electronics/lock-in/), it reads out a ring's or an interferometer's phase. $$V_\pi$$ is 5 V to begin with.

## Settings

{% include jekray_params.html group="pic" key="ps" %}

Also *wg*: `si`, `sin` or `custom`, the waveguide preset; and *vpi* (V), the drive's half-wave voltage.

## Readouts

Its ports and what they join, and the powers where the fibre network reaches them.

## Assumptions

<div class="dx-warn" markdown="1">
- The phase is set directly: no heater power, no thermal crosstalk to its neighbours, and no loss that comes with a carrier-based shifter.
- The drive acts at once: no thermal time constant, as a heater has.
</div>

## Related

- [Fibre stretcher](/jek/docs/jekray/fibre/stretcher/), its fibre counterpart.
- [2×2 MMI](/jek/docs/jekray/chips/mmi-2x2/) and [directional coupler](/jek/docs/jekray/chips/directional-coupler/).
