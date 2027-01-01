import { diodesOf, isPair } from '../core/det-pair.js';
import { pdLimit } from '../core/pd-model.js';
import { fieldLine, fieldSays, lightShare } from './readouts.js';
import { runKept } from './drives.js';
import { swBusyNow, sweepsListChanged, sweepsSync } from './sweeps-window.js';
import { fmtFixed, fmtFs, fmtFs2, fmtLen, fmtMw } from '../core/format.js';
import { hooks } from '../core/hooks.js';
import { facesCross } from '../core/mask.js';
import { elementSurfaces } from '../core/stl.js';
import { studyNow, studyStep } from '../core/study.js';
import { project } from '../state/project.js';
import { CLOCK, clockT, driveRuns, setClockT } from '../state/clock.js';
import { LIGHT_NAMES, getEl, lightMode } from '../state/elements.js';
import { traceWaits } from '../page/workers.js';
import { holdTrace, lastTrace, paraxial, setLastTraceKey, traceCount, traceKeyRestNow, traceScene, waitsLight } from '../engines/trace.js';
import { partNm } from '../engines/part-light.js';
import { setFibreNetMemo } from '../engines/fibre.js';
import { stepStore } from '../engines/sweep-store.js';
import { isNetPd } from '../engines/detector.js';
import { answerFirst, getCss, inkA, renderNow } from './render.js';
import { getPath, holdSettings, setParam } from '../state/params.js';
import {
  allSweeps, animLast, fieldFramesOf, fieldRendered, pauseAll, plainPace, playStep, playStepsOf, playing, renderedPeriod, setSweepT, sweepT,
  sampleShown, sweepFiner, setAnimFrame, setAnimLast, setPlayStep, setStepSince, stepSince, stepValue, sweepHoldTick,
  sweepJob, sweepLimit, sweepMoved, sweepRested, tracedHere, tracedStep, tracesLeft, tracesStop
} from './sweeps.js';
import { facePending, notRead, twoPaths } from '../engines/fibre-face.js';
import { tipReading } from '../engines/steady.js';
import { scatterStudied } from '../engines/scatter.js';
import { ELEC, apartOf, apartSays, loopReading, mixerSays, servoSays, shownNet, shownReading } from '../engines/elec.js';
import { readingWhen, readingWhenOf, whenSaid } from './when.js';
import { loopEnded, loopOf, loopStand, loopWaits } from '../engines/loop.js';
import { ccdMarks, ccdRead, ccdReadLater, wfsRead } from '../engines/ccd.js';
import { findCavities, laserAt } from '../engines/cavity.js';
import { NO_BEAM, darkLine, everLit, mostMisses, noSource, underFloor } from '../engines/dark.js';
import { cavityShort } from '../engines/gauss-cavity.js';
import { syncPanel } from './panel.js';
import { nowMeet, overlapping } from './overlaps.js';
import { scatterAheadStop } from './scatter.js';
import { h } from '../../../shared/ui/dom.js';
import { drawAxes, plotArea, plotCsv } from './plots.js';
import { blockedFrom, blockedPct, blockedRays, countedFrom, countedRays, diffraction, strehlOf } from '../engines/pd-cavity.js';
import { pulseReport } from '../engines/pulse.js';
import { fewRays, screenReadFrom, screenStats, widthName } from '../engines/screen-stats.js';
import { lostAberration, lostSpots, wfsLost } from '../engines/aberration.js';
import { randn, seededRng } from '../../../shared/core/numeric.js';
import { recHolds } from '../io/video.js';
import { TEST_MODE } from '../../../shared/core/runtime.js';
import { clamp } from '../../../shared/core/limits.js';

/* ---------- One-parameter search over a swept range ---------- */

/* ---------- What can be measured, and which way is "better" ----------
   One table feeds the optimiser and the tolerance study. */

/* a share, %: under 1e-10 it is the arithmetic's own rounding, or a filter's fitted edge far past anything measured */
const pctNone = v => Math.abs(v) < 1e-10;
export const pctTxt = v => (pctNone(v) ? 0 : +v.toPrecision(4)) + '%';
export const pctThrough = v => v > 0 && pctNone(v) ? 'under 1e-10%' : v.toPrecision(4) + '%';
const wavesTxt = v => (+v.toPrecision(4)) + ' waves';
const told = v => (Number.isNaN(v) ? null : v);      // (a figure that is not worked out: none)
const plainTxt = v => String(+v.toPrecision(5));
/* a power of v mW in mW, \u00b5W or nW, whichever keeps its figures short; [its unit, mW per one of it] for a power of that size */
const mwUnit = v => { const a = +Math.abs(v).toPrecision(5); return a >= 1 || !(a > 0) ? ['mW', 1] : a >= 1e-3 ? ['\u00b5W', 1e-3] : ['nW', 1e-6]; };
/* (top: the largest of the powers said together, all in its unit; under 1e-14 of it is the arithmetic's own rounding, 0) */
const mwTxt = (v, top = v) => { const [u, k] = mwUnit(top); return plainTxt(Math.abs(v) < 1e-14 * Math.abs(top) ? 0 : v / k) + ' ' + u; };

export function refNm() {
  const s0 = project.elements.find(e => e.type === 'source');
  return s0 ? s0.wavelength : 587.6;
}

const wfsFig = el => { const W = notRead(el) ? null : wfsRead(el); return W && W.fit; };
export const METRICS = [
  { key: 'rms', fam: 'rays', on: 'screen', label: 'RMS spot', fmt: fmtLen, goals: ['min', 'match'], get: st => st.rms },
  { key: 'full', fam: 'rays', on: 'screen', label: 'Full width', name: el => widthName(screenStats(el)), fmt: fmtLen, goals: ['min', 'match'], get: st => st.full },
  { key: 'centroid', fam: 'rays', on: 'screen', label: 'Centroid position', fmt: fmtLen, goals: ['match', 'min'], get: st => st.centroid, absolute: true },
  // which way the light arrives: its mean direction on the bench (as a part's angle), and off the screen's normal
  { key: 'dir', fam: 'rays', on: 'screen', label: 'Beam direction on the bench (°)', fmt: v => fmtFixed(v, 3) + '\u00b0', goals: ['match', 'min', 'max'], get: st => st.dirDeg },
  { key: 'tilt', fam: 'rays', on: 'screen', label: 'Arrival angle off the normal (°)', fmt: v => fmtFixed(v, 3) + '\u00b0', goals: ['match', 'min', 'max'], get: st => st.tiltDeg, absolute: true },
  { key: 'power', fam: 'rays', on: 'screen', label: 'Power received (% of its sources)', fmt: pctTxt, goals: ['max', 'match', 'min'], get: st => st.powerPct },
  { key: 'mw', fam: 'rays', on: 'screen', label: 'Power received (mW)', fmt: mwTxt, per: 1, goals: ['max', 'match', 'min'], get: st => st.mw },
  { key: 'wfRMS', fam: 'rays', on: 'screen', label: 'Wavefront RMS', fmt: wavesTxt, goals: ['min', 'match'], get: st => st.wfRMS === null ? null : st.wfRMS / (st.nm * 1e-6) },
  { key: 'wfPV', fam: 'rays', on: 'screen', label: 'Wavefront P\u2013V', fmt: wavesTxt, goals: ['min', 'match'], get: st => st.wfPV === null ? null : st.wfPV / (st.nm * 1e-6) },
  { key: 'colour', fam: 'rays', on: 'screen', label: 'Colour spread', fmt: fmtLen, goals: ['min', 'match'], get: st => {
      const c = st.perNm.filter(q => !q.dark).map(q => q.centroid);
      if (c.length < 2) return null;
      return Math.max(...c) - Math.min(...c);
    } },
  { key: 'vis', fam: 'rays', on: 'screen', label: 'Fringe visibility', fmt: pctTxt, goals: ['max', 'min', 'match'], get: st => st.visibility === null ? null : 100 * st.visibility },
  { key: 'interf', fam: 'rays', on: 'screen', label: 'Interference vs incoherent', fmt: pctTxt, goals: ['max', 'min', 'match'], get: st => st.interference === null ? null : 100 * st.interference },
  { key: 'dop', fam: 'rays', on: 'screen', label: 'Degree of polarisation', fmt: pctTxt, goals: ['max', 'min', 'match'], get: st => st.stokes.S0 > 0 ? 100 * Math.hypot(st.stokes.S1, st.stokes.S2, st.stokes.S3) / st.stokes.S0 : null },
  { key: 'circ', fam: 'rays', on: 'screen', label: 'Circular fraction', fmt: pctTxt, goals: ['max', 'min', 'match'], get: st => st.stokes.S0 > 0 ? 100 * Math.abs(st.stokes.S3) / st.stokes.S0 : null },
  { key: 'opl', fam: 'rays', on: 'screen', label: 'Mean optical path', fmt: fmtLen, goals: ['match', 'min', 'max'], get: st => st.oplMean },
  { key: 'rt', fam: 'rays', on: 'screen', label: 'Round-trip path', fmt: fmtLen, goals: ['match', 'min'], get: st => st.roundTrip },
  { key: 'fsr', fam: 'rays', on: 'screen', label: 'Free spectral range (MHz)', fmt: plainTxt, goals: ['match', 'max', 'min'], get: st => st.roundTrip ? 299792458 / (st.roundTrip / 1000) / 1e6 : null },
  { key: 'bw', fam: 'gauss', on: 'screen', label: 'Beam radius w', fmt: fmtLen, goals: ['min', 'match', 'max'], get: st => st.beam ? st.beam.w : null },
  { key: 'bcurv', fam: 'gauss', on: 'screen', label: 'Collimation (1/R)', fmt: v => (+v.toPrecision(3)) + ' /mm', goals: ['match', 'min'], absolute: true,
    get: st => st.beam ? (isFinite(st.beam.R) ? 1 / st.beam.R : 0) : null },
  { key: 'bwaist', fam: 'gauss', on: 'screen', label: 'Distance to the waist', fmt: fmtLen, goals: ['match', 'min'], absolute: true, get: st => st.beam ? st.beam.waistDist : null },
  { key: 'bw0', fam: 'gauss', on: 'screen', label: 'Waist radius', fmt: fmtLen, goals: ['match', 'min', 'max'], get: st => st.beam ? st.beam.w0 : null },
  { key: 'strehl', fam: 'field', on: 'screen', label: 'Strehl ratio', fmt: plainTxt, goals: ['max', 'match'],
    getEl: el => { const v = strehlOf(el); return v !== null && v !== undefined ? v : null; } },
  { key: 'mtf', fam: 'field', on: 'screen', label: 'MTF at the quoted frequency', fmt: plainTxt, goals: ['max', 'match'],
    getEl: el => { const D = diffraction(el); return D ? D.mtfAt(el.mtfFreq) : null; } },
  { key: 'mtf50', fam: 'field', on: 'screen', label: 'Frequency where MTF falls to 0.5 (lp/mm)', fmt: plainTxt, goals: ['max', 'match'],
    getEl: el => { const D = diffraction(el); return D ? D.mtf50 : null; } },
  { key: 'ee80', fam: 'field', on: 'screen', label: 'Radius holding 80% of the light', fmt: fmtLen, goals: ['min', 'match'],
    getEl: el => { const D = diffraction(el); return D ? D.ee80 : null; } },
  { key: 'fwhmx', fam: 'field', on: 'screen', label: 'Width at half maximum, in the bench plane', fmt: fmtLen, goals: ['min', 'match'],
    getEl: el => { const D = diffraction(el); return D && D.fwhmX ? D.fwhmX : null; } },
  { key: 'fwhmy', fam: 'field', on: 'screen', label: 'Width at half maximum, out of the plane', fmt: fmtLen, goals: ['min', 'match'],
    getEl: el => { const D = diffraction(el); return D && D.fwhmY ? D.fwhmY : null; } },
  { key: 'fwhm', fam: 'field', on: 'screen', label: 'Width at half maximum, geometric mean of the two', fmt: fmtLen, goals: ['min', 'match'],
    getEl: el => { const D = diffraction(el); return D && D.fwhm !== null ? D.fwhm : null; } },
  { key: 'fpower', fam: 'field', on: 'screen', label: 'Power arriving', fmt: pctTxt, goals: ['max', 'match', 'min'],
    getEl: el => { const D = diffraction(el); return D ? 100 * D.power : null; } },
  { key: 'fpeak', fam: 'field', on: 'screen', label: 'Peak irradiance (per mm\u00b2 per unit power)', fmt: plainTxt, goals: ['max', 'match', 'min'],
    getEl: el => { const D = diffraction(el); return D ? D.peak : null; } },
  { key: 'fw', fam: 'field', on: 'screen', label: 'Beam radius w, in the bench plane', fmt: fmtLen, goals: ['min', 'match', 'max'],
    getEl: el => { const D = diffraction(el); return D ? D.wx : null; } },
  { key: 'fwy', fam: 'field', on: 'screen', label: 'Beam radius w, out of the plane', fmt: fmtLen, goals: ['min', 'match', 'max'],
    getEl: el => { const D = diffraction(el); return D ? D.wy : null; } },
  { key: 'finterf', fam: 'field', on: 'screen', label: 'Interference vs incoherent', fmt: pctTxt, goals: ['max', 'min', 'match'],
    getEl: el => { const D = diffraction(el); return D && D.interference !== null ? 100 * D.interference : null; } },
  { key: 'fvis', fam: 'field', on: 'screen', label: 'Fringe visibility', fmt: pctTxt, goals: ['max', 'min', 'match'],
    getEl: el => { const D = diffraction(el); return D && D.visibility !== null ? 100 * D.visibility : null; } },
  // a mirror of a laser's cavity: its steady state's own figures (engines/cavity.js laserState), 0 below threshold
  { key: 'lasout', fam: 'laser', on: 'screen', has: el => !!laserAt(el), label: 'Laser output through it (mW)', fmt: mwTxt, per: 1, goals: ['max', 'match', 'min'],
    getEl: el => { const L = laserAt(el); return L ? 1000 * L.out : null; } },
  { key: 'lascirc', fam: 'laser', on: 'screen', has: el => !!laserAt(el), label: 'Laser power circulating (mW)', fmt: mwTxt, per: 1, goals: ['max', 'match', 'min'],
    getEl: el => { const L = laserAt(el); return L ? 1000 * L.circ : null; } },
  { key: 'blocked', fam: 'rays', on: 'stop', label: 'Power stopped', fmt: pctTxt, goals: ['min', 'max', 'match'],
    getEl: el => blockedPct(el) },
  { key: 'efl', fam: 'paraxial', on: 'lens', label: 'EFL', fmt: fmtLen, goals: ['match', 'min', 'max'], getEl: el => paraxial(el, partNm(el)).efl },
  { key: 'couple', fam: 'device', on: 'fibre', label: 'Coupling efficiency', fmt: pctTxt, goals: ['max', 'match', 'min'],
    getEl: el => { const r = tipReading(el); return r ? 100 * r.eff : null; } },
  { key: 'fibremw', fam: 'device', on: 'fibre', label: 'Power into the fibre (mW)', fmt: mwTxt, per: 1, goals: ['max', 'match', 'min'],
    getEl: el => { const r = tipReading(el); return r ? r.mw : null; } },
  { key: 'dmw', fam: 'device', on: 'detector', label: 'Optical power on the diode (mW)', name: el => isPair(el) ? 'Optical power, + less \u2212 (mW)' : 'Optical power on the diode (mW)', fmt: mwTxt, per: 1, goals: ['max', 'match', 'min'],
    getEl: el => notRead(el) ? null : told(shownReading(el).mw) },
  { key: 'dvolt', fam: 'device', on: 'detector', label: 'Output voltage (V)', fmt: plainTxt, goals: ['max', 'match', 'min'],
    getEl: el => notRead(el) ? null : told(shownReading(el).V) },
  { key: 'cmw', fam: 'device', on: 'ccd', label: 'Light on the pixels (mW)', fmt: mwTxt, per: 1, goals: ['max', 'match', 'min'], getEl: el => notRead(el) ? null : ccdRead(el).mW },
  { key: 'cmax', fam: 'device', on: 'ccd', label: 'Highest count', fmt: plainTxt, goals: ['match', 'max', 'min'], getEl: el => notRead(el) ? null : ccdRead(el).max },
  { key: 'cwell', fam: 'device', on: 'ccd', label: 'Brightest pixel, share of the full well', fmt: pctTxt, goals: ['match', 'max', 'min'], getEl: el => notRead(el) ? null : 100 * ccdRead(el).fillOfWell },
  { key: 'csnr', fam: 'device', on: 'ccd', label: 'Signal to noise at the brightest pixel', fmt: plainTxt, goals: ['max', 'match'], getEl: el => notRead(el) ? null : ccdRead(el).snr },
  { key: 'wtilt', fam: 'device', on: 'ccd', has: el => !!el.arr, label: 'Wavefront tilt across the bench (mrad)', fmt: plainTxt, goals: ['match', 'min', 'max'], getEl: el => { const F = wfsFig(el); return F ? 1e3 * F.tiltU : null; } },
  { key: 'wcurv', fam: 'device', on: 'ccd', has: el => !!el.arr, label: 'Wavefront curvature (1/m, over 0 converging)', fmt: plainTxt, goals: ['match', 'min', 'max'], getEl: el => { const F = wfsFig(el); return F ? 1e3 * F.curv : null; } },
  { key: 'wrms', fam: 'device', on: 'ccd', has: el => !!el.arr, label: 'Wavefront error, RMS (nm)', fmt: plainTxt, goals: ['min', 'match'], getEl: el => { const F = wfsFig(el); return F && !F.line ? 1e6 * F.rms : null; } },
  { key: 'dsnr', fam: 'device', on: 'detector', label: 'Signal to noise (dB)', fmt: plainTxt, goals: ['max', 'match'],
    getEl: el => shownReading(el).snr },
  // a servo's loop through the light, solved at each step (engines/loop.js), and what a detector reads with it closed: the
  // figures above are with the drives at rest (metricRead says so)
  { key: 'lvolt', fam: 'servo', on: 'detector', label: 'Output voltage, the loop closed (V)', fmt: plainTxt, goals: ['max', 'match', 'min'],
    getEl: el => { const L = loopReading(el); return L && !L.pending && !el.diode ? L.V : null; } },
  { key: 'lmw', fam: 'servo', on: 'detector', label: 'Optical power, the loop closed (mW)', fmt: mwTxt, per: 1, goals: ['max', 'match', 'min'],
    getEl: el => { const L = loopReading(el); return L && !L.pending ? L.mw : null; } },
  { key: 'sout', fam: 'servo', on: 'servo', label: 'Output, where the loop ends (V)', fmt: plainTxt, goals: ['match', 'max', 'min'],
    getEl: el => { const L = loopOf(el); return L && !L.old && !L.refused ? L.u : null; } },
  { key: 'serr', fam: 'servo', on: 'servo', label: 'Error, where the loop ends (V)', fmt: plainTxt, goals: ['match', 'min', 'max'], absolute: true,
    getEl: el => { const L = loopOf(el); return L && !L.old && !L.refused ? L.e : null; } },
  { key: 'psca', fam: 'field', on: 'particle', label: 'Scattered power (nW)', fmt: (v, top = v) => mwTxt(v * 1e-6, top * 1e-6), per: 1e-6, goals: ['max', 'match', 'min'],
    getEl: el => { const S = scatterStudied(el); return S ? S.Psca * 1e9 : null; } },
  { key: 'pcol', fam: 'field', on: 'particle', label: 'Scattered power collected (nW)', fmt: (v, top = v) => mwTxt(v * 1e-6, top * 1e-6), per: 1e-6, goals: ['max', 'match', 'min'],
    getEl: el => { const S = scatterStudied(el); return S ? S.collect.P * 1e9 : null; } },
  { key: 'pcsca', fam: 'field', on: 'particle', label: 'Scattering cross-section (nm\u00b2)', fmt: plainTxt, goals: ['max', 'match', 'min'],
    getEl: el => { const S = scatterStudied(el); return S ? S.Csca * 1e18 : null; } },
  { key: 'nmw', fam: 'device', on: 'netpd', label: 'Optical power (mW)', fmt: mwTxt, per: 1, goals: ['max', 'match', 'min'], getEl: el => told(shownNet(el).mw) },
  { key: 'nma', fam: 'device', on: 'netpd', label: 'Photocurrent (mA)', fmt: plainTxt, goals: ['max', 'match', 'min'], getEl: el => told(shownNet(el).mA) },
  { key: 'nvolt', fam: 'device', on: 'netpd', label: 'Output voltage (V)', fmt: plainTxt, goals: ['max', 'match', 'min'], getEl: el => told(shownNet(el).V) },
  { key: 'nsnr', fam: 'device', on: 'netpd', label: 'Signal to noise (dB)', fmt: plainTxt, goals: ['max', 'match'], getEl: el => shownNet(el).snr },
  { key: 'pdur', fam: 'pulse', on: 'screen', label: 'Pulse duration (fs)', fmt: v => fmtFs(v), goals: ['min', 'match'], getEl: el => { const R = pulseReport(el); return R && R.dur ? R.dur : null; } },
  { key: 'pgdd', fam: 'pulse', on: 'screen', label: 'GDD of the main pulse (fs\u00b2)', fmt: v => fmtFs2(v), goals: ['match', 'min'], absolute: true, getEl: el => { const R = pulseReport(el); return R ? R.branches[R.main - 1].GDD : null; } },
  { key: 'ppk', fam: 'pulse', on: 'screen', label: 'Peak power (W)', fmt: plainTxt, goals: ['max', 'match'], getEl: el => { const R = pulseReport(el); return R ? R.peak : null; } },
  { key: 'dpdur', fam: 'pulse', on: 'detector', label: 'Pulse duration (fs)', fmt: v => fmtFs(v), goals: ['min', 'match'], getEl: el => { const R = pulseReport(el); return R && R.dur ? R.dur : null; } },
  { key: 'dpgdd', fam: 'pulse', on: 'detector', label: 'GDD of the main pulse (fs\u00b2)', fmt: v => fmtFs2(v), goals: ['match', 'min'], absolute: true, getEl: el => { const R = pulseReport(el); return R ? R.branches[R.main - 1].GDD : null; } },
  { key: 'dppk', fam: 'pulse', on: 'detector', label: 'Peak power (W)', fmt: plainTxt, goals: ['max', 'match'], getEl: el => { const R = pulseReport(el); return R ? R.peak : null; } },
  { key: 'pgd', fam: 'pulse', on: 'screen', label: 'Group delay (fs)', fmt: v => fmtFs(v), goals: ['match', 'min'], getEl: el => { const R = pulseReport(el); return R ? R.branches[R.main - 1].GD : null; } },
  { key: 'bfl', fam: 'paraxial', on: 'lens', label: 'BFL', fmt: fmtLen, goals: ['match', 'min', 'max'], getEl: el => paraxial(el, partNm(el)).bfl },
];
export const GOAL_LABEL = { min: 'Smallest', max: 'Largest', match: 'Match a target' };
/* What each metric is measured from: the ray fan, the Gaussian beam's envelope, the
   diffracted field, first-order optics, a laser's own steady state, or a servo's loop */
export const METRIC_FAMS = [['laser', 'Laser'], ['rays', 'Spot and power'], ['gauss', 'Gaussian beam'], ['field', 'Diffracted field'], ['paraxial', 'First order'], ['device', 'Fibre and detector'], ['pulse', 'Pulse'], ['servo', 'Servo\u2019s loop']];
/* which light a reading of the first kind is of: a sentence for a study's result, asked as the bench is set. The others'
   names say it themselves */
// (closed: read with the servo's loop closed for every measure, as Scan does it unless told not to)
export function metricRead(readings, closed) {
  const from = new Set(), loop = new Set(), L = loopStand();
  for (const [el, key] of readings) {
    const m = metricByKey(key);
    // (a servo's loop on the bench: the trace has its drives at rest, whatever is measured but the loop's own figures)
    if (m && L && m.fam !== 'paraxial') loop.add(m.fam === 'servo' || closed ? 'with the servo\u2019s loop solved at each setting, where it ends'
      : 'with the servo\u2019s drives at rest: its loop is not closed in ' + (m.on === 'detector' && !L.refused && !el.qpd ? 'this figure (\u201cServo\u2019s loop\u201d in the list of measures closes it)' : 'this figure'));
    if (m && m.fam === 'rays') for (const w of m.on === 'stop' ? blockedFrom(el) : screenReadFrom(screenStats(el))) from.add(w);
  }
  const says = [...(from.size ? ['from the ' + [...from].join(' and the ')] : []), ...loop];
  return says.length ? 'read ' + says.join(', ') + '.' : '';
}
// (has: a measure only some parts of its kind have, a laser's mirrors)
export const metricsFor = el => METRICS.filter(m => m.on === metricKind(el) && (!m.has || m.has(el)));
/* a part's own measures: a servo's loop's where the bench has one closed (a loop with its lock off has none) */
export const metricsOf = el => { const L = metricsFor(el), S = L.some(m => m.fam === 'servo') && loopStand(); return S && !(el.type === 'detector' && el.qpd) ? L : L.filter(m => m.fam !== 'servo'); };
/* a mirror reads the light arriving at its face as a screen does, so it is measured as one; a fibre photodetector and an
   on-chip photodiode alike, by what the fibre network brings them */
export const metricKind = el => el.type === 'mirror' ? 'screen' : isNetPd(el) ? 'netpd' : isServo(el) ? 'servo' : el.type;
const isServo = el => el.type === 'elec' && el.kind === 'servo';
/* what the bench's light model does not give of a measure, whatever the bench is set to, and the model to choose for it
   ('' when it is read): the field's figures come from the diffracted field, a beam's and a fibre's from a beam, and a
   wavefront's spread from a fan of rays (engines/screen-stats.js gaussStats) */
export function metricWhy(el, m) {
  const mode = lightMode(), choose = to => 'The bench is in ' + LIGHT_NAMES[mode] + ': choose Settings \u203a ' + LIGHT_NAMES[to];
  if (m.fam === 'servo') { const L = loopStand(); return L && L.refused ? 'the loop is not solved: the servo\u2019s notes say why' : ''; }
  if (m.fam === 'field') return mode === 'field' ? '' : choose('field');
  if (m.fam === 'gauss' || el && (el.type === 'fibre' || el.mmw)) return mode === 'rays' ? choose('gauss') : '';
  return (m.key === 'wfRMS' || m.key === 'wfPV') && mode !== 'rays' ? choose('rays') : '';
}
/* the measure a part's own panel leads with, in the bench's light model: what Scan this on its Readout plots ('' with none) */
export function mainMeasure(el) {
  const own = metricsOf(el).filter(m => !metricWhy(el, m)).map(m => m.key), lead = { field: ['fw', 'psca'], gauss: ['bw'], rays: ['rms'] }[lightMode()] || [];
  return [...lead, 'dmw', 'cmw', 'nmw', 'couple', 'blocked', 'efl'].find(k => own.includes(k)) || own[0] || '';
}
// (what a device reads is named for the device: a wavefront sensor on a bench with no fibre was measured with "Fibre and detector")
const deviceName = el => (el.type === 'fibre' ? 'Fibre' : el.type !== 'ccd' ? 'Detector' : el.arr ? 'Wavefront sensor' : 'Camera');
/* the measures' families as this light model has them: in the diffracted field its own come first, and those of the beams
   and rays under it say that they are */
export const metricFams = el => {
  const all = METRIC_FAMS.map(([f, t]) => [f, f === 'device' && el ? deviceName(el) : t]);
  if (lightMode() !== 'field') return all;
  const own = all.filter(([f]) => f === 'field');
  return [...own, ...all.filter(([f]) => f !== 'field').map(([f, t]) => [f, f === 'rays' && metricKind(el) === 'screen' ? t + ', from the ' + (screenReadFrom(screenStats(el)).join(' and the ') || 'beams') : t])];
};
/* The far end of a tolerance study's trials (sorted, lowest first), by which way the reading is wanted: large (power, coupling),
   small (a spot), or at what the bench as set gives (a place, a tilt: either side of it is as bad). most: what 90% of them
   keep to, says: in what words; worst: the trial furthest gone */
const wantedWay = (M, nominal) => (!M || M.absolute || !isFinite(nominal) || nominal === null ? 'match' : M.goals[0]);
export function trialsWorst(samples, nominal, M) {
  const n = samples.length, want = wantedWay(M, nominal);
  if (want === 'max') return { most: samples[Math.min(n - 1, Math.floor(0.1 * n))], says: ', 90% at least ', worst: samples[0] };
  if (want === 'min') return { most: samples[Math.min(n - 1, Math.floor(0.9 * n))], says: ', 90% at most ', worst: samples[n - 1] };
  const at = nominal !== null && isFinite(nominal) ? nominal : samples[n >> 1], off = samples.map(v => Math.abs(v - at)).sort((a, b) => a - b);
  return { most: off[Math.min(n - 1, Math.floor(0.9 * n))], says: ', 90% no further from nominal than ', worst: Math.abs(samples[0] - at) > Math.abs(samples[n - 1] - at) ? samples[0] : samples[n - 1] };
}
export const metricByKey = key => METRICS.find(m => m.key === key);
/* a measure's name as this part gives it: a screen's width is one thing from rays and another from beams (widthName) */
export const metricName = (key, el) => { const m = metricByKey(key); return !m ? '' : m.name && el ? m.name(el) : m.label; };
/* whose light a screen's share is of (its powerPct): the sources that reach it, by name where there is one of several on
   the bench and counted where there are more; "the light" where the bench has but one */
function whoseLight(st) {
  const ids = st.srcs || [], one = ids.length === 1 && getEl(ids[0]);
  if (ids.length < 2 && project.elements.filter(e => e.type === 'source').length < 2) return 'the light';
  return ids.length > 1 ? 'its ' + ids.length + ' sources\u2019 light' : one ? one.name + '\u2019s light' : 'its source\u2019s light';
}
/* the one line under a part's name in its panel: what it reads now, in a few words (ui/panel.js, through hooks:
   the same measures the optimiser takes, so the line and the readouts agree); '' for a part that reads nothing */
export function partHeadline(el) {
  if (!el) return '';
  if (waitsLight(el)) return 'Its light is being traced\u2026';
  // (in the diffracted field a screen's and a mirror's line is the field's own, as its Readout has it)
  const field = el.type === 'screen' || el.type === 'mirror' && !el.mmw ? fieldSays(el) : null;
  // (while the field is being worked out, no beam coming to it is known already, and what stops them: that is said)
  if (field && (field.old || !field.D) && el.type === 'screen') { const p = metricRaw(el, 'power'), why = p > 1e-12 ? '' : darkLine(el); if (why) return why; }
  if (field && !(field.D && !(field.D.power > 1e-14))) return fieldLine(el, field) + (field.D && !field.old ? whenSaid(readingWhen()) : '');
  if (hooks.figWaits(el)) return 'Its light is being worked out\u2026';
  // (a camera's is worked out off the page: read here before that, it would hold it)
  if (el.type === 'ccd' && !notRead(el) && ccdReadLater(el).busy) return 'Its light is being worked out\u2026';
  const v = k => metricRaw(el, k), t = (k, x) => (x !== null && isFinite(x) && metricByKey(k).per ? fmtMw(x) : metricText(k, x));      // (a power as the Readout has it)
  // (what a crossed polariser's rounding lets by is nothing)
  // nothing read, and why if the bench or the part's own turn says it (engines/dark.js)
  const v2 = d => metricRaw(d, 'dmw');
  const reads = { screen: ['power', x => x > 1e-12], detector: ['dmw', x => x > 1e-20], ccd: ['cmw', x => x > 1e-20], fibre: ['couple', x => x !== null] }[el.type];
  // (a balanced detector's light may be the same on both its diodes, and their difference nothing)
  if (reads && (noSource() || !(isPair(el) ? diodesOf(el).some(d => reads[1](v2(d))) : reads[1](v(reads[0]))))) { const why = darkLine(el) || (el.type === 'detector' && !el.mmw && !notRead(el) && !everLit(el) ? NO_BEAM : ''); if (why) return why === NO_BEAM ? NO_BEAM + ' \u00b7 0 mW on it' : why; }
  // (a detector or a camera that reads nothing in this light model, and why in its Readout: no figure, not a zero)
  const no = el.type === 'detector' || el.type === 'ccd' ? notRead(el) : '';
  if (no) return 'Not read in Rays: ' + no[0].toLowerCase() + no.slice(1).replace(/: (rays carry no phase|read it with).*$/, (m, a) => a[0] === 'r' && a[1] === 'a' ? ', and rays carry no phase' : '');
  // (drives that cannot be followed together: which, and what to change, here alone)
  const apart = apartOf(el);
  if (apart) return apartSays(apart);
  if (el.type === 'elec' && el.kind === 'mixer') return mixerSays(el);
  const sr = el.type === 'detector' ? shownReading(el) : null;
  if (sr && sr.pending) return 'Its light is being worked out\u2026';
  if (sr && sr.off && !isFinite(sr.mw)) return 'Its light through the drives is not worked out: ' + sr.off;
  if (el.type === 'fibre' && facePending(el)) return 'Its light is being worked out\u2026';
  // (held by a servo's loop: read where that leaves the bench)
  const loop = el.type === 'detector' ? loopReading(el) : null;
  if (el.type === 'detector') { const mw = v('dmw'), V = v('dvolt'); const pair = isPair(el), minus = s => s.replace(/^-/, '\u2212'); return mw === null ? 'No light on it' : (pair ? 'Difference (+ minus \u2212) ' + minus(t('dmw', mw)) : t('dmw', mw) + ' on it') + whenSaid(readingWhenOf(sr)) + countedFrom(countedRays(el)) + (V !== null ? ' \u00b7 ' + (pair ? 'output ' + minus(t('dvolt', V)) + '\u00a0V' : t('dvolt', V) + ' V out') + (sr.sat && !el.diode ? ', clipped at its ' + (pair ? '\u00b1' : '') + (+pdLimit(el).toPrecision(3)) + ' V limit' : '') : '') + (!loop ? '' : loop.pending ? (loop.old ? ', as the servo\u2019s loop last had it: it is being worked out' : ', the servo\u2019s loop being worked out') : loop.unsure ? ', the servo\u2019s loop not worked out to its end' : loop.no ? ', and the servo\u2019s loop does not hold it: ' + loop.no : ', the servo\u2019s loop closed'); }
  if (el.type === 'ccd') { const m = v('cmax'), w = v('cmw'); return !(w > 0) ? 'No light on its pixels' : 'Highest count ' + t('cmax', m) + whenSaid(readingWhen()) + ' \u00b7 ' + t('cmw', w) + ' on its pixels' + (el.arr && wfsLost(el) ? '. ' + wfsLost(el) : ''); }
  const spot = () => {
    const r = v('rms'), p = v('power'); if (r === null) return '';
    // (a beam's spot is the ideal lens's: with a lens's aberration it can be many times that)
    const inBeams = lightMode() !== 'rays' && screenStats(el).beam, lost = inBeams ? lostAberration(el) : null, spots = inBeams && lightMode() === 'gauss' ? lostSpots(el) : '';
    // (rays' powers add as powers, where by two paths of one laser they would interfere)
    return 'Spot ' + t('rms', r) + ' RMS' + fewRays(screenStats(el)) + (lost ? ', about ' + fmtLen(+(r * lost.ratio).toPrecision(2)) + ' with ' + lost.name + '\u2019s aberration' : '') + (spots ? ', without the spots of ' + spots : '') + whenSaid(readingWhen()) + (p !== null ? ' \u00b7 ' + (p > 100.05 ? lightShare(el, p, whoseLight(screenStats(el))) : t('power', p) + ' of ' + whoseLight(screenStats(el))) + countedFrom(countedRays(el)) : '')
      + (lightMode() === 'rays' && twoPaths(el) ? '. Its power and spot add the paths as powers in Rays, without interference: choose Gaussian beams or Diffracted field for that' : '')
      + (lightMode() === 'field' ? ' \u00b7 from the ' + screenReadFrom(screenStats(el)).join(' and the ') : '');
  };
  if (el.type === 'screen') return spot() || 'No light reaches it';
  const whole = mostMisses(el);
  if (whole) return whole;
  if (el.type === 'mirror' && !el.mmw) return spot();
  if (el.type === 'lens') { const f = v('efl'), b = v('bfl'); return f === null || !isFinite(f) ? '' : 'f ' + t('efl', f) + (b !== null && isFinite(b) ? ' \u00b7 BFL ' + t('bfl', b) : ''); }
  if (el.type === 'fibre') { const c = v('couple'), mw = v('fibremw'); return c === null ? 'No light on its end' : t('couple', c) + ' into the fibre' + whenSaid(readingWhen()) + (mw !== null ? ' \u00b7 ' + t('fibremw', mw) : ''); }
  // (a fibre photodetector's, with which moment it is of where drives move its light)
  if (el.type === 'fcomp' && el.kind === 'pd') { const r = shownNet(el); return !(r.mw > 0) && !r.pending && !r.off && !(lastTrace.net && lastTrace.net.pending) ? 'No light on it' : r.pending || lastTrace.net && lastTrace.net.pending ? 'Its light is being worked out\u2026' : r.off && !isFinite(r.mw) ? 'Its light through the drives is not worked out: ' + r.off : fmtMw(r.mw) + ' on it' + whenSaid(readingWhenOf(r)) + (isFinite(r.V) && r.V !== null ? ' \u00b7 ' + (+r.V.toPrecision(4)) + ' V out' : ''); }
  if (isServo(el)) return servoSays(el);
  if (el.type === 'stop') { const b = v('blocked'); return b === null ? 'No light reaches it' : 'Stops ' + t('blocked', b) + ' of what its sources emit' + countedFrom(blockedRays(el)) + (lightMode() === 'field' ? ' \u00b7 from the ' + blockedFrom(el).join(' and the ') : ''); }
  return '';
}
export const measurable = () => {                    // screens first: they are what most studies measure
  const rank = { screen: 0, detector: 0, ccd: 0, fibre: 0, netpd: 0, mirror: 1, stop: 1, servo: 1, particle: 1, lens: 2 }, of = e => rank[e.type === 'mirror' ? 'mirror' : metricKind(e)];
  const L = project.elements.some(isServo) && loopStand(), looped = new Set(L ? L.servos : []);      // (a servo round no loop has nothing to measure)
  return project.elements.filter(e => !isServo(e) || looped.has(e)).filter(e => of(e) !== undefined).sort((a, b) => of(a) - of(b));
};

export function metricRaw(el, key) {
  const m = metricByKey(key);
  if (!el || !m || m.on !== metricKind(el)) return null;
  if (m.getEl) { const v = m.getEl(el); return isFinite(v) ? v : null; }
  const st = screenStats(el);
  // a Gaussian beam's figures need no rays: with the fan hidden the beam still arrives
  if (!st || (st.empty && !(m.fam === 'gauss' && st.beam))) return null;
  const v = m.get(st);
  return (v === null || v === undefined || !isFinite(v)) ? null : v;
}
/* a measure's name for beside its reading, which has the unit where it is a power: "Scattered power", not "(nW)" */
export const metricBare = (key, name) => (metricByKey(key) || {}).per ? name.replace(/ \([mn]W\)$/, '') : name;
/* (top: the largest of the readings said beside it, so that powers are all in one unit) */
export function metricText(key, v, top) {
  const m = metricByKey(key);
  if (v === null || v === undefined || !isFinite(v)) return 'n/a';
  return !m ? plainTxt(v) : m.per && isFinite(top) ? m.fmt(v, top) : m.fmt(v);
}
/* readings said in one sentence, each as metricText has it, the powers in the unit of the largest */
export const metricTexts = (key, vs) => { const top = Math.max(...vs.filter(v => v !== null && isFinite(v)).map(Math.abs)); return vs.map(v => metricText(key, v, top)); };
/* Everything becomes a minimisation: "match" uses the distance to the target and
   "largest" the negative, so one search routine serves them all. */
function meritFor(el, key, goal, targetVal) {
  const v = metricRaw(el, key);
  if (v === null) return Infinity;
  if (goal === 'max') return -v;
  if (goal === 'match') return Math.abs(v - targetVal);
  const m = metricByKey(key);
  return m && m.absolute ? Math.abs(v) : v;
}

/* ---------- A study's readings: every step's its own (core/study.js) ---------- */
/* the bench traced as it stands, for a study's step: afresh on the page, where the trace on show, a kept one or the
   network in it may have been made with an answer a worker has since put right */
function studyTrace() {
  if (TEST_MODE) { traceScene(); return; }
  setFibreNetMemo({ key: null, net: null }); setLastTraceKey(null);
  const was = stepStore.bypass;
  stepStore.bypass = true;
  try { traceScene(); } finally { stepStore.bypass = was; }
}
const studyGet = read => studyNow(() => { studyTrace(); return read(); });
/* A study that may give the page its turn between steps (sliced), and there wait for a worker's answer rather than hold
   the page while it is worked out here. els are the parts it sets, put back as they were (holdSettings) before each step,
   whenever the page has its turn and at the end; live() says its parts are still on the bench.
   away(out) yields out with the bench as it was set, traced so (what the page draws, saves and lets be changed), and
   takes up again from the study's own last trace; false with the bench changed meanwhile. turn(out) does that once ms
   have gone by since the page last had its turn. read(put, get, out) sets a step (put) and reads it (get): { v }, or
   { moved: true }; end() puts it all back, as a step that fails does. */
function studyRun(sliced, els, live, ms = 50) {
  const as = () => project.tab + '|' + traceKeyRestNow() + ccdMarks();
  let own = null, t0 = performance.now(), held = holdSettings(els);
  const back = () => held();
  if (sliced) { traceScene(); own = holdTrace(); }
  const R = {
    *away(out) {
      const at = holdTrace();
      back(); own(); traceScene();
      const was = as();
      yield out;
      if (!live() || as() !== was) return false;
      held = holdSettings(els);                    // (as they are now: a name typed meanwhile is not taken back)
      traceScene(); own = holdTrace();
      at(); t0 = performance.now();
      return true;
    },
    *turn(out) { return !sliced || performance.now() - t0 < ms || (yield* R.away(out())); },
    *read(put, get, out) {
      const S = studyStep(sliced && !!hooks.fieldWorker());
      for (;;) {
        let q;
        try { back(); put(); q = S.take(() => { studyTrace(); return get(); }); } catch (err) { R.end(); throw err; }
        if (!q.owed || !sliced) return { v: q.v };
        if (!(yield* R.away(Object.assign(out(), { wait: q.owed })))) return { moved: true };
      }
    },
    back,
    end() { back(); if (own) own(); traceScene(); }
  };
  return R;
}

export function optimise(el, path, target, key, goal, targetVal) {
  pauseAll();
  const sw = el.sweeps[path];
  const lo = Math.min(sw.min, sw.max), hi = Math.max(sw.min, sw.max);
  const start = getPath(el, path), back = holdSettings([el]);
  // the best seen anywhere: a peak narrower than the scan's step is found by the scan alone, and the golden
  // section, which assumes one dip, can walk away from it
  let seen = { v: start, m: Infinity };
  let raw = null;                                  // the reading there
  const evalAt = v => {
    let m;
    try { back(); if (v !== start) setParam(el, path, v); m = studyGet(() => { raw = metricRaw(target, key); return meritFor(target, key, goal, targetVal); }); }
    catch (err) { back(); traceScene(); throw err; }
    if (m < seen.m) seen = { v, m };
    return m;
  };
  const startMerit = evalAt(start);
  const startValue = raw;
  let traces = 1;

  // coarse scan first, so a bumpy merit curve doesn't trap the search in the wrong dip
  const N = 40, scan = [];
  let bi = 0, bv = Infinity;
  for (let i = 0; i <= N; i++) {
    const v = lo + (hi - lo) * i / N;
    const m = evalAt(v); traces++;
    scan.push({ v, m, raw });
    if (m < bv) { bv = m; bi = i; }
  }
  let a = lo + (hi - lo) * Math.max(0, bi - 1) / N;
  let b = lo + (hi - lo) * Math.min(N, bi + 1) / N;

  // golden-section refinement inside that bracket
  const g = (Math.sqrt(5) - 1) / 2;
  let c = b - g * (b - a), d = a + g * (b - a);
  let fc = evalAt(c), fd = evalAt(d);
  traces += 2;
  for (let it = 0; it < 40 && (b - a) > Math.abs(hi - lo) * 1e-5; it++) {
    if (fc < fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = evalAt(c); }
    else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = evalAt(d); }
    traces++;
  }
  let best = (a + b) / 2, bestMerit = evalAt(best);
  traces++;
  if (seen.m < bestMerit) { best = seen.v; bestMerit = evalAt(best); traces++; }
  const improved = bestMerit < startMerit;
  const bestValue = raw;
  if (!improved) { back(); traceScene(); }
  return { best, bestMerit, startMerit, start, traces, improved, scan, bestValue, startValue };
}

/* ---------- Several parameters against several goals ----------
   vars: [[el, path]], each searched within its sweep's From-To range. terms: goals, each
   { target, key, goal, targetVal, weight }. With one goal the merit is that goal's own (as
   the one-parameter search has it); with more, each is divided by its size at the start
   (for "match", by its distance from the target then) and weighted, so goals in different
   units add up sensibly, and 1 on each means "as far from the start as it was".
   One parameter: a scan over its range and a golden-section search in the best bracket.
   More: a spread of samples across the ranges (a Latin hypercube, the start included), then
   Nelder-Mead from the best of them in the ranges scaled to 0-1, clamped to them.
   Says why it ended: settled (the search closed in on a point), or not, out of traces or stopped; ends, which settings
   ended at an end of their range, where the best may lie past it (-1 its From, 1 its To, else 0); outside, which began
   outside theirs, where it does not look. */
export function* optimiseGen(vars, terms, opts) {
  opts = opts || {};
  // what a script can get wrong, said plainly (the dialog offers only parts with a range, and real goals)
  for (const [el, path] of vars) {
    if (!el) throw new Error('No such part to vary');
    const sw = el.sweeps && el.sweeps[path];
    if (!sw || !isFinite(sw.min) || !isFinite(sw.max)) throw new Error(el.name + ': ' + path + ' has no range to search (give it a sweep, From and To)');
  }
  for (const t of terms) {
    if (!t.target) throw new Error('No such part to measure');
    const M = metricByKey(t.key);
    if (!M) throw new Error('No measure called ' + t.key);
    if (M.on !== metricKind(t.target)) throw new Error(t.target.name + ' cannot be measured for ' + M.label);
  }
  pauseAll();
  const n = vars.length;
  const rng = vars.map(([el, path]) => { const sw = el.sweeps[path]; return [Math.min(sw.min, sw.max), Math.max(sw.min, sw.max)]; });
  const start = vars.map(([el, path]) => getPath(el, path));
  const toX = u => u.map((v, i) => rng[i][0] + (rng[i][1] - rng[i][0]) * clamp(v, 0, 1));
  const toU = x => x.map((v, i) => rng[i][1] > rng[i][0] ? (v - rng[i][0]) / (rng[i][1] - rng[i][0]) : 0);
  const put = x => { vars.forEach(([el, path], i) => setParam(el, path, x[i])); };
  // (opts.wait: the search gives the page its turn, and there waits for a reading a worker has still to work out)
  const live = () => vars.every(([el]) => getEl(el.id) === el) && terms.every(t => getEl(t.target.id) === t.target);
  const run = studyRun(!!opts.wait, vars.map(([el]) => el), live);
  // (the bench may have been changed already, between Run and the first slice: an Undo makes its parts anew)
  let evals = 0, moved = !live(), stopped = moved, best = null, budget = opts.budget || (n === 1 ? 90 : Math.min(600, 80 + 70 * n));
  const now = () => ({ i: evals, n: Math.max(evals, budget), evals, budget, best: best ? best.m : Infinity, read: best && terms.length === 1 ? best.raw[0] : null });
  const raws = function* (x) {
    const r = yield* run.read(() => { if (x !== start) put(x); }, () => terms.map(t => metricRaw(t.target, t.key)), now);
    if (r.moved) stopped = moved = true;           // (the bench changed meanwhile: it ends there)
    return r.v || terms.map(() => null);
  };
  // the page's turn, with the bench as it was set; without opts.wait, whoever runs it is told after each step
  const turn = function* () { if (!opts.wait) { run.back(); yield now(); } else if (!stopped && !(yield* run.turn(now))) stopped = moved = true; };
  // sizes for normalising, from the start
  const raw0 = yield* raws(start);
  const scale = terms.map((t, i) => {
    if (terms.length === 1) return 1;
    const v = raw0[i];
    if (v === null) return 1;
    const s = t.goal === 'match' ? Math.abs(v - t.targetVal) : Math.abs(v);
    return s > 1e-12 ? s : 1;
  });
  const meritOf = rs => {
    let m = 0;
    for (let i = 0; i < terms.length; i++) {
      const t = terms[i], v = rs[i];
      if (v === null || !isFinite(v)) return Infinity;
      const M = metricByKey(t.key);
      const f = t.goal === 'max' ? -v : t.goal === 'match' ? Math.abs(v - t.targetVal) : (M && M.absolute ? Math.abs(v) : v);
      m += (terms.length === 1 ? 1 : (t.weight > 0 ? t.weight : 1)) * f / scale[i];
    }
    return m;
  };
  const history = [], scan = [], reads = terms.length === 1 ? [] : null;      // (reads: one goal's own reading at the best, not the merit it is turned into)
  let settled = false;
  // asked to stop: every further evaluation is skipped, and the searches run out at once
  let raw1 = null;                                 // (the last evaluation's readings)
  const f = function* (u) {
    if (!stopped && opts.stop && opts.stop()) stopped = true;
    if (stopped) { evals = Math.max(evals, budget); return Infinity; }
    const x = toX(u); evals++;
    const rs = yield* raws(x);
    if (stopped) { evals = Math.max(evals, budget); return Infinity; }
    raw1 = rs;
    const m = meritOf(rs);
    if (m < best.m) best = { m, x: x.slice(), raw: rs };
    history.push(best.m); if (reads) reads.push(best.raw[0]);
    return m;
  };
  const startMerit = meritOf(raw0);
  best = { m: startMerit, x: start.slice(), raw: raw0 };
  history.push(startMerit); if (reads) reads.push(raw0[0]);
  if (n === 1) {
    const N = 40;
    let bi = 0, bv = Infinity;
    for (let i = 0; i <= N; i++) { const m = yield* f([i / N]); scan.push({ v: toX([i / N])[0], m, raw: terms.length === 1 ? raw1 && raw1[0] : m }); if (m < bv) { bv = m; bi = i; } yield* turn(); }
    let a = Math.max(0, bi - 1) / N, b = Math.min(N, bi + 1) / N;
    const g = (Math.sqrt(5) - 1) / 2;
    let c = b - g * (b - a), d = a + g * (b - a), fc = yield* f([c]), fd = yield* f([d]);
    for (let it = 0; it < 40 && (b - a) > 1e-5 && !stopped; it++) {
      if (fc < fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = yield* f([c]); }
      else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = yield* f([d]); }
      yield* turn();
    }
    settled = b - a <= 1e-5;
  } else {
    // a Latin hypercube: each range cut into S strata, one sample in each, shuffled per axis
    // seeded, so the same bench and goals give the same answer each time (opts.seed for another spread)
    const S = Math.min(80, 10 + 10 * n), rnd = seededRng(opts.seed || 1);
    const perm = () => { const p = [...Array(S).keys()]; for (let i = S - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p; };
    const P = vars.map(perm), samples = [{ u: toU(start), m: startMerit }];
    for (let s = 0; s < S; s++) { const u = P.map(p => (p[s] + rnd()) / S); samples.push({ u, m: yield* f(u) }); yield* turn(); }
    samples.sort((a, b) => a.m - b.m);
    // Nelder-Mead from the best sample, then again from where each ended, at full size: a simplex can close up part way along a
    // valley, and a small one started there closes up as soon. Settled is where a fresh one gains no more than a thousandth
    const nm = function* (u0, step) {
      let simp = [u0.slice()];
      for (let i = 0; i < n; i++) { const u = u0.slice(); u[i] = u[i] + step <= 1 ? u[i] + step : u[i] - step; simp.push(u); }
      let vals = [];
      for (const u of simp) vals.push(yield* f(u));
      const cl = u => u.map(v => clamp(v, 0, 1));
      while (evals < budget) {
        const o = simp.map((u, i) => i).sort((a, b) => vals[a] - vals[b]);
        simp = o.map(i => simp[i]); vals = o.map(i => vals[i]);
        const size = Math.max(...simp.slice(1).map(u => Math.max(...u.map((v, i) => Math.abs(v - simp[0][i])))));
        if (size < 1e-5 || Math.abs(vals[n] - vals[0]) < 1e-12 * (1 + Math.abs(vals[0])) && size < 1e-3) return true;
        const cen = simp[0].map((_, i) => simp.slice(0, n).reduce((s, u) => s + u[i], 0) / n);
        const along = (t) => cl(cen.map((c, i) => c + t * (simp[n][i] - c)));
        const xr = along(-1), fr = yield* f(xr);
        if (fr < vals[0]) { const xe = along(-2), fe = yield* f(xe); if (fe < fr) { simp[n] = xe; vals[n] = fe; } else { simp[n] = xr; vals[n] = fr; } }
        else if (fr < vals[n - 1]) { simp[n] = xr; vals[n] = fr; }
        else {
          const xc = fr < vals[n] ? along(-0.5) : along(0.5), fc = yield* f(xc);
          if (fc < Math.min(fr, vals[n])) { simp[n] = xc; vals[n] = fc; }
          else for (let i = 1; i <= n; i++) { simp[i] = cl(simp[i].map((v, k) => simp[0][k] + 0.5 * (v - simp[0][k]))); vals[i] = yield* f(simp[i]); }
        }
        yield* turn();
      }
      return false;
    };
    yield* nm(samples[0].u, 0.08);
    while (evals < budget && !settled) {
      const was = best.m, done = yield* nm(toU(best.x), 0.08);
      if (done && was - best.m <= 1e-3 * Math.abs(was - startMerit) + 1e-12 * (1 + Math.abs(was))) settled = true;
    }
  }
  const improved = best.m < startMerit, uB = toU(best.x), uS = toU(start);
  const ends = uB.map(u => (Math.abs(u) < 1e-4 ? -1 : Math.abs(u - 1) < 1e-4 ? 1 : 0)), outside = uS.map(u => u < -1e-9 || u > 1 + 1e-9);
  // (the bench changed by hand meanwhile: left as it is now)
  if (improved && !moved) { run.back(); if (opts.beforeApply) opts.beforeApply(); put(best.x); traceScene(); } else if (!moved) run.end();
  return { vars, terms, start, best: best.x, startMerit, bestMerit: best.m, improved, evals: stopped ? history.length - 1 : evals, history, reads, scan, raw0, rawBest: improved ? best.raw : raw0, scale, stopped, moved, settled: settled && !stopped && isFinite(best.m), ends, outside };
}
/* the whole search at once (the tests, and a script) */
export function optimiseMany(vars, terms, opts) {
  const g = optimiseGen(vars, terms, opts);
  let r; do r = g.next(); while (!r.done);
  return r.value;
}
/* why a search ended, for the line under it (r: optimiseGen's; names: its settings') */
export function optimiseSaid(r, names) {
  const n = r.evals + ' traces', f = v => +(+v).toPrecision(5), at = i => { const sw = r.vars[i][0].sweeps[r.vars[i][1]]; return [Math.min(sw.min, sw.max), Math.max(sw.min, sw.max)]; };
  const out = [r.improved
    ? r.stopped ? 'Better (' + n + ', stopped early).' : r.settled ? 'Better, and settled (' + n + ').' + (names.length > 1 ? ' That is the best near here: with several settings together a better one can lie elsewhere in their ranges.' : '') : 'Better, but it ran out of traces (' + r.evals + ') before it settled: run it again to go on from here.'
    : 'Nothing beat the starting settings; they are kept (' + n + (r.stopped ? ', stopped early' : r.settled ? '' : ', all it had') + ').'];
  names.forEach((name, i) => {
    if (r.ends[i] && !r.stopped) out.push(name + ' ended at the ' + (r.ends[i] < 0 ? 'low' : 'high') + ' end of its range (' + f(at(i)[r.ends[i] < 0 ? 0 : 1]) + '): the best may lie past it.');
    if (r.outside[i]) out.push(name + ' started at ' + f(r.start[i]) + ', outside its range (' + at(i).map(f).join(' to ') + '), and only the range is searched.');
  });
  return out.join(' ');
}
/* how the best merit fell, trace by trace */
/* the best found, trace by trace: the merit, or with one goal (of: { key, measure, on }) its own reading */
export function drawConvergence(cv, hist, of) {
  const { w, hgt, dpr } = plotSize(cv, () => drawConvergence(cv, hist, of));
  cv._pick = null;                                                             // (a scan's, drawn here before)
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, hgt);
  const has = v => v !== null && isFinite(v), ys = hist.filter(has);
  plotCsv(cv, of ? 'optimiser' : 'optimiser merit', ['trace', of ? 'best_' + of.key : 'best_merit'], () => hist.map((m, i) => [i, m]));
  if (ys.length < 2) return;
  let y0 = Math.min(...ys), y1 = Math.max(...ys); if (y1 - y0 < 1e-12) { y0 -= 1; y1 += 1; }
  const sy = of ? metricAxis(of.key, metricBare(of.key, of.measure) + ' on ' + of.on + ', best so far', Math.max(...ys.map(Math.abs))) : { kind: 'plain', title: 'best merit so far' };
  const A = plotArea(c, w, hgt, [y0, y1], sy, { top: 20 });
  c.strokeStyle = getCss('--jek-cyan'); c.lineWidth = 1.5; c.beginPath();
  let pen = false;
  hist.forEach((m, i) => { if (!has(m)) return; const X = A.l + i / (hist.length - 1) * A.w, Y = A.t + A.h - (m - y0) / (y1 - y0) * A.h; c[pen ? 'lineTo' : 'moveTo'](X, Y); pen = true; });
  c.stroke();
  drawAxes(c, A, [0, hist.length - 1], [y0, y1], { kind: 'plain', title: 'trace' }, sy);
}

/* The axis a metric's values go on: lengths get the length units, the rest their own format */
function metricAxis(key, title, top) {
  const m = METRICS.find(q => q.key === key);
  // (a power: one unit for the whole axis, by its largest, top, and in its title where it has one)
  if (m && m.per) { const [u, k] = mwUnit(top * m.per); return { kind: 'plain', title: title && metricBare(key, title) + ' (' + u + ')', fmt: v => plainTxt(v * m.per / k) + (title ? '' : ' ' + u) }; }
  return m && m.fmt === fmtLen ? { kind: 'len', title } : { kind: 'plain', title, fmt: v => metricText(key, v) };
}
/* The coarse scan, drawn so a comb or a plateau is obvious at a glance */
/* a study's plot drawn to the size its box has now, and again whenever that changes (the dock dragged taller, a side
   panel opened or closed, the window resized), as the panels' plots are; a canvas marked data-fill takes the height
   its CSS gives it, any other the 120 px these plots have always had */
function plotSize(cv, draw) {
  cv._redraw = draw;
  const fill = 'fill' in cv.dataset, w = cv.clientWidth, hgt = fill ? Math.max(80, cv.clientHeight) : 120;
  const dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr);
  if (!fill) cv.style.height = hgt + 'px';
  cv._drawn = w + 'x' + hgt;
  if (!cv._sized && typeof ResizeObserver === 'function') {
    cv._sized = true;
    // (redrawn on the next frame, not inside the observer, so a redraw cannot loop it)
    new ResizeObserver(() => requestAnimationFrame(() => {
      const now = cv.clientWidth + 'x' + ('fill' in cv.dataset ? Math.max(80, cv.clientHeight) : 120);
      if (cv.clientWidth && cv.offsetParent !== null && now !== cv._drawn && cv._redraw) cv._redraw();
    })).observe(cv);
  }
  return { w, hgt, dpr };
}
/* a scanned value to as many figures as its steps need (a mirror stepped by nanometres at 50 mm) */
export function scanValue(v, pts) {
  const span = Math.abs(pts[pts.length - 1].v - pts[0].v) / (pts.length - 1) || 1;
  return String(+v.toPrecision(clamp(Math.ceil(Math.log10(Math.max(Math.abs(v), span) / span)) + 2, 3, 15)));
}
/* the line under a scan's plot: the setting and the reading at the step nearest the pointer, as the designers' plots
   have it (linePlot in ui/lens-analyses.js); cv._pick, left by each draw, finds the step and draws the line at it */
function plotPointer(cv) {
  if (cv._read) return;
  cv._read = h('div', { class: 'rt-lread mono', 'aria-live': 'off' }, '\u00a0');
  cv.after(cv._read);
  cv.addEventListener('pointermove', e => { if (cv._pick) cv._read.textContent = cv._pick(e.clientX - cv.getBoundingClientRect().left); });
  cv.addEventListener('pointerleave', () => { cv._read.textContent = '\u00a0'; if (cv._pick) cv._pick(null); });
}
/* a study's plot put away, its PNG and CSV with it (plotCsv brings them back as it is drawn) */
export function plotGone(cv) { cv.style.display = 'none'; if (cv._saveRow) cv._saveRow.hidden = true; }
export function drawScan(cv, scan, key, best, opts = {}, hover = null) {
  plotPointer(cv);
  const { w, hgt, dpr } = plotSize(cv, () => drawScan(cv, scan, key, best, opts));
  cv._pick = null;
  const c = cv.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, hgt);
  const pts = scan.filter(q => q.raw !== null && isFinite(q.raw));
  const xName = (opts.x || 'value tried') + (opts.unit ? ' (' + opts.unit + ')' : '');
  plotCsv(cv, opts.name || 'optimiser scan', [opts.x ? xName.replace(/\u00b0/g, 'deg').replace(/[\u00b5\u03bc]/g, 'u').replace(/[^\w.]+/g, '_').replace(/_+$/, '') : 'value_tried', key], () => pts.map(q => [q.v, q.raw]));
  if (pts.length < 2) return;
  const vs = pts.map(q => q.v), ys = pts.map(q => q.raw);
  // (opts.range: the x axis over the whole range from the start, for a scan drawn as it goes)
  const v0 = opts.range ? Math.min(...opts.range) : Math.min(...vs), v1 = opts.range ? Math.max(...opts.range) : Math.max(...vs);
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (y1 - y0 < 1e-12) { y0 -= 1; y1 += 1; }
  // (opts.on: the part it is measured on, named over the plot)
  const m = METRICS.find(q => q.key === key), named = metricBare(key, opts.measure || (m ? m.label : ''));
  const sx = { kind: 'plain', title: xName }, sy = metricAxis(key, named + (opts.on ? ' on ' + opts.on : ''), Math.max(Math.abs(y0), Math.abs(y1)));
  const A = plotArea(c, w, hgt, [y0, y1], sy, { top: 20 });
  const X = v => A.l + ((v - v0) / (v1 - v0 || 1)) * A.w;
  const Y = y => A.t + A.h - ((y - y0) / (y1 - y0)) * A.h;
  c.strokeStyle = getCss('--jek-cyan');
  c.lineWidth = 1.5;
  c.beginPath();
  // (broken where a step reads nothing)
  let pen = false;
  scan.forEach((q, i) => { const on = q.raw !== null && isFinite(q.raw); if (on) c[pen ? 'lineTo' : 'moveTo'](X(q.v), Y(q.raw)); if (on && !pen && !(scan[i + 1] && scan[i + 1].raw !== null)) c.lineTo(X(q.v) + 1, Y(q.raw)); pen = on; });
  c.stroke();
  if (best >= v0 && best <= v1) {
    c.strokeStyle = inkA(0.4);
    c.setLineDash([3, 3]);
    c.beginPath(); c.moveTo(X(best), A.t); c.lineTo(X(best), A.t + A.h); c.stroke();
    c.setLineDash([]);
  }
  if (hover) { c.strokeStyle = inkA(0.35); c.beginPath(); c.moveTo(X(hover.v), A.t); c.lineTo(X(hover.v), A.t + A.h); c.stroke(); }
  drawAxes(c, A, [v0, v1], [y0, y1], sx, sy);
  cv._area = A;
  cv._pick = px => {
    if (px === null) { drawScan(cv, scan, key, best, opts); return ''; }
    const v = v0 + (px - A.l) / A.w * (v1 - v0), q = pts.reduce((a, b) => Math.abs(b.v - v) < Math.abs(a.v - v) ? b : a);
    drawScan(cv, scan, key, best, opts, q);
    // (the figures first: a narrow line cuts the names at its end)
    return metricText(key, q.raw, Math.max(Math.abs(y0), Math.abs(y1))) + ' at ' + (opts.xShort || opts.x || 'value tried') + ' ' + scanValue(q.v, scan) + (opts.unit ? (opts.unit === '\u00b0' ? '' : ' ') + opts.unit : '') + ' \u00b7 ' + named;
  };
}

/* the bench a scan is of, as text to compare: what its light depends on, with the scanned setting at v (moving that is
   not another bench) and less the sweeps' own ranges and rates; null with the part gone */
export function scanBench(el, path, v) {
  const keys = path.split('.'), last = keys.pop();
  let o = el; for (const k of keys) o = o && o[k];
  if (!o) return null;
  const was = o[last]; o[last] = v;
  try { return project.tab + '|' + traceKeyRestNow().replace(/"sweeps":\{(?:[^{}]|\{[^{}]*\})*\},?/g, '') + ccdMarks(); } finally { o[last] = was; }
}
/* ---------- A scan: one swept setting stepped through its range ---------- */
/* n values evenly from From to To, the bench traced at each and the reading taken; the setting put back after.
   Returns { pts: [{ v, raw, why?, under? }] (raw null where nothing reads, why where the part cannot be so, under where
   its light fell below the power floor: the floor, %), n, moved }.
   ms given: it yields { i, n, pts } after each so many milliseconds' steps, for the page to go on. The bench is then as
   it was set, traced so, and is what the page draws, saves and lets be changed meanwhile; the scan takes up again from
   its own last trace, so it reads what it would have read all at once. The bench changed meanwhile, it ends there
   (moved), as the steps to come would be another bench's. */
// (closed: with the servo's loop closed at each step, where it ends, whatever is measured)
/* the measure read with the loop closed: a photodetector's output and power are the loop's own answer for it, the rest the
   same measure of the bench with its drives where the loop leaves them (loopEnded) */
export const closedKey = (target, key) => (target.type === 'detector' && !target.qpd && !target.diode && { dvolt: 'lvolt', dmw: 'lmw' }[key]) || key;
export const closedName = (target, key) => { const k = closedKey(target, key), m = metricByKey(k), name = metricName(k, target); return !m || m.fam === 'servo' || m.fam === 'paraxial' ? name : name.replace(/( \([^()]*\))?$/, ', the loop closed$1'); };
export function* scanGen(el, path, target, key, n, ms, closed) {
  pauseAll();
  const { min, max } = el.sweeps[path], pts = [], ends = [];
  n = Math.round(clamp(n || 41, 2, 1001));
  // (a laser's figures are its steady state's: none of the light that reaches the mirror is added up for them)
  if (closed) key = closedKey(target, key);
  const fam = (metricByKey(key) || {}).fam, steady = fam === 'laser', shut = closed && fam !== 'servo' && fam !== 'paraxial';
  const run = studyRun(ms !== undefined, [el], () => getEl(el.id) === el && getEl(target.id) === target, ms);
  for (let i = 0; i < n; i++) {
    const v = min + (max - min) * i / (n - 1);
    // (a step the part cannot be at reads nothing: read as it is held at its limit, it would be a flat line of one value)
    const lim = sweepLimit(el, path, v);
    let under = null, left = false, why = lim === null ? '' : 'it is limited to ' + plainTxt(lim) + (lim > v ? ' or more' : ' or less');
    const r = yield* run.read(() => setParam(el, path, v), () => { if (!why) { const x = el.type === 'lens' && facesCross(el, elementSurfaces(el)); if (x) why = 'faces ' + (x[0] + 1) + ' and ' + (x[0] + 2) + ' of the lens cross'; } if (why) return null; if (i < 2) ends[i] = cavWaves(); const q = shut ? loopEnded(() => metricRaw(target, key)) : { v: metricRaw(target, key), refused: closed && fam === 'servo' && loopStand()?.refused }, x = q.v; if (q.refused) { why = 'the servo\u2019s loop is not solved (its notes say why)'; return null; } if (!steady) { under = x ? null : underFloor(target); left = cavityShort(target); } return x; }, () => ({ i, n, pts }));
    if (r.moved) return { pts, n, moved: true };
    pts.push({ v, raw: r.v !== null && isFinite(r.v) ? r.v : null, ...(why ? { why } : under ? { under: under.floor } : {}), ...(left ? { left } : {}) });
    if (i < n - 1 && !(yield* run.turn(() => ({ i: i + 1, n, pts })))) return { pts, n, moved: true };
  }
  run.end();
  return { pts, n, moved: false, ends };
}
/* each cavity on the bench as traced now: how many waves its round trip is long, and its finesse */
const cavWaves = () => findCavities().filter(c => c.finesse).map(c => ({ id: c.id, name: c.name, waves: c.Lopt / c.lam0, finesse: c.finesse }));
/* A scan across a cavity's resonances, said where its steps cannot show them: wider apart than a resonance is, or the
   cavity held on resonance, which has none to scan across. ends: cavWaves at the scan's first two steps; '' for nothing to say */
export function scanPeaks(ends, n, range, unit) {
  const out = [], step = Math.abs(range[1] - range[0]) / (n - 1), say = x => (unit === 'mm' ? fmtLen(x) : +x.toPrecision(2) + (unit ? ' ' + unit : ''));
  for (const a of (ends && ends[0]) || []) {
    const b = (ends[1] || []).find(q => q.id === a.id), dw = b ? Math.abs(b.waves - a.waves) * a.finesse : 0;       // (a step, in resonances' widths)
    if (((project.cavityLock || {})[a.id] || 'lock') === 'lock') { if (dw * (n - 1) > 1) out.push(a.name + ' is kept on resonance all through this scan (its Laser setting, in the Cavity tab), so no peaks show. Set it to As built to scan across them.'); continue; }
    if (!(dw > 1)) continue;
    const need = Math.ceil(4 * dw * (n - 1)) + 1;
    out.push('The steps are ' + say(step) + ' apart and a resonance of ' + a.name + ' is ' + say(step / dw) + ' wide, so peaks can fall between them: ' + (need <= 1001 ? need + ' steps would show them.' : 'scan a shorter range.'));
  }
  return out.join(' ');
}
/* the whole scan at once (a script, the tests) */
export function scanSweep(el, path, target, key, n, closed) { return scanGen(el, path, target, key, n, undefined, closed).next().value.pts; }

/* ---------- A study at work: a scan, a sensitivity run, a tolerance study or the optimiser ----------
   { what, tab, i, n, unit, t0, stopped, halt, stop } while one runs on the page, so the Sweeps dock's bar and the
   window's activity bar say so. stop() ends it: halt is a promise of that, so a wait for a worker ends with it. */
export let studyJob = null;
/* A study's steps run on the page in slices of about 50 ms, so the page paints between them and Stop can be pressed.
   gen yields { i, n } (how many of n steps are done) each time the page is to have its turn, the bench as it was set
   (studyRun), and { wait } with it where a worker's answer is still to come. It returns its answer, given to
   done(answer, stopped). opts: tab, whose tab of the dock it is; unit, what is counted; slice(out), after each slice
   but the last (a plot drawn as it goes); keeps, a study that is stopped by its own means and still has an answer (the
   optimiser's best so far). */
export function runStudy(gen, what, n, done, opts = {}) {
  const job = { what, tab: opts.tab, unit: opts.unit, i: 0, n, t0: performance.now(), stopped: false };
  job.halt = new Promise(r => { job.stop = () => { job.stopped = true; scatterAheadStop(); r(); }; });
  studyJob = job;
  const end = (r, stopped) => { if (studyJob === job) studyJob = null; done(r, stopped); };
  const step = () => {
    if (job.stopped && !opts.keeps) { gen.return(); end(null, true); return; }
    let r;
    try { r = gen.next(); } catch (err) { end(null, true); throw err; }
    if (r.done) { end(r.value, job.stopped); return; }
    job.i = r.value.i; if (r.value.n) job.n = r.value.n;
    if (opts.slice && !job.stopped) opts.slice(r.value);
    if (r.value.wait) Promise.race([r.value.wait, job.halt]).then(step); else setTimeout(step, 0);
  };
  // (said at the press, the first step only once that is painted: one step can hold the page for seconds)
  if (TEST_MODE) setTimeout(step, 0); else { swBusyNow(); answerFirst(step); }
  return job;
}

/* ---------- Tolerances: each setting's spread ---------- */
/* the spread a tolerance study moves a setting through: ± its tol about where it is (start), or, with none set,
   its From–To range, as benches had it before a sweep kept a spread of its own */
export function tolSpread(el, path, start) {
  const sw = el.sweeps[path];
  if (sw.tol > 0) return [start - sw.tol, start + sw.tol];
  return [Math.min(sw.min, sw.max), Math.max(sw.min, sw.max)];
}

/* Move each parameter alone to the ends of its spread and see what the metric does.
   Ranked worst first, with a root-sum-square of the individual swings. An end that runs a part into another (clear of it
   as the bench stands) is no spread it can have: said, and left out of both (meetLo, meetHi: the two that meet). */
export function sensitivity(vars, target, key) { return sensitivityGen(vars, target, key).next().value; }
/* the same, giving the page its turn (sliced), as scanGen does: it yields { i, n }, how many settings are done, and
   returns null with the bench changed meanwhile */
export function* sensitivityGen(vars, target, key, sliced) {
  pauseAll();
  const starts = vars.map(([el, path]) => getPath(el, path));
  const run = studyRun(!!sliced, vars.map(([el]) => el), () => vars.every(([el]) => getEl(el.id) === el) && getEl(target.id) === target);
  const rows = [], now = () => ({ i: rows.length, n: vars.length });
  let moved = false, met = '';
  const was = overlapping();
  const at = function* (put) {
    const r = moved ? null : yield* run.read(put, () => ((met = nowMeet(was)) ? null : metricRaw(target, key)), now);
    if (!r || r.moved || !(yield* run.turn(now))) { moved = true; return null; }
    return r.v;
  };
  const base = yield* at(() => {});
  for (const [k, [el, path]] of vars.entries()) {
    const [a, b] = tolSpread(el, path, starts[k]);
    const lo = yield* at(() => setParam(el, path, a)), meetLo = met;
    const hi = yield* at(() => setParam(el, path, b)), meetHi = met;
    if (moved) return null;
    const d = v => (v === null || base === null) ? null : v - base;
    const dl = d(lo), dh = d(hi);
    const worst = Math.max(Math.abs(dl === null ? 0 : dl), Math.abs(dh === null ? 0 : dh));
    rows.push({ el, path, lo, hi, dLo: dl, dHi: dh, worst, meetLo, meetHi, dead: lo === null || hi === null });
  }
  run.end();
  rows.sort((a, b) => b.worst - a.worst);
  const rss = Math.sqrt(rows.reduce((a, r) => a + r.worst * r.worst, 0));
  return { base, rows, rss };
}

// seeded by the number of trials asked for, so a study repeats
let mcRnd = seededRng(1);

/* The settings moved at random within their spreads, the bench traced for each of so many trials, for the page to run
   in slices (runStudy): returns { samples (sorted), nominal, met, done }, or null with the bench changed meanwhile. met:
   the trials that ran a part into another, counted apart, as no bench could be built so. Each yield carries the same so
   far (samples as they came, i done), for a study that is stopped. */
export function* monteCarloGen(vars, target, key, trials, dist) {
  pauseAll();
  const start = vars.map(([el, path]) => getPath(el, path)), samples = [];
  mcRnd = seededRng(trials);
  const run = studyRun(true, vars.map(([el]) => el), () => vars.every(([el]) => getEl(el.id) === el) && getEl(target.id) === target);
  let i = 0, met = 0, meet = '';
  const was = overlapping();
  let nominal = null;
  const now = () => ({ i, n: trials, samples, nominal, met }), r0 = yield* run.read(() => {}, () => metricRaw(target, key), now);
  if (r0.moved) return null;
  nominal = r0.v;
  while (i < trials) {
    const at = vars.map(([el, path], k) => {
      const [lo, hi] = tolSpread(el, path, start[k]);
      return dist === 'uniform' ? lo + mcRnd() * (hi - lo) : clamp(start[k] + randn(mcRnd) * (hi - lo) / 6, lo, hi);
    });
    const r = yield* run.read(() => vars.forEach(([el, path], k) => setParam(el, path, at[k])), () => ((meet = nowMeet(was)) ? null : metricRaw(target, key)), now);
    if (r.moved) return null;
    if (meet) met++;
    else if (r.v !== null && isFinite(r.v)) samples.push(r.v);
    i++;
    if (i < trials && !(yield* run.turn(now))) return null;
  }
  run.end();
  return { samples: samples.sort((a, b) => a - b), nominal, met, done: i };
}

/* The worst case: every setting at one end or the other of its spread at once, the bench traced there. Up to WORST_ALL
   settings, every combination of ends (2 to the number of them). With more, a search: each setting's two ends are traced
   alone, then all together, from the ends that were worst alone and from the opposite ones; from both, one setting at a
   time is turned to its other end wherever that is worse, until none is. A reading that is bad either way (trialsWorst)
   is searched up and down. Returns { nominal, samples (sorted), worst, at: [{ hi, v }] a setting, where it stood at the
   worst, tried, of (how many combinations there are), met, none }, or null with the bench changed meanwhile. met: the
   combinations that ran a part into another, none: those with no reading. */
export const WORST_ALL = 8;
export function* worstCaseGen(vars, target, key) {
  pauseAll();
  const n = vars.length, ends = vars.map(([el, path]) => tolSpread(el, path, getPath(el, path))), whole = n <= WORST_ALL, M = metricByKey(key);
  const run = studyRun(true, vars.map(([el]) => el), () => vars.every(([el]) => getEl(el.id) === el) && getEl(target.id) === target);
  const was = overlapping(), seen = new Map();
  let traces = 0, moved = false;
  const now = () => ({ i: traces, n: whole ? 2 ** n + 1 : 0 });
  // c: an end a setting, 0 or 1 (null: left where it is set)
  const at = function* (c) {
    const k = c.map(e => e ?? '-').join('');
    if (seen.has(k)) return seen.get(k);
    if (moved) return { v: null };
    let meet = '', stood = null;
    const r = yield* run.read(() => vars.forEach(([el, path], i) => { if (c[i] !== null) setParam(el, path, ends[i][c[i]]); }),
      () => { stood = vars.map(([el, path]) => getPath(el, path)); return (meet = nowMeet(was)) ? null : metricRaw(target, key); }, now);
    if (r.moved) { moved = true; return { v: null }; }
    const q = { c: c.slice(), v: r.v !== null && isFinite(r.v) ? r.v : null, meet, stood };
    seen.set(k, q); traces++;
    if (!(yield* run.turn(now))) moved = true;
    return q;
  };
  const nominal = (yield* at(vars.map(() => null))).v;
  if (whole) for (let m = 0; m < 2 ** n && !moved; m++) yield* at(vars.map((_, i) => m >> i & 1));
  else {
    const alone = [];
    for (let i = 0; i < n; i++) { const one = e => vars.map((_, j) => (j === i ? e : null)); alone.push([(yield* at(one(0))).v, (yield* at(one(1))).v]); }
    const want = wantedWay(M, nominal);
    for (const way of want === 'max' ? [-1] : want === 'min' ? [1] : [1, -1]) {
      const bad = v => (v === null ? -Infinity : way * v), first = alone.map(([a, b]) => (bad(b) > bad(a) ? 1 : 0));
      for (const from of [first, first.map(e => 1 - e)]) {
        let best = yield* at(from);
        for (let i = 0, still = 0; still < n && !moved; i = (i + 1) % n) {
          const q = yield* at(best.c.map((e, j) => (j === i ? 1 - e : e)));
          if (bad(q.v) > bad(best.v)) { best = q; still = 0; } else still++;
        }
        if (moved) break;
      }
    }
  }
  if (moved) return null;
  run.end();
  const all = [...seen.values()].filter(q => !q.c.includes(null)), read = all.filter(q => q.v !== null), samples = read.map(q => q.v).sort((a, b) => a - b);
  const worst = samples.length ? trialsWorst(samples, nominal, M).worst : null, q = read.find(x => x.v === worst);
  return { nominal, samples, worst, at: q ? q.c.map((e, i) => ({ hi: !!e, v: q.stood[i] })) : [], tried: all.length, of: 2 ** n, met: all.filter(x => x.meet).length, none: all.filter(x => x.v === null && !x.meet).length };
}

export function drawHistogram(cv, samples, key) {
  const { w, hgt, dpr } = plotSize(cv, () => drawHistogram(cv, samples, key));
  const c = cv.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, hgt);
  if (!samples.length) return;
  let lo = samples[0], hi = samples[samples.length - 1];
  if (!(hi - lo > 1e-9 * Math.max(Math.abs(lo), Math.abs(hi)))) { const d = Math.abs(lo) * 1e-3 || 1e-9; lo -= d; hi += d; }
  const nb = 24, bins = new Array(nb).fill(0);
  for (const v of samples) bins[clamp(Math.floor((v - lo) / (hi - lo) * nb), 0, nb - 1)]++;
  plotCsv(cv, 'tolerance trials', ['from', 'to', 'trials'], () => bins.map((b, i) => [lo + (hi - lo) * i / nb, lo + (hi - lo) * (i + 1) / nb, b]));
  const peak = Math.max(...bins);
  const sx = metricAxis(key, '', Math.max(Math.abs(lo), Math.abs(hi))), sy = { kind: 'plain', title: 'trials', fmt: v => Number.isInteger(v) ? String(v) : '' };
  const A = plotArea(c, w, hgt, [0, peak], sy, { top: 20 });
  const bw = A.w / nb;
  c.fillStyle = getCss('--jek-cyan');
  for (let i = 0; i < nb; i++) {
    const h0 = (bins[i] / peak) * A.h;
    c.fillRect(A.l + i * bw + 1, A.t + A.h - h0, Math.max(1, bw - 2), h0);
  }
  drawAxes(c, A, [lo, hi], [0, peak], sx, sy, { noGrid: true });
}

export function stopSweepsFor(el, prefix) {
  if (sweepJob && sweepJob.list.some(([e, p]) => e.id === el.id && (!prefix || p.startsWith(prefix)))) { sweepJob.quiet = true; sweepJob.cancel(); }   // (its render too)
  for (const [k, p] of playing) if (p.id === el.id && (!prefix || p.path.startsWith(prefix))) { sweepRested(p); playing.delete(k); }
  updateSweepButtons();
}
/* How fast the sweeps' clock has run against real time over the last second or two of play, 1 when it keeps up: steps
   that take longer to draw than they last hold it back (tick), and the dock says so. null until it has played that long */
const pace = { t0: null, gone: 0, rate: null };
export const sweepPace = () => playing.size && animLast !== null ? pace.rate : null;      // (none of the last play's, before this one's first frame)
function paceStep(t, last, gone) {
  // (a fresh start, or back from another window or tab, where nothing was drawn)
  if (last === null || t - last > 5000 || pace.t0 === null) { pace.t0 = t; pace.gone = 0; if (last === null) pace.rate = null; return; }
  pace.gone += gone;
  if (t - pace.t0 >= 1500) { pace.rate = pace.gone * 1000 / (t - pace.t0); pace.t0 = t; pace.gone = 0; }
}
/* On a bench with a servo's loop, the step just set (from: where each setting stood before it) is shown once its loop is
   solved. Until then the settings stay where they were, and the step asked for comes before any later one, so the sweep goes
   on by the steps there is time to solve; those of a cycle gone round before are kept */
let loopStepOf = null;
function loopStepped(from, moved) {
  const put = L => { for (const [el, path, v] of L) { setParam(el, path, v); sweepMoved(el, path); } };
  const same = loopStepOf && loopStepOf.length === from.length && loopStepOf.every(([el, path], i) => el === from[i][0] && path === from[i][1]);
  if (!moved && !same) { loopStepOf = null; return moved; }
  const want = same ? loopStepOf : from.map(([el, path]) => [el, path, getPath(el, path)]);
  if (same) put(want);
  if (loopWaits()) { loopStepOf = want; put(from); return false; }
  loopStepOf = null;
  return want.some(([, , v], i) => v !== from[i][2]);
}
export function tick(t) {
  if (!playing.size) { setAnimFrame(null); return; }
  if (animLast === null) pace.rate = null;
  // (a sweep being recorded: the recording sets each step, io/video.js, and the clock waits for it)
  if (recHolds()) { pace.t0 = null; setAnimLast(t); setAnimFrame(requestAnimationFrame(tick)); return; }
  // (a long render held: nothing moves until the whole cycle is ready, the clock with it)
  if (sweepHoldTick()) { pace.t0 = null; setAnimLast(t); setAnimFrame(requestAnimationFrame(tick)); return; }
  // the time since the last frame, up to a step of the fastest sweep playing (with no Steps set a 24th of its cycle; or a
  // tenth of a second, where that is shorter): a slow sweep keeps its time however few frames there are, and one whose steps take longer than they last slows
  const step = Math.min(...[...playing.values()].map(p => { const e = getEl(p.id), s = e && e.sweeps && e.sweeps[p.path]; return s && s.freq > 0 ? 1 / (fieldFramesOf(s) * s.freq) : Infinity; }));
  const dt = animLast === null ? 0 : Math.min(Math.max(0.1, isFinite(step) ? step / CLOCK.rate : 0), (t - animLast) / 1000), last = animLast, from = clockT;
  setAnimLast(t);
  setClockT(clockT + dt, true);
  // with the field rendered ahead for exactly what is playing, step between its samples
  let tq = sweepT();
  const P = renderedPeriod();
  if (P) {
    // one step at a time, and the next only once this one shows in full: a sweep played faster
    // than its steps can be drawn slows to what can be shown, rather than skipping steps or
    // showing them half worked out (a step the renderer missed is worked out live, waited for)
    const n = fieldRendered.n, want = Math.round(sweepT() * n / P);
    if (playStep === null) { setPlayStep(want); setStepSince(t); }
    // the step the clock is at, once the one on show is drawn in full: steps the screen cannot keep up with are skipped, so
    // the cycle keeps its time (a step still being worked out holds the clock, up to 4 s, as before). The rate it manages
    // is kept on fieldRendered.rate, for the sweep's panel to say so.
    if (want !== playStep && (sampleShown() || t - stepSince > 4000)) {
      const R = fieldRendered.rate || (fieldRendered.rate = { t0: t, shown: 0, asked: n / P * CLOCK.rate, achieved: null });
      R.shown++; R.asked = n / P * CLOCK.rate;
      if (t - R.t0 > 1000) { R.achieved = R.shown * 1000 / (t - R.t0); R.t0 = t; R.shown = 0; }
      setPlayStep(want); setStepSince(t);
    }
    if (want !== playStep) setSweepT((playStep + 0.49 * Math.sign(want - playStep)) * P / n);
    // the very sample the renderer took (same arithmetic, same cycle), so the keys match exactly;
    // while the render is still filling in, the nearest step before it that is there
    tq = (((playStep % n) + n) % n);
    const D = fieldRendered.done;
    if (D && D.size) for (let k = 0; k < n && !D.has(tq); k++) tq = (tq - 1 + n) % n;
    // (its steps still being traced ahead: the nearest that is, or none moves yet)
    tq = tracedStep(tq, n);
    // (a slow drive's mirror at the step's time, as it was rendered)
    if (tq !== null) CLOCK.at = tq * P / n / CLOCK.rate;
    sweepFiner(P);
  } else { setPlayStep(null); CLOCK.at = null; }
  paceStep(t, last, clockT - from);
  let moved = !!P;
  const from0 = P ? null : [];          // (where each stood before this step)
  for (const [k, p] of playing) {
    const el = getEl(p.id);
    const sw = el && el.sweeps && el.sweeps[p.path];
    if (!sw || getPath(el, p.path) === undefined) { playing.delete(k); continue; }
    // every sweep plays on a fixed set of steps a cycle: its own Steps, or with none set the automatic count
    // (playStepsOf). The step by its
    // number in the cycle, as stepValue has it, so each cycle comes back to the very same values: each step's trace, 3D
    // light and particle's answer are kept and found again
    const n = playStepsOf(sw), own = P ? 0 : tracedStep(((Math.round(sweepT() * n * sw.freq) % n) + n) % n, n);
    if (own === null || tq === null) { moved = false; continue; }
    const was = getPath(el, p.path);
    setParam(el, p.path, P ? stepValue(sw, tq, fieldRendered.n, P) : stepValue(sw, own, n, 1 / sw.freq));
    if (getPath(el, p.path) !== was) moved = true;
    if (from0) from0.push([el, p.path, was]);
    sweepMoved(el, p.path);
  }
  if (from0) moved = loopStepped(from0, moved);
  // traced before the panels look: a screen's field is found by the bench as traced, and a
  // trace a step behind its parts asks for a field no step has (worked out live, every step)
  // (still on the step it was at, there is nothing to trace or draw)
  // (the next step's frame asked for before the drawing, which may ask for another after it: the step then comes first in
  // that frame and its drawing stands for both)
  setAnimFrame(requestAnimationFrame(tick));
  // (a step said to be in and traced here all the same is not this bench's: no more is made of the steps ahead)
  // (nor is a slow bench's traced here, where the worker can: its parts are drawn where the step has them, its light a trace later)
  if (moved) {
    CLOCK.step = clockT; CLOCK.swept = performance.now();      // (the drives at this step's moment, till the next)
    if (traceWaits()) tracesLeft();
    else { const c = traceCount; traceScene(); if (traceCount !== c && !tracedHere()) tracesStop(); }
    syncPanel(); renderNow();
  }
  if (!P) plainPace(t, moved);
  sweepsSync();
}
export function updateSweepButtons() {
  runKept();
  const drives = ELEC.driveAll(), total = allSweeps().length + drives.length, on = playing.size + drives.filter(g => driveRuns(g.id)).length;
  const pa = document.getElementById('btnPauseAll');
  document.getElementById('btnPlayAll').disabled = !total || on >= total;
  document.getElementById('btnSync').disabled = !allSweeps().length;
  pa.disabled = !on;
  // one item in the menu: Play all, or Pause all while any plays
  document.getElementById('btnPlayAll').hidden = on > 0; pa.hidden = !on;
  (pa.querySelector('.lbl') || pa).textContent = on ? 'Pause all (' + on + ')' : 'Pause all';
  // the menu's button shows when sweeps are playing
  const sb = document.getElementById('btnSweeps');
  sb.classList.toggle('playing', on > 0);
  // (how many beside its name, in room the bar keeps for it, so nothing after it moves as a sweep starts)
  sb.querySelector('.rt-swcount').textContent = on ? '\u25b6 ' + (on > 9 ? '9+' : on) : '';
  sweepsListChanged();
}

