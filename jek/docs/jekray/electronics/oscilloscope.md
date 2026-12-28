---
layout: docs
title: Oscilloscope
permalink: /jek/docs/jekray/electronics/oscilloscope/
redirect_from: /jek/docs/jekray2d/electronics/oscilloscope/
description: "The JEKray oscilloscope: two channels rebuilt from their tones, with a band for the noise, as a settled waveform or rolling with the bench."
element: { palette: Electronics, type: elec, kind: scope }
---

<p class="dx-lead">A two-channel oscilloscope. It shows the waveforms reaching its inputs over a time span, with a band for their noise, or, in Roll mode, how a level changes as a sweep plays.</p>

## Ports

Two inputs, **ch1** (red) and **ch2** (blue). It has no outputs.

## The model

The scope goes with the [bench's view](/jek/docs/jekray/electronics/#on-the-bench). In Steady state it shows the settled waveform, as in Normal. In Live and Slow motion it rolls if a signal on either channel is slow enough to be seen moving, and otherwise shows the waveforms. **Mode** holds it to Normal or to Roll.

### Normal

Each channel is rebuilt from its DC and tones over the time span,

$$
v(t) = v_\text{DC} + \sum_j \operatorname{Re}\!\left(c_j\, e^{i 2\pi f_j t}\right),
$$

from $$t = 0$$, where every generator's cycle starts. The tones are those the scope lets through: its 100 MHz bandwidth is one pole, $$1/(1 + i f/B)$$, on each channel and on its external trigger. A 100 MHz sine is drawn at 0.71 of its size and an eighth of a cycle late, and a 2 GHz, 2 V sine at 0.1 V. A generator's waveform has its first 99 harmonics, so the corners of a short pulse are a little out: a 5 ns, 1 V pulse at 10 MHz reads 0.960 V where one pole gives 0.957 V. A [clipped](/jek/docs/jekray/electronics/#limits-and-clipping) signal has more tones than are kept of it, so it is drawn and measured from how it was made, at each moment, and then put through the pole. Its measurements and its math trace are of the signal after the pole. Use the [spectrum analyser](/jek/docs/jekray/electronics/spectrum-analyser/) for faster signals. Round the trace is a band of $$\pm 1\sigma$$ for the noise that comes through the same pole. Tones too fast to draw over the span fill a lighter band, from the least to the most the waveform reaches, as on a real scope. On auto the span is three periods of the slowest tone. A channel with nothing on it but noise has “noise alone” beside its scale.

### Roll

Roll shows the level recorded as a parameter sweep plays, over the last span of the sweep's clock (10 s on auto). Slow changes, a mirror scanning or a laser tuning, show as they happen. Where a drive slow enough to be seen plays beside the sweep, its waveform is drawn as each step of the sweep has it. When nothing changes the trace is flat, with the same bands. With no sweep playing, Roll scrolls on the bench's clock, slowed with it in Slow motion. While a servo’s loop is still being worked out for the bench as it stands, that part of the trace is drawn dimmer and the time axis says so.

### Scales

Each channel has its own vertical scale, channel 1's on the left and channel 2's down the right, on eight divisions. Each is set as so much a division about an offset (the level at the centre line), or left at 0 for auto. In the panel, two channels on auto share one scale when they are of a size and apart. Otherwise channel 1 is drawn in the upper half and channel 2 in the lower, each with its ticks beside its own half. A math trace is drawn on the scale of a channel in its own unit, widened to hold it. A product, in V², has the full height, and what the foot and the top of the screen are for it is said under the traces.

### XY

With **Display** on XY the panel and the 3D screen draw channel 2 against channel 1, over one common cycle of the two. In Live and Slow motion a dot marks the moment. It needs both channels wired.

### Trigger

Left on **Free run**, a trace starts at t = 0, as it always has. Set to a **Rising** or **Falling edge**, Normal starts the trace at the first moment, in one period of the slowest tone, when its **Trigger source** channel (the other if that one is not wired) crosses the **Trigger level** that way. **Delay after the trigger**, its horizontal position, starts the trace that long after (or, negative, before) that moment. Both channels start there. A level the signal never reaches leaves the trace running free. In 3D its SLOPE key steps through the three, the LEVEL knob above it moves the level a fifth of a division a click, and SOURCE switches the channel it watches. The horizontal POSITION knob moves the delay a division a click.

### Measurements

Choose up to four with **Measurement 1** to **Measurement 4** in its panel: their numbers are listed under its traces, and on its screen in 3D. Choosing one switches **Measurements** on.

With **Measurements** on and none chosen, both show each channel's frequency (how often it rises through the middle of its swing) and its peak-to-peak swing, from the least to the most its waveform reaches, with two standard deviations of its noise either side.

### Coupling, bandwidth limit and averaging

Each channel's **coupling**: DC passes everything; AC puts a first-order high-pass at 10 Hz before it, so its level is kept out; GND shows a flat zero. **Bandwidth limit** at 20 MHz moves the scope's one pole there from 100 MHz, narrowing the noise band and slowing fast edges. **Averages** of 4 to 256 sweeps keep the tones, which each triggered sweep catches at the same moment, and divide the noise's power by the count, so its band narrows by the square root.

### Math

The **Math trace** is channel 1 plus channel 2, channel 1 less channel 2, or their product (in V²), worked out from the two as shown (after coupling and the rest), and drawn in orange on its own scale. It needs both channels wired.

### Its front in 3D

Its controls are in engraved fields, as a bench scope's are. VERTICAL has each channel's VOLTS/DIV knob, its CH key and its POSITION knob, with the MATH key between the two channels. HORIZONTAL has TIME/DIV, ROLL and its POSITION (the trigger's delay); TRIGGER its LEVEL, MENU and 50 %. MEASURE, ACQUIRE, CURSOR, DISPLAY and SAVE open their menus from the row over the screen's right, beside DEFAULT, AUTO, RUN/STOP and SINGLE.

A key's name never changes: what it sets shows by its light or on the screen. A menu opens over the foot of the screen, a box over each of the five keys under it: the box's name, and under it, reversed, what it is set to. A key under a box steps that setting; the ADJUST knob turns the one the menu's knob works on, and SELECT takes it.

- **CH1, CH2**: pressed, the channel shows and its menu opens (coupling DC, AC or GND, the 20 MHz bandwidth limit, invert, volts/div to fit, position to zero). Pressed again with its menu open, the channel is hidden. Its key is lit while it shows.
- **MATH**: its menu sets the trace (off, CH1 + CH2, CH1 − CH2, CH1 × CH2, or FFT) and which channel the FFT is of. The FFT is drawn at 10 dB a division over the screen's width, from 0 Hz to 120 bins of one over the sweep.
- **TRIGGER MENU**: the mode (AUTO runs free when nothing triggers it; NORMAL keeps the screen empty, WAIT at its foot, until something does), the source (CH1, CH2 or EXT), the slope (rising, falling, none) and the level to zero. 50 % sets the level halfway between its source's highest and lowest. SINGLE holds the next sweep that triggers, as RUN/STOP holds the screen.
- **EXT TRIG** is an input on the front, under TRIGGER. Its level is read at the scale of CH1.
- **ACQUIRE**: averaging, 1 to 256 sweeps.
- **CURSOR**: two time cursors (Δt and 1/Δt shown) or two voltage cursors (ΔV) on a channel. SELECT picks A, B or both and ADJUST moves them.
- **MEASURE**: up to four measurements of either channel, picked with ADJUST and added with SELECT: frequency, period, peak to peak, maximum, minimum, mean, RMS, rise and fall time (10 % to 90 %), duty cycle, and how far CH2 is behind CH1, as a phase or as a delay (negative where it is ahead). With none picked it shows each channel's frequency and peak to peak.
- **DISPLAY**: YT, or XY (CH1 across, CH2 up).
- **SAVE**: the traces as numbers (CSV, 1000 rows) or the screen as a picture (PNG), from the USB port, with a free account.
- **DEFAULT** puts every setting back to a new scope's.

The **probe compensation** output (1 kHz, 3 V) puts out a square wave from 0 V to 3 V, which can be wired anywhere on the bench. The hold, the menus, the cursor picked and what is being typed are the view's own: they are not saved with the bench and do not change the circuit. The cursors and the FFT are on its screen in 3D; its panel lists the measurements, and its trace follows its channels' settings, the trigger's source and mode.

## Settings

{% include jekray_params.html group="elec" key="scope" %}

## Readouts

Its panel begins with the traces. Where something on the bench drives the light, the heading says of which moment they are: **now** or **paused** as they roll, **settled** for the settled waveform, and **being worked out** while a servo's loop they come by is not solved yet. They can be saved as a picture (PNG) or as their numbers (CSV) with a free account.

## Assumptions

<div class="dx-warn" markdown="1">
- The steady state only: the trace is what the circuit settles to, not a transient after a change.
- Noise is drawn as a band, not as a random trace.
- Its inputs do not load the circuit.
- The trigger picks where a steady-state trace starts. There is no jitter on it and no hold-off.
- The AC coupling's corner (10 Hz), its bandwidth (100 MHz) and the bandwidth limit (20 MHz) are a typical scope's, each one pole.
- Averaging takes every tone as locked to the trigger, so none averages away.
</div>

## Related

- [Spectrum analyser](/jek/docs/jekray/electronics/spectrum-analyser/).
- [Photodetector](/jek/docs/jekray/free-space/detector/), whose Signal views share this scope.
