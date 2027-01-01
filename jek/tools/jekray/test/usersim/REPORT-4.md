# JEKray's fourth QA campaign: report (31 Dec 2026)

82 visits (62, then 20 on the fixes), and old (`37c0a6fb`) against new timed on the ThinkPad and in the cloud.
The faults are in `NEW-BUGS.md` (NB-1 to NB-63); what is left there is NB-10, NB-11, NB-17 (in part) and NB-19, all below.

## Speed
- About as fast as before the additions. Repeated on the laptop, none of the slower-looking steps held up but one, and that one
  was in the old version too: a large diffracted field held the page 1.7 to 2 s as it finished (NB-63, fixed).
- Unclear: a drag in the diffracted field of `optical-lattice` settled late in 3 of 3 new runs on the laptop and 1 of 3 old;
  in the cloud in 2 of 2 new and 1 of 2 old.
- Not tested: the field on the graphics card. Chrome on the ThinkPad offers the page no WebGPU.
- The laser lock's first minute is 30 s here, from 32.

## Decisions asked of the owner (recommendation)
All fourteen agreed, 31 Dec 2026; 14 in the Optics designer's own session.
1. The laser lock's light levels shared over several workers, as sweeps are (tried 31 Dec: 25.3 to 24.0 s on four cores, so not kept).
2. Forty parts stacked on each other trace slowly (leave).
3. A group that keeps whole mounted parts, NB-19 (yes; done).
4. Display › Field intensity's logarithmic scales left weak beams dark: a beam's strength goes on the scale too (yes; done, `log-scale.test.mjs`).
5. A photodetector says what share of the light misses its chip, NB-11 (yes; done).
6. "Set by a signal" always shown on a part that can be driven, NB-10 (yes; done).
7. The balanced detector: + and - on its windows in 2D, its common-mode leak named, its line reworded and saying it is clipped (yes; done).
8. The housing of a camera or wavefront sensor stops light that meets it (yes, as real surfaces; done).
9. Tolerance study: its distribution named, results of old settings marked, how to add a setting said, a worst case with every setting at its limit (yes; done).
10. A Stop button beside Play and Pause while steps are worked out, and the time left never cut off (yes; done).
11. Return in a number box stays in that box; now it goes on to the next and scrolls (yes; done).
12. A mirror's angle sweep starts with a range an interferometer can use, and says the mount's pivot moves X and Y (yes; done).
13. The small wording and layout list below, in one go (yes; done).
14. The Optics designer's three, for its own session: a lens by its focal length, the aperture by the lens's edge, the Conic column on a small screen (yes).

## The small list (13)
- Wavefront sensor and camera: exposure shown while set by the light; Gain and Pupil 0 meaning auto; 0.000001 shown as 0.0000; the
  spots picture's key; figures and Zernikes exported; normalisation stated; the picture's scale held in sweeps; no lens position in a scan.
- Screens: names and tips of exports; the value at the cursor; legends over curves or missing; the spot diagram's scale; dots for s
  and p; a headline RMS from 3 rays; the polarisation map of unpolarised light; ray fan against ray number.
- Readouts: "Beams arriving 1" for a pellicle crossed twice; "6592% arriving" is a cavity's build-up; "No beam reaches it" beside 0 mW;
  the Beam block says Gaussian beams in the diffracted field; four figures of responsivity; unpolarised light labelled linear.
- Sweeps: From and To cut sub-nanometre numbers; "Fibre and detector" in Scan; reload saying sweeps had stopped; "Back to" after a typed value.
- Panels: not widenable; opens on Readout after a sensor's Readout; Pro mark on Optimise; "Limited to 1.7573593 or more" with no why;
  Optimise's choices cut off; the overlap warning in the part's own panel; the servo's Sign tooltip; Undo naming every step.
- The page: small-screen crowding; "New bench" saying save it first after a save; the logo leaving the page; the 3D view after a reload;
  embed code on links already made; handles on a locked embed; icons and tips of the parts rail. (done)

## Seen, and recommended to leave
Dark current of a photodiode; a conic for a bench lens's face; a surface in air; the balanced detector's own post and its snapping to a beam;
an electro-optic modulator's polarisation mode; spots of the ray and Gaussian models differing, which they do; ghosts not followed where Ghosts is off.
