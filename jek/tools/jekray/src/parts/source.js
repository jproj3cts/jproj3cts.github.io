import { clamp } from '../../../shared/core/limits.js';
import { laserNorm } from '../core/laser-housing.js';
import { CMODES } from '../core/pulses.js';
import { wavelengthColour } from '../core/colour.js';
import { num } from '../core/maths.js';
import { nextName } from '../state/project.js';
import { RAY_PATTERNS } from '../engines/trace.js';

/* Source: A light source: a fan of rays and a Gaussian beam (or even illumination across the fan) whose diffracted field can be shown. */
export const SOURCE = {
  type: 'source', label: 'Source',
  picker: [{ key: 'source', short: 'CW laser', long: 'CW laser (a steady beam)' }, { key: 'pulsed', short: 'Pulsed laser', long: 'Pulsed laser (mode-locked: a steady train of short pulses)' },
    { key: 'ledchip', short: 'LED', long: 'LED (a small glowing chip: wide, and of a band of wavelengths)' }, { key: 'lamp', short: 'Lamp', long: 'Lamp (shines every way, or round the bench plane only)' }],
  keys: ['source', 'pulsed', 'ledchip', 'lamp', 'lamp2d'],
  // a new source's rays in hexapolar rings across its beam (a file saved without a pattern is still a line);
  // a lamp: shining every way, as a bulb or a lighthouse's (its own part on the page; traced as a source); a circular lamp
  // a point shining round the bench plane only, the quick flat fan of a 2D bench
  make: (x, y, kind) => kind === 'lamp' ? { type: 'source', lamp: true, name: nextName('Lamp'), x, y, wavelength: 580, width: 0, divergence: 360, rays: 500, lampD: 1, lampShape: 'sphere', elev: 90, rings: 0 }
    : kind === 'lamp2d' ? { type: 'source', lamp: true, lampFlat: true, name: nextName('Lamp'), x, y, wavelength: 580, width: 0, divergence: 360, rays: 180 }
    : kind === 'ledchip' ? { type: 'source', lamp: true, lampShape: 'chip', lampD: 1, name: nextName('LED'), x, y, angle: 0, wavelength: 625, bw: 20, power: 10, rays: 200 }
      : Object.assign({ type: 'source', name: nextName(kind === 'pulsed' ? 'Pulsed laser' : 'CW laser'), x, y, wavelength: 633, width: 4, divergence: 0, rays: 11, pattern: 'hex', gauss: true, w0: 2, z0: 0 },
        kind === 'pulsed' ? { body: 'head', bodyL: 140, bodyW: 70, bodyH: 50, bodyB: 25, wavelength: 800, tau: 100, pshape: 'sech2', rep: 80 } : {}),
  norm(e, base) {
    const wl = e.mmw ? num(e.wavelength, 633) : Math.min(1e6, Math.max(100, num(e.wavelength, 633)));
    const lamp = e.lamp === true || e.type === 'lamp', led = lamp && e.lampShape === 'chip';
    // a circular lamp (flat, in the plane): so made, or a point lamp saved before lamps shone in 3D (no size, no light up)
    const flat = lamp && !led && (e.lampFlat === true || (e.lampFlat === undefined && !(+e.lampD > 0) && !(+e.elev > 0)));
    const out = Object.assign(base, {
      wavelength: wl,
      colourAuto: e.colourAuto !== false,
      colour: /^#[0-9a-f]{6}$/i.test(e.colour) ? e.colour : wavelengthColour(wl),
      width: Math.max(0, num(e.width, 4)),
      // the soft edge of the fan's field, mm: the 10-90% rise of its uniform top-hat; automatic (core/fan-edge.js) unless set
      softAuto: e.softAuto !== false,
      soft: Math.max(0, num(e.soft, 0)),                        // used only when not automatic; the panel shows the automatic one
      divergence: clamp(num(e.divergence, 0), -360, 360),
      // a source as wide as it looks (the sun: 0.53°): each point of the beam sends rays across that angle
      ...(e.angularSize > 0 ? { angularSize: clamp(+e.angularSize, 0, 90), angularRays: clamp(Math.round(num(e.angularRays, 5)), 2, 21) } : {}),                    // 360: a lamp, shining all round
      ...(RAY_PATTERNS.some(([k]) => k === e.pattern) && e.pattern !== 'line' ? { pattern: e.pattern } : {}),
      // a line of rays carrying a round beam's power: each as much as the ring of the beam it stands for (engines/trace.js roundWeights)
      ...(e.round === true ? { round: true } : {}),
      // what its field starts from: its Gaussian beam (a new source's), or even illumination across the fan (a uniform pupil);
      // its rays are always traced. The bench's Light turns the rays, or the beams, off for every source
      gauss: e.gauss === true,
      w0: Math.max(1e-4, num(e.w0, 0.35)),
      z0: num(e.z0, 0),
      popN: [128, 256, 512, 1024].includes(+e.popN) ? +e.popN : 256,
      popModel: e.popModel === '2d' ? '2d' : 'auto',
      traceRays: true,
      pol: ['unpolarised', 's', 'p', 'linear'].includes(e.pol) ? e.pol : 'unpolarised',
      polAngle: num(e.polAngle, 45),
      lines: Array.isArray(e.lines) ? e.lines.map(Number).filter(v => isFinite(v) && v >= 100 && v <= 20000).slice(0, 12) : [],
      rays: Math.round(Math.min(1001, Math.max(1, num(e.rays, 11)))),
      // its rays and its field grid set by hand: kept whatever the bench's accuracy (state/accuracy.js)
      ...(e.raysSet === true ? { raysSet: true } : {}), ...(e.popSet === true ? { popSet: true } : {}),
      power: Math.max(0, num(e.power, 1)),                       // mW, for detectors and fibres
      coh: Math.max(0, num(e.coh, 0)),                           // coherence length, mm; 0 for a single frequency
      splitFrom: typeof e.splitFrom === 'string' && e.splitFrom ? e.splitFrom : null,   // the source this is split from
      splitPhase: num(e.splitPhase, 0), splitPath: num(e.splitPath, 0),               // degrees; mm of fibre
      lineshape: e.lineshape === 'gauss' ? 'gauss' : 'lorentz',
      // the coherence: from before there was a choice, a line when it had a coherence length
      cmode: CMODES.includes(e.cmode) ? e.cmode : num(e.coh, 0) > 0 ? 'line' : 'single',
      bw: Math.max(0.001, num(e.bw, 40)),                        // nm, FWHM, when broadband
      m2: Math.max(1, num(e.m2, 1)),                             // beam quality: 1 for a pure Gaussian
      // its body in 3D: a laser module (left out), a chip-sized emitter (a VCSEL, an LED die) or none, for a source standing
      // inside a device modelled round it; or a laser's housing at its own size (core/laser-housing.js)
      ...(e.body === 'chip' || e.body === 'none' ? { body: e.body } : lamp || e.mmw ? {} : laserNorm(e)),
      tem: ['gauss', 'hg', 'lg'].includes(e.tem) ? e.tem : 'gauss',   // a higher-order mode: Hermite- or Laguerre-Gauss
      hm: Math.round(clamp(num(e.hm, 1), 0, 10)), hn: Math.round(clamp(num(e.hn, 0), 0, 10)),
      lp: Math.round(clamp(num(e.lp, 0), 0, 10)), ll: Math.round(clamp(num(e.ll, 1), -10, 10)),
      tau: Math.max(0, num(e.tau, 0)),                           // fs, a pulse's duration at its transform limit; 0 for continuous
      pshape: e.pshape === 'gauss' ? 'gauss' : 'sech2',
      rep: Math.max(0.001, num(e.rep, 80)),                      // MHz, pulses a second
      gdd0: num(e.gdd0, 0),                                      // fs^2, the chirp it leaves the laser with
      fibre: e.fibre && isFinite(e.fibre.core) && isFinite(e.fibre.na)
        ? { core: Math.max(0.5, +e.fibre.core), na: clamp(+e.fibre.na, 0.01, 0.9) } : undefined,
    }, lamp ? { type: 'source', lamp: true, width: 0, divergence: 360, gauss: false, traceRays: true, fibre: undefined, mmw: undefined,
      // its shape and size: a sphere, a cylinder standing up, or a tube lying along its direction; the light leaves its surface
      // one cylinder, its axis tipped up by lampTip from lying along its direction (90: standing up); a tube saved before lies down
      lampShape: e.lampShape === 'cylinder' || e.lampShape === 'tube' ? 'cylinder' : 'sphere',
      lampTip: clamp(num(e.lampTip, e.lampShape === 'tube' ? 0 : 90), 0, 90),
      lampD: clamp(num(e.lampD, 0), 0, 500), lampL: clamp(num(e.lampL, 1), 0.01, 2000),        // a lamp saved before it had a size: a point
      // its light up and down too: rings of rays at k/rings of elev above and below the bench plane (0: the flat fan)
      // its light up and down: a band of directions to elev above and below the plane (90: every way); rings each way, 0 auto
      elev: clamp(num(e.elev, 90), 0, 90), rings: clamp(Math.round(num(e.rings, 0)), 0, 40),
      // in a housing: a black can whose opening lets out a cone lampCone across (degrees, full angle; none when 0), its axis
      // the lamp's direction tipped up by lampConeUp. Every ray goes through the opening, each with its share of the power
      // that does (the cone's part of what the lamp sends every way); the can takes the rest
      ...(+e.lampCone > 0 && +e.lampCone < 360 ? { lampCone: clamp(+e.lampCone, 0.1, 359), lampConeUp: clamp(num(e.lampConeUp, 0), -90, 90) } : {}) } : {},
    // an LED (core/led-chip.js): a flat square chip lampD across, its band bw about its wavelength, a light of its own
    // a circular lamp: a point, flat in the plane, the plain fan of rays 360/N apart (in a housing: across its opening)
    flat ? { lampFlat: true, lampD: 0, elev: 0, lampShape: 'sphere' } : lamp ? { lampFlat: false } : {},
    led ? { lampShape: 'chip', lampD: clamp(num(e.lampD, 1), 0.01, 100), cmode: 'broad', bw: clamp(num(e.bw, 20), 0.1, 500), lines: [], splitFrom: null, tau: 0, ...(e.rays === undefined ? { rays: 200 } : {}) } : {});
    if (led) { delete out.lampConeUp; if (out.lampCone > 179) delete out.lampCone; }
    if (flat && out.lampCone) { out.divergence = out.lampCone; delete out.lampConeUp; }
    return out;
  },
  guide: {
    what: 'A light source: a fan of rays and, its field starting from a Gaussian beam or from even illumination across the fan, a diffracted field that can be shown.',
    how: '"gauss": true, a new source\u2019s, starts its field from the Gaussian beam; the bench\u2019s light turns the rays or the beams off.',
    angle: 'the direction the light leaves in (0 = travelling +x).',
    fields: {
      fmBw: 'Hz: under external control, how quickly its frequency follows its fm input (one pole; 0 or left out: at once).', fmF0: 'Hz: a resonance in that response (a laser tuned by a piezo; 0 or left out: none).', fmQ: 'the Q of that resonance; 10 when left out.', modBw: 'Hz: how quickly its power follows its mod input (one pole; 0 or left out: at once).',
      round: 'true: the line of rays carries power as across a round beam (each ray the ring it stands for), so an iris at half the width passes a quarter, and one f-stop halves the light, as in 3D. Left out: each ray the same share, as a 2D bench.',
    body: '"chip" (a die about a millimetre deep, a VCSEL\u2019s or an LED\u2019s) "none" (nothing drawn, for a source inside a device modelled round it), or a laser in its housing, standing on posts, which stops light that meets it: "head" (a compact laser head), "tunable" (a wide box, an external-cavity diode laser\u2019s) or "hene" (a tube in two ring mounts); left out, a laser module: a tube 60 mm long and 11 across (wider for a beam over 8 mm), which stops light that meets it when it stands in a holder.', bodyL: 'mm: the housing\u2019s length, back from where the light leaves (head 120, tunable 240, hene 300 when left out).', bodyW: 'mm: its width; a hene\u2019s diameter (60, 90, 45).', bodyH: 'mm: its height (head 50, tunable 90).', bodyB: 'mm: how high above its underside the beam leaves (head 25, tunable 50).', bodyColour: '"#rrggbb": its colour.', bodyWarn: 'true: the yellow laser warning label on its top (a hene\u2019s is on when left out).', bodyText: 'lettering on its top, up to 40 characters.', wavelength: 'nm, 100 to 1000000 (1 mm); longer waves come from an RF feed horn (mmw).', width: 'mm: the full width of the ray fan (follows the beam when gauss is true).', softAuto: 'true (the default) sets soft for the field grid: 8% of the width at popN 256, in proportion to 256/popN; false keeps soft as given.', soft: 'mm: without gauss, the field of the fan is a uniform top-hat of its width whose edge rises over this distance (10% to 90%); 0 is a hard edge.',
    divergence: 'degrees, full angle of the fan, up to 360 (a lamp shining all round: its rays evenly spaced, none doubled); negative converges.', rays: 'number of rays in the fan, 1 to 1001 (use 1 to 11 with gauss); a lamp\'s rays in all. Left at the bench\'s accuracy\'s own figure (11, a lamp 500, a flat lamp 180 at Normal; half at Draft, twice at Fine) it follows the accuracy.', raysSet: 'true: its rays were set by hand, and stay as set whatever the bench\'s accuracy.', angularSize: 'degrees: the source seen from far away is this wide (the sun 0.53°): from each point of its beam, angularRays rays (2 to 21, 5 if left out) across that angle, sharing its power. 0 or left out: a point at infinity.', angularRays: 'rays across the angular size, from each point of the beam (2 to 21).', lamp: 'true: a Lamp, its own part on the page (or write "type": "lamp"): it shines all round from its surface; width and divergence are not used. lampShape "sphere", "cylinder" (standing up) or "tube" (lying along its direction); lampD its diameter, mm (1; 0 is a point); lampL a cylinder\u2019s height or a tube\u2019s length, mm (1); rays: its rays in all, spread evenly over the directions it shines in, each from across its face as seen that way, in 3D (a glowing surface, Lambertian). Its body absorbs light that comes back to it.', lampShape: 'a Lamp\u2019s shape: "sphere" or "cylinder"; or "chip", with lamp true: an LED, a flat square chip shining in front of it.', lampD: 'a Lamp\u2019s diameter, or an LED chip\u2019s side, mm.', lampL: 'a cylinder Lamp\u2019s length, mm.', lampTip: 'a cylinder Lamp\u2019s axis tipped up from lying along its direction, degrees (90: standing up).', elev: 'a Lamp\u2019s light up and down, degrees (90, the default: every way): its rays spread over rings at k/rings of this above and below the bench plane, each ring\u2019s share by its cosine, every other ring turned half a step.', rings: 'how many rings of rays above (and below) the plane, 1 to 40; 0 (the default): as many as spaces its rays evenly.', lampFlat: 'true: a Circular lamp, a point shining round the bench plane only (its rays 360/N apart): quick, for 2D benches. A point lamp saved with no light up and down opens as one.', lampCone: 'a Lamp in a housing: the full angle of the cone its opening lets out, degrees (0 or left out: no housing, it shines every way). All its rays go through the opening, each with its share of the power that does: the cone\u2019s part of what the lamp sends every way (in its band, Up and down to); the housing takes the rest. A circular lamp\u2019s fan spans the opening, its share the angle over 360.', lampConeUp: 'a housed Lamp\u2019s opening tipped up from its direction, degrees (−90 to 90).',
    traceRays: 'always true: the bench\u2019s light (rays) turns the rays off, for every source.', gauss: 'true (a new source\u2019s): its field starts from a Gaussian beam, w0 and z0; false: from even illumination across the fan (a uniform pupil, its edge soft).', w0: 'mm: the 1/e² waist radius.', z0: 'mm: how far ahead of the source the waist is (negative: behind it).',
    m2: 'beam quality M² ≥ 1.', tem: '"gauss" (TEM00), "hg" (a Hermite–Gauss mode HG_mn) or "lg" (a Laguerre–Gauss mode LG_pl, a vortex of charge l when l ≠ 0), built on a Gaussian of waist w0; a higher-order mode uses the 2D field model and ignores m2.', hm: 'HG m: nodes across the beam in the bench plane, 0–10.', hn: 'HG n: nodes out of the bench plane, 0–10.', lp: 'LG p: radial order (rings), 0–10.', ll: 'LG l: vortex charge, −10 to 10; its phase is a delay of l·theta/2π waves, as a vortex mask of charge l writes it.',
    popN: 'grid points for the field: 128, 256, 512 or 1024. At the bench\'s accuracy\'s own figure (Draft 128, Normal 256, Fine 512) it follows the accuracy.', popSet: 'true: its grid points were set by hand, and stay as set whatever the bench\'s accuracy.', popModel: '"auto" (round when it can be) or "2d".',
    pol: '"unpolarised", "s" (out of the bench plane), "p" (in the plane) or "linear" (then polAngle).',
    polAngle: 'degrees from p, for pol "linear".', lines: 'extra wavelengths in nm, up to 12.', power: 'mW.',
    coh: 'coherence length in mm, with cmode "line"; 0 for a single frequency.', lineshape: '"lorentz" or "gauss": the laser line’s shape, with coh.',
    cmode: '"single" (one frequency: every path interferes), "line" (a line of its own, from coh and lineshape) or "broad" (incoherent, broadband light of bandwidth bw: only near-equal paths interfere).',
    bw: 'bandwidth in nm (FWHM), with cmode "broad": the coherence length is wavelength² / bw. An LED\u2019s (20 left out) is traced as real wavelengths.',
    splitFrom: 'id of another source this one is split from (same laser, so they interfere); null for a laser of its own.',
    splitPhase: 'degrees of phase against the source it is split from.', splitPath: 'mm of extra fibre before this launch, against the other.',
    fibre: 'optional {"core": µm, "na": NA}: a launch from a single-mode fibre, which sets w0 and z0 itself.',
    tau: 'fs: a mode-locked laser’s pulse duration (intensity FWHM at its transform limit); 0 for a continuous laser. Above 0 the source is a Pulsed laser, otherwise a CW laser. Its bandwidth then sets coh.',
    pshape: '"sech2" or "gauss": the pulse’s shape.', rep: 'MHz: the repetition rate (power is the average power).',
    gdd0: 'fs²: the chirp the pulse leaves the laser with (0 at its transform limit).',
  },
  },
};
