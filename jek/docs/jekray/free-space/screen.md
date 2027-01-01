---
layout: docs
title: Screen
permalink: /jek/docs/jekray/free-space/screen/
redirect_from: /jek/docs/jekray2d/free-space/screen/
description: The JEKray screen, which records the rays and the field arriving on its face, and reads out spots, profiles, the PSF and MTF, aberrations, pulses, optical traps and the light a particle scatters.
element: { palette: Free space, type: screen }
---

<p class="dx-lead">A screen records what arrives on its face: the rays and the diffracted field. Its panel reads them out as a spot and a profile, a point spread function and MTF, aberrations across the field, the pulse that arrives, and an optical trap at its focus.</p>

## The model

A screen is a line across the bench, flat or curved, facing the light it records. By default it stops the light it records, and its back stops the light that comes from behind: that is not recorded, and the panel says **Light reaches its back**. Untick **Stop the rays it records** and it samples the light without stopping it, from either side, so a screen can sit in the middle of a system or read what a cavity sends back toward its laser.

A screen, detector or camera that no light reaches says why under its name: there is no source, the light meets its back or its edge, it fell below the power floor, or the part it ends at on the way (**The light ends at Stop 1**), a stop, a crossed polariser, the back of a mirror, a housing. Up to three are named, the one that takes the most first, with how many others take a hundredth of the light or more (**and 2 others**), and none where more of the light leaves the bench than ends on it. A photodetector says only **No beam reaches it**. The Bench panel has the same row. A curved screen's centre of curvature can be on either side. A negative radius puts it on the side the light comes from, like a retina.

### Setup and Readout

The panel is in two. **Setup** has the screen's name, its place and its settings, with its main reading in a line under the name. **Readout** has what it reads: the main figures first, then a tab for each kind of reading. **Figures** lists the rest of the numbers, and the other tabs are Diffraction, Rays, Aberrations, Pulse and Trap. A tab the bench's [light model](/jek/docs/jekray/free-space/#the-light-model) has nothing for is grey, and says why when it is opened. Each part’s panel opens on the side you left that part on.

### Rays

Each ray that lands is recorded with where it lands, its power, its direction, its optical path and its polarisation. From the rays the screen gives:

- the spot's power, its centroid $$\bar y$$ and its RMS radius about the centroid, weighted by power (the Readout also gives the centroid's place on the bench, X, Y and Z, as the distance along the screen runs down the bench on a screen facing back along x):

  $$
  \sigma_y = \sqrt{\frac{\sum_k P_k\,(y_k - \bar y)^2}{\sum_k P_k}};
  $$

- how many rays its power is **counted from**, where some of those sent miss the screen: each is an equal share, so a small screen in a wide beam reads coarsely, and more rays bring it closer;
- its **Full width**: the distance between the two outermost rays;
- the binned intensity, rays of one launch added as fields bin by bin, which shows interference fringes. The Readout's **Fringe visibility, of its profile** and **Interference, of its profile** are read from it; the power and the spot add the paths as powers;
- its **mean optical path**: over every arrival, weighted by power, so both arms of an interferometer count;
- the wavefront: each ray's optical path, where it first arrives, to a reference sphere centred on the centroid, as an RMS and peak-to-valley error;
- which way the light arrives: its **beam direction** on the bench (degrees, as a part's angle: the power-weighted mean of the rays' directions) and its **arrival angle** off the screen's normal. A prism's deviation is the beam direction against the light's direction before it; the optimiser and the exercises can aim at either.

With interpolation on (the default, `binInterp`), each beam of rays is laid onto the bins as a sampled wavefront before the fields are added, which stops fringes aliasing against the ray spacing.

### Gaussian beams

With the bench's light worked out as **Gaussian beams** (**Settings › Gaussian beams**), the Readout is of the beams that arrive, those of one launch added as fields. It says **Read from** the Gaussian beams, and counts **Beams arriving**, where in Rays it counts **Rays hitting**. An unpolarised source sends its light as two beams, its s and p halves, so its one spot counts as two beams. Its rays are counted once each, not once a half. A source with no beam of its own, a lamp for instance, is still traced as rays, and they are counted beside the beams. **Power received** is in mW and as a share of what the sources emit. Light that builds up in a cavity can be many times that, and is given as so many times what is sent.

Where the beams that arrive cancel all over the screen, as at the dark output of a balanced interferometer, the screen is dark: it says so under its name, gives no spot and draws no profile, and **Power without interference** is what the same beams would bring added as powers. Light under $$10^{-12}$$ of that is taken as none: it is a phase of $$10^{-6}$$ radians, less than the arithmetic keeps of a path of many wavelengths.

A beam has no outermost ray, so in place of Full width the readout gives its **Width (1/e²)** along the screen, four times the RMS radius above:

$$
D_{4\sigma} = 4\,\sigma_y,
$$

the second-moment width of ISO 11146. For a Gaussian beam it is $$2w$$, the distance between the points where the intensity has fallen to $$1/e^2$$ of its peak. For fringes, or several beams on one screen, it is still $$4\sigma_y$$ of all their light. The scan, the optimiser and File › Export › Data take the same figure under the same name. Where only rays land, a lamp's for instance, it stays the Full width.

A Gaussian beam stays a Gaussian through every lens, so its radius and waist leave out the lens's **aberration**. Where that would change the radius at the screen by a tenth or more, a row names the part that adds most of it and gives about what the radius is with it. The line under the screen's name gives the spot with it too, and the note under the readout how far off the beam is then narrowest. It is told from 512 rays drawn from the beam and bent by the real surfaces. A 4 mm beam through the opening bench's lens is about 1.6 times as wide at the Gaussian figures' focus as they say, and its smallest spot is a little nearer the lens; the diffracted field has both.

In the diffracted field the main figures, and the line under the screen's name, are the field's own: the power that arrives and the beam's radius across and up, as the Diffraction tab gives them. The Figures tab then keeps what only the beams can give, such as the waist, the Rayleigh range and the optical path, and says they are the Gaussian beams'.

### The diffracted field

The **Diffraction** tab shows the field that arrives from every Gaussian beam and every ray fan:

- **Gaussian beams**, from the field engine;
- **Ray fans**, taken as uniform pupils of their width and curvature.

Light from separate lasers counts for each one's power: the map and figures are per unit power of the strongest arrival's laser, the others in proportion. The irradiance map and the **peak irradiance** count all the light that arrives, at the brightest point: an unpolarised source's two halves, every line and laser, and the interference of one laser's own beams. From the strongest arrival alone it gives the point spread function, the MTF (quoted at a spatial frequency you set), enclosed energy, and the Strehl ratio. Strehl is the peak against the highest peak the same light could make at the screen: every surface’s aberration taken out, and the wave leaving the last surface given the curvature that brings it best together there. So defocus against the screen counts, and the ratio is at most 1. On the radial profile and the enclosed energy, the dashed upright line is the Airy radius of the numerical aperture. On a still bench the figures show first and the Strehl ratio reads **working it out…** until its ideal, a second run of the whole field, is in. While a sweep plays, each plot keeps one scale, the brightest and the widest any step has had so far, so a spot that dims or narrows is seen to. While a sweep plays with the diffracted field shown, the Strehl ratio reads **when paused**: working it out takes as long as the field itself, so it is left out of the steps rendered ahead and filled in when the sweep is paused. The optimiser's Strehl goal and File › Export › Data get it at every step. The trap of the Trap tab is treated the same way unless that tab is open when the sweep starts: then it is worked out for every step.

The MTF ends at its **cut-off frequency**, which the tightest opening on the light’s way sets (a stop, a lens’s rim or a ray fan’s own width): $$2a / \lambda B$$ for an opening of half width $$a$$, where $$B$$ is how far off the axis a ray leaving its middle lands on the screen, per radian. That is $$2a / \lambda f$$ at the focus of a lens. Past it the MTF is 0. A slit has a cut-off across its width only. A Gaussian beam that no opening cuts has no cut-off, and its curve is drawn to where it has died away.

**Beam radius w** is twice the standard deviation of the irradiance along each direction, the 1/e² radius for a Gaussian. Behind a hard edge that has no limit, since the rings of an Airy pattern fall off too slowly, so the panel gives the **radius at 1/e² of the peak** instead: where the irradiance last falls to 13.5% of its highest.

On this plot, and every plot in a panel, **Ctrl** with the wheel, or a pinch on a trackpad, zooms about the cursor (**Shift** across only, **Alt** up and down only). Drag to pan and double-click to see it whole again. The wheel alone scrolls the panel. The line under a screen's plot gives the value at the pointer: a map's place and its share of the map's peak, a curve's height, or the plotted ray nearest.

**Map scale** draws the map linear, or logarithmic over 30 or 60 dB below its brightest point; the bar under the map says which colour is what. It is the map's alone: **Field intensity** in the **Display** menu is for the field drawn between the parts. On its logarithmic scales a weak beam is drawn as bright as its power is on that scale, so 60 dB brings up a stray reflection. While a sweep plays the map is drawn against the brightest the sweep has shown. **Its top in a sweep** (there once something is swept) set to *Each step's own* draws each step against its own brightest point, so a dim step's shape is seen. While drives play in Live or Slow motion the map and the profiles are drawn to one scale, the brightest of the cycle's moments shown so far, and the key names it **the cycle's peak**; **Its top in a cycle** gives each moment its own instead.

A pixel of the map is its light's mean over the pixel's area wherever the light has detail finer than the pixel: a spot smaller than one, or fringes finer than three of them. Such fringes fade to an even brightness on the map, which says so, and no coarser ones appear in their place. The **Fringe visibility** and the **peak irradiance** are still the fringes' own. The map's PNG, its CSV, the data export and a camera's picture have the same pixels.

Near a steep focus the vector focal field is used (**Vector focus**: auto, on or off), so a screen at the focus of a high-NA objective shows the field along the axis too (see [Free-space optics: steep foci](/jek/docs/jekray/free-space/#steep-foci)).

The map is placed where the light lands on the face, above or below its centre too, and on a screen tipped or rolled out of the plane it is the pattern on the face itself, stretched up it where the light meets it at a slope. When the light covers less than a quarter of the face across, the map opens framed on the light, and keeps to it until the view is changed. **Whole face** shows all of the face, and **Reset** goes back to the light.

**Phase** shows the phase of the field across the screen, from −π to π as hue, its brightness the field's amplitude. It is taken along the polarisation of the brightest point, whose phase is zero there. A beam meeting the screen at an angle shows tilt fringes, a diverging or converging one rings of its curvature, and a vortex turns once round its dark core for each unit of its charge. With several lasers, only the strongest one's light has a phase.

**Polarisation** shows the polarisation point by point: the colour is how circular it is (S3/S0, red right-handed, blue left-handed, white linear or unpolarised), its brightness the irradiance, and an ellipse every few pixels traces the field there, its long axis along the polarisation (across the map is in the bench plane, p; up it, out of the plane, s). Separate lasers add as Stokes parameters, so where they overlap the light is partly polarised and the ellipses shrink with its degree of polarisation. The overall Stokes parameters and degree of polarisation are listed under the map.

**Show its diffraction pattern on its face (3D view)** paints the map onto the screen's face in the 3D view, where the light lands, in the same colours and scale as the tab (linear or log). It updates as the field is worked out again.

### Aberrations

The **Aberrations** tab sweeps a fan source across the field:

- a collimated source by a field angle;
- a diverging source (a point object) by an object height.

The fan is a line of rays across the beam in the bench plane, whatever pattern the source draws its own rays in. It is traced again at each field. Where an aperture stop lies further along, each field's chief ray is aimed through the stop's centre. At each field the screen gives the chief ray (so the distortion), the spot, the best focus along the screen's normal (the tangential field curvature), and the wavefront, carried back to a sphere about where the chief ray lands. The wavefront is fitted with Zernike polynomials along the meridian, and across the fields with Seidel's terms $$W_{040}, W_{131}, W_{222}, W_{311}$$.

The bench is two-dimensional, so this is the tangential (meridional) section only: astigmatism shows as a focus that moves with the field.

### Pulses

For a pulsed source, the **Pulse** tab shows the pulse that arrives: its duration, group delay, GDD and TOD, from a polynomial fit to its spectral phase, with its spatial chirp and pulse-front tilt. Branches of one laser add as fields, separate lasers and the two polarisations as powers. The s and p halves of an unpolarised source that arrive alike are one pulse; where a birefringent crystal has parted them they are two, each named (**the s half**).

### Optical traps

The **Trap** tab reads an optical trap near the screen for atoms: rubidium, caesium, potassium or sodium. A particle is a [Particle](/jek/docs/jekray/free-space/scattering/) part of its own, with a Trap tab of its own that works the same way. Every beam through the screen's region is taken as its full vector field near the focus. Beams of one laser add as fields, so two counter-propagating beams make a standing-wave trap.

**For an atom**, the polarisability comes from its D lines, with the counter-rotating terms that matter far from resonance:

$$
\frac{\alpha}{\varepsilon_0} = \sum_i 6\pi c^3 f_i\,\frac{\Gamma_i/\omega_i^2}{\omega_i^2 - \omega^2 - i(\omega^3/\omega_i^2)\Gamma_i},
\qquad U = -\frac{\operatorname{Re}(\alpha)\, I}{2\varepsilon_0 c},
$$

with the scattering rate $$\operatorname{Im}(\alpha)\,I/(\hbar\varepsilon_0 c)$$, plus the ion core's own polarisability.

**For a Particle part**, a sphere smaller than the wavelength (or a rod or spheroid taken as the sphere of its volume), the polarisability is the Clausius–Mossotti one with radiation reaction. With $$m = n_p/n_m$$ and $$k = 2\pi n_m/\lambda$$, the force is $$\mathbf F = \tfrac12\operatorname{Re}\!\left(\alpha \sum_j E_j \nabla E_j^*\right)$$, where

$$
\alpha_0 = 4\pi\varepsilon_0 n_m^2 a^3\,\frac{m^2 - 1}{m^2 + 2}, \qquad
\alpha = \frac{\alpha_0}{1 - i k^3 \alpha_0/(6\pi\varepsilon_0 n_m^2)}.
$$

The real part of $$\alpha$$ is the pull towards bright light. The imaginary part is the push of the light, radiation pressure, and it is taken from Mie theory for the sphere's size: $$\operatorname{Im}\alpha = \varepsilon_0 n_m^2 C_{pr}/k$$, with $$C_{pr} = C_{ext} - \langle\cos\theta\rangle C_{sca}$$. The scattered power and the radiation pressure the tab gives are $$C_{sca} I$$ and $$n_m C_{pr} I/c$$ of the same calculation. The pull is a small dipole's at any size. Past a $$ka$$ of 0.5 ($$a$$ the radius; 0.15 for a metal) it is rough, and so are the depth, the frequencies and whether the particle is held; the tab says so there.

From the brightest point, Newton's method on the force finds where it is zero. The stiffness there, given for a sphere in pN/µm, gives the trap frequencies each way. The tab also gives the depth (in kelvin, and in units of $$kT$$), the scattering rate and recoil heating, and for a sphere the damping by the gas or water around it. **Where** gives the trap's place, and for a Particle part how far the part is from it.

### A particle from an older bench

A screen used to be able to hold a particle, with a Scattering tab of its own. A bench saved that way still opens. Its particle is moved onto a Particle part of its own, named after the screen, with every setting it had. It sits where the screen's strongest beam met the screen, which is where the screen's particle was. The screen keeps everything else, and opening the file says once what was moved. The particle's Trap and Scattering figures are the same as they were. As a Particle part it also sends its scattered light onto the bench, so a detector that catches that light now reads it. See [Scattering by a particle](/jek/docs/jekray/free-space/scattering/).

## Phosphor screen

**Phosphor** in the picker (beside Screen) is a screen whose face glows where the light lands and keeps glowing after the light has moved on, so a beam swept across it, by a sweep or by dragging a part, leaves a fading trail. It records the light and gives every readout an ordinary screen does.

- **Decay time**: the glow falls to $$1/e$$ of its brightness this long after the light leaves (0.01 s to 120 s). Where the light is now, the face is lit at once:

$$
B(t + \Delta t) = \max\!\left(B(t)\, e^{-\Delta t/\tau},\; S\right),
$$

  with $$S$$ the light on that part of the face now, its brightest point 1.
- **Glow colour**: the colour it glows (green by default).

The light it glows with comes from the rays, so it keeps up with a sweep or a drag at any speed: each source's rays are spread across the face as they land, and up and down by as much as across (a round beam, as the rays are traced in the bench's plane), each by the power it carries. When the bench shows the diffracted field, the glow is the field's irradiance map instead. In the 3D view the glow is always painted on its face; on the bench it is laid along its line.

The glow is drawn, not measured: it is the same however strong the light, and it is not kept in the bench.

## Settings

{% include jekray_params.html group="free" key="screen" %}

## Assumptions

<div class="dx-warn" markdown="1">
- Aberrations are the tangential section only, as the bench is two-dimensional.
- The PSF and MTF are the true 2D ones for a round pupil, and the tangential line spread function otherwise.
- A trap's atoms are taken as two-level lines from their ground state. The excited states' hyperfine structure, the vector light shift of circular light and higher transitions are left out.
- A particle's pull towards bright light is that of a small dipole. Against Mie theory's force in a standing wave, where the intensity varies fastest, it is within 10% (13% for germanium and aluminium) up to $$ka = 0.5$$ for a dielectric sphere (0.4 for germanium, whose index of 4.3 brings its first resonance near) and $$ka = 0.15$$ for a metal one (a radius of 85 nm and 25 nm in air at 1064 nm). Silica at $$ka = 1$$ is pulled 26% less than it gives. Past those sizes the Trap tab says that its depth, frequencies and whether the particle is held are rough.
</div>

## Related

- [Source](/jek/docs/jekray/free-space/source/), for what launches the light.
- [Photodetector](/jek/docs/jekray/free-space/detector/), for an electrical signal from the light.
- [Scattering by a particle](/jek/docs/jekray/free-space/scattering/), for the Scattering tab's models.
