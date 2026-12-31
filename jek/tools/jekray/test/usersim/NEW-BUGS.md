# What the fourth campaign found

The new parts, the designer's late changes, smoothness and use (`SYLLABUS-4.md`). Numbers NB-. A finding is entered once it has been reproduced by
someone who did not make the visit. Each says what happens, how to see it, and what became of it: open, fixed (with its test), or a decision for the owner.

| No. | How bad | What happens | Seen in | State |
|---|---|---|---|---|
| NB-1 | wrong | Diffracted field: past a face tipped out of the bench's plane (a pellicle, a plate, a lens tipped 20°) the power was out by up to 4%, and a glass plate lost 1 to 2% more: its s and p, turned there from the beam's, were scaled as if they were not, and the beam's shear left out of its area | script against the thin sheet's closed form and rays | fixed, `physics-tipped-pol.test.mjs` |
| NB-2 | wrong | Diffracted field: light polarised between s and p was mixed with the wrong sign at such a face (0.814 for 0.795 mW behind a polariser), and pointed the mirror image's way in a vector focus and on a particle | the same | fixed, the same and `physics-particle.test.mjs` |
| NB-3 | wrong | In Rays the wavefront sensor read a tilt 15% low, a tilt where there was none and a radius 2% low: each ray lit one pixel. A ray now brings its lenslet's whole spot | A55S; script | fixed, `physics-microlens.test.mjs` |
| NB-4 | slow | In Rays, a photodetector, camera, wavefront sensor or spectrometer in a wide round bundle took seconds to read (6.8 s for 7,651 rays): the source's pattern was made again for each ray | script, after A55S | fixed (27 ms), the same test |
| NB-5 | wording | The laser's Field line said "Not round because of ?, ?" with a pellicle or photodetector on the bench | A52P | fixed |
| NB-6 | wording | A screen's "Waist at … behind" was read as behind the screen: now "before it" or "further on" | C53P | fixed |
| NB-7 | wording | The wavefront sensor called a laser's own beam "153400 mm, converging": within a twentieth of a wave it now says flat | A55S | fixed |
| NB-8 | finding a part | The Add list's search knew nothing of "clean", "compare", or "voltage" for the waveplate and EOM | E52S | fixed, `parts.test.mjs` |
| NB-9 | wording | A plate beam splitter's panel was headed "Lens", and the list called it "Flat plate" | E52S | fixed, `plate-parts.test.mjs` |
| NB-10 | hidden | A waveplate (and any driven part) says nothing of "Set by a signal" until the bench has electronics on it | A57P, E52S | for the owner |
| NB-11 | unsaid | A new laser (2 mm radius) overfills a new photodetector (2.4 × 2.8 mm): a third of the light misses and nothing says so | A52P, A57P | for the owner |
