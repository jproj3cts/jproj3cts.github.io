---
layout: docs
title: Coating designer
permalink: /jek/docs/jekray/jekfilm/
description: "The Coating designer, JEKray's thin-film coating designer (once called JEKfilm): a stack on a substrate, judged over a band of wavelengths and a range of angles, its thicknesses optimised, kept as a .coat file or in the cloud beside your benches."
---

<p class="dx-lead">The Coating designer is JEKray's designer for thin-film coatings, once called JEKfilm. It designs one coating at a time: a stack of layers on a substrate, what it is for, what it reflects across the band and against the angle, and the thicknesses that do it best. It uses the thin-film model JEKray traces with, with the substrate's index at each wavelength as the bench takes it, so on a face of the same glass, with light from the air, a coating reflects and passes on a JEKray bench what it does here. Each coating is a **.coat** file; one saved as a **.jekfilm** before the rename still opens.</p>

Open it at [jeksys.net/jek/tools/jekfilm.html](/jek/tools/jekfilm.html), from [JEKsuite](/jek/docs/jekray/jeksuite/) (**New › Coating**, or **Coating designer** under JEKray in its left-hand list), or from JEKray: **Tools › Coating designer…**, or a face's **Design a coating…**. It opens in a tab of its own, reused each time.

**File › Open an example…** opens one of six coatings to start from: a V-coat for 1064 nm, a broadband AR over 420–680 nm, a 1064 nm HR mirror, a long-pass edge at 600 nm, a 45° plate beam splitter and protected silver. A link to `jekfilm.html?demo=hr-1064` (or any of `vcoat-1064`, `bbar-visible`, `longpass-600`, `splitter-45`, `protected-silver`) opens one directly.

The Coating designer has three tabs: **Design** (the coating, its curves and its layers), **Tolerance** (how it fares as made, its yield against the limits, and the field in the stack) and **Make it** (what a maker needs to coat the part). The design table stays on the left in all three.

## The design

The **Design** table on the left says what the stack is for and the light it is judged in:

- **Target**: anti-reflection (nothing reflected), a high reflector (everything reflected), a beam splitter (with the reflectance wanted), or a dichroic edge (with the wavelength it turns at and which side passes).
- **Reference λ₀**: the design wavelength, where quarter waves are counted. **Band from** and **Band to**: the wavelengths the stack is judged over. **Angles**: either **Up to** a largest angle of incidence (from square on), or **A band** of angles, from one to another (a beam splitter at 40° to 50°, say). **Polarisation**: s, p or their mean.
- **Incident medium n**: the index in front (1 for air, about 1.33 for water).
- **Substrate**: N-BK7, fused silica, B270, the flints, CaF2, MgF2, sapphire, and ZnSe, silicon and germanium for the infrared, each with its dispersion: every curve, limit, tolerance run and optimisation takes the glass's index at each wavelength (its index at λ₀ is shown, and the share of the light 10 mm of it absorbs there, by its maker's transmission table), or an index of your own, the same at every wavelength. Where the substrate is not transparent at λ₀ or over all of the band (germanium in the visible), or its formula gives no index there, the Coating designer says so and gives no figures: no limit is met, and the optimiser, the tolerance run and the coating specification wait until the band or the substrate is changed. A glass used beyond the range its formula is fitted over keeps its figures, with a warning.

## Reflectance, transmittance and absorption

The switch above the plots shows **Reflectance** R, **Transmittance** T (what one coated surface passes into the substrate) or **Absorbed** A, what is left, 1 − R − T. The choice is kept in this browser. The dielectric layers are taken as lossless, so only a metal layer absorbs. In each view the plots and the tables under them show that quantity; the target is drawn for R, and for T as what it leaves.

The reflectance against wavelength (at the smallest angle judged, at the largest, and the target dashed), and against the angle of incidence at λ₀, s and p. Move the pointer over a plot to read its values: the cursor stands on the nearest point worked out (121 across the band, 91 over the angles), and the wavelength or angle and the values read are that point's.

Under the plots, the figures: the mean and largest reflectance over the band at the smallest angle judged, and at the largest when they differ; the reflectance at λ₀; the bare substrate's at λ₀, at the same angles and in the polarisation judged; and the merit, the mean square of the reflectance against its target over the band and the angles.

## Layers

The table lists the stack from the incident medium down to the substrate: each layer's material (MgF2, SiO2, Al2O3, a mid index, ZrO2, Ta2O5, TiO2, an index of your own, or a metal: silver, aluminium or gold), its index, its physical thickness in nanometres and its optical thickness in quarter waves at λ₀, with the total thickness underneath. **λ/4** makes a layer a quarter wave and **✕** removes it; **All quarter waves** does every layer; **Add layer** adds one; **Preset…** puts in a single MgF2 layer, a two-layer V-coat, a three-layer broadband AR, a three-layer 50:50 splitter or a six-pair high reflector, each for λ₀, or a metal mirror: protected silver or aluminium (a half-wave SiO2 overcoat), enhanced aluminium (a quarter-wave pair on it) or bare gold.

A dielectric layer's index is one number, the same at every wavelength.

**Metal layers** absorb. Each takes its complex index n − ik at every wavelength from measured data: silver and gold from Johnson and Christy (Phys. Rev. B 6, 4370, 1972, to 1.94 µm), aluminium from Rakić (Appl. Opt. 34, 4755, 1995, to 20 µm), through the refractiveindex.info database. The table shows a metal's n − ik at λ₀ in place of its index, and no quarter waves; the optimiser works its thickness in nanometres. A thick film reflects as the bulk metal does, and what a stack neither reflects nor passes is absorbed, on a JEKray face too.

**Optimise thicknesses** searches the thicknesses from where they stand (Nelder–Mead, with restarts), keeping each layer's material. Choose the materials and a starting stack, then let the thicknesses settle. Undo (Ctrl+Z) takes it back.

**Add layers (needle)** grows the stack where it helps. At each round a 2 nm layer of each material is tried at every place in the stack (between layers, and inside each layer, splitting it), the one that lowers the merit most is put in, the thicknesses are settled, and any layer thinner than 1 nm is taken out (its neighbours joined if they are the same material). It stops when no layer helps, or at ten layers more than it started with. Its materials are those already in the stack, or SiO2 and Ta2O5 if it has fewer than two.

**Choose materials** tries each layer as each material of the list, keeping its optical thickness so a quarter wave stays one, and keeps the change that helps most, layer by layer, for up to three passes; then the thicknesses are settled. Both leave a metal layer as it is, and both are one step of Undo.

A search runs while the page stays yours. Its button turns into **Stop**, with how far it has come beside it, and the other searches and the tolerance run wait for it. **Stop** leaves the coating as it was. If you change the layers or what they are judged by, or open another coating, before it ends, the search stops and nothing of it is put in; the line beside the buttons says so. Renaming the coating does not disturb it. A long stack over a range of angles can take minutes for **Choose materials**.

## Tolerance

How the coating fares as made. Give each layer's thickness error σ, as a share of the layer or in nanometres, and the number of runs, then **Run**: each run puts a normal error of that σ on every layer, the same runs each time (a fixed seed). A long run shows how far it has come and can be stopped, as a search can. The table gives the merit and the reflectances the target is judged by, over the band at the smallest angle: the mean and the largest for an anti-reflection coating, the mean and the smallest for a high reflector, the smallest and the largest for a beam splitter, and for a dichroic edge the smallest on its reflected side and the largest on its passed side (the edge's own ± 2% left out). Each is given as designed (nominal), in the middle run (median) and as the value nine runs in ten do as well as or better than (**9 runs in 10**): at least that much for a mirror's mean, at most that much for an anti-reflection coating's; the plot draws the reflectance as designed, the median, and the 5th and 95th percentiles at each wavelength. The settings are kept with the coating. Tolerancing needs [JEKrayPro](/jek/products/design-software/jekray/#pricing), as the optimiser does.

**Yield**, under it, counts the same runs against the limits set in **Make it**: the share that meet every limit, and for each limit what it requires, what the design gives, the value nine runs in ten do as well as or better than, and the share of runs that meet it. It is judged over the band and all the angles, as Make it judges them, so its figures can differ from the tolerance table's, which are at the smallest angle only. Change a limit in Make it and the yield is worked out again from the same runs. The coating specification gives the yield with the tolerance run.

**Field in the stack** (under the tolerance run, shut until you press **Show**) draws |E|², the electric field's strength squared, against depth from the outer surface into the substrate, 1 being the incident wave's, with the interfaces dashed. It is worked out at λ₀ and the smallest angle judged unless you give another wavelength, angle or polarisation; these are kept in this browser, not in the coating. The table beside it gives the field at the outer surface, the highest peak and the layer it is in, the highest at an interface, and what reaches the substrate. Laser damage tends to start where the field peaks, at an interface or in a material with a low damage threshold, so this shows which layers to move.

## Make it

What a coater needs, kept with the coating. It covers the coating and the substrate it is on; the part itself (its size, its other surfaces, its surface quality) belongs on the part's own drawing.

- **Coating and substrate**: the coating, its number of layers, the substrate and its index at λ₀ (from the design), and the incident medium: air, or its index and that it is not air.
- **Performance**: the limits the coating is accepted against, each with the value the design gives over the band, the angles and the polarisation judged, and whether the design meets it. R is one coated surface's reflectance; T is what it passes into the substrate, absorption counted, so a metal layer shows in T and not in R. An anti-reflection coating gets R mean, R max and T mean; a high reflector R min and R mean; a beam splitter R min and R max either side of its reflectance (± a tolerance you set) and T min, which until you set it is what the limit on R max and the stack's absorption leave (R at most 55% leaves T at least 45% where nothing is absorbed); a dichroic edge R min on its reflected side, and R max and T min on its passed side, each judged from end to end of the wavelengths it names, the edge's own ± 2% left out. Until you set a limit it is the design's value with a margin, and emptying its box goes back to that; **Limits from the design again** puts them all back.
- **Durability and checks**: the durability standard (MIL-C-48497A, MIL-C-675C, ISO 9211-4, or the maker's own) and whether a witness sample from the run is measured and its curve sent; the specification says to measure it in air, or in the incident medium where that is not air.
- **Drawing note**: the limits written for the part's optical drawing, in the manner of ISO 10110-9: the coated surface marked with λ in a circle, with the medium the light comes from, then a line a requirement, ρ(λ) for reflectance and τ(λ) for transmittance, with its band, angles of incidence and polarisation, and the durability. **Copy** puts it on the clipboard. It was written from published guides to the standard, not from the standard's own text: check it against ISO 10110-9 before it goes on a drawing.

**Coating specification (PDF)** writes it on A4 pages, two for a short stack and more for a long one: the order (the coating and substrate, the performance with the design's value beside each limit, durability, how it is checked and the drawing note), then the design behind it (the layers by material with n and k at λ₀, physical thickness and QWOT; the reflectance against wavelength with the limits on R drawn over the band each is for, an edge's on its own side, and against the angle; and the tolerance run, if there is one for this design). A long name, band or limit is wrapped inside the page. It needs a free account. **Design data…** opens **File › Export › Data…**, for the curves to compare the maker's measurements with.

## Files and the cloud

The coating you are working on is kept in this browser as you go, signed in or not; **File › Earlier versions…** lists the copies kept along the way. With a free account, **File › Save as .coat** (Ctrl+S, or **Save** on the bar) saves it as a file. With [JEKrayPro](/jek/products/design-software/jekray/), **Save** and Ctrl+S, like **File › Save to cloud…**, keep it in the cloud with your benches, and the file stays in the File menu. Choose the folder in the window that opens, or make one there with **New folder**: put it in the folder of the benches it is for. Once in the cloud it saves itself as you work, Save keeps a version, and JEKsuite shows it with its history, forks and the Bin, like any bench. If it was saved in another tab or on another computer while you had changes here, you are asked which to carry on with, and the other is kept. Opening a .jekfilm file needs no account. Optimising, tolerancing and exporting need a free one.

**Share** (top right, or **File › Share a link…**; on a narrow screen only the File menu has it) shows the links you have, and **Make a link** there makes and copies a short link, jeksys.net/f/ and ten letters, that opens the coating as it is now. Making one is JEKrayPro's; anyone with the link can open it, without an account. What opens is a copy: changes to it do not reach yours, and changes to yours after sharing are not in the link.

**File › Export data…** writes the coating's numbers as three tables with their units: the reflectance across the band (at the smallest and largest angles judged, and the target), against the angle at λ₀ (Rs and Rp), and the layers (material, n and k at λ₀, thickness, QWOT). As CSV (a zip of one file a table), JSON, Excel, NumPy (.npz) or MATLAB (.mat), with [JEKrayPro](/jek/products/design-software/jekray/#pricing).

## On a JEKray bench

**Designing for a face.** A face's **Design a coating…** (or the lens designer's face table) opens the Coating designer on that face's glass, at the bench's wavelength, with the face's stack, and a line along the top says which face it is for. **Save to cloud…** then starts in the bench's own workspace and folder, and once saved the coating goes onto that face in JEKray, linked to it. Saving to the cloud is JEKrayPro's. With a free account, save the coating as a .coat file and choose **A coating from a file (.coat)…** in the face's Coating list.


**From a face.** A face's **Design a coating…** opens the Coating designer on that face's glass, wavelength and layers, with a line saying which face it is for. **Put it on the face** there puts the coating on the face as a copy, on the bench open in JEKray, as one step of Undo; change the coating and put it on again as often as you like. It needs a free account, as the .coat file does. If the bench has been closed, or JEKray reloaded, since, the message says so: save the coating as a .coat and choose it from the face's **Coating** list. With JEKrayPro, **Save to cloud…** puts it on the face linked to the coating.

A coating face's **Coating** list (a lens or window face, a beamsplitter cube, a prism) offers the designed coatings kept in the same cloud folder as the bench, each marked ◆, and **A coating from a file (.coat)…** for a .jekfilm on your computer. Choosing one puts its layers on the face at its design wavelength; the face keeps its own glass as the substrate. When that glass's index at the design wavelength is more than 0.005 from the one the coating was designed on, a note under it names both and gives the reflectance square on, as designed and on this glass.

The face keeps a copy of the stack, so the bench traces, shares and opens offline as it always did. A coating from the cloud stays linked to it: the face says which coating and which version it has, with **Open in the Coating designer**. When the coating is saved again in the Coating designer, the bench offers to update its faces when it is next opened (or straight away, if it is open in another tab). Nothing changes until you choose **Update the faces**, and Undo takes it back. To edit a linked face's layers on the bench instead, choose **Thin-film stack**: the face keeps the layers as its own, no longer linked.

A .jekfilm file is JSON: the coating's name, what it is for (`spec`), and its `layers`, each an index `n` and a thickness `d` in nanometres, from the outside in.

**On a lens to be made.** In the [Optics designer](/jek/docs/jekray/lens-design/#make-the-part), a face's Coating list takes a designed coating too, and **Make the part** under the lens's drawing writes its coating specification beside the part's drawing and specification, in one zip for the maker.
