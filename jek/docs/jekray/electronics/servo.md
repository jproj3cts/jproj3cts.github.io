---
layout: docs
title: Servo (PID)
permalink: /jek/docs/jekray/electronics/servo/
description: "The JEKray servo: a PID controller whose output drives a part on the bench, and the feedback loop through the light solved in time, with its loop gain, margins and the noise it leaves."
element: { palette: Electronics, type: elec, kind: servo }
---

<p class="dx-lead">A servo controller: a proportional, integral and derivative gain on its error, an integrator that stops at its limit, and an output held to its range. Wired from a photodiode round to a drive on the bench, it closes a feedback loop through the light, and JEKray solves that loop in time.</p>

## Ports

Inputs **in** and **set**, output **out**. The setpoint is the **Setpoint** setting plus whatever reaches **set**; left unwired, set reads nothing and says nothing about it.

## The controller

The error is

$$
e(t) = \sigma\,\big(v_\text{in}(t) - v_\text{sp} - v_\text{set}(t)\big),
$$

with $$\sigma$$ the **Sign**, +1 or −1. Its output before its range and its own bandwidth is

$$
u = u_\text{off} + k_p\,e + I + D, \qquad \dot I = k_i\,e,\ \ |I| \le I_\text{lim}, \qquad
D(s) = \frac{k_d\,s}{1 + s/\omega_d}\,e(s),
$$

then held between **Output, lowest** and **Output, highest**, and passed through one pole at its **Output bandwidth**. The integrator stops at **Integrator limit** and holds there (it does not wind up past it). Before **Engages at** and with **Loop** on Open, the output sits at its offset.

The sign is the one choice a real lock needs that the error signal makes: if the loop pushes the error the wrong way, the drive runs to a rail, and the servo says so ("Its output ends at the end of its range", "Its integrator stands at its limit").

## What it can drive

Its output, by way of any electronics (a summing junction to add noise or a sweep, an amplifier, a filter), goes to a drive input on the bench:

| Part | Input | Moves | By |
|---|---|---|---|
| Laser (External modulation on) | **fm** | its frequency | **Frequency tuning** (GHz per V) |
| Laser (External modulation on) | **mod** | its power | **Power modulation** (% per V) |
| Mirror (**On a piezo** ticked) | **piezo** | its position along its normal | **Piezo** (nm per V) |
| Steering mirror | **turn**, **tip** | its angles | degrees a volt |
| AOM | **rf** | its drive | |
| EOM | **mod** | its modulation | |

Each drive follows its signal through its own response, set on the part: a bandwidth (one pole) for a laser's fm and mod, an AOM's rf and an EOM's mod; a resonance and its Q for a laser's fm, a steering mirror and a piezo. Left at 0, a drive follows at once.

## The loop, solved in time

A servo whose input comes from a photodiode, and whose output reaches a drive that changes what that photodiode sees, closes a loop through the light. JEKray finds such loops from the wiring and solves them together (several servos on one bench, nested or side by side, are one system).

Nothing is set to where it should end. The servo starts at its offset, the bench is stepped forward in time, and the drive ends wherever the loop takes it: on a cavity's line, on the side of a fringe, at a rail, or swinging.

- **The light.** At each step the light is the bench's steady state with the drives where they stand: the bench is traced again with the laser at that frequency, the mirror at that position. Traces are made where the loop goes, on a grid fine enough for the narrowest thing the light passes through (a cavity's line), split finer where the light bends sharply between its points (a laser going dark).
- **A cavity's stored light** follows the drive through the cavity's decay: one pole at its half-linewidth, $$\Delta\nu/2$$.
- **The photodiodes** through their amplifier's bandwidth, **the electronics** block by block, each pole worked out exactly over a step, **the drives** through their own response.
- **Fast tones** (a 20 MHz PDH modulation, a lock-in's reference) are carried as tones whose amplitudes the loop moves; a mixer brings them down to the error as it does on the bench. Slower tones and noise are signals in time.
- **Noise** from a [noise source](/jek/docs/jekray/electronics/noise-source/) (added through a [summing junction](/jek/docs/jekray/electronics/summing-junction/) to a drive, say) is played in time as a random signal of its spectrum.

The time step is set from the loop's own speed (**Time step** at 0); the run lasts **Loop solved for**.

### About where it ends

Where the run ends, the loop is linearised: the slope of each photodiode's reading with each drive, through the cavity, the electronics and the actuators. That gives the loop gain $$L(f)$$ from 0.01 Hz to 10 GHz, and from it

- the **unity gain** frequency and the **phase margin** there;
- the frequency where the phase reaches −180° and the **gain margin**;
- the noise each source leaves on the error and on the drives, closed loop, $$S_e = |1/(1+L)|^2 S$$ for a source on the error's path.

### Oscillation

A loop past its gain margin does not settle: its run in time swings, held by the output's range. When the output crosses its mean at evenly spaced times through the run's second half, the servo says it oscillates, and at what frequency and amplitude.

## The panel

The readout gives the error and the output at the end (their means over the run's last tenth), where each drive stands from rest (a laser's frequency in Hz, a piezo's travel in nm), the margins, the noise left on the error and on each drive, and how long the solve took. **Loop in time** draws the error and the output through the run; **Loop gain** draws $$|L|$$ and its phase against frequency. Both save as PNG or CSV.

In a script, `J.elec.loop('Servo')` returns all of it: the run in time (`t`, `series.e`, `series.u`, each drive's `x`), the loop gain (`f`, `Lre`, `Lim`), `fu`, `pm`, `f180`, `gm`, `osc`, and the noise spectra.

## Standing alone

A servo not in a loop through the light (a generator into it, a scope on its output) is a block driven by what reaches it.

- **Inside its range** it is linear: each tone of the error goes through $$k_p + k_i/(i\omega) + D$$ and the output's pole. With no steady error the integrator swings about the mean it had, taken as none. A steady error runs it to its limit, where it stays, and the servo says so.
- **Where the output would leave its range, or the integrator its limit**, the servo is stepped in time through its input's common period until the waveform repeats. The error and its integral over each step come exactly from the tones. The output is held at its rails, and what leaves is read back as its DC and harmonics. A sine clipped at the rails comes out with its odd harmonics; two tones clipped together make their intermodulation products. It takes a few milliseconds, so the scope follows a knob as it turns.
- **Tones too far apart in frequency** (more than 4096 harmonics of their common frequency, a 1 kHz tone with a 20 MHz one) cannot be stepped through their period in that time. They are shown unclipped, with a note that the output would leave its range.

The noise goes through the servo's gain where its output is not at a rail, and through its integrator where that is not at its limit, each for its share of the time.

## Example

[Pound–Drever–Hall lock](/jek/tools/jekray.html#demo=pdh-lock): the cavity's reflection, mixed down at 20 MHz and low-passed at 1 MHz, into an integrator on the laser's fm input, with frequency noise added. The laser starts 300 kHz off the line and the loop pulls it on; the loop crosses unity gain near 9.3 kHz.

## Checked against

The validation page's three servo cases ([Validation](/jek/tools/jekray-validation.html), "Cavities and locking"):

- a PI loop round a 1 kHz photodiode: its step response against the closed loop integrated by scipy, its unity gain, phase margin and bandwidth, and a 200 Hz disturbance cut by $$|1/(1+L)|$$;
- a PDH lock: the error signal's slope against Black's, and the frequency noise left against the loop gain it implies;
- a loop past its gain margin oscillating at the frequency its margin predicts.

## Assumptions

<div class="dx-warn" markdown="1">
- **The light crosses the bench at once.** The time light takes to go round the bench is not in the loop: at a metre it is a few nanoseconds, a phase lag of a degree at a megahertz.
- **Atoms answer at once.** A vapour cell's absorption follows the laser's frequency with no delay of its own (its atoms settle in nanoseconds to microseconds).
- **A cavity's stored light** follows the drive as one pole at its half-linewidth: the slow-change limit of its build-up, good while the drive moves little within a linewidth per decay time.
- **The light is quasi-static**: each step's light is the steady state at that step's drives. A fast tone is carried as a tone whose amplitude moves with the loop, so tones well above the loop's speed and the loop itself must be apart (as a PDH's modulation and its loop are).
- **The margins and noise spectra are linear about where the run ends.** The run in time is not linearised: capture, losing lock, rails and oscillation are in it.
- **Standing alone, an integrator with no steady error holds a mean of none.** A real one keeps whatever it had: the smallest steady error would carry it to a rail, and the servo shows that as soon as there is one.
- **Standing alone, its noise is carried about its waveform's average**: the servo's gain scaled by the share of each period its output is off its rails, not the noise's own mixing with the clipping.
- **Noise reaches the loop as signals**: from noise sources wired in, and the photodiodes' and amplifiers' own noise in the linear analysis. A laser's own frequency noise is a noise source added to its drive.
</div>
