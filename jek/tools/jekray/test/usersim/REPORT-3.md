# The third campaign's report: time on the bench

62 visits here and 6 on the owner's laptop, all with a mouse, a keyboard and the screen, on JEKray at `c0ddb16b`. 79 faults and remarks are in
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
| Benches of many drives were slow (56), and slower the longer they played (79) | See the speeds |
| Readings half done, or of another moment, given as the answer (5, 7, 9, 58, 59, 71) | They say what they are |

## For the owner to decide
Each has the answer proposed. The owner said yes to all of it on 28 Dec 2026.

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
12. **Words** (19, 42, 54, 66, 75): "amplitude" for tones, not "swing"; "No beam reaches it" for a dark photodiode; a note on what a quick drive does at a servo, and one on why the nanorod example's sweep waits over a minute before it plays. *Yes to all.*
13. **Numbers** (43, 66): take "50 MHz" and "20k" typed; Alt with Up or Down steps a value; a servo waits for a pause in the typing. *Yes.*
14. **Layout** (21, 22, 23, 54): the scale bar clear of the time view, a scope's trace at the top of its panel, larger port names, two channels not over one another, XY drawn in the panel. *Yes.*
15. **A cavity mirror's sweep** (72) begins at 20 mm, some 37 000 resonances. Begin at a few linewidths. *Yes.*
16. **The diffraction map's scale** (60). One for the whole cycle, as 3D now has. *Yes.*
17. **Fewer steps offered** when a sweep will take over a minute (72). *Not now: it says how long.*
18. **The lock solved about twice as fast again** (some 28 s to 14 s on the example). *A piece of work of its own, later.*

### What came of them

1 to 16 are built (28 Dec 2026; the release notes have each). What two rounds of checking left, known and said in the docs:

- With a servo's loop on the bench a drive's own Pause pauses them all: the loop is one run through time for all its drives.
- A signal cut off at a limit is worked out for up to five frequencies without a common period; several drives on the same light, for two.
- 1 GHz and 1 GHz + 1 Hz are added as one frequency, and the sum says so. A clipped square, sawtooth or pulse has softened edges on the scope.
- Plain digits act as they are typed, so "300" stands as 300 V until its unit is typed.
- A sweep on a bench with a servo waits at each step for its loop, about two steps a second the first time round.

## Kept as it is
- A sweep in Slow motion goes at the followed drive's rate, so beside a very quick drive it nearly stands still.
- A loop that oscillates too quickly to be followed is refused, with a note.
- A free-space modulator's own drive has the opposite sign to a voltage on its input; the docs say so.
- After a fault in background work the page does the work itself until it is reloaded.

## Example benches whose figures move
Only driven ones: `pdh-lock` (its photodiode 0.2057 to 0.2059 mW; the servo's output -16.3 to -11.6 mV, as the loop is now solved exactly), `lockin-absorption`
(peak to peak), `mixed-drives`, and `mm-wave-heterodyne`, whose horn is now labelled with the 4 dBm it sends and not the 0 dBm of its setting.

## Speeds
The owner's laptop (a ThinkPad T14), pictures a second (60 is the most a screen shows), before and with the fixes:

| Bench | Dragging a part | Zooming | Playing its sweeps |
|---|---|---|---|
| 24 driven parts, Steady state | 8 to **21** | 17 to **54** | 5 to **25** |
| 24 driven parts, Live | 3 to **12** | 3 to **29** | 10 to **54** |
| Five drives of mixed speeds, Live | 27 to **47** | 31 to **59** | 14 to **53** |
| Whole experiment | 29 to **54** | 57 to 61 | 32 to 28 |
| Power lock, Slow motion, slowed 3 times | 13 to **26** | 8 to **62** | 11 to **60** |
| 24 driven parts, Live, slowed 3 times | 1 to **4** | 1 to **10** | 5 to **17** |

- Opening a photodiode's panel on the 24-part bench stopped the page for 0.22 to 0.59 s, and now for 0.12 s.
- Left playing for ten minutes the 24-part bench went from 5 pictures a second to 3. On the fixed version it still slowed, from 29 to 19, as each
  moment's light was kept for ever. That is mended since (TB-79): here its speed and its memory are level. The laptop has not timed that last fix.
- Dragging in the diffracted field on the 24-part bench has not changed (15 to 16).
- The Pound-Drever-Hall example has no figure before, as it killed the tab. Now it is dragged at 50, and is solved 43 s after it is opened.

## Left
- 3D takes 0.2 to 0.5 s to open, as before. The time is in the graphics card's process and needs tracing on a real computer.
- On a computer three times slower, a drag on the 24-part bench is at 4 pictures a second in Live, under the target of 20.
