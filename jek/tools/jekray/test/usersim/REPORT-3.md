# The third campaign's report: time on the bench

62 visits here and 6 on the owner's laptop, all with a mouse, a keyboard and the screen, on JEKray at `c0ddb16b`. 78 faults and remarks are in
`TIME-BUGS.md`, each with its bench file, light model, time view and steps. Every fix has a test that fails without it.

## What was mended, the worst first
| Fault | Now |
|---|---|
| The Pound-Drever-Hall example in Gaussian beams or Rays killed the tab (45) | It says that the loop is solved only in the diffracted field |
| A right click that failed shut every panel until a reload (47) | Mended |
| Servos with a high gain, or a slow drive beside them, gave the wrong light (2, 3) | Each step is solved until light and drives agree |
| A servo did not take out a modulator's own drive (57) | It does, by 1/(1 + L) |
| A third modulator in a beam did nothing (48); two colours on one photodiode read wrong (49) | Mended |
| "Locked" with no error signal at all (74) | "Not locked: no error signal" |
| Sweeping the lock's cavity mirror took over ten minutes and could crash the tab (72) | Under three minutes, half the memory, says how long is left |
| Opening a panel solved the whole lock again (70) | Nothing is solved again |
| Benches of many drives were slow (56) | See the speeds |
| Readings half done, or of another moment, given as the answer (5, 7, 9, 58, 59, 71) | They say what they are |

## For the owner to decide
Each has the answer proposed.

1. **The beam hardly changes in Live** (17, 13 visits, the most common remark). Draw a driven beam against its own brightest moment. *Yes.*
2. **A lock does not say that it holds** (20). One line at the top of the servo's panel: "Holding", "Not holding: at the end of its range" or "Oscillating", with "Watch it lock" beside it. *Yes.*
3. **Mean, now or paused** (10). One of the three words in every reading's heading, screens too. *Yes.*
4. **Play and Pause** (41). One Play for everything that moves, each row pausing its own, and Slow motion where nothing is slow enough for Live. *Yes.*
5. **Slow motion's words and rate** (18). "4 x slower: 1 s here is 250 ms on the bench", and a choice of 2, 4 or 8 s a cycle. *Yes.*
6. **A new modulator's own 20 MHz drive goes on under a signal wired to it** (16). Its panel says so, with a button to turn it off. *Yes.*
7. **The Pound-Drever-Hall example's two frequencies** (76): the modulator's and the oscillator's are set apart, and changing one loses the lock. Wire one oscillator to both. *Yes.*
8. **The receiver behind an upconverter** (13) reads 3 dB apart from the analyser. Follow the power that the docs give. *Yes.*
9. **The scope's 100 MHz limit** (30) is on its label and not on its signals. Put it on them. *Yes: a real one has it.*
10. **Drives that cannot be followed together** (38). Name them and say what to change. *Yes.*
11. **A signal cut off by an amplifier, of two frequencies with no period in common**, is refused. Work it out as the others are. *Yes.*
12. **Words** (19, 42, 54, 66, 75): "amplitude" for tones, not "swing"; "No beam reaches it" for a dark photodiode; a note on what a quick drive does at a servo. *Yes to all.*
13. **Numbers** (43, 66): take "50 MHz" and "20k" typed; Alt with Up or Down steps a value; a servo waits for a pause in the typing. *Yes.*
14. **Layout** (21, 22, 23, 54): the scale bar clear of the time view, a scope's trace at the top of its panel, larger port names, two channels not over one another, XY drawn in the panel. *Yes.*
15. **A cavity mirror's sweep** (72) begins at 20 mm, some 37 000 resonances. Begin at a few linewidths. *Yes.*
16. **The diffraction map's scale** (60). One for the whole cycle, as 3D now has. *Yes.*
17. **Fewer steps offered** when a sweep will take over a minute (72). *Not now: it says how long.*
18. **The lock solved about twice as fast again** (some 28 s to 14 s on the example). *A piece of work of its own, later.*

## Kept as it is
- A sweep in Slow motion goes at the followed drive's rate, so beside a very quick drive it nearly stands still.
- A loop that oscillates too quickly to be followed is refused, with a note.
- A free-space modulator's own drive has the opposite sign to a voltage on its input; the docs say so.
- After a fault in background work the page does the work itself until it is reloaded.

## Example benches whose figures move
Only driven ones: `pdh-lock` (its photodiode 0.2057 to 0.2059 mW; the servo's output -16.3 to -11.6 mV, as the loop is now solved exactly), `lockin-absorption`
(peak to peak), `mixed-drives`, and `mm-wave-heterodyne`, whose horn is now labelled with the 4 dBm it sends and not the 0 dBm of its setting.

## Speeds
To come: the laptop times the fixed version last (`laptop3f.sh`).

## Left
- 3D takes 0.3 to 0.5 s to open. The time is in the graphics card's process and needs tracing on a real computer.
- On a computer three times slower, a drag on the 24-part bench stays under the target of 20 pictures a second.
