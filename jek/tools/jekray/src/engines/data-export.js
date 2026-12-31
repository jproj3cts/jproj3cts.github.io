import { project, typeLabel } from '../state/project.js';
import { LIGHT_NAMES, benchNms, getEl, lightMode, serialize } from '../state/elements.js';
import { beamAt, m2Env } from '../core/beams-hom.js';
import { mirrorFocus } from '../core/assembly.js';
import { lastTrace, traceScene } from './trace.js';
import { shownNet, shownReading } from './elec.js';
import { notRead } from './fibre-face.js';
import { tipReading } from './steady.js';
import { studyNow } from '../core/study.js';
import { isNetPd } from './detector.js';
import { specReading } from './spectrometer.js';
import { ccdWhole, wfsRead } from './ccd.js';
import { linkBudget, rfSweep } from './rf-sweep.js';
import { antennaNow } from './antenna-field.js';
import { diffraction, pctOfSources, strehlOf, viaCavity } from './pd-cavity.js';
import { popScreenPrep } from './diffraction.js';
import { screenReadFrom, screenStats, widthName } from './screen-stats.js';
import { scatterCached } from './scatter.js';
import { deg } from '../core/maths.js';

/* ==========================================================================
   The bench's numbers as data: tables and arrays for File › Export › Data (io/data-export.js), a script's
   J.data(), and Node (headless.mjs). Each kind gives { items, parts }: the items (core/datafiles.js's tables,
   arrays and values, each column with its unit, as the panels give it) and the ids of the parts they come
   from, whose settings go with the file. The plots are the page's own (io/data-export.js reads them from the
   panels); everything else is here, from the trace and the engines, so it is the same in the page, the
   script worker and Node.
   ========================================================================== */

/* The kinds, as File › Export › Data lists them */
export const DATA_KINDS = [['readouts', 'Readouts'], ['plots', 'Plots'], ['screens', 'Screen data'], ['beams', 'Beams'], ['sweeps', 'Sweep results'], ['bench', 'The bench']];

/* What the bench's studies found, kept for the export as they are run (ui/tours.js): the sensitivity table,
   the Monte Carlo's trials and the optimiser's search, each with what it measured. Plain data: names, not parts */
export const STUDIES = { sensitivity: null, tolerance: null, worst: null, optimiser: null, scan: null };
/* the bench they are of: another project on the page (loadProject, New bench) is another number, and they go; Undo back
   over that brings the number back with the bench (ui/tabs.js snapshot), and the studies of the one left go too */
let studyBench = 0, studyBenches = 0;
export const studiesOf = () => studyBench;
export function studiesFor(n) { if (n === studyBench) return; studyBench = n; for (const k of Object.keys(STUDIES)) STUDIES[k] = null; }
export const studiesNew = () => studiesFor(++studyBenches);
export function keepStudy(kind, v) { STUDIES[kind] = v ? Object.assign({ when: new Date().toISOString(), bench: project.name }, v) : null; }

const tabName = el => { const b = (project.benches || []).find(x => x.id === el.bench); return b ? b.name : ''; };
const fin = v => (typeof v === 'number' && isFinite(v) ? v : v === Infinity || v === -Infinity ? v : NaN);
/* a part's settings for a file's context: as saved, less an imported mesh's triangles */
export function partSettings(el) {
  const s = JSON.parse(JSON.stringify(el));
  if (s.mesh && typeof s.mesh.data === 'string') s.mesh = Object.assign({}, s.mesh, { data: '(' + s.mesh.data.length + ' characters of triangles, left out)' });
  return s;
}
const col = (name, unit, values, type) => ({ name, unit: unit || '', values, ...(type ? { type } : {}) });
const isRf = () => benchNms().some(nm => nm > 1e5);
const isAntenna = el => (el.type === 'lens' && (el.mmw || el.grin) && isRf()) || (el.type === 'mirror' && isRf() && (F => !!F && !F.h)(mirrorFocus(el)));
const readoutParts = () => project.elements.filter(el => el.type === 'screen' || el.type === 'detector' || el.type === 'spectrometer' || el.type === 'ccd' || el.type === 'particle' || (el.type === 'fibre' && !notRead(el)) || isNetPd(el) || isAntenna(el));

/* ---------- Readouts: every screen, detector (fibre and on-chip photodiodes with them), spectrometer and antenna on the bench, as one long table ---------- */
export function readoutsData() {
  traceScene();
  const part = [], type = [], tab = [], reading = [], value = [], unit = [], text = [], read = [], ids = new Set();
  // what the rows being added are read from: the bench's light model, or what else gives them
  const LM = LIGHT_NAMES[lightMode()], cap = s => s[0].toUpperCase() + s.slice(1);
  let from = LM;
  const add = (el, what, v, u, t) => {
    if (v === null || v === undefined) return;
    ids.add(el.id); part.push(el.name); type.push(typeLabel(el)); tab.push(tabName(el)); reading.push(what);
    if (typeof v === 'boolean') { value.push(v ? 1 : 0); text.push(t || (v ? 'yes' : 'no')); }
    else if (typeof v === 'string') { value.push(NaN); text.push(v); }
    else { value.push(fin(v)); text.push(t || ''); }
    unit.push(u || ''); read.push(from);
  };
  for (const el of readoutParts()) {
    from = LM;
    if (el.type === 'screen') {
      const st = screenStats(el);
      from = cap(screenReadFrom(st).join(' and '));
      if (!st || st.empty) { add(el, el.absorb ? 'Rays hitting' : 'Crossings recorded', 0, ''); }
      else {
        if (st.beams) add(el, el.absorb ? 'Beams arriving' : 'Beams crossing', st.beams, '');
        if (!st.beams || st.rays) add(el, el.absorb ? 'Rays hitting' : 'Crossings recorded', st.beams ? st.rays : st.count, '');
        add(el, el.absorb ? 'Power received' : 'Power, all crossings', st.powerPct, '%', 'of what its sources emit');
        add(el, 'Centroid', st.centroid, 'mm'); add(el, 'RMS spot', st.rms, 'mm'); add(el, widthName(st), st.full, 'mm');
        add(el, 'Mean optical path', st.oplMean, 'mm'); add(el, 'Wavelength of the path figures', st.nm, 'nm');
        add(el, 'Wavefront, peak to valley', st.wfPV, 'mm', 'optical path'); add(el, 'Wavefront, RMS', st.wfRMS, 'mm', 'optical path');
        add(el, 'Round trip', st.roundTrip, 'mm', 'optical path'); add(el, 'Fringe visibility', st.visibility, ''); add(el, 'Interference', st.interference, '', 'coherent over incoherent power');
        const K = st.stokes;
        if (K && K.S0 > 0) { add(el, 'Stokes S1/S0', K.S1 / K.S0, ''); add(el, 'Stokes S2/S0', K.S2 / K.S0, ''); add(el, 'Stokes S3/S0', K.S3 / K.S0, '', 'positive right-handed'); }
        for (const q of st.perNm || []) if (st.mixed) { add(el, 'RMS spot at ' + q.nm + ' nm', q.rms, 'mm'); add(el, 'Centroid at ' + q.nm + ' nm', q.centroid, 'mm'); }
      }
      const B = st && st.beam;
      if (B) {
        from = LIGHT_NAMES.gauss;
        add(el, 'Beam radius (1/e²)', B.w, 'mm'); add(el, 'Wavefront radius of curvature', B.R, 'mm'); add(el, 'Waist radius', B.w0, 'mm');
        add(el, 'Waist ahead of the screen', B.waistDist, 'mm', 'negative: behind it'); add(el, 'Rayleigh range', B.zR, 'mm');
      }
      const D = diffraction(el);
      if (D) {
        from = LIGHT_NAMES.field;
        add(el, 'Strehl ratio', D.strehlLeft ? strehlOf(el) : D.strehl, ''); add(el, 'Peak irradiance', D.peak, 'relative'); add(el, 'FWHM', D.fwhm, 'mm');
        add(el, 'FWHM along the screen', D.fwhmX, 'mm'); add(el, 'FWHM out of the plane', D.fwhmY, 'mm');
        add(el, 'Radius holding 50% of the energy', D.ee50, 'mm'); add(el, 'Radius holding 80% of the energy', D.ee80, 'mm');
        add(el, 'MTF falls to 50% at', D.mtf50, 'lp/mm'); add(el, 'Airy radius', D.airy, 'mm'); add(el, 'NA', D.NA, '');
        add(el, 'Field power arriving', D.power, 'relative'); add(el, 'Degree of polarisation', D.dop, '');
      }
      // its particle's scattering, where its Scattering tab has worked it out (not run here: a dipole array can take minutes)
      const S = scatterCached(el);
      if (S && !S.error) {
        from = 'Scattering model';
        add(el, 'Scattering model', ({ mie: 'Lorenz–Mie', dda: 'dipole array', rayleigh: 'Rayleigh' })[S.model]);
        add(el, 'Scattering cross-section', S.Csca, 'm²'); add(el, 'Extinction cross-section', S.Cext, 'm²'); add(el, 'Absorption cross-section', S.Cabs, 'm²');
        add(el, 'Scattering efficiency', S.Qsca, ''); add(el, 'Extinction efficiency', S.Qext, ''); add(el, 'Asymmetry g', S.g, '');
        add(el, 'Power scattered', S.Psca, 'W'); add(el, 'Power absorbed', S.Pabs, 'W'); add(el, 'Irradiance at the particle', S.I0, 'W/m²');
        add(el, 'Scattered forward', S.fwd, '', 'share of the scattered power'); add(el, 'Scattered back', S.back, '', 'share of the scattered power');
        add(el, 'Scattered light collected', S.collect.frac, '', 'share into NA ' + S.collect.na); add(el, 'Scattered power collected', S.collect.P, 'W');
        if (S.dda) { add(el, 'Dipoles', S.dda.N, ''); add(el, 'Dipole spacing', S.dda.d, 'nm'); add(el, '|m|kd', S.dda.mkd, ''); }
      }
    } else if (el.type === 'particle') {
      // a Particle part: its scattering where it has been worked out, and where its scattered light goes on the bench
      const S = scatterCached(el), R = lastTrace.scat && lastTrace.scat.parts[el.id];
      from = 'Scattering model';
      if (S && !S.error) {
        add(el, 'Scattering model', ({ mie: 'Lorenz–Mie', dda: 'dipole array', rayleigh: 'Rayleigh' })[S.model]);
        add(el, 'Scattering cross-section', S.Csca, 'm²'); add(el, 'Extinction cross-section', S.Cext, 'm²'); add(el, 'Absorption cross-section', S.Cabs, 'm²');
        add(el, 'Power scattered', S.Psca, 'W'); add(el, 'Power absorbed', S.Pabs, 'W'); add(el, 'Irradiance at the particle', S.I0, 'W/m²');
        add(el, 'Scattered forward', S.fwd, '', 'share of the scattered power'); add(el, 'Scattered back', S.back, '', 'share of the scattered power');
      }
      if (R && R.state === 'ok') {
        for (const r of R.rows) { add(el, 'Scattered light caught by ' + r.name, r.share, '', 'share of the scattered power'); add(el, 'Scattered power caught by ' + r.name, r.P, 'W'); }
        add(el, 'Scattered light not collected', R.lostShare, '', 'share of the scattered power'); add(el, 'Scattered power not collected', R.lost, 'W');
      }
    } else if (el.type === 'detector') {
      const r = studyNow(() => shownReading(el));      // (its light worked out here where the page still waits for it)
      if (el.mmw) {
        add(el, 'Power into its mode', r.mw, 'mW'); if (r.rf) add(el, 'Coupling into its mode', r.rf.eff, '');
        add(el, r.mixer ? 'IF tone, peak' : 'Video output', r.V, 'V'); if (r.mixer) add(el, 'IF power', r.ifMw, 'mW');
        add(el, 'Noise, rms', r.noiseV, 'V'); add(el, 'Smallest detectable signal', r.mds, 'mW'); add(el, 'Signal to noise', r.snr, 'dB');
        if (r.mixer) add(el, 'System noise temperature', r.tsys, 'K');
        if (!r.mixer) add(el, 'Saturated', !!r.sat);
        const L = linkBudget(el);
        if (L) add(el, 'Link budget, horn to receiver', L.total, 'dB');
      } else {
        add(el, r.pair ? 'Power, + less \u2212' : 'Power', r.mw, 'mW');
        if (r.pair) { add(el, 'Power on +', r.pair[0].mw, 'mW'); add(el, 'Power on \u2212', r.pair[1].mw, 'mW'); }
        // (a QPD: its three outputs, each in volts and in the light it adds, and the noise on each)
        if (r.qpd) { for (const [ch, name] of [['x', 'X'], ['y', 'Y'], ['sum', 'Sum']]) { add(el, name, r.qpd[ch].V, 'V'); add(el, name + ' light', r.qpd[ch].mw, 'mW'); add(el, name + ' saturated', !!r.qpd[ch].sat); } add(el, 'Noise on each output, rms', r.qpd.noiseV, 'V'); }
        else { add(el, 'Photocurrent', r.mA, 'mA'); add(el, 'Output', r.V, 'V'); add(el, 'Saturated', !!r.sat); add(el, 'Noise, rms', r.noiseV, 'V'); add(el, 'Signal to noise', r.snr, 'dB'); }
        add(el, 'From the cavity’s field', !!viaCavity(el));
        if (r.scat) { add(el, 'Scattered light on it', r.scat.mw - r.scat.cross, 'mW', 'a particle’s'); add(el, 'Its interference with the beam', r.scat.cross, 'mW'); }
      }
    } else if (el.type === 'fibre') {
      const r = studyNow(() => tipReading(el));
      add(el, 'Arriving', r ? r.inMw : 0, 'mW');
      if (r) { add(el, 'Coupling efficiency', 100 * r.eff, '%'); add(el, 'Into the fibre', r.mw, 'mW'); }
    } else if (isNetPd(el)) {
      const r = studyNow(() => shownNet(el));
      from = 'Fibre network';
      add(el, 'Power', r.mw, 'mW'); add(el, 'Photocurrent', r.mA, 'mA'); add(el, 'Output', r.V, 'V'); if (r.V !== null) add(el, 'Saturated', r.sat);
      add(el, 'Noise, rms', r.noiseV, 'V'); add(el, 'Signal to noise', r.snr, 'dB');
    } else if (el.type === 'ccd') {
      const r = ccdWhole(el);
      add(el, 'Light on its pixels', r.mW, 'mW'); add(el, 'Signal in the brightest pixel', Math.min(r.S.well, r.peak), 'e⁻'); add(el, 'Signal to noise there', r.snr, '');
      add(el, 'Highest count', r.max, 'counts'); add(el, 'Mean count', r.mean, 'counts'); add(el, 'Pixels at the full well', r.full, ''); add(el, 'Pixels at the last count', r.top, '');
      add(el, 'Gain', r.gain, 'e⁻/count');
      const W = el.arr && wfsRead(el, r), F = W && W.fit;
      if (F) {
        add(el, 'Lenslets lit', W.spots.length, ''); add(el, 'Wavefront tilt across', 1e3 * F.tiltU, 'mrad'); if (!F.line) add(el, 'Wavefront tilt up', 1e3 * F.tiltV, 'mrad'); add(el, 'Wavefront curvature', 1e3 * F.curv, '1/m', 'over 0 converging');
        if (!F.line) { add(el, 'Wavefront RMS', 1e6 * F.rms, 'nm', { none: 'nothing taken off', tilt: 'tilt taken off', focus: 'tilt and curve taken off' }[el.arr.off]); add(el, 'Wavefront peak to valley', 1e6 * F.pv, 'nm'); }
      }
    } else if (el.type === 'spectrometer') {
      const r = studyNow(() => specReading(el));
      add(el, 'Peak', r.peak, 'nm'); add(el, 'Peak width (FWHM)', r.fwhm, 'nm'); add(el, 'Resolution', r.R, 'nm');
      add(el, 'Power through the entrance', r.mw, 'mW'); add(el, 'Share of the light at its face', r.share, ''); add(el, 'Counts at the peak', r.counts, 'e⁻');
      add(el, 'Signal to noise at the peak', r.snr, ''); add(el, 'Saturated', !!r.sat);
    } else {
      const A = antennaNow(el, 'ant');
      if (!A) continue;
      from = LIGHT_NAMES.field;
      add(el, 'Gain, horn and lens', A.Gdbi, 'dBi'); add(el, 'Directivity', A.Ddbi, 'dBi'); add(el, 'Horn alone', A.hornDbi, 'dBi');
      add(el, 'Half-power beamwidth', A.hpbw, '°', 'in the bench plane'); if (!A.round) add(el, 'Half-power beamwidth across', A.hpbwY, '°');
      add(el, 'Highest sidelobe', A.sll, 'dB'); add(el, 'Beam direction', A.beam, '°', 'from the axis'); add(el, 'Feed direction', A.feed, '°', 'from the axis');
      if (A.eta) { add(el, 'Aperture efficiency', A.eta.ap, ''); add(el, 'Taper efficiency', A.eta.taper, ''); add(el, 'Phase efficiency', A.eta.phase, ''); add(el, 'Spillover efficiency', A.eta.spill, ''); add(el, 'Through the lens', A.eta.through, ''); }
      add(el, 'Far field from', A.farField, 'mm', '2D²/λ'); add(el, 'Focus', A.focus, 'mm');
    }
  }
  const item = { kind: 'table', name: 'readouts', about: 'every screen, detector, fibre tip, spectrometer and antenna on the bench: one row for each reading, as its panel gives it',
    cols: [col('part', '', part, 'str'), col('type', '', type, 'str'), col('tab', '', tab, 'str'), col('reading', '', reading, 'str'), col('value', '', value, 'num'), col('unit', '', unit, 'str'), col('note', '', text, 'str'), col('read from', '', read, 'str')] };
  return { items: part.length ? [item] : [], parts: ids };
}

/* ---------- Screen data: each screen's ray hits, and the diffracted field's map where there is one ---------- */
const screensOf = () => project.elements.filter(el => el.type === 'screen');
// is there anything to give for it as the light is worked out now? (its field map only asked after, not worked out)
const screenHasData = el => ((lastTrace.screens || {})[el.id] || []).some(t => !t.chief) || !!popScreenPrep(el) || (S => !!S && !S.error)(scatterCached(el));
/* why the bench's screens have none, in words; '' where one has, or there is no screen */
export function screensWhy() {
  const all = screensOf(), mode = lightMode();
  if (!all.length || all.some(screenHasData)) return '';
  return mode === 'gauss' ? 'none in ' + LIGHT_NAMES.gauss + ': Settings \u203a ' + LIGHT_NAMES.rays + ' gives each screen\u2019s ray hits, Settings \u203a ' + LIGHT_NAMES.field + ' its field map' : 'no light reaches a screen';
}
export function screensData() {
  traceScene();
  const items = [], ids = new Set();
  for (const el of screensOf()) {
    // the pattern of the light its particle scatters, where the Scattering tab has worked it out
    const S = scatterCached(el);
    if (S && !S.error) {
      ids.add(el.id);
      const ang = S.cutIn.I.map((_, i) => i * 360 / (S.cutIn.I.length - 1));
      items.push({ kind: 'table', name: el.name + ' scattering', about: 'the light ' + el.name + '’s particle scatters, per solid angle: in the bench plane by bench angle, and in the plane out of it by the angle from the beam’s direction towards up; each with the part polarised square to that plane',
        cols: [col('angle', '°', ang), col('in the bench plane', 'W/sr', S.cutIn.I), col('in the bench plane, polarised out of it', 'W/sr', S.cutIn.Is),
          col('out of the plane', 'W/sr', S.cutOut.I), col('out of the plane, polarised in the bench plane', 'W/sr', S.cutOut.Is)] });
    }
    const hits = ((lastTrace.screens || {})[el.id] || []).filter(t => !t.chief);
    if (hits.length) {
      ids.add(el.id);
      for (const s of new Set(hits.map(t => t.sid))) ids.add(s);
      const nameOf = new Map();
      const srcName = id => { if (!nameOf.has(id)) { const s = getEl(id); nameOf.set(id, s ? s.name : id); } return nameOf.get(id); };
      const C = f => hits.map(f);
      items.push({ kind: 'table', name: el.name + ' hits', about: 'each ray arriving on ' + el.name + ': where (across the screen from its centre, and up out of the bench plane), its direction, power, wavelength, optical path and polarisation (s out of the bench plane, p in it; amplitudes as the trace carries them, their squares the powers)',
        cols: [col('source', '', C(t => srcName(t.sid)), 'str'), col('ray', '', C(t => t.k), 'int'), col('path', '', C(t => t.path || ''), 'str'),
          col('across', 'mm', C(t => t.y)), col('up', 'mm', C(t => t.z || 0)),
          col('angle from the normal', '°', C(t => Math.asin(Math.max(-1, Math.min(1, t.dly || 0))) / deg)), col('slope up', '', C(t => t.dz || 0)),
          col('power', '% of its source', C(t => pctOfSources(t.w, [t.sid]))), col('ray weight', '', C(t => t.w)),
          col('wavelength', 'nm', C(t => t.nm)), col('optical path', 'mm', C(t => t.opl)), col('index', '', C(t => t.n)),
          col('s power', '', C(t => t.sr * t.sr + t.si * t.si)), col('p power', '', C(t => t.pr * t.pr + t.pi * t.pi)),
          col('Es real', '', C(t => t.sr)), col('Es imaginary', '', C(t => t.si)), col('Ep real', '', C(t => t.pr)), col('Ep imaginary', '', C(t => t.pi))] });
    }
    const D = diffraction(el), M = D && D.map;
    if (M && M.n) {
      ids.add(el.id);
      const n = M.n, du = (M.u1 - M.u0) / n, dv = (M.v1 - M.v0) / n;
      items.push({ kind: 'array', name: el.name + ' field', unit: 'relative', dtype: 'f8', shape: [n, n], data: Float64Array.from(M.v),
        about: 'the diffracted field’s irradiance on ' + el.name + ' (relative), row j out of the bench plane at "' + el.name + ' field up", column i along the screen at "' + el.name + ' field along"' });
      items.push({ kind: 'array', name: el.name + ' field along', unit: 'mm', dtype: 'f8', shape: [n], data: Float64Array.from({ length: n }, (_, i) => M.u0 + (i + 0.5) * du), about: 'the field map’s columns: along the screen from its centre' });
      items.push({ kind: 'array', name: el.name + ' field up', unit: 'mm', dtype: 'f8', shape: [n], data: Float64Array.from({ length: n }, (_, j) => M.v0 + (j + 0.5) * dv), about: 'the field map’s rows: out of the bench plane' });
    }
  }
  // each sensor's exposure: its counts, a row of the array a row of pixels (the top row first)
  for (const el of project.elements.filter(e => e.type === 'ccd')) {
    const r = ccdWhole(el);
    ids.add(el.id);
    items.push({ kind: 'array', name: el.name + ' frame', unit: 'counts', dtype: 'f8', shape: [r.ny, r.nx], data: r.counts,
      about: 'one exposure of ' + el.name + ': counts, row j from the top down, column i along the sensor; pixel pitch ' + el.pitch + ' µm' + (el.bayer !== 'none' ? '; colour mosaic ' + el.bayer : '') });
    items.push({ kind: 'array', name: el.name + ' electrons', unit: 'e⁻', dtype: 'f8', shape: [r.ny, r.nx], data: r.e, about: 'the electrons each pixel of ' + el.name + ' held at the end of the exposure, before the read' });
  }
  return { items, parts: ids };
}

/* ---------- Beams: each Gaussian beam's segments, face to face: q, its size, waist and divergence at each end ---------- */
export function beamsData() {
  traceScene();
  const B = (lastTrace.beams || []), ids = new Set(), rows = [];
  B.forEach((b, i) => {
    if (b.fan || !isFinite(b.qr) || !isFinite(b.qi)) return;
    const src = getEl(b.src), M2 = src ? m2Env(src) : 1, L = b.len3 || b.len || 0;
    const a = beamAt(b.qr, b.qi, b.n, b.nm, M2), e = beamAt(b.qr + L, b.qi, b.n, b.nm, M2);
    if (!a) return;
    if (src) ids.add(src.id);
    const end = b.endEl ? getEl(b.endEl) : null;
    rows.push([i, b.parent, src ? src.name : b.src, (project.benches.find(x => x.id === b.bench) || {}).name || '', b.nm, b.n, b.x0, b.y0, b.z0 || 0,
      Math.atan2(b.dy, b.dx) / deg, b.uz || 0, L, end ? end.name : '', b.qr, b.qi, a.w, e ? e.w : NaN, a.R, a.w0, a.waistDist, a.zR,
      a.zR > 0 ? 1000 * a.w0 / a.zR : NaN, M2, b.w, b.lmw || 0]);
  });
  const H = [['beam', '', 'int'], ['parent', '', 'int'], ['source', '', 'str'], ['tab', '', 'str'], ['wavelength', 'nm'], ['index', ''], ['start x', 'mm'], ['start y', 'mm'], ['start z', 'mm'],
    ['direction', '°'], ['slope up', ''], ['length', 'mm'], ['ends at', '', 'str'], ['q real', 'mm'], ['q imaginary', 'mm'], ['radius at the start', 'mm'], ['radius at the end', 'mm'],
    ['wavefront radius at the start', 'mm'], ['waist radius', 'mm'], ['waist ahead of the start', 'mm'], ['Rayleigh range', 'mm'], ['divergence (half angle)', 'mrad'], ['M²', ''], ['share of its launch', ''], ['launch power', 'mW']];
  const item = { kind: 'table', name: 'beams', about: 'each Gaussian beam segment, from the face it starts at to the face it ends at (beam is its number, parent the one it came from, -1 for none): q = z + i zR at the start (z from the waist), the 1/e² radius at each end, and the waist, Rayleigh range and far-field half angle in the medium it is in (times M²)',
    cols: H.map(([n, u, t], j) => col(n, u, rows.map(r => r[j]), t)) };
  return { items: rows.length ? [item] : [], parts: ids };
}

/* ---------- Sweep results: the sweeps set, each RF receiver's frequency sweep, and the bench's studies ---------- */
export function sweepsData() {
  const items = [], ids = new Set();
  const sw = [];
  for (const el of project.elements) for (const [path, s] of Object.entries(el.sweeps || {})) { sw.push([el, path, s]); ids.add(el.id); }
  if (sw.length) items.push({ kind: 'table', name: 'sweeps', about: 'each parameter given a sweep: its range, the wave it follows, how fast, its phase, and its value now',
    cols: [col('part', '', sw.map(q => q[0].name), 'str'), col('parameter', '', sw.map(q => q[1]), 'str'), col('from', '', sw.map(q => q[2].min)), col('to', '', sw.map(q => q[2].max)),
      col('wave', '', sw.map(q => q[2].wave || 'sine'), 'str'), col('frequency', 'Hz', sw.map(q => q[2].freq)), col('phase', '°', sw.map(q => q[2].phase || 0)),
      col('now', '', sw.map(([el, path]) => { let v = el; for (const k of path.split('.')) v = v == null ? v : v[k]; return typeof v === 'number' ? v : NaN; }))] });
  for (const el of project.elements) {
    if (el.type !== 'detector' || !el.mmw || el.mmw.part) continue;
    const S = rfSweep(el);
    if (!S) continue;
    ids.add(el.id);
    items.push({ kind: 'table', name: el.name + ' frequency sweep', about: 'the receiving horn ' + el.name + ' against frequency, the bench traced again at each step: S21 (into its mode over what the horns are set to) and its coupling',
      cols: [col('frequency', 'GHz', S.ghz.slice()), col('S21', 'dB', S.s21.slice()), col('coupling', '', S.eff.slice())] });
  }
  const T = STUDIES.sensitivity;
  if (T) items.push({ kind: 'table', name: 'sensitivity', about: 'Sweeps › Tolerance › Sensitivity: each setting alone at each end of its spread, and how far ' + T.metric + ' on ' + T.target + ' moved from ' + T.base + ' (RSS ' + T.rss + ')',
    cols: [col('part', '', T.rows.map(r => r.part), 'str'), col('parameter', '', T.rows.map(r => r.path), 'str'), col('at the low end', '', T.rows.map(r => r.lo)), col('at the high end', '', T.rows.map(r => r.hi)),
      col('change at the low end', '', T.rows.map(r => r.dLo)), col('change at the high end', '', T.rows.map(r => r.dHi)), col('worst swing', '', T.rows.map(r => r.worst)),
      ...(T.rows.some(r => r.meetLo || r.meetHi) ? [col('parts that meet at the low end', '', T.rows.map(r => r.meetLo || ''), 'str'), col('parts that meet at the high end', '', T.rows.map(r => r.meetHi || ''), 'str')] : [])] });
  const M = STUDIES.tolerance;
  if (M) items.push({ kind: 'table', name: 'monte carlo', about: 'Sweeps › Tolerance › Monte Carlo: ' + M.samples.length + ' trials of ' + M.metric + ' on ' + M.target + ' (' + M.dist + '), sorted; nominal ' + M.nominal + (M.met ? '; ' + M.met + ' more trials left out, as parts met in them' : ''),
    cols: [col('trial', '', M.samples.map((_, i) => i + 1), 'int'), col(M.metric, '', M.samples.slice())] });
  const W = STUDIES.worst;
  if (W) items.push({ kind: 'table', name: 'worst case', about: 'Sweeps › Tolerance › Worst case: every setting at an end of its spread at once, ' + W.tried + ' of the ' + W.combinations + ' combinations of ends traced; the worst ' + W.metric + ' on ' + W.target + ' is ' + W.worst + ' (nominal ' + W.base + '), with the settings here',
    cols: [col('part', '', W.rows.map(r => r.part), 'str'), col('parameter', '', W.rows.map(r => r.path), 'str'), col('value at the worst', '', W.rows.map(r => r.at)), col('end', '', W.rows.map(r => (r.hi ? 'high' : 'low')), 'str')] });
  const Sc = STUDIES.scan;
  if (Sc) items.push({ kind: 'table', name: 'scan', about: 'Sweeps › Scan: ' + Sc.setting + ' stepped through its range, the bench traced at each step, and ' + Sc.metric + ' on ' + Sc.target + ' (set at ' + Sc.start + ')',
    cols: [col(Sc.setting, Sc.unit || '', Sc.points.map(q => q.v)), col(Sc.metric, '', Sc.points.map(q => (q.raw === null ? NaN : q.raw)))] });
  const O = STUDIES.optimiser;
  if (O) {
    items.push({ kind: 'table', name: 'optimiser', about: 'Sweeps › Optimise: each value varied and each goal, at the start and at the best found (' + O.evals + ' traces' + (O.stopped ? ', stopped early' : O.settled === false ? ', out of traces before it settled' : '') + '; merit ' + O.startMerit + ' to ' + O.bestMerit + ')',
      cols: [col('what', '', [...O.vars.map(v => v.part + ': ' + v.path), ...O.terms.map(q => q.target + ': ' + q.metric + ' (' + q.goal + ')')], 'str'),
        col('at the start', '', [...O.vars.map(v => v.start), ...O.terms.map(q => q.start)]), col('best', '', [...O.vars.map(v => v.best), ...O.terms.map(q => q.best)])] });
    if (O.history && O.history.length) items.push({ kind: 'table', name: 'optimiser merit', about: 'the best merit found, trace by trace', cols: [col('trace', '', O.history.map((_, i) => i), 'int'), col('best merit', '', O.history.slice()), ...(O.reads ? [col('best ' + O.terms[0].metric, '', O.reads.map(v => (v === null ? NaN : v)))] : [])] });
    if (O.scan && O.scan.length) items.push({ kind: 'table', name: 'optimiser scan', about: 'the coarse scan of the one value varied', cols: [col('value tried', '', O.scan.map(q => q.v)), col('reading', '', O.scan.map(q => (q.raw === null ? NaN : q.raw)))] });
  }
  return { items, parts: ids };
}

/* ---------- The bench: its parts (name, type, place and every setting) and the whole bench as saved ---------- */
export function benchData() {
  const E = project.elements;
  const parts = { kind: 'table', name: 'parts', about: 'every part on the bench: where it is, and all its settings (as JSON, as a .jekray file holds them)',
    cols: [col('name', '', E.map(e => e.name), 'str'), col('type', '', E.map(e => e.type), 'str'), col('kind', '', E.map(e => typeLabel(e)), 'str'), col('tab', '', E.map(tabName), 'str'),
      col('x', 'mm', E.map(e => e.x)), col('y', 'mm', E.map(e => e.y)), col('z', 'mm', E.map(e => (typeof e.z === 'number' ? e.z : NaN))), col('angle', '°', E.map(e => e.angle)),
      col('settings', '', E.map(e => JSON.stringify(partSettings(e))), 'str')] };
  const all = serialize();
  all.elements = all.elements.map(partSettings);
  return { items: [parts, { kind: 'value', name: 'bench', about: 'the whole bench, as a .jekray file holds it (an imported mesh’s triangles left out)', value: all }], parts: new Set() };
}

/* how many of each kind the bench has, for the export's list: { readouts, screens, beams, sweeps, bench } (plots are the page's) */
export function dataCounts() {
  return {
    readouts: readoutParts().length,
    screens: screensOf().filter(screenHasData).length + project.elements.filter(el => el.type === 'ccd').length,
    beams: (lastTrace.beams || []).filter(b => !b.fan).length,
    sweeps: project.elements.reduce((a, el) => a + Object.keys(el.sweeps || {}).length + (el.type === 'detector' && el.mmw && !el.mmw.part ? 1 : 0), 0) + Object.values(STUDIES).filter(Boolean).length,
    bench: project.elements.length,
  };
}
/* what Sweep results holds now, in words: the sweeps set, the receiving horns' and each study found; '' with nothing */
export function sweepsHeld() {
  const E = project.elements, out = [];
  if (E.some(el => Object.keys(el.sweeps || {}).length)) out.push('the sweeps set');
  if (E.some(el => el.type === 'detector' && el.mmw && !el.mmw.part)) out.push('RF frequency sweeps');
  for (const [k, t] of [['scan', 'the last scan'], ['sensitivity', 'the sensitivities'], ['tolerance', 'the Monte Carlo trials'], ['worst', 'the worst case'], ['optimiser', 'the optimiser’s search']]) if (STUDIES[k]) out.push(t);
  return out.length > 1 ? out.slice(0, -1).join(', ') + ' and ' + out[out.length - 1] : out.join('');
}
/* the kinds named, gathered: { items, parts } (the plots left to the page) */
export function gatherData(kinds) {
  const F = { readouts: readoutsData, screens: screensData, beams: beamsData, sweeps: sweepsData, bench: benchData }, items = [], parts = new Set();
  for (const k of kinds) { const f = F[k]; if (!f) continue; const r = f(); items.push(...r.items); for (const id of r.parts) parts.add(id); }
  return { items, parts };
}
/* the parts' settings, by name, for the file's context */
export const partsMeta = ids => Object.fromEntries([...ids].map(getEl).filter(Boolean).map(el => [el.name, partSettings(el)]));
