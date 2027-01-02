# JEKray: a guide for AI assistants

This file teaches you, an AI assistant, how to write projects for **JEKray**, a free bench simulator for optics, fibre and electronics that runs in the browser (https://jeksys.net/jek/tools/jekray.html). A person has given it to you so that you can design an optical system for them, or rebuild one from a paper or thesis, as a `.jekray` file they can open. It describes file format version 1.

Read all of it before writing a file. The parts that matter most are **Coordinates and angles** and the **Checklist**.

## What JEKray is

- A 2D optical bench: everything lies in one plane, the bench, seen from above. x is to the right, y is up, lengths are in millimetres and angles in degrees, anticlockwise from +x.
- It traces rays exactly through real surfaces and glass, with polarisation (s is out of the bench plane, p is in it), optical path, Fresnel losses and coatings.
- A source can also be a Gaussian beam. Its diffracted field is propagated through the system by physical optics, so interference, diffraction, cavities (found and solved automatically), fibre coupling and photodiode signals come out as on a real bench.
- Fibre subsystems (fibre lasers, couplers, circulators, AOMs, EOMs, photodiodes and more) sit on the bench too, joined port to port by fibres.
- A project can have several tabs (benches), joined by pairs of link planes or fibre feedthroughs.

It works in 3D: every free-space part is placed freely in space, by its x and y, its height "z" and its facing, tip and roll (below), and light is followed through all of it: up a periscope, along a raised beam, through a part rolled about it. So a periscope, a beam raised to another height or a beam sent up into a vertical microscope is built as it is. What it cannot do: put fibre, electronic or chip parts in 3D (the 3D view leaves them out), or model mechanics (no forces on particles, no thermal effects).

## How to work

1. **Understand the system.** List every source, optic and detector with its numbers: wavelengths, powers, focal lengths, beam sizes, distances, reflectivities, frequencies. If you are rebuilding a published setup, take the numbers from the text, the figures, the methods and the supplementary material, and write down which you had to assume.
2. **Lay it out on paper first.** Choose the optical axis, place elements in order along it with their real spacings, and work out every angle from the rules below. Keep folds at 45 degrees where the real setup has them. Leave room between elements; two parts share an x and y only when one is above the other at a different "z", as in a periscope.
3. **Write the file.** Use only the types, fields and values in the reference. Leave out any field whose default is right.
4. **Record your assumptions.** Put in "notes" what the bench is, its source (a citation), each assumption and simplification, and any catalogue part numbers the person should check.
5. **Hand it over.** Give the whole file in one fenced `json` block. Tell the person to open JEKray and either paste it with Ctrl+V on the bench, or save it as `name.jekray` and use **File › Open……**.
6. **Fix what the tool reports.** When a file opens with changes, the tool lists them in an import report. If the person pastes that report back to you, correct every line and give the whole file again.

## The file

A `.jekray` file is one JSON object:

```json
{
  "format": "jekray",
  "version": 1,
  "name": "Short title of the bench",
  "notes": "What it is, where it comes from, what was assumed.",
  "elements": [ ... ],
  "fibres": [ ... ]
}
```

| field | meaning |
|---|---|
| format | always "jekray" |
| version | {{VERSION}} |
| name | the project's title |
| notes | free text shown under File › Bench notes…: purpose, citation, assumptions, parts to check |
| elements | the elements (see the reference) |
| fibres | optional: fibres between ports, each {"a": [element id, port], "b": [element id, port], "len": metres, "loss": dB/km, "disp": ps/(nm km) or leave out for standard single-mode fibre, "gamma": the Kerr nonlinearity in 1/(W km) or leave out (1.3 for standard fibre at 1550 nm; pulses strong enough undergo self-phase modulation), "ftype": "smf" (keeps polarisation, the default) or "random" (standard fibre as laid, with a "seed") or "pm" (with "key" degrees, "beat" mm and "per" dB) or "mm" (multimode), "conn": its ends, "splice" (no reflection, the default), "pc" or "apc" connectors (45 or 65 dB return loss) or "flat" cleaves (4%), "path": [{"x", "y"}, ...]} |
| assemblies | optional: lens assemblies, lenses and round stops on one axis designed together, each {"id": the group its parts carry as "group", "name", "ref": the id of a lens whose facing sets the axis, "rev": true if the light runs against that lens's facing, "cond": {"aperture": {"kind": "epd" (entrance pupil diameter, mm) or "fno", "v"}, "fields": [{"deg", "w"}], "waves": [{"nm", "w"}], "primary": index of the primary wavelength}}; the tool adds "design" (its element data’s solves, variables and merit function) itself, so leave that out. Leave it out unless asked for an assembly |
| benches | optional, for several tabs: [{"id": "b1", "name": "Laser table"}, ...]; then give each element "bench": its tab's id. A tab may have "table": {"cx", "cy", "w", "h"} (mm; whole 25 mm holes): the bench drawn at that size, in place of one that fits the parts |
| table | optional, with one tab: the same, for the bench |
| maxBounces | optional: interactions per ray (default 200). Raise it for high-finesse cavities |
| minPower | optional: rays weaker than this % of their source are dropped (default 0.1). Lower it (to 1e-4) for cavities and faint ports |
| accuracy | optional: how finely the light is worked out, "draft", "normal" (the default) or "fine": half or twice the rays and samples, a field grid of 128 or 512 points and a power floor of 1% or 0.01% for the sources that leave their rays and popN at the level's own figures. "custom" with "accCustom": {"rays": a factor on 11, "grid": 128 to 1024, "floor": %, "map", "vol", "pupil", "dip", "cone", "cav": factors 0.25 to 4}. Leave it out unless asked |
| view | optional: {"cx", "cy", "scale"}. Leave it out and the tool fits the view |
| style | optional: the bench's look, {"bg": a colour "#rrggbb" (dark as it is; light, such as "#ffffff" for a figure, drawn light with dark lines), "holes": false to hide the grid holes}. Leave it out for the dark breadboard |
| light | optional: the bench's light model, one of three, drawn and read by every part: {"rays": true, "envelope": false, "field": false} for Rays, {"rays": false, "envelope": true, "field": false} for Gaussian beams, {"rays": false, "envelope": false, "field": true} for the diffracted field (needed for a particle, a screen's Trap or Diffraction maps and a cavity's solved field); "scale": "lin", "log" (30 dB) or "log60" (60 dB) for the field, "byPower": false to draw every beam at full strength rather than as bright as the power it carries. Leave it out for Gaussian beams drawn by their power. Lamps and LEDs are rays in every model |

Give every element a unique "id" (short words like "laser" or "m1" are best) and a clear "name". Fibres and split sources refer to elements by id; a name also works.

A free-space part may also take "z": the height of its optical centre above the breadboard, in mm (75, the beam height, by default). Leave it out unless the setup really has parts at different heights: light passing above or below a part misses it, and a curved surface met off its centre turns the light up or down. Any free-space part but a link plane may take "tip": degrees it is tipped up (positive) or down out of the plane about its own across axis (a mirror as a mount's vertical knob tips it; a source sends its light up at that angle); leave it out for an upright part. It may also take "roll": degrees it is turned about its own axis (the way it faces, right-handed), which turns a cylindrical lens’s power, a grating’s grooves (rolled 90°, its orders go up and down), a waveplate’s or polariser’s axis (as for an isolator’s polarisers: a roll r acts as "axis" less r, so rolling one with a rolled source keeps them aligned), a crystal’s optic axis (a beam displacer rolled 90° walks its beam up; a doubling crystal converts the light along its turned axis) or a Dove prism’s image (by twice the roll); a rolled source turns its rays and its polarisation with it. A periscope is two mirrors one over the other at the same x and y. For a beam going along +x ("angle": 0): the lower mirror "angle": 180 (facing the beam that comes in) with "tip": 45, which sends the light straight up; the upper, at its own "z", "angle": 0 (facing the way the beam leaves) with "tip": -45, which sends it on along +x again at the new height. For a beam along another angle A, the lower mirror faces A + 180 and the upper A, with the same tips. A source may take "pattern": "cross", "grid" or "hex" (hexapolar rings) to spread its rays up and down the beam as well as across it ("line", the default, keeps them in the plane).

## Coordinates and angles

This is where most mistakes happen. "angle" means different things for different elements:

| elements | "angle" is |
|---|---|
| source | the direction the light leaves in |
| mirror, grating | the direction the reflecting face points: its normal, towards the light |
| screen, detector, fibre tip | the direction the face points: towards the light arriving |
| lens | the direction of its axis; light travelling that way meets surfaces[0] first |
| stop, waveplate, polariser, mask, filter, gain, aom, eom, link | the plane's normal: 0 (or 180) for a beam travelling along x, 90 for one along y |
| isolator | its forward direction: light travelling along it passes |
| cube | turns the diagonal: at 0 it runs like "/" |

Rules for folding a beam:

- **Mirror:** to turn light travelling in direction a (degrees) into direction b, give the mirror angle (a + 180 + b) / 2, and add 180 if the result points away from the incoming light. For example, a beam travelling +x (a = 0) sent up to +y (b = 90) needs a mirror at 135; sent down to −y (b = 270, or −90) it needs 225 (or −135). A mirror sending light straight back along −x faces 180.
- **Cube at angle 0** ("/"): light travelling +x is split into +x (transmitted) and +y (reflected); travelling −x into −x and −y; travelling +y into +y and +x. **At angle 90** ("\"): +x reflects to −y.
- **Screens and detectors** face the light: a beam travelling +x is caught by a screen at angle 180.
- **Plane elements** (waveplates, polarisers and so on) at angle 0 sit across a beam travelling along x.

Signs:

- **Mirror "R"** is positive when concave towards the light it faces (focal length R/2) and negative when convex.
- **Lens surfaces** follow the usual optical convention along the lens axis: R > 0 has its centre downstream. A biconvex lens is [{"R": 51.5}, {"R": −51.5}]; a plano-convex lens with its curved side first is [{"R": 51.5}, {"R": null}].
- A source's **"z0"** is how far ahead of the source its waist is.
- **Polarisation:** s is out of the bench plane and p is in it. A free-space source takes "pol": "s" or "p" (or "linear" with "polAngle" counted from p); a fibre laser takes "pol": "s", "p", "linear" (with "polAngle" counted from s), "rcp" or "lcp". When a paper's polarisation lies along the direction you have drawn in the plane, that is p.

## Building blocks

- **Lens from a catalogue:** a singlet is two surfaces, one gap and one material. Thorlabs LA1509 (N-BK7, f = 100 mm, Ø25.4 mm) is {"type": "lens", "diameter": 25.4, "surfaces": [{"R": 51.5}, {"R": null}], "gaps": [3.6], "materials": [{"glass": "N-BK7"}]}. Take R, the centre thickness, the glass and the diameter from the catalogue, put the part number in the name, and list parts you are unsure of in the notes. An achromatic doublet is three surfaces, two gaps and two materials.
- **Ideal lens or microscope objective:** when the prescription is unknown, use a mask with a perfect-lens delay: {"type": "mask", "name": "Objective, f 3 mm, NA 0.8", "length": 2 × f × tan(asin(NA)), "delay": "-(sqrt(r^2+9)-3)/lambda"}. Here 9 is f² and 3 is f, in mm; the length is the entrance pupil's diameter. It focuses without aberration, and a screen at its focus shows the vector focal field.
- **Gaussian laser:** {"type": "source", "gauss": true, "w0": waist radius mm, "z0": mm to the waist, "wavelength": nm, "power": mW, "pol": "s", "rays": 1, "width": 2 × w0}. To see the diffracted beam, give the file "light": {"field": true} (it is the bench's, for every source), and use a few rays (1 to 5) with gauss.
- **Collimated launch from a fibre:** a fibre tip ("fibre") joined to a fibre network, facing a lens one focal length away.
- **Two beams from one laser:** give the second source "splitFrom": the first's id. They then interfere, with "splitPhase" (degrees) and "splitPath" (mm of extra fibre) between them, and fringes wash out over the laser's "coh".
- **Beam dump:** a small screen facing the beam. A closed stop masks the field, but the thin guide line of a Gaussian beam still passes it.
- **Cavity:** two or more mirrors facing each other. The tool finds it, reports finesse, FSR, modes and stability, and solves the steady state. Set "maxBounces" to about 40 and "minPower" to 1e-4.
- **Photodiode signals:** a "detector" (free space) or an fcomp "pd" (fibre) reads DC and beat notes. "demodF" in MHz mixes the output down: with an EOM at the same frequency on the light going to a cavity, the reflected light gives a Pound–Drever–Hall error signal.
- **Short pulses:** give a source (or a fibre laser) "tau" in fs, with "pshape", "rep" and "power" as the average power. Glass, prisms, gratings, chirped mirrors ("gdd" on a mirror) and fibres then disperse it, and screens and detectors show the pulse that arrives: its duration, chirp (GDD, TOD) and arrival time. A grating compressor is two parallel gratings facing each other, the order chosen by "blaze"; a prism compressor is two equilateral prisms near minimum deviation, the second turned by 180 degrees with its faces parallel to the first's. Use few rays (1 to 3): each pulsed source also traces 33 reference rays across its spectrum.
- **A laser from parts:** a gain element ("g0", "isat", "centre" on the lasing line) between two mirrors, one partly transmitting, and a weak seed source at the lasing wavelength to find the cavity. Above threshold the output leaves the partly transmitting mirror as a beam.
- **Vapour cell spectroscopy:** a "cell" on the beam, the source's wavelength on the line in vacuum nm. For saturated absorption, a weak probe and a strong pump from one laser ("splitFrom") crossing the cell in opposite directions along the same line, the probe onto a detector. A magnetic field along the cell ("bField", gauss) splits the lines: for a DAVLL lock, a linearly polarised probe through a cell at about 50 to 100 G, a quarter-wave plate at 45 degrees, a polarising cube and a detector on each port; for a Faraday filter, the cell (heated, a few hundred gauss) between crossed polarisers. Polarisation spectroscopy needs no field: a circularly polarised pump (a quarter-wave plate on it) against a linearly polarised probe, the probe then through a cube at 45 degrees onto two detectors.
- **Higher-order and vortex beams:** give a Gaussian source "tem": "hg" with "hm" and "hn", or "tem": "lg" with "lp" and "ll" (the vortex charge); "w0" is the waist of the Gaussian the mode is built on. For an SLM, use a mask: "delay" "theta/(2*pi)" is a spiral phase plate of charge 1, "mod(x/0.1 + theta/(2*pi), 1)" a fork hologram of period 0.1 mm, and "mod(x/0.1, 1)" a blazed grating. Raise the source's "popN" if the tool flags the mask's detail as finer than its grid.
- **Optical traps (atoms, nanoparticles):** focus the trapping light. For atoms, put a small screen at the focus with "absorb": false and "trap" set to the atom ("Rb87", "Cs133" and so on). For a nanoparticle, put a "particle" part at the focus with "trapMat", "trapR" (nm) and "trapMed". Its Trap tab finds where it sits and gives the depth, trap frequencies each way and scattering, from every beam through its region (so two counter-propagating beams of one laser make a standing-wave trap). For a sphere in water, put the focus inside a block of "Water" so the optics are right too.
- **Light scattered by a particle:** the same "particle" part; its Scattering tab gives the cross-sections, the power it scatters and the pattern. "trapShape" makes it a rod ("cylinder", "capsule") or a "spheroid" with "trapLen" (nm), its "angle" (the axis in the bench plane) and "trapTilt"; the diameter is twice "trapR". "scatModel" "auto" takes Lorenz–Mie for a sphere and a dipole array for other shapes. A tight focus (NA above 0.3) is taken as its full vector field, a gentler beam as a plane wave. "scatNA" and "scatDir" set the cone whose share of the scattered light is read.
- **Aberrations of an imaging system:** a fan source (collimated for an object at infinity, or with a "divergence" for a point object), the optics, and a screen at the image. The screen's Aberrations tab sweeps the source across the field ("abAng" degrees, or "abH" mm of object height) and gives Seidel's coefficients (W040, W131, W22T, W311), Zernike terms along the meridian, spot diagrams, field curvature and distortion, for the tangential section. Put a "stop" where the system's aperture stop is (in front of, between or behind the lenses): each field's chief ray is aimed through its centre.
- **Frequency doubling:** a Gaussian laser focused into an "nlc" (a periodically poled crystal: "material" "ppln" or "ppktp", "nlLen" mm, "temp" °C, "axis" the polarisation that converts), its waist in the crystal's middle (the crystal is a block of index n, about 2.1 for PPLN, so a focus aimed at its middle in air lands further in: aim L/(2n) past its entrance face); leave "period" at 0 for the best period for that beam, or give it in µm (then the temperature tunes it). The second harmonic leaves as its own beam; separate it with a short-pass "filter". Focus so the crystal is about 2.84 confocal parameters long for the most harmonic.
- **Self-phase modulation and solitons:** a pulsed fibre laser ("tau", "rep", "power") into fibre long and strong enough for a nonlinear phase (standard fibre has "gamma" 1.3 /(W km)); the fibre tip's beam carries the reshaped spectrum to a screen's Pulse tab. Anomalous dispersion (standard fibre at 1.55 µm) with peak power |β₂|/(γT₀²) makes a soliton.
- **Fibre amplifier:** an fcomp "amp" between fibres; its spontaneous emission reaches the fibre photodiodes and sets their noise.
- **Millimetre waves (RF):** these are the parts of JEKrf, JEKray's page opened as jekray.html?rf (a bench with them still opens in JEKray). A feed horn is a source with "mmw": {"kind": "corrugated" (or "smooth", "diagonal", "gauss"), "ghz": frequency, 1 to 3000, "dbm": power, "a": aperture radius mm, "L": slant length mm}; it sets its own wavelength, waist and power, so leave those out. A receiving horn is a detector with "mmw": {"kind", "a", "L"}, "material": "custom" and "resp" in A/W; it reads the power its mode takes in. Its front end, "rx": "video" (a square-law detector: "rv" V/W, "nep" pW/√Hz, "vbw" MHz, a single pole) or "mixer" ("lo" GHz, "cl" dB of conversion loss, "trx" K, "ifbw" MHz, a single pole, "tant" K looked into, and "sideband": "ssb", the default, with "trx" an SSB temperature and the image terminated cold, or "dsb", with "trx" a DSB temperature and the noise of both sidebands). An RF lens is a lens with "mmw": {}, drawn white, and takes the RF dielectrics as its glass: "HDPE", "PTFE", "Rexolite", "TPX", "HR silicon", "Fused quartz (RF)", "Alumina", "Nylon". Other parts (mirrors, polarisers as wire grids, screens as loads) are used as they are; give them "mmw": {} to list them under the RF tab. An optical source cannot go past 1 mm (1e6 nm).
- **Several tabs:** give "benches" and each element's "bench". Join tabs with two "link" elements sharing a "pair" name (free space), or two fibre feedthroughs (fcomp "thru") sharing a "pair" (fibre).

## Checklist

Before you answer, check each of these:

- [ ] Every element's "type" and every field is in the reference below, spelt exactly, with values in range and the listed options for strings.
- [ ] Every "id" is unique; every fibre end and "splitFrom" names an existing element; every fibre uses a port that exists, and no port twice.
- [ ] Every angle follows the rules above. Trace the main beam by hand, element by element, and check where it goes after each one.
- [ ] Mirrors face the light they reflect, and screens and detectors face the light they catch.
- [ ] Distances and focal lengths match the source material, and lenses sit at the right distance from foci and waists.
- [ ] No two elements share a position (x, y and height); elements are not inside each other. Parts one over the other, such as a periscope's two mirrors, differ in "z".
- [ ] "notes" records the source, every assumption, anything simplified to fit the plane, and parts to check.
- [ ] The output is a single valid JSON object: no comments, no trailing commas.

## The import report

When a file is opened, JEKray lists anything it could not use as written: an unknown type or field, a value out of range, an unknown glass (which falls back to n = 1.5), a fibre that could not be joined, a link plane without a partner, two elements in one place (the same x, y and height). The person can copy this report back to you. Fix every item and give the whole corrected file again.

## Part packs

A person may instead ask for a **part pack**: a set of ready-made parts and glasses (a catalogue, a course kit) that they install with **Tools › Part packs and modules…** and then add from **+ Add › Packs**. A pack is one JSON object, {"format": "jekpack", "version": 1, "id": "maker.name" (2 to 64 lower-case letters, digits, dots, dashes or underscores), "name", "author", "packVersion", "description", "licence", "glasses": [{"glass": a name, "table": {"wl": [µm], "n": [...]}} or {"glass", "nd", "vd"}], "parts": [{"name", "summary", "group", "elements": [elements exactly as in a .jekray file, positioned about (0, 0)], "fibres": [...]}]}. A material naming one of the pack's glasses gets its data. Packs hold data only: never add "code" or "scripts", which make the tool refuse the pack.

## Element reference

Every element has "type", "id" (any unique string), "name", "x", "y" (mm) and "angle" (degrees), and "bench" (a tab id) when there are several tabs. The other fields are listed with the value the tool uses if you leave them out. Leave out anything you do not need to change.

Any element but a drawing may also have "lineColour" and "fillColour", each "#rrggbb": its own colours on the bench and in exported pictures. Every line of the part is drawn in the line colour and its body in the fill colour, as see-through as the tool draws it. Leave them out and the part is drawn in the tool’s own colours. They change nothing about the light.

Any element may also have "suppressed": true: it is kept in the file but taken out of the bench, as a suppressed CAD feature is, until the person unsuppresses it (right-click › Unsuppress in the Bench panel’s list). It is not drawn and nothing meets it: the light passes where it stands, and fibres or wires plugged into it count as unplugged at its end. Leave it out for a part in use.

### "source": Source

A light source: a fan of rays and, its field starting from a Gaussian beam or from even illumination across the fan, a diffracted field that can be shown. "gauss": true, a new source’s, starts its field from the Gaussian beam; the bench’s light turns the rays or the beams off.

**angle:** the direction the light leaves in (0 = travelling +x).

| field | default | meaning |
|---|---|---|
| wavelength | `633` | nm, 100 to 1000000 (1 mm); longer waves come from an RF feed horn (mmw). |
| width | `4` | mm: the full width of the ray fan (follows the beam when gauss is true). |
| softAuto | `true` | true (the default) sets soft for the field grid: 8% of the width at popN 256, in proportion to 256/popN; false keeps soft as given. |
| soft | `0` | mm: without gauss, the field of the fan is a uniform top-hat of its width whose edge rises over this distance (10% to 90%); 0 is a hard edge. |
| divergence | `0` | degrees, full angle of the fan, up to 360 (a lamp shining all round: its rays evenly spaced, none doubled); negative converges. |
| gauss | `false` | true (a new source’s): its field starts from a Gaussian beam, w0 and z0; false: from even illumination across the fan (a uniform pupil, its edge soft). |
| w0 | `0.35` | mm: the 1/e² waist radius. |
| z0 | `0` | mm: how far ahead of the source the waist is (negative: behind it). |
| popN | `256` | grid points for the field: 128, 256, 512 or 1024. At the bench's accuracy's own figure (Draft 128, Normal 256, Fine 512) it follows the accuracy. |
| popModel | `"auto"` | "auto" (round when it can be) or "2d". |
| traceRays | `true` | always true: the bench’s light (rays) turns the rays off, for every source. |
| pol | `"unpolarised"` | "unpolarised", "s" (out of the bench plane), "p" (in the plane) or "linear" (then polAngle). |
| polAngle | `45` | degrees from p, for pol "linear". |
| lines | `[]` | extra wavelengths in nm, up to 12. |
| rays | `11` | number of rays in the fan, 1 to 1001 (use 1 to 11 with gauss); a lamp's rays in all. Left at the bench's accuracy's own figure (11, a lamp 500, a flat lamp 180 at Normal; half at Draft, twice at Fine) it follows the accuracy. |
| power | `1` | mW. |
| coh | `0` | coherence length in mm, with cmode "line"; 0 for a single frequency. |
| splitFrom | `null` | id of another source this one is split from (same laser, so they interfere); null for a laser of its own. |
| splitPhase | `0` | degrees of phase against the source it is split from. |
| splitPath | `0` | mm of extra fibre before this launch, against the other. |
| lineshape | `"lorentz"` | "lorentz" or "gauss": the laser line’s shape, with coh. |
| cmode | `"single"` | "single" (one frequency: every path interferes), "line" (a line of its own, from coh and lineshape) or "broad" (incoherent, broadband light of bandwidth bw: only near-equal paths interfere). |
| bw | `40` | bandwidth in nm (FWHM), with cmode "broad": the coherence length is wavelength² / bw. An LED’s (20 left out) is traced as real wavelengths. |
| m2 | `1` | beam quality M² ≥ 1. |
| tem | `"gauss"` | "gauss" (TEM00), "hg" (a Hermite–Gauss mode HG_mn) or "lg" (a Laguerre–Gauss mode LG_pl, a vortex of charge l when l ≠ 0), built on a Gaussian of waist w0; a higher-order mode uses the 2D field model and ignores m2. |
| hm | `1` | HG m: nodes across the beam in the bench plane, 0–10. |
| hn | `0` | HG n: nodes out of the bench plane, 0–10. |
| lp | `0` | LG p: radial order (rings), 0–10. |
| ll | `1` | LG l: vortex charge, −10 to 10; its phase is a delay of l·theta/2π waves, as a vortex mask of charge l writes it. |
| tau | `0` | fs: a mode-locked laser’s pulse duration (intensity FWHM at its transform limit); 0 for a continuous laser. Above 0 the source is a Pulsed laser, otherwise a CW laser. Its bandwidth then sets coh. |
| pshape | `"sech2"` | "sech2" or "gauss": the pulse’s shape. |
| rep | `80` | MHz: the repetition rate (power is the average power). |
| gdd0 | `0` | fs²: the chirp the pulse leaves the laser with (0 at its transform limit). |
| fibre | (none) | optional {"core": µm, "na": NA}: a launch from a single-mode fibre, which sets w0 and z0 itself. |

### "mirror": Mirror

A mirror, flat or curved (spherical, conic or aspheric), partly transmitting if it reflects less than 100%.

**angle:** the direction its reflecting face points (its normal, towards the light it reflects).

| field | default | meaning |
|---|---|---|
| length | `25` | mm: the mirror’s width across the bench. |
| reflect | `100` | % reflected, 0 to 100 (the rest is transmitted, unless transmit says otherwise). |
| offset | `0` | mm: an off-axis segment of the parent surface, this far from its vertex. |
| k | `0` | conic constant (0 sphere, −1 paraboloid). |
| R | `null` | mm radius of curvature, null for flat. Positive: concave towards the light it faces (focuses, f = R/2); negative: convex. |
| gdd | `0` | fs² added to each reflection (a chirped mirror; negative compresses a pulse); 0 for an ordinary mirror. |
| mapScale | `"lin"` | "lin", "log" (30 dB) or "log60" (60 dB): the irradiance map of the light arriving (its Diffraction tab, as a screen’s). |
| vectorFocus | `"auto"` | "auto", "on" or "off": the vector focus model for steep beams arriving. |
| mtfFreq | `50` | lp/mm at which its Diffraction tab quotes the MTF. |

### "lens": Lens

A lens of any number of surfaces (singlet, doublet, asphere, diffractive, cylinder, axicon) in real glass.

**angle:** the direction of its optical axis. Surface 1 is on the side the axis points away from: at angle 0 light travelling +x meets surfaces[0] first.

| field | default | meaning |
|---|---|---|
| diameter | `25.4` | mm. |
| surfaces | two flat surfaces | list of surfaces in the order the light meets them at angle 0, each {"R": mm or null for flat, "k": conic, "A": [aspheric a4, a6, …], "coat": coating ({"mode": "bare" \| "ar" \| "custom" \| "band" \| "stack" \| "mirror"}; a mirror coating reflects all it can and passes nothing, "metal": "ideal" \| "Al" \| "Ag" \| "Au" for its reflectance), "semi": optional clear radius, mm (the lens’s own unless given), "hole": optional, mm: a hole about the axis where there is no surface, so the light meets the next surface stacked on this one, or goes on, "fresnel": optional, mm: a Fresnel face, its curve cut into rings this wide, each keeping the face’s slope where it is but brought back to its vertex plane with a sheer riser between rings (light meeting a riser is lost, as on a real one), so the lens can be far thinner (a flat face stays flat)}. A gap of 0 stacks the next surface on this one at the same vertex: each then applies between its hole and its clear radius (a spot mirror in a hole, a flat ground into a face’s middle, a mirrored annulus round a clear centre). Standard sign convention: R > 0 has its centre of curvature on the far side (downstream). |
| gaps | `[3]` | mm: centre thicknesses between successive surfaces (one fewer than surfaces); 0 stacks the next surface on this one (the two share a vertex, each applying between its hole and its clear radius). |
| materials | `[{"glass":"N-BK7"}]` | one material per gap, e.g. {"glass": "N-BK7"}. |
| cyl | (none) | optional: "plane" for a cylindrical lens with power in the bench plane, "out" for power out of it. |
| design | (none) | optional: nm, the wavelength the lens was designed for (an imported lens file’s primary wavelength); for the reader only, it changes nothing in the trace. |
| epd | (none) | optional: mm, the entrance pupil diameter it was designed for (an imported lens file’s): the aperture written when it is exported, and a design made of it starts with; it changes nothing in the trace. |
| mount | (none) | optional, a made-to-order RF lens only: {"kind": "flange", "width": mm out from the rim, "thick": mm along the axis, "holes": bolt holes (0 to 12), "hole": their diameter, mm}, on the circle through the flange’s middle. Outside the lens: not traced. |
| zoned | (none) | optional, a made-to-order RF lens of two faces only: {"ghz": its zone frequency} to have it cut in zones, whole layers a wave of path deep at that frequency taken out of its curved face where it is thick. The bench traces it as cut (a ray meeting a step’s wall is lost); the RF designer, its weight and its quote take it as cut too. |
| make | (none) | optional: what the lens is made to, for its drawing and Make the part (each value optional; one not given follows the lens designer’s tolerance settings, else a commercial grade): {"qty": quantity ordered, "diaTol": mm, the diameter’s tolerance (+0/−diaTol), "ctTol": ± mm on each centre thickness, "cent": centring 4/, arcminutes, "faces": one per surface, each {"finish": "polished" \| "ground", "form": fringes of power and "irr": fringes of irregularity at 632.8 nm (3/form(irr)), "sd": scratch-dig to MIL-PRF-13830B as "60-40", "chamfer": mm, the widest protective chamfer at 45°}}. |
| asphere | (none) | true for an asphere: only an asphere’s surfaces take a conic ("k"), aspheric terms ("A") and freeform terms ("F": {"mn": c_mn} for c_mn x^m y^n added to the sag, x up out of the bench plane and y across it; m even; "20", "02", "21", "03", "40", "22", "04", "41", "23", "05", "60", "42", "24", "06"); a plain lens’s are spheres. |
| diffractive | (none) | true for a diffractive lens: its surfaces may take phase terms ("ph": [c1, c2, c3, c4], radians, the phase c1 ρ² + c2 ρ⁴ + c3 ρ⁶ + c4 ρ⁸ with ρ the height on the face in mm), in the order of diffraction "diffOrder" (1 unless given); all the light is taken to go into that order. Its power there is -diffOrder λ c1 / π. |
| diffOrder | (none) | optional: a diffractive lens’s order of diffraction, a whole number (1 unless given). |
| graded | (none) | true for a graded-index lens (a GRIN rod lens): each of its glasses may grade from its axis, "grad": [g2, g4, g6] in its material, the index n(r) = n + g2 r² + g4 r⁴ + g6 r⁶ with r in mm (n the glass’s own); rays in it curve. A rod whose index falls as n0 (1 - A r²/2) has g2 = -n0 A / 2 and a pitch 2π/√A. |

### "screen": Screen

A screen: records the rays and the field arriving on its face, and gives spot size, profile, PSF, MTF, Strehl and more.

**angle:** the direction its face points: towards the light it records.

| field | default | meaning |
|---|---|---|
| length | `25` | mm: the width of its face. |
| R | `null` | mm: a curved screen; negative puts its centre of curvature on the side the light comes from (like a retina); null for flat. |
| binWidth | `0` | mm for the binned intensity; 0 chooses. |
| binInterp | `true` | true interpolates the rays into the bins. |
| mapScale | `"lin"` | "lin", "log" (30 dB) or "log60" (60 dB) irradiance map. |
| vectorFocus | `"auto"` | "auto", "on" or "off": the vector focus model for steep beams. |
| trap | `"none"` | "none", an atom ("Rb87", "Rb85", "Cs133", "K39", "K41", "Na23") to read an optical trap for near this screen (the Trap tab): where it sits, depth, trap frequencies each way and scattering, from every beam through the screen’s region. A particle is a Particle part of its own; a file with "sphere" here opens with its particle moved onto one. |
| trapF | `"avg"` | for atoms, the ground hyperfine level they are in: "avg" (the centroid), "lo" or "hi" (F = I ∓ 1/2); it moves the lines by a few GHz, which matters close to them (the tune-out wavelength between D1 and D2 moves by picometres). |
| mtfFreq | `50` | lp/mm at which the MTF is quoted. |
| abSrc | `""` | the id of the fan source the Aberrations tab sweeps across the field ("" for the first reaching the screen). |
| abAng | `2` | its largest field angle, degrees, for a collimated source. |
| abH | `1` | its largest object height, mm, for a diverging source (a point object). |
| abN | `7` | fields across, 3 to 21. |
| abRays | `61` | rays in each field’s fan, odd, 11 to 401. |
| phosphor | (none) | true: a phosphor screen, whose face glows where the light lands and fades after the light moves on, leaving a trail (from the rays, or the diffracted field when it is shown); its face shows the glow in 3D. Made by the picker’s Phosphor. |
| decay | (none) | a phosphor screen’s decay time, s: the glow falls to 1/e of its brightness this long after the light leaves (0.01 to 120). |
| glow | (none) | a phosphor screen’s glow colour, "#rrggbb". |

### "stop": Stop

An aperture: iris, pinhole, slit, double slit, multiple slits, knife edge or opaque disc.

**angle:** its normal: 0 for a beam travelling ±x (the blades then lie along y).

| field | default | meaning |
|---|---|---|
| aperture | `5` | mm: the opening (an iris’s diameter, a slit’s width). |
| outer | `25.4` | mm: the plate’s diameter (an opaque disc has none: its aperture is its diameter). |
| shape | `"round"` | one of the stop shapes below. |
| sep | `0.5` | mm: a double slit’s centre-to-centre separation. |
| pitch | `0.2` | mm: the pitch of multiple slits. |
| count | `5` | the number of multiple slits, 2 to 400. |
| offset | `0` | mm: the opening’s centre along the stop. |
| height | `0` | mm: a slit’s height out of the plane (0 unlimited). |
| side | `1` | 1 or −1: which side a knife edge covers. |

### "block": Beam block

A beam block: a stack of blackened blades between two plates. All the light that meets it stops there.

**angle:** the way its blades face: 0 for a beam travelling ±x.

| field | default | meaning |
|---|---|---|
| length | `38` | mm: how wide its blades are across the beam. |
| height | `19` | mm: how tall the stack is. |
| depth | `22` | mm: how deep the stack is along the beam. |

### "cube": Beam splitter cube

A beam-splitter cube: non-polarising or polarising. "npbs" takes reflect (%), "pbs" reflectS and reflectP (%).

**angle:** turns its internal diagonal. At 0 the diagonal runs like "/": light travelling +x reflects to +y, travelling −x reflects to −y, and it transmits straight on. At 90 the diagonal is "\": +x reflects to −y.

| field | default | meaning |
|---|---|---|
| size | `12.7` | mm edge length. |
| mode | `"npbs"` | "npbs" or "pbs". |
| reflect | `50` | % reflected, for "npbs". |
| reflectS | `99` | % of s reflected, for "pbs". |
| reflectP | `1` | % of p reflected, for "pbs". |
| material | `{"glass":"N-BK7","abs":0}` | e.g. {"glass": "N-BK7"}. |
| coat | `{"mode":"bare","R":4}` | coating on its outer faces (see Coatings). |

### "prism": Prism

A glass prism or window.

**angle:** rotates the prism about its centre; check the result on the bench.

| field | default | meaning |
|---|---|---|
| shape | `"right"` | one of the prism shapes below. The equilateral prism's apex points along +x at angle 0, so a beam along +x meets the apex; a pentaprism or Pellin–Broca prism takes light in along +x through its first face. |
| size | `20` | mm (a pentaprism's or Pellin–Broca's first face; ignored for a polygon). |
| thickness | `5` | mm (for a window). |
| material | `{"glass":"N-BK7","abs":0}` | e.g. {"glass": "N-BK7"}. |
| coat | `{"mode":"bare","R":4}` | coating on its faces. |

### "waveplate": Waveplate

A waveplate (retardance in waves).

**angle:** its normal: 0 for a beam travelling ±x.

| field | default | meaning |
|---|---|---|
| length | `25.4` | mm aperture. |
| retard | `0.25` | retardance in waves (0.25 quarter-wave, 0.5 half-wave, or any value). |
| axis | `45` | degrees: the fast axis from p. |

### "polariser": Polariser

A linear polariser.

**angle:** its normal: 0 for a beam travelling ±x.

| field | default | meaning |
|---|---|---|
| length | `25.4` | mm aperture. |
| axis | `0` | degrees: the transmission axis from p (0 passes p, 90 passes s). |

### "mask": Mask

A thin mask with an amplitude and a delay (in waves) written as formulas: also the way to model an ideal lens or objective.

**angle:** its normal: 0 for a beam travelling ±x.

| field | default | meaning |
|---|---|---|
| length | `25.4` | mm aperture. |
| amp | `"1"` | amplitude transmission as a formula in x (mm along the mask), y (mm out of the plane), r, theta, lambda (mm) and pi; e.g. "1" or "circ(r/2)". |
| delay | `"0"` | delay in waves as a formula in the same variables. An ideal lens of focal length f mm: "-(sqrt(r^2+f^2)-f)/lambda" (write f as a number). |
| preset | `"custom"` | leave "custom". |

### "grating": Grating

A diffraction grating, reflecting or transmitting.

**angle:** the direction its ruled face points (like a mirror for mode "reflect").

| field | default | meaning |
|---|---|---|
| length | `25` | mm. |
| lpmm | `600` | lines per mm. |
| mode | `"reflect"` | "reflect" or "transmit". |
| blaze | `500` | nm blaze wavelength. |
| eff | `80` | % into the first order at the blaze. |

### "fibre": Fibre

A fibre tip: takes free-space light into a fibre by mode overlap, and sends a fibre network’s light out.

**angle:** the direction its face points: towards the light it takes in, and the way it sends light out. Its fibre port is on the back.

| field | default | meaning |
|---|---|---|
| length | `2.5` | mm: the ferrule face width. |
| core | `4.4` | µm core diameter (mode field set from core and NA). |
| na | `0.12` | numerical aperture. |
| emitRays | `5` | rays in the fan it sends out, 0 to 51. |
| coll | `0` | mm: the focal length of a collimating lens on the tip (0, the default, for a bare tip). With one, a single-mode tip sends out a collimated beam of 1/e² radius λf/(π w), w the fibre mode, and takes in by that beam's mode. |
| popN | `256` | grid points for the field of the beam it sends out: 128, 256, 512 or 1024; at the bench's accuracy's own figure (Draft 128, Normal 256, Fine 512) it follows the accuracy. |
| popModel | `"auto"` | "auto" (round when it can be) or "2d" (always 2D, with polarisation). |

### "detector": Photodetector

A free-space photodiode with an amplifier: DC, beat notes, RF spectrum, oscilloscope trace and a mixer output.

**angle:** the direction its face points: towards the light.

| field | default | meaning |
|---|---|---|
| length | `3.6` | mm: the active area’s diameter, or a rectangular one’s width. |
| material | `"si"` | one of the detector materials below. |
| resp | `0.5` | A/W, used when material is "custom". |
| gain | `10000` | V/A transimpedance; a PDVA-Si’s is one of 1500, 4750, 15000, 47500, 150000, 475000, 1.5e6 and 4.75e6. |
| bandwidth | `1000000` | Hz: the amplifier’s 3 dB bandwidth, a single pole; its noise counts over π/2 times it. |
| dark | `1` | nA dark current. |
| ampNoise | `2` | pA/√Hz input noise. |
| vmax | `10` | V output limit. |
| demodF | `0` | MHz: mix the output down at this frequency (0: no mixer). With an EOM at fm, this gives a PDH error signal. |
| demodPhase | `0` | degrees: the mixer’s phase. |

### "spectrometer": Spectrometer

A free-space spectrometer: the light through its entrance (a slit, or a fibre core) is spread by wavelength over a detector array. Its Readout plots counts against wavelength, with the peak, its width, the resolution, the throughput and the signal-to-noise. "preset" picks a kind of instrument and sets the rest; any field given as well overrides it (and makes it "custom", except the integration time, which is how it is run, not what it is).

**angle:** the direction its entrance faces: towards the light arriving (180 for light travelling +x).

| field | default | meaning |
|---|---|---|
| length | `24` | mm: its face across the bench, fixed. |
| entrance | `"slit"` | "slit" or "fibre". |
| slit | `25` | µm: the slit’s width, across the bench; it sets the resolution with the array. |
| slitH | `1` | mm: the slit’s height. |
| core | `400` | µm: a fibre entrance’s core diameter. |
| na | `0.13` | the largest NA of light it takes in. |
| wmin | `200` | nm: the shortest wavelength on the array. |
| wmax | `1100` | nm: the longest. |
| pixels | `2048` | the array’s pixels. |
| pitch | `14` | µm: the pixel pitch. |
| sensor | `"si"` | "si", "ingaas" or "ingaasx". |
| tint | `10` | ms: integration time. |
| well | `60000` | electrons: full well. |
| read | `30` | electrons rms: read noise. |
| dark | `50` | electrons per second per pixel. |
| preset | `"compact"` | "compact" (200 to 1100 nm, silicon CCD), "hires" (550 to 650 nm), "fibrevis" (350 to 1000 nm, fibre entrance), "nir" (900 to 1700 nm, InGaAs), "swir" (1000 to 2500 nm, extended InGaAs) or "custom". |

### "ccd": CCD sensor

A CCD sensor: a grid of pixels, or one row of them, that turns the light on each into counts. Photons become electrons at the quantum efficiency with shot noise, dark current adds, the well clips (anti-blooming), the read adds its noise and the converter gives whole counts. Each beam is read as its diffracted field on the face; a lamp, which has no field, ray by ray. line: true is the one row. arr: {} makes it a wavefront sensor (Shack–Hartmann): a plate of lenslets over its pixels.

**angle:** the direction its face points: towards the light it records.

| field | default | meaning |
|---|---|---|
| nx | `1024` | pixels along the bench. |
| ny | `1024` | pixel rows out of the bench plane (1 on a line sensor). |
| pitch | `5` | µm: pixel pitch (pixels are square on an area sensor). |
| pixH | `200` | µm: a line sensor’s pixel height. |
| fill | `100` | %: the sensitive part of each pixel’s area, a rectangle at its middle. |
| sensor | `"si"` | "si", "ingaas", "ingaasx" (quantum efficiency curves by wavelength) or "flat" (qe at every wavelength). |
| qe | `50` | %: the flat sensor’s quantum efficiency. |
| exposure | `1` | ms: how long the pixels gather light. |
| well | `20000` | electrons a pixel holds; more is drained away (no blooming). |
| read | `10` | electrons rms: read noise. |
| dark | `1` | electrons a second per pixel: dark current. |
| gain | `0` | electrons a count; 0 puts the full well on the converter’s last count. |
| bits | `12` | the converter’s bit depth. |
| offset | `50` | counts read with no light. |
| noise | `true` | false gives the mean frame: no shot, dark or read noise drawn. |
| seed | `1` | the noise’s seed: one seed, one frame. |
| bayer | `"none"` | "none" (monochrome) or a colour mosaic: "RGGB", "BGGR", "GRBG", "GBRG" (the top-left 2×2, row by row). |
| fR | `600` | nm: the red filter’s centre. |
| fG | `540` | nm: the green filter’s centre. |
| fB | `460` | nm: the blue filter’s centre. |
| fW | `90` | nm: the colour filters’ width (FWHM), each a Gaussian passband. |
| fT | `90` | %: the colour filters’ peak transmission. |
| view | `"counts"` | "counts", "log" or "colour" (the demosaiced picture of a Bayer sensor): how the frame is shown. |
| length | `5.12` | mm: the sensor’s width, nx × pitch (worked out; set nx and pitch). |

### "faraday": Faraday rotator

A Faraday rotator (non-reciprocal).

**angle:** its normal, and the direction of its magnetic field: the sense of rotation depends on the direction of travel against it.

| field | default | meaning |
|---|---|---|
| length | `5` | mm: the aperture, the bore through its housing. |
| outer | `15` | mm: the housing’s outer diameter, at least 2 more than the aperture. It stops all light that meets it. |
| rotation | `45` | degrees of rotation. |

### "isolator": Optical isolator

An optical isolator (polariser, 45° Faraday rotator, polariser).

**angle:** its forward direction: light travelling along the angle passes, light travelling against it is blocked.

| field | default | meaning |
|---|---|---|
| length | `5` | mm: the aperture, the bore through its housing. |
| outer | `15` | mm: the housing’s outer diameter, at least 2 more than the aperture. It stops all light that meets it. |
| axis | `0` | degrees: the input polariser from p. |
| extinction | `40` | dB, 0 to 80. |

### "stl": STL object

An STL object: a shape brought in from a .stl or STEP (.step, .stp) file (a mount, a housing, a baffle), opaque, every ray that meets it stopped where it lands, as a beam block; or, with a material, a clear solid (a light pipe, a moulded lens), its faces refracting as any glass’s. Its triangles ("mesh") are written by JEKray when the person imports the file (a STEP file’s solids are tessellated by OpenCascade, as one object or one for each part, grouped); you cannot write one, so leave STL objects out of the file and tell the person to bring theirs in with Open ▾ → Import an object (.stl, .step), or drop the file on the bench.

**angle:** the way the object’s own +x (as in its file) points; its tip and roll turn it as any part’s.

| field | default | meaning |
|---|---|---|
| mesh | `null` | its triangles, written by the tool when a .stl file is imported: leave it out. |
| units | `"mm"` | the file’s units: "mm", "cm", "m", "in", or "other" with "scale" (a STEP file’s own, as it declares them). |
| scale | `1` | mm per unit of the file, with "units": "other". |
| src | (none) | where its shape came from in the person’s cloud files, written by JEKray when one is imported from there: leave it out. |
| stock | (none) | set by JEKray on a piece of a stock holder (an optic’s panel, Holder): leave it out. |

### "crystal": Crystal

A birefringent crystal: beam displacer, Wollaston prism or Glan–Taylor polariser.

**angle:** the direction of its entrance face’s normal (0 for light travelling ±x).

| field | default | meaning |
|---|---|---|
| shape | `"displacer"` | one of the crystal shapes below. |
| crystal | `"calcite"` | one of the crystals below. |
| size | `10` | mm aperture. |
| length | `10` | mm length along the beam. |
| axisAngle | `45` | degrees: the optic axis from the normal, for a displacer. |
| wedge | `30` | degrees: the wedge angle, for Wollaston and Glan–Taylor. |

### "filter": Filter

A filter: long-pass, short-pass, band-pass or neutral density, optionally reflecting what it rejects (a dichroic).

**angle:** its normal: 0 for a beam travelling ±x. A simplification: tilt changes nothing, so an "nd" filter transmits 10^−od at any angle and an edge or band does not move to shorter wavelengths as the filter is tilted (a real interference filter’s does).

| field | default | meaning |
|---|---|---|
| length | `25` | mm aperture. |
| ftype | `"longpass"` | one of the filter types below. |
| edge | `600` | nm: the edge of a long- or short-pass. |
| slope | `10` | nm: the 10–90% width of the edge. |
| centre | `550` | nm: a band-pass centre. |
| fwhm | `10` | nm: a band-pass width. |
| od | `1` | optical density of an "nd" filter: it transmits 10^−od. |
| tmax | `95` | % peak transmission. |
| reflect | `false` | true: what it rejects is reflected (a dichroic) rather than absorbed. |

### "gain": Gain medium

A thin gain medium with a Lorentzian gain line that saturates: in a cavity above threshold the laser settles at its output power and the output leaves each partly transmitting mirror as a beam.

**angle:** its normal: 0 for a beam travelling ±x.

| field | default | meaning |
|---|---|---|
| length | `6` | mm: its aperture across the beam (it is a thin sheet). |
| g0 | `1.2` | small-signal single-pass power gain at the line centre (×); the pump sets it. |
| isat | `2.9` | kW/cm² saturation intensity (Nd:YAG 2.9, Ti:sapphire 200, Yb:YAG 10); 0: no saturation. Above threshold the cavity settles at the power where the saturated gain balances the loss, and the output leaves each partly transmitting mirror as a beam. |
| centre | `1064` | nm line centre. |
| fwhm | `30` | nm line width. |
| host | `"custom"` | the laser crystal it is: "custom" (the figures as set), "ndyag", "tisa" (Ti:sapphire) or "ybyag". Choosing one in the panel sets centre, fwhm and isat to that crystal’s; in a file, give them too. |

### "cell": Vapour cell

An atomic vapour cell (Rb, Cs or K; D1 or D2): Doppler-broadened hyperfine absorption and dispersion at the light’s frequency, and saturated absorption (Lamb dips and crossovers) for a weak beam crossing a strong one going the other way. Set a source’s wavelength to the line in vacuum nm (Rb D2 780.24, Cs D2 852.35).

**angle:** its axis: 0 for a beam travelling ±x (the cell lies along x).

| field | default | meaning |
|---|---|---|
| length | `25` | mm: the window diameter. |
| cellLen | `75` | mm along the beam (75 is usual). |
| atom | `"Rb"` | "Rb" (natural), "Rb85", "Rb87", "Cs", "K" (natural: 39K and 41K), "K39" or "K41". |
| line | `"D2"` | "D2" or "D1". |
| temp | `25` | °C: sets the vapour density (25 for room temperature; heat a potassium cell to about 60). |
| bField | `0` | gauss, a magnetic field along the cell (+ along its angle): Zeeman-split sigma+ and sigma- lines, so circular dichroism (DAVLL) and Faraday rotation (Faraday filters). 0 for none. |

### "nlc": Nonlinear crystal

A periodically poled nonlinear crystal (MgO:PPLN or PPKTP) that doubles the frequency of light polarised along its z axis: the second harmonic leaves as a beam of its own, from Boyd and Kleinman’s theory for the focusing, the poling period and the temperature, and the fundamental leaves depleted. Put a lens before it so the beam focuses in its middle.

**angle:** its axis: 0 for a beam travelling ±x (the crystal lies along x).

| field | default | meaning |
|---|---|---|
| length | `3` | mm: the aperture across the beam. |
| nlLen | `20` | mm along the beam (10 to 50 is usual). |
| material | `"ppln"` | "ppln" (MgO:PPLN, d_eff 14 pm/V) or "ppktp" (d_eff 9.5 pm/V). |
| period | `0` | poling period, µm; 0 (the default) picks the best period for the beam through it. |
| temp | `40` | °C: tunes the phase matching (PPLN is usually run hot, 40 to 200). |
| axis | `"s"` | "s" (z axis out of the bench plane: s light converts) or "p". |
| faces | `"ar"` | "ar" (end faces anti-reflection coated, 0.1%; the default) or "bare". |

### "particle": Particle

One small particle at a point of the bench: a sphere, a rod or a spheroid, in whatever light reaches it. Its Scattering tab gives its cross-sections and the light it scatters (Lorenz–Mie for a sphere, a dipole array for a rod), its Trap tab the optical trap the light makes for it. The scattered light goes to the parts that catch it, as light of the laser that drives the particle: a lens collimates it, a photodetector reads it with the unscattered beam as fields. The light itself passes the particle untouched.

**angle:** the direction of a rod’s or spheroid’s axis in the bench plane (a sphere has none).

| field | default | meaning |
|---|---|---|
| trap | `"sphere"` | always "sphere": the part is a particle (the field a screen’s particle is told by). |
| trapMat | `"Fused silica"` | the particle’s material: a glass ("Fused silica", "Polystyrene" and so on), or "Au", "Ag", "Al" (metals, which absorb: their measured complex index). |
| trapR | `150` | the particle’s radius, nm: half its diameter (for a rod or spheroid, half the diameter across its axis). A sweep, and get or set by path, may take the diameter instead: trapD, nm. |
| trapRho | `2200` | its density, kg/m³. |
| trapMed | `"bench"` | "bench" (the index where the light is), "vacuum", "air" (with trapP) or "water". |
| trapShape | `"sphere"` | "sphere", "cylinder" (a rod with flat ends), "capsule" (a rod with round ends) or "spheroid". |
| trapLen | `1000` | nm: a rod’s or spheroid’s whole length along its axis. |
| trapTilt | `0` | degrees: its axis tilted up out of the bench plane (90: straight up; past 90 it leans back over, to 180). |
| trapP | `1013.25` | mbar: the air’s pressure, for trapMed "air". |
| trapT | `295` | K: the temperature the trap’s depth is compared with. |
| scatModel | `"auto"` | "auto" (Mie for a sphere, a dipole array for other shapes, Rayleigh when tiny), "rayleigh", "mie" or "dda". |
| scatDip | `0` | dipoles across the smallest dimension of a dipole array (0 chooses). |
| scatAt | `"part"` | "part": the particle is where the part is; "trap": where the optical trap nearest the part holds it. |
| scatDx | `0` | µm: moved from there across the strongest beam, in the bench plane (across it level, for a beam that rises or descends). |
| scatDy | `0` | µm: moved up out of the plane (up from the beam, square to it, for a beam that rises or descends). |
| scatDz | `0` | µm: moved along the beam. |
| scatNA | `0.5` | the numerical aperture of the cone the Scattering tab’s Collected figure is for. |
| scatDir | `"fwd"` | that cone’s direction: "fwd", "back", "side", "up" or "angle" (with scatAng). |
| scatAng | `0` | degrees: the cone’s direction on the bench, for scatDir "angle". |
| scatScale | `"log"` | "lin", "log30", "log" (the default), "log60" or "log90" (logarithmic over 30, 40, 60 or 90 dB): the pattern plots’ scale, and the scattered field picture’s (scatField) on the bench, where in 3D the light along a line of sight is on half the dB. |
| scatView | `"in"` | "in" (the bench plane), "out" (the plane out of it through the beam) or "map" (every direction). |
| scatLight | `true` | true puts the scattered light on the bench: a cone to each part with a clear line to the particle, with the far field’s amplitude, phase and polarisation, coherent with the driving laser. false leaves the bench as it is without it. |
| scatFan | `true` | true draws a faint fan of the scattered light in every direction, as bright as the pattern is; a picture only, never part of a reading. |
| scatField | `false` | true draws an estimate of the scattered field as the diffracted field is drawn (2D and 3D): the far-field pattern falling off as 1/r² as far as the first part each direction meets, and past a part that passes it on the light the cones’ rays carry (each ray’s power over its tube), intensity only, on a scale of its own, scatScale’s (on the bench its dB, in 3D half of them; or linear), whatever the beam’s; a picture only, never part of a reading. Default false. |
| scatShape3d | `false` | true draws the particle’s radiation pattern in the 3D view: a see-through surface about it whose distance from it each way is the scattered intensity that way against the strongest, on a linear scale whatever scatScale, its largest radius five times the particle’s sign (never more than 5 mm on the bench); it turns with the particle. A picture only, drawn while scatLight is on. Default false. |

### "link": Link plane

One of a pair of link planes joining two tabs: the pair is one plane seen from two benches.

**angle:** its normal. Light crossing one plane of a pair leaves its partner (on another tab) the same way relative to that plane.

| field | default | meaning |
|---|---|---|
| length | `25` | mm width. |
| pair | `"Link 1"` | the pair’s name: exactly two link planes share it, one on each tab. |

### "aom": Acousto-optic modulator

A free-space acousto-optic modulator: shifts the diffracted order by the drive frequency.

**angle:** its normal: 0 for a beam travelling ±x. Order +1 turns the beam anticlockwise by asin(λ·rf/v); order −1 clockwise.

| field | default | meaning |
|---|---|---|
| length | `4` | mm aperture. |
| rf | `80` | MHz drive: the order is shifted by this. |
| v | `4200` | m/s sound speed (4200 for TeO₂ longitudinal is typical of fibre AOMs; 650 slow shear). |
| eff | `80` | % into the order. |
| order | `1` | +1 or −1. |

### "eom": Electro-optic modulator

A free-space electro-optic modulator: phase (sidebands) or amplitude modulation.

**angle:** its normal: 0 for a beam travelling ±x.

| field | default | meaning |
|---|---|---|
| length | `4` | mm aperture. |
| fm | `20` | MHz drive. |
| beta | `1.08` | modulation depth in radians. |
| emode | `"phase"` | "phase" (sidebands) or "amplitude". |
| bias | `90` | degrees, for "amplitude". |
| loss | `0` | dB insertion loss. |

### "chopper": Optical chopper

An optical chopper: a slotted wheel across the beam, open for the first part of each cycle; photodetectors behind it see the chopped light (the bench draws it open).

**angle:** its blade’s normal: 0 (or 180) across a beam travelling along x, as a stop.

| field | default | meaning |
|---|---|---|
| length | `10` | mm aperture across the beam. |
| f | `1000` | Hz, the chopping frequency. |
| duty | `50` | % of each cycle open. |
| phase | `0` | degrees: when in the cycle it opens, against t = 0 (0: opens at t = 0). |

### "draw": Drawing

A drawing for figures: a rectangle, an ellipse, a path of Bézier curves or a text, filled and stroked like an SVG shape. The light passes through it as if it were not there. Its shape is in its own frame, centred on x, y.

**angle:** turns the drawing about its x, y.

| field | default | meaning |
|---|---|---|
| shape | `"rect"` | "rect", "ellipse", "path" or "text". |
| fill | `"none"` | "#rrggbb", or "none" (a text’s colour). |
| fillOpacity | `1` | 0 to 1. |
| stroke | `"#e8edf0"` | "#rrggbb", or "none". |
| strokeOpacity | `1` | 0 to 1. |
| strokeWidth | `0.5` | mm. |
| dash | `"solid"` | "solid", "dash", "long", "dot" or "dashdot". |
| cap | `"butt"` | "butt", "round" or "square". |
| join | `"miter"` | "miter", "round" or "bevel". |
| opacity | `1` | 0 to 1: the whole drawing. |
| layer | `"under"` | "under" the beams and parts, or "over" them. |
| w | `20` | mm, a rectangle’s width. |
| h | `12` | mm, a rectangle’s height. |
| r | `0` | mm, a rectangle’s corner radius. |
| rx | (none) | mm, an ellipse’s radius along x. |
| ry | (none) | mm, an ellipse’s radius along y. |
| nodes | (none) | a path’s nodes, [{"x": mm, "y": mm, "h1": [dx, dy] or null, "h2": [dx, dy] or null}], from x, y; h1 and h2 are the Bézier handles into and out of the node, from it (null: a straight piece). "smooth": true keeps a node’s handles in line when one is dragged. |
| closed | (none) | true joins a path’s last node to its first. |
| text | (none) | a text’s words; \n starts a new line. x, y is where its first line starts, is centred or ends (align), on its baseline. |
| size | (none) | mm, a text’s font size. |
| font | (none) | "sans", "serif" or "mono". |
| bold | (none) | true for bold text. |
| italic | (none) | true for italic text. |
| align | (none) | "left", "center" or "right". |
| m | (none) | optional [a, b, c, d]: a skew (or scale) on the shape before its angle, x′ = a x + c y, y′ = b x + d y; left out, none. |

## Fibre components ("type": "fcomp")

Fibre components sit on the bench like any element (x, y, angle, name, id) and are joined by fibres from port to port. Give "kind" and its parameters; each port takes one fibre. At angle 0 the ports on the left are inputs and those on the right outputs, numbered from 0 in the order listed.

### kind "laser": Fibre laser

**ports:** 0 = out

| field | default | meaning |
|---|---|---|
| wavelength | `1550` | Wavelength (nm) |
| power | `1` | Power (mW) |
| coh | `0` | Coherence length (mm) |
| polAngle | `0` | Polarisation angle from s (°), for pol "linear" |
| tau | `0` | Pulse duration (fs; 0: continuous) |
| rep | `80` | Repetition rate (MHz) |
| gdd0 | `0` | Chirp at the laser (fs²) |
| pol | `"s"` | "s" (out of the plane), "p" (in it), "linear" (at polAngle from s), "rcp" or "lcp" (circular, right- or left-handed), or "unpolarised" |
| lineshape | `"lorentz"` | "lorentz" or "gauss" |
| cmode | `"single"` | "single", "line" (coh and lineshape) or "broad" (incoherent, bandwidth bw) |
| bw | `40` | nm, FWHM, with cmode "broad" |
| led | `false` | true: a fibre-coupled LED (always "broad", never pulsed; unpolarised unless pol says otherwise) |
| pshape | `"sech2"` | "sech2" or "gauss": a pulse’s shape, with tau above 0 |

### kind "coupler": 2×2 coupler

**ports:** 0 = 1, 1 = 2, 2 = 3, 3 = 4

| field | default | meaning |
|---|---|---|
| ratio | `50` | Coupled across (%) |
| loss | `0` | Excess loss (dB) |

### kind "split": Splitter

**ports:** 0 = common, then 1 to ways = the branches. "combine": true turns it round, an N×1 combiner with its common port on the right

| field | default | meaning |
|---|---|---|
| ways | `2` | Branches |
| loss | `0.2` | Excess loss (dB) |

### kind "star": Star coupler

**ports:** 0 = in 1, 1 = in 2, 2 = out 1, 3 = out 2

| field | default | meaning |
|---|---|---|
| ins | `2` | Inputs |
| outs | `4` | Outputs |
| loss | `0.3` | Excess loss (dB) |

### kind "pbs": Polarisation beam splitter

**ports:** 0 = common, 1 = along, 2 = across

| field | default | meaning |
|---|---|---|
| axis | `0` | Axis (° from s) |
| extinction | `25` | Extinction (dB) |
| loss | `0.5` | Insertion loss (dB) |

### kind "depol": Depolariser

**ports:** 0 = 1, 1 = 2

| field | default | meaning |
|---|---|---|
| dgd | `5` | Delay between axes (ps) |
| loss | `0.3` | Insertion loss (dB) |

### kind "fmir": Fibre mirror

**ports:** 0 = 1, 1 = 2

| field | default | meaning |
|---|---|---|
| rmax | `50` | Reflectance (%) |
| loss | `0` | Excess loss (dB) |

### kind "switch": Optical switch

**ports:** 0 = 1, 1 = 2, 2 = 3, 3 = 4

| field | default | meaning |
|---|---|---|
| cross | `0` | State (0 bar, 1 cross) |
| loss | `0.8` | Insertion loss (dB) |
| xt | `50` | Crosstalk (dB) |

### kind "delay": Variable delay line

**ports:** 0 = 1, 1 = 2

| field | default | meaning |
|---|---|---|
| delay | `0` | Delay (ps) |
| loss | `1` | Insertion loss (dB) |

### kind "stretch": Fibre stretcher

**ports:** 0 = 1, 1 = 2

| field | default | meaning |
|---|---|---|
| phase | `0` | Phase (°) |
| vpi | `2` | Vπ (V) |
| loss | `0.1` | Insertion loss (dB) |
| (electrical) | | its drive input: π of phase per Vpi volts on top of "phase" |

### kind "tbf": Tunable filter

**ports:** 0 = 1, 1 = 2

| field | default | meaning |
|---|---|---|
| centre | `1550` | Centre (nm) |
| fwhm | `1` | Width (nm) |
| loss | `1` | Insertion loss (dB) |

### kind "osa": Optical spectrum analyser

**ports:** 0 = in

| field | default | meaning |
|---|---|---|
| rbw | `0.1` | Resolution (nm) |
| wmin | `0` | From (nm; 0: auto) |
| wmax | `0` | To (nm; 0: auto) |
| ref | `10` | Top (dBm) |
| dbdiv | `10` | dB per division |

### kind "wdm": WDM

**ports:** 0 = common, 1 = pass, 2 = rest

| field | default | meaning |
|---|---|---|
| centre | `1550` | Pass band centre (nm) |
| fwhm | `20` | Pass band width (nm) |
| loss | `0.3` | Insertion loss (dB) |

### kind "circ": Circulator

**ports:** 0 = 1, 1 = 2, 2 = 3

| field | default | meaning |
|---|---|---|
| loss | `0.8` | Insertion loss (dB) |
| iso | `40` | Isolation (dB) |

### kind "iso": Isolator

**ports:** 0 = in, 1 = out

| field | default | meaning |
|---|---|---|
| loss | `0.5` | Insertion loss (dB) |
| iso | `40` | Isolation (dB) |

### kind "voa": Attenuator

**ports:** 0 = 1, 1 = 2

| field | default | meaning |
|---|---|---|
| att | `3` | Attenuation (dB) |

### kind "pc": Polarisation controller

**ports:** 0 = 1, 1 = 2

| field | default | meaning |
|---|---|---|
| a1 | `0` | Paddle 1, λ/4 (°) |
| a2 | `0` | Paddle 2, λ/2 (°) |
| a3 | `0` | Paddle 3, λ/4 (°) |

### kind "pol": In-line polariser

**ports:** 0 = 1, 1 = 2

| field | default | meaning |
|---|---|---|
| axis | `0` | Axis (° from s) |
| extinction | `30` | Extinction (dB) |
| loss | `0.5` | Insertion loss (dB) |

### kind "fm": Faraday mirror

**ports:** 0 = in

| field | default | meaning |
|---|---|---|
| rmax | `99` | Reflectance (%) |
| loss | `0` | Extra loss (dB) |

### kind "fbg": Fibre Bragg grating

**ports:** 0 = 1, 1 = 2

| field | default | meaning |
|---|---|---|
| centre | `1550` | Bragg wavelength (nm) |
| len | `5` | Length (mm) |
| dn | `0.00018` | Index modulation δn |
| vis | `1` | Fringe visibility (0 to 1) |
| neff | `1.468` | Effective index |
| chirp | `0` | Chirp (nm/cm) |
| fwhm | `0.5` | Bandwidth (nm), model "band" |
| rmax | `90` | Peak reflectance (%), model "band" |
| model | `"cmt"` | "cmt": a grating by coupled-mode theory, from len, dn, vis, neff, apod and chirp (peak reflectance tanh²(π vis dn len / λ), with side lobes, delay and dispersion); "band": a Gaussian band of peak rmax and width fwhm, with no phase. Give "model" when you give fwhm or rmax: a grating with those and neither len nor dn is read as "band", as files from before the grating model are |
| apod | `"none"` | "none" (uniform), "gauss" (Gaussian, its full width at half maximum half the length) or "cos" (raised cosine): the index modulation’s profile along the grating |

### kind "term": Terminator

**ports:** 0 = in

| field | default | meaning |
|---|---|---|
| rl | `60` | Return loss (dB) |

### kind "pd": Fibre photodetector

**ports:** 0 = in

| field | default | meaning |
|---|---|---|
| resp | `1` | Responsivity (A/W) |
| gain | `10000` | Gain (V/A) |
| vmax | `10` | Output limit (V) |
| bandwidth | `1000000000` | Bandwidth (Hz) |
| dark | `1` | Dark (nA) |
| ampNoise | `2` | Noise (pA/√Hz) |
| demodF | `0` | Demod. at (MHz) |
| demodPhase | `0` | Demod. phase (°) |
| balanced | `false` | true: a balanced photodetector, ports 0 = in + and 1 = in −, reading the first’s light less the second’s |
| cmrr | `30` | dB, a balanced detector’s common-mode rejection of excess noise |

### kind "thru": Feedthrough

**ports:** 0 = port. Also "pair": a name shared by exactly two feedthroughs on different tabs, which then join as if by one fibre.

### kind "aom": Fibre AOM

**ports:** 0 = in, 1 = out

| field | default | meaning |
|---|---|---|
| rf | `80` | Drive (MHz) |
| order | `1` | Order (+1 or −1) |
| loss | `2.5` | Insertion loss (dB) |

### kind "eom": Fibre EOM

**ports:** 0 = in, 1 = out

| field | default | meaning |
|---|---|---|
| fm | `1000` | Drive (MHz) |
| beta | `1.08` | Depth β (rad) |
| bias | `90` | Bias (°, amplitude mode) |
| loss | `3` | Insertion loss (dB) |
| emode | `"phase"` | "phase" or "amplitude" |

### kind "amp": Fibre amplifier

**ports:** 0 = in, 1 = out

| field | default | meaning |
|---|---|---|
| g0 | `20` | Small-signal gain (dB) |
| psat | `17` | Saturated output (dBm) |
| nf | `5` | Noise figure (dB) |
| centre | `1545` | Band centre (nm) |
| bw | `35` | Band width (nm) |
| iso | `40` | Isolation backwards (dB) |
| pset | `10` | Held output, APC (dBm) |
| gset | `15` | Held gain, AGC (dB) |
| soa | `false` | true: a semiconductor optical amplifier, gaining both ways (no isolator) |
| pdg | `0.5` | dB, an SOA’s polarisation-dependent gain: p gains less than s by it |

## Electronics ("type": "elec")

Electronic parts sit on the bench like fibre components (x, y, angle, name, id) and are joined by wires: entries in "fibres" with "wire": true, from an output to an input, "a" the output’s end and "b" the input’s. An output may feed several inputs; an input takes one wire. A part’s ports are numbered from 0, its inputs first, then its outputs, then any it gained later (a lock-in’s b and sine out). Each signal is worked out in steady state: DC, tones and noise.

Optical parts have electrical ports after their fibre ports: a "detector" (free space) its output at 0; an fcomp "pd" its output after its input (after both inputs if "balanced"); a "source" or fibre laser with "ext": true its power and frequency inputs ("mod", %/V by "modk"; "fm", GHz/V by "fmk") after its fibre port; an "aom" its RF level, an "eom" its drive, an fcomp "stretch" its drive; a "chopper" its 0 to 5 V reference output; on a photonic chip (experimental), a "pic" "pd" its output after its input, and a "pic" "ps" its drive after its two ports (π of phase per "vpi" volts, 5 by default).

### kind "dc": DC source

**ports:** 0 = out (out)

| field | default | meaning |
|---|---|---|
| v | `1` | Voltage (V) |
| out | `"on"` | Output: "on" (On), "off" (Off) |
| compact | `false` | Its size on the bench: true (compact, a small module) or false (full size, which is also what leaving it out gives). An instrument added from the palette starts compact, with this true. No reading depends on it |

### kind "sig": Signal generator

**ports:** 0 = out (out), 1 = sync (out)

| field | default | meaning |
|---|---|---|
| wave | `"sine"` | Waveform: "sine" (Sine), "square" (Square), "triangle" (Triangle), "pulse" (Pulse), "noise" (Noise) |
| f | `1000` | Frequency (Hz) |
| amp | `1` | Amplitude (peak) (V) |
| offset | `0` | Offset (V) |
| phase | `0` | Phase (°) |
| duty | `50` | Duty (%) |
| nbw | `1000000` | Noise bandwidth (Hz) |
| modn | `"off"` | Modulation: "off" (Off), "am" (AM), "fm" (FM) |
| mfreq | `100` | Modulation frequency (Hz) |
| mdepth | `100` | AM depth (%) |
| mdev | `100` | FM deviation (Hz) |
| out | `"on"` | Output: "on" (On), "off" (Off) |
| outsync | `"on"` | Sync output: "on" (On), "off" (Off) |
| compact | `false` | Its size on the bench: true (compact, a small module) or false (full size, which is also what leaving it out gives). An instrument added from the palette starts compact, with this true. No reading depends on it |

### kind "noise": Noise source

**ports:** 0 = out (out)

| field | default | meaning |
|---|---|---|
| psd | `100` | Density (nV/√Hz) |
| bw | `1000000` | Bandwidth (Hz) |
| out | `"on"` | Output: "on" (On), "off" (Off) |
| compact | `false` | Its size on the bench: true (compact, a small module) or false (full size, which is also what leaving it out gives). An instrument added from the palette starts compact, with this true. No reading depends on it |

### kind "amp": Amplifier

**ports:** 0 = in (in), 1 = out (out)

| field | default | meaning |
|---|---|---|
| gain | `10` | Gain (V/V) |
| bw | `1000000` | Bandwidth (Hz) |
| en | `5` | Input noise (nV/√Hz) |
| vmax | `10` | Output limit (V) |

### kind "tia": Transimpedance amplifier

**ports:** 0 = in (in), 1 = out (out)

| field | default | meaning |
|---|---|---|
| gain | `100000` | Gain (V/A) |
| bw | `100000` | Bandwidth (Hz) |
| inoise | `1` | Input noise (pA/√Hz) |
| vmax | `10` | Output limit (V) |

### kind "lpf": Low-pass filter

**ports:** 0 = in (in), 1 = out (out)

| field | default | meaning |
|---|---|---|
| fc | `10000` | Corner (Hz) |
| order | `1` | Order: 1 (1), 2 (2), 3 (3), 4 (4) |

### kind "hpf": High-pass filter

**ports:** 0 = in (in), 1 = out (out)

| field | default | meaning |
|---|---|---|
| fc | `100` | Corner (Hz) |
| order | `1` | Order: 1 (1), 2 (2), 3 (3), 4 (4) |

### kind "bpf": Band-pass filter

**ports:** 0 = in (in), 1 = out (out)

| field | default | meaning |
|---|---|---|
| f0 | `1000` | Centre (Hz) |
| bw | `100` | Bandwidth (Hz) |
| order | `1` | Order: 1 (1), 2 (2), 3 (3), 4 (4) |

### kind "att": Attenuator

**ports:** 0 = in (in), 1 = out (out)

| field | default | meaning |
|---|---|---|
| db | `10` | Attenuation (dB) |

### kind "biastee": Bias tee

**ports:** 0 = rf (in), 1 = dc (in), 2 = rf+dc (out)

| field | default | meaning |
|---|---|---|
| fc | `10000` | Corner (Hz) |

### kind "comp": Comparator

**ports:** 0 = in (in), 1 = out (out)

| field | default | meaning |
|---|---|---|
| thr | `0` | Threshold (V) |
| vhi | `5` | Output high (V) |
| vlo | `0` | Output low (V) |

### kind "custom": Custom component

**ports:** 0 = in (in), 1 = out (out)

Custom component is experimental. To add or edit one, enable it under Settings › Experimental features. Set `customDC` to `{"input":"V","output":"V","body":"let output = 2 * voltageV;","returnName":"output"}`. Either unit can be `"V"` (a voltage) or `"A"` (a current). A new part starts with both units `null` (None) and empty body and return fields. Use `voltageV` for a voltage input or `currentA` for a current input. The body supports numeric `let` and `const` declarations, assignments and `if/else`. The named variable must hold a finite number at the return line. The body can be at most 2048 characters: a longer one is kept in the file but does not run. The function is applied to the signal as it is in time, so tones on the input come out as the function makes them (their harmonics too), and noise passes by the function’s slope.

### kind "mixer": Mixer

**ports:** 0 = a (in), 1 = b (in), 2 = out (out)

| field | default | meaning |
|---|---|---|
| k | `1` | Gain (1/V) |

### kind "sum": Summing junction

**ports:** 0 = a (in), 1 = b (in), 2 = out (out)

| field | default | meaning |
|---|---|---|
| ga | `1` | Gain, a |
| gb | `1` | Gain, b |

### kind "node": Node

**ports:** 0 = the node (one wire in, any number out)

### kind "scope": Oscilloscope

**ports:** 0 = ch1 (in), 1 = ch2 (in), 2 = ext trig (in), 3 = probe comp (out)

| field | default | meaning |
|---|---|---|
| mode | `"normal"` | Mode: "normal" (With the bench), "hold" (Normal), "roll" (Roll) |
| span | `0.005` | Time span (s; 0: auto) |
| v1div | `0` | Ch1 per division (0: auto) |
| v1off | `0` | Ch1 offset |
| v2div | `0` | Ch2 per division (0: auto) |
| v2off | `0` | Ch2 offset |
| trig | `"free"` | Trigger: "free" (Free run), "rise" (Rising edge), "fall" (Falling edge) |
| tlev | `0` | Trigger level (V) |
| tsrc | `"ch1"` | Trigger source: "ch1" (Ch1), "ch2" (Ch2), "ext" (Ext trig input) |
| hpos | `0` | Delay after the trigger (s) |
| tmode | `"auto"` | Trigger mode: "auto" (Auto), "normal" (Normal) |
| s1 | `"on"` | Ch1 shown: "on" (On), "off" (Off) |
| s2 | `"on"` | Ch2 shown: "on" (On), "off" (Off) |
| inv1 | `"off"` | Ch1 inverted: "off" (Off), "on" (On) |
| inv2 | `"off"` | Ch2 inverted: "off" (Off), "on" (On) |
| xy | `"yt"` | Display: "yt" (Y against time), "xy" (XY (Ch2 against Ch1)) |
| cur | `"off"` | Cursors: "off" (Off), "time" (Time), "volt" (Volts) |
| csrc | `"ch1"` | Cursors on: "ch1" (Ch1), "ch2" (Ch2) |
| ca | `0.3` | Cursor A (fraction of the screen) |
| cb | `0.7` | Cursor B (fraction of the screen) |
| m1 | `"off"` | Measurement 1: "off" (Off), "freq1" (Frequency, Ch1), "freq2" (Frequency, Ch2), "per1" (Period, Ch1), "per2" (Period, Ch2), "vpp1" (Peak to peak, Ch1), "vpp2" (Peak to peak, Ch2), "max1" (Maximum, Ch1), "max2" (Maximum, Ch2), "min1" (Minimum, Ch1), "min2" (Minimum, Ch2), "mean1" (Mean, Ch1), "mean2" (Mean, Ch2), "rms1" (RMS, Ch1), "rms2" (RMS, Ch2), "rise1" (Rise time, Ch1), "rise2" (Rise time, Ch2), "fall1" (Fall time, Ch1), "fall2" (Fall time, Ch2), "duty1" (Duty cycle, Ch1), "duty2" (Duty cycle, Ch2), "phase" (Phase, Ch2 behind Ch1), "delay" (Delay, Ch2 behind Ch1) |
| m2 | `"off"` | Measurement 2: "off" (Off), "freq1" (Frequency, Ch1), "freq2" (Frequency, Ch2), "per1" (Period, Ch1), "per2" (Period, Ch2), "vpp1" (Peak to peak, Ch1), "vpp2" (Peak to peak, Ch2), "max1" (Maximum, Ch1), "max2" (Maximum, Ch2), "min1" (Minimum, Ch1), "min2" (Minimum, Ch2), "mean1" (Mean, Ch1), "mean2" (Mean, Ch2), "rms1" (RMS, Ch1), "rms2" (RMS, Ch2), "rise1" (Rise time, Ch1), "rise2" (Rise time, Ch2), "fall1" (Fall time, Ch1), "fall2" (Fall time, Ch2), "duty1" (Duty cycle, Ch1), "duty2" (Duty cycle, Ch2), "phase" (Phase, Ch2 behind Ch1), "delay" (Delay, Ch2 behind Ch1) |
| m3 | `"off"` | Measurement 3: "off" (Off), "freq1" (Frequency, Ch1), "freq2" (Frequency, Ch2), "per1" (Period, Ch1), "per2" (Period, Ch2), "vpp1" (Peak to peak, Ch1), "vpp2" (Peak to peak, Ch2), "max1" (Maximum, Ch1), "max2" (Maximum, Ch2), "min1" (Minimum, Ch1), "min2" (Minimum, Ch2), "mean1" (Mean, Ch1), "mean2" (Mean, Ch2), "rms1" (RMS, Ch1), "rms2" (RMS, Ch2), "rise1" (Rise time, Ch1), "rise2" (Rise time, Ch2), "fall1" (Fall time, Ch1), "fall2" (Fall time, Ch2), "duty1" (Duty cycle, Ch1), "duty2" (Duty cycle, Ch2), "phase" (Phase, Ch2 behind Ch1), "delay" (Delay, Ch2 behind Ch1) |
| m4 | `"off"` | Measurement 4: "off" (Off), "freq1" (Frequency, Ch1), "freq2" (Frequency, Ch2), "per1" (Period, Ch1), "per2" (Period, Ch2), "vpp1" (Peak to peak, Ch1), "vpp2" (Peak to peak, Ch2), "max1" (Maximum, Ch1), "max2" (Maximum, Ch2), "min1" (Minimum, Ch1), "min2" (Minimum, Ch2), "mean1" (Mean, Ch1), "mean2" (Mean, Ch2), "rms1" (RMS, Ch1), "rms2" (RMS, Ch2), "rise1" (Rise time, Ch1), "rise2" (Rise time, Ch2), "fall1" (Fall time, Ch1), "fall2" (Fall time, Ch2), "duty1" (Duty cycle, Ch1), "duty2" (Duty cycle, Ch2), "phase" (Phase, Ch2 behind Ch1), "delay" (Delay, Ch2 behind Ch1) |
| fftsrc | `"ch1"` | FFT of: "ch1" (Ch1), "ch2" (Ch2) |
| meas | `"off"` | Measurements: "off" (Off), "on" (On its screen) |
| c1 | `"dc"` | Ch1 coupling: "dc" (DC), "ac" (AC), "gnd" (GND) |
| c2 | `"dc"` | Ch2 coupling: "dc" (DC), "ac" (AC), "gnd" (GND) |
| bwl | `"off"` | Bandwidth limit: "off" (Off (100 MHz)), "on" (20 MHz) |
| avg | `1` | Averages: 1 (1 (none)), 4 (4), 16 (16), 64 (64), 256 (256) |
| math | `"off"` | Math trace: "off" (Off), "add" (Ch1 + Ch2), "sub" (Ch1 − Ch2), "mul" (Ch1 × Ch2), "fft" (FFT) |
| compact | `false` | Its size on the bench: true (compact, a small module) or false (full size, which is also what leaving it out gives). An instrument added from the palette starts compact, with this true. No reading depends on it |

### kind "spec": Spectrum analyser

**ports:** 0 = in (in)

| field | default | meaning |
|---|---|---|
| scale | `"log"` | Frequency axis: "log" (Log), "linear" (Linear) |
| rbw | `10` | Resolution bandwidth (Hz) |
| fmin | `10` | From (Hz; 0: auto) |
| fmax | `1000000` | To (Hz; 0: auto) |
| dbdiv | `0` | dB per division (0: auto) |
| ref | `0` | Top (dB) |
| mkr | `"off"` | Marker: "off" (Off), "peak" (On the highest peak) |
| atten | `"auto"` | Input attenuator: "auto" (Auto), 0 (0 dB), 10 (10 dB), 20 (20 dB), 30 (30 dB), 40 (40 dB), 50 (50 dB), 60 (60 dB), 70 (70 dB) |
| compact | `false` | Its size on the bench: true (compact, a small module) or false (full size, which is also what leaving it out gives). An instrument added from the palette starts compact, with this true. No reading depends on it |

### kind "lockin": Lock-in amplifier

**ports:** 0 = signal (in), 1 = ref (in), 2 = x (out), 3 = y (out), 4 = b (in), 5 = sine out (out)

| field | default | meaning |
|---|---|---|
| harm | `1` | Harmonic |
| phase | `0` | Phase (°) |
| tau | `0.1` | Time constant (s) |
| slope | `2` | Slope: 1 (6 dB/oct), 2 (12 dB/oct), 3 (18 dB/oct), 4 (24 dB/oct) |
| couple | `"dc"` | Input coupling: "dc" (DC), "ac" (AC) |
| input | `"a"` | Input: "a" (A), "amb" (A − B), "i6" (I (1 MΩ)), "i8" (I (100 MΩ)) |
| sens | `0` | Sensitivity, full scale (V or A; 0: outputs carry X and Y) |
| refsrc | `"ext"` | Reference: "ext" (External (ref input)), "int" (Internal oscillator) |
| fint | `1000` | Internal frequency (Hz) |
| samp | `1` | Sine out (V rms) |
| compact | `false` | Its size on the bench: true (compact, a small module) or false (full size, which is also what leaving it out gives). An instrument added from the palette starts compact, with this true. No reading depends on it |

### kind "thru": Electrical feedthrough

**ports:** 0 = its one connector (one wire in, any number out, as a node). Also "pair": a name shared by exactly two electrical feedthroughs on different tabs, which are then one connector: a signal wired into either is on both (wired into both, each side reads the other’s)

### kind "daq": DAQ (ADC)

**ports:** 0 = in (in), 1 = out (out)

| field | default | meaning |
|---|---|---|
| rate | `10000` | Sample rate (S/s) |
| bits | `16` | Bits |
| range | `10` | Range, ± (V) |
| compact | `false` | Its size on the bench: true (compact, a small module) or false (full size, which is also what leaving it out gives). An instrument added from the palette starts compact, with this true. No reading depends on it |

### kind "servo": Servo (PID)

**ports:** 0 = in (in), 1 = set (in), 2 = out (out)

| field | default | meaning |
|---|---|---|
| lock | `"on"` | Loop: "on" (Engaged), "off" (Open (output at its offset)) |
| sign | `1` | Sign: 1 (+), -1 (−) |
| sp | `0` | Setpoint (V) |
| kp | `1` | Proportional gain (V/V) |
| ki | `1000` | Integral gain (1/s) |
| kd | `0` | Derivative gain (s) |
| fd | `100000` | Derivative roll-off (Hz) |
| ilim | `10` | Integrator limit (V) |
| voff | `0` | Output offset (V) |
| vmin | `-10` | Output, lowest (V) |
| vmax | `10` | Output, highest (V) |
| bw | `1000000` | Output bandwidth (Hz) |
| ton | `0` | Engages at (s) |
| tsim | `0.01` | Loop solved for (s) |
| dt | `0` | Time step (s; 0: auto) |
| compact | `false` | Its size on the bench: true (compact, a small module) or false (full size, which is also what leaving it out gives). An instrument added from the palette starts compact, with this true. No reading depends on it |

## Catalogues

**Glasses** ("material": {"glass": name}): N-BK7, Fused silica, CaF2, N-LAK22, N-SF6, N-SF10, N-SF11, S-LAH64, N-SK5, D-ZK3M, D-ZLAF52LAM, H-LAK54M, N-FK51A, N-PK51, N-BAK1, N-BAK4, N-BAF10, N-KZFS4, N-LAK10, N-LASF9, N-F2, N-SF2, N-SF5, N-SF8, N-SF57, F2, SF2, SF5, SF10, SF11, Sapphire, MgF2, ZnSe, Silicon, Germanium, Water, Polystyrene, PMMA, Polycarbonate, Zeonex E48R, B270, and any glass of the Schott, Ohara, Hoya, CDGM, Sumita and Hikari catalogues by its catalogue name (N-SF11, S-LAH64, M-TAF1, H-K9L, K-VC89). Also "AIR"; {"glass": "custom", "n": 1.52} for a fixed index; {"glass": name, "nd": 1.52, "vd": 64} from catalogue nd and Vd. Common aliases (BK7, UVFS, F_SILICA, CAF2, PMMA, ACRYLIC) are understood. A catalogue glass absorbs by its maker’s transmission table; "abs" sets a coefficient of your own (per mm).

**Crystals** ("crystal"): "calcite" (Calcite), "yvo4" (YVO₄), "abbo" (α-BBO).

**Crystal shapes** ("shape" of a crystal): "displacer" (Beam displacer), "wollaston" (Wollaston prism), "glan" (Glan–Taylor polariser).

**Prism shapes**: "right" (Right-angle prism), "equilateral" (Equilateral prism), "window" (Window), "dove" (Dove prism), "penta" (Pentaprism), "amici" (Amici roof prism), "pellin" (Pellin–Broca prism), "polygon" (Polygon (its corners)).

**Stop shapes**: "round" (Iris), "slit" (Slit), "double" (Double slit), "comb" (Multiple slits), "knife" (Knife edge), "disc" (Opaque disc).

**Filter types** ("ftype"): "longpass" (Long-pass), "shortpass" (Short-pass), "bandpass" (Band-pass), "nd" (Neutral density).

**Detector materials**: "si" (Silicon), "ingaas" (InGaAs), "ge" (Germanium), "s1223" (Silicon (S1223)), "custom" (Fixed responsivity).

**Coatings** ("coat", on lens surfaces, cubes and prisms): {"mode": "bare"} (Fresnel), {"mode": "ar", "R": 0.5} (% reflected), {"mode": "custom", "R": %}, {"mode": "band", "R": %, "lo": nm, "hi": nm} (coated over a band, bare outside), {"mode": "stack", "design": nm, "layers": [{"n": 1.38, "d": nm}, …]}, listed from the outside in. A layer with "n" alone has that index at every wavelength; {"mat": name, "d": nm} is a published film, its n(λ) and absorption measured: "MgF2", "SiO2", "Al2O3", "HfO2", "Ta2O5", "TiO2", "Nb2O5", "ZrO2" (ZrO2’s is a crystal’s; "n" is then worked out, not set); {"metal": "Ag", "Al" or "Au", "d": nm} a metal.

## Examples

Four complete projects from the tool’s own examples, shortened to what differs from the defaults. Each opens as it is.

### Michelson interferometer

A laser, a 50/50 cube, two arms and two screens. Note the cube at angle 0 sends the reflected arm up (+y), the mirrors face back along their arms, and the screens face the light.

```json
{
  "format": "jekray",
  "version": 1,
  "name": "Michelson interferometer",
  "maxBounces": 40,
  "minPower": 0.001,
  "elements": [
    {"type":"source","id":"laser","name":"Laser","x":-130,"y":0,"angle":0,"width":2,"pattern":"hex","gauss":true,"w0":1,"z0":60,"popN":128,"pol":"s","rays":3},
    {"type":"cube","id":"50-50-cube","name":"50/50 cube","x":0,"y":0,"angle":0,"coat":{"mode":"custom","R":0}},
    {"type":"mirror","id":"moving-mirror","name":"Moving mirror","x":90,"y":0,"angle":180},
    {"type":"mirror","id":"fixed-mirror","name":"Fixed mirror","x":0,"y":90,"angle":-90},
    {"type":"screen","id":"output-port","name":"Output port","x":0,"y":-80,"angle":90,"length":25.4},
    {"type":"screen","id":"input-port","name":"Input port","x":-60,"y":0,"angle":0,"length":25.4}
  ]
}
```

### Fabry-Perot cavity

A linear cavity. The end mirror’s R = 500 mm is concave towards the cavity (it faces −x at angle 180), so with the flat input coupler 250 mm away the cavity is stable. The tool finds the cavity itself and solves its steady state.

```json
{
  "format": "jekray",
  "version": 1,
  "name": "Fabry-Perot cavity",
  "maxBounces": 40,
  "minPower": 0.001,
  "elements": [
    {"type":"source","id":"laser","name":"Laser","x":-120,"y":0,"angle":0,"width":0.5,"gauss":true,"w0":0.3,"z0":120,"pol":"s","rays":1},
    {"type":"mirror","id":"input-coupler","name":"Input coupler","x":0,"y":0,"angle":0,"reflect":99},
    {"type":"mirror","id":"end-mirror","name":"End mirror","x":250,"y":0,"angle":180,"reflect":99.9,"R":500},
    {"type":"screen","id":"transmitted","name":"Transmitted","x":325,"y":0,"angle":180,"length":20},
    {"type":"screen","id":"reflected","name":"Reflected","x":-60,"y":0,"angle":0,"length":20}
  ]
}
```

### Pound-Drever-Hall lock

Pound–Drever–Hall: one 20 MHz oscillator (elec kind sig) wired both to an EOM’s mod input, where it makes the sidebands, and to a mixer, so one setting is the frequency of both. The EOM’s own drive is off (beta 0) and its vpi of 2.909 V turns the oscillator’s 1 V into a depth of 1.08 rad. A pick-off cube sends the cavity’s reflection to a photodiode, and the mixer brings that down to an error that crosses zero steeply at resonance. The lock itself is in the electronics: a 1 MHz low-pass, and an integrating servo (elec kind servo) whose output, with a frequency-noise source added, drives the laser’s fm input (ext, fmk 1 MHz/V); the laser starts 300 kHz off the line and the loop, solved in time, pulls it onto the resonance (the cavity As built, cavityLock). The servo’s readout gives the loop’s unity gain, phase margin and the frequency noise left.

```json
{
  "format": "jekray",
  "version": 1,
  "name": "Pound-Drever-Hall lock",
  "maxBounces": 40,
  "minPower": 0.0001,
  "elements": [
    {"type":"source","id":"laser","name":"Laser","x":-240,"y":0,"angle":0,"wavelength":1064,"width":0.5,"gauss":true,"w0":0.3,"z0":240,"pol":"s","rays":1,"ext":true,"fmk":0.001},
    {"type":"eom","id":"eom","name":"EOM","x":-155,"y":0,"angle":0,"beta":0,"vpi":2.909},
    {"type":"cube","id":"pick-off","name":"Pick-off","x":-65,"y":0,"angle":0,"coat":{"mode":"custom","R":0}},
    {"type":"mirror","id":"input-coupler","name":"Input coupler","x":0,"y":0,"angle":0,"reflect":99},
    {"type":"mirror","id":"end-mirror","name":"End mirror","x":250.000233,"y":0,"angle":180,"reflect":99.9,"R":500},
    {"type":"screen","id":"beam-dump","name":"Beam dump","x":-65,"y":60,"angle":-90,"length":10},
    {"type":"detector","id":"pdh-photodiode","name":"PDH photodiode","x":-65,"y":-60,"angle":90,"length":10,"material":"custom","resp":1,"gain":1000,"bandwidth":1000000000},
    {"type":"screen","id":"transmitted","name":"Transmitted","x":300,"y":0,"angle":180,"length":20},
    {"type":"elec","kind":"sig","id":"oscillator","name":"Oscillator","x":-150,"y":205,"angle":0,"wave":"sine","f":20000000,"amp":1,"offset":0,"phase":0,"duty":50,"nbw":1000000,"modn":"off","mfreq":100,"mdepth":100,"mdev":100,"out":"on","outsync":"on"},
    {"type":"elec","kind":"mixer","id":"mixer","name":"Mixer","x":-50,"y":-150,"angle":0,"k":1},
    {"type":"elec","kind":"lpf","id":"low-pass-1-mhz","name":"Low-pass, 1 MHz","x":25,"y":-152,"angle":0,"fc":1000000,"order":1},
    {"type":"elec","kind":"servo","id":"servo","name":"Servo","x":110,"y":-150,"angle":0,"compact":true,"lock":"on","sign":1,"sp":0,"kp":0,"ki":100000,"kd":0,"fd":100000,"ilim":10,"voff":0.3,"vmin":-10,"vmax":10,"bw":10000000,"ton":0,"tsim":0.02,"dt":0},
    {"type":"elec","kind":"noise","id":"laser-frequency-noise","name":"Laser frequency noise","x":200,"y":205,"angle":0,"psd":1000000,"bw":3000,"out":"on"},
    {"type":"elec","kind":"sum","id":"sum","name":"Sum","x":200,"y":-150,"angle":0,"ga":1,"gb":1}
  ],
  "cavityLock": {"end-mirror@0.000000:R:100,0|input-coupler@0.000000:R:-100,0":"built"},
  "fibres": [
    {"a":["pdh-photodiode",0],"b":["mixer",0],"wire":true},
    {"a":["oscillator",0],"b":["eom",0],"wire":true},
    {"a":["oscillator",0],"b":["mixer",1],"wire":true},
    {"a":["mixer",2],"b":["low-pass-1-mhz",0],"wire":true},
    {"a":["low-pass-1-mhz",1],"b":["servo",0],"wire":true},
    {"a":["servo",2],"b":["sum",0],"wire":true},
    {"a":["laser-frequency-noise",0],"b":["sum",1],"wire":true},
    {"a":["sum",2],"b":["laser",1],"wire":true}
  ]
}
```

### Two launches from one laser

A fibre network on the bench: a fibre laser, a coupler and two fibre tips, each launching through a collimating lens (each tip 50.6 mm behind a biconvex N-BK7 lens of f ≈ 50 mm at 1550 nm). Fibres join [id, port] to [id, port]; "len" is in metres. The two launches are one laser, so they interfere on the cube.

```json
{
  "format": "jekray",
  "version": 1,
  "name": "Two launches from one laser",
  "minPower": 0.0001,
  "elements": [
    {"type":"fcomp","kind":"laser","id":"laser","name":"Laser","x":-330,"y":230,"angle":0,"coh":3000,"cmode":"line"},
    {"type":"fcomp","kind":"coupler","id":"splitter","name":"Splitter","x":-170,"y":140,"angle":0},
    {"type":"fibre","id":"launch-a","name":"Launch A","x":-110.6,"y":0,"angle":0,"core":9,"na":0.14,"emitPattern":"hex"},
    {"type":"lens","id":"collimator-a","name":"Collimator A","x":-60,"y":0,"angle":0,"surfaces":[{"R":51.5,"hole":0},{"R":-51.5,"hole":0}],"gaps":[3.6],"materials":[{"glass":"N-BK7"}]},
    {"type":"fibre","id":"launch-b","name":"Launch B","x":0,"y":110.6,"angle":-90,"core":9,"na":0.14,"emitPattern":"hex"},
    {"type":"lens","id":"collimator-b","name":"Collimator B","x":0,"y":60,"angle":-90,"surfaces":[{"R":51.5,"hole":0},{"R":-51.5,"hole":0}],"gaps":[3.6],"materials":[{"glass":"N-BK7"}]},
    {"type":"cube","id":"50-50-cube","name":"50/50 cube","x":0,"y":0,"angle":0,"size":50.8,"coat":{"mode":"custom","R":0}},
    {"type":"detector","id":"photodiode","name":"Photodiode","x":0,"y":-65,"angle":90,"length":10,"material":"custom","resp":1,"gain":1000},
    {"type":"screen","id":"other-port","name":"Other port","x":75,"y":0,"angle":180,"length":50.8}
  ],
  "fibres": [
    {"a":["laser",0],"b":["splitter",0],"len":1},
    {"a":["splitter",3],"b":["launch-a",0],"len":1},
    {"a":["splitter",2],"b":["launch-b",0],"len":1.5}
  ]
}
```
