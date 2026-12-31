---
layout: docs
title: Concepts
permalink: /jek/docs/jekray/concepts/
redirect_from: /jek/docs/jekray2d/concepts/
description: Units, coordinates, angles, polarisation, sign conventions, launches and coherence in JEKray.
---

<p class="dx-lead">The ideas the rest of these pages build on: where things are, which way they face, how fields are written, and when light from two paths interferes.</p>

## Units

| Quantity | Unit |
|---|---|
| Lengths and positions on the bench | mm |
| Angles | degrees, anticlockwise from +x |
| Wavelength | nm, in vacuum |
| Optical power | mW (sources), dBm (fibre amplifiers) |
| Fibre length | m; fibre loss in dB/km |
| Frequencies | Hz in the electronics, MHz for modulators, GHz for RF parts |
| RF power | dBm |
| Pulse duration | fs; group delay dispersion in fs² |

## Coordinates and angles

The bench is the plane seen from above: x to the right, y up. Every element has a position (x, y) and an angle, and that angle sets its own frame. The element's local +x points along the angle, and local +y is 90° anticlockwise from it.

What the angle *means* depends on the element:

| Element | Its angle is |
|---|---|
| Source | the direction the light leaves in |
| Mirror, grating | the direction its working face points (its normal, towards the light) |
| Screen, photodetector, fibre tip | the direction its face points, towards the light arriving |
| Lens | the direction of its optical axis; light travelling that way meets surface 1 first |
| Plane elements (stop, waveplate, polariser, mask, filter, …) | their normal: 0 or 180 for a beam travelling along x |
| Isolator | its forward direction |

To fold a beam travelling in direction $$a$$ into direction $$b$$, a plane mirror faces $$(a + 180° + b)/2$$. For example, a beam travelling +x (0°) sent up to +y (90°) needs a mirror at 135°.

**A screen's own across axis.** A screen (or photodetector) reads positions across its face along its own local +y, 90° anticlockwise from the way it faces. One facing −x (angle 180°) has its +y pointing down the bench, so a ray 2 mm above the axis reads y = −2 on it. A script that wants bench positions reads `bx`, `by` from `J.hitsOn` beside `y`.

**Out of the plane.** A free-space part also has a height **z** above the breadboard (75 mm is the beam height), a **Tip** about its own across axis and a **Roll** about its own axis. In the plane they are 75 mm, 0 and 0, and the light is traced in three dimensions through whatever they are set to (see [Heights](/jek/docs/jekray/free-space/#heights)).

## Surfaces

Every surface is a curve in its element's frame, $$x = z_0 + \mathrm{sag}(y)$$, over $$\vert y\vert $$ up to its semi-aperture. The sag of a conic with aspheric terms is

$$
\mathrm{sag}(y) = \frac{c\,y^2}{1 + \sqrt{1 - (1+k)\,c^2 y^2}} + a_2 y^2 + \sum_{j \ge 1} A_j\, y^{2j+2} + \sum_{j \ge 1} \alpha_j\, \vert y\vert ^{j}
$$

with curvature $$c = 1/R$$ and conic constant $$k$$: 0 for a sphere, −1 for a paraboloid. The last sum holds odd terms. Its first term, a cone, is how an axicon is made.

## Polarisation

Light carries two complex amplitudes:

- **s**, perpendicular to the bench plane;
- **p**, in the plane, perpendicular to the ray.

Together they form a Jones vector $$(E_s, E_p)$$. A polarisation element is a 2 × 2 Jones matrix on that vector.

The p direction follows a *parity* convention. It is the in-plane normal to the ray, and it reverses at each reflection. A mirror then turns s and p over alike, and at normal incidence $$r_p = r_s$$, as it must when s and p cannot be told apart.

## Fields and phase

The ray tracer accumulates phase as $$e^{+ikL}$$ along each ray's optical path $$L = \sum n_i \ell_i$$. The field engine writes fields as $$e^{-ikz}$$, following Siegman. In that convention a Gaussian beam is

$$
E(r, z) \propto \exp\!\left(-\frac{i k r^2}{2 q(z)}\right), \qquad q(z) = z + i z_R, \qquad z_R = \frac{\pi w_0^2}{\lambda}.
$$

The two meet where the field engine takes in the tracer's Jones vectors, which enter conjugated.

## The light while a part moves

The light is never thinned or drawn coarser to keep up with a drag. A part stays under the mouse; where a bench takes longer than that to trace or its field longer to work out, the last light finished stays drawn, whole, and the next replaces it as it comes. Readings and plots that are of an earlier place are dimmed until they are of the present one.

The first cycle of a sweep on a bench slow to trace goes the same way: its steps are traced in the background, and until a step is in, the nearest one before it is shown, the part and its light together. The background work takes a second or so to start at the first Play; until then the page traces the steps itself as they come. Where the bench shows the diffracted field, the steps are traced before their fields, and the bar counts them.

Several parts put on the bench at once, copied say, are drawn at once and traced in the background too: the light there was stays until the new bench's own is in, and a bar says it is being computed. For the diffracted field the bar counts the beam segments worked out, then those drawn, of the ones there are to do (*beam segment 12 of 140*); for a sweep it counts the first step's in the same way until that step is in.

## The 2D field on the graphics card

A source whose field is worked out in 2D can have that work done on the graphics card, in a browser with WebGPU. **Settings › Field rendering** says where, and is remembered in this browser:

| Choice | What it does |
|---|---|
| **Whichever is quicker** (as it starts) | The card for the bench's field and for sweep steps on a 512 grid or finer; the processor for smaller steps and where the browser's card is a software renderer. |
| **Graphics card** | The field the bench draws, and each step a sweep plays, is worked out on the card where it can be. Greyed in a browser with no card it can use. |
| **Processor** | Every field is worked out by the compiled kernels on the processor. |

**A card is checked before it is believed.** The first field it works out is worked out by the processor too, on a coarse grid, and the two must agree. A field the card fails to finish, or gets wrong, is worked out again on the processor, and a card that does so twice is not used until the page is opened again; Field rendering then has it greyed, and says why.

On a real card a 512 grid's field comes about three times sooner and a 1024 grid's about five times (the Michelson example in Firefox 162 on one machine: 1029 ms against 292 ms, and 3747 ms against 718 ms; yours will differ).

**What stays on the processor.** The optimiser, tolerancing, scripts and File › Export › Data never use the card, so their numbers do not depend on the choice. A bench with a cavity is worked out on the processor, and so is the 3D field. A face with a mask, a stop, an outline or a coating that varies across it is done on the processor in the middle of a card run: the field is brought back for that face and sent to the card again.

**Assumptions.** The card works in 32-bit numbers where the processor works in 64. On the example benches at a 128 grid the drawn field through flat faces agrees with the processor's to about 6 parts in a million of each slice's brightest point, and through curved faces (lenses, curved mirrors) to about 1 part in 100,000 on most benches, 8 in 10,000 on the worst. A bench that sits on a threshold can be drawn differently by more than that: where a beam's edge only just reaches a part's rim, a difference in the sixth figure decides whether the beam counts as clipped, and the field after it follows from that decision. A part of the picture that is exactly dark (a dark port, crossed polarisers) is rounding noise on either, scaled up to the faintest shade drawn.

## Launches and coherence

Light from one laser is one **launch**. Wherever two paths of a launch meet, on a screen, a photodiode or in a fibre, their fields add. Separate lasers add as powers, never as fields.

A source can be *split from* another, like two fibre launches off one coupler. The two are then one launch with a phase and an extra length of fibre between them, so their light interferes.

A laser's linewidth $$\Delta\nu$$ sets its coherence length $$L_c = c/\Delta\nu$$. Two paths of one launch whose optical paths differ by $$\Delta L$$ interfere with the fringe contrast

$$
\vert \gamma(\Delta L)\vert  =
\begin{cases}
\exp\left(-\pi \vert \Delta L\vert  / L_c\right) & \text{Lorentzian line (a laser)}\\[4pt]
\exp\left(-\dfrac{(\pi \Delta L / L_c)^2}{4 \ln 2}\right) & \text{Gaussian line (an LED, a Doppler-broadened line)}
\end{cases}
$$

and the cross term of each pair of fields is weighted by it. $$\Delta L$$ is the difference in *group* paths, so glass counts by its group index. A coherence length of 0 means a single frequency: every pair counts in full.

A broadband source is given by its bandwidth $$\Delta\lambda$$. Its coherence length is $$\lambda^2/\Delta\lambda$$, a few wavelengths, so only near-equal paths still make fringes: white-light fringes.

## The beam tree

The tracer sends one reference ray down the middle of each Gaussian source. Wherever that ray splits, at a beam splitter, a partly reflecting surface, a grating order or each round trip of a cavity, the beam *branches*. The branches form a tree. Every Gaussian-beam result is worked out along this tree: beam sizes, the diffracted field, cavity modes, and what reaches fibres and photodiodes.

The diffracted field follows up to 60 beam segments of each source (300 while its beam is round), the strongest of them. Where a source has more, the bench says how much of its light is not followed to its end. A detector's or a screen's own field keeps the strongest light that comes to it, and its readout has a row **Left out** with the share it is short of.

## Tabs and link planes

A project can hold several benches, each on a tab. Light keeps to its own bench. Two **link planes** that share a pair name are one plane seen from two benches: light crossing one leaves the other, and beams, fields and cavities carry across. In fibre, two **feedthroughs** do the same, and two **electrical feedthroughs** carry signals between tabs.

## Sweeps

Any number in a panel can be swept: press **∿** beside it. That sweeps it over a range set from its value and opens the **Sweeps** panel at its row, where the sweep is edited (with the panel open on its Scan tab it stays there, with this as the setting to scan); a part's own panel keeps only the lit ∿. It then moves back and forth over that range on a shared clock, and the bench is worked out again at each step. A swept setting is also what the bench's other ways of varying a setting work on. **Sweeps › All sweeps…** opens the **Sweeps** panel, docked along the bottom of the bench, and the tab on the bench's bottom edge brings it out and puts it away without moving or zooming the bench. The bench gives up its height and stays in view and in use, so you can watch the parts move while a sweep plays or a study runs, and click and drag them as usual. A swept part it would cover is brought up above it (the selected part, with nothing swept), and the bench is drawn smaller only if the room left cannot hold the part. Drag the panel's top edge to make it taller or shorter, press ⌄ to fold it down to its tabs, and × to close it; it remembers its height, its tab and whether it was folded. It lists every swept setting with four tabs:

- **Play**: a row for each sweep, the whole of it (with several bench tabs, the row says which its part is on, as the other tabs’ lists do): its play button, **From** and **To** (a wavelength starts 2 % either side of its value, or three widths either side of a band-pass filter’s or a Bragg grating’s line within that, or 6 GHz either side on a vapour cell’s line; the X or Y of a mirror at the end of a resonant cavity starts three widths of the cavity’s line either side, the Angle of a mirror starts 0.05° either side, a few fringes across a beam of a millimetre or two in an interferometer, but 15° on a bench of RF light; and a range under a micrometre has its width in nm by its name), **Steps** a cycle (blank: automatic), waveform, rate in Hz (where a step takes this computer longer to work out than that allows, the row says the rate it manages) and phase, a slider through its range with the setting’s value over it, the ring to record it as a video or GIF and × to remove it (its setting goes back to where the sweep began, and Undo brings both back). A sweep rendering the diffracted field shows its progress under its row. Pause leaves the setting where it stopped; **Back to** …, under the row, puts it back to what it was when the sweep began to play, also after you have pulled the slider or dragged the part; a value you type is where the next play begins. Pressing Play is no step for Undo; Pause is one where the setting has moved, and Undo of it goes back to where that play began. While a sweep plays, a file, a link, the autosave and the cloud keep the setting as it was before the sweep began, and so does Undo. Undo and Redo of anything else leave the sweeps playing, from where they are. An end typed past what the setting can be (a thickness of −5 mm) is brought to its limit, and the box says so. On this tab the panel's head carries three icons: play every sweep, pause every sweep, and **Zero phases**, which sets every sweep's phase to 0° and starts the clock again (they stay there when the panel is folded). While the steps of a playing sweep are worked out a fourth stands before them, **Stop**: the steps still to come are dropped, and every setting it stops goes back to where its sweep began, in one step of Undo where that moves it from where this play began. The steps already in are kept for the next play while the bench stays as it was.
- **Scan**: one setting stepped evenly through its **From** and **To**, which are the sweep's own and can be changed here or on Play (41 steps unless set; the number set, and what is measured, are kept in this browser), the bench traced at each step, and a reading on a part plotted against it, with a dashed line where the setting is now, which moves as the setting does. The reading is any measure the optimiser offers: pick the kind in **Measured with** (spot and power, Gaussian beam, diffracted field and so on), then the **Metric** (a screen's width at half maximum, in the diffracted field, is there in the bench plane, out of it, and as the geometric mean of the two); those the bench's light model does not give are greyed, with the model to choose. In the diffracted field the list opens on the field's own measures, the ones a screen's panel leads with. **Spot and power** are read from the rays or the Gaussian beams, and the list and the result say which: they can differ from the field a great deal. What you pick is kept for the diffracted field apart from the other light models. The plot is drawn as the scan goes, over the whole From–To range from the start, so its shape shows early and you can stop it there. Point at the curve for the setting and the reading at the nearest step, under the plot. A step the part cannot be at reads nothing: a value past the setting's limit in a range kept from before, or a lens thickness at which its faces cross inside its diameter. The curve is broken there, and the line under it says which steps and why. Where a cavity's resonance is narrower than the distance between two steps, the line says so, with the steps the scan would need: its peaks can fall between the steps. The setting is put back afterwards. Then a button sets it where the reading was best (a scan stopped early, or once the bench has changed since, offers none), as one Undo step: where it was smallest for a metric the optimiser makes small first (a spot size), largest for one it makes large first (power received), and nearest 0 for a reading that counts either way of 0 (a centroid's position). A metric first matched to a target offers each of the smallest and the largest it allows. Once anything else on the bench is changed, the plot is faded and says it is of the bench as it was before. It is faded too when another setting, part or metric is chosen beside it, as the plot, which names the part it was measured on, is still of the one before. Its numbers are kept for **File › Export › Data** and the plot has its own PNG and CSV.
- **Optimise**: a golden-section search for one setting, or Nelder–Mead from a Latin hypercube start for several, each within its From–To range, for the best result on one or more goals. With several goals, each counts against its size at the start, times its weight. The settings are left at the best found (one Undo step puts them back); if nothing beat where they started, they stay there. The line under it says why it ended: it settled, it ran out of traces (run again, it goes on from the best found), a setting came to an end of its range, past which the best may lie, or a setting began outside its range, which is all that is searched.
- **Tolerance**: **Monte Carlo** moves the ticked settings at random and traces the bench for each trial; **Sensitivity** moves each alone to the two ends of its spread; **Worst case** puts every one of them at an end of its spread at once and traces the bench there. To add a setting, press **∿** beside it in its part's panel: it need not be played. A setting's **spread** is its own: the ± box beside it on this tab is how far it may move either way of where it is set. Left blank, the spread is its From–To range, as it was before a sweep had a spread of its own, so a bench saved earlier gives the same result. Gaussian draws put three standard deviations at the edge of the spread, and a draw past it (1 in 370) is held at the edge; uniform draws fill it. With up to 8 settings, **Worst case** traces every combination of ends (256 for 8). With more it searches: each setting is traced alone at its two ends, then all are put at the ends that were worst alone, and one at a time is turned to its other end wherever that makes the reading worse, until none does; the same is done from the opposite ends. It says how many of the combinations it traced, and that another could be worse. Worst is as the reading is wanted: the lowest power, the largest spot, the furthest from nominal for a position or an angle. A table gives where each setting stood. A setting part way along its spread can be worse still where the reading peaks between the ends, which Monte Carlo tries. Each result says which spreads it was made with, and Monte Carlo's its distribution. Once the bench, a spread, a tick or a choice has changed, the result is dimmed and marked **Out of date** until it is run again or the change is undone. An end, or a trial, that would run a part into another (parts clear of each other as the bench stands) cannot be built: **Sensitivity** marks it "the parts meet" and leaves it out of the ranking and the totals, and **Monte Carlo** and **Worst case** leave such trials out of their figures and say how many there were. Overlaps are found as in the Bench panel, from the parts' outlines on the open tab. Parts laid in contact are clear of each other; a millionth of a millimetre further in is an overlap.

**Sweeps › Scan…**, **Optimise…** and **Tolerance…** open the same panel at their tab. A scan, an optimisation, a sensitivity or worst case run or a Monte Carlo study runs in steps while the page carries on: a bar under the panel's head, on every tab and with the panel folded, says what is running, how many steps of how many are done and, once it can tell, the time left, and a dot marks the tab it was started from. While it runs the bench stays as you set it, and is what is drawn and saved. The square at the bar's end stops the study; a scan stopped puts the setting back and keeps the plot of the steps it got through, saying how many; a Monte Carlo study stopped shows the trials it got through, saying how many of how many; a sensitivity or worst case run stopped shows none, and leaves the study before it on show; both put the bench back as it was; and an optimisation stopped keeps the best found so far. The same bar shows the diffracted field being rendered for a sweep's steps, and its square cancels that render. Closing the panel stops a study too, and so does a change to the bench or opening another, as the steps left would be another bench's; the tab says so. Each tab's Run button stays in sight at the foot of its column. Each tab keeps its last result (its plot, its text, its table) while the same settings are swept, when you move to another tab and when the panel is closed and opened again; sweeping another setting, removing a sweep or opening another bench clears it. The results are not saved in the file. With nothing swept, the panel says to press ∿ first. Optimise and Tolerance need [JEKrayPro](/jek/products/design-software/jekray/#pricing); Play and Scan need nothing. A lens or RF design is optimised and toleranced in its own workspace instead, against its design conditions. A sweep with steps also solves each step's particle scattering ahead, with a bar of its own under the bench's (see [Scattering by a particle](/jek/docs/jekray/free-space/scattering/#speed-answers-kept-combined-and-solved-ahead)).

A sweep follows the bench's light model. In the **Diffracted field** it works out the field for each of its steps; in the other two no field is worked out. A sweep with no **Steps** of its own begins with 24. Once they are in and it plays, the steps between them are worked out too, in the same detail, and it plays on 48, 96 or 192 steps, until it shows 20 or more a second. That stops when you pause, and where the cycle would take more than half of the memory JEKray allows its steps. With a particle that scatters light, a module, or zoomed in to the close-up, a sweep keeps its 24. Zoomed in to the close-up of the light, or with a module on the bench, it waits until every step is worked out, with any light a particle scatters, and the Sweeps panel says so with the time left. A servo's closed loop is solved again at every step, so the first time a sweep plays there it waits for its steps, which the panel says too. Otherwise it plays at once with what is quick to draw: the parts moving, the rays, the beams' outlines, the readings and the plots. The slow layers are worked out meanwhile in the background, each with its own bar: the diffracted field, and a Particle's scattering for each step. None of a layer is shown until every step of it is ready, so no step shows it while another does not. Until then the bench draws the beams' outlines in place of the field, as it does with the field off, rather than the field from before Play, which would lie where the beams no longer go. When every step is ready the layer is added to the playing sweep in one go, the field and the scattered light (its light to the parts, its glow and its radiation pattern in 3D) each as soon as it is ready. Zoomed in to the close-up, or on a bench with modules, the field is worked out first and the sweep then plays; in the close-up each step's picture is worked out in the background with its field, for the view as it is then, so the bench can be used meanwhile. On a bench that is slow to trace the bar first says **Tracing the first step**. If the work is predicted to take longer than 30 seconds the bench stays as it is with only the bars moving until all of it is ready. **Pause** stops it at once, and keeps the steps finished in full: Play goes on from them. Choosing **Rays** or **Gaussian beams** while the field renders ends the render and the sweep plays on; back in the field, the render goes on from the steps it had. A bench saved with the old *Render the diffracted field* tick opens with its own Light setting deciding: the tick is no longer read. Every sweep plays on a fixed set of steps a cycle: its own **Steps**, or, with the box blank (*auto*), a count that follows the light. In rays and Gaussian beams that is about 30 steps a second: 60 a cycle at 0.5 Hz, at least 24 and at most 600. In the diffracted field it stays 24 a cycle, whatever the rate, because every step is a field to work out and more of them would make you wait longer; so it does with a Particle whose scattered light is on, which is solved for each step. Set **Steps** for another number. On a bench that is slow to draw, the automatic count comes down. Once a second the page looks at how it is doing, and if it drew fewer than 22 frames it takes as many steps as need about two thirds of its time, never under 24 a cycle, and keeps to that count until another bench is opened. Traces that would take more than 150 MB for the cycle bring it down too. Each cycle comes back to the very same values, so each step's trace, its 3D light and a Particle's answer are worked out once and reused, and the rays always match the field. Dragging the sweep's slider, or a paused sweep, takes whatever value it is given; playing picks up from the nearest step. The frames it keeps are held within an eighth of the computer's memory, as the browser reports it (at most 1 GB). A 2D field over many segments can take a hundred megabytes a step, so a sweep whose whole cycle would not fit renders only one step in every few, evenly spread, and says so; each is shown until the next.

**A preview of a slow field.** A source whose field is worked out in 2D on a grid finer than 128 points takes long at each step. If the whole cycle would take more than about 3 seconds, the sweep first works out every step on a 128-point grid and plays that as a preview, and a box at the top of the bench says so: **Low-resolution preview**, with the step the full render has reached, the time left and its bar. The bench and the sweep's row in the Sweeps panel say which of the two passes is at work (Pass 1 of 2, Pass 2 of 2); each counts its own steps from the first. The time left is said once every worker has finished a step. The preview can be wrong, and so can the numbers read from it on screens and plots while it plays. A coarse grid loses fine patterns and can lose some of a wide beam's power; on the optical differentiator example a screen's power reads 48% low in the preview. The full field is worked out behind it at the grid the source asks for and takes the preview's place a step at a time as it comes in: every eighth step first, then the steps between. The box stays until the last step is in, and until then some steps on show are the full field and some the preview. Nothing of the preview is kept after that, or if the sweep is paused first. Round beams, benches with a cavity and the 3D view's field are not previewed.

**What a step keeps.** For each step a sweep keeps the field as drawn on the bench, each open screen's field and the 3D view's volume. It does not keep the samples of a 2D field along each leg of the beam, which were most of a step and are read by nothing while it plays. A close-up or the 3D view opened on a paused step works that step's field out then. Kept steps share a budget of memory; a sweep that would not fit is rendered at evenly spaced steps, each shown until the next.

While a sweep plays, the trace of each step is kept: on its next cycle, and when it plays steps rendered ahead, the bench draws the kept trace without tracing again. This includes benches with fibres, circuits and particles. A step's trace is kept only when it is the same as tracing the bench afresh would give; the tests check this on every example. Benches whose trace starts from the one before (a laser's gain settling, a vapour cell) are traced every step as before. If the computer cannot draw as many steps a second as the sweep asks for, steps are skipped so that the cycle keeps its time, and the sweep's row in the Sweeps panel says so. While sweeps play, the rays are drawn at the screen's own resolution; they are drawn finer again when the sweeps stop.

Every progress bar has a light running along it while its work goes on, so a slow bar can be told from one that has stopped. With reduced motion set on the computer, the bar brightens and dims gently instead.
