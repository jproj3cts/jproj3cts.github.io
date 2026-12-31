---
layout: docs
title: Pellicle
permalink: /jek/docs/jekray/free-space/pellicle/
description: The JEKray pellicle beam splitter, a membrane a few microns thick on a ring, reflecting and passing light by the interference of its two faces.
element: { palette: Free space, type: mirror }
---

<p class="dx-lead">A clear membrane a few microns thick, stretched over a ring. It splits a few percent off a beam. Its two reflections lie on top of each other, so there is no ghost beside the beam, and what passes is not shifted sideways.</p>

It is in the Splitting and polarisation group. It is a [mirror](/jek/docs/jekray/free-space/mirror/) part whose surface is a film.

## The model

The membrane is one layer of index $$n$$ and thickness $$d$$ with air on both sides, worked out by the same thin-film model as every coated face, with an amplitude and a phase for each polarisation. With $$r$$ the Fresnel amplitude of one face and $$\theta_t$$ the angle inside:

$$
R = \frac{4r^2\sin^2\delta}{(1-r^2)^2 + 4r^2\sin^2\delta}, \qquad \delta = \frac{2\pi n d\cos\theta_t}{\lambda}, \qquad T = 1 - R.
$$

$$R$$ swings between nothing and about $$4r^2$$ as the thickness or the wavelength changes: for a 2 µm membrane of index 1.5 at 45°, up to 31 % of s and 3 % of p. The panel gives what it reflects at the bench's wavelength.

The rays, the Gaussian beams and the diffracted field all meet it with these amplitudes. What it reflects is a quarter wave from what it passes, so the two outputs of an interferometer made with pellicles add up to all the light.

Its Readout is of the light on its face. In an interferometer's arm the light crosses it twice, and **Beams from behind** counts the beams that come back.

The ring is 4.75 mm wide and 4.8 mm deep, behind the membrane. Light that misses the membrane stops on it, and at an angle its far edge cuts into a beam nearly as wide as the aperture.

## Settings

**Clear aperture** is the membrane's diameter; **Thickness** and **Index** are the membrane's.

## Assumptions

<div class="dx-warn" markdown="1">
- The membrane is flat, even in thickness and lossless, with one index at every wavelength.
- It is uncoated. Real ones are also sold with a coating that splits more evenly.
- It stands still: a real one picks up sound in the room.
</div>

## Related

- [Beam sampler](/jek/docs/jekray/free-space/beam-sampler/), a wedged window that takes off a few percent.
