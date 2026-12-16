---
layout: docs
title: Spectrum analyser
permalink: /jek/docs/jekray/electronics/spectrum-analyser/
redirect_from: /jek/docs/jekray2d/electronics/spectrum-analyser/
description: "The JEKray spectrum analyser: each tone at its rms level in dBV over the noise in the resolution bandwidth."
element: { palette: Electronics, type: elec, kind: spec }
---

<p class="dx-lead">An electrical spectrum analyser. It shows the signal reaching it against frequency: each tone as a peak at its rms level, over the noise floor in its resolution bandwidth.</p>

## Ports

One input, **in**. It has no outputs.

## The model

Each tone of amplitude $$\lvert c\rvert$$ shows as a peak at its rms level, in dB of a volt (or an amp, for a current):

$$
L_\text{tone} = 20\log_{10}\frac{\lvert c\rvert}{\sqrt2}\ \text{dBV}.
$$

The noise shows as its density times the resolution bandwidth $$b$$:

$$
L_\text{noise}(f) = 10\log_{10}\big(S(f)\, b\big)\ \text{dBV}.
$$

So narrowing the resolution bandwidth lowers the noise floor and leaves the tones where they are, as on a real analyser. The frequency axis is log or linear, between two frequencies set or, at 0, automatic. The vertical axis runs down from a top level, at so many dB a division, or automatic.

### Its attenuator and noise floor

Its input goes through an **attenuator** to its mixer. Its own noise, a displayed average noise level of −150 dBm/Hz in 50 Ω at 0 dB (7 nV/√Hz), is added to what it shows, and rises 10 dB for every 10 dB of attenuation, as it is referred back to the input:

$$
S_\text{floor} = 5\times10^{-17}\ \text{V}^2/\text{Hz} \times 10^{\,a/10}.
$$

On Auto it picks the least attenuation, in 10 dB steps up to 70 dB, that keeps the mixer under −10 dBm (0.1 V peak, counting three standard deviations of the noise). Past 0 dBm at the mixer (0.32 V peak) the input overloads: its OVLD light comes on in 3D and its readout says so. Set by hand, a small attenuation shows a lower floor and risks the overload; a large one is safe and shows a higher floor. In 3D the ATTEN key steps through Auto and 0 to 70 dB, its light on while set by hand, and its screen shows the attenuation.

### Marker

With **Marker** on the highest peak, its screen in 3D marks the highest point of its trace and shows its frequency and level. In 3D its front is laid out as the oscilloscope's: FREQ, AMPTD, BW and MARKER beside the screen each open a menu, its light on while it is open, whose items are over the five keys under the screen. FREQ has START, STOP, the span to fit its tones and the frequency axis (log or linear); AMPTD the reference level, dB per division and the attenuator; BW the resolution bandwidth and a step narrower or wider; MARKER the marker on the highest peak. An item that is a value (START, STOP, the reference level, RBW) is picked for the DATA ENTRY field (▶ on the screen): its keypad types a value in, taken with kHz, MHz or ENTER (Hz, or dB for the level), and the ADJUST knob steps it. AUTO sets the span to fit its tones; PRESET puts its settings back to a new analyser's. The OVLD light is beside them.

## Settings

{% include jekray_params.html group="elec" key="spec" %}

## Readouts

Its panel draws the spectrum, which can be saved as a picture (PNG) or as its numbers (CSV) with a free account.

## Assumptions

<div class="dx-warn" markdown="1">
- No spurs, and no compression: overload is shown, and what it shows stays linear past it.
- Its noise floor (−150 dBm/Hz in 50 Ω at 0 dB) and mixer levels (−10 dBm for Auto, 0 dBm to overload) are a typical bench analyser's. A current reaching it has no floor added.
- Tones are drawn as peaks at their frequencies, not swept through the filter's shape.
</div>

## Related

- [Oscilloscope](/jek/docs/jekray/electronics/oscilloscope/).
- [Optical spectrum analyser](/jek/docs/jekray/fibre/osa/), for the light.
