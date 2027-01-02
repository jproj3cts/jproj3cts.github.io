---
layout: docs
title: Free-space optics
permalink: /jek/docs/jekray/free-space/
redirect_from: /jek/docs/jekray2d/free-space/
description: How JEKray traces rays, propagates Gaussian beams and the diffracted field, adds interfering light, and solves cavities.
---

<p class="dx-lead">Free-space light is worked out three ways, each building on the one before: exact rays, Gaussian beams carried along the rays, and the diffracted field propagated along the beams. This page sets out each model and its equations.</p>

## The light model

A bench is worked out in one of the three, chosen in the **Settings** menu: **Rays**, **Gaussian beams** or **Diffracted field (slower)**. The one chosen is drawn and is what every part reads, so the picture and the numbers never come from different models.

| | Rays | Gaussian beams | Diffracted field |
|---|---|---|---|
| Lasers | a fan of rays each | a beam each, its axis ray not drawn | the beam's field, propagated |
| Lamps and LEDs | rays | rays, added as power | rays, added as power |
| Photodiode, QPD | ray hits as power | the beams' fields over its face | the field over its face |
| Screen | ray hits, binned as fields | the beams' fields across it | the field's map, the Diffraction and Trap tabs |
| Camera | ray hits, a pixel each | the beams' fields over each pixel | the field's map over each pixel |
| Fibre tip, horn | not read | mode overlap with the beams | mode overlap with the field |
| Spectrometer | ray hits | the beams | the field through the entrance; lamps' rays |
| Light through a cavity | each pass, as rays | its steady state, from the beams' passes | its steady state, on the field's grid |
| Particle, trap | not read | not read | read |

A part that has no reading in the model chosen reads nothing and says so in its readout, with the model that reads it; it never takes another model's figure. In **Rays**, a laser's light reaching a photodiode or a camera by two paths (a split beam brought back together) is not read, and the readout says why: the fringe between the paths depends on their phases, which rays do not carry to the face. A lamp's light by two paths adds as power there, as it does.

A bench saved with the old ticks (rays, envelope and field each on or off) opens in the model it was showing: the field if that was ticked, else the beams if the envelope was, else rays. A photodiode's old **Read the light from** setting is no longer read.

<div class="dx-warn" markdown="1">
- Lamps and LEDs are traced as rays in every model, and their rays add as power where they land: a lamp's light has no field on the bench, so it makes no fringes.
- A particle's scattered light on a photodiode is added to the field there with its interference against the Gaussian beams of its laser.
</div>

## Accuracy

How finely the light is worked out is one choice for the bench too, in the **Settings** menu: **Draft**, **Normal**, **Fine** or **Custom…**. Normal is what a bench has always had. The choice changes the numbers that are the model's resolution, never its physics.

| | Draft | Normal | Fine |
|---|---|---|---|
| A source's rays (a lamp's rays in all) | 6 (250, a flat lamp 90, an LED 100) | 11 (500, 180, 200) | 22 (1000, 360, 400) |
| A fibre tip's rays | 3 | 5 | 10 |
| Field grid points, a source's and a fibre tip's | 128 | 256 | 512 |
| Power floor | 1% | 0.1% | 0.01% |
| What the engines choose for themselves: a screen's field map, the 3D view's volume, a steep focus's pupil, a particle's dipoles (when automatic) and the cone of its scattered light, a cavity's scan | half | as always | twice |

A part's **Rays** or **Grid points** set by hand in its panel stay as set whatever the accuracy. So does **Interactions per ray**, how many surfaces a ray may meet, which is in the **Custom…** window with the **Power floor**. Light that falls below the floor is not followed. Where a detector, a camera or a screen reads nothing because of it, its panel says so with the power that would arrive, and a scan names the steps it happened at. A count that still follows the bench is dimmed in the panel. To give a source's grid back to the bench, choose **Bench** in its **Grid points**; to give its rays back, empty the box. A new part is placed at the bench's accuracy. On a bench saved before this choice, a count at Normal's own figure follows the bench and any other count is taken as set by hand.

**Custom…** opens a window with each of these on its own: the rays (a quarter to four times Normal's), the field grid (128 to 1024 points), the power floor, and each sample count in the last row of the table (a quarter to four times). It opens on the level the bench is at; the first change makes the bench Custom, and **Start from Draft**, **Normal** or **Fine** fills it from a level. A Custom bench keeps its settings in its file.

Draft is for a quick look while a bench is laid out, Fine to check that a figure has settled. A slit's diffracted light read 200 mm on by a 1 mm photodiode reads 0.808, 0.840 and 0.849 mW at the three levels: each step closer to the last. The notes that ask for a finer field (detail finer than the grid, light filling it) point to **Fine** while the source follows the bench, and the banner shown while a large field is worked out offers **Draft**. Following weak reflections is its own setting: it changes which light is followed, not how finely.

## Rays

### Geometry

Every element has its own frame. Its surfaces are sag curves in that frame (see [Concepts](/jek/docs/jekray/concepts/#surfaces)): conics with aspheric and odd terms, cut to their apertures. A ray is a point and a direction. The tracer finds where it meets each surface exactly: in closed form for a plane or a conic, and by iterating on the sag for aspheres. There is no paraxial approximation in the geometry.

### Refraction and reflection

At a surface with unit normal $$\hat n$$ between media of index $$n_1$$ and $$n_2$$, a ray with unit direction $$\hat d$$ refracts by the vector form of Snell's law. With $$\eta = n_1/n_2$$ and $$\cos\theta_i = -\hat d\cdot\hat n$$:

$$
\hat d_t = \eta\,\hat d + \left(\eta\cos\theta_i - \cos\theta_t\right)\hat n, \qquad
\cos\theta_t = \sqrt{1 - \eta^2\left(1 - \cos^2\theta_i\right)}
$$

Where the root is imaginary the light is totally internally reflected, $$\hat d_r = \hat d + 2\cos\theta_i\,\hat n$$, and both polarisations keep their power with the phases the Fresnel coefficients give.

### Fresnel coefficients

A bare surface reflects the amplitudes

$$
r_s = \frac{n_1\cos\theta_i - n_2\cos\theta_t}{n_1\cos\theta_i + n_2\cos\theta_t}, \qquad
r_p = \frac{n_1\cos\theta_t - n_2\cos\theta_i}{n_2\cos\theta_i + n_1\cos\theta_t}
$$

in the parity convention for p (see [Concepts](/jek/docs/jekray/concepts/#polarisation)). The reflected light becomes a branch of its own, so ghosts and back-reflections can be followed (**Follow weak reflections** in the **Settings** menu). Its loss always counts against the transmitted light.

### Coatings

A surface can carry:

- an AR coating or a set reflectance $$R$$, reflecting $$\sqrt{R}$$ in amplitude;
- a coating over a band of wavelengths, bare glass outside it;
- a thin-film stack, worked out by the characteristic-matrix method. Each layer is a published film with its own n(λ) and absorption, a metal, or a fixed index that is the same at every wavelength; the films and their sources are under [Coating designer](/jek/docs/jekray/jekfilm/#layers). A stack saved with fixed indices keeps them.

For the stack, each layer of index $$n_j$$ and thickness $$d_j$$ contributes

$$
M_j = \begin{pmatrix} \cos\delta_j & i\sin\delta_j/\eta_j \\ i\,\eta_j\sin\delta_j & \cos\delta_j \end{pmatrix}, \qquad
\delta_j = \frac{2\pi n_j d_j \cos\theta_j}{\lambda},
$$

with $$\eta_j = n_j\cos\theta_j$$ for s and $$n_j/\cos\theta_j$$ for p, and $$n_j\sin\theta_j$$ the same in every layer. With $$M = \prod_j M_j$$ and $$(B, C)^T = M\,(1, \eta_\text{sub})^T$$, the stack reflects

$$
r = \frac{\eta_0 B - C}{\eta_0 B + C}.
$$

and passes

$$
t = \frac{2\eta_0}{\eta_0 B + C}
$$

(for p, times $$\cos\theta_0/\cos\theta_\text{sub}$$), scaled by $$\sqrt{n_\text{sub}\cos\theta_\text{sub}/(n_0\cos\theta_0)}$$ so that $$|r|^2 + |t|^2 = 1$$. The phases of both are kept: a coated mirror in an interferometer or cavity shifts the fringes as a real one does, and light through a coated face at a slant comes out with s and p retarded against each other, as through a real beamsplitter or AR coating.

Every face's amplitudes come from one place: the bench's rays, its diffracted field and focus, the [lens designer's polarisation trace](/jek/docs/jekray/lens-design/#polarisation-and-coatings) and the [RF designer's reflections](/jek/docs/jekray/rf/) all take the same numbers, so they cannot disagree.

### Glass

Indices come from catalogue Sellmeier coefficients:

$$
n^2(\lambda) - 1 = \sum_{i=1}^{3} \frac{B_i\,\lambda^2}{\lambda^2 - C_i}, \qquad \lambda \text{ in µm}.
$$

The group index $$n_g = n - \lambda\,\mathrm{d}n/\mathrm{d}\lambda$$ sets group paths: pulse delays, and how a laser's line washes out fringes. A material can also carry absorption, and a table of $$n$$ and $$k$$ against wavelength.

### Polarisation along a ray

Each ray carries a Jones vector. Every surface multiplies it by its coefficients, and thin polarisation elements by their matrices. Written in the basis $$(E_p, E_s)$$, a waveplate of retardance $$\Gamma$$ waves with its fast axis at $$\theta$$ from p is

$$
J(\theta, \Gamma) = \begin{pmatrix} \cos^2\theta + e^{i2\pi\Gamma}\sin^2\theta & \left(1 - e^{i2\pi\Gamma}\right)\cos\theta\sin\theta \\ \left(1 - e^{i2\pi\Gamma}\right)\cos\theta\sin\theta & \sin^2\theta + e^{i2\pi\Gamma}\cos^2\theta \end{pmatrix},
$$

and an ideal polariser is the projector onto its axis. A Faraday rotator turns the field the same way *in the lab* whichever way light crosses it. In the ray's own basis that is $$+\beta$$ or $$-\beta$$, by the direction of travel against the field and the parity of the ray's p axis. That makes it non-reciprocal, as it should be.

### Optical path

Each ray accumulates its optical path $$L = \sum n_i \ell_i$$, plus any phase a surface adds: a coating's, a chirped mirror's group delay dispersion, a mask's delay. Rays of one source, one wavelength and one path make up a sampled wavefront. At a screen, rays arriving from one launch add as fields:

$$
E = \sum_k a_k\, e^{i k_0 L_k}, \qquad I = \vert E\vert ^2,
$$

with each cross term weighted by the source's coherence $$\gamma(\Delta L)$$ (see [Concepts](/jek/docs/jekray/concepts/#launches-and-coherence)). Before the fields are added, each beam is laid onto the screen's bins, which stops fringes aliasing against the spacing of the rays.

## Gaussian beams

### The beam parameter

A Gaussian source launches one reference ray down its axis, carrying the complex beam parameter

$$
\frac{1}{q} = \frac{1}{R} - i\,\frac{\lambda}{\pi n w^2}, \qquad q = z + i z_R, \qquad z_R = \frac{\pi n w_0^2}{\lambda}.
$$

At each surface the tracer works out the local ray-transfer matrix in the bench plane, and the beam parameter follows

$$
q' = \frac{A q + B}{C q + D}.
$$

Out of the plane the matching sagittal matrices carry a second $$q$$, so a beam through tilted optics or a cylindrical lens becomes astigmatic as a real one does. The beam's radius is $$w(z) = w_0\sqrt{1 + (z/z_R)^2}$$, and its Gouy phase is $$\arctan(z/z_R)$$.

### Branches

Wherever the reference ray splits, the beam branches. A beam wider than the element it meets is also split there: the part that lands on the element goes through it, and the part that misses carries on past. Each part keeps its share of the power as the Gaussian lands, so a half-blocked beam is half-blocked. A lens or a mirror that less than 1% of the beam lands on does not split it: the beam is sent on through it, or off it, whole, and the line under the part's name says that most of the beam misses it. (In the diffracted field what lands on it goes on, and the light that goes round it is not followed.)

What misses is what lies outside the element's outline along the beam. A lens met at a slant or on its edge hides what its faces and its rim cover, and a curved mirror met edge-on and a lamp's body what they cover. Where the faces would take less than about a hundredth of the beam, the element is met by its outline alone.

A part made of several faces (a prism, a beam splitter cube, a crystal, a corner cube) is met as one. Each face is carried along the beam onto its cross-section and takes the light that comes to it before any other face of the part, and what lies outside them all goes past. Inside the glass the same holds for the faces the light can leave by, so a beam at the edge of a prism leaves by the two faces that meet there. Two mirrors standing edge to edge in one plane each take their own share. Light a cut has left dark stays dark: each branch keeps the shadows of the cuts it has taken, scaled with its width across and up (past a cylindrical lens the two differ), turned and mirrored with it at each part and turned over past a focus, and the next part takes its share of the light that is left. A beam that comes round a loop, a cavity's, back to the part that cut it is taken to have filled out again, as a cavity's mode does, and is cut there each time round.

### Beam quality and higher-order modes

A beam with $$M^2 > 1$$ is a Gaussian Schell-model beam: an incoherent sum of the Hermite–Gauss modes of its embedded Gaussian, whose width is $$1/M$$ of the real beam's. The modes are weighted

$$
p_m = (1 - \kappa)\,\kappa^m, \qquad \kappa = \frac{M^2 - 1}{M^2 + 1},
$$

in each direction, which makes the beam's $$M^2$$ exactly the one set.

A source can instead launch a Hermite–Gauss mode $$\mathrm{HG}_{mn}$$ or a Laguerre–Gauss mode $$\mathrm{LG}_{pl}$$. Either is carried as a *coherent* sum of Hermite–Gauss modes, each with its own Gouy phase $$(m + n + 1)\arctan(z/z_R)$$, so a cylindrical-lens mode converter turns LG into HG as it does in the lab.

### Beams through turned optics

A part tipped or rolled out of the plane (a cylinder at $$30°$$, a curved mirror tipped and turned) couples the beam's two axes, and the beam is no longer two $$q$$'s, one across and one up. It is then carried as a complex symmetric $$2\times2$$ matrix $$Q$$ (Arnaud's general astigmatic beam), its field

$$
E \propto \frac{1}{\sqrt{\det Q}}\,\exp\!\left(-\frac{ik}{2}\,\mathbf r^{\mathsf T} Q^{-1}\,\mathbf r\right)
$$

over $$\mathbf r = (x, y)$$ in the beam's own axes. Each part's $$4\times4$$ ray matrix comes from rays traced through its real surface in 3D, through its tip and roll, with the cross terms kept: a thin part takes $$Q \to (A\,Q)(C\,Q + D)^{-1}$$, with $$D = A^{-\mathsf T}$$, and free space adds $$L/n$$ to its diagonal. With every part upright, $$Q$$ is diagonal and the beam is the two $$q$$'s as before. A photodiode or fibre tip rebuilds the field from $$Q$$, with the Gouy phase each axis has gathered on its way, so two arms of an interferometer with different optics in them interfere as they should, and the 3D view draws its ellipse, turned as it is.

Higher-order modes ride in the beam's own principal frame, each axis's Gouy phase gathered over every stretch of free space (which is what turns one mode into another). Each part is taken as a stretch along its own axes, a turn or mirror, and a lens. Where a part with axes of its own meets a beam that is round, or lined up with it already, the Hermite–Gauss sum is turned into the part's frame: exactly, order by order, after the Gouy phase so far is folded into it. A part that turns or mirrors the image carries the frame with it. So an $$\mathrm{HG}_{10}$$ beam through a converter rolled $$45°$$ leaves as $$\mathrm{LG}_{01}$$, and a Dove prism rolled $$\rho$$ turns a mode by $$2\rho$$. A beam twisted by parts at odd angles to each other has no such frame: its arrival is marked, and a photodiode or fibre tip says its modes are only roughly placed.

A cavity whose parts turn the beam's axes is solved from its $$4\times4$$ round trip $$M$$. Its eigenvalues come in pairs $$\lambda, 1/\lambda$$; with $$s = \lambda + 1/\lambda$$,

$$
s^2 - \operatorname{tr}(M)\,s + b - 2 = 0, \qquad b = \tfrac12\left(\operatorname{tr}(M)^2 - \operatorname{tr}(M^2)\right),
$$

and the loop is stable when both $$s$$ lie in $$(-2, 2)$$: $$\lambda = e^{\pm i\theta}$$, $$\theta$$ each axis's round-trip Gouy phase. The mode is $$Q = X\,Y^{-1}$$ from an eigenvector $$[X; Y]$$ of each pair, taken so the beam is confined. Its widths along its own axes, its waists, its turn and its mode matching follow from $$Q$$.

## The diffracted field

The diffracted field is worked out by *physical optics propagation*: a sampled field travels along each branch of the beam tree, with a pilot Gaussian beam (the branch's own $$q$$) travelling alongside to carry the fast-varying part analytically.

### Round fields

Most benches are slices through round systems, so a beam on axis is a figure of revolution, a radial profile $$E(r)$$. Its diffraction is a Hankel transform, done with the quasi-discrete Hankel transform (Guizar-Sicairos and Gutiérrez-Vega, JOSA A 21, 53, 2004).

- **Within the pilot's Rayleigh range**, the field is held against a plane and moved by the angular spectrum:

  $$
  E(r, z) = \int_0^\infty \tilde E(\rho)\, e^{-i z\sqrt{k^2 - (2\pi\rho)^2}}\, J_0(2\pi\rho r)\, 2\pi\rho\, \mathrm{d}\rho.
  $$

- **Outside it**, the field is held against a sphere centred on the pilot's waist and moved through the waist with one Fresnel transform, which rescales the grid:

  $$
  E(r_2, z) \propto \int_0^\infty E(r_1)\, \exp\!\left(-\frac{i k (r_1^2 + r_2^2)}{2z}\right) J_0\!\left(\frac{k r_1 r_2}{z}\right) r_1\, \mathrm{d}r_1.
  $$

Only the residual phase against the reference is sampled. A tight focus and a long collimated leg then both fit on a few hundred points.

### Surfaces as phase screens

At a surface, the field takes the phase the *real* surface adds. Rays are traced through it in three dimensions, along the pilot wavefront's normals. That is possible because every element is a figure of revolution about an axis in the plane. Their optical paths between a plane before the surface and one after it form a phase screen, and where they land sets the aperture. The paraxial part of that phase is handed to the pilot through the surface's ABCD matrix. What is left is the aberration, sampled on the new grid.

### Two-dimensional fields

Where tilts or decentres break the round symmetry, the field is sampled on a 2D grid instead. The Fresnel kernel is separable, so each axis keeps its own pilot, waist and grid. An astigmatic beam can then focus in x and y at different places without the grid blowing up. In 2D, each sample carries its own polarisation through its own Fresnel, coating or waveplate matrix.

### The field out of the plane

The diffracted field follows the bench in 3D. Each surface's phase screen is traced through the part as it stands (raised, tipped or rolled, met above or below its centre), so a rolled cylinder's diagonal curvature is in the field as it is in the beam. The field's light is carried along each leg's full length in 3D, a periscope's vertical leg included. A part that turns the image a quarter (a periscope that turns the beam) has the field's grid transposed first, and a smaller turn (a Dove prism rolled) is sampled through its whole $$2\times2$$ map of positions. Polarisation is taken in each beam's own axes either side. An iris or edge clips the light where it passes, above or below the centre too. At a screen, a photodiode or a fibre tip, the field lands where the beam does, on a tipped face as the face itself sees it.

### Steep foci

Near a focus reached at high numerical aperture, the paraxial step fails twice over. Its quadratic phase is not the sphere the light converges on, and it has no field along the axis. There the field is summed directly by the Rayleigh–Sommerfeld integral, from the pupil to each point on the screen:

$$
E(P) = \frac{i}{\lambda} \sum_Q U(Q)\, e^{-ik(r - \rho)}\, \frac{z}{r}\, \frac{1}{r}\, \Delta A,
$$

where $$r$$ is the distance from the pupil point $$Q$$ to $$P$$, $$\rho$$ its distance to the focus, and $$U$$ the full vector field at $$Q$$ with the converging sphere taken off. This is the integral Richards and Wolf simplify, without their approximations, so aberrated and tilted foci come out too.

### Where branches meet

Branches of one launch share a source, a wavelength and a polarisation, so where they overlap their fields add:

$$
\mathbf{E} = \sum_b u_b(x, y)\, \mathbf{J}_b,
$$

with $$u_b$$ the branch's spatial profile (unit power, every propagation phase in it) and $$\mathbf J_b$$ its Jones vector from the tracer, conjugated to the field's convention. Zoomed in below about 50 µm, the bench samples the field on every pixel, so standing waves and crossing-beam fringes show.

## What a screen reads

A screen records the rays and the field arriving on its face. From the field it gives an irradiance map, the point spread function and the MTF:

- **For a round pupil**, the Hankel transform, which is the true 2D PSF;
- **Otherwise**, the tangential line spread function.

The Strehl ratio is the peak against the highest peak the same light could reach at the screen, $$\max_{b}\,\left\vert \int E_0\, e^{i b r^2} \mathrm{d}A \right\vert ^2 / (\lambda d)^2$$, with $$E_0$$ the field leaving the last surface when every surface’s aberration is taken out and $$b$$ the curvature put on it (one in the plane and one out of it for a 2D field). For a flat wave filling an opening at the last surface this is the classic $$\left(\int \vert E\vert \,\mathrm{d}A / \lambda d\right)^2$$. It can therefore read a little under 1 at the focus of a perfect lens whose opening stands well before it and is small ($$a^2/\lambda f$$ about 2 or less): a slightly stronger lens would image the opening smaller and light the screen's middle more. A 1 mm iris 50 mm before an f = 200 mm lens reads 0.98 for that reason. Near a focus the peak is taken as the same kind of sum over the last surface's field, so that both sides share one arithmetic. Further from it the phase of that sum turns by more than half a turn from one sample of the grid to the next, and the peak is the propagated field's as it stands. On grids of 128, 256 and 512 points the ratio agrees with a defocused Gaussian beam's closed form, $$(\lambda d/\pi w w')^2$$ for a beam of radius $$w$$ at the last surface and $$w'$$ at the screen, to 0.5%, from 1 at the focus down to 5×10⁻⁷.

Fibre tips and photodiodes read the same arriving field: a fibre by its overlap with its own mode, a photodiode by $$\vert E\vert ^2$$ over its area. See their element pages.

## Cavities

A cavity is found from the light's own path. Along the reference ray's branches, the events are listed (which surface, reflected or transmitted, from which side). A loop is the shortest run of them that repeats twice. One inside a single lens, window or prism that keeps less than half its light each time round is a ghost, followed as such and not as a cavity. Each loop gets its own axis, the ray that closes on itself, and round-trip matrices in and out of the plane, $$\begin{pmatrix} A & B \\ C & D \end{pmatrix}$$. The cavity is stable when $$\left\lvert \tfrac{A + D}{2}\right\rvert  \le 1$$. Its mode is the beam that reproduces itself, $$q = (Aq + B)/(Cq + D)$$. Its free spectral range is $$c / L_\text{rt}$$ for a round-trip optical path $$L_\text{rt}$$.

The field engine solves the steady state rather than adding round trips one by one. With $$T$$ the round trip as one linear operator on one grid, and $$b$$ the injected field, the circulating field satisfies

$$
\left(1 - e^{i\delta}\,T\right) x = b
$$

at round-trip detuning $$\delta$$. That is solved in a Krylov space built from $$b$$, for every detuning a scan needs at once. The same space holds the cavity's own leading modes: its Ritz values are their round-trip losses and frequencies. For a cavity cut by its mirrors' edges, this is Fox and Li's iteration done all at once. Such a mode loses more a round trip than the coatings take, so once it is solved the Cavity card's finesse, linewidth, build-up and power kept a round trip are those of the mode with the strongest line, and a row under them gives the figures from the coatings alone.

A laser with a line of its own drives the cavity with its line, and the circulating power is averaged over it.

In **Gaussian beams** the same equation is solved without a grid. The tracer follows the light round as a beam a pass, $$g_0, g_1 = T g_0, g_2 = T g_1 \ldots$$, until a pass falls below the power floor or the interaction limit. So $$T$$ is known on every pass but the last, and $$x$$ is found as a sum of passes, $$x = \sum_k y_k\, g_k$$, the passes held against each other as fields on a plane across the loop. Each pass's light, and all it sends on through the mirrors, then counts by its $$y_k$$ wherever it is read: on a photodiode, a screen, a camera, a fibre tip or a spectrometer. The Cavity card's **Resonance** setting holds in both models: locked, the laser is put on the strongest resonance; as built, the lengths and the wavelength have it.

Two mirrors of reflectance $$R$$ that lose nothing pass all of a matched beam on resonance and $$\left(\tfrac{1 - R}{1 + R}\right)^2$$ of it half way between two resonances. A cavity whose passes walk away from each other, by a mirror tilted a hundredth of a degree say, may not be settled by the passes followed. What is read is then the passes alone, and the readout and a scan say that the light still going round is left out.

### Misaligned cavities

A mirror turned in the bench plane or tipped out of it, or a beam sent in off the cavity's axis, leaves the reference ray missing itself after one round trip: it comes back offset by $$\boldsymbol\delta$$ in position and slope, across the beam and up it. The cavity's own axis is the ray that does close, the fixed point of the round trip with its $$4\times4$$ matrix $$M$$ (in position and reduced slope, both ways):

$$
\mathbf v = (1 - M)^{-1}\,\boldsymbol\delta.
$$

For a flat mirror and a concave one of radius $$R$$, the curved one tipped by $$\alpha$$ moves the axis $$R\alpha$$ up, parallel to the beam: it runs through the mirror's centre of curvature, square to the flat one. The cavity's panel gives the axis's offset and tilt from the input beam, across and up, and how far it moves at the loop's start for each mirror turned or tipped by 1 µrad, from the same matrix: a mirror turned by $$\epsilon$$ kicks the light leaving it by $$2\epsilon$$, and that kick, carried round the rest of the loop, moves the axis by $$(1 - M)^{-1}$$ times it.

Mode matching counts the offset and the tilt between the input beam and the cavity's mode on its own axis, both ways. For two beams of the same waist $$w_0$$ offset by $$a$$ and parallel, the share of the light in the mode is $$e^{-a^2/w_0^2}$$.

The field engine follows the misalignment too. Each round trip it carries the field on along the reference ray, then moves and tilts it by the ray's own miss $$\boldsymbol\delta$$ back into the first pass's frame (moved by the Fourier shift theorem, so nothing is lost to resampling), so the light walks round the loop as it does in a real cavity and settles on its axis. That takes the full two-dimensional field, which a misaligned cavity always uses. Locked to its strongest line, it transmits the share of the light in that line's mode; the rest is in modes off resonance. The grid sets how close it gets: for the cavity above, misaligned by $$a = 0.5\,w_0$$, 256 samples come within 1% and 512 within 0.3%.

### Gain

A gain medium in a loop makes a laser. Its small-signal gain against the round-trip loss says whether it lases. Above threshold, each gain sheet saturates as a homogeneous medium does with every pass at once (Rigrod 1965):

$$
\ln G = \ln G_0 - \frac{(G - 1)\,S}{P_\text{sat}}, \qquad P_\text{sat} = \frac{I_\text{sat}\,\pi w^2}{2},
$$

where $$S$$ is the power entering it summed over its passes, and $$w$$ the cavity mode's radius there. The power settles where the round trip is one, and leaves each partly transmitting mirror as a beam.

### A particle inside

A [Particle](/jek/docs/jekray/free-space/scattering/#inside-a-cavity) between the two mirrors of a stable, non-degenerate cavity is solved in the cavity's Hermite–Gauss modes, with each mode's round trip taken from the steady state above. Its light that goes round and comes back drives it again. The cavity's own light is then taken by what the particle does to it: the forward and backward waves are each multiplied by the factor the solve gives, so a detector behind either mirror reads the loaded cavity. The Scattering tab gives how far the particle moves the resonance and how much it widens it. A concentric or confocal cavity, or one near them, brings the particle's light back re-imaged; it is solved in the directions over its mirrors instead, each traced round by the tracer ([A degenerate cavity](/jek/docs/jekray/free-space/scattering/#a-degenerate-cavity)).

## Short pulses

A source given a pulse duration $$\tau$$ is a spectrum with a spectral phase. Reference rays are traced at 33 wavelengths across that spectrum. Their optical paths through glass, prisms, gratings, chirped mirrors and fibre form the pulse's spectral phase $$\varphi(\omega)$$, which a polynomial fit expands about the carrier:

$$
\varphi(\omega) = \varphi_0 + \tau_g\,(\omega - \omega_0) + \frac{\mathrm{GDD}}{2}(\omega - \omega_0)^2 + \frac{\mathrm{TOD}}{6}(\omega - \omega_0)^3.
$$

The pulse that arrives is the spectrum with that phase, transformed to time. Its duration, group delay, GDD and TOD are read out, along with its spatial chirp and pulse-front tilt. So prism and grating compressors, stretchers and delay lines need no formulas: they come out of the geometry.

## Heights

Every part sits at the beam height, 75 mm above the breadboard, unless it is given a height of its own (the 3D view's blue arrow, or **z** in its panel). Each ray then carries its height $$z$$ and its slope $$u = \mathrm dz/\mathrm ds$$ along the bench, so its direction in 3D is

$$
\hat d = \frac{(d_x, d_y, u)}{\sqrt{1 + u^2}},
$$

and it is traced exactly in three dimensions.

**Missing a part.** A part takes only the light that lands inside its aperture once the height is counted: inside a circle of its semi-aperture $$a$$ for a lens, a mirror or a plate, at a point $$y$$ across it and $$h = z - z_\text{part}$$ above its centre,

$$
y^2 + h^2 \le a^2,
$$

and inside a band as tall as it is wide for a screen, a cube or a block. Light passing above or below a part goes on as if it were not there.

**Meeting a surface.** A surface that is flat, or curved only in the bench plane (a cube's face, a prism, a cylinder with its power in the plane), stands straight up, so a ray meets it where its path in the plane does. A lens's or mirror's face is a figure of revolution about its axis, so off its centre its sag is that at the radius

$$
x = \text{sag}\!\left(\sqrt{(y + y_0)^2 + h^2}\right),
$$

with $$y_0$$ an off-axis segment's offset from its parent's axis. A cylinder curved out of the plane has $$x = \text{sag}(h)$$. The ray is followed to where it meets that surface in 3D (in closed form for a conic, by iterating otherwise), and its normal $$\hat n$$ there is taken in 3D too.

**Bending.** Snell's law and the law of reflection, as vectors:

$$
\hat d_\text{r} = \hat d - 2(\hat d\cdot\hat n)\,\hat n, \qquad
\hat d_\text{t} = \eta\,\hat d + \left(\eta\cos\theta_i - \cos\theta_t\right)\hat n,
$$

with $$\eta = n_1/n_2$$, $$\cos\theta_i = -\hat d\cdot\hat n$$ and $$\cos\theta_t = \sqrt{1 - \eta^2(1-\cos^2\theta_i)}$$. A grating keeps the component along its grooves (straight up), so light arriving at a rise leaves on a cone; a mask bends the light by the gradient of its delay both ways.

**Polarisation.** A ray's $$s$$ direction is the one across it nearest straight up, so in the bench plane $$s$$ is out of the plane as ever. Off it, a surface's plane of incidence is tilted, and its own $$s$$ lies along $$\hat n\times\hat d$$. The ray's amplitudes are turned into that frame for the surface's Fresnel coefficients or coating, and each ray leaving is turned back into its own frame. So a ray high on a lens, polarised across the bench, is $$s$$ to the lens there, as it should be.

So a lens set 2 mm high bends a level beam up as one moved 2 mm across bends it sideways, aberrations included, and a photodiode or fibre tip off the beam's height reads, or couples, only what overlaps it. A link plane carries the light to the same place against its partner, at the partner's height.

**Arriving off centre, sloped or on a tipped face.** A photodiode or fibre tip rebuilds each Gaussian beam's field on its face where the beam lands: above or below the centre, sloped, or on a face tipped or rolled out of the plane (the landing point and direction then taken in the face's own frame). A point $$(u, v)$$ on the face is taken against the beam's own cross-section,

$$
x = \cos\theta_\parallel\,\Delta u, \qquad y = \cos\theta_\perp\,\Delta v - \sin\theta_\perp\sin\theta_\parallel\,\Delta u,
$$

with $$\theta_\parallel$$ the beam's angle to the face's normal across and $$\theta_\perp$$ its slope up, and the phase taken by how far along the beam the point is. So a sloped beam's footprint stretches up the face, a tip raised or tipped off the beam couples exactly what one moved or turned across it does, and a diode samples the beam wherever on it the beam lands.

**Tipping.** Any free-space part can also be tipped out of the plane by its **Tip** $$\tau$$, about its own across axis (see [Mirror](/jek/docs/jekray/free-space/mirror/#tip)). The ray is taken into the part's tipped frame, and on into each face's own frame (a cube's or a prism's face), where the part is as it was; it is met there in 3D and bent by the face's normal, turned back out to the bench. So a tipped plate shifts a beam up as a turned one shifts it across, and a tipped lens shows the astigmatism and coma of a lens met at an angle. A tipped source sends its light up at $$\tau$$. A part can also be rolled about its own axis (the way it faces) by its **Roll** $$\rho$$, right-handed, after the tip: a cylindrical lens rolled $$90°$$ is one curved out of the plane, and a [Dove prism](/jek/docs/jekray/free-space/prism/) rolled $$\rho$$ turns the image by $$2\rho$$. A rolled source turns its pattern of rays and its polarisation with it.

**On the 2D bench** a part tipped or rolled is drawn as its body seen from above (the body the 3D view shows): a tipped plate is an ellipse, a tipped cube shows its top and a side. A level part keeps its usual drawing, which is already its view from above. A fibre port, a chopper and a cylindrical lens keep their level drawing when tipped, with the tip written under the name. Every part's lines are in one ink, near white on the dark bench and near black on the light one (on a solid body, whichever shows against it); a part's colour is in its fill, and a part given its own **line colour** keeps it. The lines are drawn over the light. Each body throws a soft shadow on the plate (an exported figure has none).

**Straight up and down.** Distances are taken along the ray in 3D, so a ray sent straight up or down is followed like any other: two mirrors tipped $$45°$$, one over the other, make a periscope. Where the light goes straight up its frame for $$s$$ and $$p$$ is taken from the bench's $$x$$ instead (there is no "up" across it), so a periscope that turns the beam turns its polarisation, as a real one does. With every part at the beam height and upright, and every source a line, none of this runs, and the bench traces exactly as it did.

## Limits

<div class="dx-warn" markdown="1">
- Parts sit at heights and can be tipped and rolled, but are placed on the bench plane. The Gaussian beam and the diffracted field follow heights, tips and rolls (see [beams through turned optics](#beams-through-turned-optics) and [the field out of the plane](#the-field-out-of-the-plane)). A tipped lens has no edge for light to meet between its faces. A lens or curved mirror met so nearly edge-on that its faces would take less than about a hundredth of a Gaussian beam stops what falls on it: the light those faces would bend or reflect at grazing incidence is followed in Rays only. A crystal's faces keep the ray's own polarisation frame.
- A cavity's built-up field is as good as its round trip on the grid. For a beam matched to the mode, the light through a two-mirror cavity on its lock is within 0.1% of the Airy value at a finesse of 3,000 and 0.5% at 30,000. A beam of the wrong size reads low: with 57% of it in the mode, the transmitted light is 5% low in the round field and 17% low in the 2D field, while the reflected light is right. A cavity whose higher modes come round in step with its lowest (a confocal one) at a finesse of 30,000 is 4% out.
- In Gaussian beams, a cavity's mirrors cut nothing off a beam wider than they are, and a cavity's own modes at its mirrors' edges are in the diffracted field alone.
- Mirrors that each pass 0.005% or less leave the transmitted reference ray too weak to follow, so a screen behind such a cavity reads nothing. The cavity's panel still gives its mode, finesse and scan.
- A ring cavity whose path leaves the bench plane turns its image each round trip. The cavity's panel takes that into its mode. Its built-up field has not been checked against a reference.
- The round field assumes a figure of revolution about the axis. Off-axis and tilted cases use the 2D field, which is paraxial in free space and slower.
- Rays and fields agree at the beam's centre by construction. Far from it, the Gaussian beam's paraxial model and the exact rays can differ, as they should.
- Light from separate sources never interferes. Two paths of one launch interfere as far as the source's coherence allows.
- The beam does not heat what it passes through: no thermal lensing, no absorbed power warming a part, and nothing changes with a part's temperature on the bench. The Optics designer's Thermal analysis is separate: it takes a design to another temperature, in its housing, but the bench does not.
- Light leaves a surface only by reflection and refraction (Fresnel's equations, coatings, gratings), and ghosts from weak reflections are followed. There is no scattered light from rough or dusty surfaces or from the bulk of a material. The one scatterer on the bench is a [Particle](/jek/docs/jekray/free-space/scattering/).
- Nothing moves unless it is set to: parts do not vibrate, drift or flex, and mounts, posts and the table are rigid. Tolerances are studied by sweeping a part's settings, and by **Sweeps › Tolerance**, which varies each swept setting over its own spread; both move parts as set, not by vibration or drift.
- Lasers are solved in their steady state. A lasing cavity has no relaxation oscillations and no mode-locking dynamics, and there is no semiconductor-laser model (carriers, gain compression, linewidth enhancement).
- The light is classical: powers, fields and their classical noise. There is no squeezed or other non-classical light, and no photon counting or single-photon detector; a detector's shot noise is the classical limit of the photocurrent.
</div>

## Elements

### Sources

<ul class="dx-cards">
  <li><a class="free" href="/jek/docs/jekray/free-space/source/"><b>Source: CW and pulsed lasers</b><small>A ray fan and a Gaussian beam: coherence, M², higher-order modes, pulses, fibre launch.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/led/"><b>LED</b><small>A flat glowing chip: its light spread over everything in front of it, in a band of wavelengths.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/lamp/"><b>Lamp</b><small>A point that shines all round: a lighthouse’s lamp, a bulb.</small></a></li>
</ul>

### Screens

<ul class="dx-cards">
  <li><a class="free" href="/jek/docs/jekray/free-space/screen/"><b>Screen</b><small>Spots, profiles, PSF and MTF, aberrations, pulses and optical traps.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/scattering/"><b>Scattering by a particle</b><small>A sphere by Lorenz–Mie, a rod or spheroid as an array of dipoles, in a tight focus or a wide beam.</small></a></li>
</ul>

### Detectors

<ul class="dx-cards">
  <li><a class="free" href="/jek/docs/jekray/free-space/detector/"><b>Photodetector</b><small>A photodiode and amplifier: DC, beat notes, noise and demodulation.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/spectrometer/"><b>Spectrometer</b><small>Counts against wavelength through a slit or fibre entrance: resolution, saturation, signal-to-noise.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/ccd/"><b>CCD sensor</b><small>A grid or a line of pixels: one exposure as counts, with shot, dark and read noise, the full well and a colour mosaic.</small></a></li>
</ul>

### Mirrors

<ul class="dx-cards">
  <li><a class="free" href="/jek/docs/jekray/free-space/mirror/"><b>Mirror</b><small>Plane, spherical, parabolic or off-axis; partly transmitting; chirped; steered by signals; a corner-cube retroreflector.</small></a></li>
</ul>

### Lenses

<ul class="dx-cards">
  <li><a class="free" href="/jek/docs/jekray/free-space/lens/"><b>Lens</b><small>Any number of surfaces in real glass: singlets, doublets, aspheres, cylinders, axicons.</small></a></li>
</ul>

### Beam splitters

<ul class="dx-cards">
  <li><a class="free" href="/jek/docs/jekray/free-space/cube/"><b>Beam splitter</b><small>Non-polarising or polarising, with a coated diagonal.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/lens/#windows-and-plate-beam-splitters"><b>Plate beam splitter and window</b><small>A flat plate of glass with a coating on each face.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/pellicle/"><b>Pellicle</b><small>A clear membrane a few microns thick, over a ring.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/beam-sampler/"><b>Beam sampler</b><small>A wedged window that takes off a few percent of a beam.</small></a></li>
</ul>

### Polarisation

<ul class="dx-cards">
  <li><a class="free" href="/jek/docs/jekray/free-space/waveplate/"><b>Waveplate</b><small>A retarder of any retardance and fast axis.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/polariser/"><b>Polariser</b><small>An ideal linear polariser.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/crystal/"><b>Crystal</b><small>Beam displacer, Wollaston prism or Glan–Taylor polariser.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/faraday/"><b>Faraday rotator</b><small>A non-reciprocal rotator.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/isolator/"><b>Isolator</b><small>Polariser, 45° rotator, polariser.</small></a></li>
</ul>

### Apertures

<ul class="dx-cards">
  <li><a class="free" href="/jek/docs/jekray/free-space/stop/"><b>Stops</b><small>Iris, pinhole, slit, double slit, multiple slits, knife edge and opaque disc.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/block/"><b>Beam block</b><small>Ends a beam: all the light that meets it stops.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/mask/"><b>Mask</b><small>Any amplitude and delay as a formula: SLM patterns, vortex plates, ideal lenses.</small></a></li>
</ul>

### Filters and dispersion

<ul class="dx-cards">
  <li><a class="free" href="/jek/docs/jekray/free-space/filter/"><b>Filter</b><small>Long-pass, short-pass, band-pass, ND, or a dichroic.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/grating/"><b>Grating</b><small>Reflecting or transmitting, each order a branch.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/prism/"><b>Prism</b><small>Right-angle, equilateral, or a window.</small></a></li>
</ul>

### Active and atomic

<ul class="dx-cards">
  <li><a class="free" href="/jek/docs/jekray/free-space/gain/"><b>Gain medium</b><small>A saturable gain sheet that makes a cavity lase.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/cell/"><b>Vapour cell</b><small>Rb, Cs or K: absorption, saturation, Zeeman.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/nlc/"><b>Nonlinear crystal</b><small>Second-harmonic generation in PPLN or PPKTP.</small></a></li>
</ul>

### Modulators

<ul class="dx-cards">
  <li><a class="free" href="/jek/docs/jekray/free-space/aom/"><b>AOM</b><small>A Bragg cell: deflection and a frequency shift.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/eom/"><b>EOM</b><small>Phase sidebands, or amplitude modulation.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/chopper/"><b>Optical chopper</b><small>A slotted wheel, with a reference for a lock-in.</small></a></li>
</ul>

### Tabs

<ul class="dx-cards">
  <li><a class="free" href="/jek/docs/jekray/free-space/link/"><b>Link plane</b><small>Joins two tabs: one plane seen from two benches.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/fibre-tip/"><b>Fibre tip</b><small>Into a fibre by mode overlap, and back out as a beam.</small></a></li>
  <li><a class="free" href="/jek/docs/jekray/free-space/fibre-tip/#collimator"><b>Collimator</b><small>A fibre tip with its lens: a collimated beam out, and in.</small></a></li>
</ul>
