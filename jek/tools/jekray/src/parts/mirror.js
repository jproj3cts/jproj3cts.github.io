import { clamp } from '../../../shared/core/limits.js';
import { num } from '../core/maths.js';
import { nextName, normCoat } from '../state/project.js';
import { protectedCoat } from '../../../shared/core/coatings.js';
import { RF_METALS } from '../core/rf.js';
import { normF } from '../core/freeform.js';

/* the mirrors the picker offers beside the plain one, each the settings a new one of its kind has. (An off-axis parabola
   is the parabolic one with an offset: a parent of focal length f, R = 2f, cut 2f off its axis turns a beam along the
   axis through a right angle to a focus 2f away.) */
const MIRROR_KINDS = {
  spherical: () => ({ name: nextName('Spherical mirror'), angle: 180, R: 200 }),
  parabolic: () => ({ name: nextName('Parabolic mirror'), angle: 180, R: 200, k: -1 }),
  chirped: () => ({ name: nextName('Chirped mirror'), angle: 135, gdd: -50 }),
  steering: () => ({ name: nextName('Steering mirror'), angle: 135, steer: true, steerK: 1 }),
  pellicle: () => ({ name: nextName('Pellicle'), angle: 135, film: { n: 1.5, um: 2 } }),
  retro: () => ({ name: nextName('Retroreflector'), angle: 180, retro: true }),
};
/* Mirror: A mirror, flat or curved (spherical or conic), partly transmitting if reflect < 100. */
export const MIRROR = {
  type: 'mirror', label: 'Mirror',
  picker: [{ key: 'mirror', short: 'Mirror' }, { key: 'spherical', short: 'Spherical mirror', long: 'Spherical mirror (concave, or convex with a negative radius)' },
    { key: 'parabolic', short: 'Parabolic mirror', long: 'Parabolic mirror (on its axis, or off it with an offset)' },
    { key: 'chirped', short: 'Chirped mirror', long: 'Chirped mirror (compresses a pulse)' },
    { key: 'steering', short: 'Steering mirror', long: 'Steering mirror (a galvo or piezo mirror, turned and tipped by signals)' },
    { key: 'pellicle', short: 'Pellicle', long: 'Pellicle (a membrane a few microns thick: a beam splitter with no ghost and no beam shift)' },
    { key: 'retro', short: 'Retroreflector', long: 'Retroreflector (a corner cube: sends light back the way it came)' }],
  keys: ['mirror', 'spherical', 'parabolic', 'chirped', 'steering', 'pellicle', 'retro'],
  // the general mirror, and the same mirror begun as the kinds most often wanted: each is only its settings, so any can
  // be made into any other in its panel. A curved one faces a beam along +x; a flat one folds it.
  // (a new one protected silver, the usual lab mirror; a chirped mirror is a dielectric stack, its reflectance set by hand)
  make: (x, y, kind) => Object.assign({ type: 'mirror', x, y, length: 25.4 }, kind === 'chirped' || kind === 'pellicle' ? {} : { coat: protectedCoat('Ag') }, MIRROR_KINDS[kind] ? MIRROR_KINDS[kind]() : { name: nextName('Mirror'), angle: 135 }),
  norm(e, base) {
    return Object.assign(base, {
      length: Math.max(0.1, num(e.length, 25)),
      reflect: clamp(num(e.reflect, 100), 0, 100),
      // % passed through (what is neither reflected nor passed is absorbed); left out: all that is not reflected
      ...(e.transmit !== undefined && e.transmit !== null && isFinite(+e.transmit) ? { transmit: clamp(+e.transmit, 0, 100 - clamp(num(e.reflect, 100), 0, 100)) } : {}),
      offset: num(e.offset, 0),
      k: num(e.k, 0),
      // even aspheric terms on the conic, A4 r⁴ … (as a lens surface's)
      ...(Array.isArray(e.A) && e.A.length ? { A: e.A.slice(0, 7).map(v => isFinite(+v) ? +v : 0) } : {}),
      // freeform terms on the sag, c_mn x^m y^n (x up, y across): core/freeform.js
      ...(normF(e.F) ? { F: normF(e.F) } : {}),
      R: (isFinite(e.R) && e.R !== 0 && e.R !== null) ? +e.R : null,
      gdd: num(e.gdd, 0),                            // fs^2 a reflection: a chirped mirror
      // a corner cube: three mirrors square to each other, behind this face
      ...(e.retro === true ? { retro: true, transmit: 0 } : {}),   // (what a face does not reflect is lost, not passed)
      // steered by a signal (a galvo, a piezo mount): a tilt input for the electronics, turning it steerK degrees a volt
      ...(e.steer === true ? { steer: true, steerK: num(e.steerK, 1) } : {}),
      // on a piezo (a cavity's mirror, an interferometer's arm): a drive input moving it along its axis, piezoK nm a volt
      ...(e.piezo === true ? { piezo: true, piezoK: num(e.piezoK, 20) } : {}),
      // its height out of the bench plane, where that is not its width: its outline an ellipse (a Newtonian's diagonal, a
      // flat seen at an angle); left out, as high as it is wide, a round disc
      ...(num(e.height, 0) > 0 && e.retro !== true ? { height: clamp(num(e.height, 0), 0.01, 1e5) } : {}),
      // a hole through its middle (mm across): light inside it goes on through, as into a cavity or a multipass cell
      ...(num(e.hole, 0) > 0 ? { hole: clamp(num(e.hole, 0), 0, 0.95 * Math.max(0.1, num(e.length, 25))) } : {}),
      // a metal mirror (RF): its conductor, for its loss; a film beam splitter: a dielectric sheet, index and thickness (mm)
      ...(RF_METALS[e.metal] ? { metal: e.metal } : {}),
      // its coating (core/mirror-coat.js): a protected metal or a dielectric stack on glass, traced from its layers; left out,
      // the reflectance and transmittance above, set by hand
      ...(e.coat && typeof e.coat === 'object' && !Array.isArray(e.coat) ? { coat: normCoat(e.coat) } : {}),
      ...(e.film && typeof e.film === 'object' && (num(e.film.um, 0) > 0 || (isFinite(e.film.um) && e.film.um !== null && !(num(e.film.t, 0) > 0))) ? { film: { n: clamp(num(e.film.n, 1.5), 1, 4), um: clamp(num(e.film.um, 2), 0.05, 1000) } } : e.film && typeof e.film === 'object' ? { film: { n: clamp(num(e.film.n, 1.73), 1, 20), t: clamp(num(e.film.t, 0.1), 1e-4, 100) } } : {}),
      // its readouts of the light arriving, as a screen's
      mapScale: e.mapScale === 'log' || e.mapScale === 'log60' ? e.mapScale : 'lin',
      vectorFocus: ['auto', 'on', 'off'].includes(e.vectorFocus) ? e.vectorFocus : 'auto',
      mtfFreq: Math.max(0, num(e.mtfFreq, 50)),
    });
  },
  guide: {
    what: 'A mirror, flat or curved (spherical, conic or aspheric), partly transmitting if it reflects less than 100%.',
    angle: 'the direction its reflecting face points (its normal, towards the light it reflects).',
    fields: { length: 'mm: the mirror’s width across the bench.', reflect: '% reflected, 0 to 100 (the rest is transmitted, unless transmit says otherwise).', transmit: '% passed through, 0 to 100 − reflect; what is neither reflected nor passed is absorbed (a black wall: reflect 10, transmit 0). Left out: all that is not reflected passes.', height: 'mm: its height out of the bench plane, where not its width: the outline is then an ellipse, length across the bench and height up (left out: a round disc as wide as length). Not for a retroreflector.', hole: 'mm across: a hole through its middle that light passes through (0 or left out: none).',
    R: 'mm radius of curvature, null for flat. Positive: concave towards the light it faces (focuses, f = R/2); negative: convex.',
    k: 'conic constant (0 sphere, −1 paraboloid).', A: 'optional: even aspheric terms [A4, A6, …] (mm to the power 1 − n), added to the conic’s sag with the radius’s sign.', F: 'optional: freeform terms {"mn": c_mn}, c_mn x^m y^n added to the sag (x up out of the bench plane, y across the mirror; m even).', offset: 'mm: an off-axis segment of the parent surface, this far from its vertex.',
    gdd: 'fs² added to each reflection (a chirped mirror; negative compresses a pulse); 0 for an ordinary mirror.',
    retro: 'true: a retroreflector, a hollow corner cube of three flat mirrors square to one another, traced as three mirrors: light goes back the way it came, from the point opposite across its middle, at any angle in or out of the bench plane. Its length is the diameter of its round opening, the corner length/√2 behind the middle of it; reflect is each mirror’s reflectance (what is not reflected is lost).',
    steer: 'true: a steering mirror (a galvo or piezo mirror), with turn and tip inputs for the electronics.', steerK: 'degrees the mirror turns (in the bench plane) or tips (out of it) for each volt on its turn or tip input (the reflected beam turns twice that); 1 when left out.',
    piezo: 'true: the mirror stands on a piezo, with a piezo input for the electronics that moves it along its axis (toward the light its face meets): a cavity\u2019s length, an interferometer\u2019s arm.', piezoK: 'nm the piezo moves the mirror for each volt on its piezo input; 20 when left out.',
    piezoF0: 'Hz: the piezo\u2019s resonance, the mirror on it (0 or left out: it follows its drive at once).', piezoQ: 'the Q of that resonance; 10 when left out.',
    steerF0: 'Hz: a steering mirror\u2019s resonance (0 or left out: it follows its drives at once).', steerQ: 'the Q of that resonance; 10 when left out.',
    coat: 'optional: its coating, as a lens face\u2019s (see Coatings): a protected metal is {"mode": "stack", "layers": [{"n": 1.46, "d": 188.4}, {"metal": "Ag", "d": 150}]}. Its reflectance and what it passes then come from its layers at each wavelength, angle and polarisation, and reflect and transmit are not used. Left out: reflect and transmit, the same at every wavelength. A new mirror is protected silver.',
    metal: 'an RF metal mirror: "Al", "Cu", "Au", "brass", "steel" or "ideal", for its loss by surface resistance.',
    film: 'a pellicle: { "n": index, "um": thickness in microns } of a clear membrane on a ring, reflecting and passing by its two faces\u2019 interference (reflect is then ignored); its length is the clear aperture. Or a film beam splitter (RF): { "n": index, "t": mm thickness } of a dielectric sheet, reflecting by its two faces\u2019 interference; then reflect is ignored.',
    mapScale: '"lin", "log" (30 dB) or "log60" (60 dB): the irradiance map of the light arriving (its Diffraction tab, as a screen’s).', vectorFocus: '"auto", "on" or "off": the vector focus model for steep beams arriving.',
    mtfFreq: 'lp/mm at which its Diffraction tab quotes the MTF.' },
  },
};
