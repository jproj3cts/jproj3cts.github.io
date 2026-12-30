---
layout: docs
title: Scattering by a particle
permalink: /jek/docs/jekray/free-space/scattering/
description: The JEKray Particle part, one small sphere, rod or spheroid on the bench. How its scattered light is worked out by Lorenz–Mie theory or the discrete dipole approximation, and how that light reaches the lenses, detectors and fibres that can see it.
element: { palette: Free space, type: particle }
---

<p class="dx-lead">A <b>Particle</b> is one small sphere, rod or spheroid at a point of the bench. Its <b>Scattering</b> tab gives its cross-sections and the power it scatters in the light that reaches it. The scattered light goes on to the parts that can see the particle, as light of the laser that drives it.</p>

## The particle

Add a Particle from the parts list (Active and atomic) and put it where the light is, usually at a focus. The light passes it untouched: it is a point, with no surface for a ray or a beam to meet. Its **Particle** tab has:

- **Shape**: a sphere, a rod with flat ends (a cylinder), a rod with round ends (a capsule) or a spheroid.
- **Material**: a glass from JEKray's list, or gold, silver or aluminium. A glass absorbs by its maker's transmission table where one is held (fused silica has none, and is taken as lossless). The metals use their measured complex index, so they absorb.
- **Diameter**, and for a rod or spheroid its **Length** along its axis. A capsule's length includes its round ends. A spheroid shorter than its diameter is oblate. Sweep the diameter with its ∿, and scan the scattered power, the power collected or the scattering cross-section against it (Sweeps › Scan, **Measured on** the particle).
- The part's **Angle** is the direction of a rod's or spheroid's axis in the bench plane, and **Axis tilt** its tilt up out of the plane. A tilt of 90° stands the rod upright, and past 90° (to 180°) it leans back over, so a sweep of the tilt can carry it through upright.
- **Medium**: the bench's where the light is, vacuum, air or water.

On **Setup**, under what the particle is made of, are the **Model** (Auto, Rayleigh, Mie or Dipole array) and **Where it is** (where the part is, or where the Trap tab finds the particle held) with three offsets across the beam, up and along it. **Scattered light on the bench**, below them, has **Send its scattered light to the parts**, **Draw the scattered light in every direction**, **Draw an estimate of its scattered field** and **Draw its radiation pattern in 3D**, described [below](#scattered-light-on-the-bench).

On **Readout** the Scattering tab has the figures and the figure. Under the figure are its **Scale** (Linear, or Logarithmic over 30, 40, 60 or 90 dB; 40 dB is the default, and the scale benches saved before these choices keep) and the **Collection lens NA** and **Collection lens faces** of the Collected figure: a notional lens, which changes that figure alone. The particle is lit by every beam through it whatever they are set to.

On the bench the particle is drawn as a sign 16 pixels long, and in the 3D view 36 pixels long, in its shape and at its orientation. Zoomed out it shrinks with the bench, never larger than 1 mm there, down to 6 pixels (10 in 3D). At its true size it would not show on a bench measured in millimetres.

The **Trap** tab reads the optical trap the same light makes for the particle, as a [screen's Trap tab](/jek/docs/jekray/free-space/screen/) does. It takes a shape that is not a sphere as the sphere of the same volume.

A bench saved when a screen could hold a particle opens with that particle on a Particle part of its own, where the screen's beam met it, with the same Trap and Scattering figures.

## The light on the particle

Every Gaussian beam that passes within three of its radii of the particle counts (within 20 µm for a beam narrower than that), whichever way it goes. Beams of one laser add as fields, so two counter-propagating beams light the particle with a standing wave. A beam sent back by a mirror counts again on its way back, as a beam of its own: in a steep focus each pass is taken from the pupil of the lens that focuses it. On a detector, the scattered light interferes with every beam of the same laser that lands there, each with its own phase. Separate lasers add as powers. A beam that rises or descends out of the bench plane (after a tipped laser, a tipped mirror or a periscope) counts too, taken in its own frame: along it, across it and up from it. A gentle beam tipped up 30° gives the level beam's cross-sections, scattered power, extinction and collected share to 1 part in 10¹⁵, and a detector beyond the particle the same reading. A steep focus through a tipped lens, or a beam folded straight up by a mirror at 45° into a real asphere facing up, agrees with the level one to 0.07% or better.

**A steep focus** (numerical aperture above 0.3) is taken as its full vector field. JEKray already sums that field from the light leaving the last surface, the pupil. Each sample of the pupil is a plane wave travelling towards the focus, with its own direction $$\hat d_o$$, its own polarisation and its own phase:

$$
\mathbf E(\mathbf r) = \sum_o \mathbf E_o\, e^{i k\,\hat d_o\cdot(\mathbf r-\mathbf r_c)},
$$

with $$\mathbf r_c$$ the particle's centre and $$k = 2\pi n_m/\lambda$$ the wave number in the medium. The phase of each wave at $$\mathbf r_c$$ is part of its $$\mathbf E_o$$, so the particle may sit anywhere near the focus. The sum of the $$\mathbf E_o$$ is the vector field the Diffraction tab shows there.

Near the focus 64 samples across the pupil are enough. Further off, the phase $$k(r-\rho)$$ turns by more from one sample to the next, and once it turns by a whole cycle the sum makes a copy of the focus that is not there (about 14 µm to the side of an NA 0.76 focus at 1064 nm). So the sampling follows the phase. Away from the focus the pupil is summed as finely as its phase asks. Where the phase turns over many times the parts of the pupil cancel, and they are left out through a smooth window; what the rim cuts off is added as an integral round it. A particle wider than about 8 µm at the focus gets more samples for the same reason. Each way of summing shades into the next.

The irradiance at a particle in the 100 mW, NA 0.76 focus of the Scattering by a sphere example at 1064 nm, against a separate brute-force integral over the same pupil:

| Place | JEKray | Integral |
|---|---|---|
| 4 µm to the side | 406.0 W/cm² | 405.95 W/cm² |
| 20 µm to the side | 2.610 W/cm² | 2.607 W/cm² |
| 50 µm to the side | 0.1882 W/cm² | 0.1890 W/cm² |
| 3.5 mm on and 1.5 mm to the side | 0.5697 W/cm² | 0.5698 W/cm² |

**A gentler beam** is one plane wave: the beam's own direction, with the field it has where the particle is. A note says so when the beam changes across the particle.

## The three models

### Lorenz–Mie, for a sphere

For a homogeneous sphere of radius $$a$$ and relative index $$m = n_p/n_m$$ in a plane wave the scattered field is known exactly (Bohren and Huffman, *Absorption and Scattering of Light by Small Particles*, 1983, chapter 4). With the size parameter $$x = ka$$, the coefficients are

$$
a_n = \frac{[D_n(mx)/m + n/x]\,\psi_n(x) - \psi_{n-1}(x)}{[D_n(mx)/m + n/x]\,\xi_n(x) - \xi_{n-1}(x)},\qquad
b_n = \frac{[m D_n(mx) + n/x]\,\psi_n(x) - \psi_{n-1}(x)}{[m D_n(mx) + n/x]\,\xi_n(x) - \xi_{n-1}(x)},
$$

summed to Wiscombe's cutoff, about $$x + 4x^{1/3} + 2$$ terms. The logarithmic derivative $$D_n$$ is found by downward recurrence. A complex $$m$$ gives an absorbing sphere. From them:

$$
Q_\text{ext} = \frac{2}{x^2}\sum_n (2n+1)\operatorname{Re}(a_n+b_n),\qquad
Q_\text{sca} = \frac{2}{x^2}\sum_n (2n+1)\left(|a_n|^2+|b_n|^2\right),
$$

and $$Q_\text{abs} = Q_\text{ext} - Q_\text{sca}$$. A cross-section is its efficiency times $$\pi a^2$$. The amplitude functions $$S_1(\theta)$$ and $$S_2(\theta)$$ give the far field of one plane wave, for light polarised square to the scattering plane and in it:

$$
\mathbf F(\hat r) = \frac{i}{k}\left[S_2\,(\mathbf E\cdot\hat e_{\parallel i})\,\hat e_{\parallel s} + S_1\,(\mathbf E\cdot\hat e_\perp)\,\hat e_\perp\right],
\qquad \mathbf E_\text{sca} = \mathbf F(\hat r)\,\frac{e^{ikr}}{r}.
$$

In a tight focus the sphere's far field is the sum of this over every plane wave of the focus, each turned to its own direction, added as fields. Nothing is approximated beyond the sampling of the pupil.

### A dipole array, for any shape

The discrete dipole approximation (Purcell and Pennypacker 1973; Draine 1988) replaces the particle by point dipoles on a cubic lattice of spacing $$d$$. Each dipole is driven by the incident field and by the field of every other dipole:

$$
\frac{\mathbf p_j}{\alpha} - \sum_{k\ne j} \mathbf G_{jk}\,\mathbf p_k = \mathbf E_\text{inc}(\mathbf r_j),
\qquad
\mathbf G\,\mathbf p = \frac{e^{ikr}}{r}\left[k^2(\hat r\times\mathbf p)\times\hat r + \frac{1-ikr}{r^2}\left(3\hat r(\hat r\cdot\mathbf p)-\mathbf p\right)\right].
$$

- **Polarisability.** $$\alpha$$ is that of the lattice dispersion relation (Draine and Goodman 1993): the Clausius–Mossotti value corrected to order $$(kd)^2$$, so that an infinite lattice carries a wave of the material's own index, with the radiative reaction.
- **Solver.** BiCGStab, to a residual of $$10^{-5}$$. Each product is the direct one, every pair of dipoles, so the time grows as the square of the number of dipoles.
- **Lattice.** The spacing is the smaller of $$0.5/(|m|k)$$ and a tenth of the particle's smallest dimension (**Dipoles across**: 0 is automatic; a number sets how many across, coarser and faster below 10, finer and slower above). The spacing is then adjusted so the dipoles hold the shape's true volume. A run has at most 12,000 dipoles, or 24,000 when you set the dipoles across.
- **Incident field.** In a tight focus each dipole is driven by the sum of the focus's plane waves at its own position.
- **Output.** The far field $$\mathbf F(\hat r) = k^2\sum_j \left(\mathbf p_j - \hat r(\hat r\cdot\mathbf p_j)\right)e^{-ik\hat r\cdot\mathbf r_j}$$, extinction from the optical theorem and absorption from the dipoles themselves.

The run happens in the background. The tab shows the solver's iterations as they go, and **Stop** ends it.

The sum over every pair of dipoles is taken as a convolution by FFT when that is quicker, which it is from a few hundred dipoles: for a 200 nm × 1 µm rod of 4000 dipoles one product takes 65 ms where the direct sum took 245 ms, the same to 1 part in 10¹⁵. The far field is summed with each dipole's phase as the product of one along each axis of the lattice.

### Speed: answers kept, combined and solved ahead

The scattering of one particle is linear in the light on it. Once two polarisations of a laser have been solved, any other polarisation (linear at any angle, or circular) and any power is a combination of those two answers, and JEKray takes that combination instead of solving again. It does not assume it: the incident field at the particle is checked to be that combination to 1 part in 10¹⁰, and is solved in full if it is not. For a sphere the combination is of Mie far fields; for a dipole array, of the dipoles themselves, so that every figure (powers, cross-sections, the pattern, the light sent to the parts) is worked out from fields, never by adding powers. The Node tests check a combined answer against a solve from nothing at several angles, circular light and other powers: to 1 part in 10¹⁴ for Mie, and for the dipole array to the solver's tolerance.

A dipole array that is not such a combination (the particle turned, say) starts its solve from the nearest combination of the last few answers for the same lattice, and the lattice's interaction table is kept between runs. Every answer is also kept under the whole state it was worked out for (the last 64), so a state the bench comes back to (a sweep's next cycle, a value typed and typed back, Undo) is shown at once.

A sweep solves the particle ahead. With the field rendered ahead, each step's scattering is worked out beside the field's frames, on the particle's own worker; a sweep playing on its own **Steps** (no field rendered) solves its steps ahead the same way. Each frame then shows the scattering of its own step. While it works, a second bar under the bench's says **Scattering … for the sweep: step 7 of 20**, with its percentage, and the Scattering tab shows the same line and bar. A run made out of date by an edit is stopped between steps of its work rather than left to finish, and the worker, with the answers it can combine, stays ready for the next. With the **Trap** tab open, the trap is then solved for each step too: the tab says so in one line until every step is in, and shows each step's figures from then on.

For a 1550 nm fibre laser of 50 mW focused on a 1 µm silica sphere, a 20-step sweep of the polarisation angle took about 100 s a cycle; it now takes 3 s for the first cycle and nothing for the next, and one edit of the angle about 0.2 s. With the sphere as a dipole array (10 across, 912 dipoles), the first cycle went from about 108 s to 4 s. A 200 nm × 1 µm rod (4000 dipoles) tilted in 10 steps went from about 10 s a step to 1 s, the next cycle again kept. The trap is found only when the Trap tab is read or the particle is put where the trap holds it, as its search was most of a sphere's time.

### Rayleigh, one dipole

A particle much smaller than the wavelength is a single dipole, $$\mathbf p = \alpha\,\mathbf E(\mathbf r_c)$$. For a sphere $$\alpha$$ is the Clausius–Mossotti polarisability with the radiation reaction, as on the Trap tab. A spheroid has one polarisability along its axis and another across it, from its depolarisation factors. A rod is taken as the spheroid of its volume and aspect. Rayleigh scatters as much back as forward.

### Auto

Auto takes Mie for a sphere and the dipole array for any other shape. Mie chosen for a rod or a spheroid is the dipole array too, since Mie holds for a sphere alone, and the tab says so. It takes Rayleigh only when the particle is tiny: $$|m|k$$ times half its longest dimension below 0.1. The tab names the model used with its figures: the size parameter, the number of dipoles, their spacing and $$|m|kd$$.

## What the tab gives

- **Cross-sections**: scattering, extinction and absorption, with the **efficiencies** (each over $$\pi a^2$$, $$a$$ the radius of the sphere of the particle's volume), the **asymmetry** $$g = \langle\cos\theta\rangle$$ and the back-scattering efficiency. These are for a plane wave. For a shape that is not a sphere the wave runs along the strongest beam and is polarised as the light at the particle is.
- **In this light**: the power scattered and absorbed in the light as it is on the bench, with the forward and back shares of the scattered power.
- **Collected**: the share of the scattered power into a cone of the numerical aperture set (in the medium), about the direction chosen.
- **Rayleigh would give**: the single dipole's scattering cross-section beside the model's, so you can see how far Rayleigh is off.
- **Plots**: the scattered intensity (W/sr) as a polar plot in the bench plane, drawn with the bench's own angles, and in the plane out of it through the beam, on a linear scale or a logarithmic one over 30, 40, 60 or 90 dB. The dashed curve is the part polarised square to the plotted plane. **Every direction** maps the intensity against the angle from the beam and the angle round it. Each plot saves as PNG and CSV.

In a script, `JEKray.scatter(name)` returns the same numbers, the two cuts, the map and the far field's complex amplitude over the sphere of directions. `JEKray.scattered(name)` returns the Caught by rows: each part's name, share and power, and what is not collected. `JEKray.detector(name)` gives a detector's `X` and `Y` (right less left, top less bottom, mW) and the scattered light on it. `JEKray.mie(x, mr, mi, angles)` gives the Mie efficiencies and $$S_1$$, $$S_2$$ of any sphere.

## Scattered light on the bench

With **Send its scattered light to the parts** ticked, the far field the models give is launched from the particle as rays, in two steps.

### Which parts catch it

A fan of 132 rays over the whole sphere of directions is traced one step, to the first thing each ray meets. A coarse fan can miss a small part, so each part of the bench is also looked at on its own with 17 rays over the cone it fills as seen from the particle. A part that some ray reaches first has a clear line to the particle. The answer is kept while the parts and the particle stay where they are, so a change of power or wavelength does not probe again. A part hidden behind another is reached through it: a detector behind a lens gets the light the lens passes on.

### The cones

Each part with a clear line is sent a cone of 8 × 24 rays that fills its aperture as seen from the particle. Along the direction $$\hat r$$ of a ray the far field is $$\mathbf F(\hat r)$$, and the ray stands for a solid angle $$\Delta\Omega$$. It carries the power

$$
p = \frac{|\mathbf F(\hat r)|^2}{2Z}\,\Delta\Omega,
$$

with $$Z$$ the medium's impedance, and its two polarisation amplitudes are the components of $$\mathbf F$$ across the ray, with their phases. A ray that meets another part first is stopped there and counted for neither, so no direction is counted twice. The ten cones that carry most power are traced on through the bench like any other rays.

Where the driving beam goes on into a cone and fills only a small part of it, a second cone of 8 × 24 rays three far-field radii of the beam wide covers that part, and the first leaves it out.

The Scattering tab's readout has a **Caught by** row for each part with a clear line: the share of the scattered power that enters its aperture, and the power. A Photodetector's or QPD's housing is one row of its own, named for it (“Detector’s housing”), and a covered Box's walls another (“Box’s walls”); the detector's own row is what reaches its diode. **Not collected** is everything else.

### What a detector reads

A photodetector adds the power of the scattered rays that land on it. Scattered light is also light of the laser that drives the particle, so it interferes with that laser's beams on the same detector. A cone's rays are a grid of rings and spokes. How the landing points change from ring to ring and from spoke to spoke gives the area $$\Delta A$$ of each ray's tube on the detector, and the ray is then a field of amplitude $$\sqrt{p/\Delta A}$$ there, with its polarisation and the phase of its optical path. The interference with a Gaussian beam $$\mathbf E_b$$ of the same laser is the sum over the rays

$$
P_\times = 2\operatorname{Re}\sum_i \mathbf E_b^*(u_i, v_i)\cdot\hat{\mathbf e}_i\,\sqrt{p_i\,\Delta A_i}\;e^{i\phi_i}.
$$

The phase of the scattered field is held against the driving beam's own phase at the particle, and the beam's Gouy phase from the particle to the detector is counted as it builds up along the way.

**In a tight focus** the unscattered beam is not a Gaussian beam to the accuracy this needs. There the interference is taken from the focus's own plane waves. Wave $$o$$, with field $$\mathbf E_o$$ and direction $$\hat d_o$$, goes on from the particle along the same ray as the scattered light in that direction, and the two interfere by

$$
P_o = -\frac{4\pi}{k}\,\frac{\operatorname{Im}\left(\mathbf E_o^*\cdot\mathbf F(\hat d_o)\right)}{2Z}.
$$

This is the optical theorem one wave at a time: the sum of $$P_o$$ over the pupil is $$-P_\text{ext}$$. The waves are gathered into 12 × 12 bins across the pupil, each bin is traced as one ray, and its $$P_o$$ is added where the ray lands. A detector that takes in the whole beam therefore reads the incident power less the extinction, plus the scattered power that lands on it.

**Two cones on one detector** add as fields with each other when the same laser drives them: a particle seen directly and in a mirror, or two particles in one beam. The field of one cone is evaluated at the other's rays, and the interference is the sum

$$
P_{12} = 2\operatorname{Re}\sum_{i\in 1} \mathbf E_2^*(u_i, v_i)\cdot\hat{\mathbf e}_i\,\sqrt{p_i\,\Delta A_i}\;e^{i\phi_i}.
$$

Cones driven by different lasers add as powers.

A [QPD](/jek/docs/jekray/free-space/qpd/) reads right less left and top less bottom. Behind a collection lens these follow a particle moved across the focus, the signal a levitation experiment reads its particle's position from.

A [fibre tip](/jek/docs/jekray/free-space/fibre-tip/) takes in the overlap of the scattered field with its mode. Where the cone comes to a focus on the tip, the overlap is taken 30 Rayleigh ranges of the mode back from the tip, where the rays are apart.

### The picture

**Draw the scattered light in every direction** shows the fan: 48 rays in the bench plane, and in the 3D view 84 more above and below it. Each is as bright as the pattern is along it, so the forward and back lobes show, and light polarised in the bench plane shows the gap along its polarisation. A colour the particle scatters less of is drawn fainter: a small sphere's 700 nm light has a tenth of the power of its 400 nm light, and is drawn at about half the strength. All of it is drawn far brighter than it is, as by its power it would not show beside the beam. The fan is a picture. No reading uses it.

### The scattered field

**Draw an estimate of its scattered field**, under **Scattered light on the bench** on Setup, draws the scattered light as the [diffracted field](/jek/docs/jekray/getting-started/) is drawn: on the 2D bench as a glow, and in the 3D view as glowing light. It has a colour ramp of its own, so it can be told from the beam where the two overlap. On the dark bench it runs from navy through blue and cyan to near white, and on the light bench from pale cyan through blue to navy. The beam's field keeps its own colours, and the ramp differs from them in blue and in lightness, so the two stay apart for colour-blind eyes too. It is off unless you turn it on, and it is saved with the bench.

While the field is drawn, the particle's fan and its cones' rays are drawn at 30% of their usual strength, so they do not clutter the glow. They stay faintly visible because they still show where the light goes past a part. With the field off they are drawn as before.

It is worked out from the pattern the plots show. Along each direction the irradiance at a distance $$r$$ is the power scattered into a unit solid angle there, $$dP/d\Omega$$, over $$r^2$$. Each direction stops at the first part it meets, found by probe rays traced one step as for the cones: 720 directions in the bench plane, half a degree apart, and a grid over the sphere every 5 degrees for the 3D view. The 3D view adds the irradiance up along each line of sight and stops where the line meets a solid part.

Past a part that passes the light on, such as a lens or a window, the picture is drawn from the cones' rays, which the trace follows on to whatever stops them. Each ray stands for a tube of light: at the particle it is the ray's solid angle times $$r^2$$, and further on it is bounded by the ray's neighbours in its cone, the next ring out and the next spoke round, taken square to the ray. The irradiance is the ray's power, with what the faces took from it, over its tube. Where the light enters the part this is what the $$1/r^2$$ picture has there, so the two join. Past a part that turns the light, the tube is cut square to its new way, so a lens that bends a ray by an angle $$\theta$$ makes it $$\cos	heta$$ as bright across. On the bench it is drawn in the strips between the rays of the two spokes nearest the bench plane, and in 3D each ray is a soft ribbon as wide as its tube. It is an estimate of where the light goes and roughly how bright it is, from the rays' geometry. It is not a diffracted field: at a focus it is as narrow as the rays make it (no narrower than 0.02 mm), and a ray whose tube widens more than 20 times, its neighbours having gone another way, ends there.

The scattered light is a millionth of the beam or less, so it has a scale of its own, and the beam is drawn as it would be without it. It is the Scattering tab's **Scale**, the one the figure is drawn on: Linear, or Logarithmic over 30, 40 (the default), 60 or 90 dB. Changing it draws the picture again without solving or tracing anything. The top is the strongest direction's irradiance at a hundredth of the field's reach, where the reach is twice the distance to the farthest part that catches light, between 25 and 250 mm. On a log scale the picture goes out to where the strongest direction meets the bottom of the scale: a third of the way to the reach at 30 dB (about 10 mm in the scattering example), and 10 and about 300 times the reach at 60 and 90 dB, so a deep scale shows the faint light far out. A bench saved before these choices keeps 40 dB, which ends at the reach itself. Linear runs from nought to the top, out to the reach. In 3D the light along a line of sight falls as $$1/b$$ with its distance $$b$$ from the particle, so the log scale spans half the dB (15, 30 or 45, and 20 for the older 40) and the light reaches as far. The key says which. The tab gives the scale's top in W/mm², with the ramp the bench draws it in. In 3D the key at the bottom left gives a second scale under the beam's, for the particle's scattered light along the line of sight, in W/mm, and pointing at the glow reads the scattered light along that line and its brightest irradiance. The 2D bench has no key for either field.

It is an estimate:

- It is the intensity alone. The scattered light's fringes with the beam are a wavelength apart, too fine to see at any zoom of the bench.
- It is the far field alone. It holds from a few wavelengths out, a few micrometres, and is wrong closer to the particle than that.
- A direction's stop is that of the nearest probed direction, so a part's edge is drawn to within half a degree on the bench and 5 degrees in 3D.
- Past the first part it is the rays' geometry, with no diffraction, and only where a cone goes: light a part passes on outside every cone is not drawn.
- It is a picture. No reading uses it.

### The radiation pattern in 3D

**Draw its radiation pattern in 3D**, under **Scattered light on the bench** on Setup, draws a see-through surface about the particle in the 3D view. Its distance from the particle in each direction is the scattered intensity that way against the strongest, so a lobe twice as long scatters twice as much. A small sphere draws a doughnut whose hole points along the polarisation, and a rod's lobes turn with its tilt and its angle on the bench. The scale is always linear, whatever the **Scale** above it is set to.

The surface is drawn from the pattern over every direction, 49 steps from straight up to straight down by 96 round, in the scattered field's colours, brighter where it reaches further. A part in front of it hides it. Its largest radius is five times the particle's sign: about 180 pixels close in, and never more than 5 mm on the bench when you zoom out. It follows a sweep step by step. It is off unless you turn it on, it is saved with the bench, and it needs **Send its scattered light to the parts** on. The 2D bench does not show it. It is a picture: no reading uses it.

The cones are drawn as rays. With **Fade weak rays and beams** on they are drawn at the faintest step that shows, dimmed by their colour as the fan is, because by power they would not show beside the beam at all. The 2D bench draws the two spokes of each cone nearest the bench plane, and the 3D view draws every ray.

## Inside a cavity

A particle between two concave mirrors scatters some of its light along the cavity's axis. The cavity takes that light up, sends it round and brings it back, built up by its finesse, and the particle scatters it again. JEKray solves this directly in the cavity's own modes.

The modes are the Hermite–Gauss modes HG<sub>mn</sub> of the cavity's own beam parameter, which the Cavity card shows. Each has its round-trip factor, $$\lambda_{mn} = \lambda_{00}\, e^{-i(m G_x + n G_y)}$$, with $$G$$ the round-trip Gouy phase. $$\lambda_{00}$$ comes from the cavity's steady state, so the lock and its detuning are in it. The particle emits into each mode by reciprocity:

$$\delta a_{mn} = \frac{i\omega}{4}\, \overline{u_{mn}(\mathbf r_p)} \cdot \mathbf p$$

where $$u_{mn}$$ is the mode's field per root watt at the particle and $$\mathbf p$$ the dipole that gives the particle's far field straight ahead (for the forward wave) or straight back. Carried round, every mode brings its share back to the particle as a wave along the axis each way. The particle's far field ahead and behind is linear in the light on it, so the light that comes back is one small linear solve that holds every round trip at once. Mie, the dipole array and the single dipole all take it. The dipole array needs four extra solves, one for a unit wave along the axis each way in each polarisation.

A mode is kept while its field at the particle squared, times its build-up $$|1/(1-\lambda_{mn})|^2$$, is at least 10⁻⁶ of TEM₀₀'s, up to m + n = 12. On the axis at a finesse of 30 that is 28 modes; 0.3 of the mode's radius off it, 48; at a finesse of 3000, 7. Light outside the kept modes leaves after one pass.

The Scattering tab gives how far the particle moves the cavity's resonance and how much it widens it, in linewidths and in kHz. The particle's far field, its scattered power and its extinction include the light that came back. The detectors behind either mirror read the cavity with the particle in it. The particle's light along the axis is the cavity's own, so it is cut from the cones the particle sends out.

The cavity's steady state is solved without the particle, then the particle in that light. Its light changes the cavity's light by a few parts in a million here, so the first order is enough.

A cavity is taken as degenerate when, for some q up to 6, the modes q orders above TEM00 resonate within three linewidths of it: q times the round-trip Gouy phase $$\Gamma$$, either way, within $$3 \times 2\pi/F$$ of a whole number of turns, $$|q\Gamma - 2\pi p| < 6\pi/F$$. Confocal, concentric and flat cavities are degenerate, and so is any cavity of low finesse near those. Their transverse modes share resonances, so they are not taken one by one: such a cavity is solved in its pupil instead (below). The validation case's own cavity (finesse 30, Gouy phase 1.855 rad) has its third modes 0.72 rad from TEM00, outside three linewidths (0.63 rad), so it is solved.

### A degenerate cavity

This solve is an experimental feature, **Particles in degenerate cavities**, switched on from the account menu in JEKsuite. It also covers a cavity the mode solve takes whose transverse modes step by under 1 rad a round trip. With it off, such a cavity is not solved: the particle's returned light is taken once, and the Scattering tab says so. The mode solve above, for a stable cavity away from degeneracy, needs no switch.

In a concentric or confocal cavity, or one near them, the mirrors bring the particle's light back to it re-imaged: a concentric pair after every reflection, a confocal pair after every round trip. So JEKray solves it in the directions themselves. A 64 by 64 grid of directions over each mirror's cap, as the particle sees it, is the basis.

The bench's tracer traces every direction of the grid once round the cavity, during the trace, on the mirrors as they are: their shape, rims, coatings, and where they stand, tipped or rolled. It does the same from beside the particle, a micrometre each way. That gives the cavity's one-pass map: where each direction comes back, the path it took and what the mirrors did to its field. The rim cells are traced across, 4 by 4 rays each, so a cell the rim cuts counts for the share of it that comes back. The map is kept while the cavity and the particle stay where they are, and so are the returns followed through it and the cavity's own light as plane waves. The first solve of a 150 nm sphere by Mie takes about 30 s, half of it following 2.3 million returns; a solve that changes only the particle takes about 6 s.

Each direction's light is then followed through every return, until it fades or a rim takes it, on the map interpolated between grid directions. Where it comes back beside the particle, the map's change with that offset carries it on: where the ray lands and which way it goes to second order in the offset, and its phase to third, from the rule that a ray's path changes by its direction times the move of its ends. In the cells at a rim the map is carried out to the rim by a surface of second degree through the cells that bring light back. Against exact rays on a confocal cavity's mirrors, for a particle 2 µm off the axis, the phase agrees to 10⁻⁹ rad away from the rim and 2×10⁻⁴ rad in the rim cells. Each return is a plane wave at the particle, with the phase of its path. Where the cavity re-images exactly, a return comes back into the solid angle it left in. Short of that it comes back spread or gathered, and it is weighted by the square root of that change of solid angle, with a quarter turn of phase for each focal line the ray has passed. The map's change with direction and with offset is carried along each chain for this. Without the weight the sum over rays does not contain the cavity's resonance. The empty cavity's light sets the lock: for an exactly concentric cavity, from its own light at the particle, because its round trip is a shear with no mode; near degeneracy, from the steady state's TEM₀₀ with TEM₀₀'s Gouy phase taken off the round trip, and from the standing wave at the particle with the Gouy phase the forward light itself takes in the half trip by the far mirror taken off that. The particle's answer to all the returns is solved with them by GMRES in one or two iterations, by Mie, the dipole array or the single dipole. The detectors read the loaded cavity through the same factors as in the mode solve, from each leg's own light at the particle. The forward factor is the one that changes the power of all the forward light, the loop's and the light on its first pass, as the returns and the particle's own forward light do: in a concentric cavity each pass has its own shape, and a detector behind the far mirror reads them together. The cones toward the cavity's own mirrors are not sent.

The rays carry their phase between the mirrors and the rims are hard edges. That holds while the Fresnel number $$a^2/\lambda L$$ is large. Under 10 the Scattering tab says so.

Two ranges are not yet right, and the Scattering tab says so in each. A degenerate cavity more than 0.25 rad of round-trip Gouy phase from the one that re-images its light: the solve is checked to 0.2 rad (50 µm short of concentric with 90% mirrors), and the light at the particle is 2 to 7% out at 0.4 rad and 28% at 0.6 rad. A cavity outside the degeneracy test whose transverse modes step by under 1 rad a round trip: the modes above order 12 are left out, and the off-resonant part of the light at the particle has been found with the wrong sign at 0.70 rad.

An exactly concentric cavity transmits less than its mirrors allow, even empty: 0.633 of the light for a 20 µm focus between 10 mm mirrors at 90%. Its round trip images its centre onto itself, but a wavefront flat there comes back curved by $$4/R$$ more each time. An independent Fox–Li calculation gives the same 0.633.

## Validation

The [validation page](/jek/tools/jekray-validation.html) runs the Mie sphere against an independent calculation, and the dipole array's rod against an independent dipole calculation on a finer lattice. A dipole-array sphere agrees with Mie to about 1% at the default lattice for silica at 1550 nm.

Three more cases check the light on the bench against a Mie calculation that has no rays in it: the change in a detector's reading when a sphere is put in a wide beam, for silica and for gold; the slope of a split detector's signal as a sphere crosses a focus; and the share of the scattered power a lens of NA 0.5 collects ahead of the particle and at 90°. The position signal's slope also agrees with the closed form of Gittes and Schmidt for a Rayleigh sphere (*Optics Letters* 23, 7, 1998) to 1.1%.

A fourth case checks the split detector's slope in the NA 0.8 focus of the example bench. Its reference sums the focus as plane waves from the field on the lens's plane, scatters each wave by Mie theory and integrates the interference over each half of the collected cone. JEKray agrees with it to 0.6% for light polarised out of the bench plane and 0.5% for light polarised in it. The same script gives 4% to 6% more for an energy-keeping thin lens or an aplanatic lens in place of the bench's thin mask, so which ideal lens is meant matters more at this aperture than anything in the scattering.

A fifth case puts the sphere at the focus of a real lens, a plano-convex asphere in N-BK7 whose curved face is a hyperboloid (conic constant −n², 4 mm from its vertex to the focus, clear to NA 0.5). JEKray takes this focus from rays traced through the lens's two faces. The reference traces the same prescription itself and sums the focus as plane waves. With faces that reflect nothing, the focus's width, its peak irradiance, its field along the axis, the scattered power and the share a like lens collects agree to 0.2% or better, and the split detector's slope to 0.12%. With bare faces each traced ray takes its own Fresnel loss, and the peak falls by the factor the reference gives to 0.001%. With bare faces the beam behind both lenses keeps 0.829 of the coated bench's power against the reference's 0.834.

A sixth case is a retro-reflected focus. A lens focuses the beam onto the sphere, a like lens recollimates it and a flat mirror that reflects half sends it back to refocus on the sphere. Moving the mirror over half a wavelength moves the standing wave across the sphere. The reference sums the two foci as plane waves and scatters both by Mie theory. At NA 0.8 the irradiance, the scattered power and the extinction agree with it to 0.3% of their largest value at every step, the change on a detector behind the mirror and on one on a 50/50 plate's return port to 0.6%, and both split detectors' slopes to 3%. At a gentle focus the Gaussian beam agrees to 2%, and the slopes to 3.5%.

A seventh case puts the sphere inside a Fabry–Perot cavity of two 25 mm mirrors 10 mm apart, at an antinode, a node, a quarter of the way between and off the axis. The reference is a Fabry–Perot written in Python in the cavity's Hermite–Gauss modes, checked against the textbook shift and widening of a resonator to 0.08%. The resonance's shift and widening agree with it to 0.01% for a Mie sphere and the single dipole, and to 1.3% for the dipole array. The scattered power agrees to 0.03%. The light through the far mirror agrees to 0.03% of its peak over a scan of three linewidths, and the particle's change in it to about 1%.

## Assumptions

<div class="dx-warn" markdown="1">
- With something [driven on the bench](/jek/docs/jekray/electronics/#on-the-bench), the particle is solved for the bench as it stands. In Steady state that is each driven part at its average setting, not the average of the particle's answers over the cycle. In Live and Slow motion the light's sidebands count as separate lights and do not beat at the particle.
- The particle and every part are in each other's far field. A part within a few wavelengths of the particle is not treated correctly.
- When the beam comes back on itself (a retro-reflector: a lens and a mirror behind the particle), the particle's own scattered light comes back the same way and is scattered again. The optics that return the beam return the scattered light: each direction of it comes back along the opposite direction, its field multiplied by the ratio of the returning beam's field to the going beam's at the focus, and it arrives at the image of the particle in the focus. The particle is driven by the beams and by that light, and this is repeated until the returned light changes by less than 1 part in 10⁷ (3 or 4 passes in the validation case). The far field, the scattered power, the extinction and the light on the bench all include it. A sphere by Mie theory takes the returned light's own far field each pass; a dipole array is solved again with the returned field added at every dipole, each solve started from the last answer (3, 2, 1 and 0 BiCGStab iterations for the rod of the validation case); a single dipole is driven by the returned field at its centre.
- A particle inside a two-mirror cavity is solved in the cavity's modes (see [Inside a cavity](#inside-a-cavity)) when the cavity is stable, unclipped, aligned and not degenerate, and in its pupil when it is degenerate or near it and brings the particle's light back to a focus on it. Anywhere else the light comes back to the particle more than once (a ring, a folded cavity, one that never re-images the particle, or returned light that goes on past the particle again), the Scattering tab says it is not modelled, and the readings take the scattered light back once only. Two arms of one laser sent in from either side are not a return.
- In a solved cavity the detectors take the loaded cavity to first order: each wave's change is projected on the empty cavity's wave and applied as a factor on it. Where a reading nearly cancels (the reflected port of a well-matched cavity at its resonance) its tiny change can be a few times off. A field worked out in a worker for a picture of the bench does not show the particle's change.
- Two particles do not light each other: each scatters the bench's beams alone.
- The beam that drives the particle is not made weaker by what was scattered. A detector that takes in the beam reads the loss through the interference above.
- Forces come from the Trap tab: the pull towards bright light is a small dipole's (rough past the sizes given in the [Screen's Assumptions](/jek/docs/jekray/free-space/screen/#assumptions)), the radiation pressure is Mie theory's for a sphere of the particle's volume. The force of the scattered field worked out here is not taken, and there is no torque.
- The scattered light is launched as if the particle were in air or vacuum. A particle inside a block of glass or water still gets its cross-sections, but its cones are not refracted out of the block correctly.
- Scattered light that has passed through a focus on its way (after a retro-reflector, or the image of the particle) takes the Gouy phase of each focus it passed. This is read from how the cone's spread across its rays has turned over between the particle and the face, so two line foci of the same way one after the other are taken as none.
- Where a cone meets a beam on a detector at an angle, each ray stands for its whole tube and the fringes across it are summed with it, so steep fringes add to nothing.
- A cone that lands on a detector only in part is added up over the face, with each ray's field carried a little past the cone's rim.
- A ray's field on a detector is geometric. It is right where the cone is many wavelengths wide on the face, as it is after a collimating lens or straight from the particle, and not at a focus.
- Between its rays a cone's field is the nearest ray's, with its phase carried on to second order. A cone that reaches a detector much smaller than its footprint has few rays on it, and its power there is then that of the nearest rays' tubes.
- With a gentle beam (NA up to 0.3) the interference uses the bench's Gaussian beam. Its phase is good to about the square of the beam's divergence, and the extinction is a small difference of large terms: for a particle off the waist of a focus of NA 0.15 it was 8% out in our tests, and for a collimated beam 0.1%.
- A Gaussian beam's transmission through a refracting face is its footprint's, each part of it at its own angle to the face and each polarisation shared out. Through two bare faces in a row it is the product of each face's average, where the light at one height meets both faces at related angles: behind the two bare aspheres of the validation case 0.6% low.
- A face's weak reflection reaches the particle only with **Follow weak reflections (ghosts)** on. It is then added to the light on the particle as a field. A collection lens whose flat face looks back at the particle through its own focus sends 4% of the beam back onto it, and the light on the particle is then a standing wave. Behind the bare asphere of the validation case it went from 0.68 to 1.41 times its value without reflections as that lens was moved by 0.1 µm steps, as a reflection of about 3.5% of the power predicts.
- A screen does not record scattered rays, and the diffracted field does not hold them. Read them with a photodetector.
- Scattered light coupled into a fibre tip is read at the tip. It does not travel on into a fibre network.
- A glass with no transmission table held, fused silica among them, is lossless.
- The dipole array is good to a few per cent while $$|m|kd$$ stays below about 0.5 and at least 10 dipoles span the smallest dimension. The tab says when a lattice is coarser than that. It converges slowly for metals and other indices far from the medium's, where its error can reach tens of per cent.
- Away from a steep focus the irradiance is good to about 1%: the light that cancels over the pupil is left out, and the rim's share is taken to its second order. This needs a pupil that is one smooth patch inside a smooth rim. For any other (a stop in the middle of the beam, a square opening) the pupil is sampled more finely instead, up to 384 samples across, and a note appears where that is not enough.
- A focus's plane waves are those of its pupil seen from the particle. This holds while the particle and its offset from the focus are much smaller than the distance to the pupil.
- A beam below NA 0.3 is one plane wave at the particle. That is rough when the beam's waist is not much wider than the particle.
- With the medium set to something other than the bench's, the wavelength in the medium is the one set but the focus is still the bench's.
- A dipole array runs in the background. Until it has finished, the bench shows the scattered light of the last run, moved with the particle.
</div>

## Settings

{% include jekray_params.html group="free" key="particle" %}

## Related

- [Photodetector](/jek/docs/jekray/free-space/detector/), which reads the scattered light and a particle's position.
- [Screen](/jek/docs/jekray/free-space/screen/), whose Trap tab also reads a trap for atoms.
- [Free-space optics: steep foci](/jek/docs/jekray/free-space/#steep-foci), for the vector field at a focus.
