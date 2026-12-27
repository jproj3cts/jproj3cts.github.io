# The third campaign's ledger: time on the bench

Findings of the campaign in `SYLLABUS-3.md`, tested at `c0ddb16b`. Each gives the bench file (`files/`, or an example), the light model,
the time view and the steps. Status: **to check** (a claim), **confirmed**, **fixed** (with the commit), **for the owner**, **not a fault**.

A checked entry's status is one of: **confirmed, plain fault**; **for the owner** (with a proposed answer); **not a fault**. Unless it says otherwise an
entry is of the frozen copy of `c0ddb16b`, Gaussian beams. "Before" is `c488b3ae`. Lines are under `jek/tools/jekray/src/`. Times were taken with
three visits running (load 6 to 11 on 4 cores), so they are upper figures.

## TB-1: the overview map lies over a part, and a drag meant for the part moves the bench out of sight
- Status: confirmed, plain fault. Severity: medium. Seen by `speed.mjs`; done again by hand 4 times of 4, window 1366 x 768.
- Bench: `modulated-beam`; Steady state and Live.
- Steps: open the bench, Fit, click the photodiode at its lower half (its panel opens), drag it from there.
- What happens: the panel narrows the bench, so the map comes up under the resting pointer. It does not fade, however long one waits. The drag is taken by the map; the photodiode's X stays 100 mm and the bench leaves the view.
- Expected: the map gives way to a part, or a press on a part under it takes the part.
- Cause: `ui/actions.js` `mapGivesWay`: the map never fades while the pointer is on it (`M.over`), and `pointerenter` sets that also when the map appeared under a pointer that did not move. With the pointer moved off, it fades within 2.5 s and the drag works. The code is the same before.

## TB-2: a servo with a proportional loop gain of 1 or more oscillates at its solver's own time step, and the light it leaves is wrong
- Status: confirmed, plain fault. Severity: high. D34P 2 and 3.
- Bench: `power-lock`; Steady state.
- Steps: drag the modulator off the beam (Y = 62 mm); the bare laser still lights the photodiode.
- What happens: the photodiode settles at 0.0228 mW, "the servo's loop closed"; the servo says "Oscillates at 1.5 MHz" beside a phase margin of 125°.
- Expected: 0.4 mW. The loop (gain 1, two poles at 100 MHz, an integrator) is stable, and the laser has power to spare. Gain 0.97 gives 0.4000 mW.
- The oscillation is the solver's: it is at 1/(2 x step) whatever the step (steps of 2.5 µs, 333 ns, 250 ns and 25 ns: 200 kHz, 1.5, 2 and 20 MHz), and the light goes with it: 0.0228, 0.409 and 0.607 mW for "Loop solved for" 50, 5 and 0.5 ms. Gain 1.2: 0.319 mW; gain 2: 0.
- Before: the same false oscillation, but the photodiode read 0.39987 mW. So the wrong light is new.
- Cause: `engines/loop.js` `timeRun` (`step`): the light is read where the drives stood a step ago, a delay of one step round the loop, which is unstable at gain 1 where the poles are far quicker than the step. `loopRun0` leaves out of the choice of step the corners over 30 times the loop's own frequency (`fine`), and near gain 1 the unity-gain frequency is no guide. The run also stops at 400 traces, and what it had by then is given as the end.

## TB-3: the ripple a slow disturbance leaves on a locked light is wrong
- Status: confirmed, plain fault. Severity: high. E31P 2 and 5.
- Bench: `power-lock`; Steady state (Slow motion following the lock is right).
- What happens: the photodiode swings 0.3997 to 0.4003 mW, 197 µV at 0.5 Hz.
- Expected: 420 µV at 0.5 Hz (the output's 267.6 mV x 2π x 0.5 / 2000), 0.39953 to 0.40048 mW; the loop's equations stepped by themselves give the same.
- It follows a solver setting and not the loop: "Loop solved for" 25, 50 and 100 ms gives 1539, 197 and 14 µV, where the lag does not depend on it. It jumps with the generator: 2.4 Hz, 197 µV (2017 expected); 2.6 Hz, 2170 µV (2185 expected).
- Cause: `engines/loop.js` `timeRun`, the branch for a cycle over 8 times the run (`LOCK_HOLDS`): the loop is held at 32 moments, the drive hurried to each in half a hold, and the last fifth averaged. The true lag is lost, and what is left is the hurry's own transient. New.

## TB-4: the servo's "Error at the end" is not what its caption and the docs say
- Status: confirmed, plain fault (a label that is untrue). Severity: medium. E31P 7.
- Bench: `power-lock`; any view. Steps: the servo's Readout.
- What happens: 2.951 µV, under "means over the run's last tenth". The mean over that tenth is 427 µV. The output, -158.5 mV, is not of the last tenth either.
- Cause: with another slow drive on the bench, `timeRun` replaces both by their means over that drive's cycle; the caption (`engines/elec.js` `elecReadout`) and `docs/jekray/electronics/servo.md` do not say so. The error's mean over a cycle is nothing for any integrator, so it tells the reader little: give its swing as well. New.

## TB-5: while a loop is worked out, the photodiode gives a wrong power as "the servo's loop closed"
- Status: confirmed, plain fault. Severity: medium. D34P 1.
- Bench: `power-lock`; Steady state. Steps: select the photodiode, drag it 15 mm along the beam.
- What happens: "0.4208 mW on it, 0.42075 V out, the servo's loop closed" for 2.3 s, then 0.4 mW.
- Expected: the last answer, marked as such, or "being worked out".
- Cause: 0.42075 is (1 - 0.1585) x 0.5, the laser and the modulator each at their mean. The heading (`ui/optimise.js:240`) says "being worked out" only where there is no earlier answer (`loop.pending && !loop.old`).

## TB-6: the page gives up its worker on a locked bench, and Play then freezes it for 13 to 18 s
- Status: confirmed, plain fault. Severity: high (speed). D34P 4, and the page's own log.
- Bench: `power-lock`; Diffracted field, then Gaussian beams with a sweep of the modulator's X, -10 to 10 mm, 0.5 Hz.
- Steps: `replay.mjs` of D34P to step 42 (drags with the lock on, the field, 3D twice, the sweep, Play).
- What happens: at the change to the field the page logs "its trace keeps differing from the page's; working on the page instead". At Play the page answers nothing for 13.4 s (the visit) and 17.6 s (the replay).
- Expected: the sweep starts at once: on a fresh page it moves 0.09 to 0.18 s after the press, with no task over 0.5 s.
- Cause: `page/workers.js` `fwMismatch`: after five answers that differ the worker is dropped for good (`FW.failed`). `canHere()` in `engines/loop.js` is then true, so each step's loop is solved on the page. Why the two traces differ is not found: twice of two with the whole visit, not with the field alone, nor with one or a few of the drags before it.

## TB-7: the scope's "now" dots stand at different times for one instant
- Status: confirmed, plain fault. Severity: medium. A33P 5.
- Bench: `modulated-beam`, the scope's Mode on Normal; Slow motion or Live, playing or paused.
- What happens: the dot on Ch1 (2 Hz) and on Ch2 (1 Hz) are 0.5 s apart half the time, which reads as a delay between drive and light.
- Expected: both at one time on the axis.
- Cause: `ui/instruments.js` `scope`: each channel's dot is put at the moment modulo that channel's own period (`f0` from `chans[i]`). It wants one period for all the channels. New.

## TB-8: the scope says "in steady state" in every view
- Status: confirmed, plain fault (a label that is untrue). Severity: low. A33P 4, B31Q 5, E31P 4.
- Bench: any with a scope; Live, Slow motion, and the lock followed.
- What happens: under a trace marked "last 3 s (rolling)" or "time in the servo's lock": "What reaches its inputs, in steady state."
- Cause: `engines/elec.js:2851`, one fixed sentence (the spectrum analyser's too), from before there were views. The figures are the settled waveform's: say that.

## TB-9: in Live an average is given as if it were the moment's reading
- Status: confirmed, plain fault. Severity: medium. A33P 9.
- Bench: `modulated-beam`, the generator at 1000 Hz; Live.
- What happens: "0.8213 mW on it" standing still. Steady state says "0.8213 mW on it, mean" for the same figure. Slow motion does it for any drive too quick for it.
- Cause: `engines/elec.js` `momentReading`/`shownReading`: what is too quick is left at its mean and the reading marked only `now`; the heading and Readout write "mean" from `steady` alone.

## TB-10: which kind of reading it is, is said in few places
- Status: for the owner. Severity: medium. A31S 3, A32Q 5, A33P (account).
- A screen in Steady state gives RMS spot 3.1348 mm and "48 beams arriving" for a beam steered by 3°, with no word that it is over a cycle. A photodiode paused gives "0.6293 mW on it", as if settled.
- Proposed: one word in every heading: "mean", "now", or "now, paused"; on screens too.

## TB-11: the photodiode lists tones that are not there
- Status: confirmed, plain fault. Severity: low. A33P 7, B31Q 2, A32Q 3.
- Bench: `modulated-beam`; any view. Steps: the photodiode, Signal, Readout.
- What happens: 10 Hz 0.9141 nW, 12 Hz 0.671 nW and "41 more"; 8 Hz is not listed. By Bessel functions 8 Hz is 0.577 nW, 10 Hz 0.003 nW, the rest nothing. 2, 4 and 6 Hz are right.
- Cause: the light against the drive is a spline good to about 1e-5 (`engines/elec.js` `DRIVE_TOL`, `driveTable`); its error is a millionth of the light and is listed to four figures. Leave out tones under what the table is good to. The same before.

## TB-12: a fast drive loses its weaker harmonics
- Status: confirmed, plain fault. Severity: medium. Found while checking TB-11.
- Bench: `modulated-beam` with the photodiode's bandwidth at 1e12 Hz; Steady state.
- What happens: the tone at four times the drive is 5998 nW up to 200 kHz and 4559 nW from 1 MHz; the one at six times (80.8 nW) is gone.
- Expected: 5998 and 80.8 nW at any speed on a bench 200 mm long. Before: so, at 50 MHz too.
- Cause: from about 240 kHz the drive is written as sidebands, and `engines/trace.js:2529` drops one weaker in amplitude than the power floor (0.1%). The fourth-order sideband has 0.0004 of the amplitude but beats with the whole carrier. With the floor at 0.01%: 5997.5 and 76.0 nW.

## TB-13: behind an upconverter, the receiver's panel and the analyser differ by 3 dB
- Status: for the owner (which convention). Severity: medium.
- Bench: `mm-wave-heterodyne`, the generator set to a steady 1 V; Steady state.
- What happens: the receiver takes in 3.694 mW and gives its IF as 0.928 mW, which is 0.3046 V; the IF on the wire is 0.2154 V at 3 GHz (its 5 GHz pole taken off). With a plain carrier the two agree (0.1359 V). The same on the wire before.
- Cause: `engines/elec.js` `rfMixerOutput` takes the carrier's amplitude as the IF voltage. The docs and `applyDrive` make its power V²/50, an amplitude of √2 V.
- Proposed: √2 in `rfMixerOutput`, so that all follows the power the docs give.

## TB-14: an upconverting horn is said to be traced at its nominal power, and is not
- Status: confirmed, plain fault (a label that is untrue). Severity: low.
- Bench: `mm-wave-heterodyne`; Steady state. Steps: the feed horn's Readout.
- What happens: "0.00 dBm, at its nominal power ... the bench is traced at its nominal power". The receiver beside it has 2.94 dBm arriving, from a horn sending 4 dBm.
- Cause: `ui/readouts.js:390` and `docs/jekray/rf/index.md` ("Electronics") are from before the horn stood at its drive's rms.
- The receiver's change from 0.735 to 1.847 mW is right: 1 V amplitude is 0.707 V rms, 10 mW into 50 Ω, 2.512 mW after 6 dB, and 0.735 of it arrives. Its volts go as the square root, 0.1359 to 0.2154 V. The old reading was the same for any drive. The IF on the wire did not change.

## TB-15: a note given twice, and three tones with one name
- Status: confirmed, plain fault. Severity: low. D34P 3, A32Q 1.
- `power-lock` with the modulator at Y = 62 mm: the servo's Readout gives "The drive went further than 400 traces" twice: `servoRows` adds the loop's notes and `elecReadout` adds the same from its warnings.
- A modulator with its own 20 MHz drive and a 1 Hz signal: three rows "At 20 MHz", the tone and its two neighbours 1 Hz away: `fmtHz` keeps four figures.

## TB-16: a modulator's own 20 MHz drive goes on beside the signal wired to it
- Status: for the owner. Severity: medium. A32Q 1.
- Bench: laser, a new electro-optic modulator set to Amplitude, a photodiode, a generator of 1 V at 1 Hz on mod; Steady state.
- What happens: 0.2179 mW at 1 Hz, where the generator alone gives 0.2989: the modulator's default depth of 1.08 rad at 20 MHz takes 27% (J0(1.08) = 0.73). The arithmetic is right; nothing says that both act. The same before.
- Proposed: wiring mod sets an untouched depth to 0, or the panel says "Its own drive, 20 MHz, acts too".

## TB-17: the beam hardly changes in Live
- Status: for the owner. Severity: medium. A33P 2, E31P 3, A32Q 4.
- Bench: `modulated-beam` and `power-lock` unlocked; Live.
- What happens: the light changes by 1.5 to 4 times and the beam's shade so little that three visitors saw nothing move. It is drawn by power on a scale of four decades (`ui/render.js` `powerFade`, `beamFill`): 0.65 of the light keeps 0.78 of an already faint fill, and more of its edges.
- Proposed: while a drive plays, draw a beam it changes on a linear scale against its own most.

## TB-18: how slow Slow motion is, and which moment is on show
- Status: for the owner. Severity: low. A33P 3, A31S 4, A32Q 6, B31Q 6.
- "1 s = 250 ms" was read as a false equation by three visitors. Paused, no time is given. In the diffracted field the light goes in 24 steps a cycle (in the docs, not on the page).
- Proposed: "4 x slower: 1 s here is 250 ms on the bench"; paused, "at 0.62 s"; in the field, "24 steps a cycle" in the tip.

## TB-19: "swing" means an amplitude in one place and least to most in another
- Status: for the owner. Severity: low. B31Q 1, A32Q 2, A33P 7.
- The photodiode's tones give "0.1727 mW swing" for the amplitude (0.345 mW peak to peak); its other tab says "Swings 0.6545 mW to 1 mW". The generator's Amplitude does not say peak.
- Proposed: "amplitude" for the tones; "Amplitude (peak)" on the generator.

## TB-20: a power lock never says that it is locked
- Status: for the owner. Severity: medium. E31P 1.
- Bench: `power-lock`. The servo's panel has "Loop: Solved in time", far down; the Lock row is only for a loop through a cavity (`lockRows`). Watching the lock is behind Slow motion, then Follow.
- Proposed: a line at the top of the panel for any loop: "Holding: error 0.4 mV", "Not holding: at the end of its range", "Oscillating"; and "Watch it lock" beside it. TB-2 first.

## TB-21: the scope's XY and Roll
- Status: for the owner. Severity: low. A33P 6 and 10.
- `modulated-beam`: Display on XY leaves the panel's graph against time; only the full-size instrument's own screen in 3D shows it (`ui/view3d.js`). Mode on Roll scrolls on in Steady state, beside a photodiode's mean.
- Proposed: draw XY in the panel; let Roll stand still in Steady state.

## TB-22: things drawn over one another
- Status: for the owner. Severity: low. A31S 1 and 2.
- A steering mirror's "tip" and "turn" overlap at any zoom: `engines/elec.js` `elecExtra` puts the two terminals 18 px apart at most along the mirror, 13 px in height at 45°. A 60 mm generator lands on a small bench's parts.
- At 1366 x 768 "1 s = 500 ms, Follow" is drawn over the scale bar (`power-lock`, Slow motion).
- Proposed: the names on opposite sides; the scale bar kept clear of the switch; a new instrument put where there is room.

## TB-23: small and faint things (`clarity.mjs`, its pictures looked at)
- Status: for the owner. Severity: low. `modulated-beam`, `power-lock` and `three-tones`, both looks.
- Contrast under 4.5: ∿ 2.3 (dim until pointed at), Get Pro 2.8, Delete 3.2 (dark), Sweeps ▶ 1 and Play 3.6. All but ∿ are bold and were read without trouble.
- Small: port names on the bench 8 px, the hardest to read of all; Play in the time switch and the count on Sweeps under 10 px. Small to press: the sections' buttons 16 x 16, ∿ 22 x 22, the Bench panel's tab 16 wide.
- Long: the servo's panel is 5 screens, a photodiode's and a laser's 4; what is wanted most (is it locked, what does it read) is at the foot.
- Proposed: port names at 11 px, buttons with 24 px to press, a darker teal and orange under white; a servo's harmonics folded away. (The "0 px" entries are the script's own error.)

## TB-24: noted, and not faults
- Status: not a fault.
- Lines 2 Hz apart with a resolution bandwidth of 1 kHz (A33P 8): the analyser draws each tone as a line over the noise in that bandwidth, and its help says so.
- The scope's peak to peak 0.4 mV over the light's (B31Q 4): it counts two standard deviations of noise either side, as its docs say.
- The least and most of the light not in the photodiode's Readout (B31Q 1): they are on its Photodetector tab, "Swings".
- The setpoint in volts (E31P 6): as on a real servo.
- The panel over the bench's right side and the views folded into a menu (A33P 1): the layout of a narrow window.
- Other waits of D34P, by script: opening 1.7 s, the modulator off the beam 3.0 s (TB-2's 803 traces), back on 0.9 s, to the field 2.7 to 4.1 s; no task over 0.1 s, so the page could be used throughout.
