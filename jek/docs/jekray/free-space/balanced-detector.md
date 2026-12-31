---
layout: docs
title: Balanced photodetector
permalink: /jek/docs/jekray/free-space/balanced-detector/
description: The JEKray balanced photodetector, two photodiodes in one housing and an amplifier on the difference of their photocurrents, for homodyne and heterodyne detection and interferometers.
element: { palette: Free space, type: detector }
---

<p class="dx-lead">Two photodiodes side by side in one housing, and one amplifier on the difference of their photocurrents. Put the two outputs of a beamsplitter on them: light and noise common to both cancel, and what differs, an interferometer's fringe or a beat note, is read on its own.</p>

It is in the Detectors group beside the Photodetector. Its beams must arrive side by side, Spacing apart: fold one of them with a mirror.

## The model

### Its diodes

The diode marked + is on the left of the way the detector faces, the one marked − on its right. Each is a photodiode in its own right, met by the light where it stands and read as a [Photodetector's](/jek/docs/jekray/free-space/detector/) is, in rays, Gaussian beams and the diffracted field alike. Light that lands between the bores stops on the housing. The housing is wide and low, with the three outputs and the power socket in a row on its top.

As with any detector, rays have no phase: in Rays two paths of one laser on a diode are not read. Use Gaussian beams or the diffracted field for an interferometer.

### Its output

With photocurrents $$I_+$$ and $$I_-$$, and a transimpedance gain $$G$$:

$$
V = G\,(I_+ - k\,I_-), \qquad k = 1 - 10^{-\text{CMRR}/20}.
$$

Two diodes are never quite alike. $$k$$ is their mismatch, set by the common-mode rejection: of light that is the same on both, the photocurrent left is CMRR dB below either one's. The Readout gives what is left as the **Common-mode leak**, $$(1-k)\,I_-$$, so the photocurrent is the difference of the two and this. With light on one diode alone nothing is common to both, and there is none: with it on − alone, − reads low by its mismatch.

The line under its name gives the difference of the light, + minus −, and the output, and says when the output is clipped at its limit. On the bench each diode's window has its + or − beside it.

At the two outputs of an interferometer with total power $$P$$ and full contrast, the difference swings between $$+P$$ and $$-P$$, and is nothing at the middle of the fringe, whatever the power. A [servo](/jek/docs/jekray/electronics/servo/) wired to it holds the interferometer there.

### Noise

The shot noise of the two does not cancel. The output carries both photocurrents' and both dark currents', with one feedback resistor's and one amplifier's, over the noise bandwidth $$B_n = \tfrac{\pi}{2}B$$:

$$
\overline{i_n^2} = 2q\,\big(I_+ + I_- + 2 I_\text{dark}\big)B_n + \frac{4kTB_n}{G} + i_a^2 B_n.
$$

### Electrical outputs

Three ports: **mon +** and **mon −**, each diode on its own at the same gain, and **out**, the difference. Beat notes reach the output with their phases, so notes that are opposite on the two diodes add and notes that are alike cancel.

## Settings

{% include jekray_params.html group="free" key="detector" %}

## Assumptions

<div class="dx-warn" markdown="1">
- The mismatch is one number, the same at every frequency and colour, and always the − diode that gives less.
- The two diodes and their monitors share one gain, bandwidth and output limit, each a single pole in frequency.
- The diodes' dark currents are alike.
</div>

## Related

- [Photodetector](/jek/docs/jekray/free-space/detector/), one diode and its amplifier.
- [QPD](/jek/docs/jekray/free-space/qpd/), four quarters that read a beam's position.
- [Fibre photodetector](/jek/docs/jekray/fibre/photodetector/), which can be balanced too.
