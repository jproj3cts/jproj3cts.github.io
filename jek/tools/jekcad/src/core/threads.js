/* ==========================================================================
   Screw threads: ISO metric, coarse pitch (ISO 261 and 262) with three fine ones in common use. Each size: its major
   diameter, its pitch, the drill for a tapped hole (major less one pitch, as tap makers give it), and the clearance
   hole for a screw of that size, close and normal fit (ISO 273). Threads in JEKcad are cosmetic, as most CAD's are:
   the hole is drilled at the tap size and the thread is noted on its wall, shown on drawings and in the measure
   readout, and not modelled as a helix.
   ========================================================================== */
const METRIC = [
  ['M1.6', 1.6, 0.35, 1.25, 1.7, 1.8], ['M2', 2, 0.4, 1.6, 2.2, 2.4], ['M2.5', 2.5, 0.45, 2.05, 2.7, 2.9], ['M3', 3, 0.5, 2.5, 3.2, 3.4],
  ['M4', 4, 0.7, 3.3, 4.3, 4.5], ['M5', 5, 0.8, 4.2, 5.3, 5.5], ['M6', 6, 1, 5, 6.4, 6.6], ['M8', 8, 1.25, 6.8, 8.4, 9],
  ['M8x1', 8, 1, 7, 8.4, 9], ['M10', 10, 1.5, 8.5, 10.5, 11], ['M10x1.25', 10, 1.25, 8.75, 10.5, 11], ['M12', 12, 1.75, 10.2, 13, 13.5],
  ['M12x1.5', 12, 1.5, 10.5, 13, 13.5], ['M14', 14, 2, 12, 15, 15.5], ['M16', 16, 2, 14, 17, 17.5], ['M20', 20, 2.5, 17.5, 21, 22], ['M24', 24, 3, 21, 25, 26],
].map(([size, major, pitch, tap, close, normal]) => ({ size, major, pitch, tap, close, normal, family: 'metric' }));
/* inch screws (ASME B1.1): the sizes optics use, 4-40 and 8-32 most (8-32 is the post and table thread in inch
   labs, ¼-20 the breadboard's, ¼-80 the fine adjuster's). The tap drill is the number or letter drill for 75 %
   thread; close and normal are ASME B18.2.8's close and free fits. All in millimetres. */
const IN = 25.4;
const UN = [
  ['2-56', 'UNC', 0.086, 56, 1.778, 2.261, 2.578], ['4-40', 'UNC', 0.112, 40, 2.261, 2.946, 3.264], ['6-32', 'UNC', 0.138, 32, 2.705, 3.658, 4.305],
  ['8-32', 'UNC', 0.164, 32, 3.454, 4.305, 4.978], ['10-32', 'UNF', 0.19, 32, 4.039, 4.978, 5.613], ['1/4-20', 'UNC', 0.25, 20, 5.105, 6.528, 6.756],
  ['1/4-80', 'UNS', 0.25, 80, 5.9, 6.528, 6.756],
].map(([size, series, majorIn, tpi, tap, close, normal]) => ({ size, label: size.replace('1/4', '¼') + ' ' + series, major: +(majorIn * IN).toFixed(4), pitch: +(IN / tpi).toFixed(4), tap, close, normal, family: 'inch' }));
/* the threads optics is held by: the SM series (Thorlabs' lens tubes and retaining rings, 40 threads an inch), SM30
   (M30.5 × 0.5), C-mount (cameras, 1-32 UN) and RMS (microscope objectives, 0.8-36). A retaining ring screws into
   one. The bore for an internal one is at its minor diameter (ISO 68: major less 1.0825 pitches), which the optic
   passes through; there is no clearance hole for these. */
const OPTICS = [
  ['SM05', 'SM05 (0.535-40)', 0.535 * IN, IN / 40], ['SM1', 'SM1 (1.035-40)', 1.035 * IN, IN / 40], ['SM2', 'SM2 (2.035-40)', 2.035 * IN, IN / 40],
  ['SM30', 'SM30 (M30.5 × 0.5)', 30.5, 0.5], ['C-mount', 'C-mount (1-32)', IN, IN / 32], ['RMS', 'RMS (0.8-36)', 0.8 * IN, IN / 36],
].map(([size, label, major, pitch]) => ({ size, label, major: +major.toFixed(4), pitch: +pitch.toFixed(4), tap: +(major - 1.0825 * pitch).toFixed(3), close: null, normal: null, family: 'optics' }));
export const THREADS = [...METRIC, ...UN, ...OPTICS];
/* optics' usual diameters, by name (any other is typed) */
export const OPTIC_SIZES = { '0.5in': 12.7, '1in': 25.4, '2in': 50.8, '12.5mm': 12.5, '25mm': 25, '50mm': 50 };
/* cage systems' rod spacings (the square's side), by name */
export const CAGE_SIZES = { '16mm': 16, '30mm': 30, '60mm': 60 };
/* the screws among them (what a clearance hole, a counterbore or a set screw is for) */
export const SCREWS = THREADS.filter(t => t.family !== 'optics');
export const threadOf = size => THREADS.find(t => t.size === size) || null;
/* how a thread is written on a drawing: M6×1, and its depth when it does not go right through */
export const threadLabel = (t, depth) => (t ? t.label || t.size.replace(/x[\d.]+$/, '') + '×' + t.pitch : '') + (depth ? ' ▾' + String(+(+depth).toFixed(2)) : '');
/* the minor diameter of an external thread (ISO 68: major less 1.22687 pitches) */
export const extMinor = t => t.major - 1.22687 * t.pitch;
