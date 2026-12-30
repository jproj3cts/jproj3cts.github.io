---
layout: docs
title: Lens
permalink: /jek/docs/jekray/free-space/lens/
redirect_from: /jek/docs/jekray2d/free-space/lens/
description: The JEKray lens, any number of surfaces in real glass, with conic, aspheric and odd terms and coatings; singlets, doublets, aspheres, diffractive lenses, GRIN lenses, cylinders and axicons.
element: { palette: Free space, type: lens }
---

<p class="dx-lead">A lens is any number of refracting surfaces in real glass: a singlet, a cemented doublet or triplet, an asphere, a diffractive lens, a graded-index (GRIN) lens, a cylindrical lens or an axicon. Rays are traced through each surface exactly, and a beam takes the phase the real surfaces give it.</p>

## The model

### Prescription

A lens of $$N$$ surfaces has $$N - 1$$ gaps (the centre thicknesses between surfaces) and $$N - 1$$ materials, one for each gap. Each surface has:

- a radius $$R$$ (blank for flat). It must reach the edge of its face: at least $$h\sqrt{1 + k}$$ for a clear radius $$h$$ and conic constant $$k$$, half the diameter for a sphere, and any radius for a paraboloid or hyperboloid ($$k \le -1$$). A tighter one is refused, and so is a diameter, clear radius or conic that would make a face too tight; a sweep, the optimiser and the Optics designer keep to the same limit. A file that holds such a face opens as it is, and the lens's panel says which face it is;
- a conic constant $$k$$;
- aspheric coefficients $$A_j$$ on $$y^4, y^6, \ldots$$;
- odd coefficients;
- a coating.

Its sag is the general surface of [Concepts](/jek/docs/jekray/concepts/#surfaces):

$$
\mathrm{sag}(y) = \frac{c\,y^2}{1 + \sqrt{1 - (1+k)\,c^2 y^2}} + a_2 y^2 + \sum_{j \ge 1} A_j\, y^{2j+2} + \sum_{j \ge 1} \alpha_j\, \vert y\vert ^{j}, \qquad c = 1/R.
$$

Signs follow the usual optical convention along the lens's axis: $$R > 0$$ has its centre of curvature downstream. A biconvex lens is $$R_1 > 0,\ R_2 < 0$$. Light travelling along the lens's angle meets surface 1 first.

The presets build on this:

- **Diverging lens:** a biconcave lens, $$R_1 < 0,\ R_2 > 0$$, of focal length -50 mm.
- **Asphere:** a conic surface with $$k \ne 0$$.
- **Diffractive lens:** a lens whose faces may carry a phase, $$\phi = c_1\rho^2 + c_2\rho^4 + \dots$$ radians, in one order of diffraction: it adds $$m\lambda\phi/2\pi$$ of path and bends rays by the phase's slope, with a power $$-m\lambda c_1/\pi$$ that grows with the wavelength. See [Optics designer › Diffractive surfaces](/jek/docs/jekray/lens-design/#diffractive-surfaces).
- **Graded (GRIN) lens:** a lens whose glass may grade from its axis, $$n(r) = n + g_2r^2 + g_4r^4 + g_6r^6$$; rays in it curve, traced step by step. A GRIN rod lens, a quarter of its pitch long, focuses a collimated beam on its back face. See [Optics designer › Graded glass](/jek/docs/jekray/lens-design/#graded-glass).
- **Axicon:** a flat surface with a first odd term $$\alpha_1 = \tan\beta$$, a cone of half-angle $$\beta$$.
- **Cylindrical lens:** a lens with power in only one direction, either in the bench plane or out of it. Power out of the plane is flat to the rays, which stay in the plane, but rides along for the beam, the field and cavity matrices.

### Refraction

At each surface rays refract by Snell's law at the exact point and normal, with the index of the glass either side at the ray's own wavelength (see [Free-space optics](/jek/docs/jekray/free-space/#rays)):

$$
n^2(\lambda) - 1 = \sum_{i=1}^{3} \frac{B_i\,\lambda^2}{\lambda^2 - C_i}.
$$

So chromatic aberration, spherical aberration and the rest come out of the trace rather than being added. Each surface reflects by its Fresnel coefficients or its coating, and the reflection becomes a branch of its own when weak reflections are followed. Light that reaches a surface beyond the critical angle is totally internally reflected.

The lens's edges are faces too. A ray that leaves through its rim, outside the clear aperture, is stopped there.

A lens too thin for its faces has them cross inside its diameter, and cannot be made: a biconvex lens of R 51.5 mm, 25.4 mm across, needs 3.18 mm. The panel says so under the drawing, with what the thickness at the edge would be, down to a thickness of 0. The bench still traces it, but a scan (**Sweeps › Scan**) reads nothing there.

A Gaussian beam met by the rim, a lens turned edge-on or nearly so, loses what the lens covers and goes on with the rest, its field cut to the lens's outline as seen along the beam: its faces and rim as they stand, the glass of a cemented lens as one body, and the air between two elements left open. A flat plate 5 mm thick met edge-on in the middle of a beam of radius 3 mm passes 9.6% of it, as the error function gives, and a biconvex lens passes what rays across the same beam do, to within 2% of the beam.

### Paraxial readouts

**Focal length** is the lens's at the light that reaches it, and its row says the wavelength (light of several lasers: that of the first of them in the bench; no light: the bench's first source's). Type one and every face's radius, with its aspheric and diffractive terms, is scaled together until the lens has it, its form and thickness kept. A focal length of the other sign turns the faces the other way: -25 makes a biconvex lens biconcave. A diverging lens made to converge is thickened if its faces would cross.

The panel gives the effective and back focal lengths at the wavelengths whose light reaches the lens (a lens nothing reaches says so, and gives them at the bench's wavelengths), from a paraxial trace of a ray at unit height. At each surface,

$$
n_2 u_2 = n_1 u_1 - (n_2 - n_1)\,c\,y, \qquad y \leftarrow y + t\,u_2,
$$

so that after the last surface

$$
\mathrm{EFL} = -\frac{1}{u}, \qquad \mathrm{BFL} = -\frac{y}{u}.
$$

These are read-outs only. The trace itself is exact.

The Bench panel's **System focal length** is that of the whole system the tab's first source sees, from thin rays sent in the bench plane. Past a beam splitter it is one arm's, the stronger (the reflected one when the two are equal), and the row says which: **by the arm Beam splitter 1 reflects**. A lens or curved mirror met at an angle, or a cylinder, focuses the light in the bench plane and out of it at different lengths (astigmatism); the figure is then marked as the bench plane's. A block or a housing standing behind a screen or a detector that stops the light does not take the figure away; the figure is then of the system as far as that screen. **Working f/number** and **Working NA** are the beam's width against that focal length, or, for a source that spreads (a lamp), the cone its own light comes to its focus in; a lamp's light that comes to no focus has neither.

### Beams and the field

A Gaussian beam goes through each surface by the ray-transfer matrix of its local curvature, in the plane and out of it. The diffracted field takes each surface as a phase screen: rays traced through it in three dimensions give the real surface's phase, aberrations included (see [Free-space optics: surfaces as phase screens](/jek/docs/jekray/free-space/#surfaces-as-phase-screens)).

## Fresnel lenses

A curved surface can be a **Fresnel face**: give it **Fresnel rings** (mm), the pitch, and its curve is cut into rings that wide. Each ring keeps the slope of the whole surface where it is but is brought back to the surface's vertex plane, with a sheer wall (a riser) between one ring and the next:

$$
\mathrm{sag}_F(r) = \mathrm{sag}(r) - \mathrm{sag}(k\,p), \qquad k = \lfloor r / p \rfloor,
$$

the sawtooth of a moulded Fresnel lens. Since each ring bends light by its slope, as the solid surface does there, a Fresnel lens focuses as the lens it is cut from, but its glass need be no thicker than the tallest ring: a plano-convex N-BK7 lens of R 40 mm, 70 mm across, collimates a point lamp 87 mm away as well 3 mm thick with 4 mm rings as 8 mm thick solid. Light meeting a riser is lost to the beam, as it is scattered on a real one (a fraction of a percent here; more with fine rings or steep ones). Either surface or both can be Fresnel; a flat surface stays flat. The bench draws the rings, and the 3D view shows them.

## Windows and plate beam splitters

**Window** and **Plate beam splitter** in the parts list are both a flat plate of N-BK7: two flat faces, traced like any lens's, with a coating of its own on each. There is no focal length to set or read.

- The **Window** is 25.4 mm across and 5 mm thick, with bare faces. Give each face its coating under **Faces**.
- The **Plate beam splitter** is 3 mm thick and stands at 45° to level light, which it sends up the bench. Its first face has four layers of TiO₂ and SiO₂ that reflect half of unpolarised light, its second a layer of MgF₂ against reflection. Both are worked out when you add it, for the bench's first source wavelength between 300 and 3000 nm (633 nm if there is none).

The plate does what its layers do. It reflects more s than p, 66% against 34% at 633 nm, so polarised light does not split in half. Its back face still returns a faint second reflection, more of s than of p. If you change the laser's wavelength afterwards, the coatings stay as they were: choose **Design a coating…** in the face's Coating list to design them again. For a set share of each polarisation, use the [beam splitter](/jek/docs/jekray/free-space/cube/) cube.

The light that goes through comes out parallel to itself and moved across by

$$
s = t \sin\theta \left(1 - \frac{\cos\theta}{\sqrt{n^2 - \sin^2\theta}}\right),
$$

about 1 mm for this plate at 45°.

## Holes, stacked surfaces and mirror coatings

Each surface has a **clear radius** (how far out from the axis it reaches: the lens's own radius unless set smaller) and a **hole radius** (inside it the surface is not there; set in the [Optics designer](/jek/docs/jekray/lens-design/), and shown on the bench panel when there is one, a hole being smaller than the surface's clear radius), and its **coating** can be a **mirror**: ideal (everything back), or protected silver, aluminium or gold: the same layers as a [mirror](/jek/docs/jekray/free-space/mirror/)'s coating, met from the side the light is on (from inside the glass, the metal itself, as on a back-silvered face), so what it reflects goes with the wavelength, the angle and the polarisation, the rest absorbed; a dielectric high reflector is a band coating of 99.9 %. Light meeting a mirror coating reflects wholly and stays in the glass it came from; a surface in a lens's middle with a mirror coat is a secondary ground into it.

A surface given a thickness of **0** is **stacked** on the one before it: the two share a vertex and make one face, each applying between its hole and its clear radius, with a step where they meet. So a face can be a flat with a hole and a mirror-coated spot stacked in the hole, or a concave mirror coat with a hole and a plain flat stacked in the middle: a Mangin mirror is a lens whose back is mirror coated; a solid telescope is a block with the first face in front and the second behind, 40 mm of glass between. A flat ground into the middle of an ordinary lens is a flat surface stacked in a hole in its curved face. The [Optics designer](/jek/docs/jekray/lens-design/#folds-tilts-and-decentres) follows the light through such a lens surface by surface, and can stack a surface on any face. A bench saved before surfaces had holes and stacks (a face *Mirrored* whole, as a spot or as an annulus, or with a *Centre shape*) opens as the surfaces that stood for, stacked.

A Gaussian beam meeting such a face is split into its **rings**, one branch for each: the beam's field cut to the ring (an opening outside, an obscuring disc inside) and the ring's own surface met wherever the beam's centre crosses the face, so the field goes through each ring as the light there does. In a solid telescope the spot on the front sends the middle of the beam back, the ring round it goes in, off the primary and the spot, and out through the window to its focus; the diffracted field in 2D and 3D shows each, and a ring with no surface (a hole) passes its share on unbent.

Where two stacked surfaces both reach a height, the one with the smaller clear radius is the surface there: the piece set into the other. So a mirror spot reaches its own rim whatever the hole in the face under it. Where both reach as far (a window with no clear radius of its own, in a primary mirror's hole), the one with the narrower ring is: the window is a window only out to the hole. Where two stacked surfaces have the same clear radius and the same hole, they are **layers**: both are there, and light meets them one after the other in the order it comes to them, each with the glass you give between them on its two sides. So a coating can be its own layer over a face (a partly reflecting layer reflects its share; a bare face over a mirror coat reflects its Fresnel share of light coming from behind, and lets the rest through to the mirror), and a layer with the same glass on both sides changes nothing. Light reflected by a layer goes back through the layers it came through. The bench's rays, the drawings, the diffracted field and the Optics designer all take a stacked surface this way.

## Settings

{% include jekray_params.html group="free" key="lens" %}

Each surface in `surfaces` takes `R` (mm, or `null` for flat), `k`, `A` (a list of aspheric coefficients from $$y^4$$), `odd`, `semi` (its clear radius, mm; the lens's own when left out), `hole` (its hole radius, mm; 0 for none) and `coat` (`{"mode": "mirror", "metal": "Al"}` for a mirror coat: `ideal`, `Al`, `Ag` or `Au`). A gap of 0 in `gaps` stacks the next surface on the one before. A material is a glass from the catalogue, such as `{"glass": "N-BK7"}`, a fixed index, `{"glass": "custom", "n": 1.52}`, or a table of $$n$$ and $$k$$ against wavelength.

## Importing a catalogue lens

**File › Import › An element (.zmx)…** reads the Zemax files Thorlabs, Edmund and other makers publish into a lens on the bench, with its surfaces and glasses: singlets, achromats and triplets, even aspheres with their conic and polynomial terms, cylindrical lenses (a toroidal surface with no curvature the other way), windows and beam splitter cubes. A .zar archive is read too: the .zmx inside it is taken, and the glass catalogue the archive carries supplies the dispersion of any glass the tool does not know. The file's primary wavelength is kept as the lens's design wavelength. Where the part number names a standard coating (Thorlabs' -A, -B and -C AR bands), or the file names one (Edmund's EO_VIS0, VIS-NIR, NIR I and II, SWIR, UV-AR and MgF₂ codes), the surfaces are given its band. A moulded asphere's file often ends with the laser diode's cover glass; that window is left out, and the note says so.

The glasses are the makers' own: Schott, Ohara, Hoya, CDGM, Sumita and Hikari catalogues, some 1,540 glasses by their catalogue formulas, plus the crystals and the optical plastics (PMMA, polycarbonate, Zeonex E48R, polystyrene) and Schott's B 270, Borofloat and Zerodur. Names are read as the files spell them (N-BK7, NBK7, N-BK7_SCHOTT, H-K9L, S-LAH64, M-TAF1, K-VC89), and the moulded glasses of Thorlabs' aspheres (D-ZK3M, D-ZLAF52LAM, H-LAK54M) carry their moulded index. Under **Material**, **Search the glass catalogues…** finds any of them by name, and lists each with its maker, $$n_d$$, $$V_d$$ and the wavelengths its formula is fitted over.

A maker fits each glass's formula over a range of wavelengths (N-BK7's 300 to 2500 nm). Light outside that range still gets the formula's index, carried on past its end, and the readout of the lens, prism, window, cube or particle says which wavelengths are outside the range and that the index there is extrapolated. The Bench panel says so too, with the parts made of that glass that the light reaches, as the system's focal length rests on that index. A measured table from refractiveindex.info is held at its last value past its ends, and the readout says that too. Far enough past its range a formula can give no index at all: N-BK7's runs into the glass's own resonance near 10 µm, where the real glass absorbs strongly. The glass is taken as opaque there: the light ends on its face, and the readout says why.

Two parts whose faces lie on each other (a lens against another of the same curve, a window flush against a block of water) meet as one face between the two glasses, as inside a cemented lens. A gap between them, however thin, is air, and each face then reflects its own share. Faces that touch only at a point stay two, and so do two faces that are both coated.

A glass also absorbs, by its maker's internal transmission table: the share of the light left after a thickness of the glass, its faces' reflections not counted. Beer and Lambert's law makes that one coefficient $$\alpha$$ at each wavelength, and light that goes $$L$$ mm through the glass keeps

$$
T = e^{-\alpha L}, \qquad \alpha = -\frac{\ln \tau(d)}{d},
$$

$$\tau(d)$$ being the maker's figure at the thickness $$d$$ it is printed for (25 mm for most of Schott's, 10 mm for most others). N-BK7 at 400 nm keeps 0.992 in 25 mm, so 0.997 in 10 mm. Rays, Gaussian beams and the diffracted field all take it over the real path in the glass, in lenses, prisms, windows, cubes and imported solids alike, and the Optics designer's polarisation analysis counts it. The readout gives it as **Absorbed at** each wavelength: along a lens's axis, or in 10 mm of a block's glass.

The tables are held for 1,459 of the catalogue glasses. Outside a table's wavelengths (N-BK7's run 300 to 2500 nm), and for a glass with none, nothing is held and none is taken: the readout says so, and there the real glass may be opaque. That goes for fused silica, CaF₂ and the other crystals, and the plastics, listed by the material's name, as their absorption differs from one maker's grade to another's. **Absorption (per mm)** under Material sets your own coefficient, which is then used at every wavelength.

The dispersion and transmission come from the makers' catalogues by way of the [refractiveindex.info](https://refractiveindex.info) database (public domain, CC0; M. N. Polyanskiy, Sci. Data 11, 94, 2024).

When the import has to assume something (a coating from the part number, a fold it cannot follow, a glass it does not know), the part's panel opens with a red note listing each assumption, and the part carries a ringed red ! on the bench. **Dismiss** clears the notes once you have checked them. A glass with no index stays flagged until you choose it under **Material**.


## Exporting a lens

**File › Export › Element (.zmx)** writes the lenses you have selected as a sequential .zmx prescription, which lens-design programs open. It needs a free account. It holds:

- every face's radius, conic and aspheric terms (even or odd), its glass and its semi-diameter;
- the wavelengths of the bench's sources, the first as the primary (with no source on the bench, the wavelength each lens was designed for, where its file gave one);
- its entrance pupil: a design's own, whatever its aperture is given as (an F-number is written as the pupil it comes to); for a lens that came from a lens file, the file's; otherwise the first face's clear diameter;
- an object at infinity, the stop on the first face, and the image at the paraxial back focus at the primary wavelength.

Several lenses and [windows](/jek/docs/jekray/free-space/prism/) on one axis are written as one system, with the air between them. The faces are written in the order the light meets them, going away from a source on the axis; with no source there, the way most of the parts face. A lens turned round is written with its faces reversed. A single mirror can be exported too.

A catalogue glass is written by its catalogue name. Any other material, such as a fixed index, a measured table or an RF dielectric, is written as a model glass, by its index and Abbe number at the d line. A lens designer may want to replace those with the real glass.

Coatings, tilts and decentres are not written. Cylindrical lenses, lenses that are not on one axis, and other parts are refused, with the reason. An assembly that folds or has a part tilted or decentred is exported from its panel with coordinate breaks: see [Optics designer](/jek/docs/jekray/lens-design/).

The .zmx format is plain text. Reading or writing it needs no licence. Zemax and OpticStudio are trademarks of Ansys, Inc. JEKray is not affiliated with or endorsed by Ansys.

## Assumptions

<div class="dx-warn" markdown="1">
- Every surface is a figure of revolution about the lens's axis, which lies in the bench plane: no decentred or tilted surfaces within one lens. Tilt or move the whole lens instead.
- A catalogue glass is described by its maker's dispersion formula (Sellmeier, or Hoya's, Sumita's and some of Ohara's and Hikari's polynomial), used as it stands outside the range it is fitted over, where the readout flags it. A glass the tool does not know takes its formula from the catalogue in a .zar archive, or else the $$n_d$$ and $$V_d$$ the file gives for it. With none of those, it falls back to $$n = 1.5$$, and the import report and the lens's panel both say so: choose the glass, or its equivalent, under **Material**.
- A glass's absorption is its maker's typical figure for the glass, printed to a thousandth of the light and joined up between the wavelengths printed, $$\ln\alpha$$ in a straight line. A real melt differs a little. Outside the table the glass is taken as clear, where the readout flags it. A moulded glass (D-ZK3M, D-ZLAF52LAM, H-LAK54M) absorbs as the glass it is moulded from.
- Non-sequential files (prisms and some mirrors are published that way) are not read: they fold the light in ways a sequential prescription cannot hold. Build the prism from the [prism](/jek/docs/jekray/free-space/prism/) part instead.
- A glass taken as opaque where its formula gives no index reflects nothing. A real one reflects part of the light from its face there.
- No thermal effects, stress birefringence or surface errors.
- At steep angles a Gaussian beam is less exact than the rays: turned about 75° or more, the share of a wide beam that gets through can differ from the share of the rays. To check a steep one, work the light out as rays (**Settings › Rays**).
</div>

## Related

- [Mirror](/jek/docs/jekray/free-space/mirror/), for reflecting surfaces.
- [Free-space optics: coatings](/jek/docs/jekray/free-space/#coatings), for AR coatings and thin-film stacks on lens surfaces.
