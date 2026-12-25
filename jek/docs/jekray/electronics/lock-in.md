---
layout: docs
title: Lock-in amplifier
permalink: /jek/docs/jekray/electronics/lock-in/
redirect_from: /jek/docs/jekray2d/electronics/lock-in/
description: "The JEKray lock-in amplifier: demodulation at its reference (or a harmonic) into X and Y in rms, through a low-pass of set time constant and slope, with its noise and settling time."
element: { palette: Electronics, type: elec, kind: lockin }
---

<p class="dx-lead">A lock-in amplifier picks out the part of a signal at its reference frequency and rejects the rest. It reads a weak, chopped or modulated signal out of noise far larger than it.</p>

## Ports

Inputs **signal** (its A input) and **ref**, outputs **x** and **y**, then **b**, its second signal input for A − B, and **sine out**, its oscillator's output. (b and sine out are numbered after the outputs, so a bench saved before they were added keeps its wires.)

## The model

### The reference

With **Reference** on External, it locks to what reaches its ref input. On Internal, it locks to its own oscillator at the **Internal frequency**, and its ref input is not read.

The lock-in locks to its reference's fundamental: the lowest tone within a tenth of the strongest. A square TTL reference, a generator's sync or a chopper's, locks to its first harmonic. Set a harmonic $$h$$ and it detects at $$h$$ times the fundamental. Zero phase is where the fundamental rises through zero, as a bench lock-in sets it from a TTL edge; at harmonic $$h$$ it is a sine $$h$$ times as fast rising through zero at that same edge. The phase setting $$\theta$$ adds to it.

### Demodulation

The signal is multiplied by two references in quadrature, then low-pass filtered:

$$
X = \Big\langle v(t)\,\sqrt2\cos(\omega t + \theta)\Big\rangle_\text{LP}, \qquad
Y = \Big\langle v(t)\,\sqrt2\cos(\omega t + \theta + 90^\circ)\Big\rangle_\text{LP},
$$

with $$\omega = 2\pi h f_\text{ref}$$. A signal $$A\cos(\omega t + \phi)$$ gives

$$
X = \frac{A}{\sqrt2}\cos(\phi - \theta), \qquad Y = \frac{A}{\sqrt2}\sin(\phi - \theta), \qquad R = \sqrt{X^2 + Y^2},
$$

in rms units, as a bench lock-in reads them. So a sine of amplitude $$A$$ in phase reads $$X = A/\sqrt2$$, and $$\arctan(Y/X)$$ is how far the signal leads the reference.

### The filter

The low-pass is $$n$$ poles (6, 12, 18 or 24 dB an octave) of time constant $$\tau$$:

$$
H(f) = \frac{1}{\left(1 + i 2\pi f\tau\right)^{n}}.
$$

What it does not remove of the mixer's other products is left on X as ripple, and the lock-in says when that is large: lengthen the time constant or steepen the slope. It settles to 99 % in about 5, 7, 9 or 10 time constants for 1 to 4 poles.

### Noise

The noise on X and Y is the noise density beside the reference, moved to DC by the mixer (see [Mixer: noise](/jek/docs/jekray/electronics/mixer/#noise)), times the filter's equivalent noise bandwidth:

$$
\sigma_X = \sqrt{S_\text{mix}(0)\,\mathrm{ENBW}}, \qquad
\mathrm{ENBW} = \frac{1}{4\tau},\ \frac{1}{8\tau},\ \frac{3}{32\tau},\ \frac{5}{64\tau}
$$

for 1 to 4 poles. A longer time constant narrows it, at the cost of a slower response.

### Outputs

The **x** and **y** outputs carry X and Y on, as signals: their DC level, the ripple and the noise. Wire them to a scope, a DAQ or a summing junction.

### Its input

**Input** picks what it reads. On A, its signal input. On A − B, the difference of its signal input and **b**, taken at its input before anything else, so what the two carry alike cancels. On I (1 MΩ) or I (100 MΩ), a current through its own transimpedance stage, read in amps:

| Input | Gain (V/A) | Bandwidth | Current noise |
|---|---|---|---|
| I (1 MΩ) | 10⁶ | 70 kHz | 130 fA/√Hz |
| I (100 MΩ) | 10⁸ | 2 kHz | 13 fA/√Hz |

The stage is one pole at its bandwidth, and its current noise is added before the mixers. Wire a photodiode's current straight in. A voltage wired to a current input is read as amps, with a note.

### Sensitivity

With **Sensitivity** at 0, as before it had one, the x and y outputs carry X and Y themselves. The row **Outputs carry** says which. Set to a full scale (in volts, or amps on a current input), they carry X and Y as volts: 10 V when X or Y equals the sensitivity,

$$
V_x = 10\ \text{V}\ \frac{X}{S}, \qquad V_y = 10\ \text{V}\ \frac{Y}{S}.
$$

Past it the output overloads: the OVERLOAD light comes on and the outputs are clipped at ±10 V, and a note says so. In 3D the SENSITIVITY field's ▼ ▲ keys step through 1-2-5 sensitivities from 2 nV to 1 V (on a current input, each over the stage's gain), and AUTO GAIN picks the least that holds R with a tenth to spare.

### SINE OUT

Its sine out carries a sine of **Sine out** volts rms, rising through zero where the reference does: its own oscillator's on Internal, one locked to the reference on External. Wired round through the bench (a laser's modulation, a photodiode) back into its own signal input it is no loop: on Internal its oscillator is known before anything it reads.

### Input coupling and overload

With **Input coupling** on AC, the signal passes a first-order high-pass at 0.16 Hz before the mixers, so its DC level and the slowest tones are kept out. DC passes everything.

In 3D each display shows, beside its name, the settings that go with it: X its sensitivity, Y its time constant and slope, the reference its phase and the harmonic it detects. The keys that set them are in engraved fields beside the displays (SENSITIVITY, TIME CONSTANT, PHASE, with the ADJUST knob for the phase); the coupling, input, reference, oscillator frequency and harmonic keys are in cells under them, a light over each choice. Its OVERLOAD light in 3D comes on when the signal's peak passes 1.41 V (1 V rms full scale), as volts after its current stage on a current input, or when X or Y passes its sensitivity. The peak is taken from the waveform over one period of its tones' common period. The light warns that a real lock-in would clip; X and Y are still worked out as if it did not.

## Settings

{% include jekray_params.html group="elec" key="lockin" %}

## Readouts

The reference frequency (and the harmonic detected), X, Y, R and θ, the noise on X and Y with its noise bandwidth and the ratio R/σ, the settling time, and any ripple the filter leaves. It notes when the reference carries no tone, or the signal has nothing at the detection frequency.

## Assumptions

<div class="dx-warn" markdown="1">
- The steady state: X and Y are what the filter settles to. Its settling time is reported, not simulated.
- An ideal, analogue lock-in: no reserve to overload, and no harmonics of its own reference.
- The AC coupling's corner (0.16 Hz) and the input's full scale (1 V rms) are a typical bench lock-in's.
- Overload is shown, not modelled: X and Y stay linear past it.
- The current input's gains, bandwidths and current noise are a typical bench lock-in's (table above); its voltage input adds no noise of its own.
- Its outputs follow X and Y at any speed: what reaches them is the filter's output, scaled.
</div>

## Related

- [Electronics: the lock-in amplifier](/jek/docs/jekray/electronics/#the-lock-in-amplifier).
- [Optical chopper](/jek/docs/jekray/free-space/chopper/) and [signal generator](/jek/docs/jekray/electronics/signal-generator/), for its reference.
- [Mixer](/jek/docs/jekray/electronics/mixer/).
