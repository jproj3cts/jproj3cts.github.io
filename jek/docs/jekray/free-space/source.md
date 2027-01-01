---
layout: docs
title: Source
permalink: /jek/docs/jekray/free-space/source/
redirect_from: /jek/docs/jekray2d/free-space/source/
description: The JEKray light source, a ray fan and a Gaussian beam, with its wavelength, polarisation, coherence, beam quality, higher-order modes, pulses and fibre launch.
element: { palette: Free space, type: source }
---

<p class="dx-lead">A source launches light onto the bench in two ways: a fan of rays, and a Gaussian beam. It can be a laser of a single frequency, a laser with a line of its own, broadband light, a mode-locked laser of short pulses, or a launch from a fibre.</p>

The parts bar has two. The **CW laser** gives a steady beam. The **Pulsed laser** gives a steady train of short pulses, and its panel has a **Pulse** section. They share everything else on this page. The [LED](/jek/docs/jekray/free-space/led/) and the [Lamp](/jek/docs/jekray/free-space/lamp/) are parts of their own.

## The model

### The ray fan

The fan is $$N$$ rays, spread evenly across a width $$W$$ and over a full angle $$\Theta$$ (the *divergence*). Ray $$i$$ starts at

$$
t_i = \frac{i}{N - 1} - \frac12, \qquad \text{position } t_i W \text{ across the source}, \qquad \text{direction } \theta_0 + t_i\,\Theta,
$$

where $$\theta_0$$ is the source's angle. A negative divergence makes a converging fan. Each ray carries an equal share of the source's power. Rays show geometry: where light goes, spots, aberrations and vignetting.

### A lamp, and a source with a size

A source's divergence goes up to **360°**, its rays then evenly spaced 360°/N apart, none on top of another; for a lamp shining all round, the [Lamp](/jek/docs/jekray/free-space/lamp/) is a part of its own.

A source can also have an **angular size**: how wide it looks from far away (the sun is 0.53°). From each point of its beam, rays go out across that angle (5 unless you set **Rays across it**, 2 to 21), sharing the point's power. So a lens forms a sun's image a disc, not a point: its width is the focal length times the angle, $$f\,\theta$$, which is why a burning glass's spot never shrinks to nothing.

### Rays across the beam

A new source lays its rays out in **hexapolar** rings across the whole beam, up and down as well as across, the same width (and divergence) both ways. Pick **A line** for the plain fan across the source in the bench plane (a bench saved with a line, or before this default, keeps it):

| Pattern | Rays, for $$N$$ |
|---|---|
| A line | $$N$$ across, as above |
| A cross | $$N$$ across, and $$N - 1$$ more up and down |
| A grid | an $$N \times N$$ square grid, trimmed to the round beam |
| Hexapolar | rings of 6, 12, 18, … about the middle, $$\operatorname{round}((N-1)/2)$$ of them, as a lens design program samples a pupil |

A ray $$s$$ of the width up starts that far above the source's height, rising at the angle $$s\,\Theta$$. A source with a **Tip** $$\tau$$ sends all of its light up at $$\tau$$ more (down, for a negative tip). Every ray is traced exactly in 3D (see [heights](/jek/docs/jekray/free-space/#heights)). A screen's **Rays** tab then has a spot diagram, across against up, with the aberrations as they are.

A line of rays stands for the light all across the beam, but in the plane view each ray carries an equal share of the power, as if the beam were a strip. Tick **Power as across a round beam** (for a line, with more than one ray) and each ray carries the share of a round beam's power in the slice of the disc it stands for: the edge rays less, the middle ones more. Then an iris closed to half the beam's width passes 48.5 % of the light (the share of a uniform disc's area within a strip half its width), not 50 %, and so the power read through a round stop matches what a round beam would give.

### The fan's diffracted field

Without a Gaussian beam, the diffracted field starts from the fan as a uniform top-hat of its width, curved to its divergence. Its **edge softness** is the distance over which the edge rises from 10% to 90%. One you set is a Gaussian blur of the top-hat:

$$
E(r) = \left(\text{disc}_{W/2} * g_\sigma\right)(r), \qquad \sigma = \frac{\text{edge}}{2.563}.
$$

**Automatic** (the default) sets it to just what the field grid needs to hold the edge without ringing: 5% of the width on 256 grid points, in proportion less on a finer grid (2.5% on 512). It stands for a hard edge, so it is shaped to take no light from the disc: the blur's spectrum is multiplied by $$1 + (\sqrt 8 - 2)\,(2\pi\sigma\nu)^2$$, with $$\sigma = \text{edge}/1.234$$, which leaves both the power and the summed amplitude those of the hard disc. The light the rise leaves out lies just inside the rim, a ring up to 20% brighter than the rest, much as a real edge's first fringe is a little further on. The power through a small hole in the beam and the brightness of its focus are then the hard disc's to within 1%. A hard edge, 0, rings on the grid, about 1% across the middle of a wide beam. Set a value for an LED or lamp behind an aperture with a soft edge of its own. For a laser, use the Gaussian beam instead. To compare a lens's spot with the textbook Airy pattern or diffraction-limited MTF, which assume a uniform pupil with a hard edge, set the edge softness to 0; the automatic edge puts 1% more of the light inside the first dark ring.

**When the grid is too small.** The diffracted field of a beam that is not round is carried on a square grid of **Grid points** a side. The source's panel and a screen's Diffraction readout say when, after some part, the light fills that grid: more than four fifths of its width, or of the finest detail its samples can carry. Behind slits, whose light thins out without end, it is the fiftieth of the light that spreads furthest that has to stay clear of the grid's limits. The field from that part on can then be a few percent out, so raise **Grid points**, or choose **Settings › Fine** accuracy for every source whose grid follows the bench ([Accuracy](../#accuracy)). On 256 points the example benches with a mask written as a formula are 3% to 6% from the same bench on 1024, and under 1% on 512. The grid is drawn in on a stop's slits, up to 32 samples across each, and the light past them is worked out between the field's samples as well, thirty points or more to its finest fringe, so Young's fringes on 256 points are within 0.1% of those on 1024.

A round field is one line of samples across the beam. Behind a lens whose aberration turns the wavefront faster than they can follow, it goes on to as many as it needs by itself, up to 2048. Past that the lens's aberration is left out, and the Diffraction tab says so above its figures: the spot then reads smaller and brighter than it is, so narrow the beam at the lens, or read the spot in Rays. A 2D field keeps the points it is given and leaves nothing out: there the light from the lens's steepest part lands in the wrong place, which the tab says too, and more points put it right.

### The Gaussian beam

A source always traces its fan of rays. Under **Field**, **Starts from** says what its light is for the diffracted field: **A Gaussian beam** (a new source's, for a laser) or **Even illumination**, a uniform pupil across the fan, as a lens's Airy pattern, Strehl ratio and diffraction-limited MTF assume (above). The bench's [light model](/jek/docs/jekray/free-space/#the-light-model) decides what a laser sends: its rays in **Rays**, its beam with **Gaussian beams** or the **Diffracted field**. With a Gaussian beam, one more ray, not drawn, goes down the axis carrying the beam parameter

$$
q_0 = -z_0 + i\,\frac{\pi w_0^2}{M^2 \lambda},
$$

for a waist of radius $$w_0$$ (at $$1/e^2$$) a distance $$z_0$$ ahead of the source. The fan and the beam describe the same light, so they are kept in step: the fan's width is the beam's diameter at the source, and its divergence the beam's wavefront there. Change one and the other follows. A file may hold a pair that do not agree: it is opened as it is, **Rays** use the fan, **Gaussian beams** and the **Diffracted field** the waist, and the source's panel says so and gives both.

The beam is what carries the diffracted field, interference, coupling into fibres and cavity modes (see [Free-space optics: Gaussian beams](/jek/docs/jekray/free-space/#gaussian-beams)). How the light is modelled is set for the whole bench, under **Light** in the **Settings** menu: **Rays**, **Gaussian beams**, drawn by their 1/e² edge, or the **Diffracted field**, drawn on a linear or log scale. What is drawn is what every part reads. The field is worked out on a grid of 128 to 1024 points, set per source.

### Beam quality

A beam of $$M^2 > 1$$ is traced as its embedded Gaussian, $$1/M$$ the width of the real beam. It is carried as an incoherent sum of Hermite–Gauss modes weighted $$p_m = (1 - \kappa)\kappa^m$$, $$\kappa = (M^2 - 1)/(M^2 + 1)$$, which makes its beam quality exactly $$M^2$$. It spreads as if its wavelength were $$M^2$$ times longer.

### Higher-order modes

A source can launch a Hermite–Gauss mode $$\mathrm{HG}_{mn}$$ ($$m$$ nodes across the beam in the plane, $$n$$ out of it), or a Laguerre–Gauss mode $$\mathrm{LG}_{pl}$$ ($$p$$ rings, and a vortex of charge $$l$$). Either is built on a Gaussian of waist $$w_0$$ and carried as a coherent sum of Hermite–Gauss modes, each keeping its own Gouy phase, so mode converters work as in the lab. Its beam quality is

$$
M^2_x = 2m + 1, \quad M^2_y = 2n + 1 \quad (\mathrm{HG}_{mn}), \qquad M^2 = 2p + |l| + 1 \quad (\mathrm{LG}_{pl}).
$$

A higher-order mode uses the 2D field.

### Polarisation

A source is s (out of the plane), p (in it), linear at an angle from p, or unpolarised; its panel draws the state as seen looking along the beam, the bench plane across. An unpolarised source is two launches, s and p, of half the power each, which add as powers wherever they meet.

### Wavelengths

A source has a main wavelength and up to 12 more, each between 100 nm and 1 mm. Longer waves are the [RF tab](/jek/docs/jekray/rf/)'s: its feed horns go from 1 GHz (30 cm) to 3 THz. Each wavelength is traced on its own, and wavelengths add as powers. The source's power is shared equally between them. **Or add a set** adds a usual set to the main wavelength. A source's colour on the bench follows its wavelength, unless you set one.

### Coherence

A source's light is one of three kinds:

- **One frequency**: every pair of paths interferes in full, however long.
- **A spectral line**: a coherence length $$L_c = c/\Delta\nu$$, with a Lorentzian or Gaussian line, so fringe contrast falls as two paths grow apart (see [Concepts](/jek/docs/jekray/concepts/#launches-and-coherence)).
- **Broadband**: a bandwidth $$\Delta\lambda$$ (FWHM), a Gaussian line of coherence length $$\lambda^2/\Delta\lambda$$, so only near-equal paths still make fringes.

### Split sources

A source can be *split from* another: two fibre launches off one coupler, say. The two are then one laser and their light interferes. The split source has its own power, place, beam and polarisation. It takes its wavelength and line from the laser, and it carries a phase $$\phi$$ against the source it is split from, and an extra length $$\ell$$ of fibre before its launch, counted at the fibre's group index $$n_g = 1.468$$:

$$
\Delta L = n_g\,\ell.
$$

That extra path is what sets how far the laser's line washes out their fringes.

### Short pulses

The Pulsed laser is a mode-locked laser. A new one gives 100 fs sech² pulses at 800 nm, 80 million a second. It comes as a closed box, 140 by 70 by 50 mm, standing on its own posts. Its **Duration** $$\tau$$ is the intensity FWHM at its transform limit: type it in fs, ps or ns (`2 ps`), and it is shown in the unit that suits it. It cannot be zero; for a steady beam, add a CW laser. In a bench file it is a source with `"tau"` above 0, in fs. Its spectrum has the width the pulse shape's time–bandwidth product gives:

$$
\Delta\nu = \frac{K}{\tau}, \qquad K = 0.3148 \;(\mathrm{sech}^2), \quad 0.4413 \;(\text{Gaussian}),
$$

and that bandwidth sets its coherence length. Reference rays are traced at 33 wavelengths across the spectrum, out to 4 FWHM each side for a sech² pulse and 2.5 for a Gaussian one. Their optical paths are the pulse's spectral phase (see [Free-space optics: short pulses](/jek/docs/jekray/free-space/#short-pulses)). The pulse can leave the laser with a chirp, a GDD of its own. Its power is the average power, at the repetition rate given.

### Launch from a fibre

A source can be a launch from a single-mode fibre, given its core diameter and NA, or its core and mode field diameter (the NA then follows). Its beam is then the fibre's mode, with its waist on the tip, by Marcuse's fit (see [Fibre optics](/jek/docs/jekray/fibre/#into-a-fibre)).

### Its body

A source is drawn in 3D as a laser module, a tube 60 mm long and 11 mm across (wider for a beam over 8 mm) held in a V-clamp. In its holder the tube is solid: light that meets it stops there. With no holder, or with its Body set to **None**, light goes past it. The **Body** section of its panel gives it a laser's housing instead:

| Body | What it is | As it comes |
|---|---|---|
| Laser head | a finned aluminium box with a black front plate | 120 × 60 × 50 mm, the beam 25 mm above its base |
| Tunable diode laser | a coloured cover on a black base, four screws in its top | 240 × 90 × 90 mm, the beam 50 mm above its base |
| HeNe tube | a cylinder in two clamping rings | 300 mm long, 45 mm across |

Set its size, how high the beam leaves above its base, its colour, the lettering on its top and whether it carries the yellow laser warning label (a HeNe tube does when you pick it). Under **External control** its back has two BNC jacks, for the power (mod) and the frequency (fm), and wires plug into them. The shapes are general ones, of no maker's laser. A housing stands on its own posts at the bench's beam height and needs no stock holder. If the beam is lower than the housing's base allows, the panel says how far the housing goes into the breadboard.

A housing is solid: it and its posts stop light that meets them, in the plane and at other heights. The light it gives is the same as with any other body.

A source's body can also be a **Chip**, a die a millimetre deep with no holder (a VCSEL, a laser diode), or **None**, only its glowing face, for a source standing inside a device modelled round it (a phone's dot projector, a torch, a scanner). A chip, None and a module in no holder stop no light but what comes straight back to where the light leaves, which ends there at any source.

## Settings

{% include jekray_params.html group="free" key="source" %}

## Assumptions

<div class="dx-warn" markdown="1">
- The beam is a Gaussian beam, or a sum of Hermite–Gauss modes. Light with other profiles (a top hat, a multimode diode's stripe) can be shaped after the source with a [stop](/jek/docs/jekray/free-space/stop/) or a [mask](/jek/docs/jekray/free-space/mask/).
- Light sent back to a laser's housing stops there. Its effect on the laser (feedback, a shifted or unstable frequency) is not worked out, whichever body it has.
- Separate sources never interfere. Two sources that should, need one to be split from the other.
- The ray fan's rays carry equal power: a fan is a uniform pupil, not a Gaussian one.
- A laser source is its steady output: no relaxation oscillations, no mode-locking dynamics and no semiconductor-laser model (carriers, gain compression, linewidth enhancement). Its light is classical: no squeezed light.
- A broadband source is traced at its centre wavelength: its bandwidth sets where its fringes fade, and does not spread its light through a lens, a prism or a grating. A lens of f = 50 mm in N-BK7 focuses 613 nm about 0.13 mm short of 653 nm, and a source with 40 nm of bandwidth at 633 nm shows none of it. To see the spread, give the source several wavelengths across the band, or use an [LED](/jek/docs/jekray/free-space/led/), whose band is traced.
</div>

## Related

- [Screen](/jek/docs/jekray/free-space/screen/), to see what arrives.
- [Concepts: launches and coherence](/jek/docs/jekray/concepts/#launches-and-coherence).
