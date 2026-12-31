---
layout: docs
title: CCD sensor
permalink: /jek/docs/jekray/free-space/ccd/
description: "The JEKray CCD sensor: a grid or a line of pixels that turns the light on each into counts, with quantum efficiency, shot noise, dark current, the full well, read noise, the converter and a colour mosaic."
element: { palette: Free space, type: ccd }
---

<p class="dx-lead">A sensor of pixels, as in a camera. It takes the light the bench puts on each pixel and gives one exposure as counts, with the noise a real sensor adds. <b>CCD sensor</b> is a grid of square pixels; <b>Line sensor</b> is one row of tall ones. It absorbs what reaches its face and its body.</p>

The settings a new one starts with are a generic sensor, not any maker's. To model a particular sensor, type its pixel count, pitch, full well, dark current and read noise from its datasheet.

## The model

### The light on each pixel

What arrives follows the bench's [light model](/jek/docs/jekray/free-space/#the-light-model). With Gaussian beams, the beams' own fields are rebuilt on the sensor's face, each launch's added as fields, on a grid an eighth of the narrowest beam's width and a quarter of the closest fringe's period, and gathered into the pixels as below. With rays, each ray carries its share of its source's power to the pixel it lands on, and a laser's light arriving by two paths is not read. In the diffracted field, a beam arrives as its field on the sensor's face, the same map a [screen](/jek/docs/jekray/free-space/screen/) shows on its Diffraction tab: beams of one launch add as amplitudes, so fringes land on the pixels as they are, and separate lasers add as powers. Each pixel takes the irradiance added up over its sensitive area. That area is a rectangle at the pixel's middle holding the **fill factor**'s share of the pixel, and light beside it is lost. The map reaches about two beam radii from the light's centre; the light further out, 0.03% of a Gaussian beam, is not counted.

Where light of several wavelengths arrives, the field is kept a wavelength at a time, so each is read with its own quantum efficiency.

A lamp has no field on the bench, in any model. Its rays arrive one by one, each carrying its share of the lamp's power to the pixel it lands on, so a lamp lights only the pixels its rays reach: raise its ray count to fill the picture in.

Column 0 is at the end of the sensor at negative positions along its face, and row 0 is the top row, the one furthest above the bench.

### From light to counts

Over an exposure $$t$$ a pixel receiving power $$P$$ at wavelength $$\lambda$$ collects on average

$$
\bar n = \eta(\lambda)\,\frac{P\,t}{hc/\lambda}
$$

electrons, with $$\eta$$ the quantum efficiency, added over the wavelengths arriving. The electrons actually collected are drawn from a Poisson distribution of that mean, which is the shot noise: its spread is $$\sqrt{\bar n}$$. Dark current $$i_d$$ adds its own Poisson charge of mean $$i_d t$$. A pixel holds no more than its **full well** $$W$$; charge past it is drained away and does not spill into its neighbours. Reading the pixel adds Gaussian noise of the **read noise** $$\sigma_r$$, and the converter gives

$$
\text{counts} = \operatorname{round}\!\left(\frac{n}{g}\right) + \text{offset}, \qquad 0 \le \text{counts} \le 2^{b} - 1,
$$

with $$g$$ the gain in electrons a count and $$b$$ the bit depth. With **Gain** left blank the full well lands on the converter's last count, $$g = W / (2^b - 1 - \text{offset})$$. The **Offset** keeps the read noise of a dark pixel from being cut off at nought.

The noise on a pixel holding $$n$$ signal electrons is

$$
\sigma = \sqrt{n + i_d t + \sigma_r^2 + g^2/12},
$$

the last term the step between counts. The panel gives the noise in the dark and the dynamic range $$20\log_{10}(W/\sigma_\text{dark})$$ among the settings, and the signal-to-noise at the brightest pixel on its Readout.

A mean above 50 electrons is drawn as a rounded Gaussian of the same mean and spread, which a Poisson distribution is by then.

### One exposure

The panel's **Readout** shows one exposure. **Seed** picks the noise: the same seed gives the same frame, another seed another exposure of the same light. With **Noise** off the frame is the mean one, with no shot, dark or read noise drawn. A pixel at the converter's last count is red in the picture, and the readout counts the pixels at the full well and at the last count and says when the frame is saturated. A line sensor's frame is a plot of counts against pixel.

### Colour

**Colour mosaic** puts a Bayer pattern of red, green and blue filters over the pixels, named by its top-left four pixels row by row (RGGB, BGGR, GRBG, GBRG). Each filter is a Gaussian passband, of a centre, a width (FWHM) and a peak transmission that you set, over the sensor's own quantum efficiency. The frame is still one count a pixel; **Show › Colour** puts the picture together, each pixel taking the two colours it lacks from the mean of its nearest neighbours that have them.

### Its body

The sensor stands in the front of a closed body, 5 mm wider than its pixels on each side and at least 28 mm across and tall, which reaches 24 mm behind its face. Light that misses the pixels stops on the body, from the front, the side or behind. The body turns, tips and rolls with the sensor, and is behind its face, so it takes nothing from the light the pixels read.

### In the 3D view

The chip's face shows its pixels where they are wide enough on the page to see, at their true number and pitch, each in its filter's colour under a mosaic. Finer pixels show as the coloured sheen of a real chip: the pixels are a grating of their own pitch, which sends each colour of the room's light its own way, so the colours shift as the view turns and differ with the pitch.

### Quantum efficiency

**Sensor** picks a typical curve by wavelength (silicon, InGaAs, extended InGaAs: the same curves as the [spectrometer](/jek/docs/jekray/free-space/spectrometer/)'s), or **Flat**, one figure at every wavelength.

## Reading it elsewhere

- The optimiser and tolerancing can take the light on the pixels, the highest count, the brightest pixel's share of the full well and its signal-to-noise as measures.
- In a script, `J.ccd(name)` gives the exposure's figures, and `J.ccd(name, { frame: true })` its counts and electrons as well, row by row from the top ([Scripting](/jek/docs/jekray/scripting/)).
- **File › Export › Data** gives each sensor's frame and electrons as arrays, and its figures among the readouts ([Data export](/jek/docs/jekray/data-export/)). The CSV button under the picture saves the counts, a row of the file a row of pixels.

## Settings

{% include jekray_params.html group="free" key="ccd" %}

A sensor has at most 4,194,304 pixels (2048 by 2048), and 8192 along either side.

## Assumptions

<div class="dx-warn" markdown="1">
- Its body is a box of typical size, not a particular camera's, and absorbs all the light that lands on it.
- Every pixel is alike: one quantum efficiency curve, dark current, full well and read noise for all of them, with no fixed pattern, hot pixels or dead ones.
- The sensor has anti-blooming: charge past the full well is drained, so a saturated pixel does not spill into its neighbours, and there is no smear along the columns during read-out.
- A pixel answers in proportion to the light up to its full well, and the converter's steps are even.
- A pixel's sensitive area answers evenly, at any angle of arrival, and no charge passes between pixels.
- The light is steady over the exposure: lasers of different frequencies add as powers, their beat averaged away.
- What a pixel does not detect is absorbed: nothing reflects from the chip or a window over it.
- The quantum efficiency curves are typical of each kind of sensor, and a colour filter is a Gaussian passband; neither is a particular sensor's.
- The chip's carrier stops all the light that reaches the sensor's plane across its width, above and below the pixels too.
</div>

## Related

- [Screen](/jek/docs/jekray/free-space/screen/), for the field itself: PSF, MTF, Strehl ratio.
- [Photodetector](/jek/docs/jekray/free-space/detector/), one element with an amplifier, for signals in time.
- [Spectrometer](/jek/docs/jekray/free-space/spectrometer/), a line sensor behind a grating.
