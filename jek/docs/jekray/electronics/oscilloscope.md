---
layout: docs
title: Oscilloscope
permalink: /jek/docs/jekray/electronics/oscilloscope/
redirect_from: /jek/docs/jekray2d/electronics/oscilloscope/
description: "The JEKray oscilloscope: two channels rebuilt from their tones, with a band for the noise, in Normal or Roll mode."
element: { palette: Electronics, type: elec, kind: scope }
---

<p class="dx-lead">A two-channel oscilloscope. It shows the waveforms reaching its inputs over a time span, with a band for their noise, or, in Roll mode, how a level changes as a sweep plays.</p>

## Ports

Two inputs, **ch1** (red) and **ch2** (blue). It has no outputs.

## The model

### Normal

Each channel is rebuilt from its DC and tones over the time span,

$$
v(t) = v_\text{DC} + \sum_j \operatorname{Re}\!\left(c_j\, e^{i 2\pi f_j t}\right),
$$

from $$t = 0$$, where every generator's cycle starts. Round it is a band of $$\pm 1\sigma$$ for the noise, the rms of the noise density up to the scope's 100 MHz bandwidth. A tone too fast to draw over the span fills a lighter band as wide as its swing, as on a real scope. On auto the span is three periods of the slowest tone.

### Roll

Roll shows the level recorded as a parameter sweep plays, over the last span of the sweep's clock (10 s on auto). Slow changes, a mirror scanning or a laser tuning, show as they happen. When nothing changes the trace is flat, with the same bands.

### Scales

Each channel has its own vertical scale, channel 1's on the left and channel 2's down the right, on eight divisions. Each is set as so much a division about an offset (the level at the centre line), or left at 0 for auto.

### Trigger

Left on **Free run**, a trace starts at t = 0, as it always has. Set to a **Rising** or **Falling edge**, Normal starts the trace at the first moment, in one period of the slowest tone, when its **Trigger source** channel (the other if that one is not wired) crosses the **Trigger level** that way. **Delay after the trigger**, its horizontal position, starts the trace that long after (or, negative, before) that moment. Both channels start there. A level the signal never reaches leaves the trace running free. In 3D its SLOPE key steps through the three, the LEVEL knob above it moves the level a fifth of a division a click, and SOURCE switches the channel it watches. The horizontal POSITION knob moves the delay a division a click.

### Measurements

With **Measurements** on, its screen in 3D shows each channel's frequency (its slowest tone's) and its peak-to-peak swing, counting the band of tones too fast to draw and two standard deviations of its noise either side.

### Coupling, bandwidth limit and averaging

Each channel's **coupling**: DC passes everything; AC puts a first-order high-pass at 10 Hz before it, so its level is kept out; GND shows a flat zero. **Bandwidth limit** at 20 MHz puts one pole there, narrowing the noise band and slowing fast edges. **Averages** of 4 to 256 sweeps keep the tones, which each triggered sweep catches at the same moment, and divide the noise's power by the count, so its band narrows by the square root.

### Math

The **Math trace** is channel 1 plus channel 2, channel 1 less channel 2, or their product (in V²), worked out from the two as shown (after coupling and the rest), and drawn in orange on its own scale. It needs both channels wired.

### Its front in 3D

Its controls are in engraved fields, as a bench scope's are. VERTICAL has each channel's VOLTS/DIV knob, its CH key and its POSITION knob, with MATH and BW 20M (the bandwidth limit) between the two channels. HORIZONTAL has TIME/DIV, ROLL and its POSITION; TRIGGER its LEVEL, SLOPE and SOURCE. MEASURE, AVERAGE, AUTO and RUN/STOP are in a row over them, and each channel's input is under its own column.

As on a real scope, a key's name never changes: what it sets shows by its light or on the screen. CH1 and CH2 step each channel's coupling through DC, AC and GND, shown after the channel's scale across the top of the screen; MATH steps through its math traces (M+, M−, M× on the screen), BW 20M turns the limit on and off, and MEASURE and AVERAGE turn theirs on, each with its light. SLOPE steps the trigger through free running, rising and falling, and SOURCE switches the channel it watches: the screen's foot, on the right, shows the trigger (CH1↑0V, CH1 FREE), the averages, BW and the delay. RUN/STOP holds the screen on what it shows, and lights red, until it is pressed again. The hold is the view's own: it is not saved with the bench and does not change the circuit.

## Settings

{% include jekray_params.html group="elec" key="scope" %}

## Readouts

Its panel draws the traces, which can be saved as a picture (PNG) or as their numbers (CSV) with a free account.

## Assumptions

<div class="dx-warn" markdown="1">
- The steady state only: the trace is what the circuit settles to, not a transient after a change.
- Noise is drawn as a band, not as a random trace.
- Its inputs do not load the circuit.
- The trigger picks where a steady-state trace starts. There is no jitter on it and no hold-off.
- The AC coupling's corner (10 Hz) and the bandwidth limit (20 MHz, one pole) are a typical scope's.
- Averaging takes every tone as locked to the trigger, so none averages away.
</div>

## Related

- [Spectrum analyser](/jek/docs/jekray/electronics/spectrum-analyser/).
- [Photodetector](/jek/docs/jekray/free-space/detector/), whose Signal views share this scope.
