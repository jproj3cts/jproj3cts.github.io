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
| Laser (External modulation on) | **fm** | its frequency | **Frequency tuning** (GHz/V) |
| Laser (External modulation on) | **mod** | its power | **Power modulation** (%/V) |
| Mirror (**On a piezo** ticked) | **piezo** | its position along its normal | **Piezo** (nm/V) |
| Steering mirror | **turn**, **tip** | its angles | degrees a volt |
| AOM | **rf** | its drive | |
| EOM | **mod** | its modulation | |

Each drive follows its signal through its own response, set on the part: a bandwidth (one pole) for a laser's fm and mod, an AOM's rf and an EOM's mod; a resonance and its Q for a laser's fm, a steering mirror and a piezo. Left at 0, a drive follows at once.

## The loop, solved in time

A servo whose input comes from a photodiode, and whose output reaches a drive that changes what that photodiode sees, closes a loop through the light. JEKray finds such loops from the wiring and solves them together (several servos on one bench, nested or side by side, are one system).

Nothing is set to where it should end. The servo starts at its offset, the bench is stepped forward in time, and the drive ends wherever the loop takes it: on a cavity's line, on the side of a fringe, at a rail, or swinging.

- **The light.** At each step the light is the bench's steady state with the drives where they stand: the bench is traced again with the laser at that frequency, the mirror at that position. Traces are made where the loop goes, on a grid fine enough for the narrowest thing the light passes through (a cavity's line), split finer where the light bends sharply between its points (a laser going dark). Where the loop settles the bench is traced once more, there, and the loop run again reading that light, so it ends on its set point and not beside it. Each photodiode reads the light in the bench's [light model](/jek/docs/jekray/free-space/#the-light-model), as it does with no loop.
- **A cavity's stored light**, in the diffracted field (where a cavity's light is solved), follows the drive through the cavity's decay: one pole at its half-linewidth, $$\Delta\nu/2$$.
- **The photodiodes** through their amplifier's bandwidth, **the electronics** block by block, each pole worked out exactly over a step, **the drives** through their own response.
- **Fast tones** (a 20 MHz PDH modulation, a lock-in's reference) are carried as tones whose amplitudes the loop moves; a mixer brings them down to the error as it does on the bench. Slower tones and noise are signals in time.
- **Noise** from a [noise source](/jek/docs/jekray/electronics/noise-source/) (added through a [summing junction](/jek/docs/jekray/electronics/summing-junction/) to a drive, say) is played in time as a random signal of its spectrum.

- **Light and drives are of one moment.** Each step is worked out until the light with the drives at its end is the light that puts them there. A gain of 1 or more round a loop far quicker than the steps settles as it does on the bench; it has no delay from the stepping. The delays a loop does have are kept: every pole's lag, and a DAQ's hold from one sample to the next.

The time step is set from the loop's own speed (**Time step** at 0); the run lasts **Loop solved for**. A run that ends while the output is still on its way says it has not settled: raise that time.

### Where a loop is not solved

A loop is closed only on signals that are worked out. It is not solved, and the servo's output and everything it drives say so, when

- a photodiode in it reads nothing in the bench's light model (in Rays, one laser's light reaching it by two paths), anywhere the drive takes it;
- a photodiode's output, or a signal coming into the loop from outside it, is not worked out (clipped upstream, of more than five frequencies that share no period);
- a block in the loop clips quick tones (a PDH's 20 MHz) too far apart in frequency to follow through one period;
- its photodiode reads the light through a cavity held on resonance (set the cavity to As built);
- by its loop gain it would oscillate where it ends, quicker than a million steps over **Loop solved for** can follow. The notes give the frequency and the time that would follow it.
- its photodiode reads light that has come through a cavity and the bench's light model is not the diffracted field. A cavity's storage, its lag and its line are solved only in the diffracted field, so with Gaussian beams or Rays the loop is not solved, and what it drives stays at rest: **Settings › Diffracted field** solves it.

In the run, every block's output is held to its range at each step, as the steady solve holds it: an amplifier's, a TIA's, a photodetector's amplifier, a lock-in's outputs, a DAQ's range, and the servo's own. Quick tones riding on a signal are held with it over their common period.

### About where it ends

Where the run ends, the loop is linearised: the slope of each photodiode's reading with each drive, through the cavity, the electronics and the actuators. That gives the loop gain $$L(f)$$ from 0.01 Hz to 10 GHz, and from it

- the **unity gain** frequency and the **phase margin** there;
- the frequency where the phase reaches −180° and the **gain margin**;
- the noise each source leaves on the error and on the drives, closed loop, $$S_e = |1/(1+L)|^2 S$$ for a source on the error's path.

With **Loop** on Open the gain and the margins are those the loop would have closed, and are labelled so; its error has the bench's own noise and its output none. A loop that oscillates gives no noise figures, which are for one that stands where it ends.

A block held at the end of its range where the run ends passes no small change on (its slope there is none): a servo whose output ends at a rail has its loop open there, and gives no margins. Whether its sign is the wrong one is then read where the run started.

### Oscillation

A loop past its gain margin does not settle: its run in time swings, held by the output's range. When the output crosses its mean at evenly spaced times through the run's second half, the servo says it oscillates, and at what frequency and amplitude.

## The panel

The line under the servo's name says how its loop stands, from the solved run:

| It reads | When |
|---|---|
| Holding: error 0.4 mV | the loop holds, all the way through the other drives' cycle where there are any; the error where the run ends, or what it swings between as another drive moves it (±480 µV) |
| Still settling: rings at 1.4 kHz, dying away. A longer run shows where it ends | the loop is stable, with little margin, and its ring has not died by the end of the run: raise **Loop solved for** |
| Not holding: at the end of its range | or why else, from the list below: no error signal, a loop gain under 1, a cavity more than a linewidth away. With **for 22% of the cycle** the loop holds for the rest of it |
| Oscillating at 1.4 kHz | with how far its output swings |
| Not stable: the least disturbance sets it ringing at 1.4 kHz | the loop is past its gain margin and stands where it balances, with nothing on the bench to push it off |
| Not worked out to its end | the bench was traced as often as it may be before the run was over, so whether the loop holds is not known |
| Open | its **Loop** is on Open |
| The loop is being solved… | the answer for the bench as it now is has not come |

**Watch it lock**, beside it, plays the run in Slow motion from the servo engaging. It rests while sweeps play. A servo in no loop through the light has neither.

The readout says when the loop has been **solved in time**: the run is done, whether or not the loop took hold. Where it goes through a cavity, the **Lock** row says whether it did: **Locked** when the loop holds and the laser ends within a linewidth of the cavity's strongest resonance, otherwise why it does not hold or how far off the cavity is. With no cavity the row is there only when the loop does not hold.

Whether a loop holds is read from its slope where the run ends: how far a small move of the servo's output moves its error, round the light and back. It does not hold when

- there is **no error signal**: moving the output does nothing to the input. The beam is blocked, the photodiode is off the light, or a mixer is given two different frequencies or nothing at one input. A note says which. An error of 0 V is no sign of a lock here, as the error can be nothing else;
- the error signal over the output's whole range is **below the noise** on the error;
- the servo's gains are 0, or the loop gain is below 1 at every frequency;
- the output stands at the end of its range, or the integrator at its limit;
- the loop oscillates, or is still moving or ringing at the end of the run;
- the loop is **not stable** where it stands. When a run ends at rest, the servo's output is pushed for one step by a millionth of its range and the same loop is carried on for half the run again, with no noise and the other drives standing. In a stable loop the push dies away. Where it grows, the loop would swing on a real bench. This is not looked for when a tone slower than the run's steps goes round the loop.

**Holding** is said of the whole settled cycle when another drive moves the bench. The loop does not hold if at any time in that cycle

- its output is at the end of its range, or its integrator at its limit;
- the error is as large as what the servo is held to (its setpoint and its second input), for an input that never changes sign, such as a photodetector's: the light has gone dark there, or is twice as bright;
- the light is past the turn of its error signal, the top of a fringe or the far side of a resonance's slope. A small move of the drive moves the error the other way there, and the servo pushes the light on towards the next fringe: it slips. This is looked for with one servo on one drive, and no tone in the loop slower than the run's steps.

The share of the cycle for which this lasts is given. A large error without any of these still reads **Holding**, with its size.

A ring is told from an oscillation by its size, turn by turn, through the second half of the run. Where it shrinks towards nothing the loop is still settling, and the **Rings** row gives how large it is at the end and how soon half of that is left. Where it grows, keeps its size, or shrinks to a size that stays (held at a limit, say), the loop oscillates.

It gives the error and the output at the end, their means over the run's last tenth. With another slow drive on the bench, or a loop that oscillates, it gives their means over that drive's cycle or over whole swings, and what they swing between: an integrator's mean error over a cycle is nothing however far the light strays, so the swing is the figure to read. It also gives where each drive stands from rest (a laser's frequency in Hz, a piezo's travel in nm), the margins, the noise left on the error and on each drive, and how long the solve took. As a sweep plays, each step waits for its loop, so the figures are always of the setting on show. They change through the sweep if what it moves changes the loop: a filter in front of the photodetector swept from an optical density of 0.1 to 0.3 takes the unity gain down by the same factor as the light, 1.6. **Steady state** averages the bench's drives and leaves its sweeps playing. **Loop in time** draws the error and the output through the run; **Loop gain** draws $$|L|$$ and its phase against frequency. Both save as PNG or CSV.

## On the bench

The bench stands where the loop ends: the laser at the frequency or power the servo holds it to, the mirror where its piezo is pushed. The light is drawn there, and every photodetector and screen reads it there. A loop that oscillates is shown over its swing: a photodetector gives its mean and what it swings between. To see the bench unlocked, set the servo's **Loop** to Open; the drives then stand at its **Output offset**.

While the loop is being worked out the bench stands at the last answer (at the offset before there is one). The photodetector gives its last reading with that loop, and says that the loop is being worked out. A sweep shows each step once its loop is solved, and passes over steps there is no time for; those it has solved are kept for the next time round.

**Playing the lock.** In [Slow motion](/jek/docs/jekray/electronics/#on-the-bench), **Follow › Servo lock** plays the solved run from its beginning to where it ends, in 8 s, holds the end for 2 s and starts again. **Watch it lock** in the servo's panel goes there, and Slow motion picked with the servo selected follows its lock first. The laser, the mirrors and the light move as the run has them. A scope wired into the loop draws its own record of the run up to that moment, and a line on **Loop in time** marks it. With the diffracted field shown, each of the run's 24 steps waits for its field, once.

**Other drives beside a loop** keep their averages, sidebands and motion. They go through the loop, whatever makes them: a generator on a modulator or on the laser's power, a chopper, or a modulator's own Drive and Depth, whose light beats on the photodetector at that frequency. After the run it is carried on through one cycle of them, and what the servo answers them with goes on its output. So a servo leaves $$1/(1+L)$$ of a disturbance. Far below its unity gain it takes the disturbance out. Near its unity gain it still takes some and turns the rest in phase, and with a lag in the loop it can make the swing larger there. Far above, the light is as with no servo. Two disturbances at one frequency add with their phases first. The cycle is stepped through whole, however long it is, in at least 8192 steps, and again until it ends as it began. What is left on the light is then the loop's own lag: with a gain $$k_i$$ behind it, an output that has to swing by $$U$$ at $$f$$ leaves an error of $$2\pi f U / k_i$$. Where a drive is quicker than the run's steps, the cycle is stepped finer, for drives up to thirty times the unity gain frequency. The loop has a drive quicker than that at its mean, and the servo's notes name each such drive and its frequency: it does not go through the loop, and stays on the light as with no servo.

**Sweeps** show the loop closed at every step, each step's light waiting for its loop.

**Scan** closes the loop at every step: it is solved there, and what is measured is read where it ends. A photodetector's output and power are then the loop's own answer; any other measure (a signal to noise, the light on a screen) is read off the bench traced with every drive where the loop leaves it. **Servo's loop** on the Scan tab, there when a loop is closed on the bench, turns that off, and the scan then reads the light with the drives at rest. Its result says which. Solving the loop takes a second or two a step on a small bench and much longer for a cavity in the diffracted field; the scan can be stopped. Scan the free mirror of a locked interferometer and the detector stays at its setpoint; the servo's output, one of its own measures, runs. At a step where the loop cannot be solved nothing is read, and the scan says so.

A tolerance study or the optimiser reads the light with the drives at rest, and its result says so, unless the measure is one of **Servo's loop** under **Measured with**: a photodetector's output voltage or power with the loop closed, or the servo's own output and error. With the servo's **Loop** set to Open none is closed, and these measures are not offered.

In a script, `J.elec.loop('Servo')` returns all of it: the run in time (`t`, `series.e`, `series.u`, each drive's `x`), the loop gain (`f`, `Lre`, `Lim`), `fu`, `pm`, `f180`, `gm`, `osc`, the noise spectra, and `hold`: `{ ok: true }`, or `{ ok: false, kind, why }` where the loop does not hold (`ok: null` where its run stopped short and that is not known) (`share`, from 0 to 1, where that is for part of the cycle). `old: true` marks figures of the bench a moment before, while the next are worked out.

## Standing alone

A servo not in a loop through the light (a generator into it, a scope on its output) is a block driven by what reaches it.

- **While its integrator is off its limit** the controller is linear: each tone of the error goes through $$k_p + k_i/(i\omega) + D$$. With no steady error the integrator swings about the mean it had, taken as none. A steady error runs it to its limit, where it stays, and the servo says so.
- **Where the integrator would meet its limit**, the controller is stepped in time through its input's common period until the waveform repeats. The error and its integral over each step come exactly from the tones, and what it puts out is read back as its DC and harmonics.
- **Its output** is then held to its range as every block's is ([Limits and clipping](/jek/docs/jekray/electronics/#limits-and-clipping)), and passed through its output's pole. A sine clipped at the rails comes out with its odd harmonics; two tones clipped together make their intermodulation products; noise near a rail is clipped there, worked out for Gaussian noise. It takes a few milliseconds to a few tens, so the scope follows a knob as it turns.
- **Tones too far apart in frequency** to follow through one period (a 1 kHz tone with a 20 MHz one) are not worked out where the integrator would meet its limit: the servo says so, and so does every block it feeds. Where only its output is held, up to five such frequencies are followed, as [through any limit](/jek/docs/jekray/electronics/#limits-and-clipping).

The noise goes through the integrator where that is not at its limit, for its share of the time.

## Example

[Pound–Drever–Hall lock](/jek/tools/jekray.html#demo=pdh-lock): one 20 MHz oscillator drives the modulator and the mixer, so its frequency sets both. The cavity's reflection, mixed down and low-passed at 1 MHz, goes into an integrator on the laser's fm input, with frequency noise added, in the diffracted field. The laser starts 300 kHz off the line and the loop pulls it on; the loop crosses unity gain near 9.3 kHz.

## Checked against

The validation page's three servo cases ([Validation](/jek/tools/jekray-validation.html), "Cavities and locking"):

- a PI loop round a 1 kHz photodiode: its step response against the closed loop integrated by scipy, its unity gain, phase margin and bandwidth, and a 200 Hz disturbance cut by $$|1/(1+L)|$$;
- a PDH lock: the error signal's slope against Black's, and the frequency noise left against the loop gain it implies;
- a loop past its gain margin oscillating at the frequency its margin predicts.

## Assumptions

<div class="dx-warn" markdown="1">
- **The light crosses the bench at once.** The time light takes to go round the bench is not in the loop: at a metre it is a few nanoseconds, a phase lag of a degree at a megahertz.
- **Atoms answer at once.** A vapour cell's absorption follows the laser's frequency with no delay of its own (its atoms settle in nanoseconds to microseconds).
- **A cavity's stored light** (in the diffracted field: a loop through a cavity is solved in no other model) follows the drive as one pole at its half-linewidth: the slow-change limit of its build-up, good while the drive moves little within a linewidth per decay time.
- **A cycle slower than the run is stepped through in longer steps** (an 8192nd of it, or a 64th of its quickest tone's period). What the loop does quicker than such a step, as when a chopper opens, is settled within the step, and does not show in the servo's waveform over the cycle.
- **The loop reads the light in straight lines between traces**, a sixteenth of another drive's swing apart at most, and closer where the light is off the line by a hundredth. In the cycle after the run that is a thousandth while there are traces to spare, but not in the diffracted field. With a disturbance on it, the held light's mean and its small ripple are right to a few parts in 10,000 of the light, and to under a hundredth in the diffracted field.
- **A quick disturbance is left out of the run in time** where it is quicker than the run's steps: the run has it at its mean, and only the cycle after the run follows it. Its tones over a tenth of its strongest set the cycle's steps.
- **A free-space modulator's own drive** is a sine of the opposite sign to a positive voltage on its input: a generator at the same frequency and 0° works against it. A fibre modulator's has the voltage's sign.
- **The light is quasi-static**: each step's light is the steady state at that step's drives. A fast tone is carried as a tone whose amplitude moves with the loop, so tones well above the loop's speed and the loop itself must be apart (as a PDH's modulation and its loop are).
- **The margins and noise spectra are linear about where the run ends.** The run in time is not linearised: capture, losing lock, rails and oscillation are in it.
- **Standing alone, an integrator with no steady error holds a mean of none.** A real one keeps whatever it had: the smallest steady error would carry it to a rail, and the servo shows that as soon as there is one.
- **Standing alone, the noise through its integrator** is carried for the share of each period the integrator is off its limit, not mixed with the limit's own timing. At its output's range the noise is clipped as every block's is.
- **The noise a loop leaves on its drives** is in the light's averages, but where its rms is under 1% of the drive's narrowest feature in the light it is left out of them.
- **Slow signals from outside that share no cycle** are taken as they stand when the run ends, and the servo's notes say so.
- **Noise reaches the loop as signals**: from noise sources wired in, and the photodiodes' and amplifiers' own noise in the linear analysis. A laser's own frequency noise is a noise source added to its drive.
</div>
