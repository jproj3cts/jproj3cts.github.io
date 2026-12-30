# For JEKray's QA: faults met on JEKray's side

Found by the Coating designer's campaign and **not fixed by it** (owner, 27 Dec 2026). JEKray's QA takes them from here. Each has where it
shows, how to make it happen, and what is right. "Reproduced" means someone who did not find it has made it happen again.

**Gone through by JEKray's QA on 30 Dec 2026** (tests in `jekray/test/node/coat-faces.test.mjs`): all fixed, but
- FJ-13, which could not be made to happen: flat faces read ∞, and there is no focal length row;
- FJ-14, in part: the parts search now finds "power meter" and "window". Whether there should be a Window and a Plate beam splitter part of their own, and a "same as face 1", is the owner's to say;
- FJ-12's back face stays as it is modelled (anti-reflection coated); the panel now says so, and names the wavelength;
- FJ-17's 18.4% should read 7.9%, by a transfer matrix worked out apart from ours. The fault was real.

A coating put on a face the wrong way round before the fix of FJ-1 stays so until it is put on again.

- **FJ-1** number. A coating designed for light leaving glass (incident medium above the substrate) goes onto a JEKray face the wrong way round:
  `coatFromFilm` (`shared/core/coatdesign.js`) drops n₀ and keeps the layers' order, while a face lists its layers from the air side. Make it happen: in the
  Coating designer n₀ 1.52, substrate index 1, layers 1.38 100 nm then 2.10 65 nm: R 31.08% at 550 nm; put it on a lens's second face: 4.30%. Right: the layers
  turned round, 31.08%. **Reproduced on a bench**: a flat N-BK7 plate, 550 nm, Design… on face 2, n₀ 1.51852, substrate 1, those layers, Put it on the face: the designer says R 31.04%, the bench
  passes 91.57%, right 66.0%. The panel's "15.7% as designed" is wrong too.
- **FJ-2** number. JEKray's RF and optical coat workspace has the same wrong three-layer broadband preset as the designer had (FB-29): its middle layer is `qwot / 2`, an eighth of a
  wave, where the design needs a half wave, `2 * qwot` (`jekray/src/ui/coat-workspace.js:221`). On N-BK7, 450-650 nm: R mean 1.42%, right 0.094%. Found by reading; the figures reproduced.
- **FJ-3** number. Make the part states a yield where there is none: a face's coating on germanium, band 350-3000 nm, λ₀ 2000, one layer n 2.2 227 nm: dashes for the
  tolerance, then "Yield: 0.0% of the runs (0 of 200) meet every limit". `partFiles` in `jekray/src/ui/lens-make.js` runs the tolerance without asking `specKnown`
  (`shared/core/film.js`), as the designer now does. Reproduced.
- **FJ-4** number. A lens drawing's coating note leaves out the note's first line, which now names the incident medium (FB-33), so a face in water or cement does not say so on the
  drawing (`jekray/src/ui/lens-drawing.js`, from `drawingNote` in `shared/core/film-make.js`). From reading; not reproduced.

From parts F and G (27 Dec 2026), reproduced on c30cd33's pages but where said:
- **FJ-5** number. Design… on a cemented face starts from air: N-BK7/N-SF11, 550 nm, the designer promises 0.094%, the bench gives 3.11%, worse than no coating (0.68%). Right: n₀ is the first glass
  (`designInFilm`, `io/film-coats.js`).
- **FJ-6** number. Choosing Design… on a mirror whose reflectance is set by hand turns it at once into a 13-layer mirror, before any coating comes back: 100% becomes 98.3%. The design opens as an
  anti-reflection coating at 0°. On a lens nothing changes, but Undo and the unsaved mark come on. Right: nothing changes until a coating arrives; a reflector at the mirror's angle.
- **FJ-7** lost. Design… on a face that already has a designer's coating keeps the layers alone: target, band, angle, polarisation and limits go back to defaults, though the face holds them (`coat.film`).
- **FJ-8** lost. JEKray loaded again or closed, the designer can no longer reach the face: `filmFaces` is in the page's memory only.
- **FJ-9** use. A face is not told of a newer coating if its bench is not in the cloud, or after a Restore in Files until it is loaded again; "Open in the Coating designer" shows the newest, not the face's.
- **FJ-10** use. On a bench not in the cloud, choosing Uncoated drops the linked coating from the list.
- **FJ-11** use (from the visits' screens). A face says "Thin-film stack", not the coating's name; thicknesses are cut off ("97.08…" for 97.09).
- **FJ-12** use (from a visit and the code). A mirror's coating rows show no wavelength but in a tip; nothing says its back face is left out (49.9% passes, a real plate 45.2%).
- **FJ-13** number, not reproduced. A lens with two flat faces reads "Focal length 0 mm".
- **FJ-14** use. No plate splitter or window part, no "same as face 1"; "power meter" finds nothing.
- **FJ-15** lost, **do this one first**. Design… for surface 1 of a lens, put it on, press Flip on the lens in JEKray, then put it on again from the designer: it takes the place of the other surface's coating and
  reports success. The face is found by its place in the list (`filmFaces`, `io/film-coats.js`). Right: it follows the face it was opened for. Made to happen on 89389c3's page by the checker of the fourth repairs.
- **FJ-16** use. After Undo in JEKray takes a coating off a face, the designer still says it is on the face: JEKray would have to tell it.
- **FJ-17** number, old, read in the code and worked out. A mirror part under 40 nm of metal or more passes nothing: 45 nm of gold at 488 nm, 60 degrees, s: 18.4% should pass; from behind all the light is lost,
  with the 31% that should reflect at 420 nm square on. A lens's faces are right.
- **FJ-18** small. A coating's λ₀ is rounded to a whole nm on a face: 632.8 becomes 633 (its layers are not changed).
