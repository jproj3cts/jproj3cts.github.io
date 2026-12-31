---
layout: docs
title: Wavefront sensor
permalink: /jek/docs/jekray/free-space/wavefront-sensor/
description: The JEKray wavefront sensor (Shack–Hartmann), a plate of microlenses over a camera's pixels, which reads a beam's tilt, curvature and aberrations from where its spots land.
element: { palette: Free space, type: ccd }
---

<p class="dx-lead">A Shack–Hartmann sensor: a plate of small lenses over a camera's pixels. Each lens makes a spot, and a spot moves by the slope of the wavefront over its lens. The slopes together give the shape of the wavefront.</p>

It is in the Detectors group. It is a [CCD sensor](/jek/docs/jekray/free-space/ccd/) with a plate of lenslets in front, so its pixels, response, noise and read-out are set as a CCD sensor's are. A new one is not any maker's.

## The model

### The light on the pixels

With Gaussian beams or the diffracted field, the field on the plate's front takes the path each lenslet's glass gives it. It is then carried to the pixels as the plane waves it is made of. Neighbouring lenslets' light adds as fields. With rays, each ray refracts at the lenslet it lands on and at the plate's back, and brings the spot a square opening of one pitch makes, centred where it lands. A lamp's light arrives as rays in every light model.

The watts on each pixel become counts through the CCD sensor's own chain, with its noise. Light that misses the plate of lenslets stops on the sensor's body, as it does on a [CCD sensor's](/jek/docs/jekray/free-space/ccd/#its-body).

### The wavefront

Everything read comes from the counts. In each lenslet's cell the spot is the centroid of the counts above a cut. If it stands $$\Delta$$ from the middle of the lenslet, the wavefront's slope there is

$$
\frac{\partial W}{\partial u} = -\frac{\Delta_u}{d}, \qquad d = \frac{t}{n} + g,
$$

with $$t$$ the plate's thickness, $$n$$ its index and $$g$$ the gap to the pixels. The wavefront is the sum of Zernike terms whose mean slopes over the cells fit these best, by least squares. They are Fringe Zernike terms, unnormalised: a term's figure is its height at the edge of the pupil, not its RMS. Defocus of 100 nm has an RMS of $$100/\sqrt 3$$ nm, and spherical of 100 nm one of $$100/\sqrt 5$$ nm.

$$W$$ is how far the light is ahead of a flat wavefront. A radius is said to be converging or diverging. The Strehl ratio is $$\exp(-(2\pi\sigma/\lambda)^2)$$ from the RMS $$\sigma$$, and is shown where $$\sigma$$ is under a tenth of a wave.

## Settings

**Lenslets**

- **Pitch**, **Radius** and **Conic**: each lenslet's.
- **Plate** and **Plate to pixels**: the plate's thickness, and the gap behind it. *Put the pixels at the focus* sets the gap for the bench's wavelength.
- **Steepest slope**: what puts a spot against the edge of its cell. A steeper wavefront is read wrongly, as it is by a real sensor.

**Reading**

- **Exposure set by the light**: the brightest pixel at seven tenths of the full well. What it comes to is in the Readout. Untick it to set the exposure, under *Charge and read-out*.
- **Centroid cut**: counts under this share of a cell's brightest are left out of its centroid.
- **Faintest cell**: lenslets with less light than this share of the brightest one's are left out.
- **Zernike terms** and **Pupil**: how many terms are fitted, and the circle they are fitted over. The pupil's *auto* is the circle round the lit lenslets.

## Readout

**Show** has the wavefront, the spots found, and the frame. **Taken off** removes the tilt, or the tilt and the curve, from the wavefront shown and from its RMS. A slope that moves the spots by less than a millionth of a pixel is only the rounding of the sums, and reads 0.

While a sweep or a drive plays, the picture keeps one scale, for its height and for its pupil: the most each has been since it began. **Read at** says where the sweep's settings stood for the reading on show. The CSV under the Zernike terms has them and the figures above them, as *File › Export › Data* does.

In the optimiser it has the measures *Wavefront tilt*, *Wavefront curvature* and *Wavefront error, RMS*. In a script, use `JEKray.wavefront(name)`.

## Accuracy

With the settings of a new one and a Gaussian beam of 1 mm radius, tilts from 0.5 to 5 mrad read within 0.7 % of the true angle, with noise off. Most of that is the 5 µm pixels: at 2.5 µm the 1.75 mrad reading that was 0.6 % out is 0.02 % out.

A flat beam of 2 mm radius reads a faint bowl, about 6 nm RMS, from its neighbours' light at the edges of each cell. It would be 39 nm with **Centroid cut** at 0.

## Assumptions

<div class="dx-warn" markdown="1">
- Its body is a box of typical size that absorbs all the light that lands on it: 5 mm wider than the pixels on each side, at least 28 mm across and tall, and 24 mm deep behind the pixels.
- The plate is fused silica and its faces reflect nothing.
- Its middle lenslet is exactly over the middle of the pixels.
- In Rays, each ray is taken to fill its lenslet: its spot is the whole lenslet's, however little of the lenslet the light covers. A fan of rays in the plane of the bench lights one row of lenslets, which gives a tilt and a radius only.
- Where light of several wavelengths arrives, the distance $$d$$ is the strongest one's.
</div>

## Related

- [Microlens array](/jek/docs/jekray/free-space/microlens-array/), the plate on its own.
- [CCD sensor](/jek/docs/jekray/free-space/ccd/), its pixels.
