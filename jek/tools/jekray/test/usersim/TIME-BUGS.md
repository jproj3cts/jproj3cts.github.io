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
- Again: D34S 2 and 3, E33P 3.
- Again, third round: H32P 3, H32Q 4, 6 and 9. It is also what makes a servo slow to retype (`power-lock`): 0.7 s after Return at a gain of 1, 2.1 to 4.3 s at 2.

## TB-3: the ripple a slow disturbance leaves on a locked light is wrong
- Status: confirmed, plain fault. Severity: high. E31P 2 and 5, C31Q 9 and 11.
- Bench: `power-lock`; Steady state (Slow motion following the lock is right).
- What happens: the photodiode swings 0.3997 to 0.4003 mW, 197 µV at 0.5 Hz.
- Expected: 420 µV at 0.5 Hz (the output's 267.6 mV x 2π x 0.5 / 2000), 0.39953 to 0.40048 mW; the loop's equations stepped by themselves give the same.
- It follows a solver setting and not the loop: "Loop solved for" 25, 50 and 100 ms gives 1539, 197 and 14 µV, where the lag does not depend on it. It jumps with the generator: 2.4 Hz, 197 µV (2017 expected); 2.6 Hz, 2170 µV (2185 expected).
- `mixed-drives` the same: 0.7734 µW at 0.5 Hz where 211.6 mV of output wants 0.332 µW; Follow on the servo lock shows the right lag, 0.34 µW.
- Cause: `engines/loop.js` `timeRun`, the branch for a cycle over 8 times the run (`LOCK_HOLDS`): the loop is held at 32 moments, the drive hurried to each in half a hold, and the last fifth averaged. The true lag is lost, and what is left is the hurry's own transient. New.
- Again: C31P 4 and 11.

## TB-4: the servo's "Error at the end" is not what its caption and the docs say
- Status: confirmed, plain fault (a label that is untrue). Severity: medium. E31P 7.
- Bench: `power-lock`; any view. Steps: the servo's Readout.
- What happens: 2.951 µV, under "means over the run's last tenth". The mean over that tenth is 427 µV. The output, -158.5 mV, is not of the last tenth either.
- Cause: with another slow drive on the bench, `timeRun` replaces both by their means over that drive's cycle; the caption (`engines/elec.js` `elecReadout`) and `docs/jekray/electronics/servo.md` do not say so. The error's mean over a cycle is nothing for any integrator, so it tells the reader little: give its swing as well. New.
- Again: E31S 2 and 4.
- Again, third round: H32Q 1 and 5, E34Q 3.

## TB-5: while a loop is worked out, the photodiode gives a wrong power as "the servo's loop closed"
- Status: confirmed, plain fault. Severity: high. D34P 1, C31Q 5 and 6.
- Bench and steps, 1: `power-lock`, Steady state: select the photodiode, drag it 15 mm along the beam. It gives 0.4208 mW, "the servo's loop closed", for 2.3 s, then 0.4 mW.
- 2: `mixed-drives`, Steady state: play the sweep of the filter (0.1 Hz). The photodiode runs through 0.0787 to 0.101 mW for as long as it was watched (16 s), each as "the servo's loop closed". The lock holds 0.1 mW: a 50 Hz loop against a 0.1 Hz sweep.
- Expected: the last answer kept, or "being worked out"; never the new bench with the old servo.
- Cause: with no answer yet for the bench as it stands, the servo's drives are left where the last answer had them (`engines/loop.js` `seedsOf`, `old`) and the light is read with them; the heading (`ui/optimise.js:240`) says "being worked out" only where there is no earlier answer (`loop.pending && !loop.old`).
- Again: C31P 6, D34S 1 and 2.
- Again, third round: H32P 4, H32Q 7.

## TB-6: opening the laser's panel can cost the page its worker, and everything after is worked out on the page
- Status: confirmed, plain fault. Severity: high (speed). D34P 4, B32P 5, and the page's own log in both. New.
- Bench: `power-lock`, Steady state.
- Steps: select the laser; drag the photodiode a little; change to Diffracted field. Without the first step nothing goes wrong.
- What happens: the worker's field is thrown away five times running, then the page logs "its trace keeps differing from the page's; working on the page instead" and never uses that worker again. In D34P Play then answered nothing for 13.4 s, and for 17.6 s when the visit was replayed; on a fresh page it moves 0.09 to 0.18 s after the press. (In the short route above Play's longest stop was 0.8 s, against 0.24 s.) B32P saw the progress line start over again and again for 40 s.
- Cause: the laser's panel fills in a default (`ui/elec.js:526`, `el.fmk = 1`), so the page's laser has `sweeps` before `fmk` and the worker's copy the other way round. The key of light seen at its mean begins with the bench written out (`steadySig`, `all.mean` in `popKeyOf`, `engines/beam-tree.js:94`), which, unlike the rest of the key, is not put in one order (`keySorted`). The two keys, printed side by side, differ in that alone.
- Then `fwMismatch` (`page/workers.js`) gives up for good after five, and `canHere()` in `engines/loop.js` solves each step's loop on the page.
- B32P's bench has no servo; its keys were not printed, so the same cause there is likely, not shown.
- Again: D34S 4, 6 and 7, F33P and B32Q (the page's log in all three; D34S was then held up 16.7 and 5.0 s). B32Q has no servo either: its steady diffracted field took over a minute, the progress falling back each time.

## TB-7: the scope's "now" dots stand at different times for one instant
- Status: confirmed, plain fault. Severity: medium. A33P 5.
- Bench: `modulated-beam`, the scope's Mode on Normal; Slow motion or Live, playing or paused.
- What happens: the dot on Ch1 (2 Hz) and on Ch2 (1 Hz) are 0.5 s apart half the time, which reads as a delay between drive and light.
- Expected: both at one time on the axis.
- Cause: `ui/instruments.js` `scope`: each channel's dot is put at the moment modulo that channel's own period (`f0` from `chans[i]`). It wants one period for all the channels. New.
- Again: B31P 7.

## TB-8: the scope says "in steady state" in every view
- Status: confirmed, plain fault (a label that is untrue). Severity: low. A33P 4, B31Q 5, E31P 4, B33S 3, A35Q 4, B34P 2, C31Q 7.
- Bench: any with a scope; Live, Slow motion, and the lock followed.
- What happens: under a trace marked "last 3 s (rolling)" or "time in the servo's lock": "What reaches its inputs, in steady state."
- Cause: `engines/elec.js:2851`, one fixed sentence (the spectrum analyser's too), from before there were views. The figures are the settled waveform's: say that.
- Again: C33P, C34S 4, B31P 4, A34Q 3, B33Q 2, A35P 7, C32S 2.
- Again, third round: B34S 6, C34Q 8, D33Q 2.

## TB-9: in Live an average is given as if it were the moment's reading
- Status: confirmed, plain fault. Severity: medium. A33P 9, B33S 7 (a chopper at 500 Hz, whose panel also says "Its blade: live").
- Bench: `modulated-beam`, the generator at 1000 Hz; Live.
- What happens: "0.8213 mW on it" standing still. Steady state says "0.8213 mW on it, mean" for the same figure. Slow motion does it for any drive too quick for it.
- Cause: `engines/elec.js` `momentReading`/`shownReading`: what is too quick is left at its mean and the reading marked only `now`; the heading and Readout write "mean" from `steady` alone.
- Again: A33S 8, A34Q 3, B33Q 5, A35P 4.
- Again, third round: C34Q 5.

## TB-10: which kind of reading it is, is said in few places
- Status: for the owner. Severity: medium. A31S 3, A32Q 5, A33P (account).
- A screen in Steady state gives RMS spot 3.1348 mm and "48 beams arriving" for a beam steered by 3°, with no word that it is over a cycle. A photodiode paused gives "0.6293 mW on it", as if settled.
- Proposed: one word in every heading: "mean", "now", or "now, paused"; on screens too.
- Again: A31P 4, A32S 2 and 4, C31P 10.

## TB-11: the photodiode lists tones that are not there
- Status: confirmed, plain fault. Severity: low. A33P 7, B31Q 2, A32Q 3, C32P 1.
- Bench: `modulated-beam`; any view. Steps: the photodiode, Signal, Readout.
- What happens: 10 Hz 0.9141 nW, 12 Hz 0.671 nW and "41 more"; 8 Hz is not listed. By Bessel functions 8 Hz is 0.577 nW, 10 Hz 0.003 nW, the rest nothing. 2, 4 and 6 Hz are right.
- Cause: the light against the drive is a spline good to about 1e-5 (`engines/elec.js` `DRIVE_TOL`, `driveTable`); its error is a millionth of the light and is listed to four figures. Leave out tones under what the table is good to. The same before.
- Again: A33S 2 and 7, A32S 5, B31P 1.
- Again, third round: B36P 8 (rounding listed as tones of a few nV).

## TB-12: a fast drive loses its weaker harmonics
- Status: confirmed, plain fault. Severity: medium. Found while checking TB-11; then A34P 2 (50 MHz, 2.039 mV for 2.68).
- Bench: `modulated-beam` with the photodiode's bandwidth at 1e12 Hz; Steady state.
- What happens: the tone at four times the drive is 5998 nW up to 200 kHz and 4559 nW from 1 MHz; the one at six times (80.8 nW) is gone.
- Expected: 5998 and 80.8 nW at any speed on a bench 200 mm long. Before: so, at 50 MHz too.
- Cause: from about 240 kHz the drive is written as sidebands, and `engines/trace.js:2529` drops one weaker in amplitude than the power floor (0.1%). The fourth-order sideband has 0.0004 of the amplitude but beats with the whole carrier. With the floor at 0.01%: 5997.5 and 76.0 nW.
- Again: B35S 2, B36Q 4 and 5, A34Q 4 (50 MHz: least 0.6535 mW for 0.6545). It also makes tones that are not there: in B36Q's interferometer with equal arms the photodiode gives 1.205 µW at 80 MHz, 27 dB over the analyser's floor, where there should be nothing; with the power floor a hundredth of its value, 0.0002 µW. Before: no such tone. That makes this one weightier than "medium".
- Again, third round: H31S 9 and 14: 0.2053 to 0.7951 mW where 0.2061 to 0.7939 is possible. In Node at 1 MHz the third harmonic is 3.797 µW for 5.043, with tones at 2 and 4 MHz that are not there; before, right.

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
- Again: C31P 1 and 2, E33P 1.
- Again, third round: H32P 7, E34Q 2.

## TB-16: a modulator's own 20 MHz drive goes on beside the signal wired to it
- Status: for the owner. Severity: medium. A32Q 1.
- Bench: laser, a new electro-optic modulator set to Amplitude, a photodiode, a generator of 1 V at 1 Hz on mod; Steady state.
- What happens: 0.2179 mW at 1 Hz, where the generator alone gives 0.2989: the modulator's default depth of 1.08 rad at 20 MHz takes 27% (J0(1.08) = 0.73). The arithmetic is right; nothing says that both act. The same before.
- Proposed: wiring mod sets an untouched depth to 0, or the panel says "Its own drive, 20 MHz, acts too".
- Again: A32S 1, B36Q 3, E34P 3 (56.01 mV for 37.5).
- Again, third round: B35P 1, C33Q 8, B36P 3 and 4 (a fibre modulator's own 1 GHz, whose tones hide the 20 MHz one behind "115 more").

## TB-17: the beam hardly changes in Live
- Status: for the owner. Severity: medium. A33P 2, E31P 3, A32Q 4, D31S 1, A34P 3.
- Bench: `modulated-beam` and `power-lock` unlocked; Live.
- What happens: the light changes by 1.5 to 4 times and the beam's shade so little that five visitors saw nothing move. It is drawn by power on a scale of four decades (`ui/render.js` `powerFade`, `beamFill`): 0.65 of the light keeps 0.78 of an already faint fill, and more of its edges.
- Proposed: while a drive plays, draw a beam it changes on a linear scale against its own most.
- Again: A33S 4, D32Q 1, D33P 1, E31S 3, A32S 3, C34S, A34Q 1, D31P 1, C32S. See also TB-51.
- Again, third round: H31S 3, D32S 1, D33Q 2.

## TB-18: how slow Slow motion is, and which moment is on show
- Status: for the owner. Severity: low. A33P 3, A31S 4, A32Q 6, B31Q 6.
- "1 s = 250 ms" was read as a false equation by three visitors. Paused, no time is given. In the diffracted field the light goes in 24 steps a cycle (in the docs, not on the page).
- Proposed: "4 x slower: 1 s here is 250 ms on the bench"; paused, "at 0.62 s"; in the field, "24 steps a cycle" in the tip.
- Again: A33S 5, B31P 3 and 5.
- Again, third round: H33P 4, 6 and 7 (the 24 steps taken for slowness; at 5 Hz some are left out and it looks like a flicker of 1 Hz, unsaid).

## TB-19: "swing" means an amplitude in one place and least to most in another
- Status: for the owner. Severity: low. B31Q 1, A32Q 2, A33P 7, A35Q 8.
- The photodiode's tones give "0.1727 mW swing" for the amplitude (0.345 mW peak to peak); its other tab says "Swings 0.6545 mW to 1 mW". The generator's Amplitude does not say peak.
- Proposed: "amplitude" for the tones; "Amplitude (peak)" on the generator.
- Again: A33S 6, B35S 3, A32S 2, F31Q 5, B31P 1.

## TB-20: a power lock never says that it is locked
- Status: for the owner. Severity: medium. E31P 1, E32Q 3, E33Q 1, F33S 1, 3 and 4, A35Q 6.
- Bench: `power-lock`. The servo's panel has "Loop: Solved in time", far down; the Lock row is only for a loop through a cavity (`lockRows`). Watching the lock is behind Slow motion, then Follow.
- A loop oscillating 100 mV either way (`power-lock-ringing`) reads "0.5 mW on it, mean, the servo's loop closed". With Loop on Open the cavity's Lock row goes away and "Loop: Solved in time" stays.
- Proposed: a line at the top of the panel for any loop: "Holding: error 0.4 mV", "Not holding: at the end of its range", "Oscillating"; and "Watch it lock" beside it. TB-2 first.
- Again: E31S 1, E32P 1, E33P 2 and 4 (the output at 1000 mV of a 1 V limit, unsaid), F33P 5.
- Again, third round: H32P 6, H32Q 8: Slow motion follows the 0.5 Hz generator first even with the servo selected.

## TB-21: the scope's XY and Roll
- Status: for the owner. Severity: low. A33P 6 and 10.
- `modulated-beam`: Display on XY leaves the panel's graph against time; only the full-size instrument's own screen in 3D shows it (`ui/view3d.js`). Mode on Roll scrolls on in Steady state, beside a photodiode's mean.
- Proposed: draw XY in the panel; let Roll stand still in Steady state.
- Again: A33S 10.

## TB-22: things drawn over one another
- Status: for the owner. Severity: low. A31S 1 and 2, A35Q 7.
- A steering mirror's "tip" and "turn" overlap at any zoom: `engines/elec.js` `elecExtra` puts the two terminals 18 px apart at most along the mirror, 13 px in height at 45°. A 60 mm generator lands on a small bench's parts.
- At 1366 x 768 "1 s = 500 ms, Follow" is drawn over the scale bar (`power-lock`, Slow motion).
- Proposed: the names on opposite sides; the scale bar kept clear of the switch; a new instrument put where there is room.
- Again: A31P 3, C31P 9, B31P 5, A35P 6.
- Again, third round: H31P 4, H31S 7, H32P 6, H32Q 8, H33P 9, C33Q 8 (all the time scale over the scale bar), B34S 1. With two panels open at 1366 px the time and light switches stack up over the Map button (H33S 4).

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
- Again: F33P 1, 2, 3 and 6, A35P 10. With the loop opened it takes as long: 76 s, for an output that is its fixed offset.

## TB-26: a sweep does not slow down in Slow motion
- Status: confirmed, plain fault. Severity: medium. C32P 6.
- Bench: `modulated-beam` with a sweep of 0.3 Hz; Slow motion, both playing.
- What happens: over the switch "1 s = 250 ms", yet the sweep goes round in 3.3 s in Live and in Slow motion alike. The 1 Hz drive then looks slower than the 0.3 Hz sweep.
- Expected: one clock, as the Sweeps panel says ("on the same clock").
- Cause: `CLOCK.rate` slows the drives' time; the sweeps' steps go by real time (`ui/sweeps.js`).
- Again: C32S 6.

## TB-27: with a sweep and a drive both playing in Live, the scope shows averages as flat lines
- Status: confirmed by hand on the page, plain fault. Severity: medium. C32P 3, C32S 2.
- Bench: `modulated-beam`, a sweep and the 1 Hz generator; Live.
- What happens: ch1 0.75 V and ch2 0 V, both flat, while the photodiode beside it runs from 0.60 to 0.92 mW.
- Cause: `ui/instruments.js` `scope` goes over to `sweepRoll` whenever a sweep plays outside Slow motion; that records each signal's DC and its tones' sizes, for drives too quick to see. A drive slow enough to be seen wants its waveform. The lines for the tones' sizes also lose their names when the legend is full.
- By hand (a 0.3 Hz sweep of the photodiode, Play all, Live): ch1 a flat line at about 0.82 V and ch2 at 0 V, with unnamed dashed lines, while the photodiode's heading runs from 0.655 to 0.9995 mW.

## TB-28: the scope stops rolling when its first channel has nothing slow in it
- Status: confirmed by hand on the page, plain fault. Severity: medium. D31S 3 and 4, D31P 4 and 5.
- Bench: `modulated-beam`; Live. Steps: move the photodiode off the beam; or set the generator to 3 Hz.
- What happens: the trace stands still with a dot moving on it, though ch2 is a 1 or 3 Hz sine. The band of noise that then fills ch1 has no name.
- Cause: `viewOf` is given the first connected channel alone (`first.S`). A dark photodiode has no tones; at 3 Hz the light is at 6 Hz, over the 5 Hz that is rolled. Look at both channels.
- By hand, dots of the graph changed each 0.33 s: about 7500 at 1 Hz (it rolls); 34 to 70 at 3 Hz and about 100 with the photodiode off the beam (the moving dot alone).
- Again, third round: H33S 5.

## TB-29: the photodiode's trace is missing from the scope for drives over about 300 MHz
- Status: confirmed, plain fault. Severity: medium. A34P 7.
- Bench: `modulated-beam`, the generator at 2 GHz; Slow motion.
- What happens: ch1 has no trace and no scale; ch2 is drawn. Nothing says why.
- Cause: `ui/instruments.js` `trace` takes the noise from 1/span to the scope's 100 MHz. For a span under 10 ns the first is above the second, `elecNoiseRms` takes the root of a negative number, and the scale is not a number. At 200 MHz the noise is 75 µV, at 330 MHz NaN.
- Again: A34Q 7.

## TB-30: the scope's bandwidth is on its label and in its noise, and not on its signals
- Status: for the owner. Severity: medium. A34P 4.
- "Bandwidth limit: Off (100 MHz)", yet a 2 GHz, 2 V sine is drawn at 2 V. `engines/elec.js:1634` puts a pole on the signal only for the 20 MHz setting; the docs give 100 MHz for the noise alone.
- Proposed: one pole at 100 MHz on the signals too, as the real part has, or a bandwidth the user sets. (2 GHz would then be drawn at 0.1 V.)

## TB-31: a square wave too quick to draw fills a band far past where it goes
- Status: confirmed, plain fault. Severity: medium. B33S 5. The same before.
- Bench: laser, chopper at 500 Hz, photodiode, scope with a span of 10 s.
- What happens: a line at 1.015 V in a band 3.8 V either way, -2.8 to 4.8 V, for a signal between 0 and 2.03 V.
- Cause: `trace` in `ui/instruments.js` adds up the sizes of all the harmonics too fast to draw. Use the least and the most of the waveform (`sigSpan`).
- Again, third round: C33Q 6: -0.8 to 0.8 V round a photodiode in the dark.

## TB-32: a square wave's edges ring past what the signal can reach
- Status: confirmed, plain fault. Severity: low. B33S 6, E32Q 2, A35Q 3, F31P 8.
- A chopped light of 0 to 2.031 V reads 2.079 V peak to peak on the scope (-0.024 to 2.055 V; the same before). A photodiode in the dark half of a 1 kHz cycle gives "-0.01165 µW"; `three-tones` gives "Swings -2.638 nW to 0.8831 mW".
- Cause: series cut off at the 99th harmonic (`trace` smooths them in part; `signalAt` in the moment's reading not at all). At the least, light is never shown below nothing.
- Again: C34S 6, F32Q 2, B33Q 3, E32P 2 (a clipped lock, 0.3966 to 0.6034 V for 0.4 to 0.6), A35P 5 (-0.2318 nW). In Node, down to -0.9 µW.
- Again, third round: B34S 3 and 5 (a steered beam, -1.066 µW), C34Q 4 and 7, F32P 2.

## TB-33: a fast drive is drawn smaller on the scope when the signal has many tones
- Status: confirmed, plain fault. Severity: medium. C31Q 12.
- Bench: `mixed-drives`; Slow motion following the 20 MHz drive.
- What happens: the trace goes from 72.2 to 126.6 mV; the tones it is made of add up to 69.2 to 129.5 mV, which the photodiode's heading gives.
- Cause: `trace` and the Roll in `ui/instruments.js` smooth any signal of 10 tones or more as if it were a square wave's cut-off series (Lanczos), which takes 10% off 20 MHz where the highest tone is 80 MHz. `sigSpan` first looks whether the series has died away; the scope does not.

## TB-34: the scope's Frequency is not that of the wave
- Status: confirmed by hand on the page, plain fault. Severity: medium. B32P 4, B32Q 4, B35S 6.
- Bench: an interferometer on a bright fringe, one mirror moved by 1 Hz; the light goes at 2 Hz.
- What happens: "Frequency, Ch1: 1 Hz" beside a trace of 2 Hz; the photodiode lists no 1 Hz tone among its strongest.
- Cause: `measure` takes the slowest tone however weak. The period, rise time, duty and phase go by it too. A bench scope counts crossings of the middle.
- By hand, B32P's interferometer: "Frequency, Ch1 1 Hz" where the 2 Hz tone is 0.4843 V and the 1 Hz one 7e-11 V. With tones of 1 and 1.7 kHz the peak to peak is taken over two periods of the slower: 2.869 V where the trace goes 3.04 V (B35S).
- Again, third round: B35P 3, C33Q 5.

## TB-35: "clips" said of an output that does not reach its limit
- Status: confirmed, plain fault. Severity: medium. F31P 5 and 7.
- Bench: `three-tones` with Generator C at 2000 Hz; Steady state.
- What happens: Photodiode 2's light goes no higher than 0.8831 mW, so 8.83 V of 10 V; its output is "not worked out: Its output clips". Photodiode (1 mW, 10.00001 V with its dark current) loses its whole reading for 10 µV.
- Cause: `sigPeakRange` (`engines/elec.js`), with no common period to follow, adds up all the tones' sizes; `sigSpan` knows the true range by the two clocks. Use the same for both.
- Again: F31Q 4, C33P 9 and 10: choppers of 1 Hz (or 20 Hz) and 1 kHz in one beam, "Its output clips" for at most 2 V of 3.3 V. The same before.

## TB-36: an output's "Swings" goes beyond the output's own limits
- Status: confirmed, plain fault. Severity: medium. F31P 10.
- Bench: `three-tones` with B and C at 1400 and 1700 Hz.
- What happens: Photodiode, "Swings -3.276 V to 18.88 V", under a note that it is held to -10 to 10 V. Expected 1 to 10 V.
- Cause: clipped, the signal has too many tones for `sigSpan`, which falls back on the sum of their sizes. `clipSig` had the waveform: keep its least and most.
- Again: F31Q 4. The light's Swings too, not only the output's: a chopper at 1 kHz and a modulator, -1.85 to 2.35 mW; two choppers, -5.1 to 5.6 mW, from a 1 mW laser (Node).

## TB-37: a reading the bench has refused is given all the same in Live
- Status: confirmed, plain fault. Severity: medium. F31P 2, 3 and 6.
- Bench: `three-tones` as opened; Live.
- What happens: Photodiode, "Optical power 0.8794 mW, Output 8.794 V", and in the same list "DC not worked out" and "Port in 0.7769 mW". In Steady state the Port in stays too, beside "neither is its output"; with C at 2000 Hz it is 0.7774 against a mean of 0.78 mW.
- Expected: refused in every view, or the figures named for what they are (the drives at their means; the moment).
- Again: F31Q 2 and 3.

## TB-38: the refusal does not say which drives, nor what to do
- Status: for the owner. Severity: medium. F31P 1.
- "Drives that change each other's light, not followed together", three times in different words, at the foot of the panel.
- Proposed, once, in the heading: "Not worked out: Generators A, B and C (1000, 1414.2 and 1732.05 Hz) share no period. Give two of them a common one (1400 and 1700 Hz), or turn one off."
- Again: F31Q 1.

## TB-39: figures left over after a change of frequency
- Status: confirmed, plain fault. Severity: medium. B33S 4, A34P 8.
- A chopper at 0.5 Hz in Live, changed to 500 Hz while it is shut: the Bench panel says "Beam segments 2, The light ends at Chopper" for as long as nothing else is changed (5 s here), with the beam drawn to the detector.
- A generator changed from 2 GHz to 50 MHz in Slow motion: its panel still says "1 s = 125 ps" 6 s on, and the switch "1 s = 5 ns".
- Cause: neither is written again when the clock's rate, or what is quick, changes: `driveButtons` in `ui/drives.js` and the Bench panel's rows wait for the next sync of the panel.
- B33Q 4. The cause given is wrong for the first part (the chopper): it is not a row left over but TB-50. The second part stands.
- Again, third round: C34Q 11.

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
- Again: A33S 9, C34S 3 and 7, C31P 3, 5 and 8, C32S 4, 5 and 6 (choosing Slow motion sets a paused generator going), A35P 3.
- Again, third round: H33S 9, D32S 5, C34Q 6 (All sweeps says "Nothing is swept yet" while the menu counts one playing).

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
- Again, two channels over one another: C34S 4. Bare hertz: A34Q 2, B35S 1. Beam overfilling the detector: B32Q 1, B33Q 1. Piezo: B32Q 2 and 3. Time span set aside: A34Q 5, B33Q 2. Light at gigahertz: A34Q 6. Progress running backwards ("19.97 ms of 20 ms", then 11.32): F33P 4. "-500 mV" at both ticks: E32P 3.
- Again, third round: progress past its end, H32P 4, H32Q 4; bare hertz, B36P 2, C33Q 2 (bare megahertz too); two channels over one another, C34Q 4; time span set aside, H33S 10; cursors in 3D alone, B34S 7. The analyser's Marker is the same: "On the highest peak" shows nothing in the panel (B35P 5, B36P 5).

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
- Again: 3D's first opening (D34S 5, D31P 3), the resolution bandwidth (A33S 7, B35S 5), the scope counting noise (B31P 4), the setpoint in volts (E31S 6).
- Again, third round: 3D's first opening, B37S 2.

## TB-45: the Pound-Drever-Hall example in Gaussian beams kills the browser's tab
- Status: confirmed by hand (7 times of 7 on changing to Gaussian beams, and once opened in them), plain fault. Severity: highest. A35P 11 and 12. New.
- Bench: `pdh-lock` (Examples). Steps: change from Diffracted field to Gaussian beams.
- What happens: "Computing the cavity's steady state", the page answers nothing, and its memory grows from 0.6 GB past 3 GB in 13 to 31 s; opened in Gaussian beams, 4.5 GB in 14 s. In the visit it reached 9.6 GB and the tab was killed. Reloading goes straight back into it, so the bench cannot be got out of that way.
- Expected: "the loop is not solved in Gaussian beams", as the servo's notes have it. Before: 0.43 GB, and no such stop.
- Cause: a loop that is refused has no `acts` (`engines/loop.js:597`, `fail`), and `loopSent` (`:506`) does `R.acts.map`, which throws; in Node it throws in Gaussian beams and in Rays alike (Rays not tried on the page). `fwProject` (`page/workers.js:107`) calls it for every job sent to a worker, so `fwRequest` is refused at once, and `cavityLater` (`ui/panel-cavity.js:53`) answers a refusal by asking again, for ever, without letting the page breathe.
- Two mends: `acts: []` for a refused loop; and `cavityLater` must not ask again at once after a failure.
- While that tab grew, the machine ran short of memory. F33P's crash (its tab, 1.5 GB, was killed in the same moment as A35P's second) and the 141 s stop in B33Q are put down to it, not to their benches. With its loop open, F33P's bench settled in 76 s under 1.1 GB when done again.

## TB-46: two choppers and a modulator before a photodiode stop the page's working out
- Status: confirmed, plain fault. Severity: high. C33P 1 to 8 (134 page errors). New.
- Bench: laser, choppers at 1 Hz and 1 kHz, an amplitude modulator with its own 30 MHz drive (depth 1.08 rad), photodiode; Steady state.
- What happens: "Maximum call stack size exceeded". The panel stays on "being worked out", and selecting another part leaves the photodiode's panel up.
- Expected: before gives 0.2314 V from 5106 tones, with no error. With one chopper, with the depth at 0, or with choppers at 20 and 1000 Hz, there is no error now.
- Cause: `engines/elec.js:2673` (`beatsOn`), `Math.max(P.dc, ...L.map(...))` over a list too long to be passed as arguments. Take the greatest in a loop.
- Again, third round: C33Q 9 to 12, held up 55 s at the worst, in all 7 minutes. Its bench (chopper 1 Hz, modulators on 1 kHz and 30 MHz generators with their own drives left on) takes 7 s to fail, keeps nothing and is asked again for each thing shown. That bench fails before too (5.7 s). On the fixer's branch it takes 9.9 s once, then 0.1 to 0.2 s a moment.

## TB-47: an error during a right click leaves every part without a panel until the page is reloaded
- Status: confirmed by replaying the visit, plain fault. Severity: medium. C33P 7 and 8.
- Steps: TB-46's bench, right click on a part. Then select any part, or delete the modulator, which ends the errors: no panel opens.
- Cause: `ui/actions.js:433` sets `panelWaits(true)`, and `setSelection` throws before the menu is shown; the wait ends only when a menu is closed (`ui/panel.js:777`). It wants a `finally`.

## TB-48: the third modulator in a beam does nothing, or stops the reading
- Status: confirmed in Node, plain fault. Severity: high. Found while checking C33P; it is what task C33 asks for.
- Bench: laser, three amplitude modulators, photodiode; Gaussian beams.
- 1, each on its own drive (1 Hz, 1 kHz, 30 MHz, 0.6 rad): the photodiode has no 30 MHz tone, and nothing says so. With the 30 MHz one first, its tone is there and the third's is missing. The same before.
- 2, each on a generator: "Its light is not worked out (a drive too quick for the light's way across the bench)". Before: 0.4628 V with the right tones. It works with the fast one first, or with two modulators. New.
- Cause: `engines/trace.js:1236`, `EOM_PASSES = 2` (used at 2523), meant for light that comes back through one modulator, counts every modulator the light has passed. Count by modulator.

## TB-49: with two colours on one photodiode, each colour's signal is wrong
- Status: confirmed in Node on the visit's bench, plain fault. Severity: high. B35S 9. The same before.
- Bench: 633 nm modulated at 1 kHz and 532 nm at 1.7 kHz, on one photodiode; Steady state.
- What happens: the 1 kHz tone is 897.0 mV with the red alone and 794.3 mV once the green is on; the green's is 836.1 mV.
- Expected: 897 and about 733 mV: each by its own wavelength's responsivity. The mean, 1.753 V, is right.
- Cause: `engines/elec.js:2686` (`detOutput`): one responsivity, the total current over the total power, for every tone.
- Again, third round: B35P 6.

## TB-50: a chopper too quick to be seen is taken as shut
- Status: confirmed by hand, plain fault. Severity: medium. C33P 11, B33Q 4, and TB-39's first part.
- Bench: laser, chopper at 1 kHz, 50% open, photodiode; Live, or Slow motion following something slower.
- What happens: "The light ends at" the chopper and 2 beam segments, beside a beam drawn through to the detector and 0.5 mW read on it.
- Expected: at its average, as the docs say, so the light goes on.
- Cause: the trace takes a blade as open where `driveLevel(d) > 0.5` (`engines/elec.js`); for a quick one the level is its mean, exactly 0.5 at 50%.

## TB-51: a laser whose own power is driven is drawn as bright at any power
- Status: confirmed by hand, plain fault. Severity: medium. C34S 5. It is part of what TB-17's visitors saw on driven lasers.
- Bench: `lockin-absorption`; Slow motion.
- What happens: the beam at the detector is the same 53 bright dots at 0.1447 mW and at 0.57 nW, then gone when the reading is just under zero, so that it flickers.
- Cause: a beam's brightness is its share of its laser's power at that moment (`T.srcMw`, `engines/trace.js:1810`; `powerTop` in `ui/render.js:1115`), which falls with it. Take the laser's most over its cycle.
- Again, third round: C34Q 7 and 10.

## TB-52: Undo brings back the last generator but not the time view
- Status: confirmed by hand, plain fault. Severity: low. D32Q 2 and 4.
- Steps: `modulated-beam` in Slow motion, delete the generator, Undo. The view is Steady state, unsaid.
- Cause: with no drives `keepAll` (`ui/drives.js`) empties the list of what plays, and `benchView` (`state/clock.js:26`) reads an empty list as Steady state. Keep the view by itself.
- Again, third round: D32S 2 and 4 (joining the wire again too), C34Q 9. A commoner way to it, done by hand: `modulated-beam` in Live, type 0.5 in the generator's Frequency. The 0 is taken as it is typed, no drive is left, and the bench is in Steady state from then on; "2" or ".5" goes on. That makes it medium.

## TB-53: going to another bench tab and back moves the bench sideways
- Status: confirmed by hand, plain fault. Severity: low. D33P 4.
- Steps: `modulated-beam`, select the scope so that its panel is open, open a new bench tab, come back. The bench stands 167 px further right (165 in the visit).
- Cause: not traced. The shift is half the panel's width, so the view's middle is likely kept for the narrow bench and used on the wide one.
- Again, third round: D33Q 6.

## TB-54: smaller things, second list
- Status: plain faults, severity low:
- An electrical wire's menu says "Delete fibre" (`ui/actions.js:908`; its panel says "Delete wire"). D32Q 3.
- A lens no light reaches gives its focal length "at 1064 nm" on a tab whose only laser is 633 nm: `partNm` (`engines/part-light.js:15`) takes the first source of any tab. D33P 2, on its screen.
- Play in a part's panel is squeezed to its word: `style.css:1455` sets its width free and `.rt-play` has no side padding. A31P 6, on its screen.
- Status: for the owner, severity low, with a proposal each:
- Modulator in Steady state: "Carrier 100.0% of the power" where the light's mean is 82%, as it is for the drive's mean voltage. Say "at its drive's mean". A33S 1.
- A modulator's own drive is not in Follow, and a laser driven by a servo is said to be driven by the generator alone. Name them. C33P 6, C31P 3.
- Examples: nothing marks those that play, and "oscilloscope" finds none. A mark on the card and wider search words. A bench with nothing driven has no Play and does not say why. A35P 1, 8 and 9, C34S 1 and 2.
- A scope's or analyser's trace is at the foot of some thirty rows, small, without values under the pointer. Put it first. A33S 3, E31S 5, B33Q 2, D31P 2, A35P 7, B35S 4, 7 and 8, B36Q 2.
- Opening a panel moves Play and folds the time views; a message coming and going moves the rows and buttons beneath it. Keep a line's room for it. A35P 2, A31P 2, C32S 1.
- With a sweep running slow, only the sweep says so, not the generator on the same clock. C32S 3.
- A new photodiode's 1 MHz bandwidth is in bare hertz beside a modulator's 20 MHz drive, which it cannot see. Warn. B36Q 1.
- A laser's power input is behind "External control" at the foot, its sockets "mod" and "fm"; the servo's Sign has its explanation far below. E34P 1 and 4.
- A reload keeps the bench and drops the motion and Undo, unsaid. D33P 3. A video of a driven bench can take no scope trace, and gave 50 of 120 frames announced. D33P 5. (Not done again.)
- What's new does not say that a photodiode behind a power-driven laser used to read full power. F32Q 1.
- Again, third round: "Delete fibre", D32S 3; 1064 nm, D33Q 4 and 5; own drives not in Follow, C33Q 7; the trace at the foot, B34S 4, C33Q 3, D33Q 2; panels and messages moving things, D33Q 1, H33P 5, H33S 7; examples, C34Q 1; the servo's Sign, E34Q 1; reload and video, D33Q 6 and 8; What's new, F32P 1.

## TB-55: not reproduced, or not faults
- Not reproduced: "Its light is being traced..." staying up for 10 s when the light model is changed while paused (B31P 6, three times in the visit). Two routes by script gave the reading within 1.5 s; replaying the visit was stopped for want of memory.
- Not tried: a sweep's Play doing nothing for 12 s, once (C31P 12); 10 s for each edit (E34P 2); the servo's "Laser, fm" row, -1.635 kHz for an output of -16.34 mV at 1 MHz/V (F33P 10; TB-4 may be why).
- Not a fault: an integral gain of 1000 shown dim (E32P 4): it is a new servo's value, and those are dimmed by design.
- Not a fault: every reading in B37P, checked by hand.

TB-56 to TB-66 were checked with up to three other programs running (load 3 to 7 on 4 cores), most in a headless browser at 1366 x 650 to 760. "x3" is the page's processor slowed three times.

## TB-56: on a bench of many driven beams, everything is slow: the whole bench is written out once for each piece of beam drawn
- Status: confirmed, plain fault. Severity: highest of the speed findings. H31P 1, 2, 6, 7 and 10, H31S 2, 4, 5, 6, 8, 11 and 12. New.
- Bench: `driven-24`, Gaussian beams; every time view, Steady state too.

| | Now | Now, x3 | Before | Mended by trial | Mended, x3 |
|---|---|---|---|---|---|
| Drag a laser, Steady state, frames a second | 14 | 4.6 | 60 | 49 | 12 |
| Zoom, Steady state | 26 | 9 | 59 | 60 | 26 |
| Drag, Live | 6 | not taken | no such view | 34 | 7 |
| Live, a photodiode open | 4.6 | 1.5 | no such view | 15 to 23 | 6 |
| Click on a part to its panel, Live | 0.5 s | 1.2 to 2.3 s | | 0.26 s | 0.6 to 0.85 s |
| Slow motion to Live or back | 0.7 s | 2.3 s | | | |

- Longest task: 0.14 s in a drag, 0.25 s in Live; x3, 0.34 and 0.68 s. The page is busy all the time at x3. It never says that a click was taken; the bar on show is TB-62's.
- Cause: `otherHalf` (`ui/render.js:1135`) asks `shownLight()` for each beam segment; that asks `steadyNow` (`engines/steady.js:122`), which writes the bench out as a key (`steadySig`, `traceKeyRest`) before it can say that it has the answer. 195 keys a picture were counted, for the bench and its map; 3.3 of 5 s in a profile of Live. It grows as the square of the bench. The 3D view, the pointer and the beam's menu ask in the same way.
- The trial (a scratch copy) asked once a picture: 2 to 4 keys. What is left in Live with a photodiode open is mostly its reading (`sigSpan`, TB-24) and the trace.
- Benches of a few beams are not touched: `modulated-beam`, `lockin-absorption` and `whole-experiment` play at 60 frames a second, x3 too.

## TB-57: a servo does not take out a modulator's own drive, and the light is wrong
- Status: confirmed in Node on the visit's bench, plain fault. Severity: high. E34Q 4, 5 and 6. The same fault before.
- Bench: laser of 2 mW, splitter, photodiode, servo (setpoint 0.299 V, integral gain 100 000 /s, output offset 0, "Loop solved for" 10 ms; unity gain 9.5 kHz) and an amplitude modulator driven from its own Drive and Depth (0.1 rad); Steady state.
- What happens, at 10 kHz: the photodiode swings 29.94 mV, "the servo's loop closed", as with no servo. At 1 kHz: two tones, both "1 kHz", 30.02 and 29.9 mV, which are the disturbance and the servo's answer never added up, so "Swings 0.2448 to 0.365 V" for a light that swings by 3 mV; the mean is 0.3005 V; and the servo says "Oscillates at 1 kHz" with a margin of 89°. With "Loop solved for" at 1 ms (offset -0.5 V): 31.2 mV and a mean of 0.312 V.
- Expected: 3.1 mV at 1 kHz and 21.7 mV at 10 kHz, by 1/|1+L|. The same disturbance from a generator wired to the modulator gives 3.136 and 21.82 mV, and a mean of 0.299 V.
- Cause: `engines/loop.js:640`: the loop's `others` are the drives that come by a wire, and choppers. A modulator's own tone is in none of them, so the run only finds an unnamed swing, takes it for the loop's own oscillation (at 1000.0033 Hz) and puts it on the output beside the modulator's 1000 Hz; at 10 kHz it puts nothing. Take a modulator's own drive as one of `others`.

## TB-58: in Live and Slow motion a reading still being worked out is given as the moment's
- Status: confirmed by hand, plain fault. Severity: medium. H31P 8 and 9, H31S 13.
- Bench: `driven-24`, Slow motion, Photodiode 2. Steps: laser 2 from 1 to 2 mW.
- What happens: "1 mW on it, 1 V out" standing still for 1.7 s (4 to 5 s in the visits, slowed), then it swings from 0.41 to 1.59 mW. One visitor took it for a wire that had not joined.
- Expected: "Its light is being worked out...", as Steady state says.
- Cause: `momentReading` (`engines/elec.js:1441`) turns "pending" into no answer, and the bench's own reading, with the drive at its mean, stands in for it.

## TB-59: in the diffracted field, a drive too quick to see gives a screen the wrong light in Live
- Status: confirmed by hand, plain fault. Severity: medium. H33P 8.
- Bench: `modulated-beam` with a lens and a screen that lets light by, the generator at 1000 Hz, Diffracted field; Live.
- What happens: the screen's heading gives 91.96% of the light. Its Diffraction tab gives 75.52%, as Steady state and Gaussian beams do.
- Expected: 75.5%: half of 1 + J0(0.4 pi), times the lens's 0.92.
- Cause: the figure is worked out and kept by the name `S|id|0|true`, and looked for as `S|id|0|true|T0`: `momentTag` (`engines/travel.js:148`) adds the moment in the field, but not while the steady light is worked out. Not found, the light at the drive's mean is read instead. New.

## TB-60: while the light plays, the diffraction map goes dim and bright by itself
- Status: confirmed by hand. The dimming is a plain fault; the scale is for the owner. Severity: medium. H33P 3, H33S 6.
- Bench: as TB-59 at 1 Hz, Live, the screen's Diffraction tab open.
- What happens: the map and its figures go to half brightness and back 35 times in 6 s, dim for two thirds of the time. Both visitors took it for the modulation. The modulation itself (60 to 92%) does not show, as each map is scaled to its own peak.
- Cause: a map behind the bench is dimmed (`.rt-behind`, `style.css:1532`), right after an edit; while a drive plays every step is a new bench. Leave it bright while something plays.
- Proposed: while a drive plays, one scale for the whole cycle.

## TB-61: "Absorbed in glass" is not the average in Steady state
- Status: confirmed by hand, plain fault. Severity: low. H33P 11, H33S 8.
- Bench: as TB-59, 1 Hz or 1000 Hz; Steady state, Gaussian beams and the field alike.
- What happens: 0.0422% of emitted, the most it reaches in Live (0.0276 to 0.0422%), while the screen gives the average, 75.52%.
- Expected: 0.0347%.
- Cause: the Bench panel's rows (`ui/readouts.js:196`) are of the trace with the drives at their means, not of the steady light. The modulator's "Carrier 100.0%" (TB-54) is the same.

## TB-62: "Computing the field" is up nearly all the time in Live, with no field to compute
- Status: confirmed by hand, plain fault (a label that is untrue). Severity: medium. H31P 5 and its account, H31S 6.
- Bench: `driven-24`, Gaussian beams, Live.
- What happens: the card comes and goes for as long as it plays, over the bench's lowest parts. As it is always there, it does not say whether a click was taken.
- Cause: `ui/sweeps.js:1552`: the job is the steady light of the quick drives at this moment (`steady`), which has no name in the list and falls to "the field". It is asked for afresh at each moment. Give it its name, and show no card for what playing asks for.
- Also: "Computing the light at each level of its drives: level 10" does not say of how many (H31P 8, B35P 2).

## TB-63: the last bench's servo loop goes on being solved after another bench is opened
- Status: confirmed by hand, plain fault. Severity: medium. C34Q 3. New.
- Steps: open `pdh-lock` in its own light (the diffracted field), and after 8 s `lockin-absorption`, which has no servo.
- What happens: "Computing the servo's loop: level 24 of its drives", then "the bench traced 16 times, 30 µs of 20 ms", for over 24 s (31 s with `modulated-beam`). The new bench's readings are right within 0.8 s, so nothing waits for it; a processor and its memory are kept busy, and the visitor did not know whether the readings were final.
- Cause: `loopSeeds` (`engines/loop.js:434`) returns at once for a bench with no loop, before the line (442) that drops one still at work.

## TB-64: a fibre or wire stays selected when a part is picked in the Bench list, and then cannot be opened
- Status: confirmed by hand, plain fault. Severity: medium. B36P 6, D32S 6. The same before.
- Steps: click a fibre on the bench, pick a part in the Bench list, click the fibre again.
- What happens: the fibre keeps its highlight and handles; clicking it, twice, leaves the part's panel up, so what is typed next goes elsewhere. After a click on the bare bench it opens.
- Cause: `selectEl` (`ui/tabs.js:43`) does not clear `selFibreId`, as `setSelection` does.

## TB-65: the spectrum analyser draws tones under its noise as lines hanging from it
- Status: confirmed on two visits' screens and in the source, plain fault. Severity: low. B35P 4, B36P 7.
- What happens: a solid block of lines below the floor from 20 to 150 kHz; four lines down to -200 dBV on a bench whose tone is 22 dB under the noise.
- Cause: `ui/instruments.js:416` draws each tone from the floor to its level, up or down. Leave out those under the floor.

## TB-66: smaller things, third list
- Status: plain faults, severity low:
- A modulator's "Lost" row is there only when something is lost (`ui/readouts.js:430`), so in Live Duplicate and Delete jump 25 px, 25 times in 4.5 s. H33P 9. The laser's line under Grid points goes between one line and two in the same way (`popNote`, `ui/heavy.js:480`; on its screen). H33S 3.
- A screen's Diffraction tab says "12 beams arrive here. They come from separate launches" of one laser: they are the moments of the drive's cycle (`ui/plots.js:458`). Found while checking TB-59.
- "modulator" typed in Add finds the AOM and the EOM and not the Chopper, which stands under Modulators. C33Q 1.
- Status: for the owner, severity low, with a proposal each:
- Duplicate leaves out the wires to parts that are not copied, and does not say so. Proposed: a message, "2 wires to Slow generator and Fast generator not copied", or a copy wired to the same generator. H31P 5, H31S 10.
- Each photodiode opens on its first tab, so comparing traces takes three clicks a part. Proposed: a part of the same kind opens on the tab last used. H31P 3.
- A number has no small arrows, and Up and Down go to the next row (by design). Proposed: Alt with Up or Down to step a value. H32P 1 and 2, H32Q 2 and 3.
- A value is taken as it is typed, so 300 is first solved as 3 and its curve seen for a moment. Proposed: a servo's settings wait for a pause in the typing. H32Q 10.
- How much of a disturbance the servo takes out is nowhere given. Proposed: 1/|1+L| as a curve beside the loop gain. E34Q 7.
- The chip's 2.4 x 2.8 mm does not say which is across. Proposed: "2.4 across, 2.8 up". B37S 1.
- The rail's pictures have no names and open a list where a part was looked for. H33P 1, H33S 2. A fibre laser's size (250 x 300 mm) is a surprise. B36P 1.

## TB-67: other times taken, not reproduced, and not faults
- Within the targets: `power-lock`, a gain or setpoint typed: the loop is solved 0.7 s after Return, three in a row 0.6 s, x3 0.8 s; no task over 0.06 s, x3 0.11 s, and the last value asked for is the one shown. Only a gain of 2 is slow (TB-2). H32P, H32Q.
- `modulated-beam` with a lens and a screen in the diffracted field, Live, the spot pinned: 59 frames a second; x3 16, short of the target of 20, with no task over 0.08 s. H33P, H33S.
- `driven-24` at rest after opening: 2.0 s, x3 3.4 s; before, 0.5 s; with TB-56 mended by trial 1.3 and 1.8 s. H31S 1 (4 to 5 s with a second visit running).
- Not reproduced: the light standing still for over a second after a new focal length (H33P 10). It went on, x3 too, but in Live and not in Slow motion.
- Not tried: the time line on the servo's plot standing still for 2 s after a change of gain (H32P 5); a field's progress going from 100% back to 83% (H33S 1).
- Not a fault: every reading in B37S; Save giving a new file each time, as a browser does (D33Q 3 and 7); no wire from the oscillator to the modulator in the Pound-Drever-Hall example, whose modulator has its own drive of the same frequency (C34Q 2); a pattern on a screen's face showing in 3D (H33P 2); the sockets' order on the scope (B34S 2).
