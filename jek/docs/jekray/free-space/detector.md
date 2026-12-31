---
layout: docs
title: Photodetector
permalink: /jek/docs/jekray/free-space/detector/
redirect_from: /jek/docs/jekray2d/free-space/detector/
description: The JEKray free-space photodetector, a photodiode with a transimpedance amplifier, its DC level, beat notes, noise and demodulated output.
element: { palette: Free space, type: detector }
---

<p class="dx-lead">A free-space photodiode with a transimpedance amplifier in its housing, a voltage out. It takes in all of the light on its active area, and reads out the photocurrent, the output voltage, the beat notes in the light, the noise, and a demodulated signal such as a Pound–Drever–Hall error. The <b>Photodiode</b>, beside it in the Detectors group, is the same diode bare: its photocurrent out, no amplifier and no housing.</p>

## Photodetector and Photodiode

Each is the one or the other, as it was put on the bench; the panel names which.

- A new **Photodetector** is our own [PDVA-Si](/jek/products/photodetectors/), below. **Model** in its panel changes it to a general one, whose diode, gain and limit are yours to set. A photodetector on a bench made before the PDVA-Si was here stays general.
- A **general** photodetector stands in its housing, at a typical amplified detector's size: 50 mm across, 70 mm tall and 22 mm deep behind the diode's face, the diode's centre 20 mm below its top, with the threaded ring of its mount on the front round a bore 25.4 mm across (an SM1 lens tube's thread). The trace meets the housing as a closed box, the front open only over the bore, so light that misses the bore stops on the housing rather than passing through it, and what comes down the bore meets the diode as it would a bare one (the same plates as a covered [box](/jek/docs/jekray/boxes/)'s walls). Its BNC output and power socket are on its top, its gain switch and power light on its side; its post is screwed into the middle of its base.
- The **Photodiode** is the diode in a threaded black housing, with a BNC on its back, screwed into a fixed Ø1" lens mount on a post. A small diode's housing has the SM05 thread and goes into the mount through an SM05-to-SM1 adapter ring; a larger one's has the SM1 thread and goes straight into the mount. Its output is the photocurrent, in amps, for a [transimpedance amplifier](/jek/docs/jekray/electronics/tia/) or a scope. It has no housing in the trace: light beside it goes on.

## The PDVA-Si

A Hamamatsu S1223 photodiode in its can and an amplifier with a gain knob, in the PDVA-Si's own housing. The can's window is flush with the front ring, and the chip, 2.4 mm across the bench by 2.8 mm up from it, stands 1.3 mm behind it (**Mounted** turns the two about). The part's position is the chip's centre.

- **Mounted**: *Connectors up*, as a new one is, has the USB-C and SMA sockets on top and the knob at the side. *Knob up* has the knob on top and the sockets at the side.
- **Gain knob**: its eight positions, 0 to 70 dB in steps of 10 dB, are 1.5, 4.75, 15, 47.5, 150 and 475 kV/A, then 1.5 and 4.75 MV/A.
- **Output into**: the output is 0 to 3.3 V into a high impedance. Into 50 Ω it is half of that, limit and all.
- **Bandwidth, dark current and noise** are ordinary settings, not the PDVA-Si's figures.

The trace meets the housing as its front ring, its body and the can's rim, each a plate that stops light. Light reaches the chip only through the can's window.

## The model

### The light it takes in

A photodiode takes in $$\lvert E\rvert^2$$ over its active area, a disc of the diameter set or a rectangle of the width and height set (**Active area**). The Gaussian beams that reach it are rebuilt on its face as fields: each beam's $$q$$ in and out of the plane, where it lands, its tilt and its optical path. Beams of one launch add as fields, so a Michelson's output diode sees its fringe, and a beam larger than the diode is clipped. A beam cut on its way (by an iris, the housing's bore, a part's rim, or the edge of a part it went past) arrives with the cut's shadow on it: the cut's shape carried along the beam to the face, scaled by the beam's width there against its width at the cut, turned and mirrored by the mirrors, lenses and prisms on the way and turned over past each focus, and its power restored to the light inside the shadow, so the light that lands is cut once, to its shape. Where a cut's edge or the diode's rim crosses a cell of the grid the light is read on, the cell counts by the share of it inside, so the reading moves smoothly as the beam or the edge moves: a knife edge stepped across a beam reads the erf it should, to a part in 10⁴. A detector behind an iris of its own size reads what it reads without the iris. The shadow is followed back only while the beam goes straight on; past a mirror or a part that turns it, a cut is the beam's power alone, spread over its whole Gaussian. A beam landing above or below the centre, sloped, or on a diode tipped out of the plane is rebuilt where and as it lands (see [heights](/jek/docs/jekray/free-space/#heights)). A beam whose middle passes beside the diode is read for the part of it that lands. Separate launches add as powers. Ray fans count ray by ray.

What it reads follows the bench's [light model](/jek/docs/jekray/free-space/#the-light-model). The above is the Gaussian beams'. With the diffracted field, the diode takes $$\lvert E\rvert^2$$ of the field propagated to its face, which is slower but right where a beam's own Gaussian is not: a focus smaller than the diode's edges, or light diffracted past an edge. Driven by a circuit, its field is then worked out at each level of the drive in the background, and its output says it is being worked out until it is. While a sweep plays, a step whose field is not ready yet says so too, with the last figure shown faint. With rays, each ray's share of its source's power counts where it lands, and a laser's light arriving by two paths is not read (its fringe needs the phases rays do not carry).

### The light that misses it

**Misses its chip**, in the Readout, is the share of the light arriving at the detector that its chip does not catch: it lands on the can, on the housing, or, for a bare Photodiode, goes by. A new laser's beam (waist radius 2 mm) is wider than the PDVA-Si's chip, and about 35% of it misses. A lens in front brings that down. Beams that interfere on the chip are each counted apart, so a dark fringe is not light that missed. There is no such row for light that came by way of a cavity, for a [particle](/jek/docs/jekray/free-space/scattering/)'s scattered light, for rays on a bare Photodiode, or while the reading is a drive's mean.

### Position

A Photodetector or Photodiode reads all of the light on its face as one. To read where a beam lands, use the [QPD](/jek/docs/jekray/free-space/qpd/), a quadrant photodiode with X, Y and sum outputs.

### A particle's scattered light

Light scattered by a [Particle](/jek/docs/jekray/free-space/scattering/) arrives as a cone of rays that carry the scattered field. The detector adds their power, and adds their field to the beams of the same laser that land on it. The readout's **Scattered light** line gives the scattered power and what the interference adds or takes.

### Responsivity

The photocurrent is

$$
I = \mathcal R(\lambda)\, P,
$$

with the responsivity $$\mathcal R$$ (A/W) taken from a typical curve for the diode's material, silicon, InGaAs or germanium, or from Hamamatsu's curve for the S1223, at the light's wavelength, or set to a fixed value. Where light of several colours lands on it, each colour's mean, modulation and beat notes come out at that colour's responsivity.

### The amplifier

A Photodetector's transimpedance amplifier of gain $$G$$ (V/A) turns the current into a voltage, $$V = G I$$, up to its output limit, where it is clipped and says so (as an amplifier is: [Limits and clipping](/jek/docs/jekray/electronics/#limits-and-clipping)). Its bandwidth $$B$$ is a single pole: a beat note at frequency $$f$$ passes with the factor $$1/(1 + i f/B)$$. A Photodiode has no amplifier: its output is the current itself, through the same single pole of its own bandwidth.

### Beat notes

Light of one laser at two frequency offsets $$f_a$$ and $$f_b$$ (after an AOM, or an EOM's sidebands) beats at $$f_b - f_a$$:

$$
P(t) = P_\text{DC} + \sum 2\operatorname{Re}\!\left(\mathbf E_a\cdot\mathbf E_b^*\, e^{i2\pi(f_b - f_a)t}\right),
$$

with $$\mathbf E$$ the fields summed over the diode, and each pair of paths weighted by the laser's coherence at their delay. Two different lasers beat at the difference of their frequencies, with a wandering phase and a line as wide as both of theirs. The diode's **Signal** section shows the output on an oscilloscope, with [its 100 MHz bandwidth](/jek/docs/jekray/electronics/oscilloscope/#normal), and a spectrum analyser.

### Noise

The noise is shot noise on the photocurrent and dark current, the gain resistor's Johnson noise, and the amplifier's input current noise, over the noise bandwidth. The bandwidth $$B$$ is a single pole's 3 dB corner, so white noise through it counts over $$B_n = \tfrac{\pi}{2}B$$:

$$
\overline{i_n^2} = 2q\left(I + I_\text{dark}\right)B_n + \frac{4kTB_n}{G} + i_a^2 B_n, \qquad T = 295\ \text{K},
$$

and the signal-to-noise ratio is $$20\log_{10}(I / i_n)$$. With the output at its limit there is none (*none: at its limit*): what comes out is the limit, whatever the light does.

### Demodulation

Set a demodulation frequency $$f_d$$, and the output is mixed down at it, with a phase $$\phi_d$$. A tone of amplitude $$V$$ and phase $$\phi$$ at $$f_d$$ gives the DC output

$$
V_\text{mix} = \tfrac12 V \cos(\phi - \phi_d).
$$

With an EOM at the same frequency on the light going to a cavity, the reflected light gives a Pound–Drever–Hall error signal. Sweep the laser, or the cavity's length, to trace it out.

### Electrical output

The diode's output is also an electrical port, which can be wired to the [electronics](/jek/docs/jekray/electronics/): amplifiers, filters, lock-ins and instruments.

## Settings

{% include jekray_params.html group="free" key="detector" %}

## Assumptions

<div class="dx-warn" markdown="1">
- The responsivity curves are typical ones for each material, not a particular part's. The S1223's is read off its datasheet's chart.
- A PDVA-Si's window is not traced as glass. What it reflects is already in the measured response; the small shift it gives a slanted beam is left out. Its knob, sockets and screws are drawn, not traced.
- An output of a PDVA-Si into 50 Ω is halved by the 50 Ω in series with it. What you set in **Output into** is what counts, not what its output is wired to.
- The amplifier is linear up to its output limit, a single pole in frequency.
- The diode absorbs everything on its area; it does not reflect.
- A Photodetector's housing is a box of typical size, absorbing everything that lands on it. It stands upright: tipping or rolling the detector turns the diode but not its housing. A diode set wider than the bore (25.4 mm) is a bare large-area one, with no housing. Its BNC, power jack and gain knob are drawn, not traced.
- The light is classical. Shot noise is the classical limit of the photocurrent; there is no photon counting, no single-photon detection and no squeezed light below it.
</div>

## Related

- [Electronics: where light meets the electronics](/jek/docs/jekray/electronics/#where-light-meets-the-electronics).
- [EOM](/jek/docs/jekray/free-space/eom/), for Pound–Drever–Hall locking.
- [Screen](/jek/docs/jekray/free-space/screen/), for the profile of the light rather than its total power.
- [Fibre photodetector](/jek/docs/jekray/fibre/photodetector/), the fibre-coupled one, with balanced detection and noise from amplifier ASE.
