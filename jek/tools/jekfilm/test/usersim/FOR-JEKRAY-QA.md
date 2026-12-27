# For JEKray's QA: faults met on JEKray's side

Found by the Coating designer's campaign and **not fixed by it** (owner, 27 Dec 2026). JEKray's QA takes them from here. Each has where it
shows, how to make it happen, and what is right. "Reproduced" means someone who did not find it has made it happen again.

- **FJ-1** number. A coating designed for light leaving glass (incident medium above the substrate) goes onto a JEKray face the wrong way round:
  `coatFromFilm` (`shared/core/coatdesign.js`) drops n₀ and keeps the layers' order, while a face lists its layers from the air side. Make it happen: in the
  Coating designer n₀ 1.52, substrate index 1, layers 1.38 100 nm then 2.10 65 nm: R 31.08% at 550 nm; put it on a lens's second face: 4.30%. Right: the layers
  turned round, 31.08%. Reproduced through the modules, not yet on a bench.
- **FJ-2** number. JEKray's RF and optical coat workspace has the same wrong three-layer broadband preset as the designer had (FB-29): its middle layer is `qwot / 2`, an eighth of a
  wave, where the design needs a half wave, `2 * qwot` (`jekray/src/ui/coat-workspace.js:221`). On N-BK7, 450-650 nm: R mean 1.42%, right 0.094%. Found by reading; the figures reproduced.
- **FJ-3** number. Make the part states a yield where there is none: a face's coating on germanium, band 350-3000 nm, λ₀ 2000, one layer n 2.2 227 nm: dashes for the
  tolerance, then "Yield: 0.0% of the runs (0 of 200) meet every limit". `partFiles` in `jekray/src/ui/lens-make.js` runs the tolerance without asking `specKnown`
  (`shared/core/film.js`), as the designer now does. Reproduced.
- **FJ-4** number. A lens drawing's coating note leaves out the note's first line, which now names the incident medium (FB-33), so a face in water or cement does not say so on the
  drawing (`jekray/src/ui/lens-drawing.js`, from `drawingNote` in `shared/core/film-make.js`). From reading; not reproduced.
