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
- Status: confirmed, plain fault. Severity: high. D34P 2 and 3, E33Q 3 (setpoint 1.9 V, margin 179.7°, "Oscillates at 1.5 MHz").
- Bench: `power-lock`; Steady state.
- Steps: drag the modulator off the beam (Y = 62 mm); the bare laser still lights the photodiode.
- What happens: the photodiode settles at 0.0228 mW, "the servo's loop closed"; the servo says "Oscillates at 1.5 MHz" beside a phase margin of 125°.
- Expected: 0.4 mW. The loop (gain 1, two poles at 100 MHz, an integrator) is stable, and the laser has power to spare. Gain 0.97 gives 0.4000 mW.
- The oscillation is the solver's: it is at 1/(2 x step) whatever the step (steps of 2.5 µs, 333 ns, 250 ns and 25 ns: 200 kHz, 1.5, 2 and 20 MHz), and the light goes with it: 0.0228, 0.409 and 0.607 mW for "Loop solved for" 50, 5 and 0.5 ms. Gain 1.2: 0.319 mW; gain 2: 0.
- Before: the same false oscillation, but the photodiode read 0.39987 mW. So the wrong light is new.
- Cause: `engines/loop.js` `timeRun` (`step`): the light is read where the drives stood a step ago, a delay of one step round the loop, which is unstable at gain 1 where the poles are far quicker than the step. `loopRun0` leaves out of the choice of step the corners over 30 times the loop's own frequency (`fine`), and near gain 1 the unity-gain frequency is no guide. The run also stops at 400 traces, and what it had by then is given as the end.

## TB-3: the ripple a slow disturbance leaves on a locked light is wrong
- Status: confirmed, plain fault. Severity: high. E31P 2 and 5, C31Q 9 and 11.
- Bench: `power-lock`; Steady state (Slow motion following the lock is right).
- What happens: the photodiode swings 0.3997 to 0.4003 mW, 197 µV at 0.5 Hz.
- Expected: 420 µV at 0.5 Hz (the output's 267.6 mV x 2π x 0.5 / 2000), 0.39953 to 0.40048 mW; the loop's equations stepped by themselves give the same.
- It follows a solver setting and not the loop: "Loop solved for" 25, 50 and 100 ms gives 1539, 197 and 14 µV, where the lag does not depend on it. It jumps with the generator: 2.4 Hz, 197 µV (2017 expected); 2.6 Hz, 2170 µV (2185 expected).
- `mixed-drives` the same: 0.7734 µW at 0.5 Hz where 211.6 mV of output wants 0.332 µW; Follow on the servo lock shows the right lag, 0.34 µW.
- Cause: `engines/loop.js` `timeRun`, the branch for a cycle over 8 times the run (`LOCK_HOLDS`): the loop is held at 32 moments, the drive hurried to each in half a hold, and the last fifth averaged. The true lag is lost, and what is left is the hurry's own transient. New.

## TB-4: the servo's "Error at the end" is not what its caption and the docs say
- Status: confirmed, plain fault (a label that is untrue). Severity: medium. E31P 7.
- Bench: `power-lock`; any view. Steps: the servo's Readout.
- What happens: 2.951 µV, under "means over the run's last tenth". The mean over that tenth is 427 µV. The output, -158.5 mV, is not of the last tenth either.
- Cause: with another slow drive on the bench, `timeRun` replaces both by their means over that drive's cycle; the caption (`engines/elec.js` `elecReadout`) and `docs/jekray/electronics/servo.md` do not say so. The error's mean over a cycle is nothing for any integrator, so it tells the reader little: give its swing as well. New.

## TB-5: while a loop is worked out, the photodiode gives a wrong power as "the servo's loop closed"
- Status: confirmed, plain fault. Severity: high. D34P 1, C31Q 5 and 6.
- Bench and steps, 1: `power-lock`, Steady state: select the photodiode, drag it 15 mm along the beam. It gives 0.4208 mW, "the servo's loop closed", for 2.3 s, then 0.4 mW.
- 2: `mixed-drives`, Steady state: play the sweep of the filter (0.1 Hz). The photodiode runs through 0.0787 to 0.101 mW for as long as it was watched (16 s), each as "the servo's loop closed". The lock holds 0.1 mW: a 50 Hz loop against a 0.1 Hz sweep.
- Expected: the last answer kept, or "being worked out"; never the new bench with the old servo.
- Cause: with no answer yet for the bench as it stands, the servo's drives are left where the last answer had them (`engines/loop.js` `seedsOf`, `old`) and the light is read with them; the heading (`ui/optimise.js:240`) says "being worked out" only where there is no earlier answer (`loop.pending && !loop.old`).

## TB-6: opening the laser's panel can cost the page its worker, and everything after is worked out on the page
- Status: confirmed, plain fault. Severity: high (speed). D34P 4, B32P 5, and the page's own log in both. New.
- Bench: `power-lock`, Steady state.
- Steps: select the laser; drag the photodiode a little; change to Diffracted field. Without the first step nothing goes wrong.
- What happens: the worker's field is thrown away five times running, then the page logs "its trace keeps differing from the page's; working on the page instead" and never uses that worker again. In D34P Play then answered nothing for 13.4 s, and for 17.6 s when the visit was replayed; on a fresh page it moves 0.09 to 0.18 s after the press. (In the short route above Play's longest stop was 0.8 s, against 0.24 s.) B32P saw the progress line start over again and again for 40 s.
- Cause: the laser's panel fills in a default (`ui/elec.js:526`, `el.fmk = 1`), so the page's laser has `sweeps` before `fmk` and the worker's copy the other way round. The key of light seen at its mean begins with the bench written out (`steadySig`, `all.mean` in `popKeyOf`, `engines/beam-tree.js:94`), which, unlike the rest of the key, is not put in one order (`keySorted`). The two keys, printed side by side, differ in that alone.
- Then `fwMismatch` (`page/workers.js`) gives up for good after five, and `canHere()` in `engines/loop.js` solves each step's loop on the page.
- B32P's bench has no servo; its keys were not printed, so the same cause there is likely, not shown.

## TB-7: the scope's "now" dots stand at different times for one instant
- Status: confirmed, plain fault. Severity: medium. A33P 5.
- Bench: `modulated-beam`, the scope's Mode on Normal; Slow motion or Live, playing or paused.
- What happens: the dot on Ch1 (2 Hz) and on Ch2 (1 Hz) are 0.5 s apart half the time, which reads as a delay between drive and light.
- Expected: both at one time on the axis.
- Cause: `ui/instruments.js` `scope`: each channel's dot is put at the moment modulo that channel's own period (`f0` from `chans[i]`). It wants one period for all the channels. New.

## TB-8: the scope says "in steady state" in every view
- Status: confirmed, plain fault (a label that is untrue). Severity: low. A33P 4, B31Q 5, E31P 4, B33S 3, A35Q 4, B34P 2, C31Q 7.
- Bench: any with a scope; Live, Slow motion, and the lock followed.
- What happens: under a trace marked "last 3 s (rolling)" or "time in the servo's lock": "What reaches its inputs, in steady state."
- Cause: `engines/elec.js:2851`, one fixed sentence (the spectrum analyser's too), from before there were views. The figures are the settled waveform's: say that.

## TB-9: in Live an average is given as if it were the moment's reading
- Status: confirmed, plain fault. Severity: medium. A33P 9, B33S 7 (a chopper at 500 Hz, whose panel also says "Its blade: live").
- Bench: `modulated-beam`, the generator at 1000 Hz; Live.
- What happens: "0.8213 mW on it" standing still. Steady state says "0.8213 mW on it, mean" for the same figure. Slow motion does it for any drive too quick for it.
- Cause: `engines/elec.js` `momentReading`/`shownReading`: what is too quick is left at its mean and the reading marked only `now`; the heading and Readout write "mean" from `steady` alone.

## TB-10: which kind of reading it is, is said in few places
- Status: for the owner. Severity: medium. A31S 3, A32Q 5, A33P (account).
- A screen in Steady state gives RMS spot 3.1348 mm and "48 beams arriving" for a beam steered by 3°, with no word that it is over a cycle. A photodiode paused gives "0.6293 mW on it", as if settled.
- Proposed: one word in every heading: "mean", "now", or "now, paused"; on screens too.

## TB-11: the photodiode lists tones that are not there
- Status: confirmed, plain fault. Severity: low. A33P 7, B31Q 2, A32Q 3, C32P 1.
- Bench: `modulated-beam`; any view. Steps: the photodiode, Signal, Readout.
- What happens: 10 Hz 0.9141 nW, 12 Hz 0.671 nW and "41 more"; 8 Hz is not listed. By Bessel functions 8 Hz is 0.577 nW, 10 Hz 0.003 nW, the rest nothing. 2, 4 and 6 Hz are right.
- Cause: the light against the drive is a spline good to about 1e-5 (`engines/elec.js` `DRIVE_TOL`, `driveTable`); its error is a millionth of the light and is listed to four figures. Leave out tones under what the table is good to. The same before.

## TB-12: a fast drive loses its weaker harmonics
- Status: confirmed, plain fault. Severity: medium. Found while checking TB-11; then A34P 2 (50 MHz, 2.039 mV for 2.68).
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
- Status: confirmed, plain fault. Severity: low. D34P 3, A32Q 1, C31Q 3 and 10, E33Q 1.
- `power-lock` with the modulator at Y = 62 mm: the servo's Readout gives "The drive went further than 400 traces" twice: `servoRows` adds the loop's notes and `elecReadout` adds the same from its warnings.
- A modulator with its own 20 MHz drive and a 1 Hz signal: three rows "At 20 MHz", the tone and its two neighbours 1 Hz away: `fmtHz` keeps four figures.

## TB-16: a modulator's own 20 MHz drive goes on beside the signal wired to it
- Status: for the owner. Severity: medium. A32Q 1.
- Bench: laser, a new electro-optic modulator set to Amplitude, a photodiode, a generator of 1 V at 1 Hz on mod; Steady state.
- What happens: 0.2179 mW at 1 Hz, where the generator alone gives 0.2989: the modulator's default depth of 1.08 rad at 20 MHz takes 27% (J0(1.08) = 0.73). The arithmetic is right; nothing says that both act. The same before.
- Proposed: wiring mod sets an untouched depth to 0, or the panel says "Its own drive, 20 MHz, acts too".

## TB-17: the beam hardly changes in Live
- Status: for the owner. Severity: medium. A33P 2, E31P 3, A32Q 4, D31S 1, A34P 3.
- Bench: `modulated-beam` and `power-lock` unlocked; Live.
- What happens: the light changes by 1.5 to 4 times and the beam's shade so little that five visitors saw nothing move. It is drawn by power on a scale of four decades (`ui/render.js` `powerFade`, `beamFill`): 0.65 of the light keeps 0.78 of an already faint fill, and more of its edges.
- Proposed: while a drive plays, draw a beam it changes on a linear scale against its own most.

## TB-18: how slow Slow motion is, and which moment is on show
- Status: for the owner. Severity: low. A33P 3, A31S 4, A32Q 6, B31Q 6.
- "1 s = 250 ms" was read as a false equation by three visitors. Paused, no time is given. In the diffracted field the light goes in 24 steps a cycle (in the docs, not on the page).
- Proposed: "4 x slower: 1 s here is 250 ms on the bench"; paused, "at 0.62 s"; in the field, "24 steps a cycle" in the tip.

## TB-19: "swing" means an amplitude in one place and least to most in another
- Status: for the owner. Severity: low. B31Q 1, A32Q 2, A33P 7, A35Q 8.
- The photodiode's tones give "0.1727 mW swing" for the amplitude (0.345 mW peak to peak); its other tab says "Swings 0.6545 mW to 1 mW". The generator's Amplitude does not say peak.
- Proposed: "amplitude" for the tones; "Amplitude (peak)" on the generator.

## TB-20: a power lock never says that it is locked
- Status: for the owner. Severity: medium. E31P 1, E32Q 3, E33Q 1, F33S 1, 3 and 4, A35Q 6.
- Bench: `power-lock`. The servo's panel has "Loop: Solved in time", far down; the Lock row is only for a loop through a cavity (`lockRows`). Watching the lock is behind Slow motion, then Follow.
- A loop oscillating 100 mV either way (`power-lock-ringing`) reads "0.5 mW on it, mean, the servo's loop closed". With Loop on Open the cavity's Lock row goes away and "Loop: Solved in time" stays.
- Proposed: a line at the top of the panel for any loop: "Holding: error 0.4 mV", "Not holding: at the end of its range", "Oscillating"; and "Watch it lock" beside it. TB-2 first.

## TB-21: the scope's XY and Roll
- Status: for the owner. Severity: low. A33P 6 and 10.
- `modulated-beam`: Display on XY leaves the panel's graph against time; only the full-size instrument's own screen in 3D shows it (`ui/view3d.js`). Mode on Roll scrolls on in Steady state, beside a photodiode's mean.
- Proposed: draw XY in the panel; let Roll stand still in Steady state.

## TB-22: things drawn over one another
- Status: for the owner. Severity: low. A31S 1 and 2, A35Q 7.
- A steering mirror's "tip" and "turn" overlap at any zoom: `engines/elec.js` `elecExtra` puts the two terminals 18 px apart at most along the mirror, 13 px in height at 45°. A 60 mm generator lands on a small bench's parts.
- At 1366 x 768 "1 s = 500 ms, Follow" is drawn over the scale bar (`power-lock`, Slow motion).
- Proposed: the names on opposite sides; the scale bar kept clear of the switch; a new instrument put where there is room.

## TB-23: small and faint things (`clarity.mjs`, its pictures looked at)
- Status: for the owner. Severity: low. `modulated-beam`, `power-lock` and `three-tones`, both looks.
- Contrast under 4.5: ∿ 2.3 (dim until pointed at), Get Pro 2.8, Delete 3.2 (dark), Sweeps ▶ 1 and Play 3.6. All but ∿ are bold and were read without trouble.
- Small: port names on the bench 8 px, the hardest to read of all; Play in the time switch and the count on Sweeps under 10 px. Small to press: the sections' buttons 16 x 16, ∿ 22 x 22, the Bench panel's tab 16 wide.
- Long: the servo's panel is 5 screens, a photodiode's and a laser's 4; what is wanted most (is it locked, what does it read) is at the foot.
- Proposed: port names at 11 px, buttons with 24 px to press, a darker teal and orange under white; a servo's harmonics folded away. (The "0 px" entries are the script's own error.)

## TB-24: a photodiode's reading is worked out afresh each time it is shown, and holds the page for seconds
- Status: confirmed, plain fault. Severity: high (speed). F31P 4 and 9 (the page held up 13.8 and 19.3 s); its "missed" clicks are this.
- Bench: `three-tones` with Generator C at 2000 Hz; Steady state.
- Steps: select Photodiode, then Photodiode 2, with nothing changed between.
- What happens: 7.6 s and 9.3 s before the page settles, with stops of 4.4 and 6.2 s. With C at 1732.05 Hz (refused) or B and C at 1400 and 1700 Hz: 0.35 s.
- Cause: `sigSpan` (`engines/elec.js`), for the "Swings" of the light, lays every tone over 2048 x 2048 moments of the two clocks (`overClocks`): 1.6 to 2.5 s a call. Nothing keeps its answer, and `steadyReading` and `shownReading` ask again for each line of the panel. Keep it by its signal, and use fewer moments.

## TB-25: the Pound-Drever-Hall example takes over a minute to lock, about twice what it did
- Status: confirmed. Severity: high (speed). F33S 2, A35Q 5.
- Bench: `pdh-lock` (Examples), Diffracted field.
- Times: settled 70 s after opening; the servo gives 65.2 and 67.9 s for its 22 traces. Before: 37.1 s for 21 traces, on a busier machine. The page can be used meanwhile: no task over 0.41 s.
- Where it goes (a profile in Node, 88 s in all, against 44 before): 54 s in the field's runs, of which 46 s settling the cavity (`cavity.js` `cavSteady`; `cavLS` alone 24 s); 7 s collecting garbage.
- What it says meanwhile: "the bench traced 2 times", "11.95 µs of 20 ms", with a bar near nothing, read as hours. There are no play controls until it is done, so A35Q took the example to have nothing to play. For the owner: show the switch from the start, greyed, and count the traces against a likely total.

## TB-26: a sweep does not slow down in Slow motion
- Status: confirmed, plain fault. Severity: medium. C32P 6.
- Bench: `modulated-beam` with a sweep of 0.3 Hz; Slow motion, both playing.
- What happens: over the switch "1 s = 250 ms", yet the sweep goes round in 3.3 s in Live and in Slow motion alike. The 1 Hz drive then looks slower than the 0.3 Hz sweep.
- Expected: one clock, as the Sweeps panel says ("on the same clock").
- Cause: `CLOCK.rate` slows the drives' time; the sweeps' steps go by real time (`ui/sweeps.js`).

## TB-27: with a sweep and a drive both playing in Live, the scope shows averages as flat lines
- Status: confirmed, plain fault. Severity: medium. C32P 3.
- Bench: `modulated-beam`, a sweep and the 1 Hz generator; Live.
- What happens: ch1 0.75 V and ch2 0 V, both flat, while the photodiode beside it runs from 0.60 to 0.92 mW.
- Cause: `ui/instruments.js` `scope` goes over to `sweepRoll` whenever a sweep plays outside Slow motion; that records each signal's DC and its tones' sizes, for drives too quick to see. A drive slow enough to be seen wants its waveform. The lines for the tones' sizes also lose their names when the legend is full.

## TB-28: the scope stops rolling when its first channel has nothing slow in it
- Status: confirmed in the source, plain fault. Severity: medium. D31S 3 and 4.
- Bench: `modulated-beam`; Live. Steps: move the photodiode off the beam; or set the generator to 3 Hz.
- What happens: the trace stands still with a dot moving on it, though ch2 is a 1 or 3 Hz sine. The band of noise that then fills ch1 has no name.
- Cause: `viewOf` is given the first connected channel alone (`first.S`). A dark photodiode has no tones; at 3 Hz the light is at 6 Hz, over the 5 Hz that is rolled. Look at both channels.

## TB-29: the photodiode's trace is missing from the scope for drives over about 300 MHz
- Status: confirmed, plain fault. Severity: medium. A34P 7.
- Bench: `modulated-beam`, the generator at 2 GHz; Slow motion.
- What happens: ch1 has no trace and no scale; ch2 is drawn. Nothing says why.
- Cause: `ui/instruments.js` `trace` takes the noise from 1/span to the scope's 100 MHz. For a span under 10 ns the first is above the second, `elecNoiseRms` takes the root of a negative number, and the scale is not a number. At 200 MHz the noise is 75 µV, at 330 MHz NaN.

## TB-30: the scope's bandwidth is on its label and in its noise, and not on its signals
- Status: for the owner. Severity: medium. A34P 4.
- "Bandwidth limit: Off (100 MHz)", yet a 2 GHz, 2 V sine is drawn at 2 V. `engines/elec.js:1634` puts a pole on the signal only for the 20 MHz setting; the docs give 100 MHz for the noise alone.
- Proposed: one pole at 100 MHz on the signals too, as the real part has, or a bandwidth the user sets. (2 GHz would then be drawn at 0.1 V.)

## TB-31: a square wave too quick to draw fills a band far past where it goes
- Status: confirmed, plain fault. Severity: medium. B33S 5. The same before.
- Bench: laser, chopper at 500 Hz, photodiode, scope with a span of 10 s.
- What happens: a line at 1.015 V in a band 3.8 V either way, -2.8 to 4.8 V, for a signal between 0 and 2.03 V.
- Cause: `trace` in `ui/instruments.js` adds up the sizes of all the harmonics too fast to draw. Use the least and the most of the waveform (`sigSpan`).

## TB-32: a square wave's edges ring past what the signal can reach
- Status: confirmed, plain fault. Severity: low. B33S 6, E32Q 2, A35Q 3, F31P 8.
- A chopped light of 0 to 2.031 V reads 2.079 V peak to peak on the scope (-0.024 to 2.055 V; the same before). A photodiode in the dark half of a 1 kHz cycle gives "-0.01165 µW"; `three-tones` gives "Swings -2.638 nW to 0.8831 mW".
- Cause: series cut off at the 99th harmonic (`trace` smooths them in part; `signalAt` in the moment's reading not at all). At the least, light is never shown below nothing.

## TB-33: a fast drive is drawn smaller on the scope when the signal has many tones
- Status: confirmed, plain fault. Severity: medium. C31Q 12.
- Bench: `mixed-drives`; Slow motion following the 20 MHz drive.
- What happens: the trace goes from 72.2 to 126.6 mV; the tones it is made of add up to 69.2 to 129.5 mV, which the photodiode's heading gives.
- Cause: `trace` and the Roll in `ui/instruments.js` smooth any signal of 10 tones or more as if it were a square wave's cut-off series (Lanczos), which takes 10% off 20 MHz where the highest tone is 80 MHz. `sigSpan` first looks whether the series has died away; the scope does not.

## TB-34: the scope's Frequency is not that of the wave
- Status: confirmed in the source, plain fault. Severity: medium. B32P 4.
- Bench: an interferometer on a bright fringe, one mirror moved by 1 Hz; the light goes at 2 Hz.
- What happens: "Frequency, Ch1: 1 Hz" beside a trace of 2 Hz; the photodiode lists no 1 Hz tone among its strongest.
- Cause: `measure` takes the slowest tone however weak. The period, rise time, duty and phase go by it too. A bench scope counts crossings of the middle.

## TB-35: "clips" said of an output that does not reach its limit
- Status: confirmed, plain fault. Severity: medium. F31P 5 and 7.
- Bench: `three-tones` with Generator C at 2000 Hz; Steady state.
- What happens: Photodiode 2's light goes no higher than 0.8831 mW, so 8.83 V of 10 V; its output is "not worked out: Its output clips". Photodiode (1 mW, 10.00001 V with its dark current) loses its whole reading for 10 µV.
- Cause: `sigPeakRange` (`engines/elec.js`), with no common period to follow, adds up all the tones' sizes; `sigSpan` knows the true range by the two clocks. Use the same for both.

## TB-36: an output's "Swings" goes beyond the output's own limits
- Status: confirmed, plain fault. Severity: medium. F31P 10.
- Bench: `three-tones` with B and C at 1400 and 1700 Hz.
- What happens: Photodiode, "Swings -3.276 V to 18.88 V", under a note that it is held to -10 to 10 V. Expected 1 to 10 V.
- Cause: clipped, the signal has too many tones for `sigSpan`, which falls back on the sum of their sizes. `clipSig` had the waveform: keep its least and most.

## TB-37: a reading the bench has refused is given all the same in Live
- Status: confirmed, plain fault. Severity: medium. F31P 2, 3 and 6.
- Bench: `three-tones` as opened; Live.
- What happens: Photodiode, "Optical power 0.8794 mW, Output 8.794 V", and in the same list "DC not worked out" and "Port in 0.7769 mW". In Steady state the Port in stays too, beside "neither is its output"; with C at 2000 Hz it is 0.7774 against a mean of 0.78 mW.
- Expected: refused in every view, or the figures named for what they are (the drives at their means; the moment).

## TB-38: the refusal does not say which drives, nor what to do
- Status: for the owner. Severity: medium. F31P 1.
- "Drives that change each other's light, not followed together", three times in different words, at the foot of the panel.
- Proposed, once, in the heading: "Not worked out: Generators A, B and C (1000, 1414.2 and 1732.05 Hz) share no period. Give two of them a common one (1400 and 1700 Hz), or turn one off."

## TB-39: figures left over after a change of frequency
- Status: confirmed, plain fault. Severity: medium. B33S 4, A34P 8.
- A chopper at 0.5 Hz in Live, changed to 500 Hz while it is shut: the Bench panel says "Beam segments 2, The light ends at Chopper" for as long as nothing else is changed (5 s here), with the beam drawn to the detector.
- A generator changed from 2 GHz to 50 MHz in Slow motion: its panel still says "1 s = 125 ps" 6 s on, and the switch "1 s = 5 ns".
- Cause: neither is written again when the clock's rate, or what is quick, changes: `driveButtons` in `ui/drives.js` and the Bench panel's rows wait for the next sync of the panel.

## TB-40: a servo's noise where it has none, or none that means anything
- Status: confirmed, plain fault. Severity: medium. F33S 5, E32Q 6.
- `power-lock` with Loop on Open: the output, a fixed 0 V, has "Noise, 1 Hz to 1 GHz 97.24 µV rms", and the laser "its power's noise 0.0097%"; unity gain and phase margin stand as if it were closed.
- `power-lock-ringing`: "Error, its noise 66.72 nV rms" for a loop with a margin of -40.7° that swings 100 mV; the mended loop gives 496 nV.
- Cause: `seedsOf` in `engines/loop.js` leaves out the noise only where the loop oscillates, not where it is open; `servoRows` gives it in both. Leave the rows out, and say "if it were closed" over the margins.

## TB-41: Play and Pause, with more than one thing moving
- Status: for the owner. Severity: medium. C31Q 2, 4 and 8, C32P 4 and 5, A35Q 1, 2 and 9.
- Pausing one generator's row pauses every generator, by design (`ui/drives.js`: one clock); the button says "Pause" on one row. "Play every sweep" leaves the generators still. A driven bench plays by the switch, a swept one by the Sweeps menu. On a 1 kHz bench Play goes to Live, where nothing can move, and says so only in a tip.
- "Generators and choppers of 5 Hz or slower" (`page.html:381`) stands over a 20 MHz row, which is untrue: plain fault. "paused, live" reads as a contradiction.
- Proposed: one Play for all that moves; each row pauses its own; Play goes to Slow motion where nothing is slow enough for Live; "paused" alone.

## TB-42: a fast drive never reaches the servo
- Status: for the owner. Severity: medium. C31Q 10.
- Bench: `mixed-drives`: 30 mV of 20 MHz comes to a servo of gain 1 and 100 MHz, and none is on its output or taken off the light. By the servo's own gain it would be about 27 mV.
- The docs (servo, "Other drives beside a loop") say only drives slow enough for the loop's steps go through it; the page does not.
- Proposed: put the quick tones through 1/(1 + L) as small signals; until then a note on the servo.

## TB-43: smaller things
- Status: for the owner unless marked. Severity: low.
- Progress past its end: "238.8 ms of 50 ms", as the run goes on through the other drives' cycle (`ui/sweeps.js:1566`; plain fault). C31Q 1.
- The servo's output plot has "-500 mV" at all four ticks; seen in the visit, not done again (plain fault). E32Q 5.
- The scope's Time span of 0.001 s is accepted and 6 s drawn in Live: under 1 s of ours it is set aside (`viewOf`). Say so by the box. B34P 4.
- The scope's cursors, XY and FFT are on its screen in 3D alone, as its docs say; the panel offers them and shows nothing. B34P 3; with TB-21.
- Two channels, each on its own scale, drawn exactly over one another. Proposed: ch1 in the upper half, ch2 in the lower. E32Q 2, A35Q 4.
- At the default sizes a laser's beam (2 mm) overfills the default detector: 64.6% of it is read. Right, and unsaid. Proposed: "35% of the beam misses the chip". B32P 2, B33S 1.
- In Live a dark photodiode goes between "0 mW on it" and "Its light is below the power floor" several times a second. D31S 5.
- A frequency takes bare hertz: "50 MHz" is refused. Proposed: take k, M and G. A34P 1.
- Light at gigahertz is seen going along the beam in the diffracted field alone; in Gaussian beams nothing says so. A34P 5 and 6.
- The modulated cavity's beam is thick and white unlocked, thin and pink locked, though 8.7% goes through locked and 6.6% unlocked (right: 297 kHz off a line of 1.055 MHz). On the visit's screens; cause not looked for. F33S 6.
- No piezo in the parts or the search: it is a setting of the mirror's kind. B32P 3. A lens is put at the middle of the view, not where the next click is. C32P 2. The integral gain's form (P + I/s) is not on the page. E32Q 4.

## TB-44: noted, and not faults
- Status: not a fault.
- Lines 2 Hz apart with a resolution bandwidth of 1 kHz (A33P 8): the analyser draws each tone as a line over the noise in that bandwidth, and its help says so.
- The scope's peak to peak 0.4 mV over the light's (B31Q 4): it counts two standard deviations of noise either side, as its docs say.
- The least and most of the light not in the photodiode's Readout (B31Q 1): they are on its Photodetector tab, "Swings".
- The setpoint in volts (E31P 6): as on a real servo.
- The panel over the bench's right side and the views folded into a menu (A33P 1): the layout of a narrow window.
- Every typed value in the visits' timings "changing" for 4.9 s: that is the box's caret blinking.
- Not timed fairly: 3D opening for the first time (8 s in two visits, 2 s after). It is drawn without a graphics chip here, so it wants a real computer.
- Other waits of D34P, by script: opening 1.7 s, the modulator off the beam 3.0 s (TB-2's 803 traces), back on 0.9 s, to the field 2.7 to 4.1 s; no task over 0.1 s, so the page could be used throughout.
