---
layout: docs
title: Waveplate
permalink: /jek/docs/jekray/free-space/waveplate/
redirect_from: /jek/docs/jekray2d/free-space/waveplate/
description: The JEKray waveplate, a thin retarder of any retardance and fast-axis angle, as a Jones matrix.
element: { palette: Free space, type: waveplate }
---

<p class="dx-lead">A waveplate delays one polarisation against the other: a quarter-wave plate turns linear light circular, and a half-wave plate rotates linear light. Rays pass straight through it; only their polarisation changes.</p>

**+ Add** has two: **Waveplate**, which comes as a quarter wave, and **Half-wave plate**. They are the same part, and its **Retardance** makes one the other.

## The model

A waveplate is a thin plane across the beam. It retards the polarisation along its slow axis by $$\Gamma$$ waves against the polarisation along its fast axis. With its fast axis at $$\theta$$ from p, on the Jones vector $$(E_p, E_s)$$ it is

$$
J(\theta, \Gamma) = \begin{pmatrix} \cos^2\theta + e^{i2\pi\Gamma}\sin^2\theta & \left(1 - e^{i2\pi\Gamma}\right)\cos\theta\sin\theta \\ \left(1 - e^{i2\pi\Gamma}\right)\cos\theta\sin\theta & \sin^2\theta + e^{i2\pi\Gamma}\cos^2\theta \end{pmatrix}.
$$

- A **quarter-wave plate** ($$\Gamma = 1/4$$) at 45° turns linear light circular, and circular light linear.
- A **half-wave plate** ($$\Gamma = 1/2$$) at $$\theta$$ rotates linear light by $$2\theta$$.
- Any other retardance gives elliptical light.

The matrix acts on each ray, and on each sample of the diffracted field, so a waveplate changes what interferes with what, and how a polarising beam splitter after it divides the light.

A waveplate rolled about its normal by its **Roll** $$\rho$$ turns its axis with it. The roll is counted right-handed about the part's normal, the opposite way to $$\theta$$, so for light along its normal a plate at $$\theta$$ rolled $$\rho$$ acts as one at $$\theta - \rho$$. A plate rolled with a rolled source keeps the same angle to its light.

### Set by a signal

A waveplate **set by a signal** is a liquid crystal retarder. It has one input for the [electronics](/jek/docs/jekray/electronics/), **retard**, and a voltage $$v$$ on it makes the retardance

$$
\Gamma = \Gamma_0 + k\,v,
$$

with $$\Gamma_0$$ the **Retardance** set, where the plate rests at 0 V, and $$k$$ its **Change per volt**. Tick it under **Electronics** in the panel, then wire a DC source or a signal generator to its input.

Between crossed polarisers, with its axis at $$45°$$, it passes $$\sin^2(\pi\Gamma)$$ of the light, so a voltage sets the power. A photodiode after it and a [servo](/jek/docs/jekray/electronics/servo/) hold that power steady.

A liquid crystal is slow. **Bandwidth** makes the retardance follow its input through one pole, as $$1/(1 + if/f_c)$$; for a rise time $$t_r$$ (10 to 90 %), $$f_c \approx 0.35/t_r$$, so 10 ms is 35 Hz. Left at 0, it follows at once.

## Settings

{% include jekray_params.html group="free" key="waveplate" %}

## Assumptions

<div class="dx-warn" markdown="1">
- The retardance is taken as given at every wavelength: a zero-order, achromatic plate. A real multi-order plate's retardance changes with wavelength.
- The plate has no thickness, so it adds no optical path and no refraction.
- The retardance does not change with the angle of incidence.
- Set by a signal, the retardance goes in proportion to the voltage. A real liquid crystal's curve is bent and falls as the voltage rises: take $$k$$ as its slope about the point it works at, negative for a falling one, and $$\Gamma_0$$ to match.
</div>

## Related

- [Polariser](/jek/docs/jekray/free-space/polariser/).
- [Beam splitter](/jek/docs/jekray/free-space/cube/): a half-wave plate before a polarising cube makes a variable splitter.
- [Free-space optics: polarisation along a ray](/jek/docs/jekray/free-space/#polarisation-along-a-ray).
