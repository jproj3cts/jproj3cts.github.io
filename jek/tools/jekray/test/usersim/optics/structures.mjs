/* The 60 structures of the Optics designer's QA campaign (SYLLABUS-OPTICS.md), as the parts a person would place in the
   light's order. L: a lens (radii, thicknesses, glasses, conics, even aspheric terms from A4); M: a mirror (its radius in the
   light's own sense, negative when concave to it; fold: its tilt in degrees); S: a stop; a number: the air to the next part.
   Published designs are Laikin's, Lens Design, 4th ed. (CRC, 2007), as Optiland's samples (MIT) hold them, in mm; the rest are
   worked out here from the textbook formulas. want: what theory says, beside the ray trace of ref.py. */
const L = (R, t, g, o = {}) => ({ kind: 'L', R, t: [].concat(t), g: [].concat(g), ...o });
const M = (R, o = {}) => ({ kind: 'M', R, k: 0, ...o });
const S = () => ({ kind: 'S' });
const VIS = [486.13, 587.56, 656.27], d = [587.56];
const scale = (parts, s) => parts.map(p => typeof p === 'number' ? p * s : p.kind === 'S' ? p : { ...p, R: Array.isArray(p.R) ? p.R.map(r => r && r * s) : p.R && p.R * s, ...(p.t ? { t: p.t.map(t => t * s) } : {}) });
const N = 1.5168000345;                                  // N-BK7 at 587.56 nm
export const STRUCTURES = [];
const add = (group, id, name, parts, epd, fields, waves, o = {}) => STRUCTURES.push({ group, id, name, parts, epd, fields, waves, ...o });

/* ---------- single lenses ---------- */
const thick = (R1, R2, t, n) => { const c1 = R1 ? 1 / R1 : 0, c2 = R2 ? 1 / R2 : 0; return 1 / ((n - 1) * (c1 - c2 + (n - 1) * t * c1 * c2 / n)); };
add('single', 'S1', 'Plano-convex', [L([51.68, null], 4, 'N-BK7')], 20, [0, 3], d, { want: { efl: thick(51.68, null, 4, N) } });
add('single', 'S2', 'Biconvex', [L([103, -103], 4, 'N-BK7')], 20, [0, 3], VIS, { want: { efl: thick(103, -103, 4, N) } });
{ const q = 2 * (N * N - 1) / (N + 2), f = 100, R1 = 2 * f * (N - 1) / (q + 1), R2 = 2 * f * (N - 1) / (q - 1);
  add('single', 'S3', 'Best form', [L([R1, R2], 3, 'N-BK7')], 20, [0, 2], d, { want: { efl: thick(R1, R2, 3, N) } }); }
add('single', 'S4', 'Positive meniscus', [L([40, 90], 5, 'N-BK7')], 16, [0, 5], d, { want: { efl: thick(40, 90, 5, N) } });
add('single', 'S5', 'Biconcave', [L([-60, 60], 2.5, 'N-BK7')], 10, [0, 5], d, { want: { efl: thick(-60, 60, 2.5, N) }, image: 60 });
add('single', 'S6', 'Ball', [L([5, -5], 10, 'N-BK7')], 2, [0, 5], d, { want: { efl: N * 10 / (4 * (N - 1)) } });
add('single', 'S7', 'Thick rod', [L([25, -25], 40, 'N-BK7')], 10, [0, 3], d, { want: { efl: thick(25, -25, 40, N) } });
add('single', 'S8', 'Aspheric singlet', [L([20, null], 7, 'N-SF11', { A: [[-4.690412e-6, -6.404376e-8], []] })], 16, [0, 1], d, {});

/* ---------- doublets and cemented groups ---------- */
const achr = (f, V1, V2, n1, n2) => { const p1 = V1 / (V1 - V2) / f, p2 = -V2 / (V1 - V2) / f; return [p1 / (n1 - 1), p2 / (n2 - 1)]; };
add('doublet', 'D1', 'Cemented achromat (Laikin p. 45)', scale([L([12.38401, -7.9414, -48.44396], [0.434, 0.321], ['N-BAK1', 'SF2'])], 5), 100.03 / 6, [0, 2.5], VIS, { want: { efl: 100.03, tol: 2e-3 } });
add('doublet', 'D2', 'Air-spaced achromat (Laikin p. 44)', scale([L([29.32908, -20.06842], 0.7, 'N-BK7'), 0.032, L([-20.0877, -66.54774], 0.578, 'SF2')], 10), 60, [0, 1], VIS, { want: { efl: 480.108, tol: 1e-3 } });
{ const [a, b] = achr(100, 36.43, 64.17, 1.62005, N), R1 = 65, R2 = 1 / (1 / R1 - a), R3 = 1 / (1 / R2 - b);
  add('doublet', 'D3', 'Flint first (Steinheil)', [L([R1, R2, R3], [2.5, 7], ['N-F2', 'N-BK7'])], 20, [0, 2], VIS, { want: { achromat: true } }); }
{ const [a, b] = achr(200, 94.93, 44.49, 1.43875, 1.61336), R1 = 110, R2 = 1 / (1 / R1 - a), R3 = 1 / (1 / R2 - b);
  add('doublet', 'D4', 'Apochromat, S-FPL53 and N-KZFS4', [L([R1, R2, R3], [8, 3], ['S-FPL53', 'N-KZFS4'])], 25, [0, 1], [435.83, 486.13, 587.56, 656.27], { want: { achromat: true } }); }
add('doublet', 'D5', 'Cemented triplet', [L([60, -40, 40, -60], [2, 9, 2], ['N-SF5', 'N-BK7', 'N-SF5'])], 12, [0, 4], VIS);
{ const [a, b] = achr(-100, 64.17, 32.25, N, 1.6727), R1 = -60, R2 = 1 / (1 / R1 - a), R3 = 1 / (1 / R2 - b);
  add('doublet', 'D6', 'Negative achromat', [L([R1, R2, R3], [2, 4], ['N-BK7', 'N-SF5'])], 12, [0, 3], VIS, { image: 50, want: { achromat: true } }); }

/* ---------- camera lenses ---------- */
add('camera', 'C1', 'Landscape lens, stop in front', [S(), 12, L([-60, -28], 3, 'N-BK7')], 8, [0, 10, 20], VIS);
add('camera', 'C2', 'Symmetric pair (periscopic)', [L([18, 21.5], 2, 'N-BK7'), 7, S(), 7, L([-21.5, -18], 2, 'N-BK7')], 5, [0, 15, 25], VIS, { want: { symmetric: true } });
add('camera', 'C3', 'Cooke triplet', [L([22.01359, -435.76044], 3.25896, 'SK16'), 6.00755, L([-22.21328, 20.29192], 0.99997, 'F2'), 2.5, S(), 2.25041, L([79.6836, -18.39533], 2.95208, 'SK16')], 10, [0, 14, 20], [480, 550, 650], { want: { efl: 50, tol: 5e-3 } });
add('camera', 'C4', 'Tessar f/4.5 (Laikin p. 63)', scale([L([1.3329, -9.9754], 0.2791, 'N-SK15'), 0.2054, L([-2.0917, 1.2123], 0.09, 'F2'), 0.0709, S(), 0.1534, L([-7.5205, 1.301, -1.5218], [0.09, 0.3389], ['K10', 'N-SK15'])], 25.4), 22, [0, 10, 20.5], VIS, { want: { efl: 3.9978 * 25.4, tol: 1e-3 } });
add('camera', 'C5', 'Petzval f/1.4 (Laikin p. 75)', [L([33.6931, -68.37426], 10.16, 'N-LAK12'), 1.524, L([-50.87112, 138.42746], 4.064, 'SF4'), 2.54, S(), 22.85746, L([29.77896, -62.48908], 7.62, 'N-LAK12'), 5.64134, L([-21.8821, 76.29906], 2.032, 'LF5')], 36, [0, 3.5, 7], VIS, { want: { efl: 50.5845, tol: 1e-3 } });
add('camera', 'C6', 'Double Gauss f/5', [L([56.20238, 152.2858], 8.75, 'N-SSK2'), 0.5, L([37.68262, null, 24.2313], [12.5, 3.8], ['N-SK2', 'F5']), 16.369445, S(), 13.747957, L([-28.37731, null, -37.92546], [3.8, 11], ['F5', 'N-SK16']), 0.5, L([177.41176, -79.41143], 7, 'N-SK16')], 20, [0, 10, 14], VIS, { want: { efl: 100.0037, tol: 1e-3 } });
add('camera', 'C7', 'Telephoto f/5.6 (Laikin p. 91)', [L([21.81606, -68.33108, 77.00772], [6.07314, 2.286], ['N-BK7', 'N-BASF2']), 1.22174, S(), 26.28138, L([-14.5161, -18.85442, -29.03982], [2.286, 2.5527], ['N-ZK7', 'N-LAF33']), 0.39624, L([-432.78552, -70.3453], 2.01422, 'SF1')], 22.68, [0, 7, 10], VIS, { want: { efl: 127.0166, tol: 2e-3 } });
add('camera', 'C8', 'Reverse telephoto', scale([L([1.691111, 0.944145], 0.082597, 'N-SK10'), 0.8, L([4.321004, 1.781176], 0.080256, 'SK15'), 0.5, L([2.640503, -3.861773], 0.276382, 'BASF2'), 0.1, L([1.056277, -4.069333], 0.2, 'FK3'), 0.200138, S(), 0.06688, L([-2.612466, 0.991174], 0.064372, 'SF15'), 0.3, L([9.03046, -1.356807], 0.187431, 'N-LAK12')], 10), 3, [0, 21, 30], VIS, { want: { efl: 20.052, tol: 2e-3 } });
add('camera', 'C9', 'Fisheye, 170 degrees (Laikin p. 114)', scale([L([6.0515, 1.2087], 0.1796, 'N-BK7', { D: 108, semi: [54, 30.4] }), 0.9182, L([-9.4697, 1.0053], 0.1939, 'N-SK5'), 0.6402, L([1.6634, -1.6712, 1.1206], [0.4518, 0.1825], ['SF1', 'N-LAK9']), 2.5272, L([1.3895, 0.5522, -0.8844], [0.25, 0.6047], ['N-LAK9', 'N-PSK3']), 0.0196, L([-0.8804, -2.1545], 0.08, 'SF1'), 0.12, S(), 0.12, L([1.0354, -0.8443], 0.483, 'N-PSK3'), 0.0546, L([-0.7386, -1.5285], 0.1076, 'SF1')], 25.4), 0.2051 * 25.4 / 1.8, [0, 60, 85], VIS, { want: { efl: 0.2051 * 25.4, tol: 2e-3 } });
{ // a zoom: +100, -30, +60 mm thin-ish lenses, the middle one and the last moved between three positions
  const zoom = (a, b) => [L([103, -103], 3, 'N-BK7'), a, L([-31.5, 31.5], 1.5, 'N-BK7'), b, S(), 1, L([62, -62], 3, 'N-BK7')];
  add('camera', 'C10', 'Zoom, three positions', zoom(10, 40), 8, [0, 3], VIS, { zoom: [[10, 40], [25, 25], [38, 12]] }); }

/* ---------- relays, laser and close-up ---------- */
const AC = (r1, r2, r3) => L([r1, r2, r3], [6, 2.5], ['N-BK7', 'N-SF5']);
add('relay', 'R1', '1:1 relay, two doublets either side of a stop', [AC(140, -45, -160), 8, S(), 8, { ...L([160, 45, -140], [2.5, 6], ['N-SF5', 'N-BK7']) }], 14, [0, 6], VIS, { object: 200 });
add('relay', 'R2', '4f relay, 100 and 200 mm', [L([51.68, null], 4, 'N-BK7'), 98, S(), 198, L([null, -103.36], 4, 'N-BK7')], 10, [0, 3], d, { object: 97 });
add('relay', 'R3', 'Microscope objective, 20x', [L([-5.97408, -4.99872, -8.25754], [2.39014, 1.04902], ['N-SK16', 'SF4']), 0.254, L([14.82598, -23.87854], 2.8321, 'N-SK16'), 0.254, S(), 5.67944, L([5.27558, -4.28244, 10.43432], [5.08, 0.635], ['N-SK16', 'SF4'])], 7, [0, 0.7, 1], VIS);
add('relay', 'R4', 'Telecentric at the image', [S(), 97.5, L([null, -51.68], 4, 'N-BK7')], 8, [0, 3], d, { want: { telecentric: 0.02 } });
add('relay', 'R5', 'Macro lens at 1:2', [L([22.01359, -435.76044], 3.25896, 'SK16'), 6.00755, L([-22.21328, 20.29192], 0.99997, 'F2'), 2.5, S(), 2.25041, L([79.6836, -18.39533], 2.95208, 'SK16')], 6, [0, 8], [480, 550, 650], { object: 138 });
add('relay', 'R6', 'Galilean expander, 3x', [L([-25.84, null], 2, 'N-BK7'), 97.6, L([null, -77.52], 5, 'N-BK7')], 6, [0, 0.5], [632.8], { afocal: 3 });
add('relay', 'R7', 'Keplerian expander, 3x', [L([null, -25.84], 3, 'N-BK7'), 198, L([77.52, null], 5, 'N-BK7')], 6, [0, 0.5], [632.8], { afocal: 3 });
add('relay', 'R8', 'F-theta scan lens, stop in front', [S(), 25, L([-32, 260], 3, 'N-SF11'), 5, L([-140, -52], 8, 'N-SF11'), 1, L([420, -120], 9, 'N-SF11')], 6, [0, 10, 20], [1064]);
{ const n = 1.5066; // N-BK7 near 1064: the hyperbola's conic is -n^2 at the glass's own index, put in by the pass
  add('relay', 'R9', 'High-aperture collimator, flat then hyperbola', [L([null, -20 * (n - 1)], 10, 'N-BK7', { k: [0, 'hyper'] })], 20, [0], [1064], { want: { perfect: true } }); }
add('relay', 'R10', 'Fibre coupling pair', [L([null, -5.6], 3, 'N-SF11'), 10, S(), 10, L([5.6, null], 3, 'N-SF11')], 1.6, [0, 0.05], [1550], { object: 7 });

/* ---------- lens telescopes ---------- */
add('telescope', 'T1', 'Keplerian, 500 and 25 mm', [L([307.4, -221.5, -900], [8, 4], ['N-BK7', 'F2']), 517, L([25.84, null], 3, 'N-BK7')], 40, [0, 0.3], VIS, { afocal: null });
add('telescope', 'T2', 'Galilean, 200 and -25 mm', [L([103.36, null], 6, 'N-BK7'), 171, L([-25.84, 25.84], 2, 'N-BK7')], 25, [0, 0.3], d, { afocal: null });
add('telescope', 'T3', 'Terrestrial, with an erecting relay', [L([154, -100, -500], [7, 3], ['N-BK7', 'F2']), 315, L([51.68, null], 4, 'N-BK7'), 45, S(), 45, L([null, -51.68], 4, 'N-BK7'), 122, L([25.84, null], 3, 'N-BK7')], 20, [0, 0.2], d, { afocal: null });
add('telescope', 'T4', 'Plossl eyepiece', [S(), 16, L([-60, 18, -20], [1.5, 6], ['N-SF5', 'N-BK7']), 0.5, L([20, -18, 60], [6, 1.5], ['N-BK7', 'N-SF5'])], 4, [0, 10, 20], VIS);

/* ---------- mirror systems ---------- (f the primary's focal length, m the secondary's magnification) */
add('mirror', 'M1', 'Sphere', [M(-1000)], 100, [0, 0.5], [550], { want: { efl: 500, SI: 2 * 50 ** 4 / 1000 ** 3 } });
add('mirror', 'M2', 'Paraboloid', [M(-1000, { k: -1 })], 100, [0, 0.5], [550], { want: { efl: 500, perfect: true, coma: true } });
add('mirror', 'M3', 'Newtonian 150 mm f/8', [M(-2400, { k: -1 }), 1030, M(null, { fold: 45, D: 60 })], 150, [0, 0.25], [550], { want: { efl: 1200, perfect: true } });
const two = (F1, dd, q, kind) => { // primary F1, separation dd, the final focus q past the secondary
  const p = F1 - dd, m = q / p, R2 = 2 * p * q / (q - p), b = (q - dd) / F1, kk = p / F1, c = ((m + 1) / (m - 1)) ** 2;
  const K = kind === 'rc' ? [-1 - 2 * (1 + b) / (m * m * (m - b)), -c - 2 * m * (m + 1) / ((m - b) * (m - 1) ** 3)] : kind === 'dk' ? [-1 + kk * (m - 1) * (m + 1) ** 2 / m ** 3, 0] : [-1, -c];
  return { parts: [M(-2 * F1, { k: K[0], hole: 0.24 }), dd, M(R2, { k: K[1] })], efl: F1 * m }; };
{ const a = two(600, 440, 640), b = two(600, 440, 640, 'rc'), c = two(600, 440, 640, 'dk');
  add('mirror', 'M4', 'Classical Cassegrain', a.parts, 200, [0, 0.2], [550], { want: { efl: a.efl, perfect: true } });
  add('mirror', 'M5', 'Ritchey-Chretien', b.parts, 200, [0, 0.2], [550], { want: { efl: b.efl, noSI: true, noSII: true } });
  add('mirror', 'M6', 'Dall-Kirkham', c.parts, 200, [0, 0.1], [550], { want: { efl: c.efl, noSI: true } }); }
{ const F1 = 500, dd = 620, p = dd - F1, q = 720, m = q / p;
  add('mirror', 'M7', 'Gregorian', [M(-2 * F1, { k: -1, hole: 0.3 }), dd, M(-2 * p * q / (p + q), { k: -(((m - 1) / (m + 1)) ** 2) })], 120, [0, 0.1], [550], { want: { efl: -F1 * m, perfect: true } }); }
{ const f = 20, s5 = Math.sqrt(5);
  add('mirror', 'M8', 'Schwarzschild objective', [M((s5 - 1) * f, { D: 16 }), 2 * f, M(-(s5 + 1) * f, { hole: 0.2, D: 76 })], 14, [0, 0.3], [550], { want: { efl: f, noSI: true, noSII: true, noSIII: true } }); }
add('mirror', 'M9', 'Off-axis paraboloid', [M(-200, { k: -1, offset: 60, D: 25.4 })], 20, [0], [632.8], { offaxis: true, want: { perfect: true } });
{ const F1 = 1000, dd = 600, R2 = 2 * (F1 - dd);
  add('mirror', 'M10', 'Three mirrors (Paul)', [M(-2 * F1, { k: -1, hole: 0.4 }), dd, M(R2), R2, M(-R2)], 250, [0, 0.5], [550], { want: { efl: F1, noSI: true, noSII: true, noSIII: true } }); }

/* ---------- mirrors with lenses ---------- */
{ const R = 400, n = 1.45991; // fused silica at 550 nm
  add('catadioptric', 'K1', 'Schmidt camera', [S(), 0.5, L([null, null], 5, 'Fused silica', { A: [[], [1 / (4 * (n - 1) * R ** 3)]] }), R - 5, M(-R)], 100, [0, 2], [550], { want: { efl: R / 2, tol: 5e-3, noSI: 0.05 } }); }
{ const F1 = 400, dd = 300, q = 420, p = F1 - dd, R1 = 2 * F1, R2 = 2 * p * q / (q - p), m = q / p, kk = p / F1, n = 1.5185;
  const net = 1 - kk * ((m - 1) / m) ** 3 * ((m + 1) / (m - 1)) ** 2;          // the primary's spherical aberration less the secondary's
  add('catadioptric', 'K2', 'Schmidt-Cassegrain', [S(), 0.5, L([null, null], 5, 'N-BK7', { A: [[], [net / (4 * (n - 1) * R1 ** 3)]] }), 320, M(-R1, { hole: 0.3 }), dd, M(R2)], 200, [0, 0.2], [550], { want: { efl: F1 * m, tol: 5e-3, noSI: 0.05 } }); }
{ const t = 12, R1 = -150, R2 = R1 - t * (1 - 1 / (N * N));
  add('catadioptric', 'K3', 'Maksutov camera', [S(), 2, L([R1, R2], t, 'N-BK7'), 260, M(-640)], 80, [0, 1], VIS); }
add('catadioptric', 'K4', 'Mangin mirror', [L([-200, -300], 6, 'N-BK7', { mangin: true })], 40, [0, 1], VIS);
add('catadioptric', 'K5', 'Newtonian with a two-lens corrector', [M(-2400, { k: -1 }), 950, M(null, { fold: 45, D: 75 }), 150, L([-90, -120], 3, 'N-BK7', { D: 40 }), 4, L([90, 100], 4, 'N-SF5', { D: 40 })], 200, [0, 0.4], [550]);

/* ---------- special ---------- */
add('special', 'X1', 'Crossed cylinders', [L([51.68, null], 4, 'N-BK7', { cyl: 'plane' }), 30, L([36, null], 4, 'N-BK7', { cyl: 'up' })], 8, [0], d, { image: 64.6 });
add('special', 'X2', 'Freeform (astigmatic) plate and lens', [S(), 2, L([null, null], 3, 'N-BK7', { F: [{ 20: 2e-4, '02': -2e-4, 30: 1e-6 }, {}] }), 5, L([51.68, null], 4, 'N-BK7')], 10, [0, 2], d);
add('special', 'X3', 'Hybrid diffractive achromat', [L([25.84, null], 4, 'N-BK7', { ph: [[], [-5.2 * Math.PI]] })], 10, [0, 1], VIS);
add('special', 'X4', 'Graded-index rod', [L([null, null], 3, { glass: 'custom', n: 1.608, grad: [-0.08] }, { graded: true, D: 1.8 })], 0.8, [0, 2], d, { want: { grin: [1.608, -0.08, 3] } });
add('special', 'X5', 'Germanium infrared lens', [L([120, 178], 5, 'Germanium')], 40, [0, 4], [8000, 10600, 12000]);
add('special', 'X6', 'Fused silica in the ultraviolet', [L([46, -46], 5, 'Fused silica')], 12, [0, 2], [248, 266, 355]);
add('special', 'X7', 'Lens folded by a flat mirror', [S(), 2, L([51.5, -51.5], 3.6, 'N-BK7'), 20, M(null, { fold: 45, D: 30 })], 10, [0, 3], VIS, { want: { efl: thick(51.5, -51.5, 3.6, N) } });
