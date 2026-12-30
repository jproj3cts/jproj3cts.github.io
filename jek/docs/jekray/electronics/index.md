---
layout: docs
title: Electronics
permalink: /jek/docs/jekray/electronics/
redirect_from: /jek/docs/jekray2d/electronics/
description: How JEKray models the electronics of an experiment, as steady-state tones and noise through amplifiers, filters, mixers and instruments, and how they meet the light.
---

<p class="dx-lead">The electronics of an experiment are drawn as a block diagram and joined by wires: generators, amplifiers, filters, mixers, and the instruments that read them. Signals are worked out in the steady state, as a DC level, a set of tones and a noise spectrum.</p>

## Signals

A signal is what a block hands on. It has three parts:

- a DC level;
- tones, each a frequency $$f_j$$ and a complex amplitude $$c_j$$;
- noise, as a one-sided power spectral density $$S(f)$$ on a logarithmic grid of frequencies, in V²/Hz (or A²/Hz for a current).

Together:

$$
v(t) = v_\text{DC} + \sum_j \operatorname{Re}\!\left(c_j\, e^{i 2\pi f_j t}\right) + n(t), \qquad \langle n^2 \rangle = \int S(f)\, \mathrm df.
$$

Each block is directional: inputs on its left, outputs on its right. A wire runs from one output to one input, and an output may feed any number of inputs.

## Linear blocks

A linear block with transfer function $$H(f)$$ multiplies each tone by $$H(f_j)$$, and the noise density by $$\vert H(f)\vert ^2$$.

An amplifier of gain $$G$$ and bandwidth $$B$$ is a single pole. It adds its own input noise $$e_n$$ (V/√Hz), referred to its input:

$$
H(f) = \frac{G}{1 + i f / B}, \qquad S_\text{out}(f) = \vert H(f)\vert ^2 \left(S_\text{in}(f) + e_n^2\right).
$$

A transimpedance amplifier turns a current into a voltage the same way. Its gain $$G$$ is in V/A, and its noise is the input current noise $$i_n$$ plus the feedback resistor's own, $$4kT/G$$.

Filters are Butterworth, of order 1 to 4. With $$s = i f / f_c$$, the low-pass is

$$
H(s) = \prod_{k=1}^{n} \frac{-p_k}{s - p_k}, \qquad p_k = \exp\!\left(i\pi\,\frac{2k + n - 1}{2n}\right).
$$

The high-pass maps $$s \to 1/s$$. The band-pass maps $$s \to (s^2 + 1)/(b\,s)$$, with $$s = i f / f_0$$ and $$b$$ the bandwidth over the centre frequency.

## Limits and clipping

An amplifier, a TIA, a photodetector's amplifier, a lock-in's outputs and a [servo](/jek/docs/jekray/electronics/servo/)'s output have output limits, and a DAQ has its range. A signal that stays inside its limit, with three times its noise's rms to spare, passes as it is. One that reaches past it is clipped there:

- **Tones that share a period** (all harmonics of one frequency, such as 2 kHz and 3 kHz, harmonics of 1 kHz): the waveform through one period is held at the limit, and the DC and harmonics are read from it. The block says for how much of each period it is held.
- **Noise**, alone or with tones: the waveform is averaged over the noise at each moment, taken as Gaussian, so the DC and tones are exact. The noise that comes out is split as Bussgang's theorem splits it. The part in step with the input's noise is exact: the input's noise multiplied by the share of the time the block is not at its limit, through the period. The rest has its power exact and its spectrum taken as the input noise's shape.
- **Tones that share no period** (1 kHz and 1.4142 kHz, say): the frequencies they are made of, up to five, are found, and the waveform is held at the limit at some 130,000 to 260,000 sets of moments spread evenly over all their cycles at once. Its harmonics and its products at $$n_1 f_1 + n_2 f_2 + \dots$$ are read from it by one Fourier transform. Each is right to 0.001% of the limits' range for two frequencies, 0.01% for three or four and 0.06% for five. The 4000 strongest are kept, up to 10 GHz. The waveform itself goes on with the signal, so a second limit after the first, a sum, a mixer, or light that the signal drives, acts on all of it and not on the tones kept. Two limits in a row are right to the same figures. On a busy four-core machine, changing the signal held the page for 0.1 to 0.3 s. Moving a part, with the signal as it was, did so for under 0.15 s.
- **Seen through time**, a clipped signal is worked out at each moment from how it was made: its tones as they were before any limit, then each limit, filter, sum, mixer or light's curve it has been through. An [oscilloscope](/jek/docs/jekray/electronics/oscilloscope/)'s trace, its measurements and its trigger come from that and not from the tones kept, and so does the level at which the signal holds a part in Live and Slow motion. Sines at 1.23, 2.72 and 3.14 Hz through gains of 20 and 2 come to the second limit as steeply as they do at 40 times, and stay flat there. Two cases are still drawn from the tones kept, with soft edges: a waveform with steps in it (a square, a sawtooth, a pulse or a comparator's output) that is clipped, and a signal with a frequency too quick to draw over the trace's time span, or in Live too quick to be seen, beside its slow ones.
- **Two tones closer than a part in 10⁹** (1 GHz and 1 GHz + 1 Hz) that a sum block brings together are added as one frequency and do not beat, and the block says so.
- **Tones of more than five frequencies** that share no period: the block's output is not worked out. It says so, and so does every block it feeds. An oscilloscope or analyser leaves that input undrawn.

The comparator, a custom component's function and a servo's integrator limit follow tones that share a period, and noise, in the same way. Tones that share no period are not worked out through them, and they say so. Nor are they through a limit met inside a servo's loop, which is stepped through time.


## The mixer

A mixer multiplies its two inputs, with a gain $$k$$ (1/V). Tone by tone,

$$
k\operatorname{Re}\!\left(a e^{i\omega_1 t}\right)\operatorname{Re}\!\left(b e^{i\omega_2 t}\right) = \frac{k}{2}\operatorname{Re}\!\left(ab\, e^{i(\omega_1 + \omega_2)t}\right) + \frac{k}{2}\operatorname{Re}\!\left(a b^*\, e^{i(\omega_1 - \omega_2)t}\right),
$$

and each input's DC carries the other's tones through. The noise on one input is moved by the other's tones. That is how a lock-in turns the noise beside its reference into noise at DC.

## Generators

A signal generator's waveform (sine, square, triangle or pulse, with a duty cycle) is its Fourier series, up to the 99th harmonic. Its sync output is a 0–5 V square wave at its frequency, as a TTL reference. A noise source is white up to its bandwidth.

## Non-linear blocks

- **[Custom component](/jek/docs/jekray/electronics/custom-component/) (experimental).** A function you write converts a voltage or a current, applied to the signal as it is in time.
- **Comparator.** For a periodic input, the crossings over one period are found and the output's Fourier series is worked out from them exactly, since the output is piecewise constant.
- **DAQ.** The input is sampled at $$f_s$$. Each tone lands at its alias in $$0$$ to $$f_s/2$$. The noise, with the quantisation's own $$\Delta^2/12$$ for a step $$\Delta$$, folds into that band.

## The lock-in amplifier

A lock-in locks to its reference's fundamental, times the harmonic asked for. Zero phase is where that fundamental rises through zero, as a bench lock-in sets it from a TTL edge. The signal is multiplied by $$\sqrt2\cos(\omega t + \theta)$$ and by $$\sqrt2\cos(\omega t + \theta + 90°)$$, then filtered by $$n$$ poles of time constant $$\tau$$. What is left at DC is X and Y, in rms units, so a sine of amplitude $$A$$ in phase reads $$X = A/\sqrt2$$. Their noise is the density beside the reference times the filter's equivalent noise bandwidth:

| Roll-off | ENBW |
|---|---|
| 6 dB/oct | 1/(4τ) |
| 12 dB/oct | 1/(8τ) |
| 18 dB/oct | 3/(32τ) |
| 24 dB/oct | 5/(64τ) |

## Instruments

- **The oscilloscope** rebuilds each channel's waveform from its tones over its time span, with a band of ±1σ for the noise, both through its 100 MHz bandwidth (one pole).
- **The spectrum analyser** shows each tone as a peak at its rms level in dBV, over the noise in its resolution bandwidth.

**Size.** The oscilloscope, spectrum analyser, lock-in, signal generator, DC supply, noise source, servo and DAQ are each drawn at one of two sizes, chosen under **Case** in the panel. **Compact** is a small module with its inputs on one end and its outputs on the other, for a bench that a full case would crowd; it has no front panel in 3D, so its settings are changed in its panel. **Full size** is as it stands on a real bench. A new one starts compact, and a bench or file that does not say (`"compact": true`) has it full size. The settings, readings and wires are the same in both.

| Instrument | Full size (mm) | Compact (mm) |
|---|---|---|
| Oscilloscope | 320 × 150 × 160 | 70 × 50 × 25 |
| Spectrum analyser | 400 × 150 × 180 | 60 × 40 × 25 |
| Lock-in amplifier | 430 × 150 × 130 | 80 × 60 × 25 |
| Signal generator | 260 × 150 × 105 | 60 × 40 × 20 |
| DC supply | 210 × 150 × 100 | 50 × 30 × 20 |
| Noise source | 210 × 150 × 90 | 50 × 30 × 20 |
| Servo | 160 × 120 × 45 | 70 × 50 × 25 |
| DAQ | 140 × 90 × 25 | 60 × 40 × 20 |

In 3D a full-size instrument's screen shows the same, live, while its POWER switch is on, and its keys and knobs change its settings when clicked ([sizes and fronts](/jek/docs/jekray/fibre/#components)). A generator, supply or noise source switched off puts out nothing.

## Solving the network

Every output is worked out in the order the wires need: a block once all that feeds it is. An input left open reads nothing. A loop is reported, and its blocks read nothing, since a steady-state solve has no way to follow feedback. Noise from one source reaching a block by two paths is added as if unrelated.

## Where light meets the electronics

Optical parts carry electrical ports too:

- a photodetector's output;
- a laser's modulation and frequency inputs;
- an AOM's RF level input and an EOM's modulation input;
- a [steering mirror](/jek/docs/jekray/free-space/mirror/#steering-mirrors)'s turn and tip inputs;
- a [waveplate set by a signal](/jek/docs/jekray/free-space/waveplate/#set-by-a-signal)'s retardance input;
- a fibre stretcher's and an on-chip phase shifter's drive inputs, and the fibre and on-chip photodiodes' outputs;
- an optical chopper's reference output.

### Photodiodes

A photodiode's signal is its DC and the beat notes in its light. Light of one laser at two frequency offsets $$f_a$$ and $$f_b$$ beats at $$f_b - f_a$$:

$$
P(t) \ni 2\operatorname{Re}\!\left(\mathbf E_a\cdot\mathbf E_b^*\, e^{i2\pi(f_b - f_a)t}\right),
$$

with $$\mathbf E$$ the fields summed over the diode, and each pair of paths weighted by the laser's coherence at their delay. Two different lasers beat at the difference of their frequencies, but with a wandering phase and a line as wide as both of theirs, so those beats are listed as such. The photocurrent is $$I = \mathcal R P$$, and its noise is shot noise on the photocurrent and dark current, the gain resistor's Johnson noise and the amplifier's input current noise, densities the amplifier's single pole $$B$$ then filters. The panel's figure is their total, over the pole's equivalent noise bandwidth $$B_n = \tfrac{\pi}{2}B$$:

$$
\overline{i_n^2} = 2q\left(I + I_\text{dark}\right)B_n + \frac{4kTB_n}{R} + i_a^2 B_n.
$$

### Drives

How a drive is followed depends on its speed against the light's time across the bench (see [Fast drives](#fast-drives) below). A drive slow against it is worked out *quasi-statically*. It is set at levels across its swing, the bench traced again at each, and each photodiode's power read. The power then follows the drive through time by that table: a cubic spline through the levels, seventeen to start, with a level put between two wherever the spline through the others misses one by more than a part in 1.6×10⁻⁴ of what the photodiode reads, up to 257 levels. If the light is still not followed, and some of it fell below the bench's power floor on the way, the bench is traced again with the floor a hundred times lower, up to three times over. Past that the light is said to change too fast with the drive, and is not worked out. A trace's reading can itself move in steps as the drive moves (a ray stepping on or off a diode, or the grid a beam is read on): where the levels show it, the light is followed to that step, and the photodiode says how big it is. A reading taken from the diffracted field can instead wander a little from one level to the next, the field's own numerical grain, with no steps: where two halvings of the levels in a row do not even halve the spline's largest miss, and that miss is at most 1% of the reading, the light is followed to that, and the photodiode says how much. On the page, a photodiode read from the diffracted field has each level's field worked out in the background, all the levels at once; until they are, its output and everything it feeds say they are being worked out, and show no number. A steady drive with no noise is traced at its level alone. The drive's noise moves the light by the table's slope as it is at each moment of the drive's period. Where the noise is large enough for the table to bend under it, the light is averaged over the noise as clipping is, above. On a bench slow to trace this is done in the background: the photodiodes say **Being worked out** until it is, and a bench come back to with Undo has its figures at once.

#### Fast drives

Light takes 3.3 ns to cross a metre of air and 4.9 ns a metre of fibre. A drive that moves within that time meets light that left it at another moment, so a phase modulator before two paths of different lengths puts a signal on a photodiode, a cavity stops following, and every signal arrives late. JEKray takes $$T$$, the longest time the bench's light has been on its way, weighted by its amplitude, and in the diffracted field a cavity's storage time where that is longer. Where $$2\pi f T$$ passes 0.001 (about 30 kHz for a metre and a half of path), the drive is written on the light instead of being followed by levels. The part's own law, its transmission $$t(v)$$ at each moment of the drive's cycle, is taken apart into its harmonics,

$$
t\big(v(t)\big) = \sum_n c_n\, e^{i 2\pi n f t},
$$

and each $$c_n$$ leaves the part as light shifted by $$n f$$, as a modulator's own drive makes its sidebands. They go through the bench as the rest of the light does, each with its own phase over every path and its own detuning at every cavity, and beat on the photodiode. So a scanned cavity shows them, and a screen shows the true average. A modulator driven by a generator reads the same as one on its own drive.

- **Which parts:** EOMs, AOMs, a laser's power and frequency, fibre stretchers and a chip's phase shifters. In a free-space AOM each sideband of the RF is a sound wave of its own wavelength, so each leaves at a slightly different angle. That is what limits the modulation of a wide beam. Mirrors, choppers and horns are always followed by levels.
- **Slow and fast together:** a slow drive on one part and a fast one on another are worked out together, and the beat notes follow the slow one. So are two fast drives.
- **How many:** each part keeps its 64 strongest sidebands (a chip, up to 64 either side). If more than 0.1% of the power is in the rest, the photodiode's notes say how much; if more than 1% is, the drive is not written this way.
- **Where it cannot be written** (too many sidebands, or a drive made of too many unrelated frequencies), it is followed by levels if that leaves out at most about 3%, and the notes say how much. Past that the photodiode is not worked out, and says why. A laser's frequency swung over gigahertz at a slow rate needs thousands of sidebands, and is one of these on a long path.
- **Rays** carry no phase between paths, and every drive there is followed by levels.
- **Noise** on a drive is followed as on a slow one, by the slope of the light.

#### Several drives

Parts wired to one output move together, as one drive. Each drive is first followed alone, with the others at their averages. The bench is then traced with all of them moved at once, at six places. If the light there is the product of what each does alone (modulators one after another on a beam), or their changes added (two lasers on one photodiode), the drives are put together that way. If it is neither, as with a modulator in each arm of an interferometer, the drives that change each other's light are found and traced together:

- Drives that share a period are followed through it.
- Drives at two frequencies that share no period (1 kHz and 13.71 kHz) are followed through every combination of a moment of one and a moment of the other. The light then has tones at every $$n f_1 + m f_2$$, up to the 99th of each.
- Drives at three or more such frequencies that all change each other's light are not worked out. The first line of the photodiode's panel, and of what is wired after it, names the generators and says what to change: "Not worked out: Generators A, B and C (1000, 1414.2 and 1732.05 Hz) share no period. Give two of them a common one, or turn one off". Nor are drives that need more than 2048 settings of the bench together.

One drive that carries two such frequencies itself, a carrier with its modulation or two generators through a summing junction, is followed the same way from its own table, and so is one that carries up to five, or a [clipped](#limits-and-clipping) signal of them, at the moments a limit is worked out at. Beside other drives of the same light, two is still the most. Noise on drives worked out together moves the light by its slope with each, averaged over the noise at three points; noise multiplied by noise is left out, and the noises of two different outputs are taken as independent.

A [servo](/jek/docs/jekray/electronics/servo/) wired from a photodiode round to a drive closes a loop through the light. That loop is solved in time, the bench traced again where the loop takes the drives, and the bench stands where the loop ends. The bench's other drives keep their averages and sidebands beside it.

### On the bench

A part wired to a signal stands on the bench where that signal puts it: a laser's power or frequency, an AOM, an EOM, a fibre stretcher, a chip's phase shifter, a steering mirror's turn and tip, a mirror's piezo, a waveplate's retardance. Its settings are where it rests, which is what the panel shows and the file keeps. A steady voltage sets it.

A bench with something driven has a switch at its foot, beside the light's, for how it is seen in time. The bench, its photodiodes and screens, and the scope all show the same moment.

- **Steady state**, which a bench opens in: the average over the drives' cycle. The light drawn is the light's own average, not the light at the average voltage, so an EOM driven evenly either side of its darkest point is not dark. A photodiode reads its mean and what it swings between. An amplitude modulator's readout gives its shares at its drive's mean, and says so.
- **Live**: real time. A drive of 5 Hz or slower moves; a quicker one is shown at its average.
- **Slow motion**: slowed until one drive goes through its cycle in 4 s, or in 2 s or 8 s by the list over the switch. Beside it is how much slower that is (for 20 MHz, 80 million × slower: 1 s here is 12.5 ns on the bench). It follows the fastest drive to begin with, or a selected servo's lock; with several, **Follow** picks another. On a bench with a [servo's](/jek/docs/jekray/electronics/servo/#on-the-bench) loop it can also follow the **Servo lock**: the loop closing, in 8 s. Drives more than twenty times quicker than the one followed are shown at their average. Sweeps that play are slowed with the drives.

While something drives the light, the line under the name of a photodiode, a power meter, a screen, a camera or a fibre says which moment its figure is of: **mean** over the drives' cycle, **now**, or **paused**. It is **paused** only when nothing moves, a sweep included. A figure moved only by drives too quick to be seen is a mean in Live and Slow motion too. One that a slow drive moves as well is of now, and its tooltip names the quick drives it is averaged over.

In Live and Slow motion a beam or ray that a drive changes is drawn in proportion to its power, against its own brightest moment of the cycle: at 0.65 mW of a most of 1 mW it is drawn at 0.65 of the strength. At that brightest moment it is as bright as any light of its power, and light that nothing drives is drawn [as it always is](/jek/docs/jekray/getting-started/). The brightest moment is found from the steady light, or, on a bench changed while it plays, from the moments shown, so it is right after the first cycle. The diffracted field has scales of its own.

**Play** beside the switch plays everything that moves on the bench, its drives and its [sweeps](/jek/docs/jekray/getting-started/#settings-and-sweeps), and then pauses it all. The Play and Pause at the head of the Sweeps dock do the same. From Steady state it goes to Live, or to Slow motion where nothing on the bench is slow enough to be seen moving in Live. Paused, the moment on show is given beside the switch, by the bench's own clock.

The button in a driven part's panel, in its generator's and in the drive's row on the Play tab of the Sweeps dock pauses that drive alone. All the drives share one clock, so one paused while others go on is held as a steady voltage, its level at the moment it was paused, which its row gives (a chopper is held open or shut). The photodiodes and the scope read the bench with it held there. Played again, it takes up its signal where the clock is by then. With a [servo's](/jek/docs/jekray/electronics/servo/#on-the-bench) loop on the bench the drives pause together, as the loop is solved for all of them at once.

In Slow motion a drive quick enough to be written as [sidebands](#fast-drives) is seen going along the beam. The sidebands are summed as fields at that moment and place, so at 3 GHz the light is brighter and dimmer every 10 cm, and the pattern moves at the light's group velocity. A beat faster than can be seen is left at its average.

Where the diffracted field is shown, a drive goes through its cycle in 24 steps. Each waits for its field, with the last one still on show, and the fields are kept for the next time round. Once all 24 are in, the steps between them are worked out while it plays, and the cycle goes on in 48, 96 or 192, until it shows 20 or more a second. In Steady state the field is worked out for each level the drives go through and the light added up, so it takes that many times longer. A sweep's field is rendered ahead with the drives at each step's own time, if their rates share a cycle (0.25 Hz and 1 Hz do).

An upconverting horn, whose power goes as the square of its IF voltage, stands in Steady state at the signal's rms. How a drive starts up or settles is not shown: each view is of the drives already running.

A part driven from a photodiode with no servo between them is drawn at rest. One driven by a [servo](/jek/docs/jekray/electronics/servo/) stands where its loop ends.

## Limits

<div class="dx-warn" markdown="1">
- Steady state only: there are no transients, start-up or settling times, except round a feedback loop through the light, which a [servo](/jek/docs/jekray/electronics/servo/) solves in time.
- Linear blocks are linear up to their limits, and clipped at them (a servo's output range and integrator limit too, in its loop and standing alone). A signal clipped whose tones are of more than five frequencies that share no period is not worked out.
- Noise through a part that is not linear is taken as Gaussian. The part of its output noise not in step with its input's noise is given the input noise's spectrum.
- A feedback loop through the electronics alone is not solved: only one through the light, closed by a servo.
- Noise reaching one block by two paths is taken as uncorrelated.
</div>

## Elements

### Sources

<ul class="dx-cards">
  <li><a class="elec" href="/jek/docs/jekray/electronics/dc-source/"><b>DC source</b><small>A steady voltage.</small></a></li>
  <li><a class="elec" href="/jek/docs/jekray/electronics/signal-generator/"><b>Signal generator</b><small>Sine, square, triangle or pulse, and a TTL sync.</small></a></li>
  <li><a class="elec" href="/jek/docs/jekray/electronics/noise-source/"><b>Noise source</b><small>White noise up to a bandwidth.</small></a></li>
</ul>

### Amplifiers

<ul class="dx-cards">
  <li><a class="elec" href="/jek/docs/jekray/electronics/amplifier/"><b>Amplifier</b><small>A gain, a pole, input noise and a limit.</small></a></li>
  <li><a class="elec" href="/jek/docs/jekray/electronics/tia/"><b>Transimpedance amplifier</b><small>A photocurrent into a voltage, with its Johnson noise.</small></a></li>
  <li><a class="elec" href="/jek/docs/jekray/electronics/attenuator/"><b>Attenuator</b><small>A set loss in dB.</small></a></li>
</ul>

### Filters

<ul class="dx-cards">
  <li><a class="elec" href="/jek/docs/jekray/electronics/low-pass/"><b>Low-pass filter</b><small>Butterworth, order 1 to 4.</small></a></li>
  <li><a class="elec" href="/jek/docs/jekray/electronics/high-pass/"><b>High-pass filter</b><small>Butterworth, blocking DC.</small></a></li>
  <li><a class="elec" href="/jek/docs/jekray/electronics/band-pass/"><b>Band-pass filter</b><small>A Butterworth band about a centre.</small></a></li>
</ul>

### Signal handling

<ul class="dx-cards">
  <li><a class="elec" href="/jek/docs/jekray/electronics/mixer/"><b>Mixer</b><small>A product, with the noise moved by the tones.</small></a></li>
  <li><a class="elec" href="/jek/docs/jekray/electronics/summing-junction/"><b>Summing junction</b><small>Two inputs, a gain on each.</small></a></li>
  <li><a class="elec" href="/jek/docs/jekray/electronics/bias-tee/"><b>Bias tee</b><small>RF and DC into one output.</small></a></li>
  <li><a class="elec" href="/jek/docs/jekray/electronics/servo/"><b>Servo (PID)</b><small>A PID on a drive: a feedback loop through the light, solved in time.</small></a></li>
  <li><a class="elec" href="/jek/docs/jekray/electronics/comparator/"><b>Comparator</b><small>Two levels either side of a threshold.</small></a></li>
  <li><a class="elec" href="/jek/docs/jekray/electronics/node/"><b>Node</b><small>A junction to route and fan out wires.</small></a></li>
</ul>

### Instruments

<ul class="dx-cards">
  <li><a class="elec" href="/jek/docs/jekray/electronics/oscilloscope/"><b>Oscilloscope</b><small>Two channels, Normal and Roll.</small></a></li>
  <li><a class="elec" href="/jek/docs/jekray/electronics/spectrum-analyser/"><b>Spectrum analyser</b><small>Tones in dBV over the noise in a resolution bandwidth.</small></a></li>
  <li><a class="elec" href="/jek/docs/jekray/electronics/lock-in/"><b>Lock-in amplifier</b><small>X and Y at a reference, its noise and settling.</small></a></li>
  <li><a class="elec" href="/jek/docs/jekray/electronics/daq/"><b>DAQ (ADC)</b><small>Sampling, aliases and quantisation.</small></a></li>
  <li><a class="elec" href="/jek/docs/jekray/electronics/feedthrough/"><b>Electrical feedthrough</b><small>Signals carried to another tab.</small></a></li>
</ul>
