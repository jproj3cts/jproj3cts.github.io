# For JEKray's QA: faults met on JEKray's side

Found by the Coating designer's campaign and **not fixed by it** (owner, 27 Dec 2026). JEKray's QA takes them from here. Each has where it
shows, how to make it happen, and what is right. "Reproduced" means someone who did not find it has made it happen again.

- **FJ-1** number. A coating designed for light leaving glass (incident medium above the substrate) goes onto a JEKray face the wrong way round:
  `coatFromFilm` (`shared/core/coatdesign.js`) drops n₀ and keeps the layers' order, while a face lists its layers from the air side. Make it happen: in the
  Coating designer n₀ 1.52, substrate index 1, layers 1.38 100 nm then 2.10 65 nm: R 31.08% at 550 nm; put it on a lens's second face: 4.30%. Right: the layers
  turned round, 31.08%. Reproduced through the modules, not yet on a bench.
