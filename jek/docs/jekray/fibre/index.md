---
layout: docs
title: Fibre optics
permalink: /jek/docs/jekray/fibre/
redirect_from: /jek/docs/jekray2d/fibre/
description: "How JEKray solves single-mode fibre networks path by path, with phase, delay, polarisation, coherence, amplifiers and the coupling between fibre and free space."
---

<p class="dx-lead">Fibre components sit on the bench as boxes with ports, and fibres join port to port. The network is solved by following the light along every path, keeping each wave's phase, polarisation and delay, so interference, rings, reflections and a laser's coherence come out exactly.</p>

## What travels in a fibre

A single-mode fibre carries one spatial mode, so the light in it is two complex amplitudes, s and p: a Jones vector $$\mathbf{E} = (E_s, E_p)$$. Where a fibre tip meets free space, s is out of the bench plane. Amplitudes are in units of the laser's own amplitude, so $$\vert \mathbf E\vert ^2$$ is a share of that laser's power.

Fibres drawn on the bench are splines for clarity. Their lengths are settings, not what the drawing shows.

**Square links.** With **Settings › Bench settings… › Lay new links square** ticked, a new fibre, wire or waveguide is laid as in a schematic program (KiCad and the like): click its port, click the bench for each corner, and click the port it ends on (Backspace takes the last corner back; Esc or a right-click stops). It runs only across and up the bench, out of each port a short straight stub, turning at its corners and where it must to meet the far port square on. Links already laid keep their own way when the setting changes; a link's panel has **Route** (Curved or Square) to change that one, starting it afresh. A selected square link drags as in a schematic program: pull a run and it slides across itself, the runs either side stretching to meet it (a run that leaves a port's stub gets a jog there, the stub staying put); pull a corner and both its runs stay straight, their other ends following it. Corners that no longer turn are taken out when you let go, and a corner can be double-clicked away. A square link whose far end lies behind its port steps out to the side and goes round its part rather than through it. With the setting off, every new link, wire or fibre, is curved.

## Along a fibre

A fibre of length $$L$$ and loss $$\alpha$$ (dB/km) takes a wave from one end to the other as

$$
\mathbf{E}_\text{out} = 10^{-\alpha L/20}\; e^{-i k_0 n L}\; \mathbf{J}_\text{fibre}\, \mathbf{E}_\text{in},
\qquad \tau = \frac{n_g L}{c},
$$

with phase index $$n = 1.468$$, group index $$n_g = 1.468$$, and $$\tau$$ the wave's group delay. $$\mathbf J_\text{fibre}$$ is what the fibre does to polarisation. It is reciprocal: the matrix back is the transpose of the matrix forward.

- **Standard (polarisation-keeping):** the identity, as polarisation-maintaining fibre, or standard fibre held still, behaves.
- **As laid:** two waveplates at angles and retardances drawn from the fibre's seed. The retardance scales with length and wavelength (a beat length of 10 m), so the state that comes out drifts as the laser tunes.
- **PM:** the slow axis at the key angle from s, the two axes a retardance $$L/L_b$$ apart at 1550 nm (scaled for the wavelength), and a coupling between them of amplitude $$10^{-\mathrm{PER}/20}$$.
- **Multimode:** as laid, far stronger.

Each end of a fibre can be a splice (no reflection), a PC or APC connector (45 or 65 dB return loss), or a flat cleave (4 %).

### Bends

A fibre wound round a spool or a post loses light from its mode, and more the tighter the bend and the longer the wavelength. Give a fibre a **Bend radius** $$R$$ and a number of **Turns** $$N$$ and it loses $$N$$ times the loss of one turn, from Marcuse's formula for a step-index fibre's fundamental mode (J. Opt. Soc. Am. 66, 216, 1976):

$$
\alpha = \frac{\sqrt{\pi}\,\kappa^2\, e^{-2\gamma^3 R/3\beta^2}}{2\,\gamma^{3/2} V^2 \sqrt R\, K_1(\gamma a)^2}, \qquad \text{one turn: } 2\pi R\,\alpha,
$$

with $$V = k a\,\mathrm{NA}$$, $$\kappa$$ and $$\gamma$$ the mode's constants in the core and the cladding and $$K_1$$ the modified Bessel function. Every kind but multimode is taken as standard single-mode fibre (SMF-28: core radius 4.1 µm, an effective NA of 0.13, which matches Corning's figures where the datasheet's 0.14 gives too little loss): at 1550 nm about 0.003 dB a turn at 16 mm radius, 0.5 dB at 10 mm and 4 dB at 7.5 mm, and almost none at 25 mm or at 1310 nm. The fibre's panel reads the loss at the network's wavelengths. Multimode fibre's bend loss is not modelled. `J.bendDbPerTurn(R, nm)` gives the loss of one turn from a script.

A fibre or cable you have not routed goes round the parts, mounts and bases in its way, in 2D and 3D, where there is room to. Pull it anywhere and the route is yours: it stays where you put it. A route is a drawing only; the fibre's length and bend radius are its settings.

A fibre's route, its corners and bends, moves with the parts at its ends: drag a part and a route drawn by hand stays the same shape, stretched between them.

### Dispersion and self-phase modulation

A pulse in fibre sees the fibre's dispersion $$D$$ (ps/(nm km)), which sets $$\beta_2 = -\lambda^2 D / 2\pi c$$. A pulse strong enough for a nonlinear phase is propagated by the nonlinear Schrödinger equation, split-step Fourier and symmetric:

$$
\frac{\partial A}{\partial z} = -\frac{\alpha}{2}A + i\left(\frac{\beta_2}{2}\omega^2 + \frac{\beta_3}{6}\omega^3\right)A + i\gamma \vert A\vert ^2 A,
$$

with the dispersion applied in frequency and the Kerr term in time. Below about 0.01 rad of nonlinear phase the linear model is used.

## Components

Each component scatters the waves arriving at its ports out of its ports. For each pair of ports it has a 2 × 2 Jones matrix, and the set of them is its scattering matrix. A 2 × 2 coupler with a share $$\kappa$$ of the power crossing over, and excess loss $$a$$ in amplitude, is

$$
\mathbf{S}_{13} = \mathbf{S}_{24} = a\sqrt{1-\kappa}\;\mathbf{I}, \qquad \mathbf{S}_{14} = \mathbf{S}_{23} = i\,a\sqrt{\kappa}\;\mathbf{I},
$$

symmetric in both directions. The quarter-wave on the light crossing over is what lets two equal arms recombine wholly into one port, as in a real coupler. Each component's page gives its matrices.

**Their size on the bench.** Each component is drawn at a typical real size for its kind, on the bench and in 3D, and its ports are at its ends: a fused coupler is a tube 3 mm across and 55 mm long with its fibres leaving its ends, a benchtop instrument is a case some 30–45 cm wide. On the bench and in 3D it is drawn as the thing it is: an inline part as a steel tube (an isolator, polariser or circulator with its printed band, an isolator's arrow the way the light may go; a Bragg grating in a clear sleeve), a module or an instrument as a black housing with a silver plate on its top carrying its name and symbol, a red line along the plate's front for a fibre part, and an instrument's front with its screen, legends and keys. These are typical figures for each kind, not any one product's; the size changes nothing in what the component does to the light.

| Component | Length × depth × height (mm) | Built as |
|---|---|---|
| Fused coupler, splitter, WDM | 55 × 5 × 5 | Steel tube, pigtails out of its ends |
| Inline isolator, polariser | 35 × 5.5 × 5.5 | Tube |
| Inline circulator | 50 × 5.5 × 5.5 | Tube, ports 1 and 3 out of one end and 2 out of the other |
| Polarisation beam splitter | 40 × 5.5 × 5.5 | Tube |
| Depolariser | 60 × 5.5 × 5.5 | Tube |
| Faraday mirror | 30 × 5.5 × 5.5 | Tube |
| Fibre mirror, Bragg grating | 30, 40 × 4.5 × 4.5 | Tube |
| Terminator | 20 × 3 × 3 | Black cap |
| Mating sleeve (feedthrough) | 20 × 10 × 10 | Tube |
| Paddle polarisation controller | 216 × 40 × 80 | Base, the fibre 14 mm up through a bearing under each of three paddles, each a disc 56 mm across tipped about the fibre |
| Attenuator | 35 × 10 × 8 | Module |
| Optical switch | 60 × 35 × 15 | Module |
| Fibre photodetector | 70 × 40 × 25 | Module |
| Fibre AOM, EOM | 70 × 20 × 15, 85 × 15 × 10 | Module |
| Tunable filter, delay line, stretcher, star coupler | 100 × 60 × 20, 150 × 45 × 35, 65 × 65 × 25, 100 × 80 × 10 | Module |
| Fibre laser, amplifier | 250 × 150 × 100, 300 × 150 × 90 | Benchtop case |
| Optical spectrum analyser | 425 × 150 × 220 | Benchtop case |

The instruments of the [electronics](/jek/docs/jekray/electronics/) are at their real size the same way when set to full size (a new one starts [compact](/jek/docs/jekray/electronics/)): an oscilloscope 320 × 150 × 160, a spectrum analyser 400 × 150 × 180, a lock-in amplifier 430 × 150 × 130, a signal generator 260 × 150 × 105, a DC supply 210 × 150 × 100, a noise source 210 × 150 × 90 and a DAQ 140 × 90 × 25. Every benchtop instrument, optical or electronic, is 150 mm deep, shallower than many real ones, so a row of them stands flush and leaves room for the optics. A fibre component, an instrument or a chip stands on the table (or its box's floor) unless its Position's **Z** lifts it: Z is the height of its base, so an instrument can sit on a shelf over the bench. Its connectors and the cables to them go up with it. An instrument's connectors are on its front panel, towards its right, each with its name over it, and the panel is laid out as that kind of instrument's is (an oscilloscope's knobs for each channel, a spectrum analyser's keypad and tuning knob, a DC supply's binding posts); its screen shows what it measures while it is on: an oscilloscope its channels' traces, a spectrum analyser or an optical spectrum analyser its spectrum, a lock-in amplifier its X, Y and reference frequency, a DC supply its voltage, a signal generator its waveform, frequency and amplitude. In the 3D view its controls work as they would on the bench: a click on a key presses it, with a click to hear, and a click on the right of a knob turns it up a step, on the left down. Only controls with a setting behind them are drawn: a signal generator's or an analyser's keypad types a value into the setting picked beside its screen, an oscilloscope has its trigger, MEASURE and RUN/STOP, both analysers a marker and PRESET, a lock-in its input coupling and OVERLOAD light, a fibre laser or amplifier its key switch and ENABLE. Each element's page says what its keys do. Each instrument has a POWER switch: switched off, its screen is dark, a generator, a supply, a noise source or a fibre laser puts out nothing, and a fibre amplifier is unpumped and passes no light either way. These are typical layouts, not any one product's. The circuit blocks are at a typical real size too, each with an SMA connector at each port: an amplifier 50 × 25 × 18, a transimpedance amplifier 60 × 40 × 25, a comparator 50 × 30 × 18, a summing junction 45 × 30 × 15 and a custom component 60 × 40 × 20, each a black box with its plate on top; a mixer or a bias tee a 35 × 30 × 15 box with its three ports; a low-, high- or band-pass filter a steel barrel 10 mm across and 40 or 45 mm long with its kind printed on its band, an attenuator 25 mm long with its loss in dB; a feedthrough a 20 mm bulkhead through a panel. Their plates carry an amber line where a fibre part's carry red, to tell the two apart. A node keeps its symbol's size on the bench and is a BNC tee in 3D.

A fibre 10 m or longer is drawn in 3D wound on a spool at its real size: bare 250 µm fibre side by side on a 75 mm barrel 40 mm wide, so 100 m barely covers the barrel and 25 km makes it 24 cm across. It lies on the table on its fibre's way, clear of the parts and the other spools, or beside the way where there is no room on it.

## Solving the network

The network is solved by following the light. Every wave leaving a port goes down its fibre (loss, phase, polarisation, delay) to the next component, which scatters it out of its ports. Waves meeting at one port with one delay add as fields. Loops (rings, reflections, circulators) are followed round until what is left is negligible.

Keeping each wave's delay makes coherence exact. What reaches a photodiode is a set of waves $$\mathbf E_j$$ with delays $$\tau_j$$. Its power adds them pairwise, each pair weighted by the laser's coherence at the difference in their delays:

$$
P = \sum_j \sum_k \operatorname{Re}\!\left(\mathbf E_j \cdot \mathbf E_k^*\right)\, \gamma\!\left(c\,(\tau_j - \tau_k)\right).
$$

Two arms of an interferometer within the laser's coherence length interfere fully; arms much further apart add as powers.

### Broadband light

A broadband source (an LED, a superluminescent diode, an amplifier's spontaneous emission) is followed in spectral slices: 21 across $$\pm 3\sigma$$ of its Gaussian spectrum (an amplifier's emission in 25 across its band). Where a filter in the network (a tunable filter, Bragg grating or WDM band) is finer than that, the slices are uneven: 24 or more across each filter's width, or across each lobe of a grating's reflection, and wider by 3% from one to the next away from it, each carrying the power the source has in it. So the power through a filter is the sum over its own spectrum wherever it sits in the source's. At most 2400 slices are followed. Each slice is itself a Gaussian line 1.5 slices wide, so a comb of them shows no false coherence revivals. Together they rebuild the source's spectrum, so filters and gratings shape it as they should, and an optical spectrum analyser shows the result.

## Amplifiers

A fibre amplifier has a small-signal gain $$G_0$$ (dB) across a flat-topped band:

$$
G_0(\lambda) = 10^{\,g_0 / \left(10\,(1 + u^6)\right)}, \qquad u = \frac{\lambda - \lambda_c}{\Delta\lambda/2}.
$$

It saturates on the total power reaching it. At the band centre,

$$
G = G_0 \exp\!\left(-\frac{(G - 1)\,P_\text{in}}{P_s}\right), \qquad P_s = \frac{P_\text{sat}}{\ln G_0},
$$

solved for $$G$$, with $$P_\text{sat}$$ its saturated output power: the power it adds never exceeds $$P_\text{sat}$$. The ratio $$\ln G / \ln G_0$$ then scales the gain across the whole band. The network is solved, each amplifier's gain set from what reached it, and solved again, until the gains settle. The amplifier adds spontaneous emission in each polarisation, each way:

$$
P_\text{ASE} = n_\text{sp}\, h\nu\, (G - 1)\, B, \qquad n_\text{sp} = \mathrm{NF}/2,
$$

in slices across its band, so a filter after it takes its share. Photodiodes after an amplifier see signal–ASE and ASE–ASE beat noise as well as shot noise.

## Between fibre and free space

### Into a fibre

Light arriving at a fibre tip from free space is taken in by its overlap with the tip's own mode, for each polarisation:

$$
\eta = \frac{\left\lvert \int E\, M^*\, \mathrm dA\right\rvert ^2}{\int \vert E\vert ^2\, \mathrm dA\, \int \vert M\vert ^2\, \mathrm dA}.
$$

The arriving field $$E$$ is rebuilt on the face from the Gaussian beams that reach it. Each beam's $$q$$, in the plane and out of it, is where it lands, with its tilt and optical path. Beams of one launch are added as fields first. The mode $$M$$ is the step-index fundamental mode by Marcuse's fit, with its $$1/e^2$$ radius

$$
w = a\left(0.65 + \frac{1.619}{V^{3/2}} + \frac{2.879}{V^6}\right), \qquad V = \frac{2\pi a\,\mathrm{NA}}{\lambda},
$$

so offset, tilt, a mismatched waist and a wrong focus all cost what they should.

### Out of a fibre

Light the network sends to a tip leaves it into free space as a source *split from* the same laser, so it interferes with the rest of that laser's light. It is not taken back into the fibres a second time: a loop that runs fibre, free space, fibre is followed one way round.

## Limits

<div class="dx-warn" markdown="1">
- Fibres and fibre tips are single-mode. Modes of a few-mode or multimode fibre are not followed.
- Self-phase modulation is the only nonlinearity, and only for pulses. There is no Raman scattering, no Brillouin scattering and no four-wave mixing between channels, so a long fibre carrying a strong continuous beam passes it as a linear fibre would.
- Loops are followed until what is left is negligible, so a ring of extremely high finesse takes many passes. Photonic chips are solved directly instead (see [Photonic chips](/jek/docs/jekray/chips/)).
- An amplifier switched off is taken as dark: an unpumped erbium fibre or an unbiased semiconductor amplifier absorbs the signal strongly, and its loss is taken as total rather than worked out from its length.
</div>

## Elements

### Sources

<ul class="dx-cards">
  <li><a class="fibre" href="/jek/docs/jekray/fibre/laser/"><b>Fibre laser</b><small>A laser into fibre: polarisation, linewidth or band, pulses, modulation inputs; and the fibre-coupled LED.</small></a></li>
</ul>

### Splitting and routing

<ul class="dx-cards">
  <li><a class="fibre" href="/jek/docs/jekray/fibre/coupler/"><b>2×2 coupler</b><small>A fused coupler: any split ratio, with the quarter-wave on the light crossing over.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/splitter/"><b>Splitter and combiner</b><small>1 × N or N × 1, each branch 1/N, in phase.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/star/"><b>Star coupler</b><small>M × N, a corner of a discrete Fourier transform.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/switch/"><b>Optical switch</b><small>Bar or cross, with crosstalk.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/circulator/"><b>Circulator</b><small>1 to 2, 2 to 3, and isolation backwards.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/isolator/"><b>Isolator</b><small>One way only.</small></a></li>
</ul>

### Polarisation

<ul class="dx-cards">
  <li><a class="fibre" href="/jek/docs/jekray/fibre/polarisation-controller/"><b>Polarisation controller</b><small>Three paddles: any state in to any state out.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/polariser/"><b>In-line polariser</b><small>Along its axis through, the crossed one to its extinction.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/pbs/"><b>Polarisation beam splitter</b><small>Along and across to two ports; backwards a combiner.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/depolariser/"><b>Depolariser</b><small>A Lyot depolariser for broadband light.</small></a></li>
</ul>

### Filters and spectra

<ul class="dx-cards">
  <li><a class="fibre" href="/jek/docs/jekray/fibre/wdm/"><b>WDM</b><small>A flat-topped band to one port, the rest to the other.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/bragg-grating/"><b>Fibre Bragg grating</b><small>A narrow band reflected, by coupled-mode theory.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/tunable-filter/"><b>Tunable filter</b><small>A Gaussian pass band.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/attenuator/"><b>Attenuator</b><small>A set loss, both ways.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/delay/"><b>Variable delay line</b><small>A delay, its path and its phase.</small></a></li>
</ul>

### Amplifiers and modulators

<ul class="dx-cards">
  <li><a class="fibre" href="/jek/docs/jekray/fibre/amplifier/"><b>Fibre amplifier</b><small>EDFA or SOA: gain, saturation and ASE.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/aom/"><b>Fibre AOM</b><small>A frequency shift by the drive, set by an RF level.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/eom/"><b>Fibre EOM</b><small>Phase sidebands or Mach–Zehnder amplitude modulation.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/stretcher/"><b>Fibre stretcher</b><small>A piezo phase, driven by a voltage.</small></a></li>
</ul>

### Detection

<ul class="dx-cards">
  <li><a class="fibre" href="/jek/docs/jekray/fibre/photodetector/"><b>Fibre photodetector</b><small>Single, balanced or a bare diode: beat notes, noise with ASE, demodulation.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/osa/"><b>Optical spectrum analyser</b><small>The spectrum through a resolution bandwidth.</small></a></li>
</ul>

### Ends and links

<ul class="dx-cards">
  <li><a class="fibre" href="/jek/docs/jekray/free-space/fibre-tip/#collimator"><b>Collimator</b><small>Out of the fibre as a collimated beam, and back in.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/mirror/"><b>Fibre mirror</b><small>A partly reflecting mirror in the fibre.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/faraday-mirror/"><b>Faraday mirror</b><small>Back orthogonal, whatever the fibre did.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/terminator/"><b>Terminator</b><small>Absorbs, sending back its return loss.</small></a></li>
  <li><a class="fibre" href="/jek/docs/jekray/fibre/feedthrough/"><b>Feedthrough</b><small>A fibre from one tab to another.</small></a></li>
</ul>
